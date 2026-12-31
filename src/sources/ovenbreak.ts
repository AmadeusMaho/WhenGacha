import { viaProxy } from '../net'
import type { Featured, GameEvent, Kind, Patch } from '../types'
import { syncPocketGamerCodes } from './codes'
import type { GameSync } from './ennead'
import { decode } from './morimens'

/**
 * CookieRun: OvenBreak (Devsisters; global, un servidor). Fuentes revisadas el 3 dic 2026:
 *  - **Cookie Run Wiki** (cookierun.wiki; robots.txt permite /w/ salvo las páginas especiales):
 *    - /w/List_of_Updates_(OvenBreak)/<año>: una sección por actualización grande («A Very Summery Holiday!») con su imagen de título, la fecha
 *      («Release Date: November 27th, 2026»), los enlaces a las notas de la grande y de la de mitad de ciclo y las Galletas y Mascotas nuevas.
 *    - /w/Patch_Notes_(OvenBreak)/<Mes>_<día>,_<año>: copia de las notas oficiales, un apartado por contenido («TITLE EVENT: …», «SPECIAL COOKIE
 *      COSTUME DRAW», «TROPHY RACE»…) con su periodo al minuto («Event Period: November 27, 04:00 - December 30, 02:00», «(Draw Period: …)»).
 *      Las horas son GMT+9 (lo dicen las notas que lo indican: «September 23, 04:00 - October 26, 02:00 (GMT+9)»); si una página da otra zona
 *      («(GMT+N)», «(UTC±N)»), manda la suya.
 *    Se leen la lista del año (y la del anterior en enero) y las dos notas más recientes: 3–4 páginas por ciclo, 3 s entre peticiones.
 *  - **Códigos**: PocketGamer (/cookie-run-ovenbreak/coupon-codes/, «The latest … coupon codes»).
 * El juego ya no tiene gacha de Galletas: se desbloquean con Cristales (Épica 2.900, Legendaria 9.900; mascota épica 1.900). Los «Draw» que
 * quedan son de trajes, formas de gominola y glaseados: se listan como banners con los trajes destacados. Las Galletas nuevas de cada
 * actualización, como banner sin fin (quedan a la venta para siempre).
 */
const WIKI = 'https://cookierun.wiki'
const DAY = 86_400_000
const TZ = 9
const MONTHS = ['january', 'february', 'march', 'april', 'may', 'june', 'july', 'august', 'september', 'october', 'november', 'december']

const iso = (t: number) => new Date(t).toISOString()
const text = (html: string) => decode(html.replace(/<[^>]+>/g, ' ')).replace(/[\s ]+/g, ' ').trim()
/** «//cdn.wikimg.net/…/thumb/9/95/X.png/17px-X.png» → original con https. */
const img = (src: string) => `https:${src.replace(/^https?:/, '')}`.replace(/\/thumb(\/[0-9a-f]\/[0-9a-f]{2}\/[^/]+)\/\d+px-[^/]+$/, '$1')
const title = (s: string) => s.replace(/^\(COMING SOON\)\s*/i, '').toLowerCase().replace(/(^|[\s:(&/-])([a-z])/g, (_m, a: string, b: string) => a + b.toUpperCase())
  .replace(/\b(Of|The|And|A|An|In|On|To|At|For|With)\b/g, (w, _x, i: number) => (i ? w.toLowerCase() : w)).replace(/: ([a-z])/g, (_m, c: string) => `: ${c.toUpperCase()}`)

export interface Update { name: string; date: number; image?: string; notes: string[]; cookies: Featured[] }

/** «November 27th, 2026» → ese día (medianoche GMT+9). */
function releaseDay(s: string): number | null {
  const m = /([A-Za-z]+)\s+(\d{1,2})(?:st|nd|rd|th)?,\s*(\d{4})/.exec(s)
  const mo = m ? MONTHS.indexOf(m[1].toLowerCase()) : -1
  return m && mo >= 0 ? Date.UTC(+m[3], mo, +m[2], -TZ) : null
}

/** Secciones de List_of_Updates_(OvenBreak)/<año>. */
export function updates(html: string): Update[] {
  const out: Update[] = []
  const parts = html.split(/<div class="mw-heading mw-heading2">/).slice(1)
  for (const p of parts) {
    const name = text(/<h2[^>]*>([\s\S]*?)<\/h2>/.exec(p)?.[1] ?? '')
    const date = releaseDay(text(/Release Date:\s*<b>([^<]+)<\/b>/.exec(p)?.[1] ?? ''))
    if (!name || date == null) continue
    const image = /<div class="patch-img">[\s\S]*?<img [^>]*src="([^"]+)"/.exec(p)?.[1]
    const notes = [...new Set([...p.matchAll(/href="\/w\/(Patch_Notes_\(OvenBreak\)\/[^"#]+)"/g)].map(m => m[1]))]
    const cookies: Featured[] = []
    const li = /<li><b>New Cookies &amp; Pets:<\/b>([\s\S]*?)<\/li>/.exec(p)?.[1] ?? ''
    for (const c of li.matchAll(/<img [^>]*src="([^"]+)"[\s\S]*?<a href="\/w\/[^"]+"[^>]*>([\s\S]*?)<\/a>\s*(?:<\/span>)?\s*\((\w+)\)/g)) {
      const n = text(c[2])
      if (n && !cookies.some(x => x.name === n)) cookies.push({ name: n, icon: img(c[1]), rarity: /legendary|ancient|dragon/i.test(c[3]) ? 6 : 5, ...(/cookie/i.test(n) ? {} : { tag: 'Pet' }) })
    }
    out.push({ name, date, image: image ? img(image) : undefined, notes, cookies })
  }
  return out
}

/** «Patch_Notes_(OvenBreak)/November_27,_2026» → fecha (medianoche GMT+9). */
export function noteDate(page: string): number | null {
  return releaseDay(decodeURIComponent(page.split('/').pop() ?? '').replace(/_/g, ' '))
}

export interface Section { name: string; start: number; end: number; image?: string; faces: Featured[]; coming: boolean }

/** Apartados de unas notas con su periodo: «Month DD, HH:MM - Month DD, HH:MM». Un apartado con varias partes va del primer inicio al último fin. */
export function sections(html: string, page: number): Section[] {
  const tz = Number(/\((?:GMT|UTC)\s*([+-]\d{1,2})\)/.exec(html)?.[1] ?? TZ)
  const year = new Date(page + TZ * 3_600_000).getUTCFullYear(), pm = new Date(page + TZ * 3_600_000).getUTCMonth()
  const at = (mo: string, d: string, h: string, mi: string) => {
    const m = MONTHS.indexOf(mo.toLowerCase())
    if (m < 0) return null
    const y = m < pm - 6 ? year + 1 : m > pm + 6 ? year - 1 : year
    return Date.UTC(y, m, +d, +h - tz, +mi)
  }
  const out: Section[] = []
  const parts = html.split(/<div class="mw-heading mw-heading[23]">/).slice(1)
  for (const p of parts) {
    const raw = text(/<h[23][^>]*>([\s\S]*?)<\/h[23]>/.exec(p)?.[1] ?? '')
    if (!raw || raw !== raw.toUpperCase()) continue
    let start = Infinity, end = -Infinity
    for (const m of text(p).matchAll(/([A-Z][a-z]+) (\d{1,2}), (\d{1,2}):(\d{2}) - ([A-Z][a-z]+) (\d{1,2}), (\d{1,2}):(\d{2})/g)) {
      const a = at(m[1], m[2], m[3], m[4]), b = at(m[5], m[6], m[7], m[8])
      if (a == null || b == null || b <= a) continue
      start = Math.min(start, a); end = Math.max(end, b)
    }
    if (!Number.isFinite(start)) continue
    const big = [...p.matchAll(/<img [^>]*src="([^"]+)"[^>]*data-file-width="(\d+)"/g)].find(m => +m[2] >= 300)?.[1]
    const faces: Featured[] = []
    for (const f of p.matchAll(/<img alt="([^"]+)" src="([^"]+(?:costume_head|standard)_[^"]+)"/g)) {
      const n = decode(f[1]).trim()
      if (n !== 'Icon' && !faces.some(x => x.name === n)) faces.push({ name: n, icon: img(f[2]), rarity: 5, tag: 'Costume' })
    }
    out.push({ name: title(raw), start, end, image: big ? img(big) : undefined, faces: faces.slice(0, 8), coming: /^\(COMING SOON\)/i.test(raw) })
  }
  return out
}

const CHALLENGE = /trophy race|team fight|breakout|raid|league|champions|trial|guild|tournament/i
const MINOR = /shop|exchange|lobby|attendance|vote|catcher|errands|half|bonus/i

export function ovenEvents(gameId: string, notes: { page: string; date: number; html: string }[], ups: Update[], now = Date.now()): { events: GameEvent[]; title?: GameEvent } {
  const events: GameEvent[] = []
  let main: GameEvent | undefined
  for (const n of notes) {
    for (const s of sections(n.html, n.date)) {
      if (s.end < now - 3 * DAY) continue
      const kind: Kind = /draw/i.test(s.name) ? 'banner' : CHALLENGE.test(s.name) ? 'challenge' : 'event'
      const id = `${gameId}:${kind}:${s.name.toLowerCase().replace(/[^a-z0-9]+/g, '-')}:${new Date(s.start).toISOString().slice(0, 10)}`
      if (events.some(e => e.id === id)) continue
      const e: GameEvent = {
        id, gameId, kind, title: s.name, image: s.image, start: iso(s.start), end: iso(s.end), items: [], featured: s.faces, pulls: 0,
        official: true, source: 'api', ...(kind === 'event' && MINOR.test(s.name) ? { minor: true } : {}),
      }
      events.push(e)
      if (/^title event/i.test(s.name) && (!main || s.start > +new Date(main.start))) main = e
    }
  }
  // Galletas nuevas: a la venta desde la actualización, sin fin.
  const last = ups.filter(u => u.date <= now + 7 * DAY && u.cookies.length).sort((a, b) => b.date - a.date)[0]
  if (last) {
    const first = notes.filter(n => n.date === last.date).flatMap(n => sections(n.html, n.date)).map(s => s.start)
    const start = first.length ? Math.min(...first) : last.date + 4 * 3_600_000
    events.push({
      id: `${gameId}:banner:new-${last.cookies.map(c => c.name).join('-').toLowerCase().replace(/[^a-z0-9]+/g, '-')}`, gameId, kind: 'banner',
      title: `New: ${last.cookies.map(c => c.name).join(' & ')}`, image: last.image, start: iso(start), end: iso(Math.max(start, now) + 30 * DAY), open: true,
      description: 'Unlock with Crystals', items: [], featured: last.cookies, pulls: 0, official: true, source: 'api', ...(first.length ? {} : { precision: 'approx' as const }),
    })
  }
  return { events, title: main }
}

export function ovenPatches(gameId: string, ups: Update[], titleEvent?: GameEvent): Patch[] {
  const list = [...ups].sort((a, b) => a.date - b.date)
  const out: Patch[] = []
  for (const u of list) {
    const d = new Date(u.date + TZ * 3_600_000)
    let v = `${d.getUTCFullYear() % 100}.${d.getUTCMonth() + 1}`
    if (out.some(p => p.version === v)) v += '.2'
    // Hora de salida: las 04:00 GMT+9 de siempre (el arranque de los eventos de la actualización).
    out.push({ id: `${gameId}:patch:${v}`, gameId, version: v, name: u.name, date: iso(u.date + 4 * 3_600_000), notes: '', source: 'api' })
  }
  for (let i = 0; i + 1 < out.length; i++) out[i].end = out[i + 1].date
  // La siguiente llega cuando cierra el evento del título (Sanrio terminó el 26 oct 02:00 y ese día salió la siguiente; igual en las anteriores).
  const last = out[out.length - 1]
  if (last && titleEvent && +new Date(titleEvent.end) > +new Date(last.date)) {
    const d = new Date(+new Date(titleEvent.end) + TZ * 3_600_000)
    const v = `${d.getUTCFullYear() % 100}.${d.getUTCMonth() + 1}`
    last.end = titleEvent.end
    out.push({ id: `${gameId}:patch:${v}`, gameId, version: v === last.version ? `${v}.2` : v, date: titleEvent.end, notes: '', source: 'api', estimated: true })
  }
  return out
}

async function getText(url: string): Promise<string> {
  const res = await fetch(viaProxy(url))
  if (!res.ok) throw new Error(`${url} → HTTP ${res.status}`)
  return res.text()
}

export async function syncOvenBreak(gameId: string, now = Date.now()): Promise<GameSync> {
  const y = new Date(now + TZ * 3_600_000).getUTCFullYear()
  // En enero y febrero, también la lista del año anterior: la wiki tarda en crear la página del año nuevo (31 dic 2026: la de 2027 daba 404 y
  // el juego entero se quedaba sin actualizar). Si falta, basta con la anterior.
  const early = new Date(now + TZ * 3_600_000).getUTCMonth() <= 1
  const years = early ? [y - 1, y] : [y]
  const lists = await Promise.all(years.map(yy => getText(`${WIKI}/w/List_of_Updates_(OvenBreak)/${yy}`).catch(e => { if (!early) throw e; return '' })))
  const ups = lists.flatMap(updates)
  if (!ups.length) throw new Error('cookierun.wiki (OvenBreak): sin lista de actualizaciones')
  const pages = [...new Set(ups.flatMap(u => u.notes))].map(page => ({ page, date: noteDate(page) ?? 0 }))
    .filter(p => p.date && p.date <= now + 3 * DAY).sort((a, b) => b.date - a.date).slice(0, 2)
  const notes: { page: string; date: number; html: string }[] = []
  for (const p of pages) {
    try { notes.push({ ...p, html: await getText(`${WIKI}/w/${p.page}`) }) } catch { /* sin esas notas, el resto vale */ }
  }
  const { events, title: main } = ovenEvents(gameId, notes, ups, now)
  const codes = await syncPocketGamerCodes('cookie-run-ovenbreak', 'coupon-codes').then(cs => cs.filter(c => !/CRUMBLE/i.test(c.code))).catch(() => [])
  return { events, patches: ovenPatches(gameId, ups, main), codes }
}
