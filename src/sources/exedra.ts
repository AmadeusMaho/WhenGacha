import { viaProxy } from '../net'
import type { Featured, GameEvent, Kind, Patch, RewardItem } from '../types'
import type { GameSync } from './ennead'
import { decode } from './morimens'
import { pullsIn } from './pulls'

/**
 * Puella Magi Madoka Magica Side Story: Magia Exedra (Aniplex / Pokelabo; global, un servidor). Fuentes revisadas el 3 dic 2026:
 *  - **Magia Exedra Wiki** (exedra.wiki, la wiki de la comunidad; robots.txt permite /wiki/ y prohíbe /w/, que no se usa salvo las imágenes):
 *    - /wiki/Fate_Weaves: tabla con cada invocación (imagen, nombre, tipo «Exclusive Kioku Featured / Paid Only Step / Permanent…», inicio y
 *      fin y los Kioku destacados con su icono).
 *    - /wiki/Events: tabla con cada evento (imagen, nombre, tipo «Campaign / Story / Score Attack / Tower / Exedra Crisis / Player Match / Link
 *      Raid…», inicio y fin).
 *    Las horas de la wiki son las del juego, UTC+9, con el minuto exacto («2026-11-30 12:00 → 2027-01-04 11:59»); comprobado contra los avisos
 *    oficiales de Steam («From 11/30 (Mon) 12:00 (UTC+9)»). «TBA» / «None» (2098/2099) = sin fin anunciado.
 *    - Las recompensas salen de la página de cada evento (tablas con `<span class="custom-display">` icono + «Nombre ×N»). Se leen hasta 8
 *      por ciclo, solo campañas, bonos de inicio de sesión e historias (los clasificatorios dan premios por puesto, no sumables).
 *  - **Avisos oficiales en Steam** (app 2987800): «vX.Y.0 Update» marca cada versión (fecha del aviso; las .Z son arreglos y no se listan).
 *  - **Sin códigos**: la versión global no ha publicado ninguno (guías de PocketGamer, Game8 y la wiki, 5 nov 2026). Ver docs/fuentes-y-proxy.md.
 * Tiradas (pulls.ts): 300 Magica Stones = 1 tirada; Fate Weave Ticket = 1.
 */
export const EXEDRA_STEAM_APP = 2987800
const WIKI = 'https://exedra.wiki'
const STEAM = `https://api.steampowered.com/ISteamNews/GetNewsForApp/v2/?appid=${EXEDRA_STEAM_APP}&count=20&maxlength=0&format=json`
const DAY = 86_400_000
const TZ = 9
const DETAILS = 8

const iso = (t: number) => new Date(t).toISOString()
const text = (html: string) => decode(html.replace(/<[^>]+>/g, ' ')).replace(/[\s ]+/g, ' ').trim()
/** «/w/images/thumb/c/c9/X.png/20px-X.png» → «https://exedra.wiki/w/images/c/c9/X.png» (el original). */
const full = (src: string) => `${WIKI}${src.replace(/\/thumb(\/[0-9a-f]\/[0-9a-f]{2}\/[^/]+)\/\d+px-[^/]+$/, '$1')}`

/** «2026-11-30 12:00» (UTC+9) → ms; años 2098/2099 = sin fin. */
export function wikiTime(s: string): number | null {
  const m = /^(\d{4})-(\d{2})-(\d{2}) (\d{2}):(\d{2})$/.exec(s.trim())
  return m ? Date.UTC(+m[1], +m[2] - 1, +m[3], +m[4] - TZ, +m[5]) : null
}

export interface Row { page?: string; name: string; type: string; image?: string; start: number; end: number | null; faces: Featured[] }

/** Filas de las tablas de Fate_Weaves y Events: celdas imagen · nombre · tipo · inicio · fin [· destacados]. */
export function wikiRows(html: string): Row[] {
  const out: Row[] = []
  for (const tr of html.matchAll(/<tr[^>]*>([\s\S]*?)<\/tr>/g)) {
    const td = [...tr[1].matchAll(/<td(?:\s+data-sort-value="([^"]*)")?[^>]*>([\s\S]*?)<\/td>/g)]
    if (td.length < 5) continue
    const start = wikiTime(td[3][1] ?? text(td[3][2])), endRaw = td[4][1] ?? text(td[4][2])
    if (start == null) continue
    const endT = wikiTime(endRaw)
    const end = endT == null || new Date(endT).getUTCFullYear() >= 2090 ? null : endT
    const link = /<a href="\/wiki\/([^"#]+)"[^>]*>([\s\S]*?)<\/a>/.exec(td[1][2])
    const name = link ? text(link[2]) : text(td[1][2])
    if (!name) continue
    const img = /<img src="([^"]+)"/.exec(td[0][2])?.[1]
    const faces: Featured[] = td[5] ? [...td[5][2].matchAll(/<img src="([^"]+)"[\s\S]*?<\/span>\s*<a [^>]*>([^<]+)<\/a>/g)]
      .map(f => ({ name: decode(f[2]).trim(), icon: full(f[1]), rarity: 5, tag: 'Kioku' })) : []
    out.push({ page: link?.[1], name, type: text(td[2][2]), image: img ? full(img) : undefined, start, end, faces })
  }
  return out
}

/** Recompensas de la página de un evento: «icono Nombre ×N», sumadas por nombre. */
export function exedraRewards(html: string): RewardItem[] {
  const out = new Map<string, RewardItem>()
  for (const m of html.matchAll(/<span class="custom-display">[\s\S]*?<img src="([^"]+)"[\s\S]*?<span class="custom-display-link">([\s\S]*?)<\/span>/g)) {
    const t = text(m[2])
    const r = /^(.+?)\s*×\s*([\d,]+)$/.exec(t)
    if (!r) continue
    const name = r[1].trim(), n = Number(r[2].replace(/,/g, ''))
    const prev = out.get(name)
    out.set(name, { name, icon: full(m[1]), amount: (prev?.amount ?? 0) + n })
  }
  return [...out.values()]
}

const CHALLENGE = /^(?:tower|exedra crisis|player match|link raid|score attack)$/i
/** Lo que se paga o es un mero aviso: menor. */
const MINOR_BANNER = /paid|step|purchase/i
const MINOR_EVENT = /invite-a-friend|half qp|trading medal gift|camera|scratch/i

export function exedraEvents(gameId: string, weaves: Row[], events: Row[], now = Date.now()): GameEvent[] {
  const out: GameEvent[] = []
  const add = (r: Row, kind: Kind, minor: boolean) => {
    const end = r.end ?? Math.max(r.start, now) + 30 * DAY
    if (end < now - 3 * DAY) return
    // Sin fin y abiertos hace mucho (regalos de bienvenida, bingos permanentes): no son de temporada.
    if (r.end == null && r.start < now - 45 * DAY) return
    const id = `${gameId}:${kind}:${(r.page ?? r.name).toLowerCase().replace(/[^a-z0-9]+/g, '-')}`
    if (out.some(e => e.id === id)) return
    out.push({
      id, gameId, kind, title: r.name, image: r.image, start: iso(r.start), end: iso(end),
      description: r.type, items: [], featured: r.faces, pulls: 0, official: true, source: 'api',
      ...(r.end == null ? { open: true } : {}), ...(minor ? { minor: true } : {}),
    })
  }
  for (const w of weaves) {
    if (/permanent|standard/i.test(w.type)) continue
    add(w, 'banner', MINOR_BANNER.test(w.type) || !w.faces.length)
  }
  for (const e of events) add(e, CHALLENGE.test(e.type) ? 'challenge' : 'event', MINOR_EVENT.test(e.name) || /camera|mini/i.test(e.type))
  return out
}

interface NewsItem { title: string; date: number; feedname: string }

export function exedraPatches(gameId: string, news: NewsItem[], now = Date.now()): Patch[] {
  // «v3.25.1 Update»: la versión es la X.Y; su fecha, la del primer aviso de esa X.Y (a veces la .0 no tiene aviso propio).
  const first = new Map<string, number>()
  for (const n of news) {
    const v = /^v(\d+\.\d+)\.\d+ Update$/i.exec(n.title.trim())?.[1]
    if (v) first.set(v, Math.min(first.get(v) ?? Infinity, n.date * 1000))
  }
  const out: Patch[] = [...first].sort((a, b) => a[1] - b[1])
    .map(([v, t]) => ({ id: `${gameId}:patch:${v}`, gameId, version: v, date: iso(t), notes: '', source: 'api' as const }))
  for (let i = 0; i + 1 < out.length; i++) out[i].end = out[i + 1].date
  // Una versión cada dos semanas (agosto–diciembre de 2026: 3.14, 3.16, 3.18, 3.19, 3.21, 3.22, 3.24, 3.25): la siguiente, estimada.
  const last = out[out.length - 1]
  if (last) {
    let at = +new Date(last.date) + 14 * DAY
    while (at < now) at += 14 * DAY
    const [x, y] = last.version.split('.').map(Number)
    last.end = iso(at)
    out.push({ id: `${gameId}:patch:${x}.${y + 1}`, gameId, version: `${x}.${y + 1}`, date: iso(at), notes: '', source: 'api', estimated: true })
  }
  return out
}

async function getText(url: string): Promise<string> {
  const res = await fetch(viaProxy(url))
  if (!res.ok) throw new Error(`${url} → HTTP ${res.status}`)
  return res.text()
}

export async function syncExedra(gameId: string, now = Date.now()): Promise<GameSync> {
  const [fw, ev, news] = await Promise.all([
    getText(`${WIKI}/wiki/Fate_Weaves`), getText(`${WIKI}/wiki/Events`),
    getText(STEAM).then(t => (JSON.parse(t) as { appnews?: { newsitems?: NewsItem[] } }).appnews?.newsitems ?? []).catch(() => [] as NewsItem[]),
  ])
  const evRows = wikiRows(ev)
  const events = exedraEvents(gameId, wikiRows(fw), evRows, now)
  // Recompensas: las campañas e historias en curso o por venir (las que más dan primero: bonos de inicio de sesión y bingos).
  const want = evRows.filter(r => r.page && !r.page.includes('/') && /campaign|login|story/i.test(r.type) && (r.end ?? Infinity) > now)
    .sort((a, b) => Number(/login|bingo/i.test(b.name)) - Number(/login|bingo/i.test(a.name)) || a.start - b.start).slice(0, DETAILS)
  for (const r of want) {
    const e = events.find(x => x.title === r.name && x.kind === 'event')
    if (!e) continue
    try {
      e.items = exedraRewards(await getText(`${WIKI}/wiki/${r.page}`))
      e.pulls = pullsIn(gameId, e.items.map(i => `${i.name} ×${i.amount}`)).pulls
    } catch { /* la lista vale sin recompensas */ }
  }
  return { events, patches: exedraPatches(gameId, news.filter(n => n.feedname === 'steam_community_announcements'), now), codes: [] }
}
