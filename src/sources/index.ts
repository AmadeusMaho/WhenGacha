import type { Game, GameEvent, PromoCode, RewardItem } from '../types'
import { GACHAFOCUS, syncGachafocus } from './gachafocus'
import { syncGame, syncHoyoCodes, type GameSync } from './ennead'
import { hasWikiCodes, syncPocketGamerCodes, syncWikiCodes } from './codes'
import { syncBluepoch } from './bluepoch'
import { withChallengeRewards, type ChallengePage } from './challenges'
import { alExercise, hi3MemorialArena, pgrPainCage, r99Limbo, pgrWarZone } from './cycles'
import { syncCznEvents } from './czn'
import { discordChannel, discordMessages, endingEvents, maintenanceEnds, scheduledMaintenanceEnds, syncDiscord, tweetImages } from './discord'
import { syncAfkJourney } from './afkjourney'
import { syncBd2 } from './bd2'
import { syncInfinityNikki } from './infinitynikki'
import { syncEpic7 } from './epic7'
import { syncDna } from './dna'
import { syncTrickcal, syncTrickcalNews } from './trickcal'
import { syncGfl2, syncGfl2Official } from './gfl2'
import { mhoIcons, syncMho, syncMhoNews } from './mho'
import { BLEACH_ICONS, syncBleach } from './bleach'
import { syncOnmyoji } from './onmyoji'
import { syncPtn } from './ptn'
import { syncSoc } from './soc'
import { syncMongil } from './mongil'
import { syncSuikoden } from './suikoden'
import { syncDaphne, DAPHNE_ICONS } from './daphne'
import { syncAniimo, ANIIMO_ICONS } from './aniimo'
import { syncStarSavior, STARSAVIOR_ICONS } from './starsavior'
import { syncHorizonWalker, HORIZONWALKER_ICONS } from './horizonwalker'
import { syncPersona5x } from './persona5x'
import { syncBaForum } from './nexonba'
import { syncArknightsNews, withArknightsNews } from './yostarak'
import { withImivi } from './imivi'
import { syncMakeDrama } from './makedrama'
import { syncFeh } from './feh'
import { syncSla } from './sla'
import { syncPmex } from './pmex'
import { syncMasterDuel } from './masterduel'
import { syncDbLegends } from './dblegends'
import { syncGranblue } from './granblue'
import { syncLads } from './lads'
import { syncAzurPromilia } from './azurpromilia'
import { syncEtheria } from './etheria'
import { sync7dso } from './sevendso'
import { syncPjsk } from './pjsk'
import { syncBandori } from './bandori'
import { syncSk7 } from './sk7rebirth'
import { MORIMENS_ICONS, syncMorimens } from './morimens'
import { syncExedra } from './exedra'
import { syncOvenBreak } from './ovenbreak'
import { syncCrk } from './crk'
import { hbrPolish, syncHbr } from './hbr'
import { SP_ICONS, syncSilverPalace } from './silverpalace'
import { PETIT_ICONS, syncPetitPlanet } from './petitplanet'
import { syncDuelLinks } from './duellinks'
import { TOF_ICONS, syncTof } from './tof'
import { syncPocket } from './ptcgp'
import { syncResu, syncSwordMaster } from './mobilegames'
import { azurPolish, syncAzurLane } from './azurlane'
import { syncFgo } from './fgo'
import { syncBlueArchive } from './mediawiki'
import { syncKuro, syncPgr, wuwaChallengeRewards, wuwaChallenges, wuwaMatrix, type WuwaRewards } from './kuro'
import { syncHi3Official, syncHonkai3 } from './honkai3'
import { eventPages, syncHoyoWiki, syncWishList } from './hoyowiki'
import { pullsIn, type PullGame } from './pulls'
import { shortDescription } from './summary'
import { STEAM_APPS, syncSteamNews } from './steam'
import { syncLimbus } from './limbus'
import { syncNikke } from './nikke'
import { syncNikkeGg } from './nikkegg'
import { syncNevernessGg } from './nevernessgg'
import { game8Recurring, syncGame8, withGame8Extras } from './game8'
import { syncPrydwen } from './prydwen'
import { syncReverie } from './reverie'
import { syncReverse1999 } from './reverse1999'
import { SS_ICONS, ssPolish, syncStellaSora, syncStellaSoraNews } from './stellasora'
import { syncUma } from './uma'
import { alignPatches, buildPatches, fetchHistory, finalize } from './versions'
import { syncArknights, syncEndfield } from './wiki'
import { syncEndfieldNews } from './gryphline'

const HOUR = 3_600_000
const DAY = 24 * HOUR

/**
 * Gachafocus como complemento (corrige horas y añade lo menor que las wikis no listan) para los juegos con fuente propia.
 * Cada consulta cuenta ante sus protecciones, así que se limita a los juegos donde más aporta: Arknights, Blue Archive y
 * Reverse: 1999 (solo la página de eventos) y NIKKE (eventos y banners). Se ajusta en el servidor con GACHAFOCUS_EXTRAS:
 * "0" lo desactiva, "1" lo activa para todos los juegos, o una lista de ids ("nikke,arknights"). En la app sin servidor, VITE_GACHAFOCUS_EXTRAS.
 */
const env = (globalThis as { process?: { env?: Record<string, string | undefined> } }).process?.env
const EXTRAS_RAW: string | undefined = (env ? env.GACHAFOCUS_EXTRAS : import.meta.env.VITE_GACHAFOCUS_EXTRAS)?.trim()
/**
 * Interruptor general de gachafocus. DESACTIVADO por defecto: su web prohíbe la recolección automatizada (aviso del 6 nov 2026; ofrecerá una API de pago).
 * El código se conserva para usarlo con esa API: con GACHAFOCUS_ENABLED=1 (servidor) / VITE_GACHAFOCUS_ENABLED=1 (app sin servidor) vuelve a consultarse.
 */
const GF_ON = (env ? env.GACHAFOCUS_ENABLED : import.meta.env.VITE_GACHAFOCUS_ENABLED)?.trim() === '1'
const DEFAULT_EXTRAS: Record<string, 'events' | 'all'> = { arknights: 'events', bluearchive: 'events', reverse1999: 'events', nikke: 'all', wuwa: 'events', nte: 'events' }

/** Qué pide a gachafocus un juego que ya tiene fuente propia: nada, solo eventos, o eventos y banners. */
function extrasFor(id: string): 'none' | 'events' | 'all' {
  if (EXTRAS_RAW === '0') return 'none'
  if (EXTRAS_RAW === '1') return 'all'
  if (EXTRAS_RAW) return EXTRAS_RAW.split(',').map(x => x.trim()).includes(id) ? 'all' : 'none'
  return DEFAULT_EXTRAS[id] ?? 'none'
}

// Letras de cualquier alfabeto (30 nov 2026, Azur Promilia): con [^a-z0-9] un título japonés quedaba vacío y `dedupeEvents` juntaba todos los
// eventos del mismo tipo y periodo (御霊の戦歌 desaparecía bajo 刃鳴散る！狩猟の祭典). Las tildes se quitan para que "Pokémon" siga casando con "Pokemon".
const key = (s: string) => s.normalize('NFKD').replace(/\p{M}/gu, '').toLowerCase().replace(/\(.*?\)|[^\p{L}\p{N}]/gu, '')

const wordsOf = (s: string) => s.toLowerCase().split(/[^a-z0-9]+/).filter(w => w.length > 2)
/** Distancia de edición entre dos palabras (para erratas de transcripción: "Rudolph" / "Rudolf"). */
function edits(a: string, b: string): number {
  let prev = Array.from({ length: b.length + 1 }, (_, j) => j)
  for (let i = 1; i <= a.length; i++) {
    const cur = [i]
    for (let j = 1; j <= b.length; j++) cur[j] = Math.min(prev[j] + 1, cur[j - 1] + 1, prev[j - 1] + (a[i - 1] === b[j - 1] ? 0 : 1))
    prev = cur
  }
  return prev[b.length]
}
/**
 * Nombres casi iguales: comparten al menos el 70 % de las palabras (o la misma raíz de 6 letras, o una errata de hasta 2 letras en palabras de 6 o
 * más: "Quiry: Blind Rudolph" de las notas oficiales de NIKKE y "Quiry: Blind Rudolf" de Prydwen, 30 nov 2026). Solo se usa con el mismo periodo.
 */
export function similar(a: string, b: string): boolean {
  const A = wordsOf(a), B = wordsOf(b)
  if (!A.length || !B.length) return false
  const hit = A.filter(w => B.some(x => x === w || (w.length >= 6 && x.slice(0, 6) === w.slice(0, 6)) || (w.length >= 6 && x.length >= 6 && edits(w, x) <= 2))).length
  return hit / Math.max(A.length, B.length) >= 0.7
}

/** Índice del elemento de `base` que es el mismo que `e` (de gachafocus), con otro nombre o formato; -1 si no hay. */
function findMatch(base: GameEvent[], e: GameEvent, used: Set<number>): number {
  const k = key(e.title)
  const names = e.featured.map(f => f.name.toLowerCase())
  return base.findIndex((b, i) => {
    if (used.has(i)) return false
    if ((b.kind === 'banner') !== (e.kind === 'banner')) return false
    // Un rotatorio y un evento solo se unen si el nombre del evento es el del rotatorio o lo contiene entero ("Stygian Onslaught" de la wiki y
    // "Stygian Onslaught: Battle Amid the Great Waves" de ennead, sí). El rotatorio "Immersive Theatre" (DNA, ciclo de 28 días) no es el evento
    // "Immersive Theatre – Rhythm: Flamewrought" del aviso de Steam, que ya acabó: se llevaba su fecha y el rotatorio desaparecía.
    if ((b.kind === 'challenge') !== (e.kind === 'challenge')) {
      const ch = key(b.kind === 'challenge' ? b.title : e.title), ev = key(b.kind === 'challenge' ? e.title : b.title)
      if (!ch.startsWith(ev)) return false
    }
    // Mismo periodo (aprox.): evita confundir una repetición (rerun) con el original.
    if (Math.abs(+new Date(b.start) - +new Date(e.start)) > 3 * DAY) return false
    const bk = key(b.title)
    if (k && bk && (bk.includes(k) || k.includes(bk))) return true
    if (e.kind !== 'banner') return false
    const hay = `${b.title} ${b.featured.map(f => f.name).join(' ')}`.toLowerCase()
    return names.some(n => hay.includes(n))
  })
}

/**
 * Completa una fuente principal con gachafocus. Gachafocus trae inicio y fin con hora exacta (ISO con zona),
 * así que corrige las horas de wikis y agregadores: los eventos que ambas fuentes tienen toman su hora y pierden la marca
 * de aproximado; los que solo tiene gachafocus se añaden. La fuente principal conserva el resto (imágenes, nombres).
 * Excepción: los eventos `official` (avisos del propio juego) con hora exacta no se tocan; las fuentes oficiales mandan.
 */
async function withGachafocus(id: string, gfKey: keyof typeof GACHAFOCUS, main: Promise<GameSync>, eventsOnly = false): Promise<GameSync> {
  if (!GF_ON) return main
  // Los juegos que no tienen otra fuente de eventos (`eventsOnly` forzado) lo usan siempre, pidiendo solo la página de eventos;
  // los demás, según extrasFor().
  if (!eventsOnly) {
    const mode = extrasFor(id)
    if (mode === 'none') return main
    eventsOnly = mode === 'events'
  }
  const [a, b0] = await Promise.allSettled([main, syncGachafocus(id, gfKey, eventsOnly)])
  // Si la fuente principal (p. ej. Prydwen para los banners) falla, se piden también los banners de gachafocus como respaldo.
  const b = eventsOnly && a.status === 'rejected' ? await syncGachafocus(id, gfKey, false).then(v => ({ status: 'fulfilled' as const, value: v }), reason => b0.status === 'fulfilled' ? b0 : { status: 'rejected' as const, reason }) : b0
  if (a.status === 'rejected' && b.status === 'rejected') throw a.reason
  const base: GameSync = a.status === 'fulfilled' ? a.value : { events: [], patches: [], codes: [] }
  if (b.status === 'rejected') return base
  const events = base.events.map(e => ({ ...e }))
  const used = new Set<number>()
  const extra: GameEvent[] = []
  for (const g of b.value.events) {
    const i = findMatch(events, g, used)
    if (i < 0) { extra.push(g); continue }
    used.add(i)
    // Las fuentes oficiales mandan: gachafocus solo corrige sus horas si el aviso no las daba (marcadas "≈").
    if (events[i].official && !events[i].precision) continue
    events[i] = { ...events[i], start: g.start, end: g.end, precision: undefined }
  }
  return { ...base, events: [...events, ...extra] }
}

/** Une dos fuentes complementarias de un mismo juego; con que responda una, basta. */
async function both(a: Promise<GameSync>, b: Promise<GameSync>): Promise<GameSync> {
  const [x, y] = await Promise.allSettled([a, b])
  if (x.status === 'rejected' && y.status === 'rejected') throw x.reason
  const ok = [x, y].flatMap(r => (r.status === 'fulfilled' ? [r.value] : []))
  return { events: ok.flatMap(s => s.events), patches: ok.flatMap(s => s.patches), codes: ok.flatMap(s => s.codes) }
}

/**
 * Une una fuente oficial de eventos (manda en nombres y horas) con una de la comunidad (Reverie): de los eventos que tienen ambas,
 * la oficial conserva su imagen (salvo `communityArt`: cuando la oficial solo tiene la cabecera genérica del aviso, como Kuro) y toma de la otra
 * la descripción, los personajes y las recompensas que le falten; los que solo tiene la comunidad se añaden. Si una falla, queda la otra.
 */
async function officialFirst(official: Promise<GameSync>, community: Promise<GameSync>, communityArt = false): Promise<GameSync> {
  const [o, c] = await Promise.allSettled([official, community])
  if (o.status === 'rejected') {
    console.warn('[sources] fuente oficial:', (o.reason as Error)?.message ?? o.reason)
    if (c.status === 'rejected') throw o.reason
    return c.value
  }
  if (c.status === 'rejected') return o.value
  const events = o.value.events.map(e => ({ ...e }))
  const used = new Set<number>()
  const extra: GameEvent[] = []
  for (const r of c.value.events) {
    let i = findMatch(events, r, used)
    // Mismo nombre y mismo fin aunque la comunidad dé otro inicio (p. ej. Game8 con un día equivocado).
    if (i < 0) i = events.findIndex((e, j) => !used.has(j) && e.kind === r.kind && key(e.title) === key(r.title) && Math.abs(+new Date(e.end) - +new Date(r.end)) <= DAY)
    // Mismo periodo (±1 día) y nombre casi igual ("Unjust Judgement" / "Judgment"): al menos el 70 % de las palabras en común.
    if (i < 0) i = events.findIndex((e, j) => !used.has(j) && e.kind === r.kind && Math.abs(+new Date(e.start) - +new Date(r.start)) <= DAY
      && Math.abs(+new Date(e.end) - +new Date(r.end)) <= DAY && similar(e.title, r.title))
    if (i < 0) { extra.push(r); continue }
    used.add(i)
    // Hora exacta antes que aproximada (24 nov 2026): el tuit de NIKKE "Until 3 Dec, 04:59" empieza "≈" a la hora del tuit; las notas de nikke.gg dan el
    // fin del mantenimiento. Solo cuando ya se emparejaron (mismo evento, fechas cercanas).
    if (events[i].precision === 'approx' && !r.precision) events[i] = { ...events[i], start: r.start, end: r.end, precision: undefined }
    events[i] = { ...events[i], image: communityArt ? r.image ?? events[i].image : events[i].image ?? r.image, description: events[i].description ?? r.description,
      // Destacados de la oficial, salvo que la comunidad traiga los mismos con retrato (Trickcal: el tuit dice "★3 Vivi"; lootandwaifus da su icono y rol).
      featured: events[i].featured.length && !(r.featured.some(f => f.icon) && events[i].featured.every(f => r.featured.some(x => x.name.toLowerCase() === f.name.toLowerCase())))
        ? events[i].featured : r.featured.length ? r.featured : events[i].featured,
      // Recompensas: las de la oficial, salvo que solo nombre los objetos sin cantidad (avisos de NTE: "including Annulith, Fons…") y la
      // comunidad sí traiga cifras: entonces mandan las de la comunidad (antes una lista sin cifras tapaba la buena).
      items: events[i].items.length && (events[i].items.some(x => x.amount > 0) || !r.items.some(x => x.amount > 0)) ? events[i].items : r.items,
      pulls: events[i].pulls || r.pulls, hours: events[i].hours ?? r.hours }
  }
  // Códigos: los de la fuente oficial primero; sin repetir el mismo código (p. ej. el de Discord y el de la wiki).
  const codes = [...o.value.codes, ...c.value.codes].filter((x, i, all) => all.findIndex(y => y.code.toUpperCase() === x.code.toUpperCase()) === i)
  return { events: [...events, ...extra], patches: [...o.value.patches, ...c.value.patches], codes, ...(o.value.pcOnly || c.value.pcOnly ? { pcOnly: true } : {}) }
}

/**
 * Endfield (9 dic 2026): la wiki (endfield.wiki.gg) + las notas de versión oficiales de Gryphline (gryphline.ts) como respaldo.
 * La wiki manda: de lo oficial solo entra lo que ella no tenga. Para no duplicar, un elemento oficial es el mismo que uno de la wiki si los dos
 * son banner (o los dos no), sus periodos se solapan (o empiezan a menos de 1 día) y: en banners, comparten destacado; en lo demás, el nombre
 * coincide o uno contiene al otro, o es casi igual ("Workers' Guards: Roll Call" del aviso y "Workers' Guard: Roll Call" de la wiki). No se exige
 * el mismo fin: "Monumental Revelation: Tyranny" acaba el 9 dic en la wiki (fin de la fase) y el 23 dic en el aviso (fin del evento).
 * Si la wiki no responde, quedan los oficiales; el recolector arrastra lo vigente de la copia anterior que no tenga gemelo (`carryOver`).
 */
export function withEndfieldNews(wiki: GameSync | null, news: GameEvent[]): GameSync {
  if (!wiki) return { events: news, patches: [], codes: [] }
  const events = wiki.events.map(e => ({ ...e }))
  const overlap = (a: GameEvent, b: GameEvent) => (Date.parse(a.start) < Date.parse(b.end) && Date.parse(b.start) < Date.parse(a.end))
    || Math.abs(Date.parse(a.start) - Date.parse(b.start)) <= DAY
  for (const n of news) {
    const twin = events.find(e => (e.kind === 'banner') === (n.kind === 'banner') && overlap(e, n) && (n.kind === 'banner'
      ? n.featured.some(f => e.featured.some(g => key(g.name) === key(f.name))) || key(e.title) === key(n.title)
      : key(e.title) === key(n.title) || key(e.title).includes(key(n.title)) || key(n.title).includes(key(e.title)) || similar(e.title, n.title)))
    if (twin) { twin.description ??= n.description; continue }
    events.push(n)
  }
  return { ...wiki, events }
}

/**
 * HoYoverse: eventos que llegan sin recompensas (los de ennead que la lista de la wiki no trae; en HSR la "Event List" de la wiki está vacía para los
 * eventos en curso, nov 2026) → se busca la página del evento por su título y se lee su {{Event Rewards}} ("Magic Invitation": Tracks of Destiny…).
 * Una sola consulta (máx. 50 páginas) por ciclo; los que no tienen página o plantilla (p. ej. "Planar Fissure", de bonificación) se quedan igual.
 */
async function withWikiEventRewards(s: GameSync, host: string, game: PullGame): Promise<GameSync> {
  // Eventos vigentes sin recompensas o sin descripción. "To Temper Thyself and Journey Far Cycle 6" tiene su página sin el número de ciclo.
  const need = s.events.filter(e => e.kind === 'event' && (!e.items.length || !e.description) && +new Date(e.end) > Date.now())
  if (!need.length) return s
  const base = (t: string) => t.replace(/\s+(?:Cycle|Phase|Part)\s+\d+$/i, '').replace(/\s*\((?:Rerun|Web)\)$/i, '').trim()
  const found = await eventPages(host, need.flatMap(e => [e.title, base(e.title)]))
    .catch(() => new Map<string, { items: { name: string; amount: number }[]; description?: string }>())
  if (!found.size) return s
  return { ...s, events: s.events.map(e => {
    const pg = need.includes(e) ? found.get(e.title) ?? found.get(base(e.title)) : undefined
    if (!pg) return e
    const items = e.items.length ? e.items : pg.items
    return { ...e, items, pulls: e.pulls || (items.length ? pullsIn(game, items.map(i => `${i.name} x${i.amount}`)).pulls : 0), description: e.description ?? pg.description }
  }) }
}

/** "Virtual Tactical Simulation: Rossweisse" usa el arte del banner de ese combatiente en vez de la imagen genérica del aviso. */
function withBannerArt(s: GameSync): GameSync {
  const art = (name: string) => s.events.find(b => b.kind === 'banner' && b.image && b.featured.some(f => f.name.toLowerCase() === name.toLowerCase()))?.image
  return { ...s, events: s.events.map(e => {
    const who = e.kind === 'event' ? /^Virtual Tactical Simulation:\s*(.+)$/.exec(e.title)?.[1] : undefined
    const image = who && art(who)
    return image ? { ...e, image } : e
  }) }
}

/** Página de la wiki con la tabla "Total Rewards" de cada desafío rotatorio (ver challenges.ts), por juego. */
const CHALLENGE_PAGES: Partial<Record<string, ChallengePage[]>> = {
  zenless: [
    { match: /^Shiyu Defense/i, page: 'Shiyu Defense/Critical Node' },
    { match: /^Deadly Assault/i, page: 'Deadly Assault' },
    // Sin "Total Rewards": la subpágina lista cada temporada con las misiones de sus 3 jefes (26 nov 2026, temporada 2: 480 Polychrome, 120.000 Denny,
    // 18 Original Chip y 27 Hi-Fi Master Copy). Se suma la última temporada.
    { match: /^Annihilation Simulacrum/i, page: 'Annihilation Simulacrum/Rewards', sumLast: /^==\s*Season\b[^=\n]*==\s*$/m },
  ],
}

/**
 * CZN: rotatorios. Virtual Tactical Simulation llega de los avisos oficiales como evento: es un modo recurrente. Los demás modos recurrentes que los avisos
 * no traen (Full-Scale Offensive, Spiral Tower of Screams) salen de la lista de Game8 (su sección "Permanent Events" los agrupa). 1 página de Game8 por ciclo.
 */
const CZN_RECURRING = /Full[- ]Scale Offensive|Virtual Tactical Simulation|Spiral Tower|Great Rift/i
async function cznRecurring(s: GameSync): Promise<GameSync> {
  const events = s.events.map(e => e.kind === 'event' && CZN_RECURRING.test(e.title) ? { ...e, kind: 'challenge' as const } : e)
  const extra = await game8Recurring(s.events[0]?.gameId ?? 'czn', 'Chaos-Zero-Nightmare/archives/559899', CZN_RECURRING, events)
    .catch(err => { console.warn('[czn] game8:', (err as Error)?.message ?? err); return [] as GameEvent[] })
  return { ...s, events: [...events, ...extra] }
}

/** Descarga eventos, banners, desafíos, parches y códigos de un juego. */
/** Hora (UTC) a la que suelen salir las versiones: tras el mantenimiento, 11:00 UTC+8 (Endfield, 12:00 UTC+8). Para fechas de la wiki sin hora. */
const LAUNCH_UTC_HOUR: Record<string, number> = { wuwa: 3, genshin: 3, starrail: 3, zenless: 3, endfield: 4 }
/** Juegos cuyos banners cruzan versiones: su fin no retrasa la versión estimada (`alignPatches`). */
const SPANNING_BANNERS = new Set(['exedra', 'ovenbreak', 'petitplanet', 'duellinks', 'crk', 'silverpalace'])

/**
 * Iconos de recompensas de los juegos sin wiki (el recolector los busca en la wiki del juego, `withItemIcons` de collector.ts): MHO, la lista de objetos
 * de GameWith; BLEACH, los iconos oficiales de su web. Se aplica después de unir Discord, así también los avisos oficiales salen con icono.
 */
const ITEM_ICONS: Partial<Record<string, () => Promise<Map<string, string>>>> = { mho: mhoIcons, bleach: async () => BLEACH_ICONS, daphne: async () => DAPHNE_ICONS, aniimo: async () => ANIIMO_ICONS, stellasora: async () => SS_ICONS, starsavior: async () => STARSAVIOR_ICONS, horizonwalker: async () => HORIZONWALKER_ICONS,
  // Pokémon Masters EX (27 nov 2026): el icono de las Gems de Serebii (pokemonmasters/items/gems.png).
  pmex: async () => new Map([['gems', 'https://www.serebii.net/pokemonmasters/items/gems.png']]),
  // Morimens (3 dic 2026): los iconos de su wiki de Fandom (morimens.ts).
  morimens: async () => MORIMENS_ICONS,
  // Petit Planet (4 dic 2026): los iconos .webp de su wiki de Fandom (petitplanet.ts).
  petitplanet: async () => PETIT_ICONS,
  // Tower of Fantasy (6 dic 2026): las monedas del gacha («Icon Currency X.png» de su wiki; los demás objetos, el buscador del recolector).
  tof: async () => TOF_ICONS,
  // Silver Palace (15 dic 2026): los iconos de la lista de códigos de Game8 (silverpalace.ts); su wiki aún no tiene iconos de objetos.
  silverpalace: async () => SP_ICONS }
async function withItemIcons(id: string, s: GameSync): Promise<GameSync> {
  const load = ITEM_ICONS[id]
  if (!load || !s.events.some(e => e.items.some(i => !i.icon))) return s
  const icons = await load().catch(() => new Map<string, string>())
  if (!icons.size) return s
  const find = (n: string) => { const k = n.toLowerCase().trim(); return icons.get(k) ?? icons.get(k.replace(/(?<!s)s$/, '')) ?? icons.get(k.replace(/^limited /, '')) }
  return { ...s, events: s.events.map(e => (e.items.some(i => !i.icon) ? { ...e, items: e.items.map(i => (i.icon ? i : { ...i, icon: find(i.name) })) } : e)) }
}

/**
 * Último paso común: el mismo evento con dos nombres porque una fuente deja el prefijo genérico y otra no ("Limited Event: Map the Uncharted…"
 * del tuit de Stella Sora y "Map the Uncharted…" de su web, 12 nov 2026). Mismo tipo, mismo nombre sin prefijo y mismo periodo (±1 h): se queda
 * uno, con la imagen, descripción y recompensas que tenga cualquiera de los dos. Si el título es idéntico se admite hasta 1 día de diferencia en
 * inicio y fin (17 dic 2026: el mismo login de Trickcal en dos tuits, dos campañas de Daphne en dos avisos); se quedan las fechas exactas antes que las "≈".
 */
const GENERIC_PREFIX = /^(?:(?:limited|time-limited|limited-time|new|special)\s+)?(?:event|recruitment|gacha)\s*[:：]\s*/i
function dedupeEvents(events: GameEvent[]): GameEvent[] {
  const out: GameEvent[] = []
  for (const e0 of events) {
    const e = GENERIC_PREFIX.test(e0.title) ? { ...e0, title: e0.title.replace(GENERIC_PREFIX, '').trim() } : e0
    const i = out.findIndex(o => {
      if (o.kind !== e.kind || key(o.title) !== key(e.title)) return false
      const slack = e.kind === 'event' && o.title.toLowerCase() === e.title.toLowerCase() ? DAY : HOUR
      return Math.abs(+new Date(o.start) - +new Date(e.start)) <= slack && Math.abs(+new Date(o.end) - +new Date(e.end)) <= slack
    })
    if (i < 0) { out.push(e); continue }
    const o = out[i].precision && !e.precision ? { ...out[i], start: e.start, end: e.end, precision: undefined } : out[i]
    out[i] = { ...o, image: o.image ?? e.image, description: o.description ?? e.description,
      items: o.items.length ? o.items : e.items, pulls: o.pulls || e.pulls, featured: o.featured.length ? o.featured : e.featured }
  }
  return out
}

/**
 * Banners estimados (personaje anunciado sin fecha: Arman en soc.ts, Lou en mongil.ts) que ya tienen banner con fecha: sobra el estimado. SoC, 18 nov 2026:
 * salían a la vez "Golden Gleam, Ironblood Code" (aviso oficial con Arman) y "Arman" (estimado). Mismo destacado y a menos de 3 semanas; el que se queda
 * hereda el retrato del estimado si no tenía.
 */
// Solo los juegos con ese banner "anunciado sin fecha". No en FGO ni Uma: sus estimados son banners futuros de JP o predicciones que pueden repetir
// personaje con uno en curso sin ser el mismo. Un juego nuevo con el patrón de Arman/Lou se añade aquí.
const ANNOUNCED_GUESS = new Set(['soc', 'mongil', 'bleach'])

/**
 * Modos recurrentes que sus fuentes publican como evento (26 nov 2026, auditoría de rotatorios): pasan a "challenge", como Hunter's Crucible de NTE.
 * - Stella Sora: "Enemy Information" es la ficha semanal del jefe (dificultades Normal…Chaotic y elementos recomendados) y "Cataclysm Survivor",
 *   el modo de defensa por oleadas que vuelve cada pocas semanas (guía de modos de roonby.com).
 * - Trickcal: "… Frontier" (Elias Frontier: la incursión que se renueva cada semana) y "Brawl Pit" (temporada de PvP; lootandwaifus, "PvP 101").
 * - MONGIL: "Anomaly: <jefe>" (jefe mutado con una Emergency Conquest Request al día; vuelve con otro jefe).
 * - Path to Nowhere: "Suspect Pursuit" (pruebas de las Sinners nuevas con Hypercube; se repite en cada versión).
 * - Onmyoji: la temporada de duelos ("… Glory Duel …", PvP de Dragonhunt).
 * Los demás juegos sin rotatorio (Epic Seven, FGO, GFL2, Infinity Nikki, BLEACH, Horizon Walker) no tienen fuente con fechas: docs/fuentes-y-proxy.md.
 */
const RECURRING_MODES: Partial<Record<string, RegExp>> = {
  stellasora: /^(Enemy Information|Cataclysm Survivor)$/i,
  trickcal: /\bFrontier$|^Brawl Pit$/i,
  mongil: /^Anomaly:/i,
  ptn: /^Suspect Pursuit$/i,
  onmyoji: /Glory Duel/i,
  // Heaven Burns Red: Score Challenge (cada ~2 semanas, numerado) y Seraph Encounter Drill, si llegan como evento por Discord.
  hbr: /^Score Challenge\b|Seraph Encounter Drill/i,
  // Silver Palace: las fases de Brainstorm (el desafío que rota cada dos semanas).
  silverpalace: /^Brainstorm\b/i,
}
const asChallenges = (gameId: string, events: GameEvent[]): GameEvent[] => {
  const re = RECURRING_MODES[gameId]
  const out = re ? events.map(e => (e.kind === 'event' && re.test(e.title) ? { ...e, kind: 'challenge' as const } : e)) : events
  return withChallengeCaps(gameId, out)
}

/**
 * Topes por ciclo de rotatorios cuya fuente no trae recompensas (26 nov 2026). Solo se ponen si el rotatorio llega sin ellas.
 * - BD2, Golden Colosseum (browndust2.miraheze.org, "The Golden Colosseum" → Ranking and rewards): 900 Aurum Coins por 40 victorias a la semana
 *   y 2000 por acabar la temporada en Champion (top 0,1 %). Moneda de su tienda: no suma tiradas.
 * - Endfield, MEGA ARENA: cada una de sus 8 fases da 150 Oroberyl la primera vez en modo Normal (endfield.wiki.gg, páginas de las fases de
 *   "HEAT RAGE! MEGA ARENA!", jul–ago 2026) = 1200. La edición de diciembre ("RISE! MEGA ARENA!", "Double Assault is back again!") aún no tiene sus
 *   fases en la wiki: se le da la cifra de la anterior, como "hasta".
 */
const CHALLENGE_CAPS: Partial<Record<string, { match: RegExp; items: RewardItem[]; upTo: string }[]>> = {
  bd2: [{ match: /^Golden Colosseum/i, items: [{ name: 'Aurum Coin', amount: 2900, icon: 'https://static.wikitide.net/browndust2wiki/thumb/0/0e/Aurum_Coin_icon.png/64px-Aurum_Coin_icon.png' }], upTo: '2900 Aurum Coins' }],
  endfield: [{ match: /MEGA ARENA/i, items: [{ name: 'Oroberyl', amount: 1200 }], upTo: '1200 Oroberyl' }],
  // CZN, Full-Scale Offensive (Game8, "Full-Scale Offensive Guide", tabla por estrellas): 120 Crystals por cada una de las estrellas 1–6 y 3 Prism
  // Lens por las 7–9 → 720 Crystals (4,5 tiradas) y 9 Prism Lens. La temporada del 11 nov dura 54 días en vez de 42 y "Rewards will be increased
  // for this Season only" (aviso del 11/11 en czn.gg), sin cifras: se da la tabla normal.
  czn: [{ match: /^Full[- ]Scale Offensive/i, items: [
    { name: 'Crystals', amount: 720, icon: 'https://img.game8.co/4316399/a181e67d666755f38af594da273c7f75.png/show' },
    { name: 'Prism Lens', amount: 9, icon: 'https://img.game8.co/4316403/9ee537db90128b13819f452493589506.png/show' }], upTo: '720 Crystals' }],
}
function withChallengeCaps(gameId: string, events: GameEvent[]): GameEvent[] {
  const caps = CHALLENGE_CAPS[gameId]
  if (!caps) return events
  return events.map(e => {
    const c = e.kind === 'challenge' && !e.items.length ? caps.find(x => x.match.test(e.title)) : undefined
    if (!c) return e
    const items = c.items.map(i => ({ ...i }))
    return { ...e, items, pulls: pullsIn(gameId, items.map(i => `${i.name} x${i.amount}`)).pulls,
      description: [e.description, `⟦d.upTo|${c.upTo}⟧`].filter(Boolean).join('\n') }
  })
}
export function dropAnnounced(events: GameEvent[]): GameEvent[] {
  const W = 21 * 86_400_000
  const key = (s: string) => s.toLowerCase().replace(/[^a-z0-9]/g, '')
  const dated = events.filter(e => e.kind === 'banner' && e.precision !== 'estimated')
  const drop = new Set<GameEvent>()
  for (const est of events) {
    if (est.kind !== 'banner' || est.precision !== 'estimated' || !est.featured.length) continue
    const names = new Set(est.featured.map(f => key(f.name)))
    const twin = dated.find(d => Math.abs(Date.parse(d.start) - Date.parse(est.start)) <= W && d.featured.some(f => names.has(key(f.name))))
    if (!twin) continue
    drop.add(est)
    twin.featured = twin.featured.map(f => (f.icon ? f : { ...f, icon: est.featured.find(x => key(x.name) === key(f.name))?.icon }))
  }
  return drop.size ? events.filter(e => !drop.has(e)) : events
}

/**
 * NIKKE: el tuit llama "Co-Op Battle" (evento) a lo que las notas llaman "Coordinated Operation" (desafío), con el mismo periodo. Como no son del mismo
 * tipo, la unión de fuentes no los junta y salía dos veces (24 nov 2026). Se queda el desafío, con la imagen del tuit si no tenía.
 */
export function dropNikkeCoop(events: GameEvent[]): GameEvent[] {
  const drop = new Set<GameEvent>()
  for (const e of events) {
    if (e.kind !== 'event' || !/^co-?op(?:erative)?\s+battle/i.test(e.title)) continue
    const twin = events.find(c => c.kind === 'challenge' && /coordinated operation/i.test(c.title) && Math.abs(Date.parse(c.end) - Date.parse(e.end)) <= DAY)
    if (!twin) continue
    twin.image ??= e.image
    drop.add(e)
  }
  return drop.size ? events.filter(e => !drop.has(e)) : events
}

/**
 * Infinity Nikki: un banner (Resonance) trae 1–2 trajes. Las notas de Steam lo nombran por la Resonance ("Eclipsing Prayers", con sus trajes como
 * destacados) y el resumen de la versión de Discord, por traje ("5-star [Behind Prayers]", "4-star [Silent Ode]"), uno por banner: salían 9 banners
 * donde había 5 (25 nov 2026). El de traje se une al de la Resonance que lo destaca con el mismo fin (±1 día): le pasa su retrato y, si es exacto y la
 * Resonance era "≈", sus horas.
 */
export function mergeOutfitBanners(events: GameEvent[]): GameEvent[] {
  const key = (s: string) => s.toLowerCase().replace(/[^a-z0-9]/g, '')
  const drop = new Set<GameEvent>()
  const out = events.map(e => ({ ...e }))
  for (const b of out) {
    if (b.kind !== 'banner' || b.featured.length !== 1 || key(b.featured[0].name) !== key(b.title)) continue
    const host = out.find(r => r !== b && !drop.has(r) && r.kind === 'banner' && key(r.title) !== key(b.title)
      && r.featured.some(f => key(f.name) === key(b.title)) && Math.abs(Date.parse(r.end) - Date.parse(b.end)) <= DAY)
    if (!host) continue
    drop.add(b)
    host.featured = host.featured.map(f => (key(f.name) === key(b.title) ? { ...f, icon: f.icon ?? b.featured[0].icon, rarity: f.rarity ?? b.featured[0].rarity } : f))
    host.image ??= b.image
    if (host.precision === 'approx' && !b.precision) Object.assign(host, { start: b.start, end: b.end, precision: undefined })
  }
  return drop.size ? out.filter(e => !drop.has(e)) : out
}

/**
 * Los elementos "≈" que empiezan el día de un mantenimiento cuyo fin real se conoce (a 12 h como mucho de esa hora) pasan a empezar a esa hora,
 * exacta. `tz`: zona del servidor en horas (el día del mantenimiento se cuenta en ella).
 */
/** Zona (horas) del servidor de los juegos cuyo canal de Discord publica el fin de los mantenimientos (ver `syncSource`). */
const MAINT_TZ: Partial<Record<string, number>> = { honkai3: -5, trickcal: 9, nikke: 9, bluearchive: 9, stellasora: -7 }

export function withMaintenanceEnds(events: GameEvent[], ends: Map<string, number>, tz: number, keepApprox = false): GameEvent[] {
  if (!ends.size) return events
  return events.map(e => {
    if (e.precision !== 'approx') return e
    const t = Date.parse(e.start)
    const end = ends.get(new Date(t + tz * HOUR).toISOString().slice(0, 10))
    // `keepApprox`: fin previsto del aviso (no el real): mejor hora, pero sigue "≈".
    return end !== undefined && Math.abs(end - t) <= 12 * HOUR && end < Date.parse(e.end) ? { ...e, start: new Date(end).toISOString(), precision: keepApprox ? 'approx' : undefined } : e
  })
}

/** Eventos de la lista de cierre que no estén ya (mismo nombre, o uno contenido en el otro: "Tales of Itzaland" / "Tales of Itzaland III"). */
function withEndingEvents(events: GameEvent[], ending: GameEvent[]): GameEvent[] {
  const key = (s: string) => s.toLowerCase().replace(/[^a-z0-9]/g, '')
  const have = events.map(e => key(e.title))
  return [...events, ...ending.filter(x => { const k = key(x.title); return k.length >= 4 && !have.some(h => h === k || h.includes(k) || k.includes(h)) })]
}

/** Banners de `extra` que no estén ya en `events` (mismo inicio ±2 días y algún destacado o el título en común). */
function unseenBanners(events: GameEvent[], extra: GameEvent[]): GameEvent[] {
  const key = (n: string) => n.toLowerCase().replace(/[^a-z0-9]/g, '')
  const have = events.filter(e => e.kind === 'banner')
  return extra.filter(x => !have.some(e => Math.abs(Date.parse(e.start) - Date.parse(x.start)) <= 2 * 86_400_000
    && (key(e.title) === key(x.title) || e.featured.some(f => x.featured.some(g => key(g.name) === key(f.name))) || (e.description ?? '').includes(x.title))))
}

/**
 * Descripción de los rotatorios fijos que llegan sin ella (21 nov 2026: Abyss y Teatro de Genshin, los de HSR, Asalto Mortal de ZZZ y los de WuWa).
 * HSR: ennead numera cada ciclo por modo (1xxx Memoria del Caos, 2xxx Ficción Pura, 3xxx Sombra Apocalíptica); los de id < 1000 no se describen
 * (no consta de qué modo son).
 */
function modeDescriptions(events: GameEvent[]): GameEvent[] {
  const by = (e: GameEvent): string | undefined => {
    if (/Spiral Abyss|Abyssal Moon Spire/i.test(e.title)) return 'd.modeAbyss'
    if (/Imaginarium Theater/i.test(e.title)) return 'd.modeTheater'
    if (/^Deadly Assault/i.test(e.title)) return 'd.modeDa'
    if (/^Tower of Adversity/i.test(e.title)) return 'd.modeToa'
    if (/^Whimpering Wastes/i.test(e.title)) return 'd.modeWastes'
    if (/^Endstate Matrix/i.test(e.title)) return 'd.modeMatrix'
    const hsr = /^hsr:challenge:(\d+):/.exec(e.id)?.[1]
    if (hsr && +hsr >= 1000) return ['d.modeMoc', 'd.modePf', 'd.modeAs'][Math.floor(+hsr / 1000) - 1]
    return undefined
  }
  return events.map(e => {
    if (e.kind !== 'challenge' || e.description) return e
    const k = by(e)
    return k ? { ...e, description: `⟦${k}⟧` } : e
  })
}

/**
 * Descripción breve por tipo para lo que la fuente trae sin texto (1 dic 2026: DB Legends, Master Duel, PMEX, Onmyoji, SLA, BanG Dream y PJSK
 * llegaban casi sin ninguna). Solo rellena lo vacío y solo con frases que valen para cualquier juego; si el título no dice qué es, se queda sin.
 */
export function typeDescriptions(gameId: string, events: GameEvent[]): GameEvent[] {
  const by = (e: GameEvent): string | undefined => {
    const t = e.title
    if (e.kind === 'banner') {
      if (gameId === 'masterduel' && /^Secret Pack\b/i.test(t)) return 'd.tMdSecret'
      if (gameId === 'masterduel' && /^Selection Pack\b/i.test(t)) return 'd.tMdSelection'
      if (/\bfree\b/i.test(t) && /gacha|summon|scout|draw|play|pull|wish/i.test(t)) return 'd.tFree'
      if (/guaranteed/i.test(t)) return 'd.tGuaranteed'
      return e.featured.length ? 'd.charBanner' : undefined
    }
    if (/\b(log-?in|check-in)\b/i.test(t)) return 'd.tLogin'
    if (/birthday/i.test(t)) return 'd.tBirthday'
    if (/\braid\b/i.test(t)) return 'd.tRaid'
    if (/story event/i.test(t)) return 'd.tStory'
    if (/\b(returning|comeback)\b/i.test(t)) return 'd.tReturn'
    if (/double|\b2x\b|\bx2\b|boost up/i.test(t)) return 'd.tBoost'
    if (/\b(skin|outfit|costume|makeover)\b/i.test(t)) return 'd.tCosmetic'
    if (/crossover|collab/i.test(t)) return 'd.tCollab'
    if (/\b(sale|special pack|bundle|value pack|shop|gift)\b/i.test(t)) return 'd.tShop'
    if (/\b(tournament|tryout duel|pvp|arena|royal battle)\b/i.test(t)) return 'd.tPvp'
    return undefined
  }
  return events.map(e => {
    if (e.description) return e
    const k = by(e)
    return k ? { ...e, description: `⟦${k}⟧` } : e
  })
}

export async function syncSource(game: Game): Promise<GameSync> {
  // Cualquier juego con canal en DISCORD_CHANNELS (solo en el servidor): sus anuncios oficiales mandan y sus fuentes de siempre completan. docs/discord-bot.md
  // Avisos oficiales publicados en Steam (steam.ts): mandan sobre las fuentes de siempre, como los de Discord.
  const raw = () => (STEAM_APPS[game.id] ? officialFirst(syncSteamNews(game.id), syncSourceRaw(game)) : syncSourceRaw(game))
  // Azur Lane: al revés. Los avisos de mantenimiento de su web dan cada bloque con su periodo y su tipo; los tuits, frases sueltas que por nombre se
  // tragaban los de la web ("Limited collab gear skins" se quedaba con "Skins"). La web manda y Discord añade lo que ella no tiene (adelantos, avisos sueltos).
  // NIKKE (24 nov 2026), igual: las notas de parche (nikke.gg copia el aviso oficial) dan el nombre limpio y la hora exacta del fin del mantenimiento;
  // los tuits, rótulos genéricos ("Pick Up Recruitment") y horas "≈". Discord sigue aportando lo de entre parches (raids del mes, trajes, avisos previos).
  // Infinity Nikki (25 nov 2026), también: las notas de Steam nombran el banner por su Resonance con sus trajes; el resumen de Discord, por traje.
  const webFirst = game.id === 'azurlane' || game.id === 'nikke' || game.id === 'infinitynikki' || game.id === 'persona5x'
  const s0 = !discordChannel(game.id) ? await raw()
    : webFirst ? await officialFirst(raw(), syncDiscord(game.id))
    : await officialFirst(syncDiscord(game.id), raw())
  if (ANNOUNCED_GUESS.has(game.id)) s0.events = dropAnnounced(s0.events)
  s0.events = asChallenges(game.id, s0.events)
  if (game.id === 'nikke') s0.events = dropNikkeCoop(s0.events)
  // Honkai 3rd: lo que empieza "tras la actualización" (05:00 UTC-5, la hora prevista, "≈") toma la hora real del tuit de fin de mantenimiento si
  // llega por Discord (canal honkai3; 25 nov 2026 aún sin ninguno: la 9.2 sale hacia el 24 dic). Mismo criterio que Azur Lane.
  // 30 nov 2026: lo mismo en todos los juegos cuyo canal publica el fin del mantenimiento ("【Maintenance Ends】" de NIKKE, "today's maintenance has
  // ended!" de Blue Archive, Stella Sora, "Update Complete Notice" de Trickcal) y, si no llegó, el fin previsto del aviso (sigue "≈").
  // Zona del servidor para contar el día del mantenimiento. Azur Lane lo hace en azurlane.ts.
  const tz = MAINT_TZ[game.id]
  if (tz !== undefined && discordChannel(game.id)) {
    const msgs = await discordMessages(game.id).catch(() => [])
    s0.events = withMaintenanceEnds(withMaintenanceEnds(s0.events, maintenanceEnds(msgs, tz), tz), scheduledMaintenanceEnds(msgs, tz), tz, true)
  }
  if (game.id === 'infinitynikki') {
    s0.events = mergeOutfitBanners(s0.events)
    // Los mensajes ya están en la caché del proxy (los acaba de leer syncDiscord): no es otra petición a Discord.
    if (discordChannel(game.id)) s0.events = withEndingEvents(s0.events, endingEvents(game.id, await discordMessages(game.id).catch(() => [])))
  }
  // Trickcal: imágenes de sus tuits oficiales (sus avisos web no traen ninguna).
  if (game.id === 'trickcal' && discordChannel(game.id)) s0.events = tweetImages(s0.events, await discordMessages(game.id).catch(() => []))
  const s1 = await withItemIcons(game.id, game.id === 'azurlane' ? azurPolish(s0) : game.id === 'stellasora' ? ssPolish(s0) : game.id === 'hbr' ? hbrPolish(s0) : s0)
  // Descripciones sin HTML y breves (resúmenes al estilo de Endfield; summary.ts).
  const s = { ...s1, events: typeDescriptions(game.id, modeDescriptions(dedupeEvents(s1.events.map(e => (e.description ? { ...e, description: shortDescription(e.description) } : e))))) }
  const aligned = s.patches.length ? { ...s, patches: alignPatches(s.patches, s.events, LAUNCH_UTC_HOUR[game.api ?? ''], game.patchCycleDays, SPANNING_BANNERS.has(game.api ?? '')) } : s
  // Códigos de canje: HoYoverse ya los trae (ennead); HI3 también sale de ennead y WuWa, R:1999 y NTE de la página de códigos de su wiki.
  // HI3 (26 nov 2026): el de cumpleaños que llega por Discord tapaba los 6 de ennead (FLAVOR1–4, QPAS261QC8, SPECIALTREATS): se juntan.
  if (game.api === 'honkai3') {
    const hoyo = await syncHoyoCodes('honkai').catch(() => [] as PromoCode[])
    return { ...aligned, codes: [...aligned.codes, ...hoyo].filter((x, i, all) => all.findIndex(y => y.code.toUpperCase() === x.code.toUpperCase()) === i) }
  }
  if (aligned.codes.length || !game.api) return aligned
  const codes = hasWikiCodes(game.api) ? await syncWikiCodes(game.api).catch(() => [])
    : []
  return codes.length ? { ...aligned, codes } : aligned
}

async function syncSourceRaw(game: Game): Promise<GameSync> {
  const id = game.id
  switch (game.api) {
    // Arknights: la wiki (hora exacta, nombres) + los avisos oficiales de arknights.global (recompensas con cifra, logins, imágenes; yostarak.ts).
    // + la calculadora de imivi (imivi.ts): recompensas de los eventos que llegan sin ellas y los próximos de Global, estimados desde CN.
    case 'arknights': return withGachafocus(id, 'arknights', syncArknights(id).then(async w => withArknightsNews(w, await syncArknightsNews(id).then(s => s.events)
      .catch(err => { console.warn('[arknights] avisos oficiales:', (err as Error)?.message); return [] as GameEvent[] }))))
      .then(s => withImivi(s, id))
    // Endfield: la wiki + las notas de versión oficiales (gryphline.ts), que la sustituyen si su API no responde (9 dic 2026: 502 de wiki.gg).
    case 'endfield': {
      const [w, n] = await Promise.allSettled([syncEndfield(id), syncEndfieldNews(id, game.patchCycleDays)])
      if (w.status === 'rejected' && n.status === 'rejected') throw w.reason
      if (w.status === 'rejected') console.warn(`[endfield] wiki: ${(w.reason as Error)?.message ?? w.reason}; se usan las notas de versión oficiales`)
      if (n.status === 'rejected') console.warn(`[endfield] avisos oficiales: ${(n.reason as Error)?.message ?? n.reason}`)
      const merged = withEndfieldNews(w.status === 'fulfilled' ? w.value : null, n.status === 'fulfilled' ? n.value : [])
      const s = await withGachafocus(id, 'endfield', Promise.resolve(merged))
      return { ...s, patches: finalize(s.patches, game.patchCycleDays) }
    }
    case 'uma': return withGachafocus(id, 'uma', syncUma(id))
    // Banners desde Prydwen (hora exacta, fuente propia); los eventos, de gachafocus si responde.
    // Sin gachafocus (apagado): los eventos salen de los avisos oficiales de STOVE (czn.ts).
    case 'czn': return GF_ON ? withGachafocus(id, game.api, syncPrydwen(id, game.api), true) : both(syncPrydwen(id, game.api), syncCznEvents(id)).then(withBannerArt).then(cznRecurring)
    // WuWa y NTE: banners de Prydwen + eventos de Game8 (solo el día; "≈"); gachafocus los corrige si responde.
    // NTE: banners de Prydwen + avisos oficiales (vía neverness.gg, horas exactas) completados con Game8 (imágenes y eventos aún sin aviso, "≈").
    case 'nte': return withGachafocus(id, game.api, both(syncPrydwen(id, game.api), officialFirst(syncNevernessGg(id), syncGame8(id, game.api))))
      // Hunter's Crucible es el endgame recurrente de NTE (wiki: "recurrent event … end-game combat content"): rotatorio, no evento.
      .then(s => ({ ...s, events: s.events.map(e => e.kind === 'event' && /Hunter's Crucible/i.test(e.title) ? { ...e, kind: 'challenge' as const, description: '⟦d.nteCrucible⟧' } : e) }))
    // Avisos oficiales de Bluepoch (eventos y banners con hora exacta e imagen) + la wiki para lo que no traen.
    case 'reverse1999': return withGachafocus(id, 'reverse1999', officialFirst(syncBluepoch(id), syncReverse1999(id))).then(s => ({ ...s, events: [...s.events, ...r99Limbo(id)] }))
    // Stella Sora: avisos oficiales de stellasora.global (todos los eventos de la versión, hora exacta) + banners exactos de su wiki (con imagen).
    // Gachafocus solo si se reactiva.
    // Códigos: la lista de activos de PocketGamer (los avisos oficiales no los publican; 14 nov 2026).
    case 'stellasora': return withGachafocus(id, 'stellasora', officialFirst(syncStellaSoraNews(id), syncStellaSora(id)), true)
      .then(async s => (s.codes.length ? s : { ...s, codes: await syncPocketGamerCodes('stella-sora').catch(() => []) }))
    // Epic Seven: banners de bannerhistory.app + eventos de los avisos oficiales de STOVE. Gachafocus solo si se reactiva (GACHAFOCUS_ENABLED=1).
    case 'epic7': return GF_ON ? syncGachafocus(id, game.api) : syncEpic7(id)
    // Notas de parche oficiales (vía nikke.gg) con hora exacta + Prydwen/wiki para banners y lo que no traen.
    case 'nikke': return withGachafocus(id, 'nikke', officialFirst(syncNikkeGg(id), syncNikke(id)))
    // BrownDust2: avisos oficiales (eventos, pickups, temporadas del Colosseum/Tower) de webapi.browndust2.com.
    case 'bd2': return syncBd2(id)
    // AFK Journey: eventos (con recompensas), rotatorios y banners de su wiki; sin códigos (no hay fuente fiable).
    case 'afkjourney': return syncAfkJourney(id)
    // Infinity Nikki: wiki (eventos, banners, códigos); con canal de Discord (#game-news y #redeem-codes oficiales), sus anuncios mandan.
    case 'infinitynikki': return syncInfinityNikki(id)
    // Duet Night Abyss: Game8 (eventos, banners Myriad, códigos) + Immersive Theatre (ciclo de 28 días); con canal de Discord ("dna"), sus anuncios mandan.
    case 'dna': return syncDna(id).then(s => ({ ...s, patches: finalize(s.patches, game.patchCycleDays) }))
    // Trickcal: Chibi Go: "Event Notice" de su web oficial (biligames, hora exacta; mandan) + banners y códigos de lootandwaifus.
    // Discord (tuits oficiales, canal "trickcal") añade lo que la web no publique.
    case 'trickcal': return officialFirst(syncTrickcalNews(id), syncTrickcal(id))
    // Girls' Frontline 2: IOP Wiki (eventos del servidor global con hora exacta y recompensas de su tienda, banners con sus muñecas). Códigos por Discord.
    // + avisos oficiales de su web (sunborngame), con imagen y hora exacta: mandan.
    case 'gfl2': return officialFirst(syncGfl2Official(id), syncGfl2(id))
    // Monster Hunter Outlanders: GameWith (eventos con recompensas, banners, temporada, Monster Challenge, códigos) + códigos de Game8.
    // + los "Update Notice" oficiales de su web (Level Infinite), con los eventos que vienen en hora exacta: mandan.
    case 'mho': return officialFirst(syncMhoNews(id), syncMho(id))
    // BLEACH: Soul Resonance: códigos de game.guide (menos los caducados según PocketGamer) y banners fechados a mano (SEEDS); el resto, Discord.
    case 'bleach': return syncBleach()
    // Onmyoji: "Events/Global" de su wiki de Fandom (eventos y convocatorias con imagen; solo días, "≈"). Sin recompensas ni códigos (sin fuente).
    case 'onmyoji': return syncOnmyoji(id)
    // Path to Nowhere: portada de su wiki.gg (eventos y arrestos con hora exacta, Sinners nuevos con retrato) + códigos de PocketGamer.
    case 'ptn': return syncPtn(id)
    // Sword of Convallaria: GameWith (banners con retrato, eventos; solo fin) + avisos oficiales de XD (hora exacta) + códigos de PocketGamer.
    case 'soc': return syncSoc(id)
    // MONGIL: STAR DIVE: eventos (con recompensas) de los avisos oficiales del foro de Netmarble + banners de Prydwen + códigos de PocketGamer (mongil.ts).
    case 'mongil': return syncMongil(id)
    // Suikoden STAR LEAP: Kaiden.gg (banners con retrato, Event RPG con recompensas, regalos de la caja, Transient Chamber y lo próximo, estimado).
    case 'suikoden': return syncSuikoden(id)
    // Wizardry Variants Daphne: feed RSS oficial de wizardry.info (banners, eventos y campañas en JST exacto, con recompensas) + retratos de su
    // lista de aventureros + códigos de PocketGamer. Un solo servidor mundial.
    case 'daphne': return syncDaphne(id)
    // Aniimo: avisos oficiales de Steam (horas exactas de las tres regiones, Lightweave y temporada) + lista de eventos de Game8 (imagen y
    // recompensas con icono; lo que solo está ahí va "≈") + códigos de Game8 (PocketGamer de respaldo). Holo-Battle Interlink semanal.
    case 'aniimo': return syncAniimo(id)
    // StarSavior: notas de actualización de Steam (horas exactas en UTC; eventos, modos rotatorios y lo anunciado en las retransmisiones) + banners
    // de Prydwen (Savior y Arcana) + códigos de PocketGamer. Servidores Global y Asia con el mismo horario (UTC).
    case 'starsavior': return syncStarSavior(id)
    // Horizon Walker: notas de parche de Steam (horas exactas en KST) + tiendas de evento, retratos e iconos de gacha.gg + códigos de ucngame.
    case 'horizonwalker': return syncHorizonWalker(id)
    // Persona 5X: avisos de Steam + retratos de Prydwen (persona5x.ts); la versión siguiente, estimada cada 14 días.
    case 'persona5x': return syncPersona5x(id).then(s => ({ ...s, patches: finalize(s.patches, game.patchCycleDays) }))
    // MAke Drama: MAD: eventos, recompensas y banners de MAD Viewer (datos del juego, KST) + códigos de lootandwaifus.
    case 'makedrama': return syncMakeDrama(id)
    // Fire Emblem Heroes: tablas Cargo de su wiki en una sola petición (feh.ts; la API corta tras 2–3 consultas seguidas).
    case 'feh': return syncFeh(id)
    // 27 nov 2026: Solo Leveling (foro de Netmarble), Pokémon Masters EX (avisos oficiales + Serebii), Master Duel (masterduelmeta), Dragon Ball Legends
    // (dblegends.net) y TCG Pocket (pokemon-zone + Game8). Cada uno en su archivo.
    case 'sla': return syncSla(id)
    case 'pmex': return syncPmex(id)
    case 'masterduel': return syncMasterDuel(id)
    case 'dblegends': return syncDbLegends(id)
    case 'ptcgp': return syncPocket(id)
    // Granblue Fantasy (30 nov 2026): portada y páginas de evento de gbf.wiki, horas exactas en Unix (granblue.ts).
    case 'granblue': return syncGranblue(id)
    // Love and Deepspace (30 nov 2026): portada y páginas de loveanddeepspace.wiki.gg, horas por servidor (lads.ts).
    case 'lads': return syncLads(id)
    // Azur Promilia (30 nov 2026): calendario de la wiki japonesa (horas exactas en JST) + banners, retratos y códigos de Game8 Japón.
    case 'azurpromilia': return syncAzurPromilia(id)
    // Etheria: Restart (30 nov 2026): notas de parche de Steam (horas exactas por servidor) + retratos de Prydwen + códigos de PocketGamer.
    case 'etheria': return syncEtheria(id)
    // The Seven Deadly Sins: Origin (1 dic 2026): avisos oficiales de 7origin.netmarble.com (banners, eventos con imagen y recompensas, ranking, códigos).
    case 'sevendso': return sync7dso(id)
    // HATSUNE MIKU: COLORFUL STAGE! (1 dic 2026): base de datos maestra del cliente EN (horas exactas) + imágenes del espejo asset3.pjsekai.moe.
    case 'pjsk': return syncPjsk(id)
    // BanG Dream! Girls Band Party! (1 dic 2026): Bestdori, servidor EN (eventos, gachas y cartas con hora exacta e imágenes).
    case 'bandori': return syncBandori(id)
    // Seven Knights Re:BIRTH (1 dic 2026): foro oficial de Netmarble (eventos y banners con imagen, hora real de los mantenimientos) + retratos de GameWith.
    case 'sk7rebirth': return syncSk7(id)
    // Morimens (3 dic 2026): Kaiden.gg (eventos y banners, 09:00 UTC+8) + avisos de Steam (versión y recompensas) + códigos de morimens.rest.
    case 'morimens': return syncMorimens(id)
    // Magia Exedra (3 dic 2026): exedra.wiki (Fate Weaves y eventos con hora exacta UTC+9, recompensas, retratos) + versiones de Steam.
    case 'exedra': return syncExedra(id)
    // CookieRun: OvenBreak (3 dic 2026): notas de parche de cookierun.wiki (GMT+9) + cupones de PocketGamer.
    case 'ovenbreak': return syncOvenBreak(id)
    // Cookie Run: Kingdom (10 dic 2026): cookierun.wiki (lista de actualizaciones, banners globales con fin exacto en UTC, eventos con recompensas)
    // + códigos de PocketGamer (crk.ts).
    case 'crk': return syncCrk(id)
    // Petit Planet (4 dic 2026): avisos oficiales de HoYoLAB (gids=10: banners de Starsea Call y eventos con su periodo, en hora del servidor de Asia
    // o UTC+8 fija) + lo anunciado por guías, estimado. Códigos de Game8 (codes.ts).
    case 'petitplanet': return syncPetitPlanet(id)
    // Yu-Gi-Oh! Duel Links (6 dic 2026): API de duellinksmeta.com (cajas con hora exacta; eventos y torneos del juego con su fin exacto).
    case 'duellinks': return syncDuelLinks(id)
    // Tower of Fantasy (6 dic 2026): wiki de Fandom (eventos y banners de arma con hora) + versiones de Steam. Códigos de la wiki (codes.ts).
    case 'tof': return syncTof(id)
    // Heaven Burns Red (10 dic 2026): micrositios de campaña de la web oficial (periodos UTC-7, destacados, recompensas) + avisos de X a mano (hbr.ts).
    case 'hbr': return syncHbr(id)
    // Silver Palace (15 dic 2026): API de noticias de la web oficial (eventos y banners con periodo en hora del servidor, destacados, recompensas)
    // + lo anunciado en el calendario de versión, a mano hasta que sale su aviso (silverpalace.ts). Códigos de game.guide/Game8 (codes.ts).
    case 'silverpalace': return syncSilverPalace(id, game.patchCycleDays)
    // RE Survival Unit y Sword Master Story: sin web de avisos; parche de la App Store y códigos (mobilegames.ts). Eventos por Discord/Steam.
    case 'resu': return syncResu(id)
    case 'swordmaster': return syncSwordMaster(id)
    case 'fgo': return syncFgo(id)
    // Blue Archive: la wiki (eventos, raids, banners) manda; el foro oficial de Nexon (solo desde el PC, nexonba.ts) añade campañas x2/x3, logins y eventos web.
    case 'bluearchive': return officialFirst(withGachafocus(id, 'bluearchive', syncBlueArchive(id)), syncBaForum(id))
    case 'limbus': return syncLimbus(id)
    case 'wuwa': {
      // Banners de Prydwen + eventos de las notas de parche oficiales de Kuro (horas exactas), con las imágenes y los eventos extra de Reverie.
      // Desafíos rotatorios: Tower of Adversity y Whimpering Wastes (ciclo fijo) y Endstate Matrix (una fase por versión), con recompensas de la wiki.
      const rewards = wuwaChallengeRewards().catch((): WuwaRewards => ({}))
      // + Game8: recompensas de las guías de los eventos que Kuro no detalla, y los que solo están ahí (Ascendant Aces, 21 nov 2026).
      const events = officialFirst(syncKuro(id), syncReverie(id, 'wuwa'), true).then(s => withGame8Extras(s, id, 'wuwa', 'wuwa'))
      const [s, history, r] = await Promise.all([withGachafocus(id, 'wuwa', both(syncPrydwen(id, 'wuwa'), events)), fetchHistory('wuwa').catch(() => []), rewards])
      const patches = buildPatches(id, [], history, game.patchCycleDays)
      return { ...s, events: [...s.events, ...wuwaChallenges(id, Date.now(), r), ...wuwaMatrix(id, patches, r.matrix)], patches }
    }
    case 'genshin':
    case 'starrail':
    case 'zenless': {
      // La wiki de Fandom (Event List) manda en las horas: inicio tras la actualización (11:00 UTC+8) y cierre real del servidor (03:59 UTC+8), mientras que
      // ennead da 07:00 UTC+8 (en pleno mantenimiento) y cierres redondos. ennead aporta las recompensas y tiradas, sus banners y desafíos, y lo que la wiki no tenga.
      const [s0, history] = await Promise.all([officialFirst(syncHoyoWiki(id, game.wiki.host, game.api), syncGame(id, game.api)), fetchHistory(game.api).catch(() => [])])
      // ennead no trae recompensas para los desafíos de ZZZ: el total por ciclo sale de la wiki.
      const s1 = CHALLENGE_PAGES[game.api] ? await withChallengeRewards(s0, game.wiki.host, game.api, CHALLENGE_PAGES[game.api]!) : s0
      const s2 = await withWikiEventRewards(s1, game.wiki.host, game.api)
      // Genshin: banners ya anunciados en su wiki que ennead aún no trae (la fase 2 sale días antes en la wiki).
      const s = game.api === 'genshin' ? { ...s2, events: [...s2.events, ...unseenBanners(s2.events, await syncWishList(id, game.wiki.host).catch(() => []))] } : s2
      return { ...s, patches: buildPatches(id, s.patches, history, game.patchCycleDays) }
    }
    // Punishing: Gray Raven: notas de versión oficiales de Kuro (mismo CDN que WuWa) + Phantom Pain Cage y War Zone semanales con sus topes (cycles.ts, Gray Ravens wiki).
    case 'pgr': return syncPgr(id).then(s => ({ ...s, events: [...s.events, ...pgrPainCage(id), ...pgrWarZone(id)] }))
    // Honkai Impact 3rd: eventos y gachapones de trajes de su wiki (Fandom) + gachapones de la versión del aviso oficial de HoYoLAB (honkai3.ts).
    // Con canal de Discord (tuits y #glb-current-supplies), sus anuncios mandan.
    case 'honkai3': return both(syncHonkai3(id), syncHi3Official(id)).then(s => ({ ...s, events: [...s.events, ...hi3MemorialArena(id)] }))
    // Azur Lane: avisos de mantenimiento de su web oficial (azurlane.ts: eventos, construcción limitada y cosméticos con fechas, retratos de la wiki)
    // + tuits oficiales por Discord (syncSource los une por encima; azurPolish los ordena).
    // + temporadas de Ejercicios (PvP), ciclo fijo de 14 días (cycles.ts).
    case 'azurlane': return syncAzurLane(id).then(s => ({ ...s, events: [...s.events, ...alExercise(id)] }))
    default: throw new Error(`Sin fuente para ${game.name}`)
  }
}

/** Las wikis y sitios de la comunidad se consultan menos seguido para no abusar. */
export const staleMs = (g: Game) => (g.api === 'genshin' || g.api === 'starrail' || g.api === 'zenless' ? HOUR : g.api === 'arknights' || g.api === 'endfield' || g.api === 'fgo' || g.api === 'bluearchive' ? 6 * HOUR : 3 * HOUR)
