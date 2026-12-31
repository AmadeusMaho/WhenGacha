/**
 * Los dos modos de la skin Magia Exedra (3 dic 2026, idea del dueño: "la única skin con dos modos"):
 *  - "girl" (chica mágica, por defecto): skin clara, blanco de cristal, el rosa de Madoka, lazos y Soul Gems.
 *  - "witch" (bruja): negro con los colores ácidos de Gekidan Inu Curry, letra gótica, runas de bruja y lunares; ver exedra.css "BRUJA".
 * Se elige en el menú de skins (SkinPicker.tsx, el interruptor Soul Gem / Grief Seed), se guarda en el navegador
 * (`whengacha:ex-mode`) y marca <html data-ex-witch>. Los fondos de cada modo están en skins.ts (EXEDRA_WITCH).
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

// La cinta de runas bajo la cabecera (modo bruja) avanza exactamente lo que mide una vuelta de su frase, para que el bucle empalme sin salto
// (exedra.css, w-runes). Se mide con la fuente de runas ya cargada, con el mismo tamaño y espaciado que la cinta.
const RUNE_PERIOD = 'PUELLA MAGI · WALPURGISNACHT · DIE HEXE · KYUBEY · GRIEF SEED · SOUL GEM · MITAKIHARA · '
function measureRunes() {
  // Sin la hoja de Magia Exedra (que declara la fuente; se carga bajo demanda, skins.ts) no hay cara que medir: se mide al ponerse la skin.
  void document.fonts.load('9px "Witch Runes"').then(faces => {
    if (!faces.length) return
    const s = document.createElement('span')
    s.textContent = RUNE_PERIOD
    s.style.cssText = 'position:absolute;visibility:hidden;white-space:nowrap;font:9px/14px "Witch Runes",fantasy;letter-spacing:.3em'
    document.body.append(s)
    const w = s.getBoundingClientRect().width
    s.remove()
    if (w > 0) root.style.setProperty('--w-runes-period', `${w}px`)
  }, () => {})
}
if (mode === 'witch') queueMicrotask(measureRunes)
// `data-skin="exedra"` llega cuando su hoja ya está cargada (skins.ts): entonces se puede medir.
new MutationObserver(() => { if (mode === 'witch' && root.dataset.skin === 'exedra') measureRunes() }).observe(root, { attributes: true, attributeFilter: ['data-skin'] })

function apply(v: ExMode) {
  try { localStorage.setItem(KEY, v) } catch { /* sin localStorage: vale para esta visita */ }
  if (v === mode) return
  mode = v
  root.toggleAttribute('data-ex-witch', v === 'witch')
  if (v === 'witch') measureRunes()
  listeners.forEach(l => l())
}

/** Cambio de modo: con transformación y guardado. */
export function setExMode(v: ExMode) {
  if (running) { if (running.to === v) return; running.cancel(); running = null }
  if (v === mode) { apply(v); return }
  const reduce = matchMedia('(prefers-reduced-motion: reduce)').matches
  if (reduce || root.dataset.skin !== 'exedra') { apply(v); return }
  preloadTransform()
  const r = { to: v, cancel: () => false }
  r.cancel = playTransform(v, () => { apply(v); if (running === r) setTimeout(() => { if (running === r) running = null }, 2200) })
  running = r
}
