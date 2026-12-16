/* 플레이타임 : 블루 핸드 — 챕터 1 「A Tight Squeeze」 원작 재현 게임 코어 (v4) */
(function () {
  const PT = (window.PT = window.PT || {});
  const U = PT.U, Wd = PT.World, A = PT.Audio, Art = PT.Art;
  const Game = (PT.Game = {});
  const G = (PT.G = {});

  const ALLY_NAMES = ['김도윤', '이서아', '박준호', '최유나', '정하민', '강지우', '조은호', '윤서연', '임재현', '한수아', '오지후', '서다은', '신우진', '권하율', '황민서', '안태오', '송지안', '류현우', '전소율', '홍시온', '문준서', '양예린', '손재민', '배하은', '백도현', '허유진', '남기훈', '심채원', '노아름', '표세진'];
  const ALLY_ROLES = [
    { id: 'mechanic', name: '정비반' }, { id: 'scout', name: '탐색반' },
    { id: 'runner', name: '운반반' }, { id: 'intern', name: '견습생' },
  ];
  const PART_LABEL = { R: '빨간', Y: '노란', B: '파란' };
  const PART_HAND = { R: '빨간 손(R)', B: '파란 손(L)', Y: '아무 손(L/R)' };
  const PART_COLOR = { R: '#e0424e', Y: '#e8c945', B: '#3b7fe8' };
  Game.partInfo = { label: PART_LABEL, hand: PART_HAND, color: PART_COLOR };

  Game.DEFAULTS = { aiCount: 3, difficulty: 'normal', mode: 'solo', room: '', playerName: '나' };

  function makeHand(side) {
    return { side, state: 'idle', t: 0, dur: 0.1, cooldown: 0, latchedId: null, target: null, good: false, wrong: false, holdT: 0, autoRelease: 0, optimistic: false, unlocked: false };
  }

  Game.start = function (cfg) {
    cfg = Object.assign({}, Game.DEFAULTS, cfg || {});
    const guest = !!(cfg.mode === 'join' && PT.Net && PT.Net.connected && !PT.Net.isHost);
    Wd.applyState({ securityOpen: false, powerDoorOpen: false, workshopOpen: false, assemblyOpen: false, ventGateOpen: false, abyssOpen: false });
    Object.assign(G, {
      cfg,
      isGuest: guest,
      running: true,
      paused: false,
      over: false,
      won: false,
      resultShown: false,
      t: 0,
      // ---- 챕터 1 진행 상태 ----
      blueHand: false,
      redHand: false,
      codeSeq: U.shuffle(['R', 'Y', 'B']),   // 기차 칸 색 순서 (매번 다름)
      codeIdx: 0, codeHitT: 0, codeWrongT: 0, securityOpen: false,
      keyTaken: false, powerDoorOpen: false,
      pillars: { P1: false, P2: false, P3: false }, powerCount: 0,
      powered: false, statueGone: false, blackout: 0, statueRadio: false,
      armDone: false, armSweep: 0,
      make: {
        seq: U.shuffle(['B', 'Y', 'R']), idx: 0, done: false, wrongT: 0, hitT: 0,
        leverPulled: false, leverT: 0,
        toy: { state: 'idle', x: 0, z: 0, y: 0, seg: 0, t: 0, rollT: 0 },
      },
      scannerDone: false, ventGateOpen: false,
      ventChase: false, ventClimax: false, ventChaseDone: false,
      crateDropped: false, crateFall: 0, bridgeBroken: false, abyssOpen: false,
      monsterFell: false, fellT: 0,
      caseOpened: false, caseT: 0,
      peek: { active: false, forced: false, spot: -1, lastSpot: -1, x: 0, z: 0, t: 0, dur: 3, lookT: 0, cool: U.rand(6, 11) },
      breathT: 0, currentFlow: 0,
      player: {
        x: Wd.spawn.x, z: Wd.spawn.z, a: Wd.spawn.a, pitch: -0.02, radius: 0.27,
        bob: 0, moving: 0, sprint: false, light: true, name: cfg.playerName || '나',
      },
      players: [{ id: 'host', name: cfg.playerName || '나', x: Wd.spawn.x, z: Wd.spawn.z, a: Wd.spawn.a, guest: false }],
      hands: [makeHand(0), makeHand(1)],
      monster: {
        x: Wd.statue.x, z: Wd.statue.z + 1.2, a: Math.PI, y: 0, state: 'dormant', goal: null, pathT: 0,
        target: null, lastSeen: null, huntT: 0, loseT: 0, roarT: 0, growlT: 0, wakeT: 0,
        catchT: 0, fallT: 0, anim: 0, wpT: 0, calmT: 0, fedT: 0,
      },
      allies: [],
      allySeq: 0,
      danger: 0, shake: 0, jumpscare: 0, jumpscareReason: '', jumpscareShown: false,
      msg: '', msgT: 0, hintOff: false,
      stamina: 100, exhausted: false, regenDelay: 0,
      footT: 0, stepSide: 0, heartT: 0, chatCd: U.rand(5, 9), stareT: 0,
      radio: [], lastRadioTone: '',
      obj: null, beacon: true, brightness: 1,
      flickerDip: 0, flicker: 1,
      flashPulse: 0, scareRed: 0,
      _musicChase: false,
      _netSnapT: 0, _netPosT: 0,
      fps: 60, lastT: 0, frame: 0,
      stats: { power: 0, caught: 0, chases: 0, escapes: 0 },
    });
    G.player.name = cfg.playerName || '나';
    G.players[0].name = G.player.name;
    G.hands[0].unlocked = false;
    G.hands[1].unlocked = false;
    setupAllies(guest ? 0 : cfg.aiCount);
    if (PT.UI && PT.UI.reset) PT.UI.reset();
    radio('안내 방송', '플레이타임 장난감 공장. 폐쇄된 지 30년이 지났습니다.', 'sys');
    radio('안내 방송', '그랩팩을 찾아 공장을 통과하세요. …그리고 블루에게 들키지 마세요.', 'sys');
    Game.setObjective();
    A.unlock();
    A.bgm(true, false);
    G._musicChase = false;
    if (PT.Net) { PT.Net.onGameStart && PT.Net.onGameStart(cfg); }
    return G;
  };

  function setupAllies(n) {
    G.allies = [];
    n = U.clamp(n | 0, 0, 29);
    for (let i = 0; i < n; i++) {
      let x = 0, z = 0, ok = false;
      for (let t = 0; t < 18 && !ok; t++) {
        const sp = Wd.allySpawns[i % Wd.allySpawns.length];
        const rx = sp[0] + U.rand(-0.5, 0.5), rz = sp[1] + U.rand(-0.5, 0.5);
        if (!Wd.canStand(rx, rz, 0.28)) continue;
        if (U.dist2(rx, rz, Wd.spawn.x, Wd.spawn.z) < 1.4) continue;
        if (G.allies.some((a) => U.dist2(a.x, a.z, rx, rz) < 0.85)) continue;
        x = rx; z = rz; ok = true;
      }
      if (!ok) { const sp = Wd.allySpawns[i % Wd.allySpawns.length]; x = sp[0]; z = sp[1]; }
      const role = ALLY_ROLES[i % ALLY_ROLES.length];
      G.allies.push({
        id: 'a' + i, name: ALLY_NAMES[i % ALLY_NAMES.length], role: role.id, roleName: role.name,
        colorIdx: i % 6, x, z, a: 0, alive: true, downT: 0,
        task: 'idle', goal: null, pathT: U.rand(0, 0.3), thinkT: U.rand(0, 0.5),
        prog: 0, fleeT: 0, fleeStamina: 1, carry: false, chatCd: U.rand(5, 15), wanderCd: U.rand(1, 5), followT: 0,
        moveT: 0, speedCur: 0, targetPillar: null, hide: false, stun: 0,
      });
    }
  }
  Game.setupAllies = setupAllies;

  function aliveAllies() { return G.allies.filter((a) => a.alive); }
  function survivorInfo() {
    const total = 1 + G.allies.length + Math.max(0, (G.players || []).filter((p) => p.guest).length);
    const down = G.allies.filter((a) => !a.alive).length + (G.players || []).filter((p) => p.guest && p.downT > 0).length;
    return { alive: Math.max(1, total - down), total, lost: down };
  }
  Game.survivorInfo = survivorInfo;

  /* ---------------- 메시지 · 무전 ---------------- */
  function say(text, dur) {
    G.msg = text;
    G.msgT = dur || 2.8;
    if (PT.UI && PT.UI.setMsg) PT.UI.setMsg(text);
  }
  Game.say = say;

  function radio(who, text, tone) {
    const item = { who: String(who || '무전'), text: String(text || '').slice(0, 120), tone: tone || 'info', t: +G.t.toFixed(1) };
    G.radio.push(item);
    if (G.radio.length > 8) G.radio.shift();
    G.lastRadioTone = item.tone;
    if (PT.UI && PT.UI.pushRadio) PT.UI.pushRadio(item.who, item.text, item.tone);
    if (tone !== 'sys' && G.t > 0.2) A.play('radio', tone === 'warn' ? 0.32 : 0.18);
    if (PT.Net && PT.Net.isHost && PT.Net.mode === 'p2p') PT.Net.sendEvent({ k: 'radio', item });
  }
  Game.radio = radio;

  /* ---------------- 그랩팩 ---------------- */
  Game.fireHand = function (side) {
    if (!G.running || G.over || G.paused) return;
    const p = G.player, hand = G.hands[side];
    if (!hand || hand.cooldown > 0) return;
    if (side === 0 && !G.blueHand) { A.play('wrong', 0.5); say('그랩팩이 없다 — 보관실에서 파란 그랩팩을 찾자.', 2.4); return; }
    if (side === 1 && !G.redHand) { A.play('wrong', 0.5); say('빨간 그랩팩(오른손)이 없다 — 2층 작업실에서 찾자.', 2.4); return; }
    if (hand.state === 'hold' && hand.latchedId) { releaseHand(side, true); return; }
    const target = findAimTarget(p);
    const good = !!(target && (target.side === side || target.side === 2));
    hand.state = 'shoot';
    hand.t = 0;
    hand.dur = good ? 0.085 : 0.11;
    hand.good = good;
    hand.wrong = !!(target && !good);
    hand.target = target ? { id: target.id, kind: target.kind || 'pillar', x: target.x, z: target.z, y: target.y, side: target.side, btn: target.btn, pillarId: target.pillarId, name: target.name, anySide: target.side === 2, partId: target.partId } : null;
    hand.latchedId = null;
    hand.optimistic = false;
    hand.cooldown = 0.18;
    A.play('grab', 0.72, side === 0 ? 1.0 : 1.12);
    if (G.isGuest && PT.Net) {
      PT.Net.sendAct({ kind: 'fire', side, targetId: target ? target.id : null, a: p.a, pitch: p.pitch });
    }
  };

  function handLatch(side, target, name) {
    if (!target) return;
    const kind = target.kind || 'pillar';
    if (kind === 'codebtn') { hitCodeBtn(target.btn, name); return true; }
    if (kind === 'key') { grabKey(name); return true; }
    if (kind === 'pillar') { connectPillar(target.pillarId, name); return true; }
    if (kind === 'part') { return makeHitPart(target.partId || target.id, side, name); }
    if (kind === 'makelever') {
      if (G.make.leverPulled) return true;
      if (!G.make.done) { A.play('wrong', 0.7); say('색상 코드를 먼저 맞춰야 레버가 움직인다!', 2.4); return false; }
      pullMakeLever(name);
      return true;
    }
    if (kind === 'dropcrate') { if (G.crateDropped) return true; dropCrate(name); return true; }
    return true;
  }

  /* ---------------- 보안실 색상 코드 ---------------- */
  function hitCodeBtn(btn, byName) {
    if (G.securityOpen) return true;
    const want = G.codeSeq[G.codeIdx];
    if (btn === want) {
      G.codeIdx++;
      G.codeHitT = 0.5;
      A.play('codeok', 0.75);
      A.play('zap', 0.35, 1.2);
      G.shake = Math.max(G.shake, 0.16);
      if (G.codeIdx >= G.codeSeq.length) openSecurity(byName);
      else {
        const nxt = G.codeSeq[G.codeIdx];
        say(`색상 코드 ${G.codeIdx}/3 — 다음은 ${PART_LABEL[nxt]} 칸 (${PART_HAND[nxt]})`, 2.6);
      }
    } else {
      G.codeIdx = 0;
      G.codeWrongT = 0.7;
      A.play('codewrong', 0.85);
      A.play('wrong', 0.6);
      G.shake = Math.max(G.shake, 0.24);
      say('색 순서가 틀렸다 — 기차 칸 색을 순서대로 다시 봐.', 2.8);
    }
    Game.setObjective();
    return true;
  }
  Game.hitCodeBtn = hitCodeBtn;

  function openSecurity(byName) {
    if (G.securityOpen) return;
    G.securityOpen = true;
    Wd.setBarrier('securityDoor', false);
    A.play('shutter', 0.8);
    A.play('socket', 0.6);
    G.shake = Math.max(G.shake, 0.4);
    G.flickerDip = 0.3;
    const who = byName && byName !== G.player.name ? ` (${byName})` : '';
    radio('안내 방송', `색상 코드 확인${who}. 보안실 문 개방.`, 'good');
    say('보안실 문이 열렸다! 중앙 로비로 가자.', 3.0);
    Game.setObjective();
  }
  Game.openSecurity = openSecurity;

  /* ---------------- 동상 손의 열쇠 ---------------- */
  function grabKey(byName) {
    if (G.keyTaken) return;
    G.keyTaken = true;
    G.powerDoorOpen = true;
    Wd.setBarrier('powerDoor', false);
    A.play('pickup', 0.95);
    A.play('reel', 0.7);
    A.play('socket', 0.5);
    G.shake = Math.max(G.shake, 0.3);
    const who = byName && byName !== G.player.name ? ` (${byName})` : '';
    radio('안내 방송', `전원실 열쇠 회수${who}. 전원실 문이 열렸습니다.`, 'good');
    say('전원실 열쇠 획득! 동상은… 아직 웃고 있다.', 3.2);
    Game.setObjective();
  }
  Game.grabKey = grabKey;

  /* ---------------- 전원실 기둥 전선 감기 ---------------- */
  function connectPillar(id, byName) {
    if (!id || G.pillars[id]) return;
    G.pillars[id] = true;
    G.powerCount++;
    A.play('zap', 0.7);
    A.play('current', 0.5);
    A.play('grab_hold', 0.6);
    G.shake = Math.max(G.shake, 0.3);
    A.play('arc', 0.35, 1.05);
    const who = byName && byName !== G.player.name ? ` (${byName})` : '';
    if (G.powerCount >= 3) completePower(byName);
    else {
      radio('안내 방송', `전선 ${G.powerCount}/3 연결${who}.`, 'info');
      say(`전선 ${G.powerCount}/3을 감았다 — 나머지 기둥도 이어!`, 2.6);
    }
    Game.setObjective();
  }
  Game.connectPillar = connectPillar;

  function completePower(byName) {
    if (G.powered) return;
    G.powered = true;
    G.powerCount = 3;
    G.stats.power++;
    A.play('poweron', 0.8);
    A.play('alarm', 0.55, 0.85);
    A.play('powerdown', 0.95);
    G.shake = Math.max(G.shake, 1.0);
    G.flickerDip = 0.55;
    G.currentFlow = 1.8;
    G.blackout = 2.3;
    G.statueGone = true;      // 원작: 전원이 들어오는 순간 동상이 사라진다
    G.statueRadio = false;
    // 동상이 사라지면 2층 작업실 통로가 열리고, 조립실 문도 전원으로 열린다
    Wd.setBarrier('workshopGate', false);
    Wd.setBarrier('assemblyDoor', false);
    const who = byName && byName !== G.player.name ? ` (${byName})` : '';
    radio('안내 방송', `주 전원 복구${who}. …잠시 전구가 나갑니다.`, 'info');
    say('전원이 들어왔다! …어둠 속에서 무언가 깨어났다.', 3.4);
    Game.setObjective();
  }
  Game.completePower = completePower;

  /* ---------------- 그랩팩 획득 ---------------- */
  function pickupBlue(byName) {
    if (G.blueHand) return;
    G.blueHand = true;
    G.hands[0].unlocked = true;
    A.play('pickup', 1.0);
    A.play('socket', 0.55);
    A.play('battery', 0.6);
    G.shake = Math.max(G.shake, 0.2);
    radio('안내 방송', '그랩팩(왼손) 장착 완료. 파란 손은 금속에 달라붙고 멀리 뻗습니다.', 'good');
    say('파란 그랩팩(왼손) 장착! 좌클릭/Q 또는 L 버튼으로 왼손 발사.', 3.6);
    Game.setObjective();
  }
  Game.pickupBlue = pickupBlue;

  function pickupRed(byName) {
    if (G.redHand) return;
    G.redHand = true;
    G.hands[1].unlocked = true;
    A.play('pickup', 1.0);
    A.play('socket', 0.6);
    A.play('battery', 0.7);
    G.shake = Math.max(G.shake, 0.28);
    radio('안내 방송', '빨간 그랩팩(오른손) 장착 완료. 양손 사용 가능.', 'good');
    say('빨간 그랩팩(오른손) 장착! 이제 양손을 쓴다 — 무거운 것도 당길 수 있어.', 3.6);
    Game.setObjective();
  }
  Game.pickupRed = pickupRed;

  /* ---------------- Make-a-Friend ---------------- */
  function makeHitPart(partId, side, byName) {
    const mk = G.make;
    if (mk.done) return true;
    if (typeof partId === 'string' && partId.indexOf('part_') === 0) partId = partId.slice(5);
    const pt = Wd.parts.find((p) => p.id === partId);
    if (!pt) return false;
    if (pt.side !== 2 && pt.side !== side) {
      A.play('wrong', 0.7);
      say(`${pt.name}에는 ${PART_HAND[pt.id]}이 필요해!`, 2.2);
      return false;
    }
    const want = mk.seq[mk.idx];
    if (partId === want) {
      mk.idx++;
      mk.hitT = 0.5;
      A.play('codeok', 0.75);
      A.play('zap', 0.4, 1.2);
      G.shake = Math.max(G.shake, 0.22);
      if (mk.idx >= mk.seq.length) {
        mk.done = true; mk.idx = mk.seq.length;
        A.play('poweron', 0.7);
        A.play('alarm', 0.4, 1.25);
        G.shake = Math.max(G.shake, 0.6);
        G.flickerDip = 0.35;
        const who = byName && byName !== G.player.name ? ` (${byName})` : '';
        radio('안내 방송', `부품 조립 완료${who} — 조립기 레버를 당기세요.`, 'good');
        say('부품 연결 완료! 조립기 레버를 빨간 손(R)으로 당겨!', 3.0);
      } else {
        const nxt = mk.seq[mk.idx];
        say(`부품 연결 ${mk.idx}/3 — 다음: ${PART_LABEL[nxt]} 단자 (${PART_HAND[nxt]})`, 2.4);
      }
    } else {
      mk.idx = 0; mk.wrongT = 0.6;
      A.play('wrong', 0.8);
      A.play('codewrong', 0.6);
      G.shake = Math.max(G.shake, 0.3);
      say('순서가 틀렸다! 코드 모니터를 보고 처음부터 다시 연결해.', 2.6);
    }
    Game.setObjective();
    return true;
  }
  Game.makeHitPart = makeHitPart;

  function completeMakeParts(byName) {
    const mk = G.make;
    if (mk.done) return;
    mk.done = true; mk.idx = mk.seq.length; mk.hitT = 0.5;
    A.play('codeok', 0.7); A.play('poweron', 0.65); A.play('alarm', 0.35, 1.25);
    G.shake = Math.max(G.shake, 0.55); G.flickerDip = 0.3;
    const who = byName && byName !== G.player.name ? ` (${byName})` : '';
    radio('안내 방송', `부품 조립 완료${who} — 조립기 레버를 당기세요.`, 'good');
    Game.setObjective();
  }

  function pullMakeLever(byName) {
    const mk = G.make;
    if (mk.leverPulled) return;
    mk.leverPulled = true; mk.leverT = 0;
    A.play('lever', 0.95);
    A.play('slam', 0.55, 1.15);
    A.play('poweron', 0.75);
    G.shake = Math.max(G.shake, 0.75);
    G.flickerDip = 0.4;
    const toy = mk.toy;
    toy.state = 'roll'; toy.seg = 0; toy.t = 0; toy.rollT = 0;
    toy.x = Wd.toyPath[0][0]; toy.z = Wd.toyPath[0][1]; toy.y = 0.72;
    const who = byName && byName !== G.player.name ? ` (${byName})` : '';
    radio('안내 방송', `메이크-어-프렌드 가동${who}! 완성된 장난감이 검수 스캐너로 이동합니다.`, 'good');
    say('프레스가 쾅! 완성된 장난감이 컨베이어에서 굴러 나온다!', 3.2);
    Game.setObjective();
  }
  Game.pullMakeLever = pullMakeLever;

  function arriveToyAtScanner() {
    const mk = G.make;
    mk.toy.state = 'scan';
    mk.toy.x = Wd.toyEnd.x; mk.toy.z = Wd.toyEnd.z; mk.toy.y = 0.02;
    A.play('scan', 0.85);
    setTimeout(() => { if (G.running && !G.over && G.make === mk) A.play('scan', 0.7, 1.25); }, 320);
    if (G.scannerDone) return;
    G.scannerDone = true;
    G.ventGateOpen = true;
    Wd.setBarrier('ventGate', false);
    G.shake = Math.max(G.shake, 0.6);
    G.flickerDip = 0.3;
    A.play('zap', 0.75); A.play('shutter', 0.6);
    radio('안내 방송', '메이크-어-프렌드 검수 통과. 환기구 잠금 해제 — 통로 안쪽에서 무언가 움직입니다.', 'warn');
    say('장난감이 스캐너를 통과했다! 환기구가 열렸다 — 들어가면 블루가 쫓아온다!', 3.4);
    Game.setObjective();
  }

  function updateMake(dt) {
    const mk = G.make;
    if (mk.hitT > 0) mk.hitT -= dt;
    if (mk.wrongT > 0) mk.wrongT -= dt;
    if (mk.leverT < 10) mk.leverT += dt;
    const toy = mk.toy;
    if (toy.state === 'roll') {
      toy.t += dt; toy.rollT += dt;
      G.toySndT = (G.toySndT || 0) - dt;
      if (G.toySndT <= 0) { G.toySndT = 0.17; A.play('toyroll', 0.3, U.rand(0.92, 1.1)); }
      const speed = 2.65;
      let remain = speed * dt;
      while (remain > 0 && toy.seg < Wd.toyPath.length - 1) {
        const b = Wd.toyPath[toy.seg + 1];
        const dx = b[0] - toy.x, dz = b[1] - toy.z;
        const d = Math.hypot(dx, dz);
        if (d <= remain || d < 0.001) {
          toy.x = b[0]; toy.z = b[1]; toy.seg++; remain -= d;
        } else {
          toy.x += (dx / d) * remain; toy.z += (dz / d) * remain; remain = 0;
        }
      }
      toy.y = (toy.z > 11.4) ? 0.72 : Math.max(0.02, 0.72 - (11.4 - Math.min(toy.z, 11.4)) * 0.6);
      if (toy.seg >= Wd.toyPath.length - 1) arriveToyAtScanner();
    }
  }

  function releaseHand(side, silent) {
    const hand = G.hands[side];
    if (!hand) return;
    hand.state = 'retract';
    hand.t = 0;
    hand.latchedId = null;
    hand.autoRelease = 0;
    hand.cooldown = 0.18;
    if (!silent) { A.play('retract', 0.5); A.play('reel', 0.42, side === 0 ? 1.0 : 1.12); }
  }

  function updateHands(dt) {
    const p = G.player;
    for (const hand of G.hands) {
      if (hand.cooldown > 0) hand.cooldown -= dt;
      if (hand.state === 'shoot') {
        hand.t += dt;
        if (hand.t >= hand.dur) {
          if (hand.target && hand.good) {
            hand.state = 'hold';
            hand.t = 0; hand.holdT = 0;
            hand.latchedId = hand.target.id;
            hand.autoRelease = 0;
            if (!G.isGuest) {
              const ok = handLatch(hand.side, hand.target, p.name);
              if (ok === false) hand.autoRelease = 0.45;
              else if (hand.target.kind !== 'pillar') hand.autoRelease = 0.6;
            } else {
              hand.autoRelease = hand.target.kind === 'pillar' ? 0 : 0.6;
            }
            Game.setObjective();
          } else {
            hand.state = 'retract';
            hand.t = 0;
            if (hand.wrong) {
              A.play('wrong', 0.7);
              const need = hand.target && hand.target.side === 0 ? '파란 손(L)' : '빨간 손(R)';
              say(`${hand.target ? hand.target.name : '장치'}에는 ${need}이 필요해!`, 2.2);
            }
          }
        }
      } else if (hand.state === 'hold') {
        hand.holdT += dt;
        const t = hand.target;
        if (t) {
          const d = U.dist2(p.x, p.z, t.x, t.z);
          const gone = (t.kind === 'key' && G.keyTaken) || (t.kind === 'codebtn' && G.securityOpen) ||
            (t.kind === 'pillar' && G.pillars[t.pillarId]) || (t.kind === 'part' && G.make.idx > 0 && t.autoRel) ||
            (t.kind === 'dropcrate' && G.crateDropped);
          if (d > 9.6) releaseHand(hand.side, false);
          else if (gone && hand.holdT > 0.5) releaseHand(hand.side, true);
          else if (hand.autoRelease > 0 && hand.holdT >= hand.autoRelease) releaseHand(hand.side, true);
          if (t.kind === 'pillar') {
            hand.crackleT = (hand.crackleT == null ? 0.2 : hand.crackleT) - dt;
            if (hand.crackleT <= 0) { hand.crackleT = U.rand(0.22, 0.46); A.play('arc', 0.24, U.rand(0.9, 1.25)); }
          }
        }
      } else if (hand.state === 'retract') {
        hand.t += dt;
        if (hand.t >= 0.14) hand.state = 'idle';
      }
    }
    // 파란 손을 잡고 있는 동안 전류 소리
    if (G.hands[0].state === 'hold' && G.hands[0].target && G.hands[0].target.kind === 'pillar') {
      G.currentFlow = Math.max(G.currentFlow, 0.2);
    }
  }

  /* ---------------- 조준 대상 ---------------- */
  function listTargets() {
    const arr = [];
    // 보안실 색상 코드 버튼
    if (G.blueHand && !G.securityOpen) {
      for (const b of Wd.codeBtns) {
        arr.push({ id: 'codebtn:' + b.id, kind: 'codebtn', side: 0, btn: b.id, x: b.x, z: b.z, y: b.y, name: b.name, range: 6.5 });
      }
    }
    // 동상 손의 전원실 열쇠
    if (G.blueHand && !G.keyTaken && !G.statueGone) {
      arr.push({ id: 'statuekey', kind: 'key', side: 0, x: Wd.keyPos.x, z: Wd.keyPos.z, y: Wd.keyPos.y, name: '동상 손의 열쇠', range: 8.0 });
    }
    // 전원실 기둥
    if (G.powerDoorOpen && !G.powered) {
      for (const pl of Wd.pillars) {
        if (G.pillars[pl.id]) continue;
        arr.push({ id: 'pillar:' + pl.id, kind: 'pillar', side: 0, pillarId: pl.id, x: pl.x, z: pl.z, y: pl.y, name: pl.name + ' 전선', range: 7.5 });
      }
    }
    // Make-a-Friend 부품 단자
    if (G.powered && !G.make.done) {
      for (const pt of Wd.parts) {
        arr.push({ id: 'part_' + pt.id, kind: 'part', side: pt.side, partId: pt.id, x: pt.x, z: pt.z, y: pt.y, name: pt.name, range: pt.range });
      }
    }
    if (G.powered && G.make.done && !G.make.leverPulled) {
      arr.push({ id: 'makelever', kind: 'makelever', side: 1, x: Wd.makeLever.x, z: Wd.makeLever.z, y: Wd.makeLever.y, name: Wd.makeLever.name, range: Wd.makeLever.range });
    }
    // 환기구 클라이맥스: 천장에 매달린 무거운 상자
    if (G.ventChase && G.ventClimax && !G.crateDropped) {
      arr.push({ id: 'dropcrate', kind: 'dropcrate', side: 1, x: Wd.dropCrate.x, z: Wd.dropCrate.z, y: Wd.dropCrate.y, name: '매달린 무거운 상자', range: 9.0 });
    }
    return arr;
  }

  function aimFrom(x, z, a, pitch) {
    const cp = Math.cos(pitch || 0), sp = Math.sin(pitch || 0);
    return { fx: Math.sin(a) * cp, fy: sp, fz: -Math.cos(a) * cp, cy: 1.62 };
  }

  function findAimTarget(p, a, pitch) {
    a = a == null ? p.a : a; pitch = pitch == null ? p.pitch : pitch;
    const f = aimFrom(p.x, p.z, a, pitch);
    let best = null, bestScore = 0;
    for (const t of listTargets()) {
      const dx = t.x - p.x, dz = t.z - p.z, dy = (t.y || 1.4) - f.cy;
      const d3 = Math.hypot(dx, dy, dz);
      if (d3 > (t.range || 7.5)) continue;
      const dot = (dx * f.fx + dy * f.fy + dz * f.fz) / Math.max(0.001, d3);
      if (dot < 0.940) continue;
      if (!Wd.los(p.x, p.z, t.x, t.z, true)) continue;
      const score = dot - d3 * 0.0035;
      if (score > bestScore) { bestScore = score; best = t; }
    }
    return best;
  }
  Game.aimTarget = function () { return findAimTarget(G.player); };
  Game.listTargets = listTargets;

  /* ---------------- 상호작용 ---------------- */
  function nearHandStand() {
    const p = G.player;
    if (!G.blueHand && U.dist2(p.x, p.z, Wd.blueStand.x, Wd.blueStand.z) < 2.3) return 'blue';
    if (G.blueHand && !G.redHand && U.dist2(p.x, p.z, Wd.redStand.x, Wd.redStand.z) < 2.3) return 'red';
    return null;
  }

  Game.getPrompt = function () {
    if (!G.running || G.over || G.paused) return null;
    const p = G.player;
    const stand = nearHandStand();
    if (stand === 'blue') return { text: '파란 그랩팩(왼손) 장착', key: 'F', act: 'blue' };
    if (stand === 'red') return { text: '빨간 그랩팩(오른손) 장착', key: 'F', act: 'red' };
    if (G.abyssOpen && U.dist2(p.x, p.z, Wd.casePos.x, Wd.casePos.z) < 2.5 && !G.caseOpened) {
      return { text: '유리 케이스 속 인형', key: 'F', act: 'case' };
    }
    if (U.dist2(p.x, p.z, Wd.trainPos.x, Wd.trainPos.z) < 2.6 && !G.securityOpen) {
      return { text: '기차 칸 색을 외운다 (빨강·노랑·파랑)', key: 'F', act: 'train' };
    }
    const t = findAimTarget(p);
    if (t) {
      const need = t.side === 0 ? '파란 손(L)' : t.side === 2 ? '아무 손(L/R)' : '빨간 손(R)';
      const key = t.side === 0 ? 'L' : t.side === 2 ? 'L/R' : 'R';
      return { text: `${need}으로 ${t.name} 발사`, key, act: 'hand', target: t };
    }
    return null;
  };

  Game.interact = function () {
    if (!G.running || G.over || G.paused) return;
    const p = G.player;
    const stand = nearHandStand();
    if (stand === 'blue') {
      if (G.isGuest && PT.Net) { PT.Net.sendAct({ kind: 'interact' }); return; }
      pickupBlue(p.name); return;
    }
    if (stand === 'red') {
      if (G.isGuest && PT.Net) { PT.Net.sendAct({ kind: 'interact' }); return; }
      pickupRed(p.name); return;
    }
    if (G.abyssOpen && !G.caseOpened && U.dist2(p.x, p.z, Wd.casePos.x, Wd.casePos.z) < 2.5) { openCase(); return; }
    if (U.dist2(p.x, p.z, Wd.trainPos.x, Wd.trainPos.z) < 2.6 && !G.securityOpen) {
      A.play('pickup', 0.5);
      say(`기차 칸 색 순서: ${G.codeSeq.map((c) => PART_LABEL[c]).join(' → ')}`, 4.0);
      radio('무전', `기차 색 순서는 ${G.codeSeq.map((c) => PART_LABEL[c]).join(', ')} — 보안 패널에 그 순서로 쏴!`, 'info');
      return;
    }
    const t = findAimTarget(p);
    if (t) Game.fireHand(t.side);
  };

  function openCase() {
    if (G.caseOpened) return;
    G.caseOpened = true;
    G.caseT = 0;
    A.play('glass', 0.9);
    A.play('doll', 0.9);
    A.play('stinger', 0.5, 0.7);
    G.shake = Math.max(G.shake, 0.35);
    radio('안내 방송', '…잘했어, 친구야.', 'good');
    Game.win(true);
  }
  Game.openCase = openCase;

  /* ---------------- 괴물 AI (플레이어 + AI 동료 완전 동등 추적) ---------------- */
  function provokeMonster(reason, cand) {
    if (G.paused || G.over || G.isGuest) return;
    const m = G.monster;
    if (!G.statueGone && m.state === 'dormant') return;
    if (G.ventChase) return;
    if (m.state === 'fall' || m.state === 'gone' || m.state === 'catch') return;
    const wasHunt = m.state === 'hunt';
    m.state = 'hunt';
    m.huntT = 0; m.loseT = 0; m.pathT = 0;
    m.goal = null;
    if (cand) {
      m.target = { kind: cand.kind, id: cand.id };
      m.lastSeen = { x: cand.x, z: cand.z };
      m.nameTarget = cand.name;
    } else {
      m.target = { kind: 'player', id: 'host' };
      m.lastSeen = { x: G.player.x, z: G.player.z };
      m.nameTarget = G.player.name;
    }
    G.flickerDip = 0.45;
    G.shake = Math.max(G.shake, 0.42);
    A.play('growl', 0.95, G.cfg.difficulty === 'nightmare' ? 0.88 : 1);
    if (!wasHunt) {
      const who2 = m.target && m.target.kind === 'player' ? '너' : (m.nameTarget || '누군가');
      const lines = {
        power: '웅—! 전원이 들어오자 블루가 고개를 돌렸다!',
        seen: who2 === '너' ? '블루가 너를 봤다! 도망쳐!' : `블루가 ${who2}을(를) 봤다!`,
        noise: who2 === '너' ? '네 발소리를 들었다! 블루가 쫓아온다!' : `${who2} 쪽 발소리를 들었다!`,
        close: '거기야! 블루가 바로 뒤에 있어!',
      };
      const others = aliveAllies().filter((a) => !(cand && cand.kind === 'ally' && a.id === cand.id));
      const who = others.length ? U.choice(others).name : '무전';
      radio(who, lines[reason] || '블루가 움직인다!', 'warn');
      if (reason !== 'power' && m.target.kind === 'player') say('블루가 널 발견했다! 달려!', 2.4);
      else if (reason !== 'power' && m.nameTarget) say(`블루가 ${m.nameTarget}을(를) 쫓는다!`, 2.4);
    }
  }
  Game.provokeMonster = provokeMonster;

  function huntCandidates() {
    const arr = [];
    const p = G.player;
    arr.push({ kind: 'player', id: 'host', name: G.player.name || '나', x: p.x, z: p.z, sprint: !!(p.sprint && p.moving > 0.5), light: p.light !== false });
    for (const a of G.allies) {
      if (!a.alive) continue;
      arr.push({ kind: 'ally', id: a.id, name: a.name, x: a.x, z: a.z, sprint: a.task === 'flee' && a.fleeStamina > 0.25, light: false, ally: a });
    }
    for (const pl of G.players) {
      if (!pl.guest || (pl.downT || 0) > 0) continue;
      arr.push({ kind: 'player2', id: pl.id, name: pl.name, x: pl.x, z: pl.z, sprint: false, light: true, guest: pl });
    }
    return arr;
  }
  Game.huntCandidates = huntCandidates;

  function candidateOf(t) {
    if (!t) return null;
    if (t.kind === 'player') {
      const p = G.player;
      return { kind: 'player', id: 'host', name: G.player.name, x: p.x, z: p.z, sprint: !!(p.sprint && p.moving > 0.5), light: p.light !== false };
    }
    if (t.kind === 'ally') {
      const a = G.allies.find((q) => q.id === t.id);
      if (!a || !a.alive) return null;
      return { kind: 'ally', id: a.id, name: a.name, x: a.x, z: a.z, sprint: a.task === 'flee' && a.fleeStamina > 0.25, light: false, ally: a };
    }
    if (t.kind === 'player2') {
      const pl = G.players.find((q) => q.id === t.id);
      if (!pl || (pl.downT || 0) > 0) return null;
      return { kind: 'player2', id: pl.id, name: pl.name, x: pl.x, z: pl.z, sprint: false, light: true, guest: pl };
    }
    return null;
  }

  function moveEntity(ent, tx, tz, speed, dt) {
    const dx = tx - ent.x, dz = tz - ent.z;
    const d = Math.hypot(dx, dz);
    if (d < 0.01) return 0;
    const step = Math.min(d, speed * dt);
    const nx = ent.x + (dx / d) * step, nz = ent.z + (dz / d) * step;
    if (Wd.canStand(nx, nz, 0.3)) {
      ent.x = nx; ent.z = nz;
      ent.a = Math.atan2(dx, -dz);
      return step;
    }
    if (Wd.canStand(nx, ent.z, 0.3)) { ent.x = nx; ent.a = Math.atan2(dx, -dz); return step * 0.7; }
    if (Wd.canStand(ent.x, nz, 0.3)) { ent.z = nz; ent.a = Math.atan2(dx, -dz); return step * 0.7; }
    return 0;
  }

  function updateMonster(dt) {
    if (G.isGuest) return;
    const m = G.monster;
    if (G.over) return;
    m.anim += dt;
    if (m.growlT > 0) m.growlT -= dt;
    if (m.state === 'fall') { updateFall(dt); return; }
    if (m.state === 'gone') return;
    if (G.ventChase) { updateVentMonster(dt); return; }
    const diff = G.cfg.difficulty === 'nightmare';
    const totalPlayers = Math.max(1, (G.players ? G.players.length : 1) + (G.allies ? G.allies.length : 0));
    const crowd = Math.min(1, (totalPlayers - 1) / 29);

    if (m.state === 'dormant') {
      if (G.statueGone) {
        // 동상이 사라진 뒤: 로비에서 덩치가 모습을 드러낸다
        m.state = 'roam'; m.goal = null; m.wpT = 0; m.pathT = 0;
        m.x = Wd.statue.x; m.z = Wd.statue.z - 1.4; m.a = Math.PI;
        G.flickerDip = 0.55;
        A.play('growl', 0.8, 0.88);
        radio('무전', '…로비 쪽에서 발소리가 들린다. 동상이 사라졌어. 뭔가 돌아다니고 있어.', 'warn');
      }
      return;
    }
    if (m.fedT > 0) m.fedT -= dt;
    if (m.state === 'catch') {
      m.catchT -= dt;
      m.a += Math.sin(G.t * 3) * 0.006;
      if (m.catchT <= 0) {
        m.state = 'roam'; m.goal = null; m.wpT = 0; m.pathT = 0; m.target = null; m.calmT = 1.2;
        m.roarT = 0.6; A.play('growl', 0.8, 0.82);
      }
      return;
    }

    if (m.state === 'roam') {
      m.pathT -= dt; m.wpT -= dt;
      if (!m.goal || m.wpT <= 0) {
        const spots = Wd.patrolSpots;
        const wp = spots[Math.floor(Math.random() * spots.length)];
        m.goal = { x: wp[0], z: wp[1] }; m.wpT = U.rand(7, 12); m.pathT = 0;
      }
      if (m.pathT <= 0) {
        m.pathT = 0.22;
        const st = Wd.stepToward(m.x, m.z, m.goal.x, m.goal.z, 0.8);
        if (st) m.goal = { x: st.x, z: st.z, arrived: st.arrived };
      }
      if (m.goal) {
        const mv = moveEntity(m, m.goal.x, m.goal.z, diff ? 2.05 : 1.75, dt);
        if (mv < 0.002) m.pathT = 0;
      }
      // --- 발견: 플레이어와 AI 동료를 똑같이 거리·시야로 판정 ---
      const cands = huntCandidates();
      const sight = diff ? 10.5 : 8.8;
      let best = null, bestScore = -1e9;
      for (const c of cands) {
        if (c.kind === 'ally' && m.fedT > 0) continue;   // 방금 한 명을 잡아먹었다 — 한동안 동료는 노리지 않는다
        const d = U.dist2(m.x, m.z, c.x, c.z);
        if (d > sight) continue;
        if (!Wd.los(m.x, m.z, c.x, c.z)) continue;
        if (c.kind === 'player' && !c.light && d > 4.5) continue;   // 손전등을 끄면 멀리서는 못 본다
        const score = 40 - d + (c.sprint ? 7 : 0);                  // 가까운 대상 + 소음 낸 대상 우선
        if (score > bestScore) { bestScore = score; best = c; }
      }
      // 바로 옆에 있으면 무조건 반응
      if (!best) {
        for (const c of cands) {
          if (c.kind === 'ally' && m.fedT > 0) continue;
          const d = U.dist2(m.x, m.z, c.x, c.z);
          if (d < 3.2 && Wd.los(m.x, m.z, c.x, c.z)) { best = c; break; }
        }
      }
      if (best) { provokeMonster('seen', best); return; }
      // 플레이어가 빤히 쳐다보면 도발
      const pd = U.dist2(m.x, m.z, G.player.x, G.player.z);
      if (Wd.los(m.x, m.z, G.player.x, G.player.z) && pd < (diff ? 14 : 12)) {
        const dot = Math.cos(U.angDiff(U.angTo(G.player.x, G.player.z, m.x, m.z), G.player.a));
        if (dot > 0.955) {
          G.stareT += dt;
          if (G.stareT > (diff ? 0.6 : 0.9)) { G.stareT = 0; provokeMonster('seen', null); return; }
        } else G.stareT = Math.max(0, G.stareT - dt * 0.7);
      } else G.stareT = Math.max(0, G.stareT - dt);
      if (m.growlT <= 0 && pd < 13) { m.growlT = U.rand(3.2, 5.5); A.play('growl', U.clamp(0.5 - pd * 0.025, 0.12, 0.4), 0.86); }
      return;
    }

    if (m.state === 'hunt') {
      m.huntT += dt;
      m.pathT -= dt;
      if (m.calmT > 0) m.calmT -= dt;
      const t = candidateOf(m.target);
      if (!t) { m.target = null; m.state = 'roam'; m.goal = null; m.wpT = 0; return; }
      const pd = U.dist2(m.x, m.z, t.x, t.z);
      const los = Wd.los(m.x, m.z, t.x, t.z) && pd < 22;
      if (los) { m.lastSeen = { x: t.x, z: t.z }; m.loseT = 0; } else m.loseT += dt;
      const speed = (diff ? 3.46 : 3.00) + crowd * 0.3;
      if (pd < 1.05 && los) { resolveCatch(t); return; }
      if (m.pathT <= 0) {
        m.pathT = 0.18;
        const tgt = m.lastSeen || { x: t.x, z: t.z };
        if (pd < 2.0 && los) m.goal = { x: t.x, z: t.z, arrived: true };
        else {
          const st = Wd.stepToward(m.x, m.z, tgt.x, tgt.z, 0.8);
          if (st) m.goal = { x: st.x, z: st.z, arrived: st.arrived };
        }
      }
      if (m.goal) {
        const mv = moveEntity(m, m.goal.x, m.goal.z, speed * (m.calmT > 0 ? 0.82 : 1), dt);
        if (mv < 0.002) m.pathT = 0;
      }
      if (m.loseT > (diff ? 6.2 : 4.6) && pd > 5.5) {
        m.state = 'roam'; m.goal = null; m.wpT = 0; m.pathT = 0; G.stareT = 0; m.target = null;
        const others = aliveAllies().filter((a) => !(cand && cand.kind === 'ally' && a.id === cand.id));
      const who = others.length ? U.choice(others).name : '무전';
        radio(who, '블루가 시야에서 사라졌어… 아직 방심은 금물이야.', 'info');
      }
      if (m.growlT <= 0 && pd < 15) { m.growlT = U.rand(1.6, 2.8); A.play('growl', U.clamp(0.62 - pd * 0.02, 0.16, 0.55), 0.9); }
    }
  }

  function resolveCatch(t) {
    if (t.kind === 'player') { triggerJumpscare('caught'); return; }
    if (t.kind === 'ally') { catchAlly(t.ally || G.allies.find((a) => a.id === t.id)); return; }
    if (t.kind === 'player2') { downGuest(t.guest); return; }
  }

  /* ---- AI 동료가 블루에게 잡히는 순간 ---- */
  function catchAlly(ally) {
    if (!ally || !ally.alive) return;
    ally.alive = false;
    ally.downT = 0;
    ally.task = 'down';
    ally.goal = null;
    ally.stepX = null; ally.stepZ = null;
    ally.carry = false;
    ally.downX = ally.x; ally.downZ = ally.z; ally.downA = ally.a;
    G.stats.caught++;
    A.play('scream', 1.0);
    A.play('grab_hold', 0.8);
    A.play('stinger', 0.6, 0.8);
    G.shake = Math.max(G.shake, 1.25);
    G.scareRed = 0.9;
    G.flickerDip = 0.65;
    radio(ally.name, U.choice(['으아아악—!!', '살려—! 제발—!', '아직 안 죽었— 으억!']), 'warn');
    const witnesses = aliveAllies();
    if (witnesses.length) {
      const w = U.choice(witnesses);
      radio(w.name, U.choice([`안 돼—! ${ally.name}이(가)!!`, `${ally.name}!! 놓아줘!!`, '이쪽이야! 이쪽으로 와!!']), 'warn');
    }
    // 한 명이 잡히면 나머지 동료는 흩어져 도망친다 (연쇄로 몰살당하지 않게)
    for (const a of witnesses) {
      if (U.dist2(a.x, a.z, ally.x, ally.z) > 16) continue;
      a.task = 'flee'; a.fleeT = U.rand(4.0, 6.0); a.fleeStamina = 1; a.goal = null; a.pathT = 0; a.reactT = 0;
    }
    const s = survivorInfo();
    say(`블루가 ${ally.name}을(를) 붙잡았다! 생존자 ${s.alive}/${s.total}`, 3.6);
    const m = G.monster;
    m.state = 'catch';
    m.catchT = 2.8;
    m.calmT = 3.2;
    m.fedT = 14;
    m.target = null;
    m.a = U.angTo(m.x, m.z, ally.x, ally.z);
    Game.setObjective();
  }
  Game.catchAlly = catchAlly;

  function downGuest(pl) {
    if (!pl) return;
    pl.downT = 7.0;
    G.stats.caught++;
    A.play('scream', 0.8);
    G.shake = Math.max(G.shake, 0.9);
    radio(pl.name, '으악—! 붙잡혔다!', 'warn');
    const m = G.monster;
    m.state = 'catch'; m.catchT = 2.0; m.target = null;
    say(`${pl.name}이(가) 블루에게 붙잡혔다!`, 2.8);
  }

  /* ---- 환기구 추격 ---- */
  function updateVentMonster(dt) {
    const m = G.monster, p = G.player;
    const diff = G.cfg.difficulty === 'nightmare';
    const totalPlayers = Math.max(1, (G.players ? G.players.length : 1) + (G.allies ? G.allies.length : 0));
    const crowd = Math.min(1, (totalPlayers - 1) / 29);
    const climax = !!G.ventClimax && !G.crateDropped;
    const speed = climax
      ? (diff ? 1.66 : 1.42)
      : Math.min(diff ? 4.24 : 3.76, (diff ? 4.0 : 3.4) + crowd * 0.2);
    m.pathT -= dt;
    G.ventChaseT = (G.ventChaseT || 0) + dt;
    const pd = U.dist2(m.x, m.z, p.x, p.z);
    if (pd < 0.98 && G.ventChaseT > 1.05) { triggerJumpscare('vent'); return; }
    if (m.pathT <= 0) {
      m.pathT = 0.1;
      const st = Wd.stepToward(m.x, m.z, p.x, p.z, 0.7);
      if (st) m.goal = { x: st.x, z: st.z };
    }
    if (m.goal) {
      const dx = m.goal.x - m.x, dz = m.goal.z - m.z, d = Math.hypot(dx, dz);
      if (d > 0.01) {
        const step = Math.min(d, speed * dt);
        m.x += (dx / d) * step; m.z += (dz / d) * step;
        m.a = Math.atan2(dx, -dz);
      }
    }
    G.ventStepT -= dt;
    if (G.ventStepT <= 0) {
      G.ventStepT = climax ? 0.5 : U.clamp(0.2 + pd * 0.035, 0.24, 0.5);
      A.play('ventstep', U.clamp(0.92 - pd * 0.045, 0.32, 0.95), U.rand(0.88, 1.06));
      G.shake = Math.max(G.shake, U.clamp(0.42 - pd * 0.03, 0.08, 0.4));
    }
    if (m.growlT <= 0) { m.growlT = climax ? 0.6 : 0.85; A.play('growl', 0.85, 0.92); }
    // 막다른 다리 끝 → 클라이맥스
    if (!G.ventClimax && p.x >= 28.3 && p.z <= 2.7) startVentClimax();
  }

  function startVentClimax() {
    if (G.ventClimax || G.crateDropped) return;
    G.ventClimax = true;
    G.shake = Math.max(G.shake, 0.85);
    G.flickerDip = 0.5;
    A.play('stinger', 0.85);
    A.play('alarm', 0.7, 0.8);
    A.play('ventstep', 0.9, 0.8);
    radio('무전', '다리 끝이야 — 통로가 부서질 것 같아! 위에 매달린 상자를 빨간 손으로 당겨 떨어뜨려!', 'warn');
    say('뒤돌아서 빨간 손(R)으로 매달린 상자를 당겨!', 3.6);
    Game.setObjective();
  }
  Game.startVentClimax = startVentClimax;

  function dropCrate(byName) {
    if (G.crateDropped) return;
    G.crateDropped = true;
    G.crateFall = 0;
    A.play('slam', 1.0);
    A.play('shutter', 0.9);
    A.play('growl', 0.95, 0.82);
    G.shake = Math.max(G.shake, 1.35);
    G.flickerDip = 0.6;
    const who = byName && byName !== G.player.name ? ` (${byName})` : '';
    radio('안내 방송', `천장 지지대 파손${who}. 통로가 무너집니다!`, 'warn');
    say('상자가 떨어지며 지지대가 부러진다 — 다리가 무너져!', 3.2);
    Game.setObjective();
  }
  Game.dropCrate = dropCrate;

  function updateFall(dt) {
    const m = G.monster;
    m.fallT += dt;
    const k = U.clamp(m.fallT / 1.5, 0, 1);
    m.y = -k * k * 14;
    m.a += dt * 2.2;
    if (m.fallT < 0.5) { G.shake = Math.max(G.shake, 0.5); }
    if (!G.bridgeBroken && m.fallT > 0.35) {
      G.bridgeBroken = true;
      A.play('collapse', 1.0);
      A.play('slam', 0.8, 0.9);
      G.shake = Math.max(G.shake, 1.5);
      say('다리가 무너졌다! 블루가 아래 심연으로 추락한다—!', 3.4);
    }
    if (!G.abyssOpen && m.fallT > 1.5) {
      G.abyssOpen = true;
      Wd.setBarrier('abyssGate', false);
      G.ventChase = false;
      G.ventChaseDone = true;
      G.stats.escapes++;
      A.play('growl', 0.7, 0.62);
      radio('무전', '…소리가 멈췄어. 블루가 떨어졌어! 다리 너머로 나가자 — 양귀비 꽃이 그려진 복도야.', 'good');
      say('블루가 사라졌다. 부서진 다리 너머 — 양귀비 꽃 복도로 가자.', 3.6);
      Game.setObjective();
    }
    if (m.fallT > 2.4 && m.state !== 'gone') {
      m.state = 'gone';
      m.y = 0;
      G.monsterFell = true;
    }
  }

  function startVentChase() {
    if (G.ventChase || G.ventChaseDone || G.over) return;
    G.ventChase = true;
    G.ventClimax = false;
    G.crateDropped = false;
    G.crateFall = 0;
    G.stats.chases++;
    const m = G.monster;
    m.state = 'vent';
    m.x = 21.0; m.z = 9.2; m.a = Math.PI; m.goal = null; m.pathT = 0; m.growlT = 0; m.y = 0;
    G.stareT = 0;
    G.ventChaseT = 0;
    G.ventStepT = 0.2;
    G.shake = Math.max(G.shake, 0.9);
    G.flickerDip = 0.55;
    A.play('growl', 1.0, 0.86);
    A.play('alarm', 0.65, 1.0);
    A.play('ventstep', 0.8, 0.9);
    radio('무전', '환기구 안이야! 블루가 뒤에서 쫓아온다 — 다리 끝까지 달려!', 'warn');
    say('뒤에서 블루가 쫓아온다! 다리 끝까지 달려!', 3.0);
    Game.setObjective();
  }
  Game.startVentChase = startVentChase;

  function triggerJumpscare(reason) {
    if (G.over) return;
    G.over = true; G.won = false; G.resultShown = false;
    G.jumpscare = 1.45; G.jumpscareReason = reason || 'caught';
    G.shake = 1.4;
    G.scareRed = 1;
    A.play('scare', 1.0);
    A.bgm(false, false);
    if (PT.UI && PT.UI.showJumpscare) PT.UI.showJumpscare(reason);
    if (PT.Net && PT.Net.isHost) PT.Net.broadcastSnapshot(true);
  }
  Game.triggerJumpscare = triggerJumpscare;

  Game.win = function (cleared) {
    if (G.over) return;
    G.over = true; G.won = true; G.resultShown = false;
    G.stats.escapes++;
    G.shake = 0;
    A.play('win', 0.9);
    A.bgm(false, false);
    radio('안내 방송', '챕터 1 클리어. …양귀비 꽃이 피어난다.', 'good');
    if (PT.UI && PT.UI.showResult) PT.UI.showResult(true, { t: G.t, chapter: !!cleared });
    if (PT.Net && PT.Net.isHost) PT.Net.broadcastSnapshot(true);
  };
  Game.winLocal = function (s) {
    if (G.over) return;
    G.over = true; G.won = true;
    if (s) { G.t = s.t != null ? s.t : G.t; G.stats = s.stats || G.stats; }
    if (PT.UI && PT.UI.showResult) PT.UI.showResult(true, { t: G.t });
  };

  /* ---------------- AI 동료 ---------------- */
  function assignAllyTask(ally) {
    if (ally.carry) return false;
    if (G.ventChase || G.ventChaseDone) return false;
    const count = (t) => G.allies.filter((a) => a.alive && a.task === t).length;
    // 1) 전원 기둥 (플레이어를 앞지르지 않도록 최대 2명)
    if (G.powerDoorOpen && !G.powered && count('power') < 2) {
      const free = Wd.pillars.find((pl) => !G.pillars[pl.id] && !G.allies.some((a) => a.alive && a.targetPillar === pl.id));
      if (free) {
        ally.task = 'power'; ally.targetPillar = free.id; ally.prog = 0;
        ally.goal = { x: free.x + U.rand(-1.5, 1.5), z: free.z + U.rand(1.1, 1.7), arrived: false }; ally.pathT = 0;
        return true;
      }
    }
    // 2) Make-a-Friend 조립 (최대 2명)
    if (G.powered && G.redHand && !G.scannerDone && count('make') < 2) {
      ally.task = 'make'; ally.prog = 0;
      ally.goal = { x: 24.8, z: 15.0, arrived: false }; ally.pathT = 0;
      return true;
    }
    return false;
  }

  function allyThink(ally, dt) {
    if (G.ventChase || G.ventChaseDone) {
      if (ally.task !== 'wait') {
        ally.task = 'wait';
        ally.goal = { x: 21.6 + U.rand(-0.9, 0.9), z: 10.6 + U.rand(-0.9, 0.9), arrived: false };
        ally.pathT = 0;
      }
      return;
    }
    const m = G.monster;
    const md = U.dist2(ally.x, ally.z, m.x, m.z);
    const hunting = (m.state === 'hunt' || m.state === 'catch');
    if (ally.fleeT > 0) { ally.fleeT -= dt; if (ally.fleeT > 0) { ally.task = 'flee'; return; } }
    if (hunting && md < 12.5) {
      if (ally.task !== 'flee') {
        // 뒤늦게 알아차린다 (밸런스: 항상 완벽하게 도망치지 않음)
        ally.reactT = (ally.reactT == null ? U.rand(0.25, 0.9) : ally.reactT) - dt;
        if (ally.reactT > 0) return;
        ally.task = 'flee'; ally.fleeT = U.rand(3.0, 5.0); ally.fleeStamina = 1; ally.goal = null; ally.pathT = 0;
        let best = null, bd = -1;
        for (const sp of Wd.patrolSpots) {
          const d = U.dist2(sp[0], sp[1], m.x, m.z);
          if (d > bd && Wd.los(sp[0], sp[1], m.x, m.z) === false) { bd = d; best = sp; }
        }
        if (best) ally.goal = { x: best[0], z: best[1], arrived: false };
        if (ally.chatCd < 1.6) { ally.chatCd = 5; radio(ally.name, U.choice(['으악— 블루다! 뛰어!', '이쪽으로 오지 마!', '살려줘—!']), 'warn'); }
      }
      return;
    } else if (ally.task === 'flee') {
      ally.task = 'idle'; ally.goal = null; ally.reactT = null;
    }

    if (ally.task === 'power' && (!G.powerDoorOpen || G.powered || G.pillars[ally.targetPillar])) { ally.task = 'idle'; ally.goal = null; ally.targetPillar = null; }
    if (ally.task === 'make' && G.scannerDone) { ally.task = 'idle'; ally.goal = null; }

    if (ally.task === 'idle' || ally.task === 'follow') {
      if (assignAllyTask(ally)) return;
      if (ally.task === 'idle') {
        if (G.allies.length <= 1) { ally.task = 'follow'; ally.followT = 0; }
        else {
          ally.wanderCd -= 0.7;
          if (ally.wanderCd <= 0 || !ally.goal) {
            ally.wanderCd = U.rand(5, 11);
            const sp = Wd.patrolSpots[Math.floor(Math.random() * Wd.patrolSpots.length)];
            ally.goal = { x: sp[0] + U.rand(-0.8, 0.8), z: sp[1] + U.rand(-0.8, 0.8), arrived: false };
            ally.pathT = 0;
            ally.task = 'wander';
          }
        }
      }
    }
    if (ally.task === 'follow') {
      ally.followT = (ally.followT || 0) - 0.7;
      if (ally.followT <= 0) {
        ally.followT = 1.2;
        const p = G.player;
        const gx = p.x - Math.sin(p.a) * 2.3 + U.rand(-0.6, 0.6);
        const gz = p.z + Math.cos(p.a) * 2.3 + U.rand(-0.5, 0.5);
        ally.goal = Wd.canStand(gx, gz, 0.3) ? { x: gx, z: gz, arrived: false } : { x: p.x, z: p.z, arrived: false };
        ally.pathT = 0;
      }
    }
    if (ally.task === 'wander' && (!ally.goal || U.dist2(ally.x, ally.z, ally.goal.x, ally.goal.z) < 1.0)) {
      ally.task = 'idle'; ally.goal = null;
    }
  }

  function updateAllies(dt) {
    if (G.isGuest) return;
    for (const ally of G.allies) {
      if (!ally.alive) { ally.downT += dt; continue; }
      ally.thinkT -= dt;
      if (ally.thinkT <= 0) { ally.thinkT = U.rand(0.45, 0.85); allyThink(ally, 0.7); }

      if (ally.task === 'power' && ally.targetPillar && !G.pillars[ally.targetPillar]) {
        const pl = Wd.pillars.find((q) => q.id === ally.targetPillar);
        if (pl) {
          ally.goal = { x: pl.x + 1.4, z: pl.z + 1.1, arrived: false };
          const d = U.dist2(ally.x, ally.z, pl.x, pl.z);
          if (d < 2.6) {
            ally.prog += dt;
            if (Math.random() < dt * 2.4) A.play('zap', 0.22);
            if (ally.prog >= 1.8) { ally.prog = 0; connectPillar(pl.id, ally.name); ally.task = 'idle'; ally.goal = null; ally.targetPillar = null; }
          }
        }
      } else if (ally.task === 'make' && !G.scannerDone) {
        ally.goal = { x: 24.8, z: 14.9, arrived: false };
        const dParts = U.dist2(ally.x, ally.z, 24.8, 13.9);
        const dLever = U.dist2(ally.x, ally.z, Wd.makeLever.x, Wd.makeLever.z);
        if (!G.make.done && dParts < 3.6) {
          ally.prog += dt;
          if (Math.random() < dt * 2.2) A.play('zap', 0.22);
          if (ally.prog >= 1.7) {
            ally.prog = 0;
            const want = G.make.seq[G.make.idx];
            if (want) makeHitPart(want, want === 'R' ? 1 : want === 'B' ? 0 : 1, ally.name);
          }
        } else if (G.make.done && !G.make.leverPulled && dLever < 3.4) {
          ally.prog += dt;
          if (ally.prog >= 1.9) { ally.prog = 0; pullMakeLever(ally.name); ally.task = 'idle'; ally.goal = null; }
        }
      }

      // 이동
      if (ally.stun > 0) { ally.stun -= dt; continue; }
      if (ally.goal) {
        ally.pathT -= dt;
        const distG = U.dist2(ally.x, ally.z, ally.goal.x, ally.goal.z);
        const arriveR = (ally.task === 'power' || ally.task === 'make') ? 0.7 : 0.9;
        if (distG < arriveR) { ally.goal = null; ally.stepX = null; ally.stepZ = null; ally.moveT = 0; }
        else {
          const needRepath = ally.pathT <= 0 || ally.stepX == null || U.dist2(ally.x, ally.z, ally.stepX, ally.stepZ) < 0.22;
          if (needRepath) {
            ally.pathT = 0.28;
            const st = Wd.stepToward(ally.x, ally.z, ally.goal.x, ally.goal.z, 0.85);
            if (st) { ally.stepX = st.x; ally.stepZ = st.z; }
            else { ally.stepX = ally.goal.x; ally.stepZ = ally.goal.z; }
          }
          const tx = ally.stepX, tz = ally.stepZ;
          let sp = 2.55;
          if (ally.task === 'flee') {
            // 공포로 달리다 지치면 느려진다 → 결국 블루에게 따라잡힐 수 있다 (밸런스)
            ally.fleeStamina = Math.max(0, ally.fleeStamina - dt * 0.3);
            sp = 1.95 + ally.fleeStamina * 1.05;
          } else if (ally.task === 'wait') sp = 2.9;
          else if (ally.task === 'wander') sp = 1.55;
          else if (ally.task === 'follow') sp = 2.85;
          const dx = tx - ally.x, dz = tz - ally.z, d = Math.hypot(dx, dz);
          if (d > 0.03) {
            const step = Math.min(d, sp * dt);
            const nx = ally.x + (dx / d) * step, nz = ally.z + (dz / d) * step;
            if (Wd.canStand(nx, nz, 0.2)) { ally.x = nx; ally.z = nz; }
            else if (Wd.canStand(nx, ally.z, 0.2)) ally.x = nx;
            else if (Wd.canStand(ally.x, nz, 0.2)) ally.z = nz;
            else { ally.pathT = 0; ally.stepX = null; ally.stepZ = null; ally.pathStuck = (ally.pathStuck || 0) + 1; }
            ally.a = Math.atan2(dx, -dz);
            ally.moveT += dt;
            if (ally.pathStuck > 3) { ally.pathT = 0; ally.pathStuck = 0; ally.stepX = null; }
          } else { ally.pathT = 0; ally.stepX = null; }
        }
      }
      // 잡담
      ally.chatCd -= dt;
      if (ally.chatCd <= 0) {
        ally.chatCd = U.rand(11, 21);
        if (G.t > 4 && !G.over && Math.random() < 0.5) chatter(ally);
      }
    }
  }

  function chatter(ally) {
    if (G.radio.length && G.t - G.radio[G.radio.length - 1].t < 2.2) return;
    let line;
    if (G.ventChase) line = U.choice(['다리 끝이 보여! 조금만 더!', '뒤 돌아보지 마—!']);
    else if (G.monster.state === 'hunt') line = U.choice(['블루가 이쪽으로 온다! 뛰어!', '조심해, 바로 뒤야!']);
    else if (!G.blueHand) line = U.choice(['보관실에 그랩팩이 있었던 것 같은데?', '파란 손부터 찾자!']);
    else if (!G.securityOpen) line = U.choice(['보안실 문은 색상 코드야. 기차 칸 색 순서를 봐.', '기차 색이 코드래! 빨강·노랑·파랑 순서!']);
    else if (!G.keyTaken) line = U.choice(['동상 손에 열쇠가 매달려 있어! 파란 손으로 낚아채!', '저 거대한 동상… 웃고 있는 것 같지 않아?']);
    else if (!G.powered) line = U.choice(['전원실 기둥 전선을 파란 손으로 감아!', '기둥 세 개야. 전선을 이어!']);
    else if (!G.redHand) line = U.choice(['동상이 사라졌어… 작업실 통로가 열렸어!', '2층 작업실에 빨간 그랩팩이 있어!']);
    else if (!G.make.done) line = U.choice(['색상 코드 순서대로 부품을 이어야 해.', '코드 모니터 색을 봐— 그 순서대로야!']);
    else if (!G.make.leverPulled) line = U.choice(['레버를 당기면 완성된 장난감이 굴러 나와.', '레버는 빨간 손으로 당겨야 해.']);
    else if (!G.scannerDone) line = U.choice(['장난감이 검수 스캐너로 굴러가고 있어.', '저 장난감… 우리를 보고 있는 것 같지 않아?']);
    else if (!G.ventChaseDone) line = U.choice(['환기구가 열렸어… 들어가면 블루가 따라와!', '환기구 다리 끝에 상자가 매달려 있어!']);
    else line = U.choice(['양귀비 꽃… 복도 끝에 유리 케이스가 있어.', '거의 다 왔어.']);
    radio(ally.name, line, 'ai');
  }

  function commandAlly(ally, text) {
    const t = String(text || '').trim();
    const low = t.replace(/\s+/g, ' ');
    let reply = '';
    const setTask = (task, goal) => { ally.task = task; ally.goal = goal || null; ally.pathT = 0; ally.prog = 0; ally.fleeT = 0; };
    if (!ally) return '무슨 일이야?';
    if (!ally.alive) return '…(대답이 없다)';
    if (/(그랩팩|파란|보관실)/.test(low)) {
      reply = G.blueHand ? '그랩팩은 이미 네 손에 있잖아!' : '보관실에 파란 그랩팩이 있어 — 네가 장착해!';
    } else if (/(코드|기차|보안)/.test(low)) {
      if (G.securityOpen) reply = '보안실 문은 이미 열렸어!';
      else reply = `기차 색 순서는 ${G.codeSeq.map((c) => PART_LABEL[c]).join(', ')} — 패널에 그 순서로 쏴!`;
    } else if (/(열쇠|동상)/.test(low)) {
      if (G.keyTaken) reply = '열쇠는 이미 챘어! 전원실로 가자!';
      else if (!G.statueGone) reply = '동상 손에 매달린 열쇠 — 파란 손으로 낚아채!';
      else reply = '동상이 사라졌어… 열쇠는 이미 챘지?';
    } else if (/(전원|회로|기둥|전기)/.test(low)) {
      if (G.powered) reply = '전원은 이미 들어왔어!';
      else if (!G.powerDoorOpen) reply = '전원실 문이 잠겨 있어 — 동상 손의 열쇠가 필요해!';
      else if (assignAllyTask(ally)) reply = ally.task === 'power' ? '전선 감으러 간다! 파란 손으로 잡으면 돼.' : '다른 친구가 벌써 기둥을 잡고 있어!';
      else reply = '기둥 전선은 내가 볼게!';
    } else if (/(빨간|오른손|작업실)/.test(low)) {
      reply = G.redHand ? '빨간 손은 이미 장착했어!' : '2층 작업실에 빨간 그랩팩이 있어 — 동상이 사라져야 통로가 열려!';
    } else if (/(스캐너|환기구)/.test(low)) {
      if (G.scannerDone) reply = '환기구는 이미 열렸어! 들어갈 준비해!';
      else reply = '조립기부터 돌려야 해 — 코드랑 레버를 볼게!';
    } else if (/(조립|장난감|레버|퍼즐|코드|메이크|친구)/.test(low)) {
      if (G.scannerDone) reply = '조립 라인은 이미 다 돌았어! 환기구로 가자!';
      else if (!G.powered) reply = '아직 전원이 없어— 기둥부터 해결하자.';
      else { setTask('make', { x: 24.8, z: 14.9, arrived: false }); reply = G.make.done ? '조립기 레버를 당기러 간다!' : '코드 순서대로 부품을 이어 볼게!'; }
    } else if (/(따라|이쪽|와|붙어)/.test(low)) {
      setTask('follow'); reply = '응, 네 뒤를 따라갈게.';
    } else if (/(도망|숨|피해)/.test(low)) {
      ally.task = 'flee'; ally.fleeT = 4.0; ally.fleeStamina = 1; ally.goal = { x: 22.6, z: 25.0, arrived: false }; ally.pathT = 0;
      reply = '알겠어, 멀리 피해 있을게!';
    } else if (/(어디|위치)/.test(low)) {
      const z = Wd.zoneAt(ally.x, ally.z);
      reply = `${z ? z.name : '복도'} 근처에 있어.`;
    } else if (/(뭐|뭐해|상태|상황|어때)/.test(low)) {
      reply = ally.task === 'power' ? '전선 감는 중이야.' : ally.task === 'make' ? '부품 연결 중!' : ally.task === 'flee' ? '숨어 있는 중이야…' : '주변을 살피고 있어.';
    } else if (/(안녕|하이|ㅎㅇ|반가)/.test(low)) {
      reply = '안녕! 무사히 나가자.';
    } else if (/(무서|무섭|겁)/.test(low)) {
      reply = '나도 무서워… 그래도 네 옆에 있을게.';
    } else {
      const obj = G.obj ? G.obj.text : '탈출 준비';
      reply = `알겠어! 지금은 "${obj}" 쪽을 볼게.`;
    }
    return reply;
  }

  function resolveAllyByName(name) {
    if (!name || name === '전체' || name === '모두' || name === '동료') return null;
    return G.allies.find((a) => a.name === name) || null;
  }

  function handleChatFrom(whoId, whoName, text, targetName) {
    text = String(text || '').trim().slice(0, 90);
    if (!text) return;
    let guestTarget = null;
    if (PT.Net && PT.Net.isHost && targetName) guestTarget = PT.Net.findPlayerByName(targetName);
    if (guestTarget && guestTarget.id !== whoId) {
      PT.Net.sendDirect(whoId, whoName, text, guestTarget);
      if (PT.UI && PT.UI.pushRadio) PT.UI.pushRadio(`${whoName} → ${guestTarget.name} (귓속말)`, text, 'me');
      return;
    }
    let ally = resolveAllyByName(targetName);
    const broadcastAll = !targetName || targetName === '전체' || targetName === '모두';
    if (broadcastAll && !ally && aliveAllies().length) {
      if (/(배터리|전원|회로|기둥|소켓|스캐너|환기구|따라|도망|숨|뭐해|상태|어디|열쇠|동상|코드|기차)/.test(text)) {
        ally = aliveAllies().find((a) => a.task === 'idle' || a.task === 'wander') || aliveAllies()[0];
      }
    }
    if (ally) {
      const reply = commandAlly(ally, text);
      radio(`${whoName} → ${ally.name}`, text, 'me');
      radio(ally.name, reply, 'ai');
    } else {
      radio(whoName, targetName && targetName !== '전체' ? `@${targetName} ${text}` : text, 'me');
    }
  }

  Game.chat = function (text, targetName) {
    text = String(text || '').trim().slice(0, 90);
    if (!text || G.over) return;
    if (G.isGuest && PT.Net) {
      PT.Net.sendEvent({ k: 'chat', name: G.player.name || PT.Net.localName || '친구', text, target: targetName || '' });
      return;
    }
    handleChatFrom('host', G.player.name || '나', text, targetName || '');
  };
  Game.handleChatFrom = handleChatFrom;

  /* ---------------- 목표 ---------------- */
  Game.setObjective = function () {
    const p = G.player;
    let obj;
    const mk = G.make;
    if (!G.blueHand) {
      obj = { text: '그랩팩 보관실에서 파란 그랩팩(왼손) 장착', target: { x: Wd.blueStand.x, z: Wd.blueStand.z, label: '파란 그랩팩' }, step: 'grabpack' };
    } else if (!G.securityOpen) {
      const nxt = G.codeSeq[G.codeIdx];
      const btn = Wd.codeBtns.find((b) => b.id === nxt) || Wd.codeBtns[0];
      obj = { text: `보안실 색상 코드 ${G.codeIdx}/3 — 기차 색 순서대로 파란 손으로 발사`, target: { x: btn.x, z: btn.z, label: '색상 코드 패널' }, step: 'code' };
    } else if (!G.keyTaken) {
      obj = { text: '동상이 내민 손의 전원실 열쇠를 파란 손(L)으로 낚아채기', target: { x: Wd.keyPos.x, z: Wd.keyPos.z, label: '동상 손의 열쇠' }, step: 'key' };
    } else if (!G.powered) {
      obj = { text: `전원실 기둥 전선 감기 (${G.powerCount}/3) — 파란 손으로 전선을 이어`, target: { x: Wd.pillars.find((q) => !G.pillars[q.id]) ? Wd.pillars.find((q) => !G.pillars[q.id]).x : Wd.pillars[0].x, z: Wd.pillars.find((q) => !G.pillars[q.id]) ? Wd.pillars.find((q) => !G.pillars[q.id]).z : Wd.pillars[0].z, label: '전원 기둥' }, step: 'power' };
    } else if (!G.redHand) {
      obj = { text: '동상이 사라진 로비 → 2층 작업실에서 빨간 그랩팩(오른손) 장착', target: { x: Wd.redStand.x, z: Wd.redStand.z, label: '빨간 그랩팩' }, step: 'redhand' };
    } else if (!mk.done) {
      const nxt = mk.seq[mk.idx];
      const pt = Wd.parts.find((q) => q.id === nxt) || Wd.parts[0];
      const handTxt = nxt === 'Y' ? '아무 손' : nxt === 'R' ? '빨간 손' : '파란 손';
      obj = { text: `Make-a-Friend 색상 코드 (${mk.idx}/3) — ${PART_LABEL[nxt]} 단자에 ${handTxt}`, target: { x: pt.x, z: pt.z, label: PART_LABEL[nxt] + ' 부품 단자' }, step: 'parts' };
    } else if (!mk.leverPulled) {
      obj = { text: '조립기 레버를 빨간 손(R)으로 당겨 장난감 찍어내기', target: { x: Wd.makeLever.x, z: Wd.makeLever.z, label: '조립기 레버' }, step: 'makelever' };
    } else if (!G.scannerDone) {
      const toy = mk.toy;
      obj = { text: '컨베이어에서 굴러 나온 완성 장난감을 따라가 — 검수 스캐너로!', target: { x: toy.state === 'roll' ? toy.x : Wd.toyEnd.x, z: toy.state === 'roll' ? toy.z : Wd.toyEnd.z, label: '검수 스캐너' }, step: 'toy' };
    } else if (!G.ventChaseDone) {
      if (G.ventChase && G.ventClimax && !G.crateDropped) {
        obj = { text: '뒤돌아서 빨간 손(R)으로 매달린 상자를 당겨 다리를 무너뜨려라!', target: { x: Wd.dropCrate.x, z: Wd.dropCrate.z, label: '매달린 상자' }, step: 'climax' };
      } else if (G.ventChase) {
        obj = { text: '환기구 통로를 달려 다리 끝까지!', target: { x: 30.6, z: 1.5, label: '다리 끝' }, step: 'vent' };
      } else {
        obj = { text: '환기구 통로로 들어가 블루를 따돌려라', target: { x: Wd.ventEntryPos.x, z: Wd.ventEntryPos.z, label: '환기구 입구' }, step: 'vent' };
      }
    } else if (!G.caseOpened) {
      obj = { text: '양귀비 꽃 복도 끝 — 유리 케이스 속 인형을 열어라', target: { x: Wd.casePos.x, z: Wd.casePos.z, label: '유리 케이스' }, step: 'poppy' };
    } else {
      obj = { text: '챕터 1 클리어 — 양귀비 꽃이 피어난다', target: { x: Wd.casePos.x, z: Wd.casePos.z, label: '유리 케이스' }, step: 'clear' };
    }
    G.obj = obj;
    if (PT.UI && PT.UI.updateObjective) PT.UI.updateObjective(obj);
  };

  /* ---------------- 프레임 ---------------- */
  Game.look = function (dx, dy, sens) {
    if (!G.running || G.paused || G.over) return;
    const p = G.player;
    const s = sens == null ? 1 : sens;
    p.a += dx * 0.0032 * s;
    p.pitch = U.clamp(p.pitch - dy * 0.0026 * s, -0.62, 0.62);
    while (p.a > Math.PI) p.a -= Math.PI * 2;
    while (p.a < -Math.PI) p.a += Math.PI * 2;
  };

  function updatePlayer(dt, inp) {
    const p = G.player;
    if (G.jumpscare > 0) { p.moving = 0; return; }
    inp = inp || {};
    let mx = inp.mx || 0, my = inp.my || 0;
    const len = Math.hypot(mx, my);
    if (len > 1) { mx /= len; my /= len; }
    const diff = G.cfg.difficulty === 'nightmare';
    let speed = diff ? 2.72 : 2.9;
    const wantSprint = !!inp.sprint && !G.exhausted && (Math.abs(mx) + Math.abs(my) > 0.15) && G.stamina > 0;
    if (wantSprint) {
      speed = diff ? 4.55 : 4.78;
      G.stamina = Math.max(0, G.stamina - dt * 15.5);
      G.regenDelay = 0.9;
      if (G.stamina <= 0) G.exhausted = true;
    } else {
      G.regenDelay = Math.max(0, G.regenDelay - dt);
      if (G.regenDelay <= 0) G.stamina = Math.min(100, G.stamina + dt * 11.5);
      if (G.stamina > 20) G.exhausted = false;
    }
    p.sprint = wantSprint;
    const sa = Math.sin(p.a), ca = Math.cos(p.a);
    const dx = ca * mx + sa * my;
    const dz = sa * mx - ca * my;
    const ox = p.x, oz = p.z;
    if (Math.abs(dx) + Math.abs(dz) > 0.01) {
      const nx = p.x + dx * speed * dt;
      if (Wd.canStand(nx, p.z, p.radius)) p.x = nx;
      const nz = p.z + dz * speed * dt;
      if (Wd.canStand(p.x, nz, p.radius)) p.z = nz;
    }
    const moved = Math.hypot(p.x - ox, p.z - oz);
    const movingNow = moved / Math.max(0.0001, dt) > 0.4 ? 1 : 0;
    p.moving = U.lerp(p.moving || 0, movingNow, Math.min(1, dt * 10));
    if (moved > 0.0005) p.bob += moved * 4.6;
    if (moved > 0.002) {
      G.footT -= dt;
      if (G.footT <= 0) {
        G.footT = p.sprint ? 0.27 : 0.43;
        G.stepSide ^= 1;
        A.play('step', p.sprint ? 0.46 : 0.3, (G.stepSide ? 0.94 : 1.04) * (p.sprint ? 1.08 : 1));
      }
    } else G.footT = Math.min(G.footT, 0.08);

    G.breathT -= dt;
    if (G.breathT <= 0) {
      if (p.sprint) { G.breathT = 0.34; A.play('breath', 0.4, U.rand(1.05, 1.22)); }
      else if (G.exhausted || G.regenDelay > 0.35) { G.breathT = 0.46; A.play('breath', 0.44, 0.84); }
      else G.breathT = 0.4;
    }

    if (G.players) {
      if (!G.isGuest) { if (G.players[0]) { G.players[0].x = p.x; G.players[0].z = p.z; G.players[0].a = p.a; } }
      else {
        const meId = PT.Net && PT.Net.clientId;
        const me = G.players.find((pl) => pl.id === meId);
        if (me) { me.x = p.x; me.z = p.z; me.a = p.a; }
      }
    }

    if (G.isGuest) {
      if (G.abyssOpen && U.dist2(p.x, p.z, Wd.casePos.x, Wd.casePos.z) < 2.2 && !G.over && PT.Net) PT.Net.sendAct({ kind: 'escape' });
      return;
    }
    // 환기구 진입
    if (G.ventGateOpen && !G.ventChase && !G.ventChaseDone && p.z <= 6.9 && p.x >= 19.5 && p.x <= 22.5) startVentChase();
    // 유리 케이스 앞에서 자동 클리어 방지: F로만
  }

  function updatePeek(dt) {
    if (G.isGuest) return;
    const pk = G.peek, p = G.player;
    if (G.ventChase || G.over || !G.powered) { if (!pk.forced) pk.active = false; }
    if (pk.active) {
      pk.t += dt;
      const d = U.dist2(p.x, p.z, pk.x, pk.z);
      const dot = Math.cos(U.angDiff(U.angTo(p.x, p.z, pk.x, pk.z), p.a));
      if (dot > 0.9 && d < 16) pk.lookT += dt; else pk.lookT = Math.max(0, pk.lookT - dt * 0.6);
      if (pk.t > pk.dur || d < 3.0 || (!pk.forced && pk.lookT > 0.55)) {
        if (pk.lookT > 0.55 || pk.forced) { A.play('growl', 0.5, 1.08); A.play('vanish', 0.5); G.flickerDip = Math.max(G.flickerDip, 0.2); }
        pk.active = false;
        pk.forced = false;
        pk.cool = U.rand(7, 13);
      }
      return;
    }
    pk.cool -= dt;
    if (pk.cool > 0) return;
    if (G.monster.state === 'hunt' || G.monster.state === 'vent' || G.monster.state === 'catch') { pk.cool = 2.5; return; }
    const narrow = PT.UI && PT.UI.renderer && !PT.UI.renderer.mode3d;
    const minDot = narrow ? 0.82 : 0.62;
    let best = -1, bestScore = -1;
    for (let i = 0; i < Wd.peekSpots.length; i++) {
      const sp = Wd.peekSpots[i];
      if (i === pk.lastSpot) continue;
      const d = U.dist2(p.x, p.z, sp.x, sp.z);
      if (d < 4.2 || d > 17.5) continue;
      if (!Wd.los(p.x, p.z, sp.x, sp.z)) continue;
      const dot = Math.cos(U.angDiff(U.angTo(p.x, p.z, sp.x, sp.z), p.a));
      if (dot < minDot || dot > 0.92) continue;
      const score = dot + (d < 11 ? 0.45 : 0) + Math.random() * 0.45;
      if (score > bestScore) { bestScore = score; best = i; }
    }
    if (best < 0) { pk.cool = 1.1; return; }
    const sp = Wd.peekSpots[best];
    pk.active = true; pk.forced = false; pk.spot = best; pk.lastSpot = best;
    pk.x = sp.x; pk.z = sp.z; pk.t = 0; pk.lookT = 0; pk.dur = U.rand(2.8, 4.4);
    A.play('peek', 0.42);
  }

  function updateGlobal(dt) {
    // 정전 → 복전, 그리고 동상 실종
    if (G.blackout > 0) {
      G.blackout = Math.max(0, G.blackout - dt);
      if (G.blackout === 0 && G.statueGone && !G.statueRadio) {
        G.statueRadio = true;
        radio('무전', '동상이… 사라졌어! 방금까지 거기 있었는데!', 'warn');
        A.play('stinger', 0.6, 1.1);
      }
    }
    if (G.currentFlow > 0) G.currentFlow = Math.max(0, G.currentFlow - dt);
    if (G.crateDropped && G.crateFall < 1) G.crateFall = Math.min(1, G.crateFall + dt * 3.4);
    if (G.crateDropped && !G.bridgeBroken && G.crateFall >= 0.55 && G.monster.state !== 'fall') {
      // 상자가 떨어지며 지지대 파손 → 블루 추락
      const m = G.monster;
      m.state = 'fall'; m.fallT = 0; m.target = null;
      A.play('growl', 1.0, 0.8);
    }
    // 동상 자리, 문 틈으로 빠져나가는 긴 팔
    if (G.statueGone && !G.armDone) {
      const zn = Wd.zoneAt(G.player.x, G.player.z);
      if (zn && zn.id === 'lobby') {
        G.armDone = true;
        const pk = G.peek;
        pk.active = true; pk.forced = true; pk.x = Wd.statueGapPos.x; pk.z = Wd.statueGapPos.z;
        pk.t = 0; pk.lookT = 1; pk.dur = 3.4;
        A.play('peek', 0.6);
        A.play('stinger', 0.5, 1.15);
        G.flickerDip = 0.4;
        radio('무전', '…동상 받침대만 남았어. 방금 문 틈으로 긴 팔이 빠져나갔어!', 'warn');
        say('동상이 사라졌다! 문 틈으로 긴 팔이 스르륵 — 블루가 깨어났다.', 4.0);
      }
    }
    if (G.caseOpened) G.caseT = Math.min(3, G.caseT + dt);
    if (G.monster.state === 'gone' && !G.monsterFell) G.monsterFell = true;
    updateMake(dt);
    updatePeek(dt);
    if (G.flickerDip > 0) G.flickerDip = Math.max(0, G.flickerDip - dt * 1.2);
    G.flicker = (G.ventChase ? 0.86 + Math.sin(G.t * 33) * 0.08 : 0.93 + Math.sin(G.t * 19) * 0.035) - G.flickerDip * (Math.sin(G.t * 47) > 0 ? 1 : 0.2);
    if (Math.random() < dt * (G.ventChase ? 2.2 : 0.35)) G.flicker = Math.max(0.3, G.flicker - 0.25);
    G.flicker = U.clamp(G.flicker, 0.25, 1.08);
    // 위험도
    const m = G.monster, p = G.player;
    let dTarget = 0;
    if (G.ventChase) dTarget = 1;
    else if (m.state === 'hunt') dTarget = U.clamp(1.05 - U.dist2(m.x, m.z, p.x, p.z) / 14, 0.3, 1);
    else if (m.state === 'roam') {
      const dd = U.dist2(m.x, m.z, p.x, p.z);
      if (dd < 9 && Wd.los(m.x, m.z, p.x, p.z)) dTarget = U.clamp(0.65 - dd / 18, 0, 0.55);
    }
    G.danger = U.lerp(G.danger, dTarget, Math.min(1, dt * 4));
    G.shake = Math.max(0, G.shake - dt * 1.9);
    if (G.scareRed > 0) G.scareRed = Math.max(0, G.scareRed - dt * 0.75);
    if (G.msgT > 0) G.msgT -= dt;
    if (G.msgT <= 0 && G.msg && PT.UI && PT.UI.setMsg) { G.msg = ''; PT.UI.setMsg(''); }
    if (G.danger > 0.35 && !G.over) {
      G.heartT -= dt;
      if (G.heartT <= 0) {
        G.heartT = G.ventChase ? 0.4 : U.lerp(1.0, 0.55, G.danger);
        A.play('heartbeat', 0.35 + G.danger * 0.5);
      }
    }
    const chaseMusic = G.ventChase || m.state === 'hunt';
    if (chaseMusic !== G._musicChase) { G._musicChase = chaseMusic; A.bgm(true, chaseMusic); }
    if (G.over && G.jumpscare > 0) {
      G.jumpscare -= dt;
      if (G.jumpscare <= 0 && !G.jumpscareShown) {
        G.jumpscareShown = true; G.jumpscare = 0;
        if (!G.won && PT.UI && PT.UI.showResult) PT.UI.showResult(false, { reason: G.jumpscareReason, t: G.t });
        if (G.won && PT.UI && PT.UI.showResult) PT.UI.showResult(true, { t: G.t });
      }
    }
    // 게스트 다운 회복
    for (const pl of G.players) if (pl.guest && pl.downT > 0) pl.downT = Math.max(0, pl.downT - dt);
    if (PT.Net && PT.Net.isHost && G.abyssOpen) {
      for (const pl of G.players) {
        if (pl.guest && U.dist2(pl.x, pl.z, Wd.casePos.x, Wd.casePos.z) < 2.4) { Game.win(true); break; }
      }
    }
  }

  Game.update = function (dt, inp) {
    if (!G.running) return;
    dt = Math.min(0.05, dt || 0.016);
    G.lastDt = dt;
    G.frame++;
    if (G.paused) return;
    G.t += dt;
    updatePlayer(dt, inp);
    updateHands(dt);
    if (!G.isGuest) {
      updateMonster(dt);
      updateAllies(dt);
      updateGlobal(dt);
      if (PT.Net && PT.Net.snapshotTick) PT.Net.snapshotTick(dt);
    } else {
      if (G.blackout > 0) G.blackout = Math.max(0, G.blackout - dt);
      if (G.crateDropped && G.crateFall < 1) G.crateFall = Math.min(1, G.crateFall + dt * 3.4);
      if (G.peek && G.peek.active) G.peek.t += dt;
      if (G.currentFlow > 0) G.currentFlow = Math.max(0, G.currentFlow - dt);
      if (G.jumpscare > 0) G.jumpscare -= dt;
      if (G.flickerDip > 0) G.flickerDip = Math.max(0, G.flickerDip - dt * 1.2);
      G.flicker = U.clamp(0.93 + Math.sin(G.t * 19) * 0.035 - G.flickerDip * 0.9, 0.25, 1.08);
      G.shake = Math.max(0, G.shake - dt * 1.9);
      G.danger = U.lerp(G.danger, G.ventChase ? 0.95 : (G.monster.state === 'hunt' ? 0.7 : 0), Math.min(1, dt * 4));
      if (G.msgT > 0) G.msgT -= dt;
      if (G.msgT <= 0 && G.msg && PT.UI && PT.UI.setMsg) { G.msg = ''; PT.UI.setMsg(''); }
      if (G.danger > 0.35) { G.heartT -= dt; if (G.heartT <= 0) { G.heartT = G.ventChase ? 0.42 : 0.8; A.play('heartbeat', 0.4 + G.danger * 0.4); } }
      if (PT.Net && PT.Net.posTick) PT.Net.posTick(dt);
      if (G.over && !G.resultShown) {
        if (G.jumpscare > 0) { G.jumpscare -= dt; if (G.jumpscare <= 0) { G.jumpscareShown = true; G.jumpscare = 0; if (PT.UI && PT.UI.showResult) PT.UI.showResult(G.won, { t: G.t }); } }
      }
    }
    G._objT = (G._objT || 0) - dt;
    if (G._objT <= 0) { G._objT = 0.4; Game.setObjective(); }
    if (PT.Net && PT.Net.isGuest && PT.Net.snapshotPoll) PT.Net.snapshotPoll(dt);
  };

  /* ---------------- 멀티 이벤트 ---------------- */
  Game.guestAction = function (id, msg) {
    const pl = G.players.find((p) => p.id === id);
    if (!pl || !msg) return;
    if (msg.kind === 'fire') {
      const vp = { x: pl.x, z: pl.z, a: msg.a || 0, pitch: msg.pitch || 0 };
      const t = findAimTarget(vp);
      if (!t) return;
      if (msg.targetId && t.id !== msg.targetId) return;
      const side = msg.side | 0;
      if (side === 1 && !G.redHand) return;
      if (side === 0 && !G.blueHand) return;
      if (t.side !== side && t.side !== 2) { A.play('wrong', 0.5); return; }
      handLatch(side, t, pl.name);
      Game.setObjective();
      if (PT.Net && PT.Net.isHost) PT.Net.broadcastSnapshot(false);
    } else if (msg.kind === 'interact') {
      if (U.dist2(pl.x, pl.z, Wd.blueStand.x, Wd.blueStand.z) < 2.5) { if (!G.blueHand) pickupBlue(pl.name); }
      else if (U.dist2(pl.x, pl.z, Wd.redStand.x, Wd.redStand.z) < 2.5) { if (!G.redHand && G.blueHand) pickupRed(pl.name); }
      else if (G.abyssOpen && !G.caseOpened && U.dist2(pl.x, pl.z, Wd.casePos.x, Wd.casePos.z) < 2.6) openCase();
      if (PT.Net && PT.Net.isHost) PT.Net.broadcastSnapshot(false);
    } else if (msg.kind === 'escape') {
      if (G.abyssOpen) Game.win(true);
    } else if (msg.kind === 'restart') {
      if (G.over && PT.UI && PT.UI.restartHost) PT.UI.restartHost();
    }
  };

  /* ---------------- 스냅샷 ---------------- */
  Game.makeSnapshot = function () {
    return {
      t: +G.t.toFixed(2),
      blueHand: G.blueHand, redHand: G.redHand,
      codeSeq: G.codeSeq, codeIdx: G.codeIdx, securityOpen: G.securityOpen,
      keyTaken: G.keyTaken, powerDoorOpen: G.powerDoorOpen,
      pillars: G.pillars, powerCount: G.powerCount, powered: G.powered,
      statueGone: G.statueGone, blackout: +G.blackout.toFixed(2),
      make: { seq: G.make.seq, idx: G.make.idx, done: G.make.done, leverPulled: G.make.leverPulled, toy: G.make.toy },
      scannerDone: G.scannerDone, ventGateOpen: G.ventGateOpen,
      ventChase: G.ventChase, ventChaseDone: G.ventChaseDone, ventClimax: G.ventClimax,
      crateDropped: G.crateDropped, crateFall: +G.crateFall.toFixed(2), bridgeBroken: G.bridgeBroken, abyssOpen: G.abyssOpen,
      caseOpened: G.caseOpened,
      peek: G.peek.active ? { x: G.peek.x, z: G.peek.z, t: +G.peek.t.toFixed(2) } : null,
      monster: { x: +G.monster.x.toFixed(2), z: +G.monster.z.toFixed(2), a: +G.monster.a.toFixed(2), y: +(G.monster.y || 0).toFixed(2), state: G.monster.state },
      players: G.players.map((p) => ({ id: p.id, name: p.name, x: +p.x.toFixed(2), z: +p.z.toFixed(2), a: +(p.a || 0).toFixed(2), guest: !!p.guest, downT: +(p.downT || 0).toFixed(1) })),
      allies: G.allies.map((a) => ({ id: a.id, name: a.name, role: a.role, colorIdx: a.colorIdx, x: +a.x.toFixed(2), z: +a.z.toFixed(2), a: +a.a.toFixed(2), alive: a.alive, downA: a.downA || 0, carry: a.carry, task: a.task })),
      radio: G.radio.slice(-7),
      over: G.over, won: G.won,
      stats: G.stats,
      obj: G.obj ? { text: G.obj.text, target: G.obj.target, step: G.obj.step } : null,
    };
  };

  Game.applySnapshot = function (s) {
    if (!s || !G.isGuest) return;
    G.t = s.t != null ? s.t : G.t;
    G.blueHand = !!s.blueHand; G.redHand = !!s.redHand;
    if (G.hands[0]) G.hands[0].unlocked = G.blueHand;
    if (G.hands[1]) G.hands[1].unlocked = G.redHand;
    G.codeSeq = s.codeSeq || G.codeSeq; G.codeIdx = s.codeIdx | 0; G.securityOpen = !!s.securityOpen;
    G.keyTaken = !!s.keyTaken; G.powerDoorOpen = !!s.powerDoorOpen;
    G.pillars = s.pillars || G.pillars; G.powerCount = s.powerCount | 0; G.powered = !!s.powered;
    G.statueGone = !!s.statueGone; G.blackout = s.blackout || 0;
    if (s.make) {
      G.make.seq = s.make.seq || G.make.seq; G.make.idx = s.make.idx || 0;
      G.make.done = !!s.make.done; G.make.leverPulled = !!s.make.leverPulled;
      if (s.make.toy) Object.assign(G.make.toy, s.make.toy);
    }
    G.scannerDone = !!s.scannerDone; G.ventGateOpen = !!s.ventGateOpen;
    G.ventChase = !!s.ventChase; G.ventChaseDone = !!s.ventChaseDone; G.ventClimax = !!s.ventClimax;
    G.crateDropped = !!s.crateDropped; G.crateFall = s.crateFall || 0;
    G.bridgeBroken = !!s.bridgeBroken; G.abyssOpen = !!s.abyssOpen;
    G.caseOpened = !!s.caseOpened;
    if (s.peek) { if (!G.peek.active || G.peek.x !== s.peek.x) { G.peek.active = true; G.peek.x = s.peek.x; G.peek.z = s.peek.z; G.peek.t = s.peek.t || 0; } }
    else G.peek.active = false;
    if (s.monster) { G.monster.x = s.monster.x; G.monster.z = s.monster.z; G.monster.a = s.monster.a; G.monster.y = s.monster.y || 0; G.monster.state = s.monster.state; }
    if (s.obj) G.obj = s.obj;
    Wd.applyState({ securityOpen: G.securityOpen, powerDoorOpen: G.powerDoorOpen, workshopOpen: G.statueGone, assemblyOpen: G.powered, ventGateOpen: G.ventGateOpen, abyssOpen: G.abyssOpen });
    if (s.players) G.players = s.players.map((p) => Object.assign({}, p));
    if (s.allies) {
      const old = {};
      for (const a of G.allies) old[a.id] = a;
      G.allies = s.allies.map((a) => Object.assign(old[a.id] || {}, a));
    }
    if (s.radio && s.radio.length) {
      const last = G.radio[G.radio.length - 1];
      const slast = s.radio[s.radio.length - 1];
      if (!last || !slast || last.t !== slast.t || last.text !== slast.text || G.radio.length !== s.radio.length) {
        G.radio = s.radio.slice();
        if (PT.UI && PT.UI.renderRadio) PT.UI.renderRadio(G.radio);
      }
    }
    if (s.over && !G.over) {
      G.over = true; G.won = !!s.won;
      if (!s.won) { G.jumpscare = 1.2; G.jumpscareShown = false; G.shake = 1.2; A.play('scare', 1.0); A.bgm(false); if (PT.UI && PT.UI.showJumpscare) PT.UI.showJumpscare('caught'); }
      else { G.resultShown = true; A.play('win', 0.8); A.bgm(false); if (PT.UI && PT.UI.showResult) PT.UI.showResult(true, { t: G.t }); }
    } else if (G.over && !s.over) {
      G.over = false; G.won = false; G.jumpscare = 0; G.jumpscareShown = false; G.resultShown = false;
      G.player.x = Wd.spawn.x; G.player.z = Wd.spawn.z; G.player.a = Wd.spawn.a; G.player.pitch = -0.02;
      G.hands.forEach((h) => { h.state = 'idle'; h.t = 0; h.latchedId = null; h.target = null; h.cooldown = 0; });
      if (PT.UI) {
        PT.UI.resultOpen = false; PT.UI.paused = false;
        const r = document.getElementById('result'); if (r) r.classList.add('hidden');
        const j = document.getElementById('jumpscare'); if (j) j.classList.add('hidden');
      }
    }
  };

  /* ---------------- 장면 ---------------- */
  const camObj = { x: 0, y: 1.62, z: 0, a: 0, pitch: 0 };

  Game.buildScene = function () {
    const p = G.player;
    const zone = Wd.zoneAt(p.x, p.z) || Wd.corridorZone;
    let tint = zone.tint.slice();
    let ambient = zone.ambient;
    const bright = G.brightness || 1;
    ambient *= bright;
    const blackoutMul = G.blackout > 0 ? (G.blackout > 1.0 ? 0.06 : 0.06 + 0.94 * (1 - G.blackout / 1.0)) : 1;
    if (G.powered) ambient *= 1.06; else ambient *= 0.94;
    if (G.ventChase) { tint = [1.0, 0.5, 0.48]; ambient = 0.28 * bright; }
    if (zone.id === 'poppy') { tint = [1.0, 0.82, 0.88]; ambient = 0.52 * bright; }
    if (G.over && !G.won) ambient *= 0.8;
    ambient *= blackoutMul;

    const bobA = p.bob || 0;
    const moveK = p.moving || 0;
    const sprintK = p.sprint ? 1.45 : 1;
    const bobY = (Math.sin(bobA * 2) * 0.012 + Math.sin(bobA) * 0.02) * moveK * sprintK;
    const swayX = Math.cos(bobA) * 0.022 * moveK * sprintK;
    const breathY = Math.sin(G.t * (G.exhausted ? 3.6 : 1.5)) * (G.exhausted ? 0.014 : 0.006) * (p.sprint ? 1.6 : 1);
    const sh = G.shake;
    camObj.x = p.x + Math.cos(p.a) * swayX + (Math.random() - 0.5) * sh * 0.06;
    camObj.y = 1.62 + bobY + breathY + (Math.random() - 0.5) * sh * 0.045;
    camObj.z = p.z + Math.sin(p.a) * swayX;
    camObj.a = p.a + (Math.random() - 0.5) * sh * 0.014;
    camObj.pitch = p.pitch + Math.sin(bobA * 2) * 0.0035 * moveK + Math.sin(G.t * 1.5) * 0.0025 + (Math.random() - 0.5) * sh * 0.012;
    const roll = Math.sin(bobA) * 0.009 * moveK * sprintK + (Math.random() - 0.5) * sh * 0.012;
    let fog = [0.009, 0.013, 0.018];
    if (G.ventChase) fog = [0.024, 0.008, 0.008];
    else if (zone.id === 'poppy') fog = [0.016, 0.008, 0.012];
    else if (zone.id === 'power') fog = [0.014, 0.010, 0.006];
    const scene = {
      cam: { x: camObj.x, y: camObj.y, z: camObj.z, a: camObj.a, pitch: camObj.pitch, roll },
      fov: 78, fog, tint, ambient,
      flicker: G.flicker,
      flash: (p.light ? 0.9 : 0) * bright * (G.blackout > 0.95 ? 0.72 : 1),
      lights: [], sprites: [],
      dt: G.lastDt || 0.016,
      t: G.t,
    };

    const lightCands = [];
    const addLight = (x, y, z, r, g, b, rad, i) => {
      const d = U.dist2(camObj.x, camObj.z, x, z);
      if (d > rad + 10) return;
      lightCands.push({ x, y, z, r, g, b, rad, i, d });
    };
    const lampFactor = (G.powered ? 1.28 : 1.0) * blackoutMul;
    for (const l of Wd.lamps) {
      if (U.dist2(camObj.x, camObj.z, l.x, l.z) > 19) continue;
      let inten = l.i * (l.emergency ? 0.82 : lampFactor);
      if (!G.powered && !l.emergency) inten *= 0.5;
      if (!G.powered && l.emergency) inten *= 0.95;
      if (l.flick) {
        const ph = l.x * 3.1 + l.z * 1.7;
        inten *= 0.62 + 0.38 * Math.abs(Math.sin(G.t * 11 + ph)) * (Math.sin(G.t * 2.3 + ph) > -0.86 ? 1 : 0.15);
      }
      inten *= G.flicker * blackoutMul;
      addLight(l.x, 2.65, l.z, l.c[0], l.c[1], l.c[2], l.r, inten * 1.55);
    }
    // 전원 기둥 / 코드 패널 / 장치 발광
    for (const pl of Wd.pillars) {
      const on = G.pillars[pl.id];
      addLight(pl.x, 1.6, pl.z, 0.25, 0.55, 1.0, on ? 6.5 : 3.4, (on ? 0.95 : 0.3) * blackoutMul);
    }
    if (G.blueHand && !G.securityOpen) addLight(Wd.codePanel.x, 1.5, Wd.codePanel.z, 0.4, 0.8, 1.0, 4.0, 0.55 * blackoutMul);
    if (!G.keyTaken && !G.statueGone) addLight(Wd.keyPos.x, 2.2, Wd.keyPos.z, 1.0, 0.85, 0.4, 3.6, 0.6);
    if (G.scannerDone) addLight(Wd.scanner.x, 1.7, Wd.scanner.z, 0.35, 1.0, 0.55, 4.5, 0.65 * blackoutMul);
    if (G.powered && !G.make.done) addLight(24.8, 1.5, 14.1, 1.0, 0.85, 0.45, 4.2, 0.55 * blackoutMul);
    if (G.make.leverPulled && G.make.toy.state === 'roll') addLight(G.make.toy.x, 0.8, G.make.toy.z, 0.5, 0.9, 1.0, 3.4, 0.65);
    if (G.peek && G.peek.active) addLight(G.peek.x, 1.7, G.peek.z, 1.0, 0.14, 0.1, 5.5, 0.85);
    if (G.ventChase) {
      addLight(G.monster.x, 1.5, G.monster.z, 1.0, 0.16, 0.1, 6.5, 0.9);
      if (G.ventClimax && !G.crateDropped) addLight(Wd.dropCrate.x, 2.0, Wd.dropCrate.z, 1.0, 0.55, 0.15, 5.2, 0.6 + Math.sin(G.t * 9) * 0.25);
    }
    if (G.crateDropped && !G.bridgeBroken) addLight(Wd.dropCrate.x, 1.0, Wd.dropCrate.z, 1.0, 0.3, 0.15, 4.5, 0.4);
    if (G.bridgeBroken) addLight(31.6, 0.6, 1.5, 0.55, 0.35, 0.85, 4.5, 0.6);
    if (G.abyssOpen) {
      addLight(Wd.casePos.x, 1.6, Wd.casePos.z, 1.0, 0.55, 0.6, 6.0, 0.85);
      addLight(35.0, 1.8, 2.6, 1.0, 0.5, 0.55, 6.0, 0.55);
    }

    lightCands.sort((a, b) => a.d - b.d);
    scene.lights = lightCands.slice(0, 3);

    const addSprite = (img, x, z, w, h, y0, opts) => {
      const d = U.dist2(camObj.x, camObj.z, x, z);
      if (d > 27) return null;
      if (d < 0.42) return null;
      const s = Object.assign({ img, x, z, w, h, y0: y0 || 0, dist: d, alpha: 1, bright: 0.8 }, opts || {});
      if (d < 1.5) s.alpha *= U.clamp((d - 0.42) / 1.05, 0.15, 1);
      let br = 0.2 + scene.flash * U.clamp(1 - d / 13, 0, 1) * 0.72;
      const ang = U.angTo(camObj.x, camObj.z, x, z);
      if (Math.cos(U.angDiff(ang, camObj.a)) < 0.2) br *= 0.72;
      for (const L of scene.lights) {
        const dl = U.dist2(x, z, L.x, L.z);
        if (dl < L.rad) { const k = 1 - dl / L.rad; br += k * k * (L.i || 0.4) * 0.8 * ((L.r + L.g + L.b) / 3); }
      }
      s.bright = U.clamp((opts && opts.bright != null ? opts.bright : 0.82) * (0.55 + br * 0.65), 0.08, 1.4);
      if (opts && opts.forceBright != null) s.bright = opts.forceBright;
      scene.sprites.push(s);
      return s;
    };

    // 천장등
    for (const l of Wd.lamps) {
      const d = U.dist2(camObj.x, camObj.z, l.x, l.z);
      if (d > 20) continue;
      let inten = l.emergency ? 0.85 : lampFactor;
      if (!G.powered && !l.emergency) inten *= 0.5;
      if (l.flick) { const ph = l.x * 3.1 + l.z * 1.7; inten *= 0.6 + 0.4 * Math.abs(Math.sin(G.t * 11 + ph)) * (Math.sin(G.t * 2.3 + ph) > -0.86 ? 1 : 0.15); }
      addSprite(Art.prop('lamp'), l.x, l.z, 1.45, 0.72, 2.26, { bright: 1.3, forceBright: U.clamp(inten > 0.35 ? 1.15 : 0.4, 0.2, 1.3), alpha: U.clamp(inten * 1.1, 0.18, 0.95) });
    }

    // 프롭
    for (const pr of Wd.props) {
      const d = U.dist2(camObj.x, camObj.z, pr.x, pr.z);
      if (d > 25) continue;
      let imgName = pr.type;
      let y0 = pr.y0 || 0;
      let skip = false;
      if (pr.type === 'statue') {
        if (G.statueGone) imgName = 'pedestal';
      } else if (pr.type === 'statuekey') {
        if (G.keyTaken || G.statueGone) skip = true;
        else imgName = 'statuekey';
      } else if (pr.type === 'handpickup') {
        const hand = pr.hand === 'red' ? 'red' : 'blue';
        const taken = hand === 'red' ? G.redHand : G.blueHand;
        imgName = `handpickup:${hand}:${taken ? 'taken' : 'on'}`;
      } else if (pr.type === 'codepanel') {
        imgName = `codepanel:${G.codeSeq.join('')}:${G.codeIdx}:${G.securityOpen ? 1 : 0}`;
      } else if (pr.type === 'codebtn') {
        const done = G.securityOpen || G.codeSeq.slice(0, G.codeIdx).indexOf(pr.btn) >= 0;
        imgName = `codebtn:${pr.btn}:${done ? 'on' : 'off'}`;
      } else if (pr.type === 'traindisplay') {
        imgName = `traindisplay:${G.codeSeq.join('')}`;
      } else if (pr.type === 'powerpillar') {
        imgName = `powerpillar:${G.pillars[pr.pillarId] ? 'on' : 'off'}`;
      } else if (pr.type === 'ventgate') {
        if (G.ventGateOpen) continue; else imgName = 'ventgate';
      } else if (pr.type === 'scanner') {
        imgName = G.scannerDone ? 'scanner:on' : 'scanner';
      } else if (pr.type === 'part') {
        const lit = G.powered && (G.make.done || G.make.seq.slice(0, G.make.idx).includes(pr.partId));
        imgName = `part:${pr.partId}:${lit ? 'on' : 'off'}`;
      } else if (pr.type === 'codemonitor') {
        imgName = `codemonitor:${G.make.seq.join('')}:${G.make.idx}:${G.make.done ? 1 : 0}`;
      } else if (pr.type === 'makelever') {
        imgName = `makelever:${G.make.leverPulled ? 'on' : G.make.done ? 'ready' : 'off'}`;
      } else if (pr.type === 'dropcrate') {
        if (!G.ventChase && !G.crateDropped) continue;
        const fall = G.crateDropped ? U.clamp(G.crateFall, 0, 1) : 0;
        y0 = 1.5 * (1 - fall);
        if (G.bridgeBroken) y0 = -0.4;
        imgName = 'dropcrate';
      } else if (pr.type === 'bridge') {
        imgName = G.bridgeBroken ? 'bridge:broken' : 'bridge';
      } else if (pr.type === 'casedoll') {
        imgName = G.caseOpened ? 'casedoll:open' : 'casedoll';
      }
      if (skip) continue;
      const img = Art.prop(imgName);
      const size = Art.propSizes[pr.type] || [1, 1];
      const s = pr.s || 1;
      addSprite(img, pr.x, pr.z, size[0] * s, size[1] * s, y0, { bright: 0.86, forceBright: pr.type === 'poppymural' ? 0.72 : null });
    }
    // 완성 장난감
    if (G.make && G.make.toy.state !== 'idle') {
      const toy = G.make.toy;
      if (U.dist2(camObj.x, camObj.z, toy.x, toy.z) < 24) addSprite(Art.prop('toy'), toy.x, toy.z, 0.52, 0.56, toy.y || 0, { forceBright: 1.1, alpha: 1 });
    }
    // 엿보는 블루
    if (G.peek && G.peek.active) addSprite(Art.prop('peek'), G.peek.x, G.peek.z, 1.25, 2.05, 0, { forceBright: 1.0, alpha: 0.96 });

    // 목표 표식
    if (G.obj && G.obj.target && !G.over) {
      const tg = G.obj.target;
      const d = U.dist2(camObj.x, camObj.z, tg.x, tg.z);
      if (d > 2.2 && d < 18) {
        const y0 = Math.min(2.1, (tg.y || 1.0) + 0.55);
        addSprite(Art.prop('beacon'), tg.x, tg.z, 0.4, 0.4, y0, { forceBright: 1.35, alpha: 0.55 + Math.sin(G.t * 3) * 0.2 });
      }
    }

    // 동료 / 플레이어
    for (const a of G.allies) {
      if (!a.alive) {
        const img = Art.allyDown ? Art.allyDown(a.colorIdx || 0) : Art.ally(a.colorIdx || 0);
        addSprite(img, a.downX != null ? a.downX : a.x, a.downZ != null ? a.downZ : a.z, 1.15, 0.6, 0, { bright: 0.6, forceBright: 0.62 });
        continue;
      }
      addSprite(Art.ally(a.colorIdx || 0), a.x, a.z, 0.68, 1.64, 0, { ally: a, bright: 0.88 });
    }
    const selfId = G.isGuest ? (PT.Net && PT.Net.clientId) : 'host';
    for (let i = 0; i < G.players.length; i++) {
      const pl = G.players[i];
      if (pl.id === selfId) continue;
      const img = Art.ally((i + 2) % 6);
      addSprite(img, pl.x, pl.z, 0.68, 1.64, 0, { otherPlayer: pl, bright: 0.9 });
    }

    // 괴물
    const m = G.monster;
    if (m.state !== 'dormant' && m.state !== 'gone') {
      const md = U.dist2(camObj.x, camObj.z, m.x, m.z);
      const losM = Wd.los(camObj.x, camObj.z, m.x, m.z) || md < 1.4;
      if (losM && md < 25) {
        const frame = (m.state === 'hunt' || m.state === 'catch' || m.state === 'fall') ? 1 : (m.state === 'vent' ? (Math.sin(G.t * 12) > 0 ? 1 : 2) : 0);
        const img = Art.monster(frame);
        const s = addSprite(img, m.x, m.z, m.state === 'vent' ? 1.38 : 1.25, 2.95, m.y || 0, {
          monster: m,
          forceBright: (m.state === 'hunt' || m.state === 'fall') ? 1.12 : 0.86,
          bright: 0.95,
        });
        if (s) {
          s.alpha = 1;
          if (G.ventChase && md > 9) s.alpha = 0.65;
          if (m.state === 'fall') s.alpha = U.clamp(1 - m.fallT / 1.6, 0, 1);
        }
      }
    }
    return scene;
  };

  Game.nearbyLabels = function () {
    const out = [];
    const p = G.player;
    for (const a of G.allies) {
      if (!a.alive) continue;
      const d = U.dist2(p.x, p.z, a.x, a.z);
      if (d < 4.8 && Wd.los(p.x, p.z, a.x, a.z)) out.push({ x: a.x, z: a.z, y: 1.78, text: a.name, sub: a.roleName, color: '#9fe6ff', dist: d });
    }
    const selfId = G.isGuest ? (PT.Net && PT.Net.clientId) : 'host';
    for (let i = 0; i < G.players.length; i++) {
      const pl = G.players[i];
      if (pl.id === selfId) continue;
      const d = U.dist2(p.x, p.z, pl.x, pl.z);
      if (d < 5 && Wd.los(p.x, p.z, pl.x, pl.z)) out.push({ x: pl.x, z: pl.z, y: 1.8, text: pl.name, sub: '플레이어', color: '#ffe08a', dist: d });
    }
    return out;
  };
})();
