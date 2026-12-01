import { viaProxy } from '../net'
import type { Featured, GameEvent, Kind, Patch } from '../types'
import type { GameSync } from './ennead'
import { syncPocketGamerCodes } from './codes'

/**
 * Etheria: Restart (XD / Ether Dream; global desde 2025). Fuentes revisadas el 30 nov 2026:
 *  - **Notas de parche oficiales en Steam** (app 2084970, `ISteamNews`): «Patch Note | SS6.4», cada 3 semanas (miércoles 03:00 UTC-5, ~2 h de
 *    mantenimiento). Cada apartado empieza por «◆ \[Nombre] Limited-time Available» y trae su periodo con hora EXACTA:
 *    «Available Period: 2026/11/04 03:00 - 2026/12/02 02:59 (UTC-5)» (banners y lo que cambia con la versión, a la vez en todo el mundo) o
 *    «Event Period: 11/12 04:00 - 11/19 03:59 (SVT)» (hora de cada servidor: abre a las 04:00 locales, el reinicio diario).
 *    - Banners: «◆ New Animuses» con una línea por personaje («New Apex SSR Thalos (Constant)») y su periodo; reposiciones «◆ \[Ashen Dirge -
 *      Kethos & Luvia] Rerun Banner». Imagen: la de cabecera de la nota.
 *    - Temporadas y modos competitivos (Summit Arena, Union Championship, The Heuristic Pit, Hyper Colosseum, Cage Rumble) → desafíos.
 *    - Versión: el número del título (SS6.4) al acabar el mantenimiento; la siguiente, estimada al cerrar el banner en curso.
 *  - **Retratos**: lista de personajes de Prydwen (`/etheria-restart/characters`, cartas `cdn.prydwen.gg/images/etheria-restart/characters/<slug>_card.webp`).
 *  - **Códigos**: PocketGamer (pocketgamer.com/etheria-restart/codes/). Su lista "Active" arrastra códigos viejos (61 el 30 nov 2026, con los de
 *    Navidad de 2025): se corta en el primero de temporada caducado (`cut`), y aun así puede quedar alguno antiguo.
 * Servidores (servers.ts): Global (UTC-5), Asia (UTC+8) y Europa (UTC+1). Los avisos no dicen la zona de cada uno; se deduce de las aperturas de
 * servidores nuevos, a las 10:00 locales («Asia S26: 2026/11/04 21:00 (UTC-5)» = 10:00 UTC+8; «Europe S24: 2026/11/05 04:00 (UTC-5)» = 10:00 UTC+1)
 * y de que Global usa la hora de los avisos (UTC-5). Cada evento guarda la hora de las tres regiones (`servers`): lo de "(UTC-5)" es el mismo
 * instante en todas; lo de "(SVT)", las 04:00 de cada una.
 * Recompensas: las notas no dan cifras (solo «rewards such as …»): sin tiradas por evento, se deja dicho en docs/fuentes-y-proxy.md.
 * 1 consulta a Steam (caché de 3 h), 1 página de Prydwen (10 s de Crawl-delay) y 1 de PocketGamer por ciclo.
 */
export const ETHERIA_STEAM_APP = 2084970
const STEAM = `https://api.steampowered.com/ISteamNews/GetNewsForApp/v2/?appid=${ETHERIA_STEAM_APP}&count=20&maxlength=0&format=json`
const PRYDWEN = 'https://www.prydwen.gg/etheria-restart/characters'
const CLAN_IMG = 'https://clan.akamai.steamstatic.com/images'
const HOUR = 3_600_000
const DAY = 24 * HOUR
/** Zonas de los servidores (ver arriba). `global` es la base (la de los avisos). */
export const ZONES: Record<string, number> = { global: -5, asia: 8, eu: 1 }

interface Post { title: string; date: number; contents: string; feedname: string; image?: string }

/**
 * Web oficial (etheria.xd.com/us/news): pide la lista a poster-api.xd.com (bloque "etheria-website-news-global", `language=en_US`) y cada aviso
 * a website.xdcdn.net (`…/news/<id>_en_US.json`, con `content` en HTML y `cover`). Publica las notas de parche el día antes (SS7.1 el 1 dic 2026,
 * para el parche del 2 dic) y Steam, más tarde: por eso manda la web y Steam queda de respaldo.
 */
const NEWS = 'https://poster-api.xd.com/api/v1.0/form/articles/list?block_code=etheria-website-news-global&language=en_US&page=1&page_size=8'
interface Article { article_id: string; title: string; category: string; content_url: string; time: string; cover?: string }

/** HTML del aviso → el mismo texto que las notas de Steam: un párrafo por línea y los corchetes del texto escapados («\[Prowess Up]»). */
export function htmlToNote(html: string): string {
  return html.replace(/<br\s*\/?>|<\/(?:p|div|li|h\d|tr)>/gi, '\n').replace(/<[^>]+>/g, '')
    .replace(/&nbsp;/g, ' ').replace(/&amp;/g, '&').replace(/&lt;/g, '<').replace(/&gt;/g, '>').replace(/&quot;/g, '"').replace(/&#39;|&apos;/g, "'")
    .replace(/\[/g, '\\[').replace(/\]/g, '\\]')
}

const clean = (s: string) => s.replace(/[\s ]+/g, ' ').trim()
const iso = (t: number) => new Date(t).toISOString()
const key = (s: string) => s.toLowerCase().replace(/[^a-z0-9]+/g, '')

/** BBCode → líneas de texto; los corchetes escapados («\[Prowess Up]») quedan como texto. */
export function lines(bb: string): string[] {
  return bb.replace(/\[img[^\]]*\][\s\S]*?\[\/img\]/gi, '')
    .replace(/\\\[/g, '\u0001').replace(/\\\]/g, '\u0002')
    // Negritas y demás etiquetas en línea no parten la frase («[b]2026/11/04 at 03:00 (UTC-5)[/b], expected to last 2 hours»).
    .replace(/\[\/?(?:b|i|u|strike|url(?:=[^\]]*)?)\]/gi, '')
    .replace(/\[\/?[a-z][a-z0-9]*(?:[= ][^\]]*)?\]/gi, '\n')
    .replace(/\u0001/g, '[').replace(/\u0002/g, ']')
    .split('\n').map(clean).filter(Boolean)
}

export interface Span { start: number; end: number; svt: boolean }

/**
 * «2026/11/04 03:00 - 2026/12/02 02:59 (UTC-5)», «11/12 04:00 - 11/19 03:59 (SVT)», «2026/09/02 03:00 (UTC-5) - 2026/11/01 10:59 (UTC-5)».
 * El año que falta, el de la nota (o el siguiente si la fecha queda muy atrás). SVT se devuelve en hora de Global (UTC-5).
 */
export function period(line: string, posted: number): Span | null {
  const d = String.raw`(?:(\d{4})\/)?(\d{1,2})\/(\d{1,2})\s+(\d{1,2}):(\d{2})`
  const m = new RegExp(`${d}(?:\\s*\\((?:UTC[+-]\\d{1,2}|SVT)\\))?\\s*[-–~]\\s*${d}\\s*\\((UTC([+-]\\d{1,2})|SVT)\\)`, 'i').exec(line)
  if (!m) return null
  const svt = /svt/i.test(m[11])
  const off = svt ? ZONES.global : +m[12]
  const y0 = new Date(posted).getUTCFullYear()
  const at = (y: string | undefined, mo: string, dd: string, h: string, mi: string) => {
    const mk = (yy: number) => Date.UTC(yy, +mo - 1, +dd, +h - off, +mi) + (+mi === 59 ? 59_000 : 0)
    if (y) return mk(+y)
    return mk(y0) < posted - 60 * DAY ? mk(y0 + 1) : mk(y0)
  }
  const start = at(m[1], m[2], m[3], m[4], m[5])
  let end = at(m[6], m[7], m[8], m[9], m[10])
  if (end < start) end = at(String(new Date(start).getUTCFullYear() + 1), m[7], m[8], m[9], m[10])
  return { start, end, svt }
}

/** Horas de cada servidor: lo de UTC-5 es el mismo instante; lo de SVT, la misma hora local (se desplaza la diferencia con Global). */
export function serversOf(s: Span): Record<string, { start: string; end: string }> {
  return Object.fromEntries(Object.entries(ZONES).map(([id, off]) => {
    const shift = s.svt ? (ZONES.global - off) * HOUR : 0
    return [id, { start: iso(s.start + shift), end: iso(s.end + shift) }]
  }))
}

/** Personajes de un nombre de banner: «Ashen Dirge - Kethos & Luvia» → [Kethos, Luvia]; «New Apex SSR Thalos (Constant)» → [Thalos]. */
export function animusOf(s: string): string[] {
  // «New Kinetic Animus: Sol Badguy (SSR)» (SS7.1).
  const named = /^New\s+[\w-]+\s+Animus:\s*(.+?)\s*\((?:SSR|SR|R)\)$/i.exec(s)
  if (named) return [named[1].trim()]
  const nw = /^New\s+(?:Apex\s+|Anima\s+)?(?:SSR|SR|R):?\s+(.+?)(?:\s*\(([^)]+)\))?$/i.exec(s)
  if (nw) return [nw[1].trim()]
  const dash = /\s[-–]\s(.+)$/.exec(s)
  return dash ? dash[1].split(/\s*(?:&|,|and)\s*/).map(x => x.trim()).filter(Boolean) : []
}

const CHALLENGE = /summit arena|union championship|heuristic pit|colosseum|cage rumble|desynced recursion/i
/** Compras, regalos de recarga y avisos de servicio: menores (ocultos por defecto). */
const MINOR = /top-?up|piggy|hyperlink pass|support box|recycle|selection box|special commission|return invite|event page|wishbinder|blessings galore/i
/** Apartados sin periodo propio o que no son eventos. */
const SKIP = /new feature|event upgrade|now available$|adjustment|optimi[sz]ation|bug fix/i

/** Título de un apartado: «◆ \[Summit Arena] HYPA Season Grand Opening» → «Summit Arena: HYPA Season»; «◆ \[Prowess Up] Limited-time Available» → «Prowess Up». */
export function sectionTitle(h: string): string {
  const s = clean(h.replace(/^◆\s*/, ''))
  const m = /^\[([^\]]+)\]\s*(.*)$/.exec(s)
  if (!m) return s
  const rest = m[2].replace(/\b(?:limited-time(?: anniversary)?(?: web)? (?:available|event)|limited-time available|grand opening|now open|opens|new gameplay|available|rerun banner|banner)\b/gi, '').replace(/[\s-]+$/, '').trim()
  return rest && !/^(?:event|limited-time)$/i.test(rest) ? `${m[1]}: ${rest}` : m[1]
}

export interface Parsed { events: GameEvent[]; patch?: Patch }

export function etheriaPost(gameId: string, post: Post, faces: Map<string, string>): Parsed {
  const ls = lines(post.contents)
  const posted = post.date * 1000
  const header = /\{STEAM_CLAN_IMAGE\}(\S+?\.(?:png|jpe?g|gif|webp))/i.exec(post.contents)?.[1]
  const image = post.image ?? (header ? `${CLAN_IMG}${header}` : undefined)
  // Los títulos llevan espacios de no separación («Patch Note | SS6.4»).
  const ver = /Patch\s+Notes?\s*\|\s*(SS\d+(?:\.\d+)?)/i.exec(clean(post.title))?.[1]
  const events: GameEvent[] = []
  // Mantenimiento: «2026/11/04 at 03:00 (UTC-5), expected to last 2 hours.»
  const mt = ls.map(l => /(\d{4})\/(\d{1,2})\/(\d{1,2}) at (\d{1,2}):(\d{2}) \(UTC([+-]\d{1,2})\),? expected to last (\d+) hours?/i.exec(l)).find(Boolean)
  const patch: Patch | undefined = ver && mt ? {
    id: `${gameId}:patch:${ver}`, gameId, version: ver, notes: '', source: 'api',
    date: iso(Date.UTC(+mt[1], +mt[2] - 1, +mt[3], +mt[4] - +mt[6], +mt[5]) + +mt[7] * HOUR),
  } : undefined
  // Variantes («Danvery (Odd)» en la nota; «Danvery [Odd]» en Prydwen): primero con la variante, si no el personaje base.
  const face = (n: string, variant?: string): Featured =>
    ({ name: variant ? `${n} (${variant})` : n, rarity: 5, icon: (variant && faces.get(key(`${n} ${variant}`))) || faces.get(key(n)) })

  let i = 0
  while (i < ls.length) {
    if (!/^◆/.test(ls[i])) { i++; continue }
    const head = ls[i]
    const body: string[] = []
    for (i++; i < ls.length && !/^◆/.test(ls[i]) && !/^(?:I{1,3}|IV|V)\.\s/.test(ls[i]); i++) body.push(ls[i])
    const title = sectionTitle(head)
    if (!title || SKIP.test(head)) continue
    const intro = body.find(l => /^Intro:/i.test(l))?.replace(/^Intro:\s*/i, '') || body[body.findIndex(l => /^Intro:\s*$/i.test(l)) + 1]
    const description = intro && !/period:/i.test(intro) ? clean(intro).slice(0, 320) : undefined
    // «◆ New Animuses»: cada línea «New … SSR <nombre>» con su «Available Period» → un banner por personaje.
    if (/^New Animus/i.test(title)) {
      let who: string | null = null
      for (const l of body) {
        if (/^New\s+.*\b(?:SSR|SR)\b/i.test(l)) { who = l; continue }
        const p = /period:/i.test(l) ? period(l, posted) : null
        if (!p || !who) continue
        const names = animusOf(who)
        const v = /\(([^)]+)\)\s*$/.exec(who)?.[1]
        const variant = v && !/^(?:constant|limited|ssr|sr|r)$/i.test(v) ? v : undefined
        events.push({
          id: `${gameId}:banner:steam:${key(who)}:${iso(p.start).slice(0, 10)}`, gameId, kind: 'banner', title: names[0] ?? who, image,
          description: clean(who), start: iso(p.start), end: iso(p.end), items: [], pulls: 0, source: 'api', official: true,
          featured: names.map(nm => face(nm, variant)), servers: serversOf(p),
        })
        who = null
      }
      continue
    }
    const pl = body.find(l => /period:/i.test(l) && period(l, posted))
    const p = pl ? period(pl, posted) : null
    if (!p) continue
    const rerun = /rerun banner|\bbanner\b|targeted summon/i.test(head)
    const kind: Kind = rerun ? 'banner' : CHALLENGE.test(title) ? 'challenge' : 'event'
    events.push({
      id: `${gameId}:${kind}:steam:${key(title)}:${iso(p.start).slice(0, 10)}`, gameId, kind, title,
      description, start: iso(p.start), end: iso(p.end), items: [], pulls: 0, source: 'api', official: true, servers: serversOf(p),
      // Imagen: la portada de la nota (los apartados no traen una propia); la misma para todo lo de esa versión.
      featured: rerun ? animusOf(title).map(n => face(n)) : [], image,
      ...(MINOR.test(title) && kind === 'event' ? { minor: true } : {}),
    })
  }
  return { events, patch }
}

/** Cartas de Prydwen: «<img alt="Thalos" … src="https://cdn.prydwen.gg/images/etheria-restart/characters/thalos_card.webp"». */
export function prydwenFaces(html: string): Map<string, string> {
  const out = new Map<string, string>()
  for (const m of html.matchAll(/<img alt="([^"]{2,60})"[^>]*?src="(https:\/\/cdn\.prydwen\.gg\/images\/etheria-restart\/characters\/[a-z0-9-]+_card\.webp)"/g)) {
    const k = key(m[1])
    if (!out.has(k)) out.set(k, m[2])
  }
  return out
}

async function get(url: string): Promise<string> {
  const res = await fetch(viaProxy(url))
  if (!res.ok) throw new Error(`${url} → HTTP ${res.status}`)
  return res.text()
}

/** Notas de parche de la web oficial (las de los últimos 90 días, como mucho 4: lista + 1 consulta por aviso, caché de 12 h). */
async function officialPosts(now: number): Promise<Post[]> {
  const list = ((JSON.parse(await get(NEWS))?.data?.list ?? []) as Article[])
    .filter(a => /patch notes?\s*\|/i.test(clean(a.title)) && /^https:\/\/website\.xdcdn\.net\//.test(a.content_url) && now - Date.parse(a.time) < 90 * DAY)
    .slice(0, 4)
  const out: Post[] = []
  for (const a of list) {
    const j = await get(a.content_url).then(t => JSON.parse(t) as { content?: string; cover?: string }).catch(() => null)
    if (!j?.content) continue
    // La fecha de la lista es la de China (UTC+8).
    out.push({ title: a.title, date: Date.parse(`${a.time}T00:00:00+08:00`) / 1000, contents: htmlToNote(j.content), feedname: 'official', image: j.cover || a.cover })
  }
  if (!out.length) throw new Error('sin notas de parche')
  return out
}

export async function syncEtheria(gameId: string, now = Date.now()): Promise<GameSync> {
  const [web, st, pr, cd] = await Promise.allSettled([officialPosts(now), get(STEAM), get(PRYDWEN), syncPocketGamerCodes('etheria-restart', 'codes', true)])
  if (web.status === 'rejected' && st.status === 'rejected') throw web.reason
  for (const [name, r] of [['web oficial', web], ['steam', st], ['prydwen', pr], ['códigos', cd]] as const)
    if (r.status === 'rejected') console.warn(`[etheria] ${name}:`, (r.reason as Error)?.message)
  const faces = pr.status === 'fulfilled' ? prydwenFaces(pr.value) : new Map<string, string>()
  const steam = st.status === 'fulfilled' ? ((JSON.parse(st.value)?.appnews?.newsitems ?? []) as Post[])
    .filter(n => n.feedname === 'steam_community_announcements' && now - n.date * 1000 < 90 * DAY) : []
  // La web oficial va primero (publica antes y con portada); de Steam, solo las notas que la web no trae.
  const official = web.status === 'fulfilled' ? web.value : []
  const has = new Set(official.map(p => key(p.title)))
  const posts = [...official, ...steam.filter(p => !has.has(key(p.title)))].sort((a, b) => b.date - a.date)
  const byKey = new Map<string, GameEvent>()
  const patches = new Map<string, Patch>()
  for (const p of posts) {
    const r = etheriaPost(gameId, p, faces)
    // La nota más reciente manda si dos repiten el mismo apartado (mismo nombre y mismo inicio).
    for (const e of r.events) { const k = `${e.kind}:${key(e.title)}:${e.start}`; if (!byKey.has(k)) byKey.set(k, e) }
    if (r.patch && !patches.has(r.patch.id)) patches.set(r.patch.id, r.patch)
  }
  const events = [...byKey.values()].filter(e => +new Date(e.end) > now - 3 * DAY)
  // Versión siguiente: al cerrar el banner del personaje nuevo de la última nota (el cambio de versión), estimada.
  const list = [...patches.values()].sort((a, b) => +new Date(a.date) - +new Date(b.date))
  const last = list[list.length - 1]
  const cur = last && events.filter(e => e.kind === 'banner' && Math.abs(+new Date(e.start) - +new Date(last.date)) < 6 * HOUR)
    .map(e => +new Date(e.end)).sort((a, b) => b - a)[0]
  const n = last && /^SS(\d+)\.(\d+)$/.exec(last.version)
  if (last && n && cur && cur > now) {
    last.end = iso(cur + 1000)
    list.push({ id: `${gameId}:patch:SS${n[1]}.${+n[2] + 1}`, gameId, version: `SS${n[1]}.${+n[2] + 1}`, date: iso(cur + 1000 + 2 * HOUR), notes: '', source: 'api', estimated: true })
  }
  return { events, patches: list, codes: cd.status === 'fulfilled' ? cd.value : [] }
}
