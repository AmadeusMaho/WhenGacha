import { viaProxy } from '../net'
import type { Featured, GameEvent, Kind, Patch, RewardItem } from '../types'
import type { GameSync } from './ennead'
import { md5 } from './md5'
import { pullsIn } from './pulls'

/**
 * Tower of Fantasy (Hotta Studio / Perfect World; servidor estándar, el del gacha). Fuentes revisadas el 6 dic 2026:
 *  - **Wiki de Fandom** (toweroffantasy.fandom.com, API de MediaWiki; la regla `wiki` del proxy, caché de 12 h). Cada evento y cada banner tiene su
 *    página con la plantilla `{{Event}}` o `{{Special Order}}` y su periodo (`time_start` / `time_end`). Se leen de una vez con un generador:
 *      - Category:Event (los 40 últimos cambiados, con su texto): eventos, inicios de sesión (Supply Run, Claim Rewards), Season Updates, pase,
 *        gachapones de trajes (Haute Couture, outfits) y la raid de temporada;
 *      - Category:Weapon_Special_Orders (los 12 últimos): los banners de arma limitados («Abiyssal Destiny (Weapon)/2026-11-24», con el arma
 *        destacada marcada con «^» en `{{Special Order Pool}}`). Los de matrices van a la par (`alongside`) y no se listan aparte.
 *      - La página de cada arma destacada (`|simulacrum = Painter`): el retrato es el del simulacro («Icon Simulacrum Painter.png»).
 *    **Horas**: la wiki escribe la hora de Asia (GMT+8) salvo el inicio tras la actualización, que copia la del aviso oficial en UTC. Comprobado con
 *    los avisos de Steam de 2025–2026 (248 de 265 periodos cierran a las «21:00 (UTC+0)»; los inicios son «After update» o «04:00 (UTC+0)»):
 *      - `10:00` de inicio = fin del mantenimiento, 10:00 UTC («Update Time: November 24, 06:00 - 10:00 (UTC+0)»);
 *      - `12:00` de inicio = 04:00 UTC; `05:00` de fin = 21:00 UTC del día anterior; `04:00` (pase) = 20:00 UTC del día anterior;
 *      - `21:00` de fin (algunas páginas: «Little Rascal (Weapon)/2026-11-24») = la hora UTC del aviso con la fecha de Asia: 21:00 UTC del día anterior.
 *    Un solo instante para todo el mundo (los avisos dan una sola hora en UTC).
 *  - **Avisos oficiales en Steam** (app 2064650): «Ver.6.5 "The Riddle Behind Time" Update Announcement» con «Update Time / November 24, 06:00 -
 *    10:00 (UTC+0)» = la versión. Steam ya no publica los avisos de eventos (desde la 6.2, ago 2026: solo una imagen del calendario); por eso la wiki.
 *    La versión siguiente se estima al cierre de la Season Updates de la actual (21:00 UTC) + el mantenimiento (10:00 UTC del día siguiente).
 *  - **Lo próximo**: la wiki crea las páginas en cuanto Hotta lo anuncia («Supply Run/2026-12-15», sección «Upcoming» de Events). No hay simulacros
 *    anunciados sin fecha (6 dic 2026).
 *  - **Códigos**: página «Promotional Codes» de la wiki (codes.ts, `PAGES`; pestaña «Active Code»).
 *  - Recompensas: `{{Card|Dark Crystal|x=100}}` / `{{Item|Red Nucleus|x=1}}` de las secciones de recompensas (no las tablas de precios de los gachapones).
 *  - El servidor «Warp» (nov 2025) no tiene gacha: no se sigue.
 * 3–4 peticiones por ciclo: 2 generadores de la wiki + armas destacadas + Steam.
 */
const WIKI = 'https://toweroffantasy.fandom.com/api.php'
const STEAM = 'https://api.steampowered.com/ISteamNews/GetNewsForApp/v2/?appid=2064650&count=20&maxlength=0&format=json'
const FILES = 'https://static.wikia.nocookie.net/toweroffantasy/images'
const HOUR = 3_600_000
const DAY = 24 * HOUR
const MONTHS = ['january', 'february', 'march', 'april', 'may', 'june', 'july', 'august', 'september', 'october', 'november', 'december']

const iso = (t: number) => new Date(t).toISOString()

/** Archivo de la wiki → su dirección en el CDN de Fandom (ruta por MD5 del nombre, como MediaWiki). */
export function tofFile(name: string): string {
  const file = name.trim().replace(/^File:/i, '').replace(/\s+/g, '_')
  const h = md5(file)
  return `${FILES}/${h[0]}/${h.slice(0, 2)}/${encodeURIComponent(file)}/revision/latest`
}

/** Iconos de las monedas y billetes del gacha (los mismos archivos que usa la wiki en `{{Item}}`). */
export const TOF_ICONS = new Map(['Dark Crystal', 'Red Nucleus', 'Special Voucher', 'Gold Nucleus', 'Tanium', 'Flame Gold', 'Black Nucleus']
  .map(n => [n.toLowerCase(), tofFile(`Icon Currency ${n}.png`)]))

/**
 * `time_start` / `time_end` de la wiki → ms (UTC). Ver arriba: la wiki va en GMT+8 salvo el inicio tras la actualización (10:00, en UTC) y los
 * cierres a las 21:00 (la hora UTC del aviso con la fecha de Asia).
 */
export function tofTime(s: string | undefined, edge: 'start' | 'end'): number | null {
  const m = /^(\d{4})-(\d{2})-(\d{2})(?:\s+(\d{1,2}):(\d{2})(?::(\d{2}))?)?$/.exec((s ?? '').trim())
  if (!m) return null
  const [y, mo, d, h, mi] = [+m[1], +m[2] - 1, +m[3], m[4] ? +m[4] : 0, m[5] ? +m[5] : 0]
  if (edge === 'start' && h === 10 && mi === 0) return Date.UTC(y, mo, d, 10)
  if (edge === 'end' && h === 21) return Date.UTC(y, mo, d - 1, 21, mi)
  return Date.UTC(y, mo, d, h - 8, mi)
}

/** Parámetros de una plantilla (`{{Event |name = … |time_start = …}}`). */
export function templateArgs(text: string, name: string): Record<string, string> | null {
  const i = text.search(new RegExp(String.raw`\{\{\s*${name}\s*\n`, 'i'))
  if (i < 0) return null
  // Hasta su cierre, contando las plantillas de dentro («|shield = {{WeaponStat|SS}} 16.00» en el cuadro de un arma).
  let depth = 0, j = i
  for (; j < text.length - 1; j++) {
    if (text[j] === '{' && text[j + 1] === '{') { depth++; j++ } else if (text[j] === '}' && text[j + 1] === '}') { depth--; j++; if (!depth) break }
  }
  const body = text.slice(i, j)
  const out: Record<string, string> = {}
  // Solo los parámetros a principio de línea (los de las plantillas anidadas van tras «{{X|» en la misma línea).
  for (const m of body.matchAll(/^\|\s*([a-z_0-9]+)\s*=\s*([^\n|]*)/gim)) out[m[1].toLowerCase()] ??= m[2].trim()
  return out
}

/** `{{Card|Dark Crystal|x=100}}`, `{{Item|Red Nucleus|x=1}}`, `{{Item|Special Voucher}}` de las secciones de recompensas, sumados por nombre. */
export function tofRewards(text: string): RewardItem[] {
  const parts = text.split(/^(==+[^=\n]+==+)\s*$/m)
  const out = new Map<string, number>()
  let take = false
  for (const p of parts) {
    if (/^==/.test(p)) { take = /reward|milestone|objective/i.test(p) && !/weight|pool|price|change history/i.test(p); continue }
    if (!take) continue
    for (const line of p.split('\n')) {
      if (/total of/i.test(line)) continue // «For reaching 240 Milestones, you get a total of: …»: ya están en la tabla
      for (const m of line.matchAll(/\{\{\s*(?:Card|Item)\s*\|\s*([^|}]+?)\s*(?:\|([^}]*))?\}\}/g)) {
        const name = m[1].trim()
        if (/^(?:Gold|Avatar|Avatar Frame|Chat Bubble)\b|:/.test(name) && !/^Gold Nucleus/.test(name)) continue
        const x = /(?:^|\|)\s*x\s*=\s*([\d,]+)/.exec(m[2] ?? '')?.[1]
        out.set(name, (out.get(name) ?? 0) + (x ? Number(x.replace(/,/g, '')) : 1))
      }
    }
  }
  return [...out].map(([name, amount]) => ({ name, amount, ...(TOF_ICONS.get(name.toLowerCase()) ? { icon: TOF_ICONS.get(name.toLowerCase()) } : {}) }))
}

interface Page { pageid: number; title: string; revisions?: { slots: { main: { content: string } } }[] }
const content = (p: Page) => p.revisions?.[0]?.slots?.main?.content ?? ''

const GACHAPON = /gachapon|limited prize pool|haute couture/i

/** Eventos de Category:Event (cada página con `{{Event}}`). Pase, tienda y recompensas por tirar: secundarios. */
export function tofEvents(gameId: string, pages: Page[], now = Date.now()): GameEvent[] {
  const out: GameEvent[] = []
  for (const p of pages) {
    const text = content(p)
    const a = templateArgs(text, 'Event')
    if (!a || /^no$/i.test(a.time_known ?? '')) continue
    const start = tofTime(a.time_start, 'start')
    if (start == null || /indefinite/i.test(`${a.type} ${a.type2}`)) continue
    const open = !a.time_end || /^(none|unknown)$/i.test(a.time_end)
    const endT = open ? null : tofTime(a.time_end, 'end')
    if (open && start < now - 30 * DAY) continue // permanentes (Wanderer's Log, Promotional Codes…)
    const end = endT ?? Math.max(start, now) + 30 * DAY
    if (end < now - DAY || start > now + 60 * DAY || end <= start) continue
    const name = (a.name || p.title.replace(/\/.*$/, '')).replace(/\s*\(Event\)$/, '').trim()
    const intro = /'''[^']+'''\s+is\s+(?:a|an)\s+([^.]+)\./.exec(text)?.[1]
    const gacha = GACHAPON.test(text.slice(0, 1500))
    const kind: Kind = gacha ? 'banner' : /^raid\b|limited-time raid/i.test(p.title) ? 'challenge' : 'event'
    // Order Gift, tienda, recargas y pase: recompensas por pagar o por tirar en los banners (no son gratis): ni recompensas ni tiradas.
    const spend = /^Order Gift|^Store\/|Tanium Purchase|^Pass\//i.test(p.title)
    const items = gacha || spend ? [] : tofRewards(text)
    const pulls = items.length && !spend ? pullsIn(gameId, items.map(i => `${i.name} ×${i.amount}`)).pulls : 0
    out.push({
      id: `${gameId}:${kind}:wiki:${p.pageid}`, gameId, kind, title: name,
      description: gacha ? '⟦d.tofGachapon⟧' : /^Supply Run|^Claim Rewards/i.test(p.title) ? '⟦d.tofLogin⟧' : /^Season Updates/i.test(p.title) ? '⟦d.tofSeason⟧'
        : /^Pass\//.test(p.title) ? '⟦d.tofPass⟧' : intro && !/^(?:event|recurring event) in\b/i.test(intro) ? `${intro.replace(/\[\[(?:[^\]|]*\|)?([^\]]*)\]\]|''+|\{\{[^}]*\}\}/g, '$1').trim()}.` : undefined,
      image: a.image ? tofFile(a.image) : undefined, start: iso(start), end: iso(end), items, featured: [], pulls, source: 'api',
      ...(open ? { open: true } : {}),
      ...(gacha || spend ? { minor: true } : {}),
    })
  }
  return out
}

/** Banners de arma (`{{Special Order}}`): el arma destacada («^Imperial Staff») y su simulacro (de la página del arma). */
export function tofBanners(gameId: string, pages: Page[], weapons: Map<string, { simulacrum?: string; version?: string }>, now = Date.now()): GameEvent[] {
  const out: GameEvent[] = []
  const latest = Math.max(0, ...[...weapons.values()].map(w => Number(w.version) || 0))
  for (const p of pages) {
    const text = content(p)
    const a = templateArgs(text, 'Special Order')
    if (!a || !/weapon/i.test(a.type ?? '')) continue
    const start = tofTime(a.time_start, 'start')
    const end = tofTime(a.time_end, 'end')
    if (start == null || end == null || end < now - DAY || start > now + 60 * DAY) continue
    const weapon = /\{\{\s*Special Order Pool\s*\|\s*\^\s*([^|\n}]+)/i.exec(text)?.[1]?.trim()
    const w = weapon ? weapons.get(weapon.toLowerCase()) : undefined
    const sim = w?.simulacrum
    const featured: Featured[] = weapon ? [{ name: sim ?? weapon, tag: sim ? weapon : undefined, rarity: 5,
      icon: tofFile(sim ? `Icon Simulacrum ${sim}.png` : `Icon Weapon ${weapon}.png`), full: sim ?? weapon }] : []
    // Reposición: un arma de una versión anterior a la del arma más nueva de los banners vigentes (o sin versión en la wiki).
    const rerun = latest > 0 && (Number(w?.version) || 0) < latest
    out.push({
      id: `${gameId}:banner:wiki:${p.pageid}`, gameId, kind: 'banner', title: (a.name || p.title).replace(/\s*\(Weapon\)$/, '').replace(/\/.*$/, ''),
      description: rerun ? '⟦d.tofRerun⟧' : '⟦d.tofBanner⟧', image: a.image ? tofFile(a.image) : undefined,
      start: iso(start), end: iso(end), items: [], featured, pulls: 0, source: 'api',
    })
  }
  return out
}

interface NewsItem { title: string; date: number; contents: string; feedname?: string }

/** «Ver.6.5 "The Riddle Behind Time" Update Announcement» + «November 24, 06:00 - 10:00 (UTC+0)» → la versión, al acabar el mantenimiento. */
export function tofPatches(gameId: string, news: NewsItem[], events: GameEvent[]): Patch[] {
  const out: Patch[] = []
  for (const n of news) {
    const m = /^Ver\.?\s*(\d+\.\d+)\s*["“]?([^"”]*)["”]?\s*Update Announcement/i.exec(n.title.trim())
    if (!m || out.some(p => p.version === m[1])) continue
    const t = /Update Time.*?([A-Z][a-z]+)\s+(\d{1,2}),?\s*\d{1,2}:\d{2}\s*-\s*(\d{1,2}):(\d{2})\s*\(UTC\+0\)/i.exec(n.contents.replace(/\[[^\]]+\]/g, ' '))
    const mo = t ? MONTHS.indexOf(t[1].toLowerCase()) : -1
    // Solo las que dan su hora de actualización (las antiguas, «V4.6 Update Announcements», no la traen así).
    if (!t || mo < 0) continue
    const posted = n.date * 1000
    const y = new Date(posted).getUTCFullYear()
    let at = Date.UTC(y, mo, +t[2], +t[3], +t[4])
    if (at < posted - 60 * DAY) at = Date.UTC(y + 1, mo, +t[2], +t[3], +t[4])
    out.push({ id: `${gameId}:patch:${m[1]}`, gameId, version: m[1], name: m[2].trim() || undefined, date: iso(at), notes: '', source: 'api' })
  }
  out.sort((a, b) => Date.parse(a.date) - Date.parse(b.date))
  // Las últimas cuatro: Steam solo da 20 avisos y entre las antiguas faltan versiones (5.6, 6.0…), que dejarían huecos de meses.
  out.splice(0, Math.max(0, out.length - 4))
  for (let i = 0; i + 1 < out.length; i++) out[i].end = out[i + 1].date
  const last = out[out.length - 1]
  // La siguiente: la Season Updates de la versión acaba a las 21:00 UTC de la víspera; el mantenimiento acaba a las 10:00 UTC.
  const close = events.filter(e => /^Season Updates/i.test(e.title) && !e.open && Date.parse(e.start) >= Date.parse(last?.date ?? '') - DAY)
    .map(e => Date.parse(e.end)).sort((a, b) => b - a)[0]
  if (last && close && close > Date.parse(last.date)) {
    const at = close + 13 * HOUR
    const [x, y] = last.version.split('.').map(Number)
    last.end = iso(at)
    out.push({ id: `${gameId}:patch:${x}.${y + 1}`, gameId, version: `${x}.${y + 1}`, date: iso(at), notes: '', source: 'api', estimated: true })
  }
  return out
}

async function wiki<T>(params: Record<string, string>): Promise<T> {
  const qs = new URLSearchParams({ ...params, format: 'json', formatversion: '2', origin: '*' })
  const res = await fetch(viaProxy(`${WIKI}?${qs}`))
  if (!res.ok) throw new Error(`toweroffantasy.fandom.com → HTTP ${res.status}`)
  return res.json() as Promise<T>
}

const generator = (category: string, limit: number) => wiki<{ query?: { pages?: Page[] } }>({
  action: 'query', generator: 'categorymembers', gcmtitle: `Category:${category}`, gcmsort: 'timestamp', gcmdir: 'desc', gcmlimit: String(limit),
  prop: 'revisions', rvprop: 'content', rvslots: 'main',
}).then(j => j.query?.pages ?? [])

export async function syncTof(gameId: string, now = Date.now()): Promise<GameSync> {
  const [ev, so, news] = await Promise.all([
    generator('Event', 40),
    generator('Weapon_Special_Orders', 12).catch(() => [] as Page[]),
    fetch(viaProxy(STEAM)).then(r => (r.ok ? r.json() : null)).then(j => ((j?.appnews?.newsitems ?? []) as NewsItem[]).filter(n => n.feedname !== undefined ? n.feedname === 'steam_community_announcements' : true)).catch(() => [] as NewsItem[]),
  ])
  // Las armas destacadas de los banners vigentes o próximos: su simulacro y su versión (para saber si es reposición).
  const names = [...new Set(so.filter(p => (tofTime(templateArgs(content(p), 'Special Order')?.time_end, 'end') ?? 0) > now - DAY)
    .map(p => /\{\{\s*Special Order Pool\s*\|\s*\^\s*([^|\n}]+)/i.exec(content(p))?.[1]?.trim()).filter((x): x is string => !!x))].slice(0, 20)
  const weapons = new Map<string, { simulacrum?: string; version?: string }>()
  if (names.length) {
    const j = await wiki<{ query?: { pages?: Page[] } }>({ action: 'query', titles: names.join('|'), prop: 'revisions', rvprop: 'content', rvslots: 'main', redirects: '1' }).catch(() => null)
    for (const p of j?.query?.pages ?? []) {
      const a = templateArgs(content(p), 'Weapon Infobox')
      if (a) weapons.set(p.title.toLowerCase(), { simulacrum: a.simulacrum || undefined, version: a.version || undefined })
    }
  }
  const events = [...tofBanners(gameId, so, weapons, now), ...tofEvents(gameId, ev, now)]
  return { events, patches: tofPatches(gameId, news, events), codes: [] }
}
