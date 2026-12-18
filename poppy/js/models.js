/* 플레이타임 : 블루 핸드 — 3D 모델 빌더 (three.js r149) */
(function () {
  const PT = (window.PT = window.PT || {});
  const U = PT.U, Art = PT.Art;
  const M = (PT.Models = {});

  const matCache = Object.create(null);
  const geoCache = Object.create(null);

  M.mat = function (key, opts) {
    if (matCache[key]) return matCache[key];
    opts = opts || {};
    const p = { color: opts.color == null ? 0xffffff : opts.color, roughness: opts.rough == null ? 0.86 : opts.rough, metalness: opts.metal == null ? 0.05 : opts.metal };
    if (opts.map) {
      const t = Art.tex(opts.map, opts.rx || 1, opts.ry || 1);
      if (t) { p.map = t; }
    }
    if (opts.bump) {
      const b = Art.tex(opts.bump, opts.rx || 1, opts.ry || 1, { srgb: false });
      if (b) { p.bumpMap = b; p.bumpScale = opts.bumpScale == null ? 0.06 : opts.bumpScale; }
    }
    const useStd = !!opts.standard;
    const m = useStd ? new THREE.MeshStandardMaterial(p) : new THREE.MeshLambertMaterial({ color: p.color });
    if (!useStd && p.map) m.map = p.map;
    if (!useStd && opts.emissive != null) { m.emissive = new THREE.Color(opts.emissive); m.emissiveIntensity = opts.ei == null ? 1 : opts.ei; m.emissiveMap = p.map || null; }
    if (opts.emissive != null) { m.emissive = new THREE.Color(opts.emissive); m.emissiveIntensity = opts.ei == null ? 1 : opts.ei; }
    if (opts.transparent) { m.transparent = true; m.opacity = opts.opacity == null ? 0.5 : opts.opacity; }
    if (opts.side) m.side = opts.side;
    m.needsUpdate = true;
    matCache[key] = m;
    return m;
  };

  const fitCache = new Map();
  function fitMat(mat, w, h, d) {
    if (!mat || !mat.map) return mat;
    const rx = Math.max(1, Math.round(Math.max(w, d) / 2.4));
    const ry = Math.max(1, Math.round(h / 2.4));
    if (rx === 1 && ry === 1) return mat;
    const key = mat.uuid + '|' + rx + '|' + ry;
    if (fitCache.has(key)) return fitCache.get(key);
    const m = mat.clone();
    const t = mat.map.clone();
    t.needsUpdate = true;
    t.wrapS = t.wrapT = THREE.RepeatWrapping;
    t.repeat.set(rx, ry);
    if (THREE.sRGBEncoding) t.encoding = THREE.sRGBEncoding;
    m.map = t;
    m.needsUpdate = true;
    fitCache.set(key, m);
    return m;
  }
  M.fitMat = fitMat;

  function box(w, h, d, mat, x, y, z) {
    const g = new THREE.BoxGeometry(w, h, d);
    const m = new THREE.Mesh(g, fitMat(mat, w, h, d));
    m.position.set(x || 0, y || 0, z || 0);
    m.castShadow = true; m.receiveShadow = true;
    return m;
  }
  function cyl(rt, rb, h, seg, mat, x, y, z) {
    const g = new THREE.CylinderGeometry(rt, rb, h, seg || 12);
    const m = new THREE.Mesh(g, fitMat(mat, Math.max(rt, rb) * 6.28, h, Math.max(rt, rb) * 6.28));
    m.position.set(x || 0, y || 0, z || 0);
    m.castShadow = true; m.receiveShadow = true;
    return m;
  }
  function sph(r, mat, x, y, z, seg) {
    const g = new THREE.SphereGeometry(r, seg || 12, (seg || 12) >> 1);
    const m = new THREE.Mesh(g, fitMat(mat, r * 6.28, r * 3.14, r * 6.28));
    m.position.set(x || 0, y || 0, z || 0);
    m.castShadow = true; m.receiveShadow = true;
    return m;
  }
  function plane(w, h, mat, x, y, z) {
    const m = new THREE.Mesh(new THREE.PlaneGeometry(w, h), fitMat(mat, w, h, w));
    m.position.set(x || 0, y || 0, z || 0);
    m.receiveShadow = true;
    return m;
  }
  M.box = box; M.cyl = cyl; M.sph = sph; M.plane = plane;

  /* ---------------- 공용 재질 ---------------- */
  const MAT = {
    wood: () => M.mat('wood', { map: 'prop.wood', bump: 'prop.wood', color: 0xa8886a, rough: 0.9 }),
    woodDark: () => M.mat('woodDark', { map: 'prop.desk', color: 0x8a6f52, rough: 0.9 }),
    crate: () => M.mat('crate', { map: 'prop.crate', bump: 'prop.crate', color: 0xc2a075, rough: 0.92 }),
    metal: () => M.mat('metal', { map: 'prop.metal', color: 0xaab2b8, rough: 0.55, metal: 0.55, standard: true }),
    rust: () => M.mat('rust', { map: 'prop.rust', bump: 'prop.rust', color: 0xa08a70, rough: 0.85, metal: 0.35 }),
    steel: () => M.mat('steel', { map: 'prop.steel', color: 0xb8bec2, rough: 0.42, metal: 0.7, standard: true }),
    stone: () => M.mat('stone', { map: 'prop.stone', bump: 'prop.stone', color: 0xcfcbc4, rough: 0.95 }),
    darkMetal: () => M.mat('darkMetal', { color: 0x3a4046, rough: 0.6, metal: 0.6 }),
    black: () => M.mat('black', { color: 0x14161a, rough: 0.8 }),
    rubber: () => M.mat('rubber', { color: 0x1a1a1e, rough: 0.95 }),
    fabricRed: () => M.mat('fabricRed', { map: 'floor.gift', color: 0xb03040, rough: 0.95 }),
    fur: () => M.mat('fur', { map: 'prop.fur', bump: 'prop.fur', color: 0x5aa0ff, rough: 0.95 }),
    furDark: () => M.mat('furDark', { map: 'prop.fur', color: 0x2e6fd0, rough: 0.95 }),
    teeth: () => M.mat('teeth', { color: 0xf2efe0, rough: 0.4 }),
    eyeWhite: () => M.mat('eyeWhite', { color: 0xf2f4ff, rough: 0.25, emissive: 0x0a0a12, ei: 0.2 }),
    eyeBlack: () => M.mat('eyeBlack', { color: 0x06060a, rough: 0.15 }),
    blue: () => M.mat('blue', { color: 0x2f6fd0, rough: 0.5, metal: 0.25, emissive: 0x0a2a6a, ei: 0.5 }),
    red: () => M.mat('red', { color: 0xd1333f, rough: 0.5, metal: 0.25, emissive: 0x4a0810, ei: 0.5 }),
    yellow: () => M.mat('yellow', { color: 0xe8c945, rough: 0.45, metal: 0.3, emissive: 0x3a2a00, ei: 0.4 }),
    keyGold: () => M.mat('keyGold', { color: 0xe8c33a, rough: 0.3, metal: 0.9, emissive: 0x4a3400, ei: 0.3 }),
    glass: () => M.mat('glass', { color: 0xbfe8ff, rough: 0.08, metal: 0.1, transparent: true, opacity: 0.22 }),
    pinkGlow: () => M.mat('pinkGlow', { color: 0xff8fa8, rough: 0.5, emissive: 0xff3f6a, ei: 0.8 }),
    lampWarm: () => M.mat('lampWarm', { color: 0xfff0c8, emissive: 0xffcf7a, ei: 1.6 }),
    lampCool: () => M.mat('lampCool', { color: 0xdff2ff, emissive: 0x9fd8ff, ei: 1.4 }),
    lampRed: () => M.mat('lampRed', { color: 0xffb0a0, emissive: 0xff3020, ei: 1.5 }),
  };
  M.MAT = MAT;

  function signMesh(canvas, w, h) {
    const t = new THREE.CanvasTexture(canvas);
    if (THREE.sRGBEncoding) t.encoding = THREE.sRGBEncoding;
    t.anisotropy = 4;
    const m = new THREE.MeshStandardMaterial({ map: t, roughness: 0.8, metalness: 0.05, transparent: true });
    const mesh = new THREE.Mesh(new THREE.PlaneGeometry(w, h), m);
    return mesh;
  }
  M.signMesh = signMesh;

  /* ---------------- 가구 · 소품 ---------------- */
  const builders = {};

  builders.desk = function (p) {
    const g = new THREE.Group();
    const w = p.w || 3, d = p.d || 1.4, h = p.h || 1.1;
    g.add(box(w, 0.12, d, MAT.woodDark(), 0, h, 0));
    g.add(box(w - 0.2, h - 0.1, d - 0.12, MAT.wood(), 0, (h - 0.1) / 2, 0));
    g.add(box(0.08, h, d, MAT.darkMetal(), -w / 2 + 0.1, h / 2, 0));
    g.add(box(0.08, h, d, MAT.darkMetal(), w / 2 - 0.1, h / 2, 0));
    // 서랍 손잡이
    for (let i = 0; i < 3; i++) {
      g.add(box(0.5, 0.04, 0.05, MAT.steel(), -w / 2 + 0.9 + i * 0.7, h - 0.28, d / 2 + 0.02));
    }
    // 모니터
    g.add(box(0.7, 0.5, 0.06, MAT.black(), w / 2 - 1.4, h + 0.32, -0.2));
    return g;
  };
  builders.deskBack = function (p) {
    const g = new THREE.Group();
    const w = p.w || 3, d = p.d || 0.9, h = p.h || 1.5;
    g.add(box(w, 0.1, d, MAT.woodDark(), 0, h, 0));
    g.add(box(w - 0.2, h - 0.1, d - 0.1, MAT.wood(), 0, h / 2, 0));
    return g;
  };
  builders.sign = function (p) {
    const g = new THREE.Group();
    const w = p.w || 4, h = p.h || 1.2;
    const canvas = Art.sign(p.text || '', { w: Math.round(512 * (w / Math.max(1, h)) > 1024 ? 1024 : 512), h: 256, sub: p.sub, bg: p.bg, fg: p.fg, size: 120 });
    const s = signMesh(canvas, w, h);
    g.add(s);
    const back = box(w * 1.02, h * 1.02, 0.06, MAT.darkMetal(), 0, 0, -0.04);
    g.add(back);
    return g;
  };
  builders.poster = function (p) {
    const g = new THREE.Group();
    const w = p.w || 1.5, h = p.h || 2.0;
    const mesh = signMesh(Art.get('poster|' + (p.kind || 'playtime')), w, h);
    g.add(mesh);
    g.add(box(w * 1.03, h * 1.03, 0.02, MAT.black(), 0, 0, -0.02));
    return g;
  };

  builders.bench = function (p) {
    const g = new THREE.Group();
    const w = p.w || 2.6, d = p.d || 0.7;
    g.add(box(w, 0.12, d, MAT.wood(), 0, 0.45, 0));
    g.add(box(w, 0.5, 0.1, MAT.wood(), 0, 0.75, -d / 2 + 0.05));
    g.add(box(0.1, 0.45, d, MAT.metal(), -w / 2 + 0.2, 0.22, 0));
    g.add(box(0.1, 0.45, d, MAT.metal(), w / 2 - 0.2, 0.22, 0));
    return g;
  };
  builders.toyHeap = function (p) {
    const g = new THREE.Group();
    const r = p.r || 1.2;
    const cols = [0xd94a4a, 0x4a7ad9, 0xd9c14a, 0x53b06a, 0xb35ad9];
    for (let i = 0; i < 7; i++) {
      const a = (i / 7) * 6.2832;
      const rr = r * (0.35 + Math.random() * 0.5);
      const m = new THREE.MeshStandardMaterial({ color: cols[i % cols.length], roughness: 0.9 });
      const s = sph(0.18 + Math.random() * 0.22, m, Math.cos(a) * rr, 0.2 + Math.random() * 0.2, Math.sin(a) * rr, 8);
      s.scale.y = 0.8 + Math.random() * 0.5;
      g.add(s);
    }
    return g;
  };
  builders.plant = function () {
    const g = new THREE.Group();
    g.add(cyl(0.28, 0.22, 0.5, 10, MAT.woodDark(), 0, 0.25, 0));
    for (let i = 0; i < 8; i++) {
      const a = (i / 8) * 6.2832;
      const leaf = box(0.28, 0.7, 0.06, M.mat('leaf', { color: 0x2f6a3a, rough: 0.9 }), Math.cos(a) * 0.18, 0.85, Math.sin(a) * 0.18);
      leaf.rotation.z = Math.cos(a) * 0.5; leaf.rotation.x = Math.sin(a) * 0.5;
      g.add(leaf);
    }
    return g;
  };
  builders.vcrStand = function () {
    const g = new THREE.Group();
    g.add(box(1.0, 1.2, 0.6, MAT.woodDark(), 0, 0.6, 0));
    g.add(box(0.92, 0.35, 0.5, MAT.darkMetal(), 0, 0.85, 0.08));
    g.add(box(0.6, 0.3, 0.02, M.mat('vcrFace', { color: 0x23282c, rough: 0.6 }), 0, 0.85, 0.34));
    return g;
  };
  builders.turnstile = function () {
    const g = new THREE.Group();
    for (let i = -1; i <= 1; i += 2) {
      g.add(box(0.16, 1.0, 0.16, MAT.steel(), i * 0.8, 0.5, 0));
      g.add(box(0.5, 0.08, 0.5, MAT.steel(), i * 0.8, 1.02, 0));
    }
    for (let i = 0; i < 3; i++) {
      const arm = box(0.06, 0.06, 0.9, MAT.steel(), 0, 1.0, 0);
      arm.rotation.y = (i / 3) * 6.2832;
      g.add(arm);
    }
    return g;
  };
  builders.trash = function () {
    const g = new THREE.Group();
    g.add(cyl(0.3, 0.26, 0.8, 10, MAT.metal(), 0, 0.4, 0));
    g.add(cyl(0.32, 0.32, 0.06, 10, MAT.darkMetal(), 0, 0.82, 0));
    return g;
  };
  builders.cableTray = function (p) {
    const g = new THREE.Group();
    const w = p.w || 6;
    g.add(box(w, 0.1, 0.4, MAT.darkMetal(), 0, 0.05, 0));
    for (let i = 0; i < 5; i++) {
      g.add(cyl(0.05, 0.05, w, 6, MAT.rubber(), 0, 0.14 + i * 0.02, -0.1 + (i % 2) * 0.2));
    }
    return g;
  };
  builders.hangingLamp = function (p) {
    const g = new THREE.Group();
    const y = p.y || 3.4;
    // 천장에서 내려오는 짧은 줄
    g.add(cyl(0.018, 0.018, 0.6, 4, MAT.darkMetal(), 0, y - 0.3, 0));
    g.add(cyl(0.06, 0.06, 0.06, 6, MAT.darkMetal(), 0, y + 0.02, 0));
    const shade = cyl(0.42, 0.16, 0.3, 12, MAT.rust(), 0, y - 0.15, 0);
    g.add(shade);
    const bulbMat = p.col && p.col[0] > 0.95 && p.col[2] < 0.7 ? MAT.lampWarm() : MAT.lampCool();
    g.add(sph(0.16, bulbMat, 0, y - 0.32, 0, 8));
    return g;
  };
  builders.giftCounter = function (p) {
    const g = builders.desk(p);
    g.add(box((p.w || 6) * 0.9, 0.06, (p.d || 1.2) * 0.7, M.mat('counterTop', { color: 0x2f5a7a, rough: 0.4 }), 0, (p.h || 1.1) + 0.08, 0));
    return g;
  };
  builders.shelfWall = function (p) {
    const g = new THREE.Group();
    const w = p.w || 4, h = 2.6;
    g.add(box(w, 0.1, 0.6, MAT.woodDark(), 0, 0.05, 0));
    for (let i = 0; i < 4; i++) g.add(box(w, 0.06, 0.55, MAT.wood(), 0, 0.35 + i * 0.7, 0));
    g.add(box(0.06, h, 0.55, MAT.wood(), -w / 2, h / 2, 0));
    g.add(box(0.06, h, 0.55, MAT.wood(), w / 2, h / 2, 0));
    // 상자 · 장난감
    for (let i = 0; i < Math.floor(w / 0.8); i++) {
      const x = -w / 2 + 0.4 + i * 0.8;
      const hh = 0.24 + (i % 3) * 0.1;
      g.add(box(0.45, hh, 0.4, i % 2 ? MAT.crate() : M.mat('boxBlue', { color: 0x3a5f9a, rough: 0.9 }), x, 0.38 + hh / 2 + (i % 4) * 0.7, 0));
    }
    return g;
  };
  builders.shelfSmall = function () {
    const g = new THREE.Group();
    g.add(box(1.2, 0.06, 0.5, MAT.wood(), 0, 0.9, 0));
    g.add(box(1.2, 0.06, 0.5, MAT.wood(), 0, 0.45, 0));
    g.add(box(0.06, 1.2, 0.5, MAT.wood(), -0.57, 0.6, 0));
    g.add(box(0.06, 1.2, 0.5, MAT.wood(), 0.57, 0.6, 0));
    return g;
  };
  builders.toyShelf = function () {
    const g = builders.shelfWall({ w: 2.4 });
    return g;
  };
  builders.trainTrack = function (p) {
    const g = new THREE.Group();
    const rx = p.rx || 5, rz = p.rz || 3, y = p.y || 4.2;
    const pts = [];
    for (let i = 0; i < 40; i++) {
      const a = (i / 40) * 6.2832;
      pts.push(new THREE.Vector3(Math.cos(a) * rx, y + Math.sin(a * 2) * 0.06, Math.sin(a) * rz));
    }
    const curve = new THREE.CatmullRomCurve3(pts, true);
    const tube = new THREE.Mesh(new THREE.TubeGeometry(curve, 80, 0.05, 5, true), MAT.darkMetal());
    g.add(tube);
    // 기차 4량
    const cols = [0x2fa85a, 0xe560a6, 0xe8c945, 0xd1333f];
    const cars = [];
    for (let i = 0; i < 4; i++) {
      const car = new THREE.Group();
      const m = new THREE.MeshStandardMaterial({ color: cols[i], roughness: 0.45, metalness: 0.3 });
      car.add(box(0.9, 0.55, 0.5, m, 0, 0.25, 0));
      car.add(box(0.9, 0.1, 0.52, MAT.darkMetal(), 0, -0.02, 0));
      for (let k = -1; k <= 1; k += 2) car.add(cyl(0.1, 0.1, 0.06, 8, MAT.black(), k * 0.28, -0.08, 0.26));
      g.add(car);
      cars.push({ obj: car, off: i * 0.055 });
    }
    g.userData.curve = curve;
    g.userData.cars = cars;
    g.userData.animate = function (t) {
      for (let i = 0; i < cars.length; i++) {
        const u = ((t * 0.035) + cars[i].off) % 1;
        const pos = curve.getPointAt(u);
        const tan = curve.getTangentAt(u);
        cars[i].obj.position.copy(pos);
        cars[i].obj.rotation.y = Math.atan2(tan.x, tan.z) + Math.PI / 2;
      }
    };
    return g;
  };
  builders.priceSign = function (p) {
    const g = new THREE.Group();
    g.add(cyl(0.03, 0.03, p.y || 1.6, 5, MAT.steel(), 0, (p.y || 1.6) / 2, 0));
    const s = signMesh(Art.sign(p.text || '', { w: 256, h: 96, bg: '#f2e6c8', fg: '#7a2222', size: 52 }), 1.2, 0.45);
    s.position.set(0, p.y || 1.6, 0);
    g.add(s);
    return g;
  };
  builders.secDesk = function (p) { return builders.desk(p); };
  builders.monitorBank = function () {
    const g = new THREE.Group();
    g.add(box(3.2, 1.6, 0.7, MAT.darkMetal(), 0, 1.4, 0));
    for (let i = 0; i < 3; i++) for (let j = 0; j < 2; j++) {
      const c = Art.monitor(i === 1 && j === 1 ? 'cctv' : 'code');
      const t = new THREE.CanvasTexture(c);
      if (THREE.sRGBEncoding) t.encoding = THREE.sRGBEncoding;
      const m = new THREE.Mesh(new THREE.PlaneGeometry(0.9, 0.55), new THREE.MeshStandardMaterial({ map: t, emissive: 0x223344, emissiveIntensity: 0.7, roughness: 0.4 }));
      m.position.set(-1.0 + i * 1.0, 1.05 + j * 0.7, 0.37);
      g.add(m);
    }
    return g;
  };
  builders.monitorWall = function () {
    const g = new THREE.Group();
    g.add(box(0.3, 1.0, 1.8, MAT.black(), 0, 1.4, 0));
    return g;
  };
  builders.locker = function () {
    const g = new THREE.Group();
    g.add(box(0.9, 2.1, 0.9, M.mat('locker', { map: 'prop.metal', color: 0x7c8790, rough: 0.6, metal: 0.5 }), 0, 1.05, 0));
    g.add(box(0.86, 0.02, 0.02, MAT.darkMetal(), 0, 1.5, 0.46));
    g.add(box(0.06, 0.16, 0.04, MAT.steel(), 0.32, 1.2, 0.46));
    return g;
  };
  builders.chair = function () {
    const g = new THREE.Group();
    g.add(box(0.5, 0.1, 0.5, MAT.rubber(), 0, 0.45, 0));
    g.add(cyl(0.05, 0.05, 0.45, 6, MAT.metal(), 0, 0.22, 0));
    g.add(box(0.5, 0.5, 0.08, MAT.rubber(), 0, 0.7, -0.22));
    g.add(cyl(0.3, 0.3, 0.05, 8, MAT.darkMetal(), 0, 0.03, 0));
    return g;
  };
  builders.displayStand = function () {
    const g = new THREE.Group();
    g.add(box(0.9, 1.0, 0.9, MAT.steel(), 0, 0.5, 0));
    g.add(box(1.0, 0.1, 1.0, MAT.darkMetal(), 0, 1.03, 0));
    // 유리
    g.add(box(0.95, 1.0, 0.95, MAT.glass(), 0, 1.6, 0));
    g.add(sph(0.12, MAT.lampCool(), 0, 2.12, 0, 6));
    return g;
  };
  builders.mug = function () {
    const g = new THREE.Group();
    g.add(cyl(0.08, 0.07, 0.14, 8, M.mat('mug', { color: 0xd9d2c2, rough: 0.6 }), 0, 0.07, 0));
    return g;
  };
  builders.statuePlinth = function (p) {
    const g = new THREE.Group();
    const w = p.w || 6, d = p.d || 4.6, h = p.h || 1.0;
    // 흰 페인트 전시대 (원작: 크림빛 받침 + 금장 명판)
    const white = M.mat('plinthWhite', { map: 'prop.stone', color: 0xf2ece0, rough: 0.55, standard: true });
    const gold = M.mat('plinthGold', { color: 0xc8a858, rough: 0.35, metal: 0.85, standard: true });
    g.add(box(w + 0.5, 0.16, d + 0.5, M.mat('plinthBase', { color: 0xd8d2c4, rough: 0.7 }), 0, 0.08, 0));
    g.add(box(w, h - 0.16, d, white, 0, 0.16 + (h - 0.16) / 2, 0));
    g.add(box(w + 0.22, 0.1, d + 0.22, gold, 0, h + 0.02, 0));
    g.add(box(w - 0.1, 0.06, d - 0.1, M.mat('plinthTop', { color: 0xe8e2d4, rough: 0.4 }), 0, h + 0.09, 0));
    // 명판
    const s = signMesh(Art.sign('HUGGY WUGGY', { w: 512, h: 128, sub: 'OUR BEST FRIEND · 1984 · PLAYTIME CO.', bg: '#1d2330', fg: '#efd894', size: 64 }), 3.0, 0.75);
    s.position.set(0, h * 0.52, d / 2 + 0.02);
    g.add(s);
    g.add(box(3.12, 0.84, 0.04, gold, 0, h * 0.52, d / 2 - 0.01));
    return g;
  };
  builders.statue = function (p) {
    const g = buildHuggy({ statue: true, scale: 1.0, height: p.h || 8.4 });
    g.position.y = 0.8;
    return g;
  };
  builders.muralWall = function (p) {
    const g = new THREE.Group();
    const w = p.w || 12, h = p.h || 7;
    const yc = p.y != null ? p.y : 6.6;
    const c = Art.playtimeMural();
    const t = new THREE.CanvasTexture(c);
    if (THREE.sRGBEncoding) t.encoding = THREE.sRGBEncoding;
    t.wrapS = t.wrapT = THREE.ClampToEdgeWrapping;
    // 좌/우 패널은 문 반대쪽 절반만 보여준다
    const crop = [0, 0, 1, 1];
    t.repeat.set(crop[2], crop[3]);
    t.offset.set(crop[0], crop[1]);
    const m = new THREE.MeshStandardMaterial({ map: t, roughness: 0.88, metalness: 0.02 });
    const wall = new THREE.Mesh(new THREE.PlaneGeometry(w, h), m);
    wall.position.y = yc;
    wall.receiveShadow = true;
    g.add(wall);
    return g;
  };
  builders.sensorPanel = function (p) {
    const g = new THREE.Group();
    g.add(box(0.8, 1.0, 0.18, MAT.darkMetal(), 0, 0, 0));
    g.add(box(0.62, 0.62, 0.06, M.mat('sensorGlow', { color: 0x1a3a5a, emissive: 0x2f74d8, ei: 0.9, rough: 0.3 }), 0, 0.06, 0.12));
    // 손 모양 표식
    const hand = new THREE.Group();
    for (let i = 0; i < 4; i++) hand.add(box(0.07, 0.2, 0.03, MAT.blue(), -0.12 + i * 0.08, 0.16, 0.16));
    hand.add(box(0.28, 0.2, 0.03, MAT.blue(), 0, 0, 0.16));
    g.add(hand);
    return g;
  };
  builders.doorSign = function (p) {
    const g = new THREE.Group();
    const s = signMesh(Art.sign(p.text || 'POWER', { w: 384, h: 160, bg: '#2a1a12', fg: '#f0d090', size: 92 }), 1.6, 0.66);
    s.position.y = p.y || 2.4;
    g.add(s);
    return g;
  };
  builders.counterLong = function (p) {
    const g = builders.desk(p);
    return g;
  };
  builders.crateStack = function () {
    const g = new THREE.Group();
    const r = U.rng(Math.floor(Math.random() * 999));
    const n = 2 + Math.floor(r() * 3);
    for (let i = 0; i < n; i++) {
      const s = 0.7 + r() * 0.35;
      const c = box(s, s, s, MAT.crate(), (r() - 0.5) * 0.5, s / 2 + i * s * 0.95, (r() - 0.5) * 0.5);
      c.rotation.y = (r() - 0.5) * 0.4;
      g.add(c);
      // 테이프
      g.add(box(s * 1.01, 0.05, 0.1, M.mat('tape', { color: 0xb8a882, rough: 0.8 }), c.position.x, c.position.y + s * 0.1, c.position.z));
    }
    return g;
  };
  builders.pipesWall = function (p) {
    const g = new THREE.Group();
    const w = p.w || 8;
    const pipeMat = MAT.rust();
    for (let i = 0; i < 3; i++) {
      const y = 0.4 + i * 0.28;
      g.add(cyl(0.12, 0.12, w, 8, pipeMat, 0, y, -0.15 + i * 0.16));
    }
    for (let i = 0; i < Math.max(2, Math.floor(w / 2)); i++) {
      g.add(box(0.1, 1.2, 0.5, MAT.darkMetal(), -w / 2 + 0.6 + i * 2, 0.7, 0));
    }
    return g;
  };
  builders.bannerHang = function (p) {
    const g = new THREE.Group();
    const s = signMesh(Art.sign('WELCOME BACK', { w: 512, h: 180, sub: 'WE MISSED YOU', bg: '#7a1b22', fg: '#f6e2b0', size: 78 }), 5, 1.8);
    s.position.y = p.y || 7;
    g.add(s);
    g.add(box(0.05, (p.y || 7), 0.05, MAT.darkMetal(), -2.4, (p.y || 7) / 2, 0));
    g.add(box(0.05, (p.y || 7), 0.05, MAT.darkMetal(), 2.4, (p.y || 7) / 2, 0));
    return g;
  };
  builders.socketPlate = function (p) {
    const g = new THREE.Group();
    g.add(box(0.7, 0.9, 0.14, MAT.darkMetal(), 0, 0, 0));
    g.add(box(0.5, 0.5, 0.04, M.mat('socketGlow', { color: 0x1a2a1a, emissive: 0x40e080, ei: 0.6, rough: 0.4 }), 0, 0, 0.1));
    for (let i = 0; i < 3; i++) g.add(box(0.06, 0.16, 0.04, MAT.steel(), -0.14 + i * 0.14, -0.1, 0.12));
    return g;
  };
  builders.poleStand = function () {
    const g = new THREE.Group();
    g.add(cyl(0.22, 0.28, 0.2, 10, MAT.darkMetal(), 0, 0.1, 0));
    g.add(cyl(0.11, 0.11, 1.5, 10, MAT.metal(), 0, 0.95, 0));
    // 감긴 구리선
    for (let i = 0; i < 6; i++) {
      const t = new THREE.Mesh(new THREE.TorusGeometry(0.15, 0.03, 5, 10), M.mat('copper', { color: 0xc07a3a, rough: 0.4, metal: 0.9 }));
      t.rotation.x = Math.PI / 2;
      t.position.y = 0.5 + i * 0.18;
      g.add(t);
    }
    g.add(sph(0.13, M.mat('poleGlow', { color: 0x203040, emissive: 0x2f8fd8, ei: 0.4 }), 0, 1.72, 0, 8));
    return g;
  };
  builders.generator = function () {
    const g = new THREE.Group();
    g.add(box(2.2, 1.5, 1.6, MAT.rust(), 0, 0.75, 0));
    g.add(cyl(0.4, 0.4, 2.0, 12, MAT.metal(), 0, 1.75, 0).rotateZ(Math.PI / 2));
    g.add(box(0.5, 0.4, 0.05, MAT.black(), 0.6, 1.1, 0.82));
    return g;
  };
  builders.breakerPanel = function () {
    const g = new THREE.Group();
    g.add(box(1.4, 1.8, 0.3, MAT.darkMetal(), 0, 1.2, 0));
    for (let i = 0; i < 6; i++) g.add(box(0.14, 0.3, 0.08, MAT.steel(), -0.5 + (i % 3) * 0.5, 1.6 - Math.floor(i / 3) * 0.6, 0.2));
    return g;
  };
  builders.barrel = function () {
    const g = new THREE.Group();
    g.add(cyl(0.45, 0.45, 1.1, 14, M.mat('barrel', { map: 'prop.rust', color: 0x9a6a3a, rough: 0.8, metal: 0.4 }), 0, 0.55, 0));
    for (let i = 0; i < 3; i++) {
      const t = new THREE.Mesh(new THREE.TorusGeometry(0.46, 0.03, 4, 14), MAT.darkMetal());
      t.rotation.x = Math.PI / 2; t.position.y = 0.2 + i * 0.35;
      g.add(t);
    }
    return g;
  };
  builders.cableSpool = function () {
    const g = new THREE.Group();
    for (let i = -1; i <= 1; i += 2) g.add(cyl(0.7, 0.7, 0.08, 16, MAT.wood(), 0, 0.7, i * 0.35).rotateX(Math.PI / 2));
    g.add(cyl(0.55, 0.55, 0.7, 16, M.mat('cableBlack', { color: 0x1a1a20, rough: 0.95 }), 0, 0.7, 0).rotateX(Math.PI / 2));
    return g;
  };
  builders.doorFrame = function () {
    const g = new THREE.Group();
    g.add(box(0.3, 2.6, 0.3, MAT.darkMetal(), -1.8, 1.3, 0));
    g.add(box(0.3, 2.6, 0.3, MAT.darkMetal(), 1.8, 1.3, 0));
    g.add(box(3.9, 0.3, 0.3, MAT.darkMetal(), 0, 2.7, 0));
    return g;
  };
  builders.ventGrate = function () {
    const g = new THREE.Group();
    g.add(box(2.2, 1.4, 0.12, MAT.steel(), 0, 0, 0));
    for (let i = 0; i < 6; i++) g.add(box(2.0, 0.06, 0.04, MAT.darkMetal(), 0, -0.55 + i * 0.22, 0.08));
    return g;
  };
  builders.catwalk = function (p) {
    const g = new THREE.Group();
    const w = p.w || 20, d = p.d || 6, y = p.y || 0;
    const t = Art.tex('floor.catwalk', w / 3, d / 3);
    const m = new THREE.MeshStandardMaterial({ map: t, roughness: 0.7, metalness: 0.45 });
    const floor = new THREE.Mesh(new THREE.PlaneGeometry(w, d), m);
    floor.rotation.x = -Math.PI / 2;
    floor.position.y = y + 0.01;
    floor.receiveShadow = true;
    g.add(floor);
    // 프레임
    for (let i = 0; i <= Math.floor(w / 2); i++) {
      g.add(box(0.12, 0.25, d, MAT.darkMetal(), -w / 2 + i * 2, y - 0.12, 0));
    }
    for (let i = 0; i < 2; i++) g.add(box(w, 0.3, 0.12, MAT.darkMetal(), 0, y - 0.16, -d / 2 + i * d));
    return g;
  };
  builders.railing = function (p) {
    const g = new THREE.Group();
    const w = p.w || 20, y = p.y || 0;
    g.add(cyl(0.05, 0.05, w, 6, MAT.steel(), 0, y + 1.05, 0).rotateZ(Math.PI / 2));
    g.add(cyl(0.04, 0.04, w, 6, MAT.steel(), 0, y + 0.55, 0).rotateZ(Math.PI / 2));
    for (let i = 0; i <= Math.floor(w / 1.6); i++) {
      g.add(cyl(0.035, 0.035, 1.1, 5, MAT.steel(), -w / 2 + i * 1.6, y + 0.55, 0));
    }
    return g;
  };
  builders.railingGap = function (p) {
    const g = new THREE.Group();
    // 열린 난간 표시(양쪽 기둥만)
    g.add(cyl(0.06, 0.06, 1.1, 6, MAT.steel(), -1.2, (p.y || 0) + 0.55, 0));
    g.add(cyl(0.06, 0.06, 1.1, 6, MAT.steel(), 1.2, (p.y || 0) + 0.55, 0));
    return g;
  };
  builders.panel = function (p) {
    const g = new THREE.Group();
    g.add(box(1.4, 1.0, 0.35, MAT.darkMetal(), 0, 0, 0));
    g.add(box(1.2, 0.5, 0.06, M.mat('panelGlow', { color: 0x10202a, emissive: 0x2f8fd8, ei: 0.5, rough: 0.3 }), 0, 0.14, 0.2));
    for (let i = 0; i < 4; i++) {
      g.add(box(0.16, 0.2, 0.08, M.mat('slot', { color: 0x2a2f36, rough: 0.5, metal: 0.4 }), -0.42 + i * 0.28, -0.26, 0.2));
    }
    return g;
  };
  builders.stairsUp = function (p) {
    const g = new THREE.Group();
    const w = p.w || 3, d = p.d || 4;
    const steps = 10;
    for (let i = 0; i < steps; i++) {
      const t = i / steps;
      g.add(box(w, 0.12, d / steps + 0.02, MAT.steel(), 0, 0.17 + t * (p.y || 3.4), -d / 2 + (i + 0.5) * (d / steps)));
    }
    g.add(cyl(0.04, 0.04, Math.hypot(d, (p.y || 3.4)), 6, MAT.steel(), -w / 2 + 0.1, (p.y || 3.4) / 2, 0).rotateX(Math.atan2((p.y || 3.4), d)));
    g.add(cyl(0.04, 0.04, Math.hypot(d, (p.y || 3.4)), 6, MAT.steel(), w / 2 - 0.1, (p.y || 3.4) / 2, 0).rotateX(Math.atan2((p.y || 3.4), d)));
    return g;
  };
  builders.stairsDown = function (p) {
    const g = builders.stairsUp({ w: 3.4, d: 6, y: 3.2 });
    g.rotation.y = Math.PI;
    return g;
  };
  builders.conveyorBelt = function (p) {
    const g = new THREE.Group();
    const w = p.w || 20, d = p.d || 2, y = p.y || 0.8;
    const t = Art.tex('prop.conveyor', w / 2, 1);
    const belt = new THREE.Mesh(new THREE.PlaneGeometry(w, d), new THREE.MeshStandardMaterial({ map: t, roughness: 0.85, metalness: 0.2 }));
    belt.rotation.x = -Math.PI / 2;
    belt.position.y = y;
    g.add(belt);
    for (let i = -1; i <= 1; i += 2) {
      g.add(box(w, 0.35, 0.16, MAT.darkMetal(), 0, y - 0.22, (i * d) / 2));
    }
    for (let i = 0; i < Math.floor(w / 3); i++) {
      g.add(cyl(0.16, 0.16, d + 0.3, 10, MAT.steel(), -w / 2 + 1 + i * 3, y - 0.1, 0).rotateX(Math.PI / 2));
      for (let k = -1; k <= 1; k += 2) g.add(cyl(0.05, 0.05, y, 5, MAT.steel(), -w / 2 + 1 + i * 3, y / 2, (k * d) / 2));
    }
    g.userData.beltSpeed = 1;
    return g;
  };
  builders.beltRamp = function () {
    const g = new THREE.Group();
    const ramp = box(2.6, 0.2, 4.2, MAT.steel(), 0, 0.9, 0);
    ramp.rotation.x = -0.42;
    g.add(ramp);
    for (let i = 0; i < 4; i++) g.add(box(2.6, 0.1, 0.3, MAT.darkMetal(), 0, 0.7 - i * 0.05, -1.6 + i * 1.1).rotateX(-0.42));
    return g;
  };
  builders.palletStack = function () {
    const g = new THREE.Group();
    for (let i = 0; i < 4; i++) g.add(box(1.6, 0.12, 1.2, MAT.wood(), 0, 0.1 + i * 0.16, 0));
    g.add(box(1.5, 0.7, 1.1, M.mat('wrap', { color: 0xcfd8dd, rough: 0.6, transparent: true, opacity: 0.55 }), 0, 0.7, 0));
    return g;
  };
  builders.yvfShelf = function () {
    const g = new THREE.Group();
    const shelf = box(1.0, 2.0, 1.6, MAT.woodDark(), 0, 1.0, 0);
    shelf.rotation.z = 0.12;
    g.add(shelf);
    g.add(box(0.9, 0.05, 1.4, MAT.steel(), 0.12, 1.2, 0).rotateZ(0.12));
    return g;
  };
  builders.crane = function (p) {
    const g = new THREE.Group();
    g.add(cyl(0.18, 0.24, 4.6, 8, MAT.rust(), -3.4, 2.3, 0));
    const arm = box(8.0, 0.25, 0.25, MAT.rust(), 0.4, 4.4, 0);
    g.add(arm);
    g.add(cyl(0.02, 0.02, 2.4, 4, MAT.darkMetal(), 3.2, 3.2, 0));
    const hook = new THREE.Mesh(new THREE.TorusGeometry(0.16, 0.04, 5, 8), MAT.steel());
    hook.position.set(3.2, 1.9, 0);
    g.add(hook);
    g.userData.hook = hook;
    return g;
  };
  builders.vcrOld = function () {
    const g = new THREE.Group();
    g.add(box(1.2, 0.6, 0.8, MAT.woodDark(), 0, 0.3, 0));
    g.add(box(0.8, 0.28, 0.4, MAT.darkMetal(), 0, 0.74, 0));
    return g;
  };
  builders.pipesCeil = function (p) {
    const g = new THREE.Group();
    const w = p.w || 20, y = p.y || 6;
    for (let i = 0; i < 4; i++) {
      g.add(cyl(0.14, 0.14, w, 8, MAT.rust(), 0, y + i * 0.05, -1.2 + i * 0.8).rotateZ(Math.PI / 2));
    }
    return g;
  };
  builders.mafMachine = function (p) {
    const g = new THREE.Group();
    const w = p.w || 8, d = p.d || 4, h = p.h || 4.4;
    g.add(box(w, h * 0.75, d, M.mat('mafBody', { map: 'prop.metal', color: 0xd8cfae, rough: 0.6, metal: 0.4 }), 0, h * 0.375, 0));
    g.add(box(w + 0.4, 0.3, d + 0.4, M.mat('mafTrim', { color: 0x2f7a5a, rough: 0.5, metal: 0.4 }), 0, h * 0.78, 0));
    // 유리 창
    g.add(box(w * 0.7, h * 0.28, 0.1, MAT.glass(), 0, h * 0.58, d / 2 + 0.05));
    // 깔때기
    g.add(cyl(0.9, 1.6, 1.2, 12, MAT.rust(), 0, h * 0.92, 0));
    // 조명
    g.add(sph(0.2, MAT.lampCool(), -w / 2 + 0.6, h * 0.8, d / 2 + 0.2, 6));
    g.add(sph(0.2, MAT.lampCool(), w / 2 - 0.6, h * 0.8, d / 2 + 0.2, 6));
    // 파이프
    for (let i = 0; i < 3; i++) g.add(cyl(0.12, 0.12, 3.2, 8, MAT.rust(), -w / 2 - 0.2, 2.0 + i * 0.35, -d / 2 + 0.8 + i * 0.7));
    return g;
  };
  builders.console = function () {
    const g = new THREE.Group();
    g.add(box(1.3, 1.0, 0.9, MAT.steel(), 0, 0.5, 0));
    g.add(box(1.1, 0.5, 0.7, M.mat('consoleTop', { color: 0x2a3338, rough: 0.4 }), 0, 1.2, 0.05));
    const btn = new THREE.Mesh(new THREE.CylinderGeometry(0.16, 0.16, 0.1, 12), M.mat('btnRed', { color: 0xd1333f, emissive: 0x5a0a10, ei: 0.9, rough: 0.3 }));
    btn.position.set(0, 1.5, 0.05);
    g.add(btn);
    g.userData.button = btn;
    return g;
  };
  builders.leverBank = function () {
    const g = new THREE.Group();
    g.add(box(4.4, 1.0, 1.1, M.mat('mafBody2', { map: 'prop.metal', color: 0xc8bd98, rough: 0.7, metal: 0.3 }), 0, 0.5, 0));
    for (let i = 0; i < 3; i++) {
      const z = -1.8 + i * 1.8;
      g.add(box(0.9, 0.5, 0.5, MAT.darkMetal(), -1.4, 1.2, z));
      const lever = new THREE.Group();
      lever.position.set(-1.4, 1.3, z);
      const arm = cyl(0.05, 0.05, 0.9, 6, MAT.steel(), 0, 0.45, 0);
      lever.add(arm);
      lever.add(sph(0.11, MAT.red(), 0, 0.9, 0));
      lever.rotation.x = -0.6;
      g.add(lever);
      g.userData['lever' + i] = lever;
    }
    return g;
  };
  builders.mafBelt = function (p) {
    const g = builders.conveyorBelt({ w: p.w || 6, d: p.d || 1.4, y: 1.0 });
    return g;
  };
  builders.scannerGate = function () {
    const g = new THREE.Group();
    g.add(box(0.4, 3.0, 2.4, MAT.steel(), -0.6, 1.5, 0));
    g.add(box(0.4, 3.0, 2.4, MAT.steel(), 0.6, 1.5, 0));
    g.add(box(1.6, 0.4, 2.4, M.mat('scannerTop', { color: 0x2a3338, rough: 0.5 }), 0, 3.1, 0));
    // 스캔 라인
    const line = new THREE.Mesh(new THREE.PlaneGeometry(1.2, 2.2), new THREE.MeshBasicMaterial({ color: 0x6cf0ff, transparent: true, opacity: 0.18, side: THREE.DoubleSide }));
    line.position.set(0, 1.4, 0);
    line.rotation.y = Math.PI / 2;
    g.add(line);
    g.userData.scanLine = line;
    return g;
  };
  builders.catwalkMaf = function (p) { return builders.catwalk(p); };
  builders.catwalkMafSide = function (p) { return builders.catwalk(p); };
  builders.railMaf = function (p) { return builders.railing(p); };
  builders.mafTank = function () {
    const g = new THREE.Group();
    g.add(cyl(1.2, 1.2, 3.0, 14, MAT.rust(), 0, 1.5, 0));
    g.add(cyl(1.25, 1.25, 0.2, 14, MAT.darkMetal(), 0, 3.05, 0));
    g.add(cyl(0.16, 0.16, 1.0, 8, MAT.steel(), 0, 3.5, 0));
    return g;
  };
  builders.signNBM = function (p) {
    const g = new THREE.Group();
    const c = Art.get('poster|nobody');
    const mesh = signMesh(c, 3.2, 1.6);
    mesh.position.y = p.y || 2.6;
    g.add(mesh);
    g.add(box(3.3, 1.7, 0.05, MAT.darkMetal(), 0, p.y || 2.6, -0.03));
    return g;
  };
  builders.ventFan = function () {
    const g = new THREE.Group();
    g.add(box(1.6, 1.6, 0.2, MAT.darkMetal(), 0, 1.0, 0));
    const fan = new THREE.Group();
    for (let i = 0; i < 4; i++) {
      const b = box(0.6, 0.1, 0.06, MAT.steel(), 0, 0, 0);
      b.rotation.z = (i / 4) * 6.2832;
      b.position.set(Math.cos((i / 4) * 6.2832) * 0.3, Math.sin((i / 4) * 6.2832) * 0.3, 0.12);
      fan.add(b);
    }
    fan.position.set(0, 1.0, 0.05);
    g.add(fan);
    g.userData.fan = fan;
    return g;
  };
  builders.ventGrateFloor = function () {
    const g = new THREE.Group();
    g.add(box(1.8, 0.06, 1.0, MAT.steel(), 0, 0.02, 0));
    return g;
  };
  builders.crateAbove = function (p) {
    const g = new THREE.Group();
    const y = p.y || 4.5;
    const c = box(1.8, 1.4, 1.6, M.mat('crateYellow', { map: 'prop.crate', color: 0xe0b83c, rough: 0.85 }), 0, y, 0);
    g.add(c);
    // 손자국 표식
    for (let i = -1; i <= 1; i += 2) {
      const t = new THREE.Mesh(new THREE.PlaneGeometry(0.4, 0.5), new THREE.MeshBasicMaterial({ color: 0x3b7fe8, transparent: true, opacity: 0.8 }));
      t.position.set(i * 0.35, y, 0.81);
      g.add(t);
    }
    g.userData.crate = c;
    return g;
  };
  builders.hangingToy = function (p) {
    const g = new THREE.Group();
    const y = p.y || 2.2;
    g.add(cyl(0.015, 0.015, y, 4, MAT.darkMetal(), 0, y / 2, 0));
    const kinds = ['catbee', 'bron', 'boogie'];
    const k = kinds[Math.floor(Math.random() * 3)];
    const col = k === 'catbee' ? 0xe0b83c : k === 'bron' ? 0x9a6a3a : 0x4a8ad0;
    const body = sph(0.28, M.mat('toy' + col, { color: col, rough: 0.9 }), 0, y - 0.3, 0, 8);
    body.scale.y = 1.25;
    g.add(body);
    g.add(sph(0.18, M.mat('toyHead' + col, { color: col, rough: 0.9 }), 0, y - 0.02, 0, 8));
    for (let i = -1; i <= 1; i += 2) g.add(cyl(0.04, 0.04, 0.5, 5, M.mat('toyLimb', { color: col, rough: 0.9 }), i * 0.16, y - 0.62, 0).rotateZ(i * 0.3));
    return g;
  };
  builders.flowerMural = function (p) {
    const g = new THREE.Group();
    const c = Art.poppyMural(0);
    const t = new THREE.CanvasTexture(c);
    if (THREE.sRGBEncoding) t.encoding = THREE.sRGBEncoding;
    const mesh = new THREE.Mesh(new THREE.PlaneGeometry(10, 5), new THREE.MeshStandardMaterial({ map: t, roughness: 0.85, emissive: 0x2a0810, emissiveIntensity: 0.4 }));
    mesh.position.set(0, 2.6, 0);
    g.add(mesh);
    return g;
  };
  builders.woodWallPanel = function (p) {
    const g = new THREE.Group();
    g.add(box(p.w || 10, 3.2, 0.16, MAT.woodDark(), 0, 1.6, 0));
    for (let i = 0; i < 3; i++) g.add(box((p.w || 10) * 0.9, 0.06, 0.22, MAT.wood(), 0, 0.9 + i * 0.8, 0.05));
    return g;
  };
  builders.dollhouse = function () {
    const g = new THREE.Group();
    g.add(box(2.4, 2.0, 1.8, MAT.woodDark(), 0, 1.0, 0));
    g.add(box(2.6, 0.2, 2.0, M.mat('roofRed', { color: 0x7a2a2a, rough: 0.8 }), 0, 2.1, 0));
    for (let i = 0; i < 3; i++) {
      g.add(box(0.5, 0.6, 0.04, M.mat('winGlow', { color: 0xffe0a0, emissive: 0xffb060, ei: 0.5 }), -0.7 + i * 0.7, 1.3, 0.92));
    }
    return g;
  };
  builders.pillow = function () {
    const g = new THREE.Group();
    const m = M.mat('pillow' + Math.floor(Math.random() * 4), { color: [0xd88aa0, 0xa0b8d8, 0xe0c890, 0xb090c0][Math.floor(Math.random() * 4)], rough: 0.95 });
    const b = sph(0.45, m, 0, 0.16, 0, 8);
    b.scale.set(1.3, 0.4, 1.1);
    g.add(b);
    return g;
  };
  builders.glassCase = function () {
    const g = new THREE.Group();
    g.add(box(1.8, 0.9, 1.5, MAT.woodDark(), 0, 0.45, 0));
    g.add(box(1.9, 0.1, 1.6, MAT.wood(), 0, 0.92, 0));
    // 유리 상자
    const glass = box(1.7, 1.7, 1.4, MAT.glass(), 0, 1.8, 0);
    g.add(glass);
    g.userData.glass = glass;
    // 금속 프레임
    for (let i = -1; i <= 1; i += 2) for (let j = -1; j <= 1; j += 2) {
      g.add(box(0.06, 1.7, 0.06, M.mat('caseFrame', { color: 0xc8a858, rough: 0.4, metal: 0.8 }), i * 0.83, 1.8, j * 0.68));
    }
    g.add(box(1.8, 0.08, 1.5, M.mat('caseTop', { color: 0xc8a858, rough: 0.4, metal: 0.8 }), 0, 2.66, 0));
    return g;
  };
  builders.poppyDoll = function () {
    const g = new THREE.Group();
    // 원작 포피: 붉은 곱슬 양갈래 · 파우더 블루 드레스 · 주근깨 · 도자기 피부
    const hair = M.mat('poppyHair', { color: 0x8f1620, rough: 0.55, standard: true, emissive: 0x0a0102, ei: 0.2 });
    const hairD = M.mat('poppyHairD', { color: 0x7a1218, rough: 0.55 });
    const skin = M.mat('poppySkin', { color: 0xfaf0e6, rough: 0.32, standard: true });
    const dress = M.mat('poppyDress', { color: 0x7bbcd9, rough: 0.5, standard: true, emissive: 0x061a26, ei: 0.35 });
    const ribbon = M.mat('poppyRibbon', { color: 0xbfe8f7, rough: 0.4 });
    const shoe = M.mat('poppyShoe', { color: 0x141018, rough: 0.25, metal: 0.2 });
    const head = new THREE.Group();
    head.position.set(0, 1.72, 0);
    const face = sph(0.25, skin, 0, 0, 0, 16);
    face.scale.set(1, 1.1, 0.95);
    head.add(face);
    // 곱슬머리 (여러 개의 작은 구슬)
    const curl = (x, y, z, r) => {
      const s = sph(r, hair, x, y, z, 8);
      s.castShadow = true;
      head.add(s);
    };
    for (let i = 0; i < 12; i++) {
      const a = (i / 12) * 6.2832;
      curl(Math.cos(a) * 0.19, 0.14 + Math.sin(a) * 0.09, -0.04 + Math.sin(a) * 0.1, 0.078);
    }
    for (let s = -1; s <= 1; s += 2) {
      // 양갈래 다발
      for (let i = 0; i < 6; i++) {
        const a = (i / 6) * 6.2832;
        curl(s * (0.3 + Math.cos(a) * 0.07), 0.05 + Math.sin(a) * 0.11, -0.02, 0.07);
      }
      for (let i = 0; i < 4; i++) {
        curl(s * (0.27 + i * 0.012), -0.12 - i * 0.062, -0.02, 0.055 - i * 0.004);
      }
      // 하늘색 리본
      const rb = box(0.12, 0.05, 0.04, ribbon, s * 0.28, 0.2, 0.02);
      rb.rotation.z = s * 0.5;
      head.add(rb);
      // 눈 (파란 눈)
      const eyeW = sph(0.058, MAT.eyeWhite(), s * 0.095, 0.01, 0.21, 10);
      eyeW.scale.set(1, 1.15, 0.6);
      head.add(eyeW);
      head.add(sph(0.033, M.mat('poppyIris', { color: 0x3a7fc4, rough: 0.2 }), s * 0.095, 0.01, 0.245, 8));
      head.add(sph(0.016, MAT.eyeBlack(), s * 0.098, 0.01, 0.26, 6));
      // 볼 · 주근깨
      head.add(sph(0.045, M.mat('poppyCheek', { color: 0xe89a9a, rough: 0.5 }), s * 0.16, -0.07, 0.19, 8));
      for (let f = 0; f < 3; f++) {
        head.add(sph(0.008, M.mat('poppyFreckle', { color: 0xb87a5a, rough: 0.6 }), s * (0.15 + f * 0.025), -0.03 - f * 0.02, 0.215, 4));
      }
    }
    // 입 (진한 립스틱)
    const lip = sph(0.05, M.mat('poppyLip', { color: 0xa8202c, rough: 0.3 }), 0, -0.09, 0.225, 8);
    lip.scale.set(1.5, 0.45, 0.5);
    head.add(lip);
    g.add(head);
    // 드레스 (파우더 블루 · 프릴)
    const skirt = new THREE.Mesh(new THREE.ConeGeometry(0.42, 0.72, 16, 1, true), dress);
    skirt.position.set(0, 0.72, 0);
    skirt.castShadow = true;
    g.add(skirt);
    g.add(cyl(0.13, 0.2, 0.42, 12, dress, 0, 1.13, 0));
    // 프릴 · 리본
    for (let i = 0; i < 8; i++) {
      const a = (i / 8) * 6.2832;
      const fr = sph(0.09, ribbon, Math.cos(a) * 0.38, 0.4, Math.sin(a) * 0.38, 6);
      fr.scale.set(1, 0.6, 1);
      g.add(fr);
    }
    g.add(box(0.18, 0.09, 0.06, ribbon, 0, 1.16, 0.2));
    // 팔 · 다리
    for (let s = -1; s <= 1; s += 2) {
      const arm = cyl(0.045, 0.042, 0.46, 8, skin, s * 0.26, 1.0, 0.04);
      arm.rotation.z = s * 0.28;
      g.add(arm);
      const sleeve = sph(0.1, dress, s * 0.2, 1.2, 0.03, 8);
      g.add(sleeve);
      g.add(cyl(0.048, 0.042, 0.44, 8, skin, s * 0.1, 0.26, 0));
      const shoeM = sph(0.085, shoe, s * 0.1, 0.04, 0.04, 8);
      shoeM.scale.set(0.85, 0.6, 1.4);
      g.add(shoeM);
    }
    g.scale.setScalar(0.82);
    g.userData.head = head;
    g.userData.eyes = [];
    return g;
  };
  builders.candle = function () {
    const g = new THREE.Group();
    g.add(cyl(0.07, 0.07, 0.4, 8, M.mat('wax', { color: 0xe8e0c8, rough: 0.8 }), 0, 0.2, 0));
    g.add(sph(0.05, M.mat('flame', { color: 0xffd080, emissive: 0xffa040, ei: 2.0 }), 0, 0.45, 0, 6));
    return g;
  };
  builders.pinkLight = function (p) {
    const g = new THREE.Group();
    const b = sph(0.4, M.mat('pinkBulb', { color: 0xffb0c0, emissive: 0xff4a70, ei: 1.4 }), 0, p.y || 3.6, 0, 8);
    g.add(b);
    return g;
  };

  builders.carpetRunner = function (p) {
    const g = new THREE.Group();
    const w = p.w || 4, d = p.d || 16;
    const t = Art.tex('floor.gift', w / 3, d / 3);
    const m = new THREE.MeshLambertMaterial({ map: t });
    const mesh = new THREE.Mesh(new THREE.PlaneGeometry(w, d), m);
    mesh.rotation.x = -Math.PI / 2;
    mesh.position.y = 0.015;
    mesh.receiveShadow = true;
    g.add(mesh);
    // 금색 테두리
    const trim = M.mat('carpetTrim', { color: 0xb08a3a, rough: 0.5, metal: 0.4, emissive: 0x1a1000 });
    for (let s = -1; s <= 1; s += 2) {
      g.add(box(0.1, 0.02, d, trim, s * (w / 2 - 0.05), 0.02, 0));
    }
    g.add(box(w, 0.02, 0.1, trim, 0, 0.02, -d / 2 + 0.05));
    g.add(box(w, 0.02, 0.1, trim, 0, 0.02, d / 2 - 0.05));
    return g;
  };
  builders.stanchion = function (p) {
    const g = new THREE.Group();
    const brass = M.mat('brass', { color: 0xc8a858, rough: 0.3, metal: 0.9, standard: true });
    g.add(cyl(0.18, 0.22, 0.05, 12, brass, 0, 0.025, 0));
    g.add(cyl(0.045, 0.045, 0.95, 8, brass, 0, 0.5, 0));
    g.add(sph(0.075, brass, 0, 1.0, 0, 8));
    if (p.rope) {
      const len = Math.abs(p.rope);
      const dir = p.rope > 0 ? 1 : -1;
      const sag = 0.28;
      const curve = new THREE.CatmullRomCurve3([
        new THREE.Vector3(0, 0.92, 0),
        new THREE.Vector3(0, 0.92 - sag, (len / 2) * dir),
        new THREE.Vector3(0, 0.92, len * dir),
      ]);
      const tube = new THREE.Mesh(new THREE.TubeGeometry(curve, 12, 0.028, 5, false), M.mat('rope', { color: 0x8a1b22, rough: 0.85 }));
      g.add(tube);
    }
    return g;
  };
  builders.hangingSign = function (p) {
    const g = new THREE.Group();
    const w = p.w || 9, h = p.h || 2.8, y = 0;
    // 천장에서 내려오는 두 줄
    const cable = M.mat('signCable', { color: 0x2a2e34, rough: 0.6, metal: 0.5 });
    g.add(cyl(0.05, 0.05, 2.2, 5, cable, -w * 0.32, y + h / 2 + 1.1, 0));
    g.add(cyl(0.05, 0.05, 2.2, 5, cable, w * 0.32, y + h / 2 + 1.1, 0));
    // 노란 보드
    const s = signMesh(Art.boardSign(), w, h);
    s.position.y = y;
    g.add(s);
    const back = box(w * 1.01, h * 1.01, 0.14, M.mat('boardBack', { color: 0x3a2a10, rough: 0.8 }), 0, y, -0.09);
    g.add(back);
    // 금속 프레임
    const frame = M.mat('boardFrame', { color: 0x8a7038, rough: 0.4, metal: 0.6 });
    g.add(box(w + 0.1, 0.1, 0.16, frame, 0, y + h / 2, -0.04));
    g.add(box(w + 0.1, 0.1, 0.16, frame, 0, y - h / 2, -0.04));
    return g;
  };

  builders.blockLetter = function (p) {
    const g = new THREE.Group();
    const s = p.s || 1.1;
    const cols = ['#e8c33a', '#2f6fd0', '#c8342f', '#2fa85a'];
    const col = cols[(p.letter || 'G').charCodeAt(0) % 4];
    const canvas = Art.sign(p.letter || 'G', { w: 256, h: 256, bg: col, fg: '#fff6e0', size: 190, border: false, wear: true });
    const t = new THREE.CanvasTexture(canvas);
    if (THREE.sRGBEncoding) t.encoding = THREE.sRGBEncoding;
    const mat = new THREE.MeshStandardMaterial({ map: t, roughness: 0.8 });
    const cube = new THREE.Mesh(new THREE.BoxGeometry(s, s, s), mat);
    cube.position.set(0, s / 2, 0);
    cube.castShadow = true; cube.receiveShadow = true;
    g.add(cube);
    return g;
  };

  builders.huggyBox = function (p) {
    const g = new THREE.Group();
    const w = p.w || 1.0, h = p.h || 0.9, d = p.d || 0.8;
    const card = M.mat('cardBox', { map: 'prop.crate', color: 0xd8bc92, rough: 0.94 });
    const inner = M.mat('cardInner', { color: 0x2a2118, rough: 1 });
    // 상자 (앞이 뜯긴)
    g.add(box(w, h, d, card, 0, h / 2, 0));
    g.add(box(w * 0.86, h * 0.8, 0.04, inner, 0, h * 0.5, d / 2 + 0.01));
    // 테이프 · 인쇄
    g.add(box(w * 0.16, h * 1.01, d * 1.01, M.mat('tapePaper', { color: 0xe8dcc0, rough: 0.9 }), 0, h / 2, 0));
    const logoC = Art.get('poster|huggy');
    const logo = signMesh(logoC, w * 0.55, h * 0.55);
    logo.position.set(-w * 0.18, h * 0.56, d / 2 + 0.03);
    logo.rotation.z = -0.04;
    g.add(logo);
    // 상자 속 허기 인형
    const toy = new THREE.Group();
    const furC = M.mat('boxToyFur', { map: 'prop.fur', color: 0xdfeaff, rough: 0.95 });
    const headS = sph(0.19, furC, 0, 0.62, 0.06, 10);
    toy.add(headS);
    const evil = !!p.evil;
    for (let s2 = -1; s2 <= 1; s2 += 2) {
      const eye = sph(0.055, evil ? MAT.black() : MAT.eyeWhite(), s2 * 0.07, 0.66, 0.19, 8);
      toy.add(eye);
      if (!evil) toy.add(sph(0.026, MAT.eyeBlack(), s2 * 0.07, 0.66, 0.23, 6));
    }
    const lip = new THREE.Mesh(new THREE.TorusGeometry(0.09, 0.022, 5, 12, 2.4), M.mat('boxToyLip', { color: 0xc2161f, rough: 0.3 }));
    lip.rotation.z = -Math.PI / 2 - 1.2;
    lip.position.set(0, 0.6, 0.2);
    toy.add(lip);
    if (evil) {
      for (let i = 0; i < 6; i++) {
        const t2 = new THREE.Mesh(new THREE.ConeGeometry(0.012, 0.05, 4), MAT.teeth());
        t2.position.set(-0.06 + i * 0.024, 0.575, 0.21);
        t2.rotation.x = Math.PI;
        toy.add(t2);
      }
    }
    toy.position.set(0, 0.05, 0);
    g.add(toy);
    return g;
  };

  builders.archPanel = function (p) {
    const g = new THREE.Group();
    const w = p.w || 3.2, h = p.h || 4.0;
    const c = Art.archPanel(p.text || '', p.kind == null ? 0 : p.kind, p.col || '#c8342f');
    const mesh = signMesh(c, w, h);
    mesh.position.y = h / 2;
    g.add(mesh);
    return g;
  };

  builders.graffiti = function (p) {
    const g = new THREE.Group();
    const w = p.w || 2.0, h = p.h || 1.0;
    const mesh = signMesh(Art.graffiti(p.text || '', p.col), w, h);
    mesh.position.y = 0;
    g.add(mesh);
    return g;
  };

  builders.postersRow = function (p) {
    const g = new THREE.Group();
    const kinds = p.kinds || ['huggy', 'poppy', 'boogie', 'catbee'];
    const n = kinds.length, gap = (p.gap || 1.8);
    for (let i = 0; i < n; i++) {
      const w = p.w || 1.5, h = p.h || 2.0;
      const mesh = signMesh(Art.get('poster|' + kinds[i]), w, h);
      mesh.position.set((i - (n - 1) / 2) * gap, p.y || 2.2, 0);
      mesh.rotation.z = (i % 2 ? 0.02 : -0.02);
      g.add(mesh);
      g.add(box(w * 1.04, h * 1.04, 0.02, MAT.black(), (i - (n - 1) / 2) * gap, p.y || 2.2, -0.03));
    }
    return g;
  };

  builders.ceilingBeam = function (p) {
    const g = new THREE.Group();
    const w = p.w || 30, y = p.y || 13.2;
    g.add(box(w, 0.5, 0.38, M.mat('beam', { color: 0x3a3a38, rough: 0.9 }), 0, y, 0));
    g.add(box(w, 0.08, 0.5, M.mat('beamTrim', { color: 0x55524a, rough: 0.8 }), 0, y - 0.29, 0));
    return g;
  };

  /* ---------------- 허기 워기 (원작 비주얼) ---------------- */
  /* 원작: 코발트 블루 털, 노란 손발(벨크로 패드), 빨간 큰 입술 + 날카로운 이빨,
     하늘색 나비넥타이, 기형적으로 긴 팔다리에 작은 몸통, 큰 머리. */
  const HUGGY_BASE = 6.0;

  function huggyMats(statue) {
    const key = statue ? 'S' : 'L';
    const fur = M.mat('hFur' + key, {
      map: 'prop.fur', bump: 'prop.fur', color: statue ? 0xd8e4ff : 0xffffff,
      rough: statue ? 0.82 : 0.96, standard: true, bumpScale: 0.08,
      emissive: statue ? 0x000000 : 0x04122e, ei: statue ? 0 : 0.5,
    });
    const furD = M.mat('hFurD' + key, {
      map: 'prop.furDark', bump: 'prop.furDark', color: 0xc8d8ff,
      rough: 0.96, standard: true, bumpScale: 0.07,
    });
    const lips = M.mat('hLips' + key, {
      color: 0xc2161f, rough: 0.24, metal: 0.08, standard: true,
      emissive: 0x2c0004, ei: 0.45,
    });
    const teeth = M.mat('hTeeth', { color: 0xf7f3e4, rough: 0.32, metal: 0.05, standard: true });
    const eyeW = M.mat('hEyeW', { color: 0xf4f7ff, rough: 0.18, metal: 0.05, standard: true });
    const eyeB = M.mat('hEyeB', { color: 0x05060c, rough: 0.06, metal: 0.35, standard: true });
    const glowW = M.mat('hEyeGlow', { color: 0xfff4d8, rough: 0.2, emissive: 0xfff0c0, ei: 2.2 });
    const paw = M.mat('hPaw', { color: 0xf0c020, rough: 0.78, standard: true, emissive: 0x2a1c00, ei: 0.35 });
    const pad = M.mat('hPad', { map: 'prop.velcro', color: 0xfff2b0, rough: 0.9, standard: true });
    const bow = M.mat('hBow', { color: 0x5fc6e8, rough: 0.42, metal: 0.05, standard: true, emissive: 0x041c26, ei: 0.25 });
    return { fur, furD, lips, teeth, eyeW, eyeB, glowW, paw, pad, bow };
  }

  function buildHuggy(opts) {
    opts = opts || {};
    const statue = !!opts.statue;
    const H = opts.height || HUGGY_BASE;
    const sc = H / HUGGY_BASE;
    const g = new THREE.Group();
    const C = huggyMats(statue);

    // ---- 발 (노란 벨크로 발) ----
    const feet = [];
    for (let s = -1; s <= 1; s += 2) {
      const foot = new THREE.Group();
      foot.position.set(s * 0.30, 0.11, 0.10);
      const sole = sph(0.19, C.paw, 0, 0, 0, 12);
      sole.scale.set(1.05, 0.55, 1.75);
      foot.add(sole);
      // 발가락 4개
      for (let t = 0; t < 4; t++) {
        const toe = sph(0.062, C.paw, -0.13 + t * 0.083, -0.01, 0.31, 8);
        toe.scale.set(0.9, 0.7, 1.25);
        foot.add(toe);
      }
      // 벨크로 패드
      const pad = box(0.24, 0.015, 0.2, C.pad, 0, 0.105, 0.06);
      foot.add(pad);
      g.add(foot);
      feet.push({ obj: foot, side: s });
    }

    // ---- 다리 (가늘고 김) ----
    const legs = [];
    for (let s = -1; s <= 1; s += 2) {
      const hip = new THREE.Group();
      hip.position.set(s * 0.30, 2.85, 0);
      const thigh = cyl(0.135, 0.115, 1.35, 10, C.fur, 0, -0.675, 0);
      hip.add(thigh);
      const knee = new THREE.Group();
      knee.position.set(0, -1.35, 0);
      knee.add(cyl(0.115, 0.10, 1.30, 10, C.fur, 0, -0.65, 0));
      // 발목 → 발
      const ankle = new THREE.Group();
      ankle.position.set(0, -1.30, 0);
      ankle.add(feet[s > 0 ? 1 : 0].obj);
      feet[s > 0 ? 1 : 0].obj.position.set(0, 0.11, 0.10);
      knee.add(ankle);
      hip.add(knee);
      g.add(hip);
      legs.push({ hip, knee, ankle, side: s });
    }

    // ---- 몸통 (작고 통통) ----
    const torso = new THREE.Group();
    torso.position.set(0, 3.52, 0);
    const belly = sph(0.52, C.fur, 0, 0, 0, 18);
    belly.scale.set(0.84, 1.3, 0.76);
    torso.add(belly);
    const chest = sph(0.46, C.fur, 0, 0.5, 0.02, 16);
    chest.scale.set(1.02, 0.86, 0.86);
    torso.add(chest);
    // 밝은 배 털
    const bellyPad = sph(0.36, C.furD, 0, -0.12, 0.3, 14);
    bellyPad.scale.set(0.92, 1.35, 0.5);
    torso.add(bellyPad);
    g.add(torso);

    // ---- 목 ----
    g.add(cyl(0.2, 0.26, 0.34, 10, C.fur, 0, 4.28, 0.02));

    // ---- 나비넥타이 (하늘색) ----
    const bow = new THREE.Group();
    bow.position.set(0, 3.99, 0.5);
    const knot = box(0.11, 0.11, 0.1, C.bow, 0, 0, 0);
    bow.add(knot);
    for (let s = -1; s <= 1; s += 2) {
      const wing = box(0.3, 0.24, 0.07, C.bow, s * 0.19, 0, -0.02);
      wing.rotation.z = s * 0.2;
      bow.add(wing);
      const tail = box(0.12, 0.18, 0.06, C.bow, s * 0.07, -0.16, -0.01);
      tail.rotation.z = s * 0.16;
      bow.add(tail);
    }
    g.add(bow);

    // ---- 머리 ----
    const head = new THREE.Group();
    head.position.set(0, 4.95, 0.02);
    const skull = sph(0.87, C.fur, 0, 0, 0, 20);
    skull.scale.set(1.08, 0.95, 0.88);
    head.add(skull);
    // 털이 부스스한 볼
    for (let s = -1; s <= 1; s += 2) {
      const cheek = sph(0.34, C.fur, s * 0.62, -0.26, 0.18, 12);
      cheek.scale.set(0.8, 0.95, 0.9);
      head.add(cheek);
    }
    // 귀 (뾰족한 털뭉치 — 머리 밖으로 솟음)
    for (let s = -1; s <= 1; s += 2) {
      const e = new THREE.Mesh(new THREE.ConeGeometry(0.27, 0.66, 7), C.furD);
      e.position.set(s * 0.8, 0.92, -0.1);
      e.rotation.z = -s * 0.55;
      e.castShadow = true;
      head.add(e);
      const e2 = new THREE.Mesh(new THREE.ConeGeometry(0.19, 0.46, 6), C.fur);
      e2.position.set(s * 0.64, 0.98, -0.06);
      e2.rotation.z = -s * 0.32;
      head.add(e2);
    }
    // 머리 위 털 다발
    for (let i = 0; i < 7; i++) {
      const a = -0.5 + (i / 6) * 1.0;
      const tuft = new THREE.Mesh(new THREE.ConeGeometry(0.05, 0.2, 5), C.furD);
      tuft.position.set(Math.sin(a) * 0.4, 0.86, -0.1 + Math.cos(a) * 0.12);
      tuft.rotation.z = a * 0.6;
      head.add(tuft);
    }
    // 주둥이 (밝은 털 · 입 주변만)
    const muzzle = sph(0.48, C.furD, 0, -0.3, 0.52, 16);
    muzzle.scale.set(1.06, 0.6, 0.42);
    head.add(muzzle);

    // ---- 눈 (크고 검은, 흰 테두리 + 하이라이트) ----
    const eyes = [];
    for (let s = -1; s <= 1; s += 2) {
      const eye = sph(0.225, C.eyeW, s * 0.35, 0.22, 0.78, 20);
      eye.scale.set(1, 1.08, 0.08);
      head.add(eye);
      const pupil = sph(0.198, C.eyeB, s * 0.35, 0.22, 0.8, 20);
      pupil.scale.set(1, 1.02, 0.06);
      head.add(pupil);
      const glint = sph(0.058, C.eyeW, s * 0.3, 0.31, 0.815, 8);
      glint.scale.set(1, 1, 0.06);
      head.add(glint);
      const glint2 = sph(0.026, C.eyeW, s * 0.41, 0.14, 0.815, 6);
      glint2.scale.set(1, 1, 0.06);
      head.add(glint2);
      // 추격 시 번뜩이는 눈빛
      const glow = sph(0.12, C.glowW, s * 0.35, 0.22, 0.862, 10);
      glow.scale.set(1, 1, 0.05);
      glow.visible = false;
      head.add(glow);
      eyes.push({ pupil, glow, side: s });
    }

    // ---- 빨간 입술 (원작: 넓고 도톰한 고리) + 날카로운 이빨 ----
    const mouth = new THREE.Group();
    mouth.position.set(0, -0.32, 0.6);
    const cavity = sph(0.4, MAT.black(), 0, 0, 0.12, 14);
    cavity.scale.set(1.12, 0.66, 0.45);
    mouth.add(cavity);
    // 잇몸 · 혀 (어둡고 축축한 음영)
    const gum = new THREE.Mesh(new THREE.TorusGeometry(0.36, 0.05, 6, 26), M.mat('hGum', { color: 0x6a0d14, rough: 0.45, standard: true }));
    gum.scale.set(1.2, 0.84, 1.0); gum.position.set(0, 0, 0.2); mouth.add(gum);
    const tongue = sph(0.2, M.mat('hTongue', { color: 0x7a1820, rough: 0.35, standard: true }), 0, -0.1, 0.16, 10);
    tongue.scale.set(1.0, 0.35, 0.9); mouth.add(tongue);
    const lips = new THREE.Mesh(new THREE.TorusGeometry(0.4, 0.07, 8, 30), C.lips);
    lips.scale.set(1.2, 0.84, 1.15);
    lips.position.set(0, 0, 0.24);
    mouth.add(lips);
    // 이빨 두 줄 (위·아래) — 길이·굵기를 다듬고 작은 이빨 추가
    const teeth = new THREE.Group();
    for (let i = 0; i < 11; i++) {
      const x = -0.38 + (i / 10) * 0.76;
      const zz = 0.22 + Math.abs(x) * 0.18;
      const len = 0.12 + (i % 2 ? 0.035 : 0);
      const up = new THREE.Mesh(new THREE.ConeGeometry(0.024, len, 4), C.teeth);
      up.position.set(x, 0.1, zz);
      up.rotation.x = Math.PI;
      teeth.add(up);
      const dn = new THREE.Mesh(new THREE.ConeGeometry(0.022, len * 0.9, 4), C.teeth);
      dn.position.set(x, -0.12, zz);
      teeth.add(dn);
    }
    mouth.add(teeth);
    head.add(mouth);
    // 입꼬리 침 방울
    for (let s = -1; s <= 1; s += 2) {
      const dr = sph(0.022, M.mat('hDrool', { color: 0xdfe8f0, rough: 0.08, transparent: true, opacity: 0.6, standard: true }), s * 0.36, -0.24, 0.68, 6);
      dr.scale.set(0.8, 1.6, 0.8); head.add(dr);
    }
    g.add(head);

    // ---- 팔 (어깨 → 팔꿈치 → 손목, 아주 김) ----
    const arms = [];
    for (let s = -1; s <= 1; s += 2) {
      const shoulder = new THREE.Group();
      shoulder.position.set(s * 0.56, 4.0, 0);
      shoulder.add(sph(0.17, C.furD, 0, 0, 0, 10));
      for (let k = 0; k < 3; k++) {
        const tf = new THREE.Mesh(new THREE.ConeGeometry(0.07, 0.26, 5), C.fur);
        tf.position.set(s * (0.1 + k * 0.03), 0.12 - k * 0.07, -0.08 + k * 0.08);
        tf.rotation.z = s * (0.5 + k * 0.2);
        shoulder.add(tf);
      }
      const upper = cyl(0.125, 0.105, 1.45, 10, C.fur, 0, -0.725, 0);
      shoulder.add(upper);
      for (let k = 0; k < 4; k++) {
        const a = k * 1.6;
        const hf = new THREE.Mesh(new THREE.ConeGeometry(0.035, 0.24, 4), C.furD);
        hf.position.set(Math.cos(a) * 0.1, -0.5 - k * 0.22, Math.sin(a) * 0.1);
        hf.rotation.z = Math.cos(a) * 0.5; hf.rotation.x = Math.sin(a) * 0.5;
        shoulder.add(hf);
      }
      const elbow = new THREE.Group();
      elbow.position.set(0, -1.45, 0);
      elbow.add(sph(0.12, C.furD, 0, 0, 0, 10));
      elbow.add(cyl(0.105, 0.09, 1.45, 10, C.fur, 0, -0.725, 0));
      const wrist = new THREE.Group();
      wrist.position.set(0, -1.45, 0);
      wrist.add(sph(0.13, C.furD, 0, 0.04, 0, 10));
      const palm = sph(0.17, C.paw, 0, -0.1, 0.02, 12);
      palm.scale.set(1.05, 0.85, 1.25);
      wrist.add(palm);
      for (let f = 0; f < 4; f++) {
        const fx = -0.1 + f * 0.066;
        const f1 = cyl(0.04, 0.036, 0.17, 6, C.paw, fx, -0.22, 0.03);
        const f2 = cyl(0.036, 0.028, 0.16, 6, C.paw, fx, -0.36, 0.06);
        f2.rotation.x = 0.35;
        wrist.add(f1); wrist.add(f2);
        const claw = new THREE.Mesh(new THREE.ConeGeometry(0.022, 0.1, 5), M.mat('hClaw', { color: 0x201a12, rough: 0.35, metal: 0.2, standard: true }));
        claw.position.set(fx, -0.48, 0.09); claw.rotation.x = 3.5; wrist.add(claw);
      }
      const thumb = cyl(0.045, 0.038, 0.24, 6, C.paw, s * 0.15, -0.16, 0.02);
      thumb.rotation.z = s * 0.7;
      wrist.add(thumb);
      const vpad = box(0.19, 0.015, 0.13, C.pad, 0, -0.06, 0.14);
      wrist.add(vpad);
      elbow.add(wrist);
      shoulder.add(elbow);
      g.add(shoulder);
      arms.push({ shoulder, elbow, wrist, side: s });
    }
    // 목 둘레 털 깃
    for (let i = 0; i < 8; i++) {
      const a = (i / 8) * 6.2832;
      const tf = new THREE.Mesh(new THREE.ConeGeometry(0.09, 0.3, 5), C.furD);
      tf.position.set(Math.cos(a) * 0.3, 4.18 - Math.abs(Math.cos(a)) * 0.05, 0.02 + Math.sin(a) * 0.26);
      tf.rotation.z = -Math.cos(a) * 0.75; tf.rotation.x = Math.sin(a) * 0.6;
      g.add(tf);
    }

    // ---- 자세 ----
    let keyObj = null;
    if (statue) {
      // 전시 동상: 팔을 축 늘어뜨리고, 한 손에 노란 열쇠
      arms.forEach((a) => {
        a.shoulder.rotation.z = a.side * 0.16;
        a.shoulder.rotation.x = 0.02;
        a.elbow.rotation.x = -0.06;
        a.wrist.rotation.x = 0.05;
      });
      // 원작 동상: 한쪽 손을 높이 치올려 흔드는 포즈 (키는 다른 손에 걸려 있다)
      const raised = arms[1];
      raised.shoulder.rotation.x = -2.5;
      raised.shoulder.rotation.z = 0.42;
      raised.elbow.rotation.x = -0.35;
      raised.wrist.rotation.x = 0.2;
      const hand = arms[0].wrist; // 열쇠가 걸린 손 (키 위치는 world.js huggyKey 노드와 일치)
      keyObj = M.buildKey();
      keyObj.scale.setScalar(2.3);
      keyObj.position.set(0.0, -0.78, 0.34);
      keyObj.rotation.z = 0.18;
      hand.add(keyObj);
      head.rotation.x = 0.05;
      head.rotation.z = -0.02;
      torso.rotation.x = 0.02;
      // 동상 눈은 살짝 아래를 본다
      eyes.forEach((e) => { e.pupil.position.y -= 0.02; });
    } else {
      torso.rotation.x = 0.07;
      head.rotation.x = 0.1;
      arms.forEach((a) => { a.elbow.rotation.x = -0.32; a.shoulder.rotation.z = a.side * 0.12; });
    }

    const ud = {
      head, arms, legs, torso, statue, height: H, keyObj, eyes, mouth, lips,
      walkT: 0,
      rage: false,
      setRage: function (on) {
        ud.rage = !!on;
        eyes.forEach((e) => { e.glow.visible = !!on; });
        C.lips.emissiveIntensity = on ? 1.4 : 0.45;
        C.glowW.emissiveIntensity = on ? 2.6 : 2.2;
      },
      anim: function (dt, speed, mode) {
        ud.walkT += dt * (speed || 0) * 2.2;
        const w = ud.walkT;
        if (mode === 'chase' || mode === 'walk') {
          for (let i = 0; i < legs.length; i++) {
            const s = legs[i].side;
            legs[i].hip.rotation.x = Math.sin(w + (s > 0 ? 0 : Math.PI)) * 0.78;
            legs[i].knee.rotation.x = Math.max(0, -Math.sin(w + (s > 0 ? 0 : Math.PI))) * 1.0;
          }
          for (let i = 0; i < arms.length; i++) {
            const s = arms[i].side;
            arms[i].shoulder.rotation.x = 0.08 + Math.sin(w + (s > 0 ? Math.PI : 0)) * 0.95;
            arms[i].shoulder.rotation.z = s * (0.18 + Math.abs(Math.sin(w * 0.7)) * 0.14);
            arms[i].elbow.rotation.x = -0.5 - Math.max(0, Math.sin(w + (s > 0 ? Math.PI : 0))) * 0.8;
            arms[i].wrist.rotation.x = 0.2;
          }
          head.rotation.x = 0.24 + Math.sin(w * 2) * 0.05;
          head.rotation.z = Math.sin(w) * 0.07;
          torso.rotation.x = 0.14 + Math.sin(w * 2) * 0.03;
          if (mode === 'chase') ud.setRage(true);
        } else if (mode === 'idle') {
          head.rotation.x = 0.06 + Math.sin(ud.walkT * 0.4) * 0.03;
          head.rotation.z = Math.sin(ud.walkT * 0.3) * 0.05;
          for (let i = 0; i < arms.length; i++) {
            const s = arms[i].side;
            arms[i].shoulder.rotation.x = 0.03 + Math.sin(ud.walkT * 0.5 + i) * 0.03;
            arms[i].shoulder.rotation.z = s * 0.13;
            arms[i].elbow.rotation.x = -0.24;
          }
        }
        // 입술 미세 움직임
        ud.mouth.position.y = -0.1 + Math.sin(ud.walkT * 3) * 0.006;
      },
    };
    g.userData = ud;
    g.scale.setScalar(sc);
    return g;
  }
  M.buildHuggy = buildHuggy;

  /* ---------------- 그랩팩 손 ---------------- */
  M.buildHand = function (color, opts) {
    opts = opts || {};
    const g = new THREE.Group();
    const red = color === 'red';
    const m = M.mat('handHull' + color, { color: red ? 0xc8283a : 0x2a62c8, rough: 0.36, metal: 0.25, standard: true, emissive: red ? 0x2a0408 : 0x061a3a, ei: 0.55 });
    const mDark = M.mat('handDark' + color, { color: red ? 0x5a1018 : 0x12305c, rough: 0.5, metal: 0.4, standard: true });
    const glow = red ? 0xff5a6a : 0x5affc8;
    // 둥근 손바닥 외곽 쉘
    const shell = sph(0.19, m, 0, 0.02, 0, 14);
    shell.scale.set(0.95, 1.15, 0.52);
    g.add(shell);
    const palm = box(0.26, 0.3, 0.13, m, 0, 0.02, 0.02);
    g.add(palm);
    // 손등 리브 · 관절
    for (let i = 0; i < 3; i++) g.add(box(0.24, 0.025, 0.16, mDark, 0, -0.08 + i * 0.1, 0.0));
    // 손가락 2관절 × 4개 + 엄지
    for (let i = 0; i < 4; i++) {
      const fx = -0.09 + i * 0.06;
      const tilt = (i - 1.5) * 0.08;
      const k1 = new THREE.Group(); k1.position.set(fx, 0.19, 0); k1.rotation.z = tilt;
      const f1 = cyl(0.032, 0.03, 0.13, 8, m, 0, 0.065, 0); k1.add(f1);
      k1.add(sph(0.034, mDark, 0, 0.13, 0, 8));
      const k2 = new THREE.Group(); k2.position.set(0, 0.13, 0); k2.rotation.x = 0.28;
      const f2 = cyl(0.03, 0.024, 0.12, 8, m, 0, 0.06, 0); k2.add(f2);
      k2.add(sph(0.026, mDark, 0, 0.125, 0, 8));
      k1.add(k2);
      g.add(k1);
    }
    const th = new THREE.Group(); th.position.set(0.16, 0.02, 0); th.rotation.z = 0.8;
    th.add(cyl(0.034, 0.028, 0.16, 8, m, 0, 0.07, 0));
    th.add(sph(0.03, mDark, 0, 0.16, 0, 8));
    g.add(th);
    // 손바닥 발광 링 + 코어 (그랩팩 인터페이스)
    const ring = new THREE.Mesh(new THREE.TorusGeometry(0.085, 0.014, 6, 20), M.mat('handRing' + color, { color: glow, emissive: glow, ei: 1.6, rough: 0.3 }));
    ring.position.set(0, 0.02, 0.075); g.add(ring);
    const core = new THREE.Mesh(new THREE.CircleGeometry(0.062, 16), new THREE.MeshBasicMaterial({ color: glow }));
    core.position.set(0, 0.02, 0.078);
    g.add(core);
    // 손목 커프 · 케이블 소켓
    const cuff = cyl(0.07, 0.085, 0.09, 10, mDark, 0, -0.17, 0);
    g.add(cuff);
    g.add(cyl(0.035, 0.045, 0.15, 8, M.mat('handCable', { color: 0x17181c, rough: 0.7 }), 0, -0.27, 0));
    g.userData.color = color;
    return g;
  };

  /* ---------------- 아이템 ---------------- */
  M.buildKey = function () {
    const g = new THREE.Group();
    const ring = new THREE.Mesh(new THREE.TorusGeometry(0.11, 0.03, 6, 12), MAT.keyGold());
    g.add(ring);
    g.add(cyl(0.03, 0.03, 0.42, 6, MAT.keyGold(), 0, -0.28, 0));
    g.add(box(0.12, 0.05, 0.03, MAT.keyGold(), 0.06, -0.44, 0));
    g.add(box(0.09, 0.05, 0.03, MAT.keyGold(), 0.05, -0.36, 0));
    return g;
  };
  M.buildFuse = function () {
    const g = new THREE.Group();
    g.add(cyl(0.09, 0.09, 0.34, 10, M.mat('fuseBody', { color: 0x2f74d8, rough: 0.4 }), 0, 0, 0));
    g.add(cyl(0.06, 0.06, 0.06, 8, MAT.steel(), 0, 0.2, 0));
    g.add(cyl(0.06, 0.06, 0.06, 8, MAT.steel(), 0, -0.2, 0));
    g.add(sph(0.03, M.mat('fuseGlow', { color: 0x6cf0ff, emissive: 0x40c0ff, ei: 1.2 }), 0, 0.02, 0.09, 6));
    return g;
  };
  M.buildTape = function (color) {
    const g = new THREE.Group();
    const cols = { green: 0x2fa85a, blue: 0x2f74d8, yellow: 0xe8c945, pink: 0xe560a6, gray: 0x8a8f96 };
    const c = cols[color] || 0x888888;
    g.add(box(0.36, 0.22, 0.07, M.mat('tapeShell', { color: 0x1a1c22, rough: 0.6 }), 0, 0, 0));
    const labelTex = new THREE.CanvasTexture(Art.vhsLabel(Art.shade ? '#' + ('000000' + c.toString(16)).slice(-6) : '#888'));
    if (THREE.sRGBEncoding) labelTex.encoding = THREE.sRGBEncoding;
    const label = new THREE.Mesh(new THREE.PlaneGeometry(0.3, 0.16), new THREE.MeshStandardMaterial({ map: labelTex, roughness: 0.7 }));
    label.position.set(0, 0, 0.037);
    g.add(label);
    g.add(box(0.12, 0.02, 0.02, MAT.steel(), 0, -0.09, 0.05));
    return g;
  };
  M.buildToy = function () {
    const g = new THREE.Group();
    const body = cyl(0.26, 0.3, 0.5, 14, M.mat('catbeeBody', { color: 0xffc53d, rough: 0.55 }), 0, 0.3, 0);
    g.add(body);
    for (let i = 0; i < 3; i++) {
      const st = new THREE.Mesh(new THREE.TorusGeometry(0.28, 0.035, 4, 14), M.mat('catbeeStripe', { color: 0x2b2b32, rough: 0.6 }));
      st.rotation.x = Math.PI / 2; st.position.y = 0.16 + i * 0.15;
      g.add(st);
    }
    const head = sph(0.25, M.mat('catbeeHead', { color: 0xffc53d, rough: 0.55 }), 0, 0.66, 0.02, 12);
    g.add(head);
    for (let s = -1; s <= 1; s += 2) {
      const ear = new THREE.Mesh(new THREE.ConeGeometry(0.1, 0.22, 4), M.mat('catbeeEar', { color: 0xe8a300, rough: 0.6 }));
      ear.position.set(s * 0.17, 0.86, 0); ear.rotation.z = s * -0.15;
      g.add(ear);
      g.add(sph(0.06, MAT.eyeWhite(), s * 0.1, 0.7, 0.2, 8));
      g.add(sph(0.03, MAT.eyeBlack(), s * 0.1, 0.7, 0.25, 6));
      // 날개
      const wing = new THREE.Mesh(new THREE.PlaneGeometry(0.3, 0.22), new THREE.MeshStandardMaterial({ color: 0xbfe6ff, transparent: true, opacity: 0.5, side: THREE.DoubleSide }));
      wing.position.set(s * 0.32, 0.42, -0.1);
      wing.rotation.y = s * 0.4;
      g.add(wing);
    }
    return g;
  };

  /* ---------------- 조립 ---------------- */
  M.buildProp = function (p) {
    const fn = builders[p.t];
    if (!fn) {
      // 알 수 없는 프롭은 박스로
      const g = new THREE.Group();
      g.add(box(1, 1, 1, MAT.metal(), 0, 0.5, 0));
      return g;
    }
    const g = fn(p);
    const selfY = { sign: 1, poster: 1, doorSign: 1, priceSign: 1, bannerHang: 1, hangingToy: 1, pinkLight: 1, hangingLamp: 1, catwalk: 1, railing: 1, railingGap: 1, stairsUp: 1, stairsDown: 1, crateAbove: 1, pipesCeil: 1, catwalkMaf: 1, catwalkMafSide: 1, railMaf: 1, sensorPanel: 1, displayStand: 0 };
    g.position.set(p.x, selfY[p.t] ? 0 : (p.y || 0), p.z);
    if (p.rot) g.rotation.y = p.rot;
    return g;
  };

  M.buildDoor = function (d) {
    const g = new THREE.Group();
    const cells = d.cells;
    const horiz = d.axis === 'x';
    let len = 0;
    cells.forEach((c) => { len = Math.max(len, horiz ? Math.abs(c[0] - cells[0][0]) + 1 : Math.abs(c[1] - cells[0][1]) + 1); });
    const w = cells.length > 1 ? Math.max(len, 2.2) : 2;
    const h = d.kind === 'vent' ? 1.8 : 2.9;
    let cx = 0, cz = 0;
    cells.forEach((c) => { cx += c[0] + 0.5; cz += c[1] + 0.5; });
    cx /= cells.length; cz /= cells.length;
    g.position.set(cx, 0, cz);
    g.rotation.y = horiz ? 0 : Math.PI / 2;

    // ---- 문틀 (고정) ----
    const frameMat = M.mat('doorFrame', { color: 0x2e3338, rough: 0.55, metal: 0.6, standard: true });
    const jw = 0.16;
    [-1, 1].forEach((s) => {
      const jamb = box(jw, h + 0.14, 0.42, frameMat, s * (w / 2 + jw / 2), (h + 0.14) / 2, 0);
      g.add(jamb);
    });
    g.add(box(w + jw * 2, 0.16, 0.42, frameMat, 0, h + 0.14, 0));
    // 문 위 표시등
    const lamp = new THREE.Mesh(new THREE.SphereGeometry(0.07, 8, 6), M.mat('doorLamp', { color: 0xffdca0, emissive: 0xffa040, ei: 1.4 }));
    lamp.position.set(0, h + 0.32, 0.14);
    g.add(lamp);
    g.userData.lamp = lamp;

    // ---- 문 패널 (움직임) ----
    const shell = M.mat('doorShell' + d.color, { color: new THREE.Color(d.color).getHex(), rough: 0.62, metal: 0.35, standard: true });
    const panelGroup = new THREE.Group();
    const leaf = box(w, h, 0.12, shell, 0, h / 2, 0);
    panelGroup.add(leaf);
    // 가로 리브
    for (let i = 0; i < 5; i++) {
      panelGroup.add(box(w * 0.94, 0.05, 0.15, M.mat('doorRib', { color: 0x8a8578, rough: 0.5, metal: 0.5 }), 0, 0.4 + i * (h / 5.4), 0.02));
    }
    // 창
    if (d.kind === 'slide' || d.kind === 'swing') {
      panelGroup.add(box(w * 0.5, h * 0.24, 0.03, MAT.glass(), 0, h * 0.68, 0.07));
      const bar = box(w * 0.5, 0.05, 0.06, frameMat, 0, h * 0.56, 0.09);
      panelGroup.add(bar);
    }
    // 손잡이 · 잠금장치
    panelGroup.add(box(0.06, 0.34, 0.07, M.mat('handle', { color: 0xb8bec2, rough: 0.3, metal: 0.9, standard: true }), w / 2 - 0.22, 1.05, 0.12));
    panelGroup.add(box(0.12, 0.2, 0.05, M.mat('lockPlate', { color: 0x2a2e33, rough: 0.4, metal: 0.7 }), w / 2 - 0.22, 1.32, 0.11));
    // 킥 플레이트
    panelGroup.add(box(w * 0.96, 0.34, 0.14, M.mat('kick', { color: 0x8f8a7c, rough: 0.6, metal: 0.6 }), 0, 0.22, 0.02));
    // 경고 스트라이프
    if (d.kind === 'rollup' || d.kind === 'shutter') {
      const stripe = box(w * 1.0, 0.16, 0.15, M.mat('stripe', { color: 0xe8c945, rough: 0.5, emissive: 0x201800 }), 0, h * 0.5, 0.03);
      panelGroup.add(stripe);
    }
    g.add(panelGroup);
    g.userData.panel = panelGroup;
    g.userData.baseY = 0;
    g.userData.h = h;
    g.userData.w = w;
    return g;
  };
})();
