/* 플레이타임 : 블루 핸드 — 장난감 공장 지도 · 구역 · 내비게이션 */
(function () {
  const PT = (window.PT = window.PT || {});
  const U = PT.U;
  const Wd = (PT.World = {});

  const W = 46, H = 38;
  Wd.W = W; Wd.H = H;
  Wd.grid = new Uint8Array(W * H);
  Wd.material = new Array(W * H).fill('lobby');

  const idx = (x, z) => z * W + x;
  const inb = (x, z) => x >= 0 && z >= 0 && x < W && z < H;

  function rect(x0, z0, x1, z1, val) {
    for (let z = z0; z <= z1; z++) for (let x = x0; x <= x1; x++) if (inb(x, z)) Wd.grid[idx(x, z)] = val;
  }
  function mat(x0, z0, x1, z1, m) {
    for (let z = z0; z <= z1; z++) for (let x = x0; x <= x1; x++) if (inb(x, z)) Wd.material[idx(x, z)] = m;
  }
  function carve(x0, z0, x1, z1, m) {
    rect(x0, z0, x1, z1, 0);
    if (m) mat(x0, z0, x1, z1, m);
  }
  // 벽도 재질을 지정해 방 벽면이 해당 구역 재질로 보이게 함
  function wallMat(x0, z0, x1, z1, m) {
    mat(x0, z0, x1, z1, m);
  }

  Wd.build = function () {
    Wd.grid.fill(1);
    Wd.material.fill('lobby');

    // ---- 방과 복도 ----
    carve(16, 22, 30, 35, 'lobby');      // 중앙 로비
    carve(2, 20, 12, 33, 'power');       // 전원실
    carve(13, 27, 15, 28, 'power');      // 로비-전원실 복도
    carve(33, 20, 43, 35, 'warehouse');  // 컨베이어 창고
    carve(31, 27, 32, 28, 'warehouse');  // 로비-창고 복도
    carve(16, 9, 30, 19, 'assembly');    // 장난감 조립실
    carve(22, 20, 23, 21, 'assembly');   // 로비-조립실 복도

    // 환기구 통로 (좁은 2칸 폭 미로)
    carve(20, 2, 21, 8, 'vent');         // V1: 입구 세로 통로
    carve(20, 2, 25, 3, 'vent');         // V2: 동쪽
    carve(24, 4, 25, 7, 'vent');         // V3: 남쪽
    carve(26, 6, 32, 7, 'vent');         // V4: 동쪽 → 탈출구
    // 환기구 입구 주변 벽 재질 (아래 자동 배정에서 세부 조정)
    wallMat(19, 1, 26, 8, 'vent');
    wallMat(19, 9, 19, 9, 'vent');
    wallMat(22, 8, 22, 8, 'assembly');

    // 탈출 셔터 구역
    carve(33, 4, 42, 16, 'exit');
    carve(43, 10, 45, 11, 'exit');       // 셔터 밖 출구 통로

    // 탈출구 주변 벽 재질
    wallMat(32, 3, 43, 3, 'exit');
    wallMat(32, 17, 43, 17, 'exit');
    wallMat(43, 4, 43, 9, 'exit');
    wallMat(43, 12, 43, 16, 'exit');
    wallMat(45, 9, 45, 9, 'exit');
    wallMat(45, 12, 45, 12, 'exit');

    // 벽면 재질 자동 배정: 가장 가까운 바닥 구역의 재질을 벽에 입힌다 (동률이면 환기구→탈출구→전원실→창고→조립실→로비 우선)
    {
      const prio = { vent: 6, exit: 5, power: 4, warehouse: 3, assembly: 2, lobby: 1 };
      const floorMat = Wd.material.slice();
      for (let z = 0; z < H; z++) for (let x = 0; x < W; x++) {
        if (Wd.grid[idx(x, z)] !== 1) continue;
        let best = null, bs = 1e9;
        for (let r = 1; r <= 4 && !best; r++) {
          for (let dz = -r; dz <= r; dz++) for (let dx = -r; dx <= r; dx++) {
            if (Math.max(Math.abs(dx), Math.abs(dz)) !== r) continue;
            const nx = x + dx, nz = z + dz;
            if (!inb(nx, nz) || Wd.grid[idx(nx, nz)] !== 0) continue;
            const m = floorMat[idx(nx, nz)] || 'lobby';
            const score = Math.hypot(dx, dz) - (prio[m] || 0) * 0.02;
            if (score < bs) { bs = score; best = m; }
          }
        }
        if (best) Wd.material[idx(x, z)] = best;
      }
    }

    // ---- 구역 ----
    Wd.zones = [
      { id: 'lobby', name: '중앙 로비', rect: [16, 22, 30, 35], tint: [1.0, 0.9, 0.74], ambient: 0.40, floorTone: '#1c2c32' },
      { id: 'power', name: '전원실', rect: [2, 20, 12, 33], tint: [1.0, 0.82, 0.6], ambient: 0.32, floorTone: '#2c241c' },
      { id: 'warehouse', name: '컨베이어 창고', rect: [33, 20, 43, 35], tint: [0.78, 0.94, 1.0], ambient: 0.36, floorTone: '#1a2c33' },
      { id: 'assembly', name: '장난감 조립실', rect: [16, 9, 30, 19], tint: [0.86, 1.0, 0.92], ambient: 0.38, floorTone: '#1b3032' },
      { id: 'vent', name: '환기구 통로', rect: [20, 2, 32, 8], tint: [0.85, 0.86, 1.0], ambient: 0.26, floorTone: '#14191c' },
      { id: 'exit', name: '탈출 셔터', rect: [33, 4, 42, 16], tint: [0.9, 1.0, 0.88], ambient: 0.36, floorTone: '#20282a' },
    ];
    Wd.corridorZone = { id: 'corridor', name: '공장 복도', tint: [0.8, 0.92, 0.95], ambient: 0.30, floorTone: '#1c2c32' };
    Wd.ventZone = Wd.zones[4];

    // ---- 동적 차단문 ----
    Wd.barrierState = { ventGate: true, ventDoor: false, exitShutter: true };
    const BARRIER_CELLS = {
      ventGate: [[20, 8], [21, 8]],
      ventDoor: [[34, 6], [34, 7]],
      exitShutter: [[43, 10], [43, 11]],
    };
    Wd.dyn = new Set();
    Wd.rebuildDyn = function () {
      Wd.dyn.clear();
      for (const name in BARRIER_CELLS) {
        if (Wd.barrierState[name]) for (const [x, z] of BARRIER_CELLS[name]) Wd.dyn.add(idx(x, z));
      }
    };
    Wd.setBarrier = function (name, closed) {
      if (Wd.barrierState[name] === !!closed) return;
      Wd.barrierState[name] = !!closed;
      Wd.rebuildDyn();
      Wd.clearFields();
    };
    Wd.applyState = function (st) {
      Wd.barrierState.ventGate = !st.ventGateOpen;
      Wd.barrierState.ventDoor = !!st.ventDoorClosed;
      Wd.barrierState.exitShutter = !st.exitOpen;
      Wd.rebuildDyn();
      Wd.clearFields();
    };
    Wd.rebuildDyn();

    // ---- 주요 지점 ----
    Wd.spawn = { x: 23.0, z: 32.4, a: 0 };
    Wd.statue = { x: 23.0, z: 27.0 };
    Wd.batteryPos = { x: 38.0, z: 30.05 };
    Wd.socketPos = { x: 27.6, z: 11.2 };
    Wd.ventGatePos = { x: 20.5, z: 8.5 };
    Wd.ventEntryPos = { x: 20.5, z: 9.9 };
    Wd.scannerPos = { x: 22.6, z: 9.25 };
    Wd.leverPos = { x: 39.0, z: 4.85 };
    Wd.shutterPos = { x: 43.5, z: 10.5 };
    Wd.ventDoorPos = { x: 34.5, z: 6.5 };
    Wd.winPos = { x: 44.5, z: 10.5 };

    // 전선 기둥 (회로 A: 전원실, 회로 B: 창고)
    Wd.poles = [
      { id: 'A_blue', pair: 'A', side: 0, x: 4.8, z: 24.0, y: 1.38, name: '파란 기둥 A', range: 7.5, room: '전원실' },
      { id: 'A_red', pair: 'A', side: 1, x: 9.2, z: 24.0, y: 1.38, name: '빨간 기둥 A', range: 7.5, room: '전원실' },
      { id: 'B_blue', pair: 'B', side: 0, x: 35.2, z: 23.4, y: 1.38, name: '파란 기둥 B', range: 7.5, room: '컨베이어 창고' },
      { id: 'B_red', pair: 'B', side: 1, x: 41.0, z: 23.4, y: 1.38, name: '빨간 기둥 B', range: 7.5, room: '컨베이어 창고' },
    ];
    Wd.scanner = { id: 'scanner', kind: 'scanner', side: 1, x: 22.6, z: 9.3, y: 1.75, range: 7.0, name: '환기구 스캐너' };
    Wd.lever = { id: 'lever', kind: 'lever', side: 1, x: 39.0, z: 4.95, y: 1.88, range: 8.5, name: '비상 레버' };

    // ---- Make-a-Friend (장난감 조립 라인) 부품 단자 · 레버 · 코드 모니터 ----
    // side: 0=파란 손(L), 1=빨간 손(R), 2=아무 손
    Wd.parts = [
      { id: 'R', name: '빨간 부품 단자', side: 1, x: 23.95, z: 13.88, y: 1.33, range: 7.6 },
      { id: 'Y', name: '노란 부품 단자', side: 2, x: 24.80, z: 13.88, y: 1.33, range: 7.6 },
      { id: 'B', name: '파란 부품 단자', side: 0, x: 25.65, z: 13.88, y: 1.33, range: 7.6 },
    ];
    Wd.makeLever = { id: 'makelever', kind: 'makelever', side: 1, x: 26.38, z: 13.42, y: 1.62, range: 7.6, name: '조립기 레버' };
    // 완성된 장난감이 조립실 컨베이어에서 굴러나와 검수 스캐너로 가는 경로
    Wd.toyPath = [
      [27.5, 17.05], [26.35, 16.2], [26.35, 11.9], [26.35, 10.45], [23.3, 10.35], [22.6, 9.85],
    ];
    Wd.toyEnd = { x: 22.6, z: 9.85 };
    // 환기구 추격전 클라이맥스: 천장에 매달린 무거운 철제 상자
    Wd.dropCrate = { x: 32.35, z: 6.5, y: 2.0 };
    // 블루가 복도 모퉁이·문 너머·벽 모서리에서 엿보는 지점 (벽에 붙은 모서리 위치)
    Wd.peekSpots = [
      { x: 15.5, z: 27.18, label: '전원실 복도 모퉁이' },
      { x: 31.55, z: 27.18, label: '창고 복도 모퉁이' },
      { x: 22.22, z: 20.62, label: '조립실 문 너머' },
      { x: 16.42, z: 34.75, label: '로비 어두운 모서리' },
      { x: 29.75, z: 22.42, label: '로비 벽 모서리' },
      { x: 2.55, z: 33.55, label: '전원실 모서리' },
      { x: 30.35, z: 9.72, label: '조립실 모서리' },
      { x: 42.3, z: 4.65, label: '탈출구 어둠 모서리' },
    ];

    // ---- 프롭 ----
    Wd.props = [];
    const prop = (type, x, z, s, extra) => {
      const p = Object.assign({ type, x, z, s: s || 1 }, extra || {});
      Wd.props.push(p);
      return p;
    };
    const solid = (type, x, z, hw, hd, s, extra) => prop(type, x, z, s, Object.assign({ solid: [hw, hd] }, extra || {}));

    // 로비
    solid('statue', 23.0, 27.0, 1.05, 0.45, 1.0);
    prop('poster', 19.6, 22.35, 1.0, { y0: 1.15 });
    prop('poster', 26.8, 22.35, 1.0, { y0: 1.15 });
    solid('teddy', 17.8, 30.4, 0.55, 0.45, 1.0);
    solid('teddy', 28.4, 31.2, 0.55, 0.45, 1.0);
    prop('toyheap', 20.2, 33.7, 1.0);
    prop('toyheap', 26.4, 24.6, 1.0);
    solid('crate', 17.2, 23.2, 0.52, 0.45, 0.9);
    solid('crate', 28.6, 34.0, 0.52, 0.45, 0.9);
    prop('chains', 21.0, 23.8, 1.0, { y0: 0.8 });
    prop('handprint', 16.35, 29.6, 1.0, { y0: 1.05 });

    // 전원실
    Wd.poles.forEach((p) => prop('powerpole', p.x, p.z, 1.0, { poleId: p.id, solid: [0.26, 0.26], y0: 0 }));
    solid('barrel', 3.0, 21.0, 0.34, 0.34, 1.0);
    solid('barrel', 11.0, 32.0, 0.34, 0.34, 1.0);
    solid('crate', 3.0, 31.6, 0.52, 0.45, 1.0);
    solid('shelf', 11.2, 21.4, 0.68, 0.42, 1.0);
    prop('handprint', 6.6, 20.36, 1.0, { y0: 1.1 });
    prop('chains', 7.0, 22.6, 1.0, { y0: 0.75 });

    // 컨베이어 창고
    solid('conveyor', 35.6, 30.2, 0.98, 0.34, 1.0);
    solid('conveyor', 38.0, 30.2, 0.98, 0.34, 1.0);
    solid('conveyor', 40.4, 30.2, 0.98, 0.34, 1.0);
    solid('shelf', 33.9, 33.9, 0.68, 0.42, 1.0);
    solid('shelf', 42.1, 33.9, 0.68, 0.42, 1.0);
    solid('crate', 34.0, 20.8, 0.52, 0.45, 1.0);
    solid('crate', 42.0, 20.8, 0.52, 0.45, 1.0);
    solid('teddy', 42.0, 26.6, 0.55, 0.45, 1.0);
    solid('pallet', 34.5, 25.6, 0.58, 0.36, 1.0);
    prop('toyheap', 37.0, 33.0, 1.0);
    solid('barrel', 42.1, 31.0, 0.34, 0.34, 1.0);
    prop('chains', 38.0, 22.8, 1.0, { y0: 0.85 });

    // 장난감 조립실
    solid('press', 24.8, 13.2, 1.18, 0.56, 1.0);
    solid('socket', 27.6, 11.2, 0.44, 0.36, 1.0);
    prop('scanner', 22.6, 9.25, 1.0, { y0: 1.15 });
    prop('ventgate', 20.5, 8.55, 1.0, { y0: 0 });
    // Make-a-Friend: 색상 코드 모니터 · 부품 단자 3개 · 조립기 레버
    prop('codemonitor', 24.8, 13.62, 1.0, { y0: 2.16 });
    for (const pt of Wd.parts) prop('part', pt.x, pt.z, 1.0, { partId: pt.id, y0: 1.08 });
    prop('makelever', 26.38, 13.42, 1.0, { y0: 0, makelever: true });
    solid('shelf', 16.8, 11.5, 0.68, 0.42, 1.0);
    solid('shelf', 29.2, 17.8, 0.68, 0.42, 1.0);
    solid('crate', 17.4, 17.9, 0.52, 0.45, 1.0);
    solid('crate', 29.0, 13.8, 0.52, 0.45, 1.0);
    solid('conveyor', 27.5, 17.6, 0.98, 0.34, 1.0);
    solid('pallet', 17.6, 14.8, 0.58, 0.36, 1.0);
    solid('pallet', 29.1, 15.6, 0.58, 0.36, 1.0);
    prop('toyheap', 21.4, 11.3, 1.0);
    prop('toyheap', 25.6, 10.1, 1.0);
    prop('chains', 23.4, 10.4, 1.0, { y0: 0.8 });
    prop('handprint', 28.6, 9.36, 1.0, { y0: 1.05 });

    // 환기구 통로
    prop('fan', 21.25, 5.4, 1.0, { y0: 1.35 });
    prop('handprint', 25.3, 5.2, 1.0, { y0: 0.8 });
    prop('fan', 28.8, 5.4, 1.0, { y0: 1.35 });
    // 환기구 끝 천장에 매달린 철제 상자 (추격 클라이맥스용)
    prop('dropcrate', Wd.dropCrate.x, Wd.dropCrate.z, 1.0, { y0: 0, crate: true });

    // 탈출 셔터 구역
    solid('lever', 39.0, 4.85, 0.3, 0.15, 1.0, { y0: 1.15 });
    prop('exitshutter', 43.55, 10.5, 1.0, { y0: 0, shutter: true });
    prop('ventdoor', 34.5, 6.5, 1.0, { y0: 0, ventdoor: true });
    solid('crate', 34.0, 14.8, 0.52, 0.45, 1.0);
    solid('crate', 41.8, 14.8, 0.52, 0.45, 1.0);
    solid('shelf', 40.8, 12.8, 0.68, 0.42, 1.0);
    solid('barrel', 41.7, 5.3, 0.34, 0.34, 1.0);
    solid('teddy', 36.6, 13.8, 0.55, 0.45, 1.0);
    prop('toyheap', 38.0, 9.0, 1.0);
    prop('poster', 35.2, 4.35, 1.0, { y0: 1.15 });
    prop('chains', 36.0, 12.4, 1.0, { y0: 0.85 });

    // ---- 천장 조명 ----
    Wd.lamps = [
      // 로비
      { x: 23.0, z: 32.9, c: [1.0, 0.84, 0.52], i: 1.05, r: 9.0, emergency: true },
      { x: 18.8, z: 25.0, c: [0.34, 0.95, 0.92], i: 0.82, r: 7.5, flick: true },
      { x: 27.2, z: 25.0, c: [0.42, 0.68, 1.0], i: 0.82, r: 7.5 },
      { x: 23.0, z: 23.3, c: [0.98, 0.45, 0.74], i: 0.7, r: 6.5, flick: true },
      // 전원실
      { x: 6.8, z: 27.0, c: [1.0, 0.7, 0.3], i: 0.92, r: 8.0, flick: true },
      { x: 3.8, z: 30.4, c: [1.0, 0.66, 0.28], i: 0.58, r: 6.5 },
      { x: 10.4, z: 21.6, c: [1.0, 0.3, 0.24], i: 0.56, r: 6.0, emergency: true },
      // 창고
      { x: 38.0, z: 28.1, c: [0.55, 0.9, 1.0], i: 0.96, r: 9.0 },
      { x: 35.2, z: 23.2, c: [0.42, 0.64, 1.0], i: 0.62, r: 5.5, emergency: true },
      { x: 41.0, z: 23.2, c: [1.0, 0.34, 0.3], i: 0.62, r: 5.5, emergency: true },
      { x: 38.0, z: 34.2, c: [0.92, 0.8, 0.55], i: 0.6, r: 7.0, flick: true },
      // 조립실
      { x: 22.6, z: 15.8, c: [0.58, 1.0, 0.86], i: 0.92, r: 8.5 },
      { x: 24.8, z: 11.7, c: [1.0, 0.55, 0.66], i: 0.76, r: 7.5, flick: true },
      { x: 20.5, z: 9.8, c: [0.5, 1.0, 0.7], i: 0.62, r: 5.5, emergency: true },
      { x: 28.2, z: 12.4, c: [0.5, 0.85, 1.0], i: 0.7, r: 6.5 },
      // 환기구
      { x: 20.6, z: 5.6, c: [1.0, 0.26, 0.22], i: 0.56, r: 4.5, flick: true },
      { x: 22.8, z: 2.7, c: [0.35, 0.52, 1.0], i: 0.46, r: 4.2 },
      { x: 24.8, z: 5.0, c: [1.0, 0.26, 0.22], i: 0.52, r: 4.2, flick: true },
      { x: 28.8, z: 6.7, c: [0.35, 0.55, 1.0], i: 0.52, r: 4.6 },
      { x: 31.6, z: 6.9, c: [1.0, 0.3, 0.25], i: 0.5, r: 4.2, flick: true },
      // 탈출구
      { x: 37.8, z: 9.5, c: [0.4, 1.0, 0.66], i: 0.88, r: 8.5, emergency: true },
      { x: 41.2, z: 11.8, c: [1.0, 0.78, 0.5], i: 0.8, r: 7.0, flick: true },
      { x: 36.0, z: 5.2, c: [0.62, 0.76, 0.92], i: 0.5, r: 6.0 },
      { x: 39.2, z: 6.0, c: [1.0, 0.35, 0.3], i: 0.5, r: 4.0 },
      // 복도
      { x: 14.5, z: 27.2, c: [0.55, 0.85, 0.82], i: 0.58, r: 5.5, flick: true },
      { x: 31.5, z: 27.2, c: [0.55, 0.85, 0.82], i: 0.58, r: 5.5 },
      { x: 22.8, z: 20.4, c: [0.66, 0.85, 0.92], i: 0.62, r: 5.5, flick: true },
    ];

    // 괴물 순찰 지점 (조립실 기계 앞 포함)
    Wd.patrolSpots = [
      [17.6, 24.6], [28.4, 24.6], [23.0, 33.2], [14.5, 27.5], [6.2, 27.4], [10.4, 29.2],
      [31.5, 27.5], [37.8, 27.6], [39.6, 32.4], [22.6, 20.5], [22.4, 16.2], [18.7, 13.2], [27.6, 15.0],
    ];
    // AI/괴물 BFS용 장애물 셀 집합 (프롭이 차지한 칸)
    Wd.aiBlocked = new Set();
    for (const p of Wd.props) {
      if (!p.solid) continue;
      const hw = p.solid[0] + 0.16, hd = p.solid[1] + 0.16;
      for (let z = Math.floor(p.z - hd); z <= Math.floor(p.z + hd); z++) for (let x = Math.floor(p.x - hw); x <= Math.floor(p.x + hw); x++) {
        if (!inb(x, z)) continue;
        const cx = x + 0.5, cz = z + 0.5;
        if (Math.abs(cx - p.x) < hw && Math.abs(cz - p.z) < hd) Wd.aiBlocked.add(idx(x, z));
      }
    }

    Wd.allySpawns = [
      [22.0, 31.4], [24.0, 31.4], [21.4, 32.8], [24.6, 32.8], [22.0, 33.6], [24.0, 33.6],
      [21.0, 30.8], [25.2, 30.8], [23.0, 30.8], [23.0, 34.0], [20.6, 31.8], [25.4, 31.8],
      [21.4, 34.0], [24.8, 34.0], [22.4, 29.8], [24.0, 29.8], [20.8, 29.6], [25.6, 29.6],
      [21.6, 30.0], [24.4, 30.0], [22.6, 31.0], [23.4, 31.0], [21.2, 32.2], [25.0, 32.2],
      [22.2, 33.2], [23.8, 33.2], [20.8, 30.6], [25.4, 30.4], [23.0, 29.2],
    ];
    return Wd;
  };

  Wd.isWall = function (x, z) {
    const xi = Math.floor(x), zi = Math.floor(z);
    if (!inb(xi, zi)) return true;
    return Wd.grid[idx(xi, zi)] === 1;
  };
  Wd.isBlocked = function (x, z) {
    const xi = Math.floor(x), zi = Math.floor(z);
    if (!inb(xi, zi)) return true;
    const i = idx(xi, zi);
    return Wd.grid[i] === 1 || Wd.dyn.has(i);
  };
  Wd.solid = function (x, z, r) {
    r = r == null ? 0.26 : r;
    return Wd.isBlocked(x - r, z - r) || Wd.isBlocked(x + r, z - r) || Wd.isBlocked(x - r, z + r) || Wd.isBlocked(x + r, z + r);
  };
  Wd.canStand = function (x, z, r) {
    r = r == null ? 0.26 : r;
    if (Wd.solid(x, z, r)) return false;
    for (const p of Wd.props) {
      if (!p.solid) continue;
      const hw = p.solid[0], hd = p.solid[1];
      if (Math.abs(p.x - x) < hw + r && Math.abs(p.z - z) < hd + r) return false;
    }
    return true;
  };
  Wd.zoneAt = function (x, z) {
    for (const zn of Wd.zones) {
      const r = zn.rect;
      if (x >= r[0] && x <= r[2] + 1 && z >= r[1] && z <= r[3] + 1) return zn;
    }
    return Wd.corridorZone;
  };
  Wd.zoneById = function (id) {
    for (const z of Wd.zones) if (z.id === id) return z;
    return Wd.corridorZone;
  };
  Wd.materialAt = function (x, z) {
    const xi = Math.floor(x), zi = Math.floor(z);
    if (!inb(xi, zi)) return 'exit';
    return Wd.material[idx(xi, zi)] || 'lobby';
  };
  Wd.los = function (x1, z1, x2, z2, ignoreDyn) {
    const dx = x2 - x1, dz = z2 - z1;
    const d = Math.hypot(dx, dz);
    const steps = Math.ceil(d * 8);
    for (let i = 1; i < steps; i++) {
      const t = i / steps;
      const x = x1 + dx * t, z = z1 + dz * t;
      if (ignoreDyn) { if (Wd.isWall(x, z)) return false; }
      else if (Wd.isBlocked(x, z)) return false;
    }
    return true;
  };

  /* BFS 거리장 */
  const fieldCache = new Map();
  Wd.field = function (tx, tz) {
    const cx = Math.floor(tx), cz = Math.floor(tz);
    const key = cx + ',' + cz + ':' + Wd.fieldVersion;
    const hit = fieldCache.get(key);
    if (hit && performance.now() - hit.t < 3500) return hit.f;
    const dist = new Int32Array(W * H).fill(-1);
    if (!inb(cx, cz) || Wd.grid[idx(cx, cz)] === 1 || Wd.aiBlocked.has(idx(cx, cz))) {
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
        if (Wd.grid[ni] === 1 || Wd.dyn.has(ni) || Wd.aiBlocked.has(ni) || dist[ni] !== -1) continue;
        dist[ni] = d; q[tail++] = ni;
      }
    }
    const f = { dist, size: tail };
    fieldCache.set(key, { f, t: performance.now() });
    if (fieldCache.size > 80) {
      let oldest = null, oldestT = 1e18;
      for (const [k, v] of fieldCache) if (v.t < oldestT) { oldestT = v.t; oldest = k; }
      fieldCache.delete(oldest);
    }
    return f;
  };
  Wd.clearFields = function () { fieldCache.clear(); Wd.fieldVersion = (Wd.fieldVersion || 0) + 1; };
  Wd.fieldVersion = 0;

  Wd.stepToward = function (x, z, tx, tz, reach) {
    const f = Wd.field(tx, tz).dist;
    if (!f || f.length === 0) return null;
    const cx = Math.floor(x), cz = Math.floor(z);
    if (!inb(cx, cz)) return null;
    const here = f[idx(cx, cz)];
    if (here <= 0) return { x, z, arrived: true };
    if (U.dist2(x, z, tx, tz) < (reach || 0.75) && Wd.los(x, z, tx, tz)) return { x: tx, z: tz, arrived: true };
    let best = here, bx = -1, bz = -1;
    for (let k = 0; k < 8; k++) {
      const dx = [1, -1, 0, 0, 1, 1, -1, -1][k], dz = [0, 0, 1, -1, 1, -1, 1, -1][k];
      const nx = cx + dx, nz = cz + dz;
      if (!inb(nx, nz)) continue;
      const ni = idx(nx, nz);
      if (f[ni] < 0) continue;
      if (dx && dz && (Wd.isBlocked(cx + dx + 0.5, cz + 0.5) || Wd.isBlocked(cx + 0.5, cz + dz + 0.5))) continue;
      const v = f[ni] + (dx && dz ? 0.45 : 0);
      if (v < best && Wd.canStand(nx + 0.5, nz + 0.5, 0.16)) { best = v; bx = nx; bz = nz; }
    }
    if (bx < 0) {
      // 장애물에 막힌 경우 인접한 통과 가능한 칸으로 우회
      for (let k = 0; k < 4; k++) {
        const dx = [1, -1, 0, 0][k], dz = [0, 0, 1, -1][k];
        const nx = cx + dx, nz = cz + dz;
        if (inb(nx, nz) && f[idx(nx, nz)] >= 0 && !Wd.aiBlocked.has(idx(nx, nz))) return { x: nx + 0.5, z: nz + 0.5, arrived: false };
      }
      return null;
    }
    return { x: bx + 0.5, z: bz + 0.5, arrived: false };
  };

  Wd.randomFloorIn = function (rect, tries) {
    for (let i = 0; i < (tries || 50); i++) {
      const x = U.rand(rect[0] + 0.6, rect[2] + 1.4);
      const z = U.rand(rect[1] + 0.6, rect[3] + 1.4);
      if (Wd.canStand(x, z, 0.36)) return { x, z };
    }
    return { x: rect[0] + 1.5, z: rect[1] + 1.5 };
  };
  Wd.zoneCenter = function (id) {
    const z = Wd.zoneById(id);
    return { x: (z.rect[0] + z.rect[2] + 1) / 2, z: (z.rect[1] + z.rect[3] + 1) / 2 };
  };
})();
