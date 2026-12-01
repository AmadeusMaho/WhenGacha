"""Bocina de gramófono renderizada en 3D (superficie de revolución) para la skin Reverse: 1999.
Uso: python scripts/skin-r1999-horn3d.py public/skins/reverse1999/horn.webp [preview.png]   (necesita numpy)
Pabellón exponencial con labio enrollado, cuello que baja y codo; iluminación Blinn-Phong con dos luces (cálida arriba a la izquierda,
contraluz fría), metal cepillado (ruido a lo largo del eje) y el interior más claro, como el latón pulido. Render a 4x y reducción LANCZOS.
"""
import sys
import numpy as np
from PIL import Image

import random
random.seed(7)
gauss = lambda *shape: np.array([random.gauss(0, 1) for _ in range(int(np.prod(shape)))]).reshape(shape)
W, H = 720, 912  # 4x de 180x228


def rot_x(a):
    c, s = np.cos(a), np.sin(a)
    return np.array([[1, 0, 0], [0, c, -s], [0, s, c]])


def rot_z(a):
    c, s = np.cos(a), np.sin(a)
    return np.array([[c, -s, 0], [s, c, 0], [0, 0, 1]])


R = rot_z(np.radians(-33)) @ rot_x(np.radians(-38))  # el eje mira arriba a la derecha y la boca se inclina hacia quien mira

L = 1.55
def radius(z):  # z en [0,1]: de la garganta a la boca
    return 0.055 + 0.50 * z ** 3.4


def dradius(z):
    return 0.50 * 3.4 * z ** 2.4


# Textura de metal cepillado: ruido 1D alrededor del eje, estirado a lo largo; más manchas suaves de pátina.
streak = gauss(2048)
streak = np.convolve(streak, np.ones(5) / 5, mode='same')
patina = gauss(64, 64)


def metal(v, z):
    i = ((v / (2 * np.pi)) * 2048).astype(int) % 2048
    pz = (np.clip(z, 0, 0.999) * 63).astype(int)
    pv = ((v / (2 * np.pi)) * 63).astype(int) % 64
    return 1 + 0.07 * streak[i] + 0.05 * patina[pz, pv]


nz, nv = 1400, 1800
z = np.linspace(0, 1, nz)[:, None]
v = np.linspace(0, 2 * np.pi, nv, endpoint=False)[None, :]
Z, V = np.broadcast_arrays(z, v)

surfaces = []


def add_surface(P, N, albedo, kind):
    surfaces.append((P.reshape(-1, 3), N.reshape(-1, 3), albedo, kind))


# Exterior del pabellón
r = radius(Z); dr = dradius(Z)
P = np.stack([r * np.cos(V), Z * L, r * np.sin(V)], -1)
N = np.stack([np.cos(V), -dr / L, np.sin(V)], -1)
N /= np.linalg.norm(N, axis=-1, keepdims=True)
add_surface(P, N, metal(V, Z), 'out')
# Interior (un poco más adentro, normal hacia dentro)
t = 0.012
Pi = np.stack([(r - t) * np.cos(V), Z * L, (r - t) * np.sin(V)], -1)
add_surface(Pi, -N, metal(V + 1.0, Z), 'in')
# Labio enrollado de la boca: un toro pequeño
w = np.linspace(0, 2 * np.pi, 160)[:, None]
vv = np.linspace(0, 2 * np.pi, nv * 2, endpoint=False)[None, :]
Wg, Vg = np.broadcast_arrays(w, vv)
R0, rl = radius(1.0) + 0.004, 0.022
cx = (R0 + rl * np.cos(Wg))
P = np.stack([cx * np.cos(Vg), L + rl * np.sin(Wg), cx * np.sin(Vg)], -1)
N = np.stack([np.cos(Wg) * np.cos(Vg), np.sin(Wg), np.cos(Wg) * np.sin(Vg)], -1)
add_surface(P, N, metal(Vg, np.ones_like(Vg)) * 1.08, 'lip')
# Cuello: tubo que baja desde la garganta (luego se esconde tras el mueble), con dos anillos
zz = np.linspace(-0.62, 0, 500)[:, None]
Zc, Vc = np.broadcast_arrays(zz, v)
rc = 0.055 + 0.012 * (np.exp(-((Zc + 0.18) / 0.02) ** 2) + np.exp(-((Zc + 0.40) / 0.02) ** 2))
P = np.stack([rc * np.cos(Vc), Zc * L, rc * np.sin(Vc)], -1)
N = np.stack([np.cos(Vc), np.zeros_like(Vc), np.sin(Vc)], -1)
add_surface(P, N, metal(Vc, np.zeros_like(Vc)), 'out')

# Luces
key = np.array([-0.55, 0.65, 0.75]); key /= np.linalg.norm(key)
rim = np.array([0.8, -0.2, 0.35]); rim /= np.linalg.norm(rim)
view = np.array([0, 0, 1.0])
Hk = (key + view); Hk /= np.linalg.norm(Hk)
Hr = (rim + view); Hr /= np.linalg.norm(Hr)

img = np.zeros((H, W, 3)); depth = np.full((H, W), -np.inf); cover = np.zeros((H, W))
scale, ox, oy = 330, 0.75, 1.82  # unidades -> píxeles; desplazamiento para encuadrar
bronze_out = np.array([0.42, 0.26, 0.12])
brass_in = np.array([0.86, 0.64, 0.33])
for Pp, Nn, alb, kind in surfaces:
    Pw = Pp @ R.T; Nw = Nn @ R.T
    vis = Nw[:, 2] > -0.05  # caras hacia quien mira (con un margen para el contorno)
    Pw, Nw, alb = Pw[vis], Nw[vis], np.asarray(alb).reshape(-1)[vis]
    dk = np.clip(Nw @ key, 0, 1); drm = np.clip(Nw @ rim, 0, 1)
    sk = np.clip(Nw @ Hk, 0, 1) ** 38; sr = np.clip(Nw @ Hr, 0, 1) ** 20
    base = brass_in if kind == 'in' else bronze_out
    amb = 0.32 if kind == 'in' else 0.18
    col = base[None] * (amb + 0.95 * dk[:, None] + 0.35 * drm[:, None]) * alb[:, None]
    col += (np.array([1.0, 0.9, 0.7]) * 0.85 * sk[:, None]) + (np.array([0.75, 0.85, 1.0]) * 0.25 * sr[:, None])
    if kind == 'in':  # el fondo del pabellón se oscurece hacia la garganta
        zl = np.clip((Pp[vis] @ np.array([0, 1 / L, 0])), 0, 1)
        col *= (0.25 + 0.75 * zl ** 0.8)[:, None]
    px = ((Pw[:, 0] + ox) * scale).astype(int); py = ((oy - Pw[:, 1]) * scale).astype(int)
    ok = (px >= 0) & (px < W) & (py >= 0) & (py < H)
    px, py, d, col = px[ok], py[ok], Pw[ok, 2], col[ok]
    order = np.argsort(d)  # de atrás adelante: lo de delante se escribe el último
    px, py, d, col = px[order], py[order], d[order], col[order]
    img[py, px] = col; depth[py, px] = np.maximum(depth[py, px], d); cover[py, px] = 1

# Huecos sueltos: rellenar con el vecino
from PIL import ImageFilter
a = Image.fromarray((cover * 255).astype(np.uint8)).filter(ImageFilter.MaxFilter(3)).filter(ImageFilter.MinFilter(3))
rgb = Image.fromarray((np.clip(img, 0, 1) ** (1 / 1.1) * 255).astype(np.uint8))
rgb_f = rgb.filter(ImageFilter.MaxFilter(3))
rgb = Image.composite(rgb, rgb_f, Image.fromarray((cover * 255).astype(np.uint8)))
out = rgb.convert('RGBA'); out.putalpha(a)
bbox = out.getbbox(); print('bbox', bbox)
out = out.crop(bbox)
out = out.resize((180, round(180 * out.height / out.width)), Image.LANCZOS)
print('size', out.size)
out.save(sys.argv[1], quality=92, method=6)
if len(sys.argv) > 2:
    pv = Image.new('RGBA', (420, 300), (26, 20, 15, 255))
    pv.alpha_composite(out.resize((90, round(90 * out.height / out.width)), Image.LANCZOS), (20, 20))
    pv.alpha_composite(out, (150, 10))
    pv.convert('RGB').save(sys.argv[2])
