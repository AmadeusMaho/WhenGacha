import { viaProxy } from '../net'
import type { Featured, GameEvent, Kind, RewardItem } from '../types'
import type { GameSync } from './ennead'
import { mdmText } from './masterduel'
import { pullsIn } from './pulls'

/**
 * Yu-Gi-Oh! Duel Links (Konami; un solo servidor mundial). Fuente revisada el 6 dic 2026: la API pública de duellinksmeta.com, la misma que
 * Master Duel (masterduelmeta.com, del mismo equipo; robots.txt solo cierra /cdn-cgi/).
 *  - /api/v1/sets?sort=-release&limit=20: las cajas (Main Box, Mini Box, Selection Box, Structure Deck, Deck Build Box) con su salida exacta en UTC
 *    (`release`, "2026-12-01T07:30:00Z" = fin del mantenimiento), su arte (`bannerImage`) y la carta destacada (`icon`, con su id para la imagen de
 *    la carta en s3.duellinksmeta.com/cards/<id>_w100.webp). Son el "gacha" del juego: cada caja nueva es un banner. Las cajas no caducan: se dibujan
 *    hasta la siguiente del mismo tipo (o abiertas). Las de Rush Duel (`rush: true`) llevan «[RUSH]».
 *  - /api/v1/articles?sort=-date&limit=30: las noticias. Los eventos del juego van en la categoría "event" («The Lukeman! The Lukeman!!», «Tour
 *    Guide - Bingo Missions: December 2026») y los torneos del juego (KC Cup, «Goha Rush Festival»), en "tournament" con contador. Su `countdownDate`
 *    es el FIN EXACTO del evento (2026-12-11T04:59Z = 13:59 JST, el cierre de Konami), comprobado el 6 dic 2026 con tres eventos. Los torneos de la
 *    comunidad (Quantum Dailies, Meta Weekly…) no tienen contador: no se listan.
 *    El inicio: el aviso previo («Advance Notice: New Upcoming Event», su contador = fin del mantenimiento, 2026-12-01T07:30Z) o la salida de una caja
 *    de ese día; si no hay ninguno, el reinicio diario de ese día (05:00 UTC, "≈").
 *  - Recompensas: el primer bloque «… Rewards» de la noticia («1050 Gems», «9 UR/SR GR Festival Tickets», «1st Sheet - 10 Gems»).
 *  - Sin códigos de canje: Konami no los usa en Duel Links (solo campañas de otras marcas, sueltas).
 *  - Icono de las Gems: ni Yugipedia ni duellinksmeta lo publican (6 dic 2026); los objetos van sin icono (docs/fuentes-y-proxy.md).
 * 2 peticiones por ciclo (caché de 3 h).
 */
const API = 'https://www.duellinksmeta.com/api/v1'
const IMG = 'https://s3.duellinksmeta.com'
const HOUR = 3_600_000
const DAY = 24 * HOUR
/** Reinicio diario de Duel Links: 05:00 UTC (14:00 JST); los eventos cierran a las 04:59 UTC. */
const RESET_UTC = 5

interface DlSet { _id: string; type: string; name: string; release?: string; bannerImage?: string; rush?: boolean; icon?: { _id?: string; name?: string } }
interface Node { type: string; name?: string; content?: string; attrs?: Record<string, string>; children?: Node[] }
interface Article { _id: string; date: string; title: string; url?: string; category: string; image?: string; countdownDate?: string | null; parsedMarkdown?: { htmlTree?: Node[] } }

const img = (p?: string) => (!p ? undefined : /^https?:/.test(p) ? p : `${IMG}${p.startsWith('/') ? '' : '/'}${p}`)
const iso = (t: number) => new Date(t).toISOString()
const card = (id?: string) => (id && /^[a-f0-9]{24}$/.test(id) ? `${IMG}/cards/${id}_w100.webp` : undefined)

function firstImg(nodes: Node[] = []): string | undefined {
  for (const n of nodes) {
    if (n.name === 'img' && n.attrs?.src) return img(n.attrs.src)
    const c = firstImg(n.children)
    if (c) return c
  }
  return undefined
}

/** Cajas nuevas como banners: de su salida a la siguiente del mismo tipo (o abiertas, 30 días de barra que no se muestran). */
export function dlSets(gameId: string, sets: DlSet[], now = Date.now()): GameEvent[] {
  const dated = sets.filter(s => s.release && Number.isFinite(Date.parse(s.release))).sort((a, b) => Date.parse(a.release!) - Date.parse(b.release!))
  return dated.flatMap((s, i) => {
    const start = Date.parse(s.release!)
    const next = dated.slice(i + 1).find(x => x.type === s.type && !!x.rush === !!s.rush && Date.parse(x.release!) > start + HOUR)
    const end = next ? Date.parse(next.release!) : Math.max(start, now) + 30 * DAY
    if (end < now - DAY || start < now - 75 * DAY || start > now + 30 * DAY) return []
    const face = card(s.icon?._id)
    const featured: Featured[] = s.icon?.name ? [{ name: s.icon.name, ...(face ? { icon: face } : {}) }] : []
    return [{
      id: `${gameId}:banner:dlm:${s._id}`, gameId, kind: 'banner' as const, title: `${s.rush ? '[RUSH] ' : ''}${s.type}: ${s.name}`,
      description: /^main box/i.test(s.type) ? '⟦d.dlMain⟧' : /^mini box/i.test(s.type) ? '⟦d.dlMini⟧' : /selection/i.test(s.type) ? '⟦d.dlSelection⟧' : '⟦d.dlDeck⟧',
      image: img(s.bannerImage), start: iso(start), end: iso(end), items: [], featured, pulls: 0, source: 'api' as const,
      ...(next ? {} : { open: true }),
      // Mazos de estructura y Deck Build Box: se compran una vez, no se tira. Secundarios.
      ...(/structure|deck build/i.test(s.type) ? { minor: true } : {}),
    }]
  })
}

/** «1050 Gems», «9 UR/SR GR Festival Tickets», «1st Sheet - 10 Gems»: el primer bloque de recompensas, sumadas por nombre. */
export function dlRewards(lines: string[]): RewardItem[] {
  // El primer bloque que traiga objetos: «Changes to Ranking Rewards» (Goha Rush Festival) es un título suelto del índice.
  for (let k = 0; k < lines.length; k++) {
    if (!/\brewards?\b/i.test(lines[k]) || lines[k].length >= 60 || /^\d/.test(lines[k])) continue
    const got = dlBlock(lines.slice(k + 1))
    if (got.length) return got
  }
  return []
}

function dlBlock(lines: string[]): RewardItem[] {
  const out = new Map<string, number>()
  for (const l of lines) {
    if (/\brewards?\b/i.test(l) && l.length < 60 && !/\d/.test(l)) continue // «Rush Power Rewards»: otro título del mismo bloque
    const m = /^(?:.{1,30}?\s[-–]\s*)?(\d[\d,]*)x?\s+([A-Z][\w/'’. -]{1,40}?)\.?$/.exec(l)
    if (!m) {
      if (/^\d/.test(l)) continue // «50 Gems Daily for Dueling»: una frase, no un objeto
      break
    }
    const name = m[2].trim().replace(/\bGem\b/, 'Gems')
    if (name.split(/\s+/).length > 6 || /\b(?:daily|for|per|each)\b/i.test(name)) continue
    out.set(name, (out.get(name) ?? 0) + Number(m[1].replace(/,/g, '')))
  }
  return [...out].map(([name, amount]) => ({ name, amount }))
}

const KONAMI_EVENT = /event|festival|kc cup|duelist cup|bingo|campaign|login|celebration|anniversary|world championship|road/i

/**
 * Un evento de una noticia con contador (su fin). Inicio: el aviso previo o la caja que salieron como mucho 12 h antes de la noticia (fin del
 * mantenimiento); si no, el reinicio de ese día (05:00 UTC, "≈").
 */
export function dlEvent(gameId: string, a: Article, all: Article[], sets: DlSet[], now = Date.now()): GameEvent | null {
  if (!a.countdownDate || !(a.category === 'event' || a.category === 'tournament' || a.category === 'news')) return null
  if (!KONAMI_EVENT.test(a.title) && a.category !== 'event') return null
  if (/how to unlock|^advance notice|maintenance|forbidden|limited list|meta snapshot|tier list/i.test(a.title)) return null
  const end = Date.parse(a.countdownDate)
  const posted = Date.parse(a.date)
  if (!Number.isFinite(end) || end < now - DAY || end <= posted) return null
  const anchors = [
    ...all.filter(o => /advance notice/i.test(o.title) && o.countdownDate).map(o => Date.parse(o.countdownDate!)),
    ...sets.map(s => Date.parse(s.release ?? '')),
  ].filter(t => Number.isFinite(t) && t <= posted + HOUR && posted - t < 12 * HOUR).sort((x, y) => y - x)
  const day = Date.UTC(new Date(posted).getUTCFullYear(), new Date(posted).getUTCMonth(), new Date(posted).getUTCDate(), RESET_UTC)
  const start = anchors[0] ?? (day <= posted ? day : day - DAY)
  const lines = mdmText(a.parsedMarkdown?.htmlTree).split('\n')
  const items = dlRewards(lines)
  const pulls = items.length ? pullsIn(gameId, items.map(i => `${i.name} x${i.amount}`)).pulls : 0
  const kind: Kind = a.category === 'tournament' || /festival|kc cup|duelist cup/i.test(a.title) ? 'challenge' : 'event'
  const desc = lines.find(l => /^(?:duel|collect|complete|win|the .+ is (?:held|divided))/i.test(l) && l.length > 30)
  return {
    id: `${gameId}:${kind}:dlm:${a._id}`, gameId, kind, title: a.title.replace(/\s+/g, ' ').trim(),
    description: desc?.slice(0, 300), image: img(a.image) ?? firstImg(a.parsedMarkdown?.htmlTree),
    start: iso(start), end: iso(end), items, pulls, featured: [], source: 'api',
    ...(anchors.length ? {} : { precision: 'approx' as const }),
    ...(/bingo|login|campaign/i.test(a.title) ? { minor: true } : {}),
  }
}

export async function syncDuelLinks(gameId: string, now = Date.now()): Promise<GameSync> {
  const get = <T>(path: string) => fetch(viaProxy(`${API}/${path}`)).then(r => { if (!r.ok) throw new Error(`duellinksmeta ${path} → HTTP ${r.status}`); return r.json() as Promise<T> })
  const [s, a] = await Promise.allSettled([get<DlSet[]>('sets?sort=-release&limit=20'), get<Article[]>('articles?sort=-date&limit=30')])
  if (s.status === 'rejected' && a.status === 'rejected') throw s.reason
  const sets = s.status === 'fulfilled' ? s.value : []
  const arts = a.status === 'fulfilled' ? a.value : []
  const events = [...dlSets(gameId, sets, now), ...arts.map(x => dlEvent(gameId, x, arts, sets, now)).filter((e): e is GameEvent => !!e)]
  return { events, patches: [], codes: [] }
}
