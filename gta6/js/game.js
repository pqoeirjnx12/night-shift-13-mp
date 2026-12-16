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
    heli: { w: 2.5, l: 8.6, h: 3.0, max: 46, acc: 12, brake: 14, grip: 4, turn: 1.2, hp: 280, name: '헬리콥터', air: 1 }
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
    { id: 'molotov', name: '화염병', icon: '🔥', dmg: 0, rate: 1.1, range: 0, mag: 3, reload: 0, spread: 0, proj: 'molotov', sfx: 'throw', tracer: [1, 1, 1] }
  ];
  VC6.WEAPONS = WEAPONS;

  const SHIRTS = [[0.98, 0.45, 0.65], [0.2, 0.85, 0.95], [0.98, 0.82, 0.3], [0.6, 0.4, 1], [0.3, 0.9, 0.6], [0.98, 0.55, 0.3], [0.92, 0.92, 0.92], [0.85, 0.3, 0.3], [0.25, 0.5, 0.95]];
  const SHIRT_COP = [0.16, 0.28, 0.62], SHIRT_GANG = [0.55, 0.12, 0.72], SHIRT_GUARD = [0.35, 0.1, 0.15], SHIRT_BOSS = [1.0, 0.75, 0.15], SHIRT_PLAYER = [0.95, 0.95, 0.98];
  VC6.SHIRTS = { SHIRTS, SHIRT_COP, SHIRT_GANG, SHIRT_GUARD, SHIRT_BOSS, SHIRT_PLAYER };

  const G = (VC6.G = {
    t: 0, phase: 0.712, dayLen: 300, started: false, paused: false, renderMode: '3d',
    cam: { yaw: Math.PI / 2, elev: 0.26, dist: 7, shake: 0, lastManual: -9, fovKick: 0 },
    input: { mx: 0, mz: 0, gas: 0, brake: 0, steer: 0, boost: false, drift: false, fire: false, jump: false, sprint: false },
    keys: {},
    pointer: { active: false, x: 0, y: 0, down: false, movedT: -9 },
    player: null, vehicles: [], people: [], remote: [], fx: [], tracers: [], pickups: [], markers: [], missions: [],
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
  function makePlayer() {
    return {
      x: City.SPAWN.x, z: City.SPAWN.z, y: 0, vy: 0, h: 0, vx: 0, vz: 0, hp: 100, maxHp: 100, armor: 0,
      money: loadMoney(), stars: 0, evadeT: 0, weapon: 1, mag: WEAPONS.map((w) => w.mag || 0), reloadT: 0, reloading: false,
      fireCd: 0, inCar: null, dead: false, deadT: 0, hurtT: 0, regenT: 0, aimDir: 0, punchT: 0,
      name: '나', netId: 'host', walkPhase: 0, lastShotT: -9, kills: 0,
      swim: false, stamina: 100, maxStamina: 100, drownT: 0, onRoof: 0, fallFrom: 0, clothes: loadClothes()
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
      hasGun: !!o.hasGun, dmg: o.dmg || 6, sway: U.rand(0, 6)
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
          drv.kind = 'citizen'; drv.car = null; drv.state = 'flee'; drv.panicT = 8; drv.panicX = v.x; drv.panicZ = v.z; drv.hp = 40; drv.maxHp = 40;
          drv.x = v.x + 2; drv.z = v.z; assignRoute(drv, v.x, v.z);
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
    p.stars = Math.min(5, p.stars + n);
    G.wantedCd = 1.1; p.evadeT = 0;
    if (p.stars > before) {
      toast('★'.repeat(p.stars) + ' 수배 — ' + reason, 'warn');
      Audio.play('star');
      shakeCam(0.15);
    }
  }
  Game.addWanted = addWanted;

  function applyPlayerDamage(dmg, srcX, srcZ) {
    const p = G.player;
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
        p.panicT = 6; p.panicX = tx; p.panicZ = tz; p.state = 'flee';
        p.armsUp = true;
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
    const spread = w.spread * (Math.abs(p.vx) + Math.abs(p.vz) > 1 ? 1.35 : 1);
    const a = angle + (Math.random() * 2 - 1) * spread;
    const dx = Math.cos(a), dz = Math.sin(a);
    const range = w.range;
    const ex = ox + dx * range, ez = oz + dz * range;
    let bestT = 1, hit = null;
    const rc = rayColliders(ox, oz, ex, ez);
    if (rc) { bestT = rc.t; hit = { kind: 'wall', x: ox + dx * range * rc.t, z: oz + dz * range * rc.t }; }
    // 파괴 가능한 거리 소품 (소화전·주유기·가로등·벤치·울타리)
    const pr = (VC6.Sandbox && VC6.Sandbox.rayHit) ? VC6.Sandbox.rayHit(ox, oz, dx, dz, range) : null;
    if (pr && pr.t < range * bestT + 0.9) { bestT = pr.t / range; hit = { kind: 'prop', ref: pr.prop, x: ox + dx * pr.t, z: oz + dz * pr.t, y: pr.y || 0.8 }; }
    for (const q of G.people) {
      if (!q.alive || q.kind === 'driver') continue;
      const t = rayCircle(ox, oz, dx, dz, q.x, q.z, 0.5);
      if (t >= 0 && t < range * bestT) { bestT = t / range; hit = { kind: 'person', ref: q, x: ox + dx * t, z: oz + dz * t, y: 1.0 }; }
    }
    for (const v of G.vehicles) {
      if (v.dead) continue;
      const T = VTYPES[v.type];
      const c = Math.cos(v.h), s = Math.sin(v.h);
      for (const off of [-T.l * 0.24, T.l * 0.24]) {
        const t = rayCircle(ox, oz, dx, dz, v.x + c * off, v.z + s * off, T.w * 0.56);
        if (t >= 0 && t < range * bestT) { bestT = t / range; hit = { kind: 'vehicle', ref: v, x: ox + dx * t, z: oz + dz * t, y: 0.9 }; }
      }
    }
    const hx = hit ? hit.x : ex, hz = hit ? hit.z : ez;
    G.tracers.push({ x0: ox + dx * 0.9, y0: oy - 0.12, z0: oz + dz * 0.9, x1: hx, y1: hit && hit.y ? hit.y : 1.0, z1: hz, life: 0.09, max: 0.09, color: w.tracer });
    addFx({ x: ox + dx * 1.2, y: oy, z: oz + dz * 1.2, vx: 0, vy: 0, vz: 0, life: 0.07, max: 0.07, size: 1.2, color: [1, 0.85, 0.4], kind: 'glow', grav: 0, muzzle: true, dx, dz });
    if (hit) {
      if (hit.kind === 'person') { applyDamagePerson(hit.ref, w.dmg, 'player'); if (G.hitMark <= 0.02) Audio.play('hitmark', { vol: 0.5 }); G.hitMark = 0.16; G.hitMarkEnemy = hit.ref.kind !== 'citizen'; }
      else if (hit.kind === 'vehicle') { damageVehicle(hit.ref, w.dmg, 'player'); sparks(hx, 0.9, hz, [1, 0.75, 0.3]); if (G.hitMark <= 0.02) Audio.play('hitmark', { vol: 0.4 }); G.hitMark = 0.14; G.hitMarkEnemy = true; }
      else if (hit.kind === 'prop') { if (VC6.Sandbox) VC6.Sandbox.hitProp(hit.ref, w.dmg, 'player'); sparks(hx, hit.y || 0.8, hz, [1, 0.8, 0.45]); G.hitMark = 0.12; G.hitMarkEnemy = false; }
      else { sparks(hx, 1.0, hz, [0.9, 0.9, 1]); }
    }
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
      p.fireCd = w.rate; p.punchT = 0.22;
      Audio.play(w.id === 'bat' ? 'bat' : 'fist');
      // 전방 근접 타격 (배트는 넓고 강하게, 타격 시 상대를 밀쳐냄)
      const fx = Math.cos(p.h), fz = Math.sin(p.h);
      let hitAny = false;
      for (const q of G.people) {
        if (!q.alive || q.kind === 'driver') continue;
        const dx = q.x - p.x, dz = q.z - p.z, d = Math.hypot(dx, dz);
        if (d < w.range && (dx * fx + dz * fz) / (d || 1) > (w.id === 'bat' ? 0.4 : 0.55)) {
          applyDamagePerson(q, w.dmg, 'player');
          const kn = w.knock || 0.8;
          q.x += fx * kn; q.z += fz * kn;
          q.stunT = w.id === 'bat' ? 0.8 : 0.25;
          hitAny = true; G.hitMark = 0.15; G.hitMarkEnemy = q.kind !== 'citizen';
        }
      }
      if (!hitAny) {
        const v = findNearestVehicleTo(p.x + fx * 1.2, p.z + fz * 1.2, 2.2);
        if (v) { damageVehicle(v, w.id === 'bat' ? 16 : 8, 'player'); sparks(p.x + fx * 1.5, 0.9, p.z + fz * 1.5, [1, 0.8, 0.4]); }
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
      if (VC6.Story) VC6.Story.throwProjectile(w.proj, { x: p.x, y: 1.15 + p.y, z: p.z }, p.aimDir);
      shakeCam(0.04);
      return;
    }
    if (p.mag[p.weapon] <= 0) { startReload(); return; }
    p.mag[p.weapon]--;
    p.fireCd = w.rate; p.lastShotT = G.t;
    Audio.play(w.sfx);
    shakeCam(w.id === 'rifle' ? 0.14 : w.id === 'shotgun' ? 0.2 : w.id === 'pistol' ? 0.05 : 0.025);
    // 샷건은 8발 산탄, 나머지는 단발
    const shots = w.pellets || 1;
    if (shots > 1) {
      for (let i = 0; i < shots; i++) firePlayerRay(p.aimDir + (Math.random() * 2 - 1) * w.spread * 0.9, w);
    } else {
      firePlayerRay(p.aimDir, w);
    }
    panicNear(p.x, p.z, 26, p.x, p.z);
    // 탄피 배출 (오른쪽으로 튀는 황동 케이스)
    if (w.mag) {
      for (let i = 0; i < (w.pellets ? 2 : 1); i++) {
        const rx = -Math.sin(p.h), rz = Math.cos(p.h);
        addFx({
          x: p.x + rx * 0.25, y: 1.2 + p.y, z: p.z + rz * 0.25,
          vx: rx * U.rand(1.6, 3.2) + Math.cos(p.h) * 0.6, vy: U.rand(1.4, 2.6), vz: rz * U.rand(1.6, 3.2) + Math.sin(p.h) * 0.6,
          life: 0.7, max: 0.7, size: 0.075, color: [0.95, 0.75, 0.3], kind: 'glow', grav: 16
        });
      }
    }
    // 샷건 반동으로 살짝 밀림
    if (w.id === 'shotgun') { p.vx -= Math.cos(p.h) * 1.6; p.vz -= Math.sin(p.h) * 1.6; }
    // 총성 → 근처 경찰이 인지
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

  // ---------- 차량 물리 ----------
  function vehiclePhys(v, dt, throttle, brake, steer, handbrake, boost) {
    const T = VTYPES[v.type];
    const fx = Math.cos(v.h), fz = Math.sin(v.h), rx = -fz, rz = fx;
    let long = v.vx * fx + v.vz * fz;
    const long0 = long;
    let lat = v.vx * rx + v.vz * rz;
    const boosting = boost && v.boostMeter > 0 && throttle > 0;
    const maxSp = T.max * (boosting ? 1.42 : 1);
    if (throttle > 0) long += T.acc * throttle * dt * (long < 0 ? 1.8 : 1) * (boosting ? 1.65 : 1);
    if (brake > 0) {
      if (long > 0.4) long -= T.brake * brake * dt;
      else long -= T.acc * 0.72 * brake * dt;
    }
    if (throttle <= 0 && brake <= 0) long *= Math.exp(-dt * (0.5 + (handbrake ? 2.4 : 0)));
    long = U.clamp(long, -T.max * 0.32, maxSp);
    const absL = Math.abs(long);
    const steerFactor = U.clamp(absL / 6.5, 0, 1) * (1 - 0.42 * Math.min(1, absL / T.max));
    const sign = long < -0.05 ? -1 : 1;
    v.h += steer * T.turn * steerFactor * sign * dt * (handbrake ? 1.3 : 1);
    const grip = handbrake ? 1.5 : T.grip;
    lat *= Math.exp(-dt * grip);
    v.vx = fx * long + rx * lat;
    v.vz = fz * long + rz * lat;
    v.rpm = absL / T.max;
    // 차체 자세: 코너링 롤 + 가감속 피치 (서스펜션 느낌)
    const latAcc = lat * (handbrake ? 1.6 : 1);
    const longAcc = (long - long0) / Math.max(dt, 0.001);
    v.roll = U.damp(v.roll || 0, U.clamp(-latAcc * 0.028, -0.12, 0.12), 7, dt);
    v.pitch = U.damp(v.pitch || 0, U.clamp(longAcc * 0.0055, -0.09, 0.09), 6, dt);
    v.latV = lat; v.longAcc = longAcc;
    v.slipping = Math.abs(lat) > 2.4;
    if (boosting) { v.boostMeter = Math.max(0, v.boostMeter - 30 * dt); } else { v.boostMeter = Math.min(100, v.boostMeter + 8 * dt); }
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
    ai.speed += U.clamp(target - ai.speed, -acc * dt, acc * dt);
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
  function updateCitizen(p, dt) {
    p.moving = true;
    if (p.panicT > 0) {
      p.panicT -= dt;
      const dx = p.x - p.panicX, dz = p.z - p.panicZ, d = Math.hypot(dx, dz) || 1;
      const sp = 4.3;
      p.x += (dx / d) * sp * dt + (Math.sin(G.t * 2 + p.id) * 0.4) * dt;
      p.z += (dz / d) * sp * dt;
      p.h = Math.atan2(dz, dx);
      const hit = collideWorldCircle(p.x, p.z, 0.42);
      if (hit) { p.x += hit.px; p.z += hit.pz; }
      p.walkPhase += dt * 13;
      if (p.panicT <= 0) { p.state = 'walk'; assignRoute(p, p.x, p.z); }
      return;
    }
    if (!p.route) assignRoute(p, p.x, p.z);
    // 가끔 멈춰서 쉬기
    if (p.restT > 0) { p.restT -= dt; p.moving = false; return; }
    if (Math.random() < dt * 0.05) { p.restT = 1.5 + Math.random() * 2.5; return; }
    const r = p.route;
    const q = citizenPerimeter(r);
    r.s = (r.s + (r.dir * p.speed * dt) / q.per + 1) % 1;
    const pt = routePoint(r);
    p.x = pt.x; p.z = pt.z; p.h = pt.h;
    p.walkPhase += dt * p.speed * 3.8;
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
      p.hitFlash = Math.max(0, (p.hitFlash || 0) - dt);
      if (p.kind === 'citizen') { updateCitizen(p, dt); }
      else if (p.kind === 'cop') {
        if (G.player.stars > 0 && p.aggroT <= 0 && p.state === 'idle') {
          const d = Math.hypot(p.x - pl.x, p.z - pl.z);
          if (d < 70) { p.state = 'chase'; p.aggroT = 80; }
        }
        if (p.state === 'chase' || (p.aggroT > 0 && p.state !== 'leave')) updateHostile(p, dt);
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
  function airPhys(v, dt, throttle, brake, steer, up, down) {
    const T = VTYPES[v.type];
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
      if (wantFireCar) { p.aimDir = car.h; playerFire(); }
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
    const spd = swimming ? 3.2 * (sprint ? 1.28 : 1) : 5.0 * (sprint ? 1.42 : 1);
    p.vx = U.damp(p.vx, wx * spd, swimming ? 6 : 14, dt);
    p.vz = U.damp(p.vz, wz * spd, swimming ? 6 : 14, dt);
    // 이동/조이스틱 방향으로 캐릭터가 자연스럽게 바라본다
    if (moveAng != null) p.h = U.angDamp(p.h, moveAng, 16, dt);
    // 점프
    if (!swimming && (inp.jump || k['Space'] || k['KeyJ']) && p.y <= ground0 + 0.02 && p.vy <= 0) { p.vy = 5.6; p.y = ground0 + 0.02; inp.jump = false; Audio.play('jump'); }
    if (swimming) {
      // 물에 떠서 해엄 (수면에 반쫙 잠긴 자세)
      p.vy = 0; p.y = -0.62 + Math.sin(G.t * 2.4) * 0.05;
      p.stamina = Math.max(0, (p.stamina == null ? 100 : p.stamina) - dt * (sprint ? 13 : 6.5));
      if (Math.random() < dt * 4) {
        addFx({ x: p.x + U.rand(-0.7, 0.7), y: 0.04, z: p.z + U.rand(-0.7, 0.7), vx: 0, vy: U.rand(0.6, 1.4), vz: 0, life: 0.5, max: 0.5, size: 0.42, color: [0.82, 0.94, 1], kind: 'glow', grav: 4 });
      }
      if (p.stamina <= 0) {
        p.drownT = (p.drownT || 0) + dt;
        if (p.drownT > 0.55) { p.drownT = 0; applyPlayerDamage(8, p.x, p.z); toast('💨 기력 소진 — 익사 위험! 해변으로 나가라', 'warn'); }
      } else p.drownT = 0;
    } else {
      p.stamina = Math.min(100, (p.stamina == null ? 100 : p.stamina) + dt * 24);
      p.drownT = 0;
      p.vy -= 16 * dt; p.y += p.vy * dt;
      const ground = (SB && SB.groundAt) ? SB.groundAt(p.x, p.z, p.y + 0.6) : 0;
      if (p.y <= ground) {
        if (p.vy < -17) { applyPlayerDamage(Math.min(78, (Math.abs(p.vy) - 17) * 2.8), p.x, p.z); toast('🤕 높은 곳에서 떨어졌다', 'warn'); Audio.play('hurt'); }
        p.y = ground; p.vy = 0;
      }
    }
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
    // 시점 자동 정렬 (3D만 — 2D는 화면 고정)
    if (G.renderMode !== '2d' && sp > 0.8 && G.t - G.cam.lastManual > 2.2 && !(G.pointer.active && G.t - G.pointer.movedT < 1.2)) {
      G.cam.yaw = U.angDamp(G.cam.yaw, Math.atan2(wz, wx), 1.5, dt);
    }
    // 조준 방향
    updateAim(dt, moveAng);
    // 발사
    const wantFire = inp.fire || k['KeyF'] || (G.pointer.down && G.pointer.active);
    if (wantFire) playerFire();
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
  }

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
      if (v.controlled) continue;
      if (v.ai) {
        if (v.ai.kind === 'traffic') updateTrafficCar(v, dt);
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
      if (seen) p.evadeT = 0; else p.evadeT += dt;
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
  function updateCamera(dt) {
    const p = G.player, cam = G.cam;
    const inCar = !!p.inCar;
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
        cam.dist = U.damp(cam.dist, 12.5 + Math.min(3, sp * 0.08), 3, dt);
        cam.elev = U.damp(cam.elev, 0.22, 3, dt);
      } else {
        cam.dist = U.damp(cam.dist, 10.2 + Math.min(4, sp * 0.09), 3, dt);
        cam.elev = U.damp(cam.elev, 0.245, 3, dt);
      }
    } else {
      cam.dist = U.damp(cam.dist, p.swim ? 5.4 : 6.8, 4, dt);
      cam.elev = U.damp(cam.elev, p.swim ? 0.3 : 0.27, 3, dt);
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
    return {
      x: Math.round(p.x * 100) / 100, z: Math.round(p.z * 100) / 100, y: Math.round(p.y * 100) / 100,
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
    if (!G.player) Game.initWorld();
    G.t = 0;
    updateCamera(0.016);
  };
  Game.stop = function () {
    G.started = false; G.paused = false;
    try { localStorage.setItem('vc6_money', String(Math.round(G.player ? G.player.money : 0))); } catch (e) {}
  };
  Game.resetRun = function () {
    const money = G.player ? G.player.money : 0;
    Game.initWorld();
    G.player.money = money;
    G.started = false; G.paused = false;
  };

  // 디버그/테스트 훅
  Game.debug = {
    tp(x, z, h) { const p = G.player; if (p.inCar) { p.inCar.x = x; p.inCar.z = z; if (h != null) p.inCar.h = h; p.inCar.vx = p.inCar.vz = 0; } p.x = x; p.z = z; p.vx = p.vz = 0; if (h != null) p.h = h; if (h != null) G.cam.yaw = h; },
    setWanted(n) { G.player.stars = U.clamp(n, 0, 5); G.player.evadeT = 0; },
    mission(id) { return getMission(id); },
    enforce() { enforceBudget(); return Game.countPeople(); },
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
