/* 플레이타임 : 블루 핸드 — Three.js 입체 모델 공장 (괴물·작업자·그랩팩·소품) */
(function () {
  const PT = (window.PT = window.PT || {});
  const M = (PT.Models = {});
  if (!window.THREE) { M.ready = false; return; }
  M.ready = true;

  const V3 = (x, y, z) => new THREE.Vector3(x || 0, y || 0, z || 0);

  /* ---------- 작은 도우미 ---------- */
  function cv(w, h) {
    const c = document.createElement('canvas');
    c.width = w; c.height = h;
    return c;
  }
  M.cv = cv;

  function tex(canvas, rx, ry) {
    const t = new THREE.CanvasTexture(canvas);
    t.wrapS = t.wrapT = THREE.RepeatWrapping;
    if (rx || ry) t.repeat.set(rx || 1, ry || 1);
    t.encoding = THREE.sRGBEncoding;
    t.anisotropy = 2;
    return t;
  }
  M.tex = tex;

  function rnd(seed) {
    let s = (seed >>> 0) || 7;
    return () => {
      s = (s * 1664525 + 1013904223) >>> 0;
      return s / 4294967296;
    };
  }

  function mergeGeos(list) {
    let total = 0;
    const gs = [];
    for (const g of list) {
      const ng = g.index ? g.toNonIndexed() : g;
      gs.push(ng);
      total += ng.attributes.position.count;
    }
    const pos = new Float32Array(total * 3), nor = new Float32Array(total * 3), uv = new Float32Array(total * 2);
    let o = 0;
    for (const g of gs) {
      pos.set(g.attributes.position.array, o * 3);
      if (g.attributes.normal) nor.set(g.attributes.normal.array, o * 3);
      if (g.attributes.uv) uv.set(g.attributes.uv.array, o * 2);
      o += g.attributes.position.count;
    }
    const out = new THREE.BufferGeometry();
    out.setAttribute('position', new THREE.BufferAttribute(pos, 3));
    out.setAttribute('normal', new THREE.BufferAttribute(nor, 3));
    out.setAttribute('uv', new THREE.BufferAttribute(uv, 2));
    return out;
  }
  M.mergeGeos = mergeGeos;

  function mesh(geo, mat, x, y, z) {
    const m = new THREE.Mesh(geo, mat);
    if (x != null) m.position.set(x, y || 0, z || 0);
    return m;
  }
  M.mesh = mesh;

  /* ---------- 텍스처 ---------- */
  let furTexCache = null;
  function furTex() {
    if (furTexCache) return furTexCache;
    const s = 96, c = cv(s, s), x = c.getContext('2d');
    const g = x.createLinearGradient(0, 0, s, s);
    g.addColorStop(0, '#20499f'); g.addColorStop(0.5, '#173d8c'); g.addColorStop(1, '#0f2e70');
    x.fillStyle = g; x.fillRect(0, 0, s, s);
    const r = rnd(17);
    for (let i = 0; i < 700; i++) {
      const px = r() * s, py = r() * s, len = 2 + r() * 5, a = (r() - 0.5) * 0.6 + 1.5;
      x.strokeStyle = r() > 0.5 ? 'rgba(90,150,235,' + (0.05 + r() * 0.12) + ')' : 'rgba(6,20,58,' + (0.05 + r() * 0.14) + ')';
      x.lineWidth = 0.8 + r() * 1.2;
      x.beginPath(); x.moveTo(px, py); x.lineTo(px + Math.cos(a) * len, py + Math.sin(a) * len); x.stroke();
    }
    furTexCache = tex(c, 1.3, 1.3);
    return furTexCache;
  }
  M.furTex = furTex;

  let metalTexCache = null;
  function metalTex() {
    if (metalTexCache) return metalTexCache;
    const s = 96, c = cv(s, s), x = c.getContext('2d');
    x.fillStyle = '#465055'; x.fillRect(0, 0, s, s);
    const r = rnd(41);
    for (let i = 0; i < 240; i++) {
      const px = r() * s, py = r() * s, w = 2 + r() * 22;
      x.fillStyle = r() > 0.5 ? 'rgba(140,158,164,' + (0.05 + r() * 0.18) + ')' : 'rgba(16,22,24,' + (0.06 + r() * 0.25) + ')';
      x.fillRect(px, py, w, 1 + r() * 2);
    }
    for (let i = 0; i < 26; i++) {
      x.fillStyle = 'rgba(120,72,38,' + (0.06 + r() * 0.2) + ')';
      x.beginPath(); x.arc(r() * s, r() * s, 2 + r() * 9, 0, 7); x.fill();
    }
    metalTexCache = tex(c, 1, 1);
    return metalTexCache;
  }
  M.metalTex = metalTex;

  let gloveTexCache = null;
  function gloveTex(c1, c2) {
    const key = c1 + c2;
    gloveTexCache = gloveTexCache || {};
    if (gloveTexCache[key]) return gloveTexCache[key];
    const s = 64, c = cv(s, s), x = c.getContext('2d');
    x.fillStyle = c1; x.fillRect(0, 0, s, s);
    const r = rnd(23);
    for (let i = 0; i < 26; i++) {
      x.strokeStyle = 'rgba(255,255,255,' + (0.04 + r() * 0.12) + ')';
      x.lineWidth = 0.8 + r() * 1.4;
      x.beginPath(); x.moveTo(r() * s, r() * s); x.lineTo(r() * s, r() * s); x.stroke();
    }
    for (let i = 0; i < 10; i++) {
      x.strokeStyle = c2; x.globalAlpha = 0.25;
      x.beginPath(); x.moveTo(0, r() * s); x.lineTo(s, r() * s); x.stroke();
    }
    gloveTexCache[key] = tex(c, 2, 2);
    return gloveTexCache[key];
  }

  let glowTexCache = null;
  function glowTex(color) {
    glowTexCache = glowTexCache || {};
    if (glowTexCache[color]) return glowTexCache[color];
    const s = 64, c = cv(s, s), x = c.getContext('2d');
    const g = x.createRadialGradient(s / 2, s / 2, 1, s / 2, s / 2, s / 2);
    g.addColorStop(0, color); g.addColorStop(0.35, color.replace(/[\d.]+\)$/, '0.35)'));
    g.addColorStop(1, 'rgba(0,0,0,0)');
    x.fillStyle = g; x.fillRect(0, 0, s, s);
    const t = new THREE.CanvasTexture(c);
    t.encoding = THREE.sRGBEncoding;
    glowTexCache[color] = t;
    return t;
  }
  M.glowTex = glowTex;

  /* ---------- 재질 ---------- */
  const MAT = {};
  function lam(color, opts) {
    return new THREE.MeshLambertMaterial(Object.assign({ color }, opts || {}));
  }
  M.lam = lam;
  function basic(color, opts) {
    return new THREE.MeshBasicMaterial(Object.assign({ color }, opts || {}));
  }
  M.basic = basic;

  M.materials = function () {
    if (MAT.fur) return MAT;
    MAT.fur = new THREE.MeshLambertMaterial({ color: 0x5f9cff, map: furTex() });
    MAT.furDark = new THREE.MeshLambertMaterial({ color: 0x2a4d9e, map: furTex() });
    MAT.furStatue = new THREE.MeshLambertMaterial({ color: 0x584b2c, emissive: 0x0d0903 });
    MAT.mouth = lam(0x2a0508);
    MAT.gum = lam(0x8d1420, { emissive: 0x1a0204 });
    MAT.tooth = new THREE.MeshPhongMaterial({ color: 0xf6f1e0, shininess: 70, specular: 0x888877 });
    MAT.eyeWhite = new THREE.MeshPhongMaterial({ color: 0xf7e6e8, shininess: 90, specular: 0xffffff });
    MAT.iris = new THREE.MeshBasicMaterial({ color: 0xfff4dd });
    MAT.pupil = new THREE.MeshBasicMaterial({ color: 0x080608 });
    MAT.metal = new THREE.MeshPhongMaterial({ color: 0x59636a, map: metalTex(), shininess: 34, specular: 0x556066 });
    MAT.metalDark = new THREE.MeshPhongMaterial({ color: 0x33393d, map: metalTex(), shininess: 22, specular: 0x40484c });
    MAT.rust = lam(0x6a4a33);
    MAT.rubber = lam(0x14181b);
    MAT.wood = lam(0x7a5734);
    MAT.woodDark = lam(0x4a3520);
    MAT.cardboard = lam(0xa07c4c);
    MAT.hazard = lam(0xd6a928);
    MAT.glass = new THREE.MeshPhongMaterial({ color: 0x9fdcff, transparent: true, opacity: 0.28, shininess: 90 });
    MAT.blue = new THREE.MeshPhongMaterial({ color: 0x2f7bff, emissive: 0x08204f, shininess: 78, specular: 0x9fc4ff });
    MAT.red = new THREE.MeshPhongMaterial({ color: 0xe02b45, emissive: 0x3d0410, shininess: 78, specular: 0xffb0ba });
    MAT.blueLight = basic(0x66b7ff);
    MAT.redLight = basic(0xff7b8c);
    MAT.white = lam(0xd8dde0);
    MAT.skin = lam(0xc2926f);
    MAT.suit = [0xd9822a, 0x2f7fbf, 0x3f9a5c, 0x9a4cb4, 0xc0a334, 0xb84c4c].map((c) => lam(c));
    MAT.hat = [0xf2c331, 0xeef1f4, 0xff7a3c, 0x54d1c9, 0xf2e8c8, 0xe8a63a].map((c) => lam(c));
    MAT.shadow = new THREE.MeshBasicMaterial({ color: 0x000000, transparent: true, opacity: 0.42, depthWrite: false });
    MAT.amber = basic(0xffb347);
    MAT.green = basic(0x6dffa8);
    MAT.redEmerg = basic(0xff4a44);
    return MAT;
  };

  /* ---------- 그림자 블롭 ---------- */
  M.blob = function (r) {
    const mt = M.materials();
    const g = new THREE.CircleGeometry(r || 0.5, 18);
    g.rotateX(-Math.PI / 2);
    const m = new THREE.Mesh(g, mt.shadow);
    m.position.y = 0.012;
    m.renderOrder = 1;
    return m;
  };

  /* ---------- 괴물 '블루' ---------- */
  // 구조: root → hips → torso → (head, jaw, shoulders), legs. 높이 약 2.7m
  M.monster = function () {
    const mt = M.materials();
    const root = new THREE.Group();
    // 모델은 +Z를 정면으로 만들어졌으므로 three.js 정면(-Z)에 맞춰 뒤집는다
    const flip = new THREE.Group();
    flip.rotation.y = Math.PI;
    root.add(flip);
    const hipY = 1.3;
    const hips = new THREE.Group();
    hips.position.y = hipY;
    flip.add(hips);

    const torso = new THREE.Group();
    hips.add(torso);
    const SPH = new THREE.SphereGeometry(1, 20, 16);

    // 몸통 (배 + 가슴 + 어깨)
    const belly = mesh(SPH, mt.fur, 0, 0.16, 0.01);
    belly.scale.set(0.37, 0.44, 0.29);
    torso.add(belly);
    const chest = mesh(SPH, mt.fur, 0, 0.47, 0.0);
    chest.scale.set(0.44, 0.33, 0.30);
    torso.add(chest);
    const bellyPatch = mesh(SPH, mt.furDark, 0, 0.15, 0.22);
    bellyPatch.scale.set(0.24, 0.3, 0.11);
    torso.add(bellyPatch);
    for (const s of [-1, 1]) {
      const sh = mesh(SPH, mt.fur, s * 0.33, 0.57, 0);
      sh.scale.set(0.17, 0.16, 0.16);
      torso.add(sh);
    }
    // 털 결 (몸통 전체 얕은 뾰족털)
    {
      const tufts = [];
      const r = rnd(59);
      for (let i = 0; i < 38; i++) {
        const a = r() * Math.PI * 2, yy = (r() - 0.5) * 0.72;
        const nx = Math.cos(a), ny = yy / 0.4, nz = Math.sin(a) * 0.7;
        const n = Math.hypot(nx, ny, nz) || 1;
        const px = (nx / n) * 0.36, py = 0.26 + (ny / n) * 0.42, pz = (nz / n) * 0.26;
        const c = new THREE.ConeGeometry(0.02 + r() * 0.014, 0.05 + r() * 0.045, 5);
        c.rotateX(Math.PI * 0.5);
        c.rotateZ(Math.atan2(px, py) * 0.4);
        c.translate(px, py, pz);
        tufts.push(c);
      }
      torso.add(mesh(mergeGeos(tufts), mt.furDark, 0, 0, 0));
    }

    // 목 · 머리
    torso.add(mesh(new THREE.CylinderGeometry(0.145, 0.17, 0.13, 14), mt.furDark, 0, 0.7, 0.01));
    const head = new THREE.Group();
    head.position.set(0, 0.87, 0.015);
    torso.add(head);
    const skull = mesh(SPH, mt.fur, 0, 0.04, 0);
    skull.scale.set(0.445, 0.42, 0.4);
    head.add(skull);
    // 머리 털 (얼굴 제외)
    {
      const tufts = [];
      const r = rnd(83);
      for (let i = 0; i < 46; i++) {
        const a = r() * Math.PI * 2, b = r() * Math.PI;
        const sx = Math.sin(b) * Math.cos(a), sy = Math.cos(b), sz = Math.sin(b) * Math.sin(a);
        if (sz > 0.42 && Math.abs(sy) < 0.62) continue;
        const c = new THREE.ConeGeometry(0.018 + r() * 0.014, 0.04 + r() * 0.05, 5);
        c.rotateX(sz * 1.15);
        c.rotateZ(-sx * 1.15);
        c.translate(sx * 0.44, 0.04 + sy * 0.41, sz * 0.39);
        tufts.push(c);
      }
      head.add(mesh(mergeGeos(tufts), mt.furDark, 0, 0, 0));
    }
    // 귀
    for (const s of [-1, 1]) {
      const ear = mesh(new THREE.SphereGeometry(1, 12, 10), mt.fur, s * 0.29, 0.33, -0.03);
      ear.scale.set(0.095, 0.11, 0.06);
      ear.rotation.z = -s * 0.4;
      head.add(ear);
      const inner = mesh(new THREE.SphereGeometry(1, 10, 8), mt.furDark, s * 0.29, 0.333, 0.01);
      inner.scale.set(0.055, 0.065, 0.032);
      inner.rotation.z = -s * 0.4;
      head.add(inner);
    }
    // 주둥이 (앞으로 튀어나온 코 부분)
    const muzzle = mesh(SPH, mt.fur, 0, -0.08, 0.27);
    muzzle.scale.set(0.3, 0.25, 0.18);
    head.add(muzzle);
    const nose = mesh(new THREE.SphereGeometry(0.037, 10, 8), mt.furDark, 0, 0.01, 0.435);
    nose.scale.set(1.35, 0.85, 0.75);
    head.add(nose);

    // 눈 (흰자 + 홍채 + 발광)
    const eyes = [];
    for (const s of [-1, 1]) {
      const eg = new THREE.Group();
      eg.position.set(s * 0.175, 0.12, 0.285);
      eg.rotation.y = -s * 0.16;
      head.add(eg);
      const w = mesh(new THREE.SphereGeometry(0.115, 18, 14), mt.eyeWhite, 0, 0, 0);
      w.scale.set(1, 1.08, 0.9);
      eg.add(w);
      eg.add(mesh(new THREE.SphereGeometry(0.072, 14, 12), mt.iris, 0, -0.004, 0.062));
      eg.add(mesh(new THREE.SphereGeometry(0.042, 12, 10), mt.pupil, 0, -0.004, 0.105));
      const rim = mesh(new THREE.TorusGeometry(0.113, 0.018, 7, 18), mt.gum, 0, 0, 0.02);
      eg.add(rim);
      const glow = new THREE.Sprite(new THREE.SpriteMaterial({
        map: glowTex('rgba(255,246,220,0.95)'), color: 0xfff6da, transparent: true,
        blending: THREE.AdditiveBlending, depthWrite: false, opacity: 0.7,
      }));
      glow.scale.set(0.44, 0.44, 1);
      eg.add(glow);
      eyes.push({ group: eg, glow, white: w });
    }

    // 입 (위턱 + 벌어지는 아래턱)
    const mouthCavity = mesh(SPH, mt.mouth, 0, -0.155, 0.3);
    mouthCavity.scale.set(0.25, 0.15, 0.14);
    head.add(mouthCavity);
    {
      const lips = [];
      const top = new THREE.TorusGeometry(0.265, 0.038, 8, 30, Math.PI);
      top.rotateZ(Math.PI);
      top.scale(1, 0.58, 1);
      top.translate(0, -0.05, 0.4);
      lips.push(top);
      const bot = new THREE.TorusGeometry(0.25, 0.034, 8, 30, Math.PI);
      bot.scale(1, 0.55, 1);
      bot.translate(0, -0.215, 0.39);
      lips.push(bot);
      head.add(mesh(mergeGeos(lips), mt.gum, 0, 0, 0));
    }
    {
      const teeth = [];
      const n = 9;
      for (let i = 0; i < n; i++) {
        const k = i / (n - 1);
        const ang = Math.PI * (0.13 + k * 0.74);
        const x = Math.cos(ang) * 0.24;
        const edge = 1 - Math.pow(Math.abs(k - 0.5) / 0.5, 2) * 0.4;
        const c = new THREE.ConeGeometry(0.026, 0.09 * edge + 0.034, 5);
        c.rotateX(Math.PI);
        c.translate(x, -0.095 - Math.abs(Math.sin(ang)) * 0.02, 0.4);
        teeth.push(c);
      }
      head.add(mesh(mergeGeos(teeth), mt.tooth, 0, 0, 0));
    }
    const jaw = new THREE.Group();
    jaw.position.set(0, -0.23, 0.06);
    head.add(jaw);
    const jawMesh = mesh(SPH, mt.fur, 0, -0.05, 0.26);
    jawMesh.scale.set(0.245, 0.12, 0.195);
    jaw.add(jawMesh);
    const jawInner = mesh(SPH, mt.mouth, 0, -0.005, 0.3);
    jawInner.scale.set(0.21, 0.055, 0.15);
    jaw.add(jawInner);
    {
      const parts = [];
      const n = 9;
      for (let i = 0; i < n; i++) {
        const k = i / (n - 1);
        const ang = Math.PI * (0.13 + k * 0.74);
        const x = Math.cos(ang) * 0.21;
        const edge = 1 - Math.pow(Math.abs(k - 0.5) / 0.5, 2) * 0.35;
        const c = new THREE.ConeGeometry(0.024, 0.07 * edge + 0.03, 5);
        c.rotateX(Math.PI);
        c.translate(x, -0.07, 0.3);
        parts.push(c);
      }
      const tongue = new THREE.SphereGeometry(1, 12, 8);
      tongue.scale(0.13, 0.032, 0.13);
      tongue.translate(0, -0.045, 0.25);
      parts.push(tongue);
      jaw.add(mesh(mergeGeos(parts), mt.tooth, 0, 0, 0));
      const dropGeo = new THREE.CylinderGeometry(0.0075, 0.013, 0.14, 6);
      dropGeo.translate(0, -0.07, 0);
      jaw.add(mesh(dropGeo, new THREE.MeshBasicMaterial({ color: 0xcfe6ef, transparent: true, opacity: 0.45 }), 0.075, -0.16, 0.3));
    }

    // 팔 (길고 굽은 관절)
    const arms = [];
    for (const s of [-1, 1]) {
      const sh = new THREE.Group();
      sh.position.set(s * 0.34, 0.56, 0);
      sh.rotation.z = s * 0.13;
      torso.add(sh);
      const shJoint = mesh(SPH, mt.furDark, 0, 0, 0);
      shJoint.scale.set(0.1, 0.1, 0.1);
      sh.add(shJoint);
      const upper = mesh(new THREE.CapsuleGeometry(0.088, 0.24, 5, 12), mt.fur, 0, -0.2, 0);
      sh.add(upper);
      const elbow = new THREE.Group();
      elbow.position.set(0, -0.4, 0);
      sh.add(elbow);
      const elJoint = mesh(SPH, mt.furDark, 0, 0, 0);
      elJoint.scale.set(0.08, 0.08, 0.08);
      elbow.add(elJoint);
      elbow.add(mesh(new THREE.CapsuleGeometry(0.075, 0.24, 5, 12), mt.fur, 0, -0.19, 0));
      const hand = new THREE.Group();
      hand.position.set(0, -0.37, 0.01);
      elbow.add(hand);
      const palm = mesh(SPH, mt.fur, 0, -0.05, 0.015);
      palm.scale.set(0.1, 0.115, 0.065);
      hand.add(palm);
      for (let f = 0; f < 4; f++) {
        const fg = new THREE.Group();
        fg.position.set((f - 1.5) * 0.045, -0.14, 0.01);
        fg.rotation.x = -0.22;
        fg.rotation.z = (f - 1.5) * 0.1;
        hand.add(fg);
        fg.add(mesh(new THREE.CylinderGeometry(0.017, 0.013, 0.13, 6), mt.furDark, 0, -0.06, 0));
        const claw = mesh(new THREE.ConeGeometry(0.014, 0.045, 5), mt.tooth, 0, -0.145, 0);
        claw.rotation.x = Math.PI;
        fg.add(claw);
      }
      const thumb = mesh(new THREE.CylinderGeometry(0.019, 0.015, 0.12, 6), mt.furDark, s * 0.08, -0.07, 0.035);
      thumb.rotation.z = s * 0.95;
      hand.add(thumb);
      arms.push({ side: s, shoulder: sh, elbow, hand });
    }

    // 다리
    const legs = [];
    for (const s of [-1, 1]) {
      const hip = new THREE.Group();
      hip.position.set(s * 0.17, -0.02, 0);
      hips.add(hip);
      const hipJoint = mesh(SPH, mt.furDark, 0, 0, 0);
      hipJoint.scale.set(0.115, 0.115, 0.115);
      hip.add(hipJoint);
      hip.add(mesh(new THREE.CapsuleGeometry(0.1, 0.36, 5, 12), mt.fur, 0, -0.24, 0));
      const knee = new THREE.Group();
      knee.position.set(0, -0.48, 0);
      hip.add(knee);
      const kneeJoint = mesh(SPH, mt.furDark, 0, 0, 0);
      kneeJoint.scale.set(0.09, 0.09, 0.09);
      knee.add(kneeJoint);
      knee.add(mesh(new THREE.CapsuleGeometry(0.088, 0.4, 5, 12), mt.fur, 0, -0.24, 0));
      const foot = new THREE.Group();
      foot.position.set(0, -0.5, 0);
      knee.add(foot);
      const fm = mesh(SPH, mt.furDark, 0, -0.2, 0.09);
      fm.scale.set(0.13, 0.1, 0.21);
      foot.add(fm);
      for (let t = 0; t < 3; t++) {
        const toe = mesh(SPH, mt.furDark, (t - 1) * 0.064, -0.21, 0.27);
        toe.scale.set(0.033, 0.028, 0.05);
        foot.add(toe);
      }
      legs.push({ side: s, hip, knee, foot });
    }

    const blob = M.blob(0.62);
    root.add(blob);

    root.userData = { hipY, hips, torso, head, jaw, eyes, arms, legs, belly, chest, mouthCavity, blob, phase: 0 };
    return root;
  };

  // 괴물 애니메이션: state(roam/hunt/vent), 속도에 맞춰 걷기
  M.animMonster = function (root, opt) {
    const d = root.userData;
    if (!d || !d.legs) return;
    const t = opt.t || 0;
    const hunt = opt.state === 'hunt';
    const vent = opt.state === 'vent';
    const moving = opt.moving == null ? 1 : opt.moving;
    const rate = hunt ? 8.4 : vent ? 10.2 : 4.6;
    d.phase += (opt.dt || 0.016) * rate * (0.35 + moving * 0.9);
    const ph = d.phase;
    const amp = 0.32 + moving * 0.42;
    for (const lg of d.legs) {
      const s = lg.side;
      const sw = Math.sin(ph + (s > 0 ? Math.PI : 0));
      lg.hip.rotation.x = sw * amp;
      lg.knee.rotation.x = Math.max(0, -Math.cos(ph + (s > 0 ? Math.PI : 0))) * 0.5 + 0.08;
      lg.foot.rotation.x = -lg.knee.rotation.x * 0.35;
    }
    for (const ar of d.arms) {
      const s = ar.side;
      const sw = Math.sin(ph + (s > 0 ? Math.PI : 0));
      if (hunt) {
        ar.shoulder.rotation.x = -1.15 + sw * 0.22;
        ar.shoulder.rotation.z = s * 0.34;
        ar.elbow.rotation.x = -0.7 - Math.abs(sw) * 0.3;
        ar.hand.rotation.x = 0.25;
      } else if (vent) {
        ar.shoulder.rotation.x = -0.4 + sw * 0.3;
        ar.shoulder.rotation.z = s * 1.25;
        ar.elbow.rotation.x = -0.5;
      } else {
        ar.shoulder.rotation.x = sw * 0.28 - 0.05;
        ar.shoulder.rotation.z = s * (0.12 + Math.sin(t * 0.7 + s) * 0.03);
        ar.elbow.rotation.x = -0.22 - Math.abs(sw) * 0.22;
        ar.hand.rotation.x = 0.1;
      }
    }
    const breathe = Math.sin(t * (hunt ? 7.5 : 3.1));
    d.hips.position.y = d.hipY + Math.abs(Math.sin(ph)) * 0.035 * moving + breathe * 0.006;
    d.torso.rotation.x = hunt ? 0.16 : vent ? -0.05 : 0.03 + breathe * 0.008;
    d.torso.rotation.z = Math.sin(ph * 0.5) * 0.02;
    d.head.rotation.z = Math.sin(ph * 0.5 + 1) * 0.05;
    d.head.rotation.x = (hunt ? -0.14 : vent ? 0.1 : 0.02) + breathe * 0.02;
    // 입
    const openTarget = hunt ? 0.62 : vent ? 0.8 : 0.34 + breathe * 0.1;
    d.jaw.rotation.x = (d.jaw.rotation.x || 0) + (openTarget + 0.26 - (d.jaw.rotation.x || 0)) * Math.min(1, (opt.dt || 0.016) * 6);
    // 눈 발광
    const glowK = hunt ? 1.15 : vent ? 1.3 : 0.62 + breathe * 0.12;
    for (const e of d.eyes) {
      e.glow.material.opacity = 0.35 + glowK * 0.5;
      const s2 = 0.34 + glowK * 0.14;
      e.glow.scale.set(s2, s2, 1);
    }
    if (d.blob) d.blob.scale.setScalar(1 - Math.abs(Math.sin(ph)) * 0.08 * moving);
  };

  /* ---------- 작업자(동료·플레이어) ---------- */
  M.worker = function (colorIdx) {
    const mt = M.materials();
    const idx = ((colorIdx | 0) % 6 + 6) % 6;
    const root = new THREE.Group();
    const body = new THREE.Group();
    body.position.y = 0.0;
    body.rotation.y = Math.PI;
    root.add(body);
    const suit = mt.suit[idx], hat = mt.hat[idx];

    const hipsY = 0.86;
    // 다리
    const legs = [];
    for (const s of [-1, 1]) {
      const hip = new THREE.Group();
      hip.position.set(s * 0.1, hipsY, 0);
      body.add(hip);
      const thigh = mesh(new THREE.CapsuleGeometry(0.065, 0.26, 3, 8), lam(0x222c36), 0, -0.17, 0);
      hip.add(thigh);
      const knee = new THREE.Group();
      knee.position.set(0, -0.36, 0);
      hip.add(knee);
      knee.add(mesh(new THREE.CapsuleGeometry(0.058, 0.24, 3, 8), lam(0x222c36), 0, -0.16, 0));
      const boot = mesh(new THREE.BoxGeometry(0.11, 0.09, 0.22), lam(0x11161b), 0, -0.32, 0.035);
      knee.add(boot);
      const sole = mesh(new THREE.BoxGeometry(0.115, 0.025, 0.23), lam(0x2a3238), 0, -0.365, 0.035);
      knee.add(sole);
      legs.push({ side: s, hip, knee });
    }
    // 몸통
    const torso = new THREE.Group();
    torso.position.set(0, hipsY + 0.02, 0);
    body.add(torso);
    const chest = mesh(new THREE.BoxGeometry(0.36, 0.42, 0.24), suit, 0, 0.22, 0);
    chest.geometry.translate(0, 0, 0);
    torso.add(chest);
    // 어깨 둥글게
    torso.add(mesh(new THREE.SphereGeometry(0.09, 10, 8), suit, -0.17, 0.4, 0));
    torso.add(mesh(new THREE.SphereGeometry(0.09, 10, 8), suit, 0.17, 0.4, 0));
    // 반사띠
    for (const y of [0.12, 0.3]) {
      const strip = mesh(new THREE.BoxGeometry(0.365, 0.035, 0.245), lam(0xdfe6e9, { emissive: 0x1a2024 }), 0, y, 0);
      torso.add(strip);
    }
    // 가슴 주머니
    torso.add(mesh(new THREE.BoxGeometry(0.1, 0.08, 0.02), lam(0x1a222b), -0.09, 0.2, 0.125));
    // 그랩팩 백팩
    const pack = new THREE.Group();
    pack.position.set(0, 0.24, -0.17);
    torso.add(pack);
    pack.add(mesh(new THREE.BoxGeometry(0.3, 0.32, 0.13), mt.metalDark, 0, 0, 0));
    pack.add(mesh(new THREE.BoxGeometry(0.32, 0.05, 0.15), mt.metal, 0, 0.14, 0));
    pack.add(mesh(new THREE.CylinderGeometry(0.062, 0.062, 0.24, 12), mt.blue, -0.075, -0.02, -0.08));
    pack.add(mesh(new THREE.CylinderGeometry(0.062, 0.062, 0.24, 12), mt.red, 0.075, -0.02, -0.08));
    pack.add(mesh(new THREE.TorusGeometry(0.064, 0.012, 6, 14), mt.blueLight, -0.075, 0.1, -0.08));
    pack.add(mesh(new THREE.TorusGeometry(0.064, 0.012, 6, 14), mt.redLight, 0.075, 0.1, -0.08));
    // 팔
    const arms = [];
    for (const s of [-1, 1]) {
      const sh = new THREE.Group();
      sh.position.set(s * 0.2, 0.38, 0);
      torso.add(sh);
      sh.add(mesh(new THREE.CapsuleGeometry(0.055, 0.2, 3, 8), suit, 0, -0.13, 0));
      const elbow = new THREE.Group();
      elbow.position.set(0, -0.25, 0);
      sh.add(elbow);
      elbow.add(mesh(new THREE.CapsuleGeometry(0.048, 0.18, 3, 8), suit, 0, -0.11, 0));
      const glove = mesh(new THREE.SphereGeometry(0.062, 10, 8), s < 0 ? mt.blue : mt.red, 0, -0.24, 0.01);
      glove.scale.set(1, 1.15, 0.8);
      elbow.add(glove);
      arms.push({ side: s, shoulder: sh, elbow });
    }
    // 머리
    const head = new THREE.Group();
    head.position.set(0, 0.56, 0.005);
    torso.add(head);
    const neck = mesh(new THREE.CylinderGeometry(0.055, 0.065, 0.08, 10), mt.skin, 0, -0.02, 0);
    head.add(neck);
    const face = mesh(new THREE.SphereGeometry(0.115, 14, 12), mt.skin, 0, 0.1, 0);
    face.scale.set(0.95, 1.08, 0.95);
    head.add(face);
    // 눈·입
    for (const s of [-1, 1]) head.add(mesh(new THREE.SphereGeometry(0.016, 8, 6), basic(0x141714), s * 0.042, 0.11, 0.1));
    head.add(mesh(new THREE.BoxGeometry(0.045, 0.012, 0.01), basic(0x6b3a2a), 0, 0.06, 0.104));
    // 안전모
    const dome = mesh(new THREE.SphereGeometry(0.118, 14, 10, 0, Math.PI * 2, 0, Math.PI * 0.58), hat, 0, 0.152, 0);
    head.add(dome);
    const brim = mesh(new THREE.CylinderGeometry(0.132, 0.135, 0.018, 16), hat, 0, 0.152, 0.026);
    head.add(brim);
    const ridge = mesh(new THREE.BoxGeometry(0.026, 0.03, 0.18), hat, 0, 0.205, 0);
    head.add(ridge);
    // 안전모 반사
    head.add(mesh(new THREE.SphereGeometry(0.03, 8, 6), new THREE.MeshBasicMaterial({ color: 0xffffff, transparent: true, opacity: 0.18 }), -0.05, 0.19, 0.06));

    const blob = M.blob(0.34);
    root.add(blob);
    root.userData = { legs, arms, torso, head, pack, blob, phase: Math.random() * 6.28, carryMesh: null, body };
    return root;
  };

  M.animWorker = function (root, opt) {
    const d = root.userData;
    if (!d) return;
    d.phase += (opt.dt || 0.016) * (6.2 + (opt.speed || 0) * 1.6) * (opt.moving ? 1 : 0.15);
    const ph = d.phase, m = opt.moving ? 1 : 0;
    for (const lg of d.legs) {
      const sw = Math.sin(ph + (lg.side > 0 ? Math.PI : 0));
      lg.hip.rotation.x = sw * 0.62 * m;
      lg.knee.rotation.x = Math.max(0, -Math.cos(ph + (lg.side > 0 ? Math.PI : 0))) * 0.55 * m;
    }
    for (const ar of d.arms) {
      const sw = Math.sin(ph + (ar.side > 0 ? Math.PI : 0));
      if (opt.carry) {
        ar.shoulder.rotation.x = -1.0;
        ar.elbow.rotation.x = -0.55;
      } else {
        ar.shoulder.rotation.x = sw * 0.5 * m;
        ar.elbow.rotation.x = -0.22 - Math.abs(sw) * 0.2 * m;
      }
    }
    d.torso.rotation.z = Math.sin(ph * 0.5) * 0.02 * m;
    d.body.position.y = Math.abs(Math.sin(ph)) * 0.025 * m;
    d.head.rotation.y = Math.sin(opt.t * 0.6 + d.phase * 0.1) * 0.18;
    if (d.blob) d.blob.scale.setScalar(1 - Math.abs(Math.sin(ph)) * 0.06 * m);
  };

  /* ---------- 1인칭 그랩팩 손 ---------- */
  // 손가락이 -Z(앞)으로 뻗는 장갑. 카메라 앞에 놓여 화면 하단을 채운다.
  M.grabbpackHand = function (side) {
    const mt = M.materials();
    const isBlue = side === 0;
    const root = new THREE.Group();
    const gloveMat = isBlue ? mt.blue : mt.red;
    const glowM = isBlue ? mt.blueLight : mt.redLight;

    // 소매 (카메라 쪽으로 이어져 화면 밖으로)
    const sleeve = new THREE.Mesh(new THREE.CylinderGeometry(0.058, 0.07, 0.3, 14), mt.metalDark);
    sleeve.rotation.x = Math.PI * 0.5;
    sleeve.position.set(0, -0.015, 0.2);
    root.add(sleeve);
    const cuff = new THREE.Mesh(new THREE.CylinderGeometry(0.062, 0.062, 0.05, 14), lam(0x2a3339));
    cuff.rotation.x = Math.PI * 0.5;
    cuff.position.set(0, -0.015, 0.055);
    root.add(cuff);
    const ring = new THREE.Mesh(new THREE.TorusGeometry(0.058, 0.01, 6, 18), glowM);
    ring.position.set(0, -0.015, 0.09);
    root.add(ring);

    const palm = new THREE.Group();
    palm.position.set(0, -0.015, 0);
    root.add(palm);

    // 손등 (둥근 판)
    const back = new THREE.Mesh(new THREE.SphereGeometry(1, 18, 14), gloveMat);
    back.scale.set(0.088, 0.098, 0.048);
    back.position.set(0, -0.03, -0.03);
    palm.add(back);
    // 손가락 뿌리 마디 판
    const knuckle = new THREE.Mesh(new THREE.BoxGeometry(0.15, 0.062, 0.055), gloveMat);
    knuckle.position.set(0, 0.028, -0.062);
    palm.add(knuckle);
    // 손바닥 패드 (발광)
    const pad = new THREE.Mesh(new THREE.CircleGeometry(0.032, 14), glowM);
    pad.position.set(0, -0.035, -0.075);
    pad.rotation.y = Math.PI;
    palm.add(pad);
    // 손등 하이라이트
    const gloss = new THREE.Mesh(new THREE.SphereGeometry(0.03, 10, 8), new THREE.MeshBasicMaterial({ color: 0xffffff, transparent: true, opacity: 0.12 }));
    gloss.position.set(-0.025, 0.02, 0.012);
    palm.add(gloss);

    const fingers = [];
    const lens = [0.058, 0.05, 0.044];
    for (let i = 0; i < 4; i++) {
      const base = new THREE.Group();
      base.position.set((i - 1.5) * 0.036, 0.03, -0.086);
      base.rotation.x = Math.PI * 0.5;
      base.rotation.z = (i - 1.5) * 0.06;
      palm.add(base);
      const segs = [];
      let parent = base;
      let y = 0;
      for (let k = 0; k < 3; k++) {
        const seg = new THREE.Mesh(new THREE.CapsuleGeometry(0.019 - k * 0.002, lens[k], 2, 8), gloveMat);
        seg.position.set(0, -0.012, 0);
        parent.add(seg);
        segs.push(seg);
        const next = new THREE.Group();
        next.position.set(0, -0.028 - lens[k] * 0.55, 0);
        parent.add(next);
        parent = next;
      }
      fingers.push({ base, segs });
    }
    // 엄지
    const thumb = new THREE.Group();
    thumb.position.set(isBlue ? 0.082 : -0.082, -0.02, -0.055);
    thumb.rotation.set(Math.PI * 0.45, 0, isBlue ? 0.7 : -0.7);
    palm.add(thumb);
    const tseg = new THREE.Mesh(new THREE.CapsuleGeometry(0.021, 0.058, 2, 8), gloveMat);
    tseg.position.set(0, -0.03, 0);
    thumb.add(tseg);
    const ttip = new THREE.Group();
    ttip.position.set(0, -0.062, 0);
    thumb.add(ttip);
    const tseg2 = new THREE.Mesh(new THREE.CapsuleGeometry(0.018, 0.04, 2, 8), gloveMat);
    tseg2.position.set(0, -0.022, 0);
    ttip.add(tseg2);

    root.userData = { side, palm, fingers, thumb, ttip, gloveMat };
    return root;
  };

  M.animGrabpack = function (root, opt) {
    const d = root.userData;
    if (!d) return;
    const t = opt.t || 0;
    const curl = U0(clamp01(opt.curl || 0), 0, 1);
    for (let i = 0; i < d.fingers.length; i++) {
      const f = d.fingers[i];
      f.base.rotation.x = Math.PI * 0.5 + curl * 1.15 + Math.sin(t * 2.2 + i * 0.7) * 0.012;
      f.base.rotation.z = (i - 1.5) * 0.06 * (1 - curl * 0.6);
      // 마디 굽힘
      const kids = f.base.children;
      let idx = 0;
      for (const c of kids) {
        if (c.isGroup) {
          c.rotation.x = -curl * (idx === 0 ? 0.85 : 0.6);
          idx++;
        }
      }
    }
    d.thumb.rotation.x = Math.PI * 0.45 - curl * 0.5;
    d.thumb.rotation.z = (d.side === 0 ? 0.7 : -0.7) * (1 - curl * 0.25);
    d.ttip.rotation.x = -curl * 0.7;
  };

  function clamp01(v) { return v < 0 ? 0 : v > 1 ? 1 : v; }
  function U0(v) { return v; }

  /* ---------- 프롭 (Three.js 입체) ---------- */
  // 각 프롭은 {obj, kind, update(dt,t)} 반환
  M.prop = function (type, opt) {
    const mt = M.materials();
    const o = opt || {};
    const g = new THREE.Group();
    const api = { obj: g, kind: type, dynamic: null };

    switch (type) {
      case 'statue': {
        // 거대 3D 블루 동상 (금속 청동 톤)
        const ped = mesh(new THREE.BoxGeometry(2.1, 0.5, 1.35), lam(0x565044), 0, 0.25, 0);
        g.add(ped);
        g.add(mesh(new THREE.BoxGeometry(1.9, 0.09, 1.18), lam(0x776c58), 0, 0.53, 0));
        g.add(mesh(new THREE.BoxGeometry(2.25, 0.1, 1.48), lam(0x3a352b), 0, 0.05, 0));
        g.add(mesh(new THREE.BoxGeometry(2.16, 0.06, 1.4), lam(0x8a7d64), 0, 0.46, 0));
        // 명판
        const plate = mesh(new THREE.BoxGeometry(1.0, 0.26, 0.03), lam(0x2b2820), 0, 0.26, 0.69);
        g.add(plate);
        const mono = M.monster();
        mono.scale.setScalar(1.18);
        mono.position.set(0, 0.5, 0);
        for (const m of [mono]) {
          m.traverse((c) => {
            if (c.isMesh && c.material && c.material.isMeshLambertMaterial && c.material.map) {
              c.material = c.material === mt.fur ? mt.furStatue : c.material;
            }
          });
        }
        // 동상 전용 재질로 (fur → 청동, 입술 → 어두운 적동)
        mono.traverse((c) => {
          if (!c.isMesh) return;
          const m = c.material;
          if (m === mt.fur) c.material = mt.furStatue;
          else if (m === mt.furDark) c.material = lam(0x443a1f);
          else if (m === mt.gum) c.material = lam(0x5a211b);
          else if (m === mt.tooth) c.material = lam(0x9a9074);
          else if (m === mt.eyeWhite) c.material = lam(0xb5ab88);
          else if (m === mt.iris) c.material = basic(0xc9bf92);
          else if (m === mt.pupil) c.material = basic(0x1e1a12);
          else if (m.isSprite) c.material.opacity = 0;
        });
        if (mono.userData.blob) mono.userData.blob.visible = false;
        mono.userData.jaw.rotation.x = 0.32;
        g.add(mono);
        api.obj.userData.monster = mono;
        // 받침 조명
        api.light = new THREE.PointLight(0xffcf7a, 0.55, 5.5, 2);
        api.light.position.set(0, 1.6, 0.7);
        g.add(api.light);
        break;
      }
      case 'powerpole': {
        const side = o.side === 0 || o.side === 'blue' ? 0 : 1;
        const col = side === 0 ? mt.blue : mt.red;
        const glowM = side === 0 ? mt.blueLight : mt.redLight;
        g.add(mesh(new THREE.CylinderGeometry(0.075, 0.095, 1.5, 10), mt.metalDark, 0, 0.75, 0));
        g.add(mesh(new THREE.CylinderGeometry(0.11, 0.11, 0.07, 12), mt.metal, 0, 1.5, 0));
        g.add(mesh(new THREE.BoxGeometry(0.26, 0.16, 0.2), mt.metalDark, 0, 1.5, 0.02));
        const knob = mesh(new THREE.SphereGeometry(0.085, 12, 10), col, 0, 1.58, 0.04);
        g.add(knob);
        const ring1 = mesh(new THREE.TorusGeometry(0.105, 0.014, 6, 16), glowM, 0, 1.58, 0.04);
        g.add(ring1);
        const ring2 = mesh(new THREE.TorusGeometry(0.13, 0.008, 6, 16), glowM, 0, 1.45, 0.04);
        g.add(ring2);
        // 케이블
        const cable = new THREE.CatmullRomCurve3([V3(0.1, 0.24, 0.02), V3(0.18, 0.7, 0.06), V3(0.06, 1.24, 0.03), V3(0, 1.5, 0.02)]);
        g.add(mesh(new THREE.TubeGeometry(cable, 10, 0.016, 6, false), mt.rubber, 0, 0, 0));
        // 케이블 타이
        for (let i = 0; i < 3; i++) g.add(mesh(new THREE.TorusGeometry(0.028, 0.007, 4, 8), mt.metal, 0.12 - i * 0.02, 0.45 + i * 0.3, 0.04));
        const light = new THREE.PointLight(side === 0 ? 0x3a7bff : 0xff3a4a, 0.0, 5.2, 2);
        light.position.set(0, 1.58, 0.1);
        g.add(light);
        api.light = light;
        api.glowMat = glowM;
        api.rings = [ring1, ring2];
        api.update = (dt, t, state) => {
          const on = state && state.latched;
          light.intensity += ((on ? 1.15 : 0.22) - light.intensity) * Math.min(1, dt * 5);
          const pulse = on ? 0.9 + Math.sin(t * 6) * 0.12 : 0.45 + Math.sin(t * 1.7) * 0.12;
          ring1.scale.setScalar(pulse);
          ring2.rotation.z += dt * (on ? 1.7 : 0.5);
          ring2.scale.setScalar(on ? 1.05 + Math.sin(t * 3) * 0.1 : 0.9);
        };
        break;
      }
      case 'battery': {
        g.add(mesh(new THREE.CylinderGeometry(0.13, 0.13, 0.34, 14), mt.metal, 0, 0.18, 0));
        g.add(mesh(new THREE.CylinderGeometry(0.132, 0.132, 0.05, 14), lam(0x1d3b2a), 0, 0.18, 0));
        g.add(mesh(new THREE.CylinderGeometry(0.135, 0.135, 0.03, 14), mt.metalDark, 0, 0.34, 0));
        const core = mesh(new THREE.CylinderGeometry(0.09, 0.09, 0.2, 12), basic(0x8dffb0), 0, 0.18, 0);
        core.material.transparent = true; core.material.opacity = 0.55;
        g.add(core);
        g.add(mesh(new THREE.BoxGeometry(0.05, 0.14, 0.02), mt.hazard, 0, 0.2, 0.132));
        const halo = new THREE.Sprite(new THREE.SpriteMaterial({ map: glowTex('rgba(120,255,170,0.9)'), transparent: true, blending: THREE.AdditiveBlending, depthWrite: false }));
        halo.scale.set(0.9, 0.9, 1);
        halo.position.set(0, 0.2, 0);
        g.add(halo);
        const l = new THREE.PointLight(0x62ffa0, 0.8, 3.2, 2);
        l.position.set(0, 0.25, 0);
        g.add(l);
        api.light = l;
        api.update = (dt, t) => { halo.material.opacity = 0.5 + Math.sin(t * 3.4) * 0.22; };
        break;
      }
      case 'socket': {
        g.add(mesh(new THREE.BoxGeometry(0.7, 0.95, 0.34), mt.metalDark, 0, 0.48, 0));
        g.add(mesh(new THREE.BoxGeometry(0.78, 0.1, 0.4), mt.metal, 0, 0.95, 0));
        g.add(mesh(new THREE.BoxGeometry(0.5, 0.42, 0.06), lam(0x1b2429), 0, 0.55, 0.19));
        const led = mesh(new THREE.SphereGeometry(0.035, 8, 6), mt.amber, 0, 0.84, 0.2);
        g.add(led);
        const slot = mesh(new THREE.BoxGeometry(0.26, 0.06, 0.1), basic(0x6dffa8), 0, 0.42, 0.2);
        slot.material.transparent = true; slot.material.opacity = 0.5;
        g.add(slot);
        // 나사·배선
        for (let i = -1; i <= 1; i += 2) g.add(mesh(new THREE.CylinderGeometry(0.022, 0.022, 0.02, 6), mt.metal, i * 0.3, 0.88, 0.21));
        const cbl = new THREE.CatmullRomCurve3([V3(0, 0.1, -0.15), V3(-0.3, 0.05, -0.2), V3(-0.6, 0.35, -0.1), V3(-0.7, 0.9, 0.0)]);
        g.add(mesh(new THREE.TubeGeometry(cbl, 12, 0.022, 6, false), mt.rubber, 0, 0, 0));
        const l = new THREE.PointLight(0x6dffa8, 0.0, 3.4, 2);
        l.position.set(0, 0.6, 0.4);
        g.add(l);
        api.light = l;
        api.update = (dt, t, st) => {
          const on = st && st.done;
          slot.material.opacity = on ? 0.85 : 0.25 + Math.abs(Math.sin(t * 2.4)) * 0.3;
          l.intensity += ((on ? 1.0 : 0.2) - l.intensity) * Math.min(1, dt * 5);
        };
        break;
      }
      case 'scanner': {
        g.add(mesh(new THREE.CylinderGeometry(0.16, 0.2, 0.1, 12), mt.metal, 0, 0.05, 0));
        g.add(mesh(new THREE.CylinderGeometry(0.05, 0.05, 0.9, 8), mt.metalDark, 0, 0.5, 0));
        const headG = new THREE.Group();
        headG.position.set(0, 1.0, 0);
        g.add(headG);
        headG.add(mesh(new THREE.BoxGeometry(0.34, 0.26, 0.24), mt.metalDark, 0, 0, 0));
        headG.add(mesh(new THREE.CylinderGeometry(0.1, 0.1, 0.06, 14), mt.rubber, 0, 0.02, 0.13));
        const lens = mesh(new THREE.SphereGeometry(0.085, 12, 10), basic(0xff5a5a), 0, 0.02, 0.16);
        headG.add(lens);
        const beam = mesh(new THREE.ConeGeometry(0.26, 0.9, 14, 1, true), new THREE.MeshBasicMaterial({ color: 0xff4040, transparent: true, opacity: 0.12, side: THREE.DoubleSide, depthWrite: false }), 0, 0.02, 0.63);
        beam.rotation.x = Math.PI * 0.5;
        headG.add(beam);
        headG.add(mesh(new THREE.BoxGeometry(0.07, 0.16, 0.02), mt.hazard, 0.12, -0.02, 0.125));
        const l = new THREE.PointLight(0xff5555, 0.5, 3.6, 2);
        l.position.set(0, 1.05, 0.3);
        g.add(l);
        api.light = l;
        api.head = headG;
        api.update = (dt, t, st) => {
          const on = st && st.done;
          headG.rotation.y = Math.sin(t * (on ? 3.4 : 1.1)) * (on ? 0.9 : 0.55);
          beam.material.opacity = on ? 0.22 + Math.sin(t * 6) * 0.07 : 0.08;
          lens.material.color.setHex(on ? 0x6dffa8 : 0xff5a5a);
          l.color.setHex(on ? 0x6dffa8 : 0xff5555);
          l.intensity = on ? 0.85 : 0.42;
        };
        break;
      }
      case 'lever': {
        g.add(mesh(new THREE.BoxGeometry(0.26, 0.74, 0.22), mt.metalDark, 0, 0.37, 0));
        g.add(mesh(new THREE.BoxGeometry(0.3, 0.14, 0.26), mt.hazard, 0, 0.06, 0));
        g.add(mesh(new THREE.BoxGeometry(0.22, 0.18, 0.03), lam(0x171d20), 0, 0.55, 0.12));
        const pivot = new THREE.Group();
        pivot.position.set(0, 0.62, 0.06);
        g.add(pivot);
        pivot.add(mesh(new THREE.CylinderGeometry(0.03, 0.03, 0.52, 8), mt.metal, 0, 0.26, 0));
        const knob = mesh(new THREE.SphereGeometry(0.075, 12, 10), mt.red, 0, 0.52, 0);
        pivot.add(knob);
        pivot.rotation.x = 0.5;
        const l = new THREE.PointLight(0xff4444, 0.0, 3.0, 2);
        l.position.set(0, 0.9, 0.2);
        g.add(l);
        api.light = l;
        api.pivot = pivot;
        api.update = (dt, t, st) => {
          const on = st && st.done;
          pivot.rotation.x += ((on ? -0.55 : 0.5) - pivot.rotation.x) * Math.min(1, dt * 6);
          l.intensity += ((on ? 0.7 : 0.18) - l.intensity) * Math.min(1, dt * 5);
        };
        break;
      }
      case 'conveyor': {
        // 벨트 프레임 + 롤러 + 움직이는 벨트 + 위에 실린 장난감 상자
        const len = 2.0, wid = 0.66;
        for (const s of [-1, 1]) g.add(mesh(new THREE.BoxGeometry(len, 0.09, 0.06), mt.metalDark, 0, 0.66, s * wid / 2));
        for (const s of [-1, 1]) g.add(mesh(new THREE.BoxGeometry(0.08, 0.62, 0.08), mt.metalDark, s * (len / 2 - 0.09), 0.33, wid / 2));
        for (let i = -1; i <= 1; i++) g.add(mesh(new THREE.CylinderGeometry(0.035, 0.035, 0.62, 8), mt.metal, i * 0.62, 0.2, 0));
        // 롤러
        for (let i = 0; i < 9; i++) {
          const r = mesh(new THREE.CylinderGeometry(0.055, 0.055, wid - 0.06, 10), mt.metal, -len / 2 + 0.14 + i * (len - 0.28) / 8, 0.63, 0);
          r.rotation.x = Math.PI / 2;
          g.add(r);
        }
        // 벨트 (스크롤 텍스처)
        const bc = cv(64, 64), bx = bc.getContext('2d');
        bx.fillStyle = '#22282b'; bx.fillRect(0, 0, 64, 64);
        bx.strokeStyle = '#3a4448'; bx.lineWidth = 5;
        for (let i = 0; i < 4; i++) { bx.beginPath(); bx.moveTo(0, i * 16 + 6); bx.lineTo(64, i * 16 + 6); bx.stroke(); }
        bx.fillStyle = 'rgba(120,90,40,0.2)';
        for (let i = 0; i < 20; i++) bx.fillRect(Math.random() * 64, Math.random() * 64, 4, 2);
        const beltT = tex(bc, 4, 1);
        const belt = mesh(new THREE.BoxGeometry(len - 0.06, 0.03, wid - 0.02), new THREE.MeshLambertMaterial({ map: beltT, color: 0x9aa4a8 }), 0, 0.7, 0);
        g.add(belt);
        // 위의 장난감 상자들
        const boxes = [];
        for (let i = 0; i < 3; i++) {
          const b = new THREE.Group();
          b.add(mesh(new THREE.BoxGeometry(0.34, 0.3, 0.32), mt.cardboard, 0, 0.15, 0));
          b.add(mesh(new THREE.BoxGeometry(0.35, 0.05, 0.33), mt.hazard, 0, 0.3, 0));
          b.add(mesh(new THREE.BoxGeometry(0.36, 0.02, 0.34), lam(0x2d2118), 0, 0.12, 0));
          b.position.set(-len / 2 + i * 0.7, 0.72, 0);
          g.add(b);
          boxes.push(b);
        }
        api.update = (dt, t) => {
          beltT.offset.x -= dt * 0.22;
          for (let i = 0; i < boxes.length; i++) {
            const b = boxes[i];
            b.position.x += dt * 0.42;
            if (b.position.x > len / 2 + 0.2) b.position.x = -len / 2 - 0.4;
            b.rotation.y = Math.sin(t * 0.6 + i) * 0.04;
          }
        };
        break;
      }
      case 'crate': {
        const s = 0.52 * (o.s || 1);
        g.add(mesh(new THREE.BoxGeometry(s * 2, s * 1.75, s * 1.7), mt.wood, 0, s * 0.875, 0));
        // 판자 홈
        for (let i = 0; i < 3; i++) {
          g.add(mesh(new THREE.BoxGeometry(s * 2.02, 0.035, 0.03), mt.woodDark, 0, s * 0.35 + i * s * 0.5, s * 0.86));
          g.add(mesh(new THREE.BoxGeometry(s * 2.02, 0.035, 0.03), mt.woodDark, 0, s * 0.35 + i * s * 0.5, -s * 0.86));
        }
        // 테두리
        for (const x of [-1, 1]) g.add(mesh(new THREE.BoxGeometry(0.05, s * 1.78, s * 0.06), mt.woodDark, x * s * 0.98, s * 0.875, s * 0.85));
        g.add(mesh(new THREE.BoxGeometry(s * 0.8, s * 0.34, 0.02), lam(0x3a2a1a), 0, s * 1.1, s * 0.87));
        g.add(mesh(new THREE.BoxGeometry(s * 1.4, 0.04, s * 1.72), mt.woodDark, 0, s * 1.76, 0));
        break;
      }
      case 'shelf': {
        g.add(mesh(new THREE.BoxGeometry(1.3, 0.06, 0.8), mt.metalDark, 0, 0.03, 0));
        for (const x of [-1, 1]) for (const z of [-1, 1]) g.add(mesh(new THREE.BoxGeometry(0.07, 1.85, 0.07), mt.metalDark, x * 0.6, 0.92, z * 0.34));
        for (let i = 0; i < 4; i++) {
          const y = 0.35 + i * 0.45;
          g.add(mesh(new THREE.BoxGeometry(1.28, 0.04, 0.78), mt.metal, 0, y, 0));
          // 물건들
          if (i < 3) {
            for (let k = 0; k < 3; k++) {
              const b = mesh(new THREE.BoxGeometry(0.26 + Math.random() * 0.1, 0.2, 0.34), k % 2 ? mt.cardboard : lam(0x5a6a72), -0.42 + k * 0.42, y + 0.12, 0);
              b.rotation.y = (Math.random() - 0.5) * 0.2;
              g.add(b);
            }
          }
        }
        break;
      }
      case 'press': {
        // 장난감 압착 프레스
        g.add(mesh(new THREE.BoxGeometry(2.3, 0.3, 1.0), mt.metalDark, 0, 0.15, 0));
        for (const x of [-1, 1]) for (const z of [-1, 1]) g.add(mesh(new THREE.BoxGeometry(0.16, 2.3, 0.16), mt.metal, x * 1.0, 1.15, z * 0.4));
        g.add(mesh(new THREE.BoxGeometry(2.2, 0.24, 0.9), mt.metalDark, 0, 2.3, 0));
        const ram = mesh(new THREE.BoxGeometry(1.5, 0.5, 0.7), mt.metal, 0, 1.6, 0);
        g.add(ram);
        g.add(mesh(new THREE.CylinderGeometry(0.1, 0.1, 0.55, 10), mt.metalDark, 0, 2.0, 0));
        g.add(mesh(new THREE.BoxGeometry(0.5, 0.35, 0.34), lam(0x2a3238), 1.2, 1.5, 0.4));
        const lampR = mesh(new THREE.SphereGeometry(0.05, 8, 6), mt.redEmerg, 1.2, 1.72, 0.4);
        g.add(lampR);
        // 위험 표시
        g.add(mesh(new THREE.BoxGeometry(1.6, 0.1, 0.02), mt.hazard, 0, 1.0, 0.5));
        const l = new THREE.PointLight(0xff5544, 0.35, 3.4, 2);
        l.position.set(0, 1.7, 0.6);
        g.add(l);
        api.update = (dt, t) => {
          ram.position.y = 1.55 + Math.sin(t * 0.85) * 0.28;
          lampR.material.color.offsetHSL(0, 0, 0);
          lampR.visible = Math.sin(t * 3) > -0.3;
        };
        break;
      }
      case 'teddy': {
        // 거대 곰인형 (블루 미니 버전, 의인화되지 않은 귀여운 형태)
        const body = mesh(new THREE.SphereGeometry(1, 14, 12), lam(0x2c5fb8), 0, 0.52, 0);
        body.scale.set(0.42, 0.5, 0.36);
        g.add(body);
        const head = mesh(new THREE.SphereGeometry(0.33, 14, 12), lam(0x2c5fb8), 0, 1.06, 0.02);
        g.add(head);
        for (const s of [-1, 1]) {
          const ear = mesh(new THREE.SphereGeometry(0.12, 10, 8), lam(0x2c5fb8), s * 0.24, 1.3, 0);
          ear.scale.set(1, 1, 0.7);
          g.add(ear);
          g.add(mesh(new THREE.SphereGeometry(0.07, 8, 6), lam(0x8fb6ea), s * 0.24, 1.3, 0.08));
          // 팔
          const arm = mesh(new THREE.CapsuleGeometry(0.1, 0.24, 3, 8), lam(0x2c5fb8), s * 0.42, 0.62, 0);
          arm.rotation.z = s * 0.55;
          g.add(arm);
          // 발
          const foot = mesh(new THREE.SphereGeometry(0.13, 10, 8), lam(0x2c5fb8), s * 0.2, 0.12, 0.1);
          foot.scale.set(1, 0.75, 1.3);
          g.add(foot);
        }
        const muzzle = mesh(new THREE.SphereGeometry(0.15, 12, 10), lam(0x8fb6ea), 0, 1.02, 0.26);
        muzzle.scale.set(1, 0.72, 0.75);
        g.add(muzzle);
        g.add(mesh(new THREE.SphereGeometry(0.045, 8, 6), mt.rubber, 0, 1.07, 0.35));
        for (const s of [-1, 1]) g.add(mesh(new THREE.SphereGeometry(0.035, 8, 6), mt.rubber, s * 0.1, 1.16, 0.27));
        // 실밥·찢어진 봉제선
        g.add(mesh(new THREE.BoxGeometry(0.2, 0.02, 0.02), lam(0xd8c9a8), 0.12, 0.72, 0.32));
        // 목에 달린 태그
        g.add(mesh(new THREE.TorusGeometry(0.2, 0.012, 6, 14), mt.rubber, 0, 0.8, 0));
        break;
      }
      case 'toyheap': {
        const r = rnd(o.seed || 31);
        const cols = [0xff5a5a, 0xffd35a, 0x5ad3ff, 0x8dff9c, 0xc98dff];
        for (let i = 0; i < 9; i++) {
          const rr = 0.1 + r() * 0.14;
          const b = mesh(new THREE.SphereGeometry(rr, 8, 6), lam(cols[(r() * cols.length) | 0]), (r() - 0.5) * 0.9, rr * 0.8, (r() - 0.5) * 0.7);
          b.scale.set(1, 0.7 + r() * 0.5, 1);
          b.rotation.set(r(), r(), r());
          g.add(b);
        }
        for (let i = 0; i < 3; i++) {
          const bx = mesh(new THREE.BoxGeometry(0.16, 0.16, 0.16), lam(cols[i]), (r() - 0.5) * 0.8, 0.09 + i * 0.04, (r() - 0.5) * 0.5);
          bx.rotation.set(r() * 2, r() * 2, r() * 2);
          g.add(bx);
        }
        break;
      }
      case 'barrel': {
        g.add(mesh(new THREE.CylinderGeometry(0.32, 0.32, 0.92, 16), mt.rust, 0, 0.46, 0));
        for (const y of [0.2, 0.46, 0.72]) g.add(mesh(new THREE.TorusGeometry(0.33, 0.022, 6, 18), mt.metal, 0, y, 0).rotateX(Math.PI / 2));
        g.add(mesh(new THREE.CylinderGeometry(0.33, 0.33, 0.05, 16), mt.metalDark, 0, 0.93, 0));
        g.add(mesh(new THREE.CylinderGeometry(0.05, 0.05, 0.05, 8), mt.metal, 0.12, 0.96, 0));
        g.add(mesh(new THREE.BoxGeometry(0.2, 0.16, 0.02), mt.hazard, 0, 0.6, 0.32));
        break;
      }
      case 'pallet': {
        for (let i = 0; i < 3; i++) g.add(mesh(new THREE.BoxGeometry(1.1, 0.05, 0.14), mt.wood, 0, 0.14, -0.34 + i * 0.34));
        for (let i = 0; i < 4; i++) g.add(mesh(new THREE.BoxGeometry(0.12, 0.12, 0.8), mt.woodDark, -0.45 + i * 0.3, 0.06, 0));
        // 실린 상자
        const b = mesh(new THREE.BoxGeometry(0.62, 0.44, 0.5), mt.cardboard, -0.1, 0.4, 0);
        b.rotation.y = 0.08;
        g.add(b);
        g.add(mesh(new THREE.BoxGeometry(0.63, 0.06, 0.51), mt.hazard, -0.1, 0.6, 0));
        const b2 = mesh(new THREE.BoxGeometry(0.4, 0.3, 0.36), mt.cardboard, 0.34, 0.68, 0.02);
        b2.rotation.y = -0.2;
        g.add(b2);
        break;
      }
      case 'fan': {
        const frame = mesh(new THREE.BoxGeometry(1.1, 1.1, 0.12), mt.metalDark, 0, 0, 0);
        g.add(frame);
        const hole = mesh(new THREE.CircleGeometry(0.46, 20), lam(0x0a0d0f), 0, 0, -0.07);
        hole.rotation.y = Math.PI;
        g.add(hole);
        const blades = new THREE.Group();
        blades.position.set(0, 0, -0.08);
        for (let i = 0; i < 4; i++) {
          const bl = mesh(new THREE.BoxGeometry(0.4, 0.11, 0.02), mt.metal, 0.22, 0, 0);
          bl.rotation.z = i * Math.PI / 2;
          const holder = new THREE.Group();
          holder.rotation.z = i * Math.PI / 2;
          const bl2 = mesh(new THREE.BoxGeometry(0.36, 0.1, 0.02), lam(0x8b969b), 0.2, 0, 0);
          bl2.rotation.z = 0.35;
          bl2.rotation.x = 0.2;
          holder.add(bl2);
          blades.add(holder);
        }
        blades.add(mesh(new THREE.SphereGeometry(0.09, 10, 8), mt.metalDark, 0, 0, 0));
        g.add(blades);
        // 그릴
        for (let i = -2; i <= 2; i++) g.add(mesh(new THREE.BoxGeometry(1.0, 0.025, 0.025), mt.metal, 0, i * 0.2, -0.06));
        api.update = (dt) => { blades.rotation.z += dt * 7.5; };
        break;
      }
      case 'ventgate': {
        g.add(mesh(new THREE.BoxGeometry(2.0, 2.3, 0.12), mt.metalDark, 0, 1.15, 0));
        for (let i = 0; i < 9; i++) g.add(mesh(new THREE.BoxGeometry(1.84, 0.1, 0.06), mt.metal, 0, 0.28 + i * 0.24, 0.08));
        g.add(mesh(new THREE.BoxGeometry(2.0, 0.16, 0.16), mt.hazard, 0, 0.14, 0.06));
        g.add(mesh(new THREE.BoxGeometry(2.0, 0.16, 0.16), mt.hazard, 0, 2.16, 0.06));
        // 자물쇠
        g.add(mesh(new THREE.BoxGeometry(0.3, 0.24, 0.1), mt.metal, 0.6, 1.15, 0.12));
        const led = mesh(new THREE.SphereGeometry(0.03, 8, 6), mt.redEmerg, 0.6, 1.2, 0.18);
        g.add(led);
        break;
      }
      case 'ventdoor': {
        g.add(mesh(new THREE.BoxGeometry(1.9, 2.1, 0.1), mt.metalDark, 0, 1.05, 0));
        for (let i = 0; i < 8; i++) g.add(mesh(new THREE.BoxGeometry(1.7, 0.14, 0.05), mt.metal, 0, 0.24 + i * 0.24, 0.07));
        g.add(mesh(new THREE.BoxGeometry(1.9, 0.14, 0.14), mt.hazard, 0, 0.12, 0.05));
        g.add(mesh(new THREE.SphereGeometry(0.06, 8, 6), mt.redEmerg, 0, 1.1, 0.1));
        break;
      }
      case 'exitshutter': {
        // 롤업 셔터 (열리면 말려 올라감)
        const panel = new THREE.Group();
        g.add(panel);
        for (let i = 0; i < 11; i++) panel.add(mesh(new THREE.BoxGeometry(2.1, 0.24, 0.09), mt.metal, 0, 0.13 + i * 0.25, 0));
        const bar = mesh(new THREE.BoxGeometry(2.2, 0.18, 0.16), mt.hazard, 0, 0.09, 0);
        panel.add(bar);
        g.add(mesh(new THREE.BoxGeometry(2.4, 0.34, 0.3), mt.metalDark, 0, 2.9, 0));
        g.add(mesh(new THREE.BoxGeometry(2.3, 0.16, 0.02), lam(0x18201f), 0, 2.55, 0.16));
        const exitSign = mesh(new THREE.BoxGeometry(0.9, 0.34, 0.06), basic(0x0d1a16), 0, 2.42, 0.19);
        g.add(exitSign);
        // EXIT 글자 (스프라이트)
        const ec = cv(128, 48), ex = ec.getContext('2d');
        ex.fillStyle = 'rgba(0,0,0,0)'; ex.fillRect(0, 0, 128, 48);
        ex.fillStyle = '#5dffa4'; ex.font = 'bold 34px Pretendard, sans-serif'; ex.textAlign = 'center'; ex.fillText('EXIT', 64, 36);
        const signT = new THREE.CanvasTexture(ec);
        signT.encoding = THREE.sRGBEncoding;
        const sign = new THREE.Sprite(new THREE.SpriteMaterial({ map: signT, transparent: true, depthWrite: false }));
        sign.scale.set(0.85, 0.32, 1);
        sign.position.set(0, 2.42, 0.23);
        g.add(sign);
        api.panel = panel;
        api.update = (dt, t, st) => {
          const open = !!(st && st.open);
          const target = open ? 2.55 : 0;
          panel.position.y += (target - panel.position.y) * Math.min(1, dt * 2.6);
          sign.visible = true;
        };
        break;
      }
      case 'poster': {
        const c = PT.Art && PT.Art.prop ? PT.Art.prop('poster') : null;
        let m;
        if (c) {
          const t = new THREE.CanvasTexture(c);
          t.encoding = THREE.sRGBEncoding;
          m = new THREE.MeshLambertMaterial({ map: t, color: 0xbfc6c9 });
        } else m = lam(0x9a8d6a);
        const p = mesh(new THREE.PlaneGeometry(0.95, 1.28), m, 0, 0, 0);
        g.add(p);
        break;
      }
      case 'chains': {
        const c1 = new THREE.CatmullRomCurve3([V3(-0.4, 2.4, 0), V3(-0.36, 1.6, 0.04), V3(-0.42, 0.7, -0.02)]);
        const c2 = new THREE.CatmullRomCurve3([V3(0.1, 2.4, 0.05), V3(0.16, 1.5, 0), V3(0.08, 0.55, 0.03)]);
        g.add(mesh(new THREE.TubeGeometry(c1, 14, 0.018, 5, false), mt.metalDark, 0, 0, 0));
        g.add(mesh(new THREE.TubeGeometry(c2, 14, 0.018, 5, false), mt.metalDark, 0, 0, 0));
        // 사슬 고리
        for (let i = 0; i < 7; i++) {
          const link = mesh(new THREE.TorusGeometry(0.05, 0.016, 4, 8), mt.metal, -0.39 + Math.sin(i) * 0.03, 2.2 - i * 0.26, 0.02);
          link.rotation.y = i % 2 ? Math.PI / 2 : 0;
          g.add(link);
        }
        // 매달린 갈고리
        const hook = mesh(new THREE.TorusGeometry(0.07, 0.02, 5, 10, Math.PI * 1.4), mt.metal, 0.08, 0.48, 0.03);
        hook.rotation.z = 0.6;
        g.add(hook);
        break;
      }
      case 'handprint': {
        const c = cv(96, 112), x = c.getContext('2d');
        x.fillStyle = 'rgba(122,18,16,0.86)';
        x.beginPath(); x.ellipse(48, 66, 19, 22, 0, 0, 7); x.fill();
        for (let i = 0; i < 4; i++) { x.beginPath(); x.ellipse(28 + i * 12, 34 - (i === 1 || i === 2 ? 12 : 0), 5.5, 19, 0, 0, 7); x.fill(); }
        x.fillStyle = 'rgba(110,16,14,0.5)';
        x.fillRect(44, 84, 6, 26);
        const t = new THREE.CanvasTexture(c);
        t.encoding = THREE.sRGBEncoding;
        const p = mesh(new THREE.PlaneGeometry(0.55, 0.64), new THREE.MeshBasicMaterial({ map: t, transparent: true, depthWrite: false }), 0, 0, 0.02);
        g.add(p);
        break;
      }
      case 'lamp': {
        // 형광등 기구: 반사판 + 형광관 2개 + 걸이 쇠
        g.add(mesh(new THREE.BoxGeometry(1.34, 0.1, 0.44), mt.metalDark, 0, -0.04, 0));
        const shade = mesh(new THREE.BoxGeometry(1.3, 0.05, 0.38), mt.metal, 0, 0.01, 0);
        g.add(shade);
        for (const zz of [-0.09, 0.09]) {
          const tube = mesh(new THREE.CylinderGeometry(0.026, 0.026, 1.16, 8), basic(0xf2e6c2), 0, -0.08, zz);
          tube.rotation.z = Math.PI / 2;
          g.add(tube);
        }
        for (const s of [-1, 1]) {
          g.add(mesh(new THREE.BoxGeometry(0.07, 0.1, 0.42), mt.metalDark, s * 0.64, -0.08, 0));
          g.add(mesh(new THREE.CylinderGeometry(0.011, 0.011, 0.26, 5), mt.metalDark, s * 0.5, 0.18, 0));
        }
        break;
      }
      case 'beacon': {
        const spr = new THREE.Sprite(new THREE.SpriteMaterial({ map: glowTex('rgba(255,225,120,0.95)'), transparent: true, blending: THREE.AdditiveBlending, depthWrite: false }));
        spr.scale.set(0.5, 0.5, 1);
        g.add(spr);
        api.sprite = spr;
        break;
      }
      default: {
        g.add(mesh(new THREE.BoxGeometry(0.5, 0.9, 0.5), mt.wood, 0, 0.45, 0));
      }
    }
    return api;
  };

  /* ---------- 회전 경고등 ---------- */
  M.warningBeacon = function (color) {
    const g = new THREE.Group();
    const mt = M.materials();
    g.add(mesh(new THREE.CylinderGeometry(0.055, 0.07, 0.16, 8), mt.metalDark, 0, 0.08, 0));
    const domeG = new THREE.SphereGeometry(0.09, 12, 10, 0, Math.PI * 2, 0, Math.PI * 0.6);
    const dome = mesh(domeG, new THREE.MeshBasicMaterial({ color: color || 0xff3a2a, transparent: true, opacity: 0.85 }), 0, 0.18, 0);
    g.add(dome);
    const beam = mesh(new THREE.ConeGeometry(0.16, 1.5, 10, 1, true), new THREE.MeshBasicMaterial({ color: color || 0xff3a2a, transparent: true, opacity: 0.14, side: THREE.DoubleSide, depthWrite: false }), 0, 0.22, 0.7);
    beam.rotation.x = Math.PI * 0.5;
    const spin = new THREE.Group();
    spin.position.y = 0.18;
    spin.add(beam);
    g.add(spin);
    const l = new THREE.PointLight(color || 0xff3a2a, 0.5, 4.2, 2);
    l.position.y = 0.25;
    g.add(l);
    g.userData = { spin, dome, beam, light: l };
    return g;
  };

  /* ---------- 입자 ---------- */
  function dotTex() {
    if (dotTexCache) return dotTexCache;
    const s = 32, c = cv(s, s), x = c.getContext('2d');
    const g = x.createRadialGradient(s / 2, s / 2, 0, s / 2, s / 2, s / 2);
    g.addColorStop(0, 'rgba(255,255,255,0.9)');
    g.addColorStop(0.35, 'rgba(255,255,255,0.35)');
    g.addColorStop(1, 'rgba(255,255,255,0)');
    x.fillStyle = g; x.fillRect(0, 0, s, s);
    dotTexCache = new THREE.CanvasTexture(c);
    dotTexCache.encoding = THREE.sRGBEncoding;
    return dotTexCache;
  }
  let dotTexCache = null;

  M.dust = function (n, bounds) {
    const geo = new THREE.BufferGeometry();
    const pos = new Float32Array(n * 3);
    const r = rnd(101);
    const b = bounds || { x0: 0, x1: 46, z0: 0, z1: 38, y0: 0.2, y1: 2.9 };
    for (let i = 0; i < n; i++) {
      pos[i * 3] = b.x0 + r() * (b.x1 - b.x0);
      pos[i * 3 + 1] = b.y0 + r() * (b.y1 - b.y0);
      pos[i * 3 + 2] = b.z0 + r() * (b.z1 - b.z0);
    }
    geo.setAttribute('position', new THREE.BufferAttribute(pos, 3));
    const mat = new THREE.PointsMaterial({
      size: 0.055, map: dotTex(), transparent: true, opacity: 0.32,
      depthWrite: false, blending: THREE.AdditiveBlending, sizeAttenuation: true, color: 0xbfd8e8,
    });
    const pts = new THREE.Points(geo, mat);
    pts.frustumCulled = false;
    pts.userData.seed = pos;
    return pts;
  };

  M.sparks = function (n) {
    const geo = new THREE.BufferGeometry();
    const pos = new Float32Array(n * 3);
    const vel = new Float32Array(n * 3);
    for (let i = 0; i < n; i++) { pos[i * 3 + 1] = -999; }
    geo.setAttribute('position', new THREE.BufferAttribute(pos, 3));
    const mat = new THREE.PointsMaterial({
      size: 0.09, map: dotTex(), transparent: true, opacity: 1,
      depthWrite: false, blending: THREE.AdditiveBlending, color: 0x9fd0ff,
    });
    const pts = new THREE.Points(geo, mat);
    pts.frustumCulled = false;
    pts.userData = { vel, life: new Float32Array(n) };
    return pts;
  };
})();
