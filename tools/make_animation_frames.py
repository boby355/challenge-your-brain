#!/usr/bin/env python3
"""Make the closed-eyes and talking-mouth stickers, and the blink/talk frames.

Both stickers are copied from the artist's sheets (nothing is drawn). The 15 face
PNGs are only read. Run after split_stickers.py, from the project root.
"""
from pathlib import Path
import numpy as np
from PIL import Image
from scipy import ndimage

ROOT = Path('assets/stickers')
FACES = ROOT / 'faces'
SIZE, ANCHOR = (320, 340), (160, 140)
NO_BLINK = {'laughing'}                      # eyes are already closed


def cut(sheet, box):
    """The largest shape inside a box of a sheet, with its soft rim."""
    a = np.array(Image.open(ROOT / 'source' / sheet).convert('RGBA').crop(box))
    lab, n = ndimage.label(a[:, :, 3] > 10)
    big = 1 + int(np.argmax(ndimage.sum(np.ones_like(lab), lab, range(1, n + 1))))
    a[~ndimage.binary_dilation(lab == big, iterations=1), 3] = 0
    im = Image.fromarray(a)
    return im.crop(im.getchannel('A').getbbox())


lid = cut('face_sheet_extra.png', (822, 645, 950, 696))     # one closed eye
mouth = cut('face_sheet.png', (1050, 870, 1125, 955))       # small open mouth


def split(a):
    """Boolean masks of the eyes and the mouth of one face image."""
    alpha = a[:, :, 3] > 10
    lab, n = ndimage.label(alpha)
    eyes, mouth_mask = np.zeros_like(alpha), np.zeros_like(alpha)
    r, g, b = (a[:, :, i].astype(int) for i in range(3))
    brown = alpha & (r > 30) & (r < 140) & (r >= g) & (r >= b - 6)
    for i in range(1, n + 1):
        part = lab == i
        ys, xs = np.nonzero(part)
        if len(ys) < 30:
            continue
        cy = ys.mean()
        if cy > ANCHOR[1] + 48:
            mouth_mask |= part
        elif ys.max() - ys.min() > 80:       # eye (maybe joined to its eyebrow)
            oy, ox = np.ogrid[-5:6, -5:6]
            core = ndimage.binary_opening(part & brown, structure=ox * ox + oy * oy <= 27)
            top, _ = ndimage.label(core)
            keep = [k for k in range(1, top.max() + 1)
                    if np.nonzero(top == k)[0].mean() < ANCHOR[1] - 30]
            if not keep:                     # an eye on its own
                eyes |= part
                continue
            # Joined to the eyebrow: the eye is its bright area plus the outline.
            bright = part & ((r > 150) | (b > r + 40))
            yy, xx = np.ogrid[-12:13, -12:13]
            near = ndimage.binary_dilation(ndimage.binary_fill_holes(bright),
                                           structure=xx * xx + yy * yy <= 144)
            core = ndimage.binary_dilation(np.isin(top, keep), structure=np.ones((3, 3)), iterations=5) & part & ~bright
            eye = part & near & ~core
            rest, _ = ndimage.label(part & ~eye)
            brows = np.isin(rest, np.unique(rest[core & (rest > 0)]))
            eyes |= part & ~brows
        elif cy > ANCHOR[1] - 40:
            eyes |= part
    return eyes, mouth_mask


def bbox_centre(mask):
    ys, xs = np.nonzero(mask)
    return (int(xs.min() + xs.max()) // 2, int(ys.min() + ys.max()) // 2,
            int(ys.max() - ys.min()))


def erase(a, mask):
    out = a.copy()
    hole = ndimage.binary_dilation(mask, iterations=2)
    hole = ndimage.median_filter(hole.astype(np.uint8), size=9) | ndimage.binary_dilation(mask)
    soft = ndimage.gaussian_filter(hole.astype(float), 0.8)   # anti-aliased cut
    out[:, :, 3] = (out[:, :, 3] * (1 - soft)).astype(np.uint8)
    return Image.fromarray(out)


def closed_eyes(eyes):
    layer = Image.new('RGBA', SIZE)
    for side, im in ((slice(0, ANCHOR[0]), lid.transpose(Image.FLIP_LEFT_RIGHT)),
                     (slice(ANCHOR[0], None), lid)):
        half = np.zeros_like(eyes)
        half[:, side] = eyes[:, side]
        x, y, h = bbox_centre(half)
        layer.alpha_composite(im, (x - im.width // 2, y - im.height // 2 + h // 8))
    return layer


def open_mouth(mouth_mask):
    layer = Image.new('RGBA', SIZE)
    x, y, _ = bbox_centre(mouth_mask)
    layer.alpha_composite(mouth, (x - mouth.width // 2, y - mouth.height // 2))
    return layer


for folder in ('blink', 'talk', 'blink_talk'):
    (ROOT / folder).mkdir(exist_ok=True)

for path in sorted(FACES.glob('*.png')):
    name = path.stem
    a = np.array(Image.open(path).convert('RGBA'))
    eyes, mouth_mask = split(a)
    talk = erase(a, mouth_mask)
    talk.alpha_composite(open_mouth(mouth_mask))
    talk.save(ROOT / 'talk' / path.name, optimize=True)
    if name not in NO_BLINK:
        for source, folder in ((a, 'blink'), (np.array(talk), 'blink_talk')):
            frame = erase(source, eyes)
            frame.alpha_composite(closed_eyes(eyes))
            frame.save(ROOT / folder / path.name, optimize=True)
    if name == 'neutral':                    # the two new stickers on their own
        closed_eyes(eyes).save(ROOT / 'eyes_closed.png', optimize=True)
        open_mouth(mouth_mask).save(ROOT / 'mouth_talk.png', optimize=True)
