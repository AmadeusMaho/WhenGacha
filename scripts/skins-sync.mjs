#!/usr/bin/env node
/*
 * Sube a R2 las imágenes de las skins (public/skins/ → bucket whengacha-fondos, carpeta skins/).
 *
 * Desde el 1 dic 2026 public/skins/ no se versiona: Botkeep importa el repositorio con un límite de 20 MB y 1000 archivos, y las skins
 * solas eran 14 MB y casi 500 archivos. Las imágenes viven en R2 y el Worker de Cloudflare las sirve en la misma dirección de siempre
 * (/skins/<skin>/<archivo>), así que el CSS no cambia. Ver "Imágenes de las skins en R2" en src/skins/README.md.
 *
 * Uso (en la carpeta app, con la sesión de `npx wrangler login`):
 *   npm run skins:sync            sube lo nuevo o cambiado (compara el MD5 de cada archivo con el ETag que da R2)
 *   npm run skins:sync -- --dry   solo lista lo que subiría
 *   npm run skins:sync -- pjsk    solo esa skin
 * Hazlo antes de cada push que añada o cambie imágenes de una skin: si no, en la web salen rotas.
 */
import { spawn } from 'node:child_process'
import { createHash } from 'node:crypto'
import { readFile, readdir } from 'node:fs/promises'
import path from 'node:path'
import { fileURLToPath } from 'node:url'

const APP = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..')
const SKINS = path.join(APP, 'public', 'skins')
const BUCKET = 'whengacha-fondos'
const CDN = 'https://fondos.whengacha.site'
// Mismo nombre puede cambiar de contenido (se rehace una imagen): un día de caché, no "immutable".
const CACHE = 'public, max-age=86400'
const TYPES = { '.webp': 'image/webp', '.png': 'image/png', '.jpg': 'image/jpeg', '.jpeg': 'image/jpeg', '.svg': 'image/svg+xml',
  '.gif': 'image/gif', '.woff2': 'font/woff2', '.ttf': 'font/ttf', '.otf': 'font/otf', '.cur': 'image/x-icon', '.ico': 'image/x-icon', '.mp4': 'video/mp4', '.json': 'application/json' }

const args = process.argv.slice(2)
const dry = args.includes('--dry')
const only = args.filter(a => !a.startsWith('--'))

async function walk(dir) {
  const out = []
  for (const e of await readdir(dir, { withFileTypes: true })) {
    const p = path.join(dir, e.name)
    if (e.isDirectory()) out.push(...await walk(p))
    else if (!e.name.startsWith('.')) out.push(p)
  }
  return out
}

/** ETag actual en R2 (sin comillas) o null. La consulta lleva un parámetro único para no leer una copia vieja de la caché de Cloudflare. */
async function remoteEtag(key) {
  for (let i = 0; i < 3; i++) {
    try {
      const r = await fetch(`${CDN}/${key}?sync=${Date.now()}${i}`, { method: 'HEAD' })
      if (r.status === 404) return null
      if (r.ok) return (r.headers.get('etag') ?? '').replace(/^W\//, '').replace(/"/g, '')
    } catch { /* se reintenta */ }
  }
  return null
}

function wrangler(argv) {
  return new Promise(resolve => {
    let err = ''
    const p = spawn('npx', ['wrangler', ...argv], { cwd: APP, shell: true })
    p.stderr.on('data', d => { err += d })
    p.stdout.on('data', d => { if (/error|✘/i.test(String(d))) err += d })
    p.on('close', code => resolve({ code, err }))
  })
}

const q = s => `"${s}"`

async function pool(items, n, fn) {
  let i = 0
  await Promise.all(Array.from({ length: n }, async () => { while (i < items.length) await fn(items[i++]) }))
}

const files = (await walk(SKINS)).filter(f => !only.length || only.includes(path.relative(SKINS, f).split(path.sep)[0]))
console.log(`${files.length} archivos en public/skins${only.length ? ` (${only.join(', ')})` : ''}. Comparando con R2…`)

const todo = []
let unknown = 0
await pool(files, 16, async f => {
  const key = 'skins/' + path.relative(SKINS, f).split(path.sep).join('/')
  if (!TYPES[path.extname(f).toLowerCase()]) { unknown++; console.warn(`  tipo desconocido, se omite: ${key}`); return }
  const md5 = createHash('md5').update(await readFile(f)).digest('hex')
  if ((await remoteEtag(key)) !== md5) todo.push({ f, key })
})
todo.sort((a, b) => a.key.localeCompare(b.key))
console.log(`${todo.length} para subir, ${files.length - todo.length - unknown} ya al día.`)
if (dry) { for (const t of todo) console.log('  ' + t.key); process.exit(0) }

let done = 0
const failed = []
await pool(todo, 6, async ({ f, key }) => {
  const type = TYPES[path.extname(f).toLowerCase()]
  const { code, err } = await wrangler(['r2', 'object', 'put', q(`${BUCKET}/${key}`), '--file', q(f), '--content-type', q(type), '--cache-control', q(CACHE), '--remote'])
  done++
  if (code !== 0) { failed.push(key); console.error(`  ✘ ${key}: ${err.trim().split('\n').pop()}`) }
  else console.log(`  [${done}/${todo.length}] ${key}`)
})
if (failed.length) {
  console.error(`\n${failed.length} sin subir. ¿Sesión de wrangler iniciada? (npx wrangler login). Vuelve a ejecutarlo: solo sube lo que falte.`)
  process.exit(1)
}
console.log('\nListo. Lo cambiado puede tardar hasta un día en verse si Cloudflare ya tenía la versión anterior en caché.')
