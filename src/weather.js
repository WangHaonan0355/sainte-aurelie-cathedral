import * as THREE from 'three';

/* ==================================================================== */
/*  Cinematic weather system: rain, splashes, puddles, wet surfaces,     */
/*  lightning, and reflective river water with real planar reflections.  */
/* ==================================================================== */

function rng(seed) {
  let s = seed >>> 0;
  return () => { s = (s * 1664525 + 1013904223) >>> 0; return s / 4294967296; };
}

function makeNormalMap(srcCanvas, strength = 2.4, aniso = 4) {
  const S = srcCanvas.width;
  const sc = srcCanvas.getContext('2d');
  const img = sc.getImageData(0, 0, S, S).data;
  const cv = document.createElement('canvas'); cv.width = cv.height = S;
  const cx = cv.getContext('2d');
  const out = cx.createImageData(S, S);
  const H = (i, j) => img[(((j + S) % S) * S + ((i + S) % S)) * 4] / 255;
  for (let j = 0; j < S; j++) for (let i = 0; i < S; i++) {
    const dx = (H(i + 1, j) - H(i - 1, j)) * strength;
    const dy = (H(i, j + 1) - H(i, j - 1)) * strength;
    let nx = -dx, ny = -dy, nz = 1;
    const l = Math.hypot(nx, ny, nz); nx /= l; ny /= l; nz /= l;
    const o = (j * S + i) * 4;
    out.data[o] = (nx * 0.5 + 0.5) * 255;
    out.data[o + 1] = (ny * 0.5 + 0.5) * 255;
    out.data[o + 2] = (nz * 0.5 + 0.5) * 255;
    out.data[o + 3] = 255;
  }
  cx.putImageData(out, 0, 0);
  const t = new THREE.CanvasTexture(cv);
  t.wrapS = t.wrapT = THREE.RepeatWrapping;
  t.anisotropy = aniso;
  t.colorSpace = THREE.NoColorSpace;
  t.needsUpdate = true;
  return t;
}

const GLSL_COMMON = /* glsl */`
  float wh21(vec2 p) { p = fract(p * vec2(123.34, 456.21)); p += dot(p, p + 45.32); return fract(p.x * p.y); }
  float wnoise(vec2 p) {
    vec2 i = floor(p), f = fract(p);
    f = f * f * (3.0 - 2.0 * f);
    float a = wh21(i), b = wh21(i + vec2(1.0, 0.0)), c = wh21(i + vec2(0.0, 1.0)), d = wh21(i + vec2(1.0, 1.0));
    return mix(mix(a, b, f.x), mix(c, d, f.x), f.y);
  }
  float wfbm(vec2 p) {
    float v = 0.0, a = 0.5;
    for (int i = 0; i < 3; i++) { v += a * wnoise(p); p = p * 2.07 + vec2(17.3, 9.1); a *= 0.5; }
    return v;
  }
  // expanding rain-drop rings, returns perturbed normal offset in xz
  vec2 rainRipples(vec2 p, float t) {
    vec2 n = vec2(0.0);
    for (int k = 0; k < 2; k++) {
      float fk = float(k);
      vec2 q = p * (k == 0 ? 0.62 : 1.05) + fk * 13.7;
      vec2 id = floor(q);
      vec2 f = fract(q) - 0.5;
      float rnd = wh21(id + fk * 3.1);
      float rnd2 = wh21(id * 1.7 + 4.2);
      float tt = fract(t * (0.75 + 0.5 * rnd) + rnd2 * 5.0);
      vec2 c = (vec2(wh21(id + 1.3), wh21(id + 2.9)) - 0.5) * 0.55;
      vec2 d = f - c;
      float dist = length(d) + 1e-4;
      float rad = tt * 0.46;
      float w = smoothstep(0.085, 0.0, abs(dist - rad));
      float ring = sin((dist - rad) * 44.0) * w * (1.0 - tt) * (1.0 - tt);
      n += (d / dist) * ring;
    }
    return n;
  }
`;

const GLSL_SKY = /* glsl */`
  uniform vec3 uSkyTop, uSkyHor, uSkyCloud, uSkyCloudSh, uSunCol, uSunDir;
  uniform float uCloudAmt, uFlash, uCityGlow;
  vec3 skyRefl(vec3 R) {
    float h = clamp(R.y, 0.0, 1.0);
    vec3 c = mix(uSkyHor, uSkyTop, pow(h, 0.42));
    vec2 cuv = R.xz / (max(R.y, 0.0) + 0.16);
    float cl = wfbm(cuv * 0.55 + vec2(uTime * 0.006, 0.0));
    cl = smoothstep(0.42, 0.82, cl);
    vec3 cc = mix(uSkyCloudSh, uSkyCloud, cl) * (0.55 + 0.55 * cl);
    float cf = clamp(uCloudAmt, 0.0, 1.6) * smoothstep(0.0, 0.10, R.y);
    c = mix(c, cc, clamp(cf * 0.72, 0.0, 0.90));
    // city / window lights band near the horizon (night reflections in puddles)
    float az = atan(R.x, R.z);
    float band = exp(-abs(R.y - 0.035) * 13.0);
    float g = wh21(vec2(floor(az * 46.0), 7.0));
    float warm = smoothstep(0.78, 1.0, g) * band;
    c += vec3(1.0, 0.55, 0.22) * warm * uCityGlow * 2.2;
    // sun / moon
    float sd = max(dot(R, uSunDir), 0.0);
    c += uSunCol * (pow(sd, 600.0) * 9.0 + pow(sd, 36.0) * 0.55) * (1.0 - clamp(uCloudAmt, 0.0, 1.0) * 0.55);
    // lightning
    c += vec3(0.55, 0.66, 0.92) * uFlash * (0.25 + cl * 1.6);
    return c;
  }
`;

export function buildWeather(ctx) {
  const {
    scene, camera, renderer, town, skyUniforms, std, aniso,
    glassMats, materials: M, sun, hemi, starMat, bloom, gradePass,
  } = ctx;
  const THREE_ = THREE;

  /* ---------------------------------------------------------------- */
  /*  Wetness registry                                                 */
  /* ---------------------------------------------------------------- */
  const SNOW_COL = new THREE.Color(0xe9f0f9);
  const SNOW_TINT = new THREE.Color(1.0, 1.035, 1.09);

  /* seamless bluish-white snow albedo (value-noise drifts + sparkle) */
  function makeSnowCanvas() {
    const S = 256;
    const cv = document.createElement('canvas'); cv.width = cv.height = S;
    const cx = cv.getContext('2d');
    const img = cx.createImageData(S, S);
    const r = rng(7717);
    const P = 8, grid = new Float32Array(P * P);
    for (let i = 0; i < grid.length; i++) grid[i] = r();
    const sm = (t) => t * t * (3 - 2 * t);
    const at = (ix, iy) => grid[(((iy % P) + P) % P) * P + (((ix % P) + P) % P)];
    const vn = (x, y) => {
      const xi = Math.floor(x), yi = Math.floor(y), fx = sm(x - xi), fy = sm(y - yi);
      const a = at(xi, yi), b = at(xi + 1, yi), c = at(xi, yi + 1), d = at(xi + 1, yi + 1);
      return a + (b - a) * fx + (c - a) * fy + (a - b - c + d) * fx * fy;
    };
    for (let j = 0; j < S; j++) for (let i = 0; i < S; i++) {
      const u = i / S, v = j / S;
      let n = vn(u * P, v * P) * 0.52 + vn(u * P * 2, v * P * 2) * 0.26 + vn(u * P * 4, v * P * 4) * 0.14 + vn(u * P * 8, v * P * 8) * 0.08;
      n = (n - 0.5) * 2.0;                       // -1..1 drift relief
      const drift = Math.sin(u * Math.PI * 2 * 2 + vn(u * P * 2, v * P * 2) * 4.0) * 0.35;
      const val = n + drift;
      const sp = r() < 0.012 ? 10 + r() * 12 : 0; // sparkle grains
      const o = (j * S + i) * 4;
      img.data[o] = Math.max(0, Math.min(255, 232 + val * 11 + sp));
      img.data[o + 1] = Math.max(0, Math.min(255, 237 + val * 10 + sp));
      img.data[o + 2] = Math.max(0, Math.min(255, 245 + val * 8 + sp));
      img.data[o + 3] = 255;
    }
    cx.putImageData(img, 0, 0);
    return cv;
  }
  const snowCanvas = makeSnowCanvas();
  function snowTexFor(srcMap) {
    const t = new THREE.CanvasTexture(snowCanvas);
    t.wrapS = t.wrapT = THREE.RepeatWrapping;
    t.colorSpace = THREE.SRGBColorSpace;
    t.anisotropy = 4;
    if (srcMap) {
      if (srcMap.repeat) t.repeat.copy(srcMap.repeat);
      if (srcMap.offset) t.offset.copy(srcMap.offset);
      t.rotation = srcMap.rotation || 0;
      if (srcMap.center) t.center.copy(srcMap.center);
    }
    t.needsUpdate = true;
    return t;
  }

  const wetList = [];
  function addWet(mat, o) {
    const snowW = o.snowW !== undefined ? o.snowW : (o.wetRough <= 0.30 ? 0.88 : o.wetRough <= 0.55 ? 0.32 : 0.12);
    const swap = (!!o.swapToSnow || snowW >= 0.6) && !!mat.map;
    const snowMap = swap ? (o.snowMap || snowTexFor(mat.map)) : null;
    const snowGain = swap ? 0 : (o.snowGain !== undefined ? o.snowGain : (mat.map ? 1.35 : 0.0));
    wetList.push({
      mat,
      dryCol: mat.color.clone(),
      wetCol: mat.color.clone().multiplyScalar(1 - o.darken),
      rough: o.rough, wetRough: o.wetRough,
      env: o.env, wetEnv: o.wetEnv, snowW, snowGain,
      swap, dryMap: mat.map || null, snowMap,
      metal0: mat.metalness || 0,
    });
  }
  for (const e of (town.wetList || [])) addWet(e.mat, e);
  if (M) {
    addWet(M.M_ashlar, { rough: 0.94, wetRough: 0.52, env: 0.26, wetEnv: 0.62, darken: 0.34, snowW: 0.26, snowGain: 0.5 });
    addWet(M.M_trim, { rough: 0.88, wetRough: 0.5, env: 0.3, wetEnv: 0.62, darken: 0.28, snowW: 0.34, snowGain: 0.5 });
    addWet(M.M_roof, { rough: 0.58, wetRough: 0.2, env: 0.85, wetEnv: 1.45, darken: 0.22, snowW: 0.94, snowGain: 2.5 });
    addWet(M.M_wood, { rough: 0.72, wetRough: 0.4, env: 0.2, wetEnv: 0.45, darken: 0.32, snowW: 0.16, snowGain: 0.6 });
    addWet(M.M_copper, { rough: 0.5, wetRough: 0.24, env: 0.95, wetEnv: 1.4, darken: 0.12, snowW: 0.85, snowGain: 0.2 });
    addWet(M.M_paving, { rough: 0.9, wetRough: 0.3, env: 0.16, wetEnv: 0.9, darken: 0.4, snowW: 0.9, snowGain: 1.5 });
    if (M.grassMat) addWet(M.grassMat, { rough: 1.0, wetRough: 0.8, env: 0.03, wetEnv: 0.06, darken: 0.2, snowW: 0.96, snowGain: 0.22, swapToSnow: true, snowMap: null });
  }
  let wetCurrent = -1, snowCurrent = -1;
  function applyWet(w, snow = 0) {
    if (Math.abs(w - wetCurrent) < 0.002 && Math.abs(snow - snowCurrent) < 0.002) return;
    wetCurrent = w; snowCurrent = snow;
    for (const e of wetList) {
      e.mat.roughness = e.rough + (e.wetRough - e.rough) * w;
      e.mat.color.copy(e.dryCol).lerp(e.wetCol, w);
      e.mat.envMapIntensity = e.env + (e.wetEnv - e.env) * w;
      const k = Math.min(1, snow * e.snowW);
      if (e.metal0) e.mat.metalness = e.metal0 * (1 - k);
      const snowed = e.swap && k > 0.4;
      if (e.swap) {
        const wantMap = snowed ? e.snowMap : e.dryMap;
        if (e.mat.map !== wantMap) { e.mat.map = wantMap; e.mat.needsUpdate = true; }
      }
      if (k > 0.001) {
        if (snowed) {
          // map already swapped to the white snow albedo: tint softly, no gain
          e.mat.color.copy(e.wetCol).lerp(SNOW_TINT, k);
        } else {
          e.mat.color.lerp(SNOW_COL, k);
          if (e.snowGain > 0) e.mat.color.multiplyScalar(1 + e.snowGain * k);
        }
        e.mat.roughness += (0.86 - e.mat.roughness) * k;
        e.mat.envMapIntensity += (0.26 - e.mat.envMapIntensity) * k;
      }
    }
  }

  /* ---------------------------------------------------------------- */
  /*  Normal maps from the procedural water bump canvas                */
  /* ---------------------------------------------------------------- */
  const bumpCanvas = ctx.waterBumpCanvas;
  const nrmA = bumpCanvas ? makeNormalMap(bumpCanvas, 2.6, aniso || 4) : null;
  const nrmB = bumpCanvas ? makeNormalMap(bumpCanvas, 4.2, aniso || 4) : nrmA;

  /* ---------------------------------------------------------------- */
  /*  Shared sky reflection uniforms                                   */
  /* ---------------------------------------------------------------- */
  const skyReflUniforms = () => ({
    uSkyTop: skyUniforms.cTop,
    uSkyHor: skyUniforms.cHorizon,
    uSkyCloud: skyUniforms.cloudCol,
    uSkyCloudSh: skyUniforms.cloudShade,
    uSunCol: skyUniforms.sunColor,
    uSunDir: skyUniforms.sunDir,
    uCloudAmt: skyUniforms.cloudAmt,
    uFlash: skyUniforms.uFlash,
    uTime: skyUniforms.uTime,
    uCityGlow: { value: 0 },
  });

  /* ---------------------------------------------------------------- */
  /*  River water (planar reflection + ripples + fresnel)              */
  /* ---------------------------------------------------------------- */
  const reflRT = new THREE.WebGLRenderTarget(1280, 536, {
    type: THREE.HalfFloatType, minFilter: THREE.LinearFilter, magFilter: THREE.LinearFilter, depthBuffer: true,
  });
  const reflCam = new THREE.PerspectiveCamera();
  const _dir = new THREE.Vector3(), _look = new THREE.Vector3(), _up = new THREE.Vector3();
  const _texMat = new THREE.Matrix4();

  const riverUni = Object.assign(
    THREE.UniformsUtils.merge([THREE.UniformsLib.fog]),
    skyReflUniforms(),
    {
      tRefl: { value: reflRT.texture },
      uTexMat: { value: new THREE.Matrix4() },
      uHasRefl: { value: 0 },
      tN1: { value: nrmA }, tN2: { value: nrmB },
      uTime: { value: 0 },
      uRain: { value: 0 }, uNight: { value: 0 }, uStorm: { value: 0 }, uSunSpec: { value: 1.0 },
      uDeep: { value: new THREE.Color(0x0a2429) }, uShallow: { value: new THREE.Color(0x1c4a4e) },
      uMist: { value: new THREE.Color(0x8fa0ad) },
      uExposure: { value: 1.0 },
    }
  );
  // make sure tRefl survives merge clone
  riverUni.tRefl.value = reflRT.texture;

  const riverMat = new THREE.ShaderMaterial({
    uniforms: riverUni,
    fog: true,
    vertexShader: /* glsl */`
      varying vec3 vWorldPos;
      varying vec2 vUv;
      #include <fog_pars_vertex>
      void main() {
        vUv = uv;
        vec4 wp = modelMatrix * vec4(position, 1.0);
        vWorldPos = wp.xyz;
        vec4 mvPosition = viewMatrix * wp;
        gl_Position = projectionMatrix * mvPosition;
        #include <fog_vertex>
      }`,
    fragmentShader: /* glsl */`
      uniform sampler2D tRefl, tN1, tN2;
      uniform mat4 uTexMat;
      uniform float uHasRefl, uTime, uRain, uNight, uStorm, uExposure, uSunSpec;
      uniform vec3 uDeep, uShallow, uMist;
      varying vec3 vWorldPos;
      varying vec2 vUv;
      #include <fog_pars_fragment>
      ${GLSL_COMMON}
      ${GLSL_SKY}
      void main() {
        vec3 V = normalize(cameraPosition - vWorldPos);
        // big flowing ripples
        vec2 uv1 = vWorldPos.xz * vec2(0.030, 0.068) + vec2(uTime * 0.010, 0.0);
        vec2 uv2 = vWorldPos.xz * vec2(0.080, 0.145) + vec2(uTime * 0.020, uTime * 0.004);
        vec2 n1 = texture2D(tN1, uv1).xy * 2.0 - 1.0;
        vec2 n2 = texture2D(tN2, uv2).xy * 2.0 - 1.0;
        // wind lanes: glassy streaks alternating with rougher patches
        float lane = wfbm(vWorldPos.xz * vec2(0.030, 0.070) + vec2(uTime * 0.011, 0.0));
        float windK = (0.42 + 0.52 * lane) * (0.80 + 0.15 * sin(uTime * 0.23 + vWorldPos.x * 0.018)) + uRain * 0.26 + uStorm * 0.20;
        vec2 nxy = (n1 * 0.88 + n2 * 0.60) * windK;
        vec2 rip = rainRipples(vWorldPos.xz * 0.92, uTime) * (0.05 + uRain * 1.35);
        nxy += rip * 0.60;
        // slow swell
        nxy += vec2(sin(vWorldPos.x * 0.06 + uTime * 0.4), cos(vWorldPos.z * 0.11 - uTime * 0.3)) * 0.055;
        vec3 N = normalize(vec3(nxy.x, 1.0, nxy.y));
        float ndv = clamp(dot(N, V), 0.0, 1.0);
        float F = 0.02 + 0.98 * pow(1.0 - ndv, 5.0);
        // reflection sampling — planar mirror with ripple-blurred multi-tap
        vec3 R = reflect(-V, N);
        vec3 sky = skyRefl(R);
        vec4 ruv = uTexMat * vec4(vWorldPos, 1.0);
        vec2 suv = ruv.xy / max(ruv.w, 1e-4);
        float dist = clamp(ruv.w * 0.020, 0.25, 1.7);
        vec2 duv = suv + nxy * vec2(0.012, 0.030) * dist;
        vec3 planar = texture2D(tRefl, clamp(duv, 0.002, 0.998)).rgb * 0.50
                    + texture2D(tRefl, clamp(duv + vec2(0.0025, 0.010) * dist, 0.002, 0.998)).rgb * 0.25
                    + texture2D(tRefl, clamp(duv - vec2(0.0020, 0.008) * dist, 0.002, 0.998)).rgb * 0.25;
        float inner = step(0.0, suv.x) * step(suv.x, 1.0) * step(0.0, suv.y) * step(suv.y, 1.0);
        vec3 refl = mix(sky, planar, uHasRefl * inner);
        vec3 deep = mix(uDeep, uShallow, pow(1.0 - ndv, 1.4));
        deep *= mix(1.0, 0.55, uStorm) * mix(1.0, 0.35, uNight * 0.85);
        // faint volume glow from storm sky
        deep += uMist * 0.05 * (1.0 - uNight) * (0.4 + uRain * 0.5);
        vec3 col = mix(deep, refl, F);
        // ---- sun / moon glitter path: sharp facets + broad sheen, twinkling ----
        vec3 L = normalize(uSunDir);
        vec3 H = normalize(V + L);
        float ndh = max(dot(N, H), 0.0);
        float occ = 1.0 - clamp(uCloudAmt, 0.0, 1.0) * 0.42;
        float glint = pow(ndh, 1500.0) * 46.0 + pow(ndh, 230.0) * 2.6 + pow(ndh, 38.0) * 0.38;
        float tw = wnoise(vWorldPos.xz * 4.3 + vec2(uTime * 1.7, -uTime * 0.9)) * (0.5 + 0.5 * wnoise(vWorldPos.xz * 1.3 - vec2(uTime * 0.6, uTime * 1.1)));
        glint *= 0.25 + 1.75 * smoothstep(0.14, 0.46, tw);
        col += uSunCol * glint * uSunSpec * occ;
        col += vec3(0.55, 0.66, 0.92) * uFlash * 0.22 * F;
        // foam / chop streaks in heavy rain (subtle)
        float chop = smoothstep(0.55, 0.95, n1.y * 0.5 + wfbm(vWorldPos.xz * 0.22 + vec2(uTime * 0.15, 0.0)));
        col += vec3(0.55, 0.62, 0.68) * chop * uRain * 0.09 * (0.3 + F);
        // shoreline: darker shallow edge + drifting foam at the quay walls
        float edgeD = min(vWorldPos.z - 132.0, 162.0 - vWorldPos.z);
        float shore = smoothstep(1.7, 0.0, edgeD);
        float foamN = wfbm(vWorldPos.xz * vec2(0.85, 0.85) + vec2(uTime * 0.33, uTime * 0.05));
        col = mix(col, deep * 0.82 + vec3(0.03, 0.05, 0.05), shore * 0.42);
        col += vec3(0.72, 0.79, 0.86) * shore * smoothstep(0.42, 0.80, foamN) * (0.10 + 0.35 * uRain + 0.12 * uStorm) * (0.35 + F);
        gl_FragColor = vec4(col * uExposure, 1.0);
        #include <fog_fragment>
      }`,
  });
  // swap material on the river mesh
  const riverMesh = town.river.mesh;
  if (riverMesh) { riverMesh.material = riverMat; riverMesh.frustumCulled = false; }

  /* ---------------------------------------------------------------- */
  /*  Standing water (fountain basin + puddles) — fake sky reflection  */
  /* ---------------------------------------------------------------- */
  const NPL = 10;
  const lightPos = [], lightCol = [];
  for (let i = 0; i < NPL; i++) { lightPos.push(new THREE.Vector3(0, -100, 0)); lightCol.push(new THREE.Color(0, 0, 0)); }
  function makePoolMaterial(opts = {}) {
    const uni = Object.assign(
      THREE.UniformsUtils.merge([THREE.UniformsLib.fog]),
      skyReflUniforms(),
      {
        tN1: { value: nrmA }, tN2: { value: nrmB },
        tRefl: { value: reflRT.texture },
        uTexMat: { value: new THREE.Matrix4() },
        uHasRefl: { value: 0 },
        uTime: { value: 0 }, uRain: { value: 0 }, uNight: { value: 0 }, uStorm: { value: 0 },
        uDeep: { value: new THREE.Color(opts.deep ?? 0x102a2e) },
        uShallow: { value: new THREE.Color(opts.shallow ?? 0x2c5a5d) },
        uAlpha: { value: 1 }, uPresence: { value: 1 },
        uReflGain: { value: opts.reflGain ?? 1.0 },
        uRippleCenter: { value: new THREE.Vector2(opts.rcx ?? 0, opts.rcz ?? 0) },
        uRippleAmp: { value: opts.rippleAmp ?? 0 },
        uEdge: { value: opts.edge ? 1 : 0 },
        uIsPuddle: { value: opts.edge ? 1 : 0 },
        uLP: { value: lightPos }, uLC: { value: lightCol },
      }
    );
    return new THREE.ShaderMaterial({
      uniforms: uni,
      transparent: !!opts.transparent,
      depthWrite: !opts.transparent,
      fog: true,
      polygonOffset: !!opts.transparent,
      polygonOffsetFactor: -3,
      polygonOffsetUnits: -3,
      vertexShader: /* glsl */`
        varying vec3 vWorldPos;
        varying vec2 vUv;
        #include <fog_pars_vertex>
        void main() {
          vUv = uv;
          vec4 wp = modelMatrix * vec4(position, 1.0);
          vWorldPos = wp.xyz;
          vec4 mvPosition = viewMatrix * wp;
          gl_Position = projectionMatrix * mvPosition;
          #include <fog_vertex>
        }`,
      fragmentShader: /* glsl */`
        uniform sampler2D tN1, tN2, tRefl;
        uniform mat4 uTexMat;
        uniform float uHasRefl;
        uniform float uTime, uRain, uNight, uStorm, uAlpha, uPresence, uReflGain, uRippleAmp, uEdge, uIsPuddle;
        uniform vec2 uRippleCenter;
        uniform vec3 uDeep, uShallow;
        uniform vec3 uLP[10];
        uniform vec3 uLC[10];
        varying vec3 vWorldPos;
        varying vec2 vUv;
        #include <fog_pars_fragment>
        ${GLSL_COMMON}
        ${GLSL_SKY}
        void main() {
          vec3 V = normalize(cameraPosition - vWorldPos);
          vec2 p = vWorldPos.xz;
          vec2 uv1 = p * 0.32 + vec2(uTime * 0.03, uTime * 0.012);
          vec2 uv2 = p * 0.71 - vec2(uTime * 0.045, uTime * 0.01);
          vec2 n1 = texture2D(tN1, uv1).xy * 2.0 - 1.0;
          vec2 n2 = texture2D(tN2, uv2).xy * 2.0 - 1.0;
          vec2 nxy = (n1 * 0.34 + n2 * 0.24) * (0.5 + 0.4 * uRain);
          nxy += rainRipples(p * 2.1, uTime * 1.15) * (0.05 + uRain * 0.95) * 0.7;
          // concentric ripple rings from the fountain jets
          vec2 dc = p - uRippleCenter;
          float d = length(dc) + 1e-4;
          nxy += (dc / d) * sin(d * 8.5 - uTime * 7.0) * exp(-d * 0.30) * uRippleAmp * (0.55 + 0.45 * sin(uTime * 19.0 + d * 1.7));
          nxy += (dc / d) * sin(d * 21.0 - uTime * 11.0) * exp(-d * 0.5) * uRippleAmp * 0.35;
          vec3 N = normalize(vec3(nxy.x, 1.0, nxy.y));
          float ndv = clamp(dot(N, V), 0.0, 1.0);
          float F = 0.05 + 0.95 * pow(1.0 - ndv, 3.2);
          vec3 R = reflect(-V, N);
          vec3 reflSky = skyRefl(R);
          // planar mirror (fountain basin in gold shots)
          vec4 ruv = uTexMat * vec4(vWorldPos, 1.0);
          vec2 suv = ruv.xy / max(ruv.w, 1e-4);
          vec2 pduv = clamp(suv + nxy * vec2(0.022, 0.046), 0.002, 0.998);
          vec3 planar = texture2D(tRefl, pduv).rgb * 0.6
                      + texture2D(tRefl, clamp(pduv + vec2(0.0, 0.006), 0.002, 0.998)).rgb * 0.2
                      + texture2D(tRefl, clamp(pduv - vec2(0.003, 0.004), 0.002, 0.998)).rgb * 0.2;
          float inner = step(0.0, suv.x) * step(suv.x, 1.0) * step(0.0, suv.y) * step(suv.y, 1.0);
          vec3 refl = mix(reflSky * 1.15, planar * 1.04, uHasRefl * inner) * uReflGain;
          vec3 deep = mix(uDeep, uShallow, pow(1.0 - ndv, 1.3));
          deep *= mix(1.0, 0.5, uStorm) * mix(1.0, 0.32, uNight * 0.9);
          vec3 col = mix(deep, refl, F);
          vec3 H = normalize(V + normalize(uSunDir));
          float ndh = max(dot(N, H), 0.0);
          col += uSunCol * (pow(ndh, 1400.0) * 30.0 + pow(ndh, 240.0) * 2.0 + pow(ndh, 40.0) * 0.4) * (1.0 - clamp(uCloudAmt, 0.0, 1.0) * 0.4);
          col += vec3(0.55, 0.66, 0.92) * uFlash * 0.2 * F;
          // warm lamp reflections (sharp glints broken up by ripples)
          vec3 specSum = vec3(0.0);
          for (int i = 0; i < 10; i++) {
            vec3 Lv = uLP[i] - vWorldPos;
            float dl = length(Lv);
            vec3 Ld = Lv / max(dl, 0.001);
            vec3 Hh = normalize(V + Ld);
            float sg = pow(max(dot(N, Hh), 0.0), 130.0);
            specSum += uLC[i] * sg / (1.0 + dl * dl * 0.012);
          }
          col += specSum * mix(0.30, 0.85, F) * 0.75;
          float alpha = uAlpha;
          if (uEdge > 0.5) {
            // irregular puddle mask
            float r = length(vUv - 0.5) * 2.0;
            float wob = 0.07 * sin(atan(vUv.y - 0.5, vUv.x - 0.5) * 5.0 + 1.3) + 0.04 * sin(atan(vUv.y - 0.5, vUv.x - 0.5) * 9.0);
            float m = smoothstep(0.94, 0.62, r + wob);
            alpha *= m * uPresence;
          }
          gl_FragColor = vec4(col, alpha);
          #include <fog_fragment>
        }`,
    });
  }

  // fountain basin surface
  let fntMat = null, fntMesh = null;
  if (town.fnt && town.fnt.mesh) {
    fntMesh = town.fnt.mesh;
    fntMat = makePoolMaterial({
      deep: 0x0d2a2e, shallow: 0x27555a, reflGain: 1.0,
      rcx: town.fnt.x, rcz: town.fnt.z, rippleAmp: 0.55,
    });
    fntMesh.material = fntMat;
  }

  /* ---------------------------------------------------------------- */
  /*  Puddles                                                          */
  /* ---------------------------------------------------------------- */
  const puddleGroup = new THREE.Group();
  puddleGroup.name = 'Puddles';
  scene.add(puddleGroup);
  const puddleMats = [];
  {
    const r = rng(20261217);
    const GY = -0.3215;
    const sites = [];
    const inParterre = (x, z) => (Math.abs(Math.abs(x) - 42) < 12.6 && Math.abs(z - 62) < 16.6);
    const ok = (x, z, rad) => {
      const fx = Math.hypot(x, z - 66);
      if (fx < 11.5 + rad) return false;                      // fountain
      if (inParterre(x, z)) return false;
      if (Math.abs(Math.abs(x) - 25) < 4.2 + rad && Math.abs(z - 51) < 4 + rad) return false; // monuments
      if (z > 40 && z < 49.5 && Math.abs(x) < 21) return false; // cathedral steps
      // plaza
      if (fx < 80) return true;
      // avenue (avoid bridge zone)
      if (Math.abs(x) < 11.4 - rad * 0.2 && z > 86 && z < 127) return true;
      if (Math.abs(x) < 11.4 - rad * 0.2 && z > 167 && z < 237) return true;
      // market square
      if (x > 38 && x < 86 && z > -36 && z < 22) return true;
      // side streets
      if (Math.abs(x) > 88 && Math.abs(x) < 131 && Math.abs(z) < 7.4) return true;
      // far-bank promenade
      if (Math.abs(x) < 136 && z > 163.8 && z < 169.5) return true;
      return false;
    };
    let tries = 0;
    const pushSite = (x, z, rx, rz, rot) => {
      if (!ok(x, z, rx)) return false;
      if (sites.some(s => Math.hypot(s.x - x, s.z - z) < (s.rx + rx) * 0.42 + 0.7)) return false;
      sites.push({ x, z, rx, rz, rot });
      return true;
    };
    // avenue (south & north of bridge)
    for (let i = 0; i < 9; i++) { const x = (r() * 2 - 1) * 8.5, z = 89 + r() * 35; pushSite(x, z, 1.1 + r() * 2.4, 0, r() * 0.7 - 0.35); }
    for (let i = 0; i < 16; i++) { const x = (r() * 2 - 1) * 8.8, z = 168.5 + r() * 66; pushSite(x, z, 1.1 + r() * 2.6, 0, r() * 0.6 - 0.3); }
    // plaza around the fountain & southern approach
    for (let i = 0; i < 18; i++) { const a = -1.35 + r() * 2.7, rr = 12.5 + r() * 17; const x = Math.sin(a) * rr, z = 66 + Math.cos(a) * rr; pushSite(x, z, 1.0 + r() * 2.6, 0, r() * Math.PI); }
    // forecourt / market
    for (let i = 0; i < 8; i++) { const x = (r() * 2 - 1) * 20, z = 78 + r() * 12; pushSite(x, z, 1.0 + r() * 2.2, 0, r() * Math.PI); }
    for (let i = 0; i < 9; i++) { const x = 46 + r() * 26, z = -22 + r() * 32; pushSite(x, z, 1.1 + r() * 2.5, 0, r() * Math.PI); }
    // far-bank promenade
    for (let i = 0; i < 6; i++) { const x = (r() * 2 - 1) * 90, z = 164.8 + r() * 4.2; pushSite(x, z, 1.0 + r() * 2.2, 0, r() * 0.5 - 0.25); }
    // random fill across the rest of the map
    tries = 0;
    while (sites.length < 66 && tries++ < 3000) {
      const x = (r() * 2 - 1) * 135, z = 66 + (r() * 2 - 1) * 176;
      const rx = 1.2 + r() * 2.8, rz = rx * (0.45 + r() * 0.45);
      pushSite(x, z, rx, rz, r() * Math.PI);
    }
    sites.forEach(s => { if (!s.rz) s.rz = s.rx * (0.5 + r() * 0.35); });
    for (const s of sites) {
      const geo = new THREE.CircleGeometry(1, 30);
      const pos = geo.attributes.position;
      const seed = s.x * 0.37 + s.z * 0.21;
      for (let i = 0; i < pos.count; i++) {
        const x = pos.getX(i), y = pos.getY(i);
        if (Math.hypot(x, y) < 0.01) continue;
        const a = Math.atan2(y, x);
        const k = 1 + 0.14 * Math.sin(a * 3 + seed) + 0.08 * Math.sin(a * 5 + seed * 2.3) + 0.04 * Math.sin(a * 9 + seed * 0.7);
        pos.setXY(i, x * k, y * k);
      }
      const mat = makePoolMaterial({ deep: 0x10161b, shallow: 0x1e282e, reflGain: 1.0, transparent: true, edge: true });
      mat.uniforms.uAlpha.value = 0.88;
      const m = new THREE.Mesh(geo, mat);
      m.rotation.set(-Math.PI / 2, 0, s.rot);
      m.scale.set(s.rx, s.rz, 1);
      m.position.set(s.x, GY, s.z);
      m.renderOrder = 3;
      puddleGroup.add(m);
      puddleMats.push(mat);
    }
  }
  /* ---------------------------------------------------------------- */
  /*  Rain streaks                                                     */
  /* ---------------------------------------------------------------- */
  const rainGroup = new THREE.Group();
  rainGroup.name = 'Rain';
  scene.add(rainGroup);
  const RAIN_TINT = new THREE.Color(0.66, 0.74, 0.88);
  const rainLayers = [];
  function makeRainLayer({ count, box, len, width, speed, alpha, seed, nearFade = 0.0 }) {
    const geo = new THREE.InstancedBufferGeometry();
    geo.setAttribute('position', new THREE.BufferAttribute(new Float32Array([-0.5, 0, 0, 0.5, 0, 0, 0.5, 1, 0, -0.5, 1, 0]), 3));
    geo.setIndex([0, 1, 2, 0, 2, 3]);
    const r = rng(seed);
    const seeds = new Float32Array(count * 4);
    for (let i = 0; i < count; i++) {
      seeds[i * 4] = r(); seeds[i * 4 + 1] = r(); seeds[i * 4 + 2] = r();
      seeds[i * 4 + 3] = 0.62 + r() * 0.76;
    }
    geo.setAttribute('aSeed', new THREE.InstancedBufferAttribute(seeds, 4));
    geo.instanceCount = count;
    const uni = {
      uTime: { value: 0 }, uCam: { value: new THREE.Vector3() },
      uLen: { value: len }, uWidth: { value: width }, uSpeed: { value: speed },
      uBox: { value: new THREE.Vector3(box[0], box[1], box[2]) },
      uAlpha: { value: 0 }, uWind: { value: new THREE.Vector2(0.16, 0.05) },
      uTint: { value: RAIN_TINT.clone() }, uNearFade: { value: nearFade },
      uFlash: { value: 0 },
    };
    const mat = new THREE.ShaderMaterial({
      uniforms: uni,
      transparent: true, depthWrite: false, depthTest: true,
      blending: THREE.AdditiveBlending, toneMapped: false,
      vertexShader: /* glsl */`
        attribute vec4 aSeed;
        uniform float uTime, uLen, uWidth, uSpeed, uAlpha, uNearFade, uFlash;
        uniform vec3 uCam, uBox, uTint;
        uniform vec2 uWind;
        varying vec2 vUv;
        varying float vA;
        void main() {
          float sp = uSpeed * aSeed.w;
          float fall = uTime * sp;
          vec3 p;
          p.x = mod(aSeed.x * uBox.x + uWind.x * fall * sp * 0.06, uBox.x) - uBox.x * 0.5;
          p.y = mod(aSeed.y * uBox.y - fall, uBox.y) - uBox.y * 0.30;
          p.z = mod(aSeed.z * uBox.z + uWind.y * fall * sp * 0.06, uBox.z) - uBox.z * 0.5;
          vec3 base = uCam + p;
          vec3 dir = normalize(vec3(uWind.x * 0.55, -1.0, uWind.y * 0.55));
          vec3 vp = (viewMatrix * vec4(base, 1.0)).xyz;
          vec3 vd = normalize((viewMatrix * vec4(dir, 0.0)).xyz);
          vec3 right = normalize(cross(vd, vec3(0.0, 0.0, 1.0)));
          float L = uLen * (0.65 + 0.7 * aSeed.w);
          float W = uWidth * (0.7 + 0.6 * fract(aSeed.x * 7.3));
          vp += right * (position.x * W) + vd * (position.y * L);
          float edge = 1.0 - smoothstep(0.30 * uBox.x, 0.5 * uBox.x, length(p.xz));
          float nearF = mix(1.0, smoothstep(0.35, 2.2, length(p.xz)), uNearFade);
          float vert = smoothstep(0.0, 0.12, p.y + uBox.y * 0.30) * (1.0 - smoothstep(0.55 * uBox.y, 0.70 * uBox.y, p.y));
          vA = edge * nearF * vert * uAlpha;
          vUv = vec2(position.x + 0.5, position.y);
          gl_Position = projectionMatrix * vec4(vp, 1.0);
        }`,
      fragmentShader: /* glsl */`
        uniform vec3 uTint;
        uniform float uFlash;
        varying vec2 vUv;
        varying float vA;
        void main() {
          float ax = 1.0 - abs(vUv.x * 2.0 - 1.0);
          float a = smoothstep(0.0, 0.75, ax);
          a *= smoothstep(0.0, 0.25, vUv.y) * smoothstep(1.0, 0.55, vUv.y);
          vec3 c = uTint * (1.0 + uFlash * 1.6);
          gl_FragColor = vec4(c * a * vA, a * vA);
        }`,
    });
    const mesh = new THREE.Mesh(geo, mat);
    mesh.frustumCulled = false;
    mesh.renderOrder = 20;
    rainGroup.add(mesh);
    rainLayers.push({ mesh, uni });
    return mesh;
  }
  // near heavy streaks
  makeRainLayer({ count: 2300, box: [36, 24, 36], len: 0.6, width: 0.019, speed: 19, alpha: 0.62, seed: 11, nearFade: 1.0 });
  // mid layer
  makeRainLayer({ count: 3400, box: [72, 40, 72], len: 1.0, width: 0.034, speed: 19, alpha: 0.34, seed: 23, nearFade: 1.0 });
  // far veil
  makeRainLayer({ count: 3800, box: [132, 60, 132], len: 1.5, width: 0.055, speed: 18, alpha: 0.16, seed: 37, nearFade: 1.0 });
  rainGroup.visible = false;

  /* ---------------------------------------------------------------- */
  /*  Ground splashes (instanced rings)                                */
  /* ---------------------------------------------------------------- */
  const SPLASH_N = 1900;
  const splashUni = {
    uTime: { value: 0 }, uRain: { value: 0 }, uGroundY: { value: -0.325 },
    uCam: { value: new THREE.Vector3() }, uTint: { value: new THREE.Color(0.62, 0.7, 0.86) }, uFlash: { value: 0 },
  };
  let splashMesh = null;
  {
    const r = rng(4242);
    const inParterre = (x, z) => (Math.abs(Math.abs(x) - 42) < 11.8 && Math.abs(z - 62) < 15.8);
    const sites = [];
    const ok = (x, z) => {
      const fx = Math.hypot(x, z - 66);
      if (fx < 11.2) return false;
      if (inParterre(x, z)) return false;
      if (z > 40 && z < 49 && Math.abs(x) < 20) return false;
      if (z > 129 && z < 165) return false; // river & bridge
      if (fx < 80) return true;
      if (Math.abs(x) < 11.8 && ((z > 84 && z < 129) || (z > 165 && z < 239))) return true;
      if (x > 36 && x < 88 && z > -38 && z < 24) return true;
      if (Math.abs(x) > 86 && Math.abs(x) < 134 && Math.abs(z) < 8.2) return true;
      if (Math.abs(x) < 140 && z > 163 && z < 171) return true;
      return false;
    };
    let tries = 0;
    while (sites.length < SPLASH_N && tries++ < 30000) {
      let x, z;
      const k = r();
      if (k < 0.42) { const a = r() * Math.PI * 2, rr = Math.sqrt(r()) * 82; x = Math.cos(a) * rr; z = 66 + Math.sin(a) * rr; }
      else if (k < 0.62) { x = (r() * 2 - 1) * 11.5; z = r() < 0.55 ? 84 + r() * 44 : 166 + r() * 72; }
      else if (k < 0.78) { x = 38 + r() * 48; z = -36 + r() * 58; }
      else if (k < 0.9) { x = (r() < 0.5 ? -1 : 1) * (88 + r() * 42); z = (r() * 2 - 1) * 7.6; }
      else { x = (r() * 2 - 1) * 134; z = 163.6 + r() * 6.8; }
      if (!ok(x, z)) continue;
      sites.push(x, z, r(), 0.7 + r() * 0.7);
    }
    const n = sites.length / 4;
    const geo = new THREE.InstancedBufferGeometry();
    geo.setAttribute('position', new THREE.BufferAttribute(new Float32Array([-0.5, 0, -0.5, 0.5, 0, -0.5, 0.5, 0, 0.5, -0.5, 0, 0.5]), 3));
    geo.setAttribute('uv', new THREE.BufferAttribute(new Float32Array([0, 0, 1, 0, 1, 1, 0, 1]), 2));
    geo.setIndex([0, 2, 1, 0, 3, 2]);
    geo.setAttribute('aSite', new THREE.InstancedBufferAttribute(new Float32Array(sites), 4));
    geo.instanceCount = n;
    const mat = new THREE.ShaderMaterial({
      uniforms: splashUni,
      transparent: true, depthWrite: false, blending: THREE.AdditiveBlending, toneMapped: false,
      vertexShader: /* glsl */`
        attribute vec4 aSite;
        uniform float uTime, uRain, uGroundY;
        uniform vec3 uCam;
        varying vec2 vUv;
        varying float vCyc;
        void main() {
          float rate = 1.45 + 0.7 * aSite.w;
          float cyc = fract(uTime * rate + aSite.z * 9.0 + aSite.x * 0.13);
          float size = mix(0.07, 0.34, cyc) * aSite.w;
          vec3 wp = vec3(aSite.x, uGroundY, aSite.y) + vec3(position.x, 0.0, position.z) * size;
          float d = distance(uCam.xz, aSite.xy);
          float vis = (1.0 - smoothstep(22.0, 30.0, d)) * step(0.5, uRain);
          vUv = uv;
          vCyc = cyc;
          gl_Position = projectionMatrix * viewMatrix * vec4(wp + vec3(0.0, 0.002 * (1.0 - cyc), 0.0), 1.0);
          gl_Position *= vis;
        }`,
      fragmentShader: /* glsl */`
        uniform float uRain, uFlash;
        uniform vec3 uTint;
        varying vec2 vUv;
        varying float vCyc;
        void main() {
          float r = length(vUv - 0.5) * 2.0;
          float ringPos = mix(0.10, 0.86, vCyc);
          float ring = smoothstep(0.20, 0.0, abs(r - ringPos)) * (1.0 - vCyc) * (1.0 - vCyc);
          float core = smoothstep(0.42, 0.0, r) * smoothstep(0.35, 0.0, vCyc) * 0.9;
          float a = (ring + core) * uRain * smoothstep(1.0, 0.82, r);
          vec3 c = uTint * (0.55 + 0.45 * (1.0 - vCyc)) * (1.0 + uFlash * 1.2);
          gl_FragColor = vec4(c * a, a);
        }`,
    });
    splashMesh = new THREE.Mesh(geo, mat);
    splashMesh.frustumCulled = false;
    splashMesh.renderOrder = 19;
    scene.add(splashMesh);
    splashMesh.visible = false;
  }

  /* ---------------------------------------------------------------- */
  /*  Snowfall (three billboard layers, slow drift + sway)             */
  /* ---------------------------------------------------------------- */
  const snowGroup = new THREE.Group();
  snowGroup.name = 'Snow';
  scene.add(snowGroup);
  const snowLayers = [];
  function makeSnowLayer({ count, box, size, speed, alpha, seed, sway = 0.6 }) {
    const geo = new THREE.InstancedBufferGeometry();
    geo.setAttribute('position', new THREE.BufferAttribute(new Float32Array([-0.5, -0.5, 0, 0.5, -0.5, 0, 0.5, 0.5, 0, -0.5, 0.5, 0]), 3));
    geo.setIndex([0, 1, 2, 0, 2, 3]);
    const r = rng(seed);
    const seeds = new Float32Array(count * 4);
    for (let i = 0; i < count; i++) {
      seeds[i * 4] = r(); seeds[i * 4 + 1] = r(); seeds[i * 4 + 2] = r();
      seeds[i * 4 + 3] = 0.55 + r() * 0.9;
    }
    geo.setAttribute('aSeed', new THREE.InstancedBufferAttribute(seeds, 4));
    geo.instanceCount = count;
    const uni = {
      uTime: { value: 0 }, uCam: { value: new THREE.Vector3() },
      uBox: { value: new THREE.Vector3(box[0], box[1], box[2]) },
      uSize: { value: size }, uSpeed: { value: speed }, uAlpha: { value: 0 },
      uTint: { value: new THREE.Color(0.90, 0.94, 1.0) }, uSway: { value: sway },
    };
    const mat = new THREE.ShaderMaterial({
      uniforms: uni,
      transparent: true, depthWrite: false, depthTest: true, toneMapped: false,
      vertexShader: /* glsl */`
        attribute vec4 aSeed;
        uniform float uTime, uSize, uSpeed, uAlpha, uSway;
        uniform vec3 uCam, uBox;
        varying vec2 vUv;
        varying float vA;
        void main() {
          float sp = uSpeed * (0.7 + 0.5 * aSeed.w);
          float fall = uTime * sp;
          float ph = aSeed.x * 31.0 + aSeed.z * 17.0;
          vec3 p;
          p.x = mod(aSeed.x * uBox.x + sin(uTime * 0.7 + ph) * 0.6 * uSway + fall * 0.12, uBox.x) - uBox.x * 0.5;
          p.y = mod(aSeed.y * uBox.y - fall, uBox.y) - uBox.y * 0.42;
          p.z = mod(aSeed.z * uBox.z + cos(uTime * 0.55 + ph * 1.3) * 0.6 * uSway + fall * 0.05, uBox.z) - uBox.z * 0.5;
          vec3 base = uCam + p;
          vec4 mv = viewMatrix * vec4(base, 1.0);
          float sz = uSize * (0.55 + 0.75 * aSeed.w) * (0.8 + 0.5 * fract(aSeed.x * 5.3));
          mv.xy += position.xy * sz;
          float edge = 1.0 - smoothstep(0.32 * uBox.x, 0.5 * uBox.x, length(p.xz));
          float vert = smoothstep(0.0, 0.10, p.y + uBox.y * 0.42) * (1.0 - smoothstep(0.55 * uBox.y, 0.72 * uBox.y, p.y));
          float dist = length(mv.xyz);
          vA = edge * vert * uAlpha * smoothstep(0.4, 1.6, dist);
          vUv = position.xy + 0.5;
          gl_Position = projectionMatrix * mv;
        }`,
      fragmentShader: /* glsl */`
        uniform vec3 uTint;
        varying vec2 vUv;
        varying float vA;
        void main() {
          float r = length(vUv - 0.5) * 2.0;
          float a = smoothstep(1.0, 0.25, r);
          a = a * a * 0.9 + smoothstep(0.45, 0.0, r) * 0.25;
          gl_FragColor = vec4(uTint, clamp(a * vA, 0.0, 1.0));
        }`,
    });
    const mesh = new THREE.Mesh(geo, mat);
    mesh.frustumCulled = false;
    mesh.renderOrder = 21;
    snowGroup.add(mesh);
    snowLayers.push({ mesh, uni, baseAlpha: alpha });
    return mesh;
  }
  makeSnowLayer({ count: 2300, box: [26, 18, 26], size: 0.036, speed: 1.18, alpha: 1.0, seed: 71, sway: 0.5 });
  makeSnowLayer({ count: 3800, box: [56, 30, 56], size: 0.062, speed: 1.38, alpha: 0.9, seed: 83, sway: 0.8 });
  makeSnowLayer({ count: 4600, box: [112, 46, 112], size: 0.10, speed: 1.55, alpha: 0.72, seed: 97, sway: 1.1 });
  snowGroup.visible = false;

  /* ---------------------------------------------------------------- */
  /*  Lightning light                                                  */
  /* ---------------------------------------------------------------- */
  const flashLight = new THREE.DirectionalLight(0xbfd4ff, 0);
  flashLight.position.set(-110, 120, 190);
  flashLight.target.position.set(0, 10, 60);
  scene.add(flashLight); scene.add(flashLight.target);

  /* ---- warm night practical lights (lantern pools on wet ground) ---- */
  const practicals = [];
  const PRACTICALS = [
    [13.4, 6.2, 141.5, 150], [-13.4, 6.2, 152.5, 150],
    [11.8, 5.2, 103.5, 125], [-11.8, 5.2, 113.5, 125],
    [59.5, 4.6, -14.5, 135], [67.5, 4.6, 3.5, 135],
    [5.2, 6.8, 234.5, 170], [-5.2, 6.8, 234.5, 170],
    [15.5, 5.2, 76.5, 120], [-15.5, 5.2, 76.5, 120],
  ];
  for (const [x, y, z, inten] of PRACTICALS) {
    const pl = new THREE.PointLight(0xffb060, 0, 30, 1.8);
    pl.position.set(x, y, z);
    pl.userData.baseInt = inten;
    scene.add(pl);
    practicals.push(pl);
  }

  /* ---------------------------------------------------------------- */
  /*  State                                                            */
  /* ---------------------------------------------------------------- */
  const state = { rain: 0, wet: 0, storm: 0, night: 0, flash: 0, time: 0, reflection: 0, snow: 0, cover: 0 };

  function applyState(s) {
    state.rain = s.rain; state.wet = s.wet; state.storm = s.storm; state.night = s.night; state.flash = s.flash;
    state.time = s.time;
    state.snow = s.snow ?? 0; state.cover = s.cover ?? 0;
    applyWet(s.wet, state.cover);
    // storm-darkened sky / fog / light (applied on top of applyEnvironment)
    const st = s.storm, nt = s.night, rain = s.rain;
    const sky = skyUniforms;
    const baseCloud = sky.cloudAmt.value;
    sky.uStorm.value = st;
    sky.cloudAmt.value = Math.min(2.4, baseCloud * (1 + st * 0.85));
    _cA.setRGB(0.42, 0.46, 0.52).lerp(_cB.setRGB(0.085, 0.10, 0.15), nt);
    sky.cloudCol.value.lerp(_cA, st * 0.92);
    _cA.setRGB(0.19, 0.21, 0.25).lerp(_cB.setRGB(0.02, 0.028, 0.05), nt);
    sky.cloudShade.value.lerp(_cA, st * 0.95);
    _cA.copy(sky.cTop.value).multiplyScalar(1 - 0.45 * st);
    sky.cTop.value.copy(_cA);
    _cA.copy(sky.cHorizon.value).multiplyScalar(1 - 0.30 * st);
    sky.cHorizon.value.copy(_cA);
    sun.intensity *= (1 - 0.72 * st);
    hemi.intensity *= (1 - 0.28 * st);
    starMat.opacity *= Math.max(0, 1 - st * 1.35);
    // stars also fade with rain mist
    starMat.opacity *= (1 - 0.5 * rain);
    // fog: heavier in rain / storm
    const fog = scene.fog;
    const mistCol = _cA.setRGB(0.50, 0.56, 0.63).lerp(_cB.setRGB(0.045, 0.065, 0.10), nt);
    const mist = Math.min(1, Math.max(rain * 0.72 + st * 0.22, 0));
    fog.color.lerp(mistCol, mist * 0.75);
    fog.near = fog.near * (1 - 0.62 * mist) + 16 * mist;
    fog.far = fog.far * (1 - 0.40 * mist);
    // lightning
    sky.uFlash.value = s.flash;
    flashLight.intensity = s.flash * 9.0;
    if (glassMats) {
      // boost stained glass brightness briefly during lightning
      const b = s.flash * 0.9;
      if (b > 0.001) for (const k of ['glassA', 'glassB', 'glassC', 'roseMain', 'roseSmall']) {
        const c = glassMats[k] && glassMats[k].color;
        if (c) { c.r += b * 0.75; c.g += b * 0.82; c.b += b * 1.0; }
      }
    }
    // rain layers
    const rainV = s.rainVis !== undefined ? s.rainVis : rain;
    for (const l of rainLayers) l.uni.uCam.value.copy(camera.position);
    splashUni.uCam.value.copy(camera.position);
    const windX = 0.16 + 0.10 * st + 0.05 * Math.sin(state.time * 0.61);
    const windZ = 0.05 + 0.05 * st + 0.04 * Math.sin(state.time * 0.47 + 1.3);
    rainGroup.visible = rainV > 0.004;
    const baseAlphas = [0.78, 0.42, 0.2];
    for (const l of rainLayers) l.uni.uTime.value = state.time;
    rainLayers.forEach((l, i) => {
      l.uni.uAlpha.value = baseAlphas[i] * Math.min(1.35, rainV * 1.2);
      l.uni.uWind.value.set(windX * (0.8 + 0.15 * i), windZ * (0.8 + 0.15 * i));
      l.uni.uFlash.value = s.flash;
    });
    if (splashMesh) {
      splashMesh.visible = rainV > 0.02;
      splashUni.uTime.value = state.time;
      splashUni.uRain.value = Math.min(1, rainV * 1.2);
      splashUni.uFlash.value = s.flash;
    }
    // snowfall
    const snowV = s.snowVis !== undefined ? s.snowVis : (s.snow ?? 0);
    snowGroup.visible = snowV > 0.004;
    if (snowGroup.visible) {
      for (const l of snowLayers) {
        l.uni.uTime.value = state.time;
        l.uni.uCam.value.copy(camera.position);
        l.uni.uAlpha.value = l.baseAlpha * Math.min(1.0, snowV * 1.15);
      }
    }
    // puddles presence (hidden under snow cover)
    const pres = Math.min(1, Math.max(0, (s.wet - 0.18) / 0.55)) * (1 - Math.min(1, (s.cover ?? 0) * 1.4));
    puddleGroup.visible = pres > 0.01;
    for (const m of puddleMats) {
      m.uniforms.uPresence.value = pres;
      m.uniforms.uTime.value = state.time;
      m.uniforms.uRain.value = rainV;
      m.uniforms.uNight.value = nt;
      m.uniforms.uStorm.value = st;
      m.uniforms.uFlash.value = s.flash;
      m.uniforms.uCityGlow.value = 0.9 * nt;
    }
    // water
    riverUni.uTime.value = state.time;
    riverUni.uRain.value = rain;
    riverUni.uNight.value = nt;
    riverUni.uStorm.value = st;
    riverUni.uCityGlow.value = 0.0;
    riverUni.uSunSpec.value = s.sunSpec ?? 1.0;
    riverUni.uExposure.value = s.waterExposure ?? 1.0;
    if (fntMat) {
      fntMat.uniforms.uTime.value = state.time;
      fntMat.uniforms.uRain.value = rain;
      fntMat.uniforms.uNight.value = nt;
      fntMat.uniforms.uStorm.value = st;
      fntMat.uniforms.uFlash.value = s.flash;
      fntMat.uniforms.uCityGlow.value = 0.8 * nt;
    }
    // practical lantern lights (also flicker gently)
    practicals.forEach((pl, i) => {
      const flk = 0.92 + 0.08 * Math.sin(state.time * 11.0 + i * 1.7) * Math.sin(state.time * 3.1 + i);
      const inten = pl.userData.baseInt * Math.pow(nt, 1.3) * flk;
      pl.intensity = inten;
      if (i < NPL) {
        lightPos[i].copy(pl.position);
        lightCol[i].setRGB(1.0 * inten * 0.014, 0.62 * inten * 0.014, 0.30 * inten * 0.014);
      }
    });
    // birds hide in rain or snow
    if (town.birdsMesh) town.birdsMesh.visible = rainV < 0.22 && snowV < 0.3;
    // grade tweaks
    if (s.grain != null && gradePass) gradePass.uniforms.uGrain.value = s.grain;
  }
  const _cA = new THREE.Color(), _cB = new THREE.Color();

  /* ---------------------------------------------------------------- */
  /*  Reflection capture (mode 1 = river plane, mode 2 = fountain)     */
  /* ---------------------------------------------------------------- */
  const hideInRefl = [rainGroup, puddleGroup, splashMesh, riverMesh, fntMesh, snowGroup].filter(Boolean);
  function setHasRefl(mode) {
    riverUni.uHasRefl.value = mode === 1 ? 1 : 0;
    if (fntMat) fntMat.uniforms.uHasRefl.value = mode === 2 ? 1 : 0;
  }
  function captureReflection() {
    const mode = state.reflection;
    if (!mode || !riverMesh) return;
    const planeY = mode === 2 && town.fnt ? town.fnt.y : town.river.y;
    if (camera.position.y <= planeY + 0.08) { setHasRefl(0); return; }
    const cp = camera.position;
    reflCam.position.set(cp.x, 2 * planeY - cp.y, cp.z);
    camera.getWorldDirection(_dir);
    _look.set(cp.x + _dir.x, 2 * planeY - (cp.y + _dir.y), cp.z + _dir.z);
    _up.set(0, 1, 0).applyQuaternion(camera.quaternion);
    reflCam.up.set(_up.x, -_up.y, _up.z);
    reflCam.lookAt(_look);
    reflCam.fov = camera.fov; reflCam.aspect = camera.aspect;
    reflCam.near = Math.max(0.15, camera.near); reflCam.far = camera.far;
    reflCam.updateProjectionMatrix();
    reflCam.updateMatrixWorld(true);
    _texMat.set(0.5, 0, 0, 0.5, 0, 0.5, 0, 0.5, 0, 0, 0.5, 0.5, 0, 0, 0, 1);
    _texMat.multiply(reflCam.projectionMatrix);
    _texMat.multiply(reflCam.matrixWorldInverse);
    riverUni.uTexMat.value.copy(_texMat);
    if (fntMat) fntMat.uniforms.uTexMat.value.copy(_texMat);
    const hidden = [];
    for (const m of hideInRefl) if (m.visible) { hidden.push(m); m.visible = false; }
    const prevRT = renderer.getRenderTarget();
    const prevShadow = renderer.shadowMap.needsUpdate;
    renderer.shadowMap.needsUpdate = false;
    renderer.setRenderTarget(reflRT);
    renderer.clear();
    renderer.render(scene, reflCam);
    renderer.setRenderTarget(prevRT);
    renderer.shadowMap.needsUpdate = prevShadow;
    for (const m of hidden) m.visible = true;
    setHasRefl(mode);
  }

  function setReflection(on) {
    state.reflection = on === 'fountain' ? 2 : (on ? 1 : 0);
    if (!state.reflection) setHasRefl(0);
  }

  function update(time, cam) {
    state.time = time;
    for (const l of rainLayers) { l.uni.uTime.value = time; l.uni.uCam.value.copy(camera.position); }
    for (const l of snowLayers) { l.uni.uTime.value = time; l.uni.uCam.value.copy(camera.position); }
    splashUni.uTime.value = time;
    splashUni.uCam.value.copy(camera.position);
    riverUni.uTime.value = time;
    if (fntMat) fntMat.uniforms.uTime.value = time;
    for (const m of puddleMats) m.uniforms.uTime.value = time;
  }

  return {
    addWet, applyWet, applyState, setReflection, captureReflection, update,
    riverMat, riverUni, fntMat, puddleGroup, rainGroup, snowGroup, flashLight,
    state, wetList,
    setReflectionSize(w, h) { reflRT.setSize(w, h); },
    setTimeUniforms(t) {
      for (const l of rainLayers) l.uni.uTime.value = t;
      splashUni.uTime.value = t;
    },
    setCamUniforms(pos) {
      for (const l of rainLayers) l.uni.uCam.value.copy(pos);
      splashUni.uCam.value.copy(pos);
    },
  };
}
