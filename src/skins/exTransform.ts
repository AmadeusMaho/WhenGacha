/**
 * La TRANSFORMACIÓN de la skin Magia Exedra (4 dic 2026; sustituye a la de capas de CSS del 3 dic, que el dueño veía "como de Flash": plana,
 * con un destello blanco). Se dibuja en un <canvas> a pantalla completa, con luz aditiva, humo y trozos de verdad:
 *  - Hacia BRUJA: sobre la página cae una penumbra violeta; la Soul Gem aparece con su halo rosa, el humo de la desesperación entra en espiral
 *    hacia ella, se enturbia, tiembla y se agrieta (grietas ramificadas, distintas cada vez, recortadas a la forma de la gema) con luz magenta.
 *    Estalla: la propia gema se parte en trozos (recortes de su imagen) que salen girando con chispas y una onda magenta, y la penumbra se
 *    cierra del todo. Ahí cambia el modo. Sube la Grief Seed girando, con la Doppel de Madoka detrás y un anillo de runas. Al final la
 *    barrera se abre en un círculo de bordes suaves desde el centro y deja ver la página nueva; quedan unas motas magenta subiendo.
 *  - Hacia CHICA MÁGICA: la Grief Seed en la penumbra se agrieta con luz rosa, con rayos que giran detrás y destellos que acuden a ella.
 *    Estalla en trozos y la luz crece desde el centro hasta cubrirlo todo (un degradado blanco rosado con rayos, no un destello plano). Ahí
 *    cambia el modo. La luz se reúne en la Soul Gem, que aparece con un anillo, y caen plumas blancas; la luz se abre desde el centro y las
 *    plumas siguen cayendo sobre la página un momento.
 * 3,65 s en total; el modo cambia a 1,5 s, con la pantalla tapada, y la gema nueva sale a 1,8 s. Hacia bruja, una viñeta se cierra y late. Devuelve una función para cortarla (al acabar la vista previa).
 *
 * Fluidez (4 dic 2026, el dueño notaba tirones): todo lo caro se dibuja UNA vez fuera de pantalla y luego solo se copia (gemas teñidas,
 * cada trozo ya recortado, el anillo de runas con su brillo, las plumas, los degradados de la penumbra); nada de `shadowBlur` por fotograma
 * (los brillos son trazos dobles o manchas precalculadas); el canvas va a la resolución de la pantalla como mucho ×1,25; las imágenes se
 * preparan antes del primer fotograma.
 */
import { drawGem } from './gemRender'

export type TfMode = 'girl' | 'witch'

// T_TO: la gema nueva empieza a aparecer 0,3 s DESPUÉS del cambio de modo: en ese rato la página se rehace entera (otro estilo, otros fondos,
// otra canción) y puede haber algún fotograma lento; con la pantalla tapada y casi quieta no se nota (antes se veían tirones ahí).
const T_SHATTER = 1.1, T_COVER = 1.45, T_SWAP = 1.5, T_TO = 1.8, T_REVEAL = 2.6, T_OPEN = 3.45, T_END = 3.65
const RUNES = 'PUELLA MAGI · DIE HEXE · WALPURGISNACHT · '
export const SOUL = '/skins/exedra/soulgem.webp', SEED = '/skins/exedra/griefseed.webp'
const DOPPEL = '/skins/exedra/w-doppel.webp'
// Punto del golpe y radio de la parte "de cristal" de cada imagen (fracciones de su alto): donde nacen las grietas y los trozos.
// La Grief Seed (la de Gertrud): el orbe ocupa todo el ancho a un 44 % del alto.
const CORE: Record<string, { x: number; y: number; r: number }> = { [SOUL]: { x: .5, y: .4, r: .22 }, [SEED]: { x: .5, y: .44, r: .2 } }

const clamp01 = (x: number) => x < 0 ? 0 : x > 1 ? 1 : x
const seg = (t: number, a: number, b: number) => clamp01((t - a) / (b - a))
const out3 = (x: number) => 1 - (1 - x) ** 3
const in3 = (x: number) => x * x * x
const inOut = (x: number) => x < .5 ? 4 * x * x * x : 1 - (-2 * x + 2) ** 3 / 2
const outBack = (x: number) => 1 + 2.4 * (x - 1) ** 3 + 1.4 * (x - 1) ** 2
const rand = (a: number, b: number) => a + Math.random() * (b - a)

type Imgs = { soul: HTMLImageElement; seed: HTMLImageElement; doppel: HTMLImageElement }
let imgs: Imgs | null = null
const img = (src: string) => { const i = new Image(); i.decoding = 'async'; i.src = src; return i }
/** Carga las tres imágenes (la skin lo llama al cambiar de modo; casi siempre ya están en caché por el reproductor y las barras). */
export function preloadTransform(): Imgs {
  return imgs ??= { soul: img(SOUL), seed: img(SEED), doppel: img(DOPPEL) }
}

function canvas(w: number, h: number) { const c = document.createElement('canvas'); c.width = Math.max(1, Math.ceil(w)); c.height = Math.max(1, Math.ceil(h)); return c }
/** Mancha de luz o de humo redonda (se dibuja escalada). */
function blob(rgb: string, core = .3) {
  const c = canvas(128, 128), x = c.getContext('2d')!
  const g = x.createRadialGradient(64, 64, 0, 64, 64, 64)
  g.addColorStop(0, `rgba(${rgb},1)`); g.addColorStop(core, `rgba(${rgb},.5)`); g.addColorStop(1, `rgba(${rgb},0)`)
  x.fillStyle = g; x.fillRect(0, 0, 128, 128); return c
}
/** La imagen encajada (sin deformar) en una caja de w × h, a ×2 para que se vea nítida, y opcionalmente teñida por encima. */
function sprite(i: HTMLImageElement, w: number, h: number, tint?: string) {
  const c = canvas(w * 2, h * 2), x = c.getContext('2d')!
  if (i.complete && i.naturalWidth) {
    const k = Math.min(c.width / i.naturalWidth, c.height / i.naturalHeight), dw = i.naturalWidth * k, dh = i.naturalHeight * k
    x.drawImage(i, (c.width - dw) / 2, (c.height - dh) / 2, dw, dh)
  }
  if (tint) { x.globalCompositeOperation = 'source-atop'; x.fillStyle = tint; x.fillRect(0, 0, c.width, c.height) }
  return c
}
/** Grietas ramificadas desde el golpe (al azar: cada transformación se rompe distinto). `t0`: en qué punto del avance empieza cada rama. */
type Crack = { pts: [number, number][]; t0: number; w: number }
function cracks(ox: number, oy: number, R: number): Crack[] {
  const out: Crack[] = []
  const grow = (x: number, y: number, a: number, steps: number, len: number, t0: number, w: number, depth: number) => {
    const pts: [number, number][] = [[x, y]]
    for (let i = 0; i < steps; i++) {
      a += rand(-.45, .45); x += Math.cos(a) * len * rand(.7, 1.2); y += Math.sin(a) * len * rand(.7, 1.2); pts.push([x, y])
      if (depth < 2 && Math.random() < .32) grow(x, y, a + (Math.random() < .5 ? -1 : 1) * rand(.6, 1.2), Math.ceil(steps * .5), len * .75, t0 + (i + 1) / steps * .55, w * .6, depth + 1)
    }
    out.push({ pts, t0, w })
  }
  const n = 6
  for (let i = 0; i < n; i++) grow(ox, oy, (i + rand(-.3, .3)) / n * Math.PI * 2, 8, R / 7, 0, 1, 0)
  return out
}
/** Pluma blanca con el borde rosado y su cañón, con una sombra suave: se dibuja una vez y luego se copia girada. */
function feather() {
  const L = 44, c = canvas(L + 16, L + 16), x = c.getContext('2d')!
  x.translate(c.width / 2, c.height / 2)
  const fg = x.createLinearGradient(-L * .3, 0, L * .3, 0); fg.addColorStop(0, '#fff'); fg.addColorStop(1, '#ffd0e2')
  x.fillStyle = fg; x.shadowColor = 'rgba(184,40,95,.35)'; x.shadowBlur = 6
  x.beginPath(); x.moveTo(0, -L / 2); x.quadraticCurveTo(L * .34, -L * .12, 0, L / 2); x.quadraticCurveTo(-L * .34, -L * .12, 0, -L / 2); x.fill()
  x.shadowBlur = 0; x.strokeStyle = 'rgba(214,120,160,.8)'; x.lineWidth = 1
  x.beginPath(); x.moveTo(0, -L / 2 + 2); x.lineTo(0, L / 2 + 4); x.stroke()
  return c
}
/** El anillo de runas con su brillo (shadowBlur aquí sí: una sola vez). */
function runeRing(rr: number) {
  const S = Math.ceil(rr * 2 + 60), c = canvas(S, S), x = c.getContext('2d')!
  x.translate(S / 2, S / 2)
  x.strokeStyle = 'rgba(255,79,163,.55)'; x.lineWidth = 1.2
  x.beginPath(); x.arc(0, 0, rr - 14, 0, Math.PI * 2); x.stroke()
  x.beginPath(); x.arc(0, 0, rr + 12, 0, Math.PI * 2); x.stroke()
  x.fillStyle = '#ff6fb2'; x.shadowColor = '#ff4fa3'; x.shadowBlur = 10
  x.font = '15px "Witch Runes", fantasy'; x.textAlign = 'center'; x.textBaseline = 'middle'
  const txt = RUNES.repeat(2), step = Math.PI * 2 / txt.length
  for (let i = 0; i < txt.length; i++) { x.save(); x.rotate(i * step); x.translate(0, -rr); x.fillText(txt[i], 0, 0); x.restore() }
  return c
}
/** Rayos de luz suaves (difuminados una vez, de largos y anchos distintos) que salen del centro: se copian girando. */
function rays(R: number) {
  const S = Math.ceil(R * 2), c = canvas(S, S), x = c.getContext('2d')!
  x.translate(S / 2, S / 2); x.filter = 'blur(10px)'
  for (let i = 0; i < 18; i++) {
    const a = (i + rand(-.25, .25)) / 18 * Math.PI * 2, w = rand(.04, .11), r = R * rand(.55, .95)
    const g = x.createRadialGradient(0, 0, 0, 0, 0, r)
    g.addColorStop(0, 'rgba(255,230,242,.85)'); g.addColorStop(.35, 'rgba(255,190,220,.4)'); g.addColorStop(1, 'rgba(255,170,205,0)')
    x.fillStyle = g; x.beginPath(); x.moveTo(0, 0); x.arc(0, 0, r, a - w, a + w); x.closePath(); x.fill()
  }
  return c
}
/** Grano de película (ruido de 256 px que se repite con un desplazamiento distinto en cada fotograma): quita el aspecto de degradado liso. */
function grain() {
  const c = canvas(256, 256), x = c.getContext('2d')!, d = x.createImageData(256, 256)
  for (let i = 0; i < d.data.length; i += 4) { const v = Math.random() * 255; d.data[i] = d.data[i + 1] = d.data[i + 2] = v; d.data[i + 3] = 255 }
  x.putImageData(d, 0, 0); return c
}
/** Círculo con brillo: un trazo ancho y tenue debajo de uno fino (en lugar de shadowBlur, que es caro en cada fotograma). */
function glowRing(ctx: CanvasRenderingContext2D, x: number, y: number, rx: number, ry: number, color: string, w: number, a: number) {
  ctx.strokeStyle = color
  ctx.globalAlpha = a * .25; ctx.lineWidth = w * 4; ctx.beginPath(); ctx.ellipse(x, y, rx, ry, 0, 0, Math.PI * 2); ctx.stroke()
  ctx.globalAlpha = a; ctx.lineWidth = w; ctx.stroke()
}

type P = { x: number; y: number; vx: number; vy: number; age: number; life: number; size: number; rot: number; vr: number; k: number }
type Shard = P & { c: HTMLCanvasElement; ax: number; ay: number }
type Sprites = { from: HTMLCanvasElement; fromTint: HTMLCanvasElement; dest: HTMLCanvasElement; crack: HTMLCanvasElement; ring: HTMLCanvasElement | null; feather: HTMLCanvasElement | null; rays: HTMLCanvasElement | null; grain: HTMLCanvasElement }

export function playTransform(to: TfMode, swap: () => void): () => boolean {
  const witch = to === 'witch'
  const im = preloadTransform()
  const cv = document.createElement('canvas')
  cv.className = 'ex-tf'
  cv.setAttribute('aria-hidden', 'true')
  document.body.append(cv)
  const ctx = cv.getContext('2d')!
  let W = 0, H = 0, dpr = 1, cx = 0, cy = 0, diag = 0
  let veilG: CanvasGradient | null = null
  const resize = () => {
    dpr = Math.min(devicePixelRatio || 1, 1.25); W = innerWidth; H = innerHeight; cx = W / 2; cy = H * .48; diag = Math.hypot(W, H)
    cv.width = Math.round(W * dpr); cv.height = Math.round(H * dpr)
    veilG = ctx.createRadialGradient(cx, cy, 0, cx, cy, diag * .6)
    veilG.addColorStop(0, witch ? 'rgb(70,12,52)' : 'rgb(54,14,40)'); veilG.addColorStop(.55, 'rgb(20,5,17)'); veilG.addColorStop(1, 'rgb(6,2,6)')
  }
  resize()
  addEventListener('resize', resize)

  // Tamaño de la gema: alto G (entre 170 y 280 px), caja de 2/3 de ancho.
  const G = Math.max(170, Math.min(280, innerHeight * .34, innerWidth * .5)), GW = G * 2 / 3
  const fromSrc = witch ? SOUL : SEED
  const from = witch ? im.soul : im.seed, dest = witch ? im.seed : im.soul
  const core = CORE[fromSrc]
  // En coordenadas del sprite (×2): golpe y radio.
  const OX = GW * 2 * core.x, OY = G * 2 * core.y, OR = G * 2 * core.r
  let S: Sprites | null = null
  const build = () => S ??= {
    from: sprite(from, GW, G),
    // Hacia bruja la gema se enturbia; hacia chica mágica la semilla se llena de luz rosa.
    fromTint: sprite(from, GW, G, witch ? 'rgba(30,4,30,.68)' : 'rgba(255,170,210,.32)'),
    dest: sprite(dest, GW, G),
    crack: canvas(GW * 2, G * 2),
    ring: witch ? runeRing(G * .82) : null,
    feather: witch ? null : feather(),
    rays: witch ? null : rays(Math.min(diag * .5, G * 2.6)),
    grain: grain(),
  }
  const lines = cracks(OX, OY, OR * 1.25)
  // La gema en volumen (gemRender.ts), dibujada en cada fotograma en su lienzo: girando, enturbiándose o encendiéndose.
  // A ×1,3 (no ×2): el giro se calcula píxel a píxel y así cuesta la mitad; al ampliarlo apenas se nota.
  const gemC = canvas(GW * 1.3, G * 1.3), gemX = gemC.getContext('2d')!
  const gem = (kind: 'soul' | 'seed', angle: number, corrupt: number, light: number, fallback: HTMLCanvasElement) => {
    gemX.clearRect(0, 0, gemC.width, gemC.height)
    return drawGem(gemX, kind, gemC.width, gemC.height, angle, corrupt, lastT, light) ? gemC : fallback
  }
  const glowA = blob(witch ? '255,110,180' : '255,160,200')
  const glowB = blob(witch ? '255,79,163' : '255,235,244', .2)
  const smoke = blob(witch ? '38,6,32' : '60,14,44', .45)
  const spark = blob(witch ? '255,90,170' : '255,240,248', .15)

  const parts: P[] = [], post: P[] = []
  // Bokeh: luces desenfocadas de distintos tamaños que flotan despacio detrás de todo (dan profundidad, como una cámara con poco foco).
  const bokeh: P[] = Array.from({ length: 22 }, () => ({ x: rand(0, innerWidth), y: rand(0, innerHeight), vx: rand(-14, 14), vy: rand(-26, -6),
    age: 0, life: 1, size: rand(18, 90), rot: rand(0, Math.PI * 2), vr: rand(.6, 1.6), k: rand(.12, .32) }))
  let pattern: CanvasPattern | null = null
  let shards: Shard[] = []
  let tendrils: { a: number; curl: number; len: number; w: number; ph: number }[] = []
  let raf = 0, t0 = 0, last = 0, lastT = 0, swapped = false, dead = false, spawnAcc = 0, postAcc = 0
  const doSwap = () => { if (!swapped && !dead) { swapped = true; swap() } }

  /** Las grietas hasta el avance p, en su lienzo del tamaño del sprite, recortadas a la forma de la gema (destination-in). */
  const drawCracks = (p: number) => {
    const c = S!.crack, x = c.getContext('2d')!
    x.globalCompositeOperation = 'source-over'; x.clearRect(0, 0, c.width, c.height); x.lineCap = 'round'; x.lineJoin = 'round'
    const pass = (color: string, w: number) => {
      x.strokeStyle = color
      for (const l of lines) {
        const f = clamp01((p - l.t0) / (1 - l.t0)); if (f <= 0) continue
        const n = (l.pts.length - 1) * f, whole = Math.floor(n)
        x.lineWidth = w * (.5 + l.w * .5); x.beginPath(); x.moveTo(l.pts[0][0], l.pts[0][1])
        for (let i = 1; i <= whole; i++) x.lineTo(l.pts[i][0], l.pts[i][1])
        if (whole < l.pts.length - 1) { const [a0, a1] = l.pts[whole], [b0, b1] = l.pts[whole + 1], k = n - whole; x.lineTo(a0 + (b0 - a0) * k, a1 + (b1 - a1) * k) }
        x.stroke()
      }
    }
    pass(witch ? 'rgba(255,79,163,.35)' : 'rgba(255,170,210,.4)', 11) // resplandor
    pass('rgba(10,0,8,.75)', 4.4) // la fisura oscura
    pass(witch ? '#ffb0d8' : '#ffffff', 1.8) // la luz que sale por dentro
    x.globalCompositeOperation = 'destination-in'; x.drawImage(S!.from, 0, 0)
    return c
  }

  const shatter = () => {
    // Sectores desde el golpe: un anillo interior de triángulos y uno exterior de trapecios, con bordes irregulares. Cada trozo se recorta
    // UNA vez en su propio lienzo (con las grietas ya dibujadas encima); luego solo se copia.
    const s = S!, n = 9
    const base = canvas(s.from.width, s.from.height), bx = base.getContext('2d')!
    bx.drawImage(gemC, 0, 0, base.width, base.height); bx.globalCompositeOperation = 'lighter'; bx.drawImage(drawCracks(1), 0, 0)
    const ang = Array.from({ length: n }, (_, i) => (i + rand(-.3, .3)) / n * Math.PI * 2)
    const r1 = ang.map(() => OR * rand(.55, .9)), R2 = Math.hypot(s.from.width, s.from.height)
    const P2 = (a: number, r: number): [number, number] => [OX + Math.cos(a) * r, OY + Math.sin(a) * r]
    const polys: [number, number][][] = []
    for (let i = 0; i < n; i++) {
      const j = (i + 1) % n, a = ang[i], b = j ? ang[j] : ang[0] + Math.PI * 2
      polys.push([[OX, OY], P2(a, r1[i]), P2(b, r1[j])])
      polys.push([P2(a, r1[i]), P2(a, R2), P2(b, R2), P2(b, r1[j])])
    }
    shards = []
    for (const poly of polys) {
      const xs = poly.map(p => p[0]), ys = poly.map(p => p[1])
      const x0 = Math.max(0, Math.floor(Math.min(...xs))), y0 = Math.max(0, Math.floor(Math.min(...ys)))
      const x1 = Math.min(base.width, Math.ceil(Math.max(...xs))), y1 = Math.min(base.height, Math.ceil(Math.max(...ys)))
      if (x1 - x0 < 2 || y1 - y0 < 2) continue
      const c = canvas(x1 - x0, y1 - y0), x = c.getContext('2d')!
      x.translate(-x0, -y0); x.beginPath(); poly.forEach(([px, py], i) => i ? x.lineTo(px, py) : x.moveTo(px, py)); x.closePath(); x.clip(); x.drawImage(base, 0, 0)
      // Centro del trozo en px de pantalla (el sprite va a ×2) y su velocidad hacia fuera.
      const pcx = (x0 + x1) / 4, pcy = (y0 + y1) / 4, dx = pcx - OX / 2, dy = pcy - OY / 2, d = Math.hypot(dx, dy) || 1, sp = rand(260, 620)
      shards.push({ c, ax: (x1 - x0) / 4, ay: (y1 - y0) / 4, x: cx - GW / 2 + pcx, y: cy - G / 2 + pcy, vx: dx / d * sp, vy: dy / d * sp - 120,
        age: 0, life: rand(.8, 1.2), size: 1, rot: 0, vr: rand(-5, 5), k: 0 })
    }
    for (let i = 0; i < (witch ? 50 : 90); i++) {
      const a = rand(0, Math.PI * 2), sp = rand(150, 950)
      parts.push({ x: cx - GW / 2 + OX / 2, y: cy - G / 2 + OY / 2, vx: Math.cos(a) * sp, vy: Math.sin(a) * sp, age: 0, life: rand(.5, 1.1), size: rand(6, 22), rot: 0, vr: 0, k: 1 })
    }
    if (witch) {
      // Como en la serie: de la gema rota sale la desesperación, una nube negra que revienta hacia fuera...
      for (let i = 0; i < 42; i++) {
        const a = rand(0, Math.PI * 2), sp = rand(220, 760)
        parts.push({ x: cx - GW / 2 + OX / 2, y: cy - G / 2 + OY / 2, vx: Math.cos(a) * sp, vy: Math.sin(a) * sp, age: 0, life: rand(.9, 1.6), size: G * rand(.5, 1.3), rot: 0, vr: 0, k: 2 })
      }
      // ...y zarcillos negros que se retuercen al extenderse (con el canto magenta).
      tendrils = Array.from({ length: 13 }, (_, i) => ({ a: (i + rand(-.35, .35)) / 13 * Math.PI * 2, curl: rand(-1.1, 1.1), len: diag * rand(.32, .55), w: rand(9, 17), ph: rand(0, 6) }))
    }
  }

  const frame = (now: number) => {
    if (dead) return
    if (!t0) t0 = last = now
    // Solo en desarrollo, para capturas: `window.__exTfT = 1.2` lleva la animación a ese segundo (y `__exTfT = undefined` la suelta).
    const fixed = import.meta.env.DEV ? (window as unknown as { __exTfT?: number }).__exTfT : undefined
    const t = fixed ?? (now - t0) / 1000, dt = fixed !== undefined ? Math.max(0, Math.min(.05, t - lastT)) : Math.min(.05, (now - last) / 1000)
    last = now; lastT = t
    const s = build()
    ctx.setTransform(dpr, 0, 0, dpr, 0, 0)
    ctx.globalCompositeOperation = 'source-over'
    ctx.globalAlpha = 1
    ctx.clearRect(0, 0, W, H)
    // Esquina de la caja de la gema en pantalla y el golpe.
    const bx = cx - GW / 2, by = cy - G / 2, hx = bx + OX / 2, hy = by + OY / 2

    // 1. Penumbra: cae sobre la página y, al estallar, se cierra del todo (bruja) o la tapa la luz (chica mágica).
    const veil = out3(seg(t, 0, .5)) * .9 + (witch ? inOut(seg(t, T_SHATTER, T_COVER)) * .1 : 0)
    ctx.globalAlpha = veil; ctx.fillStyle = veilG!; ctx.fillRect(0, 0, W, H)
    if (!witch && t > T_SHATTER - .05) {
      // La luz que crece desde la gema hasta cubrir la pantalla: degradado, no un color plano.
      const p = in3(seg(t, T_SHATTER - .05, T_COVER)), r = G * .5 + p * diag * .8
      const lg = ctx.createRadialGradient(hx, hy, 0, hx, hy, r)
      lg.addColorStop(0, '#fff'); lg.addColorStop(.4, '#fff0f6'); lg.addColorStop(.78, '#ffc9dd'); lg.addColorStop(1, 'rgba(255,190,214,0)')
      ctx.globalAlpha = 1; ctx.fillStyle = lg; ctx.fillRect(0, 0, W, H)
    }

    // 1b. Bokeh y grano sobre la penumbra (se apagan al abrirse la barrera).
    const bk = veil * (1 - seg(t, T_REVEAL, T_OPEN - .3))
    // Viñeta al volverse bruja: los bordes se cierran hacia la gema y laten como un corazón (rojo violáceo a negro).
    if (witch) {
      const p = inOut(seg(t, .12, 1.4)) * (1 - seg(t, T_REVEAL, T_OPEN))
      if (p > 0) {
        const beat = Math.max(0, Math.sin(t * 7.2)) ** 10 * .07
        const rin = diag * Math.max(.05, .6 - .38 * p - beat), rout = diag * .72
        const vg = ctx.createRadialGradient(cx, cy, rin, cx, cy, rout)
        vg.addColorStop(0, 'rgba(0,0,0,0)'); vg.addColorStop(.45, 'rgba(60,0,34,.7)'); vg.addColorStop(1, 'rgba(0,0,0,1)')
        ctx.globalCompositeOperation = 'source-over'; ctx.globalAlpha = p; ctx.fillStyle = vg; ctx.fillRect(0, 0, W, H)
      }
    }
    if (bk > 0) {
      ctx.globalCompositeOperation = 'lighter'
      for (const b of bokeh) {
        b.x += b.vx * dt; b.y += b.vy * dt
        ctx.globalAlpha = bk * b.k * (.65 + .35 * Math.sin(t * b.vr * 2 + b.rot))
        ctx.drawImage(t > T_COVER && !witch ? glowA : spark, b.x - b.size / 2, b.y - b.size / 2, b.size, b.size)
      }
      ctx.globalCompositeOperation = witch || t < T_SHATTER ? 'overlay' : 'soft-light'
      pattern ??= ctx.createPattern(s.grain, 'repeat')
      if (pattern) {
        ctx.globalAlpha = bk * .09; ctx.save(); ctx.translate(rand(-128, 0), rand(-128, 0)); ctx.fillStyle = pattern; ctx.fillRect(0, 0, W + 128, H + 128); ctx.restore()
      }
      ctx.globalCompositeOperation = 'source-over'
    }

    // 2. Rayos de luz que giran detrás (chica mágica: antes de estallar, y al formarse la Soul Gem).
    if (!witch) {
      const k = seg(t, .4, 1.05) * (1 - seg(t, T_SHATTER, T_COVER)) * .6 + seg(t, T_TO, T_TO + .4) * (1 - seg(t, T_REVEAL, T_REVEAL + .65)) * .45
      if (k > 0) {
        const after = t > T_COVER
        const ry = s.rays!
        ctx.save(); ctx.translate(after ? cx : hx, after ? cy : hy); ctx.rotate(t * .35); ctx.globalCompositeOperation = 'lighter'; ctx.globalAlpha = k
        ctx.drawImage(ry, -ry.width / 2, -ry.height / 2); ctx.rotate(-t * .6); ctx.globalAlpha = k * .5; ctx.drawImage(ry, -ry.width / 2, -ry.height / 2)
        ctx.restore()
      }
    }

    // 3. Humo (bruja) o destellos (chica mágica) que acuden en espiral a la gema antes de estallar.
    if (t > .3 && t < T_SHATTER - .05) {
      spawnAcc += dt * (witch ? 55 : 50)
      for (; spawnAcc >= 1; spawnAcc--) {
        const a = rand(0, Math.PI * 2), r = Math.min(W, H) * rand(.35, .6)
        const x = hx + Math.cos(a) * r, y = hy + Math.sin(a) * r, sp = rand(.9, 1.2) / .9
        parts.push({ x, y, vx: (hx - x) * sp - Math.sin(a) * 160, vy: (hy - y) * sp + Math.cos(a) * 160, age: 0, life: .9, size: witch ? G * rand(.45, .9) : rand(5, 14), rot: 0, vr: 0, k: witch ? 2 : 3 })
      }
    }

    // 4. La Doppel y el anillo de runas (bruja, tras el cambio).
    if (witch && t > T_COVER) {
      const a = out3(seg(t, T_TO - .1, T_TO + .5))
      // La Doppel encima de la semilla (su Madoka chibi justo sobre la punta, sin taparse).
      const dh = Math.min(H * .44, 360), dw = dh * (331 / 423)
      if (im.doppel.complete && im.doppel.naturalWidth) { ctx.globalAlpha = a * .95; ctx.drawImage(im.doppel, cx - dw / 2, cy - G * .42 - dh + (1 - a) * 24, dw, dh) }
      const ring = s.ring!
      ctx.save(); ctx.translate(cx, cy + G * .05); ctx.rotate(t * .35); ctx.globalAlpha = seg(t, T_TO, T_TO + .5) * .9
      ctx.drawImage(ring, -ring.width / 2, -ring.height / 2); ctx.restore()
    }

    // 5. La gema del principio: aparece, se enturbia o se llena de luz, se agrieta y tiembla.
    if (t < T_SHATTER) {
      const a = out3(seg(t, .05, .45)), sc = .86 + .14 * a, sh = 3.2 * seg(t, .7, T_SHATTER)
      const ox = rand(-sh, sh), oy = rand(-sh, sh)
      ctx.globalCompositeOperation = 'lighter'
      const halo = witch ? a * .75 * (1 - seg(t, .45, 1)) : a * (.25 + .6 * seg(t, .45, 1.05))
      ctx.globalAlpha = halo; ctx.drawImage(glowA, hx + ox - G * 1.2, hy + oy - G * 1.2, G * 2.4, G * 2.4)
      ctx.globalCompositeOperation = 'source-over'
      if (witch) { ctx.globalAlpha = seg(t, .45, 1) * .8; ctx.drawImage(smoke, hx + ox - G * 1.3, hy + oy - G * 1.3, G * 2.6, G * 2.6) }
      ctx.save(); ctx.translate(hx + ox, hy + oy); ctx.scale(sc, sc); ctx.translate(-OX / 2, -OY / 2)
      // Hacia bruja: la Soul Gem se llena de negro desde abajo (como en la serie) mientras se balancea; hacia chica mágica, la Grief Seed se
      // enciende por dentro.
      const sway = -.3 + .28 * Math.sin(t * 1.7)
      const g = witch ? gem('soul', sway, inOut(seg(t, .2, 1.0)), 0, s.from) : gem('seed', sway, 0, seg(t, .45, 1.05) * .8, s.from)
      ctx.globalAlpha = a; ctx.drawImage(g, 0, 0, GW, G)
      if (!witch) { ctx.globalAlpha = a * seg(t, .5, 1.05) * .5; ctx.drawImage(s.fromTint, 0, 0, GW, G) }
      const p = out3(seg(t, .45, 1.04))
      if (p > 0) { ctx.globalAlpha = 1; ctx.globalCompositeOperation = 'lighter'; ctx.drawImage(drawCracks(p), 0, 0, GW, G) }
      ctx.restore()
      ctx.globalCompositeOperation = 'source-over'
    } else if (!shards.length && t < T_SHATTER + .5) shatter()

    // 6. Onda y luz del estallido.
    if (t >= T_SHATTER && t < 1.8) {
      const p = seg(t, T_SHATTER, 1.75)
      ctx.globalCompositeOperation = 'lighter'
      ctx.globalAlpha = (1 - p) * .9; ctx.drawImage(glowB, hx - G * 1.6, hy - G * 1.6, G * 3.2, G * 3.2)
      ctx.globalCompositeOperation = 'source-over'
      const r = G * .3 + out3(p) * diag * .55
      glowRing(ctx, hx, hy, r, r, witch ? '#ff4fa3' : '#ffffff', 2 + 6 * (1 - p), (1 - p) * .85)
      // Destello anamórfico (solo hacia chica mágica: la luz): una raya horizontal que cruza la pantalla y se estrecha.
      const sa = (1 - seg(t, T_SHATTER, 1.55)), sh2 = 14 * sa + 1
      if (sa > 0 && !witch) {
        const lg = ctx.createLinearGradient(0, 0, W, 0)
        const c0 = witch ? '255,79,163' : '255,214,232'
        lg.addColorStop(0, `rgba(${c0},0)`); lg.addColorStop(.5 - .5 * (hx / W - .5), `rgba(255,255,255,.95)`); lg.addColorStop(1, `rgba(${c0},0)`)
        ctx.globalCompositeOperation = 'lighter'; ctx.fillStyle = lg
        ctx.globalAlpha = sa * .35; ctx.fillRect(0, hy - sh2 * 2.5, W, sh2 * 5)
        ctx.globalAlpha = sa * .9; ctx.fillRect(0, hy - sh2 / 4, W, sh2 / 2)
        ctx.globalCompositeOperation = 'source-over'
      }
    }

    // 6b. Los zarcillos de la desesperación (bruja): crecen desde la gema retorciéndose, finos en la punta, y se quedan hasta abrirse la barrera.
    if (tendrils.length) {
      const p = out3(seg(t, T_SHATTER, 1.7)), fade = 1 - seg(t, T_REVEAL, T_OPEN - .2)
      if (fade > 0) for (let pass = 0; pass < 2; pass++) {
        ctx.strokeStyle = pass ? '#070207' : '#ff2f8f'; ctx.lineCap = 'round'
        for (const d of tendrils) {
          let px = hx + Math.cos(d.a) * G * .15, py = hy + Math.sin(d.a) * G * .15
          const n = 22
          for (let k = 1; k <= n; k++) {
            const f = k / n * p, r = G * .15 + f * d.len, ang = d.a + d.curl * f * f * 2.2 + Math.sin(f * 9 + d.ph + t * 2) * .07
            const x = hx + Math.cos(ang) * r, y = hy + Math.sin(ang) * r
            const wk = d.w * (1 - k / n * .92)
            ctx.globalAlpha = fade * (pass ? .96 : .3); ctx.lineWidth = pass ? wk : wk * 2.2
            ctx.beginPath(); ctx.moveTo(px, py); ctx.lineTo(x, y); ctx.stroke()
            px = x; py = y
          }
        }
      }
    }

    // 7. Los trozos de la gema: salen girando, caen y se apagan; un reflejo parpadea al girar.
    for (const q of shards) {
      q.age += dt; if (q.age > q.life) continue
      q.vx *= .985; q.vy = q.vy * .985 + 420 * dt; q.x += q.vx * dt; q.y += q.vy * dt; q.rot += q.vr * dt
      ctx.save(); ctx.translate(q.x, q.y); ctx.rotate(q.rot)
      const fade = 1 - seg(q.age, q.life * .45, q.life)
      ctx.globalAlpha = fade; ctx.drawImage(q.c, -q.ax, -q.ay, q.ax * 2, q.ay * 2)
      ctx.globalCompositeOperation = 'lighter'; ctx.globalAlpha = fade * (.15 + .3 * Math.max(0, Math.sin(q.rot * 3)))
      ctx.drawImage(q.c, -q.ax, -q.ay, q.ax * 2, q.ay * 2)
      ctx.restore()
    }

    // 8. Humo, destellos y chispas.
    for (const q of parts) {
      q.age += dt; if (q.age > q.life) continue
      const f = q.age / q.life
      if (q.k === 1) { q.vx *= .94; q.vy = q.vy * .94 + 60 * dt } else if (q.k === 2) { q.vx *= .965; q.vy *= .965 }
      q.x += q.vx * dt; q.y += q.vy * dt
      const fade = Math.sin(Math.PI * Math.min(1, f * 1.1))
      if (q.k === 2) { ctx.globalCompositeOperation = 'source-over'; ctx.globalAlpha = .55 * fade; ctx.drawImage(smoke, q.x - q.size / 2, q.y - q.size / 2, q.size, q.size) }
      else { ctx.globalCompositeOperation = 'lighter'; ctx.globalAlpha = fade * (q.k === 1 ? 1 : .9); const z = q.size * (q.k === 1 ? 1 - f * .6 : 1); ctx.drawImage(spark, q.x - z / 2, q.y - z / 2, z, z) }
    }
    ctx.globalCompositeOperation = 'source-over'
    // Las partículas apagadas se quitan (si no, la lista crece y cada fotograma cuesta más).
    if (parts.length > 120) for (let i = parts.length - 1; i >= 0; i--) if (parts[i].age > parts[i].life) parts.splice(i, 1)

    // 9. La gema nueva.
    if (t >= T_SWAP - .05) doSwap()
    if (witch && t > T_SHATTER) {
      // La Grief Seed sale de DENTRO de la gema rota, en medio de la nube negra: aparece pequeña, crece hasta T_COVER y se queda quieta
      // mientras la página cambia por debajo (así un fotograma lento no se nota); a T_TO termina de crecer, balanceándose en volumen.
      const pre = out3(seg(t, T_SHATTER, T_COVER)), a = out3(seg(t, T_TO, T_TO + .55)), sc = .45 + .4 * pre + .15 * a
      ctx.globalCompositeOperation = 'lighter'; ctx.globalAlpha = pre * .55 + a * .25; ctx.drawImage(glowB, hx - G, hy - G * .95, G * 2, G * 2)
      ctx.globalCompositeOperation = 'source-over'
      const g = gem('seed', t < T_TO ? -.2 : .45 * Math.sin((t - T_TO) * 3.2 - .46), 0, (1 - pre) * .8, s.dest)
      const gy = hy + (cy + G * .05 - hy) * a
      ctx.save(); ctx.translate(hx + (cx - hx) * a, gy); ctx.scale(sc, sc)
      ctx.globalAlpha = seg(t, T_SHATTER, T_SHATTER + .3); ctx.drawImage(g, -GW / 2, -G / 2, GW, G); ctx.restore()
    }
    if (t > T_COVER && !witch) {
      {
        // Los destellos se reúnen en el centro y de ellos sale la Soul Gem, con un anillo de luz.
        if (t > T_TO - .3 && t < T_TO + .35) for (let i = 0; i < 2; i++) {
          const a = rand(0, Math.PI * 2), r = rand(G, G * 2.2), x = cx + Math.cos(a) * r, y = cy + Math.sin(a) * r
          parts.push({ x, y, vx: (cx - x) * 2.2, vy: (cy - y) * 2.2, age: 0, life: .45, size: rand(6, 16), rot: 0, vr: 0, k: 3 })
        }
        const a = outBack(seg(t, T_TO + .1, T_TO + .5)), al = seg(t, T_TO + .1, T_TO + .35)
        ctx.globalCompositeOperation = 'lighter'; ctx.globalAlpha = al * .8; ctx.drawImage(glowA, cx - G * 1.1, cy - G * 1.1, G * 2.2, G * 2.2)
        ctx.globalCompositeOperation = 'source-over'
        // La Soul Gem limpia, balanceándose en volumen y encendida al nacer.
        const g = gem('soul', .42 * Math.sin((t - T_TO) * 2.4 - .8), 0, (1 - al) * .3 + .25 * (1 - seg(t, T_TO + .4, T_REVEAL)), s.dest)
        ctx.save(); ctx.translate(cx, cy); ctx.scale(.5 + .5 * a, .5 + .5 * a); ctx.globalAlpha = al; ctx.drawImage(g, -GW / 2, -G / 2, GW, G); ctx.restore()
        const rp = seg(t, T_TO + .35, T_TO + 1)
        if (rp > 0 && rp < 1) glowRing(ctx, cx, cy, G * (.45 + rp), G * (.6 + rp * 1.2), '#ff8fb8', 2.5, (1 - rp) * .9)
      }
    }

    // 10. La barrera (o la luz) se abre desde el centro, con el borde suave y brillante.
    const op = inOut(seg(t, T_REVEAL, T_OPEN))
    if (op > 0) {
      const F = 140, r = op * (diag * .55 + F)
      ctx.globalCompositeOperation = 'destination-out'; ctx.globalAlpha = 1
      const hg = ctx.createRadialGradient(cx, cy, 0, cx, cy, r + F)
      hg.addColorStop(0, 'rgba(0,0,0,1)'); hg.addColorStop(r / (r + F), 'rgba(0,0,0,1)'); hg.addColorStop(1, 'rgba(0,0,0,0)')
      ctx.fillStyle = hg; ctx.fillRect(0, 0, W, H)
      ctx.globalCompositeOperation = 'source-over'
      glowRing(ctx, cx, cy, r + F * .3, r + F * .3, witch ? '#ff4fa3' : '#ffb3cf', 4, (1 - seg(t, T_OPEN - .3, T_OPEN)) * .75)
    }

    // 11. Encima de la página nueva: plumas que caen (chica mágica) o motas magenta que suben (bruja).
    if (t > T_COVER && t < T_OPEN - .3) {
      postAcc += dt * (witch ? 26 : 12)
      for (; postAcc >= 1; postAcc--) post.push(witch
        ? { x: rand(0, W), y: H + 10, vx: rand(-20, 20), vy: rand(-140, -70), age: 0, life: rand(1.2, 2), size: rand(4, 10), rot: 0, vr: 0, k: 1 }
        : { x: rand(0, W), y: rand(-60, -10), vx: 0, vy: rand(80, 150), age: 0, life: rand(1.6, 2.2), size: rand(24, 40), rot: rand(-1, 1), vr: rand(-1.2, 1.2), k: rand(0, 6) })
    }
    const endFade = 1 - seg(t, T_OPEN - .2, T_END)
    for (const q of post) {
      q.age += dt; if (q.age > q.life) continue
      q.y += q.vy * dt; q.rot += q.vr * dt
      const x = q.x + (witch ? q.vx * q.age : Math.sin(q.age * 2.2 + q.k) * 26)
      const fade = Math.min(1, q.age * 4, (q.life - q.age) * 3) * endFade
      if (witch) { ctx.globalCompositeOperation = 'lighter'; ctx.globalAlpha = fade; ctx.drawImage(spark, x - q.size / 2, q.y - q.size / 2, q.size, q.size); continue }
      const fc = s.feather!, z = q.size / 44
      ctx.globalCompositeOperation = 'source-over'; ctx.globalAlpha = fade * .95
      ctx.save(); ctx.translate(x, q.y); ctx.rotate(q.rot + Math.sin(q.age * 2.2 + q.k) * .5); ctx.scale(z, z)
      ctx.drawImage(fc, -fc.width / 2, -fc.height / 2); ctx.restore()
    }

    if (t >= T_END) { stop(); return }
    raf = requestAnimationFrame(frame)
  }

  // Si la pestaña pasa a segundo plano (sin requestAnimationFrame la animación se quedaría a medias): el modo cambia ya y la capa se quita.
  const hidden = () => { if (document.hidden) { doSwap(); stop() } }
  document.addEventListener('visibilitychange', hidden)
  function stop() {
    if (dead) return
    dead = true
    cancelAnimationFrame(raf)
    removeEventListener('resize', resize); document.removeEventListener('visibilitychange', hidden)
    cv.remove()
  }
  // Empieza cuando las imágenes y la letra de las runas están listas (como mucho 0,4 s) y con todo lo caro ya preparado.
  const ready = [im.soul, im.seed, im.doppel].map(i => i.decode().catch(() => {}))
  if (witch) ready.push(document.fonts.load('15px "Witch Runes"').then(() => {}, () => {}))
  Promise.race([Promise.all(ready), new Promise(r => setTimeout(r, 400))]).then(() => { if (!dead) { build(); raf = requestAnimationFrame(frame) } })
  return () => { const was = swapped; stop(); return was }
}
