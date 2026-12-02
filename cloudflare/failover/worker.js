// Worker de Cloudflare delante del dominio de WhenGacha: manda cada visita al servidor principal (Botkeep) y, si no contesta,
// tarda demasiado o da un error 5xx, repite la misma petición en el de respaldo (Render). Guía: docs/cloudflare-worker.md
//
// Variables (wrangler.toml o panel del Worker → Settings → Variables):
//   PRIMARY         https://<dirección propia de Botkeep>   (NUNCA el dominio propio: el Worker se llamaría a sí mismo)
//   BACKUP          https://whengacha.onrender.com
//   TIMEOUT_MS      espera máxima al principal antes de pasar al respaldo (por defecto 8000)
//   REQUIRE_MARKER  "1" = una respuesta del principal sin la cabecera x-served-by (la pone server/index.mjs) cuenta como caída.
//                   Sirve para cuando el host enseña su propia página de "desplegando" con 200. Actívalo solo cuando el principal
//                   ya tenga la versión del servidor que pone esa cabecera, o todo iría al respaldo.

const HOP = ['host', 'cf-connecting-ip', 'cf-ipcountry', 'cf-ray', 'cf-visitor', 'cf-worker', 'x-real-ip', 'x-forwarded-for', 'x-forwarded-host', 'x-forwarded-proto']

function upstreamRequest(request, origin, body) {
  const url = new URL(request.url)
  const target = new URL(url.pathname + url.search, origin)
  const headers = new Headers(request.headers)
  for (const h of HOP) headers.delete(h)
  // IP real del visitante: el servidor limita intentos por IP (server/supporter.mjs, server/proxy.mjs) leyendo x-forwarded-for.
  headers.set('x-forwarded-for', request.headers.get('cf-connecting-ip') ?? '')
  headers.set('x-forwarded-host', url.host)
  headers.set('x-forwarded-proto', 'https')
  return new Request(target, { method: request.method, headers, body, redirect: 'manual' })
}

const isDown = (res, env) => res.status >= 500 || (env.REQUIRE_MARKER === '1' && !res.headers.get('x-served-by'))

// HSTS (13 nov 2026): el navegador recuerda durante 6 meses usar siempre https en este dominio (sin subdominios ni lista de precarga,
// que son difíciles de deshacer). El certificado lo pone Cloudflare (Let's Encrypt, *.whengacha.site).
const HSTS = 'max-age=15552000'

// Botkeep (su nginx) añade "X-Robots-Tag: noindex, nofollow" a TODO lo que sirve, para que no se indexen sus subdominios gratuitos.
// Pasado tal cual, Google no indexaba whengacha.site (Search Console, 14 nov 2026: "noindex en el encabezado X-Robots-Tag").
// Se quita en las páginas y solo quedan sin indexar los datos (/data/, /proxy, /api/), como pone server/index.mjs.
const PRIVATE = /^\/(data\/|proxy|api\/)/

function withVia(res, via, pathname) {
  const out = new Response(res.body, res)
  out.headers.set('x-whengacha-via', via)
  out.headers.set('strict-transport-security', HSTS)
  out.headers.delete('x-robots-tag')
  if (PRIVATE.test(pathname)) out.headers.set('x-robots-tag', 'noindex, noai')
  out.headers.set('x-content-type-options', 'nosniff') // nginx y el servidor la ponían dos veces
  return out
}

// Lee el objeto directamente del bucket (binding SKINS de wrangler.toml), con su ETag para que el navegador pueda revalidar (304).
async function serveSkin(request, url, env) {
  if (!env.SKINS) return null
  const key = decodeURIComponent(url.pathname.slice(1)) // "skins/<skin>/<archivo>"
  const obj = request.method === 'HEAD' ? await env.SKINS.head(key) : await env.SKINS.get(key, { onlyIf: request.headers })
  if (!obj) return null
  const headers = new Headers()
  obj.writeHttpMetadata(headers)
  headers.set('etag', obj.httpEtag)
  headers.set('cache-control', 'public, max-age=86400')
  headers.set('x-whengacha-via', 'r2')
  headers.set('strict-transport-security', HSTS)
  headers.set('x-content-type-options', 'nosniff')
  if (request.method === 'HEAD') { headers.set('content-length', String(obj.size)); return new Response(null, { headers }) }
  if (!('body' in obj)) return new Response(null, { status: 304, headers }) // onlyIf no se cumplió: el navegador ya la tiene
  return new Response(obj.body, { headers })
}

export default {
  async fetch(request, env) {
    // Visitas por http (escribir "whengacha.site" a secas, enlaces o marcadores antiguos): se mandan a https. Antes se servían tal cual y
    // el sitio salía "No seguro". GET/HEAD con 301; el resto con 308, que conserva el método y el cuerpo.
    const url = new URL(request.url)
    if (url.protocol === 'http:') {
      url.protocol = 'https:'
      return Response.redirect(url.toString(), request.method === 'GET' || request.method === 'HEAD' ? 301 : 308)
    }
    // Imágenes de las skins (1 dic 2026): ya no van en el repositorio (límite de 20 MB de Botkeep) sino en R2, carpeta skins/ del bucket de
    // los fondos (`npm run skins:sync`). Se sirven desde ahí con la caché de Cloudflare, sin pasar por Botkeep. Si R2 no la tiene, sigue
    // el camino de siempre (el servidor la busca en public/ o la trae de R2 él mismo).
    if (url.pathname.startsWith('/skins/') && (request.method === 'GET' || request.method === 'HEAD')) {
      const res = await serveSkin(request, url, env).catch(() => null)
      if (res) return res
    }
    if (!env.PRIMARY || !env.BACKUP) return new Response('Worker sin configurar: faltan PRIMARY o BACKUP', { status: 500 })
    // El cuerpo se lee una vez y se guarda: si el principal falla, el respaldo tiene que recibir el mismo (p. ej. el aviso de Ko-fi).
    const body = request.method === 'GET' || request.method === 'HEAD' ? undefined : await request.arrayBuffer()
    const timeout = Number(env.TIMEOUT_MS) || 8000

    let why
    try {
      const res = await fetch(upstreamRequest(request, env.PRIMARY, body), { signal: AbortSignal.timeout(timeout) })
      if (!isDown(res, env)) return withVia(res, 'primary', url.pathname)
      why = `HTTP ${res.status}${res.headers.get('x-served-by') ? '' : ' sin x-served-by'}`
    } catch (err) {
      why = err?.name === 'TimeoutError' ? `sin respuesta en ${timeout} ms` : String(err?.message ?? err)
    }
    console.log(`[failover] ${request.method} ${new URL(request.url).pathname} → respaldo (${why})`)
    try {
      return withVia(await fetch(upstreamRequest(request, env.BACKUP, body)), 'backup', url.pathname)
    } catch (err) {
      return new Response('WhenGacha no está disponible ahora mismo. Vuelve a intentarlo en unos minutos.', {
        status: 503, headers: { 'content-type': 'text/plain; charset=utf-8', 'retry-after': '60' } })
    }
  },
}
