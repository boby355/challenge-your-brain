#!/usr/bin/env python3
"""Cut the 15-face sheet into one transparent PNG per expression, aligned on the eyes.
No pixel is redrawn or rescaled. Run from the project root: python3 tools/split_stickers.py
"""
from pathlib import Path
import numpy as np
from PIL import Image
from scipy import ndimage

SHEET = Path('assets/stickers/source/face_sheet.png')
OUT = Path('assets/stickers/faces')
CANVAS = (320, 340)     # width, height of every face image
ANCHOR = (160, 140)     # where the point between the eyes lands
# state: (column, row, eye-centre x, eye-centre y) on the sheet
FACES = {
    'neutral': (0, 0, 172, 170), 'happy': (1, 0, 476, 150), 'laughing': (2, 0, 770, 150),
    'angry': (3, 0, 1074, 157), 'shocked': (4, 0, 1380, 142),
    'thinking': (0, 1, 166, 475), 'confused': (1, 1, 485, 500), 'arrogant': (2, 1, 776, 482),
    'smug': (3, 1, 1079, 498), 'sad': (4, 1, 1386, 500),
    'surrender': (0, 2, 176, 832), 'hopeful': (1, 2, 483, 818), 'bored': (2, 2, 783, 838),
    'surprised': (3, 2, 1086, 815), 'annoyed': (4, 2, 1381, 825),
}
COLS = [0, 320, 625, 930, 1235, 1536]
ROWS = [0, 340, 660, 1024]

sheet = np.array(Image.open(SHEET).convert('RGBA'))
solid = sheet[:, :, 3] > 10
labels, n = ndimage.label(solid)
centres = ndimage.center_of_mass(solid, labels, range(1, n + 1))
# Keep the soft anti-aliased rim around each shape with its own shape.
_, (iy, ix) = ndimage.distance_transform_edt(labels == 0, return_indices=True)
owner = labels[iy, ix]

OUT.mkdir(parents=True, exist_ok=True)
for name, (col, row, ax, ay) in FACES.items():
    ids = [i + 1 for i, (y, x) in enumerate(centres)
           if COLS[col] <= x < COLS[col + 1] and ROWS[row] <= y < ROWS[row + 1]]
    face = sheet.copy()
    face[~np.isin(owner, ids), 3] = 0
    face[face[:, :, 3] < 3, 3] = 0
    out = Image.new('RGBA', CANVAS)
    out.paste(Image.fromarray(face), (ANCHOR[0] - ax, ANCHOR[1] - ay))
    a = np.array(out)
    lost = int((face[:, :, 3] > 10).sum() - (a[:, :, 3] > 10).sum())
    assert lost == 0, f'{name}: {lost} pixels cut off'
    # Bleed edge colours into transparent pixels so filtering leaves no dark fringe.
    _, (by, bx) = ndimage.distance_transform_edt(a[:, :, 3] < 128, return_indices=True)
    clear = a[:, :, 3] == 0
    a[:, :, :3][clear] = a[:, :, :3][by[clear], bx[clear]]
    Image.fromarray(a).save(OUT / f'{name}.png', optimize=True)
    print(name, len(ids), 'parts')
