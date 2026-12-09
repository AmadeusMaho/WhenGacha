import type { GameEvent, Kind } from '../types'
import { viaProxy } from '../net'

/**
 * Arknights: Endfield — avisos oficiales de Gryphline (9 dic 2026), respaldo de endfield.wiki.gg.
 *
 * La web oficial (endfield.gryphline.com/en-us/news; robots.txt: `Allow: /`) pide sus avisos a una API JSON sin claves:
 *  - lista: web-news.gryphline.com/api/bulletin?lang=en-us&code=arknights_endfield_official&page=1&pageSize=20&tabs[]=notices
 *  - aviso: web-news.gryphline.com/api/bulletin/<cid>?lang=en-us&code=arknights_endfield_official  (HTML en `data.data`)
 * Se usan 2 peticiones por ciclo: la lista y las "Version Update Notes" de la versión en curso, que traen en un solo aviso todos los banners
 * de operador y de arma de la versión y todos sus eventos, con hora de servidor (América/Europa: UTC-5).
 *
 * Por qué (9 dic 2026): la API de wiki.gg cayó (502 y tiempos de espera; la portada seguía saliendo de la caché de Cloudflare) y Endfield
 * se quedaba con la copia anterior. La wiki sigue mandando (recompensas, horas de Asia, imágenes): esto solo añade lo que ella no tenga
 * (`withEndfieldNews` en index.ts) o la sustituye si no responde.
 *
 * Lo que el aviso no fecha se deja fuera, no se inventa: los banners de arma que "terminan tras 3 Chartered Headhunting" y lo que solo da
 * inicio ("Availability: Dec. 2, 2026 at 12:00"). Lo que acaba "Before version update and maintenance" lleva un fin estimado (`precision:
 * 'estimated'`): el inicio de la versión más su ciclo, menos las 6 h de mantenimiento.
 */
const API = 'https://web-news.gryphline.com/api/bulletin'
const CODE = 'arknights_endfield_official'
/** Hora de servidor de América/Europa (la que usa la app para Endfield; la wiki la da como AMEU). */
const SERVER_UTC = -5
const HOUR = 3_600_000
const DAY = 24 * HOUR
const MONTHS = ['jan', 'feb', 'mar', 'apr', 'may', 'jun', 'jul', 'aug', 'sep', 'oct', 'nov', 'dec']

interface Bulletin { cid: string; tab: string; title: string; displayTime: number; data?: string }

const decode = (s: string) => s.replace(/&nbsp;/g, ' ').replace(/&#x27;|&#39;|&apos;|&rsquo;|&lsquo;/g, "'").replace(/&quot;|&ldquo;|&rdquo;/g, '"')
  .replace(/&lt;/g, '<').replace(/&gt;/g, '>').replace(/&#(\d+);/g, (_m, n: string) => String.fromCodePoint(+n)).replace(/&amp;/g, '&')

/** HTML del aviso → líneas de texto. */
export function noticeLines(html: string): string[] {
  return decode(html.replace(/<br\s*\/?>|<\/(?:p|div|li|h\d|tr)>/gi, '\n').replace(/<[^>]+>/g, ''))
    .split('\n').map(l => l.replace(/[ \t ]+/g, ' ').trim()).filter(Boolean)
}

/** "Dec. 16, 2026 at 11:59" (hora de servidor, UTC-5) → ms UTC. "11:59" es el último minuto: hasta 11:59:59.999, como la wiki. */
export function efDate(s: string, utc = SERVER_UTC): number {
  const m = /\b([A-Z][a-z]{2,8})\.?\s+(\d{1,2}),\s*(\d{4})(?:\s+at\s+(\d{1,2}):(\d{2}))?/.exec(s)
  const mo = m ? MONTHS.indexOf(m[1].slice(0, 3).toLowerCase()) : -1
  if (!m || mo < 0) return NaN
  const min = m[5] ? +m[5] : 0
  return Date.UTC(+m[3], mo, +m[2], (m[4] ? +m[4] : 0) - utc, min, min === 59 ? 59 : 0) + (min === 59 ? 999 : 0)
}

/** Inicio de la versión: fin del mantenimiento de América/Europa ("Americas / Europe Server: Nov. 24, 2026 at 17:00 – Nov. 24, 2026 at 23:00 (UTC-5)"). */
function versionStart(lines: string[]): number {
  for (const l of lines) {
    const m = /^Americas\s*\/\s*Europe Server:\s*(.+?)\s+[–-]\s+(.+?)\s*\(UTC([+-]\d{1,2})\)/.exec(l)
    if (m) return efDate(m[2], +m[3])
  }
  return NaN
}

interface Span { start: number; end: number; estimated: boolean }

/**
 * Texto de un plazo → inicio y fin. Formas de los avisos de Endfield:
 *  "After [X] version update – Dec. 16, 2026 at 11:59 (server time)", "Opens after [X] version update – …",
 *  "Dec. 16, 2026 at 12:00 (server time) – Before version update and maintenance", "Throughout the [X] version",
 *  "Dec. 2, 2026 at 12:00 – Dec. 23, 2026 at 04:00 (server time)".
 * null si no hay fin con fecha (p. ej. "…; ends after 3 [Chartered Headhunting] banners") o falta el inicio.
 */
export function efSpan(text: string, vStart: number, cycleDays: number): Span | null {
  const t = text.replace(/\(server time\)/gi, '').trim()
  const vEnd = vStart + cycleDays * DAY - 6 * HOUR
  if (/^throughout the\b.*\bversion$/i.test(t)) return Number.isFinite(vStart) ? { start: vStart, end: vEnd, estimated: true } : null
  if (/ends after/i.test(t)) return null
  const parts = t.split(/\s+[–—-]\s+/)
  if (parts.length !== 2) return null
  const start = /^(?:opens\s+)?after\b.*\bversion update$/i.test(parts[0]) ? vStart : efDate(parts[0])
  const estimated = /^before version update/i.test(parts[1])
  const end = estimated ? vEnd : efDate(parts[1])
  return Number.isFinite(start) && Number.isFinite(end) && end > start ? { start, end, estimated } : null
}

interface Entry { title: string; rest: string; parent?: string; spans: Span[]; featured?: string[] }

/** Claves de plazo de los avisos (no "Event Update Time" ni "Update Time": son un cambio dentro del evento, sin fin). */
const TIME_KEY = /^·\s*(?:Availability|Event Time|Season Update)\s*:\s*(.*)$/i

/**
 * "Version Update Notes" → banners y eventos. Recorre las líneas: cada "N. [Nombre] …", "○[Nombre]" o "[Nombre] … event" abre un elemento,
 * y sus líneas "· Availability:/Event Time:/Season Update:" le dan el plazo (si el plazo va en varias líneas por servidor, las de América/Europa).
 */
export function efVersionNotes(gameId: string, html: string, cycleDays: number): GameEvent[] {
  const lines = noticeLines(html)
  const vStart = versionStart(lines)
  const entries: Entry[] = []
  let cur: Entry | null = null
  let parent: string | undefined
  for (let i = 0; i < lines.length; i++) {
    const l = lines[i]
    if (/^[■▼]/.test(l)) { cur = null; parent = undefined; continue }
    const h = /^(?:(\d+)\.\s*|(○)\s*)?\[([^\]]+)\]\s*(.*)$/.exec(l)
    if (h) {
      cur = { title: h[3].trim(), rest: h[4], spans: [], parent: h[2] ? parent : undefined }
      if (h[1]) parent = cur.title
      entries.push(cur)
      continue
    }
    if (!cur) continue
    const f = /Rate-UP 6★ (?:operator|weapon)s?\s+((?:\[[^\]]+\](?:\s*(?:,|and|&)\s*)?)+)/i.exec(l)
    if (f && !cur.featured) cur.featured = [...f[1].matchAll(/\[([^\]]+)\]/g)].map(x => x[1].trim())
    const k = TIME_KEY.exec(l)
    if (!k) continue
    if (k[1]) { const s = efSpan(k[1], vStart, cycleDays); if (s) cur.spans.push(s); continue }
    // Plazo por servidor en las líneas siguientes: se toman las de "Americas / Europe Server:" (Sanity Supply: dos tandas).
    let ameu = false
    for (let j = i + 1; j < lines.length && !/^[·■▼○]|^\d+\.\s*\[/.test(lines[j]); j++) {
      if (/server:\s*$/i.test(lines[j])) { ameu = /americas|europe/i.test(lines[j]); continue }
      const s = ameu ? efSpan(lines[j], vStart, cycleDays) : null
      if (s) cur.spans.push(s)
    }
  }

  const out: GameEvent[] = []
  for (const e of entries) {
    for (const [n, s] of e.spans.entries()) {
      const isIssue = /\bIssue$/i.test(e.title) || /^(?:Arsenal|RE-Factor) Issue\b/i.test(e.rest)
      const isHH = !isIssue && /Headhunting/i.test(e.rest)
      let kind: Kind = 'event', title = e.title, description: string, featured: GameEvent['featured'] = []
      if (isIssue || isHH) {
        if (!e.featured?.length) continue
        kind = 'banner'
        // Mismo formato que la wiki (wiki.ts): el título es el destacado; el arma sin su tipo ("Delivery Guaranteed (Arts Unit)" → "Delivery Guaranteed").
        featured = e.featured.slice(0, 3).map(name => ({ name: isIssue ? name.replace(/\s*\([^)]*\)\s*$/, '') : name, rarity: 6 }))
        title = featured.map(f => f.name).join(' / ')
        description = isIssue ? `⟦d.weaponBanner⟧ · ${e.title.replace(/\s+Issue$/i, '')}` : `⟦d.efBanner|${e.title}⟧`
      } else {
        // "[I Dream of Honey Waffles] Narrative Event" → tipo "Narrative"; las temporadas "○[Season of …]" son de su padre ("Echoes of War").
        const type = e.parent ?? (/^(.+?)\s+Event\b/i.exec(e.rest)?.[1] ?? (/challenge/i.test(e.rest) ? 'Challenge' : ''))
        if (/challenge/i.test(type) || /challenge event/i.test(e.rest)) kind = 'challenge'
        description = type ? `⟦d.efType|${/^limited-time challenge$/i.test(type) ? 'Challenge' : type}⟧` : ''
      }
      out.push({
        id: `${gameId}:${kind}:gl:${title}:${new Date(s.start).toISOString()}${n ? `:${n}` : ''}`, gameId, kind, title,
        start: new Date(s.start).toISOString(), end: new Date(s.end).toISOString(), items: [], featured, pulls: 0,
        description: description || undefined, official: true, source: 'api', ...(s.estimated ? { precision: 'estimated' as const } : {}),
      })
    }
  }
  return out
}

async function getJson<T>(url: string): Promise<T> {
  const res = await fetch(viaProxy(url))
  if (!res.ok) throw new Error(`gryphline → HTTP ${res.status}`)
  const j = await res.json() as { code?: number; msg?: string; data?: T }
  if (j.code !== 0 || !j.data) throw new Error(`gryphline: ${j.msg || 'respuesta sin datos'}`)
  return j.data
}

/** Banners y eventos de la versión en curso desde sus "Version Update Notes" (2 peticiones). Falla si no hay notas recientes. */
export async function syncEndfieldNews(gameId: string, cycleDays = 42): Promise<GameEvent[]> {
  const list = await getJson<{ list: Bulletin[] }>(`${API}?lang=en-us&code=${CODE}&page=1&pageSize=20&tabs%5B%5D=notices`)
  const notes = list.list.filter(b => /Version Update Notes\s*$/i.test(b.title)).sort((a, b) => b.displayTime - a.displayTime)[0]
  if (!notes || Date.now() - notes.displayTime * 1000 > 2 * cycleDays * DAY) throw new Error('gryphline: sin notas de versión recientes')
  const d = await getJson<Bulletin>(`${API}/${notes.cid}?lang=en-us&code=${CODE}`)
  const now = Date.now()
  const events = efVersionNotes(gameId, d.data ?? '', cycleDays).filter(e => Date.parse(e.end) > now - 3 * DAY)
  if (!events.length) throw new Error('gryphline: las notas de versión no traen nada vigente')
  return events
}
