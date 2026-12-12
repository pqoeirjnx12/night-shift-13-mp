/* =========================================================================
   야간 당직 : 13호실  —  mp.js
   방장(host) 기준 동기화 : 사람 실루엣·손전등·은신 · 퓨즈/열쇠/교무실 철창 ·
   13호실 철문 · 그림자 당직자 · 무전 대화
   ========================================================================= */
(function (NS) {
  'use strict';

  const MP = {
    role: 'none', aiCount: 0, seed: 0, started: false,
    remote: {},          // id → { name,x,z,yaw,pitch,flash,hidden,hp,tx,tz,tyaw,seen }
    seq: 1, tickT: 0, tagT: 0, lastHitT: {}, hostName: '',
    _proj: null, _view: null,

    reset() {
      this.remote = {}; this.seq = 1; this.tickT = 0; this.tagT = 0;
      this.lastHitT = {}; this.aiCount = 0; this.started = false;
    },

    begin(role, aiCount, seed) {
      this.role = role === 'guest' ? 'guest' : 'host';
      this.aiCount = aiCount | 0;
      this.started = true;
      this.seq = 1;
      if (seed != null) this.seed = seed >>> 0;
      const G = NS.Game.G;
      G.netRole = this.role;
      if (this.role === 'guest') { G.squadCount = 0; if (NS.Squad) { NS.Squad.count = 0; NS.Squad.members = []; } }
    },

    total() {
      return 1 + Object.keys(this.remote).length + (this.role === 'host' ? (NS.Squad ? NS.Squad.count : 0) : (this.aiCount || 0));
    },

    r2(v) { return Math.round((v || 0) * 100) / 100; },

    /* ------------------------------------------------------------ 수신 */
    onMessage(msg, fromId, name) {
      if (!msg) return;
      const role = NS.NET.role;
      const G = NS.Game.G;
      switch (msg.t) {
        case 'welcome': this.hostName = msg.name || '방장'; break;
        case 'start':
          if (role === 'guest') {
            this.begin('guest', msg.ai | 0, msg.seed);
            NS.Game.netStart(msg.ai | 0, msg.seed, msg.diff);
          }
          break;
        case 'w':
          if (role === 'guest') this.applyWorld(msg);
          break;
        case 'sq':
          if (role === 'guest') this.applySquad(msg);
          break;
        case 'hit':
          if (role === 'guest') NS.Game.damage(msg.n || 1, msg.why || null);
          break;
        case 'ai':
          NS.Game.netAiLine(msg.x);
          break;
        case 'chat':
          NS.Game.netChat(msg.from || '친구', msg.x || '');
          break;
        case 'st':
          if (role === 'host') this.readGuestState(fromId, msg.s);
          break;
        case 'door':
          if (role === 'host') NS.Game.hostTryDoor();
          else NS.Game.netDoor();
          break;
        case 'gate': if (role === 'host') { NS.Game.netGate(); NS.NET.broadcast({ t: 'gate' }); } break;
        case 'key':
          NS.Game.netKey();
          if (role === 'host') NS.NET.broadcast({ t: 'key' });
          break;
        case 'fuse':
          NS.Game.netFuse(msg.id);
          if (role === 'host') NS.NET.broadcast({ t: 'fuse', id: msg.id });
          break;
        case 'win':
          NS.Game.netWin();
          break;
        case 'bye':
          if (role === 'guest') NS.Game.netHostLeft();
          break;
        case '_join':
          if (role === 'host') NS.Game.netToast((name || '친구') + ' 님이 들어왔어');
          break;
        case '_leave':
          if (role === 'host') {
            delete this.remote[fromId];
            NS.Game.netToast((name || '친구') + ' 님이 나갔어');
            this.updateHud();
          }
          break;
      }
    },

    /* ------------------------------------------------------------ 방장 수신 */
    readGuestState(id, s) {
      if (!s || !Array.isArray(s)) return;
      let r = this.remote[id];
      if (!r) r = this.remote[id] = { name: '', x: s[0], z: s[1], yaw: s[2], pitch: s[3], hp: 3, phase: Math.random() * 6, seen: 0 };
      r.tx = s[0]; r.tz = s[1]; r.tyaw = s[2]; r.tpitch = s[3];
      r.flash = s[4]; r.hidden = s[5] ? 1 : 0; r.hp = s[6];
      if (s[7]) r.name = s[7];
      r.seen = NS.Game.G.time || 0;
      if (r.x == null) { r.x = r.tx; r.z = r.tz; r.yaw = r.tyaw; }
    },

    tick(dt) {
      const G = NS.Game.G;
      if (!G || !this.started) return;
      this.tickT += dt;
      if (this.role === 'host') {
        if (this.tickT > 1 / 12) { this.tickT = 0; this.broadcastWorld(G); }
      } else if (this.tickT > 1 / 14) {
        this.tickT = 0;
        this.sendState(G);
        this.guestLocal(G);
      }
      this.smoothRemotes(dt, G);
      this.tagT += dt;
      if (this.tagT > 0.1) { this.tagT = 0; this.updateTags(G); }
    },

    sendState(G) {
      const P = G.player;
      NS.NET.send({ t: 'st', s: [
        +P.x.toFixed(2), +P.z.toFixed(2), +P.yaw.toFixed(2), +P.pitch.toFixed(2),
        G.flash ? 1 : 0, G.hidden ? 1 : 0, G.hp, NS.NET.myName
      ] });
    },

    broadcastWorld(G) {
      const P = G.player;
      const pl = [['host', this.r2(P.x), this.r2(P.z), this.r2(P.yaw), this.r2(P.pitch), G.flash ? 1 : 0, G.hidden ? 1 : 0, G.hp]];
      for (const id in this.remote) {
        const r = this.remote[id];
        pl.push([id, this.r2(r.x), this.r2(r.z), this.r2(r.yaw), this.r2(r.pitch), r.flash ? 1 : 0, r.hidden ? 1 : 0, r.hp]);
      }
      const pr = G.proctor ? [this.r2(G.proctor.x), this.r2(G.proctor.z), this.r2(G.proctor.yaw), G.proctor.state, this.r2(G.proctor.alert)] : null;
      const pw = (G.prowlers || []).map(w => [this.r2(w.x), this.r2(w.z), this.r2(w.yaw), w.state]);
      const fu = (G.fuses || []).map(f => f.taken ? 1 : 0);
      NS.NET.broadcast({
        t: 'w', seq: this.seq, hn: NS.NET.myName,
        pl: pl, pr: pr, pw: pw, fu: fu,
        key: (G.key && G.key.taken) ? 1 : 0,
        gate: G.gateOpen ? 1 : 0, door: G.doorOpen || (G.stage && G.stage.door.open) ? 1 : 0,
        fn: G.fuseDone | 0, ai: G.squadCount | 0
      });
    },

    /* ------------------------------------------------------------ 참가 적용 */
    applyWorld(m) {
      const G = NS.Game.G;
      if (!G || !G.stage) return;
      // 사람 실루엣
      const seen = {};
      const selfId = NS.NET.peer && NS.NET.peer.id;
      for (const p of (m.pl || [])) {
        const id = p[0];
        if (id !== 'host' && id === selfId) continue;
        seen[id] = 1;
        let r = this.remote[id];
        if (!r) r = this.remote[id] = { name: '', x: p[1], z: p[2], yaw: p[3], pitch: p[4], hp: p[7], phase: Math.random() * 6 };
        r.tx = p[1]; r.tz = p[2]; r.tyaw = p[3]; r.tpitch = p[4];
        r.flash = p[5]; r.hidden = p[6] ? 1 : 0; r.hp = p[7];
        if (id === 'host') r.name = m.hn || '방장';
        r.seen = G.time || 0;
      }
      for (const id in this.remote) if (!seen[id]) delete this.remote[id];

      // 퓨즈
      if (m.fu && G.fuses) {
        for (let i = 0; i < m.fu.length && i < G.fuses.length; i++) {
          if (m.fu[i] && !G.fuses[i].taken) { G.fuses[i].taken = true; }
        }
        G.fuseDone = G.fuses.filter(f => f.taken).length;
      }
      if (m.key && !G.hasKey) { G.hasKey = true; if (G.key) G.key.taken = true; }
      if (m.gate && !G.gateOpen) { G.stage.gate.open = true; G.stage.gate.col.off = true; G.gateOpen = true; }
      if (m.door && !(G.stage.door.open)) {
        G.stage.door.open = true; G.stage.door.col.off = true;
        if (G.mode === 'play') NS.Game.netWin();
      }
      if (m.ai != null) this.aiCount = m.ai | 0;

      // 그림자 당직자
      if (m.pr) {
        if (!G.proctor) G.proctor = { x: m.pr[0], z: m.pr[1], yaw: 0, state: 'patrol', alert: 0, stun: 0, scale: 1.2, phase: 0, path: null, pathT: 0, pauseT: 0, lastX: 0, lastZ: 0, baseSpeed: 0, chaseSpeed: 0, sight: 1 };
        const pr = G.proctor;
        pr.tx = m.pr[0]; pr.tz = m.pr[1]; pr.tyaw = m.pr[2];
        pr.state = m.pr[3]; pr.alert = m.pr[4];
        if (pr.x == null) { pr.x = pr.tx; pr.z = pr.tz; pr.yaw = pr.tyaw; }
      }
      if (m.pw) {
        if (!G.prowlers) G.prowlers = [];
        for (let i = 0; i < m.pw.length; i++) {
          const e = m.pw[i];
          if (!G.prowlers[i]) G.prowlers[i] = { x: e[0], z: e[1], yaw: 0, state: 'patrol', phase: Math.random() * 6 };
          const w = G.prowlers[i];
          w.tx = e[0]; w.tz = e[1]; w.tyaw = e[2]; w.state = e[3];
        }
        G.prowlers.length = m.pw.length;
      }
      this.updateHud();
    },

    applySquad(m) {
      if (!m || !m.m) return;
      const arr = [];
      for (let i = 0; i < m.m.length; i++) {
        const e = m.m[i];
        arr.push({ id: i, name: (m.nm && m.nm[i]) ? m.nm[i][0] : '', role: '', x: e[0], z: e[1], yaw: e[2], hidden: !!e[3], phase: e[4], vx: 0, vz: 0, flashlight: true });
      }
      if (NS.Squad) { NS.Squad.members = arr; NS.Squad.count = arr.length; }
      NS.Game.G.squadCount = arr.length;
    },

    smoothRemotes(dt, G) {
      const k = Math.min(1, dt * 12);
      for (const id in this.remote) {
        const r = this.remote[id];
        if (r.tx == null) continue;
        r.x += (r.tx - r.x) * k; r.z += (r.tz - r.z) * k;
        let dy = r.tyaw - r.yaw;
        while (dy > Math.PI) dy -= Math.PI * 2;
        while (dy < -Math.PI) dy += Math.PI * 2;
        r.yaw += dy * Math.min(1, dt * 10);
        r.phase = (r.phase || 0) + dt * (Math.hypot(r.tx - r.x, r.tz - r.z) > 0.02 ? 4 : 0.8);
        if (r.seen != null && (G.time || 0) - r.seen > 8) delete this.remote[id];
      }
      if (this.role === 'guest') {
        const kc = Math.min(1, dt * 10);
        if (G.proctor && G.proctor.tx != null) {
          G.proctor.x += (G.proctor.tx - G.proctor.x) * kc;
          G.proctor.z += (G.proctor.tz - G.proctor.z) * kc;
          G.proctor.yaw = G.proctor.tyaw || 0;
          G.proctor.phase = (G.proctor.phase || 0) + dt * 3;
        }
        for (const w of (G.prowlers || [])) {
          if (w.tx == null) continue;
          w.x += (w.tx - w.x) * kc; w.z += (w.tz - w.z) * kc; w.yaw = w.tyaw || 0;
          w.phase = (w.phase || 0) + dt * 3;
        }
      }
    },

    guestLocal(G) {
      // 위험 연출은 참가 화면에서도 로컬로
      let best = 1e9;
      if (G.proctor) best = Math.hypot(G.proctor.x - G.player.x, G.proctor.z - G.player.z);
      for (const w of (G.prowlers || [])) {
        const d = Math.hypot(w.x - G.player.x, w.z - G.player.z);
        if (d < best) best = d;
      }
      if (best < 1e8) {
        G.danger = Math.max(G.danger * 0.92, Math.max(0, 1 - best / 10));
        if (G.proctor && G.proctor.state === 'chase') NS.Audio.loopTo('heartbeat', 0.4 + G.danger * 0.5);
      }
    },

    /* ------------------------------------------------------------ 렌더 연결 */
    pushCompanions(companions, glows, lights, P, G) {
      const qp = NS.qualityParams ? NS.qualityParams() : { lod: 1, cull: 26 };
      for (const id in this.remote) {
        const r = this.remote[id];
        if (!r || r.hp <= 0 || r.hidden) continue;
        const d = Math.hypot(r.x - P.x, r.z - P.z);
        if (d > qp.cull) continue;
        const lod = d < 9 * qp.lod ? 0 : (d < 16 * qp.lod ? 1 : 2);
        companions.push({ x: r.x, z: r.z, yaw: r.yaw, phase: r.phase || 0, lod, d, friend: true, flashlight: !!r.flash });
        if (d < 10) {
          const cols = [[0.55, 0.85, 1.0], [0.62, 1.0, 0.7], [1.0, 0.86, 0.45], [1.0, 0.62, 0.85]];
          const col = cols[(r.colorIdx = r.colorIdx != null ? r.colorIdx : (Object.keys(this.remote).indexOf(id) % 4))];
          glows.push({ x: r.x + Math.sin(r.yaw) * 0.45, y: 1.3, z: r.z + Math.cos(r.yaw) * 0.45, color: col, a: 0.75, size: 0.24 });
          if (r.flash) glows.push({ x: r.x + Math.sin(r.yaw) * 2.6, y: 0.14, z: r.z + Math.cos(r.yaw) * 2.6, color: [0.85, 0.9, 1.0], a: 0.05, size: 1.4 });
        }
      }
      const near = [];
      for (const id in this.remote) {
        const r = this.remote[id];
        if (!r || !r.flash || r.hidden || r.hp <= 0) continue;
        const d = Math.hypot(r.x - P.x, r.z - P.z);
        if (d < 9) near.push({ r, d });
      }
      near.sort((a, b) => a.d - b.d);
      for (const o of near.slice(0, 1)) {
        lights.push({ x: o.r.x + Math.sin(o.r.yaw) * 1.7, y: 1.05, z: o.r.z + Math.cos(o.r.yaw) * 1.7, color: [0.72, 0.86, 1.0], power: 0.9, radius: 3.6, flick: 1, kind: 'friend' });
      }
    },

    updateTags(G) {
      const box = document.getElementById('tags');
      if (!box) return;
      if (G.mode !== 'play') { if (box.style.display !== 'none') box.style.display = 'none'; return; }
      box.style.display = '';
      const proj = this._proj, view = this._view;
      if (!proj || !view) return;
      const W = window.innerWidth, H = window.innerHeight;
      const list = [];
      for (const id in this.remote) {
        const r = this.remote[id];
        if (!r || r.hp <= 0 || r.hidden) continue;
        const d = Math.hypot(r.x - G.cam.pos[0], r.z - G.cam.pos[2]);
        if (d > 16) continue;
        if (d > 3.4 && !NS.LEVEL.lineOfSight(G.stage, G.cam.pos[0], G.cam.pos[2], r.x, r.z)) continue;
        const clip = this.project(proj, view, [r.x, 1.95, r.z]);
        if (!clip) continue;
        list.push({ id, name: r.name || '친구', x: (clip[0] * 0.5 + 0.5) * W, y: (1 - (clip[1] * 0.5 + 0.5)) * H, d });
      }
      const kids = box.children;
      for (let i = 0; i < list.length; i++) {
        let e = kids[i];
        if (!e) { e = document.createElement('div'); e.className = 'tag'; box.appendChild(e); }
        const t = list[i];
        e.textContent = t.name;
        e.style.display = '';
        e.style.transform = 'translate(-50%,-50%) translate(' + t.x.toFixed(1) + 'px,' + t.y.toFixed(1) + 'px)';
        e.style.opacity = String(Math.max(0.18, Math.min(0.9, 1 - t.d / 16)));
      }
      for (let i = list.length; i < kids.length; i++) kids[i].style.display = 'none';
    },

    project(proj, view, p) {
      const v = [
        view[0] * p[0] + view[4] * p[1] + view[8] * p[2] + view[12],
        view[1] * p[0] + view[5] * p[1] + view[9] * p[2] + view[13],
        view[2] * p[0] + view[6] * p[1] + view[10] * p[2] + view[14],
        view[3] * p[0] + view[7] * p[1] + view[11] * p[2] + view[15]
      ];
      const c = [
        proj[0] * v[0] + proj[4] * v[1] + proj[8] * v[2] + proj[12] * v[3],
        proj[1] * v[0] + proj[5] * v[1] + proj[9] * v[2] + proj[13] * v[3],
        proj[2] * v[0] + proj[6] * v[1] + proj[10] * v[2] + proj[14] * v[3],
        proj[3] * v[0] + proj[7] * v[1] + proj[11] * v[2] + proj[15] * v[3]
      ];
      if (c[3] <= 0.05) return null;
      return [c[0] / c[3], c[1] / c[3], c[2] / c[3]];
    },

    setCamMatrices(proj, view) { this._proj = proj; this._view = view; },

    updateHud() {
      const G = NS.Game.G;
      const n = this.total();
      const sq = document.getElementById('squad-n');
      if (sq) sq.textContent = n > 1 ? (n + '인') : '혼자';
      const chip = document.getElementById('net-chip');
      if (chip) chip.textContent = '방 ' + (NS.NET.code || '----');
      const pe = document.getElementById('net-people');
      if (pe) pe.textContent = Object.keys(this.remote).length + 1 + '명 접속';
      const rt = document.getElementById('radio-title');
      if (rt) rt.textContent = n > 1 ? ('무전 · ' + n + '인 연결') : '무전 (아무도 없음)';
    },

    /* 방장 판정 : 그림자 당직자가 가까우면 피해 */
    hostTouchCheck(G) {
      if (this.role !== 'host') return;
      const now = G.time || 0;
      const list = [];
      if (G.proctor && G.proctor.state === 'chase') list.push(G.proctor);
      for (const w of (G.prowlers || [])) if (w.state === 'chase') list.push(w);
      if (!list.length) return;
      for (const id in this.remote) {
        const r = this.remote[id];
        if (!r || r.hp <= 0 || r.hidden) continue;
        for (const m of list) {
          const d = Math.hypot(m.x - r.x, m.z - r.z);
          if (d < 1.2 && (!this.lastHitT[id] || now - this.lastHitT[id] > 2.5)) {
            this.lastHitT[id] = now;
            NS.NET.send({ t: 'hit', n: 1, why: '그림자 당직자에게 붙잡혔다' }, id);
          }
        }
      }
    }
  };

  NS.MP = MP;
})(window.NS);
