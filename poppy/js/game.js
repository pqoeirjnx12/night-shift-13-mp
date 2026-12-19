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
    // 원작 「Leith Pierre Closing」 — 리셉션 초록 테이프
    green: [
      { who: 'LEITH PIERRE', t: '안녕하세요. 저는 플레이타임 Co. 장난감 공장의 혁신 담당 책임자, 레이스 피에르입니다.', en: 'Hi, my name is Leith Pierre, and I’m the head of innovation here at the Playtime Co. Toy Factory.', d: 5.0, scene: 0 },
      { who: 'LEITH PIERRE', t: '이걸 보고 있다면, 당신은 무단 침입자입니다. 저희는 공장을 닫을 때마다 이 테이프를 반복 재생합니다.', en: 'If you’re seeing this, then you’re trespassing. We play this tape on loop whenever we close the factory for the day.', d: 5.4, scene: 1 },
      { who: 'LEITH PIERRE', t: '저희는 좋은 장난감과 훌륭한 보육으로 이름났지만, 보안에도 자부심이 있습니다.', en: 'While we pride ourselves primarily on our high quality toys and excellent childcare, we also pride ourselves on our security.', d: 5.0, scene: 2 },
      { who: 'LEITH PIERRE', t: '예를 들어, 이 시설에는 숨겨진 모션 센서가 가득합니다. 한 번 작동하면 공장 비상 경보가 울리고, 경찰에 직접 연락이 갑니다.', en: 'This facility is full of hidden motion triggers which, once set off, will turn on the factory’s emergency alarms and directly contact the authorities!', d: 5.8, scene: 2 },
      { who: 'LEITH PIERRE', t: '그건 저희 보안 시스템에서 가장 온순한 축에 속합니다. 스포일러는 하지 않겠습니다.', en: 'And that’s one of the more tame aspects of our security system. No spoilers…', d: 4.6, scene: 3 },
      { who: 'LEITH PIERRE', t: '그러니 경고했습니다. 돌아가기엔 아직 늦지 않았습니다. 지금 하려는 일이 그만한 가치가 있기를 바랍니다.', en: 'So, you’ve got my warning. It’s not too late to turn around. I just hope you’re certain whatever you’re doing is worth it.', d: 5.4, scene: 3 },
    ],
    // 원작 「Grab Pack Training」 — 보안실 파란 테이프
    blue: [
      { who: 'PLAYTIME CO. · 직원 교육', t: '그랩팩 입문 — 두 개의 손으로 공장의 모든 것을 다루는 방법.', en: 'Introduction to the GrabPack.', d: 4.2, scene: 0 },
      { who: 'PLAYTIME CO. · 직원 교육', t: '스트랩을 단단히 조이십시오.', en: 'Tighten the straps!', d: 3.4, scene: 1 },
      { who: 'PLAYTIME CO. · 직원 교육', t: '두 캐논을 모두 잡으십시오. 방아쇠를 당겨 발사하고, 다시 당겨 회수하십시오.', en: 'Hold both cannons. Pull trigger to fire. Pull again to retract.', d: 4.6, scene: 1 },
      { who: 'PLAYTIME CO. · 직원 교육', t: '잡으려면 버튼을 계속 누르고 있으십시오. 작은 물체나 손잡이에만 발사하십시오.', en: 'Hold to grip onto object. Only fire at small objects/handles.', d: 4.6, scene: 2 },
      { who: 'PLAYTIME CO. · 직원 교육', t: '동료에게 발사하지 마십시오. 부상 위험이 있습니다.', en: 'Do NOT fire at a coworker. This may cause injury.', d: 4.4, scene: 3 },
      { who: 'PLAYTIME CO. · 직원 교육', t: '전선은 전도성입니다! 배선 작업에 사용하십시오.', en: 'Wire is conductive! Use for rewiring!', d: 4.2, scene: 2 },
      { who: 'PLAYTIME CO. · 직원 교육', t: '감사합니다. 그랩팩을 책임 있게 사용하십시오. — 지금 몇 시죠? 플레이타임입니다.', en: 'Thank you. Use your GrabPack responsibly. — What’s the time? Playtime.', d: 5.0, scene: 0 },
    ],
    // 원작 「Security Camera: Rich + Avery」 — 창고 노란 테이프
    yellow: [
      { who: 'AVERY', t: '…리치, 허기 상자들은 대체 어디에 두는 거야?', en: 'Avery: Ugh, Rich, where are they keeping the Huggy boxes?', d: 4.6, scene: 0 },
      { who: 'RICH', t: '몰라, 나도 몰라! 정비팀이 마지막으로 이 구역 점검한 게 언제였는지 기억나?', en: 'Rich: I don’t know, I couldn’t tell you! Remember when Maintenance last did a sweep of this place?', d: 5.0, scene: 0 },
      { who: 'AVERY', t: '아니.', en: 'Avery: No.', d: 2.6, scene: 1 },
      { who: 'RICH', t: '바로 그거야! 이 회사에선 아무도 자기 일을 모른다고. 고아원 짐이 창고에 쏟아진 뒤로, 상자가 제자리에 있던 걸 한 번도 못 봤어.', en: 'Rich: Exactly! Nobody in this stupid company knows what they’re doing. I haven’t seen a single box in its place since they started flooding the storehouse with orphanage junk.', d: 6.2, scene: 1 },
      { who: 'AVERY', t: '그래…', en: 'Avery: Right…', d: 2.6, scene: 2 },
      { who: 'RICH', t: '좋은 프로그램이고 회사 이미지에도 맞아. 그런데 제조팀이 목을 조르는데, 허기 상자 하나 못 찾아서 우리가 어떻게 행복하겠어.', en: 'Rich: I get it, it’s a nice program and all, on-brand, but it’s just hard to be happy when Manufacturing is on our necks about it, ’cause we can’t find stupid Huggy boxes!', d: 6.4, scene: 2 },
      { who: 'AVERY', t: '리치…', en: 'Avery: Rich…', d: 2.6, scene: 3 },
      { who: 'RICH', t: '…그래, 네 말이 맞아. 고아들을 위한 일이지. 그냥 상자가 조금만 적었으면 좋겠어. 그럼 더… “어바이더블”해질 텐데. 어바이더블, 그게 말이 되나?', en: 'Rich: You’re right… It’s for the orphans… I just wish there were less boxes. Anything less would be more abidable. I-is that even a word? Abidable.', d: 6.6, scene: 3 },
    ],
    // 원작 「Stella Greyber Interview」 — Make-A-Friend 분홍 테이프
    pink: [
      { who: 'INTERVIEWER', t: '스텔라, 왜 플레이타임 Co. 공장에서 일하고 싶었나요?', en: 'So, Stella, what made you want to work at the Playtime Co. factory?', d: 4.4, scene: 0 },
      { who: 'STELLA GREYBER', t: '어릴 때 장난감을 갖고 노는 건 정말 마법 같았어요. 침실 바닥에서 곧바로 세계 어디로든 갈 수 있었거든요. 정말 멋진 기분이었죠.', en: 'Stella: Playing with toys when I was young was so magical. I could go straight from my bedroom floor to anywhere in the world. It was such a great feeling.', d: 6.0, scene: 1 },
      { who: 'STELLA GREYBER', t: '그리고… 아이들에게 같은 경험을 주는 장난감 공장에서 일할 수 있다는 것도, 정말 멋진 일이에요.', en: 'Stella: And being able to work at a toy factory, somewhere that can provide kids with that same experience — that’s a pretty great feeling too!', d: 5.4, scene: 1 },
      { who: 'STELLA GREYBER', t: '가끔은… 정말, 정말 어린아이로 돌아가고 싶어요. 이상하죠? 어른은 그냥… 나이만 더 든 아이일 뿐이니까요. 아무도 진짜 어른이라고 느끼지 못할 거예요. 그런데 몸은 점점 더 늙고, 또 늙고… 그러다 죽는 거죠. 픽!', en: 'Stella: Sometimes I really wish I could go back. To being a kid, I mean. And it’s weird, ’cause adults are just kids, but older! But your body just gets older… and older… and then you die. Poof!', d: 7.0, scene: 2 },
      { who: 'STELLA GREYBER', t: '인간의 몸은 영원히 젊을 수 없어요. 그런데 어떤 나무는 사람보다 훨씬 오래 살아 있잖아요. 그러니까… 모든 사람은 뭔가에 비하면 언제나 어린 셈이죠? 그렇죠?', en: 'Stella: Human bodies just can’t stay young forever. There’s things though, like some trees that can stay alive even while being way older than a person! So I guess everyone is always young relative to something… Right?', d: 7.2, scene: 2 },
      { who: 'INTERVIEWER', t: '…알겠습니다. 조금 이야기가 다른 쪽으로 샜네요.', en: 'Interviewer: Alright, I think we’re getting a little off-track.', d: 4.4, scene: 3 },
    ],
    // 원작 「Final Log」 (실험체 1006 / 프로토타입) — 캣워크 회색 테이프
    gray: [
      { who: 'SCIENTIST', t: '최종 기록. 대상: 1-0-0-6. “프로토타입”.', en: 'Final log. In relation: 1-0-0-6. The Prototype.', d: 4.4, scene: 0 },
      { who: 'SCIENTIST', t: '그의 협응력과 협조성은 확실히 그의 능력 범주 안에 있습니다. 같은 유형의 다른 실험체들도 마찬가지입니다.', en: 'Coordination and cooperation is evidently within his skillset, as well as the skillset of all other experiments of his type.', d: 5.6, scene: 0 },
      { who: 'SCIENTIST', t: '아직 행방을 모르지만, 오늘의 사건이 그와 무관하지 않음은 분명합니다.', en: 'Though still missing, today’s events are no doubt in relation to him.', d: 5.0, scene: 1 },
      { who: 'SCIENTIST', t: '그의 부재는 과학적 과정의 결함이었습니다. 어떤 경우에도 방치되어선 안 되었습니다.', en: 'His absence was a flaw in the scientific process, which should have under no circumstances been left unaccounted for.', d: 5.4, scene: 1 },
      { who: 'SCIENTIST', t: '그래서 이 기록을 남깁니다. 같은 실수를 두 번 반복하지 않기 위해서요.', en: 'That’s why I’m making this log: So that the same mistake won’t be made twice.', d: 5.0, scene: 2 },
      { who: 'SCIENTIST', t: '앞으로의 실험체는 안전한 장소에 격리하고 처리해야 합니다.', en: 'Any future experiments will need to be contained and disposed of in a secure location.', d: 5.0, scene: 3 },
      { who: 'SCIENTIST', t: '내 걱정은 하지 마십시오. 한 번의 돌파구만 있으면 다시 돌아옵니다. 우리는 과학의 이름으로 나아가야 합니다. 우리보다 못한 자들이 이해하든 말든. 기록 끝—', en: 'I’m not worried about myself. One breakthrough and I’ll be back. We must forge onwards in the name of science. Whether those who are beneath us understand it or not. End of—', d: 6.8, scene: 4 },
    ],
  };
  Game.TAPE_LINES = TAPE_LINES;
  const TAPE_COLOR = { green: '#2fa85a', blue: '#2f74d8', yellow: '#e8c945', pink: '#e560a6', gray: '#8a8f96' };

  Game.DEFAULTS = { aiCount: 3, difficulty: 'normal', mode: 'solo', room: '', playerName: '나', quality: 'auto' };

  /* ================= 상태 초기화 ================= */
  Game.boot = function () {
    Wd.build();
    Object.assign(G, {
      running: false, paused: false, over: false, won: false, t: 0,
      cfg: Object.assign({}, Game.DEFAULTS),
      player: { x: Wd.spawn.x, z: Wd.spawn.z, yaw: Wd.spawn.yaw, pitch: 0, py: 0, bob: 0, speed: 0, roll: 0, shake: 0, lift: 0, crouch: 0, vault: null },
      inputMode: null, isRunning: false, crouched: false, jump: null,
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
      tapeColor: null, peekDone: {}, lastFoot: 0, footPhase: 0, stepT: 0,
      invuln: 0, deaths: 0, startTime: 0, lastDoorMsg: 0,
    });
    G.cfg.quality = G.cfg.quality || 'auto';
    return G;
  };

  Game.start = function (cfg) {
    Game.boot();
    G.cfg = Object.assign({}, Game.DEFAULTS, cfg || {});
    G.inputMode = G.inputMode || (U.isTouch() ? 'touch' : 'pc');
    G.running = true;
    G.startTime = U.now();
    G.player.x = Wd.spawn.x; G.player.z = Wd.spawn.z; G.player.yaw = Wd.spawn.yaw; G.player.pitch = Wd.spawn.pitch || 0;
    spawnAllies(G.cfg.aiCount);
    applyDifficulty();
    setStep(1);
    A.init();
    A.resume();
    if (A.setBgm) A.setBgm('explore', false);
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
    G.allyClaims = {};
    G.allyLog = [];
    G.allySpotHeat = {};
    G.allyStats = { bubbles: 0, stateChanges: 0 };
    G.allyStepBurst = 0; G.allyLastStep = null; G.allyHelpId = null;
    n = U.clamp(n | 0, 0, 29);
    for (let i = 0; i < n; i++) {
      const sp = Wd.allySpawns[(i * 7 + 3) % Wd.allySpawns.length];
      const ax = sp[0] + (Math.random() - 0.5) * 0.5, az = sp[1] + (Math.random() - 0.5) * 0.5;
      const role = i % 3 === 0 ? 'collector' : (i % 3 === 1 ? 'scout' : 'tech');
      G.allies.push({
        id: 'ai' + i, name: NAMES[i % NAMES.length], x: ax, z: az, y: 0,
        yaw: Math.random() * 6.28, state: 'explore', speed: 0, downT: 0,
        color: ALLY_COLORS[i % ALLY_COLORS.length], role: role,
        think: U.rand(0.05, 0.9), line: 0,
        goal: null, visited: {}, workT: 0, followT: 0, claimKey: null,
        stuckT: 0, lastX: ax, lastZ: az, fleeT: 0, hide: false,
        // v11 — 눈에 보이는 상태 태그·말풍선·손전등 스캔
        tag: '수색 중', actTag: '', bubble: '', bubbleT: 0, bubbleDur: 0, bubbleSeq: 0,
        scanT: 0, scanEl: 0, scanBase: 0, scanDir: i % 2 ? 1 : -1,
        chatT: U.rand(2.5, 8), screamT: 0, recent: {}, stuckN: 0, moveDist: 0,
      });
    }
  }

  /* ================= 목표 · 단계 ================= */
  const STEPS = [
    { id: 0, text: '공장에 도착했다. 접수처를 살펴보자.' },
    { id: 1, text: '기프트 샵의 장난감 기차 색을 확인하고, 보안실 문 색상 키패드를 입력하자.', target: 'train' },
    { id: 2, text: '보안실 책상의 파란 VHS를 VCR에 넣고 그랩팩 사용법을 보자.', target: 'vcr_blue' },
    { id: 3, text: '열린 보관함에서 그랩팩(파란 왼손)을 획득하자.', target: 'grabpack_blue' },
    { id: 4, text: '개찰구 옆 벽의 파란 손 스캐너에 파란 손을 대고, 열린 개찰구를 넘어 로비로 가자.', target: 'lobbySensor' },
    { id: 5, text: '로비 서쪽 벽의 파란 손 스캐너를 찍어 전원을 끊고, 동상 손의 노란 열쇠를 낚아채자.', target: 'powerSensor' },
    { id: 6, text: '노란 열쇠로 전원실 문을 열고, 소켓 덮개를 열어 전선을 기둥에 감아 전원을 복구하자.', target: 'powerDoorLock' },
    { id: 7, text: '동상이 사라졌다. 로비 남쪽 벽의 파란 손 스캐너를 찍어 복도 문을 열자.', target: 'lobbyExitSensor' },
    { id: 8, text: '어두운 복도를 지나 보관 창고로 가자. 어딘가에서 무언가 지켜보고 있다.', target: 'fuse_0' },
    { id: 9, text: '제어반 퓨즈 4개를 모아 크레인을 움직이고, 컨베이어의 빨간 손을 획득하자.', target: 'fusePanel' },
    { id: 10, text: '컨베이어 벽의 파란·빨간 손 스캐너를 양손으로 동시에 찍어 셔터를 열자.', target: 'sensorBlue' },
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
    if (k === 'control' || k === 'c' || k === 'shift' || k === 'w' || k === 'a' || k === 's' || k === 'd' || k === ' ' || k.indexOf('arrow') === 0) {
      if (down) G.inputMode = 'pc';
    }
    if (!G.running || G.paused || G.over) return;
    if (G.cut) { if (down && (k === 'f' || k === ' ' || k === 'enter')) Game.advanceCut(); return; }
    if (down) {
      if (k === 'f') Game.interact();
      if (k === 'e') Game.shoot('R');
      if (k === 'q') Game.shoot('L');
      if (k === 'r') Game.toggleFlashlight();
      if (k === ' ' || k === 'spacebar') Game.jump();
      if (k === 'escape' || k === 'p') Game.togglePause();
      if (k === 'tab') { e.preventDefault(); if (PT.UI) PT.UI.toggleMap(); }
    } else {
      if (k === 'e') Game.release('R');
      if (k === 'q') Game.release('L');
    }
  };
  Game.setInputMode = function (m) {
    if (G.inputMode === m) return;
    G.inputMode = m;
    if (m === 'pc') move.run = false;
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
          if (PT.UI) PT.UI.showProgress(U.clamp(h.holdT / (n.hold || 1), 0, 1), '스캔 중');
          // 스캔 중 '삑… 삑…' 신호음 (오디오 파일 풀 재생 — iPhone WebView 포함)
          h.scanTickT = (h.scanTickT || 0) - dt;
          if (h.scanTickT <= 0) { h.scanTickT = 0.17; if (A.scanTick) A.scanTick(); }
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
          if (A.wireWrap) A.wireWrap(); else A.zap();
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
      Game.msg('스캔 완료 — 초록불! 개찰구 셔터가 열렸다. 개찰구를 넘어가자.', 3.6);
      setStep(5);
      if (PT.Net) PT.Net.pushState();
    } else if (n.id === 'powerSensor') {
      cutPower();
    } else if (n.id === 'lobbyExitSensor') {
      Wd.setDoor('hallDoor', true);
      A.doorSlide();
      Game.msg('스캔 완료 — 복도 문이 열렸다. 어두운 쪽으로 가자.', 3.4);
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
        setChaseLock(false);   // 추격 종료 — 양귀비 캣워크·화단 쪽 길을 다시 연다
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
    A.caseOpen ? A.caseOpen() : (A.switchClick(), A.tapeOn());
    // 원작 엔딩: 케이스를 열자 전등이 파도처럼 꺼지고, 인형의 눈이 뜬다.
    setTimeout(() => {
      G.poppyAwake = true;
      G.poppyAwakeT = G.t;
      if (A.setBgm) A.setBgm('poppy', false);
      const seq = () => {
        Game.playCut([
          { t: '…네가 내 케이스를 열었구나.', en: '…You opened my case.' },
          { t: '정말, 오래 있었다고.', en: 'I’ve been in there for so long.' },
          { t: '이제… 내가 나갈 차례네.', en: 'Now it’s my turn to leave.' },
        ], 3.6, () => {
          if (PT.UI) PT.UI.clearBlack();
          Game.win();
        });
      };
      if (PT.UI && PT.UI.poppyEnding) PT.UI.poppyEnding(seq);
      else seq();
    }, 1400);
  }

  Game.openPoppyCase = openCase;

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
        Game.msg('캣비를 저울에 올렸다. “딩—” 저울이 무게를 확인하고 문을 연다… 저 안쪽에서 무언가 움직였다.', 3.6);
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
        if (A.trainWhistle) A.trainWhistle();
        Game.msg('장난감 기차 칸 색: 초록 · 분홍 · 노랑 · 빨강', 5);
        if (!G.notes.train) { G.notes.train = true; A.pickup(); setStep(2); }
        break;
      case 'nameplate':
        if (A.nameplate) A.nameplate();
        Game.msg('명판을 누르자 오르골 멜로디가 울려 퍼진다 — “It’s Playtime!”', 4);
        if (PT.UI && PT.UI.shake) PT.UI.shake(0.12);
        break;
      case 'turnstile':
        if (Wd.door('lobbyDoor').open) {
          // 열린 개찰구 — 바라보는 방향 앞으로 자연스럽게 뛰어넘어 통과
          const fx = -Math.sin(p.yaw), fz = -Math.cos(p.yaw);
          if (!startVault(fx, fz)) Game.msg('개찰구 앞으로 바짝 붙어서 넘어가자.', 2.2);
        } else {
          Game.msg('개찰구가 잠겨 있다. 옆 벽의 파란 손 스캐너에 파란 손을 대자.', 3.2);
        }
        break;
      default: break;
    }
    if (PT.Net && PT.Net.isHost) PT.Net.pushState();
  };

  function pickupTape(n) {
    n.taken = true;
    G.tapes[n.color] = true;
    if (A.tapePick) A.tapePick(); else A.pickup();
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
      Game.msg('그랩팩 보관함이 열렸다! 파란 손을 획득하자.', 4);
      setStep(3);
    } else if (color === 'green') {
      Game.msg('레이스 피에르의 경고 테이프였다. …공장을 닫을 때마다 틀어 두던 테이프.', 4.6);
    } else if (color === 'yellow') {
      Game.msg('창고 보안 카메라 기록. 리치와 에이버리… 허기 상자 이야기뿐이다.', 4.4);
    } else if (color === 'pink') {
      Game.msg('스텔라 그레이버 인터뷰. …목소리가 어딘가, 포피와 닮았다.', 4.6);
    } else if (color === 'gray') {
      Game.msg('실험체 1006 — “프로토타입”. …테이프를 남긴 과학자는 말을 마치지 못했다.', 5);
    }
    if (PT.Net) PT.Net.pushState();
  }

  function pickupGrabpack(n) {
    if (n.hand === 'blue') {
      if (G.hasBlue) return;
      G.hasBlue = true; n.taken = true;
      A.powerOn(); A.pickup();
      if (PT.UI) PT.UI.equipHand('L');
      Game.msg('그랩팩 장착 — 파란 손(왼손). 좌클릭/Q로 쏘고, F로 사용하자. 문 옆 파란 손 스캐너에 대면 열린다.', 5);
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
    chargePanel();
  }

  // 퓨즈를 제어반에 장전 (플레이어·AI 동료 공용)
  function chargePanel(byAlly) {
    const need = Math.min(G.fusesCarried, 4 - G.panelFill);
    if (need <= 0) return 0;
    G.fusesCarried -= need;
    G.panelFill += need;
    A.switchClick();
    if (!byAlly) Game.msg('퓨즈 장전 (' + G.panelFill + '/4)');
    if (G.panelFill >= 4 && !G.redHandReady) {
      G.redHandReady = true;
      A.machine(1.8);
      A.powerOn();
      const rh = Wd.node('redHand');
      if (rh) rh.hidden = false;
      Game.msg((byAlly ? byAlly.name + '가 퓨즈를 모두 끼웠다! ' : '') + '크레인이 빨간 손을 컨베이어로 내려놓았다!', 4);
      setStep(Math.max(G.step, 10));
    }
    if (PT.Net) PT.Net.pushState();
    return need;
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
  // 추격전은 오직 Make-A-Friend 검수 통로(출구 복도) → Make-A-Friend → 환기구 미로 터널 → 외부 캣워크에서만 벌어진다.
  // 로비·창고 등 다른 구역에서는 절대 시작되지 않고, 허기도 그 밖으로 따라 나오지 못한다.
  const CHASE_ROOMS = { exitHall: 1, maf: 1, vent: 1, catwalk: 1 };
  const CHASE_BARRIER = [];
  for (let _z = 5; _z <= 13; _z++) CHASE_BARRIER.push([75, _z]);    // Make-A-Friend ↔ 컨베이어(창고·로비 방향) 봉쇄
  for (let _z = 44; _z <= 52; _z++) CHASE_BARRIER.push([124, _z]);  // 외부 캣워크 ↔ 양귀비 캣워크 봉쇄
  function inChaseZone(x, z) {
    const r = Wd.roomAt(x, z);
    return !!(r && CHASE_ROOMS[r.id]);
  }
  function setChaseLock(on) {
    if (Wd.setExtraBlocked) Wd.setExtraBlocked(on ? CHASE_BARRIER : []);
  }
  // 추격 체크포인트: 1 = 검수 통로(출구 복도), 2 = 환기구 미로 입구, 3 = 외부 캣워크
  function placeChaseCheckpoint(ph) {
    const p = G.player, h = G.huggy;
    G.chase.phase = ph;
    G.invuln = 3.5;
    G.chaseTrail = [];
    G.huggy.y = 0; h.speed = 0; h.fallT = 0; h.falling = false;
    if (ph <= 1) {
      p.x = 108.6; p.z = 9.0; p.yaw = Math.PI / 2; p.pitch = 0; p.py = 0;
      h.x = 119.0; h.z = 9.0; h.yaw = -Math.PI / 2;
      setStep(15);
    } else if (ph === 2) {
      p.x = 84.5; p.z = 34.4; p.yaw = Math.PI; p.pitch = 0; p.py = 0;
      h.x = 84.5; h.z = 33.4; h.yaw = 0;   // 플레이어 바로 뒤(환기구 입구)
      setStep(16);
    } else {
      p.x = 107.6; p.z = 44.6; p.yaw = -Math.PI / 2; p.pitch = 0; p.py = 0;
      h.x = 101.4; h.z = 44.5; h.yaw = Math.PI / 2;  // 환기구 출구 쪽에서 캣워크로 쫓아온다
      setStep(17);
    }
    p.lift = 0; p.vault = null; p.crouch = 0; p.bob = 0;
    G.jump = null;
  }

  function startChase() {
    if (G.chase.started) return;
    // 추격전은 검수 통로(출구 복도) 안에서만 시작된다 — 로비 등 다른 구역에서는 절대 시작하지 않는다
    if (!inChaseZone(G.player.x, G.player.z)) return;
    G.chase.started = true;
    G.chase.active = true;
    G.chase.phase = 1;
    G.invuln = 1.8;
    const h = G.huggy;
    h.active = true;
    h.mode = 'chase';
    h.x = 119.0; h.z = 9.0; h.y = 0;
    h.yaw = -Math.PI / 2;
    h.speed = 0; h.fallT = 0; h.falling = false;
    G.chaseTrail = [];
    A.spotted();
    if (PT.UI) { PT.UI.shake(1.6); PT.UI.showJumpscare(); }
    Wd.setDoor('mafDoor', true);
    Wd.setDoor('ventGate', true);
    setChaseLock(true);   // 뒤(창고·로비 방향)와 캣워크 앞쪽을 막아 추격전 구역을 고정한다
    setTimeout(() => {
      Game.msg('뒤돌아!! 벨트 끝의 환기구로 뛰어!', 4);
      A.startChase();
    }, 900);
    if (PT.Net) PT.Net.pushState();
  }

  // 허기를 목표 지점 쪽으로 이동 — 추격 구역 밖·벽을 뚫지 않고, 모서리에서는 벽을 타고 돌아간다
  function moveHuggy(h, tx, tz, spd, dt) {
    const dx = tx - h.x, dz = tz - h.z;
    const d = Math.hypot(dx, dz);
    if (d < 0.001) return;
    const mv = Math.min(d, spd * dt);
    const nx = h.x + (dx / d) * mv, nz = h.z + (dz / d) * mv;
    const ok = (x, z) => inChaseZone(x, z) && Wd.canStand(x, z, 0.24);
    if (ok(nx, nz)) { h.x = nx; h.z = nz; }
    else if (ok(nx, h.z)) { h.x = nx; }
    else if (ok(h.x, nz)) { h.z = nz; }
    h.yaw = Math.atan2(dx, dz);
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
    // 안전장치: 플레이어가 추격 구역(검수 통로·MAF·환기구·캣워크) 밖으로 나가면 그 자리에서 추격을 이어가지 않고
    // 해당 추격 체크포인트로 되돌린다 (로비 등에서 추격전이 벌어지는 일 방지)
    if (!inChaseZone(G.player.x, G.player.z)) {
      placeChaseCheckpoint(G.chase.phase >= 3 ? 3 : (G.chase.phase >= 2 ? 2 : 1));
      Game.msg('추격전 구역을 벗어날 수 없다! 이쪽으로 뛰어!', 2.6);
      if (PT.Net) PT.Net.pushState();
      return;
    }
    // 트레일 기록
    G.chaseTrail.push({ x: G.player.x, z: G.player.z });
    if (G.chaseTrail.length > 400) G.chaseTrail.shift();
    // 허기는 플레이어의 트레일을 따라온다
    const lag = 26;   // 약 2.4초 뒤
    const idx = Math.max(0, G.chaseTrail.length - lag);
    const tgt = G.chaseTrail[idx];
    if (tgt) {
      const spd = G.diff.huggy * (G.chase.phase === 2 ? 1.06 : 1);
      if (U.dist2(tgt.x, tgt.z, h.x, h.z) > 0.12) moveHuggy(h, tgt.x, tgt.z, spd, dt);
      h.speed = spd * 0.4;
    } else {
      const s = Wd.stepToward(h.x, h.z, G.player.x, G.player.z, 0.5);
      const spd = G.diff.huggy;
      if (s) moveHuggy(h, s.x, s.z, spd, dt);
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
    // 동료 피격 — 허기에게 닿으면 실제로 쓰러진다(탈락). 그 회차에 쓰러진 동료는 되살아나지 않는다
    G.allies.forEach((a) => {
      if (a.state === 'down') return;
      if (U.dist2(h.x, h.z, a.x, a.z) < 1.5) {
        if (typeof setAllyState === 'function') setAllyState(a, 'down'); else a.state = 'down';
        a.downT = G.t; a.speed = 0; a.tag = '사망'; a.scanT = 0; a.workT = 0; a.actTag = '';
        if (typeof allyReleaseClaim === 'function') allyReleaseClaim(a);
        a.goal = null; a.hide = false;
        if (typeof allyBubble === 'function') allyBubble(a, '으악…!!', 1.8, false);
        if (typeof allyLog === 'function') allyLog(a, 'down', '허기에게 잡힘');
        A.scream(U.dist2(h.x, h.z, G.player.x, G.player.z) > 8);
        if (PT.UI) PT.UI.showMsg(a.name + ' 님이 허기에게 잡혔다!', 2.6);
        if (PT.Auto && PT.Auto.onAllyDown) { try { PT.Auto.onAllyDown(a); } catch (e) {} }
        if (PT.Net) PT.Net.pushState();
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
      if (pd < 26 && A.chaseStep) A.chaseStep();
    }
  }

  Game.die = function (why) {
    if (G.over) return;
    G.over = true;
    G.deaths++;
    A.stinger(); A.roar();
    if (A.setBgm) A.setBgm('explore');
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
    G.jump = null;
    G.player.lift = 0; G.player.crouch = 0; G.player.vault = null;
    G.huggy.active = false;
    G.huggy.y = 0;
    G.huggy.mode = 'off';
    G.chase.active = false;
    G.chaseTrail = [];
    G.flash = 0;
    G.stamina = 1;
    // 플레이어가 체크포인트로 돌아가도 그 회차에 쓰러진 동료(down)는 그대로 눕혀 둔다 — 살아 있는 동료만 상태를 정리한다
    G.allies.forEach((a) => {
      if (a.state === 'down') { a.speed = 0; a.goal = null; a.tag = '사망'; return; }
      a.state = 'explore'; a.downT = 0; a.goal = null; a.workT = 0; a.followT = 0; a.fleeT = 0; a.hide = false;
      a.scanT = 0; a.actTag = ''; a.bubble = ''; a.bubbleT = 0; a.screamT = 0; a.tag = '수색 중';
    });
    G.allyClaims = {};
    if (wasChase) {
      Wd.setDoor('mafDoor', true);
      Wd.setDoor('ventGate', true);
      setChaseLock(true);
      G.chase.started = true;
      G.chase.active = true;
      const ph = G.chase.phase >= 3 ? 3 : (G.chase.phase >= 2 ? 2 : 1);
      const h = G.huggy;
      h.active = true; h.mode = 'chase';
      placeChaseCheckpoint(ph);
      Game.msg(ph === 1 ? '검수 통로에서 다시 시작한다. 뒤돌아 환기구로 뛰어!' : (ph === 2 ? '환기구 안에서 다시 시작한다. 뛰어!' : '캣워크에서 다시 시작한다. 뒤돌아 노란 상자를 양손으로 당겨!'), 4);
      A.startChase();
    } else if (A.setBgm) A.setBgm('explore', false);
    if (PT.UI) PT.UI.hideResult();
    if (PT.UI) PT.UI.onRespawn();
    if (PT.Net) PT.Net.pushState();
  };

  function checkpointForStep() {
    let best = 0;
    Wd.checkpoints.forEach((c, i) => { if (c.step <= G.step) best = i; });
    return best;
  }

  /* ================= 동료 (자율 AI v11) ================= */
  // 각 동료는 역할(수색조 collector · 정찰조 scout · 정비조 tech)을 갖고 실제로 공장을 돌아다닌다.
  //  · 탐험: 손전등을 좌우로 비추며 방·단서·퓨즈·테이프 후보를 실제로 순회 수색(수색 중/이동 중/퓨즈 찾는 중…).
  //    플레이어가 다음 목표로 나아가면 1~2명이 그 목표(스캐너·레버·콘솔·문…) 주변으로 달려와 확인·지원(지원 중).
  //  · 추격: 허기가 가까이 오면 경고·비명 말풍선과 함께 환기구 출구·외부 캣워크로 같이 질주(flee) → 멀어지면 숨는다(hide).
  //    좁은 길에서 플레이어를 막지 않게 옆으로 비켜주고, 허기에게 잡히면 실제로 쓰러져 탈락(down)한다.
  //  · 머리 위 상태 태그·상황 말풍선(3D 스프라이트 / 2D 캔버스)과 HUD 동료 현황판으로 "지금 뭘 하는지"가 한눈에 보인다.
  const ALLY_SAFE_SPOTS = [
    [43.5, 69.8], [53.5, 69.8], [43, 63.4], [53, 63.4],
    [59, 69], [69, 69], [59, 63.6], [69, 63.6],
    [27, 69.4], [38.6, 69.4], [27.6, 64.4],
    [31.5, 39], [64.5, 39], [31.5, 57], [64.5, 57], [31, 47], [65, 47],
    [15, 43], [25.5, 51.5], [14.8, 51.5], [26, 43],
    [23.6, 25.6], [29, 32], [25, 17],
    [55, 13], [51.6, 2.2], [27, 13], [17.8, 13], [33, 5.2],
    [55.4, 6.2], [73.6, 12.4], [75.2, 6.2],
    [77.6, 31], [105.2, 31], [77.6, 2.6], [104.4, 2.8], [85.4, 24], [99.5, 24],
    [108, 7.2], [119, 11.2],
    [145.4, 48], [148.4, 42], [153, 54.5], [154, 42], [157, 54.8],
    // 플레이어 동선 주변을 더 촘촘히 — 동료들이 자주 눈에 띄도록
    [47, 67], [61, 66], [66, 69], [34, 66], [36, 69], [50, 64],
    [40, 45], [56, 44], [48, 50], [44, 40], [60, 52],
    [20, 48], [18, 51], [24, 45],
    [60, 8], [68, 9], [87, 8], [92, 20], [102, 25], [112, 9], [117, 9],
  ];
  const ALLY_HINTS = {
    train: '장난감 기차다! 저 칸들 색을 기억해 둬.',
    clue: '기차 색은 초록·분홍·노랑·빨강이야! 키패드에 넣자.',
    keypad: '색상 키패드가 여기 있어. 기차 색 4개를 넣으면 돼.',
    vcr_green: '초록 VCR가 있어. 초록 테이프를 넣으면 되겠다.',
    vcr_blue: '파란 VCR가 있어. 보안실 테이프는… 무서운데.',
    vcr_pink: '분홍 VCR가 2층 위에 있어!',
    vcr_gray: '회색 VCR… “프로토타입” 테이프가 들어 있겠지.',
    grabpack_blue: '그랩팩 보관함이 열렸어! 파란 손이다!',
    grabpack_red: '빨간 손이 크레인 밑에 내려왔어!',
    huggyKey: '동상 손에 노란 열쇠가 걸려 있어!',
    powerDoorLock: '전원실 문이 잠겨 있어. 노란 열쇠가 필요해.',
    socketCover: '전력 소켓 덮개가 있어. 손으로 당겨 열자.',
    breaker: '차단기 레버가 있어. 전원이 여기로 모이는구나.',
    fusePanel: '크레인 제어반이다! 퓨즈 4개를 꽂아야 크레인이 움직여.',
    scanner: '검수 스캐너네. 만든 장난감을 넣으면 문이 열려.',
    console: 'Make-A-Friend 콘솔 버튼이야!',
    lever_1: '레버가 셋이나 있어!', lever_2: '레버가 셋이나 있어!', lever_3: '레버가 셋이나 있어!',
    crate: '천장에 노란 상자가 매달려 있어!',
    flowerDoor: '양귀비 꽃 문이다… “꽃을 찾으라”던 게 이건가?',
    poppyCase: '유리 진열장 안에 인형이 있어…',
    ventEntry: '환기구 입구다! 여기로 뛰어 들어가!',
    sensor: '파란 손 스캐너가 벽에 붙어 있어!', socket: '전원 소켓이 여기 있어.', pole: '전력 기둥이 여기 있네.',
    plank: '캣워크 판이 떠 있어! 당겨야 건너갈 수 있어.', key: '동상 손에 열쇠가 걸려 있어!',
    turnstile: '개찰구가 막혀 있어. 옆 스캐너를 찍어야 해.', nameplate: '허기워기 명판이다…',
  };
  const ALLY_ROLE_NAME = { collector: '수색조', scout: '정찰조', tech: '정비조' };
  // 추격 때 달려갈 탈출로: 환기구 출구 → 외부 캣워크 (플레이어와 같은 방향으로 함께 질주)
  const ALLY_CHASE_EXITS = [
    [104.6, 44.5], [105.6, 44.6], [107.6, 44.2], [109.2, 45.4], [110.4, 48.2], [111.6, 42.6],
    [113.2, 49.8], [115.0, 42.8], [116.8, 48.8], [118.6, 43.4], [120.4, 49.6], [122.0, 44.8], [122.6, 50.4],
  ];
  const ALLY_PATROL_LINES = ['여기엔 없나?', '이쪽 방 확인 중…', '아직 아무것도 없어.', '발자국이 이쪽으로 이어져 있어.', '손전등 밝혀 보자…', '이 구역은 비었어!', '잠깐, 뭐가 움직였는데…', '누가 여기 있었나 봐.'];
  const ALLY_FLEE_LINES = ['꺄악!! 허기다!!', '저기 허기야!!', '환기구로 뛰어!!', '살려줘!!', '뒤에 있어!!', '빨리빨리!!', '이쪽이야!!', '잡히겠어!!'];
  function allyAngDiff(a, b) { let d = (b - a + Math.PI) % (Math.PI * 2); if (d < 0) d += Math.PI * 2; return d - Math.PI; }
  function allyLerpAngle(a, b, t) { return a + allyAngDiff(a, b) * t; }
  function allyLog(a, kind, text) {
    G.allyLog = G.allyLog || [];
    G.allyLog.push({ t: Math.round(G.t * 10) / 10, id: a.id, name: a.name, k: kind, s: text || '' });
    if (G.allyLog.length > 300) G.allyLog.shift();
  }
  function allyBubble(a, text, dur, toLog) {
    if (!a) return;
    a.bubble = text; a.bubbleT = dur || 1.8; a.bubbleDur = dur || 1.8; a.bubbleSeq = (a.bubbleSeq || 0) + 1;
    if (G.allyStats) G.allyStats.bubbles++;
    if (toLog !== false && PT.UI && PT.UI.allyChat) PT.UI.allyChat(a.name, text);
  }
  function setAllyState(a, st) {
    if (a.state === st) return;
    a.state = st;
    if (G.allyStats) G.allyStats.stateChanges++;
    allyLog(a, 'state', st);
  }
  // 머리 위 태그 / HUD에 보여 줄 짧은 상태
  function allyTag(a) {
    if (!a) return '';
    if (a.state === 'down') return '사망';
    if (a.state === 'flee') return '도망 중';
    if (a.state === 'hide') return '숨는 중';
    if (a.state === 'follow') return '지원 중';
    if (a.scanT > 0) return a.actTag || '수색 중';
    if (a.workT > 0) return a.actTag || '점검 중';
    const g = a.goal;
    if (g) {
      if (g.kind === 'fuse') return '퓨즈 찾는 중';
      if (g.kind === 'tape') return '테이프 찾는 중';
      if (g.kind === 'panel') return '퓨즈 장전 중';
      if (g.kind === 'help') return '이동 중';
      if (g.kind === 'inspect' || g.kind === 'patrol') return '이동 중';
    }
    return a.speed > 0.3 ? '이동 중' : '수색 중';
  }
  Game.allyTag = allyTag;
  Game.allyRoleName = function (role) { return ALLY_ROLE_NAME[role] || '수색조'; };

  function allyDistCellOk(field, x, z) {
    const cx = Math.floor(x), cz = Math.floor(z);
    if (cx < 0 || cz < 0 || cx >= Wd.W || cz >= Wd.H) return false;
    return field && field.ok && field.dist[cz * Wd.W + cx] >= 0;
  }
  // 동료 전용 BFS — 셀 중심이 실제로 설 수 있고(canStand) 소품으로 막힌 통로도 피한다 (Wd.field는 격자만 봄)
  // 낮은 개찰구(turnstile)는 플레이어처럼 뛰어넘어 지나갈 수 있게 통행 가능으로 본다
  const ALLY_HOP = { turnstile: 1 };
  function allyStandOK(x, z, r) {
    if (Wd.isBlocked(x, z)) return false;
    if (Wd.isBlocked(x - r, z - r) || Wd.isBlocked(x + r, z - r) || Wd.isBlocked(x - r, z + r) || Wd.isBlocked(x + r, z + r)) return false;
    for (let i = 0; i < Wd.props.length; i++) {
      const p = Wd.props[i]; const s = Wd.propSolid(p);
      if (!s || (p.y && p.y > 0.6)) continue;
      if (ALLY_HOP[p.t]) continue;
      if (Math.abs(p.x - x) < s[0] + r && Math.abs(p.z - z) < s[1] + r) return false;
    }
    return true;
  }
  function allyCellOpen(cx, cz) {
    if (cx < 0 || cz < 0 || cx >= Wd.W || cz >= Wd.H) return false;
    return allyStandOK(cx + 0.5, cz + 0.5, 0.26);
  }
  const allyFieldCache = new Map();
  function allyField(x, z) {
    const sx = Math.floor(x), sz = Math.floor(z);
    const key = sx + ',' + sz + ':' + Wd.fieldVersion;
    const hit = allyFieldCache.get(key);
    if (hit && (G.t - hit.t) < 1.6) return hit.f;
    const dist = new Int16Array(Wd.W * Wd.H).fill(-1);
    const f = { dist, ok: false };
    if (sx < 0 || sz < 0 || sx >= Wd.W || sz >= Wd.H || !allyCellOpen(sx, sz)) { allyFieldCache.set(key, { f, t: G.t }); return f; }
    const q = new Int32Array(Wd.W * Wd.H); let head = 0, tail = 0;
    const si = sz * Wd.W + sx; dist[si] = 0; q[tail++] = si; f.ok = true;
    while (head < tail) {
      const cur = q[head++]; const cx = cur % Wd.W, cz = (cur / Wd.W) | 0; const dd = dist[cur] + 1;
      for (let k = 0; k < 4; k++) {
        const nx = cx + (k === 0 ? 1 : k === 1 ? -1 : 0), nz = cz + (k === 2 ? 1 : k === 3 ? -1 : 0);
        const ni = nz * Wd.W + nx;
        if (dist[ni] !== -1 || !allyCellOpen(nx, nz)) continue;
        if (!allyStandOK((cx + nx) / 2 + 0.5, (cz + nz) / 2 + 0.5, 0.2)) continue;
        dist[ni] = dd; q[tail++] = ni;
      }
    }
    allyFieldCache.set(key, { f, t: G.t });
    if (allyFieldCache.size > 36) { let oldKey = null, ot = 1e18; allyFieldCache.forEach((v, k) => { if (v.t < ot) { ot = v.t; oldKey = k; } }); if (oldKey) allyFieldCache.delete(oldKey); }
    return f;
  }
  // 다음에 향할 이웃 칸(또는 도착점)
  function allyStepToward(a, tx, tz, arriveR) {
    const f = allyField(tx, tz);
    if (!f.ok) return null;
    const cx = Math.floor(a.x), cz = Math.floor(a.z);
    if (cx < 0 || cz < 0 || cx >= Wd.W || cz >= Wd.H) return null;
    const here = f.dist[cz * Wd.W + cx];
    if (here < 0) return null;
    if (U.dist2(a.x, a.z, tx, tz) < (arriveR || 0.6) && Wd.los(a.x, a.z, tx, tz)) return { x: tx, z: tz, arrived: true };
    let best = here + 0.5, bx = -1, bz = -1;
    for (let dx = -1; dx <= 1; dx++) for (let dz = -1; dz <= 1; dz++) {
      if (!dx && !dz) continue;
      const nx = cx + dx, nz = cz + dz;
      if (nx < 0 || nz < 0 || nx >= Wd.W || nz >= Wd.H) continue;
      const ni = nz * Wd.W + nx;
      if (f.dist[ni] < 0) continue;
      if (dx && dz) {
        if (!allyCellOpen(cx + dx, cz) || !allyCellOpen(cx, cz + dz)) continue;
        if (!allyStandOK((cx + nx) / 2 + 0.5, (cz + nz) / 2 + 0.5, 0.2)) continue;
      }
      const v = f.dist[ni] + (dx && dz ? 0.45 : 0);
      if (v < best) { best = v; bx = nx; bz = nz; }
    }
    if (bx < 0) return null;
    return { x: bx + 0.5, z: bz + 0.5, arrived: false };
  }
  function allyReleaseClaim(a) {
    if (a.claimKey && G.allyClaims && G.allyClaims[a.claimKey] === a.id) delete G.allyClaims[a.claimKey];
    a.claimKey = null;
  }
  function allyClaim(key, a) {
    if (!G.allyClaims) G.allyClaims = {};
    const cur = G.allyClaims[key];
    if (cur && cur !== a.id) return false;
    G.allyClaims[key] = a.id;
    a.claimKey = key;
    return true;
  }
  function markAllySpot(key) {
    if (!key) return;
    if (!G.allySpotHeat) G.allySpotHeat = {};
    G.allySpotHeat[key] = G.t;
  }
  // 플레이어의 현재 목표 노드 — 동료 1~2명이 이 주변으로 합류해 확인·지원한다
  function allyHelpTargetId() {
    if (G.chase.active || G.chase.started || G.won) return null;
    const id = G.objNodeId;
    if (!id) return null;
    const n = Wd.node(id);
    if (!n || n.taken || n.hidden) return null;
    if (n.kind === 'door' && n.id !== 'flowerDoor') return null;
    return id;
  }

  // 스폰 지점이 소품·벽에 걸려 BFS가 안 닿으면 가장 가까운 열린 칸으로 살짝 옮겨 준다
  function allyPullToOpen(a) {
    for (let r = 0; r <= 4; r++) {
      for (let dz = -r; dz <= r; dz++) for (let dx = -r; dx <= r; dx++) {
        if (Math.max(Math.abs(dx), Math.abs(dz)) !== r) continue;
        const x = Math.floor(a.x) + dx + 0.5, z = Math.floor(a.z) + dz + 0.5;
        if (!allyCellOpen(Math.floor(x), Math.floor(z))) continue;
        a.x = x; a.z = z; a.y = Wd.groundAt(x, z); a.lastX = x; a.lastZ = z;
        return true;
      }
    }
    return false;
  }
  // 동료가 다음에 할 일을 고른다 — 한 번의 BFS로 지금 닿는 곳만 후보
  function pickAllyGoal(a, i) {
    allyReleaseClaim(a);
    a.workT = 0; a.scanT = 0; a.actTag = '';
    let from = allyField(a.x, a.z);
    if (!from || !from.ok) { if (allyPullToOpen(a)) from = allyField(a.x, a.z); }
    if (!from || !from.ok) { a.goal = null; return; }
    const px = G.player.x, pz = G.player.z;
    const cands = [];
    const push = (kind, x, z, w, extra) => {
      if ((kind === 'patrol' || kind === 'help') && !allyStandOK(x, z, 0.28)) return false;
      const cx = Math.floor(x), cz = Math.floor(z);
      let cells = from.dist[cz * Wd.W + cx];
      let ax = null, az = null;
      if (cells < 0) {
        if (allyCellOpen(cx, cz) || kind === 'patrol' || kind === 'help') return false;
        // 노드가 벽·소품에 걸려 있으면 주변 2칸 안의 닿는 열린 칸을 접근점으로 삼는다
        let bd = 1e9, bx = 0, bz = 0;
        for (let rx = 1; rx <= 2; rx++) {
          for (let dz = -rx; dz <= rx; dz++) for (let dx = -rx; dx <= rx; dx++) {
            if (Math.max(Math.abs(dx), Math.abs(dz)) !== rx) continue;
            const nx = cx + dx, nz = cz + dz;
            if (!allyCellOpen(nx, nz)) continue;
            const dd = from.dist[nz * Wd.W + nx];
            if (dd < 0) continue;
            const val = rx * 10000 + dd;
            if (val < bd) { bd = val; bx = nx; bz = nz; }
          }
        }
        if (bd === 1e9) return false;
        ax = bx + 0.5; az = bz + 0.5;
        cells = from.dist[bz * Wd.W + bx];
      }
      if (cells > 200) return false;
      const dSelf = U.dist2(ax != null ? ax : x, az != null ? az : z, a.x, a.z);
      if (dSelf < 1.1) return false;
      const dPlayer = U.dist2(x, z, px, pz);
      let score = w + 16 / (1 + cells * 0.085) + Math.random() * 2.4;
      if (dPlayer < 2.2) score *= 0.15;
      // 같은 목표·근처에 이미 다른 동료가 서 있으면 감점 → 흩어져 수색
      for (let j = 0; j < G.allies.length; j++) {
        const b = G.allies[j];
        if (b === a || b.state === 'down') continue;
        if (U.dist2(b.x, b.z, x, z) < 2.4) { score *= 0.5; break; }
      }
      const key = (extra && extra.key) ? extra.key : kind + ':' + Math.round(x * 2) + ',' + Math.round(z * 2);
      if (kind === 'patrol' || kind === 'inspect' || kind === 'help') {
        if (G.t - ((G.allySpotHeat && G.allySpotHeat[key]) || -99) < 18) score *= 0.22;
        if (a.recent && a.recent[key] && G.t - a.recent[key] < 12) score *= 0.2;
      }
      cands.push(Object.assign({ kind, x, z, score, key, ax, az }, extra || {}));
      return true;
    };
    const pal = a.role === 'collector' ? 1.3 : a.role === 'tech' ? 1.08 : 1.12;
    Wd.nodes.forEach((n) => {
      if (n.taken || n.hidden) return;
      const key = 'node:' + n.id;
      if (G.allyClaims && G.allyClaims[key] && G.allyClaims[key] !== a.id) return;
      if (n.kind === 'fuse' && n.id.indexOf('fuse_') === 0) {
        push('fuse', n.x, n.z, 13.0 * pal + 3, { nodeId: n.id, key });
      } else if (n.kind === 'tape') {
        push('tape', n.x, n.z, 9.0 * pal, { nodeId: n.id, key });
      } else if (n.kind === 'panel' && G.fusesCarried > 0 && G.panelFill < 4) {
        push('panel', n.x, n.z, 12.5 * (a.role === 'tech' ? 1.25 : 1), { nodeId: n.id, key });
      } else if ((n.kind === 'clue' || n.kind === 'keypad' || n.kind === 'vcr' || n.kind === 'scanner' || n.kind === 'console' || n.kind === 'lever' || n.kind === 'door' || n.kind === 'grabpack' || n.kind === 'case' || n.kind === 'crate' || n.kind === 'key' || n.kind === 'cover' || n.kind === 'breaker' || n.kind === 'keylock' || n.kind === 'vent') && !a.visited[n.id]) {
        if (n.kind === 'grabpack' && n.hand === 'red' && !G.redHandReady) return;
        if (n.kind === 'lever' && !G.consoleOn) return;
        if (n.kind === 'door' && n.id !== 'flowerDoor') return;
        if (n.kind === 'crate' && !G.chase.started) return;
        if (n.kind === 'case' && G.step < 18) return;
        if (n.kind === 'vent' && (!G.scannerUsed || G.chase.started)) return;
        const wInspect = (a.role === 'tech' ? 6.8 : a.role === 'scout' ? 5.8 : 4.2);
        push('inspect', n.x, n.z, wInspect, { nodeId: n.id, key });
      }
    });
    // 플레이어의 현재 목표 주변으로 합류(지원) — 최대 2명
    const helpId = allyHelpTargetId();
    if (helpId && !a.followT) {
      const hn = Wd.node(helpId);
      const wHelp = (a.role === 'tech' ? 8.2 : a.role === 'scout' ? 7.4 : 6.4) * (G.allyStepBurst > 0 ? 1.8 : 1);
      for (let slot = 0; slot < 2; slot++) {
        const hkey = 'help' + slot + ':' + helpId;
        const cur = G.allyClaims && G.allyClaims[hkey];
        if (cur && cur !== a.id) continue;
        let placed = false;
        for (let k = 0; k < 10 && !placed; k++) {
          const ang = (k / 10) * 6.2832 + slot * 0.55 + helpId.length;
          const r = 2.5 + (k % 2) * 0.9;
          const hx = hn.x + Math.cos(ang) * r, hz = hn.z + Math.sin(ang) * r;
          if (!allyStandOK(hx, hz, 0.3)) continue;
          if (push('help', hx, hz, wHelp, { nodeId: helpId, key: hkey })) placed = true;
        }
        if (placed) break;
      }
    }
    // 구역 순찰(수색) 지점 — 지도 전역으로 흩어진다
    for (let k = 0; k < ALLY_SAFE_SPOTS.length; k++) {
      const sp = ALLY_SAFE_SPOTS[(k * 7 + i * 5 + Math.floor(G.t / 13)) % ALLY_SAFE_SPOTS.length];
      const key = 'pt:' + sp[0] + ',' + sp[1];
      if (G.allyClaims && G.allyClaims[key] && G.allyClaims[key] !== a.id) continue;
      const dPl = U.dist2(sp[0], sp[1], px, pz);
      let wRoam = (a.role === 'scout' ? 3.8 : 2.7) + (dPl > 8 ? 1.4 : 0) + (a.role === 'scout' && dPl > 14 ? 1.2 : 0);
      push('patrol', sp[0], sp[1], wRoam, { key });
    }
    if (!cands.length) { a.goal = null; return; }
    cands.sort((x, y) => y.score - x.score);
    const topN = Math.min(4, cands.length);
    let pick = cands[0];
    let sum = 0; for (let k = 0; k < topN; k++) sum += Math.max(0.01, cands[k].score);
    let r = Math.random() * sum;
    for (let k = 0; k < topN; k++) { r -= Math.max(0.01, cands[k].score); if (r <= 0) { pick = cands[k]; break; } }
    if (!allyClaim(pick.key, a)) { a.goal = null; a.think = 0.3; return; }
    a.goal = pick;
    a.actTag = '';
    a.stuckT = 0; a.lastX = a.x; a.lastZ = a.z;
    if (!a.recent) a.recent = {};
    a.recent[pick.key] = G.t;
    if (pick.kind === 'fuse' && Math.random() < 0.6) allyBubble(a, U.pick(['퓨즈 냄새가 나는데…', '퓨즈 찾으러 간다!', '이쪽에 퓨즈 있을 텐데.']), 1.8, false);
    else if (pick.kind === 'help' && Math.random() < 0.7) allyBubble(a, U.pick(['내가 먼저 가서 볼게!', '이쪽 확인하러 갈게!', '같이 가자!']), 1.7, false);
    else if (pick.kind === 'patrol' && Math.random() < 0.22) allyBubble(a, U.pick(['저쪽 구역 살펴볼게.', '다른 방도 확인해 볼게.', '수색하러 간다.']), 1.5, false);
  }

  // 추격 — 허기에게서 멀어지는 탈출로(환기구 출구 → 외부 캣워크)로 질주, 멀어지면 숨는다
  function pickAllyFleeGoal(a) {
    const h = G.huggy;
    let from = allyField(a.x, a.z);
    if (!from || !from.ok) { if (allyPullToOpen(a)) from = allyField(a.x, a.z); }
    const spots = ALLY_CHASE_EXITS.concat(ALLY_SAFE_SPOTS);
    let best = null, bestScore = -1e9;
    if (from && from.ok) {
      for (let k = 0; k < spots.length; k++) {
        const sp = spots[k];
        if (!allyDistCellOk(from, sp[0], sp[1])) continue;
        if (!allyStandOK(sp[0], sp[1], 0.24)) continue;
        const dh = U.dist2(sp[0], sp[1], h.x, h.z);
        const da = U.dist2(sp[0], sp[1], a.x, a.z);
        if (da < 1.6) continue;
        const isExit = k < ALLY_CHASE_EXITS.length;
        const score = Math.min(dh, 45) * 1.0 - da * 0.24 + (isExit ? 11 : 0) + Math.random() * 3.5;
        if (score > bestScore) { bestScore = score; best = sp; }
      }
    }
    if (!best) {
      // 탈출로가 전부 막혔으면 허기 반대 방향으로
      const dx = a.x - h.x, dz = a.z - h.z, m = Math.hypot(dx, dz) || 1;
      best = [a.x + (dx / m) * 4, a.z + (dz / m) * 4];
    }
    a.goal = { kind: 'flee', x: best[0] + U.rand(-0.35, 0.35), z: best[1] + U.rand(-0.35, 0.35) };
    a.fleeT = U.rand(1.5, 2.5);
  }
  function updateAllyChase(a, i, dt) {
    const h = G.huggy;
    const dh = U.dist2(a.x, a.z, h.x, h.z);
    if (a.state !== 'flee' && a.state !== 'hide') {
      allyReleaseClaim(a); a.goal = null; a.scanT = 0; a.workT = 0; a.actTag = '';
      setAllyState(a, 'flee');
      pickAllyFleeGoal(a);
      a.screamT = U.rand(0.05, 0.45);
      a.lastX = a.x; a.lastZ = a.z; a.stuckT = 0;
    }
    // 허기가 가까우면 경고·비명 말풍선
    if (dh < 17 && a.screamT <= 0) {
      a.screamT = U.rand(1.25, 2.3);
      allyBubble(a, U.pick(ALLY_FLEE_LINES), 1.7, Math.random() < 0.35);
    }
    if (a.state === 'hide') {
      a.speed = 0;
      if (dh < 7.5) { setAllyState(a, 'flee'); pickAllyFleeGoal(a); }
      else if (a.chatT <= 0) { a.chatT = U.rand(3.5, 7); allyBubble(a, U.pick(['…숨 죽여.', '여기 조용해…', '아직 안 갔어?', '제발…', '들리지 마라…']), 1.8, false); }
      a.y = Wd.groundAt(a.x, a.z);
      return;
    }
    a.fleeT -= dt;
    if (!a.goal || a.goal.kind !== 'flee' || a.fleeT <= 0) pickAllyFleeGoal(a);
    if (a.goal) {
      const spd = 5.35 + (i % 3) * 0.22;
      const arrived = allyStepMove(a, a.goal.x, a.goal.z, spd, dt);
      a.stuckT += dt;
      if (a.stuckT > 0.7) {
        if (U.dist2(a.x, a.z, a.lastX, a.lastZ) < 0.3) { a.goal = null; a.fleeT = 0; }
        a.stuckT = 0; a.lastX = a.x; a.lastZ = a.z;
      }
      if (a.goal && (arrived || U.dist2(a.x, a.z, a.goal.x, a.goal.z) < 1.1)) {
        if (dh > 9.0) { setAllyState(a, 'hide'); a.speed = 0; a.goal = null; a.chatT = U.rand(1.2, 3.5); allyBubble(a, U.pick(['여기 숨자…!', '숨었다…', '조용히 하자…']), 1.5, false); }
        else pickAllyFleeGoal(a);
      }
    }
    a.y = Wd.groundAt(a.x, a.z);
  }

  function allyCanStand(a, x, z, r) {
    if (!allyStandOK(x, z, r)) return false;
    return Math.abs(Wd.groundAt(x, z) - (a.y || 0)) <= 0.75;
  }
  function allyStepMove(a, tx, tz, spd, dt) {
    if (!allyCanStand(a, a.x, a.z, 0.16)) allyPullToOpen(a);
    const d = U.dist2(a.x, a.z, tx, tz);
    if (d < 0.04) { a.speed = 0; return true; }
    let ang = Math.atan2(tx - a.x, tz - a.z);
    const stepLen = Math.min(spd * dt, d);
    let nx = a.x + Math.sin(ang) * stepLen, nz = a.z + Math.cos(ang) * stepLen;
    let ok = allyCanStand(a, nx, nz, 0.26);
    if (!ok) {
      const s = allyStepToward(a, tx, tz, 0.4);
      if (s) {
        const ta = Math.atan2(s.x - a.x, s.z - a.z);
        const sd = Math.hypot(s.x - a.x, s.z - a.z);
        if (sd > 0.02) {
          const sl = Math.min(spd * dt, Math.max(0.05, sd));
          const mx = a.x + Math.sin(ta) * sl, mz = a.z + Math.cos(ta) * sl;
          if (allyCanStand(a, mx, mz, 0.24)) { ang = ta; nx = mx; nz = mz; ok = true; }
        }
      }
    }
    if (!ok) {
      // 벽에 비벼서라도 옆으로 미끄러진다 (축 분리)
      const ax = a.x + Math.sin(ang) * stepLen, az = a.z + Math.cos(ang) * stepLen;
      if (allyCanStand(a, ax, a.z, 0.24)) { nx = ax; nz = a.z; ok = true; }
      else if (allyCanStand(a, a.x, az, 0.24)) { nx = a.x; nz = az; ok = true; }
    }
    if (ok) {
      a.x = nx; a.z = nz; a.y = Wd.groundAt(a.x, a.z); a.speed = spd;
      if (!(a.scanT > 0)) a.yaw = allyLerpAngle(a.yaw, ang, Math.min(1, dt * 7));
    } else a.speed = 0;
    return false;
  }
  // 좁은 길에서 플레이어를 막지 않게 옆으로 비켜주기 + 동료끼리 겹치지 않게
  function allySeparate(a, i, dt) {
    const p = G.player;
    if (a.state !== 'down') {
      const dx = a.x - p.x, dz = a.z - p.z;
      const dp = Math.hypot(dx, dz);
      if (dp > 0.001 && dp < 1.3) {
        const fx = -Math.sin(p.yaw), fz = -Math.cos(p.yaw);
        const ahead = dx * fx + dz * fz;
        let ux, uz;
        if (ahead > 0.05) {
          const side = (dx * (-fz) + dz * fx) >= 0 ? 1 : -1;
          ux = fx * 0.22 + (-fz) * side; uz = fz * 0.22 + fx * side;
        } else { ux = dx / dp; uz = dz / dp; }
        const um = Math.hypot(ux, uz) || 1; ux /= um; uz /= um;
        const sl = Math.min(3.2 * dt, 0.55);
        const nx = a.x + ux * sl, nz = a.z + uz * sl;
        if (allyCanStand(a, nx, nz, 0.22)) { a.x = nx; a.z = nz; a.y = Wd.groundAt(a.x, a.z); }
      }
    }
    for (let j = 0; j < G.allies.length; j++) {
      if (j === i) continue;
      const b = G.allies[j];
      if (b.state === 'down' || j > i) continue;
      const ex = a.x - b.x, ez = a.z - b.z;
      const ed = Math.hypot(ex, ez);
      if (ed > 0.001 && ed < 0.72) {
        const sl = Math.min(0.6 * dt, 0.4);
        const nx = a.x + (ex / ed) * sl, nz = a.z + (ez / ed) * sl;
        if (allyCanStand(a, nx, nz, 0.2)) { a.x = nx; a.z = nz; }
      }
    }
  }

  function updateAllies(dt) {
    const p = G.player;
    const inChase = G.chase.active && G.huggy && G.huggy.active && G.huggy.mode === 'chase';
    if (!G.allyStats) G.allyStats = { bubbles: 0, stateChanges: 0 };
    if (G.allyLastStep !== G.step) {
      const first = G.allyLastStep == null;
      G.allyLastStep = G.step;
      if (!first && !inChase) {
        G.allies.forEach((a) => {
          if (a.state === 'down') return;
          allyReleaseClaim(a); a.goal = null; a.scanT = 0; a.workT = 0; a.actTag = ''; a.think = U.rand(0.05, 0.45);
        });
        G.allyStepBurst = 7.0;
        const alive = G.allies.filter((a) => a.state !== 'down');
        if (alive.length) {
          const a = alive[Math.floor(Math.random() * alive.length)];
          allyBubble(a, U.pick(['다음 구역이다! 가자!', '새 목표 확인!', '이쪽으로 가자!']), 1.9, false);
        }
      }
    }
    if (G.allyStepBurst > 0) G.allyStepBurst = Math.max(0, G.allyStepBurst - dt);
    G.allyHelpId = inChase ? null : allyHelpTargetId();

    G.allies.forEach((a, i) => {
      if (a.bubbleT > 0) { a.bubbleT -= dt; if (a.bubbleT <= 0) a.bubble = ''; }
      if (a.state === 'down') { a.speed = 0; a.tag = '사망'; return; }
      if (a.followT > 0) a.followT -= dt;
      if (a.screamT > 0) a.screamT -= dt;
      a.chatT = (a.chatT == null ? U.rand(4, 11) : a.chatT) - dt;

      // ---- 추격 ----
      if (inChase) { updateAllyChase(a, i, dt); allySeparate(a, i, dt); a.tag = allyTag(a); return; }

      // 추격이 끝나면 다시 수색
      if (a.state === 'flee' || a.state === 'hide') {
        setAllyState(a, 'explore'); a.goal = null; a.scanT = 0; a.hide = false; allyReleaseClaim(a); a.think = U.rand(0.1, 0.5);
      }
      // ---- 플레이어 명령: "따라와" (일시적) ----
      if (a.followT > 0) {
        if (a.state !== 'follow') { allyReleaseClaim(a); setAllyState(a, 'follow'); a.goal = null; a.scanT = 0; a.workT = 0; a.actTag = ''; }
        const ang = (i / Math.max(1, G.allies.length)) * 6.2832 + 0.6;
        const rad = 1.9 + (i % 5) * 0.42;
        let tx = p.x + Math.cos(ang) * rad, tz = p.z + Math.sin(ang) * rad;
        if (!allyCanStand(a, tx, tz, 0.26)) { tx = p.x + Math.cos(ang) * 1.4; tz = p.z + Math.sin(ang) * 1.4; }
        const d = U.dist2(a.x, a.z, tx, tz);
        if (d > 0.75) allyStepMove(a, tx, tz, Math.min(4.4, 1.8 + d * 1.35), dt);
        else { a.speed = 0; a.yaw = allyLerpAngle(a.yaw, Math.atan2(p.x - a.x, p.z - a.z), Math.min(1, dt * 6)); }
        a.y = Wd.groundAt(a.x, a.z);
        allySeparate(a, i, dt); a.tag = allyTag(a);
        return;
      }
      if (a.state === 'follow') { setAllyState(a, 'explore'); a.goal = null; }

      // ---- 평상시: 자율 수색 ----
      if (a.state !== 'explore') setAllyState(a, 'explore');
      // 도착한 자리에서 손전등을 좌우로 비추며 스캔
      if (a.scanT > 0) {
        a.scanT -= dt; a.speed = 0;
        a.scanEl = (a.scanEl || 0) + dt;
        a.yaw = (a.scanBase || 0) + Math.sin(a.scanEl * 1.9) * 0.72 * (a.scanDir || 1);
        if (a.scanT <= 0) {
          a.scanT = 0; a.yaw = a.scanBase || a.yaw;
          a.goal = null; allyReleaseClaim(a); a.think = U.rand(0.1, 0.5); a.actTag = '';
        }
        a.y = Wd.groundAt(a.x, a.z);
        allySeparate(a, i, dt); a.tag = allyTag(a);
        return;
      }
      if (a.workT > 0) {
        a.workT -= dt; a.speed = 0;
        if (a.workT <= 0) { a.goal = null; allyReleaseClaim(a); a.think = U.rand(0.12, 0.55); a.actTag = ''; }
        a.y = Wd.groundAt(a.x, a.z);
        allySeparate(a, i, dt); a.tag = allyTag(a);
        return;
      }
      if (!a.goal) {
        a.think -= dt;
        if (a.think > 0) { a.speed = 0; allySeparate(a, i, dt); a.tag = allyTag(a); return; }
        pickAllyGoal(a, i);
        if (!a.goal) { a.think = 0.35; a.speed = 0; allySeparate(a, i, dt); a.tag = allyTag(a); return; }
      }
      const g = a.goal;
      const gx = g.ax != null ? g.ax : g.x, gz = g.az != null ? g.az : g.z;
      const d = U.dist2(a.x, a.z, gx, gz);
      const dNode = g.nodeId ? U.dist2(a.x, a.z, g.x, g.z) : d;
      const arrive = g.ax != null ? 0.8 : (g.nodeId ? 1.35 : 0.85);
      const got = d <= arrive || (g.nodeId && dNode <= (g.ax != null ? 2.1 : arrive));
      if (!got) {
        let spd = g.kind === 'patrol' ? (a.role === 'scout' ? 2.8 : 2.5) : g.kind === 'help' ? (G.allyStepBurst > 0 ? 4.5 : 3.5) : g.kind === 'fuse' ? 3.3 : g.kind === 'tape' ? 3.0 : 2.85;
        if (a.role === 'collector') spd += 0.1;
        allyStepMove(a, gx, gz, spd, dt);
        a.stuckT += dt;
        if (a.stuckT > 1.15) {
          if (U.dist2(a.x, a.z, a.lastX, a.lastZ) < 0.3) {
            if (g.nodeId && g.kind === 'inspect') a.visited[g.nodeId] = true;
            a.stuckN = (a.stuckN || 0) + 1;
            if (a.stuckN % 2 === 0) allyPullToOpen(a);   // 계속 막히면 가장 가까운 열린 칸으로 살짝 빼 준다
            allyReleaseClaim(a); a.goal = null; a.think = U.rand(0.08, 0.35); a.speed = 0;
            a.lastX = a.x; a.lastZ = a.z;
            if (a.stuckN % 4 === 0) allyBubble(a, U.pick(['여긴 못 들어가네…', '막혔어, 다른 데 보자.']), 1.4, false);
            a.y = Wd.groundAt(a.x, a.z);
            allySeparate(a, i, dt); a.tag = allyTag(a);
            return;
          }
          a.stuckT = 0; a.lastX = a.x; a.lastZ = a.z;
        }
      } else {
        // ---- 도착: 실제 행동 ----
        a.speed = 0;
        markAllySpot(g.key);
        if (g.kind === 'patrol') {
          a.actTag = '수색 중';
          a.scanBase = a.yaw; a.scanDir = (Math.random() < 0.5 ? -1 : 1); a.scanEl = 0;
          a.scanT = U.rand(2.4, 4.2) * (a.role === 'scout' ? 1.12 : 1);
          if (Math.random() < 0.65) allyBubble(a, U.pick(ALLY_PATROL_LINES), 1.6, false);
        } else if (g.kind === 'help') {
          const n = Wd.node(g.nodeId);
          if (n) a.scanBase = Math.atan2(-(n.x - a.x), -(n.z - a.z));
          else a.scanBase = a.yaw;
          a.actTag = '지원 중';
          a.scanDir = (Math.random() < 0.5 ? -1 : 1); a.scanEl = 0;
          a.scanT = U.rand(2.8, 4.6);
          if (n) {
            const hint = ALLY_HINTS[g.nodeId] || ALLY_HINTS[n.kind];
            allyBubble(a, hint ? hint : U.pick(['이쪽에서 볼게!', '같이 확인하자.', '여기 아직 안 열렸어.']), 2.2, Math.random() < 0.5);
          }
        } else if (g.kind === 'inspect') {
          const n = Wd.node(g.nodeId);
          if (n) a.scanBase = Math.atan2(-(n.x - a.x), -(n.z - a.z));
          else a.scanBase = a.yaw;
          a.actTag = '점검 중';
          a.scanDir = 1; a.scanEl = 0.5; a.scanT = U.rand(1.2, 1.8);
          const hint = n ? (ALLY_HINTS[g.nodeId] || ALLY_HINTS[n.kind]) : null;
          a.visited[g.nodeId] = true;
          if (n && hint) allyBubble(a, hint, 2.3, Math.random() < 0.6);
          else allyBubble(a, U.pick(['여긴 뭐지…?', '잠깐 확인해 보자.', '여기 아직 작동 안 해.']), 1.5, false);
        } else if (g.kind === 'fuse') {
          const n = Wd.node(g.nodeId);
          if (n && !n.taken) {
            n.taken = true; G.fusesCarried++;
            if (A.pickup) A.pickup();
            Game.msg(a.name + '가 퓨즈를 찾았다! (' + G.fusesCarried + '/4)', 3.0);
            allyBubble(a, U.pick(['여기 퓨즈 하나!', '바닥에서 퓨즈 찾았어!', '이거 퓨즈 맞지?']), 2.2, true);
            allyLog(a, 'fuse', g.nodeId);
          }
          allyReleaseClaim(a); a.goal = null; a.think = U.rand(0.1, 0.4);
        } else if (g.kind === 'tape') {
          const n = Wd.node(g.nodeId);
          if (n && !n.taken) {
            n.taken = true; G.tapes[n.color] = true;
            if (A.tapePick) A.tapePick(); else if (A.pickup) A.pickup();
            const nm = { green: '초록', blue: '파란', yellow: '노란', pink: '분홍', gray: '회색' }[n.color] || '';
            Game.msg(a.name + '가 ' + nm + ' VHS 테이프를 찾았다!', 3.0);
            allyBubble(a, nm + ' 테이프다! 찾았다!', 2.2, true);
            if (n.color === 'blue' && G.step < 2) setStep(2);
            allyLog(a, 'tape', g.nodeId);
          }
          allyReleaseClaim(a); a.goal = null; a.think = U.rand(0.15, 0.5);
        } else if (g.kind === 'panel') {
          if (G.fusesCarried > 0 && G.panelFill < 4) {
            const n = chargePanel(a);
            if (n) {
              Game.msg(a.name + '가 제어반에 퓨즈를 끼웠다! (' + G.panelFill + '/4)', 3.0);
              allyBubble(a, '퓨즈 장전! ' + G.panelFill + '/4', 2.0, true);
              allyLog(a, 'panel', '' + G.panelFill);
            }
          }
          allyReleaseClaim(a); a.goal = null; a.think = U.rand(0.15, 0.5);
        }
      }
      a.y = Wd.groundAt(a.x, a.z);
      if (a.chatT <= 0) {
        a.chatT = U.rand(9, 20);
        if (Math.random() < 0.4) allyBubble(a, U.pick(['여기 진짜 폐쇄된 거 맞아?', '동상이 조금 이상한데…', '발소리 들었어?', '조심해, 바닥이 삐걱거려.', '누가 이렇게 어질러 놨어…', '발자국이 계속 이어져 있어.', '플레이타임… 예전엔 여기서 일했겠지.']), 1.8, false);
      }
      allySeparate(a, i, dt);
      a.tag = allyTag(a);
    });
  }

  /* ================= 플레이어 이동 · 점프 · 숙이기 ================= */
  // 넘어갈 수 있는 낮은 장애물(높이 m). PC는 Space 점프 중에만, 모바일은 전진 중 자동으로 넘어간다.
  const VAULT_H = { bench: 0.85, palletStack: 0.95, chair: 0.9, trash: 0.82, barrel: 1.1, toyHeap: 0.55, huggyBox: 0.95, blockLetter: 1.05, conveyorBelt: 1.05, mafBelt: 1.0, desk: 1.15, secDesk: 1.08, giftCounter: 1.15, counterLong: 1.15, turnstile: 0.95 };
  function propVaultHeight(p) {
    if (VAULT_H[p.t] == null) return 0;
    if (p.t === 'conveyorBelt') return (p.y || 0.8) + 0.2;
    if (p.t === 'huggyBox') return p.h || 0.9;
    if (p.t === 'blockLetter') return p.s || 1.05;
    if (p.t === 'desk' || p.t === 'secDesk' || p.t === 'giftCounter' || p.t === 'counterLong') return (p.h || 1.1) + 0.05;
    return VAULT_H[p.t];
  }
  function vaultPropAt(x, z, r) {
    r = r == null ? 0.34 : r;
    for (let i = 0; i < Wd.props.length; i++) {
      const p = Wd.props[i];
      const h = propVaultHeight(p);
      if (!h || h > 1.35) continue;
      if (p.y && p.y > 0.6) continue;
      const s = Wd.propSolid(p);
      if (!s) continue;
      if (Math.abs(p.x - x) < s[0] + r && Math.abs(p.z - z) < s[1] + r) return { p, h, s };
    }
    return null;
  }
  // 장애물을 넘어 착지할 지점까지 계산
  function planVault(dirX, dirZ) {
    const p = G.player;
    const len = Math.hypot(dirX, dirZ) || 1;
    dirX /= len; dirZ /= len;
    let hit = null, hd = 0;
    for (let d = 0.3; d <= 6; d += 0.25) {
      const v = vaultPropAt(p.x + dirX * d, p.z + dirZ * d, 0.32);
      if (v) { hit = v; hd = d; break; }
      if (Wd.isBlocked(p.x + dirX * d, p.z + dirZ * d)) return null;
    }
    if (!hit) return null;
    let landD = hd + 0.5;
    for (let d = hd; d <= 7; d += 0.2) {
      if (!vaultPropAt(p.x + dirX * d, p.z + dirZ * d, 0.42)) { landD = d + 0.6; break; }
      landD = d + 0.6;
    }
    const lx = p.x + dirX * landD, lz = p.z + dirZ * landD;
    if (!Wd.canStand(lx, lz, 0.3) || Wd.isBlocked(lx, lz)) return null;
    const gy = Wd.groundAt(lx, lz);
    if (Math.abs(gy - (p.py || 0)) > 1.0) return null;
    if (vaultPropAt(lx, lz, 0.36)) return null;
    return { x1: lx, z1: lz, h: hit.h, dur: U.clamp(0.34 + landD * 0.09, 0.42, 0.85) };
  }
  function startVault(dirX, dirZ) {
    const p = G.player, plan = planVault(dirX, dirZ);
    if (!plan) return false;
    p.vault = { t: 0, dur: plan.dur, x0: p.x, z0: p.z, x1: plan.x1, z1: plan.z1, h: plan.h, y0: p.py || 0, y1: Wd.groundAt(plan.x1, plan.z1) };
    G.jump = null;
    if (A.jump) A.jump(1);
    if (PT.UI && PT.UI.shake) PT.UI.shake(0.18);
    return true;
  }
  // PC 개인기가 아닌 명령(키)으로 점프 — Space
  Game.jump = function () {
    if (!G.running || G.paused || G.over || G.cut) return;
    const p = G.player;
    if (p.vault) return;
    if (G.jump && G.jump.t < G.jump.dur * 0.85) return;
    G.jump = { t: 0, dur: 0.6, h: 0.9 };
    if (A.jump) A.jump(0);
  };

  function updatePlayer(dt) {
    const p = G.player;
    if (G.cut) { p.speed = 0; return; }
    const mode = G.inputMode || (U.isTouch() ? 'touch' : 'pc');
    // ---- 장애물 넘기(볼트) 진행 중 ----
    if (p.vault) {
      const v = p.vault;
      v.t += dt;
      const k = U.clamp(v.t / v.dur, 0, 1);
      const e = k * k * (3 - 2 * k);
      p.x = U.lerp(v.x0, v.x1, e);
      p.z = U.lerp(v.z0, v.z1, e);
      p.py = U.lerp(v.y0, v.y1, e);
      p.lift = Math.sin(k * Math.PI) * (v.h + 0.3);
      p.bob = 0; p.speed = 4.2;
      G.isRunning = false; G.crouched = false;
      if (k >= 1) {
        p.vault = null; p.lift = 0; p.py = v.y1;
        if (A.land) A.land();
        if (PT.UI && PT.UI.shake) PT.UI.shake(0.14);
      }
      return;
    }
    // ---- 점프(Space) 수직 도약 ----
    let jumpLift = 0;
    if (G.jump) {
      G.jump.t += dt;
      const k = U.clamp(G.jump.t / G.jump.dur, 0, 1);
      jumpLift = Math.sin(k * Math.PI) * G.jump.h;
      if (k >= 1) { G.jump = null; if (A.land) A.land(); }
    }
    p.lift = jumpLift;

    let mx = move.x, mz = move.y;
    // 키보드
    if (keys['w'] || keys['arrowup']) mz -= 1;
    if (keys['s'] || keys['arrowdown']) mz += 1;
    if (keys['a'] || keys['arrowleft']) mx -= 1;
    if (keys['d'] || keys['arrowright']) mx += 1;
    const len = Math.hypot(mx, mz);
    if (len > 1) { mx /= len; mz /= len; }

    // ---- 숙이기: 모바일은 낮은 천장(환기구)에서 자동, PC는 Ctrl(또는 C) 누르는 동안 ----
    const ceilHere = Wd.ceilAt(p.x, p.z);
    const fx0 = -Math.sin(p.yaw), fz0 = -Math.cos(p.yaw);
    const ceilAhead = Wd.ceilAt(p.x + fx0 * 1.1, p.z + fz0 * 1.1);
    let wantCrouch;
    if (mode === 'touch') wantCrouch = ceilHere < 2.5 || (ceilAhead < 2.5 && len > 0.1);
    else wantCrouch = !!(keys['control'] || keys['c']);
    p.crouch = U.damp(p.crouch || 0, wantCrouch ? 1 : 0, 11, dt);
    if (p.crouch < 0.003) p.crouch = 0;
    if (p.crouch > 0.997) p.crouch = 1;
    G.crouched = p.crouch > 0.5;

    const wantRun = (move.run || keys['shift']) && len > 0.1;
    // 달리기 게이지 무제한 — 스태미나가 닳지 않고 항상 가득 찬 상태로 유지된다 (PC Shift · 모바일 조이스틱 75%+ 공통)
    G.stamina = 1;
    G.exhausted = false;
    let speed = wantRun ? 5.6 : 2.9;
    if (p.crouch > 0.02) speed *= wantRun ? (1 - 0.12 * p.crouch) : (1 - 0.3 * p.crouch);
    G.isRunning = wantRun && len > 0.1;

    // 시야 방향 기준 이동 — 카메라가 바라보는 정면(-sin yaw, -cos yaw)이 '앞'
    // 입력 규약: mx>0 오른쪽, mz<0 앞 (W/↑ = -1, 조이스틱 위로 밀기 = -1)
    const yaw = p.yaw;
    const fx = -Math.sin(yaw), fz = -Math.cos(yaw);
    const rx = Math.cos(yaw), rz = -Math.sin(yaw);
    const fwd = -mz;
    const vx = (fx * fwd + rx * mx) * speed;
    const vz = (fz * fwd + rz * mx) * speed;
    const moving = Math.hypot(vx, vz) > 0.05;
    if (moving) {
      const mlen = Math.hypot(vx, vz);
      const nx = p.x + vx * dt, nz = p.z + vz * dt;
      const sx0 = p.x, sz0 = p.z;
      stepMove(nx, nz, dt, vx / mlen, vz / mlen, fwd);
      p.speed = speed;
      // 발소리 — 실제로 땅을 밟을 만큼 움직였을 때만. 달리기 0.36초 · 걷기 0.50초 보폭(숙이면 조금 느리게).
      // 타이머로 한 번에 한 걸음씩만 울려 '타다다닷'처럼 겹치거나 빨라지지 않게 한다.
      const moved = Math.hypot(p.x - sx0, p.z - sz0);
      if (moved > speed * dt * 0.35) {
        G.stepT = (G.stepT || 0) - dt;
        if (G.stepT <= 0) {
          const mat = Wd.matAt(p.x, p.z);
          const surf = mat === 'convey' || mat === 'vent' || mat === 'catwalk' ? 'metal' : mat === 'gift' ? 'carpet' : mat === 'poppyroom' ? 'carpet' : 'stone';
          G.stepT = (G.isRunning ? 0.36 : 0.50) + p.crouch * 0.10;
          A.footstep(surf, G.isRunning);
        }
      } else { G.stepT = 0; }
    } else { p.speed = U.damp(p.speed, 0, 8, dt); G.isRunning = false; G.stepT = 0; }
    p.bob = moving ? Math.sin(G.t * (wantRun ? 14 : 9)) * (wantRun ? 0.055 : 0.03) : U.damp(p.bob, 0, 6, dt);
    // 지면 높이
    const gh = Wd.groundAt(p.x, p.z);
    p.py = U.damp(p.py, gh, 12, dt);
    if (Math.abs(p.py - gh) > 0.05) p.py = U.lerp(p.py, gh, 0.25);
  }

  function stepMove(nx, nz, dt, dirX, dirZ, fwd) {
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
    // PC는 낮은 천장(환기구)을 숙이지 않고는 지나갈 수 없다 — Ctrl(누르고)
    const mode = G.inputMode || (U.isTouch() ? 'touch' : 'pc');
    if (mode === 'pc' && p.crouch < 0.55 && Wd.ceilAt(nx, nz) < 2.35) {
      if (G.msgT <= 0) Game.msg('낮은 천장이다 — Ctrl(또는 C)을 누른 채 숙여서 지나가자.', 2.2);
      return;
    }
    if (!Wd.canStand(nx, nz, 0.32)) {
      // 낮은 장애물: 모바일은 앞으로 밀면 자동 볼트, PC는 Space 점프 — 개찰구는 막힘 없이 앞으로 밀면 자동으로 넘어간다
      const vp = vaultPropAt(nx, nz, 0.36);
      if (vp) {
        const auto = (mode === 'touch' || vp.p.t === 'turnstile') && (fwd || 0) > 0.2 && p.crouch < 0.4;
        if ((auto || G.jump) && startVault(dirX, dirZ)) return;
        if (vp.p.t === 'turnstile' && G.msgT <= 0) Game.msg(Wd.door('lobbyDoor').open ? '개찰구를 넘어가자.' : '개찰구가 잠겨 있다. 옆 벽 파란 손 스캐너에 파란 손을 대자.', 2.2);
      }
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
  const F_KINDS = ['tape', 'vcr', 'grabpack', 'keypad', 'keylock', 'fuse', 'panel', 'console', 'toy', 'scanner', 'door', 'clue', 'turnstile', 'nameplate'];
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
      case 'scanner': return '캣비를 저울에 올리기';
      case 'door': return '문 열기';
      case 'clue': return '기차 색 확인';
      case 'turnstile': return '개찰구 넘기';
      case 'nameplate': return '동상 명판 누르기';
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
        setStep(16);
        Game.msg('환기구 안이다! 계속 달려!', 3);
      }
    }
    // 다리에 도착
    if (G.chase.phase === 2 && p.x > 106 && p.z > 41 && p.z < 52) {
      G.chase.phase = 3;
      setStep(17);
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
      if (A.setBgm) A.setBgm('poppy');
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
    // AI 자동 플레이 — 다른 어떤 처리보다 먼저 입력·시점·오버레이를 제어한다
    if (PT.Auto && PT.Auto.on && PT.Auto.tick) { try { PT.Auto.tick(dt); } catch (e) { if (window.console && console.warn) console.warn('auto', e); } }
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
    if (/따라|모여|붙어|이리|와봐/.test(t)) {
      allies.forEach((a) => { if (a.state !== 'down') { a.followT = 20; if (typeof allyBubble === 'function') allyBubble(a, U.pick(['같이 갈게!', '붙을게!', '금방 가!']), 1.9, false); } });
      replies.push('알겠어, 이리 올게!', '붙을게!', '기다려, 금방 가!');
    } else if (/흩어|탐색|수색|알아서|가서/.test(t)) {
      allies.forEach((a) => { a.followT = 0; if (a.state === 'follow') { a.state = 'explore'; a.goal = null; } if (a.state !== 'down' && typeof allyBubble === 'function') allyBubble(a, U.pick(['알았어, 찾아볼게!', '흩어져서 수색한다!', '내 쪽은 맡아둘게!']), 1.9, false); });
      replies.push('알았어, 각자 찾아볼게!', '흩어져서 수색한다!', '내 쪽은 맡아둘게!');
    } else if (/조심|위험/.test(t)) replies.push('응, 조심할게.', '발밑 조심해.', '무서운데…');
    else if (/뛰|도망|숨어|숨어/.test(t)) replies.push('뛰어!!', '알아, 숨을게!', '숨이 차…');
    else if (/거기|뭐|찾/.test(t)) replies.push('여기 살펴보는 중이야.', '아직 아무것도 못 찾았어.', '뭔가 있을 것 같아…');
    else replies.push('…응?', '들었어.', '여기 어두워.', '무슨 소리야?');
    const alive = allies.filter((a) => a.state !== 'down');
    const who = (alive.length ? alive : allies)[Math.floor(Math.random() * (alive.length || allies.length))];
    const rep = U.pick(replies);
    if (typeof allyBubble === 'function' && who) allyBubble(who, rep, 2.2, false);
    if (PT.UI) PT.UI.allyChat(who.name, rep);
  };
})();
