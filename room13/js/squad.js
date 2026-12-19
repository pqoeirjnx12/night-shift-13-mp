/* =========================================================================
   야간 당직 : 13호실  —  squad.js
   AI 동료 0~29명 · 세정고 구관 3층 자율 수색(매점 열쇠 / 퓨즈 / 사물함) ·
   위험 시 사물함 은신 · 무전 명령과 상황 대화 · 1:1 지목 대화
   ========================================================================= */
(function (NS) {
  'use strict';
  const { LEVEL } = NS;
  const { collide, navPath, lineOfSight } = LEVEL;

  const NAMES = ['도현', '서준', '민재', '하윤', '지우', '예린', '태오', '수빈', '유진', '현수',
    '지호', '아린', '건우', '소율', '재윤', '다은', '시우', '나윤', '준혁', '채원',
    '우진', '서아', '민준', '지안', '태윤', '하린', '도윤', '은서', '정우'];

  const ROLE_KO = {
    scout: '정찰', seeker: '수색', keyman: '열쇠 담당', guard: '경계', rear: '뒤 경계', follower: '따라오기'
  };

  const clamp = (v, a, b) => (v < a ? a : v > b ? b : v);
  const angNorm = (a) => { while (a > Math.PI) a -= Math.PI * 2; while (a < -Math.PI) a += Math.PI * 2; return a; };
  const pick = (arr) => arr[(Math.random() * arr.length) | 0];

  const SQUAD = {
    members: [], count: 0, mode: 'free',
    log: [], sayCooldown: 0, voiceLine: null, onSay: null,
    onFuse: null, onKey: null, onBattery: null,
    lastTalkT: -99, orderT: 0,

    reset(count, stage, player) {
      this.count = Math.max(0, Math.min(29, count | 0));
      this.members = [];
      this.mode = 'free';
      this.log = []; this.sayCooldown = 0; this.voiceLine = null;
      this.orderT = 0; this.lastTalkT = -99;
      // 시작 위치 — 각자 다른 구역(교실·매점·음악실·복도 동쪽)에서 시작한다.
      // 플레이어 앞 복도를 막지 않고, 이미 수색 중인 것처럼 보이게.
      const rooms = [
        { x: 8.5, z: 11.0 }, { x: 13.0, z: 27.0 }, { x: 32.0, z: 28.0 },
        { x: 50.0, z: 27.0 }, { x: 52.0, z: 11.0 }, { x: 12.0, z: 9.0 },
        { x: 56.0, z: 19.0 }, { x: 34.0, z: 19.0 }, { x: 26.0, z: 19.5 },
        { x: 22.0, z: 30.0 }, { x: 44.0, z: 30.0 }, { x: 18.0, z: 19.5 }
      ];
      for (let i = 0; i < this.count; i++) {
        const r = rooms[(i + 2) % rooms.length];
        const bx = r.x + ((i % 3) - 1) * 1.1 + (i > 11 ? ((i % 2) ? 1.6 : -1.6) : 0);
        const bz = r.z + (((i >> 1) % 3) - 1) * 1.0;
        const p = collide(stage, bx, bz, 0.34);
        this.members.push({
          id: i,
          name: NAMES[i % NAMES.length] + (i >= NAMES.length ? ' ' + (1 + Math.floor(i / NAMES.length)) : ''),
          role: ['scout', 'seeker', 'seeker', 'keyman', 'guard', 'rear', 'seeker'][i % 7],
          x: p.x, z: p.z, yaw: Math.PI / 2, vx: 0, vz: 0,
          speed: 2.15 + Math.random() * 0.6,
          state: 'explore', target: null, path: null, pathT: 0,
          thinkT: 0.5 + Math.random() * 1.4, phase: Math.random() * 6.28,
          hidden: false, hideLocker: null, hideT: 0,
          carry: null, carryBattery: false, stuck: 0, lastX: 0, lastZ: 0,
          flashlight: Math.random() > 0.15, crouch: false, quietT: 0,
          say: '', sayT: 0, variant: i % 4, alive: true, lookT: 0,
          reportT: 0, fuseGoal: null, keyGoal: null, status: '수색 중'
        });
      }
      // 이미 사망한 동료는 리스폰 후에도 되살아나지 않는다
      const deadSet = NS.G && NS.G.squadDead;
      if (deadSet && deadSet.size) {
        for (const m of this.members) if (deadSet.has(m.id)) {
          m.alive = false; m.state = 'dead'; m.status = '사망';
          m.hidden = false; m.path = null; m.vx = 0; m.vz = 0; m.carryBattery = false;
        }
      }
      if (NS.G) NS.G.squadAlive = this.members.filter(m => m.alive).length;
    },

    /* ------------------------------------------------------------ 무전 */
    say(text, force, who) {
      if (!this.count) return;
      if (this.quiet() && !force) return;
      if (this.sayCooldown > 0 && !force) return;
      this.sayCooldown = 2.4;
      const m = who || this.speaker();
      const line = m ? m.name + ': ' + text : text;
      this.log.push({ t: Date.now(), text: line });
      if (this.log.length > 60) this.log.shift();
      this.voiceLine = { text: line, t: 3.4 };
      if (m) this.bubble(m, text, 2.6);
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
      if (m.hidden || m.state === 'hidden' || m.state === 'crouch') return '은신 중';
      if (m.state === 'flee') return '도망 중';
      const moving = Math.hypot(m.vx || 0, m.vz || 0) > 0.3;
      if (m.carryBattery) return '이동 중';
      if (m.state === 'follow' || m.state === 'lead' || m.state === 'goto') return moving ? '이동 중' : '수색 중';
      if (m.state === 'hold') return '대기 중';
      return '수색 중';
    },

    /* 그림자 당직자·배회 개체에게 잡힘 — 실제로 탈락한다 */
    kill(m, why, G) {
      if (!m || !m.alive) return;
      G = G || NS.G;
      m.alive = false; m.state = 'dead'; m.status = '사망';
      m.hidden = false; m.hideLocker = null; m.path = null; m.vx = 0; m.vz = 0;
      m.say = '으아악—!'; m.sayT = 2.8; m.carryBattery = false; m.crouch = false;
      if (G) {
        if (!G.squadDead) G.squadDead = new Set();
        G.squadDead.add(m.id);
        G.squadAlive = this.members.filter(x => x.alive).length;
      }
      const line = m.name + ': 으아악—! (' + (why || '붙잡혔다') + ') 무전 끊김';
      this.log.push({ t: Date.now(), text: line });
      if (this.log.length > 60) this.log.shift();
      this.voiceLine = { text: line, t: 3.2 };
      if (this.onSay) this.onSay(line);
      if (this.onDeath) this.onDeath(G ? G.squadAlive : 0);
    },

    quiet() { return this.members.length > 0 && this.members.some(m => m.alive && m.quietT > 0) && this.members.every(m => !m.alive || m.quietT > 0); },

    speaker() {
      const awake = this.members.filter(m => !m.hidden && m.alive);
      if (!awake.length) return null;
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
      return awake[0];
    },

    memberByName(text) {
      for (const m of this.members) {
        const base = m.name.split(' ')[0];
        if (base && base.length >= 2 && text.indexOf(base) >= 0) return m;
      }
      return null;
    },

    zoneName(x, z) {
      const S = NS.G && NS.G.stage;
      if (!S || !S.zoneAt) return '복도';
      return S.zoneAt(x, z).label;
    },

    /* ------------------------------------------------------------ 명령 */
    command(cmd, who) {
      const S = NS.G && NS.G.stage;
      const P = NS.G && NS.G.player;
      const list = who ? [who] : this.members;
      const sayTo = (t) => this.say(t, true, who || null);
      switch (cmd) {
        case 'follow':
          this.mode = who ? this.mode : 'follow';
          for (const m of list) { m.state = 'follow'; m.path = null; m.hidden = false; m.hideLocker = null; m.crouch = false; m.role = 'follower'; }
          sayTo(pick(['따라갈게. 뒤 조심해.', '붙어 있을게.', '알았어, 네 뒤에 있으면 돼?']));
          break;
        case 'scatter':
          this.mode = 'free';
          for (const m of list) { m.state = 'explore'; m.path = null; m.hidden = false; m.hideLocker = null; m.thinkT = Math.random() * 1.6; m.role = 'seeker'; }
          sayTo(pick(['알아서 흩어져서 뒤져 볼게. 뭔가 나오면 무전할게.', '수색 들어간다. 교실부터 볼게.', '퍼져서 퓨즈 찾아볼게!']));
          break;
        case 'findFuse':
          for (const m of list) {
            m.state = 'goto'; m.fuseGoal = true; m.keyGoal = false; m.path = null;
            m.hidden = false; m.hideLocker = null;
          }
          this.mode = who ? this.mode : 'free';
          sayTo(this.count > 5 ? '퓨즈 5개! 다들 나눠서 찾자.' : '퓨즈부터 찾아볼게. 3층 전체를 뒤져야 해.');
          break;
        case 'findKey':
          for (const m of list) {
            m.state = 'goto'; m.keyGoal = true; m.fuseGoal = false; m.path = null;
            m.hidden = false; m.hideLocker = null;
          }
          sayTo('교무실 열쇠… 매점 쪽일 거야. 먼저 찾아볼게.');
          break;
        case 'hir':
        case 'hide':
          for (const m of list) this.fleeToLocker(m, true);
          sayTo('숨을게. 소리 내지 마.');
          break;
        case 'lead':
          for (const m of list) { m.state = 'lead'; m.path = null; m.hidden = false; m.crouch = false; m.role = 'scout'; }
          sayTo(pick(['내가 앞에 설게. 따라와.', '앞장설게. 손전등 앞으로 두고.']));
          break;
        case 'hold':
          for (const m of list) { m.state = 'hold'; m.path = null; }
          sayTo('멈췄어. 기다릴게.');
          break;
        case 'report':
          if (who) {
            this.say('나 여기 ' + this.zoneName(who.x, who.z) + ' 쪽이야. 이상 없어.', true, who);
          } else {
            const parts = this.members.slice(0, 5).map(m => m.name + ' ' + this.zoneName(m.x, m.z));
            this.say(parts.join(' · ') + (this.members.length > 5 ? ' …외 ' + (this.members.length - 5) + '명' : ''), true);
          }
          break;
        case 'quiet':
          for (const m of list) m.quietT = 14;
          if (!who) this.log.push({ t: Date.now(), text: '(무전을 낮춘다)' });
          break;
        case 'run':
          for (const m of list) m.speed = Math.min(4.0, m.speed + 0.9);
          sayTo('뛴다! 놓치지 마!');
          break;
        case 'lightOn':
          for (const m of list) m.flashlight = true;
          sayTo('손전등 켰어.');
          break;
        case 'lightOff':
          for (const m of list) m.flashlight = false;
          sayTo('껐어… 어둠에 눈을 맞출게.');
          break;
        case 'lookback':
          for (const m of list) m.lookT = 4.0;
          sayTo(pick(['뒤 봤어. …아직 아무것도 없어.', '뒤쪽 이상 없어. 계속 가.']));
          break;
        case 'door13':
          this.gotoPoint(list, S ? S.door.x : 0, S ? S.door.z + 1.6 : 0);
          sayTo('13호실 문 쪽으로 가볼게. 잠겨 있으면 알려줄게.');
          break;
        case 'office':
          this.gotoPoint(list, S ? S.gate.x : 0, S ? S.gate.z + 1.6 : 0);
          sayTo('교무실 앞으로 갈게.');
          break;
        case 'search':
          for (const m of list) { m.state = 'search'; m.path = null; m.hidden = false; }
          sayTo('사물함 뒤져서 배터리 찾아볼게.');
          break;
        default:
          return false;
      }
      return true;
    },

    gotoPoint(list, x, z) {
      for (const m of list) { m.state = 'goto'; m.tx = x; m.tz = z; m.path = null; }
    },

    parse(text) {
      const t = (text || '').replace(/\s+/g, '').toLowerCase();
      if (!t) return null;
      if (/열쇠|키(를|를찾)|key/.test(t)) return 'findKey';
      if (/퓨즈|휴즈|fuse/.test(t)) return 'findFuse';
      if (/교무실/.test(t)) return 'office';
      if (/13호실|13번|철문|출구|탈출/.test(t)) return 'door13';
      if (/위치|어디(야|있)|보고|상황/.test(t)) return 'report';
      if (/(불|손전등|라이트|전등)(를|을)?(꺼|끄|off)|꺼봐|꺼줘/.test(t)) return 'lightOff';
      if (/(불|손전등|라이트|전등)(를|을)?(켜|키|on)|켜봐|켜줘/.test(t)) return 'lightOn';
      if (/조용|쉿|말하지|말줄|입닥|quiet/.test(t)) return 'quiet';
      if (/숨(어|어줘|어있|자|는)|은신|엄폐|사물함으로|피해/.test(t)) return 'hide';
      if (/뒤(를|쪽)?\s*(봐|보|확인|조심|경계)|뒤봐|lookback/.test(t)) return 'lookback';
      if (/사물함|뒤져|뒤적|캐비닛|찾아봐|수색/.test(t)) return 'search';
      if (/멈춰|멈|정지|서있|그만|스톱|stop/.test(t)) return 'hold';
      if (/뛰어|달려|뛰자|빨리|서둘|sprint|run/.test(t)) return 'run';
      if (/앞장|앞서|선두|앞에가|리드|lead/.test(t)) return 'lead';
      if (/따라와|모여|집결|붙어|따라오|follow|이리와|와봐/.test(t)) return 'follow';
      if (/흩어|자율|알아서|탐색|퍼져|돌아다녀|free|explore|가봐/.test(t)) return 'scatter';
      return null;
    },

    handle(text, who) {
      if (!this.count) return null;
      const c = this.parse(text);
      if (c) { this.command(c, who || null); return true; }
      this.talk(text, who);
      return true;
    },

    /* ------------------------------------------------------------ 대화 */
    talk(text, who) {
      const raw = (text || '').trim();
      if (!raw) return null;
      const t = raw.replace(/\s+/g, '');
      const named = who || this.memberByName(raw);
      const m = named || this.speaker();
      if (!m) return null;
      if (m.hidden) { this.say('(사물함 안에서) …쉿. 지금은 말하지 마.', true, m); return null; }
      const G = NS.G || {};
      const S = G.stage || {};
      const P = G.player || { x: 0, z: 0 };
      const near = Math.hypot(m.x - P.x, m.z - P.z);
      const zone = this.zoneName(m.x, m.z);
      const fuses = G.fuses ? G.fuses.filter(f => f.taken).length : 0;
      const proctor = (G.proctor && G.proctor.state === 'chase');
      const say = (line) => this.say(line, true, m);

      if (/^(안녕|하이|반가|ㅎㅇ|hello|hi|어)|안녕하/.test(t)) {
        return say(pick(['…응. 아직 숨 쉬고 있어. 너는 괜찮아?', '왔어. 여기 조용한데, 조용한 게 더 무서워.', m.name + '이야. 무전 잘 들려.']));
      }
      if (/이름|누구(야|세요|임)|넌누구/.test(t)) {
        return say(m.name + '이야. ' + (ROLE_KO[m.role] || '수색') + ' 맡고 있어. 지금 ' + this.count + '명이 같이 있어.');
      }
      if (/무섭|무서|겁|살수있|죽을|죽나|괜찮을까|끝날까/.test(t)) {
        const l = [];
        if (proctor) l.push('저 발소리… 아직 따라오고 있어.');
        l.push(pick(['무서워. 근데 여기서 멈추면 더 무서워져.', '솔직히 다리 떨려. 그래도 너랑 같이 갈게.', '무서운 게 아니라, 이렇게 조용한 게 무서운 거야.']));
        if (G.battery < 30) l.push('손전등도 얼마 없어. 아껴야 해.');
        return say(l.join(' '));
      }
      if (/퓨즈|전원|전기|불이안/.test(t)) {
        return say(fuses + '/5 개 모았어. ' + (fuses >= 5 ? '이제 13호실 문을 열 수 있어!' : '아직 ' + (5 - fuses) + '개 남았어. 교무실 안에도 두 개 있다고 했지.'));
      }
      if (/열쇠|교무사|교무실/.test(t)) {
        return say(G.hasKey ? '교무실 열쇠는 챙겼어. 이제 교무실 문을 열 수 있어.' : '열쇠는 아직 못 찾았어. 매점 진열대 쪽을 다시 뒤져볼게.');
      }
      if (/어디|위치|존|구역/.test(t)) {
        return say('나 지금 ' + zone + ' 쪽이야. ' + (near < 6 ? '네 근처야.' : '조금 떨어져 있어.'));
      }
      if (/13호실|철문|문/.test(t)) {
        return say(G.doorOpen ? '13호실 문 열렸어!! 나와!' : '13호실 철문은 아직 잠겨 있어. 퓨즈 5개를 전부 꽂아야 해.');
      }
      if (/사물함|숨/.test(t)) {
        return say('위험하면 가까운 사물함으로 숨을게. 너도 그렇게 해.');
      }
      if (/고마|땡큐|thank/.test(t)) {
        return say(pick(['…그런 말 하지 마. 아직 나가지도 못했어.', '천만이야. 살아서 나가자.']));
      }
      // 잡담 — 가까이 있으면 상황 얘기
      const chat = proctor
        ? ['지금 말 하지 마… 발소리 들려.', '숨 참아. 지나갈 때까지.']
        : ['이 학교, 10년 전에 폐교했다며?', '매점에 과자 남아 있으면 좋겠다.', zone + '는 아직 안 뒤져 봤어. 이따 가보자.', '무전기 배터리도 아껴야 하는데.'];
      return say(pick(chat));
    },

    /* ------------------------------------------------------------ 상태 */
    nearestLocker(m, maxD) {
      const S = NS.G && NS.G.stage;
      if (!S || !S.lockers || !S.lockers.length) return null;
      let best = null, bd = maxD == null ? 8 : maxD;
      for (const l of S.lockers) {
        const d = Math.hypot(l.fx - m.x, l.fz - m.z);
        if (d < bd) { bd = d; best = l; }
      }
      return best ? { l: best, d: bd } : null;
    },

    fleeToLocker(m, forced) {
      if (m.hidden || !m.alive) return;
      const lk = this.nearestLocker(m, 15);
      this.bubble(m, pick(['꺄악—! 숨어!!', '저기 온다! 사물함으로!', '숨자!!']), 2.0);
      if (!lk) { m.crouch = true; m.path = null; m.state = 'crouch'; return; }
      if (lk.d < 1.6) {
        m.hidden = true; m.hideLocker = lk.l; m.state = 'hidden';
        m.x = lk.l.fx; m.z = lk.l.fz;
        m.vx = m.vz = 0; m.path = null;
        m.hideT = 0;
        return;
      }
      m.state = 'flee'; m.path = navPath(NS.G.stage, m.x, m.z, lk.l.fx, lk.l.fz);
      m.pathT = 0; m.hideLocker = lk.l; m.crouch = false;
    },

    /* 목표 지점 고르기 */
    chooseTarget(m, stage, G) {
      // 1) 열쇠 담당 → 열쇠
      if (m.role === 'keyman' && !G.hasKey && G.key && !G.key.taken) {
        return { x: G.key.x, z: G.key.z, why: 'key' };
      }
      // 2) 지정 목표
      if (m.fuseGoal) {
        const f = this.nearestFreeFuse(m, G);
        if (f) return { x: f.x, z: f.z, why: 'fuse' };
        m.fuseGoal = false;
      }
      if (m.keyGoal) {
        if (G.key && !G.key.taken) return { x: G.key.x, z: G.key.z, why: 'key' };
        m.keyGoal = false;
      }
      // 3) 자율 — 아직 안 가본 구역 / 남은 퓨즈
      const f2 = this.nearestFreeFuse(m, G);
      if (f2 && (m.role === 'seeker' || Math.random() < 0.6)) return { x: f2.x, z: f2.z, why: 'fuse' };
      const spots = (stage.patrol || []).filter(p => !p.taken);
      if (!spots.length) return null;
      let best = null, bd = 1e9;
      for (const p of spots) {
        const d = Math.hypot(p.x - m.x, p.z - m.z) + Math.random() * 6;
        if (d < bd) { bd = d; best = p; }
      }
      return best ? { x: best.x, z: best.z, why: 'patrol' } : null;
    },

    nearestFreeFuse(m, G) {
      let best = null, bd = 1e9;
      for (const f of (G.fuses || [])) {
        if (f.taken) continue;
        if (f.office && !G.gateOpen) continue;
        const d = Math.hypot(f.x - m.x, f.z - m.z);
        if (d < bd) { bd = d; best = f; }
      }
      return best;
    },

    /* ------------------------------------------------------------ 프레임 */
    update(dt, G) {
      if (!this.count) return;
      this.sayCooldown = Math.max(0, this.sayCooldown - dt);
      if (this.voiceLine) { this.voiceLine.t -= dt; if (this.voiceLine.t <= 0) this.voiceLine = null; }
      const stage = G.stage;
      const P = G.player;
      const proctor = G.proctor;
      const danger = !!(proctor && (proctor.state === 'chase' || (Math.hypot(proctor.x - P.x, proctor.z - P.z) < 7 && proctor.alert > 0.2)));
      for (const m of this.members) {
        if (m.sayT > 0) { m.sayT -= dt; if (m.sayT <= 0) m.say = ''; }
        if (!m.alive) { m.status = '사망'; continue; }
        m.quietT = Math.max(0, m.quietT - dt);
        m.lookT = Math.max(0, m.lookT - dt);
        if (m.hidden) {
          m.hideT += dt;
          m.status = '은신 중';
          // 위험이 지나가면 나온다
          const safe = !proctor || (proctor.state !== 'chase' && Math.hypot(proctor.x - m.x, proctor.z - m.z) > 9);
          if (safe && m.hideT > 3.4) { m.hidden = false; m.state = 'explore'; m.path = null; }
          continue;
        }

        /* 잡히면 실제로 사망 — 그림자 당직자(추격 중)·배회 개체(추격 중)에게 붙잡혔을 때 */
        if (proctor && proctor.stun <= 0 && proctor.state === 'chase') {
          const pdh = Math.hypot(proctor.x - m.x, proctor.z - m.z);
          if (pdh < 1.15) { this.kill(m, '그림자 당직자', G); continue; }
        }
        for (const w of (G.prowlers || [])) {
          if (w.stun > 0 || w.state !== 'chase') continue;
          if (Math.hypot(w.x - m.x, w.z - m.z) < 1.0) { this.kill(m, '어둠 속의 무언가', G); break; }
        }
        if (!m.alive) continue;

        // 위험 → 은신 (당직자·배회 개체가 가까워지면 비명과 함께 실제로 도망)
        const md = proctor ? Math.hypot(proctor.x - m.x, proctor.z - m.z) : 1e9;
        let threat = proctor && proctor.stun <= 0 && ((proctor.state === 'chase' && md < 9) || md < 3.6);
        for (const w of (G.prowlers || [])) {
          if (w.stun > 0) continue;
          const wd = Math.hypot(w.x - m.x, w.z - m.z);
          if (wd < (w.state === 'chase' ? 7 : 2.6)) threat = true;
        }
        if (threat) {
          if (m.state !== 'flee' && m.state !== 'hidden') this.fleeToLocker(m);
          if (m.state === 'flee') {
            // 달려가는 중에 사물함에 닿으면 들어간다
            const lk = this.nearestLocker(m, 15);
            if (lk && lk.d < 1.5) {
              m.hidden = true; m.hideLocker = lk.l; m.state = 'hidden';
              m.x = lk.l.fx; m.z = lk.l.fz; m.vx = m.vz = 0; m.path = null; m.hideT = 0;
              this.bubble(m, '…숨었다', 1.6);
              continue;
            }
          }
        } else if (m.state === 'flee') {
          m.state = 'explore'; m.path = null;
        }
        if (m.hidden) { m.status = '은신 중'; continue; }

        m.thinkT -= dt;
        if (m.thinkT <= 0) {
          m.thinkT = 1.2 + Math.random() * 2.2;
          if (m.state === 'explore' || m.state === 'goto' || m.state === 'search' || m.state === 'hold' || m.state === 'follow' || m.state === 'lead' || m.state === 'crouch') {
            if (m.state !== 'hold' && m.state !== 'follow' && m.state !== 'lead') {
              const t = this.chooseTarget(m, stage, G);
              if (t) {
                m.state = 'goto'; m.tx = t.x; m.tz = t.z; m.why = t.why;
                m.path = navPath(stage, m.x, m.z, t.x, t.z); m.pathT = 0;
              }
            }
            // 자율 탐색이면 랜덤 목적지
            if ((m.state === 'explore' || m.state === 'search') && (!m.path || Math.random() < 0.35)) {
              const t2 = this.chooseTarget(m, stage, G);
              if (t2) { m.state = 'goto'; m.tx = t2.x; m.tz = t2.z; m.path = navPath(stage, m.x, m.z, t2.x, t2.z); m.pathT = 0; }
            }
          }
        }

        // 따라오기 / 앞장서기 — 플레이어 기준 목표 갱신
        if (m.state === 'follow') {
          const back = 1.6 + (m.id % 5) * 0.55;
          const tx = P.x - Math.sin(P.yaw) * back + Math.cos(P.yaw) * ((m.id % 2 ? 1 : -1) * 0.6);
          const tz = P.z - Math.cos(P.yaw) * back - Math.sin(P.yaw) * ((m.id % 2 ? 1 : -1) * 0.6);
          if (!m.path || Math.hypot(m.x - tx, m.z - tz) > 2.2) { m.tx = tx; m.tz = tz; m.path = navPath(stage, m.x, m.z, tx, tz); }
        } else if (m.state === 'lead') {
          const tx = P.x + Math.sin(P.yaw) * 4.5, tz = P.z + Math.cos(P.yaw) * 4.5;
          if (!m.path || m.pathT > 1.4) { m.tx = tx; m.tz = tz; m.path = navPath(stage, m.x, m.z, tx, tz); m.pathT = 0; }
        }

        // 이동
        let speed = m.speed;
        if (m.state === 'flee') speed = 3.6;
        if (m.crouch) speed *= 0.5;
        if (m.state === 'hold' || m.state === 'hidden') speed = 0;
        if (m.path && m.path.length && speed > 0) {
          const wp = m.path[0];
          const dx = wp.x - m.x, dz = wp.z - m.z;
          const d = Math.hypot(dx, dz);
          if (d < 0.38) { m.path.shift(); }
          else {
            const want = Math.atan2(dx, dz);
            m.yaw += angNorm(want - m.yaw) * Math.min(1, dt * 6.5);
            const step = Math.min(d, speed * dt);
            const nx = m.x + Math.sin(m.yaw) * step, nz = m.z + Math.cos(m.yaw) * step;
            const c = collide(stage, nx, nz, 0.34);
            m.x = c.x; m.z = c.z;
            m.phase += dt * (speed > 3 ? 5.2 : 3.6);
            m.vx = Math.sin(m.yaw) * speed; m.vz = Math.cos(m.yaw) * speed;
          }
          if (!m.path.length) {
            m.path = null;
            // 도착하면 오래 서 있지 않고 바로 다음 구석으로
            if (m.state === 'goto' && m.thinkT > 0.3) m.thinkT = 0.15 + Math.random() * 0.4;
          }
        } else if (m.state === 'hold' || m.state === 'crouch') {
          m.vx = m.vz = 0;
          if (m.lookT > 0) m.yaw += Math.sin((G.time || 0) * 3) * dt * 1.4;
        }

        // 플레이어를 막지 않게 비켜준다 (정면은 옆/뒤로)
        if (m.state !== 'follow' && m.state !== 'lead') {
          const pdx = m.x - P.x, pdz = m.z - P.z, pdist = Math.hypot(pdx, pdz);
          if (pdist > 1e-3 && pdist < 0.95) {
            const k = Math.min(0.95 - pdist, 0.15) / pdist;
            const cc = collide(stage, m.x + pdx * k, m.z + pdz * k, 0.34);
            m.x = cc.x; m.z = cc.z;
          } else if (pdist > 1e-3 && pdist < 3.2) {
            const fx = Math.sin(P.yaw), fz = Math.cos(P.yaw);
            const dot = (pdx * fx + pdz * fz) / pdist;
            if (dot > 0.2) {
              const lat = pdx * Math.cos(P.yaw) - pdz * Math.sin(P.yaw);
              const side = lat >= 0 ? 1 : -1;
              const rx = Math.cos(P.yaw) * side, rz = -Math.sin(P.yaw) * side;
              const press = Math.min(0.06, dt * (1.6 + dot * 3.2));
              const c1 = collide(stage, m.x + rx * press, m.z + rz * press, 0.34);
              if (Math.hypot(c1.x - m.x, c1.z - m.z) > press * 0.35) { m.x = c1.x; m.z = c1.z; }
              else {
                const c2 = collide(stage, m.x - fx * press, m.z - fz * press, 0.34);
                m.x = c2.x; m.z = c2.z;
              }
            }
          }
        }

        // 끼임 감지
        m.pathT += dt;
        if (m.state === 'goto' || m.state === 'flee') {
          if (Math.hypot(m.x - m.lastX, m.z - m.lastZ) < 0.06) m.stuck += dt; else m.stuck = 0;
          m.lastX = m.x; m.lastZ = m.z;
          if (m.stuck > 1.6 || m.pathT > 9) {
            m.stuck = 0; m.pathT = 0;
            m.thinkT = 0; m.path = null;
            if (m.state === 'flee') this.fleeToLocker(m);
          }
        }

        // 아이템 줍기 · 상태 갱신
        this.tryPickup(m, G, dt);
        m.status = this.statusOf(m);
      }
      // 생존자 수 변동 알림
      const aliveN = this.members.filter(m => m.alive).length;
      if (G.squadAlive !== aliveN) {
        G.squadAlive = aliveN;
        if (this.onDeath) this.onDeath(aliveN);
      }
    },

    tryPickup(m, G, dt) {
      const P = G.player || { x: 0, z: 0 };
      const pd = (x, z) => Math.hypot(P.x - x, P.z - z);
      // 초반 40초는 동료가 '찾아서 알려 주기'만 한다 (플레이어가 먼저 둘러볼 시간)
      const grace = (G.elapsed || 0) < 40;
      // 퓨즈 — 플레이어가 가까이 있으면 양보하고 위치만 알린다
      for (const f of (G.fuses || [])) {
        if (f.taken) continue;
        if (f.office && !G.gateOpen) continue;
        if (Math.hypot(f.x - m.x, f.z - m.z) < 0.9) {
          if (pd(f.x, f.z) < 9 || grace) {
            if (!f.reported) {
              f.reported = true;
              this.say(this.zoneName(f.x, f.z) + '에 퓨즈 있어! 아직 안 가져갔어 — 네가 가까우면 챙겨.', true, m);
            }
            continue;
          }
          m.fuseT = (m.fuseT || 0) + dt;
          if (m.fuseT < 1.6) continue;
          m.fuseT = 0;
          if (this.onFuse) this.onFuse(f, m);
          this.say(this.zoneName(f.x, f.z) + '에서 퓨즈 챙겼다! (' + (G.fuseDone || 0) + '/5)', true, m);
        } else if (m.fuseT) m.fuseT = 0;
      }
      // 열쇠
      const k = G.key;
      if (k && !k.taken && Math.hypot(k.x - m.x, k.z - m.z) < 0.9) {
        if (pd(k.x, k.z) < 11 || grace) {
          if (!k.reported) { k.reported = true; this.say('매점에 교무실 열쇠 있다! 네가 챙겨.', true, m); }
        } else {
          m.keyT = (m.keyT || 0) + dt;
          if (m.keyT >= 1.6) { m.keyT = 0; if (this.onKey) this.onKey(k, m); this.say('교무실 열쇠 찾았어. 이제 교무실 열 수 있어!', true, m); }
        }
      } else if (m.keyT) m.keyT = 0;
      // 배터리
      for (const b of (G.batteries || [])) {
        if (b.taken) continue;
        if (Math.hypot(b.x - m.x, b.z - m.z) < 0.7) {
          if (pd(b.x, b.z) < 8) continue;
          b.taken = true; m.carryBattery = true;
          this.say('배터리 하나 챙겼어. 너한테 줄게.', true, m);
        }
      }
      if (m.carryBattery) {
        if (Math.hypot(P.x - m.x, P.z - m.z) < 1.8) {
          m.carryBattery = false;
          if (this.onBattery) this.onBattery(25);
          this.say('배터리, 받아.', true, m);
        }
      }
    },

    markSearched() {}
  };

  NS.Squad = SQUAD;
})(window.NS);
