/* 플레이타임 : 블루 핸드 — 챕터 1 진행 · 그랩팩 · 허기 추격 (v5) */
(function () {
  const PT = (window.PT = window.PT || {});
  const U = PT.U, Wd = PT.World, A = PT.Audio, Art = PT.Art;
  const Game = (PT.Game = {});
  const G = (PT.G = {});
  Game.G = G;

  const NAMES = ['김도윤', '이서아', '박준호', '최유나', '정하민', '강지우', '조은호', '윤서연', '임재현', '한수아',
    '오지후', '서다은', '신우진', '권하율', '황민서', '안태오', '송지안', '류현우', '전소율', '홍시온',
    '문준서', '양예린', '손재민', '배하은', '백도현', '허유진', '남기훈', '심채원', '노아름', '표세진'];
  const ALLY_COLORS = ['#8a3a3a', '#3a5a8a', '#3a7a5a', '#7a5a2a', '#5a3a7a', '#2a6a6a', '#8a6a3a', '#6a2a4a'];
  const TAPE_LINES = {
    green: [
      { t: '··· 1989년 8월 · 플레이타임 사옥 · 홍보용 테이프', d: 2.2 },
      { t: '모든 어린이에게 친구를! — PLAYTIME CO.', d: 2.0 },
      { t: '플레이타임은 60년 넘게 아이들의 가장 친한 친구를 만들어 왔습니다.', d: 2.6 },
      { t: '포피, 허기, 캣비… 우리의 친구들은 언제나 당신 곁에 있습니다.', d: 2.6 },
      { t: '직원 여러분, 폐쇄 이후에도 시설 점검을 부탁드립니다.', d: 2.4 },
      { t: '— 그리고, 꽃을 찾으세요. —', d: 2.6 },
    ],
    blue: [
      { t: '그랩팩 안전 교육 · 직원 전용', d: 2.0 },
      { t: '그랩팩은 두 개의 손으로 최대 12미터까지 늘어납니다.', d: 2.8 },
      { t: '파란 손은 왼손, 빨간 손은 오른손입니다. 각각 다른 센서에 반응합니다.', d: 2.8 },
      { t: '손을 쏘고, 버티고, 당기세요. 전선을 기둥에 감으면 전류가 흐릅니다.', d: 2.8 },
      { t: '주의: 팩을 착용하지 않은 맨손으로 발전기에 접근하지 마십시오.', d: 2.8 },
      { t: '교육 수료 후 실습 보관함에서 팩을 수령하세요.', d: 2.4 },
    ],
    yellow: [
      { t: '보관 창고 안전 지침', d: 2.0 },
      { t: '크레인은 퓨즈 4개를 모두 장전해야 작동합니다.', d: 2.6 },
      { t: '적재물 위에 올라가지 마십시오. 캣워크 난간을 넘지 마십시오.', d: 2.8 },
      { t: '— 작업 중 소음이 들리면 즉시 작업을 중단하십시오. —', d: 2.8 },
      { t: '··· (뒤편에 누군가의 필체로) 걔는 아직 여기 있어.', d: 2.8 },
    ],
    pink: [
      { t: 'Make-A-Friend · 제조 라인 교육', d: 2.0 },
      { t: '레버 3개를 순서대로 당기면 캣비가 조립됩니다.', d: 2.6 },
      { t: '완성된 장난감은 반드시 검수 스캐너를 통과해야 합니다.', d: 2.6 },
      { t: '규정: 장난감 없이는 아무도 나갈 수 없습니다.', d: 2.6 },
      { t: '··· 영상 속 누군가가 카메라를 향해 고개를 돌린다.', d: 2.8 },
    ],
    gray: [
      { t: '연구 기록 #1006 · 재생', d: 2.0 },
      { t: '실험체 1006은 우리가 만든 것 중 가장 완벽합니다.', d: 2.8 },
      { t: '문제는 그가 우리를 ' + "'친구'" + '로 생각한다는 것입니다.', d: 2.8 },
      { t: '그를 가두지 마십시오. 그는 벽을 통과합니다.', d: 2.8 },
      { t: '이 테이프를 발견한 사람이 있다면 — 도망치십시오.', d: 3.0 },
    ],
  };
  const TAPE_COLOR = { green: '#2fa85a', blue: '#2f74d8', yellow: '#e8c945', pink: '#e560a6', gray: '#8a8f96' };

  Game.DEFAULTS = { aiCount: 3, difficulty: 'normal', mode: 'solo', room: '', playerName: '나', quality: 'auto' };

  /* ================= 상태 초기화 ================= */
  Game.boot = function () {
    Wd.build();
    Object.assign(G, {
      running: false, paused: false, over: false, won: false, t: 0,
      cfg: Object.assign({}, Game.DEFAULTS),
      player: { x: Wd.spawn.x, z: Wd.spawn.z, yaw: Wd.spawn.yaw, pitch: 0, py: 0, bob: 0, speed: 0, roll: 0, shake: 0 },
      hasBlue: false, hasRed: false,
      flashlightOn: false, flash: 0, danger: 0, powerOut: false, powered: false,
      statueGone: false, blackoutT: 0,
      hands: {
        L: { state: 'idle', node: null, t: 0, wx: 0, wy: 0, wz: 0, animT: 0, progress: 0, holdT: 0, side: 'L' },
        R: { state: 'idle', node: null, t: 0, wx: 0, wy: 0, wz: 0, animT: 0, progress: 0, holdT: 0, side: 'R' },
      },
      tapes: {}, tapesWatched: {}, codeInput: [], codeSolved: false,
      keypadOpen: false, tapeOpen: false,
      yellowKey: false, fuses: {}, fusesCarried: 0, panelFill: 0,
      redHandReady: false, convCircuit: false, mafPower: false,
      levers: [false, false, false], toyMade: false, toyTaken: false, scannerUsed: false,
      crateState: 'idle', crateFallT: 0, bridgeDown: false,
      poppyAwake: false, poppyAwakeT: 0, caseOpen: false,
      huggy: { active: false, mode: 'off', x: 0, z: 0, yaw: 0, speed: 0, y: 0, trailLag: 0 },
      allies: [], trail: [],
      chase: { active: false, started: false, deaths: 0, phase: 0 },
      step: 0, objectiveText: '', promptNode: null, promptText: '',
      cut: null, stamina: 1, exhausted: false,
      msgText: '', msgT: 0, zone: null,
      notes: [], wires: { poleA: false, poleB: false, convPole: false, mafPoleA: false, mafPoleB: false },
      sockets: { L: null, R: null },
      tapeColor: null, peekDone: {}, lastFoot: 0, footPhase: 0,
      invuln: 0, deaths: 0, startTime: 0, lastDoorMsg: 0,
    });
    G.cfg.quality = G.cfg.quality || 'auto';
    return G;
  };

  Game.start = function (cfg) {
    Game.boot();
    G.cfg = Object.assign({}, Game.DEFAULTS, cfg || {});
    G.running = true;
    G.startTime = U.now();
    G.player.x = Wd.spawn.x; G.player.z = Wd.spawn.z; G.player.yaw = Wd.spawn.yaw; G.player.pitch = Wd.spawn.pitch || 0;
    spawnAllies(G.cfg.aiCount);
    applyDifficulty();
    setStep(1);
    A.init();
    A.resume();
    if (PT.UI) PT.UI.onStart();
    if (PT.Net) PT.Net.onStart();
  };

  function applyDifficulty() {
    const d = G.cfg.difficulty;
    G.diff = d === 'nightmare'
      ? { huggy: 5.1, stamina: 0.72, regen: 1.5 }
      : { huggy: 4.55, stamina: 1.0, regen: 2.1 };
  }

  function spawnAllies(n) {
    G.allies = [];
    n = U.clamp(n | 0, 0, 29);
    for (let i = 0; i < n; i++) {
      const sp = Wd.allySpawns[(i * 7 + 3) % Wd.allySpawns.length];
      G.allies.push({
        id: 'ai' + i, name: NAMES[i % NAMES.length], x: sp[0] + (Math.random() - 0.5) * 0.5, z: sp[1] + (Math.random() - 0.5) * 0.5,
        yaw: Math.random() * 6.28, state: 'follow', speed: 0, downT: 0,
        color: ALLY_COLORS[i % ALLY_COLORS.length], lag: 4 + i * 3, offset: (Math.random() - 0.5) * 1.6,
        think: Math.random() * 0.6, line: 0,
      });
    }
  }

  /* ================= 목표 · 단계 ================= */
  const STEPS = [
    { id: 0, text: '공장에 도착했다. 접수처를 살펴보자.' },
    { id: 1, text: '기프트 샵의 장난감 기차 색을 확인하고, 보안실 문 색상 키패드를 입력하자.', target: 'train' },
    { id: 2, text: '보안실 책상의 파란 VHS를 VCR에 넣고 그랩팩 사용법을 보자.', target: 'vcr_blue' },
    { id: 3, text: '열린 보관함에서 그랩팩(파란 왼손)을 획득하자.', target: 'grabpack_blue' },
    { id: 4, text: '개찰구를 넘어 로비 문 위 파란 손 센서를 그랩팩으로 잡아당겨 셔터를 열자.', target: 'lobbySensor' },
    { id: 5, text: '로비 동상 왼쪽의 손 센서를 작동시켜 전원을 끊고, 동상 손의 노란 열쇠를 낚아채자.', target: 'powerSensor' },
    { id: 6, text: '노란 열쇠로 전원실 문을 열고, 소켓 덮개를 열어 전선을 기둥에 감아 전원을 복구하자.', target: 'powerDoorLock' },
    { id: 7, text: '동상이 사라졌다. 로비의 전원 센서를 작동시켜 복도 문을 열자.', target: 'lobbyExitSensor' },
    { id: 8, text: '어두운 복도를 지나 보관 창고로 가자. 어딘가에서 무언가 지켜보고 있다.', target: 'fuse_0' },
    { id: 9, text: '제어반 퓨즈 4개를 모아 크레인을 움직이고, 컨베이어의 빨간 손을 획득하자.', target: 'fusePanel' },
    { id: 10, text: '컨베이어 끝의 파란·빨간 손 센서를 양손으로 동시에 잡아 셔터를 열자.', target: 'sensorBlue' },
    { id: 11, text: '벨트를 따라가며 소켓 2개와 기둥으로 회로를 완성해 벨트를 돌리자.', target: 'convSocketA' },
    { id: 12, text: 'Make-A-Friend 위층 캣워크 판을 당겨 전원 퍼즐을 풀자.', target: 'mafSocketA' },
    { id: 13, text: '콘솔을 누르고 레버 3개를 당겨 캣비를 만들자.', target: 'console' },
    { id: 14, text: '캣비를 검수 스캐너에 넣어 문을 열자. …문 뒤에 무언가 있다.', target: 'scanner' },
    { id: 15, text: '도망쳐! 벨트 끝의 환기구로 들어가!', target: 'ventEntry' },
    { id: 16, text: '환기구를 빠져나가! 뒤에서 허기가 쫓아온다!', target: 'ventEntry' },
    { id: 17, text: '캣워크 끝에서 뒤돌아 노란 상자를 양손으로 당겨 떨어뜨려라!', target: 'crate' },
    { id: 18, text: '양귀비 꽃 벽화의 문을 지나 포피의 방으로 가자.', target: 'flowerDoor' },
    { id: 19, text: '유리 진열장을 양손으로 열어라.', target: 'poppyCase' },
    { id: 20, text: '끝났다. — CHAPTER 1 END', target: null },
  ];
  function setStep(n) {
    if (n === G.step && G.objectiveText) return;
    G.step = n;
    const s = STEPS[Math.min(n, STEPS.length - 1)];
    G.objectiveText = s.text;
    G.objNodeId = s.target;
    if (PT.UI) PT.UI.onStep(n, s.text);
    A.objective();
    // 단계별 문/노드 상태
    if (n >= 2) Wd.setDoor('securityDoor', true);
    if (n >= 9) { /* 창고 퓨즈 */ }
  }
  Game.setStep = setStep;
  Game.STEPS = STEPS;

  Game.objectiveTarget = function () {
    const id = G.objNodeId;
    if (!id) return null;
    const n = Wd.node(id);
    if (!n) return null;
    return { x: n.x, z: n.z, y: n.y };
  };

  /* ================= 메시지 ================= */
  Game.msg = function (text, dur) {
    G.msgText = text;
    G.msgT = dur || 3.2;
    if (PT.UI) PT.UI.showMsg(text, G.msgT);
  };

  /* ================= 입력 ================= */
  const keys = {};
  Game.keys = keys;
  Game.onKey = function (e, down) {
    const k = e.key ? e.key.toLowerCase() : '';
    keys[k] = down;
    if (!G.running || G.paused || G.over) return;
    if (G.cut) { if (down && (k === 'f' || k === ' ' || k === 'enter')) Game.advanceCut(); return; }
    if (down) {
      if (k === 'f') Game.interact();
      if (k === 'e') Game.shoot('R');
      if (k === 'q') Game.shoot('L');
      if (k === 'r') Game.toggleFlashlight();
      if (k === 'escape' || k === 'p') Game.togglePause();
      if (k === 'tab') { e.preventDefault(); if (PT.UI) PT.UI.toggleMap(); }
    } else {
      if (k === 'e') Game.release('R');
      if (k === 'q') Game.release('L');
    }
  };

  let mouseDown = { 0: false, 2: false };
  Game.onMouse = function (button, down) {
    if (!G.running || G.paused || G.over) return;
    mouseDown[button] = down;
    if (button === 0) down ? Game.shoot('L') : Game.releaseSoft('L');
    if (button === 2) down ? Game.shoot('R') : Game.releaseSoft('R');
  };
  Game.onLook = function (dx, dy, sens) {
    if (!G.running || G.paused || G.over || G.cut) return;
    const s = (sens || 1) * 0.0022;
    G.player.yaw -= dx * s;
    G.player.pitch = U.clamp(G.player.pitch - dy * s, -1.35, 1.35);
  };

  const move = { x: 0, y: 0, run: false };
  Game.setMove = function (x, y) { move.x = U.clamp(x, -1, 1); move.y = U.clamp(y, -1, 1); };
  Game.setRun = function (on) { move.run = !!on; };

  /* ================= 손 ================= */
  function handCapable(node) {
    return node && (node.kind === 'sensor' || node.kind === 'socket' || node.kind === 'key' || node.kind === 'cover' ||
      node.kind === 'lever' || node.kind === 'plank' || node.kind === 'crate' || node.kind === 'case');
  }
  function nodeAllowsHand(node, side) {
    if (!handCapable(node)) return false;
    if (node.hand === 'both') return true;
    if (node.hand === 'any') return true;
    if (node.hand === 'L') return side === 'L';
    if (node.hand === 'R') return side === 'R';
    return false;
  }
  function handOwned(side) { return side === 'L' ? G.hasBlue : G.hasRed; }

  Game.shoot = function (side) {
    if (!G.running || G.paused || G.over || G.cut) return;
    const h = G.hands[side];
    if (!handOwned(side)) {
      Game.msg(side === 'L' ? '파란 손(그랩팩)이 없다. 먼저 보안실에서 그랩팩을 획득하자.' : '빨간 손이 아직 없다. 창고에서 획득해야 한다.');
      return;
    }
    if (h.state !== 'idle') {
      // 붙은 손은 버튼을 한 번 더 누르면 해제 (고정식)
      Game.release(side);
      return;
    }
    const node = findHandTarget(side);
    A.cableOut();
    h.animT = 1;
    if (!node) {
      // 허공에 쏘기
      h.state = 'fly';
      const p = G.player;
      const dir = aimDir();
      h.t = 0; h.dur = 0.16;
      h.wx = p.x + dir.x * 6; h.wy = (p.py || 0) + 1.5 + dir.y * 6; h.wz = p.z + dir.z * 6;
      h.node = null;
      return;
    }
    const p = G.player;
    h.state = 'fly';
    h.node = node;
    h.t = 0; h.dur = 0.16;
    h.wx = node.x; h.wy = node.y; h.wz = node.z;
    h.progress = 0;
    h.holdT = 0;
  };

  Game.release = function (side) {
    const h = G.hands[side];
    if (!h || h.state === 'idle') return;
    if (h.state === 'attached' && h.node && h.node.kind === 'socket') {
      if (G.sockets[side] === h.node.id) G.sockets[side] = null;
    }
    if (h.node && h.node.kind === 'sensor' && h.holdT < (h.node.hold || 1)) {
      if (PT.UI) PT.UI.showProgress(0);
    }
    A.cableRetract();
    h.state = 'idle'; h.node = null; h.progress = 0; h.holdT = 0;
  };

  // 버튼을 떼도 유지되는 손 (소켓 · 양손 센서)
  Game.releaseSoft = function (side) {
    const h = G.hands[side];
    if (h && h.state === 'attached' && h.node &&
      (h.node.kind === 'socket' || (h.node.kind === 'sensor' && h.node.pair))) return;
    Game.release(side);
  };

  function aimDir() {
    const p = G.player;
    const cp = Math.cos(p.pitch), sp = Math.sin(p.pitch);
    return { x: -Math.sin(p.yaw) * cp, y: sp, z: -Math.cos(p.yaw) * cp };
  }

  function findHandTarget(side) {
    const p = G.player;
    const dir = aimDir();
    let best = null, bestScore = -1;
    Wd.nodes.forEach((n) => {
      if (!n.visible && n.state === 'used') return;
      if (n.taken) return;
      if (!nodeAllowsHand(n, side)) return;
      if (n.kind === 'socket' && n.hidden) return;
      if (n.kind === 'crate' && !G.chase.active) return;
      const hx = n.x - p.x, hz = n.z - p.z;
      const hy = (n.y || 1) - (1.55 + (p.py || 0));
      const dist = Math.hypot(hx, hy, hz);
      if (dist > (n.range || 9)) return;
      const len = Math.hypot(hx, hy, hz) || 1;
      const dot = (hx / len) * dir.x + (hy / len) * dir.y + (hz / len) * dir.z;
      const minDot = (n.kind === 'crate' || n.kind === 'case') ? 0.60 : (n.kind === 'key') ? 0.80 : 0.86;
      if (dot < minDot) return;
      if (!Wd.los(p.x, p.z, n.x, n.z, 1.4)) return;
      const score = dot - dist * 0.035;
      if (score > bestScore) { bestScore = score; best = n; }
    });
    return best;
  }

  function updateHands(dt) {
    ['L', 'R'].forEach((side) => {
      const h = G.hands[side];
      h.animT = Math.max(0, h.animT - dt * 3.2);
      if (h.state === 'fly') {
        h.t += dt;
        if (h.t >= h.dur) {
          if (!h.node) { h.state = 'retract'; h.t = 0; h.dur = 0.18; }
          else {
            h.state = 'attached';
            onAttach(h.node, side);
          }
        }
      } else if (h.state === 'retract') {
        h.t += dt;
        if (h.t >= h.dur) { h.state = 'idle'; h.node = null; }
      } else if (h.state === 'attached' && h.node) {
        const n = h.node;
        // 케이블 길이 제한
        const d = U.dist3(G.player.x, 1.55 + (G.player.py || 0), G.player.z, n.x, n.y, n.z);
        if (d > 14.5) { Game.release(side); Game.msg('케이블이 한계까지 늘어나 손이 풀렸다!'); A.cableRetract(); }
        // 센서 유지
        if (n.kind === 'sensor') {
          if (n.needPower && !G.powered) {
            if (G.msgT <= 0) Game.msg('센서가 반응하지 않는다. 전원이 꺼져 있다.');
            h.holdT = 0;
          } else if (n.used) {
            h.holdT = 0;
          } else {
          h.holdT += dt;
          if (PT.UI) PT.UI.showProgress(U.clamp(h.holdT / (n.hold || 1), 0, 1));
          if (h.holdT >= (n.hold || 1)) {
            if (n.pair) {
              // 양손 센서: 붙인 상태 유지
              if (!G.pairNoted) { G.pairNoted = true; A.keypadOk(); }
            } else {
              n.used = true;
              onSensorDone(n, side);
              h.state = 'retract'; h.t = 0; h.dur = 0.18;
              if (PT.UI) PT.UI.showProgress(0);
            }
          }
          }
        }
        // 당기기
        if (n.kind === 'key' || n.kind === 'lever' || n.kind === 'plank' || n.kind === 'crate' || n.kind === 'case' || n.kind === 'cover') {
          const need = n.pull || 1;
          const both = n.kind === 'crate' || n.kind === 'case';
          const canPull = both ? (G.hands.L.state === 'attached' && G.hands.R.state === 'attached' && G.hands.L.node === n && G.hands.R.node === n) : true;
          if (canPull) {
            h.progress += dt;
            if (PT.UI) PT.UI.showProgress(U.clamp(h.progress / need, 0, 1));
            if (h.progress >= need) {
              onPullDone(n, side);
              h.state = 'retract'; h.t = 0; h.dur = 0.2;
              const other = side === 'L' ? 'R' : 'L';
              if (G.hands[other].node === n) { G.hands[other].state = 'retract'; G.hands[other].t = 0; G.hands[other].dur = 0.2; }
              if (PT.UI) PT.UI.showProgress(0);
            }
          } else if (both && PT.UI) {
            PT.UI.showProgress(U.clamp(h.progress / need, 0, 1), '양손 필요');
          }
        }
      }
    });
    // 기둥 감기
    if (G.hands.L.state === 'attached' && G.hands.L.node && G.hands.L.node.kind === 'socket' ||
      G.hands.R.state === 'attached' && G.hands.R.node && G.hands.R.node.kind === 'socket') {
      const p = G.player;
      Wd.nodes.forEach((n) => {
        if (n.kind !== 'pole') return;
        if (G.wires[wireKeyFor(n.id)]) return;
        if (U.dist2(p.x, p.z, n.x, n.z) < 2.4) {
          G.wires[wireKeyFor(n.id)] = true;
          A.zap();
          Game.msg('전선을 ' + n.label + '에 감았다!');
          if (PT.UI) PT.UI.flashWire(n.id);
          checkCircuits();
        }
      });
    }
    // 전원실 소켓 표시 갱신
    const ps = Wd.node('powerSocket');
    if (ps) ps.hidden = !G.socketOpen;
  }

  function wireKeyFor(id) {
    return { poleA: 'poleA', poleB: 'poleB', convPole: 'convPole', mafPoleA: 'mafPoleA', mafPoleB: 'mafPoleB' }[id] || id;
  }

  function onAttach(n, side) {
    A.cableHit();
    if (n.kind === 'socket') {
      G.sockets[side] = n.id;
      Game.msg('소켓에 연결됐다. 소켓은 고정식 — 다시 누르면 해제. 기둥에 전선을 감으세요.', 3.2);
      checkCircuits();
    } else if (n.kind === 'sensor') {
      if (n.needPower && !G.powered) {
        Game.msg('센서가 반응하지 않는다. 전원이 꺼져 있다.');
        // 전원이 없을 때도 잡고 있으면 안내
      }
    } else if (n.kind === 'key') {
      Game.msg('열쇠에 손이 닿았다. 계속 당겨라!');
    } else if (n.kind === 'cover') {
      Game.msg('덮개를 잡았다. 당겨라!');
    } else if (n.kind === 'lever') {
      Game.msg('레버를 잡았다. 당겨라!');
    } else if (n.kind === 'plank') {
      Game.msg('캣워크 판을 잡았다. 당겨라!');
    } else if (n.kind === 'crate') {
      Game.msg('상자를 잡았다. 양손으로 계속 당겨라!');
    } else if (n.kind === 'case') {
      Game.msg('진열장을 잡았다. 양손으로 당겨라!');
    }
  }

  function onSensorDone(n, side) {
    A.keypadOk();
    if (n.id === 'lobbySensor') {
      Wd.setDoor('lobbyDoor', true);
      A.shutter();
      Game.msg('로비 셔터가 열렸다.');
      setStep(5);
      if (PT.Net) PT.Net.pushState();
    } else if (n.id === 'powerSensor') {
      cutPower();
    } else if (n.id === 'lobbyExitSensor') {
      Wd.setDoor('hallDoor', true);
      A.doorSlide();
      Game.msg('복도 문이 열렸다. 어두운 쪽으로 가자.');
      setStep(8);
      if (PT.Net) PT.Net.pushState();
    } else if (n.id === 'sensorBlue' || n.id === 'sensorRed') {
      G.sensorPair = G.sensorPair || {};
      G.sensorPair[n.id] = true;
      if (G.hands.L.node && G.hands.L.node.id === 'sensorBlue') G.sensorPair.blue = true;
      if (G.hands.R.node && G.hands.R.node.id === 'sensorRed') G.sensorPair.red = true;
      // 양손 동시 유지 판정은 매 프레임 확인
    } else if (n.id === 'convSocketA' || n.id === 'convSocketB') {
      checkCircuits();
    }
  }

  function onPullDone(n, side) {
    A.switchClick();
    if (n.id === 'huggyKey') {
      G.yellowKey = true; n.taken = true;
      A.key();
      Game.msg('노란 열쇠를 낚아챘다! 허기 동상의 손이 축 늘어졌다.');
      setStep(6);
      if (PT.Net) PT.Net.pushState();
    } else if (n.id === 'socketCover') {
      G.socketOpen = true;
      A.doorSlide();
      Game.msg('소켓 덮개가 열렸다. 파란 손을 소켓에 연결하고 기둥에 전선을 감자.');
    } else if (n.id === 'lever_1' || n.id === 'lever_2' || n.id === 'lever_3') {
      const i = n.id === 'lever_1' ? 0 : n.id === 'lever_2' ? 1 : 2;
      if (!G.consoleOn) { Game.msg('먼저 콘솔 버튼을 눌러 기계를 켜야 한다.'); return; }
      G.levers[i] = true;
      A.lever();
      if (PT.UI) PT.UI.leverPulled(i);
      checkToy();
    } else if (n.id === 'plankA' || n.id === 'plankB') {
      const hole = Wd.holes.filter((h) => h.id === n.gap)[0];
      if (hole) hole.filled = true;
      A.crateFall();
      Game.msg('캣워크 판을 당겨 구멍을 덮었다.');
    } else if (n.id === 'crate') {
      startCrateFall();
    } else if (n.id === 'poppyCase') {
      openCase();
    }
  }

  function onInteractSensorPair(dt) {
    // 양손 센서: 둘 다 붙어 있으면 열린다
    const ok = G.hands.L.state === 'attached' && G.hands.L.node && G.hands.L.node.id === 'sensorBlue' &&
      G.hands.R.state === 'attached' && G.hands.R.node && G.hands.R.node.id === 'sensorRed';
    if (!ok) { G.sensorHold = 0; return; }
    G.sensorHold = (G.sensorHold || 0) + (dt || 0.016);
    if (G.sensorHold > 0.7 && !G.storageGateOpen) {
      G.storageGateOpen = true;
      Wd.setDoor('storageGate', true);
      A.doorSlide();
      Game.msg('셔터가 열렸다. 벨트 위로 올라가자.');
      setStep(11);
      if (PT.Net) PT.Net.pushState();
    }
  }

  function checkCircuits() {
    // 전원실
    if (G.hands.L.node && G.hands.L.node.id === 'powerSocket' && G.wires.poleA && G.wires.poleB && !G.powered) {
      restorePower();
    }
    // 컨베이어
    if (!G.convCircuit) {
      const a = G.hands.L.state === 'attached' && G.hands.L.node && G.hands.L.node.id === 'convSocketA';
      const b = G.hands.R.state === 'attached' && G.hands.R.node && G.hands.R.node.id === 'convSocketB';
      if (a && b && G.wires.convPole) {
        G.convCircuit = true;
        A.powerOn();
        Wd.setDoor('conveyDoor', true);
        Game.msg('회로가 완성됐다! 벨트가 움직인다.');
        setStep(12);
        if (PT.Net) PT.Net.pushState();
      }
    }
    // Make-A-Friend
    if (!G.mafPower) {
      const a = G.hands.L.state === 'attached' && G.hands.L.node && G.hands.L.node.id === 'mafSocketA';
      const b = G.hands.R.state === 'attached' && G.hands.R.node && G.hands.R.node.id === 'mafSocketB';
      if (a && b && G.wires.mafPoleA && G.wires.mafPoleB) {
        G.mafPower = true;
        A.powerOn();
        Game.msg('Make-A-Friend 라인에 전원이 들어왔다! 아래층 콘솔로 가자.');
        setStep(13);
        if (PT.Net) PT.Net.pushState();
      }
    }
  }

  function cutPower() {
    G.powerOut = true;
    A.powerDown();
    A.key();
    G.flash = 0.25;
    if (PT.UI) PT.UI.blackout();
    G.blackoutT = 2.6;
    Game.msg('전원이 나갔다! 어둠 속에서 열쇠가 짤랑거린다.', 4);
    G.flashlightOn = true;
    setStep(6);
    if (PT.Net) PT.Net.pushState();
  }

  function restorePower() {
    G.powered = true;
    G.powerOut = false;
    A.powerOn();
    Game.msg('전원이 복구됐다. 로비로 돌아가자.');
    G.statueGone = true;
    G.flashlightOn = true;
    if (PT.UI) PT.UI.powerRestored();
    setStep(7);
    if (PT.Net) PT.Net.pushState();
  }

  function checkToy() {
    if (G.levers[0] && G.levers[1] && G.levers[2] && !G.toyMade) {
      G.toyMade = true;
      A.machine(2.4);
      setTimeout(() => { A.toyBeep(); }, 1500);
      const toy = Wd.node('toy');
      if (toy) toy.hidden = false;
      Game.msg('캣비가 조립됐다! 벨트에서 꺼내 스캐너에 넣자.');
    }
  }

  function startCrateFall() {
    if (G.crateState !== 'idle') return;
    G.crateState = 'falling';
    G.crateFallT = G.t;
    A.crateFall();
    setTimeout(() => {
      A.crash();
      G.crateState = 'done';
      G.bridgeDown = true;
      Wd.setDoor('crateBridge', false);
      // 허기 추락
      const h = G.huggy;
      h.mode = 'fall';
      h.falling = true;
      h.fallT = 0;
      if (PT.UI) PT.UI.shake(1.2);
      setTimeout(() => {
        h.active = false;
        G.chase.active = false;
        A.endChase();
        if (PT.UI) PT.UI.showMsg('허기가 공장 아래로 추락했다.', 4);
        setStep(18);
        // 다리 복구(건널 수 있게)
        Wd.setDoor('crateBridge', true);
        if (PT.Net) PT.Net.pushState();
      }, 2600);
    }, 900);
  }

  function openCase() {
    G.caseOpen = true;
    if (PT.GL3D && PT.GL3D.applyCaseOpen) {
      let t = 0;
      const iv = setInterval(() => { t += 0.06; PT.GL3D.applyCaseOpen(Math.min(1, t)); if (t >= 1) clearInterval(iv); }, 30);
    }
    A.switchClick();
    A.tapeOn();
    setTimeout(() => {
      G.poppyAwake = true;
      G.poppyAwakeT = G.t;
      if (PT.UI) PT.UI.ending();
      Game.win();
    }, 1400);
  }

  Game.win = function () {
    if (G.won) return;
    G.won = true;
    G.over = true;
    A.stinger();
    if (PT.UI) PT.UI.showEnding();
    if (PT.Net) PT.Net.pushState();
  };

  /* ================= 상호작용 (F) ================= */
  Game.interact = function () {
    if (!G.running || G.paused || G.over || G.cut) return;
    if (G.keypadOpen) return;
    const p = G.player;
    const n = G.promptNode;
    if (!n) { Game.msg('사용할 것이 없다.'); return; }
    const d = U.dist2(p.x, p.z, n.x, n.z);
    if (d > (n.range || 3)) return;
    switch (n.kind) {
      case 'tape': pickupTape(n); break;
      case 'vcr': useVCR(n); break;
      case 'grabpack': pickupGrabpack(n); break;
      case 'keypad': openKeypad(); break;
      case 'keylock':
        if (G.yellowKey) {
          Wd.setDoor('powerDoor', true);
          A.doorSlide();
          Game.msg('전원실 문이 열렸다.');
          setStep(6);
        } else {
          Game.msg('잠겨 있다. 노란 열쇠가 필요하다.');
        }
        break;
      case 'fuse': pickupFuse(n); break;
      case 'panel': insertFuse(); break;
      case 'console':
        if (!G.mafPower) { Game.msg('전원이 없다. 위층 캣워크의 전원 퍼즐을 풀자.'); break; }
        G.consoleOn = true;
        A.machine(1.4);
        A.uiClick();
        Game.msg('기계가 돌아간다! 왼쪽 레버 3개를 당기자.');
        break;
      case 'toy':
        G.toyTaken = true; n.taken = true;
        A.pickup();
        Game.msg('캣비를 들었다. 검수 스캐너에 넣자.');
        setStep(14);
        break;
      case 'scanner':
        if (!G.toyTaken) { Game.msg('장난감이 없다. 먼저 캣비를 만들어야 한다.'); break; }
        G.scannerUsed = true;
        A.scanner();
        Wd.setDoor('mafDoor', true);
        A.doorSlide();
        Game.msg('스캔 통과. 문이 열린다… 저 안쪽에서 무언가 움직였다.', 3.4);
        setStep(15);
        break;
      case 'vent':
        break;
      case 'door':
        if (n.id === 'flowerDoor') {
          Wd.setDoor('flowerDoor', true);
          A.doorSlide();
          setStep(19);
          Game.msg('양귀비 문이 열렸다. 계단 아래로 내려가자.');
        }
        break;
      case 'clue':
        Game.msg('장난감 기차 칸 색: 초록 · 분홍 · 노랑 · 빨강', 5);
        if (!G.notes.train) { G.notes.train = true; A.pickup(); setStep(2); }
        break;
      case 'turnstile':
        Game.msg('개찰구를 넘어 로비 문 앞으로 갔다.');
        break;
      default: break;
    }
    if (PT.Net && PT.Net.isHost) PT.Net.pushState();
  };

  function pickupTape(n) {
    n.taken = true;
    G.tapes[n.color] = true;
    A.pickup();
    const names = { green: '초록', blue: '파란', yellow: '노란', pink: '분홍', gray: '회색' };
    Game.msg(names[n.color] + ' VHS 테이프를 주웠다. 같은 색 VCR에 넣자.', 3.4);
    if (n.color === 'blue') setStep(2);
  }

  function useVCR(n) {
    if (G.tapesWatched[n.color]) { Game.msg('이미 본 테이프다.'); return; }
    if (!G.tapes[n.color]) {
      const names = { green: '초록', blue: '파란', yellow: '노란', pink: '분홍', gray: '회색' };
      Game.msg(names[n.color] + ' VHS 테이프가 필요하다.');
      return;
    }
    playTape(n.color);
  }

  function playTape(color) {
    G.tapeOpen = true;
    A.tapeOn();
    A.staticBurst();
    if (PT.UI) {
      PT.UI.playTape(color, TAPE_LINES[color] || [], () => {
        G.tapeOpen = false;
        G.tapesWatched[color] = true;
        onTapeEnd(color);
      });
    } else {
      G.tapeOpen = false; G.tapesWatched[color] = true; onTapeEnd(color);
    }
  }

  function onTapeEnd(color) {
    if (color === 'blue') {
      const gp = Wd.node('grabpack_blue');
      if (gp) gp.hidden = false;
      A.powerOn();
      Game.msg('보관함이 열렸다! 그랩팩을 획득하자.');
      setStep(3);
    } else if (color === 'green') {
      Game.msg('회사 홍보 테이프였다. …마지막에 "꽃을 찾으세요"라고 나온다.');
    }
    if (PT.Net) PT.Net.pushState();
  }

  function pickupGrabpack(n) {
    if (n.hand === 'blue') {
      if (G.hasBlue) return;
      G.hasBlue = true; n.taken = true;
      A.powerOn(); A.pickup();
      if (PT.UI) PT.UI.equipHand('L');
      Game.msg('그랩팩 장착 — 파란 손(왼손). 좌클릭/Q로 쏘고, F로 사용하자.', 5);
      setStep(4);
      G.flashlightOn = true;
    } else if (n.hand === 'red') {
      if (G.hasRed) return;
      G.hasRed = true; n.taken = true;
      A.powerOn(); A.pickup();
      if (PT.UI) PT.UI.equipHand('R');
      Game.msg('빨간 손(오른손) 장착. 이제 양손을 쓸 수 있다.', 5);
      setStep(10);
    }
  }

  function pickupFuse(n) {
    n.taken = true;
    G.fusesCarried++;
    A.pickup();
    Game.msg('퓨즈를 주웠다. (' + G.fusesCarried + '/4)');
  }

  function insertFuse() {
    if (G.fusesCarried <= 0) {
      Game.msg('가진 퓨즈가 없다. 창고 바닥과 상자, 선반을 찾아보자. (' + G.panelFill + '/4)', 3.4);
      return;
    }
    const need = Math.min(G.fusesCarried, 4 - G.panelFill);
    G.fusesCarried -= need;
    G.panelFill += need;
    A.switchClick();
    Game.msg('퓨즈 장전 (' + G.panelFill + '/4)');
    if (G.panelFill >= 4 && !G.redHandReady) {
      G.redHandReady = true;
      A.machine(1.8);
      A.powerOn();
      const rh = Wd.node('redHand');
      if (rh) rh.hidden = false;
      Game.msg('크레인이 빨간 손을 컨베이어로 내려놓았다!', 4);
      setStep(10);
    }
    if (PT.Net) PT.Net.pushState();
  }

  /* ================= 키패드 ================= */
  function openKeypad() {
    G.keypadOpen = true;
    A.uiOpen();
    if (PT.UI) PT.UI.openKeypad();
  }
  Game.inputCode = function (color) {
    if (!G.keypadOpen) return;
    if (G.codeSolved) return;
    if (G.codeInput.indexOf(color) >= 0) return;
    G.codeInput.push(color);
    A.keypadOk();
    if (PT.UI) PT.UI.codeProgress(G.codeInput);
    const need = ['green', 'pink', 'yellow', 'red'];
    const ok = need.every((c) => G.codeInput.indexOf(c) >= 0);
    if (ok) {
      G.codeSolved = true;
      Wd.setDoor('securityDoor', true);
      A.doorSlide();
      setTimeout(() => {
        G.keypadOpen = false;
        if (PT.UI) PT.UI.closeKeypad();
        Game.msg('보안실 문이 열렸다!');
        setStep(2);
      }, 700);
    }
    if (PT.Net) PT.Net.pushState();
  };
  Game.closeKeypad = function () { G.keypadOpen = false; if (PT.UI) PT.UI.closeKeypad(); };

  /* ================= 추격 ================= */
  function startChase() {
    if (G.chase.started) return;
    G.chase.started = true;
    G.chase.active = true;
    G.chase.phase = 1;
    G.invuln = 1.8;
    const h = G.huggy;
    h.active = true;
    h.mode = 'chase';
    h.x = 119.0; h.z = 9.0; h.y = 0;
    h.yaw = -Math.PI / 2;
    h.speed = 0;
    G.chaseTrail = [];
    A.spotted();
    if (PT.UI) { PT.UI.shake(1.6); PT.UI.showJumpscare(); }
    Wd.setDoor('ventGate', true);
    setTimeout(() => {
      Game.msg('뒤돌아!! 벨트 끝의 환기구로 뛰어!', 4);
      A.startChase();
    }, 900);
    if (PT.Net) PT.Net.pushState();
  }

  function updateChase(dt) {
    const h = G.huggy;
    if (!h.active) return;
    if (h.mode === 'fall') {
      h.fallT += dt;
      h.y -= dt * 6;
      h.yaw += dt * 1.4;
      h.speed = 0;
      return;
    }
    if (h.mode !== 'chase') return;
    // 트레일 기록
    G.chaseTrail.push({ x: G.player.x, z: G.player.z });
    if (G.chaseTrail.length > 400) G.chaseTrail.shift();
    // 허기는 플레이어의 트레일을 따라온다
    const lag = 26;   // 약 2.4초 뒤
    const idx = Math.max(0, G.chaseTrail.length - lag);
    const tgt = G.chaseTrail[idx];
    if (tgt) {
      const dx = tgt.x - h.x, dz = tgt.z - h.z;
      const d = Math.hypot(dx, dz);
      const spd = G.diff.huggy * (G.chase.phase === 2 ? 1.06 : 1);
      if (d > 0.12) {
        const step = Math.min(d, spd * dt);
        h.x += (dx / d) * step;
        h.z += (dz / d) * step;
        h.yaw = Math.atan2(dx, dz);
      }
      h.speed = spd * 0.4;
    } else {
      const s = Wd.stepToward(h.x, h.z, G.player.x, G.player.z, 0.5);
      const spd = G.diff.huggy;
      if (s) {
        const dx = s.x - h.x, dz = s.z - h.z;
        const d = Math.hypot(dx, dz) || 1;
        h.x += (dx / d) * spd * dt;
        h.z += (dz / d) * spd * dt;
        h.yaw = Math.atan2(dx, dz);
      }
      h.speed = spd * 0.4;
    }
    // 잡기
    if (G.invuln > 0) G.invuln -= dt;
    const pd = U.dist2(h.x, h.z, G.player.x, G.player.z);
    G.danger = U.clamp(1 - pd / 12, 0, 1);
    if (pd < 1.15 && G.invuln <= 0) {
      Game.die('huggy');
      return;
    }
    // 동료 피격
    G.allies.forEach((a) => {
      if (a.state === 'down') return;
      if (U.dist2(h.x, h.z, a.x, a.z) < 1.5) {
        a.state = 'down'; a.downT = G.t;
        A.scream(U.dist2(h.x, h.z, G.player.x, G.player.z) > 8);
        if (PT.UI) PT.UI.showMsg(a.name + ' 님이 허기에게 잡혔다!', 2.6);
      }
    });
    // 심장박동
    G.beatT = (G.beatT || 0) - dt;
    if (G.beatT <= 0 && pd < 16) {
      G.beatT = U.lerp(0.45, 1.2, U.clamp(pd / 16, 0, 1));
      A.heartbeat(1 - pd / 20);
    }
    // 발소리 · 호흡
    G.stepAudioT = (G.stepAudioT || 0) - dt;
    if (G.stepAudioT <= 0) {
      G.stepAudioT = U.rand(0.32, 0.5);
      A.ventCrawl();
    }
  }

  Game.die = function (why) {
    if (G.over) return;
    G.over = true;
    G.deaths++;
    A.stinger(); A.roar();
    if (PT.UI) { PT.UI.showJumpscare(); PT.UI.showResult(false, why); }
    G.chase.active = false;
    if (PT.Net) PT.Net.pushState();
  };

  Game.respawn = function () {
    const cp = Wd.checkpoints[Math.max(0, Math.min(Wd.checkpoints.length - 1, checkpointForStep()))];
    const wasChase = G.chase.started;
    G.over = false;
    G.player.x = cp.x; G.player.z = cp.z; G.player.yaw = cp.yaw;
    G.player.pitch = 0;
    G.player.py = 0;
    G.invuln = 3.5;
    G.danger = 0;
    G.huggy.active = false;
    G.huggy.y = 0;
    G.huggy.mode = 'off';
    G.chase.active = false;
    G.chaseTrail = [];
    G.flash = 0;
    G.stamina = 1;
    G.allies.forEach((a) => { a.state = 'follow'; a.downT = 0; });
    if (wasChase) {
      G.step = Math.min(G.step, 16);
      Wd.setDoor('mafDoor', true);
      Wd.setDoor('ventGate', true);
      G.chase.started = true;
      G.chase.active = true;
      G.chase.phase = 2;
      const h = G.huggy;
      h.active = true; h.mode = 'chase';
      h.x = 84.5; h.z = 44.0; h.y = 0; h.yaw = Math.PI;
      setStep(17);
      Game.msg('환기구 안에서 다시 시작한다. 뛰어!', 4);
      A.startChase();
    }
    if (PT.UI) PT.UI.hideResult();
    if (PT.UI) PT.UI.onRespawn();
    if (PT.Net) PT.Net.pushState();
  };

  function checkpointForStep() {
    let best = 0;
    Wd.checkpoints.forEach((c, i) => { if (c.step <= G.step) best = i; });
    return best;
  }

  /* ================= 동료 ================= */
  function updateAllies(dt) {
    const p = G.player;
    const trail = G.chaseTrail || [];
    G.allies.forEach((a, i) => {
      a.think -= dt;
      if (a.state === 'down') { a.speed = 0; return; }
      let tx = p.x, tz = p.z;
      if (trail.length > 12) {
        const idx = Math.max(0, trail.length - 8 - (i + 1) * 5);
        const pt = trail[Math.min(trail.length - 1, idx)];
        if (pt) { tx = pt.x + Math.cos(i * 2.4) * 0.8; tz = pt.z + Math.sin(i * 2.4) * 0.8; }
      } else {
        const ang = (i / Math.max(1, G.allies.length)) * 6.2832;
        const rad = 1.6 + (i % 5) * 0.4;
        tx = p.x + Math.cos(ang) * rad; tz = p.z + Math.sin(ang) * rad;
      }
      const d = U.dist2(a.x, a.z, tx, tz);
      if (d > 0.35) {
        const ang = Math.atan2(tx - a.x, tz - a.z);
        const spd = Math.min(d * 2.2, (G.chase.active ? 5.0 : 3.2));
        const nx = a.x + Math.sin(ang) * spd * dt;
        const nz = a.z + Math.cos(ang) * spd * dt;
        if (Wd.canStand(nx, nz, 0.3)) { a.x = nx; a.z = nz; a.yaw = ang; a.speed = spd; }
        else {
          // 장애물 회피
          const s = Wd.stepToward(a.x, a.z, tx, tz, 0.4);
          if (s) {
            const aa = Math.atan2(s.x - a.x, s.z - a.z);
            a.x += Math.sin(aa) * Math.min(spd, 2.4) * dt;
            a.z += Math.cos(aa) * Math.min(spd, 2.4) * dt;
            a.yaw = aa; a.speed = spd;
          } else a.speed = 0;
        }
      } else a.speed = 0;
      a.y = Wd.groundAt(a.x, a.z);
      // 위층에 있는데 아래로 떨어지지 않도록
      if (a.y > 1 && !Wd.platformAt(a.x, a.z)) a.y = 0;
      // 대사
      if (a.think <= 0) {
        a.think = U.rand(9, 20);
        if (G.chase.active) {
          if (Math.random() < 0.5) if (PT.UI) PT.UI.allyChat(a.name, U.pick(['뛰어!!', '이쪽이야!', '환기구로 가!', '뒤에 있어!!']));
        } else if (Math.random() < 0.25) {
          if (PT.UI) PT.UI.allyChat(a.name, U.pick(['여기 진짜 폐쇄된 거 맞아?', '동상이 조금 이상한데…', '발소리 들었어?', '조심해, 바닥이 삐걱거려.']));
        }
      }
    });
  }

  /* ================= 플레이어 이동 ================= */
  function updatePlayer(dt) {
    const p = G.player;
    if (G.cut) { p.speed = 0; return; }
    let mx = move.x, mz = move.y;
    // 키보드
    if (keys['w'] || keys['arrowup']) mz -= 1;
    if (keys['s'] || keys['arrowdown']) mz += 1;
    if (keys['a'] || keys['arrowleft']) mx -= 1;
    if (keys['d'] || keys['arrowright']) mx += 1;
    const len = Math.hypot(mx, mz);
    if (len > 1) { mx /= len; mz /= len; }
    const wantRun = (move.run || keys['shift']) && len > 0.1;
    // 스태미나
    const stam = G.diff.stamina;
    if (wantRun && G.stamina > 0.02) {
      G.stamina = Math.max(0, G.stamina - dt * 0.16 / stam);
    } else {
      G.stamina = Math.min(1, G.stamina + dt * 0.14 * (G.diff.regen / 2));
    }
    G.exhausted = G.stamina <= 0.01;
    let speed = (wantRun && !G.exhausted ? 5.6 : 2.9);
    if (G.stamina < 0.2) speed *= 0.85;
    // 시야 방향 기준 이동
    const yaw = p.yaw;
    const fx = -Math.sin(yaw), fz = -Math.cos(yaw);
    const rx = Math.cos(yaw), rz = -Math.sin(yaw);
    const vx = (fx * -mz + rx * mx) * speed;
    const vz = (fz * -mz + rz * mx) * speed;
    const moving = Math.hypot(vx, vz) > 0.05;
    if (moving) {
      const nx = p.x + vx * dt, nz = p.z + vz * dt;
      stepMove(nx, nz, dt);
      p.speed = speed;
      // 발소리
      G.footPhase += dt * speed * 1.5;
      if (G.footPhase > 1) {
        G.footPhase = 0;
        const mat = Wd.matAt(p.x, p.z);
        const surf = mat === 'convey' || mat === 'vent' || mat === 'catwalk' ? 'metal' : mat === 'gift' ? 'carpet' : mat === 'poppyroom' ? 'carpet' : 'stone';
        A.footstep(surf, wantRun);
      }
    } else p.speed = U.damp(p.speed, 0, 8, dt);
    p.bob = moving ? Math.sin(G.t * (wantRun ? 14 : 9)) * (wantRun ? 0.055 : 0.03) : U.damp(p.bob, 0, 6, dt);
    // 손전등 배터리 없음 — 무제한
    // 지면 높이
    const gh = Wd.groundAt(p.x, p.z);
    p.py = U.damp(p.py, gh, 12, dt);
    if (Math.abs(p.py - gh) > 0.05) p.py = U.lerp(p.py, gh, 0.25);
  }

  function stepMove(nx, nz, dt) {
    const p = G.player;
    const py = p.py || 0;
    const gh = Wd.groundAt(nx, nz);
    const dropHole = Wd.isHole(nx, nz, true);
    const anyHole = Wd.isHole(nx, nz, false);
    if (py > 1.0) {
      // 캣워크 위
      if (dropHole) { fallToFloor(); return; }
      if (anyHole) { if (G.msgT <= 0) Game.msg('발판이 없다. 그랩팩으로 캣워크 판을 당겨야 한다.', 2.2); return; }
      if (gh <= 0.2 && !Wd.platformAt(nx, nz)) {
        // 가장자리 — 난간에 막힘
        return;
      }
      if (gh > py + 1.2) return;
    } else {
      if (gh > py + 0.9) return; // 위층으로 바로 못 올라감
    }
    if (!Wd.canStand(nx, nz, 0.32)) {
      // 벽에 붙어 미끄러지기
      if (Wd.canStand(nx, p.z, 0.32)) { p.x = nx; return; }
      if (Wd.canStand(p.x, nz, 0.32)) { p.z = nz; return; }
      return;
    }
    p.x = nx; p.z = nz;
  }

  function fallToFloor() {
    const p = G.player;
    Game.msg('캣워크 아래로 떨어졌다!', 2.4);
    A.fall();
    p.py = 0;
    G.fallAnim = 0.6;
    const s = Wd.stepToward(p.x, p.z, 30, 12, 0.5);
    if (s) { p.x = s.x; p.z = s.z; }
    if (PT.UI) PT.UI.shake(0.5);
  }

  /* ================= 프롬프트 · 구역 이벤트 ================= */
  const F_KINDS = ['tape', 'vcr', 'grabpack', 'keypad', 'keylock', 'fuse', 'panel', 'console', 'toy', 'scanner', 'door', 'clue', 'turnstile'];
  function updatePrompt() {
    const p = G.player;
    let best = null, bd = 2.8;
    Wd.nodes.forEach((n) => {
      if (n.taken) return;
      if (n.hidden) return;
      if (n.kind === 'toy' && !G.toyMade) return;
      if (n.kind === 'grabpack' && n.hand === 'red' && !G.redHandReady) return;
      if (n.kind === 'grabpack' && n.hand === 'blue' && !G.tapesWatched.blue) return;
      let ok = F_KINDS.indexOf(n.kind) >= 0;
      if (n.kind === 'door' && n.id !== 'flowerDoor') ok = false;
      if (!ok) return;
      if (n.y != null && Math.abs((n.y || 1) - (1.4 + (p.py || 0))) > 2.6) return;
      const d = U.dist2(p.x, p.z, n.x, n.z);
      if (d < bd) { bd = d; best = n; }
    });
    G.promptNode = best;
    const label = best ? promptLabel(best) : '';
    G.promptText = label;
    if (PT.UI) PT.UI.prompt(label, best);
  }
  function promptLabel(n) {
    switch (n.kind) {
      case 'tape': return n.label + ' 줍기';
      case 'vcr': return (G.tapes[n.color] ? '' : n.label + ' — 테이프 필요') || n.label + ' 재생';
      case 'grabpack': return n.label + ' 획득';
      case 'keypad': return '색상 키패드 사용';
      case 'keylock': return G.yellowKey ? '노란 열쇠로 문 열기' : '잠김 — 노란 열쇠 필요';
      case 'fuse': return '퓨즈 줍기';
      case 'panel': return '제어반에 퓨즈 장전 (' + G.panelFill + '/4)';
      case 'console': return '콘솔 버튼 누르기';
      case 'toy': return '캣비 줍기';
      case 'scanner': return '스캐너에 장난감 넣기';
      case 'door': return '문 열기';
      case 'clue': return '기차 색 확인';
      case 'turnstile': return '개찰구 넘기';
      default: return n.label || '';
    }
  }

  function updateTriggers(dt) {
    const p = G.player;
    const room = Wd.roomAt(p.x, p.z);
    if (room !== G.zone) {
      G.zone = room;
      if (PT.UI) PT.UI.setRoom(room.name);
    }
    // 동상 사라짐 후 복도에서 팔/눈 엿보기
    if (G.statueGone && !G.peekDone.hall && p.z < 35.5 && p.z > 31 && p.x > 46 && p.x < 50) {
      G.peekDone.hall = true;
      peekEvent();
    }
    // 창고 입구
    if (!G.peekDone.storage && p.z < 13.5 && p.z > 10 && p.x > 24 && p.x < 27) {
      G.peekDone.storage = true;
      A.whisper();
      Game.msg('천장에서 무언가 기어가는 소리가 들린다.', 3.4);
    }
    // 추격 중 환기구 진입
    if (G.chase.active && G.huggy.mode === 'chase' && p.z > 33.2 && p.z < 45 && p.x > 83 && p.x < 87) {
      if (G.chase.phase === 1) {
        G.chase.phase = 2;
        setStep(17);
        Game.msg('환기구 안이다! 계속 달려!', 3);
      }
    }
    // 다리에 도착
    if (G.chase.phase === 2 && p.x > 106 && p.z > 41 && p.z < 52) {
      G.chase.phase = 3;
      setStep(18);
      if (!G.crateMsg) {
        G.crateMsg = true;
        Game.msg('뒤돌아! 머리 위 노란 상자를 양손으로 당겨!', 5);
      }
    }
    // 양귀비 캣워크
    if (p.x > 124 && !G.peekDone.poppy) {
      G.peekDone.poppy = true;
      Game.msg('양귀비 꽃이 그려진 문이 보인다. …꽃을 찾으라고 했다.', 4);
    }
    // 포피의 방
    if (p.x > 152 && !G.peekDone.room) {
      G.peekDone.room = true;
      A.whisper();
      Game.msg('아이 방 같다. …유리 진열장 안에 인형이 있다.', 4);
    }
    // 동료 센서
    onInteractSensorPair(dt);
    // 스캐너 문 통과 → 추격 시작
    if (G.scannerUsed && !G.chase.started && p.x > 112 && p.x < 121 && p.z > 5 && p.z < 13) {
      startChase();
    }
    // 전원 차단 상태에서 블랙아웃 타이머
    if (G.blackoutT > 0) G.blackoutT -= dt;
    if (G.flash > 0) G.flash = Math.max(0, G.flash - dt * 1.5);
    if (G.msgT > 0) G.msgT -= dt;
    if (G.danger > 0 && !G.chase.active) G.danger = Math.max(0, G.danger - dt * 0.6);
  }

  function peekEvent() {
    A.whisper();
    A.thud();
    if (PT.UI) PT.UI.peekScene();
    Game.msg('문 틈으로 긴 팔이 스윽 빠져나갔다. …동상이 없어졌다.', 4.4);
  }

  /* ================= 메인 루프 ================= */
  Game.update = function (dt) {
    if (!G.running) return;
    if (G.over || G.paused) {
      if (PT.Renderer) PT.Renderer.update(G, dt);
      return;
    }
    G.t += dt;
    if (G.cut) {
      G.cutT += dt;
      if (G.cutT > (G.cut.dur || 3)) Game.advanceCut();
      if (PT.Renderer) PT.Renderer.update(G, dt);
      return;
    }
    if (G.tapeOpen || G.keypadOpen) {
      if (PT.Renderer) PT.Renderer.update(G, dt);
      return;
    }
    updatePlayer(dt);
    updateHands(dt);
    updateAllies(dt);
    updateChase(dt);
    updatePrompt();
    updateTriggers(dt);
    // 트레일 (비추격 시에도 동료용)
    if (!G.chase.active) {
      G.chaseTrail = G.chaseTrail || [];
      G.chaseTrail.push({ x: G.player.x, z: G.player.z });
      if (G.chaseTrail.length > 400) G.chaseTrail.shift();
    }
    // 케이블 스트레치 시각 효과
    if (PT.Renderer) PT.Renderer.update(G, dt);
    if (PT.UI) PT.UI.tick(G, dt);
    if (PT.Net) PT.Net.tick(dt);
  };

  Game.toggleFlashlight = function () {
    G.flashlightOn = !G.flashlightOn;
    A.uiClick();
  };

  Game.togglePause = function (p) {
    if (G.over) return;
    G.paused = p == null ? !G.paused : !!p;
    if (PT.UI) PT.UI.setPaused(G.paused);
    if (PT.Net) PT.Net.setPaused(G.paused);
  };

  /* 컷신 */
  Game.playCut = function (lines, dur, onEnd) {
    G.cut = { lines: lines, idx: 0, dur: dur || 3.2, onEnd: onEnd };
    G.cutT = 0;
    if (PT.UI) PT.UI.dialogue(lines[0]);
  };
  Game.advanceCut = function () {
    if (!G.cut) return;
    G.cut.idx++;
    if (G.cut.idx >= G.cut.lines.length) {
      const onEnd = G.cut.onEnd;
      G.cut = null;
      if (PT.UI) PT.UI.dialogue(null);
      if (onEnd) onEnd();
    } else {
      G.cutT = 0;
      if (PT.UI) PT.UI.dialogue(G.cut.lines[G.cut.idx]);
    }
  };

  /* 안내 문구 */
  Game.hintFor = function () {
    if (!G.hasBlue) return '보안실에서 그랩팩을 획득해야 한다.';
    if (G.keypadOpen) return '키패드에 기차 색을 입력하세요.';
    return '';
  };

  /* ================= 멀티플레이 동기화 ================= */
  Game.applyNetState = function (st) {
    if (!st) return;
    (st.doors || []).forEach((d) => { Wd.setDoor(d.id, d.open); });
    G.hasBlue = !!st.hasBlue; G.hasRed = !!st.hasRed;
    G.powered = !!st.powered; G.powerOut = !!st.powerOut; G.statueGone = !!st.statueGone;
    G.yellowKey = !!st.yellowKey; G.panelFill = st.panelFill || 0;
    G.redHandReady = !!st.redHandReady; G.convCircuit = !!st.convCircuit; G.mafPower = !!st.mafPower;
    G.toyMade = !!st.toyMade; G.levers = st.levers || [false, false, false];
    G.crateState = st.crateState || 'idle'; G.caseOpen = !!st.caseOpen;
    G.tapesWatched = st.tapesWatched || {};
    if (st.step != null && st.step > G.step) setStep(st.step);
    const gp = Wd.node('grabpack_blue'); if (gp) gp.hidden = !G.hasBlue;
    const rh = Wd.node('redHand'); if (rh) rh.hidden = !G.redHandReady;
    const toy = Wd.node('toy'); if (toy) toy.hidden = !G.toyMade;
    if (PT.UI) { if (G.hasBlue) PT.UI.equipHand('L'); if (G.hasRed) PT.UI.equipHand('R'); }
  };
  Game.applyNetAct = function (d) {
    if (!d || !d.nodeId) return;
    const n = Wd.node(d.nodeId);
    if (!n) return;
    // 원격 플레이어의 상호작용을 근사 적용
    if (d.act === 'interact') {
      G.promptNode = n;
      Game.interact();
      G.promptNode = null;
    }
  };
  Game.onPlayerChat = function (text) {
    const t = (text || '').toLowerCase();
    const allies = G.allies || [];
    if (!allies.length) return;
    const replies = [];
    if (/따라|모여|붙어/.test(t)) replies.push('알겠어, 붙어 있을게!', '뒤에 붙었어!', '떨어지지 마!');
    else if (/조심|위험/.test(t)) replies.push('응, 조심할게.', '발밑 조심해.', '무서운데…');
    else if (/뛰|도망/.test(t)) replies.push('뛰어!!', '따라와!', '숨이 차…');
    else replies.push('…응?', '들었어.', '여기 어두워.', '무슨 소리야?');
    const who = allies[Math.floor(Math.random() * allies.length)];
    if (PT.UI) PT.UI.allyChat(who.name, U.pick(replies));
  };
})();
