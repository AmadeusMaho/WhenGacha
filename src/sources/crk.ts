import { viaProxy } from '../net'
import type { Featured, GameEvent, Kind, Patch, RewardItem } from '../types'
import { syncPocketGamerCodes } from './codes'
import type { GameSync } from './ennead'
import { decode } from './morimens'
import { pullsIn } from './pulls'

/**
 * Cookie Run: Kingdom (Devsisters; global, un servidor, GMT+9). Fuentes revisadas el 10 dic 2026, todas de **Cookie Run Wiki** (cookierun.wiki, la misma
 * que CookieRun: OvenBreak; robots.txt «Allow: /» para los robots que no son de IA) salvo los códigos:
 *  - /w/List_of_Updates_(Kingdom)/<año>: una sección por actualización (cada 4 semanas, en miércoles) con su imagen de título, «Release Date: November 18,
 *    2026», el enlace a sus notas («[7.11 Patch Notes]»), las Galletas nuevas (retrato «Crk_head_*.png» y rareza) y los eventos nuevos de la actualización y
 *    de la de mitad de ciclo (dos semanas después). Si la wiki ya pone la siguiente con fecha (o «TBA»), sus Galletas salen como banner previsto.
 *  - /w/Gacha_(Kingdom), «Featured Banners → Global»: un recuadro por banner vigente con su nombre («Clarion of the First Times Gacha», «Featured Cookie»,
 *    «Land's Bloom»…), el **fin exacto en UTC** (contador «December 30, 2026 12:00:00 AM UTC») y los destacados (carta, rareza y retrato). El inicio no lo
 *    da: es el de la actualización que trajo a la Galleta (o, si no se sabe, la última), con la hora aproximada.
 *  - Páginas de los eventos de la última actualización (como mucho 6): «It ran from November 18th to December 16th, 2026» (solo días) y las recompensas
 *    de sus tablas (icono `crobIcon` con nombre y cantidad).
 * Horas: la wiki solo da días para eventos y versiones. Los cierres que sí tienen hora (banners de la actualización, el contador de la portada de la wiki
 * para la siguiente versión) son las 06:00 GMT+9 (21:00 UTC de la víspera), y los eventos duran 28 días justos: se usan esas 06:00 GMT+9 con
 * `precision: 'approx'`.
 *  - **Códigos**: PocketGamer (/cookie-run-kingdom/codes/).
 *  - **Sin fuente**: los desafíos (temporadas de Kingdom Arena, Trials of the Nether Realm, Guild Battle, Super Mayhem): las páginas de la wiki no llevan
 *    al día el calendario de temporadas (la de Nether Realm se paró en agosto de 2026) y los avisos oficiales solo fechan algunas.
 * 3–9 páginas por ciclo (12 h de caché en el proxy).
 */
const WIKI = 'https://cookierun.wiki'
const DAY = 86_400_000
const TZ = 9
/** Hora (GMT+9) de los cambios de día del juego: los banners de la actualización cierran a las 06:00 GMT+9. */
const SWITCH_H = 6
const MONTHS = ['january', 'february', 'march', 'april', 'may', 'june', 'july', 'august', 'september', 'october', 'november', 'december']

const iso = (t: number) => new Date(t).toISOString()
const text = (html: string) => decode(html.replace(/<[^>]+>/g, ' ')).replace(/&#0?39;/g, "'").replace(/[\s ]+/g, ' ').trim()
/** «//cdn.wikimg.net/…/thumb/8/81/Crk_head_x.png/18px-Crk_head_x.png» → original con https. */
const img = (src: string) => `https:${src.replace(/^https?:/, '')}`.replace(/\/thumb(\/[0-9a-f]\/[0-9a-f]{2}\/[^/]+)\/\d+px-[^/]+$/, '$1')
const slug = (s: string) => s.toLowerCase().normalize('NFD').replace(/[̀-ͯ]/g, '').replace(/[^a-z0-9]+/g, '-').replace(/^-|-$/g, '')
/** Día D (GMT+9) → sus 06:00 GMT+9 en UTC. */
const at6 = (y: number, m: number, d: number) => Date.UTC(y, m, d, SWITCH_H - TZ)

/** «November 18th, 2026» / «November 18» (+ año aparte) → [año, mes, día]. */
function ymd(s: string, year?: number): [number, number, number] | null {
  const m = /([A-Za-z]+)\.?\s+(\d{1,2})(?:st|nd|rd|th)?(?:,?\s*(?:of\s+)?(\d{4}))?/.exec(s)
  const mo = m ? MONTHS.findIndex(x => x.startsWith(m[1].toLowerCase().slice(0, 3))) : -1
  const y = m?.[3] ? +m[3] : year
  return m && mo >= 0 && y ? [y, mo, +m[2]] : null
}

/** Rareza de la wiki («Legendary», «Super Epic», «Beast»…) → estrellas de la app. */
const rarityOf = (r: string) => (/legendary|ancient|beast|witch|dragon/i.test(r) ? 6 : /epic|costume/i.test(r) ? 5 : 4)

export interface Update {
  name: string
  /** 06:00 GMT+9 del día de salida; null = anunciada sin fecha («TBA»). */
  date: number | null
  version?: string
  image?: string
  cookies: Featured[]
  /** Páginas (/w/<página>) de los eventos nuevos: los de la actualización y, aparte, los de mitad de ciclo. */
  events: string[]
  midEvents: string[]
}

/** Galletas con su retrato en un trozo de la lista: `<img alt="Icon" src="…Crk_head_x.png">` … `<a …>Name</a></span> (<a>Legendary</a> …)`. */
function cookiesIn(html: string): Featured[] {
  const out: Featured[] = []
  for (const c of html.matchAll(/<img alt="Icon" src="([^"]+Crk_head_[^"]+)"[\s\S]*?<a href="\/w\/[^"]+"[^>]*>([^<]+)<\/a><\/span>\s*\(<a [^>]*>([^<]+)<\/a>/g)) {
    const name = text(c[2])
    if (name && !out.some(x => x.name === name)) out.push({ name, icon: img(c[1]), rarity: rarityOf(c[3]) })
  }
  return out
}

/** Páginas enlazadas en «New Events:» (las que existen; las rojas, `/mw/index.php?…redlink`, no). */
const eventLinks = (li: string) => [...li.matchAll(/href="\/w\/([^"#?]+)"/g)].map(m => m[1])
  .filter(p => !/gacha/i.test(decodeURIComponent(p)) && !/[/:]/.test(decodeURIComponent(p))) // subpáginas («Duel_of_Destiny/7.10»): fuera de la regla del proxy

/** Secciones de List_of_Updates_(Kingdom)/<año>. */
export function updates(html: string): Update[] {
  const out: Update[] = []
  for (const p of html.split(/<div class="mw-heading mw-heading2">/).slice(1)) {
    const name = text(/<h2[^>]*>([\s\S]*?)<\/h2>/.exec(p)?.[1] ?? '')
    const rel = /Release Date:\s*<b>([^<]+)<\/b>/.exec(p)?.[1]
    if (!name || !rel) continue
    const d = ymd(text(rel))
    const image = /<div class="patch-img">[\s\S]*?<img [^>]*src="([^"]+)"/.exec(p)?.[1]
    const version = /Patch_Notes_\(Kingdom\)\/(\d+\.\d+)/.exec(p)?.[1]
    const [main, mid = ''] = p.split(/<li><b>Mid-Update/)
    const ev = (s: string) => eventLinks(/<li><b>New Events:<\/b>([\s\S]*?)<\/li>/.exec(s)?.[1] ?? '')
    out.push({ name, date: d ? at6(...d) : null, version, image: image ? img(image) : undefined,
      cookies: cookiesIn(/<li><b>New Cookies:<\/b>([\s\S]*?)<\/li>/.exec(main)?.[1] ?? ''), events: ev(main), midEvents: ev(mid) })
  }
  return out
}

export interface Banner { label: string; currency?: string; end: number; featured: Featured[]; costume: boolean }

/** Recuadros de «Featured Banners → Global» de Gacha_(Kingdom). */
export function banners(html: string): Banner[] {
  const i = html.indexOf('id="Global"')
  if (i < 0) return []
  const j = html.indexOf('<div class="mw-heading', i + 10)
  const sec = html.slice(i, j > 0 ? j : undefined)
  const out: Banner[] = []
  for (const t of sec.split(/<table class="wikitable"/).slice(1)) {
    const th = /<th>([\s\S]*?)<\/th>/.exec(t)?.[1] ?? ''
    const date = /class="countdowndate"[^>]*>([^<]+)</.exec(th)?.[1]
    // «December 30, 2026 12:00:00 AM UTC»
    const m = date && /([A-Za-z]+) (\d{1,2}), (\d{4}) (\d{1,2}):(\d{2}):\d{2} (AM|PM) UTC/.exec(date)
    const mo = m ? MONTHS.indexOf(m[1].toLowerCase()) : -1
    if (!m || mo < 0) continue
    const end = Date.UTC(+m[3], mo, +m[2], (+m[4] % 12) + (m[6] === 'PM' ? 12 : 0), +m[5])
    const label = text(th.split(/<span class="gi-countdown"/)[0])
    const currency = /<img alt="([^"]+)"/.exec(th.split(/<span class="gi-countdown"/)[0])?.[1]
    // «Selectable (up to 3)»: los elegibles no son destacados del banner.
    const body = t.slice(t.indexOf('</th>')).split(/Selectable \(/)[0]
    const featured: Featured[] = []
    let costume = false
    for (const g of body.split(/<li class="gallerybox"/).slice(1)) {
      const rarity = /<div class="gallerytext"><div>[\s\S]*?<img alt="([^"]+)"/.exec(g)?.[1] ?? ''
      const head = /<img alt="Icon" src="([^"]+)"/.exec(g)?.[1]
      const name = text([...g.matchAll(/<a href="\/w\/[^"]+"[^>]*>([^<]+)<\/a>/g)].pop()?.[1] ?? '')
      const isCostume = /Costume_rarity/i.test(g)
      costume ||= isCostume
      if (name && !featured.some(f => f.name === name)) featured.push({ name, icon: head ? img(head) : undefined, rarity: rarityOf(rarity), ...(isCostume ? { tag: 'Costume' } : {}) })
    }
    if (featured.length) out.push({ label, currency: currency && currency !== 'Duration Expired' ? decode(currency) : undefined, end, featured: featured.slice(0, 6), costume })
  }
  return out
}

/** Periodo de una página de evento: el tramo «from X to Y» que empieza más cerca (y no antes) de la actualización. */
export function eventRange(html: string, since: number): [number, number] | null {
  const body = text(html.slice(html.indexOf('mw-parser-output')))
  const year = new Date(since + TZ * 3_600_000).getUTCFullYear()
  let best: [number, number] | null = null
  for (const m of body.matchAll(/\b(?:ran|runs|run|running|will run|available)\s+from\s+([A-Z][a-z]+\.? \d{1,2}(?:st|nd|rd|th)?(?:,? (?:of )?\d{4})?)\s+(?:to|until|through|-|–)\s+([A-Z][a-z]+\.? \d{1,2}(?:st|nd|rd|th)?(?:,? (?:of )?\d{4})?)/g)) {
    const b = ymd(m[2], year), a = ymd(m[1], b?.[0] ?? year)
    if (!a || !b) continue
    let s = at6(...a)
    const e = at6(...b)
    if (s > e) s = at6(a[0] - 1, a[1], a[2]) // «December 30th to January 13th, 2027»
    if (s < since - 2 * DAY || e <= s) continue
    if (!best || s < best[0]) best = [s, e]
  }
  return best
}

const SKIP_SECTION = /package|shop|gacha|probabilit|trivia|gallery|exchange|price|purchase|history/i

/** Recompensas de las tablas de una página de evento (`crobIcon`: nombre en el `title`, cantidad en el `crobIcon`), sumadas por objeto. */
export function eventRewards(html: string): RewardItem[] {
  const body = html.slice(html.indexOf('mw-parser-output')).split(/<table class="[^"]*navbox|Retrieved from/)[0]
  const sum = new Map<string, RewardItem>()
  for (const sec of body.split(/<div class="mw-heading mw-heading2">/)) {
    if (SKIP_SECTION.test(text(/<h2[^>]*>([\s\S]*?)<\/h2>/.exec(sec)?.[1] ?? ''))) continue
    // Dos marcados: con envoltorio `crobIcon-pre` (nombre también en su `title`) o sin él; en los dos, la imagen con el nombre en `alt` y,
    // justo detrás, `<span class="crobIcon">cantidad</span>` (vacío = 1).
    for (const m of sec.matchAll(/<img alt="([^"]+)" src="([^"]+)"[^>]*\/?>(?:<\/a>)?<\/span>(?:<\/span>)?<span class="crobIcon"[^>]*>([^<]*)<\/span>/g)) {
      const name = decode(m[1]).replace(/&#0?39;/g, "'").trim()
      const amount = Number(m[3].replace(/[^\d]/g, '')) || 1
      const prev = sum.get(name)
      sum.set(name, { name, icon: prev?.icon ?? img(m[2]), amount: (prev?.amount ?? 0) + amount })
    }
  }
  return [...sum.values()]
}

/**
 * Tiradas de unas recompensas: Cristales (300 por tirada del Cookie Gacha), Magic/Special Cookie Cutter (1) y la moneda del gacha legendario de la
 * actualización (`currency`, cada vez con otro nombre: «Clarion of the First Times», «Light of Resolution»…; 100 por tirada), que `RULES` cuenta
 * con el nombre genérico «Legendary Gacha Token».
 */
export function crkPulls(items: RewardItem[], currency?: string): number {
  const cur = currency?.toLowerCase().replace(/s$/, '')
  return pullsIn('crk', items.map(i => `${cur && i.name.toLowerCase().replace(/s$/, '') === cur ? 'Legendary Gacha Token' : i.name} x${i.amount}`)).pulls
}

const CHALLENGE = /arena|league|trials of the nether|guild battle|alliance|mayhem|tournament/i
const MINOR = /\bpass$|kingdom policy|stamp rally|shop|exchange/i

export interface EventPage { page: string; html: string; mid: boolean }

export function crkEvents(gameId: string, ups: Update[], gacha: Banner[], pages: EventPage[], now = Date.now()): { events: GameEvent[]; patches: Patch[] } {
  const dated = ups.filter(u => u.date != null).sort((a, b) => a.date! - b.date!)
  const cur = [...dated].reverse().find(u => u.date! <= now + DAY)
  const events: GameEvent[] = []
  const legendaryCurrency = gacha.find(b => b.currency && !b.costume)?.currency

  // Banners vigentes (fin exacto). Inicio: la última actualización anterior al fin (hora aproximada). No la que trajo a la Galleta: la «Super Epic
  // Party» de la 7.11 destaca a Time Shadow Cookie, que salió en agosto.
  for (const b of gacha) {
    if (b.end < now - 3 * DAY) continue
    const from = [...dated].reverse().find(u => u.date! < b.end - DAY)
    const start = from?.date ?? b.end - 28 * DAY
    const names = b.featured.map(f => f.name).join(' & ')
    const title = /gacha/i.test(b.label) ? b.label : `${b.label}: ${names}`
    events.push({
      id: `${gameId}:banner:${slug(b.label)}-${slug(names)}`.slice(0, 120), gameId, kind: 'banner', title, image: from?.image, start: iso(start), end: iso(b.end),
      items: [], featured: b.featured, pulls: 0, official: false, source: 'api', precision: 'approx', ...(b.costume ? { minor: true } : {}),
    })
  }

  // Eventos de la última actualización y de su mitad de ciclo.
  for (const p of pages) {
    if (!cur?.date) break
    const since = cur.date + (p.mid ? 14 * DAY : 0)
    const r = eventRange(p.html, since)
    const [start, end] = r ?? [since, since + (p.mid ? 14 : 28) * DAY]
    if (end < now - 3 * DAY) continue
    const name = decodeURIComponent(p.page).replace(/_/g, ' ').replace(/\s*\(Event\)$/i, '')
    const kind: Kind = CHALLENGE.test(name) ? 'challenge' : 'event'
    // Primero lo que cuenta como tirada (la moneda del gacha legendario, Cristales, cortadores), luego el resto en su orden.
    const pullish = (n: string) => n === legendaryCurrency || /^crystals?$|cookie cutter/i.test(n)
    const items = eventRewards(p.html).sort((a, b) => Number(pullish(b.name)) - Number(pullish(a.name)))
    events.push({
      id: `${gameId}:${kind}:${slug(name)}:${iso(start).slice(0, 10)}`, gameId, kind, title: name, image: cur.image, start: iso(start), end: iso(end),
      items: items.slice(0, 12), featured: [], pulls: crkPulls(items, legendaryCurrency), official: false, source: 'api', precision: 'approx',
      ...(MINOR.test(name) ? { minor: true } : {}),
    })
  }

  // Versiones: el número de sus notas («7.11»); cada una dura hasta la siguiente. La siguiente sin anunciar, a las 4 semanas (siempre ha sido así en 2026).
  const patches: Patch[] = []
  for (const u of dated) {
    if (!u.version || patches.some(p => p.version === u.version)) continue
    patches.push({ id: `${gameId}:patch:${u.version}`, gameId, version: u.version, name: u.name, date: iso(u.date!), notes: '', source: 'api', ...(u.date! > now ? { estimated: true } : {}) })
  }
  for (let i = 0; i + 1 < patches.length; i++) patches[i].end = patches[i + 1].date
  const last = patches[patches.length - 1]
  const tba = ups.find(u => u.date == null)
  if (last) {
    const next = +new Date(last.date) + 28 * DAY
    const [a, b] = last.version.split('.').map(Number)
    last.end = iso(next)
    patches.push({ id: `${gameId}:patch:${a}.${b + 1}`, gameId, version: tba?.version ?? `${a}.${b + 1}`, name: tba?.name, date: iso(next), notes: '', source: 'api', estimated: true })
  }

  // Lo próximo: las Galletas de una actualización anunciada (con fecha, o «TBA» → la versión estimada) que aún no tienen banner en la página de Gacha.
  const nextDate = +new Date(patches[patches.length - 1]?.date ?? now)
  for (const u of ups) {
    const start = u.date ?? (u === tba ? nextDate : null)
    if (start == null || start <= now || !u.cookies.length) continue
    const fresh = u.cookies.filter(c => !events.some(e => e.featured.some(f => f.name === c.name)))
    if (!fresh.length) continue
    events.push({
      id: `${gameId}:banner:new-${slug(fresh.map(c => c.name).join(' '))}`, gameId, kind: 'banner', title: `New: ${fresh.map(c => c.name).join(' & ')}`,
      image: u.image, start: iso(start), end: iso(start + 28 * DAY), items: [], featured: fresh, pulls: 0, official: false, source: 'api', precision: 'estimated',
    })
  }
  return { events, patches }
}

async function getText(url: string): Promise<string> {
  const res = await fetch(viaProxy(url))
  if (!res.ok) throw new Error(`${url} → HTTP ${res.status}`)
  return res.text()
}

export async function syncCrk(gameId: string, now = Date.now()): Promise<GameSync> {
  const y = new Date(now + TZ * 3_600_000).getUTCFullYear()
  // En enero y febrero, también la lista del año anterior: la wiki tarda en crear la página del año nuevo (31 dic 2026: la de 2027 daba 404 y
  // el juego entero se quedaba sin actualizar). Si falta, basta con la anterior.
  const early = new Date(now + TZ * 3_600_000).getUTCMonth() <= 1
  const years = early ? [y - 1, y] : [y]
  const lists = await Promise.all(years.map(yy => getText(`${WIKI}/w/List_of_Updates_(Kingdom)/${yy}`).catch(e => { if (!early) throw e; return '' })))
  const ups = lists.flatMap(updates)
  if (!ups.length) throw new Error('cookierun.wiki (Kingdom): sin lista de actualizaciones')
  const gacha = banners(await getText(`${WIKI}/w/Gacha_(Kingdom)`).catch(() => ''))
  const cur = ups.filter(u => u.date != null && u.date <= now + DAY).sort((a, b) => b.date! - a.date!)[0]
  const pages: EventPage[] = []
  // Los de mitad de ciclo primero (los vigentes en la segunda mitad); como mucho 6 páginas.
  const wanted = cur ? [...cur.midEvents.map(page => ({ page, mid: true })), ...cur.events.map(page => ({ page, mid: false }))].slice(0, 6) : []
  for (const w of wanted) {
    try { pages.push({ ...w, html: await getText(`${WIKI}/w/${w.page}`) }) } catch { /* sin esa página, el resto vale */ }
  }
  const { events, patches } = crkEvents(gameId, ups, gacha, pages, now)
  const codes = await syncPocketGamerCodes('cookie-run-kingdom').catch(() => [])
  return { events, patches, codes }
}
