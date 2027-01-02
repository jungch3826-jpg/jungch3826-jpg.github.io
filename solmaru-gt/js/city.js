// 원주 기업도시 시가지: 지도 데이터로 길, 보도, 건물, 가로수, 시설물을 세운다
window.SM = window.SM || {};
(function () {
  'use strict';
  const { clamp, smooth, mix, rng, hash, vnoise } = SM.util, SIZE = 3400, X0 = -SIZE / 2;
  const canvas = (w, h) => { const c = document.createElement('canvas'); c.width = w; c.height = h; return c; };
  const PAVE = `vec2 bq=vec2(p.x*3.3+.5*mod(floor(p.y*6.6),2.),p.y*6.6), bf=abs(fract(bq)-.5), bw=fwidth(bq); float jn=max(smoothstep(.44,.49,bf.x),smoothstep(.42,.48,bf.y))*(1.-smoothstep(.25,.9,max(bw.x,bw.y))); float bv=fract(sin(dot(floor(bq),vec2(12.99,78.23)))*4375.5);
    vec3 cp=mix(vec3(.3,.285,.265),vec3(.37,.3,.25),smoothstep(.45,.6,n1))*(.82+.3*mix(bv,.5,smoothstep(.2,.8,max(bw.x,bw.y))))*(.72+.5*n3); cp*=1.-.45*jn;`;
  SM.cityGround = {
    pars: ' uniform sampler2D uK,uA; uniform vec3 uM;',
    main: `
      { vec4 mk=texture2D(uK,(p-uM.xy)*uM.z); float ma=smoothstep(.42,.58,mk.r), mp=smoothstep(.42,.58,mk.g);
        c=mix(cg*vec3(.95,.92,.9),cf,mk.b); m=mix(tx(uGN,p*.42).rgb,tx(uFN,p*.36).rgb,mk.b);
        vec3 ca=tx(uA,p*.45).rgb; float la=dot(ca,vec3(.33)); ca=(mix(vec3(la),ca,.55)*1.55+.012)*(.66+.55*n1);
        ${PAVE}
        c=mix(c,cp,mp); c=mix(c,ca,ma); diffuseColor.rgb=c; float hd=max(ma,mp); gN=normalize(mix(wnrm(N0,m,1.2),N0,hd*.9)); gR=mix(.94,.8,hd); }`
  };

  // 땅 그림(빨강=아스팔트, 초록=보도블록, 파랑=숲)과 빈 땅에 세울 상가 자리
  SM.cityMask = function (T, Q) {
    const D = T.city, n = Q.small ? 2048 : 4096, N = T.N;
    const line = (g, s, p, close) => { g.beginPath(); for (let i = 0; i < p.length; i += 2) g.lineTo((p[i] - X0) * s, (p[i + 1] - X0) * s); if (close) g.closePath(); };
    const along = lat => { const p = []; for (let i = 0; i <= N; i++) { const j = i % N; p.push(T.x[j] - T.tz[j] * lat, T.z[j] + T.tx[j] * lat); } return p; }, mid = along(-7);
    const c2 = canvas(1700, 1700), g2 = c2.getContext('2d', { willReadFrequently: true }), s2 = 1700 / SIZE; g2.lineJoin = g2.lineCap = 'round'; g2.fillStyle = '#000'; g2.fillRect(0, 0, 1700, 1700); g2.fillStyle = g2.strokeStyle = '#fff';
    for (const a of D.a) if (a.k !== 'i') { line(g2, s2, a.p, 1); g2.fill(); } for (const b of D.b) { line(g2, s2, b.p, 1); g2.fill(); g2.lineWidth = 14 * s2; g2.stroke(); } for (const r of D.r) { line(g2, s2, r.p); g2.lineWidth = (r.w + 9) * s2; g2.stroke(); } line(g2, s2, mid); g2.lineWidth = 42 * s2; g2.stroke();
    const occ = g2.getImageData(0, 0, 1700, 1700).data, busy = (x, z) => { const a = Math.round((x - X0) * s2), b = Math.round((z - X0) * s2); return a < 1 || b < 1 || a > 1698 || b > 1698 || occ[(b * 1700 + a) * 4] > 90; };
    const extra = [], o = {};
    for (const sd of [1, -1]) for (const row of [0, 30]) for (let s = 0; s < T.length; s += 5) {
      const q = Math.floor(s), W = 17 + hash(q, sd + 3) * 15, dp = 14 + hash(q, sd + 8) * 6, lat = sd * ((sd > 0 ? 16.5 : 29.5) + row + dp / 2); T.at(s, lat, o); if (Math.abs(T.k[o.i]) > .012) continue; let ok = true;
      for (let a = -1; a <= 1 && ok; a += .5) for (let b = -1; b <= 1; b += .5) { const u = a * W / 2, v = b * dp / 2; if (busy(o.x + o.tx * u - o.tz * v, o.z + o.tz * u + o.tx * v)) { ok = false; break; } }
      if (ok && extra.some(e => Math.hypot(e.x - o.x, e.z - o.z) < (e.W + W) / 2 + 4)) ok = false; if (!ok) continue;
      const P = [[-1, -1], [1, -1], [1, 1], [-1, 1]].map(([a, b]) => [o.x + o.tx * a * W / 2 - o.tz * b * dp / 2, o.z + o.tz * a * W / 2 + o.tx * b * dp / 2]).flat(); extra.push({ x: o.x, z: o.z, W, p: P, l: 3 + Math.floor(hash(q, 5) * 5), k: 'shop', n: '' });
    }
    const c = canvas(n, n), g = c.getContext('2d', { willReadFrequently: false }), s = n / SIZE; g.lineJoin = g.lineCap = 'round'; g.fillStyle = '#000'; g.fillRect(0, 0, n, n);
    const fill = (p, col) => { line(g, s, p, 1); g.fillStyle = col; g.fill(); }, stroke = (p, w, col, cl) => { line(g, s, p, cl); g.strokeStyle = col; g.lineWidth = w * s; g.stroke(); };
    for (const a of D.a) if (a.k === 'f') fill(a.p, '#00f'); for (const a of D.a) if (a.k === 'i') fill(a.p, '#0f0');
    for (const b of [...D.b, ...extra]) { stroke(b.p, b.k === 'apartments' ? 11 : 16, '#0f0', 1); fill(b.p, '#0f0'); }
    for (const r of D.r) stroke(r.p, r.w + (r.w > 8 ? 8 : 3), '#0f0'); stroke(mid, 40, '#0f0'); for (const r of D.r) stroke(r.p, r.w, '#f00'); stroke(mid, 32, '#f00');
    const mask = new THREE.CanvasTexture(c); mask.flipY = false; mask.colorSpace = THREE.NoColorSpace; mask.anisotropy = 8;
    const c3 = canvas(1700, 1700), g3 = c3.getContext('2d', { willReadFrequently: true }); g3.drawImage(c, 0, 0, 1700, 1700); const cl = g3.getImageData(0, 0, 1700, 1700).data;
    const t = canvas(2048, 160), x = t.getContext('2d'); x.fillStyle = '#0d1420'; x.fillRect(0, 0, 2048, 160); x.fillStyle = '#e5261f'; x.fillRect(0, 148, 2048, 12); x.fillStyle = '#fff'; x.textAlign = 'center'; x.textBaseline = 'middle'; x.font = '800 104px "Malgun Gothic",sans-serif'; x.fillText('원주 기업도시 시가지 서킷', 1024, 76); const title = new THREE.CanvasTexture(t); title.colorSpace = THREE.SRGBColorSpace; title.anisotropy = 8;
    return { mask, rect: new THREE.Vector3(X0, X0, 1 / SIZE), extra, title, busy, cls: (px, pz) => { const a = Math.round((px - X0) * s2), b = Math.round((pz - X0) * s2); if (a < 0 || b < 0 || a >= 1700 || b >= 1700) return ''; const i = (b * 1700 + a) * 4; return cl[i] > 90 ? 'r' : cl[i + 1] > 90 ? 'p' : cl[i + 2] > 90 ? 'f' : 'g'; } };
  };

  SM.buildCity = function (E) {
    const { T, C, tex, Q, group, add, place, box, patch, billboards, noise, roadMat, steel, dark, conc } = E, D = T.city, { N, w } = T, L = T.length, ds = T.ds, merge = THREE.addons.mergeGeometries, q = {}, o = {};
    const ss = i => i * ds > L / 2 ? i * ds - L : i * ds, wallOf = sd => sd < 0 ? T.wallL : T.wallR, jun = (i, lat) => (lat < 0 ? T.junL : T.junR)[w(i)];
    const nameAt = i => { const j = (i + T.shift) % N; let r = ''; for (const [a, b] of D.nm) { if (a > j) break; if (b) r = b; } return r; };
    // 단면을 코스 따라 늘인다. prof(i) = [[옆 거리, 높이], ...]
    function sweep(prof, keep, mat, opt = {}) {
      const P = [], A = [], U = [], I = []; for (let i = 0; i < N; i++) { const j = w(i + 1); if (!keep(i) || !keep(j)) continue; const a = prof(i), b = prof(j); for (let k = 0; k < a.length - 1; k++) { const v = P.length / 3; for (const [m, r, e] of [[i, a, 0], [j, b, 1]]) for (const c of [k, k + 1]) { const [lat, h] = r[c]; P.push(T.x[m] - T.tz[m] * lat, T.y[m] + h - (opt.flat ? 0 : .05), T.z[m] + T.tx[m] * lat); A.push(lat, (i + e) * ds, opt.third == null ? h : opt.third); U.push((i + e) * ds * (opt.us || 1), r[c][2] == null ? h : r[c][2]); } I.push(v, v + 2, v + 1, v + 1, v + 2, v + 3); } }
      const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(P, 3)); g.setAttribute('aR', new THREE.Float32BufferAttribute(A, 3)); g.setAttribute('uv', new THREE.Float32BufferAttribute(U, 2)); g.setIndex(I); g.computeVertexNormals(); if (opt.up) { const nn = g.attributes.normal; let s = 0; for (let i = 0; i < nn.count; i += 5) s += nn.getY(i); if (s < 0) { for (let i = 0; i < I.length; i += 3) { const t = I[i]; I[i] = I[i + 1]; I[i + 1] = t; } g.setIndex(I); g.computeVertexNormals(); } } return add(g, mat, opt.cast);
    }
    const wp = { pars: 'attribute vec3 aR; varying vec3 vW, vR; varying vec3 vGN;', main: 'vW=(modelMatrix*vec4(transformed,1.)).xyz; vR=aR; vGN=normal;' };
    const walk = patch(new THREE.MeshStandardMaterial({ roughness: .86, side: THREE.DoubleSide }), { uNoise: noise }, wp, { pars: 'varying vec3 vW, vR, vGN; uniform sampler2D uNoise;', color_fragment: `vec2 p=vW.xz; float n1=texture2D(uNoise,p*.011).r,n3=texture2D(uNoise,p*.09).r; ${PAVE} float al=abs(vR.x), curb=1.-step(.5,abs(normalize(vGN).y)); curb=max(curb,1.-smoothstep(.16,.18,min(abs(al-9.),abs(al-23.2)))); vec3 cc=vec3(.42,.41,.39)*(.7+.5*n3)*(1.-.5*step(fract(vR.y),.02)); float yb=step(abs(min(abs(al-10.9),abs(al-25.4))),.16); cp=mix(cp,vec3(.62,.43,.07)*(.7+.5*n3),yb); diffuseColor.rgb=mix(cp,cc,curb);` }, 'walk');
    const cMat = patch(new THREE.MeshStandardMaterial({ roughness: .88, side: THREE.DoubleSide }), { uNoise: noise }, wp, { pars: 'varying vec3 vW, vR, vGN; uniform sampler2D uNoise;', color_fragment: `float a1=texture2D(uNoise,vec2(vR.y*.11,vR.z*.4)).r,a2=texture2D(uNoise,vec2(vR.y*.6,vR.z*.05)).r; float jt=mod(vR.y,4.); diffuseColor.rgb=vec3(.47,.46,.43)*(.6+.4*a1+.3*a2)*(1.-.75*step(jt,.05))*mix(.55,1.,smoothstep(0.,.3,vR.z)); float rb=step(.5,fract(vR.y/16.))*step(.6,vR.z); diffuseColor.rgb=mix(diffuseColor.rgb,vec3(.5,.06,.04)*(.7+.5*a1),rb*.85);` }, 'barr');

    // ── 반대편 차로, 분리대, 보도, 방호벽
    const near = i => Math.abs(ss(i)) < 125, kl = i => !T.junL[i], kr = i => !T.junR[i];
    { const m = roadMat.clone(); m.onBeforeCompile = roadMat.onBeforeCompile; m.customProgramCacheKey = roadMat.customProgramCacheKey; m.polygonOffset = true; m.polygonOffsetFactor = m.polygonOffsetUnits = -2; const g = sweep(() => [[-22.9, .035], [-17.2, .035], [-11.4, .035]], kl, m, { third: 99, up: true }), a = g.geometry.attributes.aR; for (let i = 0; i < a.count; i++) a.setX(i, a.getX(i) + 17.15); }
    sweep(() => [[13.2, -.1], [13.2, .16], [9, .16], [9, -.05]], kr, walk, { up: true }); sweep(() => [[-27, -.1], [-27, .16], [-23.2, .16], [-23.2, -.05]], kl, walk, { up: true });
    sweep(() => [[-11.2, -.05], [-11.2, .2], [-9.1, .2], [-9.1, -.05]], kl, conc, { up: true });
    { const h = tex.hedge; h.wrapS = THREE.RepeatWrapping; h.wrapT = THREE.ClampToEdgeWrapping; const m = new THREE.MeshStandardMaterial({ map: h, alphaTest: .5, roughness: 1, side: THREE.DoubleSide, color: 0xb9c4a4 }); const hh = .95, v = .5; for (const l of [-9.45, -10.85]) sweep(() => [[l, .15, .02], [l, .15 + hh, v]], kl, m, { us: 1 / 5.6, cast: l < -10 }); sweep(() => [[-10.85, .96, .08], [-9.45, .96, .46]], kl, m, { us: 1 / 5.6, up: true }); }
    for (const sd of [-1, 1]) sweep(i => { const b = wallOf(sd)[i]; return [[0, 0], [.06, .12], [.2, .4], [.26, .97], [.44, .97], [.5, .4], [.7, 0]].map(([a, h]) => [(b + a) * sd, h]); }, () => true, cMat, { cast: true });
    { // 안전 철망: 출발 구간과 큰 모퉁이 바깥
      const c = document.createElement('canvas'); c.width = c.height = 64; const x = c.getContext('2d'); x.strokeStyle = '#8b9094'; x.lineWidth = 5; for (const k of [-64, 0, 64]) { x.beginPath(); x.moveTo(k, 0); x.lineTo(k + 64, 64); x.moveTo(k + 64, 0); x.lineTo(k, 64); x.stroke(); } const t = new THREE.CanvasTexture(c); t.wrapS = t.wrapT = THREE.RepeatWrapping; t.colorSpace = THREE.SRGBColorSpace; t.anisotropy = 8;
      const m = new THREE.MeshStandardMaterial({ map: t, transparent: true, depthWrite: false, side: THREE.DoubleSide, roughness: .6, metalness: .4 }), posts = [];
      for (const sd of [-1, 1]) { const on = new Uint8Array(N); for (let i = 0; i < N; i++) if ((sd < 0 && Math.abs(ss(i)) < 110) || (sd < 0 ? T.tireL : T.tireR)[i] > .5) for (let j = -6; j <= 6; j++) on[w(i + j)] = 1; sweep(i => { const b = (wallOf(sd)[i] + .36) * sd; return [[b, .95, 0], [b, 3.5, 22]]; }, i => on[i], m, { us: 8.6 }); for (let i = 0; i < N; i++) if (on[i]) posts.push([i, (wallOf(sd)[i] + .42) * sd]); }
      const im = new THREE.InstancedMesh(new THREE.BoxGeometry(.07, 2.7, .07), steel, posts.length), M = new THREE.Matrix4(); posts.forEach(([i, l], k) => { M.makeTranslation(T.x[i] - T.tz[i] * l, T.y[i] + 2.2, T.z[i] + T.tx[i] * l); im.setMatrixAt(k, M); }); im.castShadow = true; group.add(im);
    }

    // ── 건물
    const buf = {}, B = k => buf[k] || (buf[k] = { p: [], n: [], u: [], c: [], i: [] });
    const quad = (k, a, b, y0, y1, nx, nz, u0, u1, v0, v1, c) => { const f = B(k), v = f.p.length / 3; f.p.push(a[0], y0, a[1], b[0], y0, b[1], b[0], y1, b[1], a[0], y1, a[1]); for (let i = 0; i < 4; i++) { f.n.push(nx, 0, nz); f.c.push(...c); } f.u.push(u0, v0, u1, v0, u1, v1, u0, v1); f.i.push(v, v + 1, v + 2, v, v + 2, v + 3); };
    const TILE = { apt_a: 17.4, apt_b: 17.4, office: 15.2, shops: 12 }, nums = [], R = rng(91);
    // 지도에 층수가 없는 주거 단지 안 건물은 아파트로 본다
    const homes = D.a.filter(a => a.k === 'h').map(a => a.p), inside = (p, x, z) => { let r = false; for (let i = 0, j = p.length - 2; i < p.length; j = i, i += 2) if ((p[i + 1] > z) !== (p[j + 1] > z) && x < (p[j] - p[i]) * (z - p[i + 1]) / (p[j + 1] - p[i + 1]) + p[i]) r = !r; return r; };
    function building(b, id) {
      let p = []; for (let i = 0; i < b.p.length; i += 2) p.push([b.p[i], b.p[i + 1]]); if (p.length < 3) return; let A = 0, cx = 0, cz = 0; p.forEach((a, i) => { const c = p[(i + 1) % p.length]; A += a[0] * c[1] - c[0] * a[1]; cx += a[0] / p.length; cz += a[1] / p.length; }); if (A < 0) p.reverse(); A = Math.abs(A / 2); if (A < 25) return;
      // 도로 폭에 걸리면 바깥으로 민다
      let push = 0, pi = 0; for (const a of p) { T.locate(a[0], a[1], -1, q); if (q.d > 60) continue; const d = (q.lat < 0 ? 28 : 14.2) - q.d; if (d > Math.abs(push)) { push = d * (Math.sign(q.lat) || 1); pi = q.i; } } if (Math.abs(push) > 16) return; if (push) { p = p.map(a => [a[0] - T.tz[pi] * push, a[1] + T.tx[pi] * push]); cx -= T.tz[pi] * push; cz += T.tx[pi] * push; }
      const h1 = hash(id, 7), home = b.k === 'yes' && homes.some(h => inside(h, cx, cz)), apt = b.k === 'apartments' || home && A > 260 && A < 2600, shop = b.k === 'shop' || b.k === 'commercial', low = /school|kinder|sports|roof/.test(b.k), big = A > 1800 && !apt;
      const lv = b.l || (apt ? 24 + Math.floor(h1 * 5) : shop ? 4 + Math.floor(h1 * 4) : low ? 3 : big ? 2 + Math.floor(h1 * 2) : 3 + Math.floor(h1 * 3)), H = lv * (apt ? 2.9 : shop ? 4 : big ? 5.2 : 3.8), key = apt ? (Math.floor(hash(Math.round(cx / 260), Math.round(cz / 260)) * 2) ? 'apt_a' : 'apt_b') : shop ? 'shops' : 'office';
      let y = 1e9, yb = 1e9; for (const a of p) { const g = T.ground(a[0], a[1], T.locate(a[0], a[1], -1, q)); yb = Math.min(yb, g); y = y > 1e8 ? g : Math.max(y, g); } const bot = yb - 1.5, top = y + H, tl = TILE[key], warm = .84 + h1 * .2, tint = apt ? [warm, warm * .985, warm * .95] : [warm, warm * (.94 + .06 * hash(id, 2)), warm * (.9 + .1 * hash(id, 3))], plain = apt ? (key === 'apt_a' ? [.6, .59, .565] : [.52, .46, .385]) : [.4 * warm, .385 * warm, .36 * warm];
      let num = null; for (let i = 0; i < p.length; i++) {
        const a = p[i], c = p[(i + 1) % p.length], dx = c[0] - a[0], dz = c[1] - a[1], l = Math.hypot(dx, dz); if (l < .3) continue; const nx = dz / l, nz = -dx / l;
        if (apt && (l < 6.5 || l < 13.5 && hash(id, i + 20) > .4) || l < 3) { const s2 = key === 'apt_a' ? [.24, .3, .38] : [.27, .23, .2]; quad('plain', a, c, bot, y + H * .82, nx, nz, 0, l, 0, 1, plain); quad('plain', a, c, y + H * .82, top + 1.1, nx, nz, 0, l, 0, 1, s2); if (apt && l > 6 && (!num || l > num.l)) num = { a, c, l, nx, nz }; }
        else if (shop) { const rep = Math.max(1, Math.round(l / tl)), n8 = Math.max(1, Math.round(l / 8)); quad('front', a, c, y, y + 4.4, nx, nz, 0, n8, 0, 1, [1, 1, 1]); quad('plain', a, c, bot, y, nx, nz, 0, 1, 0, 1, plain); quad(key, a, c, y + 4.4, top, nx, nz, 0, rep, 0, (H - 4.4) / tl, tint); quad('plain', a, c, top, top + 1.1, nx, nz, 0, l, 0, 1, plain); }
        else { const rep = apt ? Math.max(.25, Math.round(l / tl * 4) / 4) : Math.max(1 / 6, Math.round(l / tl * 6) / 6); quad('plain', a, c, bot, y, nx, nz, 0, 1, 0, 1, plain); quad(key, a, c, y, top, nx, nz, 0, rep, 0, H / tl, tint); quad('plain', a, c, top, top + 1.1, nx, nz, 0, l, 0, 1, plain); }
      }
      const f = B('roof'), v = f.p.length / 3, pts = p.map(a => new THREE.Vector2(a[0], a[1])); for (const a of p) { f.p.push(a[0], top, a[1]); f.n.push(0, 1, 0); f.c.push(.3, .31, .3); f.u.push(0, 0); } let bt = null, ba = 0; for (const t of THREE.ShapeUtils.triangulateShape(pts, [])) { f.i.push(v + t[0], v + t[2], v + t[1]); const [a, c, d] = t.map(i => p[i]), ar = Math.abs((c[0] - a[0]) * (d[1] - a[1]) - (d[0] - a[0]) * (c[1] - a[1])); if (ar > ba) { ba = ar; bt = [(a[0] + c[0] + d[0]) / 3, (a[1] + c[1] + d[1]) / 3]; } }
      if (bt && ba > 60) { const e = p[0], g = p[1], l = Math.hypot(g[0] - e[0], g[1] - e[1]) || 1, ux = (g[0] - e[0]) / l, uz = (g[1] - e[1]) / l, r = apt ? 2.6 : 2, hh = apt ? 5 : 3, k = [[-1, -1], [1, -1], [1, 1], [-1, 1]].map(([m, n]) => [bt[0] + ux * m * r - uz * n * r, bt[1] + uz * m * r + ux * n * r]); k.forEach((a, i) => { const c = k[(i + 1) % 4], s = Math.hypot(c[0] - a[0], c[1] - a[1]); quad('plain', a, c, top, top + hh, (c[1] - a[1]) / s, -(c[0] - a[0]) / s, 0, 1, 0, 1, plain); }); const v2 = f.p.length / 3; for (const a of k) { f.p.push(a[0], top + hh, a[1]); f.n.push(0, 1, 0); f.c.push(.3, .31, .3); f.u.push(0, 0); } f.i.push(v2, v2 + 2, v2 + 1, v2, v2 + 3, v2 + 2); }
      if (num && /^\d{3,4}/.test(b.n) && nums.length < 64) nums.push(Object.assign(num, { t: parseInt(b.n), y: y + H * .82 }));
    }
    D.b.forEach((b, i) => building(b, i)); C.extra.forEach((b, i) => building(b, 1000 + i));
    const glassy = (map, tile) => { if (tile) { map.wrapS = map.wrapT = THREE.RepeatWrapping; } return patch(new THREE.MeshStandardMaterial({ map, vertexColors: true, side: THREE.DoubleSide }), {}, { pars: '', main: '' }, { pars: '', roughnessmap_fragment: 'float gl=1.-smoothstep(.1,.3,dot(texture2D(map,vMapUv).rgb,vec3(.33))); float roughnessFactor=mix(.86,.5,gl); diffuseColor.rgb*=mix(1.,.62,gl);', metalnessmap_fragment: 'float metalnessFactor=.06*gl;' }, 'glassy'); };
    const plainM = patch(new THREE.MeshStandardMaterial({ vertexColors: true, roughness: .9, side: THREE.DoubleSide }), { uNoise: noise }, { pars: 'varying vec3 vW;', main: 'vW=(modelMatrix*vec4(transformed,1.)).xyz;' }, { pars: 'varying vec3 vW; uniform sampler2D uNoise;', color_fragment: '#include <color_fragment>\n float a1=texture2D(uNoise,vec2((vW.x+vW.z)*.05,vW.y*.012)).r; diffuseColor.rgb*=.8+.35*a1; float fl=fract(vW.y/2.9); diffuseColor.rgb*=1.-.14*step(fl,.02)*(1.-smoothstep(.01,.05,fwidth(vW.y/2.9)));' }, 'plainC');
    for (const k in buf) { const f = buf[k], g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(f.p, 3)); g.setAttribute('normal', new THREE.Float32BufferAttribute(f.n, 3)); g.setAttribute('uv', new THREE.Float32BufferAttribute(f.u, 2)); g.setAttribute('color', new THREE.Float32BufferAttribute(f.c, 3)); g.setIndex(f.i); add(g, k === 'plain' || k === 'roof' ? plainM : glassy(k === 'front' ? tex.storefront : tex[k], true), true); }
    if (nums.length) { // 아파트 동 번호
      const c = canvas(1024, 1024), x = c.getContext('2d'); x.fillStyle = '#f3f1ea'; x.textAlign = 'center'; x.textBaseline = 'middle'; x.font = '800 78px "Malgun Gothic",sans-serif'; const P = [], U = [], I = []; nums.forEach((n, i) => { const a = i % 4, b = i >> 2; x.fillText(n.t, a * 256 + 128, b * 64 + 34, 240); const wd = Math.min(n.l * .8, 7), h = wd / 4, mx = (n.a[0] + n.c[0]) / 2 + n.nx * .12, mz = (n.a[1] + n.c[1]) / 2 + n.nz * .12, ux = (n.c[0] - n.a[0]) / n.l * wd / 2, uz = (n.c[1] - n.a[1]) / n.l * wd / 2, v = P.length / 3, y0 = n.y + 3; P.push(mx - ux, y0, mz - uz, mx + ux, y0, mz + uz, mx + ux, y0 + h, mz + uz, mx - ux, y0 + h, mz - uz); const u0 = a / 4, u1 = u0 + .25, v1 = 1 - b / 16, v0 = v1 - 1 / 16; U.push(u1, v0, u0, v0, u0, v1, u1, v1); I.push(v, v + 1, v + 2, v, v + 2, v + 3); });
      const t = new THREE.CanvasTexture(c); t.colorSpace = THREE.SRGBColorSpace; t.anisotropy = 8; const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(P, 3)); g.setAttribute('uv', new THREE.Float32BufferAttribute(U, 2)); g.setIndex(I); g.computeVertexNormals(); add(g, new THREE.MeshStandardMaterial({ map: t, alphaTest: .4, side: THREE.DoubleSide, roughness: .8 }), false);
    }

    // ── 가로등
    { const g = merge([new THREE.CylinderGeometry(.06, .11, 9, 8).translate(0, 4.5, 0), new THREE.BoxGeometry(.08, .08, 2.3).translate(0, 8.95, 1.1), new THREE.BoxGeometry(.26, .09, .75).translate(0, 8.93, 2.5)].map(a => a.toNonIndexed())), l = []; for (let s = 12; s < L; s += 34) for (const lat of [9.45, -23.7]) { T.at(s, lat, o); if (jun(o.i, lat) || lat < 0 && near(o.i)) continue; l.push([o.x, T.y[o.i] + .1, o.z, Math.atan2(-Math.sign(lat) * -o.tz, -Math.sign(lat) * o.tx)]); }
      const im = new THREE.InstancedMesh(g, dark, l.length), M = new THREE.Matrix4(); l.forEach((a, i) => { M.makeRotationY(a[3]); M.setPosition(a[0], a[1], a[2]); im.setMatrixAt(i, M); }); im.castShadow = true; im.frustumCulled = false; group.add(im); }

    // ── 횡단보도, 신호등, 길 안내판
    { const P = [], I = [], qd = (s0, s1, l0, l1) => { const v = P.length / 3; for (const [s, l] of [[s0, l0], [s1, l0], [s1, l1], [s0, l1]]) { T.at(s, l, o); P.push(o.x, mix(T.y[o.i], T.y[w(o.i + 1)], o.f) + .016, o.z); } I.push(v, v + 2, v + 1, v, v + 3, v + 2); };
      const sig = []; let last = -1e9; for (let i = 0; i < N; i++) if ((T.junR[i] || T.junL[i]) && !(T.junR[w(i - 1)] || T.junL[w(i - 1)])) { const s = i * ds; if (s - last < 85 || Math.abs(ss(i)) < 110) continue; last = s; for (let l = -5.3; l < 5; l += 1.05) qd(s - 5, s - 1, l, l + .55); qd(s - 7.4, s - 6.9, -5.6, 5.6); sig.push(s); }
      const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(P, 3)); g.setIndex(I); g.computeVertexNormals(); add(g, new THREE.MeshStandardMaterial({ color: 0xb9b6ad, roughness: .75, side: THREE.DoubleSide, polygonOffset: true, polygonOffsetFactor: -3, polygonOffsetUnits: -3 }), false);
      const lens = (c, e) => new THREE.MeshStandardMaterial({ color: 0x0a0a0a, emissive: c, emissiveIntensity: e }), off = lens(0x301005, .2), green = lens(0x18ff8a, 5), face = new THREE.MeshStandardMaterial({ color: 0x0b0c0d, roughness: .6 });
      const arm = (s, reach, hgt) => { const a = place(s, 9.9), m = place(s, 9.9 - reach / 2); const c = add(new THREE.CylinderGeometry(.1, .15, hgt + .4, 10), dark, true); c.position.set(a.x, T.y[a.i] + hgt / 2, a.z); box(.14, .14, reach, dark, m.x, T.y[a.i] + hgt, m.z, m.ry); return T.y[a.i] + hgt; };
      for (const s of sig) { const y = arm(s + 3, 10.5, 6.1); for (const l of [3.2, -.2]) { const a = place(s + 2.8, l); box(.22, .42, 1.55, face, a.x, y - .05, a.z, a.ry); for (let k = 0; k < 4; k++) { const b = place(s + 2.66, l - .56 + k * .375), c = add(new THREE.CylinderGeometry(.14, .14, .04, 14), k === 3 ? green : off, false); c.position.set(b.x, y - .05, b.z); c.rotation.set(0, b.ry, Math.PI / 2); } } }
      // 모퉁이 앞 안내판: 실제 길 이름
      const cs = []; for (let i = 0; i < N; i++) if (T.cor[i] && !T.cor[w(i - 1)]) { let e = i; while (T.cor[w(e)]) e++; const k = T.k[w(Math.round((i + e) / 2))]; if (Math.abs(k) > .014) cs.push([i, w(e + 10), k > 0]); }
      const ahead = { '기업도시로': ['월송석화로', '기업도시로'] }; for (const [i, e, right] of cs) {
        const s = i * ds - 48, to = nameAt(e), from = nameAt(w(i - 12)), c = canvas(512, 256), x = c.getContext('2d'); x.fillStyle = '#0b5a34'; x.fillRect(0, 0, 512, 256); x.strokeStyle = '#fff'; x.lineWidth = 8; x.strokeRect(10, 10, 492, 236); x.fillStyle = '#fff'; x.textAlign = 'center'; x.textBaseline = 'middle'; x.font = '800 62px "Malgun Gothic",sans-serif'; x.fillText(to, 256, 92, 440); x.lineWidth = 18; x.lineCap = 'butt'; const d = right ? 1 : -1; x.beginPath(); x.moveTo(256 - d * 90, 222); x.lineTo(256 - d * 90, 178); x.lineTo(256 + d * 70, 178); x.stroke(); x.beginPath(); x.moveTo(256 + d * 116, 178); x.lineTo(256 + d * 62, 146); x.lineTo(256 + d * 62, 210); x.fill();
        const t = new THREE.CanvasTexture(c); t.colorSpace = THREE.SRGBColorSpace; t.anisotropy = 8; const y = arm(s, 8.6, 6.4), a = place(s - .15, 3.6), f = add(new THREE.PlaneGeometry(4.4, 2.2), new THREE.MeshStandardMaterial({ map: t, roughness: .5, side: THREE.DoubleSide, emissive: 0xffffff, emissiveMap: t, emissiveIntensity: .12 }), true); f.position.set(a.x, y - .2, a.z); f.rotation.y = a.ry - Math.PI / 2;
      }
    }

    // ── 나무
    const trees = [], tufts = [], street = (s, lat, i) => { T.at(s, lat, o); const n = nameAt(o.i), gk = /기업도시로|조엄로/.test(n), h = 6.2 + R() * 1.6; trees.push([o.x, T.y[o.i] + .02, o.z, h * .667, h, gk ? 1 : 0, .8 + R() * .3]); };
    for (let s = 5; s < L; s += 9.5) { const i = Math.floor(s / ds) % N; if (!T.junR[i] && Math.abs(s % 34 - 12) > 2) street(s, 12.3, i); if (!T.junL[i] && !near(i) && Math.abs(s % 34 - 12) > 2) street(s + 3, -26.2, i); }
    const cell = Q.low ? 13 : 9; for (let gz = X0 + 10; gz < -X0 - 10; gz += cell) for (let gx = X0 + 10; gx < -X0 - 10; gx += cell) {
      const x = gx + (R() - .5) * cell, z = gz + (R() - .5) * cell, c = C.cls(x, z), rr = Math.hypot(x, z), r = R(); if (c === 'r' || c === 'p') continue; const wood = c === 'f', far = rr > 1250; if (r > (wood ? .8 : far ? .5 * smooth(.35, .55, SM.util.fbm(x * .006, z * .006)) : .1)) continue; T.locate(x, z, -1, q); if (q.d < (q.lat < 0 ? 30 : 16)) continue;
      const v = R(), h = wood ? 10 + R() * 7 : 5 + R() * 5; trees.push([x, T.ground(x, z, q) - .2, z, h * .667, h, wood ? (v < .55 ? 3 : 2) : v < .4 ? 0 : v < .6 ? 1 : v < .8 ? 2 : 3, .6 + R() * .45]);
    }
    for (let i = 0, n = Q.low ? 2500 : 26000; i < n; i++) { const sd = R() < .5 ? -1 : 1, s = R() * L, l = sd * ((sd < 0 ? 27.5 : 13.6) + Math.pow(R(), 1.5) * 24); T.at(s, l, o); if (C.cls(o.x, o.z) !== 'g') continue; const bsh = R() < .1, h = bsh ? .8 + R() * .7 : .2 + R() * .35; tufts.push([o.x, T.ground(o.x, o.z, T.locate(o.x, o.z, -1, q)) - h * .06, o.z, h * (bsh ? 2.7 : 1.5), h, bsh ? 0 : 1, .6 + R() * .35]); }
    SM.cityInfo = { buildings: D.b.length, extra: C.extra.length, trees: trees.length, tufts: tufts.length, nums: nums.length };
    return { trees: billboards(trees, tex.trees, 4, { tile: 170, ao: '.34', glow: '.45', cast: true, far: 2400 }), tufts: billboards(tufts, tex.tufts, 2, { tile: 70, ao: '.6', up: '4.', glow: '.3', cast: false, recv: true, far: 75 }) };
  };
})();
