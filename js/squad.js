/* =========================================================================
   야간 당직 : 13번 문  —  squad.js
   AI 동료(0~29명) · 무전 명령 · 퓨즈 수색 · 자동 플레이
   ========================================================================= */
(function (NS) {
  'use strict';
  const { LEVEL } = NS;
  const { collide, pointOnPath, pathLength } = LEVEL;

  const NAMES = ['도현', '서준', '민재', '하윤', '지우', '예린', '태오', '수빈', '유진', '현수',
    '지호', '아린', '건우', '소율', '재윤', '다은', '시우', '나윤', '준혁', '채원',
    '우진', '서아', '민준', '지안', '태윤', '하린', '도윤', '은서', '정우'];

  const SQUAD = {
    members: [], count: 0, mode: 'follow', fuse: null, fuseTaken: false, fuseHolder: null,
    log: [], sayCooldown: 0, stuckTimer: 0, voiceLine: null,
    searchTargets: [], onSay: null,

    reset(count, stage, player) {
      this.count = Math.max(0, Math.min(29, count | 0));
      this.members = [];
      this.mode = 'follow';
      this.fuseTaken = false; this.fuseHolder = null;
      this.log = []; this.sayCooldown = 0;
      const total = stage.totalLength;
      for (let i = 0; i < this.count; i++) {
        const slot = (i % 2 ? 1 : -1) * (1.7 + Math.floor(i / 2) * 1.25);
        const side = (i % 2 ? 1 : -1) * 0.9;
        const p = pointOnPath(stage.path, Math.max(0.4, Math.min(total - 0.8, 1.4 + Math.abs(slot) * (slot < 0 ? -1 : 1))));
        this.members.push({
          id: i, name: NAMES[i % NAMES.length] + (i >= NAMES.length ? ' ' + (1 + Math.floor(i / NAMES.length)) : ''),
          x: p.x + side, z: p.z, yaw: player.yaw, vx: 0, vz: 0,
          speed: 2.3 + Math.random() * 0.5, mode: 'follow', hidden: false,
          phase: Math.random() * 6.28, say: '', sayT: 0, stuck: 0, lastX: p.x, lastZ: p.z,
          alive: true, flashlight: true
        });
      }
      // 퓨즈 (잠긴 문이 있는 스테이지)
      const needs = [4, 8, 12].includes(stage.n);
      this.fuse = null;
      if (needs) {
        const d = total * (0.42 + Math.random() * 0.22);
        const p = pointOnPath(stage.path, d), q = pointOnPath(stage.path, d + 1);
        const yaw = Math.atan2(q.x - p.x, q.z - p.z);
        this.fuse = {
          x: p.x + Math.cos(yaw) * 0.9, z: p.z - Math.sin(yaw) * 0.9,
          y: 0.55, prog: d, taken: false, by: null
        };
      }
      this.searchTargets = [];
    },

    /* -------- 무전/대사 -------- */
    say(text, force) {
      if (this.sayCooldown > 0 && !force) return;
      this.sayCooldown = 3.2;
      const who = this.members.length ? this.members[Math.floor(Math.random() * this.members.length)].name : null;
      const line = who ? who + ': ' + text : text;
      this.log.push({ t: Date.now(), text: line, who });
      if (this.log.length > 40) this.log.shift();
      this.voiceLine = { text: line, t: 3.6 };
      if (this.onSay) this.onSay(line);
    },

    event(type) {
      switch (type) {
        case 'rush':
          this.say(this.count > 6 ? '불 꺼진다! 다들 사물함으로!' : '야, 불 깜빡인다 — 빨리 사물함 숨어!', true);
          for (const m of this.members) {
            const lk = this.nearestLocker(m);
            if (lk && lk.d < 2.2) { m.hidden = true; m.hideUntil = 5.5; }
            else m.mode = 'cover';
          }
          break;
        case 'whisper':
          this.say('뒤에 뭔가 있어!! 돌아봐!', true);
          break;
        case 'anomaly':
          this.say('보지 마… 고개 숙여.', true);
          break;
        case 'chase':
          this.say(this.count > 8 ? '뛰어! 전부 뛰어!!' : '뛰어! 13번 문까지!', true);
          break;
        case 'door':
          this.say('여기 느낌 안 좋은데… 조심해.', true);
          break;
        case 'fuse':
          this.say('퓨즈 찾았다! 이리 와.', true);
          break;
        case 'fuseNeed':
          this.say('이 문은 전원이 없어. 퓨즈를 찾아야 해.', true);
          break;
        case 'safe':
          this.say('…지나갔다. 숨 내쉬어.', true);
          break;
      }
    },

    nearestLocker(m) {
      const S = NS.G.stage;
      if (!S) return null;
      let best = null, bd = 1e9;
      for (const l of S.lockers) {
        const d = Math.hypot(l.x - m.x, l.z - m.z);
        if (d < bd) { bd = d; best = l; }
      }
      return best ? { l: best, d: bd } : null;
    },

    command(cmd) {
      this.mode = cmd;
      for (const m of this.members) { m.mode = cmd; m.hidden = false; }
      const replies = {
        follow: '따라갈게. 뒤 조심해.',
        scatter: '흩어져서 퓨즈 찾아볼게!',
        cover: '알았어, 조심할게. 숨을 곳 볼게.',
        lead: '내가 앞에 설게. 따라와.'
      };
      this.say(replies[cmd] || '알았어.', true);
    },

    parse(text) {
      const t = (text || '').replace(/\s+/g, '');
      if (!t) return null;
      if (/따라|모여|집결|붙어|도와/.test(t)) return 'follow';
      if (/흩어|찾아|수색|탐색|퍼져|퓨즈/.test(t)) return 'scatter';
      if (/숨|조심|은신|피해|엄폐/.test(t)) return 'cover';
      if (/앞|선두|먼저|가줘|리드/.test(t)) return 'lead';
      return null;
    },

    /* -------- 업데이트 -------- */
    update(dt, G) {
      if (this.sayCooldown > 0) this.sayCooldown -= dt;
      if (this.voiceLine) { this.voiceLine.t -= dt; if (this.voiceLine.t <= 0) this.voiceLine = null; }
      if (!this.members.length) return;
      const S = G.stage, P = G.player;
      const total = S.totalLength;
      const pprog = this.progressOf(P.x, P.z);

      for (let i = 0; i < this.members.length; i++) {
        const m = this.members[i];
        if (m.hideUntil != null) { m.hideUntil -= dt; if (m.hideUntil <= 0) { m.hidden = false; m.hideUntil = null; } }

        // 목표 지점 결정
        let tx, tz;
        if (m.mode === 'follow' || (!G.chase && this.mode === 'follow')) {
          const slot = (i % 2 ? 1 : -1) * (1.8 + Math.floor(i / 2) * 1.25);
          const side = (i % 2 ? 1 : -1) * (0.85 + (i % 3) * 0.15);
          const p = pointOnPath(S.path, Math.max(0.35, Math.min(S.totalLength - 0.6, pprog + slot)));
          const yawP = P.yaw;
          tx = p.x + Math.cos(yawP) * side;
          tz = p.z - Math.sin(yawP) * side;
        } else if (m.mode === 'lead') {
          const off = 2.6 + (i % 5) * 0.7;
          const p = pointOnPath(S.path, Math.min(total - 0.5, pprog + off));
          tx = p.x + Math.cos(P.yaw) * (((i % 3) - 1) * 0.6);
          tz = p.z - Math.sin(P.yaw) * (((i % 3) - 1) * 0.6);
        } else if (m.mode === 'cover') {
          const lk = this.nearestLocker(m);
          if (lk) { tx = lk.l.fx; tz = lk.l.fz; }
          else { tx = P.x; tz = P.z; }
        } else { // scatter
          if (this.fuse && !this.fuse.taken && !this.fuseTaken) { tx = this.fuse.x; tz = this.fuse.z; }
          else {
            if (!m.searchPt) {
              const d = Math.random() * total;
              const p = pointOnPath(S.path, d);
              m.searchPt = { x: p.x + (Math.random() - 0.5) * 1.6, z: p.z + (Math.random() - 0.5) * 1.6 };
            }
            tx = m.searchPt.x; tz = m.searchPt.z;
            if (Math.hypot(m.x - tx, m.z - tz) < 0.6) m.searchPt = null;
          }
        }

        // 퓨즈 획득
        if (this.fuse && !this.fuse.taken) {
          if (Math.hypot(m.x - this.fuse.x, m.z - this.fuse.z) < 0.9) {
            this.fuse.taken = true; this.fuse.by = m.id; this.fuseHolder = m;
            m.carry = true;
            this.say('찾았다! 퓨즈. 이리 와.', true);
            G.fuseFound = true;
          }
        }
        if (m.carry) {
          tx = P.x; tz = P.z;
          if (Math.hypot(m.x - P.x, m.z - P.z) < 1.6) {
            m.carry = false; G.hasFuse = true; this.fuseTaken = true;
            this.say('퓨즈 여기! 문 열 수 있어.', true);
          }
        }

        // 이동
        let dx = tx - m.x, dz = tz - m.z;
        const dist = Math.hypot(dx, dz);
        if (m.hidden) { m.vx = m.vz = 0; }
        else if (dist > 0.35) {
          const want = Math.min(m.speed * (dist > 7 ? 1.5 : 1), 4.6);
          dx /= dist; dz /= dist;
          m.vx += (dx * want - m.vx) * Math.min(1, dt * 6);
          m.vz += (dz * want - m.vz) * Math.min(1, dt * 6);
          const r = collide(S, m.x + m.vx * dt, m.z + m.vz * dt, 0.26);
          m.x = r.x; m.z = r.z;
          m.yaw = Math.atan2(m.vx, m.vz);
        } else {
          m.vx *= 0.8; m.vz *= 0.8;
          m.yaw += (Math.atan2(P.x - m.x, P.z - m.z) - m.yaw) * Math.min(1, dt * 2) * 0.2;
        }
        m.phase += dt * (0.8 + Math.hypot(m.vx, m.vz) * 2.2);

        // 플레이어/동료와 겹치지 않게
        let sx = 0, sz = 0;
        const pdx = m.x - P.x, pdz = m.z - P.z;
        const pdist = Math.hypot(pdx, pdz);
        const minD = 2.15;
        if (pdist < minD && pdist > 1e-3) {
          const k = (minD - pdist) / pdist;
          m.x += pdx * k; m.z += pdz * k;
        }
        // 시야 정면을 가리지 않게
        if (pdist < 4.0 && pdist > 1e-3) {
          const fx = Math.sin(P.yaw), fz = Math.cos(P.yaw);
          const dot = (-pdx * fx - pdz * fz) / pdist;
          if (dot > 0.2) {
            const side = (i % 2 ? 1 : -1);
            const rx = Math.cos(P.yaw) * side, rz = -Math.sin(P.yaw) * side;
            m.x += rx * dt * 3.4; m.z += rz * dt * 3.4;
          }
        }
        if (i > 0) {
          const prev = this.members[i - 1];
          const ddx = m.x - prev.x, ddz = m.z - prev.z;
          const dd = Math.hypot(ddx, ddz);
          if (dd < 0.55 && dd > 1e-3) {
            const k = (0.55 - dd) / dd * 0.5;
            m.x += ddx * k; m.z += ddz * k;
          }
        }
        const rr = collide(S, m.x, m.z, 0.24);
        m.x = rr.x; m.z = rr.z;

        // 멀어지면 뒤에서 따라잡기
        const pd = Math.hypot(m.x - P.x, m.z - P.z);
        if (pd > 17 || (pd > 9 && dist > 6)) {
          m.stuck += dt;
          if (m.stuck > 1.6) {
            const p = pointOnPath(S.path, Math.max(0.4, pprog - 3 - Math.random() * 3));
            m.x = p.x + (Math.random() - 0.5); m.z = p.z + (Math.random() - 0.5);
            m.stuck = 0; m.searchPt = null;
          }
        } else m.stuck = 0;
      }

      // 플레이어가 퓨즈 근처면 줍기
      if (this.fuse && !this.fuse.taken && Math.hypot(P.x - this.fuse.x, P.z - this.fuse.z) < 1.2) {
        this.fuse.taken = true; G.hasFuse = true; this.fuseTaken = true;
        this.say('퓨즈 챙겼어.', true);
      }
    },

    progressOf(x, z) {
      const S = NS.G.stage;
      let best = 0, bd = 1e9, acc = 0;
      const p = S.path;
      for (let i = 1; i < p.length; i++) {
        const a = p[i - 1], c = p[i];
        const vx = c.x - a.x, vz = c.z - a.z;
        const len = Math.hypot(vx, vz) || 1;
        let t = ((x - a.x) * vx + (z - a.z) * vz) / (len * len);
        t = Math.max(0, Math.min(1, t));
        const px = a.x + vx * t, pz = a.z + vz * t;
        const d = Math.hypot(x - px, z - pz);
        if (d < bd) { bd = d; best = acc + len * t; }
        acc += len;
      }
      return best;
    },

    /* -------- 자동 플레이 봇 -------- */
    bot: { target: null, mode: 'advance', stuck: 0, decision: 0 },

    autoPlay(dt, G) {
      const P = G.player, S = G.stage, B = this.bot;
      const out = { mx: 0, my: 0, sprint: false, yaw: null, pitch: null, interact: false };
      B.decision -= dt;
      const pprog = this.progressOf(P.x, P.z);

      // 위험 대응
      if (G.evt === 'rush' && G.evtPhase === 'warn' && !G.hidden) {
        const lk = this.nearestLocker({ x: P.x, z: P.z });
        if (lk) {
          const d = Math.hypot(P.x - lk.l.fx, P.z - lk.l.fz);
          if (d < 1.7) { out.interact = true; out.mx = 0; out.my = 0; }
          else {
            out.yaw = Math.atan2(lk.l.fx - P.x, lk.l.fz - P.z);
            out.my = 1; out.sprint = true;
          }
          return out;
        }
      }
      if (G.hidden) {
        if (G.evt === 'rush' && G.evtPhase === 'pass') return out;
        if (!G.evt) { out.interact = true; return out; }
        return out;
      }
      if (G.evt === 'whisper' && G.evtPhase === 'warn') {
        const src = G.evtData ? G.evtData.srcYaw : P.yaw + Math.PI;
        out.yaw = src; out.pitch = 0;
        if (!G.flash) out.interact = false;
        return out;
      }
      if (G.anomaly && G.anomaly.active && G.anomaly.gaze > 0.15) {
        out.pitch = -0.95;
        out.yaw = this.yawTo(P, S.door.x, S.door.z, pprog, S);
        out.my = 1;
        return out;
      }

      // 목표: 퓨즈 → 문
      let target = null;
      if (G.needsFuse && !G.hasFuse) {
        if (this.fuse && !this.fuse.taken) target = { x: this.fuse.x, z: this.fuse.z, prog: this.fuse.prog };
        else {
          // 동료가 가져오는 중 → 잠시 대기하며 문 쪽으로
          target = { x: S.door.x, z: S.door.z, prog: S.totalLength };
        }
      } else {
        target = { x: S.door.x, z: S.door.z, prog: S.totalLength };
      }

      const dDoor = Math.hypot(P.x - S.door.x, P.z - S.door.z);
      if (dDoor < 2.2 && S.door.open) { out.my = 1; return out; }
      if (dDoor < 2.4 && !S.door.open) { out.interact = true; out.my = 0; return out; }

      out.yaw = this.yawTo(P, target.x, target.z, pprog, S);
      out.my = 1;
      const far = Math.hypot(target.x - P.x, target.z - P.z);
      out.sprint = G.chase || far > 7;
      return out;
    },

    yawTo(P, tx, tz, pprog, S) {
      // 경로를 따라 다음 웨이포인트를 향해 (코너에서 막히지 않게)
      const total = S.totalLength;
      const dDoor = Math.hypot(P.x - S.door.x, P.z - S.door.z);
      if (dDoor < 4) return Math.atan2(S.door.x - P.x, S.door.z - P.z);
      const look = Math.min(total, pprog + 3.2);
      const p = pointOnPath(S.path, look);
      let ax = p.x - P.x, az = p.z - P.z;
      if (Math.hypot(ax, az) < 0.4) { ax = tx - P.x; az = tz - P.z; }
      return Math.atan2(ax, az);
    }
  };

  NS.Squad = SQUAD;
})(window.NS);
