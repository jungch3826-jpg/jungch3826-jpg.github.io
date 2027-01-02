// 불러오기, 경기 진행, 카메라, 입력
window.SM = window.SM || {};
(function () {
  'use strict';
  const { clamp, smooth, mix } = SM.util, $ = id => document.getElementById(id), qs = new URLSearchParams(location.search);
  const touch = matchMedia('(pointer:coarse)').matches || qs.has('touch');
  const PRESET = {
    high: { dpr: 2, pixels: 3840 * 2160, msaa: 4, shadow: 4096, area: 85, blur: 5, rays: true, reflect: true, aniso: 16 },
    mid: { dpr: 1.5, pixels: 2560 * 1440, msaa: 4, shadow: 2048, area: 62, blur: 3, rays: true, reflect: false, aniso: 8 },
    low: { dpr: 1.1, pixels: 1280 * 720, msaa: 2, shadow: 1024, area: 42, blur: 0, rays: false, reflect: false, aniso: 4, low: true }
  };
  function readOpts() { try { return JSON.parse(localStorage.getItem('solmaru_gt_opts_v1')) || {}; } catch (e) { return {}; } }
  const COURSE = (qs.get('course') || readOpts().course) === 'wonju' ? 'wonju' : 'solmaru', CITY = COURSE === 'wonju', BEST = CITY ? 'solmaru_gt_best_wonju' : 'solmaru_gt_best';
  const want = qs.get('q') || readOpts().quality || 'auto', qName = PRESET[want] ? want : touch ? 'mid' : 'high', Q = Object.assign({ name: qName, small: touch || qName === 'low' }, PRESET[qName]);
  if (touch && qName !== 'high') { Q.low = true; Q.msaa = 2; Q.area = 48; Q.shadow = Math.min(Q.shadow, 2048); }
  const NAMES = ['한도윤', '서지안', '강태오', '윤하람', '백이준'], COLORS = [0xc4c8cc, 0x0f3d8c, 0xeceef0, 0xd9580d, 0x101215, 0xb3121d, 0x1d5b3a];
  const TWO = Math.PI * 2, wrapA = a => Math.atan2(Math.sin(a), Math.cos(a));

  class Game {
    async load() {
      this.mode = 'load'; this.time = 0; this.opts = { color: '#b3121d', laps: 3, level: 'normal', quality: 'auto', course: COURSE };
      this.audio = new SM.Audio();
      const safe = f => (...a) => { this.audio.unlock(); return f.apply(this, a); };
      this.hud = new SM.Hud($('hud'), { onStart: safe(this.start), onResume: safe(this.resume), onRestart: safe(() => this.online ? this.toRoom() : this.start(this.opts)), onQuit: safe(() => { if (this.online) this.net.leave(''); this.menu(); }), onPause: safe(this.pause), onPreview: o => this.preview(o), onCamera: safe(this.nextCam), onReset: safe(this.rescue), onCourse: id => { if (id !== COURSE) { const u = new URL(location.href); if (u.searchParams.has('course')) { u.searchParams.delete('course'); location.replace(u); } else location.reload(); } } });
      const load = (p, t) => this.hud.setLoading(p, t); load(.02, '하늘을 펼치는 중');
      const r = this.r = new THREE.WebGLRenderer({ canvas: $('view'), antialias: false, powerPreference: 'high-performance', stencil: false }); r.toneMapping = THREE.NoToneMapping; r.outputColorSpace = THREE.LinearSRGBColorSpace; r.shadowMap.enabled = true; r.shadowMap.type = THREE.PCFSoftShadowMap; r.info.autoReset = false;
      const L = THREE.addons, d = Q.small ? 'assets/m/' : 'assets/'; let n = 0; const N = CITY ? 27 : 21, step = p => p.then(v => { load(.05 + .6 * (++n / N), '실사 소재를 불러오는 중'); return v; });
      const tl = new THREE.TextureLoader(), T = (u, srgb) => step(tl.loadAsync(u)).then(t => { t.wrapS = t.wrapT = THREE.RepeatWrapping; t.anisotropy = Math.min(Q.aniso, r.capabilities.getMaxAnisotropy()); if (srgb) t.colorSpace = THREE.SRGBColorSpace; return t; });
      const img = u => step(tl.loadAsync(u)).then(t => t.image), a = 'art/codex/', g = 'art/agy/';
      const rg = new L.RGBELoader(); rg.setDataType(THREE.HalfFloatType);
      const [sky, car, ad, an, ar, gd, gn, fd, fn, rd, rn, vd, vn, t1, t2, t3, b1, b2, ridge, boards, crowd, facade, cd, apt_a, apt_b, office, shops, storefront, hedge] = await Promise.all([
        step(rg.loadAsync(d + (Q.small ? 'sky.bin' : 'sky_4k.bin'))), step(loadCar(L)),
        T(d + 'asphalt_d.jpg', 1), T(d + 'asphalt_n.jpg'), T(d + 'asphalt_r.jpg'), T(d + 'grass_d.jpg', 1), T(d + 'grass_n.jpg'), T(d + 'forest_d.jpg', 1), T(d + 'forest_n.jpg'), T(d + 'rock_d.jpg', 1), T(d + 'rock_n.jpg'), T(d + 'gravel_d.jpg', 1), T(d + 'gravel_n.jpg'),
        img(a + (CITY ? 'tree_zelkova.png' : 'tree_pine_a.png')), img(a + (CITY ? 'tree_ginkgo.png' : 'tree_fir_b.png')), img(a + 'tree_oak_c.png'), img(a + 'bush.png'), img(a + 'grass.png'), T(a + 'ridge.png', 1), T(g + 'boards.jpg', 1), T(g + 'crowd.jpg', 1), CITY ? img(a + 'tree_pine_a.png') : T(g + 'facade.jpg', 1),
        ...(CITY ? [step(fetch('assets/wonju.json').then(r => { if (!r.ok) throw new Error('wonju.json ' + r.status); return r.json(); })), ...['apt_a', 'apt_b', 'office', 'shops', 'storefront'].map(n => T(g + n + '.jpg', 1)), T(a + 'hedge.png', 1)] : [])]);
      const S = this.scene = new THREE.Scene(); load(.68, '빛을 맞추는 중'); await this.tick();
      const sk = SM.prepareSky(sky); this.skyInfo = sk; sky.minFilter = sky.magFilter = THREE.LinearFilter; sky.generateMipmaps = false; sky.wrapS = THREE.RepeatWrapping;
      const fog = sk.horizon.map(v => v * .82), fogSun = sk.horizonSun.map((v, i) => Math.min(v, 2.6) * [1, .9, .74][i]); SM.patchFog(fogSun);
      S.fog = new THREE.FogExp2(0xffffff, Q.low ? .00085 : .00075); S.fog.color.setRGB(...fog); S.environment = sk.env; S.environmentIntensity = CITY ? 2.1 : 1.65; if (CITY) { const d = SM.sunDir, a = Math.atan2(d.z, d.x), e = .66; d.set(Math.cos(a) * Math.cos(e), Math.sin(e), Math.sin(a) * Math.cos(e)); }
      const sun = this.sun = new THREE.DirectionalLight(0xffffff, 5.2); sun.color.setRGB(1, .76, .5); sun.castShadow = true; sun.shadow.mapSize.set(Q.shadow, Q.shadow); const A = Q.area; Object.assign(sun.shadow.camera, { left: -A, right: A, top: A, bottom: -A, near: 10, far: 700 }); sun.shadow.bias = -.0004; sun.shadow.normalBias = .035; S.add(sun, sun.target);
      this.cam = new THREE.PerspectiveCamera(55, 16 / 9, .15, 3600);
      load(.72, CITY ? '원주 기업도시를 짓는 중' : '솔마루 서킷을 짓는 중'); await this.tick(); const TR = this.T = new SM.Track(cd);
      this.world = SM.buildWorld(TR, { asphalt: ad, asphaltN: an, asphaltR: ar, grass: gd, grassN: gn, forest: fd, forestN: fn, rock: rd, rockN: rn, gravel: vd, gravelN: vn, ridge, boards, crowd, facade, apt_a, apt_b, office, shops, storefront, hedge, trees: atlas(CITY ? [t1, t2, t3, facade] : [t1, t2, t3], Q.small ? 512 : 1024, Q.small ? 768 : 1536, [58, 74, 36]), tufts: atlas([b1, b2], Q.small ? 768 : 1024, Q.small ? 384 : 512, [96, 104, 48]) }, S, Q);
      load(.88, '차를 준비하는 중'); await this.tick();
      const kit = this.kit = new SM.CarKit(car, L.mergeGeometries, Q); this.player = new SM.Player(TR); this.pm = kit.make(this.opts.color, true); S.add(this.pm.root); this.rivals = [];
      for (let i = 0; i < 5; i++) { const m = kit.make(COLORS[i], false); S.add(m.root); this.rivals.push(new SM.Rival(TR, m, i, NAMES[i], '#' + new THREE.Color(COLORS[i]).getHexString())); } this.bots = this.rivals; this.void = { x: 1e6, z: 1e6, h: 0, v: 0, rpm: 0, model: { root: new THREE.Object3D() } }; this.void.model.root.position.set(1e6, 0, 1e6);
      this.fx = new Effects(S, TR, Q); this.pipe = new SM.Pipeline(r, S, this.cam, { tex: sky, fog, fogSun }, Q);
      const mp = []; for (let i = 0; i < TR.N; i += 4) mp.push({ x: TR.x[i], z: TR.z[i] }); this.hud.setTrack(mp); if (this.hud.setCourse) this.hud.setCourse({ name: CITY ? '원주 기업도시' : '솔마루 서킷', lengthKm: TR.length / 1000 }); if (CITY) credit.insertAdjacentHTML('beforeend', '<br>길과 건물: <a href="https://www.openstreetmap.org/copyright" target="_blank" rel="noopener">© OpenStreetMap contributors</a>, 땅 높이: <a href="https://registry.opendata.aws/terrain-tiles/" target="_blank" rel="noopener">Terrain Tiles</a>');
      this.keys = {}; this.in = { steer: 0, throttle: 0, brake: 0, hand: false, reverse: false }; this.camMode = 0; this.cp = new THREE.Vector3(); this.cl = new THREE.Vector3(); this.cy = 0; this.shake = 0; this.events();
      this.resize(); this.menu(); load(.95, '마지막 점검'); await this.tick(); r.compile(S, this.cam); this.frame(0, 1 / 60); load(1, '준비 완료');
      let last = performance.now(); const loop = now => { requestAnimationFrame(loop); const dt = (now - last) / 1000; last = now; if (this.hold) return; if (this.online && dt > .1) this.skip(dt - .1); this.tune(dt); this.frame(now, Math.min(dt, .1)); }; requestAnimationFrame(loop);
    }
    tick() { return new Promise(r => setTimeout(r, 0)); }
    tune(dt) { // 느리면 해상도를 낮추고 여유가 있으면 되돌린다
      if (document.hidden || dt > .3) return; this.avg = mix(this.avg || dt, dt, .04); this.tc = (this.tc || 0) + dt; if (this.tc < 2.5) return; const p = this.pipe; let s = p.scale; if (this.avg > 1 / 47) s *= .87; else if (this.avg < 1 / 57 && s < 1 && !this.slow) s = Math.min(1, s * 1.08); else return; if (s < p.scale && p.raised) this.slow = true; p.raised = s > p.scale; p.scale = clamp(s, .5, 1); this.tc = 0; this.resize();
    }
    resize() { const w = innerWidth || 1280, h = innerHeight || 720; this.cam.aspect = w / h; this.cam.updateProjectionMatrix(); this.pipe.resize(w, h); }
    events() {
      addEventListener('resize', () => this.resize());
      addEventListener('keydown', e => { if (/^(Arrow|Space)/.test(e.code) && this.mode === 'race') e.preventDefault(); if (e.repeat) return; this.keys[e.code] = true; if (e.code === 'Escape' || e.code === 'KeyP') this.over ? this.resume() : this.mode === 'race' ? this.pause() : this.mode === 'pause' && this.resume(); if (this.mode !== 'race') return; if (e.code === 'KeyC') this.nextCam(); if (e.code === 'KeyR') this.rescue(); if (e.code === 'KeyM') this.audio.setMuted(this.muted = !this.muted); });
      addEventListener('keyup', e => this.keys[e.code] = false); addEventListener('blur', () => this.keys = {});
      document.addEventListener('visibilitychange', () => { if (document.hidden && this.mode === 'race' && !this.test && !this.online) this.pause(); });
      addEventListener('pointerdown', () => this.audio.unlock(), { passive: true });
    }
    preview(o) { Object.assign(this.opts, o); if (this.pm) this.pm.own.paint.color.set(o.color); if (this.bots && !this.online) this.bots.forEach((r, i) => { const same = new THREE.Color(o.color).getHex() === COLORS[i], c = same ? 0x1d5b3a : COLORS[i]; r.model.own.paint.color.setHex(c); r.color = '#' + new THREE.Color(c).getHexString(); }); }
    field(cars) { // 이번 경기에 나오는 다른 차들. 온라인이면 친구들 차만 남긴다
      this.rivals = cars; this.all = this.near = null; this.bots.forEach(b => b.model.root.visible = cars.some(c => c.model === b.model));
    }
    grid() {
      const on = this.online, slot = i => [-(8.4 + i * 8), i % 2 ? 2.5 : -2.5]; this.rivals.forEach((r, i) => { r.reset(...slot(on ? r.slot : i), this.opts.level); r.laps = 0; r.mark = 0; r.best = null; });
      const [s, l] = slot(on ? on.slot : 5), p = this.player; p.reset(s, l); this.prog = s; this.ps = p.s; this.maxProg = s; this.fx.clear();
    }
    menu() { if (this.online) { this.online = null; this.over = false; this.net.ended(); this.hud.setOnline(false); this.field(this.bots); this.preview(this.opts); } this.mode = 'menu'; $('credit').hidden = false; this.hud.show('menu'); this.audio.setPaused(true); this.grid(); this.cut = true; }
    start(o) {
      Object.assign(this.opts, o); const q = this.opts.quality, now = PRESET[q] ? q : 'auto'; if (now !== 'auto' && now !== Q.name && !qs.has('q')) { try { sessionStorage.setItem('solmaru_go', '1'); } catch (e) { } location.reload(); return; }
      this.go();
    }
    startOnline(o) { this.online = o; this.opts.laps = o.laps; this.over = false; this.hud.setOnline(true); this.field(o.cars); this.go(); }
    toRoom() { this.menu(); this.net.back(); }
    skip(x) { if (this.mode !== 'race' && this.mode !== 'result') return; const was = this.clock; this.clock += x; if (this.clock < 0) return; const t = was < 0 ? this.clock : x; this.raceT += t; if (!this.ended) this.lapT += t; } // 화면이 멈춘 동안에도 온라인 경기 시계는 흐른다
    go() {
      this.newRec = false;
      this.preview(this.opts); this.grid(); this.audio.setPaused(false); $('credit').hidden = true; this.mode = 'race'; this.clock = -3.999; this.count = 4; this.lap = 1; this.lapT = 0; this.raceT = 0; this.last = null; this.best = null; this.ended = 0; this.wrong = 0; this.cut = true; this.auto = this.test === 'auto';
      try { const b = parseFloat(localStorage.getItem(BEST)); this.record = b > 20 ? b : null; } catch (e) { this.record = null; } this.hud.show('race');
    }
    pause() { if (this.mode !== 'race') return; if (this.online) { this.over = true; this.hud.show('pause'); return; } this.mode = 'pause'; this.hud.show('pause'); this.audio.setPaused(true); }
    resume() { if (this.over) { this.over = false; this.keys = {}; this.hud.show('race'); return; } if (this.mode !== 'pause') return; this.mode = 'race'; this.keys = {}; this.hud.show('race'); this.audio.setPaused(false); }
    nextCam() { this.camMode = (this.camMode + 1) % 4; this.cut = true; }
    rescue() { if (this.mode !== 'race' || this.clock < 0) return; const p = this.player, s = p.s; p.reset(s, clamp(this.T.line[p.q.i], -4, 4)); p.u = 8; this.ps = p.s; this.cut = true; }
    readInput(dt) {
      const k = this.keys, t = this.hud.input, i = this.in, p = this.player; let s = 0, th = 0, b = 0, h = false, direct = false;
      if (k.ArrowLeft || k.KeyA) s--; if (k.ArrowRight || k.KeyD) s++; if (k.ArrowUp || k.KeyW) th = 1; if (k.ArrowDown || k.KeyS) b = 1; if (k.Space) h = true;
      if (t && t.active) { s = clamp(t.steer, -1, 1); s = Math.sign(s) * Math.pow(Math.abs(s), 1.35); th = Math.max(th, t.throttle); b = Math.max(b, t.brake); h = h || t.handbrake; direct = true; }
      const gp = navigator.getGamepads && [...navigator.getGamepads()].find(g => g && g.connected && g.mapping === 'standard');
      if (gp) { const x = gp.axes[0], dz = .1; if (Math.abs(x) > dz) { s = Math.sign(x) * Math.pow((Math.abs(x) - dz) / (1 - dz), 1.5); direct = true; } th = Math.max(th, gp.buttons[7].value); b = Math.max(b, gp.buttons[6].value); h = h || gp.buttons[0].pressed; const c = gp.buttons[3].pressed, r = gp.buttons[1].pressed, st = gp.buttons[9].pressed; if (c && !this.gc) this.nextCam(); if (r && !this.gr) this.rescue(); if (st && !this.gs) this.pause(); this.gc = c; this.gr = r; this.gs = st; }
      if (this.over) { s = th = b = 0; h = false; } // 온라인에서 메뉴를 열면 차는 힘을 빼고 굴러간다
      if (this.auto) { const a = this.pilot(); s = a[0]; th = a[1]; b = a[2]; h = false; direct = true; }
      const rate = direct ? 14 : (s === 0 || s * i.steer < 0 ? 6.5 : 3.1); i.steer += clamp(s - i.steer, -rate * dt, rate * dt); i.hand = h;
      if (b > .2 && p.u < 1 && th < .1) this.rv = true; if (th > .1 || p.u > 2.5) this.rv = false; i.reverse = !!this.rv;
      if (this.rv) { i.throttle = b; i.brake = th; } else { i.throttle += clamp(th - i.throttle, -9 * dt, 5 * dt); i.brake += clamp(b - i.brake, -12 * dt, 6 * dt); }
    }
    pilot() { // 시험 주행과 경기 뒤 자동 주행
      const p = this.player, T = this.T, o = T.at(p.s + 7 + p.u * .42, T.line[T.w(p.q.i + Math.round((7 + p.u * .42) / T.ds))], {}), a = wrapA(Math.atan2(o.z - p.z, o.x - p.x) - p.h), d = Math.atan(2 * 2.8 * Math.sin(a) / Math.hypot(o.x - p.x, o.z - p.z)), dm = Math.min(.58, 2.8 * 15 / Math.max(p.u * p.u, 1) + .115);
      const v = T.vmax[T.w(p.q.i + 1)] * (this.ended ? .5 : .97); return [clamp(d * 1.5 / dm, -1, 1), p.u < v ? clamp((v - p.u) * .8, .15, 1) : 0, p.u > v + .6 ? clamp((p.u - v) * .35, .1, 1) : 0];
    }
    physics(dt) {
      const p = this.player, T = this.T, L = T.length; this.clock += dt; const go = this.clock >= 0, c = Math.ceil(-this.clock); if (!go && c < this.count && c <= 3) { this.count = c; this.audio.beep(false); } if (go && this.count > 0) { this.count = 0; this.audio.beep(true); }
      this.readInput(dt); const inp = this.in; if (!go) { p.rpm += ((.1 + inp.throttle * .62 + Math.sin(this.time * 40) * .012) - p.rpm) * Math.min(1, dt * 7); }
      else { const n = Math.max(1, Math.round(dt * 240)), h = dt / n; for (let i = 0; i < n; i++) { p.step(inp, h); if (p.hit > .8) { this.audio.hit(clamp(p.hit / 14, .05, 1)); this.shake = Math.max(this.shake, clamp(p.hit / 10, 0, 1)); this.fx.sparks(p, clamp(p.hit / 8, .2, 1)); } if (p.shifted) this.audio.shift(p.shifted > 0); } }
      let ds = p.s - this.ps; if (ds > L / 2) ds -= L; if (ds < -L / 2) ds += L; this.prog += ds; this.ps = p.s;
      const me = this.me || (this.me = {}); me.prog = this.prog; me.lat = p.lat; me.v = p.u; const all = this.all || (this.all = [...this.rivals, me]); for (const r of this.rivals) r.update(dt, go, all, this.prog); if (!this.online) this.contact();
      if (!go) return; this.raceT += dt; if (!this.ended) this.lapT += dt;
      if (!this.online) for (const r of this.rivals) { const n = Math.floor(r.prog / L); if (n > r.laps) { const t = this.raceT - r.mark; r.laps = n; r.mark = this.raceT; if (r.best == null || t < r.best) r.best = t; } if (r.done == null && r.prog >= this.opts.laps * L) r.done = this.raceT; }
      // 결승선을 넘을 때마다 (뒤로 돌아가 다시 넘는 것은 세지 않는다)
      if (!this.ended && this.prog >= this.lap * L) {
        const t = this.lapT - (this.prog - this.lap * L) / Math.max(p.u, 1); this.last = t; const nb = this.best == null || t < this.best; if (nb) this.best = t; let rec = false; if (this.record == null || t < this.record) { rec = true; this.newRec = true; this.record = t; try { if (!this.test) localStorage.setItem(BEST, t); } catch (e) { } }
        this.lapT -= t; if (this.lap >= this.opts.laps) { this.finish(); } else { this.lap++; this.hud.message(rec ? '코스 최고 기록!' : this.lap === this.opts.laps ? '마지막 랩' : nb ? '최고 랩' : '랩 ' + this.lap, 2.4); }
      }
      if (this.ended && this.raceT > this.ended + 5 && (this.mode === 'race' || this.online && this.mode === 'result' && this.raceT > this.resAt + .5)) this.result();
      const dir = Math.cos(wrapA(p.h - Math.atan2(p.q.tz, p.q.tx))); this.wrong = p.u > 4 && dir < -.3 ? this.wrong + dt : 0;
    }
    contact() {
      const p = this.player, L = this.T.length; for (const r of this.rivals) {
        let ds = r.prog - this.prog; ds -= Math.round(ds / L) * L; const dl = r.lat - p.lat, sx = 4.35, sy = 2.02; if (Math.abs(ds) >= sx || Math.abs(dl) >= sy) continue; const th = Math.atan2(p.q.tz, p.q.tx), ox = sx - Math.abs(ds), oy = sy - Math.abs(dl);
        if (oy < ox * .6) { const s = Math.sign(dl) || 1; r.lat += s * oy * .6; const m = -s * oy * .45; p.x += -Math.sin(th) * m; p.z += Math.cos(th) * m; const rel = Math.abs(p.v) + 1; p.v = p.v * .6 - s * .5; p.r -= s * .05; r.lv += s * rel * .7; if (!(r.cd > this.raceT)) { this.audio.hit(clamp(rel / 9, .1, .6)); this.fx.sparks(p, .3); r.cd = this.raceT + .35; } }
        else { const s = Math.sign(ds) || 1, dv = (p.u - r.v) * s; p.x -= Math.cos(th) * s * ox * .5; p.z -= Math.sin(th) * s * ox * .5; r.prog += s * ox * .5; if (dv > 0) { p.u -= s * dv * .62; r.v = Math.max(0, r.v + s * dv * .55); this.audio.hit(clamp(dv / 12, .08, 1)); this.shake = Math.max(this.shake, clamp(dv / 12, 0, 1)); } }
      }
      for (let i = 0; i < 5; i++) for (let j = i + 1; j < 5; j++) { const a = this.rivals[i], b = this.rivals[j], ds = b.prog - a.prog, dl = b.lat - a.lat; if (Math.abs(ds) < 4.5 && Math.abs(dl) < 2.05) { if (Math.abs(ds) > 3.6) { const back = ds > 0 ? a : b; back.v *= .985; back.prog -= (4.5 - Math.abs(ds)) * .3; } else { const o = (2.05 - Math.abs(dl)) * .25 * (Math.sign(dl) || 1); a.lat -= o; b.lat += o; } } }
    }
    rank() { const L = this.T.length * this.opts.laps, k = r => r.done != null ? 1e7 - r.done : r.gone ? -1e9 : r.prog; const mine = this.ended ? 1e7 - this.ended : this.prog; let n = 1; for (const r of this.rivals) if (k(r) > mine) n++; return n; }
    finish() { this.ended = this.online ? this.raceT - this.lapT : this.raceT; this.auto = true; this.pos = this.rank(); this.hud.message(this.pos === 1 ? '우승!' : this.pos + '위로 완주', 4); }
    result() {
      const L = this.T.length * this.opts.laps, again = this.mode === 'result', on = this.online; this.resAt = this.raceT; const rows = this.rivals.map(r => on && r.done == null ? { name: r.name, time: r.gone ? '나감' : '달리는 중', key: r.gone ? 1e9 : 1e8 - r.prog, best: r.best, me: false } : ({ name: r.name, time: r.done != null ? r.done : this.raceT + (L - r.prog) / Math.max(38, r.v), best: r.best, me: false })); rows.push({ name: on ? this.net.name : '나', time: this.ended, best: this.best, me: true }); rows.sort((a, b) => (a.key || a.time) - (b.key || b.time)); rows.forEach((r, i) => r.pos = i + 1);
      this.hud.setResult({ rows, best: this.best, record: !!this.newRec }); if (again) return; this.over = false; if (on) this.net.finished(); this.mode = 'result'; this.hud.show('result');
    }
    camera(dt) {
      const c = this.cam, p = this.player, m = this.pm, cut = this.cut; let fov = 50;
      if (this.mode === 'menu') { this.mt = (this.mt || 0) + dt; const a = p.h + .55 + Math.sin(this.mt * .11) * .55, R = 6.1, y = p.y; c.position.set(p.x + Math.cos(a) * R, y + .95 + .25 * Math.sin(this.mt * .17), p.z + Math.sin(a) * R); const sx = -Math.sin(a), sz = Math.cos(a), o = innerWidth > innerHeight ? 1.35 : 0; c.up.set(0, 1, 0); c.lookAt(p.x + sx * o, y + .5, p.z + sz * o); fov = 40; }
      else {
        const sp = p.speed, vd = sp > 5 && p.u > 0 ? p.h + Math.atan2(p.v, p.u) * .55 : p.h; if (cut) this.cy = vd; this.cy += wrapA(vd - this.cy) * (1 - Math.exp(-dt * 7.5)); this.lax = cut ? 0 : mix(this.lax || 0, p.ax, 1 - Math.exp(-dt * 3.5)); this.shake *= Math.exp(-dt * 5);
        const f = smooth(8, 78, sp), t = this.time, j = (f * .006 + (p.off && sp > 6 ? .022 : 0) + (p.kerb ? .012 : 0) + this.shake * .09), n1 = (Math.sin(t * 61) + Math.sin(t * 37.3)) * .5 * j, n2 = (Math.sin(t * 53 + 2) + Math.sin(t * 44.7)) * .5 * j;
        if (this.camMode < 2) { const far = this.camMode === 1, D = (far ? 7.4 : 5.35) + this.lax * .035 + f * .25, H = far ? 2.5 : 1.88, ca = Math.cos(this.cy), sa = Math.sin(this.cy); c.up.set(0, 1, 0); const gy = p.y + H - p.gf * D * .75; this.camY = cut ? gy : mix(this.camY, gy, 1 - Math.exp(-dt * 11)); c.position.set(p.x - ca * D, this.camY + n1, p.z - sa * D); c.lookAt(p.x + ca * 5, p.y + (far ? 1 : .95) + p.gf * 5 + n2 * .6, p.z + sa * 5); c.rotateZ(clamp(-p.ay * .0011, -.018, .018)); fov = mix(56, 76, f); }
        else { const hood = this.camMode === 2, o = this.ho || (this.ho = new THREE.Vector3()), l = this.hl || (this.hl = new THREE.Vector3()); m.root.updateMatrixWorld(); hood ? o.set(0, 1.06 + n1 * .5, 1.5) : o.set(0, .62 + n1 * .5, 2.5); m.body.localToWorld(o); l.set(0, (hood ? .86 : .5) + n2, 12); m.root.localToWorld(l); c.up.set(0, 1, 0).applyQuaternion(m.root.quaternion).lerp(new THREE.Vector3(0, 1, 0), .5).normalize(); c.position.copy(o); c.lookAt(l); fov = mix(62, 80, f); }
      }
      if (c.aspect < 1.2) fov += 14; this.fov = cut ? fov : mix(this.fov || fov, fov, 1 - Math.exp(-dt * 5)); if (Math.abs(c.fov - this.fov) > .01) { c.fov = this.fov; c.updateProjectionMatrix(); } c.updateMatrixWorld(true);
      // 그림자 영역을 카메라 앞에 맞추고 격자에 고정해 떨림을 막는다
      const A = Q.area, fw = this.fw || (this.fw = new THREE.Vector3()); c.getWorldDirection(fw); fw.y = 0; fw.normalize(); const k = this.mode === 'menu' ? .1 : .72, tx = c.position.x + fw.x * A * k, tz = c.position.z + fw.z * A * k, ty = p.y, s = this.sun, d = SM.sunDir, g = 2 * A / Q.shadow;
      const R = this.sr || (this.sr = new THREE.Vector3().crossVectors(new THREE.Vector3(0, 1, 0), d).normalize()), Up = this.su || (this.su = new THREE.Vector3().crossVectors(d, R)); const a = tx * R.x + ty * R.y + tz * R.z, b = tx * Up.x + ty * Up.y + tz * Up.z, e = tx * d.x + ty * d.y + tz * d.z; const sa = Math.round(a / g) * g, sb = Math.round(b / g) * g; s.target.position.set(0, 0, 0).addScaledVector(R, sa).addScaledVector(Up, sb).addScaledVector(d, e); s.position.copy(s.target.position).addScaledVector(d, 350); s.target.updateMatrixWorld();
    }
    visuals(dt) {
      const p = this.player, m = this.pm, race = this.mode === 'race' || this.mode === 'result'; SM.pose(m, p.x, p.y, p.z, p.h, p.gf, p.gr); m.body.rotation.x = p.pitch; m.body.rotation.z = p.roll; m.body.position.y = race ? Math.sin(this.time * 90) * .0012 : 0; SM.spinWheels(m, (p.wheelspin && p.u < 12 ? p.u + 6 : p.u) * dt * (race ? 1 : 0), this.mode === 'menu' ? .3 : p.steer); m.own.brake.emissiveIntensity = this.in.brake > .05 && race ? 9 : .6; m.body.visible = this.camMode !== 3 || this.mode === 'menu';
      const lit = this.mode === 'race' && this.clock < 0 ? 4 - Math.ceil(-this.clock) : 0; this.world.lamps.forEach((l, i) => l.emissiveIntensity = lit > 0 && i < lit * 2 - 1 ? 14 : 0);
      this.world.cull(this.cam.position); const cp = this.cam.position; if (race) for (const r of this.rivals) r.model.root.visible = !r.stale && Math.hypot(r.x - cp.x, r.z - cp.z) > 2.7;
    }
    frame(now, dt) {
      this.time += dt; this.r.info.reset(); if (this.mode === 'race' || this.mode === 'result') { let left = dt; while (left > 1e-5) { const h = Math.min(left, 1 / 50); this.physics(h); left -= h; } this.fx.update(dt, this.player, this.in, this.clock >= 0); } else if (this.mode === 'menu') this.rivals.forEach(r => r.place(0));
      if (this.mode === 'pause') { this.pipe.render(dt, [this.pm.root.matrixWorld], { blur: false, fade: 1 }); return; }
      if (this.online) for (const r of this.rivals) r.move(dt);
      this.visuals(dt); this.camera(dt); this.pm.root.updateMatrixWorld(true); if (this.online) { this.net.tick(); this.net.tags(); }
      if (Q.reflect) { const v = this.pv || (this.pv = new THREE.Vector3()); v.set(this.player.x, this.player.y + 1.1, this.player.z); const t = this.pipe.updateProbe(v, [this.pm.root, ...this.world.tufts.filter(o => o.visible), ...this.fx.objs]); this.pm.own.paint.envMap = t; this.kit.glass.envMap = null; }
      const bx = this.bx || (this.bx = []); bx[0] = this.pm.root.matrixWorld; if (this.near) for (let i = 0; i < 3; i++) { const r = this.near[i].model.root; r.updateMatrixWorld(); bx[i + 1] = r.matrixWorld; } this.pipe.render(dt, bx, { blur: this.mode !== 'menu', fade: 1, cut: this.cut }); this.cut = false;
      if (this.mode === 'race') this.report(dt); this.sound(dt);
    }
    report() {
      const p = this.player, s = this.st || (this.st = { cars: [] }), L = this.T.length; s.speed = Math.abs(p.u) * 3.6; s.gear = p.gear < 0 ? 'R' : this.clock < 0 ? 'N' : p.gear; s.rpm = p.rpm; s.pos = this.ended ? this.pos : this.rank(); s.total = this.rivals.reduce((n, r) => n + (r.gone && r.done == null ? 0 : 1), 1); s.lap = this.lap; s.laps = this.opts.laps; s.lapTime = this.lapT; s.lastLap = this.last; s.bestLap = this.best; s.raceTime = this.raceT; let a = 1e9, b = 1e9; for (const r of this.rivals) { if (r.gone) continue; const d = r.prog - this.prog; if (d > 0) a = Math.min(a, d); else b = Math.min(b, -d); } const v = Math.max(18, p.u); s.gapAhead = a < 1e8 && this.clock > 0 ? a / v : null; s.gapBehind = b < 1e8 && this.clock > 0 ? b / v : null; s.wrongWay = this.wrong > .8; s.offTrack = p.off; s.countdown = this.clock < 0 ? (this.clock < -3 ? null : Math.ceil(-this.clock)) : this.clock < 1 ? 0 : null;
      this.rivals.forEach((r, i) => { const c = s.cars[i] || (s.cars[i] = {}); c.x = r.x; c.z = r.z; c.color = r.color; c.me = false; }); const me = this.rivals.length, c = s.cars[me] || (s.cars[me] = {}); s.cars.length = me + 1; c.x = p.x; c.z = p.z; c.color = this.opts.color; c.me = true; this.hud.update(s);
    }
    sound(dt) {
      const p = this.player, s = this.sd || (this.sd = { others: [{}, {}, {}] }); s.rpm = p.rpm; s.throttle = this.rv ? .4 : this.in.throttle; s.speed = p.speed; s.slip = p.slip; s.offTrack = p.off; s.onKerb = p.kerb; s.inCar = this.camMode === 2; const n = this.near || (this.near = [...this.rivals, this.void, this.void, this.void].slice(0, Math.max(3, this.rivals.length))); for (const r of n) r.dist = Math.hypot(r.x - p.x, r.z - p.z); n.sort((a, b) => a.dist - b.dist); for (let i = 0; i < 3; i++) { const r = n[i], o = s.others[i], dx = r.x - p.x, dz = r.z - p.z, d = Math.max(1, r.dist), rel = ((Math.cos(r.h) * r.v - Math.cos(p.h) * p.u) * dx + (Math.sin(r.h) * r.v - Math.sin(p.h) * p.u) * dz) / d; o.dist = r.dist; o.pan = clamp((-Math.sin(p.h) * dx + Math.cos(p.h) * dz) / d, -1, 1); o.rpm = r.rpm; o.doppler = clamp(340 / (340 + rel), .8, 1.25); } this.audio.update(s, dt);
    }
  }

  // 이미지를 blob 주소로 다시 받지 않게 해, 보안 규칙이 엄격한 웹 페이지에서도 차 무늬가 보이게 한다
  async function loadCar(L) { const keep = window.createImageBitmap; try { window.createImageBitmap = undefined; return await new L.GLTFLoader().loadAsync('assets/car.glb'); } finally { window.createImageBitmap = keep; } }

  // 나무·풀 사진을 한 장으로 모으고, 투명한 곳에도 잎 색을 깔아 검은 테두리를 막는다
  function atlas(imgs, w, h, fill) {
    const c = document.createElement('canvas'); c.width = w * imgs.length; c.height = h; const x = c.getContext('2d', { willReadFrequently: true }); x.imageSmoothingQuality = 'high'; imgs.forEach((m, i) => x.drawImage(m, i * w, 0, w, h)); const d = x.getImageData(0, 0, c.width, h).data; for (let i = 0; i < d.length; i += 4) if (d[i + 3] < 40) { const k = d[i + 3] / 40; for (let j = 0; j < 3; j++) d[i + j] = mix(fill[j], d[i + j], k); }
    const t = new THREE.DataTexture(new Uint8Array(d.buffer), c.width, h); t.flipY = true; t.colorSpace = THREE.SRGBColorSpace; t.generateMipmaps = true; t.minFilter = THREE.LinearMipmapLinearFilter; t.magFilter = THREE.LinearFilter; t.anisotropy = 4; t.needsUpdate = true; return t;
  }

  // ───────── 연기, 먼지, 불꽃, 바퀴 자국 ─────────
  class Effects {
    constructor(S, T, Q) {
      this.T = T; const n = this.n = Q.low ? 120 : 320, g = new THREE.BufferGeometry(); this.p = new Float32Array(n * 3); this.a = new Float32Array(n * 4); this.v = Array.from({ length: n }, () => ({ life: 0 })); this.i = 0; g.setAttribute('position', new THREE.BufferAttribute(this.p, 3)); g.setAttribute('a', new THREE.BufferAttribute(this.a, 4));
      this.pts = new THREE.Points(g, new THREE.ShaderMaterial({ transparent: true, depthWrite: false, uniforms: { sd: { value: SM.sunDir } }, vertexShader: 'attribute vec4 a; varying vec4 vA; void main(){ vA=a; vec4 m=modelViewMatrix*vec4(position,1.); gl_Position=projectionMatrix*m; gl_PointSize=min(900.,a.y*projectionMatrix[1][1]*700./max(.3,-m.z)); if(a.x<=0.) gl_Position=vec4(2.,2.,2.,1.); }', fragmentShader: 'varying vec4 vA; float h(vec2 p){return fract(sin(dot(p,vec2(12.9,78.2)))*43758.5);} float n(vec2 p){vec2 i=floor(p),f=fract(p);f=f*f*(3.-2.*f);return mix(mix(h(i),h(i+vec2(1,0)),f.x),mix(h(i+vec2(0,1)),h(i+vec2(1,1)),f.x),f.y);} void main(){ vec2 q=gl_PointCoord-.5; float r=length(q)*2.; if(vA.z>1.5){ gl_FragColor=vec4(vec3(9.,4.2,1.2)*vA.x,smoothstep(1.,.2,r)); return; } float k=n(q*5.+vA.w*40.)*.6+n(q*11.+vA.w*17.)*.4; float al=smoothstep(1.,.1,r)*vA.x*(.35+k); vec3 c=mix(vec3(.78,.74,.7),vec3(.46,.37,.26),vA.z)*(.75+.5*(.5-q.y)); gl_FragColor=vec4(c,al); }' })); this.pts.frustumCulled = false; this.pts.renderOrder = 5; S.add(this.pts);
      const m = this.m = Q.low ? 500 : 1600, sg = new THREE.BufferGeometry(); this.sp = new Float32Array(m * 12); this.sa = new Float32Array(m * 4); const ix = []; for (let i = 0; i < m; i++) { const b = i * 4; ix.push(b, b + 2, b + 1, b + 1, b + 2, b + 3); } sg.setAttribute('position', new THREE.BufferAttribute(this.sp, 3)); sg.setAttribute('al', new THREE.BufferAttribute(this.sa, 1)); sg.setIndex(ix);
      this.sk = new THREE.Mesh(sg, new THREE.ShaderMaterial({ transparent: true, depthWrite: false, side: THREE.DoubleSide, polygonOffset: true, polygonOffsetFactor: -2, polygonOffsetUnits: -2, vertexShader: 'attribute float al; varying float v; void main(){ v=al; gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.); }', fragmentShader: 'varying float v; void main(){ gl_FragColor=vec4(.012,.012,.013,v); }' })); this.sk.frustumCulled = false; this.sk.renderOrder = 1; S.add(this.sk); this.si = 0; this.tr = [null, null]; this.objs = [this.pts, this.sk];
    }
    clear() { this.v.forEach(p => p.life = 0); this.a.fill(0); this.sa.fill(0); this.sk.geometry.attributes.al.needsUpdate = true; this.tr = [null, null]; }
    emit(x, y, z, vx, vy, vz, size, grow, life, al, kind) { const i = this.i = (this.i + 1) % this.n; Object.assign(this.v[i], { x, y, z, vx, vy, vz, size, grow, life, max: life, al, kind, seed: Math.random() }); }
    sparks(p, k) { const sd = Math.sign(p.lat) || 1, rx = -Math.sin(p.h) * sd, rz = Math.cos(p.h) * sd, c = Math.cos(p.h), s = Math.sin(p.h); for (let i = 0; i < 14 * k; i++) { const f = (Math.random() - .3) * 3; this.emit(p.x + rx * 1.1 + c * f, p.y + .35 + Math.random() * .3, p.z + rz * 1.1 + s * f, c * p.u * .6 - rx * Math.random() * 4 + (Math.random() - .5) * 4, 1 + Math.random() * 3.5, s * p.u * .6 - rz * Math.random() * 4 + (Math.random() - .5) * 4, .035, 0, .25 + Math.random() * .45, 1, 2); } }
    update(dt, p, inp, go) {
      const c = Math.cos(p.h), s = Math.sin(p.h), wx = (f, l) => p.x + c * f - s * l, wz = (f, l) => p.z + s * f + c * l, sm = go ? p.rs : 0;
      const vx = p.u * c - p.v * s, vz = p.u * s + p.v * c; this.acc = (this.acc || 0) + dt * (p.off && p.speed > 6 ? 46 : sm > .35 ? 55 * sm : 0); while (this.acc > 1) { this.acc--; const l = Math.random() < .5 ? -.95 : .95, x = wx(-1.45, l), z = wz(-1.45, l), d = p.off ? .9 : 0; this.emit(x, p.y + .18, z, vx * .28 + (Math.random() - .5) * 1.6, .5 + Math.random() * .9, vz * .28 + (Math.random() - .5) * 1.6, .5, d ? 2.4 : 2.1, d ? 1 : 1.5, d ? .28 : .24 * sm, d); }
      for (let i = 0; i < this.n; i++) { const q = this.v[i]; if (q.life <= 0) { this.a[i * 4] = 0; continue; } q.life -= dt; const k = Math.max(0, q.life / q.max); if (q.kind === 2) { q.vy -= 9.8 * dt; if (q.y < p.y + .02) q.vy = Math.abs(q.vy) * .4; } else { const dr = Math.exp(-dt * 1.7); q.vx *= dr; q.vz *= dr; } q.x += q.vx * dt; q.y += q.vy * dt; q.z += q.vz * dt; q.size += q.grow * dt; this.p.set([q.x, q.y, q.z], i * 3); this.a[i * 4] = q.kind === 2 ? k : q.al * k * Math.min(1, (1 - k) * 9); this.a[i * 4 + 1] = q.size; this.a[i * 4 + 2] = q.kind; this.a[i * 4 + 3] = q.seed; } const at = this.pts.geometry.attributes; at.position.needsUpdate = at.a.needsUpdate = true;
      const al = go && !p.off ? clamp((sm - .2) * 1.1, 0, .72) : 0; let ch = false; for (let w = 0; w < 2; w++) { const l = w ? .95 : -.95, x = wx(-1.45, l), z = wz(-1.45, l), t = this.tr[w]; if (al <= 0) { this.tr[w] = null; continue; } const y = p.y + l * p.gr - 1.45 * p.gf + .022; if (!t) { this.tr[w] = [x, y, z, 0]; continue; } const dx = x - t[0], dz = z - t[2], d = Math.hypot(dx, dz); if (d < .35) continue; if (d < 6) { const i = this.si = (this.si + 1) % this.m, nx = -dz / d * .14, nz = dx / d * .14; this.sp.set([t[0] - nx, t[1], t[2] - nz, t[0] + nx, t[1], t[2] + nz, x - nx, y, z - nz, x + nx, y, z + nz], i * 12); this.sa.set([t[3], t[3], al, al], i * 4); ch = true; } this.tr[w] = [x, y, z, al]; } if (ch) { const g = this.sk.geometry.attributes; g.position.needsUpdate = g.al.needsUpdate = true; }
    }
  }

  SM.boot = async function () {
    const g = SM.game = new Game(); g.test = qs.get('test'); if (g.test) g.hold = true;
    try { await g.load(); g.net = new SM.Net(g); let go = false; try { go = sessionStorage.getItem('solmaru_go'); sessionStorage.removeItem('solmaru_go'); } catch (e) { } document.title = '솔마루 GT'; SM.ready = true; if (go) g.start(readOpts()); }
    catch (e) { console.error(e); SM.error = e.stack || String(e); const b = $('fail'); b.hidden = false; b.querySelector('p').textContent = /WebGL/i.test(e.message) ? '이 브라우저에서 3D 그래픽(WebGL 2)을 켤 수 없어요.' : '불러오지 못한 파일이 있어요. 인터넷 연결을 확인하고 새로 고쳐 주세요.'; }
  };
  // 시험용: 화면을 그리지 않고 경기만 빠르게 돌린다
  SM.run = function (sec, draw) { const g = SM.game, h = 1 / 60; for (let t = 0; t < sec; t += h) { g.time += h; if (g.mode === 'race' || g.mode === 'result') { g.physics(h); g.fx.update(h, g.player, g.in, g.clock >= 0); } } if (draw !== false) { g.cut = true; for (let i = 0; i < 9; i++) g.frame(0, 1 / 60); } };
})();
