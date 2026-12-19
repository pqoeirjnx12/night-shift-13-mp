/* =========================================================================
   야간 당직 : 13번 문  —  squad.js
   AI 동료(0~29명) · 자율 행동(정찰/수색/경계) · 무전 대화 · 세부 명령 · 자동 플레이

   기본 모드는 'free' — 시작부터 동료들이 플레이어 뒤에 줄 서지 않고
   복도 전체에 흩어져 각자 앞쪽 정찰, 벽·사물함 수색, 문 앞 확인, 뒤쪽 경계를 한다.
   위험(러시/속삭임/이상현상)에는 알아서 가까운 사물함으로 달려가 숨고,
   지나가면 다시 나와 하던 일을 이어간다.
   ========================================================================= */
(function (NS) {
  'use strict';
  const { LEVEL } = NS;
  const { collide, pointOnPath, lineOfSight } = LEVEL;

  const NAMES = ['도현', '서준', '민재', '하윤', '지우', '예린', '태오', '수빈', '유진', '현수',
    '지호', '아린', '건우', '소율', '재윤', '다은', '시우', '나윤', '준혁', '채원',
    '우진', '서아', '민준', '지안', '태윤', '하린', '도윤', '은서', '정우'];

  /* 역할 — 자율 모드에서 각자 맡는 일 */
  const ROLES = ['scout', 'sweep', 'flank', 'rear', 'doorcheck', 'sweep', 'scout', 'flank'];
  const ROLE_KO = {
    scout: '앞 정찰', sweep: '수색', flank: '뒤따름', rear: '뒤 경계', doorcheck: '문 확인'
  };

  const clamp = (v, a, b) => (v < a ? a : v > b ? b : v);
  const angNorm = a => { while (a > Math.PI) a -= Math.PI * 2; while (a < -Math.PI) a += Math.PI * 2; return a; };
  const pick = (arr) => arr[(Math.random() * arr.length) | 0];

  /* 경로 위 d 지점에서 진행 방향 기준 옆으로 s 만큼 */
  function sideAt(stage, d, s) {
    const total = stage.totalLength;
    const a = pointOnPath(stage.path, clamp(d, 0.2, total - 0.2));
    const b = pointOnPath(stage.path, clamp(d + 0.7, 0.3, total));
    let yaw = Math.atan2(b.x - a.x, b.z - a.z);
    if (!isFinite(yaw)) yaw = 0;
    return { x: a.x + Math.cos(yaw) * s, z: a.z - Math.sin(yaw) * s, yaw: yaw };
  }

  const SQUAD = {
    members: [], count: 0, mode: 'free', fuse: null, fuseTaken: false, fuseHolder: null,
    log: [], sayCooldown: 0, voiceLine: null, onSay: null,
    searchables: [], spacer: 2.15, lookbackT: 0, orderT: 0, lastTalkT: -99,
    seeker: null,

    reset(count, stage, player) {
      this.count = Math.max(0, Math.min(29, count | 0));
      this.members = [];
      // 자동 플레이 봇도 층마다 초기화 (이전 층의 정체 판정이 남지 않게)
      this.bot = { target: null, mode: 'advance', stuck: 0, decision: 0, lastProg: null, stuckT: 0, dodgeT: 0, dodgeDir: 1 };
      this.mode = 'free';
      this.fuseTaken = false; this.fuseHolder = null; this.seeker = null;
      this.log = []; this.sayCooldown = 0; this.voiceLine = null;
      this.lookbackT = 0; this.orderT = 0; this.spacer = 2.15;
      const total = stage.totalLength;
      const pprog = this.progressOf(player.x, player.z, stage);
      this.searchables = (stage.searchables || []).map((s, i) => ({ s, id: i, done: false, by: null }));

      for (let i = 0; i < this.count; i++) {
        const role = this.count === 1 ? 'flank' : ROLES[i % ROLES.length];
        const bias = ((i * 0.618) % 1) * 2 - 1;               // -1..1 고정 편향
        const side = (i % 2 ? 1 : -1);
        // 시작 위치 — 플레이어 주변이 아니라 복도 앞뒤로 흩어 놓는다
        const spread = role === 'scout' ? 8 + Math.abs(bias) * 10
          : role === 'rear' ? -(4 + Math.abs(bias) * 7)
            : role === 'doorcheck' ? total - 3
          : role === 'flank' ? -(2.4 + Math.abs(bias) * 4)
                : 4.5 + Math.abs(bias) * 8;
        const d = clamp(pprog + spread, 1.0, total - 1.2);
        const p = sideAt(stage, d, side * (0.35 + (i % 3) * 0.3));
        // 시작부터 카메라 앞을 막지 않게 — 정면 5m 이내면 뒤로 물린다
        const fdx = p.x - player.x, fdz = p.z - player.z;
        const fdep = fdx * Math.sin(player.yaw) + fdz * Math.cos(player.yaw);
        if (fdep > 0 && Math.hypot(fdx, fdz) < 5.5) {
          const q = sideAt(stage, clamp(pprog - (2 + (i % 4) * 1.1), 0.8, total - 1.2), side * 0.8);
          p.x = q.x; p.z = q.z;
        }
        this.members.push({
          id: i,
          name: NAMES[i % NAMES.length] + (i >= NAMES.length ? ' ' + (1 + Math.floor(i / NAMES.length)) : ''),
          x: p.x, z: p.z, yaw: p.yaw + (Math.random() - 0.5) * 0.6, vx: 0, vz: 0,
          speed: 2.15 + Math.random() * 0.55, role: role, state: 'explore',
          bias: bias, side: side, thinkT: 0.4 + Math.random() * 1.6,
          tx: p.x, tz: p.z, hasTarget: false,
          phase: Math.random() * 6.28, say: '', sayT: 0, stuck: 0, lastX: p.x, lastZ: p.z,
          alive: true, flashlight: Math.random() > 0.12, crouch: 0,
          hidden: false, hideUntil: null, carry: null, searchT: 0, searchId: -1,
          quietT: 0, sprintT: 0, lookT: 0, doorT: 0, variant: i % 4,
          pace: 0.9 + Math.random() * 0.3, status: '수색 중', fleeT: 0, dodgeT: 0, dodgeDir: i % 2 ? 1 : -1
        });
      }

      // 이미 사망한 동료는 리스폰·층 이동 후에도 되살아나지 않는다
      const deadSet = NS.G && NS.G.squadDead;
      if (deadSet && deadSet.size) {
        for (const m of this.members) if (deadSet.has(m.id)) {
          m.alive = false; m.state = 'dead'; m.status = '사망';
          m.hidden = false; m.hideUntil = null; m.vx = 0; m.vz = 0; m.carry = null;
        }
      }
      if (NS.G) NS.G.squadAlive = this.members.filter(m => m.alive).length;

      // 퓨즈 (잠긴 문이 있는 스테이지)
      const needs = [4, 8, 12].includes(stage.n);
      this.fuse = null;
      if (needs) {
        const d = total * (0.40 + Math.random() * 0.22);
        const p = pointOnPath(stage.path, d), q = pointOnPath(stage.path, d + 1);
        const yaw = Math.atan2(q.x - p.x, q.z - p.z);
        this.fuse = {
          x: p.x + Math.cos(yaw) * 0.45, z: p.z - Math.sin(yaw) * 0.45,
          y: 0.55, prog: d, taken: false, by: null, announced: false
        };
        if (this.members.length) {
          // 가장 앞에서 수색하는 동료가 퓨즈를 맡는다
          let best = null, bd = 1e9;
          for (const m of this.members) {
            if (!m.alive) continue;
            const dd = Math.abs(this.progressOf(m.x, m.z, stage) - d);
            if (dd < bd) { bd = dd; best = m; }
          }
          this.seeker = best ? best.id : null;
        }
      }
    },

    /* ------------------------------------------------------------ 무전 */
    say(text, force) {
      if (this.quiet()) return;
      if (this.sayCooldown > 0 && !force) return;
      this.sayCooldown = 2.6;
      const who = this.speaker();
      const line = who ? who.name + ': ' + text : text;
      this.log.push({ t: Date.now(), text: line, who: who ? who.name : null });
      if (this.log.length > 60) this.log.shift();
      this.voiceLine = { text: line, t: 3.6 };
      if (who) this.bubble(who, text, 2.8);
      if (this.onSay) this.onSay(line);
    },

    /* 머리 위 짧은 상황 말풍선 */
    bubble(m, text, dur) {
      if (!m || !m.alive || !text) return;
      m.say = String(text).slice(0, 26);
      m.sayT = dur || 2.4;
    },

    /* 지금 뭘 하는지 한눈에 보이는 짧은 상태 */
    statusOf(m) {
      if (!m || !m.alive) return '사망';
      if (m.hidden) return '은신 중';
      if (m.state === 'flee') return '도망 중';
      if (m.searchT > 0) return '수색 중';
      if (m.crouch) return '은신 중';
      const moving = Math.hypot(m.vx || 0, m.vz || 0) > 0.3;
      if (m.carry) return '이동 중';
      if (m.state === 'follow' || m.state === 'lead' || m.state === 'gosearch' || m.state === 'gotodoor') return moving ? '이동 중' : '수색 중';
      if (m.state === 'hold') return '대기 중';
      return '수색 중';
    },

    /* 괴물에게 잡힘 — 실제로 탈락한다 (쓰러지고, 무전 끊기고, 다시 따라오지 않는다) */
    kill(m, why, G) {
      if (!m || !m.alive) return;
      G = G || NS.G;
      m.alive = false; m.state = 'dead'; m.status = '사망';
      m.hidden = false; m.hideUntil = null; m.vx = 0; m.vz = 0; m.fleeT = 0;
      m.say = '으아악—!'; m.sayT = 2.8;
      if (m.carry === 'fuse' && this.fuse) {
        // 퓨즈를 들고 있다면 떨어뜨린다 — 다시 주울 수 있게
        this.fuse.taken = false; this.fuse.by = null; this.fuseHolder = null;
        this.fuse.x = m.x; this.fuse.z = m.z;
      }
      m.carry = null;
      if (G) {
        if (!G.squadDead) G.squadDead = new Set();
        G.squadDead.add(m.id);
        G.squadAlive = this.members.filter(x => x.alive).length;
      }
      const line = m.name + ': 으아악—! (' + (why || '붙잡혔다') + ') 무전 끊김';
      this.log.push({ t: Date.now(), text: line, who: m.name });
      if (this.log.length > 60) this.log.shift();
      this.voiceLine = { text: line, t: 3.2 };
      if (this.onSay) this.onSay(line);
      if (this.onDeath) this.onDeath(G ? G.squadAlive : 0);
    },

    /* 괴물이 다가오면 비명과 함께 실제로 도망친다 — 가까운 사물함이 있으면 숨고, 없으면 앞으로 달아난다 */
    fleeFromMonster(m, c, G) {
      if (!m || !m.alive) return;
      if (m.state === 'flee' && m.fleeT > 0.4) return;
      const S = G.stage, P = G.player;
      const lk = this.nearestLocker(m);
      this.bubble(m, pick(['괴물이다!! 뛰어!', '으아악—! 저리 가!!', '뛰어!! 뒤에 있어!']), 2.0);
      m.fleeT = 1.8 + Math.random() * 0.6;
      m.sprintT = Math.max(m.sprintT, 2.4);
      if (lk && lk.d < 6.5) {
        if (lk.d < 1.8 || Math.hypot(lk.l.fx - m.x, lk.l.fz - m.z) < 1.4) {
          m.hidden = true; m.state = 'hide'; m.x = lk.l.fx; m.z = lk.l.fz;
          m.vx = 0; m.vz = 0; m.hasTarget = false; m.hideUntil = 2.8; m.fleeT = 0;
          this.bubble(m, '…숨었다', 1.6);
          return;
        }
        m.state = 'flee'; m.tx = lk.l.fx; m.tz = lk.l.fz; m.hasTarget = true; m.hideUntil = null;
      } else {
        // 사물함이 없으면 플레이어보다 앞쪽 경로로 달아난다
        const d = clamp(this.progressOf(P.x, P.z, S) + 3.2, 0.8, S.totalLength - 0.8);
        const p = pointOnPath(S.path, d);
        m.state = 'flee'; m.tx = p.x; m.tz = p.z; m.hasTarget = true; m.hideUntil = null;
      }
    },

    quiet() {
      return this.members.some(m => m.quietT > 0) && this.members.every(m => m.quietT > 0);
    },

    speaker() {
      const awake = this.members.filter(m => !m.hidden && m.alive);
      if (!awake.length) return null;
      if (this._speaker && awake.indexOf(this._speaker) >= 0 && Math.random() < 0.5) return this._speaker;
      // 플레이어와 가까운 쪽이 먼저 대답한다
      const P = NS.G && NS.G.player;
      if (P) {
        let best = awake[0], bd = 1e9;
        for (const m of awake) {
          const d = Math.hypot(m.x - P.x, m.z - P.z);
          if (d < bd) { bd = d; best = m; }
        }
        this._speaker = best;
        return best;
      }
      this._speaker = awake[0];
      return this._speaker;
    },

    memberByName(text) {
      for (const m of this.members) {
        const base = m.name.split(' ')[0];
        if (text.indexOf(base) >= 0) return m;
      }
      return null;
    },

    event(type) {
      switch (type) {
        case 'rush':
          this.say(this.count > 6 ? '불 꺼진다! 다들 사물함으로!' : '야, 불 깜빡인다 — 빨리 사물함 숨어!', true);
          for (const m of this.members) { if (m.alive) this.fleeToLocker(m); }
          break;
        case 'whisper':
          this.say('뒤에 뭔가 있어!! 돌아봐!', true);
          for (const m of this.members) m.lookT = Math.max(m.lookT, 2.2);
          break;
        case 'anomaly':
          this.say('보지 마… 고개 숙여.', true);
          break;
        case 'chase':
          this.say(this.count > 8 ? '뛰어! 전부 뛰어!!' : '뛰어! 13번 문까지!', true);
          for (const m of this.members) { if (!m.alive) continue; m.state = 'explore'; m.sprintT = 8; this.bubble(m, '뛰어!!', 2.0); }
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
        case 'battery':
          this.say('배터리 하나 찾았어. 갖다줄게.', true);
          break;
      }
    },

    nearestLocker(m) {
      const S = NS.G.stage;
      if (!S || !S.lockers || !S.lockers.length) return null;
      let best = null, bd = 1e9;
      for (const l of S.lockers) {
        const d = Math.hypot(l.x - m.x, l.z - m.z);
        if (d < bd) { bd = d; best = l; }
      }
      return best ? { l: best, d: bd } : null;
    },

    fleeToLocker(m) {
      if (!m || !m.alive) return;
      const S = NS.G.stage;
      const lk = this.nearestLocker(m);
      m.fleeT = 0;
      if (!lk) { m.state = 'crouch'; m.hasTarget = false; m.vx = m.vz = 0; return; }
      this.bubble(m, pick(['사물함으로!', '숨어!!', '꺄악—!']), 2.2);
      const dd = Math.hypot(lk.l.fx - m.x, lk.l.fz - m.z);
      if (dd < 1.9 || lk.d < 2.3) {
        m.hidden = true; m.state = 'hide';
        m.hideUntil = null;
        m.x = lk.l.fx; m.z = lk.l.fz; m.vx = m.vz = 0;
        return;
      }
      m.state = 'flee';
      m.tx = lk.l.fx; m.tz = lk.l.fz; m.hasTarget = true;
      m.sprintT = Math.max(m.sprintT, 2.5);
    },

    /* ------------------------------------------------------------ 명령 */
    command(cmd, arg) {
      const S = NS.G && NS.G.stage;
      const P = NS.G && NS.G.player;
      switch (cmd) {
        case 'follow':
          this.mode = 'follow';
          for (const m of this.members) { m.state = 'follow'; m.hasTarget = false; m.hidden = false; m.hideUntil = null; }
          this.say(pick(['따라갈게. 뒤 조심해.', '붙어 있을게.', '알았어, 네 뒤에 있을게.']), true);
          break;
        case 'scatter': case 'free':
          this.mode = 'free';
          for (const m of this.members) { m.state = 'explore'; m.hasTarget = false; m.hidden = false; m.hideUntil = null; m.thinkT = Math.random() * 1.5; }
          this.say(pick(['알아서 흩어져 볼게. 뭔가 보이면 무전할게.', '수색 들어간다. 앞쪽은 내가 볼게.', '흩어져서 퓨즈 찾아볼게!']), true);
          break;
        case 'hide':
          this.mode = 'hide';
          for (const m of this.members) this.fleeToLocker(m);
          this.say('숨을게. 소리 내지 마.', true);
          break;
        case 'lead':
          this.mode = 'lead';
          for (const m of this.members) { m.state = 'lead'; m.hasTarget = false; m.hidden = false; m.hideUntil = null; }
          this.say(pick(['내가 앞에 설게. 따라와.', '앞장설게. 손전등 앞으로.']), true);
          break;
        case 'hold':
          this.mode = 'hold';
          for (const m of this.members) { m.state = 'hold'; m.hasTarget = false; }
          this.say('멈췄어. 기다릴게.', true);
          break;
        case 'wait':
          this.mode = 'wait';
          for (const m of this.members) { m.state = 'hold'; m.hasTarget = false; }
          this.say('여기서 기다릴게. 무전해.', true);
          break;
        case 'run':
          for (const m of this.members) m.sprintT = Math.max(m.sprintT, 6);
          this.say('뛴다! 놓치지 마!', true);
          break;
        case 'quiet':
          for (const m of this.members) m.quietT = 14;
          break;
        case 'lightOn':
          for (const m of this.members) m.flashlight = true;
          this.say('손전등 켰어. 앞이 보인다.', true);
          break;
        case 'lightOff':
          for (const m of this.members) m.flashlight = false;
          this.say('불 껐어… 어둠에 눈을 맞출게.', true);
          break;
        case 'lookback':
          this.lookbackT = 4.5;
          for (const m of this.members) m.lookT = 4.0;
          this.say(pick(['뒤 봤어. …아직 아무것도 없어.', '뒤쪽 이상 없어. 계속 가.']), true);
          break;
        case 'door':
          if (S) {
            let best = null, bd = 1e9;
            for (const m of this.members) {
              const d = Math.hypot(m.x - S.door.x, m.z - S.door.z);
              if (d < bd) { bd = d; best = m; }
            }
            if (best) {
              best.state = 'gotodoor'; best.hasTarget = true;
              best.tx = S.door.x - (S.door.dirX || 0) * 1.5;
              best.tz = S.door.z - (S.door.dirZ || 0) * 1.5;
              best.doorT = 6;
              this.say('내가 문 쪽으로 간다. 잠겨 있으면 알려줄게.', true);
            } else this.say('문까지 갈 사람이 없어.', true);
          }
          break;
        case 'search':
          if (S) {
            let best = null, bd = 1e9;
            for (const m of this.members) {
              const d = Math.hypot(m.x - (P ? P.x : 0), m.z - (P ? P.z : 0));
              if (d < bd) { bd = d; best = m; }
            }
            if (best) {
              const sp = this.nearestSearchable(best);
              if (sp) {
                best.state = 'gosearch'; best.hasTarget = true;
                best.tx = sp.s.x; best.tz = sp.s.z; best.searchId = sp.id;
              } else best.state = 'explore';
              this.say('사물함 뒤져볼게. 뭐라도 나오면 챙길게.', true);
            }
          }
          break;
        case 'back':
          this.spacer = 3.4;
          this.orderT = 8;
          for (const m of this.members) m.hidden = false;
          this.say('물러날게. 앞을 가리지 않을게.', true);
          break;
        case 'come':
          this.mode = 'follow';
          for (const m of this.members) { m.state = 'follow'; m.hasTarget = false; }
          this.say('간다, 간다.', true);
          break;
        default:
          return false;
      }
      return true;
    },

    /* 명령 패턴 — 세부 지시까지 */
    parse(text) {
      const t = (text || '').replace(/\s+/g, '').toLowerCase();
      if (!t) return null;
      // 흩어져/자율이 수색보다 먼저 ("흩어져서 수색해" = 자율 모드)
      if (/흩어|자율|알아서|퍼져|돌아다녀|free|explore/.test(t)) return 'scatter';
      // 끄기/켜기 순서 주의
      if (/(불|손전등|라이트|전등)(를|을)?(꺼|끄|off)|꺼봐|꺼줘/.test(t)) return 'lightOff';
      if (/(불|손전등|라이트|전등)(를|을)?(켜|키|on)|켜봐|켜줘/.test(t)) return 'lightOn';
      if (/조용|쉿|말하지|말줄|입닥|quiet/.test(t)) return 'quiet';
      if (/숨(어|어줘|어있|자|는)|은신|엄폐|사물함으로|피해/.test(t)) return 'hide';
      if (/뒤(를|쪽)?\s*(봐|보|확인|조심|경계)|뒤봐|lookback|뒤에뭐/.test(t)) return 'lookback';
      if (/문(을|좀)?\s*(열|확인|봐|가)|열어봐|문앞|확인해/.test(t)) return 'door';
      if (/사물함|뒤져|뒤적|캐비닛|상자|찾아봐|수색해봐/.test(t)) return 'search';
      if (/멈춰|멈|정지|서있|그만|스톱|stop/.test(t)) return 'hold';
      if (/기다려|기다릴|대기|wait/.test(t)) return 'wait';
      if (/뛰어|달려|뛰자|빨리와|서둘|sprint|run/.test(t)) return 'run';
      if (/앞장|앞서|선두|앞에가|리드|lead/.test(t)) return 'lead';
      if (/비켜|물러나|떨어져|뒤로|치워|back/.test(t)) return 'back';
      if (/이리와|이쪽으로|와봐|come/.test(t)) return 'come';
      if (/따라와|모여|집결|붙어|따라오|follow/.test(t)) return 'follow';
      if (/흩어|자율|알아서|탐색|수색|퍼져|돌아다녀|free|explore|앞으로가|가봐/.test(t)) return 'scatter';
      // 명사만: "퓨즈" = 찾아라
      if (/^퓨즈$|^배터리$|^불$/.test(t)) return 'search';
      return null;
    },

    /* 무전 한 줄 처리: 명령이면 수행, 아니면 대화로 받아준다 */
    handle(text) {
      if (!this.count) return null;
      const cmd = this.parse(text);
      if (cmd) { this.command(cmd); return true; }
      this.talk(text);
      return true;
    },

    /* ------------------------------------------------------------ 대화 */
    talk(text) {
      if (!this.members.length) return null;
      const raw = (text || '').trim();
      if (!raw) return null;
      const t = raw.replace(/\s+/g, '');
      const named = this.memberByName(raw);
      const who = named || this.speaker();
      if (!who) {
        // 전원 숨어 있으면 사물함 너머로 대답
        const hid = this.members.find(m => m.hidden);
        if (hid) this.say('(사물함 안에서) …쉿. 지금은 말하지 마.', true);
        return null;
      }
      this._speaker = who;
      const G = NS.G || {};
      const S = G.stage || {};
      const P = G.player || { x: 0, z: 0 };
      const myProg = this.progressOf(who.x, who.z, S);
      const pProg = this.progressOf(P.x, P.z, S);
      const total = S.totalLength || 1;
      const ahead = myProg > pProg + 1;
      const near = Math.hypot(who.x - P.x, who.z - P.z);
      const hp = G.hp == null ? 3 : G.hp;
      const bat = G.battery == null ? 100 : G.battery;
      const lockers = this.nearLockers(P.x, P.z, 12);
      const creatures = (G.creatures || []).filter(c => c.kind === 'chase' || c.kind === 'rush');
      const doorNo = S.door ? S.door.number : (G.stageN || 1);
      const fuse = this.fuse && !this.fuse.taken ? this.fuse : null;
      const fuseAhead = fuse ? (fuse.prog > pProg ? '앞쪽' : '뒤쪽') : null;
      const prefix = Math.random() < 0.25 ? '' : '';
      const say = (line) => this.say(prefix + line, true);

      // 인사
      if (/^(안녕|하이|반가|ㅎㅇ|hello|hi|어)|안녕하/.test(t)) {
        return say(pick([
          '…응. 아직 숨 쉬고 있어. 너는 괜찮아?',
          '왔어. 여기 조용한데, 조용한 게 더 무서워.',
          who.name + '이야. 무전 잘 들려.'
        ]));
      }
      // 이름 / 누구
      if (/이름|누구(야|세요|임)|넌누구/.test(t)) {
        return say(who.name + '이야. ' + (ROLE_KO[who.role] || '수색') + ' 맡고 있어.' +
          (this.count > 1 ? ' 지금 ' + this.count + '명이랑 같이 있어.' : ' 지금은 나 혼자야.'));
      }
      // 무섭 / 살 수 있을까
      if (/무섭|무서|겁|살수있|죽을|죽나|괜찮을까|끝날까/.test(t)) {
        const lines = [];
        if (hp <= 1) lines.push('너 피 많이 흘리고 있어. …일단 숨부터.');
        if (creatures.length) lines.push('저 소리 들려? 아직 따라오고 있어.');
        else if ((G.evt || '') === 'rush') lines.push('천장에서 소리 나. 숨 참아.');
        else lines.push(pick(['무서워. 근데 여기서 멈추면 더 무서워져.', '솔직히… 다리 떨려. 그래도 너랑 같이 갈게.', '무서운 게 아니라, 이상하게 조용한 게 무서운 거야.']));
        if (bat < 25) lines.push('손전등도 얼마 없어. 아껴야 해.');
        return say(lines.join(' '));
      }
      // 퓨즈
      if (/퓨즈|전원|전기|불이안|잠긴문/.test(t)) {
        if (G.needsFuse && !G.hasFuse) {
          if (fuse) return say('퓨즈 ' + fuseAhead + '에 있어. 내가 가는 중이니까 너는 문 쪽에서 기다려.');
          return say('퓨즈는 아직 못 찾았어. 사물함이랑 상자 뒤지는 중이야.');
        }
        if (G.hasFuse) return say('퓨즈 우리 손에 있어. 문 앞에서 쓰면 돼.');
        return say('이 층은 전원 멀쩡해. 그냥 문만 열면 돼.');
      }
      // 배터리
      if (/배터리|건전지|손전등오래|불빛/.test(t)) {
        const sp = this.searchables.find(o => !o.done && o.s.loot === 'battery');
        if (!G.flash) return say('손전등 꺼져 있잖아. 배터리 찾으면 바로 줄게.');
        if (sp) {
          const d = Math.hypot(sp.s.x - P.x, sp.s.z - P.z);
          return say('근처 사물함에 배터리 있을지도. ' + (d < 8 ? '바로 가까이야' : '조금 더 가면 있어') + '. 내가 뒤져볼게.');
        }
        return say('지금 배터리 ' + Math.round(bat) + '%. ' + (bat < 35 ? '아껴 써.' : '아직 넉넉해.'));
      }
      // 문 / 번호
      if (/몇번|번호|몇번째|어느문|문이야|13번/.test(t)) {
        return say('지금 ' + doorNo + '번 문 차례야. 13번까지 ' + Math.max(0, 13 - doorNo) + '개 남았어.');
      }
      // 위치·상황
      if (/여기어때|어때|뭐보여|뭐있어|주변|어디야|분위기/.test(t)) {
        const bits = [];
        bits.push(ahead ? '나는 네보다 ' + Math.max(1, Math.round(myProg - pProg)) + 'm 앞이야.' : '나는 네 근처야.');
        if (lockers) bits.push('사물함이 ' + lockers + '개 보여.');
        if (creatures.length) bits.push('…괴물이 아직 복도에 있어.');
        else if (G.chase) bits.push('비상등이 계속 깜빡여.');
        else bits.push('지금은 조용해. 그래서 더 이상해.');
        if (G.anomaly && G.anomaly.active) bits.push('복도 끝에 사람 같은 게 서 있어. 쳐다보지 마.');
        return say(bits.join(' '));
      }
      // 상태 / 뭐해
      if (/뭐해|뭐하고|상태|보고|리포트|알려/.test(t)) {
        const near3 = this.members.filter(m => !m.hidden && Math.hypot(m.x - P.x, m.z - P.z) < 16).length;
        const hiding = this.members.filter(m => m.hidden).length;
        return say((this.mode === 'free' ? '수색 중이야. ' : this.mode === 'follow' ? '네 뒤 따라가는 중. ' : this.mode === 'lead' ? '앞에서 길 보고 있어. ' : '대기 중이야. ') +
          '가까이 ' + near3 + '명' + (hiding ? ', 숨은 사람 ' + hiding + '명' : '') + '. 퓨즈는 ' + (G.hasFuse ? '확보' : '아직') + '.');
      }
      // 칭찬
      if (/잘했|고마|최고|멋지|대단|믿어/.test(t)) {
        return say(pick(['…그런 말 하면 더 무서워져.', '고마워. 너도 잘하고 있어.', '칭찬은 나중에, 살아서 나가고.']));
      }
      // 다그침
      if (/왜이래|빨리|정신|짜증|뭐하냐|한심/.test(t)) {
        return say(pick(['미안, 지금 가고 있어.', '알았어, 알았어. 지금 바로 움직일게.', '…나도 무서운 거야.']));
      }
      // 농담
      if (/농담|웃겨|재밌|ㅋㅋ|개그/.test(t)) {
        return say(pick(['농담할 기분은 아니지만… 여기 벽지가 너무 못생겼어.', '웃으면 안 되는데 웃겨. …소리 내지 마.', '13번 문이 13층인 줄 알았는데, 그냥 문이래. 다행이야?']));
      }
      // 조심/괜찮
      if (/조심|괜찮|걱정|다행/.test(t)) {
        return say(pick(['응, 조심할게. 너도.', '괜찮아. 아직은.', '다행이야. …아직은.']));
      }
      // 도움 / 질문 일반
      if (/도와|도움|어떻게|뭐해야|가이드/.test(t)) {
        return say(G.needsFuse && !G.hasFuse
          ? '퓨즈를 찾아야 해. 사물함이나 상자에 있어. 내가 수색할게.'
          : '문 쪽으로 가. 문 열고 들어가면 다음 층이야.');
      }
      // 그 밖 — 현재 상태를 반영한 잡담
      return say(pick([
        '무전 잘 들려. ' + (G.needsFuse && !G.hasFuse ? '퓨즈부터 찾자.' : '문 쪽으로 가자.'),
        '…응. ' + (lockers ? '사물함 ' + lockers + '개 보여. 뒤져볼까?' : '여긴 아무것도 없어.'),
        '지금 ' + (near < 4 ? '네 바로 옆이야.' : Math.round(near) + 'm 뒤에 있어.'),
        '계속 듣고 있어. 말해.'
      ]));
    },

    nearestSearchable(m) {
      let best = null, bd = 1e9;
      for (const o of this.searchables) {
        if (o.done) continue;
        const d = Math.hypot(o.s.x - m.x, o.s.z - m.z);
        if (d < bd) { bd = d; best = o; }
      }
      return best;
    },

    nearLockers(x, z, r) {
      const S = NS.G && NS.G.stage;
      if (!S || !S.lockers) return 0;
      let n = 0;
      for (const l of S.lockers) if (Math.hypot(l.x - x, l.z - z) < (r || 12)) n++;
      return n;
    },

    /* ------------------------------------------------------------ 업데이트 */
    update(dt, G) {
      if (this.sayCooldown > 0) this.sayCooldown -= dt;
      if (this.voiceLine) { this.voiceLine.t -= dt; if (this.voiceLine.t <= 0) this.voiceLine = null; }
      if (this.orderT > 0) { this.orderT -= dt; if (this.orderT <= 0) this.spacer = 2.15; }
      if (this.lookbackT > 0) this.lookbackT -= dt;
      if (!this.members.length) return;
      const S = G.stage, P = G.player;
      const total = S.totalLength;
      const pprog = this.progressOf(P.x, P.z, S);
      const danger = G.evt === 'rush' && G.evtPhase === 'warn';
      const A = G.anomaly || null;
      const anomaly = !!(A && A.active);

      for (let i = 0; i < this.members.length; i++) {
        const m = this.members[i];
        if (m.sayT > 0) { m.sayT -= dt; if (m.sayT <= 0) m.say = ''; }
        if (!m.alive) { m.status = '사망'; continue; }
        m.quietT = Math.max(0, m.quietT - dt);
        m.sprintT = Math.max(0, m.sprintT - dt);
        m.lookT = Math.max(0, m.lookT - dt);
        m.doorT = Math.max(0, m.doorT - dt);
        m.fleeT = Math.max(0, (m.fleeT || 0) - dt);
        if (m.hideUntil != null) { m.hideUntil -= dt; if (m.hideUntil <= 0) { m.hidden = false; m.hideUntil = null; m.state = 'explore'; m.hasTarget = false; } }

        /* 괴물·러시 피격 — 잡히면 실제로 사망한다 */
        for (const c of (G.creatures || [])) {
          if (c.kind === 'rush' && G.evtPhase === 'pass' && !m.hidden && Math.hypot(c.x - m.x, c.z - m.z) < 1.3) {
            this.kill(m, '러시에게 붙잡혔다', G);
            break;
          }
          if (c.kind === 'chase' && !m.hidden) {
            const dmc = Math.hypot(c.x - m.x, c.z - m.z);
            if (dmc < 1.05) { this.kill(m, '그림자에게 잡혔다', G); break; }
            if (dmc < 5.2 && m.state !== 'flee' && m.state !== 'hide') this.fleeFromMonster(m, c, G);
          }
        }
        if (!m.alive) { m.status = '사망'; continue; }

        /* 위험 대응 — 스스로 숨는다 */
        if (danger) {
          if (!m.hidden && m.state !== 'flee' && m.state !== 'hide') this.fleeToLocker(m);
          if (m.state === 'flee') {
            // 달려가는 중에 사물함에 닿으면 들어간다
            const lk = this.nearestLocker(m);
            if (lk && Math.hypot(lk.l.fx - m.x, lk.l.fz - m.z) < 1.6 && lk.d < 3.0) {
              m.hidden = true; m.state = 'hide'; m.x = lk.l.fx; m.z = lk.l.fz; m.vx = m.vz = 0;
            }
          }
        } else if (m.state === 'flee' || m.state === 'hide' || m.state === 'crouch') {
          if (m.fleeT > 0) {
            /* 괴물 추격에서 도망치는 중 — 시간이 될 때까지 유지 */
          } else if (m.hideUntil == null || m.hideUntil <= 0) {
            if (m.hidden && (G.evt === null || G.evtPhase === 'pass')) {
              m.hidden = false; m.state = 'explore'; m.hasTarget = false; m.thinkT = 0.2;
            } else if (!m.hidden) { m.state = 'explore'; m.hasTarget = false; }
          }
        }

        /* 이상현상 — 고개 숙이고 벽 쪽으로 */
        m.crouch = (anomaly && Math.hypot(m.x - (A.x || 0), m.z - (A.z || 0)) < 11 && !m.hidden) ? 1
          : ((m.state === 'crouch' || (danger && m.state === 'flee' && (this.nearestLocker(m) || { d: 99 }).d > 6)) ? 1 : 0);

        /* 목표 갱신 */
        m.thinkT -= dt;
        if (m.thinkT <= 0 && !m.hidden) {
          m.thinkT = 1.6 + Math.random() * 2.4;
          if (m.state === 'explore' && this.mode === 'free') this.assignExplore(m, G, pprog);
        }

        let tx = m.tx, tz = m.tz;
        const st = m.state;

        if (m.hidden) { m.vx = m.vz = 0; tx = m.x; tz = m.z; }
        else if (st === 'hold' || st === 'crouch') { tx = m.x; tz = m.z; m.vx *= 0.86; m.vz *= 0.86; }
        else if (st === 'follow' || this.mode === 'follow') {
          const slot = (i % 2 ? 1 : -1) * (1.9 + Math.floor(i / 2) * 1.3);
          const side = (i % 2 ? 1 : -1) * (0.9 + (i % 3) * 0.12) * (this.spacer / 2.15);
          const p = pointOnPath(S.path, clamp(pprog - Math.abs(slot) * 0.15 + slot * 0.35, 0.35, total - 0.6));
          const q = pointOnPath(S.path, clamp(pprog + 0.7, 0.4, total));
          const yawP = Math.atan2(q.x - p.x, q.z - p.z);
          tx = p.x + Math.cos(yawP) * side;
          tz = p.z - Math.sin(yawP) * side;
        } else if (st === 'lead' || this.mode === 'lead') {
          const off = 2.8 + (i % 5) * 0.8;
          const p = pointOnPath(S.path, Math.min(total - 0.6, pprog + off));
          const q = pointOnPath(S.path, Math.min(total, pprog + off + 0.7));
          const yawP = Math.atan2(q.x - p.x, q.z - p.z);
          const side = ((i % 3) - 1) * 0.55;
          tx = p.x + Math.cos(yawP) * side;
          tz = p.z - Math.sin(yawP) * side;
        } else if (st === 'gosearch' || st === 'gotodoor') {
          tx = m.tx; tz = m.tz;
        } else {
          tx = m.tx; tz = m.tz;
        }

        /* 퓨즈 수색/운반 */
        if (this.fuse && !this.fuse.taken && !m.hidden && (this.mode === 'free' || this.mode === 'hide') && m.state !== 'flee' && m.state !== 'hide') {
          const sp = this.fuseSeeker();
          if (sp && sp.id === m.id) {
            tx = this.fuse.x; tz = this.fuse.z;
            if (Math.hypot(m.x - this.fuse.x, m.z - this.fuse.z) < 1.05) {
              this.fuse.taken = true; this.fuse.by = m.id; this.fuseHolder = m;
              m.carry = 'fuse';
              this.bubble(m, '퓨즈 찾았다!', 2.4);
              this.say('찾았다! 퓨즈. 이리 와.', true);
              G.fuseFound = true;
            }
          }
        }
        if (m.carry && !m.hidden) {
          tx = P.x; tz = P.z;
          if (Math.hypot(m.x - P.x, m.z - P.z) < 1.55) {
            if (m.carry === 'fuse') {
              G.hasFuse = true; this.fuseTaken = true;
              this.bubble(m, '퓨즈 여기!', 2.2);
              this.say('퓨즈 여기! 문 열 수 있어.', true);
            } else if (m.carry === 'battery') {
              G.battery = Math.min(100, (G.battery || 0) + 34);
              this.bubble(m, '배터리 받아.', 2.2);
              this.say('배터리 챙겨. 손전등에 넣어.', true);
              NS.Audio && NS.Audio.play && NS.Audio.play('locked', { vol: 0.16, rate: 1.6 });
            }
            m.carry = null;
          }
        }

        /* 사물함/상자 수색 — 수색 담당은 가까운 캐비닛으로 가서 실제로 뒤진다 */
        if (!m.carry && (st === 'gosearch' || (this.mode === 'free' && m.role === 'sweep' && m.state === 'explore'))) {
          const sp = this.nearestSearchable(m);
          if (sp) {
            const d = Math.hypot(sp.s.x - m.x, sp.s.z - m.z);
            if (d < 1.15) {
              m.searchT += dt;
              m.vx = m.vz = 0; tx = m.x; tz = m.z;
              if (m.searchT > 0.8) {
                m.searchT = 0; this.resolveSearch(sp, m, G);
                m.state = 'explore'; m.hasTarget = false; m.thinkT = 0.6;
              }
            } else if (st === 'gosearch' || d < 5.0) { tx = sp.s.x; tz = sp.s.z; }
          } else if (st === 'gosearch') { m.state = 'explore'; }
        }

        /* 이동 — 멀면 복도 중심 경로(척추)를 따라가고, 가까우면 목표로 직진 */
        if (!m.hidden && st !== 'hold' && st !== 'crouch' && st !== 'follow' && st !== 'lead' && !(this.mode === 'follow') && !(this.mode === 'lead')) {
          const straight = Math.hypot(tx - m.x, tz - m.z);
          if (straight > 1.2) {
            const tProg = this.progressOf(tx, tz, S), mProg2 = this.progressOf(m.x, m.z, S);
            const diff = tProg - mProg2;
            const los = lineOfSight(S, m.x, m.z, tx, tz);
            if (Math.abs(diff) > 0.6 || !los) {
              const wp = this.pathAhead(S, mProg2, tProg, 2.4);
              if (Math.hypot(wp.x - m.x, wp.z - m.z) > 0.25) { tx = wp.x; tz = wp.z; }
            }
          }
        }

        /* 이동 */
        let dx = tx - m.x, dz = tz - m.z;
        const dist = Math.hypot(dx, dz);
        const sprint = m.sprintT > 0 || (G.chase && !m.hidden) || st === 'flee';
        const want = Math.min(m.speed * m.pace * (st === 'flee' ? 2.4 : (sprint ? 1.85 : 1)) * (dist > 7 ? 1.25 : 1), st === 'flee' ? 6.4 : 5.1);
        if (m.hidden || st === 'hold' || st === 'crouch' || m.searchT > 0) {
          m.vx *= 0.7; m.vz *= 0.7;
        } else if (dist > 0.42) {
          dx /= dist; dz /= dist;
          // 막혔을 때는 옆으로 틀어서 장애물을 돌아간다
          if (m.dodgeT > 0) {
            m.dodgeT -= dt;
            const da = Math.atan2(dx, dz) + (m.dodgeDir || 1) * 1.15;
            dx = Math.sin(da); dz = Math.cos(da);
          }
          m.vx += (dx * want - m.vx) * Math.min(1, dt * 7);
          m.vz += (dz * want - m.vz) * Math.min(1, dt * 7);
          const r = collide(S, m.x + m.vx * dt, m.z + m.vz * dt, 0.26);
          const moved = Math.hypot(r.x - m.x, r.z - m.z);
          m.x = r.x; m.z = r.z;
          if (moved < 0.02) {
            m.stuck += dt;
            if (m.stuck > 0.3 && m.dodgeT <= 0) { m.dodgeT = 0.75; m.dodgeDir = -(m.dodgeDir || 1); m.stuck = 0.1; }
          } else m.stuck = Math.max(0, m.stuck - dt);
          if (Math.hypot(m.vx, m.vz) > 0.2) m.yaw = Math.atan2(m.vx, m.vz);
        } else {
          m.vx *= 0.82; m.vz *= 0.82;
          // 도착 후 두리번 — 자율 수색은 오래 서 있지 않고 바로 다음 구석으로 간다
          const look = m.yaw + Math.sin(G.time * 0.8 + i) * dt * 1.6;
          m.yaw = st === 'hold' ? m.yaw : look;
          if (st === 'explore' && this.mode === 'free' && m.thinkT > 0.35) m.thinkT = 0.15 + Math.random() * 0.5;
        }
        m.phase += dt * (0.7 + Math.hypot(m.vx, m.vz) * 2.4);

        /* 시선 — 뒤 봐/ 이상현상/휘발 */
        if (m.lookT > 0) {
          const backYaw = Math.atan2(-Math.sin(P.yaw), -Math.cos(P.yaw));
          m.yaw += angNorm(backYaw - m.yaw) * Math.min(1, dt * 4);
        } else if (m.crouch) {
          const ax = A ? A.x : P.x, az = A ? A.z : P.z;
          const away = Math.atan2(m.x - ax, m.z - az);
          m.yaw += angNorm(away - m.yaw) * Math.min(1, dt * 3);
        } else if (this.lookbackT > 0 && !m.hidden) {
          const backYaw = Math.atan2(-Math.sin(P.yaw), -Math.cos(P.yaw));
          m.yaw += angNorm(backYaw - m.yaw) * Math.min(1, dt * 2.2);
        }

        /* 플레이어/동료와 겹치지 않게 — 앞을 막지 않을 정도로만, 뒤에 있으면 가까이 있어도 된다 */
        const pdx = m.x - P.x, pdz = m.z - P.z;
        const pdist = Math.hypot(pdx, pdz);
        const frontDot = pdist > 1e-3 ? (pdx * Math.sin(P.yaw) + pdz * Math.cos(P.yaw)) / pdist : 0;
        const minD = m.carry ? 0.9 : (this.mode === 'follow' ? 1.75 : (frontDot > 0 ? 2.1 : 0.95));
        if (pdist < minD && pdist > 1e-3) {
          const k = Math.min(minD - pdist, 0.15) / pdist;
          const pr = collide(S, m.x + pdx * k, m.z + pdz * k, 0.24);
          m.x = pr.x; m.z = pr.z;
        }
        // 플레이어 시야 정면 가리지 않기 — 앞에 서 있으면 옆으로 작게 비켜난다 (벽을 뚫지 않게 속도 제한)
        if (!m.carry && pdist < 2.8 && pdist > 1e-3) {
          const dot = frontDot;                              // 앞쪽(+1) / 뒤쪽(-1)
          if (dot > 0.3) {
            const lat = (pdx * Math.cos(P.yaw) - pdz * Math.sin(P.yaw));
            const side = lat !== 0 ? Math.sign(lat) : m.side;
            const rx = Math.cos(P.yaw) * side, rz = -Math.sin(P.yaw) * side;
            const press = Math.min(0.06, dt * (1.2 + dot * 2.2));
            const rr3 = collide(S, m.x + rx * press, m.z + rz * press, 0.26);
            const moved = Math.hypot(rr3.x - m.x, rr3.z - m.z);
            if (moved > press * 0.4) { m.x = rr3.x; m.z = rr3.z; }
            else if (pdist < 2.2 && !m.hidden) {
              // 좁아서 옆으로 못 비키면 → 뒤로 지나가게 목표를 바꿔준다 (플레이어 개인 공간 밖으로)
              const dBack = pprog - 3.2 - (i % 3) * 0.8;
              const dT = dBack > 1.2 ? dBack : (pprog + 3.2 + (i % 3) * 0.8);
              const p = pointOnPath(S.path, clamp(dT, 0.5, total - 0.8));
              m.tx = p.x + Math.cos(P.yaw) * m.side * 0.45;
              m.tz = p.z - Math.sin(P.yaw) * m.side * 0.45;
              m.hasTarget = true;
              m.state = 'explore';
              m.thinkT = 1.0;
            }
          }
        }
        if (i > 0) {
          const prev = this.members[i - 1];
          const ddx = m.x - prev.x, ddz = m.z - prev.z;
          const dd = Math.hypot(ddx, ddz);
          if (dd < 0.62 && dd > 1e-3) {
            const k = (0.62 - dd) / dd * 0.5;
            m.x += ddx * k; m.z += ddz * k;
          }
        }
        const rr2 = collide(S, m.x, m.z, 0.24);
        m.x = rr2.x; m.z = rr2.z;
        m.status = this.statusOf(m);

        // 오래 막히면 목표 재설정
        if (m.stuck > 2.2 && !m.hidden) {
          m.stuck = 0; m.hasTarget = false; m.thinkT = 0.1;
          if (m.state === 'gosearch' || m.state === 'gotodoor') m.state = 'explore';
        }
        // 너무 멀어지면 경로 위에서 다시 합류
        const pd = Math.hypot(m.x - P.x, m.z - P.z);
        if (pd > 26 && this.mode !== 'free') {
          const p = pointOnPath(S.path, Math.max(0.5, pprog - 2));
          m.x = p.x + (Math.random() - 0.5); m.z = p.z + (Math.random() - 0.5);
        }
      }

      // 생존자 수가 바뀌면 HUD 갱신
      const aliveN = this.members.filter(m => m.alive).length;
      if (G.squadAlive !== aliveN) {
        G.squadAlive = aliveN;
        if (this.onDeath) this.onDeath(aliveN);
      }

      // 플레이어가 퓨즈 근처면 줍기
      if (this.fuse && !this.fuse.taken && Math.hypot(P.x - this.fuse.x, P.z - this.fuse.z) < 1.2) {
        this.fuse.taken = true; G.hasFuse = true; this.fuseTaken = true;
        this.say('퓨즈 챙겼어.', true);
      }

      // 플레이어가 사물함/상자 수색 (게임 쪽에서 처리)

      // 가끔 스스로 무전
      if (Math.random() < dt * 0.07 && !G.evt && this.mode === 'free') {
        this.say(pick([
          '이쪽 사물함은 비었어.',
          '아직 조용해. 이상한 조용함이지만.',
          '복도 끝이 안 보여. 손전등 조금만 더 앞으로.',
          '바닥에 물이 고여 있어. 미끄러지지 마.',
          '벽에 낙서가 잔뜩이야. …이름 같은데.'
        ]));
      }
    },

    fuseSeeker() {
      if (!this.members.length) return null;
      if (this.fuse && this.fuse.taken) return null;
      let m = this.seeker != null ? this.members[this.seeker] : null;
      if (m && (!m.alive || m.hidden || m.state === 'flee')) m = null;
      if (!m) m = this.members.find(x => x.alive && !x.hidden && x.state !== 'flee' && x.state !== 'hide') || null;
      return m;
    },

    resolveSearch(o, m, G) {
      if (o.done) return;
      o.done = true; o.by = m ? m.name : null;
      if (o.s) o.s.searched = true;
      const loot = o.s.loot;
      if (loot === 'battery') {
        if (m) m.carry = 'battery';
        if (m) this.bubble(m, '배터리 발견!', 2.2);
        if (NS.Audio && NS.Audio.play) NS.Audio.play('locked', { vol: 0.14, rate: 1.8 });
        this.say('여기 배터리 있다. 챙길게.', true);
      } else if (loot === 'note') {
        const note = o.s.note || '…읽을 수 없는 글씨가 잔뜩이다.';
        this.say('쪽지다. "' + note + '"', true);
      } else {
        this.say('…먼지뿐이야.', true);
      }
    },

    markSearched(stageObj) {
      for (const o of this.searchables) if (o.s === stageObj) o.done = true;
    },

    /* 경로 위 d 에서 target 방향으로 최대 maxStep 만큼 — 모서리를 넘지 않는 다음 지점 */
    pathAhead(S, d, target, maxStep) {
      const p = S.path;
      let acc = 0;
      for (let i = 1; i < p.length; i++) {
        const a = p[i - 1], c = p[i];
        const len = Math.hypot(c.x - a.x, c.z - a.z) || 0.001;
        const s0 = acc, s1 = acc + len;
        acc = s1;
        if (d >= s0 - 1e-4 && (d < s1 || i === p.length - 1)) {
          if (target > d) return pointOnPath(p, Math.min(s1, d + maxStep));
          return pointOnPath(p, Math.max(s0, d - maxStep));
        }
      }
      return pointOnPath(p, clamp(d, 0, S.totalLength));
    },

    /* 자율 모드 목표 배정 — 역할별로 복도 전체를 나눠 맡는다 */
    assignExplore(m, G, pprog) {
      const S = G.stage, total = S.totalLength;
      const r = Math.random();
      switch (m.role) {
        case 'scout': {
          const d = clamp(pprog + 7 + Math.abs(m.bias) * 9 + r * 3, 1.2, total - 1.4);
          const p = sideAt(S, d, m.side * (0.15 + r * 0.7));
          m.tx = p.x; m.tz = p.z;
          break;
        }
        case 'sweep': {
          // 가까운 사물함/상자 → 없으면 벽 쪽
          const sp = this.nearestSearchable(m);
          if (sp && Math.hypot(sp.s.x - m.x, sp.s.z - m.z) < 14) { m.tx = sp.s.x; m.tz = sp.s.z; break; }
          const d = clamp(pprog + 4 + r * 10, 1.2, total - 1.4);
          const p = sideAt(S, d, m.side * 0.8);
          m.tx = p.x; m.tz = p.z;
          break;
        }
        case 'doorcheck': {
          const d = Math.min(total - 0.9, pprog + 15);
          const p = sideAt(S, d, m.side * 0.7);
          m.tx = p.x; m.tz = p.z;
          break;
        }
        case 'rear': {
          const d = clamp(pprog - 3.2 - Math.abs(m.bias) * 6 - r * 2, 0.9, total - 1.2);
          const p = sideAt(S, d, m.side * (0.15 + r * 0.65));
          m.tx = p.x; m.tz = p.z;
          break;
        }
        default: { // flank — 뒤따르며 주변을 살핀다
          const d = clamp(pprog - 1.8 - r * 4.2, 0.9, total - 1.2);
          const p = sideAt(S, d, m.side * (0.2 + r * 0.55));
          m.tx = p.x; m.tz = p.z;
        }
      }
      // 목표가 벽·소품 안이면 꺼내기
      { const tg = collide(S, m.tx, m.tz, 0.32); m.tx = tg.x; m.tz = tg.z; }
      m.hasTarget = true;
      // 목표가 플레이어 코앞 정면이면 — 좁은 복도에서도 시야를 가리지 않게
      const P = G.player;
      let dx = m.tx - P.x, dz = m.tz - P.z;
      const dd = Math.hypot(dx, dz);
      const dep = dx * Math.sin(P.yaw) + dz * Math.cos(P.yaw);
      if (dd < 5.6 && dep > 0) {
        const d2 = (m.role === 'sweep' || m.role === 'scout') ? pprog + 8.5 : pprog - 3.6;
        const p2 = sideAt(S, clamp(d2, 0.8, total - 1.2), m.side * 0.55);
        m.tx = p2.x; m.tz = p2.z;
      }
      // 목표가 플레이어 바로 옆(개인 공간)이면 — 끌러다니다 서 있지 않게 다른 곳으로
      if (Math.hypot(m.tx - P.x, m.tz - P.z) < 2.6) {
        const d3 = clamp(pprog + 3.6 + r * 6, 0.9, total - 1.2);
        const p3 = sideAt(S, d3, m.side * 0.7);
        m.tx = p3.x; m.tz = p3.z;
      }
      { const tg = collide(S, m.tx, m.tz, 0.32); m.tx = tg.x; m.tz = tg.z; }
    },

    progressOf(x, z, stage) {
      const S = stage || (NS.G && NS.G.stage);
      if (!S) return 0;
      let best = 0, bd = 1e9, acc = 0;
      const p = S.path;
      for (let i = 1; i < p.length; i++) {
        const a = p[i - 1], c = p[i];
        const vx = c.x - a.x, vz = c.z - a.z;
        const len = Math.hypot(vx, vz) || 1;
        let t = ((x - a.x) * vx + (z - a.z) * vz) / (len * len);
        t = clamp(t, 0, 1);
        const px = a.x + vx * t, pz = a.z + vz * t;
        const d = Math.hypot(x - px, z - pz);
        if (d < bd) { bd = d; best = acc + len * t; }
        acc += len;
      }
      return best;
    },

    /* ------------------------------------------------------------ 자동 플레이 봇 */
    bot: { target: null, mode: 'advance', stuck: 0, decision: 0 },

    autoPlay(dt, G) {
      const P = G.player, S = G.stage, B = this.bot;
      const out = { mx: 0, my: 0, sprint: false, yaw: null, pitch: null, interact: false };
      B.decision -= dt;
      const pprog = this.progressOf(P.x, P.z, S);

      /* 진행도가 늘지 않으면(벽·기둥·소품에 걸림) 짐짐 옆으로 돌아서 빠져나온다 */
      if (B.lastProg == null) B.lastProg = pprog;
      if (pprog > B.lastProg + 0.3) { B.lastProg = pprog; B.stuckT = 0; }
      else B.stuckT = (B.stuckT || 0) + dt;
      if (B.stuckT > 0.45 && (B.dodgeT || 0) <= 0) {
        B.dodgeT = 0.8; B.dodgeDir = -(B.dodgeDir || 1); B.stuckT = 0;
      }
      const dodge = (B.dodgeT || 0) > 0;
      if (dodge) B.dodgeT -= dt;
      // 추격 중에는 옆으로 돌지 않고 계속 밀고 나간다 (벽을 타고 흐르는 편이 빠르다)
      const dodgeYaw = (y) => (dodge && !G.chase) ? angNorm(y + B.dodgeDir * 1.25) : y;

      if (G.evt === 'rush' && G.evtPhase === 'warn' && !G.hidden) {
        const lk = this.nearestLocker({ x: P.x, z: P.z });
        if (lk) {
          const d = Math.hypot(P.x - lk.l.fx, P.z - lk.l.fz);
          if (d < 1.7) { out.interact = true; out.mx = 0; out.my = 0; }
          else { out.yaw = dodgeYaw(Math.atan2(lk.l.fx - P.x, lk.l.fz - P.z)); out.my = 1; out.sprint = !dodge; }
          return out;
        }
      }
      if (G.hidden) {
        // 러시 경고 중에만 숨은 자리를 지키고, 그 밖에는 나와서 계속 간다
        if (G.evt === 'rush' && G.evtPhase !== 'pass') return out;
        out.interact = true;
        return out;
      }
      if (G.evt === 'whisper' && G.evtPhase === 'warn') {
        const src = G.evtData ? G.evtData.srcYaw : P.yaw + Math.PI;
        out.yaw = src; out.pitch = 0;
        return out;
      }
      if (G.anomaly && G.anomaly.active && G.anomaly.gaze > 0.15) {
        out.pitch = -0.95;
        out.yaw = dodgeYaw(this.yawTo(P, S.door.x, S.door.z, pprog, S));
        out.my = 1;
        return out;
      }

      let target;
      if (G.needsFuse && !G.hasFuse && this.fuse && !this.fuse.taken) {
        target = { x: this.fuse.x, z: this.fuse.z };
      } else target = { x: S.door.x, z: S.door.z };

      const dDoor = Math.hypot(P.x - S.door.x, P.z - S.door.z);
      if (dDoor < 2.2 && S.door.open) { out.my = 1; return out; }
      if (dDoor < 1.3 && !S.door.open) { out.interact = true; out.my = 0; return out; }

      out.yaw = this.yawTo(P, target.x, target.z, pprog, S);
      out.my = 1;
      const far = Math.hypot(target.x - P.x, target.z - P.z);
      out.sprint = G.chase || far > 7;   // 추격 중에는 피할 때도 달린다
      out.yaw = dodgeYaw(out.yaw);      // 막혔을 때 옆으로 돌기
      return out;
    },

    yawTo(P, tx, tz, pprog, S) {
      const total = S.totalLength;
      const dDoor = Math.hypot(P.x - S.door.x, P.z - S.door.z);
      if (dDoor < 4) return Math.atan2(S.door.x - P.x, S.door.z - P.z);
      // 코너에서는 3.2m 앞이 벽 너머를 가리키므로, 시야가 트이는 곳까지만 본다
      let look = Math.min(total, pprog + 3.2);
      let p = pointOnPath(S.path, look);
      if (!LEVEL.lineOfSight(S, P.x, P.z, p.x, p.z)) {
        look = Math.min(total, pprog + 1.3);
        p = pointOnPath(S.path, look);
      }
      let ax = p.x - P.x, az = p.z - P.z;
      if (Math.hypot(ax, az) < 0.4) { ax = tx - P.x; az = tz - P.z; }
      return Math.atan2(ax, az);
    }
  };

  NS.Squad = SQUAD;
})(window.NS);
