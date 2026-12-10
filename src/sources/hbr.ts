import { viaProxy } from '../net'
import type { Featured, GameEvent, RewardItem } from '../types'
import type { GameSync } from './ennead'
import { md5 } from './md5'
import { pullsIn } from './pulls'

/**
 * Heaven Burns Red (WFS / Key; servidor global en inglés de Yostar desde el 15 nov 2024; horas en UTC-7). Fuentes revisadas el 10 dic 2026:
 *  - **Web oficial** (heavenburnsred.yo-star.com): no tiene sección de noticias (solo portada, historia, personajes y fankit). Lo que sí publica son
 *    **micrositios de campaña** (aniversarios: /2ndanniversary) enlazados desde la portada. Cada uno es una app cuyo script (en el CDN de Yostar,
 *    webusstatic.yo-star.com/heaven-burns-red/<proyecto>/prod/assets/index-*.js) trae cada apartado como dato:
 *    `{id:"tezuka",category:"promotion",image:new URL("…/news-tezuka-….png",…).href,…,alt:"…",period:"12/18/2026 0:00 ~ 12/31/2026 23:59 (UTC-7)",
 *    copy:{titleLines:[{text:"…",bold:!0},…],sections:[{paragraphs:["…"]}]},note:"…"}`. Se leen periodo, título, imagen, destacados
 *    ("SS <Resonance> … Memoria [A Promise Beyond Dawn] Nanami Nanase") y recompensas ("Earn up to 1,000 Quartz"). "post maintenance" = día del
 *    mantenimiento, hora sin publicar ("≈", desde las 00:00 UTC-7). Lo que no tiene fin ("Anachrony EX", "Orb Bosses IV": contenido permanente) no entra.
 *    Peticiones: portada + su script + el de la portada (Home-*.js, donde está el enlace a la campaña) + página y script de cada campaña; caché de
 *    12 h en el proxy (fuente `hbr`).
 *  - **X** (@hbr_official_en): los avisos de cada semana ("Score Challenge #58 Preview 📅 Event Duration: 12/11 0:00 ~ 12/24 23:59 (UTC-7)", logins,
 *    banners). X no se puede leer desde el servidor; los mismos avisos llegan por el Discord oficial (canal `hbr` de DISCORD_CHANNELS, pendiente de
 *    que el dueño lo siga: docs/discord-bot.md). Mientras tanto, los avisos de X que la campaña no trae (o que cambian sus fechas) van a mano en `SEEDS`.
 *  - **Wiki** (heavenburnsred.fandom.com): sin eventos ni banners (va por el contenido de JP), pero sí iconos: personajes "<Nombre> Icon.png"
 *    (`ICON_FILES` en collector.ts) y "Quartz.png".
 *  - Sin fuente: **códigos** (Yostar casi no publica para HBR EN; no hay lista en PocketGamer, game.guide, mobilematters ni la wiki: si llegan, por
 *    Discord), **lo próximo sin fecha** (no se anuncia hasta la semana antes) y el calendario de **Score Challenge** (unas dos semanas, sin ciclo fijo).
 */
const SITE = 'https://heavenburnsred.yo-star.com/'
const HOUR = 3_600_000
const DAY = 24 * HOUR
const TZ = -7

/** "12/18/2026 0:00" / "11/27/2026 post maintenance" (UTC-7) → instante; `approx` si no trae hora. */
function when(s: string, end: boolean): { at: number; approx: boolean } | null {
  const m = /(\d{1,2})\/(\d{1,2})\/(\d{4})(?:\s+(\d{1,2}):(\d{2}))?/.exec(s)
  if (!m) return null
  const [y, mo, d] = [+m[3], +m[1] - 1, +m[2]]
  if (m[4] !== undefined) return { at: Date.UTC(y, mo, d, +m[4] - TZ, +m[5], +m[5] === 59 ? 59 : 0), approx: false }
  // Sin hora: inicio tras el mantenimiento (se dibuja desde las 00:00 del día, "≈"); fin, el día entero.
  return { at: end ? Date.UTC(y, mo, d, 23 - TZ, 59, 59) : Date.UTC(y, mo, d, -TZ), approx: true }
}

/** "11/27/2026 post maintenance ~ 12/24/2026 23:59 (UTC-7)" → periodo; null sin fin (contenido permanente). */
export function hbrPeriod(s: string): { start: number; end: number; approx: boolean } | null {
  const [a, b] = s.split('~')
  const s0 = a ? when(a, false) : null, e0 = b ? when(b, true) : null
  if (!s0 || !e0 || e0.at <= s0.at) return null
  return { start: s0.at, end: e0.at, approx: s0.approx }
}

interface Entry { id: string; category: string; image?: string; alt: string; period: string; lines: { text: string; bold: boolean }[]; paragraphs: string[]; note?: string }

/** Cadenas JS de un trozo de código: "…", '…' y `…` (sin escapes raros: los textos de la campaña no los usan). */
const strings = (code: string) => [...code.matchAll(/"((?:[^"\\]|\\.)*)"|'((?:[^'\\]|\\.)*)'|`([^`]*)`/g)].map(m => (m[1] ?? m[2] ?? m[3] ?? '').replace(/\\(["'\\])/g, '$1').replace(/\\n/g, ' '))

/** Apartados de una campaña desde su script (ver arriba). */
export function hbrEntries(js: string): Entry[] {
  const out: Entry[] = []
  const starts = [...js.matchAll(/\{id:"([\w-]+)",category:"(\w+)"/g)]
  for (const [i, m] of starts.entries()) {
    const chunk = js.slice(m.index!, starts[i + 1]?.index ?? m.index! + 6000)
    const period = /period:"([^"]*)"/.exec(chunk)?.[1]
    const alt = /\balt:"([^"]*)"/.exec(chunk)?.[1]
    if (!period || !alt) continue
    // Imagen: la .png (la .webp es la misma en otro formato).
    const image = /image:new URL\("([^"]+)"/.exec(chunk)?.[1]
    const lines = [...(/titleLines:\[([\s\S]*?)\]/.exec(chunk)?.[1] ?? '').matchAll(/\{text:"((?:[^"\\]|\\.)*)"(,bold:!0)?\}/g)].map(x => ({ text: x[1], bold: !!x[2] }))
    const paragraphs = [...chunk.matchAll(/paragraphs:\[([\s\S]*?)\]\}/g)].flatMap(x => strings(x[1]))
    const note = /\bnote:"((?:[^"\\]|\\.)*)"/.exec(chunk)?.[1]
    out.push({ id: m[1], category: m[2], image, alt, period, lines, paragraphs, note })
  }
  return out
}

/** "SS <Resonance> Admiral Memoria [A Promise Beyond Dawn] Nanami Nanase" → destacado (nombre del personaje, estilo de etiqueta). */
function memorias(text: string): Featured[] {
  const out: Featured[] = []
  // También al revés: "obtain the Memoria S [Bound by Love] Satomi Kura" (recompensa del evento de historia).
  for (const m of text.matchAll(/\b(SS|S|A)\b[^[\]]{0,60}?Memoria\s*\[([^\]]+)\]\s+([A-Z][a-z'-]+(?:\s+[A-Z][a-z'-]+){1,2})|Memoria\s+(SS|S|A)\s*\[([^\]]+)\]\s+([A-Z][a-z'-]+(?:\s+[A-Z][a-z'-]+){1,2})/g)) {
    const [rar, tag, name] = m[1] ? [m[1], m[2], m[3]] : [m[4], m[5], m[6]]
    if (out.some(f => f.name === name)) continue
    out.push({ name, tag, rarity: rar === 'SS' ? 5 : rar === 'S' ? 4 : 3 })
  }
  return out
}

/**
 * Retrato de un personaje en la wiki ("Satomi Kura" → …/images/0/0b/Satomi_Icon.png), por la ruta fija de MediaWiki (md5 del nombre), sin consultarla.
 * Solo para las Memorias de recompensa: los destacados de los banners los busca `withFeaturedIcons` (collector.ts), que comprueba el archivo.
 */
const WIKI = 'https://static.wikia.nocookie.net/heavenburnsred/images'
const faceOf = (name: string) => { const f = `${name.split(/\s+/)[0]}_Icon.png`; const h = md5(f); return `${WIKI}/${h[0]}/${h.slice(0, 2)}/${f}/revision/latest/scale-to-width-down/160` }

/** Título: las líneas sin negrita del rótulo ("Limited-Time" + "2nd Anniversary Recruitment II"); si no sirven, el texto alternativo de la imagen. */
function titleOf(e: Entry): string {
  const story = e.lines.map(l => l.text).join(' ').match(/「([^」]+)」/)?.[1]
  if (story) return story
  const plain = e.lines.filter(l => !l.bold).map(l => l.text.trim()).join(' ').replace(/\s+/g, ' ').trim()
  return plain.length >= 8 && !/!$/.test(plain) ? plain : e.alt.replace(/\s+story event$/i, '').trim()
}

export function hbrEvents(gameId: string, entries: Entry[], now = Date.now()): GameEvent[] {
  const out: GameEvent[] = []
  for (const e of entries) {
    const p = hbrPeriod(e.period)
    if (!p || p.end < now - 3 * DAY) continue
    const text = e.paragraphs.join(' ')
    const title = titleOf(e)
    const banner = /recruitment/i.test(title) && !/free|login|ticket/i.test(title)
    const featured = banner ? memorias(text) : []
    // Recompensas: "Earn up to 1,000 Quartz and items such as …", "Complete the event to obtain the Memoria S [Bound by Love] Satomi Kura!".
    const { pulls, items } = pullsIn('hbr', e.paragraphs)
    const reward: RewardItem[] = banner ? [] : [...items, ...memorias(text).map(f => ({ name: `${f.name} [${f.tag}]`, icon: faceOf(f.name), amount: 1 }))]
    // La venta de packs de la tienda es una campaña menor.
    const minor = /on sale|set\b|bundle|pack\b/i.test(title)
    out.push({
      id: `${gameId}:${banner ? 'banner' : 'event'}:yostar:${e.id}:${new Date(p.start).toISOString().slice(0, 10)}`,
      gameId, kind: banner ? 'banner' : 'event', title, image: e.image,
      description: [text, e.note].filter(Boolean).join(' '),
      start: new Date(p.start).toISOString(), end: new Date(p.end).toISOString(),
      items: reward, featured, pulls: banner ? 0 : pulls, source: 'api', official: true,
      ...(p.approx ? { precision: 'approx' as const } : {}), ...(minor ? { minor: true } : {}),
    })
  }
  return out
}

/**
 * Avisos oficiales de X que la campaña no trae o corrige (10 dic 2026). Cada uno se apaga solo al acabar; con el canal de Discord conectado,
 * llegan también por ahí y el lector de avisos manda. `replaces`: id del apartado de la campaña al que sustituye (el banner de Saki Tezuka:
 * la web dice 12/18–12/31; el tuit del 4 dic, posterior, 12/11–1/7).
 */
const SEEDS: { title: string; kind: GameEvent['kind']; start: string; end: string; featured?: Featured[]; items?: RewardItem[]; description: string; url: string; replaces?: string }[] = [
  { title: 'Limited-Time 2nd Anniversary Recruitment II', kind: 'banner', start: '12/11/2026 0:00', end: '1/7/2027 23:59',
    featured: [{ name: 'Saki Tezuka', tag: "Hope's Dawn", rarity: 5 }], replaces: 'tezuka',
    description: "2nd Anniversary Special Memoria SS [Hope's Dawn] Saki Tezuka.", url: 'https://x.com/hbr_official_en/status/2128882027994968065' },
  { title: 'Score Challenge #58', kind: 'challenge', start: '12/11/2026 0:00', end: '12/24/2026 23:59',
    description: 'A powerful enemy will appear in the Score Challenge! Clear missions and high-difficulty levels to receive Season Tokens, S-or-above guaranteed recruitment tickets and introjection materials.',
    url: 'https://x.com/hbr_official_en' },
  { title: '2nd Anniv. Gift Login Bonus', kind: 'event', start: '12/11/2026 0:00', end: '12/17/2026 23:59',
    items: [{ name: 'One S-or-Above 10-Roll Recruitment Ticket', icon: `${WIKI}/d/d3/S-or-Above_Guaranteed_Recruitment_Ticket.png/revision/latest`, amount: 2 },
      { name: 'SS Memoria Selection Ticket', amount: 1 }],
    description: 'Log in any three days during the campaign.', url: 'https://x.com/hbr_official_en' },
  { title: 'Main Scenario: Chapter 5—Part 3 Reveal Celebration Login Bonus II', kind: 'event', start: '12/11/2026 0:00', end: '12/24/2026 23:59',
    items: [{ name: 'Quartz', amount: 1500 }, { name: 'Regular Ticket', icon: `${WIKI}/1/1c/Regular_Recruitment_Ticket.png/revision/latest`, amount: 50 }],
    description: 'Log in on 10 days during the campaign.', url: 'https://x.com/hbr_official_en' },
]

/** `art`: imagen de cada apartado de la campaña; el aviso que sustituye a uno se queda con la suya. */
export function hbrSeeds(gameId: string, art = new Map<string, string>(), now = Date.now()): GameEvent[] {
  return SEEDS.flatMap(s => {
    const p = hbrPeriod(`${s.start} ~ ${s.end}`)
    if (!p || p.end < now - 3 * DAY) return []
    const items = s.items ?? []
    const pulls = items.reduce((n, i) => n + (/^quartz$/i.test(i.name) ? i.amount / 300 : 0), 0)
    return [{
      id: `${gameId}:${s.kind}:x:${s.title.toLowerCase().replace(/[^a-z0-9]+/g, '-')}:${new Date(p.start).toISOString().slice(0, 10)}`,
      gameId, kind: s.kind, title: s.title, description: s.description, image: s.replaces ? art.get(s.replaces) : undefined, start: new Date(p.start).toISOString(), end: new Date(p.end).toISOString(),
      items, featured: s.featured ?? [], pulls, source: 'api' as const, official: true,
    }]
  })
}

/**
 * Último paso de HBR (index.ts), sobre lo unido de Discord y la web. Los tuits de banner ("2nd Anniversary Special Memoria [Hope's Dawn]Saki Tezuka,
 * arriving on December 11th, 2026!", probado con `parseNotices` el 10 dic 2026) salen con la frase por título y sin destacado: pasan a "Saki Tezuka
 * [Hope's Dawn]" con su destacado. Y el mismo banner por dos lados (tuit y campaña/aviso a mano: mismo destacado, inicio a ±1 día) se queda en uno,
 * el que tenga imagen.
 */
export function hbrPolish(s: GameSync): GameSync {
  const fixed = s.events.map(e => {
    if (e.kind !== 'banner' || e.featured.length) return e
    const m = /Memoria\s*\[([^\]]+)\]\s*([A-Z][a-z'-]+(?:\s+[A-Z][a-z'-]+){1,2})/.exec(e.title)
    return m ? { ...e, title: `${m[2]} [${m[1]}]`, featured: [{ name: m[2], tag: m[1], rarity: 5 }] } : e
  })
  const twin = (a: GameEvent, b: GameEvent) => a !== b && a.kind === 'banner' && b.kind === 'banner' && Math.abs(Date.parse(a.start) - Date.parse(b.start)) <= DAY
    && a.featured.some(f => b.featured.some(g => g.name === f.name))
  const score = (e: GameEvent) => (e.image ? 2 : 0) + (e.featured.some(f => f.tag) ? 1 : 0)
  const events = fixed.filter(e => { const o = fixed.find(x => twin(x, e)); return !o || score(e) > score(o) || (score(e) === score(o) && fixed.indexOf(e) < fixed.indexOf(o)) })
  return { ...s, events }
}

/** Ids de los apartados de campaña que un aviso de X sustituye. */
const REPLACED = new Set(SEEDS.map(s => s.replaces).filter(Boolean))

/** Micrositios de campaña enlazados desde la portada ("https://heavenburnsred.yo-star.com/2ndanniversary"; no los de pruebas "test-…"). */
async function campaigns(): Promise<string[]> {
  const home = await fetch(viaProxy(SITE)).then(r => (r.ok ? r.text() : Promise.reject(new Error(`hbr web → HTTP ${r.status}`))))
  const main = /src="\/(assets\/main-[\w-]+\.js)"/.exec(home)?.[1]
  if (!main) throw new Error('hbr web: no se encontró el script de la portada')
  const mainJs = await fetch(viaProxy(SITE + main)).then(r => (r.ok ? r.text() : ''))
  const chunk = /assets\/Home-[\w-]+\.js/.exec(mainJs)?.[0]
  const homeJs = chunk ? await fetch(viaProxy(SITE + chunk)).then(r => (r.ok ? r.text() : '')) : ''
  const found = [...`${mainJs}\n${homeJs}`.matchAll(/"https:\/\/heavenburnsred\.yo-star\.com\/([a-z0-9-]{4,40})\/?"/g)].map(m => m[1])
  return [...new Set(found)].filter(s => !/^(assets|story|character|creator-cast|fankit|webview|igrs)$/.test(s)).slice(0, 3)
}

export async function syncHbr(gameId: string): Promise<GameSync> {
  const events: GameEvent[] = []
  const art = new Map<string, string>()
  for (const slug of await campaigns()) {
    const html = await fetch(viaProxy(`${SITE}${slug}`)).then(r => (r.ok ? r.text() : '')).catch(() => '')
    const src = /src="(https:\/\/webusstatic\.yo-star\.com\/heaven-burns-red\/[\w-]+\/prod\/assets\/index-[\w-]+\.js)"/.exec(html)?.[1]
    if (!src) continue
    const js = await fetch(viaProxy(src)).then(r => (r.ok ? r.text() : '')).catch(() => '')
    const entries = hbrEntries(js)
    for (const e of entries) if (e.image) art.set(e.id, e.image)
    events.push(...hbrEvents(gameId, entries.filter(e => !REPLACED.has(e.id))))
  }
  const seeds = hbrSeeds(gameId, art)
  if (!events.length && !seeds.length) throw new Error('hbr: sin campañas ni avisos vigentes')
  return { events: [...events, ...seeds], patches: [], codes: [] }
}
