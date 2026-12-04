import { viaProxy } from '../net'
import type { Featured, GameEvent, Kind, Patch, RewardItem } from '../types'
import type { GameSync } from './ennead'
import { pullsIn } from './pulls'

/**
 * Petit Planet (HoYoverse; salió el 4 dic 2026 a las 09:00 UTC+8 en PC, iOS y Android). Fuentes revisadas el 4 dic 2026:
 *  - **Avisos oficiales de HoYoLAB** (cuenta oficial del juego, `gids=10`; la misma API pública que ya se usa para HI3): la lista de "Notices"
 *    (type=1, 20 últimos) y cada aviso de banner o de evento (`getPostFull`, su texto en `structured_content`). Un aviso por banner
 *    («Limited-Time Starsea Call: The Astral Dreamseeker and Galactic Dreamseeker outfits are now available…») y por evento
 *    («"Seven Cups of Tea Beneath the Boughs" Event Details»), con su imagen y su «⭐Event Period⭐»:
 *      «After launch on 2026/12/04 – 2027/01/13 05:59:59 (Server Time)» → hora de cada servidor (servers.ts desplaza desde Asia, UTC+8);
 *      «After launch on 2026/12/04 – 2027/02/24 05:29:59 (UTC+8)» → el mismo instante en todos (`servers`);
 *      «Available after launch on December 4, 2026» → sin fin (`open`; acaban al reclamar todo).
 *    Cuatro servidores: América (UTC-5), Asia (UTC+8), Europa (UTC+1) y TW/HK/MO (UTC+8) (FAQ oficial del lanzamiento); reinicio diario a las
 *    06:00 de cada uno (aviso de "Seven Cups of Tea…" y Game8 "Server Reset Times").
 *  - Gacha (Starsea Call): no hay personajes. Los banners «New Curios» (limitados) dan trajes y muebles con Curio Sea Whistles; los «Seasonal Picks»
 *    dan Yarn/Blocks con Sea Whistles para canjear el traje o el mueble de temporada. Un aviso con dos trajes («The Cloud Waltz and Unfallen
 *    Rain outfits») son dos banners: cada uno lleva su propio contador. Los destacados son los conjuntos (retrato: el arte del aviso).
 *  - Lo próximo: HoYoverse aún no ha publicado avisos de la 1.1 ni de los banners siguientes («More clothing items are also coming soon»). La
 *    Season of Snowfall (temporada con pase, 11 dic 2026 – 22 feb 2027) solo sale en guías (outputlag, la cuenta atrás del juego): va en `KNOWN`
 *    como estimada hasta que haya aviso oficial. La versión siguiente se estima al cierre del banner más largo (Floradise, 24 feb 2027).
 *  - Códigos: Game8 (codes.ts, `GAME8_CODES`). Sin página en PocketGamer (4 dic 2026).
 * Tiradas (pulls.ts): Curio Sea Whistle y Sea Whistle = 1 tirada; 80 / 60 Starberries cada uno en la tienda. Los Lucasprouts no cuentan: en la
 * versión de lanzamiento no se canjean por silbatos (outputlag, 3 dic 2026; en las betas sí).
 * Por ciclo: 1 lista + hasta 8 avisos de HoYoLAB (caché de 6 h, 3 s entre peticiones).
 */
const HOYOLAB = 'https://bbs-api-os.hoyolab.com/community/post/wapi'
const HOUR = 3_600_000
const DAY = 24 * HOUR
/** Hora de los avisos ("Server Time") = servidor de Asia. */
const TZ = 8
/** Salida del juego: 4 dic 2026 09:00 (UTC+8), a la vez en todo el mundo (FAQ oficial). */
export const LAUNCH = Date.UTC(2026, 11, 4, 1)
const DETAILS = 8
/** Servidores que no son la base (Asia): con una hora en UTC+8 fija, el mismo instante en todos. */
const OTHERS = ['na', 'eu', 'tw']

const iso = (t: number) => new Date(t).toISOString()
const MONTHS = ['january', 'february', 'march', 'april', 'may', 'june', 'july', 'august', 'september', 'october', 'november', 'december']

interface Post { post_id: string; subject: string; created_at: number; structured_content?: string; content?: string }
interface ListItem { post: Post; cover_list?: { url: string }[]; image_list?: { url: string }[] }

/** `structured_content` (Delta de Quill: `[{insert: "texto"}, {insert: {image: url}}]`) → texto e imágenes. */
export function postText(structured: string): { lines: string[]; images: string[] } {
  let ops: { insert: unknown }[] = []
  try { ops = JSON.parse(structured) } catch { return { lines: [], images: [] } }
  let txt = ''
  const images: string[] = []
  for (const o of ops) {
    if (typeof o.insert === 'string') txt += o.insert
    else if (o.insert && typeof o.insert === 'object' && 'image' in o.insert) images.push(String((o.insert as { image: string }).image))
  }
  return { lines: txt.split('\n').map(l => l.replace(/[\s ]+/g, ' ').trim()).filter(Boolean), images }
}

/** «2026/12/04», «2027/01/13 05:59:59» o «December 4, 2026» → ms en la zona dada; sin hora, 00:00. */
function when(s: string, tz: number): number | null {
  const a = /(\d{4})\/(\d{1,2})\/(\d{1,2})(?:\s+(\d{1,2}):(\d{2})(?::(\d{2}))?)?/.exec(s)
  if (a) return Date.UTC(+a[1], +a[2] - 1, +a[3], (a[4] ? +a[4] : 0) - tz, a[5] ? +a[5] : 0, a[6] ? +a[6] : 0)
  const b = /([A-Z][a-z]+)\s+(\d{1,2}),\s*(\d{4})(?:\s+(\d{1,2}):(\d{2}))?/.exec(s)
  const mo = b ? MONTHS.indexOf(b[1].toLowerCase()) : -1
  return b && mo >= 0 ? Date.UTC(+b[3], mo, +b[2], (b[4] ? +b[4] : 0) - tz, b[5] ? +b[5] : 0) : null
}

export interface Period { start: number; end: number | null; fixed: boolean; afterLaunch: boolean }

/**
 * La línea siguiente a «Event Period»: «After launch on 2026/12/04 – 2027/01/13 05:59:59 (Server Time)», «2026/12/24 10:00 – 2027/01/13
 * 05:59:59 (UTC+8)», «Available after launch on December 4, 2026». «After launch» = la salida (09:00 UTC+8); «(UTC+8)» = mismo instante en todo
 * el mundo; «(Server Time)» = hora de cada servidor.
 */
export function periodOf(lines: string[]): Period | null {
  const i = lines.findIndex(l => /event period|availability|duration/i.test(l))
  const l = i >= 0 ? (/:\s*\S/.test(lines[i]) ? lines[i].replace(/^.*?:\s*/, '') : lines[i + 1] ?? '') : ''
  if (!l) return null
  const fixed = /\(UTC\+8\)|\(UTC\+08:00\)/i.test(l)
  const [a, b] = l.split(/\s+[–—~-]\s+/)
  const afterLaunch = /after (?:the )?launch|after the game launches/i.test(a)
  // «After launch on 2026/12/04»: la fecha es la del día; la hora, la de la salida.
  const start = afterLaunch ? LAUNCH : when(a, TZ)
  if (start == null) return null
  const end = b ? when(b, TZ) : null
  return { start, end: end != null && end > start ? end : null, fixed, afterLaunch }
}

/** «The Astral Dreamseeker and Galactic Dreamseeker outfits», «Floradise furniture set», «Sprouting Star furniture set» → conjuntos y tipo. */
export function setsOf(subject: string): { names: string[]; tag: 'Outfit' | 'Furniture' } | null {
  const m = /Starsea Call:\s*(?:The\s+)?(.+?)\s+(outfits?(?: sets?)?|furniture(?: sets?)?)\b/i.exec(subject)
  if (!m) return null
  const names = m[1].split(/\s*,\s*|\s+and\s+|\s*&\s*/).map(s => s.trim()).filter(Boolean)
  return names.length ? { names, tag: /furniture/i.test(m[2]) ? 'Furniture' : 'Outfit' } : null
}

/** Recompensas con cifra: «claim 10 Curio Sea Whistles», «a total of 10 Sea Whistles», «Bazaar Jellies ×100, Sproutling Outfit». */
export function rewardsOf(lines: string[]): RewardItem[] {
  const out = new Map<string, number>()
  const add = (name: string, n: number) => {
    const k = name.trim().replace(/^(?:the|a|an|your|total of)\s+/i, '').replace(/[.,;:!]+$/, '')
    if (!k || !/^[A-Z]/.test(k) || k.split(/\s+/).length > 6) return
    const one = k.replace(/(Whistle|Card|Ticket|Firework|Special|Box)s$/, '$1')
    out.set(one, (out.get(one) ?? 0) + n)
  }
  // Palabras de un nombre: con mayúscula, o «&» («Blissful Floral & Fruit Tea»). Cifras sin la coma de detrás («×100, Bestie…»).
  const NAME = String.raw`(?:(?:[A-Z][\w'’-]*|&)\s?){1,6}`
  const NUM = String.raw`(\d{1,3}(?:,\d{3})+|\d+)`
  for (const l of lines) {
    if (/purchase|top[- ]?up|bundle|starberr(?:y|ies) ×|discount|% off/i.test(l)) continue
    // «claim 10 Curio Sea Whistles»; no la cifra de un «×N» anterior.
    for (const m of l.matchAll(new RegExp(String.raw`(?<![×x]\s?)\b${NUM}\s+(${NAME})`, 'g'))) add(m[2], Number(m[1].replace(/,/g, '')))
    for (const m of l.matchAll(new RegExp(String.raw`(${NAME})\s*[×x]\s?${NUM}`, 'g'))) add(m[1], Number(m[2].replace(/,/g, '')))
    // Recompensas sin cifra tras «rewards:» («Sproutling Outfit, Bazaar Jellies ×100, Bestie Star-Light…»): cuentan 1.
    const list = /rewards?:\s*(.+)$/i.exec(l)?.[1]
    if (list) for (const part of list.split(/,\s*|\s+and\s+/)) {
      const name = part.replace(/[.]+$/, '').trim()
      if (/^[A-Z][\w'’-]*(?:\s(?:[A-Z][\w'’-]*|&)){0,5}$/.test(name) && !out.has(name)) out.set(name, 1)
    }
  }
  return [...out].filter(([name]) => !/^(?:Lv|Event|Starsea Calls?|Planet Tenders?|December|January|February)\b/i.test(name))
    .map(([name, amount]) => ({ name, amount, ...(PETIT_ICONS.get(name.toLowerCase()) ? { icon: PETIT_ICONS.get(name.toLowerCase()) } : {}) }))
}

/** Lo que llega por Starsea Call (gacha); el resto de avisos con periodo son eventos. Pase de pago, recargas y tienda: no se listan. */
const SKIP = /curio emporium|known issues|top-?up|community guidelines|fair play|feedback|statement|instagram|recommended devices|pre-download|faq|content creation/i

export function petitEvents(gameId: string, posts: { post: Post; image?: string; lines: string[]; images: string[] }[], now = Date.now()): GameEvent[] {
  const out: GameEvent[] = []
  for (const { post, image, lines, images } of posts) {
    if (SKIP.test(post.subject)) continue
    const p = periodOf(lines)
    if (!p) continue
    const open = p.end == null
    // Sin fin (eventos de novato: acaban al reclamarlo todo): una barra de 30 días que no se muestra. Los de hace más de 45 días ya no se listan.
    const end = p.end ?? Math.ceil((Math.max(p.start, now) + 30 * DAY) / DAY) * DAY
    if (end < now - 3 * DAY || (open && p.start < now - 45 * DAY)) continue
    const art = images[0] ?? image
    const fixed = p.fixed ? { servers: Object.fromEntries(OTHERS.map(s => [s, { start: iso(p.start), end: iso(end) }])) } : {}
    const base = { gameId, start: iso(p.start), end: iso(end), image: art, official: true, source: 'api' as const, ...(open ? { open: true } : {}), ...fixed }
    const sets = /starsea call/i.test(post.subject) ? setsOf(post.subject) : null
    if (sets) {
      // New Curios (Curio Sea Whistles, limitados) o Seasonal Picks (Sea Whistles → Yarn/Blocks para canjear).
      const curio = /curio sea whistles?/i.test(lines.join(' '))
      for (const name of sets.names) {
        // Retrato: el arte del aviso (los conjuntos no tienen icono propio en ninguna fuente). El recolector hace lo mismo (`bannerArtAsFace`),
        // pero así también lo tiene la app cuando consulta las fuentes ella misma.
        const featured: Featured[] = [{ name, tag: sets.tag, ...(art ? { icon: art } : {}) }]
        out.push({ ...base, id: `${gameId}:banner:hoyolab:${name.toLowerCase().replace(/[^a-z0-9]+/g, '-')}`, kind: 'banner', title: name,
          description: curio ? '⟦d.ppCurio⟧' : '⟦d.ppSeasonal⟧', items: [], featured, pulls: 0 })
      }
      continue
    }
    const title = /^"([^"]+)"|^“([^”]+)”/.exec(post.subject)
    const name = (title?.[1] ?? title?.[2] ?? post.subject.replace(/\s*(?:Event Details|Event Now Live!?|Now Live!?|Is Now Live!?).*$/i, '')).trim()
    if (!name) continue
    const items = rewardsOf(lines.slice(lines.findIndex(l => /event details|rewards?/i.test(l)) + 1))
    const pulls = items.length ? pullsIn(gameId, items.map(i => `${i.name} ×${i.amount}`)).pulls : 0
    const kind: Kind = /challenge|trial|tournament/i.test(name) ? 'challenge' : 'event'
    // Eventos web (se juegan en la página del evento, no en el juego): menores.
    const minor = /web event|event page|log in to your hoyoverse account/i.test(lines.join(' '))
    out.push({ ...base, id: `${gameId}:${kind}:hoyolab:${post.post_id}`, kind, title: name,
      description: lines.find(l => /^\d\.\s/.test(l))?.replace(/^\d\.\s*/, '').slice(0, 300), items, featured: [], pulls, ...(minor ? { minor: true } : {}) })
  }
  return out
}

/**
 * Lo anunciado sin aviso oficial todavía (fechas de guías y de la cuenta atrás del juego, no de HoYoverse): estimado. En cuanto un aviso de HoYoLAB
 * lo nombre, se descarta (manda el aviso). Revisar al publicar la 1.1.
 */
const KNOWN: { title: string; start: string; end: string; description: string }[] = [
  // outputlag "Events and Free Whistles" y "Gacha Explained" (3 dic 2026): empieza el 11 dic 2026 a las 06:00 (UTC+8) y el contador del juego
  // acaba hacia el 22 feb 2027, 06:00 (hora de América): temporada con pase (Travel Pass) y Snowspring Archiboos para los recuerdos de los vecinos.
  { title: 'Season of Snowfall', start: '2026-12-10T22:00:00Z', end: '2027-02-21T22:00:00Z', description: '⟦d.ppSeason⟧' },
]

export function petitKnown(gameId: string, events: GameEvent[], now = Date.now()): GameEvent[] {
  const k = (s: string) => s.toLowerCase().replace(/[^a-z0-9]/g, '')
  return KNOWN.filter(x => Date.parse(x.end) > now && !events.some(e => k(e.title).includes(k(x.title))))
    .map(x => ({ id: `${gameId}:event:known:${k(x.title)}`, gameId, kind: 'event' as const, title: x.title, description: x.description, start: x.start, end: x.end,
      items: [], featured: [], pulls: 0, precision: 'estimated' as const, source: 'api' as const }))
}

/**
 * Versiones: la 1.0 con la salida; la siguiente, estimada al cierre del banner que más dura (Floradise: 24 feb 2027 05:29:59 UTC+8, justo antes de
 * un mantenimiento). Un aviso «Version X.Y … Update/Maintenance» con «2027/02/24 06:00 (UTC+8)» y «about 5 hours» da la real.
 */
export function petitPatches(gameId: string, posts: { post: Post; lines: string[] }[], events: GameEvent[]): Patch[] {
  const out: Patch[] = [{ id: `${gameId}:patch:1.0`, gameId, version: '1.0', date: iso(LAUNCH), notes: '', source: 'api' }]
  for (const { post, lines } of posts) {
    const v = /\bVersion (\d+\.\d+)\b/i.exec(post.subject)?.[1]
    if (!v || v === '1.0' || !/update|maintenance/i.test(post.subject) || out.some(p => p.version === v)) continue
    const l = lines.find(x => /\d{4}\/\d{1,2}\/\d{1,2} \d{1,2}:\d{2}/.test(x) && /UTC\+8/i.test(x))
    const at = l ? when(l, TZ) : null
    if (at == null) continue
    const hours = Number(/(?:about|approximately|around)\s+(\d+)\s+hours?/i.exec(lines.join(' '))?.[1] ?? 5)
    out.push({ id: `${gameId}:patch:${v}`, gameId, version: v, date: iso(at + hours * HOUR), notes: '', source: 'api' })
  }
  out.sort((a, b) => Date.parse(a.date) - Date.parse(b.date))
  for (let i = 0; i + 1 < out.length; i++) out[i].end = out[i + 1].date
  const last = out[out.length - 1]
  const longest = events.filter(e => e.kind === 'banner' && !e.open).map(e => Date.parse(e.end)).sort((a, b) => b - a)[0]
  if (longest && longest > Date.parse(last.date) + 14 * DAY) {
    const [x, y] = last.version.split('.').map(Number)
    // El cierre (…05:29:59) va justo antes del mantenimiento: la versión sale unas 5 h después.
    const at = Math.ceil(longest / HOUR) * HOUR + 5 * HOUR
    last.end = iso(at)
    out.push({ id: `${gameId}:patch:${x}.${y + 1}`, gameId, version: `${x}.${y + 1}`, date: iso(at), notes: '', source: 'api', estimated: true })
  }
  return out
}

/** Avisos que se leen enteros: banners, eventos y versiones de los últimos 100 días (como mucho `DETAILS`, los más nuevos). */
const WANT = /starsea call|event details|event now live|is now live|version \d|update|maintenance/i

async function getJson<T>(url: string): Promise<T> {
  const res = await fetch(viaProxy(url))
  if (!res.ok) throw new Error(`hoyolab Petit Planet → HTTP ${res.status}`)
  return res.json() as Promise<T>
}

export async function syncPetitPlanet(gameId: string, now = Date.now()): Promise<GameSync> {
  const list = (await getJson<{ data?: { list?: ListItem[] } }>(`${HOYOLAB}/getNewsList?gids=10&page_size=20&type=1`)).data?.list ?? []
  const want = list.filter(x => WANT.test(x.post.subject) && !SKIP.test(x.post.subject) && x.post.created_at * 1000 > now - 100 * DAY)
    .sort((a, b) => b.post.created_at - a.post.created_at).slice(0, DETAILS)
  const posts: { post: Post; image?: string; lines: string[]; images: string[] }[] = []
  for (const x of want) {
    try {
      const full = await getJson<{ data?: { post?: { post?: Post } } }>(`${HOYOLAB}/getPostFull?post_id=${x.post.post_id}`)
      const p = full.data?.post?.post
      if (!p?.structured_content) continue
      posts.push({ post: p, image: x.cover_list?.[0]?.url ?? x.image_list?.[0]?.url, ...postText(p.structured_content) })
    } catch { /* sin este aviso */ }
  }
  if (!posts.length && want.length) throw new Error('hoyolab Petit Planet: no se pudo leer ningún aviso')
  const events = petitEvents(gameId, posts, now)
  return { events: [...events, ...petitKnown(gameId, events, now)], patches: petitPatches(gameId, posts, events), codes: [] }
}

/**
 * Iconos de las recompensas (4 dic 2026): la wiki de Fandom (petit-planet.fandom.com; sus archivos son .webp y el buscador del recolector solo
 * prueba .png, así que van aquí). Sin icono en ninguna fuente: Sea Whistle, Lucasprout, Sproutling Outfit, Bazaar Jellies, Red Star Firework y
 * Sweet Special (ni la wiki ni Game8 los publican aún).
 */
const FANDOM = 'https://static.wikia.nocookie.net/petit-planet/images'
export const PETIT_ICONS = new Map(Object.entries({
  'curio sea whistle': '7/7e/Curio_Sea_Whistle.webp', starberry: '2/21/Starberry.webp', 'bestie star-light': '8/8d/Bestie_Star-Light.webp',
  'blissful floral & fruit tea': '4/47/Blissful_Floral_%26_Fruit_Tea.webp',
}).map(([k, v]) => [k, `${FANDOM}/${v}/revision/latest`]))
