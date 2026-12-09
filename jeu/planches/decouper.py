"""Découpe les planches (fond vert #00FF00) en images détourées, et convertit décors et scènes en JPG.

Usage : python -I jeu/planches/decouper.py   (depuis la racine du dépôt)
"""
import pathlib

import numpy as np
from PIL import Image
from scipy import ndimage

HERE = pathlib.Path(__file__).parent
OUT = HERE.parent / 'assets'

# planche : (colonnes, lignes, noms dans l'ordre de lecture)
SHEETS = {
    '07-directrice': (3, 2, ['ceo-idle', 'ceo-arms', 'ceo-surprised', 'ceo-phone', 'ceo-point', 'ceo-clap']),
    '08-consultants': (4, 2, ['consultant-walk-1', 'consultant-walk-2', 'consultant-attack', 'consultant-dizzy',
                              'consultante-walk-1', 'consultante-walk-2', 'consultante-attack', 'consultante-dizzy']),
    '09-allies': (4, 2, ['ngo-umbrella', 'ngo-usb', 'intern-wet', 'guard-keys',
                         'hero-sit-rain', 'hero-drawing', 'hero-proof', 'hero-donuts']),
    '10-rh-plus': (3, 2, ['rh-usb', 'rh-shredder', 'rh-present', 'rh-stamp-rage', 'rh-phone-final', 'rh-pajamas']),
    '11-objets': (4, 2, ['page-baobab', 'usb-key', 'drawing', 'badge', 'report', 'stamp-floor', 'umbrella', 'donuts-bag']),
    # Mouvements (planches 14 à 21). Coups : un coup par colonne, armer / frapper / revenir de haut en bas.
    '14-leon-marche': (4, 2, [f'hero-step-{i}' for i in range(1, 7)] + ['hero-run-1', 'hero-run-2']),
    '15-leon-poings': (4, 3, [f'hero-{c}-{r}' for r in (1, 2, 3) for c in ('jab', 'cross', 'hook', 'uppercut')]),
    '15b-leon-pieds': (4, 3, [f'hero-{c}-{r}' for r in (1, 2, 3) for c in ('frontkick', 'lowkick', 'roundhouse', 'flykick')]),
    **{sheet: (4, 2, [f'{who}-step-{i}' for i in range(1, 7)] + [f'{who}-hit', f'{who}-down'])
       for sheet, who in [('16-kevin', 'intern'), ('17-ngo', 'accountant'), ('18-roger', 'guard'),
                          ('19-consultant', 'consultant'), ('20-consultante', 'consultante')]},
    '21-rh': (4, 2, [f'rh-step-{i}' for i in range(1, 7)] + ['rh-kicked', 'rh-charge']),
}
# Mise à l'échelle des planches de mouvements : (image de la planche, image déjà en jeu) dans la même attitude,
# pour que le personnage garde sa taille en changeant de pose.
MATCH = {'14-leon-marche': ('hero-step-1', 'hero-walk-1'), '15-leon-poings': ('hero-jab-3', 'hero-idle'),
         '15b-leon-pieds': ('hero-frontkick-3', 'hero-idle'), '21-rh': ('rh-step-3', 'rh-idle'),
         **{s: (f'{w}-step-1', f'{w}-walk-1') for s, w in [('16-kevin', 'intern'), ('17-ngo', 'accountant'),
            ('18-roger', 'guard'), ('19-consultant', 'consultant'), ('20-consultante', 'consultante')]}}
JPGS = {
    '12-bg-office': 'bg-office', '12-bg-parking': 'bg-parking', '12-bg-boardroom': 'bg-boardroom',
    '12-bg-home-night': 'bg-home-night', '13-scene-kevin-sms': 'scene-kevin-sms', '13-scene-elevator': 'scene-elevator',
    '13-scene-rain': 'scene-rain', '13-scene-boardroom': 'scene-boardroom', '13-scene-postcredit': 'scene-postcredit',
}


def key_green(rgb, everywhere=False):
    """Alpha à partir du vert (bords doux) et suppression du reflet vert sur les contours."""
    r, g, b = (rgb[..., i].astype(np.float32) for i in range(3))
    excess = g - np.maximum(r, b)  # ~255 sur le fond, <= 0 sur les personnages
    # on ne touche qu'au fond vert vif et à une bande de 3 px autour : le tailleur vert de Mme Ngo reste vert
    bg = (g > 170) & (excess > 110)
    zone = np.ones_like(bg) if everywhere else ndimage.binary_dilation(bg, iterations=3)
    alpha = np.where(zone, np.clip(1 - (excess - 35) / 90, 0, 1), 1)
    spill = zone & (excess > 0)
    out = rgb.astype(np.float32)
    out[..., 1] = np.where(spill, np.maximum(r, b) + np.minimum(excess, 0), g)  # vert ramené au niveau du rouge/bleu
    return out.clip(0, 255).astype(np.uint8), (alpha * 255).astype(np.uint8)


# Le 2e pas des consultants regarde à droite sur la planche : on le retourne (les ennemis marchent vers la gauche).
FLIP = {'consultant-walk-2', 'consultante-walk-2'}


def cut(name, cols, rows, names):
    im = np.array(Image.open(HERE / f'{name}.webp').convert('RGB'))
    h, w = im.shape[:2]
    rgb, alpha = key_green(im, everywhere=name == '11-objets')  # aucun objet n'est vert
    cw, ch = w / cols, h / rows
    if name == '11-objets':  # traits de grille blancs entre les cases
        for c in range(1, cols):
            alpha[:, int(c * cw) - 8:int(c * cw) + 8] = 0
        for r in range(1, rows):
            alpha[int(r * ch) - 8:int(r * ch) + 8, :] = 0
    solid = alpha > 128
    # relie les petits morceaux proches (étoiles, feuilles) à leur personnage
    labels, n = ndimage.label(ndimage.binary_dilation(solid, iterations=6))
    labels = np.where(alpha > 0, labels, 0)
    sizes = ndimage.sum(solid, labels, range(1, n + 1))
    centers = ndimage.center_of_mass(solid, labels, range(1, n + 1))
    cell_of = {}
    for i, (size, (cy, cx)) in enumerate(zip(sizes, centers), start=1):
        if size < 150 or np.isnan(cx):
            continue  # poussière
        cell_of[i] = min(int(cy // ch), rows - 1) * cols + min(int(cx // cw), cols - 1)
    crops = {}
    for k, out_name in enumerate(names):
        keep = [i for i, c in cell_of.items() if c == k]
        mask = np.isin(labels, keep)
        ys, xs = np.nonzero(mask)
        assert len(xs), f'{out_name}: case vide'
        x0, x1, y0, y1 = max(xs.min() - 3, 0), min(xs.max() + 4, w), max(ys.min() - 3, 0), min(ys.max() + 4, h)
        rgba = np.dstack([rgb, np.where(mask, alpha, 0)])[y0:y1, x0:x1]
        img = Image.fromarray(rgba, 'RGBA')
        if out_name in FLIP: img = img.transpose(Image.Transpose.FLIP_LEFT_RIGHT)
        crops[out_name] = img
    k = 1
    if name in MATCH:
        mine, ref = MATCH[name]
        k = Image.open(OUT / f'{ref}.png').height / crops[mine].height
    for out_name, img in crops.items():
        if k != 1: img = img.resize((round(img.width * k), round(img.height * k)), Image.Resampling.LANCZOS)
        img.save(OUT / f'{out_name}.png', optimize=True)
        print(f'{out_name}.png  {img.width}x{img.height}  (x{k:.2f})')


import sys
ONLY = set(sys.argv[1:]) or None  # python -I jeu/planches/decouper.py 14-leon-marche : une seule planche
for name, (cols, rows, names) in SHEETS.items():
    if not ONLY or name in ONLY: cut(name, cols, rows, names)
for src, dst in JPGS.items():
    if ONLY: break
    Image.open(HERE / f'{src}.webp').convert('RGB').save(OUT / f'{dst}.jpg', quality=88)
    print(f'{dst}.jpg')
