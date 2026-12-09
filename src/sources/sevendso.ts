import { viaProxy } from '../net'
import type { Featured, GameEvent, Kind, Patch, PromoCode, RewardItem } from '../types'
import type { GameSync } from './ennead'
import { pullsIn } from './pulls'

/**
 * The Seven Deadly Sins: Origin (Netmarble; global, un solo servidor, horas en UTC). Fuente revisada el 1 dic 2026:
 *  - **Web oficial** (7origin.netmarble.com, robots.txt "Allow: /"): su sección de noticias pide al foro de Netmarble la lista
 *    (`/api/data-list?forumId=7dso_en…`) y cada aviso (`/api/data-article?forumId=7dso_en&id=…&menuSeq=…`, HTML con imágenes).
 *    Cada banner y cada evento tiene su propio aviso (menú 8) con su imagen y su periodo:
 *    «✦ Event Period - November 25 (Wed) 07:00 - December 16 (Wed) 06:59:59 (UTC)» o «After the November 19 (Thu) Maintenance - Until the
 *    December 9 (Wed) Maintenance (UTC)». Los bloques «[Melascula Pick Up - Soul Glutton]» de un mismo aviso son elementos distintos.
 *    - Recompensas con cifra («- Star Fragment x300», «Hero Pick Up Draw Ticket x5») → `items` y tiradas (pulls.ts).
 *    - Mantenimiento («✦ Maintenance Schedule - November 19 (Thu) 01:00 - 09:30 (UTC)», menú 2): hora real de "after/until the … Maintenance".
 *      Sin aviso de ese día, los de versión empiezan hacia la 01:00 UTC y acaban hacia las 09:00 (2.0–2.4): "≈".
 *    - Aviso de versión («「The Truth Beneath the Water」 Version 2.4 Update Details»): la versión, la temporada de ranking («Season 8 Period: …»),
 *      el jefe de ranking («Open Period: …»), los sectores semanales de Timespace Junction («Normal/Ranked Sector 10: December 2 (Wed) 07:00 (UTC)»)
 *      y los **códigos** (tabla «Coupon Code | Reward», con «can be redeemed until December 8 (Tue) 14:59 (UTC)»).
 *    - Retratos: el aviso «Hero ‘[SSR] Melascula’ Details» (su miniatura) y, si no, la imagen del banner.
 *  - Steam (app 3679080) publica los mismos avisos sin imágenes: no hace falta.
 * Por ciclo: 2 listas (24 avisos) + hasta 16 avisos (caché de 6 h; 2 s entre peticiones).
 */
const SITE = 'https://7origin.netmarble.com/api'
const LIST = (start: number) => `${SITE}/data-list?forumId=7dso_en&start=${start}&rows=12&name=Recent&tab=Recent&parentMenuSeq=1`
const ARTICLE = (id: number, menu: number) => `${SITE}/data-article?forumId=7dso_en&id=${id}&menuSeq=${menu}`
const HOUR = 3_600_000
const DAY = 24 * HOUR
const MONTHS = ['january', 'february', 'march', 'april', 'may', 'june', 'july', 'august', 'september', 'october', 'november', 'december']
/** Hora habitual de inicio y fin de los mantenimientos de versión (UTC), si no hay aviso de ese día. */
const MAINT_START = 1, MAINT_END = 9

interface ListItem { id: number; menuSeq: number; title: string; regDate: number; thumbnailUrl?: string }
interface Article extends ListItem { content: string }

const clean = (s: string) => s.replace(/[\s ]+/g, ' ').trim()
const iso = (t: number) => new Date(t).toISOString()
const key = (s: string) => s.toLowerCase().replace(/[^a-z0-9]+/g, '')
const decode = (s: string) => s.replace(/[‘’]/g, "'").replace(/[“”]/g, '"').replace(/&nbsp;/g, ' ').replace(/&lsquo;|&rsquo;|&#39;|&apos;/g, "'").replace(/&ldquo;|&rdquo;|&quot;/g, '"')
  .replace(/&lt;/g, '<').replace(/&gt;/g, '>').replace(/&#(\d+);/g, (_m, n: string) => String.fromCharCode(+n)).replace(/&amp;/g, '&')

/** HTML del aviso → líneas; cada imagen queda como «[IMG url]» en su sitio. */
export function noteLines(html: string): string[] {
  return decode(html.replace(/<img[^>]*src="([^"]+)"[^>]*>/gi, '\n[IMG $1]\n').replace(/<br\s*\/?>|<\/(?:p|div|li|h\d|tr|td)>/gi, '\n').replace(/<[^>]+>/g, ''))
    .split('\n').map(clean).filter(Boolean)
}

/** Título limpio: sin «(Updated on …)» y sin la mitad repetida («The Ultimate Fishing Tournament - The Ultimate Fishing Tournament»). */
export function cleanTitle(t: string): string {
  const s = clean(decode(t)).replace(/\s*\((?:Updated|Added)[^)]*\)\s*$/i, '').replace(/\s*\[(?:Completed?|Updated)\]\s*$/i, '')
  const m = /^(.+?)\s+-\s+(.+)$/.exec(s)
  return m && key(m[1]) === key(m[2]) ? m[1] : s
}

/** «November 19 (Thu)» (+ hora opcional «07:00» / «06:59:59») → ms UTC; el año, el del aviso (o el siguiente si queda muy atrás). */
function dateAt(s: string, posted: number, hm?: string): number | null {
  const m = /([A-Z][a-z]+)\s+(\d{1,2})(?:,\s*(\d{4}))?/.exec(s)
  const mo = m ? MONTHS.indexOf(m[1].toLowerCase()) : -1
  if (!m || mo < 0) return null
  const [h, mi, se] = (hm ?? '00:00').split(':').map(Number)
  const mk = (y: number) => Date.UTC(y, mo, +m[2], h, mi, se || (mi === 59 ? 59 : 0))
  const y0 = m[3] ? +m[3] : new Date(posted).getUTCFullYear()
  return !m[3] && mk(y0) < posted - 60 * DAY ? mk(y0 + 1) : mk(y0)
}

/** Mantenimientos conocidos: día (YYYY-MM-DD) → inicio y fin reales. */
export type Maint = Map<string, { start: number; end: number }>
const dayKey = (t: number) => iso(t).slice(0, 10)

export interface Span { start: number; end: number; approx: boolean; versionEnd?: string }

/**
 * Un extremo del periodo: «November 25 (Wed) 07:00», «After the November 19 (Thu) Maintenance», «Until the December 9 (Wed) Maintenance»,
 * «After the Version 2.4 Maintenance» / «Until the Version 2.5 Maintenance» (`versions`: número → día de su mantenimiento).
 */
function point(s: string, posted: number, maint: Maint, versions: Map<string, number>, side: 'start' | 'end'): { at: number; approx: boolean; version?: string } | null {
  const ver = /Version\s+(\d+\.\d+)\s+Maintenance/i.exec(s)?.[1]
  const isMaint = /maintenance/i.test(s)
  if (isMaint) {
    const day = ver ? versions.get(ver) : dateAt(s, posted)
    if (day == null) return ver ? { at: NaN, approx: true, version: ver } : null
    const m = maint.get(dayKey(day))
    // "After the … Maintenance" = al acabar; "Until/Before the … Maintenance" = al empezar (2.5, 9 dic 2026: «Before the December 30 Maintenance»).
    const after = /after/i.test(s) || (side === 'start' && !/until|before/i.test(s))
    if (m) return { at: after ? m.end : m.start, approx: false, version: ver }
    return { at: day + (after ? MAINT_END : MAINT_START) * HOUR, approx: true, version: ver }
  }
  const hm = /(\d{1,2}:\d{2}(?::\d{2})?)/.exec(s)?.[1]
  const at = dateAt(s, posted, hm)
  return at == null ? null : { at, approx: !hm, version: ver }
}

/** «A - B (UTC)» → periodo. La raya que separa es la que va seguida de una fecha, "Until", "Before" o "After". */
export function span(line: string, posted: number, maint: Maint, versions: Map<string, number>): Span | null {
  const s = clean(line.replace(/^[-–•*]\s*|^(?:\w+\s+)?(?:Open\s+)?Period:\s*/gi, '')).replace(/\s*\(UTC\)\s*$/i, '')
  const parts = s.split(/\s+[-–~]\s+(?=[A-Z][a-z]+\s+\d|Until|Before|After)/)
  if (parts.length !== 2) return null
  const a = point(parts[0], posted, maint, versions, 'start')
  const b = point(parts[1], posted, maint, versions, 'end')
  if (!a || !b || isNaN(a.at)) return null
  if (isNaN(b.at)) return { start: a.at, end: NaN, approx: true, versionEnd: b.version }
  return b.at > a.at ? { start: a.at, end: b.at, approx: a.approx || b.approx } : null
}

/** Recompensas «- Star Fragment x300» / «Gold x1,000,000» de la zona de premios; las repetidas se suman. */
export function rewardsOf(lines: string[]): RewardItem[] {
  const out = new Map<string, number>()
  let on = false
  for (const l of lines) {
    if (/^✦\s*(?:event\s+)?rewards?|^upon completing|^event rewards:?$/i.test(l)) on = true
    else if (/^✦/.test(l)) on = false
    if (!on) continue
    const m = /^(?:-\s*)?([A-Za-z][^:]{1,60}?)\s+x\s?([\d,]+)$/.exec(l)
    if (m && !/^day\b/i.test(m[1])) out.set(m[1], (out.get(m[1]) ?? 0) + Number(m[2].replace(/,/g, '')))
  }
  return [...out].map(([name, amount]) => ({ name, amount }))
}

interface Block { title: string; lines: string[]; image?: string }
/** Bloques de un aviso: cada «[Nombre]» en su propia línea abre uno; «✦ Hero Melascula Trial Event» (no un rótulo fijo) también. */
const LABEL = /^✦\s*(?:event period|event requirements?|event rewards?|event details|how to participate|maintenance|ranking rules|notes?|precautions?)/i
export function blocksOf(title: string, lines: string[]): Block[] {
  const out: Block[] = [{ title, lines: [] }]
  for (const l of lines) {
    const br = /^\[([^\]]{4,90})\]$/.exec(l)
    const sub = /^✦\s*(.+(?:Event|Pick Up|Skin))$/.exec(l)
    if ((br && !/^IMG /.test(br[1])) || (sub && !LABEL.test(l))) { out.push({ title: clean((br ?? sub)![1]), lines: [] }); continue }
    const cur = out[out.length - 1]
    const img = /^\[IMG (\S+)\]$/.exec(l)?.[1]
    if (img) { if (!cur.image && !/\.gif$/i.test(img)) cur.image = img; continue }
    cur.lines.push(l)
  }
  return out.filter(b => b.lines.length)
}

/** Línea del periodo de un bloque: la que sigue a «✦ Event Period» o «Event Period: …» en la misma línea. */
function periodLine(lines: string[]): string | undefined {
  const i = lines.findIndex(l => /^✦\s*event period$/i.test(l))
  if (i >= 0 && lines[i + 1]) return lines[i + 1]
  return lines.find(l => /^(?:-\s*)?(?:event|open|season \d+)\s+period:/i.test(l))
}

const CHALLENGE = /event boss|ranking|raid missions|timespace|leaderboard|boss challenge/i
const MINOR = /exclusive skin|bundle|package|livestream/i

export interface Ctx { maint: Maint; versions: Map<string, number>; faces: Map<string, string> }

/** Elementos de un aviso de evento o banner (menú 8). */
export function articleEvents(gameId: string, a: Article, ctx: Ctx): GameEvent[] {
  const lines = noteLines(a.content)
  const posted = a.regDate
  const events: GameEvent[] = []
  for (const b of blocksOf(cleanTitle(a.title), lines)) {
    const pl = periodLine(b.lines)
    const p = pl ? span(pl, posted, ctx.maint, ctx.versions) : null
    if (!p || isNaN(p.end)) continue
    const pick = /^(.+?)\s+Pick Up\b/i.exec(b.title)?.[1]
    const kind: Kind = pick || /exclusive skin/i.test(b.title) ? 'banner' : CHALLENGE.test(b.title) ? 'challenge' : 'event'
    const featured: Featured[] = pick ? pick.split(/\s*(?:&|,| and )\s*/).map(n => ({ name: n, rarity: 5, icon: ctx.faces.get(key(n)) ?? b.image })) : []
    const items = rewardsOf(b.lines)
    const lead = b.lines.find(l => !/^[✦*-]|period|requirement/i.test(l) && l.length > 25)
    events.push({
      id: `${gameId}:${kind}:7o:${key(b.title)}:${dayKey(p.start)}`, gameId, kind, title: b.title, image: b.image ?? a.thumbnailUrl ?? undefined,
      description: lead ? lead.slice(0, 320) : undefined, start: iso(p.start), end: iso(p.end), featured, items, official: true, source: 'api',
      pulls: items.length ? pullsIn('sevendso', items.map(i => `${i.name} x${i.amount}`)).pulls : 0,
      ...(p.approx ? { precision: 'approx' as const } : {}), ...(MINOR.test(b.title) ? { minor: true } : {}),
    })
  }
  return events
}

/** Mantenimiento de un aviso «✦ Maintenance Schedule - November 19 (Thu) 01:00 - 09:0010:0009:30 (UTC)» (las horas tachadas van pegadas: vale la última). */
export function maintOf(a: Article): { start: number; end: number } | null {
  const lines = noteLines(a.content)
  const i = lines.findIndex(l => /^✦\s*maintenance schedule/i.test(l))
  const l = i >= 0 ? lines[i + 1] : lines.find(l => /\d{1,2}:\d{2}.*\(UTC\)/.test(l) && /maintenance|^-/i.test(l))
  if (!l) return null
  // El fin es la última hora de la línea: «01:00 - 09:0010:0009:30 (UTC)» (tachadas pegadas) o, desde la 2.5 (9 dic 2026), «01:00 - 10:00 (9 hours)», sin "(UTC)".
  const m = /([A-Z][a-z]+\s+\d{1,2})\s*\([A-Za-z]{3}\)\s+(\d{1,2}:\d{2})\s*-\s*.*(\d{2}:\d{2})/.exec(l)
  if (!m) return null
  const start = dateAt(m[1], a.regDate, m[2])
  const end = dateAt(m[1], a.regDate, m[3])
  return start != null && end != null && end > start ? { start, end } : null
}

/** Aviso de versión: número, nombre, temporada de ranking, jefe de ranking, sectores de Timespace Junction y códigos. */
export function versionNote(gameId: string, a: Article, ctx: Ctx, now: number): { patch?: Patch; events: GameEvent[]; codes: PromoCode[] } {
  const title = clean(decode(a.title))
  const v = /Version\s+(\d+\.\d+)/i.exec(title)?.[1]
  const name = /「([^」]+)」/.exec(title)?.[1]
  const lines = noteLines(a.content)
  const events: GameEvent[] = []
  const posted = a.regDate
  const day = v ? ctx.versions.get(v) : undefined
  const m = day != null ? ctx.maint.get(dayKey(day)) : undefined
  const patch: Patch | undefined = v && day != null
    ? { id: `${gameId}:patch:${v}`, gameId, version: v, name, date: iso(m?.end ?? day + MAINT_END * HOUR), notes: '', source: 'api' } : undefined
  const add = (title: string, p: Span | null, description: string) => {
    if (!p || isNaN(p.end)) return
    events.push({ id: `${gameId}:challenge:7o:${key(title)}:${dayKey(p.start)}`, gameId, kind: 'challenge', title, description, start: iso(p.start),
      end: iso(p.end), items: [], featured: [], pulls: 0, official: true, source: 'api', ...(p.approx ? { precision: 'approx' as const } : {}) })
  }
  let seasonEnd: number | undefined
  lines.forEach((l, i) => {
    const season = /Ranking Season\s+(\d+)/i.exec(l)
    const sp = /^-\s*Season\s+\d+\s+Period:?\s*(.*)$/i.exec(l)
    if (sp) {
      const p = span(sp[1] || lines[i + 1] || '', posted, ctx.maint, ctx.versions)
      const n = /Season\s+(\d+)/i.exec(l)?.[1] ?? season?.[1]
      add(`Ranking Season ${n}`, p, '⟦d.sdsoRanking⟧')
      if (p && !isNaN(p.end)) seasonEnd = p.end
    }
    if (/^Ranking Boss\s+'/i.test(l)) {
      const j = lines.slice(i + 1, i + 4).findIndex(x => /open period/i.test(x))
      if (j >= 0) {
        const pl = lines[i + 1 + j].replace(/^-?\s*Open Period:\s*/i, '') || lines[i + 2 + j]
        add(clean(l.replace(/'/g, '')), span(pl, posted, ctx.maint, ctx.versions), '⟦d.sdsoRankingBoss⟧')
      }
    }
  })
  // Sectores de Timespace Junction: cada uno abre a su hora y dura hasta el siguiente (el último, hasta el fin de la temporada).
  const sectors = lines.flatMap(l => {
    const s = /Normal\/Ranked Sector\s+(\d+):\s*(.+?\d{1,2}:\d{2})\s*\(UTC\)/i.exec(l)
    const at = s ? dateAt(s[2], posted, /(\d{1,2}:\d{2})$/.exec(s[2])?.[1]) : null
    return s && at != null ? [{ n: s[1], at }] : []
  }).sort((x, y) => x.at - y.at)
  sectors.forEach((s, i) => {
    const end = sectors[i + 1]?.at ?? seasonEnd ?? s.at + 7 * DAY
    add(`Timespace Junction: Sector ${s.n}`, { start: s.at, end: end - 1000, approx: false }, '⟦d.sdsoTimespace⟧')
  })
  // Códigos: tabla «Coupon Code | Reward»; caducan en «can be redeemed until December 8 (Tue) 14:59 (UTC)».
  const codes: PromoCode[] = []
  const until = lines.map(l => /redeemed until\s+([A-Z][a-z]+\s+\d{1,2})\s*\([A-Za-z]{3}\)\s*(\d{1,2}:\d{2})/i.exec(l)).find(Boolean)
  const exp = until ? dateAt(until[1], posted, until[2]) : null
  if (exp == null || exp > now) {
    const doc = new DOMParser().parseFromString(`<!doctype html><html><body>${a.content}</body></html>`, 'text/html')
    for (const table of doc.querySelectorAll('table')) {
      if (!/coupon code/i.test(table.textContent ?? '')) continue
      for (const tr of table.querySelectorAll('tr')) {
        const tds = [...tr.children].filter(c => c.tagName === 'TD')
        if (tds.length < 2) continue
        const code = clean(tds[0].textContent ?? '')
        if (!code || /coupon code/i.test(code) || !/^[A-Za-z0-9]{4,24}$/.test(code)) continue
        codes.push({ code, rewards: clean(tds[1].textContent ?? '').split(/\s*\/\s*/).filter(Boolean) })
      }
    }
  }
  return { patch, events, codes }
}

async function getJson<T>(url: string): Promise<T> {
  const res = await fetch(viaProxy(url))
  if (!res.ok) throw new Error(`${url} → HTTP ${res.status}`)
  return res.json() as Promise<T>
}

export async function sync7dso(gameId: string, now = Date.now()): Promise<GameSync> {
  const pages = await Promise.all([0, 12].map(s => getJson<{ resultData?: { articleList?: ListItem[] } }>(LIST(s)).catch(() => null)))
  const list = pages.flatMap(p => p?.resultData?.articleList ?? [])
  if (!list.length) throw new Error('7dso: lista de avisos vacía')
  const recent = list.filter(a => now - a.regDate < 45 * DAY)
  // Retratos: miniaturas de los avisos «Hero ‘[SSR] Melascula’ Details».
  const faces = new Map<string, string>()
  for (const a of recent) {
    const h = /Hero\s+'?\[(?:SSR|SR)\]\s*([^'\]]+?)'?\s+Details/i.exec(decode(a.title))
    if (h && a.thumbnailUrl) faces.set(key(h[1]), a.thumbnailUrl)
  }
  const want = recent.filter(a => (a.menuSeq === 8 && !/known issues|hero\s+'?\[/i.test(decode(a.title))) || (a.menuSeq === 2 && /maintenance schedule/i.test(a.title))).slice(0, 16)
  const articles: Article[] = []
  for (const a of want) {
    const d = await getJson<{ resultData?: { article?: Article } }>(ARTICLE(a.id, a.menuSeq)).catch(() => null)
    if (d?.resultData?.article?.content) articles.push({ ...a, ...d.resultData.article })
  }
  // Mantenimientos y versiones: el de cada aviso «Version X Maintenance Schedule» da el día de esa versión.
  const maint: Maint = new Map()
  const versions = new Map<string, number>()
  for (const a of articles.filter(x => x.menuSeq === 2)) {
    const m = maintOf(a)
    if (!m) continue
    maint.set(dayKey(m.start), m)
    const v = /Version\s+(\d+\.\d+)/i.exec(a.title)?.[1]
    if (v) versions.set(v, Date.UTC(new Date(m.start).getUTCFullYear(), new Date(m.start).getUTCMonth(), new Date(m.start).getUTCDate()))
  }
  // La versión siguiente: el día del «Until the <fecha> Maintenance» con que acaba el banner de la versión actual (Melascula: 9 dic).
  const cur = [...versions.keys()].sort((x, y) => +x - +y).pop()
  const ctx: Ctx = { maint, versions, faces }
  const events: GameEvent[] = []
  for (const a of articles.filter(x => x.menuSeq === 8 && !/update details/i.test(x.title))) events.push(...articleEvents(gameId, a, ctx))
  if (cur) {
    const next = (Math.round((+cur + 0.1) * 10) / 10).toFixed(1)
    const pickEnd = events.filter(e => e.kind === 'banner' && /pick up/i.test(e.title)).map(e => +new Date(e.end)).sort((x, y) => y - x)[0]
    if (!versions.has(next) && pickEnd) versions.set(next, Date.UTC(new Date(pickEnd).getUTCFullYear(), new Date(pickEnd).getUTCMonth(), new Date(pickEnd).getUTCDate()))
  }
  const patches: Patch[] = []
  const codes: PromoCode[] = []
  for (const a of articles.filter(x => /update details/i.test(x.title))) {
    const r = versionNote(gameId, a, ctx, now)
    if (r.patch && !patches.some(x => x.id === r.patch!.id)) patches.push(r.patch)
    events.push(...r.events)
    codes.push(...r.codes.filter(c => !codes.some(x => x.code === c.code)))
  }
  // Versión siguiente, estimada en el mantenimiento con que acaban los banners de la actual.
  const last = patches.sort((x, y) => +new Date(x.date) - +new Date(y.date))[patches.length - 1]
  if (last) {
    const next = (Math.round((+last.version + 0.1) * 10) / 10).toFixed(1)
    const day = versions.get(next)
    if (day != null && day > +new Date(last.date)) {
      last.end = iso(day + MAINT_START * HOUR)
      patches.push({ id: `${gameId}:patch:${next}`, gameId, version: next, date: iso(day + MAINT_END * HOUR), notes: '', source: 'api', estimated: true })
    }
  }
  // Un mismo evento en dos avisos (el del banner y su actualización): mismo nombre e inicio.
  const seen = new Set<string>()
  const out = events.filter(e => { const k = `${e.kind}:${key(e.title)}:${e.start}`; if (seen.has(k)) return false; seen.add(k); return +new Date(e.end) > now - 3 * DAY })
  return { events: out, patches, codes }
}
