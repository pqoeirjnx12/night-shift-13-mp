/* 플레이타임 : 블루 핸드 — 게임 코어 */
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

  Game.DEFAULTS = { aiCount: 3, difficulty: 'normal', mode: 'solo', room: '', playerName: '나' };

  function makeHand(side) {
    return { side, state: 'idle', t: 0, dur: 0.1, cooldown: 0, latchedId: null, target: null, good: false, wrong: false, holdT: 0, autoRelease: 0, optimistic: false };
  }

  Game.start = function (cfg) {
    cfg = Object.assign({}, Game.DEFAULTS, cfg || {});
    const guest = !!(cfg.mode === 'join' && PT.Net && PT.Net.connected && !PT.Net.isHost);
    Wd.applyState({ ventGateOpen: false, ventDoorClosed: false, exitOpen: false });
    Object.assign(G, {
      cfg,
      isGuest: guest,
      running: true,
      paused: false,
      over: false,
      won: false,
      resultShown: false,
      t: 0,
      powered: false,
      circuits: { A: { blue: false, red: false, done: false, aiProg: 0 }, B: { blue: false, red: false, done: false, aiProg: 0 } },
      battery: { state: 'world', holder: null },
      socketDone: false,
      scannerDone: false,
      // ---- v3: Make-a-Friend 색상 코드 퍼즐 · 완성 장난감 · 동상 실종 · 엿보기 · 환기구 클라이맥스 ----
      make: {
        seq: U.shuffle(['B', 'Y', 'R']), idx: 0, done: false, wrongT: 0, hitT: 0,
        leverPulled: false, leverT: 0,
        toy: { state: 'idle', x: 0, z: 0, y: 0, seg: 0, t: 0, rollT: 0 },
      },
      statueGone: false, blackout: 0, _statueRadio: false,
      peek: { active: false, spot: -1, lastSpot: -1, x: 0, z: 0, t: 0, dur: 3, lookT: 0, cool: U.rand(5.5, 9) },
      ventClimax: false, crateDropped: false, crateFall: 0, ventStepT: 0,
      breathT: 0, currentFlow: 0,
      ventGateOpen: false,
      ventEntered: false,
      ventChase: false,
      ventChaseDone: false,
      ventDoorClosed: false,
      leverPulled: false,
      exitOpen: false,
      player: {
        x: Wd.spawn.x, z: Wd.spawn.z, a: Wd.spawn.a, pitch: -0.02, radius: 0.27,
        bob: 0, moving: 0, sprint: false, light: true, name: cfg.playerName || '나',
      },
      players: [{ id: 'host', name: cfg.playerName || '나', x: Wd.spawn.x, z: Wd.spawn.z, a: Wd.spawn.a, guest: false }],
      hands: [makeHand(0), makeHand(1)],
      monster: {
        x: 17.6, z: 24.6, a: Math.PI * 0.5, state: 'dormant', goal: null, pathT: 0,
        lastSeen: null, huntT: 0, loseT: 0, roarT: 0, growlT: 0, wakeT: 0, frames: 0, anim: 0, wpT: 0,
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
      stats: { circuits: 0, battery: 0, chases: 0, escapes: 0 },
    });
    G.player.name = cfg.playerName || '나';
    G.players[0].name = G.player.name;
    setupAllies(guest ? 0 : cfg.aiCount);
    if (PT.UI && PT.UI.reset) PT.UI.reset();
    radio('안내 방송', '플레이타임 장난감 공장. 폐쇄된 지 30년이 지났습니다.', 'sys');
    radio('안내 방송', '전원을 복구하고 탈출 셔터를 여세요. …그리고 블루에게 들키지 마세요.', 'sys');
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
      // 플레이어 시야를 가리지 않도록 2.6m 이상 떨어진 빈 자리에 배치
      let x = 0, z = 0, ok = false;
      for (let t = 0; t < 16 && !ok; t++) {
        const rx = U.rand(16.8, 29.4), rz = U.rand(22.6, 34.4);
        if (!Wd.canStand(rx, rz, 0.3)) continue;
        if (U.dist2(rx, rz, Wd.spawn.x, Wd.spawn.z) < 2.6) continue;
        if (G.allies.some((a) => U.dist2(a.x, a.z, rx, rz) < 1.1)) continue;
        x = rx; z = rz; ok = true;
      }
      if (!ok) {
        const sp = Wd.allySpawns[i % Wd.allySpawns.length];
        x = sp[0]; z = sp[1];
        if (!Wd.canStand(x, z, 0.28)) { x = Wd.spawn.x + U.rand(-2, 2); z = Wd.spawn.z - U.rand(0, 2.2); }
      }
      const role = ALLY_ROLES[i % ALLY_ROLES.length];
      G.allies.push({
        id: 'a' + i, name: ALLY_NAMES[i % ALLY_NAMES.length], role: role.id, roleName: role.name,
        colorIdx: i % 6, x, z, a: 0, hx: x, hz: z, alive: true,
        task: 'idle', goal: null, pathT: U.rand(0, 0.3), thinkT: U.rand(0, 0.5),
        prog: 0, fleeT: 0, carry: false, chatCd: U.rand(4, 14), wanderCd: U.rand(1, 5), followT: 0,
        moveT: 0, speedCur: 0, targetPole: null, hide: false,
      });
    }
  }
  Game.setupAllies = setupAllies;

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
    if (hand.state === 'hold' && hand.latchedId) {
      releaseHand(side, true);
      return;
    }
    const target = findAimTarget(p);
    const good = !!(target && (target.side === side || target.side === 2));
    hand.state = 'shoot';
    hand.t = 0;
    hand.dur = good ? 0.085 : 0.11;
    hand.good = good;
    hand.wrong = !!(target && !good);
    hand.target = target ? { id: target.id, kind: target.kind || 'pole', x: target.x, z: target.z, y: target.y, side: target.side, pair: target.pair, name: target.name, anySide: target.side === 2, partId: target.partId } : null;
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
    const kind = target.kind || 'pole';
    if (kind === 'pole') {
      const c = G.circuits[target.pair];
      if (!c || c.done) return;
      c[side === 0 ? 'blue' : 'red'] = true;
      A.play('zap', 0.62);
      A.play('grab_hold', 0.75);
      A.play('arc', 0.32, 1.05);
      G.shake = Math.max(G.shake, 0.28);
      if (c.blue && c.red) completeCircuit(target.pair, name);
      else {
        const other = side === 0 ? '빨간 손(R)으로 빨간 기둥' : '파란 손(L)으로 파란 기둥';
        A.play('current', 0.4);
        say(`기둥 ${target.pair}에 전류가 흐른다 — ${other}을 잡아!`, 2.6);
      }
    } else if (kind === 'part') {
      return makeHitPart(target.partId || target.id, side, name);
    } else if (kind === 'makelever') {
      if (G.make.leverPulled) return true;
      if (!G.make.done) { A.play('wrong', 0.7); say('색상 코드를 먼저 맞춰야 레버가 움직인다!', 2.4); return false; }
      pullMakeLever(name);
      return true;
    } else if (kind === 'dropcrate') {
      if (G.crateDropped) return true;
      dropCrate(name);
      return true;
    } else if (kind === 'scanner') {
      if (!G.powered) { A.play('wrong', 0.7); say('스캐너에 전원이 없다 — 회로 2개를 먼저 연결해!', 2.4); return false; }
      if (!G.socketDone) { A.play('wrong', 0.7); say('배터리 셀이 꽂히지 않았다 — 조립실 소켓에 장착해!', 2.6); return false; }
      if (G.scannerDone) return true;
      G.scannerDone = true;
      G.ventGateOpen = true;
      Wd.setBarrier('ventGate', false);
      A.play('zap', 0.8); A.play('shutter', 0.65);
      G.shake = Math.max(G.shake, 0.55);
      radio('안내 방송', '환기구 잠금 해제. …통로 안쪽에서 무언가 움직입니다.', 'warn');
      say('환기구가 열렸다! 들어가면 블루가 쫓아온다 — 달려!', 3.0);
      return true;
    } else if (kind === 'lever') {
      if (G.exitOpen) return true;
      G.leverPulled = true;
      G.exitOpen = true;
      Wd.setBarrier('exitShutter', false);
      A.play('lever', 0.9); A.play('shutter', 0.95);
      G.shake = Math.max(G.shake, 0.7);
      radio('안내 방송', '비상 셔터 개방. 출구는 저 앞입니다.', 'good');
      say('탈출 셔터가 열렸다! 밖으로 나가!', 3.0);
      return true;
    }
    return true;
  }

  /* ---------------- Make-a-Friend: 색상 코드 퍼즐 ---------------- */
  const PART_LABEL = { R: '빨간', Y: '노란', B: '파란' };
  const PART_HAND = { R: '빨간 손(R)', B: '파란 손(L)', Y: '아무 손(L/R)' };
  Game.partInfo = { label: PART_LABEL, hand: PART_HAND };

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
        radio('안내 방송', `색상 코드 일치${who} — 조립기 가동 준비 완료. 기계 레버를 당기세요.`, 'good');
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
    radio('안내 방송', `색상 코드 일치${who} — 조립기 가동 준비 완료. 기계 레버를 당기세요.`, 'good');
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
    // 프레스가 장난감을 찍어내고 컨베이어에서 완성품이 굴러 나온다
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
      // 굴러가는 소리
      G.toySndT = (G.toySndT || 0) - dt;
      if (G.toySndT <= 0) { G.toySndT = 0.17; A.play('toyroll', 0.3, U.rand(0.92, 1.1)); }
      const speed = 2.65;
      let remain = speed * dt;
      while (remain > 0 && toy.seg < Wd.toyPath.length - 1) {
        const a = toy.seg === 0 ? [toy.x, toy.z] : Wd.toyPath[toy.seg];
        const b = Wd.toyPath[toy.seg + 1];
        const dx = b[0] - toy.x, dz = b[1] - toy.z;
        const d = Math.hypot(dx, dz);
        if (d <= remain || d < 0.001) {
          toy.x = b[0]; toy.z = b[1]; toy.seg++; remain -= d;
        } else {
          toy.x += (dx / d) * remain; toy.z += (dz / d) * remain; remain = 0;
        }
      }
      // 컨베이어 벨트 위에서는 높게, 내려가면 바닥으로
      toy.y = toy.x > 26.6 && toy.z > 16.4 ? 0.72 : Math.max(0.02, 0.72 - (17.05 - Math.min(toy.z, 17.05)) * 1.6);
      if (toy.seg >= Wd.toyPath.length - 1) arriveToyAtScanner();
    }
  }


  function completeCircuit(pair, byName) {
    const c = G.circuits[pair];
    if (!c || c.done) return;
    c.done = true; c.blue = true; c.red = true; c.aiProg = 1;
    G.stats.circuits++;
    A.play('zap', 0.9);
    G.shake = Math.max(G.shake, 0.45);
    G.flickerDip = 0.35;
    const who = byName && byName !== (G.player.name || '나') ? ` (${byName})` : '';
    radio('안내 방송', `회로 ${pair} 연결 완료${who} — 전력이 흐릅니다.`, 'good');
    // 연결된 손 자동 해제
    for (const h of G.hands) {
      if (h.latchedId && h.target && h.target.kind === 'pole' && h.target.pair === pair) h.autoRelease = 0.9;
    }
    if (G.circuits.A.done && G.circuits.B.done && !G.powered) {
      G.powered = true;
      A.play('socket', 0.85);
      A.play('alarm', 0.55, 0.85);
      A.play('powerdown', 0.8);
      A.play('poweron', 0.7, 0.82);
      G.shake = Math.max(G.shake, 1.0);
      G.flickerDip = 0.5;
      G.currentFlow = 1.6;
      // [고증] 전원 복구 순간 정전과 함께 로비 중앙 동상(블루)이 사라진다
      G.blackout = 1.7;
      G.statueGone = true;
      G._statueRadio = false;
      radio('안내 방송', '주 전원 복구. 잠시 전구가 나갑니다…', 'info');
      say('공장 전원이 들어왔다! …어둠 속에서 무언가 깨어났다.', 3.4);
      provokeMonster('power');
    }
    Game.setObjective();
  }

  function releaseHand(side, silent) {
    const hand = G.hands[side];
    if (!hand) return;
    if (hand.state === 'hold' && hand.latchedId) {
      const t = hand.target;
      if (t && t.kind === 'pole' && G.circuits[t.pair] && !G.circuits[t.pair].done) {
        G.circuits[t.pair][side === 0 ? 'blue' : 'red'] = false;
      }
    }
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
              else if (hand.target.kind !== 'pole') hand.autoRelease = 0.55;
            } else {
              hand.autoRelease = hand.target.kind === 'pole' ? 0 : 0.55;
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
          if (d > 9.6) releaseHand(hand.side, false);
          else if (hand.autoRelease > 0 && hand.holdT >= hand.autoRelease) releaseHand(hand.side, true);
          else if (t.kind === 'pole' && G.circuits[t.pair] && G.circuits[t.pair].done && hand.holdT > 0.9) releaseHand(hand.side, true);
          // [고증] 전원 기둥을 잡고 있는 동안 전류가 흐르고스파크가 튀는 소리
          if (t.kind === 'pole') {
            hand.crackleT = (hand.crackleT == null ? 0.2 : hand.crackleT) - dt;
            if (hand.crackleT <= 0) {
              hand.crackleT = U.rand(0.22, 0.46);
              A.play('arc', 0.24, U.rand(0.9, 1.25));
            }
          }
        }
      } else if (hand.state === 'retract') {
        hand.t += dt;
        if (hand.t >= 0.14) hand.state = 'idle';
      }
    }
  }

  // 현재 조준 방향에서 가장 가까운 상호작용 대상 찾기
  function listTargets() {
    const arr = [];
    for (const pole of Wd.poles) {
      if (G.circuits[pole.pair] && G.circuits[pole.pair].done) continue;
      arr.push({ id: pole.id, kind: 'pole', side: pole.side, pair: pole.pair, x: pole.x, z: pole.z, y: pole.y, name: pole.name, range: pole.range });
    }
    // Make-a-Friend: 색상 코드 부품 단자 · 조립기 레버
    if (G.powered && G.socketDone && !G.make.done) {
      for (const pt of Wd.parts) {
        arr.push({ id: 'part_' + pt.id, kind: 'part', side: pt.side, partId: pt.id, x: pt.x, z: pt.z, y: pt.y, name: pt.name, range: pt.range });
      }
    }
    if (G.powered && G.socketDone && G.make.done && !G.make.leverPulled) {
      arr.push({ id: 'makelever', kind: 'makelever', side: 1, x: Wd.makeLever.x, z: Wd.makeLever.z, y: Wd.makeLever.y, name: Wd.makeLever.name, range: Wd.makeLever.range });
    }
    // 환기구 추격 클라이맥스: 천장에 매달린 철제 상자
    if (G.ventChase && G.ventClimax && !G.crateDropped) {
      arr.push({ id: 'dropcrate', kind: 'dropcrate', side: 1, x: Wd.dropCrate.x, z: Wd.dropCrate.z, y: Wd.dropCrate.y, name: '매달린 철제 상자', range: 8.8 });
    }
    if (!G.leverPulled) arr.push({ id: 'lever', kind: 'lever', side: 1, x: Wd.lever.x, z: Wd.lever.z, y: Wd.lever.y, name: '비상 레버', range: Wd.lever.range });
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
      if (dot < 0.952) continue;
      if (!Wd.los(p.x, p.z, t.x, t.z, true)) continue;
      const score = dot - d3 * 0.0035;
      if (score > bestScore) { bestScore = score; best = t; }
    }
    return best;
  }
  Game.aimTarget = function () { return findAimTarget(G.player); };
  Game.listTargets = listTargets;

  /* ---------------- 상호작용 ---------------- */
  Game.getPrompt = function () {
    if (!G.running || G.over || G.paused) return null;
    const p = G.player;
    if (G.battery.state === 'world' && U.dist2(p.x, p.z, Wd.batteryPos.x, Wd.batteryPos.z) < 2.05) return { text: '배터리 셀 줍기', key: 'F', act: 'battery' };
    if (U.dist2(p.x, p.z, Wd.socketPos.x, Wd.socketPos.z) < 2.15) {
      if (G.battery.state === 'carried') return { text: '배터리 셀 소켓에 장착', key: 'F', act: 'socket' };
      if (!G.socketDone && G.battery.state !== 'socket') return { text: '배터리 셀이 필요하다', key: 'F', act: 'no' };
      if (G.socketDone) return { text: '배터리 장착 완료', key: 'F', act: 'no' };
    }
    // 조준 중인 그랩팩 대상 안내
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
    if (G.battery.state === 'world' && U.dist2(p.x, p.z, Wd.batteryPos.x, Wd.batteryPos.z) < 2.05) {
      if (G.isGuest && PT.Net) { PT.Net.sendAct({ kind: 'interact' }); A.play('pickup', 0.7); return; }
      G.battery.state = 'carried';
      G.battery.holder = 'player';
      E_batteryPicked(p.name);
      return;
    }
    if (U.dist2(p.x, p.z, Wd.socketPos.x, Wd.socketPos.z) < 2.15) {
      if (G.socketDone) { say('배터리는 이미 장착되어 있다.', 2.0); return; }
      if (G.battery.state === 'carried') {
        if (G.isGuest && PT.Net) { PT.Net.sendAct({ kind: 'interact' }); A.play('socket', 0.7); return; }
        insertBattery(p.name);
      } else if (G.battery.state === 'ally') {
        say('동료가 배터리를 옮기고 있다 — 잠시만 기다려!', 2.2);
      } else if (G.battery.state === 'world') {
        say('배터리 셀이 없다 — 컨베이어 창고에서 찾아!', 2.2);
      }
    } else {
      // 근처에 상호작용 대상이 없으면 조준 중인 그랩팩 장치를 발사
      const t = findAimTarget(p);
      if (t) Game.fireHand(t.side);
    }
  };

  function E_batteryPicked(byName) {
    A.play('pickup', 0.85);
    A.play('battery', 0.55);
    say('배터리 셀 획득! 조립실 소켓에 장착하자.', 2.8);
    radio('안내 방송', `${byName || G.player.name} 배터리 셀 확보.`, 'good');
    Game.setObjective();
  }

  function insertBattery(byName) {
    if (G.socketDone) return;
    G.battery.state = 'socket';
    G.battery.holder = null;
    G.socketDone = true;
    G.stats.battery++;
    A.play('socket', 0.9);
    A.play('zap', 0.4, 1.2);
    G.shake = Math.max(G.shake, 0.32);
    const who = byName && byName !== G.player.name ? ` (${byName})` : '';
    say('배터리 장착 완료! 설비가 깨어난다.', 2.8);
    radio('안내 방송', `배터리 셀 장착 완료${who}. 조립 라인 가동.`, 'good');
    if (G.allies.length && G.allies.some((a) => a.carry)) G.allies.forEach((a) => { if (a.carry) { a.carry = false; if (a.task === 'socket') { a.task = 'idle'; a.goal = null; } } });
    Game.setObjective();
  }

  /* ---------------- 괴물 AI ---------------- */
  function provokeMonster(reason) {
    if (G.paused || G.over || G.isGuest) return;
    const m = G.monster, p = G.player;
    if (G.ventChase) return;
    if (m.state === 'dormant') m.state = 'roam';
    if (m.state === 'vent') return;
    const wasHunt = m.state === 'hunt';
    m.state = 'hunt';
    m.huntT = 0; m.loseT = 0; m.pathT = 0;
    m.lastSeen = { x: p.x, z: p.z };
    m.goal = null;
    G.flickerDip = 0.45;
    G.shake = Math.max(G.shake, 0.42);
    A.play('growl', 0.95, G.cfg.difficulty === 'nightmare' ? 0.88 : 1);
    if (!wasHunt) {
      const lines = {
        power: '웅—! 전원이 들어오자 블루가 고개를 돌렸다!',
        seen: '블루가 너를 봤다! 도망쳐!',
        noise: '발소리를 들었다! 블루가 쫓아온다!',
        close: '거기야! 블루가 바로 뒤에 있어!',
      };
      radio(G.allies.length ? G.allies[Math.floor(Math.random() * G.allies.length)].name : '무전', lines[reason] || '블루가 움직인다!', 'warn');
      if (reason !== 'power') say('블루가 널 발견했다! 달려!', 2.4);
    }
  }
  Game.provokeMonster = provokeMonster;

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
    const m = G.monster, p = G.player;
    if (G.over) return;
    m.anim += dt;
    if (m.growlT > 0) m.growlT -= dt;
    if (G.ventChase) { updateVentMonster(dt); return; }
    const diff = G.cfg.difficulty === 'nightmare';
    const totalPlayers = Math.max(1, (G.players ? G.players.length : 1) + (G.allies ? G.allies.length : 0));
    const crowd = Math.min(1, (totalPlayers - 1) / 29);
    if (m.state === 'dormant') {
      if (G.t > Math.max(2, (diff ? 5 : 8) - crowd * 3.5)) {
        m.state = 'roam'; m.goal = null; m.wpT = 0;
        G.flickerDip = 0.5;
        A.play('growl', 0.55, 0.9);
        radio('무전', '…로비 쪽에서 발소리가 들린다. 블루가 돌아다니고 있어.', 'info');
      }
      return;
    }
    const pd = U.dist2(m.x, m.z, p.x, p.z);
    if (m.state === 'roam') {
      // 순찰
      m.pathT -= dt; m.wpT -= dt;
      if (G.ventChaseDone && p.x > 32.5) { /* 탈출구 안에서는 안전 */ }
      if (!m.goal || m.wpT <= 0) {
        const spots = Wd.patrolSpots;
        let wp = spots[Math.floor(Math.random() * spots.length)];
        if (G.ventChaseDone && p.x > 32) {
          // 탈출구 밖에서만 배회
          wp = spots[Math.floor(Math.random() * 9)];
        }
        m.goal = { x: wp[0], z: wp[1] }; m.wpT = U.rand(7, 12); m.pathT = 0;
      }
      if (m.pathT <= 0) {
        m.pathT = 0.22;
        const st = Wd.stepToward(m.x, m.z, m.goal.x, m.goal.z, 0.8);
        if (st) m.goal = { x: st.x, z: st.z, arrived: st.arrived };
      }
      if (m.goal) {
        const mv = moveEntity(m, m.goal.x, m.goal.z, diff ? 2.0 : 1.7, dt);
        if (mv < 0.002) m.pathT = 0;
      }
      // 플레이어 발견/시선/소리
      const los = Wd.los(m.x, m.z, p.x, p.z);
      if (los && pd < (diff ? 10.5 : 8.8)) {
        const shown = G.player.light !== false;
        if (shown || pd < 5) {
          // 플레이어가 괴물을 응시하면 추격
          const angMon = U.angTo(p.x, p.z, m.x, m.z);
          const dot = Math.cos(U.angDiff(angMon, p.a));
          if (dot > 0.955 && pd < (diff ? 14 : 12)) {
            G.stareT += dt;
            if (G.stareT > (diff ? 0.6 : 0.9)) { G.stareT = 0; provokeMonster('seen'); return; }
          } else G.stareT = Math.max(0, G.stareT - dt * 0.7);
          if (pd < 3.4) { provokeMonster('close'); return; }
        }
      } else G.stareT = Math.max(0, G.stareT - dt);
      if (p.sprint && p.moving > 0.5 && pd < 7.0 && Wd.los(m.x, m.z, p.x, p.z)) { provokeMonster('noise'); return; }
      if (m.growlT <= 0 && pd < 13) { m.growlT = U.rand(3.2, 5.5); A.play('growl', U.clamp(0.5 - pd * 0.025, 0.12, 0.4), 0.86); }
    } else if (m.state === 'hunt') {
      m.huntT += dt;
      m.pathT -= dt;
      const los = Wd.los(m.x, m.z, p.x, p.z) && pd < 20;
      if (los) { m.lastSeen = { x: p.x, z: p.z }; m.loseT = 0; } else m.loseT += dt;
      const speed = (diff ? 3.42 : 2.95) + crowd * 0.32;
      if (pd < 1.05 && los) { triggerJumpscare('caught'); return; }
      if (m.pathT <= 0) {
        m.pathT = 0.18;
        const tgt = m.lastSeen || { x: p.x, z: p.z };
        if (pd < 2.0 && los) m.goal = { x: p.x, z: p.z, arrived: true };
        else {
          const st = Wd.stepToward(m.x, m.z, tgt.x, tgt.z, 0.8);
          if (st) m.goal = { x: st.x, z: st.z, arrived: st.arrived };
        }
      }
      if (m.goal) {
        const mv = moveEntity(m, m.goal.x, m.goal.z, speed, dt);
        if (mv < 0.002) m.pathT = 0;
      }
      if (m.loseT > (diff ? 6.2 : 4.6) && pd > 5.5) {
        m.state = 'roam'; m.goal = null; m.wpT = 0; m.pathT = 0; G.stareT = 0;
        radio(G.allies.length ? G.allies[Math.floor(Math.random() * G.allies.length)].name : '무전', '블루가 시야에서 사라졌어… 아직 방심은 금물이야.', 'info');
      }
      if (m.growlT <= 0 && pd < 15) { m.growlT = U.rand(1.6, 2.8); A.play('growl', U.clamp(0.62 - pd * 0.02, 0.16, 0.55), 0.9); }
    }
  }

  function updateVentMonster(dt) {
    const m = G.monster, p = G.player;
    const diff = G.cfg.difficulty === 'nightmare';
    const totalPlayers = Math.max(1, (G.players ? G.players.length : 1) + (G.allies ? G.allies.length : 0));
    const crowd = Math.min(1, (totalPlayers - 1) / 29);
    const climax = !!G.ventClimax && !G.crateDropped;
    // 클라이맥스에서는 블루가 천천히 다가오며 압박한다 (상자로 막을 시간을 주지만 방심하면 잡힌다)
    const speed = climax
      ? (diff ? 1.72 : 1.48)
      : Math.min(diff ? 4.26 : 3.78, (diff ? 4.02 : 3.42) + crowd * 0.2);
    m.pathT -= dt;
    const pd = U.dist2(m.x, m.z, p.x, p.z);
    if (pd < 0.98) { triggerJumpscare('vent'); return; }
    if (m.pathT <= 0) {
      m.pathT = 0.1;
      const st = Wd.stepToward(m.x, m.z, p.x, p.z, 0.7);
      if (st) m.goal = { x: st.x, z: st.z };
    }
    if (m.goal) {
      const dx = m.goal.x - m.x, dz = m.goal.z - m.z, d = Math.hypot(dx, dz);
      if (d > 0.01) {
        const step = Math.min(d, speed * dt);
        // 벽 통과 방지: 통로 폭 2칸 안에서 이동
        m.x += (dx / d) * step; m.z += (dz / d) * step;
        m.a = Math.atan2(dx, -dz);
      }
    }
    // [고증] 뒤에서 쿵쿵 울리는 발소리 + 화면 진동
    G.ventStepT -= dt;
    if (G.ventStepT <= 0) {
      G.ventStepT = climax ? 0.5 : U.clamp(0.2 + pd * 0.035, 0.24, 0.5);
      A.play('ventstep', U.clamp(0.92 - pd * 0.045, 0.32, 0.95), U.rand(0.88, 1.06));
      G.shake = Math.max(G.shake, U.clamp(0.42 - pd * 0.03, 0.08, 0.4));
    }
    if (m.growlT <= 0) { m.growlT = climax ? 0.6 : 0.85; A.play('growl', 0.85, 0.92); }
    // 환기구 끝에 다다르면 클라이맥스 시작 (철제 상자를 떨어뜨려 블루를 막아야 한다)
    if (!G.ventClimax && p.x >= 33.0 && p.z >= 4.6 && p.z <= 10.6) { startVentClimax(); }
  }

  function startVentClimax() {
    if (G.ventClimax || G.crateDropped) return;
    G.ventClimax = true;
    G.shake = Math.max(G.shake, 0.85);
    G.flickerDip = 0.5;
    A.play('stinger', 0.85);
    A.play('alarm', 0.7, 0.8);
    A.play('ventstep', 0.9, 0.8);
    radio('무전', '환기구 끝이야! 위에 매달린 철제 상자 — 돌아서서 빨간 손으로 당겨 떨어뜨려!', 'warn');
    say('뒤돌아서 빨간 손(R)으로 매달린 철제 상자를 당겨!', 3.4);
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
    const m = G.monster;
    // 블루는 상자에 길이 막힌다
    G.ventChase = false;
    G.ventChaseDone = true;
    G.ventDoorClosed = true;
    Wd.setBarrier('ventDoor', true);
    m.state = 'roam'; m.goal = null; m.pathT = 0; m.wpT = 0; m.huntT = 0; m.loseT = 0;
    m.x = 23.0; m.z = 29.0; m.a = Math.PI;
    A.play('growl', 0.7, 0.78);
    radio('안내 방송', '철제 상자가 통로를 막았습니다. …블루가 상자 뒤에서 울부짖습니다.', 'info');
    say('굉음과 함께 철제 상자가 떨어졌다! 블루가 막혔다 — 비상 레버를 당겨!', 3.4);
    Game.setObjective();
  }
  Game.dropCrate = dropCrate;

  function startVentChase() {
    if (G.ventChase || G.ventChaseDone || G.over) return;
    G.ventEntered = true;
    G.ventChase = true;
    G.ventClimax = false;
    G.crateDropped = false;
    G.crateFall = 0;
    G.stats.chases++;
    const m = G.monster;
    m.state = 'vent';
    m.x = 20.5; m.z = 12.6; m.a = 0; m.goal = null; m.pathT = 0; m.growlT = 0;
    G.stareT = 0;
    G.ventStepT = 0.2;
    G.shake = Math.max(G.shake, 0.9);
    G.flickerDip = 0.55;
    A.play('growl', 1.0, 0.86);
    A.play('alarm', 0.65, 1.0);
    A.play('ventstep', 0.8, 0.9);
    radio('무전', '환기구 안이야! 블루가 뒤에서 쫓아온다 — 달려!', 'warn');
    say('뒤에서 블루가 쫓아온다! 달려서 탈출해!', 3.0);
    Game.setObjective();
  }
  Game.startVentChase = startVentChase;

  function endVentChase() {
    if (!G.ventChase) return;
    G.ventChase = false;
    G.ventChaseDone = true;
    G.ventDoorClosed = true;
    Wd.setBarrier('ventDoor', true);
    const m = G.monster;
    m.state = 'roam'; m.goal = null; m.pathT = 0; m.wpT = 0; m.huntT = 0; m.loseT = 0;
    // 탈출구 밖 본관으로 이동시켜 탈출구 안을 안전하게
    m.x = 23.0; m.z = 29.0; m.a = Math.PI;
    G.shake = Math.max(G.shake, 0.7);
    A.play('shutter', 0.85);
    A.play('growl', 0.7, 0.85);
    radio('안내 방송', '환기구 차단문 폐쇄. …블루가 문을 긁고 있습니다.', 'info');
    say('철제 문이 쾅 닫혔다! 이제 높은 레버를 당겨 셔터를 열자.', 3.2);
    Game.setObjective();
  }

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

  Game.win = function () {
    if (G.over) return;
    G.over = true; G.won = true; G.resultShown = false;
    G.stats.escapes++;
    G.shake = 0;
    A.play('win', 0.9);
    A.bgm(false, false);
    radio('안내 방송', '탈출 성공. …잘 가, 친구야.', 'good');
    if (PT.UI && PT.UI.showResult) PT.UI.showResult(true, { t: G.t });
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
    if (ally.carry || ally.task === 'battery' || ally.task === 'socket') return false;
    if (G.ventChase || G.ventChaseDone) return false;
    const count = (t) => G.allies.filter((a) => a.task === t).length;
    // 1) 배터리 줍기
    if (G.battery.state === 'world' && !G.socketDone && count('battery') === 0 && count('socket') === 0) {
      ally.task = 'battery'; ally.prog = 0; ally.goal = { x: Wd.batteryPos.x, z: Wd.batteryPos.z - 1.15, arrived: false }; ally.pathT = 0;
      return true;
    }
    // 2) 전원 회로
    if (!G.powered) {
      for (const pair of ['A', 'B']) {
        if (G.circuits[pair].done) continue;
        const assigned = G.allies.filter((a) => a.task === 'power' && a.targetPole && a.targetPole.pair === pair);
        if (assigned.length < 2) {
          const pole = Wd.poles.find((p) => p.pair === pair && !(assigned.some((a) => a.targetPole && a.targetPole.side === p.side)));
          if (pole) {
            ally.task = 'power'; ally.targetPole = pole; ally.prog = 0;
            const lx = pair === 'A' ? 7.0 : 38.1, lz = pair === 'A' ? 25.8 : 26.0;
            ally.goal = { x: lx + U.rand(-0.3, 0.3), z: lz + U.rand(-0.2, 0.2), arrived: false }; ally.pathT = 0;
            return true;
          }
        }
      }
    }
    // 3) Make-a-Friend 조립 (색상 코드 → 기계 레버 → 장난감) 
    if (G.powered && G.socketDone && !G.ventChaseDone && !G.scannerDone && count('make') === 0) {
      ally.task = 'make'; ally.prog = 0; ally.goal = { x: 24.8, z: 15.3, arrived: false }; ally.pathT = 0;
      return true;
    }
    return false;
  }

  function allyThink(ally, dt) {
    if (G.ventChase || G.ventChaseDone || (G.player.x > 32 && G.ventChaseDone)) {
      // 환기구/탈출구 구간: 동료들은 조립실 근처에서 대기
      if (ally.task !== 'wait') { ally.task = 'wait'; ally.goal = { x: 22.6 + U.rand(-1.2, 1.2), z: 17.6 + U.rand(-1.2, 1.2), arrived: false }; ally.pathT = 0; }
      return;
    }
    const m = G.monster;
    const md = U.dist2(ally.x, ally.z, m.x, m.z);
    if (ally.fleeT > 0) { ally.fleeT -= dt; if (ally.fleeT > 0) { ally.task = 'flee'; return; } }
    if ((m.state === 'hunt' || m.state === 'vent') && md < 13) {
      if (ally.task !== 'flee') {
        ally.task = 'flee'; ally.fleeT = U.rand(2.2, 3.6); ally.goal = null; ally.pathT = 0;
        // 괴물에서 가장 먼 순찰 지점으로
        let best = null, bd = -1;
        for (const sp of Wd.patrolSpots) {
          const d = U.dist2(sp[0], sp[1], m.x, m.z);
          if (d > bd) { bd = d; best = sp; }
        }
        if (best) ally.goal = { x: best[0], z: best[1], arrived: false };
        if (ally.chatCd < 1.2) { ally.chatCd = 5; radio(ally.name, U.choice(['으악— 블루다! 뛰어!', '이쪽으로 오지 마!', '살려줘—!']), 'warn'); }
      }
      return;
    } else if (ally.task === 'flee') { ally.task = 'idle'; ally.goal = null; }

    // 완료된 작업 정리
    if (ally.task === 'battery' && G.battery.state !== 'world') { ally.task = 'idle'; ally.goal = null; }
    if (ally.task === 'power' && (!G.circuits[ally.targetPole ? ally.targetPole.pair : 'A'] || G.circuits[ally.targetPole ? ally.targetPole.pair : 'A'].done)) { ally.task = 'idle'; ally.goal = null; ally.targetPole = null; }
    if (ally.task === 'scanner' && G.scannerDone) { ally.task = 'idle'; ally.goal = null; }
    if (ally.task === 'make' && G.scannerDone) { ally.task = 'idle'; ally.goal = null; }

    if (ally.task === 'idle' || ally.task === 'follow') {
      if (assignAllyTask(ally)) return;
      if (ally.task === 'idle') {
        if (G.allies.length <= 1) { ally.task = 'follow'; ally.followT = 0; }
        else {
          // 자유 수색: 가끔 새 목적지로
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
        // 플레이어 뒤쪽 2.2m 지점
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
      ally.thinkT -= dt;
      if (ally.thinkT <= 0) { ally.thinkT = U.rand(0.45, 0.85); allyThink(ally, 0.7); }
      // 진행형 작업
      if (ally.task === 'battery' && G.battery.state === 'world') {
        const d = U.dist2(ally.x, ally.z, Wd.batteryPos.x, Wd.batteryPos.z);
        ally.goal = { x: Wd.batteryPos.x, z: Wd.batteryPos.z - 1.05, arrived: false };
        if (d < 1.7) {
          ally.prog += dt;
          if (ally.prog >= 1.3) {
            G.battery.state = 'ally'; G.battery.holder = ally.id; ally.carry = true; ally.task = 'socket'; ally.prog = 0;
            ally.goal = { x: Wd.socketPos.x, z: Wd.socketPos.z + 0.8, arrived: false }; ally.pathT = 0; ally.stepX = null; ally.stepZ = null;
            A.play('pickup', 0.55);
            radio(ally.name, '배터리 셀 확보! 조립실 소켓으로 옮길게.', 'ai');
            Game.setObjective();
          }
        }
      } else if (ally.task === 'socket' && ally.carry && G.battery.holder === ally.id) {
        const d = U.dist2(ally.x, ally.z, Wd.socketPos.x, Wd.socketPos.z);
        ally.goal = { x: Wd.socketPos.x, z: Wd.socketPos.z + 0.8, arrived: false };
        if (d < 2.15) {
          ally.prog += dt;
          if (ally.prog >= 1.7) { ally.carry = false; ally.task = 'idle'; ally.goal = null; ally.stepX = null; ally.stepZ = null; insertBattery(ally.name); }
        }
      } else if (ally.task === 'power' && ally.targetPole) {
        const pair = ally.targetPole.pair;
        const c = G.circuits[pair];
        if (!c.done) {
          if (pair === 'A') ally.goal = { x: 7.0, z: 25.9, arrived: false }; else ally.goal = { x: 38.1, z: 26.1, arrived: false };
          const d = U.dist2(ally.x, ally.z, ally.goal.x, ally.goal.z);
          if (d < 2.4) {
            const helpers = G.allies.filter((a) => a.task === 'power' && a.targetPole && a.targetPole.pair === pair).length;
            c.aiProg = Math.min(1, c.aiProg + dt * 0.9 * (0.034 + 0.012 * Math.min(2, helpers - 1)));
            if (Math.random() < dt * 2.4) A.play('zap', 0.25);
            if (c.aiProg >= 1 && !c.done) {
              c.blue = true; c.red = true;
              completeCircuit(pair, ally.name);
              ally.task = 'idle'; ally.goal = null; ally.targetPole = null;
            }
          }
        }
      } else if (ally.task === 'make' && !G.scannerDone) {
        ally.goal = { x: 24.8, z: 15.3, arrived: false };
        const d = U.dist2(ally.x, ally.z, Wd.makeLever.x, Wd.makeLever.z);
        if (d < 3.3 && G.powered && G.socketDone) {
          ally.prog += dt;
          if (Math.random() < dt * 2.2) A.play('zap', 0.24);
          if (ally.prog >= 1.3) {
            ally.prog = 0;
            if (!G.make.done) { completeMakeParts(ally.name); }
            else if (!G.make.leverPulled) { pullMakeLever(ally.name); }
            if (G.make.leverPulled) { ally.task = 'idle'; ally.goal = null; }
          }
        }
      } else if (ally.task === 'scanner' && !G.scannerDone) {
        ally.goal = { x: 22.6, z: 10.8, arrived: false };
        const d = U.dist2(ally.x, ally.z, Wd.scanner.x, Wd.scanner.z);
        if (d < 2.2 && G.powered && G.socketDone) {
          ally.prog += dt;
          if (Math.random() < dt * 3) A.play('zap', 0.28);
          if (ally.prog >= 1.6) {
            G.scannerDone = true; G.ventGateOpen = true;
            Wd.setBarrier('ventGate', false);
            A.play('zap', 0.75); A.play('shutter', 0.55);
            radio(ally.name, '환기구 스캐너 열었다! 들어가면 블루가 달려들 거야!', 'warn');
            ally.task = 'idle'; ally.goal = null;
            Game.setObjective();
          }
        }
      }
      // 이동 (항상 BFS 다음 칸을 따라가 장애물·모서리에 막히지 않게)
      if (ally.stun > 0) { ally.stun -= dt; continue; }
      if (ally.goal) {
        ally.pathT -= dt;
        const distG = U.dist2(ally.x, ally.z, ally.goal.x, ally.goal.z);
        const arriveR = (ally.task === 'socket' || ally.task === 'battery' || ally.task === 'scanner') ? 0.55 : 0.9;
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
          if (ally.task === 'flee') sp = 3.8;
          else if (ally.task === 'wait') sp = 2.9;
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
            if (ally.pathStuck > 3) { ally.goal = ally.goal; ally.pathT = 0; ally.pathStuck = 0; ally.stepX = null; ally.pathT = 0; }
          } else { ally.pathT = 0; ally.stepX = null; }
        }
      }
      // 잡담
      ally.chatCd -= dt;
      if (ally.chatCd <= 0) {
        ally.chatCd = U.rand(9, 19);
        if (G.t > 4 && !G.over && Math.random() < 0.55) chatter(ally);
      }
    }
  }

  function chatter(ally) {
    if (G.radio.length && G.t - G.radio[G.radio.length - 1].t < 2.2) return;
    let line;
    if (G.ventChase) line = U.choice(['환기구 끝이 보여! 조금만 더!', '뒤 돌아보지 마—!']);
    else if (G.monster.state === 'hunt') line = U.choice(['블루가 이쪽으로 온다! 숨거나 뛰어!', '총소리 같은 건 없어— 그냥 뛰어!', '조심해, 바로 뒤야!']);
    else if (G.ventChaseDone) line = U.choice(['쉿— 문 밖에서 긁는 소리가 들려…', '어서 셔터 열자!']);
    else if (ally.task === 'battery') line = U.choice(['창고에서 배터리 셀 찾는 중이야.', '컨베이어 벨트 위에 뭔가 반짝인다!']);
    else if (ally.task === 'socket') line = '배터리 옮기는 중— 조립실까지 조금만!';
    else if (ally.task === 'power') line = U.choice(['전원 기둥에 파란 손, 빨간 손을 맞춰 잡아야 해.', '회로가 아직 살아 있진 않아… 조심해.']);
    else if (ally.task === 'make') line = U.choice(['색상 코드 순서대로 부품을 이어야 해.', '코드 모니터 색을 봐— 그 순서대로야!', '레버를 당기면 완성된 장난감이 굴러 나와.']);
    else if (ally.task === 'scanner') line = '스캐너 쪽을 살피는 중이야.';
    else if (!G.powered) line = U.choice(['전원이 다 꺼져 있어. 어둡다…', '전원실 기둥부터 연결하자.']);
    else if (!G.socketDone) line = U.choice(['배터리 셀을 소켓에 꽂아야 조립 라인이 돌아가.', '조립실 프레스가 아직 멈춰 있어.']);
    else if (!G.make.done) line = U.choice(['조립실 코드 모니터 — 색 순서를 맞춰야 해.', '빨간 손·파란 손을 코드에 맞춰 쏴!']);
    else if (!G.make.leverPulled) line = U.choice(['기계 레버를 당기면 장난감이 나와!', '레버는 빨간 손으로 당겨야 해.']);
    else if (!G.scannerDone) line = U.choice(['장난감이 검수 스캐너로 굴러가고 있어.', '저 장난감… 우리를 보고 있는 것 같지 않아?']);
    else line = U.choice(['이 공장… 30년 전에도 애들이 여기서 놀았대.', '블루는 소리와 시선을 따라와. 조심해.', '저 동상은 대체 어디로 간 거야…?']);
    radio(ally.name, line, 'ai');
  }

  // 라디오/채팅 명령 처리
  function commandAlly(ally, text) {
    const t = String(text || '').trim();
    const low = t.replace(/\s+/g, ' ');
    let reply = '';
    const setTask = (task, goal) => { ally.task = task; ally.goal = goal || null; ally.pathT = 0; ally.prog = 0; ally.fleeT = 0; };
    if (!ally) return '무슨 일이야?';
    if (/(배터리|셀)/.test(low)) {
      if (G.battery.state === 'world') { setTask('battery', { x: Wd.batteryPos.x, z: Wd.batteryPos.z - 1.05, arrived: false }); reply = '알겠어, 배터리 셀 찾으러 창고로 간다!'; }
      else if (G.battery.state === 'carried') reply = '배터리는 네가 들고 있잖아— 조립실 소켓에 꽂아!';
      else reply = '배터리는 이미 처리됐어!';
    } else if (/(전원|회로|기둥|전기)/.test(low)) {
      if (G.powered) reply = '전원은 이미 들어왔어!';
      else { ally.task = 'idle'; ally.goal = null; assignAllyTask(ally); reply = ally.task === 'power' ? '전원 회로 연결하러 간다! 파란손·빨간손 맞춰서 잡을게.' : '다른 친구가 벌써 회로를 잡고 있어!'; }
    } else if (/(소켓|장착|꽂)/.test(low)) {
      if (G.socketDone) reply = '소켓은 이미 장착됐어.';
      else if (G.battery.state === 'carried') reply = '네가 가진 배터리를 조립실 소켓에 꽂아 줘!';
      else if (G.battery.state === 'world') { setTask('battery', { x: Wd.batteryPos.x, z: Wd.batteryPos.z - 1.05, arrived: false }); reply = '배터리를 먼저 가져와서 꽂을게!'; }
      else reply = '배터리 옮기는 중이야!';
    } else if (/(스캐너|환기구)/.test(low)) {
      if (G.scannerDone) reply = '환기구는 이미 열렸어! 들어갈 준비해!';
      else if (!G.powered || !G.socketDone) reply = '아직 전원이나 배터리가 부족해— 먼저 회로랑 소켓을 해결하자.';
      else { setTask('make', { x: 24.8, z: 15.3, arrived: false }); reply = '조립기부터 돌려야 해 — 코드랑 레버를 내가 볼게!'; }
    } else if (/(조립|장난감|레버|퍼즐|코드|메이크|친구)/.test(low)) {
      if (G.scannerDone) reply = '조립 라인은 이미 다 돌았어! 환기구로 가자!';
      else if (!G.powered || !G.socketDone) reply = '아직 전원이나 배터리가 부족해— 먼저 회로랑 소켓을 해결하자.';
      else { setTask('make', { x: 24.8, z: 15.3, arrived: false }); reply = G.make.done ? '조립기 레버를 당기러 간다!' : '코드 모니터 보고 부품을 순서대로 이어 볼게!'; }
    } else if (/(따라|이쪽|와|붙어)/.test(low)) {
      setTask('follow'); reply = '응, 네 뒤를 따라갈게.';
    } else if (/(도망|숨|피해|숨바꼭질)/.test(low)) {
      ally.task = 'flee'; ally.fleeT = 3.5; ally.goal = { x: 37.8, z: 27.6, arrived: false }; ally.pathT = 0; reply = '알겠어, 멀리 피해 있을게!';
    } else if (/(어디|위치)/.test(low)) {
      const z = Wd.zoneAt(ally.x, ally.z);
      reply = `${z ? z.name : '복도'} 근처에 있어.`;
    } else if (/(뭐|뭐해|상태|상황|어때)/.test(low)) {
      reply = ally.task === 'power' ? '전원 회로 연결 중이야.' : ally.task === 'battery' ? '배터리 찾는 중!' : ally.task === 'socket' ? '소켓으로 이동 중이야.' : ally.task === 'scanner' ? '스캐너 여는 중이야.' : ally.task === 'flee' ? '숨어 있는 중이야…' : '주변을 살피고 있어.';
    } else if (/(안녕|하이|ㅎㅇ|반가)/.test(low)) {
      reply = '안녕! 무사히 나가자.';
    } else if (/(무서|무섭|겁)/.test(low)) {
      reply = '나도 무서워… 그래도 네 옆에 있을게.';
    } else {
      const obj = G.obj ? G.obj.text : '탈출 준비';
      reply = `알겠어! 지금은 "${obj}" 쪽을 살피고 있을게.`;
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
    const isMe = whoId === 'host';
    // 접속한 다른 플레이어에게 1:1 무전
    let guestTarget = null;
    if (PT.Net && PT.Net.isHost && targetName) guestTarget = PT.Net.findPlayerByName(targetName);
    if (guestTarget && guestTarget.id !== whoId) {
      PT.Net.sendDirect(whoId, whoName, text, guestTarget);
      if (PT.UI && PT.UI.pushRadio) PT.UI.pushRadio(`${whoName} → ${guestTarget.name} (귓속말)`, text, 'me');
      return;
    }
    let ally = resolveAllyByName(targetName);
    let broadcastAll = !targetName || targetName === '전체' || targetName === '모두';
    if (broadcastAll && !ally && G.allies.length) {
      // 명령 키워드가 있으면 동료 한 명이 응답
      if (/(배터리|전원|회로|기둥|소켓|스캐너|환기구|따라|도망|숨|뭐해|상태|어디)/.test(text)) {
        ally = G.allies.find((a) => a.task === 'idle' || a.task === 'wander') || G.allies[0];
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
    if (!text || del_hack()) return;
    if (G.isGuest && PT.Net) {
      PT.Net.sendEvent({ k: 'chat', name: G.player.name || PT.Net.localName || '친구', text, target: targetName || '' });
      return;
    }
    handleChatFrom('host', G.player.name || '나', text, targetName || '');
  };
  Game.handleChatFrom = handleChatFrom;

  function del_hack() { return G.over; }

  /* ---------------- 목표 ---------------- */
  Game.setObjective = function () {
    const p = G.player;
    let obj;
    const mk = G.make;
    if (G.battery.state === 'world') {
      obj = { text: '컨베이어 창고에서 배터리 셀 줍기', target: { x: Wd.batteryPos.x, z: Wd.batteryPos.z, label: '배터리 셀' }, step: 'battery' };
    } else if (!G.powered) {
      const done = (G.circuits.A.done ? 1 : 0) + (G.circuits.B.done ? 1 : 0);
      let best = null, bd = 1e9;
      for (const pole of Wd.poles) {
        if (G.circuits[pole.pair].done) continue;
        if (G.circuits[pole.pair][pole.side === 0 ? 'blue' : 'red']) continue;
        const d = U.dist2(p.x, p.z, pole.x, pole.z);
        if (d < bd) { bd = d; best = pole; }
      }
      if (!best) best = Wd.poles[0];
      obj = { text: `그랩팩으로 전원 회로 연결 (${done}/2) — 파란손→파란기둥, 빨간손→빨간기둥`, target: { x: best.x, z: best.z, label: best.room + ' 기둥 ' + best.pair }, step: 'power' };
    } else if (!G.socketDone) {
      obj = { text: '장난감 조립실 소켓에 배터리 셀 장착', target: { x: Wd.socketPos.x, z: Wd.socketPos.z, label: '배터리 소켓' }, step: 'socket' };
    } else if (!mk.done) {
      const nxt = mk.seq[mk.idx];
      const pt = Wd.parts.find((q) => q.id === nxt) || Wd.parts[0];
      const handTxt = nxt === 'Y' ? '아무 손' : nxt === 'R' ? '빨간 손' : '파란 손';
      obj = { text: `Make-a-Friend 색상 코드 (${mk.idx}/3) — 코드 순서대로 ${PART_LABEL[nxt]} 단자에 ${handTxt}`, target: { x: pt.x, z: pt.z, label: PART_LABEL[nxt] + ' 부품 단자' }, step: 'parts' };
    } else if (!mk.leverPulled) {
      obj = { text: '조립기 레버를 빨간 손(R)으로 당겨 장난감 찍어내기', target: { x: Wd.makeLever.x, z: Wd.makeLever.z, label: '조립기 레버' }, step: 'makelever' };
    } else if (!G.scannerDone) {
      const toy = mk.toy;
      obj = { text: '컨베이어에서 굴러 나온 완성 장난감을 따라가 — 검수 스캐너로!', target: { x: toy.state === 'roll' ? toy.x : Wd.toyEnd.x, z: toy.state === 'roll' ? toy.z : Wd.toyEnd.z, label: '검수 스캐너' }, step: 'toy' };
    } else if (!G.ventChaseDone) {
      if (G.ventChase && G.ventClimax && !G.crateDropped) {
        obj = { text: '뒤돌아서 빨간 손(R)으로 매달린 철제 상자를 당겨 블루를 막아라!', target: { x: Wd.dropCrate.x, z: Wd.dropCrate.z, label: '매달린 철제 상자' }, step: 'climax' };
      } else {
        obj = G.ventChase
          ? { text: '환기구 통로 끝까지 달려서 도망쳐!', target: { x: 33.6, z: 6.5, label: '환기구 출구' }, step: 'vent' }
          : { text: '환기구 통로로 들어가 탈출구로 향하기', target: { x: Wd.ventEntryPos.x, z: Wd.ventEntryPos.z, label: '환기구 입구' }, step: 'vent' };
      }
    } else if (!G.leverPulled || !G.exitOpen) {
      obj = { text: '높은 비상 레버를 빨간 손으로 당겨 셔터 열기', target: { x: Wd.lever.x, z: Wd.lever.z, label: '비상 레버' }, step: 'lever' };
    } else {
      obj = { text: '열린 셔터 밖으로 탈출!', target: { x: Wd.winPos.x, z: Wd.winPos.z, label: '출구' }, step: 'exit' };
    }
    G.obj = obj;
    if (PT.UI && PT.UI.updateObjective) PT.UI.updateObjective(obj);
  };

  /* ---------------- 프레임 업데이트 ---------------- */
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
      if (G.stamina <= 0) { G.exhausted = true; }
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
    // 발소리
    if (moved > 0.002) {
      G.footT -= dt;
      if (G.footT <= 0) {
        G.footT = p.sprint ? 0.27 : 0.43;
        G.stepSide ^= 1;
        A.play('step', p.sprint ? 0.46 : 0.3, (G.stepSide ? 0.94 : 1.04) * (p.sprint ? 1.08 : 1));
      }
    } else G.footT = Math.min(G.footT, 0.08);

    // 달리기 · 탈진 호흡 소리
    G.breathT -= dt;
    if (G.breathT <= 0) {
      if (p.sprint) { G.breathT = 0.34; A.play('breath', 0.4, U.rand(1.05, 1.22)); }
      else if (G.exhausted || G.regenDelay > 0.35) { G.breathT = 0.46; A.play('breath', 0.44, 0.84); }
      else G.breathT = 0.4;
    }

    // 플레이어 위치를 멀티 목록에도 반영 (호스트는 0번, 게스트는 자기 id)
    if (G.players) {
      if (!G.isGuest) { if (G.players[0]) { G.players[0].x = p.x; G.players[0].z = p.z; G.players[0].a = p.a; } }
      else {
        const meId = PT.Net && PT.Net.clientId;
        const me = G.players.find((pl) => pl.id === meId);
        if (me) { me.x = p.x; me.z = p.z; me.a = p.a; }
      }
    }

    if (G.isGuest) {
      // 게스트: 출구 도달 시 호스트에게 알림
      if (G.exitOpen && p.x >= 44.0 && p.z >= 9.5 && p.z <= 12.5 && !G.over && PT.Net) {
        PT.Net.sendAct({ kind: 'escape' });
      }
      return;
    }
    // 환기구 진입 감지
    if (G.ventGateOpen && !G.ventChase && !G.ventChaseDone && p.z < 8.02 && p.x >= 19.4 && p.x <= 22.4) startVentChase();
    // 탈출 감지
    if (G.exitOpen && p.x >= 43.9 && p.z >= 9.5 && p.z <= 12.5) Game.win();
  }

  function updatePeek(dt) {
    if (G.isGuest) return;
    const pk = G.peek, p = G.player;
    if (G.ventChase || G.over || !G.powered) { pk.active = false; return; }
    if (pk.active) {
      pk.t += dt;
      const d = U.dist2(p.x, p.z, pk.x, pk.z);
      const dot = Math.cos(U.angDiff(U.angTo(p.x, p.z, pk.x, pk.z), p.a));
      if (dot > 0.9 && d < 16) pk.lookT += dt; else pk.lookT = Math.max(0, pk.lookT - dt * 0.6);
      if (pk.lookT > 0.55 || pk.t > pk.dur || d < 3.0) {
        if (pk.lookT > 0.55) { A.play('growl', 0.5, 1.08); A.play('vanish', 0.5); G.flickerDip = Math.max(G.flickerDip, 0.2); }
        pk.active = false;
        pk.cool = U.rand(7, 13);
      }
      return;
    }
    pk.cool -= dt;
    if (pk.cool > 0) return;
    if (G.monster.state === 'hunt' || G.monster.state === 'vent') { pk.cool = 2.5; return; }
    // 2D 폴백은 시야가 좁아서 눈에 띄는 위치(더 정면에 가깝게)에서만 엿보인다
    const narrow = PT.UI && PT.UI.renderer && !PT.UI.renderer.mode3d;
    const minDot = narrow ? 0.82 : 0.62;
    let best = -1, bestScore = -1;
    for (let i = 0; i < Wd.peekSpots.length; i++) {
      const sp = Wd.peekSpots[i];
      if (i === pk.lastSpot) continue;
      const d = U.dist2(p.x, p.z, sp.x, sp.z);
      if (d < 5.2 || d > 17.5) continue;
      if (!Wd.los(p.x, p.z, sp.x, sp.z)) continue;
      const dot = Math.cos(U.angDiff(U.angTo(p.x, p.z, sp.x, sp.z), p.a));
      // 시야 가장자리 쪽에 슬쩍 — 정면으로 똑바로 쳐다보고 있으면 안 나온다
      if (dot < minDot || dot > 0.92) continue;
      const score = dot + (d < 11 ? 0.45 : 0) + Math.random() * 0.45;
      if (score > bestScore) { bestScore = score; best = i; }
    }
    if (best < 0) { pk.cool = 1.1; return; }
    const sp = Wd.peekSpots[best];
    pk.active = true; pk.spot = best; pk.lastSpot = best;
    pk.x = sp.x; pk.z = sp.z; pk.t = 0; pk.lookT = 0; pk.dur = U.rand(2.8, 4.4);
    A.play('peek', 0.42);
  }

  function updateGlobal(dt) {
    // [고증] 동상 실종 순간의 정전 → 서서히 복전
    if (G.blackout > 0) {
      G.blackout = Math.max(0, G.blackout - dt);
      if (G.blackout === 0 && G.statueGone && !G._statueRadio) {
        G._statueRadio = true;
        radio('무전', '동상이… 사라졌어! 방금까지 거기 있었는데!', 'warn');
        A.play('stinger', 0.6, 1.1);
      }
    }
    if (G.currentFlow > 0) G.currentFlow = Math.max(0, G.currentFlow - dt);
    if (G.crateDropped && G.crateFall < 1) G.crateFall = Math.min(1, G.crateFall + dt * 3.4);
    updateMake(dt);
    updatePeek(dt);
    // 깜빡임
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
    if (G.msgT > 0) G.msgT -= dt;
    if (G.msgT <= 0 && G.msg && PT.UI && PT.UI.setMsg) { G.msg = ''; PT.UI.setMsg(''); }
    // 심장박동
    if (G.danger > 0.35 && !G.over) {
      G.heartT -= dt;
      if (G.heartT <= 0) {
        G.heartT = G.ventChase ? 0.4 : U.lerp(1.0, 0.55, G.danger);
        A.play('heartbeat', 0.35 + G.danger * 0.5);
      }
    }
    // BGM 추격 전환
    const chaseMusic = G.ventChase || m.state === 'hunt';
    if (chaseMusic !== G._musicChase) {
      G._musicChase = chaseMusic;
      A.bgm(true, chaseMusic);
    }
    // 게임오버 점프스케어 타이머
    if (G.over && G.jumpscare > 0) {
      G.jumpscare -= dt;
      if (G.jumpscare <= 0 && !G.jumpscareShown) {
        G.jumpscareShown = true; G.jumpscare = 0;
        if (!G.won && PT.UI && PT.UI.showResult) PT.UI.showResult(false, { reason: G.jumpscareReason, t: G.t });
        if (G.won && PT.UI && PT.UI.showResult) PT.UI.showResult(true, { t: G.t });
      }
    }
    // 게스트 탈출 확인
    if (PT.Net && PT.Net.isHost && G.exitOpen) {
      for (const pl of G.players) {
        if (pl.guest && pl.x >= 44.0 && pl.z >= 9.5 && pl.z <= 12.5) { Game.win(); break; }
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
      // 게스트도 타이머/연출 흐름 유지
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
    // 목표 문구가 단계에 따라 바뀌므로 주기적으로 갱신
    G._objT = (G._objT || 0) - dt;
    if (G._objT <= 0) { G._objT = 0.4; Game.setObjective(); }
    if (PT.Net && PT.Net.isGuest && PT.Net.snapshotPoll) PT.Net.snapshotPoll(dt);
  };

  /* ---------------- 멀티 이벤트 (게스트 요청 처리) ---------------- */
  Game.guestAction = function (id, msg) {
    const pl = G.players.find((p) => p.id === id);
    if (!pl || !msg) return;
    if (msg.kind === 'fire') {
      const vp = { x: pl.x, z: pl.z, a: msg.a || 0, pitch: msg.pitch || 0 };
      const t = findAimTarget(vp);
      if (!t) return;
      if (msg.targetId && t.id !== msg.targetId) return;
      const side = msg.side | 0;
      if (t.side !== side && t.side !== 2) { A.play('wrong', 0.5); return; }
      const ok = handLatch(side, t, pl.name);
      if (ok !== false && t.kind !== 'pole' && t.kind !== 'part' && t.kind !== 'makelever' && t.kind !== 'dropcrate' && t.kind !== 'scanner' && t.kind !== 'lever') return;
      Game.setObjective();
      if (PT.Net && PT.Net.isHost) PT.Net.broadcastSnapshot(false);
    } else if (msg.kind === 'interact') {
      const d1 = U.dist2(pl.x, pl.z, Wd.batteryPos.x, Wd.batteryPos.z);
      const d2 = U.dist2(pl.x, pl.z, Wd.socketPos.x, Wd.socketPos.z);
      if (G.battery.state === 'world' && d1 < 2.3) {
        G.battery.state = 'carried'; G.battery.holder = id;
        // 호스트 화면에는 누가 들었는지 표시
        E_batteryPicked(pl.name);
      } else if (G.battery.state === 'carried' && G.battery.holder === id && d2 < 2.35) {
        insertBattery(pl.name);
      }
      if (PT.Net && PT.Net.isHost) PT.Net.broadcastSnapshot(false);
    } else if (msg.kind === 'escape') {
      if (G.exitOpen) Game.win();
    } else if (msg.kind === 'restart') {
      if (G.over && PT.UI && PT.UI.restartHost) PT.UI.restartHost();
    }
  };

  /* ---------------- 스냅샷 ---------------- */
  Game.makeSnapshot = function () {
    return {
      t: +G.t.toFixed(2), powered: G.powered, circuits: G.circuits, battery: G.battery,
      socketDone: G.socketDone, scannerDone: G.scannerDone, ventGateOpen: G.ventGateOpen,
      ventChase: G.ventChase, ventChaseDone: G.ventChaseDone, ventDoorClosed: G.ventDoorClosed,
      leverPulled: G.leverPulled, exitOpen: G.exitOpen,
      make: { seq: G.make.seq, idx: G.make.idx, done: G.make.done, leverPulled: G.make.leverPulled, toy: G.make.toy },
      statueGone: G.statueGone, blackout: +G.blackout.toFixed(2),
      peek: G.peek.active ? { x: G.peek.x, z: G.peek.z, t: +G.peek.t.toFixed(2) } : null,
      ventClimax: G.ventClimax, crateDropped: G.crateDropped, crateFall: +G.crateFall.toFixed(2),
      monster: { x: +G.monster.x.toFixed(2), z: +G.monster.z.toFixed(2), a: +G.monster.a.toFixed(2), state: G.monster.state },
      players: G.players.map((p) => ({ id: p.id, name: p.name, x: +p.x.toFixed(2), z: +p.z.toFixed(2), a: +(p.a || 0).toFixed(2), guest: !!p.guest })),
      allies: G.allies.map((a) => ({ id: a.id, name: a.name, role: a.role, colorIdx: a.colorIdx, x: +a.x.toFixed(2), z: +a.z.toFixed(2), a: +a.a.toFixed(2), alive: a.alive, carry: a.carry, task: a.task })),
      radio: G.radio.slice(-7),
      over: G.over, won: G.won,
      stats: G.stats,
      obj: G.obj ? { text: G.obj.text, target: G.obj.target, step: G.obj.step } : null,
    };
  };

  Game.applySnapshot = function (s) {
    if (!s || !G.isGuest) return;
    G.t = s.t != null ? s.t : G.t;
    G.powered = !!s.powered; G.circuits = s.circuits || G.circuits; G.battery = s.battery || G.battery;
    G.socketDone = !!s.socketDone; G.scannerDone = !!s.scannerDone; G.ventGateOpen = !!s.ventGateOpen;
    G.ventChase = !!s.ventChase; G.ventChaseDone = !!s.ventChaseDone; G.ventDoorClosed = !!s.ventDoorClosed;
    G.leverPulled = !!s.leverPulled; G.exitOpen = !!s.exitOpen;
    if (s.make) {
      G.make.seq = s.make.seq || G.make.seq; G.make.idx = s.make.idx || 0; G.make.done = !!s.make.done; G.make.leverPulled = !!s.make.leverPulled;
      if (s.make.toy) Object.assign(G.make.toy, s.make.toy);
    }
    G.statueGone = !!s.statueGone; G.blackout = s.blackout || 0;
    G.ventClimax = !!s.ventClimax; G.crateDropped = !!s.crateDropped; G.crateFall = s.crateFall || 0;
    if (s.peek) { if (!G.peek.active || G.peek.x !== s.peek.x) { G.peek.active = true; G.peek.x = s.peek.x; G.peek.z = s.peek.z; G.peek.t = s.peek.t || 0; } }
    else G.peek.active = false;
    if (s.monster) { G.monster.x = s.monster.x; G.monster.z = s.monster.z; G.monster.a = s.monster.a; G.monster.state = s.monster.state; }
    if (s.obj) G.obj = s.obj;
    Wd.applyState({ ventGateOpen: G.ventGateOpen, ventDoorClosed: G.ventDoorClosed, exitOpen: G.exitOpen });
    // 다른 플레이어/동료 반영 (내 위치는 유지)
    if (s.players) {
      const me = G.player;
      G.players = s.players.map((p) => {
        if (p.id === 'host') return Object.assign({}, p, { x: p.x, z: p.z });
        return Object.assign({}, p);
      });
      // 0번(호스트)은 그대로
      for (const pl of G.players) if (pl.guest && pl.id === PT.Net.clientId) { /* 내 이전 위치 - 로컬 유지 */ }
    }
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
    // 켜진 회로에 걸린 손 자동 해제
    if (G.circuits) for (const h of G.hands) {
      if (h.latchedId && h.target && h.target.kind === 'pole' && G.circuits[h.target.pair] && G.circuits[h.target.pair].done) h.autoRelease = Math.max(h.autoRelease, 0.55);
    }
    if (s.over && !G.over) {
      G.over = true; G.won = !!s.won;
      if (!s.won) { G.jumpscare = 1.2; G.jumpscareShown = false; G.shake = 1.2; A.play('scare', 1.0); A.bgm(false); if (PT.UI && PT.UI.showJumpscare) PT.UI.showJumpscare('caught'); }
      else { G.resultShown = true; A.play('win', 0.8); A.bgm(false); if (PT.UI && PT.UI.showResult) PT.UI.showResult(true, { t: G.t }); }
    } else if (G.over && !s.over) {
      // 호스트가 재시작함 → 게스트 결과 화면 닫고 스폰으로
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

  /* ---------------- 장면 생성 ---------------- */
  const camObj = { x: 0, y: 1.62, z: 0, a: 0, pitch: 0 };

  Game.buildScene = function () {
    const p = G.player;
    const zone = Wd.zoneAt(p.x, p.z) || Wd.corridorZone;
    let tint = zone.tint.slice();
    let ambient = zone.ambient;
    const bright = G.brightness || 1;
    ambient *= bright;
    const blackoutMul = G.blackout > 0 ? (G.blackout > 0.95 ? 0.05 : 0.05 + 0.95 * (1 - G.blackout / 0.95)) : 1;
    if (G.powered) ambient *= 1.06; else ambient *= 0.92;
    if (G.ventChase) { tint = [1.0, 0.52, 0.5]; ambient = 0.28 * bright; }
    if (G.over && !G.won) ambient *= 0.8;
    ambient *= blackoutMul;
    // 자연스러운 보행 바운스: 상하 2박자 + 좌우 스웨이 + 살짝 기울기(roll) + 호흡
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
    const fog = G.ventChase ? [0.022, 0.008, 0.008] : (zone.id === 'exit' ? [0.006, 0.014, 0.012] : [0.009, 0.013, 0.018]);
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
      if (!G.powered && !l.emergency) inten *= 0.52;
      if (!G.powered && l.emergency) inten *= 0.95;
      if (l.flick) {
        const ph = l.x * 3.1 + l.z * 1.7;
        inten *= 0.62 + 0.38 * Math.abs(Math.sin(G.t * 11 + ph)) * (Math.sin(G.t * 2.3 + ph) > -0.86 ? 1 : 0.15);
      }
      inten *= G.flicker * blackoutMul;
      addLight(l.x, 2.65, l.z, l.c[0], l.c[1], l.c[2], l.r, inten * 1.55);
    }
    // 전선 기둥/장치 발광
    for (const pole of Wd.poles) {
      const c = G.circuits[pole.pair];
      const latched = (c && c[pole.side === 0 ? 'blue' : 'red']) || (c && c.done);
      if (latched || pole.pair === 'A' || true) {
        const col = pole.side === 0 ? [0.22, 0.5, 1.0] : [1.0, 0.22, 0.3];
        addLight(pole.x, 1.5, pole.z, col[0], col[1], col[2], latched ? 6.5 : 3.2, (latched ? 0.95 : 0.35) * blackoutMul);
      }
    }
    // [고증] 회로 완성 → 두 기둥 사이 전류 아크 발광
    for (const pair of ['A', 'B']) {
      if (G.circuits[pair] && G.circuits[pair].done) {
        const pp = Wd.poles.filter((q) => q.pair === pair);
        if (pp.length === 2) {
          const mx = (pp[0].x + pp[1].x) / 2, mz = (pp[0].z + pp[1].z) / 2;
          const pulse = 0.75 + Math.sin(G.t * 26 + pp[0].x) * 0.25;
          addLight(mx, 1.6, mz, 0.62, 0.82, 1.0, 6.5, 0.85 * pulse);
        }
      }
    }
    if (G.battery.state === 'world') addLight(Wd.batteryPos.x, 1.0, Wd.batteryPos.z, 0.35, 1.0, 0.5, 4.0, 0.7 * blackoutMul);
    if (G.socketDone) addLight(Wd.socketPos.x, 1.2, Wd.socketPos.z, 0.35, 1.0, 0.55, 5.0, 0.7 * blackoutMul);
    if (G.scannerDone) addLight(Wd.scanner.x, 1.7, Wd.scanner.z, 0.35, 1.0, 0.55, 4.5, 0.65 * blackoutMul);
    if (G.exitOpen) addLight(Wd.shutterPos.x - 0.5, 1.5, Wd.shutterPos.z, 0.35, 1.0, 0.55, 7.0, 0.85);
    // Make-a-Friend 코드 모니터 · 부품 단자 발광
    if (G.powered && G.socketDone) {
      addLight(24.8, 1.5, 14.1, 1.0, 0.85, 0.45, 4.2, 0.55 * blackoutMul);
      if (G.make.leverPulled && G.make.toy.state === 'roll') addLight(G.make.toy.x, 0.8, G.make.toy.z, 0.5, 0.9, 1.0, 3.4, 0.65);
    }
    // 엿보는 블루의 붉은 눈빛
    if (G.peek && G.peek.active) addLight(G.peek.x, 1.7, G.peek.z, 1.0, 0.14, 0.1, 5.5, 0.85);
    // 환기구 추격: 블루 쪽 붉은 비상등 + 클라이맥스 상자
    if (G.ventChase) {
      addLight(G.monster.x, 1.5, G.monster.z, 1.0, 0.16, 0.1, 6.5, 0.9);
      if (G.ventClimax && !G.crateDropped) addLight(Wd.dropCrate.x, 2.0, Wd.dropCrate.z, 1.0, 0.55, 0.15, 5.2, 0.6 + Math.sin(G.t * 9) * 0.25);
    }
    if (G.crateDropped) addLight(Wd.dropCrate.x, 1.0, Wd.dropCrate.z, 1.0, 0.3, 0.15, 4.5, 0.4 * (1 - G.crateFall * 0.7));

    lightCands.sort((a, b) => a.d - b.d);
    scene.lights = lightCands.slice(0, 3);

    const addSprite = (img, x, z, w, h, y0, opts) => {
      const d = U.dist2(camObj.x, camObj.z, x, z);
      if (d > 27) return null;
      if (d < 0.42) return null;
      const s = Object.assign({ img, x, z, w, h, y0: y0 || 0, dist: d, alpha: 1, bright: 0.8 }, opts || {});
      if (d < 1.5) s.alpha *= U.clamp((d - 0.42) / 1.05, 0.15, 1);
      // 조명 근사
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

    // 천장등 스프라이트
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
      if (pr.type === 'statue') {
        // [고증] 전원 복구 후 동상은 사라지고 받침대만 남는다
        if (G.statueGone) imgName = 'pedestal';
      } else if (pr.type === 'ventgate') { if (G.ventGateOpen) continue; imgName = 'ventgate'; }
      else if (pr.type === 'ventdoor') { if (!G.ventDoorClosed) continue; imgName = 'ventdoor'; }
      else if (pr.type === 'exitshutter') imgName = G.exitOpen ? 'exitshutter:open' : 'exitshutter';
      else if (pr.type === 'powerpole') {
        const pole = Wd.poles.find((q) => q.id === pr.poleId);
        if (pole) {
          const c = G.circuits[pole.pair];
          const latched = (c && c[pole.side === 0 ? 'blue' : 'red']) || (c && c.done);
          imgName = `powerpole:${pole.side === 0 ? 'blue' : 'red'}:${pole.pair}${latched ? ':on' : ''}`;
        }
      } else if (pr.type === 'socket') imgName = G.socketDone ? 'socket:on' : 'socket';
      else if (pr.type === 'scanner') imgName = G.scannerDone ? 'scanner:on' : 'scanner';
      else if (pr.type === 'lever') imgName = G.leverPulled ? 'lever:on' : 'lever';
      else if (pr.type === 'part') {
        const lit = G.powered && G.socketDone && (G.make.done || G.make.seq.slice(0, G.make.idx).includes(pr.partId));
        imgName = `part:${pr.partId}:${lit ? 'on' : 'off'}`;
      } else if (pr.type === 'codemonitor') imgName = `codemonitor:${G.make.seq.join('')}:${G.make.idx}:${G.make.done ? 1 : 0}`;
      else if (pr.type === 'makelever') imgName = `makelever:${G.make.leverPulled ? 'on' : G.make.done ? 'ready' : 'off'}`;
      else if (pr.type === 'dropcrate') {
        if (!G.ventChase && !G.crateDropped) continue;
        const fall = G.crateDropped ? U.clamp(G.crateFall, 0, 1) : 0;
        y0 = 1.45 * (1 - fall);
        imgName = 'dropcrate';
      }
      const img = Art.prop(imgName);
      const size = Art.propSizes[pr.type] || [1, 1];
      const s = pr.s || 1;
      addSprite(img, pr.x, pr.z, size[0] * s, size[1] * s, y0, { special: pr.type === 'powerpole' || pr.type === 'socket' || pr.type === 'scanner' || pr.type === 'lever' || pr.type === 'makelever' ? 1.1 : null, bright: 0.86 });
    }
    // Make-a-Friend 완성 장난감
    if (G.make && G.make.toy.state !== 'idle') {
      const toy = G.make.toy;
      if (U.dist2(camObj.x, camObj.z, toy.x, toy.z) < 24) {
        addSprite(Art.prop('toy'), toy.x, toy.z, 0.52, 0.56, toy.y || 0, { forceBright: 1.1, alpha: 1 });
      }
    }
    // 엿보는 블루 (붉은 눈 + 긴 팔)
    if (G.peek && G.peek.active) {
      addSprite(Art.prop('peek'), G.peek.x, G.peek.z, 1.25, 2.05, 0, { forceBright: 1.0, alpha: 0.96 });
    }

    // 배터리 셀
    if (G.battery.state === 'world') {
      const s = addSprite(Art.prop('battery'), Wd.batteryPos.x, Wd.batteryPos.z, 0.55, 0.72, 0.58, { forceBright: 1.25 });
      if (s) s.alpha = 0.92 + Math.sin(G.t * 3.5) * 0.08;
    }

    // 목표 표식
    if (G.obj && G.obj.target && !G.over) {
      const tg = G.obj.target;
      const d = U.dist2(camObj.x, camObj.z, tg.x, tg.z);
      if (d > 2.2 && d < 18) {
        const y0 = Math.min(2.1, (tg.y || 1.0) + 0.55);
        addSprite(Art.prop('beacon'), tg.x, tg.z, 0.4, 0.4, y0, { forceBright: 1.35, alpha: 0.55 + Math.sin(G.t * 3) * 0.2 });
      }
    }

    // 동료 / 다른 플레이어
    for (const a of G.allies) {
      if (!a.alive) continue;
      const img = Art.ally(a.colorIdx || 0);
      const yy = a.carry ? 0 : 0;
      addSprite(img, a.x, a.z, 0.68, 1.64, 0, { ally: a, bright: 0.88 });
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
    if (m.state !== 'dormant' && !G.over || G.over === false) {
      if (m.state !== 'dormant') {
        const md = U.dist2(camObj.x, camObj.z, m.x, m.z);
        const losM = Wd.los(camObj.x, camObj.z, m.x, m.z) || md < 1.4;
        if (losM && md < 25) {
          const frame = (m.state === 'hunt') ? 1 : (m.state === 'vent' ? (Math.sin(G.t * 12) > 0 ? 1 : 2) : (G.ventChase ? 2 : 0));
          const img = Art.monster(frame);
          const s = addSprite(img, m.x, m.z, m.state === 'vent' ? 1.38 : 1.25, 2.95, 0, {
            monster: m,
            forceBright: m.state === 'hunt' ? 1.12 : 0.86,
            bright: 0.95,
          });
          if (s) {
            // 어둠 속에서도 눈과 이빨이 보이게
            s.alpha = 1;
            if (G.ventChase && md > 9) s.alpha = 0.65;
          }
        }
      }
    }

    return scene;
  };

  // 이름표용 근처 엔티티 목록
  Game.nearbyLabels = function () {
    const out = [];
    const p = G.player;
    for (const a of G.allies) {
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
