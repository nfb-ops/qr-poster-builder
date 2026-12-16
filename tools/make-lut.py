#!/usr/bin/env python3
"""Строит public/print-lut.js: 3D LUT 33x33x33x4 (sRGB -> CMYK, ISO Coated v2 300%) + карту «серый -> только K».
Запуск: python3 tools/make-lut.py (нужны Pillow с lcms, numpy и профиль ISOcoated_v2_300_eci.icc)
Рендеринг: относительный колориметрический + компенсация чёрной точки. TAC <= 300%."""
import base64, os, sys
import numpy as np
from PIL import Image, ImageCms

PROFILE = '/Library/ColorSync/Profiles/ISOcoated_v2_300_eci.icc'
OUT = os.path.join(os.path.dirname(os.path.abspath(__file__)), '..', 'public', 'print-lut.js')
N = 33
FLAGS = ImageCms.Flags.BLACKPOINTCOMPENSATION | ImageCms.Flags.HIGHRESPRECALC


def srgb_to_cmyk():
    return ImageCms.buildTransform(ImageCms.createProfile('sRGB'), ImageCms.getOpenProfile(PROFILE), 'RGB', 'CMYK',
                                   renderingIntent=ImageCms.Intent.RELATIVE_COLORIMETRIC, flags=FLAGS)


def convert(tr, rgb):
    """rgb: (n,3) uint8 -> (n,4) uint8 (255 = 100% краски)"""
    n = rgb.shape[0]
    im = Image.fromarray(rgb.reshape(1, n, 3), 'RGB')
    return np.asarray(ImageCms.applyTransform(im, tr)).reshape(n, 4)


def limit_tac(cmyk, limit=300):
    """Сумма красок <= limit% с запасом на округление при интерполяции (3 единицы)."""
    c = cmyk.astype(np.int32)
    cap = int(limit * 255 / 100) - 3
    s = c.sum(axis=1)
    over = s > cap
    if over.any():
        # срезаем CMY пропорционально, K не трогаем
        cmy = c[over, :3]
        room = np.maximum(cap - c[over, 3], 0)
        sc = room / np.maximum(cmy.sum(axis=1), 1)
        c[over, :3] = np.floor(cmy * sc[:, None]).astype(np.int32)
    return c.astype(np.uint8)


def build_kmap():
    """gray(0..255) -> K (0..255): K-only той же светлоты, что серый sRGB (чёрная точка растянута на K100)."""
    prof = ImageCms.getOpenProfile(PROFILE)
    lab = ImageCms.createProfile('LAB')
    k2lab = ImageCms.buildTransform(prof, lab, 'CMYK', 'LAB', renderingIntent=ImageCms.Intent.RELATIVE_COLORIMETRIC, flags=FLAGS)
    s2lab = ImageCms.buildTransform(ImageCms.createProfile('sRGB'), lab, 'RGB', 'LAB', renderingIntent=ImageCms.Intent.RELATIVE_COLORIMETRIC)
    ks = np.zeros((1, 256, 4), np.uint8); ks[0, :, 3] = np.arange(256)
    LK = np.asarray(ImageCms.applyTransform(Image.fromarray(ks, 'CMYK'), k2lab))[0, :, 0].astype(float) * 100 / 255  # убывает с K
    gs = np.zeros((1, 256, 3), np.uint8); gs[0] = np.arange(256)[:, None]
    LG = np.asarray(ImageCms.applyTransform(Image.fromarray(gs, 'RGB'), s2lab))[0, :, 0].astype(float) * 100 / 255
    lmin = LK[255]
    target = lmin + LG / 100.0 * (100 - lmin)
    kmap = np.zeros(256, np.uint8)
    for g in range(256):
        kmap[g] = int(np.argmin(np.abs(LK - target[g])))
    kmap[255] = 0; kmap[0] = 255
    kmap = np.maximum.accumulate(kmap[::-1])[::-1]  # монотонно не растёт с ростом g
    return kmap, lmin


def main():
    tr = srgb_to_cmyk()
    ax = (np.arange(N) * 255.0 / (N - 1)).round().astype(np.uint8)
    r, g, b = np.meshgrid(ax, ax, ax, indexing='ij')
    rgb = np.stack([r, g, b], -1).reshape(-1, 3)
    lut = limit_tac(convert(tr, rgb))
    lut[-1] = 0  # белый 255,255,255 -> 0,0,0,0 ровно
    assert lut[-1].sum() == 0 and lut.reshape(-1, 4)[:, :].astype(int).sum(axis=1).max() <= 765
    kmap, lmin = build_kmap()
    js = ('/* Сгенерировано print/make-lut.py. sRGB -> CMYK, ISO Coated v2 300%% (ECI), relative colorimetric + BPC.\n'
          '   LUT %d^3 x 4 байта, порядок r,g,b (b быстрее всех), 255 = 100%% краски; kmap: серый 0..255 -> K для чёрного только на K. */\n'
          'window.PRINT_LUT = {n:%d,data:"%s",kmap:"%s"};\n') % (N, N, base64.b64encode(lut.tobytes()).decode(), base64.b64encode(kmap.tobytes()).decode())
    with open(OUT, 'w') as f:
        f.write(js)
    print('written', os.path.abspath(OUT), len(js), 'bytes; white', lut[-1], 'black', lut[0], 'maxTAC%', lut.astype(int).sum(1).max() * 100 / 255, 'K-only L* min', round(lmin, 1))
    print('kmap samples', {g: int(kmap[g]) for g in (0, 32, 64, 128, 192, 224, 250, 255)})

main()
