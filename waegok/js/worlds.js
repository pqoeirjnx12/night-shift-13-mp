/* 왜곡 — 6개 챕터 월드 데이터 (맵 · 문 · 소품 · 아이템 · 조명) */
(function () {
  const WG = (window.WG = window.WG || {});
  const PI = Math.PI;

  const MAP1 = [
    '#############################',
    '#........#.........#........#',
    '#........#.........#........#',
    '#........#.........#........#',
    '#........#.........#........#',
    '#........#.........#........#',
    '####A#########B########.#####',
    '#...................C.......#',
    '#...................C.......#',
    '######.###############.######',
    '#.............#.............#',
    '#.............#.............#',
    '#.............#.............#',
    '#.............#.............#',
    '#.............#.............#',
    '#.............#.............#',
    '#############################',
  ];
  const MAP1A = MAP1.map((r, i) => (i === 7 ? r.slice(0, 28) + 'D' : r));
  const MAP5 = MAP1.map((r, i) => {
    let s = r.replace(/C/g, '.');
    if (i === 7) s = s.slice(0, 28) + 'P';
    return s;
  });

  const MAP2 = [
    '#########################',
    '##########......#########',
    '#######............######',
    '######..............#####',
    '#####................####',
    '#####................####',
    '#####................####',
    '#####................####',
    '######..............#####',
    '#######............######',
    '#######...........#######',
    '#######...###############',
    '#######...........#######',
    '#######...........#######',
    '###########...###########',
    '###########...###########',
    '###########...###########',
    '###########...###########',
    '###########...###########',
    '###########...###########',
    '#########################',
  ];

  const MAP3 = [
    '###########################',
    '##..#...#.......#.........#',
    '#.#.#.#.#.#####.#.###.###.#',
    '#.#...#...#...#.#.....#...#',
    '#.#########.#.#.#.#####.###',
    '#.......#.......#.....#...#',
    '#.#####.#.#########.#.###.#',
    '#.......#.#.........#...#.#',
    '#.###.###.#.#.#########.#.#',
    '#...#.....#.#.#.......#...#',
    '#.#.#######.#.#.#####.#.#.#',
    '#.#.......#...#.#.......#.#',
    '#.#.#####.#.###.#.#######.#',
    '#...#...#...#...#.....#...#',
    '#####.#.#####.#.#####.#.###',
    '#.....#.........#.....#...#',
    '#.#########.#####.#####.#.#',
    '#.....#...#...#.........#.#',
    '###.#.#.#.###.#.#########.#',
    '#...#...#...#...#.........#',
    '#.#########.#####.#.#####.#',
    '#.................#.......#',
    '###########################',
  ];

  const MAP4 = [
    '###########################',
    '#.........................#',
    '#.........................#',
    '#.......##................#',
    '#.......##................#',
    '#.........................#',
    '#.........................#',
    '#.........................#',
    '#..##............##...##..#',
    '#..##............##...##..#',
    '#.........................#',
    '#.........................#',
    '#..........##.............#',
    '#..........##.............#',
    '#.........................#',
    '#.........................#',
    '#.........................#',
    '#..##............##.......#',
    '#..##............##.......#',
    '#.........................#',
    '#.........................#',
    '#.........................#',
    '###########################',
  ];

  const MAP6 = [
    '###############################',
    '#.............................#',
    '#.............................#',
    '#.............................#',
    '#.............................#',
    '#........~~~~~~~~~~~~~........#',
    '#........~~~~~~~~~~~~~........#',
    '#........~~~~~~~~~~~~~........#',
    '#........~~~~~~~~~~~~~........#',
    '#........~~~~~~~~~~~~~........#',
    '#........~~~~~~~~~~~~~........#',
    '#........~~~~~~~~~~~~~........#',
    '#........~~~~~~~~~~~~~........#',
    '#........~~~~~~~~~~~~~........#',
    '#........~~~~~~~~~~~~~........#',
    '#........~~~~~~~~~~~~~........#',
    '#........~~~~~~~~~~~~~........#',
    '#........~~~~~~~~~~~~~........#',
    '#.............................#',
    '#.............................#',
    '#.............................#',
    '#.............................#',
    '###############E###############',
  ];

  function desks(list, type, extra) {
    return list.map((p, i) => Object.assign({ id: (type || 'desk') + i, type: type || 'desk', x: p[0], z: p[1], rot: p[2] || 0 }, extra || {}));
  }

  // ─────────────────────────── 1장 · 학교 ───────────────────────────
  const W1 = {
    ch: 1, map: MAP1A, kind: 'indoor',
    name: '월야고등학교 · 본관',
    spawn: { x: 5.2, z: 4.6, a: -0.35 },
    style: { wall: 'plaster', floor: 'tileFloor', ceil: 'plasterCeil', wallH: 2.0 },
    pal: { sky: 0x05070d, fog: 0x070c14, fogD: 0.033, ambient: 0.40, ambColor: 0x8b9bb4, hemiSky: 0x2a3d5c, hemiGround: 0x07090c, hemiI: 0.42, accent: 0x8fd3ff, ceilColor: 0x3a444c, lampColor: 0xbfd8ff },
    doors: {
      A: { kind: 'wood', name: '2학년 3반 교실 문', open: false, need: null, sfx: 'door' },
      B: { kind: 'wood', name: '2학년 1반 교실 문', open: false, need: 'key_class', needMsg: '잠겨 있다. 교실 열쇠가 필요하다.', sfx: 'door' },
      C: { kind: 'gate', name: '복도 철문', open: false, need: 'key_corridor', needMsg: '굳게 잠긴 철문이다. 복도 열쇠가 필요하다.', sfx: 'gate' },
      D: { kind: 'exit', name: '학교 뒷문', open: false, need: null, exit: true, sfx: 'gate' },
    },
    items: [
      { id: 'n1_1', type: 'note', noteId: 'n1_1', x: 3.9, z: 3.32, y: 0.86, label: '찢어진 쪽지 읽기' },
      { id: 'key_class', type: 'key', x: 4.62, z: 2.28, y: 0.88, name: '교실 열쇠', label: '교실 열쇠 줍기' },
      { id: 'n1_2', type: 'note', noteId: 'n1_2', x: 13.2, z: 3.32, y: 0.86, label: '일기장 읽기' },
      { id: 'key_corridor', type: 'key', x: 15.7, z: 4.62, y: 0.9, name: '복도 열쇠', label: '복도 열쇠 줍기' },
      { id: 'n1_4', type: 'note', noteId: 'n1_4', x: 23.7, z: 2.42, y: 0.86, label: '교무일지 읽기' },
    ],
    lights: [
      { x: 6.2, y: 2.75, z: 7.9, color: 0xbfd8ff, i: 0.55, d: 7.5, flick: 0.35 },
      { x: 15.5, y: 2.75, z: 8.2, color: 0xbfd8ff, i: 0.5, d: 7.5, flick: 0.3 },
      { x: 25.2, y: 2.75, z: 7.8, color: 0xbfd8ff, i: 0.5, d: 6.5, flick: 0.45 },
      { x: 4.5, y: 2.7, z: 3.6, color: 0xc9d2b0, i: 0.45, d: 7, flick: 0.12 },
      { x: 14.5, y: 2.7, z: 3.4, color: 0xc9d2b0, i: 0.38, d: 7, flick: 0.25 },
    ],
    props: [
      { id: 'bb1', type: 'blackboard', x: 4.5, z: 1.03, rot: 0, y: 1.65, w: 3.0, h: 1.05, text: '2학년 3반  ·  야간자율학습' },
      { id: 'td1', type: 'teacherDesk', x: 4.0, z: 2.25, rot: 0 },
      { type: 'clock', x: 7.0, z: 1.03, rot: 0, y: 2.5 },
      { type: 'window', x: 2.3, z: 1.04, rot: 0, y: 1.72, w: 1.9, h: 1.35, tint: 0x6fa8dc },
      { type: 'window', x: 6.9, z: 1.04, rot: 0, y: 1.72, w: 1.5, h: 1.35, tint: 0x6fa8dc },
      { type: 'window', x: 1.04, z: 3.1, rot: PI / 2, y: 1.72, w: 2.0, h: 1.35, tint: 0x6fa8dc },
      { type: 'window', x: 1.04, z: 4.6, rot: PI / 2, y: 1.72, w: 1.4, h: 1.35, tint: 0x6fa8dc },
      { type: 'trash', x: 7.4, z: 2.2 },
      { type: 'lamp', x: 4.5, z: 3.4, y: 1.98 },
      ...desks([[2.3, 3.3], [3.9, 3.3], [5.5, 3.3], [2.3, 4.5], [3.9, 4.5], [5.5, 4.5]], 'desk', { chair: true }),

      // 2학년 1반 (잠긴 교실)
      { id: 'bb2', type: 'blackboard', x: 14.5, z: 1.03, rot: 0, y: 1.65, w: 3.2, h: 1.05, text: '오늘의 급식: 수제비\n뒷문을 열지 마시오' },
      { type: 'teacherDesk', x: 14.2, z: 2.25, rot: 0 },
      { type: 'window', x: 11.2, z: 1.04, rot: 0, y: 1.72, w: 1.5, h: 1.35, tint: 0x6fa8dc },
      { type: 'window', x: 17.9, z: 1.04, rot: 0, y: 1.72, w: 1.4, h: 1.35, tint: 0x6fa8dc },
      { id: 'locker_key', type: 'locker', x: 17.35, z: 1.43, rot: 0, label: '사물함을 연다', glow: true },
      { type: 'locker', x: 16.6, z: 1.43, rot: 0 },
      { type: 'locker', x: 18.1, z: 1.43, rot: 0 },
      { type: 'lamp', x: 14.5, z: 3.4, y: 1.98 },
      ...desks([[11.6, 3.3], [13.2, 3.3], [14.8, 3.3], [16.4, 3.3], [11.6, 4.5], [13.2, 4.5], [14.8, 4.5], [16.4, 4.5]], 'desk', { chair: true }),

      // 교무실 (T3)
      { type: 'teacherDesk', x: 23.4, z: 2.3, rot: 0 },
      { type: 'bookshelf', x: 26.6, z: 1.5, rot: 0 },
      { type: 'cabinet', x: 21.1, z: 1.45, rot: 0 },
      { type: 'window', x: 25.3, z: 1.04, rot: 0, y: 1.72, w: 1.6, h: 1.35, tint: 0x6fa8dc },
      { type: 'chair', x: 23.4, z: 3.05, rot: PI },
      { type: 'lamp', x: 23.8, z: 3.4, y: 1.98 },

      // 복도
      ...[1.5, 2.2, 2.9, 7.8, 8.5, 9.2, 10.6, 11.3, 15.6, 16.3, 17.0].map((x) => ({ type: 'locker', x, z: 7.34, rot: 0 })),
      { type: 'window', x: 6.2, z: 7.03, rot: 0, y: 1.72, w: 1.7, h: 1.3, tint: 0x5a86b8 },
      { type: 'window', x: 12.3, z: 7.03, rot: 0, y: 1.72, w: 1.9, h: 1.3, tint: 0x5a86b8 },
      { type: 'window', x: 21.4, z: 7.03, rot: 0, y: 1.72, w: 1.9, h: 1.3, tint: 0x5a86b8 },
      { type: 'window', x: 26.1, z: 7.03, rot: 0, y: 1.72, w: 1.5, h: 1.3, tint: 0x5a86b8 },
      { type: 'clock', x: 9.9, z: 7.03, rot: 0, y: 2.52 },
      { type: 'fireExt', x: 1.2, z: 8.78, rot: 0 },
      { type: 'lamp', x: 4.5, z: 7.9, y: 1.98 }, { type: 'lamp', x: 10.5, z: 8.4, y: 1.98 },
      { type: 'lamp', x: 16.5, z: 7.7, y: 1.98 }, { type: 'lamp', x: 25.0, z: 8.3, y: 1.98 },

      // ── 현관 실내화장(신발장) · 게시판 · 급훈 · 정수기 · 우산꽂이 (한국 학교 고증) ──
      { type: 'shoeCabinet', x: 1.24, z: 8.5, rot: PI / 2, tint: 0x4e6066 },
      { type: 'shoeCabinet', x: 27.76, z: 8.55, rot: -PI / 2, tint: 0x4e6066 },
      { type: 'bulletin', x: 14.6, z: 7.045, rot: 0, y: 1.62, w: 1.7, h: 1.0 },
      { type: 'motto', x: 8.96, z: 3.4, rot: -PI / 2, y: 2.32, w: 1.75, h: 0.4, text: '바르게 · 새롭게 · 함께' },
      { type: 'motto', x: 20.04, z: 4.0, rot: PI / 2, y: 2.32, w: 1.6, h: 0.38, text: '성실 · 근면 · 협동' },
      { type: 'waterCooler', x: 11.85, z: 8.55, rot: PI },
      { type: 'waterCooler', x: 20.6, z: 8.55, rot: PI },
      { type: 'umbrellaStand', x: 2.9, z: 6.5 },
      { type: 'umbrellaStand', x: 25.2, z: 6.55 },
      { type: 'wetSign', x: 12.9, z: 8.4, rot: 0.4 },

      // 사물함실/탈의실 (B1)
      ...[1.6, 2.3, 3.0, 3.7, 4.4, 5.1, 5.8, 6.5].map((x) => ({ type: 'locker', x, z: 15.44, rot: PI })),
      { type: 'bench', x: 9.4, z: 12.4, rot: 0 }, { type: 'bench', x: 9.4, z: 14.0, rot: 0 },
      { type: 'window', x: 11.4, z: 15.96, rot: PI, y: 1.72, w: 2.0, h: 1.3, tint: 0x5a86b8 },
      { type: 'lamp', x: 6.5, z: 12.6, y: 1.98 },

      // 과학실 (B2)
      { type: 'blackboard', x: 21.5, z: 15.96, rot: PI, y: 1.65, w: 3.2, h: 1.05, text: '과학실 — 실험 후 전원 확인' },
      ...desks([[18.3, 12.0], [21.5, 12.0], [24.7, 12.0], [18.3, 14.0], [21.5, 14.0], [24.7, 14.0]], 'labTable'),
      { type: 'cabinet', x: 26.6, z: 10.5, rot: PI / 2 },
      { type: 'skeleton', x: 16.2, z: 10.6, rot: PI / 2 },
      { type: 'lamp', x: 21.5, z: 12.8, y: 1.98 },
    ],
    objectives: ['교실 열쇠 찾기', '교실 열쇠로 2학년 1반 열기', '복도 열쇠 찾기', '복도 철문 열기', '학교 뒷문 열기'],
  };

  // ─────────────────────────── 2장 · 봉인지 ───────────────────────────
  const ropePosts = [[6.0, 5.5], [5.6, 8.0], [8.8, 10.3], [16.2, 10.3], [19.4, 8.0], [19.0, 5.5]];
  const W2 = {
    ch: 2, map: MAP2, kind: 'outdoor',
    name: '학교 뒷편 · 봉인지',
    spawn: { x: 12.5, z: 19.0, a: 0 },
    style: { wall: 'tree', floor: 'grass', ceil: null, wallH: 2.6 },
    pal: { sky: 0x040a10, fog: 0x08150f, fogD: 0.07, ambient: 0.15, ambColor: 0x5a8878, hemiSky: 0x1c3a48, hemiGround: 0x040706, hemiI: 0.22, accent: 0x7fffd0, ceilColor: 0x050b12, lampColor: 0xffc078, moon: 0xc8d8ee },
    doors: {},
    items: [
      { id: 'n2_1', type: 'note', noteId: 'n2_1', x: 12.5, z: 15.55, y: 0.82, label: '스승의 쪽지 읽기' },
      { id: 'n2_2', type: 'note', noteId: 'n2_2', x: 8.75, z: 10.55, y: 1.18, label: '금줄에 걸린 부적 읽기' },
    ],
    lights: [
      { x: 12.5, y: 2.3, z: 4.6, color: 0x9ad8c8, i: 0.55, d: 12, flick: 0.15 },
      { x: 8.6, y: 1.8, z: 11.4, color: 0xffb060, i: 0.45, d: 7, flick: 0.5 },
      { x: 15.8, y: 1.8, z: 11.4, color: 0xffb060, i: 0.45, d: 7, flick: 0.5 },
    ],
    props: [
      { id: 'stele', type: 'stele', x: 12.5, z: 4.1, rot: 0, label: '봉인 기록비 조사' },
      { id: 'seal0', type: 'sealStone', x: 7.5, z: 7.5, rot: 0.3, label: '봉인석 확인 (1/3)' },
      { id: 'seal1', type: 'sealStone', x: 17.5, z: 7.5, rot: -0.3, label: '봉인석 확인 (2/3)' },
      { id: 'seal2', type: 'sealStone', x: 12.5, z: 9.6, rot: 0, label: '봉인석 확인 (3/3)' },
      ...ropePosts.map((p, i) => ({ type: 'ropePost', x: p[0], z: p[1], rot: 0, y: 1.05, h: 1.2 })),
      ...ropePosts.map((p, i) => {
        const q = ropePosts[(i + 1) % ropePosts.length];
        if (i === ropePosts.length - 1) return null;
        return { type: 'rope', x: (p[0] + q[0]) / 2, z: (p[1] + q[1]) / 2, x1: p[0], z1: p[1], x2: q[0], z2: q[1], y: 1.72 };
      }).filter(Boolean),
      { type: 'lantern', x: 10.2, z: 11.6, rot: 0 }, { type: 'lantern', x: 14.8, z: 11.6, rot: 0 },
      { type: 'lantern', x: 9.4, z: 2.9, rot: 0 }, { type: 'lantern', x: 15.6, z: 2.9, rot: 0 },
      { type: 'incense', x: 12.5, z: 4.86, rot: 0 },
      { type: 'incense', x: 8.05, z: 8.1, rot: 0.6 },
      { type: 'incense', x: 16.95, z: 8.1, rot: -0.6 },
      { type: 'log', x: 12.5, z: 15.45, rot: 0.12 },
      { type: 'rock', x: 10.4, z: 13.6, rot: 0.5 }, { type: 'rock', x: 14.6, z: 13.2, rot: 1.4 },
      { type: 'rock', x: 9.6, z: 4.6, rot: 2.1 }, { type: 'rock', x: 15.2, z: 5.2, rot: 0.9 },
      { type: 'graveStick', x: 12.5, z: 7.6, rot: 0 },
    ],
    objectives: ['봉인 기록비 조사', '봉인석 3곳 확인'],
  };

  // ─────────────────────────── 3장 · 왜곡된 미로 ───────────────────────────
  const p3cells = [[25.5, 9.5], [23.5, 13.5], [19.5, 20.5], [23.5, 17.5], [21.5, 9.5], [15.5, 2.5], [19.5, 6.5], [3.5, 5.5], [21.5, 14.5], [3.5, 18.5], [20.5, 9.5], [3.5, 15.5], [6.5, 21.5], [15.5, 4.5], [22.5, 21.5], [10.5, 1.5], [25.5, 8.5]];
  const W3 = {
    ch: 3, map: MAP3, kind: 'maze',
    name: '왜곡된 학교 미로',
    spawn: { x: 1.5, z: 21.5, a: 0 },
    style: { wall: 'distort', floor: 'tileFloor', ceil: 'distortCeil', wallH: 2.0 },
    pal: { sky: 0x0a0514, fog: 0x1b0a26, fogD: 0.055, ambient: 0.30, ambColor: 0xb088c8, hemiSky: 0x4a2868, hemiGround: 0x12061c, hemiI: 0.44, accent: 0xff4a8a, ceilColor: 0x241436, lampColor: 0xff7a9a },
    doors: {},
    items: [
      { id: 't1', type: 'talisman', x: 3.5, z: 1.5, y: 1.0, name: '봉인 부적 ①', label: '봉인 부적 줍기' },
      { id: 't2', type: 'talisman', x: 13.5, z: 1.5, y: 1.0, name: '봉인 부적 ②', label: '봉인 부적 줍기' },
      { id: 't3', type: 'talisman', x: 25.5, z: 1.5, y: 1.0, name: '봉인 부적 ③', label: '봉인 부적 줍기' },
      { id: 'n3_1', type: 'note', noteId: 'n3_1', x: 11.5, z: 7.5, y: 0.95, label: '뒤틀린 시간표 읽기' },
      { id: 'n3_2', type: 'note', noteId: 'n3_2', x: 15.5, z: 7.5, y: 0.95, label: '벽에 긁힌 글씨 읽기' },
    ],
    lights: [
      { x: 13.5, y: 2.75, z: 11.5, color: 0xff4a7a, i: 0.65, d: 8, flick: 0.55 },
      { x: 5.5, y: 2.75, z: 5.5, color: 0xb060ff, i: 0.5, d: 7, flick: 0.4 },
      { x: 21.5, y: 2.75, z: 17.5, color: 0xff5a6a, i: 0.45, d: 7, flick: 0.5 },
      { x: 21.5, y: 2.75, z: 3.5, color: 0x9a60ff, i: 0.45, d: 7, flick: 0.35 },
    ],
    props: [
      { id: 'portal', type: 'portal', x: 13.5, z: 11.5, rot: 0, y: 1.05, color: 0x8f5bff, label: '영혼계 차원문으로 들어간다' },
      ...p3cells.map((p, i) => {
        const kinds = ['udDesk', 'locker', 'udDesk', 'locker', 'udDesk'];
        return { type: kinds[i % kinds.length], x: p[0], z: p[1], rot: (i * 0.7) % (PI * 2), tint: 0x2a1636 };
      }),
      ...[[13.5, 9.5], [9.5, 13.5], [17.5, 13.5], [13.5, 17.7], [5.5, 11.5], [21.5, 11.5]].map((p) => ({ type: 'lamp', x: p[0], z: p[1], y: 1.98, color: 0xff6a8a })),
      ...[[11.5, 11.5], [15.5, 11.5], [13.5, 21.5], [13.5, 1.5]].map((p) => ({ type: 'rune', x: p[0], z: p[1], y: 0.02, color: 0xff3a6a })),
    ],
    objectives: ['봉인 부적 모으기 (0/3)', '영혼계 차원문으로'],
  };

  // ─────────────────────────── 4장 · 영혼계 ───────────────────────────
  const W4 = {
    ch: 4, map: MAP4, kind: 'spirit',
    name: '영혼계',
    spawn: { x: 13.5, z: 21.4, a: 0 },
    style: { wall: 'pillar', floor: 'spiritFloor', ceil: null, wallH: 2.6 },
    pal: { sky: 0x0b0920, fog: 0x161040, fogD: 0.05, ambient: 0.30, ambColor: 0x9a90d8, hemiSky: 0x3a3080, hemiGround: 0x0a0820, hemiI: 0.42, accent: 0x5ce8e0, ceilColor: 0x0b0920, lampColor: 0x7fe8ff },
    doors: {},
    items: [
      { id: 'n4_1', type: 'note', noteId: 'n4_1', x: 6.5, z: 10.5, y: 0.95, label: '제단의 벽명 읽기' },
      { id: 'n4_2', type: 'note', noteId: 'n4_2', x: 20.5, z: 10.5, y: 0.95, label: '시네온나의 일기 읽기' },
    ],
    lights: [
      { x: 13.5, y: 2.6, z: 12.6, color: 0x6a8cff, i: 0.6, d: 11, flick: 0.2 },
      { x: 5.5, y: 1.8, z: 4.5, color: 0x5ce8e0, i: 0.5, d: 8, flick: 0.3 },
      { x: 21.5, y: 1.8, z: 4.5, color: 0x5ce8e0, i: 0.5, d: 8, flick: 0.3 },
      { x: 13.5, y: 1.8, z: 6.5, color: 0xb060ff, i: 0.5, d: 8, flick: 0.3 },
    ],
    props: [
      { id: 'altar0', type: 'altar', x: 5.5, z: 4.5, rot: 0, label: '혼불 점화', channel: 1.1 },
      { id: 'altar1', type: 'altar', x: 21.5, z: 4.5, rot: 0, label: '혼불 점화', channel: 1.1 },
      { id: 'altar2', type: 'altar', x: 13.5, z: 6.5, rot: 0, label: '혼불 점화', channel: 1.1 },
      { id: 'portal', type: 'portal', x: 13.5, z: 1.95, rot: 0, y: 1.05, color: 0x5ce8e0, label: '귀환 문으로 돌아간다' },
      ...[[3.5, 3.5], [23.5, 3.5], [3.5, 19.5], [23.5, 19.5], [9.5, 15.5], [17.5, 15.5], [9.5, 4.5], [17.5, 4.5], [3.5, 11.5], [23.5, 11.5], [13.5, 17.5]].map((p, i) => ({ type: 'lantern', x: p[0], z: p[1], rot: 0, color: [0x5ce8e0, 0xb070ff, 0x7f9fff][i % 3], floating: true })),
      ...[[8.5, 12.5], [18.5, 12.5]].map((p) => ({ type: 'rune', x: p[0], z: p[1], y: 0.02, color: 0x6af0e0 })),
    ],
    objectives: ['혼불 점화 (0/3)', '중간보스 시네온나 격파', '귀환 문으로'],
  };

  // ─────────────────────────── 5장 · 왜곡된 학교 ───────────────────────────
  const W5 = {
    ch: 5, map: MAP5, kind: 'maze',
    name: '왜곡된 학교',
    spawn: { x: 1.6, z: 7.5, a: PI / 2 },
    style: { wall: 'distortRed', floor: 'tileFloor', ceil: 'distortCeil', wallH: 2.0 },
    pal: { sky: 0x0d0408, fog: 0x20070d, fogD: 0.038, ambient: 0.38, ambColor: 0xc08888, hemiSky: 0x501820, hemiGround: 0x120406, hemiI: 0.40, accent: 0xff3a4a, ceilColor: 0x3e1c20, lampColor: 0xff4a4a },
    doors: {
      A: { kind: 'wood', name: '2학년 3반 교실 문', open: true, need: null },
      B: { kind: 'wood', name: '2학년 1반 교실 문', open: true, need: null },
      P: { kind: 'steel', name: '수영장 문', open: false, need: 'key_pool', needPower: true, needMsg: '수영장 열쇠가 필요하다.', needPowerMsg: '전자 잠금장치에 불이 들어오지 않는다. 전기실 차단기를 올려야 한다.', exit: true, sfx: 'gate' },
    },
    items: [
      { id: 'key_pool', type: 'key', x: 5.5, z: 12.5, y: 0.95, name: '수영장 열쇠', label: '수영장 열쇠 줍기' },
      { id: 'n5_1', type: 'note', noteId: 'n5_1', x: 3.9, z: 3.32, y: 0.86, label: '뒤집힌 교무일지 읽기' },
      { id: 'n5_2', type: 'note', noteId: 'n5_2', x: 13.2, z: 3.32, y: 0.86, label: '수달귀의 전설 읽기' },
      { id: 'n5_3', type: 'note', noteId: 'n5_3', x: 21.5, z: 12.2, y: 0.86, label: '은반지의 진실 읽기' },
    ],
    lights: [
      { x: 6.2, y: 2.7, z: 7.9, color: 0xff3a3a, i: 0.6, d: 8, flick: 0.65 },
      { x: 15.5, y: 2.7, z: 8.2, color: 0xff3a3a, i: 0.55, d: 8, flick: 0.55 },
      { x: 25.2, y: 2.7, z: 7.8, color: 0xff4a3a, i: 0.55, d: 7, flick: 0.65 },
      { x: 23.4, y: 2.4, z: 3.0, color: 0x9ad8ff, i: 0.4, d: 7, flick: 0.35 },
    ],
    props: [
      { id: 'breaker', type: 'breaker', x: 23.4, z: 1.16, rot: 0, y: 1.45, label: '차단기 올리기', channel: 1.0 },
      { type: 'blackboard', x: 4.5, z: 1.03, rot: 0.22, y: 1.65, w: 3.0, h: 1.05, text: '거꾸로 된 교실\n뒷문 → 수영장' },
      { type: 'teacherDesk', x: 4.0, z: 2.25, rot: 0 },
      { type: 'window', x: 1.04, z: 3.1, rot: PI / 2, y: 1.72, w: 2.0, h: 1.35, tint: 0xb04040 },
      { type: 'window', x: 2.3, z: 1.04, rot: 0, y: 1.72, w: 1.9, h: 1.35, tint: 0xb04040 },
      { type: 'udDesk', x: 3.2, z: 3.5, rot: 0.4 }, { type: 'udDesk', x: 5.4, z: 4.5, rot: 1.2 },
      { type: 'udDesk', x: 2.4, z: 4.6, rot: 2.4 }, { type: 'udLocker', x: 6.8, z: 3.0, rot: 0.6 },
      { type: 'lamp', x: 4.5, z: 3.4, y: 1.98, color: 0xff3a3a },
      ...desks([[2.3, 3.3], [5.5, 3.3], [3.9, 4.5]], 'desk', { chair: true }),

      { type: 'blackboard', x: 14.5, z: 1.03, rot: -0.18, y: 1.65, w: 3.2, h: 1.05, text: '수달귀 — 물을 등지면 힘을 잃는다' },
      { type: 'teacherDesk', x: 14.2, z: 2.25, rot: 0 },
      { type: 'window', x: 11.2, z: 1.04, rot: 0, y: 1.72, w: 1.5, h: 1.35, tint: 0xb04040 },
      { type: 'udLocker', x: 17.4, z: 1.45, rot: 0 }, { type: 'locker', x: 18.1, z: 1.45, rot: 0 },
      { type: 'udDesk', x: 12.4, z: 4.4, rot: 1.8 }, { type: 'udDesk', x: 15.8, z: 3.6, rot: 0.3 },
      { type: 'lamp', x: 14.5, z: 3.4, y: 1.98, color: 0xff3a3a },
      ...desks([[11.6, 3.3], [13.2, 3.3], [16.4, 3.3], [11.6, 4.5], [13.2, 4.5], [16.4, 4.5]], 'desk', { chair: true }),

      // 전기실 (T3)
      { type: 'cabinet', x: 26.5, z: 1.45, rot: 0 }, { type: 'bookshelf', x: 20.8, z: 1.5, rot: 0 },
      { type: 'pipe', x: 22.2, z: 2.5, rot: 0 }, { type: 'pipe', x: 25.4, z: 1.9, rot: PI / 2 },
      { type: 'sign', x: 23.4, z: 1.04, rot: 0, y: 2.35, w: 1.6, h: 0.42, text: '전 기 실' },
      { type: 'lamp', x: 23.4, z: 3.2, y: 1.98, color: 0x9ad8ff },

      // 복도
      ...[1.5, 2.2, 2.9, 7.8, 8.5, 9.2, 10.6, 11.3, 15.6, 16.3, 17.0].map((x, i) => ({ type: i % 3 === 0 ? 'udLocker' : 'locker', x, z: 7.34, rot: 0 })),
      { type: 'window', x: 6.2, z: 7.03, rot: 0, y: 1.72, w: 1.7, h: 1.3, tint: 0xb04040 },
      { type: 'window', x: 12.3, z: 7.03, rot: 0, y: 1.72, w: 1.9, h: 1.3, tint: 0xb04040 },
      { type: 'window', x: 21.4, z: 7.03, rot: 0, y: 1.72, w: 1.9, h: 1.3, tint: 0xb04040 },
      { type: 'window', x: 26.1, z: 7.03, rot: 0, y: 1.72, w: 1.5, h: 1.3, tint: 0xb04040 },
      // ── 왜곡된 현관: 쓰러진 신발장 · 찢긴 게시판 · 기울어진 급훈 ──
      { type: 'shoeCabinet', x: 1.26, z: 9.7, rot: PI / 2 + 0.07, tint: 0x4a5458 },
      { type: 'shoeCabinet', x: 27.74, z: 9.9, rot: -PI / 2 - 0.1, tint: 0x3e4a4e },
      { type: 'bulletin', x: 17.6, z: 7.045, rot: 0.03, y: 1.6, w: 1.7, h: 1.0 },
      { type: 'motto', x: 8.96, z: 4.1, rot: -PI / 2 + 0.14, y: 2.28, w: 1.75, h: 0.4, text: '뒤집힌 급훈' },
      { type: 'waterCooler', x: 11.85, z: 8.55, rot: PI + 0.5 },
      { type: 'umbrellaStand', x: 3.2, z: 6.35, rot: 0 },
      { type: 'wetSign', x: 15.4, z: 8.5, rot: 1.1 },
      { type: 'emergency', x: 9.5, z: 7.04, rot: 0, y: 2.45 }, { type: 'emergency', x: 18.2, z: 7.04, rot: 0, y: 2.45 },
      { type: 'emergency', x: 26.8, z: 7.04, rot: 0, y: 2.45 }, { type: 'emergency', x: 3.2, z: 7.04, rot: 0, y: 2.45 },
      { type: 'sign', x: 26.2, z: 7.04, rot: 0, y: 1.95, w: 2.0, h: 0.42, text: '수 영 장  SWIMMING POOL' },
      { type: 'lamp', x: 4.5, z: 7.9, y: 1.98, color: 0xff3a3a }, { type: 'lamp', x: 10.5, z: 8.4, y: 1.98, color: 0xff3a3a },
      { type: 'lamp', x: 16.5, z: 7.7, y: 1.98, color: 0xff3a3a }, { type: 'lamp', x: 25.0, z: 8.3, y: 1.98, color: 0xff4a3a },

      // 사물함실 (B1) — 수영장 열쇠
      ...[1.6, 2.3, 3.0, 3.7, 4.4, 5.1, 5.8, 6.5].map((x, i) => ({ type: i % 2 ? 'udLocker' : 'locker', x, z: 15.44, rot: PI })),
      { type: 'bench', x: 9.4, z: 12.4, rot: 0 }, { type: 'bench', x: 9.4, z: 14.0, rot: 0 },
      { type: 'puddle', x: 5.5, z: 12.5, rot: 0 },
      { type: 'lamp', x: 6.5, z: 12.6, y: 1.98, color: 0xff3a3a },

      // 과학실 (B2)
      { type: 'blackboard', x: 21.5, z: 15.96, rot: PI + 0.15, y: 1.65, w: 3.2, h: 1.05, text: '은반지 — 봉인을 정화하라' },
      ...desks([[18.3, 12.0], [21.5, 12.0], [24.7, 12.0], [18.3, 14.0], [21.5, 14.0], [24.7, 14.0]], 'labTable'),
      { type: 'skeleton', x: 16.2, z: 10.6, rot: PI / 2 },
      { type: 'lamp', x: 21.5, z: 12.8, y: 1.98, color: 0xff3a3a },
    ],
    objectives: ['수영장 열쇠 찾기', '전기실 차단기 올리기', '수영장 문 열기'],
  };

  // ─────────────────────────── 6장 · 수영장 ───────────────────────────
  const W6 = {
    ch: 6, map: MAP6, kind: 'pool',
    name: '월야고 실내 수영장',
    spawn: { x: 15.5, z: 20.9, a: 0 },
    style: { wall: 'poolTile', floor: 'poolDeck', ceil: 'plasterCeil', wallH: 2.2 },
    pal: { sky: 0x03080c, fog: 0x071720, fogD: 0.034, ambient: 0.34, ambColor: 0x84a9b8, hemiSky: 0x1c4a5a, hemiGround: 0x040a0c, hemiI: 0.40, accent: 0x4fe0e0, ceilColor: 0x34484e, lampColor: 0xaee8ff },
    doors: {
      E: { kind: 'steel', name: '수영장 입구 문', open: false, need: null, locked: true, needMsg: '문이 굳게 닫혀 있다. 돌아갈 수 없다.' },
    },
    items: [
      { id: 'n6_1', type: 'note', noteId: 'n6_1', x: 24.5, z: 20.45, y: 0.95, label: '배전반 점검표 읽기' },
      { id: 'n6_2', type: 'note', noteId: 'n6_2', x: 7.5, z: 20.45, y: 0.95, label: '젖은 수영부 일기 읽기' },
    ],
    lights: [
      { x: 15.5, y: 3.0, z: 11.5, color: 0x3aa8c8, i: 0.65, d: 20, flick: 0.18 },
      { x: 3.5, y: 2.8, z: 2.5, color: 0xff3a4a, i: 0.5, d: 9, flick: 0.6 },
      { x: 27.5, y: 2.8, z: 20.5, color: 0xff3a4a, i: 0.5, d: 9, flick: 0.6 },
      { x: 15.5, y: 2.9, z: 20.6, color: 0xbfe6ff, i: 0.45, d: 10, flick: 0.35 },
    ],
    props: [
      { id: 'st0', type: 'station', variant: 'breaker', x: 2.55, z: 2.2, rot: PI / 2, label: '배전반 작동', channel: 1.2 },
      { id: 'st1', type: 'station', variant: 'altar', x: 28.45, z: 2.2, rot: -PI / 2, label: '퇴마 제단 작동', channel: 1.2 },
      { id: 'st2', type: 'station', variant: 'altar', x: 2.55, z: 20.7, rot: PI / 2, label: '퇴마 제단 작동', channel: 1.2 },
      { type: 'sign', x: 15.5, z: 1.04, rot: 0, y: 2.5, w: 4.2, h: 0.6, text: '월 야 고 등 학 교  수 영 장' },
      { type: 'window', x: 6.0, z: 1.04, rot: 0, y: 1.75, w: 2.2, h: 1.2, tint: 0x3a6a9a },
      { type: 'window', x: 10.5, z: 1.04, rot: 0, y: 1.75, w: 2.2, h: 1.2, tint: 0x3a6a9a },
      { type: 'window', x: 20.5, z: 1.04, rot: 0, y: 1.75, w: 2.2, h: 1.2, tint: 0x3a6a9a },
      { type: 'window', x: 25.0, z: 1.04, rot: 0, y: 1.75, w: 2.2, h: 1.2, tint: 0x3a6a9a },
      { type: 'window', x: 1.04, z: 8.5, rot: PI / 2, y: 1.75, w: 2.2, h: 1.2, tint: 0x3a6a9a },
      { type: 'window', x: 1.04, z: 14.5, rot: PI / 2, y: 1.75, w: 2.2, h: 1.2, tint: 0x3a6a9a },
      { type: 'window', x: 29.96, z: 8.5, rot: -PI / 2, y: 1.75, w: 2.2, h: 1.2, tint: 0x3a6a9a },
      { type: 'window', x: 29.96, z: 14.5, rot: -PI / 2, y: 1.75, w: 2.2, h: 1.2, tint: 0x3a6a9a },
      { type: 'lane', z: 7.5, x1: 9.3, x2: 21.7 }, { type: 'lane', z: 11.5, x1: 9.3, x2: 21.7 }, { type: 'lane', z: 15.5, x1: 9.3, x2: 21.7 },
      { type: 'lifeRing', x: 8.85, z: 11.5, rot: PI / 2 },
      { type: 'lifeRing', x: 22.15, z: 11.5, rot: -PI / 2 },
      // ── 샤워실 · 스타트대 · 미끄럼 표지판 (수영장 고증) ──
      { type: 'shower', x: 1.34, z: 6.2, rot: PI / 2 },
      { type: 'shower', x: 1.34, z: 9.4, rot: PI / 2 },
      { type: 'shower', x: 1.34, z: 12.6, rot: PI / 2 },
      { type: 'shower', x: 1.34, z: 15.8, rot: PI / 2 },
      { type: 'sign', x: 2.9, z: 4.5, rot: 0, y: 2.0, w: 1.5, h: 0.4, text: '샤워실 · 탈의실' },
      { type: 'startBlock', x: 12.0, z: 4.62, rot: 0 },
      { type: 'startBlock', x: 15.5, z: 4.62, rot: 0 },
      { type: 'startBlock', x: 19.0, z: 4.62, rot: 0 },
      { type: 'startBlock', x: 12.0, z: 18.38, rot: PI },
      { type: 'startBlock', x: 15.5, z: 18.38, rot: PI },
      { type: 'startBlock', x: 19.0, z: 18.38, rot: PI },
      { type: 'wetSign', x: 8.9, z: 4.35, rot: 0.5 },
      { type: 'wetSign', x: 22.1, z: 4.5, rot: -0.4 },
      { type: 'wetSign', x: 9.15, z: 18.7, rot: 2.2 },
      { type: 'motto', x: 15.5, z: 1.045, rot: 0, y: 1.78, w: 3.4, h: 0.34, text: '안전제일 · 입수 전 준비운동' },
      { type: 'bench', x: 2.6, z: 11.6, rot: PI / 2 }, { type: 'bench', x: 2.6, z: 14.2, rot: PI / 2 },
      { type: 'bleacher', x: 28.4, z: 7.0, rot: -PI / 2 }, { type: 'bleacher', x: 28.4, z: 11.5, rot: -PI / 2 }, { type: 'bleacher', x: 28.4, z: 16.0, rot: -PI / 2 },
      ...[3.0, 4.0, 5.0, 6.0, 7.0].map((x) => ({ type: 'locker', x, z: 21.52, rot: PI })),
      ...[23.0, 24.0, 25.0, 26.0, 27.0].map((x) => ({ type: 'locker', x, z: 21.52, rot: PI })),
      { type: 'bench', x: 8.5, z: 21.0, rot: 0 }, { type: 'bench', x: 22.5, z: 21.0, rot: 0 },
      { type: 'puddle', x: 10.5, z: 3.3, rot: 0 }, { type: 'puddle', x: 21.0, z: 19.8, rot: 0 }, { type: 'puddle', x: 5.5, z: 11.0, rot: 0 },
      { type: 'emergency', x: 8.6, z: 21.96, rot: PI, y: 2.5 }, { type: 'emergency', x: 22.4, z: 21.96, rot: PI, y: 2.5 },
      { type: 'emergency', x: 1.04, z: 4.5, rot: PI / 2, y: 2.5 }, { type: 'emergency', x: 29.96, z: 19.5, rot: -PI / 2, y: 2.5 },
      { type: 'lamp', x: 4.5, z: 3.2, y: 2.16, color: 0x9ad8ff }, { type: 'lamp', x: 26.5, z: 3.2, y: 2.16, color: 0x9ad8ff },
      { type: 'lamp', x: 4.5, z: 19.8, y: 2.16, color: 0x9ad8ff }, { type: 'lamp', x: 26.5, z: 19.8, y: 2.16, color: 0x9ad8ff },
      { type: 'lamp', x: 15.5, z: 3.0, y: 2.16, color: 0x9ad8ff }, { type: 'lamp', x: 15.5, z: 20.2, y: 2.16, color: 0x9ad8ff },
    ],
    objectives: ['배전반 · 퇴마 제단 작동 (0/3)', '수달귀 정화'],
  };


  // ─────────────────── 환경 디테일 자동 배치 ───────────────────
  function decorate(W) {
    const map = W.map, H = map.length, Wd = map[0].length;
    const rnd = WG.T.rnd(W.ch * 977 + 31);
    const open = function (r, c) {
      if (r < 0 || c < 0 || r >= H || c >= Wd) return false;
      const ch = map[r][c];
      return ch !== '#' && !(ch >= 'A' && ch <= 'Z') && ch !== '~';
    };
    const cellAt = function (r, c) { return { x: c + 0.5, z: r + 0.5 }; };
    const wallN = [], wallS = [], wallW = [], wallE = [], inner = [];
    for (let r = 1; r < H - 1; r++) for (let c = 1; c < Wd - 1; c++) {
      if (!open(r, c)) continue;
      inner.push([r, c]);
      if (!open(r - 1, c)) wallN.push([r, c]);
      if (!open(r + 1, c)) wallS.push([r, c]);
      if (!open(r, c - 1)) wallW.push([r, c]);
      if (!open(r, c + 1)) wallE.push([r, c]);
    }
    const pick = function (arr, n, taken) {
      const out = [];
      let guard = 0;
      while (out.length < n && guard++ < n * 40 && arr.length) {
        const i = Math.floor(rnd() * arr.length);
        const cell = arr[i];
        const key = cell[0] + ',' + cell[1];
        if (taken[key]) continue;
        taken[key] = 1; out.push(cell);
      }
      return out;
    };
    const taken = {};
    W.props = W.props || [];
    const put = function (type, cell, rot, extra) {
      const p = cellAt(cell[0], cell[1]);
      // 이미 사물함·창문 같은 소품이 붙은 벽면에는 포스터를 겹쳐 붙이지 않는다
      if (type === 'poster' || type === 'vent' || type === 'hoseBox' || type === 'sign2') {
        for (let i = 0; i < W.props.length; i++) {
          const q = W.props[i];
          if (q.x == null || q.z == null) continue;
          if (Math.abs(q.x - p.x) < 0.95 && Math.abs(q.z - p.z) < 1.15) return;
        }
      }
      const off = 0.5 - 0.045;
      let x = p.x, z = p.z;
      if (type === 'poster' || type === 'vent' || type === 'hoseBox' || type === 'sign2') {
        // 벽면에 붙임
        if (rot === 0) z = cell[1] + 0.055;
        else if (rot === Math.PI) z = cell[1] + 0.945;
        else if (rot === Math.PI / 2) x = cell[0] + 0.055;
        else if (rot === -Math.PI / 2) x = cell[0] + 0.945;
      } else {
        x = p.x + (rnd() - 0.5) * 0.3; z = p.z + (rnd() - 0.5) * 0.3;
      }
      W.props.push(Object.assign({ type: type, x: x, z: z, rot: rot }, extra || {}));
    };
    if (W.kind === 'indoor' || W.kind === 'maze' || W.kind === 'pool') {
      // 벽면 포스터/환기구/소화전
      pick(wallN, W.kind === 'pool' ? 4 : 7, taken).forEach(function (c, i) {
        const kinds = ['poster', 'vent', 'hoseBox', 'poster', 'vent', 'poster', 'poster'];
        put(kinds[i % kinds.length], c, 0, { variant: ['notice', 'wanted', 'talisman', 'notice'][i % 4], y: i % 3 === 0 ? 1.45 : 1.7, w: 0.44, h: 0.58 });
      });
      pick(wallS, W.kind === 'pool' ? 3 : 5, taken).forEach(function (c, i) {
        put(i % 2 ? 'poster' : 'vent', c, Math.PI, { variant: ['wanted', 'notice', 'notice'][i % 3], y: 1.55, w: 0.42, h: 0.56 });
      });
      pick(wallW, 4, taken).forEach(function (c, i) {
        put(i % 2 ? 'hoseBox' : 'poster', c, Math.PI / 2, { variant: ['talisman', 'notice'][i % 2], y: 1.5, w: 0.46, h: 0.6 });
      });
      pick(wallE, 4, taken).forEach(function (c, i) {
        put(i % 2 ? 'vent' : 'poster', c, -Math.PI / 2, { variant: ['blood', 'wanted'][i % 2], y: 1.6, w: 0.46, h: 0.6 });
      });
      // 바닥 소품
      pick(inner, W.kind === 'pool' ? 5 : 6, taken).forEach(function (c, i) {
        const kinds = W.kind === 'pool' ? ['bucket', 'startBlock', 'bucket', 'vent', 'startBlock'] : ['bucket', 'chairStack', 'bucket', 'chairStack', 'vent', 'bucket'];
        put(kinds[i % kinds.length], c, rnd() * 6.28, { y: 0 });
      });
    }
    if (W.ch === 3 || W.ch === 5) {
      pick(inner, 10, taken).forEach(function (c) {
        put('hangingPaper', c, rnd() * 6.28, { y: 2.05 });
      });
    }
    if (W.ch === 2) {
      pick(inner, 9, taken).forEach(function (c, i) {
        put(i % 3 === 0 ? 'graveStick' : (i % 3 === 1 ? 'rock' : 'lantern'), c, rnd() * 6.28, i % 3 === 2 ? { color: 0x7fffd0 } : {});
      });
    }
    if (W.ch === 4) {
      pick(inner, 8, taken).forEach(function (c, i) {
        put(i % 2 ? 'lantern' : 'rune', c, 0, i % 2 ? { color: [0x5ce8e0, 0xb070ff, 0x7f9fff][i % 3], floating: true, y: 1.4 + (i % 3) * 0.3 } : { color: 0x6af0e0 });
      });
    }
  }
  WG.Worlds = { 1: W1, 2: W2, 3: W3, 4: W4, 5: W5, 6: W6 };
  Object.keys(WG.Worlds).forEach(function (k) { decorate(WG.Worlds[k]); });
  WG.POOL6 = { x0: 9, x1: 22, z0: 5, z1: 18, cx: 15.5, cz: 11.5 };
})();
