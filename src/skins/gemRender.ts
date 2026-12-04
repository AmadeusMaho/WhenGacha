/**
 * Las gemas de Magia Exedra como OBJETOS (4 dic 2026, dueño: "es simplemente un png y se ve raro"): la imagen oficial (la Soul Gem de Madoka de
 * Mobcast, la Grief Seed de Gertrud) gira como un cuerpo de revolución: la silueta se queda (como en un objeto real que gira sobre su eje)
 * y la superficie se desplaza fila a fila, encogiéndose hacia los cantos, más oscura en ellos y con un brillo fijo de la luz arriba a la
 * izquierda. Así el engaste y los adornos pasan de un lado a otro en volumen, en lugar de verse una imagen plana.
 *
 * La Soul Gem además se ENTURBIA como en la serie (`corrupt`, 0–1): la oscuridad sube desde abajo DENTRO del cristal (máscara: los píxeles
 * rosa/violeta de la imagen, no el oro), con un humo negro violáceo que se mueve; a 1 queda negra. Lo usan el reproductor (en pausa, turbia),
 * el interruptor de modo (en modo bruja, la Soul Gem negra) y la transformación (se llena de negro antes de agrietarse).
 */
export const GEM = { soul: '/skins/exedra/soulgem.webp', seed: '/skins/exedra/griefseed.webp' } as const
export type GemKind = keyof typeof GEM

const imgs = new Map<string, HTMLImageElement>()
export function gemImage(kind: GemKind): HTMLImageElement {
  let i = imgs.get(kind)
  if (!i) { i = new Image(); i.decoding = 'async'; i.src = GEM[kind]; imgs.set(kind, i) }
  return i
}

function canvas(w: number, h: number) { const c = document.createElement('canvas'); c.width = Math.max(1, Math.round(w)); c.height = Math.max(1, Math.round(h)); return c }

/** Humo para el enturbiamiento: manchas violetas y negras sobre negro (se dibuja una vez y se desplaza). */
let fogTex: HTMLCanvasElement | null = null
function fog() {
  if (fogTex) return fogTex
  const c = canvas(256, 256), x = c.getContext('2d')!
  x.fillStyle = '#07030a'; x.fillRect(0, 0, 256, 256)
  for (let i = 0; i < 46; i++) {
    const px = Math.random() * 256, py = Math.random() * 256, r = 14 + Math.random() * 46, violet = Math.random() < .55
    const g = x.createRadialGradient(px, py, 0, px, py, r)
    g.addColorStop(0, violet ? 'rgba(92,28,96,.55)' : 'rgba(0,0,0,.7)'); g.addColorStop(1, 'rgba(0,0,0,0)')
    x.fillStyle = g
    // Repetida en las cuatro esquinas para que la textura empalme al desplazarla.
    for (const [ox, oy] of [[0, 0], [256, 0], [0, 256], [256, 256], [-256, 0], [0, -256], [-256, -256], [256, -256], [-256, 256]]) x.fillRect(px - r + ox, py - r + oy, r * 2, r * 2)
  }
  return fogTex = c
}

/** Lo que se prepara una vez por imagen y tamaño: la imagen encajada, la máscara del cristal y lienzos de trabajo. */
type Prep = { w: number; h: number; base: HTMLCanvasElement; glass: HTMLCanvasElement; flat: HTMLCanvasElement; murk: HTMLCanvasElement; top: number; bottom: number;
  left: Int16Array; right: Int16Array; out: ImageData }
const cache = new Map<string, Prep>()
function prep(kind: GemKind, w: number, h: number): Prep | null {
  const i = gemImage(kind)
  if (!i.complete || !i.naturalWidth) return null
  const key = `${kind}:${w}x${h}`
  const hit = cache.get(key)
  if (hit) return hit
  const base = canvas(w, h), bx = base.getContext('2d', { willReadFrequently: true })!
  const k = Math.min(w / i.naturalWidth, h / i.naturalHeight), dw = i.naturalWidth * k, dh = i.naturalHeight * k
  bx.drawImage(i, (w - dw) / 2, (h - dh) / 2, dw, dh)
  // Máscara del cristal: rosa o violeta (rojo y azul por encima del verde), no el oro ni el metal gris.
  const glass = canvas(w, h), gx = glass.getContext('2d')!
  const src = bx.getImageData(0, 0, w, h), m = gx.createImageData(w, h)
  let top = h, bottom = 0
  for (let p = 0; p < src.data.length; p += 4) {
    const r = src.data[p], g = src.data[p + 1], b = src.data[p + 2], a = src.data[p + 3]
    const pink = Math.min(r - g, b - g)
    const v = a > 40 ? Math.max(0, Math.min(1, (pink - 18) / 40)) : 0
    m.data[p + 3] = v * 255
    if (v > .5) { const y = Math.floor(p / 4 / w); if (y < top) top = y; if (y > bottom) bottom = y }
  }
  gx.putImageData(m, 0, 0)
  // Ancho de la silueta en cada fila: el eje de giro y el radio de esa "rodaja" del cuerpo.
  const left = new Int16Array(h).fill(-1), right = new Int16Array(h).fill(-1)
  for (let y = 0; y < h; y++) for (let x = 0; x < w; x++) if (src.data[(y * w + x) * 4 + 3] > 24) { if (left[y] < 0) left[y] = x; right[y] = x }
  const out = { w, h, base, glass, flat: canvas(w, h), murk: canvas(w, h), top: top < bottom ? top : 0, bottom: top < bottom ? bottom : h,
    left, right, out: new ImageData(w, h) }
  cache.set(key, out)
  return out
}

/**
 * Dibuja la gema en `ctx` (en su origen, caja de w × h px de lienzo) girada `angle` radianes y enturbiada `corrupt` (0–1). `t`: segundos, mueve
 * el humo. `light`: brillo extra (0–1) que la hace resplandecer. Devuelve false si la imagen aún no ha cargado.
 */
export function drawGem(ctx: CanvasRenderingContext2D, kind: GemKind, w: number, h: number, angle: number, corrupt = 0, t = 0, light = 0): boolean {
  const P = prep(kind, Math.round(w), Math.round(h))
  if (!P) return false
  // 1. La gema plana con su enturbiamiento (así el humo gira con ella).
  const fx = P.flat.getContext('2d', { willReadFrequently: true })!
  fx.globalCompositeOperation = 'source-over'; fx.globalAlpha = 1; fx.clearRect(0, 0, P.w, P.h); fx.drawImage(P.base, 0, 0)
  if (corrupt > 0) {
    const mx = P.murk.getContext('2d')!, f = fog(), s = P.w / 90
    mx.globalCompositeOperation = 'source-over'; mx.clearRect(0, 0, P.w, P.h)
    // Humo que sube y gira despacio, más grande que la gema.
    const ox = (t * 9) % 256, oy = (t * 14) % 256
    mx.save(); mx.scale(s, s); for (const dx of [-ox, 256 - ox]) for (const dy of [oy - 256, oy]) mx.drawImage(f, dx, dy); mx.restore()
    // Sube desde abajo: borde ondulado y difuso a la altura que toca.
    const span = P.bottom - P.top, lvl = P.bottom - span * Math.min(1, corrupt * 1.08), soft = span * .16
    const lg = mx.createLinearGradient(0, lvl - soft, 0, lvl + soft)
    lg.addColorStop(0, 'rgba(0,0,0,0)'); lg.addColorStop(1, 'rgba(0,0,0,1)')
    mx.globalCompositeOperation = 'destination-in'; mx.fillStyle = lg
    mx.beginPath(); mx.moveTo(0, P.h)
    for (let x = 0; x <= P.w; x += P.w / 12) mx.lineTo(x, lvl - soft + Math.sin(x / P.w * 9 + t * 2.4) * soft * .5)
    mx.lineTo(P.w, P.h); mx.closePath(); mx.fill()
    mx.globalCompositeOperation = 'destination-in'; mx.drawImage(P.glass, 0, 0)
    fx.globalAlpha = Math.min(1, .35 + corrupt); fx.drawImage(P.murk, 0, 0)
    // El cristal se apaga también por encima del humo (pierde el brillo rosa).
    fx.globalCompositeOperation = 'source-atop'; fx.globalAlpha = corrupt * .35; fx.fillStyle = '#1a0a1c'; fx.fillRect(0, 0, P.w, P.h)
    fx.globalCompositeOperation = 'source-over'; fx.globalAlpha = 1
  }
  // 2. El giro. Las gemas son cuerpos de revolución (huevo, esfera con su punta): la silueta no cambia al girar, lo que se mueve es la
  // superficie. Cada fila es una rodaja de radio r: el píxel a la distancia s·r del eje muestra el punto de la superficie que está en el
  // ángulo asin(s) + giro, que en la imagen (vista de frente) está en sin(asin(s) + giro)·r. Por detrás, el dibujo es el mismo (son simétricas).
  // Más oscuro hacia los cantos (cos del ángulo de la superficie respecto a la vista). Píxel a píxel: son pocos (la caja de la gema).
  const fd = fx.getImageData(0, 0, P.w, P.h).data, od = P.out.data
  od.fill(0)
  for (let y = 0; y < P.h; y++) {
    const l = P.left[y], r = P.right[y]
    if (l < 0) continue
    const c = (l + r + 1) / 2, hr = Math.max(.5, (r + 1 - l) / 2)
    for (let x = l; x <= r; x++) {
      let sn = (x + .5 - c) / hr; if (sn > 1) sn = 1; else if (sn < -1) sn = -1
      const sx = Math.min(r, Math.max(l, Math.floor(c + Math.sin(Math.asin(sn) + angle) * hr)))
      const si = (y * P.w + sx) * 4, di = (y * P.w + x) * 4
      const shade = .42 + .58 * Math.sqrt(1 - sn * sn)
      // Junto al canto se mezcla con la imagen sin girar: el contorno y la sombra del dibujo se quedan en su sitio (si no, al girar se
      // metían hacia dentro y el lado quedaba como cortado).
      const as = sn < 0 ? -sn : sn, k = as < .72 ? 0 : as > .97 ? 1 : (as - .72) / .25
      od[di] = (fd[si] * (1 - k) + fd[di] * k) * shade; od[di + 1] = (fd[si + 1] * (1 - k) + fd[di + 1] * k) * shade
      od[di + 2] = (fd[si + 2] * (1 - k) + fd[di + 2] * k) * shade; od[di + 3] = fd[si + 3] * (1 - k) + fd[di + 3] * k
    }
  }
  ctx.save()
  ctx.putImageData(P.out, 0, 0)
  // 3. Luz fija arriba a la izquierda (no gira con la gema: es la de la habitación) y un resplandor si se pide.
  ctx.globalCompositeOperation = 'source-atop'
  const hl = ctx.createRadialGradient(w * .34, h * .3, 0, w * .34, h * .3, w * .62)
  hl.addColorStop(0, `rgba(255,255,255,${.32 + light * .3})`); hl.addColorStop(1, 'rgba(255,255,255,0)')
  ctx.globalAlpha = 1; ctx.fillStyle = hl; ctx.fillRect(0, 0, w, h)
  if (light > 0) { ctx.globalCompositeOperation = 'lighter'; ctx.globalAlpha = light * .5; ctx.drawImage(P.glass, 0, 0, w, h) }
  ctx.restore()
  return true
}
