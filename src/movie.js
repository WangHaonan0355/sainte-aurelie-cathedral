import * as THREE from 'three';

/* ==================================================================== */
/*  Cinematic timeline v2 — "Sainte-Aurélie : Neige & Lumière"           */
/*  camera choreography, five weather moods, sun placement, god rays —   */
/*  all deterministic functions of absolute time t (seconds).            */
/* ==================================================================== */

const clamp = (x, a = 0, b = 1) => Math.min(b, Math.max(a, x));
const lerp = (a, b, t) => a + (b - a) * t;
const smooth = (t) => { t = clamp(t); return t * t * (3 - 2 * t); };
const easeInOutCubic = (t) => { t = clamp(t); return t < 0.5 ? 4 * t * t * t : 1 - Math.pow(-2 * t + 2, 3) / 2; };

function curve(keys, t) {
  if (t <= keys[0][0]) return keys[0][1];
  for (let i = 1; i < keys.length; i++) {
    if (t <= keys[i][0]) {
      const [t0, v0] = keys[i - 1], [t1, v1] = keys[i];
      const k = smooth((t - t0) / (t1 - t0));
      return v0 + (v1 - v0) * k;
    }
  }
  return keys[keys.length - 1][1];
}

function bez(a, c, b, k) {
  const v = 1 - k;
  return [
    v * v * a[0] + 2 * v * k * c[0] + k * k * b[0],
    v * v * a[1] + 2 * v * k * c[1] + k * k * b[1],
    v * v * a[2] + 2 * v * k * c[2] + k * k * b[2],
  ];
}

/* -------- shots (total 111.0 s) -------- */
const SHOTS = [
  {
    name: 'golden_wide', dur: 10.5, shake: 0.25, sun: [110, 44, 155], reflect: 'river',
    p0: [128, 96, 190], pc: [108, 78, 174], p1: [80, 54, 152],
    g0: [0, 8, 36], gc: [0, 20, 26], g1: [0, 28, 12],
    f0: 41, f1: 38,
  },
  {
    name: 'fountain_approach', dur: 9, shake: 0.8, sun: [110, 44, 155],
    p0: [-8.2, 4.4, 119], pc: [-7.2, 3.5, 102], p1: [-2.6, 2.9, 87.5],
    g0: [-1, 12, 50], gc: [-1, 7, 58], g1: [0, 4.4, 66],
    f0: 44, f1: 39,
  },
  {
    name: 'fountain_orbit', dur: 8.5, shake: 0.5, sun: [110, 44, 155], reflect: 'fountain',
    p0: [12.8, 2.95, 81.3], pc: [0.4, 3.25, 86.5], p1: [-11.8, 3.45, 79.2],
    g0: [0, 3.5, 66], gc: [0, 3.2, 66], g1: [0, 2.9, 66],
    f0: 37, f1: 36,
  },
  {
    name: 'day_rain', dur: 9.5, shake: 1.1,
    p0: [45.5, 2.55, -25], pc: [49.5, 2.3, -9], p1: [55.5, 2.4, 6.5],
    g0: [66, 2.9, -10], gc: [69, 2.8, -3], g1: [70, 3.0, 4],
    f0: 46, f1: 46,
  },
  {
    name: 'dusk_river', dur: 13, shake: 0.42, sun: [-195, 56, 8], reflect: 'river',
    p0: [76, 1.25, 152.6], pc: [58, 0.30, 150.8], p1: [39, -0.30, 148.6],
    g0: [-30, 7.5, 147.6], gc: [-16, 4.2, 147.2], g1: [-10, 2.8, 147.0],
    f0: 44, f1: 39,
  },
  {
    name: 'storm_dusk', dur: 9.5, shake: 0.8,
    p0: [-27, 2.3, 82], pc: [-20.5, 3.0, 78], p1: [-10.5, 4.0, 74.5],
    g0: [0, 34, 40], gc: [0, 35.5, 40], g1: [0, 37.5, 40],
    f0: 47, f1: 44,
  },
  {
    name: 'snow_avenue', dur: 9.5, shake: 0.6,
    p0: [0, 5.6, 213], pc: [0, 4.9, 190], p1: [0, 3.2, 167.5],
    g0: [0, 17, 150], gc: [0, 16, 120], g1: [0, 15, 92],
    f0: 48, f1: 46,
  },
  {
    name: 'snow_plaza', dur: 8.5, shake: 0.42,
    p0: [-8.6, 3.1, 108], pc: [-7.0, 5.0, 94.5], p1: [-1.6, 10.2, 83.2],
    g0: [0, 16, 50], gc: [0, 25, 45], g1: [0, 36, 42],
    f0: 46, f1: 42,
  },
  {
    name: 'nave_interior', dur: 8.5, shake: 0.5, interior: true,
    p0: [0.4, 2.1, 34.5], pc: [0.2, 2.7, 26], p1: [1.0, 3.9, 16.5],
    g0: [0, 9.0, -28], gc: [0, 10.0, -29], g1: [-0.5, 11.0, -30],
    f0: 55, f1: 50,
  },
  {
    name: 'night_river', dur: 11, shake: 0.42, reflect: 'river',
    p0: [-62, -0.35, 135.8], pc: [-48, -0.28, 137.6], p1: [-30, 0.15, 141.2],
    g0: [14, 4.4, 152], gc: [15, 5.2, 150], g1: [16, 6.0, 148],
    f0: 42, f1: 43,
  },
  {
    name: 'dawn_snow', dur: 13.5, shake: 0.2, sun: [-62, 40, -150],
    p0: [38, 31, 133], pc: [64, 46, 147], p1: [128, 76, 176],
    g0: [0, 26, 20], gc: [0, 21, 18], g1: [0, 17, 18],
    f0: 41, f1: 39,
  },
];
let acc = 0;
for (const s of SHOTS) { s.ts = acc; acc += s.dur; s.te = acc; }
const TOTAL = acc;

/* -------- environment / weather curves -------- */
const CH = {
  // share of night (0 = day, 1 = full night)
  night: [[0, 0], [49.5, 0], [52.5, 0.42], [60, 0.52], [78, 0.56], [81.5, 0.92], [85, 1.0], [99.5, 1.0], [103, 0.72], [106, 0.40], [108.5, 0.22], [111, 0.15]],
  // storm strength
  storm: [[0, 0.02], [27.8, 0.02], [29.6, 0.56], [36.8, 0.60], [38.6, 0.14], [46, 0.10], [50, 0.22], [52, 1.0], [59.6, 1.0], [60.6, 0.42], [64, 0.30], [70, 0.34], [77.5, 0.28], [80.5, 0.10], [86, 0.10], [97, 0.06], [111, 0.03]],
  // rain
  rain: [[0, 0], [28, 0.06], [29.8, 0.92], [36.8, 0.85], [38.8, 0.06], [40.5, 0], [50.3, 0], [52, 1.0], [59.4, 1.0], [60.4, 0.22], [61.2, 0], [111, 0]],
  // surface wetness
  wet: [[0, 0.55], [15, 0.42], [27.5, 0.36], [30.5, 0.60], [34.5, 0.95], [38, 1.0], [59.5, 1.0], [111, 1.0]],
  // golden-hour palette strength
  gold: [[0, 1.0], [28.0, 1.0], [28.8, 0.0], [37.2, 0.0], [37.7, 1.0], [50.5, 1.0], [51.6, 0.20], [56, 0.06], [60, 0.02], [78, 0], [111, 0]],
  // snow palette (sky/mood) strength
  snow: [[0, 0], [59.6, 0], [61.0, 0.92], [62.0, 1.0], [77.5, 1.0], [80.5, 0.30], [85.5, 0.0], [111, 0]],
  // falling snow particles
  snowfall: [[0, 0], [59.8, 0], [61.4, 0.88], [63.0, 1.0], [77.8, 1.0], [79.5, 0.55], [81.5, 0], [111, 0]],
  // snow accumulation on surfaces
  cover: [[0, 0], [59.8, 0], [62.2, 0.72], [65.5, 1.0], [78, 1.0], [111, 0.94]],
  // pink dawn palette
  dawn: [[0, 0], [97.5, 0], [100.5, 0.35], [104, 0.82], [106.5, 1.0], [111, 0.78]],
  // overcast day-rain palette
  overcast: [[0, 0], [28.1, 0], [29.6, 1.0], [36.8, 1.0], [38.5, 0], [111, 0]],
  // god rays strength (off at night — bright windows would streak)
  god: [[0, 0.55], [10, 0.60], [19, 0.55], [27.9, 0.60], [29.5, 0.04], [37.2, 0.04], [38.2, 0.95], [50.5, 1.0], [51.8, 0.06], [59.5, 0.06], [61, 0.04], [76, 0.04], [77.5, 0.0], [97.5, 0.0], [101, 0.62], [105, 0.78], [108.5, 0.45], [110.5, 0.0]],
  // lens flare strength
  flare: [[0, 0.35], [10, 0.40], [19, 0.35], [27.9, 0.40], [29.5, 0.0], [37.2, 0.0], [38.2, 0.80], [50.5, 0.85], [51.8, 0.0], [59.5, 0.0], [61, 0.0], [97.5, 0.0], [101, 0.42], [105, 0.52], [108.5, 0.26], [110.5, 0.0]],
  // exposure multiplier
  exp: [[0, 1.1], [28, 1.1], [29.5, 1.05], [37.2, 1.05], [38.5, 1.0], [50.5, 1.0], [52, 0.98], [60, 1.09], [78, 1.09], [80, 1.0], [86.5, 1.0], [97.5, 1.0], [104, 1.03], [111, 1.03]],
  // water sun-glitter strength
  sunSpec: [[0, 1.0], [28, 1.0], [29.5, 0.25], [37.2, 0.2], [38.2, 1.6], [50.5, 1.7], [51.8, 0.3], [60, 0.3], [78, 0.3], [80, 0.12], [86, 0.06], [97.5, 0.08], [104, 0.8], [111, 0.6]],
};

/* -------- lightning events (absolute time, amplitude) -------- */
const BOLTS = [
  [51.35, 0.28], [52.55, 0.55], [54.75, 1.15], [57.45, 0.75], [59.05, 0.42],
];
function boltProfile(x) {
  if (x < 0 || x > 0.6) return 0;
  const rise = Math.min(1, x / 0.022);
  const main = 0.62 * Math.exp(-x * 16.0) * (0.62 + 0.38 * Math.sin(x * 88 + 0.5));
  const sub = 0.55 * Math.exp(-Math.pow((x - 0.15) / 0.045, 2));
  const tail = 0.18 * Math.exp(-x * 5.5);
  return clamp((main + sub + tail) * rise, 0, 1.25);
}
function flashAt(t) {
  let f = 0;
  for (const [bt, ba] of BOLTS) f += ba * boltProfile(t - bt);
  return Math.min(1.3, f);
}

export function buildMovie(ctx) {
  const {
    THREE: _T, scene, camera, renderer, composer, applyEnvironment, weather, town, skyUniforms, gradePass,
    starMat, sun, hemi, state, godPass, bloom,
  } = ctx;
  const _c1 = new THREE.Color(), _c2 = new THREE.Color();
  const _sunPos = new THREE.Vector3(), _fwd = new THREE.Vector3();
  let lastShadowFrame = -99, lastShadowInt = false;

  function shotAt(t) {
    for (const s of SHOTS) if (t < s.te) return s;
    return SHOTS[SHOTS.length - 1];
  }

  function apply(t) {
    const shot = shotAt(t);
    const u = clamp((t - shot.ts) / shot.dur);
    const k = easeInOutCubic(u);
    const pos = bez(shot.p0, shot.pc, shot.p1, k);
    const tgt = bez(shot.g0, shot.gc, shot.g1, k);
    // gentle organic camera float
    const sh = shot.shake ?? 0.6;
    const sx = (Math.sin(t * 0.83 + 1.7) * 0.55 + Math.sin(t * 1.91 + 0.4) * 0.28 + Math.sin(t * 0.37) * 0.5) * 0.045 * sh;
    const sy = (Math.sin(t * 0.71 + 3.1) * 0.55 + Math.sin(t * 1.63 + 2.2) * 0.28 + Math.sin(t * 0.29 + 1.0) * 0.5) * 0.035 * sh;
    camera.position.set(pos[0] + sx, pos[1] + sy, pos[2] + sx * 0.6);
    camera.up.set(0, 1, 0);
    camera.lookAt(tgt[0] + sx * 0.4, tgt[1] + sy * 0.4, tgt[2]);
    camera.fov = lerp(shot.f0, shot.f1, k);
    camera.updateProjectionMatrix();
    camera.updateMatrixWorld(true);
    state.interior = !!shot.interior;

    // ---- environment base ----
    const nt = clamp(curve(CH.night, t), 0, 1);
    applyEnvironment(nt, true);
    if (shot.sun) sun.position.set(shot.sun[0], shot.sun[1], shot.sun[2]);
    skyUniforms.sunDir.value.copy(sun.position).sub(sun.target.position).normalize();

    // ---- golden hour overrides ----
    const gd = curve(CH.gold, t);
    if (gd > 0.001) {
      sun.color.lerp(_c1.set(0xffa860), gd);
      sun.intensity += (3.95 - sun.intensity) * gd;
      skyUniforms.cTop.value.lerp(_c1.set(0x2f5f9c), gd);
      skyUniforms.cHorizon.value.lerp(_c1.set(0xffa45c), gd);
      skyUniforms.cBottom.value.lerp(_c1.set(0x8a7a68), gd);
      skyUniforms.sunColor.value.lerp(_c1.set(0xffc27a), gd);
      skyUniforms.cloudCol.value.lerp(_c1.set(0xffc08e), gd);
      skyUniforms.cloudShade.value.lerp(_c1.set(0x6a6a92), gd);
      skyUniforms.sunGlow.value += (46 - skyUniforms.sunGlow.value) * gd;
      skyUniforms.sunSize.value += (0.00085 - skyUniforms.sunSize.value) * gd;
      skyUniforms.sunPower.value += (0.72 - skyUniforms.sunPower.value) * gd;
      skyUniforms.cloudAmt.value += (0.95 - skyUniforms.cloudAmt.value) * gd;
      scene.fog.color.lerp(_c1.set(0xe8b685), gd * 0.9);
      scene.fog.near += (170 - scene.fog.near) * gd;
      scene.fog.far += (650 - scene.fog.far) * gd;
      hemi.color.lerp(_c1.set(0xa8c4ee), gd);
      hemi.groundColor.lerp(_c1.set(0x6d5c4e), gd);
      hemi.intensity += (0.56 - hemi.intensity) * gd;
      if (bloom) {
        bloom.strength += (0.24 - bloom.strength) * gd;
        bloom.threshold += (0.84 - bloom.threshold) * gd;
      }
      gradePass.uniforms.uSaturation.value += (1.06 - gradePass.uniforms.uSaturation.value) * gd;
      gradePass.uniforms.uContrast.value += (1.12 - gradePass.uniforms.uContrast.value) * gd;
      gradePass.uniforms.uWarm.value += (1.2 - gradePass.uniforms.uWarm.value) * gd;
    }

    // ---- overcast day-rain overrides ----
    const oc = curve(CH.overcast, t);
    if (oc > 0.001) {
      sun.color.lerp(_c1.set(0xdfe4ec), oc);
      sun.intensity += (1.15 - sun.intensity) * oc;
      hemi.color.lerp(_c1.set(0xb9c7d8), oc);
      hemi.groundColor.lerp(_c1.set(0x70757c), oc);
      hemi.intensity += (0.78 - hemi.intensity) * oc;
      skyUniforms.cloudCol.value.lerp(_c1.set(0x9aa5b2), oc);
      skyUniforms.cloudShade.value.lerp(_c1.set(0x515b69), oc);
      skyUniforms.cTop.value.lerp(_c1.set(0x4c5c72), oc);
      skyUniforms.cHorizon.value.lerp(_c1.set(0xb9c2cc), oc);
      skyUniforms.sunColor.value.lerp(_c1.set(0xd7dde6), oc);
      scene.fog.color.lerp(_c1.set(0xaab4c0), oc * 0.85);
      gradePass.uniforms.uSaturation.value += (0.86 - gradePass.uniforms.uSaturation.value) * oc;
      gradePass.uniforms.uWarm.value += (0.25 - gradePass.uniforms.uWarm.value) * oc;
    }

    // ---- snowy blue-hour overrides ----
    const sn = curve(CH.snow, t);
    if (sn > 0.001) {
      skyUniforms.cTop.value.lerp(_c1.set(0x263c5e), sn);
      skyUniforms.cHorizon.value.lerp(_c1.set(0xaec0d8), sn);
      skyUniforms.cBottom.value.lerp(_c1.set(0x4c5769), sn);
      skyUniforms.sunColor.value.lerp(_c1.set(0xd3ddec), sn);
      skyUniforms.cloudCol.value.lerp(_c1.set(0xbccadd), sn);
      skyUniforms.cloudShade.value.lerp(_c1.set(0x55647e), sn);
      skyUniforms.sunGlow.value += (14 - skyUniforms.sunGlow.value) * sn;
      skyUniforms.sunPower.value += (0.32 - skyUniforms.sunPower.value) * sn;
      skyUniforms.cloudAmt.value += (1.85 - skyUniforms.cloudAmt.value) * sn;
      sun.color.lerp(_c1.set(0xd6e0f0), sn);
      sun.intensity += (1.5 - sun.intensity) * sn;
      hemi.color.lerp(_c1.set(0x9db1cc), sn);
      hemi.groundColor.lerp(_c1.set(0x55617a), sn);
      hemi.intensity += (0.8 - hemi.intensity) * sn;
      scene.fog.color.lerp(_c1.set(0x94a5bd), sn * 0.92);
      scene.fog.near += (42 - scene.fog.near) * sn;
      scene.fog.far += (430 - scene.fog.far) * sn;
      if (bloom) {
        bloom.strength += (0.5 - bloom.strength) * sn;
        bloom.threshold += (0.74 - bloom.threshold) * sn;
      }
      gradePass.uniforms.uSaturation.value += (0.84 - gradePass.uniforms.uSaturation.value) * sn;
      gradePass.uniforms.uContrast.value += (1.05 - gradePass.uniforms.uContrast.value) * sn;
      gradePass.uniforms.uWarm.value += (0.42 - gradePass.uniforms.uWarm.value) * sn;
    }

    // ---- dawn mood overrides ----
    const dw = curve(CH.dawn, t);
    if (dw > 0.001) {
      skyUniforms.cTop.value.lerp(_c1.set(0x2e5c96), dw * 0.9);
      skyUniforms.cHorizon.value.lerp(_c1.set(0xff9c5e), dw * 0.95);
      skyUniforms.cloudCol.value.lerp(_c1.set(0xffc3a6), dw * 0.95);
      skyUniforms.cloudShade.value.lerp(_c1.set(0x7c6f98), dw * 0.9);
      skyUniforms.sunColor.value.lerp(_c1.set(0xffa257), dw * 0.92);
      skyUniforms.sunGlow.value += (58 - skyUniforms.sunGlow.value) * dw;
      skyUniforms.sunPower.value += (0.85 - skyUniforms.sunPower.value) * dw;
      sun.color.lerp(_c1.set(0xffb070), dw * 0.85);
      sun.intensity *= (1 - 0.16 * dw);
      if (starMat) starMat.opacity *= (1 - dw);
      gradePass.uniforms.uSaturation.value += (1.05 - gradePass.uniforms.uSaturation.value) * dw;
      gradePass.uniforms.uWarm.value += (0.95 - gradePass.uniforms.uWarm.value) * dw;
    }

    // ---- weather ----
    const st = curve(CH.storm, t);
    const rain = curve(CH.rain, t);
    const wet = curve(CH.wet, t);
    const snow = curve(CH.snowfall, t);
    const cover = curve(CH.cover, t);
    const fl = flashAt(t);
    weather.setReflection(shot.reflect || 0);
    weather.applyState({
      time: t, night: nt, storm: st, rain, wet, flash: fl, snow, cover,
      rainVis: shot.interior ? 0 : rain,
      snowVis: shot.interior ? 0 : snow,
      sunSpec: curve(CH.sunSpec, t),
      exposure: 1, waterExposure: 1.0,
    });
    // exposure multiplier
    renderer.toneMappingExposure *= curve(CH.exp, t);
    // sky animation time
    skyUniforms.uTime.value = t * 0.5 + 3.0;
    // birds & town ambience (dt = 0 → time-addressable)
    if (town && town.update) town.update(t, 0);

    // ---- god rays + lens flare (sun screen position) ----
    if (godPass) {
      let vis = 0;
      if (!shot.interior) {
        camera.getWorldDirection(_fwd);
        const facing = _fwd.dot(skyUniforms.sunDir.value);
        if (facing > 0.05) {
          _sunPos.copy(camera.position).addScaledVector(skyUniforms.sunDir.value, 600).project(camera);
          const ex = Math.max(Math.abs(_sunPos.x), Math.abs(_sunPos.y));
          vis = smooth((facing - 0.05) / 0.35) * (1 - smooth((ex - 0.78) / 0.55));
          godPass.uniforms.uSun.value.set(_sunPos.x * 0.5 + 0.5, _sunPos.y * 0.5 + 0.5);
        }
      }
      godPass.uniforms.uStrength.value = curve(CH.god, t) * vis;
      godPass.uniforms.uFlare.value = curve(CH.flare, t) * vis;
    }

    // film grain ticks with frames
    const frame = Math.round(t * 24);
    gradePass.uniforms.uTime.value = (frame * 0.6180339) % 7.0 + 1.0;

    // ---- fades ----
    let fade = 0;
    if (t < 2.4) fade = Math.max(fade, 1 - smooth(t / 2.4));
    if (t > TOTAL - 2.6) fade = Math.max(fade, smooth((t - (TOTAL - 2.6)) / 2.4));
    gradePass.uniforms.uFade.value = fade;

    // ---- shadow throttling (software renderer): refresh every 3rd frame or on flash ----
    const fnum = Math.round(t * 24);
    const dnum = fnum - lastShadowFrame;
    if (dnum < 0 || dnum >= 3 || fl > 0.015 || lastShadowInt !== !!shot.interior) renderer.shadowMap.needsUpdate = true;
    lastShadowFrame = fnum;
    lastShadowInt = !!shot.interior;
  }

  function renderAt(t) {
    apply(t);
    weather.captureReflection();
    composer.render();
  }

  return { TOTAL, SHOTS, CH, BOLTS, apply, renderAt, flashAt, curve };
}
