/**
 * Fondos animados: en movimiento o estáticos (13 nov 2026, el dueño: "en móvil consume bastante"). Selector en el menú de skins
 * (SkinPicker.tsx), solo con una skin que tenga fondos; se guarda en el navegador (`whengacha:live-mode`).
 * - "auto" (por defecto): en móvil (táctil o ≤ 700 px), estáticos; en escritorio, en movimiento salvo con ahorro de datos (ver compute).
 * - "on": siempre en movimiento. "off": siempre estáticos.
 * Con "reducir movimiento" del sistema, siempre estáticos.
 * Estático = el fotograma fijo de cada fondo (su póster, ~45 KB): no se descarga el vídeo.
 */
export type LiveMode = 'auto' | 'on' | 'off'
type Conn = EventTarget & { saveData?: boolean }

const KEY = 'whengacha:live-mode'
const conn = () => (navigator as Navigator & { connection?: Conn }).connection
const reduced = matchMedia('(prefers-reduced-motion: reduce)')
const mobile = matchMedia('(hover: none) and (pointer: coarse), (max-width: 700px)')

let mode: LiveMode = (() => { try { const v = localStorage.getItem(KEY); return v === 'on' || v === 'off' ? v : 'auto' } catch { return 'auto' } })()
const listeners = new Set<() => void>()
const emit = () => { snap = compute(); listeners.forEach(l => l()) }

// "auto" (28 nov 2026, el dueño): en móvil, siempre estático (ahorra batería y datos); en escritorio, siempre en movimiento salvo con ahorro de
// datos. Antes en escritorio también miraba la conexión, y Chrome estima `effectiveType` por la latencia medida: con wifi a veces decía "3g" y
// el fondo se paraba solo a mitad de la visita. Un vídeo de 960 px a 24 fps se decodifica por hardware: en PC apenas gasta.
function compute(): { mode: LiveMode; animated: boolean } {
  if (reduced.matches) return { mode, animated: false }
  if (mode !== 'auto') return { mode, animated: mode === 'on' }
  if (mobile.matches) return { mode, animated: false }
  return { mode, animated: !conn()?.saveData }
}
let snap = compute()

conn()?.addEventListener?.('change', emit)
reduced.addEventListener('change', emit)
mobile.addEventListener('change', emit)

export const liveState = () => snap
export const subscribeLive = (l: () => void) => { listeners.add(l); return () => { listeners.delete(l) } }
export function setLiveMode(v: LiveMode) {
  mode = v
  try { localStorage.setItem(KEY, v) } catch { /* sin localStorage: vale para esta visita */ }
  emit()
}
