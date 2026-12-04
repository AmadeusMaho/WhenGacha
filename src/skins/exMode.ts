/**
 * Los dos modos de la skin Magia Exedra (3 dic 2026, idea del dueño: "la única skin con dos modos"):
 *  - "girl" (chica mágica, por defecto): skin clara, blanco de cristal, el rosa de Madoka, lazos y Soul Gems.
 *  - "witch" (bruja): negro con los colores ácidos de Gekidan Inu Curry, letra gótica, runas de bruja y lunares; ver exedra.css "BRUJA".
 * Con Premium se elige en el menú de skins (SkinPicker.tsx, el interruptor Soul Gem / Grief Seed), se guarda en el navegador
 * (`whengacha:ex-mode`) y marca <html data-ex-witch>. Los fondos de cada modo están en skins.ts (EXEDRA_WITCH).
 *
 * VISTA PREVIA (sin Premium, 4 dic 2026): el modo no se puede elegir (para que la vista previa no sirva de skin gratis); cambia solo cada 15 s,
 * empezando por chica mágica (que se pone sin animación: `previewExModeNow`), sin guardarse. Al acabar la vista previa, `endExPreview` corta la transformación en curso y
 * vuelve al modo guardado sin animación.
 *
 * Al cambiar de modo se ve la TRANSFORMACIÓN (exTransform.ts, 3,65 s en un canvas): el cambio real ocurre a 1,5 s, con la pantalla tapada.
 * Sin animaciones (prefers-reduced-motion) o fuera de la skin, el cambio es inmediato.
 */
import { playTransform, preloadTransform } from './exTransform'

export type ExMode = 'girl' | 'witch'
const root = document.documentElement
const KEY = 'whengacha:ex-mode'
const stored = (): ExMode => { try { return localStorage.getItem(KEY) === 'witch' ? 'witch' : 'girl' } catch { return 'girl' } }
let mode: ExMode = stored()
root.toggleAttribute('data-ex-witch', mode === 'witch')
const listeners = new Set<() => void>()
// Transformación en curso: su función para cortarla y el modo al que va.
let running: { cancel: () => boolean; to: ExMode } | null = null

export const exMode = () => mode
export const subscribeExMode = (l: () => void) => { listeners.add(l); return () => { listeners.delete(l) } }

function apply(v: ExMode, save: boolean) {
  if (save) try { localStorage.setItem(KEY, v) } catch { /* sin localStorage: vale para esta visita */ }
  if (v === mode) return
  mode = v
  root.toggleAttribute('data-ex-witch', v === 'witch')
  listeners.forEach(l => l())
}

function change(v: ExMode, save: boolean) {
  if (running) { if (running.to === v) return; running.cancel(); running = null }
  if (v === mode) { if (save) apply(v, true); return }
  const reduce = matchMedia('(prefers-reduced-motion: reduce)').matches
  if (reduce || root.dataset.skin !== 'exedra') { apply(v, save); return }
  preloadTransform()
  const r = { to: v, cancel: () => false }
  r.cancel = playTransform(v, () => { apply(v, save); if (running === r) setTimeout(() => { if (running === r) running = null }, 2200) })
  running = r
}

/** Cambio elegido por quien tiene Premium: con transformación y guardado. */
export const setExMode = (v: ExMode) => change(v, true)
/** Cambio automático de la vista previa: con transformación, sin guardar. */
export const previewExMode = (v: ExMode) => change(v, false)
/** Al abrir la vista previa: el modo de partida (chica mágica) sin animación ni guardar. */
export function previewExModeNow(v: ExMode) { running?.cancel(); running = null; apply(v, false) }
/** Fin de la vista previa: corta la transformación y vuelve al modo guardado, sin animación. */
export function endExPreview() {
  running?.cancel(); running = null
  apply(stored(), false)
}
