/* 바이스 6 : 레오니다 — 샌드박스 자유도 v4
   육·해·공 탑승물(제트스키·스피드보트·헬기), 수영/익사, 24시 편의점·도색/수리샵(Pay 'n' Spray)·세이프하우스·
   ATM/은행·주유소, 파괴 가능한 거리 소품(소화전 물기둥·가로등/신호등 쓰러짐·벤치/울타리), 횡단보도 보행 AI,
   인게임 스마트폰(차량 소환·911 출동·주식·룰렛·날씨/시간·목표 설정). */
(function () {
  const VC6 = window.VC6;
  const U = VC6.U, City = VC6.City, Audio = VC6.Audio, Game = VC6.Game;
  const G = VC6.G;
  const SB = (VC6.Sandbox = {});

  const S = (SB.state = {
    inited: false, propsBuilt: false, firstTick: false,
    sprayT: 0, sprayCd: -999, sprayCount: 0, storeRobbed: false, storeRobT: 0,
    atmCd: {}, dispatch: [], waypoint: null,
    stock: { price: 118.4, shares: 0, hist: [], t: 0 },
    roulette: { spinning: false, result: 0, t: 0 },
    weather: { kind: 'clear', t: 0, next: 120, rain: 0 },
    crossers: 0, geysers: [], lastShot: -9, menu: null, phoneTab: 'home'
  });

  SB.props = [];
  SB.zones = [];
  SB.structures = [];
  SB.pois = [];

  // ---------------------------------------------------------------- 유틸
  function toast(t, k) { Game.toast(t, k || 'info'); }
  function addFx(f) { if (G.fx.length < 620) G.fx.push(f); }
  function burst(x, y, z, n, color, speed, size, kind, life) {
    for (let i = 0; i < n; i++) {
      const a = Math.random() * Math.PI * 2, v = (speed || 4) * (0.3 + Math.random() * 0.7);
      addFx({
        x, y, z, vx: Math.cos(a) * v, vy: (Math.random() - 0.3) * (speed || 4) * 0.9, vz: Math.sin(a) * v,
        life: (life || 0.4) * (0.6 + Math.random() * 0.7), max: life || 0.4, size: (size || 0.4) * (0.6 + Math.random() * 0.7),
        color, kind: kind || 'glow', grav: kind === 'smoke' ? -1.2 : 6
      });
    }
  }
  function sparks(x, y, z, color) { burst(x, y, z, 4, color || [1, 0.8, 0.4], 4, 0.22, 'glow', 0.25); }
  function px() { const p = G.player; return p.inCar ? p.inCar.x : p.x; }
  function pz() { const p = G.player; return p.inCar ? p.inCar.z : p.z; }
  function inRect(x, z, r, pad) {
    pad = pad || 0;
    return x >= r.x0 - pad && x <= r.x1 + pad && z >= r.z0 - pad && z <= r.z1 + pad;
  }
  function addCollider(x0, x1, z0, z1, tag, h) {
    const c = { x0, x1, z0, z1, tag: tag || 'sb' };
    if (h != null) c.h = h;
    City.colliders.push(c);
    return c;
  }

  // ---------------------------------------------------------------- 높이(지붕/부두)
  const roofCache = new WeakMap();
  function roofY(b) {
    let r = roofCache.get(b);
    if (r != null) return r;
    r = b.h;
    if (b.tiers && b.tiers.length) r = Math.max(r, b.tiers[b.tiers.length - 1].y1 - 0.35);
    roofCache.set(b, r);
    return r;
  }
  // fromY 이하에서 가장 높은 발판(건물 옥상/부두 데크/지면)
  SB.groundAt = function (x, z, fromY) {
    let g = 0;
    const lim = (fromY == null ? 1e9 : fromY + 0.7);
    if (City.buildings) {
      for (let i = 0; i < City.buildings.length; i++) {
        const b = City.buildings[i];
        if (x < b.x0 + 0.15 || x > b.x1 - 0.15 || z < b.z0 + 0.15 || z > b.z1 - 0.15) continue;
        const top = roofY(b);
        if (top <= lim && top > g) g = top;
      }
    }
    if (City.inPier(x, z) && City.PIER.deckY <= lim) g = Math.max(g, City.PIER.deckY);
    return g;
  };

  // ---------------------------------------------------------------- 구조물 정의
  SB.structures = [
    { kind: 'spray', x0: -60, x1: -50, z0: 100, z1: 108.6, h: 5.0, accent: [1, 0.32, 0.72], label: "PAY 'N' SPRAY" },
    { kind: 'safe', x0: 98.6, x1: 106.2, z0: 39.5, z1: 46.2, h: 3.8, accent: [0.2, 0.95, 1] },
    { kind: 'gas', x0: 24, x1: 40, z0: 127.4, z1: 135.2, h: 5.6, accent: [1, 0.6, 0.2] },
    { kind: 'store', x: -50, z: 98.6, accent: [0.3, 1, 0.65] },
    { kind: 'helipad', x: 164, z: 100, y: City.PIER.deckY, r: 5.2 },
    { kind: 'helipad', x: 30, z: 100, y: 20.6, r: 5.0 }
  ];

  SB.zones = [
    { id: 'store', kind: 'store', label: '24시 마트 — 계산대', x: -50, z: 98.8, r: 3.6 },
    { id: 'safe', kind: 'safe', label: '세이프하우스 — 잠자기/옷', x: 102.4, z: 42.8, r: 3.6, inside: { x0: 99.6, x1: 105.4, z0: 40.4, z1: 45.4 } },
    { id: 'spray', kind: 'spray', label: "Pay 'n' Spray — 도색/수리", x0: -59.6, x1: -50.5, z0: 101, z1: 108.2, car: true },
    { id: 'tune', kind: 'tune', label: "Pay 'n' Spray — 튜닝", x: -55, z: 99.4, r: 3.4 },
    { id: 'atm1', kind: 'atm', label: 'ATM — 인출/해킹', x: -86, z: -90.1, r: 2.8 },
    { id: 'atm2', kind: 'atm', label: 'ATM — 인출/해킹', x: -42.6, z: 100.6, r: 2.8 },
    { id: 'atm3', kind: 'atm', label: 'ATM — 인출/해킹', x: 152, z: 103.3, r: 2.8 }
  ];

  function zoneAt(x, z, car) {
    for (const zn of SB.zones) {
      if (!!zn.car !== !!car) continue;
      if (zn.r != null) { if (U.dist(x, z, zn.x, zn.z) < zn.r) return zn; }
      else if (x >= zn.x0 && x <= zn.x1 && z >= zn.z0 && z <= zn.z1) return zn;
    }
    return null;
  }
  SB.zoneAt = zoneAt;

  // ---------------------------------------------------------------- 소품
  function addProp(kind, x, z, o) {
    const pr = Object.assign({
      kind, x, z, y: 0, yaw: 0, r: 0.45, hp: 30, maxHp: 30,
      down: false, tilt: 0, tiltA: 0, respawnT: 0, seed: Math.random() * 9, vy: 0
    }, o || {});
    pr.maxHp = pr.hp;
    SB.props.push(pr);
    return pr;
  }
  SB.addProp = addProp;
  const HP = { hydrant: 26, pump: 34, lamp: 40, signal: 40, bench: 20, fence: 16, atm: 90 };

  function buildProps() {
    if (S.propsBuilt) return;
    S.propsBuilt = true;
    // ---- 소화전 (오션 드라이브 해변변) ----
    for (const z of [-104, -78, -52, -26, 6, 34, 58, 82, 112]) {
      addProp('hydrant', 96.7, z, { yaw: Math.PI / 2, hp: HP.hydrant, r: 0.5 });
    }
    // ---- 주유기 (포트 레오니다 트럭 정류장) ----
    for (const x of [28.2, 35.2]) addProp('pump', x, 131, { hp: HP.pump, r: 0.8 });
    // ---- ATM ----
    addProp('atm', -86, -90.6, { yaw: Math.PI, hp: HP.atm, r: 0.9 });
    addProp('atm', -42.6, 100.1, { yaw: Math.PI, hp: HP.atm, r: 0.9 });
    addProp('atm', 152, 102.9, { yaw: Math.PI / 2, hp: HP.atm, r: 0.9, y: City.PIER.deckY });
    for (const [ax2, az2, dy] of [[-86, -90.6, 0], [-42.6, 100.1, 0], [152, 102.9, City.PIER.deckY]]) addCollider(ax2 - 0.7, ax2 + 0.7, az2 - 0.4, az2 + 0.4, 'atm', 2.2);
    for (const gx of [28.2, 35.2]) addCollider(gx - 0.55, gx + 0.55, 130.4, 131.6, 'pump', 2.4);
    // ---- 가로등 (도시 전역, 부딪히면 쓰러짐) ----
    if (City.lamps) for (const lp of City.lamps) {
      const pr = addProp('lamp', lp.x, lp.z, { y: lp.deck ? City.PIER.deckY : 0, yaw: Math.atan2(lp.bz - lp.z, lp.bx - lp.x) || 0, hp: HP.lamp, r: 0.42, bx: lp.bx, bz: lp.bz, hs: Math.max(0.62, (lp.y || 6.6) / 6.6) });
      lp.prop = pr;
    }
    // ---- 신호등 (교차로 모서리) ----
    if (City.signalPosts) for (const sp of City.signalPosts) {
      const pr = addProp('signal', sp.x, sp.z, { hp: HP.signal, r: 0.4, ix: sp.ix, iz: sp.iz, axis: sp.axis });
      sp.prop = pr;
    }
    // ---- 벤치 (공원 + 해변) ----
    if (City.benches) for (const bn of City.benches) addProp('bench', bn.x, bn.z, { yaw: bn.yaw, hp: HP.bench, r: 0.85 });
    for (const [bz, byaw] of [[-12, Math.PI / 2], [48, Math.PI / 2], [70, Math.PI / 2]]) {
      addProp('bench', 97.9, bz, { yaw: byaw, hp: HP.bench, r: 0.85 });
    }
    // ---- 울타리 (부두 입구 / 주유소 가장자리) ----
    for (let k = 0; k < 5; k++) addProp('fence', 110.2, 88.6 + k * 2.2, { yaw: Math.PI / 2, hp: HP.fence, r: 0.55, w: 2.2 });
    for (let k = 0; k < 4; k++) addProp('fence', 21.4, 128.4 + k * 2.2, { yaw: Math.PI / 2, hp: HP.fence, r: 0.55, w: 2.2 });
  }

  function buildColliders() {
    // 도색샵 (북쪽 입구 개방, 3면 벽)
    const sp = SB.structures[0];
    addCollider(sp.x0, sp.x1, sp.z0, sp.z0 + 0.8, 'spray', sp.h);
    addCollider(sp.x0, sp.x0 + 0.8, sp.z0, sp.z1, 'spray', sp.h);
    addCollider(sp.x1 - 0.8, sp.x1, sp.z0, sp.z1, 'spray', sp.h);
    // 세이프하우스 (서쪽 출입문 개방)
    const sh = SB.structures[1];
    const doorZ0 = sh.z0 + 3.4, doorZ1 = sh.z0 + 5.0;
    addCollider(sh.x0, sh.x1, sh.z0, sh.z0 + 0.7, 'safe', sh.h);
    addCollider(sh.x0, sh.x1, sh.z1 - 0.7, sh.z1, 'safe', sh.h);
    addCollider(sh.x1 - 0.7, sh.x1, sh.z0, sh.z1, 'safe', sh.h);
    addCollider(sh.x0, sh.x0 + 0.7, sh.z0, doorZ0, 'safe', sh.h);
    addCollider(sh.x0, sh.x0 + 0.7, doorZ1, sh.z1, 'safe', sh.h);
    // 주유소 기둥
    for (const [gx, gz] of [[26, 129.4], [38, 129.4], [26, 134], [38, 134]]) addCollider(gx - 0.35, gx + 0.35, gz - 0.35, gz + 0.35, 'gas', SB.structures[2].h);
    // 24시 마트 앞 카운터
    addCollider(-52, -48, 97.9, 98.9, 'counter', 1.15);
  }

  // ---------------------------------------------------------------- 초기화 / 리셋
  SB.reset = function () {
    if (!S.inited) {
      S.inited = true;
      buildColliders();
    }
    buildProps();
    for (const pr of SB.props) {
      pr.down = false; pr.tilt = 0; pr.tiltA = 0; pr.hp = pr.maxHp; pr.respawnT = 0;
    }
    S.geysers.length = 0;
    S.dispatch.length = 0;
    S.sprayCd = -999; S.storeRobbed = false; S.sprayCount = 0;
    S.waypoint = null;
    S.stock.hist.length = 0;
    S.weather = { kind: 'clear', t: 0, next: 140, rain: 0 };
    // 24시 마트 점원
    S.clerk = Game.addPerson('citizen', -50, 99.9, { hp: 60, state: 'idle', home: { x: -50, z: 99.9 }, speed: 1.1 });
    S.clerk.shirt = 2; S.clerk.role = 'clerk'; S.clerk.armsUp = false;
    S.clerk.restT = 0.6;
    // 탑승물 (첫 틱에서 스폰)
    S.vehSpawned = false;
  };

  function spawnBoats() {
    const have = (t) => G.vehicles.some((v) => v.tag === t && !v.dead);
    if (!have('boat1')) {
      const b = Game.makeVehicle('jetski', [1.0, 0.5, 0.12], 119.2, 34, -Math.PI / 2, { tag: 'boat1', home: true, y: -0.2 });
      b.y = -0.2;
    }
    if (!have('boat2')) {
      const b = Game.makeVehicle('speedboat', [0.95, 0.95, 1.0], 148, 112, Math.PI, { tag: 'boat2', home: true, y: -0.2 });
      b.y = -0.2;
      b.color = [0.95, 0.95, 1];
    }
    if (!have('boat3')) {
      const b = Game.makeVehicle('jetski', [0.2, 0.85, 1.0], 120.5, -22, -Math.PI / 2, { tag: 'boat3', home: true, y: -0.2 });
      b.y = -0.2;
    }
  }
  function spawnHelis() {
    const have = (t) => G.vehicles.some((v) => v.tag === t && !v.dead);
    if (!have('heli1')) {
      const h = Game.makeVehicle('heli', [0.34, 0.4, 0.52], 164, 100, Math.PI, { tag: 'heli1', home: true, y: City.PIER.deckY });
      h.y = City.PIER.deckY;
    }
    if (!have('heli2')) {
      const h = Game.makeVehicle('heli', [0.94, 0.94, 0.98], 30, 100, Math.PI / 2, { tag: 'heli2', home: true, y: 20.6 });
      h.y = 20.6;
    }
  }

  // ---------------------------------------------------------------- 소품 피해
  SB.hitProp = function (pr, dmg, by, hx, hz) {
    if (!pr || pr.down) return;
    if (pr.kind === 'atm' && dmg < 60) { sparks(hx || pr.x, 1.2, hz || pr.z, [0.7, 0.9, 1]); Audio.play('hit', { vol: 0.4 }); return; }
    pr.hp -= dmg;
    sparks(hx || pr.x, 1.1, hz || pr.z, [1, 0.9, 0.6]);
    if (pr.kind === 'pump') {
      Audio.play('hit', { vol: 0.6 });
      burst(pr.x, 1.2, pr.z, 4, [1, 0.8, 0.4], 3, 0.3, 'glow', 0.3);
    }
    if (pr.hp > 0) return;
    breakProp(pr, by);
  };

  function breakProp(pr, by) {
    if (pr.kind === 'hydrant') {
      pr.down = true; pr.respawnT = 34;
      pr.geyser = 26;
      S.geysers.push(pr);
      Audio.play('splash', { vol: 0.9 });
      shake(0.18);
      burst(pr.x, 0.4, pr.z, 14, [0.85, 0.95, 1], 5, 0.4, 'glow', 0.7);
      toast('🚒 소화전 파열! 물기둥이 솟구친다', 'info');
      // 물웅덩이
      for (let i = 0; i < 8; i++) {
        const a = Math.random() * Math.PI * 2, rr = U.rand(0.4, 3.4);
        addFx({ x: pr.x + Math.cos(a) * rr, y: 0.03, z: pr.z + Math.sin(a) * rr, vx: 0, vy: 0, vz: 0, life: 9, max: 9, size: 1.5, color: [0.24, 0.4, 0.52], kind: 'puddle', grav: 0 });
      }
    } else if (pr.kind === 'pump') {
      pr.down = true; pr.respawnT = 60;
      gasBoom(pr.x, pr.z, 1);
    } else if (pr.kind === 'atm') {
      pr.down = true; pr.respawnT = 90;
      burst(pr.x, 1, pr.z, 12, [1, 0.85, 0.4], 4, 0.35, 'glow', 0.5);
      const cash = U.randInt(300, 700);
      G.pickups.push({ x: pr.x, z: pr.z + 0.8, amount: cash, life: 30, vy: 0, phase: 0 });
      Game.addWanted(2, 'ATM 파괴 절도', true);
      toast('💵 ATM이 터져 현금 ' + U.money(cash) + ' 이 떨어졌다 (수배 ★2)', 'warn');
    } else {
      // 가로등 / 신호등 / 벤치 / 울타리 — 쓰러짐
      pr.down = true;
      const ang = Math.atan2(pz() - pr.z, px() - pr.x) + Math.PI + U.rand(-0.5, 0.5);
      pr.tiltA = ang;
      pr.respawnT = pr.kind === 'bench' || pr.kind === 'fence' ? 0 : 55;
      Audio.play('crash', { vol: 0.5 });
      if (pr.kind === 'lamp' || pr.kind === 'signal') { shake(0.12); burst(pr.x, 3.2, pr.z, 6, [1, 0.9, 0.6], 2.5, 0.25, 'glow', 0.4); }
    }
  }

  function shake(a) { if (Game.shakeCam) Game.shakeCam(a); }

  // 주유기 연쇄 폭발
  function gasBoom(x, z, depth) {
    S.boomT = 1;
    Audio.play('explosion', { vol: 1 });
    shake(1.0);
    for (let i = 0; i < 26; i++) {
      const a = (i / 26) * Math.PI * 2, sp = U.rand(6, 17);
      addFx({ x, y: 1.1, z, vx: Math.cos(a) * sp, vy: U.rand(2, 9), vz: Math.sin(a) * sp, life: 0.7, max: 0.7, size: 0.6, color: [1, 0.6, 0.2], kind: 'glow', grav: 6 });
      addFx({ x, y: 1.4, z, vx: Math.cos(a) * 2, vy: U.rand(2, 5), vz: Math.sin(a) * 2, life: 2.2, max: 2.2, size: 2.6, color: [0.2, 0.18, 0.2], kind: 'smoke', grav: -1 });
    }
    addFx({ x, y: 1.4, z, vx: 0, vy: 0, vz: 0, life: 0.2, max: 0.2, size: 7, color: [1, 0.85, 0.5], kind: 'glow', grav: 0 });
    addFx({ x, z, y: 0.2, ring: true, r0: 1, r1: 20, life: 0.6, max: 0.6, color: [1, 0.7, 0.3], size: 1, kind: 'ring' });
    if (VC6.Story && VC6.Story.addFire) VC6.Story.addFire(x, z, 6.5, 16);
    const p = G.player, d0 = U.dist(px(), pz(), x, z);
    for (const q of G.people) {
      if (!q.alive || q.kind === 'driver') continue;
      if (U.dist(q.x, q.z, x, z) < 11) Game.applyDamagePerson(q, 90, 'boom');
    }
    for (const v of G.vehicles) {
      if (v.dead) continue;
      if (U.dist(v.x, v.z, x, z) < 9) Game.damageVehicle(v, 120, 'boom');
    }
    if (d0 < 11) Game.applyPlayerDamage(34 * (1 - d0 / 14), x, z);
    if (depth < 2) {
      // 옆 주유기로 연쇄
      for (const pr of SB.props) {
        if (pr === null) continue;
        if (pr.kind === 'pump' && !pr.down && U.dist(pr.x, pr.z, x, z) < 12) {
          pr.hp = 0;
          setTimeout(() => { if (pr.down) return; breakProp(pr, 'boom'); }, 420 + Math.random() * 260);
        }
      }
      // 주변 차량 추가 폭발은 엔진이 처리
    }
  }
  SB.gasBoom = gasBoom;

  SB.damagePropsAt = function (x, z, r, dmg, by) {
    for (const pr of SB.props) {
      if (pr.down) continue;
      if (pr.kind === 'lamp' || pr.kind === 'signal') continue;
      if (U.dist(pr.x, pr.z, x, z) < r) SB.hitProp(pr, dmg, by, pr.x, pr.z);
    }
  };

  // 총알 레이 → 소품
  SB.rayHit = function (ox, oz, dx, dz, range) {
    let best = null;
    for (const pr of SB.props) {
      if (pr.down && pr.kind !== 'hydrant') continue;
      const cx = pr.x - ox, cz = pr.z - oz;
      const b = cx * dx + cz * dz;
      if (b < 0 || b > range) continue;
      const d2 = cx * cx + cz * cz - b * b;
      const rr = (pr.r || 0.45) + 0.25;
      if (d2 > rr * rr) continue;
      const t = b - Math.sqrt(Math.max(0, rr * rr - d2));
      if (t >= 0 && (!best || t < best.t)) best = { t, prop: pr, y: (pr.y || 0) + (pr.kind === 'lamp' || pr.kind === 'signal' ? 2.2 : 0.9) };
    }
    return best;
  };

  // ---------------------------------------------------------------- 상호작용 프롬프트
  SB.promptFor = function () {
    const p = G.player;
    if (!p || p.dead || !G.started) return null;
    if (p.inCar || p.swim) return null;
    const zn = zoneAt(p.x, p.z, false);
    if (zn) {
      if (zn.kind === 'safe' && zn.inside && !inRect(p.x, p.z, zn.inside, 0.2)) return null;
      return { kind: zn.kind, id: zn.id, label: zn.label, key: 'E' };
    }
    return null;
  };

  function SV_zoneSpray(v) {
    const zn = SB.zones.find((z) => z.kind === 'spray');
    return v.x >= zn.x0 && v.x <= zn.x1 && v.z >= zn.z0 && v.z <= zn.z1;
  }

  SB.interact = function () {
    const p = G.player;
    if (!p || p.dead || !G.started) return false;
    if (p.inCar) return false; // 차 안에서의 E는 하차 (게임 기본 동작)
    if (p.swim) return false;
    const zn = zoneAt(p.x, p.z, false);
    if (!zn) return false;
    if (zn.kind === 'store') { openStore(); return true; }
    if (zn.kind === 'safe') { openSafe(); return true; }
    if (zn.kind === 'atm') { openATM(zn.id); return true; }
    if (zn.kind === 'tune') { tunePanel(); return true; }
    return false;
  };

  // ---------------------------------------------------------------- 튜닝샵 (도색 · 엔진 · 부스트 · 방탄)
  function tuneTarget() {
    const p = G.player;
    if (p.inCar) return p.inCar;
    if (p.lastCar && !p.lastCar.dead) return p.lastCar;
    // 가장 가까운 차량
    let best = null, bd = 36;
    for (const v of G.vehicles) {
      if (v.dead) continue;
      const d = U.dist2(v.x, v.z, p.x, p.z);
      if (d < bd) { bd = d; best = v; }
    }
    return best;
  }
  function tunePanel() {
    const p = G.player;
    const v = tuneTarget();
    const cash = Math.round(p.money);
    const carName = v ? (VTYPES[v.type] ? VTYPES[v.type].name : v.type) : '차량 없음';
    const tn = (v && v.tune) || { engine: 0, boost: 0, armor: 0 };
    const lv = (n) => '●'.repeat(n) + '○'.repeat(3 - n);
    const rows = v ? ''
      + '<button class="sb-row" data-tune="engine"><span>🔧 엔진 튜닝 <i>' + lv(tn.engine) + ' · 가속/최고속 ↑</i></span><em>$' + (tn.engine >= 3 ? 'MAX' : 400) + '</em></button>'
      + '<button class="sb-row" data-tune="boost"><span>🔥 부스트 <i>' + lv(tn.boost) + ' · 니트로 지속 ↑</i></span><em>$' + (tn.boost >= 3 ? 'MAX' : 300) + '</em></button>'
      + '<button class="sb-row" data-tune="armor"><span>🛡 방탄 패널 <i>' + lv(tn.armor) + ' · 차체 내구 ↑</i></span><em>$' + (tn.armor >= 3 ? 'MAX' : 500) + '</em></button>'
      : '<div class="sb-warn">가까이에 차량이 없다 — 차를 가져오거나 근처에 세워라</div>';
    const cols = SPRAY_COLORS.map((c, i) => '<button class="sb-swatch" data-tunecolor="' + i + '" style="background:' + U.css(c) + '"></button>').join('');
    openPanel('tune', '<div class="sb-head"><b>Pay \'n\' Spray · 튜닝</b><span class="sb-sub">' + carName + '</span><button class="sb-x">✕</button></div>'
      + '<div class="sb-body">' + rows
      + '<div class="sb-note">도색</div><div class="sb-colors">' + cols + '</div>'
      + '<div class="sb-note">주인공 전환은 <b>H</b> 키 · 진행은 자동 저장된다</div>'
      + '<div class="sb-foot">현금 $' + cash + '</div></div>');
  }
  function buyTune(kind) {
    const p = G.player;
    const v = tuneTarget();
    if (!v) { toast('🚗 차량이 필요하다', 'warn'); return; }
    v.tune = v.tune || { engine: 0, boost: 0, armor: 0 };
    const cost = kind === 'engine' ? 400 : kind === 'boost' ? 300 : 500;
    if (v.tune[kind] >= 3) { toast('이미 최대 단계다', 'warn'); return; }
    if (p.money < cost) { toast('💸 현금이 부족하다', 'warn'); return; }
    Game.addMoney(-cost, true);
    v.tune[kind]++;
    if (kind === 'armor') { v.maxHp = Math.round(VTYPES[v.type].hp * (1 + 0.16 * v.tune.armor)); v.hp = v.maxHp; }
    Audio.play('cash');
    toast('🔧 ' + (kind === 'engine' ? '엔진' : kind === 'boost' ? '부스트' : '방탄') + ' ' + v.tune[kind] + '단계 완료', 'good');
    burst(v.x, 1.0, v.z, 8, [0.6, 0.9, 1], 3, 0.3, 'glow', 0.4);
    tunePanel();
  }
  function tuneColor(i) {
    const v = tuneTarget();
    if (!v) return;
    const p = G.player;
    if (p.money < 120) { toast('💸 현금이 부족하다', 'warn'); return; }
    Game.addMoney(-120, true);
    v.color = SPRAY_COLORS[i % SPRAY_COLORS.length];
    v.neon = [Math.min(1, v.color[0] * 0.6 + 0.4), Math.min(1, v.color[1] * 0.6 + 0.4), Math.min(1, v.color[2] * 0.6 + 0.4)];
    Audio.play('cash');
    toast('🎨 도색 완료', 'good');
    tunePanel();
  }
  SB.tunePanel = tunePanel;
  SB.buyTune = buyTune;

  // ---------------------------------------------------------------- 도색/수리샵
  const SPRAY_COLORS = [
    [0.12, 0.85, 1.0], [1.0, 0.2, 0.62], [0.65, 1.0, 0.2], [1.0, 0.72, 0.18],
    [0.62, 0.35, 1.0], [0.95, 0.96, 1.0], [0.1, 0.1, 0.12], [1, 0.35, 0.15]
  ];
  function doSpray(v) {
    if (G.t - (S.sprayCd == null ? -999 : S.sprayCd) < 6) return;
    S.sprayCd = G.t;
    const p = G.player;
    const hadStars = p.stars;
    v.vx = 0; v.vz = 0;
    fade('도색 · 수리 중…', 2.2);
    Audio.play('splash', { vol: 0.5 });
    S.sprayPending = { carId: v.id, t: 1.9, stars: hadStars };
  }
  function applySpray() {
    const q = S.sprayPending; S.sprayPending = null;
    const v = q && G.vehicles.find((x) => x.id === q.carId);
    if (!v) return;
    v.hp = v.maxHp; v.dead = false;
    const col = SPRAY_COLORS[(S.sprayCount++) % SPRAY_COLORS.length];
    v.color = col;
    v.neon = [Math.min(1, col[0] * 0.6 + 0.4), Math.min(1, col[1] * 0.6 + 0.4), Math.min(1, col[2] * 0.6 + 0.4)];
    const p = G.player;
    p.stars = 0; p.evadeT = 0;
    // 추격 정리
    for (const cop of G.vehicles) if (cop.ai && cop.ai.kind === 'chase') { cop.ai = null; cop.siren = false; cop.retireT = 10; }
    for (const q2 of G.people) if (q2.kind === 'cop' && q2.state === 'chase') { q2.state = 'leave'; q2.leaveT = 6; q2.aggroT = 0; }
    Audio.play('cash');
    toast('🎨 도색 완료 — 수배 해제 · 차체 풀수리 · ' + (q.stars > 0 ? '★' + q.stars + ' → 0' : '새 색상'), 'good');
    burst(v.x, 1.2, v.z, 18, col, 5, 0.4, 'glow', 0.8);
  }
  SB.doSpray = doSpray;

  // ---------------------------------------------------------------- 편의점
  function openStore() {
    const p = G.player;
    const items = [
      { id: 'ramen', name: '🍜 컵라면', price: 6, hp: 26, note: '따끈한 국물' },
      { id: 'sand', name: '🥪 샌드위치', price: 12, hp: 42, note: '든든하게' },
      { id: 'energy', name: '⚡ 에너지드링크', price: 9, hp: 12, stamina: 100, note: '기력 회복' },
      { id: 'coffee', name: '☕ 아이스 커피', price: 5, hp: 10, stamina: 60, note: '카페인' },
      { id: 'chips', name: '🍟 감자칩', price: 4, hp: 14, note: '짭짤' }
    ];
    const rows = items.map((it) => '<button class="sb-row" data-buy="' + it.id + '"><span>' + it.name + '<i>' + it.note + '</i></span><em>$' + it.price + '</em></button>').join('');
    const robbed = S.storeRobbed ? '<div class="sb-warn">금고는 이미 털렸다 — 점원이 경계 중</div>' : '<div class="sb-note">점원: "어서 오세요! 뭐 드릴까요?" — 총을 꺼내면 협박해서 금고를 털 수 있다</div>';
    openPanel('store', '<div class="sb-head"><b>24시 마트</b><span class="sb-sub">오션 드라이브 · 24시간</span><button class="sb-x">✕</button></div>'
      + '<div class="sb-body">' + rows + robbed + '<div class="sb-foot">현금 $' + Math.round(p.money) + '</div></div>');
    S.storeItems = items;
  }
  function buySnack(id) {
    const p = G.player;
    const it = (S.storeItems || []).find((x) => x.id === id);
    if (!it) return;
    if (p.money < it.price) { toast('💸 현금이 부족하다', 'warn'); return; }
    Game.addMoney(-it.price, true);
    p.hp = Math.min(p.maxHp, p.hp + (it.hp || 0));
    if (it.stamina) p.stamina = Math.min(100, (p.stamina || 0) + it.stamina);
    Audio.play('cash');
    toast(it.name + ' 구매 — 체력 +' + (it.hp || 0) + (it.stamina ? ' · 기력 +' + it.stamina : ''), 'good');
    burst(px(), 1.1, pz(), 8, [0.6, 1, 0.7], 2.4, 0.3, 'glow', 0.4);
    const foot = document.querySelector('#sb-card .sb-foot');
    if (foot) foot.textContent = '현금 $' + Math.round(p.money);
  }
  function robStore() {
    if (S.storeRobbed) return;
    S.storeRobbed = true;
    const c = S.clerk;
    if (c) { c.armsUp = true; c.panicT = 0.1; c.state = 'flee'; c.panicX = c.x + 2; c.panicZ = c.z + 3; }
    const amt = U.randInt(220, 460);
    G.pickups.push({ x: -50, z: 99.4, amount: amt, life: 40, vy: 0, phase: 0 });
    Game.addWanted(2, '편의점 강도', true);
    Audio.play('star');
    toast('🔫 점원이 손을 들고 금고를 열었다 — 현금 ' + U.money(amt) + ' (수배 ★2)', 'warn');
    burst(-50, 1.2, 99.4, 12, [1, 0.85, 0.4], 3.5, 0.35, 'glow', 0.6);
  }
  SB.robStore = robStore;

  // ---------------------------------------------------------------- 세이프하우스
  // 부동산 구매 (세이프하우스 패널)
  function buyProperty(id) {
    const p = G.player;
    G.properties = G.properties || { safehouse: true, loft: false, garage: false };
    const PRICES = { loft: 2500, garage: 4000 };
    const NAMES = { loft: '피어 로프트', garage: '네온 차고' };
    if (G.properties[id]) { toast('이미 보유한 부동산이다', 'info'); return; }
    const c = PRICES[id];
    if (p.money < c) { toast('💸 현금이 부족하다 — $' + c + ' 필요', 'warn'); return; }
    Game.addMoney(-c, true);
    G.properties[id] = true;
    if (Game.saveGame) Game.saveGame();
    Audio.play('cash');
    toast('🏠 ' + NAMES[id] + ' 구매 완료 — 이제 내 세이프하우스다', 'good');
    openSafe();
  }
  SB.buyProperty = buyProperty;

  function openSafe() {
    const p = G.player;
    const times = [['morning', '🌅 아침', 0.34], ['sunset', '🌇 노을', 0.74], ['night', '🌙 밤', 0.9], ['dawn', '🌄 새벽', 0.2]];
    const tRows = times.map(([id, nm]) => '<button class="sb-chip" data-sleep="' + id + '">' + nm + '</button>').join('');
    const cloths = ['🤍 화이트', '🩷 핑크', '💠 시안', '💛 골드', '💜 퍼플', '💚 민트', '🧡 오렌지', '🖤 블랙', '❤️ 레드'];
    const cRows = cloths.map((nm, i) => '<button class="sb-chip' + ((p.clothes && p.clothes.shirt === i) ? ' on' : '') + '" data-cloth="' + i + '">' + nm + '</button>').join('');
    openPanel('safe', '<div class="sb-head"><b>🏠 세이프하우스</b><span class="sb-sub">바이스 비치 번갈로</span><button class="sb-x">✕</button></div>'
      + '<div class="sb-body"><div class="sb-label">잠자기 — 시간대 전환 + 체력/기력 회복 + 저장</div><div class="sb-chips">' + tRows + '</div>'
      + '<div class="sb-label">옷 갈아입기</div><div class="sb-chips">' + cRows + '</div>'
      + '<div class="sb-label">모자 / 스타일</div><div class="sb-chips">'
      + ['🧢 없음', '🧢 시안 캡', '🧢 핑크 캡', '🧢 골드 캡'].map((nm, i) => '<button class="sb-chip' + ((p.clothes && (p.clothes.style || 0) === i) ? ' on' : '') + '" data-hat="' + i + '">' + nm + '</button>').join('')
      + '</div>'
      + '<div class="sb-label">부동산 구매</div><div class="sb-chips">'
      + ['loft:🏚 피어 로프트:$2,500', 'garage:🏭 네온 차고:$4,000'].map((it) => {
        const [id, nm, pr] = it.split(':');
        const owned = G.properties && G.properties[id];
        return '<button class="sb-chip' + (owned ? ' on' : '') + '" data-prop="' + id + '">' + nm + (owned ? ' · 보유' : '') + (!owned ? ' ' + pr : '') + '</button>';
      }).join('')
      + '</div>'
      + '<div class="sb-btnrow"><button class="sb-btn" id="sb-save">💾 저장하기</button></div>'
      + '<div class="sb-note">현금 $' + Math.round(p.money) + ' · 체력 ' + Math.round(p.hp) + ' · 입고 있는 옷: ' + (p.clothes && p.clothes.shirt < 9 ? cloths[p.clothes.shirt].replace(/^\S+\s/, '') : '화이트') + '</div></div>');
  }
  function sleepTo(ph, label) {
    const p = G.player;
    G.phase = ph;
    p.hp = p.maxHp; p.stamina = 100; p.armor = Math.max(p.armor || 0, 25);
    saveNow();
    Audio.play('pickup');
    toast('😴 ' + label + '까지 푹 잤다 — 체력 회복 · 방탄복 25 · 저장 완료', 'good');
    closePanel();
    fade('', 0);
  }
  function saveNow() {
    try {
      localStorage.setItem('vc6_money', String(Math.round(G.player.money)));
      localStorage.setItem('vc6_clothes', JSON.stringify(G.player.clothes || { shirt: 9, style: 0 }));
      localStorage.setItem('vc6_save_phase', String(G.phase));
    } catch (e) {}
  }
  S.saveNow = saveNow;

  // ---------------------------------------------------------------- ATM / 은행
  function openATM(id) {
    const p = G.player;
    const cd = Math.max(0, (S.atmCd[id] || 0) - G.t);
    openPanel('atm', '<div class="sb-head"><b>🏦 VICE BANK ATM</b><span class="sb-sub">현금 $' + Math.round(p.money) + '</span><button class="sb-x">✕</button></div>'
      + '<div class="sb-body">'
      + '<button class="sb-row" data-act="withdraw"' + (cd > 0 ? ' disabled' : '') + '><span>💵 현금 인출 $150<i>' + (cd > 0 ? Math.ceil(cd) + '초 후 이용 가능' : '수수료 없음') + '</i></span><em>인출</em></button>'
      + '<button class="sb-row" data-act="hack"><span>💻 ATM 해킹<i>타이밍 3연속 성공 → $400~$900 (수배 ★1)</i></span><em>해킹</em></button>'
      + '<div id="sb-hack" class="sb-hack hidden"><div class="sb-hack-bar"><i id="sb-hack-cur"></i><b class="sb-hack-zone"></b></div><div class="sb-hack-info">SPACE / 화면 탭 = 정지</div></div>'
      + '<div class="sb-note">해킹 실패 시 경보가 울려 수배가 오른다.</div></div>');
    S.atmZone = id;
  }
  function atmWithdraw() {
    const id = S.atmZone;
    const p = G.player;
    if ((S.atmCd[id] || 0) > G.t) return;
    S.atmCd[id] = G.t + 25;
    Game.addMoney(150);
    Audio.play('cash');
    const el = document.querySelector('#sb-card .sb-sub');
    if (el) el.textContent = '현금 $' + Math.round(p.money);
    const row = document.querySelector('#sb-card [data-act="withdraw"]');
    if (row) { row.disabled = true; row.querySelector('i').textContent = '25초 후 이용 가능'; }
  }
  // 해킹 미니게임 (타이밍 바)
  let hack = null;
  function startHack() {
    if (hack) return;
    hack = { round: 0, pos: 0, dir: 1, speed: 0.9, zone: 0.5, live: true, t: 0 };
    const box = document.getElementById('sb-hack');
    if (box) box.classList.remove('hidden');
    S.hackRaf = requestAnimationFrame(hackTick);
  }
  function hackTick() {
    if (!hack || !hack.live) return;
    const cur = document.getElementById('sb-hack-cur');
    const zn = document.querySelector('#sb-hack .sb-hack-zone');
    if (!cur) { hack = null; return; }
    hack.pos += hack.dir * hack.speed * 0.016;
    if (hack.pos > 1) { hack.pos = 1; hack.dir = -1; }
    if (hack.pos < 0) { hack.pos = 0; hack.dir = 1; }
    cur.style.left = (hack.pos * 100).toFixed(1) + '%';
    if (zn) zn.style.left = (hack.zone * 100 - 6).toFixed(1) + '%';
    S.hackRaf = requestAnimationFrame(hackTick);
  }
  function hackStop() {
    if (!hack || !hack.live) return;
    const ok = Math.abs(hack.pos - hack.zone) < 0.075;
    if (ok) {
      hack.round++;
      Audio.play('click', { vol: 0.6 });
      if (hack.round >= 3) {
        hack.live = false;
        const amt = U.randInt(400, 900);
        Game.addMoney(amt);
        Game.addWanted(1, 'ATM 해킹', true);
        toast('💻 해킹 성공! 현금 ' + U.money(amt) + ' 확보 (수배 ★' + G.player.stars + ')', 'good');
        Audio.play('cash');
        closePanel();
        return;
      }
      hack.zone = 0.15 + Math.random() * 0.7;
      hack.speed = 0.9 + hack.round * 0.35;
    } else {
      hack.live = false;
      Game.addWanted(1, 'ATM 해킹 실패 — 경보', true);
      Audio.play('star');
      toast('🚨 해킹 실패 — 경보가 울린다! 수배 ★' + G.player.stars, 'warn');
      closePanel();
    }
  }
  SB.hackStop = hackStop;

  // ---------------------------------------------------------------- 패널 공통
  let panelEl = null, panelKind = null;
  function ensurePanel() {
    if (panelEl) return panelEl;
    panelEl = document.createElement('div');
    panelEl.id = 'sb-modal';
    panelEl.className = 'sb-modal hidden';
    panelEl.innerHTML = '<div class="sb-card" id="sb-card"></div>';
    document.body.appendChild(panelEl);
    panelEl.addEventListener('pointerdown', (e) => {
      if (e.target === panelEl) closePanel();
    });
    // 해킹 타이밍: 화면 탭으로 정지
    panelEl.addEventListener('pointerdown', (e) => {
      if (hack && hack.live && e.target.closest('#sb-hack')) { e.preventDefault(); hackStop(); }
    });
    return panelEl;
  }
  function openPanel(kind, html) {
    ensurePanel();
    panelKind = kind;
    G.uiLock = true;
    const card = document.getElementById('sb-card');
    card.innerHTML = html;
    card.className = 'sb-card sb-' + kind;
    panelEl.classList.remove('hidden');
    card.querySelectorAll('.sb-x').forEach((b) => b.addEventListener('click', (e) => { e.stopPropagation(); closePanel(); }));
    card.querySelectorAll('[data-buy]').forEach((b) => b.addEventListener('click', () => buySnack(b.dataset.buy)));
    card.querySelectorAll('[data-sleep]').forEach((b) => b.addEventListener('click', () => {
      const map = { morning: ['🌅 아침', 0.34], sunset: ['🌇 노을', 0.74], night: ['🌙 밤', 0.9], dawn: ['🌄 새벽', 0.2] };
      const m = map[b.dataset.sleep];
      sleepTo(m[1], m[0]);
    }));
    card.querySelectorAll('[data-hat]').forEach((b) => b.addEventListener('click', () => {
      const i = parseInt(b.dataset.hat, 10);
      G.player.clothes = { shirt: G.player.clothes ? G.player.clothes.shirt : 98, style: i };
      saveNow();
      card.querySelectorAll('[data-hat]').forEach((x) => x.classList.toggle('on', x === b));
      toast(i === 0 ? '🧢 모자를 벗었다' : '🧢 모자를 눌러썼다', 'good');
      Audio.play('door', { vol: 0.3 });
    }));
    card.querySelectorAll('[data-cloth]').forEach((b) => b.addEventListener('click', () => {
      const i = parseInt(b.dataset.cloth, 10);
      G.player.clothes = { shirt: i, style: G.player.clothes ? G.player.clothes.style : 0 };
      saveNow();
      card.querySelectorAll('[data-cloth]').forEach((x) => x.classList.toggle('on', x === b));
      toast('👕 옷을 갈아입었다', 'good');
      Audio.play('door', { vol: 0.3 });
    }));
    card.querySelectorAll('[data-tune]').forEach((b) => b.addEventListener('click', () => buyTune(b.dataset.tune)));
    card.querySelectorAll('[data-tunecolor]').forEach((b) => b.addEventListener('click', () => tuneColor(parseInt(b.dataset.tunecolor, 10))));
    card.querySelectorAll('[data-act]').forEach((b) => b.addEventListener('click', () => {
      if (b.dataset.act === 'withdraw') atmWithdraw();
      else if (b.dataset.act === 'hack') startHack();
    }));
    card.querySelectorAll('[data-prop]').forEach((b) => b.addEventListener('click', () => buyProperty(b.dataset.prop)));
    const sv = document.getElementById('sb-save');
    if (sv) sv.addEventListener('click', () => { saveNow(); toast('💾 저장했다', 'good'); Audio.play('pickup'); });
  }
  function closePanel() {
    if (!panelEl) return;
    panelEl.classList.add('hidden');
    panelKind = null;
    G.uiLock = false;
    if (hack) { hack.live = false; hack = null; }
  }
  SB.closePanel = closePanel;
  SB.isMenuOpen = function () { return !!panelKind || !!S.phoneOpen; };

  // 화면 페이드 (도색/수리 연출)
  function fade(text, dur) {
    let el = document.getElementById('sb-fade');
    if (!el) {
      el = document.createElement('div');
      el.id = 'sb-fade';
      el.className = 'sb-fade';
      document.getElementById('app').appendChild(el);
    }
    el.innerHTML = text ? '<b>' + text + '</b>' : '';
    el.classList.add('on');
    clearTimeout(el._t);
    el._t = setTimeout(() => el.classList.remove('on'), (dur || 1.6) * 1000);
  }
  SB.fade = fade;

  // ---------------------------------------------------------------- 스마트폰
  function clockStr() {
    const hh = (G.phase * 24) % 24;
    const h = Math.floor(hh), m = Math.floor((hh - h) * 60);
    return (h < 10 ? '0' : '') + h + ':' + (m < 10 ? '0' : '') + m;
  }
  SB.clock = clockStr;
  const WK = {
    clear: { name: '맑음', icon: '☀️' },
    cloud: { name: '구름 조금', icon: '⛅' },
    rain: { name: '비', icon: '🌧️' },
    storm: { name: '천둥번개', icon: '⛈️' }
  };
  SB.weatherInfo = function () { return WK[S.weather.kind] || WK.clear; };
  SB.rainAmount = function () { return S.weather.rain || 0; };
  SB.waypointInfo = function () { return S.waypoint; };
  SB.geyserList = function () { return S.geysers; };

  SB.openPhone = function () {
    if (!G.started || G.player.dead) return;
    ensurePanel();
    S.phoneOpen = true;
    G.uiLock = true;
    renderPhone();
    panelEl.classList.remove('hidden');
  };
  SB.closePhone = function () {
    S.phoneOpen = false;
    if (panelEl) panelEl.classList.add('hidden');
    G.uiLock = false;
  };
  SB.togglePhone = function () { if (S.phoneOpen) SB.closePhone(); else SB.openPhone(); };

  function renderPhone() {
    const p = G.player;
    const tod = Game.todInfo(G.phase);
    const w = SB.weatherInfo();
    const card = document.getElementById('sb-card');
    card.className = 'sb-card sb-phone';
    const head = '<div class="ph-top"><span>' + clockStr() + '</span><i>VICE 5G</i><b>' + tod.icon + ' ' + w.icon + '</b></div>';
    let body = '';
    if (S.phoneTab === 'home') {
      const apps = [
        ['vehicle', '🚗', '차량 소환'], ['911', '🚨', '911'], ['stock', '📈', '주식'],
        ['roulette', '🎰', '룰렛'], ['weather', '🌤', '날씨'], ['goal', '🎯', '목표']
      ];
      body = '<div class="ph-grid">' + apps.map(([k, ic, nm]) => '<button class="ph-app" data-app="' + k + '"><b>' + ic + '</b><span>' + nm + '</span></button>').join('') + '</div>'
        + '<div class="ph-widget"><div><b>' + tod.icon + ' ' + tod.name + '</b><span>' + clockStr() + ' · ' + w.name + '</span></div>'
        + '<div class="right"><b>$' + Math.round(p.money).toLocaleString() + '</b><span>' + (p.stars > 0 ? '★' + p.stars + ' 수배' : '수배 없음') + '</span></div></div>'
        + (S.waypoint ? '<div class="ph-note">🎯 목표: ' + S.waypoint.label + ' — 미니맵/GPS 안내 중 · <button class="sb-link" data-app="cleargoal">해제</button></div>' : '')
        + '<div class="ph-dock"><button class="sb-link" data-close="1">닫기</button></div>';
    } else if (S.phoneTab === 'vehicle') {
      const opts = [['sports', '🏎 스포츠카'], ['motorcycle', '🏍 오토바이'], ['armored', '🛡 장갑차'], ['sedan', '🚗 세단'], ['jetski', '🌊 제트스키(물가)'], ['heli', '🚁 헬기(헬기장)']];
      body = '<div class="ph-title">차량 소환 <button class="sb-link" data-app="home">‹ 뒤로</button></div>'
        + '<div class="sb-chips">' + opts.map(([k, nm]) => '<button class="sb-chip" data-car="' + k + '">' + nm + '</button>').join('') + '</div>'
        + '<div class="sb-note">가까운 도로에 차량이 배달됩니다. 물가/헬기장에서만 보트·헬기 호출.</div>';
    } else if (S.phoneTab === '911') {
      body = '<div class="ph-title">911 호출 <button class="sb-link" data-app="home">‹ 뒤로</button></div>'
        + '<button class="sb-row" data-call="police"><span>🚔 경찰 출동<i>가까운 도로로 순찰차가 달려옵니다</i></span><em>호출</em></button>'
        + '<button class="sb-row" data-call="ambulance"><span>🚑 구급차<i>출동해 체력을 회복해 줍니다 (무료)</i></span><em>호출</em></button>'
        + '<div class="sb-note">수배 중에 부르면 경찰이 바로 체포에 나선다.</div>';
    } else if (S.phoneTab === 'stock') {
      const st = S.stock;
      const val = st.shares * st.price;
      const sparks = st.hist.slice(-24).map((v, i, a) => {
        const max = Math.max(...a), min = Math.min(...a);
        const t = (max - min) < 0.01 ? 0.5 : (v - min) / (max - min);
        return '<i style="height:' + (12 + t * 88).toFixed(1) + '%"></i>';
      }).join('');
      body = '<div class="ph-title">주식 · VICE HOLDINGS <button class="sb-link" data-app="home">‹ 뒤로</button></div>'
        + '<div class="st-price"><b>$' + st.price.toFixed(2) + '</b><span>' + (st.shares > 0 ? st.shares + '주 · $' + val.toFixed(0) : '보유 없음') + '</span></div>'
        + '<div class="st-chart">' + sparks + '</div>'
        + '<div class="sb-chips"><button class="sb-chip" data-stock="buy">10주 매수</button><button class="sb-chip" data-stock="sell">전량 매도</button></div>'
        + '<div class="sb-note">시세는 실시간으로 오르내립니다. 현금 $' + Math.round(p.money) + '</div>';
    } else if (S.phoneTab === 'roulette') {
      const seg = ['💥 ×0', '💵 ×2', '💰 ×3', '💀 꽝', '💵 ×2', '💥 ×0'];
      body = '<div class="ph-title">럭키 룰렛 <button class="sb-link" data-app="home">‹ 뒤로</button></div>'
        + '<div class="sb-strip">' + seg.map((s, i) => '<i class="' + (S.roulette.result === i ? 'on' : '') + '">' + s + '</i>').join('') + '</div>'
        + '<div class="sb-chips"><button class="sb-chip" data-bet="100">$100</button><button class="sb-chip" data-bet="500">$500</button><button class="sb-chip" data-bet="2000">$2,000</button></div>'
        + '<div class="sb-note">돈을 걸고 돌려라 — ×3 잭팟, 꽝도 있다. 현금 $' + Math.round(p.money) + '</div>';
    } else if (S.phoneTab === 'weather') {
      body = '<div class="ph-title">날씨 · 시간 <button class="sb-link" data-app="home">‹ 뒤로</button></div>'
        + '<div class="wx"><b>' + w.icon + '</b><div><strong>' + w.name + '</strong><span>' + clockStr() + ' · ' + tod.icon + ' ' + tod.name + '</span></div></div>'
        + '<div class="sb-note">' + (S.weather.kind === 'rain' || S.weather.kind === 'storm' ? '노면이 젖어 미끄럽다. 시야가 나빠지니 감속 주행.' : '주행하기 좋은 날씨다.') + '</div>'
        + '<div class="sb-note">바이스 시티 · 해수 24°C · 파고 0.6m</div>';
    } else if (S.phoneTab === 'goal') {
      const list = SB.pois.map((q) => '<button class="sb-row" data-goal="' + q.id + '-' + Math.round(q.x) + '-' + Math.round(q.z) + '-' + q.label + '"><span>' + q.icon + ' ' + q.label + '</span><em>안내</em></button>').join('');
      body = '<div class="ph-title">빠른 목표 <button class="sb-link" data-app="home">‹ 뒤로</button></div>' + list
        + '<div class="sb-note">목표를 고르면 미니맵과 GPS 경로가 안내합니다.</div>';
    }
    card.innerHTML = head + '<div class="ph-body">' + body + '</div><div class="ph-bar"></div>';
    card.querySelectorAll('[data-app]').forEach((b) => b.addEventListener('click', () => {
      const k = b.dataset.app;
      if (k === 'cleargoal') { SB.setWaypoint(null); renderPhone(); return; }
      S.phoneTab = k;
      renderPhone();
    }));
    card.querySelectorAll('[data-close]').forEach((b) => b.addEventListener('click', () => SB.closePhone()));
    card.querySelectorAll('[data-car]').forEach((b) => b.addEventListener('click', () => { SB.callVehicle(b.dataset.car); renderPhone(); }));
    card.querySelectorAll('[data-call]').forEach((b) => b.addEventListener('click', () => { SB.call911(b.dataset.call); renderPhone(); }));
    card.querySelectorAll('[data-stock]').forEach((b) => b.addEventListener('click', () => { SB.tradeStock(b.dataset.stock); renderPhone(); }));
    card.querySelectorAll('[data-bet]').forEach((b) => b.addEventListener('click', () => { SB.spinRoulette(parseInt(b.dataset.bet, 10)); }));
    card.querySelectorAll('[data-goal]').forEach((b) => b.addEventListener('click', () => {
      const parts = b.dataset.goal.split('-');
      const label = parts.slice(3).join('-');
      SB.setWaypoint({ x: parseFloat(parts[1]), z: parseFloat(parts[2]), label });
      SB.closePhone();
    }));
  }
  SB.renderPhone = renderPhone;

  // ---------------------------------------------------------------- 차량 소환
  SB.callVehicle = function (kind) {
    const p = G.player;
    if (!p || G.t - (S.callCd || -99) < 7) { toast('📵 방금 소환했다 — 7초 후 다시', 'warn'); return; }
    S.callCd = G.t;
    const isWater = kind === 'jetski' || kind === 'speedboat';
    if (isWater) {
      const cx = Math.max(p.x, City.OCEAN_X + 3), cz = p.z + 6;
      const v = Game.makeVehicle(kind, [1, 0.55, 0.15], cx, cz, -Math.PI / 2, { tag: 'call', y: -0.2 });
      v.y = -0.2;
      toast('🌊 ' + VC6.VTYPE[kind].name + ' 호출 — 해변 물가에 배달됐다', 'good');
      spawnSplash(cx, cz);
      SB.closePhone();
      return;
    }
    if (kind === 'heli') {
      // 가까운 빈 공터(건물/물/구조물 없는 곳)를 찾아 착륙
      let spot = null;
      for (const r of [12, 18, 24, 30, 36]) {
        for (let a = 0; a < 12; a++) {
          const ang = (a / 12) * Math.PI * 2 + 0.3;
          const hx = p.x + Math.cos(ang) * r, hz = p.z + Math.sin(ang) * r;
          if (City.isWater(hx, hz) || City.inPier(hx, hz)) continue;
          if (hx < -150 || hx > 110 || hz < -150 || hz > 150) continue;
          const hit = (Game.debug && false) ? null : null;
          // 콜라이더/건물 확인
          let blocked = false;
          for (const c of City.colliders) {
            if (hx > c.x0 - 2 && hx < c.x1 + 2 && hz > c.z0 - 2 && hz < c.z1 + 2) { blocked = true; break; }
          }
          if (blocked) continue;
          spot = { x: hx, z: hz };
          break;
        }
        if (spot) break;
      }
      if (!spot) spot = { x: p.x + 14, z: p.z };
      const gy = SB.groundAt(spot.x, spot.z, 0.9);
      const v = Game.makeVehicle('heli', [0.34, 0.4, 0.52], spot.x, spot.z, 0, { tag: 'call-air', y: gy });
      v.y = gy;
      toast('🚁 헬기가 가까운 공터에 착륙했다', 'good');
      SB.closePhone();
      return;
    }
    // 가장 가까운 도로 위에 배달
    let bx = p.x, bz = p.z, bd = 1e9;
    for (const rx of City.RX) {
      const d = Math.abs(rx - p.x);
      if (d < bd) { bd = d; bx = rx; bz = p.z; }
    }
    for (const rz of City.RZ) {
      const d = Math.abs(rz - p.z);
      if (d < bd) { bd = d; bx = p.x; bz = rz; }
    }
    const col = U.choice([[1, 0.2, 0.6], [0.15, 0.85, 1], [0.6, 1, 0.3], [1, 0.75, 0.2], [0.65, 0.4, 1]]);
    const v = Game.makeVehicle(kind, col, bx + U.rand(-2, 2), bz + U.rand(-2, 2), Math.atan2(p.z - bz, p.x - bx), { tag: 'call' });
    toast('🚗 ' + VC6.VTYPE[kind].name + ' 배달 완료 — 미니맵 근처', 'good');
    Audio.play('horn', { vol: 0.5 });
    SB.closePhone();
  };

  // ---------------------------------------------------------------- 911 출동
  SB.call911 = function (kind) {
    if (G.t - (S.emergCd || -99) < 12) { toast('📵 출동 요청이 이미 접수됐다', 'warn'); return; }
    S.emergCd = G.t;
    const v = spawnDispatch(kind);
    if (!v) { toast('🚧 출동 가능한 도로를 찾지 못했다', 'warn'); return; }
    toast(kind === 'police' ? '🚔 경찰 출동 — 가까운 도로로 접근 중' : '🚑 구급차 출동 — 접근 중', 'info');
    Audio.play('horn', { vol: 0.45 });
    S.dispatch.push({ kind, v, t: 0, arrived: false, deployed: false });
    SB.closePhone();
  };

  function spawnDispatch(kind) {
    const x = px(), z = pz();
    let best = null, bd = 1e9;
    for (const rx of City.RX) {
      for (const rz of City.RZ) {
        const d = Math.hypot(rx - x, rz - z);
        if (d < 34 || d > 95) continue;
        if (d < bd) { bd = d; best = { x: rx, z: rz }; }
      }
    }
    if (!best) return null;
    const dx = x - best.x, dz = z - best.z;
    const axis = Math.abs(dx) > Math.abs(dz) ? 'x' : 'z';
    const v = Game.makeVehicle(kind === 'police' ? 'police' : 'ambulance',
      kind === 'police' ? [0.92, 0.94, 0.98] : [0.96, 0.96, 0.98],
      best.x, best.z, axis === 'x' ? Math.atan2(dz, dx) : Math.atan2(dz, dx), { tag: 'dispatch' });
    v.ai = null;
    v.dispatchInfo = { axis, tgt: axis === 'x' ? x : z, speed: kind === 'police' ? 15 : 13, stop: 12 };
    v.siren = kind === 'police';
    v.patrol = true;
    return v;
  }

  function updateDispatch(dt) {
    for (let i = S.dispatch.length - 1; i >= 0; i--) {
      const d = S.dispatch[i];
      const v = d.v;
      d.t += dt;
      if (!v || v.dead || v.removed) { S.dispatch.splice(i, 1); continue; }
      if (!d.arrived) {
        const tx = px(), tz = pz();
        const distP = U.dist(v.x, v.z, tx, tz);
        if (distP < 14) {
          d.arrived = true;
          v.vx = v.vz = 0;
          v.siren = false;
          if (d.kind === 'ambulance') deployParamedic(v);
          else deployOfficer(v);
          continue;
        }
        // 도로 축을 따라 목표 방향 접근 (건물 관통 없음)
        const info = v.dispatchInfo;
        const along = info.axis === 'x' ? (tx - v.x) : (tz - v.z);
        const dir = Math.sign(along) || 1;
        const speed = Math.min(info.speed, Math.max(4, Math.abs(along) * 0.9));
        if (info.axis === 'x') { v.vx = dir * speed; v.vz = U.damp(v.vz, 0, 4, dt); v.h = dir > 0 ? 0 : Math.PI; }
        else { v.vz = dir * speed; v.vx = U.damp(v.vx, 0, 4, dt); v.h = dir > 0 ? Math.PI / 2 : -Math.PI / 2; }
        v.x += v.vx * dt; v.z += v.vz * dt;
        // 도로 폭 안으로 고정
        if (info.axis === 'x') {
          const rz = nearestOf(City.RZ, v.z);
          v.z = U.damp(v.z, rz + (Math.abs(tz - rz) < 1 ? 0 : 2.4), 2.2, dt);
        } else {
          const rx = nearestOf(City.RX, v.x);
          v.x = U.damp(v.x, rx + (Math.abs(tx - rx) < 1 ? 0 : 2.4), 2.2, dt);
        }
        if (d.t > 22) { d.arrived = true; v.retireT = 14; }
        continue;
      }
      // 도착 후: 요원이 접근
      d.t2 = (d.t2 || 0) + dt;
      if (d.kind === 'ambulance' && d.medic && d.medic.alive) {
        const p = G.player;
        const dist = U.dist(d.medic.x, d.medic.z, p.x, p.z);
        if (dist > 2.6) movePerson(d.medic, p.x, p.z, 2.2, dt);
        else if (!d.healed) {
          d.healed = true;
          p.hp = Math.min(p.maxHp, p.hp + 55);
          if (p.armor < 40) p.armor = Math.min(100, (p.armor || 0) + 25);
          toast('🚑 구급대원이 치료했다 — 체력 +55 · 방탄복 +25', 'good');
          Audio.play('pickup');
          burst(p.x, 1.2, p.z, 12, [0.5, 1, 0.6], 2.5, 0.3, 'glow', 0.6);
        }
      }
      if (d.t2 > 18) {
        if (d.medic && d.medic.alive) { d.medic.state = 'leave'; d.medic.leaveT = 3; d.medic.despawn = true; }
        if (d.officer && d.officer.alive) { d.officer.state = 'leave'; d.officer.leaveT = 3; d.officer.despawn = true; }
        v.retireT = 4;
        S.dispatch.splice(i, 1);
      }
    }
  }
  function nearestOf(arr, v) { let b = arr[0], bd = 1e9; for (const a of arr) { const d = Math.abs(a - v); if (d < bd) { bd = d; b = a; } } return b; }
  function movePerson(q, tx, tz, sp, dt) {
    const dx = tx - q.x, dz = tz - q.z, d = Math.hypot(dx, dz) || 1;
    q.x += (dx / d) * sp * dt; q.z += (dz / d) * sp * dt;
    q.h = Math.atan2(dz, dx); q.walkPhase = (q.walkPhase || 0) + dt * sp * 2.4; q.moving = true;
    q.restT = 0.1;
  }
  function deployParamedic(v) {
    const q = Game.addPerson('citizen', v.x + 2, v.z + 1.6, { hp: 60, state: 'idle', speed: 2.2, home: { x: v.x + 2, z: v.z + 1.6 } });
    q.shirt = 6; q.role = 'medic'; q.medic = true;
    const d = S.dispatch.find((x) => x.v === v);
    if (d) d.medic = q;
    return q;
  }
  function deployOfficer(v) {
    const q = Game.addPerson('cop', v.x + 2, v.z + 1.6, { hp: 70, state: 'idle', shirt: -3, hasGun: true, dmg: 6, home: { x: v.x + 2, z: v.z + 1.6 } });
    q.shirt = -3;
    const d = S.dispatch.find((x) => x.v === v);
    if (d) d.officer = q;
    return q;
  }

  // ---------------------------------------------------------------- 주식 / 룰렛
  SB.tradeStock = function (act) {
    const st = S.stock, p = G.player;
    if (act === 'buy') {
      const cost = st.price * 10;
      if (p.money < cost) { toast('💸 현금 부족 — $' + cost.toFixed(0) + ' 필요', 'warn'); return; }
      Game.addMoney(-cost, true); st.shares += 10;
      toast('📈 10주 매수 ($' + cost.toFixed(0) + ')', 'good'); Audio.play('cash');
    } else {
      if (st.shares <= 0) { toast('보유 주식이 없다', 'warn'); return; }
      const val = st.shares * st.price;
      Game.addMoney(val, true); st.shares = 0;
      toast('📉 전량 매도 +$' + val.toFixed(0), 'good'); Audio.play('cash');
    }
  };
  SB.spinRoulette = function (bet) {
    const p = G.player;
    if (S.roulette.spinning) return;
    if (p.money < bet) { toast('💸 현금 부족', 'warn'); return; }
    Game.addMoney(-bet, true);
    S.roulette.spinning = true;
    const roll = Math.random();
    // 0: 꽝, 1/4: x2, 5: x3
    let idx = roll < 0.42 ? 2 : roll < 0.78 ? 1 : roll < 0.92 ? 5 : 0;
    let steps = 8 + U.randInt(0, 6);
    let i = 0;
    const tick = () => {
      if (!S.phoneOpen) { S.roulette.spinning = false; return; }
      const card = document.getElementById('sb-card');
      const idxNow = (i + Math.floor(Math.random() * 6)) % 6;
      S.roulette.result = idxNow;
      if (card) card.querySelectorAll('.sb-strip i').forEach((el, k) => el.classList.toggle('on', k === (idxNow + 3) % 6));
      i++;
      if (i < steps) setTimeout(tick, 60 + i * 22);
      else {
        const mult = idx === 5 ? 3 : idx === 1 ? 2 : idx === 2 ? 2 : 0;
        S.roulette.result = idx;
        S.roulette.spinning = false;
        const win = idx >= 1 && idx <= 3 ? bet * (idx === 3 ? 1 : idx === 1 ? 2 : 2) : 0;
        const gain = idx === 5 ? bet * 3 : idx === 1 ? bet * 2 : idx === 2 ? bet * 2 : 0;
        if (gain > 0) { Game.addMoney(gain, true); toast('🎰 당첨! +$' + gain, 'good'); Audio.play('cash'); }
        else { toast('🎰 꽝… -$' + bet, 'warn'); }
        renderPhone();
      }
    };
    tick();
  };

  // ---------------------------------------------------------------- 목표 설정
  SB.setWaypoint = function (wp) {
    S.waypoint = wp;
    if (!wp) { G.route = []; if (VC6.Story) toast('목표 해제', 'info'); return; }
    if (VC6.Story && VC6.Story.gpsPath) {
      const pts = VC6.Story.gpsPath(px(), pz(), wp.x, wp.z);
      G.route = pts;
    }
    toast('🎯 목표 — ' + wp.label + ' (GPS 안내)', 'info');
  };

  // ---------------------------------------------------------------- POI / 미니맵
  SB.pois = [
    { id: 'store', icon: '🛒', label: '24시 마트', x: -50, z: 98.8, color: [0.3, 1, 0.6] },
    { id: 'spray', icon: '🎨', label: "Pay 'n' Spray", x: -55, z: 104.5, color: [1, 0.35, 0.75] },
    { id: 'safe', icon: '🏠', label: '세이프하우스', x: 102, z: 42.8, color: [0.2, 0.95, 1] },
    { id: 'atm', icon: '🏦', label: 'ATM', x: -86, z: -90, color: [0.4, 0.8, 1] },
    { id: 'gas', icon: '⛽', label: '주유소', x: 31.5, z: 131, color: [1, 0.6, 0.2] },
    { id: 'pier', icon: '🚁', label: '부두 헬리패드', x: 164, z: 100, color: [0.9, 0.9, 1] },
    { id: 'boat', icon: '🚤', label: '제트스키', x: 119.2, z: 34, color: [0.2, 0.85, 1] },
    { id: 'roof', icon: '🚁', label: '옥상 헬리패드', x: 30, z: 100, color: [0.9, 0.9, 1] }
  ];

  // ---------------------------------------------------------------- 횡단보도 AI
  function updateCrossers(dt) {
    const p = G.player;
    let n = 0;
    for (const q of G.people) {
      if (!q.alive || q.kind !== 'citizen' || q.role === 'clerk') continue;
      if (q.cross) {
        n++;
        const c = q.cross;
        c.t += dt;
        const k = Math.min(1, c.t / c.dur);
        q.x = U.lerp(c.x0, c.x1, k);
        q.z = U.lerp(c.z0, c.z1, k);
        q.h = Math.atan2(c.z1 - c.z0, c.x1 - c.x0);
        q.walkPhase += dt * 8;
        q.restT = 0.12; // 게임 기본 이동 잠금
        q.moving = true;
        if (k >= 1) { q.cross = null; q.route = routeForPoint(c.i, c.j, q.x, q.z); }
        continue;
      }
      // 가끔 횡단보도 앞에서 신호를 기다린다
      if (q.waitCross) {
        n++;
        const w = q.waitCross;
        const st = City.signalState(w.ix, w.iz, w.axis === 'x' ? 'z' : 'x', G.t);
        q.restT = 0.12;
        q.moving = false;
        q.h = Math.atan2(w.z1 - w.z0, w.x1 - w.x0);
        if (st === 'g' || U.dist(q.x, q.z, p.x, p.z) > 90) {
          q.cross = Object.assign({ t: 0, dur: 3.2 }, w);
          q.waitCross = null;
        }
        continue;
      }
      if (U.dist(q.x, q.z, p.x, p.z) > 70) continue;
      q.crossT = (q.crossT == null ? 2 + Math.random() * 5 : q.crossT) - dt;
      if (q.crossT > 0) continue;
      q.crossT = 6 + Math.random() * 6;
      // 근처 교차로 모서리를 찾아 횡단 시작
      for (const it of City.intersections) {
        if (U.dist(it.x, it.z, q.x, q.z) > 12) continue;
        const dx = q.x - it.x, dz = q.z - it.z;
        const along = Math.abs(dx) > Math.abs(dz) ? 'x' : 'z';
        // 인도(모서리)에서 도로 건너편으로
        const offX = Math.sign(dx) || 1, offZ = Math.sign(dz) || 1;
        const w = along === 'z'
          ? { ix: it.ix, iz: it.iz, axis: 'z', x0: it.x + offX * 6.9, z0: it.z + offZ * 3, x1: it.x + offX * 6.9, z1: it.z - offZ * 3, i: null, j: null }
          : { ix: it.ix, iz: it.iz, axis: 'x', x0: it.x + offX * 3, z0: it.z + offZ * 6.9, x1: it.x - offX * 3, z1: it.z + offZ * 6.9, i: null, j: null };
        // 이동할 블록 인덱스
        const i = U.clamp(City.RX.indexOf(nearestOf(City.RX, q.x)) , 0, City.RX.length - 2);
        const j = U.clamp(City.RZ.indexOf(nearestOf(City.RZ, q.z)), 0, City.RZ.length - 2);
        w.i = i; w.j = j;
        q.waitCross = w;
        break;
      }
    }
    S.crossers = n;
  }
  function routeForPoint(i, j, x, z) {
    i = U.clamp(i, 0, City.RX.length - 2);
    j = U.clamp(j, 0, City.RZ.length - 2);
    const x0 = City.RX[i] + 7.5, x1 = City.RX[i + 1] - 7.5, z0 = City.RZ[j] + 7.5, z1 = City.RZ[j + 1] - 7.5;
    const W = x1 - x0, H = z1 - z0, per = 2 * (W + H);
    let d = 0;
    if (Math.abs(z - z0) < 2.2) d = U.clamp(x - x0, 0, W);
    else if (Math.abs(x - x1) < 2.2) d = W + U.clamp(z - z0, 0, H);
    else if (Math.abs(z - z1) < 2.2) d = W + H + U.clamp(x1 - x, 0, W);
    else d = 2 * W + H + U.clamp(z1 - z, 0, H);
    return { i, j, s: d / per, dir: Math.random() < 0.5 ? 1 : -1 };
  }

  // ---------------------------------------------------------------- 날씨
  function updateWeather(dt) {
    const w = S.weather;
    w.t += dt;
    if (w.t > w.next) {
      w.t = 0; w.next = U.rand(90, 180);
      const r = Math.random();
      w.kind = r < 0.55 ? 'clear' : r < 0.78 ? 'cloud' : r < 0.94 ? 'rain' : 'storm';
      if (w.kind === 'rain' || w.kind === 'storm') toast('🌧️ ' + (w.kind === 'storm' ? '천둥번개' : '비') + '가 내리기 시작했다', 'info');
    }
    const target = w.kind === 'storm' ? 1 : w.kind === 'rain' ? 0.7 : 0;
    w.rain = U.damp(w.rain || 0, target, 0.6, dt);
    G.weather = w;
  }

  // ---------------------------------------------------------------- 물보라 / 소화전 물기둥
  function spawnSplash(x, z) {
    for (let i = 0; i < 16; i++) {
      const a = Math.random() * Math.PI * 2, sp = U.rand(1, 5);
      addFx({ x, y: 0.1, z, vx: Math.cos(a) * sp, vy: U.rand(2, 6), vz: Math.sin(a) * sp, life: 0.9, max: 0.9, size: 0.5, color: [0.85, 0.96, 1], kind: 'glow', grav: 8 });
    }
    addFx({ x, z, y: 0.1, ring: true, r0: 0.5, r1: 5, life: 0.6, max: 0.6, color: [0.8, 0.95, 1], size: 1, kind: 'ring' });
  }

  function updateGeysers(dt) {
    for (let i = S.geysers.length - 1; i >= 0; i--) {
      const pr = S.geysers[i];
      pr.geyser = (pr.geyser || 0) - dt;
      if (pr.geyser <= 0 || !pr.down) { S.geysers.splice(i, 1); continue; }
      // 물기둥: 위로 솟구쳤다가 떨어지는 물줄기
      for (let k = 0; k < 2; k++) {
        if (Math.random() > dt * 26) continue;
        const sp = U.rand(6.5, 11.5);
        addFx({
          x: pr.x + U.rand(-0.16, 0.16), y: 0.3, z: pr.z + U.rand(-0.16, 0.16),
          vx: U.rand(-1.1, 1.1), vy: sp, vz: U.rand(-1.1, 1.1),
          life: 1.0, max: 1.0, size: 0.17, color: [0.55, 0.8, 1.0], kind: 'glow', grav: 15
        });
      }
      if (Math.random() < dt * 8) Audio.play('splash', { vol: 0.25 });
      // 지나는 차/사람에게 물벼락
      for (const v of G.vehicles) {
        if (v.dead) continue;
        if (U.dist(v.x, v.z, pr.x, pr.z) < 2.4 && Math.random() < dt * 4) Game.damageVehicle(v, 2, 'water');
      }
    }
  }

  // ---------------------------------------------------------------- 차량-소품 충돌
  function carHitsProps(dt) {
    const ax = px(), az = pz();
    for (const pr of SB.props) {
      if (pr.down) continue;
      if (pr.kind === 'hydrant' && pr.respawnT > 0) continue;
      if (Math.abs(pr.x - ax) > 60 || Math.abs(pr.z - az) > 60) continue;
      for (const v of G.vehicles) {
        if (v.dead) continue;
        const sp = Math.hypot(v.vx, v.vz);
        if (sp < 2.5) continue;
        const T = VTYPES[v.type];
        const reach = Math.max(T.w, T.l * 0.5) * 0.55 + (pr.r || 0.4);
        if (U.dist(v.x, v.z, pr.x, pr.z) > reach) continue;
        if ((v.y || 0) > 1.6) continue;
        const dmg = Math.min(80, sp * 3.4);
        SB.hitProp(pr, dmg, v === G.player.inCar ? 'player' : 'car', pr.x, pr.z);
        if (pr.kind === 'hydrant' || pr.kind === 'pump') Game.damageVehicle(v, 6, 'crash');
        if (v === G.player.inCar) shake(0.14);
      }
      // 플레이어가 직접 부딪히면 살짝 밀림
      if (!G.player.inCar && U.dist(G.player.x, G.player.z, pr.x, pr.z) < (pr.r || 0.4) + 0.4 && pr.kind === 'hydrant') {
        const dx = G.player.x - pr.x, dz = G.player.z - pr.z, d = Math.hypot(dx, dz) || 1;
        G.player.x += (dx / d) * 0.12; G.player.z += (dz / d) * 0.12;
      }
    }
  }
  // VTYPES 접근 (game.js의 VC6.VTYPE)
  const VTYPES = VC6.VTYPE;

  // ---------------------------------------------------------------- 메인 업데이트
  SB.update = function (dt) {
    if (!G.player) return;
    if (!S.propsBuilt) buildProps();
    if (!S.vehSpawned) { S.vehSpawned = true; spawnBoats(); spawnHelis(); }
    const p = G.player;
    // 1) 소품 피해 / 물기둥
    carHitsProps(dt);
    updateGeysers(dt);
    for (const pr of SB.props) {
      if (!pr.down) continue;
      if (pr.respawnT > 0) {
        pr.respawnT -= dt;
        if (pr.respawnT <= 0 && pr.kind !== 'bench' && pr.kind !== 'fence') {
          pr.down = false; pr.hp = pr.maxHp; pr.tilt = 0;
          if (pr.kind === 'hydrant') pr.geyser = 0;
        }
      }
      if (pr.tiltA != null && pr.tilt < 1) pr.tilt = Math.min(1, pr.tilt + dt * 3.2);
    }
    // 2) 도색샵 트리거
    if (p.inCar && !p.dead) {
      if (SV_zoneSpray(p.inCar)) doSpray(p.inCar);
    }
    if (S.sprayPending) {
      S.sprayPending.t -= dt;
      if (S.sprayPending.t <= 0) applySpray();
    }
    // 3) 편의점 강도 감지 (가게 안에서 총을 쏘면)
    if (!S.storeRobbed && p.lastShotT !== S.lastShot && G.t - p.lastShotT < 0.2) {
      S.lastShot = p.lastShotT;
      if (!p.inCar && U.dist(p.x, p.z, -50, 98.8) < 9) robStore();
    }
    // 4) 911 출동
    updateDispatch(dt);
    // 5) 주식 시세 / 날씨
    S.stock.t += dt;
    if (S.stock.t > 1.1) {
      S.stock.t = 0;
      const drift = (Math.random() - 0.47) * 4.2;
      S.stock.price = Math.max(12, S.stock.price + drift);
      S.stock.hist.push(S.stock.price);
      if (S.stock.hist.length > 48) S.stock.hist.shift();
    }
    updateWeather(dt);
    // 6) 횡단보도
    updateCrossers(dt);
    // 7) ATM 쿨다운 표시 등
    if (S.clerk && S.clerk.alive && S.clerk.armsUp && G.t - (S.clerk.armT || 0) > 14) S.clerk.armsUp = false;
    // 8) 목표 도착
    if (S.waypoint && U.dist(px(), pz(), S.waypoint.x, S.waypoint.z) < 5) {
      toast('🎯 목표 도착 — ' + S.waypoint.label, 'good');
      Audio.play('pickup');
      S.waypoint = null; G.route = [];
    }
  };

  // ---------------------------------------------------------------- 래핑
  // 도색샵 · 세이프하우스 · 마트 · 주유소 간판 (네온)
  function addSign(text, color, x, y, z, w, h, yaw) {
    City.signs.push({ text, color: U.hex(color), x, y, z, w, h, yaw });
  }
  addSign("PAY 'N' SPRAY", [1, 0.32, 0.72], -55, 6.35, 109.1, 9.4, 2.0, Math.PI / 2);
  addSign('REPAIR · COLOR', [0.25, 0.95, 1], -55, 4.5, 109.15, 7.2, 1.3, Math.PI / 2);
  addSign('SAFEHOUSE', [0.2, 0.95, 1], 98.05, 3.1, 43.7, 4.2, 1.2, Math.PI);
  addSign('24H MART', [0.3, 1, 0.65], -50, 3.35, 99.35, 7.6, 1.6, Math.PI / 2);
  addSign('GAS · FUEL', [1, 0.6, 0.2], 31.5, 6.9, 127.1, 8, 1.6, -Math.PI / 2);
  addSign('HELIPAD', [0.9, 0.95, 1], 164, 4.6, 95.4, 4.6, 1.2, -Math.PI / 2);

  const origInit = Game.initWorld;
  Game.initWorld = function () {
    origInit.apply(Game, arguments);
    try { SB.reset(); } catch (e) { console.warn('sandbox reset', e); }
  };
  const origUpdate = Game.update;
  Game.update = function (dt) {
    if (G.uiLock) return;
    origUpdate.apply(Game, arguments);
    if (!G.started || G.paused || G.uiLock) return;
    SB.update(Math.min(dt, 0.05));
  };
  const origPrompt = Game.getPrompt;
  Game.getPrompt = function () {
    const base = origPrompt.apply(Game, arguments);
    const sp = SB.promptFor();
    if (!sp) return base;
    if (!base || base.kind === 'enter' || base.kind === 'mission') return sp;
    return base;
  };
  const origCtx = Game.tryContext;
  Game.tryContext = function () {
    if (G.uiLock) return;
    if (SB.interact()) return;
    return origCtx.apply(Game, arguments);
  };

  // ---------------------------------------------------------------- 디버그/테스트 훅
  SB.debug = {
    props: () => SB.props.length,
    downProps: () => SB.props.filter((x) => x.down).length,
    hydrants: () => SB.props.filter((x) => x.kind === 'hydrant').length,
    geysers: () => S.geysers.length,
    boats: () => G.vehicles.filter((v) => v.tag && v.tag.indexOf('boat') === 0 && !v.dead).map((v) => ({ type: v.type, x: Math.round(v.x), z: Math.round(v.z) })),
    helis: () => G.vehicles.filter((v) => v.type === 'heli' && !v.dead).map((v) => ({ x: Math.round(v.x), y: Math.round(v.y), z: Math.round(v.z), tag: v.tag })),
    weather: () => ({ kind: S.weather.kind, rain: Math.round((S.weather.rain || 0) * 100) / 100 }),
    setWeather: (k) => { S.weather.kind = k; S.weather.t = 0; S.weather.next = 999; return S.weather.kind; },
    clock: () => clockStr(),
    crossers: () => S.crossers,
    spray: () => { const v = G.player.inCar || G.vehicles.find((x) => x.tag === 'call'); return v ? { stars: G.player.stars, hp: Math.round(v.hp), color: v.color } : null; },
    store: () => ({ robbed: S.storeRobbed, clerkUp: !!(S.clerk && S.clerk.armsUp), money: G.player.money }),
    hack: (good) => { const amt = good ? 650 : 0; if (good) Game.addMoney(amt, true); else Game.addWanted(1, 'ATM 해킹 실패', true); return amt; },
    call: (kind) => { if (kind === '911') SB.call911('ambulance'); else SB.callVehicle(kind); return true; },
    dispatch: () => S.dispatch.map((d) => ({ kind: d.kind, arrived: d.arrived, v: d.v ? [Math.round(d.v.x), Math.round(d.v.z)] : null })),
    phone: () => { SB.openPhone(); return !!S.phoneOpen; },
    phoneTab: (t) => { S.phoneTab = t; renderPhone(); return S.phoneTab; },
    waypoint: () => S.waypoint,
    stamina: () => Math.round(G.player.stamina),
    swim: () => !!G.player.swim,
    groundAt: (x, z, y) => SB.groundAt(x, z, y),
    propAt: (kind) => { const pr = SB.props.find((x) => x.kind === kind); return pr ? { x: pr.x, z: pr.z, down: pr.down, hp: pr.hp } : null; },
    breakProp: (kind) => { const pr = SB.props.find((x) => x.kind === kind && !x.down); if (pr) { SB.hitProp(pr, 999, 'debug'); return true; } return false; },
    structures: () => SB.structures,
    stock: () => ({ price: Math.round(S.stock.price * 100) / 100, shares: S.stock.shares }),
    pois: () => SB.pois
  };
  VC6.Sandbox = SB;
})();
