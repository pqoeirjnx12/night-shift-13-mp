/* 플레이타임 : 블루 핸드 — 챕터 1 「A Tight Squeeze」 원작 동선 지도 (v5) */
(function () {
  const PT = (window.PT = window.PT || {});
  const U = PT.U;
  const W = (PT.World = {});

  W.W = 168; W.H = 76;
  W.grid = new Uint8Array(W.W * W.H);
  W.mat = new Array(W.W * W.H).fill('corridor');
  W.ceil = new Float32Array(W.W * W.H).fill(3.4);
  W.dyn = new Set();
  W.extraDyn = [];   // 추격전 중에만 닫히는 임시 차단 칸 (예: MAF ↔ 컨베이어, 캣워크 ↔ 양귀비 캣워크)
  const idx = (x, z) => z * W.W + x;
  const inb = (x, z) => x >= 0 && z >= 0 && x < W.W && z < W.H;

  function rect(x0, z0, x1, z1, m, ceil) {
    for (let z = z0; z <= z1; z++) for (let x = x0; x <= x1; x++) {
      if (!inb(x, z)) continue;
      const i = idx(x, z);
      W.grid[i] = 0;
      if (m) W.mat[i] = m;
      if (ceil) W.ceil[i] = ceil;
    }
  }
  W.rect = rect;

  W.rooms = [
    { id: 'reception', name: '입구 · 리셉션', x0: 41, z0: 61, x1: 55, z1: 71, ceil: 5.2, mat: 'reception', tint: [1.0, 0.92, 0.78], amb: 0.55 },
    { id: 'gift', name: '기프트 샵', x0: 57, z0: 61, x1: 71, z1: 71, ceil: 6.2, mat: 'gift', tint: [1.0, 0.88, 0.72], amb: 0.5 },
    { id: 'security', name: '보안실', x0: 25, z0: 63, x1: 39, z1: 71, ceil: 3.5, mat: 'security', tint: [0.72, 0.95, 1.0], amb: 0.42 },
    { id: 'lobby', name: '플레이타임 로비', x0: 29, z0: 37, x1: 67, z1: 59, ceil: 14, mat: 'lobby', tint: [1.0, 0.9, 0.74], amb: 0.3 },
    { id: 'power', name: '전원실', x0: 13, z0: 41, x1: 27, z1: 53, ceil: 5.4, mat: 'power', tint: [1.0, 0.78, 0.52], amb: 0.34 },
    { id: 'corridor1', name: '로비 복도', x0: 47, z0: 31, x1: 49, z1: 35, ceil: 3.4, mat: 'corridor', tint: [0.8, 0.92, 1.0], amb: 0.36 },
    { id: 'corridor2', name: '서쪽 복도', x0: 31, z0: 28, x1: 49, z1: 30, ceil: 3.4, mat: 'corridor', tint: [0.78, 0.9, 1.0], amb: 0.3 },
    { id: 'darkroom', name: '어두운 방', x0: 23, z0: 24, x1: 30, z1: 33, ceil: 4.0, mat: 'corridor', tint: [0.7, 0.85, 1.0], amb: 0.2 },
    { id: 'darkhall', name: '창고 통로', x0: 24, z0: 15, x1: 26, z1: 23, ceil: 3.2, mat: 'corridor', tint: [0.68, 0.82, 1.0], amb: 0.16 },
    { id: 'storage', name: '보관 창고', x0: 16, z0: 1, x1: 52, z1: 14, ceil: 8.5, mat: 'storage', tint: [0.92, 1.0, 0.96], amb: 0.36 },
    { id: 'convey', name: '컨베이어 벨트', x0: 54, z0: 5, x1: 75, z1: 13, ceil: 3.8, mat: 'convey', tint: [0.9, 0.98, 1.0], amb: 0.34 },
    { id: 'maf', name: 'Make-A-Friend', x0: 76, z0: 0, x1: 106, z1: 32, ceil: 9.0, mat: 'maf', tint: [1.0, 0.96, 0.86], amb: 0.46 },
    { id: 'exitHall', name: '검수 통로', x0: 107, z0: 6, x1: 120, z1: 12, ceil: 3.6, mat: 'convey', tint: [0.8, 0.9, 1.0], amb: 0.2 },
    { id: 'vent', name: '환기구', x0: 82, z0: 34, x1: 106, z1: 60, ceil: 2.1, mat: 'vent', tint: [1.0, 0.74, 0.72], amb: 0.22 },
    { id: 'catwalk', name: '외부 캣워크', x0: 106, z0: 41, x1: 124, z1: 52, ceil: 0, mat: 'catwalk', tint: [0.86, 0.94, 1.0], amb: 0.3, open: true },
    { id: 'poppywalk', name: '양귀비 캣워크', x0: 124, z0: 44, x1: 142, z1: 52, ceil: 0, mat: 'poppy', tint: [1.0, 0.8, 0.84], amb: 0.28, open: true },
    { id: 'poppyroom', name: '포피의 방', x0: 144, z0: 40, x1: 162, z1: 56, ceil: 4.2, mat: 'poppyroom', tint: [1.0, 0.72, 0.8], amb: 0.3 },
  ];

  W.build = function () {
    W.grid.fill(1);
    W.mat.fill('corridor');
    W.ceil.fill(3.4);
    W.extraDyn = [];

    // 환기구(vent)는 방 전체가 아니라 아래 '환기구 미로' 칸들만 좁은 터널로 뚫는다
    W.rooms.forEach((r) => { if (r.id === 'vent') return; rect(r.x0, r.z0, r.x1, r.z1, r.mat, r.ceil || 3.4); });

    /* ---------- 문/통로 (벽을 뚫어 바닥으로) ---------- */
    const carve = (cells) => cells.forEach((c) => rect(c[0], c[1], c[0], c[1]));
    carve([[56, 66], [56, 67], [56, 68]]);                       // 리셉션 ↔ 기프트 샵 아치
    carve([[40, 66], [40, 67]]);                                 // 보안실 문
    carve([[47, 60], [48, 60], [49, 60]]);                       // 리셉션 → 로비 셔터
    carve([[47, 36], [48, 36], [49, 36]]);                       // 로비 → 복도 문
    carve([[28, 47], [28, 48]]);                                 // 전원실 문
    carve([[53, 8], [53, 9], [53, 10]]);                         // 창고 → 컨베이어
    carve([[74, 8], [74, 9], [74, 10], [75, 8], [75, 9], [75, 10]]); // 컨베이어 → MAF
    carve([[106, 8], [106, 9], [106, 10]]);                      // MAF → 검수 통로
    carve([[84, 33], [85, 33]]);                                 // MAF → 환기구
    carve([[143, 47], [143, 48], [143, 49]]);                    // 양귀비 문
    // 재질 지정
    rect(56, 66, 56, 68, 'reception', 5.2);
    rect(40, 66, 40, 67, 'security', 3.5);
    rect(47, 60, 49, 60, 'lobby', 14);
    rect(47, 36, 49, 36, 'corridor', 3.4);
    rect(28, 47, 28, 48, 'power', 5.4);
    rect(53, 8, 53, 10, 'storage', 8.5);
    rect(74, 8, 75, 10, 'convey', 3.8);
    rect(106, 8, 106, 10, 'maf', 9);
    rect(84, 33, 85, 33, 'vent', 2.1);
    rect(143, 47, 143, 49, 'poppyroom', 4.2);

    /* ---------- 환기구 미로 ---------- */
    const vent = (x0, z0, x1, z1) => rect(x0, z0, x1, z1, 'vent', 2.1);
    vent(84, 34, 85, 41);          // 입구 세로 (A)
    vent(84, 41, 101, 42);         // 긴 동쪽 통로 (B)
    vent(101, 42, 102, 53);        // 남쪽 (C)
    vent(87, 53, 102, 54);         // 서쪽 (D)
    vent(87, 47, 88, 54);          // 북쪽 (E)
    vent(87, 47, 94, 48);          // 동쪽 (F)
    vent(94, 42, 95, 48);          // 남북 (G)
    vent(94, 44, 105, 45);         // 출구 (H)
    vent(101, 54, 102, 58);        // 막다른 1
    vent(101, 41, 104, 42);        // 막다른 2

    /* ---------- 포피의 방 통로 ---------- */
    rect(144, 47, 149, 49, 'poppyroom', 4.2);
    rect(149, 40, 151, 49, 'poppyroom', 4.2);
    rect(151, 40, 162, 56, 'poppyroom', 4.2);

    /* ---------- 벽 재질 ---------- */
    const wallMat = new Array(W.W * W.H).fill(null);
    for (let z = 0; z < W.H; z++) for (let x = 0; x < W.W; x++) {
      if (W.grid[idx(x, z)] !== 1) continue;
      let best = null, bd = 1e9;
      for (let r = 1; r <= 3; r++) {
        for (let dz = -r; dz <= r; dz++) for (let dx = -r; dx <= r; dx++) {
          if (Math.max(Math.abs(dx), Math.abs(dz)) !== r) continue;
          const nx = x + dx, nz = z + dz;
          if (!inb(nx, nz) || W.grid[idx(nx, nz)] === 1) continue;
          const d = Math.hypot(dx, dz);
          if (d < bd) { bd = d; best = W.mat[idx(nx, nz)]; }
        }
        if (best) break;
      }
      wallMat[idx(x, z)] = best || 'corridor';
    }
    W.wallMat = wallMat;

    /* ---------- 문 ---------- */
    W.doors = [
      { id: 'securityDoor', cells: [[40, 66], [40, 67]], open: false, kind: 'slide', color: '#9fb7c9', label: '보안실 문', axis: 'z' },
      { id: 'lobbyDoor', cells: [[47, 60], [48, 60], [49, 60]], open: false, kind: 'shutter', color: '#c8b17a', label: '로비 셔터', axis: 'x' },
      { id: 'hallDoor', cells: [[47, 36], [48, 36], [49, 36]], open: false, kind: 'slide', color: '#aab6bd', label: '복도 문', axis: 'x' },
      { id: 'powerDoor', cells: [[28, 47], [28, 48]], open: false, kind: 'swing', color: '#8a6a42', label: '전원실 문', axis: 'z' },
      { id: 'storageGate', cells: [[53, 8], [53, 9], [53, 10]], open: false, kind: 'rollup', color: '#7e8a90', label: '창고 셔터', axis: 'z' },
      { id: 'conveyDoor', cells: [[74, 8], [74, 9], [74, 10]], open: false, kind: 'rollup', color: '#6d7c84', label: '검수실 문', axis: 'z' },
      { id: 'mafDoor', cells: [[106, 8], [106, 9], [106, 10]], open: false, kind: 'slide', color: '#96a29a', label: '스캐너 문', axis: 'z' },
      { id: 'ventGate', cells: [[84, 33], [85, 33]], open: false, kind: 'vent', color: '#6a747c', label: '환기구 입구', axis: 'x' },
      { id: 'crateBridge', cells: [[120, 44], [120, 45], [120, 46], [120, 47], [121, 44], [121, 45], [121, 46], [121, 47], [122, 44], [122, 45], [122, 46], [122, 47]], open: true, kind: 'bridge', color: '#4a4f52', label: '다리', axis: 'x' },
      { id: 'flowerDoor', cells: [[143, 47], [143, 48], [143, 49]], open: false, kind: 'swing', color: '#7a1c22', label: '양귀비 문', axis: 'z' },
    ];
    W.doors.forEach((d) => { d.openT = d.open ? 1 : 0; });
    W.door = (id) => W.doors.filter((d) => d.id === id)[0];
    W.rebuildDyn = function () {
      W.dyn.clear();
      W.doors.forEach((d) => { if (!d.open) d.cells.forEach((c) => W.dyn.add(idx(c[0], c[1]))); });
      (W.extraDyn || []).forEach((c) => W.dyn.add(idx(c[0], c[1])));
      W.clearFields();
    };
    // 추격전 구역 봉쇄용 임시 차단 칸 설정 ([] 이면 해제)
    W.setExtraBlocked = function (cells) {
      W.extraDyn = cells || [];
      W.rebuildDyn();
    };
    W.setDoor = function (id, open) {
      const d = W.door(id);
      if (!d || d.open === !!open) return;
      d.open = !!open;
      W.rebuildDyn();
      if (W.onDoor) W.onDoor(d);
    };

    /* ---------- 높이 있는 캣워크 ---------- */
    W.platforms = [
      { id: 'storageCat', x0: 17.5, z0: 1.6, x1: 51.0, z1: 6.4, h: 3.4 },
      { id: 'storageStairs', ramp: true, x0: 17.5, z0: 6.4, x1: 21.0, z1: 10.6, h: 3.4, zFrom: 10.6, zTo: 6.4 },
      { id: 'mafCat', x0: 77.0, z0: 12.0, x1: 102.0, z1: 17.4, h: 4.2 },
      { id: 'mafCatSide', x0: 77.0, z0: 17.4, x1: 82.0, z1: 27.0, h: 4.2 },
      { id: 'mafStairs', ramp: true, x0: 77.0, z0: 27.0, x1: 82.0, z1: 31.2, h: 4.2, zFrom: 31.2, zTo: 27.0 },
    ];
    W.holes = [
      { id: 'gapA', x0: 84.6, z0: 12.0, x1: 88.0, z1: 17.4, filled: false },
      { id: 'gapB', x0: 95.4, z0: 12.0, x1: 97.8, z1: 17.4, filled: false },
      { id: 'dropGap', x0: 43.6, z0: 4.2, x1: 46.0, z1: 6.4, filled: false, drop: true },  // 남쪽 난간 틈 밑만 뚫림 — 캣워크 북쪽(폭 2.6m)으로 지나갈 수 있다
    ];
    W.groundAt = function (x, z) {
      let h = 0;
      for (let i = 0; i < W.platforms.length; i++) {
        const p = W.platforms[i];
        if (x < p.x0 || x > p.x1 || z < p.z0 || z > p.z1) continue;
        if (p.ramp) {
          const t = U.clamp((p.zFrom - z) / (p.zFrom - p.zTo), 0, 1);
          h = Math.max(h, p.h * t);
        } else {
          let hole = false;
          for (let k = 0; k < W.holes.length; k++) {
            const o = W.holes[k];
            if (o.filled) continue;
            if (x > o.x0 && x < o.x1 && z > o.z0 && z < o.z1) { hole = true; break; }
          }
          if (!hole) h = Math.max(h, p.h);
        }
      }
      return h;
    };
    W.platformAt = function (x, z) {
      let best = null;
      for (let i = 0; i < W.platforms.length; i++) {
        const p = W.platforms[i];
        if (x >= p.x0 && x <= p.x1 && z >= p.z0 && z <= p.z1) {
          if (!p.ramp) { best = p; break; }
          if (!best) best = p;
        }
      }
      return best;
    };

    /* ---------- 주요 지점 ---------- */
    W.spawn = { x: 48.0, z: 70.2, yaw: 0, pitch: 0.05 };
    W.keyPoints = {
      receptionDesk: { x: 48, z: 64.2 },
      giftTrain: { x: 64, z: 66.5 },
      keypad: { x: 41.2, z: 68.4 },
      blueStand: { x: 37.6, z: 66.4 },
      lobbyStatue: { x: 48, z: 44.0 },
      powerDoor: { x: 28, z: 47.5 },
      storagePanel: { x: 49.2, z: 4.0 },
      redHand: { x: 43.0, z: 10.0 },
      mafMachine: { x: 90, z: 21 },
      ventEntry: { x: 84.5, z: 33.4 },
      crate: { x: 114, z: 46 },
      flowerDoor: { x: 142.5, z: 48 },
      poppyCase: { x: 160, z: 48 },
    };

    /* ---------- 상호작용 노드 ---------- */
    const N = (W.nodes = []);
    const node = (o) => { N.push(o); return o; };

    node({ id: 'tape_green', kind: 'tape', color: 'green', x: 50.4, z: 64.6, y: 1.26, label: '초록 VHS 테이프', range: 3.0 });
    node({ id: 'vcr_green', kind: 'vcr', color: 'green', x: 54.6, z: 64.4, y: 1.30, rot: -Math.PI / 2, label: '초록 VCR', range: 2.6 });
    node({ id: 'keypad', kind: 'keypad', x: 41.0, z: 68.4, y: 1.35, rot: Math.PI / 2, label: '색상 키패드', range: 2.8 });
    node({ id: 'lobbySensor', kind: 'sensor', hand: 'L', x: 50.6, z: 61.16, y: 1.45, label: '파란 손 스캐너', range: 9.5, hold: 1.4 });
    node({ id: 'turnstile', kind: 'turnstile', x: 48.0, z: 62.4, y: 0.95, label: '개찰구', range: 2.6 });
    node({ id: 'nameplate', kind: 'nameplate', x: 48.0, z: 46.45, y: 0.78, label: '허기워기 명판', range: 3.2 });

    node({ id: 'train', kind: 'clue', x: 64.0, z: 66.6, y: 3.6, label: '장난감 기차', range: 5.5 });
    node({ id: 'tape_pink', kind: 'tape', color: 'pink', x: 100.6, z: 14.6, y: 4.72, label: '분홍 VHS 테이프', range: 2.8 });

    node({ id: 'tape_blue', kind: 'tape', color: 'blue', x: 30.4, z: 66.2, y: 1.14, label: '파란 VHS 테이프', range: 2.6 });
    node({ id: 'vcr_blue', kind: 'vcr', color: 'blue', x: 33.6, z: 65.6, y: 1.12, rot: 0, label: '파란 VCR', range: 2.6 });
    node({ id: 'grabpack_blue', kind: 'grabpack', hand: 'blue', x: 37.6, z: 66.4, y: 1.15, label: '그랩팩 · 파란 손', range: 2.9, hidden: true });

    node({ id: 'powerSensor', kind: 'sensor', hand: 'L', x: 29.32, z: 49.6, y: 1.45, label: '파란 손 스캐너', range: 9.5, hold: 1.6, powerCut: true });
    node({ id: 'huggyKey', kind: 'key', hand: 'L', x: 49.55, z: 43.55, y: 1.75, label: '동상 손의 노란 열쇠', range: 13.0, pull: 1.1 });
    node({ id: 'powerDoorLock', kind: 'keylock', x: 28.4, z: 47.5, y: 1.3, label: '전원실 문', range: 2.8 });
    node({ id: 'lobbyExitSensor', kind: 'sensor', hand: 'L', x: 45.6, z: 36.9, y: 1.45, label: '파란 손 스캐너', range: 9.5, hold: 1.3, needPower: true });

    node({ id: 'socketCover', kind: 'cover', hand: 'any', x: 13.55, z: 46.5, y: 1.35, label: '전원 소켓 덮개', range: 9.0 });
    node({ id: 'powerSocket', kind: 'socket', hand: 'L', x: 13.6, z: 46.5, y: 1.35, label: '전원 소켓', range: 11.0, hidden: true });
    node({ id: 'poleA', kind: 'pole', x: 18.4, z: 43.8, y: 1.5, label: '전력 기둥', range: 3.6 });
    node({ id: 'poleB', kind: 'pole', x: 22.6, z: 49.4, y: 1.5, label: '전력 기둥', range: 3.6 });
    node({ id: 'breaker', kind: 'breaker', x: 27.45, z: 42.4, y: 1.3, label: '차단기', range: 2.8 });

    node({ id: 'fuse_0', kind: 'fuse', x: 48.2, z: 4.2, y: 3.75, label: '파란 퓨즈', range: 3.0 });
    node({ id: 'fuse_1', kind: 'fuse', x: 21.4, z: 7.6, y: 0.2, label: '파란 퓨즈', range: 2.8 });
    node({ id: 'fuse_2', kind: 'fuse', x: 34.0, z: 13.0, y: 0.2, label: '파란 퓨즈', range: 2.8 });
    node({ id: 'fuse_3', kind: 'fuse', x: 44.6, z: 12.4, y: 0.2, label: '파란 퓨즈', range: 2.8 });
    node({ id: 'fusePanel', kind: 'panel', x: 49.6, z: 3.4, y: 3.9, rot: Math.PI, label: '크레인 제어반', range: 3.2 });
    node({ id: 'redHand', kind: 'grabpack', hand: 'red', x: 43.0, z: 10.0, y: 1.3, label: '그랩팩 · 빨간 손', range: 3.2, hidden: true });
    node({ id: 'sensorBlue', kind: 'sensor', hand: 'L', x: 52.88, z: 7.4, y: 1.45, label: '파란 손 스캐너', range: 9.0, hold: 0.7, pair: 'blue' });
    node({ id: 'sensorRed', kind: 'sensor', hand: 'R', x: 52.88, z: 11.4, y: 1.45, label: '빨간 손 스캐너', range: 9.0, hold: 0.7, pair: 'red' });
    node({ id: 'tape_yellow', kind: 'tape', color: 'yellow', x: 18.4, z: 12.6, y: 1.05, label: '노란 VHS 테이프', range: 2.6 });

    node({ id: 'convSocketA', kind: 'socket', hand: 'L', x: 57.4, z: 6.6, y: 2.55, label: '전원 소켓 A', range: 11.0 });
    node({ id: 'convPole', kind: 'pole', x: 63.4, z: 11.4, y: 1.6, label: '전력 기둥', range: 3.6 });
    node({ id: 'convSocketB', kind: 'socket', hand: 'R', x: 73.2, z: 6.6, y: 2.35, label: '전원 소켓 B', range: 11.0 });

    node({ id: 'plankA', kind: 'plank', hand: 'any', x: 83.6, z: 15.2, y: 4.55, label: '캣워크 판', range: 10.0, pull: 0.9, gap: 'gapA' });
    node({ id: 'plankB', kind: 'plank', hand: 'any', x: 94.6, z: 16.4, y: 4.55, label: '캣워크 판', range: 10.0, pull: 0.9, gap: 'gapB' });
    node({ id: 'mafSocketA', kind: 'socket', hand: 'L', x: 80.2, z: 14.0, y: 5.45, label: '전원 소켓 A', range: 12.0 });
    node({ id: 'mafPoleA', kind: 'pole', x: 90.0, z: 14.2, y: 5.2, label: '전력 기둥', range: 3.6 });
    node({ id: 'mafPoleB', kind: 'pole', x: 93.4, z: 14.2, y: 5.2, label: '전력 기둥', range: 3.6 });
    node({ id: 'mafSocketB', kind: 'socket', hand: 'R', x: 99.6, z: 14.0, y: 5.35, label: '전원 소켓 B', range: 12.0 });
    node({ id: 'vcr_pink', kind: 'vcr', color: 'pink', x: 79.6, z: 30.4, y: 4.6, label: '분홍 VCR', range: 2.8 });
    node({ id: 'console', kind: 'console', x: 90.0, z: 22.4, y: 1.15, label: 'Make-A-Friend 콘솔', range: 2.8 });
    node({ id: 'lever_1', kind: 'lever', hand: 'any', x: 84.2, z: 19.2, y: 1.55, label: '레버 1', range: 9.0, pull: 0.55 });
    node({ id: 'lever_2', kind: 'lever', hand: 'any', x: 84.2, z: 21.4, y: 1.55, label: '레버 2', range: 9.0, pull: 0.55 });
    node({ id: 'lever_3', kind: 'lever', hand: 'any', x: 84.2, z: 23.6, y: 1.55, label: '레버 3', range: 9.0, pull: 0.55 });
    node({ id: 'toy', kind: 'toy', x: 90.0, z: 25.4, y: 1.05, label: '캣비 인형', range: 2.8, hidden: true });
    node({ id: 'scanner', kind: 'scanner', x: 103.4, z: 14.2, y: 1.5, label: '출구 저울 · Nobody leaves without making a toy', range: 2.8 });
    node({ id: 'ventEntry', kind: 'vent', x: 84.5, z: 33.8, y: 0.6, label: '환기구', range: 2.8 });

    node({ id: 'crate', kind: 'crate', hand: 'both', x: 114.0, z: 46.0, y: 4.55, label: '노란 철제 상자', range: 11.0, pull: 1.6 });
    node({ id: 'tape_gray', kind: 'tape', color: 'gray', x: 136.0, z: 49.4, y: 0.2, label: '회색 VHS 테이프', range: 2.6 });
    node({ id: 'vcr_gray', kind: 'vcr', color: 'gray', x: 138.6, z: 51.0, y: 1.0, label: '회색 VCR', range: 2.8 });
    node({ id: 'flowerDoor', kind: 'door', x: 142.6, z: 48.0, y: 1.3, label: '양귀비 문', range: 3.0 });
    node({ id: 'poppyCase', kind: 'case', hand: 'both', x: 160.0, z: 48.0, y: 1.35, label: '유리 진열장', range: 11.0, pull: 1.5 });

    W.node = (id) => W.nodes.filter((n) => n.id === id)[0];

    /* ---------- 프롭 ---------- */
    const P = (W.props = []);
    const prop = (t, x, z, o) => { P.push(Object.assign({ t, x, z, rot: 0, s: 1 }, o || {})); };
    W.prop = prop;

    // 리셉션
    prop('desk', 48, 63.8, { w: 7.4, d: 1.6, h: 1.12 });
    prop('deskBack', 48, 62.6, { w: 3.6, d: 0.9, h: 1.6 });
    prop('sign', 48, 61.04, { y: 3.6, w: 7.2, h: 1.6, text: 'PLAYTIME CO.', sub: 'TOY FACTORY · EST. 1930', bg: '#123a6e', fg: '#ffd94a' });
    prop('poster', 43.0, 61.04, { y: 2.0, w: 1.5, h: 2.0, kind: 'playtime' });
    prop('poster', 53.2, 61.04, { y: 2.0, w: 1.5, h: 2.0, kind: 'huggy' });
    prop('postersRow', 41.6, 71.94, { y: 2.3, w: 1.4, h: 1.9, gap: 1.7, kinds: ['poppy', 'boogie', 'candycat'], rot: Math.PI });
    prop('postersRow', 54.6, 71.94, { y: 2.3, w: 1.4, h: 1.9, gap: 1.7, kinds: ['catbee', 'kissy', 'huggy'], rot: Math.PI });
    prop('poster', 41.04, 68.6, { y: 2.0, w: 1.4, h: 1.9, kind: 'safety', rot: Math.PI / 2 });
    prop('poster', 41.04, 70.6, { y: 2.0, w: 1.3, h: 1.7, kind: 'map', rot: Math.PI / 2 });
    prop('bench', 44.0, 70.2, { w: 3.2, d: 0.7 });
    prop('bench', 52.4, 70.2, { w: 3.2, d: 0.7 });
    prop('toyHeap', 42.6, 69.2, { r: 1.1 });
    prop('toyHeap', 54.2, 69.4, { r: 1.0 });
    prop('plant', 42.2, 62.2, {});
    prop('plant', 55.4, 62.2, {});
    prop('vcrStand', 54.6, 64.4, { rot: -Math.PI / 2 });
    prop('turnstile', 48.0, 61.75, {});   // 로비 셔터 앞 개찰구 게이트 — 뛰어넘어 통과 (모바일 자동 뛰어넘기)
    prop('trash', 55.2, 67.6, {});
    prop('cableTray', 47.8, 71.0, { w: 8 });
    prop('hangingLamp', 45.0, 66.0, { y: 4.6 });
    prop('hangingLamp', 52.0, 66.0, { y: 4.6 });

    // 기프트 샵
    prop('giftCounter', 64.0, 70.0, { w: 8.0, d: 1.4 });
    prop('shelfWall', 57.3, 64.0, { w: 5.5, rot: Math.PI / 2 });
    prop('shelfWall', 70.7, 64.0, { w: 5.5, rot: -Math.PI / 2 });
    prop('shelfWall', 64.0, 61.4, { w: 10.0 });
    prop('toyShelf', 60.0, 63.0, {});
    prop('toyShelf', 68.0, 63.0, {});
    prop('toyHeap', 61.4, 68.4, { r: 1.3 });
    prop('toyHeap', 67.4, 68.0, { r: 1.2 });
    prop('poster', 64.0, 61.05, { y: 2.2, w: 1.7, h: 2.2, kind: 'makefriend' });
    prop('poster', 57.05, 64.8, { y: 2.1, w: 1.5, h: 2.0, kind: 'bron', rot: Math.PI / 2 });
    prop('poster', 57.05, 67.0, { y: 2.1, w: 1.5, h: 2.0, kind: 'poppy', rot: Math.PI / 2 });
    prop('postersRow', 60.5, 61.05, { y: 2.2, w: 1.5, h: 2.0, gap: 1.9, kinds: ['boogie', 'candycat'] });
    prop('postersRow', 67.5, 61.05, { y: 2.2, w: 1.5, h: 2.0, gap: 1.9, kinds: ['kissy', 'catbee'] });
    prop('trainTrack', 64.0, 66.6, { rx: 5.4, rz: 3.4, y: 4.4 });
    prop('priceSign', 62.0, 69.6, { text: 'HUGGY · 19.99', y: 1.6 });
    prop('hangingLamp', 60.0, 65.0, { y: 5.4 });
    prop('hangingLamp', 68.4, 67.6, { y: 5.4 });

    // 보안실
    prop('secDesk', 30.4, 66.6, { w: 5.4, d: 1.5, h: 1.05 });
    prop('secDesk', 33.6, 65.6, { w: 2.2, d: 1.2, h: 1.02 });
    prop('monitorBank', 36.6, 63.5, {});
    prop('monitorWall', 25.06, 66.6, { rot: Math.PI / 2 });
    prop('locker', 25.7, 69.6, {});
    prop('locker', 27.5, 69.6, {});
    prop('chair', 32.4, 68.2, { rot: 0.4 });
    prop('chair', 34.8, 68.0, { rot: -0.6 });
    prop('displayStand', 37.6, 66.4, {});
    prop('poster', 39.94, 69.0, { y: 2.0, w: 1.3, h: 1.8, kind: 'grabpack', rot: -Math.PI / 2 });
    prop('shelfSmall', 25.2, 64.2, {});
    prop('mug', 31.6, 66.3, {});
    prop('hangingLamp', 31.0, 66.4, { y: 3.2, col: [0.75, 0.95, 1.0] });

    // 로비
    prop('statuePlinth', 48, 44, { w: 6.4, d: 4.6, h: 1.0 });
    prop('statue', 48, 44, { h: 8.4 });
    // 원작의 노란 Playtime Co. 간판 (천장에 매달림)
    prop('hangingSign', 48, 47.6, { y: 10.3, w: 12, h: 3.75 });
    // 마스코트 아치 컷아웃 (남쪽 벽 · 동서 벽)
    prop('archPanel', 33.5, 59.94, { rot: Math.PI, w: 3.6, h: 4.4, text: 'INNOVATION', kind: 1, col: '#c8342f' });
    prop('archPanel', 40.0, 59.94, { rot: Math.PI, w: 3.4, h: 4.2, text: 'TESTING', kind: 2, col: '#2f9a5a' });
    prop('archPanel', 56.0, 59.94, { rot: Math.PI, w: 3.4, h: 4.2, text: 'THEATER', kind: 0, col: '#2f6fd0' });
    prop('archPanel', 62.5, 59.94, { rot: Math.PI, w: 3.6, h: 4.4, text: 'CAFETERIA', kind: 1, col: '#e8a020' });
    prop('archPanel', 28.94, 41.0, { rot: Math.PI / 2, w: 3.4, h: 4.2, text: 'POWER', kind: 0, col: '#c8342f' });
    prop('archPanel', 67.06, 41.0, { rot: -Math.PI / 2, w: 3.4, h: 4.2, text: 'GIFT SHOP', kind: 2, col: '#2f6fd0' });
    prop('archPanel', 28.94, 53.0, { rot: Math.PI / 2, w: 3.4, h: 4.2, text: 'MAKE-A-FRIEND', kind: 1, col: '#2f9a5a' });
    prop('archPanel', 67.06, 53.0, { rot: -Math.PI / 2, w: 3.4, h: 4.2, text: 'STAFF ONLY', kind: 0, col: '#8a2530' });
    // 원작 로비의 나무 알파벳 블록
    prop('blockLetter', 44.4, 42.2, { letter: 'G', s: 1.25, rot: 0.25 });
    prop('blockLetter', 45.9, 41.3, { letter: 'H', s: 1.0, rot: -0.4 });
    prop('blockLetter', 52.0, 41.4, { letter: 'P', s: 1.1, rot: 0.6 });
    prop('blockLetter', 53.4, 42.6, { letter: 'Y', s: 0.9, rot: 0.1 });
    // 허기 인형 상자 (하나는 눈이 새까맣고 이빨을 드러낸 채 앉아 있다)
    prop('huggyBox', 42.6, 39.4, { rot: 0.2, w: 1.05, h: 1.0, d: 0.85 });
    prop('huggyBox', 41.3, 40.4, { rot: -0.3, evil: true, w: 0.95, h: 0.9, d: 0.8 });
    prop('huggyBox', 54.8, 39.6, { rot: -0.18, w: 1.05, h: 1.0, d: 0.85 });
    prop('huggyBox', 55.9, 40.8, { rot: 0.34, evil: true, w: 0.9, h: 0.86, d: 0.78 });
    prop('huggyBox', 51.0, 39.2, { rot: 0.5, w: 0.9, h: 0.85, d: 0.75 });
    prop('muralWall', 38.5, 37.03, { w: 12, h: 7.5, y: 7.2, kind: 'left' });
    prop('muralWall', 57.5, 37.03, { w: 12, h: 7.5, y: 7.2, kind: 'right' });
    prop('sign', 48, 37.02, { y: 11.6, w: 16, h: 2.0, text: 'PLAYTIME CO.', sub: 'EVERYONE IS WAITING FOR YOU', bg: '#0d2a52', fg: '#ffd94a' });
    prop('postersRow', 33.0, 37.06, { y: 3.2, w: 1.9, h: 2.5, gap: 2.2, kinds: ['huggy', 'poppy', 'boogie'] });
    prop('postersRow', 63.0, 37.06, { y: 3.2, w: 1.9, h: 2.5, gap: 2.2, kinds: ['candycat', 'kissy', 'catbee'] });
    prop('poster', 29.06, 44.0, { y: 3.0, w: 2.0, h: 2.7, kind: 'playtime', rot: Math.PI / 2 });
    prop('poster', 66.94, 44.0, { y: 3.0, w: 2.0, h: 2.7, kind: 'makefriend', rot: -Math.PI / 2 });
    prop('poster', 29.06, 47.5, { y: 2.6, w: 1.7, h: 2.3, kind: 'huggy', rot: Math.PI / 2 });
    prop('poster', 66.94, 47.5, { y: 2.6, w: 1.7, h: 2.3, kind: 'poppy', rot: -Math.PI / 2 });
    prop('poster', 29.06, 56.0, { y: 2.6, w: 1.7, h: 2.3, kind: 'boogie', rot: Math.PI / 2 });
    prop('poster', 66.94, 56.0, { y: 2.6, w: 1.7, h: 2.3, kind: 'candycat', rot: -Math.PI / 2 });
    prop('sensorPanel', 50.6, 61.07, { rot: 0, y: 1.5, node: 'lobbySensor', hand: 'blue' });   // 개찰구 옆 파란 손 스캐너
    prop('sensorPanel', 29.07, 49.6, { rot: Math.PI / 2, y: 1.5, node: 'powerSensor', hand: 'blue' });
    prop('sensorPanel', 45.6, 36.93, { rot: Math.PI, y: 1.5, node: 'lobbyExitSensor', hand: 'blue' });
    prop('doorSign', 28.4, 47.5, { text: 'POWER', rot: Math.PI / 2, y: 2.7 });
    prop('counterLong', 48, 57.0, { w: 12, d: 1.2 });  // 로비 셔터 출입구(z=60) 앞을 비워 둔다
    prop('carpetRunner', 48, 48.5, { w: 4.6, d: 19 });
    prop('stanchion', 44.6, 56.4, { rope: -5.2 });
    prop('stanchion', 44.6, 51.2, { rope: -5.2 });
    prop('stanchion', 44.6, 46.0, { rope: -4.4 });
    prop('stanchion', 51.4, 56.4, { rope: -5.2 });
    prop('stanchion', 51.4, 51.2, { rope: -5.2 });
    prop('stanchion', 51.4, 46.0, { rope: -4.4 });
    prop('ceilingBeam', 48, 38.4, { w: 36, y: 13.0 });
    prop('ceilingBeam', 48, 44.4, { w: 36, y: 13.0 });
    prop('ceilingBeam', 48, 50.4, { w: 36, y: 13.0 });
    prop('ceilingBeam', 48, 56.4, { w: 36, y: 13.0 });
    prop('toyHeap', 34.0, 41.0, { r: 1.4 });
    prop('toyHeap', 62.0, 41.4, { r: 1.5 });
    prop('toyHeap', 33.6, 55.0, { r: 1.2 });
    prop('crateStack', 63.8, 54.6, {});
    prop('crateStack', 32.0, 38.4, {});
    prop('pipesWall', 48, 37.2, { w: 28 });
    prop('hangingLamp', 40.0, 48.0, { y: 11.0, col: [1.0, 0.86, 0.6] });
    prop('hangingLamp', 56.0, 48.0, { y: 11.0, col: [1.0, 0.86, 0.6] });
    prop('hangingLamp', 48.0, 40.0, { y: 11.5, col: [1.0, 0.8, 0.5] });
    prop('hangingLamp', 48.0, 56.0, { y: 11.5, col: [1.0, 0.8, 0.5] });
    prop('bannerHang', 40.0, 44.0, { y: 8.0 });

    // 전원실
    prop('socketPlate', 13.55, 46.5, { rot: Math.PI / 2 });
    prop('poleStand', 18.4, 43.8, {});
    prop('poleStand', 22.6, 49.4, {});
    prop('generator', 16.4, 51.2, {});
    prop('generator', 24.0, 42.6, {});
    prop('breakerPanel', 27.4, 42.4, { rot: -Math.PI / 2 });
    prop('barrel', 14.6, 42.2, {});
    prop('barrel', 25.6, 51.6, {});
    prop('crateStack', 20.2, 51.8, {});
    prop('pipesWall', 13.2, 47.0, { w: 11, rot: Math.PI / 2 });
    prop('cableSpool', 20.4, 45.0, {});
    prop('hangingLamp', 18.0, 46.0, { y: 4.8, col: [1.0, 0.72, 0.35] });

    // 복도 · 어두운 방
    prop('pipesWall', 47.0, 31.2, { w: 3, rot: Math.PI / 2 });
    prop('doorFrame', 31.0, 29.0, { rot: Math.PI / 2 });
    prop('locker', 23.4, 26.0, { rot: Math.PI / 2 });
    prop('crateStack', 28.4, 31.6, {});
    prop('poster', 23.06, 30.0, { y: 2.0, w: 1.3, h: 1.8, kind: 'missing', rot: Math.PI / 2 });
    prop('hangingLamp', 26.0, 28.0, { y: 3.2, col: [0.7, 0.9, 1.0] });
    prop('hangingLamp', 25.0, 19.0, { y: 3.0, col: [0.6, 0.8, 1.0] });
    prop('ventGrate', 25.0, 15.2, { rot: Math.PI });
    prop('hangingLamp', 48.0, 33.0, { y: 3.2, col: [1.0, 0.7, 0.4] });

    // 보관 창고
    prop('catwalk', 34, 4.0, { w: 34, d: 4.6, y: 3.4, alongX: true });
    prop('railing', 37, 6.3, { w: 27, y: 3.4 });
    prop('panel', 49.6, 3.4, { rot: Math.PI, y: 3.9 });
    prop('railingGap', 44.8, 6.3, { y: 3.4 });
    prop('stairsUp', 19.2, 8.6, { rot: 0, y: 0, w: 3.4, d: 4.2 });
    prop('conveyorBelt', 34, 10.2, { w: 26, d: 1.8, y: 1.05, alongX: true });
    prop('crateStack', 28.0, 3.2, {});
    prop('crateStack', 24.4, 11.6, {});
    prop('crateStack', 39.6, 2.4, {});
    prop('palletStack', 31.4, 12.4, {});
    prop('shelfWall', 16.6, 3.0, { w: 4.0, rot: Math.PI / 2 });
    prop('shelfWall', 16.6, 11.4, { w: 5.0, rot: Math.PI / 2 });
    prop('toyHeap', 26.6, 8.4, { r: 1.2 });
    prop('yvfShelf', 18.4, 12.6, {});
    prop('crane', 43.0, 8.0, { y: 4.6 });
    prop('vcrOld', 22.2, 9.4, {});
    prop('barrel', 51.0, 12.6, {});
    prop('pipesCeil', 34, 8.0, { w: 34, y: 7.4 });
    prop('hangingLamp', 26.0, 9.6, { y: 7.6, col: [0.9, 1.0, 0.95] });
    prop('hangingLamp', 40.0, 9.6, { y: 7.6, col: [0.9, 1.0, 0.95] });
    prop('hangingLamp', 34.0, 12.0, { y: 7.2, col: [1.0, 0.9, 0.7] });
    prop('sign', 51.94, 8.6, { y: 2.6, w: 2.4, h: 1.0, text: 'WAREHOUSE', sub: 'LEVEL 1', rot: -Math.PI / 2, bg: '#1d2a22', fg: '#a8e8b0' });

    prop('sensorPanel', 52.93, 7.4, { rot: -Math.PI / 2, y: 1.5, node: 'sensorBlue', hand: 'blue' });    // 창고 ↔ 컨베이어 게이트 스캐너
    prop('sensorPanel', 52.93, 11.4, { rot: -Math.PI / 2, y: 1.5, node: 'sensorRed', hand: 'red' });

    // 컨베이어 통로
    prop('conveyorBelt', 64.5, 9.6, { w: 21, d: 2.0, y: 0.65, alongX: true });
    prop('beltRamp', 56.8, 6.6, {});
    prop('socketPlate', 57.4, 6.6, { rot: 0, y: 2.55 });
    prop('socketPlate', 73.2, 6.6, { rot: -Math.PI / 2, y: 2.35 });
    prop('poleStand', 63.4, 11.4, {});
    prop('pipesWall', 54.2, 9.0, { w: 9, rot: Math.PI / 2 });
    prop('sign', 60.0, 5.06, { y: 2.9, w: 3.4, h: 1.1, text: 'BELT 02', sub: 'MAKE-A-FRIEND LINE', bg: '#222a2e', fg: '#8fd8ff' });
    prop('hangingLamp', 60.0, 9.0, { y: 3.4, col: [0.8, 1.0, 1.0] });
    prop('hangingLamp', 70.0, 9.0, { y: 3.4, col: [0.8, 1.0, 1.0] });

    // Make-A-Friend
    prop('mafMachine', 90, 20.6, { w: 8.0, d: 4.2, h: 4.4 });
    prop('console', 90, 22.6, {});
    prop('leverBank', 84.2, 21.4, {});
    prop('mafBelt', 90, 25.4, { w: 6, d: 1.4 });
    prop('scannerGate', 103.4, 14.2, {});
    prop('catwalkMaf', 89.5, 14.7, { w: 25, d: 5.4, y: 4.2, alongX: true });
    prop('catwalkMafSide', 79.5, 22.2, { w: 5.0, d: 9.6, y: 4.2, alongX: false });
    prop('railing', 89.5, 17.5, { w: 25, y: 4.2 });
    prop('stairsUp', 79.5, 29.1, { rot: 0, y: 0, w: 5.0, d: 4.2 });
    prop('mafTank', 80.4, 6.0, {});
    prop('mafTank', 100.0, 4.2, {});
    prop('toyHeap', 82.0, 25.0, { r: 1.6 });
    prop('toyHeap', 98.0, 29.0, { r: 1.4 });
    prop('crateStack', 77.0, 20.0, {});
    prop('shelfWall', 76.4, 12.0, { w: 8.0, rot: Math.PI / 2 });
    prop('shelfWall', 105.6, 26.0, { w: 8.0, rot: -Math.PI / 2 });
    prop('signNBM', 103.4, 16.6, { y: 2.6 });
    prop('poster', 76.06, 26.0, { y: 2.4, w: 2.0, h: 2.6, kind: 'makefriend', rot: Math.PI / 2 });
    prop('poster', 92.0, 0.06, { y: 3.0, w: 2.4, h: 3.2, kind: 'playtime' });
    prop('postersRow', 88.0, 32.94, { y: 2.3, w: 1.6, h: 2.1, gap: 2.0, kinds: ['catbee', 'boogie', 'candycat'], rot: Math.PI });
    prop('archPanel', 104.0, 0.06, { w: 3.4, h: 4.0, text: 'MAKE-A-FRIEND', kind: 2, col: '#2f9a5a' });
    prop('hangingLamp', 84.0, 12.0, { y: 8.4, col: [1.0, 0.95, 0.82] });
    prop('hangingLamp', 96.0, 12.0, { y: 8.4, col: [1.0, 0.95, 0.82] });
    prop('hangingLamp', 90.0, 26.0, { y: 8.4, col: [0.9, 1.0, 0.9] });

    // 검수 통로
    prop('sign', 109.5, 6.06, { y: 2.6, w: 3.2, h: 1.2, text: 'EXIT', sub: 'AUTHORIZED ONLY', bg: '#241616', fg: '#ff6a6a' });
    prop('pipesWall', 113.0, 9.0, { w: 10, rot: Math.PI / 2 });
    prop('crateStack', 110.6, 10.8, {});
    prop('crateStack', 117.4, 7.4, {});
    prop('palletStack', 119.0, 10.6, {});

    // 환기구
    prop('ventFan', 84.5, 35.2, { rot: 0 });
    prop('ventFan', 105.0, 44.5, { rot: Math.PI });
    prop('ventGrateFloor', 92.0, 41.6, {});
    prop('ventGrateFloor', 101.4, 47.6, {});
    prop('pipesCeil', 92, 41.6, { w: 18, y: 1.9 });

    // 캣워크
    prop('catwalk', 115, 46.5, { w: 19, d: 11.4, y: 0, alongX: true });
    prop('railing', 115, 40.8, { w: 19, y: 0 });
    prop('railing', 115, 52.2, { w: 19, y: 0 });
    prop('crateAbove', 114, 46, { y: 4.55 });
    prop('pipesCeil', 114, 43.6, { w: 18, y: 4.2 });
    prop('hangingToy', 109.0, 43.4, { y: 2.2 });
    prop('hangingToy', 118.0, 50.0, { y: 2.0 });
    prop('hangingToy', 128.0, 46.0, { y: 2.4 });
    prop('hangingToy', 134.0, 51.0, { y: 2.2 });
    prop('flowerMural', 142.94, 48.0, { rot: -Math.PI / 2 });
    prop('hangingToy', 141.0, 50.4, { y: 2.0 });
    prop('hangingToy', 141.0, 45.6, { y: 1.9 });
    prop('sign', 133.0, 44.06, { y: 2.2, w: 3.0, h: 1.0, text: 'POPPY', sub: 'DO NOT ENTER', bg: '#1a0c10', fg: '#ff9aa8' });
    // 원작의 낙서 — RUN / GO BACK / STOP / DANGER / TURN AROUND
    prop('graffiti', 138.0, 44.06, { y: 2.3, w: 2.4, h: 1.2, text: 'RUN', col: 'rgba(230,220,200,0.85)' });
    prop('graffiti', 131.0, 51.94, { y: 2.0, w: 3.0, h: 1.5, text: 'GO BACK', col: 'rgba(220,60,60,0.9)', rot: Math.PI });
    prop('graffiti', 137.0, 51.94, { y: 1.9, w: 2.6, h: 1.3, text: 'STOP', col: 'rgba(230,220,200,0.8)', rot: Math.PI });
    prop('graffiti', 126.0, 43.06, { y: 2.4, w: 3.2, h: 1.6, text: 'TURN AROUND', col: 'rgba(220,60,60,0.85)' });
    prop('graffiti', 140.0, 52.06, { y: 2.2, w: 2.8, h: 1.4, text: 'DANGER', col: 'rgba(220,60,60,0.9)', rot: Math.PI });
    prop('graffiti', 128.0, 44.06, { y: 1.6, w: 2.2, h: 1.1, text: 'RUN', col: 'rgba(230,220,200,0.75)' });

    // 포피의 방
    prop('stairsDown', 146.6, 48.0, { rot: Math.PI / 2 });
    prop('woodWallPanel', 150.0, 40.06, { w: 12 });
    prop('dollhouse', 158.4, 43.0, {});
    prop('pillow', 155.6, 45.2, {});
    prop('pillow', 157.2, 51.4, {});
    prop('pillow', 159.0, 44.2, {});
    prop('pillow', 154.0, 52.0, {});
    prop('glassCase', 160.0, 48.0, {});
    prop('poppyDoll', 160.0, 48.0, { y: 0.95 });
    prop('candle', 156.0, 42.6, {});
    prop('candle', 161.4, 54.0, {});
    prop('pinkLight', 160.0, 48.0, { y: 3.6 });

    /* ---------- 조명 ---------- */
    W.lamps = [
      { x: 45, z: 66, y: 4.4, c: [1.0, 0.86, 0.58], i: 1.35, r: 12, room: 'reception' },
      { x: 52, z: 66, y: 4.4, c: [1.0, 0.86, 0.58], i: 1.25, r: 12, room: 'reception' },
      { x: 48, z: 70, y: 4.2, c: [0.9, 0.95, 1.0], i: 0.55, r: 9, room: 'reception', flick: true },
      { x: 60, z: 66, y: 5.2, c: [1.0, 0.8, 0.5], i: 1.1, r: 11, room: 'gift' },
      { x: 68, z: 68, y: 5.2, c: [1.0, 0.8, 0.5], i: 0.9, r: 10, room: 'gift' },
      { x: 31, z: 66.4, y: 3.1, c: [0.7, 0.95, 1.0], i: 1.15, r: 10, room: 'security' },
      { x: 36.6, z: 64.6, y: 3.0, c: [0.55, 0.85, 1.0], i: 0.8, r: 8, room: 'security' },
      { x: 40, z: 48, y: 11.2, c: [1.0, 0.86, 0.6], i: 1.8, r: 26, room: 'lobby' },
      { x: 56, z: 48, y: 11.2, c: [1.0, 0.86, 0.6], i: 1.6, r: 24, room: 'lobby' },
      { x: 48, z: 56, y: 10.6, c: [1.0, 0.78, 0.5], i: 1.2, r: 20, room: 'lobby' },
      { x: 48, z: 40, y: 10.6, c: [0.8, 0.9, 1.0], i: 1.1, r: 18, room: 'lobby' },
      { x: 30.4, z: 44, y: 12.0, c: [1.0, 0.55, 0.4], i: 0.7, r: 12, room: 'lobby', flick: true },
      { x: 66, z: 52, y: 12.0, c: [0.5, 0.75, 1.0], i: 0.7, r: 12, room: 'lobby', flick: true },
      // 동상 스포트라이트 주변 보조광
      { x: 44.2, z: 45.6, y: 12.6, c: [1.0, 0.94, 0.84], i: 1.5, r: 10, room: 'lobby' },
      { x: 51.8, z: 45.6, y: 12.6, c: [1.0, 0.94, 0.84], i: 1.4, r: 10, room: 'lobby' },
      { x: 48, z: 41.0, y: 9.6, c: [0.92, 0.96, 1.0], i: 1.0, r: 9, room: 'lobby' },
      { x: 16, z: 46, y: 4.6, c: [1.0, 0.7, 0.34], i: 0.95, r: 10, room: 'power', flick: true },
      { x: 24, z: 50, y: 4.6, c: [1.0, 0.66, 0.3], i: 0.75, r: 9, room: 'power' },
      { x: 48, z: 33, y: 3.0, c: [0.8, 0.9, 1.0], i: 0.6, r: 7, room: 'corridor1', flick: true },
      { x: 39, z: 29, y: 3.0, c: [0.72, 0.85, 1.0], i: 0.5, r: 7, room: 'corridor2' },
      { x: 27, z: 29, y: 3.6, c: [0.6, 0.78, 1.0], i: 0.4, r: 7, room: 'darkroom', flick: true },
      { x: 25, z: 19, y: 2.9, c: [0.55, 0.72, 1.0], i: 0.3, r: 6, room: 'darkhall', flick: true },
      { x: 26, z: 7, y: 7.4, c: [0.95, 1.0, 0.92], i: 1.5, r: 18, room: 'storage' },
      { x: 40, z: 7, y: 7.4, c: [0.95, 1.0, 0.92], i: 1.4, r: 18, room: 'storage' },
      { x: 34, z: 12.4, y: 7.0, c: [1.0, 0.88, 0.66], i: 1.0, r: 14, room: 'storage' },
      { x: 48, z: 4.6, y: 3.9, c: [0.8, 1.0, 1.0], i: 0.7, r: 8, room: 'storage' },
      { x: 60, z: 9, y: 3.3, c: [0.8, 1.0, 1.0], i: 0.85, r: 10, room: 'convey' },
      { x: 70, z: 9, y: 3.3, c: [0.8, 1.0, 1.0], i: 0.85, r: 10, room: 'convey' },
      { x: 84, z: 12, y: 8.2, c: [1.0, 0.95, 0.82], i: 1.7, r: 22, room: 'maf' },
      { x: 96, z: 12, y: 8.2, c: [1.0, 0.95, 0.82], i: 1.6, r: 22, room: 'maf' },
      { x: 90, z: 26, y: 8.2, c: [0.9, 1.0, 0.9], i: 1.3, r: 18, room: 'maf' },
      { x: 102, z: 22, y: 5.4, c: [0.85, 1.0, 1.0], i: 0.8, r: 12, room: 'maf' },
      { x: 113, z: 9, y: 3.2, c: [0.9, 0.4, 0.34], i: 0.7, r: 9, room: 'exitHall', flick: true },
      { x: 118, z: 9, y: 3.2, c: [0.7, 0.3, 0.28], i: 0.45, r: 7, room: 'exitHall', flick: true },
      { x: 84.5, z: 37, y: 1.9, c: [1.0, 0.32, 0.26], i: 0.5, r: 6, room: 'vent', flick: true },
      { x: 92, z: 41.6, y: 1.9, c: [1.0, 0.32, 0.26], i: 0.5, r: 6, room: 'vent', flick: true },
      { x: 101, z: 47, y: 1.9, c: [1.0, 0.34, 0.28], i: 0.5, r: 6, room: 'vent', flick: true },
      { x: 89, z: 53.4, y: 1.9, c: [1.0, 0.34, 0.28], i: 0.5, r: 6, room: 'vent', flick: true },
      { x: 104, z: 44.5, y: 2.0, c: [1.0, 0.4, 0.3], i: 0.6, r: 7, room: 'vent', flick: true },
      { x: 112, z: 46, y: 5.0, c: [0.6, 0.75, 1.0], i: 0.7, r: 16, room: 'catwalk' },
      { x: 122, z: 48, y: 5.0, c: [0.6, 0.72, 1.0], i: 0.55, r: 14, room: 'catwalk' },
      { x: 132, z: 48, y: 4.4, c: [1.0, 0.5, 0.55], i: 0.75, r: 14, room: 'poppywalk' },
      { x: 142, z: 48, y: 4.4, c: [1.0, 0.42, 0.5], i: 0.9, r: 14, room: 'poppywalk' },
      { x: 148, z: 48, y: 3.6, c: [1.0, 0.6, 0.62], i: 0.8, r: 10, room: 'poppyroom' },
      { x: 160, z: 48, y: 3.6, c: [1.0, 0.55, 0.68], i: 1.1, r: 12, room: 'poppyroom' },
      { x: 160, z: 48, y: 4.0, c: [1.0, 0.86, 0.92], i: 1.3, r: 7, room: 'poppyroom' },
      { x: 154, z: 46, y: 3.9, c: [1.0, 0.78, 0.86], i: 0.8, r: 9, room: 'poppyroom' },
    ];

    /* ---------- 체크포인트 ---------- */
    W.checkpoints = [
      { id: 'reception', x: 48, z: 70.2, yaw: 0, step: 0 },
      { id: 'lobby', x: 48, z: 56.0, yaw: 0, step: 5 },
      { id: 'power', x: 24, z: 47.0, yaw: Math.PI * 0.75, step: 7 },
      { id: 'storage', x: 26, z: 9.6, yaw: Math.PI / 2, step: 10 },
      { id: 'convey', x: 57, z: 9.0, yaw: Math.PI / 2, step: 12 },
      { id: 'maf', x: 80, z: 10.0, yaw: Math.PI / 2, step: 13 },
      { id: 'vent', x: 84.5, z: 34.4, yaw: Math.PI, step: 16 },
      { id: 'catwalk', x: 107.6, z: 44.6, yaw: -Math.PI / 2, step: 17 },
      { id: 'poppy', x: 145.4, z: 48.0, yaw: Math.PI / 2, step: 20 },
    ];

    W.allySpawns = [
      [45.0, 70.4], [51.0, 70.4], [43.0, 68.4], [53.0, 68.4], [45.6, 66.4], [50.4, 66.4],
      [42.0, 70.0], [54.0, 70.0], [46.4, 70.8], [49.6, 70.8], [43.6, 66.0], [52.4, 66.0],
      [44.4, 69.6], [51.6, 69.6], [46.0, 68.0], [50.0, 68.0], [42.8, 67.2], [53.2, 67.2],
      [45.2, 71.0], [50.8, 71.0], [44.0, 64.6], [52.0, 64.6], [47.2, 71.2], [48.8, 71.2],
      [43.2, 70.8], [52.8, 70.8], [46.8, 66.8], [49.2, 66.8], [45.8, 69.2],
    ];

    W.rebuildDyn();
    W.clearFields();
    return W;
  };

  /* ============ 조회 ============ */
  W.isWall = function (x, z) {
    const xi = Math.floor(x), zi = Math.floor(z);
    if (!inb(xi, zi)) return true;
    return W.grid[zi * W.W + xi] === 1;
  };
  W.isBlocked = function (x, z) {
    const xi = Math.floor(x), zi = Math.floor(z);
    if (!inb(xi, zi)) return true;
    const i = zi * W.W + xi;
    return W.grid[i] === 1 || W.dyn.has(i);
  };
  W.matAt = function (x, z) {
    const xi = Math.floor(x), zi = Math.floor(z);
    if (!inb(xi, zi)) return 'corridor';
    return W.mat[zi * W.W + xi] || 'corridor';
  };
  W.ceilAt = function (x, z) {
    const xi = Math.floor(x), zi = Math.floor(z);
    if (!inb(xi, zi)) return 3.4;
    return W.ceil[zi * W.W + xi] || 3.4;
  };
  W.roomAt = function (x, z) {
    let best = null, bd = 1e9;
    for (let i = 0; i < W.rooms.length; i++) {
      const r = W.rooms[i];
      const dx = Math.max(r.x0 - x, 0, x - (r.x1 + 1));
      const dz = Math.max(r.z0 - z, 0, z - (r.z1 + 1));
      const d = Math.hypot(dx, dz);
      if (d < bd) { bd = d; best = r; }
    }
    return best || W.rooms[0];
  };
  W.roomById = (id) => W.rooms.filter((r) => r.id === id)[0] || W.rooms[0];

  W.propSolid = function (p) {
    switch (p.t) {
      case 'desk': case 'deskBack': case 'secDesk': case 'counterLong': case 'giftCounter':
        return [(p.w || 3) / 2, (p.d || 1.4) / 2];
      case 'statuePlinth': return [3.2, 2.3];
      case 'statue': return [1.4, 1.2];
      case 'blockLetter': return [(p.s || 1.1) * 0.5, (p.s || 1.1) * 0.5];
      case 'huggyBox': return [(p.w || 1) / 2, (p.d || 0.8) / 2];
      case 'mafMachine': return [4.0, 2.1];
      case 'conveyorBelt': case 'mafBelt': return [(p.w || 6) / 2, (p.d || 1.6) / 2];
      case 'crateStack': case 'palletStack': return [1.05, 1.05];
      case 'shelfWall': case 'shelfSmall': case 'toyShelf':
        return p.rot ? [0.5, (p.w || 4) / 2] : [(p.w || 4) / 2, 0.5];
      case 'locker': return [0.45, 0.45];
      case 'generator': return [1.2, 0.9];
      case 'barrel': return [0.5, 0.5];
      case 'poleStand': return [0.4, 0.4];
      case 'displayStand': return [0.5, 0.5];
      case 'vcrStand': case 'vcrOld': return [0.6, 0.5];
      case 'glassCase': return [1.1, 0.9];
      case 'dollhouse': return [1.4, 1.2];
      case 'mafTank': return [1.4, 1.4];
      case 'panel': return [0.7, 0.5];
      case 'console': return [0.7, 0.5];
      case 'leverBank': return [2.2, 0.6];
      case 'scannerGate': return [0.9, 1.7];
      case 'toyHeap': return [(p.r || 1.2) * 0.75, (p.r || 1.2) * 0.75];
      case 'bench': return [(p.w || 2.6) / 2, 0.4];
      case 'chair': case 'trash': case 'plant': return [0.35, 0.35];
      case 'monitorBank': return [1.6, 0.5];
      case 'turnstile': return [1.6, 0.35];
      case 'toyShelf': return [1.0, 1.0];
      default: return null;
    }
  };

  W.canStand = function (x, z, r) {
    r = r == null ? 0.34 : r;
    if (W.isBlocked(x, z)) return false;
    if (W.isBlocked(x - r, z - r) || W.isBlocked(x + r, z - r) || W.isBlocked(x - r, z + r) || W.isBlocked(x + r, z + r)) return false;
    for (let i = 0; i < W.props.length; i++) {
      const p = W.props[i];
      const s = W.propSolid(p);
      if (!s) continue;
      if (p.y && p.y > 0.6) continue;
      if (Math.abs(p.x - x) < s[0] + r && Math.abs(p.z - z) < s[1] + r) return false;
    }
    return true;
  };

  W.los = function (x1, z1, x2, z2, stopBefore) {
    const dx = x2 - x1, dz = z2 - z1;
    const d = Math.hypot(dx, dz);
    const limit = Math.max(0, d - (stopBefore || 0));
    const steps = Math.ceil(limit * 6);
    for (let i = 1; i < steps; i++) {
      const t = (i / steps) * (limit / d);
      if (W.isBlocked(x1 + dx * t, z1 + dz * t)) return false;
    }
    return true;
  };

  /* ---------- BFS ---------- */
  const fieldCache = new Map();
  W.fieldVersion = 0;
  W.field = function (tx, tz) {
    const cx = Math.floor(tx), cz = Math.floor(tz);
    const key = cx + ',' + cz + ':' + W.fieldVersion;
    const hit = fieldCache.get(key);
    if (hit && performance.now() - hit.t < 2000) return hit.f;
    const dist = new Int16Array(W.W * W.H).fill(-1);
    const f = { dist, ok: false };
    if (!inb(cx, cz) || W.isBlocked(cx + 0.5, cz + 0.5)) { fieldCache.set(key, { f, t: performance.now() }); return f; }
    const q = new Int32Array(W.W * W.H);
    let head = 0, tail = 0;
    const start = cz * W.W + cx;
    dist[start] = 0; q[tail++] = start; f.ok = true;
    while (head < tail) {
      const cur = q[head++];
      const x = cur % W.W, z = (cur / W.W) | 0;
      const d = dist[cur] + 1;
      for (let k = 0; k < 4; k++) {
        const nx = x + (k === 0 ? 1 : k === 1 ? -1 : 0);
        const nz = z + (k === 2 ? 1 : k === 3 ? -1 : 0);
        if (!inb(nx, nz)) continue;
        const ni = nz * W.W + nx;
        if (dist[ni] !== -1 || W.grid[ni] === 1 || W.dyn.has(ni)) continue;
        dist[ni] = d; q[tail++] = ni;
      }
    }
    fieldCache.set(key, { f, t: performance.now() });
    if (fieldCache.size > 40) {
      let oldest = null, ot = 1e18;
      fieldCache.forEach((v, k) => { if (v.t < ot) { ot = v.t; oldest = k; } });
      fieldCache.delete(oldest);
    }
    return f;
  };
  W.clearFields = function () { fieldCache.clear(); W.fieldVersion++; };

  W.stepToward = function (x, z, tx, tz, arriveR) {
    const f = W.field(tx, tz);
    if (!f.ok) return null;
    const cx = Math.floor(x), cz = Math.floor(z);
    if (!inb(cx, cz)) return null;
    const here = f.dist[cz * W.W + cx];
    if (here < 0) return null;
    if (U.dist2(x, z, tx, tz) < (arriveR || 1.0) && W.los(x, z, tx, tz)) return { x: tx, z: tz, arrived: true };
    let best = here, bx = -1, bz = -1;
    for (let k = 0; k < 8; k++) {
      const dx = [1, -1, 0, 0, 1, 1, -1, -1][k], dz = [0, 0, 1, -1, 1, -1, 1, -1][k];
      const nx = cx + dx, nz = cz + dz;
      if (!inb(nx, nz)) continue;
      const ni = nz * W.W + nx;
      if (f.dist[ni] < 0) continue;
      if (dx && dz && (W.isBlocked(cx + dx + 0.5, cz + 0.5) || W.isBlocked(cx + 0.5, cz + dz + 0.5))) continue;
      const v = f.dist[ni] + (dx && dz ? 0.4 : 0);
      if (v < best) { best = v; bx = nx; bz = nz; }
    }
    if (bx < 0) return null;
    return { x: bx + 0.5, z: bz + 0.5, arrived: false };
  };

  W.isHole = function (x, z, dropOnly) {
    for (let k = 0; k < W.holes.length; k++) {
      const o = W.holes[k];
      if (o.filled) continue;
      if (dropOnly && !o.drop) continue;
      if (x > o.x0 && x < o.x1 && z > o.z0 && z < o.z1) return o;
    }
    return null;
  };

  W.nearestNode = function (x, z, kinds, maxD, py) {
    let best = null, bd = maxD || 2.8;
    for (let i = 0; i < W.nodes.length; i++) {
      const n = W.nodes[i];
      if (n.hidden) continue;
      if (kinds && kinds.indexOf(n.kind) < 0) continue;
      if (py != null && n.y != null && Math.abs(n.y - py) > 2.2) continue;
      const d = U.dist2(x, z, n.x, n.z);
      if (d < bd) { bd = d; best = n; }
    }
    return best;
  };

  W.debugCheck = function () {
    const closed = W.doors.filter((d) => !d.open).map((d) => d.id);
    W.doors.forEach((d) => { d.open = true; });
    W.rebuildDyn();
    const pts = [
      ['spawn', W.spawn.x, W.spawn.z], ['desk', 48, 66.6], ['gift', 64, 68], ['security', 31, 66.5],
      ['lobby', 48, 56], ['power', 20, 47], ['corridor', 48, 33], ['darkroom', 27, 29],
      ['darkhall', 25, 19], ['storage', 30, 8], ['convey', 60, 9], ['maf', 85, 12],
      ['mafStairs', 79.5, 29], ['ventIn', 84.5, 34.5], ['ventMid', 101, 47], ['ventOut', 104.5, 44.5],
      ['catwalk', 110, 46], ['poppywalk', 130, 48], ['poppyroom', 152, 48], ['case', 158, 48],
    ];
    const bad = [];
    for (const p of pts) if (W.isBlocked(p[1], p[2])) bad.push(p[0] + ' blocked');
    const startF = W.field(W.spawn.x, W.spawn.z);
    for (const p of pts) {
      const cx = Math.floor(p[1]), cz = Math.floor(p[2]);
      if (!inb(cx, cz) || startF.dist[cz * W.W + cx] < 0) bad.push(p[0] + ' unreachable');
    }
    W.doors.forEach((d) => { d.open = closed.indexOf(d.id) < 0; });
    W.rebuildDyn();
    return { bad, count: pts.length };
  };
})();
