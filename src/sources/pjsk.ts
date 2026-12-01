import { viaProxy } from '../net'
import type { Featured, GameEvent } from '../types'
import type { GameSync } from './ennead'

/**
 * Project SEKAI COLORFUL STAGE! (versión EN; Colorful Palette / SEGA). Fuentes revisadas el 1 dic 2026:
 *  - **Base de datos maestra del cliente EN** (github.com/Sekai-World/sekai-master-db-en-diff, la de Sekai Viewer; se actualiza sola con cada
 *    versión de datos del juego). Horas EXACTAS en milisegundos y lo ya cargado en el cliente aunque no haya empezado (los gachas del 5.º aniversario
 *    salían el 30 nov con fecha del 7 dic). El proxy guarda solo lo reciente y lo que se usa (`sekaiShrink` en server/proxy.mjs):
 *    - events.json: eventos (marathon, cheerful_carnival, world_bloom) con inicio y `aggregateAt` (fin del ranking). Los de prueba («Test Event»), fuera.
 *    - gachas.json (~44 MB): gachas con inicio, fin, si tienen "ceil" (canje a las 300 tiradas) y las cartas destacadas (`gachaPickups`).
 *      Los permanentes (fin en 2099) y los de principiante/regreso no se listan.
 *    - cards.json (~30 MB), gameCharacters.json y eventCards.json: nombre del personaje de cada carta y las cartas con bonus de cada evento.
 *  - **Imágenes**: espejo de los recursos del juego en asset3.pjsekai.moe (bucket público; storage.sekai.best, el de Sekai Viewer, no respondía el
 *    1 dic 2026). Arte de carta (`character/member/<carta>/card_normal.webp`, 630×360) para los banners, icono (`thumbnail/chara/<carta>_normal.png`,
 *    128 px) para los destacados y el banner del evento (`home/banner/<evento>/<evento>.png`, 488×208).
 *  - Sin códigos (la versión EN casi no publica; ninguna lista los mantiene) ni recompensas por evento (`resourceBoxes` pesa 30 MB y no dice cuál es
 *    de qué evento sin cruzar otras tablas): se deja dicho en docs/fuentes-y-proxy.md.
 * 5 archivos por ciclo (caché de 12 h en el proxy).
 */
const DB = 'https://raw.githubusercontent.com/Sekai-World/sekai-master-db-en-diff/main'
const ASSET = 'https://asset3.pjsekai.moe'
const DAY = 86_400_000

interface Ev { id: number; name: string; eventType: string; assetbundleName: string; startAt: number; aggregateAt: number; closedAt: number; unit?: string }
interface Ga { id: number; name: string; gachaType: string; assetbundleName: string; startAt: number; endAt: number; ceil: boolean; pickups: number[] }
interface Card { id: number; characterId: number; prefix: string; assetbundleName: string; cardRarityType: string }
interface Chara { id: number; firstName?: string; givenName: string }

const iso = (t: number) => new Date(t).toISOString()
const TYPE: Record<string, string> = { marathon: 'Marathon', cheerful_carnival: 'Cheerful Carnival', world_bloom: 'World Link' }
/** Gachas que no son banners de verdad (permanentes, de principiante, de regreso, gratis o de selección de cartas viejas). */
const SKIP = /beginner|returnee|rookie|tutorial/i
const MINOR = /free gacha|select gacha|memorial|step ?up|ticket|bonus|colorful\+|guaranteed gacha|friend invitation/i

const rarity = (r: string) => (/birthday/.test(r) ? 4 : Number(/(\d)/.exec(r)?.[1] ?? 0))

export function pjskEvents(gameId: string, events: Ev[], gachas: Ga[], cards: Card[], charas: Chara[], eventCards: { eventId: number; cardId: number }[], now = Date.now()): GameEvent[] {
  const card = new Map(cards.map(c => [c.id, c]))
  const chara = new Map(charas.map(c => [c.id, c]))
  const nameOf = (c: Card) => { const ch = chara.get(c.characterId); return ch ? [ch.givenName, ch.firstName].filter(Boolean).join(' ') : c.prefix }
  const face = (c: Card): Featured => ({ name: nameOf(c), full: c.prefix, rarity: rarity(c.cardRarityType), icon: `${ASSET}/thumbnail/chara/${c.assetbundleName}_normal.png` })
  const out: GameEvent[] = []
  for (const e of events) {
    if (/test event/i.test(e.name) || e.aggregateAt < now - 3 * DAY) continue
    const featured = eventCards.filter(x => x.eventId === e.id).map(x => card.get(x.cardId)).filter((c): c is Card => !!c).map(face)
    out.push({
      id: `${gameId}:event:pjsk:${e.id}`, gameId, kind: 'event', title: e.name, start: iso(e.startAt), end: iso(e.aggregateAt),
      image: `${ASSET}/home/banner/${e.assetbundleName}/${e.assetbundleName}.png`, description: TYPE[e.eventType] ?? undefined,
      items: [], featured, pulls: 0, official: true, source: 'api',
    })
  }
  for (const g of gachas) {
    if (g.endAt < now - 3 * DAY || new Date(g.endAt).getUTCFullYear() > 2090 || SKIP.test(g.name)) continue
    const picks = g.pickups.map(id => card.get(id)).filter((c): c is Card => !!c)
    // Los de selección (Memorial Select) traen decenas de cartas viejas: sin destacados.
    const featured = g.pickups.length > 8 ? [] : picks.map(face)
    const art = picks.find(c => /4|birthday/.test(c.cardRarityType)) ?? picks[0]
    out.push({
      id: `${gameId}:banner:pjsk:${g.id}`, gameId, kind: 'banner', title: g.name, start: iso(g.startAt), end: iso(g.endAt),
      image: art ? `${ASSET}/character/member/${art.assetbundleName}/card_normal.webp` : undefined,
      description: g.ceil ? '⟦d.pjskCeil⟧' : undefined, items: [], featured, pulls: 0, official: true, source: 'api',
      ...(MINOR.test(g.name) ? { minor: true } : {}),
    })
  }
  return out
}

async function getJson<T>(file: string): Promise<T> {
  const res = await fetch(viaProxy(`${DB}/${file}.json`))
  if (!res.ok) throw new Error(`sekai ${file} → HTTP ${res.status}`)
  return res.json() as Promise<T>
}

export async function syncPjsk(gameId: string, now = Date.now()): Promise<GameSync> {
  const [events, gachas, cards, charas, eventCards] = await Promise.all([
    getJson<Ev[]>('events'), getJson<Ga[]>('gachas'), getJson<Card[]>('cards'),
    getJson<Chara[]>('gameCharacters').catch(() => [] as Chara[]), getJson<{ eventId: number; cardId: number }[]>('eventCards').catch(() => []),
  ])
  return { events: pjskEvents(gameId, events, gachas, cards, charas, eventCards, now), patches: [], codes: [] }
}
