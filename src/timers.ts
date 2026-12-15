import type { AppState, Game, Timer } from './types'

const HOUR = 3_600_000
const DAY = 24 * HOUR

/** Paso de los repetidos de duración fija (ms); los mensuales van aparte (cada mes mide distinto). */
function stepOf(tm: Timer): number | undefined {
  const n = Math.max(1, Math.round(tm.every ?? 1))
  return tm.repeat === 'daily' ? DAY : tm.repeat === 'weekly' ? 7 * DAY : tm.repeat === 'hours' ? n * HOUR : tm.repeat === 'days' ? n * DAY : undefined
}

/** El día `day` del mes `m` (desde el ancla), sin pasarse del último día del mes (31 → 30 de abril, 28/29 de febrero). Hora local. */
function monthAt(anchor: Date, add: number): number {
  const y = anchor.getFullYear(), m = anchor.getMonth() + add
  const last = new Date(y, m + 1, 0).getDate()
  return new Date(y, m, Math.min(anchor.getDate(), last), anchor.getHours(), anchor.getMinutes()).getTime()
}

/**
 * Próximo vencimiento: el primero después de `now` (en 'once', la fecha aunque ya haya pasado; en 'none', ninguno).
 * Antes del ancla, el ancla.
 */
export function nextDue(tm: Timer, now: number): number | undefined {
  if (tm.repeat === 'none') return undefined
  const a = +new Date(tm.at)
  if (!Number.isFinite(a)) return undefined
  if (tm.repeat === 'once' || now < a) return a
  if (tm.repeat === 'monthly') {
    const anchor = new Date(a)
    let k = Math.max(0, (new Date(now).getFullYear() - anchor.getFullYear()) * 12 + new Date(now).getMonth() - anchor.getMonth() - 1)
    while (monthAt(anchor, k) <= now) k++
    return monthAt(anchor, k)
  }
  const step = stepOf(tm)!
  return a + (Math.floor((now - a) / step) + 1) * step
}

/** Hecho en la vuelta actual (los repetidos vuelven a estar pendientes al pasar su vencimiento). */
export function isDone(tm: Timer, now: number): boolean {
  if (tm.done === undefined) return false
  if (tm.repeat === 'once' || tm.repeat === 'none') return true
  const due = nextDue(tm, now)
  return due !== undefined && tm.done >= due
}

/** Valor de `done` al marcarlo como hecho ahora. */
export const doneValue = (tm: Timer, now: number) => (tm.repeat === 'once' || tm.repeat === 'none' ? now : nextDue(tm, now) ?? now)

/** Vencido: una sola vez y ya pasó sin marcarlo. */
export const isOverdue = (tm: Timer, now: number) => tm.repeat === 'once' && !isDone(tm, now) && +new Date(tm.at) <= now

/** Pendientes primero (por vencimiento; los vencidos arriba); los "sin fecha" después; lo hecho al final. */
export function sortTimers(list: Timer[], now: number): Timer[] {
  const rank = (tm: Timer) => (isDone(tm, now) ? 2 : tm.repeat === 'none' ? 1 : 0)
  return [...list].sort((a, b) => rank(a) - rank(b) || (nextDue(a, now) ?? Infinity) - (nextDue(b, now) ?? Infinity) || a.created - b.created)
}

/** Grupo propio ("juego" que no es un gacha) creado por el usuario: va en `customGames`, nunca en el catálogo de juegos a seguir. */
export const isCustomGame = (g: Game) => g.id.startsWith('custom-')

export function makeGroup(name: string, color: string): Game {
  const clean = name.trim().slice(0, 40)
  return {
    id: `custom-${Date.now().toString(36)}${Math.random().toString(36).slice(2, 6)}`,
    name: clean,
    short: clean.slice(0, 14),
    publisher: '',
    color,
    color2: color,
    patchCycleDays: 0,
    wiki: { host: '', q: '' },
  }
}

export const newTimerId = () => `tm-${Date.now().toString(36)}${Math.random().toString(36).slice(2, 6)}`

/** Avisos de los temporizadores (notify.ts): uno por vencimiento pendiente, en el momento en que toca. */
export function timerAlerts(state: AppState, now: number, gameName: (id: string) => string | undefined) {
  const out: { key: string; title: string; body: string; at: number; end: number }[] = []
  for (const tm of state.timers ?? []) {
    if (isDone(tm, now)) continue
    const due = nextDue(tm, now)
    if (due === undefined) continue
    const g = tm.group ? gameName(tm.group) : undefined
    out.push({ key: `timer:${tm.id}:${due}`, title: `⏰ ${g ? `${g} · ` : ''}${tm.title}`, body: tm.note ?? '', at: due, end: due + 12 * HOUR })
  }
  return out
}
