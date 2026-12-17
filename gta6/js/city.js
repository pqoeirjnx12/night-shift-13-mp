/* 바이스 6 : 레오니다 — 도시(레오니다/바이스 시티) 레이아웃 데이터 */
(function () {
  const VC6 = window.VC6;
  const U = VC6.U;
  const City = (VC6.City = {});

  const RX = [-150, -110, -70, -30, 10, 50, 90];
  const RZ = [-120, -80, -40, 0, 40, 80, 120];
  City.RX = RX;
  City.RZ = RZ;
  City.ROAD_HALF = 6;
  City.SW = 3; // 인도 폭
  City.SAND_X0 = 96;
  City.OCEAN_X = 114;
  City.SPAWN = { x: 97.4, z: 16.5, h: Math.PI / 2 };
  // ---- 신규 구역: 공항 / 늪지대 ----
  City.AIRPORT = { x0: -232, x1: -118, z0: 118, z1: 228, runway: { x: -176, hw: 11, z0: 126, z1: 218 }, apron: { x0: -158, x1: -122, z0: 126, z1: 158 } };
  City.SWAMP = { x0: -112, x1: 44, z0: -230, z1: -148 };
  City.PIER = { x0: 112, x1: 192, z0: 96, z1: 104, deckY: 0.55 };
  City.HARBOR = { x0: -156, x1: 60, z0: 126, z1: 178 };
  City.PARK = { i: 4, j: 2 };
  City.DELIVER = { x: -20, z: 133, r: 7 };
  City.CLUB = { x: 31, z: 51.5 };

  function lot(i, j) {
    return { x0: RX[i] + 9, x1: RX[i + 1] - 9, z0: RZ[j] + 9, z1: RZ[j + 1] - 9 };
  }
  function outer(i, j) {
    return { x0: RX[i] + 6, x1: RX[i + 1] - 6, z0: RZ[j] + 6, z1: RZ[j + 1] - 6 };
  }
  City.lot = lot;
  City.outer = outer;

  const buildings = (City.buildings = []);
  const colliders = (City.colliders = []);
  const signs = (City.signs = []);
  const palms = (City.palms = []);
  const lamps = (City.lamps = []);
  const containers = (City.containers = []);
  const huts = (City.huts = []);
  const umbrellas = (City.umbrellas = []);
  const benches = (City.benches = []);
  const parkPalms = [];
  City.parkPalms = parkPalms;

  function addCollider(x0, x1, z0, z1, tag, h) {
    const c = { x0, x1, z0, z1, tag: tag || '' };
    if (h != null) c.h = h;
    colliders.push(c);
    return c;
  }
  function addSign(text, color, x, y, z, w, h, yaw) {
    signs.push({ text, color: U.hex(color), x, y, z, w, h, yaw });
  }
  function signOnWall(b, side, text, color, y, w, h, shift) {
    const d = 0.28;
    let x, z, yaw, rx = 0, rz = 0;
    if (side === 'e') { x = b.x1 + d; z = (b.z0 + b.z1) / 2; yaw = 0; rz = 1; }
    else if (side === 'w') { x = b.x0 - d; z = (b.z0 + b.z1) / 2; yaw = Math.PI; rz = -1; }
    else if (side === 'n') { z = b.z0 - d; x = (b.x0 + b.x1) / 2; yaw = -Math.PI / 2; rx = -1; }
    else { z = b.z1 + d; x = (b.x0 + b.x1) / 2; yaw = Math.PI / 2; rx = 1; }
    if (shift) { x += rx * shift; z += rz * shift; }
    addSign(text, color, x, y, z, w, h, yaw);
  }
  function addBuilding(b) {
    b.id = buildings.length;
    buildings.push(b);
    addCollider(b.x0, b.x1, b.z0, b.z1, b.kind, b.h);
    return b;
  }

  function tower(l, name, h, color, accent, signSides) {
    const cx = (l.x0 + l.x1) / 2, cz = (l.z0 + l.z1) / 2;
    const hw = 7, hd = 7;
    const b = addBuilding({
      kind: 'tower', name, x0: cx - hw, x1: cx + hw, z0: cz - hd, z1: cz + hd, h,
      base: U.hex(color), accent: U.hex(accent), tiers: [], roofH: 5
    });
    b.tiers.push({ x0: cx - hw + 2, x1: cx + hw - 2, z0: cz - hd + 2, z1: cz + hd - 2, y0: h, y1: h + 6 });
    b.tiers.push({ x0: cx - 2, x1: cx + 2, z0: cz - 2, z1: cz + 2, y0: h + 6, y1: h + 13 });
    for (const s of signSides || ['e', 'w']) {
      signOnWall(b, s, name, accent, h - 4.2, 11.6, 2.2 + (name.length > 9 ? 0.3 : 0), 0);
    }
    return b;
  }

  // 호텔/아파트: 로트 가득(22×14), 앞 광장 여유
  function hotel(l, name, h, color, accent, opts) {
    opts = opts || {};
    const depth = opts.depth || 14;
    const zc = (l.z0 + l.z1) / 2 + (opts.zShift || 0);
    const b = addBuilding({
      kind: opts.kind || 'hotel', name, x0: l.x0, x1: l.x1, z0: zc - depth / 2, z1: zc + depth / 2, h,
      base: U.hex(color), accent: U.hex(accent), tiers: [], roofH: 0, artDeco: true
    });
    b.tiers.push({ x0: l.x0 + 4, x1: l.x1 - 4, z0: zc - depth / 2 + 3, z1: zc + depth / 2 - 3, y0: h, y1: h + 2.6 });
    const sides = opts.sides || ['e', 'w'];
    for (const s of sides) {
      const fw = (s === 'e' || s === 'w') ? depth : 22;
      signOnWall(b, s, name, accent, h - 2.4, Math.min(fw * 0.86, 16), 2.1, 0);
    }
    if (opts.extra) {
      for (const ex of opts.extra) {
        const fw = (ex.side === 'e' || ex.side === 'w') ? depth : 22;
        signOnWall(b, ex.side, ex.text, ex.color || accent, ex.y != null ? ex.y : 5, ex.w || Math.min(fw * 0.6, 9), ex.h || 1.4, ex.shift || 0);
      }
    }
    return b;
  }

  function smallPair(l, a, bdef) {
    const mid = (l.x0 + l.x1) / 2;
    const gap = 1.2;
    const z0 = l.z0 + 2, z1 = l.z1 - 2;
    for (const [x0, x1, def] of [[l.x0, mid - gap / 2, a], [mid + gap / 2, l.x1, bdef]]) {
      const b = addBuilding({
        kind: 'shop', name: def.name, x0, x1, z0, z1, h: def.h,
        base: U.hex(def.color), accent: U.hex(def.accent), tiers: [], roofH: 0
      });
      if (def.signs) {
        for (const s of def.signs) signOnWall(b, s, def.name, def.accent, def.h - 2.0, 9.4, 1.8, 0);
      }
    }
  }

  function warehouse(l, name, h, color, accent, sides) {
    const z0 = l.z0 + 2, z1 = l.z1 - 4;
    const b = addBuilding({
      kind: 'warehouse', name, x0: l.x0, x1: l.x1, z0, z1, h,
      base: U.hex(color), accent: U.hex(accent), tiers: [], roofH: 0
    });
    for (const s of sides || ['n']) signOnWall(b, s, name, accent, h - 2.2, 12, 2.0, 0);
    return b;
  }

  // ============ 36개 블록 배치 ============
  const C = {
    white: '#e7e3da', cream: '#f0e2c4', mint: '#9edcc6', peach: '#f5b48e', pinkPastel: '#f29cb4',
    lavender: '#b8a8e8', sky: '#9dcbe8', coral: '#f08a6e', teal: '#7fd6d0', yellowPastel: '#f2dc94',
    glassA: '#1b2440', glassB: '#202a4d', glassC: '#2a2350', glassD: '#182a3a', concrete: '#8d8f99',
    neonPink: '#ff2e97', neonCyan: '#19e3ff', neonPurple: '#b14bff', neonOrange: '#ff7a2e',
    neonYellow: '#ffe14a', neonGreen: '#4fffc1', neonRed: '#ff3b4b', neonBlue: '#3a8bff'
  };

  // j=0 (북쪽)
  tower(lot(0, 0), 'LEONIDA TOWER', 96, C.glassA, C.neonCyan, ['e', 'w', 's']);
  tower(lot(1, 0), 'VICE BANK', 80, C.glassB, C.neonGreen, ['e', 'w']);
  tower(lot(2, 0), 'AERO', 66, C.glassC, C.neonPink, ['e', 'w']);
  tower(lot(3, 0), 'NEXUS', 48, C.glassD, C.neonPink, ['e', 'w']);
  smallPair(lot(4, 0), { name: 'STARLITE DINER', h: 12, color: C.cream, accent: C.neonPink, signs: ['e', 'w'] },
    { name: 'ARCADE', h: 10, color: C.lavender, accent: C.neonCyan, signs: ['e', 'w'] });
  hotel(lot(5, 0), 'OCEAN VIEW', 28, C.white, C.neonPink, { sides: ['e', 'w'], extra: [{ side: 'e', text: 'HOTEL', y: 5, color: C.neonCyan }] });

  // j=1
  tower(lot(0, 1), 'MERIDIAN', 86, C.glassA, C.neonPurple, ['e', 'w']);
  tower(lot(1, 1), 'LEONIDA LIFE', 72, C.glassC, C.neonCyan, ['e', 'w']);
  tower(lot(2, 1), 'SOLARIS', 60, C.glassB, C.neonOrange, ['e', 'w']);
  tower(lot(3, 1), 'PIXEL PLAZA', 40, C.glassD, C.neonGreen, ['e', 'w']);
  hotel(lot(4, 1), 'MALIBU MOTEL', 14, C.pinkPastel, C.neonOrange, { sides: ['e', 'w'], extra: [{ side: 'e', text: 'VACANCY', y: 5, color: C.neonYellow, w: 6 }] });
  hotel(lot(5, 1), 'THE COLONY', 26, C.mint, C.neonCyan, { sides: ['e', 'w'] });

  // j=2
  smallPair(lot(0, 2), { name: 'SUNSET GARAGE', h: 10, color: C.concrete, accent: C.neonOrange, signs: ['e', 'w'] },
    { name: 'VINYL', h: 9, color: C.lavender, accent: C.neonPurple, signs: ['e', 'w'] });
  hotel(lot(1, 2), 'VICE MALL', 18, C.peach, C.neonPink, { depth: 16, sides: ['e', 'w'] });
  hotel(lot(2, 2), 'LEONIDA MALL', 16, C.sky, C.neonCyan, { depth: 16, sides: ['e', 'w'] });
  hotel(lot(3, 2), 'PALM COURT', 30, C.white, C.neonGreen, { sides: ['e', 'w'] });
  // (4,2) = 팜 파크 (건물 없음)
  hotel(lot(5, 2), 'BEACH TOWER', 32, C.sky, C.neonCyan, { sides: ['e', 'w'] });

  // j=3
  smallPair(lot(0, 3), { name: 'TATTOO', h: 10, color: C.coral, accent: C.neonPink, signs: ['e', 'w'] },
    { name: 'LIQUOR', h: 12, color: C.teal, accent: C.neonGreen, signs: ['e', 'w'] });
  hotel(lot(1, 3), 'HOTEL MIRAMAR', 22, C.peach, C.neonPink, { sides: ['e', 'w'] });
  hotel(lot(2, 3), 'CLUB ECHELON', 16, C.glassC, C.neonPurple, { sides: ['e', 'w'] });
  // (3,3) = 경찰서 (아래에서 직접 생성)
  hotel(lot(4, 3), 'STARDUST', 20, C.cream, C.neonYellow, { sides: ['e', 'w'] });
  const FLAMINGO = hotel(lot(5, 3), 'FLAMINGO', 26, C.white, C.neonPink, { sides: ['e', 'w'], extra: [{ side: 'e', text: 'HOTEL', y: 5, color: C.neonCyan }, { side: 's', text: 'VACANCY', y: 4.5, color: C.neonYellow, w: 5.5 }] });

  // j=4
  smallPair(lot(0, 4), { name: 'SURF SHOP', h: 11, color: C.teal, accent: C.neonCyan, signs: ['e', 'w'] },
    { name: 'PIZZA', h: 9, color: C.coral, accent: C.neonYellow, signs: ['e', 'w'] });
  hotel(lot(1, 4), 'NEON ARMS', 20, C.lavender, C.neonPurple, { sides: ['e', 'w'] });
  hotel(lot(2, 4), 'CORAL APTS', 24, C.pinkPastel, C.neonPink, { sides: ['e', 'w'] });
  hotel(lot(3, 4), 'VICE CLUB', 15, C.glassC, C.neonPink, { sides: ['e', 'w'], extra: [{ side: 'e', text: 'LIVE MUSIC', y: 5, color: C.neonCyan, w: 9 }] });
  // (4,4) = NEON PALMS 클럽 (아래에서 직접 생성)
  hotel(lot(5, 4), 'CARLYLE', 24, C.mint, C.neonPink, { sides: ['e', 'w'] });

  // j=5
  warehouse(lot(0, 5), 'PORT DEPOT', 11, C.concrete, C.neonOrange, ['n', 's']);
  warehouse(lot(1, 5), 'DOCK 9', 9, '#6f7a86', C.neonCyan, ['n']);
  // (2,5) = 주차장 + 24H 숍 (아래에서 직접 생성)
  hotel(lot(3, 5), 'SUNSET ARMS', 26, C.peach, C.neonOrange, { sides: ['e', 'w'] });
  hotel(lot(4, 5), 'MALIBU BEACH', 18, C.teal, C.neonCyan, { sides: ['e', 'w'] });
  hotel(lot(5, 5), 'PALMS', 22, C.white, C.neonPink, { sides: ['e', 'w'] });

  // ============ 경찰서 (i=3, j=3) ============
  (function () {
    const l = lot(3, 3); // x -21..1, z 9..31
    const b = addBuilding({
      kind: 'police', name: 'VCPD', x0: l.x0, x1: l.x1, z0: l.z0 + 6, z1: l.z1, h: 16,
      base: U.hex('#c9d4e6'), accent: U.hex(C.neonBlue), tiers: [], roofH: 0, artDeco: true
    });
    b.tiers.push({ x0: b.x0 + 3, x1: b.x1 - 3, z0: b.z0 + 3, z1: b.z1 - 3, y0: 16, y1: 18.6 });
    signOnWall(b, 'n', 'VCPD', C.neonBlue, 12, 13, 2.6, 0);
    signOnWall(b, 'w', 'POLICE', C.neonBlue, 12, 10, 1.9, 0);
    signOnWall(b, 'e', 'POLICE', C.neonBlue, 12, 10, 1.9, 0);
    City.POLICE = { x: 0, z: 22, front: { x: -10, z: 12 } };
    // 경찰서 앞 주차 차량(동적 배치용 좌표는 아래 parked)
  })();

  // ============ NEON PALMS 클럽 (i=4, j=4) ============
  (function () {
    const l = lot(4, 4); // x 19..41, z 49..71
    const b = addBuilding({
      kind: 'club', name: 'NEON PALMS', x0: l.x0, x1: l.x1 - 5, z0: l.z0 + 6, z1: l.z1, h: 11,
      base: U.hex('#3a1a55'), accent: U.hex(C.neonPink), tiers: [], roofH: 0, artDeco: true
    });
    b.tiers.push({ x0: b.x0 + 3, x1: b.x1 - 3, z0: b.z0 + 3, z1: b.z1 - 3, y0: 11, y1: 13 });
    signOnWall(b, 'n', 'NEON PALMS', C.neonPink, 8.6, 18, 2.6, 0);
    signOnWall(b, 'n', '★ CLUB ★', C.neonCyan, 4.6, 7, 1.3, 0);
    signOnWall(b, 'w', 'CLUB', C.neonCyan, 7.5, 7, 1.6, 0);
    signOnWall(b, 'e', 'NEON', C.neonPink, 7.5, 6, 1.6, 0);
    City.CLUB_BUILDING = b;
  })();

  // ============ 주차장 + 24H 숍 (i=2, j=5) ============
  (function () {
    const l = lot(2, 5); // x -61..-39, z 89..111
    const b = addBuilding({
      kind: 'shop', name: '24H', x0: l.x0, x1: l.x1, z0: l.z0, z1: l.z0 + 8, h: 8,
      base: U.hex(C.mint), accent: U.hex(C.neonGreen), tiers: [], roofH: 0
    });
    signOnWall(b, 's', '24H MART', C.neonGreen, 5.6, 12, 1.8, 0);
    signOnWall(b, 'n', '24H', C.neonPink, 5.6, 7, 1.8, 0);
    City.PARKING_LOT = { x0: l.x0, x1: l.x1, z0: l.z0 + 10, z1: l.z1 };
  })();

  // ============ 스탠드얼론 네온 사인 ============
  addSign('VICE BEACH', C.neonPink, 98.6, 6.4, 8, 15, 2.8, Math.PI);
  addSign('OCEAN DRIVE', C.neonCyan, 98.9, 4.4, -26, 11, 1.6, Math.PI);
  addSign('VICE PIER', C.neonCyan, 118, 5.9, 100, 12, 2.2, Math.PI);
  addSign('PORT LEONIDA', C.neonOrange, -20, 7.2, 127.6, 20, 2.8, -Math.PI / 2);

  // ============ 항구: 창고/컨테이너/크레인 ============
  addBuilding({ kind: 'harbor', name: 'PORT WAREHOUSE A', x0: -146, x1: -106, z0: 142, z1: 162, h: 13, base: U.hex('#5f6b78'), accent: U.hex(C.neonOrange), tiers: [], roofH: 0 });
  signOnWall({ x0: -146, x1: -106, z0: 142, z1: 162, h: 13 }, 'n', 'PORT LEONIDA', C.neonOrange, 10, 16, 2.2, 0);
  addBuilding({ kind: 'harbor', name: 'PORT WAREHOUSE B', x0: -96, x1: -56, z0: 144, z1: 164, h: 11, base: U.hex('#66727e'), accent: U.hex(C.neonCyan), tiers: [], roofH: 0 });
  signOnWall({ x0: -96, x1: -56, z0: 144, z1: 164, h: 11 }, 'n', 'DOCK 9', C.neonCyan, 8.4, 12, 2.0, 0);

  (function harborProps() {
    const cols = [C.neonRed, '#1e9fd6', C.neonYellow, '#2fae7a', C.neonPurple, C.neonOrange, '#e8e8e8'];
    const r = U.rng(7711);
    const stacks = [];
    for (const bx of [10, 33]) {
      for (let cx = 0; cx < 3; cx++) {
        for (let cz = 0; cz < 5; cz++) {
          const x = bx + 3 + cx * 7.2, z = 135 + cz * 6.6;
          const stackN = r() < 0.35 ? 2 : 1;
          for (let s = 0; s < stackN; s++) {
            stacks.push({ x, z, y: 1.35 + s * 2.7, w: 6.2, d: 2.6, h: 2.6, color: U.hex(cols[Math.floor(r() * cols.length)]) });
          }
          if (stackN > 0) addCollider(x - 3.15, x + 3.15, z - 1.4, z + 1.4, 'container');
        }
      }
    }
    City.containerStacks = stacks;
    // 크레인 (시각용)
    City.crane = { x: 4, z: 168, h: 42, jib: 30 };
    addCollider(0.5, 7.5, 164.5, 171.5, 'crane');
  })();

  // ============ 팜 파크 (i=4, j=2) ============
  (function park() {
    const l = lot(4, 2); // x 19..41, z -31..-9
    City.parkRect = { x0: l.x0, x1: l.x1, z0: l.z0, z1: l.z1 };
    const cx = (l.x0 + l.x1) / 2, cz = (l.z0 + l.z1) / 2;
    City.fountain = { x: cx, z: cz };
    addCollider(cx - 1.8, cx + 1.8, cz - 1.8, cz + 1.8, 'fountain');
    for (let k = 0; k < 10; k++) {
      const a = (k / 10) * Math.PI * 2 + 0.3;
      parkPalms.push({ x: cx + Math.cos(a) * 8.6, z: cz + Math.sin(a) * 8.6, h: 7.5 + (k % 3) * 1.1, phase: k * 1.3 });
    }
    for (let k = 0; k < 4; k++) {
      const a = k * Math.PI / 2 + 0.8;
      benches.push({ x: cx + Math.cos(a) * 5.5, z: cz + Math.sin(a) * 5.5, yaw: -a + Math.PI / 2 });
    }
  })();

  // ============ 해변: 구조대 부스/파라솔 ============
  (function beachProps() {
    const hx = 107.2;
    for (const [z, color] of [[-58, C.neonPink], [-14, C.neonCyan], [34, C.neonYellow], [76, C.neonGreen]]) {
      huts.push({ x: hx, z, color: U.hex(color) });
      addCollider(hx - 1.5, hx + 1.5, z - 1.5, z + 1.5, 'hut');
    }
    const r = U.rng(4242);
    const ucols = [C.neonRed, C.neonYellow, C.neonCyan, C.neonPink, C.neonOrange, C.neonPurple, C.neonGreen];
    let tries = 0;
    while (umbrellas.length < 16 && tries++ < 200) {
      const x = 99 + r() * 12, z = -115 + r() * 255;
      if (Math.abs(z - 62) < 8) continue; // 현금 수송차 미션 자리 비움
      if (z > 90 && z < 110) continue; // 부두 입구
      let bad = false;
      for (const h of huts) if (Math.abs(h.z - z) < 4 && Math.abs(h.x - x) < 3) bad = true;
      for (const u of umbrellas) if (Math.hypot(u.x - x, u.z - z) < 7) bad = true;
      if (bad) continue;
      umbrellas.push({ x, z, color: U.hex(ucols[Math.floor(r() * ucols.length)]), phase: r() * 6 });
    }
  })();

  // ============ 교통 신호등 교차로 ============
  City.intersections = [];
  for (let ix = 0; ix < RX.length; ix++) {
    for (let iz = 0; iz < RZ.length; iz++) {
      City.intersections.push({ ix, iz, x: RX[ix], z: RZ[iz], off: ((ix * 5 + iz * 11) % 7) * 0.5 });
    }
  }
  const SIGNAL_CYCLE = 18;
  City.signalState = function (ix, iz, axis, t) {
    const tc = (t + ((ix * 5 + iz * 11) % 7) * 0.5) % SIGNAL_CYCLE;
    if (axis === 'z') {
      if (tc < 8) return 'g';
      if (tc < 9.5) return 'y';
      return 'r';
    }
    if (tc < 9.5) return 'r';
    if (tc < 16.5) return 'g';
    return 'y';
  };

  // ============ 야자수 / 가로등 ============
  (function vegetation() {
    const r = U.rng(20261216);
    // 해변 야자수 두 줄
    for (let z = -128; z <= 150; z += 11) {
      for (const [baseX, off] of [[100.6, 0], [109.6, 5.5]]) {
        const x = baseX + (r() - 0.5) * 2.2;
        const zz = z + off + (r() - 0.5) * 3;
        if (zz < -130 || zz > 152) continue;
        if (zz > 91 && zz < 109) continue; // 피어
        if (Math.abs(zz - 62) < 7) continue; // 수송차 미션 구역
        let bad = false;
        for (const h of huts) if (Math.hypot(h.x - x, h.z - zz) < 4.5) bad = true;
        if (Math.hypot(x - City.SPAWN.x, zz - City.SPAWN.z) < 4) continue;
        if (!bad) palms.push({ x, z: zz, h: 6.5 + r() * 3.5, phase: r() * 6.3 });
      }
    }
    // 오션 드라이브 인도 야자수
    for (let z = -112; z <= 114; z += 16) {
      for (const x of [82.4, 57.6]) {
        const zz = z + (x < 70 ? 7 : 0);
        let bad = Math.abs(zz - 21) < 3.2 || Math.abs(zz - 30) < 3 || Math.abs(zz - 62) < 3;
        if (!bad) palms.push({ x, z: zz, h: 6.5 + r() * 2.5, phase: r() * 6.3 });
      }
    }
    // 부두 입구 야자수
    palms.push({ x: 111.5, z: 92.5, h: 8, phase: 1 });
    palms.push({ x: 111.5, z: 107.5, h: 8, phase: 2 });
    // 다른 도로변 몇 그루
    for (let k = 0; k < 26; k++) {
      const ix = 1 + Math.floor(r() * 5), iz = Math.floor(r() * 6);
      const o = outer(ix, iz);
      const side = Math.floor(r() * 4);
      let x, z;
      if (side === 0) { x = U.lerp(o.x0 + 2, o.x1 - 2, r()); z = o.z0 + 1.2; }
      else if (side === 1) { x = U.lerp(o.x0 + 2, o.x1 - 2, r()); z = o.z1 - 1.2; }
      else if (side === 2) { x = o.x0 + 1.2; z = U.lerp(o.z0 + 2, o.z1 - 2, r()); }
      else { x = o.x1 - 1.2; z = U.lerp(o.z0 + 2, o.z1 - 2, r()); }
      if (Math.hypot(x - City.SPAWN.x, z - City.SPAWN.z) < 6) continue;
      if (x > 54 && x < 86 && z > -40 && z < 120) continue; // 오션 드라이브 이미 처리
      if (Math.hypot(x - City.CLUB.x, z - City.CLUB.z) < 5) continue;
      palms.push({ x, z, h: 6 + r() * 2.5, phase: r() * 6.3 });
    }
  })();

  (function streetLamps() {
    const r = U.rng(991);
    for (let vi = 0; vi < RX.length; vi++) {
      const rx = RX[vi];
      for (let z = -110, k = 0; z <= 110; z += 22, k++) {
        let nearX = false;
        for (const rz of RZ) if (Math.abs(z - rz) < 9) nearX = true;
        if (nearX) continue;
        const side = (k + vi) % 2 === 0 ? 1 : -1;
        const x = rx + side * 6.8;
        if (x > 83 && x < 97) continue; // 해변 쪽 중복 생략
        lamps.push({ x, z, side: -side, y: 6.6, bx: x - side * 1.5, bz: z, by: 6.45 });
      }
    }
    for (let hi = 0; hi < RZ.length; hi++) {
      const rz = RZ[hi];
      for (let x = -142, k = 0; x <= 82; x += 22, k++) {
        let nearZ = false;
        for (const rx of RX) if (Math.abs(x - rx) < 9) nearZ = true;
        if (nearZ) continue;
        const side = (k + hi) % 2 === 0 ? 1 : -1;
        lamps.push({ x, z: rz + side * 6.8, side: 0, y: 6.6, dirZ: -side, bz: rz + side * 6.8 - side * 1.5, bx: x, by: 6.45 });
      }
    }
    // 오션 드라이브 (x=90) 해변 쪽 가로등
    for (let z = -110; z <= 110; z += 22) {
      let near = false;
      for (const rz of RZ) if (Math.abs(z - rz) < 9) near = true;
      if (near) continue;
      lamps.push({ x: 96.8, z, side: -1, y: 6.6, bx: 95.3, bz: z, by: 6.45 });
    }
    // 부두 가로등
    for (let x = 122; x <= 184; x += 12) {
      lamps.push({ x, z: 97, y: 4.6, deck: true, bx: x, bz: 97, by: City.PIER.deckY + 4.45 });
      lamps.push({ x, z: 103, y: 4.6, deck: true, bx: x, bz: 103, by: City.PIER.deckY + 4.45 });
    }
    // 항구
    for (let x = -140; x <= 40; x += 30) {
      lamps.push({ x, z: 131, y: 8, bx: x, bz: 131, by: 7.85 });
    }
  })();

  // ============ 부두(피어) 요소 ============
  City.pierPavilion = { x0: 178, x1: 192, z0: 97, z1: 103, h: 6 };
  addCollider(178, 191, 97, 103, 'pier');
  addCollider(96.9, 98.1, 0.2, 15.8, 'sign'); // VICE BEACH 사인 기둥(통과 불가 영역은 얇게)
  // 사인 기둥이 도로변을 막지 않도록 collider 제거 (시각용 기둥만)
  colliders.pop();

  // ============ 미션 마커 ============
  City.missions = [
    { id: 'm1', type: 'deliver', name: '스포츠카 탈취 배달', desc: 'FLAMINGO 호텔 앞 핑크 스포츠카를 항구까지 배달', reward: 800, x: 82.5, z: 30, color: [1, 0.86, 0.2] },
    { id: 'm2', type: 'club', name: '클럽 보스 소탕', desc: 'NEON PALMS 갱단 4명을 모두 소탕', reward: 1200, x: 31, z: 51.5, color: [1, 0.86, 0.2] },
    { id: 'm3', type: 'van', name: '현금 수송차 털기', desc: '해변의 현금 수송차를 파괴해 현금 확보', reward: 1500, x: 103, z: 62, color: [1, 0.86, 0.2] }
  ];

  // ============ 주차된 차량(초기 스폰) ============
  City.parked = [
    { type: 'sports', color: [0.1, 0.85, 1.0], x: 97.2, z: 21.2, h: Math.PI / 2, tag: 'spawn' }, // 스폰 앞(해변 방향)
    { type: 'muscle', color: [1.0, 0.82, 0.15], x: 85.4, z: 11, h: Math.PI / 2 },
    { type: 'sports', color: [1.0, 0.2, 0.6], x: 85.4, z: 58, h: Math.PI / 2 },
    { type: 'motorcycle', color: [0.95, 0.3, 0.1], x: 94.4, z: 51, h: 0 },
    { type: 'muscle', color: [0.6, 0.25, 1.0], x: 44.6, z: -20, h: -Math.PI / 2 }, // x=50 도로 서쪽 가장자리
    { type: 'sedan', color: [0.1, 0.9, 0.7], x: 44.6, z: 20, h: Math.PI / 2 },
    { type: 'police', color: [0.92, 0.94, 0.98], x: -22, z: 4.4, h: 0, tag: 'police' }, // 경찰서 앞 도로
    { type: 'sports', color: [0.65, 1.0, 0.2], x: -46, z: 104, h: 0 }, // 24H 주차장
    { type: 'muscle', color: [1.0, 0.35, 0.15], x: -44.5, z: 106.5, h: 0 },
    { type: 'sedan', color: [0.95, 0.95, 0.95], x: -14, z: 4.4, h: Math.PI },
    // ---- 레오니다 국제공항 ----
    { type: 'plane', color: [0.95, 0.96, 1.0], x: -140, z: 140, h: 0, tag: 'plane' },
    { type: 'heli', color: [0.25, 0.3, 0.38], x: -126, z: 168, h: Math.PI / 2, tag: 'heli' },
    { type: 'sports', color: [0.95, 0.35, 0.2], x: -160, z: 152, h: Math.PI / 2 },
    { type: 'van', color: [0.6, 0.62, 0.68], x: -120, z: 132, h: 0 },
    { type: 'van', color: [0.55, 0.6, 0.66], x: -130, z: 4.4, h: 0 },
    { type: 'motorcycle', color: [0.2, 0.9, 0.9], x: 47.6, z: 57, h: Math.PI / 2 }
  ];

  // ============ 구역 이름 / 물/부두 판정 ============
  City.inPier = function (x, z) {
    const p = City.PIER;
    return x >= p.x0 && x <= p.x1 && z >= p.z0 && z <= p.z1;
  };
  City.inHarbor = function (x, z) {
    const h = City.HARBOR;
    return x >= h.x0 && x <= h.x1 && z >= h.z0 && z <= h.z1;
  };
  City.isWater = function (x, z) {
    if (window.VC6 && window.VC6.Interior && window.VC6.Interior.isInside && window.VC6.Interior.isInside()) return false;
    return x > City.OCEAN_X && !City.inPier(x, z);
  };
  City.zoneAt = function (x, z) {
    if (window.VC6 && window.VC6.Interior && window.VC6.Interior.isInside && window.VC6.Interior.isInside()) {
      const it = window.VC6.Interior.active();
      if (it) return it.name;
    }
    const A = City.AIRPORT, SW = City.SWAMP;
    if (x >= A.x0 && x <= A.x1 && z >= A.z0 && z <= A.z1) return '레오니다 국제공항';
    if (x >= SW.x0 && x <= SW.x1 && z >= SW.z0 && z <= SW.z1) return '그래스리버 늪';
    if (City.isWater(x, z)) return '바다';
    if (City.inPier(x, z)) return '바이스 피어';
    if (x > City.SAND_X0) return '오션 비치';
    if (City.inHarbor(x, z)) return '포트 레오니다';
    const p = City.parkRect;
    if (x >= p.x0 && x <= p.x1 && z >= p.z0 && z <= p.z1) return '팜 파크';
    if (x < -30 && z < -40) return '다운타운';
    if (x > 50 && z < 120) return '네온 스트립';
    if (x > 10 && x < 50 && z > 40 && z < 80) return '네온 스트립';
    return '다운타운 외곽';
  };

  // ============ 거리 이름 표지판 (교차로 모서리) ============
  City.streetSigns = [];
  (function streetSigns() {
    const names = ['OCEAN DRIVE', 'NEON ST', 'VICE BLVD', 'PALM AVE', 'HARBOR RD', 'LEONIDA WAY'];
    let k = 0;
    for (let i = 0; i < RX.length; i += 2) {
      for (let j = 0; j < RZ.length; j += 2) {
        const name = names[(k++) % names.length];
        const x = RX[i] + 7.9, z = RZ[j] + 7.9;
        const s = { text: name, color: U.hex('#7fe9ff'), x, y: 4.6, z, w: 4.4, h: 1.1, yaw: -Math.PI / 2, street: true };
        signs.push(s);
        City.streetSigns.push(s);
      }
    }
  })();

  // ============ 색상 팔레트 내보내기 ============
  City.C = C;
})();
