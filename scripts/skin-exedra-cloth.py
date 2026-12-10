"""Tela de la cabecera de Magia Exedra (modo chica mágica), 10 dic 2026.

El dueño: "el trapo de arriba que cubre la navbar se ve muy repetitivo e IA, tendría que parecer tela de verdad". Antes era una fila de
semicírculos iguales en CSS (--g-frill). Esto la RENDERIZA: un raso blanco rosado fruncido (pliegues de anchura y fondo irregulares, no una
onda repetida), con luz difusa y el brillo alargado del satén en las crestas, y abajo un volante de organza con pliegues más finos, su orilla
ondulada que cae más donde sobresale el pliegue, el ribete rosa cosido y la sombra que proyecta sobre la página.

Salida (public/skins/exedra/):
- cloth.webp  = el cuerpo de la cabecera (se repite en horizontal; en vertical se estira a la altura que tenga la cabecera).
- cloth-hem.webp = la orilla del volante, que cuelga debajo (mismo ancho de mosaico y mismos pliegues: casan en vertical).
Las dos se pintan a 2x (TILE_CSS px de ancho en pantalla). Es determinista (semilla fija).

Uso:  python scripts/skin-exedra-cloth.py   (numpy y Pillow)
"""
import os

import numpy as np
from PIL import Image, ImageFilter

SCALE = 2
TILE_CSS = 1400          # ancho del mosaico en px CSS: más ancho que casi cualquier pantalla, así no se ve la repetición
W = TILE_CSS * SCALE
BODY_H = 140 * SCALE     # se estira en vertical (background-size: 1400px 100%)
HEM_H = 34 * SCALE       # alto del volante en pantalla: 34 px
OUT = os.path.join(os.path.dirname(__file__), '..', 'public', 'skins', 'exedra')

rng = np.random.default_rng(20261210)
x = np.arange(W) / W     # 0..1, periódico


def folds(kmin, kmax, n, power):
    """Altura de los pliegues: suma de senos con frecuencias ENTERAS (así el mosaico casa) y fases y amplitudes al azar.
    Cada pliegue sale de distinto ancho y fondo; con |sin| se marcan los valles como en una tela fruncida."""
    h = np.zeros(W)
    ks = rng.choice(np.arange(kmin, kmax + 1), size=n, replace=False)
    for k in ks:
        a = rng.uniform(.5, 1.0) / (k ** power)
        h += a * np.sin(2 * np.pi * k * x + rng.uniform(0, 2 * np.pi))
    h -= h.min()
    h /= h.max()
    return h


def shade(h_x, slope, light=(-.5, -.3, .8)):
    """Luz de una superficie cuya altura solo cambia en x (pliegues verticales): normal = (-dh/dx, 0, 1).
    La pendiente se normaliza (la más empinada = `slope`) para que la luz pase suave de la cresta al valle, sin bandas."""
    dh = np.roll(h_x, -1) - np.roll(h_x, 1)
    dh = dh / np.abs(dh).max() * slope
    nx, nz = -dh, np.ones_like(dh)
    ln = np.sqrt(nx ** 2 + nz ** 2)
    nx, nz = nx / ln, nz / ln
    L = np.array(light) / np.linalg.norm(light)
    diff = np.clip(nx * L[0] + nz * L[2], 0, 1)
    # Brillo del satén: medio vector hacia el que mira (0,0,1); estrecho y alargado a lo largo del pliegue.
    H = L + np.array([0, 0, 1.0])
    H /= np.linalg.norm(H)
    spec = np.clip(nx * H[0] + nz * H[2], 0, 1) ** 40
    return diff, spec


def mix(c1, c2, t):
    t = t[..., None]
    return c1 * (1 - t) + c2 * t


WHITE = np.array([255, 251, 253], float)
PINK_SH = np.array([236, 190, 212], float)    # sombra rosada del raso
PINK_DEEP = np.array([214, 150, 182], float)  # el fondo de los valles

# ---------- Cuerpo: raso fruncido ----------
# Pliegues grandes que se curvan un poco al bajar (no son rayas rectas) y arriba el frunce apretado de la jareta, con su sombra.
big = folds(9, 34, 14, .55)          # pliegues grandes del fruncido
fine = folds(40, 90, 10, .9) * .08   # arruguitas
h_base = big + fine
sway = folds(2, 5, 3, .3) - .5       # hacia dónde se ladean los pliegues
gather = folds(130, 220, 14, .3)     # el frunce de la jareta
xs = np.arange(W, dtype=float)
col = np.zeros((BODY_H, W, 3))
diff = None
for j in range(BODY_H):
    yv = j / (BODY_H - 1)
    shift = sway * 14 * SCALE * yv                       # los pliegues se abren y ladean hacia abajo
    h = np.interp((xs + shift) % W, xs, h_base, period=W)
    dfx, sp = shade(h, 1.1)
    sp = sp / sp.max()
    occ = .55 + .45 * h ** .7
    tone = np.clip(dfx * occ, 0, 1)
    tone = (tone - tone.min()) / (tone.max() - tone.min())
    # Contraste suave (raso claro, valles rosados) que crece al bajar: arriba la tela está tensa.
    strength = .55 + .45 * yv
    c = mix(PINK_SH, WHITE, np.clip(1 - (1 - (.22 + tone * 1.05)) * strength, 0, 1))
    c = mix(PINK_DEEP, c, np.clip(1 - (1 - np.clip(tone * 4, 0, 1)) * strength, 0, 1))
    c = c + (sp * 22 * (.5 + .5 * yv))[:, None]
    # Jareta (el 14 % de arriba): frunce fino y apretado que se funde con los pliegues grandes.
    gz = np.clip(1 - yv / .14, 0, 1)
    if gz > 0:
        g = .86 + .14 * gather
        c = c * (1 - gz * .5) + (c * g[:, None]) * (gz * .5)
    # Sombra bajo la jareta y luz suave a media altura.
    c = c * (1 - .06 * np.exp(-((yv - .17) / .05) ** 2)) + 6 * np.exp(-((yv - .5) / .25) ** 2)
    col[j] = c
    diff = dfx
col += rng.normal(0, 1.4, (BODY_H, W))[..., None]    # trama del tejido
col = np.clip(col, 0, 255)
alpha = np.full((BODY_H, W), 240.0)   # ~94 %: deja intuir el fondo como una tela fina
body = np.dstack([col, alpha]).astype(np.uint8)
Image.fromarray(body, 'RGBA').save(os.path.join(OUT, 'cloth.webp'), quality=90, method=6)

# ---------- Volante: organza fruncida en lóbulos ----------
# Cada pliegue del volante es un cono que nace en la costura y se abre hacia abajo: un lóbulo de orilla redonda, de ancho y caída
# distintos (nada de semicírculos iguales). Iluminado desde la izquierda: el lado izquierdo del cono claro, el derecho en sombra,
# y el valle entre dos lóbulos (donde la tela se mete hacia dentro) más oscuro y en punta.
seam = 5 * SCALE
widths = []
while sum(widths) < W:
    widths.append(int(rng.uniform(16, 36) * SCALE))
widths[-1] -= sum(widths) - W              # el último cierra el mosaico exacto
if widths[-1] < 10 * SCALE:
    last = widths.pop()
    widths[-1] += last
t = np.zeros(W)                              # posición dentro del lóbulo, 0..1 (torcida: cada lóbulo cae un poco ladeado)
depth = np.zeros(W)                          # cuánto cae ese lóbulo
pos = 0
for wd in widths:
    u = (np.arange(wd) + .5) / wd
    t[pos:pos + wd] = u ** rng.uniform(.75, 1.33)
    depth[pos:pos + wd] = rng.uniform(.55, 1.0)
    pos += wd
# Suaviza el salto de caída entre lóbulos vecinos (la tela es continua).
k = np.ones(9 * SCALE) / (9 * SCALE)
depth = np.convolve(np.concatenate([depth[-len(k):], depth, depth[:len(k)]]), k, 'same')[len(k):-len(k)]
base = 15 * SCALE                            # el volante cuelga al menos 15 px; los lóbulos añaden hasta 7 px más
reach = (HEM_H - seam - base - 6 * SCALE)
# Orilla: valles poco hondos y en punta, lóbulos llenos (seno elevado a 0,6), cada uno con su caída.
edge = seam + base + reach * (.25 + .75 * depth * np.sin(np.pi * t) ** .6)
yy = np.arange(HEM_H)[:, None].astype(float)
inside = np.clip(edge[None, :] - yy + .5, 0, 1)
# Luz del cono: -cos(pi t) va de claro (izquierda) a sombra (derecha); se marca más cerca de la orilla, donde el cono está más abierto.
v = np.clip((yy - seam) / (edge[None, :] - seam), 0, 1)
side = np.cos(np.pi * t)[None, :]           # 1 a la izquierda, -1 a la derecha
valley = (1 - np.sin(np.pi * t)) ** 3        # 1 en el valle
tone_h = .8 + .16 * side * (.2 + .8 * v) - .26 * valley[None, :] * v ** 1.5
# Los pliegues grandes del cuerpo siguen en el volante (la luz no se reinicia en cada lóbulo).
tone_h = tone_h + .12 * (diff[None, :] - diff.mean())
tone_h = np.clip(tone_h, 0, 1)
colh = mix(PINK_SH, WHITE, tone_h)
# Brillo satinado en la cara iluminada de cada lóbulo.
glint = np.exp(-((t - .32) / .09) ** 2)[None, :] * (.3 + .7 * v)
colh += (glint * 30)[..., None]
# Ribete: banda rosa satinada en la costura, con las puntadas.
rib = (yy < seam)
rib_col = mix(np.array([214, 92, 140], float), np.array([255, 196, 220], float), np.clip(1 - np.abs(yy - seam / 2) / (seam / 2), 0, 1) * np.ones((1, W)))
colh = np.where(rib[..., None], rib_col, colh)
# Orilla rematada: un filo rosa fino siguiendo la curva.
dist = edge[None, :] - yy
hemline = (dist > 0) & (dist < 1.4 * SCALE)
colh = np.where(hemline[..., None], mix(colh, np.array([240, 150, 186], float), np.full((HEM_H, W), .6)), colh)
# La organza es algo translúcida y se aclara hacia la orilla.
a_h = inside * (236 - 46 * v)
a_h = np.where(rib, 255, a_h)
a_h = np.where(hemline & (inside > 0), 250, a_h)
colh += rng.normal(0, 2.0, (HEM_H, W))[..., None]
colh = np.clip(colh, 0, 255)

# Sombra que el volante proyecta sobre la página (debajo y desplazada), compuesta por detrás.
sh = Image.fromarray((inside * 255).astype(np.uint8), 'L')
sh = sh.transform(sh.size, Image.AFFINE, (1, 0, 0, 0, 1, -3 * SCALE)).filter(ImageFilter.GaussianBlur(3 * SCALE))
sh_a = np.asarray(sh, float) / 255 * 70
sh_col = np.array([150, 40, 90], float)
out_a = a_h / 255 + sh_a / 255 * (1 - a_h / 255)
out_c = (colh * (a_h / 255)[..., None] + sh_col * (sh_a / 255 * (1 - a_h / 255))[..., None]) / np.maximum(out_a, 1e-6)[..., None]
hem = np.dstack([np.clip(out_c, 0, 255), np.clip(out_a * 255, 0, 255)]).astype(np.uint8)
Image.fromarray(hem, 'RGBA').save(os.path.join(OUT, 'cloth-hem.webp'), quality=92, method=6)
print('ok', os.path.getsize(os.path.join(OUT, 'cloth.webp')), os.path.getsize(os.path.join(OUT, 'cloth-hem.webp')))
