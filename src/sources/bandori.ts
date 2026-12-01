import { viaProxy } from '../net'
import type { Featured, GameEvent } from '../types'
import type { GameSync } from './ennead'

/**
 * BanG Dream! Girls Band Party! (servidor EN; Craft Egg / Bushiroad). Fuente revisada el 1 dic 2026:
 *  - **Bestdori** (bestdori.com, la base de datos de la comunidad; sin robots.txt que lo impida): API JSON con cada evento, gacha y carta y sus horas
 *    EXACTAS por servidor (listas `[jp, en, tw, cn, kr]` en milisegundos; se usa la 1, EN):
 *    - /api/events/all.5.json: tipo (challenge, festival, medley, live_try, mission_live…), inicio y fin, cartas de recompensa.
 *    - /api/gacha/all.5.json: inicio, fin, tipo (limited, dreamfes, birthday, special, free…), cartas nuevas (`newCards`) y banner.
 *    - /api/cards/all.5.json y /api/characters/main.3.json: personaje y recurso de cada carta (retrato y arte).
 *  - Imágenes de los recursos del cliente EN en Bestdori: banner del evento (`/assets/en/event/<id>/images_rip/banner.png`), banner del gacha
 *    (`/assets/en/homebanner_rip/<banner>.png`) e icono de carta (`/assets/en/thumb/chara/card000NN_rip/<recurso>_normal.png`).
 *  - Sin códigos (la versión EN no los usa) ni recompensas por evento (Bestdori las tiene en otra API por evento; pendiente).
 * 4 archivos por ciclo (caché de 6 h en el proxy).
 */
const API = 'https://bestdori.com/api'
const ASSET = 'https://bestdori.com/assets/en'
const EN = 1
const DAY = 86_400_000

type L<T> = (T | null)[]
interface Ev { eventType: string; eventName: L<string>; assetBundleName: string; startAt: L<string>; endAt: L<string>; rewardCards?: number[] }
interface Ga { gachaName: L<string>; type: string; publishedAt: L<string>; closedAt: L<string>; bannerAssetBundleName?: string; newCards?: number[] }
interface Card { characterId: number; rarity: number; resourceSetName: string; prefix: L<string> }
interface Chara { characterName: L<string> }

const iso = (t: number) => new Date(t).toISOString()
const TYPE: Record<string, string> = { challenge: 'Challenge Live', festival: 'Team Live Festival', medley: 'Medley Live', live_try: 'Live Goals',
  mission_live: 'Mission Live', versus: 'VS Live', story: 'Normal event' }
/** Gachas que no son banners de verdad: gratis, de billetes, de milagro, de principiante y los permanentes (fin en 2100). */
const MINOR = /free|ticket|miracle|beginner|come back|recommended/i

export function bandoriEvents(gameId: string, events: Record<string, Ev>, gachas: Record<string, Ga>, cards: Record<string, Card>, charas: Record<string, Chara>,
  now = Date.now()): GameEvent[] {
  const face = (id: number): Featured | null => {
    const c = cards[id]
    if (!c) return null
    const name = charas[c.characterId]?.characterName?.[EN] ?? charas[c.characterId]?.characterName?.[0] ?? `#${c.characterId}`
    return { name, full: c.prefix?.[EN] ?? undefined, rarity: c.rarity,
      icon: `${ASSET}/thumb/chara/card${String(Math.floor(id / 50)).padStart(5, '0')}_rip/${c.resourceSetName}_normal.png` }
  }
  const out: GameEvent[] = []
  for (const [id, e] of Object.entries(events)) {
    const s = Number(e.startAt?.[EN]), f = Number(e.endAt?.[EN])
    if (!s || !f || f < now - 3 * DAY) continue
    out.push({
      id: `${gameId}:event:bestdori:${id}`, gameId, kind: 'event', title: e.eventName[EN] ?? e.eventName[0] ?? `Event ${id}`, start: iso(s), end: iso(f),
      image: `${ASSET}/event/${e.assetBundleName}/images_rip/banner.png`, description: TYPE[e.eventType],
      items: [], pulls: 0, official: true, source: 'api',
      featured: (e.rewardCards ?? []).map(face).filter((x): x is Featured => !!x),
    })
  }
  for (const [id, g] of Object.entries(gachas)) {
    const s = Number(g.publishedAt?.[EN]), f = Number(g.closedAt?.[EN])
    if (!s || !f || f < now - 3 * DAY || new Date(f).getUTCFullYear() > 2090) continue
    const name = g.gachaName[EN] ?? g.gachaName[0] ?? `Gacha ${id}`
    out.push({
      id: `${gameId}:banner:bestdori:${id}`, gameId, kind: 'banner', title: name, start: iso(s), end: iso(f),
      image: g.bannerAssetBundleName ? `${ASSET}/homebanner_rip/${g.bannerAssetBundleName}.png` : undefined,
      description: g.type === 'dreamfes' ? '⟦d.bandoriDreamfes⟧' : undefined, items: [], pulls: 0, official: true, source: 'api',
      featured: (g.newCards ?? []).map(face).filter((x): x is Featured => !!x),
      ...(MINOR.test(name) || g.type === 'free' || g.type === 'miracle' ? { minor: true } : {}),
    })
  }
  return out
}

async function getJson<T>(path: string): Promise<T> {
  const res = await fetch(viaProxy(`${API}/${path}`))
  if (!res.ok) throw new Error(`bestdori ${path} → HTTP ${res.status}`)
  return res.json() as Promise<T>
}

export async function syncBandori(gameId: string, now = Date.now()): Promise<GameSync> {
  const [events, gachas, cards, charas] = await Promise.all([
    getJson<Record<string, Ev>>('events/all.5.json'), getJson<Record<string, Ga>>('gacha/all.5.json'),
    getJson<Record<string, Card>>('cards/all.5.json').catch(() => ({})), getJson<Record<string, Chara>>('characters/main.3.json').catch(() => ({})),
  ])
  return { events: bandoriEvents(gameId, events, gachas, cards, charas, now), patches: [], codes: [] }
}
