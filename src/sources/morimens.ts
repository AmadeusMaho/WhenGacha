import { viaProxy } from '../net'
import type { Featured, GameEvent, Kind, Patch, PromoCode, RewardItem } from '../types'
import type { GameSync } from './ennead'
import { pullsIn } from './pulls'

/**
 * Morimens (Qookka / B.I.A.V. Studio; global, un servidor). Fuentes revisadas el 3 dic 2026:
 *  - **Kaiden.gg** (robots.txt "Allow: /"): /morimens/events/ y /morimens/banners/. Una ficha por evento y por banner
 *    (`<div id="banner-N" class="ks-row__panel" aria-label="Nombre">`) con su imagen, «Ran: November 30, 2026 — January 4, 2027», el tipo
 *    («Kind: Event / Missions / Login / Anniversary / Archives…») y los destacados con su retrato (`/img/morimens/awakeners/<slug>/fullHead.webp`,
 *    con el nombre en `alt`) y sus Ruedas del Destino (`/img/morimens/wheels/<slug>.webp`, el nombre en el texto que sigue).
 *    Kaiden da solo el día; en Morimens todo abre y cierra a las 09:00 (UTC+8), el reinicio diario: lo dicen el aviso de la 2.7.0 («runs from
 *    Nov 30 at 09:00 to Jan 4 at 09:00»), las propias fichas («From November 30 at 9:00 to January 4 at 9:00 (GMT+8)») y morimens.rest. Por eso
 *    cada día de Kaiden es ese día a las 01:00 UTC (hora exacta, no aproximada).
 *  - **Avisos oficiales en Steam** (app 3052450): «V2.7.0.0 Maintenance Announcement» trae el mantenimiento («on 11/30 from 08:00~12:00
 *    (UTC+8)»: la versión sale al acabar) y las recompensas de cada evento entre comillas («the gameplay event “To the Other Shore” … Available
 *    rewards total Silver ×800, Luminous Core ×6…»). La siguiente versión se estima al cierre del banner de personaje en curso.
 *  - **Códigos**: morimens.rest/codes (wiki independiente; tabla «Code / Reward / Status» con la fecha de cada informe). Solo «… active».
 * Tiradas (pulls.ts): 1 Luminous Core / Ethereal Core = 1 tirada del banner limitado; 200 Silver = 1 núcleo (Kaiden: «One Awaken: 200 Silver»;
 * wiki de Fandom, "Awaken"). Lo de pago (Premium Archives, Silver Prime, los 5x de 29,99 USD) no se cuenta.
 * Por ciclo: 2 páginas de Kaiden (caché 6 h, 3 s entre peticiones), 1 consulta a Steam (3 h) y 1 página de morimens.rest (12 h).
 */
export const MORIMENS_STEAM_APP = 3052450
const KAIDEN = 'https://www.kaiden.gg'
const STEAM = `https://api.steampowered.com/ISteamNews/GetNewsForApp/v2/?appid=${MORIMENS_STEAM_APP}&count=20&maxlength=0&format=json`
const CODES = 'https://www.morimens.rest/codes'
const HOUR = 3_600_000
const DAY = 24 * HOUR
/** Zona de los avisos y del reinicio diario (09:00). */
const TZ = 8
const RESET = 9

const iso = (t: number) => new Date(t).toISOString()
const key = (s: string) => s.toLowerCase().replace(/[^a-z0-9]+/g, '')
const MONTHS = ['january', 'february', 'march', 'april', 'may', 'june', 'july', 'august', 'september', 'october', 'november', 'december']
export const decode = (s: string) => s.replace(/&amp;/g, '&').replace(/&quot;/g, '"').replace(/&#x27;|&#39;|&apos;/g, "'").replace(/&lt;/g, '<').replace(/&gt;/g, '>')
  .replace(/&nbsp;/g, ' ').replace(/&#x([0-9a-f]+);/gi, (_m, h: string) => String.fromCodePoint(parseInt(h, 16))).replace(/&#(\d+);/g, (_m, d: string) => String.fromCodePoint(+d))
const text = (html: string) => decode(html.replace(/<[^>]+>/g, ' ')).replace(/[\s ]+/g, ' ').trim()

/** «November 30, 2026» → ese día a las 09:00 UTC+8 (01:00 UTC). */
export function kDay(s: string): number | null {
  const m = /([A-Za-z]+)\s+(\d{1,2}),\s*(\d{4})/.exec(s)
  const mo = m ? MONTHS.indexOf(m[1].toLowerCase()) : -1
  return m && mo >= 0 ? Date.UTC(+m[3], mo, +m[2], RESET - TZ) : null
}

export interface Card {
  id: string; name: string; image?: string; start: number; end: number; kind?: string
  faces: Featured[]; lines: string[]
}

/** Fichas de una página de Kaiden. Cada una acaba donde empieza la siguiente fila (`<li class="ks-row`), que trae la vista previa de otra. */
export function kaidenCards(html: string): Card[] {
  const out: Card[] = []
  const re = /<div id="banner-(\d+)" class="ks-row__panel[^"]*"[^>]*aria-label="([^"]*)"/g
  for (const m of html.matchAll(re)) {
    const from = m.index ?? 0
    const ends = [html.indexOf('<li class="ks-row', from), html.indexOf('class="ks-row__panel', from + 40)].filter(x => x > 0)
    const blk = html.slice(from, ends.length ? Math.min(...ends) : from + 40_000)
    const dd = new Map([...blk.matchAll(/<dt[^>]*>([^<]*)<\/dt>\s*<dd[^>]*>([^<]*)<\/dd>/g)].map(x => [decode(x[1]).trim().toLowerCase(), decode(x[2]).trim()]))
    const ran = dd.get('ran') ?? ''
    const [a, b] = ran.split(/\s+[—–-]\s+/)
    const start = a ? kDay(a) : null, end = b ? kDay(b) : null
    // «Since April 6, 2026», «Always available»: permanentes, no se listan.
    if (start == null || end == null || end <= start) continue
    const image = /<img src="(\/img\/morimens\/(?:events|banners)\/[^"]+)"/.exec(blk)?.[1]
    const faces: Featured[] = []
    for (const f of blk.matchAll(/<img src="(\/img\/morimens\/(awakeners|wheels)\/([^"/]+)(?:\/fullHead)?\.webp)"[^>]*?alt="([^"]*)"[^>]*>([\s\S]{0,400})/g)) {
      // Awakener: el nombre en `alt`; Rueda: el primer texto tras la imagen.
      const name = decode(f[4]).trim() || text(f[5]).split(/\s{2,}| (?=SR |SSR |Starting|Opens)/)[0]?.trim()
      if (!name || /circularHead/.test(f[1]) || faces.some(x => key(x.name) === key(name))) continue
      faces.push({ name, icon: `${KAIDEN}${f[1]}`, rarity: 5, ...(f[2] === 'wheels' ? { tag: 'Wheel of Destiny' } : {}) })
    }
    const lines = [...blk.matchAll(/<li[^>]*>([\s\S]*?)<\/li>/g)].map(x => text(x[1])).filter(Boolean)
    out.push({ id: m[1], name: decode(m[2]).trim(), image: image ? `${KAIDEN}${image}` : undefined, start, end, kind: dd.get('kind'), faces, lines })
  }
  return out
}

/** Modos de combate (jefes, torres, pruebas): desafíos. */
const CHALLENGE = /astral sea|d-tide|phantasmal dive|traphase|trial|boss|crisis/i
/** Pases de pago, compras, paquetes de 5x de pago y la rotación diaria de reposiciones («When the Galaxy Shines», un banner al día): menores. */
const MINOR = /when the galaxy shines|ex stellis|extraction|stars in full bloom|^faded legacy:|^astral reign:|before memories fade|homecoming stars|turntable|preorder/i

interface NewsItem { title: string; contents: string; date: number; feedname: string; url?: string }

/** BBCode de Steam → líneas. */
export function steamLines(bb: string): string[] {
  return decode(bb.replace(/\[img[^\]]*\][\s\S]*?\[\/img\]/gi, '').replace(/\{STEAM_CLAN_IMAGE\}\S*/g, '')
    .replace(/\\\[/g, '[').replace(/\\\]/g, ']').replace(/\[\/?(?:p|h\d|list|olist|\*|b|i|u|url[^\]]*)\]/gi, '\n'))
    .split('\n').map(l => l.replace(/[\s ]+/g, ' ').trim()).filter(Boolean)
}

/** Lo de pago dentro de un aviso: no son recompensas que se ganen jugando. */
const PAID = /premium archives|silver prime|usd|purchase|extract/i

/** «Silver ×800, Luminous Core ×6, Pure Core ×6» → objetos (sumados por nombre). */
export function rewardsIn(lines: string[]): RewardItem[] {
  const out = new Map<string, number>()
  for (const l of lines) {
    if (PAID.test(l)) continue
    for (const m of l.matchAll(/([A-Z][A-Za-z'’:\- ]{1,48}?)\s*×\s?([\d,]+)/g)) {
      const name = m[1].replace(/^(?:.*?\b(?:total|earn|rewards?|claim|receive|get|plus)\s+)/i, '').replace(/^(?:and|or|the)\s+/i, '').replace(/^.*:\s*/, '').trim()
      if (!name || !/^[A-Z]/.test(name)) continue
      out.set(name, (out.get(name) ?? 0) + Number(m[2].replace(/,/g, '')))
    }
  }
  return [...out].map(([name, amount]) => ({ name, amount }))
}

/** Líneas del aviso que hablan de un evento: desde la que lo nombra («“To the Other Shore”» o «【… To the Other Shore】») hasta el siguiente apartado. */
export function linesFor(name: string, lines: string[]): string[] {
  const k = key(name)
  const i = lines.findIndex(l => [...l.matchAll(/[“"]([^”"]{2,80})[”"]|【([^】]+)】/g)].some(m => key(m[1] ?? m[2] ?? '').endsWith(k)))
  if (i < 0) return []
  const out = [lines[i]]
  for (let j = i + 1; j < lines.length && !/^【/.test(lines[j]) && !/^[IVX]+\.\s/.test(lines[j]); j++) {
    // Otro evento entre comillas al mismo nivel («● The special event “Blossom Court” returns…»): corta.
    if (/^●/.test(lines[j]) && /[“"][^”"]+[”"]/.test(lines[j]) && !key(lines[j]).includes(k)) break
    out.push(lines[j])
  }
  return out
}

export function morimensEvents(gameId: string, events: Card[], banners: Card[], notice: string[], now = Date.now()): GameEvent[] {
  const out: GameEvent[] = []
  const add = (c: Card, kind: Kind) => {
    if (c.end < now - 3 * DAY) return
    const items = rewardsIn(linesFor(c.name, notice))
    const pulls = items.length ? pullsIn(gameId, items.map(i => `${i.name} ×${i.amount}`)).pulls : 0
    const minor = MINOR.test(c.name) || /archives/i.test(c.kind ?? '')
    out.push({
      id: `${gameId}:${kind}:kaiden:${c.id}`, gameId, kind, title: c.name, image: c.image, start: iso(c.start), end: iso(c.end),
      description: c.lines.slice(0, 3).join(' ').slice(0, 400) || undefined,
      items, pulls, featured: c.faces, official: true, source: 'api', ...(minor ? { minor: true } : {}),
    })
  }
  for (const c of events) add(c, CHALLENGE.test(c.name) ? 'challenge' : 'event')
  for (const c of banners) add(c, 'banner')
  return out
}

/** «V2.7.0.0 Maintenance Announcement» + «maintenance on 11/30 from 08:00~12:00 (UTC+8)» → versión al acabar el mantenimiento. */
export function versionOf(gameId: string, post: NewsItem): Patch | null {
  const v = /V(\d+\.\d+\.\d+)(?:\.\d+)?\s+Maintenance/i.exec(post.title)?.[1]
  if (!v) return null
  const posted = post.date * 1000
  const m = /on (\d{1,2})\/(\d{1,2}) from (\d{1,2}):(\d{2})\s*[~\-–]\s*(\d{1,2}):(\d{2})\s*\(UTC\+?(\d{1,2})\)/i.exec(steamLines(post.contents).join(' '))
  if (!m) return null
  const y = new Date(posted).getUTCFullYear()
  let at = Date.UTC(y, +m[1] - 1, +m[2], +m[5] - +m[7], +m[6])
  if (at < posted - 60 * DAY) at = Date.UTC(y + 1, +m[1] - 1, +m[2], +m[5] - +m[7], +m[6])
  return { id: `${gameId}:patch:${v}`, gameId, version: v, date: iso(at), notes: '', source: 'api' }
}

/** Tabla «Code / Reward / Status» de morimens.rest: la primera de la página son los activos. */
export function morimensCodes(html: string): PromoCode[] {
  const t = /<table><thead><tr><th>Code<\/th><th>Reward<\/th><th>Status<\/th><\/tr><\/thead><tbody>([\s\S]*?)<\/tbody>/.exec(html)?.[1] ?? ''
  const out: PromoCode[] = []
  for (const r of t.matchAll(/<tr><td>([^<]+)<\/td><td>([^<]*)<\/td><td>([^<]*)<\/td><\/tr>/g)) {
    if (!/active|confirmed|working/i.test(r[3]) || /expired|conflicting/i.test(r[3])) continue
    out.push({ code: decode(r[1]).trim(), rewards: decode(r[2]).split(/,\s*/).map(x => x.trim()).filter(Boolean) })
  }
  return out
}

async function getText(url: string): Promise<string> {
  const res = await fetch(viaProxy(url))
  if (!res.ok) throw new Error(`${url} → HTTP ${res.status}`)
  return res.text()
}

export async function syncMorimens(gameId: string, now = Date.now()): Promise<GameSync> {
  const [evHtml, bnHtml, news, codesHtml] = await Promise.all([
    getText(`${KAIDEN}/morimens/events/`), getText(`${KAIDEN}/morimens/banners/`),
    getText(STEAM).then(t => (JSON.parse(t) as { appnews?: { newsitems?: NewsItem[] } }).appnews?.newsitems ?? []).catch(() => [] as NewsItem[]),
    getText(CODES).catch(() => ''),
  ])
  const posts = news.filter(n => n.feedname === 'steam_community_announcements')
  // El aviso de la versión en curso (el más reciente) da las recompensas; los anteriores, las de lo que siga abierto.
  const notice = posts.filter(p => /maintenance announcement|version outlook/i.test(p.title)).flatMap(p => steamLines(p.contents))
  const events = morimensEvents(gameId, kaidenCards(evHtml), kaidenCards(bnHtml), notice, now)
  const patches = posts.map(p => versionOf(gameId, p)).filter((p): p is Patch => !!p)
    .filter((p, i, a) => a.findIndex(x => x.version === p.version) === i).sort((a, b) => +new Date(a.date) - +new Date(b.date))
  // Siguiente versión, estimada: al cerrar el banner de personaje en curso (cada banner nuevo llega con una versión).
  const last = patches[patches.length - 1]
  const main = events.filter(e => e.kind === 'banner' && !e.minor && e.featured.some(f => !f.tag) && +new Date(e.end) - +new Date(e.start) > 14 * DAY)
    .sort((a, b) => +new Date(b.end) - +new Date(a.end))[0]
  if (last && main && +new Date(main.end) > +new Date(last.date) + 7 * DAY) {
    const [x, y, z] = last.version.split('.').map(Number)
    last.end = main.end
    patches.push({ id: `${gameId}:patch:${x}.${y}.${z + 1}`, gameId, version: `${x}.${y}.${z + 1}`, date: main.end, notes: '', source: 'api', estimated: true })
  }
  return { events, patches, codes: codesHtml ? morimensCodes(codesHtml) : [] }
}

/**
 * Iconos de los objetos (3 dic 2026): la wiki de Fandom (morimens.fandom.com, archivos «Nombre.png»; consultados por su API de imágenes). Sin
 * icono en ninguna fuente: Ethereal Core, Dreamspark, Dreamshard, Mimetic Crystal (ni Fandom ni Kaiden ni morimens.rest los tienen).
 */
const FANDOM = 'https://static.wikia.nocookie.net/forget-last-night-morimens/images'
export const MORIMENS_ICONS = new Map(Object.entries({
  silver: '0/0b/Silver.png', 'luminous core': '6/68/Luminous_Core.png', 'pure core': 'b/b5/Pure_Core.png', 'token of concord': 'c/cc/Token_of_Concord.png',
  'aetheric shard': '4/4f/Aetheric_Shard.png', exp: '7/77/EXP.png', 'gnosis primer': 'b/b2/Gnosis_Primer.png', 'investigation badge': 'e/e7/Investigation_Badge.png',
  'remembrance quill': '0/03/Remembrance_Quill.png', 'rose scrip': 'f/f1/Rose_Scrip.png', 'thousand faces seal': 'c/c6/Thousand_Faces_Seal.png',
}).map(([k, v]) => [k, `${FANDOM}/${v}/revision/latest`]))
