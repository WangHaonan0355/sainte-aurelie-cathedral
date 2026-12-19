#!/usr/bin/env python3
"""Overlay typography + hook + captions + end card onto the 1080x1920 short-film frames.
usage: python short_post.py --frames dir --out dir [--from N --to N] [--timeline json]"""
import os, sys, json, argparse, time
from PIL import Image, ImageDraw, ImageFont, ImageEnhance, ImageFilter
import numpy as np

ROOT = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
ap = argparse.ArgumentParser()
ap.add_argument('--frames', default=os.path.join(ROOT, 'movie_short', 'frames_1080'))
ap.add_argument('--out', default=os.path.join(ROOT, 'movie_short', 'with_titles'))
ap.add_argument('--timeline', default=os.path.join(ROOT, 'movie_short', 'short_timeline.json'))
ap.add_argument('--from', dest='frm', type=int, default=0)
ap.add_argument('--to', dest='to', type=int, default=-1)
ap.add_argument('--force', action='store_true')
ap.add_argument('--debug-times', default='', help='comma list of seconds: write single png/jpg previews into out/preview')
args = ap.parse_args()
os.makedirs(args.out, exist_ok=True)
TL = json.load(open(args.timeline, encoding='utf-8'))
FPS = TL['fps']; W = TL['width']; H = TL['height']; TOTAL = TL['total']
SHOTS = TL['shots']

FONTS = [
    os.path.join(os.environ.get('WINDIR', 'C:\\Windows'), 'Fonts', 'HarmonyOS_Sans_SC_Bold.ttf'),
    os.path.join(os.environ.get('WINDIR', 'C:\\Windows'), 'Fonts', 'msyhbd.ttc'),
]
FONTS_MED = [
    os.path.join(os.environ.get('WINDIR', 'C:\\Windows'), 'Fonts', 'HarmonyOS_Sans_SC_Medium.ttf'),
    os.path.join(os.environ.get('WINDIR', 'C:\\Windows'), 'Fonts', 'msyh.ttc'),
]
FONTS_SERIF = [
    os.path.join(os.environ.get('WINDIR', 'C:\\Windows'), 'Fonts', '方正粗黑宋简体.ttf'),
    os.path.join(os.environ.get('WINDIR', 'C:\\Windows'), 'Fonts', 'msyhbd.ttc'),
]
def pick(cands):
    for p in cands:
        if os.path.exists(p): return p
    return cands[-1]
F_BOLD = pick(FONTS); F_MED = pick(FONTS_MED); F_SERIF = pick(FONTS_SERIF)
print('fonts:', F_BOLD, '|', F_MED, '|', F_SERIF)

GOLD = (255, 214, 120, 255)
CREAM = (255, 244, 226, 255)
WHITE = (255, 255, 255, 255)
DARK = (12, 10, 14, 242)

_cache = {}
def text_layer(text, font_path, size, fill=WHITE, stroke=4, stroke_fill=DARK, tracking=0, pad=28, shadow=True):
    key = (text, font_path, size, fill, stroke, stroke_fill, tracking, pad, shadow)
    if key in _cache: return _cache[key]
    font = ImageFont.truetype(font_path, size)
    # measure with individual chars if tracking
    if tracking:
        widths = [font.getlength(ch) for ch in text]
        tw = int(sum(widths) + tracking * max(0, len(text) - 1))
    else:
        tw = int(font.getlength(text))
    asc, desc = font.getmetrics()
    th = asc + desc
    im = Image.new('RGBA', (tw + pad * 2, th + pad * 2), (0, 0, 0, 0))
    d = ImageDraw.Draw(im)
    if shadow:
        sh = Image.new('RGBA', im.size, (0, 0, 0, 0))
        ds = ImageDraw.Draw(sh)
        if tracking:
            x = pad
            for ch, w in zip(text, widths):
                ds.text((x, pad + 4), ch, font=font, fill=(0, 0, 0, 170), stroke_width=stroke + 2, stroke_fill=(0, 0, 0, 170))
                x += w + tracking
        else:
            ds.text((pad, pad + 4), text, font=font, fill=(0, 0, 0, 170), stroke_width=stroke + 2, stroke_fill=(0, 0, 0, 170))
        sh = sh.filter(ImageFilter.GaussianBlur(6))
        im.alpha_composite(sh)
    if tracking:
        x = pad
        for ch, w in zip(text, widths):
            d.text((x, pad), ch, font=font, fill=fill, stroke_width=stroke, stroke_fill=stroke_fill)
            x += w + tracking
    else:
        d.text((pad, pad), text, font=font, fill=fill, stroke_width=stroke, stroke_fill=stroke_fill)
    _cache[key] = im
    return im

def smooth(x):
    x = max(0.0, min(1.0, x)); return x * x * (3 - 2 * x)

def fade(t, t0, t1):
    if t <= t0: return 0.0
    if t >= t1: return 1.0
    return smooth((t - t0) / (t1 - t0))

# prebuilt scrims
def vgrad(w, h, top_a, bot_a):
    a = np.linspace(top_a, bot_a, h, dtype=np.float32)
    rgba = np.zeros((h, w, 4), dtype=np.uint8)
    rgba[..., 0] = 8; rgba[..., 1] = 7; rgba[..., 2] = 12
    rgba[..., 3] = (a[:, None] * 255).astype(np.uint8)
    return Image.fromarray(rgba, 'RGBA')

_yy = np.arange(H, dtype=np.float32)
def _sm(x):
    x = np.clip(x, 0.0, 1.0); return x * x * (3 - 2 * x)
A_TOP = 0.68 * (1 - _sm(_yy / 700.0))
A_BOT = 0.68 * _sm((_yy - (H - 700.0)) / 700.0)
PROF_HOOK = ((1 - A_TOP) * (1 - A_BOT))[:, None, None].astype(np.float32)
A_FIN = np.clip(0.46 + 0.26 * (_yy / H) + 0.16 * (1 - _sm(_yy / 650.0)) + 0.10 * _sm((_yy - (H - 420.0)) / 420.0), 0, 0.86)
PROF_FIN = (1 - A_FIN)[:, None, None].astype(np.float32)
_DITHER = np.random.default_rng(7).uniform(-0.6, 0.6, (H, W, 1)).astype(np.float32)
def scrim_apply(img_rgb, prof, strength=1.0, tint=(1.0, 1.0, 1.0)):
    a = np.asarray(img_rgb, dtype=np.float32)
    mult = 1.0 - (1.0 - prof) * float(strength)
    out = a * mult * np.array(tint, dtype=np.float32)[None, None, :] + _DITHER
    return Image.fromarray(np.clip(np.rint(out), 0, 255).astype(np.uint8))
# cache scaled/alpha variants on demand via helper

def with_alpha(img, a):
    if a >= 0.999: return img
    im = img.copy(); al = im.getchannel('A').point(lambda v: int(v * a)); im.putalpha(al); return im

def compose(base_rgb, t, shot, prev_shot_start=None):
    ov = Image.new('RGBA', (W, H), (0, 0, 0, 0))
    hook = (t < 3.4)

    # brightness pop at cut (tiny)
    if prev_shot_start is not None:
        dt = t - prev_shot_start
        if dt < 0.07:
            base_rgb = ImageEnhance.Brightness(base_rgb).enhance(1.0 + 0.10 * (1 - dt / 0.07))

    if hook:
        base_rgb = scrim_apply(base_rgb, PROF_HOOK, 1.0, (1.0, 0.985, 0.975))
        # small top pill
        a = 1.0
        if a > 0:
            add_text(ov, 'AIGC · 一个 HTML 文件 · 实时 3D', F_MED, 30, fill=(255, 240, 214, 235), cx=W // 2, cy=150, alpha=a, stroke=2, tracking=2, plate=(8, 7, 10, 110), pad_x=22, pad_y=10)
        # line 1 (visible from the very first frame)
        add_text(ov, '当我试图用 DeepSeek', F_BOLD, 76, fill=WHITE, cx=W // 2, cy=300, alpha=1.0, stroke=5)
        # line 2
        a = fade(t, 0.26, 0.50)
        if a > 0:
            add_text(ov, '复刻一座欧洲小镇', F_BOLD, 94, fill=WHITE, cx=W // 2, cy=412 + 18 * (1 - a), alpha=a, stroke=6)
        # big line 3 with pop
        if t >= 1.10:
            dt = t - 1.10
            sc = 1.0 + 0.28 * (1 - smooth(min(1, dt / 0.24)))
            a = fade(t, 1.10, 1.26)
            add_text(ov, '就会得到——', F_BOLD, 150, fill=GOLD, cx=W // 2, cy=660, alpha=a, stroke=8, scale=sc, plate=(10, 8, 12, 120), pad_x=30, pad_y=18)
        # line 4
        a = fade(t, 1.62, 1.86); 
        if a > 0:
            add_text(ov, '一座 480 万面的哥特圣城', F_BOLD, 66, fill=WHITE, cx=W // 2, cy=820 + 18 * (1 - a), alpha=a, stroke=5)
        # bottom stat band
        a = fade(t, 2.02, 2.30)
        if a > 0:
            add_text(ov, '125 栋房 · 6 座地标 · 全场景实时渲染', F_MED, 40, fill=(255, 234, 190, 255), cx=W // 2, cy=1470, alpha=a, stroke=3, plate=(8, 7, 10, 120), pad_x=24, pad_y=12)

    # body captions
    if not hook and t < 26.6 and shot.get('caption'):
        st, du = shot['start'], shot['dur']
        a = fade(t, st + 0.06, st + 0.24) * (1 - fade(t, st + du - 0.12, st + du - 0.02))
        if a > 0:
            dy = 16 * (1 - fade(t, st + 0.06, st + 0.30))
            add_text(ov, shot['caption'], F_BOLD, 52, fill=WHITE, cx=W // 2, cy=1466 + dy, alpha=a, stroke=5, plate=(8, 7, 10, 128), pad_x=28, pad_y=14)
            # gold accent bar above caption
            bar = Image.new('RGBA', (110, 6), GOLD)
            bar = with_alpha(bar, a)
            ov.alpha_composite(bar, (W // 2 - 55, int(1466 + dy - 68)))

    # top-left wordmark
    if not hook:
        a = 0.62 if t < 26.6 else 0.45
        add_text(ov, 'SAINTE-AURÉLIE · OPUS VIII', F_MED, 26, fill=(255, 246, 232, 255), cx=52, cy=96, alpha=a, stroke=2, tracking=3, align='left')

    # finale
    if t >= 26.55:
        ft = t - 26.55
        a_sc = fade(t, 26.55, 27.1)
        base_rgb = scrim_apply(base_rgb, PROF_FIN, a_sc, (0.99, 0.985, 1.0))
        a = fade(t, 26.75, 27.05)
        if a > 0:
            add_text(ov, 'CATHÉDRALE SAINTE-AURÉLIE', F_MED, 30, fill=(255, 234, 195, 255), cx=W // 2, cy=590, alpha=a, stroke=2, tracking=7)
        a = fade(t, 26.90, 27.25); sc = 1.0 + 0.08 * (1 - smooth(min(1, max(0, t - 26.90) / 0.35)))
        if a > 0:
            add_text(ov, '圣奥蕾莉亚圣城', F_SERIF, 126, fill=WHITE, cx=W // 2, cy=720, alpha=a, stroke=6, scale=sc)
        a = fade(t, 27.15, 27.45)
        if a > 0:
            add_text(ov, 'Opus VIII · 用代码盖出来的一座哥特城', F_MED, 44, fill=(255, 240, 218, 255), cx=W // 2, cy=886, alpha=a, stroke=3, plate=(8, 7, 10, 90), pad_x=20, pad_y=10)
        a = fade(t, 27.35, 27.65)
        if a > 0:
            add_text(ov, '480 万面 · 125 栋建筑 · 6 座地标 · 1 个 HTML', F_MED, 34, fill=(255, 226, 176, 255), cx=W // 2, cy=966, alpha=a, stroke=2, tracking=1)
        if t >= 27.85:
            dt = t - 27.85
            sc = 1.0 + 0.20 * (1 - smooth(min(1, dt / 0.26)))
            a = fade(t, 27.85, 28.02)
            add_text(ov, '你会给它打几分？', F_BOLD, 86, fill=GOLD, cx=W // 2, cy=1118, alpha=a, stroke=6, scale=sc)
        a = fade(t, 28.25, 28.5)
        if a > 0:
            add_text(ov, '评论区告诉我 ↓', F_BOLD, 46, fill=WHITE, cx=W // 2, cy=1226, alpha=a, stroke=4)

    img = Image.alpha_composite(base_rgb.convert('RGBA'), ov).convert('RGB')
    # fade to black at the very end
    end = TOTAL / FPS
    if t > end - 0.62:
        k = max(0.0, (end - t) / 0.62)
        img = ImageEnhance.Brightness(img).enhance(k)
    return img

def add_text(ov, text, font_path, size, fill=WHITE, cx=W // 2, cy=H // 2, alpha=1.0, stroke=4, tracking=0, scale=1.0, plate=None, pad_x=24, pad_y=14, align='center'):
    if alpha <= 0.01: return
    layer = text_layer(text, font_path, size, fill=fill, stroke=stroke, tracking=tracking)
    if scale != 1.0:
        layer = layer.resize((max(1, int(layer.width * scale)), max(1, int(layer.height * scale))), Image.LANCZOS)
    if alpha < 0.999:
        layer = with_alpha(layer, alpha)
    x = int(cx - layer.width / 2) if align == 'center' else int(cx + 28 * 0)  # left anchor at cx for wordmark
    if align == 'left': x = int(cx)
    y = int(cy - layer.height / 2)
    if plate is not None:
        pl = Image.new('RGBA', (W, H), (0, 0, 0, 0))
        dp = ImageDraw.Draw(pl)
        px0 = x + 20; py0 = y + 20; px1 = x + layer.width - 20; py1 = y + layer.height - 20
        # plate padding
        px0 -= pad_x; py0 -= pad_y; px1 += pad_x; py1 += pad_y
        dp.rounded_rectangle([px0, py0, px1, py1], radius=22, fill=(plate[0], plate[1], plate[2], int(plate[3] * alpha)))
        ov.alpha_composite(pl)
    ov.alpha_composite(layer, (x, y))

def shot_at_time(t):
    cur = SHOTS[0]
    for s in SHOTS:
        if t >= s['start'] - 1e-6: cur = s
    return cur

def main():
    if args.debug_times:
        os.makedirs(os.path.join(args.out, 'preview'), exist_ok=True)
        for ts in args.debug_times.split(','):
            t = float(ts); f = min(TOTAL - 1, int(round(t * FPS)))
            fp = os.path.join(args.frames, f'f_{f:05d}.jpg')
            if not os.path.exists(fp): print('missing', fp); continue
            base = Image.open(fp).convert('RGB')
            cur = shot_at_time(t)
            img = compose(base, t, cur, cur['start'])
            p = os.path.join(args.out, 'preview', f'preview_{t:.2f}.jpg')
            img.save(p, quality=92)
            print('preview', p)
        return
    t0 = time.time(); n = 0; skipped = 0
    to = args.to if args.to >= 0 else TOTAL - 1
    for f in range(args.frm, to + 1):
        fp = os.path.join(args.frames, f'f_{f:05d}.jpg')
        if not os.path.exists(fp):
            print('missing frame', f); continue
        outp = os.path.join(args.out, f'f_{f:05d}.jpg')
        if not args.force and os.path.exists(outp) and os.path.getsize(outp) > 8000:
            skipped += 1; continue
        base = Image.open(fp).convert('RGB')
        t = f / FPS
        cur = shot_at_time(t)
        img = compose(base, t, cur, cur['start'])
        img.save(outp, quality=93, subsampling=0)
        n += 1
        if n % 40 == 0:
            el = time.time() - t0
            print(f'f={f} t={t:.2f} processed={n} skipped={skipped} {el:.0f}s avg={el/max(1,n):.2f}s/f', flush=True)
    print(f'POST_DONE processed={n} skipped={skipped} total={to - args.frm + 1} elapsed={time.time() - t0:.1f}s')

if __name__ == '__main__':
    main()
