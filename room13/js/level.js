/* =========================================================================
   야간 당직 : 13호실  —  level.js
   세정고등학교 구관 3층 — 하나의 큰 맵 (복도 · 3-1/3-2/3-3 교실 · 매점 ·
   잠긴 교무실 · 음악실 · 동쪽 복도 · 13호실 철문) 절차 없는 고정 설계.
   벽·바닥·천장·문·사물함·소품·조명·충돌·구역(zones) 정보를 만든다.
   ========================================================================= */
(function (NS) {
  'use strict';
  const { M, Builder, box, locker, crate, chair, desk, pillar, pipeRun, poster,
    extinguisher, ceilingLight, exitSign, cable, cabinet, board, trash, rotY, cylinder } = NS.MESH;

  const CS = 1.5;
  const WALL_H = 3.0;
  const GW = 46, GH = 28;

  const wx = c => c * CS;
  const wz = c => c * CS;
  const cx = (x, y) => wx(x) + CS / 2;
  const cz = (x, y) => wz(y) + CS / 2;

  /* ---------------- 설계 ---------------- */
  // 방(내부 셀 범위) — x0,y0 ~ x1,y1 (포함)
  const ROOMS = [
    { id: 'store',  label: '매점',       r: [4, 4, 12, 10],  kind: 'store' },
    { id: 'office', label: '교무실',     r: [16, 4, 27, 10], kind: 'office' },
    { id: 'music',  label: '음악실',     r: [31, 4, 38, 10], kind: 'music' },
    { id: 'c1',     label: '3-1 교실',   r: [4, 15, 13, 23], kind: 'class' },
    { id: 'c2',     label: '3-2 교실',   r: [17, 15, 26, 23], kind: 'class' },
    { id: 'c3',     label: '3-3 교실',   r: [30, 15, 39, 23], kind: 'class' }
  ];
  const HALLS = [
    { id: 'hall', label: '구관 복도', r: [2, 12, 43, 13], kind: 'hall' },
    { id: 'east', label: '동쪽 복도', r: [40, 5, 42, 11], kind: 'hall' },
    { id: 'room13', label: '13호실', r: [40, 1, 42, 3], kind: 'room13' }
  ];
  // 문이 뚫린 셀
  const DOOR_CELLS = [
    [7, 11], [8, 11],           // 매점
    [21, 11], [22, 11],         // 교무실 (잠김)
    [34, 11], [35, 11],         // 음악실
    [8, 14], [9, 14],           // 3-1
    [21, 14], [22, 14],         // 3-2
    [34, 14], [35, 14],         // 3-3
    [41, 4]                     // 13호실 철문
  ];

  /* 초기 「13호실」 톤 — 깔끔한 폐교 타일 + 차가운 암청색 안개 + 선명한 형광등 */
  const THEME = {
    tint: [0.93, 0.99, 1.09],          // 푸르스름한 형광등 화이트
    fogCol: [0.050, 0.070, 0.108],     // 짙은 남색(Deep Navy) 안개
    amb: [0.192, 0.212, 0.250],        // 손전등을 꺼도 윤곽이 보이는 차가운 상향광
    fog: 0.032, wet: 0.10
  };

  const NOTES = [
    '야간 당직 일지 — 3층 순찰 중. 13호실 문은 절대 열지 말 것. 전원이 끊긴 뒤로 그 안에서 소리가 난다.',
    '비상전원 퓨즈가 전부 뽑혀 있다. 누가 뽑아 간 거지? 퓨즈 5개면 13호실 전원이 들어온다.',
    '교무실 열쇠는 매점 금고 옆에 둔다고 했다. 매점은 3층 서쪽 끝.',
    '손전등을 켜고 다니면 저것이 더 멀리서도 본다. 어둠에 눈을 맞춰.',
    '사물함에 숨으면 지나간다. 숨을 죽이고, 문 틈으로 보지 마.',
    '3-2 교실 책상 밑에 배터리를 숨겨 뒀다. 손전등이 죽으면 끝이다.'
  ];

  const rngFor = (seed) => {
    let s = seed >>> 0;
    return () => { s ^= s << 13; s >>>= 0; s ^= s >>> 17; s ^= s << 5; s >>>= 0; return (s >>> 0) / 4294967296; };
  };

  function hash2(a, b) {
    const s = Math.sin(a * 127.1 + b * 311.7) * 43758.5453;
    return s - Math.floor(s);
  }

  /* ---------------- 월드 생성 ---------------- */
  function buildStage(seed) {
    const rnd = rngFor(seed == null ? (Math.floor(Math.random() * 1e9) + 13) : seed);
    const g = new Uint8Array(GW * GH);
    const idx = (x, y) => y * GW + x;
    const inb = (x, y) => x >= 0 && y >= 0 && x < GW && y < GH;
    const walk = (x, y) => inb(x, y) && g[idx(x, y)] === 1;

    for (const r of ROOMS) for (let y = r.r[1]; y <= r.r[3]; y++) for (let x = r.r[0]; x <= r.r[2]; x++) g[idx(x, y)] = 1;
    for (const r of HALLS) for (let y = r.r[1]; y <= r.r[3]; y++) for (let x = r.r[0]; x <= r.r[2]; x++) g[idx(x, y)] = 1;
    for (const d of DOOR_CELLS) g[idx(d[0], d[1])] = 1;

    /* 구역(zone) 표 — 미니맵과 AI 위치 보고에 쓴다 */
    const zones = [];
    for (const r of ROOMS.concat(HALLS)) zones.push({ id: r.id, label: r.label, kind: r.kind, r: r.r.slice() });
    const zoneAt = (x, z) => {
      const gx = x / CS, gz = z / CS;
      for (const zo of zones) {
        if (gx >= zo.r[0] && gx <= zo.r[2] + 1 && gz >= zo.r[1] && gz <= zo.r[3] + 1) return zo;
      }
      return { id: 'hall', label: '구관 복도', kind: 'hall' };
    };

    /* ---------------- 재질/바닥 ---------------- */
    const b = new Builder();
    const lights = [], lockers = [], colliders = [], props = [], searchables = [], puddles = [];

    const solidAt = (x, y) => !walk(x, y);
    const wallFaceSkip = (x, y, dx, dy) => {
      // 13호실 철문 자리 — 포털 패널이 벽면과 같은 평면에 서므로 겹침을 막는다
      const nx = x + dx, ny = y + dy;
      if (ny === 4 && nx >= 40 && nx <= 42) return true;
      return false;
    };

    /* 바닥 · 천장 */
    for (let y = 0; y < GH; y++) for (let x = 0; x < GW; x++) {
      if (!walk(x, y)) continue;
      const z = zoneAt(cx(x, y), cz(x, y));
      const x0 = wx(x), x1 = wx(x + 1), z0 = wz(y), z1 = wz(y + 1);
      let blank = 0;
      for (let dy = -1; dy <= 1; dy++) for (let dx = -1; dx <= 1; dx++) if (!walk(x + dx, y + dy)) blank++;
      const ao = 0.74 + 0.26 * (1 - blank / 9);
      const fm = z.kind === 'class' ? M.WOOD : (z.kind === 'office' ? M.WOOD : (z.kind === 'store' ? M.TILE : M.FLOOR));
      b.quad([x0, 0, z1], [x1, 0, z1], [x1, 0, z0], [x0, 0, z0], [0, 1, 0],
        [x0, z1], [x1, z1], [x1, z0], [x0, z0], fm, ao);
      b.quad([x0, WALL_H, z0], [x1, WALL_H, z0], [x1, WALL_H, z1], [x0, WALL_H, z1], [0, -1, 0],
        [x0, z0], [x1, z0], [x1, z1], [x0, z1], M.CEIL, 0.55);
      // 물웅덩이 — 복도에 드문드문
      if (z.kind === 'hall' && (x * 13 + y * 29) % 11 === 0) {
        const px = cx(x, y) + ((x * 5) % 3 - 1) * 0.3, pz = cz(x, y) + ((y * 7) % 3 - 1) * 0.3;
        const pw = 0.8 + ((x * 7 + y * 3) % 5) * 0.14, ph = 0.7 + ((x * 3 + y * 11) % 4) * 0.18;
        b.quad([px - pw / 2, 0.012, pz + ph / 2], [px + pw / 2, 0.012, pz + ph / 2],
          [px + pw / 2, 0.012, pz - ph / 2], [px - pw / 2, 0.012, pz - ph / 2], [0, 1, 0],
          [0, 0], [pw, 0], [pw, ph], [0, ph], M.WATER, 1);
        puddles.push({ x: px, z: pz, w: pw, h: ph, a: 0.5 + ((x + y) % 4) * 0.1 });
      }
    }

    /* 벽 */
    const dirs = [[1, 0], [-1, 0], [0, 1], [0, -1]];
    for (let y = 0; y < GH; y++) for (let x = 0; x < GW; x++) {
      if (!walk(x, y)) continue;
      for (const [dx, dy] of dirs) {
        const nx = x + dx, ny = y + dy;
        if (!solidAt(nx, ny)) continue;
        if (wallFaceSkip(x, y, dx, dy)) continue;
        addWall(b, x, y, dx, dy, { x, y, dx, dy });
      }
    }

    /* ---------------- 깨진 창문 (복도 → 교실) ---------------- */
    const windows = [];
    const winGrid = new Uint8Array(GW * GH);
    const winRows = [[4, 13], [17, 26], [30, 39]];
    const pushWindow = (x, y) => {
      if (!walk(x, y) || !solidAt(x, y + 1)) return;      // 문 자리엔 창이 없다
      const zc = wz(y + 1), xc = cx(x, y);
      const x0 = xc - 0.52, x1 = xc + 0.52, y0 = 1.12, y1 = 2.50;
      const zo = zc - 0.022;
      const n = [0, 0, -1];
      b.quadV([x0, y0, zo], [x1, y0, zo], [x1, y1, zo], [x0, y1, zo], n,
        [x0, y0], [x1, y0], [x1, y1], [x0, y1], M.WINDOW, 1, 1, 1, 1);
      // 창틀 (금속)
      const fz = zc - 0.03;
      b.quadV([x0 - 0.04, y0 - 0.05, fz], [x1 + 0.04, y0 - 0.05, fz], [x1 + 0.04, y0 + 0.05, fz], [x0 - 0.04, y0 + 0.05, fz], n,
        [0, 0], [1, 0], [1, 0.1], [0, 0.1], M.METAL, 0.8);
      b.quadV([x0 - 0.04, y1 - 0.05, fz], [x1 + 0.04, y1 - 0.05, fz], [x1 + 0.04, y1 + 0.05, fz], [x0 - 0.04, y1 + 0.05, fz], n,
        [0, 0], [1, 0], [1, 0.1], [0, 0.1], M.METAL, 0.8);
      for (const xm of [x0 - 0.04, xc - 0.03, x1 + 0.04]) {
        b.quadV([xm, y0, fz], [xm + 0.06, y0, fz], [xm + 0.06, y1, fz], [xm, y1, fz], n,
          [0, 0], [0.1, 0], [0.1, 1], [0, 1], M.METAL, 0.85);
      }
      b.quadV([x0, (y0 + y1) * 0.5 - 0.03, fz], [x1, (y0 + y1) * 0.5 - 0.03, fz], [x1, (y0 + y1) * 0.5 + 0.03, fz], [x0, (y0 + y1) * 0.5 + 0.03, fz], n,
        [0, 0], [1, 0], [1, 0.1], [0, 0.1], M.METAL, 0.85);
      winGrid[y * GW + x] = 1;
      winGrid[(y + 1) * GW + x] = 1;   // 2D 레이캐스터는 벽 셀에서 창을 찾는다
      windows.push({ x: xc, z: zc, x0: x0, x1: x1, y0: y0, y1: y1 });
    };
    for (const wr of winRows) for (let x = wr[0]; x <= wr[1]; x++) pushWindow(x, 13);
    // 창가의 차가운 달빛 — 암청색 거리 안개의 근원
    for (let i = 0; i < windows.length; i += 3) {
      const w = windows[i];
      lights.push({
        x: w.x, y: 2.05, z: w.z - 0.45, color: [0.44, 0.64, 1.0], radius: 5.2,
        power: 0.62, flicker: 0.04, phase: rnd() * 6.28, spd: 0.6, kind: 'win'
      });
    }

    /* 13호실 철문 포털 */
    const door = {
      x: cx(41, 4), z: wz(4), dirX: 0, dirZ: -1, width: 3.0,
      open: false, angle: 0, t: 0, number: 13, final: true, kind: 'iron'
    };
    buildPortal(b, door);
    door.col = { x0: door.x - 0.84, x1: door.x + 0.84, z0: door.z - 0.3, z1: door.z + 0.3, h: 2.3, kind: 'irondoor' };
    colliders.push(door.col);
    // 문 위 표찰(13)은 포털이 만든다 (plate 100+13)
    // 철문 잠금 표시 — 전원이 들어오면 초록으로 바뀌는 램프 (조명은 game 이 켠다)
    const fuseBox = { x: door.x + 1.18, z: wz(4) + 0.16, y: 1.55 };
    b.quad([fuseBox.x - 0.22, fuseBox.y - 0.3, fuseBox.z], [fuseBox.x + 0.22, fuseBox.y - 0.3, fuseBox.z],
      [fuseBox.x + 0.22, fuseBox.y + 0.3, fuseBox.z], [fuseBox.x - 0.22, fuseBox.y + 0.3, fuseBox.z],
      [0, 0, -1], [0, 0], [1, 0], [1, 1], [0, 1], M.METAL, 1);
    for (let i = 0; i < 5; i++) {
      b.quad([fuseBox.x - 0.16 + i * 0.08, fuseBox.y + 0.05, fuseBox.z + 0.012], [fuseBox.x - 0.13 + i * 0.08, fuseBox.y + 0.05, fuseBox.z + 0.012],
        [fuseBox.x - 0.13 + i * 0.08, fuseBox.y + 0.2, fuseBox.z + 0.012], [fuseBox.x - 0.16 + i * 0.08, fuseBox.y + 0.2, fuseBox.z + 0.012],
        [0, 0, -1], [0, 0], [1, 0], [1, 1], [0, 1], 100 + 13, 1);
    }

    /* 교무실 철창 (잠김) */
    const gate = { x: cx(21, 11) + CS / 2, z: wz(11), dirX: 0, dirZ: 1, width: 3.0, open: false, t: 0, kind: 'gate' };
    gate.x = wx(21) + CS;               // 21~23 셀 경계, 폭 3.0 의 중심
    gate.col = { x0: gate.x - 1.46, x1: gate.x + 1.46, z0: gate.z - 0.16, z1: gate.z + 0.16, h: 2.3, kind: 'gate' };
    colliders.push(gate.col);
    buildGateFrame(b, gate);

    /* ---------------- 조명 ---------------- */
    // 복도 형광등
    const hallLights = [4.5, 10.5, 16.5, 22.5, 28.5, 34.5, 40.5, 46.5, 52.5, 58.5];
    for (let i = 0; i < hallLights.length; i++) {
      const x = hallLights[i], z = wz(13);
      ceilingLight(b, x, z, 1.3, Math.PI / 2, true);
      lights.push({
        x: x, y: 2.72, z: z, color: [0.92, 0.96, 1.0], radius: 7.2,
        power: 2.9, flicker: i === 5 ? 0.42 : (i === 2 ? 0.88 : 1.0),
        phase: rnd() * 9, spd: 0.7 + rnd() * 1.2, kind: 'ceil',
        fixture: { yaw: Math.PI / 2, len: 1.3 }
      });
    }
    // 동쪽 복도
    for (const zz of [8.5, 13.5, 17.0]) {
      ceilingLight(b, wx(41) + CS / 2, zz, 1.2, 0, true);
      lights.push({ x: wx(41) + CS / 2, y: 2.72, z: zz, color: [0.9, 0.95, 1.0], radius: 6.0,
        power: 2.2, flicker: zz > 16 ? 0.5 : 0.95, phase: rnd() * 8, spd: 1.1, kind: 'ceil',
        fixture: { yaw: 0, len: 1.2 } });
    }
    // 13호실 철문 위의 깜 박이는 등 — 문의 윤곽은 어둠 속에서도 남는다
    ceilingLight(b, door.x, wz(4) + 0.55, 1.15, 0, true);
    lights.push({ x: door.x, y: 2.72, z: wz(4) + 0.55, color: [0.90, 0.95, 1.0], radius: 4.6,
      power: 1.25, flicker: 0.72, phase: 1.7, spd: 1.9, kind: 'ceil',
      fixture: { yaw: 0, len: 1.15 } });
    // 13호실 앞 붉은 비상등 + 유도등
    exitSign(b, door.x - 0.02, 2.62, wz(4) + 0.5, 0, 0.52);
    lights.push({ x: door.x, y: 2.62, z: wz(4) + 0.5, color: [0.25, 1.0, 0.45], radius: 2.6, power: 0.5, flicker: 0.08, phase: 0, spd: 1, kind: 'sign' });
    for (const sx of [-1.3, 1.3]) {
      box(b, door.x + sx, 2.45, wz(4) + 0.42, 0.16, 0.22, 0.1, 0, M.EXIT_RED, 1);
      lights.push({ x: door.x + sx, y: 2.45, z: wz(4) + 0.42, color: [1.0, 0.12, 0.1], radius: 4.2, power: 0.5, flicker: 0.35, phase: rnd() * 9, spd: 1.6, kind: 'red' });
    }
    // 매점 — 형광등 하나 깜빡임
    ceilingLight(b, wx(8) + CS / 2, wz(7) + CS / 2, 1.3, 0, true);
    lights.push({ x: wx(8) + CS / 2, y: 2.72, z: wz(7) + CS / 2, color: [1.0, 0.97, 0.88], radius: 7.6, power: 2.6, flicker: 0.86, phase: 2.2, spd: 1.4, kind: 'ceil', fixture: { yaw: 0, len: 1.3 } });
    // 교무실 — 꺼진 등 (아주 약한 비상등만)
    lights.push({ x: wx(21) + CS / 2, y: 2.7, z: wz(7) + CS / 2, color: [0.35, 0.42, 0.5], radius: 5.0, power: 0.30, flicker: 0.2, phase: 3.1, spd: 0.8, kind: 'ceil' });
    // 음악실
    ceilingLight(b, wx(34) + CS / 2, wz(7) + CS / 2, 1.2, 0, true);
    lights.push({ x: wx(34) + CS / 2, y: 2.72, z: wz(7) + CS / 2, color: [0.94, 0.96, 1.0], radius: 6.4, power: 1.9, flicker: 0.7, phase: 1.1, spd: 1.0, kind: 'ceil', fixture: { yaw: 0, len: 1.2 } });
    // 교실 — 각 교실 깜빡이는 등 + 비상등
    const classLights = [
      { x: wx(8) + CS / 2, z: wz(19) + CS / 2, p: 2.1, f: 0.55 },
      { x: wx(21) + CS / 2, z: wz(19) + CS / 2, p: 1.7, f: 0.35 },
      { x: wx(34) + CS / 2, z: wz(19) + CS / 2, p: 2.0, f: 0.62 }
    ];
    for (const c of classLights) {
      ceilingLight(b, c.x, c.z, 1.3, 0, true);
      lights.push({ x: c.x, y: 2.72, z: c.z, color: [0.95, 0.98, 0.9], radius: 7.4, power: c.p, flicker: c.f, phase: rnd() * 6, spd: 1.3, kind: 'ceil', fixture: { yaw: 0, len: 1.3 } });
    }
    // 형광등 화사함은 유지하되 하얗게 타지 않게 전체 파워를 낮추고,
    // 빛 웅덩이가 또렷하게 보이도록 반경을 좁힌다
    for (const l of lights) if (l.kind === 'ceil') { l.power *= 0.56; l.radius *= 0.60; }

    /* ---------------- 사물함 (은신) ---------------- */
    const placeLocker = (x, z, yaw) => {
      const id = lockers.length;
      locker(b, x, z, yaw, id + 1);
      const f = rotY(0, 0.62, yaw);
      lockers.push({ x, z, yaw, fx: x + f[0], fz: z + f[1], id });
      colliders.push({ x0: x - 0.52, x1: x + 0.52, z0: z - 0.52, z1: z + 0.52, h: 2.0, kind: 'locker', id });
    };
    const hallZ = wz(12) + 0.27;          // 복도 북쪽 벽 앞
    const hallZ2 = wz(14) - 0.27;         // 복도 남쪽 벽 앞
    for (const x of [6.6, 9.4, 13.9, 18.4, 24.9, 30.2, 36.6, 42.6, 48.0, 54.0]) placeLocker(x, hallZ, 0);
    for (const x of [8.0, 15.2, 26.4, 33.0, 45.0, 51.0, 57.2]) placeLocker(x, hallZ2, Math.PI);
    for (const z of [9.6, 15.4]) placeLocker(wx(40) + 0.27, z + 1.5, -Math.PI / 2);
    for (const z of [8.4, 14.2]) placeLocker(wx(43) - 0.27, z, Math.PI / 2);
    // 교실 뒤 사물함
    for (const x of [wx(5) + 0.28, wx(6) + 0.28]) placeLocker(x, wz(22) + CS / 2, Math.PI / 2);

    /* ---------------- 소품 ---------------- */
    const addProp = (kind, x, z, yaw, rad) => {
      props.push({ kind, x, z, yaw });
      const r = rad == null ? (kind === 'desk' ? 0.7 : kind === 'shelf' ? 0.55 : kind === 'board' ? 0.25 : 0.45) : rad;
      if (r > 0) colliders.push({ x0: x - r, x1: x + r, z0: z - r, z1: z + r, h: 1.0, kind });
    };
    const chairAt = (x, z, yaw, tipped) => {
      chair(b, x, z, yaw || 0, !!tipped);
      props.push({ kind: 'chair', x, z, yaw: yaw || 0 });
    };
    const deskAt = (x, z, yaw) => {
      desk(b, x, z, yaw || 0);
      props.push({ kind: 'desk', x, z, yaw: yaw || 0 });
      colliders.push({ x0: x - 0.68, x1: x + 0.68, z0: z - 0.4, z1: z + 0.4, h: 0.9, kind: 'desk' });
    };

    /* 교실 가구 — 책상 3열 x 2줄 */
    for (const room of ROOMS) {
      if (room.kind !== 'class') continue;
      const x0 = wx(room.r[0]), z0 = wz(room.r[1]);
      for (let i = 0; i < 3; i++) for (let j = 0; j < 2; j++) {
        const x = x0 + 3.0 + i * 2.6 + (j % 2) * 0.0;
        const z = z0 + 3.0 + j * 3.4;
        deskAt(x, z, 0);
        chairAt(x, z + 1.05, Math.PI, rnd() > 0.82);
      }
      // 칠판
      board(b, x0 + 6.4, 1.72, wz(room.r[1]) + 0.05, 0, 1.4, 0.8);
      // 창가 소품
      addProp('trash', x0 + 1.0, wz(room.r[3]) + 1.1, 0, 0.3);
      addProp('crate', x0 + 1.0, wz(room.r[1]) + 1.0, 0.4, 0.5);
      if (rnd() > 0.5) addProp('ext', x0 + 11.9, wz(room.r[1]) + 1.1, 0, 0.25);
    }

    /* 매점 — 진열대 · 계산대 · 상자 */
    {
      const x0 = wx(4), z0 = wz(4);
      for (let i = 0; i < 3; i++) {
        const x = x0 + 3.0 + i * 3.4;
        addProp('shelf', x, z0 + 3.2, 0, 0.62);
        shelfMesh(b, x, z0 + 3.2, 0);
        if (i === 1) addProp('shelf', x, z0 + 9.0, 0, 0.62), shelfMesh(b, x, z0 + 9.0, 0);
      }
      addProp('desk', x0 + 2.4, z0 + 9.4, Math.PI / 2, 0.7);   // 계산대
      addProp('crateStack', x0 + 12.0, z0 + 1.6, 0, 0.55);
      crateStackMesh(b, x0 + 12.0, z0 + 1.6, 0);
      addProp('trash', x0 + 1.1, z0 + 1.2, 0, 0.3);
      board(b, x0 + 7.6, 1.9, z0 + 0.05, 0, 1.1, 0.7);
    }

    /* 교무실 — 책상 · 서류 캐비닛 · 칠판 */
    {
      const x0 = wx(16), z0 = wz(4);
      for (let i = 0; i < 3; i++) deskAt(x0 + 3.2 + i * 4.2, z0 + 3.6, 0);
      for (let i = 0; i < 2; i++) deskAt(x0 + 4.4 + i * 5.0, z0 + 7.3, Math.PI);
      addProp('cabinet', x0 + 1.1, z0 + 8.8, Math.PI / 2, 0.6);
      cabinet(b, x0 + 1.1, z0 + 8.8, Math.PI / 2);
      board(b, x0 + 8.0, 1.75, z0 + 0.05, 0, 1.3, 0.8);
      addProp('trash', x0 + 15.6, z0 + 1.2, 0, 0.3);
    }

    /* 음악실 — 의자 · 악보대 · 피아노 */
    {
      const x0 = wx(31), z0 = wz(4);
      for (let i = 0; i < 4; i++) for (let j = 0; j < 2; j++) chairAt(x0 + 2.6 + i * 1.7, z0 + 3.2 + j * 2.6, 0, rnd() > 0.7);
      pianoMesh(b, x0 + 4.6, z0 + 8.6, 0);
      addProp('piano', x0 + 4.6, z0 + 8.6, 0, 0.9);
      addProp('crate', x0 + 9.6, z0 + 1.4, 0.7, 0.5);
      board(b, x0 + 4.0, 1.8, z0 + 0.05, 0, 1.2, 0.8);
    }

    /* ---------------- 수색 캐비닛 ---------------- */
    const cabSpots = [
      { x: wx(11) + CS / 2, z: wz(10) - 0.32, zid: 'store' },
      { x: wx(25) + CS / 2, z: wz(10) - 0.32, zid: 'office' },
      { x: wx(37) + CS / 2, z: wz(10) - 0.32, zid: 'music' },
      { x: wx(12) + CS / 2, z: wz(23) + 1.05, zid: 'c1' },
      { x: wx(25) + CS / 2, z: wz(23) + 1.05, zid: 'c2' },
      { x: wx(38) + CS / 2, z: wz(23) + 1.05, zid: 'c3' },
      { x: wx(43) - 0.32, z: wz(10), zid: 'east' }
    ];
    let batteryLeft = 3;
    for (let i = 0; i < cabSpots.length; i++) {
      const s = cabSpots[i];
      const yaw = s.x > wx(42) ? Math.PI / 2 : (s.z < wz(15) ? Math.PI : 0);
      cabinet(b, s.x, s.z, yaw);
      colliders.push({ x0: s.x - 0.56, x1: s.x + 0.56, z0: s.z - 0.44, z1: s.z + 0.44, h: 1.7, kind: 'cabinet' });
      const loot = batteryLeft > 0 ? 'battery' : (i % 2 ? 'note' : 'empty');
      if (loot === 'battery') batteryLeft--;
      searchables.push({ id: i, x: s.x, z: s.z, yaw, loot, note: NOTES[i % NOTES.length], searched: false });
    }

    /* ---------------- 벽 장식 ---------------- */
    let signCount = 0;
    for (let x = 3; x < 43 && signCount < 16; x += 3) {
      const px = wx(x) + CS / 2;
      if (walk(x, 11)) continue;
      const yaw = 0;
      const kind = signCount % 3 === 0 ? 'sign' : 'frame';
      poster(b, px, 1.78, wz(12) + 0.03, yaw, kind === 'sign' ? 0.44 : 0.52, kind === 'sign' ? 0.3 : 0.4, kind);
      signCount++;
    }
    // 복도 배관
    pipeRun(b, wx(23), 2.66, wz(12) + 0.55, 58, 'x', 0.055);
    cable(b, wx(23), 2.34, wz(12) + 0.55, 58, 'x');

    /* ---------------- 퓨즈 · 열쇠 · 배터리 자리 ---------------- */
    const fuseSpots = [
      { x: 9.5, z: cz(3, 12), zone: 'hall' },
      { x: 24.0, z: cz(3, 13), zone: 'hall' },
      { x: 41.0, z: cz(3, 13), zone: 'hall' },
      { x: wx(6) + CS / 2, z: wz(17) + 2.0, zone: 'c1' },
      { x: wx(20) + CS / 2, z: wz(17) + 3.4, zone: 'c2' },
      { x: wx(33) + CS / 2, z: wz(17) + 2.0, zone: 'c3' },
      { x: wx(34) + CS / 2, z: wz(6) + 1.0, zone: 'music' },
      { x: wx(6) + CS / 2, z: wz(8) + 0.6, zone: 'store' },
      { x: wx(41) + CS / 2, z: wz(9) + 0.75, zone: 'east' }
    ];
    const officeFuseSpots = [
      { x: wx(18) + CS / 2, z: wz(6) + 0.9, zone: 'office' },
      { x: wx(24) + CS / 2, z: wz(9) + 0.2, zone: 'office' },
      { x: wx(26) + CS / 2, z: wz(6) + 1.2, zone: 'office' }
    ];
    const keySpots = [
      { x: wx(6) + CS / 2, z: wz(9) + 0.4, zone: 'store' },
      { x: wx(10) + CS / 2, z: wz(7) + 1.2, zone: 'store' },
      { x: wx(11) + CS / 2, z: wz(9) + 0.5, zone: 'store' }
    ];
    const batterySpots = [
      { x: wx(9) + CS / 2, z: wz(22) + 1.2 },
      { x: wx(22) + CS / 2, z: wz(22) + 1.2 },
      { x: wx(35) + CS / 2, z: wz(22) + 1.2 },
      { x: wx(37) + CS / 2, z: wz(9) + 0.4 }
    ];

    /* ---------------- 순찰 지점 ---------------- */
    const patrol = [
      { x: 6.0, z: cz(3, 12), zone: 'hall' },
      { x: 12.0, z: cz(3, 13), zone: 'hall' },
      { x: 18.0, z: cz(3, 12), zone: 'hall' },
      { x: 25.0, z: cz(3, 13), zone: 'hall' },
      { x: 33.0, z: cz(3, 12), zone: 'hall' },
      { x: 40.0, z: cz(3, 13), zone: 'hall' },
      { x: 48.0, z: cz(3, 12), zone: 'hall' },
      { x: 56.0, z: cz(3, 13), zone: 'hall' },
      { x: wx(41) + CS / 2, z: wz(10) + 0.6, zone: 'east' },
      { x: wx(41) + CS / 2, z: wz(8), zone: 'east' },
      { x: door.x, z: wz(4) + 1.4, zone: 'east' },
      { x: wx(8) + CS / 2, z: wz(7) + CS / 2, zone: 'store' },
      { x: wx(34) + CS / 2, z: wz(7) + CS / 2, zone: 'music' },
      { x: wx(8) + CS / 2, z: wz(20) + CS / 2, zone: 'c1' },
      { x: wx(21) + CS / 2, z: wz(20) + CS / 2, zone: 'c2' },
      { x: wx(34) + CS / 2, z: wz(20) + CS / 2, zone: 'c3' }
    ];
    const officePatrol = [
      { x: wx(18) + CS / 2, z: wz(7) + CS / 2, zone: 'office' },
      { x: wx(25) + CS / 2, z: wz(8) + CS / 2, zone: 'office' }
    ];

    /* ---------------- 메시 ---------------- */
    const mesh = {
      pos: new Float32Array(b.pos), nrm: new Float32Array(b.nrm),
      uv: new Float32Array(b.uv), mat: new Float32Array(b.mat), ao: new Float32Array(b.ao)
    };

    const spawn = { x: wx(3) + CS / 2, z: wz(12) + CS / 2 + 0.4, yaw: Math.PI / 2 };
    const path = [
      { x: wx(3), z: cz(3, 12) }, { x: wx(40), z: cz(3, 12) },
      { x: wx(41) + CS / 2, z: wz(10) }, { x: door.x, z: wz(4) }
    ];

    return {
      kind: 'room13', seed: seed, g, GW, GH, CS, WALL_H, wet: THEME.wet,
      spawn, path, totalLength: 1,
      door, gate, fuseBox,
      mesh, lights, lockers, colliders, props, searchables, puddles,
      zones, zoneAt,
      fuseSpots, officeFuseSpots, keySpots, batterySpots,
      patrol, officePatrol,
      tint: THEME.tint, fogCol: THEME.fogCol, amb: THEME.amb, fog: THEME.fog,
      windows: windows, winGrid: winGrid,
      walk, solidAt
    };
  }

  /* ---------------- 포털 (13호실 철문) ---------------- */
  function buildPortal(b, door) {
    const { x, z, dirX, dirZ, width } = door;
    const H = WALL_H, openW = 1.62, openH = 2.34;
    const ax = -dirZ, az = dirX;
    const half = width / 2;
    const P = (t, y) => [x + ax * t, y, z + az * t];
    const nIn = [-dirX, 0, -dirZ];
    for (const sgn of [-1, 1]) {
      const t0 = sgn * half, t1 = sgn * openW / 2;
      b.quadV(P(t0, 0), P(t1, 0), P(t1, H), P(t0, H), nIn,
        [Math.abs(t0), 0], [Math.abs(t1), 0], [Math.abs(t1), H], [Math.abs(t0), H], M.WALL, 0.7, 0.7, 1, 1);
    }
    b.quadV(P(-openW / 2, openH), P(openW / 2, openH), P(openW / 2, H), P(-openW / 2, H), nIn,
      [0, openH], [openW, openH], [openW, H], [0, H], M.WALL, 0.9, 0.9, 1, 1);
    // 철문 틀
    for (const sgn of [-1, 1]) {
      const t = sgn * openW / 2;
      b.quad(P(t - 0.07, 0), P(t + 0.07, 0), P(t + 0.07, openH + 0.06), P(t - 0.07, openH + 0.06), nIn,
        [0, 0], [0.14, 0], [0.14, openH], [0, openH], M.METAL, 0.8);
    }
    b.quad(P(-openW / 2, openH), P(openW / 2, openH), P(openW / 2, openH + 0.1), P(-openW / 2, openH + 0.1), nIn,
      [0, 0], [openW, 0], [openW, 0.1], [0, 0.1], M.METAL, 0.85);
    // 문턱
    b.quadV(P(-openW / 2, 0.01), P(openW / 2, 0.01), P(openW / 2, 0.07), P(-openW / 2, 0.07), [0, 1, 0],
      [0, 0], [openW, 0], [openW, 0.3], [0, 0.3], M.METAL, 0.6);
    // 너머 13호실 — 바닥 / 벽
    const dep = 3.2;
    const b0 = [x + dirX * 0.02, z + dirZ * 0.02], b1 = [x + dirX * dep, z + dirZ * dep];
    const W = openW;
    b.quad([b1[0] - ax * W / 2, 0, b1[1] - az * W / 2], [b0[0] - ax * W / 2, 0, b0[1] - az * W / 2],
      [b0[0] + ax * W / 2, 0, b0[1] + az * W / 2], [b1[0] + ax * W / 2, 0, b1[1] + az * W / 2],
      [0, 1, 0], [0, 0], [dep, 0], [dep, W], [0, W], M.WOOD, 0.6);
    b.quad([b0[0] - ax * W / 2, H, b0[1] - az * W / 2], [b1[0] - ax * W / 2, H, b1[1] - az * W / 2],
      [b1[0] + ax * W / 2, H, b1[1] + az * W / 2], [b0[0] + ax * W / 2, H, b0[1] + az * W / 2], [0, -1, 0],
      [0, 0], [dep, 0], [dep, W], [0, W], M.CEIL, 0.4);
    for (const sgn of [-1, 1]) {
      const ox = ax * sgn * W / 2, oz = az * sgn * W / 2;
      b.quadV([b0[0] + ox, 0, b0[1] + oz], [b1[0] + ox, 0, b1[1] + oz],
        [b1[0] + ox, H, b1[1] + oz], [b0[0] + ox, H, b0[1] + oz], [-ax * sgn, 0, -az * sgn],
        [0, 0], [dep, 0], [dep, H], [0, H], M.WALL, 0.6, 0.6, 1, 1);
    }
    b.quad([b1[0] + ax * W / 2, 0, b1[1] + az * W / 2], [b1[0] - ax * W / 2, 0, b1[1] - az * W / 2],
      [b1[0] - ax * W / 2, H, b1[1] - az * W / 2], [b1[0] + ax * W / 2, H, b1[1] + az * W / 2],
      [-dirX, 0, -dirZ], [0, 0], [W, 0], [W, H], [0, H], M.PLASTER, 0.6);
    // 문 위 표찰 13
    NS.MESH.plate(b, x, 2.52, z + 0.06, 0.46, 0.24, 0, 13);
    b.quad(P(-0.34, 2.82), P(0.34, 2.82), P(0.34, 2.96), P(-0.34, 2.96), nIn,
      [0, 0], [1, 0], [1, 1], [0, 1], M.EXIT_GREEN, 1);
  }

  /* ---------------- 교무실 철창 틀 ---------------- */
  function buildGateFrame(b, gate) {
    const x = gate.x, z = gate.z, W = 2.96, H = 2.34;
    // 양쪽 기둥
    for (const s of [-1, 1]) box(b, x + s * (W / 2 + 0.07), H / 2, z, 0.14, H, 0.16, 0, M.METAL, 0.9);
    box(b, x, H + 0.06, z, W + 0.3, 0.12, 0.18, 0, M.METAL, 0.9);
    // 위쪽 잠금 표시판
    NS.MESH.plate(b, x, 2.62, z + 0.1, 0.5, 0.22, 0, 0);
  }

  /* ---------------- 확장 소품 ---------------- */
  function shelfMesh(b, x, z, yaw) {
    // 매점 진열대 — 3단 + 물건
    const W = 1.9, H = 1.7, D = 0.55;
    box(b, x, 0.05, z, W, 0.1, D, yaw, M.METAL, 0.7);
    for (let i = 0; i < 3; i++) {
      box(b, x, 0.5 + i * 0.55, z, W, 0.05, D, yaw, M.METAL, 0.85);
      for (let k = 0; k < 5; k++) {
        const ox = (k / 4 - 0.5) * (W - 0.35);
        const h = 0.14 + hash2(k * 3.1 + i, x) * 0.12;
        box(b, x + ox, 0.55 + i * 0.55 + h / 2, z + 0.02, 0.28, h, D * 0.62, yaw, k % 3 === 0 ? M.PAPER : (k % 3 === 1 ? M.FABRIC : M.BRASS), 0.95);
      }
    }
    for (const s of [-1, 1]) box(b, x + s * W / 2, H / 2, z, 0.05, H, D, yaw, M.METAL, 0.75);
  }
  function crateStackMesh(b, x, z, yaw) {
    crate(b, x, z, yaw, 0.8);
    const q = rotY(0.2, 0.12, yaw);
    crate(b, x + q[0], z + q[1], yaw + 0.4, 0.58);
  }
  function pianoMesh(b, x, z, yaw) {
    // 낡은 업라이트 피아노
    box(b, x, 0.62, z, 1.45, 1.24, 0.6, yaw, M.WOOD, 0.9);
    box(b, x, 1.26, z, 1.5, 0.08, 0.66, yaw, M.WOOD, 1);
    box(b, x, 0.74, z + 0.34, 1.3, 0.08, 0.22, yaw, M.PAPER, 1);
    for (let i = 0; i < 8; i++) box(b, x - 0.56 + i * 0.16, 0.80, z + 0.34, 0.12, 0.04, 0.14, yaw, M.SHADOW, 0.8);
    const p = rotY(0, 0.34, yaw);
    box(b, x + p[0], 0.44, z + p[1], 0.8, 0.06, 0.32, yaw, M.WOOD, 0.85);
  }

  /* ---------------- 벽면 ---------------- */
  function addWall(b, x, y, dx, dy, deco) {
    const x0 = wx(x), x1 = wx(x + 1), z0 = wz(y), z1 = wz(y + 1);
    const H = WALL_H;
    let p0, p1, n;
    if (dx === 1) { p0 = [x1, z0]; p1 = [x1, z1]; n = [-1, 0, 0]; }
    else if (dx === -1) { p0 = [x0, z1]; p1 = [x0, z0]; n = [1, 0, 0]; }
    else if (dy === 1) { p0 = [x1, z1]; p1 = [x0, z1]; n = [0, 0, -1]; }
    else { p0 = [x0, z0]; p1 = [x1, z0]; n = [0, 0, 1]; }
    const len = Math.hypot(p1[0] - p0[0], p1[1] - p0[1]);
    // 하단 타일
    b.quadV([p0[0], 0, p0[1]], [p1[0], 0, p1[1]], [p1[0], 1.06, p1[1]], [p0[0], 1.06, p0[1]], n,
      [0, 0], [len, 0], [len, 1.06], [0, 1.06], M.TILE, 0.42, 0.42, 0.86, 0.86);
    // 걸레받이
    b.quadV([p0[0], 0, p0[1]], [p1[0], 0, p1[1]], [p1[0], 0.14, p1[1]], [p0[0], 0.14, p0[1]], n,
      [0, 0], [len, 0], [len, 0.14], [0, 0.14], M.METAL, 0.3, 0.3, 0.6, 0.6);
    // 상단 콘크리트
    b.quadV([p0[0], 1.06, p0[1]], [p1[0], 1.06, p1[1]], [p1[0], H, p1[1]], [p0[0], H, p0[1]], n,
      [0, 1.06], [len, 1.06], [len, H], [0, H], M.WALL, 0.86, 0.86, 0.95, 0.95);
    // 상부 몰딩
    b.quadV([p0[0], H - 0.09, p0[1]], [p1[0], H - 0.09, p1[1]], [p1[0], H, p1[1]], [p0[0], H, p0[1]], n,
      [0, 0], [len, 0], [len, 0.09], [0, 0.09], M.METAL, 0.75, 0.75, 0.7, 0.7);

    /* 디테일 데칼 — 벽지 벗겨짐 · 물얼룩 · 낙서 · 금 */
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
    /* 깨끗한 벽 — 벗겨짐·물얼룩은 아주 드물게만, 낙서·금은 소수 */
    if (h1 > 0.90) {
      const t0 = 0.24 + h2 * 0.3;
      const base = 1.30 + h1 * 0.16;
      const top = 2.5 - h2 * 0.16;
      quadT(t0, Math.min(1, t0 + 0.2), base - 0.05, top + 0.04, M.PLASTER, h1 * 2);
      const strips = 2 + ((h1 * 10) | 0) % 2;
      for (let k = 0; k < strips; k++) {
        const a0 = t0 + (k / strips) * 0.2;
        const w = 0.2 / strips - 0.01;
        quadT(a0, Math.min(1, a0 + w), base + 0.04, top - 0.05, M.WALLPAPER, h1 * 3 + k);
      }
    }
    if (h2 > 0.88) {
      const t0 = 0.3 + h1 * 0.42;
      quadT(t0, Math.min(1, t0 + 0.26), 2.1 + h2 * 0.2, 2.88, M.STAIN, h2 * 2);
    }
    if (h1 > 0.86 && h2 > 0.62) {
      const a0 = 0.2 + h2 * 0.36;
      const yy = 1.2 + h1 * 0.14;
      quadT(a0, Math.min(1, a0 + 0.16), yy, yy + 0.03, M.GRAFFITI, h1);
    }
    if (h2 > 0.93) {
      const t0 = 0.5 + h1 * 0.3;
      quadT(t0, Math.min(1, t0 + 0.03), 0.3, 1.6 + h1 * 0.4, M.CRACK, 0);
    }
  }

  /* ---------------- 충돌 / 시야 ---------------- */
  function cellSolid(stage, x, z) {
    const gx = Math.floor(x / CS), gy = Math.floor(z / CS);
    if (gx < 0 || gy < 0 || gx >= GW || gy >= GH) return true;
    return stage.g[gy * GW + gx] !== 1;
  }

  function collide(stage, x, z, r) {
    for (let iter = 0; iter < 3; iter++) {
      const cx0 = Math.floor((x - r) / CS), cx1 = Math.floor((x + r) / CS);
      const cz0 = Math.floor((z - r) / CS), cz1 = Math.floor((z + r) / CS);
      for (let cy = cz0; cy <= cz1; cy++) for (let cxx = cx0; cxx <= cx1; cxx++) {
        const t = (cxx < 0 || cy < 0 || cxx >= GW || cy >= GH) ? 0 : stage.g[cy * GW + cxx];
        if (t === 1) continue;
        const rx0 = cxx * CS, rx1 = rx0 + CS, rz0 = cy * CS, rz1 = rz0 + CS;
        const nx = Math.max(rx0, Math.min(x, rx1)), nz = Math.max(rz0, Math.min(z, rz1));
        let dx = x - nx, dz = z - nz;
        const d2 = dx * dx + dz * dz;
        if (d2 < r * r) {
          const d = Math.sqrt(d2);
          if (d < 1e-5) {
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
    for (const c of stage.colliders) {
      if (c.off) continue;
      const nx = Math.max(c.x0, Math.min(x, c.x1)), nz = Math.max(c.z0, Math.min(z, c.z1));
      let dx = x - nx, dz = z - nz;
      const d2 = dx * dx + dz * dz;
      if (d2 < r * r) {
        const d = Math.sqrt(d2);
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

  /* ---------------- 길찾기 (BFS + 시야 평활화) ---------------- */
  const NB = [[1, 0], [-1, 0], [0, 1], [0, -1], [1, 1], [1, -1], [-1, 1], [-1, -1]];
  function navPath(stage, sx, sz, tx, tz) {
    if (!stage) return null;
    const g = stage.g;
    const s0 = [Math.floor(sx / CS), Math.floor(sz / CS)];
    let t0 = [Math.floor(tx / CS), Math.floor(tz / CS)];
    const ok = (p) => p[0] >= 0 && p[1] >= 0 && p[0] < GW && p[1] < GH && g[p[1] * GW + p[0]] === 1;
    if (!ok(t0)) {
      // 목표가 벽이면 가장 가까운 통행 셀
      let best = null, bd = 1e9;
      for (let y = 0; y < GH; y++) for (let x = 0; x < GW; x++) {
        if (g[y * GW + x] !== 1) continue;
        const d = Math.hypot(x - t0[0], y - t0[1]);
        if (d < bd) { bd = d; best = [x, y]; }
      }
      if (!best) return null;
      t0 = best;
    }
    if (!ok(s0)) return [{ x: tx, z: tz }];
    const N = GW * GH;
    const prev = new Int32Array(N).fill(-1);
    const q = new Int32Array(N);
    let qh = 0, qt = 0;
    const sI = s0[1] * GW + s0[0], tI = t0[1] * GW + t0[0];
    prev[sI] = sI; q[qt++] = sI;
    let found = false;
    while (qh < qt) {
      const cur = q[qh++];
      if (cur === tI) { found = true; break; }
      const cx0 = cur % GW, cy0 = (cur / GW) | 0;
      for (const [dx, dy] of NB) {
        const nx = cx0 + dx, ny = cy0 + dy;
        if (nx < 0 || ny < 0 || nx >= GW || ny >= GH) continue;
        if (g[ny * GW + nx] !== 1) continue;
        // 대각선 모서리 끼기 방지
        if (dx && dy && (g[cy0 * GW + nx] !== 1 || g[ny * GW + cx0] !== 1)) continue;
        const ni = ny * GW + nx;
        if (prev[ni] !== -1) continue;
        prev[ni] = cur;
        q[qt++] = ni;
      }
    }
    if (!found) return null;
    const cells = [];
    let cur = tI;
    let guard = 0;
    while (cur !== sI && guard++ < 4000) { cells.push([cur % GW, (cur / GW) | 0]); cur = prev[cur]; }
    cells.reverse();
    const pts = cells.map(c => ({ x: c[0] * CS + CS / 2, z: c[1] * CS + CS / 2 }));
    // 시야 기반 평활화 (지그재그 제거)
    const out = [];
    let i = 0;
    while (i < pts.length) {
      let j = Math.min(pts.length - 1, i + 8);
      let pick = i;
      while (j > i) {
        if (lineOfSight(stage, i === 0 ? sx : pts[i].x, i === 0 ? sz : pts[i].z, pts[j].x, pts[j].z)) { pick = j; break; }
        j--;
      }
      out.push(pts[pick]);
      i = pick + 1;
    }
    return out.length ? out : [{ x: tx, z: tz }];
  }

  NS.LEVEL = {
    CS, WALL_H, GW, GH, buildStage, collide, cellSolid, lineOfSight, navPath,
    NOTES, ROOMS, HALLS
  };
})(window.NS);
