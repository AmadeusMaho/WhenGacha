/**
 * Rendimiento (7 dic 2026): llegaban avisos de que en móviles de gama media/baja el scroll iba a tirones aunque los fondos estuvieran quietos
 * (modo "auto" de liveMode.ts). La causa no eran los vídeos sino el coste por fotograma del resto de la página: `backdrop-filter: blur()` en
 * ~140 elementos (sobre un fondo fijo, se rehace en CADA fotograma del scroll), `will-change` en ~175 botones y tarjetas (una capa de GPU cada
 * uno), el parallax del fondo por JS y cientos de animaciones de entrada a la vez.
 *
 * Para todos, sin cambiar nada de lo que se ve (regla del dueño): sin esos will-change, parallax por CSS en la GPU, filtro del fondo pintado
 * una sola vez (App.css, .wall-pan), tarjetas fuera de pantalla sin dibujar y sin animación de entrada (abajo, en este archivo).
 *
 * `html.lite` (lite.css): solo en gama muy baja (≤ 2 GB o ≤ 2 núcleos) o en un equipo que no aguanta la página (se mide el scroll: si va de
 * forma sostenida a menos de ~24 fps, se activa y se recuerda en el navegador). Este sí cambia algo el aspecto: sin desenfoque de fondo
 * (paneles más opacos), sin parallax, sin animaciones de entrada ni adornos en bucle. No toca los fondos animados de las skins.
 *
 * El botón "Modo lite" de Ajustes (Views.tsx) lo fuerza encendido o apagado: localStorage `whengacha:perf` = 'lite' | 'full' (sin valor: automático).
 */
type Nav = Navigator & { deviceMemory?: number }

const nav = navigator as Nav
const FORCE_KEY = 'whengacha:perf'
const SLOW_KEY = 'whengacha:perf-slow' // el equipo no aguantó la página: modo ligero en las siguientes visitas
const store = {
  get: (k: string) => { try { return localStorage.getItem(k) } catch { return null } },
  set: (k: string, v: string) => { try { localStorage.setItem(k, v) } catch { /* solo esta visita */ } },
}
const forced = store.get(FORCE_KEY)

function compute(): boolean {
  if (forced === 'full') return false
  if (forced === 'lite' || forced === 'max') return true
  const mem = nav.deviceMemory, cores = nav.hardwareConcurrency || 8
  return store.get(SLOW_KEY) === '1' || (mem !== undefined && mem <= 2) || cores <= 2
}

let lite = compute()
document.documentElement.classList.toggle('lite', lite)

const listeners = new Set<() => void>()
function setClass() { document.documentElement.classList.toggle('lite', lite); listeners.forEach(l => l()) }

export const isLite = () => lite
export const subscribeLite = (l: () => void) => { listeners.add(l); return () => { listeners.delete(l) } }
/** Botón "Modo lite" de Ajustes (Views.tsx): la elección queda guardada y manda sobre la detección automática. */
export function setLite(on: boolean) {
  store.set(FORCE_KEY, on ? 'lite' : 'full')
  lite = on
  setClass()
}
/** ¿El parallax del fondo lo hace CSS (App.css) o no hay (modo ligero)? Si no, Timeline.tsx lo hace por JS. */
export const cssParallax = () => lite || CSS.supports('animation-timeline: scroll()')

/* --- Animaciones de entrada solo de lo que se ve ---
   Las tarjetas entran escalonadas (cardIn, App.css). Las que se montan fuera de pantalla terminaban su animación antes de que nadie llegara a
   verlas, pero el equipo la calculaba igual: cientos a la vez al abrir una pestaña. A las que nacen fuera de pantalla (con margen de media
   pantalla: lo de arriba aún puede cambiar de alto al llegar los datos) se les quita antes del primer fotograma (MutationObserver corre antes
   de pintar), así que lo que se ve es idéntico. */
const CARDS = '.ecard, .bcard, .gcard, .pick, .psec, .gsec, .stats div'
function trim(nodes: Iterable<Node>) {
  if (lite) return // lite.css ya las quita todas
  const vh = innerHeight * 1.5
  for (const n of nodes) {
    if (!(n instanceof HTMLElement)) continue
    const els = n.matches(CARDS) ? [n] : []
    els.push(...n.querySelectorAll<HTMLElement>(CARDS))
    for (const el of els) if (el.getBoundingClientRect().top > vh) el.style.animation = 'none'
  }
}
new MutationObserver(recs => { for (const r of recs) trim(r.addedNodes) })
  .observe(document.getElementById('root') ?? document.body, { childList: true, subtree: true })

/* --- ¿Aguanta la página? ---
   Mientras se hace scroll se cuentan los fotogramas. Si va de forma sostenida por debajo de ~24 fps (más de la mitad de los fotogramas pasan
   de 42 ms en al menos 3 s de scroll), se pasa al modo ligero y se recuerda. Solo en modo automático; una vez decidido, deja de medir. */
if (!lite && !forced) {
  let frames = 0, slowFrames = 0, last = 0, raf = 0, idle = 0, scrolling = 0
  const tick = (t: number) => {
    if (last) { const d = t - last; frames++; if (d > 42) slowFrames++; scrolling += Math.min(d, 100) }
    last = t
    raf = requestAnimationFrame(tick)
  }
  const check = () => {
    if (scrolling < 3000 || frames < 40) return
    removeEventListener('scroll', onScroll)
    if (store.get(FORCE_KEY)) return // entretanto se eligió a mano en Ajustes: manda eso
    if (slowFrames / frames > 0.5) { store.set(SLOW_KEY, '1'); lite = true; setClass() }
  }
  const onScroll = () => {
    if (document.hidden) return
    if (!raf) raf = requestAnimationFrame(tick)
    clearTimeout(idle)
    idle = window.setTimeout(() => { cancelAnimationFrame(raf); raf = 0; last = 0; check() }, 150)
  }
  addEventListener('scroll', onScroll, { passive: true })
}
