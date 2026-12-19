#!/usr/bin/env python3
"""Procedural soundtrack v2 for 'Sainte-Aurélie — Lumière & Première Neige' (111 s):
day-rain bed, storm-dusk thunder synced to BOLTS, snow hush (soft wind + celesta chimes),
interior organ, moonlit calm, golden-river shimmer, dawn bells & swell. 48 kHz stereo WAV."""
import numpy as np, wave, sys, time

SR = 48000
DUR = 111.0
N = int(SR * DUR)
rng = np.random.default_rng(20261218)
t = np.arange(N, dtype=np.float64) / SR
P = 2 * np.pi
t0_wall = time.time()

# ---------------------------------------------------------------- curves (same keys as movie.js)
CH = {
    'night': [[0,0],[49.5,0],[52.5,0.42],[60,0.52],[78,0.56],[81.5,0.92],[85,1.0],[99.5,1.0],[103,0.72],[106,0.40],[108.5,0.22],[111,0.15]],
    'storm': [[0,0.02],[27.8,0.02],[29.6,0.56],[36.8,0.60],[38.6,0.14],[46,0.10],[50,0.22],[52,1.0],[59.6,1.0],[60.6,0.42],[64,0.30],[70,0.34],[77.5,0.28],[80.5,0.10],[86,0.10],[97,0.06],[111,0.03]],
    'rain':  [[0,0],[28,0.06],[29.8,0.92],[36.8,0.85],[38.8,0.06],[40.5,0],[50.3,0],[52,1.0],[59.4,1.0],[60.4,0.22],[61.2,0],[111,0]],
    'gold':  [[0,1.0],[28.0,1.0],[28.8,0.0],[37.2,0.0],[37.7,1.0],[50.5,1.0],[51.6,0.20],[56,0.06],[60,0.02],[78,0],[111,0]],
    'snowfall': [[0,0],[59.8,0],[61.4,0.88],[63.0,1.0],[77.8,1.0],[79.5,0.55],[81.5,0],[111,0]],
    'dawn':  [[0,0],[97.5,0],[100.5,0.35],[104,0.82],[106.5,1.0],[111,0.78]],
}
def curve(name):
    k = np.array(CH[name]); return np.interp(t, k[:, 0], k[:, 1])

def smooth(x): x = np.clip(x, 0, 1); return x * x * (3 - 2 * x)
def ramp(a, b): return smooth((t - a) / (b - a))

def fft_filter(x, shape_fn, sr=SR):
    n = len(x)
    X = np.fft.rfft(x)
    f = np.fft.rfftfreq(n, 1.0 / sr)
    return np.fft.irfft(X * shape_fn(f), n)

def band(f, lo, hi, order=2):
    f = np.maximum(f, 1e-3)
    return 1.0 / np.sqrt(1 + (lo / f) ** (2 * order)) / np.sqrt(1 + (f / hi) ** (2 * order))

def slow_lfo(rate, seed, depth=1.0, base=0.0):
    r = np.random.default_rng(seed)
    s = np.zeros(N)
    for k in range(4):
        f = rate * (0.6 + 0.5 * k) * (0.8 + 0.4 * r.random())
        s += np.sin(P * f * t + r.random() * P) / (1 + k * 0.6)
    s /= 2.2
    return base + depth * s

# gentle dip of exterior air while inside the nave (78..86.5)
inside = ramp(78.1, 78.9) - ramp(85.8, 86.6)
shelter = 1.0 - 0.55 * inside

# ---------------------------------------------------------------- buses
rainL = np.zeros(N); rainR = np.zeros(N)
windL = np.zeros(N); windR = np.zeros(N)
thunL = np.zeros(N); thunR = np.zeros(N)
padL  = np.zeros(N); padR  = np.zeros(N)
bellL = np.zeros(N); bellR = np.zeros(N)
fxL   = np.zeros(N); fxR   = np.zeros(N)

# ---------------------------------------------------------------- RAIN BED (day rain 28-40, storm dusk 52-61)
rain_c = curve('rain')
rainAmt = (rain_c ** 0.72)
for ch, buf in (('L', rainL), ('R', rainR)):
    seedoff = 0 if ch == 'L' else 1
    r = np.random.default_rng(100 + seedoff)
    w = r.standard_normal(N)
    body = fft_filter(w, lambda f: band(f, 280, 1500, 1) * 0.9 + band(f, 900, 6500, 1) * 0.8)
    sizzle = fft_filter(r.standard_normal(N), lambda f: band(f, 3800, 10500, 2))
    patter = fft_filter(r.standard_normal(N), lambda f: band(f, 180, 520, 2))
    mod = np.clip(slow_lfo(0.23, 200 + seedoff, 0.16, 1.0), 0.55, 1.45)
    buf += rainAmt * shelter * (body * 0.088 * mod + sizzle * 0.032 * mod + patter * 0.062 * mod)

# ---------------------------------------------------------------- WIND (storm + soft snow breeze + night air)
storm_c = curve('storm')
snow_c = curve('snowfall')
night_c = curve('night')
windAmt = np.maximum(storm_c ** 1.5, snow_c * 0.30 + night_c * 0.14 + 0.05) * shelter
for ch, buf in (('L', windL), ('R', windR)):
    r = np.random.default_rng(300 + (ch == 'R'))
    w = r.standard_normal(N)
    lo = fft_filter(w, lambda f: band(f, 45, 260, 2))
    mid = fft_filter(w, lambda f: band(f, 220, 900, 1))
    air = fft_filter(w, lambda f: band(f, 600, 2200, 1))
    m1 = np.clip(slow_lfo(0.085, 400 + (ch == 'R'), 0.5, 1.0), 0.15, 2.2)
    m2 = np.clip(slow_lfo(0.13, 500 + (ch == 'R'), 0.5, 1.0), 0.15, 2.2)
    buf += windAmt * (lo * 0.15 * m1 + mid * 0.045 * m2 + air * snow_c * 0.016 * m1)

# ---------------------------------------------------------------- THUNDER (synced with lightning: storm dusk 51-59)
BOLTS = [(51.35,0.28),(52.55,0.55),(54.75,1.15),(57.45,0.75),(59.05,0.42)]
def add_thunder(bt, amp, idx):
    r = np.random.default_rng(700 + idx)
    delay = 0.45 + 0.5 * r.random()
    start = bt + delay
    dur = 5.0 + 5.5 * amp
    n = int(dur * SR)
    if start >= DUR: return
    n = min(n, N - int(start * SR))
    if n <= 0: return
    u = np.arange(n) / SR
    crack_env = np.exp(-u / 0.16) * (1 - np.exp(-u / 0.012))
    crack = fft_filter(r.standard_normal(n), lambda f: band(f, 350, 2600, 1))
    body_env = (1 - np.exp(-u / 0.10)) * np.exp(-u / (1.3 + 1.6 * amp))
    body = fft_filter(r.standard_normal(n), lambda f: band(f, 70, 420, 2))
    lob = 0.55 + 0.45 * np.sin(P * (1.1 + 0.5 * r.random()) * u + r.random() * P) * np.sin(P * 0.37 * u + r.random() * P)
    sub_env = np.exp(-u / (2.6 + 2.2 * amp)) * (1 - np.exp(-u / 0.25))
    sub = fft_filter(r.standard_normal(n), lambda f: band(f, 26, 120, 2))
    sig = (crack * crack_env * (0.85 if amp > 0.7 else 0.28)
           + body * body_env * 0.72
           + sub * sub_env * lob * 1.05)
    st = int(start * SR); en = st + n
    g = (amp ** 1.15) * 0.95
    pan = 0.5 + (r.random() - 0.5) * 0.35
    thunL[st:en] += sig * g * (1 - pan * 0.5)
    thunR[st:en] += np.roll(sig, int(0.004 * SR + 0.006 * SR * r.random())) * g * (0.5 + pan * 0.5)

for i, (bt, amp) in enumerate(BOLTS):
    add_thunder(bt, amp, i)
thunL *= 0.75; thunR *= 0.75

# ---------------------------------------------------------------- PAD (organ-like ambient)
def env_ad(tloc, dur, att, rel):
    e_in = smooth(tloc / max(att, 1e-3))
    e_out = smooth((dur - tloc) / max(rel, 1e-3))
    return e_in * e_out

def add_note(t0, t1, freq, amp, harmonics=None, att=2.6, rel=3.4, detune=0.0035, vib=0.0016, seed=0, bright=1.0):
    st = int(t0 * SR); en = min(N, int((t1 + rel * 0.9) * SR))
    if en <= st: return
    tl = np.arange(en - st) / SR
    dur = t1 - t0
    e = env_ad(tl, dur + rel * 0.5, att, rel)
    r = np.random.default_rng(900 + seed)
    harms = harmonics or [(1, 1.0), (2, 0.36), (3, 0.20), (4, 0.085), (5, 0.05), (6, 0.028), (8, 0.015)]
    L = np.zeros(en - st); R = np.zeros(en - st)
    for h, ha in harms:
        f = freq * h
        if f > 5000: continue
        hb = ha * (bright ** (0.5 * (h - 1)))
        for sgn, det in ((-1, -detune), (1, detune)):
            ph = r.random() * P
            vph = r.random() * P
            mod = 1 + vib * np.sin(P * (4.6 + 0.4 * r.random()) * tl + vph)
            osc = np.sin(P * np.cumsum(f * (1 + det * 1.7) * mod) / SR + ph)
            if sgn < 0: L += osc * hb; R += osc * hb * 0.72
            else:       R += osc * hb; L += osc * hb * 0.72
    L *= e * amp; R *= e * amp
    padL[st:en] += L; padR[st:en] += R

NAME2F = {'C':16.3516,'C#':17.3242,'D':18.3540,'D#':19.4454,'Eb':19.4454,'E':20.6018,'F':21.8268,'F#':23.1247,'G':24.4997,'G#':25.9565,'A':27.5,'A#':29.1352,'Bb':29.1352,'B':30.8677}

def add_chord(t0, t1, notes, amp, att=2.8, rel=3.6, bright=1.0, detune=0.0035, vib=0.0016):
    for i, (name, octv, a) in enumerate(notes):
        f = NAME2F[name] * (2 ** octv)
        add_note(t0, t1, f, amp * a, att=att, rel=rel, detune=detune, vib=vib, seed=int(t0 * 7 + i * 13 + octv * 3), bright=bright)

# --- chord journey: D (gold) → Bm → G → Am (rain) → D(add9) (golden river) → Gm (storm) → Bb (snow) → F (snow city) → D organ (nave) → Bm → G (night) → C → D (dawn)
add_chord(0.0, 11.6, [('D',1,0.9),('A',1,0.58),('D',2,0.62),('F#',2,0.44),('A',2,0.24)], 0.110, att=4.5, rel=4.0, bright=0.95)
add_chord(10.6, 21.2, [('B',0,0.92),('F#',1,0.6),('B',1,0.56),('D',2,0.5),('A',2,0.34)], 0.110, att=3.8, rel=4.0)
add_chord(20.0, 30.2, [('G',0,0.95),('D',1,0.62),('G',1,0.58),('B',1,0.44),('D',2,0.5),('A',2,0.28)], 0.112, att=3.6, rel=4.0)
add_chord(28.6, 39.6, [('A',0,0.95),('E',1,0.6),('A',1,0.56),('C',2,0.5),('E',2,0.42),('G',2,0.26)], 0.112, att=3.2, rel=3.8)   # Am — rain melancholy
add_chord(37.8, 52.4, [('D',1,0.95),('A',1,0.62),('D',2,0.62),('E',2,0.34),('F#',2,0.52),('A',2,0.4),('D',3,0.24)], 0.128, att=3.0, rel=3.8, bright=1.06)  # D add9 — golden river
add_chord(50.8, 62.2, [('G',0,0.98),('D',1,0.66),('G',1,0.6),('Bb',1,0.46),('D',2,0.52),('A',2,0.28),('Eb',2,0.0)], 0.120, att=2.6, rel=3.0)  # Gm — storm
add_chord(60.4, 71.6, [('Bb',0,0.95),('F',1,0.62),('Bb',1,0.56),('D',2,0.52),('F',2,0.4),('A',2,0.22)], 0.118, att=3.0, rel=3.8, bright=0.96, detune=0.0026)  # Bb — first snow
add_chord(69.8, 80.2, [('F',0,0.9),('C',1,0.58),('F',1,0.55),('A',1,0.44),('C',2,0.48),('G',2,0.28)], 0.112, att=3.2, rel=3.8, detune=0.0028)  # F add9 — white city
add_chord(78.2, 87.6, [('D',1,0.88),('A',1,0.62),('D',2,0.68),('F#',2,0.52),('A',2,0.42),('D',3,0.28)], 0.130, att=2.2, rel=3.4, bright=0.9, detune=0.0018, vib=0.0011)  # D organ — nave
add_chord(86.6, 99.0, [('B',0,0.9),('F#',1,0.62),('B',1,0.55),('D',2,0.5),('F#',2,0.4),('A',2,0.3)], 0.112, att=3.4, rel=4.0, detune=0.0028)  # Bm7 — moonlit river
add_chord(96.8, 104.2, [('C',1,0.82),('G',1,0.52),('C',2,0.52),('E',2,0.44),('G',2,0.36)], 0.102, att=3.2, rel=3.8)  # C — first light
add_chord(101.8, 111.2, [('D',1,0.96),('A',1,0.66),('D',2,0.68),('F#',2,0.56),('A',2,0.46),('D',3,0.3),('E',3,0.14)], 0.150, att=3.6, rel=4.6, bright=1.06)  # D major — dawn

pad_dyn = np.interp(t, [0, 2.4, 11, 20, 28, 31, 37, 40, 50.5, 52.5, 59, 62, 69.5, 78, 79.2, 86, 88, 97, 101, 104.5, 107.5, 109.5, 111],
                       [0.0, 0.74, 0.82, 0.84, 0.84, 0.78, 0.82, 0.92, 0.96, 1.0, 0.95, 0.86, 0.84, 0.82, 0.86, 0.86, 0.84, 0.88, 0.96, 1.14, 1.24, 1.12, 0.0])
padL *= pad_dyn; padR *= pad_dyn

# --- "braam" swells into the big storm bolts
def add_braam(tc, amp):
    t0 = tc - 2.6; r = np.random.default_rng(1234)
    st = int(max(0, t0) * SR); en = min(N, int((tc + 3.2) * SR))
    tl = np.arange(en - st) / SR
    e = np.where(tl < 2.6, smooth(tl / 2.6) ** 1.6, np.exp(-(tl - 2.6) / 0.55) * (0.25 + 0.75 * np.exp(-(tl - 2.6) / 1.6)))
    L = np.zeros(en - st); R = np.zeros(en - st)
    for i, (f, a) in enumerate([(36.71, 0.8), (73.42, 1.0), (110.0, 0.7), (146.83, 0.5), (155.56, 0.22), (220.0, 0.25)]):
        for ch_off, det in ((-1, 0.985), (1, 1.017)):
            ph = r.random() * P
            osc = np.sin(P * f * det * tl + ph) + 0.5 * np.sin(2 * P * f * det * tl + ph * 1.7) + 0.34 * np.sin(3 * P * f * det * tl + ph * 0.6) + 0.2 * np.sin(4 * P * f * det * tl)
            if ch_off < 0: L += osc * a; R += osc * a * 0.75
            else:          R += osc * a; L += osc * a * 0.75
    L = np.tanh(L * 0.7) * e * amp; R = np.tanh(R * 0.7) * e * amp
    fxL[st:en] += L; fxR[st:en] += R
add_braam(54.75, 0.105)
add_braam(52.55, 0.042)

# ---------------------------------------------------------------- BELL
def add_bell(t0, amp, base=146.83, seed=55):
    r = np.random.default_rng(seed + int(t0 * 10))
    ratios = [0.5, 1.0, 1.183, 1.506, 2.0, 2.514, 3.011, 4.166, 5.433]
    gains  = [0.85, 0.9, 0.62, 0.34, 0.8, 0.26, 0.2, 0.12, 0.07]
    taus   = [11.0, 7.5, 4.6, 3.1, 3.9, 2.0, 1.5, 1.05, 0.8]
    dur = 14.0
    st = int(t0 * SR); en = min(N, st + int(dur * SR)); n = en - st
    u = np.arange(n) / SR
    e = 1 - np.exp(-u / 0.004)
    L = np.zeros(n); R = np.zeros(n)
    for ra, ga, ta in zip(ratios, gains, taus):
        f = base * ra
        wob = 1 + 0.0007 * np.sin(P * 0.9 * u + r.random() * P)
        osc = np.sin(P * f * u * wob + r.random() * P) * np.exp(-u / ta) * ga
        p = r.random()
        L += osc * (1 - 0.35 * p); R += osc * (0.65 + 0.35 * p)
    strike = fft_filter(r.standard_normal(n), lambda f: band(f, 500, 3800, 1)) * np.exp(-u / 0.035) * 0.5
    L += strike; R += np.roll(strike, 14)
    L *= e * amp * 0.5; R *= e * amp * 0.5
    bellL[st:en] += L; bellR[st:en] += R
add_bell(0.9, 0.28)
add_bell(5.6, 0.19)
add_bell(60.7, 0.17, base=130.81)       # quiet toll as snow begins (C3)
add_bell(97.6, 0.24, base=130.81)       # first light toll
add_bell(104.9, 0.40)
add_bell(107.3, 0.30)

# ---------------------------------------------------------------- CELESTA / CHIMES (snow + dawn)
def add_chime(t0, f, amp, seed, tau=1.1):
    r = np.random.default_rng(seed)
    n = int(4.5 * SR); st = int(t0 * SR); en = min(N, st + n); n = en - st
    if n <= 0: return
    u = np.arange(n) / SR
    e = (1 - np.exp(-u / 0.008)) * np.exp(-u / (tau * (0.85 + 0.4 * r.random())))
    osc = np.sin(P * f * u + r.random() * P) + 0.3 * np.sin(P * f * 2.76 * u) * np.exp(-u / 0.35)
    p = 0.3 + 0.4 * r.random()
    fxL[st:en] += osc * e * amp * (1 - p); fxR[st:en] += osc * e * amp * p

# snow: sparse, music-box-like (Bb major pentatonic: Bb D F G A)
snow_notes = [(61.6, 466.16), (63.1, 587.33), (64.9, 698.46), (66.3, 880.0), (68.0, 698.46),
              (70.0, 587.33), (71.3, 466.16), (72.8, 880.0), (74.1, 1046.5), (75.6, 880.0), (77.0, 698.46)]
for i, (tt, f) in enumerate(snow_notes):
    add_chime(tt, f, 0.034, 300 + i, tau=1.3)
# night: two far-off celesta notes
add_chime(89.4, 739.99, 0.020, 340)
add_chime(93.0, 659.25, 0.018, 341)
add_chime(95.4, 587.33, 0.016, 342)
# dawn: rising arpeggio (D major)
dawn_notes = [(101.4, 587.33), (102.4, 739.99), (103.3, 880.0), (104.2, 1174.66),
              (105.4, 739.99), (106.2, 880.0), (107.0, 1174.66), (107.8, 1479.98),
              (108.8, 1174.66), (109.6, 1479.98)]
for i, (tt, f) in enumerate(dawn_notes):
    add_chime(tt, f, 0.046, 400 + i, tau=1.5)

# ---------------------------------------------------------------- WATER SHIMMER (golden river 39-50 & moonlit river 88-97)
shim_env = np.interp(t, [38.5, 40.5, 49.5, 51.0, 87.5, 89.0, 96.5, 98.0], [0, 1, 1, 0, 0, 1, 1, 0])
for ch, buf in (('L', fxL), ('R', fxR)):
    r = np.random.default_rng(610 + (ch == 'R'))
    sh = fft_filter(r.standard_normal(N), lambda f: band(f, 2200, 7500, 2))
    trem = np.clip(slow_lfo(0.9, 620 + (ch == 'R'), 0.6, 0.6), 0.0, 1.4)
    buf += sh * trem * shim_env * 0.011

# ---------------------------------------------------------------- REVERB (FFT convolution, stereo)
def make_ir(seed, decay=0.62, length=2.6, predelay=0.018):
    r = np.random.default_rng(seed)
    n = int(length * SR)
    u = np.arange(n) / SR
    ir = r.standard_normal(n) * np.exp(-u / decay)
    ir = fft_filter(ir, lambda f: band(f, 90, 5200, 1)) * (1 / (1 + (u / 0.9) ** 2))
    ir[: int(predelay * SR)] = 0
    ir /= np.sqrt(np.sum(ir ** 2))
    return ir

def conv_stereo(xL, xR, irL, irR):
    n = len(xL) + len(irL) - 1
    nf = 1 << (n - 1).bit_length()
    yL = np.fft.irfft(np.fft.rfft(xL, nf) * np.fft.rfft(irL, nf), nf)[:N]
    yR = np.fft.irfft(np.fft.rfft(xR, nf) * np.fft.rfft(irR, nf), nf)[:N]
    return yL, yR

irL = make_ir(11); irR = make_ir(12)
print('reverb...', flush=True)
wxL = padL * 0.55 + bellL * 0.75 + fxL * 0.40 + thunL * 0.22
wxR = padR * 0.55 + bellR * 0.75 + fxR * 0.40 + thunR * 0.22
wvL, wvR = conv_stereo(wxL, wxR, irL, irR)

# ---------------------------------------------------------------- MIX
mL = (rainL + windL) * 0.84 + thunL * 1.75 + padL * 0.8 + bellL * 0.85 + fxL * 0.9 + wvL * 0.40
mR = (rainR + windR) * 0.84 + thunR * 1.75 + padR * 0.8 + bellR * 0.85 + fxR * 0.9 + wvR * 0.40
mix = np.stack([mL, mR], axis=1)
mix = np.tanh(mix * 1.06) / 1.10
fade = np.clip(t / 1.4, 0, 1) ** 1.5 * np.clip((DUR - t) / 3.2, 0, 1) ** 1.2
mix *= fade[:, None]
peak = np.max(np.abs(mix))
mix *= 0.92 / peak
print('peak before norm %.3f' % peak, 'rms dB %.1f' % (20 * np.log10(np.sqrt(np.mean(mix ** 2)) + 1e-9)), flush=True)

out = sys.argv[1] if len(sys.argv) > 1 else '/workspace/movie/soundtrack.wav'
pcm = np.int16(np.clip(mix, -1, 1) * 32767)
with wave.open(out, 'wb') as w:
    w.setnchannels(2); w.setsampwidth(2); w.setframerate(SR)
    w.writeframes(pcm.tobytes())
print('wrote', out, 'in %.1fs' % (time.time() - t0_wall))
