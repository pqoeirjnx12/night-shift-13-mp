/* 바이스 6 : 레오니다 — 게임 시뮬레이션 코어 */
(function () {
  const VC6 = window.VC6;
  const U = VC6.U;
  const City = VC6.City;
  const Audio = VC6.Audio;

  const VTYPES = {
    sedan: { w: 2.0, l: 4.4, h: 1.35, max: 26, acc: 11, brake: 24, grip: 8.5, turn: 2.3, hp: 120, name: '세단' },
    sports: { w: 2.15, l: 4.6, h: 1.05, max: 40, acc: 19, brake: 28, grip: 10.5, turn: 2.35, hp: 100, name: '스포츠카' },
    muscle: { w: 2.15, l: 4.7, h: 1.28, max: 36, acc: 17, brake: 26, grip: 7.2, turn: 2.2, hp: 130, name: '머슬카' },
    police: { w: 2.1, l: 4.7, h: 1.4, max: 38, acc: 18, brake: 26, grip: 9.5, turn: 2.35, hp: 150, name: '경찰차' },
    motorcycle: { w: 0.85, l: 2.2, h: 1.15, max: 38, acc: 21, brake: 26, grip: 9, turn: 2.9, hp: 55, name: '오토바이' },
    van: { w: 2.4, l: 5.6, h: 2.5, max: 20, acc: 8, brake: 18, grip: 7.5, turn: 1.9, hp: 280, name: '현금 수송차' },
    armored: { w: 2.3, l: 5.0, h: 1.9, max: 28, acc: 12, brake: 24, grip: 8.6, turn: 2.1, hp: 420, name: '장갑차' },
    ambulance: { w: 2.4, l: 5.4, h: 2.5, max: 30, acc: 12.5, brake: 22, grip: 7.8, turn: 2.05, hp: 240, name: '구급차' },
    speedboat: { w: 2.5, l: 6.2, h: 1.5, max: 40, acc: 13, brake: 15, grip: 2.6, turn: 1.5, hp: 210, name: '스피드보트', water: 1 },
    jetski: { w: 1.15, l: 2.9, h: 1.0, max: 34, acc: 17, brake: 17, grip: 3.2, turn: 2.5, hp: 90, name: '제트스키', water: 1 },
    heli: { w: 2.5, l: 8.6, h: 3.0, max: 46, acc: 12, brake: 14, grip: 4, turn: 1.2, hp: 280, name: '헬리콥터', air: 1 },
    plane: { w: 11.0, l: 8.4, h: 2.6, max: 82, acc: 17, brake: 22, grip: 6, turn: 1.35, hp: 240, name: '경비행기', air: 1, plane: 1 }
  };
  VC6.VTYPE = VTYPES;

  const WEAPONS = [
    { id: 'fist', name: '주먹', icon: '👊', dmg: 16, rate: 0.42, range: 2.5, mag: 0, reload: 0, spread: 0, melee: true, sfx: 'fist', tracer: [1, 1, 1] },
    { id: 'pistol', name: '권총', icon: '🔫', dmg: 26, rate: 0.3, range: 65, mag: 12, reload: 1.05, spread: 0.012, sfx: 'pistol', tracer: [1, 0.92, 0.55] },
    { id: 'smg', name: 'SMG', icon: '🔫', dmg: 15, rate: 0.085, range: 48, mag: 30, reload: 1.5, spread: 0.055, sfx: 'smg', tracer: [0.6, 0.95, 1] },
    { id: 'rifle', name: '라이플', icon: '🔫', dmg: 46, rate: 0.52, range: 95, mag: 6, reload: 1.75, spread: 0.008, sfx: 'rifle', tracer: [1, 0.6, 0.85] },
    { id: 'shotgun', name: '샷건', icon: '🔫', dmg: 15, rate: 0.82, range: 34, mag: 6, reload: 2.1, spread: 0.075, pellets: 8, sfx: 'shotgun', tracer: [1, 0.78, 0.38], knock: 1.9 },
    { id: 'bat', name: '야구방망이', icon: '🏏', dmg: 42, rate: 0.55, range: 3.1, mag: 0, reload: 0, spread: 0, melee: true, sfx: 'bat', tracer: [1, 1, 1], knock: 2.4 },
    { id: 'grenade', name: '수류탄', icon: '💣', dmg: 0, rate: 0.95, range: 0, mag: 4, reload: 0, spread: 0, proj: 'grenade', sfx: 'throw', tracer: [1, 1, 1] },
    { id: 'molotov', name: '화염병', icon: '🔥', dmg: 0, rate: 1.1, range: 0, mag: 3, reload: 0, spread: 0, proj: 'molotov', sfx: 'throw', tracer: [1, 1, 1] },
    // ---- 중화기 · 폭발 무기 (기존 무기 휠 뒤에 이어 붙는다) ----
    { id: 'lmg', name: '기관총', icon: '🔫', dmg: 25, rate: 0.072, range: 88, mag: 100, reload: 2.5, spread: 0.03, sfx: 'lmg', tracer: [1, 0.82, 0.36], pierce: 2, structMul: 1.0, heavy: 1, recoil: 0.42 },
    { id: 'minigun', name: '미니건', icon: '🌀', dmg: 17, rate: 0.036, range: 78, mag: 300, reload: 3.4, spread: 0.05, sfx: 'minigun', tracer: [1, 0.74, 0.28], pierce: 2, structMul: 0.85, heavy: 1, spinup: 1, recoil: 0.3 },
    { id: 'rpg', name: '바주카포', icon: '🚀', dmg: 0, rate: 1.3, range: 0, mag: 6, reload: 0, spread: 0, proj: 'rocket', sfx: 'rocket', tracer: [1, 1, 1], heavy: 1 },
    { id: 'gl', name: '유탄발사기', icon: '💣', dmg: 0, rate: 0.62, range: 0, mag: 8, reload: 0, spread: 0, proj: 'ugrenade', sfx: 'gl', tracer: [1, 1, 1], heavy: 1 },
    { id: 'flamer', name: '화염방사기', icon: '🔥', dmg: 4.6, rate: 0.036, range: 13, mag: 220, reload: 2.6, spread: 0, sfx: 'flame', tracer: [1, 0.6, 0.25], flame: 1, structMul: 0.35, heavy: 1 },
    { id: 'c4', name: 'C4 폭탄', icon: '🧨', dmg: 0, rate: 0.5, range: 0, mag: 4, reload: 0, spread: 0, proj: 'c4', sfx: 'click', tracer: [1, 1, 1], heavy: 1 }
  ];
  VC6.WEAPONS = WEAPONS;

  const SHIRTS = [[0.98, 0.45, 0.65], [0.2, 0.85, 0.95], [0.98, 0.82, 0.3], [0.6, 0.4, 1], [0.3, 0.9, 0.6], [0.98, 0.55, 0.3], [0.92, 0.92, 0.92], [0.85, 0.3, 0.3], [0.25, 0.5, 0.95]];
  const SHIRT_COP = [0.16, 0.28, 0.62], SHIRT_GANG = [0.55, 0.12, 0.72], SHIRT_GUARD = [0.35, 0.1, 0.15], SHIRT_BOSS = [1.0, 0.75, 0.15], SHIRT_PLAYER = [0.95, 0.95, 0.98];
  VC6.SHIRTS = { SHIRTS, SHIRT_COP, SHIRT_GANG, SHIRT_GUARD, SHIRT_BOSS, SHIRT_PLAYER };

  const G = (VC6.G = {
    t: 0, phase: 0.712, dayLen: 300, started: false, paused: false, renderMode: '3d',
    cam: { yaw: Math.PI / 2, elev: 0.26, dist: 7, shake: 0, lastManual: -9, fovKick: 0 },
    input: { mx: 0, mz: 0, gas: 0, brake: 0, steer: 0, boost: false, drift: false, fire: false, jump: false, sprint: false, roll: false, cover: false, heroSwitch: false },
    keys: {},
    pointer: { active: false, x: 0, y: 0, down: false, movedT: -9 },
    player: null, vehicles: [], people: [], remote: [], fx: [], tracers: [], pickups: [], markers: [], missions: [],
    weather: { rain: 0, target: 0, wet: 0, nextT: U.rand(30, 70), wind: 0.3, flash: 0 },
    heroes: null, activeHero: 'lucia', reportT: 0, lastKnown: null, eventT: 30,
    nextId: 1, humans: 1, wantedCd: 0, hurtFlash: 0, hitMark: 0, hitMarkEnemy: false,
    chaserSpawnT: 1.5, toastFn: null, citReplaceT: 5, godMode: false, playerId: 'host'
  });
  const Game = (VC6.Game = {});

  // ---------- 작은 헬퍼 ----------
  function toast(text, kind) {
    if (G.toastFn) G.toastFn(text, kind || 'info');
  }
  Game.toast = toast;
  function updateMarker() {}

  Game.todInfo = function (ph) {
    ph = ((ph % 1) + 1) % 1;
    if (ph >= 0.26 && ph < 0.68) return { night: 0, sunset: 0, name: '낮', icon: '☀️' };
    if (ph >= 0.68 && ph < 0.80) return { night: U.smoothstep(0.68, 0.8, ph) * 0.85, sunset: Math.sin(((ph - 0.68) / 0.12) * Math.PI), name: '노을', icon: '🌅' };
    if (ph >= 0.80 || ph < 0.24) return { night: 1, sunset: 0, name: '밤', icon: '🌙' };
    return { night: 1 - U.smoothstep(0.24, 0.28, ph), sunset: 0.35, name: '새벽', icon: '🌄' };
  };

  function loadMoney() {
    try {
      const raw = localStorage.getItem('vc6_money');
      if (raw == null) return 750;
      return Math.max(0, parseInt(raw, 10) || 0);
    } catch (e) { return 750; }
  }
  function loadClothes() {
    try {
      const o = JSON.parse(localStorage.getItem('vc6_clothes') || 'null');
      if (o && typeof o.shirt === 'number') return { shirt: o.shirt, style: o.style || 0 };
    } catch (e) {}
    return { shirt: 98, style: 0 };
  }
  function saveClothes() {
    try { localStorage.setItem('vc6_clothes', JSON.stringify(G.player.clothes)); } catch (e) {}
  }
  function saveMoney() {
    try { localStorage.setItem('vc6_money', String(Math.round(G.player.money))); } catch (e) {}
  }
  Game.addMoney = function (n, silent) {
    const p = G.player; if (!p) return;
    p.money = Math.max(0, p.money + n);
    saveMoney();
    if (!silent && n > 0) { toast('💵 +' + U.money(n), 'cash'); Audio.play('cash'); }
  };

  // ---------- 플레이어 ----------
  // ---------- 신 모드 (God Mode) ----------
  G.god = { on: false, invincible: false, ammo: false, stamina: false, superJump: false, fly: false, onePunch: false, speed: 1, gravity: 1 };
  function godToggle(key) {
    const gd = G.god;
    if (key === 'all') {
      gd.on = !gd.on;
      gd.invincible = gd.ammo = gd.stamina = gd.superJump = gd.fly = gd.onePunch = gd.on;
      toast(gd.on ? '⚡ 신 모드 ON — 무적 · 무한탄약 · 비행 · 원펀치' : '신 모드 OFF', gd.on ? 'good' : 'info');
      return gd.on;
    }
    gd[key] = !gd[key];
    gd.on = gd.invincible && gd.ammo && gd.stamina && gd.superJump && gd.fly && gd.onePunch;
    const names = { invincible: '무적', ammo: '무한 탄약', stamina: '무한 스태미나', superJump: '슈퍼 점프', fly: '비행', onePunch: '원펀치' };
    toast((gd[key] ? '⚡ ' : '· ') + names[key] + ' ' + (gd[key] ? 'ON' : 'OFF'), 'info');
    return gd[key];
  }
  Game.godToggle = godToggle;

  // ---------- 채팅 자연어 명령 실행기 ----------
  const PLACE_ALIAS = {
    '공항': [-150, 146], 'airport': [-150, 146], '늪': [-66, -186], 'swamp': [-66, -186],
    '해변': [100, 30], 'beach': [100, 30], '다운타운': [-60, -80], 'downtown': [-60, -80],
    '도장': [30, -14], '체육관': [30, -14], '헬스장': [105, 57], '짐': [105, 57],
    '피어': [150, 100], 'pier': [150, 100], '경찰서': [-22, 4], '마트': [-50, 98]
  };
  function num(txt, dflt) {
    const m = String(txt).match(/(-?\d+(?:\.\d+)?)\s*(만|천|k|m)?/i);
    if (!m) return dflt;
    let v = parseFloat(m[1]);
    if (m[2] === '만') v *= 10000;
    else if (m[2] === '천') v *= 1000;
    else if (m[2] === 'k') v *= 1000;
    else if (m[2] === 'm') v *= 1000000;
    return v;
  }
  function whereAmI() {
    const p = G.player;
    return { x: p.inCar ? p.inCar.x : p.x, z: p.inCar ? p.inCar.z : p.z };
  }
  Game.command = function (text) {
    const raw = String(text || '').trim();
    if (!raw) return false;
    const t0 = raw.toLowerCase();
    const p = G.player;
    const here = whereAmI();
    const SB = VC6.Sandbox || {};
    const say = (m, k) => { toast(m, k || 'good'); return true; };
    // 돈
    if (/(돈|현금|머니|money|cash)/.test(t0) && !/(수배|차|경찰)/.test(t0)) {
      const n = num(t0, 10000);
      Game.addMoney(Math.round(n));
      return say('💰 $' + Math.round(n).toLocaleString() + ' 지급 (현금 $' + Math.round(p.money) + ')');
    }
    // 건물 실내 입장 ("편의점 들어가")
    if (VC6.Interior && VC6.Interior.command && VC6.Interior.command(t0)) return true;
    // 수배 조절 — '수배' 안의 '배'(보트)보다 반드시 먼저 읽는다
    if (/수배/.test(t0) && !/경찰차/.test(t0)) {
      if (/해제|클리어|풀|없애|지워|풀어/.test(t0)) {
        p.stars = 0; p.evadeT = 0;
        for (const q of G.people) if (q.kind === 'cop') { q.state = 'leave'; q.leaveT = 4; q.aggroT = 0; }
        for (const v of G.vehicles) if (v.ai && v.ai.kind === 'chase') { v.ai = null; v.siren = false; v.retireT = 6; }
        return say('✔ 수배 해제');
      }
      const n = U.clamp(Math.round(num(t0, 2)), 1, 5);
      p.stars = n; p.evadeT = 0; G.chaserSpawnT = 0;
      for (const q of G.people) if (q.kind === 'cop' && q.alive) { q.aggroT = Math.max(q.aggroT || 0, 20); if (q.state !== 'chase') { q.state = 'chase'; q.lastSeen = { x: p.x, z: p.z }; } }
      return say('★ 수배 단계 → ' + p.stars + ' — 경찰 추격 시작', 'warn');
    }
    // 신 모드
    if (/(신\s*모드|갓\s*모드|god)/.test(t0)) return say(godToggle('all') ? '⚡ 신 모드 ON' : '신 모드 OFF');
    if (/무적|invinc/.test(t0)) return say(godToggle('invincible') ? '🛡 무적 ON' : '무적 OFF');
    if (/(무한|인피니트).*(탄|총알|ammo)/.test(t0) || /무한탄약/.test(t0)) return say(godToggle('ammo') ? '🔫 무한 탄약 ON' : '무한 탄약 OFF');
    if (/무한.*(스태|기력|지구력)/.test(t0)) return say(godToggle('stamina') ? '🫁 무한 스태미나 ON' : 'OFF');
    if (/슈퍼\s*점프|superjump/.test(t0)) return say(godToggle('superJump') ? '🦘 슈퍼 점프 ON' : 'OFF');
    if (/(비행|날기|플라이|fly|노클립)/.test(t0)) return say(godToggle('fly') ? '🕊 비행 ON — Space 상승 / Shift 하강' : '비행 OFF');
    if (/원펀치|한방|onepunch/.test(t0)) return say(godToggle('onePunch') ? '👊 원펀치 ON' : 'OFF');
    // 차량 소환
    const carMap = [
      [/스포츠|슈퍼카|sports/, 'sports'], [/머슬|muscle/, 'muscle'], [/경찰차|police/, 'police'],
      [/장갑|armored|탱크/, 'armored'], [/구급|ambulance/, 'ambulance'], [/수송|van|밴/, 'van'],
      [/오토바이|바이크|motor/, 'motorcycle'], [/세단|sedan|승용/, 'sedan']
    ];
    if (/(차|자동차|카|car|vehicle)/.test(t0) && !/경찰\s*출동/.test(t0)) {
      let kind = 'sports';
      for (const [re, k] of carMap) if (re.test(t0)) kind = k;
      const v = SB.callVehicle ? (SB.callVehicle(kind), kind) : null;
      return say('🚗 ' + (VC6.VTYPE[kind] ? VC6.VTYPE[kind].name : kind) + ' 소환');
    }
    if (/헬기|헬리콥터|heli/.test(t0)) { if (SB.callVehicle) SB.callVehicle('heli'); return say('🚁 헬기 소환'); }
    if (/(보트|제트스키|boat|jetski)/.test(t0) || (/(^|\s)배(\s|$)/.test(t0) && !/수배/.test(t0))) { if (SB.callVehicle) SB.callVehicle('jetski'); return say('🚤 보트 소환'); }
    // 경찰 / 수배
    if (/경찰|police|cop/.test(t0)) {
      if (/소환|불러|출동|보내/.test(t0)) { if (SB.call911) SB.call911('police'); return say('🚔 경찰 출동 요청'); }
      const n = U.clamp(Math.round(num(t0, 2)), 0, 5);
      p.stars = n; p.evadeT = 0;
      if (n > 0) for (const q of G.people) if (q.kind === 'cop' && q.alive) { q.aggroT = Math.max(q.aggroT || 0, 20); q.state = 'chase'; }
      return say('★ 수배 단계 → ' + p.stars);
    }
    // 시간 / 날씨
    if (/아침|morning/.test(t0)) { G.phase = 0.34; return say('🌅 아침으로'); }
    if (/노을|저녁|석양|sunset/.test(t0)) { G.phase = 0.74; return say('🌇 노을로'); }
    if (/밤|night/.test(t0)) { G.phase = 0.9; return say('🌙 밤으로'); }
    if (/새벽|dawn/.test(t0)) { G.phase = 0.2; return say('🌄 새벽으로'); }
    if (/비|rain|폭우/.test(t0)) {
      if (SB.setWeather) SB.setWeather(/폭우|천둥|storm/.test(t0) ? 'storm' : 'rain');
      else if (SB.S) SB.S.weather.kind = /폭우/.test(t0) ? 'storm' : 'rain';
      return say('🌧 비를 내린다');
    }
    if (/맑|개|clear|해떠/.test(t0)) { if (SB.setWeather) SB.setWeather('clear'); return say('☀️ 맑음'); }
    // 순간이동
    if (/(순간이동|텔레포트|tp|이동|가줘|워프)/.test(t0)) {
      let dest = null;
      for (const k in PLACE_ALIAS) if (t0.includes(k)) dest = PLACE_ALIAS[k];
      const nums = t0.match(/-?\d+(?:\.\d+)?/g);
      if (!dest && nums && nums.length >= 2) dest = [parseFloat(nums[0]), parseFloat(nums[1])];
      if (!dest) return say('📍 장소를 모르겠다 — 예: "공항으로 순간이동", "텔레포트 30 -20"', 'warn');
      if (p.inCar) { p.inCar.x = dest[0]; p.inCar.z = dest[1]; p.inCar.vx = p.inCar.vz = 0; }
      p.x = dest[0]; p.z = dest[1]; p.y = 0; p.vx = p.vz = 0;
      return say('✨ (' + Math.round(dest[0]) + ', ' + Math.round(dest[1]) + ') 로 이동');
    }
    // 건물 파괴 / 복구 (전면 파괴 시스템)
    if (/도시\s*복구|전체\s*복구|다\s*복구|원상\s*복구|복구|rebuild|repair/.test(t0) && !/(차|차량|수리\s*비)/.test(t0)) {
      if (VC6.Destruct && VC6.Destruct.repairAll) { const n = VC6.Destruct.repairAll(); return say('🏗 도시 복구 완료 — 건물 ' + n + '채·가로시설 원상복구'); }
      return say('복구할 파괴 시스템이 없다', 'warn');
    }
    if (/(건물|빌딩|고층|타워|약국|호텔|도시|싹다|전부).*(파괴|붕괴|무너|터뜨|부서|철거|날려)/.test(t0) || /^(건물\s*붕괴|붕괴|철거)$/.test(t0)) {
      if (VC6.Destruct && VC6.Destruct.collapseNear) {
        const n = VC6.Destruct.collapseNear(here.x, here.z, 55);
        return say(n ? '💥 건물 ' + n + '채 붕괴' : '근처에 무너뜨릴 건물이 없다', n ? 'warn' : 'info');
      }
      return false;
    }
    // 중화기 붕괴 방지: 무기 장착 명령보다 '붕괴'가 먼저 읽히도록 위에서 처리함
    // 폭발 / 학살
    if (/(폭발|터뜨|폭파|explode)/.test(t0)) {
      let n = 0;
      for (const v of G.vehicles) {
        if (v.dead || v.controlled) continue;
        if (U.dist(v.x, v.z, here.x, here.z) < 45) { explodeVehicle(v, 'player'); n++; }
      }
      burst(here.x, 1.0, here.z, 26, [1, 0.6, 0.2], 9, 0.6, 'glow', 0.7);
      shakeCam(0.8);
      return say('💥 주변 차량 ' + n + '대 폭발');
    }
    if (/(죽여|학살|전멸|kill|처치)/.test(t0)) {
      let n = 0;
      for (const q of G.people) {
        if (!q.alive || q.sparFoe) continue;
        if (U.dist(q.x, q.z, here.x, here.z) < 40) { killPerson(q, 'player'); n++; }
      }
      return say('💀 주변 인물 ' + n + '명 제압');
    }
    if (/(중력|gravity)/.test(t0)) {
      G.god.gravity = num(t0, 1);
      return say('🌍 중력 ×' + G.god.gravity);
    }
    if (/(속도|speed)/.test(t0)) {
      G.god.speed = U.clamp(num(t0, 1), 0.2, 4);
      return say('🏃 이동 속도 ×' + G.god.speed);
    }
    if (/(체력|최대체력|hp)/.test(t0) && !/무한/.test(t0)) {
      const n = num(t0, 200);
      p.maxHp = n; p.hp = n;
      return say('❤️ 최대 체력 ' + n);
    }
    if (/(근력|힘|스트렝스|strength)/.test(t0)) {
      p.stats = p.stats || { str: 0, sta: 0, hp: 0 };
      p.stats.str = U.clamp(num(t0, 50), 0, 50);
      if (VC6.Sandbox && VC6.Sandbox.statLevels) VC6.Sandbox.statLevels(p);
      return say('💪 근력 강화 (Lv.' + (1 + Math.floor(p.stats.str / 5)) + ')');
    }
    if (/(무기|weapon|총)/.test(t0)) {
      const map = [[/미니건|개틀링|minigun/, 9], [/바주카|로켓|rpg|rocket/, 10], [/유탄|그레네이드|gl/, 11], [/화염\s*방사|화방|불꽃\s*분사|flame/, 12], [/c4|씨\s*포|원격\s*폭탄|폭탄/, 13], [/기관총|lmg/, 8], [/권총|피스톨|pistol/, 1], [/smg|기관단총/, 2], [/라이플|rifle/, 3], [/샷건|shotgun/, 4], [/방망이|bat/, 5], [/수류탄|grenade/, 6], [/화염병|molotov/, 7], [/주먹|fist/, 0]];
      let idx = 1;
      for (const [re, i] of map) if (re.test(t0)) idx = i;
      p.weapon = idx;
      return say('🔫 ' + VC6.WEAPONS[idx].name + ' 장착');
    }
    if (/(저장|세이브|save)/.test(t0)) { saveGame(); return say('💾 저장 완료'); }
    if (/(불러|로드|load)/.test(t0)) { loadGame(); applyHeroState(G.activeHero, true); return say('💾 저장 불러오기'); }
    if (/(격투|도장|스파링|체육관)/.test(t0)) { if (SB.sparPanel) { SB.sparPanel(); return true; } }
    if (/(헬스|훈련|운동|벤치|샌드백)/.test(t0)) { if (SB.doTrain) { SB.doTrain(/지구력|러닝/.test(t0) ? 'run' : /체력|샌드백/.test(t0) ? 'bag' : 'bench'); return true; } }
    return false;
  };

  // ---------- 두 주인공 · 자동 저장 ----------
  const SAVE_KEY = 'vc6_save_v3';
  const HEROES = {
    lucia: { name: '루시아', shirt: 98, style: 3, start: { x: City.SPAWN.x, z: City.SPAWN.z, h: Math.PI / 2 }, blurb: '오션 비치 출신' },
    jason: { name: '제이슨', shirt: 98, style: 1, start: { x: -22, z: 8, h: 0 }, blurb: '다운타운 출신' }
  };
  VC6.HEROES = HEROES;

  function defaultHeroState(key) {
    const H = HEROES[key];
    return { x: H.start.x, z: H.start.z, h: H.start.h, money: key === 'lucia' ? 750 : 500, weapon: 1, clothes: { shirt: 98, style: H.style }, stars: 0 };
  }

  function ensureHeroes() {
    if (G.heroes) return;
    G.heroes = { lucia: defaultHeroState('lucia'), jason: defaultHeroState('jason') };
    G.properties = { safehouse: true, loft: false, garage: false };
  }

  function saveGame() {
    try {
      ensureHeroes();
      const p = G.player;
      const st = G.heroes[G.activeHero] || defaultHeroState(G.activeHero);
      st.x = p.x; st.z = p.z; st.h = p.h; st.money = p.money; st.weapon = p.weapon;
      st.clothes = p.clothes || st.clothes; st.stars = p.stars;
      const data = {
        v: 3, hero: G.activeHero, heroes: G.heroes, props: G.properties,
        upgrades: G.upgrades || {}, ts: Date.now()
      };
      localStorage.setItem(SAVE_KEY, JSON.stringify(data));
      return true;
    } catch (e) { return false; }
  }
  Game.saveGame = saveGame;

  function loadGame() {
    try {
      const raw = localStorage.getItem(SAVE_KEY);
      if (!raw) return false;
      const d = JSON.parse(raw);
      if (!d || d.v !== 3) return false;
      G.heroes = d.heroes || { lucia: defaultHeroState('lucia'), jason: defaultHeroState('jason') };
      G.properties = d.props || { safehouse: true, loft: false, garage: false };
      G.upgrades = d.upgrades || {};
      G.activeHero = d.hero || 'lucia';
      return true;
    } catch (e) { return false; }
  }
  Game.loadGame = loadGame;

  function applyHeroState(key, keepPos) {
    ensureHeroes();
    const H = HEROES[key], st = G.heroes[key] || defaultHeroState(key);
    const p = G.player;
    p.name = H.name;
    p.money = st.money != null ? st.money : p.money;
    p.weapon = st.weapon || 1;
    p.clothes = st.clothes || { shirt: 98, style: H.style };
    p.stars = 0; p.evadeT = 0;
    if (!keepPos) { p.x = st.x; p.z = st.z; p.h = st.h; p.y = 0; p.vx = 0; p.vz = 0; }
    p.inCar = null;
    p.hp = p.maxHp;
    G.activeHero = key;
    saveMoney();
    try { localStorage.setItem('vc6_clothes', JSON.stringify(p.clothes)); } catch (e) {}
    G.cam.lastManual = -9;
  }

  function switchHero() {
    ensureHeroes();
    const p = G.player;
    if (p.dead) return;
    if (p.inCar) { toast('🚗 차에서 내린 뒤 주인공을 바꿀 수 있다', 'warn'); return; }
    // 현재 상태 저장
    const cur = G.heroes[G.activeHero] || defaultHeroState(G.activeHero);
    cur.x = p.x; cur.z = p.z; cur.h = p.h; cur.money = p.money; cur.weapon = p.weapon; cur.clothes = p.clothes; cur.stars = p.stars;
    G.heroes[G.activeHero] = cur;
    const next = G.activeHero === 'lucia' ? 'jason' : 'lucia';
    applyHeroState(next, false);
    saveGame();
    Audio.play('click');
    toast('👤 ' + HEROES[next].name + '(으)로 전환 — 소지금 $' + Math.round(p.money), 'good');
    if (VC6.UI && VC6.UI.flashHero) VC6.UI.flashHero(next);
  }
  Game.switchHero = switchHero;

  function makePlayer() {
    return {
      x: City.SPAWN.x, z: City.SPAWN.z, y: 0, vy: 0, h: 0, vx: 0, vz: 0, hp: 100, maxHp: 100, armor: 0,
      money: loadMoney(), stars: 0, evadeT: 0, weapon: 1, mag: WEAPONS.map((w) => w.mag || 0), reloadT: 0, reloading: false,
      fireCd: 0, inCar: null, dead: false, deadT: 0, hurtT: 0, regenT: 0, aimDir: 0, punchT: 0,
      name: '나', netId: 'host', walkPhase: 0, lastShotT: -9, kills: 0,
      swim: false, stamina: 100, maxStamina: 100, drownT: 0, onRoof: 0, fallFrom: 0, clothes: loadClothes(),
      poseDebug: null, invuln: 0, coverMode: false, rollT: 0, rollCd: 0, hero: 'lucia',
      stats: { str: 0, sta: 0, hp: 0 }, trainT: 0, trainKind: null, fightStyle: 'brawl', styles: {}, comboN: 0, spin: 0, recoil: 0
    };
  }

  function addFx(f) { if (G.fx.length < 600) G.fx.push(f); }
  function burst(x, y, z, n, color, speed, size, kind, life) {
    for (let i = 0; i < n; i++) {
      const a = Math.random() * Math.PI * 2, v = speed * (0.3 + Math.random() * 0.7);
      addFx({
        x, y, z, vx: Math.cos(a) * v, vy: (Math.random() - 0.3) * speed * 0.9, vz: Math.sin(a) * v,
        life: life * (0.6 + Math.random() * 0.7), max: life, size: size * (0.6 + Math.random() * 0.7),
        color, kind: kind || 'glow', grav: kind === 'smoke' ? -1.2 : 6
      });
    }
  }
  function ringFx(x, y, z, r0, r1, color, life) {
    addFx({ x, y, z, ring: true, r0, r1, life, max: life, color, size: 1, kind: 'ring' });
  }
  function sparks(x, y, z, color) {
    burst(x, y, z, 4, color || [1, 0.8, 0.4], 4, 0.22, 'glow', 0.25);
  }
  function shakeCam(a) { G.cam.shake = Math.min(1.2, G.cam.shake + a); }
  Game.shakeCam = shakeCam;

  // ---------- 차량 생성 ----------
  function makeVehicle(type, color, x, z, h, opts) {
    const T = VTYPES[type];
    opts = opts || {};
    const v = {
      id: G.nextId++, type, color: U.hex(color), x, z, h: h || 0, vx: 0, vz: 0, hp: T.hp, maxHp: T.hp,
      y: opts.y || 0, vy: 0, airspeed: 0, waterSpray: 0,
      dead: false, wreckT: 0, ai: null, controlled: false, driver: null, cops: 0, siren: false,
      boostMeter: 100, hitFlash: 0, missionId: opts.missionId || null, tag: opts.tag || null,
      home: opts.home ? { x, z, h: h || 0, y: opts.y || 0 } : null, lastSfx: 0, stuckT: 0, revT: 0, rpm: 0, fireT: 0
    };
    G.vehicles.push(v);
    return v;
  }
  Game.makeVehicle = makeVehicle;

  // ---------- 주민 이름 · 개별 대사 ----------
  const NPC_SUR = ['김', '이', '박', '최', '정', '강', '조', '윤', '장', '임', '한', '오', '서', '신', '권', '황', '안', '송', '류', '홍'];
  const NPC_GM = ['민준', '서준', '도윤', '시우', '주원', '하준', '지호', '지훈', '준서', '현우', '건우', '우진', '선우', '유찬', '재민', '태양', '성민', '동현', '민재', '승우', '정훈', '상철', '영호', '광수', '기태', '진호', '태준'];
  const NPC_GF = ['서연', '서윤', '지우', '하윤', '수아', '지민', '예은', '채원', '다은', '유나', '민서', '소율', '지안', '하은', '연우', '은지', '미영', '순자', '영희', '정숙', '현주', '혜진', '수진', '보람', '나래', '가영'];
  const SAY_A = ['안녕하세요!', '어디 가세요?', '오늘 하루 어때요?', '점심 드셨어요?', '요즘 어떻게 지내요?', '이 근처 카페 괜찮더라고요.', '퇴근하고 한잔할래요?', '어제 뉴스 보셨어요?', '주말에 뭐 하세요?', '날씨 진짜 좋네요!', '바빠 보이시네요!'];
  const SAY_B = ['네, 안녕하세요!', '출근하는 길이에요.', '그러게요, 좋은 하루예요.', '아직이요. 뭐 먹을까 고민 중이에요.', '그럭저럭요, 하하.', '좀 피곤하긴 해요.', '저도 가봤어요, 커피가 맛있죠.', '좋죠! 연락드릴게요.', '잠깐 봤어요. 놀랍던데요.', '푹 쉬려고요.', '주말엔 바다에 가려고요.'];
  const SAY_GREET = ['안녕하세요!', '오, 반가워요!', '좋은 하루 보내세요!', '어머, 안녕하세요~', '여기서 뵙네요!'];
  const SAY_GREET2 = ['어! 또 뵙네요!', '안녕하세요~ 반가워요!', '또 만났네요!'];
  const SAY_PANIC = ['으악!', '꺄아악!', '사람 살려!', '뭐야 저거!', '도망쳐!', '무서워!', '총소리야?!'];
  const SAY_COLLAPSE = ['건물이 무너져요!', '으악, 건물이다!', '저리 비켜요!', '큰일 났다!'];
  const SAY_WAIT = ['빨간불이네…', '언제 바뀌지?', '기다려야겠다.', '저 차들 좀 봐.'];
  const SAY_TAUNT = ['뭐요? 비켜요!', '건방지긴…', '누가 저기 좀!', '싸우자고? 어이없네.', '저리 가요!'];
  const SAY_COMPL = ['아, 고마워요!', '칭찬 감사해요~', '후훗, 기분 좋네요!', '네? 하하, 고마워요.'];
  const SAY_REPORT = ['경찰에 신고할게요!', '누가 좀 신고해 주세요!', '저 사람 위험해요!', '당장 112에 전화해야겠다!'];
  const SAY_ASK = ['그냥 동네 한 바퀴 산책 중이에요.', '바람 쐬러 나왔어요.', '이 근처 구경하고 있어요.', '오늘 좀 한가하네요.', '날 좋아서 걸어 다녀요.'];
  function npcNameTag() {
    const g = Math.random() < 0.5;
    return NPC_SUR[Math.floor(Math.random() * NPC_SUR.length)] + (g ? NPC_GM : NPC_GF)[Math.floor(Math.random() * (g ? NPC_GM : NPC_GF).length)];
  }
  function npcSay(p, text, sec, kind) {
    if (!p || !p.alive || !text) return;
    p.say = text; p.sayT = sec || 2.8; p.sayKind = kind || '';
  }
  Game.npcSay = npcSay;

  // ---------- 사람 생성 ----------
  function addPerson(kind, x, z, o) {
    o = o || {};
    const p = {
      id: G.nextId++, kind, role: o.role || '', x, z, y: 0, h: o.h || 0, vx: 0, vz: 0,
      hp: o.hp || 40, maxHp: o.hp || 40, alive: true, deadT: 0, state: o.state || 'idle',
      shirt: o.shirt != null ? o.shirt : U.randInt(0, SHIRTS.length - 1), skin: U.randInt(0, 2),
      speed: o.speed || 1.55, cd: U.rand(0.2, 1.2), aggroT: 0, panicT: 0, panicX: 0, panicZ: 0,
      home: o.home || { x, z }, route: null, car: o.car || null, shootT: U.rand(0.6, 1.8),
      strafe: Math.random() < 0.5 ? 1 : -1, strafeT: U.rand(1, 2.5), leaveT: 0, phase: U.rand(0, 6), walkPhase: 0,
      hasGun: !!o.hasGun, dmg: o.dmg || 6, sway: U.rand(0, 6),
      name: o.name || ((kind === 'citizen' || kind === 'cop') ? npcNameTag() : ''),
      rel: 0, say: '', sayT: 0, sayKind: '', greetCd: U.rand(4, 12), talkLine: '', talkTurn: false, nextSay: 0
    };
    G.people.push(p);
    if (kind === 'citizen') assignRoute(p, x, z);
    return p;
  }
  Game.addPerson = addPerson;

  function assignRoute(p, ax, az) {
    // 가장 가까운 블록의 인도로 배정
    let bi = 0, bj = 0, best = 1e9;
    for (let i = 0; i < City.RX.length - 1; i++) {
      for (let j = 0; j < City.RZ.length - 1; j++) {
        const cx = (City.RX[i] + City.RX[i + 1]) / 2, cz = (City.RZ[j] + City.RZ[j + 1]) / 2;
        const d = Math.abs(cx - (ax != null ? ax : p.x)) + Math.abs(cz - (az != null ? az : p.z));
        if (d < best) { best = d; bi = i; bj = j; }
      }
    }
    p.route = { i: bi, j: bj, s: Math.random(), dir: Math.random() < 0.5 ? 1 : -1 };
  }

  function citizenPerimeter(r) {
    const x0 = City.RX[r.i] + 7.5, x1 = City.RX[r.i + 1] - 7.5, z0 = City.RZ[r.j] + 7.5, z1 = City.RZ[r.j + 1] - 7.5;
    return { x0, x1, z0, z1, W: x1 - x0, H: z1 - z0, per: 2 * (x1 - x0 + (z1 - z0)) };
  }
  function routePoint(r) {
    const q = citizenPerimeter(r);
    const d = r.s * q.per;
    let x, z, h;
    if (d < q.W) { x = q.x0 + d; z = q.z0; h = 0; }
    else if (d < q.W + q.H) { x = q.x1; z = q.z0 + (d - q.W); h = Math.PI / 2; }
    else if (d < 2 * q.W + q.H) { x = q.x1 - (d - q.W - q.H); z = q.z1; h = Math.PI; }
    else { x = q.x0; z = q.z1 - (d - 2 * q.W - q.H); h = -Math.PI / 2; }
    if (r.dir < 0) h += Math.PI;
    return { x, z, h, q };
  }

  // ---------- 충돌 헬퍼 ----------
  function collideWorldCircle(x, z, r, opts) {
    if (VC6.Interior && VC6.Interior.isInside && VC6.Interior.isInside()) return VC6.Interior.collide(x, z, r);
    opts = opts || {};
    const feetY = opts.feetY || 0;
    const allowWater = !!opts.allowWater;
    let px = 0, pz = 0, nx = 0, nz = 0, hit = false;
    for (let i = 0; i < City.colliders.length; i++) {
      const rc = City.colliders[i];
      if (rc.h != null && feetY > rc.h - 0.35) continue; // 지붕 위/위층은 통과
      if (x < rc.x0 - r - 1 || x > rc.x1 + r + 1 || z < rc.z0 - r - 1 || z > rc.z1 + r + 1) continue;
      const h = U.circleRect(x + px, z + pz, r, rc);
      if (h) { px += h.px; pz += h.pz; nx = h.nx; nz = h.nz; hit = true; }
    }
    // 물 경계 / 부두
    let wx = x + px, wz = z + pz;
    if (allowWater) return hit ? { px, pz, nx, nz } : null;
    if (wx > City.OCEAN_X - r * 0.6) {
      if (wz >= City.PIER.z0 + r * 0.5 && wz <= City.PIER.z1 - r * 0.5) {
        if (wx > City.PIER.x1 - 1.2 - r) { px -= wx - (City.PIER.x1 - 1.2 - r); nx = -1; nz = 0; hit = true; }
      } else {
        px -= wx - (City.OCEAN_X - r * 0.6); nx = -1; nz = 0; hit = true;
        wx = x + px;
      }
    } else if (wz > City.PIER.z0 && wz < City.PIER.z1 && wx > City.PIER.x0 - 6 && wx < City.PIER.x0 + 1) {
      // 부두 입구 밖으로 못 나가게 (부두 안에서 옆으로)
      if (wx > City.PIER.x0 + 1) {
        if (wz < City.PIER.z0 + r) { pz += (City.PIER.z0 + r) - wz; nz = 1; hit = true; }
        if (wz > City.PIER.z1 - r) { pz -= wz - (City.PIER.z1 - r); nz = -1; hit = true; }
      }
    }
    if (wx > City.OCEAN_X && wz > City.PIER.z0 && wz < City.PIER.z1) {
      if (wz < City.PIER.z0 + r) { pz += (City.PIER.z0 + r) - wz; hit = true; }
      if (wz > City.PIER.z1 - r) { pz -= wz - (City.PIER.z1 - r); hit = true; }
    }
    wx = U.clamp(x + px, -164, 196);
    wz = U.clamp(z + pz, -168, 182);
    if (wx !== x + px) { nx = wx > x ? -1 : 1; hit = true; px = wx - x; }
    if (wz !== z + pz) { nz = wz > z ? -1 : 1; hit = true; pz = wz - z; }
    return hit ? { px, pz, nx, nz } : null;
  }

  function rayColliders(x0, z0, x1, z1) {
    let best = 2, hitRc = null;
    const bx0 = Math.min(x0, x1), bx1 = Math.max(x0, x1), bz0 = Math.min(z0, z1), bz1 = Math.max(z0, z1);
    for (let i = 0; i < City.colliders.length; i++) {
      const rc = City.colliders[i];
      if (rc.h != null && rc.h < 0.35) continue; // 무너진 잔해(낮은 충돌박스)는 총알이 넘어간다
      if (rc.x1 < bx0 || rc.x0 > bx1 || rc.z1 < bz0 || rc.z0 > bz1) continue;
      const t = U.segRect(x0, z0, x1, z1, rc);
      if (t >= 0 && t < best) { best = t; hitRc = rc; }
    }
    return best <= 1 ? { t: best, rc: hitRc } : null;
  }
  Game.rayColliders = rayColliders;

  function rayCircle(x0, z0, dx, dz, cx, cz, r) {
    // 단위 방향 (dx,dz), 반환: 거리 or -1
    const ox = cx - x0, oz = cz - z0;
    const b = ox * dx + oz * dz;
    if (b < 0) return -1;
    const d2 = ox * ox + oz * oz - b * b;
    if (d2 > r * r) return -1;
    const t = b - Math.sqrt(r * r - d2);
    return t >= 0 ? t : b;
  }

  // ---------- 초기 도시 채우기 ----------
  function clearWorld() {
    G.vehicles.length = 0; G.people.length = 0; G.remote.length = 0;
    G.fx.length = 0; G.tracers.length = 0; G.pickups.length = 0; G.markers.length = 0;
    G.nextId = 1; G.wantedCd = 0; G.chaserSpawnT = 1.2; G.hitMark = 0; G.hurtFlash = 0;
    G.gang = []; G.missionCars = {}; G.vanGuards = [];
  }

  function spawnParked() {
    for (const pk of City.parked) {
      const v = makeVehicle(pk.type, pk.color, pk.x, pk.z, pk.h, { tag: pk.tag || 'parked', home: true });
      if (pk.tag === 'spawn') G.spawnCar = v;
    }
  }

  function lanePointAt(axis, road, dir, sVal) {
    return axis === 'x' ? { x: sVal, z: road + dir * 3 } : { x: road - dir * 3, z: sVal };
  }

  function spawnTrafficCar(axis, road, dir, sVal, type, isPatrol) {
    const lp = lanePointAt(axis, road, dir, sVal);
    const h = axis === 'x' ? (dir > 0 ? 0 : Math.PI) : (dir > 0 ? Math.PI / 2 : -Math.PI / 2);
    let color;
    if (isPatrol) color = [0.92, 0.94, 0.98];
    else color = U.choice([[0.95, 0.95, 0.95], [0.2, 0.75, 0.95], [1.0, 0.8, 0.2], [0.9, 0.3, 0.35], [0.55, 0.4, 0.95], [0.95, 0.55, 0.25], [0.25, 0.85, 0.65], [0.15, 0.15, 0.2]]);
    const v = makeVehicle(isPatrol ? 'police' : type, color, lp.x, lp.z, h, { tag: 'traffic' });
    v.ai = { kind: 'traffic', axis, road, dir, s: sVal, speed: 8, cruise: isPatrol ? 12 : 10, decided: false, plan: null, turning: null };
    const d = addPerson('driver', lp.x, lp.z, { hp: 40, shirt: isPatrol ? 0 : undefined, car: v, h });
    if (isPatrol) { d.shirt = 0; }
    v.driver = d;
    v.patrol = !!isPatrol;
    return v;
  }

  function spawnInitialTraffic() {
    const RX = City.RX, RZ = City.RZ;
    const defs = [
      ['x', 0, -1, -30], ['x', -80, 1, -110], ['x', 40, -1, 70], ['x', 80, 1, 20],
      ['z', 10, 1, -60], ['z', -30, -1, 70], ['z', 50, 1, -20], ['z', -70, 1, 40], ['z', 90, -1, 60]
    ];
    const types = ['sedan', 'muscle', 'sports', 'sedan', 'sedan', 'muscle', 'sedan', 'sports', 'sedan'];
    for (let i = 0; i < defs.length; i++) {
      const d = defs[i];
      spawnTrafficCar(d[0], d[1], d[2], d[3], types[i], false);
    }
    // 순찰 경찰차 2대
    spawnTrafficCar('x', 40, 1, -40, null, true);
    spawnTrafficCar('z', -30, -1, 30, null, true);
  }

  function spawnCitizens(n) {
    for (let i = 0; i < n; i++) spawnCitizenRandom();
  }
  function spawnCitizenRandom() {
    for (let tries = 0; tries < 30; tries++) {
      const i = U.randInt(0, City.RX.length - 2), j = U.randInt(0, City.RZ.length - 2);
      if (i === 4 && j === 2) continue; // 공원은 별도
      const r = { i, j, s: Math.random(), dir: Math.random() < 0.5 ? 1 : -1 };
      const pt = routePoint(r);
      // 플레이어 근처(20m 이내)엔 스폰하지 않음
      if (Math.hypot(pt.x - City.SPAWN.x, pt.z - City.SPAWN.z) < 26) continue;
      const p = addPerson('citizen', pt.x, pt.z, { hp: 40, h: pt.h });
      p.route = r;
      return p;
    }
    const pt = routePoint({ i: 2, j: 1, s: 0.3, dir: 1 });
    const p = addPerson('citizen', pt.x, pt.z, { hp: 40 });
    p.route = { i: 2, j: 1, s: 0.3, dir: 1 };
    return p;
  }

  function spawnGangs() {
    const cx = City.CLUB.x, cz = City.CLUB.z;
    const offs = [[-6, 1.5, 'thug'], [2, 2.5, 'boss'], [7, 0.5, 'thug'], [-2, -1.5, 'thug']];
    for (const [dx, dz, role] of offs) {
      const boss = role === 'boss';
      const p = addPerson('gang', cx + dx, cz + dz, {
        hp: boss ? 150 : 80, role, state: 'idle', h: U.rand(-Math.PI, Math.PI),
        hasGun: true, dmg: boss ? 9 : 5, home: { x: cx + dx, z: cz + dz }
      });
      p.shirt = boss ? -2 : -1;
      G.gang.push(p);
    }
  }

  function spawnStationCops() {
    const st = City.POLICE;
    for (let i = 0; i < 2; i++) {
      const p = addPerson('cop', st.front.x + i * 4 - 2, 12, { hp: 70, state: 'idle', shirt: -3, hasGun: true, dmg: 6, home: { x: st.front.x + i * 4 - 2, z: 12 } });
      p.shirt = -3;
    }
  }

  function setupMissions() {
    G.missions = City.missions.map((m) => ({ id: m.id, type: m.type, name: m.name, desc: m.desc, reward: m.reward, x: m.x, z: m.z, state: 'idle', cd: 0, stage: 0, carId: null, vanId: null, targets: [], timer: 0 }));
  }

  Game.initWorld = function () {
    clearWorld();
    G.player = makePlayer();
    setupMissions();
    spawnParked();
    spawnBus();
    const v2 = spawnBus(); v2.busData.i = 3; v2.x = BUS_ROUTE[3][0]; v2.z = BUS_ROUTE[3][1];
    // 길거리 파이터 (근접 결투 신청 가능)
    for (const [fx, fz] of [[14, 6], [-34, -6], [54, 44]]) {
      const q = addPerson('citizen', fx, fz, { hp: 90, state: 'idle', home: { x: fx, z: fz }, speed: 1.2 });
      q.role = 'fighter'; q.fighter = true; q.shirt = 8; q.hp = 90; q.maxHp = 90;
    }
    spawnInitialTraffic();
    spawnCitizens(12);
    spawnGangs();
    spawnStationCops();
    G.phase = 0.712;
    G.t = 0;
    G.cam.yaw = 0;
    G.cam.dist = 7;
    G.humans = 1;
  };

  // ---------- 인원(최대 30명) 관리 ----------
  Game.countPeople = function () {
    let n = G.humans;
    for (const p of G.people) if (p.alive && p.kind !== 'driver') n++;
    for (const v of G.vehicles) {
      if (v.dead) continue;
      if (v.ai && v.ai.kind === 'chase') n += v.ai.cops || 0;
      if (v.driver && v.driver.alive) n++;
    }
    return n;
  };

  function enforceBudget() {
    const cap = 30;
    let total = Game.countPeople();
    if (total <= cap) return;
    // Cap 초과 시: 플레이어에게서 먼 시민부터 정리
    const px = G.player.x, pz = G.player.z;
    const civs = G.people.filter((p) => p.alive && p.kind === 'citizen' && p.panicT <= 0);
    civs.sort((a, b) => U.dist2(b.x, b.z, px, pz) - U.dist2(a.x, a.z, px, pz));
    for (const c of civs) {
      if (total <= cap) break;
      if (U.dist(c.x, c.z, px, pz) < 45) continue;
      c.alive = false; c.despawn = true;
      total--;
    }
    if (total > cap) {
      // 그래도 넘으면 가장 먼 비활성 시민 제거
      for (const c of civs) {
        if (total <= cap) break;
        if (!c.alive) continue;
        c.alive = false; c.despawn = true; total--;
      }
    }
  }

  // ---------- 총격/피해 ----------
  function findNearestVehicleTo(x, z, maxD, filter) {
    let best = null, bd = maxD || 1e9;
    for (const v of G.vehicles) {
      if (v.dead) continue;
      if (filter && !filter(v)) continue;
      const d = Math.hypot(v.x - x, v.z - z) - VTYPES[v.type].l * 0.3;
      if (d < bd) { bd = d; best = v; }
    }
    return best;
  }
  Game.findNearestVehicleTo = findNearestVehicleTo;

  function nearestIdleMission(x, z, r) {
    let best = null, bd = r;
    for (const m of G.missions) {
      if (m.state !== 'idle' || m.cd > 0) continue;
      const d = Math.hypot(m.x - x, m.z - z);
      if (d < bd) { bd = d; best = m; }
    }
    return best;
  }
  Game.nearestIdleMission = nearestIdleMission;

  Game.getPrompt = function () {
    const p = G.player; if (!p || p.dead || !G.started) return null;
    if (p.inCar) return { kind: 'exit', label: '하차', icon: '🚪', key: 'E' };
    const m = nearestIdleMission(p.x, p.z, 3.0);
    const v = findNearestVehicleTo(p.x, p.z, 4.6);
    if (m && (!v || Math.hypot(m.x - p.x, m.z - p.z) <= Math.hypot(v.x - p.x, v.z - p.z))) {
      return { kind: 'mission', id: m.id, label: '미션 수락 — ' + m.name, icon: '📋', key: 'E' };
    }
    if (v) return { kind: 'enter', id: v.id, label: VTYPES[v.type].name + ' 탑승', icon: '🚗', key: 'E' };
    return null;
  };

  Game.tryContext = function () {
    const p = G.player; if (!p || p.dead || !G.started || G.paused) return;
    if (p.inCar) { exitCar(); return; }
    const m = nearestIdleMission(p.x, p.z, 3.0);
    const v = findNearestVehicleTo(p.x, p.z, 4.6);
    if (m && (!v || Math.hypot(m.x - p.x, m.z - p.z) <= Math.hypot(v.x - p.x, v.z - p.z))) {
      acceptMission(m);
    } else if (v) {
      enterCar(v);
    }
  };

  function enterCar(v) {
    const p = G.player;
    if (v.dead) return;
    // 운전자 처리
    if (v.driver) {
      const drv = v.driver;
      v.driver = null;
      if (drv.alive) {
        if (v.type === 'police') {
          // 경찰 운전자를 하차시켜 추격관으로
          drv.kind = 'cop'; drv.car = null; drv.state = 'chase'; drv.hp = 70; drv.maxHp = 70; drv.hasGun = true; drv.dmg = 6; drv.shootT = 0.8;
          const side = sideSpot(v, 1);
          drv.x = side.x; drv.z = side.z; drv.aggroT = 60;
        } else {
          drv.kind = 'citizen'; drv.car = null; drv.state = 'flee'; drv.panicT = 8 + Math.random() * 3; drv.panicX = v.x; drv.panicZ = v.z; drv.hp = 40; drv.maxHp = 40;
          drv.x = v.x + 2; drv.z = v.z; assignRoute(drv, v.x, v.z);
          // 운전자는 놀라 문 옆에 서서 소리치다 도망간다
          drv.cowering = Math.random() < 0.5;
          drv.act = 'think'; drv.actT = 0; drv.pose = drv.cowering ? 'cower' : 'talk';
          drv.panicT = drv.cowering ? 1.6 : drv.panicT;
          drv.facing = v.x;
        }
      }
      if (v.ai && v.ai.kind === 'traffic' && v.patrol) addWanted(1, '경찰차 탈취');
      else if (v.type !== 'police') addWanted(1, '차량 탈취');
      Audio.play('horn', { vol: 0.7 });
    }
    if (v.ai) v.ai = null;
    p.inCar = v; v.controlled = true; v.boostMeter = 100; p.swim = false;
    v.doorT = 1; v.enterT = 1;
    Audio.play('door', { vol: 0.55 });
    const T0 = VTYPES[v.type];
    if (T0.air) toast('🚁 Shift(BOOST) 상승 · Space(DRIFT) 하강 · W 전진 · A/D 회전 — 착륙은 Shift/Space로 고도 조절', 'info');
    if (T0.water) toast('🌊 ' + T0.name + ' 시동 — 가속(W)으로 달리면 물보라가 튀다', 'info');
    G.cam.lastManual = -9;
    if (v.missionId === 'm1') { const m = getMission('m1'); if (m && m.state === 'active') m.stage = 1; }
    Game.emitShot && 0;
  }

  function sideSpot(v, sign) {
    const r = { x: -Math.sin(v.h) * sign, z: Math.cos(v.h) * sign };
    const T = VTYPES[v.type];
    return { x: v.x + r.x * (T.w * 0.5 + 1.1), z: v.z + r.z * (T.w * 0.5 + 1.1) };
  }

  function exitCar(forced) {
    const p = G.player, v = p.inCar; if (!v) return;
    if (!forced && VTYPES[v.type].air && v.y > 2.4) { toast('🚁 착륙 후에 하차할 수 있다', 'warn'); return; }
    p.inCar = null; v.controlled = false;
    if (!forced) {
      const cands = [sideSpot(v, -1), sideSpot(v, 1), { x: v.x - Math.cos(v.h) * 3.4, z: v.z - Math.sin(v.h) * 3.4 }];
      let placed = null;
      for (const c of cands) {
        if (!collideWorldCircle(c.x, c.z, 0.45, { feetY: v.y || 0 })) { placed = c; break; }
      }
      if (!placed) placed = cands[0];
      p.x = placed.x; p.z = placed.z;
      const T = VTYPES[v.type];
      if (T.water) p.x = Math.max(p.x, City.OCEAN_X + 0.8);
      if (!T.air && !T.water && p.x > City.OCEAN_X - 1 && !City.inPier(p.x, p.z)) p.x = City.OCEAN_X - 1;
      const gy = (VC6.Sandbox && VC6.Sandbox.groundAt) ? VC6.Sandbox.groundAt(p.x, p.z, (v.y || 0) + 0.6) : 0;
      p.y = Math.max(0, gy); p.vy = 0; p.vx = 0; p.vz = 0;
      p.h = v.h;
    }
    v.vx *= 0.5; v.vz *= 0.5;
    v.doorT = 1;
    Audio.play('door', { vol: 0.45 });
  }
  Game.exitCar = exitCar;

  function addWanted(n, reason, force) {
    const p = G.player; if (!p || p.dead) return;
    if (!force && G.wantedCd > 0) return;
    const before = p.stars;
    G.timeSinceCrime = 0;
    p.stars = Math.min(5, p.stars + n);
    G.wantedCd = 1.1; p.evadeT = 0;
    if (VC6.Sandbox && VC6.Sandbox.socialEvent) VC6.Sandbox.socialEvent('crime');
    if (p.stars > before) {
      toast('★'.repeat(p.stars) + ' 수배 — ' + reason, 'warn');
      Audio.play('star');
      shakeCam(0.15);
    }
  }
  Game.addWanted = addWanted;

  function applyPlayerDamage(dmg, srcX, srcZ) {
    const p = G.player;
    if (G.god.invincible) return;
    if (p.invuln > 0.05) dmg *= 0.35;
    else if (p.coverMode) dmg *= 0.5;
    if (!p || p.dead || G.godMode) return;
    // 방탄복: 피해의 70%를 먼저 흡수
    if (p.armor > 0) {
      const abs = Math.min(p.armor, dmg * 0.7);
      p.armor -= abs; dmg -= abs;
      if (p.armor < 0.5) p.armor = 0;
    }
    p.hp -= dmg; p.hurtT = 0.4; p.regenT = 0; G.hurtFlash = 1;
    Audio.play('hurt');
    shakeCam(0.12);
    if (p.hp <= 0) playerDie();
  }
  Game.applyPlayerDamage = applyPlayerDamage;

  function playerDie() {
    const p = G.player;
    p.dead = true; p.deadT = 3.0; p.hp = 0; p.stars = 0; p.evadeT = 0; p.armor = 0;
    if (p.inCar) { exitCar(true); }
    const lost = Math.min(p.money, 200);
    if (lost > 0) { p.money -= lost; saveMoney(); }
    toast(lost > 0 ? '🏥 병원으로 후송됐다… (-' + U.money(lost) + ')' : '🏥 병원으로 후송됐다…', 'warn');
    G.deathInfo = { lost };
    burst(p.x, 0.4, p.z, 10, [1, 0.3, 0.3], 4, 0.5, 'glow', 0.5);
    // 추격대 정리
    for (const cp of G.people) if (cp.kind === 'cop' && cp.state === 'chase') { cp.state = 'leave'; cp.leaveT = 0.1 + Math.random() * 1.5; }
    for (const v of G.vehicles) if (v.ai && v.ai.kind === 'chase') { v.ai = null; v.siren = false; v.retireT = 8; }
  }

  function respawnPlayer() {
    const p = G.player;
    p.dead = false; p.hp = p.maxHp; p.x = City.SPAWN.x; p.z = City.SPAWN.z; p.y = 0; p.vx = 0; p.vz = 0; p.vy = 0;
    p.h = 0; p.reloadT = 0; p.reloading = false; p.fireCd = 0; p.swim = false; p.stamina = 100; p.drownT = 0;
    for (let i = 1; i < WEAPONS.length; i++) p.mag[i] = WEAPONS[i].mag;
    G.cam.yaw = 0;
    G.deathInfo = null;
    toast('🏥 퇴원 완료 — 다시 시작!', 'good');
  }

  function killPerson(person, by) {
    if (!person.alive) return;
    person.alive = false; person.deadT = 8; person.state = 'dead'; person.vx = 0; person.vz = 0;
    burst(person.x, 0.6, person.z, 5, [0.9, 0.2, 0.3], 2.5, 0.35, 'glow', 0.4);
    if (by === 'player') {
      G.player.kills++;
      if (person.kind === 'citizen') addWanted(1, '시민 살해');
      else if (person.kind === 'cop') addWanted(1, '경관 살해');
      else if (person.kind === 'gang') {
        const amt = person.role === 'boss' ? 150 : 40;
        G.pickups.push({ x: person.x, z: person.z, amount: amt, life: 30, vy: 0, phase: Math.random() * 6 });
        const m = getMission('m2');
        if (m && m.state === 'active') {
          const left = m.targets.map(getPerson).filter((t) => t && t.alive).length;
          m.prog = m.targets.length - left;
          if (m.prog >= m.targets.length) completeMission(m);
        }
      }
    }
    if (person.kind === 'citizen' && by === 'player' && G.player.stars === 0) {
      // 첫 살해 — 확실히 별 하나
      addWanted(1, '시민 살해', true);
    }
  }

  function applyDamagePerson(person, dmg, by) {
    if (!person || !person.alive) return;
    person.hp -= dmg;
    person.hitFlash = 0.15;
    sparks(person.x, 1.0, person.z, [1, 0.35, 0.35]);
    Audio.play('hit', { vol: 0.5 });
    if (person.kind === 'citizen') {
      person.panicT = 7; person.panicX = G.player.x; person.panicZ = G.player.z; person.state = 'flee';
      if (by === 'player') addWanted(1, '시민 공격');
    } else if (person.kind === 'cop') {
      person.state = 'chase'; person.aggroT = 60;
      if (by === 'player') addWanted(1, '경관 공격');
    } else if (person.kind === 'gang') {
      person.aggroT = 30;
      for (const g of G.gang) if (g.alive && Math.hypot(g.x - person.x, g.z - person.z) < 22) g.aggroT = 30;
    }
    if (person.hp <= 0) killPerson(person, by);
  }
  Game.applyDamagePerson = applyDamagePerson;

  function getPerson(id) { return G.people.find((p) => p.id === id); }
  function getMission(id) { return G.missions.find((m) => m.id === id); }
  function getVehicle(id) { return G.vehicles.find((v) => v.id === id); }

  function panicNear(x, z, radius, tx, tz) {
    let screamed = false;
    for (const p of G.people) {
      if (!p.alive || p.kind !== 'citizen') continue;
      if (U.dist2(p.x, p.z, x, z) < radius * radius) {
        if (p.panicT <= 0) screamed = true;
        p.panicT = 6 + Math.random() * 4; p.panicX = tx; p.panicZ = tz; p.state = 'flee';
        p.armsUp = true;
        // 가까이 있으면 웅크리고, 조금 멀면 도망 — 상황에 따라 다르게 반응
        const near2 = U.dist(p.x, p.z, x, z) < radius * 0.45;
        p.cowering = near2 && Math.random() < 0.55;
        if (p.cowering) { p.pose = 'cower'; p.panicT = 2.6 + Math.random() * 2.4; }
        p.act = 'walk'; p.actT = 0;
        if (p.partner) { const o = p.partner; if (o && o.partner === p) { o.partner = null; o.act = 'walk'; } p.partner = null; }
        if (p.bench) { p.bench.takenBy = null; p.bench = null; }
        // 가까이 있는 사람은 비명/말풍선으로 반응
        if (!p.say || p.sayT <= 0) {
          const pool = radius >= 40 ? SAY_COLLAPSE : SAY_PANIC;
          npcSay(p, pool[Math.floor(Math.random() * pool.length)], 2.4 + Math.random() * 1.2, 'shout');
        }
      }
    }
    // 군중 비명 (가까운 한 명만)
    if (screamed && Audio.ctx) {
      const d = U.dist(x, z, G.player.x, G.player.z);
      Audio.play('scream', { vol: U.clamp(1 - d / 45, 0.15, 1) });
    }
  }

  function damageVehicle(v, dmg, by) {
    if (!v || v.dead) return;
    v.hp -= dmg; v.hitFlash = 0.15;
    if (by === 'player') {
      if (v.type === 'police') addWanted(1, '경찰차 공격');
      else if (!v.missionId) addWanted(1, '차량 공격');
    }
    if (v.hp <= 0) explodeVehicle(v, by);
  }
  Game.damageVehicle = damageVehicle;

  function explodeVehicle(v, by) {
    if (v.dead) return;
    v.dead = true; v.wreckT = 9; v.hp = 0;
    v.controlled = false;
    const wasPlayerCar = G.player.inCar === v;
    if (wasPlayerCar) exitCar(true);
    if (v.driver) { if (v.driver.alive) { v.driver.alive = false; v.driver.deadT = 0.1; v.driver.despawn = true; } v.driver = null; }
    const shipAi = v.ai; v.ai = null;
    burst(v.x, 1.2, v.z, 18, [1, 0.55, 0.15], 9, 1.5, 'glow', 0.7);
    burst(v.x, 1.6, v.z, 10, [0.2, 0.18, 0.2], 4, 2.2, 'smoke', 1.6);
    burst(v.x, 1.0, v.z, 12, [1, 0.9, 0.4], 14, 0.35, 'glow', 0.5);
    ringFx(v.x, 0.3, v.z, 1.5, 13, [1, 0.6, 0.25], 0.55);
    ringFx(v.x, 0.25, v.z, 0.8, 7.5, [1, 0.9, 0.6], 0.34);
    addFx({ x: v.x, y: 1.6, z: v.z, vx: 0, vy: 0, vz: 0, life: 0.16, max: 0.16, size: 4.2, color: [1, 0.82, 0.45], kind: 'glow', grav: 0 });
    const d = Math.hypot(v.x - G.player.x, v.z - G.player.z);
    const vol = U.clamp(1 - d / 110, 0.12, 1);
    Audio.play('explosion', { vol });
    shakeCam(U.clamp(1 - d / 60, 0, 0.9));
    // 광역 피해
    for (const p of G.people) {
      if (p.alive && p.kind !== 'driver' && U.dist(p.x, p.z, v.x, v.z) < 8) applyDamagePerson(p, 70, by === 'player' ? 'player' : 'boom');
    }
    for (const o of G.vehicles) {
      if (o !== v && !o.dead && U.dist(o.x, o.z, v.x, v.z) < 7) damageVehicle(o, 45, 'boom');
    }
    if (wasPlayerCar) applyPlayerDamage(26);
    if (v.type === 'police' && by === 'player') addWanted(1, '경찰차 파괴');
    if (v.missionId) Game.onMissionVehicleDestroyed(v);
    if (shipAi && shipAi.kind === 'chase' && v.ai === null && !wasPlayerCar) { /* 추격차 파괴: 매니저가 새로 투입 */ }
  }
  Game.explodeVehicle = explodeVehicle;

  // ---------- 미션 ----------
  function acceptMission(m) {
    if (m.state !== 'idle' || m.cd > 0) return;
    m.state = 'active'; m.stage = 0; m.timer = 0; m.prog = 0;
    if (m.type === 'deliver') {
      // 기존 대상 차량 정리
      if (m.carId) { const old = getVehicle(m.carId); if (old && !old.controlled) old.remove = true; }
      const car = makeVehicle('sports', [1.0, 0.16, 0.58], 85.4, 30, -Math.PI / 2, { missionId: 'm1' });
      car.hp = car.maxHp = 130;
      m.carId = car.id; m.stage = 0;
      toast('📋 미션 시작: ' + m.name + ' — 핑크 스포츠카에 탑승!', 'mission');
    } else if (m.type === 'club') {
      m.targets = [];
      const cx = City.CLUB.x, cz = City.CLUB.z;
      const offs = [[-6, 1.5, 'thug'], [2, 2.5, 'boss'], [7, 0.5, 'thug'], [-2, -1.5, 'thug']];
      // 클럽 갱단은 항상 4명을 유지
      for (const dead of G.gang.slice()) if (!G.people.includes(dead)) G.gang.splice(G.gang.indexOf(dead), 1);
      for (let k = G.gang.length; k < 4; k++) {
        const boss = k === 1;
        const g0 = addPerson('gang', cx + offs[k][0], cz + offs[k][1], { hp: boss ? 150 : 80, role: boss ? 'boss' : 'thug', hasGun: true, dmg: boss ? 9 : 5, home: { x: cx + offs[k][0], z: cz + offs[k][1] } });
        g0.shirt = boss ? -2 : -1;
        G.gang.push(g0);
      }
      for (let i = 0; i < G.gang.length; i++) {
        const g = G.gang[i], boss = g.role === 'boss';
        g.alive = true; g.hp = g.maxHp; g.deadT = 0; g.state = 'chase'; g.aggroT = 200;
        g.x = cx + offs[i][0]; g.z = cz + offs[i][1];
        g.home = { x: cx + offs[i][0], z: cz + offs[i][1] };
        g.dmg = boss ? 9 : 5;
        m.targets.push(g.id);
      }
      toast('📋 미션 시작: ' + m.name + ' — 갱단 4명을 소탕해라!', 'mission');
    } else if (m.type === 'van') {
      if (m.vanId) { const old = getVehicle(m.vanId); if (old && !old.controlled) old.remove = true; }
      const van = makeVehicle('van', [0.5, 0.56, 0.5], 106.6, 62, -Math.PI / 2, { missionId: 'm3' });
      m.vanId = van.id; m.guards = [];
      const gpos = [[98.5, 55], [108.5, 69], [100, 68.5]];
      for (const [gx, gz] of gpos) {
        const g = addPerson('gang', gx, gz, { hp: 70, role: 'guard', hasGun: true, dmg: 6, home: { x: gx, z: gz } });
        g.shirt = -4; g.aggroT = 200; g.state = 'chase';
        g.guardHome = { x: gx, z: gz };
        m.guards.push(g.id);
      }
      toast('📋 미션 시작: ' + m.name + ' — 수송차를 파괴하라!', 'mission');
    }
    Audio.play('star', { vol: 0.5 });
  }
  Game.acceptMission = acceptMission;

  function completeMission(m) {
    if (VC6.Sandbox && VC6.Sandbox.socialEvent) VC6.Sandbox.socialEvent('mission');
    if (m.state !== 'active') return;
    m.state = 'idle'; m.cd = 18; m.stage = 0;
    Game.addMoney(m.reward);
    toast('💰 미션 완료! ' + m.name + ' +' + U.money(m.reward), 'mission');
    burst(G.player.x, 1.5, G.player.z, 20, [1, 0.9, 0.3], 6, 0.4, 'glow', 0.9);
    const pc = G.player.inCar || { x: G.player.x, z: G.player.z };
    ringFx(pc.x, 0.4, pc.z, 1, 10, [1, 0.9, 0.4], 0.7);
    if (m.type === 'club') { for (const g of G.gang) if (g.alive) { g.aggroT = 0; g.state = 'idle'; } }
    if (m.type === 'van') { for (const id of m.guards || []) { const g = getPerson(id); if (g && g.alive) { g.aggroT = 0; g.state = 'leave'; g.leaveT = 8; } } }
    if (VC6.Net) VC6.Net.sendToast('💰 ' + G.player.name + ' 님이 「' + m.name + '」 완료! +' + U.money(m.reward));
  }
  Game.completeMission = completeMission;

  function failMission(m, why) {
    if (m.state !== 'active') return;
    m.state = 'idle'; m.cd = 8;
    toast('❌ 미션 실패: ' + why, 'warn');
  }

  Game.onMissionVehicleDestroyed = function (v) {
    const m = getMission(v.missionId);
    if (!m || m.state !== 'active') return;
    if (v.missionId === 'm1') {
      failMission(m, '배달 차량이 파괴됐다');
      m.carId = null;
    } else if (v.missionId === 'm3') {
      completeMission(m);
      addWanted(2, '현금 수송차 강탈', true);
      // 현금이 흩날린다
      for (let i = 0; i < 6; i++) G.pickups.push({ x: v.x + U.rand(-4, 4), z: v.z + U.rand(-4, 4), amount: 60, life: 40, vy: 2, phase: Math.random() * 6 });
      m.vanId = null;
      for (const id of m.guards || []) { const g = getPerson(id); if (g && g.alive) { g.state = 'leave'; g.leaveT = 9; g.aggroT = 0; } }
    }
  };

  // ---------- 무기 ----------
  function isHostilePerson(q) {
    if (!q.alive || q.kind === 'driver' || q.kind === 'citizen') return false;
    if (q.kind === 'cop') return q.state === 'chase' || q.aggroT > 0 || (G.player && G.player.stars > 0);
    if (q.kind === 'gang') return q.aggroT > 0 || q.state === 'chase';
    return false;
  }

  function findAutoTarget(p, maxRange, cone) {
    // 조준 보조: 적대 인물 → 미션 차량 → 추격 경찰차 순. 시민·일반 차량은 자동 조준하지 않는다.
    const fx = Math.cos(p.h), fz = Math.sin(p.h);
    const full = cone == null || cone >= Math.PI;
    const cosC = full ? -2 : Math.cos(cone);
    const scan = (list, kind, filter) => {
      let best = null, bd = maxRange || 30;
      for (const q of list) {
        if (!filter(q)) continue;
        const dx = q.x - p.x, dz = q.z - p.z;
        const d = Math.hypot(dx, dz);
        if (d > bd || d < 0.001) continue;
        if (!full && (dx * fx + dz * fz) / d < cosC) continue;
        bd = d; best = { x: q.x, z: q.z, kind, ref: q };
      }
      return best;
    };
    let t = scan(G.people, 'person', isHostilePerson);
    if (t) return t;
    t = scan(G.vehicles, 'vehicle', (v) => !v.dead && !!v.missionId && !v.controlled);
    if (t) return t;
    t = scan(G.vehicles, 'vehicle', (v) => !v.dead && v.type === 'police' && (v.siren || (v.ai && v.ai.kind === 'chase')) && G.player.stars > 0);
    return t;
  }

  function firePlayerRay(angle, w) {
    const p = G.player;
    const ox = p.x, oz = p.z, oy = 1.05 + p.y;
    const moving = Math.abs(p.vx) + Math.abs(p.vz) > 1;
    const spread = (w.spread || 0) * (moving ? 1.35 : 1) * (1 + (p.recoil || 0) * (w.heavy ? 1.25 : 0.55));
    const a = angle + (Math.random() * 2 - 1) * spread;
    const dx = Math.cos(a), dz = Math.sin(a);
    const range = w.range;
    const ex = ox + dx * range, ez = oz + dz * range;
    const rc = rayColliders(ox, oz, ex, ez);
    const wallT = rc ? rc.t : 2;
    // 가까운 순으로 정렬한 피격 후보 (관통 처리 포함)
    const hits = [];
    if (rc) hits.push({ t: rc.t, kind: 'wall', rc: rc.rc, x: ox + dx * range * rc.t, z: oz + dz * range * rc.t, y: 1.0 });
    const pr = (VC6.Sandbox && VC6.Sandbox.rayHit) ? VC6.Sandbox.rayHit(ox, oz, dx, dz, range) : null;
    if (pr && pr.t / range < wallT + 0.05) hits.push({ t: pr.t / range, kind: 'prop', ref: pr.prop, x: ox + dx * pr.t, z: oz + dz * pr.t, y: pr.y || 0.8 });
    for (const q of G.people) {
      if (!q.alive || q.kind === 'driver') continue;
      const t = rayCircle(ox, oz, dx, dz, q.x, q.z, 0.5);
      if (t >= 0 && t / range <= 1 && t / range <= wallT + 0.02) hits.push({ t: t / range, kind: 'person', ref: q, x: ox + dx * t, z: oz + dz * t, y: 1.0 });
    }
    for (const v of G.vehicles) {
      if (v.dead) continue;
      const T = VTYPES[v.type];
      const c = Math.cos(v.h), s = Math.sin(v.h);
      for (const off of [-T.l * 0.24, T.l * 0.24]) {
        const t = rayCircle(ox, oz, dx, dz, v.x + c * off, v.z + s * off, T.w * 0.56);
        if (t >= 0 && t / range <= 1 && t / range <= wallT + 0.02) hits.push({ t: t / range, kind: 'vehicle', ref: v, x: ox + dx * t, z: oz + dz * t, y: 0.9 });
      }
    }
    hits.sort((a2, b2) => a2.t - b2.t);
    const pierceMax = w.pierce || 1;
    const used = new Set();
    const end = { x: ex, z: ez, y: 1.0 };
    let pierced = 0;
    for (const h of hits) {
      if (h.t > 1) break;
      if (h.kind === 'person' || h.kind === 'vehicle') {
        if (used.has(h.ref)) continue;
        used.add(h.ref);
      }
      end.x = h.x; end.z = h.z; end.y = h.y;
      if (h.kind === 'person') {
        applyDamagePerson(h.ref, w.dmg, 'player');
        if (G.hitMark <= 0.02) Audio.play('hitmark', { vol: 0.5 });
        G.hitMark = 0.16; G.hitMarkEnemy = h.ref.kind !== 'citizen';
        if (pierced + 1 < pierceMax) { pierced++; continue; }
        break;
      }
      if (h.kind === 'vehicle') {
        damageVehicle(h.ref, w.dmg, 'player'); sparks(h.x, 0.9, h.z, [1, 0.75, 0.3]);
        if (G.hitMark <= 0.02) Audio.play('hitmark', { vol: 0.4 });
        G.hitMark = 0.14; G.hitMarkEnemy = true;
        break;
      }
      if (h.kind === 'prop') {
        if (VC6.Sandbox) VC6.Sandbox.hitProp(h.ref, w.dmg, 'player', h.x, h.z);
        sparks(h.x, h.y || 0.8, h.z, [1, 0.8, 0.45]); G.hitMark = 0.12; G.hitMarkEnemy = false;
        break;
      }
      if (h.kind === 'wall') {
        const b = h.rc && h.rc.b;
        if (b && VC6.Destruct) VC6.Destruct.hitBuilding(b, w.dmg * (w.structMul || 1), h.x, h.z, { y: 1.0 + Math.random() * 5, weapon: w });
        sparks(h.x, 1.0, h.z, [0.9, 0.9, 1]);
        break;
      }
      break;
    }
    G.tracers.push({ x0: ox + dx * 0.9, y0: oy - 0.12, z0: oz + dz * 0.9, x1: end.x, y1: end.y, z1: end.z, life: w.heavy ? 0.14 : 0.09, max: w.heavy ? 0.14 : 0.09, color: w.tracer, thick: w.heavy ? 1 : 0 });
    addFx({ x: ox + dx * 1.2, y: oy, z: oz + dz * 1.2, vx: 0, vy: 0, vz: 0, life: w.heavy ? 0.09 : 0.07, max: w.heavy ? 0.09 : 0.07, size: w.heavy ? 1.35 : 1.2, color: w.heavy ? [1, 0.8, 0.36] : [1, 0.85, 0.4], kind: 'glow', grav: 0, muzzle: true, dx, dz });
    if (w.heavy) addFx({ x: ox + dx * 1.6, y: oy, z: oz + dz * 1.6, vx: dx * 2.2, vy: 0.5, vz: dz * 2.2, life: 0.16, max: 0.16, size: 0.55, color: [1, 0.55, 0.18], kind: 'glow', grav: 0 });
    if (VC6.Net) VC6.Net.sendShot({ x: ox, z: oz, y: oy, dx, dz, w: p.weapon });
  }

  function startReload() {
    const p = G.player, w = WEAPONS[p.weapon];
    if (w.melee || w.proj || p.reloading || p.mag[p.weapon] >= w.mag) return;
    p.reloading = true; p.reloadT = w.reload;
    Audio.play('reload');
  }
  Game.startReload = startReload;

  function playerFire() {
    const p = G.player; if (p.dead) return;
    if (p.swim) {
      if (G.t - (p.swimToastT || -9) > 2.5) { p.swimToastT = G.t; toast('🌊 수영 중에는 사격할 수 없다', 'warn'); }
      return;
    }
    // 차량 안에서는 권총·SMG만 드라이브바이 사격 (GTA 고증)
    if (p.inCar && p.weapon !== 1 && p.weapon !== 2) return;
    const w = WEAPONS[p.weapon];
    if (p.fireCd > 0 || p.reloading) return;
    if (w.melee) {
      // 격투 스타일 (복싱 · MMA · 주짓수) 적용
      const SB = VC6.Sandbox || {};
      const style = (w.id === 'fist' && SB.STYLES && p.fightStyle && SB.STYLES[p.fightStyle]) ? SB.STYLES[p.fightStyle] : null;
      const strLv = p.stats ? Math.floor((p.stats.str || 0) / 5) : 0;
      const dmgMul = (style ? style.dmg : 1) * (1 + 0.10 * strLv);
      const range = w.id === 'fist' && style ? style.range : w.range;
      const rate = style ? Math.min(w.rate, style.rate) : w.rate;
      p.fireCd = rate; p.punchT = 0.22;
      if (G.god.onePunch) { p.fireCd = 0.12; }
      p.comboN = (p.comboN || 0) + 1;
      let comboHit = false;
      if (style && style.combo && p.comboN % style.combo === 0) { comboHit = true; }
      if (style && (style.kick || style.takedown) && p.comboN % 3 === 0) comboHit = true;
      Audio.play(w.id === 'bat' ? 'bat' : 'fist');
      if (style && comboHit) toast(style.name + ' ' + (style.takedown ? '잡아메치기!' : style.kick ? '킥!' : '훅!'), 'info');
      // 전방 근접 타격 (배트는 넓고 강하게, 타격 시 상대를 밀쳐냄)
      const fx = Math.cos(p.h), fz = Math.sin(p.h);
      let hitAny = false;
      const baseDmg = w.dmg * dmgMul * (comboHit ? 1.75 : 1) * (G.god.onePunch ? 40 : 1);
      for (const q of G.people) {
        if (!q.alive || q.kind === 'driver') continue;
        const dx = q.x - p.x, dz = q.z - p.z, d = Math.hypot(dx, dz);
        if (d < range && (dx * fx + dz * fz) / (d || 1) > (w.id === 'bat' ? 0.4 : 0.55)) {
          if (q.sparFoe && G.spar) {
            G.spar.foeHp = Math.max(0, G.spar.foeHp - baseDmg);
            q.x += fx * 0.35; q.z += fz * 0.35;
            q.stunT = 0.25; q.hp = Math.max(1, q.hp);
            Audio.play('hit', { vol: 0.5 });
            G.hitMark = 0.15; G.hitMarkEnemy = false;
            if (G.spar.foeHp <= 0) VC6.Sandbox.sparEnd(true);
            hitAny = true;
            continue;
          }
          applyDamagePerson(q, baseDmg, 'player');
          const kn = w.knock || 0.8;
          q.x += fx * (comboHit && style && style.takedown ? 1.8 : kn); q.z += fz * (comboHit && style && style.takedown ? 1.8 : kn);
          q.stunT = comboHit ? 1.5 : (w.id === 'bat' ? 0.8 : 0.25);
          hitAny = true; G.hitMark = 0.15; G.hitMarkEnemy = q.kind !== 'citizen';
        }
      }
      if (!hitAny) {
        const v = findNearestVehicleTo(p.x + fx * 1.2, p.z + fz * 1.2, 2.2);
        if (v) { damageVehicle(v, w.id === 'bat' ? 16 : 8, 'player'); sparks(p.x + fx * 1.5, 0.9, p.z + fz * 1.5, [1, 0.8, 0.4]); }
      }
      return;
    }
    if (w.flame) {
      if (p.mag[p.weapon] <= 0) { startReload(); return; }
      p.mag[p.weapon]--; p.fireCd = w.rate; p.lastShotT = G.t;
      Audio.play('flame', { vol: 0.55 });
      shakeCam(0.014);
      const ang0 = p.aimDir;
      for (let i = 0; i < 3; i++) {
        const sa = ang0 + (Math.random() * 2 - 1) * 0.16, sp = U.rand(11, 21);
        addFx({ x: p.x + Math.cos(ang0) * 0.9, y: 1.0 + p.y + U.rand(-0.12, 0.16), z: p.z + Math.sin(ang0) * 0.9, vx: Math.cos(sa) * sp, vy: U.rand(-0.4, 1.1), vz: Math.sin(sa) * sp, life: U.rand(0.28, 0.5), max: 0.5, size: U.rand(0.35, 0.62), color: i === 0 ? [1, 0.86, 0.4] : [1, 0.52, 0.16], kind: 'glow', grav: -1.6 });
      }
      const fx2 = Math.cos(ang0), fz2 = Math.sin(ang0);
      for (const q of G.people) {
        if (!q.alive || q.kind === 'driver') continue;
        const ddx = q.x - p.x, ddz = q.z - p.z, d = Math.hypot(ddx, ddz);
        if (d < w.range && (ddx * fx2 + ddz * fz2) / (d || 1) > 0.86 && G.t - (q._flameT || -9) > 0.09) {
          q._flameT = G.t; applyDamagePerson(q, w.dmg, 'player'); q.panicT = Math.max(q.panicT || 0, 4);
        }
      }
      for (const v of G.vehicles) {
        if (v.dead) continue;
        const ddx = v.x - p.x, ddz = v.z - p.z, d = Math.hypot(ddx, ddz);
        if (d < w.range + 1 && (ddx * fx2 + ddz * fz2) / (d || 1) > 0.82) damageVehicle(v, w.dmg * 0.8, 'player');
      }
      const rc0 = rayColliders(p.x, p.z, p.x + fx2 * w.range, p.z + fz2 * w.range);
      if (rc0) {
        const hx2 = p.x + fx2 * w.range * rc0.t, hz2 = p.z + fz2 * w.range * rc0.t;
        if (rc0.rc && rc0.rc.b && VC6.Destruct) VC6.Destruct.hitBuilding(rc0.rc.b, w.dmg * (w.structMul || 1), hx2, hz2, { fire: true, weapon: w });
        if (Math.random() < 0.3) sparks(hx2, 1.0, hz2, [1, 0.6, 0.25]);
      }
      const pr0 = (VC6.Sandbox && VC6.Sandbox.rayHit) ? VC6.Sandbox.rayHit(p.x, p.z, fx2, fz2, w.range) : null;
      if (pr0 && VC6.Sandbox && Math.random() < 0.4) VC6.Sandbox.hitProp(pr0.prop, w.dmg * 2, 'player', pr0.prop.x, pr0.prop.z);
      panicNear(p.x, p.z, 22, p.x, p.z);
      if (p.mag[p.weapon] <= 0) startReload();
      return;
    }
    if (w.proj === 'c4') {
      if (VC6.Destruct && VC6.Destruct.placeC4) {
        if (p.mag[p.weapon] <= 0) {
          if (G.t - (p.emptyToastT || -9) > 1.2) { p.emptyToastT = G.t; toast('🧨 C4 없음 — 암무네이션에서 보충 · 이미 설치한 C4는 R로 폭파', 'warn'); }
          return;
        }
        p.mag[p.weapon]--; p.fireCd = w.rate; p.lastShotT = G.t;
        VC6.Destruct.placeC4(p.x, p.z, p.aimDir);
        Audio.play('click', { vol: 0.7 });
        panicNear(p.x, p.z, 18, p.x, p.z);
      }
      return;
    }
    if (w.proj) {
      if (p.mag[p.weapon] <= 0) {
        if (G.t - (p.emptyToastT || -9) > 1.2) { p.emptyToastT = G.t; toast('💣 ' + w.name + ' 없음 — 암무네이션에서 보충', 'warn'); }
        Audio.play('click');
        return;
      }
      p.mag[p.weapon]--;
      p.fireCd = w.rate; p.punchT = 0.18; p.lastShotT = G.t;
      if (w.proj === 'rocket') {
        if (VC6.Story) VC6.Story.throwProjectile('rocket', { x: p.x + Math.cos(p.aimDir) * 0.9, y: 1.45 + p.y, z: p.z + Math.sin(p.aimDir) * 0.9 }, p.aimDir);
        Audio.play('rocket');
        shakeCam(0.5); p.vx -= Math.cos(p.aimDir) * 5.2; p.vz -= Math.sin(p.aimDir) * 5.2;
        for (let i = 0; i < 6; i++) addFx({ x: p.x - Math.cos(p.aimDir) * 0.8, y: 1.1 + p.y, z: p.z - Math.sin(p.aimDir) * 0.8, vx: -Math.cos(p.aimDir) * U.rand(2, 6) + U.rand(-1.5, 1.5), vy: U.rand(0.2, 1.2), vz: -Math.sin(p.aimDir) * U.rand(2, 6) + U.rand(-1.5, 1.5), life: 0.7, max: 0.7, size: U.rand(0.6, 1.1), color: [0.72, 0.72, 0.75], kind: 'smoke', grav: -0.8 });
        panicNear(p.x, p.z, 48, p.x, p.z);
        addWanted(1, '바주카포 발사');
      } else if (w.proj === 'ugrenade') {
        if (VC6.Story) VC6.Story.throwProjectile('ugrenade', { x: p.x + Math.cos(p.aimDir) * 0.8, y: 1.3 + p.y, z: p.z + Math.sin(p.aimDir) * 0.8 }, p.aimDir);
        Audio.play('gl');
        shakeCam(0.26); p.vx -= Math.cos(p.aimDir) * 2.4; p.vz -= Math.sin(p.aimDir) * 2.4;
        panicNear(p.x, p.z, 40, p.x, p.z);
        addWanted(1, '유탄 발사');
      } else {
        if (VC6.Story) VC6.Story.throwProjectile(w.proj, { x: p.x, y: 1.15 + p.y, z: p.z }, p.aimDir);
        shakeCam(0.04);
      }
      return;
    }
    if (w.spinup) {
      // 미니건: 총열이 충분히 돌기 전에는 발사되지 않는다 (스핀업)
      if (p.mag[p.weapon] <= 0) { startReload(); return; }
      if ((p.spin || 0) < 0.28) return;
      p.mag[p.weapon]--;
      p.fireCd = w.rate * (0.5 + 0.5 / (0.35 + (p.spin || 0) * 0.85));
      p.lastShotT = G.t; p.recoil = Math.min(1, (p.recoil || 0) + w.recoil * 0.5);
      Audio.play('minigun');
      shakeCam(0.03 + 0.045 * (p.spin || 0));
      firePlayerRay(p.aimDir, w);
      const rx = -Math.sin(p.h), rz = Math.cos(p.h);
      addFx({ x: p.x + rx * 0.25, y: 1.15 + p.y, z: p.z + rz * 0.25, vx: rx * U.rand(3, 6) + Math.cos(p.h) * 0.8, vy: U.rand(1.6, 3), vz: rz * U.rand(3, 6) + Math.sin(p.h) * 0.8, life: 0.6, max: 0.6, size: 0.07, color: [0.95, 0.75, 0.3], kind: 'glow', grav: 16 });
      p.vx -= Math.cos(p.aimDir) * 0.07; p.vz -= Math.sin(p.aimDir) * 0.07;
      panicNear(p.x, p.z, 30, p.x, p.z);
      if (G.t - (p._heavyWarnT || -9) > 2.5) { p._heavyWarnT = G.t; addWanted(1, '중화기 난사'); }
      if (p.mag[p.weapon] <= 0) startReload();
      return;
    }
    if (p.mag[p.weapon] <= 0) { startReload(); return; }
    p.mag[p.weapon]--;
    p.fireCd = w.rate; p.lastShotT = G.t;
    Audio.play(w.sfx);
    const heavy = !!w.heavy;
    shakeCam(w.id === 'rifle' ? 0.14 : w.id === 'shotgun' ? 0.2 : w.id === 'pistol' ? 0.05 : heavy ? 0.085 : 0.025);
    // 샷건은 8발 산탄, 나머지는 단발
    const shots = w.pellets || 1;
    if (shots > 1) {
      for (let i = 0; i < shots; i++) firePlayerRay(p.aimDir + (Math.random() * 2 - 1) * w.spread * 0.9, w);
    } else {
      firePlayerRay(p.aimDir, w);
    }
    // 반동 누적(연사할수록 탄퍼짐) + 총구 반동
    if (w.recoil) {
      p.recoil = Math.min(1, (p.recoil || 0) + w.recoil);
      p.vx -= Math.cos(p.aimDir) * (heavy ? 0.15 : 0.05); p.vz -= Math.sin(p.aimDir) * (heavy ? 0.15 : 0.05);
    }
    panicNear(p.x, p.z, heavy ? 34 : 26, p.x, p.z);
    if (heavy && G.t - (p._heavyWarnT || -9) > 2.5) { p._heavyWarnT = G.t; addWanted(1, '중화기 난사'); }
    // 탄피 배출 (오른쪽으로 튀는 황동 케이스)
    if (w.mag) {
      const nCas = heavy ? 2 : (w.pellets ? 2 : 1);
      for (let i = 0; i < nCas; i++) {
        const rx = -Math.sin(p.h), rz = Math.cos(p.h);
        addFx({
          x: p.x + rx * 0.25, y: 1.2 + p.y, z: p.z + rz * 0.25,
          vx: rx * U.rand(1.6, 3.2) + Math.cos(p.h) * 0.6, vy: U.rand(1.4, 2.6), vz: rz * U.rand(1.6, 3.2) + Math.sin(p.h) * 0.6,
          life: heavy ? 0.55 : 0.7, max: heavy ? 0.55 : 0.7, size: heavy ? 0.09 : 0.075, color: [0.95, 0.75, 0.3], kind: 'glow', grav: 16
        });
      }
    }
    // 샷건 반동으로 살짝 밀림
    if (w.id === 'shotgun') { p.vx -= Math.cos(p.h) * 1.6; p.vz -= Math.sin(p.h) * 1.6; }
    if (p.mag[p.weapon] <= 0) startReload();
  }
  Game.playerFire = playerFire;

  function npcShoot(person, dmg, spread, sfx) {
    const p = G.player;
    const tx = p.inCar ? p.inCar.x : p.x, tz = p.inCar ? p.inCar.z : p.z;
    let ang = Math.atan2(tz - person.z, tx - person.x) + (Math.random() * 2 - 1) * spread;
    const dx = Math.cos(ang), dz = Math.sin(ang);
    const range = 34;
    const ex = person.x + dx * range, ez = person.z + dz * range;
    const rc = rayColliders(person.x, person.z, ex, ez);
    let maxT = rc ? rc.t : 1;
    let hitPlayer = false;
    if (p.inCar) {
      const T = VTYPES[p.inCar.type];
      const c = Math.cos(p.inCar.h), s = Math.sin(p.inCar.h);
      for (const off of [-T.l * 0.24, T.l * 0.24]) {
        const t = rayCircle(person.x, person.z, dx, dz, p.inCar.x + c * off, p.inCar.z + s * off, T.w * 0.6);
        if (t >= 0 && t / range < maxT) { hitPlayer = 'car'; maxT = t / range; }
      }
    } else {
      const t = rayCircle(person.x, person.z, dx, dz, p.x, p.z, 0.55);
      if (t >= 0 && t / range < maxT) { hitPlayer = 'body'; maxT = t / range; }
    }
    G.tracers.push({ x0: person.x + dx * 0.7, y0: 1.0, z0: person.z + dz * 0.7, x1: person.x + dx * range * maxT, y1: 1.0, z1: person.z + dz * range * maxT, life: 0.09, max: 0.09, color: [1, 0.45, 0.3] });
    addFx({ x: person.x + dx * 1.1, y: 1.0, z: person.z + dz * 1.1, vx: 0, vy: 0, vz: 0, life: 0.07, max: 0.07, size: 1.0, color: [1, 0.6, 0.3], kind: 'glow', grav: 0, muzzle: true, dx, dz });
    const d = Math.hypot(person.x - p.x, person.z - p.z);
    Audio.play(sfx || 'pistol', { vol: U.clamp(1 - d / 75, 0.15, 0.85) });
    if (hitPlayer === 'body') applyPlayerDamage(dmg, person.x, person.z);
    else if (hitPlayer === 'car') { damageVehicle(p.inCar, dmg * 1.3, 'npc'); applyPlayerDamage(dmg * 0.35, person.x, person.z); }
    else if (rc) sparks(person.x + dx * range * maxT, 1.0, person.z + dz * range * maxT, [1, 0.8, 0.5]);
  }

  function losClear(x0, z0, x1, z1) {
    return !rayColliders(x0, z0, x1, z1);
  }
  Game.losClear = losClear;
  Game.panicNear = panicNear;

  // ---------- 차량 물리 ----------
  // 아커만 조향 + 타이어 슬립 기반 주행 물리 (제자리 회전 제거)
  function vehiclePhys(v, dt, throttle, brake, steer, handbrake, boost) {
    const T = VTYPES[v.type];
    const boosting = boost && v.boostMeter > 0 && throttle > 0;
    const maxSp = T.max * (boosting ? 1.42 : 1);
    // 1) 현재 차체 기준 속도 성분
    const f0x = Math.cos(v.h), f0z = Math.sin(v.h);
    let vf = v.vx * f0x + v.vz * f0z;          // 종방향
    let vs = v.vx * (-f0z) + v.vz * f0x;       // 횡방향(미끄러짐)
    const vf0 = vf;
    // 2) 구동력 / 제동력 (속도가 오르면 엔진 힘 감소)
    const tune = v.tune || null;
    const engK = 1 + 0.10 * ((tune && tune.engine) || 0);
    const powerK = (1 - 0.72 * U.clamp(Math.abs(vf) / Math.max(6, maxSp), 0, 1)) * engK;
    if (throttle > 0) {
      if (vf < -0.4) vf += T.brake * 0.62 * throttle * dt;
      else vf += T.acc * powerK * throttle * dt * (boosting ? 1.75 : 1);
    }
    if (brake > 0) {
      if (vf > 0.5) vf -= T.brake * brake * dt * (1 - 0.28 * ((G.weather && G.weather.wet) || 0));
      else vf -= T.acc * 0.55 * brake * dt;     // 후진
    }
    // 주행 저항 (공기저항 + 구름저항)
    vf -= (0.0018 * vf * Math.abs(vf) + 0.42 * Math.sign(vf)) * dt;
    if (throttle <= 0 && brake <= 0) vf -= Math.sign(vf) * Math.min(Math.abs(vf), 1.9 * dt);
    if (handbrake) vf *= Math.exp(-dt * 1.15);
    vf = U.clamp(vf, -T.max * 0.34, maxSp);
    if (Math.abs(vf) < 0.05) vf = 0;
    // 3) 조향: 저속에서 크게, 고속에서 작게 (아커만 근사)
    const wheelbase = Math.max(2.0, T.l * 0.60);
    const spK = U.clamp(Math.abs(vf) / (T.max || 1), 0, 1);
    const maxSteer = 0.60 * Math.exp(-Math.abs(vf) / 12) * (handbrake ? 1.15 : 1) * (1 + 0.12 * ((G.weather && G.weather.wet) || 0));
    const steerTarget = (steer || 0) * maxSteer;
    const cur = v.steerAng || 0;
    const rate = (Math.abs(steerTarget) > Math.abs(cur) ? 5.5 : 9.0) * (handbrake ? 1.4 : 1);
    v.steerAng = U.damp(cur, steerTarget, rate, dt);
    if (Math.abs(v.steerAng) < 0.004) v.steerAng = 0;
    // 4) 요 각속도 = v/L * tan(조향각) → 정지 상태에서는 회전 없음
    const gripUse = handbrake ? 0.55 : (Math.abs(vs) > 4 ? 0.85 : 1);
    const yawRate = (vf / wheelbase) * Math.tan(v.steerAng) * gripUse;
    v.yawRate = yawRate;
    v.h += yawRate * dt;
    // 5) 헤딩 회전 후 속도 벡터를 새 축으로 분해 → 관성 때문에 옆미끄러짐 발생
    const f1x = Math.cos(v.h), f1z = Math.sin(v.h);
    const cs = f0x * f1x + f0z * f1z, sn = f0z * f1x - f0x * f1z;
    let vfN = vf * cs + vs * sn;
    let vsN = -vf * sn + vs * cs;
    // 6) 타이어 횡그립: 옆미끄러짐을 지운다 (드리프트 시 그립 감소)
    const wetK = 1 - 0.42 * ((G.weather && G.weather.wet) || 0);
    const gripRate = (handbrake ? 1.35 : (T.grip * 1.5)) * wetK;
    vsN *= Math.exp(-dt * gripRate);
    if (Math.abs(vfN) < 0.4 && Math.abs(vsN) < 0.2) vsN *= 0.5;
    // 7) 재조립
    v.vx = f1x * vfN + (-f1z) * vsN;
    v.vz = f1z * vfN + f1x * vsN;
    v.rpm = Math.abs(vfN) / (T.max || 1);
    // 차체 자세: 코너링 롤 + 가감속 피치 (서스펜션 느낌)
    const latAcc = yawRate * vfN;
    const longAcc = (vfN - vf0) / Math.max(dt, 0.001);
    v.roll = U.damp(v.roll || 0, U.clamp(latAcc * 0.020, -0.14, 0.14), 8, dt);
    v.pitch = U.damp(v.pitch || 0, U.clamp(-longAcc * 0.0045, -0.10, 0.10), 6, dt);
    v.latV = vsN; v.longAcc = longAcc;
    v.slipping = Math.abs(vsN) > 2.2;
    v.slipAng = Math.atan2(vsN, Math.max(1, Math.abs(vfN)));
    v.braking = brake > 0.05 || handbrake;
    v.steerVis = v.steerAng;
    const boostDrain = 30 * (1 - 0.16 * ((tune && tune.boost) || 0));
    if (boosting) { v.boostMeter = Math.max(0, v.boostMeter - boostDrain * dt); } else { v.boostMeter = Math.min(100, v.boostMeter + 8 * dt); }
    v.boosting = boosting;
  }

  function vehicleWorldCollide(v, dt) {
    const T = VTYPES[v.type];
    const r = T.w * 0.52 + 0.12;
    const c = Math.cos(v.h), s = Math.sin(v.h);
    const off = T.l * 0.24;
    const allowWater = !!T.water;
    let anyHit = false;
    for (const sg of [1, -1]) {
      const px = v.x + c * off * sg, pz = v.z + s * off * sg;
      const hit = collideWorldCircle(px, pz, r, { feetY: v.y || 0, allowWater });
      if (!hit) continue;
      anyHit = true;
      v.x += hit.px; v.z += hit.pz;
      const vn = v.vx * hit.nx + v.vz * hit.nz;
      if (vn < 0) {
        v.vx -= hit.nx * vn * 1.3; v.vz -= hit.nz * vn * 1.3;
        const imp = -vn;
        if (imp > 2.5) {
          if (G.t - v.lastSfx > 0.25) {
            v.lastSfx = G.t;
            Audio.play('crash', { vol: U.clamp(imp / 22, 0.15, 0.9) });
            if (v === G.player.inCar) shakeCam(U.clamp(imp / 30, 0, 0.5));
          }
          damageVehicle(v, imp * 1.5, 'crash');
          sparks(px - c * sg, 0.8, pz - s * sg, [1, 0.8, 0.5]);
          if (imp > 5) {
            burst(px - c * sg, 0.8, pz - s * sg, 6, [1, 0.72, 0.35], 6, 0.3, 'glow', 0.32);
            addFx({ x: px - c * sg, y: 0.8, z: pz - s * sg, vx: 0, vy: 0, vz: 0, life: 0.12, max: 0.12, size: 1.5, color: [1, 0.85, 0.55], kind: 'glow', grav: 0 });
          }
          if (imp > 8) ringFx(px - c * sg, 0.25, pz - s * sg, 0.4, 3.2, [1, 0.82, 0.5], 0.28);
        }
      }
    }
    return anyHit;
  }

  // ---------- 교통 AI ----------
  function signalAt(ix, iz, axis) { return City.signalState(ix, iz, axis, G.t); }
  function idxOf(arr, v) { let b = 0, bd = 1e9; for (let i = 0; i < arr.length; i++) if (Math.abs(arr[i] - v) < bd) { bd = Math.abs(arr[i] - v); b = i; } return b; }

  function nextRoadCoord(ai) {
    const arr = ai.axis === 'x' ? City.RX : City.RZ;
    if (ai.dir > 0) { for (const c of arr) if (c > ai.s + 0.05) return c; return null; }
    for (let i = arr.length - 1; i >= 0; i--) if (arr[i] < ai.s - 0.05) return arr[i];
    return null;
  }

  function planTrafficTurn(v, ai, cross) {
    // cross: 다가오는 교차로 좌표(axis 기준)
    const canStraight = ai.dir > 0 ? cross < (ai.axis === 'x' ? City.RX[City.RX.length - 1] : City.RZ[City.RZ.length - 1])
      : cross > (ai.axis === 'x' ? City.RX[0] : City.RZ[0]);
    const opts = [];
    for (const nd of [-1, 1]) {
      if (ai.axis === 'x') {
        if (ai.road === City.RZ[0] && nd < 0) continue;
        if (ai.road === City.RZ[City.RZ.length - 1] && nd > 0) continue;
      } else {
        if (ai.road === City.RX[0] && nd < 0) continue;
        if (ai.road === City.RX[City.RX.length - 1] && nd > 0) continue;
      }
      opts.push(nd);
    }
    const wantTurn = !canStraight || (ai.planThis ? Math.random() < 0.42 : Math.random() < 0.34);
    if (!wantTurn || !opts.length) return null;
    const nd = U.choice(opts);
    if (ai.axis === 'x') {
      // 축 x (동서) → 축 z (남북)으로 회전. 새 도로 x = cross, 새 방향 nd
      const C = { x: cross - nd * 3, z: ai.road + ai.dir * 3 };
      const S = { x: C.x - ai.dir * 3, z: C.z };
      const E = { x: C.x, z: C.z + nd * 3 };
      return { nAxis: 'z', nRoad: cross, nDir: nd, S, C, E, Ss: S.x, Es: E.z };
    }
    const C = { x: ai.road - ai.dir * 3, z: cross + nd * 3 };
    const S = { x: C.x, z: C.z - ai.dir * 3 };
    const E = { x: C.x + nd * 3, z: C.z };
    return { nAxis: 'x', nRoad: cross, nDir: nd, S, C, E, Ss: S.z, Es: E.x };
  }

  function updateTrafficCar(v, dt) {
    const ai = v.ai, T = VTYPES[v.type];
    v.controlled = false;
    if (ai.turning) {
      const P = ai.turning;
      P.tt += dt / P.tdur;
      const k = Math.min(1, P.tt), u = 1 - k;
      v.x = u * u * P.S.x + 2 * u * k * P.C.x + k * k * P.E.x;
      v.z = u * u * P.S.z + 2 * u * k * P.C.z + k * k * P.E.z;
      const tx = 2 * u * (P.C.x - P.S.x) + 2 * k * (P.E.x - P.C.x);
      const tz = 2 * u * (P.C.z - P.S.z) + 2 * k * (P.E.z - P.C.z);
      let hh = Math.atan2(tz, tx);
      if (!isFinite(hh)) hh = v.h;
      v.h = hh;
      ai.speed = U.damp(ai.speed, 7.5, 3, dt);
      v.vx = Math.cos(hh) * ai.speed; v.vz = Math.sin(hh) * ai.speed;
      if (P.tt >= 1) {
        ai.axis = P.nAxis; ai.road = P.nRoad; ai.dir = P.nDir;
        ai.s = ai.axis === 'x' ? P.E.x : P.E.z;
        ai.turning = null; ai.decided = false; ai.plan = null;
      }
      return;
    }
    const cross = nextRoadCoord(ai);
    if (cross == null) { ai.dir = -ai.dir; ai.decided = false; ai.plan = null; return; }
    const distToCross = (cross - ai.s) * ai.dir;
    // 교차로를 지났으면 다음 교차로 판단을 준비
    if (ai.decided && distToCross < -6) { ai.decided = false; ai.plan = null; }
    // 결정
    if (!ai.decided && distToCross < 17 && distToCross > 4) {
      ai.decided = true;
      ai.plan = planTrafficTurn(v, ai, cross);
    }
    // 회전 시작 판정
    if (ai.plan) {
      const distToS = (ai.plan.Ss - ai.s) * ai.dir;
      if (distToS <= 0.35 && distToS > -2.5) {
        ai.turning = Object.assign({}, ai.plan, { tt: 0, tdur: 0.62 + Math.abs(ai.speed) * 0.012 });
        ai.plan = null; ai.decided = true;
        ai.speed = Math.min(ai.speed, 8.5);
        return;
      }
      if (distToS < -2.5) { ai.plan = null; ai.decided = false; }
    }
    // 다음 교차로 판단: 회전 중이 아닐 때만 plan 사용
    if (ai.plan && !ai.decided) ai.plan = null;
    let target = ai.cruise;
    // 신호등
    if (distToCross > -1) {
      const ix = ai.axis === 'x' ? idxOf(City.RX, cross) : idxOf(City.RX, ai.road);
      const iz = ai.axis === 'x' ? idxOf(City.RZ, ai.road) : idxOf(City.RZ, cross);
      const st = signalAt(ix, iz, ai.axis);
      if (st !== 'g') {
        const stopDist = distToCross - 9.2;
        if (stopDist > -0.6) target = Math.min(target, Math.max(0, stopDist * 0.85));
      }
    }
    // 회전 감속 (안전: 이미 plan은 turning으로 옮겨졌음)
    if (ai.plan) { const dS = (ai.plan.Ss - ai.s) * ai.dir; if (dS > 0 && dS < 12) target = Math.min(target, Math.max(6, dS * 1.1)); }
    // 앞차/앞 사람
    for (const o of G.vehicles) {
      if (o === v || o.dead) continue;
      if (o.ai && o.ai.kind === 'traffic' && o.ai.axis === ai.axis && o.ai.road === ai.road && o.ai.dir === ai.dir) {
        if (o.ai.turning) continue;
        const gap = (o.ai.s - ai.s) * ai.dir;
        if (gap > 0 && gap < 11) target = Math.min(target, Math.max(0, (gap - 6.4) * 1.25));
      }
    }
    const checkBlock = (x, z, rad) => {
      const lx = ai.axis === 'x' ? z - (ai.road + ai.dir * 3) : x - (ai.road - ai.dir * 3);
      const along = ai.axis === 'x' ? (x - ai.s) * ai.dir : (z - ai.s) * ai.dir;
      if (Math.abs(lx) < 1.6 + rad && along > 0 && along < 9) target = Math.min(target, Math.max(0, (along - 5.4) * 1.5));
    };
    const pl = G.player;
    if (!pl.dead) checkBlock(pl.inCar ? pl.inCar.x : pl.x, pl.inCar ? pl.inCar.z : pl.z, 0.6);
    for (const q of G.people) if (q.alive && q.kind !== 'driver' && Math.abs(q.x - v.x) < 8 && Math.abs(q.z - v.z) < 8) checkBlock(q.x, q.z, 0.3);
    const acc = target > ai.speed ? 6.5 : 15;
    const prevSpeed = ai.speed;
    ai.speed += U.clamp(target - ai.speed, -acc * dt, acc * dt);
    v.braking = ai.speed < prevSpeed - 0.02;
    v.steerVis = U.damp(v.steerVis || 0, 0, 6, dt);
    ai.s += ai.dir * ai.speed * dt;
    const lp = lanePointAt(ai.axis, ai.road, ai.dir, ai.s);
    v.x = lp.x; v.z = lp.z;
    v.h = ai.axis === 'x' ? (ai.dir > 0 ? 0 : Math.PI) : (ai.dir > 0 ? Math.PI / 2 : -Math.PI / 2);
    v.vx = Math.cos(v.h) * ai.speed; v.vz = Math.sin(v.h) * ai.speed;
    v.rpm = ai.speed / T.max;
    if (v.driver) { v.driver.x = v.x; v.driver.z = v.z; v.driver.h = v.h; }
  }

  // ---------- 추격 경찰차 ----------
  function spawnChaserCar() {
    const p = G.player;
    const px = p.inCar ? p.inCar.x : p.x, pz = p.inCar ? p.inCar.z : p.z;
    let best = null, bd = 1e9;
    for (let k = 0; k < 16; k++) {
      const ix = U.randInt(0, City.RX.length - 1), iz = U.randInt(0, City.RZ.length - 1);
      const x = City.RX[ix], z = City.RZ[iz];
      const d = Math.hypot(x - px, z - pz);
      if (d < 42 || d > 85) continue;
      if (d < bd) { bd = d; best = { x, z }; }
    }
    if (!best) best = { x: City.RX[U.randInt(0, 6)], z: City.RZ[U.randInt(0, 6)] };
    let x = best.x + 3, z = best.z;
    if (Math.abs(x - px) < 10 && Math.abs(z - pz) < 10) x += 8;
    const h = Math.atan2(pz - z, px - x);
    const v = makeVehicle('police', [0.92, 0.94, 0.98], x, z, h, { tag: 'chaser' });
    v.hp = v.maxHp = 130 + p.stars * 20;
    v.ai = { kind: 'chase', cops: p.stars >= 2 ? 2 : 1, stuckT: 0, revT: 0, shootStop: false, siren: true };
    v.siren = true;
    return v;
  }

  function deployOfficers(v, count) {
    for (let i = 0; i < count; i++) {
      const side = sideSpot(v, i === 0 ? -1 : 1);
      const o = addPerson('cop', side.x + U.rand(-0.5, 0.5), side.z + U.rand(-0.5, 0.5), { hp: 70, state: 'chase', hasGun: true, dmg: 6 + (G.player.stars >= 3 ? 2 : 0), shirt: -3, aggroT: 80 });
      o.shirt = -3;
      o.shootT = 0.7 + i * 0.4;
    }
    // 인원 예산 확인
    enforceBudget();
  }

  function updateChaserCar(v, dt) {
    const ai = v.ai;
    const p = G.player;
    const tx = p.inCar ? p.inCar.x : p.x, tz = p.inCar ? p.inCar.z : p.z;
    const dx = tx - v.x, dz = tz - v.z, d = Math.hypot(dx, dz);
    const want = Math.atan2(dz, dx);
    const diff = U.angDiff(v.h, want);
    const speed = Math.hypot(v.vx, v.vz);
    let throttle = 0, brake = 0, steer = 0;
    if (ai.revT > 0) {
      ai.revT -= dt;
      throttle = -1; brake = 0; steer = -U.clamp(-diff * 2.2, -1, 1);
      if (speed < 0.6) { throttle = 0; }
    } else if (ai.shootStop) {
      throttle = 0; brake = d > 4 ? 1 : 0; steer = U.clamp(diff * 1.6, -1, 1) * 0.35;
      if (speed < 2.2 && ai.cops > 0) { deployOfficers(v, ai.cops); ai.cops = 0; }
      if (d > 30) ai.shootStop = false;
    } else {
      if (d < 19 && ai.cops > 0) ai.shootStop = true;
      throttle = Math.abs(diff) < 1.05 ? 1 : (Math.abs(diff) < 2.0 ? 0.45 : 0.25);
      brake = (Math.abs(diff) > 2.3 && speed > 9) ? 1 : 0;
      steer = U.clamp(diff * 2.5, -1, 1);
      if (d < 5.5) { throttle = 0.35; }
    }
    vehiclePhys(v, dt, throttle, brake, steer, false, false);
    v.x += v.vx * dt; v.z += v.vz * dt;
    vehicleWorldCollide(v, dt);
    if (Math.abs(throttle) > 0.3 && speed < 1.2) ai.stuckT += dt; else ai.stuckT = Math.max(0, ai.stuckT - dt * 0.8);
    if (ai.stuckT > 1.8 && ai.revT <= 0) { ai.revT = 1.3; ai.stuckT = 0; }
    v.siren = true;
    if (d > 150) {
      // 너무 멀어지면 재배치
      const nx = tx + (Math.random() < 0.5 ? -1 : 1) * 55;
      v.x = U.clamp(nx, -150, 90); v.z = tz + U.rand(-30, 30); v.vx = 0; v.vz = 0;
      v.h = Math.atan2(tz - v.z, tx - v.x);
    }
  }

  // ---------- 사람 업데이트 ----------
  // ---------- 도시 생활 AI: 보행자 상태 머신 ----------
  // 걷기 · 신호 지켜 횡단 · 벤치에 앉기 · 스마트폰 · 두 명이 대화 · 해변 일광욕/수영 ·
  // 차량 회피 다이브 · 총성에 웅크리기/도주 · 자연스러운 쓰러짐
  const BENCH_C = (function () {
    const bs = City.benches || [];
    if (!bs.length) return { x: 0, z: 0 };
    let sx = 0, sz = 0;
    for (const b of bs) { sx += b.x; sz += b.z; }
    return { x: sx / bs.length, z: sz / bs.length };
  })();

  function movePed(p, vx, vz, dt, opt) {
    opt = opt || {};
    const sp = Math.hypot(vx, vz);
    p.x += vx * dt; p.z += vz * dt;
    if (sp > 0.02) {
      p.h = U.angDamp(p.h, Math.atan2(vz, vx), opt.turn || 8, dt);
      p.walkPhase += dt * sp * (opt.phaseK || 3.4);
    }
    const hit = collideWorldCircle(p.x, p.z, 0.4, { allowWater: !!opt.water });
    if (hit) { p.x += hit.px; p.z += hit.pz; return true; }
    return false;
  }

  function faceTo(p, tx, tz, dt, rate) {
    const dh = Math.atan2(tz - p.z, tx - p.x);
    p.h = U.angDamp(p.h, dh, rate || 6, dt);
    // 고개는 목표 쪽을 살짝 본다
    let rel = ((dh - p.h + Math.PI * 3) % (Math.PI * 2)) - Math.PI;
    p.lookYaw = U.clamp(rel, -0.8, 0.8);
  }

  function nearestBench(x, z, maxD) {
    let best = null, bd = (maxD || 24) * (maxD || 24);
    for (const b of (City.benches || [])) {
      if (b.takenBy && b.takenBy.alive && b.takenBy.act === 'sit') continue;
      const d = U.dist2(b.x, b.z, x, z);
      if (d < bd) { bd = d; best = b; }
    }
    return best;
  }

  // 블록 인덱스 계산 (route에서)
  function blockOf(p) {
    const r = p.route;
    if (!r) return null;
    return r;
  }

  // 횡단보도 건너기 시작 (가장 가까운 도로변)
  function startCrossing(p) {
    const r = p.route; if (!r) return false;
    const x0 = City.RX[r.i] + 7.5, x1 = City.RX[r.i + 1] - 7.5;
    const z0 = City.RZ[r.j] + 7.5, z1 = City.RZ[r.j + 1] - 7.5;
    const cands = [];
    if (r.i > 0) cands.push({ axis: 'x', dir: -1, d: Math.abs(p.x - x0), road: City.RX[r.i], edge: x0 });
    if (r.i < City.RX.length - 2) cands.push({ axis: 'x', dir: 1, d: Math.abs(x1 - p.x), road: City.RX[r.i + 1], edge: x1 });
    if (r.j > 0) cands.push({ axis: 'z', dir: -1, d: Math.abs(p.z - z0), road: City.RZ[r.j], edge: z0 });
    if (r.j < City.RZ.length - 2) cands.push({ axis: 'z', dir: 1, d: Math.abs(z1 - p.z), road: City.RZ[r.j + 1], edge: z1 });
    if (!cands.length) return false;
    cands.sort((a, b) => a.d - b.d);
    const c = cands[0];
    const seg = c.axis === 'x' ? City.RX : City.RZ;
    const cross = c.axis === 'x' ? p.z : p.x;
    // 가장 가까운 교차로 인덱스 (신호 판정)
    let ci = 0, cdd = 1e9;
    for (let k = 0; k < seg.length; k++) { const d = Math.abs(seg[k] - cross); if (d < cdd) { cdd = d; ci = k; } }
    const ix = c.axis === 'x' ? (c.dir < 0 ? r.i : r.i + 1) : ci;
    const iz = c.axis === 'z' ? (c.dir < 0 ? r.j : r.j + 1) : ci;
    const approach = c.axis === 'x'
      ? { x: c.edge + c.dir * 0.55, z: cross }
      : { x: cross, z: c.edge + c.dir * 0.55 };
    const target = c.axis === 'x'
      ? { x: c.edge + c.dir * 16.0, z: cross }
      : { x: cross, z: c.edge + c.dir * 16.0 };
    p.cross = {
      axis: c.axis, dir: c.dir, ix: ix, iz: iz, phase: 'approach',
      approach: approach, target: target, t: 0,
      ni: c.axis === 'x' ? r.i + c.dir : r.i, nj: c.axis === 'z' ? r.j + c.dir : r.j
    };
    p.act = 'cross'; p.actT = 0;
    return true;
  }

  function updateCrossing(p, dt) {
    const c = p.cross;
    if (!c) { p.act = 'walk'; return; }
    c.t += dt;
    if (c.phase === 'approach') {
      p.pose = 'walk'; p.running = false;
      const d = Math.hypot(c.approach.x - p.x, c.approach.z - p.z);
      if (d > 0.5) {
        const sp = Math.min(1.55, 0.6 + d * 0.5);
        movePed(p, ((c.approach.x - p.x) / d) * sp, ((c.approach.z - p.z) / d) * sp, dt);
        p.moving = true;
      } else {
        faceTo(p, c.target.x, c.target.z, dt, 7);
        // 신호 대기: 건너려는 도로의 차량 신호가 정지일 때만
        const st = City.signalState(c.ix, c.iz, c.axis);
        if (st === 'r' || c.t > 14) { c.phase = 'walk'; c.t = 0; }
        else {
          p.pose = 'idle'; p.lookYaw = Math.sin(G.t * 1.6 + p.id) * 0.5;
          if (!p.sayT && Math.random() < dt * 0.22) npcSay(p, U.choice(SAY_WAIT), 2.4, 'cool');
        }
      }
      if (c.t > 40) { p.cross = null; p.act = 'walk'; }
      return;
    }
    // 건너는 중
    p.pose = 'walk'; p.moving = true; p.running = false;
    const dx = c.target.x - p.x, dz = c.target.z - p.z, d = Math.hypot(dx, dz);
    if (d < 0.8) {
      // 새 블록으로 이동
      const ni = U.clamp(c.ni, 0, City.RX.length - 2), nj = U.clamp(c.nj, 0, City.RZ.length - 2);
      p.route = { i: ni, j: nj, s: Math.random(), dir: Math.random() < 0.5 ? 1 : -1 };
      const q = citizenPerimeter(p.route);
      // 현재 위치를 새 블록 둘레의 가장 가까운 지점으로
      const per = [[p.x, q.z0], [q.x1, p.z], [p.x, q.z1], [q.x0, p.z]];
      let bestD = 1e9, bestS = 0;
      for (const pp of per) {
        const dd = U.dist2(pp[0], pp[1], p.x, p.z);
        if (dd < bestD) {
          bestD = dd;
          bestS = pp[1] === q.z0 ? (pp[0] - q.x0) / q.per
            : pp[0] === q.x1 ? (q.W + (pp[1] - q.z0)) / q.per
              : pp[1] === q.z1 ? (q.W + q.H + (q.x1 - pp[0])) / q.per
                : (q.W * 2 + q.H + (q.z1 - pp[1])) / q.per;
        }
      }
      p.route.s = U.clamp(bestS, 0, 0.999);
      p.cross = null; p.act = 'walk'; p.actT = 0;
      return;
    }
    movePed(p, (dx / d) * 1.75, (dz / d) * 1.75, dt);
    // 신호가 바뀌어도 이미 건너는 중이면 계속 (현실적)
  }

  // 사람이 서 있는 곳이 해변인지
  function isBeach(x, z) {
    return x > (City.SAND_X0 || 92) && x < (City.OCEAN_X || 118) && !City.inPier(x, z);
  }

  function updateCitizen(p, dt) {
    p.moving = false;
    p.running = false;
    p.diveT = Math.max(0, (p.diveT || 0) - dt);
    p.actT = (p.actT || 0) - dt;

    // ---- 점원은 카운터를 지킨다 ----
    if (p.role === 'clerk') {
      p.pose = 'idle';
      const pl = G.player;
      const d = U.dist(p.x, p.z, pl.inCar ? pl.inCar.x : pl.x, pl.inCar ? pl.inCar.z : pl.z);
      faceTo(p, pl.inCar ? pl.inCar.x : pl.x, pl.inCar ? pl.inCar.z : pl.z, dt, 4);
      p.lookPitch = d < 6 ? -0.05 : 0;
      if (p.armsUp) { p.pose = 'cower'; p.cowering = true; }
      return;
    }

    // ---- 비 오는 날: 우산을 쓰거나 처마 밑으로 대피 ----
    const rainNow = (VC6.Sandbox && VC6.Sandbox.rainAmount) ? VC6.Sandbox.rainAmount() : 0;
    if (rainNow > 0.3 && p.panicT <= 0) {
      if (p.umbrella == null) p.umbrella = Math.random() < 0.58;
      if (!p.umbrella && !p.rainShelter) {
        const sh = shelterSpot(p.x, p.z);
        if (sh) { p.rainShelter = sh; p.act = 'shelter'; p.actT = 0; }
        else p.umbrella = true;
      }
    } else if (rainNow < 0.14) {
      if (p.umbrella || p.rainShelter || p.act === 'shelter') { p.umbrella = false; p.rainShelter = null; if (p.act === 'shelter') p.act = 'walk'; }
    }
    if (p.act === 'shelter' && p.rainShelter && rainNow > 0.2) {
      const sh = p.rainShelter;
      const dxs = sh.x - p.x, dzs = sh.z - p.z, dsh = Math.hypot(dxs, dzs);
      if (dsh > 0.9) {
        p.pose = 'walk'; p.moving = true; p.running = dsh > 8;
        movePed(p, (dxs / dsh) * (dsh > 8 ? 3.2 : 1.8), (dzs / dsh) * (dsh > 8 ? 3.2 : 1.8), dt);
      } else {
        p.pose = 'idle'; p.moving = false;
        p.h = U.angDamp(p.h, Math.atan2(-dzs, -dxs), 4, dt);
        p.lookYaw = Math.sin(G.t * 0.8 + p.id) * 0.3;
        p.lookPitch = 0.12;
      }
      return;
    }

    // ---- 차량 회피 다이브 ----
    if (p.diveT > 0) {
      p.pose = 'dive';
      movePed(p, p.diveVx || 0, p.diveVz || 0, dt);
      p.diveVx *= 0.9; p.diveVz *= 0.9;
      return;
    }
    p.dodgeCd = Math.max(0, (p.dodgeCd || 0) - dt);
    if (!p.swimming && p.dodgeCd <= 0) {
      for (const v of G.vehicles) {
        if (v.dead || VTYPES[v.type].air) continue;
        const sp2 = Math.hypot(v.vx || 0, v.vz || 0);
        if (sp2 < 4.2) continue;
        const dx = p.x - v.x, dz = p.z - v.z, d = Math.hypot(dx, dz);
        const T2 = VTYPES[v.type];
        if (d > T2.l * 0.55 + 3.0 || d < 0.3) continue;
        const fxv = v.vx / sp2, fzv = v.vz / sp2;
        const along = dx * fxv + dz * fzv;
        const lateral = dx * -fzv + dz * fxv;
        if (along < 0.4) continue;                                  // 차 앞쪽만
        if (Math.abs(lateral) > T2.w * 0.5 + 0.7) continue;          // 진행 경로 안에 있을 때만
        const sideSign = lateral > 0 ? 1 : -1;
        p.diveT = 0.55; p.diveDir = sideSign; p.dodgeCd = 2.6;
        p.diveVx = -fzv * sideSign * 5.6 + fxv * 1.2;
        p.diveVz = fxv * sideSign * 5.6 + fzv * 1.2;
        p.panicT = Math.max(p.panicT || 0, 2.2);
        p.panicX = v.x + fxv * 4; p.panicZ = v.z + fzv * 4;
        if (G.t - (p.screamT || -99) > 6) { p.screamT = G.t; Audio.play('scream', { vol: 0.26 }); }
        return;
      }
    }

    // ---- 공포 반응 (총성/폭발/사고) ----
    if (p.panicT > 0) {
      p.panicT -= dt;
      if (p.cowering) {
        p.pose = 'cower';
        p.cowering = p.panicT > 0.8;
        if (!p.cowering) { p.panicT = Math.max(p.panicT, 2.2); }
        return;
      }
      // 도망 (달리기)
      const sp = p.panicSpeed || 4.9;
      const dx = p.x - p.panicX, dz = p.z - p.panicZ, d = Math.hypot(dx, dz) || 1;
      const wob = Math.sin(G.t * 5 + p.id) * 0.4;
      const c = Math.cos(wob), s = Math.sin(wob);
      const ux = dx / d, uz = dz / d;
      const hx = (ux * c - uz * s), hz = (ux * s + uz * c);
      p.pose = 'walk'; p.running = true; p.moving = true;
      movePed(p, hx * sp, hz * sp, dt, { turn: 9, phaseK: 4.6 });
      if (p.panicT <= 0) {
        p.act = 'walk'; p.actT = 0; assignRoute(p, p.x, p.z);
        p.running = false;
      }
      return;
    }
    p.cowering = false;

    // ---- 상태별 행동 ----
    const act = p.act || (p.act = 'walk');

    if (act === 'cross') { updateCrossing(p, dt); return; }

    if (act === 'sit') {
      const b = p.bench;
      if (!b || p.actT <= 0) {
        if (b) b.takenBy = null;
        p.bench = null; p.act = 'walk'; p.actT = 0; p.seatY = 0;
        p.pose = 'idle';
        return;
      }
      const fx = b.x - BENCH_C.x, fz = b.z - BENCH_C.z, fl = Math.hypot(fx, fz) || 1;
      p.h = Math.atan2(fz / fl, fx / fl);
      p.x = b.x; p.z = b.z; p.seatY = 0.47;
      p.pose = 'sit'; p.moving = false;
      p.lookYaw = Math.sin(G.t * 0.7 + p.id) * 0.5;
      // 가끔 스마트폰
      if (p.actT < p.actDur * 0.45 && Math.random() < dt * 0.25) p.phone = !p.phone;
      return;
    }

    if (act === 'think' || act === 'phone') {
      p.pose = act === 'phone' ? 'idle' : 'idle';
      if (act === 'phone') { p.phone = true; p.lookPitch = 0.34; }
      p.lookYaw = Math.sin(G.t * 0.9 + p.id * 2) * 0.7;
      if (p.actT <= 0) { p.phone = false; p.lookPitch = 0; p.act = 'walk'; p.actT = 0; }
      return;
    }

    if (act === 'talkP') {
      // 플레이어와의 즉석 대화 반응: 잠시 멈춰 마주 보고 말풍선
      const pl2 = G.player;
      const tx2 = pl2.inCar ? pl2.inCar.x : pl2.x, tz2 = pl2.inCar ? pl2.inCar.z : pl2.z;
      const dx = tx2 - p.x, dz = tz2 - p.z;
      p.pose = 'talk'; p.moving = false;
      if (Math.hypot(dx, dz) > 0.4) { p.h = U.angDamp(p.h, Math.atan2(dz, dx), 7, dt); p.lookYaw = 0; }
      p.headPitchNow = 0.03 + Math.sin(G.t * 2 + p.id) * 0.05;
      if (p.actT <= 0) { p.act = 'walk'; p.actT = 0; p.lookYaw = 0; }
      return;
    }

    if (act === 'talk') {
      const o = p.partner;
      if (!o || !o.alive || o.partner !== p) { p.partner = null; p.act = 'walk'; p.actT = 0; return; }
      const dx = o.x - p.x, dz = o.z - p.z, d = Math.hypot(dx, dz) || 1;
      if (d > 1.6) {
        p.pose = 'walk';
        movePed(p, (dx / d) * 1.35, (dz / d) * 1.35, dt);
        p.moving = true;
      } else {
        p.pose = 'talk';
        p.h = Math.atan2(dz, dx);
        p.lookYaw = U.clamp(((Math.atan2(dz, dx) - p.h + Math.PI * 3) % (Math.PI * 2)) - Math.PI, -0.5, 0.5);
        p.headPitchNow = 0.03 + Math.sin(G.t * 2 + p.id) * 0.05;
        // 서로 주고받는 일상 대사 말풍선
        p.nextSay = (p.nextSay || 0) - dt;
        if (p.talkTurn && p.nextSay <= 0) {
          if (p.talkLine) npcSay(p, p.talkLine, 3.0, '');
          p.talkTurn = false;
          if (o.partner === p) { o.talkTurn = true; o.nextSay = 3.3; }
        }
      }
      if (p.actT <= 0) {
        if (o.partner === p) { o.partner = null; o.act = 'walk'; o.actT = U.rand(0.2, 1.5); }
        p.partner = null; p.act = 'walk'; p.actT = 0;
      }
      return;
    }

    if (act === 'swim') {
      p.pose = 'swim'; p.swimming = true;
      if (p.actT <= 0) { p.swimming = false; p.act = 'walk'; p.actT = 0; p.y = 0; return; }
      // 해안선 근처에서 헤엄
      const ox = City.OCEAN_X || 118;
      const tx = ox + 3 + Math.sin(G.t * 0.5 + p.id) * 2.5;
      const dx = tx - p.x, dz = Math.sin(G.t * 0.7 + p.id * 2) * 1.2;
      p.y = -0.5;
      movePed(p, dx * 0.35, dz * 0.35, dt, { water: true, phaseK: 2.2 });
      p.moving = true;
      return;
    }

    if (act === 'beach') {
      // 일광욕 (모래 위에 앉아/눕기)
      p.pose = 'sit'; p.seatY = 0.22;
      p.lookPitch = -0.12;
      p.lookYaw = Math.sin(G.t * 0.5 + p.id) * 0.4;
      p.skin = p.skin;
      if (p.actT <= 0) { p.act = 'walk'; p.actT = 0; }
      return;
    }

    if (act === 'benchwalk') {
      const b = p.bench;
      if (!b) { p.act = 'walk'; return; }
      const dx = b.x - p.x, dz = b.z - p.z, d = Math.hypot(dx, dz);
      if (d < 0.75) {
        b.takenBy = p;
        p.act = 'sit'; p.actT = p.actDur = U.rand(9, 26); p.seatY = 0.47;
        return;
      }
      p.pose = 'walk'; p.moving = true;
      movePed(p, (dx / d) * 1.5, (dz / d) * 1.5, dt);
      if (p.actT < -18) { p.bench = null; p.act = 'walk'; }
      return;
    }

    // ---- 기본: 인도 걷기 ----
    if (!p.route) assignRoute(p, p.x, p.z);
    const r = p.route;
    const q = citizenPerimeter(r);
    const speed = p.speed || 1.5;
    r.s = (r.s + (r.dir * speed * dt) / q.per + 1) % 1;
    const pt = routePoint(r);
    p.x = pt.x; p.z = pt.z; p.h = pt.h;
    p.pose = 'walk'; p.moving = true;
    p.walkPhase += dt * speed * 3.6;
    p.y = 0;
    // 고개 돌리기 (주변을 살핀다)
    p.lookYaw = Math.sin(G.t * 0.8 + p.id * 1.7) * 0.55;
    p.lookPitch = 0;
    // 플레이어가 가까이 지나가면 쳐다본다 + 인사 말풍선
    const pl = G.player;
    const px = pl.inCar ? pl.inCar.x : pl.x, pz = pl.inCar ? pl.inCar.z : pl.z;
    const pd = U.dist(p.x, p.z, px, pz);
    if (pd < 7) {
      let rel = ((Math.atan2(pz - p.z, px - p.x) - p.h + Math.PI * 3) % (Math.PI * 2)) - Math.PI;
      p.lookYaw = U.clamp(rel, -0.9, 0.9);
      if (pd < 5.2 && !pl.inCar && p.greetCd <= 0 && p.panicT <= 0 && p.act !== 'talk') {
        p.greetCd = U.rand(26, 55);
        if (p.rel < -15) npcSay(p, '…(경계하는 눈빛)', 2.4, '');
        else if (Math.random() < 0.62 || p.rel > 20) npcSay(p, p.rel > 20 ? U.choice(SAY_GREET2) : U.choice(SAY_GREET), 2.4, 'happy');
      }
    }
    // 다음 행동 결정
    if (p.actT <= 0 && Math.random() < dt * 0.22) {
      const roll = Math.random();
      const beach = isBeach(p.x, p.z);
      if (beach && roll < 0.5) {
        if (roll < 0.22 && p.x < (City.OCEAN_X || 118) - 9) {
          p.act = 'swim'; p.actT = U.rand(8, 18);
        } else {
          p.act = 'beach'; p.actT = U.rand(12, 26);
          p.x += U.rand(-1.5, 1.5); p.z += U.rand(-1.5, 1.5);
        }
      } else if (roll < 0.34) {
        const b = nearestBench(p.x, p.z, 26);
        if (b) { p.bench = b; p.act = 'benchwalk'; p.actT = 0; }
        else { p.act = 'think'; p.actT = U.rand(1.5, 3.5); }
      } else if (roll < 0.52) {
        p.act = 'phone'; p.actT = U.rand(3, 7);
      } else if (roll < 0.70) {
        // 대화 상대 찾기
        let mate = null, md = 9;
        for (const o of G.people) {
          if (o === p || !o.alive || o.kind !== 'citizen' || o.partner || o.role === 'clerk') continue;
          if (o.panicT > 0 || o.act === 'sit' || o.act === 'swim') continue;
          const d2 = U.dist(p.x, p.z, o.x, o.z);
          if (d2 < md) { md = d2; mate = o; }
        }
        if (mate) {
          const li = Math.floor(Math.random() * SAY_A.length);
          p.partner = mate; mate.partner = p;
          p.act = 'talk'; p.actT = U.rand(7, 15);
          mate.act = 'talk'; mate.actT = p.actT + U.rand(0.5, 2);
          p.talkLine = SAY_A[li]; mate.talkLine = SAY_B[li];
          p.talkTurn = true; mate.talkTurn = false;
          p.nextSay = 0.4; mate.nextSay = 3.2; p.sayT = 0; mate.sayT = 0;
        } else { p.act = 'think'; p.actT = U.rand(1.5, 3); }
      } else if (roll < 0.80) {
        if (!startCrossing(p)) { p.act = 'think'; p.actT = 2; }
      } else {
        p.act = 'think'; p.actT = U.rand(0.8, 2.2);
      }
      p.actDur = p.actT;
      return;
    }
    // 블록 바꾸기
    if (!r.hold && Math.random() < dt * 0.12) {
      r.i = U.clamp(r.i + U.randInt(-1, 1), 0, City.RX.length - 2);
      r.j = U.clamp(r.j + U.randInt(-1, 1), 0, City.RZ.length - 2);
      if (r.i === 4 && r.j === 2 && Math.random() < 0.6) { r.i = 3; }
    }
  }
  function moveTowardPoint(p, tx, tz, speed, dt, stopDist) {
    const dx = tx - p.x, dz = tz - p.z, d = Math.hypot(dx, dz);
    if (d > (stopDist || 0.3)) {
      const vx = (dx / d) * speed, vz = (dz / d) * speed;
      p.x += vx * dt; p.z += vz * dt;
      p.h = U.angDamp(p.h, Math.atan2(vz, vx), 9, dt);
      p.walkPhase += dt * speed * 2.8;
      p.moving = true;
    } else p.moving = false;
    const hit = collideWorldCircle(p.x, p.z, 0.42);
    if (hit) { p.x += hit.px; p.z += hit.pz; }
    return d;
  }

  function updateHostile(p, dt) {
    const pl = G.player;
    p.moving = false;
    p.aggroT -= dt;
    if (p.stunT > 0) { p.stunT -= dt; return; }
    const tx = pl.inCar ? pl.inCar.x : pl.x, tz = pl.inCar ? pl.inCar.z : pl.z;
    const dx = tx - p.x, dz = tz - p.z, d = Math.hypot(dx, dz);
    p.h = U.angDamp(p.h, Math.atan2(dz, dx), 8, dt);
    p.strafeT -= dt;
    if (p.strafeT <= 0) { p.strafeT = U.rand(1.2, 2.8); p.strafe = Math.random() < 0.5 ? 1 : -1; }
    const ideal = p.role === 'boss' ? 9 : 11;
    // 경찰: 체력이 줄거나 사거리 밖이면 근처 엄폐물로 이동해 엄폐 사격
    if (p.kind === 'cop') {
      p.coverT = (p.coverT || 0) - dt;
      if (!p.cover && p.coverT <= 0 && (p.hp < p.maxHp * 0.65 || d > 26)) {
        let best = null, bd = 100;
        for (const rc of City.colliders) {
          const cx = (rc.x0 + rc.x1) / 2, cz = (rc.z0 + rc.z1) / 2;
          const dd = U.dist(p.x, p.z, cx, cz);
          if (dd > 14 || dd < 2) continue;
          const pl2 = U.dist(tx, tz, cx, cz);
          if (pl2 < 6) continue;
          if (dd < bd) { bd = dd; best = rc; }
        }
        if (best) {
          // 적 반대편에 몸을 숨긴다
          const cx = (best.x0 + best.x1) / 2, cz = (best.z0 + best.z1) / 2;
          const ux = cx - tx, uz = cz - tz, ul = Math.hypot(ux, uz) || 1;
          const ox = cx + (ux / ul) * ((best.x1 - best.x0) * 0.5 + 0.7), oz = cz + (uz / ul) * ((best.z1 - best.z0) * 0.5 + 0.7);
          p.cover = { x: ox, z: oz, t: U.rand(3, 6) };
          p.coverT = U.rand(4, 8);
        } else p.coverT = 3;
      }
      if (p.cover) {
        p.cover.t -= dt;
        if (p.cover.t > 0 && U.dist(p.x, p.z, p.cover.x, p.cover.z) > 0.6) {
          moveTowardPoint(p, p.cover.x, p.cover.z, 4.2, dt, 0.5);
          p.h = U.angDamp(p.h, Math.atan2(tz - p.z, tx - p.x), 6, dt);
          return;
        }
        if (p.cover.t <= 0) { p.cover = null; }
      }
    }
    if (d > ideal + 4) moveTowardPoint(p, tx, tz, p.kind === 'cop' ? 4.5 : 3.8, dt, 0.4);
    else if (d < ideal - 4.5) {
      // 뒤로 물러나며 사격
      const ux = -dx / (d || 1), uz = -dz / (d || 1);
      p.x += ux * 2.2 * dt; p.z += uz * 2.2 * dt;
      p.walkPhase += dt * 7; p.moving = true;
      const hit = collideWorldCircle(p.x, p.z, 0.42);
      if (hit) { p.x += hit.px; p.z += hit.pz; }
    } else {
      // 측면 스텝
      const ux = -dz / (d || 1) * p.strafe, uz = dx / (d || 1) * p.strafe;
      const nx = p.x + ux * 1.8 * dt, nz = p.z + uz * 1.8 * dt;
      if (!collideWorldCircle(nx, nz, 0.42) && Math.abs(nx) < 156 && !City.isWater(nx, nz)) { p.x = nx; p.z = nz; p.walkPhase += dt * 6; p.moving = true; }
      else p.strafe = -p.strafe;
    }
    // 사격
    p.shootT -= dt;
    const range = p.kind === 'cop' ? 24 : 26;
    if (d < range && p.shootT <= 0 && pl.alive && !pl.dead) {
      if (losClear(p.x, p.z, tx, tz)) {
        p.shootT = p.role === 'boss' ? 0.95 : p.kind === 'cop' ? 1.35 : 1.25;
        const spreadBase = p.role === 'boss' ? 0.08 : p.kind === 'cop' ? 0.11 : 0.13;
        npcShoot(p, p.dmg + (d < 10 ? 2 : 0), spreadBase + Math.min(0.12, d * 0.004), p.kind === 'cop' ? 'pistol' : 'smg');
      } else p.shootT = 0.4;
    }
    if (p.kind === 'cop' && (p.aggroT <= 0 && G.player.stars === 0) && d > 40) {
      p.state = 'leave'; p.leaveT = 14;
    }
  }

  // 두 무리끼리 총격전 (거리 이벤트)
  function updateDuel(p, dt) {
    const foes = p.duel.filter((q) => q && q.alive);
    if (!foes.length) { p.duel = null; p.aggroT = 0; p.state = 'idle'; return; }
    let best = null, bd = 1e9;
    for (const q of foes) { const d = U.dist2(p.x, p.z, q.x, q.z); if (d < bd) { bd = d; best = q; } }
    const d = Math.sqrt(bd);
    p.h = U.angDamp(p.h, Math.atan2(best.z - p.z, best.x - p.x), 7, dt);
    p.pose = 'idle'; p.gun = true;
    p.shootT = (p.shootT || 0) - dt;
    if (d > 16) {
      moveTowardPoint(p, best.x, best.z, 3.4, dt, 0.6);
      p.moving = true;
    } else if (d < 7) {
      const ux = (p.x - best.x) / (d || 1), uz = (p.z - best.z) / (d || 1);
      movePedStep(p, ux * 2.2 * dt, uz * 2.2 * dt);
      p.moving = true;
    }
    if (p.shootT <= 0 && d < 26 && losClear(p.x, p.z, best.x, best.z)) {
      p.shootT = U.rand(0.7, 1.5);
      npcShoot(p, p.dmg || 7, 0.12, 'pistol');
      if (Math.random() < 0.42) applyDamagePerson(best, (p.dmg || 7) * 0.7, p.kind === 'cop' ? 'cop' : 'gang');
    }
    if (Math.random() < dt * 0.5) panicNear(p.x, p.z, 18, p.x, p.z);
  }
  function movePedStep(p, dx, dz) {
    p.x += dx; p.z += dz;
    const hit = collideWorldCircle(p.x, p.z, 0.42);
    if (hit) { p.x += hit.px; p.z += hit.pz; }
  }

  function updatePeople(dt) {
    const pl = G.player;
    for (let i = 0; i < G.people.length; i++) {
      const p = G.people[i];
      if (!p.alive) {
        if (p.kind !== 'gang' || p.role === 'guard') p.deadT -= dt;
        else p.deadT = Math.min(p.deadT - dt, -50);
        continue;
      }
      if (p.kind === 'driver') { if (p.car) { p.x = p.car.x; p.z = p.car.z; } continue; }
      if (p.sparFoe) { p.moving = false; p.pose = 'idle'; continue; }
      if (p.sayT > 0) { p.sayT -= dt; if (p.sayT <= 0) { p.say = ''; p.sayKind = ''; } }
      if (p.greetCd > 0) p.greetCd -= dt;
      p.hitFlash = Math.max(0, (p.hitFlash || 0) - dt);
      if (p.kind === 'citizen') { updateCitizen(p, dt); }
      else if (p.kind === 'cop') {
        if (p.duel && p.duel.length) { updateDuel(p, dt); continue; }
        if (G.player.stars > 0 && p.aggroT <= 0 && p.state === 'idle') {
          const d = Math.hypot(p.x - pl.x, p.z - pl.z);
          if (d < 70) { p.state = 'chase'; p.aggroT = 80; }
        }
        if (p.state === 'chase') {
          const plp = G.player;
          const pdx = (plp.inCar ? plp.inCar.x : plp.x) - p.x, pdz = (plp.inCar ? plp.inCar.z : plp.z) - p.z;
          const pd = Math.hypot(pdx, pdz);
          if (pd < 30 && losClear(p.x, p.z, plp.inCar ? plp.inCar.x : plp.x, plp.inCar ? plp.inCar.z : plp.z)) { p.lostT = 0; }
          else p.lostT = (p.lostT || 0) + dt;
          if (p.lostT > 4.5) { p.state = 'search'; p.searchT = 16; p.lostT = 0; }
        }
        if (p.state === 'search') {
          p.searchT = (p.searchT || 0) - dt;
          const lk = G.lastKnown || { x: p.x, z: p.z };
          const d = U.dist(p.x, p.z, lk.x, lk.z);
          p.pose = 'walk'; p.moving = true; p.running = d > 12;
          if (d > 2.4) moveTowardPoint(p, lk.x, lk.z, d > 12 ? 5.2 : 2.4, dt, 1.2);
          else {
            // 수색: 주변을 살피며 배회
            p.wanderT = (p.wanderT || 0) - dt;
            if (p.wanderT <= 0) { p.wanderT = U.rand(1.2, 2.6); p.wander = { x: lk.x + U.rand(-7, 7), z: lk.z + U.rand(-7, 7) }; }
            if (p.wander) moveTowardPoint(p, p.wander.x, p.wander.z, 1.8, dt, 0.6);
            p.lookYaw = Math.sin(G.t * 1.6 + p.id) * 0.9;
          }
          const plp2 = G.player;
          const tdx = (plp2.inCar ? plp2.inCar.x : plp2.x) - p.x, tdz = (plp2.inCar ? plp2.inCar.z : plp2.z) - p.z;
          if (Math.hypot(tdx, tdz) < 24 && losClear(p.x, p.z, plp2.inCar ? plp2.inCar.x : plp2.x, plp2.inCar ? plp2.inCar.z : plp2.z)) {
            p.state = 'chase'; p.aggroT = 60; G.lastKnown = { x: plp2.x, z: plp2.z, t: G.t };
            toast('🚔 경찰이 다시 발견했다!', 'warn');
          }
          if (p.searchT <= 0) { p.state = 'leave'; p.leaveT = 8; }
        }
        else if (p.state === 'chase' || (p.aggroT > 0 && p.state !== 'leave')) updateHostile(p, dt);
        else if (p.state === 'leave') {
          p.leaveT -= dt;
          // 경찰은 현장을 떠난다 (경찰서 복귀 대신 정리)
          const away = Math.atan2(p.z - G.player.z, p.x - G.player.x);
          moveTowardPoint(p, p.x + Math.cos(away) * 10, p.z + Math.sin(away) * 10, 3.6, dt, 0.5);
          if (p.leaveT <= 0) { p.alive = false; p.deadT = 0.05; p.despawn = true; }
        } else {
          // 순찰: 집 주변 서성임
          p.restT = (p.restT || 0) - dt;
          if (p.restT <= 0) {
            p.restT = U.rand(2.5, 5);
            p.wander = p.home ? { x: p.home.x + U.rand(-8, 8), z: p.home.z + U.rand(-3, 3) } : null;
          }
          if (p.wander) moveTowardPoint(p, p.wander.x, p.wander.z, 1.5, dt, 0.5);
        }
      } else if (p.kind === 'gang') {
        // 거리 총격전: 상대 무리와 교전
        if (p.duel && p.duel.length) {
          updateDuel(p, dt);
          continue;
        }
        if (p.aggroT > 0 && p.state !== 'leave') { updateHostile(p, dt); }
        else if (p.state === 'leave') {
          p.leaveT -= dt;
          moveTowardPoint(p, p.x + Math.sin(p.id) * 3, p.z + 6, 2.6, dt, 0.5);
          if (p.leaveT <= 0) { p.alive = false; p.deadT = 0.1; p.despawn = true; }
        } else {
          // 클럽 앞 대기: 가끔 제자리 주변을 배회
          p.restT = (p.restT || 0) - dt;
          if (p.restT <= 0) {
            p.restT = U.rand(2, 4.5);
            p.wander = { x: p.home.x + U.rand(-4, 4), z: Math.max(49.5, Math.min(55, p.home.z + U.rand(-2, 2))) };
          }
          if (p.wander) moveTowardPoint(p, p.wander.x, p.wander.z, 1.2, dt, 0.4);
          if (G.player.stars > 0 && Math.hypot(p.x - pl.x, p.z - pl.z) < 12) { p.aggroT = 10; p.state = 'chase'; }
        }
      }
    }
    // 죽은/떠난 사람 정리
    for (let i = G.people.length - 1; i >= 0; i--) {
      const p = G.people[i];
      if (!p.alive && (p.despawn || p.deadT <= 0)) {
        if (p.kind === 'gang' && p.role !== 'guard' && !p.despawn) {
          // 클럽 갱단은 재등장을 위해 배열에 유지 (시체는 잠시 후 사라짐)
          if (p.deadT < -999) p.deadT = -999;
          continue;
        }
        G.people.splice(i, 1);
      }
    }
    // 정리된 갱단 참조 제거
    for (let i = G.gang.length - 1; i >= 0; i--) if (!G.people.includes(G.gang[i])) G.gang.splice(i, 1);
  }

  // ---------- 플레이어 업데이트 ----------
  function applyInputToCar(car, dt) {
    const inp = G.input, p = G.player;
    let gas = inp.gas, brake = inp.brake, steer = inp.steer;
    // 키보드
    const k = G.keys;
    if (k['KeyW'] || k['ArrowUp']) gas = 1;
    if (k['KeyS'] || k['ArrowDown']) brake = 1;
    if (k['KeyA'] || k['ArrowLeft']) steer = -1;
    if (k['KeyD'] || k['ArrowRight']) steer = 1;
    // 조이스틱 보조(버튼 입력이 없을 때)
    if (gas === 0 && brake === 0) { if (inp.mz > 0.3) gas = inp.mz; else if (inp.mz < -0.3) brake = -inp.mz; }
    if (steer === 0 && Math.abs(inp.mx) > 0.2) steer = inp.mx;
    const boost = inp.boost || !!k['ShiftLeft'] || !!k['ShiftRight'];
    const drift = inp.drift || !!k['Space'];
    const T = VTYPES[car.type];
    if (T.air) { airPhys(car, dt, gas, brake, U.clamp(steer, -1, 1), boost, drift); return; }
    vehiclePhys(car, dt, gas, brake, U.clamp(steer, -1, 1), drift, boost);
    car.x += car.vx * dt; car.z += car.vz * dt;
    if (T.water) {
      // 부력: 수면에 잠긴 자세 + 파도 흔들림
      car.y = -0.2 + Math.sin(G.t * 2.1 + car.id) * 0.05 + Math.min(0.1, Math.hypot(car.vx, car.vz) * 0.004);
      car.pitch = U.damp(car.pitch || 0, -U.clamp(Math.hypot(car.vx, car.vz) / (T.max || 1), 0, 1) * 0.08, 3, dt);
      // 모래/부두에 올라가면 물 쪽으로 밀려나고 파손
      if (!City.isWater(car.x, car.z)) {
        if (City.inPier(car.x, car.z)) {
          const mid = (City.PIER.z0 + City.PIER.z1) / 2;
          car.z = U.damp(car.z, car.z < mid ? City.PIER.z0 - 1.8 : City.PIER.z1 + 1.8, 9, dt);
        }
        car.x = U.damp(car.x, Math.max(car.x, City.OCEAN_X + 1.4), 7, dt);
        car.vx *= 0.25; car.vz *= 0.25;
        if (G.t - (car.lastSfx || 0) > 0.8) { car.lastSfx = G.t; Audio.play('crash', { vol: 0.22 }); }
      }
    }
  }

  // 헬리콥터 비행 (수직 상승/하강 + 전후진 + 요 회전)
  // 경비행기: 활주 → 이륙 → 선회. 속도가 없으면 고도를 못 올린다.
  function planePhys(v, dt, throttle, brake, steer, up, down) {
    const T = VTYPES[v.type];
    let sp = v.airspeed || 0;
    if (throttle > 0) sp += T.acc * 1.5 * throttle * dt;
    if (brake > 0) sp -= T.acc * 1.3 * brake * dt;
    if (throttle <= 0 && brake <= 0) sp -= 1.6 * dt;
    // 활주로가 아닌 곳(잔디/모래)은 가속이 느리다
    const onRunway = v.x > City.AIRPORT.runway.x - 16 && v.x < City.AIRPORT.runway.x + 16 && v.z > City.AIRPORT.runway.z0 - 6 && v.z < City.AIRPORT.runway.z1 + 6;
    if (!onRunway && v.y < 0.6) sp -= 2.4 * dt;
    sp = U.clamp(sp, -4, T.max * 1.15);
    v.airspeed = sp;
    const liftSpeed = 34;                       // 이륙 속도
    const canFly = sp > liftSpeed;
    v.h += steer * T.turn * (0.35 + 0.65 * Math.min(1, sp / 40)) * dt;
    // 상승/하강: 이륙 속도 이상에서만
    const lift = (up ? 1 : 0) - (down ? 1 : 0);
    let targetVy = 0;
    if (canFly) targetVy = lift * 8.5 + 0.7;
    else if (v.y > 0.4) targetVy = -3.2;
    v.vy = U.damp(v.vy || 0, targetVy, 2.2, dt);
    v.y = Math.max(0, (v.y || 0) + v.vy * dt);
    const fx = Math.cos(v.h), fz = Math.sin(v.h);
    v.vx = fx * sp; v.vz = fz * sp;
    const nx = v.x + v.vx * dt, nz = v.z + v.vz * dt;
    if (v.y > 2.2) { v.x = nx; v.z = nz; }
    else {
      const hit = collideWorldCircle(nx, nz, T.w * 0.42, { feetY: v.y, allowWater: true });
      if (hit) {
        v.x += hit.px; v.z += hit.pz; v.vx *= 0.2; v.vz *= 0.2; v.airspeed *= 0.3;
        if (G.t - (v.lastSfx || 0) > 0.5) { v.lastSfx = G.t; Audio.play('crash', { vol: 0.4 }); damageVehicle(v, 8, 'crash'); }
      } else { v.x = nx; v.z = nz; }
    }
    const gnd = (VC6.Sandbox && VC6.Sandbox.groundAt) ? VC6.Sandbox.groundAt(v.x, v.z, v.y + 0.7) : 0;
    if (v.y <= gnd) {
      if (v.vy < -4) damageVehicle(v, Math.min(60, Math.abs(v.vy) * 3), 'crash');
      v.y = gnd; v.vy = 0;
    }
    v.roll = U.damp(v.roll || 0, -steer * 0.35 * Math.min(1, sp / 40), 3, dt);
    v.pitch = U.damp(v.pitch || 0, U.clamp(v.vy * 0.06, -0.25, 0.3), 3, dt);
    v.rotor = ((v.rotor || 0) + dt * (6 + Math.abs(sp) * 0.9)) % (Math.PI * 2);
    v.boosting = false;
    v.braking = brake > 0.05;
  }
  Game.planePhys = planePhys;

  function airPhys(v, dt, throttle, brake, steer, up, down) {
    const T = VTYPES[v.type];
    if (T.plane) { planePhys(v, dt, throttle, brake, steer, up, down); return; }
    const lift = (up ? 1 : 0) - (down ? 1 : 0);
    const sp01 = Math.min(1, Math.abs(v.airspeed || 0) / 16);
    v.h += steer * T.turn * (0.55 + 0.45 * sp01) * dt;
    let sp = v.airspeed || 0;
    if (throttle > 0) sp += T.acc * 1.6 * throttle * dt;
    if (brake > 0) sp -= T.acc * 1.5 * brake * dt;
    if (throttle <= 0 && brake <= 0) sp *= Math.exp(-dt * 0.4);
    sp = U.clamp(sp, -9, T.max);
    v.airspeed = sp;
    const targetVy = lift * 9 + (throttle > 0.15 ? 1.8 : 0) - (sp < 3 ? 1.2 : 0.16);
    v.vy = U.damp(v.vy || 0, targetVy, 2.6, dt);
    v.y = Math.max(0, (v.y || 0) + v.vy * dt);
    const fx = Math.cos(v.h), fz = Math.sin(v.h);
    v.vx = fx * sp; v.vz = fz * sp;
    const nx = v.x + v.vx * dt, nz = v.z + v.vz * dt;
    const hit = collideWorldCircle(nx, nz, T.w * 0.42, { feetY: v.y, allowWater: true });
    if (hit) {
      v.x += hit.px; v.z += hit.pz; v.vx *= 0.2; v.vz *= 0.2; v.airspeed *= 0.35;
      if (G.t - (v.lastSfx || 0) > 0.5) { v.lastSfx = G.t; Audio.play('crash', { vol: 0.4 }); }
    } else { v.x = nx; v.z = nz; }
    // 바다 위 발치 흔들림
    const g = (VC6.Sandbox && VC6.Sandbox.groundAt) ? VC6.Sandbox.groundAt(v.x, v.z, v.y + 0.7) : 0;
    if (v.y <= g) {
      if (v.vy < -4) damageVehicle(v, Math.min(45, Math.abs(v.vy) * 2.4), 'crash');
      v.y = g; v.vy = 0;
    }
    v.roll = U.damp(v.roll || 0, -steer * 0.15 * sp01, 3, dt);
    v.pitch = U.damp(v.pitch || 0, U.clamp(sp / T.max, -0.2, 0.3) * 0.16 - lift * 0.04, 3, dt);
    v.boosting = false;
  }
  Game.airPhys = airPhys;

  function updatePlayer(dt) {
    const p = G.player, inp = G.input, k = G.keys;
    if (p.dead) {
      p.deadT -= dt;
      if (p.deadT <= 0) respawnPlayer();
      return;
    }
    p.hurtT = Math.max(0, p.hurtT - dt);
    p.punchT = Math.max(0, p.punchT - dt);
    p.fireCd -= dt;
    // 체력 재생
    p.regenT += dt;
    if (p.regenT > 4 && p.hp < p.maxHp) p.hp = Math.min(p.maxHp, p.hp + 3 * dt);
    if (p.reloading) {
      p.reloadT -= dt;
      if (p.reloadT <= 0) { p.reloading = false; p.mag[p.weapon] = WEAPONS[p.weapon].mag; }
    }
    if (G.god.ammo) { for (let i = 0; i < WEAPONS.length; i++) if (WEAPONS[i].mag) p.mag[i] = WEAPONS[i].mag; }
    if (p.ridingBus) {
      const b = p.ridingBus;
      // 버스 내부 정렬: 통로 중앙에 앉은 자세로 붙어 있고, 3D/2D 모델은 그리지 않는다
      p.x = b.x + Math.cos(b.h) * 0.4;
      p.z = b.z + Math.sin(b.h) * 0.4;
      p.y = 0.62; p.vx = p.vz = 0; p.h = b.h;
      p.moving = false; p.poseDebug = 'drive'; p.hidden = true;
      if (G.input.jump || G.keys['KeyE']) {
        G.input.jump = false; G.keys['KeyE'] = false;
        p.ridingBus = null; p.y = 0; p.hidden = false;
        const side = 2.9;
        p.x = b.x + Math.cos(b.h + Math.PI / 2) * side;
        p.z = b.z + Math.sin(b.h + Math.PI / 2) * side;
        toast('🚌 버스에서 내렸다', 'info');
      }
      return;
    }
    p.hidden = false;
    if (p.inCar) {
      const car = p.inCar;
      const cT0 = VTYPES[car.type];
      applyInputToCar(car, dt);
      if (!cT0.air) vehicleWorldCollide(car, dt);
      p.x = car.x; p.z = car.z; p.h = car.h;
      p.y = car.y || 0; p.vy = 0; p.swim = false;
      if (car.type === 'heli') p.stamina = Math.min(100, (p.stamina || 0) + dt * 24);
      p.vx = car.vx; p.vz = car.vz;
      p.aimDir = car.h;
      p.moving = false;
      // 보트: 물보라 / 헬기: 프로펠러 세척 바람
      if (cT0.water) {
        const wsp = Math.hypot(car.vx, car.vz);
        car.waterSpray = U.damp(car.waterSpray || 0, U.clamp(wsp / cT0.max, 0, 1), 3, dt);
        if (wsp > 5 && Math.random() < Math.min(1, dt * 30)) {
          const bx = car.x - Math.cos(car.h) * cT0.l * 0.55, bz = car.z - Math.sin(car.h) * cT0.l * 0.55;
          const sg = Math.random() < 0.5 ? -1 : 1;
          addFx({ x: bx + -Math.sin(car.h) * sg * cT0.w * 0.4, y: 0.12, z: bz + Math.cos(car.h) * sg * cT0.w * 0.4,
            vx: -Math.cos(car.h) * U.rand(2, 6), vy: U.rand(2, 4.5), vz: -Math.sin(car.h) * U.rand(2, 6), life: 0.7, max: 0.7, size: 0.5, color: [0.86, 0.96, 1], kind: 'glow', grav: 7 });
        }
      }
      if (cT0.air && car.y > 1) {
        if (Math.random() < Math.min(1, dt * 26)) addFx({ x: car.x + U.rand(-2, 2), y: car.y - 0.4, z: car.z + U.rand(-2, 2), vx: U.rand(-1, 1), vy: -3, vz: U.rand(-1, 1), life: 0.5, max: 0.5, size: 0.9, color: [0.8, 0.88, 1], kind: 'smoke', grav: -1 });
      }
      // 드리프트 타이어 연기 + 부스트 배기 불티
      const csp = Math.hypot(car.vx, car.vz), cfx = Math.cos(car.h), cfz = Math.sin(car.h);
      const cT = VTYPES[car.type];
      if ((inp.drift || k['Space']) && csp > 6.5 && G.fx.length < 560) {
        for (const sg of [-1, 1]) {
          if (Math.random() < Math.min(1, dt * 48)) {
            addFx({ x: car.x - cfx * cT.l * 0.3 - cfz * sg * cT.w * 0.4, y: 0.16, z: car.z - cfz * cT.l * 0.3 + cfx * sg * cT.w * 0.4, vx: -cfx * 1.6 + U.rand(-0.9, 0.9), vy: U.rand(0.8, 1.8), vz: -cfz * 1.6 + U.rand(-0.9, 0.9), life: 0.95, max: 0.95, size: 0.8, color: [0.46, 0.44, 0.48], kind: 'smoke', grav: -0.5 });
          }
        }
      }
      if (car.boosting && Math.random() < Math.min(1, dt * 34) && G.fx.length < 560) {
        const sg = Math.random() < 0.5 ? -1 : 1;
        addFx({ x: car.x - cfx * (cT.l / 2 + 0.3) - cfz * sg * cT.w * 0.3, y: 0.36, z: car.z - cfz * (cT.l / 2 + 0.3) + cfx * sg * cT.w * 0.3, vx: -cfx * U.rand(4, 9) + U.rand(-1, 1), vy: U.rand(0.2, 1.4), vz: -cfz * U.rand(4, 9) + U.rand(-1, 1), life: 0.3, max: 0.3, size: 0.4, color: [0.55, 0.82, 1.0], kind: 'glow', grav: -0.4 });
      }
      // 스키드마크 / 백파이어 / 엔진 연기 등 연출 확장
      const drifting = inp.drift || !!k['Space'];
      if (VC6.Story) VC6.Story.onPlayerCar(car, dt, drifting, inp.brake > 0.5 || !!k['KeyS']);
      // 타이어 스키드음: 드리프트 또는 옆미끄러짐
      const slipK = Math.max(drifting ? 1 : 0, Math.min(1, Math.abs(car.latV || 0) / 6));
      Audio.skidUpdate(csp > 5 && slipK > 0.15, slipK);
      G.cam.fovKick = U.damp(G.cam.fovKick, U.clamp(csp / cT.max, 0, 1), 4, dt);
      // 드라이브바이: 차 안에서 전방으로 사격
      const wantFireCar = inp.fire || k['KeyF'] || (G.pointer.down && G.pointer.active);
      if (wantFireCar || inp.fireTap) { inp.fireTap = false; p.aimDir = car.h; playerFire(); }
      return;
    }
    G.cam.fovKick = U.damp(G.cam.fovKick, 0, 5, dt);
    // 이동 입력
    let mx = inp.mx, mz = inp.mz;
    if (k['KeyW'] || k['ArrowUp']) mz = 1;
    if (k['KeyS'] || k['ArrowDown']) mz = -1;
    if (k['KeyA'] || k['ArrowLeft']) mx = -1;
    if (k['KeyD'] || k['ArrowRight']) mx = 1;
    const mag = Math.hypot(mx, mz);
    if (mag > 1) { mx /= mag; mz /= mag; }
    let wx, wz;
    if (G.renderMode === '2d') {
      // 2D 탑다운은 화면이 항상 북쪽(+x=오른쪽, -z=위) 고정 — 조이스틱 방향 = 화면 방향
      wx = mx; wz = -mz;
    } else {
      const cy = G.cam.yaw;
      const fx = Math.cos(cy), fz = Math.sin(cy), rx = -Math.sin(cy), rz = Math.cos(cy);
      wx = fx * mz + rx * mx; wz = fz * mz + rz * mx;
    }
    const moving = Math.hypot(mx, mz) > 0.12;
    const moveAng = moving ? Math.atan2(wz, wx) : null;
    const SB = VC6.Sandbox;
    const sprint = !!k['ShiftLeft'] || !!k['ShiftRight'];
    // 수영 판정 (바다 x > OCEAN_X, 부두 제외)
    const ground0 = (SB && SB.groundAt) ? SB.groundAt(p.x, p.z, p.y + 0.6) : (City.inPier(p.x, p.z) ? City.PIER.deckY : 0);
    const swimming = City.isWater(p.x, p.z) && p.y <= 0.4;
    if (swimming && !p.swim) { Audio.play('splash', { vol: 0.8 }); burst(p.x, 0.15, p.z, 10, [0.85, 0.95, 1], 3.2, 0.3, 'glow', 0.5); }
    p.swim = swimming;
    let spd = swimming ? 3.2 * (sprint ? 1.28 : 1) : 5.0 * (sprint ? 1.42 : 1);
    if (G.god.on || G.god.speed !== 1) spd *= (G.god.speed || 1);
    if (G.god.fly) spd *= 3.2;
    p.vx = U.damp(p.vx, wx * spd, swimming ? 6 : 14, dt);
    p.vz = U.damp(p.vz, wz * spd, swimming ? 6 : 14, dt);
    // 이동/조이스틱 방향으로 캐릭터가 자연스럽게 바라본다
    if (moveAng != null) p.h = U.angDamp(p.h, moveAng, 16, dt);
    // 신 모드: 비행 / 슈퍼 점프
    if (G.god.fly) {
      p.vy = 0;
      const up = (k['Space'] || inp.jump || k['ShiftLeft']) ? 1 : 0;
      const dn = (inp.brake || k['ControlLeft'] || k['KeyF'] && false) ? 1 : 0;
      p.y = Math.max(0.2, p.y + (up - dn) * 12 * dt);
      p.swim = false; p.drownT = 0;
      if (p.y > ground0 + 0.4) { p.stamina = p.maxStamina; }
    }
    // 점프
    if (!swimming && (inp.jump || k['Space'] || k['KeyJ']) && p.y <= ground0 + 0.02 && p.vy <= 0) {
      p.vy = G.god.superJump ? 15 : 5.6; p.y = ground0 + 0.02; inp.jump = false; Audio.play('jump');
    }
    if (swimming) {
      // 물에 떠서 해엄 (수면에 반쫙 잠긴 자세)
      p.vy = 0; p.y = -0.62 + Math.sin(G.t * 2.4) * 0.05;
      p.stamina = Math.max(0, (p.stamina == null ? 100 : p.stamina) - dt * (sprint ? 13 : 6.5));
      if (G.god.stamina) p.stamina = p.maxStamina || 100;
      if (Math.random() < dt * 4) {
        addFx({ x: p.x + U.rand(-0.7, 0.7), y: 0.04, z: p.z + U.rand(-0.7, 0.7), vx: 0, vy: U.rand(0.6, 1.4), vz: 0, life: 0.5, max: 0.5, size: 0.42, color: [0.82, 0.94, 1], kind: 'glow', grav: 4 });
      }
      if (p.stamina <= 0) {
        p.drownT = (p.drownT || 0) + dt;
        if (p.drownT > 0.55) { p.drownT = 0; applyPlayerDamage(8, p.x, p.z); toast('💨 기력 소진 — 익사 위험! 해변으로 나가라', 'warn'); }
      } else p.drownT = 0;
    } else {
      p.stamina = Math.min(p.maxStamina || 100, (p.stamina == null ? 100 : p.stamina) + dt * 24);
      if (G.god.stamina) p.stamina = p.maxStamina || 100;
      p.drownT = 0;
      if (!G.god.fly) { p.vy -= 16 * dt * (G.god.gravity || 1); p.y += p.vy * dt; }
      const ground = (SB && SB.groundAt) ? SB.groundAt(p.x, p.z, p.y + 0.6) : 0;
      if (p.y <= ground) {
        if (p.vy < -17) { applyPlayerDamage(Math.min(78, (Math.abs(p.vy) - 17) * 2.8), p.x, p.z); toast('🤕 높은 곳에서 떨어졌다', 'warn'); Audio.play('hurt'); }
        p.y = ground; p.vy = 0;
      }
    }
    // 구르기 회피 (C / 모바일 ROLL)
    p.rollCd = Math.max(0, (p.rollCd || 0) - dt);
    if ((inp.roll || k['KeyC']) && p.rollCd <= 0 && !swimming) {
      p.rollT = 0.42; p.rollCd = 0.95;
      const dirA = moving ? Math.atan2(wz, wx) : p.h;
      p.rollX = Math.cos(dirA); p.rollZ = Math.sin(dirA); p.rollDir = dirA;
      p.h = dirA;
      Audio.play('jump', { vol: 0.35 });
      inp.roll = false;
    }
    if (p.rollT > 0) {
      p.rollT -= dt;
      const rk = Math.max(0.25, p.rollT / 0.42);
      p.x += p.rollX * 12 * rk * dt; p.z += p.rollZ * 12 * rk * dt;
      p.vx = p.rollX * 6 * rk; p.vz = p.rollZ * 6 * rk;
      p.h = p.rollDir;
      p.invuln = 0.3;
      p.poseDebug = 'dive';
      p.diveDir = 1;
    } else if (p.poseDebug === 'dive' && !p.inCar) {
      p.poseDebug = null;
    }
    // 엄폐 (Q 길게/모바일 COVER) — 벽에 붙어 앉으면 피해 감소
    {
      const nearWall = !!collideWorldCircle(p.x + Math.cos(p.h) * 0.7, p.z + Math.sin(p.h) * 0.7, 0.42);
      p.coverMode = !!(inp.cover || k['KeyX']) && nearWall && !swimming;
      p.crouch = p.coverMode;
      if (p.coverMode) { p.poseDebug = 'cover'; p.invuln = Math.max(p.invuln || 0, 0.001); }
      else if (p.poseDebug === 'cover') p.poseDebug = null;
    }
    p.invuln = Math.max(0, (p.invuln || 0) - dt);
    p.onRoof = p.y > 1.5 ? 1 : 0;
    p.x += p.vx * dt; p.z += p.vz * dt;
    const hit = collideWorldCircle(p.x, p.z, 0.42, { feetY: p.y, allowWater: true });
    if (hit) { p.x += hit.px; p.z += hit.pz; if (hit.px) p.vx *= 0.2; }
    // 걷기 애니메이션 + 발소리
    const sp = Math.hypot(p.vx, p.vz);
    p.moving = sp > 0.7;
    p.walkPhase += dt * (1.5 + sp * 1.9);
    if (p.moving && p.y <= 0.02) {
      p.stepAcc = (p.stepAcc || 0) + sp * dt;
      if (p.stepAcc > (sprint ? 2.0 : 1.6)) {
        p.stepAcc = 0;
        Audio.play('step', { vol: sprint ? 0.5 : 0.32 });
      }
    }
    p.sprintAnim = sprint && sp > 3.4;
    // 어깨 너머 조준: 발사/조준 중에는 카메라를 살짝 옆으로
    p.aiming = !!(inp.fire || k['KeyF'] || G.pointer.down || G.aimHold);
    // 시점 자동 정렬 (3D만 — 2D는 화면 고정)
    if (G.renderMode !== '2d' && sp > 0.8 && G.t - G.cam.lastManual > 2.2 && !(G.pointer.active && G.t - G.pointer.movedT < 1.2)) {
      G.cam.yaw = U.angDamp(G.cam.yaw, Math.atan2(wz, wx), 1.5, dt);
    }
    // 고개: 조준 방향을 살짝 따라간다
    {
      let rel = ((p.aimDir - p.h + Math.PI * 3) % (Math.PI * 2)) - Math.PI;
      p.headYaw = U.damp(p.headYaw || 0, U.clamp(rel, -0.7, 0.7), 8, dt);
      p.headPitch = U.damp(p.headPitch || 0, (G.pointer.active && !p.inCar) ? 0.12 : 0, 6, dt);
    }
    // 조준 방향
    updateAim(dt, moveAng);
    // 발사
    const wantFire = inp.fire || k['KeyF'] || (G.pointer.down && G.pointer.active);
    if (wantFire || inp.fireTap) { inp.fireTap = false; playerFire(); }
    // 반동 회복 · 미니건 총열 스핀업
    p.recoil = Math.max(0, (p.recoil || 0) - dt * 2.6);
    {
      const wNow = WEAPONS[p.weapon];
      if (wNow && wNow.spinup) {
        const spinOn = wantFire && !p.reloading && !p.dead;
        p.spin = spinOn ? Math.min(1, (p.spin || 0) + dt * 2.4) : Math.max(0, (p.spin || 0) - dt * 2.8);
        if (Audio.minigunUpdate) Audio.minigunUpdate(spinOn, p.spin || 0);
        p._spinAudio = true;
      } else if (p._spinAudio) {
        p._spinAudio = false; p.spin = 0;
        if (Audio.minigunUpdate) Audio.minigunUpdate(false, 0);
      }
    }
    p.hitByCarT = Math.max(0, (p.hitByCarT || 0) - dt);
    // 차량에 치임
    if (p.hitByCarT <= 0) for (const v of G.vehicles) {
      if (v.dead || v === p.inCar) continue;
      if (Math.abs((v.y || 0) - p.y) > 2.2) continue;
      const sp2 = Math.hypot(v.vx, v.vz);
      if (sp2 < 2.2) continue;
      const T = VTYPES[v.type];
      if (U.dist(p.x, p.z, v.x, v.z) < T.l * 0.42 + 0.5) {
        applyPlayerDamage(8 + sp2 * 0.9, v.x, v.z);
        p.hitByCarT = 0.9;
        const dx = p.x - v.x, dz = p.z - v.z, d = Math.hypot(dx, dz) || 1;
        p.vx = (dx / d) * 9; p.vz = (dz / d) * 9; p.vy = 3.5;
        if (sp2 > 6) panicNear(p.x, p.z, 20, v.x, v.z);
        if (v.driver && v.driver.alive && v.driver.kind === 'driver' && !v.patrol) { /* 사고 */ }
      }
    }
  }

  function updateAim(dt, moveAng) {
    const p = G.player;
    // 1) 마우스 조준점(있으면)
    if (G.pointer.active && G.t - G.pointer.movedT < 3 && VC6.Renderer && VC6.Renderer.unprojectGround) {
      const gp = VC6.Renderer.unprojectGround(G.pointer.x, G.pointer.y);
      if (gp) {
        const dx = gp.x - p.x, dz = gp.z - p.z;
        if (Math.hypot(dx, dz) > 1.2) { p.aimDir = Math.atan2(dz, dx); p.h = p.aimDir; G.autoTarget = null; return; }
      }
    }
    const firing = G.input.fire || G.keys['KeyF'] || (G.pointer.down && G.pointer.active);
    // 2) 발사 중: 가장 가까운 적/표적을 즉시 조준·발사. 표적이 없으면 바라보는(조이스틱) 방향으로
    if (firing) {
      const tgt = findAutoTarget(p, 34, Math.PI);
      if (tgt) {
        p.aimDir = Math.atan2(tgt.z - p.z, tgt.x - p.x);
        p.h = p.aimDir;
        G.autoTarget = tgt;
      } else {
        G.autoTarget = null;
        if (moveAng != null) p.h = moveAng;
        p.aimDir = p.h;
      }
      G.aimHot = !!G.autoTarget || aimHotCheck(p);
      return;
    }
    // 3) 서 있을 때는 시야 안의 적/표적 쪽으로 천천히 몸을 돌린다 (이동 중에는 조이스틱 방향 유지)
    if (moveAng == null) {
      const tgt = findAutoTarget(p, 30, 0.85);
      if (tgt) {
        p.aimDir = Math.atan2(tgt.z - p.z, tgt.x - p.x);
        p.h = U.angDamp(p.h, p.aimDir, 10, dt);
        G.autoTarget = tgt;
        return;
      }
    }
    G.autoTarget = null;
    p.aimDir = p.h;
    // 조준선 위에 적/차량/파괴 가능한 건물이 있으면 크로스헤어를 붉게
    if (G.frame % 4 === 0) G.aimHot = aimHotCheck(p);
  }
  // 조준 방향으로 가까운 표적/파괴물 확인 (크로스헤어 hot 표시용, 저비용)
  function aimHotCheck(p) {
    const ad = p.aimDir == null ? p.h : p.aimDir;
    const cx = p.x, cz = p.z, ex = cx + Math.cos(ad) * 26, ez = cz + Math.sin(ad) * 26;
    const hit = rayColliders(cx, cz, ex, ez);
    if (hit && hit.rc && hit.rc.h != null && hit.rc.h > 1.2) return true;   // 건물(파괴 가능)
    for (const v of G.vehicles) {
      if (v.dead) continue;
      const d = Math.hypot(v.x - cx, v.z - cz);
      if (d < 20 && Math.abs(U.angDiff(ad, Math.atan2(v.z - cz, v.x - cx))) < 0.16) return true;
    }
    for (const q of G.people) {
      if (!q.alive || q.kind === 'driver') continue;
      if (q.kind === 'citizen' && q.panicT <= 0 && q.aggroT <= 0) continue;
      const d = Math.hypot(q.x - cx, q.z - cz);
      if (d < 24 && Math.abs(U.angDiff(ad, Math.atan2(q.z - cz, q.x - cx))) < 0.18) return true;
    }
    return false;
  }

  // ---------- NPC 대화(상호작용) API ----------
  Game.nearestTalkableNPC = function (maxD) {
    const p = G.player;
    if (!p || p.dead || !G.started || p.inCar) return null;
    if (VC6.Interior && VC6.Interior.isInside && VC6.Interior.isInside()) return null;
    const md = maxD || 3.2;
    let best = null, bd = md;
    for (const q of G.people) {
      if (!q.alive || (q.kind !== 'citizen' && q.kind !== 'cop')) continue;
      if (q.kind === 'citizen' && q.role === 'clerk') continue;
      if (q.panicT > 0 || q.act === 'swim' || q.act === 'dive') continue;
      const d = U.dist(p.x, p.z, q.x, q.z);
      if (d < bd) { bd = d; best = q; }
    }
    return best;
  };
  Game.npcStatusText = function (q) {
    if (!q) return '';
    if (q.kind === 'cop') return q.state === 'chase' ? '당신을 추격하는 경찰' : q.state === 'search' ? '주변을 수색하는 경찰' : '순찰 중인 경찰관';
    if (q.panicT > 0) return q.cowering ? '겁에 질려 웅크린 중' : '놀라서 도망가는 중';
    if (q.reporting) return '경찰에 신고하는 중';
    if (q.act === 'talk') return '지인과 수다 떠는 중';
    if (q.act === 'sit') return '벤치에 앉아 쉬는 중';
    if (q.act === 'phone') return '스마트폰을 보는 중';
    if (q.act === 'cross') return '횡단보도를 건너는 중';
    if (q.act === 'beach') return '해변에서 일광욕 중';
    if (q.act === 'swim') return '바다에서 수영 중';
    if (q.act === 'shelter') return '비를 피하는 중';
    return '산책 중';
  };
  Game.talkToNPC = function (q, action) {
    if (!q || !q.alive) return null;
    const p = G.player;
    const px = p.inCar ? p.inCar.x : p.x, pz = p.inCar ? p.inCar.z : p.z;
    if (q.partner) { const o = q.partner; if (o && o.partner === q) { o.partner = null; o.act = 'walk'; o.actT = 0.5; } q.partner = null; }
    q.act = 'talkP'; q.actT = 2.4; q.pose = 'talk'; q.talkLine = '';
    q.h = Math.atan2(pz - q.z, px - p.x);
    let line = '', kind = '';
    if (action === 'greet') {
      q.rel = U.clamp(q.rel + 2, -100, 100);
      line = q.rel > 30 ? U.choice(SAY_GREET2) : q.rel < -15 ? '…볼일 있으세요?' : U.choice(SAY_GREET);
      kind = q.rel < -15 ? '' : 'happy';
    } else if (action === 'ask') {
      q.rel = U.clamp(q.rel + 1, -100, 100);
      if (q.kind === 'cop') line = q.state === 'chase' ? '지금 당장 멈춰!' : '이 구역을 순찰 중이에요. 무슨 일 있으세요?';
      else if (q.panicT > 0) line = '저리가요, 무서워요!';
      else line = U.choice(SAY_ASK) + ' ' + Game.npcStatusText(q).replace(' 중', '는 중이에요.').replace(' 중이에요', ' 중이에요');
      if (line.length > 60) line = U.choice(SAY_ASK);
      kind = '';
    } else if (action === 'compliment') {
      q.rel = U.clamp(q.rel + 7, -100, 100);
      line = U.choice(SAY_COMPL); kind = 'happy';
    } else if (action === 'taunt') {
      q.rel = U.clamp(q.rel - 12, -100, 100);
      line = U.choice(SAY_TAUNT); kind = 'shout';
      if (q.kind === 'citizen') {
        q.panicT = 3.4; q.panicX = px; q.panicZ = pz; q.panicSpeed = 3.2; q.cowering = false; q.armsUp = true;
        q.act = 'walk'; q.actT = 0;
      }
    } else if (action === 'report') {
      q.rel = U.clamp(q.rel - 15, -100, 100);
      if (q.kind === 'citizen') {
        q.brave = true; q.reporting = true; q.panicT = 6; q.panicX = px; q.panicZ = pz; q.cowering = false; q.armsUp = true;
        q.act = 'walk'; q.actT = 0; q.phone = true;
        if (G.timeSinceCrime == null || G.timeSinceCrime > 1) G.timeSinceCrime = 0;
      }
      line = U.choice(SAY_REPORT); kind = 'shout';
    }
    if (line) npcSay(q, line, 3.0, kind);
    return { line, kind, rel: Math.round(q.rel), name: q.name };
  };

  // ---------- 차량 간 충돌 ----------
  function vehCircles(v) {
    const T = VTYPES[v.type];
    const c = Math.cos(v.h), s = Math.sin(v.h);
    const o = T.l * 0.24, r = T.w * 0.52;
    return [{ x: v.x + c * o, z: v.z + s * o, r }, { x: v.x - c * o, z: v.z - s * o, r }];
  }
  function vehicleCollisions(dt) {
    const vs = G.vehicles;
    const p = G.player;
    const active = (v) => v === p.inCar || (v.ai && v.ai.kind === 'chase') || (!v.ai && !v.controlled && Math.hypot(v.vx, v.vz) > 0.5);
    for (let i = 0; i < vs.length; i++) {
      const a = vs[i]; if (a.dead) continue;
      for (let j = i + 1; j < vs.length; j++) {
        const b = vs[j]; if (b.dead) continue;
        if (!active(a) && !active(b)) continue;
        if (Math.abs(a.x - b.x) > 8 || Math.abs(a.z - b.z) > 8) continue;
        const ca = vehCircles(a), cb = vehCircles(b);
        let hit = null;
        for (const x of ca) for (const y of cb) {
          const dx = x.x - y.x, dz = x.z - y.z, d = Math.hypot(dx, dz), rr = x.r + y.r;
          if (d < rr && d > 0.001) hit = { nx: dx / d, nz: dz / d, depth: rr - d };
        }
        if (!hit) continue;
        // a = 더 활발한 차량, b = 상대
        const aIsP = a === p.inCar, bIsP = b === p.inCar;
        const A = aIsP || active(a) ? a : b, B = A === a ? b : a;
        const sgn = A === a ? 1 : -1;
        const nx = hit.nx * sgn, nz = hit.nz * sgn;
        A.x += nx * hit.depth * 0.6; A.z += nz * hit.depth * 0.6;
        const bFree = !B.ai || B.ai.kind === 'chase' || B === p.inCar;
        if (bFree) { B.x -= nx * hit.depth * 0.4; B.z -= nz * hit.depth * 0.4; }
        const rvx = A.vx - (bFree ? B.vx : 0), rvz = A.vz - (bFree ? B.vz : 0);
        const vn = rvx * nx + rvz * nz;
        if (vn < 0) {
          const imp = -vn;
          A.vx -= nx * vn * 0.85; A.vz -= nz * vn * 0.85;
          if (bFree) { B.vx += nx * vn * 0.7; B.vz += nz * vn * 0.7; }
          else if (imp > 4.5 && B.ai && B.ai.kind === 'traffic') {
            // 교통차량을 충돌로 레일에서 이탈시킴
            B.ai = null; B.vx = nx * imp * 0.9; B.vz = nz * imp * 0.9;
            B.h = Math.atan2(B.vz, B.vx);
            if (B.driver && B.driver.alive) {
              const drv = B.driver; B.driver = null; drv.kind = 'citizen'; drv.car = null;
              const sp = sideSpot(B, 1); drv.x = sp.x; drv.z = sp.z; drv.panicT = 8; drv.panicX = A.x; drv.panicZ = A.z; drv.state = 'flee'; drv.hp = 40; drv.maxHp = 40;
              assignRoute(drv, drv.x, drv.z);
            }
          }
          if (imp > 2.2) {
            if (G.t - (A.lastSfx || 0) > 0.22) { A.lastSfx = G.t; Audio.play('crash', { vol: U.clamp(imp / 24, 0.15, 0.9) }); }
            if (A === p.inCar || B === p.inCar) shakeCam(U.clamp(imp / 28, 0, 0.5));
            const byA = A === p.inCar ? 'player' : B === p.inCar ? 'player' : 'npc';
            damageVehicle(A, imp * 1.4, byA);
            damageVehicle(B, imp * 1.4, byA);
            sparks((A.x + B.x) / 2, 0.8, (A.z + B.z) / 2, [1, 0.85, 0.5]);
            if (imp > 4) {
              burst((A.x + B.x) / 2, 0.85, (A.z + B.z) / 2, 8, [1, 0.78, 0.4], 7, 0.32, 'glow', 0.34);
              addFx({ x: (A.x + B.x) / 2, y: 0.85, z: (A.z + B.z) / 2, vx: 0, vy: 0, vz: 0, life: 0.12, max: 0.12, size: 1.6, color: [1, 0.88, 0.6], kind: 'glow', grav: 0 });
            }
            if (imp > 7) ringFx((A.x + B.x) / 2, 0.25, (A.z + B.z) / 2, 0.5, 4.2, [1, 0.85, 0.55], 0.3);
          }
        }
      }
    }
  }

  // ---------- 교통/차량/경찰 총괄 ----------
  function updateVehicles(dt) {
    const p = G.player;
    for (const v of G.vehicles) {
      if (v.dead) { v.wreckT -= dt; continue; }
      v.hitFlash = Math.max(0, (v.hitFlash || 0) - dt);
      if (v.doorT > 0) v.doorT = Math.max(0, v.doorT - dt * 2.4);
      // 파손 연기 (체력 45% 이하)
      if (v.hp < v.maxHp * 0.45 && G.fx.length < 520) {
        const hk = 1 - v.hp / v.maxHp;
        if (Math.random() < dt * (6 + hk * 22)) {
          addFx({ x: v.x + U.rand(-0.5, 0.5) + Math.cos(v.h) * 1.2, y: 0.9, z: v.z + U.rand(-0.5, 0.5) + Math.sin(v.h) * 1.2,
            vx: U.rand(-0.3, 0.3), vy: U.rand(1.4, 2.6), vz: U.rand(-0.3, 0.3), life: 0.9, max: 0.9, size: 0.55 + hk * 0.5,
            color: hk > 0.7 ? [0.18, 0.17, 0.18] : [0.35, 0.34, 0.36], kind: 'smoke', grav: -0.8 });
        }
        if (hk > 0.75 && Math.random() < dt * 9) {
          addFx({ x: v.x + Math.cos(v.h) * 1.0, y: 0.8, z: v.z + Math.sin(v.h) * 1.0, vx: 0, vy: 1.6, vz: 0, life: 0.32, max: 0.32, size: 0.6, color: [1, 0.5, 0.14], kind: 'glow', grav: -0.4 });
        }
      }
      if (v.controlled) continue;
      if (v.ai) {
        if (v.ai.kind === 'bus') updateBus(v, dt);
        else if (v.ai.kind === 'traffic') updateTrafficCar(v, dt);
        else if (v.ai.kind === 'chase') updateChaserCar(v, dt);
      } else {
        // 자유 물리 (정차/널링) — 마찰로 정지
        const sp = Math.hypot(v.vx, v.vz);
        if (sp > 0.05) {
          const fx = Math.cos(v.h), fz = Math.sin(v.h);
          let long = v.vx * fx + v.vz * fz;
          long *= Math.exp(-dt * (v.controlled ? 0.4 : 1.6));
          v.vx = fx * long; v.vz = fz * long;
          v.x += v.vx * dt; v.z += v.vz * dt;
          if (sp > 2) vehicleWorldCollide(v, dt);
        }
      }
    }
    vehicleCollisions(dt);
    // 파손 차량 정리
    for (let i = G.vehicles.length - 1; i >= 0; i--) {
      const v = G.vehicles[i];
      if (!v.dead) continue;
      if (v.wreckT > 0) {
        if (Math.random() < dt * 8) addFx({ x: v.x + U.rand(-0.8, 0.8), y: 1.6, z: v.z + U.rand(-0.8, 0.8), vx: 0, vy: 2.2, vz: 0, life: 1.4, max: 1.4, size: 1.3, color: [0.25, 0.22, 0.24], kind: 'smoke', grav: -1 });
        if (Math.random() < dt * 6) addFx({ x: v.x + U.rand(-0.6, 0.6), y: 0.6, z: v.z + U.rand(-0.6, 0.6), vx: 0, vy: 1.4, vz: 0, life: 0.4, max: 0.4, size: 0.8, color: [1, 0.5, 0.15], kind: 'glow', grav: -0.5 });
        continue;
      }
      if (v.home && !v.missionId) {
        // 원래 자리로 재등장
        v.dead = false; v.wreckT = 0; v.hp = v.maxHp; v.x = v.home.x; v.z = v.home.z; v.h = v.home.h; v.y = v.home.y || 0; v.vy = 0; v.airspeed = 0; v.vx = 0; v.vz = 0; v.controlled = false; v.ai = null;
        if (v.tag === 'traffic') { v.driver = null; }
      } else if (v.missionId || v.remove) {
        G.vehicles.splice(i, 1);
      } else {
        G.vehicles.splice(i, 1);
      }
    }
    // 임무 외 차량 정리(제거 플래그 / 퇴근한 추격차)
    for (let i = G.vehicles.length - 1; i >= 0; i--) {
      const v = G.vehicles[i];
      if (v.remove && !v.controlled && !v.dead) { G.vehicles.splice(i, 1); continue; }
      if (v.retireT != null && !v.controlled && !v.dead) {
        v.retireT -= dt;
        if (v.retireT <= 0) G.vehicles.splice(i, 1);
      }
    }
  }

  function updatePolice(dt) {
    const p = G.player;
    G.wantedCd = Math.max(0, G.wantedCd - dt);
    // 추격 중인 경찰차 수
    let chasers = 0;
    for (const v of G.vehicles) if (!v.dead && v.ai && v.ai.kind === 'chase') chasers++;
    if (p.stars > 0) {
      // 도주 판정: 근처에 인지한 경찰이 있는가
      let seen = false;
      const px = p.inCar ? p.inCar.x : p.x, pz = p.inCar ? p.inCar.z : p.z;
      for (const v of G.vehicles) {
        if (v.dead || v.type !== 'police') continue;
        if (U.dist(v.x, v.z, px, pz) < 65) { seen = true; break; }
      }
      if (!seen) for (const q of G.people) if (q.alive && q.kind === 'cop' && q.state === 'chase' && U.dist(q.x, q.z, px, pz) < 55) { seen = true; break; }
      if (seen) { p.evadeT = 0; G.searchT = 0; }
      else {
        p.evadeT += dt;
        G.searchT = (G.searchT || 0) + dt;
        // 마지막으로 목격된 위치를 기억 (수색 반경의 중심)
        if (!G.lastKnown || G.t - G.lastKnown.t > 1.4) G.lastKnown = { x: px, z: pz, t: G.t };
      }
      if (p.evadeT > 9) {
        p.stars = Math.max(0, p.stars - 1); p.evadeT = 3.5;
        if (p.stars === 0) { toast('수배 해제 ✔', 'good'); Audio.play('pickup'); }
        else toast('★ 수배 등급 하락 (' + p.stars + ')', 'info');
      }
      // 추격차 투입
      const targetCars = Math.min(5, p.stars + (p.stars >= 4 ? 1 : 0));
      G.chaserSpawnT -= dt;
      if (chasers < targetCars && G.chaserSpawnT <= 0) {
        // 근처 순찰차가 있으면 전환
        let converted = false;
        for (const v of G.vehicles) {
          if (!v.dead && v.patrol && v.ai && v.ai.kind === 'traffic' && U.dist(v.x, v.z, px, pz) < 110 && chasers < targetCars) {
            v.ai = { kind: 'chase', cops: 2, stuckT: 0, revT: 0, shootStop: false, siren: true };
            v.siren = true; v.hp = v.maxHp = 130 + p.stars * 20;
            if (v.driver && v.driver.alive) { v.driver.alive = false; v.driver.despawn = true; v.driver = null; }
            chasers++; converted = true;
          }
        }
        if (!converted) spawnChaserCar();
        G.chaserSpawnT = 3.4;
        enforceBudget();
      }
    } else {
      // 별 0: 남은 추격/출동 경찰 정리
      for (const v of G.vehicles) if (v.ai && v.ai.kind === 'chase') { v.ai = null; v.siren = false; v.retireT = 18; }
      for (const q of G.people) if (q.kind === 'cop' && q.state === 'chase') { q.state = 'leave'; q.leaveT = 9; q.aggroT = 0; }
    }
  }

  function updateMissions(dt) {
    const p = G.player;
    for (const m of G.missions) {
      if (m.cd > 0) { m.cd -= dt; if (m.cd <= 0) m.cd = 0; continue; }
      if (m.state !== 'active') continue;
      m.timer += dt;
      if (m.type === 'deliver') {
        const car = m.carId ? getVehicle(m.carId) : null;
        if (car && car.dead) { failMission(m, '배달 차량이 파괴됐다'); m.carId = null; continue; }
        if (car && p.inCar === car) m.stage = 1;
        if (m.stage === 1 && car && U.dist(car.x, car.z, City.DELIVER.x, City.DELIVER.z) < City.DELIVER.r && Math.hypot(car.vx, car.vz) < 14) {
          completeMission(m);
          if (car) car.missionId = null;
          m.carId = null;
        }
      } else if (m.type === 'club') {
        const alive = m.targets.map(getPerson).filter((t) => t && t.alive).length;
        m.prog = m.targets.length - alive;
        if (m.targets.length && alive === 0) completeMission(m);
      } else if (m.type === 'van') {
        const van = m.vanId ? getVehicle(m.vanId) : null;
        if (!van) { failMission(m, '수송차를 잃었다'); continue; }
      }
    }
    // 마커 구성
    const mk = G.markers;
    mk.length = 0;
    for (const m of G.missions) {
      if (m.state === 'idle' && m.cd <= 0) {
        mk.push({ x: m.x, z: m.z, r: 2.4, color: m.color || [1, 0.86, 0.2], kind: 'mission', id: m.id, label: m.name, y: 0 });
      } else if (m.state === 'active') {
        if (m.type === 'deliver') {
          const car = m.carId ? getVehicle(m.carId) : null;
          if (m.stage === 0 && car) mk.push({ x: car.x, z: car.z, r: 3.0, color: [0.3, 1, 0.9], kind: 'target', id: m.id, label: '배달 차량', y: 0, follow: car });
          if (m.stage === 1) mk.push({ x: City.DELIVER.x, z: City.DELIVER.z, r: City.DELIVER.r, color: [0.3, 1, 0.9], kind: 'target', id: m.id, label: '배달 지점', y: 0 });
        } else if (m.type === 'club') {
          for (const id of m.targets) { const t = getPerson(id); if (t && t.alive) mk.push({ x: t.x, z: t.z, r: 1.3, color: [1, 0.3, 0.4], kind: 'enemy', id: m.id, y: 0, follow: t }); }
        } else if (m.type === 'van') {
          const van = m.vanId ? getVehicle(m.vanId) : null;
          if (van && !van.dead) mk.push({ x: van.x, z: van.z, r: 3.4, color: [1, 0.45, 0.25], kind: 'target', id: m.id, label: '현금 수송차', y: 0, follow: van });
        }
      }
    }
  }

  function updateFx(dt) {
    for (let i = G.fx.length - 1; i >= 0; i--) {
      const f = G.fx[i];
      f.life -= dt;
      if (f.life <= 0) { G.fx.splice(i, 1); continue; }
      if (!f.ring) {
        f.x += f.vx * dt; f.y += f.vy * dt; f.z += f.vz * dt;
        if (f.grav) f.vy -= f.grav * dt;
        if (f.y < 0.05) { f.y = 0.05; f.vy *= -0.3; }
      }
    }
    for (let i = G.tracers.length - 1; i >= 0; i--) {
      G.tracers[i].life -= dt;
      if (G.tracers[i].life <= 0) G.tracers.splice(i, 1);
    }
    // 현금 픽업
    const p = G.player;
    const px = p.inCar ? p.inCar.x : p.x, pz = p.inCar ? p.inCar.z : p.z;
    for (let i = G.pickups.length - 1; i >= 0; i--) {
      const k = G.pickups[i];
      k.life -= dt;
      k.phase += dt * 3;
      if (k.life <= 0) { G.pickups.splice(i, 1); continue; }
      if (!p.dead && U.dist(k.x, k.z, px, pz) < (p.inCar ? 3.4 : 2.2)) {
        if (!k.kind || k.kind === 'money') {
          Game.addMoney(k.amount);
        } else if (k.kind === 'ammo') {
          if (VC6.Story) VC6.Story.giveAmmo(1);
          toast('🔫 탄약 보충', 'good');
        } else if (k.kind === 'health') {
          p.hp = Math.min(p.maxHp, p.hp + 40); toast('💊 체력 +40', 'good');
        } else if (k.kind === 'armor') {
          p.armor = Math.min(100, (p.armor || 0) + 60); toast('🛡 방탄복 +60', 'good');
        }
        burst(k.x, 1.0, k.z, 5, [0.35, 1, 0.5], 2, 0.3, 'glow', 0.35);
        Audio.play('pickup');
        G.pickups.splice(i, 1);
      }
    }
    // 원격 플레이어 보간
    for (const r of G.remote) {
      r.x = U.damp(r.x, r.tx, 10, dt); r.z = U.damp(r.z, r.tz, 10, dt);
      r.h = U.angDamp(r.h, r.th, 10, dt);
      r.walkPhase = (r.walkPhase || 0) + dt * 8;
      r.moving = Math.hypot(r.x - (r.px == null ? r.x : r.px), r.z - (r.pz == null ? r.z : r.pz)) > 0.015;
      r.px = r.x; r.pz = r.z;
    }
  }

  function updateCitizenSpawner(dt) {
    G.citReplaceT -= dt;
    if (G.citReplaceT > 0) return;
    G.citReplaceT = 4;
    const total = Game.countPeople();
    if (total < 28) {
      // 플레이어 반경 45m 밖에 새 시민
      const c = spawnCitizenRandom();
      enforceBudget();
    }
  }

  // ---------- 카메라 ----------
  // ---------- 날씨 연동 (샌드박스 날씨 → 노면 젖음/마찰) ----------
  function updateWeather(dt) {
    const W = G.weather;
    const amt = (VC6.Sandbox && VC6.Sandbox.rainAmount) ? VC6.Sandbox.rainAmount() : 0;
    W.rain = amt;
    W.wet = U.damp(W.wet, amt > 0.12 ? Math.min(1, amt * 1.25) : 0, amt > W.wet ? 0.10 : 0.03, dt);
    W.wind = 0.2 + amt * 0.9;
    W.flash = Math.max(0, (W.flash || 0) - dt * 2.2);
  }
  Game.updateWeather = updateWeather;

  // ---------- 시내버스 (실시간 승차) ----------
  const BUS_ROUTE = [[10, -3], [50, -3], [86, -3], [86, 37], [50, 37], [10, 37], [10, 77], [50, 77], [50, -3]];
  function spawnBus() {
    const v = makeVehicle('van', [0.95, 0.72, 0.2], BUS_ROUTE[0][0], BUS_ROUTE[0][1], 0, { tag: 'bus' });
    v.busData = { i: 0, wait: 0, s: 0, riders: 0 };
    v.ai = { kind: 'bus' };
    v.hp = v.maxHp = 400;
    return v;
  }
  Game.spawnBus = spawnBus;
  Game.boardBus = function () {
    const p = G.player;
    let best = null, bd = 25;
    for (const v of G.vehicles) {
      if (v.tag !== 'bus' || v.dead) continue;
      const d = U.dist2(p.x, p.z, v.x, v.z);
      if (d < bd) { bd = d; best = v; }
    }
    if (!best) { toast('🚌 근처에 버스가 없다', 'warn'); return false; }
    p.ridingBus = best; p.inCar = null;
    toast('🚌 버스 탑승 — Space(점프)로 하차', 'good');
    Audio.play('door', { vol: 0.5 });
    return true;
  };
  function updateBus(v, dt) {
    const b = v.busData;
    const tgt = BUS_ROUTE[(b.i + 1) % BUS_ROUTE.length];
    const dx = tgt[0] - v.x, dz = tgt[1] - v.z, d = Math.hypot(dx, dz);
    if (b.wait > 0) { b.wait -= dt; v.vx = v.vz = 0; v.braking = true; return; }
    if (d < 2.5) {
      b.i = (b.i + 1) % BUS_ROUTE.length;
      if (b.i % 3 === 0) { b.wait = 4.5; Audio.play('horn', { vol: 0.25 }); }
      return;
    }
    const sp = 8.5;
    v.vx = (dx / d) * sp; v.vz = (dz / d) * sp;
    v.x += v.vx * dt; v.z += v.vz * dt;
    v.h = Math.atan2(v.vz, v.vx);
    v.braking = false;
    v._spin = ((v._spin || 0) + sp * dt / 0.44) % (Math.PI * 200);
    if (v.driver) { v.driver.x = v.x; v.driver.z = v.z; v.driver.h = v.h; }
  }

  // ---------- 목격자 신고 시스템 (911) ----------
  // 플레이어가 범죄를 저지르면 주변 시민이 놀라고, 일부는 전화로 신고한다.
  // 신고가 완료되면 경찰이 출동하고, 마지막 목격 위치를 중심으로 수색한다.
  function updateWitnesses(dt) {
    const p = G.player;
    if (!p || p.dead) { G.witness = 0; return; }
    const px = p.inCar ? p.inCar.x : p.x, pz = p.inCar ? p.inCar.z : p.z;
    let watchers = 0, calling = 0;
    const wantReport = p.stars > 0 || G.timeSinceCrime < 14;
    for (const q of G.people) {
      if (!q.alive || q.kind !== 'citizen' || q.role === 'clerk' || q.kind === 'driver') continue;
      const d = U.dist(px, pz, q.x, q.z);
      if (d > 30 || !wantReport) { q.reporting = false; continue; }
      if (q.panicT <= 0 && !q.reporting) continue;
      if (!losClear(q.x, q.z, px, pz)) { q.reporting = false; continue; }
      watchers++;
      // 겁이 많은 시민만 실제로 신고한다
      if (q.reporting || (q.brave == null ? (q.brave = Math.random() < 0.55) : q.brave)) {
        q.reporting = true;
        q.reportT = (q.reportT || 0) + dt;
        q.pose = 'idle'; q.phone = true;
        calling++;
        if (q.reportT > 3.6 && !q.reported) {
          q.reported = true;
          G.lastKnown = { x: px, z: pz, t: G.t };
          if (p.stars > 0) {
            p.evadeT = 0;
            for (const cop of G.people) if (cop.kind === 'cop' && cop.alive) { cop.aggroT = Math.max(cop.aggroT, 20); cop.state = 'chase'; cop.lastSeen = { x: px, z: pz }; }
            toast('📞 목격자가 경찰에 위치를 알렸다', 'warn');
          } else {
            addWanted(2, '목격자 911 신고', true);
          }
          Audio.play('star', { vol: 0.4 });
        }
      }
    }
    G.witness = watchers;
    G.witnessCalling = calling;
    // 신고가 끝난 사람은 진정
    for (const q of G.people) {
      if (q.reported && q.panicT <= 0) { q.reported = false; q.reportT = 0; q.reporting = false; q.phone = false; }
    }
  }
  Game.updateWitnesses = updateWitnesses;

  // ---------- 무작위 거리 이벤트 ----------
  function eventSpot(minD, maxD) {
    const p = G.player;
    const px = p.inCar ? p.inCar.x : p.x, pz = p.inCar ? p.inCar.z : p.z;
    for (let k = 0; k < 26; k++) {
      const a = Math.random() * Math.PI * 2, d = U.rand(minD, maxD);
      const x = px + Math.cos(a) * d, z = pz + Math.sin(a) * d;
      if (x > City.SAND_X0 - 6 || x < -150 || Math.abs(z) > 120) continue;
      if (City.isWater(x, z) || City.inPier(x, z)) continue;
      if (collideWorldCircle(x, z, 2.2)) continue;
      return { x, z };
    }
    return null;
  }

  function startStreetEvent() {
    const kinds = ['accident', 'shootout', 'race', 'heist'];
    const kind = kinds[Math.floor(Math.random() * kinds.length)];
    const spot = eventSpot(26, 70);
    if (!spot) return;
    const { x, z } = spot;
    if (kind === 'accident') {
      const a = Math.random() * Math.PI;
      const v1 = makeVehicle('sedan', [0.9, 0.75, 0.2], x, z, a);
      const v2 = makeVehicle('muscle', [0.7, 0.2, 0.2], x + 3.2, z + 1.2, a + 1.9);
      for (const v of [v1, v2]) { v.hp = v.maxHp * 0.35; v.ai = null; v.driver = null; v.braking = true; }
      burst(x + 1.5, 1.0, z + 0.6, 14, [1, 0.7, 0.35], 4, 0.3, 'glow', 0.5);
      for (let k = 0; k < 3; k++) {
        const q = addPerson('citizen', x + U.rand(-3, 3), z + U.rand(-3, 3), { hp: 40 });
        q.panicT = 7; q.panicX = x; q.panicZ = z; q.act = 'think'; q.actT = 2.5; q.pose = 'talk';
      }
      toast('🚗 교통사고 발생 — 현장에 사람들이 몰려든다', 'info');
    } else if (kind === 'shootout') {
      const gangSide = Math.random() < 0.5 ? 'cop' : 'gang';
      const n1 = 3, n2 = 2;
      const g1 = [], g2 = [];
      for (let k = 0; k < n1; k++) {
        const q = addPerson(gangSide, x + U.rand(-6, 6), z + U.rand(-6, 6), { hp: 90, hasGun: true, dmg: 8 });
        q.aggroT = 999; q.state = 'chase'; q.role = gangSide === 'gang' ? 'soldier' : ''; q.duelSide = 1;
        g1.push(q);
      }
      const other = gangSide === 'cop' ? 'gang' : 'cop';
      for (let k = 0; k < n2; k++) {
        const q = addPerson(other, x + U.rand(-8, 8), z + U.rand(-8, 8), { hp: 90, hasGun: true, dmg: 8 });
        q.aggroT = 999; q.state = 'chase'; q.duelSide = 2;
        g2.push(q);
      }
      for (const q of g1) q.duel = g2;
      for (const q of g2) q.duel = g1;
      toast('💥 갱단 총격전 — 근처를 지나가지 마라', 'warn');
      panicNear(x, z, 26, x, z);
    } else if (kind === 'race') {
      const a = Math.random() * Math.PI * 2;
      const r1 = makeVehicle('sports', [1, 0.3, 0.6], x, z, a);
      const r2 = makeVehicle('muscle', [0.3, 0.8, 1], x - Math.cos(a) * 4, z - Math.sin(a) * 4, a);
      for (const v of [r1, r2]) { v.ai = { kind: 'speed', t: 0, dir: a }; v.raceT = 26; }
      G.eventMarker = { x: x + Math.cos(a) * 90, z: z + Math.sin(a) * 90, r: 5.5, color: [1, 0.35, 0.75], label: '길거리 레이싱 결승', reward: 900, kind: 'race' };
      G.markers.push({ x: G.eventMarker.x, z: G.eventMarker.z, r: 5.5, color: [1, 0.35, 0.75], label: '레이싱 결승', kind: 'event' });
      toast('🏁 길거리 레이싱 시작 — 결승 지점까지 먼저 도착하면 $900', 'good');
    } else {
      const v = makeVehicle('van', [0.5, 0.6, 0.7], x, z, Math.random() * Math.PI * 2);
      v.tag = 'heist';
      G.eventMarker = { x: v.x, z: v.z, r: 4, color: [1, 0.8, 0.25], label: '현금 수송차', reward: 1400, kind: 'heist', carId: v.id };
      G.markers.push({ x: v.x, z: v.z, r: 4, color: [1, 0.8, 0.25], label: '현금 수송차 습격', kind: 'event', follow: v });
      toast('💰 현금 수송차가 근처에 멈췄다 — 탈취하면 $1,400', 'good');
    }
  }

  function updateStreetEvents(dt) {
    const p = G.player;
    G.timeSinceCrime = (G.timeSinceCrime || 0) + dt;
    G.eventT = (G.eventT == null ? 26 : G.eventT) - dt;
    if (G.eventMarker) {
      G.eventAge = (G.eventAge || 0) + dt;
      if (G.eventAge > 80) { G.eventMarker = null; G.eventAge = 0; G.eventT = U.rand(35, 80); }
    }
    if (G.eventT <= 0 && !G.eventMarker) {
      G.eventT = U.rand(50, 105);
      G.eventAge = 0;
      startStreetEvent();
    }
    // 레이싱 카 AI (직선 질주)
    for (const v of G.vehicles) {
      if (!v.ai || v.ai.kind !== 'speed') continue;
      v.raceT = (v.raceT || 0) - dt;
      const a = v.ai.dir;
      v.vx = Math.cos(a) * 26; v.vz = Math.sin(a) * 26;
      v.x += v.vx * dt; v.z += v.vz * dt;
      v.h = a;
      v._spin = ((v._spin || 0) + 26 * dt / 0.35) % (Math.PI * 200);
      vehicleWorldCollide(v, dt);
      if (v.raceT <= 0) { v.ai = null; }
    }
    // 이벤트 마커 판정
    const em = G.eventMarker;
    if (em) {
      const px = p.inCar ? p.inCar.x : p.x, pz = p.inCar ? p.inCar.z : p.z;
      if (em.kind === 'heist') {
        const car = G.vehicles.find((v) => v.id === em.carId);
        if (car) { em.x = car.x; em.z = car.z; }
        if (!car || car.dead) { G.eventMarker = null; toast('💰 수송차가 파괴됐다', 'warn'); }
        else if (p.inCar === car) {
          addMoney(em.reward);
          toast('💰 현금 수송차 습격 성공 +$' + em.reward, 'good');
          addWanted(2, '현금 수송차 강탈');
          G.eventMarker = null;
          Audio.play('cash');
        }
      } else if (em.kind === 'race') {
        if (U.dist(px, pz, em.x, em.z) < em.r) {
          addMoney(em.reward);
          toast('🏁 결승 도착! +$' + em.reward, 'good');
          G.eventMarker = null;
          Audio.play('cash');
        }
      }
    }
    // 끝난 이벤트 마커 정리
    G.markers = G.markers.filter((m) => m.kind !== 'event' || (m.follow && !m.follow.dead) || Math.hypot(m.x - (p.inCar ? p.inCar.x : p.x), m.z - (p.inCar ? p.inCar.z : p.z)) < 200);
  }
  Game.updateStreetEvents = updateStreetEvents;

  // 비를 피할 곳(건물 처마 밑) 찾기
  function shelterSpot(x, z) {
    let best = null, bd = 1e9;
    for (const b of City.buildings) {
      const cx = Math.max(b.x0, Math.min(b.x1, x)), cz = Math.max(b.z0, Math.min(b.z1, z));
      const d = U.dist2(x, z, cx, cz);
      if (d < bd && d > 9) { bd = d; best = { x: cx, z: cz, b: b }; }
    }
    if (!best) return null;
    const b = best.b;
    const dx = best.x - (b.x0 + b.x1) / 2, dz = best.z - (b.z0 + b.z1) / 2;
    const l = Math.hypot(dx, dz) || 1;
    return { x: best.x + (dx / l) * 1.6, z: best.z + (dz / l) * 1.6 };
  }

  function updateCamera(dt) {
    const p = G.player, cam = G.cam;
    const inCar = !!p.inCar;
    cam.shoulder = (!inCar && (p.aiming || G.aimHold)) ? 1 : 0;
    cam.shoulderX = 0.46;
    const tx = inCar ? p.inCar.x : p.x, tz = inCar ? p.inCar.z : p.z;
    if (inCar) {
      const car = p.inCar, cT = VTYPES[car.type];
      const sp = Math.hypot(car.vx, car.vz);
      const inGarage = VC6.Sandbox && VC6.Sandbox.zoneAt && VC6.Sandbox.zoneAt(car.x, car.z, true) && car.x > -62 && car.x < -48;
      if (inGarage) { cam.dist = U.damp(cam.dist, 6.5, 5, dt); cam.elev = U.damp(cam.elev, 0.16, 5, dt); G.camTarget = { x: tx, z: tz, y: 1.35 }; cam.shake = Math.max(0, cam.shake - dt * 2.6); return; }
      if (sp > 2.5 && G.t - cam.lastManual > 1.6) cam.yaw = U.angDamp(cam.yaw, car.h, 2.4, dt);
      if (cT.air) {
        cam.dist = U.damp(cam.dist, 13.5, 3, dt);
        cam.elev = U.damp(cam.elev, 0.24, 3, dt);
      } else if (cT.water) {
        cam.dist = U.damp(cam.dist, 11.0 + Math.min(3, sp * 0.07), 3, dt);
        cam.elev = U.damp(cam.elev, 0.21, 3, dt);
      } else {
        cam.dist = U.damp(cam.dist, 8.6 + Math.min(3.6, sp * 0.085), 3, dt);
        cam.elev = U.damp(cam.elev, 0.195, 3, dt);
      }
    } else {
      const indoorCam = !!(VC6.Interior && VC6.Interior.isInside && VC6.Interior.isInside());
      cam.dist = U.damp(cam.dist, p.swim ? 4.8 : (p.aiming ? 4.4 : (indoorCam ? 3.9 : 5.2)), 4, dt);
      cam.elev = U.damp(cam.elev, p.swim ? 0.28 : (indoorCam ? 0.2 : 0.235), 3, dt);
    }
    cam.shake = Math.max(0, cam.shake - dt * 2.6);
    G.hurtFlash = Math.max(0, G.hurtFlash - dt * 2.2);
    G.hitMark = Math.max(0, G.hitMark - dt);
    G.camTarget = { x: tx, z: tz, y: (inCar ? 1.15 + (p.inCar.y || 0) : 1.4 + p.y) };
  }

  // ---------- 메인 업데이트 ----------
  Game.update = function (dt) {
    if (!G.started || G.paused) return;
    dt = Math.min(dt, 0.05);
    G.t += dt;
    if (!(VC6.Net && VC6.Net.isGuest && VC6.Net.isGuest() && VC6.Net.hasTime)) {
      G.phase = (G.phase + dt / G.dayLen) % 1;
    }
    updatePlayer(dt);
    updateVehicles(dt);
    updatePeople(dt);
    updatePolice(dt);
    updateMissions(dt);
    updateFx(dt);
    updateCitizenSpawner(dt);
    // 헬스장 훈련 · 격투 스파링
    {
      const p = G.player;
      if (p.trainT > 0) {
        p.trainT -= dt;
        p.poseDebug = p.trainPose || 'punch';
        p.moving = false;
        if (p.trainT <= 0 && VC6.Sandbox && VC6.Sandbox.finishTrain) VC6.Sandbox.finishTrain();
      } else if (p.poseDebug && ['bench', 'punch', 'lift'].includes(p.poseDebug)) {
        p.poseDebug = null;
      }
      const sp = G.spar;
      if (sp && sp.active) {
        sp.dur += dt;
        const foe = sp.foe;
        if (!foe || !foe.alive) { VC6.Sandbox.sparEnd(false); }
        else {
          const d = U.dist(p.x, p.z, foe.x, foe.z);
          foe.h = Math.atan2(p.z - foe.z, p.x - foe.x);
          foe.pose = 'idle'; foe.gun = false;
          // 상대 공격
          sp.t -= dt;
          if (d < 2.4 && sp.t <= 0) {
            sp.t = U.rand(0.9, 1.6);
            const dmg = U.rand(5, 10);
            sp.playerHp = Math.max(0, sp.playerHp - dmg);
            Audio.play('hit', { vol: 0.55 });
            shakeCam(0.18);
            G.hurtFlash = 0.5;
            if (sp.playerHp <= 0) VC6.Sandbox.sparEnd(false);
          }
          if (d > 14) VC6.Sandbox.sparEnd(false);
        }
      }
    }
    updateWeather(dt);
    if (G.keys['KeyH'] || G.input.heroSwitch) { G.input.heroSwitch = false; G.keys['KeyH'] = false; switchHero(); }
    G.saveT = (G.saveT || 0) + dt;
    if (G.saveT > 12) { G.saveT = 0; saveGame(); }
    updateWitnesses(dt);
    updateStreetEvents(dt);
    updateCamera(dt);
    if ((G.frame = (G.frame || 0) + 1) % 15 === 0) enforceBudget();
    if (VC6.Net) VC6.Net.tick(dt);
    // 엔진/사이렌 오디오
    if (p2AudioOk()) {
      const p = G.player;
      if (p.inCar && !p.dead) {
        const car = p.inCar, T = VTYPES[car.type];
        const sp01 = Math.min(1, Math.hypot(car.vx, car.vz) / T.max);
        Audio.engineUpdate(true, sp01, G.input.gas || (G.keys['KeyW'] ? 1 : 0), !!car.boosting);
      } else { Audio.engineUpdate(false, 0, 0, false); Audio.skidUpdate(false, 0); }
      // 사이렌 근접도 + 도플러 (다가오는 속도)
      let near = 0, closing = 0;
      const px = p.inCar ? p.inCar.x : p.x, pz = p.inCar ? p.inCar.z : p.z;
      for (const v of G.vehicles) {
        if (v.dead || v.type !== 'police') continue;
        if (v.ai && v.ai.kind === 'traffic' && !v.patrol) continue;
        const dx = v.x - px, dz = v.z - pz, d = Math.hypot(dx, dz) || 1;
        const prox = U.clamp(1 - d / 85, 0, 1);
        if (prox > near) {
          near = prox;
          // 시선 방향 속도 성분: 다가올수록 +
          closing = -(v.vx * (dx / d) + v.vz * (dz / d)) * 2.1;
        }
      }
      Audio.sirenUpdate(G.started && !G.paused ? near : 0, closing);
    }
  };
  function p2AudioOk() { return !!Audio.ctx; }

  // ---------- 네트워크 연동 ----------
  Game.getNetState = function () {
    const p = G.player;
    const inInt = !!(VC6.Interior && VC6.Interior.isInside && VC6.Interior.isInside());
    const it = inInt ? VC6.Interior.active() : null;
    return {
      x: Math.round((it ? it.door.x : p.x) * 100) / 100, z: Math.round((it ? it.door.z : p.z) * 100) / 100, y: Math.round((it ? 0 : p.y) * 100) / 100,
      h: Math.round(p.h * 1000) / 1000, car: p.inCar ? p.inCar.type : '', carC: p.inCar ? p.inCar.color : null,
      stars: p.stars, hp: Math.round(p.hp), name: p.name
    };
  };
  Game.applyRemote = function (players) {
    const me = G.playerId;
    const list = players.filter((pl) => pl.id !== me && pl.id !== 'self');
    const seen = {};
    for (const pl of list) {
      seen[pl.id] = true;
      let r = G.remote.find((x) => x.id === pl.id);
      if (!r) {
        r = { id: pl.id, name: pl.name || '플레이어', x: pl.x, z: pl.z, h: pl.h || 0, tx: pl.x, tz: pl.z, th: pl.h || 0, y: 0, car: pl.car || '', carC: pl.carC || [1, 0.3, 0.6], stars: pl.stars || 0, hp: 100, walkPhase: 0, prevCar: '' };
        G.remote.push(r);
        toast('👋 ' + r.name + ' 님이 도시에 접속!', 'info');
      }
      // 차량에서 막 내린 경우 이탈 위치 보정
      r.x = r.x; r.tx = pl.x; r.tz = pl.z; r.th = pl.h || 0; r.y = pl.y || 0;
      r.car = pl.car || ''; r.carC = pl.carC || r.carC; r.stars = pl.stars || 0; r.name = pl.name || r.name;
    }
    for (let i = G.remote.length - 1; i >= 0; i--) {
      if (!seen[G.remote[i].id]) { toast('👋 ' + G.remote[i].name + ' 님이 떠났다', 'info'); G.remote.splice(i, 1); }
    }
    G.humans = 1 + G.remote.length;
    if (G.started) enforceBudget();
  };
  Game.addRemoteChat = function () {};
  Game.onNetShot = function (from, msg) {
    G.tracers.push({ x0: msg.x, y0: msg.y || 1.05, z0: msg.z, x1: msg.x + msg.dx * 40, y1: msg.y || 1.05, z1: msg.z + msg.dz * 40, life: 0.09, max: 0.09, color: [0.6, 0.95, 1] });
    addFx({ x: msg.x + msg.dx * 1.2, y: msg.y || 1.0, z: msg.z + msg.dz * 1.2, vx: 0, vy: 0, vz: 0, life: 0.07, max: 0.07, size: 1.1, color: [1, 0.85, 0.4], kind: 'glow', grav: 0, muzzle: true, dx: msg.dx, dz: msg.dz });
    const p = G.player;
    const d = Math.hypot(msg.x - p.x, msg.z - p.z);
    Audio.play(WEAPONS[msg.w || 1].sfx, { vol: U.clamp(1 - d / 70, 0.08, 0.7) });
  };

  Game.start = function () {
    G.started = true; G.paused = false;
    const hadSave = !G.player ? loadGame() : false;
    if (!G.player) Game.initWorld();
    G.t = 0;
    if (hadSave) {
      applyHeroState(G.activeHero || 'lucia', true);
      G.player.money = G.heroes[G.activeHero].money;
      toast('💾 저장된 진행을 불러왔다 — ' + HEROES[G.activeHero].name + ' · $' + Math.round(G.player.money), 'info');
    }
    updateCamera(0.016);
  };
  Game.stop = function () {
    G.started = false; G.paused = false;
    try { localStorage.setItem('vc6_money', String(Math.round(G.player ? G.player.money : 0))); } catch (e) {}
  };
  Game.resetRun = function () {
    const money = G.player ? G.player.money : 0;
    const hero = G.activeHero, heroes = G.heroes, props = G.properties;
    Game.initWorld();
    G.activeHero = hero; G.heroes = heroes; G.properties = props;
    G.player.money = money;
    G.started = false; G.paused = false;
  };

  // 디버그/테스트 훅
  Game.debug = {
    tp(x, z, h) { const p = G.player; if (p.inCar) { p.inCar.x = x; p.inCar.z = z; if (h != null) p.inCar.h = h; p.inCar.vx = p.inCar.vz = 0; } p.x = x; p.z = z; p.vx = p.vz = 0; if (h != null) p.h = h; if (h != null) G.cam.yaw = h; },
    setWanted(n) { G.player.stars = U.clamp(n, 0, 5); G.player.evadeT = 0; },
    mission(id) { return getMission(id); },
    enforce() { enforceBudget(); return Game.countPeople(); },
    step(v, dt, n, gas, brake, steer, hb) {
      v.vx = v.vx || 0; v.vz = v.vz || 0;
      for (let i = 0; i < (n || 1); i++) vehiclePhys(v, dt || 0.016, gas || 0, brake || 0, steer || 0, !!hb, false);
      return { h: v.h, vx: v.vx, vz: v.vz, steer: v.steerAng, yaw: v.yawRate, sp: Math.hypot(v.vx, v.vz) };
    },
    frame() { return G.frame; },
    accept(id) { const m = getMission(id); if (m) { m.cd = 0; acceptMission(m); } },
    nearestVehicle() { return findNearestVehicleTo(G.player.x, G.player.z, 9999); },
    summary() {
      const p = G.player;
      return {
        t: Math.round(G.t * 10) / 10, renderMode: G.renderMode, x: Math.round(p.x * 10) / 10, z: Math.round(p.z * 10) / 10,
        inCar: p.inCar ? p.inCar.type : null, speed: p.inCar ? Math.round(Math.hypot(p.inCar.vx, p.inCar.vz) * 10) / 10 : 0,
        hp: Math.round(p.hp), money: p.money, stars: p.stars, plane: p.reloadT > 0 ? 'reload' : 'ready',
        armor: Math.round(p.armor || 0), weapon: WEAPONS[p.weapon].id, ammo: p.mag[p.weapon],
        vehicles: G.vehicles.length, people: G.people.filter((q) => q.alive).length, total: Game.countPeople(), remote: G.remote.length,
        mission: G.missions.map((m) => m.id + ':' + m.state + (m.stage ? '/s' + m.stage : '') + (m.cd ? '/cd' + Math.round(m.cd) : '') + (m.prog ? '/p' + m.prog : '')),
        phase: Math.round(G.phase * 100) / 100, fps: G.fps || 0
      };
    }
  };

  // 쿼리(순찰차/차량) — 다른 모듈에서 사용
  VC6.getMission = getMission;
  VC6.getVehicle = getVehicle;
  VC6.getPerson = getPerson;
  VC6.findAutoTarget = findAutoTarget;
})();
