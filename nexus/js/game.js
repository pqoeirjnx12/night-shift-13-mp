/* 심야 관제실 : 404 — 게임 코어 */
(function () {
  const NX = (window.NX = window.NX || {});
  const U = NX.U, Wd = NX.World, A = NX.Audio;
  const Game = (NX.Game = {});
  const G = {};
  NX.G = G;

  const PROP_SIZE = {
    locker: [1.0, 1.95], gurney: [1.65, 0.95], wheelchair: [0.9, 1.1], mannequin: [0.72, 1.7],
    generator: [1.7, 1.3], console: [2.6, 1.5], altar: [1.7, 1.35], fusebox: [0.8, 1.1], chair: [0.72, 0.95],
    bodybag: [1.5, 0.62], crashcart: [0.85, 1.15], barricade: [1.5, 0.62], plant: [0.72, 1.0],
    ivstand: [0.6, 1.55], camera: [0.8, 0.6], fuse: [0.36, 0.5], barrel: [0.7, 0.9],
  };

  const GHOSTS = {
    sleepwalker: {
      name: '몽유자', tag: 'SOMNAMBULIST',
      tokens: { emf: '전자기 4.8 mG — 느린 맥동', uv: '맨발 발자국, 발끝이 안쪽', voice: '"…어디… 어디에…"' },
      desc: '잠든 채 걷는 자. 빛에 반응하지 않고, 발소리를 따라온다.',
    },
    watcher: {
      name: '감시자', tag: 'WATCHER',
      tokens: { emf: '전자기 5.0 mG — 일정한 폭주', uv: '뜨거운 손자국, 유리에 눌린', voice: '"…보고 있다…"' },
      desc: '보는 자. 카메라와 눈이 마주치면 가까워진다. 빛 앞에서만 물러난다.',
    },
    mimic: {
      name: '모방체', tag: 'MIMIC',
      tokens: { emf: '불규칙 전자기 — 사람 파형', uv: '다섯 손가락, 사람보다 길다', voice: '"…나야. 나…"' },
      desc: '따라 하는 자. 목소리와 실루엣을 훔친다. 자외선 아래에서만 형태가 드러난다.',
    },
  };
  NX.GHOSTS = GHOSTS;

  const MONSTER_INFO = {
    watcher: { name: '감시자', speed: 1.35, hunt: 2.25, sight: 17, color: '#9fd6c8' },
    stalker: { name: '추적자', speed: 1.55, hunt: 3.35, sight: 12, color: '#e0b3a0' },
    mimic: { name: '모방체', speed: 1.15, hunt: 2.75, sight: 10, color: '#c9b7e0' },
  };
  NX.MONSTER_INFO = MONSTER_INFO;

  const ALLY_NAMES = ['한서준', '윤지호', '백다은', '임도현', '서지우', '강민재', '오하린', '정태윤', '문세진', '류가온', '신유빈', '차도경', '남기훈', '박소율', '조은찬', '홍시우', '김나연', '이준서', '최아람', '장현우', '노유진', '구본재', '심재원', '탁민서', '황도현', '연소민', '진하람', '표지훈', '여진욱'];
  const ALLY_ROLES = ['감시', '조사', '정비', '수송'];

  Game.DEFAULTS = {
    aiCount: 3,
    difficulty: 'normal',
    mode: 'solo',
    room: '',
    playerName: '나',
  };

  Game.start = function (cfg) {
    Object.assign(G, {
      cfg: Object.assign({}, Game.DEFAULTS, cfg || {}),
      running: true,
      over: false,
      won: false,
      t: 0,
      phase: 1,
      power: 100,
      blackout: false,
      doors: { l: false, r: false },
      doorBang: 0,
      fuses: 3,
      carrying: false,
      gens: Wd.generators.map((g) => ({ id: g.id, x: g.x, z: g.z, name: g.name, zone: g.zone, done: false, prog: 0, fuse: false, aiWork: 0 })),
      shutterOpen: false,
      ghostType: U.choice(['sleepwalker', 'watcher', 'mimic']),
      tokens: [],
      identified: false,
      sealed: false,
      anomalies: [],
      anomalyCd: 24,
      anomalySeq: 0,
      skill: null,
      tablet: false,
      camSel: 0,
      jumpscare: 0,
      jumpscareKind: 'jumpscare',
      screenFlash: 0,
      shake: 0,
      danger: 0,
      heart: 0,
      msg: '',
      msgT: 0,
      prompt: '',
      interact: null,
      flashOn: true,
      battery: 100,
      uv: false,
      equip: 0,
      stamina: 100,
      hidden: null,
      hiddenT: 0,
      repairing: null,
      noise: 0,
      score: 0,
      radio: [],
      kills: 0,
      cluesFound: 0,
      allies: [],
      monsters: [],
      entities: [],
      startTime: performance.now(),
      fps: 60,
      lastT: performance.now(),
      frame: 0,
      reports: 0,
      ghostRushCd: 0,
      lastRadioAt: 0,
      aiReportCd: 10,
      exitHold: 0,
      breakerHold: 0,
      doorAnim: { l: 0, r: 0 },
      allyDeaths: 0,
      allyDead: (cfg && cfg.keepDead && G.allyDead) ? G.allyDead : new Set(),
      playerDead: false,
      config: cfg || {},
      mt: {},
    });

    G.players = [{ id: 'host', name: (cfg && cfg.playerName) || '나', x: Wd.spawn.x, z: Wd.spawn.z }];
    G.player = {
      x: Wd.spawn.x, z: Wd.spawn.z, a: 0, pitch: -0.04,
      vx: 0, vz: 0, radius: 0.26,
      bob: 0, moving: 0, sprint: false,
      light: true, uv: false,
      name: cfg && cfg.playerName ? cfg.playerName : '나',
    };

    // 단서 노드 3개 (emf/uv/voice 하나씩)
    const spots = U.shuffle(Wd.clueSpots).slice(0, 3);
    const kinds = U.shuffle(['emf', 'uv', 'voice']);
    G.clues = spots.map((s, i) => ({ x: s.x, z: s.z, zone: s.zone, kind: kinds[i], found: false, prog: 0 }));

    // 몬스터
    G.monsters = [];
    spawnMonster('watcher');
    G.monsters[0].x = 38; G.monsters[0].z = 8;
    G.monsters[0].state = 'roam';

    setupAllies(cfg ? cfg.aiCount : 3);

    G.anomalyCd = 18;
    G.tablet = false;
    G.ui = NX.UI || null;
    A.bgm(true, 0.5);
    A.loop('heartbeat', 0.0, false);
    A.loop('static', 0.0, false);
    NX.UI && NX.UI.reset();
    radio('관제', '야간 근무 시작. 22:00 정각입니다.', 'sys');
    radio('관제', '발전기 3대를 복구해 정문 셔터를 여세요. CCTV 이상현상은 즉시 신고.', 'sys');
    return G;
  };

  function setupAllies(n) {
    G.allies = [];
    const roles = ['monitor', 'scout', 'runner', 'mechanic'];
    const names = U.shuffle(ALLY_NAMES);
    n = U.clamp(n | 0, 0, 27);
    const deadSet = (G.cfg && G.cfg.keepDead) ? G.allyDead : null;
    for (let i = 0; i < n; i++) {
      const role = roles[i % roles.length];
      const home = role === 'monitor' ? { x: U.rand(20, 24), z: U.rand(21.5, 23.5) } : Wd.randomFloorIn([13, 13, 30, 29]);
      const a = {
        id: 'ai' + i, slot: i, name: names[i % names.length], role,
        x: home.x, z: home.z, a: Math.random() * 6.28, target: null, state: 'search', status: '수색 중',
        say: '', sayT: 0, taskT: 0, taskKey: '', speechCd: U.rand(3, 9),
        alive: true, downT: 0, carry: null, workGen: null, workClue: null,
        speed: 1.15 + Math.random() * 0.2, isAI: true,
        vx: 0, vz: 0, fleeT: 0, hideT: 0, hidden: false, patrol: null, patrolT: 0,
        roam: false, roamT: 0, roamPt: null,
        unstick: 0, stuckT: 0, lx: home.x, lz: home.z,
      };
      if (deadSet && deadSet.has(i)) {
        a.alive = false; a.state = 'dead'; a.status = '사망';
      }
      G.allies.push(a);
    }
  }

  function spawnMonster(type, x, z) {
    const info = MONSTER_INFO[type];
    const m = {
      type, x: x == null ? 38 : x, z: z == null ? 8 : z, a: 0,
      state: 'roam', target: null, huntT: 0, loseT: 0, attackT: 0,
      stun: 0, seen: 0, speed: info.speed, phase: 0,
      pathT: 0, idleT: 0, flashSeen: 0, mimic: type === 'mimic',
      revealed: 0, growlCd: U.rand(3, 9), zone: null,
    };
    G.monsters.push(m);
    return m;
  }
  Game.spawnMonster = spawnMonster;

  function radio(who, text, tone) {
    G.radio.push({ who, text, t: G.t, tone: tone || 'normal' });
    if (G.radio.length > 40) G.radio.shift();
    if (NX.UI) NX.UI.pushRadio(who, text, tone);
  }
  Game.radio = radio;

  function say(text, dur) {
    G.msg = text; G.msgT = dur || 2.4;
    if (NX.UI) NX.UI.setMsg(text);
  }
  Game.say = say;

  function noise(amount, x, z) {
    G.noise = Math.min(3, G.noise + amount);
}
  Game.noise = noise;

  /* ---------------- 입력 ---------------- */
  const keys = {};
  Game.keys = keys;
  let lookDX = 0, lookDY = 0;
  let touchMove = { x: 0, y: 0, active: false };
  let sprintHeld = false;

  Game.onKey = function (e, down) {
    const k = e.key;
    keys[k.toLowerCase()] = down;
    if (k === 'Shift') sprintHeld = down;
    if (!down) return;
    if (!G.running || G.over) return;
    if (k === 'Tab') {
      e.preventDefault();
      toggleTablet();
      return;
    }
    if (k === ' ') {
      if (G.skill) { e.preventDefault(); skillHit(); }
      return;
    }
    if (G.tablet || G.skill) return;
    if (k === '1') selectEquip(0);
    if (k === '2') selectEquip(1);
    if (k === '3') selectEquip(2);
    if (k.toLowerCase() === 'e') doInteract();
    if (k.toLowerCase() === 'q') toggleDoor('l');
    if (k.toLowerCase() === 'r') toggleDoor('r');
    if (k.toLowerCase() === 'f') toggleLight();
    if (k === 'Escape') {
      if (G.tablet) toggleTablet(false);
    }
  };

  Game.look = function (dx, dy) {
    if (!G.running || G.over) return;
    const s = Game.sensitivity || 1;
    if (!G.tablet && !G.skill && !G.jumpscare) {
      G.player.a += dx * 0.0022 * s;
      G.player.pitch = U.clamp(G.player.pitch - dy * 0.0018 * s, -0.85, 0.85);
    }
  };

  Game.setMove = function (x, y, active) {
    touchMove.x = x; touchMove.y = y; touchMove.active = active;
  };

  Game.toggleTablet = function (on) { toggleTablet(on); };
  function toggleTablet(on) {
    if (G.over) return;
    G.tablet = on == null ? !G.tablet : !!on;
    if (G.tablet) A.play('radio', 0.4);
    if (NX.UI) NX.UI.setTablet(G.tablet);
  }
  Game.toggleLight = toggleLight;
  function toggleLight() {
    if (G.battery <= 0) { A.play('bad', 0.5); say('배터리 방전'); return; }
    G.player.light = !G.player.light;
    A.play('pickup', 0.3);
  }

  function selectEquip(i) {
    G.equip = i;
    G.uv = i === 1;
    A.play('pickup', 0.25);
    say(['전자기 측정기 (EMF)', 'UV·열화상 스캐너', '영혼 무전기'][i]);
    if (NX.UI) NX.UI.setEquip(i);
  }
  Game.selectEquip = selectEquip;

  /* ---------------- 상호작용 ---------------- */
  function nearestInteract() {
    const p = G.player;
    let best = null, bd = 1.65;
    const consider = (x, z, kind, data, label, dist, bias) => {
      const d = U.dist2(p.x, p.z, x, z) - (bias || 0);
      if (d < (dist || bd)) { bd = d; best = { kind, data, label, x, z, d }; }
    };
    if (G.hidden) return { kind: 'locker_out', label: '사물함에서 나가기', x: p.x, z: p.z };
    // 발전기
    for (const g of G.gens) {
      if (!g.done) consider(g.x, g.z, 'gen', g, g.fuse ? '발전기 수리' : (G.carrying ? '퓨즈 장착' : '발전기 (퓨즈 필요)'), 1.9, 0.35);
    }
    // 퓨즈 선반
    if (G.fuses > 0 && !G.carrying) consider(Wd.fuseShelf.x, Wd.fuseShelf.z, 'fuse', null, `코어 퓨즈 챙기기 (${G.fuses})`, 1.7, 0.3);
    // 제단
    consider(Wd.altar.x, Wd.altar.z + 0.4, 'altar', null, G.sealed ? '봉인 완료' : (G.identified ? '부적 꽂기' : '제단 (귀신 판별 필요)'), 1.8, 0.4);
    // 단서
    for (const c of G.clues) {
      if (c.found) continue;
      const need = c.kind === 'emf' ? 0 : c.kind === 'uv' ? 1 : 2;
      consider(c.x, c.z, 'clue', c, (G.equip === need ? '단서 조사' : ['전자기 측정기 필요', 'UV·열화상 필요', '영혼 무전기 필요'][need]), 1.7, 0.5);
    }
    // 사물함
    for (const l of Wd.lockers) consider(l.x, l.z, 'locker', l, '사물함 숨기', 1.25);
    // 바리케이드
    for (const b of Wd.barricades) {
      if (b.used) continue;
      consider(b.x, b.z, 'barricade', b, '바리케이드 넘어뜨리기', 1.3);
    }
    // 배전반 (정전 복구)
    consider(32.9, 5.0, 'breaker', null, G.blackout ? '비상 배전반 복구 (길게)' : '배전반 점검', 1.6);
    // 셔터
    if (G.shutterOpen) consider(22, 34.6, 'exit', null, '정문으로 탈출', 2.0);
    // 관제 콘솔 (관제실)
    if (p.x > 18 && p.x < 27 && p.z > 17 && p.z < 26) consider(22, 19.9, 'console', null, '관제 단말기', 1.8);
    return best;
  }
  Game.nearestInteract = nearestInteract;

  function doInteract() {
    if (G.hidden) { unhide(); return; }
    const it = nearestInteract();
    if (!it) { say('상호작용할 것이 없다'); return; }
    if (NX.Net && NX.Net.connected && !NX.Net.isHost) {
      const p = G.player;
      if (it.kind === 'gen') {
        NX.Net.send({ k: 'act', kind: 'gen', id: it.data.id, x: p.x, z: p.z });
        if (it.data.fuse) startSkill(it.data);
        else if (G.carrying) { it.data.fuse = true; G.carrying = false; A.play('door', 0.6); }
        return;
      }
      if (it.kind === 'fuse') { NX.Net.send({ k: 'act', kind: 'fuse', x: p.x, z: p.z }); G.fuses = Math.max(0, G.fuses - 1); G.carrying = true; return; }
      if (it.kind === 'clue') { NX.Net.send({ k: 'act', kind: 'clue', x: p.x, z: p.z }); it.data.found = true; return; }
      if (it.kind === 'altar') { NX.Net.send({ k: 'act', kind: 'altar', x: p.x, z: p.z }); return; }
      if (it.kind === 'breaker') { NX.Net.send({ k: 'act', kind: 'breaker', x: p.x, z: p.z }); return; }
      if (it.kind === 'exit') { NX.Net.send({ k: 'act', kind: 'exit', x: p.x, z: p.z }); return; }
      if (it.kind === 'console') { toggleTablet(true); return; }
    }
    if (it.kind === 'gen') interactGen(it.data);
    else if (it.kind === 'fuse') {
      G.fuses--; G.carrying = true;
      A.play('pickup', 0.6);
      say('코어 퓨즈를 챙겼다. 무겁다.');
      radio('관제', '퓨즈 하나 확보. 발전기로 이동해.', 'sys');
    } else if (it.kind === 'altar') interactAltar();
    else if (it.kind === 'clue') interactClue(it.data);
    else if (it.kind === 'locker') hideIn(it.data);
    else if (it.kind === 'barricade') dropBarricade(it.data);
    else if (it.kind === 'breaker') { /* 길게 누름 */ }
    else if (it.kind === 'exit') tryExit();
    else if (it.kind === 'console') { toggleTablet(true); }
  }
  Game.doInteract = doInteract;

  function interactGen(g) {
    if (!g.fuse) {
      if (!G.carrying) { say('코어 퓨즈가 필요하다'); A.play('bad', 0.5); return; }
      g.fuse = true; G.carrying = false;
      A.play('door', 0.6); say(g.name + '에 퓨즈 장착');
      radio('관제', '퓨즈 장착 확인. 수리 스킬체크 시작해.', 'sys');
      return;
    }
    startSkill(g);
  }

  function interactClue(c) {
    const need = c.kind === 'emf' ? 0 : c.kind === 'uv' ? 1 : 2;
    if (G.equip !== need) {
      say(['전자기 측정기가 필요하다', 'UV·열화상 스캐너가 필요하다', '영혼 무전기가 필요하다'][need]);
      A.play('bad', 0.4);
      return;
    }
    if (c.kind === 'emf') A.play('emf', 0.8);
    else if (c.kind === 'voice') A.play('whisper', 0.8);
    else A.play('pickup', 0.4);
    const tok = GHOSTS[G.ghostType].tokens[c.kind];
    c.found = true;
    G.tokens.push({ kind: c.kind, text: tok });
    G.cluesFound++;
    A.play('ok', 0.5);
    say('단서 확보: ' + tok, 3.2);
    radio('관제', '단서 기록 완료. 태블릿에서 귀신 유형을 판별해.', 'sys');
    if (G.tokens.length >= 3) say('단서 3개 확보. 태블릿에서 유형을 판별하라.', 3.6);
    if (NX.UI) NX.UI.refreshTablet();
  }

  function interactAltar() {
    if (G.sealed) { say('이미 봉인되었다'); return; }
    if (!G.identified) { say('귀신 유형을 먼저 판별해야 한다 (태블릿)'); A.play('bad', 0.5); return; }
    if (G.identified !== G.ghostType) {
      A.play('bad', 0.9); A.play('explosion', 0.6);
      noise(2.5);
      G.power = Math.max(0, G.power - 12);
      G.shake = 1.2;
      say('제단이 부적을 태워버렸다! 유형이 틀렸다.', 3.4);
      radio('관제', '경고 — 판별 오류. 괴물들이 반응한다!', 'warn');
      alertMonsters(G.player.x, G.player.z, 20);
      G.identified = false;
      if (NX.UI) NX.UI.refreshTablet();
      return;
    }
    G.sealed = true;
    A.play('seal', 1.0);
    if (NX.UI) NX.UI.sealFlash();
    say('봉인 성공. 괴물들의 움직임이 느려진다.', 4);
    radio('관제', '봉인 성공! 놈들이 약해졌어. 발전기에 집중해!', 'good');
    G.power = Math.min(100, G.power + 10);
    for (const m of G.monsters) { m.stun = Math.max(m.stun, 3); m.speed *= 0.78; }
  }

  function dropBarricade(b) {
    b.used = true; b.down = true;
    A.play('door', 0.9);
    noise(0.4);
    say('바리케이드를 넘어뜨렸다! 추격이 늦춰진다.');
    for (const m of G.monsters) {
      if (m.state === 'hunt' && U.dist2(m.x, m.z, b.x, b.z) < 7) { m.stun = 2.4; m.state = 'search'; }
    }
  }

  function hideIn(l) {
    const near = G.monsters.some((m) => m.state === 'hunt' && U.dist2(m.x, m.z, G.player.x, G.player.z) < 9);
    G.hidden = l;
    G.hiddenT = 0;
    G.player.x = l.x; G.player.z = l.z + 0.15;
    A.play('door', 0.4);
    say(near ? '사물함에 숨었다. 숨을 죽여라…' : '사물함에 숨었다');
    l.occupied = true;
  }
  function unhide() {
    if (G.hidden) G.hidden.occupied = false;
    G.hidden = null;
    A.play('door', 0.3);
    say('사물함에서 나왔다');
  }
  Game.hideIn = hideIn;
  Game.unhide = unhide;

  function tryExit() {
    const p = G.player;
    if (!G.shutterOpen) { say('셔터가 잠겨 있다. 발전기를 복구해야 한다.'); return; }
    if (p.z > 34.2 && p.x > 20.4 && p.x < 23.6) win();
    else say('정문 셔터로 이동해라');
  }

  function toggleDoor(side) {
    if (NX.Net && NX.Net.connected && !NX.Net.isHost) { NX.Net.send({ k: 'act', kind: 'door', side }); G.doors[side] = !G.doors[side]; return; }
    const p = G.player;
    const inCtrl = p.x > 17.5 && p.x < 26.5 && p.z > 16.5 && p.z < 25.5;
    if (!inCtrl && !(side === 'l' ? p.x < 18.6 : p.x > 25.4)) { say('관제실 문 조작은 관제실에서'); return; }
    if (G.blackout) { say('정전 — 문이 잠겼다'); A.play('bad', 0.5); return; }
    G.doors[side] = !G.doors[side];
    A.play('door', 0.9);
    if (G.doors[side]) G.power = Math.max(0, G.power - 0.5);
  }
  Game.toggleDoor = toggleDoor;

  /* ---------------- 스킬체크 ---------------- */
  function startSkill(g) {
    if (G.skill) return;
    if (Wd.zoneAt(G.player.x, G.player.z) === null) return;
    G.skill = { gen: g, ang: Math.random() * Math.PI * 2, speed: 1.9 + G.phase * 0.5, hits: 0, need: 3, arc: 0.62 - G.phase * 0.05, result: 0, cool: 0.25 };
    G.repairing = g;
    A.loop('generator', 0.28, true);
    if (NX.UI) NX.UI.showSkill(true);
  }
  Game.startSkill = startSkill;

  function skillHit() {
    const s = G.skill;
    if (!s || s.cool > 0) return;
    // 성공 판정: 포인터가 성공 구간 안
    const success = Math.abs(U.angDiff(s.ang, Math.PI * 1.5)) < s.arc;
    s.cool = 0.35;
    const guestMode = NX.Net && NX.Net.connected && !NX.Net.isHost;
    if (guestMode) {
      NX.Net.send({ k: 'genhit', id: s.gen.id, ok: success });
      s.result = success ? 1 : -1;
      if (success) {
        s.hits++;
        s.speed *= 1.12;
        A.play('ok', 0.55);
        if (s.hits >= s.need) {
          A.play('win', 0.6);
          G.skill = null; G.repairing = null;
          if (NX.UI) NX.UI.showSkill(false);
          say('수리 신호 전송 완료', 2);
        }
      } else {
        A.play('explosion', 0.9);
        G.shake = 0.9;
        say('스킬체크 실패 — 폭발음!', 2.4);
      }
      setTimeout(() => { if (G.skill) G.skill.result = 0; }, 300);
      return;
    }
    if (success) {
      s.hits++;
      s.result = 1;
      s.speed *= 1.12;
      A.play('ok', 0.55);
      if (s.hits >= s.need) {
        s.gen.done = true;
        s.gen.prog = 1;
        A.loop('generator', 0, false);
        A.play('win', 0.6);
        G.skill = null; G.repairing = null;
        if (NX.UI) NX.UI.showSkill(false);
        const done = G.gens.filter((x) => x.done).length;
        radio('관제', `발전기 ${done}/3 복구.`, 'good');
        say(`${s.gen.name} 복구 완료 (${done}/3)`, 3);
        G.power = Math.min(100, G.power + 8);
        G.phase = 1 + Math.min(2, Math.floor(done));
        if (done >= 3) {
          G.shutterOpen = true;
          Wd.setShutter(true);
          Wd.clearFields();
          A.play('klaxon', 0.5);
          radio('관제', '전 발전기 복구! 정문 셔터가 열린다 — 탈출해!', 'good');
          say('정문 셔터 개방! 탈출하라!', 5);
          alertMonsters(G.player.x, G.player.z, 40);
        } else {
          spawnPhaseMonster();
        }
        if (NX.UI) NX.UI.refresh();
      }
    } else {
      s.hits = Math.max(0, s.hits - 1);
      s.result = -1;
      A.play('explosion', 0.9);
      A.play('bad', 0.6);
      noise(2.0);
      G.shake = 0.9;
      G.power = Math.max(0, G.power - 3);
      say('스킬체크 실패 — 폭발음이 퍼졌다!', 2.6);
      radio('관제', '폭발음! 놈들이 들었다. 조심해.', 'warn');
      alertMonsters(G.player.x, G.player.z, 18);
    }
    setTimeout(() => { if (G.skill) G.skill.result = 0; }, 300);
  }
  Game.skillHit = skillHit;

  function spawnPhaseMonster() {
    const have = G.monsters.filter((m) => m.alive !== false).map((m) => m.type);
    const pool = ['watcher', 'stalker', 'mimic'].filter((t) => !have.includes(t));
    if (pool.length === 0) return;
    const t = U.choice(pool);
    const z = U.choice(Wd.zones);
    const pos = Wd.randomFloorIn(z.rect);
    const m = spawnMonster(t, pos.x, pos.z);
    m.state = 'roam';
    radio('관제', `새 신호 — ${z.name}에서 ${MONSTER_INFO[t].name} 반응.`, 'warn');
  }
  Game.spawnPhaseMonster = spawnPhaseMonster;

  function alertMonsters(x, z, radius) {
    for (const m of G.monsters) {
      if (U.dist2(m.x, m.z, x, z) < radius) {
        m.state = 'hunt'; m.target = { x, z }; m.huntT = 8; m.loseT = 0;
      }
    }
  }
  Game.alertMonsters = alertMonsters;

  /* ---------------- 업데이트 ---------------- */
  Game.update = function (dt) {
    if (!G.running || G.over) {
      if (G.jumpscare > 0) {
        G.jumpscare -= dt;
        if (NX.UI) NX.UI.tickJumpscare(dt);
      }
      return;
    }
    G.t += dt;
    G.mt = G.mt || {};
    G.frame++;
    const p = G.player;

    // 입력 → 이동
    let ix = 0, iz = 0;
    if (keys['w'] || keys['arrowup']) iz += 1;
    if (keys['s'] || keys['arrowdown']) iz -= 1;
    if (keys['a'] || keys['arrowleft']) ix -= 1;
    if (keys['d'] || keys['arrowright']) ix += 1;
    if (touchMove.active) { ix += touchMove.x; iz += touchMove.y; }
    const len = Math.hypot(ix, iz);
    if (len > 1) { ix /= len; iz /= len; }
    const wantSprint = (sprintHeld || Game.sprintTouch) && G.stamina > 2 && len > 0.2 && !G.carrying && !G.skill && !G.hidden;
    const baseSpeed = 2.35;
    let spd = baseSpeed * (G.carrying ? 0.74 : 1) * (wantSprint ? 1.72 : 1);
    if (G.hidden) spd = 0;
    if (G.skill) spd = 0;
    if (G.tablet) spd *= 0.0;
    if (G.equip === 1) spd *= 0.94;
    // 이동 적용 (슬라이드)
    const ca = Math.cos(p.a), sa = Math.sin(p.a);
    const mvx = (ix * ca + iz * sa) * spd * dt;
    const mvz = (ix * sa - iz * ca) * spd * dt;
    if (mvx || mvz) {
      if (!Wd.canStand(p.x + mvx, p.z, p.radius)) { /* 벽 */ } else p.x += mvx;
      if (!Wd.canStand(p.x, p.z + mvz, p.radius)) { /* 벽 */ } else p.z += mvz;
      p.moving = Math.min(1, p.moving + dt * 6);
      p.bob += dt * (wantSprint ? 13 : 9);
    } else p.moving = Math.max(0, p.moving - dt * 5);

    if (wantSprint) {
      G.stamina = Math.max(0, G.stamina - dt * 21);
      p.sprint = true;
      noise(dt * 0.9, p.x, p.z);
      G.mt.step = (G.mt.step || 0) + dt;
      if (G.mt.step > 0.34) { G.mt.step = 0; A.play('step', 0.18, 1.1 + Math.random() * 0.2); }
    } else {
      p.sprint = false;
      G.stamina = Math.min(100, G.stamina + dt * 12);
    }
    if (len > 0.1 && !wantSprint) {
      G.mt.step = (G.mt.step || 0) + dt;
      if (G.mt.step > 0.55) { G.mt.step = 0; A.play('step', 0.1, 0.9 + Math.random() * 0.2); }
    }

    // 손전등 배터리
    if (p.light) {
      G.battery = Math.max(0, G.battery - dt * 0.55);
      if (G.battery <= 0) { p.light = false; A.play('powerdown', 0.6); say('손전등 배터리 방전'); }
    } else {
      G.battery = Math.min(100, G.battery + dt * 0.22);
    }

    // 터치 시점(관성)
    // 전력
    let drain = 0;
    if (G.doors.l) drain += 7;
    if (G.doors.r) drain += 7;
    if (G.doorBang > 0) drain += 11;
    if (G.blackout) drain = 0;
    G.power = Math.max(0, G.power - drain * dt);
    if (G.power <= 0 && !G.blackout) startBlackout();

    // 전력 게이지 회복 소량 (발전기)
    if (!G.blackout) G.power = Math.min(100, G.power + dt * 0.25);

    G.noise = Math.max(0, G.noise - dt * 0.55);
    G.shake = Math.max(0, G.shake - dt * 1.6);
    G.screenFlash = Math.max(0, G.screenFlash - dt * 2.4);
    if (G.msgT > 0) { G.msgT -= dt; if (G.msgT <= 0 && NX.UI) NX.UI.setMsg(''); }
    if (G.doorBang > 0) G.doorBang = Math.max(0, G.doorBang - dt);

    const isGuest = NX.Net && NX.Net.connected && !NX.Net.isHost;
    if (!isGuest) {
      updateAnomalies(dt);
      updateSkill(dt);
      updateMonsters(dt);
      updateAllies(dt);
    }
    updateDanger(dt);
    if (NX.Net) { NX.Net.tickHost(dt); NX.Net.tickGuest(dt); }
    G.interact = nearestInteract();
    if (NX.UI) NX.UI.tick(dt);
    // 상호작용 프롬프트
    const prompt = G.interact ? (G.interact.kind === 'gen' && G.interact.data.done ? '' : G.interact.label) : '';
    G.prompt = prompt;
    if (NX.UI) NX.UI.setPrompt(prompt);

    // 정전 복구 홀드
    const nearBreaker = U.dist2(p.x, p.z, 32.9, 5.0) < 1.7;
    if (nearBreaker && keys['e'] && G.blackout) {
      G.breakerHold += dt;
      if (G.breakerHold > 3.4) {
        G.blackout = false; G.power = 55; G.breakerHold = 0;
        A.loop('klaxon', 0, false); A.play('powerdown', 0.8, 0.7);
        radio('관제', '전력 복구! 문이 다시 작동한다.', 'good');
        say('비상 전력 복구', 3);
      }
    } else G.breakerHold = 0;

    // 탈출 판정
    if (G.shutterOpen && p.z > 35.4 && p.x > 20.6 && p.x < 23.4) win();

    // 카메라/시간
    if (G.t > 0 && Math.floor(G.t * 2) !== Math.floor((G.t - dt) * 2)) {
      // 2초마다 위협도
    }
    if (NX.UI) NX.UI.tickHud(G, dt);
  };

  function updateSkill(dt) {
    const s = G.skill;
    if (!s) return;
    s.cool = Math.max(0, s.cool - dt);
    s.ang += s.speed * dt;
    if (s.ang > Math.PI * 2) s.ang -= Math.PI * 2;
    // 자동 실패 없음 (플레이어가 계속 시도)
  }

  function updateAnomalies(dt) {
    G.anomalyCd -= dt;
    if (G.anomalyCd <= 0) {
      G.anomalyCd = Math.max(8, 22 - G.phase * 4) + Math.random() * 7;
      if (G.anomalies.filter((a) => !a.done).length < 2) {
        const zone = U.choice(Wd.zones);
        const types = ['mannequin', 'blood', 'stare', 'inverted', 'swarm', 'face'];
        const a = {
          id: ++G.anomalySeq, zone: zone.id, type: U.choice(types),
          t: 0, life: 34 - G.phase * 4, done: false, p: U.rand(0.2, 0.8), q: Math.random(),
        };
        G.anomalies.push(a);
        A.play('radio', 0.4);
        radio('관제', `${zone.name} CCTV에 이상 신호. 확인해.`, 'warn');
        if (NX.UI) NX.UI.glitchCam(zone.id);
      }
    }
    for (const a of G.anomalies) {
      if (a.done) continue;
      a.t += dt;
      if (a.t > a.life) {
        a.done = true;
        const z = Wd.zoneById(a.zone);
        const pos = Wd.randomFloorIn(z.rect);
        const t = U.choice(['watcher', 'stalker', 'mimic']);
        const m = spawnMonster(t, pos.x, pos.z);
        m.state = 'hunt'; m.huntT = 20;
        radio('관제', `${z.name} 이상현상 실체화 — ${MONSTER_INFO[t].name}!`, 'warn');
        say('신고하지 않은 이상현상이 실체화했다!', 3.4);
        G.shake = 0.7;
      }
    }
    if (G.anomalies.length > 8) G.anomalies = G.anomalies.filter((a) => !a.done).slice(-6);
  }

  Game.reportAnomaly = function (zoneId) {
    if (NX.Net && NX.Net.connected && !NX.Net.isHost) {
      NX.Net.send({ k: 'act', kind: 'report', zone: zoneId });
      say('신고 신호를 관제로 전송했다', 2);
      return { ok: true, pending: true };
    }
    const active = G.anomalies.filter((a) => !a.done && a.zone === zoneId);
    if (active.length === 0) {
      G.power = Math.max(0, G.power - 7);
      A.play('bad', 0.8);
      noise(1.2);
      say('오탐 신고 — 전력 손실, 소음 발생', 2.6);
      radio('관제', '오탐이야. 신중하게.', 'warn');
      return { ok: false };
    }
    const a = active[0];
    a.done = true;
    G.reports++;
    G.score += 120;
    G.power = Math.min(100, G.power + 4);
    A.play('ok', 0.7);
    const z = Wd.zoneById(zoneId);
    say(`${z.name} 이상현상 신고 완료`, 2.6);
    radio('관제', `${z.name} 이상현상 제거 확인.`, 'good');
    if (Math.random() < 0.45) {
      // 신고 보상: 단서 하나 위치 힌트
      const c = G.clues.find((x) => !x.found);
      if (c) radio('관제', `단서 신호 — ${Wd.zoneById(c.zone) ? Wd.zoneById(c.zone).name : c.zone} 쪽.`, 'sys');
    }
    if (NX.UI) NX.UI.refreshTablet();
    return { ok: true };
  };

  Game.identify = function (type) {
    if (G.identified) return;
    if (NX.Net && NX.Net.connected && !NX.Net.isHost) { NX.Net.send({ k: 'act', kind: 'identify', type }); G.identified = type; if (NX.UI) NX.UI.refreshTablet(); return; }
    if (G.tokens.length < 3) { say('단서가 3개 필요하다'); A.play('bad', 0.5); return; }
    G.identified = type;
    if (type === G.ghostType) {
      A.play('ok', 0.8);
      say('귀신 유형 판별: ' + GHOSTS[type].name + ' — 영안실 제단으로', 4);
      radio('관제', '판별 일치. 영안실 제단에 부적을 꽂아.', 'good');
      G.score += 250;
    } else {
      A.play('bad', 0.8);
      say('판별이 틀렸다. 단서를 다시 확인해.', 3.2);
      G.identified = false;
      G.power = Math.max(0, G.power - 5);
    }
    if (NX.UI) NX.UI.refreshTablet();
  };

  function startBlackout() {
    G.blackout = true;
    G.power = 0;
    G.doors.l = false; G.doors.r = false;
    A.loop('klaxon', 0.35, true);
    A.play('powerdown', 1.0);
    G.shake = 1.2;
    radio('관제', '전력 0 — 정전! 전원 폭주. 배전반으로 가!', 'warn');
    say('정전 — 전체 폭주 페이즈', 4);
    for (const m of G.monsters) { m.state = 'hunt'; m.huntT = 30; m.speed = MONSTER_INFO[m.type].hunt * 0.92; }
  }
  Game.startBlackout = startBlackout;

  /* ---------------- 몬스터 ---------------- */
  function updateMonsters(dt) {
    let p = G.player;
    for (const m of G.monsters) {
      // 가장 가까운 플레이어 추적 (멀티)
      if (G.players && G.players.length > 1) {
        let best = G.player, bd = U.dist2(m.x, m.z, G.player.x, G.player.z);
        for (const pl of G.players) {
          if (pl.id === 'host') continue;
          const dd = U.dist2(m.x, m.z, pl.x, pl.z);
          if (dd < bd) { bd = dd; best = pl; }
        }
        p = best;
      }
      const isLocalTarget = p === G.player;
      if (m.stun > 0) { m.stun -= dt; continue; }
      const info = MONSTER_INFO[m.type];
      const d = U.dist2(m.x, m.z, p.x, p.z);
      const canSee = Wd.los(m.x, m.z, p.x, p.z) && d < info.sight && !G.hidden;
      const inFlash = p.light && G.battery > 0 && canSee && d < 9;
      const heard = G.noise > 0.8 && d < 15;

      if (m.type === 'watcher') {
        if (inFlash && d < 8.5) {
          m.state = 'retreat'; m.stun = 0.5;
          m.retreatT = 1.6;
          m.x += (m.x - p.x) / (d || 1) * dt * 2.4;
          m.z += (m.z - p.z) / (d || 1) * dt * 2.4;
          if (Math.random() < dt * 2) A.at('growl', p, m, 0.4);
          continue;
        }
        if (canSee && d < info.sight) { m.state = 'hunt'; m.huntT = 6; m.target = { x: p.x, z: p.z }; }
      }
      if (m.type === 'stalker') {
        if (heard || (canSee && d < info.sight)) { m.state = 'hunt'; m.huntT = 7; m.target = { x: p.x, z: p.z }; }
      }
      if (m.type === 'mimic') {
        if (G.equip === 1 && d < 7 && Wd.los(m.x, m.z, p.x, p.z)) { m.revealed = 1.5; }
        if (m.revealed > 0) m.revealed -= dt;
        if (d < 2.6 && !G.hidden && (m.revealed <= 0 || d < 1.6)) { m.state = 'hunt'; m.huntT = 5; m.target = { x: p.x, z: p.z }; }
      }

      if (G.hidden) {
        // 사물함 앞에서 수색
        if (d < 2.0 && m.state === 'hunt') {
          m.searchT = (m.searchT || 0) + dt;
          if (m.searchT > 3.2 && Math.random() < dt * 0.9) {
            G.hidden.occupied = false;
            G.hidden = null;
            A.play('door', 1.0);
            G.jumpscare = 1.4; G.jumpscareKind = m.type;
            A.play('scream', 1.0);
            die(m.type);
            return;
          }
        } else m.searchT = 0;
      }

      // 이동
      let speed = m.state === 'hunt' ? info.hunt : info.speed;
      if (G.sealed) speed *= 0.82;
      if (m.state === 'hunt') {
        m.huntT -= dt;
        // 색적 상실
        if (!canSee && !heard) {
          m.loseT += dt;
          if (m.loseT > 4.5) { m.state = 'search'; m.searchLeft = 4; m.loseT = 0; }
        } else m.loseT = 0;
        // 마지막 위치로 이동
        const tgt = m.target || { x: p.x, z: p.z };
        moveMonster(m, tgt, speed * dt * 1.0, dt);
        if (d < 0.95 && !(isLocalTarget && G.hidden)) {
          if (isLocalTarget) {
            A.play('scream', 1.0);
            G.jumpscare = 1.6; G.jumpscareKind = m.type;
            die(m.type);
            return;
          }
          // 원격 플레이어: 관제실로 후송
          p.x = Wd.spawn.x + U.rand(-0.6, 0.6); p.z = Wd.spawn.z;
          if (NX.Net && NX.Net.sendTo) NX.Net.sendTo(p.id, { k: 'down', type: m.type });
          radio('관제', (p.name || '요원') + ' 부상 — 관제실로 후송됐다.', 'warn');
          m.state = 'roam'; m.target = null; m.stun = 1.5;
        }
      } else if (m.state === 'search') {
        m.searchLeft = (m.searchLeft || 4) - dt;
        m.a += dt * 1.4;
        if (m.searchLeft <= 0) { m.state = 'roam'; m.target = null; m.pathT = 0; }
      } else if (m.state === 'retreat') {
        m.retreatT -= dt;
        if (m.retreatT <= 0) { m.state = 'roam'; m.target = null; }
      } else {
        // 배회: 관제실 접근 + 랜덤 구역
        m.idleT -= dt;
        if (!m.target || m.idleT <= 0) {
          m.idleT = U.rand(5, 10);
          const zone = U.choice(Wd.zones);
          const pos = Wd.randomFloorIn(zone.rect);
          m.target = pos;
        }
        moveMonster(m, m.target, speed * dt * 0.55, dt);
        const dd = U.dist2(m.x, m.z, m.target ? m.target.x : 0, m.target ? m.target.z : 0);
        if (dd < 0.8) { m.target = null; m.idleT = U.rand(2, 5); }
      }
      m.zone = Wd.zoneAt(m.x, m.z);
      // 근접 growl
      m.growlCd -= dt;
      if (m.growlCd <= 0 && d < 12) {
        m.growlCd = U.rand(6, 13);
        A.at('growl', p, m, m.state === 'hunt' ? 0.55 : 0.25);
      }
      // 관제실 문 앞 처리
      const nearDoorL = U.dist2(m.x, m.z, 17.5, 21.5) < 1.4;
      const nearDoorR = U.dist2(m.x, m.z, 27.5, 21.5) < 1.4;
      if (nearDoorL || nearDoorR) {
        const side = nearDoorL ? 'l' : 'r';
        if (G.doors[side]) {
          if (m.state === 'hunt' || m.state === 'roam') {
            G.doorBang = Math.max(G.doorBang, 0.4);
            if (Math.random() < dt * 3) A.play('door', 0.7);
            m.stun = Math.max(m.stun, 1.2);
          }
        } else if (m.state !== 'retreat') {
          m.state = 'hunt'; m.huntT = 8;
        }
      }
    }
  }

  function moveMonster(m, target, amount, dt) {
    if (!target) return;
    const step = Wd.stepToward(m.x, m.z, target.x, target.z, 0.6);
    if (!step) return;
    const dx = step.x - m.x, dz = step.z - m.z;
    const d = Math.hypot(dx, dz) || 1;
    m.x += (dx / d) * Math.min(amount, d);
    m.z += (dz / d) * Math.min(amount, d);
    m.a = Math.atan2(dx, -dz);
  }

  function die(type) {
    if (G.playerDead) return;
    G.playerDead = true;
    G.running = false;
    G.over = true;
    G.won = false;
    G.shake = 1.4;
    A.bgm(false);
    A.loop('heartbeat', 0, false);
    A.loop('siren', 0.0, false);
    A.loop('generator', 0, false);
    if (NX.Net && !NX.Net.isHost && NX.Net.connected) NX.Net.send({ k: 'act', kind: 'died' });
    if (NX.UI) NX.UI.playJumpscare(type);
  }
  Game.die = die;

  function win() {
    if (G.over) return;
    G.over = true; G.running = false; G.won = true;
    G.score += 600 + Math.round(Math.max(0, 300 - G.t) * 2);
    A.bgm(false);
    A.play('win', 1.0);
    A.loop('heartbeat', 0, false);
    A.loop('siren', 0, false);
    A.loop('generator', 0, false);
    if (NX.UI) NX.UI.showResult(true, { t: G.t });
  }
  Game.win = win;

  /* ---------------- AI 동료 — 능동 수색·이동·도망·은신·사망 ---------------- */
  let UI_ALLY_SIG = '';

  function allySay(a, text, dur) {
    if (!a.alive || !text) return;
    a.say = String(text).slice(0, 26);
    a.sayT = dur || 2.4;
  }

  /* 괴물에게 잡힘 — 실제로 탈락한다. 시체는 남지 않고, 다시 살아나지도 않는다 */
  function killAlly(a, why) {
    if (!a.alive) return;
    a.alive = false; a.state = 'dead'; a.status = '사망';
    a.hidden = false; a.carry = false; a.vx = 0; a.vz = 0; a.fleeT = 0;
    a.say = '으아악—!'; a.sayT = 2.8;
    G.allyDeaths++;
    if (!G.allyDead) G.allyDead = new Set();
    G.allyDead.add(a.slot != null ? a.slot : 0);
    radio(a.name, '으아악—! (' + (why || '괴물') + ') 무전 끊김', 'warn');
    if (NX.UI && NX.UI.refreshTablet) NX.UI.refreshTablet();
  }

  function allyMoveStep(a, step, dt, speed) {
    if (!step) return 0;
    const dx = step.x - a.x, dz = step.z - a.z;
    const dd = Math.hypot(dx, dz);
    if (dd < 0.01) return 0;
    const s = Math.min(dd, speed * dt);
    const nx = a.x + (dx / dd) * s, nz = a.z + (dz / dd) * s;
    if (Wd.solid(nx, nz, 0.24)) return 0;
    a.x = nx; a.z = nz;
    a.vx = (dx / dd) * speed; a.vz = (dz / dd) * speed;
    a.a = Math.atan2(dx, -dz);
    return s;
  }

  /* 막혔을 때 옆 각도로 돌아서 빠져나온다 */
  function allyStepFallback(a, tx, tz, dt, speed) {
    const base = Math.atan2(tx - a.x, tz - a.z);
    for (const off of [0.5, -0.5, 1.0, -1.0, 1.5, -1.5, 2.1, -2.1]) {
      const ang = base + off;
      const nx = a.x + Math.sin(ang) * speed * dt, nz = a.z + Math.cos(ang) * speed * dt;
      if (Wd.solid(nx, nz, 0.24)) continue;
      a.x = nx; a.z = nz; a.a = ang;
      a.vx = Math.sin(ang) * speed; a.vz = Math.cos(ang) * speed;
      return true;
    }
    return false;
  }

  /* 괴물 반대 방향으로 실제로 달아난다 (벽에 막히면 각도를 틀어서) */
  function allyFleeStep(a, threat, dt) {
    const base = Math.atan2(a.x - threat.x, a.z - threat.z);
    const speed = Math.min(a.speed * 2.7, 3.9);
    const d0 = U.dist2(a.x, a.z, threat.x, threat.z);
    for (const off of [0, 0.45, -0.45, 0.9, -0.9, 1.35, -1.35, 1.9, -1.9, 2.5, -2.5]) {
      const ang = base + off;
      const nx = a.x + Math.sin(ang) * speed * dt, nz = a.z + Math.cos(ang) * speed * dt;
      if (Wd.solid(nx, nz, 0.24)) continue;
      if (U.dist2(nx, nz, threat.x, threat.z) <= d0) continue;
      a.x = nx; a.z = nz; a.a = ang;
      a.vx = Math.sin(ang) * speed; a.vz = Math.cos(ang) * speed;
      return true;
    }
    a.vx = 0; a.vz = 0;
    return false;
  }

  function updateAllies(dt) {
    const p = G.player;
    for (const a of G.allies) {
      if (a.sayT > 0) { a.sayT -= dt; if (a.sayT <= 0) a.say = ''; }
      if (!a.alive) { a.status = '사망'; continue; }

      /* ── 위협 감지: 괴물이 다가오면 비명/경고 말풍선과 함께 실제로 도망치거나 은신 */
      let threat = null, td = 99;
      for (const m of G.monsters) {
        const d = U.dist2(m.x, m.z, a.x, a.z);
        const range = m.state === 'hunt' ? 7.0 : 3.0;
        if (d < range && d < td) { td = d; threat = m; }
      }
      if (threat) {
        const nm = (MONSTER_INFO[threat.type] || {}).name || '괴물';
        // 따라잡히면 실제로 사망 — 더 이상 따라오지도, 되살아나지도 않는다
        if (td < (threat.state === 'hunt' ? 0.95 : 0.55)) { killAlly(a, nm); continue; }
        if (a.state !== 'flee' && a.state !== 'hiding') {
          a.state = 'flee'; a.fleeT = 1.5 + Math.random() * 0.7;
          allySay(a, U.choice(['꺄악—! ' + nm + '다!', '도망쳐!!', '저기 온다! 뛰어!']), 2.2);
          radio(a.name, U.choice(['꺄악—! ' + nm + '가 온다!', '도망쳐—!', '여기 있다! 살려줘!']), 'warn');
        }
      }

      if (a.state === 'flee' || a.state === 'hiding') {
        a.fleeT -= dt;
        if (a.state === 'flee') {
          // 괴물이 시야에서 사라지고 가까우면 숨을 죽인다 (은신)
          if (threat && td < 3.6 && !Wd.los(threat.x, threat.z, a.x, a.z)) {
            a.state = 'hiding'; a.hideT = 1.8; a.vx = 0; a.vz = 0;
            a.status = '은신 중'; allySay(a, '…숨 참아.', 1.4);
            continue;
          }
          if (!threat || a.fleeT <= 0) {
            a.state = 'search'; a.vx = 0; a.vz = 0; a.patrol = null; a.taskKey = '';
          } else {
            allyFleeStep(a, threat, dt);
            a.status = '도망 중';
            continue;
          }
        } else {
          a.vx = 0; a.vz = 0;
          a.hideT -= dt;
          if (a.hideT <= 0 || !threat || td > 5.5) { a.state = 'search'; a.fleeT = 0; a.patrol = null; a.taskKey = ''; }
          else { a.status = '은신 중'; continue; }
        }
      }

      /* ── 스스로 작전 수행 (수색·이동·작전) */
      a.speechCd -= dt;
      if (a.speechCd <= 0) {
        a.speechCd = U.rand(7, 15);
        allyChat(a);
      }
      const task = allyTask(a, dt);
      if (task) {
        const key = task.kind + '|' + (task.gen ? task.gen.id : '') + '|' + (task.clue ? task.clue.x : '') +
          '|' + (task.pt ? Math.round(task.pt.x * 10) + ',' + Math.round(task.pt.z * 10) : '');
        if (a.taskKey !== key) { a.taskKey = key; a.taskT = 0; }
        const d = U.dist2(a.x, a.z, task.x, task.z);
        if (d > 1.0) {
          const step = Wd.stepToward(a.x, a.z, task.x, task.z, 0.8);
          const moved = allyMoveStep(a, step, dt, a.speed);
          if (moved <= 0.0001) {
            if (!allyStepFallback(a, task.x, task.z, dt, a.speed)) { a.vx = 0; a.vz = 0; }
          }
          a.state = 'moving';
          // 2.5초 동안 거의 못 나아가면 끼인 것으로 보고 다른 구역으로 돌린다
          if (Math.hypot(a.x - (a.lx == null ? a.x : a.lx), a.z - (a.lz == null ? a.z : a.lz)) > 0.12) {
            a.lx = a.x; a.lz = a.z; a.stuckT = 0;
          } else {
            a.stuckT = (a.stuckT || 0) + dt;
            if (a.stuckT > 2.5) { a.stuckT = 0; a.unstick = 4; a.taskKey = ''; a.patrol = null; a.patrolT = 0; }
          }
        } else {
          a.vx = 0; a.vz = 0;
          a.state = 'working';
          a.taskT += dt;
          if (task.kind === 'fetch') {
            if (a.taskT > 1.4 && !a.carry && G.fuses > 0) {
              G.fuses--; a.carry = true; a.taskT = 0; a.taskKey = '';
              allySay(a, '퓨즈 확보!', 2.0);
              radio(a.name, '퓨즈 확보. 발전기로 갈게.', 'normal');
            }
          } else if (task.kind === 'install') {
            if (a.taskT > 1.4 && a.carry) {
              task.gen.fuse = true; a.carry = false; a.taskT = 0; a.taskKey = '';
              allySay(a, task.gen.name + ' 장착!', 2.0);
              radio(a.name, task.gen.name + '에 퓨즈 장착 완료.', 'good');
            }
          } else if (task.kind === 'gen') {
            if (a.taskT > 6) {
              a.taskT = 0;
              task.gen.aiWork = (task.gen.aiWork || 0) + 1;
              allySay(a, '수리 중… ' + Math.round((task.gen.aiWork / 4) * 100) + '%', 2.0);
              if (task.gen.aiWork >= 4) {
                task.gen.done = true; task.gen.prog = 1;
                const done = G.gens.filter((x) => x.done).length;
                radio(a.name, `${task.gen.name} 수리 완료. (${done}/3)`, 'good');
                allySay(a, '수리 완료!', 2.2);
                A.play('ok', 0.5);
                G.phase = 1 + Math.min(2, Math.floor(done));
                if (done >= 3 && !G.shutterOpen) {
                  G.shutterOpen = true; Wd.setShutter(true); Wd.clearFields();
                  radio('관제', '전 발전기 복구 — 정문 셔터 개방!', 'good');
                  say('정문 셔터가 열렸다!', 4);
                } else if (done < 3) spawnPhaseMonster();
              } else {
                radio(a.name, `${task.gen.name} 수리 중… ${Math.round((task.gen.aiWork / 4) * 100)}%`, 'normal');
              }
            }
          } else if (task.kind === 'clue') {
            if (a.taskT > 5.5) {
              a.taskT = 0;
              const c = task.clue;
              if (!c.found) {
                c.found = true;
                const tok = GHOSTS[G.ghostType].tokens[c.kind];
                G.tokens.push({ kind: c.kind, text: tok });
                G.cluesFound++;
                allySay(a, '단서 발견!', 2.2);
                radio(a.name, `단서 찾았어 — ${tok}`, 'good');
                if (NX.UI) NX.UI.refreshTablet();
              }
            }
          }
        }
      }

      /* ── 플레이어를 막지 않게 비켜준다 (정면이면 옆/뒤로) */
      {
        const pdx = a.x - p.x, pdz = a.z - p.z, pd = Math.hypot(pdx, pdz);
        if (pd > 1e-3 && pd < 0.85) {
          const k = (0.85 - pd) / pd;
          const nx = a.x + pdx * k, nz = a.z + pdz * k;
          if (!Wd.solid(nx, nz, 0.24)) { a.x = nx; a.z = nz; }
        } else if (pd > 1e-3 && pd < 2.6) {
          const fx = Math.sin(p.a), fz = -Math.cos(p.a);
          const dot = (pdx * fx + pdz * fz) / pd;
          if (dot > 0.25) {
            const lat = pdx * (-Math.cos(p.a)) + pdz * Math.sin(p.a);
            const side = lat >= 0 ? 1 : -1;
            const rx = -Math.cos(p.a) * side, rz = Math.sin(p.a) * side;
            const press = dt * (1.8 + dot * 3.6);
            const nx = a.x + rx * press, nz = a.z + rz * press;
            if (!Wd.solid(nx, nz, 0.24)) { a.x = nx; a.z = nz; }
            else {
              const bx = a.x - fx * press, bz = a.z - fz * press;
              if (!Wd.solid(bx, bz, 0.24)) { a.x = bx; a.z = bz; }
            }
          }
        }
      }

      /* 상태 표시 — 수색 중 / 이동 중 / 작업 중 / 도망 중 / 은신 중 / 사망 */
      if (a.state === 'moving') a.status = '이동 중';
      else if (a.state === 'working') {
        if (task && task.kind === 'monitor') a.status = '감시 중';
        else if (task && (task.kind === 'gen' || task.kind === 'install' || task.kind === 'fetch')) a.status = '작업 중';
        else a.status = '수색 중';
      } else if (a.state === 'flee') a.status = '도망 중';
      else if (a.state === 'hiding') a.status = '은신 중';
      else a.status = '수색 중';
    }
    // 생존자 수·상태가 바뀌면 태블릿 동료 목록 갱신
    const sig = G.allies.map(x => (x.alive ? 1 : 0) + (x.status || '')).join('|');
    if (UI_ALLY_SIG !== sig) { UI_ALLY_SIG = sig; if (NX.UI && NX.UI.refreshTablet) NX.UI.refreshTablet(); }
  }

  function allyTask(a, dt) {
    /* 역할별 기본 임무 — 없으면 복도·방을 돌아다니며 수색한다 */
    if (a.unstick > 0) { a.unstick -= dt; return patrolTask(a, dt); }
    if (a.role === 'monitor') {
      // 관제 콘솔을 지키다가, 가끔 관제실 안을 돌며 주변을 살핀다
      a.roamT = (a.roamT || 0) + dt;
      if (!a.roam) {
        if (a.roamT > 5) { a.roam = true; a.roamT = 0; a.roamPt = Wd.randomFloorIn(Wd.controlZone.rect); }
        return { kind: 'monitor', x: 23.2, z: 20.2 };
      }
      if (!a.roamPt) a.roamPt = Wd.randomFloorIn(Wd.controlZone.rect);
      const rp = a.roamPt;
      const rd = U.dist2(a.x, a.z, rp.x, rp.z);
      if (rd < 1.0 && a.roamT > 1.6) { a.roam = false; a.roamT = 0; a.roamPt = null; return { kind: 'monitor', x: 23.2, z: 20.2 }; }
      return { kind: 'roam', x: rp.x, z: rp.z, pt: rp };
    }
    if (a.role === 'scout') {
      const c = G.clues.find((x) => !x.found);
      if (c) return { kind: 'clue', x: c.x, z: c.z, clue: c };
      return patrolTask(a, dt);
    }
    if (a.role === 'runner') {
      // 퓨즈 없는 발전기 → 선반에서 퓨즈 → 장착
      const need = G.gens.find((g) => !g.done && !g.fuse);
      if (need) {
        if (G.fuses > 0 && !a.carry) {
          return { kind: 'fetch', x: Wd.fuseShelf.x, z: Wd.fuseShelf.z, gen: need };
        }
        if (a.carry) return { kind: 'install', x: need.x, z: need.z, gen: need };
      }
      return patrolTask(a, dt);
    }
    // mechanic
    const g = G.gens.find((x) => !x.done && x.fuse);
    if (g) return { kind: 'gen', x: g.x + 0.9, z: g.z + 0.6, gen: g };
    return patrolTask(a, dt);
  }

  /* 할 일이 없을 때: 복도·방을 돌며 수색 (가만히 서 있지 않는다) */
  function patrolTask(a, dt) {
    a.patrolT = (a.patrolT || 0) - dt;
    if (!a.patrol || a.patrolT <= 0 || U.dist2(a.x, a.z, a.patrol.x, a.patrol.z) < 1.0) {
      const zs = Wd.zones.filter((z) => z.id !== 'lobby');
      const z = U.choice(zs);
      const pt = Wd.randomFloorIn(z.rect);
      a.patrol = { x: pt.x, z: pt.z };
      a.patrolT = U.rand(10, 18);
    }
    return { kind: 'patrol', x: a.patrol.x, z: a.patrol.z, pt: a.patrol };
  }

  function allyChat(a) {
    const lines = {
      monitor: ['CCTV 6구역 정상.', '이상현상 보이면 바로 신고할게.', '전력 소모가 심해. 문 좀 아껴.', '복도에서 뭔가 움직였어…'],
      scout: ['단서 신호 쪽으로 가는 중.', '여기 공기가 너무 차가워.', 'UV 켜 봤는데 발자국이 있어.', '무전기에서 속삭임이 들려…'],
      mechanic: ['발전기 수리 중이야. 엄호해 줘.', '퓨즈만 있으면 바로 돌릴 수 있어.', '이 소리… 놈들이 들었어!'],
      runner: ['퓨즈 들고 가는 중. 무거워.', '발전기 앞이야. 퓨즈 넣어.', '조심해, 복도에 뭐가 있어.'],
    };
    const arr = lines[a.role] || lines.monitor;
    const line = U.choice(arr);
    allySay(a, line, 2.4);
    radio(a.name, line, 'normal');
  }

  function updateDanger(dt) {
    let nearest = 99, hunting = false;
    for (const m of G.monsters) {
      const d = U.dist2(m.x, m.z, G.player.x, G.player.z);
      if (m.state === 'hunt') { nearest = Math.min(nearest, d); hunting = true; }
      else nearest = Math.min(nearest, d + 3);
    }
    const targetDanger = U.clamp(1 - nearest / 14, 0, 1) * (hunting ? 1 : 0.55);
    G.danger = U.lerp(G.danger, targetDanger, Math.min(1, dt * 3));
    G.heart += dt * (0.6 + G.danger * 2.2);
    if (G.danger > 0.45 && G.heart > 1) {
      G.heart = 0;
      A.play('heartbeat', 0.4 + G.danger * 0.5, 0.85 + G.danger * 0.4);
    }
    if (G.danger > 0.5) A.loop('siren', 0.06 + G.danger * 0.12, true);
    else A.loop('siren', 0.0, false);
    if (G.danger > 0.25) A.loop('whisper', 0.05 + G.danger * 0.1, true);
    else A.loop('whisper', 0, false);
  }

  /* ---------------- 장면 구성 ---------------- */
  Game.buildScene = function () {
    const p = G.player;
    const zone = Wd.zoneAt(p.x, p.z) || Wd.zones[1];
    let tint = [0.58, 0.79, 0.82];
    let ambient = 0.34;
    if (zone.id === 'morgue') { tint = [0.55, 0.76, 0.86]; ambient = 0.3; }
    else if (zone.id === 'power') { tint = [0.9, 0.78, 0.55]; ambient = 0.33; }
    else if (zone.id === 'stairs') { tint = [0.66, 0.7, 0.86]; ambient = 0.31; }
    else if (zone.id === 'control') { tint = [0.68, 0.9, 0.84]; ambient = 0.58; }
    else if (zone.id === 'lobby') { tint = [0.62, 0.8, 0.8]; ambient = 0.35; }
    if (G.blackout) { tint = [0.95, 0.46, 0.4]; ambient = 0.28; }
    if (G.debugBright) { tint = [1, 1, 1]; ambient = 2.2; }
    if (G.sealed) tint = [tint[0] * 0.9, tint[1] * 1.02, tint[2] * 1.05];

    const flicker = 0.92 + Math.sin(G.t * 23) * 0.03 + (Math.random() < 0.02 ? -0.25 : 0);
    const bob = Math.sin(p.bob) * 0.028 * p.moving;
    const shakeX = (Math.random() - 0.5) * G.shake * 0.06;
    const shakeY = (Math.random() - 0.5) * G.shake * 0.05;
    const cam = {
      x: p.x + shakeX, y: 1.62 + bob + shakeY, z: p.z,
      a: p.a + (Math.random() - 0.5) * G.shake * 0.01,
      pitch: p.pitch + Math.sin(p.bob * 0.5) * 0.004 * p.moving,
    };
    const scene = {
      cam, fov: 77,
      fog: G.blackout ? [0.05, 0.012, 0.01] : [0.008, 0.016, 0.015],
      tint, ambient, flicker,
      flash: p.light && G.battery > 0 ? U.clamp(G.battery / 55, 0.25, 1.25) : 0,
      lights: [],
      sprites: [],
    };
    // 광원
    for (const g of G.gens) {
      if (g.done) scene.lights.push({ x: g.x, y: 1.4, z: g.z, r: 0.5, g: 0.95, b: 0.6, rad: 7, i: 0.55 });
      else if (g.fuse) scene.lights.push({ x: g.x, y: 1.2, z: g.z, r: 0.9, g: 0.7, b: 0.2, rad: 5, i: 0.35 });
    }
    // 관제 콘솔 불빛
    scene.lights.push({ x: 22, y: 1.2, z: 18.6, r: 0.4, g: 0.95, b: 0.7, rad: 5, i: 0.55 });
    // 제단 촛불
    scene.lights.push({ x: Wd.altar.x, y: 1.3, z: Wd.altar.z, r: 1.0, g: 0.55, b: 0.2, rad: 6, i: G.sealed ? 0.9 : 0.5 });
    if (G.blackout) scene.lights.push({ x: p.x, y: 2.6, z: p.z, r: 0.9, g: 0.15, b: 0.1, rad: 8, i: 0.7 });

    const addSprite = (img, x, z, w, h, y0, opts) => {
      const d = U.dist2(cam.x, cam.z, x, z);
      if (d > 26) return;
      const s = Object.assign({ img, x, z, w, h, y0: y0 || 0, dist: d, alpha: 1, bright: 0.8 }, opts || {});
      if (d < 0.62) return null;
      if (d < 1.5) s.alpha *= U.clamp((d - 0.62) / 0.88, 0, 1);
      // 조명 근사
      let bright = 0.16 + (scene.flash * U.clamp(1 - d / 12, 0, 1) * 0.8);
      const ang = U.angTo(cam.x, cam.z, x, z);
      const inCone = Math.cos(U.angDiff(ang, cam.a));
      bright *= 1;
      if (inCone < 0.25) bright *= 0.35;
      for (const L of scene.lights) {
        const dl = U.dist2(x, z, L.x, L.z);
        if (dl < L.rad) bright += (1 - dl / L.rad) * (L.i || 0.5) * 0.7;
      }
      s.bright = U.clamp(bright, 0.06, 1.2);
      scene.sprites.push(s);
      return s;
    };

    // 천장 형광등 (가까운 3개만 실제 광원)
    const lamps = (Wd.lamps || []).map((l) => ({ l, d: U.dist2(cam.x, cam.z, l.x, l.z) })).filter((o) => o.d < 18).sort((a, b) => a.d - b.d).slice(0, 3);
    for (const o of lamps) {
      const l = o.l;
      let inten = l.i;
      if (l.flick) {
        const ph = l.x * 3.1 + l.z * 1.7;
        inten *= 0.55 + 0.45 * Math.abs(Math.sin(G.t * 11 + ph)) * (Math.sin(G.t * 2.3 + ph) > -0.85 ? 1 : 0.15);
      }
      scene.lights.push({ x: l.x, y: 2.7, z: l.z, r: l.c[0], g: l.c[1], b: l.c[2], rad: l.r, i: inten * (G.blackout ? 0.05 : 1.7) });
      if (!G.blackout) {
        addSprite(NX.Art.prop('lamp'), l.x, l.z, 1.6, 1.0, 2.4, { bright: 1.5, alpha: inten > 0.15 ? 0.95 : 0.25 });
      }
    }

    // 프롭
    for (const pr of Wd.props) {
      if (pr.used && pr.type === 'barricade') continue;
      const d = U.dist2(cam.x, cam.z, pr.x, pr.z);
      if (d > 22) continue;
      const img = NX.Art.prop(pr.type);
      if (!img) continue;
      const size = PROP_SIZE[pr.type] || [1, 1];
      const scale = pr.s || 1;
      const s = addSprite(img, pr.x, pr.z, size[0] * scale, size[1] * scale, 0, { prop: pr });
      if (s && pr.type === 'barricade' && pr.down) { s.y0 = 0; s.h = 0.4; }
    }
    // 발전기
    for (const g of G.gens) {
      const img = NX.Art.prop('generator');
      addSprite(img, g.x, g.z, 1.7, 1.3, 0, { gen: g, glow: g.done ? 1 : 0 });
      if (g.done) addSprite(NX.Art.prop('barrel'), g.x + 0.7, g.z + 0.3, 0.7, 0.9, 0);
    }
    // 제단
    addSprite(NX.Art.prop('altar'), Wd.altar.x, Wd.altar.z, 1.7, 1.3, 0, { glow: G.sealed ? 1 : 0 });
    // 아이템 (퓨즈)
    if (G.fuses > 0) addSprite(NX.Art.prop('fuse'), Wd.fuseShelf.x, Wd.fuseShelf.z - 0.2, 0.36, 0.5, 0.95, { glow: 1 });
    // 단서 표식
    for (const c of G.clues) {
      if (c.found) continue;
      const d = U.dist2(cam.x, cam.z, c.x, c.z);
      if (d < 16) {
        const img = markerCanvas(c.kind);
        addSprite(img, c.x, c.z, 0.5, 0.5, 0.9, { marker: true, alpha: 0.5 + Math.sin(G.t * 2) * 0.2 });
      }
    }
    // 동료
    for (const a of G.allies) {
      if (!a.alive) continue;
      const img = allyCanvas(a);
      addSprite(img, a.x, a.z, 0.62, 1.5, 0, { ally: a });
    }
    // 몬스터
    for (const m of G.monsters) {
      const d = U.dist2(cam.x, cam.z, m.x, m.z);
      const img = m.img || (m.img = monsterImage(m.type));
      if (!img || !img.complete) continue;
      let h = 2.55, w = 0.62;
      if (m.type === 'stalker') { h = 1.25; w = 1.7; }
      if (m.type === 'mimic') { h = 2.2; w = 0.7; }
      const visible = Wd.los(cam.x, cam.z, m.x, m.z);
      const s = addSprite(img, m.x, m.z, w, h, 0, {
        monster: m,
        alpha: visible ? 1 : 0.0,
        bright: (m.state === 'hunt' ? 0.95 : 0.7) + (m.revealed > 0 ? 0.2 : 0),
      });
      if (s && m.revealed > 0) s.alpha = 1;
      if (s && G.equip === 1 && m.type === 'mimic' && d < 8) s.alpha = 1;
    }
    // 숨은 상태면 슬릿 뷰
    return scene;
  };

  function monsterImage(type) {
    const img = new Image();
    img.src = 'assets/monsters/' + type + '.webp';
    return img;
  }

  const allyCache = {};
  function allyCanvas(a) {
    const key = 'ally';
    if (allyCache[key]) return allyCache[key];
    const c = NX.Art.cv(96, 200), x = c.getContext('2d');
    const g = x.createLinearGradient(0, 0, 0, 200);
    g.addColorStop(0, 'rgba(150,190,180,0.95)'); g.addColorStop(1, 'rgba(70,110,100,0.85)');
    x.fillStyle = g;
    x.beginPath(); x.ellipse(48, 26, 13, 15, 0, 0, 7); x.fill();
    x.fillRect(38, 40, 20, 8);
    x.beginPath(); x.moveTo(30, 48); x.lineTo(66, 48); x.lineTo(62, 116); x.lineTo(34, 116); x.fill();
    x.fillRect(26, 52, 7, 50); x.fillRect(63, 52, 7, 50);
    x.fillRect(36, 116, 11, 80); x.fillRect(50, 116, 11, 80);
    // 무전기 불빛
    x.fillStyle = '#7fffe0'; x.fillRect(62, 62, 4, 4);
    allyCache[key] = c;
    return c;
  }

  const markerCache = {};
  function markerCanvas(kind) {
    if (markerCache[kind]) return markerCache[kind];
    const c = NX.Art.cv(64, 64), x = c.getContext('2d');
    const g = x.createRadialGradient(32, 32, 2, 32, 32, 30);
    g.addColorStop(0, 'rgba(220,255,240,0.95)'); g.addColorStop(0.4, 'rgba(120,220,190,0.35)'); g.addColorStop(1, 'rgba(0,0,0,0)');
    x.fillStyle = g; x.beginPath(); x.arc(32, 32, 30, 0, 7); x.fill();
    x.strokeStyle = 'rgba(220,255,240,0.9)'; x.lineWidth = 2;
    x.beginPath(); x.arc(32, 32, 9, 0, 7); x.stroke();
    markerCache[kind] = c;
    return c;
  }

  /* 카메라 피드용 상태 */
  Game.camState = function (zoneId, W, H) {
    const z = Wd.zoneById(zoneId);
    const ents = [];
    for (const m of G.monsters || []) {
      if (m.zone && m.zone.id === zoneId) {
        const r = z.rect;
        const s = U.clamp((m.x - r[0]) / (r[2] - r[0] + 1), 0.06, 0.94);
        ents.push({ type: m.type, s, scale: 0.05, alpha: m.state === 'hunt' ? 1 : 0.82 });
      }
    }
    for (const a of G.allies || []) {
      if (a.alive && Wd.zoneAt(a.x, a.z) && Wd.zoneAt(a.x, a.z).id === zoneId) {
        const r = z.rect;
        ents.push({ type: 'ally', s: U.clamp((a.x - r[0]) / (r[2] - r[0] + 1), 0.06, 0.94), scale: 0.03, alpha: 0.5 });
      }
    }
    const anomaly = (G.anomalies || []).find((a) => !a.done && a.zone === zoneId);
    return { zone: z, time: G.t || 0, rec: true, entities: ents, anomaly, glitch: (NX.UI && NX.UI.camGlitch[zoneId]) || 0 };
  };

  /* ---------------- 멀티: 게스트 요청 처리 ---------------- */
  Game.guestAction = function (id, msg) {
    const pl = (G.players || []).find((p) => p.id === id);
    if (!pl || !msg) return;
    if (msg.kind === 'died') { radio('관제', (pl.name || '요원') + ' 통신 두절.', 'warn'); return; }
    const saved = G.player;
    G.player = { x: msg.x != null ? msg.x : pl.x, z: msg.z != null ? msg.z : pl.z, a: 0, pitch: 0, radius: 0.26, light: true, battery: 100, stamina: 100 };
    try {
      const near = (x, z, r) => U.dist2(G.player.x, G.player.z, x, z) < (r || 2.2);
      if (msg.kind === 'report') Game.reportAnomaly(msg.zone);
      else if (msg.kind === 'identify') Game.identify(msg.type);
      else if (msg.kind === 'fuse') {
        if (near(Wd.fuseShelf.x, Wd.fuseShelf.z) && G.fuses > 0 && !G.carrying) {
          G.fuses--; G.carrying = true; radio(pl.name, '코어 퓨즈 확보.', 'normal');
        }
      } else if (msg.kind === 'gen') {
        const g = G.gens.find((x) => x.id === msg.id);
        if (g && !g.done && near(g.x, g.z, 2.4)) {
          if (!g.fuse && G.carrying) { g.fuse = true; G.carrying = false; radio(pl.name, g.name + ' 퓨즈 장착.', 'normal'); }
        }
      } else if (msg.kind === 'clue') {
        const c = G.clues.find((x) => !x.found && near(x.x, x.z, 2.2));
        if (c) {
          c.found = true;
          const tok = GHOSTS[G.ghostType].tokens[c.kind];
          G.tokens.push({ kind: c.kind, text: tok });
          G.cluesFound++;
          radio(pl.name, '단서 확보 — ' + tok, 'good');
        }
      } else if (msg.kind === 'altar') { if (near(Wd.altar.x, Wd.altar.z + 0.4, 2.2)) interactAltar(); }
      else if (msg.kind === 'door') toggleDoor(msg.side);
      else if (msg.kind === 'exit') { if (G.shutterOpen) win(); }
      else if (msg.kind === 'chat') radio(pl.name, String(msg.text || '').slice(0, 80), 'normal');
      else if (msg.kind === 'breaker') {
        if (near(32.9, 5.0, 2.0) && G.blackout) { G.blackout = false; G.power = 55; A.loop('klaxon', 0, false); radio('관제', '비상 전력 복구.', 'good'); }
      }
    } finally {
      G.player = saved;
    }
  };

  Game.guestGenHit = function (id, ok) {
    const g = G.gens.find((x) => x.id === id);
    if (!g || g.done || !g.fuse) return;
    g.hits = (g.hits || 0) + (ok ? 1 : -1);
    if (ok && g.hits >= 3) {
      g.done = true; g.prog = 1;
      const done = G.gens.filter((x) => x.done).length;
      radio('관제', `발전기 ${done}/3 복구.`, 'good');
      G.phase = 1 + Math.min(2, Math.floor(done));
      G.power = Math.min(100, G.power + 8);
      if (done >= 3 && !G.shutterOpen) {
        G.shutterOpen = true; Wd.setShutter(true); Wd.clearFields();
        radio('관제', '전 발전기 복구 — 정문 셔터 개방!', 'good');
      } else if (done < 3) spawnPhaseMonster();
    } else if (!ok) {
      g.hits = Math.max(0, g.hits);
      A.play('explosion', 0.8);
      alertMonsters(g.x, g.z, 16);
    }
  };

  Game.tick = function (now) {
    const dt = Math.min(0.05, (now - (G.lastT || now)) / 1000);
    G.lastT = now;
    Game.update(dt);
  };
})();
