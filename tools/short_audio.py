#!/usr/bin/env python3
"""Original procedural soundtrack for the 30.4 s Douyin short
'当我试图用 DeepSeek 复刻欧洲小镇'.
Pure numpy synthesis: pads, piano-ish arpeggio, bells, sub, taiko/kick, risers, crash.
No samples, no AI TTS, no copyrighted material. 48 kHz stereo WAV."""
import numpy as np, wave, time, sys, os

SR = 48000
FPS = 30
DUR = 912 / FPS          # 30.4 s
N = int(round(SR * DUR))
rng = np.random.default_rng(20261219)
t_all = np.arange(N, dtype=np.float64) / SR
P2 = 2 * np.pi
t0w = time.time()

L = np.zeros(N); R = np.zeros(N)        # dry main bus
wetL = np.zeros(N); wetR = np.zeros(N)  # reverb send

def midi(m): return 440.0 * 2 ** ((m - 69) / 12.0)

# note names helper (midi numbers)
N_D2, N_E2, N_F2, N_G2, N_A2, N_Bb2, N_C3 = 38, 40, 41, 43, 45, 46, 48
N_D3, N_E3, N_F3, N_G3, N_A3, N_Bb3, N_C4 = 50, 52, 53, 55, 57, 58, 60
N_D4, N_E4, N_F4, N_G4, N_A4, N_Bb4, N_C5 = 62, 64, 65, 67, 69, 70, 72
N_D5, N_E5, N_F5, N_G5, N_A5, N_C6, N_D6, N_F6 = 74, 76, 77, 79, 81, 84, 86, 89

def add(bus_l, bus_r, start, sig, gain=1.0, pan=0.5, send=0.0):
    st = int(round(start * SR))
    if st >= N or st + len(sig) <= 0: return
    if st < 0: sig = sig[-st:]; st = 0
    n = min(len(sig), N - st)
    if n <= 0: return
    gl = gain * (1 - pan * 0.75); gr = gain * (0.25 + pan * 0.75)
    bus_l[st:st + n] += sig[:n] * gl
    bus_r[st:st + n] += sig[:n] * gr
    if send > 0:
        wetL[st:st + n] += sig[:n] * gain * send * (1 - pan * 0.6)
        wetR[st:st + n] += sig[:n] * gain * send * (0.4 + pan * 0.6)

def env_ar(n, a, r, sr=SR, shape=1.0):
    """attack/release envelope of length n (seconds a, r)."""
    e = np.ones(n)
    na = min(n, int(a * sr)); nr = min(n, int(r * sr))
    if na > 0: e[:na] = np.linspace(0, 1, na) ** shape
    if nr > 0: e[n - nr:] *= np.linspace(1, 0, nr) ** shape
    return e

def pad_note(freq, dur, det=0.0, phase=0.0, vib=0.0):
    n = int(dur * SR)
    tt = np.arange(n) / SR
    f = freq * (1 + det)
    if vib > 0: f = f * (1 + vib * np.sin(P2 * 4.6 * tt + phase))
    w = np.sin(P2 * f * tt + phase) * 0.72 + np.sin(P2 * f * 2.0 * tt + phase * 1.7) * 0.16 + np.sin(P2 * f * 0.5 * tt + phase * 0.6) * 0.12
    return w

def piano_note(freq, dur=1.8, vel=1.0):
    n = int(dur * SR); tt = np.arange(n) / SR
    w = (np.sin(P2 * freq * tt) * 0.62 + np.sin(P2 * freq * 2.0 * tt) * 0.20 * np.exp(-tt * 2.2)
         + np.sin(P2 * freq * 3.01 * tt) * 0.09 * np.exp(-tt * 3.4) + np.sin(P2 * freq * 4.02 * tt) * 0.05 * np.exp(-tt * 4.6))
    e = (1 - np.exp(-tt / 0.008)) * np.exp(-tt / (0.55 + 0.35 * vel)) * vel
    return w * e

def bell_note(freq, dur=2.2, vel=1.0):
    n = int(dur * SR); tt = np.arange(n) / SR
    w = (np.sin(P2 * freq * tt) * 0.55 + np.sin(P2 * freq * 2.76 * tt) * 0.22 * np.exp(-tt * 2.4)
         + np.sin(P2 * freq * 5.42 * tt) * 0.10 * np.exp(-tt * 4.0) + np.sin(P2 * freq * 0.5 * tt) * 0.18 * np.exp(-tt * 1.2))
    e = (1 - np.exp(-tt / 0.006)) * np.exp(-tt / 0.85) * vel
    return w * e

def sub_note(freq, dur, vel=1.0):
    n = int(dur * SR); tt = np.arange(n) / SR
    w = np.sin(P2 * freq * tt) * (0.8 + 0.2 * np.sin(P2 * 0.42 * tt))
    e = env_ar(n, 0.04, min(0.35, dur * 0.4), shape=1.5) * (0.72 + 0.28 * np.exp(-tt * 1.2))
    return w * e * vel

def taiko(amp=1.0, dur=1.6, pitch=62.0):
    n = int(dur * SR); tt = np.arange(n) / SR
    f = pitch * (0.55 + 0.45 * np.exp(-tt * 9.0))
    ph = P2 * np.cumsum(f) / SR
    body = np.sin(ph) * np.exp(-tt / (0.34 + 0.12 * amp))
    noise = rng.standard_normal(n) * np.exp(-tt / 0.06) * 0.35
    # low-noise thump
    thump = rng.standard_normal(n) * np.exp(-tt / 0.10) * 0.15
    return (body * 0.9 + noise * 0.4 + thump * 0.5) * (1 - np.exp(-tt / 0.002)) * amp

def kick(amp=1.0):
    n = int(0.42 * SR); tt = np.arange(n) / SR
    f = 48 + 42 * np.exp(-tt * 26)
    ph = P2 * np.cumsum(f) / SR
    return np.sin(ph) * np.exp(-tt / 0.12) * (1 - np.exp(-tt / 0.003)) * amp

def noise_burst(dur, lo, hi, decay, sr=SR, k=1.0):
    n = int(dur * sr); tt = np.arange(n) / sr
    w = rng.standard_normal(n)
    X = np.fft.rfft(w); f = np.fft.rfftfreq(n, 1 / sr)
    lo = np.maximum(lo, 1e-3)
    X *= 1 / np.sqrt(1 + (lo / f) ** (2 * k)) / np.sqrt(1 + (f / hi) ** (2 * k))
    w = np.fft.irfft(X, n)
    return w * np.exp(-tt / decay) * (1 - np.exp(-tt / 0.004))

def riser(dur, f0=180, f1=900, gain=1.0):
    n = int(dur * SR); tt = np.arange(n) / SR
    f = f0 * (f1 / f0) ** (tt / dur)
    ph = P2 * np.cumsum(f) / SR
    w = np.sin(ph) * 0.35
    noise = rng.standard_normal(n)
    X = np.fft.rfft(noise); fr = np.fft.rfftfreq(n, 1 / SR)
    X *= 1 / np.sqrt(1 + (120 / fr) ** 2) / np.sqrt(1 + (fr / 5200) ** 2)
    noise = np.fft.irfft(X, n) * 0.5
    e = (tt / dur) ** 2.2
    return (w + noise) * e * gain

# ---------------------------------------------------------------- harmonic plan
BARS = [
    (3.4, 'Dm',  [N_D3, N_A3, N_D4, N_F4],   N_D2, [N_D5, N_F5, N_A5, N_F5, N_D5, N_A4]),
    (5.8, 'Bb',  [N_Bb2, N_F3, N_Bb3, N_D4], N_Bb2, [N_D5, N_F5, N_Bb4, N_F5, N_D6, N_Bb4]),
    (8.2, 'F',   [N_F2, N_C3, N_F3, N_A3, N_C4], N_F2, [N_C5, N_F5, N_A5, N_C6, N_A5, N_F5]),
    (10.6, 'C',  [N_C3, N_G3, N_C4, N_E4],   N_C3, [N_C5, N_E5, N_G5, N_C6, N_G5, N_E5]),
    (13.0, 'Dm', [N_D3, N_A3, N_D4, N_F4],   N_D2, [N_D5, N_F5, N_A5, N_F5, N_D5, N_A4]),
    (15.4, 'Bb', [N_Bb2, N_F3, N_Bb3, N_D4], N_Bb2, [N_D5, N_F5, N_Bb4, N_F5, N_D6, N_Bb4]),
    (17.8, 'F',  [N_F2, N_C3, N_F3, N_A3, N_C4], N_F2, [N_C5, N_F5, N_A5, N_C6, N_A5, N_F5]),
    (20.2, 'C',  [N_C3, N_G3, N_C4, N_E4],   N_C3, [N_C5, N_E5, N_G5, N_C6, N_G5, N_E5]),
    (22.6, 'Dm', [N_D3, N_A3, N_D4, N_F4],   N_D2, [N_D5, N_F5, N_A5, N_F5, N_D6, N_A5]),
    (25.0, 'Bb', [N_Bb2, N_F3, N_Bb3, N_D4], N_Bb2, [N_D5, N_F5, N_Bb4, N_F5, N_D6, N_F5]),
    (27.4, 'F',  [N_F2, N_C3, N_F3, N_A3, N_C4], N_F2, [N_A4, N_C5, N_F5, N_A5, N_C6, N_F6]),
]
BARLEN = 2.4

# intro pad (0 .. 3.4): Dm add9, soft
for i, (m, pan) in enumerate([(N_D3, 0.35), (N_A3, 0.62), (N_D4, 0.45), (N_F4, 0.60), (N_E4, 0.40)]):
    for det, ph, pan2 in [(-0.0012, 0.3, pan), (0.0011, 1.9, 1 - pan)]:
        w = pad_note(midi(m), 4.0, det=det, phase=ph)
        w *= env_ar(len(w), 1.1, 1.4, shape=2.0)
        add(L, R, 0.0, w, gain=0.075, pan=pan2, send=0.5)
# sub drone intro
add(L, R, 0.0, sub_note(midi(N_D2), 3.5, 0.75) * env_ar(int(3.5 * SR), 0.8, 0.9), gain=0.15, pan=0.5, send=0.1)

# main bars
for bi, (st, name, chord, root, arp) in enumerate(BARS):
    dur = BARLEN if bi < len(BARS) - 1 else (DUR - st)
    # pad chord (overlapping release)
    for k, m in enumerate(chord):
        pan = 0.28 + 0.44 * ((k * 0.37 + 0.11) % 1)
        for det, ph, pan2 in [(-0.0013, 0.4 + k * 0.3, pan), (0.0012, 2.0 + k * 0.5, 1 - pan)]:
            w = pad_note(midi(m), dur + 1.2, det=det, phase=ph, vib=0.0006)
            w *= env_ar(len(w), 0.45, 1.1, shape=1.6)
            add(L, R, st, w, gain=0.052 * (1.0 if m < 60 else 0.82), pan=pan2, send=0.55)
    # high shimmer pad in the second half (bars 4..9)
    if 4 <= bi <= 9:
        for m, pan in [(chord[-1] + 12, 0.4), (chord[-2] + 12, 0.62)]:
            w = pad_note(midi(m), dur + 0.9, det=0.0007, phase=1.3, vib=0.0015)
            w *= env_ar(len(w), 0.9, 1.1, shape=2.0)
            add(L, R, st, w, gain=0.026, pan=pan, send=0.7)
    # sub bass per bar
    add(L, R, st, sub_note(midi(root), dur * 0.98, 1.0), gain=0.175, pan=0.5, send=0.06)
    # piano arpeggio: 8th notes (0.3 s), 8 slots per bar (2.4s)
    seq = chord + [chord[2] + 12, chord[1] + 12]
    for k in range(8):
        if st + k * 0.3 >= DUR - 0.3: break
        # skip some notes to breathe in the first bar / last bars
        if bi == 0 and k in (0, 3, 6): pass
        m = seq[(k * 3 + (bi % 2)) % len(seq)] + (12 if k in (4, 7) else 0)
        vel = 0.62 + 0.2 * (k % 2 == 0) + 0.08 * (bi // 4)
        w = piano_note(midi(m), 1.9, vel)
        add(L, R, st + k * 0.3, w, gain=0.052, pan=0.36 + 0.26 * (k % 2), send=0.40)
    # bells: 4 slots per bar (every 0.6 s), sparser
    bseq = arp
    for k in range(4):
        if bi < 2 and k not in (0, 2): continue
        if st + k * 0.6 >= DUR - 0.5: break
        m = bseq[(k * 2 + bi) % len(bseq)]
        w = bell_note(midi(m), 2.3, 0.55 + 0.15 * (k == 0))
        add(L, R, st + k * 0.6 + 0.02, w, gain=0.040, pan=0.25 + 0.5 * ((k * 0.41 + bi * 0.23) % 1), send=0.65)
    # kick pulse (quarter notes from bar 1 onward, softer in early bars)
    if bi >= 1:
        for k in range(4):
            if st + k * 0.6 >= DUR - 0.4: break
            g = 0.10 if bi < 5 else 0.125
            add(L, R, st + k * 0.6, kick(1.0), gain=g, pan=0.5, send=0.05)
    # taiko on bar starts (from bar 1)
    if bi >= 1:
        add(L, R, st, taiko(0.85), gain=0.20 if bi < 5 else 0.24, pan=0.5, send=0.35)
        if bi >= 5:
            add(L, R, st + 1.8, taiko(0.55, 1.2, 55), gain=0.15, pan=0.42, send=0.3)
    # shaker / hatch 16ths from bar 2
    if bi >= 2 and st < 26.6:
        for k in range(16):
            tt0 = st + k * 0.15
            if tt0 >= 26.6: break
            nb = noise_burst(0.05, 5200, 11000, 0.012, k=2)
            amp = (0.032 if bi < 5 else 0.042) * (1.0 if k % 4 == 2 else 0.55)
            add(L, R, tt0, nb, gain=amp, pan=0.4 + 0.2 * (k % 2), send=0.1)

# intro bells & sparkles (0..3.4)
for (tt0, m, g) in [(0.55, N_D6, 0.028), (1.35, N_A5, 0.024), (2.1, N_F5, 0.024), (2.7, N_A5, 0.026), (3.0, N_D6, 0.03)]:
    add(L, R, tt0, bell_note(midi(m), 2.4, 0.7), gain=g, pan=0.3 + 0.4 * (tt0 % 1), send=0.8)

# ---------- section accents
def impact(start, amp=1.0, crash=True, boom=1.0):
    add(L, R, start, taiko(amp * 1.25, 2.6, 48), gain=0.34 * amp, pan=0.5, send=0.45)
    add(L, R, start + 0.02, taiko(amp * 0.9, 1.8, 58), gain=0.20 * amp, pan=0.44, send=0.4)
    add(L, R, start, sub_note(36.7, 2.4, 1.0), gain=0.22 * boom, pan=0.5, send=0.2)
    if crash:
        add(L, R, start, noise_burst(3.2, 3000, 12000, 0.55, k=1), gain=0.085 * amp, pan=0.44, send=0.5)
        add(L, R, start + 0.015, noise_burst(2.6, 700, 6000, 0.7, k=1), gain=0.05 * amp, pan=0.56, send=0.5)

# hook -> body impact at 3.4, with riser before it
add(L, R, 2.05, riser(1.35, 160, 920, 1.0), gain=0.075, pan=0.5, send=0.25)
impact(3.4, 1.0)

# small impacts at bars 4 (13.0), 8 (22.6)
impact(13.0, 0.45, crash=False, boom=0.5)
impact(22.6, 0.55, crash=False, boom=0.6)

# finale: 26.6 big impact + riser 25.2..26.6 + extra lush F/Bb chord
add(L, R, 25.15, riser(1.45, 130, 1100, 1.0), gain=0.085, pan=0.5, send=0.3)
impact(26.6, 1.15)
# add high choir-ish pad over 26.6..30.4
for k, (m, pan) in enumerate([(N_F4, 0.38), (N_A4, 0.58), (N_C5, 0.46), (N_F5, 0.64), (N_A5, 0.52)]):
    w = pad_note(midi(m), 4.0, det=0.0009, phase=0.7 + k * 0.5, vib=0.002)
    w *= env_ar(len(w), 0.6, 1.6, shape=1.8)
    add(L, R, 26.6, w, gain=0.034, pan=pan, send=0.8)
# finale bells (ascending shimmer)
for k, m in enumerate([N_F5, N_A5, N_C6, N_F6, N_A5, N_C6, N_F6, N_A5, N_C6, N_F6]):
    tt0 = 26.7 + k * 0.33
    if tt0 > DUR - 0.4: break
    add(L, R, tt0, bell_note(midi(m), 2.6, 0.8 - 0.03 * k), gain=0.045, pan=0.28 + 0.44 * ((k * 0.37) % 1), send=0.8)
# timpani-ish roll into end (28.9..30.0) soft taiko 16ths
for k in range(10):
    add(L, R, 28.9 + k * 0.11, taiko(0.22 + 0.04 * k, 0.7, 60), gain=0.10, pan=0.5, send=0.3)

# ---------- reverb (simple FFT convolution with decaying noise IR)
def reverb(x, seed, seconds=3.0, mix=0.25):
    r = np.random.default_rng(seed)
    n_ir = int(seconds * SR)
    tt = np.arange(n_ir) / SR
    ir = r.standard_normal(n_ir) * np.exp(-tt / 0.9) * (1 - np.exp(-tt / 0.01))
    X = np.fft.rfft(ir); fr = np.fft.rfftfreq(n_ir, 1 / SR)
    X *= 1 / np.sqrt(1 + (160 / np.maximum(fr, 1e-3)) ** 2) / np.sqrt(1 + (fr / 5200) ** 2)
    ir = np.fft.irfft(X, n_ir)
    ir /= np.sqrt(np.sum(ir ** 2)) + 1e-9
    ln = 1 << int(np.ceil(np.log2(len(x) + n_ir - 1)))
    y = np.fft.irfft(np.fft.rfft(x, ln) * np.fft.rfft(ir, ln), ln)[:len(x)]
    return y * mix

revL = reverb(wetL, 11); revR = reverb(wetR, 12)
def highpass(x, fc=26):
    ln = 1 << int(np.ceil(np.log2(len(x))))
    X = np.fft.rfft(x, ln); f = np.fft.rfftfreq(ln, 1 / SR)
    X *= 1 / np.sqrt(1 + (fc / np.maximum(f, 1e-3)) ** 2)
    return np.fft.irfft(X, ln)[:len(x)]
mL = highpass(L + revL); mR = highpass(R + revR)

# fades (0.25s in, 1.1s out)
fade_in = int(0.2 * SR); fade_out = int(1.1 * SR)
mL[:fade_in] *= np.linspace(0, 1, fade_in); mR[:fade_in] *= np.linspace(0, 1, fade_in)
mL[-fade_out:] *= np.linspace(1, 0, fade_out) ** 1.3; mR[-fade_out:] *= np.linspace(1, 0, fade_out) ** 1.3
# gentle master saturation/limiter
peak0 = max(np.max(np.abs(mL)), np.max(np.abs(mR)))
g = 0.86 / max(peak0, 1e-9) * 0.7
mL = np.tanh(mL * g * 1.15); mR = np.tanh(mR * g * 1.15)
peak1 = max(np.max(np.abs(mL)), np.max(np.abs(mR)))
gain_final = 0.89 / peak1
mL *= gain_final; mR *= gain_final
# tiny stereo width safety, write
out = sys.argv[1] if len(sys.argv) > 1 else os.path.join(os.path.dirname(__file__), '..', 'movie_short', 'short_audio.wav')
out = os.path.abspath(out)
data = np.stack([mL, mR], axis=1)
pcm = np.clip(data * 32767.0, -32768, 32767).astype(np.int16)
with wave.open(out, 'wb') as wf:
    wf.setnchannels(2); wf.setsampwidth(2); wf.setframerate(SR)
    wf.writeframes(pcm.tobytes())
# report
def rms(x): return float(np.sqrt(np.mean(x ** 2)) + 1e-12)
print('WROTE', out, 'dur', DUR, 'peak', round(float(np.max(np.abs(data))), 4), 'rms', round(rms(data), 4), 'samples', N)
for a, b in [(0, 3.4), (3.4, 9), (9, 15), (15, 21), (21, 26.6), (26.6, 28.6), (28.6, DUR)]:
    seg = data[int(a * SR):int(b * SR)]
    print(f'  {a:5.1f}-{b:5.1f}s  rms={rms(seg):.4f} peak={float(np.max(np.abs(seg))):.3f}')
print('elapsed', round(time.time() - t0w, 1), 's')
