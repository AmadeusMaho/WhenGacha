// Servidor de WhenGacha: sirve la app compilada (dist/) y un proxy con caché para las fuentes de datos.
// Sin dependencias: solo módulos de Node. Variables opcionales: PORT (3000), HOST (0.0.0.0), CACHE_MB (64), RATE_PER_MIN (600). El proxy vive en proxy.mjs.
// WhenGacha Premium (apoyo con PayPal y acceso por correo, supporter.mjs): SUPPORTER_SECRET, PAYPAL_*, DONORS_*, RESEND_API_KEY, MAIL_FROM,
// PUBLIC_URL y SUPPORT_*. Guía: docs/premium.md.
import { envFileKeys } from './env.mjs' // primero: carga .env (Botkeep) antes de que los demás módulos lean process.env
import { createReadStream } from 'node:fs'
import { readFile, stat } from 'node:fs/promises'
import http from 'node:http'
import path from 'node:path'
import { fileURLToPath } from 'node:url'
import { promisify } from 'node:util'
import { gzip as gzipCb } from 'node:zlib'
import { getSnapshot, startCollector } from './collector.mjs'
import { MAX_BYTES, clientIp, flushCache, handleProxy, limited } from './proxy.mjs'
import { scraperReason } from './antiscrape.mjs'
import { handleApi, supportProblems } from './supporter.mjs'
import { getSkinLive, startSkinLive } from './skin-live.mjs'
import { getUpcomingLive, startUpcomingLive } from './upcoming-live.mjs'
import { nativeFetch } from './native-fetch.mjs'
import { countVisit } from './visits.mjs' // contador de visitas en el log (sin guardar IPs)

const gzip = promisify(gzipCb)
const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '../dist')
const PUBLIC = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '../public')
// El puerto lo asigna el host (PORT); algunos paneles usan SERVER_PORT. En local, 3000.
const PORT = Number(process.env.PORT || process.env.SERVER_PORT || process.env.APP_PORT) || 3000
const HOST = process.env.HOST || '0.0.0.0'
/* ---------- respuestas ---------- */
const MIME = {
  '.html': 'text/html; charset=utf-8', '.js': 'text/javascript; charset=utf-8', '.mjs': 'text/javascript; charset=utf-8',
  '.css': 'text/css; charset=utf-8', '.json': 'application/json; charset=utf-8', '.webmanifest': 'application/manifest+json',
  '.png': 'image/png', '.webp': 'image/webp', '.jpg': 'image/jpeg', '.svg': 'image/svg+xml', '.ico': 'image/x-icon',
  '.txt': 'text/plain; charset=utf-8', '.xml': 'application/xml; charset=utf-8', '.woff2': 'font/woff2', '.ttf': 'font/ttf', '.otf': 'font/otf', '.mp4': 'video/mp4',
}
const COMPRESSIBLE = /^(text\/|application\/(json|javascript|manifest\+json)|image\/svg)/

function send(res, status, headers, body) {
  res.writeHead(status, { 'x-content-type-options': 'nosniff', ...headers })
  res.end(body)
}

const acceptsGzip = req => /\bgzip\b/.test(req.headers['accept-encoding'] ?? '')

/* ---------- archivos estáticos ---------- */
const staticCache = new Map() // ruta -> { mtime, gz }

function cacheControl(rel) {
  if (rel.startsWith('/assets/')) return 'public, max-age=31536000, immutable'
  if (rel === '/sw.js' || rel === '/manifest.webmanifest' || rel === '/index.html') return 'no-cache'
  if (/\.(png|webp|ico|jpg|mp4)$/.test(rel)) return 'public, max-age=86400'
  return 'no-cache'
}

/** Imágenes de las skins guardadas en R2 (bucket whengacha-fondos, carpeta skins/; ver scripts/skins-sync.mjs). */
const SKINS_CDN = process.env.SKINS_CDN || 'https://fondos.whengacha.site'

async function proxySkin(req, res, rel) {
  if (req.method !== 'GET' && req.method !== 'HEAD') return send(res, 405, {}, 'Método no permitido')
  try {
    const up = await nativeFetch(SKINS_CDN + rel, { method: req.method, signal: AbortSignal.timeout(10000),
      headers: req.headers['if-none-match'] ? { 'if-none-match': String(req.headers['if-none-match']) } : {} })
    if (up.status === 304) return send(res, 304, { etag: up.headers.get('etag') ?? '' }, '')
    if (!up.ok) return send(res, up.status === 404 ? 404 : 502, {}, 'No encontrado')
    const headers = { 'content-type': MIME[path.extname(rel)] ?? up.headers.get('content-type') ?? 'application/octet-stream', 'cache-control': 'public, max-age=86400' }
    const etag = up.headers.get('etag'); if (etag) headers.etag = etag
    if (req.method === 'HEAD') return send(res, 200, headers, undefined)
    return send(res, 200, headers, Buffer.from(await up.arrayBuffer()))
  } catch {
    return send(res, 502, {}, 'No se pudo traer la imagen')
  }
}

async function handleStatic(req, res, pathname) {
  let rel
  try { rel = path.posix.normalize(decodeURIComponent(pathname)) } catch { return send(res, 400, {}, 'Ruta inválida') }
  if (rel.includes('\0') || rel.split('/').includes('..')) return send(res, 400, {}, 'Ruta inválida')
  if (rel.endsWith('/')) rel += 'index.html'

  let file = path.join(ROOT, rel)
  let info = await stat(file).catch(() => null)
  // Imágenes y vídeos de las skins: no se suben en dist/ (son ~12 MB y Botkeep rechaza proyectos de más de 20 MB comprimidos);
  // se sirven directamente desde public/skins/, que es de donde los copia la compilación.
  if (!info?.isFile() && rel.startsWith('/skins/')) {
    file = path.join(PUBLIC, rel)
    info = await stat(file).catch(() => null)
    // Desde el 1 dic 2026 public/skins/ tampoco está en el repositorio (el límite de 20 MB de Botkeep): las imágenes viven en R2
    // (`npm run skins:sync`) y el Worker de Cloudflare las sirve desde ahí sin llegar aquí. Si alguien entra por la dirección directa de
    // Botkeep o Render, se traen de R2 y se sirven desde este mismo origen (las fuentes .woff2 y los cursores necesitan mismo origen).
    if (!info?.isFile()) return proxySkin(req, res, rel)
  }
  if (!info?.isFile()) {
    if (path.extname(rel) && rel !== '/index.html') return send(res, 404, {}, 'No encontrado') // un archivo que no existe no cae al index
    rel = '/index.html'
    file = path.join(ROOT, rel)
    info = await stat(file).catch(() => null)
    if (!info) return send(res, 503, {}, 'La app no está compilada (falta dist/)')
  }

  // Solo la portada cuenta como visita: la app no tiene más rutas, y las inventadas (/admin, /wp-login…) que caen al index son escáneres.
  if (rel === '/index.html' && req.method === 'GET' && (pathname === '/' || pathname === '/index.html')) {
    countVisit(req, String(req.headers['x-forwarded-for'] ?? '').split(',')[0].trim() || req.socket.remoteAddress || '?')
  }

  const type = MIME[path.extname(file)] ?? 'application/octet-stream'
  const headers = { 'content-type': type, 'cache-control': cacheControl(rel), vary: 'accept-encoding' }

  if (acceptsGzip(req) && COMPRESSIBLE.test(type) && info.size > 512) {
    let c = staticCache.get(file)
    if (!c || c.mtime !== info.mtimeMs) {
      c = { mtime: info.mtimeMs, gz: await gzip(await readFile(file)) }
      staticCache.set(file, c)
    }
    headers['content-encoding'] = 'gzip'
    return send(res, 200, headers, req.method === 'HEAD' ? undefined : c.gz)
  }
  // Peticiones por rangos ("Range: bytes=0-"): las necesitan los vídeos (Safari no reproduce sin ellas; Chrome las usa al repetir el bucle).
  const range = /^bytes=(\d*)-(\d*)$/.exec(req.headers.range ?? '')
  if (range && (range[1] || range[2])) {
    const size = info.size
    let start = range[1] ? +range[1] : Math.max(0, size - +range[2])
    let end = range[1] && range[2] ? Math.min(+range[2], size - 1) : size - 1
    if (start >= size || start > end) return send(res, 416, { 'content-range': `bytes */${size}` }, '')
    res.writeHead(206, { 'x-content-type-options': 'nosniff', ...headers, 'accept-ranges': 'bytes', 'content-range': `bytes ${start}-${end}/${size}`, 'content-length': end - start + 1 })
    if (req.method === 'HEAD') return res.end()
    return void createReadStream(file, { start, end }).pipe(res)
  }
  res.writeHead(200, { 'x-content-type-options': 'nosniff', ...headers, 'accept-ranges': 'bytes', 'content-length': info.size })
  if (req.method === 'HEAD') return res.end()
  createReadStream(file).pipe(res)
}

/* ---------- servidor ---------- */
const SERVED_BY = process.env.SERVER_NAME || 'whengacha'
const server = http.createServer(async (req, res) => {
  // Marca de "esto lo respondió WhenGacha y no una página del host": la usa el Worker de respaldo (cloudflare/failover, REQUIRE_MARKER).
  res.setHeader('x-served-by', SERVED_BY)
  try {
    // Los escáneres de vulnerabilidades mandan rutas que no son URL válidas ("/\…", secuencias de escape): 400 sin ensuciar el log.
    let url
    try { url = new URL(req.url ?? '/', 'http://localhost') } catch { url = null }
    if (!url || url.host !== 'localhost') return send(res, 400, {}, 'Petición no válida')
    // WhenGacha Premium (apoyo, acceso por correo y sesión): las únicas rutas con POST. server/supporter.mjs
    if (url.pathname.startsWith('/api/')) return await handleApi(req, res, url)
    if (req.method !== 'GET' && req.method !== 'HEAD') return send(res, 405, { allow: 'GET, HEAD' }, 'Método no permitido')
    if (url.pathname === '/healthz') return send(res, 200, { 'content-type': 'text/plain' }, 'ok')
    // Datos (copias y proxy): sin robots ni herramientas de scraping (server/antiscrape.mjs), con límite por IP y sin indexar.
    if (url.pathname === '/proxy' || url.pathname.startsWith('/data/')) {
      const why = scraperReason(req)
      if (why) return send(res, 403, { 'content-type': 'text/plain; charset=utf-8', 'x-robots-tag': 'noindex, noai' }, 'No se permite la recolección automatizada de datos.')
      if (url.pathname.startsWith('/data/') && limited(clientIp(req))) return send(res, 429, { 'retry-after': '60' }, 'Demasiadas peticiones')
      res.setHeader('x-robots-tag', 'noindex, noai')
    }
    if (url.pathname === '/proxy') return await handleProxy(req, res, url)
    if (url.pathname === '/data/skin-live.json') { // vídeo/imagen de portada actual de cada juego, para las skins (server/skin-live.mjs)
      const body = JSON.stringify(getSkinLive())
      return send(res, 200, { 'content-type': 'application/json; charset=utf-8', 'cache-control': 'public, max-age=3600' }, req.method === 'HEAD' ? undefined : body)
    }
    if (url.pathname === '/data/upcoming.json') { // próximos gachas descubiertos en noticias + App Store (server/upcoming-live.mjs)
      const body = JSON.stringify(getUpcomingLive())
      return send(res, 200, { 'content-type': 'application/json; charset=utf-8', 'cache-control': 'public, max-age=1800' }, req.method === 'HEAD' ? undefined : body)
    }
    const data = /^\/data\/([a-z0-9]+)\.json$/.exec(url.pathname)
    if (data) { // copia de un juego generada por el recolector (ya normalizada)
      const snap = getSnapshot(data[1])
      if (!snap) return send(res, 404, { 'cache-control': 'no-store' }, 'Sin copia todavía')
      const body = JSON.stringify(snap)
      const headers = { 'content-type': 'application/json; charset=utf-8', 'cache-control': 'public, max-age=300', vary: 'accept-encoding' }
      if (acceptsGzip(req)) { headers['content-encoding'] = 'gzip'; return send(res, 200, headers, req.method === 'HEAD' ? undefined : await gzip(body)) }
      return send(res, 200, headers, req.method === 'HEAD' ? undefined : body)
    }
    return await handleStatic(req, res, url.pathname)
  } catch (err) {
    console.error('[server]', err)
    if (!res.headersSent) send(res, 500, {}, 'Error interno')
    else res.end()
  }
})

server.on('error', err => { console.error(`[server] no se pudo abrir ${HOST}:${PORT}: ${err.message}`); process.exit(1) })
process.on('unhandledRejection', err => console.error('[server] promesa sin capturar:', err))
server.listen(PORT, HOST, async () => {
  const built = await stat(path.join(ROOT, 'index.html')).then(() => true, () => false)
  console.log(`WhenGacha escuchando en ${HOST}:${PORT} (Node ${process.version}, caché máx. ${MAX_BYTES / 1024 / 1024} MB)`)
  startCollector().catch(err => console.error('[collector]', err))
  startSkinLive().catch(err => console.error('[skin-live]', err))
  if (process.env.UPCOMING_ENABLED !== '0') startUpcomingLive().catch(err => console.error('[upcoming]', err))
  if (envFileKeys.length) console.log(`[env] cargadas de .env: ${envFileKeys.join(', ')}`) // solo nombres, nunca valores
  const premium = supportProblems() // si el host no pasa las variables al proceso, aquí se ve cuáles (solo nombres)
  console.log(premium.length ? `[premium] desactivado. Faltan o no valen: ${premium.join(', ')}` : '[premium] activo')
  if (!built) console.error(`[server] AVISO: no existe ${ROOT}/index.html. La app no está compilada: ejecuta "npm run build:prod" y sube dist/.`)
})
for (const sig of ['SIGTERM', 'SIGINT']) process.on(sig, () => flushCache().finally(() => server.close(() => process.exit(0))))
