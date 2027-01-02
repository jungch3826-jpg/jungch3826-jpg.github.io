// 코스, 지형, 나무, 시설물
window.SM = window.SM || {};
(function () {
  'use strict';
  const clamp = (v, a, b) => v < a ? a : v > b ? b : v;
  const smooth = (a, b, v) => { v = clamp((v - a) / (b - a), 0, 1); return v * v * (3 - 2 * v); };
  const mix = (a, b, t) => a + (b - a) * t;
  function rng(seed) { let a = seed >>> 0; return () => { a = a + 0x6D2B79F5 | 0; let t = Math.imul(a ^ a >>> 15, 1 | a); t = t + Math.imul(t ^ t >>> 7, 61 | t) ^ t; return ((t ^ t >>> 14) >>> 0) / 4294967296; }; }
  const hash = (x, y) => { let h = Math.imul(x, 374761393) + Math.imul(y, 668265263) | 0; h = Math.imul(h ^ h >>> 13, 1274126177); return ((h ^ h >>> 16) >>> 0) / 4294967296; };
  function vnoise(x, y) {
    const xi = Math.floor(x), yi = Math.floor(y), fx = x - xi, fy = y - yi;
    const u = fx * fx * (3 - 2 * fx), v = fy * fy * (3 - 2 * fy);
    return mix(mix(hash(xi, yi), hash(xi + 1, yi), u), mix(hash(xi, yi + 1), hash(xi + 1, yi + 1), u), v);
  }
  const fbm = (x, y) => vnoise(x, y) * .5 + vnoise(x * 2.1 + 9, y * 2.1) * .27 + vnoise(x * 4.3, y * 4.3 + 5) * .15 + vnoise(x * 8.9, y * 8.9) * .08;
  SM.util = { clamp, smooth, mix, rng, fbm, hash, vnoise };

  // x, z, 높이
  const PTS = [
    [-300, 300, 0], [-100, 310, 0], [120, 310, 1], [330, 290, 3], [450, 200, 7], [430, 80, 12], [300, 40, 16], [210, -40, 18],
    [270, -150, 22], [400, -210, 27], [430, -330, 30], [310, -410, 28], [140, -370, 23], [60, -250, 18], [20, -110, 14], [-80, -40, 12],
    [-180, -110, 13], [-210, -250, 15], [-330, -330, 13], [-480, -270, 10], [-520, -120, 7], [-440, 10, 4], [-480, 140, 2], [-430, 260, .5]
  ];
  const HALF = 6;            // 포장 반폭
  const WORLD = 1700;        // 지형 한 변

  class Track {
    constructor(city) {
      if (city) { this.initCity(city); return; }
      const curve = new THREE.CatmullRomCurve3(PTS.map(p => new THREE.Vector3(p[0], p[2], p[1])), true, 'centripetal');
      curve.arcLengthDivisions = 4000;
      this.length = curve.getLength();
      const N = this.N = Math.round(this.length / 4);
      this.ds = this.length / N;
      // 출발선을 직선 중간에 둔다
      const shift = 300 / this.length;
      const pts = []; for (let i = 0; i < N; i++) pts.push(curve.getPointAt((i / N + shift) % 1));
      const F = () => new Float32Array(N);
      Object.assign(this, { x: F(), y: F(), z: F(), tx: F(), tz: F(), k: F(), bank: F(), grade: F(), line: F(), vmax: F(), wallL: F(), wallR: F(), flat: F(), kerbL: F(), kerbR: F(), gravL: F(), gravR: F() });
      for (let i = 0; i < N; i++) { this.x[i] = pts[i].x; this.z[i] = pts[i].z; }
      const raw = Float32Array.from(pts, p => p.y);
      this.blur(raw, 10, 3); this.y.set(raw);
      const w = i => (i % N + N) % N; this.w = w;
      for (let i = 0; i < N; i++) {
        const dx = this.x[w(i + 1)] - this.x[w(i - 1)], dz = this.z[w(i + 1)] - this.z[w(i - 1)], l = Math.hypot(dx, dz);
        this.tx[i] = dx / l; this.tz[i] = dz / l; this.grade[i] = (this.y[w(i + 1)] - this.y[w(i - 1)]) / l;
      }
      for (let i = 0; i < N; i++) { const a = w(i - 1), b = w(i + 1); this.k[i] = Math.asin(clamp(this.tx[a] * this.tz[b] - this.tz[a] * this.tx[b], -1, 1)) / (2 * this.ds); }
      this.blur(this.k, 2, 2);
      const ak = Float32Array.from(this.k, Math.abs); this.blur(ak, 6, 2);
      for (let i = 0; i < N; i++) this.bank[i] = clamp(-this.k[i] * 3, -.075, .075);
      this.blur(this.bank, 5, 2);
      for (let i = 0; i < N; i++) {
        const c = smooth(.006, .014, ak[i]), right = this.k[i] > 0;
        const wob = (vnoise(i * .03, 3) - .5) * 3;
        this.wallL[i] = 11.5 + wob + (right ? 6.5 * c : 0); this.wallR[i] = 11.5 - wob + (right ? 0 : 6.5 * c);
        this.gravL[i] = right ? c : 0; this.gravR[i] = right ? 0 : c;
        this.kerbL[i] = this.kerbR[i] = ak[i] > .0055 ? 1 : 0;
      }
      const sAt = i => i * this.ds, L = this.length;
      for (let i = 0; i < N; i++) { const s = sAt(i), d = Math.min(s, L - s); const f = 1 - smooth(150, 190, d); this.flat[i] = f; this.wallL[i] = mix(this.wallL[i], 11, f); this.wallR[i] = mix(this.wallR[i], 11, f); }
      for (const a of [this.wallL, this.wallR, this.gravL, this.gravR]) this.blur(a, 4, 2);
      this.makeLine();
      this.q = { i: 0, f: 0, lat: 0, d: 0, y: 0 };
    }
    initCity(D) { // 실제 도로에서 만든 코스 (assets/wonju.json)
      const M = D.p.length / 2; let b = 0, bd = 1e9; for (let i = 0; i < M; i++) { const d = Math.hypot(D.p[i * 2] - 245, D.p[i * 2 + 1] - 640); if (d < bd) { bd = d; b = i; } }
      const N = this.N = M, w = this.w = i => (i % N + N) % N, F = () => new Float32Array(N); this.city = D; this.paved = true; this.shift = b;
      Object.assign(this, { x: F(), y: F(), z: F(), tx: F(), tz: F(), k: F(), bank: F(), grade: F(), line: F(), vmax: F(), wallL: F(), wallR: F(), flat: F(), kerbL: F(), kerbR: F(), gravL: F(), gravR: F(), tireL: F(), tireR: F(), junL: F(), junR: F(), cor: F() });
      for (let i = 0; i < N; i++) { const j = (i + b) % M; this.x[i] = D.p[j * 2]; this.z[i] = D.p[j * 2 + 1]; this.y[i] = D.y[j]; }
      this.blur(this.y, 4, 2); let L = 0; for (let i = 0; i < N; i++) L += Math.hypot(this.x[w(i + 1)] - this.x[i], this.z[w(i + 1)] - this.z[i]); this.length = L; this.ds = L / N;
      for (let i = 0; i < N; i++) { const a = w(i - 1), c = w(i + 1), dx = this.x[c] - this.x[a], dz = this.z[c] - this.z[a], l = Math.hypot(dx, dz); this.tx[i] = dx / l; this.tz[i] = dz / l; this.grade[i] = (this.y[c] - this.y[a]) / l; }
      for (let i = 0; i < N; i++) { const a = w(i - 1), c = w(i + 1); this.k[i] = Math.asin(clamp(this.tx[a] * this.tz[c] - this.tz[a] * this.tx[c], -1, 1)) / (2 * this.ds); } this.blur(this.k, 2, 2);
      const ak = Float32Array.from(this.k, Math.abs); this.blur(ak, 4, 2);
      for (let i = 0; i < N; i++) { const c = smooth(.008, .018, ak[i]), right = this.k[i] > 0; this.cor[i] = ak[i] > .009 ? 1 : 0; this.wallL[i] = 8.2 + (right ? 2.2 * c : .6 * c); this.wallR[i] = 8.2 + (right ? .6 * c : 2.2 * c); this.tireL[i] = right ? c : 0; this.tireR[i] = right ? 0 : c; this.kerbL[i] = this.kerbR[i] = ak[i] > .009 ? 1 : 0; }
      this.blur(this.wallL, 4, 2); this.blur(this.wallR, 4, 2); this.q = { i: 0, f: 0, lat: 0, d: 0, y: 0 };
      // 옆길과 만나는 곳과 큰 모퉁이에서는 보도와 중앙분리대를 끊는다
      for (let i = 0; i < N; i++) if (this.cor[i]) for (let j = -7; j <= 7; j++) this.junL[w(i + j)] = this.junR[w(i + j)] = 1;
      const q = {}; for (const r of D.r) for (let a = 0; a + 3 < r.p.length; a += 2) { const dx = r.p[a + 2] - r.p[a], dz = r.p[a + 3] - r.p[a + 1], l = Math.hypot(dx, dz), n = Math.ceil(l / 3); for (let e = 0; e <= n; e++) { const x = r.p[a] + dx * e / n, z = r.p[a + 1] + dz * e / n; this.locate(x, z, -1, q); if (q.d > 27 || Math.abs(Math.abs(q.lat) - q.d) > 1.5 || l < .5 || Math.abs(dx * q.tx + dz * q.tz) / l > .85) continue; const s = q.lat < 0 ? this.junL : this.junR; if (Math.abs(q.lat) > 8) for (let j = -2; j <= 2; j++) s[w(q.i + j)] = 1; } }
      this.makeLine(); for (let i = 0; i < N; i++) this.vmax[i] = Math.min(this.vmax[i], 76);
    }
    height(x, z) { const h = this.city.h, u = clamp((x - h.x0) / h.st, 0, h.n - 1.001), v = clamp((z - h.z0) / h.st, 0, h.n - 1.001), a = u | 0, b = v | 0, f = u - a, g = v - b, n = h.n, V = h.v; return mix(mix(V[b * n + a], V[b * n + a + 1], f), mix(V[(b + 1) * n + a], V[(b + 1) * n + a + 1], f), g); }
    blur(a, r, times) {
      const n = a.length; for (let t = 0; t < times; t++) { const c = Float32Array.from(a); for (let i = 0; i < n; i++) { let s = 0; for (let j = -r; j <= r; j++) s += c[(i + j + n) % n]; a[i] = s / (2 * r + 1); } }
    }
    makeLine() { // 이상적인 주행 라인과 한계 속도
      const { N, w, x, z, tx, tz, line } = this, lim = 4.5;
      for (let it = 0; it < 5000; it++) {
        const st = it < 3000 ? 4 : 1;
        for (let i = 0; i < N; i++) {
          const a = w(i - st), b = w(i + st);
          const mx = (x[a] - tz[a] * line[a] + x[b] - tz[b] * line[b]) / 2 - x[i], mz = (z[a] + tx[a] * line[a] + z[b] + tx[b] * line[b]) / 2 - z[i];
          line[i] = clamp(mix(line[i], -tz[i] * mx + tx[i] * mz, .6), -lim, lim);
        }
      }
      this.blur(line, 3, 2);
      const lk = this.lk = new Float32Array(N), px = i => x[i] - tz[i] * line[i], pz = i => z[i] + tx[i] * line[i];
      for (let i = 0; i < N; i++) {
        const a = w(i - 2), b = w(i + 2), ax = px(i) - px(a), az = pz(i) - pz(a), bx = px(b) - px(i), bz = pz(b) - pz(i);
        lk[i] = (ax * bz - az * bx) / (Math.hypot(ax, az) * Math.hypot(bx, bz)) / (2 * this.ds);
      }
      this.blur(lk, 3, 2);
      const v = this.vmax; for (let i = 0; i < N; i++) { const k = Math.abs(lk[i]) + 1e-5; v[i] = Math.min(82, Math.sqrt(13.2 / Math.max(k - .0016, 1e-5))); }
      for (let p = 0; p < 2; p++) for (let i = N - 1; i >= 0; i--) v[i] = Math.min(v[i], Math.sqrt(v[w(i + 1)] ** 2 + 2 * 11.5 * this.ds));
    }
    // 가장 가까운 코스 위치. hint가 있으면 그 근처만 본다
    locate(x, z, hint, out = this.q) {
      const N = this.N; let bi = 0, bd = 1e12;
      const t = i => { i = (i + N) % N; const dx = x - this.x[i], dz = z - this.z[i], d = dx * dx + dz * dz; if (d < bd) { bd = d; bi = i; } };
      if (hint >= 0) { for (let j = -12; j <= 12; j++) t(hint + j); }
      else { for (let i = 0; i < N; i += 5) t(i); const c = bi; for (let j = -5; j <= 5; j++) t(c + j); }
      let f = ((x - this.x[bi]) * this.tx[bi] + (z - this.z[bi]) * this.tz[bi]) / this.ds;
      if (f < 0) { bi = (bi + N - 1) % N; f += 1; }
      f = clamp(f, 0, 1); const j = (bi + 1) % N;
      const cx = mix(this.x[bi], this.x[j], f), cz = mix(this.z[bi], this.z[j], f);
      let tx = mix(this.tx[bi], this.tx[j], f), tz = mix(this.tz[bi], this.tz[j], f); const l = Math.hypot(tx, tz); tx /= l; tz /= l;
      out.i = bi; out.f = f; out.lat = -(x - cx) * tz + (z - cz) * tx; out.d = Math.hypot(x - cx, z - cz); out.tx = tx; out.tz = tz; out.s = (bi + f) * this.ds;
      return out;
    }
    lerp(a, q) { return mix(a[q.i], a[(q.i + 1) % this.N], q.f); }
    roadY(q, lat) {
      const al = Math.abs(lat), c = Math.min(al, 10) * Math.sign(lat);
      let y = this.lerp(this.y, q) + c * this.lerp(this.bank, q);
      if (al > HALF) { const kb = (lat < 0 ? this.kerbL : this.kerbR)[q.i]; if (al < 7.15) y += kb * .05 * smooth(0, .7, al - HALF); else y -= .05 * smooth(7.15, 8.5, al); }
      return y;
    }
    natural(x, z, d) {
      let sw = 0, sy = 0; for (let i = 0; i < this.N; i += 6) { const dx = x - this.x[i], dz = z - this.z[i], q = 1 / (dx * dx + dz * dz + 60), ww = q * q; sw += ww; sy += this.y[i] * ww; }
      const r = Math.hypot(x, z), h = fbm(x * .0062 + 40, z * .0062 + 17);
      return sy / sw + (h - .36) * 62 * smooth(10, 210, d) + smooth(430, 850, r) * (70 + 90 * fbm(x * .004, z * .004));
    }
    ground(x, z, q) {
      q = q || this.locate(x, z, -1); if (this.city) { const e = q.lat < 0 ? smooth(30, 95, q.d) : smooth(18, 85, q.d), y = this.lerp(this.y, q) - .05 * smooth(7.15, 8.5, q.d); return e > 0 ? mix(y, this.height(x, z), e) : y; } const al = Math.abs(q.lat);
      const wall = this.lerp(q.lat < 0 ? this.wallL : this.wallR, q), fl = this.lerp(this.flat, q) * 34;
      const y = this.roadY(q, al < 200 ? q.lat : 10 * Math.sign(q.lat));
      const e = smooth(wall + 1.5 + fl, wall + 30 + fl * 1.6, q.d);
      return e > 0 ? mix(y, this.natural(x, z, q.d), e) + (e < 1 ? 0 : 0) : y;
    }
    // (s, lat) -> 월드
    at(s, lat, out) {
      const L = this.length; s = (s % L + L) % L; const g = s / this.ds, i = Math.floor(g) % this.N, f = g - Math.floor(g), j = (i + 1) % this.N;
      let tx = mix(this.tx[i], this.tx[j], f), tz = mix(this.tz[i], this.tz[j], f); const l = Math.hypot(tx, tz); tx /= l; tz /= l;
      out.i = i; out.f = f; out.tx = tx; out.tz = tz; out.lat = lat; out.s = s;
      out.x = mix(this.x[i], this.x[j], f) - tz * lat; out.z = mix(this.z[i], this.z[j], f) + tx * lat; out.y = this.roadY(out, lat); return out;
    }
  }
  SM.Track = Track; SM.HALF = HALF;

  // ───────── 화면에 놓는 것들 ─────────
  function noiseTex() {
    const n = 256, d = new Uint8Array(n * n * 4);
    const P = (x, y, p) => { const xi = Math.floor(x), yi = Math.floor(y), fx = x - xi, fy = y - yi, u = fx * fx * (3 - 2 * fx), v = fy * fy * (3 - 2 * fy), h = (a, b) => hash((a % p + p) % p + p * 7, (b % p + p) % p + p * 13); return mix(mix(h(xi, yi), h(xi + 1, yi), u), mix(h(xi, yi + 1), h(xi + 1, yi + 1), u), v); };
    for (let y = 0; y < n; y++) for (let x = 0; x < n; x++) for (let c = 0; c < 4; c++) {
      let a = 0, s = 0, am = 1; for (let o = 0; o < 5; o++) { const p = 4 << o; a += P(x / n * p + c * 31 * 0, y / n * p, p + c * 0) * am; s += am; am *= .55; if (c) { a = a; } }
      d[(y * n + x) * 4 + c] = clamp((a / s - .5) * 1.9 + .5, 0, 1) * 255;
    }
    const t = new THREE.DataTexture(d, n, n); t.wrapS = t.wrapT = THREE.RepeatWrapping; t.magFilter = THREE.LinearFilter; t.minFilter = THREE.LinearMipmapLinearFilter; t.generateMipmaps = true; t.needsUpdate = true; return t;
  }
  const TX = `
    vec4 tx(sampler2D t, vec2 p){ float k=smoothstep(.38,.62,texture2D(uNoise,p*.017).r); vec4 a=texture2D(t,p), b=texture2D(t,mat2(.8,.6,-.6,.8)*p*.71+.37); return mix(a,b,k); }
    vec3 wnrm(vec3 n, vec3 m, float s){ m=m*2.-1.; m.xy*=s; return normalize(n*m.z+vec3(m.x,0.,m.y)); }`;

  function patch(mat, uniforms, vert, frag, key) {
    mat.onBeforeCompile = sh => {
      Object.assign(sh.uniforms, uniforms);
      sh.vertexShader = sh.vertexShader.replace('#include <common>', '#include <common>\n' + vert.pars).replace('#include <begin_vertex>', '#include <begin_vertex>\n' + vert.main);
      let f = sh.fragmentShader.replace('#include <common>', '#include <common>\n' + frag.pars);
      for (const k in frag) if (k !== 'pars') f = f.replace(`#include <${k}>`, frag[k]);
      sh.fragmentShader = f;
    };
    mat.customProgramCacheKey = () => key;
    return mat;
  }
  SM.patchMaterial = patch;

  function grid(rows, cols, fn, attrs) { // fn(r,c,set) 로 꼭짓점을 채우는 띠 모양 메시
    const g = new THREE.BufferGeometry(), n = rows * cols, pos = new Float32Array(n * 3), ex = {};
    for (const a in attrs) ex[a] = new Float32Array(n * attrs[a]);
    for (let r = 0; r < rows; r++) for (let c = 0; c < cols; c++) { const k = r * cols + c; fn(r, c, (x, y, z) => { pos[k * 3] = x; pos[k * 3 + 1] = y; pos[k * 3 + 2] = z; }, (a, ...v) => ex[a].set(v, k * attrs[a])); }
    const idx = new Uint32Array((rows - 1) * (cols - 1) * 6); let o = 0;
    for (let r = 0; r < rows - 1; r++) for (let c = 0; c < cols - 1; c++) { const a = r * cols + c, b = a + cols; idx[o++] = a; idx[o++] = b; idx[o++] = a + 1; idx[o++] = a + 1; idx[o++] = b; idx[o++] = b + 1; }
    g.setAttribute('position', new THREE.BufferAttribute(pos, 3)); for (const a in attrs) g.setAttribute(a, new THREE.BufferAttribute(ex[a], attrs[a]));
    g.setIndex(new THREE.BufferAttribute(idx, 1)); return g;
  }

  SM.buildWorld = function (T, tex, scene, Q) {
    const { N, w } = T, noise = { value: noiseTex() }, q = {}, group = new THREE.Group(), C = T.city ? SM.cityMask(T, Q) : null, WORLD = C ? 3400 : 1700; scene.add(group);
    const off = (i, lat) => [T.x[i] - T.tz[i] * lat, T.z[i] + T.tx[i] * lat];
    const add = (g, m, cast, recv = true) => { const o = new THREE.Mesh(g, m); o.castShadow = !!cast; o.receiveShadow = recv; group.add(o); return o; };

    // ── 땅 재질: 잔디, 숲 바닥, 바위, 자갈을 섞는다
    const U = { uNoise: noise, uG: { value: tex.grass }, uGN: { value: tex.grassN }, uF: { value: tex.forest }, uFN: { value: tex.forestN }, uR: { value: tex.rock }, uRN: { value: tex.rockN }, uV: { value: tex.gravel }, uVN: { value: tex.gravelN } }; if (C) Object.assign(U, { uK: { value: C.mask }, uM: { value: C.rect }, uA: { value: tex.asphalt } });
    const ground = patch(new THREE.MeshStandardMaterial({ roughness: 1, envMapIntensity: .8 }), U,
      { pars: 'attribute vec3 aS; varying vec3 vS, vW, vGN;', main: 'vS=aS; vW=(modelMatrix*vec4(transformed,1.)).xyz; vGN=normal;' },
      {
        pars: 'varying vec3 vS, vW, vGN; uniform sampler2D uNoise,uG,uGN,uF,uFN,uR,uRN,uV,uVN; vec3 gN; float gR;' + TX + (C ? SM.cityGround.pars : ''),
        map_fragment: `
          vec2 p=vW.xz; float n1=texture2D(uNoise,p*.011).r, n2=texture2D(uNoise,p*.0023+.4).r, n3=texture2D(uNoise,p*.09).r;
          vec3 N0=normalize(vGN);
          float wr=smoothstep(.3,.62,(1.-N0.y)*2.2+vS.y+(n1-.5)*.35), wf=clamp(smoothstep(.3,.7,vS.x+(n1-.5)*.7),0.,1.), wg=smoothstep(.35,.6,vS.z+(n3-.5)*.5);
          vec3 cg=tx(uG,p*.42).rgb; cg*=mix(vec3(.5,.86,.3),vec3(1.02,1.06,.5),n2*.55+n1*.5); cg*=.55+.75*n3; cg*=.86+.2*step(.5,fract((p.x*.8+p.y*.6)*.08));
          vec3 cf=tx(uF,p*.36).rgb*mix(vec3(.5,.55,.38),vec3(.85,.78,.55),n1);
          vec2 rp=abs(N0.x)>abs(N0.z)?vW.zy:vW.xy; rp=mix(p,rp,step(N0.y,.72));
          vec3 cr=texture2D(uR,rp*.16).rgb*.85; vec3 cv=tx(uV,p*.5).rgb*vec3(1.05,1.,.92);
          vec3 c=mix(cg,cf,wf); c=mix(c,cr,wr); c=mix(c,cv,wg); diffuseColor.rgb=c;
          vec3 m=mix(tx(uGN,p*.42).rgb,tx(uFN,p*.36).rgb,wf); m=mix(m,texture2D(uRN,rp*.16).rgb,wr); m=mix(m,tx(uVN,p*.5).rgb,wg);
          gN=wnrm(N0,m,1.3); gR=mix(.94,.82,wr);` + (C ? SM.cityGround.main : ''),
        roughnessmap_fragment: 'float roughnessFactor=gR;',
        normal_fragment_maps: 'normal=normalize((viewMatrix*vec4(gN,0.)).xyz);'
      }, C ? 'groundC' : 'ground');

    // ── 길섶에서 비탈까지 코스를 따라가는 띠
    for (const sd of [-1, 1]) {
      const wall = sd < 0 ? T.wallL : T.wallR, gv = sd < 0 ? T.gravL : T.gravR, cols = 11;
      const g = grid(N + 1, cols, (r, c, P, A) => {
        const i = r % N, wl = wall[i], st = C ? [5.9, 6.6, 7.25, 8, 8.6, 9.5, 12, 16, 23, 31, 42] : [5.9, 6.6, 7.25, 8.6, 10, wl, wl + 3, wl + 8, wl + 15, wl + 24, wl + 34];
        let l = st[c]; const k = T.k[i] * sd; if (k > 0) l = Math.min(l, Math.max(.86 / k, wl) + c * .01); if (C) { const [x, z] = off(i, l * sd); T.locate(x, z, c < 8 ? i : -1, q); P(x, T.ground(x, z, q) - (c ? 0 : .03) - (c < 3 ? T.kerbL[i] * .07 : 0), z); A('aS', 0, 0, 0); return; }
        const [x, z] = off(i, l * sd); T.locate(x, z, i, q); let y = l > wl ? T.ground(x, z, T.locate(x, z, -1, q)) : T.roadY(Object.assign(q, { i, f: 0 }), l * sd);
        if (c === 0) y -= .03; if (c < 3) y -= (sd < 0 ? T.kerbL : T.kerbR)[i] * .07;
        P(x, y, z); A('aS', smooth(wl + 2, wl + 9, l), 0, gv[i] * smooth(7.2, 8.4, l) * (1 - smooth(wl, wl + 2, l)) + (c < 2 ? .45 : 0));
      }, { aS: 3 });
      if (sd > 0) { /* 방향이 이미 위쪽 */ } else { const ix = g.index.array; for (let o = 0; o < ix.length; o += 3) { const t = ix[o]; ix[o] = ix[o + 1]; ix[o + 1] = t; } }
      fixUp(g); add(g, ground, false);
    }
    // ── 넓은 지형
    {
      const n = Q.low ? 220 : 340;
      const g = grid(n + 1, n + 1, (r, c, P, A) => {
        const x = (c / n - .5) * WORLD, z = (r / n - .5) * WORLD; T.locate(x, z, -1, q); const y = T.ground(x, z, q), d = q.d;
        P(x, y - 2.6 * (1 - (C ? smooth(28, 38, d) : smooth(17, 24, d))), z); A('aS', C ? 0 : smooth(16, 26, d), smooth(620, 800, Math.hypot(x, z)) * .05, 0);
      }, { aS: 3 });
      fixUp(g); add(g, ground, false);
    }
    function fixUp(g) { g.computeVertexNormals(); const nn = g.attributes.normal; let s = 0; for (let i = 0; i < nn.count; i += 7) s += nn.getY(i); if (s < 0) { const ix = g.index.array; for (let o = 0; o < ix.length; o += 3) { const t = ix[o]; ix[o] = ix[o + 1]; ix[o + 1] = t; } g.computeVertexNormals(); } }

    // ── 아스팔트
    const road = patch(new THREE.MeshStandardMaterial({ roughness: 1 }), { uNoise: noise, uA: { value: tex.asphalt }, uAN: { value: tex.asphaltN }, uAR: { value: tex.asphaltR }, uL: { value: T.length }, uC: { value: C ? 1 : 0 } },
      { pars: 'attribute vec3 aR; varying vec3 vR, vW, vGN;', main: 'vR=aR; vW=(modelMatrix*vec4(transformed,1.)).xyz; vGN=normal;' },
      {
        pars: 'varying vec3 vR, vW, vGN; uniform sampler2D uNoise,uA,uAN,uAR; uniform float uL, uC; vec3 gN; float gR; float band(float v,float a,float b){ float e=fwidth(v)*.8+.004; return smoothstep(a-e,a+e,v)*(1.-smoothstep(b-e,b+e,v)); }' + TX,
        map_fragment: `
          vec2 p=vW.xz; float lat=vR.x, s=vR.y, dl=lat-vR.z;
          float n1=texture2D(uNoise,p*.019).r, n2=texture2D(uNoise,p*.0037+.2).r, n3=texture2D(uNoise,vec2(lat*.05,s*.0021)).r, nf=texture2D(uNoise,p*.31).r;
          vec3 c=tx(uA,p*.45).rgb; float lum=dot(c,vec3(.33)); c=mix(vec3(lum),c,.55)*1.55+.012;
          c*=.62+.75*n1*n2+.42*n3; c*=.88+.26*nf; c=mix(c,vec3(.2,.19,.175),smoothstep(.62,.85,n2+.25*nf)*.3);
          float seam=band(abs(lat+.35),0.,.018)*.5; c*=1.-seam;
          float rub=exp(-dl*dl/3.2)*(.45+.55*n3); float tr=exp(-pow(abs(abs(dl)-.8)/.32,2.))*.35;
          c*=1.-.42*rub-.3*tr*rub;
          float cr=texture2D(uNoise,p*.06+.02*(nf-.5)).r+.05*(nf-.5); float crack=(1.-smoothstep(0.,.006+fwidth(cr)*.8,abs(cr-.5)))*smoothstep(.58,.7,n2); c*=1.-.5*crack; float patchy=smoothstep(.66,.7,texture2D(uNoise,vec2(s*.0031,floor(lat/3.)*.37)).r); c*=1.-.22*patchy;
          float edge=smoothstep(5.2,6.,abs(lat)+(n1-.5)*.8); c=mix(c,vec3(.16,.14,.1),edge*.35);
          float al=abs(lat), wear=smoothstep(.16,.42,nf*.6+n1*.5+.1);
          float opp=step(dl,-50.), pa=band(al,5.5,5.66); if(uC>.5){ float ds=mod(s,8.); pa=max(pa,band(al,1.84,1.99)*band(ds,0.,3.2)); }
          float ss=s>uL*.5?s-uL:s;
          float chk=band(ss,0.,1.6)*step(al,5.5); float ck=mod(floor(ss/.4)+floor((lat+20.)/.4),2.);
          chk*=1.-opp; float pg=0.; if(opp<.5){ float g=-ss-6.; float id=floor(g/8.); float fx=g-id*8.; float side=mod(id,2.)<.5?-2.5:2.5; if(id>=0.&&id<6.){ float la=abs(lat-side); pg=max(band(fx,0.,.16)*band(la,-1.,1.25), band(la,1.13,1.27)*band(fx,0.,1.4)); } }
          vec3 white=vec3(.68,.67,.63)*(.75+.35*nf);
          c=mix(c,mix(white,vec3(.6,.38,.06),uC*step(lat*(opp>.5?-1.:1.),-5.)*step(pg,.1)),max(pa,pg)*wear*.92); c=mix(c,mix(vec3(.02),white,ck),chk*.9);
          diffuseColor.rgb=c;
          float r=tx(uAR,p*.45).g; gR=clamp(.52+.42*r-.13*rub-.12*n2*n1-.1*max(pa,pg),.3,1.);
          gN=wnrm(normalize(vGN),tx(uAN,p*.45).rgb,.85*(1.-.35*rub));`,
        roughnessmap_fragment: 'float roughnessFactor=gR;',
        normal_fragment_maps: 'normal=normalize((viewMatrix*vec4(gN,0.)).xyz);'
      }, 'road');
    {
      const cols = 9, g = grid(N + 1, cols, (r, c, P, A) => { const i = r % N, lat = (c / (cols - 1) * 2 - 1) * HALF, [x, z] = off(i, lat); P(x, T.y[i] + lat * T.bank[i], z); A('aR', lat, r * T.ds, T.line[i]); }, { aR: 3 });
      fixUp(g); add(g, road, false);
    }
    const roadMat = road;

    // ── 연석
    {
      const pos = [], col = [], idx = [], red = new THREE.Color(.42, .02, .015), wh = new THREE.Color(.62, .6, .56), step = 1.6, n = Math.floor(T.length / step), o = {};
      const prof = [[5.98, .0], [6.15, .035], [6.9, .075], [7.1, .05], [7.16, -.06]];
      for (const sd of [-1, 1]) for (let j = 0; j < n; j++) {
        const i = Math.floor(j * step / T.ds) % N; if (!(sd < 0 ? T.kerbL : T.kerbR)[i]) continue;
        const c = j % 2 ? red : wh, v = .8 + .3 * hash(j, sd + 5), b = pos.length / 3;
        for (const e of [0, 1]) for (const [l, h] of prof) { T.at((j + e) * step, l * sd, o); pos.push(o.x, T.lerp(T.y, o) + l * sd * T.lerp(T.bank, o) + h, o.z); col.push(c.r * v, c.g * v, c.b * v); }
        for (let k = 0; k < 4; k++) { const a = b + k, d = a + 5; sd > 0 ? idx.push(a, d, a + 1, a + 1, d, d + 1) : idx.push(a, a + 1, d, a + 1, d + 1, d); }
      }
      const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3)); g.setAttribute('color', new THREE.Float32BufferAttribute(col, 3)); g.setIndex(idx);
      fixUp(g);
      add(g, patch(new THREE.MeshStandardMaterial({ vertexColors: true, roughness: .62 }), { uNoise: noise }, { pars: 'varying vec3 vW;', main: 'vW=(modelMatrix*vec4(transformed,1.)).xyz;' },
        { pars: 'varying vec3 vW; uniform sampler2D uNoise;', color_fragment: '#include <color_fragment>\n float kn=texture2D(uNoise,vW.xz*.33).r*.6+texture2D(uNoise,vW.xz*.05).r*.5; diffuseColor.rgb=mix(vec3(.05,.045,.04),diffuseColor.rgb,smoothstep(.2,.6,kn));' }, 'kerb'), false);
    }

    // ── 가드레일
    const steel = patch(new THREE.MeshStandardMaterial({ color: 0xa9adb0, metalness: .75, roughness: .46, side: THREE.DoubleSide }), { uNoise: noise }, { pars: 'varying vec3 vW;', main: 'vW=(modelMatrix*vec4(transformed,1.)).xyz;' },
      { pars: 'varying vec3 vW; uniform sampler2D uNoise;', color_fragment: 'float kn=texture2D(uNoise,vec2((vW.x+vW.z)*.07,vW.y*.5)).r; diffuseColor.rgb*=.62+.55*kn;', roughnessmap_fragment: 'float roughnessFactor=roughness+.25*(kn-.5);' }, 'steel');
    const W = [[0, 0], [.03, .03], [.085, .07], [.085, .1], [.02, .14], [.02, .17], [.085, .21], [.085, .24], [.03, .28], [0, .31]];
    if (!C) for (const sd of [-1, 1]) for (const base of [.32, .68]) {
      const wall = sd < 0 ? T.wallL : T.wallR;
      const g = grid(N + 1, W.length, (r, c, P) => { const i = r % N, l = (wall[i] - W[c][0]) * sd, [x, z] = off(i, l); P(x, T.roadY({ i, f: 0 }, wall[i] * sd) + base + W[c][1], z); }, {});
      g.computeVertexNormals(); add(g, steel, true);
    }
    if (!C) {
      const post = new THREE.InstancedMesh(new THREE.BoxGeometry(.09, 1.15, .14), steel, N * 2), m = new THREE.Matrix4(), e = new THREE.Euler(); let k = 0;
      for (let i = 0; i < N; i++) for (const sd of [-1, 1]) { const wl = (sd < 0 ? T.wallL : T.wallR)[i] + .1, [x, z] = off(i, wl * sd); m.makeRotationFromEuler(e.set(0, -Math.atan2(T.tz[i], T.tx[i]), 0)); m.setPosition(x, T.roadY({ i, f: 0 }, wl * sd) + .48, z); post.setMatrixAt(k++, m); }
      post.castShadow = !Q.low; post.receiveShadow = true; group.add(post);
    }

    // ── 타이어 벽
    {
      const list = []; for (const sd of [-1, 1]) { const gv = C ? (sd < 0 ? T.tireL : T.tireR) : sd < 0 ? T.gravL : T.gravR, wl = sd < 0 ? T.wallL : T.wallR; for (let s = 0; s < T.length; s += .68) { const i = Math.floor(s / T.ds) % N; if (gv[i] > .8) list.push([s, sd, wl[i] - .5]); } }
      const prof = [[.18, .0], [.3, .0], [.33, .05], [.33, .17], [.3, .22], [.18, .22]].map(p => new THREE.Vector2(p[0], p[1]));
      const g = new THREE.LatheGeometry(prof, Q.low ? 8 : 14), mat = new THREE.MeshStandardMaterial({ roughness: .85 }), im = new THREE.InstancedMesh(g, mat, list.length * 4), m = new THREE.Matrix4(), c = new THREE.Color(), o = {};
      let k = 0; list.forEach(([s, sd, l], j) => { T.at(s, l * sd, o); for (let h = 0; h < 4; h++) { m.makeTranslation(o.x + (hash(j, h) - .5) * .04, o.y - .02 + h * .225, o.z); im.setMatrixAt(k, m); const pnt = h === 3 || h === 2, blk = Math.floor(j / 6) % 2; pnt ? c.setRGB(blk ? .4 : .55, blk ? .025 : .54, blk ? .02 : .5) : c.setRGB(.022, .022, .024); im.setColorAt(k++, c); } });
      im.castShadow = im.receiveShadow = true; group.add(im);
    }

    // ── 광고판, 관중석, 피트 건물, 출발 구조물
    const box = (w, h, d, m, x, y, z, ry, cast = true) => { const o = add(new THREE.BoxGeometry(w, h, d), m, cast); o.position.set(x, y, z); o.rotation.y = ry || 0; return o; };
    const place = (s, lat) => { const o = T.at(s, lat, {}); o.ry = -Math.atan2(o.tz, o.tx); return o; };
    const dark = new THREE.MeshStandardMaterial({ color: 0x2a2d30, roughness: .55, metalness: .5 }), conc = new THREE.MeshStandardMaterial({ color: 0x8d8b85, roughness: .9 });
    {
      const pos = [], uv = [], idx = []; let bn = 0; const a = {}, b = {}, len = 9;
      for (const sd of [-1, 1]) for (let s = 20; s < T.length - 20; s += len + .25) {
        const i = Math.floor(s / T.ds), c = Math.abs(T.k[i]), near = Math.min(s, T.length - s) < 230; const zone = vnoise(s * .006, sd + 9) > .52;
        if (!(C ? near || zone && c < .005 && hash(Math.floor(s / 46), sd + 3) > .45 : near || zone && c < .012)) continue;
        const wl = (sd < 0 ? T.wallL : T.wallR), l0 = (wl[i] + .35) * sd, l1 = (wl[w(Math.round((s + len) / T.ds))] + .35) * sd; T.at(s, l0, a); T.at(s + len, l1, b);
        const row = Math.floor(hash(Math.floor(s / 40), sd + 2) * 4), v0 = 1 - (row + .97) / 4, v1 = 1 - (row + .03) / 4, k = pos.length / 3, h0 = 1.08, h1 = 2.05;
        pos.push(a.x, a.y + h0, a.z, b.x, b.y + h0, b.z, b.x, b.y + h1, b.z, a.x, a.y + h1, a.z);
        sd < 0 ? uv.push(0, v0, 1, v0, 1, v1, 0, v1) : uv.push(1, v0, 0, v0, 0, v1, 1, v1); idx.push(k, k + 1, k + 2, k, k + 2, k + 3); bn++;
      }
      const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3)); g.setAttribute('uv', new THREE.Float32BufferAttribute(uv, 2)); g.setIndex(idx); g.computeVertexNormals();
      add(g, new THREE.MeshStandardMaterial({ map: tex.boards, roughness: .5, side: THREE.DoubleSide }), true);
    }
    { // 관중석 (왼쪽)
      const crowd = tex.crowd; crowd.wrapS = THREE.MirroredRepeatWrapping;
      for (let b = 0; b < 4; b++) {
        const s = -70 + b * 46, p = place(s, C ? -17.6 : -30), L = 43, D = 13, H = 7.5, g = new THREE.Group(); g.position.set(p.x, T.ground(p.x, p.z), p.z); g.rotation.y = p.ry; group.add(g);
        const put = (geo, m, x, y, z, rx, cast = true) => { const o = new THREE.Mesh(geo, m); o.position.set(x, y, z); o.rotation.x = rx || 0; o.castShadow = cast; o.receiveShadow = true; g.add(o); return o; };
        // 로컬 +z가 트랙 쪽
        const pl = new THREE.PlaneGeometry(L, Math.hypot(D, H), 1, 1), u = pl.attributes.uv; for (let i = 0; i < 4; i++) u.setX(i, u.getX(i) * 1.5 + b * .37);
        put(pl, new THREE.MeshStandardMaterial({ map: crowd, roughness: .95 }), 0, 1.6 + H / 2, 0, -Math.atan2(D, H), false);
        put(new THREE.BoxGeometry(L, 1.6, .3), conc, 0, .8, D / 2); put(new THREE.BoxGeometry(L, H + 6, .4), dark, 0, (H + 6) / 2, -D / 2 - .2);
        put(new THREE.BoxGeometry(L + 1, .35, D + 3), dark, 0, H + 6.2, .6, .07);
        for (let i = 0; i <= 4; i++) put(new THREE.BoxGeometry(.3, H + 6, .3), dark, (i / 4 - .5) * (L - 1), (H + 6) / 2, D / 2 - 3.2);
        for (const e of [-1, 1]) { const sh = new THREE.Shape([new THREE.Vector2(-D / 2, 0), new THREE.Vector2(D / 2, 0), new THREE.Vector2(D / 2, 1.6), new THREE.Vector2(-D / 2, 1.6 + H)]), sg = new THREE.ShapeGeometry(sh); const o = put(sg, Object.assign(conc.clone(), { side: THREE.DoubleSide }), e * L / 2, 0, 0); o.rotation.y = -Math.PI / 2; }
      }
    }
    if (!C) { // 피트 건물 (오른쪽)
      const f = tex.facade.clone(); f.needsUpdate = true; f.wrapS = THREE.RepeatWrapping; f.repeat.set(4, 1);
      const p = place(-20, 32), y = T.ground(p.x, p.z), L = 150, face = new THREE.MeshStandardMaterial({ map: f, roughness: .45, metalness: .1 });
      const o = add(new THREE.BoxGeometry(L, 9, 16), [conc, conc, conc, conc, conc, face], true); o.position.set(p.x, y + 4.4, p.z); o.rotation.y = p.ry;
      box(L + 3, .5, 21, dark, p.x + p.tz * 1.5, y + 9.2, p.z - p.tx * 1.5, p.ry);
      const t = place(-85, 32); box(12, 17, 12, conc, t.x, y + 8.5, t.z, p.ry); box(14, 3, 14, new THREE.MeshStandardMaterial({ color: 0x0c1116, roughness: .06, metalness: .6 }), t.x, y + 16, t.z, p.ry);
      const apron = place(-20, 18); box(170, .1, 13, new THREE.MeshStandardMaterial({ color: 0x2c2c2e, roughness: .9 }), apron.x, T.ground(apron.x, apron.z) + .02, apron.z, p.ry, false);
    }
    const lamps = []; { // 출발 구조물
      const a = place(3, -9.6), b = place(3, 9.6), m = place(3, 0); for (const q2 of [a, b]) box(.55, 7.4, .55, dark, q2.x, q2.y + 3.5, q2.z, m.ry);
      let tb; if (C) tb = C.title; else { tb = tex.boards.clone(); tb.needsUpdate = true; tb.repeat.set(1, .235); tb.offset.set(0, .008); }
      const bd = new THREE.MeshStandardMaterial({ map: tb, roughness: .5 }); const o = add(new THREE.BoxGeometry(.7, 1.5, 19.8), [bd, bd, dark, dark, dark, dark], true); o.position.set(m.x, m.y + 6.7, m.z); o.rotation.y = m.ry;
      for (let i = 0; i < 5; i++) { const lm = new THREE.MeshStandardMaterial({ color: 0x120303, emissive: 0xff1a08, emissiveIntensity: 0 }), s = add(new THREE.SphereGeometry(.16, 12, 8), lm, false); const c = place(2.5, (i - 2) * .55); s.position.set(c.x, m.y + 5.7, c.z); lamps.push(lm); }
      box(.25, .5, 3.1, dark, m.x + m.tx * .0, m.y + 5.7, m.z, m.ry);
    }

    // ── 나무와 풀 (카메라를 보는 사진 판)
    const sun = SM.sunDir, sg = `vec3(${sun.x.toFixed(4)},${sun.y.toFixed(4)},${sun.z.toFixed(4)})`;
    function billboards(list, map, cols, o) {
      const V = d => sh => {
        sh.vertexShader = sh.vertexShader.replace('#include <common>', '#include <common>\nattribute vec3 aV; varying vec4 vB;')
          .replace('#include <uv_vertex>', `#include <uv_vertex>\n vMapUv=vec2(((aV.z>.5?1.-uv.x:uv.x)*.98+.01+aV.x)/${cols}.,uv.y); vB=vec4(uv,aV.y,0.);`)
          .replace('#include <beginnormal_vertex>', d ? '#include <beginnormal_vertex>' : 'vec3 iD=cameraPosition-instanceMatrix[3].xyz; vec3 iR=normalize(vec3(iD.z,0.,-iD.x)); vec3 objectNormal=normalize(iR*position.x*1.7+vec3(0.,' + (o.up || '.45') + ',0.)+normalize(vec3(iD.x,0.,iD.z))*.6);')
          .replace('#include <begin_vertex>', (d ? 'vec3 iR=normalize(vec3(viewMatrix[0][0],0.,viewMatrix[2][0]));' : '') + 'vec3 transformed=vec3(iR.x*position.x,position.y,iR.z*position.x);');
        sh.fragmentShader = sh.fragmentShader.replace('#include <common>', '#include <common>\nvarying vec4 vB;')
          .replace('#include <map_fragment>', `#include <map_fragment>\n vec2 dd=fwidth(vMapUv*vec2(textureSize(map,0))); diffuseColor.a*=1.+.22*max(0.,log2(max(dd.x,dd.y)));` + (d ? '' : `diffuseColor.rgb*=mix(${o.ao},1.,smoothstep(0.,.7,vB.y))*vB.z;`))
          .replace('#include <opaque_fragment>', d ? '' : `vec3 vd=normalize(-vViewPosition)*mat3(viewMatrix); float bk=pow(max(dot(vd,${sg}),0.),3.); outgoingLight+=diffuseColor.rgb*vec3(2.6,1.55,.55)*bk*${o.glow}*smoothstep(.1,.9,vB.y);\n#include <opaque_fragment>`);
      };
      const mat = new THREE.MeshStandardMaterial({ map, alphaTest: .42, roughness: 1, side: THREE.DoubleSide, envMapIntensity: o.env || .8 }); mat.onBeforeCompile = V(false); mat.customProgramCacheKey = () => 'bb' + cols + o.ao;
      const dep = new THREE.MeshDepthMaterial({ depthPacking: THREE.RGBADepthPacking, map, alphaTest: .42, side: THREE.DoubleSide }); dep.onBeforeCompile = V(true); dep.customProgramCacheKey = () => 'bd' + cols;
      const base = new THREE.PlaneGeometry(1, 1); base.translate(0, .5, 0);
      const tiles = new Map(); for (const t of list) { const k = Math.floor(t[0] / o.tile) + ',' + Math.floor(t[2] / o.tile); (tiles.get(k) || tiles.set(k, []).get(k)).push(t); }
      const out = [], m = new THREE.Matrix4();
      for (const l of tiles.values()) {
        const g = base.clone(), v = new Float32Array(l.length * 3), im = new THREE.InstancedMesh(g, mat, l.length);
        l.forEach((t, i) => { m.makeScale(t[3], t[4], t[3]); m.setPosition(t[0], t[1], t[2]); im.setMatrixAt(i, m); v[i * 3] = t[5]; v[i * 3 + 1] = t[6]; v[i * 3 + 2] = i & 1; });
        g.setAttribute('aV', new THREE.InstancedBufferAttribute(v, 3)); im.customDepthMaterial = dep; im.castShadow = o.cast; im.receiveShadow = !!o.recv; im.computeBoundingSphere(); im.userData.far = o.far; group.add(im); out.push(im);
      }
      return out;
    }
    if (C) { const c = SM.buildCity({ T, C, tex, Q, group, add, off, place, box, grid, patch, fixUp, billboards, noise, roadMat, steel, dark, conc }); ridges(2150, 2900); return { group, lamps, trees: c.trees, tufts: c.tufts, cull }; }
    const R = rng(77), trees = [], tufts = [], cell = Q.low ? 11 : 8.2;
    const clear = (x, z, r) => { T.locate(x, z, -1, q); const ss = q.s > T.length / 2 ? q.s - T.length : q.s; return ss > -125 && ss < 125 && q.d < 52; };
    for (let gz = -WORLD / 2 + 10; gz < WORLD / 2 - 10; gz += cell) for (let gx = -WORLD / 2 + 10; gx < WORLD / 2 - 10; gx += cell) {
      const x = gx + (R() - .5) * cell, z = gz + (R() - .5) * cell; T.locate(x, z, -1, q); const d = q.d, wl = (q.lat < 0 ? T.wallL : T.wallR)[q.i];
      if (d < wl + 5.5) continue; const far = d > 130, r = R();
      if (r > (far ? .26 : .8) * smooth(.3, .46, fbm(x * .017, z * .017) + (d > 45 ? .12 : 0))) continue;
      if (clear(x, z)) continue;
      const sp = fbm(x * .009 + 50, z * .009), ty = sp + (R() - .5) * .25 < .44 ? 1 : R() < .32 ? 2 : 0, h = (ty === 2 ? 9 + R() * 6 : 12 + R() * 9) * (far ? 1.15 : 1);
      trees.push([x, T.ground(x, z, q) - .35, z, h * .667, h, ty, .62 + R() * .5]);
    }
    const treeM = billboards(trees, tex.trees, 3, { tile: 150, ao: '.3', glow: '.5', cast: true, far: 2000 });
    const want = Q.low ? 9000 : 120000; const o = {};
    for (let i = 0; i < want; i++) {
      const s = R() * T.length, sd = R() < .5 ? -1 : 1, k = Math.floor(s / T.ds) % N, wl = (sd < 0 ? T.wallL : T.wallR)[k], big = R() < .12;
      const l = big ? wl + 1.2 + R() * 7 : 8 + Math.pow(R(), 1.3) * (wl + 7); if ((sd < 0 ? T.gravL : T.gravR)[k] > .3 && l < wl + .6) continue; if (!big && Math.abs(l - wl) < .25) continue;
      if (T.k[k] * sd > 0 && l > .8 / (T.k[k] * sd)) continue;
      T.at(s, l * sd, o); if (T.flat[k] > .2 && l > wl + 3) continue; const inside = l < wl, h = big ? .8 + R() * 1.2 : (inside ? .13 + R() * .2 : .3 + R() * .5);
      const y = l > wl ? T.ground(o.x, o.z, T.locate(o.x, o.z, k, q)) : o.y; tufts.push([o.x, y - h * .06, o.z, h * (big ? 2.7 : 1.5), h, big ? 0 : 1, (big ? .7 : .5) + R() * .35]);
    }
    const tuftM = billboards(tufts, tex.tufts, 2, { tile: 70, ao: '.6', up: '4.', glow: '.35', cast: false, recv: true, far: Q.low ? 70 : 120 });

    // ── 먼 산
    ridges(1500, 2300);
    function ridges(r1, r2) { for (const [rad, hh, y, rep, tint, rot] of [[r1, 300, 20, 5, [.34, .4, .46], .3], [r2, 560, 20, 4, [.5, .58, .68], 1.9]]) {
      const g = new THREE.CylinderGeometry(rad, rad, hh, 64, 1, true), t = tex.ridge.clone(); t.needsUpdate = true; t.wrapS = THREE.MirroredRepeatWrapping; t.wrapT = THREE.ClampToEdgeWrapping; t.repeat.set(rep * 2, .985);
      const m = new THREE.MeshBasicMaterial({ map: t, side: THREE.BackSide, transparent: true, depthWrite: false, color: new THREE.Color(...tint) }); const c = new THREE.Mesh(g, m); c.position.y = y + hh / 2 - 60; c.rotation.y = rot; c.renderOrder = rad === r2 ? -8 : -7; group.add(c);
    } }
    function cull(cam) { for (const a of this.tufts) { const b = a.boundingSphere; a.visible = b.center.distanceTo(cam) - b.radius < a.userData.far; } }
    return { group, lamps, trees: treeM, tufts: tuftM, cull };
  };
})();
