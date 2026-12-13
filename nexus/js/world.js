/* 심야 관제실 : 404 — 지도 · 구역 · 내비게이션 */
(function () {
  const NX = (window.NX = window.NX || {});
  const U = NX.U;
  const Wd = (NX.World = {});

  const W = 46, H = 38;
  Wd.W = W; Wd.H = H;
  Wd.grid = new Uint8Array(W * H);       // 1 = 벽
  Wd.material = new Array(W * H).fill('tile');

  const idx = (x, z) => z * W + x;
  const inb = (x, z) => x >= 0 && z >= 0 && x < W && z < H;

  function fill(v) { Wd.grid.fill(v); }
  function rect(x0, z0, x1, z1, val) {
    for (let z = z0; z <= z1; z++) for (let x = x0; x <= x1; x++) if (inb(x, z)) Wd.grid[idx(x, z)] = val;
  }
  function mat(x0, z0, x1, z1, m) {
    for (let z = z0; z <= z1; z++) for (let x = x0; x <= x1; x++) if (inb(x, z)) Wd.material[idx(x, z)] = m;
  }
  function carve(x0, z0, x1, z1, m) { rect(x0, z0, x1, z1, 0); if (m) mat(x0, z0, x1, z1, m); }

  Wd.build = function () {
    fill(1);
    // 방
    carve(2, 2, 12, 11, 'freeze');       // 영안실
    carve(18, 2, 26, 11, 'concrete');    // 계단홀
    carve(32, 2, 43, 11, 'rust');        // 배전실
    carve(2, 17, 11, 23, 'tile2');       // 기록실
    carve(18, 17, 26, 25, 'panel');      // 관제실
    carve(32, 17, 43, 25, 'tile2');      // 수술실
    carve(2, 31, 14, 36, 'tile');        // 로비
    carve(30, 31, 43, 36, 'concrete');   // 약품창고
    carve(18, 30, 26, 36, 'tile2');      // 출구 홀
    // 복도
    carve(2, 13, 43, 15, 'tile2');       // 상부 복도
    carve(2, 27, 43, 29, 'tile2');       // 하부 복도
    carve(13, 2, 16, 36, 'tile2');       // 좌측 종복도
    carve(27, 2, 30, 36, 'tile2');       // 우측 종복도

    // 벽/문
    mat(17, 17, 17, 25, 'panel'); mat(27, 17, 27, 25, 'panel');
    rect(17, 17, 17, 25, 1); rect(27, 17, 27, 25, 1);
    carve(17, 21, 17, 22, 'panel');  // 관제실 좌문
    carve(27, 21, 27, 22, 'door');   // 관제실 우문
    mat(17, 21, 17, 22, 'door');
    rect(12, 17, 12, 23, 1); mat(12, 17, 12, 23, 'tile2');
    carve(12, 20, 12, 21, 'door');
    rect(31, 17, 31, 25, 1); mat(31, 17, 31, 25, 'tile2');
    carve(31, 21, 31, 22, 'door');
    rect(15, 11, 16, 12, 1); // 장식 벽기둥
    // 방 문 (복도로 이어지는 입구)
    carve(7, 12, 7, 12, 'door');
    carve(22, 12, 22, 12, 'door');
    carve(37, 12, 37, 12, 'door');
    carve(8, 30, 8, 30, 'door');
    carve(37, 30, 37, 30, 'door');
    mat(7, 12, 7, 12, 'door'); mat(22, 12, 22, 12, 'door'); mat(37, 12, 37, 12, 'door');
    mat(8, 30, 8, 30, 'door'); mat(37, 30, 37, 30, 'door');

    // 출구 셔터 (발전기 3대 수리 전 잠김)
    rect(18, 35, 26, 35, 1);
    mat(18, 35, 26, 35, 'shutter');
    carve(21, 35, 23, 35, null);
    mat(21, 35, 23, 35, 'shutter');
    Wd.shutterTiles = [[21, 35], [22, 35], [23, 35]];
    Wd.setShutter = function (open) {
      Wd.shutterOpen = !!open;
      for (const [x, z] of Wd.shutterTiles) Wd.grid[idx(x, z)] = open ? 0 : 1;
    };
    Wd.setShutter(false);

    // 관제실 내부 파티션 (콘솔 뒤 짧은 벽)
    rect(18, 23, 19, 23, 1); mat(18, 23, 19, 23, 'panel');

    // 구역
    Wd.zones = [
      { id: 'lobby', name: '로비', cam: 'CAM 01', rect: [2, 31, 14, 36], backTone: '#2c3b37', sideTone: '#1d2a27', floorTone: '#141d1b', depth: 0.30 },
      { id: 'corridor', name: '지하복도', cam: 'CAM 02', rect: [2, 26, 43, 30], backTone: '#26322f', sideTone: '#192421', floorTone: '#0f1716', depth: 0.10 },
      { id: 'or', name: '수술실', cam: 'CAM 03', rect: [32, 17, 43, 25], backTone: '#33403c', sideTone: '#222d29', floorTone: '#16201e', depth: 0.34 },
      { id: 'morgue', name: '영안실', cam: 'CAM 04', rect: [2, 2, 12, 11], backTone: '#2a3a3d', sideTone: '#1b282a', floorTone: '#101a1c', depth: 0.26 },
      { id: 'power', name: '배전실', cam: 'CAM 05', rect: [32, 2, 43, 11], backTone: '#3a352c', sideTone: '#26231c', floorTone: '#161410', depth: 0.28 },
      { id: 'stairs', name: '계단', cam: 'CAM 06', rect: [18, 2, 26, 11], backTone: '#2e2f34', sideTone: '#1f2024', floorTone: '#121316', depth: 0.18 },
    ];
    Wd.controlZone = { id: 'control', name: '관제실', cam: 'LOCAL', rect: [18, 17, 26, 25] };

    // CCTV가 보는 위치(카메라 각도용)
    Wd.cams = {
      lobby: { x: 12.4, z: 32.6, a: Math.atan2(8 - 12.4, -(35 - 32.6)) },
      corridor: { x: 40.5, z: 28.2, a: Math.atan2(4 - 40.5, -(28.2 - 28.2)) },
      or: { x: 33.2, z: 23.8, a: Math.atan2(40 - 33.2, -(18.6 - 23.8)) },
      morgue: { x: 11.2, z: 9.8, a: Math.atan2(3.5 - 11.2, -(4.5 - 9.8)) },
      power: { x: 33.2, z: 9.8, a: Math.atan2(40 - 33.2, -(4.2 - 9.8)) },
      stairs: { x: 25.2, z: 9.8, a: Math.atan2(20 - 25.2, -(4.5 - 9.8)) },
    };

    Wd.props = [];
    Wd.barricades = [];
    Wd.lockers = [];

    const prop = (type, x, z, s, extra) => {
      const p = Object.assign({ type, x, z, s: s || 1, rot: 0 }, extra || {});
      Wd.props.push(p);
      return p;
    };
    const locker = (x, z) => {
      const p = prop('locker', x, z, 1.0, { solid: true });
      Wd.lockers.push(p);
      return p;
    };
    const bar = (x, z) => {
      const p = prop('barricade', x, z, 1.0, { down: false, used: false });
      Wd.barricades.push(p);
      return p;
    };

    // 로비
    prop('crashcart', 4.2, 34.6, 0.95);
    prop('chair', 6.4, 35.0, 1.0); prop('chair', 8.2, 35.0, 1.0); prop('chair', 10.0, 35.0, 1.0);
    prop('plant', 13.0, 35.2, 1.0); prop('plant', 2.8, 35.4, 1.0);
    prop('wheelchair', 12.2, 33.4, 1.0);
    prop('mannequin', 5.4, 32.4, 1.0);
    locker(2.8, 31.6); locker(13.2, 36.0);
    // 영안실
    prop('bodybag', 4.0, 4.2, 1.0); prop('bodybag', 9.6, 4.6, 1.0);
    prop('gurney', 4.2, 8.0, 1.0); prop('gurney', 9.8, 9.2, 1.0);
    prop('altar', 6.6, 3.2, 1.0);
    locker(2.6, 10.4); locker(11.4, 2.8);
    // 수술실
    prop('gurney', 36.0, 20.0, 1.0); prop('gurney', 40.0, 23.2, 1.0);
    prop('crashcart', 42.2, 19.2, 1.0);
    prop('ivstand', 34.2, 18.2, 1.0); prop('ivstand', 40.8, 18.0, 1.0); prop('ivstand', 34.4, 24.2, 1.0);
    prop('chair', 42.4, 24.4, 1.0);
    locker(32.6, 17.6); locker(43.2, 25.4);
    // 배전실
    prop('fusebox', 32.6, 5.0, 1.0); prop('fusebox', 43.0, 8.6, 1.0);
    prop('crashcart', 34.0, 10.0, 0.9);
    prop('barrel', 40.4, 3.2, 1.0);
    // 계단홀
    prop('chair', 25.0, 9.0, 1.0); prop('chair', 19.2, 9.2, 1.0);
    prop('crashcart', 19.0, 3.0, 0.9);
    // 기록실
    prop('gurney', 4.2, 19.4, 1.0); prop('chair', 9.4, 18.2, 1.0);
    prop('mannequin', 3.4, 22.2, 1.0);
    locker(2.6, 17.6);
    // 관제실
    prop('console', 22.0, 18.6, 1.0);
    prop('fusebox', 25.8, 18.4, 0.9);
    prop('chair', 22.0, 22.4, 1.0); prop('chair', 20.4, 22.6, 1.0);
    prop('crashcart', 18.6, 18.4, 0.9);
    // 복도
    prop('wheelchair', 8.0, 14.2, 1.0); prop('gurney', 24.0, 14.4, 1.0);
    prop('mannequin', 34.0, 14.0, 1.0); prop('chair', 42.0, 14.4, 1.0);
    prop('wheelchair', 20.0, 28.4, 1.0); prop('gurney', 4.0, 28.2, 1.0);
    prop('bodybag', 34.0, 28.2, 1.0);
    locker(13.4, 14.2); locker(30.6, 28.6); locker(14.6, 28.4); locker(29.5, 14.4);
    // 바리케이드
    bar(16.0, 21.0); bar(30.0, 24.0); bar(16.0, 6.0); bar(30.0, 9.0);
    bar(9.0, 28.5); bar(36.0, 14.5); bar(23.0, 30.0); bar(20.0, 12.5);

    // 발전기 3대
    Wd.generators = [
      { id: 'g1', x: 37.4, z: 6.4, zone: 'power', name: '배전실 발전기', done: false, prog: 0 },
      { id: 'g2', x: 22.6, z: 6.2, zone: 'stairs', name: '계단홀 발전기', done: false, prog: 0 },
      { id: 'g3', x: 37.4, z: 22.6, zone: 'or', name: '수술실 발전기', done: false, prog: 0 },
    ];

    // 단서 노드 후보
    Wd.clueSpots = [
      { x: 4.4, z: 3.6, zone: 'morgue' }, { x: 10.4, z: 2.6, zone: 'morgue' },
      { x: 33.6, z: 18.6, zone: 'or' }, { x: 42.2, z: 22.6, zone: 'or' },
      { x: 3.2, z: 18.2, zone: 'records' }, { x: 10.2, z: 22.4, zone: 'records' },
      { x: 3.4, z: 32.6, zone: 'lobby' }, { x: 13.0, z: 34.4, zone: 'lobby' },
      { x: 33.4, z: 3.4, zone: 'power' }, { x: 20.0, z: 3.4, zone: 'stairs' },
      { x: 42.0, z: 27.4, zone: 'corridor' }, { x: 6.0, z: 27.6, zone: 'corridor' },
    ];

    // 천장 형광등 위치 (복도/방)
    Wd.lamps = [
      { x: 22.0, z: 22.6, c: [0.75, 0.95, 0.86], i: 0.9, r: 7.5 },
      { x: 6.0, z: 14.0, c: [0.6, 0.85, 0.8], i: 0.55, r: 6, flick: 1 },
      { x: 14.0, z: 14.0, c: [0.6, 0.85, 0.8], i: 0.55, r: 6, flick: 1 },
      { x: 22.0, z: 14.0, c: [0.6, 0.85, 0.8], i: 0.55, r: 6 },
      { x: 30.0, z: 14.0, c: [0.6, 0.85, 0.8], i: 0.55, r: 6, flick: 1 },
      { x: 38.0, z: 14.0, c: [0.6, 0.85, 0.8], i: 0.55, r: 6 },
      { x: 8.0, z: 28.0, c: [0.6, 0.85, 0.8], i: 0.5, r: 6, flick: 1 },
      { x: 18.0, z: 28.0, c: [0.6, 0.85, 0.8], i: 0.5, r: 6 },
      { x: 28.0, z: 28.0, c: [0.6, 0.85, 0.8], i: 0.5, r: 6, flick: 1 },
      { x: 40.0, z: 28.0, c: [0.6, 0.85, 0.8], i: 0.5, r: 6 },
      { x: 14.5, z: 6.0, c: [0.55, 0.8, 0.78], i: 0.45, r: 5.5, flick: 1 },
      { x: 14.5, z: 21.0, c: [0.55, 0.8, 0.78], i: 0.45, r: 5.5 },
      { x: 29.0, z: 6.0, c: [0.55, 0.8, 0.78], i: 0.45, r: 5.5 },
      { x: 29.0, z: 21.0, c: [0.55, 0.8, 0.78], i: 0.45, r: 5.5, flick: 1 },
      { x: 7.0, z: 4.0, c: [0.5, 0.8, 0.9], i: 0.4, r: 6, flick: 1 },
      { x: 7.0, z: 9.0, c: [0.5, 0.8, 0.9], i: 0.35, r: 5, flick: 1 },
      { x: 22.0, z: 4.0, c: [0.6, 0.7, 0.85], i: 0.4, r: 6 },
      { x: 37.0, z: 4.0, c: [1.0, 0.8, 0.5], i: 0.5, r: 6, flick: 1 },
      { x: 37.0, z: 9.0, c: [1.0, 0.8, 0.5], i: 0.4, r: 5 },
      { x: 37.0, z: 20.0, c: [0.7, 0.9, 0.9], i: 0.45, r: 6 },
      { x: 40.0, z: 24.0, c: [0.7, 0.9, 0.9], i: 0.3, r: 5, flick: 1 },
      { x: 8.0, z: 33.0, c: [0.6, 0.85, 0.8], i: 0.45, r: 7 },
      { x: 12.0, z: 35.0, c: [0.6, 0.85, 0.8], i: 0.3, r: 5, flick: 1 },
      { x: 36.0, z: 33.0, c: [0.6, 0.85, 0.8], i: 0.35, r: 6, flick: 1 },
    ];

    Wd.fuseShelf = { x: 24.4, z: 24.2 };
    Wd.exit = { x: 22, z: 36.2 };
    Wd.spawn = { x: 22, z: 21.5, a: Math.PI };
    Wd.control = { x: 22, z: 21.5 };
    Wd.altar = { x: 6.6, z: 3.2 };
    Wd.ctrlTerminal = { x: 22.0, z: 23.6 };
    return Wd;
  };

  Wd.isWall = function (x, z) {
    const xi = Math.floor(x), zi = Math.floor(z);
    if (!inb(xi, zi)) return true;
    return Wd.grid[idx(xi, zi)] === 1;
  };

  Wd.solid = function (x, z, r) {
    r = r || 0.26;
    return Wd.isWall(x - r, z - r) || Wd.isWall(x + r, z - r) || Wd.isWall(x - r, z + r) || Wd.isWall(x + r, z + r);
  };

  Wd.canStand = function (x, z, r) {
    if (Wd.solid(x, z, r)) return false;
    for (const p of Wd.props) {
      if (!p.solid) continue;
      if (Math.abs(p.x - x) < 0.42 && Math.abs(p.z - z) < 0.5) return false;
    }
    return true;
  };

  Wd.zoneAt = function (x, z) {
    if (!inb(Math.floor(x), Math.floor(z))) return null;
    for (const zn of Wd.zones) {
      const r = zn.rect;
      if (x >= r[0] && x <= r[2] + 1 && z >= r[1] && z <= r[3] + 1) return zn;
    }
    // 복도/기타
    if ((z >= 12 && z <= 16) || (z >= 26 && z <= 30)) return Wd.zones[1];
    if (x >= 13 && x <= 16) return Wd.zones[1];
    if (x >= 27 && x <= 30) return Wd.zones[1];
    if (x >= 18 && x <= 26 && z >= 17 && z <= 25) return Wd.controlZone;
    return null;
  };

  Wd.zoneById = function (id) {
    for (const z of Wd.zones) if (z.id === id) return z;
    return Wd.controlZone;
  };

  Wd.materialAt = function (x, z) {
    const xi = Math.floor(x), zi = Math.floor(z);
    if (!inb(xi, zi)) return 'concrete';
    return Wd.material[idx(xi, zi)] || 'tile';
  };

  Wd.los = function (x1, z1, x2, z2) {
    const dx = x2 - x1, dz = z2 - z1;
    const d = Math.hypot(dx, dz);
    const steps = Math.ceil(d * 8);
    for (let i = 1; i < steps; i++) {
      const t = i / steps;
      if (Wd.isWall(x1 + dx * t, z1 + dz * t)) return false;
    }
    return true;
  };

  /* BFS 거리장 */
  const fieldCache = new Map();
  Wd.field = function (tx, tz) {
    const cx = Math.floor(tx), cz = Math.floor(tz);
    const key = cx + ',' + cz;
    const hit = fieldCache.get(key);
    if (hit && performance.now() - hit.t < 2500) return hit.f;
    const dist = new Int32Array(W * H).fill(-1);
    if (!inb(cx, cz) || Wd.grid[idx(cx, cz)] === 1) {
      const f = { dist, size: 0 };
      fieldCache.set(key, { f, t: performance.now() });
      return f;
    }
    const q = new Int32Array(W * H);
    let head = 0, tail = 0;
    const start = idx(cx, cz);
    dist[start] = 0; q[tail++] = start;
    while (head < tail) {
      const cur = q[head++];
      const x = cur % W, z = (cur / W) | 0;
      const d = dist[cur] + 1;
      for (let k = 0; k < 4; k++) {
        const nx = x + (k === 0 ? 1 : k === 1 ? -1 : 0);
        const nz = z + (k === 2 ? 1 : k === 3 ? -1 : 0);
        if (!inb(nx, nz)) continue;
        const ni = idx(nx, nz);
        if (Wd.grid[ni] === 1 || dist[ni] !== -1) continue;
        dist[ni] = d; q[tail++] = ni;
      }
    }
    const f = { dist, size: tail };
    fieldCache.set(key, { f, t: performance.now() });
    if (fieldCache.size > 40) {
      let oldest = null, oldestT = 1e18;
      for (const [k, v] of fieldCache) if (v.t < oldestT) { oldestT = v.t; oldest = k; }
      fieldCache.delete(oldest);
    }
    return f;
  };

  Wd.clearFields = function () { fieldCache.clear(); };

  // 다음 이동 지점 (거리장 하강)
  Wd.stepToward = function (x, z, tx, tz, reach) {
    const f = Wd.field(tx, tz).dist;
    if (!f || f.length === 0) return null;
    const cx = Math.floor(x), cz = Math.floor(z);
    const here = f[idx(cx, cz)];
    if (here <= 0) return { x, z, arrived: true };
    if (U.dist2(x, z, tx, tz) < (reach || 0.7) && Wd.los(x, z, tx, tz)) return { x: tx, z: tz, arrived: true };
    let best = here, bx = -1, bz = -1;
    for (let k = 0; k < 8; k++) {
      const dx = [1, -1, 0, 0, 1, 1, -1, -1][k], dz = [0, 0, 1, -1, 1, -1, 1, -1][k];
      const nx = cx + dx, nz = cz + dz;
      if (!inb(nx, nz)) continue;
      const ni = idx(nx, nz);
      if (f[ni] < 0) continue;
      if (dx && dz && (Wd.grid[idx(cx + dx, cz)] === 1 || Wd.grid[idx(cx, cz + dz)] === 1)) continue;
      let v = f[ni] + (dx && dz ? 0.45 : 0);
      // 장애물 회피 가중
      if (v < best) { best = v; bx = nx; bz = nz; }
    }
    if (bx < 0) return null;
    return { x: bx + 0.5, z: bz + 0.5, arrived: false };
  };

  Wd.randomFloorIn = function (rect, tries) {
    for (let i = 0; i < (tries || 40); i++) {
      const x = U.rand(rect[0] + 0.5, rect[2] + 1.5);
      const z = U.rand(rect[1] + 0.5, rect[3] + 1.5);
      if (!Wd.solid(x, z, 0.35)) return { x, z };
    }
    return { x: rect[0] + 1.5, z: rect[1] + 1.5 };
  };

  Wd.zoneCenter = function (id) {
    const z = Wd.zoneById(id);
    return { x: (z.rect[0] + z.rect[2] + 1) / 2, z: (z.rect[1] + z.rect[3] + 1) / 2 };
  };
})();
