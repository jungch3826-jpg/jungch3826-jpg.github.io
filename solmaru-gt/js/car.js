// 차 모델, 주행 물리, 상대 차
window.SM = window.SM || {};
(function () {
  'use strict';
  const { clamp, smooth, mix } = SM.util, G = 9.81;

  // ───────── 모델: 부품 97개를 재질별로 합쳐 가볍게 만든다 ─────────
  class CarKit {
    constructor(gltf, merge, Q) {
      const root = gltf.scene; root.updateMatrixWorld(true); this.parts = []; this.wheels = []; this.Q = Q;
      const clean = (m, mat4) => { const g = m.geometry.clone(); g.deleteAttribute('tangent'); g.applyMatrix4(mat4); return g; };
      const wheelN = ['WheelFrontL', 'WheelFrontR', 'WheelRearL', 'WheelRearR'], inWheel = new Set(), groups = new Map(), q = new THREE.Quaternion(), s = new THREE.Vector3(), p = new THREE.Vector3();
      for (const n of wheelN) {
        const w = root.getObjectByName(n), inv = new THREE.Matrix4(); w.matrixWorld.decompose(p, q, s); inv.copy(w.matrixWorld).invert(); const by = new Map(), pos = p.clone(); let rad = 0;
        w.traverse(m => { inWheel.add(m); if (!m.isMesh) return; const g = clean(m, new THREE.Matrix4().multiplyMatrices(new THREE.Matrix4().makeScale(s.x, s.y, s.z), new THREE.Matrix4().multiplyMatrices(inv, m.matrixWorld))); const k = m.material.name === 'Brake' ? 'pad' : m.material.uuid; (by.get(k) || by.set(k, { mat: m.material, g: [], pad: k === 'pad' }).get(k)).g.push(g); if (m.material.name === 'Tiretread') { const a = g.attributes.position; for (let i = 0; i < a.count; i++) rad = Math.max(rad, Math.hypot(a.getY(i), a.getZ(i))); } });
        const e = new THREE.Euler().setFromQuaternion(q, 'YXZ');
        this.wheels.push({ pos, rad, front: n.includes('Front'), rest: e.x, parts: [...by.values()].map(b => ({ mat: b.mat, pad: b.pad, geo: merge(b.g) })) });
      }
      this.rad = this.wheels[2].rad; this.ground = this.wheels[2].pos.y - this.rad;
      root.traverse(m => { if (!m.isMesh || inWheel.has(m)) return; let inner = false; for (let a = m; a; a = a.parent) if (/^(Interior|Engine)/.test(a.name || '')) inner = true; if (/Wipers$/.test(m.name) && Q.small) return; const k = m.material.uuid + inner; (groups.get(k) || groups.set(k, { mat: m.material, inner, g: [] }).get(k)).g.push(clean(m, m.matrixWorld)); });
      for (const g of groups.values()) this.parts.push({ mat: g.mat, inner: g.inner, geo: merge(g.g) });
      // 공용 재질 손보기
      const seen = new Set(); this.glass = new THREE.MeshPhysicalMaterial({ color: 0x0a0e10, roughness: .02, metalness: 0, transparent: true, opacity: .62, envMapIntensity: 1.25, specularIntensity: 1, clearcoat: 1, clearcoatRoughness: .01 });
      this.trim = new THREE.MeshPhysicalMaterial({ color: 0x08090a, roughness: .32, clearcoat: .8, clearcoatRoughness: .08 });
      for (const o of [...this.parts, ...this.wheels.flatMap(w => w.parts)]) { const m = o.mat; if (seen.has(m)) continue; seen.add(m); if (/Rim/.test(m.name)) { m.color.setRGB(.11, .112, .118); m.metalness = .9; m.roughness = .3; } if (m.name === 'Tireside') { m.color.multiplyScalar(.9); } }
      // 번호판
      const c = document.createElement('canvas'); c.width = 256; c.height = 80; const x = c.getContext('2d'); x.fillStyle = '#e9e9e4'; x.fillRect(0, 0, 256, 80); x.fillStyle = '#14161a'; x.font = '700 50px "Malgun Gothic",sans-serif'; x.textAlign = 'center'; x.textBaseline = 'middle'; x.fillText('솔마루 07', 128, 43);
      const pt = new THREE.CanvasTexture(c); pt.flipY = false; pt.colorSpace = THREE.SRGBColorSpace; this.plate = new THREE.MeshStandardMaterial({ map: pt, roughness: .5 });
      const sc = document.createElement('canvas'); sc.width = 64; sc.height = 128; const sx = sc.getContext('2d'); sx.filter = 'blur(7px)'; sx.fillStyle = '#000'; sx.fillRect(13, 14, 38, 100); this.blob = new THREE.CanvasTexture(sc);
    }
    make(color, player) {
      const root = new THREE.Group(), body = new THREE.Group(); root.add(body); const own = {}; const Q = this.Q;
      const paint = own.paint = new THREE.MeshPhysicalMaterial({ color, metalness: .35, roughness: .38, clearcoat: 1, clearcoatRoughness: .025, envMapIntensity: 1.1 });
      const brake = own.brake = new THREE.MeshStandardMaterial({ color: 0x3a0202, emissive: 0xff1206, emissiveIntensity: .6, roughness: .3 }), head = own.head = new THREE.MeshStandardMaterial({ color: 0xffffff, emissive: 0xfff1dc, emissiveIntensity: 5 });
      const pick = m => /^Paint 1/.test(m.name) ? paint : /^Paint 2/.test(m.name) ? this.trim : m.name === 'Glass' ? this.glass : m.name === 'Brakelight' ? brake : m.name === 'Headlight' ? head : m.name === 'License' ? this.plate : m;
      for (const p of this.parts) { if (p.inner && Q.small && !player) continue; if (p.inner && !player) { if (!/Interior 1|Floormat/.test(p.mat.name) && p.mat.name !== '' ) continue; if (Q.small && p.mat.name === '') continue; } const m = new THREE.Mesh(p.geo, pick(p.mat)); m.castShadow = !p.inner && p.mat.name !== 'Glass' && (!Q.small || /^Paint/.test(p.mat.name)); m.receiveShadow = true; if (p.mat.name === 'Glass') m.renderOrder = 2; body.add(m); }
      const wheels = this.wheels.map(w => { const st = new THREE.Group(), sp = new THREE.Group(); st.position.copy(w.pos); st.add(sp); root.add(st); for (const p of w.parts) { if (Q.small && p.pad) continue; if (Q.small && !player && p.mat.name === 'Rim1') { sp.add(new THREE.Mesh(this.hub || (this.hub = new THREE.CylinderGeometry(.27, .29, .2, 20).rotateZ(Math.PI / 2)), p.mat)); continue; } const m = new THREE.Mesh(p.geo, p.mat); m.castShadow = !Q.small || /^Tire/.test(p.mat.name); m.receiveShadow = true; if (p.pad) { m.rotation.x = w.rest; st.add(m); } else sp.add(m); } return { st, sp, w, y: w.pos.y }; });
      const bl = new THREE.Mesh(new THREE.PlaneGeometry(3.3, 6.2), new THREE.MeshBasicMaterial({ map: this.blob, transparent: true, depthWrite: false, opacity: .8, polygonOffset: true, polygonOffsetFactor: -2, polygonOffsetUnits: -2 })); bl.rotation.x = -Math.PI / 2; bl.position.y = this.ground + .025; bl.renderOrder = 1; root.add(bl);
      const wg = (w, h, d, x, y, z, rx) => { const m = new THREE.Mesh(new THREE.BoxGeometry(w, h, d), this.trim); m.position.set(x, y, z); m.rotation.x = rx || 0; m.castShadow = true; body.add(m); };
      wg(1.72, .022, .3, 0, 1.19, -1.84, -.16); wg(1.72, .035, .025, 0, 1.228, -1.985); for (const e of [-1, 1]) { wg(.02, .2, .4, e * .86, 1.15, -1.85); wg(.022, .26, .13, e * .42, 1.065, -1.76, .25); }
      return { root, body, wheels, own, ground: this.ground, rad: this.rad, spin: 0 };
    }
  }
  SM.CarKit = CarKit;

  const mX = new THREE.Vector3(), mY = new THREE.Vector3(), mZ = new THREE.Vector3(), mM = new THREE.Matrix4();
  // 차를 노면에 놓는다. h: 진행 방향 각도, gf/gr: 앞·오른쪽 기울기
  SM.pose = function (m, x, y, z, h, gf, gr) {
    mZ.set(Math.cos(h), gf, Math.sin(h)).normalize(); mX.set(Math.sin(h), -gr, -Math.cos(h)); mY.crossVectors(mZ, mX).normalize(); mX.crossVectors(mY, mZ); mM.makeBasis(mX, mY, mZ); m.root.quaternion.setFromRotationMatrix(mM); m.root.position.set(x, y, z).addScaledVector(mY, -m.ground);
  };
  SM.spinWheels = function (m, dist, steer) { m.spin = (m.spin + dist / m.rad) % (Math.PI * 2); for (const w of m.wheels) { w.sp.rotation.x = m.spin; if (w.w.front) w.st.rotation.y = -steer; } };

  // ───────── 플레이어 물리 (앞뒤 두 바퀴 모델) ─────────
  const P = { m: 1320, iz: 2050, a: 1.32, b: 1.48, hcg: .44, mu: 1.58, power: 440000, drag: .72, down: 2.3, tops: [19, 29, 40, 51, 62, 74, 90], B: 13, C: 1.45 };
  class Player {
    constructor(T) { this.T = T; this.q = {}; this.reset(0, 0); }
    reset(s, lat) { const o = this.T.at(s, lat, {}); Object.assign(this, { x: o.x, z: o.z, y: o.y, h: Math.atan2(o.tz, o.tx), u: 0, v: 0, r: 0, ax: 0, ay: 0, steer: 0, gear: 1, rpm: .1, cut: 0, slip: 0, rs: 0, off: false, kerb: false, hit: 0, s: o.s, lat, gf: 0, gr: 0, rollV: 0, roll: 0, pitch: 0, pitchV: 0, shifted: 0, hint: o.i, bump: 0 }); this.T.locate(this.x, this.z, this.hint, this.q); }
    get speed() { return Math.hypot(this.u, this.v); }
    step(inp, dt) {
      const T = this.T, c = Math.cos(this.h), sn = Math.sin(this.h), q = T.locate(this.x, this.z, this.hint, this.q); this.hint = q.i; this.s = q.s; this.lat = q.lat;
      const al = Math.abs(q.lat), right = q.lat > 0, kerb = al > 6 && al < 7.2 && (right ? T.kerbR : T.kerbL)[q.i] > .5; this.off = al > 7.2 && !T.paved; this.kerb = kerb;
      const grav = this.off && (right ? T.gravR : T.gravL)[q.i] > .5; const mu = P.mu * (this.off ? (grav ? .42 : .52) : kerb ? .94 : 1);
      let { u, v, r } = this; const sp = Math.hypot(u, v), L = P.a + P.b, down = P.down * u * u;
      // 조향: 속도에 맞춰 최대 각도를 줄이고, 미끄러지면 살짝 받아 준다
      const beta = sp > 4 && u > 0 ? Math.atan2(v, u) : 0, dm = Math.min(.58, L * 15 / Math.max(u * u, 1) + .115);
      const want = inp.steer * dm + clamp(beta * .55, -.35, .35); this.steer += clamp(want - this.steer, -5 * dt, 5 * dt); const d = this.steer;
      const Nf = Math.max(500, P.m * (G * P.b - this.ax * P.hcg) / L + down * .46), Nr = Math.max(500, P.m * (G * P.a + this.ax * P.hcg) / L + down * .54);
      // 동력
      const rev = inp.reverse; let g = this.gear; if (this.cut > 0) this.cut -= dt; this.shifted = 0;
      if (rev) { this.gear = -1; } else { if (g < 1) this.gear = g = 1; if (this.cut <= 0) { if (u > P.tops[g - 1] * .965 && g < 7) { this.gear++; this.cut = .11; this.shifted = 1; } else if (g > 1 && u < P.tops[g - 2] * .7) { this.gear--; this.cut = .07; this.shifted = -1; } } }
      const top = rev ? 12 : P.tops[this.gear - 1], rp = clamp(Math.abs(u) / top, 0, 1); const spin = sp < 9 && inp.throttle > .5 ? .5 - sp * .03 : 0; this.rpm += (clamp(Math.max(rp, .1 + spin * inp.throttle), 0, 1) - this.rpm) * Math.min(1, dt * 16);
      const pw = clamp(1 - 1.15 * (.9 - rp) ** 2, .4, 1); let Fx = 0; if (this.cut <= 0) Fx = rev ? -inp.throttle * 5200 * (u > -11 ? 1 : 0) : inp.throttle * Math.min(pw * P.power / Math.max(u, 9), 15500);
      const af = Math.atan2(v + P.a * r, Math.max(Math.abs(u), 2.5)) - d * (u < 0 ? -1 : 1), ar = Math.atan2(v - P.b * r, Math.max(Math.abs(u), 2.5));
      const lim = mu * Nr; const tc = .97 * lim; this.wheelspin = Fx > tc ? 1 : 0; Fx = Math.min(Fx, tc);
      const bd = Math.sign(u) * smooth(0, 1.2, Math.abs(u)), bf = inp.brake * mu * Nf * .96, br = inp.brake * mu * Nr * .8 + (inp.hand ? .55 * lim : 0);
      const latF = Math.sqrt(Math.max(.12, 1 - (bf / (mu * Nf)) ** 2 * .72)), latR = Math.sqrt(Math.max(.16, 1 - ((Fx * .78 - br * .72) / lim) ** 2)) * (inp.hand ? .5 : 1);
      const Fyf = -mu * Nf * latF * Math.sin(P.C * Math.atan(P.B * af)), Fyr = -mu * Nr * latR * 1.07 * Math.sin(P.C * Math.atan(P.B * ar));
      const roll = this.off ? (grav ? 3.6 : 1.5) * P.m * smooth(0, 3, Math.abs(u)) * Math.sign(u) : 130 * Math.sign(u) * smooth(0, 1, Math.abs(u));
      const slope = T.lerp(T.grade, q) * (c * q.tx + sn * q.tz);
      const ax = (Fx - (bf + br) * bd - Fyf * Math.sin(d) - P.drag * u * Math.abs(u) - roll - (inp.throttle < .05 && u > 3 ? 700 + 9 * u : 0)) / P.m - G * slope, ay = (Fyr + Fyf * Math.cos(d)) / P.m;
      u += (ax + r * v) * dt; v += (ay - r * u) * dt; r += (P.a * Fyf * Math.cos(d) - P.b * Fyr) / P.iz * dt;
      const rr = clamp(u * Math.tan(d - beta * .3) / L, -mu * G / Math.max(Math.abs(u), 3) * 1.3, mu * G / Math.max(Math.abs(u), 3) * 1.3); r += (rr - r) * Math.min(1, dt * (inp.hand ? .4 : 2.6));
      if (sp < 4) { const k = 1 - sp / 4; v *= 1 - Math.min(1, dt * 14) * k; r += (u * Math.tan(d) / L - r) * Math.min(1, dt * 14) * k; }
      if (inp.brake > .1 && Math.abs(u) < .4 && Fx === 0) { u = 0; v = 0; r = 0; }
      this.ax += (ax - this.ax) * Math.min(1, dt * 12); this.ay += (ay - this.ay) * Math.min(1, dt * 12);
      this.h += r * dt; this.x += (u * c - v * sn) * dt; this.z += (u * sn + v * c) * dt;
      const sr = smooth(.11, .32, Math.abs(ar)), sf = smooth(.13, .32, Math.abs(af)); this.rs = sp > 4 ? Math.max(sr, inp.hand ? .7 : 0, inp.brake > .9 ? .18 : 0, this.wheelspin && u < 14 ? .55 : 0) : (this.wheelspin && inp.throttle > .6 ? .5 : 0); this.slip = sp > 4 ? Math.max(this.rs, sf * .8) : this.rs * .6;
      Object.assign(this, { u, v, r }); this.wall(dt); this.settle(dt);
    }
    wall() {
      const T = this.T, q = T.locate(this.x, this.z, this.hint, this.q), sd = Math.sign(q.lat) || 1, th = Math.atan2(q.tz, q.tx); let dh = this.h - th; dh = Math.atan2(Math.sin(dh), Math.cos(dh));
      const ext = Math.abs(Math.sin(dh)) * 2.1 + Math.abs(Math.cos(dh)) * 1.05, w = T.lerp(sd < 0 ? T.wallL : T.wallR, q) - .12, pen = Math.abs(q.lat) + ext - w; this.hit = 0; if (pen <= 0) return;
      const nx = -q.tz * sd, nz = q.tx * sd; this.x -= nx * pen; this.z -= nz * pen;
      let vx = this.u * Math.cos(this.h) - this.v * Math.sin(this.h), vz = this.u * Math.sin(this.h) + this.v * Math.cos(this.h); const vn = vx * nx + vz * nz; if (vn <= 0) return;
      let vt = vx * q.tx + vz * q.tz; vt -= Math.sign(vt) * Math.min(Math.abs(vt), vn * .55 + .03); const back = -vn * .22; vx = q.tx * vt + nx * back; vz = q.tz * vt + nz * back;
      const fwd = Math.cos(dh) >= 0 ? 0 : Math.PI, e = Math.atan2(Math.sin(dh - fwd), Math.cos(dh - fwd)); this.r = this.r * .5 - clamp(e * 2.2 * Math.min(1, vn / 4 + .15), -2, 2);
      this.u = vx * Math.cos(this.h) + vz * Math.sin(this.h); this.v = -vx * Math.sin(this.h) + vz * Math.cos(this.h); this.hit = vn;
    }
    settle(dt) {
      const T = this.T, q = this.q, c = Math.cos(this.h), s = Math.sin(this.h), o = this.o || (this.o = {}), H = (x, z) => { T.locate(x, z, q.i, o); return T.roadY(o, clamp(o.lat, -17, 17)); };
      const f = H(this.x + c * 1.4, this.z + s * 1.4), b = H(this.x - c * 1.4, this.z - s * 1.4), r = H(this.x - s * .95, this.z + c * .95), l = H(this.x + s * .95, this.z - c * .95); const k = Math.min(1, dt * 22);
      let y = (f + b + r + l) / 4; if (this.off && this.speed > 3) y += Math.sin(this.s * 2.3) * .012 + Math.sin(this.s * 5.1 + this.lat) * .012; this.y += (y - this.y) * Math.min(1, dt * 40); this.gf += ((f - b) / 2.8 - this.gf) * k; this.gr += ((r - l) / 1.9 - this.gr) * k;
      const sp = (x, vx, t) => vx + ((t - x) * 130 - vx * 13) * dt; this.pitchV = sp(this.pitch, this.pitchV, clamp(-this.ax * .0032, -.045, .045)); this.pitch += this.pitchV * dt; this.rollV = sp(this.roll, this.rollV, clamp(-this.ay * .0034, -.06, .06) + (this.kerb ? (Math.random() - .5) * .05 : 0) + (this.off ? (Math.random() - .5) * .04 : 0)); this.roll += this.rollV * dt;
    }
  }
  SM.Player = Player;

  // ───────── 상대 차: 주행 라인을 따라가며 피하고 추월한다 ─────────
  class Rival {
    constructor(T, model, i, name, color) { Object.assign(this, { T, model, i, name, color, o: {}, o2: {} }); }
    reset(s, lat, level) { const b = { easy: .855, normal: .935, hard: .995 }[level]; this.skill = b * (1.012 - this.i * .0085); this.level = level; this.prog = s; this.lat = this.tgt = lat; this.v = 0; this.lv = 0; this.time = 0; this.done = null; this.steer = 0; this.gear = 1; this.rpm = .1; this.bias = ((this.i * 37) % 7 / 7 - .5) * 1.1; this.brake = false; this.y0 = 0; this.place(0); }
    update(dt, go, cars, playerProg) {
      const T = this.T, o = T.at(this.prog, this.lat, this.o), i = o.i;
      if (go) {
        let rb = 1; const gap = this.prog - playerProg; if (this.level !== 'hard') rb = clamp(1 - gap * .00035, .955, 1.035);
        let vt = T.vmax[i] * this.skill * rb; if (this.done != null) vt = Math.min(vt, 32);
        const settleIn = smooth(0, 90, this.prog); let lane = mix(this.lat, T.line[i] + this.bias, settleIn);
        for (const c of cars) { if (c === this) continue; const ds = c.prog - this.prog; if (ds > 0 && ds < 7 + this.v * .55 && Math.abs(c.lat - this.lat) < 2.5) { const room = c.lat > 0 ? -1 : 1; if (this.v > c.v - 1) lane = clamp(c.lat + room * 3, -4.9, 4.9); if (ds < 5.6 + Math.max(0, this.v - c.v) * .8 && Math.abs(c.lat - this.lat) < 2.1) vt = Math.min(vt, c.v * .97); } else if (Math.abs(ds) < 5.5) { const g = c.lat - this.lat; if (Math.abs(g) < 3) lane = this.lat - Math.sign(g || 1) * .8; } }
        this.tgt += (clamp(lane, -5, 5) - this.tgt) * Math.min(1, dt * 1.8);
        const amax = Math.min(8.8, 395000 / (P.m * Math.max(this.v, 8))) - P.drag * this.v * this.v / P.m, prev = this.v; this.v += clamp((vt - this.v) * 4, -12.5, amax) * dt; this.brake = this.v < prev - 2.5 * dt && vt < prev - .6; this.v = Math.max(0, this.v);
        const lw = clamp((this.tgt - this.lat) * 1.9, -3.4, 3.4) * Math.min(1, this.v / 9); this.lv += (lw - this.lv) * Math.min(1, dt * 5); this.lat += this.lv * dt; this.lat = clamp(this.lat, -7.6, 7.6);
        this.prog += this.v * dt / Math.max(.6, 1 - T.lerp(T.k, o) * this.lat);
      } else this.v = 0;
      let g = 1; while (g < 7 && this.v > P.tops[g - 1] * .965) g++; this.gear = g; this.rpm += (clamp(Math.max(this.v / P.tops[g - 1], .12), 0, 1) - this.rpm) * Math.min(1, dt * 12); this.place(dt);
    }
    place(dt) {
      const T = this.T, o = T.at(this.prog, this.lat, this.o); this.x = o.x; this.y = o.y; this.z = o.z; this.h = Math.atan2(o.tz, o.tx) + Math.atan2(this.lv, Math.max(this.v, 5)) * .9; const k = T.lerp(T.lk, o); this.steer += (k * 2.8 * 1.5 + this.lv * .01 - this.steer) * Math.min(1, dt * 8);
      SM.pose(this.model, o.x, o.y, o.z, this.h, T.lerp(T.grade, o), T.lerp(T.bank, o)); SM.spinWheels(this.model, this.v * dt, this.steer); this.model.body.rotation.z = clamp(-k * this.v * this.v * .0032, -.05, .05); this.model.body.rotation.x = this.brake ? .018 : -.004; this.model.own.brake.emissiveIntensity = this.brake ? 9 : .6;
    }
  }
  SM.Rival = Rival;
})();
