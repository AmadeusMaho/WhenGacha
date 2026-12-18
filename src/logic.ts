import { t } from './i18n'
import { autoSkip } from './sources/pulls'
import type { Game, GameEvent } from './types'

const DAY = 86_400_000
const HOUR = 3_600_000


export function countdown(ms: number): string {
  if (ms <= 0) return t('time.ended')
  const d = Math.floor(ms / DAY)
  const h = Math.floor((ms % DAY) / HOUR)
  const m = Math.floor((ms % HOUR) / 60_000)
  const [ud, uh, um] = [t('unit.d'), t('unit.h'), t('unit.m')]
  return d > 0 ? `${d}${ud} ${h}${uh}` : h > 0 ? `${h}${uh} ${m}${um}` : `${m}${um}`
}

export type Status = 'upcoming' | 'active' | 'ended'

export function eventStatus(e: GameEvent, now: number): Status {
  if (now < +new Date(e.start)) return 'upcoming'
  if (now > +new Date(e.end)) return 'ended'
  return 'active'
}

export type Tone = 'great' | 'good' | 'mid' | 'bad' | 'off'

/** Solo las fuentes de HoYoverse detallan las recompensas (y por tanto las tiradas); en las demás no se puede juzgar. */
const PULL_APIS = new Set(['genshin', 'starrail', 'zenless'])
export const detailsPulls = (g?: Game) => !g?.api || PULL_APIS.has(g.api)
/** Juegos cuyos avisos oficiales detallan algunas recompensas (src/sources/pulls.ts): el planificador da un mínimo. */
// Duel Links (recompensas de las noticias de duellinksmeta) y Tower of Fantasy (las de cada página de evento de su wiki), 6 dic 2026.
// Cookie Run: Kingdom (10 dic 2026): las de las páginas de evento de cookierun.wiki.
// Heaven Burns Red (10 dic 2026): el Quartz que nombran los apartados de su campaña y los avisos de X ("Earn up to 1,000 Quartz").
// Silver Palace (15 dic 2026): las de los avisos oficiales (regalos y eventos con "Judgement Shot ×10", "Reactor Crystal ×…").
const PARTIAL_PULL_APIS = new Set(['wuwa', 'reverse1999', 'nikke', 'pgr', 'duellinks', 'tof', 'crk', 'hbr', 'silverpalace'])
export const partialPulls = (g?: Game) => !!g?.api && PARTIAL_PULL_APIS.has(g.api)

/** `label` queda vacío cuando el juego no detalla tiradas: no hay nada que valorar. */
export function verdict(e: GameEvent, now: number, game?: Game): { label: string; tone: Tone } {
  if (eventStatus(e, now) === 'ended') return { label: t('v.ended'), tone: 'off' }
  if (e.kind === 'banner') return { label: t('v.banner'), tone: 'mid' }
  if (!detailsPulls(game) && !e.pulls) return { label: '', tone: 'off' }
  // Sin recompensas listadas no se sabe si da tiradas (p. ej. eventos de Genshin que vienen de la wiki): mejor sin veredicto que un "Sin tiradas" falso.
  if (!e.pulls && !e.items.length && e.kind === 'event') return { label: '', tone: 'off' }
  const p = e.pulls
  if (e.hours) {
    const rate = p / Math.max(e.hours, 0.25)
    if (rate >= 6) return { label: t('v.worth'), tone: 'good' }
    if (rate >= 2) return { label: t('v.optional'), tone: 'mid' }
    return { label: p ? t('v.poor') : t('v.noPulls'), tone: 'bad' }
  }
  if (p >= 10) return { label: t('v.must'), tone: 'great' }
  if (p >= 3) return { label: t('v.worth'), tone: 'good' }
  if (p > 0) return { label: t('v.optional'), tone: 'mid' }
  return { label: e.kind === 'challenge' ? t('v.challenge') : t('v.noPulls'), tone: 'off' }
}

/** Modos cuya temporada lleva nombre propio ("Fiction Made Truth"): la descripción dice de cuál es; la siguiente, estimada, va con el nombre del modo. */
const MODE_NAME: Record<string, string> = { modeMoc: 'memory of chaos', modePf: 'pure fiction', modeAs: 'apocalyptic shadow', modeAbyss: 'spiral abyss' }

/**
 * Qué puede compartir fila en la línea de tiempo: una barra detrás de otra se lee como "cuando acaba esta, empieza la otra" (aviso de una
 * usuaria, 17 dic 2026: Whimpering Wastes de WuWa seguido de Stygian Onslaught de Genshin). Eventos y banners, solo con los de su juego;
 * rotatorios, solo con las otras temporadas del mismo modo ("Endstate Matrix: Adversity Vanguard" y "Endstate Matrix", "Arena Season 7" y "8").
 */
export function rowKey(e: GameEvent): string {
  if (e.kind !== 'challenge') return e.gameId
  const mode = MODE_NAME[e.description?.match(/⟦d\.(mode\w+)/)?.[1] ?? '']
  // Uma: cada copa y cada Legend Race tiene su título; el modo está en el id ("uma:challenge:champions-meeting-22").
  const numbered = e.id.match(/^\w+:challenge:([a-z][a-z-]*)-\d{1,3}$/)?.[1]
  const title = e.title.toLowerCase()
  const series = title.split(/[:：]/)[0].replace(/\([^)]*\)/g, '').replace(/[\s·-]*(?:(?:season|phase)\s*|#)?\d+\s*$/, '').trim()
  return `${e.gameId}:${mode ?? numbered ?? (series || title)}`
}

/**
 * Cada elemento, en el orden dado, a la primera fila de su grupo (`rowKey`) donde no se solape; si no hay, a una nueva. Entre temporadas del mismo
 * modo se admite un solape de horas: la siguiente es estimada y, según el servidor, puede empezar un poco antes del fin real de la actual.
 */
function fitRows(sorted: GameEvent[]): { item: GameEvent; row: number }[] {
  const rows: { key: string; spans: [number, number][] }[] = []
  return sorted.map(item => {
    const s = +new Date(item.start), e = +new Date(item.end), key = rowKey(item)
    const slack = item.kind === 'challenge' ? 12 * HOUR : 0
    let row = rows.findIndex(r => r.key === key && r.spans.every(([a, b]) => e - slack <= a || s + slack >= b))
    if (row === -1) { row = rows.length; rows.push({ key, spans: [] }) }
    rows[row].spans.push([s, e])
    return { item, row }
  })
}

/** Reparte los elementos en filas para que no se solapen en la línea de tiempo. */
export function packRows(items: GameEvent[]): { item: GameEvent; row: number }[] {
  // De más largo a más corto (y, a igual duración, por inicio): los largos quedan arriba como fondo estable y los cortos rellenan debajo.
  // Antes iban por orden de inicio y los largos (Uma) quedaban mezclados entre los cortos.
  const len = (e: GameEvent) => +new Date(e.end) - +new Date(e.start)
  return fitRows([...items].sort((a, b) => len(b) - len(a) || +new Date(a.start) - +new Date(b.start)))
}

/**
 * Por hora de fin (línea de tiempo con "Por hora de fin", 15 dic 2026): lo que acaba antes queda arriba. `exact` = una barra por fila (el orden
 * de arriba abajo es exactamente el de fin); si no, compacto: se recorren por fin y cada una va a la primera fila libre de su grupo, así que cada
 * fila queda a la altura de lo primero que acaba en ella. Las que no tienen fin anunciado, al final.
 */
export function packByEnd(items: GameEvent[], exact: boolean): { item: GameEvent; row: number }[] {
  const sorted = [...items].sort((a, b) => Number(!!a.open) - Number(!!b.open) || +new Date(a.end) - +new Date(b.end) || +new Date(a.start) - +new Date(b.start))
  return exact ? sorted.map((item, row) => ({ item, row })) : fitRows(sorted)
}

/** Nombre del tipo (singular) en el idioma actual. */
export const KIND_LABEL = {
  get event() { return t('kind1.event') },
  get banner() { return t('kind1.banner') },
  get challenge() { return t('kind1.challenge') },
} as Record<GameEvent['kind'], string>

/** Los juegos seguidos, en el orden que eligió el usuario (el de `tracked`). */
export function trackedGames(games: Game[], tracked: string[]): Game[] {
  return tracked.map(id => games.find(g => g.id === id)).filter((g): g is Game => !!g)
}

/** Mueve `id` una posición dentro de `tracked` (sin salirse de los extremos). */
export function moveTracked(tracked: string[], id: string, dir: -1 | 1): string[] {
  const i = tracked.indexOf(id), j = i + dir
  if (i < 0 || j < 0 || j >= tracked.length) return tracked
  const out = [...tracked]
  ;[out[i], out[j]] = [out[j], out[i]]
  return out
}

/** Pone `id` en la posición que ocupa `overId` (arrastrar y soltar); los demás se corren. */
export function placeTracked(tracked: string[], id: string, overId: string): string[] {
  const from = tracked.indexOf(id), to = tracked.indexOf(overId)
  if (from < 0 || to < 0 || from === to) return tracked
  const out = [...tracked]
  out.splice(to, 0, out.splice(from, 1)[0])
  return out
}

/** Omitido en el cálculo de tiradas: lo marcaste tú o se detectó como sorteo/invitación (`autoSkip`) y no lo volviste a contar. */
export const isSkipped = (e: GameEvent, skipped?: Record<string, boolean>) => skipped?.[e.id] ?? autoSkip(e)
/** Omitido solo por la detección automática (para explicarlo en la ventana del evento). */
export const autoSkipped = (e: GameEvent, skipped?: Record<string, boolean>) => skipped?.[e.id] === undefined && autoSkip(e)

export interface PullPlan { total: number; items: GameEvent[] }

/**
 * Tiradas que aún puedes sumar antes de que termine `banner`: eventos del mismo juego sin completar,
 * sin terminar y que empiezan antes del fin del banner. Juegos que detallan sus recompensas (HoYoverse) o parte de ellas (`partialPulls`: un mínimo).
 */
export function pullsBefore(banner: GameEvent, state: { events: GameEvent[]; done: Record<string, boolean>; skipped?: Record<string, boolean> }, game: Game | undefined, now: number): PullPlan | null {
  if (banner.kind !== 'banner' || !game?.api || !(detailsPulls(game) || partialPulls(game)) || eventStatus(banner, now) === 'ended') return null
  const end = +new Date(banner.end)
  const items = state.events
    .filter(e => e.gameId === banner.gameId && e.kind !== 'banner' && e.pulls > 0 && !state.done[e.id] && !isSkipped(e, state.skipped) && eventStatus(e, now) !== 'ended' && +new Date(e.start) < end)
    .sort((a, b) => +new Date(a.end) - +new Date(b.end))
  return { total: Math.round(items.reduce((n, e) => n + e.pulls, 0) * 10) / 10, items }
}
