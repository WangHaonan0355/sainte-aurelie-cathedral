#!/usr/bin/env python3
# -*- coding: utf-8 -*-
"""Typography for 'Sainte-Aurélie — Lumière & Première Neige'.
Renders RGBA title cards (2x supersampled -> 960x402) with Pillow:
  opening title, 10 chapter cards, 11 poetic captions, end credits.
Writes movie/titles/*.png + timeline.json (start, dur, fadeIn, fadeOut).
"""
import json
import os
import numpy as np
from PIL import Image, ImageDraw, ImageFont, ImageFilter

S = 2                      # supersample
HI = os.environ.get('HI') == '1'   # HI=1 -> save native 1920x804 cards (for the 1080p master)
W, H = 960, 402
OUT = '/workspace/movie/titles'
os.makedirs(OUT, exist_ok=True)

SERIF = '/usr/share/fonts/opentype/urw-base35/P052-Roman.otf'
SERIF_I = '/usr/share/fonts/opentype/urw-base35/P052-Italic.otf'
CJK = '/usr/share/fonts/opentype/noto/NotoSerifCJK-Regular.ttc'

_fc = {}
def font(kind, px):
    key = (kind, px)
    if key not in _fc:
        if kind == 'cjk':
            _fc[key] = ImageFont.truetype(CJK, int(round(px * S)), index=2)
        elif kind == 'ita':
            _fc[key] = ImageFont.truetype(SERIF_I, int(round(px * S)))
        else:
            _fc[key] = ImageFont.truetype(SERIF, int(round(px * S)))
    return _fc[key]

CREAM = (247, 240, 226)
GOLD = (214, 176, 106)
DIM = (229, 217, 199)

def _tracked_width(text, f, tr):
    w = 0.0
    for ch in text:
        w += f.getlength(ch) + tr
    return w - tr if text else 0.0

def T(text, kind, px, tr=0.0, color=CREAM, alpha=0.95, cx=480, y=100, align='center', shadow=True):
    """Text item. tr / cx / y are in 1x pixels."""
    return dict(kind='t', text=text, font=font(kind, px), tr=tr * S, color=color, alpha=alpha,
                cx=cx, y=y, align=align, shadow=shadow, px=px)

def RULE(cx=480, y=100, half=64, color=GOLD, alpha=0.85, thick=1.0, diamond=True):
    return dict(kind='r', cx=cx, y=y, half=half, color=color, alpha=alpha, thick=thick, diamond=diamond)

def _scrim_layer(scrims):
    """scrims: list of ('ellipse', cx, cy, rx, ry, alpha) in 1x px"""
    if not scrims:
        return None
    yy, xx = np.mgrid[0:H * S, 0:W * S].astype(np.float32)
    xx /= S; yy /= S
    a = np.zeros((H * S, W * S), dtype=np.float32)
    for sc in scrims:
        _, cx, cy, rx, ry, al = sc
        d = ((xx - cx) / rx) ** 2 + ((yy - cy) / ry) ** 2
        a = np.maximum(a, al * np.clip(1.0 - d, 0.0, 1.0) ** 1.3)
    arr = np.zeros((H * S, W * S, 4), dtype=np.uint8)
    arr[..., 3] = np.clip(a * 255.0, 0, 255).astype(np.uint8)
    return Image.fromarray(arr, 'RGBA')

def render_card(name, items, scrims=None):
    img = Image.new('RGBA', (W * S, H * S), (0, 0, 0, 0))
    sh = Image.new('RGBA', (W * S, H * S), (0, 0, 0, 0))
    sh2 = Image.new('RGBA', (W * S, H * S), (0, 0, 0, 0))
    dt = ImageDraw.Draw(img)
    ds = ImageDraw.Draw(sh)
    ds2 = ImageDraw.Draw(sh2)
    for it in items:
        if it['kind'] == 't':
            f = it['font']
            w = _tracked_width(it['text'], f, it['tr'])
            cx = it['cx'] * S
            if it['align'] == 'center':
                x = cx - w / 2
            elif it['align'] == 'right':
                x = cx - w
            else:
                x = cx
            y = it['y'] * S
            col = it['color']
            a = int(round(255 * it['alpha']))
            for ch in it['text']:
                if ch != ' ':
                    dt.text((x, y), ch, font=f, fill=(col[0], col[1], col[2], a))
                    if it['shadow']:
                        ds.text((x, y + 1.9 * S), ch, font=f, fill=(0, 0, 0, int(a * 0.80)))
                        ds2.text((x, y + 0.7 * S), ch, font=f, fill=(0, 0, 0, int(a * 0.55)))
                x += f.getlength(ch) + it['tr']
        elif it['kind'] == 'r':
            cx = it['cx'] * S
            y = it['y'] * S
            half = it['half'] * S
            th = max(1, int(round(it['thick'] * S)))
            a = int(round(255 * it['alpha']))
            col = (it['color'][0], it['color'][1], it['color'][2], a)
            dt.line([(cx - half, y), (cx + half, y)], fill=col, width=th)
            ds.line([(cx - half, y + 1.4 * S), (cx + half, y + 1.4 * S)], fill=(0, 0, 0, int(a * 0.5)), width=th + S // 2)
            ds2.line([(cx - half, y + 0.6 * S), (cx + half, y + 0.6 * S)], fill=(0, 0, 0, int(a * 0.4)), width=th + 1)
            if it['diamond']:
                d = 3.2 * S
                dt.polygon([(cx, y - d), (cx + d, y), (cx, y + d), (cx - d, y)], fill=col)
    # soft shadow + tight shadow
    sh = sh.filter(ImageFilter.GaussianBlur(radius=2.9 * S))
    sh2 = sh2.filter(ImageFilter.GaussianBlur(radius=0.75 * S))
    out = Image.new('RGBA', (W * S, H * S), (0, 0, 0, 0))
    sc = _scrim_layer(scrims)
    if sc is not None:
        out.alpha_composite(sc)
    out.alpha_composite(sh)
    out.alpha_composite(sh2)
    out.alpha_composite(img)
    if not HI:
        out = out.resize((W, H), Image.LANCZOS)
    p = os.path.join(OUT, name)
    out.save(p)
    return out

timeline = []
def add(name, start, dur, fi, fo, items, scrims=None):
    render_card(name, items, scrims)
    timeline.append(dict(file=name, start=round(start, 2), dur=round(dur, 2), fadeIn=round(fi, 2), fadeOut=round(fo, 2)))

# ---------------------------------------------------------------- opening
add('t00_open.png', 0.9, 6.4, 1.3, 1.5, [
    T('UNE CATHÉDRALE IMAGINAIRE', 'serif', 10.0, 3.4, CREAM, 0.92, 480, 84),
    T('SAINTE-AURÉLIE', 'serif', 45, 5.5, CREAM, 0.98, 480, 106),
    RULE(480, 176, 76, GOLD, 0.92),
    T('流光与初雪', 'cjk', 21.5, 13, CREAM, 0.98, 480, 190),
    T('LUMIÈRE & PREMIÈRE NEIGE', 'serif', 10.0, 3.3, DIM, 0.92, 480, 228),
    T('ONZE TABLEAUX  ·  111 SECONDES', 'serif', 8.8, 2.7, CREAM, 0.90, 480, 360, shadow=True),
], scrims=[('ellipse', 480, 162, 500, 168, 0.68), ('ellipse', 480, 384, 430, 84, 0.62)])

# ---------------------------------------------------------------- chapters (lower-left)
chapters = [
    ('t01_ch2.png', 11.3, 'II', 'LA PLACE', '广场'),
    ('t02_ch3.png', 20.2, 'III', 'LE BASSIN', '镜池'),
    ('t03_ch4.png', 28.7, 'IV', "L'AVERSE", '白昼骤雨'),
    ('t04_ch5.png', 38.2, 'V', "L'OR SUR L'EAU", '河面流金'),
    ('t05_ch6.png', 51.2, 'VI', "L'ORAGE", '暮色雷雨'),
    ('t06_ch7.png', 60.8, 'VII', 'PREMIÈRE NEIGE', '初雪'),
    ('t07_ch8.png', 70.1, 'VIII', 'LA VILLE BLANCHE', '雪落全城'),
    ('t08_ch9.png', 78.8, 'IX', 'LA NEF', '烛光中殿'),
    ('t09_ch10.png', 87.2, 'X', 'CLAIR DE LUNE', '月夜静河'),
    ('t10_ch11.png', 98.4, 'XI', 'AURORE', '雪后晨光'),
]
for fn, st, num, latin, zh in chapters:
    add(fn, st, 3.9, 0.7, 0.8, [
        RULE(86, 278, 26, GOLD, 0.95, 1.1, diamond=False),
        T(num, 'serif', 13.5, 2.4, GOLD, 1.0, 60, 286, align='left'),
        T(latin, 'serif', 12.5, 3.8, CREAM, 0.98, 60, 310, align='left'),
        T(zh, 'cjk', 15.5, 5.2, DIM, 0.95, 61, 331, align='left'),
    ], scrims=[('ellipse', 55, 332, 345, 138, 0.72)])

# ---------------------------------------------------------------- poetic captions (bottom centre)
captions = [
    ('t20_cap1.png', 15.2, 3.6, '光，是最好的建筑师。', 'La lumière est le premier architecte.'),
    ('t21_cap2.png', 24.1, 3.4, '一池静水，盛下整座天堂。', 'Un bassin tranquille où tient tout le ciel.'),
    ('t22_cap3.png', 32.8, 3.9, '雨落下来，整座城都成了镜子。', 'Sous la pluie, la ville devient miroir.'),
    ('t23_cap4.png', 42.6, 3.6, '落日把一条河，点成了金。', 'Le couchant change la rivière en or.'),
    ('t24_cap5.png', 46.5, 3.6, '每一道波光，都是它写的诗。', 'Chaque reflet est un vers de lumière.'),
    ('t25_cap6.png', 55.2, 3.8, '雷霆，是天空的管风琴。', "Le tonnerre est l'orgue du ciel."),
    ('t26_cap7.png', 64.8, 3.8, '雪落无声，灯火便替它说话。', 'La neige se tait ; les lanternes parlent.'),
    ('t27_cap8.png', 74.2, 3.4, '世界，安静了一度。', "Le monde baisse d'un ton."),
    ('t28_cap9.png', 82.6, 3.4, '烛火替雪，守着人间。', 'Les cierges veillent sur le monde.'),
    ('t29_cap10.png', 91.4, 3.8, '月光替灯，星辰为岸。', 'La lune pour lampe, les étoiles pour rivage.'),
    ('t30_cap11.png', 102.2, 4.6, '雪停了，天亮了。', "La neige s'est tue ; le jour se lève."),
]
for fn, st, du, zh, fr in captions:
    add(fn, st, du, 0.8, 0.9, [
        T(zh, 'cjk', 17.0, 4.4, CREAM, 0.98, 480, 319),
        T(fr, 'ita', 11.0, 1.3, DIM, 0.92, 480, 348),
    ], scrims=[('ellipse', 480, 350, 440, 96, 0.85)])

# ---------------------------------------------------------------- end card
add('t40_end.png', 105.6, 5.4, 1.2, 1.5, [
    T('F I N', 'serif', 10.5, 5.4, (240, 214, 150), 0.98, 480, 62),
    T('SAINTE-AURÉLIE', 'serif', 28, 4.6, CREAM, 0.98, 480, 84),
    RULE(480, 126, 58, GOLD, 0.92),
    T('流光与初雪', 'cjk', 16, 9.0, CREAM, 0.98, 480, 138),
    T('LUMIÈRE & PREMIÈRE NEIGE', 'serif', 8.6, 2.8, DIM, 0.9, 480, 167),
    T('影像 · 代码生成 — 无外部素材', 'cjk', 11.5, 2.0, DIM, 0.94, 480, 208),
    T('水 · 雨 · 雪 · 云 · 光 · 声 — 皆由代码写成', 'cjk', 11.5, 1.6, DIM, 0.94, 480, 232),
    T('340 万三角面 · 11 镜 · 111 秒 · 24 帧', 'cjk', 11.5, 1.6, DIM, 0.94, 480, 256),
    T('THREE.JS r170 · FFMPEG · RENDU SANS GPU · 2026', 'serif', 8.8, 2.5, DIM, 0.82, 480, 288),
], scrims=[('ellipse', 480, 68, 190, 46, 0.66), ('ellipse', 480, 96, 430, 96, 0.46), ('ellipse', 480, 186, 480, 214, 0.82), ('ellipse', 480, 282, 420, 88, 0.74)])

with open(os.path.join(OUT, 'timeline.json'), 'w') as f:
    json.dump(timeline, f, ensure_ascii=False, indent=1)
print('cards:', len(timeline))

# ---------------------------------------------------------------- preview composite (for visual QA)
if True:
    prev = [
        ('t00_open.png', '/workspace/renders/x_13.jpg', 'prev_open.jpg'),
        ('t01_ch2.png', '/workspace/renders/x_13.jpg', 'prev_ch2.jpg'),
        ('t04_ch5.png', '/workspace/renders/x_40.jpg', 'prev_ch5.jpg'),
        ('t22_cap3.png', '/workspace/renders/y_32.jpg', 'prev_cap3.jpg'),
        ('t30_cap11.png', '/workspace/renders/z_104.jpg', 'prev_cap11.jpg'),
        ('t40_end.png', '/workspace/renders/z_107.jpg', 'prev_end.jpg'),
    ]
    for card, frame, outn in prev:
        if not os.path.exists(frame):
            continue
        bg = Image.open(frame).convert('RGBA').resize((W, H), Image.LANCZOS)
        ov = Image.open(os.path.join(OUT, card))
        bg.alpha_composite(ov)
        bg.convert('RGB').save(os.path.join(OUT, outn), quality=90)
        print('preview', outn)
