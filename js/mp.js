/* =========================================================================
   야간 당직 : 13번 문  —  mp.js
   게임 상태 동기화 : 친구 실루엣·손전등·은신, 문 진행, 퓨즈, 괴물 이벤트, 무전
   방장(host)이 세션의 기준을 잡고, 참가(guest)는 자기 몸만 시뮬레이션한다.
   ========================================================================= */
(function (NS) {
  'use strict';

  const MP = {
    role: 'none',          // 'none' | 'host' | 'guest'
    aiCount: 0,            // 방장이 정한 AI 동료 수
    seq: 0, stage: 1,
    remote: {},            // id → { name, x, z, yaw, pitch, flash, hidden, hp, stage, tx, tz, tyaw, tpitch, seen }
    aiM: [],               // 게스트: 방장이 보낸 AI 동료 위치
    tickT: 0, worldT: 0, sqT: 0, tagT: 0,
    lastHitT: {},
    started: false,
    hostName: '',

    reset() {
      this.remote = {}; this.aiM = []; this.seq = 0; this.stage = 1;
      this.tickT = 0; this.worldT = 0; this.sqT = 0; this.lastHitT = {};
    },

    /* ------------------------------------------------------------ 시작/종료 */
    begin(role, aiCount) {
      this.role = role === 'guest' ? 'guest' : (role === 'host' ? 'host' : 'guest');
      this.aiCount = aiCount | 0;
      this.started = true;
      this.seq = 1; this.stage = 1;
      const G = NS.Game.G;
      G.netRole = this.role;
      if (this.role === 'guest') {
        // 게스트: AI 동료는 방장이 시뮬레이션 → 로컬 시뮬 끔
        G.squadCount = 0;
        NS.Squad.count = 0; NS.Squad.members = [];
      }
    },

    total() {
      const ai = this.role === 'host' ? (NS.Squad.count || 0)
        : Math.max(this.aiM.length || 0, this.hostAi || 0, this.aiCount || 0);
      return 1 + Object.keys(this.remote).length + ai;
    },

    /* ------------------------------------------------------------ 수신 라우팅 */
    onMessage(msg, fromId, name) {
      if (!msg) return;
      const role = NS.NET.role;
      switch (msg.t) {
        case 'welcome':
          this.hostName = msg.name || '방장';
          break;
        case 'start':
          if (role === 'guest') {
            this.begin('guest', msg.ai | 0);
            NS.Game.startGame(msg.ai | 0);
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
        case 'stage':
          if (role === 'guest') { this.seq = msg.seq; this.stage = msg.n; this.remote = {}; NS.Game.netStage(msg.n); }
          break;
        case 'chat':
          NS.Game.netChat(msg.from || '친구', msg.x || '', role === 'guest');
          break;
        case 'cab': {
          const st = NS.Game.G.stage;
          const s = st && st.searchables ? st.searchables[msg.id] : null;
          if (s) s.searched = true;
          if (role === 'host') NS.NET.broadcast(msg);   // 방장이 방 전체로 다시 뿌린다
          break;
        }
        case 'st':
          if (role === 'host') this.readGuestState(fromId, msg.s);
          break;
        case 'door':
          if (role === 'host') NS.Game.netOpenDoor();
          break;
        case 'adv':
          if (role === 'host') NS.Game.netStageAdvance();
          break;
        case 'pick':
          if (role === 'host') NS.Game.netFusePick();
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
          }
          break;
      }
    },

    readGuestState(id, s) {
      if (!s || !Array.isArray(s)) return;
      let r = this.remote[id];
      if (!r) r = this.remote[id] = { name: '', x: s[0], z: s[1], yaw: 0, pitch: 0, flash: 1, hidden: 0, hp: 3, stage: 1, seen: 0 };
      r.tx = s[0]; r.tz = s[1]; r.tyaw = s[2]; r.tpitch = s[3];
      r.flash = s[4]; r.hidden = s[5] ? 1 : 0; r.hp = s[6]; r.stage = s[7];
      if (s[8]) r.name = s[8];
      r.seen = NS.Game.G.time || 0;
      if (r.x == null) { r.x = r.tx; r.z = r.tz; r.yaw = r.tyaw; }
    },

    /* ------------------------------------------------------------ 방장 → 전체 */
    tick(dt) {
      const G = NS.Game.G;
      if (!G || !this.started) return;
      this.tickT += dt; this.worldT += dt; this.sqT += dt;
      if (this.role === 'host') {
        if (G.mode !== 'transition') {
          if (this.tickT > 1 / 14) { this.tickT = 0; this.broadcastWorld(G); }
          if (this.sqT > 1 / 5) { this.sqT = 0; this.broadcastSquad(G); }
        }
      } else {
        if (this.tickT > 1 / 14) { this.tickT = 0; this.sendState(G); }
      }
      this.smoothRemotes(dt, G);
      this.tagT += dt;
      if (this.tagT > 0.08) { this.tagT = 0; this.updateTags(G); }
      if (this.role === 'guest') this.guestLocal(G);
    },

    sendState(G) {
      const P = G.player;
      NS.NET.send({ t: 'st', s: [
        +P.x.toFixed(2), +P.z.toFixed(2), +P.yaw.toFixed(2), +P.pitch.toFixed(2),
        G.flash ? 1 : 0, G.hidden ? 1 : 0, G.hp, G.stageN, NS.NET.myName
      ] });
    },

    broadcastWorld(G) {
      const pl = [];
      const P = G.player;
      pl.push(['host', +P.x.toFixed(2), +P.z.toFixed(2), +P.yaw.toFixed(2), +P.pitch.toFixed(2),
        G.flash ? 1 : 0, G.hidden ? 1 : 0, G.hp]);
      for (const id in this.remote) {
        const r = this.remote[id];
        pl.push([id, this.r2(r.x), this.r2(r.z), this.r2(r.yaw), this.r2(r.pitch), r.flash ? 1 : 0, r.hidden ? 1 : 0, r.hp]);
      }
      const cr = [];
      for (const c of G.creatures) {
        if (!c) continue;
        cr.push([c.kind === 'chase' ? 1 : 0, this.r2(c.x), this.r2(c.z), this.r2(c.yaw), c.scale || 1, this.r2(c.time || 0)]);
      }
      const d = G.stage.door;
      const fu = (G.needsFuse && NS.Squad.fuse) ? [this.r2(NS.Squad.fuse.x), this.r2(NS.Squad.fuse.z), NS.Squad.fuse.taken ? 1 : 0] : null;
      NS.NET.broadcast({
        t: 'w', seq: this.seq, st: G.stageN,
        hn: NS.NET.myName,
        door: d.open ? 1 : 0, ang: this.r2(d.angle),
        ev: G.evt || '', ep: G.evtPhase || '',
        cr: cr, pl: pl, fu: fu, has: G.hasFuse ? 1 : 0,
        an: (G.anomaly && G.anomaly.active) ? 1 : 0,
        ai: G.squadCount | 0, anom: G.anomalyState,
        cs: this.searchedIds(G)
      });
    },

    /* 이미 뒤진 캐비닛 번호 — 참가 화면에도 같은 상태로 보이게 */
    searchedIds(G) {
      const out = [];
      const list = (G.stage && G.stage.searchables) || [];
      for (let i = 0; i < list.length; i++) if (list[i].searched) out.push(i);
      return out;
    },

    broadcastSquad(G) {
      const m = [];
      const list = NS.Squad.members || [];
      for (const s of list) m.push([this.r2(s.x), this.r2(s.z), this.r2(s.yaw), s.hidden ? 1 : 0, this.r2(s.phase || 0)]);
      const msg = { t: 'sq', m: m };
      // 이름·역할은 바뀔 때만 함께 보낸다 (참가 화면 이름표용)
      const key = list.map(s => (s.name || '') + '|' + (s.role || '')).join(',');
      if (key !== this._nmKey) {
        this._nmKey = key;
        msg.nm = list.map(s => [s.name || '', s.role || '']);
      }
      NS.NET.broadcast(msg);
    },

    r2(v) { return Math.round((v || 0) * 100) / 100; },

    // 방장: 모두의 문 진행을 하나로 (seq 로 순서 보장)
    advance(n) {
      if (this.role !== 'host') return;
      this.seq++;
      this.stage = n;
      NS.NET.broadcast({ t: 'stage', n: n, seq: this.seq });
    },

    /* ------------------------------------------------------------ 참가 측 적용 */
    applyWorld(m) {
      const G = NS.Game.G;
      if (!G || G.mode === 'boot') return;
      if (m.seq !== this.seq) {
        this.seq = m.seq;
        this.stage = m.st;
        this.remote = {};
        NS.Game.netStage(m.st);
        return;
      }
      if (G.mode === 'transition') return;
      this.stage = m.st;
      if (G.stageN !== m.st) { this.remote = {}; NS.Game.netStage(m.st); return; }
      this.hostAi = m.ai | 0;
      const d = G.stage.door;
      if (m.door && !d.open) {
        d.open = true;
        // 마지막 문은 방장이 열면 모두의 엔딩
        if (d.final && NS.Game.netWin) NS.Game.netWin();
      }
      if (m.ang != null && d.open) d.angle = m.ang;
      G.sessionHasFuse = !!m.has;
      G.hasFuse = !!m.has;

      // 이미 뒤진 캐비닛
      if (m.cs && m.cs.length) {
        for (const i of m.cs) {
          const s = (G.stage.searchables || [])[i];
          if (s) s.searched = true;
        }
      }

      if (G.needsFuse && m.fu) {
        const f = NS.Squad.fuse || (NS.Squad.fuse = { x: m.fu[0], z: m.fu[1], y: 0.55, taken: false, prog: 0 });
        f.x = m.fu[0]; f.z = m.fu[1]; f.taken = !!m.fu[2];
        if (f.taken) G.hasFuse = G.hasFuse || !!m.has;
      }

      // 이벤트 상태 반영
      if ((m.ev || '') !== (G.evt || '') || (m.ep || '') !== (G.evtPhase || '')) {
        NS.Game.netEvent(m.ev || null, m.ep || '');
      }
      if (m.anom === 'dead' && G.anomalyState === 'active') {
        G.anomalyState = 'dead';
        if (G.anomaly) { G.anomaly.active = false; G.anomaly.dissolve = 1; }
      }

      // 괴물(러시/추격)은 방장 기준
      const now = G.time || 0;
      const cr = [];
      for (const e of m.cr) {
        cr.push({
          kind: e[0] ? 'chase' : 'rush', x: e[1], z: e[2], yaw: e[3], scale: e[4] || 1,
          time: e[5] || 0, tx: e[1], tz: e[2], tyaw: e[3], lean: e[0] ? 0.12 : 0.35,
          arms: 1, alpha: 1, speed: 0.6
        });
      }
      G.creatures = cr;

      // 플레이어 실루엣
      const seen = {};
      const selfId = NS.NET.peer && NS.NET.peer.id;
      for (const p of m.pl) {
        const id = p[0];
        if (id !== 'host' && id === selfId) continue;   // 내 몸은 카메라라 그림 안 함
        seen[id] = 1;
        let r = this.remote[id];
        if (!r) r = this.remote[id] = { name: '', x: p[1], z: p[2], yaw: p[3], pitch: p[4], hp: p[7], phase: Math.random() * 6 };
        r.tx = p[1]; r.tz = p[2]; r.tyaw = p[3]; r.tpitch = p[4];
        r.flash = p[5]; r.hidden = p[6] ? 1 : 0; r.hp = p[7];
        if (id === 'host') r.name = m.hn || '방장';
        r.seen = now;
        if (id === 'host') r.isHost = true;
      }
      for (const id in this.remote) if (!seen[id]) delete this.remote[id];
    },

    applySquad(m) {
      if (!m || !m.m) return;
      this.aiM = m.m;
      const arr = [];
      const nm = m.nm || null;
      for (let i = 0; i < m.m.length; i++) {
        const e = m.m[i];
        arr.push({
          id: i, name: nm && nm[i] ? nm[i][0] : '', role: nm && nm[i] ? nm[i][1] : '',
          x: e[0], z: e[1], yaw: e[2], hidden: !!e[3], phase: e[4],
          vx: 0, vz: 0, flash: true, ai: true
        });
      }
      NS.Squad.members = arr;
      NS.Squad.count = arr.length;
      // 참가 화면에서도 AI 동료를 그린다 (렌더·이름표 코드가 squadCount 를 본다)
      if (NS.Game && NS.Game.G) NS.Game.G.squadCount = arr.length;
    },

    /* ------------------------------------------------------------ 부드럽게 */
    smoothRemotes(dt, G) {
      const k = Math.min(1, dt * 12);
      for (const id in this.remote) {
        const r = this.remote[id];
        if (r.tx == null) continue;
        r.x += (r.tx - r.x) * k;
        r.z += (r.tz - r.z) * k;
        let dy = r.tyaw - r.yaw;
        while (dy > Math.PI) dy -= Math.PI * 2;
        while (dy < -Math.PI) dy += Math.PI * 2;
        r.yaw += dy * Math.min(1, dt * 10);
        r.phase = (r.phase || 0) + dt * (Math.hypot(r.tx - r.x, r.tz - r.z) > 0.02 ? 4 : 0.8);
        if (r.seen != null && (G.time || 0) - r.seen > 6) delete this.remote[id];
      }
      if (this.role === 'guest') {
        const kc = Math.min(1, dt * 14);
        for (const c of G.creatures) {
          if (c.tx == null) continue;
          c.x += (c.tx - c.x) * kc; c.z += (c.tz - c.z) * kc; c.yaw = c.tyaw;
        }
      }
    },

    guestLocal(G) {
      // 위험도(심장 소리) + 추격자 근접 표시는 방장 화면과 별개로 로컬 계산
      let best = 1e9;
      for (const c of G.creatures) {
        const d = Math.hypot(c.x - G.player.x, c.z - G.player.z);
        if (d < best) best = d;
      }
      if (best < 1e8) {
        G.danger = Math.max(G.danger * 0.9, Math.max(0, 1 - best / 9));
        if (G.chase) NS.Audio.loopTo('heartbeat', 0.3 + G.danger * 0.6);
      }
      // 퓨즈 줍기 요청 (방장이 확정)
      const f = NS.Squad.fuse;
      if (G.needsFuse && !G.hasFuse && f && !f.taken) {
        if (Math.hypot(G.player.x - f.x, G.player.z - f.z) < 1.2) {
          this.pickT = (this.pickT || 0) + 1;
          if (this.pickT % 20 === 1) NS.NET.send({ t: 'pick' });
        }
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
        companions.push({ x: r.x, z: r.z, yaw: r.yaw, phase: r.phase || 0, lod: lod, d: d, friend: true });
        if (d < 10) {
          const cols = [[0.55, 0.85, 1.0], [0.62, 1.0, 0.7], [1.0, 0.86, 0.45], [1.0, 0.62, 0.85]];
          const col = cols[(r.colorIdx = r.colorIdx != null ? r.colorIdx : (Object.keys(this.remote).indexOf(id) % 4))];
          glows.push({ x: r.x + Math.sin(r.yaw) * 0.45, y: 1.30, z: r.z + Math.cos(r.yaw) * 0.45, color: col, a: 0.8, size: 0.24 });
          if (r.flash) {
            glows.push({ x: r.x + Math.sin(r.yaw) * 2.6, y: 0.14, z: r.z + Math.cos(r.yaw) * 2.6, color: [0.85, 0.9, 1.0], a: 0.05, size: 1.4 });
          }
        }
      }
      // 친구 손전등 (가까운 2명만 실제 조명)
      const near = [];
      for (const id in this.remote) {
        const r = this.remote[id];
        if (!r || !r.flash || r.hidden || r.hp <= 0) continue;
        const d = Math.hypot(r.x - P.x, r.z - P.z);
        if (d < 9) near.push({ r: r, d: d });
      }
      near.sort((a, b) => a.d - b.d);
      for (const o of near.slice(0, 2)) {
        lights.push({
          x: o.r.x + Math.sin(o.r.yaw) * 1.7, y: 1.05, z: o.r.z + Math.cos(o.r.yaw) * 1.7,
          color: [0.72, 0.86, 1.0], power: 0.9, radius: 3.6, flick: 1, kind: 'friend'
        });
      }
    },

    /* ------------------------------------------------------------ 이름표 */
    updateTags(G) {
      const box = document.getElementById('tags');
      if (!box) return;
      if (G.mode !== 'play') { if (box.style.display !== 'none') box.style.display = 'none'; return; }
      box.style.display = '';
      const cam = G.cam, proj = this._proj, view = this._view;
      if (!proj || !view) return;
      const W = window.innerWidth, H = window.innerHeight;
      const list = [];
      for (const id in this.remote) {
        const r = this.remote[id];
        if (!r || r.hp <= 0 || r.hidden) continue;
        const d = Math.hypot(r.x - cam.pos[0], r.z - cam.pos[2]);
        if (d > 16) continue;
        if (d > 3.2 && !NS.LEVEL.lineOfSight(G.stage, cam.pos[0], cam.pos[2], r.x, r.z)) continue;
        const clip = this.project(proj, view, [r.x, 1.95, r.z]);
        if (!clip) continue;
        list.push({ id: id, name: r.name || '친구', x: (clip[0] * 0.5 + 0.5) * W, y: (1 - (clip[1] * 0.5 + 0.5)) * H, d: d });
      }
      // DOM 재사용
      const kids = box.children;
      for (let i = 0; i < list.length; i++) {
        let el = kids[i];
        if (!el) {
          el = document.createElement('div');
          el.className = 'tag';
          box.appendChild(el);
        }
        const t = list[i];
        el.textContent = t.name;
        el.style.transform = 'translate(-50%,-50%) translate(' + t.x.toFixed(1) + 'px,' + t.y.toFixed(1) + 'px)';
        el.style.opacity = String(Math.max(0.18, Math.min(0.9, 1 - t.d / 16)));
      }
      for (let i = list.length; i < kids.length; i++) kids[i].style.display = 'none';
      for (let i = 0; i < list.length; i++) kids[i].style.display = '';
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

    /* ------------------------------------------------------------ 방장 판정 */
    // 러시: 숨지 않은 사람에게 피해
    hostRushResolve(G, localHidden) {
      if (this.role !== 'host') return;
      for (const id in this.remote) {
        const r = this.remote[id];
        if (!r || r.hp <= 0) continue;
        if (!r.hidden) NS.NET.send({ t: 'hit', n: 1, why: '러시에게 붙잡혔다' }, id);
      }
    },

    // 추격: 괴물이 가까우면 피해 (0.6초 쿨다운)
    hostChaseCheck(G) {
      if (this.role !== 'host' || !G.monster) return;
      const M = G.monster, now = G.time || 0;
      for (const id in this.remote) {
        const r = this.remote[id];
        if (!r || r.hp <= 0) continue;
        const d = Math.hypot(M.x - r.x, M.z - r.z);
        if (d < 1.15 && (!this.lastHitT[id] || now - this.lastHitT[id] > 1.2)) {
          this.lastHitT[id] = now;
          NS.NET.send({ t: 'hit', n: 3, why: '그림자에게 잡혔다' }, id);
        }
      }
    },

    /* ------------------------------------------------------------ 무전 */
    chat(text) {
      const name = NS.NET.myName || '나';
      const line = name + ': ' + text;
      NS.Game.netChat(name, text, this.role === 'guest' ? true : false);
      if (this.role === 'host') NS.NET.broadcast({ t: 'chat', from: name, x: text });
      else if (this.role === 'guest') NS.NET.send({ t: 'chat', from: name, x: text });
      return line;
    }
  };

  NS.MP = MP;
})(window.NS);
