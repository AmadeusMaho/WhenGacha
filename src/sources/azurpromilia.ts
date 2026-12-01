import { viaProxy } from '../net'
import type { Featured, GameEvent, Kind, Patch, PromoCode } from '../types'
import type { GameSync } from './ennead'

/**
 * Azur Promilia (アズールプロミリア; Manjuu, Yostar en Japón y Nexon en Corea). Salió el 26 nov 2026 (11:00 JST) en Japón, Corea, Taiwán y China;
 * global (inglés) previsto para el verano de 2027. Horas en JST (UTC+9), sin selector de servidor (las guías y la wiki dan solo la hora de Japón).
 * Fuentes (revisadas el 30 nov 2026), 4 páginas por ciclo:
 *  - **Wiki de la comunidad** (azurpromilia.wikiru.jp, robots.txt "Disallow:" vacío): la portada trae el calendario de eventos como JSON
 *    (`var d=[{"s":"2026-11-26","e":"2026-12-17","st":"11:00","et":"04:59","n":"桃花の契り（塗山小玉）","c":"gacha"}…]`) con la hora EXACTA de
 *    inicio y fin de cada banner ("gacha"), evento ("event"), evento web ("webevent") y la salida ("release"). Lo que va entre paréntesis es el
 *    personaje destacado. Sin hora ("st" vacío) se marca "≈". Manda en fechas y nombres.
 *  - **Game8 Japón** (game8.jp/azurpromilia, robots.txt solo cierra comentarios, búsquedas y paginación):
 *    - 845667 "ガチャのおすすめ": los banners en curso con su arte, periodo (fin con hora: "2026/11/26(木)〜2026/12/17(木)4:59") y el 5★ destacado con
 *      su retrato (también los de Anima, que la wiki no pone en el calendario), y el aviso de lo siguiente: «12月17日のメンテナンス後からは、
 *      源千代ピックアップの星弦の観測「焔心を秘めし刀」と、絆心の観測「孤剣は鞘へ」が開催されます» → banners próximos (el de Anima, sin destacado
 *      ni fin publicados: `estimated`, con el fin del de personaje que abre a la vez).
 *    - 847880 "ガチャスケジュール": los banners anunciados con su arte, periodo y retrato del destacado ("源千代ガチャが2026/12/17(木)より開催予定").
 *    - 845666 "シリアルコード一覧": códigos en uso (`input.a-clipboard__textInput`) y sus recompensas ("・秘虹晶×300・普通の星脈結晶×30…").
 *  - **Recompensas de los eventos: sin fuente todavía.** La página de cada evento de la wiki tiene la tabla del "星灯り交換所" con "????" y Game8 no
 *    tiene páginas de evento (solo dice que los eventos limitados dan unos 600 秘虹晶 en total). Se deja dicho en docs/fuentes-y-proxy.md.
 * Tiradas: 160 秘虹晶 (o 星虹, la de pago) por observación (Game8: 80 tiradas = 12 800). Pity: 90 en personaje y 80 en Anima, sin 50/50.
 */
const WIKI = 'https://azurpromilia.wikiru.jp/'
const G8 = 'https://game8.jp/azurpromilia/'
const G8_GACHA = `${G8}845667`
const G8_SCHEDULE = `${G8}847880`
const G8_CODES = `${G8}845666`
const HOUR = 3_600_000
const DAY = 24 * HOUR
const TZ = 9
/** Inicio por defecto de lo que no trae hora: el fin del mantenimiento de los miércoles/jueves (12/17 05:00 en la wiki). */
const DEFAULT_START = '05:00'

/**
 * Traducciones NO oficiales de los nombres (30 nov 2026): el juego solo existe en japonés (el global llega en 2027) y no hay nombres oficiales en
 * otros idiomas. La app las muestra con la marca "trad." / "transl." / "译" y el original al lado (`GameEvent.tr`). Un nombre que no esté aquí
 * se queda en japonés: al salir un banner o evento nuevo, añádelo. "キボ" (las criaturas) se deja como "Kibo".
 */
export const TITLES: Record<string, { es: string; en: string; zh: string }> = {
  '桃花の契り': { es: 'Pacto de la flor de melocotón', en: 'Peach Blossom Pact', zh: '桃花之契' },
  '花霞を胸に': { es: 'Con la bruma de flores en el corazón', en: 'Blossom Haze in My Heart', zh: '花霞藏于心' },
  '焔心を秘めし刃': { es: 'La hoja que oculta un corazón de llamas', en: 'The Blade That Hides a Heart of Flame', zh: '暗藏焰心之刃' },
  '焔心を秘めし刀': { es: 'La hoja que oculta un corazón de llamas', en: 'The Blade That Hides a Heart of Flame', zh: '暗藏焰心之刃' },
  '孤剣は鞘へ': { es: 'La espada solitaria vuelve a su vaina', en: 'The Lone Sword Returns to Its Sheath', zh: '孤剑归鞘' },
  '花逢ひの縁契りて': { es: 'Lazos sellados entre flores', en: 'Bonds Pledged Among Blossoms', zh: '花逢缘契' },
  '刃鳴散る！狩猟の祭典': { es: '¡Choque de espadas! El festival de caza', en: 'Clashing Blades! The Hunting Festival', zh: '刃鸣四散！狩猎祭典' },
  '御霊の戦歌': { es: 'Canto de guerra de los espíritus', en: 'War Song of the Spirits', zh: '御灵战歌' },
  'リリカの大作戦': { es: 'La gran operación de Lyrica', en: "Lyrica's Grand Operation", zh: '莉莉卡大作战' },
  'キボキャンプ大作戦': { es: 'Gran operación: campamento Kibo', en: 'Operation Kibo Camp', zh: 'Kibo露营大作战' },
  '集まれ！キボの巣穴探索': { es: '¡Todos juntos! Exploración de madrigueras Kibo', en: 'Gather Round! Kibo Burrow Expedition', zh: '集合！Kibo巢穴探索' },
}

/**
 * Nombres de personajes y Anima (romanización; no oficiales hasta el global). 塗山小玉 y 源千代: los que usa la prensa en inglés del lanzamiento
 * ("Tushan Xiaoyu", "Minamoto Chiyo", Inven Global y Enduins, nov 2026). En chino, los mismos caracteres en simplificado.
 */
export const NAMES: Record<string, { es: string; en: string; zh: string }> = {
  '塗山小玉': { es: 'Tushan Xiaoyu', en: 'Tushan Xiaoyu', zh: '涂山小玉' },
  '源千代': { es: 'Minamoto Chiyo', en: 'Minamoto Chiyo', zh: '源千代' },
  '花ノ舞': { es: 'Hana no Mai', en: 'Hana no Mai', zh: '花之舞' },
}

const clean = (s: string) => s.replace(/[\s　 ]+/g, ' ').trim()
const iso = (t: number) => new Date(t).toISOString()
const text = (el: Element | null | undefined) => clean(el?.textContent ?? '')

/** Hora de Japón → ms. Los cierres a las :59 se llevan al último segundo de ese minuto. */
export function jst(y: number, mo: number, d: number, hm = '00:00'): number {
  const [h, mi] = hm.split(':').map(Number)
  return Date.UTC(y, mo - 1, d, h - TZ, mi) + (mi === 59 ? 59_000 : 0)
}

/** Personaje entre paréntesis: "桃花の契り（塗山小玉）" → ["桃花の契り", "塗山小玉"]. */
export function splitName(n: string): [string, string | undefined] {
  const m = /^(.+?)\s*[（(]([^（）()]+)[）)]\s*$/.exec(n.trim())
  return m ? [m[1].trim(), m[2].trim()] : [n.trim(), undefined]
}

/* ---------- Wiki (calendario) ---------- */

export interface WikiRow { s: string; e: string; st?: string; et?: string; n: string; c: string; l?: string }

/** El JSON del calendario de la portada (`var d=[…];var c={…};EventCalendar.init(…)`). */
export function wikiCalendar(html: string): WikiRow[] {
  const m = /var d=(\[[\s\S]*?\]);\s*var c=/.exec(html)
  if (!m) return []
  try { return (JSON.parse(m[1]) as WikiRow[]).filter(r => r && r.s && r.n && r.c) } catch { return [] }
}

/**
 * Arte de los eventos en la portada de la wiki: «<a href="./?%E3%82%A4…イベント001_花逢ひの縁契りて"><img src="attach2/…_banner.webp">» → título → URL.
 * Solo los enlaces a páginas "イベントNNN_<título>" (el banner de evento de cada una).
 */
export function wikiImages(html: string): Map<string, string> {
  const out = new Map<string, string>()
  for (const m of html.matchAll(/<a[^>]*href="\.\/\?([^"]+)"[^>]*>\s*<img([^>]*)>/g)) {
    let page = ''
    try { page = decodeURIComponent(m[1].replace(/&amp;/g, '&')) } catch { continue }
    const title = /^イベント\d+_(.+)$/.exec(page)?.[1]
    const src = /data-src="(attach[^"]+)"/.exec(m[2])?.[1] ?? /\ssrc="(attach[^"]+)"/.exec(m[2])?.[1]
    if (title && src && !out.has(title.trim())) out.set(title.trim(), WIKI + src)
  }
  return out
}

const ymd = (s: string) => s.split('-').map(Number) as [number, number, number]

export function wikiEvents(gameId: string, rows: WikiRow[]): { events: GameEvent[]; patches: Patch[] } {
  const events: GameEvent[] = []
  const patches: Patch[] = []
  for (const r of rows) {
    const [sy, sm, sd] = ymd(r.s)
    const [ey, em, ed] = ymd(r.e || r.s)
    const start = jst(sy, sm, sd, r.st || '00:00')
    if (r.c === 'release') {
      patches.push({ id: `${gameId}:patch:1.0`, gameId, version: '1.0', name: clean(r.n), date: iso(start), notes: '', source: 'api' })
      continue
    }
    const end = r.et ? jst(ey, em, ed, r.et) : jst(ey, em, ed, '23:59')
    if (!(end > start)) continue
    const [title, who] = splitName(r.n)
    const kind: Kind = r.c === 'gacha' ? 'banner' : 'event'
    const web = r.c === 'webevent'
    events.push({
      id: `${gameId}:${kind}:ap:${title}:${iso(start).slice(0, 10)}`, gameId, kind, title,
      start: iso(start), end: iso(end), items: [], pulls: 0, source: 'api',
      featured: who ? [{ name: who, ...(kind === 'banner' ? { rarity: 5 } : {}) }] : [],
      ...(kind === 'banner' ? { description: '⟦d.apChar⟧' } : web ? { description: '⟦d.apWeb⟧', minor: true } : {}),
      ...(!r.st || !r.et ? { precision: 'approx' as const } : {}),
    })
  }
  return { events, patches }
}

/* ---------- Game8 ---------- */

export interface G8Banner { title: string; start?: number; end?: number; startTime: boolean; image?: string; featured: Featured[]; anima: boolean }

const imgOf = (el: Element | null | undefined) => {
  const img = el?.querySelector('img')
  return img?.getAttribute('data-src') || (img?.getAttribute('src')?.startsWith('http') ? img.getAttribute('src')! : undefined)
}

/** "2026/11/26(木)〜2026/12/17(木)4:59", "2026/12/17(木) 〜 2027/1/5(火)4:59" → inicio/fin. El año del fin puede faltar. */
export function g8Period(s: string): { start: number; end: number; startTime: boolean } | null {
  const m = /(\d{4})\/(\d{1,2})\/(\d{1,2})(?:\([^)]*\))?\s*(\d{1,2}:\d{2})?\s*[〜~～]\s*(?:(\d{4})\/)?(\d{1,2})\/(\d{1,2})(?:\([^)]*\))?\s*(\d{1,2}:\d{2})?/.exec(s)
  if (!m) return null
  const sy = +m[1]
  const ey = m[5] ? +m[5] : +m[6] < +m[2] ? sy + 1 : sy
  return { start: jst(sy, +m[2], +m[3], m[4] ?? DEFAULT_START), end: jst(ey, +m[6], +m[7], m[8] ?? '23:59'), startTime: !!m[4] }
}

/** Destacados de una celda: «<img alt="塗山小玉画像" data-src="…">塗山小玉» (tras "PU★5"). */
function featuredIn(cell: Element): Featured[] {
  const out: Featured[] = []
  for (const img of cell.querySelectorAll('img')) {
    const alt = img.getAttribute('alt') ?? ''
    const name = /^(.+?)画像$/.exec(alt)?.[1]
    if (!name || /^(火|水|氷|木|風|地|雷|光|闇|無|爆発|破壊|猛攻|増幅|支援)$/.test(name)) continue
    out.push({ name, rarity: 5, icon: img.getAttribute('data-src') ?? undefined })
  }
  return out
}

/** Banners en curso (845667, "開催中のガチャ（観測）一覧"): arte, periodo y destacado. Los permanentes ("無期限") no se listan. */
export function g8Current(html: string): G8Banner[] {
  const doc = new DOMParser().parseFromString(html, 'text/html')
  const out: G8Banner[] = []
  for (const tr of doc.querySelectorAll('tr')) {
    const cells = [...tr.children].filter(c => c.tagName === 'TD')
    if (cells.length !== 2) continue
    const info = text(cells[1])
    if (!/開催期間/.test(info)) continue
    const p = g8Period(info)
    if (!p) continue
    const title = text(cells[0])
    if (!title) continue
    const featured = featuredIn(cells[1])
    // Anima: la de Game8 la llama "花ノ舞"; se distingue por la página ("花ノ舞ガチャ・花霞を胸に") o por no ser un personaje: lo dice el
    // texto del aviso (絆心の観測「…」), que se cruza en `syncAzurPromilia`.
    out.push({ title, ...p, image: imgOf(cells[0]), featured, anima: false })
  }
  return out
}

/** Banners anunciados (847880): «<h3>源千代ガチャが2026/12/17(木)より開催予定</h3>» + tabla con arte, periodo y destacado. */
export function g8Schedule(html: string): G8Banner[] {
  const doc = new DOMParser().parseFromString(html, 'text/html')
  const out: G8Banner[] = []
  for (const h of doc.querySelectorAll('h3')) {
    if (!/開催予定/.test(text(h))) continue
    const table = h.nextElementSibling
    if (table?.tagName !== 'TABLE') continue
    const p = g8Period(text(table))
    if (!p) continue
    const featured: Featured[] = []
    for (const tr of table.querySelectorAll('tr')) {
      const first = [...tr.children].find(c => c.tagName === 'TD')
      if (first && !first.getAttribute('colspan')) featured.push(...featuredIn(first))
    }
    const banner = [...table.querySelectorAll('img')].find(i => /バナー$/.test(i.getAttribute('alt') ?? ''))
    out.push({ title: text(h).replace(/が\d{4}\/.*$/, ''), ...p, image: banner?.getAttribute('data-src') ?? undefined, featured, anima: false })
  }
  return out
}

export interface NextBanner { title: string; who?: string; anima: boolean; month: number; day: number }

/** «12月17日のメンテナンス後からは、源千代ピックアップの星弦の観測「焔心を秘めし刀」と、絆心の観測「孤剣は鞘へ」が開催されます。» */
export function g8Next(html: string): NextBanner[] {
  const plain = clean(html.replace(/<[^>]+>/g, ' '))
  const m = /(\d{1,2})月(\d{1,2})日の(?:メンテナンス|アップデート)後(?:から)?は、(.+?)が開催されます/.exec(plain)
  if (!m) return []
  return [...m[3].matchAll(/(?:([^、「」]+?)ピックアップの)?(星弦|絆心)の観測「([^」]+)」/g)].map(x => ({
    title: x[3].trim(), who: x[1]?.trim(), anima: x[2] === '絆心', month: +m[1], day: +m[2],
  }))
}

/** Nombres de Anima del texto de la página ("限定アニマの絆心の観測「花霞を胸に」"): para marcar los banners en curso que son de Anima. */
export function g8AnimaTitles(html: string): Set<string> {
  const plain = clean(html.replace(/<[^>]+>/g, ' '))
  return new Set([...plain.matchAll(/絆心の観測「([^」]+)」/g)].map(x => x[1].trim()))
}

/** Códigos en uso (845666): «<input class="a-clipboard__textInput" value="AZPR1126">» y en la celda siguiente «・秘虹晶×300<br>・普通の星脈結晶×30». */
export function g8Codes(html: string): PromoCode[] {
  const doc = new DOMParser().parseFromString(html, 'text/html')
  const out: PromoCode[] = []
  let active = false
  for (const el of doc.querySelectorAll('h2, h3, tr')) {
    if (el.tagName !== 'TR') { active = /使用可能|最新/.test(text(el)) && !/期限切れ|使用不可|終了/.test(text(el)); continue }
    if (!active) continue
    const input = el.querySelector('input.a-clipboard__textInput')
    const code = input?.getAttribute('value')?.trim()
    if (!code || out.some(c => c.code === code)) continue
    const cells = [...el.children].filter(c => c.tagName === 'TD')
    const rewardCell = cells[cells.length - 1]
    const rewards = (rewardCell?.innerHTML ?? '').split(/<br\s*\/?>|・/i)
      .map(s => clean(s.replace(/<[^>]+>/g, ' '))).filter(Boolean)
    out.push({ code, rewards })
  }
  return out
}

/* ---------- Unión ---------- */

const sameWho = (a: Featured[], b: Featured[]) => a.some(x => b.some(y => x.name === y.name))
const span = (e: GameEvent) => ({ start: +new Date(e.start), end: +new Date(e.end) })

/**
 * La wiki manda (horas exactas); Game8 añade arte y retratos, los banners de Anima (no están en el calendario de la wiki) y lo anunciado.
 * `now` solo sirve para descartar lo ya terminado hace más de 3 días.
 */
export function mergeAzurPromilia(gameId: string, wiki: GameEvent[], current: G8Banner[], scheduled: G8Banner[], next: NextBanner[],
  animaTitles: Set<string>, now = Date.now()): GameEvent[] {
  const events = wiki.map(e => ({ ...e, featured: e.featured.map(f => ({ ...f })) }))
  const banners = () => events.filter(e => e.kind === 'banner')
  const yearOf = (month: number) => {
    const y = new Date(now + TZ * HOUR).getUTCFullYear()
    return [y - 1, y, y + 1].reduce((a, b) => (Math.abs(Date.UTC(b, month - 1, 15) - now) < Math.abs(Date.UTC(a, month - 1, 15) - now) ? b : a))
  }
  // Hora de inicio de lo que Game8 da solo con el día: la de un banner de la wiki que empieza ese mismo día (11:00 la salida, 05:00 tras mantenimiento).
  const startOf = (b: G8Banner): { start: number; exact: boolean } => {
    if (b.start == null) return { start: 0, exact: false }
    if (b.startTime) return { start: b.start, exact: true }
    const day = iso(b.start + TZ * HOUR).slice(0, 10)
    const same = banners().find(e => iso(+new Date(e.start) + TZ * HOUR).slice(0, 10) === day && e.precision !== 'approx')
    return same ? { start: +new Date(same.start), exact: true } : { start: b.start, exact: false }
  }
  for (const b of [...current, ...scheduled]) {
    if (b.start == null || b.end == null) continue
    const anima = b.anima || animaTitles.has(b.title)
    // Mismo banner en la wiki: mismo destacado (o mismo nombre) y periodos que se tocan.
    const twin = banners().find(e => (sameWho(e.featured, b.featured) || e.title === b.title)
      && Math.min(span(e).end, b.end!) > Math.max(span(e).start, b.start!) - DAY)
    if (twin) {
      twin.image ??= b.image
      twin.featured = twin.featured.map(f => ({ ...f, icon: f.icon ?? b.featured.find(x => x.name === f.name)?.icon }))
      for (const f of b.featured) if (!twin.featured.some(x => x.name === f.name)) twin.featured.push(f)
      continue
    }
    if (b.end < now - 3 * DAY) continue
    const s = startOf(b)
    events.push({
      id: `${gameId}:banner:ap:${b.title}:${iso(s.start).slice(0, 10)}`, gameId, kind: 'banner', title: b.title, image: b.image,
      description: anima ? '⟦d.apAnima⟧' : '⟦d.apChar⟧', start: iso(s.start), end: iso(b.end), items: [], pulls: 0, source: 'api',
      featured: b.featured.map(f => ({ ...f, ...(anima ? { tag: 'Anima' } : {}) })), ...(s.exact ? {} : { precision: 'approx' as const }),
    })
  }
  // Lo anunciado tras el próximo mantenimiento. El de personaje suele estar ya (wiki o 847880): solo se le pone el nombre de Game8 si falta.
  for (const n of next) {
    const day = Date.UTC(yearOf(n.month), n.month - 1, n.day)
    const sameDay = (e: GameEvent) => Math.abs(+new Date(e.start) + TZ * HOUR - day) < DAY
    const known = banners().find(e => e.title === n.title || (n.who && e.featured.some(f => f.name === n.who) && sameDay(e)))
    if (known) continue
    // El otro banner que abre ese día (el de personaje) da la hora de inicio y el fin; si no hay, el fin queda estimado en 3 semanas.
    const pair = banners().find(e => sameDay(e) && e.precision !== 'estimated')
    const start = pair ? +new Date(pair.start) : jst(yearOf(n.month), n.month, n.day, DEFAULT_START)
    const end = pair ? +new Date(pair.end) : start + 21 * DAY - 1000
    events.push({
      id: `${gameId}:banner:ap:${n.title}:${iso(start).slice(0, 10)}`, gameId, kind: 'banner', title: n.title,
      description: n.anima ? '⟦d.apAnimaNext⟧' : '⟦d.apChar⟧', start: iso(start), end: iso(end), items: [], pulls: 0, source: 'api',
      featured: n.who ? [{ name: n.who, rarity: 5 }] : [], precision: 'estimated',
    })
  }
  // Retratos de los personajes de los eventos ("花逢ひの縁契りて（塗山小玉）"): los de su banner.
  const faces = new Map(banners().flatMap(e => e.featured).filter(f => f.icon && !f.tag).map(f => [f.name, f.icon!]))
  for (const e of events) if (e.kind !== 'banner') e.featured = e.featured.map(f => ({ ...f, icon: f.icon ?? faces.get(f.name) }))
  return events.filter(e => +new Date(e.end) > now - 3 * DAY)
}

/**
 * 危機討伐 (jefes de crisis): las 5 晶鍵石 que abren sus cofres se recargan cada lunes a las 05:00 JST, el reinicio semanal (Game8 "デイリー作業":
 * «毎週月曜に5個自動回復», «ウィークリー … 月曜日の午前5時更新»). La semana en curso y la siguiente (esta, estimada).
 */
export function weeklyCrisis(gameId: string, now = Date.now()): GameEvent[] {
  const local = new Date(now + TZ * HOUR)
  const back = (local.getUTCDay() + 6) % 7
  let start = jst(local.getUTCFullYear(), local.getUTCMonth() + 1, local.getUTCDate() - back, '05:00')
  if (start > now) start -= 7 * DAY
  return [0, 1].map(k => {
    const s = start + k * 7 * DAY
    return {
      id: `${gameId}:challenge:cycle:crisis:${iso(s).slice(0, 10)}`, gameId, kind: 'challenge' as const, title: '危機討伐',
      tr: { es: 'Subyugación de crisis', en: 'Crisis Subjugation', zh: '危机讨伐' },
      description: '⟦d.apCrisis⟧', start: iso(s), end: iso(s + 7 * DAY - 1000), items: [], featured: [], pulls: 0, source: 'api' as const,
      ...(k ? { precision: 'estimated' as const } : {}),
    }
  })
}

async function get(url: string): Promise<string> {
  const res = await fetch(viaProxy(url))
  if (!res.ok) throw new Error(`${url} → HTTP ${res.status}`)
  return res.text()
}

export async function syncAzurPromilia(gameId: string, now = Date.now()): Promise<GameSync> {
  const [wk, cur, sch, cod] = await Promise.allSettled([get(WIKI), get(G8_GACHA), get(G8_SCHEDULE), get(G8_CODES)])
  if (wk.status === 'rejected' && cur.status === 'rejected') throw wk.reason
  for (const [name, r] of [['wiki', wk], ['game8 gacha', cur], ['game8 schedule', sch], ['game8 codes', cod]] as const)
    if (r.status === 'rejected') console.warn(`[azurpromilia] ${name}:`, (r.reason as Error)?.message)

  const { events: wiki, patches } = wk.status === 'fulfilled' ? wikiEvents(gameId, wikiCalendar(wk.value)) : { events: [], patches: [] }
  const current = cur.status === 'fulfilled' ? g8Current(cur.value) : []
  const scheduled = sch.status === 'fulfilled' ? g8Schedule(sch.value) : []
  const next = cur.status === 'fulfilled' ? g8Next(cur.value) : []
  const anima = cur.status === 'fulfilled' ? g8AnimaTitles(cur.value) : new Set<string>()
  const art = wk.status === 'fulfilled' ? wikiImages(wk.value) : new Map<string, string>()
  const events = mergeAzurPromilia(gameId, wiki, current, scheduled, next, anima, now)
    .map(e => (e.image || !art.has(e.title) ? e : { ...e, image: art.get(e.title) }))
    .map(e => (TITLES[e.title] ? { ...e, tr: TITLES[e.title] } : e))
    .map(e => ({ ...e, featured: e.featured.map(f => (NAMES[f.name] ? { ...f, tr: NAMES[f.name] } : f)) }))
  const codes = cod.status === 'fulfilled' ? g8Codes(cod.value) : []
  return { events: [...events, ...weeklyCrisis(gameId, now)], patches, codes }
}
