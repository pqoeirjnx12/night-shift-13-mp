/* 왜곡 — 3D 캐릭터/보스 모델: 손박령 · 시네온나 · 수달귀 · 영혼 · 악귀 · AI 동료 · 1인칭 부적 */
(function () {
  const WG = (window.WG = window.WG || {});
  const T = WG.T;
  const M = (WG.Models = WG.Models || {});
  const PI = Math.PI;
  const sin = Math.sin, cos = Math.cos;

  // ══════════════════════ 손박령 (거대한 관절 달린 손 + 팔) ══════════════════════
  M.buildHand = function () {
    const g = new THREE.Group();
    const rig = new THREE.Group(); g.add(rig);
    const flesh = new THREE.MeshLambertMaterial({ color: 0x9eaa9a, emissive: 0x0c1810 });
    const fleshD = new THREE.MeshLambertMaterial({ color: 0x66766a, emissive: 0x081008 });
    const fleshL = new THREE.MeshLambertMaterial({ color: 0xb4bca8, emissive: 0x101c12 });
    const nailM = new THREE.MeshLambertMaterial({ color: 0x24241e });
    const veinM = new THREE.MeshBasicMaterial({ color: 0xc02030 });
    const eyeW = new THREE.MeshLambertMaterial({ color: 0xe8e0d4, emissive: 0x3a3830 });
    const eyeR = new THREE.MeshBasicMaterial({ color: 0xff1e28 });
    const eyeK = new THREE.MeshBasicMaterial({ color: 0x100404 });

    // 팔 (손목에서 뒤로 이어지는 두 마디)
    const arm1 = new THREE.Group(); arm1.position.set(0, 0.02, -0.62); rig.add(arm1);
    const a1 = T.cyl(0.30, 0.36, 1.9, fleshD, 0, 0, -0.95, arm1, 10); a1.rotation.x = PI / 2;
    for (let i = 0; i < 4; i++) {
      const rg = new THREE.Mesh(new THREE.TorusGeometry(0.33 - i * 0.012, 0.045, 6, 14), flesh);
      rg.position.set(0, 0, -0.25 - i * 0.42); rg.rotation.x = PI / 2; rg.rotation.z = i * 0.4; arm1.add(rg);
    }
    const arm2 = new THREE.Group(); arm2.position.set(0, 0.5, -1.9); arm2.rotation.x = 0.5; arm1.add(arm2);
    const a2 = T.cyl(0.2, 0.3, 2.2, fleshD, 0, 0, -1.05, arm2, 10); a2.rotation.x = PI / 2;
    // 어깨 쪽 원념 덩어리
    T.sph(0.42, fleshD, 0, 0, -2.2, arm2, 10).scale.set(1.1, 0.9, 1.2);

    // 손바닥
    T.box(1.02, 0.34, 1.12, flesh, 0, 0, 0, rig);
    const heel = T.sph(0.5, flesh, 0, -0.02, -0.46, rig, 12); heel.scale.set(1.0, 0.42, 0.75);
    T.box(1.16, 0.26, 0.2, fleshD, 0, -0.02, 0.52, rig);
    // 손등 힘줄 / 핏줄
    for (let i = 0; i < 4; i++) {
      const vx = -0.37 + i * 0.25;
      T.box(0.035, 0.035, 0.74, veinM, vx, 0.185, 0.02, rig).rotation.y = (i - 1.5) * 0.09;
      T.box(0.024, 0.024, 0.34, veinM, vx + 0.13, 0.186, 0.18, rig).rotation.y = 0.5 + i * 0.12;
    }
    // 손등 손톱자국
    for (let i = 0; i < 3; i++) T.box(0.05, 0.02, 0.55, fleshD, -0.3 + i * 0.3, 0.18, -0.25, rig);

    // 관절 손가락 4개 + 엄지
    const fingers = [];
    const fxs = [-0.42, -0.14, 0.14, 0.42];
    fxs.forEach(function (fx, i) {
      const base = new THREE.Group(); base.position.set(fx, 0.04, 0.56); base.rotation.x = -0.12; rig.add(base);
      T.sph(0.135, fleshD, 0, 0, 0, base, 8).scale.set(1.1, 0.9, 1.0);
      const s1 = new THREE.Group(); base.add(s1);
      const len = [0.5, 0.56, 0.54, 0.46][i];
      T.box(0.2, 0.19, len, fleshL, 0, 0, len / 2, s1);
      T.sph(0.115, fleshD, 0, 0, 0.02, s1, 8);
      T.sph(0.11, fleshD, 0, 0, len, s1, 8);
      const s2 = new THREE.Group(); s2.position.set(0, 0, len); s2.rotation.x = 0.22; s1.add(s2);
      T.box(0.175, 0.165, len * 0.82, flesh, 0, 0, len * 0.41, s2);
      T.sph(0.095, fleshL, 0, 0, len * 0.82, s2, 8);
      const s3 = new THREE.Group(); s3.position.set(0, 0, len * 0.82); s3.rotation.x = 0.24; s2.add(s3);
      T.box(0.15, 0.14, len * 0.7, fleshL, 0, 0, len * 0.35, s3);
      // 손톱/발톱
      T.box(0.16, 0.05, len * 0.42, nailM, 0, 0.085, len * 0.5, s3);
      const claw = T.cone(0.075, 0.24, nailM, 0, 0, len * 0.82, s3, 7); claw.rotation.x = PI / 2;
      fingers.push({ s1: s1, s2: s2, s3: s3, base: base, phase: i * 0.8 + 0.3, idx: i });
    });
    // 엄지 (오른쪽 옆에서 앞으로)
    const tb = new THREE.Group(); tb.position.set(0.6, -0.02, 0.05); tb.rotation.y = 0.95; tb.rotation.z = -0.35; rig.add(tb);
    const ts1 = new THREE.Group(); tb.add(ts1);
    T.box(0.22, 0.21, 0.46, fleshL, 0, 0, 0.23, ts1); T.sph(0.12, fleshD, 0, 0, 0, ts1, 8);
    const ts2 = new THREE.Group(); ts2.position.set(0, 0, 0.46); ts2.rotation.x = 0.28; ts1.add(ts2);
    T.box(0.19, 0.18, 0.38, flesh, 0, 0, 0.19, ts2);
    const ts3 = new THREE.Group(); ts3.position.set(0, 0, 0.38); ts3.rotation.x = 0.3; ts2.add(ts3);
    T.box(0.16, 0.15, 0.3, fleshL, 0, 0, 0.15, ts3);
    T.box(0.17, 0.05, 0.18, nailM, 0, 0.09, 0.2, ts3);
    const tclaw = T.cone(0.08, 0.24, nailM, 0, 0, 0.36, ts3, 7); tclaw.rotation.x = PI / 2;
    fingers.push({ s1: ts1, s2: ts2, s3: ts3, base: tb, phase: 3.6, idx: 4, thumb: true });

    // 손등의 거대한 눈 + 작은 눈들
    const eyeG = new THREE.Group(); eyeG.position.set(0, 0.14, 0.0); rig.add(eyeG);
    T.sph(0.21, eyeW, 0, 0.05, 0, eyeG, 12).scale.set(1.0, 0.62, 1.0);
    const iris = T.sph(0.105, eyeR, 0, 0.17, 0.04, eyeG, 10); iris.scale.set(1, 0.55, 1);
    T.sph(0.045, eyeK, 0, 0.2, 0.06, eyeG, 8).scale.set(0.5, 0.8, 0.8);
    const egl = new THREE.Mesh(new THREE.PlaneGeometry(0.9, 0.9), T.sprite(T.glow(), 0xff2030, 0.45, true));
    egl.position.set(0, 0.24, 0.08); eyeG.add(egl);
    const eyes2 = [];
    [[-0.42, 0.2, 0.46], [0.42, 0.2, 0.46], [0, 0.18, 0.5]].forEach(function (q) {
      const e2 = T.sph(0.055, eyeR, q[0], q[1], q[2], rig, 7); eyes2.push(e2);
      T.sph(0.075, eyeW, q[0], q[1] - 0.01, q[2] - 0.02, rig, 7).scale.set(1, 0.45, 1);
    });
    // 입 (손바닥 아래쪽에 벌어진 상처 같은 아가리)
    T.box(0.5, 0.035, 0.22, T.bas(0x2a060a), 0, -0.18, 0.32, rig);
    for (let i = 0; i < 5; i++) T.cone(0.03, 0.1, eyeW, -0.2 + i * 0.1, -0.16, 0.34, rig, 5).rotation.x = PI;

    const glow = new THREE.Mesh(new THREE.PlaneGeometry(3.4, 3.4), T.sprite(T.glow(), 0x6a2a9a, 0.32, true));
    glow.position.set(0, 0, -0.2); rig.add(glow);

    // 손톱 긁힘 자국 빛 (벽을 긁을 때 표시)
    const scratchM = T.sprite(T.glow(), 0xff3050, 0.0, true);
    const scratch = new THREE.Mesh(new THREE.PlaneGeometry(2.4, 1.1), scratchM);
    scratch.position.set(0, 0.2, 0.9); rig.add(scratch);

    g.userData.kind = 'hand';
    g.userData.parts = { fingers: fingers, eyeG: eyeG, glow: glow, rig: rig, scratch: scratch, scratchM: scratchM };
    g.userData.anim = function (t, dt, grp, e) {
      const st = e && e.state;
      const speed = st === 'chase' ? 1.75 : st === 'lunge' ? 2.6 : st === 'crawl' ? 1.25 : 1.0;
      for (let i = 0; i < fingers.length; i++) {
        const f = fingers[i];
        const k = t * 2.4 * speed + f.phase;
        // 긁는 모션: 손가락을 세우고 바닥을 할퀴듯 접었다 편다
        const scratchK = st === 'crawl' ? 0.45 : 0;
        f.s1.rotation.x = -0.16 - scratchK * 0.5 + sin(k) * 0.2 * (f.thumb ? 0.6 : 1);
        f.s2.rotation.x = 0.3 + scratchK * 0.7 + sin(k + 0.9) * (0.3 + scratchK * 0.3) * (f.thumb ? 0.6 : 1);
        f.s3.rotation.x = 0.28 + scratchK * 0.9 + sin(k + 1.8) * (0.34 + scratchK * 0.3) * (f.thumb ? 0.6 : 1);
        if (f.thumb) f.base.rotation.y = 0.95 + sin(k * 0.7) * 0.18;
        else f.base.rotation.y = sin(k * 0.5 + f.idx) * 0.07;
      }
      const dr = (e && e.dread) || 0;
      const jerk = Math.pow(Math.max(0, sin(t * 0.83 + 2.2)), 20);   // 드문 경련(고개·손가락이 확 꺾임)
      rig.position.y = sin(t * 1.8 * speed) * 0.07 - (st === 'wince' ? 0.14 : 0);
      rig.rotation.z = sin(t * 1.3) * 0.045 + jerk * 0.42 + (dr > 0.55 ? sin(t * 27) * 0.022 : 0);
      if (st === 'crawl') rig.rotation.x = -0.72 + sin(t * 2.2) * 0.05;   // 천장·벽에 매달려 손가락으로 기어가기
      else rig.rotation.x = sin(t * 1.1) * 0.03 - (st === 'chase' ? 0.1 : 0) - (st === 'lunge' ? 0.34 : 0) + (st === 'wince' ? 0.25 : 0);
      eyeG.scale.setScalar(1 + sin(t * 3.2) * 0.05 + (st === 'lunge' ? 0.18 : 0) + dr * 0.22);
      // 눈 발광: 평소 붉은빛, 어둠 속에서 눈만 먼저 번뜩인다, 빛을 맞으면 하얗게 타들어가며 움찔
      const hurt = st === 'wince' ? 1 : 0;
      glow.material.opacity = Math.min(1, (st === 'lunge' ? 0.42 : 0.26) + 0.1 * sin(t * 2.6) + hurt * 0.3 + dr * 0.42 + (e && e.eyeT > 0 ? 0.32 : 0));
      glow.material.color.setHex(hurt ? 0xdfe8ff : 0x6a2a9a);
      scratchM.opacity = st === 'crawl' ? 0.2 + 0.25 * Math.abs(sin(t * 6)) : Math.max(0, scratchM.opacity - dt * 2);
      if (st === 'stun') { rig.rotation.z = sin(t * 22) * 0.06; rig.position.x = sin(t * 17) * 0.05; }
      else if (st === 'wince') { rig.rotation.z = sin(t * 30) * 0.09; rig.position.x = sin(t * 23) * 0.07; }
      else if (rig.position.x !== 0) { rig.position.x *= 0.85; }
    };
    return g;
  };

  // ══════════════════════ 잔상 실루엣 (시네온나) ══════════════════════
  M.buildGhost = function (kind) {
    const g = new THREE.Group();
    const tex = T.silhouette(kind || 'cinaonna');
    const m = T.sprite(tex, kind === 'hand' ? 0x9affd0 : 0xff3a6a, 0.5, true);
    const pl = new THREE.Mesh(new THREE.PlaneGeometry(1.1, 2.2), m);
    pl.position.y = 1.1; g.add(pl);
    const m2 = T.sprite(tex, 0x6a2aa0, 0.3, true);
    const pl2 = new THREE.Mesh(new THREE.PlaneGeometry(1.3, 2.5), m2);
    pl2.position.y = 1.15; g.add(pl2);
    g.userData.mats = [m, m2];
    return g;
  };

  // ══════════════════════ 시네온나 (중간보스) ══════════════════════
  M.buildCinaonna = function () {
    const g = new THREE.Group();
    const rig = new THREE.Group(); rig.position.y = 0.05; g.add(rig);
    const skin = new THREE.MeshPhongMaterial({ color: 0x5f6c8c, emissive: 0x080c18, shininess: 16, specular: 0x2e3454 });
    const skinD = new THREE.MeshPhongMaterial({ color: 0x4e5878, emissive: 0x0a0e22, shininess: 18 });
    const dressM = new THREE.MeshPhongMaterial({ color: 0x1e0f30, emissive: 0x0c0414, side: THREE.DoubleSide, transparent: true, opacity: 0.95, shininess: 50, specular: 0x4a326e });
    const dressM2 = new THREE.MeshLambertMaterial({ color: 0x2a1442, emissive: 0x0c0416, side: THREE.DoubleSide, transparent: true, opacity: 0.72 });
    const hairM = new THREE.MeshPhongMaterial({ color: 0x0e0a1c, emissive: 0x05030e, shininess: 70, specular: 0x4a3a8a });
    const eyeR = new THREE.MeshBasicMaterial({ color: 0xff1230 });
    const dark = new THREE.MeshBasicMaterial({ color: 0x0a0612 });

    // 하체 드레스 (원뿔 + 찢긴 자락)
    const skirt = T.mesh(new THREE.ConeGeometry(0.92, 1.85, 14, 1, true), dressM, 0, 0.93, 0, rig);
    const skirtIn = T.mesh(new THREE.ConeGeometry(0.74, 1.5, 12, 1, true), dressM2, 0, 0.8, 0, rig);
    const tatter = [];
    for (let i = 0; i < 9; i++) {
      const a = (i / 9) * PI * 2;
      const st = T.mesh(new THREE.ConeGeometry(0.11, 0.7 + (i % 3) * 0.22, 5, 1, true), dressM2, cos(a) * 0.6, 0.28, sin(a) * 0.6, rig);
      st.rotation.x = PI; tatter.push(st);
    }
    // 몸통
    T.cyl(0.2, 0.3, 0.66, skin, 0, 1.98, 0, rig, 10);
    T.box(0.52, 0.42, 0.34, dressM, 0, 2.06, 0.02, rig);
    T.cyl(0.09, 0.13, 0.16, skinD, 0, 2.37, 0, rig, 8);
    // 어깨
    T.sph(0.14, skin, -0.3, 2.24, 0, rig, 9); T.sph(0.14, skin, 0.3, 2.24, 0, rig, 9);

    // 머리
    const head = new THREE.Group(); head.position.set(0, 2.64, 0); rig.add(head);
    T.sph(0.27, skin, 0, 0, 0, head, 14).scale.set(0.94, 1.12, 0.97);
    T.box(0.24, 0.2, 0.08, skinD, 0, -0.24, 0.02, head);
    // 눈 (붉은 발광)
    const eyeGlow = [];
    [-0.1, 0.1].forEach(function (ex) {
      T.sph(0.082, dark, ex, 0.03, 0.195, head, 9).scale.set(1.2, 1.0, 0.5);
      const e = T.sph(0.05, eyeR, ex, 0.03, 0.225, head, 9); eyeGlow.push(e);
      const gl = new THREE.Mesh(new THREE.PlaneGeometry(0.3, 0.3), T.sprite(T.glow(), 0xff1830, 0.55, true));
      gl.position.set(ex, 0.03, 0.25); head.add(gl); gl.userData.eyeGlow = true;
    });
    // 눈물 자국 / 입
    T.box(0.02, 0.2, 0.02, dark, -0.09, -0.12, 0.2, head); T.box(0.02, 0.24, 0.02, dark, 0.09, -0.14, 0.2, head);
    T.box(0.1, 0.03, 0.03, T.bas(0x2a0610), 0, -0.15, 0.2, head);

    // 머리카락 (18가닥 × 3마디 체인, 흩날림 애니메이션)
    const strands = [];
    for (let i = 0; i < 20; i++) {
      const a = (i / 20) * PI * 2;
      const front = sin(a) > -0.1;            // 뒷머리만 (얼굴 가리지 않게)
      if (front) continue;
      const rad = 0.2 + (i % 3) * 0.025;
      const root = new THREE.Group();
      root.position.set(cos(a) * rad, 0.12 + (i % 2) * 0.02, sin(a) * rad - 0.03);
      root.rotation.y = -a + PI / 2;
      root.rotation.x = 0.42 + (i % 4) * 0.06;
      root.rotation.z = (i % 2 ? 1 : -1) * 0.14;
      head.add(root);
      const len1 = 0.52 + (i % 3) * 0.08, len2 = 0.56 + (i % 2) * 0.1, len3 = 0.5;
      T.box(0.075, len1, 0.045, hairM, 0, -len1 / 2, 0, root);
      const j2 = new THREE.Group(); j2.position.y = -len1; j2.rotation.x = 0.12; root.add(j2);
      T.box(0.062, len2, 0.04, hairM, 0, -len2 / 2, 0, j2);
      const j3 = new THREE.Group(); j3.position.y = -len2; j3.rotation.x = 0.1; j2.add(j3);
      T.box(0.05, len3, 0.035, hairM, 0, -len3 / 2, 0, j3);
      T.cone(0.03, 0.14, hairM, 0, -len3 - 0.05, 0, j3, 5).rotation.x = PI;
      strands.push({ r: root, j2: j2, j3: j3, a: a, ph: i * 0.55 });
    }
    // 앞머리 (얼굴을 가리지 않게 양옆으로)
    [-0.19, -0.13, 0.13, 0.19].forEach(function (bx, i) {
      const b = T.box(0.06, 0.2, 0.04, hairM, bx, 0.2, 0.2, head);
      b.rotation.z = bx * 1.2; b.rotation.x = -0.22;
    });
    // 옆머리 고정 가닥
    [-1, 1].forEach(function (sd) {
      const g2 = new THREE.Group();
      g2.position.set(sd * 0.28, 0.12, -0.1);
      g2.rotation.z = sd * 0.16; g2.rotation.x = 0.1;
      head.add(g2);
      T.box(0.06, 0.6, 0.045, hairM, 0, -0.3, 0, g2);
      T.box(0.055, 0.5, 0.04, hairM, sd * 0.02, -0.82, 0.01, g2);
    });
    // 이마 라인 / 볼 그림자
    T.box(0.3, 0.03, 0.02, hairM, 0, 0.24, 0.21, head);
    T.box(0.03, 0.09, 0.02, skinD, 0, -0.04, 0.235, head);
    // 붉은 머리띠
    const ribbon = new THREE.Mesh(new THREE.TorusGeometry(0.215, 0.022, 5, 16), T.lam(0x6a1224));
    ribbon.position.set(0, 0.14, 0); ribbon.rotation.x = PI / 2 - 0.12; head.add(ribbon);

    // 팔 (양팔 앞으로 뻗은 자세 + 손가락)
    const arms = [];
    [-1, 1].forEach(function (side) {
      const sh = new THREE.Group(); sh.position.set(side * 0.34, 2.22, 0.02); rig.add(sh);
      sh.rotation.x = -1.12 - (side > 0 ? 0.12 : 0); sh.rotation.z = side * -0.18;
      T.cyl(0.075, 0.085, 0.48, skin, 0, -0.24, 0, sh, 8);
      const el = new THREE.Group(); el.position.y = -0.48; el.rotation.x = 0.45; sh.add(el);
      T.sph(0.08, skinD, 0, 0, 0, el, 8);
      T.cyl(0.06, 0.07, 0.46, skin, 0, -0.23, 0, el, 8);
      const hand = new THREE.Group(); hand.position.y = -0.48; el.add(hand);
      T.box(0.15, 0.05, 0.17, skin, 0, 0, 0, hand);
      const fingers = [];
      for (let f = 0; f < 4; f++) {
        const fg = new THREE.Group(); fg.position.set(-0.06 + f * 0.04, 0, 0.08); fg.rotation.x = sepi(side) ; hand.add(fg);
        T.box(0.024, 0.024, 0.2, skinD, 0, 0, 0.1, fg);
        const f2 = new THREE.Group(); f2.position.z = 0.2; f2.rotation.x = 0.5; fg.add(f2);
        T.box(0.02, 0.02, 0.17, skin, 0, 0, 0.085, f2);
        fingers.push(fg);
      }
      const th = new THREE.Group(); th.position.set(side * 0.09, 0, 0.02); th.rotation.y = side * 0.9; hand.add(th);
      T.box(0.026, 0.026, 0.17, skinD, 0, 0, 0.08, th);
      arms.push({ sh: sh, el: el, hand: hand, fingers: fingers, side: side });
    });
    function sepi(side) { return 0.12; }

    const aura = new THREE.Mesh(new THREE.PlaneGeometry(2.3, 2.3), T.sprite(T.glow(), 0x7a3aff, 0.22, true));
    aura.position.set(0, 1.6, -0.55); rig.add(aura);
    const aura2 = new THREE.Mesh(new THREE.PlaneGeometry(1.5, 1.5), T.sprite(T.glow(), 0xff1838, 0.14, true));
    aura2.position.set(0, 2.5, -0.5); rig.add(aura2);
    // 떠도는 검은 파편
    const wisps = [];
    for (let i = 0; i < 8; i++) {
      const w = T.box(0.06, 0.3, 0.02, T.bas(0x1a0a2a), 0, 0, 0, rig); wisps.push(w);
    }

    // 약점/시선 고정 표시 (이마의 붉은 인장)
    const markM = T.sprite(T.sealHanja(), 0xffffff, 0.0, true);
    const mark = new THREE.Mesh(new THREE.PlaneGeometry(0.4, 0.4), markM);
    mark.position.set(0, 0.1, 0.26); head.add(mark);

    g.userData.kind = 'cinaonna';
    g.userData.parts = { rig: rig, head: head, arms: arms, strands: strands, markM: markM };
    g.userData.anim = function (t, dt, grp, e) {
      const st = e && e.state;
      const hot = st === 'chase' || st === 'gaze' ? 1.6 : 1.0;
      rig.position.y = 0.05 + sin(t * 1.4 * hot) * 0.09;
      rig.rotation.z = sin(t * 0.9) * 0.03;
      const dr = (e && e.dread) || 0;
      const jerk = Math.pow(Math.max(0, sin(t * 0.57 + 1.1)), 26);   // 고개가 비정상으로 꺾였다가 돌아온다
      head.rotation.y = sin(t * 0.8) * 0.18 + jerk * 0.55;
      head.rotation.z = sin(t * 0.6 + 1) * 0.08 + jerk * 0.62 + (dr > 0.6 ? sin(t * 31) * 0.03 : 0);
      for (let i = 0; i < strands.length; i++) {
        const s = strands[i];
        s.r.rotation.x = 0.42 + sin(t * 1.8 + s.ph) * 0.12;
        s.j2.rotation.x = sin(t * 1.6 + s.ph + 0.6) * 0.22;
        s.j3.rotation.x = sin(t * 1.4 + s.ph + 1.3) * 0.26;
        s.j3.rotation.z = sin(t * 1.1 + s.ph) * 0.12;
      }
      for (let i = 0; i < arms.length; i++) {
        const a = arms[i];
        const reach = st === 'gaze' ? 0.34 : st === 'dash' ? 0.5 : 0;
        a.sh.rotation.x = -1.12 - sin(t * 1.1 + i) * 0.12 - reach;
        a.sh.rotation.z = a.side * (-0.18 + sin(t * 1.5 + i) * 0.08 + (st === 'gaze' ? 0.12 : 0));
        for (let f = 0; f < a.fingers.length; f++) a.fingers[f].rotation.x = 0.1 + sin(t * 5 + f * 0.7 + i) * 0.25 + (st === 'gaze' ? 0.35 : 0);
      }
      // 시선 고정: 눈이 커지고 이마 인장이 맥동
      markM.opacity = st === 'gaze' ? 0.55 + 0.35 * Math.abs(sin(t * 5)) : Math.max(0, markM.opacity - dt * 1.6);
      if (st === 'gaze') { head.rotation.z = sin(t * 9) * 0.03; rig.position.y += 0.06; }
      for (let i = 0; i < wisps.length; i++) {
        const a2 = t * 0.8 + i * 0.8;
        wisps[i].position.set(cos(a2) * (1.0 + (i % 3) * 0.15), 0.6 + ((i * 0.37 + t * 0.2) % 2.6), sin(a2) * 0.8);
        wisps[i].rotation.y = a2; wisps[i].rotation.z = a2 * 0.7;
      }
      aura.material.opacity = 0.22 + sin(t * 2.4) * 0.08;
      head.children.forEach(function (c) { if (c.userData.eyeGlow) c.material.opacity = Math.min(1.6, 0.55 + sin(t * 7) * 0.25 + dr * 0.6 + (e && e.eyeT > 0 ? 0.4 : 0)); });
      if (st === 'dash') { rig.rotation.x = 0.32; } else { rig.rotation.x *= 0.86; }
    };
    return g;
  };

  // ══════════════════════ 수달귀 (최종보스 — 거대 수달 요괴) ══════════════════════
  M.buildOtter = function () {
    const g = new THREE.Group();
    const rig = new THREE.Group(); g.add(rig);
    const fur = new THREE.MeshPhongMaterial({ color: 0x101f26, emissive: 0x06181f, shininess: 92, specular: 0x6ab0c8 });
    const furL = new THREE.MeshPhongMaterial({ color: 0x1e3238, emissive: 0x051a20, shininess: 80, specular: 0x7ac0d4 });
    const furD = new THREE.MeshLambertMaterial({ color: 0x0e181c, emissive: 0x020c10 });
    const clawM = new THREE.MeshLambertMaterial({ color: 0xd8d2c0, emissive: 0x2a2620 });
    const toothM = new THREE.MeshLambertMaterial({ color: 0xe8e0cc, emissive: 0x3a3628 });
    const eyeR = new THREE.MeshBasicMaterial({ color: 0xff2030 });
    const eyeK = new THREE.MeshBasicMaterial({ color: 0x0a0204 });
    const darkM = new THREE.MeshBasicMaterial({ color: 0x050a0c });

    // 몸통 (척추를 따라 이어지는 타원체 5개)
    const body = new THREE.Group(); rig.add(body);
    const segs = [
      [0, 0.62, 1.25, 0.86, 0.82, 1.15],
      [0, 0.56, 0.62, 0.92, 0.88, 1.25],
      [0, 0.5, -0.05, 0.86, 0.86, 1.3],
      [0, 0.46, -0.72, 0.78, 0.8, 1.25],
      [0, 0.42, -1.32, 0.64, 0.68, 1.0],
    ];
    segs.forEach(function (s, i) {
      const m = T.sph(s[3], i === 1 ? fur : fur, s[0], s[1], s[2], body, 14);
      m.scale.set(s[4] / s[3] * 1.0, s[5] / s[3] * 0.82, 1.0);
    });
    // 배 부분 밝은 털
    const belly = T.sph(0.7, furL, 0, 0.2, 0.45, body, 12); belly.scale.set(0.85, 0.5, 1.9);
    // 등 가시/털
    for (let i = 0; i < 7; i++) {
      const sp = T.cone(0.1, 0.28 + (i % 3) * 0.07, furD, 0, 1.2 + (i > 2 ? -0.06 : 0.04), 0.95 - i * 0.34, body, 5);
      sp.rotation.x = -0.35;
    }

    // 목 + 머리
    const neck = T.sph(0.52, fur, 0, 0.86, 1.55, rig, 12); neck.scale.set(1.0, 0.95, 1.1);
    const head = new THREE.Group(); head.position.set(0, 1.06, 2.02); rig.add(head);
    const skull = T.sph(0.52, fur, 0, 0, 0, head, 14); skull.scale.set(1.02, 0.9, 1.0);
    const snout = T.sph(0.3, furL, 0, -0.1, 0.42, head, 12); snout.scale.set(1.15, 0.8, 1.35);
    T.sph(0.1, darkM, 0, -0.03, 0.78, head, 9).scale.set(1.2, 0.8, 0.8);
    // 귀
    [-0.34, 0.34].forEach(function (ex) {
      const ear = T.sph(0.12, furD, ex, 0.4, -0.08, head, 8); ear.scale.set(1, 1, 0.6);
      T.sph(0.07, T.lam(0x3a2630), ex, 0.4, -0.02, head, 7).scale.set(1, 1, 0.5);
    });
    // 수염
    [-1, 1].forEach(function (side) {
      for (let i = 0; i < 3; i++) {
        const w = T.cyl(0.012, 0.006, 0.55, T.lam(0xcfd8d4), side * 0.42, -0.1 + i * 0.05 - 0.04, 0.42, head, 4);
        w.rotation.z = side * (PI / 2 - 0.35) + side * i * 0.12; w.rotation.y = side * 0.25;
      }
    });
    // 붉은 눈 + 발광
    const eyeGlows = [];
    [-0.25, 0.25].forEach(function (ex) {
      T.sph(0.13, darkM, ex, 0.15, 0.38, head, 8).scale.set(1.1, 0.9, 0.5);
      const e = T.sph(0.075, eyeR, ex, 0.15, 0.45, head, 9); eyeGlows.push(e);
      T.sph(0.035, eyeK, ex, 0.15, 0.51, head, 7).scale.set(0.45, 1.1, 0.5);
      const gl = new THREE.Mesh(new THREE.PlaneGeometry(0.7, 0.7), T.sprite(T.glow(), 0xff1830, 0.75, true));
      gl.position.set(ex, 0.15, 0.55); head.add(gl); gl.userData.eyeGlow = true;
    });
    // 눈썹 능선
    [-1, 1].forEach(function (side) {
      const br = T.box(0.3, 0.07, 0.12, furD, side * 0.25, 0.27, 0.4, head); br.rotation.z = side * -0.28;
    });
    // 입 + 이빨 (아래턱 애니메이션)
    T.box(0.44, 0.06, 0.3, darkM, 0, -0.22, 0.5, head);
    for (let i = 0; i < 6; i++) {
      const tx = -0.17 + i * 0.068;
      const tt = T.cone(0.03, 0.11, toothM, tx, -0.27, 0.6 - Math.abs(tx) * 0.15, head, 5); tt.rotation.x = PI;
    }
    [-0.16, 0.16].forEach(function (fx) {
      const fang = T.cone(0.05, 0.26, toothM, fx, -0.36, 0.66, head, 6); fang.rotation.x = PI;
    });
    const jaw = new THREE.Group(); jaw.position.set(0, -0.24, 0.16); head.add(jaw);
    T.box(0.36, 0.12, 0.44, furD, 0, -0.02, 0.24, jaw);
    [-0.12, 0.12].forEach(function (fx) {
      const f2 = T.cone(0.042, 0.2, toothM, fx, 0.1, 0.4, jaw, 6); f2.rotation.x = 0;
    });
    for (let i = 0; i < 4; i++) T.cone(0.026, 0.09, toothM, -0.09 + i * 0.06, 0.07, 0.32, jaw, 5);

    // 다리 4개 (앞다리 2, 뒷다리 2)
    const legs = [];
    [[-0.75, 1.12, 1], [0.75, 1.12, 1], [-0.68, -0.85, -1], [0.68, -0.85, -1]].forEach(function (q, i) {
      const lg = new THREE.Group(); lg.position.set(q[0], 0.42, q[1]); rig.add(lg);
      const up = T.cyl(0.17, 0.14, 0.52, fur, 0, -0.2, 0.1, lg, 8); up.rotation.x = -0.5; up.rotation.z = q[0] < 0 ? -0.35 : 0.35;
      const lp = new THREE.Group(); lp.position.set(q[0] < 0 ? -0.14 : 0.14, -0.48, 0.28); lg.add(lp);
      T.cyl(0.13, 0.12, 0.5, furL, 0, 0, 0.1, lp, 8).rotation.x = PI / 2 - 0.5;
      const paw = T.sph(0.1, furD, 0, -0.02, 0.42, lp, 8); paw.scale.set(1.3, 0.4, 1.5);
      for (let c = 0; c < 4; c++) {
        const cl = T.cone(0.03, 0.14, clawM, -0.09 + c * 0.06, -0.02, 0.56, lp, 5); cl.rotation.x = PI / 2;
      }
      legs.push({ g: lg, p: lp, ph: i * 1.4, front: q[2] > 0 });
    });

    // 꼬리 (9마디 체인 — 물결 애니메이션)
    const tail = [];
    let parent = rig;
    let tp = new THREE.Vector3(0, 0.42, -1.62);
    for (let i = 0; i < 9; i++) {
      const tg = new THREE.Group(); tg.position.copy(tp);
      if (i === 0) { tg.position.set(0, 0.42, -1.62); }
      parent.add(tg);
      const rr = 0.36 * (1 - i / 10.5);
      const seg = T.cyl(rr * 0.8, rr, 0.48, i % 2 ? fur : furL, 0, 0, -0.24, tg, 9);
      seg.rotation.x = PI / 2;
      if (i === 8) { const tip = T.cone(rr * 0.8, 0.42, furD, 0, 0, -0.55, tg, 7); tip.rotation.x = -PI / 2; }
      tail.push(tg);
      parent = tg; tp = new THREE.Vector3(0, 0, -0.46);
    }

    // 물의 오라
    const aura = new THREE.Mesh(new THREE.PlaneGeometry(3.4, 3.4), T.sprite(T.glow(), 0x2a9ad0, 0.28, true));
    aura.position.set(0, 0.3, 0.4); rig.add(aura);
    const ring = new THREE.Mesh(new THREE.RingGeometry(1.5, 1.95, 28), new THREE.MeshBasicMaterial({ color: 0x4fd8f0, transparent: true, opacity: 0.32, side: THREE.DoubleSide, depthWrite: false }));
    ring.rotation.x = -PI / 2; ring.position.y = 0.06; rig.add(ring);

    // 약점 인장 (정화 3곳 후 이마에 드러남)
    const weakM = T.sprite(T.sealHanja(), 0xffffff, 0.0, true);
    const weak = new THREE.Mesh(new THREE.PlaneGeometry(0.34, 0.34), weakM);
    weak.position.set(0, 0.3, 0.5); head.add(weak);
    const weakGlowM = T.sprite(T.glow(), 0xffd24a, 0.0, true);
    const weakGlow = new THREE.Mesh(new THREE.PlaneGeometry(0.95, 0.95), weakGlowM);
    weakGlow.position.set(0, 0.3, 0.46); head.add(weakGlow);

    g.userData.kind = 'otter';
    g.userData.parts = { rig: rig, head: head, jaw: jaw, legs: legs, tail: tail, glowMats: eyeGlows, weakM: weakM, weakGlowM: weakGlowM };
    g.userData.jawOpen = 0;
    g.userData.anim = function (t, dt, grp, e) {
      const furious = e && (e.state === 'active' || e.state === 'stun' || e.state === 'vulnerable');
      const submerged = e && e.state === 'dive';
      rig.position.y = sin(t * 1.5) * 0.1; 
      body.position.x = sin(t * 1.1) * 0.05;
      const dr = (e && e.dread) || 0;
      const jerk = Math.pow(Math.max(0, sin(t * 0.61 + 0.4)), 22);   // 목이 꺾이는 경련
      head.rotation.y = sin(t * 0.8) * 0.14 + jerk * 0.42;
      head.rotation.x = sin(t * 1.2) * 0.05 - (furious ? 0.12 : 0) + jerk * 0.2;
      for (let i = 0; i < tail.length; i++) {
        tail[i].rotation.y = sin(t * 2.1 * (furious ? 1.5 : 1) - i * 0.46) * (0.2 + 0.03 * i);
        tail[i].rotation.x = sin(t * 1.3 - i * 0.3) * 0.06;
      }
      for (let i = 0; i < legs.length; i++) {
        const l = legs[i];
        // 잠수 중에는 다리를 저어 헤엄치는 모션
        const kick = submerged ? 1.9 : 1;
        l.g.rotation.x = sin(t * 3.2 * kick + l.ph) * (submerged ? 0.5 : 0.3) + (furious ? 0.1 : 0);
        l.p.rotation.x = sin(t * 3.2 * kick + l.ph + 1) * (submerged ? 0.55 : 0.3);
      }
      const target = g.userData.jawOpen || 0;
      jaw.rotation.x = jaw.rotation.x + (target - jaw.rotation.x) * Math.min(1, dt * 8);
      aura.material.opacity = submerged ? 0.12 : 0.28 + sin(t * 2.6) * 0.08;
      ring.scale.setScalar(1 + sin(t * 2.2) * 0.06);
      ring.visible = !submerged;
      head.children.forEach(function (c) { if (c.userData.eyeGlow) c.material.opacity = submerged ? 0.35 : Math.min(1.5, 0.6 + sin(t * 6) * 0.25 + dr * 0.5 + (e && e.eyeT > 0 ? 0.3 : 0)); });
      // 약점 노출: 이마 인장이 타오르고 몸이 경직←→떨림
      const vul = !!(e && e.vulnerable);
      weakM.opacity = vul ? 0.7 + 0.3 * Math.abs(sin(t * 7)) : Math.max(0, weakM.opacity - dt * 1.5);
      weakGlowM.opacity = vul ? 0.4 + 0.2 * sin(t * 5) : Math.max(0, weakGlowM.opacity - dt * 1.5);
      if (vul) rig.rotation.z = sin(t * 18) * 0.02;
      // 잠수: 몸을 낮게 가라앉히고 눈만 수면 위로
      if (submerged) { rig.position.y = 0.34 + sin(t * 1.1) * 0.05; rig.rotation.x = 0.12; }
      else if (e && e.state === 'dash') rig.rotation.x = -0.35; else rig.rotation.x *= 0.9;
    };
    return g;
  };

  // ══════════════════════ 영혼 (시야 방해/감속) ══════════════════════
  M.buildSoul = function () {
    const g = new THREE.Group();
    const rig = new THREE.Group(); g.add(rig);
    const glowC = new THREE.MeshBasicMaterial({ color: 0x6fe8ff, transparent: true, opacity: 0.34, depthWrite: false, side: THREE.DoubleSide });
    const glowC2 = new THREE.MeshBasicMaterial({ color: 0xa8f4ff, transparent: true, opacity: 0.45, depthWrite: false });
    const darkM = new THREE.MeshBasicMaterial({ color: 0x0a1830 });
    const robe = T.mesh(new THREE.ConeGeometry(0.52, 1.35, 10, 1, true), glowC, 0, 0.62, 0, rig);
    T.sph(0.28, glowC2, 0, 1.26, 0, rig, 10).scale.set(0.95, 1.08, 0.95);
    T.cyl(0.18, 0.34, 0.9, glowC, 0, 0.45, 0, rig, 9);
    const hood = T.mesh(new THREE.SphereGeometry(0.4, 10, 8, 0, PI * 2, 0, PI * 0.62), glowC, 0, 1.3, 0, rig);
    hood.scale.set(1, 1.15, 1.05);
    [-0.1, 0.1].forEach(function (ex) {
      T.sph(0.045, darkM, ex, 1.3, 0.24, rig, 7).scale.set(1, 1.4, 0.5);
    });
    T.box(0.09, 0.025, 0.03, darkM, 0, 1.16, 0.25, rig);
    const armL = T.cone(0.09, 0.5, glowC, -0.42, 0.95, 0.12, rig, 6); armL.rotation.z = 1.1;
    const armR = T.cone(0.09, 0.5, glowC, 0.42, 0.95, 0.12, rig, 6); armR.rotation.z = -1.1;
    const tail = T.cone(0.3, 0.7, glowC2, 0, -0.1, 0, rig, 8); tail.rotation.x = PI;
    const halo = new THREE.Mesh(new THREE.PlaneGeometry(2.6, 2.6), T.sprite(T.glow(), 0x6fe8ff, 0.42, true));
    halo.position.set(0, 0.9, -0.1); rig.add(halo);
    const orb = T.sph(0.09, T.bas(0xbff8ff), 0, 1.02, 0.05, rig, 8);
    g.userData.anim = function (t, dt, grp, e) {
      const fear = e && e.fearT > 0 ? 0.35 : 1;
      rig.position.y = 0.55 + sin(t * 1.3 + (e ? e.ph || 0 : 0)) * 0.16;
      rig.rotation.y = t * 0.4;
      rig.rotation.z = sin(t * 1.1) * 0.1;
      armL.rotation.z = 1.1 + sin(t * 2 + 0.4) * 0.35;
      armR.rotation.z = -1.1 - sin(t * 2) * 0.35;
      halo.material.opacity = (0.3 + sin(t * 2.4) * 0.1) * (fear < 1 ? 0.5 : 1);
      orb.position.y = 1.02 + sin(t * 4) * 0.05;
      robe.material.opacity = e && e.fearT > 0 ? 0.16 : 0.34;
      hood.material.opacity = e && e.fearT > 0 ? 0.2 : 0.34;
    };
    return g;
  };

  // ══════════════════════ 악귀 (부적으로 퇴마) ══════════════════════
  M.buildImp = function () {
    const g = new THREE.Group();
    const rig = new THREE.Group(); g.add(rig);
    const bodyM = new THREE.MeshLambertMaterial({ color: 0x3a1418, emissive: 0x1a0406 });
    const hornM = new THREE.MeshLambertMaterial({ color: 0x1a1410 });
    const eyeM = new THREE.MeshBasicMaterial({ color: 0xffc23a });
    const clawM = new THREE.MeshLambertMaterial({ color: 0xd8d0c0 });
    T.sph(0.3, bodyM, 0, 0.46, 0, rig, 10).scale.set(1, 1.05, 0.9);
    const head = new THREE.Group(); head.position.set(0, 0.82, 0.04); rig.add(head);
    T.sph(0.22, bodyM, 0, 0, 0, head, 10).scale.set(1.05, 0.95, 1);
    [-0.12, 0.12].forEach(function (ex) {
      T.cone(0.055, 0.24, hornM, ex, 0.22, -0.02, head, 6).rotation.z = ex > 0 ? -0.35 : 0.35;
      T.sph(0.045, eyeM, ex * 0.9, 0.02, 0.2, head, 7);
    });
    T.box(0.2, 0.05, 0.05, T.bas(0x1a0404), 0, -0.12, 0.19, head);
    for (let i = 0; i < 4; i++) T.cone(0.018, 0.06, clawM, -0.07 + i * 0.047, -0.09, 0.21, head, 4);
    // 팔 (발톱)
    const arms = [];
    [-1, 1].forEach(function (side) {
      const a = new THREE.Group(); a.position.set(side * 0.3, 0.56, 0.02); rig.add(a);
      T.cyl(0.055, 0.045, 0.32, bodyM, side * 0.1, -0.1, 0.1, a, 6).rotation.z = side * -0.9; a.rotation.x = -0.4;
      for (let c = 0; c < 3; c++) {
        const cl = T.cone(0.022, 0.12, clawM, side * 0.24, -0.2, 0.24 + c * 0.04, a, 4); cl.rotation.x = 1.3;
      }
      arms.push(a);
    });
    const legs = [];
    [-0.14, 0.14].forEach(function (ex) {
      const l = new THREE.Group(); l.position.set(ex, 0.26, 0); rig.add(l);
      T.cyl(0.055, 0.045, 0.26, bodyM, 0, -0.13, 0, l, 6);
      T.box(0.1, 0.04, 0.16, hornM, 0, -0.26, 0.05, l);
      legs.push(l);
    });
    const tl = T.cyl(0.025, 0.012, 0.4, bodyM, 0, 0.4, -0.3, rig, 5); tl.rotation.x = 1.0;
    const glow = new THREE.Mesh(new THREE.PlaneGeometry(1.3, 1.3), T.sprite(T.glow(), 0xff3a2a, 0.22, true));
    glow.position.set(0, 0.6, -0.1); rig.add(glow);
    g.userData.anim = function (t, dt, grp, e) {
      rig.position.y = Math.abs(sin(t * 9 + (e ? e.ph || 0 : 0))) * 0.12;
      rig.rotation.z = sin(t * 6) * 0.08;
      head.rotation.z = sin(t * 7) * 0.12;
      arms[0].rotation.x = -0.4 + sin(t * 10) * 0.5; arms[1].rotation.x = -0.4 - sin(t * 10) * 0.5;
      legs[0].rotation.x = sin(t * 12) * 0.7; legs[1].rotation.x = -sin(t * 12) * 0.7;
      glow.material.opacity = 0.16 + sin(t * 5) * 0.06;
    };
    return g;
  };

  // ══════════════════════ AI 동료 (인간형) ══════════════════════
  const ALLY_COLORS = [0x3a6ea8, 0x7a4aa8, 0x2e8a6a, 0xa86a2e, 0xa83a5a, 0x3a8a9a, 0x6a6aa8, 0x8a7a3a];
  M.buildAlly = function (idx) {
    const g = new THREE.Group();
    const rig = new THREE.Group(); g.add(rig);
    const col = ALLY_COLORS[(idx || 0) % ALLY_COLORS.length];
    const shirt = new THREE.MeshLambertMaterial({ color: col });
    const pants = new THREE.MeshLambertMaterial({ color: 0x20242e });
    const skin = new THREE.MeshLambertMaterial({ color: 0xd8b494 });
    const hair = new THREE.MeshLambertMaterial({ color: idx % 2 ? 0x1a1410 : 0x3a2a18 });
    const shoe = new THREE.MeshLambertMaterial({ color: 0x121418 });
    const bag = new THREE.MeshLambertMaterial({ color: idx % 3 === 0 ? 0x7a2a2a : 0x2a3a4a });
    // 몸통
    T.cyl(0.16, 0.19, 0.56, shirt, 0, 1.16, 0, rig, 9);
    T.box(0.36, 0.18, 0.22, shirt, 0, 1.38, 0, rig);
    T.box(0.3, 0.34, 0.14, bag, 0, 1.2, -0.2, rig);
    T.box(0.26, 0.05, 0.16, pants, 0, 0.86, 0, rig);
    // 머리
    const head = new THREE.Group(); head.position.set(0, 1.64, 0); rig.add(head);
    T.sph(0.17, skin, 0, 0, 0, head, 10).scale.set(0.95, 1.08, 0.96);
    T.cyl(0.06, 0.07, 0.1, skin, 0, -0.19, 0, head, 8);
    T.sph(0.185, hair, 0, 0.05, -0.03, head, 10).scale.set(0.98, 0.95, 1.0);
    T.box(0.3, 0.07, 0.05, hair, 0, 0.16, 0.14, head);
    [-0.06, 0.06].forEach(function (ex) { T.sph(0.02, T.bas(0x121212), ex, 0.02, 0.155, head, 5); });
    // 팔
    const arms = [];
    [-1, 1].forEach(function (side) {
      const a = new THREE.Group(); a.position.set(side * 0.24, 1.4, 0); rig.add(a);
      T.cyl(0.06, 0.055, 0.32, shirt, 0, -0.16, 0, a, 7);
      const fore = new THREE.Group(); fore.position.y = -0.32; a.add(fore);
      T.cyl(0.05, 0.045, 0.3, skin, 0, -0.15, 0, fore, 7);
      T.sph(0.055, skin, 0, -0.32, 0, fore, 7).scale.set(0.9, 1, 0.7);
      arms.push({ up: a, fore: fore, side: side });
    });
    // 다리
    const legs = [];
    [-0.1, 0.1].forEach(function (ex) {
      const l = new THREE.Group(); l.position.set(ex, 0.86, 0); rig.add(l);
      T.cyl(0.075, 0.065, 0.42, pants, 0, -0.21, 0, l, 7);
      const shin = new THREE.Group(); shin.position.y = -0.42; l.add(shin);
      T.cyl(0.06, 0.05, 0.4, pants, 0, -0.2, 0, shin, 7);
      T.box(0.1, 0.07, 0.22, shoe, 0, -0.42, 0.05, shin);
      legs.push({ up: l, shin: shin });
    });
    // 손전등 빛줄기 (동료가 앞을 비추며 수색·도망한다 — 스캔 중 좌우로 쓸어 비춘다)
    const beamPivot = new THREE.Group(); beamPivot.position.set(0.24, 1.25, 0.05); rig.add(beamPivot);
    const beam = new THREE.Mesh(new THREE.ConeGeometry(0.58, 3.0, 12, 1, true), new THREE.MeshBasicMaterial({ color: 0xbfe0ff, transparent: true, opacity: 0.1, depthWrite: false, side: THREE.DoubleSide, blending: THREE.AdditiveBlending }));
    beam.rotation.x = -PI / 2; beam.position.z = 1.5; beamPivot.add(beam);
    const lamp = new THREE.Mesh(new THREE.SphereGeometry(0.07, 6, 6), new THREE.MeshBasicMaterial({ color: 0xfff2cc }));
    lamp.position.set(0.24, 1.3, 0.35); rig.add(lamp);
    g.userData.parts = { rig: rig, arms: arms, legs: legs, head: head, beam: beam, beamPivot: beamPivot };
    g.userData.anim = function (t, dt, grp, e) {
      const moving = e && e.moving;
      const fleeing = e && e.fleeing;
      const scanning = e && e.state === 'search';
      const ph = moving ? t * (fleeing ? 13 : 9) : t * 1.4;
      const amp = moving ? (fleeing ? 0.85 : 0.65) : 0.05;
      legs[0].up.rotation.x = sin(ph) * amp; legs[1].up.rotation.x = -sin(ph) * amp;
      legs[0].shin.rotation.x = Math.max(0, -sin(ph)) * amp * 0.9; legs[1].shin.rotation.x = Math.max(0, sin(ph)) * amp * 0.9;
      arms[0].up.rotation.x = -sin(ph) * amp * 0.7; arms[1].up.rotation.x = sin(ph) * amp * 0.7;
      rig.position.y = moving ? Math.abs(sin(ph)) * 0.04 : sin(t * 1.4) * 0.008;
      const sweep = scanning ? sin(t * 2.2 + idx) * 0.72 : fleeing ? sin(t * 10) * 0.14 : sin(t * 1.2 + idx) * 0.3;
      beamPivot.rotation.y = sweep;
      beam.material.opacity = (fleeing ? 0.13 : scanning ? 0.11 : 0.07) + 0.05 * (0.6 + 0.4 * sin(t * 2.7 + idx));
      beam.material.color.setHex(fleeing ? 0xffb090 : 0xbfe0ff);
      head.rotation.y = sweep * 0.55;
      lamp.visible = e ? e.flashOn !== false : true;
    };
    return g;
  };

  // ══════════════════════ 1인칭 부적 (카메라 부착) ══════════════════════
  M.buildTalismanFP = function () {
    const g = new THREE.Group();
    const paper = new THREE.Mesh(new THREE.PlaneGeometry(0.2, 0.56), T.sprite(T.ofuda('red'), 0xfff0d8, 1, false));
    paper.material.side = THREE.DoubleSide; paper.material.depthTest = false;
    g.add(paper);
    const back = new THREE.Mesh(new THREE.PlaneGeometry(0.22, 0.58), new THREE.MeshBasicMaterial({ color: 0xd8c890, transparent: true, opacity: 0.5, depthTest: false }));
    back.position.z = -0.004; g.add(back);
    const glow = new THREE.Mesh(new THREE.PlaneGeometry(0.9, 1.1), T.sprite(T.glow(), 0xff8a5a, 0.42, true));
    glow.position.z = -0.01; glow.material.depthTest = false; g.add(glow);
    g.userData.glow = glow;
    g.scale.setScalar(0.42);
    g.userData.anim = function (t, dt, grp, st) {
      const sw = st && st.swingT ? Math.max(0, st.swingT) : 0;
      const k = Math.sin(Math.min(1, sw / 0.34) * PI);
      g.position.set(0.42 - k * 0.18, -0.34 + k * 0.24, -0.72 - k * 0.3);
      g.rotation.set(-0.3 - k * 1.2, -0.26 + k * 0.18, 0.34 - k * 0.55);
      glow.material.opacity = 0.28 + k * 0.5 + sin(t * 3) * 0.05;
      paper.material.color.setRGB(1, 0.94 + k * 0.06, 0.85 + k * 0.15);
    };
    return g;
  };
})();
