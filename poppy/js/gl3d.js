/* 플레이타임 : 블루 핸드 — 3D 렌더러 (입체 공장 · 그랩팩 케이블 · 허기) */
(function () {
  const PT = (window.PT = window.PT || {});
  const U = PT.U, Art = PT.Art, M = PT.Models;
  const GL = (PT.GL3D = {});
  GL.name = '3d';
  GL.ready = false;

  let renderer, scene, camera, W;
  let hemi, ambLight, flashlight, flashTarget;
  const pool = [];
  let quality = 'auto';
  let pixelRatio = 1;
  let doors = {};
  let props = [];
  let statics = new THREE.Group();
  let dynamic = new THREE.Group();
  let huggyObj = null, statueObj = null;
  let playerGroup, fpH = {}, worldH = {}, cables = {};
  let allyObjs = [];
  let dust, dustGeo;
  let flickerLamps = [];
  let brightness = 1;
  let time = 0;
  let shadowOn = true;
  let frameAvg = 16, adaptT = 0;
  let roomFog = new THREE.Color(0x0a0c10);
  let lastRoom = null;
  let beamGroup = null, beamCone = null, beamCore = null;
  let spores = null, sporesGeo = null;
  let fovCur = 74;
  let envTex = null;
  let lobbyFX = null;
  GL.rendererName = '';

  // 간이 공장 환경맵 (PMREM) — 금속·에폭시 바닥의 반사광(PBR)용
  function makeEnvTexture() {
    const c = document.createElement('canvas'); c.width = 256; c.height = 128;
    const g = c.getContext('2d');
    const grad = g.createLinearGradient(0, 0, 0, 128);
    grad.addColorStop(0, '#1a2330'); grad.addColorStop(0.45, '#2a2a26'); grad.addColorStop(0.5, '#141412'); grad.addColorStop(1, '#0a0c0c');
    g.fillStyle = grad; g.fillRect(0, 0, 256, 128);
    // 천장등 밝은 반점들
    const spots = [[40, 22, 26, '#ffe2a8'], [110, 18, 30, '#ffe8b8'], [180, 24, 24, '#ffd890'], [232, 30, 18, '#9fd8ff'], [74, 40, 14, '#ff6a5a'], [150, 44, 16, '#ffcf80']];
    spots.forEach((s) => {
      const rg = g.createRadialGradient(s[0], s[1], 0, s[0], s[1], s[2]);
      rg.addColorStop(0, s[3]); rg.addColorStop(1, 'rgba(0,0,0,0)');
      g.fillStyle = rg; g.beginPath(); g.arc(s[0], s[1], s[2], 0, 6.2832); g.fill();
    });
    const t = new THREE.CanvasTexture(c);
    t.mapping = THREE.EquirectangularReflectionMapping;
    if (THREE.sRGBEncoding) t.encoding = THREE.sRGBEncoding;
    return t;
  }

  GL.init = function (canvas) {
    try {
      renderer = new THREE.WebGLRenderer({ canvas: canvas, antialias: true, powerPreference: 'high-performance', alpha: false });
    } catch (e) { return false; }
    if (!renderer || !renderer.getContext()) return false;
    renderer.setPixelRatio(Math.min(window.devicePixelRatio || 1, 2));
    if (THREE.sRGBEncoding !== undefined) renderer.outputEncoding = THREE.sRGBEncoding;
    renderer.toneMapping = THREE.ACESFilmicToneMapping;
    renderer.toneMappingExposure = 1.02;
    renderer.shadowMap.enabled = true;
    renderer.shadowMap.type = THREE.PCFSoftShadowMap;
    renderer.setClearColor(0x030406, 1);

    scene = new THREE.Scene();
    scene.fog = new THREE.FogExp2(0x080a0d, 0.03);
    try {
      envTex = makeEnvTexture();
      if (THREE.PMREMGenerator) {
        const pmrem = new THREE.PMREMGenerator(renderer);
        pmrem.compileEquirectangularShader();
        const env = pmrem.fromEquirectangular(envTex).texture;
        GL.env = env;
        envTex.dispose();
      }
    } catch (e) {}

    camera = new THREE.PerspectiveCamera(74, 1, 0.08, 160);
    camera.rotation.order = 'YXZ';

    hemi = new THREE.HemisphereLight(0x8ea6cc, 0x120f0c, 0.22);
    scene.add(hemi);
    ambLight = new THREE.AmbientLight(0x2a3342, 0.16);
    scene.add(ambLight);

    for (let i = 0; i < 4; i++) {
      const l = new THREE.PointLight(0xffd9a0, 0, 12, 2);
      l.castShadow = false;
      scene.add(l);
      pool.push(l);
    }
    flashlight = new THREE.SpotLight(0xfff0c8, 2.2, 26, 0.56, 0.55, 1.25);
    flashlight.castShadow = true;
    flashlight.shadow.mapSize.set(512, 512);
    flashlight.shadow.bias = -0.0012;
    flashlight.shadow.camera.near = 0.2;
    flashlight.shadow.camera.far = 26;
    flashTarget = new THREE.Object3D();
    scene.add(flashTarget);
    flashlight.target = flashTarget;
    scene.add(flashlight);
    // ---- 볼류메트릭 손전등 빔 (카메라에 붙는 반투명 원뿔) ----
    beamGroup = new THREE.Group();
    camera.add(beamGroup);
    flashTarget.position.set(0, 0, -10);
    beamGroup.position.set(0.02, -0.06, -0.05);
    {
      const H = 15;
      const g1 = new THREE.ConeGeometry(3.6, H, 26, 1, true);
      g1.translate(0, -H / 2, 0); g1.rotateX(Math.PI / 2); // 꼭대기(원점) → -Z로 퍼짐
      const m1 = new THREE.MeshBasicMaterial({ color: 0xffedc2, transparent: true, opacity: 0.045, side: THREE.DoubleSide, depthWrite: false, blending: THREE.AdditiveBlending, fog: false });
      beamCone = new THREE.Mesh(g1, m1);
      beamGroup.add(beamCone);
      const g2 = new THREE.ConeGeometry(1.5, 10, 20, 1, true);
      g2.translate(0, -5, 0); g2.rotateX(Math.PI / 2);
      const m2 = new THREE.MeshBasicMaterial({ color: 0xfff6dc, transparent: true, opacity: 0.07, side: THREE.DoubleSide, depthWrite: false, blending: THREE.AdditiveBlending, fog: false });
      beamCore = new THREE.Mesh(g2, m2);
      beamGroup.add(beamCore);
    }

    // ---- 로비 히어로 스포트라이트: 동상 · 레드카펫 위로 내리쬐는 극적인 빛 ----
    const hero = {};
    hero.key = new THREE.SpotLight(0xffedd0, 12, 44, 0.27, 0.85, 1.25);
    hero.key.position.set(48, 13.3, 45.6);
    hero.key.target.position.set(48, 4.6, 44.0);
    hero.key.castShadow = true;
    const dprNow = window.devicePixelRatio || 1;
    const sm = dprNow > 1.4 ? 512 : 1024;
    hero.key.shadow.mapSize.set(sm, sm);
    hero.key.shadow.bias = -0.0015;
    hero.key.shadow.camera.near = 2; hero.key.shadow.camera.far = 32;
    scene.add(hero.key); scene.add(hero.key.target);
    GL.statueLight = hero.key;
    // 림라이트 (차가운 파랑 — 동상 실루엣 분리)
    hero.rim = new THREE.SpotLight(0x7aa8f0, 3.2, 34, 0.55, 0.9, 1.2);
    hero.rim.position.set(41.5, 11.5, 40.5);
    hero.rim.target.position.set(48, 5.2, 44.0);
    scene.add(hero.rim); scene.add(hero.rim.target);
    // 레드카펫 위 스포트라이트 2기 (따뜻한 웜톤)
    hero.carpet = new THREE.SpotLight(0xffdca8, 8, 30, 0.24, 0.85, 1.15);
    hero.carpet.position.set(48, 13.0, 54.0);
    hero.carpet.target.position.set(48, 0.0, 51.6);
    scene.add(hero.carpet); scene.add(hero.carpet.target);
    hero.carpet2 = new THREE.SpotLight(0xffd29c, 5, 28, 0.22, 0.88, 1.15);
    hero.carpet2.position.set(48, 13.0, 48.2);
    hero.carpet2.target.position.set(48, 0.0, 47.2);
    scene.add(hero.carpet2); scene.add(hero.carpet2.target);
    // 정면 필 (관람객 쪽에서 부드럽게 채우는 빛 — 동상의 얼굴 · 몸이 어둠에 묻히지 않게)
    hero.fill = new THREE.SpotLight(0xc8d8f8, 2.0, 30, 0.62, 0.95, 1.1);
    hero.fill.position.set(48, 6.2, 60.5);
    hero.fill.target.position.set(48, 4.6, 44.0);
    scene.add(hero.fill); scene.add(hero.fill.target);
    // 카펫에서 반사되는 따뜻한 아래빛
    hero.bounce = new THREE.PointLight(0xff9060, 1.4, 15, 1.6);
    hero.bounce.position.set(48, 0.8, 50.5);
    scene.add(hero.bounce);
    GL.lobbyHero = hero;
    // 원작 로비: 전원 복구 후 켜지는 스포트라이트
    GL.statueSpots = [];
    {
      const sp = new THREE.SpotLight(0xfff3d4, 0, 40, 0.28, 0.8, 1.25);
      sp.position.set(48, 13.2, 47.6);
      sp.target.position.set(48, 4.2, 44);
      sp.castShadow = false;
      scene.add(sp); scene.add(sp.target);
      GL.statueSpots.push(sp);
    }

    scene.add(statics);
    scene.add(dynamic);
    GL.ready = true;
    GL.rendererName = 'webgl';
    GL.scene = scene;
    GL.camera = camera;
    GL.pick = function () {
      const rc = new THREE.Raycaster();
      rc.setFromCamera(new THREE.Vector2(0, 0), camera);
      const hits = rc.intersectObjects(scene.children, true);
      if (!hits.length) return null;
      const o = hits[0].object;
      return { dist: +hits[0].distance.toFixed(2), type: o.type, geo: o.geometry && o.geometry.type,
        color: o.material && o.material.color ? o.material.color.getHexString() : null,
        hasMap: !!(o.material && o.material.map), pos: o.position.toArray().map((v) => +v.toFixed(1)),
        prop: o.userData.propRef ? o.userData.propRef.t : null, name: o.name };
    };
    return true;
  };

  GL.setQuality = function (q) {
    quality = q || 'auto';
    const dpr = window.devicePixelRatio || 1;
    if (q === 'low') { pixelRatio = 0.7; shadowOn = false; }
    else if (q === 'high') { pixelRatio = Math.min(dpr, 2); shadowOn = true; }
    else { pixelRatio = Math.min(dpr, 1.1); shadowOn = false; }
    // 환경맵(반사광)은 고화질에서만 — 자동/저화질에서는 성능을 위해 끔
    if (scene) scene.environment = (q === 'high' || q === 'auto') ? (GL.env || null) : null;
    if (renderer) {
      renderer.setPixelRatio(pixelRatio);
      // 자동·고화질에서는 로비 히어로 스포트라이트 그림자만 켠다 (플래시라이트 그림자는 고화질 전용)
      renderer.shadowMap.enabled = shadowOn || q !== 'low';
      renderer.toneMappingExposure = 1.06;
    }
    if (GL.lobbyHero) GL.lobbyHero.key.castShadow = (q !== 'low');
    GL.resize();
  };
  GL.getQuality = () => quality;

  GL.resize = function () {
    if (!renderer || !camera) return;
    const c = renderer.domElement;
    const w = c.clientWidth || window.innerWidth;
    const h = c.clientHeight || window.innerHeight;
    renderer.setSize(w, h, false);
    camera.aspect = w / Math.max(1, h);
    camera.updateProjectionMatrix();
  };

  GL.setBrightness = function (b) {
    brightness = b;
    if (renderer) renderer.toneMappingExposure = (0.96 + b * 0.32) * 0.96;
  };

  /* ================= 월드 지오메트리 ================= */
  GL.build = function (w) {
    W = w;
    if (!scene) return;
    statics.clear ? statics.clear() : null;
    while (statics.children.length) statics.remove(statics.children[0]);
    dynamic.children.length = 0;
    doors = {};

    buildFloors();
    buildWalls();
    buildCeilings();
    buildProps();
    buildLobbyDressing();
    buildDressing();
    buildDoorMeshes();
    buildPlayerRig();
    buildHuggy();
    buildDust();
    buildLampBulbs();
    buildLobbyFX();
    buildNodeItems();
    mergeStatics();
  };

  const ANIM_PROPS = { trainTrack: 1, leverBank: 1, crane: 1, ventFan: 1, scannerGate: 1, crateAbove: 1, glassCase: 1, poppyDoll: 1 };
  function mergeStatics() {
    if (!statics || !statics.children.length) return;
    statics.updateMatrixWorld(true);
    const keep = [], meshes = [];
    statics.children.slice().forEach((ch) => {
      if (ch.isPoints || ch.userData.keep) { keep.push(ch); return; }
      if (ch.userData.propRef && ANIM_PROPS[ch.userData.propRef.t]) { keep.push(ch); return; }
      let transparent = false;
      ch.traverse((o) => { if (o.isMesh && o.material && o.material.transparent) transparent = true; });
      if (transparent) { keep.push(ch); return; }
      ch.traverse((o) => { if (o.isMesh) meshes.push(o); });
    });
    const buckets = new Map();
    meshes.forEach((m) => {
      const g = m.geometry.index ? m.geometry.toNonIndexed() : m.geometry.clone();
      g.applyMatrix4(m.matrixWorld);
      const key = m.material.uuid;
      if (!buckets.has(key)) buckets.set(key, { mat: m.material, geos: [], cast: m.castShadow && !m.userData.noShadow });
      buckets.get(key).geos.push(g);
    });
    while (statics.children.length) statics.remove(statics.children[0]);
    keep.forEach((k) => statics.add(k));
    buckets.forEach((b) => {
      let total = 0;
      b.geos.forEach((g) => { total += g.attributes.position.count; });
      if (!total) return;
      const pos = new Float32Array(total * 3);
      const nor = new Float32Array(total * 3);
      const uv = new Float32Array(total * 2);
      let o = 0;
      b.geos.forEach((g) => {
        pos.set(g.attributes.position.array, o * 3);
        if (g.attributes.normal) nor.set(g.attributes.normal.array, o * 3);
        if (g.attributes.uv) uv.set(g.attributes.uv.array, o * 2);
        o += g.attributes.position.count;
        g.dispose();
      });
      const geo = new THREE.BufferGeometry();
      geo.setAttribute('position', new THREE.BufferAttribute(pos, 3));
      geo.setAttribute('normal', new THREE.BufferAttribute(nor, 3));
      geo.setAttribute('uv', new THREE.BufferAttribute(uv, 2));
      geo.computeBoundingSphere();
      const mesh = new THREE.Mesh(geo, b.mat);
      mesh.receiveShadow = true;
      mesh.castShadow = false;
      statics.add(mesh);
    });
  }

  const nodeObjs = {};
  function buildNodeItems() {
    Object.keys(nodeObjs).forEach((k) => delete nodeObjs[k]);
    W.nodes.forEach((n) => {
      let obj = null;
      if (n.kind === 'tape') obj = M.buildTape(n.color);
      else if (n.kind === 'fuse') obj = M.buildFuse();
      else if (n.kind === 'grabpack') obj = M.buildHand(n.hand === 'red' ? 'red' : 'blue');
      else if (n.kind === 'toy') obj = M.buildToy();
      if (!obj) return;
      obj.position.set(n.x, n.y || 1, n.z);
      obj.scale.setScalar(n.kind === 'toy' ? 1.0 : 1.25);
      if (n.rot) obj.rotation.y = n.rot;
      obj.userData.nodeRef = n;
      obj.userData.baseY = n.y || 1;
      dynamic.add(obj);
      nodeObjs[n.id] = obj;
    });
  }
  GL.nodeObjs = nodeObjs;

  // ===== PBR 재질 헬퍼 (알베도 + 노면 + 러프니스) =====
  function pbrMat(key, rx, ry, opts) {
    opts = opts || {};
    const set = Art.pbr(key, rx, ry);
    const m = new THREE.MeshStandardMaterial({
      map: set.map, normalMap: set.normalMap, roughnessMap: set.roughnessMap,
      color: opts.color == null ? 0xffffff : opts.color,
      roughness: opts.roughness == null ? 0.92 : opts.roughness,
      metalness: opts.metalness == null ? 0.04 : opts.metalness,
      normalScale: new THREE.Vector2(opts.normalScale || 0.9, opts.normalScale || 0.9),
      envMapIntensity: opts.env == null ? 0.55 : opts.env,
    });
    if (opts.side) m.side = opts.side;
    if (opts.emissive != null) { m.emissive = new THREE.Color(opts.emissive); m.emissiveIntensity = opts.ei == null ? 1 : opts.ei; }
    return m;
  }
  const floorLook = {
    reception: { rough: 0.4, metal: 0.16, env: 0.95 }, lobby: { rough: 0.22, metal: 0.26, env: 1.2 }, gift: { rough: 0.96, metal: 0.0, env: 0.2 },
    security: { rough: 0.42, metal: 0.16 }, power: { rough: 0.62, metal: 0.18 }, corridor: { rough: 0.6, metal: 0.1 },
    storage: { rough: 0.58, metal: 0.16 }, convey: { rough: 0.5, metal: 0.24 }, maf: { rough: 0.28, metal: 0.2, env: 1.05 },
    vent: { rough: 0.5, metal: 0.3 }, catwalk: { rough: 0.48, metal: 0.45 }, poppy: { rough: 0.5, metal: 0.35 },
    poppyroom: { rough: 0.42, metal: 0.06 },
  };

  function floorMatFor(mat) {
    const look = floorLook[mat] || { rough: 0.6, metal: 0.1 };
    return pbrMat(Art.floorKey(mat), 1, 1, { roughness: look.rough, metalness: look.metal, normalScale: 0.8, env: 0.75 });
  }

  function buildFloors() {
    // 각 방 바닥 — PBR (에폭시·타일 반사광, 노멀 요철, 얼룩 러프니스)
    W.rooms.forEach((r) => {
      if (r.ceil === 0) return;   // 외부 캣워크는 따로
      const w = r.x1 - r.x0 + 1, d = r.z1 - r.z0 + 1;
      const fdiv = (r.mat === 'lobby' || r.mat === 'maf') ? 7 : 3;
      const rx = Math.max(1, Math.round(w / fdiv)), ry = Math.max(1, Math.round(d / fdiv));
      const look = floorLook[r.mat] || { rough: 0.6, metal: 0.1 };
      const m = pbrMat(Art.floorKey(r.mat), rx, ry, { roughness: look.rough, metalness: look.metal, normalScale: 1.0, env: look.env == null ? 0.8 : look.env });
      const mesh = new THREE.Mesh(new THREE.PlaneGeometry(w, d), m);
      mesh.rotation.x = -Math.PI / 2;
      mesh.position.set(r.x0 + w / 2, 0, r.z0 + d / 2);
      mesh.receiveShadow = true;
      mesh.userData.noShadow = true;
      statics.add(mesh);
    });
    // 복도 · 환기구 · 통로 · 캣워크 (그리드 기반 바닥, 방 밖 영역)
    const done = new Array(W.W * W.H).fill(0);
    W.rooms.forEach((r) => { for (let z = r.z0; z <= r.z1; z++) for (let x = r.x0; x <= r.x1; x++) if (x >= 0 && z >= 0 && x < W.W && z < W.H) done[z * W.W + x] = 1; });
    const mcache = {};
    const geoBox = new THREE.PlaneGeometry(1, 1);
    for (let z = 0; z < W.H; z++) for (let x = 0; x < W.W; x++) {
      const i = z * W.W + x;
      if (W.grid[i] === 1 || done[i]) continue;
      const mat = W.matAt(x + 0.5, z + 0.5);
      if (!mcache[mat]) {
        const look = floorLook[mat] || { rough: 0.6, metal: 0.1 };
        mcache[mat] = pbrMat(Art.floorKey(mat), 1, 1, { roughness: look.rough, metalness: look.metal, normalScale: 0.8, env: 0.7 });
      }
      const mesh = new THREE.Mesh(geoBox, mcache[mat]);
      mesh.rotation.x = -Math.PI / 2;
      mesh.scale.set(1, 1, 1);
      mesh.position.set(x + 0.5, 0.001, z + 0.5);
      mesh.receiveShadow = true;
      mesh.userData.noShadow = true;
      statics.add(mesh);
    }
  }

  function buildWalls() {
    const runsX = [];  // z 방향으로 이어지는 벽 (법선 ±x)
    const runsZ = [];
    const H = W.H, WW = W.W;
    const seen = new Uint8Array(WW * H);
    // +x 면
    for (let x = 0; x < WW; x++) for (let z = 0; z < H; z++) {
      if (W.grid[z * WW + x] === 1) continue;
      // +x 이웃이 벽
      if (x + 1 < WW && W.grid[z * WW + x + 1] === 1) {
        runsX.push({ x: x + 1, z: z, dir: -1, mat: W.matAt(x + 0.5, z + 0.5), h: W.ceilAt(x + 0.5, z + 0.5), side: 'e' });
      }
      if (x - 1 >= 0 && W.grid[z * WW + x - 1] === 1) {
        runsX.push({ x: x, z: z, dir: 1, mat: W.matAt(x + 0.5, z + 0.5), h: W.ceilAt(x + 0.5, z + 0.5), side: 'w' });
      }
      if (z + 1 < H && W.grid[(z + 1) * WW + x] === 1) {
        runsZ.push({ z: z + 1, x: x, dir: -1, mat: W.matAt(x + 0.5, z + 0.5), h: W.ceilAt(x + 0.5, z + 0.5), side: 's' });
      }
      if (z - 1 >= 0 && W.grid[(z - 1) * WW + x] === 1) {
        runsZ.push({ z: z, x: x, dir: 1, mat: W.matAt(x + 0.5, z + 0.5), h: W.ceilAt(x + 0.5, z + 0.5), side: 'n' });
      }
    }
    function merge(list, keyAxis) {
      const out = [];
      const used = {};
      list.forEach((r) => {
        const key = r.mat + '|' + r.dir + '|' + Math.round(r.h * 10) + '|' + (keyAxis === 'z' ? r.x : r.z);
        if (used[key]) { used[key].len++; } else { used[key] = { r, len: 1 }; out.push(used[key]); }
      });
      return out;
    }
    const matCache = {};
    function getMat(mat) {
      if (matCache[mat]) return matCache[mat];
      const t = Art.tex(Art.wallKey(mat), 1, 1);
      const m = new THREE.MeshLambertMaterial({ map: t });
      matCache[mat] = m;
      return m;
    }
    // z축으로 이어지는 벽 병합
    const groupsX = {};
    runsX.forEach((r) => {
      const k = r.mat + '|' + r.h + '|' + r.dir + '|' + r.x;
      (groupsX[k] = groupsX[k] || []).push(r);
    });
    Object.keys(groupsX).forEach((k) => {
      const arr = groupsX[k].sort((a, b) => a.z - b.z);
      let start = arr[0].z, len = 1;
      for (let i = 1; i <= arr.length; i++) {
        if (i < arr.length && arr[i].z === arr[i - 1].z + 1) { len++; continue; }
        const r = arr[i - 1];
        addWallQuad(r.x, start, r.x, start + len, r.h, r.dir, getMat(r.mat), 'x', r.mat);
        if (i < arr.length) { start = arr[i].z; len = 1; }
      }
    });
    const groupsZ = {};
    runsZ.forEach((r) => {
      const k = r.mat + '|' + r.h + '|' + r.dir + '|' + r.z;
      (groupsZ[k] = groupsZ[k] || []).push(r);
    });
    Object.keys(groupsZ).forEach((k) => {
      const arr = groupsZ[k].sort((a, b) => a.x - b.x);
      let start = arr[0].x, len = 1;
      for (let i = 1; i <= arr.length; i++) {
        if (i < arr.length && arr[i].x === arr[i - 1].x + 1) { len++; continue; }
        const r = arr[i - 1];
        addWallQuad(start, r.z, start + len, r.z, r.h, r.dir, getMat(r.mat), 'z', r.mat);
        if (i < arr.length) { start = arr[i].x; len = 1; }
      }
    });
  }

  const wallMatCache = {};
  function wallStdMat(matName, rx, ry) {
    const k = matName + '|' + rx + '|' + ry;
    if (wallMatCache[k]) return wallMatCache[k];
    const set = Art.pbr(Art.wallKey(matName), rx, ry);
    const m = new THREE.MeshStandardMaterial({
      map: set.map, normalMap: set.normalMap, roughnessMap: set.roughnessMap,
      roughness: 0.86, metalness: 0.06, normalScale: new THREE.Vector2(0.8, 0.8), envMapIntensity: 0.36,
    });
    wallMatCache[k] = m;
    return m;
  }

  function addWallQuad(a, b, c, d, h, dir, mat, axis, matName) {
    // axis 'x': 벽은 x=상수, z를 따라 b..d / axis 'z': z=상수, x를 따라 a..c
    const len = axis === 'x' ? (d - b) : (c - a);
    if (len <= 0) return;
    const geo = new THREE.PlaneGeometry(len, h);
    const bigRoom = { lobby: 1, reception: 1, gift: 1, maf: 1 };
    const tw = bigRoom[matName] ? 6.6 : 3.6, th = bigRoom[matName] ? 4.2 : 3.2;
    const rx = Math.max(1, Math.round(len / tw)), ry = Math.max(1, Math.round(h / th));
    mat = wallStdMat(matName, rx, ry);
    const mesh = new THREE.Mesh(geo, mat);
    mesh.receiveShadow = true;
    if (axis === 'x') {
      mesh.position.set(a, h / 2, (b + d) / 2);
      mesh.rotation.y = dir > 0 ? Math.PI / 2 : -Math.PI / 2;
    } else {
      mesh.position.set((a + c) / 2, h / 2, b);
      mesh.rotation.y = dir > 0 ? 0 : Math.PI;
    }
    statics.add(mesh);
    // ---- 하단 어두운 패널 (웨인스코트) ----
    const nx2 = axis === 'x' ? dir : 0, nz2 = axis === 'x' ? 0 : dir;
    const toyRoom = { lobby: 1, reception: 1, gift: 1, maf: 1 };
    if (toyRoom[matName]) {
      // 장난감 구역은 벽지 텍스처가 자체 걸레받이를 가진다 — 얇은 먹선만
      const bm2 = M.mat('baseboard2', { color: 0x141210, roughness: 0.9 });
      const base2 = new THREE.Mesh(new THREE.PlaneGeometry(len, 0.2), bm2);
      base2.position.copy(mesh.position);
      base2.rotation.copy(mesh.rotation);
      base2.position.y = 0.1;
      base2.position.x += nx2 * 0.05;
      base2.position.z += nz2 * 0.05;
      statics.add(base2);
    } else {
      const lower = 1.05;
      const lm = M.mat('wainscot', { color: 0x2a2620, roughness: 0.94 });
      const low = new THREE.Mesh(new THREE.PlaneGeometry(len, lower), lm);
      low.position.copy(mesh.position);
      low.rotation.copy(mesh.rotation);
      low.position.y = lower / 2;
      low.position.x += nx2 * 0.04;
      low.position.z += nz2 * 0.04;
      statics.add(low);
      const bm = M.mat('baseboard', { color: 0x141210, roughness: 0.9 });
      const base = new THREE.Mesh(new THREE.PlaneGeometry(len, 0.24), bm);
      base.position.copy(mesh.position);
      base.rotation.copy(mesh.rotation);
      base.position.y = 0.12;
      base.position.x += nx2 * 0.05;
      base.position.z += nz2 * 0.05;
      statics.add(base);
    }
    // 상단 몰딩
    const tm = M.mat('trim', { color: 0x3e3830, roughness: 0.85 });
    const trim = new THREE.Mesh(new THREE.PlaneGeometry(len, 0.16), tm);
    trim.position.copy(mesh.position);
    trim.rotation.copy(mesh.rotation);
    trim.position.y = h - 0.12;
    trim.position.x += nx2 * 0.03;
    trim.position.z += nz2 * 0.03;
    statics.add(trim);
    // ---- 기둥(필라스터) ----
    const pm = M.mat('pilaster', { color: 0x8c8270, roughness: 0.92 });
    const n = Math.floor(len / 6.0);
    for (let i = 1; i <= n; i++) {
      const t = i / (n + 1);
      if (axis === 'x') {
        const z = b + len * t;
        const pil = new THREE.Mesh(new THREE.BoxGeometry(0.55, h, 0.2), pm);
        pil.position.set(a + nx2 * 0.07, h / 2, z);
        pil.receiveShadow = true;
        statics.add(pil);
      } else {
        const x = a + len * t;
        const pil = new THREE.Mesh(new THREE.BoxGeometry(0.2, h, 0.55), pm);
        pil.position.set(x, h / 2, b + nz2 * 0.07);
        pil.receiveShadow = true;
        statics.add(pil);
      }
    }
  }

  function buildCeilings() {
    const toyCeil = { lobby: 1, reception: 1, gift: 1, maf: 1 };
    W.rooms.forEach((r) => {
      if (!r.ceil || r.ceil <= 0) return;
      const w = r.x1 - r.x0 + 1, d = r.z1 - r.z0 + 1;
      let m;
      if (toyCeil[r.mat]) {
        m = pbrMat('prop.tile', Math.max(1, Math.round(w / 6)), Math.max(1, Math.round(d / 6)), { color: 0x6a6254, roughness: 0.94, metalness: 0.02, side: THREE.DoubleSide, env: 0.18 });
      } else {
        m = pbrMat('wall.' + r.mat, Math.max(1, Math.round(w / 4)), Math.max(1, Math.round(d / 4)), { color: 0x8a8a8a, roughness: 0.95, metalness: 0.03, side: THREE.DoubleSide, env: 0.2 });
      }
      const mesh = new THREE.Mesh(new THREE.PlaneGeometry(w, d), m);
      mesh.rotation.x = Math.PI / 2;
      mesh.position.set(r.x0 + w / 2, r.ceil, r.z0 + d / 2);
      mesh.userData.noShadow = true;
      statics.add(mesh);
    });
    // 복도 천장 — 어두운 타일 텍스처(미세 요철)
    const cm = pbrMat('prop.tile', 1, 1, { color: 0x5c564c, roughness: 0.94, metalness: 0.03, side: THREE.DoubleSide, env: 0.14 });
    const geo = new THREE.PlaneGeometry(1, 1);
    for (let z = 0; z < W.H; z++) for (let x = 0; x < W.W; x++) {
      if (W.grid[z * W.W + x] === 1) continue;
      const mat = W.matAt(x + 0.5, z + 0.5);
      const inRoom = W.rooms.some((r) => x >= r.x0 && x <= r.x1 && z >= r.z0 && z <= r.z1);
      if (inRoom) continue;
      const mesh = new THREE.Mesh(geo, cm);
      mesh.rotation.x = Math.PI / 2;
      mesh.position.set(x + 0.5, W.ceilAt(x + 0.5, z + 0.5), z + 0.5);
      mesh.userData.noShadow = true;
      statics.add(mesh);
    }
  }

  function buildProps() {
    props = [];
    W.props.forEach((p) => {
      if (p.t === 'statue') return; // 동상은 buildHuggy()의 전용 statueObj 하나만 그린다 (중복 · 팔 4개 방지)
      const obj = M.buildProp(p);
      if (!obj) return;
      obj.userData.propRef = p;
      if (['trainTrack','leverBank','crane','ventFan','scannerGate','crateAbove','glassCase','poppyDoll'].indexOf(p.t) >= 0) dynamic.add(obj);
      else statics.add(obj);
      props.push(obj);
      if (p.t === 'crateAbove') dynamic.userData.crateAbove = obj;
      if (p.t === 'glassCase') dynamic.userData.caseObj = obj;
      if (p.t === 'poppyDoll') dynamic.userData.poppyObj = obj;
      if (p.t === 'trainTrack') dynamic.userData.train = obj;
    });
  }

  function buildDoorMeshes() {
    W.doors.forEach((d) => {
      const g = M.buildDoor(d);
      dynamic.add(g);
      doors[d.id] = g;
      // 문 위 벽 (린텔)
      const room = W.roomAt((d.cells[0][0]) + 0.5, (d.cells[0][1]) + 0.5);
      const ceil = room && room.ceil ? room.ceil : 3.4;
      const doorH = d.kind === 'vent' ? 1.6 : 2.8;
      if (ceil - doorH > 0.2) {
        const w = Math.max(2.2, d.cells.length);
        const t = Art.tex(Art.wallKey(room ? room.mat : 'corridor'), Math.max(1, w / 3.6), Math.max(1, (ceil - doorH) / 3.2));
        const mat = new THREE.MeshStandardMaterial({ map: t, roughness: 0.9 });
        const panel = new THREE.Mesh(new THREE.BoxGeometry(w, ceil - doorH, 0.34), mat);
        panel.position.set(g.position.x, doorH + (ceil - doorH) / 2, g.position.z);
        panel.rotation.y = g.rotation.y;
        statics.add(panel);
      }
    });
  }

  /* ================= 구역별 환경 소품 밀도 (파이프 · 덕트 · 환풍구 · 바닥 잡동사니) ================= */
  function buildDressing() {
    const add = (m) => { m.castShadow = false; m.receiveShadow = true; statics.add(m); return m; };
    const V3 = THREE.Vector3;
    const matPipeS = M.mat('drPipeS', { color: 0x515960, rough: 0.48, metal: 0.62, standard: true });
    const matPipeR = M.mat('drPipeR', { color: 0x7a5134, rough: 0.85, metal: 0.28, standard: true });
    const matDuct = M.mat('drDuct2', { color: 0x5b6167, rough: 0.52, metal: 0.5, standard: true });
    const matDark = M.mat('drDark2', { color: 0x23272c, rough: 0.62, metal: 0.45, standard: true });
    const matPaper = M.mat('drPaper', { color: 0xb8b09a, rough: 0.95 });
    const matHazard = M.mat('drHazard', { map: 'prop.hazard', color: 0xffffff, rough: 0.72 });
    const matGrate = M.mat('drGrate', { color: 0x3b4248, rough: 0.5, metal: 0.55, standard: true });
    const addMesh = (geo, mat, x, y, z, ry) => { const m = new THREE.Mesh(geo, mat); m.position.set(x, y, z); if (ry) m.rotation.y = ry; return add(m); };
    function addPipe(ax, ay, az, bx, by, bz, r, mat, seg) {
      const a = new V3(ax, ay, az), b = new V3(bx, by, bz);
      const d = b.clone().sub(a); const len = d.length(); if (len < 0.05) return null;
      const m = new THREE.Mesh(new THREE.CylinderGeometry(r, r, len, seg || 8), mat);
      m.position.copy(a).addScaledVector(d, 0.5);
      m.quaternion.setFromUnitVectors(new V3(0, 1, 0), d.clone().normalize());
      return add(m);
    }
    function ventGrate(x, y, z, ry, w, h) {
      const g = new THREE.Group();
      const fr = new THREE.Mesh(new THREE.BoxGeometry(w, h, 0.06), matGrate); g.add(fr);
      const inner = new THREE.Mesh(new THREE.BoxGeometry(w * 0.86, h * 0.82, 0.075), matDark); inner.position.z = 0.01; g.add(inner);
      const sl = Math.max(3, Math.round(h / 0.12));
      for (let i = 0; i < sl; i++) {
        const s = new THREE.Mesh(new THREE.BoxGeometry(w * 0.84, 0.028, 0.09), matGrate);
        s.position.set(0, -h * 0.38 + (i / (sl - 1 || 1)) * h * 0.76, 0.03); g.add(s);
      }
      g.position.set(x, y, z); g.rotation.y = ry || 0;
      g.traverse((o) => { if (o.isMesh) { o.castShadow = false; o.receiveShadow = true; } });
      statics.add(g);
    }
    const isWallAt = (x, z) => { const xi = Math.floor(x), zi = Math.floor(z); return xi < 0 || zi < 0 || xi >= W.W || zi >= W.H || W.grid[zi * W.W + xi] === 1; };
    const rnd = (s) => { let t = s; return () => { t = (t * 16807) % 2147483647; return (t - 1) / 2147483646; }; };

    W.rooms.forEach((r) => {
      if (r.id === 'lobby' || r.id === 'vent' || r.ceil <= 0) return;
      const X0 = r.x0, X1 = r.x1 + 1, Z0 = r.z0, Z1 = r.z1 + 1;
      const cy = r.ceil;
      const toy = (r.mat === 'reception' || r.mat === 'gift' || r.mat === 'maf');
      const R = rnd(r.x0 * 131 + r.z0 * 17 + 7);
      const yLow = toy ? 0.5 : 0.42;
      // ---- 벽면 배관(걸레받이 위) · 벽 환풍구 ----
      const sides = [
        { v: Z0 + 0.12, from: X0, to: X1, base: 'x', idx: 0 },
        { v: Z1 - 0.12, from: X0, to: X1, base: 'x', idx: 1 },
        { v: X0 + 0.12, from: Z0, to: Z1, base: 'z', idx: 2 },
        { v: X1 - 0.12, from: Z0, to: Z1, base: 'z', idx: 3 },
      ];
      sides.forEach((sd) => {
        let run = 0, runStart = 0;
        const len = sd.to - sd.from;
        for (let t = 0; t <= len; t++) {
          let hasWall = false;
          if (t < len) {
            if (sd.base === 'x') hasWall = isWallAt(sd.from + t + 0.5, sd.v + (sd.idx === 0 ? -0.3 : 0.3));
            else hasWall = isWallAt(sd.v + (sd.idx === 2 ? -0.3 : 0.3), sd.from + t + 0.5);
          }
          if (hasWall) { if (!run) runStart = t; run++; }
          else if (run) {
            const a = sd.from + runStart + 0.05, b = sd.from + runStart + run - 0.05;
            if (sd.base === 'x') addPipe(a, yLow, sd.v, b, yLow, sd.v, 0.042, (sd.idx % 2 ? matPipeR : matPipeS), 8);
            else addPipe(sd.v, yLow, a, sd.v, yLow, b, 0.042, (sd.idx % 2 ? matPipeS : matPipeR), 8);
            run = 0;
          }
        }
        // 환풍구 그레이팅 — 벽이 있는 칸마다 몇 개
        for (let t = 2.5; t < len - 1.5; t += 6.5) {
          const gx = sd.base === 'x' ? sd.from + t : sd.v + (sd.idx === 2 ? 0.98 : -0.98);
          const gz = sd.base === 'x' ? sd.v + (sd.idx === 0 ? 0.98 : -0.98) : sd.from + t;
          if (!isWallAt(gx, gz)) continue;
          if (R() < 0.25) continue;
          const vy = Math.min(cy - 0.7, 2.35);
          if (vy < 1.2) continue;
          if (sd.base === 'x') ventGrate(sd.from + t, vy, sd.v + (sd.idx === 0 ? 0.04 : -0.04), sd.idx === 0 ? 0 : Math.PI, 0.62, 0.46);
          else ventGrate(sd.v + (sd.idx === 2 ? 0.04 : -0.04), vy, sd.from + t, sd.idx === 2 ? Math.PI / 2 : -Math.PI / 2, 0.62, 0.46);
        }
      });
      // ---- 천장 배관 · 덕트 ----
      const cx = (X0 + X1) / 2, cz = (Z0 + Z1) / 2;
      const wideX = (X1 - X0) >= (Z1 - Z0);
      const yC = cy - 0.42;
      const halfSpan = wideX ? (Z1 - Z0) / 2 : (X1 - X0) / 2;
      if (cy >= 3.0 && cy <= 9.5) {
        [-0.95, 0.95].forEach((o, oi) => {
          if (wideX) {
            addPipe(X0 + 0.6, yC - oi * 0.06, cz + o, X1 - 0.6, yC - oi * 0.06, cz + o, 0.085, oi ? matPipeR : matPipeS, 10);
            if (oi === 0 && (X1 - X0) > 10) addPipe(X0 + 0.6, yC - 0.24, cz + o - 0.3, X1 - 0.6, yC - 0.24, cz + o - 0.3, 0.045, matDark, 8);
          } else {
            addPipe(cx + o, yC - oi * 0.06, Z0 + 0.6, cx + o, yC - oi * 0.06, Z1 - 0.6, 0.085, oi ? matPipeR : matPipeS, 10);
            if (oi === 0 && (Z1 - Z0) > 10) addPipe(cx + o - 0.3, yC - 0.24, Z0 + 0.6, cx + o - 0.3, yC - 0.24, Z1 - 0.6, 0.045, matDark, 8);
          }
        });
        if ((X1 - X0) * (Z1 - Z0) > 90) {
          const L = wideX ? (X1 - X0) * 0.8 : (Z1 - Z0) * 0.8;
          const d = 0.46;
          if (wideX) addMesh(new THREE.BoxGeometry(L, d, d), matDuct, cx, cy - 0.72, cz);
          else addMesh(new THREE.BoxGeometry(d, d, L), matDuct, cx, cy - 0.72, cz);
        }
      }
      // ---- 바닥 잡동사니: 종이 · 작은 상자(벽 가까이) ----
      const area = (X1 - X0) * (Z1 - Z0);
      const nPaper = Math.min(14, Math.round(area * 0.06));
      for (let i = 0; i < nPaper; i++) {
        const px = X0 + 0.8 + R() * Math.max(0.1, X1 - X0 - 1.6), pz = Z0 + 0.8 + R() * Math.max(0.1, Z1 - Z0 - 1.6);
        if (W.isWall(px, pz)) continue;
        addMesh(new THREE.BoxGeometry(0.21 + R() * 0.12, 0.006, 0.3 + R() * 0.12), matPaper, px, 0.004 + i * 0.0006, pz, R() * 6.28);
      }
      if (!toy) {
        const nBox = r.id === 'storage' ? 7 : 3;
        for (let i = 0; i < nBox; i++) {
          const bx = X0 + 1.4 + R() * Math.max(0.1, X1 - X0 - 2.8), bz = Z0 + 1.4 + R() * Math.max(0.1, Z1 - Z0 - 2.8);
          if (W.isWall(bx, bz)) continue;
          const nearWall = [[1, 0], [-1, 0], [0, 1], [0, -1]].some((d) => W.isWall(bx + d[0] * 1.2, bz + d[1] * 1.2));
          if (!nearWall) continue;
          const s = 0.34 + R() * 0.3;
          addMesh(new THREE.BoxGeometry(s * 1.3, s, s), M.MAT.crate(), bx, s / 2, bz, R() * 0.8);
        }
      }
    });
  }

  function buildLampBulbs() {
    // 발광체(전구) · 천장 등기구 · 그라데이션 빗줄기 — 위치마다 실제로 빛나는 소스가 보이게
    const bulbGeo = new THREE.SphereGeometry(0.11, 10, 8);
    const fixtureGeo = new THREE.BoxGeometry(1.1, 0.07, 0.24);
    const fixtureMat = new THREE.MeshStandardMaterial({ color: 0x2a2e33, roughness: 0.6, metalness: 0.5 });
    const gradC = document.createElement('canvas'); gradC.width = 8; gradC.height = 64;
    { const gg = gradC.getContext('2d'); const gr = gg.createLinearGradient(0, 0, 0, 64); gr.addColorStop(0, 'rgba(255,255,255,0.95)'); gr.addColorStop(0.5, 'rgba(255,255,255,0.3)'); gr.addColorStop(1, 'rgba(255,255,255,0)'); gg.fillStyle = gr; gg.fillRect(0, 0, 8, 64); }
    const coneTex = new THREE.CanvasTexture(gradC);
    W.lamps.forEach((l) => {
      if (l.flick) flickerLamps.push(l);
      const col = new THREE.Color(l.c[0], l.c[1], l.c[2]);
      const bulbMat = new THREE.MeshBasicMaterial({ color: col.clone().multiplyScalar(1.6) });
      const bulb = new THREE.Mesh(bulbGeo, bulbMat); bulb.position.set(l.x, l.y + 0.12, l.z); statics.add(bulb);
      const ceilY = W.ceilAt(l.x, l.z) || l.y + 0.5;
      if (l.room !== 'lobby' && l.room !== 'vent' && l.room !== 'catwalk' && l.room !== 'poppywalk' && ceilY - l.y < 1.6) {
        const fx = new THREE.Mesh(fixtureGeo, fixtureMat); fx.position.set(l.x, l.y + 0.3, l.z); statics.add(fx);
        const tubeMat = new THREE.MeshBasicMaterial({ color: col.clone().multiplyScalar(1.4) });
        const tube = new THREE.Mesh(new THREE.BoxGeometry(0.92, 0.03, 0.12), tubeMat); tube.position.set(l.x, l.y + 0.255, l.z); statics.add(tube);
      }
      // 라이트 샤프트 (반투명 원뿔 — 그라데이션으로 위가 밝고 아래는 옅게)
      if (l.y < 5.6 && l.y > 3.2 && l.room !== 'vent' && l.room !== 'corridor') {
        const h = l.y - 0.85;
        if (h < 0.6) return;
        const geo = new THREE.ConeGeometry(Math.max(0.8, l.r * 0.42), h, 16, 1, true);
        const mat = new THREE.MeshBasicMaterial({
          color: col,
          map: coneTex, transparent: true, opacity: 0.085, side: THREE.DoubleSide, depthWrite: false, blending: THREE.AdditiveBlending, fog: false,
        });
        const cone = new THREE.Mesh(geo, mat);
        cone.position.set(l.x, l.y - h / 2 - 0.2, l.z);
        cone.rotation.x = Math.PI;
        statics.add(cone);
      }
    });
  }

  function buildDust() {
    const n = 460;
    dustGeo = new THREE.BufferGeometry();
    const pos = new Float32Array(n * 3);
    for (let i = 0; i < n; i++) {
      pos[i * 3] = U.rand(20, 160);
      pos[i * 3 + 1] = U.rand(0.2, 6);
      pos[i * 3 + 2] = U.rand(1, 72);
    }
    dustGeo.setAttribute('position', new THREE.BufferAttribute(pos, 3));
    const mat = new THREE.PointsMaterial({ color: 0xd8d0c0, size: 0.052, transparent: true, opacity: 0.38, depthWrite: false, sizeAttenuation: true });
    dust = new THREE.Points(dustGeo, mat);
    statics.add(dust);
    // 손전등 빛 안에서 반짝이는 포자/먼지 (플레이어 주변을 따라 다님)
    const sn = 150;
    sporesGeo = new THREE.BufferGeometry();
    const sp = new Float32Array(sn * 3);
    for (let i = 0; i < sn; i++) {
      sp[i * 3] = U.rand(-3.2, 3.2); sp[i * 3 + 1] = U.rand(0.1, 2.6); sp[i * 3 + 2] = U.rand(-4.5, 4.5);
    }
    sporesGeo.setAttribute('position', new THREE.BufferAttribute(sp, 3));
    const sm = new THREE.PointsMaterial({ color: 0xffe8c0, size: 0.045, transparent: true, opacity: 0.55, depthWrite: false, blending: THREE.AdditiveBlending, sizeAttenuation: true, fog: false });
    spores = new THREE.Points(sporesGeo, sm);
    spores.frustumCulled = false;
    statics.add(spores);
  }

  /* ================= 로비 연출 (몰딩 · 철골 트러스 · 덕트 · 스포트라이트 빔) ================= */
  function buildLobbyDressing() {
    const R = W.rooms.filter((r) => r.id === 'lobby')[0];
    if (!R) return;
    const X0 = R.x0, X1 = R.x1, Z0 = R.z0, Z1 = R.z1, CY = R.ceil || 14;
    const add = (m) => { m.castShadow = false; m.receiveShadow = true; statics.add(m); return m; };
    const B = (w, h, d, mat, x, y, z) => { const m = new THREE.Mesh(new THREE.BoxGeometry(w, h, d), mat); m.position.set(x, y, z); add(m); return m; };
    const creamM = M.mat('lobCream', { color: 0xcfc5aa, rough: 0.72, standard: true });
    const creamD = M.mat('lobCreamD', { color: 0xa99e82, rough: 0.82, standard: true });
    const goldM = M.mat('lobGold', { color: 0xb08a44, rough: 0.36, metal: 0.8, standard: true });
    const navyM = M.mat('lobNavy', { color: 0x152746, rough: 0.68, standard: true });
    const steelM = M.mat('lobSteel', { color: 0x3a3f45, rough: 0.55, metal: 0.55, standard: true });
    const steelD = M.mat('lobSteelD', { color: 0x22262b, rough: 0.62, metal: 0.5, standard: true });
    const ductM = M.mat('lobDuct', { color: 0x686e74, rough: 0.5, metal: 0.45, standard: true });
    const woodM = M.mat('lobWood', { color: 0x35261a, rough: 0.7, standard: true });

    // ---- 벽 몰딩: 서 · 동 · 북벽 ----
    const segs = [
      { axis: 'z', p: X0 + 0.1, a: Z0, b: Z1, n: 1 },
      { axis: 'z', p: X1 - 0.1, a: Z0, b: Z1, n: -1 },
      { axis: 'x', p: Z0 + 0.1, a: X0, b: X1, n: 1 },
    ];
    segs.forEach((wl) => {
      const len = wl.b - wl.a, mid = (wl.a + wl.b) / 2;
      const put = (h, d, y, mat, off) => {
        if (wl.axis === 'z') B(d, h, len, mat, wl.p + wl.n * off, y, mid);
        else B(len, h, d, mat, mid, y, wl.p + wl.n * off);
      };
      put(0.62, 0.2, 0.31, navyM, 0.02);
      put(0.05, 0.27, 0.64, goldM, 0.03);
      put(0.52, 0.4, CY - 0.5, creamM, 0.1);
      put(0.28, 0.58, CY - 0.16, creamD, 0.18);
      put(0.06, 0.66, CY - 0.79, goldM, 0.14);
      if (wl.axis === 'z') {
        put(0.13, 0.11, 4.5, woodM, 0.03);
        put(0.05, 0.15, 4.6, goldM, 0.04);
      }
    });
    // ---- 남벽(z = Z1+1.0) 셔터 문 양옆 몰딩 ----
    {
      const zs = Z1 + 0.92;
      [[X0, 46.4], [50.4, X1]].forEach((sp) => {
        const len = sp[1] - sp[0], mid = (sp[0] + sp[1]) / 2;
        B(len, 0.62, 0.2, navyM, mid, 0.31, zs - 0.02);
        B(len, 0.05, 0.27, goldM, mid, 0.64, zs - 0.03);
        B(len, 0.13, 0.11, woodM, mid, 4.5, zs - 0.03);
        B(len, 0.05, 0.15, goldM, mid, 4.6, zs - 0.04);
      });
      B(X1 - X0, 0.52, 0.4, creamM, 48, CY - 0.5, zs - 0.1);
      B(X1 - X0, 0.28, 0.58, creamD, 48, CY - 0.16, zs - 0.18);
      B(X1 - X0, 0.06, 0.66, goldM, 48, CY - 0.79, zs - 0.14);
    }

    // ---- 천장 철골 트러스 ----
    const beamZ = [38.4, 44.4, 50.4, 56.4];
    beamZ.forEach((z) => {
      B(35.6, 0.16, 0.2, steelD, 48, 12.32, z);
      B(35.6, 0.14, 0.16, steelM, 48, 12.9, z);
      for (let k = 0; k < 16; k++) {
        const x = 31 + k * 2.2;
        const brace = new THREE.Mesh(new THREE.BoxGeometry(0.1, 0.9, 0.1), steelM);
        brace.position.set(x + 1.1, 12.62, z);
        brace.rotation.z = (k % 2 === 0) ? 0.72 : -0.72;
        add(brace);
        if (k % 2 === 0) B(0.1, 0.62, 0.1, steelD, x, 12.66, z);
      }
    });
    [33.5, 40.0, 56.0, 62.5].forEach((x) => B(0.22, 0.26, 21.6, steelD, x, 13.34, 48));
    // ---- 천장 환기 덕트 2줄 ----
    [40.8, 53.4].forEach((z) => {
      const duct = new THREE.Mesh(new THREE.CylinderGeometry(0.42, 0.42, 34, 14, 1, false), ductM);
      duct.rotation.z = Math.PI / 2;
      duct.position.set(48, 12.56, z);
      add(duct);
      for (let x = 32; x <= 64; x += 3.2) {
        const ring = new THREE.Mesh(new THREE.TorusGeometry(0.44, 0.05, 6, 14), steelD);
        ring.rotation.y = Math.PI / 2;
        ring.position.set(x, 12.56, z);
        add(ring);
        B(0.06, 0.52, 0.06, steelD, x + 1.6, 12.98, z);
      }
    });
    // ---- 펜던트 램프 행잉 로드 (천장까지 연결) ----
    [[40, 48], [56, 48], [48, 40], [48, 56]].forEach((q) => {
      B(0.05, 2.8, 0.05, steelD, q[0], 12.5, q[1]);
      B(0.36, 0.12, 0.36, steelD, q[0], 13.94, q[1]);
    });
  }

  function beamTex() {
    const c = document.createElement('canvas'); c.width = 8; c.height = 128;
    const g = c.getContext('2d');
    const gr = g.createLinearGradient(0, 0, 0, 128);
    gr.addColorStop(0, 'rgba(255,255,255,0)');
    gr.addColorStop(0.12, 'rgba(255,255,255,0.95)');
    gr.addColorStop(0.55, 'rgba(255,255,255,0.35)');
    gr.addColorStop(1, 'rgba(255,255,255,0)');
    g.fillStyle = gr; g.fillRect(0, 0, 8, 128);
    const t = new THREE.CanvasTexture(c);
    return t;
  }
  function makeBeam(top, bottom, rBottom, color, op, tex) {
    const a = new THREE.Vector3(top[0], top[1], top[2]);
    const b = new THREE.Vector3(bottom[0], bottom[1], bottom[2]);
    const dir = b.clone().sub(a);
    const len = dir.length();
    const geo = new THREE.ConeGeometry(rBottom, len, 26, 1, true);
    const mesh = new THREE.Mesh(geo, new THREE.MeshBasicMaterial({ color: color, map: tex, transparent: true, opacity: op, side: THREE.DoubleSide, depthWrite: false, blending: THREE.AdditiveBlending, fog: false }));
    mesh.quaternion.setFromUnitVectors(new THREE.Vector3(0, -1, 0), dir.clone().normalize());
    mesh.position.copy(a).addScaledVector(dir, 0.5);
    mesh.renderOrder = 5;
    return mesh;
  }
  function buildLobbyFX() {
    if (lobbyFX && lobbyFX.group) dynamic.remove(lobbyFX.group);
    const tex = beamTex();
    const grp = new THREE.Group();
    const beams = [];
    const addBeam = (top, bot, r, col, op) => {
      const m = makeBeam(top, bot, r, col, op, tex);
      m.userData.baseOp = op; m.userData.ph = Math.random() * 6.28;
      grp.add(m); beams.push(m);
    };
    addBeam([48, 13.2, 45.3], [48, 1.0, 44.2], 3.0, 0xffe6bc, 0.085);
    addBeam([48, 13.2, 45.3], [48, 1.2, 44.2], 1.2, 0xfff2d8, 0.075);
    addBeam([48, 13.0, 53.2], [48, 0.1, 52.0], 2.5, 0xffdcae, 0.055);
    addBeam([48, 13.0, 48.2], [48, 0.1, 47.2], 2.1, 0xffd7a2, 0.045);
    const gc = document.createElement('canvas'); gc.width = 128; gc.height = 128;
    const gg = gc.getContext('2d');
    const rg = gg.createRadialGradient(64, 64, 4, 64, 64, 64);
    rg.addColorStop(0, 'rgba(255,236,200,0.85)'); rg.addColorStop(0.45, 'rgba(255,226,180,0.35)'); rg.addColorStop(1, 'rgba(255,220,170,0)');
    gg.fillStyle = rg; gg.fillRect(0, 0, 128, 128);
    const gtex = new THREE.CanvasTexture(gc);
    const disc = new THREE.Mesh(new THREE.PlaneGeometry(12, 12), new THREE.MeshBasicMaterial({ map: gtex, transparent: true, opacity: 0.2, depthWrite: false, blending: THREE.AdditiveBlending, fog: false }));
    disc.rotation.x = -Math.PI / 2; disc.position.set(48, 0.07, 44.5); disc.renderOrder = 2;
    grp.add(disc);
    const n = 110, pos = new Float32Array(n * 3);
    for (let i = 0; i < n; i++) {
      const t = Math.pow(Math.random(), 0.7);
      const y = 13.0 - t * 11.4;
      const rr = 0.4 + t * 2.9;
      const a = Math.random() * 6.2832;
      pos[i * 3] = 48 + Math.cos(a) * rr * Math.random();
      pos[i * 3 + 1] = y;
      pos[i * 3 + 2] = 44.8 + Math.sin(a) * rr * 0.55 + t * 0.9;
    }
    const mg = new THREE.BufferGeometry(); mg.setAttribute('position', new THREE.BufferAttribute(pos, 3));
    const motes = new THREE.Points(mg, new THREE.PointsMaterial({ color: 0xffd9a4, size: 0.05, transparent: true, opacity: 0.45, depthWrite: false, blending: THREE.AdditiveBlending, sizeAttenuation: true, fog: false }));
    grp.add(motes);
    dynamic.add(grp);
    lobbyFX = { group: grp, beams, disc, motes, motesGeo: mg };
  }

  /* ================= 플레이어 · 그랩팩 ================= */
  function buildPlayerRig() {
    if (playerGroup) scene.remove(playerGroup);
    // 이전 손 제거
    if (fpH.L && fpH.L.parent) fpH.L.parent.remove(fpH.L);
    if (fpH.R && fpH.R.parent) fpH.R.parent.remove(fpH.R);
    playerGroup = new THREE.Group();
    scene.add(playerGroup);
    fpH.L = M.buildHand('blue');
    fpH.L.scale.setScalar(0.92);
    fpH.L.position.set(-0.33, -0.31, -0.4);
    fpH.L.rotation.set(0.16, -0.22, 0.12);
    camera.add(fpH.L);
    fpH.R = M.buildHand('red');
    fpH.R.scale.setScalar(0.92);
    fpH.R.position.set(0.33, -0.31, -0.4);
    fpH.R.rotation.set(0.16, 0.22, -0.12);
    camera.add(fpH.R);
    // 뷰모델 전용 보조광 — 1인칭 장갑 손이 어둠 속에서도 또렷하게 보이게 (월드에는 거의 영향 없는 범위)
    if (!GL.viewLight) {
      const vl = new THREE.PointLight(0xfff0dc, 0.9, 2.6, 1.4);
      vl.position.set(0.05, 0.35, 0.25);
      camera.add(vl);
      GL.viewLight = vl;
    }
    scene.add(camera);

    for (let i = 0; i < 2; i++) {
      const side = i === 0 ? 'L' : 'R';
      const wh = M.buildHand(side === 'L' ? 'blue' : 'red');
      wh.visible = false;
      dynamic.add(wh);
      worldH[side] = wh;
    }
    // 케이블
    ['L', 'R'].forEach((side) => {
      const geo = new THREE.BufferGeometry();
      geo.setAttribute('position', new THREE.BufferAttribute(new Float32Array(3 * 24), 3));
      const mat = new THREE.LineBasicMaterial({ color: side === 'L' ? 0x3b7fe8 : 0xe0424e, transparent: true, opacity: 0.9 });
      const line = new THREE.Line(geo, mat);
      line.frustumCulled = false;
      dynamic.add(line);
      const glowMat = new THREE.MeshBasicMaterial({ color: side === 'L' ? 0x6aa8ff : 0xff6a78, transparent: true, opacity: 0.35 });
      const tube = new THREE.Mesh(new THREE.BufferGeometry(), glowMat);
      tube.frustumCulled = false;
      dynamic.add(tube);
      cables[side] = { line, tube, geo, mat };
    });
  }

  function buildHuggy() {
    statueObj = M.buildHuggy({ statue: true, height: 8.4 });
    statueObj.position.set(48, 1.06, 44);
    statueObj.rotation.y = 0; // 로비 남쪽(명판 · 레드카펫)을 향해 정면으로 서서 손을 흔든다
    statueObj.userData.keep = true;
    statics.add(statueObj);
    huggyObj = M.buildHuggy({ statue: false, height: 6.2 });
    huggyObj.visible = false;
    // 추격 시 입에서 빛나는 붉은 기운
    const maw = new THREE.PointLight(0xff2a22, 0, 9, 2);
    maw.position.set(0, 4.55, 0.95);
    huggyObj.add(maw);
    huggyObj.userData.mawLight = maw;
    dynamic.add(huggyObj);
    GL.statueObj = statueObj;
    GL.huggyObj = huggyObj;
  }

  /* ================= 동료 ================= */
  const allyColors = [0x8a3a3a, 0x3a5a8a, 0x3a7a5a, 0x7a5a2a, 0x5a3a7a, 0x2a6a6a, 0x8a6a3a, 0x6a2a4a];
  const ALLY_TAG_COL = { '사망': '#8a8f96', '도망 중': '#ff5a5a', '숨는 중': '#d06a6a', '지원 중': '#b388ff', '수색 중': '#ffd24a', '이동 중': '#6ab8ff', '퓨즈 찾는 중': '#4fe0ff', '테이프 찾는 중': '#6cf0a0', '퓨즈 장전 중': '#ffb14a', '점검 중': '#7de08a' };
  function rr(ctx, x, y, w, h, r) {
    ctx.beginPath();
    ctx.moveTo(x + r, y); ctx.lineTo(x + w - r, y); ctx.quadraticCurveTo(x + w, y, x + w, y + r);
    ctx.lineTo(x + w, y + h - r); ctx.quadraticCurveTo(x + w, y + h, x + w - r, y + h);
    ctx.lineTo(x + r, y + h); ctx.quadraticCurveTo(x, y + h, x, y + h - r);
    ctx.lineTo(x, y + r); ctx.quadraticCurveTo(x, y, x + r, y); ctx.closePath();
  }
  // 머리 위 3D 빌보드(스프라이트): 이름 + 상태 태그 + 상황 말풍선
  function drawAllyTag(cv, a, tag, withBubble) {
    const c = cv.getContext('2d');
    const W0 = cv.width, H0 = cv.height;
    c.clearRect(0, 0, W0, H0);
    // 이름 + 상태 태그 띠
    rr(c, 6, 4, W0 - 12, 56, 18);
    c.fillStyle = 'rgba(8,10,16,0.80)'; c.fill();
    const col = ALLY_TAG_COL[tag] || '#ffd24a';
    c.lineWidth = 3; c.strokeStyle = col; c.globalAlpha = 0.85; c.stroke(); c.globalAlpha = 1;
    c.beginPath(); c.arc(34, 32, 11, 0, 6.2832); c.fillStyle = a.color || '#8a3a3a'; c.fill();
    c.lineWidth = 2; c.strokeStyle = 'rgba(255,255,255,0.7)'; c.stroke();
    c.font = 'bold 25px "Noto Sans KR","Malgun Gothic",Arial,sans-serif';
    c.textBaseline = 'middle'; c.textAlign = 'left';
    c.fillStyle = '#ffffff';
    c.fillText(a.name || '', 52, 33);
    const nameW = c.measureText(a.name || '').width;
    c.font = 'bold 22px "Noto Sans KR","Malgun Gothic",Arial,sans-serif';
    const tw = c.measureText(tag).width;
    const px = Math.min(W0 - tw - 22, 52 + nameW + 12);
    rr(c, px - 8, 15, tw + 16, 34, 10); c.fillStyle = col; c.fill();
    c.fillStyle = '#101216'; c.fillText(tag, px, 33);
    // 상황 말풍선
    if (withBubble !== false && a.bubble && a.bubbleT > 0) {
      const b = a.bubble;
      c.font = 'bold 25px "Noto Sans KR","Malgun Gothic",Arial,sans-serif';
      // 두 줄로 나누기
      let l1 = b, l2 = '';
      if (c.measureText(b).width > W0 - 44) {
        let cut = Math.ceil(b.length / 2);
        for (let k = cut; k <= b.length; k++) { if (c.measureText(b.slice(0, k)).width > W0 - 44) { cut = Math.max(1, k - 1); break; } }
        l1 = b.slice(0, cut); l2 = b.slice(cut);
      }
      const bh = l2 ? 100 : 62;
      const by = 68;
      rr(c, 6, by, W0 - 12, bh, 18); c.fillStyle = 'rgba(248,244,236,0.96)'; c.fill();
      c.strokeStyle = 'rgba(30,30,40,0.55)'; c.lineWidth = 2; c.stroke();
      // 꼬리
      c.beginPath(); c.moveTo(40, by + bh - 1); c.lineTo(30, by + bh + 16); c.lineTo(68, by + bh - 1); c.closePath(); c.fillStyle = 'rgba(248,244,236,0.96)'; c.fill();
      c.fillStyle = '#14161c'; c.textAlign = 'center';
      c.fillText(l1, W0 / 2, by + (l2 ? 31 : 33));
      if (l2) c.fillText(l2, W0 / 2, by + 69);
    }
  }
  function buildAlly(i) {
    const g = new THREE.Group();
    const uniform = new THREE.MeshStandardMaterial({ color: allyColors[i % allyColors.length], roughness: 0.85 });
    const skin = M.mat('allySkin', { color: 0xd8b090, rough: 0.8 });
    const body = new THREE.Mesh(new THREE.CapsuleGeometry(0.22, 0.62, 4, 8), uniform);
    body.position.y = 0.9;
    body.castShadow = true;
    g.add(body);
    const head = M.sph(0.19, skin, 0, 1.42, 0, 10);
    g.add(head);
    const helmet = new THREE.Mesh(new THREE.SphereGeometry(0.21, 10, 6, 0, 6.2832, 0, 1.2), M.mat('helmet', { color: 0xe8c945, rough: 0.4 }));
    helmet.position.y = 1.5;
    g.add(helmet);
    const legL = M.cyl(0.075, 0.07, 0.62, 6, uniform, -0.11, 0.34, 0);
    const legR = M.cyl(0.075, 0.07, 0.62, 6, uniform, 0.11, 0.34, 0);
    g.add(legL); g.add(legR);
    const armL = M.cyl(0.06, 0.055, 0.55, 6, uniform, -0.29, 1.0, 0);
    const armR = M.cyl(0.06, 0.055, 0.55, 6, uniform, 0.29, 1.0, 0);
    g.add(armL); g.add(armR);
    // 그랩팩
    const pack = M.box(0.28, 0.3, 0.16, M.mat('packBody', { color: 0x2a3038, rough: 0.7 }), 0, 1.05, -0.22);
    g.add(pack);
    // 헬멧 램프 + 손전등 빛줄기 (앞쪽 +Z로 뻗는 옅은 원뿔 — 어두운 복도에서 동료가 수색하는 게 보인다)
    const lamp = new THREE.Mesh(new THREE.SphereGeometry(0.055, 8, 6), new THREE.MeshBasicMaterial({ color: 0xfff2c0 }));
    lamp.position.set(0, 1.5, 0.17); g.add(lamp);
    const beamMat = new THREE.MeshBasicMaterial({ color: 0xffe6a8, transparent: true, opacity: 0.07, depthWrite: false, blending: THREE.AdditiveBlending, side: THREE.DoubleSide, fog: false });
    const beam = new THREE.Mesh(new THREE.CylinderGeometry(0.05, 0.95, 4.6, 12, 1, true), beamMat);
    beam.geometry.rotateX(-Math.PI / 2);  // 좁은 끝이 머리, 넓은 끝이 앞(+Z)
    beam.position.set(0, 1.42, 2.42);
    g.add(beam);
    // 머리 위 상태 태그 스프라이트 (항상 카메라를 바라보는 빌보드)
    const cv = document.createElement('canvas'); cv.width = 420; cv.height = 190;
    const tex = new THREE.CanvasTexture(cv);
    if (THREE.sRGBEncoding) tex.encoding = THREE.sRGBEncoding;
    tex.minFilter = THREE.LinearFilter; tex.magFilter = THREE.LinearFilter;
    const sm = new THREE.SpriteMaterial({ map: tex, transparent: true, depthWrite: false, depthTest: true });
    const sp = new THREE.Sprite(sm);
    sp.scale.set(2.1, 0.95, 1);
    sp.center.set(0.5, 0);
    dynamic.add(sp);
    g.userData = { body, head, legL, legR, armL, armR, walking: 0, lamp, beam, beamMat, tagSprite: sp, tagCanvas: cv, tagTex: tex, tagKey: '' };
    return g;
  }
  GL.syncAllies = function (list) {
    if (!dynamic) return;
    while (allyObjs.length < list.length) {
      const o = buildAlly(allyObjs.length);
      dynamic.add(o);
      allyObjs.push(o);
    }
    // 말풍선은 카메라에 가장 가까운 3명만 — 화면이 말풍선 벽으로 덮이지 않게
    const bubRank = {};
    if (camera) {
      const cand = [];
      for (let i = 0; i < list.length; i++) { const a = list[i]; if (a && a.bubble && a.bubbleT > 0) cand.push({ i: i, d: U.dist2(a.x, a.z, camera.position.x, camera.position.z) }); }
      cand.sort(function (p, q) { return p.d - q.d; });
      for (let k = 0; k < Math.min(3, cand.length); k++) bubRank[cand[k].i] = 1;
    }
    for (let i = 0; i < allyObjs.length; i++) {
      const o = allyObjs[i], a = list[i];
      if (!a) { o.visible = false; if (o.userData.tagSprite) o.userData.tagSprite.visible = false; continue; }
      o.visible = true;
      o.position.set(a.x, a.y || 0, a.z);
      o.rotation.y = a.yaw || 0;
      const spd = a.speed || 0;
      o.userData.walking += spd * 0.95;
      const w = o.userData.walking;
      const swing = Math.sin(w) * 0.5 * Math.min(1, spd);
      o.userData.legL.rotation.x = swing;
      o.userData.legR.rotation.x = -swing;
      o.userData.armL.rotation.x = -swing * 0.8;
      o.userData.armR.rotation.x = swing * 0.8;
      // 수색 스캔 중에는 팔을 조금 들어 손전등을 비추는 자세
      const raising = a.scanT > 0 ? 0.75 : 0;
      if (raising) { o.userData.armL.rotation.x = -1.05 + Math.sin(w * 0.5) * 0.06; o.userData.armR.rotation.x = -1.0 - Math.sin(w * 0.5) * 0.06; }
      const ud = o.userData;
      if (a.state === 'down') {
        o.rotation.z = 1.45;
        o.position.y = (a.y || 0) + 0.25;
        if (ud.beam) ud.beam.visible = false;
      } else {
        o.rotation.z = 0;
        if (ud.beam) { ud.beam.visible = true; ud.beamMat.opacity = 0.055 + 0.02 * Math.sin(time * 3.2 + i * 1.7); }
      }
      // 머리 위 태그·말풍선 스프라이트
      const spr = ud.tagSprite;
      if (spr) {
        const tag = PT.Game && PT.Game.allyTag ? PT.Game.allyTag(a) : (a.tag || '');
        const bubOn = (bubRank[i] && a.bubble && a.bubbleT > 0) ? 1 : 0;
        const key = a.name + '|' + tag + '|' + bubOn + '|' + (bubOn ? a.bubbleSeq : 0) + '|' + (bubOn ? a.bubble : '');
        if (key !== ud.tagKey) {
          ud.tagKey = key;
          drawAllyTag(ud.tagCanvas, a, tag, !!bubOn);
          ud.tagTex.needsUpdate = true;
        }
        const near = !camera || U.dist2(a.x, a.z, camera.position.x, camera.position.z) < 34;
        spr.visible = near;
        if (near) spr.position.set(a.x, (a.y || 0) + (a.state === 'down' ? -0.3 : 2.2), a.z);
      }
    }
  };

  /* ================= 업데이트 ================= */
  /* ================= 타이틀: 밤 안개의 폐쇄된 플레이타임 공장 외관 (CRT 보안 카메라 너머) ================= */
  const TITLE_X = 420, TITLE_Z = 10;
  let titleGroup = null, titleWins = [], titleSmoke = null, titleSmokeGeo = null, titleSignMat = null, titleMode = null;
  let titleLamps = [];
  function buildTitleScene() {
    if (titleGroup) { scene.remove(titleGroup); titleGroup = null; }
    titleWins = []; titleLamps = [];
    const g = new THREE.Group();
    const TX = TITLE_X, TZ = TITLE_Z;
    const brick = pbrMat('wall.brick', 9, 2.6, { roughness: 0.92, metalness: 0.02, env: 0.22, normalScale: 1.1 });
    const brick2 = pbrMat('prop.brick', 3, 2.2, { roughness: 0.92, metalness: 0.02, env: 0.2 });
    const dark = new THREE.MeshStandardMaterial({ color: 0x1b1614, roughness: 0.9, metalness: 0.08 });
    const boxM = (w, h, d, mat, x, y, z) => { const m = new THREE.Mesh(new THREE.BoxGeometry(w, h, d), mat); m.position.set(x, y, z); g.add(m); return m; };
    // 지면
    const ground = new THREE.Mesh(new THREE.PlaneGeometry(240, 170), pbrMat('floor.exterior', 20, 14, { color: 0x39413f, roughness: 0.88, metalness: 0.05, env: 0.3 }));
    ground.rotation.x = -Math.PI / 2; ground.position.set(TX, 0, TZ + 28); ground.receiveShadow = true; g.add(ground);
    // 안개 낀 앞길 (은은한 반사)
    const road = new THREE.Mesh(new THREE.PlaneGeometry(10, 52), new THREE.MeshStandardMaterial({ color: 0x14181a, roughness: 0.35, metalness: 0.25, envMapIntensity: 1.1 }));
    road.rotation.x = -Math.PI / 2; road.position.set(TX, 0.02, TZ + 28); g.add(road);
    // 본관 · 별관 · 보일러동
    boxM(56, 16, 24, brick, TX, 8, TZ);
    boxM(58, 1.4, 26, dark, TX, 16.7, TZ);
    boxM(20, 11, 18, brick, TX - 34, 5.5, TZ + 1);
    boxM(21, 0.9, 19, dark, TX - 34, 11.4, TZ + 1);
    boxM(16, 8.5, 16, brick, TX + 33, 4.25, TZ - 1);
    boxM(17, 0.8, 17, dark, TX + 33, 8.9, TZ - 1);
    // 굴뚝 2개 (줄무늬 밴드)
    [[-22, 24, 2.6], [19, 19, 2.1]].forEach((c) => {
      const ch = new THREE.Mesh(new THREE.CylinderGeometry(c[2] * 0.72, c[2], c[1], 16), brick2);
      ch.position.set(TX + c[0], c[1] / 2, TZ - 5); g.add(ch);
      for (let k = 0; k < 3; k++) {
        const band = new THREE.Mesh(new THREE.CylinderGeometry(c[2] * 0.83 + 0.05, c[2] * 0.9 + 0.05, 0.7, 16), new THREE.MeshStandardMaterial({ color: 0x2a2220, roughness: 0.8 }));
        band.position.set(TX + c[0], c[1] * (0.68 + k * 0.12), TZ - 5); g.add(band);
      }
      const rim = new THREE.Mesh(new THREE.CylinderGeometry(c[2] * 0.8, c[2] * 0.72, 0.5, 16), dark);
      rim.position.set(TX + c[0], c[1] + 0.2, TZ - 5); g.add(rim);
    });
    // 앞면 창문 그리드 — 대부분 어둡고, 몇몇만 깜빡이며 희미하게 켜진다
    const winDark = new THREE.MeshStandardMaterial({ color: 0x0a1016, roughness: 0.16, metalness: 0.45, emissive: 0x0c1420, emissiveIntensity: 0.35, envMapIntensity: 1.4 });
    const winLit = new THREE.MeshStandardMaterial({ color: 0xffd58a, roughness: 0.3, metalness: 0.1, emissive: 0xffb14a, emissiveIntensity: 0.9, envMapIntensity: 0.5 });
    const frame = new THREE.MeshStandardMaterial({ color: 0x14100e, roughness: 0.85 });
    for (let row = 0; row < 3; row++) {
      for (let col = 0; col < 9; col++) {
        const wx = TX - 24 + col * 6, wy = 5.2 + row * 3.9;
        const lit = (row === 1 && (col === 2 || col === 6)) || (row === 2 && col === 4) || (row === 0 && col === 7);
        const m = lit ? winLit.clone() : winDark;
        const w = new THREE.Mesh(new THREE.PlaneGeometry(3.0, 2.2), m);
        w.position.set(wx, wy, TZ + 12.06); g.add(w);
        // 창틀 십자
        const barH = new THREE.Mesh(new THREE.BoxGeometry(3.25, 0.14, 0.12), frame); barH.position.set(wx, wy, TZ + 12.1); g.add(barH);
        const barV = new THREE.Mesh(new THREE.BoxGeometry(0.14, 2.45, 0.12), frame); barV.position.set(wx, wy, TZ + 12.1); g.add(barV);
        const sill = new THREE.Mesh(new THREE.BoxGeometry(3.4, 0.18, 0.35), new THREE.MeshStandardMaterial({ color: 0x3a3632, roughness: 0.9 })); sill.position.set(wx, wy - 1.2, TZ + 12.15); g.add(sill);
        if (lit) titleWins.push({ m, phase: Math.random() * 9, base: 0.65 + Math.random() * 0.5, rate: 0.6 + Math.random() * 2.2 });
      }
    }
    // 옥상 간판 (낡은 Playtime Co.)
    {
      const c = Art.sign('PLAYTIME CO.', { w: 1024, h: 192, sub: 'TOY FACTORY · EST. 1930', bg: '#16284a', fg: '#ffd94a', size: 104 });
      const t = new THREE.CanvasTexture(c); if (THREE.sRGBEncoding) t.encoding = THREE.sRGBEncoding;
      titleSignMat = new THREE.MeshStandardMaterial({ map: t, roughness: 0.62, metalness: 0.15, emissive: 0x3a2a08, emissiveIntensity: 0.55, emissiveMap: t, envMapIntensity: 0.4 });
      const s = new THREE.Mesh(new THREE.PlaneGeometry(26, 4.6), titleSignMat);
      s.position.set(TX, 20.2, TZ + 12.25); g.add(s);
      boxM(27, 5.2, 0.4, dark, TX, 20.2, TZ + 11.98);
      // 지지대
      [-11, 11].forEach((dx) => boxM(0.3, 3.2, 0.3, dark, TX + dx, 17.4, TZ + 11.9));
      // 간판 조명
      const sl = new THREE.PointLight(0xffc878, 1.1, 26, 2); sl.position.set(TX, 19, TZ + 15); g.add(sl);
    }
    // 정문 · 담장 · 철조망 기둥
    {
      const gate = new THREE.MeshStandardMaterial({ color: 0x262b30, roughness: 0.6, metalness: 0.55, envMapIntensity: 0.9 });
      [-5.5, 5.5].forEach((dx) => {
        boxM(1.4, 6.2, 1.4, brick2, TX + dx, 3.1, TZ + 22);
        const cap = new THREE.Mesh(new THREE.SphereGeometry(0.7, 10, 8), gate); cap.position.set(TX + dx, 6.5, TZ + 22); g.add(cap);
      });
      boxM(12.2, 0.8, 1.0, gate, TX, 6.0, TZ + 22);
      // 철제 개찰문 기둥들
      for (let i = -4; i <= 4; i++) boxM(0.12, 2.6, 0.12, gate, TX + i * 1.25 + (i > 0 ? 4.5 : 0) + (i < 0 ? -4.5 : 0) + (i === 0 ? 0 : 0), 1.3, TZ + 23.5);
      // 담장 (좌우) + 펜스
      [-1, 1].forEach((s) => {
        boxM(26, 1.6, 0.7, brick2, TX + s * 22, 0.8, TZ + 22.4);
        for (let k = 0; k < 9; k++) {
          const px = TX + s * (10.5 + k * 2.9);
          const post = new THREE.Mesh(new THREE.CylinderGeometry(0.06, 0.06, 2.6, 6), gate); post.position.set(px, 2.9, TZ + 22.4); post.rotation.z = s * 0.1; g.add(post);
        }
        [3.4, 3.9].forEach((yy) => boxM(25, 0.06, 0.06, gate, TX + s * 22, yy, TZ + 22.4));
      });
      // 문 앞 작은 표지판
      const c = Art.sign('PLAYTIME CO.', { w: 512, h: 128, sub: 'EMPLOYEES ONLY', bg: '#3a1416', fg: '#f0d2a0', size: 60 });
      const t = new THREE.CanvasTexture(c); if (THREE.sRGBEncoding) t.encoding = THREE.sRGBEncoding;
      const pm = new THREE.Mesh(new THREE.PlaneGeometry(6.4, 1.6), new THREE.MeshStandardMaterial({ map: t, roughness: 0.7, metalness: 0.2 }));
      pm.position.set(TX, 4.4, TZ + 23.55); g.add(pm);
    }
    // 가로등 (하나 깜빡임) + 외벽 플러드 조명
    [[-18, 32, 1], [17, 30, 0]].forEach((l) => {
      const px = TX + l[0], pz = TZ + l[1];
      const pole = new THREE.Mesh(new THREE.CylinderGeometry(0.12, 0.16, 6.4, 8), new THREE.MeshStandardMaterial({ color: 0x22262a, roughness: 0.55, metalness: 0.6 }));
      pole.position.set(px, 3.2, pz); g.add(pole);
      const arm = boxM(1.8, 0.12, 0.12, new THREE.MeshStandardMaterial({ color: 0x22262a, metalness: 0.6, roughness: 0.5 }), px + 0.7, 6.35, pz);
      const bulb = new THREE.Mesh(new THREE.SphereGeometry(0.26, 10, 8), new THREE.MeshBasicMaterial({ color: 0xffd9a0 })); bulb.position.set(px + 1.5, 6.2, pz); g.add(bulb);
      const pl = new THREE.PointLight(0xffc070, 1.5, 26, 2); pl.position.set(px + 1.5, 6.0, pz); g.add(pl);
      const sp = new THREE.SpotLight(0xffd9a8, 1.8, 30, 0.6, 0.6, 1.2); sp.position.set(px + 1.5, 6.0, pz); sp.target.position.set(px + 1.5, 0, pz); g.add(sp); g.add(sp.target);
      titleLamps.push({ pl, sp, bulb: bulb.material, flick: l[2] === 1, base: 1.5 });
    });
    // 외벽을 훑는 차가운 플러드라이트 + 달빛
    const flood = new THREE.SpotLight(0xa8c2e8, 2.6, 90, 0.58, 0.7, 1.0);
    flood.position.set(TX - 30, 18, TZ + 38); flood.target.position.set(TX - 6, 8, TZ + 12); g.add(flood); g.add(flood.target);
    const flood2 = new THREE.SpotLight(0xd8b890, 1.8, 90, 0.5, 0.8, 1.0);
    flood2.position.set(TX + 34, 14, TZ + 34); flood2.target.position.set(TX + 6, 9, TZ + 12); g.add(flood2); g.add(flood2.target);
    const moon = new THREE.DirectionalLight(0x8fa6d8, 0.55); moon.position.set(TX - 40, 60, TZ - 40); g.add(moon);
    const moonBall = new THREE.Mesh(new THREE.SphereGeometry(5.5, 18, 12), new THREE.MeshBasicMaterial({ color: 0x9fb4d8, fog: false }));
    moonBall.position.set(TX - 78, 52, TZ - 74); g.add(moonBall);
    // 굴뚝 연기 (입자)
    const sn = 90, pos = new Float32Array(sn * 3);
    for (let i = 0; i < sn; i++) {
      pos[i * 3] = TX - 22 + (Math.random() - 0.5) * 8 + Math.random() * 6;
      pos[i * 3 + 1] = 24 + Math.random() * 24;
      pos[i * 3 + 2] = TZ - 5 + (Math.random() - 0.5) * 6;
    }
    titleSmokeGeo = new THREE.BufferGeometry();
    titleSmokeGeo.setAttribute('position', new THREE.BufferAttribute(pos, 3));
    titleSmoke = new THREE.Points(titleSmokeGeo, new THREE.PointsMaterial({ color: 0x4a5560, size: 3.4, transparent: true, opacity: 0.22, depthWrite: false, sizeAttenuation: true }));
    g.add(titleSmoke);
    // 지면 안개 띠 (반투명 평면)
    const mist = new THREE.Mesh(new THREE.PlaneGeometry(220, 70), new THREE.MeshBasicMaterial({ color: 0x6a7f99, transparent: true, opacity: 0.10, depthWrite: false, fog: false }));
    mist.position.set(TX, 2.2, TZ + 26); g.add(mist);
    titleGroup = g; titleGroup.visible = false;
    scene.add(titleGroup);
  }

  function updateTitleScene(dt) {
    if (!titleGroup) return;
    const t = time;
    if (!G_running) {}
    // 창문 불빛 깜빡임
    for (let i = 0; i < titleWins.length; i++) {
      const w = titleWins[i];
      let k = w.base + Math.sin(t * w.rate + w.phase) * 0.35;
      if (Math.sin(t * 7.3 + w.phase * 3) > 0.86) k *= 0.25;
      w.m.emissiveIntensity = Math.max(0.05, k);
    }
    // 가로등 깜빡임
    for (let i = 0; i < titleLamps.length; i++) {
      const l = titleLamps[i];
      let k = 1;
      if (l.flick) { k = Math.sin(t * 11 + i) * Math.sin(t * 3.7 + i * 2) > 0.1 ? 1 : 0.15 + Math.random() * 0.3; }
      l.pl.intensity = l.base * k * (l.flick ? 1 : 0.85);
      l.sp.intensity = 1.8 * k;
    }
    if (titleSignMat) titleSignMat.emissiveIntensity = 0.5 + (Math.sin(t * 9.1) > 0.7 ? 0.05 : 0.12) + Math.random() * 0.04;
    // 연기 상승
    if (titleSmokeGeo) {
      const arr = titleSmokeGeo.attributes.position.array;
      for (let i = 0; i < arr.length; i += 3) {
        arr[i + 1] += dt * (0.5 + (i % 7) * 0.06);
        arr[i] += dt * 0.32 + Math.sin(t + i) * 0.002;
        if (arr[i + 1] > 48) { arr[i + 1] = 24; arr[i] = TITLE_X - 22 + (Math.random() - 0.5) * 8; }
      }
      titleSmokeGeo.attributes.position.needsUpdate = true;
    }
  }
  let G_running = true;

  GL.update = function (G, dt) {
    if (!GL.ready) return;
    time += dt;
    const p = G.player;
    if (!G.running) {
      // 타이틀: 밤 안개 속 폐쇄된 플레이타임 공장 '외관'을 보안 카메라가 멀리서 비추고 있다
      G_running = false;
      if (!titleGroup) buildTitleScene();
      if (titleGroup) titleGroup.visible = true;
      const t = time;
      camera.position.set(TITLE_X + 1.6 + Math.sin(t * 0.11) * 1.4, 6.2 + Math.sin(t * 0.23) * 0.12, TITLE_Z + 48 + Math.cos(t * 0.09) * 1.2);
      camera.rotation.order = 'YXZ';
      camera.lookAt(TITLE_X + Math.sin(t * 0.06) * 1.2, 1.6 + Math.sin(t * 0.17) * 0.3, TITLE_Z + 3);
      camera.fov = 56; camera.updateProjectionMatrix(); fovCur = 56;
      if (beamGroup) beamGroup.visible = false;
      flashlight.visible = false;
      // 밤하늘 · 짙은 안개
      if (titleMode !== 'title') {
        titleMode = 'title';
        hemi.color.setRGB(0.36, 0.44, 0.62); hemi.intensity = 0.42;
        ambLight.color.setRGB(0.16, 0.2, 0.3); ambLight.intensity = 0.5;
        scene.fog.color.setRGB(0.035, 0.055, 0.09); scene.fog.density = 0.0085;
        renderer.setClearColor(0x060a12, 1);
        for (let i = 0; i < pool.length; i++) pool[i].intensity = 0;
      }
      updateTitleScene(dt);
    } else {
      G_running = true;
      if (titleGroup) titleGroup.visible = false;
      if (titleMode !== 'play') {
        titleMode = 'play';
        lastRoom = null;
        renderer.setClearColor(0x05070a, 1);
      }
    const crouch = p.crouch || 0;
    const eye = 1.68 - 0.62 * crouch + (p.py || 0) + (p.lift || 0);
    camera.position.set(p.x, eye + (p.bob || 0) + (p.shakeY || 0), p.z);
    camera.rotation.set(p.pitch || 0, p.yaw || 0, (p.roll || 0) + (p.shakeRoll || 0), 'YXZ');
    // 달리기 FOV 킥 (달리는 느낌)
    const runTarget = G.isRunning ? 82 : 74;
    fovCur = U.damp(fovCur, runTarget, 5, dt);
    if (Math.abs(camera.fov - fovCur) > 0.02) { camera.fov = fovCur; camera.updateProjectionMatrix(); }
    }

    // 손전등
    const fwd = new THREE.Vector3(0, 0, -1).applyEuler(camera.rotation);
    flashTarget.position.copy(camera.position).add(fwd.multiplyScalar(12));
    flashlight.position.copy(camera.position).add(new THREE.Vector3(0.12, -0.15, 0));
    const flOn = !!G.flashlightOn && G.running;
    flashlight.visible = flOn;
    const flick = 1 + Math.sin(time * 31) * 0.03 + ((G.danger || 0) > 0.4 ? Math.sin(time * 47) * 0.1 : 0);
    flashlight.intensity = 2.2 * flick;
    flashlight.distance = 26;
    flashlight.castShadow = shadowOn && quality === 'high';
    if (beamGroup) {
      beamGroup.visible = flOn;
      const op = 0.04 + 0.012 * Math.sin(time * 5);
      if (beamCone) beamCone.material.opacity = op * (1 - 0.5 * (G.danger || 0));
      if (beamCore) beamCore.material.opacity = op * 1.5;
    }

    // 방 조명 (타이틀 CCTV에서는 외관이므로 내부 램프는 끔)
    const focusX = G.running ? p.x : 48, focusZ = G.running ? p.z : 49;
    const room = W.roomAt(focusX, focusZ);
    if (G.running && room && room !== lastRoom) {
      lastRoom = room;
      const tint = room.tint || [1, 1, 1];
      const amb = room.amb == null ? 0.4 : room.amb;
      hemi.color.setRGB(tint[0] * 0.78, tint[1] * 0.8, tint[2] * 0.92);
      hemi.intensity = 0.02 + amb * 0.095;
      ambLight.color.setRGB(tint[0] * 0.36, tint[1] * 0.36, tint[2] * 0.42);
      ambLight.intensity = amb * 0.135;
      roomFog.setRGB(tint[0] * 0.03, tint[1] * 0.03, tint[2] * 0.045);
      scene.fog.color.copy(roomFog);
      scene.fog.density = room.open ? 0.013 : (room.id === 'lobby' ? 0.017 : 0.026);
    }
    // 가장 가까운 램프 6개
    const near = [];
    if (G.running) for (let i = 0; i < W.lamps.length; i++) {
      const l = W.lamps[i];
      const d = U.dist2(focusX, focusZ, l.x, l.z);
      if (d < (l.r || 10) + 6) near.push({ l, d });
    }
    near.sort((a, b) => a.d - b.d);
    for (let i = 0; i < pool.length; i++) {
      const li = pool[i];
      if (i < near.length) {
        const l = near[i].l;
        li.position.set(l.x, l.y, l.z);
        li.color.setRGB(l.c[0], l.c[1], l.c[2]);
        let inten = l.i * (1 - Math.pow(U.clamp(near[i].d / ((l.r || 10) + 6), 0, 1), 2)) * 2.8;
        inten = Math.min(inten, 2.2);
        if (l.room === 'lobby') inten *= 0.34; // 로비는 히어로 스포트라이트가 주인공 — 천장등은 은은하게만
        if (G.powerOut && l.room !== 'vent') inten *= 0.06;
        if (l.flick && !G.powerOut) {
          const n = Math.sin(time * 13 + l.x) * Math.sin(time * 7.3 + l.z);
          if (n > 0.55) inten *= 0.15 + Math.random() * 0.3;
          // 타이틀에서는 형광등이 더 불규칙하게 깜빡인다
          if (!G.running && n > 0.35) inten *= 0.2 + Math.random() * 0.4;
        }
        li.intensity = Math.max(0, inten);
        li.distance = (l.r || 10) * 1.55;
      } else li.intensity = 0;
    }
    // 전체 전원 차단 연출
    if (G.powerOut) {
      ambLight.intensity *= 0.25;
      hemi.intensity *= 0.35;
    }

    // 문
    W.doors.forEach((d) => {
      const g = doors[d.id];
      if (!g) return;
      const target = d.open ? 1 : 0;
      d.openT = U.damp(d.openT || 0, target, 4.5, dt);
      const panel = g.userData.panel;
      if (!panel) return;
      if (d.kind === 'shutter' || d.kind === 'rollup') {
        panel.position.y = g.userData.baseY + (g.userData.h) * d.openT;
      } else if (d.kind === 'vent') {
        panel.rotation.x = -1.5 * d.openT;
        panel.position.z = -0.9 * d.openT;
      } else {
        panel.position.x = g.userData.w * 0.95 * d.openT;
      }
    });

    // 프롭 애니메이션
    if (dynamic.userData.train) dynamic.userData.train.userData.animate(time);
    if (dynamic.userData.crateAbove) {
      const c = dynamic.userData.crateAbove;
      if (G.crateState === 'falling') {
        const t = U.clamp((G.t - G.crateFallT) / 1.1, 0, 1);
        c.position.y = -4.0 * U.ease.inCubic(t);
        c.rotation.z = t * 0.5;
      }
    }
    if (dynamic.userData.poppyObj) {
      const d = dynamic.userData.poppyObj;
      d.rotation.y = -Math.PI / 2 + Math.sin(time * 0.4) * 0.04;
      if (G.poppyAwake) {
        const t = U.clamp((G.t - G.poppyAwakeT) / 1.2, 0, 1);
        d.position.y = 0.95 + t * 0.2;
        d.rotation.y = -Math.PI / 2 + t * 0.4;
      }
    }
    if (dynamic.userData.caseObj) {
      const c = dynamic.userData.caseObj;
      const t = c.userData.openT || 0;
      if (c.userData.glass) {
        c.userData.glass.position.x = -1.4 * t;
        c.userData.glass.rotation.z = -0.25 * t;
      }
    }
    props.forEach((o) => {
      const u = o.userData;
      if (o.userData.propRef && o.userData.propRef.t === 'leverBank') {
        for (let i = 0; i < 3; i++) {
          const lv = o.userData['lever' + i];
          if (!lv) continue;
          const pulled = G.levers && G.levers[i];
          lv.rotation.x = U.damp(lv.rotation.x, pulled ? 0.75 : -0.6, 6, dt);
        }
      }
      if (o.userData.propRef && o.userData.propRef.t === 'crane') {
        if (o.userData.hook) {
          o.userData.hook.position.y = G.redHandReady ? 1.2 + Math.sin(time) * 0.1 : 1.9;
        }
      }
      if (o.userData.propRef && o.userData.propRef.t === 'ventFan' && o.userData.fan) {
        o.userData.fan.rotation.z = time * (G.powerOut ? 0.4 : 3.2);
      }
      if (o.userData.propRef && o.userData.propRef.t === 'scannerGate' && o.userData.scanLine) {
        o.userData.scanLine.position.y = 1.2 + Math.sin(time * 2) * 0.8;
      }
      // 파란 손 스캐너 패널 — 대기(파랑) → 스캔 중(깜빡임 + 진행 바 + 상태등) → 완료(초록불)
      if (o.userData.propRef && o.userData.propRef.t === 'sensorPanel' && o.userData.sensor) {
        const sd = o.userData.sensor;
        const node = o.userData.propRef.node ? W.node(o.userData.propRef.node) : null;
        let prog = 0, active = false;
        if (node) {
          const side = node.hand === 'R' ? 'R' : 'L';
          const hd = G.hands && G.hands[side];
          if (hd && hd.state === 'attached' && hd.node === node) { active = true; prog = U.clamp((hd.holdT || 0) / (node.hold || 1), 0, 1); }
          else if (node.used) prog = 1;
        }
        const done = prog >= 1;
        if (!sd._cB) sd._cB = new THREE.Color(sd.glowCol);
        if (!sd._cG) sd._cG = new THREE.Color(0x2ee884);
        if (!sd._cTmp) sd._cTmp = new THREE.Color();
        const c = sd._cTmp.copy(sd._cB).lerp(sd._cG, done ? 1 : Math.min(0.7, prog * 0.7));
        const pulse = active ? (0.6 + 0.4 * Math.sin(time * 20)) : (0.76 + 0.24 * Math.sin(time * 3 + o.position.x));
        sd.screenMat.emissive.copy(c);
        sd.handMat.emissive.copy(c);
        sd.screenMat.emissiveIntensity = done ? 1.2 : (active ? 2.1 * pulse : 0.85);
        sd.handMat.emissiveIntensity = done ? 2.0 : (active ? 2.4 * pulse + 0.1 : 1.25);
        for (let k = 0; k < sd.leds.length; k++) {
          const lm = sd.leds[k].material;
          lm.emissive.copy(c);
          lm.emissiveIntensity = done ? 2.2 : (active ? (k <= Math.floor(prog * 3 - 0.001) ? 2.2 : 0.25) : 0.35);
        }
        sd.bar.visible = prog > 0.01;
        if (sd.bar.visible) {
          sd.bar.scale.x = Math.max(0.03, prog);
          sd.bar.position.x = -0.28 * (1 - prog);
          sd.barMat.emissive.copy(c);
        }
      }
      if (o.userData.animate) o.userData.animate(time);
    });

    // 아이템 (테이프 · 퓨즈 · 그랩팩 · 장난감)
    for (const id in nodeObjs) {
      const o = nodeObjs[id];
      const n = o.userData.nodeRef;
      const hide = n.taken || n.hidden || (n.kind === 'toy' && !G.toyMade);
      o.visible = !hide;
      if (!hide) {
        o.rotation.y = (n.rot || 0) + Math.sin(time * 1.2 + n.x) * 0.15;
        o.position.y = o.userData.baseY + Math.sin(time * 1.6 + n.z) * 0.02;
      }
    }

    // 동료
    GL.syncAllies(G.allies || []);

    // 허기
    if (huggyObj) {
      const h = G.huggy;
      if (h && h.active) {
        huggyObj.visible = true;
        huggyObj.position.set(h.x, h.y || 0, h.z);
        huggyObj.rotation.y = h.yaw || 0;
        // 천장이 낮은 곳(환기구·복도)에서는 몸을 숙여 기어오도록
        const ceil = (W && W.ceilAt) ? W.ceilAt(h.x, h.z) : 4;
        const fit = U.clamp((ceil - 0.3) / 6.2, 0.32, 1);
        huggyObj.scale.setScalar(fit);
        huggyObj.userData.anim(dt, h.speed || 0, h.mode === 'idle' ? 'idle' : 'walk');
        if (h.mode === 'chase') huggyObj.userData.anim(dt, 2.4, 'chase');
        if (h.mode !== 'chase') huggyObj.userData.setRage(false);
        if (fit < 0.98) {
          const ud = huggyObj.userData;
          ud.torso.rotation.x = 0.34 * (1 - fit) + 0.08;
          ud.head.rotation.x = 0.18 - 0.32 * (1 - fit);
          ud.arms.forEach((a) => {
            a.shoulder.rotation.x = -0.9 * (1 - fit);
            a.elbow.rotation.x = -1.2 * (1 - fit);
          });
        }
      } else huggyObj.visible = false;
    }
    if (statueObj) {
      statueObj.visible = !G.statueGone;
      const sud = statueObj.userData;
      if (sud.keyObj) {
        const kn = (W && W.node) ? W.node('huggyKey') : null;
        const taken = !!(G.yellowKey || (kn && kn.taken));
        sud.keyObj.visible = !taken;
        // 열쇠를 낚아채면 동상의 왼손이 축 늘어진다
        if (sud.arms && sud.arms[1]) {
          const armL = sud.arms[1];
          armL.shoulder.rotation.z = U.damp(armL.shoulder.rotation.z, taken ? 0.27 : 0.175, 3.2, dt || 0.016);
        }
      }
    }
    // 로비 히어로 스포트라이트 (동상 · 레드카펫) — 전원 · 동상 상태에 따라
    if (GL.lobbyHero) {
      const h = GL.lobbyHero;
      const live = G.running ? 1 : 0;
      const flick = 1 + Math.sin(time * 7.1) * 0.02 + Math.sin(time * 1.9) * 0.012;
      const k = G.powerOut ? 0.2 : 1;
      h.key.intensity = live * k * flick * (G.statueGone ? (G.powered ? 5 : 2.5) : (G.powered ? 20 : 13));
      h.rim.intensity = live * k * flick * (G.statueGone ? 1.5 : 4.5);
      h.carpet.intensity = live * k * flick * (G.powered ? 15 : 10);
      h.carpet2.intensity = live * k * flick * (G.powered ? 9 : 6);
      h.fill.intensity = live * flick * (G.powerOut ? 0.6 : 2.4);
      h.bounce.intensity = live * flick * (G.powerOut ? 0.2 : 2.0);
      // 동상이 사라진 뒤에는 그림자만 남지 않게
      h.key.castShadow = shadowOn || quality !== 'low';
    }
    // 원작 로비: 전원 복구 후 켜지는 스포트라이트
    if (GL.statueSpots) {
      const on = !!G.running && !!G.powered && !G.statueGone;
      const flick = on ? (0.9 + Math.sin(time * 9) * 0.04) : 0;
      GL.statueSpots.forEach((sp, i) => { sp.intensity = on ? 20 * flick : 0; });
    }
    // 로비 빔 · 먼지 연출
    if (lobbyFX) {
      const live = G.running ? 1 : 0;
      const fk = G.powerOut ? 0.22 : (G.statueGone ? 0.5 : 1) * (G.powered ? 1.0 : 0.86) * live;
      for (let i = 0; i < lobbyFX.beams.length; i++) {
        const bm = lobbyFX.beams[i];
        bm.material.opacity = bm.userData.baseOp * fk * (0.92 + Math.sin(time * 4.2 + bm.userData.ph) * 0.07);
      }
      if (lobbyFX.disc) lobbyFX.disc.material.opacity = 0.2 * fk;
      if (lobbyFX.motes) {
        lobbyFX.motes.rotation.y = time * 0.04;
        lobbyFX.motes.material.opacity = 0.38 * fk + Math.sin(time * 1.3) * 0.06;
        const arr = lobbyFX.motesGeo.attributes.position.array;
        for (let i = 0; i < arr.length; i += 3) {
          arr[i + 1] += Math.sin(time * 0.6 + i) * 0.0012;
          arr[i] += Math.cos(time * 0.5 + i * 1.3) * 0.0008;
        }
        lobbyFX.motesGeo.attributes.position.needsUpdate = true;
      }
    }
    if (huggyObj && huggyObj.userData.mawLight) {
      const raging = huggyObj.visible && G.huggy && G.huggy.mode === 'chase';
      huggyObj.userData.mawLight.intensity = raging ? 1.6 : 0;
    }

    // 플레이어 손
    updateHands(G, dt);

    // 먼지 · 포자
    if (dust) {
      dust.position.x = p.x - 20;
      dust.position.z = p.z - 20;
      dust.material.opacity = 0.24 + Math.sin(time) * 0.04;
    }
    if (spores) {
      spores.position.set(p.x, (p.py || 0), p.z);
      spores.rotation.y = p.yaw || 0;
      spores.material.opacity = U.clamp((flOn ? 0.62 : 0.28) + Math.sin(time * 1.7) * 0.1, 0.05, 0.9);
      const arr = sporesGeo.attributes.position.array;
      const cnt = arr.length / 3;
      for (let i = 0; i < 24; i++) {
        const k = ((Math.floor(time * 9) + i * 13) % cnt) * 3;
        arr[k] += Math.sin(time * 2 + i) * 0.002;
        arr[k + 1] += Math.cos(time * 1.4 + i) * 0.0015;
      }
      sporesGeo.attributes.position.needsUpdate = true;
    }

    // 자동 화질
    if (quality === 'auto') {
      frameAvg = frameAvg * 0.94 + (dt * 1000) * 0.06;
      adaptT += dt;
      if (adaptT > 2.5) {
        adaptT = 0;
        if (frameAvg > 34 && pixelRatio > 0.7) { pixelRatio = Math.max(0.65, pixelRatio - 0.15); renderer.setPixelRatio(pixelRatio); GL.resize(); }
        else if (frameAvg < 19 && pixelRatio < Math.min(window.devicePixelRatio || 1, 1.6)) { pixelRatio = Math.min(Math.min(window.devicePixelRatio || 1, 1.6), pixelRatio + 0.1); renderer.setPixelRatio(pixelRatio); GL.resize(); }
      }
    }
    renderer.render(scene, camera);
  };

  function updateHands(G, dt) {
    // FP 손 흔들림 · 반동 · 케이블 릴 회전 · 발광 코어 맥박
    const p = G.player;
    const bob = p.bob || 0;
    const spd = p.speed || 0;
    const t = time;
    const runK = Math.min(1, spd * 0.9);
    fpH.L.visible = G.hasBlue;
    fpH.R.visible = G.hasRed;
    ['L', 'R'].forEach((side) => {
      const h = fpH[side]; if (!h) return;
      const st = G.hands[side];
      const sgn = side === 'L' ? -1 : 1;
      const rec = Math.min(1, st.animT || 0);
      const firing = (st.state === 'fly' || st.state === 'attached' || st.state === 'pull' || st.state === 'retract') ? 1 : 0;
      const ph = side === 'L' ? 0 : 1.3;
      const swayx = Math.sin(t * 7.4 + ph) * 0.013 * runK;
      const jog = Math.sin(t * 14.8 + ph) * 0.012 * runK;
      h.position.set(
        sgn * 0.33 + swayx + sgn * firing * 0.02,
        -0.31 + bob * 0.55 + Math.sin(t * 1.7 + ph) * 0.007 + jog + rec * 0.05 - firing * 0.035,
        -0.4 + rec * 0.1 - firing * 0.07
      );
      h.rotation.x = 0.16 + rec * 0.34 + firing * 0.12 + Math.sin(t * 7.4 + ph) * 0.02 * runK;
      h.rotation.y = sgn * 0.22 + firing * sgn * 0.12;
      h.rotation.z = -sgn * 0.12;
      const hp = h.userData.handParts;
      if (hp) {
        hp.coil.rotation.y += dt * (firing ? 22 : (1.2 + runK * 2.5));
        const cs = 1 + firing * (0.08 + 0.06 * Math.sin(t * 32 + ph));
        hp.coil.scale.setScalar(cs);
        hp.glowMat.emissiveIntensity = firing ? (2.6 + Math.sin(t * 42 + ph) * 0.7) : (1.35 + Math.sin(t * 2.1 + ph) * 0.22);
      }
    });
    // 이번 프레임 카메라·FP 손의 월드 행렬을 갱신 → 손목(케이블 소켓)의 실제 월드 좌표를 발사 기준점으로 쓴다
    camera.updateMatrixWorld(true);

    ['L', 'R'].forEach((side) => {
      const st = G.hands[side];
      const wh = worldH[side], cab = cables[side];
      // 발사 시작점 = 1인칭 그랩팩(파란 왼손 / 빨간 오른손)의 손목 케이블 소켓 위치.
      const anchor = (fpH[side] && fpH[side].userData.handParts) ? fpH[side].userData.handParts.socket.clone() : new THREE.Vector3(0, -0.2, 0.06);
      fpH[side].localToWorld(anchor);
      let target = null;
      let handPos = null;
      if (st.state === 'fly' || st.state === 'attached' || st.state === 'retract' || st.state === 'pull') {
        target = new THREE.Vector3(st.wx, st.wy, st.wz);
        // fly: 손목에서 목표까지 손이 곧게 날아간다 · retract: 도로 감겨 들어온다
        let k = 1;
        if (st.state === 'fly') k = U.clamp((st.t || 0) / (st.dur || 0.16), 0, 1);
        else if (st.state === 'retract') k = 1 - U.clamp((st.t || 0) / (st.dur || 0.18), 0, 1);
        handPos = new THREE.Vector3().lerpVectors(anchor, target, k);
        wh.visible = true;
        wh.position.copy(handPos);
        wh.lookAt(anchor);  // 모델의 손가락이 -Z → +Z(소켓)가 손목 쪽을 향하도록
      } else {
        wh.visible = false;
      }
      if (handPos) {
        // 케이블 곡선 — 시작점은 항상 그랩팩 손목(anchor), 끝점은 지금 날아가는/붙은 손
        const dist = anchor.distanceTo(handPos);
        const mid = anchor.clone().lerp(handPos, 0.5);
        const sag = U.clamp(0.09 + dist * 0.035, 0.06, 0.6);
        mid.y -= sag;
        const curve = new THREE.QuadraticBezierCurve3(anchor, mid, handPos);
        const pts = curve.getPoints(14);
        const pos = cab.geo.attributes.position;
        for (let i = 0; i < 24; i++) {
          const v = pts[Math.min(pts.length - 1, Math.floor(i / 2))];
          pos.setXYZ(i, v.x, v.y, v.z);
        }
        pos.needsUpdate = true;
        cab.geo.computeBoundingSphere();
        cab.line.visible = true;
        cab.mat.opacity = st.state === 'attached' ? 0.95 : 0.8;
        // 굵은 발광 튜브
        const tubeGeo = new THREE.TubeGeometry(curve, 12, st.state === 'attached' ? 0.03 : 0.022, 4, false);
        cab.tube.geometry.dispose();
        cab.tube.geometry = tubeGeo;
        cab.tube.visible = true;
      } else {
        cab.line.visible = false;
        cab.tube.visible = false;
      }
    });
  }

  GL.applyCaseOpen = function (t) {
    const c = dynamic.userData.caseObj;
    if (c) c.userData.openT = t;
  };
})();
