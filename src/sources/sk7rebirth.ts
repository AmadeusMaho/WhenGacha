import { viaProxy } from '../net'
import type { Featured, GameEvent, Kind, Patch, RewardItem } from '../types'
import type { GameSync } from './ennead'
import { pullsIn } from './pulls'

/**
 * Seven Knights Re:BIRTH (Netmarble; global, un servidor, horas en UTC). Fuente revisada el 1 dic 2026:
 *  - **Foro oficial de Netmarble** (forum.netmarble.com/sk_rebirth_gl, la misma API pública que MONGIL y Solo Leveling; pide un User-Agent de
 *    navegador, que el proxy ya manda):
 *    - Tablón "Ongoing Events" (menú 15): un aviso por evento y por banner, con imagen y bloques «◆ Bael Rate Up Summon» con su periodo:
 *      «📍 Rate Up Summon Schedule: 11/26 (Thu) After Maintenance - 12/10 (Thu) Before Maintenance (UTC +0)» o «2026/11/26 (Thu) … - 2027/1/21 …».
 *      Recompensas en tablas («1.5th Anniversary Paradise Chest x10», «Rate Up Hero Summon Voucher x2») y el héroe destacado («4★ Bael»).
 *    - Tablón "Notices" (menú 10): los mantenimientos («📍 Maintenance Schedule: 11/25 (Wed) 21:00 - 11/26 (Thu) 03:00 (UTC +0)»), que dan la hora
 *      real de «After Maintenance» (su fin) y «Before Maintenance» (su inicio). Sin aviso de ese día: 03:00 y 21:00 del día anterior (los de los
 *      miércoles, nov 2026), "≈". Cada actualización es la versión (sin número: la fecha).
 *  - **Retratos**: la lista de personajes de GameWith (gamewith.net/sevenknights-rebirth/70396: «<img alt="Bael" src="https://img.gamewith.net/…">»).
 *  - **Códigos**: sin fuente (PocketGamer no tiene página; el foro solo enlaza al canje). Se deja dicho en docs/fuentes-y-proxy.md.
 * Por ciclo: 2 listas + hasta 14 avisos (caché de 3 h la lista, 6 h cada aviso; 2 s entre peticiones).
 */
const FORUM = 'https://forum.netmarble.com/api/game/tskgb/official/forum/sk_rebirth_gl'
const LIST = (menu: number) => `${FORUM}/article/list?rows=15&start=0&viewType=pv&menuSeq=${menu}&filterLanguageCd=en_US&sort=NEW`
const ARTICLE = (id: number, menu: number) => `${FORUM}/article/${id}?menuSeq=${menu}`
const GAMEWITH = 'https://gamewith.net/sevenknights-rebirth/70396'
const HOUR = 3_600_000
const DAY = 24 * HOUR

interface Item { id: number; title: string; regDate: number; menuSeq: number; content?: string }

const clean = (s: string) => s.replace(/[\s ]+/g, ' ').trim()
const iso = (t: number) => new Date(t).toISOString()
const key = (s: string) => s.toLowerCase().replace(/[^a-z0-9]+/g, '')
const decode = (s: string) => s.replace(/[‘’]/g, "'").replace(/[“”]/g, '"').replace(/&nbsp;/g, ' ').replace(/&lsquo;|&rsquo;|&#39;/g, "'")
  .replace(/&ldquo;|&rdquo;|&quot;/g, '"').replace(/&lt;/g, '<').replace(/&gt;/g, '>').replace(/&amp;/g, '&')
const dayKey = (t: number) => iso(t).slice(0, 10)

export function noteLines(html: string): string[] {
  return decode(html.replace(/<img[^>]*src="([^"]+)"[^>]*>/gi, '\n[IMG $1]\n').replace(/<br\s*\/?>|<\/(?:p|div|li|h\d|tr|td|th)>/gi, '\n').replace(/<[^>]+>/g, ''))
    .split('\n').map(clean).filter(Boolean)
}

export const cleanTitle = (t: string) => clean(decode(t)).replace(/\s*\[(?:Updated|Complete|Completed)[^\]]*\]\s*/gi, ' ').replace(/^\[([^\]]+)\]\s*/, '$1: ').trim()

/** «11/26 (Thu)», «2026/11/26 (Thu)», con hora opcional «21:00» → ms UTC (sin año: el del aviso, o el siguiente si queda muy atrás). */
function md(s: string, posted: number, hm?: string): number | null {
  const m = /(?:(\d{4})\/)?(\d{1,2})\/(\d{1,2})/.exec(s)
  if (!m) return null
  const [h, mi] = (hm ?? '00:00').split(':').map(Number)
  const mk = (y: number) => Date.UTC(y, +m[2] - 1, +m[3], h, mi, mi === 59 ? 59 : 0)
  const y0 = m[1] ? +m[1] : new Date(posted).getUTCFullYear()
  return !m[1] && mk(y0) < posted - 60 * DAY ? mk(y0 + 1) : mk(y0)
}

/** Mantenimientos conocidos por el día en que ACABAN (el de «After Maintenance») y el día que EMPIEZAN o el siguiente (el de «Before Maintenance»). */
export type Maint = { start: number; end: number }[]

export interface Span { start: number; end: number; approx: boolean }

function point(s: string, posted: number, maint: Maint, side: 'start' | 'end'): { at: number; approx: boolean } | null {
  const day = md(s, posted)
  if (day == null) return null
  if (/after maintenance/i.test(s)) {
    const m = maint.find(x => dayKey(x.end) === dayKey(day))
    return m ? { at: m.end, approx: false } : { at: day + 3 * HOUR, approx: true }
  }
  if (/before maintenance/i.test(s)) {
    // El de las 21:00 del miércoles sirve para "12/10 (Thu) Before Maintenance": acaba ese jueves.
    const m = maint.find(x => dayKey(x.end) === dayKey(day) || dayKey(x.start) === dayKey(day))
    return m ? { at: m.start, approx: false } : { at: day - 3 * HOUR, approx: true }
  }
  const hm = /(\d{1,2}:\d{2})/.exec(s.replace(/^.*?\/\d{1,2}/, ''))?.[1]
  const at = md(s, posted, hm)
  return at == null ? null : { at, approx: !hm && side === 'start' }
}

/** «11/26 (Thu) After Maintenance - 12/10 (Thu) Before Maintenance (UTC +0)» → periodo. */
export function span(line: string, posted: number, maint: Maint): Span | null {
  const s = clean(line.replace(/^.*?(?:schedule|period|duration):\s*/i, '')).replace(/\s*\(UTC\s*\+?0\)\s*/gi, ' ').trim()
  const parts = s.split(/\s+[-–~]\s+(?=(?:\d{4}\/)?\d{1,2}\/\d{1,2})/)
  if (parts.length !== 2) return null
  const a = point(parts[0], posted, maint, 'start')
  let b = point(parts[1], posted, maint, 'end')
  if (!a || !b) return null
  // Fin sin hora («12/10 (Thu)»): el último segundo de ese día.
  if (!/maintenance|\d{1,2}:\d{2}/i.test(parts[1])) b = { at: b.at + DAY - 1000, approx: false }
  return b.at > a.at ? { start: a.at, end: b.at, approx: a.approx || b.approx } : null
}

export function rewardsOf(lines: string[]): RewardItem[] {
  const out = new Map<string, number>()
  for (const l of lines) {
    const m = /^(?:-\s*)?([A-Za-z0-9][^:]{1,70}?)\s+x\s?([\d,]+)$/.exec(l)
    if (m && !/^\d+$/.test(m[1])) out.set(m[1], (out.get(m[1]) ?? 0) + Number(m[2].replace(/,/g, '')))
  }
  return [...out].map(([name, amount]) => ({ name, amount }))
}

interface Block { title: string; lines: string[] }
export function blocksOf(lines: string[]): Block[] {
  const out: Block[] = []
  for (const l of lines) {
    const h = /^◆\s*(.+)$/.exec(l)
    if (h) { out.push({ title: clean(h[1]), lines: [] }); continue }
    out[out.length - 1]?.lines.push(l)
  }
  return out
}

const SUMMON = /\bsummon\b/i
const CHALLENGE = /raid|arena|castle rush|abyssal conquest|tower|guild war|total war/i
const MINOR = /shop|costume|pack|crafting|world drop|new adventurer|support event|cafe/i

export function articleEvents(gameId: string, a: Item, maint: Maint, faces = new Map<string, string>()): GameEvent[] {
  const lines = noteLines(a.content ?? '')
  const image = lines.map(l => /^\[IMG (\S+)\]$/.exec(l)?.[1]).find(u => u && !/\.gif$/i.test(u))
  const events: GameEvent[] = []
  for (const b of blocksOf(lines)) {
    const pl = b.lines.find(l => /(schedule|period|duration):/i.test(l) && !/summon available|claim period/i.test(l))
    const p = pl ? span(pl, a.regDate, maint) : null
    if (!p) continue
    const kind: Kind = SUMMON.test(b.title) && !/check-in|mission|power[- ]up/i.test(b.title) ? 'banner' : CHALLENGE.test(b.title) ? 'challenge' : 'event'
    const heroes = [...new Set(b.lines.map(l => /^\d★\s+(.+)$/.exec(l)?.[1]).filter((x): x is string => !!x))]
    const featured: Featured[] = kind === 'banner' ? heroes.map(n => ({ name: n, rarity: 5, icon: faces.get(key(n)) })) : []
    const items = rewardsOf(b.lines)
    const lead = b.lines.find(l => !/^📍|^\*|^※|^\[IMG/.test(l) && l.length > 30)
    events.push({
      id: `${gameId}:${kind}:sk7:${key(b.title)}:${dayKey(p.start)}`, gameId, kind, title: b.title, image, description: lead?.slice(0, 320),
      start: iso(p.start), end: iso(p.end), featured, items, official: true, source: 'api',
      pulls: items.length ? pullsIn('sk7rebirth', items.map(i => `${i.name} x${i.amount}`)).pulls : 0,
      ...(p.approx ? { precision: 'approx' as const } : {}), ...(MINOR.test(b.title) && kind === 'event' ? { minor: true } : {}),
    })
  }
  return events
}

/** «📍 Maintenance Schedule: 11/25 (Wed) 21:00 - 11/26 (Thu) 03:00 (UTC +0)». */
export function maintOf(a: Item): { start: number; end: number } | null {
  const l = noteLines(a.content ?? '').find(x => /maintenance schedule:/i.test(x))
  const m = l && /(\d{1,2}\/\d{1,2})\s*\([A-Za-z]{3}\)\s*(\d{1,2}:\d{2})\s*-\s*(?:(\d{1,2}\/\d{1,2})\s*\([A-Za-z]{3}\)\s*)?(\d{1,2}:\d{2})/.exec(l)
  if (!m) return null
  const start = md(m[1], a.regDate, m[2])
  const end = md(m[3] ?? m[1], a.regDate, m[4])
  return start != null && end != null && end > start ? { start, end } : null
}

/** Iconos de GameWith: «<img src="https://img.gamewith.net/img/….png" … alt="Bael">» → nombre → URL. */
export function gamewithFaces(html: string): Map<string, string> {
  const out = new Map<string, string>()
  for (const m of html.matchAll(/<img[^>]*src="(https:\/\/img\.gamewith\.net\/img\/[a-f0-9]{32}\.(?:png|jpg|webp))"[^>]*alt="([^"]{2,40})"/g)) {
    const k = key(decode(m[2]))
    if (k && !out.has(k)) out.set(k, m[1])
  }
  return out
}

async function getJson<T>(url: string): Promise<T> {
  const res = await fetch(viaProxy(url))
  if (!res.ok) throw new Error(`${url} → HTTP ${res.status}`)
  return res.json() as Promise<T>
}

export async function syncSk7(gameId: string, now = Date.now()): Promise<GameSync> {
  const [ev, no] = await Promise.all([15, 10].map(m => getJson<{ articleList?: Item[] }>(LIST(m)).then(j => (j.articleList ?? []).map(a => ({ ...a, menuSeq: m }))).catch(() => [] as Item[])))
  if (!ev.length) throw new Error('sk7: sin avisos de eventos')
  const recent = (l: Item[]) => l.filter(a => now - a.regDate < 45 * DAY)
  const maintNotes = recent(no).filter(a => /update maintenance|maintenance/i.test(a.title) && !/payment|xsolla/i.test(a.title)).slice(0, 4)
  const evNotes = recent(ev).slice(0, 12)
  const full: Item[] = []
  for (const a of [...maintNotes, ...evNotes]) {
    const d = await getJson<{ article?: Item }>(ARTICLE(a.id, a.menuSeq)).catch(() => null)
    if (d?.article?.content) full.push({ ...a, content: d.article.content })
  }
  const maint: Maint = full.filter(a => a.menuSeq === 10).map(maintOf).filter((x): x is { start: number; end: number } => !!x)
  const faces = await fetch(viaProxy(GAMEWITH)).then(r => (r.ok ? r.text() : '')).then(gamewithFaces).catch(() => new Map<string, string>())
  const events: GameEvent[] = []
  for (const a of full.filter(x => x.menuSeq === 15)) events.push(...articleEvents(gameId, a, maint, faces))
  // Versiones: cada actualización de los miércoles (su fin de mantenimiento); sin número de versión, la fecha.
  const patches: Patch[] = full.filter(a => a.menuSeq === 10 && /update maintenance/i.test(a.title)).map(maintOf).filter((m): m is { start: number; end: number } => !!m)
    .sort((x, y) => x.end - y.end).map(m => ({ id: `${gameId}:patch:${dayKey(m.end)}`, gameId, version: dayKey(m.end).slice(5).replace('-', '/'), date: iso(m.end), notes: '', source: 'api' as const }))
  const seen = new Set<string>()
  const out = events.filter(e => { const k = `${e.kind}:${key(e.title)}:${e.start}`; if (seen.has(k)) return false; seen.add(k); return +new Date(e.end) > now - 3 * DAY })
  return { events: out, patches, codes: [] }
}
