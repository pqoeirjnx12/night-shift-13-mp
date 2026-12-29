/* ════════════════════════════════════════════════════════════════════
   1944 · 통곡의 전선 — game.js
   전선 방어전: 참호 1인칭 중기관총 + 전술 지휘(오버뷰)
   고대 대군 웨이브(InstancedMesh) · 포격 · 전차 · 융단폭격 · 핵폭격
   ════════════════════════════════════════════════════════════════════ */
(function () {
  'use strict';
  const THREE = window.THREE, M = window.WModels, A = window.WAudio;

  // ───────────────────────── helpers & constants ─────────────────────────
  const $ = (id) => document.getElementById(id);
  const clamp = (v, a, b) => (v < a ? a : v > b ? b : v);
  const lerp = (a, b, t) => a + (b - a) * t;
  const rand = (a, b) => a + Math.random() * (b - a);
  const TAU = Math.PI * 2;

  const CX = 0, CZ = 52.5;            // 방어선 중심
  const EYE = 1.62, FOV = 58;
  const R_LINE = 25.6;                // 모래주머니 라인 반지름
  const R_ATTACK = 26.1;              // 공격 개시 반경
  const R_WIRE_A = 29.2, R_WIRE_B = 32.4;
  const SPAWN_R0 = 168, SPAWN_R1 = 200;
  const FINAL_WAVE = 8;
  const AMMO_MAX = 250;
  const NUKE_T_DROP = 1.5, NUKE_T_BLAST = 4.1, NUKE_T_END = 4.1 + 9.2;
  const MG_DMG = 34, MG_RATE = 9.5;

  const SUPS = {
    art: { cost: 90, name: '포격' },
    tank: { cost: 140, name: '전차' },
    carpet: { cost: 220, name: '융단폭격' },
    nuke: { cost: 0, name: '핵폭격' }
  };

  const TYPES = {
    spear: { cap: 540, hp: 30, sp: 3.25, rad: 0.55, cy: 1.0, sc: 1.0, hitH: 1.95, pts: 4, gauge: 0.10, dmg: 1.0, wob: 0.006 },
    shield: { cap: 320, hp: 62, sp: 2.55, rad: 0.68, cy: 1.0, sc: 1.0, hitH: 1.95, pts: 6, gauge: 0.15, dmg: 1.4, wob: 0.006 },
    cav: { cap: 150, hp: 52, sp: 6.0, rad: 1.05, cy: 1.65, sc: 1.0, hitH: 3.0, pts: 8, gauge: 0.2, dmg: 1.8, wob: 0.05 },
    banner: { cap: 64, hp: 42, sp: 2.85, rad: 0.62, cy: 1.2, sc: 1.0, hitH: 2.0, pts: 12, gauge: 0.3, dmg: 0.6, wob: 0.006 },
    general: { cap: 10, hp: 900, sp: 1.75, rad: 1.7, cy: 1.5, sc: 1.85, hitH: 1.95, pts: 150, gauge: 4.0, dmg: 9.0, wob: 0.0 }
  };
  const TYPE_KEYS = ['spear', 'shield', 'cav', 'banner', 'general'];

  const WAVES = [
    { n: 60, rate: 1.7, sp: 1.00, mix: { spear: 1.0 }, gen: 0, label: '선봉 창병 부대' },
    { n: 95, rate: 2.5, sp: 1.03, mix: { spear: 0.66, shield: 0.29, banner: 0.05 }, gen: 0, label: '방패병 출현' },
    { n: 130, rate: 3.1, sp: 1.05, mix: { spear: 0.50, shield: 0.28, cav: 0.18, banner: 0.04 }, gen: 1, label: '기병 돌격' },
    { n: 165, rate: 3.7, sp: 1.08, mix: { spear: 0.44, shield: 0.30, cav: 0.20, banner: 0.06 }, gen: 0, label: '전선 압박' },
    { n: 205, rate: 4.3, sp: 1.10, mix: { spear: 0.40, shield: 0.30, cav: 0.24, banner: 0.06 }, gen: 1, label: '대군 총공세' },
    { n: 250, rate: 4.9, sp: 1.13, mix: { spear: 0.36, shield: 0.30, cav: 0.28, banner: 0.06 }, gen: 2, label: '피의 파도' },
    { n: 300, rate: 5.5, sp: 1.16, mix: { spear: 0.34, shield: 0.28, cav: 0.31, banner: 0.07 }, gen: 2, label: '최후의 공세' },
    { n: 380, rate: 6.3, sp: 1.20, mix: { spear: 0.32, shield: 0.28, cav: 0.32, banner: 0.08 }, gen: 4, label: '통곡의 전선 — 최종 결전' }
  ];
  function waveDef(n) {
    if (n <= FINAL_WAVE) {
      const w = WAVES[n - 1];
      return { n: w.n, rate: w.rate, sp: w.sp, mix: w.mix, gen: w.gen, label: w.label, final: n === FINAL_WAVE, hpMul: 1 };
    }
    const k = n - FINAL_WAVE;
    return { n: 380 + k * 60, rate: 6.3 + k * 0.5, sp: 1.2 + k * 0.03, mix: { spear: 0.30, shield: 0.27, cav: 0.34, banner: 0.09 }, gen: 4 + k, label: '무한 전선 ' + n + '차', final: false, hpMul: 1 + k * 0.08 };
  }

  const params = new URLSearchParams(location.search);
  const isTouch = (window.matchMedia && matchMedia('(pointer: coarse)').matches) || ('ontouchstart' in window);

  // ───────────────────────── renderer / scene ─────────────────────────
  const canvas = $('gl'), ov = $('ov'), ovCtx = ov.getContext('2d');
  let renderer;
  try {
    renderer = new THREE.WebGLRenderer({ canvas: canvas, antialias: !isTouch, powerPreference: 'high-performance' });
  } catch (e) {
    document.body.classList.add('nogl');
    return;
  }
  renderer.setClearColor(0x969384, 1);

  const scene = new THREE.Scene();
  const FOG_COL = new THREE.Color(0x969384);
  const FOG_DARK = new THREE.Color(0x5c4f3d);
  scene.fog = new THREE.Fog(FOG_COL.getHex(), 42, 365);

  const camera = new THREE.PerspectiveCamera(FOV, 1, 0.12, 1400);
  camera.position.set(0, 3, 46);

  // lights
  const hemi = new THREE.HemisphereLight(0xb2ad9b, 0x362e20, 0.95);
  scene.add(hemi);
  const sun = new THREE.DirectionalLight(0xe3cfa4, 0.72);
  sun.position.set(-70, 90, 50);
  scene.add(sun);
  const blastLight = new THREE.PointLight(0xffb060, 0, 160, 1.6);
  blastLight.position.set(0, 20, 0);
  scene.add(blastLight);
  let blastI = 0;

  // sky dome
  const skyMat = new THREE.MeshBasicMaterial({ map: M.texSky(), side: THREE.BackSide, fog: false, depthWrite: false });
  const sky = new THREE.Mesh(new THREE.SphereGeometry(560, 24, 12), skyMat);
  sky.position.set(0, -30, 0);
  sky.renderOrder = -2;
  scene.add(sky);

  // ground
  const ground = new THREE.Mesh(
    new THREE.PlaneGeometry(900, 900),
    new THREE.MeshLambertMaterial({ map: M.texGround() })
  );
  ground.rotation.x = -Math.PI / 2;
  ground.position.set(0, 0, -100);
  scene.add(ground);

  // distant hills (hazy silhouettes)
  const hillMat = new THREE.MeshLambertMaterial({ color: 0x3f463d });
  const hills = [[-240, -352, 190, 25, 9], [10, -398, 230, 30, 10], [235, -350, 200, 23, 8], [-360, -200, 170, 20, 8], [360, -150, 160, 18, 7], [-95, -384, 150, 20, 9], [140, -418, 170, 22, 8]];
  for (const h of hills) {
    const m = new THREE.Mesh(new THREE.ConeGeometry(h[2], h[3], h[4]), hillMat);
    m.position.set(h[0], h[3] / 2 - 2, h[1]);
    m.rotation.y = h[0] * 0.01;
    scene.add(m);
  }

  function polarX(r, th) { return CX + Math.sin(th) * r; }
  function polarZ(r, th) { return CZ - Math.cos(th) * r; }
  function toPolar(x, z) { const dx = x - CX, dz = z - CZ; return { r: Math.hypot(dx, dz), th: Math.atan2(dx, -dz) }; }
  function fromPolar(r, th) { return { x: CX + Math.sin(th) * r, z: CZ - Math.cos(th) * r }; }
  function clampPolar(x, z, rMin, rMax) {
    let p = toPolar(x, z);
    const r = clamp(p.r, rMin, rMax), th = clamp(p.th, -1.52, 1.52);
    return fromPolar(r, th);
  }

  // ───────────────────────── static world props ─────────────────────────
  const dummy = new THREE.Object3D();
  const tmpM = new THREE.Matrix4(), tmpM2 = new THREE.Matrix4();
  let guidonMesh = null;

  // sandbag ring (the defense line)
  (function buildSandbags() {
    const bagGeo = M.geoBag();
    const list = [];
    const rows = [[0.22, 0, 0.72], [0.57, 0.36, 0.72], [0.9, 0.05, 0.74]];
    for (let r = 0; r < rows.length; r++) {
      const [y, off, sp] = rows[r];
      const n = Math.round((3.9 * R_LINE) / sp);
      for (let i = 0; i <= n; i++) {
        const th = -1.95 + (i / n) * 3.9 + (off / R_LINE) * (r % 2 ? 1 : 0);
        if (r === 2 && (i % 3 === 1)) continue; // top row has gaps
        list.push({ th, y: y + rand(-0.02, 0.03), r: R_LINE + rand(-0.12, 0.12) });
      }
    }
    const im = new THREE.InstancedMesh(bagGeo, new THREE.MeshLambertMaterial({ color: 0xffffff }), list.length);
    const col = new THREE.Color();
    for (let i = 0; i < list.length; i++) {
      const b = list[i];
      dummy.position.set(polarX(b.r, b.th), b.y, polarZ(b.r, b.th));
      dummy.rotation.set(rand(-0.06, 0.06), -b.th + rand(-0.14, 0.14), rand(-0.05, 0.05));
      dummy.scale.set(rand(0.92, 1.12), 1, rand(0.92, 1.1));
      dummy.updateMatrix();
      im.setMatrixAt(i, dummy.matrix);
      const v = 0.42 + Math.random() * 0.22;
      col.setRGB(v * 1.02, v * 0.86, v * 0.6);
      im.setColorAt(i, col);
    }
    im.instanceColor.needsUpdate = true;
    im.frustumCulled = false;
    scene.add(im);

    // nest parapet ring around player
    const nest = [];
    for (let i = 0; i < 84; i++) {
      const th = (i / 84) * TAU;
      const front = Math.abs(th > Math.PI ? th - TAU : th) < 0.95; // front = toward field (th≈0)
      const rr = 2.75 + rand(-0.08, 0.08);
      if (front) nest.push({ th, y: 0.14, r: rr - 0.25 });
      else { nest.push({ th, y: 0.14, r: rr }); nest.push({ th: th + 0.04, y: 0.48, r: rr + 0.02 }); }
    }
    const im2 = new THREE.InstancedMesh(bagGeo, new THREE.MeshLambertMaterial({ color: 0xffffff }), nest.length);
    for (let i = 0; i < nest.length; i++) {
      const b = nest[i];
      dummy.position.set(polarX(b.r, b.th), b.y, polarZ(b.r, b.th));
      dummy.rotation.set(rand(-0.05, 0.05), -b.th + rand(-0.12, 0.12), 0);
      dummy.scale.set(rand(0.95, 1.1), 1, rand(0.95, 1.05));
      dummy.updateMatrix();
      im2.setMatrixAt(i, dummy.matrix);
      const v = 0.46 + Math.random() * 0.2;
      col.setRGB(v * 1.02, v * 0.86, v * 0.6);
      im2.setColorAt(i, col);
    }
    im2.instanceColor.needsUpdate = true;
    im2.frustumCulled = false;
    scene.add(im2);

    // nest floor + crates
    const floor = new THREE.Mesh(new THREE.CircleGeometry(2.7, 14), new THREE.MeshLambertMaterial({ color: 0x2b2419 }));
    floor.rotation.x = -Math.PI / 2; floor.position.set(CX, 0.03, CZ); scene.add(floor);
    const crateMat = new THREE.MeshLambertMaterial({ color: 0x4d5335 });
    const c1 = new THREE.Mesh(new THREE.BoxGeometry(0.62, 0.4, 0.42), crateMat); c1.position.set(-1.35, 0.2, CZ + 0.85); c1.rotation.y = 0.4; scene.add(c1);
    const c2 = new THREE.Mesh(new THREE.BoxGeometry(0.62, 0.4, 0.42), crateMat); c2.position.set(-1.15, 0.2, CZ + 1.25); c2.rotation.y = -0.2; scene.add(c2);
    const c3 = new THREE.Mesh(new THREE.BoxGeometry(0.58, 0.36, 0.4), crateMat); c3.position.set(1.45, 0.18, CZ + 1.0); c3.rotation.y = 0.7; scene.add(c3);
    // guidon pole
    const pole = new THREE.Mesh(new THREE.CylinderGeometry(0.03, 0.04, 4.4, 5), new THREE.MeshLambertMaterial({ color: 0x3c352b }));
    pole.position.set(-2.3, 2.2, CZ + 1.7); scene.add(pole);
    guidonMesh = new THREE.Mesh(new THREE.PlaneGeometry(0.95, 0.55), new THREE.MeshLambertMaterial({ color: 0x7d2a20, side: THREE.DoubleSide }));
    guidonMesh.position.set(-2.3 + 0.5, 3.85, CZ + 1.7); guidonMesh.rotation.y = 0.3; scene.add(guidonMesh);
  })();

  // barbed wire belts + hedgehogs + trees
  (function buildObstacles() {
    // wire strands (instanced unit cylinders scaled)
    const wireGeo = M.geoWire();
    const strands = [];
    const belts = [R_WIRE_A, R_WIRE_B];
    for (const belt of belts) {
      const nSeg = 60;
      for (let i = 0; i < nSeg; i++) {
        const th = -1.98 + (i / nSeg) * 3.96;
        for (let k = 0; k < 3; k++) {
          const rx = Math.PI / 2 + (k === 1 ? 0.24 : -0.2) + rand(-0.12, 0.12);
          const ry = Math.PI / 2 - th + rand(-0.1, 0.1) + (k - 1) * 0.06;
          strands.push({ x: polarX(belt, th) + rand(-0.2, 0.2), z: polarZ(belt, th) + rand(-0.2, 0.2), y: rand(0.38, 0.55), rx, ry, sy: 2.6, sxz: 1 });
        }
      }
      for (let i = 0; i < 26; i++) {
        const th = -1.98 + (i / 26) * 3.96;
        strands.push({ x: polarX(belt, th), z: polarZ(belt, th), y: 0.55, rx: rand(-0.08, 0.08), ry: -th, rz: rand(-0.08, 0.08), sy: 1.15, sxz: 3.2 });
      }
    }
    const im = new THREE.InstancedMesh(wireGeo, new THREE.MeshLambertMaterial({ color: 0x2a2722 }), strands.length);
    for (let i = 0; i < strands.length; i++) {
      const s = strands[i];
      dummy.position.set(s.x, s.y, s.z);
      dummy.rotation.set(s.rx, s.ry, s.rz || 0, 'YXZ');
      dummy.scale.set(s.sxz, s.sy, s.sxz);
      dummy.updateMatrix(); im.setMatrixAt(i, dummy.matrix);
      dummy.rotation.order = 'XYZ';
    }
    im.frustumCulled = false; scene.add(im);

    // Czech hedgehogs
    const hedgeGeo = M.geoHedge();
    const hs = [];
    for (let i = 0; i < 22; i++) {
      const th = rand(-1.6, 1.6), r = rand(36, 48);
      const x = polarX(r, th), z = polarZ(r, th);
      for (let k = 0; k < 3; k++) hs.push({ x, z, y: 0.85, rx: [0.5, 1.35, 2.25][k] + rand(-0.15, 0.15), ry: th + k * 1.05 + rand(-0.2, 0.2), rz: [0.42, -0.5, 0.3][k] });
    }
    const hm = new THREE.InstancedMesh(hedgeGeo, new THREE.MeshLambertMaterial({ color: 0x33322e }), hs.length);
    for (let i = 0; i < hs.length; i++) {
      const h = hs[i];
      dummy.rotation.order = 'YXZ';
      dummy.position.set(h.x, h.y, h.z); dummy.rotation.set(h.rx, h.ry, h.rz); dummy.scale.setScalar(1); dummy.updateMatrix();
      hm.setMatrixAt(i, dummy.matrix);
    }
    dummy.rotation.order = 'XYZ';
    hm.frustumCulled = false; scene.add(hm);

    // dead trees
    const treeGeo = M.geoTree();
    const tn = 18;
    const tm = new THREE.InstancedMesh(treeGeo, new THREE.MeshLambertMaterial({ vertexColors: true }), tn);
    for (let i = 0; i < tn; i++) {
      const th = rand(-1.85, 1.85), r = rand(58, 175);
      dummy.position.set(polarX(r, th), 0, polarZ(r, th));
      dummy.rotation.set(rand(-0.05, 0.05), rand(0, 6.28), rand(-0.05, 0.05));
      const sc = rand(0.8, 1.5); dummy.scale.setScalar(sc);
      dummy.updateMatrix(); tm.setMatrixAt(i, dummy.matrix);
    }
    tm.frustumCulled = false; scene.add(tm);
  })();

  // craters, rocks, stakes inside the redoubt (visual clutter / depth cues)
  (function buildDebris() {
    const N1 = 22;
    const craterGeo = new THREE.CircleGeometry(1, 24); craterGeo.rotateX(-Math.PI / 2);
    const rimGeo = new THREE.RingGeometry(0.86, 1.02, 24); rimGeo.rotateX(-Math.PI / 2);
    const cmat = new THREE.MeshLambertMaterial({ color: 0x1a150e, transparent: true, opacity: 0.5, depthWrite: false });
    const rmat = new THREE.MeshLambertMaterial({ color: 0x5c533f, transparent: true, opacity: 0.2, depthWrite: false });
    const cim = new THREE.InstancedMesh(craterGeo, cmat, N1), rim = new THREE.InstancedMesh(rimGeo, rmat, N1);
    for (let i = 0; i < N1; i++) {
      const inner = i < 16;
      const th = rand(-1.8, 1.8), r = inner ? rand(4.5, 23.5) : rand(27, 70);
      const x = polarX(r, th), z = polarZ(r, th), s = inner ? rand(0.45, 1.15) : rand(0.9, 1.6);
      const sz = s * rand(0.65, 0.9);
      dummy.rotation.order = 'XYZ';
      dummy.position.set(x, 0.03, z); dummy.rotation.set(0, rand(0, 6.28), 0); dummy.scale.set(s, 1, sz); dummy.updateMatrix();
      cim.setMatrixAt(i, dummy.matrix);
      dummy.position.y = 0.04; dummy.scale.set(s * 1.02, 1, sz * 1.02); dummy.updateMatrix();
      rim.setMatrixAt(i, dummy.matrix);
    }
    dummy.rotation.order = 'XYZ';
    cim.frustumCulled = false; rim.frustumCulled = false; cim.renderOrder = 1; rim.renderOrder = 1;
    scene.add(cim); scene.add(rim);
    const rockGeo = new THREE.IcosahedronGeometry(0.3, 0);
    const rocks = new THREE.InstancedMesh(rockGeo, new THREE.MeshLambertMaterial({ color: 0x393429 }), 30);
    for (let i = 0; i < 30; i++) {
      const th = rand(-1.9, 1.9), r = i < 18 ? rand(3.6, 23.5) : rand(28, 60);
      dummy.position.set(polarX(r, th), rand(0.04, 0.1), polarZ(r, th));
      dummy.rotation.set(rand(0, 3), rand(0, 3), rand(0, 3));
      const s = rand(0.35, 0.95); dummy.scale.set(s, s * rand(0.6, 1), s);
      dummy.updateMatrix(); rocks.setMatrixAt(i, dummy.matrix);
    }
    rocks.frustumCulled = false; scene.add(rocks);
    const stakeGeo = new THREE.BoxGeometry(0.08, 0.95, 0.08);
    const stakes = new THREE.InstancedMesh(stakeGeo, new THREE.MeshLambertMaterial({ color: 0x33291c }), 16);
    for (let i = 0; i < 16; i++) {
      const th = rand(-1.9, 1.9), r = rand(6, 23);
      dummy.position.set(polarX(r, th), 0.36, polarZ(r, th));
      dummy.rotation.set(rand(-0.4, 0.4), rand(0, 6.28), rand(-0.4, 0.4));
      dummy.scale.set(1, rand(0.7, 1.1), 1); dummy.updateMatrix(); stakes.setMatrixAt(i, dummy.matrix);
    }
    stakes.frustumCulled = false; scene.add(stakes);
  })();

  // farmhouse & tank wreck (with smoke emitters)
  const smokeEmitters = [];
  (function buildLandmarks() {
    const house = new THREE.Mesh(M.geoHouse(), new THREE.MeshLambertMaterial({ vertexColors: true }));
    const hp = fromPolar(118, 0.62);
    house.position.set(hp.x, 0, hp.z); house.rotation.y = Math.PI - 0.62 + 0.25; house.scale.setScalar(1.45);
    scene.add(house);
    smokeEmitters.push({ x: hp.x - 4, y: 8.5, z: hp.z, t: 0, rate: 0.13, s: 3.0, life: 5.5 });
    const wreck = new THREE.Mesh(M.geoWreck(), new THREE.MeshLambertMaterial({ vertexColors: true }));
    const wp = fromPolar(64, -0.42);
    wreck.position.set(wp.x, 0, wp.z); wreck.rotation.y = 0.9;
    scene.add(wreck);
    smokeEmitters.push({ x: wp.x, y: 2.4, z: wp.z, t: 0.05, rate: 0.22, s: 1.8, life: 4.5 });
  })();

  // ───────────────────────── unit instanced meshes ─────────────────────────
  const units = {};
  const unitIM = {};
  const unitGeo = {};
  (function buildUnitIMs() {
    const col = new THREE.Color();
    for (const ty of TYPE_KEYS) {
      const geo = M.geoUnit(ty);
      const mat = new THREE.MeshLambertMaterial({ vertexColors: true });
      const im = new THREE.InstancedMesh(geo, mat, TYPES[ty].cap);
      im.frustumCulled = false; im.count = 0;
      for (let i = 0; i < TYPES[ty].cap; i++) {
        const v = 0.8 + Math.random() * 0.24;
        col.setRGB(v, v, v * 0.96);
        im.setColorAt(i, col);
      }
      im.instanceColor.needsUpdate = true;
      scene.add(im);
      unitIM[ty] = im; unitGeo[ty] = geo; units[ty] = [];
    }
  })();
  const flagIM = new THREE.InstancedMesh(
    new THREE.PlaneGeometry(1.15, 0.95),
    new THREE.MeshLambertMaterial({ map: M.texFlag('漢'), side: THREE.DoubleSide }),
    TYPES.banner.cap
  );
  flagIM.frustumCulled = false; flagIM.count = 0;
  scene.add(flagIM);
  const flagOff = new THREE.Object3D(); flagOff.position.set(1.02, 3.2, 0.08);
  const flagUnit = new THREE.Object3D();

  // ───────────────────────── MG model ─────────────────────────
  const mg = M.buildMG();
  const gunPivot = new THREE.Group();
  const GUN_X = 0.14, GUN_Y = 1.24, GUN_DZ = -0.52;
  gunPivot.position.set(GUN_X, GUN_Y, CZ + GUN_DZ);
  gunPivot.add(mg.group);
  scene.add(gunPivot);

  // ───────────────────────── FX pools ─────────────────────────
  const softTex = M.texSoft(), smokeTex = M.texSmoke(), flashTex = M.texFlash(), fireTex = M.texFire();
  const smokeP = new M.PPool(scene, 1400, false, softTex);
  const fireP = new M.PPool(scene, 900, true, fireTex);
  const flashS = new M.SpritePool(scene, flashTex, 18, true, 10);
  const fireS = new M.SpritePool(scene, fireTex, 44, true, 9);
  const smokeS = new M.SpritePool(scene, smokeTex, 72, false, 8);
  const tracers = new M.TracerPool(scene, 48);
  const rings = new M.RingPool(scene, 14);
  const casings = new M.CasingPool(scene, 16);

  // bombs pool
  const bombs = [];
  (function buildBombs() {
    const geo = new THREE.CylinderGeometry(0.2, 0.25, 1.5, 6);
    const mat = new THREE.MeshLambertMaterial({ color: 0x1b1c19 });
    for (let i = 0; i < 72; i++) {
      const m = new THREE.Mesh(geo, mat); m.visible = false; scene.add(m);
      bombs.push({ m, on: false, x: 0, z: 0, y0: 70, t: 0, fallT: 3.9, kind: 'bomb' });
    }
  })();
  function releaseBomb(x, z, y0, fallT, kind) {
    let b = bombs.find(q => !q.on);
    if (!b) b = bombs[(Math.random() * bombs.length) | 0];
    b.on = true; b.x = x; b.z = z; b.y0 = y0; b.t = 0; b.fallT = fallT; b.kind = kind;
    b.m.visible = true; b.m.position.set(x, y0, z);
  }

  // targeting ring on the ground (command view)
  const targetRing = new THREE.Mesh(
    new THREE.RingGeometry(0.86, 1.0, 48),
    new THREE.MeshBasicMaterial({ color: 0xffb84a, transparent: true, opacity: 0.85, depthWrite: false, side: THREE.DoubleSide, fog: false, blending: THREE.AdditiveBlending })
  );
  targetRing.rotation.x = -Math.PI / 2; targetRing.visible = false; targetRing.renderOrder = 11;
  scene.add(targetRing);
  const targetRing2 = new THREE.Mesh(
    new THREE.RingGeometry(0.965, 1.0, 48),
    new THREE.MeshBasicMaterial({ color: 0xffb84a, transparent: true, opacity: 0.5, depthWrite: false, side: THREE.DoubleSide, fog: false })
  );
  targetRing2.rotation.x = -Math.PI / 2; targetRing2.visible = false; targetRing2.renderOrder = 11;
  scene.add(targetRing2);

  // ───────────────────────── game state ─────────────────────────
  let state = 'title';          // title | playing | paused | victory | gameover
  let mode = 'fp';              // fp | cmd
  let infinite = false;
  let wsTime = 0, lastNow = performance.now();
  let activeAlive = 0, spawnSeq = 0;

  const game = {
    wave: 0, waveActive: false, queue: [], spawnT: 0, waveKills: 0, waveTotal: 0,
    waveRate: 2, waveSp: 1, hpMul: 1, waveFinal: false, interT: 0, interNext: 1,
    defense: 100, points: 80, gauge: 0, nukeUnlocked: false, nukeUsed: false,
    kills: 0, score: 0, time: 0, shots: 0, hits: 0, carpetT: 0, cdCarpet: 0,
    heat: 0, ammo: AMMO_MAX, overheated: false, reloading: false, reloadT: 0,
    firing: false, fireAcc: 0, armed: null
  };
  const aim = { yaw: 0, pitch: 0.0, tyaw: 0, tpitch: 0.0 };
  let recoilP = 0, recoilY = 0, gunKick = 0, trauma = 0;
  let shakeP = 0, shakeY = 0, shakeR = 0, shakePx = 0;
  let sceneDark = 0, sceneDarkT = 0, hemiFlash = 0, ashT = 0;
  const nuke = { active: false, t: 0, phase: 0, gx: 0, gz: 0, dropped: false };
  const tanks = [];
  let planes = [];
  const pending = [];
  const cmd = { px: 0, pz: -6, zoom: 1, hover: null, touched: false };
  const cam = { toPos: new THREE.Vector3(), toQuat: new THREE.Quaternion(), fromPos: new THREE.Vector3(), fromQuat: new THREE.Quaternion(), mixT: 1, mixDur: 0.001 };
  const raycaster = new THREE.Raycaster(), ndc = new THREE.Vector2();
  const skyTint = new THREE.Color();
  const tmpV = new THREE.Vector3(), tmpE = new THREE.Euler(0, 0, 0, 'YXZ'), tmpM3 = new THREE.Matrix4();
  const muzzleWorld = new THREE.Vector3();
  const UP = new THREE.Vector3(0, 1, 0);

  // quality
  const QCFG = [{ dpr: 2.0, cap: 620 }, { dpr: 1.5, cap: 500 }, { dpr: 1.15, cap: 380 }, { dpr: 0.85, cap: 260 }];
  let qLevel = isTouch ? 1 : 0, qMin = isTouch ? 1 : 0, qLocked = false, activeCap = QCFG[qLevel].cap;
  if (params.get('lockq') != null) { qLevel = clamp(parseInt(params.get('lockq'), 10) || 0, 0, 3); qLocked = true; }

  let fpsAvg = 60, fpsAcc = 0, fpsN = 0, fpsWin = 0, lowStreak = 0, highStreak = 0;

  // ───────────────────────── DOM refs ─────────────────────────
  const el = {
    hud: $('hud'), title: $('title'), modal: $('modal'), reticle: $('reticle'),
    wave: $('h-wave'), left: $('h-left'), def: $('h-def'), defN: $('h-def-n'),
    points: $('h-points'), nukeB: $('h-nuke'), nukeN: $('h-nuke-n'),
    heat: $('h-heat'), ammo: $('h-ammo'), gunStat: $('h-gun-status'),
    cArt: $('c-art'), cTank: $('c-tank'), cCarpet: $('c-carpet'), cNuke: $('c-nuke'),
    toast: $('hud-toast'), msg: $('hud-msg'), msgTitle: $('msg-title'), msgSub: $('msg-sub'),
    cmdHint: $('cmd-hint'), cmdZoom: $('cmd-zoom'),
    btnFire: $('btn-fire'), btnView: $('btn-view'), btnViewTx: $('btn-view-tx'),
    btnSound: $('btn-sound'), btnPause: $('btn-pause'), tSound: $('t-sound'),
    btnStart: $('btn-start'), btnHowto: $('btn-howto'), howto: $('howto'), tBest: $('t-best'),
    mTitle: $('m-title'), mSub: $('m-sub'), mStats: $('m-stats'), mBtns: $('m-btns'),
    fxFlash: $('fx-flash')
  };
  const supBtns = Array.prototype.slice.call(document.querySelectorAll('.sup'));

  // ───────────────────────── sound / storage ─────────────────────────
  let ambientStarted = false, soundReady = false;
  let wantMuted = false;
  try { wantMuted = localStorage.getItem('war1944_muted') === '1'; } catch (e) {}
  function ensureAudio() {
    if (!soundReady) {
      if (A.init()) { A.setMuted(wantMuted); soundReady = true; }
    }
    if (soundReady) { A.resume(); if (!ambientStarted) { A.startAmbient(); ambientStarted = true; } }
    updateSoundIcons();
  }
  function toggleSound() {
    ensureAudio();
    wantMuted = !wantMuted;
    A.setMuted(wantMuted);
    try { localStorage.setItem('war1944_muted', wantMuted ? '1' : '0'); } catch (e) {}
    updateSoundIcons();
  }
  function updateSoundIcons() {
    const ic = wantMuted ? '🔇' : '🔊';
    el.btnSound.textContent = ic; el.tSound.textContent = ic;
  }
  function readBest() {
    let s = 0, w = 0;
    try { s = parseInt(localStorage.getItem('war1944_best_score') || '0', 10) || 0; w = parseInt(localStorage.getItem('war1944_best_wave') || '0', 10) || 0; } catch (e) {}
    return { score: s, wave: w };
  }
  function saveBest() {
    const b = readBest();
    if (game.score > b.score) {
      try {
        localStorage.setItem('war1944_best_score', String(Math.floor(game.score)));
        localStorage.setItem('war1944_best_wave', String(game.wave));
      } catch (e) {}
    }
    updateTitleBest();
  }
  function updateTitleBest() {
    const b = readBest();
    el.tBest.textContent = b.score > 0 ? ('최고 기록 · 제' + b.wave + '웨이브 · ' + b.score.toLocaleString() + '점') : '최고 기록 없음';
  }

  // ───────────────────────── toast / banner / modal ─────────────────────────
  let toastTO = 0, bannerTO = 0, retHitTO = 0;
  function toast(msg) {
    el.toast.textContent = msg;
    el.toast.classList.remove('show');
    void el.toast.offsetWidth;
    el.toast.classList.add('show');
    clearTimeout(toastTO); toastTO = setTimeout(() => el.toast.classList.remove('show'), 2800);
  }
  function banner(title, sub, tone) {
    el.msgTitle.textContent = title; el.msgSub.textContent = sub || '';
    el.msg.className = 'show ' + (tone || '');
    clearTimeout(bannerTO);
    bannerTO = setTimeout(() => { el.msg.className = ''; }, 2800);
  }
  function showModal(o) {
    el.mTitle.textContent = o.title; el.mSub.textContent = o.sub || '';
    el.mStats.innerHTML = '';
    (o.stats || []).forEach((row) => {
      const d = document.createElement('div'); d.className = 'ms';
      const s = document.createElement('span'); s.textContent = row[0];
      const b = document.createElement('b'); b.textContent = row[1];
      d.appendChild(s); d.appendChild(b); el.mStats.appendChild(d);
    });
    el.mBtns.innerHTML = '';
    (o.buttons || []).forEach((b) => {
      const btn = document.createElement('button'); btn.textContent = b.label;
      if (b.cls) btn.className = b.cls;
      btn.addEventListener('click', (ev) => { ev.preventDefault(); btn.blur(); A.click(); b.fn(); });
      el.mBtns.appendChild(btn);
    });
    el.modal.classList.remove('hidden');
  }
  function hideModal() { el.modal.classList.add('hidden'); }
  function fmtTime(s) { const m = Math.floor(s / 60), ss = Math.floor(s % 60); return m + ':' + (ss < 10 ? '0' : '') + ss; }

  // ───────────────────────── units ─────────────────────────
  function writeMat(im, i, x, y, z, rot, rx, sc) {
    const arr = im.instanceMatrix.array, o = i * 16;
    const cy = Math.cos(rot), sy = Math.sin(rot), cx = Math.cos(rx), sx = Math.sin(rx);
    arr[o] = cy * sc; arr[o + 1] = 0; arr[o + 2] = -sy * sc; arr[o + 3] = 0;
    arr[o + 4] = sy * sx * sc; arr[o + 5] = cx * sc; arr[o + 6] = cy * sx * sc; arr[o + 7] = 0;
    arr[o + 8] = sy * cx * sc; arr[o + 9] = -sx * sc; arr[o + 10] = cy * cx * sc; arr[o + 11] = 0;
    arr[o + 12] = x; arr[o + 13] = y; arr[o + 14] = z; arr[o + 15] = 1;
  }

  function makeUnit(type, thIn, rIn) {
    const T = TYPES[type], list = units[type];
    if (list.length >= T.cap) {
      let idx = -1;
      for (let i = 0; i < list.length; i++) if (list[i].st === 2) { idx = i; break; }
      if (idx < 0) return false;
      list[idx] = list[list.length - 1]; list.pop();
    }
    let th;
    if (thIn != null) th = thIn;
    else {
      const sector = (spawnSeq++) % 3;
      th = (sector - 1) * 1.0 + rand(-0.46, 0.46);
      th = clamp(th, -1.5, 1.5);
    }
    const r = rIn != null ? rIn : rand(SPAWN_R0, SPAWN_R1);
    const hp = T.hp * game.hpMul;
    const u = {
      ty: type, st: 0, th: th, thV: th, r: r,
      rStop: type === 'general' ? R_ATTACK + 0.7 : R_ATTACK + rand(0, 1.9),
      sp: T.sp * game.waveSp * rand(0.9, 1.1),
      sc: T.sc * ((type === 'cav' || type === 'general') ? 1 : rand(0.93, 1.07)),
      hp: hp, max: hp, ph: Math.random() * 6.28, wob: T.wob,
      rot: Math.PI - th, side: Math.random() < 0.5 ? -1 : 1, deadT: 0,
      x: 0, z: 0, cy: T.cy, rad: T.rad, dmg: T.dmg,
      rx: 0, yy: 0, yaw: 0, sway: 0
    };
    u.x = CX + Math.sin(th) * r; u.z = CZ - Math.cos(th) * r;
    list.push(u);
    return true;
  }

  function killUnit(u, ty, cause, kx, kz) {
    if (u.st === 2) return;
    u.st = 2; u.deadT = 0;
    if (cause === 'nuke') { u.deadT = 2.0; u.side = Math.random() < 0.5 ? -1 : 1; }
    else if (cause === 'crush') { u.deadT = 0.8; u.side = 1; }
    else {
      // fall in the direction of the blast / bullet
      if (kx != null && kz != null) {
        const fx = -Math.sin(u.thV), fz = Math.cos(u.thV);
        u.side = (kx * fx + kz * fz) > 0 ? 1 : -1;
      } else u.side = Math.random() < 0.5 ? -1 : 1;
    }
    if (state === 'title') return;
    const T = TYPES[ty];
    game.kills++; game.waveKills++;
    game.score += T.pts; game.points += T.pts;
    addGauge(T.gauge);
    if (ty === 'general') {
      toast('고대 장수 격파! +' + T.pts + '점');
      fxExplosion(u.x, u.z, 'arty');
    }
  }

  function addGauge(g) {
    if (game.nukeUnlocked || game.nukeUsed) return;
    game.gauge = Math.min(100, game.gauge + g);
    if (game.gauge >= 100) unlockNuke();
  }
  function unlockNuke() {
    if (game.nukeUnlocked) return;
    game.nukeUnlocked = true; game.gauge = 100;
    toast('☢ 핵폭격 승인 — 핵 게이지 100%');
    A.click();
  }

  function hurtUnit(u, ty, dmg, dx, dz, hx, hy, hz) {
    if (u.st === 2) return;
    u.hp -= dmg;
    // impact puff
    smokeP.spawn({ x: hx + rand(-0.15, 0.15), y: hy + rand(-0.3, 0.3), z: hz + rand(-0.15, 0.15), vx: rand(-1.4, 1.4) - dx * 3, vy: rand(0.4, 1.8), vz: rand(-1.4, 1.4) - dz * 3, life: rand(0.32, 0.62), s0: 0.4, s1: 1.7, c0: [0.55, 0.5, 0.42], c1: [0.5, 0.46, 0.38], a0: 0.55, grav: -0.3, drag: 0.9 });
    fireP.spawn({ x: hx, y: hy, z: hz, vx: rand(-2, 2), vy: rand(0, 2.4), vz: rand(-2, 2), life: 0.15, s0: 0.34, s1: 0.08, c0: [1, 0.86, 0.5], c1: [1, 0.4, 0.1], a0: 1 });
    if (u.hp <= 0) killUnit(u, ty, 'mg', dx, dz);
  }

  function raycastUnits(ox, oy, oz, dx, dy, dz, maxT) {
    // vertical-cylinder hit test: horizontal ray-line vs unit circle + height band
    const hl = Math.hypot(dx, dz) || 1e-6;
    const hx = dx / hl, hz = dz / hl, slope = dy / hl;
    let best = null, bestT = maxT;
    for (let t = 0; t < TYPE_KEYS.length; t++) {
      const ty = TYPE_KEYS[t], list = units[ty], hitH = TYPES[ty].hitH;
      for (let i = 0; i < list.length; i++) {
        const u = list[i]; if (u.st === 2) continue;
        const rx = u.x - ox, rz = u.z - oz;
        const tt = rx * hx + rz * hz;
        if (tt <= 1 || tt >= bestT) continue;
        const perp2 = rx * rx + rz * rz - tt * tt;
        const rr = u.rad * u.sc + tt * 0.0032;
        if (perp2 > rr * rr) continue;
        const y = oy + slope * tt;
        if (y < 0.04 || y > hitH * u.sc) continue;
        bestT = tt; best = { u: u, ty: ty, t: tt };
      }
    }
    return best;
  }

  function countAlive() {
    let n = 0;
    for (let t = 0; t < TYPE_KEYS.length; t++) {
      const l = units[TYPE_KEYS[t]];
      for (let i = 0; i < l.length; i++) if (l[i].st !== 2) n++;
    }
    return n;
  }

  function updateUnits(dt) {
    let alive = 0, drain = 0;
    const playing = state === 'playing';
    for (let t = 0; t < TYPE_KEYS.length; t++) {
      const ty = TYPE_KEYS[t], list = units[ty], im = unitIM[ty];
      let wi = 0;
      for (let i = 0; i < list.length; i++) {
        const u = list[i];
        if (u.st === 2) {
          u.deadT += dt;
          if (state === 'title' && u.deadT > 2.2) { // recycle demo units
            list[i] = list[list.length - 1]; list.pop(); i--; continue;
          }
          const k = Math.min(1, u.deadT / 0.42), e = 1 - (1 - k) * (1 - k);
          const rx = u.side * e * 1.5;
          const yy = Math.sin(e * 1.5) * 0.24 * (ty === 'cav' ? 1.2 : 1);
          let sc = u.sc * (u.deadT > 6.3 ? Math.max(0, 1 - (u.deadT - 6.3) / 1.1) : 1);
          if (u.deadT > 6.3 && sc <= 0) {
            list[i] = list[list.length - 1]; list.pop(); i--; continue;
          }
          writeMat(im, i, u.x, yy, u.z, u.rot, rx, sc);
          if (ty === 'banner') writeFlag(u, i, rx, yy);
          continue;
        }
        alive++;
        // advance (polar, toward the line)
        if (u.r > u.rStop) {
          let sp = u.sp;
          if (u.r > R_WIRE_A - 0.4 && u.r < R_WIRE_B + 0.4) sp *= (ty === 'cav' ? 0.48 : 0.26);
          u.r -= sp * dt;
          if (u.r <= u.rStop) { u.r = u.rStop; if (u.st === 0) { u.st = 1; u.ph = 0; } }
        } else if (u.st === 0) { u.st = 1; }

        if (u.st === 1) {
          if (playing && !nuke.active) drain += u.dmg;
        }
        // animation
        const moving = u.r > u.rStop;
        u.ph += dt * (u.st === 1 ? 8.5 : u.sp * 2.35);
        let rx, yy;
        if (u.st === 1) {
          rx = -0.07 + Math.sin(u.ph * 1.9) * 0.16; yy = Math.abs(Math.sin(u.ph)) * 0.02;
        } else {
          yy = Math.abs(Math.sin(u.ph)) * (ty === 'cav' ? 0.1 : 0.048);
          rx = (ty === 'cav' ? Math.sin(u.ph * 1.6) * 0.09 : Math.sin(u.ph) * 0.045) - 0.04;
        }
        u.thV = u.th + (u.wob ? Math.sin(wsTime * 1.4 + u.ph * 0.6) * u.wob : 0);
        u.x = CX + Math.sin(u.thV) * u.r; u.z = CZ - Math.cos(u.thV) * u.r;
        u.rot = Math.PI - u.thV;
        u.rx = rx;
        writeMat(im, i, u.x, yy, u.z, u.rot, rx, u.sc);
        if (ty === 'banner') writeFlag(u, i, rx, yy);
      }
      im.count = list.length;
      im.instanceMatrix.needsUpdate = true;
      if (ty === 'banner') { flagIM.count = list.length; flagIM.instanceMatrix.needsUpdate = true; }
    }
    activeAlive = alive;
    return drain;
  }

  function writeFlag(u, i, rx, yy) {
    flagUnit.position.set(u.x, yy, u.z);
    flagUnit.rotation.set(rx, u.rot, 0, 'YXZ');
    flagUnit.scale.setScalar(u.sc);
    flagUnit.updateMatrix();
    flagOff.rotation.y = Math.sin(wsTime * 2.3 + u.ph) * 0.24;
    flagOff.updateMatrix();
    tmpM.multiplyMatrices(flagUnit.matrix, flagOff.matrix);
    flagIM.setMatrixAt(i, tmpM);
  }

  // ───────────────────────── explosions / FX ─────────────────────────
  function fxExplosion(x, z, cause) {
    const K = cause === 'bomb' ? 1.35 : cause === 'tank' ? 0.82 : 1.0;
    const R = cause === 'bomb' ? 8.5 : cause === 'tank' ? 5.5 : 6;
    flashS.spawn({ x: x, y: 1.6, z: z, s0: R * 0.9, s1: R * 3.3, c0: 0xfff3c8, c1: 0xff8a2a, dur: 0.3, a0: 1 });
    const nf = Math.round(15 * K);
    for (let i = 0; i < nf; i++) {
      const a = Math.random() * TAU, sp = rand(1.5, 8) * K;
      fireP.spawn({ x: x + rand(-1, 1), y: rand(0.4, 1.6), z: z + rand(-1, 1), vx: Math.cos(a) * sp, vy: rand(2.5, 10) * K, vz: Math.sin(a) * sp, life: rand(0.35, 0.85), s0: rand(1.3, 2.4), s1: rand(3.5, 5.5), c0: [1, 0.8, 0.35], c1: [0.85, 0.12, 0.02], a0: 0.9, grav: 3.5, drag: 0.93 });
    }
    const ns = Math.round(16 * K);
    for (let i = 0; i < ns; i++) {
      const a = Math.random() * TAU, sp = rand(1, 5.5) * K;
      smokeP.spawn({ x: x + Math.cos(a) * rand(0, 2.2), y: rand(0.6, 2.4), z: z + Math.sin(a) * rand(0, 2.2), vx: Math.cos(a) * sp, vy: rand(1.5, 4.6) * K, vz: Math.sin(a) * sp, life: rand(1.8, 3.6), s0: rand(2.2, 3.4), s1: rand(7, 10) * K, c0: [0.24, 0.22, 0.19], c1: [0.36, 0.34, 0.3], a0: 0.62, grav: -0.35, drag: 0.955, fin: 1 });
    }
    for (let i = 0; i < 8; i++) {
      const a = Math.random() * TAU, sp = rand(2, 6);
      smokeP.spawn({ x: x, y: 0.4, z: z, vx: Math.cos(a) * sp, vy: rand(0.3, 1.4), vz: Math.sin(a) * sp, life: rand(1.0, 2.0), s0: 1.8, s1: 5.2, c0: [0.56, 0.5, 0.38], c1: [0.5, 0.46, 0.36], a0: 0.42, grav: 0, drag: 0.94, fin: 1 });
    }
    for (let i = 0; i < 10; i++) {
      const a = Math.random() * TAU, sp = rand(5, 16);
      fireP.spawn({ x: x, y: 1.0, z: z, vx: Math.cos(a) * sp, vy: rand(2, 9), vz: Math.sin(a) * sp, life: rand(0.3, 0.65), s0: 0.35, s1: 0.1, c0: [1, 0.9, 0.5], c1: [1, 0.35, 0.05], a0: 1, grav: 12, drag: 0.99 });
    }
    rings.spawn(x, z, R * 0.4, R * 2.7, 0.46, 0xffb45a, 0.85, true, 0.2);
    blastLight.position.set(x, 4, z);
    blastI = Math.max(blastI, cause === 'bomb' ? 10 : 6.5);
    const d = Math.hypot(x - camera.position.x, z - camera.position.z) + (mode === 'cmd' ? 40 : 0);
    trauma = Math.min(1, trauma + clamp(1 - d / 130, 0, 1) * (cause === 'bomb' ? 0.32 : 0.24));
    A.explode(cause, clamp(1.15 - d / 190, 0.12, 1));
  }

  function blastAt(x, z, killR, hurtR, dmg, cause) {
    for (let t = 0; t < TYPE_KEYS.length; t++) {
      const ty = TYPE_KEYS[t], list = units[ty];
      for (let i = 0; i < list.length; i++) {
        const u = list[i]; if (u.st === 2) continue;
        const dx = u.x - x, dz = u.z - z, d2 = dx * dx + dz * dz;
        const kr = killR + u.rad * 0.6;
        if (d2 < kr * kr) { killUnit(u, ty, cause, dx, dz); continue; }
        const hr = hurtR + u.rad;
        if (d2 < hr * hr) {
          u.hp -= dmg;
          u.r = Math.min(SPAWN_R0, u.r + 1.1); u.st = 0;
          if (u.hp <= 0) killUnit(u, ty, cause, dx, dz);
        }
      }
    }
    fxExplosion(x, z, cause);
  }

  // ───────────────────────── MG ─────────────────────────
  function startReload(manual) {
    if (game.reloading || nuke.active || state !== 'playing') return;
    if (manual && game.ammo >= AMMO_MAX) return;
    game.reloading = true; game.reloadT = 2.1;
    A.reload();
    toast('탄띠 교체 중… (2.1초)');
  }

  function shootOnce() {
    game.ammo--; game.shots++;
    camera.getWorldDirection(tmpV);
    const fwdX = tmpV.x, fwdY = tmpV.y, fwdZ = tmpV.z;
    // right = Ry(yaw)·(1,0,0), up = right × forward
    const rx = Math.cos(aim.yaw), rz = -Math.sin(aim.yaw);
    const upx = -rz * fwdY, upy = rz * fwdX - rx * fwdZ, upz = rx * fwdY;
    // normalize up (right is unit, forward unit → cross is unit)
    const sy = (Math.random() - 0.5) * 0.0078, sp = (Math.random() - 0.5) * 0.0068;

    mg.muzzle.getWorldPosition(muzzleWorld);
    const ox = muzzleWorld.x, oy = muzzleWorld.y, oz = muzzleWorld.z;
    const cp = camera.position;
    // converge at aim point 46m ahead of camera
    let dx = cp.x + fwdX * 46 - ox, dy = cp.y + fwdY * 46 - oy, dz = cp.z + fwdZ * 46 - oz;
    let l = Math.hypot(dx, dy, dz) || 1; dx /= l; dy /= l; dz /= l;
    // spread
    dx += fwdX * 0 + rx * sy + upx * sp; dy += upy * sp; dz += rz * sy + upz * sp;
    l = Math.hypot(dx, dy, dz) || 1; dx /= l; dy /= l; dz /= l;

    const hit = raycastUnits(ox, oy, oz, dx, dy, dz, 290);
    let tEnd = 190;
    if (hit) {
      tEnd = hit.t; game.hits++;
      hurtUnit(hit.u, hit.ty, MG_DMG, dx, dz, ox + dx * tEnd, oy + dy * tEnd, oz + dz * tEnd);
      const ret = el.reticle; ret.classList.remove('hit'); void ret.offsetWidth; ret.classList.add('hit');
      clearTimeout(retHitTO); retHitTO = setTimeout(() => ret.classList.remove('hit'), 150);
    } else if (dy < -0.005) {
      tEnd = Math.min(tEnd, (oy - 0.05) / -dy);
    }
    tracers.fire(ox, oy, oz, ox + dx * tEnd, oy + dy * tEnd, oz + dz * tEnd, 330, 12, 0.085);
    flashS.spawn({ x: ox + dx * 0.25, y: oy + dy * 0.25, z: oz + dz * 0.25, s0: rand(0.65, 1.0), s1: rand(0.85, 1.25), c0: 0xffe6a0, c1: 0xff9a2a, dur: 0.055, a0: 1 });

    recoilP += 0.0012 + Math.random() * 0.0005; recoilY += (Math.random() - 0.5) * 0.0034;
    gunKick = 1;
    casings.spawn(ox + rx * 0.12, oy + 0.02, oz + 0.25, rx * rand(1.8, 2.8) + rand(-0.4, 0.4), rand(1.4, 2.4), rz * rand(1.8, 2.8) + rand(-0.3, 0.3));
    game.heat += 1.55;
    if (game.heat > 100) game.heat = 100;
    A.shot();
  }

  function updateMG(dt) {
    if (state !== 'playing') return;
    if (game.reloading) {
      game.reloadT -= dt;
      if (game.reloadT <= 0) { game.reloading = false; game.ammo = AMMO_MAX; A.click(); }
    }
    const canFire = mode === 'fp' && game.firing && !nuke.active && !game.reloading && !game.overheated && game.ammo > 0;
    if (canFire) {
      game.fireAcc += dt * MG_RATE;
      let guard = 0;
      while (game.fireAcc >= 1 && guard++ < 4) {
        game.fireAcc -= 1;
        if (game.ammo <= 0 || game.overheated || game.reloading) break;
        shootOnce();
        if (game.heat >= 100) { game.overheated = true; A.overheat(); toast('총열 과열! — 냉각 대기'); break; }
      }
    } else {
      game.fireAcc = 0;
    }
    if (!canFire) {
      game.heat = Math.max(0, game.heat - (game.overheated ? 26 : 22) * dt);
      if (game.overheated && game.heat <= 28) { game.overheated = false; toast('총열 냉각 완료 — 사격 재개'); }
    }
    if (game.ammo <= 0 && !game.reloading && !nuke.active) startReload();
  }

  // ───────────────────────── support fire ─────────────────────────
  function schedule(delay, fn) { pending.push({ t: game.time + delay, fn: fn }); }
  function updatePending() {
    for (let i = 0; i < pending.length; i++) {
      if (game.time >= pending[i].t) { const f = pending[i].fn; pending.splice(i, 1); i--; f(); }
    }
  }

  function groundFromAim() {
    camera.getWorldDirection(tmpV);
    const cp = camera.position;
    let x, z;
    if (tmpV.y < -0.02) { const t = -cp.y / tmpV.y; x = cp.x + tmpV.x * t; z = cp.z + tmpV.z * t; }
    else { x = cp.x + tmpV.x * 210; z = cp.z + tmpV.z * 210; }
    return clampPolar(x, z, 30, 200);
  }

  function fireBarrage(tx, tz) {
    for (let i = 0; i < 7; i++) {
      const a = Math.random() * TAU, rr = Math.sqrt(Math.random()) * 9;
      const x = tx + Math.cos(a) * rr, z = tz + Math.sin(a) * rr;
      const delay = 0.45 + i * 0.2 + rand(0, 0.12);
      schedule(Math.max(0.05, delay - 0.72), () => A.whistle());
      schedule(delay, () => { if (state === 'playing') blastAt(x, z, 5.6, 9.6, 60, 'arty'); });
    }
  }

  function callCarpet(th) {
    const defs = [
      { lat: 0, lag: 0, dropR0: 170, dropSp: 6.6, alt: 72 },
      { lat: -9, lag: 16, dropR0: 162, dropSp: 13.5, alt: 76 },
      { lat: 9, lag: 30, dropR0: 154, dropSp: 13.5, alt: 77 }
    ];
    for (const d of defs) {
      const g = M.buildPlane();
      scene.add(g);
      const sp = 52;
      const r0 = 242 + d.lag, r1 = 6 + d.lag;
      planes.push({ g: g, th: th, lat: d.lat, r: r0, r0: r0, r1: r1, alt: d.alt, dur: (r0 - r1) / sp, t: 0, kind: 'carpet', dropR0: d.dropR0, dropR1: 36, nextDrop: d.dropR0, dropSp: d.dropSp });
    }
    game.carpetT = 13;
    A.planePass(4.6, 0.55);
    schedule(1.2, () => A.planePass(3.8, 0.42));
  }

  function spawnTank(th, rT) {
    const tk = M.buildTank();
    scene.add(tk.group);
    const t = { th: th, r: 27.5, rT: rT, hp: 240, life: 55, fireT: 1.8, moving: true, tk: tk, smokeT: 0, tYaw: 0, tyaw: 0, hasT: false, tx: 0, tz: 0 };
    const p = fromPolar(t.r, th);
    tk.group.position.set(p.x, 0, p.z);
    tk.group.rotation.y = -th;
    tanks.push(t);
  }

  function trySupport(kind, tx, tz) {
    if (state !== 'playing' || nuke.active) return false;
    if (kind === 'nuke') {
      if (!game.nukeUnlocked) { toast('핵폭격 미승인 — 핵 게이지 100% 또는 최종 웨이브에서 해금'); return false; }
      if (game.nukeUsed) { toast('핵폭탄은 이미 투하되었습니다'); return false; }
      const p = clampPolar(tx, tz, 44, 210);
      startNuke(p.x, p.z);
      return true;
    }
    const S = SUPS[kind];
    if (game.points < S.cost) {
      toast(S.name + ' — 지원 포인트 부족 (필요 ' + S.cost + 'p · 보유 ' + Math.floor(game.points) + 'p)');
      A.click(); return false;
    }
    if (kind === 'tank') {
      if (tanks.length >= 2) { toast('전차는 최대 2대까지 지원 가능합니다'); A.click(); return false; }
      game.points -= S.cost;
      const pl = toPolar(tx, tz);
      const th = clamp(pl.th, -1.5, 1.5), rT = clamp(pl.r, 38, 130);
      spawnTank(th, rT);
      toast('아군 전차 투입 — ' + Math.round(rT - 26) + 'm 전방까지 진격');
      A.click(); return true;
    }
    if (kind === 'carpet') {
      if (game.carpetT > 0) { toast('융단폭격 재정비 중 (' + Math.ceil(game.carpetT) + '초)'); A.click(); return false; }
      game.points -= S.cost;
      const th = clamp(toPolar(tx, tz).th, -1.52, 1.52);
      callCarpet(th);
      toast('B-29 폭격 편대 출격 — 융단폭격 개시!');
      A.click(); return true;
    }
    if (kind === 'art') {
      game.points -= S.cost;
      const p = clampPolar(tx, tz, 28, 200);
      fireBarrage(p.x, p.z);
      toast('포격 요청 — 탄착까지 1초 · 좌표 확인');
      A.click(); return true;
    }
    return false;
  }

  function useSupportButton(kind) {
    if (state !== 'playing' || nuke.active) return;
    A.init(); ensureAudio();
    const S = SUPS[kind];
    if (mode === 'cmd') {
      // arm / disarm
      if (kind === 'nuke') {
        if (!game.nukeUnlocked) { toast('핵폭격 미승인 — 핵 게이지 100% 또는 최종 웨이브에서 해금'); return; }
        if (game.nukeUsed) { toast('핵폭탄은 이미 투하되었습니다'); return; }
      } else if (game.points < S.cost) {
        toast(S.name + ' — 지원 포인트 부족 (필요 ' + S.cost + 'p)'); return;
      } else if (kind === 'tank' && tanks.length >= 2) { toast('전차는 최대 2대까지 지원 가능합니다'); return; }
      else if (kind === 'carpet' && game.carpetT > 0) { toast('융단폭격 재정비 중 (' + Math.ceil(game.carpetT) + '초)'); return; }
      if (game.armed === kind) { game.armed = null; A.click(); }
      else { game.armed = kind; A.click(); toast(S.name + ' — 지도에서 ' + (kind === 'nuke' ? '폭심지' : kind === 'tank' ? '진격 목표' : '좌표') + '를 탭하세요'); }
      updateArmUI();
    } else {
      const p = groundFromAim();
      trySupport(kind, p.x, p.z);
    }
  }

  function updateArmUI() {
    document.body.dataset.arm = game.armed || '';
  }

  // ───────────────────────── nuke ─────────────────────────
  function startNuke(gx, gz) {
    game.nukeUsed = true; game.gauge = 100; game.armed = null; updateArmUI();
    nuke.active = true; nuke.t = 0; nuke.phase = 0; nuke.gx = gx; nuke.gz = gz; nuke.dropped = false;
    game.firing = false;
    if (guidonMesh) guidonMesh.visible = false;
    if (mode !== 'fp') setMode('fp', 0.3);
    const th = toPolar(gx, gz).th;
    const g = M.buildPlane();
    scene.add(g);
    const r0 = 252, r1 = -100, sp = 118;
    planes.push({ g: g, th: th, lat: 0, r: r0, r0: r0, r1: r1, alt: 98, dur: (r0 - r1) / sp, t: 0, kind: 'nuke', dropR0: 0, dropR1: 0, nextDrop: 0, dropSp: 1, dropped: false });
    A.planePass(3.6, 0.72);
    banner('☢ 핵폭격', 'B-29 — 최후의 수단', 'nuke');
    toast('☢ B-29 핵폭격기 접근 — 폭탄 투하까지 3초');
    document.body.classList.add('cine');
  }

  function nukeBlast() {
    nuke.phase = 1; nuke.blastT = nuke.t;
    const gx = nuke.gx, gz = nuke.gz;
    // vaporize everything
    for (let t = 0; t < TYPE_KEYS.length; t++) {
      const ty = TYPE_KEYS[t], list = units[ty];
      for (let i = 0; i < list.length; i++) {
        const u = list[i]; if (u.st === 2) continue;
        killUnit(u, ty, 'nuke', null, null);
        u.deadT = 2.6 + Math.random() * 0.6;
      }
    }
    // whiteout
    el.fxFlash.classList.remove('on'); void el.fxFlash.offsetWidth; el.fxFlash.classList.add('on');
    setTimeout(() => el.fxFlash.classList.remove('on'), 2300);
    document.body.classList.add('nukefx');
    // fireball + rings
    flashS.spawn({ x: gx, y: 14, z: gz, s0: 44, s1: 200, c0: 0xffffff, c1: 0xffb347, dur: 2.6, a0: 1, hold: 0.1 });
    flashS.spawn({ x: gx, y: 24, z: gz, s0: 26, s1: 116, c0: 0xfff2c0, c1: 0xff6a1a, dur: 3.8, a0: 0.95, hold: 0.15 });
    rings.spawn(gx, gz, 12, 560, 1.15, 0xfff0c0, 1, true, 0.4);
    rings.spawn(gx, gz, 12, 440, 3.4, 0x9a8a70, 0.7, false, 0.3);
    // mushroom stem — hot core (additive, stacked column)
    for (let i = 0; i < 7; i++) {
      const a = Math.random() * TAU, j = rand(0, 1.5), yEnd = 8 + i * 3.6;
      fireS.spawn({ x: gx + Math.cos(a) * j, y: 2, z: gz + Math.sin(a) * j, x1: gx + Math.cos(a) * j, y1: yEnd + 10, z1: gz + Math.sin(a) * j, s0: rand(8, 12), s1: rand(15, 22), c0: 0xfff2c0, c1: 0xff5a10, dur: 7.4, a0: 0.95, hold: 0.42, fin: 1 });
    }
    // stem smoke column
    for (let i = 0; i < 10; i++) {
      const a = Math.random() * TAU, j = rand(0, 2.2), yEnd = 10 + i * 4.2 + rand(-1, 1);
      smokeS.spawn({ x: gx + Math.cos(a) * j, y: 2, z: gz + Math.sin(a) * j, x1: gx + Math.cos(a) * rand(0, 3.5), y1: yEnd + 14, z1: gz + Math.sin(a) * rand(0, 3.5), s0: rand(10, 13), s1: rand(20, 28), c0: 0xf0b878, c1: 0xa89c8c, dur: 9.4, a0: 0.95, hold: 0.68, fin: 1 });
    }
    // cap — outer puff ring + inner disc + crown
    for (let i = 0; i < 16; i++) {
      const a = (i / 16) * TAU + rand(-0.08, 0.08), r1 = rand(26, 34);
      smokeS.spawn({ x: gx + Math.cos(a) * 8, y: 28, z: gz + Math.sin(a) * 8, x1: gx + Math.cos(a) * r1, y1: rand(50, 60), z1: gz + Math.sin(a) * r1, s0: rand(11, 14), s1: rand(30, 38), c0: 0xffc47a, c1: 0xb8ab98, dur: 9.6, a0: 0.98, hold: 0.8, fin: 1 });
    }
    for (let i = 0; i < 10; i++) {
      const a = (i / 10) * TAU + rand(-0.18, 0.18), r1 = rand(6, 16);
      smokeS.spawn({ x: gx + Math.cos(a) * 4, y: 29, z: gz + Math.sin(a) * 4, x1: gx + Math.cos(a) * r1, y1: rand(54, 64), z1: gz + Math.sin(a) * r1, s0: rand(12, 15), s1: rand(28, 36), c0: 0xffd694, c1: 0xc6b8a2, dur: 9.6, a0: 0.98, hold: 0.8, fin: 1 });
    }
    for (let i = 0; i < 4; i++) {
      const a = Math.random() * TAU;
      smokeS.spawn({ x: gx, y: 30, z: gz, x1: gx + Math.cos(a) * rand(0, 8), y1: rand(64, 72), z1: gz + Math.sin(a) * rand(0, 8), s0: 14, s1: rand(28, 36), c0: 0xffd9a0, c1: 0xb4a692, dur: 9.6, a0: 0.95, hold: 0.75, fin: 1 });
    }
    // cap fire glow + hot centre
    for (let i = 0; i < 6; i++) {
      const a = (i / 6) * TAU + rand(-0.3, 0.3);
      fireS.spawn({ x: gx + Math.cos(a) * 4, y: 22, z: gz + Math.sin(a) * 4, x1: gx + Math.cos(a) * 18, y1: rand(38, 50), z1: gz + Math.sin(a) * 18, s0: 14, s1: rand(26, 34), c0: 0xffe9a0, c1: 0xff5a14, dur: 9.0, a0: 0.95, hold: 0.55, fin: 1 });
    }
    fireS.spawn({ x: gx, y: 34, z: gz, y1: 46, s0: 30, s1: 46, c0: 0xfff2c8, c1: 0xff8a2a, dur: 9.0, a0: 0.9, hold: 0.55, fin: 1 });
    // base surge dust
    for (let i = 0; i < 10; i++) {
      const a = Math.random() * TAU, r0 = rand(8, 16), r1 = rand(40, 72);
      smokeS.spawn({ x: gx + Math.cos(a) * r0, y: 1.6, z: gz + Math.sin(a) * r0, x1: gx + Math.cos(a) * r1, y1: rand(2, 5), z1: gz + Math.sin(a) * r1, s0: rand(9, 13), s1: rand(18, 26), c0: 0xb09c7a, c1: 0x7a6e58, dur: 7.6, a0: 0.55, hold: 0.5, fin: 1 });
    }
    sceneDarkT = 1; hemiFlash = 1;
    blastLight.position.set(gx, 55, gz);
    blastI = 16;
    trauma = 1;
    ashT = 0;
    beginCamMix(1.5);
    A.nukeBoom();
  }

  function endNuke() {
    nuke.active = false; nuke.phase = 0;
    document.body.classList.remove('cine', 'nukefx');
    beginCamMix(1.4);
    showVictory(true);
  }

  function skipNuke() {
    if (!nuke.active || nuke.phase !== 1) return;
    endNuke();
  }

  function updateNuke(dt) {
    if (!nuke.active) return;
    nuke.t += dt;
    if (nuke.phase === 0) {
      if (!nuke.dropped && nuke.t >= NUKE_T_DROP) {
        nuke.dropped = true;
        releaseBomb(nuke.gx, nuke.gz, 98, NUKE_T_BLAST - NUKE_T_DROP, 'nuke');
        toast('핵폭탄 투하!!');
        A.whistle();
      }
      if (nuke.t >= NUKE_T_BLAST) nukeBlast();
    } else {
      const bt = nuke.t - nuke.blastT;
      // falling ash around the camera
      if (bt > 0.8) {
        ashT += dt;
        while (ashT > 0.04) {
          ashT -= 0.04;
          const cx = camera.position.x + rand(-40, 40), cz = camera.position.z - rand(5, 60);
          smokeP.spawn({ x: cx, y: rand(14, 30), z: cz, vx: rand(-0.5, 0.9), vy: rand(-2.2, -1.2), vz: rand(-0.4, 0.4), life: rand(5, 8), s0: 0.16, s1: 0.12, c0: [0.8, 0.77, 0.7], c1: [0.62, 0.58, 0.52], a0: 0.85, grav: 0, drag: 0.999, fin: 1 });
        }
      }
      if (nuke.t >= NUKE_T_END) endNuke();
    }
  }

  // ───────────────────────── wave management ─────────────────────────
  function startWave(n) {
    const w = waveDef(n);
    game.wave = n;
    game.waveActive = true; game.waveKills = 0; game.spawnT = 0; game.interT = 0;
    game.waveRate = w.rate; game.waveSp = w.sp; game.hpMul = w.hpMul; game.waveFinal = !!w.final;
    // build spawn queue
    const q = [];
    const keys = Object.keys(w.mix);
    let rest = w.n;
    for (const k of keys) { const c = Math.floor(w.n * w.mix[k]); for (let i = 0; i < c; i++) q.push(k); rest -= c; }
    for (let i = 0; i < rest; i++) q.push(keys[0]);
    for (let i = 0; i < (w.gen || 0); i++) q.push('general');
    // shuffle
    for (let i = q.length - 1; i > 0; i--) { const j = (Math.random() * (i + 1)) | 0; const t = q[i]; q[i] = q[j]; q[j] = t; }
    game.queue = q; game.waveTotal = q.length;
    spawnSeq = 0;
    if (w.final && !game.nukeUnlocked && !game.nukeUsed) unlockNuke();
    banner((infinite ? '무한 웨이브 ' : '제 ') + n + (infinite ? '' : ' 웨이브'), w.label + ' — 적 ' + q.length.toLocaleString() + '명', w.final ? 'nuke' : '');
    A.waveHorn();
  }

  function waveClear() {
    game.waveActive = false;
    const bonus = 40 + game.wave * 10;
    game.points += bonus;
    game.score += game.wave * 40;
    game.defense = Math.min(100, game.defense + 12);
    A.waveHorn();
    if (!infinite && game.wave >= FINAL_WAVE) { showVictory(false); return; }
    addGauge(8);
    game.interT = 6.5; game.interNext = game.wave + 1;
    banner('웨이브 클리어', '방어선 보수 +12 · 보너스 +' + bonus + 'p · 다음 웨이브까지 6초', 'ok');
  }

  function updateWaves(dt) {
    if (nuke.active) return;
    if (game.waveActive) {
      if (game.queue.length) {
        if (activeAlive < activeCap) {
          game.spawnT += dt * game.waveRate;
          let guard = 0;
          while (game.spawnT >= 1 && game.queue.length && activeAlive < activeCap && guard++ < 10) {
            if (!makeUnit(game.queue[game.queue.length - 1])) break;
            game.queue.pop(); game.spawnT -= 1; activeAlive++;
          }
        }
      } else if (activeAlive === 0) {
        waveClear();
      }
    } else if (game.interT > 0) {
      game.interT -= dt;
      if (game.interT <= 0) { game.interT = 0; startWave(game.wave + 1); }
    }
  }

  // ───────────────────────── tanks / planes / bombs ─────────────────────────
  function disposeGroup(g) {
    scene.remove(g);
    g.traverse((o) => { if (o.geometry) o.geometry.dispose(); if (o.material) { if (Array.isArray(o.material)) o.material.forEach(m => m.dispose()); else o.material.dispose(); } });
  }

  function updateTanks(dt) {
    for (let ti = tanks.length - 1; ti >= 0; ti--) {
      const tk = tanks[ti];
      const T = tk.tk;
      tk.life -= dt;
      if (tk.moving) {
        tk.r += 5.6 * dt;
        if (tk.r >= tk.rT) { tk.r = tk.rT; tk.moving = false; }
      }
      const px = polarX(tk.r, tk.th), pz = polarZ(tk.r, tk.th);
      T.group.position.set(px, 0, pz);
      T.group.rotation.y = -tk.th;
      let nearAtk = 0;
      for (let t = 0; t < TYPE_KEYS.length; t++) {
        const ty = TYPE_KEYS[t], list = units[ty];
        for (let i = 0; i < list.length; i++) {
          const u = list[i]; if (u.st === 2) continue;
          const dx = u.x - px, dz = u.z - pz, d2 = dx * dx + dz * dz;
          const cr = 2.5 + u.rad * 0.5;
          if (tk.moving && d2 < cr * cr) { killUnit(u, ty, 'crush', dx, dz); continue; }
          if (u.st === 1 && d2 < 42) nearAtk++;
        }
      }
      if (nearAtk > 0) tk.hp -= nearAtk * 1.5 * dt;
      // track dust
      if (tk.moving) {
        tk.smokeT -= dt;
        if (tk.smokeT <= 0) {
          tk.smokeT = 0.08;
          const bx = px + Math.sin(tk.th) * 2.4, bz = pz + Math.cos(tk.th) * 2.4;
          smokeP.spawn({ x: bx + rand(-0.8, 0.8), y: 0.3, z: bz + rand(-0.8, 0.8), vx: Math.sin(tk.th) * -1.2 + rand(-0.5, 0.5), vy: rand(0.4, 1.1), vz: Math.cos(tk.th) * 1.2 + rand(-0.5, 0.5), life: rand(0.9, 1.6), s0: 0.7, s1: 2.6, c0: [0.5, 0.45, 0.35], c1: [0.45, 0.41, 0.33], a0: 0.32, grav: -0.1, drag: 0.94, fin: 1 });
        }
      }
      // main gun
      tk.fireT -= dt;
      if (!tk.hasT || tk.tFire <= 0) {
        // pick a cluster target among sampled units ahead of tank
        let best = null, bestScore = -1;
        const cand = [];
        for (let k = 0; k < 46; k++) {
          const ty = TYPE_KEYS[(Math.random() * 4) | 0]; // exclude generals from tank targeting pool? keep inf/cav
          const list = units[ty]; if (!list.length) continue;
          for (let tries = 0; tries < 3; tries++) {
            const u = list[(Math.random() * list.length) | 0];
            if (u.st === 2) continue;
            const dx = u.x - px, dz = u.z - pz, d = Math.hypot(dx, dz);
            if (d < 9 || d > 105) continue;
            if (u.r < tk.r - 14) continue;
            cand.push(u); break;
          }
        }
        for (let a = 0; a < cand.length; a++) {
          let sc = 0;
          for (let b = 0; b < cand.length; b++) {
            const dx = cand[a].x - cand[b].x, dz = cand[a].z - cand[b].z;
            if (dx * dx + dz * dz < 49) sc++;
          }
          if (sc > bestScore) { bestScore = sc; best = cand[a]; }
        }
        if (best) { tk.hasT = true; tk.tx = best.x; tk.tz = best.z; tk.tFire = 1.4; }
        else tk.hasT = false;
      }
      if (tk.hasT) {
        const dx = tk.tx - px, dz = tk.tz - pz;
        const yawWorld = Math.atan2(-dx, -dz);
        let local = yawWorld + tk.th;
        local = Math.atan2(Math.sin(local), Math.cos(local));
        tk.tYaw = local;
        let cur = T.turret.rotation.y;
        let diff = local - cur; diff = Math.atan2(Math.sin(diff), Math.cos(diff));
        const step = clamp(diff, -2.0 * dt, 2.0 * dt);
        T.turret.rotation.y = cur + step;
        if (tk.fireT <= 0 && Math.abs(diff) < 0.2) {
          // fire!
          T.muzzle.getWorldPosition(muzzleWorld);
          const mx = muzzleWorld.x, my = muzzleWorld.y, mz = muzzleWorld.z;
          flashS.spawn({ x: mx, y: my, z: mz, s0: 2.2, s1: 3.6, c0: 0xffe9b0, c1: 0xff8a2a, dur: 0.14, a0: 1 });
          for (let k = 0; k < 6; k++) smokeP.spawn({ x: mx, y: my, z: mz, vx: rand(-2, 2), vy: rand(0.3, 1.5), vz: rand(-2, 2), life: rand(0.6, 1.2), s0: 0.6, s1: 2.4, c0: [0.7, 0.68, 0.62], c1: [0.6, 0.58, 0.52], a0: 0.45, grav: -0.2, drag: 0.93, fin: 1 });
          tracers.fire(mx, my, mz, tk.tx, 0.4, tk.tz, 150, 6, 0.25);
          A.tankCannon();
          const tx0 = tk.tx, tz0 = tk.tz;
          schedule(0.24, () => { if (state === 'playing') blastAt(tx0, tz0, 5.4, 8.2, 75, 'tank'); });
          tk.fireT = 2.3; tk.hasT = false;
        }
      }
      if (tk.hp <= 0) {
        fxExplosion(px, pz, 'arty'); fxExplosion(px + rand(-2, 2), pz + rand(-2, 2), 'arty');
        toast('아군 전차 격파!');
        disposeGroup(T.group); tanks.splice(ti, 1); continue;
      }
      if (tk.life <= 0) {
        smokeP.spawn({ x: px, y: 2.4, z: pz, vx: 0, vy: 2.5, vz: 0, life: 2.5, s0: 2, s1: 6, c0: [0.3, 0.29, 0.26], c1: [0.45, 0.44, 0.4], a0: 0.5, grav: -0.4, drag: 0.96, fin: 1 });
        toast('전차 탄약 소진 — 후퇴');
        disposeGroup(T.group); tanks.splice(ti, 1); continue;
      }
    }
  }

  function updatePlanes(dt) {
    for (let i = planes.length - 1; i >= 0; i--) {
      const p = planes[i];
      p.t += dt;
      p.r = p.r0 + (p.r1 - p.r0) * Math.min(1, p.t / p.dur);
      const px = CX + Math.sin(p.th) * p.r + Math.cos(p.th) * p.lat;
      const pz = CZ - Math.cos(p.th) * p.r + Math.sin(p.th) * p.lat;
      p.g.position.set(px, p.alt, pz);
      p.g.rotation.y = -p.th;
      p.g.rotation.z = Math.sin(p.t * 1.3) * 0.04;
      if (p.kind === 'carpet') {
        if (p.r <= p.dropR0 && p.r >= p.dropR1) {
          while (p.nextDrop >= p.r) {
            releaseBomb(px + rand(-1.4, 1.4), pz + rand(-1.4, 1.4), p.alt, 3.75 + rand(-0.12, 0.12), 'bomb');
            p.nextDrop -= p.dropSp;
          }
        }
      } else if (p.kind === 'nuke') {
        // dropped by updateNuke timer at NUKE_T_DROP
      }
      if (p.t >= p.dur) {
        disposeGroup(p.g);
        planes.splice(i, 1);
      }
    }
  }

  function updateBombs(dt) {
    for (let i = 0; i < bombs.length; i++) {
      const b = bombs[i]; if (!b.on) continue;
      b.t += dt;
      const k = Math.min(1, b.t / b.fallT);
      b.m.position.set(b.x, b.y0 * (1 - k * k) + 0.7, b.z);
      b.m.rotation.set(0.25, b.t * 2.2, 0.1);
      if (k >= 1) {
        b.on = false; b.m.visible = false;
        if (b.kind === 'nuke') { /* blast fires on nuke timer */ }
        else if (state === 'playing') blastAt(b.x, b.z, 7.4, 11, 70, 'bomb');
      }
    }
  }

  // ───────────────────────── title ambience ─────────────────────────
  let titleSpawnT = 0, titleBoomT = 1.4, titleBurstT = 0.5;
  function updateTitle(dt) {
    // gameplay time does not advance; still simulate units & fx
    updateUnits(dt);
    titleSpawnT -= dt;
    if (titleSpawnT <= 0 && activeAlive < 150) {
      titleSpawnT = 0.07;
      const r = Math.random();
      const ty = r < 0.5 ? 'spear' : r < 0.76 ? 'shield' : r < 0.9 ? 'cav' : 'banner';
      game.hpMul = 1; game.waveSp = 1;
      makeUnit(ty, rand(-1.35, 1.35), rand(52, 175));
    }
    titleBoomT -= dt;
    if (titleBoomT <= 0) {
      titleBoomT = rand(1.1, 2.6);
      const th = rand(-1.15, 1.15), r = rand(55, 150);
      const p = fromPolar(r, th);
      fxExplosion(p.x, p.z, 'arty');
      A.distantBoom();
    }
    titleBurstT -= dt;
    if (titleBurstT <= 0) {
      titleBurstT = rand(0.45, 1.2);
      autoBunkerBurst();
    }
  }
  function autoBunkerBurst() {
    const th = rand(-1.25, 1.25);
    const ox = polarX(28, th), oz = polarZ(28, th);
    // find nearest alive unit in this angular sector beyond the wire
    let best = null, bd = 1e9;
    for (let t = 0; t < 4; t++) {
      const ty = TYPE_KEYS[t], list = units[ty];
      for (let i = 0; i < list.length; i++) {
        const u = list[i]; if (u.st !== 0 || u.r < 38) continue;
        let dth = u.th - th; dth = Math.atan2(Math.sin(dth), Math.cos(dth));
        if (Math.abs(dth) > 0.09) continue;
        if (u.r < bd) { bd = u.r; best = u; }
      }
    }
    let tx, ty2, tz;
    if (best) { tx = best.x; ty2 = 1.0; tz = best.z; killUnit(best, best.ty, 'title', null, null); }
    else { const p = fromPolar(rand(70, 140), th + rand(-0.1, 0.1)); tx = p.x; ty2 = rand(0.5, 2.0); tz = p.z; }
    for (let k = 0; k < (best ? 3 : 5); k++) tracers.fire(ox + rand(-0.3, 0.3), 1.25, oz, tx + rand(-1.2, 1.2), ty2 + rand(-0.6, 0.6), tz + rand(-1.2, 1.2), 300, 9, 0.08);
    flashS.spawn({ x: ox, y: 1.3, z: oz, s0: 0.8, s1: 1.1, c0: 0xffe6a0, c1: 0xff9a2a, dur: 0.07, a0: 0.95 });
    if (best && Math.random() < 0.5) A.distantBurst();
  }

  // ───────────────────────── camera ─────────────────────────
  function lookQuat(ex, ey, ez, tx, ty, tz, out) {
    tmpM3.lookAt(tmpV.set(ex, ey, ez), tmpV2.set(tx, ty, tz), UP);
    out.setFromRotationMatrix(tmpM3);
  }
  const tmpV2 = new THREE.Vector3();
  function beginCamMix(dur) {
    cam.fromPos.copy(camera.position); cam.fromQuat.copy(camera.quaternion);
    cam.mixT = 0; cam.mixDur = Math.max(0.001, dur);
  }

  function updateCamera(dt) {
    recoilP *= Math.exp(-dt * 14); recoilY *= Math.exp(-dt * 12); gunKick *= Math.exp(-dt * 15);
    trauma = Math.max(0, trauma - dt * 1.3);
    const sh = trauma * trauma;
    shakeP = (Math.sin(wsTime * 57.3) + Math.sin(wsTime * 31.7)) * 0.5 * sh * 0.05;
    shakeY = (Math.sin(wsTime * 49.1 + 1.3) + Math.sin(wsTime * 27.9)) * 0.5 * sh * 0.045;
    shakeR = Math.sin(wsTime * 41.7 + 0.7) * sh * 0.035;
    shakePx = Math.sin(wsTime * 61.1) * sh * 0.25;

    // aim smoothing (fp)
    if (state === 'playing' && mode === 'fp' && !(nuke.active && nuke.phase === 1)) {
      const k = 1 - Math.exp(-dt * 22);
      aim.yaw += (aim.tyaw - aim.yaw) * k;
      aim.pitch += (aim.tpitch - aim.pitch) * k;
    }
    // gun orientation
    gunPivot.position.set(GUN_X, GUN_Y, CZ + GUN_DZ - gunKick * 0.05);
    gunPivot.rotation.set(clamp(aim.pitch + recoilP, -0.5, 0.85), aim.yaw + recoilY, 0, 'YXZ');

    if (state === 'title') {
      const st = wsTime;
      const px = -6.2 + Math.sin(st * 0.055) * 6.2;
      const py = 3.05 + Math.sin(st * 0.09) * 0.22;
      const pz = 46.2 + Math.sin(st * 0.04) * 1.4;
      cam.toPos.set(px, py, pz);
      lookQuat(px, py, pz, px * 0.25 + Math.sin(st * 0.07) * 2.5, 1.5, -44, cam.toQuat);
    } else if (nuke.active && nuke.phase === 1) {
      const bt = nuke.t - nuke.blastT;
      const g = toPolar(nuke.gx, nuke.gz);
      const posX = CX + Math.sin(g.th) * 10;
      const posZ = CZ + 8 - Math.min(1, bt / 9) * 8;
      const py = 4.6 + Math.min(bt, 7) * 0.22;
      cam.toPos.set(posX, py, posZ);
      lookQuat(posX, py, posZ, nuke.gx, 44 + Math.min(8, bt * 3), nuke.gz, cam.toQuat);
    } else if (mode === 'cmd' && (state === 'playing' || state === 'paused')) {
      const aspect = camera.aspect, tanV = Math.tan(FOV * Math.PI / 360), tanH = tanV * aspect;
      const fitW = aspect > 1.05 ? 122 : (aspect > 0.8 ? 108 : 82);
      const D = (fitW / tanH) * cmd.zoom;
      const pitch = aspect > 0.8 ? 0.88 : 0.88 + (0.8 - aspect) * 0.8;
      const py = Math.sin(pitch) * D, pzz = cmd.pz + Math.cos(pitch) * D;
      cam.toPos.set(cmd.px + shakePx, py, pzz);
      lookQuat(cmd.px + shakePx, py, pzz, cmd.px + shakeY * 20, 0, cmd.pz, cam.toQuat);
    } else {
      // first-person trench
      tmpE.set(clamp(aim.pitch + recoilP + shakeP, -0.55, 0.85), aim.yaw + recoilY + shakeY, shakeR, 'YXZ');
      cam.toPos.set(shakePx, EYE, CZ);
      cam.toQuat.setFromEuler(tmpE);
    }

    if (cam.mixT < cam.mixDur) {
      cam.mixT += dt;
      const s = Math.min(1, cam.mixT / cam.mixDur); const ss = s * s * (3 - 2 * s);
      camera.position.lerpVectors(cam.fromPos, cam.toPos, ss);
      camera.quaternion.copy(cam.fromQuat).slerp(cam.toQuat, ss);
    } else {
      camera.position.copy(cam.toPos);
      camera.quaternion.copy(cam.toQuat);
    }

    // fog: off in command view (high altitude), darker after nuke
    if (mode === 'cmd' && state !== 'title' && !(nuke.active && nuke.phase === 1)) scene.fog = null; else scene.fog = sceneFog;
    // scene darkening / flash
    sceneDark += (sceneDarkT - sceneDark) * Math.min(1, dt * 0.9);
    hemiFlash = Math.max(0, hemiFlash - dt * 1.4);
    sceneFog.color.copy(FOG_COL).lerp(FOG_DARK, sceneDark * 0.85);
    renderer.setClearColor(sceneFog.color.getHex(), 1);
    hemi.intensity = lerp(0.95, 0.72, sceneDark) + hemiFlash * 2.4;
    sun.intensity = lerp(0.72, 0.52, sceneDark) + hemiFlash * 0.8;
    skyMat.color.setRGB(1, 1, 1).lerp(skyTint.setRGB(0.8, 0.68, 0.56), sceneDark * 0.75);
    // explosion light decay
    blastI *= Math.exp(-dt * 8);
    blastLight.intensity = blastI;
    if (blastI < 0.02) blastI = 0;
  }
  const sceneFog = scene.fog;

  // ───────────────────────── HUD ─────────────────────────
  const hudCache = {};
  function setTx(node, key, v) { if (hudCache[key] !== v) { hudCache[key] = v; node.textContent = v; } }
  function setCls(node, key, cls, on) { if (hudCache[key] !== on) { hudCache[key] = on; node.classList.toggle(cls, on); } }
  function updateHud() {
    if (state === 'title') return;
    setTx(el.wave, 'wave', infinite ? '∞ ' + game.wave : game.wave + '/8');
    let left;
    if (game.waveActive) left = String(game.queue.length + activeAlive);
    else if (game.interT > 0) left = Math.ceil(game.interT) + '초';
    else left = '0';
    setTx(el.left, 'left', left);
    const def = Math.max(0, Math.ceil(game.defense));
    setTx(el.defN, 'defN', def + '%');
    const dw = clamp(game.defense, 0, 100);
    if (hudCache.defW !== dw) { hudCache.defW = dw; el.def.style.width = dw + '%'; }
    setCls(el.def, 'defLow', 'low', def <= 35);
    document.body.classList.toggle('lowdef', state === 'playing' && game.defense <= 35);
    setTx(el.points, 'points', String(Math.floor(game.points)));
    const gv = game.nukeUnlocked ? 100 : game.gauge;
    if (hudCache.gW !== gv) { hudCache.gW = gv; el.nukeB.style.width = gv + '%'; }
    setTx(el.nukeN, 'nukeN', game.nukeUsed ? '사용됨' : game.nukeUnlocked ? '승인' : Math.floor(game.gauge) + '%');
    const hv = clamp(game.heat, 0, 100);
    if (hudCache.heatW !== hv) { hudCache.heatW = hv; el.heat.style.width = hv + '%'; }
    setCls(el.heat, 'heatHot', 'hot', game.overheated || game.heat > 75);
    setTx(el.ammo, 'ammo', game.reloading ? '재장전…' : String(game.ammo));
    setCls(el.ammo, 'ammoLow', 'low', game.ammo <= 40 || game.reloading);
    let stat;
    if (nuke.active) stat = '☢ 핵폭격 — 전선 소멸';
    else if (game.overheated) stat = '총열 과열 — 냉각 대기';
    else if (game.reloading) stat = '탄띠 교체 중…';
    else if (game.heat > 75) stat = '과열 주의 — 단발/냉각';
    else stat = 'M1919 중기관총 — ' + (mode === 'cmd' ? '안전' : '사격 대기');
    setTx(el.gunStat, 'gunStat', stat);
    // support buttons
    setTx(el.cArt, 'cArt', SUPS.art.cost + 'p');
    setTx(el.cTank, 'cTank', SUPS.tank.cost + 'p');
    setTx(el.cCarpet, 'cCarpet', SUPS.carpet.cost + 'p');
    setTx(el.cNuke, 'cNuke', game.nukeUsed ? '사용됨' : game.nukeUnlocked ? 'READY' : Math.floor(game.gauge) + '%');
    setCls(el.cArt.parentNode, 'offArt', 'off', game.points < SUPS.art.cost);
    setCls(el.cTank.parentNode, 'offTank', 'off', game.points < SUPS.tank.cost || tanks.length >= 2);
    setCls(el.cCarpet.parentNode, 'offCarpet', 'off', game.points < SUPS.carpet.cost || game.carpetT > 0);
    setCls(el.cNuke.parentNode, 'offNuke', 'off', !game.nukeUnlocked || game.nukeUsed);
    setCls(el.cNuke.parentNode, 'readyNuke', 'ready', game.nukeUnlocked && !game.nukeUsed);
    setTx(el.btnViewTx, 'viewTx', mode === 'cmd' ? '참호' : '지휘');
    setCls(el.btnView, 'viewOn', 'on', mode === 'cmd');
  }
  let armCache = null;
  function updateArmClasses() {
    const a = game.armed || '';
    if (armCache === a) return;
    armCache = a;
    supBtns.forEach((b) => b.classList.toggle('armed', b.dataset.sup === a));
  }

  // ───────────────────────── overlay (command view) ─────────────────────────
  let OVW = 1, OVH = 1, OVS = 1;
  const projV = new THREE.Vector3();
  function proj(x, y, z) {
    projV.set(x, y, z).project(camera);
    return { x: (projV.x * 0.5 + 0.5) * OVW, y: (-projV.y * 0.5 + 0.5) * OVH, vis: projV.z < 1 };
  }
  let ovTick = 0;
  function drawOverlay(dt) {
    ovTick += dt;
    if (ovTick < 0.06) return;
    ovTick = 0;
    ovCtx.setTransform(OVS, 0, 0, OVS, 0, 0);
    ovCtx.clearRect(0, 0, OVW, OVH);
    if (state !== 'playing' || mode !== 'cmd' || nuke.active) return;
    // defense arc
    ovCtx.beginPath();
    for (let i = 0; i <= 48; i++) {
      const th = -1.55 + (i / 48) * 3.1;
      const p = proj(polarX(R_LINE, th), 0.4, polarZ(R_LINE, th));
      if (i === 0) ovCtx.moveTo(p.x, p.y); else ovCtx.lineTo(p.x, p.y);
    }
    ovCtx.strokeStyle = 'rgba(180,208,236,0.55)'; ovCtx.lineWidth = 1.6; ovCtx.setLineDash([6, 5]); ovCtx.stroke(); ovCtx.setLineDash([]);
    // enemies
    const step = Math.max(1, Math.floor(activeAlive / 240));
    let idx = 0;
    for (let t = 0; t < TYPE_KEYS.length; t++) {
      const ty = TYPE_KEYS[t], list = units[ty];
      for (let i = 0; i < list.length; i++) {
        const u = list[i]; if (u.st === 2) continue;
        idx++;
        if (ty !== 'general' && (idx % step)) continue;
        const p = proj(u.x, 0.5, u.z); if (!p.vis) continue;
        if (ty === 'general') { ovCtx.fillStyle = '#ffe25a'; ovCtx.fillRect(p.x - 5.5, p.y - 5.5, 11, 11); ovCtx.strokeStyle = '#7a1e12'; ovCtx.lineWidth = 1.5; ovCtx.strokeRect(p.x - 5.5, p.y - 5.5, 11, 11); }
        else if (ty === 'cav') { ovCtx.fillStyle = '#ff9a3c'; ovCtx.fillRect(p.x - 2.6, p.y - 2.6, 5.2, 5.2); }
        else if (ty === 'banner') { ovCtx.fillStyle = '#ff7d7d'; ovCtx.fillRect(p.x - 2.4, p.y - 2.4, 4.8, 4.8); }
        else { ovCtx.fillStyle = 'rgba(240,80,56,0.95)'; ovCtx.fillRect(p.x - 2.1, p.y - 2.1, 4.2, 4.2); }
      }
    }
    // tanks
    for (const tk of tanks) {
      const px = polarX(tk.r, tk.th), pz = polarZ(tk.r, tk.th);
      const p = proj(px, 0.5, pz), p2 = proj(px + Math.sin(tk.th) * 8, 0.5, pz - Math.cos(tk.th) * 8);
      const ang = Math.atan2(p2.y - p.y, p2.x - p.x);
      ovCtx.save(); ovCtx.translate(p.x, p.y); ovCtx.rotate(ang);
      ovCtx.fillStyle = '#6fd0ff'; ovCtx.beginPath(); ovCtx.moveTo(8, 0); ovCtx.lineTo(-5, -5); ovCtx.lineTo(-3, 0); ovCtx.lineTo(-5, 5); ovCtx.closePath(); ovCtx.fill();
      ovCtx.restore();
    }
    // armed preview
    const hov = cmd.hover;
    if (game.armed && hov) {
      const a = game.armed;
      if (a === 'art' || a === 'nuke') {
        const rad = a === 'nuke' ? 36 : 9.6;
        const c = clampPolar(hov.x, hov.z, a === 'nuke' ? 44 : 28, 200);
        ovCtx.beginPath();
        for (let i = 0; i <= 40; i++) {
          const ang = (i / 40) * TAU;
          const p = proj(c.x + Math.cos(ang) * rad, 0.3, c.z + Math.sin(ang) * rad);
          if (i === 0) ovCtx.moveTo(p.x, p.y); else ovCtx.lineTo(p.x, p.y);
        }
        ovCtx.strokeStyle = a === 'nuke' ? 'rgba(255,230,110,0.95)' : 'rgba(255,188,74,0.95)';
        ovCtx.lineWidth = 2; ovCtx.setLineDash([7, 5]); ovCtx.stroke(); ovCtx.setLineDash([]);
        if (a === 'nuke') {
          const p = proj(c.x, 0.3, c.z);
          ovCtx.strokeStyle = 'rgba(255,230,110,0.95)'; ovCtx.lineWidth = 2;
          ovCtx.beginPath(); ovCtx.moveTo(p.x - 9, p.y); ovCtx.lineTo(p.x + 9, p.y); ovCtx.moveTo(p.x, p.y - 9); ovCtx.lineTo(p.x, p.y + 9); ovCtx.stroke();
        }
      } else if (a === 'carpet') {
        const th = clamp(toPolar(hov.x, hov.z).th, -1.52, 1.52);
        for (const lat of [-11, 11]) {
          ovCtx.beginPath();
          for (let i = 0; i <= 10; i++) {
            const r = 40 + (i / 10) * 140;
            const p = proj(CX + Math.sin(th) * r + Math.cos(th) * lat, 0.3, CZ - Math.cos(th) * r + Math.sin(th) * lat);
            if (i === 0) ovCtx.moveTo(p.x, p.y); else ovCtx.lineTo(p.x, p.y);
          }
          ovCtx.strokeStyle = 'rgba(255,160,60,0.9)'; ovCtx.lineWidth = 2; ovCtx.stroke();
        }
        ovCtx.beginPath();
        for (let i = 0; i <= 10; i++) {
          const r = 40 + (i / 10) * 140;
          const p = proj(polarX(r, th), 0.3, polarZ(r, th));
          if (i === 0) ovCtx.moveTo(p.x, p.y); else ovCtx.lineTo(p.x, p.y);
        }
        ovCtx.strokeStyle = 'rgba(255,200,90,0.7)'; ovCtx.lineWidth = 1.5; ovCtx.setLineDash([5, 7]); ovCtx.stroke(); ovCtx.setLineDash([]);
      } else if (a === 'tank') {
        const c = clampPolar(hov.x, hov.z, 38, 130);
        const p0 = proj(polarX(R_LINE, clamp(toPolar(c.x, c.z).th, -1.5, 1.5)), 0.3, polarZ(R_LINE, clamp(toPolar(c.x, c.z).th, -1.5, 1.5)));
        const p1 = proj(c.x, 0.3, c.z);
        ovCtx.strokeStyle = 'rgba(111,208,255,0.95)'; ovCtx.lineWidth = 2.5; ovCtx.setLineDash([8, 6]);
        ovCtx.beginPath(); ovCtx.moveTo(p0.x, p0.y); ovCtx.lineTo(p1.x, p1.y); ovCtx.stroke(); ovCtx.setLineDash([]);
        ovCtx.beginPath(); ovCtx.arc(p1.x, p1.y, 9, 0, TAU); ovCtx.stroke();
      }
    }
    if (hov && game.armed) {
      ovCtx.fillStyle = 'rgba(255,255,255,0.85)';
      ovCtx.beginPath(); ovCtx.arc(hov.x, hov.y, 3.5, 0, TAU); ovCtx.fill();
    }
  }

  // ───────────────────────── 3D ground marker (command view) ─────────────────────────
  function updateTargetRing() {
    const show = state === 'playing' && mode === 'cmd' && game.armed && cmd.hover && !nuke.active;
    targetRing.visible = show; targetRing2.visible = show;
    if (!show) return;
    const a = game.armed;
    let c = cmd.hover, rad = 6;
    if (a === 'art') { c = clampPolar(c.x, c.z, 28, 200); rad = 9.6; targetRing.material.color.setHex(0xffb84a); targetRing2.material.color.setHex(0xffb84a); }
    else if (a === 'nuke') { c = clampPolar(c.x, c.z, 44, 210); rad = 36; targetRing.material.color.setHex(0xffe25a); targetRing2.material.color.setHex(0xffe25a); }
    else if (a === 'tank') { c = clampPolar(c.x, c.z, 38, 130); rad = 4.5; targetRing.material.color.setHex(0x6fd0ff); targetRing2.material.color.setHex(0x6fd0ff); }
    else { targetRing.visible = false; targetRing2.visible = false; return; }
    targetRing.position.set(c.x, 0.35, c.z); targetRing.scale.setScalar(rad);
    targetRing2.position.set(c.x, 0.35, c.z); targetRing2.scale.setScalar(rad * 1.14);
    targetRing2.rotation.z = wsTime * 0.6;
  }

  // ───────────────────────── run control ─────────────────────────
  function resetRun() {
    for (const ty of TYPE_KEYS) { units[ty].length = 0; unitIM[ty].count = 0; }
    flagIM.count = 0;
    for (const tk of tanks) disposeGroup(tk.tk.group); tanks.length = 0;
    for (const p of planes) disposeGroup(p.g); planes.length = 0;
    for (const b of bombs) { b.on = false; b.m.visible = false; }
    pending.length = 0;
    smokeP.clear(); fireP.clear(); flashS.clear(); fireS.clear(); smokeS.clear(); tracers.clear(); rings.clear(); casings.clear();
    Object.assign(game, {
      wave: 0, waveActive: false, queue: [], spawnT: 0, waveKills: 0, waveTotal: 0,
      waveRate: 2, waveSp: 1, hpMul: 1, waveFinal: false, interT: 0, interNext: 1,
      defense: 100, points: 80, gauge: 0, nukeUnlocked: false, nukeUsed: false,
      kills: 0, score: 0, time: 0, shots: 0, hits: 0, carpetT: 0,
      heat: 0, ammo: AMMO_MAX, overheated: false, reloading: false, reloadT: 0,
      firing: false, fireAcc: 0, armed: null
    });
    infinite = false;
    nuke.active = false; nuke.phase = 0; nuke.t = 0; nuke.dropped = false;
    aim.yaw = 0; aim.pitch = 0.0; aim.tyaw = 0; aim.tpitch = 0.0;
    recoilP = 0; recoilY = 0; gunKick = 0; trauma = 0; blastI = 0; blastLight.intensity = 0;
    sceneDark = 0; sceneDarkT = 0; hemiFlash = 0; ashT = 0;
    cmd.px = 0; cmd.pz = -6; cmd.zoom = 1; cmd.hover = null;
    el.fxFlash.classList.remove('on');
    if (guidonMesh) guidonMesh.visible = true;
    document.body.classList.remove('cine', 'nukefx', 'lowdef');
    mode = 'fp'; document.body.dataset.mode = 'fp';
    updateArmUI(); armCache = null; updateArmClasses();
    hudCache.defW = hudCache.gW = hudCache.heatW = undefined;
    updateHud();
    updateTitleBest();
  }

  function startGame() {
    ensureAudio();
    resetRun();
    el.title.classList.add('hidden');
    el.hud.classList.remove('hidden');
    state = 'playing';
    beginCamMix(1.15);
    updateHud();
    startWave(1);
  }

  function toTitle() {
    hideModal();
    resetRun();
    state = 'title';
    el.hud.classList.add('hidden');
    el.title.classList.remove('hidden');
    el.reticle.classList.add('hidden');
    titleSpawnT = 0; titleBoomT = 1.2; titleBurstT = 0.6;
    updateTitleBest();
  }

  function pauseGame() {
    if (state !== 'playing' || nuke.active) return;
    state = 'paused'; game.firing = false;
    showModal({
      title: '⏸ 일시정지',
      sub: '제 ' + game.wave + '웨이브 · 격파 ' + game.kills.toLocaleString() + ' · 점수 ' + Math.floor(game.score).toLocaleString(),
      stats: [
        ['도달 웨이브', (infinite ? '무한 ' : '') + game.wave + (infinite ? '' : ' / 8')],
        ['방어선', Math.ceil(game.defense) + '%'],
        ['지원 포인트', Math.floor(game.points) + 'p'],
        ['격파', game.kills.toLocaleString() + '명'],
        ['점수', Math.floor(game.score).toLocaleString()],
        ['조작', isTouch ? '드래그 조준 · FIRE 연사 · 지휘 버튼' : '마우스 조준 · 클릭/스페이스 사격 · 1~4 지원 · V 지휘']
      ],
      buttons: [
        { label: '▶ 계속', cls: 'primary', fn: resumeGame },
        { label: '🔄 다시 시작', fn: function () { hideModal(); resetRun(); state = 'playing'; el.title.classList.add('hidden'); el.hud.classList.remove('hidden'); beginCamMix(0.1); startWave(1); } },
        { label: '🏠 타이틀', fn: toTitle }
      ]
    });
  }
  function resumeGame() { hideModal(); state = 'playing'; }

  function showVictory(byNuke) {
    state = 'victory'; game.firing = false; game.armed = null; updateArmUI();
    saveBest(); A.victory();
    showModal({
      title: byNuke ? '☢ 전쟁을 끝냈다' : '🏆 전선을 지켜냈다',
      sub: byNuke ? '핵폭격 — 통곡의 전선이 재가 되었다' : '최종 웨이브를 막아냈다 — 제7방어선 사수 성공',
      stats: [
        ['도달 웨이브', (infinite ? '무한 웨이브 ' : '') + game.wave + (infinite ? '' : ' / 8')],
        ['격파', game.kills.toLocaleString() + '명'],
        ['점수', Math.floor(game.score).toLocaleString() + '점'],
        ['플레이 시간', fmtTime(game.time)],
        ['방어선 잔존', Math.max(0, Math.ceil(game.defense)) + '%']
      ],
      buttons: [
        { label: '♾ 무한모드 계속', cls: 'primary', fn: continueInfinite },
        { label: '🔄 다시 시작', fn: function () { hideModal(); resetRun(); state = 'playing'; el.title.classList.add('hidden'); el.hud.classList.remove('hidden'); beginCamMix(0.1); startWave(1); } },
        { label: '🏠 타이틀', fn: toTitle }
      ]
    });
  }
  function continueInfinite() {
    hideModal();
    infinite = true; state = 'playing';
    sceneDarkT = 0; hemiFlash = 0;
    if (guidonMesh) guidonMesh.visible = true;
    document.body.classList.remove('nukefx');
    if (mode !== 'fp') setMode('fp', 0.1); else beginCamMix(0.9);
    startWave(game.wave + 1);
  }

  function gameOver() {
    if (state !== 'playing') return;
    state = 'gameover'; game.firing = false; game.armed = null; updateArmUI();
    saveBest(); A.defeat();
    const p = fromPolar(R_LINE, rand(-0.4, 0.4));
    fxExplosion(p.x, p.z, 'arty');
    fxExplosion(p.x + rand(-6, 6), p.z + rand(-2, 2), 'bomb');
    showModal({
      title: '💀 방어선 붕괴',
      sub: '고대 대군이 참호를 넘었다 — 제 ' + game.wave + '웨이브에서 패배',
      stats: [
        ['도달 웨이브', (infinite ? '무한 ' : '') + game.wave + (infinite ? '' : ' / 8')],
        ['격파', game.kills.toLocaleString() + '명'],
        ['점수', Math.floor(game.score).toLocaleString() + '점'],
        ['플레이 시간', fmtTime(game.time)]
      ],
      buttons: [
        { label: '🔄 다시 시작', cls: 'primary', fn: function () { hideModal(); resetRun(); state = 'playing'; el.title.classList.add('hidden'); el.hud.classList.remove('hidden'); beginCamMix(0.1); startWave(1); } },
        { label: '🏠 타이틀', fn: toTitle }
      ]
    });
  }

  function setMode(m, dur) {
    if (mode === m) return;
    mode = m;
    document.body.dataset.mode = m;
    if (m === 'cmd') {
      game.firing = false; game.armed = null; updateArmUI(); armCache = null; updateArmClasses();
      if (camera.aspect < 0.8 && !cmd.touched) cmd.zoom = 1.25;
      cmd.hover = null;
    } else { game.armed = null; updateArmUI(); armCache = null; updateArmClasses(); }
    beginCamMix(dur == null ? 0.5 : dur);
    updateHud();
  }
  function toggleView() {
    if (state !== 'playing' || nuke.active) return;
    ensureAudio(); A.click();
    setMode(mode === 'fp' ? 'cmd' : 'fp');
  }

  // ───────────────────────── input ─────────────────────────
  let aimPid = null, aimLX = 0, aimLY = 0;
  let cmdPtr = null;
  const keys = { left: false, right: false, up: false, down: false };

  function screenToGround(clientX, clientY) {
    const r = canvas.getBoundingClientRect();
    ndc.x = ((clientX - r.left) / r.width) * 2 - 1;
    ndc.y = -((clientY - r.top) / r.height) * 2 + 1;
    raycaster.setFromCamera(ndc, camera);
    const o = raycaster.ray.origin, d = raycaster.ray.direction;
    if (d.y >= -0.005) return null;
    const t = -o.y / d.y;
    return { x: o.x + d.x * t, z: o.z + d.z * t };
  }

  canvas.addEventListener('contextmenu', (e) => e.preventDefault());
  canvas.addEventListener('pointerdown', (e) => {
    ensureAudio();
    if (state !== 'playing') return;
    if (nuke.active) { if (nuke.phase === 1) skipNuke(); return; }
    const isMouse = e.pointerType === 'mouse';
    if (mode === 'cmd') {
      const g = screenToGround(e.clientX, e.clientY);
      cmdPtr = { id: e.pointerId, sx: e.clientX, sy: e.clientY, lx: e.clientX, ly: e.clientY, t: performance.now(), moved: false, lastG: g };
      cmd.hover = { x: g ? g.x : 0, y: e.clientY, z: g ? g.z : 0 };
      try { canvas.setPointerCapture(e.pointerId); } catch (err) {}
      e.preventDefault();
      return;
    }
    // fp
    if (isMouse) {
      game.firing = true;
      try { canvas.setPointerCapture(e.pointerId); } catch (err) {}
    } else {
      aimPid = e.pointerId; aimLX = e.clientX; aimLY = e.clientY;
      try { canvas.setPointerCapture(e.pointerId); } catch (err) {}
    }
    e.preventDefault();
  });
  canvas.addEventListener('pointermove', (e) => {
    if (state !== 'playing' || nuke.active) return;
    if (e.pointerType === 'mouse') {
      // absolute "swivel" mapping: mouse offset steers the MG (no pointer lock)
      // note: in Three.js a positive rotation.y turns LEFT, so right-side mouse → negative yaw
      if (mode === 'fp') {
        const r = canvas.getBoundingClientRect();
        const nx = (e.clientX - r.left) / r.width, ny = (e.clientY - r.top) / r.height;
        aim.tyaw = clamp(-(nx - 0.5) * 2.7, -1.5, 1.5);
        aim.tpitch = clamp((0.5 - ny) * 0.5, -0.22, 0.3);
      } else {
        const g = screenToGround(e.clientX, e.clientY);
        if (g) cmd.hover = { x: g.x, y: e.clientY, z: g.z };
        if (cmdPtr && cmdPtr.id === e.pointerId && g) {
          if (!cmdPtr.moved && Math.hypot(e.clientX - cmdPtr.sx, e.clientY - cmdPtr.sy) > 9) cmdPtr.moved = true;
          if (cmdPtr.moved && cmdPtr.lastG) {
            cmd.px = clamp(cmd.px + (cmdPtr.lastG.x - g.x), -75, 75);
            cmd.pz = clamp(cmd.pz + (cmdPtr.lastG.z - g.z), -100, 22);
            cmd.touched = true;
          }
          cmdPtr.lastG = g;
        }
      }
      return;
    }
    // touch
    if (mode === 'cmd') {
      const g = screenToGround(e.clientX, e.clientY);
      if (g) cmd.hover = { x: g.x, y: e.clientY, z: g.z };
      if (cmdPtr && cmdPtr.id === e.pointerId && g) {
        if (!cmdPtr.moved && Math.hypot(e.clientX - cmdPtr.sx, e.clientY - cmdPtr.sy) > 9) cmdPtr.moved = true;
        if (cmdPtr.moved && cmdPtr.lastG) {
          cmd.px = clamp(cmd.px + (cmdPtr.lastG.x - g.x), -75, 75);
          cmd.pz = clamp(cmd.pz + (cmdPtr.lastG.z - g.z), -100, 22);
          cmd.touched = true;
        }
        cmdPtr.lastG = g;
      }
      return;
    }
    if (e.pointerId === aimPid) {
      const dx = e.clientX - aimLX, dy = e.clientY - aimLY;
      aimLX = e.clientX; aimLY = e.clientY;
      aim.tyaw = clamp(aim.tyaw - dx * 0.0044, -1.5, 1.5);
      aim.tpitch = clamp(aim.tpitch - dy * 0.0034, -0.2, 0.32);
    }
  });
  function canvasPointerEnd(e) {
    if (state !== 'playing') return;
    if (mode === 'cmd' && cmdPtr && cmdPtr.id === e.pointerId) {
      const dtBtn = performance.now() - cmdPtr.t;
      if (!cmdPtr.moved && dtBtn < 600) {
        // tap: designate target
        const g = screenToGround(e.clientX, e.clientY);
        if (g) {
          if (game.armed) {
            const a = game.armed;
            if (trySupport(a, g.x, g.z)) { game.armed = null; updateArmUI(); armCache = null; updateArmClasses(); }
          } else {
            toast('지원 병기를 고른 뒤 지도를 탭하세요');
          }
        }
      }
      cmdPtr = null;
      return;
    }
    if (e.pointerType === 'mouse') game.firing = false;
    if (e.pointerId === aimPid) aimPid = null;
  }
  canvas.addEventListener('pointerup', canvasPointerEnd);
  canvas.addEventListener('pointercancel', canvasPointerEnd);
  window.addEventListener('pointerup', (e) => { if (e.pointerType === 'mouse') game.firing = false; }, true);
  canvas.addEventListener('wheel', (e) => {
    if (state === 'playing' && mode === 'cmd') {
      e.preventDefault();
      cmd.zoom = clamp(cmd.zoom * (1 + Math.sign(e.deltaY) * 0.1), 0.5, 1.75);
      cmd.touched = true;
    }
  }, { passive: false });

  window.addEventListener('keydown', (e) => {
    const k = e.key.toLowerCase();
    if (k === ' ' || k === 'spacebar') {
      e.preventDefault();
      if (state === 'playing' && mode === 'fp' && !nuke.active) { ensureAudio(); game.firing = true; }
      return;
    }
    if (e.repeat) return;
    if (k === 'v') { toggleView(); return; }
    if (k === 'escape' || k === 'p') { if (state === 'playing' && !nuke.active) pauseGame(); else if (state === 'paused') resumeGame(); return; }
    if (k === 'm') { toggleSound(); return; }
    if (k === 'r') { if (state === 'playing' && !nuke.active) startReload(true); return; }
    if (k >= '1' && k <= '4') { useSupportButton(['art', 'tank', 'carpet', 'nuke'][parseInt(k, 10) - 1]); return; }
    if (state === 'playing') {
      if (k === 'arrowleft' || k === 'a') keys.left = true;
      else if (k === 'arrowright' || k === 'd') keys.right = true;
      else if (k === 'arrowup' || k === 'w') keys.up = true;
      else if (k === 'arrowdown' || k === 's') keys.down = true;
    }
  });
  window.addEventListener('keyup', (e) => {
    const k = e.key.toLowerCase();
    if (k === ' ' || k === 'spacebar') { game.firing = false; return; }
    if (k === 'arrowleft' || k === 'a') keys.left = false;
    else if (k === 'arrowright' || k === 'd') keys.right = false;
    else if (k === 'arrowup' || k === 'w') keys.up = false;
    else if (k === 'arrowdown' || k === 's') keys.down = false;
  });
  window.addEventListener('blur', () => { game.firing = false; keys.left = keys.right = keys.up = keys.down = false; aimPid = null; cmdPtr = null; });
  window.addEventListener('pointerdown', () => { ensureAudio(); }, { capture: true });

  // buttons
  el.btnStart.addEventListener('click', (e) => { e.preventDefault(); el.btnStart.blur(); startGame(); });
  el.btnView.addEventListener('click', (e) => { e.preventDefault(); el.btnView.blur(); toggleView(); });
  el.btnPause.addEventListener('click', (e) => { e.preventDefault(); el.btnPause.blur(); pauseGame(); });
  el.btnSound.addEventListener('click', (e) => { e.preventDefault(); el.btnSound.blur(); toggleSound(); });
  el.tSound.addEventListener('click', (e) => { e.preventDefault(); el.tSound.blur(); toggleSound(); });
  el.btnHowto.addEventListener('click', (e) => { e.preventDefault(); el.howto.classList.toggle('hidden'); A.click(); });
  $('z-in').addEventListener('click', (e) => { e.preventDefault(); cmd.zoom = clamp(cmd.zoom * 0.85, 0.5, 1.75); cmd.touched = true; });
  $('z-out').addEventListener('click', (e) => { e.preventDefault(); cmd.zoom = clamp(cmd.zoom / 0.85, 0.5, 1.75); cmd.touched = true; });
  supBtns.forEach((b) => b.addEventListener('click', (e) => { e.preventDefault(); b.blur(); useSupportButton(b.dataset.sup); }));

  // fire button (hold to fire, multi-touch friendly)
  const btnFire = el.btnFire;
  btnFire.addEventListener('pointerdown', (e) => {
    e.preventDefault(); ensureAudio();
    if (state === 'playing' && mode === 'fp' && !nuke.active) { game.firing = true; btnFire.classList.add('down'); }
    try { btnFire.setPointerCapture(e.pointerId); } catch (err) {}
  });
  const fireUp = (e) => { game.firing = false; btnFire.classList.remove('down'); };
  btnFire.addEventListener('pointerup', fireUp);
  btnFire.addEventListener('pointercancel', fireUp);
  btnFire.addEventListener('lostpointercapture', fireUp);
  btnFire.addEventListener('contextmenu', (e) => e.preventDefault());

  // ───────────────────────── resize & quality ─────────────────────────
  function resize() {
    const w = window.innerWidth, h = window.innerHeight;
    renderer.setPixelRatio(Math.min(window.devicePixelRatio || 1, QCFG[qLevel].dpr));
    renderer.setSize(w, h, false);
    camera.aspect = w / h;
    camera.updateProjectionMatrix();
    const pr = renderer.getPixelRatio();
    OVS = Math.min(2, window.devicePixelRatio || 1) * 0.9;
    OVW = w; OVH = h;
    ov.width = Math.max(1, Math.round(w * OVS)); ov.height = Math.max(1, Math.round(h * OVS));
    const pxS = (h * pr) / (2 * Math.tan(FOV * Math.PI / 360));
    smokeP.mat.uniforms.pxScale.value = pxS;
    fireP.mat.uniforms.pxScale.value = pxS;
  }
  function applyQuality() {
    activeCap = QCFG[qLevel].cap;
    resize();
  }
  window.addEventListener('resize', resize);
  window.addEventListener('orientationchange', () => setTimeout(resize, 250));

  function adaptive(f) {
    if (qLocked || state !== 'playing') return;
    if (f < 34) {
      lowStreak++; highStreak = 0;
      if (lowStreak >= 1 && qLevel < 3) { qLevel++; lowStreak = 0; applyQuality(); }
    } else if (f > 55) {
      highStreak++; lowStreak = 0;
      if (highStreak >= 3 && qLevel > qMin) { qLevel--; highStreak = 0; applyQuality(); }
    } else { lowStreak = 0; highStreak = 0; }
  }

  // ───────────────────────── main loop ─────────────────────────
  function frame(now) {
    requestAnimationFrame(frame);
    let raw = (now - lastNow) / 1000; lastNow = now;
    if (!(raw > 0)) raw = 0.016;
    const dtReal = Math.min(raw, 0.25);
    const dt = Math.min(raw, 0.05);
    wsTime += dtReal;

    // fps window
    fpsAcc += dtReal; fpsN++; fpsWin += dtReal;
    if (fpsWin >= 1.5) {
      fpsAvg = fpsN / fpsAcc;
      fpsAcc = 0; fpsN = 0; fpsWin = 0;
      adaptive(fpsAvg);
    }

    if (state === 'playing') {
      game.time += dt;
      if (game.carpetT > 0) game.carpetT = Math.max(0, game.carpetT - dt);
      // keyboard aim
      if (mode === 'fp' && !nuke.active) {
        if (keys.left) aim.tyaw = clamp(aim.tyaw + 1.9 * dt, -1.5, 1.5);
        if (keys.right) aim.tyaw = clamp(aim.tyaw - 1.9 * dt, -1.5, 1.5);
        if (keys.up) aim.tpitch = clamp(aim.tpitch + 0.7 * dt, -0.2, 0.32);
        if (keys.down) aim.tpitch = clamp(aim.tpitch - 0.7 * dt, -0.2, 0.32);
      }
      updatePending();
      updateNuke(dt);
      if (state === 'playing') {
        const drain = updateUnits(dt);
        updateMG(dt);
        updateWaves(dt);
        updateTanks(dt);
        updatePlanes(dt);
        updateBombs(dt);
        if (!nuke.active && state === 'playing' && drain > 0) {
          game.defense -= drain * dt;
          if (game.defense <= 0) { game.defense = 0; gameOver(); }
        }
      } else {
        // state changed inside updateNuke (victory)
        updateTanks(dt); updatePlanes(dt); updateBombs(dt);
      }
    } else if (state === 'title') {
      updateTitle(dt);
      updateBombs(dt);
    } else if (state === 'paused') {
      // frozen
    } else {
      // victory / gameover: keep fx & units settling
      updateUnits(dt);
      updateTanks(dt); updatePlanes(dt); updateBombs(dt);
    }

    // fx pools
    if (state !== 'paused') {
      smokeP.update(dt); fireP.update(dt);
      flashS.update(dt); fireS.update(dt); smokeS.update(dt);
      tracers.update(dt, camera.position);
      rings.update(dt);
      casings.update(dt);
      // ambient smoke emitters
      for (const em of smokeEmitters) {
        em.t -= dt;
        if (em.t <= 0 && state !== 'paused') {
          em.t = em.rate;
          smokeP.spawn({ x: em.x + rand(-0.5, 0.5), y: em.y, z: em.z + rand(-0.5, 0.5), vx: rand(0.4, 1.2), vy: rand(1.6, 2.8), vz: rand(-0.2, 0.4), life: em.life, s0: em.s, s1: em.s * 3.4, c0: [0.2, 0.19, 0.17], c1: [0.34, 0.32, 0.29], a0: 0.5, grav: -0.15, drag: 0.995, fin: 1 });
        }
      }
    }

    updateCamera(dt);
    updateTargetRing();
    drawOverlay(dt);
    // reticle visibility
    const showRet = state === 'playing' && mode === 'fp' && !nuke.active;
    if (hudCache.showRet !== showRet) { hudCache.showRet = showRet; el.reticle.classList.toggle('hidden', !showRet); }
    if (state === 'playing' || state === 'paused') { updateHud(); updateArmClasses(); }
    // cmd hint / zoom visibility
    const isCmd = state === 'playing' && mode === 'cmd';
    if (hudCache.isCmd !== isCmd) {
      hudCache.isCmd = isCmd;
      el.cmdHint.classList.toggle('hidden', !isCmd);
      el.cmdZoom.classList.toggle('hidden', !isCmd);
      el.cmdHint.textContent = window.innerWidth < 540 ? '지원 병기 선택 → 지도 탭 · 드래그 이동' : '지원 병기를 고른 뒤 지도를 탭하세요 · 드래그 이동 · 휠/± 확대';
    }

    renderer.render(scene, camera);
  }

  // ───────────────────────── boot ─────────────────────────
  resize();
  applyQuality();
  updateSoundIcons();
  updateTitleBest();
  el.title.classList.remove('hidden');
  el.hud.classList.add('hidden');
  document.body.dataset.mode = 'fp';
  state = 'title';

  // debug / test API
  window.W1944 = {
    get state() { return state; }, get mode() { return mode; }, get infinite() { return infinite; },
    game: game, aim: aim, cmd: cmd, cam: cam, units: units, tanks: tanks, nuke: nuke, camera: camera,
    get alive() { return activeAlive; }, get fps() { return fpsAvg; }, get quality() { return qLevel; },
    start: startGame, toggleView: toggleView, setMode: setMode, useSupport: useSupportButton, trySupport: trySupport,
    debug: {
      setQuality: function (n) { qLocked = true; qLevel = clamp(n, 0, 3); applyQuality(); },
      lockQuality: function () { qLocked = true; },
      fire: function (on) { game.firing = !!on; },
      addPoints: function (n) { game.points += n; },
      setGauge: function (v) { game.gauge = v; if (v >= 100 && !game.nukeUnlocked) unlockNuke(); },
      unlockNuke: unlockNuke,
      setAim: function (yaw, pitch) { aim.yaw = aim.tyaw = clamp(yaw, -1.5, 1.5); aim.pitch = aim.tpitch = clamp(pitch == null ? 0.05 : pitch, -0.2, 0.32); },
      spawnAt: function (ty, th, r) { const ok = makeUnit(ty, th, r); return ok; },
      fillQueue: function (n) { for (let i = 0; i < n; i++) game.queue.push('spear'); },
      blastAt: blastAt, killAll: function () { for (const ty of TYPE_KEYS) for (const u of units[ty]) if (u.st !== 2) killUnit(u, ty, 'mg', null, null); },
      setDefense: function (v) { game.defense = v; }, setTime: function (v) { game.time = v; },
      win: function (byNuke) { showVictory(!!byNuke); }, over: gameOver, pause: pauseGame, resume: resumeGame,
      startWave: startWave, waveClear: waveClear, skipNuke: skipNuke,
      tapGround: function (x, z) { return trySupport(game.armed, x, z); },
      lookAtEnemy: function () { const ty = TYPE_KEYS[(Math.random() * 3) | 0]; const l = units[ty]; for (const u of l) { if (u.st !== 2 && u.r < 120) { aim.yaw = aim.tyaw = clamp(-u.thV, -1.5, 1.5); aim.pitch = aim.tpitch = 0.0; return true; } } return false; },
      aimNearest: function (rMax) { const lim = rMax || 90; let best = null, bd = 1e9; for (const ty of TYPE_KEYS) for (const u of units[ty]) { if (u.st === 2) continue; if (u.r > lim || u.r < bd) continue; bd = u.r; best = u; } if (!best) return false; aim.yaw = aim.tyaw = clamp(-best.thV, -1.5, 1.5); aim.pitch = aim.tpitch = clamp(Math.atan2(best.cy * best.sc - EYE, best.r), -0.2, 0.3); return true; },
      armAt: function (kind, x, z) { game.armed = kind; cmd.hover = { x: x, z: z, y: 200 }; updateArmUI(); updateArmClasses(); },
      probe: function () {
        let best = null, bd = 1e9;
        for (const ty of TYPE_KEYS) for (const u of units[ty]) { if (u.st === 2) continue; if (u.r < bd) { bd = u.r; best = { ty: ty, u: u }; } }
        camera.getWorldDirection(tmpV); mg.muzzle.getWorldPosition(muzzleWorld);
        const cp = camera.position;
        let dx = cp.x + tmpV.x * 46 - muzzleWorld.x, dy = cp.y + tmpV.y * 46 - muzzleWorld.y, dz = cp.z + tmpV.z * 46 - muzzleWorld.z;
        const l = Math.hypot(dx, dy, dz) || 1; dx /= l; dy /= l; dz /= l;
        const hit = raycastUnits(muzzleWorld.x, muzzleWorld.y, muzzleWorld.z, dx, dy, dz, 290);
        return { aim: { yaw: aim.yaw, tyaw: aim.tyaw, pitch: aim.pitch, tpitch: aim.tpitch }, camFwd: [tmpV.x, tmpV.y, tmpV.z], muzzle: [muzzleWorld.x, muzzleWorld.y, muzzleWorld.z],
          nearest: best ? { ty: best.ty, x: best.u.x, z: best.u.z, r: best.u.r, thV: best.u.thV, cy: best.u.cy * best.u.sc, rad: best.u.rad * best.u.sc, st: best.u.st } : null,
          dir: [dx, dy, dz], hit: hit ? { ty: hit.ty, t: hit.t } : null };
      }
    }
  };

  lastNow = performance.now();
  requestAnimationFrame(frame);
})();
