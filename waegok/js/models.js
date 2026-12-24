/* 왜곡 — 3D 소품 / 문 / 아이템 모델 (Three.js Group 메쉬, 프로시저럴 디테일) */
(function () {
  const WG = (window.WG = window.WG || {});
  const T = WG.T;
  const M = (WG.Models = {});
  const PI = Math.PI;

  function hash(p) { return Math.abs((p.x || 0) * 7.13 + (p.z || 0) * 13.7) % 1; }

  const MATC = {};
  function wood() { return MATC.wood || (MATC.wood = T.lam(0x7a5a3c)); }
  function woodD() { return MATC.woodD || (MATC.woodD = T.lam(0x3e2e20)); }
  function metal() { return MATC.metal || (MATC.metal = T.lam(0x3a4148)); }
  function metalD() { return MATC.metalD || (MATC.metalD = T.lam(0x1e2328)); }
  function paperW() { return MATC.paperW || (MATC.paperW = T.lam(0xd8d2bc)); }
  function stone() { return MATC.stone || (MATC.stone = T.lam(0x6a6e68)); }

  function notePlane(w, h, tex, color, op) {
    return new THREE.Mesh(new THREE.PlaneGeometry(w, h), T.sprite(tex, color || 0xffffff, op == null ? 1 : op, false));
  }

  // ── 책상 ─────────────────────────────────────────────
  function woodTop() { return MATC.woodTop || (MATC.woodTop = T.std(T.woodGrain(0x8a6544), { roughness: 0.62, metalness: 0.02, nrmStrength: 1.0, normalScale2: 0.5 })); }
  function buildDesk(p, tint) {
    const g = new THREE.Group();
    const h = hash(p);
    // 상판: 나뭇결 + 모서리 마모 + 눌은 자국
    const topM = tint ? T.lam(tint) : woodTop();
    const top = T.box(0.94, 0.055, 0.58, topM, 0, 0.745, 0, g);
    top.material = topM;
    T.box(0.9, 0.03, 0.54, T.lam(0x3a2a1c), 0, 0.705, 0, g);
    // 서랍/책넣는 칸 + 철제 다리
    T.box(0.86, 0.05, 0.5, woodD(), 0, 0.56, 0.02, g);
    T.box(0.8, 0.16, 0.02, T.lam(0x4a3524), 0, 0.63, 0.26, g);
    [[-0.42, -0.24], [0.42, -0.24], [-0.42, 0.24], [0.42, 0.24]].forEach((q) => T.box(0.042, 0.72, 0.042, metal(), q[0], 0.36, q[1], g));
    T.box(0.9, 0.045, 0.028, metal(), 0, 0.5, 0.24, g);
    T.box(0.9, 0.045, 0.028, metal(), 0, 0.14, 0.24, g);
    // 책 / 필통 / 물병 — 책상마다 다르게
    if (h > 0.32) {
      const cols = [0x8a2b2b, 0x274d7c, 0xd0c8a8, 0x3c6b48, 0x6a4a8a];
      const bk = T.box(0.235, 0.038, 0.31, T.lam(cols[Math.floor(h * 5) % 5], { roughness: 0.8 }), -0.2 + h * 0.24, 0.79, -0.05, g);
      bk.rotation.y = (h - 0.5) * 0.55;
      T.box(0.215, 0.006, 0.29, T.lam(0xe0d8c0), -0.2 + h * 0.24, 0.812, -0.05, g).rotation.y = bk.rotation.y;
      if (h > 0.64) T.box(0.2, 0.022, 0.075, T.lam(0x9c2a3a), 0.24, 0.79, 0.13, g).rotation.y = 0.32;
    }
    if (h < 0.2) T.cyl(0.033, 0.03, 0.15, T.phong(0x8fb8c0, { transparent: true, opacity: 0.6 }), 0.28, 0.84, -0.14, g, 8);
    if (p.chair) {
      const c = new THREE.Group();
      c.position.set(0, 0, 0.62); g.add(c);
      T.box(0.46, 0.05, 0.44, wood(), 0, 0.45, 0, c);
      T.box(0.46, 0.04, 0.42, T.lam(0x4a3a28), 0, 0.42, 0, c);
      // 등받이 (곡면 느낌으로 두 판)
      T.box(0.46, 0.3, 0.04, wood(), 0, 0.68, 0.2, c);
      T.box(0.4, 0.16, 0.032, T.lam(0x5a4028), 0, 0.9, 0.2, c);
      [[-0.19, -0.18], [0.19, -0.18], [-0.19, 0.18], [0.19, 0.18]].forEach((q) => T.box(0.032, 0.44, 0.032, metal(), q[0], 0.22, q[1], c));
      c.rotation.y = (h - 0.5) * 0.7;
    }
    return g;
  }

  function buildTeacherDesk(p) {
    const g = new THREE.Group();
    T.box(1.25, 0.06, 0.68, T.lam(0x5f4329), 0, 0.8, 0, g);
    T.box(1.15, 0.74, 0.56, T.lam(0x4c3520), 0, 0.42, 0.02, g);
    T.box(0.44, 0.18, 0.04, T.lam(0x5a4028), -0.28, 0.6, 0.31, g);
    T.box(0.18, 0.025, 0.03, T.lam(0xb9b39c), -0.28, 0.6, 0.34, g);
    T.box(0.44, 0.18, 0.04, T.lam(0x5a4028), 0.24, 0.6, 0.31, g);
    // 서류 / 필통 / 머그
    T.box(0.3, 0.01, 0.22, paperW(), 0.3, 0.835, -0.05, g).rotation.y = 0.2;
    T.box(0.28, 0.012, 0.2, paperW(), 0.28, 0.846, -0.04, g).rotation.y = -0.12;
    T.cyl(0.06, 0.055, 0.1, T.lam(0x2f4a3a), -0.38, 0.88, -0.1, g, 10);
    T.cyl(0.045, 0.04, 0.11, T.lam(0xb8b0a0), 0.48, 0.885, 0.12, g, 10);
    return g;
  }

  function buildLabTable(p) {
    const g = new THREE.Group();
    T.box(1.5, 0.06, 0.85, T.lam(0x2c3538), 0, 0.82, 0, g);
    T.box(1.4, 0.72, 0.75, T.lam(0x1d2426), 0, 0.44, 0, g);
    T.box(1.44, 0.03, 0.78, T.lam(0x4b5a5e), 0, 0.85, 0, g);
    T.cyl(0.16, 0.16, 0.03, metalD(), -0.45, 0.846, 0, g, 14);
    T.cyl(0.12, 0.12, 0.02, metal(), -0.45, 0.855, 0, g, 14);
    // 플라스크 / 시약병
    const h = hash(p);
    [[0.25, -0.15, 0x3fae8a], [0.45, 0.12, 0x8a3fae], [0.05, 0.16, 0xc9a03a]].forEach((v, i) => {
      const x = v[0], z = v[1];
      T.cyl(0.055, 0.07, 0.18, T.phong(v[2], { transparent: true, opacity: 0.72, emissive: v[2], emissiveIntensity: 0.25 }), x, 0.95, z, g, 10);
      T.cyl(0.028, 0.028, 0.1, T.bas(v[2]), x, 1.06, z, g, 8);
      T.sph(0.03, T.lam(0x2a2a2a), x, 1.12, z, g, 6);
    });
    if (h > 0.5) T.cyl(0.035, 0.035, 0.2, T.sph ? T.lam(0x8a8f7a) : wood(), -0.15, 0.95, 0.22, g, 8);
    return g;
  }

  function buildChair() {
    const g = new THREE.Group();
    T.box(0.42, 0.045, 0.4, wood(), 0, 0.45, 0, g);
    T.box(0.42, 0.4, 0.04, wood(), 0, 0.68, 0.18, g);
    [[-0.17, -0.16], [0.17, -0.16], [-0.17, 0.16], [0.17, 0.16]].forEach((q) => T.box(0.035, 0.45, 0.035, metal(), q[0], 0.225, q[1], g));
    return g;
  }

  function buildBlackboard(p) {
    const g = new THREE.Group();
    const w = p.w || 3.0, h = p.h || 1.05;
    const bm = T.std(T.board(p.text || '', p.bg), { roughness: 0.55, metalness: 0.02, nrmStrength: 0.9, normalScale2: 0.45 });
    const board = new THREE.Mesh(new THREE.PlaneGeometry(w, h), bm);
    board.position.set(0, 0, 0.045); board.receiveShadow = true; g.add(board);
    // 나무 프레임 (겹친 몰딩 + 은못)
    T.box(w + 0.16, 0.085, 0.11, T.lam(0x4a3320, { roughness: 0.7 }), 0, h / 2 + 0.02, 0.02, g);
    T.box(w + 0.16, 0.085, 0.11, T.lam(0x4a3320, { roughness: 0.7 }), 0, -h / 2 - 0.02, 0.02, g);
    T.box(0.085, h + 0.12, 0.11, T.lam(0x4a3320, { roughness: 0.7 }), -w / 2 - 0.03, 0, 0.02, g);
    T.box(0.085, h + 0.12, 0.11, T.lam(0x4a3320, { roughness: 0.7 }), w / 2 + 0.03, 0, 0.02, g);
    // 분필 받침 + 분필 / 지우개
    T.box(w + 0.18, 0.045, 0.15, T.lam(0x5a4028), 0, -h / 2 - 0.08, 0.065, g);
    T.box(0.12, 0.025, 0.025, T.lam(0xf2efe0), -w * 0.22, -h / 2 - 0.045, 0.1, g);
    T.box(0.1, 0.025, 0.025, T.lam(0xf2b8c0), w * 0.12, -h / 2 - 0.045, 0.1, g);
    const er = T.box(0.17, 0.055, 0.06, T.lam(0x3a3a40), w * 0.33, -h / 2 - 0.03, 0.1, g);
    er.rotation.z = 0.04;
    return g;
  }

  function buildWindow(p) {
    const g = new THREE.Group();
    const w = p.w || 1.8, h = p.h || 1.35;
    const tex = T.rainWindow(p.tint || 0x6fa8dc).clone();
    tex.needsUpdate = true;
    tex.wrapS = tex.wrapT = THREE.RepeatWrapping;
    const mat = T.sprite(tex, 0xffffff, 1, false);
    const pl = new THREE.Mesh(new THREE.PlaneGeometry(w, h), mat);
    pl.position.z = 0.02; g.add(pl);
    // 창틀
    const fm = T.lam(0x2a3238);
    T.box(w + 0.14, 0.09, 0.08, fm, 0, h / 2 + 0.03, 0.02, g);
    T.box(w + 0.14, 0.09, 0.08, fm, 0, -h / 2 - 0.03, 0.02, g);
    T.box(0.09, h + 0.1, 0.08, fm, -w / 2 - 0.03, 0, 0.02, g);
    T.box(0.09, h + 0.1, 0.08, fm, w / 2 + 0.03, 0, 0.02, g);
    T.box(w + 0.24, 0.05, 0.14, T.lam(0x3a444a), 0, -h / 2 - 0.09, 0.05, g);
    g.userData.tex = tex;
    g.userData.anim = function (t, dt) { tex.offset.y = (tex.offset.y + dt * 0.45) % 1; tex.offset.x = Math.sin(t * 0.3 + p.x) * 0.01; };
    return g;
  }

  function buildLamp(p, color) {
    const g = new THREE.Group();
    const c = color || (p && p.color) || 0xbfd8ff;
    const shell = T.lam(0x2a3036);
    // 형광등 하우징 (모서리 판 + 반사판 + 매달린 줄)
    T.box(0.94, 0.05, 0.26, shell, 0, 0.04, 0, g);
    T.box(0.9, 0.03, 0.02, shell, 0, 0.06, 0.13, g);
    T.box(0.9, 0.03, 0.02, shell, 0, 0.06, -0.13, g);
    T.cyl(0.006, 0.006, 0.24, T.lam(0x8a9098), -0.34, 0.18, 0, g, 4);
    T.cyl(0.006, 0.006, 0.24, T.lam(0x8a9098), 0.34, 0.18, 0, g, 4);
    const tube = T.box(0.8, 0.045, 0.085, T.bas(c), 0, -0.02, 0.04, g);
    const tube2 = T.box(0.8, 0.045, 0.085, T.bas(c), 0, -0.02, -0.04, g);
    T.box(0.06, 0.05, 0.1, T.lam(0x565c62), -0.42, -0.02, 0, g);
    T.box(0.06, 0.05, 0.1, T.lam(0x565c62), 0.42, -0.02, 0, g);
    const glowM = T.sprite(T.glow(), c, 0.35, true);
    const glow = new THREE.Mesh(new THREE.PlaneGeometry(1.35, 0.95), glowM);
    glow.rotation.x = -PI / 2; glow.position.y = -0.12; g.add(glow);
    // 바닥에 번지는 빛웅덩이
    const poolM = T.sprite(T.glow(), c, 0.14, true);
    const pool = new THREE.Mesh(new THREE.PlaneGeometry(2.1, 2.1), poolM);
    pool.rotation.x = -PI / 2; pool.position.y = -1.94; g.add(pool);
    g.userData.mat = tube.material; g.userData.glow = glowM;
    g.userData.baseColor = c;
    g.userData.anim = function (t, dt, grp, st) {
      // 형광등 깜빡임 (지직거리는 느낌: 빠른 고주파 + 간헐적 소등)
      let f = st && st.flicker != null ? st.flicker : 1;
      const seed = (p.x || 0) * 3.1 + (p.z || 0) * 1.7;
      const bz = Math.sin(t * 41 + seed) * Math.sin(t * 7.3 + seed * 2);
      f *= 0.93 + 0.07 * bz;
      glowM.opacity = 0.07 + 0.1 * f;
      poolM.opacity = 0.03 + 0.055 * f;
      tube.material.color.setRGB(1 * f, 0.98 * f, 0.92 * f);
      if (tube2) tube2.material.color.copy(tube.material.color);
    };
    return g;
  }

  function buildClock(p) {
    const g = new THREE.Group();
    const face = new THREE.Mesh(new THREE.CircleGeometry(0.3, 24), T.sprite(T.clock(), 0xffffff, 1, false));
    face.position.z = 0.03; g.add(face);
    const rim = new THREE.Mesh(new THREE.TorusGeometry(0.3, 0.035, 6, 24), T.lam(0x22262a));
    rim.position.z = 0.03; g.add(rim);
    return g;
  }

  function buildTrash() {
    const g = new THREE.Group();
    T.cyl(0.2, 0.17, 0.52, T.lam(0x3a4a56), 0, 0.26, 0, g, 12);
    T.cyl(0.215, 0.215, 0.04, T.lam(0x26323a), 0, 0.53, 0, g, 12);
    T.sph(0.12, T.lam(0x1a1e20), 0.05, 0.53, 0.03, g, 6).scale.set(1, 0.5, 1);
    return g;
  }

  function buildLocker(p) {
    const g = new THREE.Group();
    const tint = p.tint || 0x47606e;
    const m = T.std(T.lockerFront(tint), { roughness: 0.48, metalness: 0.38, nrmStrength: 1.6, normalScale2: 0.7 });
    const md = T.lam(0x1c2a32, { roughness: 0.5, metalness: 0.5 });
    const w = 0.66, h = 1.92, d = 0.46;
    T.box(w, h, d, md, 0, h / 2, 0, g);
    // 앞면만 철판 텍스처 판을 덧대어 문 느낌을 준다
    const face = new THREE.Mesh(new THREE.PlaneGeometry(w - 0.02, h - 0.04), m);
    face.position.set(0, h / 2, d / 2 + 0.004); face.castShadow = false; face.receiveShadow = true; g.add(face);
    T.box(w + 0.035, 0.055, d + 0.035, md, 0, h + 0.02, 0, g);
    T.box(w + 0.02, 0.03, d + 0.02, md, 0, 0.14, 0, g);
    T.box(0.032, 0.24, 0.032, T.lam(0xa8b0b4, { roughness: 0.28, metalness: 0.85 }), w / 2 - 0.1, h * 0.52, d / 2 + 0.035, g);
    T.box(0.2, 0.1, 0.01, T.lam(0xc9c3a8), 0, h - 0.55, d / 2 + 0.012, g);
    const hh = hash(p);
    T.box(0.55, 0.008, 0.006, md, 0, h * 0.5 + (hh - 0.5) * 0.2, d / 2 + 0.008, g);
    if (p.glow) {
      const gl = new THREE.Mesh(new THREE.PlaneGeometry(0.95, 1.1), T.sprite(T.glow(), 0xffe08a, 0.32, true));
      gl.position.set(0, 1.05, d / 2 + 0.07); g.add(gl);
      g.userData.glowMat = gl.material;
    }
    g.userData.anim = function (t) { if (g.userData.glowMat) g.userData.glowMat.opacity = 0.25 + 0.14 * Math.sin(t * 3.1 + p.x); };
    return g;
  }

  function buildUdLocker(p) {
    const g = new THREE.Group();
    const inner = buildLocker(Object.assign({}, p, { glow: false }));
    inner.rotation.z = PI; inner.position.y = 1.9;
    inner.rotation.x = 0.06; inner.rotation.y = 0.08;
    g.add(inner);
    // 천장에 매달린 사슬
    T.cyl(0.015, 0.015, 0.5, metalD(), 0, 2.15, 0, g, 5);
    const gl = new THREE.Mesh(new THREE.PlaneGeometry(1.0, 1.0), T.sprite(T.glow(), 0xff4060, 0.16, true));
    gl.position.set(0, 1.0, 0.3); g.add(gl);
    g.userData.anim = function (t) { inner.rotation.z = PI + Math.sin(t * 1.3 + p.x) * 0.04; gl.material.opacity = 0.12 + 0.08 * Math.sin(t * 2 + p.x); };
    return g;
  }

  function buildUdDesk(p) {
    const g = new THREE.Group();
    const d = buildDesk({ chair: true, x: p.x, z: p.z });
    d.rotation.z = PI; d.position.y = 1.62;
    d.rotation.x = 0.08;
    g.add(d);
    T.cyl(0.012, 0.012, 0.55, metalD(), -0.3, 2.15, 0, g, 4);
    T.cyl(0.012, 0.012, 0.55, metalD(), 0.3, 2.15, 0, g, 4);
    g.userData.anim = function (t) { d.rotation.y = Math.sin(t * 0.9 + p.x) * 0.12; };
    return g;
  }

  function buildBookshelf() {
    const g = new THREE.Group();
    const w = 0.9, h = 1.8, d = 0.34;
    T.box(w, h, 0.03, woodD(), 0, h / 2, -d / 2, g);
    T.box(0.04, h, d, woodD(), -w / 2, h / 2, 0, g);
    T.box(0.04, h, d, woodD(), w / 2, h / 2, 0, g);
    T.box(w, 0.04, d, woodD(), 0, h, 0, g);
    for (let s = 0; s < 4; s++) {
      const y = 0.2 + s * 0.44;
      T.box(w - 0.04, 0.03, d, wood(), 0, y, 0, g);
      const r = T.rnd(s * 13 + 3);
      let x = -w / 2 + 0.08;
      const cols = [0x6b2a2a, 0x2a4a6b, 0x2a5b3d, 0x6b5a2a, 0x4a2a5b, 0x8a7a5a];
      while (x < w / 2 - 0.1) {
        const bw = 0.035 + r() * 0.04, bh = 0.24 + r() * 0.1;
        const bk = T.box(bw, bh, 0.2, T.lam(cols[Math.floor(r() * cols.length)]), x, y + 0.02 + bh / 2, 0.02, g);
        bk.rotation.z = (r() - 0.5) * 0.06;
        x += bw + 0.012;
      }
    }
    return g;
  }

  function buildCabinet() {
    const g = new THREE.Group();
    T.box(0.6, 1.3, 0.5, T.lam(0x54646c), 0, 0.65, 0, g);
    for (let i = 0; i < 3; i++) {
      const y = 0.28 + i * 0.4;
      T.box(0.52, 0.34, 0.02, T.lam(0x66787f), 0, y, 0.26, g);
      T.box(0.16, 0.03, 0.03, T.lam(0xb8c0c4), 0, y + 0.08, 0.285, g);
      T.box(0.12, 0.05, 0.008, paperW(), 0, y - 0.03, 0.272, g);
    }
    return g;
  }

  function buildFireExt() {
    const g = new THREE.Group();
    T.cyl(0.09, 0.09, 0.46, T.lam(0xb02020), 0, 0.36, 0, g, 10);
    T.cyl(0.04, 0.06, 0.08, metal(), 0, 0.63, 0, g, 8);
    T.box(0.1, 0.03, 0.04, metalD(), 0.04, 0.68, 0, g);
    T.cyl(0.02, 0.02, 0.3, T.lam(0x2a2a2a), 0.09, 0.5, 0.02, g, 6).rotation.z = 0.5;
    T.box(0.2, 0.03, 0.05, metal(), 0, 0.56, -0.07, g);
    return g;
  }

  function buildBench() {
    const g = new THREE.Group();
    for (let i = 0; i < 3; i++) T.box(1.4, 0.045, 0.12, wood(), 0, 0.44, -0.14 + i * 0.15, g);
    [[-0.55], [0.55]].forEach((q) => { T.box(0.06, 0.44, 0.42, metal(), q[0], 0.22, 0, g); });
    return g;
  }

  function buildSkeleton() {
    const g = new THREE.Group();
    const bone = T.lam(0xd8d2bc);
    T.cyl(0.02, 0.03, 1.2, metal(), 0, 0.6, 0, g, 6);
    T.cyl(0.22, 0.24, 0.03, metalD(), 0, 0.02, 0, g, 12);
    T.sph(0.16, bone, 0, 1.65, 0, g, 10).scale.set(0.9, 1.1, 1);
    T.box(0.14, 0.05, 0.03, T.lam(0x1a1a1a), 0, 1.6, 0.14, g);
    T.cyl(0.035, 0.035, 0.46, bone, 0, 1.36, 0, g, 6);
    for (let i = 0; i < 4; i++) {
      const tor = new THREE.Mesh(new THREE.TorusGeometry(0.16 - i * 0.012, 0.02, 5, 12), bone);
      tor.position.set(0, 1.44 - i * 0.1, 0); tor.rotation.x = PI / 2; tor.scale.set(1, 0.6, 1); g.add(tor);
    }
    T.box(0.36, 0.03, 0.03, bone, 0, 1.45, 0.02, g);
    T.cyl(0.025, 0.025, 0.56, bone, -0.22, 1.12, 0.05, g, 6).rotation.z = 0.12;
    T.cyl(0.025, 0.025, 0.56, bone, 0.22, 1.12, 0.05, g, 6).rotation.z = -0.12;
    T.cyl(0.03, 0.03, 0.42, bone, -0.09, 0.84, 0, g, 6);
    T.cyl(0.03, 0.03, 0.42, bone, 0.09, 0.84, 0, g, 6);
    return g;
  }

  // ── 2장 봉인지 ────────────────────────────────────────
  function buildStele(p) {
    const g = new THREE.Group();
    T.box(1.15, 0.28, 0.62, stone(), 0, 0.14, 0, g);
    T.box(0.95, 0.2, 0.48, T.lam(0x565a54), 0, 0.36, 0, g);
    const slab = T.box(1.0, 1.95, 0.28, T.lam(0x5a5e56), 0, 1.42, 0, g);
    const face = new THREE.Mesh(new THREE.PlaneGeometry(0.86, 1.5), T.texLam(T.stele()));
    face.position.set(0, 1.42, 0.145); g.add(face);
    T.cyl(0.5, 0.5, 0.27, T.lam(0x6c7068), 0, 2.38, 0, g, 14).rotation.x = PI / 2;
    // 이끼
    const r = T.rnd(7);
    for (let i = 0; i < 7; i++) T.box(0.12 + r() * 0.2, 0.04, 0.1, T.lam(0x2c4a30), -0.4 + r() * 0.8, 0.45 + r() * 0.5, 0.15, g);
    // 촛불
    [[-0.72, 0.42], [0.72, 0.42]].forEach((q) => {
      T.cyl(0.05, 0.05, 0.26, T.lam(0xd8d0b8), q[0], 0.42, 0.05, g, 8);
      const fl = T.cone(0.045, 0.16, T.bas(0xffb04a), q[0], 0.64, 0.05, g, 6);
      fl.userData.flame = true;
    });
    g.userData.runeColor = 0xff3a4a;
    const gl = new THREE.Mesh(new THREE.PlaneGeometry(1.6, 2.4), T.sprite(T.glow(), 0xff5040, 0.18, true));
    gl.position.set(0, 1.4, 0.25); g.add(gl);
    g.userData.anim = function (t) { gl.material.opacity = 0.14 + 0.08 * Math.sin(t * 2.3); };
    g.userData.apply = function (st) {
      if (st.inspected) { face.material.emissive = new THREE.Color(0x552020); }
    };
    return g;
  }

  function buildSealStone(p) {
    const g = new THREE.Group();
    const rockM = T.lam(0x565c58);
    const base = T.mesh(new THREE.DodecahedronGeometry(0.42, 0), rockM, 0, 0.28, 0, g);
    base.scale.set(1.15, 0.72, 1.0);
    const st = T.mesh(new THREE.DodecahedronGeometry(0.4, 0), T.lam(0x4a504c), 0, 0.82, 0, g);
    st.scale.set(0.82, 1.25, 0.72);
    const top = T.mesh(new THREE.DodecahedronGeometry(0.3, 0), rockM, 0.03, 1.38, 0, g);
    top.scale.set(0.9, 0.8, 0.8);
    // 밧줄
    const rope = new THREE.Mesh(new THREE.TorusGeometry(0.44, 0.035, 6, 16), T.lam(0xb0965a));
    rope.position.y = 0.78; rope.rotation.x = PI / 2; g.add(rope);
    // 룬
    const runeM = T.sprite(T.runeStone(0xff3a4a), 0xffffff, 0.95, true);
    const rune = new THREE.Mesh(new THREE.PlaneGeometry(0.55, 0.7), runeM);
    rune.position.set(0, 0.86, 0.31); g.add(rune);
    const gl = new THREE.Mesh(new THREE.PlaneGeometry(1.5, 1.5), T.sprite(T.glow(), 0xff3a4a, 0.22, true));
    gl.position.set(0, 0.85, 0.35); g.add(gl);
    g.userData.anim = function (t) { runeM.opacity = 0.7 + 0.25 * Math.sin(t * 2.6 + p.x); gl.material.opacity = 0.16 + 0.1 * Math.sin(t * 2.1 + p.z); };
    g.userData.apply = function (st) {
      if (st.checked) {
        runeM.map = T.runeStone(0x5ce8ff); runeM.needsUpdate = true;
        gl.material.color.setHex(0x5ce8ff);
      }
    };
    return g;
  }

  function buildRopePost(p) {
    const g = new THREE.Group();
    const hgt = 1.25;
    T.cyl(0.055, 0.075, hgt, T.lam(0x4a3624), 0, hgt / 2, 0, g, 7);
    T.cone(0.075, 0.14, T.lam(0x3c2a1a), 0, hgt + 0.06, 0, g, 7);
    for (let i = 0; i < 3; i++) {
      const tor = new THREE.Mesh(new THREE.TorusGeometry(0.07, 0.022, 5, 10), T.lam(0xb0965a));
      tor.position.y = hgt - 0.18 - i * 0.035; tor.rotation.x = PI / 2; g.add(tor);
    }
    // 종이 지전
    const pp = notePlane(0.09, 0.28, T.ofuda('white'), 0xffffff, 0.95);
    pp.position.set(0.1, hgt - 0.35, 0.02); pp.rotation.y = 0.5; g.add(pp);
    g.userData.anim = function (t) { pp.rotation.z = Math.sin(t * 1.8 + p.x) * 0.18; };
    return g;
  }

  function buildRope(p) {
    const g = new THREE.Group();
    const x1 = p.x1 * WG.U.CELL, z1 = p.z1 * WG.U.CELL, x2 = p.x2 * WG.U.CELL, z2 = p.z2 * WG.U.CELL;
    const y = p.y != null ? p.y : 1.72;
    const mx = (x1 + x2) / 2, mz = (z1 + z2) / 2;
    g.position.set(mx - p.x * WG.U.CELL, 0, mz - p.z * WG.U.CELL);
    // 처지는 곡선 (QuadraticBezier + Tube)
    const a = new THREE.Vector3(x1 - mx, y, z1 - mz);
    const b = new THREE.Vector3(x2 - mx, y, z2 - mz);
    const mid = new THREE.Vector3(0, y - 0.32, 0);
    const curve = new THREE.QuadraticBezierCurve3(a, mid, b);
    const tube = new THREE.Mesh(new THREE.TubeGeometry(curve, 14, 0.05, 5, false), T.lam(0xb0965a));
    g.add(tube);
    const tube2 = new THREE.Mesh(new THREE.TubeGeometry(curve, 14, 0.022, 4, false), T.lam(0x6a5630));
    tube2.position.y = 0.045; g.add(tube2);
    // 부적 / 지전 늘어뜨리기
    const papers = [];
    const len = Math.hypot(x2 - x1, z2 - z1);
    const n = Math.max(2, Math.floor(len / 0.75));
    for (let i = 0; i < n; i++) {
      const t = (i + 0.5) / n;
      const pt = curve.getPoint(t);
      const kind = i % 3 === 1 ? 'red' : 'white';
      const w = kind === 'red' ? 0.17 : 0.1, h = kind === 'red' ? 0.42 : 0.3;
      const pp = notePlane(w, h, T.ofuda(kind), 0xffffff, 0.95);
      pp.position.set(pt.x, pt.y - h / 2 - 0.03, pt.z);
      pp.rotation.y = Math.atan2(x2 - x1, z2 - z1) + (i % 2 ? 0.15 : -0.15);
      g.add(pp); papers.push(pp);
    }
    g.userData.anim = function (t) {
      for (let i = 0; i < papers.length; i++) papers[i].rotation.z = Math.sin(t * 1.6 + i * 0.9) * 0.16;
      tube.material.emissive = tube.material.emissive || new THREE.Color(0);
    };
    return g;
  }

  function buildLantern(p) {
    const g = new THREE.Group();
    const col = p.color || 0x7fe8ff;
    if (p.floating) {
      T.sph(0.2, T.bas(col), 0, 0, 0, g, 10);
      const glow = new THREE.Mesh(new THREE.PlaneGeometry(1.8, 1.8), T.sprite(T.glow(), col, 0.35, true));
      glow.position.y = 0; g.add(glow); glow.userData.billboard = true;
      const ring = new THREE.Mesh(new THREE.TorusGeometry(0.24, 0.025, 5, 14), T.lam(0x2a2a3a));
      ring.rotation.x = PI / 2; g.add(ring);
      g.position.y = 1.55;
      g.userData.anim = function (t) { g.position.y = 1.55 + Math.sin(t * 1.1 + p.x) * 0.12; ring.rotation.z = t * 0.4; };
      return g;
    }
    // 석등
    T.box(0.44, 0.14, 0.44, stone(), 0, 0.07, 0, g);
    T.cyl(0.1, 0.14, 0.72, stone(), 0, 0.5, 0, g, 7);
    T.box(0.4, 0.36, 0.4, T.lam(0x4a4e48), 0, 1.04, 0, g);
    const core = T.box(0.28, 0.24, 0.29, T.bas(col), 0, 1.04, 0, g);
    T.cone(0.42, 0.28, T.lam(0x3a3e38), 0, 1.36, 0, g, 4).rotation.y = PI / 4;
    const glow = new THREE.Mesh(new THREE.PlaneGeometry(2.0, 2.0), T.sprite(T.glow(), col, 0.3, true));
    glow.position.y = 1.05; g.add(glow); glow.userData.billboard = true;
    g.userData.anim = function (t) { glow.material.opacity = 0.24 + 0.1 * Math.sin(t * 4 + p.x); core.scale.y = 0.92 + Math.sin(t * 9 + p.z) * 0.08; };
    return g;
  }

  function buildLog(p) {
    const g = new THREE.Group();
    const m = T.lam(0x4a3826), m2 = T.lam(0x6a5236);
    const c = T.cyl(0.28, 0.28, 1.7, m, 0, 0.32, 0, g, 10); c.rotation.z = PI / 2;
    T.cyl(0.281, 0.281, 0.04, m2, -0.84, 0.32, 0, g, 10).rotation.z = PI / 2;
    T.cyl(0.281, 0.281, 0.04, m2, 0.84, 0.32, 0, g, 10).rotation.z = PI / 2;
    T.box(0.5, 0.05, 0.42, T.lam(0x2c4a30), 0.2, 0.62, 0.05, g);
    // 버섯
    [[-0.5, 0.55], [0.55, 0.5]].forEach((q) => { T.cyl(0.02, 0.02, 0.09, T.lam(0xd8d0b8), q[0], 0.58, 0.2, g, 5); T.cone(0.08, 0.06, T.bas(0xc45a6a), q[0], 0.65, 0.2, g, 8); });
    return g;
  }

  function buildRock(p) {
    const g = new THREE.Group();
    const r = T.rnd(Math.floor((p.x || 1) * 31));
    const m = T.mesh(new THREE.DodecahedronGeometry(0.5, 0), T.lam(0x4c5450), 0, 0.32, 0, g);
    m.scale.set(1.1 + r() * 0.6, 0.7 + r() * 0.4, 1.0 + r() * 0.4);
    m.rotation.y = r() * 3;
    const m2 = T.mesh(new THREE.DodecahedronGeometry(0.24, 0), T.lam(0x3e4642), 0.45, 0.14, 0.25, g);
    m2.rotation.y = r() * 3;
    T.box(0.5, 0.05, 0.4, T.lam(0x29422c), -0.1, 0.6, 0, g);
    return g;
  }

  function buildGraveStick(p) {
    const g = new THREE.Group();
    T.cyl(0.035, 0.045, 1.25, T.lam(0x4a3624), 0, 0.62, 0, g, 6);
    T.box(0.52, 0.045, 0.045, T.lam(0x4a3624), 0, 0.86, 0, g);
    [[-0.24, 0.86], [0.24, 0.86], [0, 0.86]].forEach((q) => {
      const s = notePlane(0.12, 0.42, T.ofuda('white'), 0xffffff, 0.92);
      s.position.set(q[0], q[1] - 0.24, 0.03); g.add(s); s.userData.sway = true;
    });
    T.cyl(0.14, 0.16, 0.12, stone(), 0, 0.06, 0, g, 8);
    g.userData.anim = function (t) { g.children.forEach((c, i) => { if (c.userData.sway) c.rotation.z = Math.sin(t * 2 + i) * 0.22; }); };
    return g;
  }

  // ── 포털 / 제단 / 스테이션 ─────────────────────────────
  function buildPortal(p) {
    const g = new THREE.Group();
    const col = p.color || 0x8f5bff;
    // 어두운 문틀
    const frame = new THREE.Mesh(new THREE.TorusGeometry(1.0, 0.09, 8, 40), T.lam(0x120a18));
    g.add(frame);
    const ring = new THREE.Mesh(new THREE.TorusGeometry(0.9, 0.045, 8, 40), T.bas(col));
    g.add(ring);
    const ring2 = new THREE.Mesh(new THREE.TorusGeometry(0.98, 0.014, 6, 40), T.bas(0xffffff));
    g.add(ring2);
    const ring3 = new THREE.Mesh(new THREE.TorusGeometry(0.72, 0.02, 6, 36), T.bas(col));
    g.add(ring3);
    const swirlM = T.sprite(T.spiral(col), 0xffffff, 0.75, true);
    const swirl = new THREE.Mesh(new THREE.CircleGeometry(0.86, 30), swirlM);
    swirl.position.z = 0.012; g.add(swirl);
    const glowM = T.sprite(T.glow(), col, 0.26, true);
    const glow = new THREE.Mesh(new THREE.PlaneGeometry(1.9, 1.9), glowM);
    glow.position.z = -0.03; g.add(glow);
    // 문턱 / 룬
    const base = T.box(0.9, 0.06, 0.5, T.lam(0x1a1220), 0, -0.98, 0.05, g);
    const runeM = T.sprite(T.runeRing(col), 0xffffff, 0.4, true);
    const rune = new THREE.Mesh(new THREE.PlaneGeometry(1.7, 1.7), runeM);
    rune.rotation.x = -PI / 2; rune.position.set(0, -0.95, 0.1); g.add(rune);
    const shards = [];
    for (let i = 0; i < 9; i++) {
      const s2 = T.box(0.06, 0.16, 0.02, T.bas(col), 0, 0, 0.05, g);
      shards.push(s2);
    }
    g.userData.anim = function (t, dt) {
      ring.rotation.z = t * 0.55; ring2.rotation.z = -t * 0.8; ring3.rotation.z = t * 1.15;
      swirl.rotation.z = -t * 1.0;
      swirlM.opacity = 0.62 + Math.sin(t * 4) * 0.14;
      glowM.opacity = 0.2 + Math.sin(t * 2.5) * 0.08;
      rune.rotation.z = t * 0.3;
      runeM.opacity = 0.28 + Math.sin(t * 3) * 0.1;
      for (let i = 0; i < shards.length; i++) {
        const a = t * 0.9 + i * 0.72;
        const rr = 0.9 + Math.sin(t * 1.3 + i) * 0.07;
        shards[i].position.set(Math.cos(a) * rr, Math.sin(a) * rr, 0.06);
        shards[i].rotation.z = a;
      }
    };
    void base;
    return g;
  }

  function makeFlame(color, scale) {
    const g = new THREE.Group();
    const c1 = color || 0xff9a3a;
    const f1 = T.cone(0.14, 0.5, T.bas(c1), 0, 0.25, 0, g, 7);
    const f2 = T.cone(0.09, 0.38, T.bas(0xffe08a), 0.04, 0.33, 0.03, g, 6);
    const f3 = T.cone(0.08, 0.3, T.bas(c1), -0.07, 0.24, -0.04, g, 6);
    f3.rotation.z = 0.25;
    const glow = new THREE.Mesh(new THREE.PlaneGeometry(1.8, 1.8), T.sprite(T.glow(), c1, 0.45, true));
    glow.position.y = 0.25; g.add(glow); glow.userData.billboard = true;
    const core = new THREE.Mesh(new THREE.PlaneGeometry(0.7, 0.7), T.sprite(T.glow(), 0xfff0c0, 0.6, true));
    core.position.y = 0.25; g.add(core); core.userData.billboard = true;
    if (scale) g.scale.setScalar(scale);
    g.userData.anim = function (t) {
      f1.scale.y = 0.85 + Math.sin(t * 11) * 0.16; f2.scale.y = 0.8 + Math.sin(t * 13 + 1) * 0.2; f3.scale.y = 0.85 + Math.sin(t * 9 + 2) * 0.18;
      f1.rotation.z = Math.sin(t * 7) * 0.12; f2.rotation.z = Math.cos(t * 8) * 0.1;
      glow.material.opacity = 0.35 + Math.sin(t * 8) * 0.1;
    };
    return g;
  }

  function buildAltar(p) {
    const g = new THREE.Group();
    // 석제 제단
    T.box(1.2, 0.14, 0.86, stone(), 0, 0.07, 0, g);
    T.box(0.98, 0.62, 0.66, T.lam(0x5a5e58), 0, 0.45, 0, g);
    T.box(1.16, 0.07, 0.82, T.lam(0x6e726a), 0, 0.79, 0, g);
    // 붉은 천
    T.box(1.0, 0.02, 0.7, T.lam(0x6a1c2a), 0, 0.835, 0, g);
    T.box(0.7, 0.5, 0.02, T.lam(0x5a1624), 0, 0.58, 0.345, g);
    // 화로
    T.cyl(0.26, 0.16, 0.2, T.lam(0x2a2622), 0, 0.95, 0, g, 12);
    T.cyl(0.22, 0.22, 0.03, T.lam(0x141210), 0, 1.04, 0, g, 12);
    // 혼불 (초기엔 꺼짐)
    const flame = makeFlame(p.color || 0x6fe8ff, 1.0);
    flame.position.set(0, 1.04, 0); flame.visible = false; g.add(flame);
    // 촛대 & 부적
    [[-0.42, 0.2], [0.42, 0.2], [-0.42, -0.18], [0.42, -0.18]].forEach((q) => {
      T.cyl(0.035, 0.04, 0.2, T.lam(0xd8d0b8), q[0], 0.95, q[1], g, 7);
      T.cone(0.035, 0.11, T.bas(0xffb04a), q[0], 1.12, q[1], g, 5);
    });
    const of1 = notePlane(0.16, 0.4, T.ofuda('red'), 0xffffff, 0.95);
    of1.position.set(0, 0.68, 0.36); g.add(of1);
    const glow = new THREE.Mesh(new THREE.PlaneGeometry(2.6, 2.6), T.sprite(T.glow(), p.color || 0x6fe8ff, 0.0, true));
    glow.position.set(0, 1.15, 0); g.add(glow); glow.userData.billboard = true;
    // 바닥 룬
    const ringM = T.sprite(T.runeRing(p.color || 0x6fe8ff), 0xffffff, 0.55, true);
    const ring = new THREE.Mesh(new THREE.PlaneGeometry(1.9, 1.9), ringM);
    ring.rotation.x = -PI / 2; ring.position.y = 0.02; g.add(ring);
    g.userData.flame = flame; g.userData.glow = glow; g.userData.ring = ringM;
    g.userData.anim = function (t) { ring.rotation.z = t * 0.25; ringM.opacity = flame.visible ? 0.65 + Math.sin(t * 3) * 0.15 : 0.18; };
    g.userData.apply = function (st) {
      if (st.lit) { flame.visible = true; glow.material.opacity = 0.42; }
    };
    if (p.lit) g.userData.apply({ lit: true });
    return g;
  }

  function buildStation(p) {
    const g = new THREE.Group();
    const isBreaker = p.variant === 'breaker';
    const col = 0x5ce8e0;
    const indicatorMats = [];
    if (isBreaker) {
      // 배전반 (대형 캐비닛)
      T.box(1.1, 0.12, 0.62, metalD(), 0, 0.06, 0, g);
      T.box(0.98, 1.48, 0.5, T.lam(0x3c4c52), 0, 0.86, 0, g);
      T.box(0.86, 1.3, 0.03, T.lam(0x51646c), 0, 0.86, 0.26, g);
      T.box(0.7, 0.26, 0.02, T.lam(0x182024), 0, 1.32, 0.275, g);
      // 계기판 원들
      for (let i = 0; i < 3; i++) {
        const d = T.mesh(new THREE.CircleGeometry(0.075, 14), T.bas(0x8ad8c8), -0.22 + i * 0.22, 1.32, 0.29, g);
        T.mesh(new THREE.TorusGeometry(0.08, 0.014, 5, 14), metal(), d.position.x, 1.32, 0.29, g);
      }
      // 표시등
      for (let i = 0; i < 4; i++) {
        const mm = T.bas(0x5a1010);
        T.sph(0.032, mm, -0.27 + i * 0.18, 1.06, 0.285, g, 8); indicatorMats.push(mm);
      }
      // 레버
      const lever = new THREE.Group(); lever.position.set(0.12, 0.72, 0.29); g.add(lever);
      T.box(0.05, 0.34, 0.05, T.lam(0xa83030), 0, -0.14, 0.04, lever);
      T.sph(0.06, T.lam(0xc8c8c0), 0, -0.3, 0.06, lever, 8);
      lever.rotation.x = 0.9;
      g.userData.lever = lever;
      // 케이블
      [[-0.3, 1.6], [-0.15, 1.63], [0.1, 1.6]].forEach((q) => { T.cyl(0.035, 0.035, 0.8, T.lam(0x15181a), q[0], q[1], -0.05, g, 6); });
      T.box(0.66, 0.09, 0.02, T.lam(0xd8cfa8), 0, 0.46, 0.275, g);
      T.box(0.56, 0.03, 0.02, T.lam(0x2a2620), 0, 0.46, 0.29, g);
    } else {
      // 퇴마 제단
      T.box(1.2, 0.16, 0.82, stone(), 0, 0.08, 0, g);
      T.box(0.96, 0.72, 0.62, T.lam(0x55595a), 0, 0.52, 0, g);
      T.box(1.16, 0.08, 0.8, T.lam(0x6c7070), 0, 0.92, 0, g);
      T.box(1.0, 0.025, 0.7, T.lam(0x27402c), 0, 0.96, 0, g);
      // 촛불 4개 + 향로 + 부적
      const flame = makeFlame(0xffc04a, 0.7); flame.position.set(0, 1.0, 0); g.add(flame);
      T.cyl(0.2, 0.14, 0.14, T.lam(0x2a2622), 0, 1.03, 0, g, 12);
      [[-0.46, 0.22], [0.46, 0.22], [-0.46, -0.24], [0.46, -0.24]].forEach((q) => {
        T.cyl(0.035, 0.04, 0.22, T.lam(0xd8d0b8), q[0], 1.04, q[1], g, 7);
        T.cone(0.035, 0.11, T.bas(0xffb04a), q[0], 1.22, q[1], g, 5);
      });
      for (let i = 0; i < 3; i++) {
        const of = notePlane(0.18, 0.44, T.ofuda(i === 1 ? 'red' : 'white'), 0xffffff, 0.95);
        of.position.set(-0.3 + i * 0.3, 0.72, 0.325); of.rotation.z = (i - 1) * 0.08; g.add(of);
      }
      for (let i = 0; i < 3; i++) {
        const mm = T.bas(0x4a3a10);
        T.sph(0.05, mm, -0.36 + i * 0.36, 0.98, 0.3, g, 8); indicatorMats.push(mm);
      }
      g.userData.lever = null;
    }
    const glow = new THREE.Mesh(new THREE.PlaneGeometry(2.6, 2.6), T.sprite(T.glow(), col, 0.0, true));
    glow.position.set(0, 1.0, 0.1); g.add(glow); glow.userData.billboard = true;
    const ringM = T.sprite(T.runeRing(col), 0xffffff, 0.2, true);
    const ring = new THREE.Mesh(new THREE.PlaneGeometry(2.0, 2.0), ringM);
    ring.rotation.x = -PI / 2; ring.position.y = 0.025; g.add(ring);
    g.userData.anim = function (t) { ring.rotation.z = t * 0.3; };
    g.userData.apply = function (st) {
      if (st.active) {
        indicatorMats.forEach((mm) => mm.color.setHex(0x5cffb0));
        glow.material.opacity = 0.42; ringM.opacity = 0.7;
        if (g.userData.lever) g.userData.lever.rotation.x = -0.9;
      }
    };
    return g;
  }

  function buildBreaker(p) {
    const g = new THREE.Group();
    T.box(0.78, 0.96, 0.2, T.lam(0x4a5a60), 0, 0, 0, g);
    T.box(0.68, 0.82, 0.03, T.lam(0x64777e), 0, 0, 0.11, g);
    T.box(0.5, 0.18, 0.02, T.lam(0x141a1c), 0, 0.24, 0.13, g);
    const ind = T.bas(0xc03024); T.sph(0.04, ind, -0.2, -0.18, 0.13, g, 8); T.sph(0.04, T.bas(0x4a3a12), 0.2, -0.18, 0.13, g, 8);
    const lever = new THREE.Group(); lever.position.set(0, -0.02, 0.13); g.add(lever);
    T.box(0.06, 0.36, 0.06, T.lam(0xb83a2a), 0, -0.15, 0.05, lever);
    T.sph(0.055, T.lam(0xc8c8c0), 0, -0.32, 0.07, lever, 8);
    lever.rotation.x = 0.85; g.userData.lever = lever;
    T.box(0.56, 0.02, 0.02, T.lam(0x2a2620), 0, -0.36, 0.125, g);
    T.cyl(0.035, 0.035, 0.5, T.lam(0x15181a), -0.22, -0.7, -0.02, g, 6);
    T.cyl(0.035, 0.035, 0.5, T.lam(0x15181a), 0.1, -0.7, -0.02, g, 6);
    const glow = new THREE.Mesh(new THREE.PlaneGeometry(1.6, 1.6), T.sprite(T.glow(), 0x6fe8ff, 0.1, true));
    glow.position.z = 0.2; g.add(glow);
    g.userData.apply = function (st) {
      if (st.power) { ind.color.setHex(0x5cffb0); lever.rotation.x = -0.85; glow.material.opacity = 0.38; }
    };
    g.userData.anim = function (t) { if (!g.userData.powerOn) glow.material.opacity = 0.08 + 0.05 * Math.sin(t * 3); };
    return g;
  }

  function buildSign(p) {
    const g = new THREE.Group();
    const w = p.w || 2.0, h = p.h || 0.5;
    T.box(w + 0.08, h + 0.08, 0.05, T.lam(0x1a2420), 0, 0, 0, g);
    const pl = new THREE.Mesh(new THREE.PlaneGeometry(w, h), T.sprite(T.sign(p.text || '', p.color || '#8fe6cc'), 0xffffff, 1, false));
    pl.position.z = 0.03; g.add(pl);
    return g;
  }

  function buildPipe() {
    const g = new THREE.Group();
    T.cyl(0.07, 0.07, 2.6, T.lam(0x46545a), 0, 1.3, 0, g, 8);
    T.cyl(0.09, 0.09, 0.14, metal(), 0, 0.6, 0, g, 8);
    T.cyl(0.09, 0.09, 0.14, metal(), 0, 1.8, 0, g, 8);
    T.box(0.5, 0.08, 0.08, T.lam(0x3a464c), 0.22, 2.4, 0, g);
    return g;
  }

  function buildEmergency(p) {
    const g = new THREE.Group();
    T.box(0.34, 0.16, 0.14, T.lam(0x2a2020), 0, 0, 0, g);
    const dome = T.sph(0.11, T.bas(0xff2a2a), 0, 0.02, 0.09, g, 10); dome.scale.set(1.2, 0.9, 0.9);
    const glow = new THREE.Mesh(new THREE.PlaneGeometry(1.8, 1.8), T.sprite(T.glow(), 0xff3a3a, 0.34, true));
    glow.position.z = 0.15; g.add(glow);
    g.userData.anim = function (t) {
      const v = 0.55 + 0.45 * Math.sin(t * 3.4 + p.x);
      glow.material.opacity = 0.16 + 0.26 * v; dome.material.color.setRGB(1, 0.12 + 0.12 * v, 0.12);
    };
    return g;
  }

  function buildPuddle(p) {
    const g = new THREE.Group();
    const m = new THREE.MeshBasicMaterial({ color: 0x243a48, transparent: true, opacity: 0.55, depthWrite: false });
    const pl = new THREE.Mesh(new THREE.CircleGeometry(0.85, 20), m);
    pl.rotation.x = -PI / 2; pl.position.y = 0.012; pl.scale.set(1.3, 0.85, 1); g.add(pl);
    return g;
  }

  function buildRune(p) {
    const g = new THREE.Group();
    const m = T.sprite(T.runeRing(p.color || 0xff3a6a), 0xffffff, 0.7, true);
    const pl = new THREE.Mesh(new THREE.PlaneGeometry(2.2, 2.2), m);
    pl.rotation.x = -PI / 2; g.add(pl);
    g.userData.anim = function (t) { pl.rotation.z = t * 0.35; m.opacity = 0.5 + 0.2 * Math.sin(t * 2.4); };
    return g;
  }

  function buildLane(p) {
    const g = new THREE.Group();
    const len = Math.abs(p.x2 - p.x1) * WG.U.CELL;
    const n = Math.floor(len / 0.42);
    const red = T.bas(0xd84848), wht = T.bas(0xe8e4dc), blue = T.bas(0x4878d8);
    for (let i = 0; i <= n; i++) {
      const x = -len / 2 + (i / n) * len;
      const mm = i % 3 === 0 ? blue : (i % 3 === 1 ? wht : red);
      const s = T.sph(0.1, mm, x, 0, 0, g, 8); s.scale.set(1.15, 0.9, 0.9);
    }
    return g;
  }

  function buildLifeRing() {
    const g = new THREE.Group();
    const r = new THREE.Mesh(new THREE.TorusGeometry(0.34, 0.1, 8, 20), T.lam(0xd85a3a));
    r.position.z = 0.04; g.add(r);
    for (let i = 0; i < 4; i++) {
      const b = T.box(0.11, 0.13, 0.11, T.lam(0xe8e2d4), Math.cos(i * PI / 2 + PI / 4) * 0.34, Math.sin(i * PI / 2 + PI / 4) * 0.34, 0.1, g);
      b.rotation.z = i * PI / 2 + PI / 4;
    }
    T.box(0.06, 0.16, 0.04, metal(), 0, 0.44, 0.03, g);
    return g;
  }

  function buildBleacher() {
    const g = new THREE.Group();
    for (let s = 0; s < 3; s++) {
      T.box(0.9, 0.09, 0.42, T.lam(0x6a5a44), 0, 0.32 + s * 0.34, -0.42 + s * 0.42, g);
      T.box(0.9, 0.3, 0.05, T.lam(0x4a5058), 0, 0.18 + s * 0.34, -0.2 + s * 0.42, g);
    }
    T.box(0.06, 1.2, 1.2, metal(), -0.42, 0.6, 0.05, g);
    T.box(0.06, 1.2, 1.2, metal(), 0.42, 0.6, 0.05, g);
    return g;
  }


  // ── 벽면 디테일 소품 (디테일 업) ────────────────────────
  function buildPoster(p) {
    const g = new THREE.Group();
    const w = p.w || 0.6, h = p.h || 0.8;
    const kind = p.variant || 'notice';
    const tex = T.mkTex(160, 220, function (x, tw, th) {
      const paper = kind === 'talisman' ? '#e6d9a8' : (kind === 'blood' ? '#cfc6b4' : '#ddd6c2');
      x.fillStyle = paper; x.fillRect(0, 0, tw, th);
      const r = T.rnd(31 + kind.length);
      if (kind === 'notice') {
        x.fillStyle = '#243a2c'; x.font = '700 18px "Noto Sans CJK KR", sans-serif'; x.textAlign = 'center';
        x.fillText('학급 안내', tw / 2, 30);
        x.strokeStyle = 'rgba(30,40,30,.5)'; x.lineWidth = 2; x.strokeRect(8, 8, tw - 16, th - 16);
        x.fillStyle = 'rgba(40,40,40,.6)';
        for (let i = 0; i < 9; i++) x.fillRect(18, 52 + i * 16, tw - 36 - r() * 30, 3);
      } else if (kind === 'wanted') {
        x.fillStyle = '#b8342a'; x.font = '800 16px "Noto Sans CJK KR", sans-serif'; x.textAlign = 'center';
        x.fillText('찾습니다', tw / 2, 26);
        x.fillStyle = 'rgba(30,20,20,.7)'; x.fillRect(tw / 2 - 30, 38, 60, 74);
        x.fillStyle = 'rgba(30,25,25,.55)';
        for (let i = 0; i < 6; i++) x.fillRect(16, 126 + i * 12, tw - 32 - r() * 24, 3);
      } else if (kind === 'blood') {
        // 종이 위에 번진 핏자국 + 손글씨 (통짜 빨강 판때기가 아니게)
        for (let i = 0; i < 16; i++) {
          x.fillStyle = 'rgba(90,8,12,' + (0.08 + r() * 0.3) + ')';
          x.beginPath(); x.arc(r() * tw, r() * th, 2 + r() * 14, 0, 7); x.fill();
        }
        for (let i = 0; i < 4; i++) {
          x.strokeStyle = 'rgba(110,12,16,' + (0.3 + r() * 0.35) + ')'; x.lineWidth = 3 + r() * 5;
          const sx = r() * tw, sy = 20 + r() * th * 0.3;
          x.beginPath(); x.moveTo(sx, sy); x.lineTo(sx + (r() - 0.5) * 20, sy + 40 + r() * 80); x.stroke();
        }
        x.fillStyle = '#3a0a0c'; x.font = '800 20px "Nanum Pen Script", "Noto Sans CJK KR", sans-serif'; x.textAlign = 'center';
        x.fillText('열지 마', tw / 2, th / 2 + 8);
      } else {
        // 부적
        x.strokeStyle = '#9c1c24'; x.lineWidth = 4;
        x.beginPath(); x.moveTo(tw / 2, 18); x.lineTo(tw / 2, th - 18);
        x.moveTo(30, 54); x.lineTo(tw - 30, 54); x.moveTo(38, 130); x.lineTo(tw - 38, 130); x.stroke();
        x.beginPath(); x.arc(tw / 2, 92, 22, 0, 7); x.stroke();
      }
      // 낡음
      for (let i = 0; i < 10; i++) { x.fillStyle = 'rgba(80,60,30,' + (0.04 + r() * 0.1) + ')'; x.beginPath(); x.arc(r() * tw, r() * th, 2 + r() * 9, 0, 7); x.fill(); }
    });
    const pl = new THREE.Mesh(new THREE.PlaneGeometry(w, h), T.std(tex, { roughness: 0.95, metalness: 0.0, bump: false, side: THREE.DoubleSide }));
    pl.position.z = 0.01; pl.receiveShadow = true; g.add(pl);
    g.userData.anim = function (t) { pl.rotation.z = Math.sin(t * 0.9 + p.x) * 0.012; };
    return g;
  }

  function buildHoseBox(p) {
    const g = new THREE.Group();
    T.box(0.5, 0.62, 0.18, T.lam(0x5c1a16), 0, 0, 0, g);
    T.box(0.44, 0.54, 0.02, T.lam(0x7a241c), 0, 0, 0.1, g);
    const ring = new THREE.Mesh(new THREE.TorusGeometry(0.07, 0.025, 6, 12), T.lam(0x7a7462));
    ring.position.set(0, -0.04, 0.12); g.add(ring);
    T.box(0.3, 0.04, 0.03, T.lam(0xb8b09c), 0, 0.24, 0.105, g);
    T.box(0.07, 0.12, 0.018, T.lam(0xd8d0b8), 0.14, 0.16, 0.105, g);
    return g;
  }

  function buildBucket(p) {
    const g = new THREE.Group();
    T.cyl(0.19, 0.15, 0.34, T.lam(0x3a6a4a), 0, 0.17, 0, g, 10);
    T.cyl(0.2, 0.2, 0.03, T.lam(0x2a4a34), 0, 0.35, 0, g, 10);
    const h = T.mesh(new THREE.TorusGeometry(0.19, 0.012, 4, 14, Math.PI), T.lam(0x8a8f88), 0, 0.36, 0, g);
    h.rotation.y = PI / 2;
    const mop = T.cyl(0.02, 0.02, 1.1, T.lam(0x6a5236), 0.16, 0.6, 0.05, g, 5);
    mop.rotation.z = -0.25;
    T.box(0.14, 0.18, 0.1, T.lam(0x9a9480), 0.3, 0.1, 0.05, g);
    return g;
  }

  function buildChairStack(p) {
    const g = new THREE.Group();
    for (let i = 0; i < 4; i++) {
      const c = new THREE.Group(); c.position.y = i * 0.16; c.rotation.y = i * 0.12; g.add(c);
      T.box(0.44, 0.045, 0.42, wood(), 0, 0.44, 0, c);
      T.box(0.44, 0.36, 0.04, wood(), 0, 0.64, 0.19, c);
      [[-0.18, -0.17], [0.18, -0.17], [-0.18, 0.17], [0.18, 0.17]].forEach(function (q) { T.box(0.032, 0.44, 0.032, metal(), q[0], 0.22, q[1], c); });
    }
    return g;
  }

  function buildStartBlock() {
    const g = new THREE.Group();
    T.box(0.44, 0.08, 0.34, T.lam(0x8a929a), 0, 0.3, 0, g);
    T.box(0.1, 0.26, 0.12, T.lam(0x4a525a), 0, 0.15, 0, g);
    T.box(0.06, 0.12, 0.28, T.lam(0xc8c0b0), 0, 0.38, -0.04, g).rotation.x = 0.4;
    return g;
  }

  function buildVent(p) {
    const g = new THREE.Group();
    T.box(0.6, 0.4, 0.06, T.lam(0x4a5258), 0, 0, 0, g);
    for (let i = 0; i < 5; i++) T.box(0.5, 0.03, 0.02, T.lam(0x2a3034), 0, -0.13 + i * 0.065, 0.04, g);
    for (let i = 0; i < 4; i++) T.sph(0.014, T.lam(0x8a9298), -0.26 + (i % 2) * 0.52, 0.16 - Math.floor(i / 2) * 0.32, 0.04, g, 5);
    return g;
  }

  function buildHangingPaper(p) {
    const g = new THREE.Group();
    T.cyl(0.006, 0.006, 0.5, metalD(), 0, 0.25, 0, g, 3);
    for (let i = 0; i < 3; i++) {
      const kind = i % 2 ? 'red' : 'white';
      const pp = notePlane(0.11, 0.34, T.ofuda(kind), 0xffffff, 0.95);
      pp.position.set((i - 1) * 0.13, -0.02 - i * 0.02, 0); g.add(pp);
      pp.userData.sway = i;
    }
    g.userData.anim = function (t) { g.children.forEach(function (c) { if (c.userData.sway != null) c.rotation.z = Math.sin(t * 1.4 + c.userData.sway) * 0.25; }); };
    return g;
  }

  // ══════════ 한국 학교 고증 소품 ══════════
  // 신발장 (현관·실내화장)
  function buildShoeCabinet(p) {
    const g = new THREE.Group();
    const w = p.w || 1.05, h = p.h || 1.92, d = 0.42;
    const body = T.lam(p.tint || 0x54646a), inner = T.lam(0x232c30), edge = T.lam(0x76888c);
    T.box(w, h, d, body, 0, h / 2, 0, g);
    T.box(w + 0.04, 0.06, d + 0.04, edge, 0, h, 0, g);
    T.box(w + 0.02, 0.04, d + 0.02, edge, 0, 0.03, 0, g);
    const cols = 3, rows = 5;
    const cw = (w - 0.08) / cols, chh = (h - 0.16) / rows;
    const r = T.rnd(Math.floor((p.x || 1) * 17 + (p.z || 1) * 31));
    for (let rr2 = 0; rr2 < rows; rr2++) for (let cc = 0; cc < cols; cc++) {
      const x0 = -w / 2 + 0.04 + cw * (cc + 0.5);
      const y0 = 0.1 + chh * (rr2 + 0.5);
      // 칸 안쪽
      T.box(cw - 0.035, chh - 0.03, 0.03, inner, x0, y0, d / 2 - 0.01, g);
      // 실내화 (흰 고무신) — 칸마다 한 켤레
      if (r() > 0.28) {
        const shoeM = T.lam(r() > 0.82 ? 0x7a6a5c : 0xe2e0d4);
        const sy = y0 - chh * 0.24;
        const s1 = T.sph(0.055, shoeM, x0 - 0.045, sy, d / 2 + 0.035, g, 7); s1.scale.set(0.9, 0.6, 1.5);
        const s2 = T.sph(0.055, shoeM, x0 + 0.035, sy, d / 2 + 0.05, g, 7); s2.scale.set(0.9, 0.6, 1.5);
      }
      // 이름표
      if (r() > 0.55) {
        const nm = T.box(0.09, 0.045, 0.004, T.lam(0xe8e2cc), x0, y0 + chh * 0.3, d / 2 + 0.022, g);
        nm.rotation.z = (r() - 0.5) * 0.3;
      }
    }
    // 문 손잡이 / 자물쇠
    T.box(0.03, 0.12, 0.03, T.lam(0xa8b0b4), 0, h * 0.46, d / 2 + 0.04, g);
    // 상단 안내판
    T.box(w * 0.8, 0.16, 0.02, T.lam(0x8a7a52), 0, h + 0.14, 0.01, g);
    return g;
  }

  // 복도 게시판
  function buildBulletin(p) {
    const g = new THREE.Group();
    const w = p.w || 1.5, h = p.h || 0.96;
    T.box(w + 0.1, h + 0.1, 0.06, T.lam(0x3a2c1c), 0, 0, 0.01, g);
    const tex = T.bulletin();
    const pl = new THREE.Mesh(new THREE.PlaneGeometry(w, h), T.texLam(tex));
    pl.position.z = 0.045; g.add(pl);
    // 유리 반사
    const gl = new THREE.Mesh(new THREE.PlaneGeometry(w, h), T.sprite(T.glow(), 0x9ac8e0, 0.07, true));
    gl.position.z = 0.052; g.add(gl);
    return g;
  }

  // 급훈 / 교실 명패
  function buildMotto(p) {
    const g = new THREE.Group();
    const w = p.w || 1.8, h = p.h || 0.42;
    const tex = T.motto(p.text || '바르게 · 새롭게 · 함께');
    T.box(w + 0.06, h + 0.06, 0.05, T.lam(0x2c1f12), 0, 0, 0.005, g);
    const pl = new THREE.Mesh(new THREE.PlaneGeometry(w, h), T.texLam(tex));
    pl.position.z = 0.04; g.add(pl);
    return g;
  }

  // 우산꽂이
  function buildUmbrellaStand(p) {
    const g = new THREE.Group();
    const m = T.lam(0x5a666c);
    T.cyl(0.16, 0.14, 0.52, m, 0, 0.26, 0, g, 10);
    T.cyl(0.17, 0.17, 0.03, T.lam(0x8a969a), 0, 0.53, 0, g, 10);
    const r = T.rnd(Math.floor((p.x || 3) * 13));
    for (let i = 0; i < 4; i++) {
      const a = r() * 6.28, rr2 = r() * 0.09;
      const um = T.cyl(0.022, 0.018, 0.72, T.lam([0x1c2a3a, 0x3a1c24, 0x22262a, 0x2a3a2c][i % 4]), Math.cos(a) * rr2, 0.62, Math.sin(a) * rr2, g, 5);
      um.rotation.z = (r() - 0.5) * 0.22; um.rotation.x = (r() - 0.5) * 0.2;
      const hd = new THREE.Mesh(new THREE.TorusGeometry(0.05, 0.012, 4, 10, Math.PI), T.lam(0x9a8a6a));
      hd.position.set(um.position.x + 0.05, 1.0, um.position.z); hd.rotation.y = r() * 3; g.add(hd);
    }
    return g;
  }

  // 정수기
  function buildWaterCooler(p) {
    const g = new THREE.Group();
    const body = T.lam(0xb8bcb4, { roughness: 0.42, metalness: 0.1 });
    T.box(0.4, 0.94, 0.36, body, 0, 0.47, 0, g);
    T.box(0.36, 0.05, 0.32, T.lam(0x2a3034), 0, 0.02, 0, g);
    T.box(0.34, 0.22, 0.02, T.lam(0x2a3238, { roughness: 0.3, metalness: 0.6 }), 0, 0.72, 0.185, g);
    T.sph(0.042, T.bas(0x5cd8ff), -0.07, 0.72, 0.2, g, 8);
    T.sph(0.042, T.bas(0xff5a4a), 0.07, 0.72, 0.2, g, 8);
    T.box(0.3, 0.03, 0.16, T.lam(0x6a7480, { metalness: 0.5, roughness: 0.4 }), 0, 0.57, 0.13, g);
    // 물통 (반투명 플라스틱 + 수위)
    const bottle = T.cyl(0.145, 0.17, 0.44, T.phong(0x9fdce8, { transparent: true, opacity: 0.45, emissive: 0x0a2a34, shininess: 90 }), 0, 1.16, 0, g, 14);
    T.cyl(0.1, 0.145, 0.1, T.phong(0x9fdce8, { transparent: true, opacity: 0.45 }), 0, 0.94, 0, g, 12);
    T.cyl(0.05, 0.05, 0.06, T.lam(0xcfdee2), 0, 1.4, 0, g, 8);
    const gl = new THREE.Mesh(new THREE.PlaneGeometry(0.85, 0.85), T.sprite(T.glow(), 0x7fd8ff, 0.06, true));
    gl.position.set(0, 0.8, 0.22); g.add(gl);
    g.userData.anim = function (t) { gl.material.opacity = 0.03 + 0.03 * Math.sin(t * 2.2 + p.x); };
    void bottle;
    return g;
  }

  // 샤워실 (수영장) — 칸막이 + 커튼 + 샤워기 + 배수구
  function buildShower(p) {
    const g = new THREE.Group();
    const tile = T.lam(0x7f9a9e), tileD = T.lam(0x4a6064), steel = T.lam(0x9aa8ac);
    T.box(0.06, 2.1, 0.72, tile, -0.42, 1.05, 0, g);
    T.box(0.06, 2.1, 0.72, tileD, 0.42, 1.05, 0, g);
    T.box(0.9, 2.1, 0.06, tile, 0, 1.05, -0.38, g);
    T.box(0.96, 0.08, 0.06, steel, 0, 2.14, 0.36, g);
    const curt = new THREE.Mesh(new THREE.PlaneGeometry(0.72, 1.5), T.sprite(T.curtain(), 0xffffff, 0.92, false));
    curt.position.set(0, 1.34, 0.36); g.add(curt);
    for (let i = 0; i < 7; i++) {
      const ring = new THREE.Mesh(new THREE.TorusGeometry(0.022, 0.007, 4, 8), steel);
      ring.position.set(-0.3 + i * 0.1, 2.08, 0.36); ring.rotation.y = PI / 2; g.add(ring);
    }
    // 샤워기 / 파이프 / 수도꼭지
    T.cyl(0.022, 0.022, 0.9, steel, 0, 1.7, -0.34, g, 6);
    const arm = T.cyl(0.018, 0.018, 0.24, steel, 0, 2.12, -0.24, g, 6); arm.rotation.x = PI / 2;
    const head = T.cyl(0.07, 0.05, 0.06, steel, 0, 2.06, -0.14, g, 10); head.rotation.x = 0.2;
    T.box(0.1, 0.06, 0.05, steel, 0.28, 1.1, -0.34, g);
    T.box(0.1, 0.06, 0.05, steel, -0.28, 1.1, -0.34, g);
    // 배수구
    const drain = T.cyl(0.14, 0.14, 0.012, T.lam(0x2a3234), 0, 0.012, 0.02, g, 12);
    for (let i = 0; i < 4; i++) T.box(0.24, 0.006, 0.012, T.lam(0x5a6468), 0, 0.02, -0.06 + i * 0.04, g);
    // 물때 / 물기
    const wet = new THREE.Mesh(new THREE.PlaneGeometry(0.8, 0.5), T.sprite(T.glow(), 0x9ad8e0, 0.12, true));
    wet.rotation.x = -PI / 2; wet.position.set(0, 0.02, 0.1); g.add(wet);
    const mist = T.sprite(T.glow(), 0xbfe8f4, 0.08, true);
    const m = new THREE.Mesh(new THREE.PlaneGeometry(0.8, 1.2), mist);
    m.position.set(0, 1.3, 0.1); g.add(m); m.userData.billboard = true;
    g.userData.anim = function (t) {
      curt.rotation.y = Math.sin(t * 1.1 + p.x) * 0.05;
      mist.opacity = 0.05 + 0.05 * (0.5 + 0.5 * Math.sin(t * 0.7 + p.z));
      wet.material.opacity = 0.1 + 0.04 * Math.sin(t * 1.7);
    };
    void drain;
    return g;
  }

  // 향로 (봉인지) — 청동 향로 + 향불 연기
  function buildIncense(p) {
    const g = new THREE.Group();
    const bronze = T.lam(0x5a4a2c), bronzeD = T.lam(0x332a18);
    T.cyl(0.3, 0.24, 0.06, bronzeD, 0, 0.03, 0, g, 14);
    T.cyl(0.26, 0.22, 0.22, bronze, 0, 0.17, 0, g, 14);
    T.cyl(0.28, 0.28, 0.03, bronzeD, 0, 0.29, 0, g, 14);
    // 향 3개
    const embers = [];
    [[-0.09, -0.05], [0.02, 0.06], [0.1, -0.03]].forEach(function (q, i) {
      const stick = T.cyl(0.008, 0.008, 0.5, T.lam(0x6a4a2a), q[0], 0.54, q[1], g, 4);
      stick.rotation.z = (i - 1) * 0.06;
      const em = T.sph(0.012, T.bas(0xff7a2a), q[0] + (i - 1) * 0.012, 0.79, q[1], g, 5);
      embers.push(em);
    });
    // 연기 기둥
    const smoke = [];
    for (let i = 0; i < 4; i++) {
      const m = T.sprite(T.glow(), 0xcfd8c8, 0.0, true);
      const s = new THREE.Mesh(new THREE.PlaneGeometry(0.34 + i * 0.24, 0.8 + i * 0.5), m);
      s.position.set(0, 0.95 + i * 0.42, 0);
      g.add(s); smoke.push({ m: m, s: s, ph: i * 0.9 });
      s.userData.billboard = true;
    }
    g.userData.anim = function (t) {
      for (let i = 0; i < smoke.length; i++) {
        const sm = smoke[i];
        sm.m.opacity = 0.1 - i * 0.014 + 0.04 * Math.sin(t * 0.8 + sm.ph);
        sm.s.position.x = Math.sin(t * 0.7 + sm.ph) * (0.1 + i * 0.05);
        sm.s.position.y = 0.95 + i * 0.42 + Math.sin(t * 0.5 + sm.ph) * 0.04;
      }
      for (let i = 0; i < embers.length; i++) embers[i].material.color.setHex(Math.sin(t * 6 + i) > 0 ? 0xff8a3a : 0xc04018);
    };
    return g;
  }

  // 물청소 표지판 (미끄럼 주의 A자)
  function buildWetSign(p) {
    const g = new THREE.Group();
    const yellow = T.lam(0xe0c225);
    const a = T.box(0.34, 0.56, 0.02, yellow, 0, 0.34, 0.09, g); a.rotation.x = -0.24;
    const b = T.box(0.34, 0.56, 0.02, yellow, 0, 0.34, -0.09, g); b.rotation.x = 0.24;
    const mark = new THREE.Mesh(new THREE.PlaneGeometry(0.26, 0.26), T.sprite(T.mkTex(96, 96, function (x, w, h) {
      x.clearRect(0, 0, w, h);
      x.fillStyle = '#1a1a1a'; x.beginPath(); x.moveTo(48, 12); x.lineTo(86, 82); x.lineTo(10, 82); x.closePath(); x.fill();
      x.fillStyle = '#e0c225'; x.font = '900 34px sans-serif'; x.textAlign = 'center'; x.fillText('!', 48, 72);
    }), 0xffffff, 1, false));
    mark.position.set(0, 0.42, 0.12); mark.rotation.x = -0.24; g.add(mark);
    return g;
  }

  // ── 1인칭 부적 손 (던지는 손) ──
  M.buildTalismanHand = function () {
    const g = new THREE.Group();
    const skin = new THREE.MeshLambertMaterial({ color: 0xd6ac8e, emissive: 0x1a1008 });
    const skinD = new THREE.MeshLambertMaterial({ color: 0xb8907a, emissive: 0x120a06 });
    const sleeve = new THREE.MeshLambertMaterial({ color: 0x22303c, emissive: 0x05090d });
    const arm = new THREE.Group(); g.add(arm);
    // 소매 + 팔
    const sl = T.cyl(0.075, 0.1, 0.34, sleeve, 0, -0.14, -0.1, arm, 9); sl.rotation.x = 0.5;
    T.cyl(0.05, 0.062, 0.3, skinD, 0, 0.04, 0.1, arm, 9).rotation.x = 0.5;
    // 손등 + 손가락 (부적을 쥔 모양)
    const hand = new THREE.Group(); hand.position.set(0, 0.16, 0.22); arm.add(hand);
    T.box(0.11, 0.045, 0.12, skin, 0, 0, 0, hand);
    const fingers = [];
    for (let i = 0; i < 4; i++) {
      const f = new THREE.Group(); f.position.set(-0.038 + i * 0.026, 0.01, 0.055); hand.add(f);
      T.box(0.021, 0.022, 0.075, skin, 0, 0, 0.037, f);
      const f2 = new THREE.Group(); f2.position.z = 0.075; f.add(f2);
      T.box(0.019, 0.02, 0.06, skinD, 0, 0, 0.03, f2);
      f.rotation.x = -1.15 + i * 0.03; f2.rotation.x = -1.0;
      fingers.push(f);
    }
    const thumb = new THREE.Group(); thumb.position.set(0.06, -0.005, 0.02); thumb.rotation.y = 0.8; hand.add(thumb);
    T.box(0.022, 0.024, 0.07, skin, 0, 0, 0.035, thumb);
    const thumb2 = new THREE.Group(); thumb2.position.z = 0.07; thumb.rotation.x = -0.5; thumb.add(thumb2);
    T.box(0.02, 0.022, 0.055, skinD, 0, 0, 0.028, thumb2); thumb2.rotation.x = -0.9;
    // 손에 쥔 부적
    const paper = new THREE.Mesh(new THREE.PlaneGeometry(0.12, 0.3), T.sprite(T.ofuda('red'), 0xfff0d8, 1, false));
    paper.material.side = THREE.DoubleSide;
    paper.position.set(0, 0.05, 0.16); paper.rotation.set(-1.1, 0, 0.08);
    hand.add(paper);
    const glow = new THREE.Mesh(new THREE.PlaneGeometry(0.5, 0.6), T.sprite(T.glow(), 0xff7a4a, 0.3, true));
    glow.position.set(0, 0.06, 0.18); hand.add(glow);
    g.scale.setScalar(0.36);
    g.userData.parts = { arm: arm, hand: hand, fingers: fingers, paper: paper, glow: glow };
    g.userData.anim = function (t, dt, grp, st) {
      const sw = st && st.swingT ? Math.max(0, st.swingT) : 0;
      const k = Math.sin(Math.min(1, sw / 0.34) * PI);          // 던지는 동작 0→1→0
      const hold = st && st.hold ? Math.min(1, st.hold) : 0;    // 부적을 떠오르게
      const swy = st && st.sway ? st.sway : 0;
      arm.position.set(0.92 + swy * 1.4 - k * 0.3, -0.98 + k * 0.26 - hold * 0.05, -1.6 - k * 0.34);
      arm.rotation.set(-0.42 + Math.sin(t * 1.6) * 0.03 - k * 0.8, -0.16 + k * 0.22, -0.12 + k * 0.3);
      hand.rotation.x = -0.1 + k * 0.6;
      for (let i = 0; i < fingers.length; i++) {
        // 쥐었다가 놓는 모션
        const open = 0.55 + k * 0.9 + Math.max(0, Math.sin(t * 2 + i * 0.5)) * 0.06;
        fingers[i].rotation.x = -1.15 + open * 1.1;
      }
      paper.visible = k < 0.55;
      glow.material.opacity = 0.22 + k * 0.5 + Math.sin(t * 3.4) * 0.05;
    };
    return g;
  };

  // ── 날아가는 부적 (투사체) ──
  M.buildPaperFly = function () {
    const g = new THREE.Group();
    const paper = new THREE.Mesh(new THREE.PlaneGeometry(0.1, 0.26), T.sprite(T.ofuda('red'), 0xfff2da, 1, false));
    paper.material.side = THREE.DoubleSide;
    g.add(paper);
    const trail = new THREE.Mesh(new THREE.PlaneGeometry(0.5, 0.5), T.sprite(T.glow(), 0xff8a5a, 0.42, true));
    trail.position.z = -0.05; g.add(trail);
    g.userData.paper = paper; g.userData.trail = trail;
    return g;
  };

  // ── 소품 디스패치 ─────────────────────────────────────
  M.buildProp = function (p, world) {
    let g;
    switch (p.type) {
      case 'desk': g = buildDesk(p); break;
      case 'teacherDesk': g = buildTeacherDesk(p); break;
      case 'labTable': g = buildLabTable(p); break;
      case 'chair': g = buildChair(); break;
      case 'blackboard': g = buildBlackboard(p); break;
      case 'window': g = buildWindow(p); break;
      case 'lamp': g = buildLamp(p, p.color); break;
      case 'clock': g = buildClock(p); break;
      case 'trash': g = buildTrash(); break;
      case 'locker': g = buildLocker(p); break;
      case 'udLocker': g = buildUdLocker(p); break;
      case 'udDesk': g = buildUdDesk(p); break;
      case 'bookshelf': g = buildBookshelf(); break;
      case 'cabinet': g = buildCabinet(); break;
      case 'fireExt': g = buildFireExt(); break;
      case 'bench': g = buildBench(); break;
      case 'skeleton': g = buildSkeleton(); break;
      case 'stele': g = buildStele(p); break;
      case 'sealStone': g = buildSealStone(p); break;
      case 'ropePost': g = buildRopePost(p); break;
      case 'rope': g = buildRope(p); break;
      case 'lantern': g = buildLantern(p); break;
      case 'log': g = buildLog(p); break;
      case 'rock': g = buildRock(p); break;
      case 'graveStick': g = buildGraveStick(p); break;
      case 'portal': g = buildPortal(p); break;
      case 'altar': g = buildAltar(p); break;
      case 'station': g = buildStation(p); break;
      case 'breaker': g = buildBreaker(p); break;
      case 'sign': g = buildSign(p); break;
      case 'pipe': g = buildPipe(p); break;
      case 'emergency': g = buildEmergency(p); break;
      case 'puddle': g = buildPuddle(p); break;
      case 'rune': g = buildRune(p); break;
      case 'lane': g = buildLane(p); break;
      case 'lifeRing': g = buildLifeRing(); break;
      case 'bleacher': g = buildBleacher(); break;
      case 'poster': g = buildPoster(p); break;
      case 'hoseBox': g = buildHoseBox(p); break;
      case 'bucket': g = buildBucket(p); break;
      case 'chairStack': g = buildChairStack(p); break;
      case 'startBlock': g = buildStartBlock(); break;
      case 'vent': g = buildVent(p); break;
      case 'hangingPaper': g = buildHangingPaper(p); break;
      case 'shoeCabinet': g = buildShoeCabinet(p); break;
      case 'bulletin': g = buildBulletin(p); break;
      case 'motto': g = buildMotto(p); break;
      case 'umbrellaStand': g = buildUmbrellaStand(p); break;
      case 'waterCooler': g = buildWaterCooler(p); break;
      case 'shower': g = buildShower(p); break;
      case 'wetSign': g = buildWetSign(p); break;
      case 'incense': g = buildIncense(p); break;
      default: g = new THREE.Group();
    }
    return g;
  };

  // ── 문 ───────────────────────────────────────────────
  M.buildDoor = function (d, count, orientZ) {
    // 로컬: X축으로 폭(count*CELL), Y 위, Z 두께. orientZ면 월드에서 Y 90° 회전됨.
    const g = new THREE.Group();
    const C = WG.U.CELL;
    let H = WG.U.WALL_H;
    const W = count * C;
    const kind = d.kind || 'wood';
    const t = 0.14;
    if (kind === 'wood') {
      const m = T.lam(0x6a4a2c), md = T.lam(0x3a2616), md2 = T.lam(0x241708);
      const DH = 2.12;
      // 위쪽 벽 (트랜섬)
      T.box(W, H - DH, 0.2, T.lam(0x333c39), 0, DH + (H - DH) / 2, 0, g);
      for (let i = 0; i < 4; i++) T.box(W - 0.3, 0.03, 0.02, T.lam(0x222a28), 0, DH + 0.18 + i * 0.09, 0.11, g);
      T.box(W - 0.1, 0.5, 0.03, T.lam(0x2a3432), 0, DH + 0.42, 0.1, g);
      T.box(W - 0.2, 0.42, 0.01, T.lam(0x0e1416), 0, DH + 0.42, 0.12, g);
      // 문틀
      T.box(W + 0.14, 0.12, 0.28, md, 0, DH + 0.02, 0, g);
      T.box(0.12, DH, 0.28, md, -W / 2 + 0.03, DH / 2, 0, g);
      T.box(0.12, DH, 0.28, md, W / 2 - 0.03, DH / 2, 0, g);
      // 문짝
      T.box(W - 0.2, DH - 0.1, t, m, 0, DH / 2, 0, g);
      // 패널 2단 (음각처럼 어둡게)
      [0.28, 0.62].forEach(function (yy) {
        T.box(W - 0.46, 0.7, 0.035, md2, 0, DH * yy, t / 2 + 0.016, g);
        T.box(W - 0.52, 0.62, 0.012, T.lam(0x4e3418), 0, DH * yy, t / 2 + 0.036, g);
        T.box(W - 0.46, 0.03, 0.03, T.lam(0x9a7450), 0, DH * yy + 0.36, t / 2 + 0.03, g);
        T.box(W - 0.46, 0.03, 0.03, T.lam(0x9a7450), 0, DH * yy - 0.36, t / 2 + 0.03, g);
      });
      // 상단 유리창
      T.box(W * 0.5, 0.44, 0.03, md2, 0, DH * 0.9, t / 2 + 0.012, g);
      T.box(W * 0.44, 0.36, 0.008, T.bas(0x0a1014), 0, DH * 0.9, t / 2 + 0.03, g);
      // 발치 킥플레이트
      T.box(W - 0.26, 0.2, 0.018, T.lam(0x8a9098), 0, 0.12, t / 2 + 0.012, g);
      // 손잡이 / 경첩 / 명패
      T.cyl(0.022, 0.022, 0.09, T.lam(0xc8c0aa), W / 2 - 0.28, 1.03, t / 2 + 0.06, g, 8).rotation.x = Math.PI / 2;
      T.sph(0.038, T.lam(0xb8b09a), W / 2 - 0.28, 1.03, t / 2 + 0.11, g, 8);
      T.box(0.05, 0.13, 0.03, md2, W / 2 - 0.12, 1.62, 0.01, g);
      T.box(0.05, 0.13, 0.03, md2, W / 2 - 0.12, 0.5, 0.01, g);
      T.box(0.05, 0.13, 0.03, md2, -W / 2 + 0.12, 1.62, 0.01, g);
      T.box(0.28, 0.12, 0.014, T.lam(0xd8cfa8), 0, 1.9, t / 2 + 0.02, g);
      T.box(0.22, 0.03, 0.008, T.lam(0x3a2e1c), 0, 1.92, t / 2 + 0.03, g);
      T.box(0.16, 0.014, 0.006, T.lam(0x3a2e1c), 0, 1.87, t / 2 + 0.03, g);
    } else if (kind === 'gate') {
      const m = T.lam(0x2a3038), md = T.lam(0x161a20);
      T.box(W, H - 2.3, 0.22, T.lam(0x30383c), 0, 2.3 + (H - 2.3) / 2, 0, g);
      H = 2.3;
      for (let i = 0; i < Math.max(2, Math.round(W / 0.24)); i++) {
        const x = -W / 2 + 0.09 + i * ((W - 0.18) / (Math.max(2, Math.round(W / 0.24)) - 1));
        T.cyl(0.035, 0.035, H * 0.92, m, x, H * 0.48, 0, g, 6);
        T.cone(0.045, 0.12, md, x, H * 0.96, 0, g, 6);
      }
      [0.28, H * 0.52, H * 0.86].forEach((y) => T.box(W, 0.09, 0.08, m, 0, y, 0, g));
      T.box(0.34, 0.4, 0.18, T.lam(0x6a4a2a), 0.1, 1.15, t / 2 + 0.05, g);
      T.box(0.6, 0.16, 0.04, T.lam(0xb84020), -W * 0.2, 1.4, t / 2 + 0.06, g);
      const gl = new THREE.Mesh(new THREE.PlaneGeometry(1.6, 2.2), T.sprite(T.glow(), 0xff4a4a, 0.14, true));
      gl.position.set(0, 1.4, 0.2); g.add(gl);
    } else if (kind === 'steel') {
      const m = T.lam(0x42545c), md = T.lam(0x26343a), lite = T.lam(0x5a7078);
      T.box(W, H - 2.25, 0.2, T.lam(0x36444a), 0, 2.25 + (H - 2.25) / 2, 0, g);
      H = 2.25;
      T.box(W - 0.06, H - 0.06, t, m, 0, H / 2, 0, g);
      T.box(W / 2 - 0.1, H - 0.2, 0.035, lite, -W / 4, H / 2, t / 2 + 0.02, g);
      T.box(W / 2 - 0.1, H - 0.2, 0.035, lite, W / 4, H / 2, t / 2 + 0.02, g);
      T.box(0.1, 0.3, 0.06, T.lam(0xc0c8cc), -0.12, 1.15, t / 2 + 0.07, g);
      T.box(0.1, 0.3, 0.06, T.lam(0xc0c8cc), 0.12, 1.15, t / 2 + 0.07, g);
      T.box(0.56, 0.34, 0.03, T.lam(0x0d181c), 0, H * 0.7, t / 2 + 0.035, g);
      T.box(0.5, 0.04, 0.02, T.bas(0xff4a4a), 0, H * 0.86, t / 2 + 0.09, g);
      T.box(0.5, 0.16, 0.02, T.lam(0xd8d8c8), 0, H * 0.52, t / 2 + 0.065, g);
      for (let i = 0; i < 6; i++) for (let k = 0; k < 2; k++) T.sph(0.02, md, -W / 2 + 0.12 + i * (W - 0.24) / 5, H * 0.2 + k * H * 0.6, t / 2 + 0.06, g, 5);
      const gl = new THREE.Mesh(new THREE.PlaneGeometry(2.2, 2.2), T.sprite(T.glow(), 0x5ce8ff, 0.12, true));
      gl.position.set(0, 1.4, 0.25); g.add(gl);
    } else if (kind === 'exit') {
      const m = T.lam(0x4a3420), md = T.lam(0x2c1e12);
      T.box(W - 0.06, H - 0.07, t, m, 0, H / 2, 0, g);
      T.box(W - 0.4, H * 0.72, 0.03, md, 0, H * 0.47, t / 2 + 0.015, g);
      T.box(0.07, 0.18, 0.08, T.lam(0xb8b09a), W / 2 - 0.22, 1.08, t / 2 + 0.06, g);
      T.box(0.7, 0.24, 0.04, T.bas(0x2a8a4a), 0, H * 0.88, t / 2 + 0.04, g);
      T.box(0.56, 0.14, 0.02, T.bas(0x9cffc0), 0, H * 0.88, t / 2 + 0.065, g);
      T.box(W + 0.08, 0.1, 0.22, md, 0, H - 0.04, 0, g);
    }
    return g;
  };

  // ── 아이템 (f: 떠다니는 쪽지 · 열쇠 · 부적) ─────────────
  M.buildItem = function (item) {
    const g = new THREE.Group();
    if (item.type === 'note') {
      const paper = notePlane(0.24, 0.32, T.paper('note'), 0xfff0cc, 1);
      paper.rotation.x = -0.5; g.add(paper);
      const glow = new THREE.Mesh(new THREE.PlaneGeometry(0.85, 0.85), T.sprite(T.glow(), 0xffd870, 0.34, true));
      g.add(glow); glow.userData.billboard = true;
      g.userData.anim = function (t) { g.position.y = baseY + Math.sin(t * 2.1 + item.x) * 0.06; paper.rotation.y = t * 0.9; paper.rotation.z = Math.sin(t * 1.7) * 0.08; glow.material.opacity = 0.26 + 0.1 * Math.sin(t * 3 + item.z); };
    } else if (item.type === 'key') {
      const gold = T.lam(0xd8b040, { emissive: 0x4a3408 });
      const bow = new THREE.Mesh(new THREE.TorusGeometry(0.085, 0.026, 6, 12), gold); bow.position.x = -0.1; g.add(bow);
      T.cyl(0.022, 0.022, 0.34, gold, 0.06, 0, 0, g, 6).rotation.z = PI / 2;
      T.box(0.04, 0.09, 0.03, gold, 0.2, -0.055, 0, g);
      T.box(0.035, 0.07, 0.03, gold, 0.13, -0.045, 0, g);
      const glow = new THREE.Mesh(new THREE.PlaneGeometry(0.95, 0.95), T.sprite(T.glow(), 0xffd24a, 0.4, true));
      g.add(glow); glow.userData.billboard = true;
      g.userData.anim = function (t) { g.position.y = baseY + Math.sin(t * 2.3 + item.x) * 0.05; g.rotation.y = t * 1.6; glow.material.opacity = 0.3 + 0.12 * Math.sin(t * 4); };
    } else if (item.type === 'battery') {
      // 예비 배터리 (손전등 충전)
      const body = T.lam(0x24343a, { roughness: 0.4, metalness: 0.6 });
      T.cyl(0.075, 0.075, 0.24, body, 0, 0, 0, g, 12);
      const band = T.lam(0xb8f08a, { emissive: 0x3a6a20 });
      T.cyl(0.079, 0.079, 0.07, band, 0, 0.02, 0, g, 12);
      T.cyl(0.03, 0.03, 0.035, T.lam(0xd8f0c0), 0, 0.138, 0, g, 8);
      const glow = new THREE.Mesh(new THREE.PlaneGeometry(0.8, 0.8), T.sprite(T.glow(), 0x9fe870, 0.34, true));
      g.add(glow); glow.userData.billboard = true;
      g.userData.anim = function (t) { g.position.y = baseY + Math.sin(t * 2.4 + item.x) * 0.05; g.rotation.y = t * 1.4; glow.material.opacity = 0.28 + 0.1 * Math.sin(t * 3.6 + item.z); };
    } else {
      const of = notePlane(0.24, 0.52, T.ofuda('red'), 0xffffff, 1);
      of.position.y = 0.06; g.add(of);
      const of2 = notePlane(0.17, 0.4, T.ofuda('white'), 0xfff0d8, 0.9);
      of2.position.set(0.09, -0.04, -0.02); of2.rotation.z = 0.5; g.add(of2);
      const glow = new THREE.Mesh(new THREE.PlaneGeometry(1.25, 1.25), T.sprite(T.glow(), 0xff5a5a, 0.42, true));
      g.add(glow); glow.userData.billboard = true;
      g.userData.anim = function (t) { g.position.y = baseY + Math.sin(t * 2.0 + item.x) * 0.07; of.rotation.y = t * 0.8; glow.material.opacity = 0.34 + 0.12 * Math.sin(t * 3.5 + item.z); };
    }
    const baseY = item.y != null ? item.y : 0.95;
    return g;
  };
})();
