/* 플레이타임 : 블루 핸드 — 챕터 1 「A Tight Squeeze」 원작 재현 지도 · 구역 · 내비게이션 */
(function () {
  const PT = (window.PT = window.PT || {});
  const U = PT.U;
  const Wd = (PT.World = {});

  const W = 46, H = 38;
  Wd.W = W; Wd.H = H;
  Wd.grid = new Uint8Array(W * H);
  Wd.material = new Array(W * H).fill('reception');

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

  Wd.build = function () {
    Wd.grid.fill(1);
    Wd.material.fill('reception');

    /* ================= 챕터 1 동선 (남 → 북) ================= */
    // ① 입구 리셉션 (시작)
    carve(17, 30, 29, 36, 'reception');
    carve(30, 33, 31, 34, 'reception');   // 리셉션 ↔ 그랩팩 보관실
    // ② 그랩팩 보관실 (파란 왼손)
    carve(32, 31, 38, 36, 'grabroom');
    carve(34, 29, 35, 30, 'security');    // 보관실 ↔ 보안실 (색상 코드 문)
    // ③ 보안실 (기차 색상 코드)
    carve(32, 23, 38, 28, 'security');
    carve(30, 24, 31, 25, 'lobby');      // 보안실 ↔ 로비
    // ④ 중앙 로비 (거대 동상 · 열쇠)
    carve(16, 18, 29, 27, 'lobby');
    carve(22, 28, 23, 29, 'lobby');      // 로비 ↔ 리셉션
    carve(14, 22, 15, 23, 'power');      // 로비 ↔ 전원실 (열쇠로 여는 문)
    // ⑤ 전원실 (기둥 전선 감기 → 정전)
    carve(4, 19, 13, 27, 'power');
    // ⑥ 2층 작업실 (빨간 오른손) — 동상 실종 후 통로 개방
    carve(30, 17, 31, 18, 'workshop');
    carve(32, 14, 41, 20, 'workshop');
    // ⑦ Make-a-Friend 조립실
    carve(22, 17, 23, 17, 'assembly');   // 로비 ↔ 조립실
    carve(16, 8, 29, 16, 'assembly');
    // ⑧ 환기구 미로 (좁은 붉은 통로 · 막다른 다리)
    carve(20, 4, 21, 7, 'vent');         // 입구 세로 통로
    carve(20, 4, 26, 5, 'vent');         // 동쪽
    carve(25, 1, 26, 4, 'vent');         // 북쪽
    carve(25, 1, 31, 2, 'vent');         // 동쪽 다리 (막다른 끝)
    // ⑨ 양귀비 꽃 복도 (원작 엔딩)
    carve(33, 1, 42, 5, 'poppy');

    // 벽면 재질 자동 배정 (가장 가까운 바닥 구역의 재질)
    {
      const prio = { vent: 9, poppy: 8, workshop: 6, assembly: 5, power: 4, security: 3, grabroom: 2, lobby: 1, reception: 0 };
      const floorMat = Wd.material.slice();
      for (let z = 0; z < H; z++) for (let x = 0; x < W; x++) {
        if (Wd.grid[idx(x, z)] !== 1) continue;
        let best = null, bs = 1e9;
        for (let r = 1; r <= 4 && !best; r++) {
          for (let dz = -r; dz <= r; dz++) for (let dx = -r; dx <= r; dx++) {
            if (Math.max(Math.abs(dx), Math.abs(dz)) !== r) continue;
            const nx = x + dx, nz = z + dz;
            if (!inb(nx, nz) || Wd.grid[idx(nx, nz)] !== 0) continue;
            const m = floorMat[idx(nx, nz)] || 'reception';
            const score = Math.hypot(dx, dz) - (prio[m] || 0) * 0.02;
            if (score < bs) { bs = score; best = m; }
          }
        }
        if (best) Wd.material[idx(x, z)] = best;
      }
    }

    /* ================= 구역 ================= */
    Wd.zones = [
      { id: 'reception', name: '입구 리셉션', rect: [17, 30, 29, 36], tint: [1.0, 0.9, 0.74], ambient: 0.44, floorTone: '#26343a' },
      { id: 'grabroom', name: '그랩팩 보관실', rect: [32, 31, 38, 36], tint: [0.9, 0.96, 1.0], ambient: 0.38, floorTone: '#1e2d34' },
      { id: 'security', name: '보안실', rect: [32, 23, 38, 28], tint: [0.8, 0.93, 1.0], ambient: 0.34, floorTone: '#1b2730' },
      { id: 'lobby', name: '중앙 로비', rect: [16, 18, 29, 27], tint: [1.0, 0.9, 0.74], ambient: 0.42, floorTone: '#1c2c32' },
      { id: 'power', name: '전원실', rect: [4, 19, 13, 27], tint: [1.0, 0.82, 0.6], ambient: 0.31, floorTone: '#2c241c' },
      { id: 'workshop', name: '2층 작업실', rect: [32, 14, 41, 20], tint: [0.94, 1.0, 0.9], ambient: 0.36, floorTone: '#202e2b' },
      { id: 'assembly', name: 'Make-a-Friend 조립실', rect: [16, 8, 29, 16], tint: [0.86, 1.0, 0.92], ambient: 0.38, floorTone: '#1b3032' },
      { id: 'vent', name: '환기구 통로', rect: [20, 1, 32, 7], tint: [1.0, 0.78, 0.78], ambient: 0.26, floorTone: '#1a1414' },
      { id: 'poppy', name: '양귀비 꽃 복도', rect: [33, 1, 42, 5], tint: [1.0, 0.86, 0.92], ambient: 0.62, floorTone: '#2a2026' },
    ];
    Wd.corridorZone = { id: 'corridor', name: '공장 복도', tint: [0.8, 0.92, 0.95], ambient: 0.30, floorTone: '#1c2c32' };
    Wd.ventZone = Wd.zones[7];
    Wd.poppyZone = Wd.zones[8];

    /* ================= 동적 차단문 ================= */
    Wd.barrierState = { securityDoor: true, powerDoor: true, workshopGate: true, assemblyDoor: true, ventGate: true, abyssGate: true };
    const BARRIER_CELLS = {
      securityDoor: [[34, 29], [35, 29]],   // 보관실 → 보안실
      powerDoor: [[15, 22], [15, 23]],      // 로비 → 전원실
      workshopGate: [[31, 17], [31, 18]],   // 로비 → 2층 작업실
      assemblyDoor: [[22, 17], [23, 17]],   // 로비 → 조립실
      ventGate: [[20, 7], [21, 7]],         // 조립실 → 환기구
      abyssGate: [[32, 1], [32, 2]],        // 무너진 다리 → 양귀비 복도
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
      if (!st) return;
      Wd.barrierState.securityDoor = !st.securityOpen;
      Wd.barrierState.powerDoor = !st.powerDoorOpen;
      Wd.barrierState.workshopGate = !st.workshopOpen;
      Wd.barrierState.assemblyDoor = !st.assemblyOpen;
      Wd.barrierState.ventGate = !st.ventGateOpen;
      Wd.barrierState.abyssGate = !st.abyssOpen;
      Wd.rebuildDyn();
      Wd.clearFields();
    };
    Wd.rebuildDyn();

    /* ================= 주요 지점 ================= */
    Wd.spawn = { x: 23.0, z: 34.7, a: 0 };          // 리셉션, 북쪽(로비)을 바라봄
    Wd.frontDesk = { x: 23.0, z: 31.9 };
    Wd.blueStand = { x: 35.4, z: 33.7 };
    Wd.redStand = { x: 37.4, z: 16.6 };
    Wd.codePanel = { x: 35.0, z: 23.55 };
    Wd.trainPos = { x: 33.3, z: 26.0 };
    Wd.statue = { x: 22.5, z: 22.4 };
    Wd.keyPos = { x: 22.5, z: 23.98, y: 1.86 };     // 동상이 내민 손에 매달린 전원실 열쇠
    Wd.powerDoorPos = { x: 15.0, z: 22.5 };
    Wd.statueGapPos = { x: 22.5, z: 18.42 };        // 동상이 사라진 뒤 문 틈에서 팔이 빠져나가는 지점
    Wd.pillars = [
      { id: 'P1', x: 5.4, z: 23.6, y: 1.55, name: '전원 기둥 1' },
      { id: 'P2', x: 8.8, z: 20.4, y: 1.55, name: '전원 기둥 2' },
      { id: 'P3', x: 11.2, z: 25.8, y: 1.55, name: '전원 기둥 3' },
    ];
    Wd.workshopGatePos = { x: 31.0, z: 17.5 };
    Wd.socketPos = { x: 27.9, z: 14.6 };            // 조립실 소켓(장식) — 챕터1에서는 전원만 사용
    Wd.scannerPos = { x: 22.6, z: 9.3 };
    Wd.scanner = { id: 'scanner', kind: 'scanner', side: 1, x: 22.6, z: 9.32, y: 1.72, range: 7.0, name: '검수 스캐너' };
    Wd.ventEntryPos = { x: 20.6, z: 7.9 };
    Wd.ventGatePos = { x: 20.6, z: 7.5 };
    Wd.dropCrate = { x: 29.6, z: 1.5, y: 2.05 };
    Wd.bridgeFrom = { x: 28.0, z: 1.5 };
    Wd.casePos = { x: 40.4, z: 3.0 };

    /* ---- 보안실 색상 코드 버튼 (기차 색 순서 입력) ---- */
    Wd.codeBtns = [
      { id: 'R', x: 34.15, z: 23.68, y: 1.32, name: '빨간 버튼' },
      { id: 'Y', x: 35.00, z: 23.68, y: 1.32, name: '노란 버튼' },
      { id: 'B', x: 35.85, z: 23.68, y: 1.32, name: '파란 버튼' },
    ];

    /* ---- Make-a-Friend 부품 단자 · 레버 ---- */
    // side: 0=파란 손(L), 1=빨간 손(R), 2=아무 손
    Wd.parts = [
      { id: 'R', name: '빨간 부품 단자', side: 1, x: 23.95, z: 13.88, y: 1.33, range: 7.6 },
      { id: 'Y', name: '노란 부품 단자', side: 2, x: 24.80, z: 13.88, y: 1.33, range: 7.6 },
      { id: 'B', name: '파란 부품 단자', side: 0, x: 25.65, z: 13.88, y: 1.33, range: 7.6 },
    ];
    Wd.makeLever = { id: 'makelever', kind: 'makelever', side: 1, x: 26.30, z: 12.85, y: 1.62, range: 7.6, name: '조립기 레버' };
    // 완성된 장난감이 프레스 → 컨베이어 → 검수 스캐너로 굴러가는 경로
    Wd.toyPath = [
      [25.10, 14.35], [26.30, 13.60], [26.30, 12.10], [26.30, 10.55], [23.10, 10.30], [22.60, 9.62],
    ];
    Wd.toyEnd = { x: 22.6, z: 9.62 };

    /* ---- 블루가 엿보는 지점 (새 동선 기준 모서리) ---- */
    Wd.peekSpots = [
      { x: 15.55, z: 22.05, label: '전원실 문 너머' },
      { x: 30.45, z: 27.55, label: '보안실 복도 모퉁이' },
      { x: 22.10, z: 17.55, label: '조립실 문 틈' },
      { x: 30.45, z: 17.55, label: '작업실 통로' },
      { x: 16.45, z: 26.55, label: '로비 서쪽 어둠' },
      { x: 29.55, z: 18.55, label: '로비 북동 벽 모서리' },
      { x: 23.55, z: 29.55, label: '리셉션 복도' },
      { x: 38.45, z: 20.45, label: '작업실 그림자' },
      { x: 28.55, z: 15.55, label: '조립실 기계 뒤' },
      { x: 19.55, z: 7.55, label: '환기구 입구' },
    ];

    /* ================= 프롭 ================= */
    Wd.props = [];
    const prop = (type, x, z, s, extra) => {
      const p = Object.assign({ type, x, z, s: s || 1 }, extra || {});
      Wd.props.push(p);
      return p;
    };
    const solid = (type, x, z, hw, hd, s, extra) => prop(type, x, z, s, Object.assign({ solid: [hw, hd] }, extra || {}));

    /* ---- ① 입구 리셉션 ---- */
    solid('desk', 23.0, 31.9, 1.65, 0.46, 1.0);
    prop('logowall', 23.0, 30.18, 1.0, { y0: 1.15, rot: 0 });
    prop('vhs', 21.4, 31.85, 1.0, { y0: 1.12 });
    prop('poster', 19.2, 30.2, 1.0, { y0: 1.2, rot: 0 });
    prop('poster', 26.9, 30.2, 1.0, { y0: 1.2, rot: 0 });
    solid('bench', 18.4, 33.8, 0.72, 0.32, 1.0);
    solid('bench', 27.6, 33.8, 0.72, 0.32, 1.0);
    solid('teddy', 17.9, 35.3, 0.5, 0.4, 1.0);
    solid('teddy', 28.2, 35.4, 0.5, 0.4, 1.0);
    prop('toyheap', 20.4, 35.6, 1.0);
    solid('crate', 28.8, 31.2, 0.5, 0.44, 0.9);
    prop('handprint', 17.35, 32.6, 1.0, { y0: 1.05, rot: Math.PI / 2 });
    prop('chains', 21.4, 30.35, 1.0, { y0: 0.9, rot: 0 });

    /* ---- ② 그랩팩 보관실 ---- */
    solid('handstand', Wd.blueStand.x, Wd.blueStand.z, 0.32, 0.3, 1.0);
    prop('handpickup', Wd.blueStand.x, Wd.blueStand.z, 1.0, { y0: 1.02, hand: 'blue', rot: Math.PI });
    prop('grabposter', 36.9, 31.2, 1.0, { y0: 1.35, rot: 0 });
    solid('shelf', 32.6, 35.4, 0.66, 0.4, 1.0);
    solid('shelf', 37.8, 35.4, 0.66, 0.4, 1.0);
    solid('crate', 33.0, 32.2, 0.5, 0.44, 1.0);
    prop('toyheap', 37.4, 32.6, 1.0);
    prop('handprint', 38.55, 34.6, 1.0, { y0: 1.05, rot: -Math.PI / 2 });
    prop('chains', 34.6, 31.3, 1.0, { y0: 0.85 });

    /* ---- ③ 보안실 ---- */
    prop('codepanel', Wd.codePanel.x, Wd.codePanel.z, 1.0, { y0: 1.02, rot: 0 });
    for (const b of Wd.codeBtns) prop('codebtn', b.x, b.z, 1.0, { btn: b.id, y0: 1.32, rot: 0 });
    solid('tablesmall', Wd.trainPos.x, Wd.trainPos.z, 0.86, 0.5, 1.25);
    prop('traindisplay', Wd.trainPos.x, Wd.trainPos.z, 1.55, { y0: 0.9 });
    solid('sectable', 36.6, 27.5, 0.95, 0.42, 1.0);
    prop('secconsole', 36.6, 27.5, 1.0, { y0: 0.98 });
    solid('locker', 32.5, 24.2, 0.34, 0.5, 1.0);
    solid('locker', 32.5, 26.2, 0.34, 0.5, 1.0);
    prop('poster', 38.55, 26.8, 1.0, { y0: 1.2, rot: -Math.PI / 2 });
    prop('handprint', 37.4, 23.35, 1.0, { y0: 1.05, rot: 0 });
    prop('chains', 33.6, 28.4, 1.0, { y0: 0.8 });

    /* ---- ④ 중앙 로비 ---- */
    solid('statue', Wd.statue.x, Wd.statue.z, 1.12, 0.5, 1.0);
    prop('statuekey', Wd.keyPos.x, Wd.keyPos.z, 1.0, { y0: Wd.keyPos.y });
    prop('banner', 22.5, 18.25, 1.0, { y0: 1.9, rot: 0 });
    prop('poster', 17.2, 18.2, 1.0, { y0: 1.2, rot: 0 });
    prop('poster', 28.2, 18.2, 1.0, { y0: 1.2, rot: 0 });
    solid('teddy', 17.6, 24.4, 0.5, 0.4, 1.0);
    solid('teddy', 28.4, 21.6, 0.5, 0.4, 1.0);
    prop('toyheap', 24.6, 26.4, 1.0);
    prop('toyheap', 19.2, 21.0, 1.0);
    solid('crate', 16.9, 19.2, 0.5, 0.44, 0.9);
    solid('crate', 28.7, 24.9, 0.5, 0.44, 0.9);
    prop('chains', 21.0, 18.6, 1.0, { y0: 0.85, rot: 0 });
    prop('handprint', 16.35, 22.6, 1.0, { y0: 1.05, rot: Math.PI / 2 });

    /* ---- ⑤ 전원실 ---- */
    for (const pl of Wd.pillars) solid('powerpillar', pl.x, pl.z, 0.28, 0.28, 1.0, { pillarId: pl.id });
    solid('generator', 4.6, 20.2, 0.9, 0.55, 1.0);
    solid('generator', 12.4, 20.2, 0.9, 0.55, 1.0);
    solid('barrel', 4.6, 26.6, 0.34, 0.34, 1.0);
    solid('barrel', 12.6, 26.6, 0.34, 0.34, 1.0);
    solid('crate', 5.2, 26.0, 0.5, 0.44, 1.0);
    solid('shelf', 12.8, 22.8, 0.6, 0.4, 1.0);
    prop('breaker', 13.42, 21.4, 1.0, { y0: 1.15, rot: -Math.PI / 2 });
    prop('handprint', 6.6, 19.3, 1.0, { y0: 1.1, rot: 0 });
    prop('chains', 8.0, 19.4, 1.0, { y0: 0.75, rot: 0 });
    prop('cablecoil', 9.6, 26.2, 1.0, { y0: 0.08 });

    /* ---- ⑥ 2층 작업실 ---- */
    prop('stairs', 33.2, 19.3, 1.0, { y0: 0, rot: 0 });
    solid('handstand', Wd.redStand.x, Wd.redStand.z, 0.32, 0.3, 1.0);
    prop('handpickup', Wd.redStand.x, Wd.redStand.z, 1.0, { y0: 1.02, hand: 'red', rot: -Math.PI / 2 });
    solid('workbench', 35.4, 18.6, 0.9, 0.4, 1.0);
    solid('shelf', 39.9, 15.2, 0.7, 0.42, 1.0);
    solid('shelf', 39.9, 18.4, 0.7, 0.42, 1.0);
    solid('crate', 33.4, 14.8, 0.5, 0.44, 1.0);
    solid('crate', 40.2, 20.0, 0.5, 0.44, 1.0);
    solid('teddy', 36.2, 14.6, 0.5, 0.4, 1.0);
    prop('railing', 36.4, 17.6, 1.0, { y0: 0, rot: 0 });
    prop('poster', 41.55, 16.8, 1.0, { y0: 1.2, rot: -Math.PI / 2 });
    prop('handprint', 32.35, 16.4, 1.0, { y0: 1.05, rot: Math.PI / 2 });
    prop('toyheap', 38.2, 19.6, 1.0);

    /* ---- ⑦ Make-a-Friend 조립실 ---- */
    solid('press', 24.8, 13.2, 1.16, 0.55, 1.0);
    prop('codemonitor', 24.8, 13.62, 1.0, { y0: 2.16, rot: Math.PI });
    for (const pt of Wd.parts) prop('part', pt.x, pt.z, 1.0, { partId: pt.id, y0: 1.08 });
    prop('makelever', Wd.makeLever.x, Wd.makeLever.z, 1.0, { y0: 0, makelever: true });
    prop('scanner', 22.6, 9.32, 1.0, { y0: 1.15, rot: Math.PI });
    prop('ventgate', 20.6, 7.5, 1.0, { y0: 0, rot: 0 });
    solid('conveyor', 26.3, 12.4, 0.42, 0.95, 1.0);
    solid('conveyor', 24.6, 10.3, 0.95, 0.36, 1.0);
    solid('shelf', 16.8, 11.5, 0.66, 0.4, 1.0);
    solid('shelf', 28.9, 15.4, 0.66, 0.4, 1.0);
    solid('crate', 17.4, 15.9, 0.5, 0.44, 1.0);
    solid('crate', 28.6, 9.0, 0.5, 0.44, 1.0);
    solid('pallet', 17.8, 13.6, 0.56, 0.35, 1.0);
    prop('toyheap', 21.2, 12.4, 1.0);
    prop('toyheap', 25.8, 9.4, 1.0);
    prop('chains', 23.4, 10.6, 1.0, { y0: 0.8 });
    prop('handprint', 29.55, 13.0, 1.0, { y0: 1.05, rot: -Math.PI / 2 });
    prop('poster', 16.26, 9.8, 1.0, { y0: 1.2, rot: Math.PI / 2 });

    /* ---- ⑧ 환기구 미로 ---- */
    prop('fan', 21.25, 5.2, 1.0, { y0: 1.35, rot: Math.PI / 2 });
    prop('handprint', 25.3, 5.4, 1.0, { y0: 0.8 });
    prop('fan', 28.8, 1.6, 1.0, { y0: 1.2, rot: Math.PI / 2 });
    prop('bridge', 29.4, 1.5, 1.0, { y0: 0 });
    prop('dropcrate', Wd.dropCrate.x, Wd.dropCrate.z, 1.0, { y0: 0, crate: true });
    prop('ventpipe', 20.6, 3.2, 1.0, { y0: 2.3, rot: 0 });
    prop('abyss', 31.4, 1.5, 1.0, { y0: 0 });

    /* ---- ⑨ 양귀비 꽃 복도 ---- */
    prop('poppymural', 34.4, 1.12, 1.0, { y0: 0.1, rot: 0 });
    prop('poppymural', 37.6, 1.12, 1.0, { y0: 0.1, rot: 0 });
    prop('poppymural', 40.8, 1.12, 1.0, { y0: 0.1, rot: 0 });
    prop('poppymural', 33.42, 3.2, 1.0, { y0: 0.1, rot: Math.PI / 2 });
    prop('poppymural', 42.58, 3.2, 1.0, { y0: 0.1, rot: -Math.PI / 2 });
    prop('poppybox', 35.6, 4.4, 1.0, { y0: 0 });
    prop('poppybox', 38.4, 4.5, 1.0, { y0: 0 });
    prop('poppypetals', 36.8, 2.2, 1.0, { y0: 0.02 });
    prop('poppypetals', 39.6, 3.8, 1.0, { y0: 0.02 });
    solid('glasscase', Wd.casePos.x, Wd.casePos.z, 0.56, 0.4, 1.0);
    prop('casedoll', Wd.casePos.x, Wd.casePos.z, 1.0, { y0: 0.46, rot: Math.PI });
    prop('casedesk', Wd.casePos.x, Wd.casePos.z - 0.02, 1.0, { y0: 0 });

    /* ================= 천장 조명 ================= */
    Wd.lamps = [
      // 리셉션
      { x: 23.0, z: 34.4, c: [1.0, 0.86, 0.56], i: 1.10, r: 9.5, emergency: true },
      { x: 19.6, z: 32.4, c: [0.96, 0.84, 0.6], i: 0.7, r: 7, flick: true },
      { x: 26.6, z: 32.4, c: [0.96, 0.84, 0.6], i: 0.7, r: 7 },
      // 그랩팩 보관실
      { x: 35.2, z: 33.8, c: [0.6, 0.9, 1.0], i: 1.0, r: 8.0 },
      { x: 33.2, z: 35.2, c: [0.55, 0.8, 1.0], i: 0.55, r: 6.0, flick: true },
      // 보안실
      { x: 35.0, z: 25.4, c: [0.62, 0.88, 1.0], i: 1.18, r: 8.4 },
      { x: 33.4, z: 26.2, c: [0.58, 0.8, 1.0], i: 1.0, r: 6.0 },
      { x: 37.4, z: 27.2, c: [1.0, 0.4, 0.34], i: 0.5, r: 5.0, emergency: true },
      // 로비
      { x: 26.2, z: 26.4, c: [1.0, 0.84, 0.52], i: 0.95, r: 10.0, emergency: true },
      { x: 19.0, z: 26.4, c: [1.0, 0.82, 0.5], i: 0.7, r: 8.0 },
      { x: 18.4, z: 21.0, c: [0.4, 0.95, 0.9], i: 0.78, r: 7.5, flick: true },
      { x: 27.4, z: 21.0, c: [0.45, 0.7, 1.0], i: 0.78, r: 7.5 },
      { x: 22.5, z: 20.2, c: [1.0, 0.52, 0.74], i: 0.72, r: 7.0, flick: true },
      // 전원실
      { x: 6.6, z: 23.4, c: [1.0, 0.72, 0.32], i: 0.95, r: 8.5, flick: true },
      { x: 10.6, z: 21.4, c: [1.0, 0.68, 0.3], i: 0.6, r: 6.5 },
      { x: 9.0, z: 26.4, c: [1.0, 0.34, 0.26], i: 0.56, r: 6.0, emergency: true },
      // 2층 작업실
      { x: 36.6, z: 17.4, c: [0.62, 1.0, 0.86], i: 0.98, r: 9.0 },
      { x: 34.0, z: 15.6, c: [0.55, 0.9, 1.0], i: 0.62, r: 6.0, flick: true },
      { x: 40.2, z: 19.4, c: [1.0, 0.55, 0.66], i: 0.55, r: 6.0 },
      // 조립실
      { x: 22.6, z: 13.6, c: [0.58, 1.0, 0.86], i: 0.95, r: 9.0 },
      { x: 25.4, z: 10.6, c: [1.0, 0.58, 0.66], i: 0.78, r: 7.5, flick: true },
      { x: 19.6, z: 9.6, c: [0.5, 1.0, 0.7], i: 0.62, r: 5.5, emergency: true },
      { x: 28.2, z: 15.4, c: [0.5, 0.85, 1.0], i: 0.7, r: 6.5 },
      // 환기구 (붉은 비상등)
      { x: 20.6, z: 6.6, c: [1.0, 0.24, 0.2], i: 0.56, r: 4.4, flick: true },
      { x: 23.4, z: 4.6, c: [1.0, 0.24, 0.2], i: 0.5, r: 4.4 },
      { x: 25.6, z: 2.6, c: [1.0, 0.26, 0.22], i: 0.54, r: 4.4, flick: true },
      { x: 28.6, z: 1.5, c: [1.0, 0.3, 0.24], i: 0.56, r: 4.6, flick: true },
      { x: 30.8, z: 1.5, c: [1.0, 0.34, 0.26], i: 0.5, r: 4.0 },
      // 양귀비 복도
      { x: 34.6, z: 2.4, c: [1.0, 0.62, 0.72], i: 1.1, r: 9.0, emergency: true },
      { x: 37.6, z: 2.0, c: [1.0, 0.66, 0.74], i: 1.0, r: 8.5 },
      { x: 40.2, z: 3.6, c: [1.0, 0.74, 0.78], i: 1.1, r: 9.0, emergency: true },
      // 복도
      { x: 22.6, z: 28.6, c: [0.6, 0.88, 0.92], i: 0.62, r: 5.5, flick: true },
      { x: 30.6, z: 24.6, c: [0.55, 0.85, 0.82], i: 0.55, r: 5.0 },
      { x: 30.6, z: 17.6, c: [0.55, 0.85, 0.82], i: 0.55, r: 5.0, flick: true },
      { x: 22.6, z: 17.4, c: [0.66, 0.85, 0.92], i: 0.58, r: 5.5 },
      { x: 14.6, z: 22.6, c: [1.0, 0.7, 0.4], i: 0.52, r: 5.0, emergency: true },
      { x: 34.6, z: 29.6, c: [0.55, 0.85, 1.0], i: 0.55, r: 5.0, flick: true },
    ];

    /* ================= 괴물 순찰 지점 ================= */
    Wd.patrolSpots = [
      [22.6, 26.4], [18.6, 24.0], [27.4, 24.4], [22.6, 20.0], [23.6, 28.6],
      [20.4, 32.2], [26.0, 32.4], [35.4, 32.6], [34.8, 25.0], [36.8, 27.0],
      [6.6, 23.0], [10.6, 25.0], [8.0, 20.0], [35.8, 17.2], [38.8, 18.6],
      [22.4, 14.0], [19.0, 11.0], [26.8, 11.0], [22.6, 9.8], [20.6, 6.0],
    ];

    /* ================= AI/괴물 BFS용 장애물 칸 ================= */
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
      [20.6, 34.6], [25.4, 34.6], [20.8, 33.0], [25.2, 33.0], [21.8, 35.4], [24.2, 35.4],
      [19.4, 34.0], [26.6, 34.0], [22.4, 34.2], [24.6, 32.6], [20.2, 32.4], [25.8, 32.2],
      [21.2, 31.6], [25.0, 31.4], [19.6, 35.6], [26.8, 35.4], [22.8, 33.6], [23.6, 33.0],
      [20.4, 32.8], [25.6, 33.4], [21.6, 33.8], [24.8, 34.2], [19.8, 33.2], [26.2, 33.8],
      [22.0, 32.0], [24.0, 32.2], [20.6, 35.0], [25.2, 35.0], [23.0, 30.8],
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
    if (!inb(xi, zi)) return 'poppy';
    return Wd.material[idx(xi, zi)] || 'reception';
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
