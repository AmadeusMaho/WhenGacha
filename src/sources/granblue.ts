import { viaProxy } from '../net'
import type { Featured, GameEvent, RewardItem } from '../types'
import { pullsIn } from './pulls'
import type { GameSync } from './ennead'

/**
 * Granblue Fantasy (Cygames; un solo servidor, JST). Fuente revisada el 30 nov 2026: **gbf.wiki** (la wiki inglesa de la comunidad, muy al día).
 * Su robots.txt cierra `api.php`, `rest.php` y las acciones de edición/historial, pero no las páginas: se leen como HTML.
 *  - **Portada** (`/Main_Page`, 1 petición): "Current Events" (cada evento con su banner y `<span class="localtime" data-start data-end>` en Unix),
 *    "Upcoming Events" (`data-time` de inicio y fin) y "Draw Promotions" (la promoción de la gacha premium: fin en `data-end`, los destacados con su
 *    retrato `Npc_s_<id>.jpg` y nombre en `tooltiptext`).
 *  - **Página de cada evento** (como mucho 4 por ciclo, caché de 12 h): su cabecera trae inicio y fin en `data-time`. Manda sobre la portada:
 *    el 30 nov 2026 la portada daba "A Farewell to Idolatry" desde las 08:00 UTC (17:00 JST) y su página, desde las 10:00 UTC (19:00 JST), la
 *    hora habitual de los eventos de GBF (de 19:00 JST a 20:59/23:59 JST).
 *  - Inicio de la promoción de la gacha: la portada solo da el fin (18:59 JST). El inicio es el día de "New Characters" de "What's New?" (la
 *    portada, misma petición) a las 19:00 JST, la hora a la que cambian las gachas de GBF; marcado "≈" porque la wiki no da esa hora.
 *  - Recompensas: SIN extraer. Las páginas de evento las reparten en cajas de fichas, insignias y honor (tablas por nivel), sin un total que
 *    se pueda sumar con seguridad. Códigos: el juego no tiene códigos de canje públicos.
 */
const BASE = 'https://gbf.wiki'
const HOUR = 3_600_000
const DAY = 24 * HOUR
/** JST = UTC+9: las gachas cambian a las 19:00 JST (10:00 UTC). */
const DRAW_START_UTC_HOUR = 10

const decode = (s: string) => s.replace(/&amp;/g, '&').replace(/&#0?39;|&apos;/g, "'").replace(/&quot;/g, '"').replace(/&#95;/g, '_').replace(/&#160;|&nbsp;/g, ' ')
const iso = (ms: number) => new Date(ms).toISOString()

async function page(path: string): Promise<string> {
  const res = await fetch(viaProxy(`${BASE}${path}`))
  if (!res.ok) throw new Error(`gbf.wiki ${path} → HTTP ${res.status}`)
  return res.text()
}

/** Bloque de una tarjeta de la portada ("card-current-events"), hasta la siguiente tarjeta. */
export function gbfCard(html: string, cls: string): string {
  const i = html.indexOf(`card ${cls}`)
  if (i < 0) return ''
  const j = html.indexOf('<div class="card ', i + cls.length)
  return html.slice(i, j > i ? j : i + 200_000)
}

/** Primer enlace a una página de la wiki (título y ruta) y la imagen original del primer archivo del trozo. */
function linkOf(chunk: string): { title: string; path: string; image?: string } | null {
  const a = /<a href="(\/[^"#?]+)" title="([^"]+)"/.exec(chunk)
  if (!a || /^\/(?:File|Category|Template|Special):/i.test(a[1])) return null
  const img = /<a href="(https:\/\/gbf\.wiki\/images\/[^"]+\.(?:png|jpe?g|webp))" class="mw-file-source"/.exec(chunk)
  return { title: decode(a[2]), path: a[1], image: img?.[1] }
}

export interface GbfRow { title: string; path: string; image?: string; start: number; end: number; redeemEnd?: number }

/**
 * "Current Events": cada grupo de banner (`event-banner__image`) seguido de su `localtime` con inicio y fin. Algunos traen además
 * «Redemption period: …» (1 dic 2026: Unite and Fight acabó el 28 nov y su tienda de canje sigue hasta el 4 dic): `redeemEnd`.
 */
export function gbfCurrent(html: string): GbfRow[] {
  const card = gbfCard(html, 'card-current-events')
  const out: GbfRow[] = []
  for (const part of card.split(/<div class="event-banner&#95;&#95;image/).slice(1)) {
    const l = linkOf(part)
    const t = /data-start="(\d{9,11})" data-end="(\d{9,11})"/.exec(part)
    if (!l || !t) continue
    const red = /Redemption period:[\s\S]{0,300}?data-end="(\d{9,11})"/.exec(part)
    out.push({ ...l, start: +t[1] * 1000, end: +t[2] * 1000, ...(red ? { redeemEnd: +red[1] * 1000 } : {}) })
  }
  return out
}

/** Personajes de temporada en la gacha: «<a …>Holiday Characters</a> … available until <span class="localtime" data-time="…">». */
export function gbfSeasonal(html: string): { name: string; end: number } | null {
  const card = gbfCard(html, 'card-draw-promotions')
  const m = />([A-Z][A-Za-z ]{2,30}) Characters<\/a>[\s\S]{0,600}?available until[\s\S]{0,200}?data-time="(\d{9,11})"/.exec(card)
  return m ? { name: m[1].trim(), end: +m[2] * 1000 } : null
}

/** "Upcoming Events": cada `mainpageevent-event` con su enlace y dos `data-time` (inicio y fin). */
export function gbfUpcoming(html: string): GbfRow[] {
  const card = gbfCard(html, 'card-upcoming-events')
  const out: GbfRow[] = []
  for (const part of card.split(/<div class="mainpageevent-event">/).slice(1)) {
    const l = linkOf(part)
    const times = [...new Set([...part.matchAll(/data-time="(\d{9,11})"/g)].map(m => +m[1] * 1000))].sort((a, b) => a - b)
    if (!l || times.length < 2) continue
    out.push({ ...l, start: times[0], end: times[times.length - 1] })
  }
  return out
}

/** Inicio y fin de la cabecera de la página de un evento (los dos primeros `data-time` distintos). */
export function gbfEventTimes(html: string): [number, number] | null {
  const times = [...new Set([...html.slice(0, 400_000).matchAll(/class="localtime" data-time="(\d{9,11})"/g)].map(m => +m[1] * 1000))].slice(0, 2)
  return times.length === 2 && times[1] > times[0] ? [times[0], times[1]] : null
}

/** "Draw Promotions": fin de la promoción, imagen del banner y destacados (nombre + retrato). */
export function gbfDraw(html: string): { end: number; image?: string; featured: Featured[] } | null {
  const card = gbfCard(html, 'card-draw-promotions')
  const t = /data-end="(\d{9,11})"[^>]*data-text-after="This banner promotion/.exec(card)
  if (!t) return null
  const image = /<a href="(https:\/\/gbf\.wiki\/images\/[^"]+)" class="mw-file-source"/.exec(card)?.[1]
  const featured: Featured[] = []
  // Cada destacado: su retrato ("…/Npc_s_3040620000_01.jpg") y, justo después, su nombre en la burbuja ("<span class="tooltiptext">Metera (Grand)</span>").
  for (const m of card.matchAll(/<a href="(https:\/\/gbf\.wiki\/images\/[^"]*\/Npc_s_[^"]+)" class="mw-file-source"[^>]*>(?:<!--[^>]*-->)?<\/a><\/span><span class="tooltiptext"[^>]*>([^<]+)<\/span>/g)) {
    const name = decode(m[2]).trim()
    if (!featured.some(f => f.name === name)) featured.push({ name, icon: m[1], rarity: 5 })
  }
  return { end: +t[1] * 1000, image, featured: featured.slice(0, 10) }
}

/** Días de "What's New?" con personajes nuevos ("2026-11-30" + "New Characters"), del más reciente al más antiguo. */
export function gbfNewCharacterDays(html: string): number[] {
  const card = gbfCard(html, 'card-whats-new')
  const out: number[] = []
  for (const part of card.split(/<h3 id="/).slice(1)) {
    const d = /^(\d{4})-(\d{2})-(\d{2})"/.exec(part)
    if (d && /New_Characters/.test(part.split('<h3')[0])) out.push(Date.UTC(+d[1], +d[2] - 1, +d[3], DRAW_START_UTC_HOUR))
  }
  return out.sort((a, b) => b - a)
}

/**
 * "Future Updates Timeline" (página `User:Umikin/Timeline`, enlazada desde la portada; la mantienen los editores con los avisos de Cygames, horas en JST):
 * cada anuncio es un `<h3 class="… mw-customtoggle-1/15-New_Collab-Shaman_King …">` bajo su mes (`<h2 id="January_2027">`). Solo se toman las
 * colaboraciones y los eventos nuevos con día ("New Collab", "New Event"), no las mejoras, canciones ni productos fuera del juego ("… English
 * Launch" de la Shadowverse Evolve de cartas). Lo anunciado no trae hora ni fin: a las 19:00 JST (la hora de los eventos), estimado y sin fin.
 */
const MONTH_IDS = ['January', 'February', 'March', 'April', 'May', 'June', 'July', 'August', 'September', 'October', 'November', 'December']
export function gbfTimeline(html: string): { title: string; start: number; collab: boolean }[] {
  const out: { title: string; start: number; collab: boolean }[] = []
  let year = 0, month = -1
  for (const m of html.matchAll(/<h2 id="([A-Za-z]+)_(\d{4})"|mw-customtoggle-(\d{1,2})\/(\d{1,2})-New_(Collab|Event)-([^\s"]+)/g)) {
    if (m[1]) { month = MONTH_IDS.indexOf(m[1]); year = +m[2]; continue }
    const name = decode(m[6]).replace(/_/g, ' ').trim()
    if (!year || /launch|card game|\bcd\b|merch/i.test(name)) continue
    const mo = +m[3] - 1
    // El mes del anuncio manda sobre el del apartado si difieren (diciembre bajo "January 2027" sería del año anterior).
    const y = month >= 0 && mo > month + 6 ? year - 1 : month >= 0 && mo < month - 6 ? year + 1 : year
    out.push({ title: m[5] === 'Collab' ? `${name} Collab` : name, start: Date.UTC(y, mo, +m[4], DRAW_START_UTC_HOUR), collab: m[5] === 'Collab' })
  }
  return out
}

const MINOR = /\b(?:campaign|special|celebration|bonus)\b/i
/** Modos recurrentes de competición o de cooperación por puesto: rotatorios. Unite and Fight (PvP de tripulaciones), Dread Barrage, Proving Grounds. */
const CHALLENGE = /^(?:unite and fight|dread barrage|proving grounds)\b/i
const CHALLENGE_DESC: [RegExp, string][] = [[/^unite and fight/i, '⟦d.gbfUnf⟧'], [/^dread barrage/i, '⟦d.gbfDread⟧'], [/^proving grounds/i, '⟦d.gbfProving⟧']]

/** Iconos de la wiki para las recompensas que se suman (archivos de gbf.wiki). */
const ICONS: Record<string, string> = {
  Crystal: 'https://gbf.wiki/images/5/54/Crystal_icon.jpg',
  'Premium Draw Ticket': 'https://gbf.wiki/images/f/f9/Premium_Draw_Ticket_icon.jpg',
}

/** Trozo de la página desde el apartado `id` hasta el siguiente apartado de nivel 2 o 3. */
function section(html: string, id: string): string {
  const i = html.indexOf(`id="${id}"`)
  if (i < 0) return ''
  const j = html.slice(i + id.length).search(/<div class="mw-heading mw-heading[23]"/)
  return html.slice(i, j > 0 ? i + id.length + j : i + 30_000)
}
const plain = (s: string) => decode(s.replace(/<(script|style)[\s\S]*?<\/\1>/g, '').replace(/<br\s*\/?>/g, ' ').replace(/<[^>]+>/g, ' ')).replace(/\s+/g, ' ').trim()
const count = (text: string, item: string) => [...text.matchAll(new RegExp(`${item} ×([\\d,]+)`, 'g'))].reduce((n, m) => n + +m[1].replace(/,/g, ''), 0)

/**
 * Recompensas que se pueden sumar sin suponer nada, de la página del evento:
 *  - "Daily Mission": "Rewards: Crystal ×50, …" cada día del periodo de la misión (sus horas van en el mismo apartado).
 *  - "Event Missions": los Crystal y Premium Draw Ticket de cada misión ("Reset drawbox #1 → Premium Draw Ticket ×1").
 *  - "Notable Rewards": el billete SSR del evento ("Nov 2026 Event SSR Ticket", 1; no es una tirada de la gacha premium) con su icono.
 * Las cajas de fichas, el honor y las insignias no se suman: son tablas por nivel sin total.
 */
export function gbfRewards(html: string, start: number, end: number): RewardItem[] {
  const daily = section(html, 'Daily_Mission')
  const dt = [...new Set([...daily.matchAll(/data-time="(\d{9,11})"/g)].map(m => +m[1] * 1000))]
  const days = dt.length >= 2 ? Math.round((dt[1] - dt[0]) / DAY) : Math.round((end - start) / DAY)
  const dailyText = plain(daily)
  const missions = plain(section(html, 'Event_Missions'))
  const crystals = count(dailyText, 'Crystal') * days + count(missions, 'Crystal')
  const tickets = count(dailyText, 'Premium Draw Ticket') * days + count(missions, 'Premium Draw Ticket')
  const out: RewardItem[] = []
  if (crystals) out.push({ name: 'Crystal', amount: crystals, icon: ICONS.Crystal })
  if (tickets) out.push({ name: 'Premium Draw Ticket', amount: tickets, icon: ICONS['Premium Draw Ticket'] })
  // Cada objeto de la lista: su icono y, después, el enlace con su nombre ("Nov 2026 Event SSR Ticket (page does not exist)" si aún no tiene página).
  // Solo la lista de cabecera (`<li><b>…`): lo de "Items Received from Gifts" es el contenido al azar de los regalos, no una recompensa fija.
  for (const li of section(html, 'Notable_Rewards').split('<li>').slice(1).filter(x => x.startsWith('<b>'))) {
    const icon = /<a href="(https:\/\/gbf\.wiki\/images\/[^"]+)" class="mw-file-source"/.exec(li)?.[1]
    const name = /title="([^"]*?SSR Ticket)(?: \(page does not exist\))?"/.exec(li)?.[1]
    if (name && !out.some(o => o.name === decode(name))) out.push({ name: decode(name), amount: 1, icon })
  }
  return out
}

/** Texto de presentación del evento (el `<blockquote>` del tráiler, al principio de la página), en una línea y como mucho 320 letras. */
export function gbfIntro(html: string): string | undefined {
  const q = /<blockquote[^>]*>([\s\S]*?)<\/blockquote>/.exec(html.slice(0, 300_000))?.[1]
  if (!q) return undefined
  const t = plain(q)
  return t.length > 320 ? `${t.slice(0, t.lastIndexOf(' ', 317))}…` : t || undefined
}

export async function syncGranblue(gameId: string): Promise<GameSync> {
  const html = await page('/Main_Page')
  const now = Date.now()
  const live = (r: GbfRow) => r.end > now - DAY
  // Los próximos enlazan a la página general del evento recurrente ("/Unite_and_Fight"), sin sus horas: valen las de la portada.
  const rows = [...gbfCurrent(html).filter(live).map(r => ({ ...r, own: true })), ...gbfUpcoming(html).filter(live).map(r => ({ ...r, own: false }))]
    .filter((r, i, a) => a.findIndex(o => o.title === r.title && Math.abs(o.start - r.start) < DAY) === i)
  if (!rows.length && !html.includes('card-current-events')) throw new Error('gbf.wiki: la portada no trae "Current Events"')
  const events: GameEvent[] = []
  let pages = 0
  for (const r of rows) {
    // La página del evento manda en las horas (la portada puede dar otra hora de inicio; ver arriba).
    let [start, end] = [r.start, r.end]
    let items: RewardItem[] = [], description: string | undefined
    if (r.own && pages < 4) {
      pages++
      const body = await page(r.path).catch(() => '')
      const exact = body ? gbfEventTimes(body) : null
      if (exact) [start, end] = exact
      if (body) { items = gbfRewards(body, start, end); description = gbfIntro(body) }
    }
    const kind = CHALLENGE.test(r.title) ? 'challenge' as const : 'event' as const
    events.push({
      id: `${gameId}:${kind}:gbf:${r.title}:${iso(start).slice(0, 10)}`, gameId, kind, title: r.title, image: r.image,
      description: kind === 'challenge' ? CHALLENGE_DESC.find(([re]) => re.test(r.title))?.[1] : description,
      start: iso(start), end: iso(end), items, featured: [], source: 'api',
      pulls: pullsIn('granblue', items.map(i => `${i.name} x${i.amount}`)).pulls,
      minor: MINOR.test(r.title) || undefined,
    })
  }
  // Lo anunciado (colaboraciones y eventos nuevos con día), si la portada aún no lo tiene: estimado, sin fin anunciado (14 días para dibujar la barra).
  const announced = await page('/User:Umikin/Timeline').then(gbfTimeline).catch(() => [])
  for (const a of announced) {
    if (a.start < now - DAY || a.start > now + 120 * DAY) continue
    if (events.some(e => Math.abs(Date.parse(e.start) - a.start) < 2 * DAY)) continue
    events.push({
      id: `${gameId}:event:gbf:next:${a.title}`, gameId, kind: 'event', title: a.title, description: a.collab ? '⟦d.gbfCollab⟧' : undefined,
      start: iso(a.start), end: iso(a.start + 14 * DAY - 1000), items: [], featured: [], pulls: 0, source: 'api', precision: 'estimated', open: true,
    })
  }
  // Canje de fichas del evento que ya terminó («Redemption period»): el mismo evento, del fin al cierre de la tienda.
  for (const r of gbfCurrent(html)) {
    if (!r.redeemEnd || r.redeemEnd < now - DAY || r.redeemEnd <= r.end) continue
    events.push({
      id: `${gameId}:event:gbf:redeem:${r.title}:${iso(r.end).slice(0, 10)}`, gameId, kind: 'event', title: `${r.title}: Treasure Exchange`, image: r.image,
      description: '⟦d.gbfRedeem⟧', start: iso(r.end), end: iso(r.redeemEnd), items: [], featured: [], pulls: 0, source: 'api', minor: true,
    })
  }
  const draw = gbfDraw(html)
  // Personajes de temporada (Holiday, Summer, Valentine…) en la gacha premium hasta la fecha que da la portada; el inicio no lo da: hoy, "≈".
  const season = gbfSeasonal(html)
  if (season && season.end > now) {
    events.push({
      id: `${gameId}:banner:gbf:seasonal:${season.name}:${iso(season.end).slice(0, 10)}`, gameId, kind: 'banner', title: `${season.name} Characters (seasonal)`,
      // Inicio: el último día con personajes nuevos ("What's New?"), cuando se suelen añadir; si no hay, el día anterior.
      description: '⟦d.gbfSeasonal⟧', start: iso(gbfNewCharacterDays(html).find(d => d < now) ?? now - DAY), end: iso(season.end), items: [], featured: [], pulls: 0,
      source: 'api', precision: 'approx',
    })
  }
  if (draw && draw.end > now - DAY) {
    // Inicio: el último día con personajes nuevos anterior al fin, a las 19:00 JST (aprox.); si no hay, 7 días antes del fin.
    const start = gbfNewCharacterDays(html).find(d => d < draw.end && draw.end - d <= 21 * DAY) ?? draw.end + 1000 - 7 * DAY
    const lead = draw.featured[0]?.name
    events.push({
      id: `${gameId}:banner:gbf:premium:${iso(draw.end).slice(0, 10)}`, gameId, kind: 'banner',
      // Los "(Grand)" solo salen en la Premium Gala (6 % de SSR; el arte del 30 nov 2026 lo dice: "Premium Gala, SSR rates doubled!").
      title: `${draw.featured.some(f => /\(Grand\)/.test(f.name)) ? 'Premium Gala' : 'Premium Draw'}${lead ? `: ${draw.featured.slice(0, 3).map(f => f.name).join(', ')}` : ''}`, image: draw.image,
      start: iso(start), end: iso(draw.end), items: [], featured: draw.featured, pulls: 0, source: 'api', precision: 'approx',
    })
  }
  return { events, patches: [], codes: [] }
}
