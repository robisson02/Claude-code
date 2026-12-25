"""La Mer de Crème anglaise, composée sans crédit : la crème peinte des Îles Flottantes, l'écume peinte de la Côte de Bœuf passée au blanc d'œuf, un filet de caramel et des grains de vanille.
   Les deux textures d'origine se répètent sans couture ; tout ce qu'on y ajoute fait le tour de l'image : le résultat se répète aussi.

   python3 outils/art/creme.py [--vue planche.png]
"""
import sys
from pathlib import Path
import numpy as np
from PIL import Image

RACINE = Path(__file__).resolve().parents[2]
SOLS = RACINE / 'public/ressources/sols'
N, GRAINE = 512, 7


def lire(nom):
    return np.asarray(Image.open(SOLS / f'{nom}.webp').convert('RGB').resize((N, N)), float) / 255


def flou(a, r):
    """Flou gaussien qui fait le tour."""
    u = np.fft.fftfreq(N)
    return np.real(np.fft.ifft2(np.fft.fft2(a) * np.exp(-2 * (np.pi * r) ** 2 * (u[None, :] ** 2 + u[:, None] ** 2))))


def lisse(a, bas, haut):
    t = np.clip((a - bas) / (haut - bas), 0, 1)
    return t * t * (3 - 2 * t)


def bruit(alea, bosses):
    """Un bruit doux qui fait le tour, d'écart type 1."""
    n = flou(alea.standard_normal((N, N)), N / bosses / 4)
    return (n - n.mean()) / n.std()


def rvb(h):
    return np.array([int(h[i:i + 2], 16) for i in (1, 3, 5)], float) / 255


def poser(fond, couleur, masque):
    return fond * (1 - masque[..., None]) + couleur * masque[..., None]


def creme():
    alea = np.random.default_rng(GRAINE)
    # La crème : les vagues lisses des Îles, un peu plus chaudes, un peu plus sombres dans les creux
    base = lire('iles-flottantes-creme-anglaise')
    lum = base.mean(2); lum = (lum - lum.mean()) / lum.std()
    im = np.ones((N, N, 3)) * rvb('#C4953F')
    im = poser(im, rvb('#96601F'), lisse(-lum, 0.1, 1.9) * 0.8)
    im = poser(im, rvb('#DDB766'), lisse(lum, 0.1, 1.9) * 0.8)
    # L'écume : celle d'une vraie mer, gardée au point près
    mer = lire('cote-de-boeuf-mer'); r = mer.min(2)
    ecume = lisse(r, 0.12, 0.62)
    # Le caramel court le long de l'écume, du côté de l'ombre
    bord = lisse(flou(np.roll(ecume, (13, 7), (0, 1)), 5.5), 0.13, 0.42) * (1 - lisse(ecume, 0.04, 0.4))
    im = poser(im, rvb('#8A4A14'), bord * lisse(bruit(alea, 5), -0.5, 0.7) * 0.62)
    im = poser(im, rvb('#6E4214'), np.clip(flou(np.roll(ecume, (5, 3), (0, 1)), 2.2) - ecume * 0.6, 0, 1) * 0.42)
    im = poser(im, rvb('#F3E6CB'), ecume * 0.97)
    # La vanille : des grains de trois tailles, avec leur ombre et leur point de lumière
    y, x = np.mgrid[0:N, 0:N].astype(float)
    grains, point = np.zeros((N, N)), np.zeros((N, N))
    for _ in range(74):
        px, py, g = alea.random() * N, alea.random() * N, (1.0, 1.4, 2.0)[min(2, int(alea.random() ** 1.6 * 3))]
        dx, dy = (x - px + N / 2) % N - N / 2, (y - py + N / 2) % N - N / 2
        t, e = alea.random() * np.pi, 1 + alea.random() * 0.8
        grains = np.maximum(grains, 1 - lisse(np.hypot((dx * np.cos(t) + dy * np.sin(t)) / e, dy * np.cos(t) - dx * np.sin(t)), g - 0.55, g + 0.5))
        point = np.maximum(point, 1 - lisse(np.hypot(dx + g * 0.4, dy + g * 0.45), 0.2, g * 0.55))
    im = poser(im, rvb('#7A4E1C'), np.clip(flou(np.roll(grains, (2, 1), (0, 1)), 1.2) - grains, 0, 1) * 0.5)
    im = poser(im, rvb('#2E1C0E'), grains * 0.9)
    im = poser(im, rvb('#9A7442'), point * grains * 0.7)
    return Image.fromarray((np.clip(im, 0, 1) * 255).astype(np.uint8))


if __name__ == '__main__':
    t = creme()
    if '--vue' in sys.argv:
        W = Image.new('RGB', (2 * N, 2 * N)); [W.paste(t, (i * N, j * N)) for i in range(2) for j in range(2)]; W.save(sys.argv[sys.argv.index('--vue') + 1])
    else:
        d = SOLS / 'mer-de-creme-creme.webp'; t.save(d, quality=90, method=6); print(d.name, d.stat().st_size)
