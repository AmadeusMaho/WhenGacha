import { useEffect, useRef } from 'react'
import { drawGem, gemImage, type GemKind } from './gemRender'

/**
 * Una gema de Magia Exedra girando en volumen (gemRender.ts) en un <canvas> del tamaño de su caja. La usan el reproductor y el interruptor de
 * modo (4 dic 2026).
 *  - `spin`: se balancea girando sobre su eje (ciclos por segundo; ±26°: más allá la imagen, que es solo la vista de frente, se estira en
 *    los cantos); 0 = quieta, un poco girada para que se note el volumen.
 *  - `corrupt`: 0–1, cuánto se enturbia (la Soul Gem se llena de negro). Los cambios se animan (≈1,2 s), como en la serie.
 *  - `light`: 0–1, resplandor (el reproductor lo sube con el volumen).
 * Solo se redibuja mientras gira, se enturbia o cambia la luz; con "reducir movimiento", quieta (pero sí se enturbia, sin animar).
 */
export default function GemSpin({ kind, w, h, spin = 0, corrupt = 0, light = 0, className }: { kind: GemKind; w: number; h: number; spin?: number; corrupt?: number; light?: number; className?: string }) {
  const ref = useRef<HTMLCanvasElement>(null)
  const st = useRef({ phase: -.8, c: corrupt, l: light })
  const want = useRef({ spin, corrupt, light })
  want.current = { spin, corrupt, light }
  const restart = useRef<() => void>(undefined)
  useEffect(() => {
    const cv = ref.current
    if (!cv) return
    const reduce = matchMedia('(prefers-reduced-motion: reduce)').matches
    const dpr = Math.min(devicePixelRatio || 1, 2)
    cv.width = Math.round(w * dpr); cv.height = Math.round(h * dpr)
    const ctx = cv.getContext('2d')!
    let raf = 0, last = performance.now(), t = 0, alive = true
    const paint = () => { ctx.clearRect(0, 0, cv.width, cv.height); return drawGem(ctx, kind, cv.width, cv.height, .46 * Math.sin(st.current.phase), st.current.c, t, st.current.l) }
    const tick = (now: number) => {
      if (!alive) return
      const dt = Math.min(.05, (now - last) / 1000); last = now; t += dt
      const s = st.current, g = want.current
      if (!reduce) s.phase += g.spin * Math.PI * 2 * dt
      s.c += reduce ? g.corrupt - s.c : (g.corrupt - s.c) * Math.min(1, dt * 2.6)
      s.l += (g.light - s.l) * Math.min(1, dt * 8)
      const ok = paint()
      // Sigue mientras haya algo que mover (o la imagen no haya cargado aún); si no, se para hasta el próximo cambio de props.
      const busy = !ok || (!reduce && g.spin > 0) || Math.abs(g.corrupt - s.c) > .004 || Math.abs(g.light - s.l) > .004 || (s.c > .01 && !reduce)
      if (busy) raf = requestAnimationFrame(tick)
      else raf = 0
    }
    restart.current = () => { if (!raf && alive) { last = performance.now(); raf = requestAnimationFrame(tick) } }
    const img = gemImage(kind)
    if (!img.complete) img.addEventListener('load', () => restart.current?.(), { once: true })
    raf = requestAnimationFrame(tick)
    return () => { alive = false; cancelAnimationFrame(raf); restart.current = undefined }
  }, [kind, w, h])
  useEffect(() => { restart.current?.() }, [spin, corrupt, light])
  return <canvas ref={ref} className={className} style={{ width: w, height: h }} aria-hidden />
}
