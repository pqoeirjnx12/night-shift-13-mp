/* =========================================================================
   야간 당직 : 13번 문  —  level.js
   13개 층/복도 절차 생성 : 벽·천장·문·사물함·소품·조명·충돌
   ========================================================================= */
(function (NS) {
  'use strict';
  const { M, Builder, box, locker, crate, chair, gurney, bucket, desk, pillar,
    pipeRun, poster, extinguisher, ceilingLight, exitSign, cable, sideDoor, rotY,
    cabinet, board, trash } = NS.MESH;

  /* 쪽지(단서) 문구 — 캐비닛/상자에서 나온다 */
  const NOTES = [
    '13번 문은 열지 마. …열려 있으면 더 조심해.',
    '러시는 불이 죽은 뒤에 온다. 사물함이 아니면 살아남지 못했다.',
    '3층 복도 끝, 거울은 보지 말 것. 눈이 마주치면 따라온다.',
    '배터리는 아껴. 어둠이 길어지면 그것도 꺼진다.',
    '야간 당직 명단 — 김, 이, 박 … 전원 미귀가.',
    '문패가 13인 문은 없다. 세어 보면 알 거야.',
    '여기서 뛰면 안 돼. 뛰는 소리를 따라온다.'
  ];

  const CS = 1.5;          // 셀 한 변 (m)
  const WALL_H = 3.0;      // 천장 높이
  const GW = 26, GH = 17;

  const STAGES = [
    { n: 1, layout: 'straight', theme: 'hotel', fog: 0.052, events: ['intro'], lockers: 2 },
    { n: 2, layout: 'L', theme: 'school', fog: 0.060, events: ['rush'], lockers: 3 },
    { n: 3, layout: 'pillars', theme: 'ward', fog: 0.058, events: ['whisper'], lockers: 2 },
    { n: 4, layout: 'zigzag', theme: 'hotel', fog: 0.062, events: ['rush'], lockers: 3 },
    { n: 5, layout: 'office', theme: 'school', fog: 0.066, events: ['anomaly'], lockers: 2 },
    { n: 6, layout: 'T', theme: 'boiler', fog: 0.072, events: ['rush', 'whisper'], lockers: 3 },
    { n: 7, layout: 'flood', theme: 'flood', fog: 0.085, events: ['anomaly'], lockers: 2 },
    { n: 8, layout: 'long', theme: 'ward', fog: 0.062, events: ['rush'], lockers: 3 },
    { n: 9, layout: 'zigzag2', theme: 'school', fog: 0.068, events: ['whisper', 'anomaly'], lockers: 3 },
    { n: 10, layout: 'pillars2', theme: 'boiler', fog: 0.078, events: ['rush', 'anomaly'], lockers: 3 },
    { n: 11, layout: 'escape1', theme: 'emergency', fog: 0.062, events: ['chase'], lockers: 0 },
    { n: 12, layout: 'escape2', theme: 'emergency', fog: 0.068, events: ['chase'], lockers: 0 },
    { n: 13, layout: 'escape3', theme: 'emergency', fog: 0.058, events: ['chase'], lockers: 0, final: true }
  ];

  const THEMES = {
    hotel:    { tint: [1.00, 0.97, 0.92], fogCol: [0.028, 0.031, 0.032], amb: [0.050, 0.054, 0.058] },
    school:   { tint: [0.95, 0.99, 0.94], fogCol: [0.026, 0.032, 0.029], amb: [0.046, 0.054, 0.050] },
    ward:     { tint: [0.93, 0.98, 0.97], fogCol: [0.026, 0.034, 0.034], amb: [0.048, 0.056, 0.055] },
    boiler:   { tint: [1.00, 0.94, 0.86], fogCol: [0.033, 0.028, 0.024], amb: [0.056, 0.047, 0.039] },
    flood:    { tint: [0.92, 0.97, 0.95], fogCol: [0.022, 0.032, 0.034], amb: [0.044, 0.053, 0.056] },
    emergency:{ tint: [1.00, 0.92, 0.90], fogCol: [0.036, 0.018, 0.018], amb: [0.062, 0.034, 0.032] }
  };

  function rngFor(seed) {
    let s = seed >>> 0;
    return function () {
      s ^= s << 13; s >>>= 0; s ^= s >>> 17; s ^= s << 5; s >>>= 0;
      return (s >>> 0) / 4294967296;
    };
  }

  /* ---------------- 레이아웃 ---------------- */
  function layoutOf(kind) {
    const R = [];
    let spine = [];
    let pillars = [];
    switch (kind) {
      case 'straight':
        R.push([2, 7, 22, 8]); spine = [[2, 8], [23, 8]]; break;
      case 'L':
        R.push([2, 4, 12, 5], [11, 4, 12, 12], [11, 11, 21, 12]);
        spine = [[2, 5], [12, 5], [12, 12], [22, 12]]; break;
      case 'zigzag':
        R.push([2, 3, 8, 4], [7, 3, 8, 12], [7, 11, 15, 12], [14, 3, 15, 12], [14, 3, 22, 4]);
        spine = [[2, 4], [8, 4], [8, 12], [15, 12], [15, 4], [23, 4]]; break;
      case 'zigzag2':
        R.push([2, 11, 8, 12], [7, 3, 8, 12], [7, 3, 16, 4], [15, 3, 16, 13], [15, 12, 23, 13]);
        spine = [[2, 12], [8, 12], [8, 4], [16, 4], [16, 13], [23, 13]]; break;
      case 'pillars':
        R.push([2, 7, 22, 8], [4, 2, 20, 14]);
        spine = [[2, 8], [22, 8]];
        for (let x = 7; x <= 17; x += 3) for (let y = 4; y <= 12; y += 3) pillars.push([x, y]);
        break;
      case 'pillars2':
        R.push([2, 3, 23, 4], [3, 3, 22, 14]);
        spine = [[2, 4], [23, 4]];
        for (let x = 6; x <= 19; x += 3) for (let y = 6; y <= 12; y += 3) pillars.push([x, y]);
        break;
      case 'office':
        R.push([2, 7, 9, 8], [5, 3, 18, 12], [18, 7, 24, 8]);
        spine = [[2, 8], [24, 8]]; break;
      case 'T':
        R.push([2, 7, 13, 8], [12, 2, 13, 12]);
        spine = [[2, 8], [12, 8], [12, 2]]; break;
      case 'flood':
        R.push([2, 7, 23, 8], [3, 3, 22, 13]);
        spine = [[2, 8], [23, 8]];
        pillars = [[7, 5], [11, 5], [15, 5], [19, 5], [7, 11], [11, 11], [15, 11], [19, 11]];
        break;
      case 'long':
        R.push([1, 7, 24, 8], [9, 4, 12, 11], [18, 4, 21, 11]);
        spine = [[1, 8], [24, 8]]; break;
      case 'escape1':
        R.push([1, 7, 24, 8]);
        spine = [[1, 8], [24, 8]]; break;
      case 'escape2':
        R.push([1, 3, 14, 4], [13, 3, 14, 13], [13, 12, 24, 13]);
        spine = [[1, 4], [14, 4], [14, 13], [24, 13]]; break;
      case 'escape3':
        R.push([1, 7, 12, 8], [11, 7, 12, 14]);
        spine = [[1, 8], [12, 8], [12, 15]]; break;
      default:
        R.push([2, 7, 22, 8]); spine = [[2, 8], [23, 8]];
    }
    return { rects: R, spine, pillars };
  }

  function edgeHits(rects, x, y) {
    return rects.some(r => x >= r[0] && x <= r[2] && y >= r[1] && y <= r[3]);
  }

  /* ---------------- 월드 변환 ---------------- */
  const wx = cx => cx * CS;
  const wz = cy => cy * CS;

  function buildStage(n) {
    const cfg = STAGES[Math.min(12, Math.max(0, n - 1))];
    const rnd = rngFor(1313 + n * 7919);
    const L = layoutOf(cfg.layout);
    const g = new Uint8Array(GW * GH);
    const idx = (x, y) => y * GW + x;
    const solid = (x, y) => (x < 0 || y < 0 || x >= GW || y >= GH) ? true : g[idx(x, y)] === 0;

    for (const r of L.rects) {
      for (let y = r[1]; y <= r[3]; y++) for (let x = r[0]; x <= r[2]; x++) {
        if (x >= 0 && y >= 0 && x < GW && y < GH) g[idx(x, y)] = 1;
      }
    }
    for (const p of L.pillars) {
      if (g[idx(p[0], p[1])] === 1) g[idx(p[0], p[1])] = 3;
    }

    // 척추(경로) -> 월드
    const path = L.spine.map(p => ({ x: wx(p[0]), z: wz(p[1]) }));
    const p0 = path[0], p1 = path[1];
    let yaw0 = Math.atan2(p1.x - p0.x, p1.z - p0.z);
    const spawn = { x: p0.x + Math.sin(yaw0) * 0.9, z: p0.z + Math.cos(yaw0) * 0.9, yaw: yaw0 };

    // 출구
    const pe = path[path.length - 1], pp = path[path.length - 2];
    let edx = pe.x - pp.x, edz = pe.z - pp.z;
    const el = Math.hypot(edx, edz) || 1; edx /= el; edz /= el;
    // 마지막 점을 벽면으로 스냅
    let doorX = pe.x, doorZ = pe.z;
    if (Math.abs(edx) > 0.5) doorX = (edx > 0 ? Math.ceil(pe.x / CS - 1e-4) * CS : Math.floor(pe.x / CS + 1e-4) * CS);
    else doorZ = (edz > 0 ? Math.ceil(pe.z / CS - 1e-4) * CS : Math.floor(pe.z / CS + 1e-4) * CS);
    const door = {
      x: doorX, z: doorZ, dirX: edx, dirZ: edz, width: 3.0, open: false, angle: 0, t: 0,
      number: cfg.n, final: !!cfg.final
    };
    // 문이 있는 셀 (안쪽)
    const inCell = {
      x: Math.floor(doorX - edx * CS * 0.5 / CS),
      y: Math.floor(doorZ - edz * CS * 0.5 / CS)
    };
    const doorEdge = { x: doorX, z: doorZ, dirX: edx, dirZ: edz };

    const b = new Builder();
    const lights = [];
    const lockers = [];
    const colliders = [];
    const props = [];
    const searchables = [];
    const puddles = [];
    const theme = THEMES[cfg.theme];
    const wet = cfg.theme === 'flood' ? 1 : (cfg.theme === 'boiler' ? 0.5 : 0.25);

    /* ---------- 바닥 / 천장 ---------- */
    for (let y = 0; y < GH; y++) for (let x = 0; x < GW; x++) {
      const t = g[idx(x, y)];
      if (t !== 1) continue;
      const x0 = wx(x), x1 = wx(x + 1), z0 = wz(y), z1 = wz(y + 1);
      const ao = 0.72 + 0.28 * (1 - countSolid(g, x, y, 2) / 8);
      b.quad([x0, 0, z1], [x1, 0, z1], [x1, 0, z0], [x0, 0, z0], [0, 1, 0],
        [x0, z1], [x1, z1], [x1, z0], [x0, z0],
        t === 1 && wet > 0.6 && ((x * 7 + y * 3) % 5 === 0) ? M.WATER : M.FLOOR, ao);
      b.quad([x0, WALL_H, z0], [x1, WALL_H, z0], [x1, WALL_H, z1], [x0, WALL_H, z1], [0, -1, 0],
        [x0, z0], [x1, z0], [x1, z1], [x0, z1], M.CEIL, 0.55);
      // 바닥 물웅덩이 — 반사 재질 (테마별 빈도)
      const puddleK = cfg.theme === 'flood' ? 2 : (cfg.theme === 'boiler' ? 5 : 9);
      if ((x * 13 + y * 29) % puddleK === 0) {
        const cx = (x + 0.5) * CS, cz = (y + 0.5) * CS;
        const pw = 0.7 + ((x * 7 + y * 3) % 5) * 0.16, ph = 0.6 + ((x * 3 + y * 11) % 4) * 0.2;
        const px = cx + ((x * 5) % 3 - 1) * 0.32, pz = cz + ((y * 7) % 3 - 1) * 0.3;
        b.quad([px - pw / 2, 0.012, pz + ph / 2], [px + pw / 2, 0.012, pz + ph / 2],
          [px + pw / 2, 0.012, pz - ph / 2], [px - pw / 2, 0.012, pz - ph / 2], [0, 1, 0],
          [0, 0], [pw, 0], [pw, ph], [0, ph], M.WATER, 1);
        puddles.push({ x: px, z: pz, w: pw, h: ph, a: 0.55 + ((x + y) % 4) * 0.1 });
      }
    }

    /* ---------- 벽 ---------- */
    const dirs = [[1, 0], [-1, 0], [0, 1], [0, -1]];
    for (let y = 0; y < GH; y++) for (let x = 0; x < GW; x++) {
      if (g[idx(x, y)] !== 1) continue;
      for (const [dx, dy] of dirs) {
        const nx = x + dx, ny = y + dy;
        if (!solid(nx, ny)) continue;
        // 출구 문이 놓이는 벽면은 포털이 대신 만든다
        if (onDoorPlane(door, x, y, dx, dy)) continue;

        addWall(b, x, y, dx, dy, g, wet, { x, y, dx, dy, theme: cfg.theme, n: cfg.n });
      }
    }

    /* ---------- 출구 포털 ---------- */
    buildPortal(b, door, cfg);

    /* ---------- 조명 ---------- */
    // 경로를 따라 일정 간격
    const total = pathLength(path);
    const step = 8.0;
    let dist = 2.2, k = 0;
    while (dist < total - 1.4) {
      const p = pointOnPath(path, dist);
      const q = pointOnPath(path, Math.min(total, dist + 0.6));
      let yaw = Math.atan2(q.x - p.x, q.z - p.z);
      // 복도 폭 방향으로 살짝
      const busy = cfg.theme === 'emergency';
      const lx = p.x, lz = p.z;
      ceilingLight(b, lx, lz, busy ? 0.9 : 1.3, yaw + Math.PI / 2, true);
      const flick = (cfg.n >= 4 && (k + cfg.n) % 3 === 0) ? 0.55 + rnd() * 0.4 : 0.1;
      lights.push({
        x: lx, y: 2.72, z: lz,
        color: cfg.theme === 'emergency' ? [1.0, 0.28, 0.22] : (cfg.theme === 'boiler' ? [1.0, 0.78, 0.52] : [0.92, 0.96, 1.0]),
        radius: 6.6, power: busy ? 2.9 : 3.4, flicker: flick, phase: rnd() * 9, spd: 0.6 + rnd() * 1.4, kind: 'ceil',
        fixture: { yaw: yaw + Math.PI / 2, len: busy ? 0.9 : 1.3 }
      });
      // 비상 유도등
      if (k % 3 === 1) {
        const sx = p.x + Math.cos(yaw) * 1.35, sz = p.z - Math.sin(yaw) * 1.35;
        exitSign(b, sx, 2.42, sz, yaw + Math.PI / 2, 0.46);
        lights.push({ x: sx, y: 2.42, z: sz, color: [0.25, 1.0, 0.45], radius: 2.2, power: 0.5, flicker: 0.05, phase: rnd() * 6, spd: 1, kind: 'sign' });
      }
      dist += step; k++;
    }
    // 벽 비상등 (막판)
    if (cfg.theme === 'emergency') {
      for (let d = 3; d < total; d += 7.5) {
        const p = pointOnPath(path, d);
        const q = pointOnPath(path, Math.min(total, d + 0.5));
        const yaw = Math.atan2(q.x - p.x, q.z - p.z);
        const sx = p.x + Math.cos(yaw) * 1.4, sz = p.z - Math.sin(yaw) * 1.4;
        box(b, sx, 2.5, sz, 0.16, 0.22, 0.1, yaw + Math.PI / 2, M.EXIT_RED, 1);
        lights.push({ x: sx, y: 2.5, z: sz, color: [1.0, 0.12, 0.10], radius: 4.2, power: 0.55, flicker: 0.35, phase: rnd() * 9, spd: 1.7, kind: 'red' });
      }
    }

    /* ---------- 사물함 ---------- */
    // 벽에 붙은 칸 → 사물함 후보. 실제 배치는 아래에서 (1) 무작위 분산 + (2) 러시 대피 보강
    const losG = (x0, z0, x1, z1) => {
      const dd = Math.hypot(x1 - x0, z1 - z0);
      const nn = Math.ceil(dd / 0.28);
      for (let i = 1; i < nn; i++) {
        const t = i / nn;
        const cx = Math.floor((x0 + (x1 - x0) * t) / CS), cy = Math.floor((z0 + (z1 - z0) * t) / CS);
        if (cx < 0 || cy < 0 || cx >= GW || cy >= GH) return false;
        if (g[cy * GW + cx] !== 1) return false;
      }
      return true;
    };
    const cand = [];
    for (let y = 1; y < GH - 1; y++) for (let x = 1; x < GW - 1; x++) {
      if (g[idx(x, y)] !== 1) continue;
      const sides = [];
      if (solid(x, y - 1)) sides.push([0, -1]);
      if (solid(x, y + 1)) sides.push([0, 1]);
      if (solid(x - 1, y)) sides.push([-1, 0]);
      if (solid(x + 1, y)) sides.push([1, 0]);
      if (sides.length !== 1) continue;                 // 복도 한쪽 벽에만
      const d = Math.hypot(wx(x) + CS / 2 - spawn.x, wz(y) + CS / 2 - spawn.z);
      if (d < 4 || d > total - 2) continue;
      const [sx, sy] = sides[0];
      cand.push({
        x, y, side: sides[0], d,
        cxx: wx(x) + CS / 2 + sx * (CS / 2 - 0.28),
        czz: wz(y) + CS / 2 + sy * (CS / 2 - 0.28)
      });
    }
    cand.sort((a, c) => a.d - c.d);
    const placeLocker = (pick) => {
      const [sx, sy] = pick.side;
      const yaw = sx === 1 ? -Math.PI / 2 : sx === -1 ? Math.PI / 2 : sy === 1 ? Math.PI : 0;
      const cxx = pick.cxx, czz = pick.czz;
      const id = lockers.length;
      locker(b, cxx, czz, yaw, pick.y * 3 + pick.x);
      const fwd = rotY(0, 0.55, yaw);
      lockers.push({ x: cxx, z: czz, yaw, fx: cxx + fwd[0], fz: czz + fwd[1], id: id });
      const a = Math.abs(Math.cos(yaw)) * 0.5 + Math.abs(Math.sin(yaw)) * 0.5;
      colliders.push({ x0: cxx - a, x1: cxx + a, z0: czz - a, z1: czz + a, h: 2.0, kind: 'locker', id: id });
    };
    const want = cfg.lockers;
    for (let i = 0; i < want && cand.length; i++) {
      const pick = cand.splice(Math.floor(rnd() * Math.min(cand.length, 10)), 1)[0];
      if (!pick) break;
      placeLocker(pick);
    }
    /* 러시 대피 공정성 — 러시가 나오는 층은 경로 어디서든 사물함이 6.5m 안에 보이도록 채운다.
       (경고 4.8초 · 달리기 4.55m/s 로는 약 7m 까지 닿는다) */
    if (cfg.events.includes('rush')) {
      const reach = 6.5;
      const hasNear = (px, pz) => lockers.some(l => Math.hypot(l.fx - px, l.fz - pz) <= reach && losG(px, pz, l.fx, l.fz));
      for (let f = 0.12; f <= 0.97; f += 0.045) {
        const p = pointOnPath(path, total * f);
        if (hasNear(p.x, p.z)) continue;
        let best = null, bd = 1e9;
        for (const c of cand) {
          const dd = Math.hypot(c.cxx - p.x, c.czz - p.z);
          if (dd < bd) { bd = dd; best = c; }
        }
        if (!best || bd > 11) continue;
        cand.splice(cand.indexOf(best), 1);
        placeLocker(best);
      }
    }

    /* ---------- 소품 ---------- */
    const propSpots = [];
    for (let y = 1; y < GH - 1; y += 1) for (let x = 1; x < GW - 1; x += 1) {
      if (g[idx(x, y)] !== 1) continue;
      const dd = Math.hypot(wx(x) + CS / 2 - spawn.x, wz(y) + CS / 2 - spawn.z);
      if (dd < 5.5 || dd > total - 2.5) continue;
      // 벽에 붙은 칸
      let side = null;
      if (solid(x, y - 1) && !solid(x, y + 1)) side = [0, -1];
      else if (solid(x, y + 1) && !solid(x, y - 1)) side = [0, 1];
      else if (solid(x - 1, y) && !solid(x + 1, y)) side = [-1, 0];
      else if (solid(x + 1, y) && !solid(x - 1, y)) side = [1, 0];
      if (side) propSpots.push({ x, y, side });
    }
    const used = new Set();
    const pickSpot = () => {
      if (!propSpots.length) return null;
      for (let tries = 0; tries < 12; tries++) {
        const s = propSpots[Math.floor(rnd() * propSpots.length)];
        const key = s.x + ',' + s.y;
        if (used.has(key)) continue;
        // 사물함 자리와 겹치지 않게
        const px = wx(s.x) + CS / 2, pz = wz(s.y) + CS / 2;
        if (lockers.some(l => Math.hypot(l.x - px, l.z - pz) < 1.4)) continue;
        used.add(key);
        return s;
      }
      return null;
    };
    const addProp = (s, kind) => {
      const px = wx(s.x) + CS / 2 + s.side[0] * 0.42;
      const pz = wz(s.y) + CS / 2 + s.side[1] * 0.42;
      const yaw = s.side[0] === 1 ? Math.PI / 2 : s.side[0] === -1 ? -Math.PI / 2 : s.side[1] === 1 ? Math.PI : 0;
      const yawFace = yaw + Math.PI; // 벽을 등지고 방을 봄
      props.push({ kind, x: px, z: pz, yaw: yawFace });
      const rad = kind === 'gurney' ? 0.95 : kind === 'desk' ? 0.75 : kind === 'board' ? 0.3 : 0.5;
      colliders.push({ x0: px - rad, x1: px + rad, z0: pz - rad, z1: pz + rad, h: 1.0, kind });
      if (kind === 'crate') crate(b, px, pz, yawFace, 0.75 + rnd() * 0.3);
      if (kind === 'chair') chair(b, px, pz, yawFace, rnd() > 0.7);
      if (kind === 'gurney') gurney(b, px, pz, yawFace);
      if (kind === 'bucket') bucket(b, px, pz);
      if (kind === 'desk') desk(b, px, pz, yawFace);
      if (kind === 'ext') extinguisher(b, px, pz);
      if (kind === 'board') { board(b, px, 1.72, pz, yawFace, 1.1 + rnd() * 0.3, 0.72); }
      if (kind === 'trash') trash(b, px, pz);
      if (kind === 'crateStack') {
        crate(b, px, pz, yawFace, 0.78);
        const q = rotY(0.2, 0.15, yawFace);
        crate(b, px + q[0], pz + q[1], yawFace + 0.4, 0.6);
      }
    };
    const themeProps = {
      hotel: ['chair', 'bucket', 'chair', 'ext', 'crate', 'board', 'trash', 'desk'],
      school: ['crate', 'chair', 'chair', 'bucket', 'ext', 'board', 'trash', 'desk'],
      ward: ['gurney', 'chair', 'gurney', 'bucket', 'ext', 'board', 'trash'],
      boiler: ['crate', 'bucket', 'crate', 'ext', 'chair', 'trash', 'crateStack'],
      flood: ['crate', 'bucket', 'gurney', 'chair', 'trash', 'crateStack'],
      emergency: ['crate', 'gurney', 'crate', 'chair', 'trash', 'crateStack']
    }[cfg.theme] || ['crate'];

    const propCount = cfg.theme === 'emergency' ? 12 : 12 + Math.floor(rnd() * 4);
    for (let i = 0; i < propCount; i++) {
      const s = pickSpot();
      if (!s) break;
      addProp(s, themeProps[Math.floor(rnd() * themeProps.length)]);
    }

    /* ---------- 수색 오브젝트 : 복도 캐비닛 (손전등 배터리 · 쪽지) ---------- */
    const cabSpots = [];
    for (let y = 1; y < GH - 1; y++) for (let x = 1; x < GW - 1; x++) {
      if (g[idx(x, y)] !== 1) continue;
      const sides = [];
      if (solid(x, y - 1)) sides.push([0, -1]);
      if (solid(x, y + 1)) sides.push([0, 1]);
      if (solid(x - 1, y)) sides.push([-1, 0]);
      if (solid(x + 1, y)) sides.push([1, 0]);
      if (sides.length !== 1) continue;
      const px = wx(x) + CS / 2, pz = wz(y) + CS / 2;
      const dd = Math.hypot(px - spawn.x, pz - spawn.z);
      if (dd < 4.5 || dd > total - 2.5) continue;
      if (lockers.some(l => Math.hypot(l.x - px, l.z - pz) < 1.9)) continue;
      if (props.some(pr => Math.hypot(pr.x - px, pr.z - pz) < 1.5)) continue;
      cabSpots.push({ x, y, side: sides[0], d: dd });
    }
    const wantCab = 3 + (cfg.n % 3);
    let batteryLeft = 2 + (cfg.n % 2);
    for (let i = 0; i < wantCab && cabSpots.length; i++) {
      const pickC = cabSpots.splice(Math.floor(rnd() * cabSpots.length), 1)[0];
      if (!pickC) break;
      const [sx, sy] = pickC.side;
      const yaw = sx === 1 ? -Math.PI / 2 : sx === -1 ? Math.PI / 2 : sy === 1 ? Math.PI : 0;
      const cxx = wx(pickC.x) + CS / 2 + sx * (CS / 2 - 0.3);
      const czz = wz(pickC.y) + CS / 2 + sy * (CS / 2 - 0.3);
      if (colliders.some(c => cxx > c.x0 - 0.5 && cxx < c.x1 + 0.5 && czz > c.z0 - 0.5 && czz < c.z1 + 0.5)) continue;
      cabinet(b, cxx, czz, yaw);
      colliders.push({ x0: cxx - 0.55, x1: cxx + 0.55, z0: czz - 0.42, z1: czz + 0.42, h: 1.7, kind: 'cabinet' });
      const loot = batteryLeft > 0 && (i % 2 === 0 || i === wantCab - 1) ? 'battery' : (i % 3 === 1 ? 'empty' : 'note');
      if (loot === 'battery') batteryLeft--;
      searchables.push({
        id: i, x: cxx, z: czz, yaw, loot,
        note: NOTES[(cfg.n * 3 + i) % NOTES.length], searched: false
      });
    }

    /* ---------- 벽걸이 ---------- */
    let signCount = 0;
    for (let y = 1; y < GH - 1 && signCount < 12; y += 2) for (let x = 1; x < GW - 1 && signCount < 12; x += 2) {
      if (g[idx(x, y)] !== 1) continue;
      const dd = Math.hypot(wx(x) + CS / 2 - spawn.x, wz(y) + CS / 2 - spawn.z);
      if (dd < 4 || dd > total - 1.5) continue;
      let side = null;
      if (solid(x, y - 1)) side = [0, -1];
      else if (solid(x, y + 1)) side = [0, 1];
      else if (solid(x - 1, y)) side = [-1, 0];
      else if (solid(x + 1, y)) side = [1, 0];
      if (!side) continue;
      const yaw = side[0] === 1 ? Math.PI / 2 : side[0] === -1 ? -Math.PI / 2 : side[1] === 1 ? Math.PI : 0;
      const px = wx(x) + CS / 2 + side[0] * (CS / 2 - 0.04);
      const pz = wz(y) + CS / 2 + side[1] * (CS / 2 - 0.04);
      if (lockers.some(l => Math.hypot(l.x - px, l.z - pz) < 1.3)) continue;
      if (signCount % 3 === 1) {
        sideDoor(b, wx(x) + CS / 2 + side[0] * (CS / 2 - 0.03), wz(y) + CS / 2 + side[1] * (CS / 2 - 0.03), yaw,
          ((cfg.n * 3 + signCount) % 13) + 1, cfg.theme === 'boiler' ? M.METAL : M.WOOD);
      } else {
        const kind = rnd() > 0.45 ? 'sign' : 'frame';
        const w = kind === 'sign' ? 0.44 : 0.52, h = kind === 'sign' ? 0.3 : 0.4;
        poster(b, px, 1.75 + rnd() * 0.2, pz, yaw, w, h, kind);
      }
      signCount++;
    }

    /* ---------- 배관 ---------- */
    for (let i = 1; i < path.length; i++) {
      const a = path[i - 1], c = path[i];
      if (Math.abs(a.z - c.z) < 0.4 && Math.abs(a.x - c.x) > 1) {
        const midX = (a.x + c.x) / 2, midZ = a.z + 1.38;
        pipeRun(b, midX, 2.62, midZ, Math.abs(c.x - a.x) - 0.8, 'x', 0.055);
        cable(b, midX, 2.34, midZ, Math.abs(c.x - a.x) - 0.6, 'x');
      } else if (Math.abs(a.x - c.x) < 0.4 && Math.abs(a.z - c.z) > 1) {
        const midX = a.x - 1.38, midZ = (a.z + c.z) / 2;
        pipeRun(b, midX, 2.62, midZ, Math.abs(c.z - a.z) - 0.8, 'z', 0.055);
        cable(b, midX, 2.34, midZ, Math.abs(c.z - a.z) - 0.6, 'z');
      }
    }

    /* ---------- 이상현상 위치 ---------- */
    const ap = pointOnPath(path, total * 0.58);
    const aq = pointOnPath(path, Math.min(total, total * 0.58 + 0.8));
    const ayaw = Math.atan2(aq.x - ap.x, aq.z - ap.z);
    const anomaly = {
      x: ap.x + Math.cos(ayaw) * 0.95,
      z: ap.z - Math.sin(ayaw) * 0.95,
      yaw: ayaw + Math.PI,
      y: 0
    };

    // 문 앞 잔해(막판 장애물)
    if (cfg.theme === 'emergency') {
      for (let i = 0; i < 3; i++) {
        const d = total * (0.3 + i * 0.22);
        const p = pointOnPath(path, d);
        const q = pointOnPath(path, d + 0.4);
        const yaw = Math.atan2(q.x - p.x, q.z - p.z);
        const ox = p.x + Math.cos(yaw) * (i % 2 ? 0.85 : -0.85);
        const oz = p.z - Math.sin(yaw) * (i % 2 ? 0.85 : -0.85);
        crate(b, ox, oz, yaw, 0.9);
        colliders.push({ x0: ox - 0.5, x1: ox + 0.5, z0: oz - 0.5, z1: oz + 0.5, h: 0.8, kind: 'crate' });
      }
    }

    // 문 흔들림 방지용 바닥 범프 없음

    // 버텍스 데이터
    const mesh = {
      pos: new Float32Array(b.pos), nrm: new Float32Array(b.nrm),
      uv: new Float32Array(b.uv), mat: new Float32Array(b.mat), ao: new Float32Array(b.ao)
    };

    return {
      n: cfg.n, cfg, theme, g, GW, GH, CS, WALL_H, wet,
      spawn, path, door, doorEdge, mesh, lights, lockers, colliders, props, anomaly, searchables, puddles,
      totalLength: total,
      tint: theme.tint, fogCol: theme.fogCol,
      // 기본 환경광을 조금 올려 복도·문·동료가 어둠에 묻히지 않게 한다
      amb: [theme.amb[0] * 1.45, theme.amb[1] * 1.45, theme.amb[2] * 1.45], fog: cfg.fog
    };
  }

  function countSolid(g, x, y, r) {
    let c = 0;
    for (let dy = -r; dy <= r; dy++) for (let dx = -r; dx <= r; dx++) {
      const xx = x + dx, yy = y + dy;
      if (xx < 0 || yy < 0 || xx >= GW || yy >= GH) { c++; continue; }
      if (g[yy * GW + xx] !== 1) c++;
    }
    return c;
  }

  function addWall(b, x, y, dx, dy, g, wet, deco) {
    const x0 = wx(x), x1 = wx(x + 1), z0 = wz(y), z1 = wz(y + 1);
    const H = WALL_H;
    let p0, p1, n;
    if (dx === 1) { p0 = [x1, z0]; p1 = [x1, z1]; n = [-1, 0, 0]; }
    else if (dx === -1) { p0 = [x0, z1]; p1 = [x0, z0]; n = [1, 0, 0]; }
    else if (dy === 1) { p0 = [x1, z1]; p1 = [x0, z1]; n = [0, 0, -1]; }
    else { p0 = [x0, z0]; p1 = [x1, z0]; n = [0, 0, 1]; }

    const len = Math.hypot(p1[0] - p0[0], p1[1] - p0[1]);
    const aoLow = 0.42, aoHigh = 0.95;
    // 하단 타일
    b.quadV([p0[0], 0, p0[1]], [p1[0], 0, p1[1]], [p1[0], 1.06, p1[1]], [p0[0], 1.06, p0[1]], n,
      [0, 0], [len, 0], [len, 1.06], [0, 1.06], M.TILE, aoLow, aoLow, 0.86, 0.86);
    // 걸레받이
    b.quadV([p0[0], 0, p0[1]], [p1[0], 0, p1[1]], [p1[0], 0.14, p1[1]], [p0[0], 0.14, p0[1]], n,
      [0, 0], [len, 0], [len, 0.14], [0, 0.14], M.METAL, 0.3, 0.3, 0.6, 0.6);
    // 상단 콘크리트
    b.quadV([p0[0], 1.06, p0[1]], [p1[0], 1.06, p1[1]], [p1[0], H, p1[1]], [p0[0], H, p0[1]], n,
      [0, 1.06], [len, 1.06], [len, H], [0, H], M.WALL, 0.86, 0.86, aoHigh, aoHigh);
    // 상부 몰딩
    b.quadV([p0[0], H - 0.09, p0[1]], [p1[0], H - 0.09, p1[1]], [p1[0], H, p1[1]], [p0[0], H, p0[1]], n,
      [0, 0], [len, 0], [len, 0.09], [0, 0.09], M.METAL, 0.75, 0.75, 0.7, 0.7);

    /* ---- 벽면 디테일 데칼 : 벽지 벗겨짐 · 물얼룩 · 낙서 · 금 간 타일 ---- */
    if (!deco) return;
    const h1 = hash2(deco.x * 3.7 + deco.y * 1.3, dx * 5.1 + dy * 2.9);
    const h2 = hash2(deco.y * 7.1 + deco.x * 2.2, dx * 3.3 + dy * 7.7);
    const off = 0.014;
    const at = (t) => [p0[0] + (p1[0] - p0[0]) * t, p0[1] + (p1[1] - p0[1]) * t];
    const quadT = (t0, t1, y0, y1, m, uo) => {
      const a = at(t0), c = at(t1);
      const ox = n[0] * off, oz = n[2] * off;
      const u0 = (uo || 0), u1 = (uo || 0) + (t1 - t0) * len;
      b.quadV([a[0] + ox, y0, a[1] + oz], [c[0] + ox, y0, c[1] + oz],
        [c[0] + ox, y1, c[1] + oz], [a[0] + ox, y1, a[1] + oz], n,
        [u0, y0], [u1, y0], [u1, y1], [u0, y1], m, 0.9, 0.9, 1, 1);
    };
    // 벽지 벗겨짐 — 세로로 찢긴 조각 여러 개 (삐죽한 실루엣)
    if (deco.theme !== 'boiler' && h1 > 0.58) {
      const t0 = 0.12 + h2 * 0.36;
      const base = 1.28 + h1 * 0.3;
      const top = 2.56 - h2 * 0.34;
      // 벽지 밑 회벽
      quadT(t0, Math.min(1, t0 + 0.34), base - 0.05, top + 0.04, M.PLASTER, h1 * 2);
      const strips = 2 + ((h1 * 10) | 0) % 3;
      for (let k = 0; k < strips; k++) {
        const a0 = t0 + (k / strips) * 0.34;
        const w = 0.34 / strips - 0.01;
        const jag = 0.06 + hash2(h2 * 9.1 + k * 3.3, h1 * 5.7) * 0.3;
        quadT(a0, Math.min(1, a0 + w), base + jag * 0.35, top - jag, M.WALLPAPER, h1 * 3 + k);
      }
      // 아래로 말려 내려온 조각
      quadT(Math.min(1, t0 + 0.3), Math.min(1, t0 + 0.38), base - 0.1, base + 0.22, M.WALLPAPER, h2 * 4);
    }
    // 물얼룩 — 천장에서 번진 자국
    if (h2 > 0.5) {
      const t0 = 0.3 + h1 * 0.42;
      quadT(t0, Math.min(1, t0 + 0.3), 2.05 + h2 * 0.28, 2.92, M.STAIN, h2 * 2);
      quadT(Math.min(1, t0 + 0.06), Math.min(1, t0 + 0.16), 1.7 + h1 * 0.2, 2.4, M.STAIN, h1 * 2);
    }
    // 낙서 — 얇은 획 몇 줄 (벽에 그은 듯)
    if (h1 > 0.5 && h2 > 0.3) {
      const n = 2 + ((h2 * 10) | 0) % 2;
      for (let k = 0; k < n; k++) {
        const a0 = 0.18 + h2 * 0.42 + k * 0.045;
        const y = 1.16 + h1 * 0.18 + k * 0.07;
        quadT(a0, Math.min(1, a0 + 0.22 + h1 * 0.12), y, y + 0.035, M.GRAFFITI, k * 2 + h1);
      }
    }
    // 금 간 타일
    if (h2 > 0.74) {
      const t0 = 0.5 + h1 * 0.3;
      quadT(t0, Math.min(1, t0 + 0.035), 0.2, 1.0 + h1 * 0.1, M.CRACK, 0);
    }
  }

  function hash2(a, b) {
    const s = Math.sin(a * 127.1 + b * 311.7) * 43758.5453;
    return s - Math.floor(s);
  }

  function buildPortal(b, door, cfg) {
    const { x, z, dirX, dirZ, width } = door;
    const H = WALL_H, openW = 1.55, openH = 2.32;
    // 폭 방향(문이 놓이는 축)
    const ax = -dirZ, az = dirX;
    const half = width / 2;
    const yaw = Math.atan2(-dirX, -dirZ); // 문 정면이 플레이어를 향함
    const P = (t, y) => [x + ax * t, y, z + az * t];
    const nrm = [dirX, 0, dirZ];  // 바깥(플레이어 쪽)은 -dir → 실제로는 안쪽 면
    const nIn = [-dirX, 0, -dirZ];
    // 좌우 패널
    for (const sgn of [-1, 1]) {
      const t0 = sgn * half, t1 = sgn * openW / 2;
      const q = [P(t0, 0), P(t1, 0), P(t1, H), P(t0, H)];
      b.quadV(q[0], q[1], q[2], q[3], nIn,
        [Math.abs(t0), 0], [Math.abs(t1), 0], [Math.abs(t1), H], [Math.abs(t0), H], M.WALL, 0.7, 0.7, 1, 1);
    }
    // 상인방
    b.quadV(P(-openW / 2, openH), P(openW / 2, openH), P(openW / 2, H), P(-openW / 2, H), nIn,
      [0, openH], [openW, openH], [openW, H], [0, H], M.WALL, 0.9, 0.9, 1, 1);
    // 문틀
    for (const sgn of [-1, 1]) {
      const t = sgn * openW / 2;
      b.quad(P(t - 0.05, 0), P(t + 0.05, 0), P(t + 0.05, openH + 0.05), P(t - 0.05, openH + 0.05), nIn,
        [0, 0], [0.1, 0], [0.1, openH], [0, openH], M.METAL, 0.8);
    }
    b.quad(P(-openTW(), openH), P(openTW(), openH), P(openTW(), openH + 0.1), P(-openTW(), openH + 0.1), nIn,
      [0, 0], [openW, 0], [openW, 0.1], [0, 0.1], M.METAL, 0.85);
    // 문턱
    b.quadV(P(-openW / 2, 0.01), P(openW / 2, 0.01), P(openW / 2, 0.06), P(-openW / 2, 0.06), [0, 1, 0],
      [0, 0], [openW, 0], [openW, 0.3], [0, 0.3], M.METAL, 0.6);
    // 반대편 베스티블(문 너머)
    const dep = 2.6;
    const b0 = [x + dirX * 0.02, z + dirZ * 0.02];
    const b1 = [x + dirX * dep, z + dirZ * dep];
    const W = openW;
    b.quad([b1[0] - ax * W / 2, 0, b1[1] - az * W / 2], [b0[0] - ax * W / 2, 0, b0[1] - az * W / 2],
      [b0[0] + ax * W / 2, 0, b0[1] + az * W / 2], [b1[0] + ax * W / 2, 0, b1[1] + az * W / 2],
      [0, 1, 0], [0, 0], [dep, 0], [dep, W], [0, W], M.FLOOR, 0.55);
    b.quad([b0[0] - ax * W / 2, H, b0[1] - az * W / 2], [b1[0] - ax * W / 2, H, b1[1] - az * W / 2],
      [b1[0] + ax * W / 2, H, b1[1] + az * W / 2], [b0[0] + ax * W / 2, H, b0[1] + az * W / 2], [0, -1, 0],
      [0, 0], [dep, 0], [dep, W], [0, W], M.CEIL, 0.4);
    for (const sgn of [-1, 1]) {
      const ox = ax * sgn * W / 2, oz = az * sgn * W / 2;
      b.quadV([b0[0] + ox, 0, b0[1] + oz], [b1[0] + ox, 0, b1[1] + oz],
        [b1[0] + ox, H, b1[1] + oz], [b0[0] + ox, H, b0[1] + oz], [-ax * sgn, 0, -az * sgn],
        [0, 0], [dep, 0], [dep, H], [0, H], M.WALL, 0.6, 0.6, 1, 1);
    }
    // 너머 막다른 벽
    b.quad([b1[0] + ax * W / 2, 0, b1[1] + az * W / 2], [b1[0] - ax * W / 2, 0, b1[1] - az * W / 2],
      [b1[0] - ax * W / 2, H, b1[1] - az * W / 2], [b1[0] + ax * W / 2, H, b1[1] + az * W / 2],
      [-dirX, 0, -dirZ], [0, 0], [W, 0], [W, H], [0, H], M.WALL, 0.7);

    // 도어 번호 표찰(문 위)
    b.quadV(P(-0.22, 2.46), P(0.22, 2.46), P(0.22, 2.72), P(-0.22, 2.72), nIn,
      [0, 0], [1, 0], [1, 1], [0, 1], 100 + cfg.n, 1);
    // 비상구 표시
    if (cfg.final) {
      b.quad(P(-0.3, 2.78), P(0.3, 2.78), P(0.3, 2.94), P(-0.3, 2.94), nIn,
        [0, 0], [1, 0], [1, 1], [0, 1], M.EXIT_GREEN, 1);
    }
  }
  function openTW() { return 0.83; }

  function onDoorPlane(door, x, y, dx, dy) {
    const eps = 0.02, half = door.width / 2;
    if (Math.abs(door.dirX) > 0.5) {
      const ex = dx === 1 ? wx(x + 1) : dx === -1 ? wx(x) : null;
      if (ex === null || Math.abs(ex - door.x) > eps) return false;
      const z0 = wz(y), z1 = wz(y + 1);
      return z0 >= door.z - half - eps && z1 <= door.z + half + eps;
    }
    const ez = dy === 1 ? wz(y + 1) : dy === -1 ? wz(y) : null;
    if (ez === null || Math.abs(ez - door.z) > eps) return false;
    const x0 = wx(x), x1 = wx(x + 1);
    return x0 >= door.x - half - eps && x1 <= door.x + half + eps;
  }

  /* ---------------- 경로 유틸 ---------------- */
  function pathLength(pts) {
    let s = 0;
    for (let i = 1; i < pts.length; i++) s += Math.hypot(pts[i].x - pts[i - 1].x, pts[i].z - pts[i - 1].z);
    return s;
  }
  function pointOnPath(pts, d) {
    let acc = 0;
    for (let i = 1; i < pts.length; i++) {
      const a = pts[i - 1], c = pts[i];
      const seg = Math.hypot(c.x - a.x, c.z - a.z);
      if (acc + seg >= d || i === pts.length - 1) {
        const t = Math.max(0, Math.min(1, (d - acc) / (seg || 1)));
        return { x: a.x + (c.x - a.x) * t, z: a.z + (c.z - a.z) * t };
      }
      acc += seg;
    }
    return pts[pts.length - 1];
  }

  /* ---------------- 충돌 ---------------- */
  function cellSolid(stage, x, z) {
    const cx = Math.floor(x / CS), cy = Math.floor(z / CS);
    if (cx < 0 || cy < 0 || cx >= GW || cy >= GH) return true;
    const t = stage.g[cy * GW + cx];
    return t !== 1;
  }

  function collide(stage, x, z, r) {
    // 그리드 벽: 원-사각형 밀어내기
    for (let iter = 0; iter < 3; iter++) {
      const cx0 = Math.floor((x - r) / CS), cx1 = Math.floor((x + r) / CS);
      const cz0 = Math.floor((z - r) / CS), cz1 = Math.floor((z + r) / CS);
      for (let cy = cz0; cy <= cz1; cy++) for (let cx = cx0; cx <= cx1; cx++) {
        const t = (cx < 0 || cy < 0 || cx >= GW || cy >= GH) ? 0 : stage.g[cy * GW + cx];
        if (t === 1) continue;
        const rx0 = cx * CS, rx1 = rx0 + CS, rz0 = cy * CS, rz1 = rz0 + CS;
        const nx = Math.max(rx0, Math.min(x, rx1)), nz = Math.max(rz0, Math.min(z, rz1));
        let dx = x - nx, dz = z - nz;
        let d2 = dx * dx + dz * dz;
        if (d2 < r * r) {
          let d = Math.sqrt(d2);
          if (d < 1e-5) {
            // 중심이 사각형 안 → 가장 가까운 변으로
            const dl = x - rx0, dr = rx1 - x, dt = z - rz0, db = rz1 - z;
            const m = Math.min(dl, dr, dt, db);
            if (m === dl) x = rx0 - r; else if (m === dr) x = rx1 + r;
            else if (m === dt) z = rz0 - r; else z = rz1 + r;
          } else {
            const push = (r - d) / d;
            x += dx * push; z += dz * push;
          }
        }
      }
    }
    // 소품 AABB
    for (const c of stage.colliders) {
      const nx = Math.max(c.x0, Math.min(x, c.x1)), nz = Math.max(c.z0, Math.min(z, c.z1));
      let dx = x - nx, dz = z - nz, d2 = dx * dx + dz * dz;
      if (d2 < r * r) {
        let d = Math.sqrt(d2);
        if (d < 1e-5) {
          const dl = x - c.x0, dr = c.x1 - x, dt = z - c.z0, db = c.z1 - z;
          const m = Math.min(dl, dr, dt, db);
          if (m === dl) x = c.x0 - r; else if (m === dr) x = c.x1 + r;
          else if (m === dt) z = c.z0 - r; else z = c.z1 + r;
        } else {
          const push = (r - d) / d;
          x += dx * push; z += dz * push;
        }
      }
    }
    return { x, z };
  }

  function lineOfSight(stage, x0, z0, x1, z1) {
    const d = Math.hypot(x1 - x0, z1 - z0);
    const n = Math.ceil(d / 0.22);
    for (let i = 1; i < n; i++) {
      const t = i / n;
      if (cellSolid(stage, x0 + (x1 - x0) * t, z0 + (z1 - z0) * t)) return false;
    }
    return true;
  }

  NS.LEVEL = {
    STAGES, THEMES, CS, WALL_H, GW, GH, buildStage, collide, cellSolid, lineOfSight,
    pathLength, pointOnPath
  };
})(window.NS);
