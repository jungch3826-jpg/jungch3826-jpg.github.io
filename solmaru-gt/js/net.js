// 온라인 대전: 방 만들기와 참가, 차 위치 주고받기, 상대 차 그리기, 이름표
// 모든 참가자는 자기 상태 한 덩어리(presence)만 알린다. 받은 값은 남이 보낸 것이므로 모두 검사한다.
window.SM = window.SM || {};
(function () {
  'use strict';
  const { clamp } = SM.util, MAX = 6, LAPS = [1, 3, 5], COURSES = { solmaru: '솔마루 서킷', wonju: '원주 기업도시' };
  const wrapA = a => Math.atan2(Math.sin(a), Math.cos(a)), num = (v, lo, hi, d = 0) => typeof v === 'number' && isFinite(v) ? clamp(v, lo, hi) : d, rd = (v, k = 100) => Math.round(v * k) / k;
  const cleanName = s => String(s == null ? '' : s).replace(/[\u0000-\u001f\u007f-\u009f\u200b-\u200f\u2028-\u202e\u2060-\u206f\ufeff]/g, '').trim().slice(0, 8), okName = s => typeof s === 'string' && cleanName(s) || '친구', okColor = c => typeof c === 'string' && /^#[0-9a-f]{6}$/i.test(c) ? c : '#c4c8cc';
  const el = (t, c, x) => { const n = document.createElement(t); if (c) n.className = c; if (x != null) n.textContent = x; if (t === 'button') n.type = 'button'; return n; };
  const store = { get(k) { try { return localStorage.getItem(k); } catch (e) { return null; } }, set(k, v) { try { localStorage.setItem(k, v); } catch (e) { } } };

  // ───────── 연결 통로 ─────────
  // 게임 링크(아티팩트)에서는 지금 접속한 사람끼리 이어 주는 room 기능을 쓴다
  async function viaClaude() {
    const room = await Promise.race([window.claude.use('room'), new Promise(r => setTimeout(r, 15000, null))]); if (!room) return null;
    const wrap = r => ({ set: p => r.presence(p).catch(() => { }), peers: () => r.peers().filter(p => p.kind === 'viewer').map(p => ({ id: p.peer, me: p.sameTab, p: p.presence || {} })), on: (f, bad) => r.onPeers(() => f(), bad), leave: () => r.leave && r.leave().catch(() => { }) });
    return { lobby: wrap(room), join: async code => wrap(await room.join('gt-' + code)) };
  }
  // 이 컴퓨터에서 시험할 때는 같은 브라우저의 탭끼리 잇는다
  function viaTabs() {
    const id = Math.random().toString(36).slice(2, 12), open = name => {
      const ch = new BroadcastChannel('solmaru-' + name), all = new Map(), fs = new Set(); let mine = {}, off = false; const say = () => { if (!off) ch.postMessage({ id, p: mine }); }, tell = () => fs.forEach(f => f());
      ch.onmessage = e => { const d = e.data; if (d.bye) { all.delete(d.id); tell(); return; } const isNew = !all.has(d.id); all.set(d.id, { p: d.p, t: Date.now() }); if (isNew) say(); tell(); };
      const iv = setInterval(() => { say(); for (const [k, v] of all) if (Date.now() - v.t > 5000) { all.delete(k); tell(); } }, 1000); const bye = () => ch.postMessage({ id, bye: 1 }); addEventListener('pagehide', bye); say();
      return { set(p) { mine = Object.assign({}, mine, p); for (const k in mine) if (mine[k] === null) delete mine[k]; say(); tell(); }, peers: () => [{ id, me: true, p: mine }, ...[...all].map(([k, v]) => ({ id: k, me: false, p: v.p }))], on(f) { fs.add(f); setTimeout(f, 0); return () => fs.delete(f); }, leave() { bye(); off = true; clearInterval(iv); setTimeout(() => ch.close(), 50); } };
    };
    return { lobby: open('lobby'), join: async code => open('gt-' + code) };
  }

  // ───────── 다른 사람의 차: 마지막으로 받은 움직임을 지금 시각까지 이어 그린다 ─────────
  class Remote {
    constructor(g, model, id, name, color) { Object.assign(this, { g, T: g.T, model, id, name, color, o: {}, laps: 0, mark: 0 }); model.own.paint.color.set(color); }
    reset(s, lat) { const o = this.T.at(s, lat, this.o); Object.assign(this, { x: o.x, z: o.z, y: o.y, h: Math.atan2(o.tz, o.tx), hint: o.i, prog: s, lat, v: 0, lv: 0, rpm: .1, steer: 0, brake: false, done: null, best: null, gone: false, d: null, ex: 0, ez: 0, eh: 0, at: 0 }); this.pose(0); }
    take(s) { // 새 소식. 화면 속 차가 튀지 않게 어긋난 만큼을 기억해 두고 천천히 없앤다
      const T = this.T, lim = T.length * 8; if (this.d && num(s.c, 0, 1e5) < this.d.c) return;
      const d = { c: num(s.c, 0, 1e5), x: num(s.x, -1e4, 1e4, this.x), z: num(s.z, -1e4, 1e4, this.z), h: num(s.h, -1e3, 1e3, this.h), u: num(s.u, -30, 110), v: num(s.v, -60, 60), r: num(s.r, -6, 6), p: num(s.p, -lim, lim, this.prog), st: num(s.st, -1, 1), b: !!s.b, rp: num(s.rp, 0, 1, .1) };
      const fresh = !this.d; this.d = d; this.at = performance.now(); const q = this.guess(); this.ex = this.x - q.x; this.ez = this.z - q.z; this.eh = wrapA(this.h - q.h); if (fresh && d.c < 1 || Math.hypot(this.ex, this.ez) > 25) this.ex = this.ez = this.eh = 0;
      if (typeof s.bl === 'number') this.best = num(s.bl, 5, 1e5); if (this.done == null && typeof s.dn === 'number') this.done = num(s.dn, 5, 1e5);
    }
    guess() { const d = this.d, a = clamp(this.g.raceT - d.c, -.3, .5) /* 상대 시계가 조금 앞설 때는 되짚어 그린다 */, h = d.h + d.r * a, m = d.h + d.r * a * .5, c = Math.cos(m), s = Math.sin(m), q = this.q || (this.q = {}); q.x = d.x + (d.u * c - d.v * s) * a; q.z = d.z + (d.u * s + d.v * c) * a; q.h = h; q.p = d.p + d.u * a; return q; }
    update() { } // 물리 계산 조각마다가 아니라 화면을 그리기 직전에 한 번만 옮겨야 떨리지 않는다
    move(dt) {
      if (this.d) { const q = this.guess(), k = Math.exp(-dt * 7), d = this.d; this.ex *= k; this.ez *= k; this.eh *= k; this.x = q.x + this.ex; this.z = q.z + this.ez; this.h = q.h + this.eh; this.prog = q.p; this.v = d.u; this.brake = d.b; this.steer += (d.st - this.steer) * Math.min(1, dt * 10); this.rpm += (d.rp - this.rpm) * Math.min(1, dt * 12); }
      this.stale = this.gone || (this.d && performance.now() - this.at > 3000); this.pose(dt);
    }
    place() { }
    pose(dt) {
      const T = this.T, o = T.locate(this.x, this.z, this.hint, this.o), m = this.model; this.hint = o.i; this.lat = o.lat; const y = T.roadY(o, clamp(o.lat, -17, 17)); this.y += (y - this.y) * (dt ? Math.min(1, dt * 30) : 1);
      const e = this.h - Math.atan2(o.tz, o.tx), c = Math.cos(e), s = Math.sin(e), gr = T.lerp(T.grade, o), bk = T.lerp(T.bank, o); SM.pose(m, this.x, this.y, this.z, this.h, gr * c + bk * s, bk * c - gr * s); SM.spinWheels(m, this.v * dt, this.steer);
      const d = this.d; m.body.rotation.z = d ? clamp(-d.r * d.u * .0034, -.05, .05) : 0; m.body.rotation.x = this.brake ? .018 : -.004; m.own.brake.emissiveIntensity = this.brake ? 9 : .6;
    }
  }

  class Net {
    constructor(g) { this.g = g; this.name = cleanName(store.get('solmaru_gt_name')); this.laps = 3; this.gid = null; this.cars = []; this.build(); let code = null; try { code = sessionStorage.getItem('solmaru_room'); sessionStorage.removeItem('solmaru_room'); } catch (e) { } const inv = new URLSearchParams(location.search).get('room') || ''; if (/^\d{4}$/.test(code || '')) this.open().then(() => this.line && this.enter(code)); else if (/^\d{4}$/.test(inv)) { this.cd.value = inv; this.open().then(() => this.line && this.say('방 ' + inv + '에 초대받았어요. 이름을 넣고 "번호로 참가"를 눌러 주세요.')); } setInterval(() => this.watch(), 1000); }

    // 화면
    build() {
      const root = document.getElementById('hud'), b = el('button', 'h-net-open', '온라인 대전'), start = root.querySelector('.h-start-btn'); b.onclick = () => this.open(); const row = el('div', 'h-start-row'); start.before(row); row.append(start, b);
      const w = this.w = el('div', 'h-modal h-net h-hidden'), card = el('div', 'h-card h-card-wide'), head = el('div', 'h-card-head'); this.title = el('h2', 'h-card-title', '온라인 대전'); this.sub = el('span', 'h-result-course'); head.append(this.title, this.sub); this.note = el('p', 'h-net-note'); this.note.setAttribute('role', 'status');
      const A = this.A = el('div', 'h-net-body'), r1 = el('div', 'h-net-row'), nm = this.nm = el('input', 'h-net-in'); nm.maxLength = 8; nm.placeholder = '내 이름 (8자까지)'; nm.value = this.name; nm.setAttribute('aria-label', '내 이름'); nm.autocomplete = 'off'; nm.oninput = () => { this.name = cleanName(nm.value); store.set('solmaru_gt_name', this.name); };
      const mk = this.mk = el('button', 'h-btn h-btn-primary', '방 만들기'); mk.onclick = () => this.create(); r1.append(nm, mk);
      this.rooms = el('div', 'h-net-list'); const r2 = el('div', 'h-net-row'), cd = this.cd = el('input', 'h-net-in h-num'); cd.inputMode = 'numeric'; cd.maxLength = 4; cd.placeholder = '방 번호 4자리'; cd.setAttribute('aria-label', '방 번호'); cd.autocomplete = 'off'; cd.onkeydown = e => { if (e.key === 'Enter') go.click(); };
      const go = this.go = el('button', 'h-btn h-btn-secondary', '번호로 참가'); go.onclick = () => /^\d{4}$/.test(cd.value.trim()) ? this.enter(cd.value.trim()) : this.say('방 번호 네 자리를 넣어 주세요.'); r2.append(cd, go); this.roomsH = el('div', 'h-field-head', '열린 방'); A.append(r1, this.roomsH, this.rooms, r2);
      const B = this.B = el('div', 'h-net-body h-hidden'); this.people = el('div', 'h-net-list'); this.lapRow = el('div', 'h-seg h-seg-3'); this.lapB = LAPS.map(n => { const x = el('button', 'h-seg-btn', n + '랩'); x.onclick = () => { if (this.isHost) { this.laps = n; this.room.set({ l: n }); } }; this.lapRow.append(x); return x; }); this.startB = el('button', 'h-btn h-btn-primary', '출발'); this.startB.onclick = () => this.launch(); this.inv = el('button', 'h-btn h-btn-secondary', '초대 링크 보내기'); this.inv.onclick = () => this.invite(); B.append(this.people, this.lapRow, this.startB, this.inv);
      const x = this.exit = el('button', 'h-btn h-btn-secondary', '닫기'); x.onclick = () => this.room ? this.leave('') : this.close(); card.append(head, this.note, A, B, x); w.append(card); root.insertBefore(w, root.querySelector('.h-rotate')); this.tagBox = el('div', 'h-tags'); root.prepend(this.tagBox);
    }
    say(t) { this.note.textContent = t || ''; this.note.classList.toggle('h-hidden', !t); }
    close() { this.w.classList.add('h-hidden'); if (this.line) this.line.lobby.set({ rm: null }); }
    async open() {
      this.w.classList.remove('h-hidden'); this.draw(); if (this.line || this.busy) return; this.busy = true; this.say('연결하는 중이에요…'); this.draw();
      try { this.line = window.claude && window.claude.use ? await viaClaude() : new URLSearchParams(location.search).has('tabs') ? viaTabs() : await SM.viaPeer(); } catch (e) { this.line = null; }
      this.busy = false; if (!this.line) { this.say(window.claude ? '온라인에 연결하지 못했어요. Claude에 로그인한 상태로 게임 링크를 다시 열어 주세요.' : '온라인에 연결하지 못했어요. 인터넷 연결을 확인하고 다시 열어 주세요.'); this.draw(); return; }
      this.say(''); this.line.lobby.on(() => this.draw(), () => { this.line = null; this.drop('연결이 끊겼어요. 페이지를 새로 고쳐 주세요.'); }); this.draw();
    }
    openRooms() { const by = new Map(); if (this.line) for (const p of this.line.lobby.peers()) { const r = p.p.rm; if (!p.me && r && /^\d{4}$/.test(r.c)) by.set(r.c, { c: r.c, n: num(r.n, 1, 99, 1) | 0, k: COURSES[r.k] ? r.k : 'solmaru', by: okName(r.by), run: !!r.run }); } return [...by.values()].slice(0, 20); }
    draw() {
      if (this.w.classList.contains('h-hidden')) return; const inR = !!this.room; this.A.classList.toggle('h-hidden', inR); this.B.classList.toggle('h-hidden', !inR); this.exit.textContent = inR ? '방 나가기' : '닫기'; this.title.textContent = inR ? '방 ' + this.code : '온라인 대전'; this.sub.textContent = inR ? COURSES[this.g.opts.course] : ''; for (const b of [this.mk, this.go]) b.disabled = !this.line || !!this.busy;
      const direct = !!(this.line && this.line.direct); this.inv.classList.toggle('h-hidden', !direct); this.roomsH.classList.toggle('h-hidden', direct); this.rooms.classList.toggle('h-hidden', direct);
      if (!inR) {
        const L = this.openRooms(), key = JSON.stringify([L, !!this.line, !!this.busy]); if (key === this.k1) return; this.k1 = key; this.rooms.replaceChildren(...L.map(r => { const b = el('button', 'h-net-item'); b.append(el('b', 'h-num', r.c), el('span', 'h-net-grow', r.by + '님의 방 · ' + COURSES[r.k]), el('span', '', (r.run ? '달리는 중 ' : '') + r.n + '/' + MAX)); b.disabled = !!this.busy || r.n >= MAX; b.onclick = () => this.enter(r.c); return b; })); if (!L.length) this.rooms.append(el('div', 'h-net-empty', this.line ? '아직 열린 방이 없어요. 방을 만들어 보세요.' : '')); return;
      }
      const L = this.list || [], run = L.some(p => p.run), key = JSON.stringify([L.map(p => [p.id, p.name, p.color, p.run, p.host]), this.isHost, this.roomLaps]); if (key === this.k2) return; this.k2 = key;
      this.people.replaceChildren(...L.map(p => { const d = el('div', 'h-net-item' + (p.me ? ' h-net-me' : '')), c = el('i', 'h-net-dot'); c.style.background = p.color; d.append(c, el('span', 'h-net-grow', p.name + (p.me ? ' (나)' : '')), el('span', '', p.run ? '달리는 중' : p.host ? '방장' : '준비')); return d; }));
      this.lapB.forEach((b, i) => { b.classList.toggle('h-active', LAPS[i] === this.roomLaps); b.disabled = !this.isHost; }); this.startB.disabled = !this.isHost || L.length < 2 || run; this.startB.textContent = run ? '경기가 끝나면 다시 출발할 수 있어요' : L.length < 2 ? '친구를 기다리는 중' : this.isHost ? '출발' : '방장이 출발하면 시작돼요';
    }

    async invite() { // 공개 주소에서만: 이 방으로 바로 오는 링크
      const u = new URL(location.pathname, location.origin); u.searchParams.set('room', this.code); u.searchParams.set('course', this.g.opts.course);
      if (navigator.share && matchMedia('(pointer:coarse)').matches) { try { await navigator.share({ title: '솔마루 GT', text: '솔마루 GT 같이 달리자! 방 번호 ' + this.code, url: u.href }); return; } catch (e) { if (e && e.name === 'AbortError') return; } }
      try { await navigator.clipboard.writeText(u.href); this.say('초대 링크를 복사했어요. 친구에게 붙여 넣어 보내 주세요.'); } catch (e) { this.say('이 주소를 친구에게 보내 주세요: ' + u.href); }
    }

    // 방
    create() { const used = new Set(this.openRooms().map(r => r.c)); let c; do c = String(1000 + Math.floor(Math.random() * 9000)); while (used.has(c)); this.enter(c, true); }
    async enter(code, host) {
      if (!this.line || this.busy || this.room) return; this.busy = true; this.say(host ? '방을 만드는 중이에요…' : '방에 들어가는 중이에요…'); this.draw(); let room = null, why = ''; try { room = await this.line.join(code, !!host); } catch (e) { why = e && e.message; }
      if (!room) { this.busy = false; this.say(why === 'peer-unavailable' ? '그 번호로 열린 방이 없어요.' : '방에 연결하지 못했어요. 잠시 뒤 다시 하거나 다른 와이파이에서 해 보세요.'); this.draw(); return; }
      if (!host) { // 방장이 보일 때까지 기다려 방이 있는지, 자리가 있는지, 코스가 같은지 확인한다
        let h = null, n = 0; for (let i = 0; i < 30 && !h; i++) { const L = room.peers().filter(p => !p.me && p.p.n); h = L.find(p => p.p.h); n = L.length; if (!h) await new Promise(r => setTimeout(r, 200)); }
        const bad = !h ? '그 번호로 열린 방이 없어요.' : n >= MAX ? '방이 가득 찼어요.' : ''; if (bad) { room.leave(); this.busy = false; this.say(bad); this.draw(); return; }
        const k = h.p.k; if (COURSES[k] && k !== this.g.opts.course) { this.say('방장이 고른 코스로 바꾸는 중이에요…'); try { sessionStorage.setItem('solmaru_room', code); } catch (e) { } room.leave(); this.g.hud._opts.course = ''; this.g.hud._selectOption('course', k); return; }
      }
      this.room = room; this.code = code; this.busy = false; this.isHost = !!host; this.noHost = 0; this.k2 = ''; this.advert = ''; this.name = this.name || '친구' + (10 + Math.floor(Math.random() * 90)); this.nm.value = this.name; this.say('');
      room.set({ n: this.name, c: this.g.opts.color, k: this.g.opts.course, h: host ? 1 : null, l: host ? this.laps : null, g: null, s: null, run: null }); this.un = room.on(() => this.sync(), () => { if (this.room === room) this.drop(this.line && this.line.direct && !this.isHost ? '방장과 연결이 끊겨 방이 닫혔어요.' : '방 연결이 끊겼어요. 다시 참가해 주세요.'); }); this.sync();
    }
    sync() {
      const room = this.room; if (!room) return; const all = room.peers().filter(p => p.p && typeof p.p.n === 'string').sort((a, b) => a.id < b.id ? -1 : 1), host = all.find(p => p.p.h), me = all.find(p => p.me); if (me) this.id = me.id; this.hostId = host && host.id;
      if (this.isHost && host && !host.me) { this.isHost = false; room.set({ h: null, l: null, g: null }); }
      this.roomLaps = host && LAPS.includes(host.p.l) ? host.p.l : 3; this.list = all.map(p => ({ id: p.id, me: p.me, name: okName(p.p.n), color: okColor(p.p.c), run: !!p.p.run, host: p === host })); if (this.g.online) this.feed(all); this.draw(); this.post();
      const r = host && host.p.g; if (r && typeof r.id === 'string' && r.id !== this.gid && Array.isArray(r.ids) && r.ids.length <= MAX && r.ids.includes(this.id)) { this.gid = r.id; this.begin(r); }
    }
    post() { if (!this.line) return; const rm = this.room && this.isHost ? { c: this.code, n: this.list.length, k: this.g.opts.course, by: this.name, run: this.list.some(p => p.run) ? 1 : 0 } : null, key = JSON.stringify(rm); if (key !== this.advert) { this.advert = key; this.line.lobby.set({ rm }); } }
    watch() { // 방장이 나가면 남은 사람 중 한 명이 이어받는다. 경기 중 나간 사람도 여기서 정리한다
      if (!this.room) return; this.sync(); if (this.hostId || !this.list.length) this.noHost = 0; else if (++this.noHost >= 3 && this.list[0].me) { this.isHost = true; this.laps = this.roomLaps; this.room.set({ h: 1, l: this.laps, g: null }); this.say('방장이 나가서 이제 내가 방장이에요.'); }
      if (this.g.online) for (const c of this.cars) { const here = this.list.some(p => p.id === c.id); c.miss = here ? 0 : (c.miss || 0) + 1; if (c.miss === 4 && !c.gone) { c.gone = true; if (this.g.mode === 'race') this.g.hud.message(c.name + '님이 나갔어요', 2.5); } }
    }
    launch() {
      if (!this.isHost || this.list.length < 2 || this.list.some(p => p.run)) return; const ids = this.list.filter(p => !p.me).map(p => p.id).slice(0, MAX - 1).concat(this.id); for (let i = ids.length - 1; i > 0; i--) { const j = Math.floor(Math.random() * (i + 1)); [ids[i], ids[j]] = [ids[j], ids[i]]; }
      this.room.set({ g: { id: Math.random().toString(36).slice(2, 10), laps: this.laps, ids } }); this.sync();
    }
    begin(r) {
      const g = this.g, by = new Map(this.list.map(p => [p.id, p])); this.cars = r.ids.map((id, i) => [id, i]).filter(a => a[0] !== this.id).map(([id, i], k) => { const p = by.get(id) || { name: '친구', color: '#c4c8cc' }, c = new Remote(g, g.bots[k].model, id, p.name, p.color); c.slot = i; return c; });
      this.w.classList.add('h-hidden'); this.say(''); this.sent = 0; this.tagBox.replaceChildren(...this.cars.map(c => c.tag = el('div', 'h-tag', c.name))); this.room.set({ run: 1, s: null }); g.startOnline({ laps: LAPS.includes(r.laps) ? r.laps : 3, cars: this.cars, slot: r.ids.indexOf(this.id) });
    }
    feed(all) { for (const c of this.cars) { const p = all.find(q => q.id === c.id), s = p && p.p.s; if (s && typeof s === 'object' && s.g === this.gid && s !== c.raw) { c.raw = s; c.take(s); } } }
    tick() { // 내 차 소식을 1초에 25번쯤 알린다
      const now = performance.now(), g = this.g, p = g.player; if (!this.room || now - this.sent < 39) return; this.sent = now;
      this.room.set({ s: { g: this.gid, c: rd(g.raceT, 1000), x: rd(p.x), z: rd(p.z), h: rd(wrapA(p.h), 1e4), u: rd(p.u), v: rd(p.v), r: rd(p.r, 1000), p: rd(g.prog), st: rd(p.steer, 1000), b: g.in.brake > .05 ? 1 : 0, rp: rd(p.rpm, 1000), bl: g.best == null ? null : rd(g.best, 1000), dn: g.ended ? rd(g.ended, 1000) : null } });
    }
    tags() { // 상대 차 위에 이름을 띄운다
      const v = this.tv || (this.tv = new THREE.Vector3()), cam = this.g.cam, W = innerWidth, H = innerHeight; for (const c of this.cars) { const t = c.tag, d = Math.hypot(c.x - cam.position.x, c.z - cam.position.z); v.set(c.x, c.y + 1.75, c.z).project(cam); const on = this.g.mode === 'race' && !c.stale && v.z < 1 && v.z > -1 && Math.abs(v.x) < 1.05 && Math.abs(v.y) < 1.05 && d < 220; t.style.opacity = on ? clamp(1.25 - d / 200, .25, 1) : 0; if (on) t.style.transform = `translate(${((v.x * .5 + .5) * W).toFixed(1)}px,${((.5 - v.y * .5) * H).toFixed(1)}px) translate(-50%,-100%)`; }
    }
    finished() { if (this.room) this.room.set({ run: null }); } // 결과 화면에 머무는 사람을 기다리지 않고 다음 경기를 시작할 수 있다
    ended() { this.tagBox.replaceChildren(); if (this.room) this.room.set({ run: null }); } // 경기 화면을 떠났을 때
    back() { this.w.classList.remove('h-hidden'); this.k2 = ''; this.sync(); this.draw(); }
    leave(t) { const r = this.room; this.room = null; this.isHost = false; this.hostId = null; this.list = []; if (this.un) this.un(); if (r) { r.set({ n: null, h: null, g: null, s: null, run: null }); r.leave(); } this.post(); this.say(t); this.k1 = ''; this.draw(); }
    drop(t) { const was = this.g.online; this.leave(t); if (was) { this.cars.forEach(c => c.gone = true); this.g.hud.message(t, 4); } }
  }
  SM.Net = Net;
})();
