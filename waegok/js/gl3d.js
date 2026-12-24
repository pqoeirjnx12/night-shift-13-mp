/* 왜곡 — Three.js WebGL 3D 렌더러 (입체 월드 · 모델 · 조명 · 파티클 · 포스트 연출) */
(function () {
  const WG = (window.WG = window.WG || {});
  const U = WG.U, T = WG.T, M = WG.Models;
  const C = U.CELL, WH = U.WALL_H, EH = U.EYE_H;
  const GL = (WG.GL = { ok: false, name: 'WebGL 3D' });

  let renderer = null, scene = null, camera = null, canvas = null;
  let flash = null, flashTarget = null, flashSpill = null, spillTarget = null, flashBounce = null;
  let curCh = 0, curDef = null;
  let lights = [], billboards = [], anims = [], propObjs = {}, doorObjs = {}, itemObjs = {}, actorObjs = {};
  let waterMat = null, skyStars = null, skyMoon = null;
  let fxPool = [], fxLive = [], warnRing = null, warnMat = null;
  let pixelScale = 1, baseDpr = 1, cssW = 1280, cssH = 720;
  let shakeAmt = 0, shakeT = 0;
  let talismanFP = null;
  let fxTex = null, shadowTex = null;
  let causticPlanes = [], lightningLight = null, boltLight = 0, windowMats = [];
  let ghosts = [], sealPops = [], ripples = [];
  let rainOutside = null;
  let fixtures = [], volCone = null, volMat = null, dustPts = null, dustData = null;
  let fovCur = 72, eyeSmooth = null;
  let anomalyObjs = {};

  GL.init = function (cv) {
    canvas = cv;
    // WebGL 사용 가능 여부를 먼저 조용히 확인 (불가능하면 콘솔 오류 없이 2D 폴백)
    try {
      const probe = document.createElement('canvas');
      const g2 = probe.getContext('webgl2') || probe.getContext('webgl') || probe.getContext('experimental-webgl');
      if (!g2) return false;
    } catch (e) { return false; }
    try {
      renderer = new THREE.WebGLRenderer({ canvas: canvas, antialias: false, alpha: false, powerPreference: 'high-performance', stencil: false, depth: true });
    } catch (e) { renderer = null; return false; }
    if (!renderer) return false;
    try {
      renderer.setPixelRatio(1);
      renderer.outputEncoding = THREE.sRGBEncoding;
      renderer.toneMapping = THREE.ACESFilmicToneMapping;
      renderer.toneMappingExposure = 0.86;
      renderer.setClearColor(0x05070d, 1);
      renderer.shadowMap.enabled = true;
      renderer.shadowMap.type = THREE.PCFSoftShadowMap;
      renderer.shadowMap.autoUpdate = true;
    } catch (e) {}
    camera = new THREE.PerspectiveCamera(72, 16 / 9, 0.05, 90);
    // 소프트웨어 렌더러(SwiftShader·llvmpipe)에서는 그림자맵을 끈다 (컨텍스트 손실·발열 방지)
    try {
      const g3 = renderer.getContext();
      const dbg = g3.getExtension('WEBGL_debug_renderer_info');
      const rname = dbg ? String(g3.getParameter(dbg.UNMASKED_RENDERER_WEBGL)) : '';
      GL.software = /swiftshader|llvmpipe|softpipe|software|basic render/i.test(rname);
      if (GL.software) renderer.shadowMap.enabled = false;
    } catch (e) { GL.software = false; }
    camera.rotation.order = 'YXZ';
    flash = new THREE.SpotLight(0xffefd2, 0, 15, 0.52, 0.72, 2.0);
    flash.position.set(0.1, -0.08, 0.06);
    flashTarget = new THREE.Object3D();
    flashTarget.position.set(0, -0.34, -1);
    camera.add(flashTarget);
    flash.target = flashTarget;
    camera.add(flash);
    // 손전등 실시간 그림자 — 벽 너머로 빛이 새지 않고, 소품 그림자가 길게 진다
    flash.castShadow = !GL.software;
    // 렌즈 주변으로 새는 넓고 약한 빛 (가까운 바닥·발밑을 살짝 들어올린다)
    flashSpill = new THREE.SpotLight(0xffe8c8, 0, 9, 1.1, 0.95, 2.4);
    flashSpill.position.set(0.06, -0.1, 0.02);
    spillTarget = new THREE.Object3D();
    spillTarget.position.set(0, -1.0, -1);
    camera.add(spillTarget);
    flashSpill.target = spillTarget;
    camera.add(flashSpill);
    // 발밑 반사광 (손전등 빛이 바닥에서 튀어 돌아오는 느낌)
    flashBounce = new THREE.PointLight(0xffe0b8, 0, 3.2, 2.2);
    flashBounce.position.set(0, -0.55, 0.05);
    camera.add(flashBounce);
    const mobileish = ('ontouchstart' in window) || (navigator.maxTouchPoints > 0);
    flash.shadow.mapSize.set(mobileish ? 1024 : 1536, mobileish ? 1024 : 1536);
    flash.shadow.camera.near = 0.12;
    flash.shadow.camera.far = 19;
    flash.shadow.bias = -0.0012;
    flash.shadow.normalBias = 0.028;
    flash.shadow.radius = 2.2;
    fxTex = T.glow();
    shadowTex = T.mkTex(64, 64, function (x, w, h) {
      x.clearRect(0, 0, w, h);
      const g = x.createRadialGradient(32, 32, 1, 32, 32, 31);
      g.addColorStop(0, 'rgba(0,0,0,0.72)'); g.addColorStop(0.55, 'rgba(0,0,0,0.34)'); g.addColorStop(1, 'rgba(0,0,0,0)');
      x.fillStyle = g; x.fillRect(0, 0, w, h);
    });
    // FX 스프라이트 풀
    for (let i = 0; i < 56; i++) {
      const mat = new THREE.MeshBasicMaterial({ map: fxTex, color: 0xffffff, transparent: true, opacity: 0, blending: THREE.AdditiveBlending, depthWrite: false });
      const mesh = new THREE.Mesh(new THREE.PlaneGeometry(1, 1), mat);
      mesh.visible = false;
      fxPool.push({ mesh: mesh, mat: mat, life: 0, max: 1, vx: 0, vy: 0, vz: 0, size: 0.3, g: 0 });
    }
    GL.ok = true;
    return true;
  };

  GL.resize = function (w, h) {
    cssW = w; cssH = h;
    if (!renderer) return;
    baseDpr = Math.min(window.devicePixelRatio || 1, 1.5);
    const pr = Math.max(0.45, Math.min(1.25, baseDpr * pixelScale));
    renderer.setPixelRatio(pr);
    renderer.setSize(w, h, false);
    if (camera) { camera.aspect = w / Math.max(1, h); camera.updateProjectionMatrix(); }
  };
  GL.setQuality = function (scale) {
    pixelScale = U.clamp(scale, 0.45, 1.25);
    GL.resize(cssW, cssH);
  };

  function disposeScene() {
    if (!scene) return;
    scene.traverse(function (o) {
      if (o.geometry) { try { o.geometry.dispose(); } catch (e) {} }
      if (o.material) {
        const ms = Array.isArray(o.material) ? o.material : [o.material];
        ms.forEach(function (m) { if (m && m.dispose) { try { m.dispose(); } catch (e) {} } });
      }
    });
    if (waterMat) { if (waterMat.map && waterMat.map !== T.water()) { /* shared water tex keeps */ } }
    scene = null;
  }

  // ── 챕터 씬 구성 ─────────────────────────────────────
  GL.build = function (ch) {
    if (!renderer) return;
    disposeScene();
    curCh = ch;
    const def = WG.Worlds[ch];
    curDef = def;
    lights = []; billboards = []; anims = []; propObjs = {}; doorObjs = {}; itemObjs = {}; actorObjs = {};
    fxLive = []; waterMat = null; skyStars = null; skyMoon = null; warnRing = null; warnMat = null;
    causticPlanes = []; ghosts = []; sealPops = []; ripples = []; lightningLight = null; boltLight = 0; rainOutside = null; windowMats = [];
    fixtures = []; volCone = null; volMat = null; dustPts = null; dustData = null; eyeSmooth = null;
    anomalyObjs = {};
    // 카메라에 붙은 지난 챕터 오브젝트(손·핫스팟·콘) 정리
    if (camera) {
      for (let i = camera.children.length - 1; i >= 0; i--) {
        const c = camera.children[i];
        if (c === flash || c === flashTarget || c === flashSpill || c === spillTarget || c === flashBounce) continue;
        camera.remove(c);
      }
    }
    scene = new THREE.Scene();
    scene.background = new THREE.Color(def.pal.sky);
    scene.fog = new THREE.FogExp2(def.pal.fog, def.pal.fogD * 1.16);
    scene.add(camera);
    camera.position.set(def.spawn.x * C, EH, def.spawn.z * C);

    // 조명 — 어둠을 남기고 손전등이 주인공이 되도록 주변광을 낮춘다 (더 미믹식 칠흑)
    scene.add(new THREE.AmbientLight(def.pal.ambColor, def.pal.ambient * 0.15));
    scene.add(new THREE.HemisphereLight(def.pal.hemiSky, def.pal.hemiGround, def.pal.hemiI * 0.23));
    // 카메라에 붙는 미세한 반사광 (완전한 암흑 속에서도 형태가 읽히도록)
    const fill = new THREE.PointLight(0x9fb4d8, 0.07, 6, 1.8);
    fill.position.set(0, 0.1, 0.2);
    camera.add(fill);
    (def.lights || []).forEach(function (l) {
      const pl = new THREE.PointLight(l.color, l.i * 0.8, l.d * C * 0.7, 2.0);
      pl.position.set(l.x * C, l.y, l.z * C);
      scene.add(pl);
      lights.push({ light: pl, base: l.i * 1.15, flick: l.flick || 0, seed: Math.random() * 10 });
      // 천장 등기구 — 하우징 · 발광관 · 빛무리 (빈 복도가 되지 않게)
      if (def.style && def.style.ceil && l.y > 1.9) {
        const fg = new THREE.Group();
        const housing = new THREE.Mesh(new THREE.BoxGeometry(1.26, 0.09, 0.26), T.lam(0x2b3234, { roughness: 0.55, metalness: 0.4 }));
        housing.position.y = 0.06; fg.add(housing);
        const tube = new THREE.Mesh(new THREE.BoxGeometry(1.14, 0.035, 0.14), new THREE.MeshStandardMaterial({ color: 0xffffff, emissive: new THREE.Color(l.color), emissiveIntensity: 1.6, roughness: 0.3 }));
        tube.position.y = 0.005; fg.add(tube);
        const halo = new THREE.Mesh(new THREE.PlaneGeometry(2.3, 2.3), T.sprite(T.glow(), l.color, 0.13, true));
        halo.rotation.x = Math.PI / 2; halo.position.y = -0.06; fg.add(halo);
        fg.position.set(l.x * C, WH - 0.02, l.z * C);
        scene.add(fg);
        fixtures.push({ grp: fg, tube: tube, halo: halo.material, base: 1.6, seed: Math.random() * 10, col: l.color });
      }
    });

    const map = def.map, H = map.length, W = map[0].length;
    const st = def.style || {};
    if (def.pal.moon) {
      const moonL = new THREE.DirectionalLight(0x9ab6d8, 0.16);
      moonL.position.set(W * C * 0.3, 18, H * C * 0.9);
      moonL.target.position.set(W * C / 2, 0, H * C / 2);
      scene.add(moonL); scene.add(moonL.target);
    }

    // ── 바닥 ──
    const floorTex = T.floor(st.floor || 'tileFloor', def.pal);
    const fGeo = new THREE.PlaneGeometry(W * C, H * C);
    (function () {
      const uv = fGeo.attributes.uv;
      for (let i = 0; i < uv.count; i++) uv.setXY(i, uv.getX(i) * W, uv.getY(i) * H);
    })();
    const floor = new THREE.Mesh(fGeo, T.std(floorTex, { roughness: st.floor === 'poolDeck' ? 0.55 : st.floor === 'spiritFloor' ? 0.7 : 0.88, metalness: st.floor === 'poolDeck' ? 0.12 : 0.02, color: st.floor === 'grass' ? 0x9aa898 : 0xffffff }));
    floor.rotation.x = -Math.PI / 2;
    floor.position.set(W * C / 2, 0, H * C / 2);
    floor.receiveShadow = true;
    scene.add(floor);

    // ── 천장 ──
    if (st.ceil) {
      const cTex = T.ceil(def.pal);
      const cGeo = new THREE.PlaneGeometry(W * C, H * C);
      const uv = cGeo.attributes.uv;
      for (let i = 0; i < uv.count; i++) uv.setXY(i, uv.getX(i) * W * 2, uv.getY(i) * H * 2);
      const ceil = new THREE.Mesh(cGeo, T.std(cTex, { roughness: 0.94, metalness: 0.0 }));
      ceil.rotation.x = Math.PI / 2;
      ceil.position.set(W * C / 2, WH + 0.01, H * C / 2);
      ceil.receiveShadow = true;
      scene.add(ceil);
    }

    // ── 벽/나무/기둥 ──
    const wallCells = [];
    const doorCells = {};
    const waterCells = [];
    for (let r = 0; r < H; r++) for (let c = 0; c < W; c++) {
      const ch2 = map[r][c];
      if (ch2 === '#') wallCells.push([c, r]);
      else if (ch2 === '~') waterCells.push([c, r]);
      else if (ch2 >= 'A' && ch2 <= 'Z') { (doorCells[ch2] = doorCells[ch2] || []).push([c, r]); }
    }

    if (st.wall === 'tree') {
      buildForest(wallCells, def);
    } else {
      const wt = T.wall(st.wall || 'plaster', def.pal);
      const geo = new THREE.BoxGeometry(C, WH, C);
      const mat = T.std(wt, { roughness: st.wall === 'poolTile' ? 0.42 : 0.9, metalness: st.wall === 'poolTile' ? 0.16 : 0.0, nrmStrength: 1.5, normalScale2: 0.9 });
      const inst = new THREE.InstancedMesh(geo, mat, wallCells.length);
      inst.castShadow = true; inst.receiveShadow = true;
      const m4 = new THREE.Matrix4();
      const col = new THREE.Color();
      wallCells.forEach(function (cr, i) {
        m4.makeTranslation((cr[0] + 0.5) * C, WH / 2, (cr[1] + 0.5) * C);
        inst.setMatrixAt(i, m4);
        const hsh = Math.abs(Math.sin(cr[0] * 12.9898 + cr[1] * 78.233) * 43758.5453) % 1;
        const k = 0.86 + hsh * 0.26;
        col.setRGB(k, k, k);
        if (inst.setColorAt) inst.setColorAt(i, col);
      });
      if (inst.instanceColor) inst.instanceColor.needsUpdate = true;
      inst.instanceMatrix.needsUpdate = true;
      scene.add(inst);
      // 바닥 걸레받이 — 벽 아래 어두운 받침이 그림자 접지를 만든다
      const bbGeo = new THREE.BoxGeometry(C + 0.04, 0.14, C + 0.04);
      const bbMat = T.matte(0x1b211f, { roughness: 0.9 });
      const bb = new THREE.InstancedMesh(bbGeo, bbMat, wallCells.length);
      wallCells.forEach(function (cr, i) { m4.makeTranslation((cr[0] + 0.5) * C, 0.07, (cr[1] + 0.5) * C); bb.setMatrixAt(i, m4); });
      bb.instanceMatrix.needsUpdate = true; bb.receiveShadow = true; bb.castShadow = true;
      scene.add(bb);
      // 외곽 벽 상단 몰딩 (걸레받이 라인)
      if (st.ceil) {
        const trimGeo = new THREE.BoxGeometry(C, 0.09, C + 0.03);
        const trim = new THREE.InstancedMesh(trimGeo, T.lam(0x232a2c, { roughness: 0.6 }), wallCells.length);
        wallCells.forEach(function (cr, i) { m4.makeTranslation((cr[0] + 0.5) * C, WH - 0.045, (cr[1] + 0.5) * C); trim.setMatrixAt(i, m4); });
        trim.instanceMatrix.needsUpdate = true; trim.castShadow = true;
        scene.add(trim);
      }
    }

    // ── 문 ──
    Object.keys(doorCells).forEach(function (k) {
      const cells = doorCells[k];
      const d = (def.doors && def.doors[k]) || { kind: 'wood' };
      const sameCol = cells.every(function (p) { return p[0] === cells[0][0]; });
      let orientZ;
      if (cells.length > 1) orientZ = sameCol;
      else {
        const r = cells[0][1], c = cells[0][0];
        const up = (map[r - 1] && map[r - 1][c]) || '#', dn = (map[r + 1] && map[r + 1][c]) || '#';
        orientZ = (up === '#' || up === '~') && (dn === '#' || dn === '~' || up === '#' || dn === '#') && !((map[r][c - 1] || '#') === '#' && (map[r][c + 1] || '#') === '#');
        // 단순 규칙: 위/아래가 벽이고 좌우가 열림 → 세로로 선 문(orientZ)
        orientZ = ((up === '#' || up === '~') && (dn === '#' || dn === '~')) && !((map[r][c - 1] || '#') === '#' && (map[r][c + 1] || '#') === '#');
      }
      const grp = M.buildDoor(d, cells.length, orientZ);
      grp.traverse(function (o) { if (o.isMesh && o.material && !o.material.transparent) { o.castShadow = true; o.receiveShadow = true; } });
      let cx = 0, cz = 0, cy = 0;
      cells.forEach(function (p) { cx += p[0] + 0.5; cz += p[1] + 0.5; });
      cx = (cx / cells.length) * C; cz = (cz / cells.length) * C;
      grp.position.set(cx, 0, cz);
      if (orientZ) grp.rotation.y = Math.PI / 2;
      scene.add(grp);
      doorObjs[k] = grp;
      // 문 앞 안개 빛
      const gl = new THREE.Mesh(new THREE.PlaneGeometry(2.2, 3.0), T.sprite(T.glow(), def.pal.accent, 0.12, true));
      gl.position.set(0, 1.5, orientZ ? 0.1 : 0.12); gl.rotation.y = orientZ ? Math.PI / 2 : 0;
      grp.add(gl);
    });

    // ── 수영장 물 ──
    if (waterCells.length) {
      let c0 = 1e9, c1 = -1, r0 = 1e9, r1 = -1;
      waterCells.forEach(function (p) { c0 = Math.min(c0, p[0]); c1 = Math.max(c1, p[0]); r0 = Math.min(r0, p[1]); r1 = Math.max(r1, p[1]); });
      const pw = (c1 - c0 + 1) * C, pd = (r1 - r0 + 1) * C;
      const wTex = T.water().clone(); wTex.needsUpdate = true; wTex.wrapS = wTex.wrapT = THREE.RepeatWrapping; wTex.repeat.set(pw / 3.2, pd / 3.2);
      waterMat = new THREE.MeshPhongMaterial({ map: wTex, color: 0x1f5d6e, emissive: 0x03161e, transparent: true, opacity: 0.93, shininess: 96, specular: 0x8ad0e4 });
      const wGeo = new THREE.PlaneGeometry(pw, pd);
      const water = new THREE.Mesh(wGeo, waterMat);
      water.rotation.x = -Math.PI / 2;
      water.position.set((c0 + (c1 - c0 + 1) / 2) * C, 0.24, (r0 + (r1 - r0 + 1) / 2) * C);
      scene.add(water);
      // 수영장 바닥 (짙은 물빛)
      const pfloor = new THREE.Mesh(new THREE.PlaneGeometry(pw, pd), new THREE.MeshLambertMaterial({ color: 0x0a2a34 }));
      pfloor.rotation.x = -Math.PI / 2; pfloor.position.set(water.position.x, 0.015, water.position.z); scene.add(pfloor);
      // 테두리 타일
      const rimM = T.lam(0x8fa6aa);
      const rimT = 0.12, rimH = 0.09;
      const mk = function (w, d, x, z) { const b = new THREE.Mesh(new THREE.BoxGeometry(w, rimH, d), rimM); b.position.set(x, 0.045, z); scene.add(b); };
      mk(pw + 0.36, 0.18, water.position.x, water.position.z - pd / 2 - 0.09);
      mk(pw + 0.36, 0.18, water.position.x, water.position.z + pd / 2 + 0.09);
      mk(0.18, pd + 0.36, water.position.x - pw / 2 - 0.09, water.position.z);
      mk(0.18, pd + 0.36, water.position.x + pw / 2 + 0.09, water.position.z);
      // 수면 위 옅은 물안개
      const mist = new THREE.Mesh(new THREE.PlaneGeometry(pw * 1.2, pd * 1.2), T.sprite(T.glow(), 0x5cc8e0, 0.14, true));
      mist.rotation.x = -Math.PI / 2; mist.position.set(water.position.x, 0.45, water.position.z); scene.add(mist);
      anims.push(function (t, dt) { wTex.offset.y = (wTex.offset.y + dt * 0.028) % 1; wTex.offset.x += dt * 0.012; mist.material.opacity = 0.1 + Math.sin(t * 0.8) * 0.05; });
      // 수면 반사: 수면에 비친 형광등 · 벽면 물빛 코스틱
      const refl = new THREE.Mesh(new THREE.PlaneGeometry(pw * 0.8, pd * 0.8), T.sprite(T.glow(), 0x9ae8ff, 0.1, true));
      refl.rotation.x = -Math.PI / 2; refl.position.set(water.position.x, 0.26, water.position.z); scene.add(refl);
      anims.push(function (t) { refl.material.opacity = 0.05 + 0.05 * Math.abs(Math.sin(t * 0.9)); });
      const cTex = T.caustic();
      const mkCaustic = function (w2, h2, x, y, z, rx, ry, op) {
        const tex = cTex.clone(); tex.needsUpdate = true; tex.wrapS = tex.wrapT = THREE.RepeatWrapping;
        const m = T.sprite(tex, 0x86d8ee, op, true);
        const pl = new THREE.Mesh(new THREE.PlaneGeometry(w2, h2), m);
        pl.position.set(x, y, z); pl.rotation.set(rx, ry, 0);
        scene.add(pl); causticPlanes.push({ m: m, tex: tex, base: op, sp: 0.01 + Math.random() * 0.02 });
        return pl;
      };
      // 천장과 벽으로 반사되는 물빛 (방 중앙 위 + 좌우 벽)
      mkCaustic(pw * 1.35, pd * 1.35, water.position.x, WH - 0.05, water.position.z, Math.PI / 2, 0, 0.16);
      mkCaustic(pd * 1.1, 2.0, 1.05, 1.7, water.position.z, 0, Math.PI / 2, 0.12);
      mkCaustic(pd * 1.1, 2.0, W * C - 1.05, 1.7, water.position.z, 0, -Math.PI / 2, 0.12);
      // 수면 위로 떠오르는 물안개 파티클 (GL.burst로 보충)
    }

    // ── 하늘 (야외/영혼계) ──
    if (st.ceil == null) {
      const N = 320;
      const pos = new Float32Array(N * 3);
      const rnd = T.rnd(def.ch * 71 + 5);
      for (let i = 0; i < N; i++) {
        const a = rnd() * Math.PI * 2, el = 0.15 + rnd() * 1.25, rr = 34 + rnd() * 10;
        pos[i * 3] = W * C / 2 + Math.cos(a) * Math.cos(el) * rr;
        pos[i * 3 + 1] = Math.sin(el) * rr + 4;
        pos[i * 3 + 2] = H * C / 2 + Math.sin(a) * Math.cos(el) * rr;
      }
      const pg = new THREE.BufferGeometry();
      pg.setAttribute('position', new THREE.BufferAttribute(pos, 3));
      skyStars = new THREE.Points(pg, new THREE.PointsMaterial({ color: def.pal.moon || 0xbfd8ff, size: 0.42, sizeAttenuation: true, transparent: true, opacity: 0.8, fog: false }));
      scene.add(skyStars);
      if (def.pal.moon) {
        const moon = new THREE.Mesh(new THREE.CircleGeometry(3.4, 24), new THREE.MeshBasicMaterial({ color: 0xe6f0ff, fog: false }));
        moon.position.set(W * C * 0.28, 20, H * C * 0.86); moon.lookAt(W * C / 2, 4, H * C / 2);
        scene.add(moon); skyMoon = moon;
        const halo = new THREE.Mesh(new THREE.PlaneGeometry(18, 18), new THREE.MeshBasicMaterial({ map: T.glow(), color: 0xbfe0ff, transparent: true, opacity: 0.34, blending: THREE.AdditiveBlending, depthWrite: false, fog: false }));
        halo.position.copy(moon.position); halo.lookAt(W * C / 2, 4, H * C / 2); scene.add(halo);
      }
    }

    // ── 소품 ──
    const shadowable = {
      desk: 1, teacherDesk: 1, labTable: 1, chair: 1, locker: 1, udLocker: 1, udDesk: 1, bench: 1, bookshelf: 1, cabinet: 1,
      shoeCabinet: 1, waterCooler: 1, umbrellaStand: 1, trash: 1, bucket: 1, chairStack: 1, wetSign: 1, shower: 1, bleacher: 1,
      stele: 1, sealStone: 1, altar: 1, station: 1, breaker: 1, incense: 1, log: 1, rock: 1, graveStick: 1, skeleton: 1, startBlock: 1, lifeRing: 1,
    };
    (def.props || []).forEach(function (p, i) {
      const g = M.buildProp(p, def);
      const cxs = p.x != null ? p.x : ((p.x1 + p.x2) / 2);
      const py = p.y != null ? p.y : ((p.type === 'lantern' && p.floating) ? 1.55 : (p.type === 'rune' || p.type === 'puddle' ? (p.y || 0) : 0));
      g.position.set(cxs * C, py, p.z * C);
      if (p.rot) g.rotation.y = p.rot;
      // 소품 그림자 (빛을 받아 바닥에 실루엣을 남긴다)
      g.traverse(function (o) {
        if (!o.isMesh || !o.material) return;
        const mats = Array.isArray(o.material) ? o.material : [o.material];
        const glowish = mats.some(function (m) { return m.transparent || m.blending === THREE.AdditiveBlending; });
        if (glowish || o.userData.billboard) return;
        o.castShadow = true; o.receiveShadow = true;
      });
      scene.add(g);
      if (p.id) propObjs[p.id] = g;
      // 접지 그림자 (그림자맵이 없는 환경에서도 바닥에 붙어 보이게)
      if (shadowable[p.type] && (p.y == null || p.y < 0.3)) {
        const cxs0 = p.x != null ? p.x : ((p.x1 + p.x2) / 2);
        const sw = p.type === 'locker' || p.type === 'shoeCabinet' ? 1.5 : p.type === 'shower' ? 1.8 : p.type === 'desk' || p.type === 'labTable' ? 1.5 : p.type === 'bleacher' ? 3.0 : 1.2;
        const cs = new THREE.Mesh(new THREE.PlaneGeometry(sw, sw * 0.8), new THREE.MeshBasicMaterial({ map: shadowTex, transparent: true, opacity: 0.5, depthWrite: false }));
        cs.rotation.x = -Math.PI / 2;
        cs.position.set(cxs0 * C, 0.021, p.z * C);
        cs.renderOrder = 1;
        scene.add(cs);
      }
      if (p.type === 'window') {
        g.traverse(function (o) { if (o.isMesh && o.material && o.material.map) windowMats.push(o.material); });
      }
      if (g.userData && g.userData.anim) anims.push(g.userData.anim);
      g.traverse(function (o) {
        if (o.userData && o.userData.billboard) billboards.push(o);
        if (o.isMesh && o.geometry && o.geometry.type === 'PlaneGeometry' && o.userData.billboard) billboards.push(o);
      });
    });

    // ── 손전등 볼류메트릭 콘 ──
    const cone = new THREE.Group();   // 볼류메트릭 콘은 비활성 (아티팩트 방지)
    camera.add(cone);
    const hot = new THREE.Mesh(new THREE.PlaneGeometry(2.2, 2.2), T.sprite(T.glow(), 0xffe8c0, 0.10, true));
    hot.position.set(0, 0, -1.1); camera.add(hot);
    GL._cone = cone; GL._hot = hot;

    // ── 바닥 안개 시트 (실내) ──
    if (def.style && def.style.ceil) {
      for (let i = 0; i < 3; i++) {
        const sheet = new THREE.Mesh(new THREE.PlaneGeometry(W * C * 0.9, H * C * 0.9), T.sprite(T.glow(), def.pal.fog, 0.07, true));
        sheet.rotation.x = -Math.PI / 2;
        sheet.position.set(W * C / 2, 0.12 + i * 0.03, H * C / 2);
        scene.add(sheet);
        const ph = i * 2.1;
        anims.push(function (t) { sheet.material.opacity = 0.032 + 0.03 * (0.5 + 0.5 * Math.sin(t * 0.4 + ph)); });
      }
    }

    // ── 1인칭 부적 손 (실제로 부적을 쥐고 던지는 손) ──
    talismanFP = M.buildTalismanHand();
    talismanFP.traverse(function (o) { if (o.isMesh && o.material && !o.material.transparent) o.castShadow = false; });
    camera.add(talismanFP);

    // ── 손전등 볼류메트릭 광추 (공기 중 빛기둥) ──
    (function () {
      const height = 12.5, radius = 3.1;
      const cg = new THREE.ConeGeometry(radius, height, 26, 1, true);
      cg.rotateX(-Math.PI / 2);
      cg.translate(0, 0, -height / 2);
      volMat = new THREE.ShaderMaterial({
        transparent: true, depthWrite: false, blending: THREE.AdditiveBlending, side: THREE.DoubleSide,
        uniforms: { uColor: { value: new THREE.Color(0xffe9c4) }, uOpacity: { value: 0.0 }, uFlick: { value: 1 } },
        vertexShader: 'varying vec3 vP; varying vec3 vN; varying vec3 vV; void main(){ vP = position; vec4 mv = modelViewMatrix * vec4(position,1.0); vV = normalize(-mv.xyz); vN = normalize(normalMatrix*normal); gl_Position = projectionMatrix*mv; }',
        fragmentShader: 'uniform vec3 uColor; uniform float uOpacity; uniform float uFlick; varying vec3 vP; varying vec3 vN; varying vec3 vV; void main(){ float z = clamp(-vP.z, 0.0, 13.0); float near = smoothstep(0.6, 3.0, z); float far = 1.0 - smoothstep(5.5, 12.5, z); float edge = pow(abs(dot(normalize(vN), normalize(vV))), 1.6); float a = near * far * edge * uOpacity * uFlick; gl_FragColor = vec4(uColor, a); }',
      });
      volCone = new THREE.Mesh(cg, volMat);
      volCone.frustumCulled = false;
      volCone.renderOrder = 3;
      camera.add(volCone);
    })();

    // ── 빛기둥 속 부유 먼지 ──
    (function () {
      const N = 150;
      const pos = new Float32Array(N * 3);
      dustData = [];
      for (let i = 0; i < N; i++) {
        const d = { x: (Math.random() - 0.5) * 5.2, y: (Math.random() - 0.5) * 3.0, z: -Math.random() * 9.5, ph: Math.random() * 6.28, sp: 0.06 + Math.random() * 0.16 };
        dustData.push(d);
        pos[i * 3] = d.x; pos[i * 3 + 1] = d.y; pos[i * 3 + 2] = d.z;
      }
      const geo = new THREE.BufferGeometry();
      geo.setAttribute('position', new THREE.BufferAttribute(pos, 3));
      const mat = new THREE.PointsMaterial({ color: 0xfff0d0, size: 0.028, sizeAttenuation: true, transparent: true, opacity: 0.0, blending: THREE.AdditiveBlending, depthWrite: false, map: fxTex });
      dustPts = new THREE.Points(geo, mat);
      dustPts.frustumCulled = false;
      camera.add(dustPts);
    })();

    // ── 경고 링 (보스 패턴 티저) ──
    warnMat = new THREE.MeshBasicMaterial({ color: 0xff3030, transparent: true, opacity: 0.6, side: THREE.DoubleSide, depthWrite: false });
    warnRing = new THREE.Mesh(new THREE.RingGeometry(0.82, 1.0, 32), warnMat);
    warnRing.rotation.x = -Math.PI / 2; warnRing.visible = false; scene.add(warnRing);
    // 경고 링 안쪽을 채우는 붉은 장판 (피격 범위)
    const fillMat = new THREE.MeshBasicMaterial({ color: 0xff2030, transparent: true, opacity: 0.12, side: THREE.DoubleSide, depthWrite: false });
    const warnFill = new THREE.Mesh(new THREE.CircleGeometry(0.98, 28), fillMat);
    warnFill.rotation.x = -Math.PI / 2; warnFill.visible = false; scene.add(warnFill);
    GL._warnFill = warnFill; GL._warnFillMat = fillMat;

    // ── 번개 (1·5장: 창밖 섬광이 복도까지 번짐) ──
    if (def.pal.moon || st.ceil) {
      lightningLight = new THREE.DirectionalLight(0xcfe4ff, 0);
      lightningLight.position.set(-6, 14, -10);
      lightningLight.target.position.set(W * C / 2, 1, H * C / 2);
      scene.add(lightningLight); scene.add(lightningLight.target);
    }
    // 창밖 빗줄기 스프라이트 (실내에서도 창 너머로 보이게)
    if (st.ceil && def.ch !== 6) {
      const rTex = T.mkTex(128, 256, function (x, w, h) {
        x.clearRect(0, 0, w, h);
        const r = T.rnd(29);
        for (let i = 0; i < 90; i++) {
          x.strokeStyle = 'rgba(190,220,255,' + (0.1 + r() * 0.3) + ')';
          x.lineWidth = 1 + r() * 1.2;
          const rx = r() * w, ry = r() * h, len = 10 + r() * 26;
          x.beginPath(); x.moveTo(rx, ry); x.lineTo(rx - len * 0.3, ry + len); x.stroke();
        }
      });
      const rm = T.sprite(rTex, 0xbcd8ff, 0.5, true);
      rainOutside = new THREE.Mesh(new THREE.PlaneGeometry(2.2, 2.0), rm);
      rainOutside.position.set(W * C * 0.5, 2.0, -1.2); rainOutside.visible = false; scene.add(rainOutside);
    }

    // ── 액터용 접지 그림자 텍스처 준비 ──
    GL.scene = scene; GL.renderer = renderer; GL.camera = camera; GL.flash = flash; GL.lights = lights;
    // ── 환경 파티클 ──
    buildAmbient(def, W, H);
    // v2 이상현상 마커 (이 챕터에 배치된 이상현상이 있으면 다시 세운다)
    try { if (WG.G && WG.G.anomalies) buildAnomalies(WG.G.anomalies); } catch (e) {}

    GL.resize(cssW, cssH);
  };

  function buildForest(cells, def) {
    const rnd = T.rnd(77);
    const N = cells.length;
    const trunkGeo = new THREE.CylinderGeometry(0.16, 0.3, 2.6, 6);
    const trunk = new THREE.InstancedMesh(trunkGeo, new THREE.MeshLambertMaterial({ color: 0x241e18 }), N);
    const canGeo = new THREE.ConeGeometry(1.55, 2.8, 7);
    const can1 = new THREE.InstancedMesh(canGeo, new THREE.MeshLambertMaterial({ color: 0x071c15 }), N);
    const can2 = new THREE.InstancedMesh(canGeo, new THREE.MeshLambertMaterial({ color: 0x0b241c }), N);
    const bush = new THREE.InstancedMesh(new THREE.DodecahedronGeometry(0.62, 0), new THREE.MeshLambertMaterial({ color: 0x091b14 }), N);
    const m4 = new THREE.Matrix4(), q = new THREE.Quaternion(), s = new THREE.Vector3(), p = new THREE.Vector3(), e = new THREE.Euler();
    cells.forEach(function (cr, i) {
      const x = (cr[0] + 0.5) * C, z = (cr[1] + 0.5) * C;
      const h = 0.85 + rnd() * 0.55, ry = rnd() * 6.28;
      e.set(0, ry, (rnd() - 0.5) * 0.08); q.setFromEuler(e); s.set(h, h, h);
      p.set(x, 1.3 * h, z); m4.compose(p, q, s); trunk.setMatrixAt(i, m4);
      s.set(1.0 * h, 0.95 * h, 1.0 * h); p.set(x, 3.35 * h, z); m4.compose(p, q, s); can1.setMatrixAt(i, m4);
      s.set(0.78 * h, 0.85 * h, 0.78 * h); p.set(x + 0.1, 4.35 * h, z - 0.1); m4.compose(p, q, s); can2.setMatrixAt(i, m4);
      s.set(1.1, 0.8, 1.1); p.set(x, 0.35, z); m4.compose(p, q, s); bush.setMatrixAt(i, m4);
    });
    [trunk, can1, can2, bush].forEach(function (im) { im.instanceMatrix.needsUpdate = true; scene.add(im); });
    // 바닥 안개 시트
    const fogSheet = new THREE.Mesh(new THREE.PlaneGeometry(40, 40), T.sprite(T.glow(), 0x1a4a3e, 0.05, true));
    fogSheet.rotation.x = -Math.PI / 2; fogSheet.position.set(12.5 * C, 0.3, 10.5 * C); scene.add(fogSheet);
    anims.push(function (t) { fogSheet.material.opacity = 0.035 + Math.sin(t * 0.5) * 0.015; });
  }

  let ambientPts = null, ambientData = null;
  function buildAmbient(def, W, H) {
    ambientPts = null; ambientData = null;
    const kind = def.kind;
    let count = 0, color = 0xffffff, size = 0.12, mode = 'dust';
    if (kind === 'outdoor') { count = 110; color = 0xbfff9a; size = 0.14; mode = 'firefly'; }
    else if (kind === 'maze' || def.ch === 5) { count = 170; color = def.ch === 5 ? 0xff5a6a : 0xc07aff; size = 0.1; mode = 'embers'; }
    else if (kind === 'spirit') { count = 190; color = 0x8af4ff; size = 0.11; mode = 'motes'; }
    else if (kind === 'pool') { count = 110; color = 0x8ad8f0; size = 0.08; mode = 'motes'; }
    else if (kind === 'indoor') { count = 110; color = 0xbfd4ff; size = 0.06; mode = 'dust'; }
    if (!count) return;
    const arr = new Float32Array(count * 3);
    ambientData = [];
    const rnd = T.rnd(def.ch * 41 + 9);
    for (let i = 0; i < count; i++) {
      const d = { x: rnd() * W * C, y: 0.2 + rnd() * 4.6, z: rnd() * H * C, ph: rnd() * 6.28, sp: 0.3 + rnd() * 0.7 };
      ambientData.push(d); arr[i * 3] = d.x; arr[i * 3 + 1] = d.y; arr[i * 3 + 2] = d.z;
    }
    const g = new THREE.BufferGeometry();
    g.setAttribute('position', new THREE.BufferAttribute(arr, 3));
    const pmat = new THREE.PointsMaterial({ color: color, size: size * 1.7, sizeAttenuation: true, transparent: true, opacity: 0.7, blending: THREE.AdditiveBlending, depthWrite: false, map: fxTex, alphaTest: 0.02 });
    ambientPts = new THREE.Points(g, pmat);
    ambientPts.userData.mode = mode;
    scene.add(ambientPts);
  }

  GL.setProp = function (id, state, replace) {
    const g = propObjs[id];
    if (!g) return;
    g.userData.state = replace ? state : Object.assign({}, g.userData.state || {}, state);
    if (g.userData.apply) g.userData.apply(g.userData.state);
  };

  GL.portal = function (on) {
    Object.keys(propObjs).forEach(function (id) {
      const g = propObjs[id];
      if (g.userData && g.userData.anim && g.children[0] && g.children[0].geometry && g.children[0].geometry.type === 'TorusGeometry') g.visible = !!on;
    });
  };

  // ── FX ────────────────────────────────────────────────
  GL.burst = function (kind, x, z, color, y) {
    // x,z 셀 단위
    const wx = x * C, wz = z * C;
    let n = 10, col = color || 0xffd870, spd = 2.2, size = 0.34, life = 0.7, grav = 0;
    if (kind === 'talisman') { n = 16; col = 0xffd870; spd = 3.4; y = y != null ? y : 1.2; }
    else if (kind === 'imp') { n = 14; col = 0xff5a3a; spd = 2.6; y = y != null ? y : 0.9; }
    else if (kind === 'splash') { n = 22; col = 0x7fe0ff; spd = 4.2; size = 0.42; life = 1.0; grav = -6; y = y != null ? y : 0.6; }
    else if (kind === 'hit') { n = 12; col = 0xff3030; spd = 2.8; y = y != null ? y : 1.2; }
    else if (kind === 'tele') { n = 16; col = 0xb060ff; spd = 2.0; y = y != null ? y : 1.4; }
    else if (kind === 'pickup') { n = 10; col = color || 0xffe080; spd = 1.6; size = 0.3; y = y != null ? y : 1.0; }
    else if (kind === 'seal') { n = 18; col = color || 0x5ce8ff; spd = 2.6; y = y != null ? y : 1.0; }
    else if (kind === 'down') { n = 26; col = color || 0x9ad8ff; spd = 4.8; size = 0.5; life = 1.3; grav = -3; y = y != null ? y : 1.0; }
    else if (kind === 'bubble') { n = 10; col = 0xcaf6ff; spd = 0.75; size = 0.19; life = 1.5; grav = 1.2; y = y != null ? y : 0.28; }
    else if (kind === 'ink') { n = 18; col = 0x2a0812; spd = 2.2; size = 0.6; life = 1.1; grav = -1.2; }
    else if (kind === 'scratch') { n = 9; col = 0xff4060; spd = 5.0; size = 0.3; life = 0.35; }
    else if (kind === 'spark') { n = 14; col = 0xffe0a0; spd = 3.6; size = 0.16; life = 0.4; grav = -3; }
    for (let i = 0; i < n; i++) {
      const f = fxPool.find(function (q) { return q.life <= 0; });
      if (!f) break;
      const a = Math.random() * Math.PI * 2, el = (Math.random() - 0.3) * 1.3;
      f.vx = Math.cos(a) * spd * (0.4 + Math.random() * 0.8);
      f.vz = Math.sin(a) * spd * (0.4 + Math.random() * 0.8);
      f.vy = Math.sin(el) * spd * 0.7 + (kind === 'splash' ? 2.4 : 0.6);
      f.g = grav;
      f.life = life * (0.6 + Math.random() * 0.6); f.max = f.life;
      f.size = size * (0.7 + Math.random() * 0.8);
      f.mat.color.setHex(col);
      f.mesh.position.set(wx + (Math.random() - 0.5) * 0.5, (y || 1.0) + (Math.random() - 0.5) * 0.5, wz + (Math.random() - 0.5) * 0.5);
      f.mesh.scale.setScalar(f.size);
      f.mesh.visible = true;
      if (!f.mesh.parent) scene.add(f.mesh);
      fxLive.push(f);
    }
    fxPool = fxPool.filter(function (f) { return f.life > 0 || f.mesh.visible; });
    // 풀 보충
    while (fxPool.length < 56) {
      const mat = new THREE.MeshBasicMaterial({ map: fxTex, color: 0xffffff, transparent: true, opacity: 0, blending: THREE.AdditiveBlending, depthWrite: false });
      const mesh = new THREE.Mesh(new THREE.PlaneGeometry(1, 1), mat); mesh.visible = false;
      fxPool.push({ mesh: mesh, mat: mat, life: 0, max: 1, vx: 0, vy: 0, vz: 0, size: 0.3, g: 0 });
    }
  };

  // ── 잔상 (순간이동/돌진) ─────────────────────────────
  GL.ghost = function (kind, x, z, y, face) {
    if (!scene) return;
    let g = ghosts.find(function (q) { return q.life <= 0; });
    if (!g) {
      if (ghosts.length > 10) return;
      const grp = M.buildGhost(kind || 'cinaonna');
      scene.add(grp);
      g = { g: grp, life: 0, max: 0.55 };
      ghosts.push(g);
    }
    g.g.visible = true;
    g.g.position.set(x * C, (y || 0), z * C);
    g.g.rotation.y = face != null ? face : 0;
    g.life = g.max = 0.55;
  };

  // ── 붉은 한자 인장 폭발 ──────────────────────────────
  GL.sealHit = function (x, z, y) {
    if (!scene) return;
    let p = sealPops.find(function (q) { return q.life <= 0; });
    if (!p) {
      if (sealPops.length > 8) return;
      const m = T.sprite(T.sealHanja(), 0xffffff, 0.95, false);
      const mesh = new THREE.Mesh(new THREE.PlaneGeometry(0.9, 0.9), m);
      scene.add(mesh);
      p = { mesh: mesh, m: m, life: 0, max: 0.42 };
      sealPops.push(p);
    }
    p.mesh.visible = true;
    p.mesh.position.set(x * C, y != null ? y : 1.2, z * C);
    p.mesh.scale.setScalar(0.6);
    p.life = p.max;
    GL.burst('spark', x, z, 0xffd0a0, y != null ? y : 1.2);
    GL.burst('hit', x, z, 0xff2030, y != null ? y : 1.2);
  };

  // ── 수면 파문 ───────────────────────────────────────
  GL.ripple = function (x, z, color, y) {
    if (!scene) return;
    let r = ripples.find(function (q) { return q.life <= 0; });
    if (!r) {
      if (ripples.length > 12) return;
      const m = new THREE.MeshBasicMaterial({ color: 0x9ae8ff, transparent: true, opacity: 0.5, side: THREE.DoubleSide, depthWrite: false });
      const mesh = new THREE.Mesh(new THREE.RingGeometry(0.3, 0.36, 32), m);
      mesh.rotation.x = -Math.PI / 2; scene.add(mesh);
      r = { mesh: mesh, m: m, life: 0, max: 1.1 };
      ripples.push(r);
    }
    r.mesh.visible = true;
    r.mesh.position.set(x * C, y != null ? y : 0.26, z * C);
    r.mesh.scale.setScalar(0.6);
    r.m.color.setHex(color || 0x9ae8ff);
    r.life = r.max;
  };

  // ── 번개 섬광 ───────────────────────────────────────
  GL.lightning = function (power) {
    boltLight = Math.min(2.2, (boltLight || 0) + (power || 1));
    if (rainOutside) { rainOutside.visible = true; rainOutside.material.opacity = 0.85; }
    // 창밖이 번쩍 — 유리와 빗줄기가 하얗게 타오른다
    for (let i = 0; i < windowMats.length; i++) {
      windowMats[i].color.setRGB(1 + 2.2 * boltLight, 1 + 2.4 * boltLight, 1 + 2.8 * boltLight);
    }
  };

  function updateFx(dt) {
    for (let i = 0; i < fxPool.length; i++) {
      const f = fxPool[i];
      if (f.life <= 0) continue;
      f.life -= dt;
      if (f.life <= 0) { f.mesh.visible = false; f.mat.opacity = 0; continue; }
      f.vy += f.g * dt;
      f.mesh.position.x += f.vx * dt; f.mesh.position.y += f.vy * dt; f.mesh.position.z += f.vz * dt;
      f.vx *= 0.97; f.vz *= 0.97;
      const k = f.life / f.max;
      f.mat.opacity = Math.min(1, k * 1.4);
      f.mesh.scale.setScalar(f.size * (0.5 + (1 - k) * 0.9));
      if (camera) f.mesh.quaternion.copy(camera.quaternion);
    }
  }

  // ── 동적 액터(아이템·적·보스·동료) ─────────────────────
  function ensureActor(key, builder) {
    if (!actorObjs[key]) {
      const g = builder();
      g.userData._key = key;
      g.traverse(function (o) {
        if (!o.isMesh || !o.material) return;
        const mats = Array.isArray(o.material) ? o.material : [o.material];
        const glowish = mats.some(function (m) { return m.transparent || m.blending === THREE.AdditiveBlending; });
        if (glowish || o.userData.billboard) return;
        o.castShadow = true;
      });
      scene.add(g);
      actorObjs[key] = g;
    }
    return actorObjs[key];
  }

  function shadowFor(key, size, op) {
    if (!scene) return null;
    const k = 'sh:' + key;
    let m = actorObjs[k];
    if (!m) {
      const mat = new THREE.MeshBasicMaterial({ map: shadowTex, transparent: true, opacity: op || 0.4, depthWrite: false });
      m = new THREE.Mesh(new THREE.PlaneGeometry(size, size), mat);
      m.rotation.x = -Math.PI / 2;
      m.renderOrder = 1;
      scene.add(m); actorObjs[k] = m;
    }
    m.material.opacity = op || 0.4;
    return m;
  }

  function syncActors(G, dt, t) {
    // 아이템
    if (G.items) {
      for (let i = 0; i < G.items.length; i++) {
        const it = G.items[i];
        const key = 'item:' + it.id;
        let g = actorObjs[key];
        if (it.collected) { if (g) g.visible = false; continue; }
        if (!g) { g = ensureActor(key, function () { return M.buildItem(it); }); }
        g.visible = true;
        g.position.set(it.x * C, it.y != null ? it.y : 0.95, it.z * C);
        if (g.userData.anim) g.userData.anim(t, dt, g, it);
      }
    }
    // 적
    const seen = {};
    if (G.enemies) {
      for (let i = 0; i < G.enemies.length; i++) {
        const e = G.enemies[i];
        const key = 'en:' + e.eid;
        seen[key] = true;
        let g = actorObjs[key];
        if (e.dead) {
          if (g) { g.visible = false; }
          continue;
        }
        if (!g) {
          const builder = e.type === 'hand' ? M.buildHand : e.type === 'soul' ? M.buildSoul : e.type === 'imp' ? M.buildImp : e.type === 'cinaonna' ? M.buildCinaonna : e.type === 'otter' ? M.buildOtter : M.buildAlly;
          g = ensureActor(key, function () { return builder(e.type === 'ally' ? e.idx : undefined); });
          g.scale.setScalar(e.type === 'hand' ? 1.3 : e.type === 'cinaonna' ? 1.08 : e.type === 'otter' ? 1.55 : 1);
        }
        // 잠수 중인 수달귀는 모습을 감춤 (거품만 남음)
        if (e.type === 'otter' && e.submerged) { g.visible = false; continue; }
        g.visible = true;
        const yBase = e.type === 'hand' ? (1.1 + (e.y || 0)) : e.type === 'soul' ? 0.25 : e.type === 'cinaonna' ? (0.05 + (e.y || 0)) : e.type === 'otter' ? ((e.y || 0) + 0.55) : 0;
        g.position.set(e.x * C, yBase, e.z * C);
        const toPlayer = Math.atan2((G.player.x - e.x), (G.player.z - e.z));
        const face = (e.type === 'hand' && e.dir != null) ? e.dir : toPlayer;
        g.rotation.y = (e.type === 'soul') ? g.rotation.y : face;
        if (e.type === 'otter') { g.userData.jawOpen = e.jaw || 0; g.position.y = (e.y || 0); }
        if (g.userData.anim) g.userData.anim(t, dt, g, e);
        // 접지 그림자 (공중에 뜬 손·시네온나·수달귀는 크게)
        const shSize = e.type === 'otter' ? 4.2 : e.type === 'cinaonna' ? 2.0 : e.type === 'hand' ? 2.2 : e.type === 'imp' ? 1.1 : 0.8;
        const sh = shadowFor(key, shSize, e.type === 'soul' ? 0 : 0.36);
        if (sh) { sh.visible = e.type !== 'soul'; sh.position.set(e.x * C, 0.03, e.z * C); }

      }
    }
    // 동료
    if (G.allies) {
      for (let i = 0; i < G.allies.length; i++) {
        const a = G.allies[i];
        const key = 'ally:' + (a.slot != null ? a.slot : i);
        seen[key] = true;
        let g = actorObjs[key];
        if (!g) { g = ensureActor(key, function () { return M.buildAlly(a.idx != null ? a.idx : i); }); }
        // 카메라 코앞(0.65칸 이내)까지 붙은 동료는 1인칭 화면을 가리지 않게 잠시 숨긴다
        const nearP = WG.G.player ? Math.hypot(a.x - WG.G.player.x, a.z - WG.G.player.z) : 9;
        if (nearP < 0.65 && WG.G.phase === 'play') {
          g.visible = false;
          const shNear = actorObjs['sh:' + key]; if (shNear) shNear.visible = false;
          continue;
        }
        g.visible = true;
        g.position.set(a.x * C, 0, a.z * C);
        g.rotation.y = a.a != null ? a.a : 0;
        if (g.userData.anim) g.userData.anim(t, dt, g, a);
        const sh = shadowFor(key, 0.85, 0.3);
        if (sh) sh.position.set(a.x * C, 0.03, a.z * C);
      }
    }
    // 날아가는 부적
    if (G.projectiles && G.projectiles.length) {
      for (let i = 0; i < G.projectiles.length; i++) {
        const pr = G.projectiles[i];
        const key = 'proj:' + pr.id;
        seen[key] = true;
        let g = actorObjs[key];
        if (!g) { g = ensureActor(key, function () { return M.buildPaperFly(); }); }
        g.visible = true;
        g.position.set(pr.x * C, pr.y, pr.z * C);
        g.rotation.set(-1.1 + pr.spin * 0.3, pr.spin, pr.spin * 0.6);
        g.userData.trail.material.opacity = 0.3 + 0.25 * Math.sin(t * 30);
      }
    }
    // 제거된 액터 정리
    Object.keys(actorObjs).forEach(function (k) {
      if (k.indexOf('en:') === 0 && !seen[k]) {
        scene.remove(actorObjs[k]); delete actorObjs[k];
        if (actorObjs['sh:' + k]) { scene.remove(actorObjs['sh:' + k]); delete actorObjs['sh:' + k]; }
      }
      if (k.indexOf('proj:') === 0 && !seen[k]) {
        scene.remove(actorObjs[k]); delete actorObjs[k];
      }
      if (k.indexOf('ally:') === 0 && !seen[k]) {
        scene.remove(actorObjs[k]); delete actorObjs[k];
        if (actorObjs['sh:' + k]) { scene.remove(actorObjs['sh:' + k]); delete actorObjs['sh:' + k]; }
      }
    });
  }

  // ── v2 이상현상 빌보드 (뒤틀린 칠판 · 그림자 · 눈 · 천장 사물 · 은반지) ──
  function buildAnomalies(list) {
    Object.keys(anomalyObjs).forEach(function (k) {
      const o = anomalyObjs[k];
      if (o && o.parent) o.parent.remove(o);
    });
    anomalyObjs = {};
    if (!scene || !list) return;
    list.forEach(function (a) {
      let tex = null;
      try {
        const cv = WG.HX && WG.HX.texCanvas ? WG.HX.texCanvas(a) : null;
        if (cv) { tex = new THREE.CanvasTexture(cv); tex.needsUpdate = true; tex.minFilter = THREE.LinearFilter; }
      } catch (e) { tex = null; }
      if (!tex) return;
      const aw = a.w || a.big || 2, ah = a.h || a.big || 2;
      const big = Math.max(aw, ah);
      const mat = new THREE.MeshBasicMaterial({ map: tex, transparent: true, depthWrite: false, opacity: 0.97, fog: true, side: THREE.DoubleSide });
      const mesh = new THREE.Mesh(new THREE.PlaneGeometry(aw, ah), mat);
      mesh.position.set(a.x * C, a.y || 1.5, a.z * C);
      mesh.visible = false;
      mesh.renderOrder = 3;
      const halo = new THREE.Mesh(new THREE.PlaneGeometry(big * 1.35, big * 1.35), T.sprite(T.glow(), 0xff2a4a, 0.0, true));
      halo.position.set(0, 0, -0.02);
      mesh.add(halo);
      scene.add(mesh);
      mesh.userData.halo = halo;
      anomalyObjs[a.id] = mesh;
    });
  }
  GL.setAnomalies = function (list) { try { buildAnomalies(list); } catch (e) { console.warn('anom', e); } };
  GL._anomCount = function () { return Object.keys(anomalyObjs).length; };
  GL._anomInfo = function () {
    return Object.keys(anomalyObjs).map(function (k) {
      const m = anomalyObjs[k];
      return { id: k, vis: m.visible, pos: [m.position.x, m.position.y, m.position.z], mapw: m.material.map && m.material.map.image && m.material.map.image.width, op: m.material.opacity, inScene: !!(m.parent && m.parent === scene) };
    });
  };
  GL.setAnomaly = function (id, on, op) {
    const m = anomalyObjs[id];
    if (!m) return;
    m.visible = !!on;
    if (m.userData.halo) m.userData.halo.material.opacity = on ? 0.24 * (op == null ? 1 : op) : 0;
  };
  GL.showAnomaly = function (id, on, op) {
    const m = anomalyObjs[id];
    if (!m) return;
    m.visible = !!on;
    if (m.userData.halo) m.userData.halo.material.opacity = on ? 0.22 * (op == null ? 1 : op) : 0;
  };

  // ── 프레임 동기화 ─────────────────────────────────────
  GL.sync = function (dtReal) {
    const G = WG.G;
    if (!renderer || !scene || !curDef) return;
    const t = G.t;
    const def = curDef;
    const playing = G.phase === 'play' && G.player;
    let dt = dtReal;

    // 카메라
    if (playing) {
      const p = G.player;
      if (G.phase === 'play') {
        // 시선 높이를 부드럽게 (발소리·물속 바운스가 튀지 않게)
        if (eyeSmooth == null) eyeSmooth = p.eye || EH;
        eyeSmooth += ((p.eye || EH) - eyeSmooth) * Math.min(1, dt * 14);
        camera.position.set(p.x * C, eyeSmooth, p.z * C);
        // 걷기/호흡에 따른 미세한 카메라 롤 + 좌우 스트레이프 기울기
        const strafe = ((G.input && G.input.left ? 1 : 0) - (G.input && G.input.right ? 1 : 0)) || 0;
        const roll = (G.moving ? Math.sin((G.bobPhase || t) * 0.5) * 0.0055 : Math.sin(t * 1.35) * 0.0025) + strafe * 0.018 + (p.bobSide || 0);
        camera.rotation.set(p.pitch || 0, -p.a, roll);
      }
    } else {
      // 컷신/로비 배경: 천천히 둘러보는 시네마틱 카메라
      const sp = def.spawn;
      const sway = Math.sin(t * 0.22) * 0.35;
      camera.position.set(sp.x * C, EH + 0.05, sp.z * C);
      camera.rotation.set(0.02 + Math.sin(t * 0.17) * 0.04, -(sp.a + sway), 0);
    }
    // 시야각: 달리면 살짝 넓어지고, 위기·보스전에서는 좁아져 숨이 막힌다
    if (camera) {
      let tfov = 72;
      if (G.phase === 'play') tfov = (G.input && G.input.run ? 78 : 72) + (G.fx && G.fx.danger > 0.5 ? -3 : 0);
      else tfov = 64;
      fovCur += (tfov - fovCur) * Math.min(1, dtReal * 5);
      if (Math.abs(camera.fov - fovCur) > 0.02) { camera.fov = fovCur; camera.updateProjectionMatrix(); }
    }
    // 흔들림
    if (shakeAmt > 0.001) {
      shakeT += dt * 34;
      camera.position.x += Math.sin(shakeT * 1.3) * shakeAmt * 0.12;
      camera.position.y += Math.cos(shakeT * 1.7) * shakeAmt * 0.1;
      camera.position.z += Math.sin(shakeT * 1.1) * shakeAmt * 0.12;
      shakeAmt *= Math.pow(0.02, dt);
      if (shakeAmt < 0.002) shakeAmt = 0;
    }
    if (GL._hot && GL._hot.material) {
      const on2 = playing ? G.flashOn !== false : false;
      const fk = G.fx && G.fx.flashFlicker != null ? G.fx.flashFlicker : 1;
      GL._hot.visible = on2;
      GL._hot.material.opacity = 0.05 * fk;
    }
    // 손전등
    if (flash) {
      const on = playing ? G.flashOn !== false : false;
      const flick = G.fx && G.fx.flashFlicker ? G.fx.flashFlicker : 1;
      // 선명한 중심광 + 부드러운 주변광 (그림자가 떨어지는 실시간 스포트)
      flash.intensity = on ? (3.5 * flick) : 0;
      if (flashSpill) flashSpill.intensity = on ? (0.5 * flick) : 0;
      if (flashBounce) flashBounce.intensity = on ? (0.58 * flick) : 0;
      if (flash.shadow) flash.shadow.autoUpdate = true;
      flash.angle = 0.52 + Math.sin(t * 1.7) * 0.004;
      if (volMat) {
        const target = on ? 0.075 * flick : 0;
        volMat.uniforms.uOpacity.value += (target - volMat.uniforms.uOpacity.value) * Math.min(1, dt * 10);
        volMat.uniforms.uFlick.value = flick;
      }
      if (dustPts) {
        dustPts.material.opacity += ((on ? 0.5 : 0.0) - dustPts.material.opacity) * Math.min(1, dt * 8);
        const arr = dustPts.geometry.attributes.position.array;
        for (let i = 0; i < dustData.length; i++) {
          const d = dustData[i];
          arr[i * 3] = d.x + Math.sin(t * d.sp * 2.2 + d.ph) * 0.22;
          arr[i * 3 + 1] = d.y + Math.sin(t * d.sp * 1.7 + d.ph * 2) * 0.16 + Math.sin(t * 0.4 + d.ph) * 0.05;
          arr[i * 3 + 2] = d.z + Math.cos(t * d.sp * 1.4 + d.ph) * 0.18;
        }
        dustPts.geometry.attributes.position.needsUpdate = true;
      }
    }
    // 천장 등기구 발광 · 빛무리 (형광등 지직임과 동기화)
    for (let i = 0; i < fixtures.length; i++) {
      const F = fixtures[i];
      let k = 1;
      if (G.fx && G.fx.blackout > 0) k = 0.12;
      else if (Math.random() < 0.018) k = 0.55 + Math.random() * 0.3;
      if (G.fx && G.fx.powerDip != null) k *= G.fx.powerDip;
      F.tube.material.emissiveIntensity = F.base * 1.9 * k;
      F.halo.opacity = 0.12 * k;
    }
    // 1인칭 부적
    if (talismanFP) {
      talismanFP.visible = playing;
      if (playing && talismanFP.userData.anim) talismanFP.userData.anim(t, dt, talismanFP, { swingT: G.fx ? G.fx.talismanT : 0, sway: (G.player && G.player.swayX) || 0 });
    }
    // 문
    Object.keys(doorObjs).forEach(function (k) {
      const d = G.doors && G.doors[k];
      doorObjs[k].visible = !(d && d.open);
    });
    // 포털 표시
    if (propObjs.portal) propObjs.portal.visible = !!G.portalOpen;
    for (let i = 0; i < anims.length; i++) anims[i](t, dt, null, { flicker: 0.6 + 0.4 * Math.sin(t * 9 + i) });
    // 등불·램프 깜빡임 (G.fx.flicker)
    const fl = G.fx && G.fx.flicker != null ? G.fx.flicker : 1;
    for (let i = 0; i < lights.length; i++) {
      const L = lights[i];
      let k = 1;
      if (L.flick > 0) {
        k = 1 - L.flick * (0.5 + 0.5 * Math.sin(t * 13 + L.seed)) * (0.5 + 0.5 * Math.sin(t * 3.1 + L.seed * 2));
        if (G.fx && G.fx.blackout > 0) k *= 0.15;
      }
      L.light.intensity = L.base * k * (G.fx && G.fx.powerDip != null ? G.fx.powerDip : 1);
    }
    // 빌보드
    for (let i = 0; i < billboards.length; i++) {
      const b = billboards[i];
      if (!b.visible) continue;
      b.getWorldPosition(_wp);
      b.parent.getWorldQuaternion(_wq);
      _wq.invert();
      b.quaternion.copy(_wq).multiply(camera.quaternion);
    }
    // 물
    if (waterMat && waterMat.map) { /* anims에서 처리 */ }
    // 수면 물빛 반사 (천장/벽)
    for (let i = 0; i < causticPlanes.length; i++) {
      const cp = causticPlanes[i];
      cp.tex.offset.x = (cp.tex.offset.x + dt * cp.sp) % 1;
      cp.tex.offset.y = (cp.tex.offset.y + dt * cp.sp * 0.6) % 1;
      cp.m.opacity = cp.base * (0.7 + 0.3 * Math.sin(t * 1.4 + i * 1.7));
    }
    // 번개
    if (lightningLight) {
      if (boltLight > 0.001) {
        boltLight *= Math.pow(0.006, dt);
        lightningLight.intensity = boltLight * 1.9;
        if (boltLight < 0.01) { boltLight = 0; lightningLight.intensity = 0; }
      }
      if (renderer) renderer.toneMappingExposure = 0.6 + boltLight * 0.34;
      if (boltLight <= 0.02) {
        for (let i = 0; i < windowMats.length; i++) windowMats[i].color.setRGB(1, 1, 1);
      } else {
        for (let i = 0; i < windowMats.length; i++) windowMats[i].color.setRGB(1 + 2.2 * boltLight, 1 + 2.4 * boltLight, 1 + 2.8 * boltLight);
      }
      if (rainOutside && rainOutside.material) {
        rainOutside.material.opacity = Math.max(0.18, (rainOutside.material.opacity || 0.4) - dt * 0.9);
        rainOutside.visible = true;
      }
    }
    // 잔상
    for (let i = 0; i < ghosts.length; i++) {
      const gh = ghosts[i];
      if (gh.life <= 0) { if (gh.g.visible) gh.g.visible = false; continue; }
      gh.life -= dt;
      const k = Math.max(0, gh.life / gh.max);
      gh.g.userData.mats[0].opacity = 0.38 * k;
      gh.g.userData.mats[1].opacity = 0.16 * k;
      gh.g.scale.setScalar(1 + (1 - k) * 0.16);
    }
    // 인장 폭발
    for (let i = 0; i < sealPops.length; i++) {
      const sp2 = sealPops[i];
      if (sp2.life <= 0) { if (sp2.mesh.visible) sp2.mesh.visible = false; continue; }
      sp2.life -= dt;
      const k = Math.max(0, sp2.life / sp2.max);
      sp2.m.opacity = Math.min(1, k * 1.3);
      sp2.mesh.scale.setScalar(0.55 + (1 - k) * 1.15);
      sp2.mesh.rotation.z = (1 - k) * 0.35;
      if (camera) sp2.mesh.quaternion.copy(camera.quaternion);
    }
    // 수면 파문
    for (let i = 0; i < ripples.length; i++) {
      const rp = ripples[i];
      if (rp.life <= 0) { if (rp.mesh.visible) rp.mesh.visible = false; continue; }
      rp.life -= dt;
      const k = Math.max(0, rp.life / rp.max);
      rp.m.opacity = 0.55 * k;
      rp.mesh.scale.setScalar(0.6 + (1 - k) * 3.4);
    }
    // 경고 링
    if (warnRing) {
      const w = G.warn;
      if (w && w.t > 0) {
        warnRing.visible = true;
        warnRing.position.set(w.x * C, 0.07, w.z * C);
        warnRing.scale.setScalar((w.r || 1.2) * C);
        warnMat.color.setHex(w.color || 0xff3030);
        warnMat.opacity = 0.35 + 0.4 * Math.abs(Math.sin(t * 10));
        if (GL._warnFill) {
          GL._warnFill.visible = true;
          GL._warnFill.position.set(w.x * C, 0.06, w.z * C);
          GL._warnFill.scale.setScalar((w.r || 1.2) * C);
          GL._warnFillMat.color.setHex(w.color || 0xff3030);
          GL._warnFillMat.opacity = 0.08 + 0.2 * Math.min(1, (w.t || 0) / Math.max(0.1, w.t0 || w.t || 0.8));
        }
      } else {
        warnRing.visible = false;
        if (GL._warnFill) GL._warnFill.visible = false;
      }
    }
    // 이상현상 빌보드(카메라를 향함)
    for (const ak in anomalyObjs) {
      const am = anomalyObjs[ak];
      if (am.visible && camera) am.quaternion.copy(camera.quaternion);
    }
    // FX
    updateFx(dt);
    // 액터
    if (G.phase === 'play' || G.phase === 'outro' || G.phase === 'ending') syncActors(G, dt, t);
    else { /*
      컷신 중에도 바닥의 환경은 보임
    */ }
    // 환경 파티클
    if (ambientPts && ambientData) {
      const arr = ambientPts.geometry.attributes.position.array;
      const mode = ambientPts.userData.mode;
      for (let i = 0; i < ambientData.length; i++) {
        const d = ambientData[i];
        if (mode === 'firefly') {
          arr[i * 3] = d.x + Math.sin(t * d.sp + d.ph) * 1.4;
          arr[i * 3 + 1] = d.y * 0.5 + 0.4 + Math.sin(t * d.sp * 1.7 + d.ph) * 0.5;
          arr[i * 3 + 2] = d.z + Math.cos(t * d.sp * 0.8 + d.ph) * 1.4;
        } else if (mode === 'embers') {
          arr[i * 3] = d.x + Math.sin(t * 0.5 + d.ph) * 0.8;
          arr[i * 3 + 1] = ((d.y + t * d.sp * 0.85) % 5.2) + 0.1;
          arr[i * 3 + 2] = d.z + Math.cos(t * 0.4 + d.ph) * 0.8;
        } else {
          arr[i * 3] = d.x + Math.sin(t * d.sp + d.ph) * 1.1;
          arr[i * 3 + 1] = d.y + Math.sin(t * d.sp * 0.9 + d.ph * 2) * 0.45;
          arr[i * 3 + 2] = d.z + Math.cos(t * d.sp * 0.8 + d.ph) * 1.1;
        }
      }
      ambientPts.geometry.attributes.position.needsUpdate = true;
    }
  };
  const _wp = new THREE.Vector3(), _wq = new THREE.Quaternion();

  GL.shake = function (amt) { shakeAmt = Math.max(shakeAmt, amt || 0.5); };
  GL.render = function () {
    if (!renderer || !scene) return;
    renderer.render(scene, camera);
  };
  // 챕터 씬을 다 만든 뒤: 이번 챕터의 이상현상 마커를 다시 세운다
  GL.rebuildAnomalies = function () {
    try { if (scene && WG.G && WG.G.anomalies) buildAnomalies(WG.G.anomalies); } catch (e) {}
  };
  GL.fpsInfo = function () { return renderer && renderer.info ? renderer.info.render : null; };
})();
