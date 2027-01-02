// 하늘, 조명, 후처리
window.SM = window.SM || {};
(function () {
  'use strict';
  const SUN_AZ = -.62; // 출발 직선(+x) 기준 해의 방향

  // 사진 하늘에서 해를 찾아 원하는 방향으로 돌리고, 반사용 환경 사진을 만든다
  SM.prepareSky = function (tex) {
    const { data, width: w, height: h } = tex.image, H = THREE.DataUtils.fromHalfFloat, lum = i => H(data[i]) * .3 + H(data[i + 1]) * .6 + H(data[i + 2]) * .1;
    let sx = 0, sy = 0, sc = 0, sw = 0, peak = 0; const st = Math.max(1, w >> 10);
    for (let y = 0; y < h * .55; y += st) for (let x = 0; x < w; x += st) { const l = lum((y * w + x) * 4); if (l > peak) { peak = l; sx = x; sy = y; } }
    { let ax = 0, ay = 0; const r = w >> 6; for (let y = Math.max(0, sy - r); y < sy + r; y++) for (let x = sx - r; x < sx + r; x++) { const l = lum((y * w + (x + w) % w) * 4); if (l > peak * .25) { ax += x * l; ay += y * l; sc += l; } } if (sc) { sx = ax / sc; sy = ay / sc; } }
    const el = (.5 - (sy + .5) / h) * Math.PI, u = SUN_AZ / (2 * Math.PI) + .5, shift = Math.round(u * w - sx);
    const row = new Uint16Array(w * 4), s = ((shift % w) + w) % w;
    for (let y = 0; y < h; y++) { const o = y * w * 4; row.set(data.subarray(o, o + w * 4)); data.set(row.subarray((w - s) * 4), o); data.set(row.subarray(0, (w - s) * 4), o + s * 4); }
    tex.needsUpdate = true;
    SM.skySun = new THREE.Vector3(Math.cos(el) * Math.cos(SUN_AZ), Math.sin(el), Math.cos(el) * Math.sin(SUN_AZ));
    const le = Math.max(el, 25 * Math.PI / 180); SM.sunDir = new THREE.Vector3(Math.cos(le) * Math.cos(SUN_AZ), Math.sin(le), Math.cos(le) * Math.sin(SUN_AZ));
    // 지평선 색
    const avg = (y0, y1, x0, x1) => { const c = [0, 0, 0]; let n = 0; for (let y = y0; y < y1; y += 2) for (let x = x0; x < x1; x += st * 4) { const i = (y * w + (x % w + w) % w) * 4; for (let k = 0; k < 3; k++) c[k] += Math.min(H(data[i + k]), 4); n++; } return c.map(v => v / n); };
    const hy = Math.floor(h * .47), ho = avg(hy - Math.floor(h * .05), hy, 0, w), su = Math.floor(u * w), hs = avg(hy - Math.floor(h * .05), hy, su - (w >> 4), su + (w >> 4));
    // 환경 사진: 해는 빛으로 따로 주므로 눌러 두고, 아래쪽은 숲과 땅으로 바꾼다
    const ew = 512, eh = 256, e = new Uint16Array(ew * eh * 4), F = THREE.DataUtils.toHalfFloat, step = w / ew;
    for (let y = 0; y < eh; y++) for (let x = 0; x < ew; x++) {
      const o = (y * ew + x) * 4, a = (.5 - (y + .5) / eh) * 180, c = [0, 0, 0], ss = Math.max(1, step >> 1); let n = 0;
      for (let j = 0; j < step; j += ss) for (let i = 0; i < step; i += ss) { const q = ((Math.floor(y * step) + j) * w + Math.floor(x * step) + i) * 4; for (let k = 0; k < 3; k++) c[k] += Math.min(H(data[q + k]), 9); n++; }
      const tl = 7 + 5 * SM.util.fbm(x * .13, 3) + 3 * SM.util.fbm(x * .7, 9), t = SM.util.smooth(tl + .8, tl - .8, a) || (a < tl ? 1 : 0), g = a < 0 ? [.085, .083, .078] : [.035, .045, .022], near = Math.exp(-Math.pow((((x / ew - u) * 2 * Math.PI + 9.4248) % 6.2832 - 3.1416), 2) * 2);
      for (let k = 0; k < 3; k++) e[o + k] = F(SM.util.mix(c[k] / n, g[k] * (1 + near) * 1.3, a < tl ? 1 : 0)); e[o + 3] = F(1);
    }
    const env = new THREE.DataTexture(e, ew, eh, THREE.RGBAFormat, THREE.HalfFloatType); env.mapping = THREE.EquirectangularReflectionMapping; env.colorSpace = THREE.LinearSRGBColorSpace; env.flipY = true; env.minFilter = env.magFilter = THREE.LinearFilter; env.needsUpdate = true;
    return { env, horizon: ho, horizonSun: hs, el: el * 180 / Math.PI, peak };
  };

  SM.patchFog = function (warm) {
    const C = THREE.ShaderChunk, d = SM.skySun, v = a => `vec3(${a.map(x => x.toFixed(4)).join(',')})`;
    C.fog_pars_vertex = '#ifdef USE_FOG\n varying vec3 vFogDir;\n#endif';
    C.fog_vertex = '#ifdef USE_FOG\n vFogDir=mvPosition.xyz*mat3(viewMatrix);\n#endif';
    C.fog_pars_fragment = '#ifdef USE_FOG\n uniform vec3 fogColor; varying vec3 vFogDir; uniform float fogDensity;\n#endif';
    C.fog_fragment = `#ifdef USE_FOG
      float fD=length(vFogDir); float sA=max(dot(vFogDir/fD,${v(d.toArray())}),0.);
      float fF=1.-exp(-fD*fogDensity); vec3 fC=mix(fogColor,${v(warm)},pow(sA,5.));
      gl_FragColor.rgb=mix(gl_FragColor.rgb,fC,fF*.92);
    #endif`;
  };

  const VS = 'varying vec2 vUv; void main(){ vUv=uv; gl_Position=vec4(position.xy,0.,1.); }';
  class Pipeline {
    constructor(renderer, scene, camera, sky, Q) {
      Object.assign(this, { r: renderer, scene, camera, Q, scale: 1 });
      // 하늘 돔
      this.dome = new THREE.Mesh(new THREE.SphereGeometry(3200, 48, 24), new THREE.ShaderMaterial({
        side: THREE.BackSide, depthWrite: false, fog: false, uniforms: { t: { value: sky.tex }, hz: { value: new THREE.Vector3(...sky.fog) }, hs: { value: new THREE.Vector3(...sky.fogSun) }, sd: { value: SM.skySun }, mx: { value: 60 } },
        vertexShader: 'varying vec3 d; void main(){ d=position; vec4 p=projectionMatrix*mat4(mat3(viewMatrix))*vec4(position,1.); gl_Position=p.xyww; gl_Position.z=p.w*.999999; }',
        fragmentShader: 'varying vec3 d; uniform sampler2D t; uniform vec3 hz,hs,sd; uniform float mx; void main(){ vec3 n=normalize(d); vec2 u=vec2(atan(n.z,n.x)*.15915494+.5,asin(clamp(n.y,-1.,1.))*.31830989+.5); vec3 c=min(textureGrad(t,u,vec2(0.),vec2(0.)).rgb,vec3(mx)); vec3 f=mix(hz,hs,pow(max(dot(n,sd),0.),5.)); c=mix(c,f,1.-smoothstep(-.01,.1,n.y)); gl_FragColor=vec4(c,1.); }'
      })); this.dome.frustumCulled = false; this.dome.renderOrder = -10; scene.add(this.dome);
      this.cam = new THREE.OrthographicCamera(-1, 1, 1, -1, 0, 1); this.quad = new THREE.Mesh(new THREE.PlaneGeometry(2, 2)); this.quad.frustumCulled = false; this.qs = new THREE.Scene(); this.qs.add(this.quad);
      const M = (fs, u, def) => new THREE.ShaderMaterial({ vertexShader: VS, fragmentShader: 'varying vec2 vUv;\n' + fs, uniforms: Object.fromEntries(Object.entries(u).map(([k, v]) => [k, { value: v }])), depthTest: false, depthWrite: false, defines: def || {} });
      this.mDown = M(`uniform sampler2D t; uniform vec2 px; uniform float first; vec3 s(vec2 o){ vec3 c=min(texture2D(t,vUv+o*px).rgb,vec3(40.)); return mix(c,c/(1.+max(c.r,max(c.g,c.b))*.12),first); }
        void main(){ vec3 c=s(vec2(0.))*.125+(s(vec2(-1.,-1.))+s(vec2(1.,-1.))+s(vec2(-1.,1.))+s(vec2(1.,1.)))*.125+(s(vec2(-2.,-2.))+s(vec2(2.,-2.))+s(vec2(-2.,2.))+s(vec2(2.,2.)))*.03125+(s(vec2(-2.,0.))+s(vec2(2.,0.))+s(vec2(0.,-2.))+s(vec2(0.,2.)))*.0625; gl_FragColor=vec4(max(c,0.),1.); }`, { t: null, px: new THREE.Vector2(), first: 0 });
      this.mUp = M('uniform sampler2D t,b; uniform vec2 px; uniform float k; void main(){ vec3 c=vec3(0.); for(int y=-1;y<=1;y++)for(int x=-1;x<=1;x++) c+=texture2D(t,vUv+vec2(x,y)*px).rgb*float((2-abs(x))*(2-abs(y))); gl_FragColor=vec4(mix(texture2D(b,vUv).rgb,c/16.,k),1.); }', { t: null, b: null, px: new THREE.Vector2(), k: .62 });
      this.mMask = M('uniform sampler2D t,d; uniform vec2 s; uniform float asp; void main(){ float z=texture2D(d,vUv).r; vec2 q=(vUv-s)*vec2(asp,1.); vec3 c=min(texture2D(t,vUv).rgb,vec3(10.)); gl_FragColor=vec4(c*step(.9999,z)*exp(-dot(q,q)*5.),1.); }', { t: null, d: null, s: new THREE.Vector2(), asp: 1 });
      this.mRay = M('uniform sampler2D t; uniform vec2 s; uniform float l; void main(){ vec2 d=(s-vUv)*l/10.; vec3 c=vec3(0.); float w=1.,a=0.; for(int i=0;i<10;i++){ c+=texture2D(t,vUv+d*float(i)).rgb*w; a+=w; w*=.94; } gl_FragColor=vec4(c/a,1.); }', { t: null, s: new THREE.Vector2(), l: .9 });
      this.mOut = M(`uniform sampler2D tS,tD,tB,tR; uniform mat4 inv,prv,car[4]; uniform vec3 box; uniform float shut,ray,time,fade,asp; uniform vec2 res;
        float h(vec2 p){ return fract(52.9829189*fract(dot(p,vec2(.06711056,.00583715)))); }
        vec3 wp(vec2 u,float d){ vec4 w=inv*vec4(vec3(u,d)*2.-1.,1.); return w.xyz/w.w; }
        float in1(mat4 m,vec3 w){ vec3 l=abs((m*vec4(w,1.)).xyz)-box; return step(max(l.x,max(l.y,l.z)),0.); } float mask(vec3 w){ return max(max(in1(car[0],w),in1(car[1],w)),max(in1(car[2],w),in1(car[3],w))); }
        vec3 aces(vec3 c){ c=mat3(.59719,.076,.0284,.35458,.90834,.13383,.04823,.01566,.83777)*c; c=(c*(c+.0245786)-.000090537)/(c*(.983729*c+.4329510)+.238081); return clamp(mat3(1.60475,-.10208,-.00327,-.53108,1.10813,-.07276,-.07367,-.00605,1.07602)*c,0.,1.); }
        void main(){
          vec3 c=texture2D(tS,vUv).rgb;
          #ifdef BLUR
          if(shut>0.){ float d=texture2D(tD,vUv).r; vec3 w=wp(vUv,d); vec4 p=prv*vec4(w,1.); vec2 v=(vUv-(p.xy/p.w*.5+.5))*shut; float L=length(v); v*=min(1.,.045/max(L,1e-5)); float me=mask(w);
            if(me<.5&&L*res.y>.7){ float j=h(gl_FragCoord.xy)-.5, n=1.; c=min(c,vec3(30.)); for(int i=-BLUR;i<=BLUR;i++){ if(i==0) continue; vec2 u=vUv+v*(float(i)+j)/float(2*BLUR+1); if(u.x<0.||u.x>1.||u.y<0.||u.y>1.) continue; float k=1.-mask(wp(u,texture2D(tD,u).r)); c+=min(texture2D(tS,u).rgb,vec3(30.))*k; n+=k; } c/=n; } }
          #endif
          c=mix(c,texture2D(tB,vUv).rgb,.085); c+=texture2D(tR,vUv).rgb*ray*vec3(1.,.86,.66);
          c*=EXPO; c=aces(c);
          float l=dot(c,vec3(.2126,.7152,.0722)); c=mix(vec3(l),c,1.06); c=mix(c,c*vec3(.94,1.,1.06)+vec3(0.,.002,.006),(1.-l)*.5);
          vec2 q=(vUv-.5)*vec2(min(asp,1.7),1.); c*=1.-.3*smoothstep(.25,1.05,dot(q,q)*1.7);
          c=pow(max(c,0.),vec3(1./2.2)); c+=(h(gl_FragCoord.xy+time*61.)-.5)*.018; gl_FragColor=vec4(c*fade,1.); }`,
        { tS: null, tD: null, tB: null, tR: null, inv: new THREE.Matrix4(), prv: new THREE.Matrix4(), car: [0, 1, 2, 3].map(() => new THREE.Matrix4()), box: new THREE.Vector3(1.25, 1.35, 2.5), shut: 0, ray: 0, time: 0, fade: 1, asp: 1, res: new THREE.Vector2() },
        Object.assign({ EXPO: '1.5' }, Q.blur ? { BLUR: Q.blur } : {}));
      this.prev = new THREE.Matrix4(); this.first = true;
      if (Q.reflect) this.makeProbe();
    }
    makeProbe() {
      const rt = this.probe = new THREE.WebGLCubeRenderTarget(256, { type: THREE.HalfFloatType, generateMipmaps: false }); this.cc = new THREE.CubeCamera(.4, 3300, rt); this.scene.add(this.cc); this.face = -1;
    }
    updateProbe(pos, hide) {
      if (!this.probe) return null; const r = this.r, old = r.getRenderTarget(), mx = this.dome.material.uniforms.mx, sh = r.shadowMap.autoUpdate; hide.forEach(o => o.visible = false); mx.value = 9; r.shadowMap.autoUpdate = false;
      if (this.face < 0) { this.cc.position.copy(pos); this.cc.update(r, this.scene); this.face = 0; }
      else { if (this.face === 0) { this.cc.position.copy(pos); this.cc.updateMatrixWorld(true); } r.setRenderTarget(this.probe, this.face); r.clear(); r.render(this.scene, this.cc.children[this.face]); this.face = (this.face + 1) % 6; if (this.face === 0) this.probe.texture.needsPMREMUpdate = true; }
      r.shadowMap.autoUpdate = sh; mx.value = 60; hide.forEach(o => o.visible = true); r.setRenderTarget(old); return this.probe.texture;
    }
    resize(w, h) {
      const Q = this.Q, pr = Math.min(window.devicePixelRatio || 1, Q.dpr) * this.scale; let W = Math.round(w * pr), H = Math.round(h * pr); const cap = Q.pixels / (W * H); if (cap < 1) { W = Math.round(W * Math.sqrt(cap)); H = Math.round(H * Math.sqrt(cap)); }
      W = Math.max(W, 64); H = Math.max(H, 64); if (this.W === W && this.H === H) return; this.W = W; this.H = H; this.r.setPixelRatio(1); this.r.setSize(W, H, false);
      const kill = a => a && a.dispose(); kill(this.rt); (this.chain || []).forEach(kill); (this.ups || []).forEach(kill); kill(this.ra); kill(this.rb);
      const mk = (a, b, o) => new THREE.WebGLRenderTarget(Math.max(2, a | 0), Math.max(2, b | 0), Object.assign({ type: THREE.HalfFloatType, depthBuffer: false }, o));
      this.rt = mk(W, H, { depthBuffer: true, samples: Q.msaa }); this.rt.depthTexture = new THREE.DepthTexture(W, H, THREE.UnsignedIntType);
      this.chain = []; this.ups = []; for (let i = 1; i <= 6; i++) { this.chain.push(mk(W >> i, H >> i)); if (i < 6) this.ups.push(mk(W >> i, H >> i)); }
      this.ra = mk(W >> 2, H >> 2); this.rb = mk(W >> 2, H >> 2); this.first = true;
    }
    pass(m, t) { this.quad.material = m; this.r.setRenderTarget(t); this.r.render(this.qs, this.cam); }
    render(dt, car, opt) {
      const r = this.r, c = this.camera, Q = this.Q, U = (m, o) => { for (const k in o) m.uniforms[k].value = o[k]; };
      r.setRenderTarget(this.rt); r.clear(); r.render(this.scene, c);
      let src = this.rt.texture, w = this.W, h = this.H;
      for (let i = 0; i < 6; i++) { this.mDown.uniforms.px.value.set(1 / w, 1 / h); U(this.mDown, { t: src, first: i ? 0 : 1 }); this.pass(this.mDown, this.chain[i]); src = this.chain[i].texture; w = this.chain[i].width; h = this.chain[i].height; }
      for (let i = 4; i >= 0; i--) { this.mUp.uniforms.px.value.set(1 / w, 1 / h); U(this.mUp, { t: src, b: this.chain[i].texture }); this.pass(this.mUp, this.ups[i]); src = this.ups[i].texture; w = this.ups[i].width; h = this.ups[i].height; }
      // 나무 사이로 새는 햇살
      let ray = 0; const s = this.sv || (this.sv = new THREE.Vector3()), f = this.fv || (this.fv = new THREE.Vector3()); c.getWorldDirection(f); const fd = f.dot(SM.skySun);
      if (Q.rays && fd > .1) { s.copy(c.position).addScaledVector(SM.skySun, 1000).project(c); const sp = [s.x * .5 + .5, s.y * .5 + .5]; ray = .16 * SM.util.smooth(.1, .5, fd) * SM.util.smooth(1.7, .6, Math.max(Math.abs(s.x), Math.abs(s.y)));
        if (ray > .002) { this.mMask.uniforms.s.value.set(...sp); this.mRay.uniforms.s.value.set(...sp); U(this.mMask, { t: this.chain[0].texture, d: this.rt.depthTexture, asp: c.aspect }); this.pass(this.mMask, this.ra); U(this.mRay, { t: this.ra.texture, l: .85 }); this.pass(this.mRay, this.rb); U(this.mRay, { t: this.rb.texture, l: .12 }); this.pass(this.mRay, this.ra); } }
      const o = this.mOut.uniforms, vp = this.vp || (this.vp = new THREE.Matrix4()); vp.multiplyMatrices(c.projectionMatrix, c.matrixWorldInverse); if (this.first || opt.cut) this.prev.copy(vp);
      o.inv.value.copy(vp).invert(); o.prv.value.copy(this.prev); for (let i = 0; i < 4; i++) { const m = car[i] || car[0]; o.car.value[i].copy(m).invert(); } o.res.value.set(this.W, this.H);
      U(this.mOut, { tS: this.rt.texture, tD: this.rt.depthTexture, tB: src, tR: this.ra.texture, shut: opt.blur ? Math.min(1, .55 * (1 / 60) / Math.max(dt, .004)) : 0, ray, time: (this.tm = ((this.tm || 0) + .137) % 1), fade: opt.fade, asp: c.aspect });
      this.pass(this.mOut, null); this.prev.copy(vp); this.first = false;
    }
  }
  SM.Pipeline = Pipeline;
})();
