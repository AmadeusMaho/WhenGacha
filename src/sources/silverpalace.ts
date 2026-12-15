import { viaProxy } from '../net'
import type { Featured, GameEvent, Patch, RewardItem } from '../types'
import type { GameSync } from './ennead'
import { pullsIn } from './pulls'

/**
 * Silver Palace (Elementa; lanzamiento mundial el 14 dic 2026 a las 11:00 UTC+8 en PC, PS5, iOS y Android). Fuentes revisadas el 15 dic 2026:
 *  - **Web oficial** (silverpalace.elementagames.com, robots.txt "Disallow:" vacío): la sección de noticias es una app Nuxt que lee una API JSON
 *    pública de la propia web: `/server/index.php/home/news_list?lang=en-us&page=N&size=10` (id, título, portada, categoría news/events/
 *    announcements, `show_time` en segundos) y `/server/index.php/home/news_detail?lang=en-us&id=N` (el aviso en HTML: "◇ Event Duration",
 *    "◆ From server launch until 2027/01/04 11:59:59 (server time)", "◇ Rate-Up Characters", recompensas "Reactor Crystal ×680"…).
 *    Se piden las dos primeras páginas de la lista y el detalle de los avisos recientes que parecen evento o banner (como mucho 8 por ciclo);
 *    caché de 6 h en el proxy (fuente `silverpalace`).
 *  - **Calendario de versión** (aviso "Version Calendar", 12 dic 2026): son dos imágenes, sin texto que leer. Lo anunciado que aún no tiene aviso
 *    propio (banners de Red Rose del 4 ene y de Bunsen con la 1.1 del 25 ene, eventos y rotaciones de Brainstorm) va a mano en `SEEDS`; cada
 *    uno se apaga solo cuando sale su aviso oficial (mismo tipo y nombre o mismo destacado) o cuando acaba.
 *  - **Wiki** (silverpalace.fandom.com): sin eventos todavía, pero sí retratos: "<Nombre> (Character Avatar).png" (`ICON_FILES` en collector.ts).
 *    Los Motives (el "arma" de su gacha) no tienen icono en la wiki: su banner usa la portada del aviso.
 *  - **Códigos**: game.guide (/silver-palace-codes) y, de respaldo, Game8 (codes.ts). Se canjean en la web oficial, no en el juego.
 *  - **Iconos de objetos**: los de la lista de códigos de Game8 (`SP_ICONS`; mismo archivo en todas sus guías).
 *  - Sin fuente: **Discord** (discord.gg/jgKn2T9jFW, canal `silverpalace` pendiente) y X (@SilverPalace_EN) no se leen desde el servidor.
 *
 * Horas: "(server time)" = la hora de cada servidor (cuatro, como HoYoverse: América, Europa, Asia y TW/HK/MO; FAQ oficial del lanzamiento). Las
 * horas se guardan en la de Asia (UTC+8; servers.ts las desplaza). Lo que el aviso da en "(UTC+8)" es el mismo instante en todos (`servers`).
 */
const SITE = 'https://silverpalace.elementagames.com'
const API = `${SITE}/server/index.php/home`
const HOUR = 3_600_000
const DAY = 24 * HOUR
const TZ = 8
const iso = (t: number) => new Date(t).toISOString()

/**
 * Versiones (calendario oficial). La 1.0 salió con el lanzamiento (11:00 UTC+8); la 1.1 empieza el 25 ene tras el mantenimiento, que empieza a las
 * 06:00 UTC+8 (fin de "Starlight Gleaning": "until 2027/01/25 05:59:59 (UTC+8)"; "06:59:59 (KST/JST)" en los avisos coreanos y japoneses); la hora de apertura no está publicada (≈ 11:00 UTC+8, como el lanzamiento).
 */
export const SP_VERSIONS = [
  { version: '1.0', name: 'Burned to Cinders', start: Date.UTC(2026, 11, 14, 11 - TZ), maint: 0 },
  { version: '1.1', name: 'Of Bygone Dreams and First Snow', start: Date.UTC(2027, 0, 25, 11 - TZ), maint: Date.UTC(2027, 0, 25, 6 - TZ) },
]
const LAUNCH = SP_VERSIONS[0].start

/** Otros servidores con el mismo instante cuando el aviso da la hora en UTC+8 fija. */
const OTHERS = ['na', 'eu', 'tw']
/** Zona de cada servidor (servers.ts). Asia y TW: UTC+8 (avisos oficiales). Europa: UTC+1 (leída en el juego, tooltip.gg). América: UTC-5, sin confirmar. */
const OFFSETS: Record<string, number> = { na: -5, eu: 1, tw: 8 }

const MONTHS = ['jan', 'feb', 'mar', 'apr', 'may', 'jun', 'jul', 'aug', 'sep', 'oct', 'nov', 'dec']

/** "2027/01/04 11:59:59", "2026/12/29 at 10:00", "Dec 15, 2026, at 10:00" (hora de Asia/UTC+8) → instante. */
export function spDate(s: string): number | null {
  let m = /(\d{4})\/(\d{1,2})\/(\d{1,2})(?:,?\s*(?:at\s*)?(\d{1,2}):(\d{2})(?::(\d{2}))?)?/.exec(s)
  if (m) return Date.UTC(+m[1], +m[2] - 1, +m[3], (m[4] ? +m[4] : 0) - TZ, m[5] ? +m[5] : 0, m[6] ? +m[6] : 0)
  m = /\b([A-Za-z]{3,9})\.?\s+(\d{1,2}),?\s+(\d{4})(?:,?\s*(?:at\s*)?(\d{1,2}):(\d{2}))?/.exec(s)
  if (m && MONTHS.includes(m[1].slice(0, 3).toLowerCase())) return Date.UTC(+m[3], MONTHS.indexOf(m[1].slice(0, 3).toLowerCase()), +m[2], (m[4] ? +m[4] : 0) - TZ, m[5] ? +m[5] : 0)
  return null
}

/** Una punta del periodo: fecha, "server launch", "the Version 1.0 update" o "version update maintenance begins". */
function point(s: string, end: boolean, from = LAUNCH): { at: number } | null {
  const d = spDate(s)
  if (d != null) return { at: d }
  if (/server launch|official launch/i.test(s)) return { at: LAUNCH }
  const v = /version\s+(\d+\.\d+)/i.exec(s)?.[1]
  const ver = v ? SP_VERSIONS.find(x => x.version === v) : undefined
  if (ver && !end) return { at: ver.start }
  // "until version update maintenance begins": el mantenimiento de la siguiente versión anunciada.
  if (end && /version update|maintenance/i.test(s)) {
    const next = SP_VERSIONS.find(x => x.maint > from)
    if (next) return { at: next.maint }
  }
  return null
}

/** Periodo del aviso desde sus líneas: la de "From … until …" bajo "Event Duration" (o "Gifting Period: From … until …"). */
export function spPeriod(lines: string[]): { start: number; end: number; fixed: boolean } | null {
  for (const l of lines) {
    const m = /\bfrom\s+(.+?)\s+(?:until|to|–|-|~)\s+(.+?)(?:[.。]?\s*$|\.\s)/i.exec(l.replace(/^◆\s*/, ''))
    if (!m || !/\d{4}|launch|version/i.test(m[1] + m[2])) continue
    const a = point(m[1], false), b = a && point(m[2], true, a.at)
    if (!a || !b || b.at <= a.at) continue
    // "(UTC+8)" en el fin: hora fija, igual en todos los servidores.
    return { start: a.at, end: b.at, fixed: /utc\s*\+\s*8/i.test(m[2]) && !/server time/i.test(m[2]) }
  }
  return null
}

/** "Limited 5-star character "Cinderella" and 4-star characters "Bentham", "Argos", and "Firtho"" → destacados. */
export function spFeatured(line: string, motive: boolean): Featured[] {
  const out: Featured[] = []
  // Cada grupo de rareza: "5-star …" seguido de sus nombres entre comillas hasta el siguiente grupo.
  for (const g of line.matchAll(/(\d)-star[^"“]*((?:["“][^"”]+["”][\s,and]*)+)/gi)) {
    const rarity = +g[1]
    for (const n of g[2].matchAll(/["“]([^"”]+)["”]/g)) if (!out.some(f => f.name === n[1])) out.push({ name: n[1], rarity, ...(motive ? { tag: 'Motive' } : {}) })
  }
  return out.sort((a, b) => (b.rarity ?? 0) - (a.rarity ?? 0))
}

/** HTML del aviso → líneas de texto (un párrafo o título por línea). */
export function spLines(html: string): string[] {
  return html.replace(/<\/(?:p|h\d|li|div)>|<br\s*\/?>/gi, '\n').replace(/<[^>]+>/g, '').replace(/&nbsp;/g, ' ').replace(/&amp;/g, '&').replace(/&quot;/g, '"')
    .replace(/&#39;|&apos;/g, "'").split('\n').map(l => l.replace(/\s+/g, ' ').trim()).filter(Boolean)
}

/** Avisos que no son evento ni banner, aunque caigan en "events" (packs de la tienda, el calendario, guías). */
const SKIP = /faq|fair play|guidelines|penalt|bios|recruitment|beta test|creator program|field manual|science of all things|calendar|overview|preview|unveiled/i
/** Lo que se paga (packs, sorteos con moneda de pago, pase): evento menor y sin recompensas contadas. */
const PAID = /pack|bundle|box\b|gleaning|warrant|top-?up/i

export interface SpNews { id: string; title: string; cover?: string; category: string; show_time: number; content?: string; desc?: string }

export function spEvents(gameId: string, news: SpNews[], now = Date.now()): GameEvent[] {
  const out: GameEvent[] = []
  for (const n of news) {
    if (!n.content || SKIP.test(n.title)) continue
    const lines = spLines(n.content)
    const p = spPeriod(lines)
    if (!p || p.end < now - 3 * DAY) continue
    const banner = /\b(?:repertoire|monologue)\b/i.test(n.title)
    const motive = /monologue/i.test(n.title)
    // Título: el nombre entre comillas ("The Ant's Revenge"); los regalos y pases, tal cual.
    const quoted = /["“]([^"”]+)["”]/.exec(n.title)?.[1]
    const title = (quoted ?? n.title).replace(/\s+(?:event\s+)?details$/i, '').trim()
    const rateUp = lines.find(l => /limited\s+5-star/i.test(l) && /4-star/i.test(l) && /and/i.test(l)) ?? lines.find(l => /limited\s+5-star/i.test(l)) ?? ''
    // Los Motives no tienen icono en ninguna fuente (ni la wiki ni Game8): el 5★ lleva la portada del aviso, que es su ilustración.
    const featured = banner ? spFeatured(rateUp, motive).map(f => (motive && f.rarity === 5 && n.cover ? { ...f, icon: n.cover } : f)) : []
    const paid = PAID.test(n.title)
    // Recompensas: las líneas de "Reward Details"/regalo que no son de compra ("Purchasing…", "additionally obtain" del pase de pago).
    // "20 Judgement Shots" → "Judgement Shot ×20" (para que salga en la ficha con su nombre del juego). Si el aviso da el total ("Total Gifts: 20
    // Judgement Shots and 10 Deduction Shots"), solo esa línea: las de cada correo lo repiten por partes.
    const asItems = (l: string) => l.replace(/\b(\d[\d,]*)\s+([A-Z][A-Za-z' ]*?[A-Za-z])(?=\s+and\b|[,.;]|$)/g, (_, k, name: string) => `${name.replace(/(?<!s)s$/, '')} ×${k}`)
    const candidates = banner || (paid && !/warrant/i.test(n.title)) ? [] : lines.filter(l => /×\s?\d|\b\d+\s+[A-Z][a-z]+ Shots?\b|total gifts?/i.test(l)
      && !/purchas|additionally|vision of truth|beacon of truth|refund|draw|prize pool|redeem/i.test(l))
    const total = candidates.filter(l => /total gifts?/i.test(l))
    const { pulls, items } = pullsIn('silverpalace', (total.length ? total : candidates).map(asItems))
    const fixed = p.fixed ? { servers: Object.fromEntries(OTHERS.map(s => [s, { start: iso(p.start), end: iso(p.end) }])) } : {}
    const desc = (n.desc && n.desc.length > 12 ? n.desc : lines.find(l => l.length > 40 && !/^dear detective/i.test(l))) ?? ''
    out.push({
      id: `${gameId}:${banner ? 'banner' : 'event'}:news:${n.id}`,
      gameId, kind: banner ? 'banner' : 'event', title, description: desc, image: n.cover,
      start: iso(p.start), end: iso(p.end), items: items as RewardItem[], featured, pulls, source: 'api', official: true,
      ...(paid && !/warrant/i.test(n.title) ? { minor: true } : {}), ...fixed,
    })
  }
  return out
}

/**
 * Lo anunciado en el calendario de versión (imágenes del aviso del 12 dic 2026) que aún no tiene aviso propio. Horas: los banners cambian a las
 * 12:00 de cada servidor (el actual acaba "2027/01/04 11:59:59 (server time)"); lo que empieza con la 1.1, tras su mantenimiento. Los finales que
 * el calendario solo dibuja (sin fecha escrita) van como `estimated`, igual que los banners de la 1.1, cuyo fin aún no se conoce.
 */
interface Seed { title: string; kind: GameEvent['kind']; start: number; end: number; estimated?: boolean; fixedEnd?: boolean; featured?: Featured[]; items?: RewardItem[]; description: string }
const at = (y: number, m: number, d: number, h = 12) => Date.UTC(y, m - 1, d, h - TZ)
const V11 = SP_VERSIONS[1]
const SEEDS: Seed[] = [
  // Fin: "2027/1/25 05:59 (UTC+8)", el mismo instante en todos los servidores (silverpalacelab.com y tooltip.gg, 15 dic 2026; coincide con el fin de
  // "Starlight Gleaning" y con el corte del regalo de bienvenida, "2027/01/25 05:59:59 (UTC+8)", de los avisos oficiales).
  { title: 'The Rose Upon the Rood of Blood', kind: 'banner', start: at(2027, 1, 4), end: V11.maint - 1000, fixedEnd: true,
    featured: [{ name: 'Red Rose', rarity: 5 }], description: 'Limited-Time Repertoire: limited 5-star character Red Rose (Version Calendar).' },
  // Motive 5★ de Red Rose: "The Bloodbath Mystery" (silverpalacelab.com y tooltip.gg; el calendario oficial solo da el nombre del banner).
  { title: 'Wars of the Roses', kind: 'banner', start: at(2027, 1, 4), end: V11.maint - 1000, fixedEnd: true,
    featured: [{ name: 'The Bloodbath Mystery', rarity: 5, tag: 'Motive' }], description: "Limited-Time Monologue: Red Rose's limited 5-star Motive (Version Calendar)." },
  { title: 'Twilight Morningstar', kind: 'banner', start: V11.start, end: V11.start + 21 * DAY, estimated: true,
    featured: [{ name: 'Bunsen', rarity: 5 }], description: 'Limited-Time Repertoire of Version 1.1 "Of Bygone Dreams and First Snow": limited 5-star character Bunsen (Version Calendar).' },
  { title: 'Neither Longing nor Belonging', kind: 'banner', start: V11.start, end: V11.start + 21 * DAY, estimated: true,
    featured: [{ name: 'Neither Longing nor Belonging', rarity: 5, tag: 'Motive' }], description: "Limited-Time Monologue of Version 1.1: Bunsen's limited 5-star Motive (Version Calendar)." },
  // Hasta el fin de la 1.0 (la barra del calendario llega a la 1.1; tooltip.gg: "Dec 14 → Jan 24"). Sin hora escrita: estimado.
  { title: 'Opening Sign In', kind: 'event', start: LAUNCH, end: V11.maint - 1000, estimated: true,
    items: [{ name: 'Judgement Shot', amount: 10 }], description: 'Sign in to claim Judgement Shot ×10.' },
  { title: 'Handbook to Short Jaunts', kind: 'event', start: at(2026, 12, 31, 4), end: at(2027, 1, 16, 4), estimated: true, description: 'Limited-time event (Version Calendar).' },
  { title: 'Daily Procurement', kind: 'event', start: at(2027, 1, 17, 4), end: V11.maint, estimated: true, description: 'Limited-time event (Version Calendar).' },
  { title: 'A Night in Full Bloom', kind: 'event', start: V11.start, end: V11.start + 21 * DAY, estimated: true, description: 'Limited-time event of Version 1.1 (Version Calendar).' },
  { title: "Anipop's Adventures Between the Pages", kind: 'event', start: at(2027, 1, 30, 4), end: at(2027, 2, 13, 4), estimated: true, description: 'Limited-time event of Version 1.1 (Version Calendar).' },
  { title: 'Daily Procurement', kind: 'event', start: at(2027, 2, 10, 4), end: at(2027, 2, 24, 4), estimated: true, description: 'Limited-time event of Version 1.1 (Version Calendar).' },
  // Brainstorm: el modo de desafío rotatorio (dos semanas por fase; el calendario da cada inicio).
  { title: 'Brainstorm: Phase 1', kind: 'challenge', start: LAUNCH, end: at(2027, 1, 11, 4), description: 'Rotating challenge mode (Version Calendar).' },
  { title: 'Brainstorm: Phase 2', kind: 'challenge', start: at(2027, 1, 11, 4), end: V11.maint, description: 'Rotating challenge mode (Version Calendar).' },
  { title: 'Brainstorm: Cognitive Cleansing', kind: 'challenge', start: V11.start, end: at(2027, 2, 8, 4), description: 'Rotating challenge mode (Version Calendar).' },
  { title: 'Brainstorm: Tidal Effect', kind: 'challenge', start: at(2027, 2, 8, 4), end: at(2027, 2, 22, 4), estimated: true, description: 'Rotating challenge mode (Version Calendar).' },
]

const norm = (s: string) => s.toLowerCase().replace(/[^a-z0-9]+/g, '')

export function spSeeds(gameId: string, official: GameEvent[], now = Date.now()): GameEvent[] {
  return SEEDS.flatMap(s => {
    if (s.end < now - 3 * DAY) return []
    // El aviso oficial manda: mismo nombre, o banner con el mismo destacado que empieza a ±2 días.
    const known = official.some(e => (e.kind === s.kind && norm(e.title) === norm(s.title))
      || (s.kind === 'banner' && e.kind === 'banner' && Math.abs(Date.parse(e.start) - s.start) <= 2 * DAY && e.featured.some(f => s.featured?.some(g => g.name === f.name))))
    if (known) return []
    const items = s.items ?? []
    const { pulls } = pullsIn('silverpalace', items.map(i => `${i.name} ×${i.amount}`))
    return [{
      id: `${gameId}:${s.kind}:calendar:${norm(s.title)}:${iso(s.start).slice(0, 10)}`,
      gameId, kind: s.kind, title: s.title, description: s.description, start: iso(s.start), end: iso(s.end),
      items, featured: s.featured ?? [], pulls, source: 'api' as const, official: true, ...(s.estimated ? { precision: 'estimated' as const } : {}),
      // Empieza a la hora de cada servidor y acaba a la vez en todos (UTC+8 fija): las horas de los otros servidores, ya calculadas.
      ...(s.fixedEnd ? { servers: Object.fromEntries(Object.entries(OFFSETS).map(([id, off]) => [id, { start: iso(s.start + (TZ - off) * HOUR), end: iso(s.end) }])) } : {}),
    }]
  })
}

export function spPatches(gameId: string, cycleDays: number): Patch[] {
  return SP_VERSIONS.map((v, i) => {
    const next = SP_VERSIONS[i + 1]
    return {
      id: `${gameId}:${v.version}`, gameId, version: v.version, name: v.name, date: iso(v.start),
      end: iso(next ? next.start : v.start + cycleDays * DAY), notes: '', source: 'api' as const,
    }
  })
}

/**
 * Iconos de objetos (lista de códigos de Game8, 15 dic 2026: la misma imagen en todas sus guías). La wiki aún no tiene iconos de objetos.
 * Las tiradas (Judgement/Deduction/Simulation Shot) y la Piedra Filosofal no salen en esa lista: sin icono hasta que alguna fuente lo publique.
 */
export const SP_ICONS = new Map<string, string>([
  ['reactor crystal', 'https://img.game8.co/uyk998f1vm4d18e5hicbxe79y78d/show'],
  ['ounce', 'https://img.game8.co/mhz6vlelguvc9lplw4ojp5eydyyo/show'],
  ['the science of all things: volume i', 'https://img.game8.co/ihxzndu494sm2awbzcjuttgujgi3/show'],
  ['the science of all things: volume iii', 'https://img.game8.co/nm7zpsx112nc7f71v7y9u8jokzak/show'],
  ['paper bookmark of conspiracy', 'https://img.game8.co/qx0i9rwxezcxg4q5prcqibtlomzb/show'],
  ['gold bookmark of simulation', 'https://img.game8.co/v0rnrwyoidqkglkmssle896tch53/show'],
  ['instinct cache crate', 'https://img.game8.co/qbmccyrfn8t26nhha0jod55gph60/show'],
  ['standard polymerised solution', 'https://img.game8.co/13h35u6wa53275v41o0crobp700m/show'],
])

/** Avisos recientes con aspecto de evento/banner cuyo detalle se pide (como mucho 8 por ciclo; el proxy los guarda 6 h). */
const MAX_DETAILS = 8

export async function syncSilverPalace(gameId: string, cycleDays: number): Promise<GameSync> {
  const list: SpNews[] = []
  for (const page of [1, 2]) {
    const res = await fetch(viaProxy(`${API}/news_list?lang=en-us&page=${page}&size=10`))
    if (!res.ok) { if (page === 1) throw new Error(`silverpalace noticias → HTTP ${res.status}`); break }
    const j = await res.json() as { code?: number; data?: { list?: SpNews[]; total_page?: number } }
    list.push(...(j?.data?.list ?? []))
    if ((j?.data?.total_page ?? 1) <= page) break
  }
  if (!list.length) throw new Error('silverpalace: lista de noticias vacía')
  const now = Date.now()
  const wanted = list.filter(n => !SKIP.test(n.title) && (n.category === 'events' || /gift|sign.?in|login|event|repertoire|monologue/i.test(n.title))
    && n.show_time * 1000 > now - 70 * DAY).slice(0, MAX_DETAILS)
  const detailed: SpNews[] = []
  for (const n of wanted) {
    const j = await fetch(viaProxy(`${API}/news_detail?lang=en-us&id=${encodeURIComponent(n.id)}`)).then(r => (r.ok ? r.json() : null)).catch(() => null) as { data?: { content?: string } } | null
    if (j?.data?.content) detailed.push({ ...n, content: j.data.content })
  }
  const events = spEvents(gameId, detailed, now)
  return { events: [...events, ...spSeeds(gameId, events, now)], patches: spPatches(gameId, cycleDays), codes: [] }
}
