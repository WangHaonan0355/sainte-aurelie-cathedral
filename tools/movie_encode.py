#!/usr/bin/env python3
"""Final encode: frames + typography overlays (timeline.json) + soundtrack -> H.264 MP4."""
import json, os, subprocess, sys, time

ROOT = '/workspace'
FRAMES = os.path.join(ROOT, 'movie/frames/f_%05d.jpg')
TITLES = os.path.join(ROOT, 'movie/titles')
AUDIO = os.path.join(ROOT, 'movie/soundtrack.wav')
OUT = sys.argv[1] if len(sys.argv) > 1 else os.path.join(ROOT, 'Sainte-Aurelie_流光与初雪.mp4')
TEST_FRAMES = int(sys.argv[2]) if len(sys.argv) > 2 else 0
FPS = 24
BITRATE = os.environ.get('VBITRATE', '7M')

cards = json.load(open(os.path.join(TITLES, 'timeline.json')))
cmd = ['ffmpeg', '-hide_banner', '-loglevel', 'warning', '-y',
       '-framerate', str(FPS), '-i', FRAMES]
for c in cards:
    cmd += ['-loop', '1', '-framerate', str(FPS), '-t', f"{c['dur']:.3f}", '-i', os.path.join(TITLES, c['file'])]
audio_idx = 1 + len(cards)
cmd += ['-i', AUDIO]

fc = []
cur = '[0:v]'
for i, c in enumerate(cards):
    k = i + 1
    st, du, fi, fo = c['start'], c['dur'], c['fadeIn'], c['fadeOut']
    fc.append(f"[{k}:v]format=rgba,fade=t=in:st=0:d={fi}:alpha=1,fade=t=out:st={du - fo:.3f}:d={fo}:alpha=1,setpts=PTS+{st}/TB[ov{i}]")
    nxt = f"[v{i}]"
    fc.append(f"{cur}[ov{i}]overlay=0:0:eof_action=pass:format=auto{nxt}")
    cur = nxt
fc.append(f"{cur}format=yuv420p[vout]")

cmd += ['-filter_complex', ';'.join(fc), '-map', '[vout]', '-map', f'{audio_idx}:a']
if TEST_FRAMES > 0:
    cmd += ['-frames:v', str(TEST_FRAMES), '-t', f'{TEST_FRAMES / FPS:.3f}']
cmd += ['-c:v', 'libopenh264', '-b:v', BITRATE, '-maxrate', '14M', '-bufsize', BITRATE,
        '-g', '48', '-profile:v', 'high', '-pix_fmt', 'yuv420p',
        '-c:a', 'aac', '-b:a', '192k', '-ar', '48000',
        '-movflags', '+faststart', OUT]

t0 = time.time()
print('encode', OUT, 'cards', len(cards), 'test', TEST_FRAMES, flush=True)
r = subprocess.run(cmd)
print('ffmpeg exit', r.returncode, 'elapsed %.1fs' % (time.time() - t0))
if r.returncode == 0 and os.path.exists(OUT):
    sz = os.path.getsize(OUT)
    print('size %.1f MiB (%.1f MB)' % (sz / 1048576, sz / 1e6))
