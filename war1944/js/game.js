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
  const HILL_H = 5.2;                 // 사수 진지 언덕 높이 (y)
  const HILL_R0 = 4.6, HILL_R1 = 12.2; // 언덕 평탄 정상 반지름 / 경사면 끝 반지름
  const R_LINE = 25.6;                // 모래주머니 라인 반지름
  const R_ATTACK = 26.1;              // 공격 개시 반경
  const R_WIRE_A = 29.2, R_WIRE_B = 32.4;
  const SPAWN_R0 = 195, SPAWN_R1 = 230;   // v4.1: 지평선 쪽으로 대폭 후퇴(기존 140~170 → 195~230m)
  const FINAL_WAVE = 8;
  const AMMO_MAX = 250;
  // v4.2: 핵 낙하 완화 — 투하→착탄 낙하 2.6초 → 4.9초(약 1.88배 느리고 묵직), 버섯구름 여운 9.2 → 9.6초
  const NUKE_T_DROP = 1.5, NUKE_FALL = 4.9, NUKE_T_BLAST = NUKE_T_DROP + NUKE_FALL, NUKE_T_END = NUKE_T_BLAST + 9.6;
  const NUKE_OLD_FALL = 2.6;
  // v4: 중기관총 관통(일렬 종대 관통) — 한 발이 최대 3명까지 꿰뚫는다(창병은 관통되는 세 명 모두 한 발에 쓰러짐)
  const MG_DMG = 38, MG_RATE = 9.5, MG_PIERCE = 3;
  const MG_FALLOFF = [1, 0.9, 0.8];
  // v4.2: 화기 3종 — M1919A4(기본) · MG 42(히틀러의 전기톱) · M2 .50 브라우닝(대구경)
  // 과열 완화: 열 상승을 기존(1.55/발 · 14.7/s)의 30~50% 수준으로 낮춰 연속 사격 M1919 ≈14.8초 · MG 42 ≈12.8초 · M2 ≈17.9초,
  // 냉각은 2~2.6배 빠르게(55~60/s · 과열 시 46~50/s) 하고 과열 복구선도 20% 수준으로 낮춰 짧은 쉼이면 바로 식는다.
  const WEAPON_ORDER = ['m1919', 'mg42', 'm2'];
  const WEAPONS = {
    m1919: {
      id: 'm1919', key: 1, name: 'M1919', full: 'M1919A4 중기관총', tag: '기본 · 안정 밸런스',
      dmg: MG_DMG, rate: MG_RATE, pierce: MG_PIERCE, falloff: MG_FALLOFF,
      ammoMax: AMMO_MAX, reloadT: 1.5, heatPerShot: 0.71, coolRate: 55, overheatCoolRate: 46, resumeHeat: 20,
      audio: 'shot', tracerSpeed: 330, tracerLen: 12, tracerThick: 0.085,
      flashS0: [0.65, 1.0], flashS1: [0.85, 1.25], flashDur: 0.055,
      recoilP: 0.0012, recoilPY: 0.0012, recoilY: 0.0034, kick: 1, swapT: 0.4
    },
    mg42: {
      id: 'mg42', key: 2, name: 'MG 42', full: 'MG 42 기관총', tag: '전기톱 · 초고속 연사',
      dmg: 32, rate: 20, pierce: 4, falloff: [1, 0.9, 0.8, 0.7],
      ammoMax: 380, reloadT: 1.9, heatPerShot: 0.39, coolRate: 60, overheatCoolRate: 50, resumeHeat: 20,
      audio: 'mg42Fire', tracerSpeed: 380, tracerLen: 17, tracerThick: 0.075,
      flashS0: [0.85, 1.25], flashS1: [1.1, 1.65], flashDur: 0.05,
      recoilP: 0.0011, recoilPY: 0.0018, recoilY: 0.0048, kick: 0.9, swapT: 0.4
    },
    m2: {
      id: 'm2', key: 3, name: 'M2 .50', full: 'M2 .50 브라우닝', tag: '대구경 · 6명 관통',
      dmg: 420, rate: 8, pierce: 6, falloff: [1, 0.94, 0.88, 0.82, 0.76, 0.7],
      ammoMax: 180, reloadT: 2.3, heatPerShot: 0.70, coolRate: 54, overheatCoolRate: 48, resumeHeat: 18,
      audio: 'm2Fire', tracerSpeed: 400, tracerLen: 19, tracerThick: 0.14,
      flashS0: [1.25, 1.7], flashS1: [1.7, 2.4], flashDur: 0.08,
      recoilP: 0.0038, recoilPY: 0.0016, recoilY: 0.0072, kick: 1.9, swapT: 0.45
    }
  };
  // v4 밸런스: 최대 아군 상한 — 보병 18명(시작 6명) · 전차 2대(시작 0대)
  const MAX_INFANTRY = 18, MAX_TANKS = 2;
  // v4.1: 융단폭격 띠(직사각형) 범위 상수 — 원-드래그로 방향·길이(25~130m), 폭은 큰 버튼 3개(14/26/40m)만
  const CARPET_LEN_MIN = 25, CARPET_LEN_MAX = 130, CARPET_LEN_DEF = 75;
  const CARPET_WID_MIN = 14, CARPET_WID_MAX = 40, CARPET_WID_DEF = 26;
  const CARPET_WID_PRESETS = [14, 26, 40];
  const CARPET_BOMBS = 36;
  // v4: 초밀집 방진 대형(12열×12열 블록 = 144명, 격자 1.25m×1.3m + 소량 지터)
  // 블록은 각도가 아니라 '미터 단위 옆 오프셋'으로 나란히 서서(r이 줄어도 간격 유지) 달리는 내내 대형이 유지된다.
  // 열을 정렬해 두어 중기관총 관통이 뒤 열까지 꿰뚫는다.
  const FORM_COLS = 12, FORM_ROWS = 12, FORM_BLK = FORM_COLS * FORM_ROWS;
  const FORM_SX = 1.25, FORM_SR = 1.3, FORM_BASE_R = 195;   // v4.1: 방진 첫 열 195m, 뒤 열은 ~235m까지
  const FORM_BLK_W = FORM_COLS * FORM_SX;               // 블록 실폭 15m
  const FORM_LANE_STEP = FORM_BLK_W + 0.55;            // 블록 간 간격 ≈16.1m
  const FORM_LANES = [0, -1, 1, -2, 2, -3, 3, -4, 4].map(function (k) { return k * FORM_LANE_STEP; });  // 옆 오프셋(m), 중앙→양쪽
  // v4: 함포 사격(전함 16인치 일제사격)
  const NAVAL_SHELLS = 6, NAVAL_KILL_R = 16.5, NAVAL_HURT_R = 26, NAVAL_CD = 10;
  // v3/v4: 자동사격 · AI 자동 플레이 — v4: 초고속 스냅 조준(2.5~3배) · 과열 정지선 94% → 52% 냉각
  // v4.2: 자동사격 · AI 과열 컷선 상향(94/52 → 97/60) — 오래 쓸어버린 뒤 짧게 식힌다
  const AUTO_HEAT_CAP = 97, AUTO_HEAT_RESUME = 60;
  const AI_TURN_Y = 7.2, AI_TURN_P = 5.4, AF_TURN_Y = 8.8, AF_TURN_P = 6.6;

  // 조준경 배율 단계 (1× → 2.5× → 4×)
  const ZOOM_STEPS = [1, 2.5, 4];

  const SUPS = {
    art: { cost: 90, name: '포격' },
    tank: { cost: 140, name: '전차' },
    carpet: { cost: 220, name: '융단폭격' },
    nuke: { cost: 0, name: '핵폭격' },
    naval: { cost: 180, name: '함포 사격', cd: NAVAL_CD }
  };
  // RTS 분대 증원(생산)
  const BUILDS = {
    rifle: { cost: 80, name: '소총수 분대', n: 6, label: '소총' },
    mg: { cost: 110, name: '기관총조', n: 2, label: '기관' },
    mortar: { cost: 130, name: '박격포조', n: 2, label: '박격' },
    tank: { cost: 140, name: '전차 T-34', n: 1, label: '전차' }
  };
  // 아군 병과 (v4 밸런스: 연사·데미지 ≈ 50% 수준 — 엄호·보조 전력, 플레이어 MG·지원화력이 캐리)
  // v4.2: 아군 화력 +25~35% 상향 — 소총수 8→10.5(+31%) · 중기관총 6.5→8.5(+31%) · 박격포 34→44(+29%, 탄착 42→55/+31%) · T-34 75→98(+31%)
  const MORTAR_DMG = 55, TANK_DMG = 98;
  const ALLY_TYPES = {
    rifle: { cap: 54, hp: 100, sp: 4.2, rad: 0.44, hitH: 1.9, range: 58, rate: 0.72, dmg: 10.5, acc: 0.6, glyph: 'R', col: '#6fd0ff' },
    mg: { cap: 18, hp: 150, sp: 3.0, rad: 0.52, hitH: 1.8, range: 82, rate: 3.8, dmg: 8.5, acc: 0.72, glyph: 'MG', col: '#ffb04a' },
    mortar: { cap: 14, hp: 95, sp: 2.6, rad: 0.56, hitH: 1.6, range: 150, minR: 26, rate: 0.16, dmg: 44, acc: 0.9, glyph: 'M', col: '#d59bff' }
  };
  const ALLY_KEYS = ['rifle', 'mg', 'mortar'];

  // 지형 고도: 진지 중심의 완만한 언덕 (r >= HILL_R1 → 0, r <= HILL_R0 → HILL_H)
  function groundH(x, z) {
    const dx = x - CX, dz = z - CZ;
    const r = Math.sqrt(dx * dx + dz * dz);
    if (r >= HILL_R1) return 0;
    if (r <= HILL_R0) return HILL_H;
    const t = (HILL_R1 - r) / (HILL_R1 - HILL_R0);
    return HILL_H * t * t * (3 - 2 * t);
  }

  const TYPES = {
    // v4.1: 진격 속도 하향 — 사용자 피드백 "애들 속도가 너무 빨라 진격 속도가"
    // 보병 2.35~2.55m/s(힘찬 전열 구보), 기병 4.45m/s — 물량 3배는 그대로, 속도만 정확히 낮췄다
    spear: { cap: 820, hp: 30, sp: 2.55, rad: 0.55, cy: 1.0, sc: 1.0, hitH: 1.95, pts: 3, gauge: 0.12, dmg: 0.28, wob: 0.0008 },
    shield: { cap: 720, hp: 62, sp: 2.35, rad: 0.68, cy: 1.0, sc: 1.0, hitH: 1.95, pts: 4, gauge: 0.18, dmg: 0.36, wob: 0.0008 },
    cav: { cap: 700, hp: 52, sp: 4.45, rad: 1.05, cy: 1.65, sc: 1.0, hitH: 3.0, pts: 5, gauge: 0.24, dmg: 0.42, wob: 0.0035 },
    banner: { cap: 220, hp: 42, sp: 2.45, rad: 0.62, cy: 1.2, sc: 1.0, hitH: 2.0, pts: 8, gauge: 0.35, dmg: 0.16, wob: 0.0008 },
    general: { cap: 30, hp: 800, sp: 2.40, rad: 1.7, cy: 1.5, sc: 1.85, hitH: 1.95, pts: 120, gauge: 5.0, dmg: 2.4, wob: 0.0 }
  };
  const TYPE_KEYS = ['spear', 'shield', 'cav', 'banner', 'general'];

  // v4.1: 웨이브 물량·스폰 템포는 v4 그대로, 속도 배율만 1.00~1.05로 완만하게 묶는다
  const WAVES = [
    { n: 300, rate: 28, sp: 1.00, mix: { spear: 1.0 }, gen: 0, label: '선봉 창병 부대' },
    { n: 420, rate: 32, sp: 1.005, mix: { spear: 0.66, shield: 0.29, banner: 0.05 }, gen: 0, label: '방패병 출현' },
    { n: 540, rate: 36, sp: 1.01, mix: { spear: 0.50, shield: 0.28, cav: 0.18, banner: 0.04 }, gen: 1, label: '기병 돌격' },
    { n: 660, rate: 40, sp: 1.02, mix: { spear: 0.44, shield: 0.30, cav: 0.20, banner: 0.06 }, gen: 1, label: '전선 압박' },
    { n: 800, rate: 46, sp: 1.025, mix: { spear: 0.40, shield: 0.30, cav: 0.24, banner: 0.06 }, gen: 2, label: '대군 총공세' },
    { n: 950, rate: 54, sp: 1.03, mix: { spear: 0.36, shield: 0.30, cav: 0.28, banner: 0.06 }, gen: 2, label: '피의 파도' },
    { n: 1100, rate: 62, sp: 1.04, mix: { spear: 0.34, shield: 0.28, cav: 0.31, banner: 0.07 }, gen: 3, label: '최후의 공세' },
    { n: 1300, rate: 72, sp: 1.05, mix: { spear: 0.32, shield: 0.28, cav: 0.32, banner: 0.08 }, gen: 4, label: '통곡의 전선 — 최종 결전' }
  ];
  function waveDef(n) {
    if (n <= FINAL_WAVE) {
      const w = WAVES[n - 1];
      return { n: w.n, rate: w.rate, sp: w.sp, mix: w.mix, gen: w.gen, label: w.label, final: n === FINAL_WAVE, hpMul: 1 + (n - 1) * 0.03 };
    }
    const k = n - FINAL_WAVE;
    return { n: 1300 + k * 180, rate: 72 + k * 6, sp: 1.05, mix: { spear: 0.30, shield: 0.27, cav: 0.34, banner: 0.09 }, gen: 4 + k, label: '무한 전선 ' + n + '차', final: false, hpMul: 1.21 + k * 0.06 };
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

  // WebGL 컨텍스트 손실·복구 대응: 복구 후 모든 텍스처를 재업로드한다
  // (없으면 하늘·대지·언덕 같은 CanvasTexture 머티리얼이 검게 남는다)
  canvas.addEventListener('webglcontextlost', function (e) {
    e.preventDefault();
    hudCache.ctxLost = true;
  }, false);
  canvas.addEventListener('webglcontextrestored', function () {
    hudCache.ctxLost = false;
    try { restoreGLTextures(); } catch (err) { console.warn('[gl] texture restore', err); }
    try { resize(); } catch (err) {}
    if (state === 'playing') toast('그래픽 컨텍스트 복구 완료');
  }, false);
  function restoreGLTextures() {
    const bump = (m) => {
      if (!m) return;
      const list = Array.isArray(m) ? m : [m];
      for (let i = 0; i < list.length; i++) {
        const mat = list[i];
        for (const k in mat) {
          const v = mat[k];
          if (v && v.isTexture) v.needsUpdate = true;
        }
        if (mat.uniforms) {
          for (const k in mat.uniforms) {
            const v = mat.uniforms[k] && mat.uniforms[k].value;
            if (v && v.isTexture) v.needsUpdate = true;
          }
        }
        mat.needsUpdate = true;
      }
    };
    scene.traverse((o) => {
      if (o.material) bump(o.material);
      if (o.isInstancedMesh && o.instanceColor) o.instanceColor.needsUpdate = true;
      if (o.isInstancedMesh && o.instanceMatrix) o.instanceMatrix.needsUpdate = true;
      if (o.geometry && o.geometry.attributes && o.geometry.attributes.position) o.geometry.attributes.position.needsUpdate = true;
    });
    [softTex, smokeTex, flashTex, fireTex].forEach((t) => { if (t) t.needsUpdate = true; });
    if (skyMat.map) skyMat.map.needsUpdate = true;
    if (ground.material.map) ground.material.map.needsUpdate = true;
  }

  const scene = new THREE.Scene();
  const FOG_COL = new THREE.Color(0x969384);
  const FOG_DARK = new THREE.Color(0x5c4f3d);
  scene.fog = new THREE.Fog(FOG_COL.getHex(), 60, 640);   // v4.1: 200~240m 대군 실루엣이 또렷하게 보이도록 안개를 뒤로

  const camera = new THREE.PerspectiveCamera(FOV, 1, 0.12, 1700);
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
    new THREE.PlaneGeometry(1100, 1100),
    new THREE.MeshLambertMaterial({ map: M.texGround() })
  );
  ground.rotation.x = -Math.PI / 2;
  ground.position.set(0, 0, -140);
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

    // ── 고지대 토루(언덕) 메시 ──
    (function buildHill() {
      const pts = [];
      const N = 10;
      for (let i = 0; i <= N; i++) {
        const r = HILL_R1 + (HILL_R0 - HILL_R1) * (i / N);
        pts.push(new THREE.Vector2(r, groundH(CX + r, CZ) + 0.01));
      }
      pts.push(new THREE.Vector2(0.02, HILL_H + 0.01));
      const hillGeo = new THREE.LatheGeometry(pts, 36);
      const hillMat = new THREE.MeshLambertMaterial({ map: M.texGround(), color: 0xd8ccb2 });
      const hill = new THREE.Mesh(hillGeo, hillMat);
      hill.position.set(CX, 0, CZ);
      scene.add(hill);
    })();

    // nest parapet ring around player (언덕 정상 높이 HILL_H에 설치)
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
      dummy.position.set(polarX(b.r, b.th), HILL_H + b.y, polarZ(b.r, b.th));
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

    // nest floor + crates (언덕 정상)
    const floor = new THREE.Mesh(new THREE.CircleGeometry(2.7, 14), new THREE.MeshLambertMaterial({ color: 0x2b2419 }));
    floor.rotation.x = -Math.PI / 2; floor.position.set(CX, HILL_H + 0.03, CZ); scene.add(floor);
    const crateMat = new THREE.MeshLambertMaterial({ color: 0x4d5335 });
    const c1 = new THREE.Mesh(new THREE.BoxGeometry(0.62, 0.4, 0.42), crateMat); c1.position.set(-1.35, HILL_H + 0.2, CZ + 0.85); c1.rotation.y = 0.4; scene.add(c1);
    const c2 = new THREE.Mesh(new THREE.BoxGeometry(0.62, 0.4, 0.42), crateMat); c2.position.set(-1.15, HILL_H + 0.2, CZ + 1.25); c2.rotation.y = -0.2; scene.add(c2);
    const c3 = new THREE.Mesh(new THREE.BoxGeometry(0.58, 0.36, 0.4), crateMat); c3.position.set(1.45, HILL_H + 0.18, CZ + 1.0); c3.rotation.y = 0.7; scene.add(c3);
    // guidon pole
    const pole = new THREE.Mesh(new THREE.CylinderGeometry(0.03, 0.04, 4.4, 5), new THREE.MeshLambertMaterial({ color: 0x3c352b }));
    pole.position.set(-2.3, HILL_H + 2.2, CZ + 1.7); scene.add(pole);
    guidonMesh = new THREE.Mesh(new THREE.PlaneGeometry(0.95, 0.55), new THREE.MeshLambertMaterial({ color: 0x7d2a20, side: THREE.DoubleSide }));
    guidonMesh.position.set(-2.3 + 0.5, HILL_H + 3.85, CZ + 1.7); guidonMesh.rotation.y = 0.3; scene.add(guidonMesh);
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
      const gy = groundH(x, z);
      dummy.rotation.order = 'XYZ';
      dummy.position.set(x, gy + 0.03, z); dummy.rotation.set(0, rand(0, 6.28), 0); dummy.scale.set(s, 1, sz); dummy.updateMatrix();
      cim.setMatrixAt(i, dummy.matrix);
      dummy.position.y = gy + 0.04; dummy.scale.set(s * 1.02, 1, sz * 1.02); dummy.updateMatrix();
      rim.setMatrixAt(i, dummy.matrix);
    }
    dummy.rotation.order = 'XYZ';
    cim.frustumCulled = false; rim.frustumCulled = false; cim.renderOrder = 1; rim.renderOrder = 1;
    scene.add(cim); scene.add(rim);
    const rockGeo = new THREE.IcosahedronGeometry(0.3, 0);
    const rocks = new THREE.InstancedMesh(rockGeo, new THREE.MeshLambertMaterial({ color: 0x393429 }), 30);
    for (let i = 0; i < 30; i++) {
      const th = rand(-1.9, 1.9), r = i < 18 ? rand(HILL_R0 + 0.6, 23.5) : rand(28, 60);
      const rx0 = polarX(r, th), rz0 = polarZ(r, th);
      dummy.position.set(rx0, groundH(rx0, rz0) + rand(0.04, 0.1), rz0);
      dummy.rotation.set(rand(0, 3), rand(0, 3), rand(0, 3));
      const s = rand(0.35, 0.95); dummy.scale.set(s, s * rand(0.6, 1), s);
      dummy.updateMatrix(); rocks.setMatrixAt(i, dummy.matrix);
    }
    rocks.frustumCulled = false; scene.add(rocks);
    const stakeGeo = new THREE.BoxGeometry(0.08, 0.95, 0.08);
    const stakes = new THREE.InstancedMesh(stakeGeo, new THREE.MeshLambertMaterial({ color: 0x33291c }), 16);
    for (let i = 0; i < 16; i++) {
      const th = rand(-1.9, 1.9), r = rand(8, 23);
      const sx0 = polarX(r, th), sz0 = polarZ(r, th);
      dummy.position.set(sx0, groundH(sx0, sz0) + 0.36, sz0);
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

  // ───────────────────────── 아군 병사 InstancedMesh (v2) ─────────────────────────
  const allyIM = {};
  (function buildAllyIMs() {
    const col = new THREE.Color();
    for (const ty of ALLY_KEYS) {
      const geo = M.geoAlly(ty);
      const mat = new THREE.MeshLambertMaterial({ vertexColors: true });
      const im = new THREE.InstancedMesh(geo, mat, ALLY_TYPES[ty].cap);
      im.frustumCulled = false; im.count = 0;
      for (let i = 0; i < ALLY_TYPES[ty].cap; i++) {
        const v = 0.82 + Math.random() * 0.22;
        col.setRGB(v, v, v * 0.97);
        im.setColorAt(i, col);
      }
      im.instanceColor.needsUpdate = true;
      scene.add(im);
      allyIM[ty] = im;
    }
  })();

  // 박격포 포탄 풀 (포물선 궤적)
  const mortarShells = [];
  (function buildMortarShells() {
    const geo = new THREE.SphereGeometry(0.11, 6, 5);
    const mat = new THREE.MeshLambertMaterial({ color: 0x232522 });
    for (let i = 0; i < 12; i++) {
      const m = new THREE.Mesh(geo, mat); m.visible = false; scene.add(m);
      mortarShells.push({ m: m, on: false, t: 0, dur: 1.25, x0: 0, y0: 0, z0: 0, x1: 0, z1: 0, y1: 0, peak: 0 });
    }
  })();
  function fireMortarShell(x0, y0, z0, x1, z1) {
    let s = mortarShells.find(q => !q.on) || mortarShells[0];
    const y1 = groundH(x1, z1) + 0.2;
    s.on = true; s.t = 0; s.dur = 1.25 + Math.random() * 0.15;
    s.x0 = x0; s.y0 = y0; s.z0 = z0; s.x1 = x1; s.z1 = z1; s.y1 = y1;
    s.peak = 9 + Math.hypot(x1 - x0, z1 - z0) * 0.14;
    s.m.visible = true;
  }
  function updateMortarShells(dt) {
    for (const s of mortarShells) {
      if (!s.on) continue;
      s.t += dt;
      const k = Math.min(1, s.t / s.dur);
      const x = s.x0 + (s.x1 - s.x0) * k, z = s.z0 + (s.z1 - s.z0) * k;
      const y = s.y0 + (s.y1 - s.y0) * k + Math.sin(k * Math.PI) * s.peak;
      s.m.position.set(x, y, z);
      if (k >= 1) {
        s.on = false; s.m.visible = false;
        if (state === 'playing' && !nuke.active) blastAt(s.x1, s.z1, 3.4, 6.4, MORTAR_DMG, 'arty');
      }
    }
  }

  // ───────────────────────── MG model ─────────────────────────
  // v4.2: 화기 3종 3D 모델 — M1919A4(기본) · MG 42(구멍 뚫린 사각 재킷·소염기·넓은 양각대) · M2 .50(굵고 긴 총신·스페이드 그립)
  const mg = M.buildMG();
  const gunModels = { m1919: mg, mg42: M.buildMG42(), m2: M.buildM2() };
  let curWid = 'm1919';        // 현재 선택된 화기
  let swapT = 0;               // 화기 교체 볼트 작동 잠금(초)
  const gunPivot = new THREE.Group();
  const GUN_X = 0.14, GUN_Y = HILL_H + 1.24, GUN_DZ = -0.52;
  gunPivot.position.set(GUN_X, GUN_Y, CZ + GUN_DZ);
  for (let i = 0; i < WEAPON_ORDER.length; i++) {
    const id = WEAPON_ORDER[i], gm = gunModels[id];
    gm.group.visible = id === curWid;
    gunPivot.add(gm.group);
  }
  scene.add(gunPivot);
  function curW() { return WEAPONS[curWid]; }
  function curGun() { return gunModels[curWid]; }
  function gunTris(gm) {
    let n = 0;
    gm.group.traverse(function (o) {
      if (o.isMesh && o.geometry) { const g = o.geometry; n += g.index ? g.index.count / 3 : (g.attributes.position ? g.attributes.position.count / 3 : 0); }
    });
    return Math.round(n);
  }

  // ───────────────────────── FX pools ─────────────────────────
  const softTex = M.texSoft(), smokeTex = M.texSmoke(), flashTex = M.texFlash(), fireTex = M.texFire();
  const smokeP = new M.PPool(scene, 1400, false, softTex);
  const fireP = new M.PPool(scene, 900, true, fireTex);
  const flashS = new M.SpritePool(scene, flashTex, 18, true, 10);
  const fireS = new M.SpritePool(scene, fireTex, 44, true, 9);
  const smokeS = new M.SpritePool(scene, smokeTex, 72, false, 8);
  const tracers = new M.TracerPool(scene, 72);
  const rings = new M.RingPool(scene, 14);
  const casings = new M.CasingPool(scene, 16);

  // bombs pool
  const bombs = [];
  (function buildBombs() {
    const geo = new THREE.CylinderGeometry(0.2, 0.25, 1.5, 6);
    const mat = new THREE.MeshLambertMaterial({ color: 0x1b1c19 });
    for (let i = 0; i < 72; i++) {
      const m = new THREE.Mesh(geo, mat); m.visible = false; scene.add(m);
      bombs.push({ m, on: false, x: 0, z: 0, x1: 0, z1: 0, y0: 70, t: 0, fallT: 3.9, kind: 'bomb', killR: 0, hurtR: 0 });
    }
  })();
  function releaseBomb(x, z, y0, fallT, kind, tx, tz, killR, hurtR) {
    let b = bombs.find(q => !q.on);
    if (!b) b = bombs[(Math.random() * bombs.length) | 0];
    b.on = true; b.x = x; b.z = z; b.y0 = y0; b.t = 0; b.fallT = fallT; b.kind = kind;
    b.x1 = tx == null ? x : tx; b.z1 = tz == null ? z : tz;
    b.killR = killR || 0; b.hurtR = hurtR || 0;
    b.m.visible = true; b.m.position.set(x, y0, z);
  }

  // ── v4: 함포탄 풀(전함 16인치 고각 낙하) ──
  const navalShells = [];
  (function buildNavalShells() {
    const geo = new THREE.CylinderGeometry(0.34, 0.62, 5.2, 7);
    const mat = new THREE.MeshLambertMaterial({ color: 0x2b2622, emissive: 0x3a1406 });
    for (let i = 0; i < 10; i++) {
      const m = new THREE.Mesh(geo, mat); m.visible = false; m.frustumCulled = false; scene.add(m);
      navalShells.push({ m: m, on: false, t: 0, dur: 0.95, x0: 0, y0: 300, z0: 0, x1: 0, z1: 0, trailT: 0 });
    }
  })();
  const tmpDir = new THREE.Vector3(), tmpUp = new THREE.Vector3(0, 1, 0);
  function launchNavalShell(x1, z1, dur) {
    let s = null;
    for (let i = 0; i < navalShells.length; i++) if (!navalShells[i].on) { s = navalShells[i]; break; }
    if (!s) s = navalShells[0];
    // 지평선 너머(원거리 바다 방향)에서 고각으로 낙하
    const pl = toPolar(x1, z1);
    const th = pl.th + rand(-0.22, 0.22);
    const r0 = Math.min(430, pl.r + 330);
    s.on = true; s.t = 0; s.dur = dur || 0.95;
    s.x0 = CX + Math.sin(th) * r0; s.z0 = CZ - Math.cos(th) * r0; s.y0 = 300 + rand(0, 40);
    s.x1 = x1; s.z1 = z1; s.trailT = 0; s.m.visible = true;
    s.m.position.set(s.x0, s.y0, s.z0);
    tmpDir.set(s.x1 - s.x0, -s.y0, s.z1 - s.z0).normalize();
    s.m.quaternion.setFromUnitVectors(tmpUp, tmpDir);
  }
  function updateNavalShells(dt) {
    for (let i = 0; i < navalShells.length; i++) {
      const s = navalShells[i]; if (!s.on) continue;
      s.t += dt;
      const k = Math.min(1, s.t / s.dur);
      const x = s.x0 + (s.x1 - s.x0) * k, z = s.z0 + (s.z1 - s.z0) * k;
      const y = s.y0 * (1 - k) + 0.6;
      s.m.position.set(x, y, z);
      // 불꽃·연기 꼬리
      s.trailT -= dt;
      if (s.trailT <= 0) {
        s.trailT = 0.03;
        fireP.spawn({ x: x + rand(-0.4, 0.4), y: y + rand(-0.4, 0.4), z: z + rand(-0.4, 0.4), vx: rand(-0.5, 0.5), vy: rand(0.2, 1.2), vz: rand(-0.5, 0.5), life: 0.22, s0: 2.4, s1: 0.6, c0: [1, 0.86, 0.5], c1: [0.9, 0.32, 0.06], a0: 0.95 });
        smokeP.spawn({ x: x, y: y, z: z, vx: rand(-0.4, 0.4), vy: rand(0, 0.8), vz: rand(-0.4, 0.4), life: rand(0.5, 0.9), s0: 1.6, s1: 4.6, c0: [0.34, 0.3, 0.26], c1: [0.26, 0.24, 0.21], a0: 0.5, grav: -0.1, drag: 0.96, fin: 1 });
      }
      if (k >= 1) { s.on = false; s.m.visible = false; }
    }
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
  const SPEED_STEPS = [1, 2, 3, 5, 10];  // v4.2.1: 배속 5단계 (1×/2×/3×/5×/10×)
  const SIM_MAX_STEP = 0.05, SIM_MAX_SUBSTEPS = 16, SIM_MAX_ADVANCE = SIM_MAX_STEP * SIM_MAX_SUBSTEPS;
  let gameSpeed = 1;            // v4.2: 게임 배속 — 시뮬레이션 시간에만 곱한다
  let mode = 'fp';              // fp | cmd
  let infinite = false;
  let wsTime = 0, lastNow = performance.now();
  let activeAlive = 0, spawnSeq = 0, formSeq = 0;

  const game = {
    wave: 0, waveActive: false, queue: [], spawnT: 0, waveKills: 0, waveTotal: 0,
    waveRate: 2, waveSp: 1, hpMul: 1, waveFinal: false, interT: 0, interNext: 1,
    defense: 100, points: 80, gauge: 0, nukeUnlocked: false, nukeUsed: false, nukeUses: 0, navalCd: 0,
    kills: 0, score: 0, time: 0, shots: 0, hits: 0, carpetT: 0, cdCarpet: 0,
    heat: 0, ammo: AMMO_MAX, overheated: false, reloading: false, reloadT: 0,
    firing: false, fireAcc: 0, armed: null,
    shotsBy: { m1919: 0, mg42: 0, m2: 0 }, weaponSwaps: 0,
    // v2: 방어선 붕괴·아군·사수 HP
    breached: false, hp: 100, playerAlive: true, allyKills: 0, allyShots: 0,
    squadSeq: 0, alliesLost: 0, orderPing: null, playerDownT: 0
  };
  const aim = { yaw: 0, pitch: 0.0, tyaw: 0, tpitch: 0.0 };
  const zoom = { step: 0, target: 1, cur: 1 };
  const lastMouse = { x: 0, y: 0, on: false };
  const allies = [];                 // 아군 병사들
  const squads = [];                 // RTS 분대 목록
  const playerV = { ty: 'player', st: 0, x: CX, z: CZ, rad: 0.5 }; // 적의 표적용 사수 가상 개체
  const cmdBox = { active: false, x0: 0, y0: 0, x1: 0, y1: 0 };
  let recoilP = 0, recoilY = 0, gunKick = 0, trauma = 0;
  let shakeP = 0, shakeY = 0, shakeR = 0, shakePx = 0;
  let sceneDark = 0, sceneDarkT = 0, hemiFlash = 0, ashT = 0;
  const nuke = { active: false, t: 0, phase: 0, gx: 0, gz: 0, dropped: false, aiSkipDrop: false, aiSkipEnd: false };
  // v4.1: 융단폭격 띠 조준 상태 — 중심(x,z)·방향(ux,uz)·길이(len)·폭(wid)
  // stage 0=없음, 2=띠 배치됨(무장 즉시 기본 띠 자동 배치 → 드래그로 방향·길이, 탭으로 중심 이동)
  const carpetAim = { active: false, stage: 0, sx: 0, sz: 0, x: 0, z: 0, ux: 0, uz: -1, len: CARPET_LEN_DEF, wid: CARPET_WID_DEF, dragging: false };
  // v3: 자동사격 · AI 자동 플레이
  let autoFireOn = false, aiPlayOn = false;
  const autoState = { wantFire: false, target: null, targetTy: null, aligned: false, heatHold: false, steering: false, lastManualAim: -99 };
  const aiState = {
    thinkT: 0.8, rtsT: 0.6, burstT: 0, restT: 0, bursting: true, hot: null, hotT: 0,
    lastSupportT: -99, lastBuildT: -99, lastRtsTry: -99, lastRtsAt: -99, lastNukeTryT: -99,
    lastAction: '', lastActionAt: -99,
    stats: { supportUses: 0, buildUses: 0, rtsOrders: 0, nukeUses: 0, burstVolleys: 0, nukeSkips: 0 }
  };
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

  // quality — v4: 초물량(동시 1,500~2,000명) 지원
  const QCFG = [{ dpr: 2.0, cap: 1800 }, { dpr: 1.5, cap: 1500 }, { dpr: 1.15, cap: 1200 }, { dpr: 0.85, cap: 800 }];
  let qLevel = isTouch ? 1 : 0, qMin = isTouch ? 1 : 0, qLocked = false, activeCap = QCFG[qLevel].cap;
  if (params.get('lockq') != null) { qLevel = clamp(parseInt(params.get('lockq'), 10) || 0, 0, 3); qLocked = true; }

  let fpsAvg = 60, fpsAcc = 0, fpsN = 0, fpsWin = 0, lowStreak = 0, highStreak = 0;

  // ───────────────────────── DOM refs ─────────────────────────
  const el = {
    hud: $('hud'), title: $('title'), modal: $('modal'), reticle: $('reticle'),
    wave: $('h-wave'), left: $('h-left'), def: $('h-def'), defN: $('h-def-n'),
    ally: $('h-ally'), tank: $('h-tank'), hpB: $('h-hp'), hpN: $('h-hp-n'),
    points: $('h-points'), nukeB: $('h-nuke'), nukeN: $('h-nuke-n'),
    heat: $('h-heat'), ammo: $('h-ammo'), gunStat: $('h-gun-status'),
    cArt: $('c-art'), cTank: $('c-tank'), cCarpet: $('c-carpet'), cNuke: $('c-nuke'), cNaval: $('c-naval'),
    toast: $('hud-toast'), msg: $('hud-msg'), msgTitle: $('msg-title'), msgSub: $('msg-sub'),
    cmdHint: $('cmd-hint'), cmdZoom: $('cmd-zoom'), breachWarn: $('breach-warn'),
    scope: $('scope'), scopeMag: $('scope-mag'), fxHurt: $('fx-hurt'),
    btnFire: $('btn-fire'), btnView: $('btn-view'), btnViewTx: $('btn-view-tx'),
    btnZoom: $('btn-zoom'), btnZoomTx: $('btn-zoom-tx'),
    btnSound: $('btn-sound'), btnPause: $('btn-pause'), tSound: $('t-sound'), btnSpeed: $('btn-speed'),
    btnStart: $('btn-start'), btnHowto: $('btn-howto'), howto: $('howto'), tBest: $('t-best'),
    mTitle: $('m-title'), mSub: $('m-sub'), mStats: $('m-stats'), mBtns: $('m-btns'),
    fxFlash: $('fx-flash'), hudBottom: $('hud-bottom'),
    rtsBar: $('rts-bar'), rtsChips: $('rts-chips'), rtsHold: $('rts-hold'), rtsFilters: $('rts-filters'), rtsBuild: $('rts-build'),
    // v3
    btnAuto: $('btn-auto'), btnAi: $('btn-ai'), btnAutoSt: $('btn-auto-st'), btnAiSt: $('btn-ai-st'), aiBadge: $('ai-badge'),
    carpetPanel: $('carpet-panel'), carpetLenVal: $('carpet-len-val'), carpetWidVal: $('carpet-wid-val'),
    carpetPresets: $('carpet-presets'), carpetFire: $('carpet-fire'), carpetCancel: $('carpet-cancel')
  };
  const supBtns = Array.prototype.slice.call(document.querySelectorAll('.sup'));
  const wpnBtns = Array.prototype.slice.call(document.querySelectorAll('#weapon-bar .wpn'));

  // ───────────────────────── sound / storage ─────────────────────────
  let ambientStarted = false, soundReady = false;
  let wantMuted = false;
  try { wantMuted = localStorage.getItem('war1944_muted') === '1'; } catch (e) {}
  try { autoFireOn = localStorage.getItem('war1944_autofire') === '1'; } catch (e) {}
  function ensureAudio() {
    if (!soundReady) {
      if (A.init()) { A.setMuted(wantMuted); soundReady = true; }
    }
    // 제스처 동기 콜스택에서 iOS WebKit 오디오 잠금 해제 (AudioContext + HTML <audio> 무음 핑)
    A.unlock();
    if (soundReady && !ambientStarted) { A.startAmbient(); ambientStarted = true; }
    updateSoundIcons();
  }
  function toggleSound() {
    ensureAudio();
    wantMuted = !wantMuted;
    A.setMuted(wantMuted);
    try { localStorage.setItem('war1944_muted', wantMuted ? '1' : '0'); } catch (e) {}
    if (!wantMuted) { A.unlock(); A.testSound(); toast('🔊 소리 켜짐 — 확인음 재생'); }
    else { A.click(); toast('🔇 음소거'); }
    updateSoundIcons();
  }
  // 🔊 길게 누르기: 음소거 상태를 바꾸지 않고 두 채널 동시 확인음 재생
  function soundTest() {
    ensureAudio();
    if (wantMuted) { toast('🔇 음소거 상태 — 소리를 켜려면 🔊를 한 번 탭'); A.click(); return; }
    A.testSound();
    toast('🔊 확인음 재생 — 그래도 안 들리면 기기 음량·무음 모드를 확인해 주세요');
  }
  function updateSoundIcons() {
    const ic = wantMuted ? '🔇' : '🔊';
    el.btnSound.textContent = ic; el.tSound.textContent = ic;
  }

  // ───────────────────────── v4.2.1: 게임 배속 (1×/2×/3×/5×/10×) ─────────────────────────
  function updateSpeedUI() {
    if (!el.btnSpeed) return;
    el.btnSpeed.textContent = gameSpeed + '×';
    el.btnSpeed.classList.toggle('spd2', gameSpeed === 2);
    el.btnSpeed.classList.toggle('spd3', gameSpeed === 3);
    el.btnSpeed.classList.toggle('spd5', gameSpeed === 5);
    el.btnSpeed.classList.toggle('spd10', gameSpeed === 10);
    el.btnSpeed.setAttribute('aria-pressed', gameSpeed > 1 ? 'true' : 'false');
    el.btnSpeed.setAttribute('aria-label', '게임 배속 ' + gameSpeed + '배 (탭하여 순환: 1·2·3·5·10배)');
    el.btnSpeed.title = '게임 배속 ' + SPEED_STEPS.join('×→') + '× (T)';
    document.body.dataset.speed = String(gameSpeed);
  }
  function setGameSpeed(n, silent) {
    const want = clamp(Math.round(n), 1, 10);
    let best = SPEED_STEPS[0];
    for (let i = 0; i < SPEED_STEPS.length; i++) if (Math.abs(SPEED_STEPS[i] - want) < Math.abs(best - want)) best = SPEED_STEPS[i];
    gameSpeed = best;
    updateSpeedUI();
    if (!silent && state === 'playing') {
      A.click();
      const msg = gameSpeed === 1 ? '⏩ 배속 1× — 보통 속도'
        : gameSpeed === 10 ? '⏩ 배속 10× — 최고 속도! 전투·이동·쿨다운·과열·지원 10배속'
        : '⏩ 배속 ' + gameSpeed + '× — 전투·이동·쿨다운·과열·지원 ' + gameSpeed + '배속';
      toast(msg);
    }
  }
  function toggleGameSpeed() {
    if (state !== 'playing' || nuke.active) return;
    ensureAudio();
    const i = SPEED_STEPS.indexOf(gameSpeed);
    setGameSpeed(SPEED_STEPS[(i + 1) % SPEED_STEPS.length]);
  }

  // ───────────────────────── v3: 자동사격 · AI 플레이 토글 ─────────────────────────
  function updateAutoUI() {
    if (el.btnAuto) {
      el.btnAuto.classList.toggle('on', autoFireOn);
      el.btnAuto.setAttribute('aria-pressed', autoFireOn ? 'true' : 'false');
      if (el.btnAutoSt) el.btnAutoSt.textContent = autoFireOn ? 'ON' : 'OFF';
    }
    if (el.btnAi) {
      el.btnAi.classList.toggle('on', aiPlayOn);
      el.btnAi.setAttribute('aria-pressed', aiPlayOn ? 'true' : 'false');
      if (el.btnAiSt) el.btnAiSt.textContent = aiPlayOn ? 'ON' : 'OFF';
    }
    if (el.aiBadge) el.aiBadge.classList.toggle('hidden', !aiPlayOn);
    document.body.classList.toggle('auto-on', autoFireOn);
    document.body.classList.toggle('ai-on', aiPlayOn);
  }
  function setAutoFire(on, silent) {
    autoFireOn = !!on;
    if (!autoFireOn) {
      autoState.target = null; autoState.targetTy = null; autoState.steering = false;
      if (!aiPlayOn) { autoState.wantFire = false; autoState.heatHold = false; }
    }
    try { localStorage.setItem('war1944_autofire', autoFireOn ? '1' : '0'); } catch (e) {}
    updateAutoUI();
    if (!silent && state === 'playing') {
      A.click();
      toast(autoFireOn ? '🎯 자동사격 ON — 조준선 근처·시야 안의 적을 자동 추적·사격' : '자동사격 OFF — 수동 조준·사격');
    }
  }
  function toggleAutoFire() {
    if (state !== 'playing' || nuke.active) return;
    ensureAudio();
    setAutoFire(!autoFireOn);
  }
  function setAiPlay(on, silent) {
    aiPlayOn = !!on;
    if (aiPlayOn) {
      aiState.thinkT = 0.45; aiState.rtsT = 0.35; aiState.burstT = 0; aiState.restT = 0; aiState.bursting = true;
      aiState.lastNukeTryT = -99; aiState.lastSupportT = -99; aiState.lastBuildT = -99; aiState.lastRtsTry = -99;
    } else {
      autoState.target = null; autoState.targetTy = null; autoState.steering = false;
      if (!autoFireOn) { autoState.wantFire = false; autoState.heatHold = false; }
      aiState.burstT = 0; aiState.restT = 0;
    }
    updateAutoUI();
    if (!silent && state === 'playing') {
      A.click();
      toast(aiPlayOn ? '🤖 AI 플레이 ON — AI가 사격·지원 화력·RTS 지휘를 맡는다' : 'AI 플레이 OFF — 모든 조작권이 내게 돌아왔다');
    }
  }
  function toggleAiPlay() {
    if (state !== 'playing' || nuke.active) return;
    ensureAudio();
    setAiPlay(!aiPlayOn);
  }

  // ───────────────────────── v4.1: 융단폭격 간단 조작 UI ─────────────────────────
  // 무장 즉시 기본 띠(적 최밀집 축 자동 배치, 75×26m) → 드래그=방향·길이(25~130m) · 짧은 탭=띠 중심 이동
  // 폭은 큰 버튼 3개(좁게 14m / 보통 26m / 넓게 40m)만. 슬라이더·±·롱프레스 없음.
  function updateCarpetUI() {
    const show = state === 'playing' && mode === 'cmd' && !nuke.active && game.armed === 'carpet' && carpetAim.stage >= 1;
    if (el.carpetPanel) el.carpetPanel.classList.toggle('hidden', !show);
    if (el.carpetLenVal) el.carpetLenVal.textContent = Math.round(carpetAim.len) + 'm';
    if (el.carpetWidVal) el.carpetWidVal.textContent = Math.round(carpetAim.wid) + 'm';
    if (el.carpetPresets) {
      const kids = el.carpetPresets.children;
      for (let i = 0; i < kids.length; i++) {
        const wv = parseFloat(kids[i].dataset.w);
        kids[i].classList.toggle('on', Math.abs(wv - carpetAim.wid) <= 1.5);
      }
    }
  }
  function setCarpetLen(v) { carpetAim.len = clamp(v, CARPET_LEN_MIN, CARPET_LEN_MAX); updateCarpetUI(); }
  function setCarpetWid(v) { carpetAim.wid = clamp(v, CARPET_WID_MIN, CARPET_WID_MAX); updateCarpetUI(); }
  function carpetSetStrip(cx2, cz2, ux, uz, L) {
    const ul = Math.hypot(ux, uz) || 1;
    carpetAim.ux = ux / ul; carpetAim.uz = uz / ul;
    carpetAim.len = clamp(L, CARPET_LEN_MIN, CARPET_LEN_MAX);
    carpetAim.x = cx2; carpetAim.z = cz2;
    carpetAim.sx = cx2 - carpetAim.ux * carpetAim.len / 2;
    carpetAim.sz = cz2 - carpetAim.uz * carpetAim.len / 2;
    carpetAim.stage = 2; carpetAim.active = true;
    updateCarpetUI();
  }
  // 무장 순간: 적 최밀집 지점에 현재 공격 축 방향으로 75×26m 기본 띠 자동 배치
  function carpetPlaceDefault() {
    let c = findDensestCluster(30, 175);
    if (!c) c = { x: CX, z: CZ - 72 };
    c = clampPolar(c.x, c.z, 34, 250);
    const th0 = toPolar(c.x, c.z).th;
    carpetAim.wid = CARPET_WID_DEF;
    carpetSetStrip(c.x, c.z, Math.sin(th0), -Math.cos(th0), CARPET_LEN_DEF);
    carpetAim.dragging = false;
  }
  // 원-드래그: 누른 지점이 시작점, 손끝이 끝점 → 방향·길이 실시간 갱신
  function carpetDragStart(gx, gz) {
    const c = clampPolar(gx, gz, 22, 250);
    carpetAim.sx = c.x; carpetAim.sz = c.z;
    carpetAim.dragging = true; carpetAim.stage = 2; carpetAim.active = true;
    updateCarpetUI();
  }
  function carpetDragTo(gx, gz) {
    if (!carpetAim.dragging) return false;
    const c = clampPolar(gx, gz, 22, 255);
    const dx = c.x - carpetAim.sx, dz = c.z - carpetAim.sz;
    const dist = Math.hypot(dx, dz);
    if (dist < 4) return false;
    const ux = dx / dist, uz = dz / dist;
    const L = clamp(dist, CARPET_LEN_MIN, CARPET_LEN_MAX);
    carpetAim.ux = ux; carpetAim.uz = uz; carpetAim.len = L;
    carpetAim.x = carpetAim.sx + ux * L / 2; carpetAim.z = carpetAim.sz + uz * L / 2;
    carpetAim.stage = 2; carpetAim.active = true;
    updateCarpetUI();
    return true;
  }
  function carpetDragEnd() { const was = carpetAim.dragging; carpetAim.dragging = false; return was; }
  // 짧게 한 번 탭: 현재 각도·길이는 그대로 두고 띠 중심만 그 지점으로 즉시 이동
  function carpetTapMove(gx, gz) {
    const c = clampPolar(gx, gz, 30, 255);
    carpetAim.x = c.x; carpetAim.z = c.z;
    carpetAim.sx = c.x - carpetAim.ux * carpetAim.len / 2;
    carpetAim.sz = c.z - carpetAim.uz * carpetAim.len / 2;
    carpetAim.stage = 2; carpetAim.active = true; carpetAim.dragging = false;
    updateCarpetUI();
  }
  // 디버그/호환용: 지정 지점을 중심으로 즉시 띠 확정(기본 길이·폭, 중심→전방 방향)
  function initCarpetAimAt(gx, gz) {
    const c = clampPolar(gx, gz, 34, 250);
    const th = toPolar(c.x, c.z).th;
    carpetAim.wid = CARPET_WID_DEF;
    carpetSetStrip(c.x, c.z, Math.sin(th), -Math.cos(th), CARPET_LEN_DEF);
    carpetAim.dragging = false;
  }
  function cancelSupportAim(silent) {
    const had = !!game.armed || carpetAim.stage > 0;
    game.armed = null; carpetAim.active = false; carpetAim.stage = 0; carpetAim.dragging = false;
    updateArmUI(); armCache = null; updateArmClasses();
    if (had && !silent) toast('지원 무장 취소 — RTS 명령으로 돌아옴');
  }
  function confirmCarpetAim() {
    if (game.armed !== 'carpet' || carpetAim.stage !== 2 || !carpetAim.active) return false;
    const ok = trySupport('carpet', carpetAim.x, carpetAim.z, carpetAim.len, carpetAim.wid, carpetAim.ux, carpetAim.uz);
    if (ok) {
      game.armed = null; carpetAim.active = false; carpetAim.stage = 0; carpetAim.dragging = false;
      updateArmUI(); armCache = null; updateArmClasses(); updateCarpetUI();
    }
    return ok;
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
  let toastTO = 0, bannerTO = 0, retHitTO = 0, scopeHitTO = 0;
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
    // v4: 초밀집 방진 대형 — 144명 블록을 격자 1.25m×1.3m(+소량 지터, 홀수 열 엇갈림)로 붙여 세우고
    // 중앙→좌우 레인으로 부채살처럼 채운다. 9블록(1,296명)이면 폭 140m+의 빽빽한 해일.
    let th, lat = 0, r;
    const thC = thIn != null ? thIn : 0;
    if (thIn != null) {
      th = thIn; r = rIn != null ? rIn : rand(SPAWN_R0, SPAWN_R1);
    } else if (type === 'general') {
      th = rand(-0.5, 0.5); r = FORM_BASE_R + rand(4, 12) + FORM_ROWS * FORM_SR * 0.5;
    } else {
      const s = formSeq++;
      const blk = Math.floor(s / FORM_BLK), m = s % FORM_BLK;
      const laneLat = FORM_LANES[blk % FORM_LANES.length];
      const cycle = Math.floor(blk / FORM_LANES.length);
      const row = Math.floor(m / FORM_COLS), col = m % FORM_COLS;
      const cm = type === 'cav' ? 1.4 : 1.0;          // 기병은 몸집이 커서 간격을 약간 넓힘
      lat = ((col - (FORM_COLS - 1) / 2) * FORM_SX + rand(-0.06, 0.06)) * cm;
      r = FORM_BASE_R + cycle * (FORM_ROWS * FORM_SR + 10) + row * FORM_SR * cm + rand(-0.12, 0.12);
      lat = laneLat + lat;                             // 옆 오프셋(m) — u.th = lat / r 로 매 프레임 유지
      th = clamp(lat / r, -1.48, 1.48);
    }
    const hp = T.hp * game.hpMul;
    const u = {
      ty: type, st: 0, th: th, thV: th, thC: th, lat: lat, r: r,
      rStop: type === 'general' ? R_ATTACK + 0.7 : R_ATTACK + rand(0, 1.9),
      sp: T.sp * game.waveSp * (((thIn == null && type !== 'general') ? rand(0.985, 1.015) : rand(0.92, 1.08))),
      sc: T.sc * ((type === 'cav' || type === 'general') ? 1 : rand(0.93, 1.07)),
      hp: hp, max: hp, ph: Math.random() * 6.28, wob: T.wob,
      rot: Math.PI - th, side: Math.random() < 0.5 ? -1 : 1, deadT: 0,
      x: 0, z: 0, cy: T.cy, rad: T.rad, dmg: T.dmg,
      rx: 0, yy: 0, yaw: 0, sway: 0,
      // v2: 돌파 후 아군/사수 추격용
      victim: null, tScan: rand(0, 0.4), atkCd: rand(0, 0.6), lunge: 0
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
    if (cause === 'ally') game.allyKills++;
    game.score += T.pts; game.points += T.pts;
    if (cause !== 'nuke') addGauge(T.gauge);   // v4: 핵폭발 자체 처치로는 게이지가 재충전되지 않는다
    if (ty === 'general') {
      toast('고대 장수 격파! +' + T.pts + '점');
      fxExplosion(u.x, u.z, 'arty');
    }
  }

  function addGauge(g) {
    // v4: 핵폭격은 반복 투하 — 투하 후(게이지 0%)에도 적을 잡으면 다시 100%까지 찬다
    if (game.nukeUnlocked) return;
    game.gauge = Math.min(100, game.gauge + g);
    if (game.gauge >= 100) unlockNuke();
  }
  function unlockNuke() {
    if (game.nukeUnlocked) return;
    game.nukeUnlocked = true; game.gauge = 100;
    toast('☢ 핵폭격 승인 — 핵 게이지 100%');
    A.click();
  }

  function hurtUnit(u, ty, dmg, dx, dz, hx, hy, hz, src) {
    if (u.st === 2) return;
    u.hp -= dmg;
    // impact puff
    smokeP.spawn({ x: hx + rand(-0.15, 0.15), y: hy + rand(-0.3, 0.3), z: hz + rand(-0.15, 0.15), vx: rand(-1.4, 1.4) - dx * 3, vy: rand(0.4, 1.8), vz: rand(-1.4, 1.4) - dz * 3, life: rand(0.32, 0.62), s0: 0.4, s1: 1.7, c0: [0.55, 0.5, 0.42], c1: [0.5, 0.46, 0.38], a0: 0.55, grav: -0.3, drag: 0.9 });
    fireP.spawn({ x: hx, y: hy, z: hz, vx: rand(-2, 2), vy: rand(0, 2.4), vz: rand(-2, 2), life: 0.15, s0: 0.34, s1: 0.08, c0: [1, 0.86, 0.5], c1: [1, 0.4, 0.1], a0: 1 });
    if (u.hp <= 0) killUnit(u, ty, src === 'ally' ? 'ally' : 'mg', dx, dz);
  }

  // v4: 관통 레이캐스트 — 시선을 따라 최대 maxN명까지 가까운 순서로 반환(중기관총 관통)
  function raycastUnitsMulti(ox, oy, oz, dx, dy, dz, maxT, maxN) {
    const hl = Math.hypot(dx, dz) || 1e-6;
    const hx = dx / hl, hz = dz / hl, slope = dy / hl;
    const hits = [];
    for (let t = 0; t < TYPE_KEYS.length; t++) {
      const ty = TYPE_KEYS[t], list = units[ty], hitH = TYPES[ty].hitH;
      for (let i = 0; i < list.length; i++) {
        const u = list[i]; if (u.st === 2) continue;
        const rx = u.x - ox, rz = u.z - oz;
        const tt = rx * hx + rz * hz;
        if (tt <= 1 || tt >= maxT) continue;
        const perp2 = rx * rx + rz * rz - tt * tt;
        const rr = u.rad * u.sc + tt * 0.0032;
        if (perp2 > rr * rr) continue;
        const y = oy + slope * tt;
        const gy = groundH(u.x, u.z);
        if (y < gy + 0.04 || y > gy + hitH * u.sc) continue;
        if (hits.length < maxN) { hits.push({ u: u, ty: ty, t: tt }); hits.sort(function (a, b) { return a.t - b.t; }); }
        else if (tt < hits[hits.length - 1].t) { hits[hits.length - 1] = { u: u, ty: ty, t: tt }; hits.sort(function (a, b) { return a.t - b.t; }); }
      }
    }
    return hits;
  }
  function raycastUnits(ox, oy, oz, dx, dy, dz, maxT) {
    const h = raycastUnitsMulti(ox, oy, oz, dx, dy, dz, maxT, 1);
    return h.length ? h[0] : null;
  }

  // 총알이 지면(언덕 경사 포함)에 닿는 거리
  function groundHitT(ox, oy, oz, dx, dy, dz, tMax) {
    if (dy >= -0.0005) return tMax;
    // 1차: 평지 y=0 해석해
    let tFlat = -oy / dy;
    // 언덕 안쪽으로 들어가면 경사면과의 교점을 8분 탐색
    const sample = Math.min(tFlat, tMax);
    const endX = ox + dx * sample, endZ = oz + dz * sample;
    const endR = Math.hypot(endX - CX, endZ - CZ);
    if (endR >= HILL_R1 || oy > HILL_H + 4) return Math.min(tFlat, tMax);
    let lo = 0, hi = sample;
    for (let i = 0; i < 14; i++) {
      const mid = (lo + hi) * 0.5;
      const y = oy + dy * mid;
      const gh = groundH(ox + dx * mid, oz + dz * mid);
      if (y <= gh) hi = mid; else lo = mid;
    }
    return hi;
  }

  function countAlive() {
    let n = 0;
    for (let t = 0; t < TYPE_KEYS.length; t++) {
      const l = units[TYPE_KEYS[t]];
      for (let i = 0; i < l.length; i++) if (l[i].st !== 2) n++;
    }
    return n;
  }

  // 돌파 후 적이 공격할 표적(아군 병사·전차·사수) 선택
  function findVictim(u) {
    let best = null, bd = 82;
    for (let i = 0; i < allies.length; i++) {
      const a = allies[i]; if (a.st !== 0) continue;
      const d = Math.hypot(a.x - u.x, a.z - u.z);
      if (d < bd) { bd = d; best = a; }
    }
    for (let i = 0; i < tanks.length; i++) {
      const tk = tanks[i]; if (tk.hp <= 0) continue;
      const d = Math.hypot(tk.x - u.x, tk.z - u.z);
      if (d < bd) { bd = d; best = tk; }
    }
    if (game.playerAlive && game.hp > 0) {
      const d = Math.hypot(CX - u.x, CZ - u.z);
      if (d < bd) { bd = d; best = playerV; }
    }
    return best;
  }
  function victimValid(v) {
    if (!v) return false;
    if (v === playerV) return game.playerAlive && game.hp > 0;
    if (v.ty === 'tank') return v.hp > 0;
    return v.st === 0;
  }

  function updateUnits(dt) {
    let alive = 0, drain = 0;
    const playing = state === 'playing';
    const breachedMode = game.breached && playing && !nuke.active;
    for (let t = 0; t < TYPE_KEYS.length; t++) {
      const ty = TYPE_KEYS[t], list = units[ty], im = unitIM[ty];
      for (let i = 0; i < list.length; i++) {
        const u = list[i];
        if (u.st === 2) {
          u.deadT += dt;
          if (state === 'title' && u.deadT > 2.2) { // recycle demo units
            list[i] = list[list.length - 1]; list.pop(); i--; continue;
          }
          const k = Math.min(1, u.deadT / 0.42), e = 1 - (1 - k) * (1 - k);
          const rxD = u.side * e * 1.5;
          const yyD = Math.sin(e * 1.5) * 0.24 * (ty === 'cav' ? 1.2 : 1);
          let sc = u.sc * (u.deadT > 6.3 ? Math.max(0, 1 - (u.deadT - 6.3) / 1.1) : 1);
          if (u.deadT > 6.3 && sc <= 0) {
            list[i] = list[list.length - 1]; list.pop(); i--; continue;
          }
          const gyD = groundH(u.x, u.z);
          writeMat(im, i, u.x, gyD + yyD, u.z, u.rot, rxD, sc);
          if (ty === 'banner') writeFlag(u, i, rxD, gyD + yyD);
          continue;
        }
        alive++;
        if (breachedMode) {
          // ── 돌파 후: 언덕 경사로 올라가 가장 가까운 아군/전차/사수를 직접 공격 ──
          u.tScan -= dt;
          if (u.tScan <= 0 || !victimValid(u.victim)) { u.tScan = rand(0.35, 0.7); u.victim = findVictim(u); }
          const v = u.victim;
          if (v) {
            const tx = v.x, tz = v.z;
            const dx = tx - u.x, dz = tz - u.z, dd = Math.hypot(dx, dz) || 1e-3;
            const reach = v.ty === 'player' ? 3.2 : v.ty === 'tank' ? 3.6 : 1.5 + u.rad * 0.35 + (v.rad || 0.4) * 0.6;
            const fx = dx / dd, fz = dz / dd;
            if (dd > reach) {
              const gyS = groundH(u.x, u.z);
              const sp = u.sp * (gyS > 0.4 ? 0.7 : 1.06) * ((u.r > R_WIRE_A - 0.4 && u.r < R_WIRE_B + 0.4) ? 0.55 : 1);
              u.x += fx * sp * dt; u.z += fz * sp * dt;
              u.st = 0;
            } else {
              u.st = 1;
              u.atkCd -= dt;
              if (u.atkCd <= 0 && playing && !nuke.active) {
                u.atkCd = 0.95 + rand(0, 0.15);
                u.lunge = 1;
                if (v.ty === 'player') hurtPlayer(u.dmg * 7.0);
                else if (v.ty === 'tank') hurtTank(v, u.dmg * 6.0);
                else hurtAlly(v, u.dmg * 8.5);
              }
            }
            u.rot = Math.atan2(-fx, -fz);
            const pl = toPolar(u.x, u.z); u.r = Math.max(1.4, pl.r); u.thV = pl.th; u.th = pl.th;
          } else {
            // 표적 없음: 참호 중심으로 돌진
            if (u.r > 3.4) { let sp = u.sp; if (u.r > R_WIRE_A - 0.4 && u.r < R_WIRE_B + 0.4) sp *= 0.3; u.r = Math.max(3.4, u.r - sp * dt); }
            u.x = polarX(u.r, u.th); u.z = polarZ(u.r, u.th); u.rot = Math.PI - u.th; u.st = u.r <= 3.45 ? 1 : 0;
          }
        } else {
          // advance (polar, toward the line) — v4: 방진 격자(lat m)를 유지한 거의 직선 전력 질주
          if (u.lat) u.th = clamp(u.lat / Math.max(4, u.r), -1.52, 1.52);
          if (u.r > u.rStop) {
            let sp = u.sp;
            if (u.r > R_WIRE_A - 0.4 && u.r < R_WIRE_B + 0.4) sp *= (ty === 'cav' ? 0.48 : 0.26);
            u.r -= sp * dt;
            if (u.r <= u.rStop) { u.r = u.rStop; if (u.st === 0) { u.st = 1; u.ph = 0; } }
          } else if (u.st === 0) { u.st = 1; }
          if (u.st === 1) {
            if (playing && !nuke.active) drain += u.dmg;
          }
          u.thV = u.th + (u.wob ? Math.sin(wsTime * 1.15 + u.ph * 0.45) * u.wob : 0);
          u.x = CX + Math.sin(u.thV) * u.r; u.z = CZ - Math.cos(u.thV) * u.r;
          u.rot = Math.PI - u.thV;
        }
        // v4.1 animation — 느려진 진격 속도(보병 2.35~2.55·기병 4.45m/s)에 맞춰 스트라이드를 8.5~9.5rad/s로 묶어
        // 바운스·앞기울임을 조금 줄이되 리드미컬한 전열 구보 느낌은 그대로 살린다(느릿한 걷기 아님)
        u.ph += dt * (u.st === 1 ? 8.5 : clamp(u.sp * (ty === 'cav' ? 2.0 : 3.4), 8.5, 9.5));
        let rx, yy;
        if (u.st === 1) {
          if (u.lunge > 0) u.lunge = Math.max(0, u.lunge - dt * 4);
          rx = -0.07 + Math.sin(u.ph * 1.9) * 0.16 - u.lunge * 0.45; yy = Math.abs(Math.sin(u.ph)) * 0.02 + u.lunge * 0.12;
        } else if (ty === 'cav') {
          // 기병 돌격: 솟는 바운스 + 낮게 깔고 내달리는 전진 기울임
          yy = Math.abs(Math.sin(u.ph)) * 0.20;
          rx = -0.19 + Math.sin(u.ph) * 0.15;
        } else {
          // 보병 전열 구보: 0.12m 바운스 + 12도 전진 수그림 + 리드미컬한 몸 흔들림
          yy = Math.abs(Math.sin(u.ph)) * 0.12;
          rx = -0.21 + Math.sin(u.ph) * 0.15;
        }
        u.rx = rx;
        const gy = groundH(u.x, u.z);
        writeMat(im, i, u.x, gy + yy, u.z, u.rot, rx, u.sc);
        if (ty === 'banner') writeFlag(u, i, rx, gy + yy);
      }
      im.count = list.length;
      im.instanceMatrix.needsUpdate = true;
      if (ty === 'banner') { flagIM.count = list.length; flagIM.instanceMatrix.needsUpdate = true; }
    }
    activeAlive = alive;
    return drain;
  }

  function writeFlag(u, i, rx, yAbs) {
    flagUnit.position.set(u.x, yAbs == null ? 0 : yAbs, u.z);
    flagUnit.rotation.set(rx, u.rot, 0, 'YXZ');
    flagUnit.scale.setScalar(u.sc);
    flagUnit.updateMatrix();
    flagOff.rotation.y = Math.sin(wsTime * 2.3 + u.ph) * 0.24;
    flagOff.updateMatrix();
    tmpM.multiplyMatrices(flagUnit.matrix, flagOff.matrix);
    flagIM.setMatrixAt(i, tmpM);
  }

  // ═════════════════════ 아군 · RTS 분대 시스템 (v2) ═════════════════════
  let rtsDirty = true;
  let rtsSig = '';
  let lastRtsRefresh = 0;
  function wrapA(a) { return Math.atan2(Math.sin(a), Math.cos(a)); }

  function makeSquad(ty) {
    const id = ++game.squadSeq;
    const base = ty === 'rifle' ? '소총분대' : ty === 'mg' ? '기관총조' : ty === 'mortar' ? '박격포조' : '전차';
    const short = (ty === 'rifle' ? '소총' : ty === 'mg' ? '기관' : ty === 'mortar' ? '박격' : '전차') + ' ' + id;
    const sq = {
      id: id, ty: ty, name: base + ' ' + id, short: short,
      members: [], tank: null, hold: false, goal: null, atk: null, focus: null, atkPt: null, selected: false
    };
    squads.push(sq); rtsDirty = true;
    return sq;
  }
  function makeAlly(sq, ty, x, z) {
    const T = ALLY_TYPES[ty];
    const dx = x - CX, dz = z - CZ, dl = Math.hypot(dx, dz) || 1;
    const a = {
      sq: sq, ty: ty, st: 0, x: x, z: z, gx: x, gz: z, hasGoal: false,
      rot: Math.atan2(-dx / dl, -dz / dl), hp: T.hp, max: T.hp, rad: T.rad, sc: rand(0.94, 1.06),
      tgtU: null, tgtP: null, tScan: rand(0, 0.5), fireT: rand(0.2, 1.2), moving: false,
      deadT: 0, fall: Math.random() < 0.5 ? -1 : 1, ph: Math.random() * 6.28, walk: Math.random() * 6.28, hitFlash: 0
    };
    allies.push(a); sq.members.push(a);
    return a;
  }
  function removeAlly(a) {
    const sq = a.sq;
    if (sq) { const ix = sq.members.indexOf(a); if (ix >= 0) sq.members.splice(ix, 1); }
    rtsDirty = true;
  }
  function squadAliveCount(sq) {
    if (sq.ty === 'tank') return (sq.tank && sq.tank.hp > 0) ? 1 : 0;
    let n = 0;
    for (let i = 0; i < sq.members.length; i++) if (sq.members[i].st === 0) n++;
    return n;
  }
  function squadMaxCount(sq) { return sq.ty === 'tank' ? 1 : (sq.ty === 'rifle' ? 6 : 2); }
  function squadHpRatio(sq) {
    if (sq.ty === 'tank') { const tk = sq.tank; return (tk && tk.max) ? Math.max(0, tk.hp / tk.max) : 0; }
    let s = 0, m = 0;
    for (let i = 0; i < sq.members.length; i++) { const a = sq.members[i]; s += Math.max(0, a.hp); m += a.max; }
    return m ? s / m : 0;
  }
  function squadCenter(sq) {
    if (sq.ty === 'tank') { const tk = sq.tank; return tk ? { x: tk.x, z: tk.z } : null; }
    let n = 0, sx = 0, sz = 0;
    for (let i = 0; i < sq.members.length; i++) { const a = sq.members[i]; if (a.st === 0) { sx += a.x; sz += a.z; n++; } }
    if (!n) return null;
    return { x: sx / n, z: sz / n };
  }
  function selectedLivingSquads() { return squads.filter(s => s.selected && squadAliveCount(s) > 0); }
  function alliesAliveCount() { let n = 0; for (let i = 0; i < allies.length; i++) if (allies[i].st === 0) n++; return n; }
  function livingTanks() { let n = 0; for (let i = 0; i < tanks.length; i++) if (tanks[i].hp > 0) n++; return n; }
  function survivingForces() { return alliesAliveCount() + livingTanks(); }

  function deployStart() {
    // v4 밸런스: 시작 아군은 소총수 1분대(6명)뿐 — 기관·박격·전차·추가 분대는 지원 포인트로 증원(최대 보병 18 / 전차 2)
    const sq = makeSquad('rifle');
    const pts = [[-0.15, 23.6], [0.0, 23.4], [0.15, 23.6], [-0.075, 24.6], [0.075, 24.6], [0.0, 22.4]];
    for (const pt of pts) {
      const p = fromPolar(pt[1], pt[0]);
      makeAlly(sq, 'rifle', p.x + rand(-0.25, 0.25), p.z + rand(-0.25, 0.25));
    }
  }

  function hurtAlly(a, dmg) {
    if (!a || a.st !== 0) return;
    if (a.sq && a.sq.hold) dmg *= 0.65;
    a.hp -= dmg; a.hitFlash = 1;
    const gy = groundH(a.x, a.z);
    smokeP.spawn({ x: a.x + rand(-0.2, 0.2), y: gy + 1.1, z: a.z + rand(-0.2, 0.2), vx: rand(-1, 1), vy: rand(0.4, 1.4), vz: rand(-1, 1), life: 0.4, s0: 0.3, s1: 1.0, c0: [0.45, 0.12, 0.08], c1: [0.35, 0.1, 0.07], a0: 0.6, drag: 0.9 });
    if (a.hp <= 0) {
      a.hp = 0; a.st = 2; a.deadT = 0; a.fall = Math.random() < 0.5 ? -1 : 1; a.hasGoal = false;
      game.alliesLost++;
      A.hurt();
      const sq = a.sq;
      if (sq && squadAliveCount(sq) === 0) toast(sq.name + ' 전멸!');
      rtsDirty = true;
    }
  }

  function hurtTank(tk, dmg) {
    if (!tk || tk.hp <= 0) return;
    if (tk.sq && tk.sq.hold) dmg *= 0.8;
    tk.hp -= dmg;
    if (tk.hp <= 0) { tk.hp = 0; destroyTank(tk); }
  }
  function destroyTank(tk) {
    const ix = tanks.indexOf(tk);
    if (ix < 0) return;
    fxExplosion(tk.x, tk.z, 'arty'); fxExplosion(tk.x + rand(-2, 2), tk.z + rand(-2, 2), 'arty');
    toast('아군 전차 격파!');
    A.explode('arty', 0.7);
    tanks.splice(ix, 1);
    disposeGroup(tk.tk.group);
    if (tk.sq) { tk.sq.tank = null; tk.sq.selected = false; }
    rtsDirty = true;
  }

  function hurtPlayer(dmg) {
    if (state !== 'playing' || !game.playerAlive || nuke.active) return;
    game.hp = Math.max(0, game.hp - dmg);
    trauma = Math.min(1, trauma + 0.22);
    el.fxHurt.classList.remove('on'); void el.fxHurt.offsetWidth; el.fxHurt.classList.add('on');
    A.hurt();
    if (game.hp <= 0) playerDown();
  }
  function playerDown() {
    if (!game.playerAlive) return;
    game.playerAlive = false; game.hp = 0; game.firing = false; playerV.st = 2;
    document.body.classList.add('gunner-down');
    A.alarm();
    if (survivingForces() > 0) {
      banner('사수 쓰러졌다!', '남은 병력을 이어서 지휘하라', '');
      toast('사수 전투불능 — 지휘 뷰에서 남은 병력을 지휘');
      setMode('cmd', 0.8);
    } else {
      banner('사수 쓰러졌다!', '아군 전력 전멸', '');
      gameOver('wiped');
    }
  }

  function onBreach() {
    if (game.breached) return;
    game.breached = true;
    document.body.classList.add('breached');
    banner('⚠ 방어선 붕괴!', '고대 대군이 참호로 쏟아져 들어온다 — 전 병력 교전!', 'nuke');
    toast('방어선 붕괴! 돌파당했다 — 아군 병사·사수가 직접 교전한다');
    A.alarm();
    trauma = Math.min(1, trauma + 0.6);
  }

  function selectSquad(sq, additive) {
    if (!sq) return;
    if (!additive) { for (let i = 0; i < squads.length; i++) squads[i].selected = false; }
    sq.selected = additive ? !sq.selected : true;
    rtsDirty = true;
    A.click();
  }
  function selectByFilter(f) {
    let n = 0;
    for (let i = 0; i < squads.length; i++) {
      const s = squads[i];
      const ok = squadAliveCount(s) > 0 && (f === 'all' || (f === 'inf' && s.ty === 'rifle') || (f === 'heavy' && (s.ty === 'mg' || s.ty === 'mortar')) || (f === 'tank' && s.ty === 'tank'));
      s.selected = ok; if (ok) n++;
    }
    rtsDirty = true;
    toast(f === 'all' ? '전체 분대 선택 (' + n + '개 부대)' : (f === 'inf' ? '보병 분대' : f === 'heavy' ? '중화기조' : '전차') + ' 선택 (' + n + '개 부대)');
    A.click();
  }
  function toggleHold() {
    const sel = selectedLivingSquads();
    if (!sel.length) { toast('먼저 분대를 선택하세요'); return; }
    const turnOn = !sel.every(s => s.hold);
    for (let i = 0; i < sel.length; i++) {
      const s = sel[i];
      s.hold = turnOn;
      if (turnOn) {
        s.goal = null; s.atk = null; s.atkPt = null; s.focus = null;
        for (let k = 0; k < s.members.length; k++) s.members[k].hasGoal = false;
        if (s.tank) s.tank.goal = null;
      }
    }
    toast(turnOn ? '🛡 진지 사수(Hold) — 선택 부대가 현재 위치를 고수합니다' : '홀드 해제 — 이동 명령 가능');
    A.click(); rtsDirty = true;
  }

  function setSquadGoal(sq, px, pz, atk, focusUnit) {
    sq.goal = { x: px, z: pz };
    sq.atk = !!atk;
    sq.focus = focusUnit || null;
    sq.atkPt = atk ? { x: px, z: pz } : null;
    if (sq.ty === 'tank') {
      const tk = sq.tank; if (!tk || tk.hp <= 0) return;
      const c = clampPolar(px, pz, 17, 138);
      tk.goal = { x: c.x, z: c.z };
      tk.tyaw = Math.atan2(-(c.x - tk.x), -(c.z - tk.z));
      return;
    }
    const c = squadCenter(sq);
    if (!c) return;
    const dx = px - c.x, dz = pz - c.z, dl = Math.hypot(dx, dz) || 1;
    const fx = dx / dl, fz = dz / dl;
    const rx = -fz, rz = fx;
    const alive = sq.members.filter(a => a.st === 0);
    for (let k = 0; k < alive.length; k++) {
      const a = alive[k];
      let ox, oz;
      if (sq.ty === 'rifle') { const col = (k % 3) - 1, row = Math.floor(k / 3); ox = rx * col * 1.7 - fx * row * 1.6; oz = rz * col * 1.7 - fz * row * 1.6; }
      else { ox = rx * (k === 0 ? -1.25 : 1.25); oz = rz * (k === 0 ? -1.25 : 1.25); }
      const gp = clampPolar(px + ox, pz + oz, 2.2, 150);
      a.gx = gp.x; a.gz = gp.z; a.hasGoal = true;
    }
  }
  function orderSelected(px, pz, atk, focusUnit) {
    const sel = selectedLivingSquads();
    if (!sel.length) { toast('분대를 먼저 선택하세요'); return 0; }
    const p = clampPolar(px, pz, 3, 140);
    for (let i = 0; i < sel.length; i++) { sel[i].hold = false; setSquadGoal(sel[i], p.x, p.z, atk, focusUnit); }
    game.orderPing = { x: p.x, z: p.z, t: 0, atk: !!atk };
    rings.spawn(p.x, p.z, 0.8, atk ? 7.5 : 5.5, 0.75, atk ? 0xff5a3c : 0x7dff9a, 0.9, false, groundH(p.x, p.z) + 0.25);
    A.click();
    rtsDirty = true;
    return sel.length;
  }

  function buildSquad(ty) {
    if (state !== 'playing' || nuke.active) return false;
    const B = BUILDS[ty];
    if (ty === 'tank') {
      if (tanks.length >= MAX_TANKS) { toast('전차 정원 가득 (' + tanks.length + '/' + MAX_TANKS + ') — 더 이상 투입할 수 없습니다'); A.click(); return false; }
    } else {
      const infAlive = alliesAliveCount();
      if (infAlive >= MAX_INFANTRY) { toast('아군 정원 가득 (' + infAlive + '/' + MAX_INFANTRY + ') — 더 이상 증원할 수 없습니다'); A.click(); return false; }
      if (infAlive + B.n > MAX_INFANTRY) { toast('아군 정원 초과 — 남은 자리 ' + (MAX_INFANTRY - infAlive) + '명 (필요 ' + B.n + '명)'); A.click(); return false; }
    }
    if (game.points < B.cost) { toast(B.name + ' — 지원 포인트 부족 (필요 ' + B.cost + 'p · 보유 ' + Math.floor(game.points) + 'p)'); A.click(); return false; }
    game.points -= B.cost;
    let sq = null;
    if (ty === 'tank') {
      sq = spawnTank(rand(-0.12, 0.12), 30.5);
    } else {
      sq = makeSquad(ty);
      const n = B.n;
      const baseR = ty === 'rifle' ? 9.5 : ty === 'mg' ? 10.5 : 13.5;
      for (let k = 0; k < n; k++) {
        const col = ty === 'rifle' ? (k % 3) - 1 : (k === 0 ? -1 : 1);
        const row = ty === 'rifle' ? Math.floor(k / 3) : 0;
        const p = fromPolar(baseR + row * 1.3, col * 0.085 + rand(-0.015, 0.015));
        makeAlly(sq, ty, p.x, p.z);
      }
      const rally = fromPolar(22.5, clamp(rand(-0.25, 0.25), -1.5, 1.5));
      setSquadGoal(sq, rally.x, rally.z, false, null);
    }
    for (let i = 0; i < squads.length; i++) squads[i].selected = false;
    if (sq) sq.selected = true;
    rtsDirty = true;
    toast(B.name + ' 증원 완료 (−' + B.cost + 'p) — 지도를 탭해 이동·공격 명령');
    A.click();
    return true;
  }

  function pickSquadAt(cx, cy) {
    let best = null, bd = 30;
    for (let s = 0; s < squads.length; s++) {
      const sq = squads[s];
      if (squadAliveCount(sq) <= 0) continue;
      if (sq.ty === 'tank') {
        const tk = sq.tank; if (!tk) continue;
        const p = proj(tk.x, groundH(tk.x, tk.z) + 1.2, tk.z);
        const d = Math.hypot(p.x - cx, p.y - cy);
        if (d < bd + 10) { bd = d; best = sq; }
      } else {
        for (let i = 0; i < sq.members.length; i++) {
          const a = sq.members[i]; if (a.st !== 0) continue;
          const p = proj(a.x, groundH(a.x, a.z) + 1.2, a.z);
          const d = Math.hypot(p.x - cx, p.y - cy);
          if (d < bd) { bd = d; best = sq; }
        }
      }
    }
    return best;
  }
  function enemyNearPoint(x, z, rad) {
    let best = null, bd = rad;
    for (let t = 0; t < TYPE_KEYS.length; t++) {
      const list = units[TYPE_KEYS[t]];
      for (let i = 0; i < list.length; i++) {
        const u = list[i]; if (u.st === 2) continue;
        const d = Math.hypot(u.x - x, u.z - z);
        if (d < bd) { bd = d; best = { u: u, ty: TYPE_KEYS[t], d: d }; }
      }
    }
    return best;
  }

  // 지휘 뷰 지도 탭/클릭/우클릭 → 지원 스킬 조준이 최우선, 그 다음 선택/명령
  function cmdTap(clientX, clientY, right) {
    if (game.armed && right) { cancelSupportAim(); return; }   // 우클릭 = 무장 취소
    const g = screenToGround(clientX, clientY);
    if (game.armed) {
      if (!g) return;
      const a = game.armed;
      if (a === 'carpet') {
        // v4.1: 짧은 탭 — 현재 각도·길이 유지한 채 띠 중심만 그 지점으로 즉시 이동
        carpetTapMove(g.x, g.z);
        A.click();
        return;
      }
      if (trySupport(a, g.x, g.z)) { game.armed = null; updateArmUI(); armCache = null; updateArmClasses(); }
      return;
    }
    const hitE = g ? enemyNearPoint(g.x, g.z, 9) : null;
    let sqHit = null;
    if (!right) sqHit = pickSquadAt(clientX, clientY);
    const sel = selectedLivingSquads();
    if (sqHit) {
      if (!hitE || !sel.length) { selectSquad(sqHit, false); return; }
      const c = squadCenter(sqHit);
      const dc = c ? Math.hypot(c.x - g.x, c.z - g.z) : 99;
      if (dc < hitE.d) { selectSquad(sqHit, false); return; }
    }
    if (!sel.length) { toast('분대 칩·병과 버튼으로 부대를 먼저 선택하세요'); return; }
    if (!g) return;
    if (hitE) {
      orderSelected(hitE.u.x, hitE.u.z, true, hitE.u);
      toast('⚔ 집중 공격 — ' + sel.length + '개 부대가 적에게 돌격!');
    } else {
      orderSelected(g.x, g.z, false, null);
      toast('➜ 이동 명령 — ' + sel.length + '개 부대');
    }
  }

  // ── 아군 표적 탐색 ──
  function pickAllyTarget(a) {
    const T = ALLY_TYPES[a.ty], sq = a.sq;
    const range = T.range;
    if (sq && sq.focus && sq.focus.st !== 2) {
      const fu = sq.focus, d = Math.hypot(fu.x - a.x, fu.z - a.z);
      if (d <= range) {
        if (a.ty === 'mortar') { a.tgtU = null; a.tgtP = { x: fu.x + rand(-2, 2), z: fu.z + rand(-2, 2) }; }
        else { a.tgtU = fu; a.tgtP = null; }
        return;
      }
    }
    if (a.ty === 'mortar') {
      if (sq && sq.atkPt) {
        const d = Math.hypot(sq.atkPt.x - a.x, sq.atkPt.z - a.z);
        if (d >= T.minR && d <= range) { a.tgtU = null; a.tgtP = { x: sq.atkPt.x + rand(-2.5, 2.5), z: sq.atkPt.z + rand(-2.5, 2.5) }; return; }
      }
      let bestC = null, bestScore = 0;
      const step = Math.max(1, Math.floor(activeAlive / 48));
      let idx = 0;
      for (let t = 0; t < TYPE_KEYS.length; t++) {
        const list = units[TYPE_KEYS[t]];
        for (let i = 0; i < list.length; i++) {
          const u = list[i]; if (u.st === 2) continue;
          idx++; if (idx % step) continue;
          const d = Math.hypot(u.x - a.x, u.z - a.z);
          if (d < T.minR || d > range) continue;
          let sc = 1;
          for (let t2 = 0; t2 < TYPE_KEYS.length; t2++) {
            const l2 = units[TYPE_KEYS[t2]];
            for (let j = 0; j < l2.length; j++) {
              const v = l2[j]; if (v.st === 2) continue;
              const dx = v.x - u.x, dz = v.z - u.z;
              if (dx * dx + dz * dz < 49) sc++;
            }
          }
          if (sc > bestScore) { bestScore = sc; bestC = { x: u.x + rand(-2, 2), z: u.z + rand(-2, 2) }; }
        }
      }
      a.tgtU = null; a.tgtP = bestC;
      return;
    }
    let best = null, bd = 1e9;
    for (let t = 0; t < TYPE_KEYS.length; t++) {
      const list = units[TYPE_KEYS[t]];
      for (let i = 0; i < list.length; i++) {
        const u = list[i]; if (u.st === 2) continue;
        const d = Math.hypot(u.x - a.x, u.z - a.z);
        if (d < bd && d <= range) { bd = d; best = u; }
      }
    }
    a.tgtU = best; a.tgtP = null;
  }

  function allyFireShot(a, T) {
    const u = a.tgtU; if (!u || u.st === 2) return;
    const uT = TYPES[u.ty];
    const gyA = groundH(a.x, a.z), gyU = groundH(u.x, u.z);
    const fx = -Math.sin(a.rot), fz = -Math.cos(a.rot);
    const fwd = a.ty === 'mg' ? 1.15 : 0.8;
    const mx = a.x + fx * fwd, my = gyA + (a.ty === 'mg' ? 1.08 : 1.2), mz = a.z + fz * fwd;
    const tx = u.x + rand(-0.25, 0.25), tz = u.z + rand(-0.25, 0.25), ty2 = gyU + uT.cy * u.sc * 0.85 + rand(-0.15, 0.25);
    const hit = Math.random() < T.acc;
    let ex = tx, ey = ty2, ez = tz;
    if (!hit) { ex += rand(-2.4, 2.4); ey = gyU + rand(0.05, 1.2); ez += rand(-2.4, 2.4); }
    tracers.fire(mx, my, mz, ex, ey, ez, 320, 9, 0.055);
    fireP.spawn({ x: mx, y: my, z: mz, life: 0.06, s0: a.ty === 'mg' ? 0.82 : 0.62, s1: 0.22, c0: [1, 0.92, 0.62], c1: [1, 0.55, 0.15], a0: 0.95 });
    game.allyShots++;
    A.allyShot();
    if (hit) {
      const dx = tx - mx, dz = tz - mz, dl = Math.hypot(dx, dz) || 1;
      hurtUnit(u, u.ty, T.dmg * rand(0.85, 1.15), dx / dl, dz / dl, ex, ey, ez, 'ally');
    }
  }

  function updateAllies(dt) {
    const playing = state === 'playing' && !nuke.active;
    for (let i = allies.length - 1; i >= 0; i--) {
      const a = allies[i];
      const T = ALLY_TYPES[a.ty];
      if (a.st === 2) {
        a.deadT += dt;
        if (a.deadT > 14) { removeAlly(a); allies.splice(i, 1); }
        continue;
      }
      if (a.hitFlash > 0) a.hitFlash = Math.max(0, a.hitFlash - dt * 3);
      if (a.hasGoal) {
        const dx = a.gx - a.x, dz = a.gz - a.z, dd = Math.hypot(dx, dz);
        if (dd < 0.45) a.hasGoal = false;
        else {
          const stp = Math.min(dd, T.sp * dt);
          a.x += dx / dd * stp; a.z += dz / dd * stp;
          a.moving = true;
          a.walk += dt * T.sp * 2.4;
          a.rot += wrapA(Math.atan2(-dx, -dz) - a.rot) * Math.min(1, dt * 9);
        }
      } else a.moving = false;
      a.tScan -= dt;
      if (a.tScan <= 0) { a.tScan = rand(0.28, 0.5); pickAllyTarget(a); }
      if (a.tgtU && a.tgtU.st === 2) { a.tgtU = null; a.tScan = 0; }
      const hasT = a.ty === 'mortar' ? !!a.tgtP : !!a.tgtU;
      if (hasT && !a.hasGoal) {
        let tx, tz;
        if (a.ty === 'mortar') { tx = a.tgtP.x; tz = a.tgtP.z; } else { tx = a.tgtU.x; tz = a.tgtU.z; }
        const dx = tx - a.x, dz = tz - a.z;
        if (dx * dx + dz * dz > 0.01) a.rot += wrapA(Math.atan2(-dx, -dz) - a.rot) * Math.min(1, dt * 7);
      }
      if (playing && hasT) {
        a.fireT -= dt;
        if (a.ty === 'mortar') {
          if (a.fireT <= 0) {
            const dx = a.tgtP.x - a.x, dz = a.tgtP.z - a.z;
            const d = Math.hypot(dx, dz);
            if (d >= T.minR * 0.8 && d <= T.range * 1.05) {
              a.fireT = (1 / T.rate) * rand(0.85, 1.2);
              const fx = -Math.sin(a.rot), fz = -Math.cos(a.rot);
              const gy = groundH(a.x, a.z);
              const spread = Math.random() < T.acc ? 1.2 : 4.5;
              const ang = Math.random() * TAU, rr = Math.random() * spread;
              fireMortarShell(a.x + fx * 0.7, gy + 1.05, a.z + fz * 0.7, a.tgtP.x + Math.cos(ang) * rr, a.tgtP.z + Math.sin(ang) * rr);
              game.allyShots++;
              A.whistle();
            } else { a.fireT = 0.4; a.tScan = 0; }
          }
        } else if (a.tgtU) {
          const dx = a.tgtU.x - a.x, dz = a.tgtU.z - a.z;
          if (dx * dx + dz * dz <= T.range * T.range) {
            if (a.fireT <= 0) {
              a.fireT = (1 / T.rate) * rand(0.82, 1.22);
              allyFireShot(a, T);
            }
          }
        }
      }
      a.ph += dt * (a.moving ? 7 : 1.5);
    }
    // InstancedMesh 렌더
    for (let k = 0; k < ALLY_KEYS.length; k++) {
      const ty = ALLY_KEYS[k], im = allyIM[ty];
      let wi = 0;
      for (let i = 0; i < allies.length; i++) {
        const a = allies[i]; if (a.ty !== ty) continue;
        if (wi >= ALLY_TYPES[ty].cap) break;
        const gy = groundH(a.x, a.z);
        if (a.st === 2) {
          const kk = Math.min(1, a.deadT / 0.42), e = 1 - (1 - kk) * (1 - kk);
          const sc = a.sc * (a.deadT > 11.5 ? Math.max(0, 1 - (a.deadT - 11.5) / 2.2) : 1);
          writeMat(im, wi++, a.x, gy + 0.02, a.z, a.rot, a.fall * e * 1.5, sc);
        } else {
          const bob = a.moving ? Math.abs(Math.sin(a.walk)) * 0.055 : Math.sin(a.ph) * 0.008;
          writeMat(im, wi++, a.x, gy + bob, a.z, a.rot, a.moving ? -0.06 : -0.03, a.sc);
        }
      }
      im.count = wi; im.instanceMatrix.needsUpdate = true;
    }
  }

  // ── RTS 바 UI ──
  function updateLayoutVars() {
    const bh = el.hudBottom ? el.hudBottom.offsetHeight : 0;
    const rh = (el.rtsBar && !el.rtsBar.classList.contains('hidden')) ? el.rtsBar.offsetHeight : 0;
    document.documentElement.style.setProperty('--hud-bh', bh + 'px');
    document.documentElement.style.setProperty('--rts-h', rh + 'px');
  }
  function updateRtsBar(force) {
    const show = state === 'playing' && mode === 'cmd' && !nuke.active;
    if (hudCache.rtsShow !== show) {
      hudCache.rtsShow = show;
      el.rtsBar.classList.toggle('hidden', !show);
      updateLayoutVars();
    }
    if (!show) return;
    const now = performance.now();
    if (!force && now - lastRtsRefresh < 200) return;
    lastRtsRefresh = now;
    const sig = squads.length + '|' + squads.map(s => (s.selected ? 1 : 0) + (s.hold ? 1 : 0) + squadAliveCount(s) + Math.round(squadHpRatio(s) * 20)).join(',') + '|' + Math.floor(game.points / 10) + '|' + tanks.length + '|' + alliesAliveCount() + '|' + (game.playerAlive ? 0 : 1);
    if (!force && sig === rtsSig) return;
    rtsSig = sig;
    let html = '';
    for (let i = 0; i < squads.length; i++) {
      const sq = squads[i];
      const alive = squadAliveCount(sq), maxN = squadMaxCount(sq), hp = Math.round(squadHpRatio(sq) * 100);
      const dead = alive <= 0;
      const glyph = sq.ty === 'rifle' ? 'R' : sq.ty === 'mg' ? 'MG' : sq.ty === 'mortar' ? 'M' : 'TK';
      html += '<button class="sq-chip' + (sq.selected ? ' sel' : '') + (sq.hold ? ' hold' : '') + (dead ? ' dead' : '') + '" data-sq="' + sq.id + '" data-ty="' + sq.ty + '">' +
        '<i>' + glyph + '</i><span>' + sq.short + '</span><b>' + alive + '/' + maxN + '</b><span class="holdtag">HOLD</span>' +
        '<u class="hp"><i style="width:' + hp + '%;background:' + (hp > 50 ? '#9fe07a' : hp > 25 ? '#ffcf5a' : '#ff5a3c') + '"></i></u></button>';
    }
    el.rtsChips.innerHTML = html || '<div class="rts-empty">아군 부대 없음 — 아래 증원 버튼으로 투입</div>';
    const sel = selectedLivingSquads();
    const holdOn = sel.length > 0 && sel.every(s => s.hold);
    el.rtsHold.classList.toggle('on', holdOn);
    const bldBtns = el.rtsBuild.querySelectorAll('.rts-btn');
    const infAliveNow = alliesAliveCount();
    for (let i = 0; i < bldBtns.length; i++) {
      const b = bldBtns[i];
      const ty = b.dataset.build, B = BUILDS[ty];
      const full = ty === 'tank' ? (tanks.length >= MAX_TANKS) : (infAliveNow + B.n > MAX_INFANTRY);
      b.classList.toggle('off', game.points < B.cost || full);
      b.classList.toggle('full', full);
      b.setAttribute('aria-disabled', (game.points < B.cost || full) ? 'true' : 'false');
      const bt = b.querySelector('b');
      if (bt) { const tx = full ? '정원 가득' : (B.cost + 'p'); if (bt.textContent !== tx) bt.textContent = tx; }
      b.title = full
        ? (ty === 'tank' ? ('전차 정원 가득 (' + tanks.length + '/' + MAX_TANKS + ')') : ('아군 정원 가득 (' + infAliveNow + '/' + MAX_INFANTRY + ')'))
        : ('증원 ' + B.cost + 'p');
    }
    updateLayoutVars();
  }

  // ───────────────────────── explosions / FX ─────────────────────────
  function fxExplosion(x, z, cause) {
    const K = cause === 'naval' ? 2.3 : cause === 'bomb' ? 1.35 : cause === 'tank' ? 0.82 : 1.0;
    const R = cause === 'naval' ? 18 : cause === 'bomb' ? 8.5 : cause === 'tank' ? 5.5 : 6;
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
    blastI = Math.max(blastI, cause === 'naval' ? 16 : cause === 'bomb' ? 10 : 6.5);
    const d = Math.hypot(x - camera.position.x, z - camera.position.z) + (mode === 'cmd' ? 40 : 0);
    trauma = Math.min(1, trauma + clamp(1 - d / (cause === 'naval' ? 330 : 130), 0, 1) * (cause === 'naval' ? 0.95 : cause === 'bomb' ? 0.32 : 0.24));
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
  // v4.2: 화기 교체 (M1919A4 ↔ MG 42 ↔ M2 .50) — 3D 모델 교체 + 탄띠 교체 + 짧은 볼트 작동
  function updateWeaponUI() {
    for (let i = 0; i < wpnBtns.length; i++) {
      const b = wpnBtns[i], on = b.dataset.w === curWid;
      b.classList.toggle('on', on);
      b.setAttribute('aria-pressed', on ? 'true' : 'false');
    }
    document.body.dataset.weapon = curWid;
  }
  function setWeapon(id, force) {
    if (!WEAPONS[id] || id === curWid) return false;
    if (!force && (state !== 'playing' || nuke.active || !game.playerAlive)) return false;
    curWid = id;
    for (let i = 0; i < WEAPON_ORDER.length; i++) gunModels[WEAPON_ORDER[i]].group.visible = WEAPON_ORDER[i] === id;
    const W = curW();
    game.reloading = false; game.reloadT = 0;
    game.ammo = W.ammoMax;
    game.fireAcc = 0;
    swapT = W.swapT;
    autoState.heatHold = false;
    game.weaponSwaps = (game.weaponSwaps || 0) + 1;
    if (A.bolt) A.bolt(); else A.click();
    if (state === 'playing') toast('🔫 ' + W.full + ' — ' + W.tag + ' · 탄띠 ' + W.ammoMax + '발');
    updateWeaponUI();
    return true;
  }
  function startReload(manual) {
    if (game.reloading || nuke.active || state !== 'playing') return;
    const W = curW();
    if (manual && game.ammo >= W.ammoMax) return;
    game.reloading = true; game.reloadT = W.reloadT;
    A.reload();
    toast('탄띠 교체 중… (' + W.reloadT.toFixed(1) + '초)');
  }

  function shootOnce() {
    const W = curW();
    game.ammo--; game.shots++;
    if (!game.shotsBy) game.shotsBy = { m1919: 0, mg42: 0, m2: 0 };
    game.shotsBy[curWid] = (game.shotsBy[curWid] || 0) + 1;
    // v4: 사격 방향은 카메라가 아니라 항상 거너의 조준각(aim.yaw/pitch)에서 나온다 — 지휘 뷰에서도 AI 자동 사격이 가능
    const cp0 = Math.cos(aim.pitch), sp0 = Math.sin(aim.pitch);
    const fwdX = -Math.sin(aim.yaw) * cp0, fwdY = sp0, fwdZ = -Math.cos(aim.yaw) * cp0;
    // right = Ry(yaw)·(1,0,0), up = right × forward
    const rx = Math.cos(aim.yaw), rz = -Math.sin(aim.yaw);
    const upx = -rz * fwdY, upy = rz * fwdX - rx * fwdZ, upz = rx * fwdY;
    // normalize up (right is unit, forward unit → cross is unit)
    // 정조준 확대 중에는 탄퍼짐이 배율에 따라 줄어 정밀 사격
    const zk = Math.max(1, zoom.cur);
    const sy = ((Math.random() - 0.5) * 0.0078) / zk, sp = ((Math.random() - 0.5) * 0.0068) / zk;

    curGun().muzzle.getWorldPosition(muzzleWorld);
    const ox = muzzleWorld.x, oy = muzzleWorld.y, oz = muzzleWorld.z;
    // converge at aim point 46m ahead of the gunner's eye (hill top)
    let dx = CX + fwdX * 46 - ox, dy = (HILL_H + EYE) + fwdY * 46 - oy, dz = CZ + fwdZ * 46 - oz;
    let l = Math.hypot(dx, dy, dz) || 1; dx /= l; dy /= l; dz /= l;
    // spread
    dx += fwdX * 0 + rx * sy + upx * sp; dy += upy * sp; dz += rz * sy + upz * sp;
    l = Math.hypot(dx, dy, dz) || 1; dx /= l; dy /= l; dz /= l;

    const hits = raycastUnitsMulti(ox, oy, oz, dx, dy, dz, 420, W.pierce);
    let tEnd = 320;
    if (hits.length) {
      tEnd = hits[hits.length - 1].t; game.hits++;
      game.pierceHits = (game.pierceHits || 0) + hits.length;
      // v4.2: 화기별 관통·데미지 — M1919 3명 · MG 42 4명 · M2 .50 6명(뒤로 갈수록 화기별 폴오프)
      for (let k = 0; k < hits.length; k++) {
        const h = hits[k];
        hurtUnit(h.u, h.ty, W.dmg * (W.falloff[k] == null ? 0.6 : W.falloff[k]), dx, dz, ox + dx * h.t, oy + dy * h.t, oz + dz * h.t, 'mg');
      }
      const ret = el.reticle; ret.classList.remove('hit'); void ret.offsetWidth; ret.classList.add('hit');
      clearTimeout(retHitTO); retHitTO = setTimeout(() => ret.classList.remove('hit'), 150);
      if (zoom.cur > 1.08) { el.scope.classList.remove('hit'); void el.scope.offsetWidth; el.scope.classList.add('hit'); clearTimeout(scopeHitTO); scopeHitTO = setTimeout(() => el.scope.classList.remove('hit'), 160); }
    } else if (dy < -0.005) {
      tEnd = Math.min(tEnd, groundHitT(ox, oy, oz, dx, dy, dz, tEnd));
    }
    tracers.fire(ox, oy, oz, ox + dx * tEnd, oy + dy * tEnd, oz + dz * tEnd, W.tracerSpeed, W.tracerLen, W.tracerThick);
    // 총구 화염 — MG 42는 두 겹 번쩍, M2는 크고 진한 화구 + 연기
    flashS.spawn({ x: ox + dx * 0.25, y: oy + dy * 0.25, z: oz + dz * 0.25, s0: rand(W.flashS0[0], W.flashS0[1]), s1: rand(W.flashS1[0], W.flashS1[1]), c0: 0xffe6a0, c1: W.id === 'm2' ? 0xff7a1e : 0xff9a2a, dur: W.flashDur, a0: 1 });
    if (W.id === 'mg42') {
      flashS.spawn({ x: ox + dx * 0.42, y: oy + dy * 0.42, z: oz + dz * 0.42, s0: rand(0.5, 0.9), s1: rand(1.05, 1.5), c0: 0xfff2c0, c1: 0xffb030, dur: 0.045, a0: 0.9 });
    } else if (W.id === 'm2') {
      flashS.spawn({ x: ox + dx * 0.35, y: oy + dy * 0.35, z: oz + dz * 0.35, s0: 1.2, s1: 2.8, c0: 0xfff4d0, c1: 0xff5a14, dur: 0.09, a0: 0.95 });
      smokeP.spawn({ x: ox + dx * 0.5, y: oy + dy * 0.5, z: oz + dz * 0.5, vx: dx * 1.6 + rand(-0.4, 0.4), vy: rand(0.2, 0.8), vz: dz * 1.6 + rand(-0.4, 0.4), life: rand(0.5, 0.9), s0: 0.8, s1: 3.0, c0: [0.42, 0.4, 0.36], c1: [0.3, 0.29, 0.27], a0: 0.45, grav: -0.1, drag: 0.94, fin: 1 });
    }

    recoilP += W.recoilP + Math.random() * W.recoilPY; recoilY += (Math.random() - 0.5) * W.recoilY;
    gunKick = W.kick;
    casings.spawn(ox + rx * 0.12, oy + 0.02, oz + 0.25, rx * rand(1.8, 2.8) + rand(-0.4, 0.4), rand(1.4, 2.4), rz * rand(1.8, 2.8) + rand(-0.3, 0.3));
    game.heat += W.heatPerShot;
    if (game.heat > 100) game.heat = 100;
    // v4.2: 화기별 전용 사격음 — M1919 shot · MG 42 mg42Fire · M2 .50 m2Fire
    if (W.audio === 'mg42Fire' && A.mg42Fire) A.mg42Fire();
    else if (W.audio === 'm2Fire' && A.m2Fire) A.m2Fire();
    else A.shot();
  }

  function updateMG(dt) {
    if (state !== 'playing') return;
    const W = curW();
    if (swapT > 0) swapT = Math.max(0, swapT - dt);
    if (game.reloading) {
      game.reloadT -= dt;
      if (game.reloadT <= 0) { game.reloading = false; game.ammo = W.ammoMax; A.click(); }
    }
    const wantFire = game.firing || autoState.wantFire;
    const canFire = (mode === 'fp' || aiPlayOn) && game.playerAlive && wantFire && !nuke.active && !game.reloading && !game.overheated && game.ammo > 0 && swapT <= 0;
    if (canFire) {
      game.fireAcc += dt * W.rate;
      let guard = 0;
      while (game.fireAcc >= 1 && guard++ < 6) {
        game.fireAcc -= 1;
        if (game.ammo <= 0 || game.overheated || game.reloading) break;
        shootOnce();
        if (game.heat >= 100) { game.overheated = true; A.overheat(); toast('총열 과열! — 냉각 대기'); break; }
      }
    } else {
      game.fireAcc = 0;
    }
    if (!canFire) {
      game.heat = Math.max(0, game.heat - (game.overheated ? W.overheatCoolRate : W.coolRate) * dt);
      if (game.overheated && game.heat <= W.resumeHeat) { game.overheated = false; toast('총열 냉각 완료 — 사격 재개'); }
    }
    if (game.ammo <= 0 && !game.reloading && !nuke.active && swapT <= 0) startReload();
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
    return clampPolar(x, z, 30, 260);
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

  // v4: 함포 사격 — 전함 16인치 주포 6발이 지평선 너머에서 고각 낙하(하강 휘파람 → 대형 폭발)
  function navalImpact(x, z) {
    blastAt(x, z, NAVAL_KILL_R, NAVAL_HURT_R, 140, 'naval');
    // 흑갈색 흙기둥 — 대지가 솟구치는 높은 기둥
    for (let i = 0; i < 26; i++) {
      const a = Math.random() * TAU, rr = Math.random() * 4.5;
      smokeP.spawn({ x: x + Math.cos(a) * rr, y: rand(0.5, 2.0), z: z + Math.sin(a) * rr, vx: Math.cos(a) * rand(0.6, 2.6), vy: rand(11, 27), vz: Math.sin(a) * rand(0.6, 2.6), life: rand(2.6, 4.6), s0: rand(2.4, 4.0), s1: rand(11, 18), c0: [0.23, 0.18, 0.12], c1: [0.34, 0.28, 0.2], a0: 0.9, grav: 5.5, drag: 0.965, fin: 1 });
    }
    // 검은 연기 기둥
    for (let i = 0; i < 18; i++) {
      const a = Math.random() * TAU, rr = Math.random() * 6;
      smokeP.spawn({ x: x + Math.cos(a) * rr, y: rand(1.0, 4.0), z: z + Math.sin(a) * rr, vx: Math.cos(a) * rand(0.4, 2.2), vy: rand(7, 19), vz: Math.sin(a) * rand(0.4, 2.2), life: rand(3.2, 5.4), s0: rand(3.0, 4.6), s1: rand(12, 20), c0: [0.09, 0.085, 0.08], c1: [0.16, 0.15, 0.14], a0: 0.88, grav: 1.8, drag: 0.97, fin: 1 });
    }
    // 붉은 화염 구체 + 불티
    flashS.spawn({ x: x, y: 4.5, z: z, s0: 12, s1: 62, c0: 0xfff0c8, c1: 0xff5a14, dur: 0.42, a0: 1 });
    for (let i = 0; i < 34; i++) {
      const a = Math.random() * TAU, sp = rand(6, 26);
      fireP.spawn({ x: x + rand(-1.5, 1.5), y: rand(1, 3.2), z: z + rand(-1.5, 1.5), vx: Math.cos(a) * sp, vy: rand(5, 22), vz: Math.sin(a) * sp, life: rand(0.5, 1.3), s0: rand(2.2, 4.2), s1: rand(5.5, 9), c0: [1, 0.72, 0.28], c1: [0.8, 0.1, 0.02], a0: 0.95, grav: 4.5, drag: 0.94 });
    }
    // 지면 충격파 링 + 퍼지는 먼지 폭풍
    rings.spawn(x, z, 4, 78, 0.95, 0xffe0b0, 0.95, true, 0.25);
    rings.spawn(x, z, 3, 52, 0.7, 0xff8a4a, 0.8, false, 0.25);
    for (let i = 0; i < 16; i++) {
      const a = (i / 16) * TAU + rand(-0.15, 0.15), sp = rand(14, 30);
      smokeP.spawn({ x: x + Math.cos(a) * 2, y: rand(0.4, 1.4), z: z + Math.sin(a) * 2, vx: Math.cos(a) * sp, vy: rand(0.4, 2.2), vz: Math.sin(a) * sp, life: rand(1.4, 2.8), s0: 3, s1: 12, c0: [0.46, 0.4, 0.3], c1: [0.52, 0.48, 0.4], a0: 0.55, grav: 0, drag: 0.93, fin: 1 });
    }
    // 강한 카메라 진동
    trauma = Math.min(1, trauma + 0.95);
    A.navalBoom();
  }
  function fireNavalBarrage(tx, tz) {
    game.navalLast = { x: tx, z: tz, shells: NAVAL_SHELLS, t: game.time };
    for (let i = 0; i < NAVAL_SHELLS; i++) {
      const a = Math.random() * TAU, rr = Math.sqrt(Math.random()) * 13;
      const cc = clampPolar(tx + Math.cos(a) * rr, tz + Math.sin(a) * rr, 26, 255);
      const x = cc.x, z = cc.z;
      const delay = 0.9 + i * 0.55 + rand(0, 0.12);
      const fall = 1.15;
      schedule(Math.max(0.02, delay - fall), () => { A.navalWhistle(); launchNavalShell(x, z, fall); });
      schedule(delay, () => { if (state === 'playing') { navalImpact(x, z); } });
    }
  }

  // v3: 융단폭격 띠 — 중심(cx,cz)·방향(ux,uz)·길이(len)·폭(wid) 직사각형 안에 폭탄 36발을 다열로 분포
  function callCarpet(cx, cz, lenIn, widIn, uxIn, uzIn) {
    const L = clamp(lenIn == null ? CARPET_LEN_DEF : lenIn, CARPET_LEN_MIN, CARPET_LEN_MAX);
    const W = clamp(widIn == null ? CARPET_WID_DEF : widIn, CARPET_WID_MIN, CARPET_WID_MAX);
    let ux = uxIn, uz = uzIn;
    if (ux == null || uz == null) { const th0 = toPolar(cx, cz).th; ux = Math.sin(th0); uz = -Math.cos(th0); }
    const ul = Math.hypot(ux, uz) || 1; ux /= ul; uz /= ul;
    const vx = -uz, vz = ux;                           // 띠 폭 방향(수직)
    const lanes = W <= 14 ? 2 : W <= 26 ? 3 : 4;
    const perLane = Math.floor(CARPET_BOMBS / lanes);
    const total = perLane * lanes;
    // 폭발 범위: 띠 면적에 비례해 조정(좁고 짧을수록 밀집 고화력)
    const cell = (L * W) / total;
    const killR = clamp(3.6 + cell * 0.055, 4.6, 8.6);
    const hurtR = killR * 1.55;
    const pts = [];
    for (let k = 0; k < lanes; k++) {
      const lat = ((k + 0.5) / lanes - 0.5) * W;
      for (let j = 0; j < perLane; j++) {
        const along = ((j + 0.5) / perLane - 0.5) * L + rand(-(L / perLane) * 0.16, (L / perLane) * 0.16);
        const lt = lat + rand(-(W / lanes) * 0.12, (W / lanes) * 0.12);
        pts.push({ x: cx + ux * along + vx * lt, z: cz + uz * along + vz * lt, along: along });
      }
    }
    // 3대 편대: 띠 방향으로 나란히 진입(측면 오프셋 -0.32W, 0, +0.32W · 시간차)
    const defs = [
      { lat: -W * 0.32, lag: 0 },
      { lat: 0, lag: 15 },
      { lat: W * 0.32, lag: 30 }
    ];
    const prefix = L / 2 + 82;     // 띠 진입 방향 앞쪽에서 출발
    const tail = L / 2 + 44;       // 띠 반대쪽 끝까지 통과
    const speed = 54;
    const sorted = pts.slice().sort((a, b) => a.along - b.along);
    for (let pi = 0; pi < defs.length; pi++) {
      const d = defs[pi];
      const sx = cx - ux * (prefix + d.lag) + vx * d.lat;
      const sz = cz - uz * (prefix + d.lag) + vz * d.lat;
      const ex = cx + ux * tail + vx * d.lat;
      const ez = cz + uz * tail + vz * d.lat;
      // 이 편대가 맡는 폭탄: 진행 순서(along 오름차순)에서 pi, pi+3, ... 번째
      const mine = [];
      for (let i = pi; i < sorted.length; i += defs.length) {
        const t = sorted[i];
        const dist = (t.x - sx) * ux + (t.z - sz) * uz;   // 경로 시작점에서 목표까지 진행 거리
        mine.push({ x: t.x, z: t.z, d: dist });
      }
      mine.sort((a, b) => a.d - b.d);
      const g = M.buildPlane(); scene.add(g);
      planes.push({
        g: g, path: true, sx: sx, sz: sz, ex: ex, ez: ez, ux: ux, uz: uz,
        r: 0, r0: 0, r1: 0, alt: 74 + pi * 2, t: 0, dur: (prefix + tail + d.lag) / speed, speed: speed,
        kind: 'carpet', bombs: mine, bi: 0, killR: killR, hurtR: hurtR, cx: cx, cz: cz, cl: L, cw: W
      });
    }
    game.carpetT = 13;
    game.carpetDropped = 0; game.carpetExploded = 0;
    game.carpetLast = { x: cx, z: cz, ux: ux, uz: uz, len: L, wid: W, killR: killR, hurtR: hurtR, bombs: total, lanes: lanes };
    A.planePass(4.6, 0.55);
    schedule(1.2, () => A.planePass(3.8, 0.42));
  }

  function spawnTank(th, rT, r0) {
    const tk = M.buildTank();
    scene.add(tk.group);
    const rStart = r0 != null ? r0 : 27.5;
    const p = fromPolar(rStart, th);
    const t = {
      ty: 'tank', x: p.x, z: p.z, r: rStart, th: th, yaw: -th, tyaw: -th,
      goal: null, hp: 320, max: 320, fireT: 1.8, moving: false, tk: tk, smokeT: 0,
      hasT: false, tx: 0, tz: 0, sq: null
    };
    tk.group.position.set(p.x, groundH(p.x, p.z), p.z);
    tk.group.rotation.y = -th;
    tanks.push(t);
    const sq = makeSquad('tank');
    sq.tank = t; t.sq = sq;
    if (rT != null) {
      const g = fromPolar(rT, th);
      t.goal = { x: g.x, z: g.z };
      t.moving = true;
      t.tyaw = Math.atan2(-(g.x - p.x), -(g.z - p.z));
      sq.goal = { x: g.x, z: g.z };
    }
    rtsDirty = true;
    return sq;
  }

  function trySupport(kind, tx, tz, lenIn, widIn, uxIn, uzIn) {
    if (state !== 'playing' || nuke.active) return false;
    if (kind === 'nuke') {
      if (!game.nukeUnlocked) { toast('핵폭격 미승인 — 핵 게이지 100%를 채우세요'); return false; }
      const p = clampPolar(tx, tz, 44, 250);
      startNuke(p.x, p.z);
      return true;
    }
    const S = SUPS[kind];
    if (game.points < S.cost) {
      toast(S.name + ' — 지원 포인트 부족 (필요 ' + S.cost + 'p · 보유 ' + Math.floor(game.points) + 'p)');
      A.click(); return false;
    }
    if (kind === 'naval') {
      if (game.navalCd > 0) { toast('⚓ 함포 사격 재정비 중 (' + Math.ceil(game.navalCd) + '초)'); A.click(); return false; }
      game.points -= S.cost; game.navalCd = NAVAL_CD;
      const p = clampPolar(tx, tz, 30, 240);
      fireNavalBarrage(p.x, p.z);
      toast('⚓ 함포 사격 요청 — 16인치 함포탄 ' + NAVAL_SHELLS + '발 · 탄착까지 1초');
      A.click(); return true;
    }
    if (kind === 'tank') {
      if (tanks.length >= MAX_TANKS) { toast('전차는 최대 ' + MAX_TANKS + '대까지 지원 가능합니다'); A.click(); return false; }
      game.points -= S.cost;
      const pl = toPolar(tx, tz);
      const th = clamp(pl.th, -1.5, 1.5), rT = clamp(pl.r, 30, 130);
      spawnTank(th, rT);
      toast('아군 전차 투입 — ' + Math.round(rT - 26) + 'm 전방까지 진격');
      A.click(); return true;
    }
    if (kind === 'carpet') {
      if (game.carpetT > 0) { toast('융단폭격 재정비 중 (' + Math.ceil(game.carpetT) + '초)'); A.click(); return false; }
      game.points -= S.cost;
      const c = clampPolar(tx, tz, 34, 250);
      let ux = uxIn, uz = uzIn;
      if (ux == null || uz == null) { const th0 = toPolar(c.x, c.z).th; ux = Math.sin(th0); uz = -Math.cos(th0); }
      callCarpet(c.x, c.z, lenIn, widIn, ux, uz);
      const last = game.carpetLast;
      toast('B-29 폭격 편대 출격 — 융단폭격! (띠 ' + Math.round(last.len) + 'm × ' + Math.round(last.wid) + 'm · ' + last.bombs + '발)');
      A.click(); return true;
    }
    if (kind === 'art') {
      game.points -= S.cost;
      const p = clampPolar(tx, tz, 28, 250);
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
      // 무장/해제 토글
      if (game.armed === kind) { cancelSupportAim(); A.click(); return; }
      if (kind === 'nuke') {
        if (!game.nukeUnlocked) { toast('핵폭격 미승인 — 핵 게이지 100%를 채우세요'); return; }
      } else if (game.points < S.cost) {
        toast(S.name + ' — 지원 포인트 부족 (필요 ' + S.cost + 'p · 보유 ' + Math.floor(game.points) + 'p)'); return;
      } else if (kind === 'tank' && tanks.length >= MAX_TANKS) { toast('전차는 최대 ' + MAX_TANKS + '대까지 지원 가능합니다'); return; }
      else if (kind === 'carpet' && game.carpetT > 0) { toast('융단폭격 재정비 중 (' + Math.ceil(game.carpetT) + '초)'); return; }
      else if (kind === 'naval' && game.navalCd > 0) { toast('⚓ 함포 사격 재정비 중 (' + Math.ceil(game.navalCd) + '초)'); return; }
      game.armed = kind; carpetAim.active = false; carpetAim.stage = 0; carpetAim.dragging = false; A.click();
      if (kind === 'carpet') {
        carpetPlaceDefault();   // v4.1: 무장 즉시 기본 띠(적 최밀집 축·75×26m) 바로 표시
        toast('✈️ 융단폭격 — 드래그로 방향·길이 / 탭으로 이동 · 폭 선택 → [투하!]');
      }
      else toast(S.name + ' — 지도에서 ' + (kind === 'nuke' ? '폭심지' : kind === 'tank' ? '진격 목표' : kind === 'naval' ? '함포 좌표' : '좌표') + '를 탭하세요');
      updateArmUI(); armCache = null; updateArmClasses();
    } else {
      const p = groundFromAim();
      trySupport(kind, p.x, p.z);
    }
  }

  function updateArmUI() {
    document.body.dataset.arm = game.armed || '';
    updateCarpetUI();
  }

  // ───────────────────────── nuke ─────────────────────────
  function startNuke(gx, gz) {
    // v4: 핵폭격은 몇 번이고 반복 투하 — 투하 즉시 게이지 0%로 초기화, nukeUses 증가
    game.nukeUses = (game.nukeUses || 0) + 1;
    game.nukeUsed = true; game.nukeUnlocked = false; game.gauge = 0;
    game.armed = null; carpetAim.active = false; carpetAim.stage = 0; carpetAim.dragging = false; updateArmUI();
    nuke.active = true; nuke.t = 0; nuke.phase = 0; nuke.gx = gx; nuke.gz = gz; nuke.dropped = false; nuke.aiSkipDrop = false; nuke.aiSkipEnd = false;
    game.firing = false;
    if (guidonMesh) guidonMesh.visible = false;
    if (mode !== 'fp') setMode('fp', 0.3);
    const th = toPolar(gx, gz).th;
    const g = M.buildPlane();
    scene.add(g);
    const r0 = 252, r1 = -100, sp = 118;
    planes.push({ g: g, th: th, lat: 0, r: r0, r0: r0, r1: r1, alt: 98, dur: (r0 - r1) / sp, t: 0, kind: 'nuke', dropR0: 0, dropR1: 0, nextDrop: 0, dropSp: 1, dropped: false });
    A.planePass(3.6, 0.72);
    banner('☢ 핵폭격 ' + game.nukeUses + '호 투하', 'B-29 — 최후의 수단', 'nuke');
    toast('☢ B-29 핵폭격기 접근 — 핵폭격 ' + game.nukeUses + '호 투하까지 3초');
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
    nuke.active = false; nuke.phase = 0; nuke.t = 0; nuke.dropped = false; nuke.aiSkipDrop = false; nuke.aiSkipEnd = false;
    document.body.classList.remove('cine', 'nukefx');
    if (guidonMesh) guidonMesh.visible = true;
    beginCamMix(1.4);
    // v4: 핵폭발은 게임 종료가 아니다 — 현재 필드의 대군만 초토화되고 남은 웨이브·다음 파도가 그대로 밀려온다.
    if (state === 'playing') {
      toast('☢ 핵폭격 ' + game.nukeUses + '호 완료 — 전투 계속! 다시 100%를 채우면 몇 번이고 재투하');
      A.waveHorn();
    }
  }

  function skipNuke() {
    if (!nuke.active) return;
    if (nuke.phase === 1) { endNuke(); return; }
    nuke.t = NUKE_T_BLAST;      // 투하 전 스킵 → 즉시 폭발 단계로
  }

  function updateNuke(dt) {
    if (!nuke.active) return;
    nuke.t += dt;
    if (nuke.phase === 0) {
      if (!nuke.dropped && nuke.t >= NUKE_T_DROP) {
        nuke.dropped = true; nuke.whNext = 0.35;
        // v4.2: 118m 상공에서 4.9초에 걸쳐 느리게 낙하(기존 98m·2.6초)
        releaseBomb(nuke.gx, nuke.gz, 118, NUKE_FALL, 'nuke');
        toast('핵폭탄 투하!! — 상공 118m · 낙하 ' + NUKE_FALL.toFixed(1) + '초');
        A.whistle();
      }
      // 낙하하는 동안 하강 휘슬 3회(중반·후반·착탄 직전)로 긴장감 연출
      if (nuke.dropped && nuke.whNext != null && nuke.whNext > 0) {
        const ft = nuke.t - NUKE_T_DROP;
        if (ft >= nuke.whNext) {
          nuke.whNext = ft < 1.6 ? 1.95 : (ft < 3.4 ? 3.6 : -1);
          A.navalWhistle();
        }
      }
      // v4.2.1: AI 자동 플레이 — 핵 낙하 연출이 길어 끊기지 않게, 투하 0.8초 뒤 자동으로 착탄 단계로 건너뛴다
      if (aiPlayOn && nuke.dropped && !nuke.aiSkipDrop && nuke.t >= NUKE_T_DROP + 0.8) {
        nuke.aiSkipDrop = true;
        nuke.t = NUKE_T_BLAST;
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
      // v4.2.1: AI 자동 플레이 — 착탄 후 버섯구름 연출 1.5초만 보고 자동으로 '건너뛰기'해 전투를 이어 간다
      // (착탄 피해·게이지 0%·반복 투하 규칙은 nukeBlast/startNuke에서 이미 처리된 그대로 유지)
      if (aiPlayOn && bt >= 1.5 && !nuke.aiSkipEnd) {
        nuke.aiSkipEnd = true;
        aiState.stats.nukeSkips = (aiState.stats.nukeSkips || 0) + 1;
        aiState.lastAction = '☢ 핵폭발 연출 자동 건너뛰기'; aiState.lastActionAt = game.time;
        skipNuke();
        return;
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
    spawnSeq = 0; formSeq = 0;
    if (w.final && !game.nukeUnlocked) unlockNuke();
    banner((infinite ? '무한 웨이브 ' : '제 ') + n + (infinite ? '' : ' 웨이브'), w.label + ' — 적 ' + q.length.toLocaleString() + '명', w.final ? 'nuke' : '');
    A.waveHorn();
  }

  function waveClear() {
    game.waveActive = false;
    const bonus = 60 + game.wave * 15;
    game.points += bonus;
    game.score += game.wave * 60;
    game.defense = Math.min(100, game.defense + 12);
    if (game.breached && game.defense > 0) {
      game.breached = false;
      document.body.classList.remove('breached');
      toast('방어선 응급 복구 완료 — 다시 버틴다!');
    }
    A.waveHorn();
    if (!infinite && game.wave >= FINAL_WAVE) { showVictory(false); return; }
    addGauge(15);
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
          while (game.spawnT >= 1 && game.queue.length && activeAlive < activeCap && guard++ < 32) {
            if (!makeUnit(game.queue[game.queue.length - 1])) break;
            game.queue.pop(); game.spawnT -= 1; activeAlive++;
          }
          if (game.spawnT > 200) game.spawnT = 200;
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
      // RTS 목표 지점으로 직진 이동
      if (tk.goal) {
        const gx = tk.goal.x - tk.x, gz = tk.goal.z - tk.z, gd = Math.hypot(gx, gz);
        if (gd < 1.0) { tk.goal = null; tk.moving = false; }
        else {
          const stp = Math.min(gd, 7.4 * dt);
          tk.x += gx / gd * stp; tk.z += gz / gd * stp;
          tk.moving = true;
          tk.tyaw = Math.atan2(-gx, -gz);
        }
      } else tk.moving = false;
      const dyaw = wrapA(tk.tyaw - tk.yaw);
      tk.yaw += clamp(dyaw, -1.8 * dt, 1.8 * dt);
      const px = tk.x, pz = tk.z;
      const pl = toPolar(px, pz); tk.r = pl.r; tk.th = pl.th;
      const gyT = groundH(px, pz);
      T.group.position.set(px, gyT, pz);
      T.group.rotation.y = tk.yaw;
      let nearAtk = 0;
      for (let t = 0; t < TYPE_KEYS.length; t++) {
        const ty = TYPE_KEYS[t], list = units[ty];
        for (let i = 0; i < list.length; i++) {
          const u = list[i]; if (u.st === 2) continue;
          const dx = u.x - px, dz = u.z - pz, d2 = dx * dx + dz * dz;
          const cr = 2.5 + u.rad * 0.5;
          if (tk.moving && d2 < cr * cr) { killUnit(u, ty, 'crush', dx, dz); continue; }
          if (!game.breached && u.st === 1 && d2 < 42) nearAtk++;
        }
      }
      if (nearAtk > 0) tk.hp -= nearAtk * 0.5 * dt;
      if (tk.hp <= 0) { destroyTank(tk); continue; }
      // track dust
      if (tk.moving) {
        tk.smokeT -= dt;
        if (tk.smokeT <= 0) {
          tk.smokeT = 0.08;
          const bx = px + Math.sin(tk.yaw) * 2.4, bz = pz + Math.cos(tk.yaw) * 2.4;
          smokeP.spawn({ x: bx + rand(-0.8, 0.8), y: gyT + 0.3, z: bz + rand(-0.8, 0.8), vx: Math.sin(tk.yaw) * 1.2 + rand(-0.5, 0.5), vy: rand(0.4, 1.1), vz: Math.cos(tk.yaw) * 1.2 + rand(-0.5, 0.5), life: rand(0.9, 1.6), s0: 0.7, s1: 2.6, c0: [0.5, 0.45, 0.35], c1: [0.45, 0.41, 0.33], a0: 0.32, grav: -0.1, drag: 0.94, fin: 1 });
        }
      }
      // main gun
      tk.fireT -= dt;
      if (tk.fireT <= 0) {
        let best = null, bestScore = -1;
        const cand = [];
        for (let k = 0; k < 40; k++) {
          const ty = TYPE_KEYS[(Math.random() * 4) | 0];
          const list = units[ty]; if (!list.length) continue;
          for (let tries = 0; tries < 3; tries++) {
            const u = list[(Math.random() * list.length) | 0];
            if (u.st === 2) continue;
            const dx = u.x - px, dz = u.z - pz, d = Math.hypot(dx, dz);
            if (d < 9 || d > 105) continue;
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
        if (best) { tk.hasT = true; tk.tx = best.x; tk.tz = best.z; tk.fireT = 0.35; }
        else { tk.hasT = false; tk.fireT = 0.25; }
      }
      if (tk.hasT) {
        const dx = tk.tx - px, dz = tk.tz - pz;
        const yawW = Math.atan2(-dx, -dz);
        const local = wrapA(yawW - tk.yaw);
        const cur = T.turret.rotation.y;
        const diff = wrapA(local - cur);
        T.turret.rotation.y = cur + clamp(diff, -2.2 * dt, 2.2 * dt);
        if (tk.fireT <= 0 && Math.abs(diff) < 0.2) {
          T.muzzle.getWorldPosition(muzzleWorld);
          const mx = muzzleWorld.x, my = muzzleWorld.y, mz = muzzleWorld.z;
          flashS.spawn({ x: mx, y: my, z: mz, s0: 2.2, s1: 3.6, c0: 0xffe9b0, c1: 0xff8a2a, dur: 0.14, a0: 1 });
          for (let k = 0; k < 6; k++) smokeP.spawn({ x: mx, y: my, z: mz, vx: rand(-2, 2), vy: rand(0.3, 1.5), vz: rand(-2, 2), life: rand(0.6, 1.2), s0: 0.6, s1: 2.4, c0: [0.7, 0.68, 0.62], c1: [0.6, 0.58, 0.52], a0: 0.45, grav: -0.2, drag: 0.93, fin: 1 });
          tracers.fire(mx, my, mz, tk.tx, 0.4, tk.tz, 150, 6, 0.25);
          A.tankCannon();
          const tx0 = tk.tx, tz0 = tk.tz;
          schedule(0.24, () => { if (state === 'playing') blastAt(tx0, tz0, 6.2, 9.4, TANK_DMG, 'tank'); });
          tk.fireT = 1.6; tk.hasT = false;
        }
      }
    }
  }

  function updatePlanes(dt) {
    for (let i = planes.length - 1; i >= 0; i--) {
      const p = planes[i];
      p.t += dt;
      if (p.path) {
        // v3: 융단폭격 띠 — 직선 경로(sx,sz)→(ex,ez)를 따라 비행하며 띠 속 목표에 폭탄을 투하
        const kk = Math.min(1, p.t / p.dur);
        const px = p.sx + (p.ex - p.sx) * kk, pz = p.sz + (p.ez - p.sz) * kk;
        p.g.position.set(px, p.alt, pz);
        p.g.rotation.y = Math.atan2(-p.ux, -p.uz);
        p.g.rotation.z = Math.sin(p.t * 1.3) * 0.04;
        const travelled = p.speed * p.t;
        if (p.bombs && p.bi < p.bombs.length) {
          while (p.bi < p.bombs.length && travelled >= p.bombs[p.bi].d) {
            const bt = p.bombs[p.bi++];
            releaseBomb(px, pz, p.alt, 3.75 + rand(-0.12, 0.12), 'bomb', bt.x, bt.z, p.killR, p.hurtR);
            game.carpetDropped = (game.carpetDropped || 0) + 1;
          }
        }
        if (p.t >= p.dur) {
          disposeGroup(p.g);
          planes.splice(i, 1);
        }
        continue;
      }
      p.r = p.r0 + (p.r1 - p.r0) * Math.min(1, p.t / p.dur);
      const px = CX + Math.sin(p.th) * p.r + Math.cos(p.th) * p.lat;
      const pz = CZ - Math.cos(p.th) * p.r + Math.sin(p.th) * p.lat;
      p.g.position.set(px, p.alt, pz);
      p.g.rotation.y = -p.th;
      p.g.rotation.z = Math.sin(p.t * 1.3) * 0.04;
      if (p.kind === 'nuke') {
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
      // v3:釋하 위치(b.x,b.z)에서 목표 지점(b.x1,b.z1)으로 활공하며 낙하
      const bx = b.x + (b.x1 - b.x) * k, bz = b.z + (b.z1 - b.z) * k;
      b.m.position.set(bx, b.y0 * (1 - k * k) + 0.7, bz);
      b.m.rotation.set(0.25, b.t * 2.2, 0.1);
      // v4.2: 핵폭탄 낙하 궤적 — 고공에서 떨어지는 동안 옅은 연기 자쿼드를 남긴다
      if (b.kind === 'nuke') {
        b.trailT = (b.trailT || 0) - dt;
        if (b.trailT <= 0) {
          b.trailT = 0.05;
          smokeP.spawn({ x: bx, y: b.y0 * (1 - k * k) + 0.7, z: bz, vx: rand(-0.3, 0.3), vy: rand(0.2, 0.8), vz: rand(-0.3, 0.3), life: rand(0.6, 1.1), s0: 1.5, s1: 4.6, c0: [0.82, 0.8, 0.74], c1: [0.64, 0.62, 0.58], a0: 0.5, grav: 0.1, drag: 0.96, fin: 1 });
        }
      }
      if (k >= 1) {
        b.on = false; b.m.visible = false;
        if (b.kind === 'nuke') { /* blast fires on nuke timer */ }
        else if (state === 'playing') {
          if (b.kind === 'bomb' && b.killR > 0) { game.carpetExploded = (game.carpetExploded || 0) + 1; blastAt(b.x1, b.z1, b.killR, b.hurtR || b.killR * 1.5, 70, 'bomb'); }
          else blastAt(b.x1, b.z1, 7.4, 11, 70, 'bomb');
        }
      }
    }
  }

  // ───────────────────────── title ambience ─────────────────────────
  let titleSpawnT = 0, titleBoomT = 1.4, titleBurstT = 0.5;
  function updateTitle(dt) {
    // gameplay time does not advance; still simulate units & fx
    updateUnits(dt);
    updateAllies(dt);
    updateMortarShells(dt);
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

  // ───────────────────────── v3: 자동사격 · AI 자동 플레이 ─────────────────────────
  const unitAim = { yaw: 0, pitch: 0, hd: 0 };
  const camAim = { yaw: 0, pitch: 0 };
  const camDirV = new THREE.Vector3();
  function wrapPi(a) { return Math.atan2(Math.sin(a), Math.cos(a)); }
  function unitAimAngles(u) {
    const dx = u.x - CX, dz = u.z - CZ;
    const hd = Math.hypot(dx, dz) || 1;
    unitAim.yaw = Math.atan2(-dx, -dz);
    unitAim.pitch = Math.atan2(groundH(u.x, u.z) + u.cy * u.sc - (HILL_H + EYE), hd);
    unitAim.hd = hd;
    return unitAim;
  }
  function cameraAimAngles() {
    camera.getWorldDirection(camDirV);
    camDirV.y = clamp(camDirV.y, -1, 1);
    camAim.yaw = Math.atan2(-camDirV.x, -camDirV.z);
    camAim.pitch = Math.asin(camDirV.y);
    return camAim;
  }
  // AI 위협도: 방어선 돌파 임박 > 가까운 적 > 장수 > 기병/깃발병 · v4: 밀집 전선(hot cluster) 근처 적 우선 (작을수록 우선)
  function aiThreatScore(u, ty) {
    const distLine = Math.max(0, u.r - R_ATTACK);
    let tier;
    if (u.st === 1 || distLine < 2.5) tier = 0;
    else if (distLine < 12) tier = 1;
    else tier = 2;
    let bonus = 0;
    if (ty === 'general') bonus = 420;
    else if (ty === 'cav' || ty === 'banner') bonus = 150;
    const hot = aiState.hot;
    if (hot) { const dx = u.x - hot.x, dz = u.z - hot.z; if (dx * dx + dz * dz < 144) bonus += 90; }
    return tier * 100000 + distLine * 100 - bonus;
  }
  function pickAiTarget() {
    let best = null, bestTy = null, bs = Infinity;
    for (let t = 0; t < TYPE_KEYS.length; t++) {
      const ty = TYPE_KEYS[t], list = units[ty];
      for (let i = 0; i < list.length; i++) {
        const u = list[i]; if (u.st === 2) continue;
        const ang = unitAimAngles(u);
        if (ang.yaw < -1.52 || ang.yaw > 1.52) continue;   // 사수 회전 한계 밖
        // v4: 지금 조준하고 있는 방향에서 가까운 적을 우선(휙휙 가까운 다음 적으로 옮겨가며 쓸어 쏘기) + 현재 표적 유지
        const dAng = Math.abs(wrapPi(ang.yaw - aim.tyaw)) * 220 + Math.abs(ang.pitch - aim.tpitch) * 140;
        let sc = aiThreatScore(u, ty) + dAng;
        if (u === autoState.target) sc -= 90;
        if (sc < bs) { bs = sc; best = u; bestTy = ty; }
      }
    }
    return best ? { u: best, ty: bestTy } : null;
  }
  // 자동사격(비 AI): 조준선·시야 콘 안에서 가장 가까운 적 우선 → 없으면 가장 위협적인 적을 포착해 추적
  // v4: 밀집 전선(핫 클러스터) 근처 적을 우선해 쓸어 쏘는 흐름을 만든다
  function pickAutoFireTarget() {
    const c = cameraAimAngles();
    const cyaw = c.yaw, cpitch = c.pitch;
    const hot = aiState.hot;
    let best = null, bestTy = null, bs = Infinity;
    for (let t = 0; t < TYPE_KEYS.length; t++) {
      const ty = TYPE_KEYS[t], list = units[ty];
      for (let i = 0; i < list.length; i++) {
        const u = list[i]; if (u.st === 2) continue;
        const ang = unitAimAngles(u);
        const dyaw = wrapPi(ang.yaw - cyaw), dp = ang.pitch - cpitch;
        if (Math.abs(dyaw) > 0.85) continue;             // 시야 콘(약 ±49°) 안
        if (dp < -0.62 || dp > 0.5) continue;
        const err = Math.hypot(dyaw, dp);
        let sc = err * 260 + ang.hd * 0.12 - (ty === 'general' ? 5 : (ty === 'cav' || ty === 'banner') ? 3 : 0) - (u.st === 1 ? 4 : 0);
        if (hot) { const dx = u.x - hot.x, dz = u.z - hot.z; if (dx * dx + dz * dz < 144) sc -= 5.5; }
        if (sc < bs) { bs = sc; best = u; bestTy = ty; }
      }
    }
    if (best) return { u: best, ty: bestTy };
    return pickAiTarget();
  }
  // 반지름 7m 안에 가장 많은 적이 모인 밀집 지점 탐색
  function findDensestCluster(rMin, rMax) {
    const pts = [];
    for (let t = 0; t < TYPE_KEYS.length; t++) {
      const list = units[TYPE_KEYS[t]];
      for (let i = 0; i < list.length; i++) {
        const u = list[i]; if (u.st === 2) continue;
        if (u.r >= rMin && u.r <= rMax) pts.push(u);
      }
    }
    if (pts.length < 3) return null;
    const step = Math.max(1, Math.floor(pts.length / 64));
    let bx = 0, bz = 0, br = 0, bc = 0;
    for (let i = 0; i < pts.length; i += step) {
      const c = pts[i]; let n = 0;
      for (let j = 0; j < pts.length; j++) {
        const dx = pts[j].x - c.x, dz = pts[j].z - c.z;
        if (dx * dx + dz * dz < 49) n++;
      }
      if (n > bc) { bc = n; bx = c.x; bz = c.z; br = c.r; }
    }
    return bc >= 3 ? { x: bx, z: bz, r: br, count: bc } : null;
  }
  // 적 분포의 가중 평균 방위(공격 축)
  function battleAxisTheta() {
    let sx = 0, sz = 0, n = 0;
    for (let t = 0; t < TYPE_KEYS.length; t++) {
      const list = units[TYPE_KEYS[t]];
      for (let i = 0; i < list.length; i++) {
        const u = list[i]; if (u.st === 2) continue;
        const w = u.st === 1 ? 3 : (u.ty === 'general' ? 2 : 1);
        sx += Math.sin(u.th) * w; sz += Math.cos(u.th) * w; n += w;
      }
    }
    if (!n) return 0;
    return clamp(Math.atan2(sx, sz), -1.05, 1.05);
  }

  // AI 지원 화력 · 증원 판단 (v4: 0.8초 간격으로 적극 발동 — 융단폭격·함포·포격·핵을 시원하게 퍼붓는다)
  function aiSupportThink() {
    if (!aiPlayOn || state !== 'playing' || nuke.active) return;
    if (game.time - aiState.lastSupportT < 0.8) return;
    const pts = game.points;
    const active = activeAlive;
    const aliveAllies = alliesAliveCount();
    const tankN = livingTanks();
    let mgN = 0, mortarN = 0;
    for (let i = 0; i < allies.length; i++) {
      const a = allies[i]; if (a.st !== 0) continue;
      if (a.ty === 'mg') mgN++; else if (a.ty === 'mortar') mortarN++;
    }
    // ① 핵폭격: 핵 100% + 필드 적 25명+ → 쿨다운 끝나고 다시 채우면 반복 재투하
    if (game.nukeUnlocked && !nuke.active && active >= 25 && game.time - aiState.lastNukeTryT > 6) {
      const c = findDensestCluster(20, 250);
      if (c) {
        aiState.lastNukeTryT = game.time;
        if (trySupport('nuke', c.x, c.z)) {
          aiState.stats.nukeUses++; aiState.lastSupportT = game.time;
          aiState.lastAction = '☢ 핵폭격 ' + game.nukeUses + '호 발동'; aiState.lastActionAt = game.time;
          return;
        }
      }
    }
    // ② 융단폭격: 220p+ & 적 15명+ → 가장 밀집된 군집의 축을 따라 75×30m 일자 띠 즉시 투하
    if (pts >= SUPS.carpet.cost && game.carpetT <= 0 && active >= 15) {
      const c = findDensestCluster(30, 250);
      if (c) {
        const th0 = toPolar(c.x, c.z).th;
        if (trySupport('carpet', c.x, c.z, 75, 30, Math.sin(th0), -Math.cos(th0))) {
          aiState.stats.supportUses++; aiState.stats.carpetUses = (aiState.stats.carpetUses || 0) + 1; aiState.lastSupportT = game.time;
          aiState.lastAction = '✈️ 융단폭격 요청 (75×30m)'; aiState.lastActionAt = game.time;
          return;
        }
      }
    }
    // ③ ⚓ 함포 사격: 180p+ & 적 10명+ & 재정비 완료 → 적 밀집 중심에 전함 일제사격
    if (pts >= SUPS.naval.cost && game.navalCd <= 0 && active >= 10) {
      const c = findDensestCluster(30, 245);
      if (c) {
        if (trySupport('naval', c.x, c.z)) {
          aiState.stats.supportUses++; aiState.stats.navalUses = (aiState.stats.navalUses || 0) + 1; aiState.lastSupportT = game.time;
          aiState.lastAction = '⚓ 함포 사격 요청'; aiState.lastActionAt = game.time;
          return;
        }
      }
    }
    // ④ 일반 포격: 90p+ & 적 8명+ → 즉시 지원
    if (pts >= SUPS.art.cost && active >= 8) {
      const c = findDensestCluster(30, 245) || findDensestCluster(20, 250);
      if (c) {
        if (trySupport('art', c.x, c.z)) {
          aiState.stats.supportUses++; aiState.stats.artUses = (aiState.stats.artUses || 0) + 1; aiState.lastSupportT = game.time;
          aiState.lastAction = '💥 포격 요청'; aiState.lastActionAt = game.time;
          return;
        }
      }
    }
    // ⑤ 전차 여유 → T-34 투입
    if (pts >= SUPS.tank.cost && tankN < MAX_TANKS && active >= 8) {
      const c = findDensestCluster(40, 125) || { x: CX, z: CZ - 72 };
      if (trySupport('tank', c.x, c.z)) {
        aiState.stats.supportUses++; aiState.lastSupportT = game.time;
        aiState.lastAction = '🛡️ T-34 투입'; aiState.lastActionAt = game.time;
        return;
      }
    }
    // ⑥ 아군 증원 (소총/기관/박격) — 상한 18명 준수, 공격 스킬과 교차하며 보충
    const infRoom = MAX_INFANTRY - aliveAllies;
    if (game.time - aiState.lastBuildT > 0.9 && infRoom >= 2) {
      let bt = null;
      if (pts >= BUILDS.rifle.cost && infRoom >= 6 && aliveAllies <= 12) bt = 'rifle';
      else if (pts >= BUILDS.mg.cost && infRoom >= 2 && mgN === 0 && aliveAllies >= 4) bt = 'mg';
      else if (pts >= BUILDS.mortar.cost && infRoom >= 2 && mortarN === 0 && aliveAllies >= 6) bt = 'mortar';
      else if (pts >= BUILDS.rifle.cost && infRoom >= 6 && aliveAllies <= 15) bt = 'rifle';
      if (bt) {
        if (buildSquad(bt)) {
          aiState.lastBuildT = game.time; aiState.lastSupportT = game.time;
          aiState.stats.buildUses++;
          aiState.lastAction = '🪖 ' + BUILDS[bt].name + ' 증원'; aiState.lastActionAt = game.time;
          return;
        }
      }
    }
  }

  // AI RTS 지휘 (3~5초 간격): 분대 전방 호 배치 · 집중 공격 대상 · 전차 진격
  function aiRtsThink() {
    if (!aiPlayOn || state !== 'playing' || nuke.active) return;
    const axis = battleAxisTheta();
    const prio = pickAiTarget();
    const cluster = findDensestCluster(30, 140);
    let orders = 0;
    let rifleSlot = 0;
    const offs = [-0.26, -0.09, 0.09, 0.26, -0.42, 0.42];
    for (let s = 0; s < squads.length; s++) {
      const sq = squads[s];
      if (squadAliveCount(sq) <= 0) continue;
      const center = squadCenter(sq);
      if (sq.ty === 'tank') {
        const tk = sq.tank; if (!tk) continue;
        const tgt = cluster ? { x: cluster.x, z: cluster.z } : (prio ? { x: prio.u.x, z: prio.u.z } : null);
        if (!tgt) continue;
        const tp = toPolar(tgt.x, tgt.z);
        const gp = fromPolar(clamp(tp.r - 4, 21, 128), clamp(tp.th, -1.45, 1.45));
        const need = tk.goal ? Math.hypot(tk.goal.x - gp.x, tk.goal.z - gp.z) > 9 : Math.hypot(tk.x - gp.x, tk.z - gp.z) > 11;
        if (need) { sq.hold = false; setSquadGoal(sq, gp.x, gp.z, true, prio ? prio.u : null); orders++; }
        continue;
      }
      if (sq.ty === 'mortar') {
        // 박격포는 후방 유지 — 밀집지에 포격 목표만 갱신
        if (cluster) {
          const ap = sq.atkPt;
          if (!ap || Math.hypot(ap.x - cluster.x, ap.z - cluster.z) > 7) { sq.atkPt = { x: cluster.x, z: cluster.z }; sq.atk = true; sq.focus = null; orders++; }
        } else if (prio) {
          sq.atkPt = { x: prio.u.x, z: prio.u.z }; sq.atk = true; sq.focus = null; orders++;
        }
        continue;
      }
      // rifle / mg: 공격 축을 따라 방어선 호에 슬롯 배치
      const off = offs[rifleSlot++ % offs.length];
      const slotTh = clamp(axis + off, -1.1, 1.1);
      const slot = fromPolar(sq.ty === 'mg' ? 24.3 : 23.6, slotTh);
      const goalFar = center ? Math.hypot(center.x - slot.x, center.z - slot.z) : 0;
      if (goalFar > 5.5) { sq.hold = false; setSquadGoal(sq, slot.x, slot.z, false, null); orders++; }
      // 근접 위협(분대 14m 내 적) 우선, 없으면 전장 우선 표적에 집중
      let near = null, nd = 196;
      if (center) {
        for (let t = 0; t < TYPE_KEYS.length; t++) {
          const list = units[TYPE_KEYS[t]];
          for (let i = 0; i < list.length; i++) {
            const u = list[i]; if (u.st === 2) continue;
            const dx = u.x - center.x, dz = u.z - center.z, d2 = dx * dx + dz * dz;
            if (d2 < nd) { nd = d2; near = u; }
          }
        }
      }
      const fu = near || (prio ? prio.u : null);
      if (fu && sq.focus !== fu) { sq.focus = fu; sq.atk = true; orders++; }
    }
    if (orders > 0) {
      aiState.stats.rtsOrders += orders;
      aiState.lastRtsAt = game.time;
      const c0 = cluster || (prio ? { x: prio.u.x, z: prio.u.z } : null);
      if (c0) {
        game.orderPing = { x: c0.x, z: c0.z, t: 0, atk: true };
        rings.spawn(c0.x, c0.z, 0.8, 6.5, 0.7, 0xff5a3c, 0.85, false, groundH(c0.x, c0.z) + 0.25);
      }
    }
  }
  function updateAiCommander(dt) {
    aiState.thinkT -= dt;
    if (aiState.thinkT <= 0) { aiState.thinkT = rand(0.35, 0.55); aiSupportThink(); }
    aiState.rtsT -= dt;
    if (aiState.rtsT <= 0) { aiState.rtsT = rand(2.4, 3.6); aiState.lastRtsTry = game.time; aiRtsThink(); }
  }

  // 기관총 거너 조종 (AI 플레이 또는 자동사격)
  function updateAutoGunner(dt) {
    const active = aiPlayOn || autoFireOn;
    if (!active || (mode !== 'fp' && !aiPlayOn) || !game.playerAlive) { autoState.target = null; autoState.targetTy = null; autoState.aligned = false; autoState.steering = false; return; }
    const tgt = aiPlayOn ? pickAiTarget() : pickAutoFireTarget();
    autoState.target = tgt ? tgt.u : null;
    autoState.targetTy = tgt ? tgt.ty : null;
    autoState.aligned = false;
    if (!tgt) { autoState.steering = false; return; }
    const ang = unitAimAngles(tgt.u);
    const tYaw = clamp(ang.yaw, -1.5, 1.5), tPitch = clamp(ang.pitch, -0.68, 0.34);
    // 수동 조준 감지: 자동사격(비 AI) 중 최근 수동 조작이 있으면 조준을 뺏지 않는다(하이브리드)
    const manualActive = !aiPlayOn && (wsTime - autoState.lastManualAim) < 1.1;
    if (!manualActive) {
      autoState.steering = true;
      const ry = aiPlayOn ? AI_TURN_Y : AF_TURN_Y, rp = aiPlayOn ? AI_TURN_P : AF_TURN_P;
      aim.tyaw = clamp(aim.tyaw + clamp(wrapPi(tYaw - aim.tyaw), -ry * dt, ry * dt), -1.5, 1.5);
      aim.tpitch = clamp(aim.tpitch + clamp(tPitch - aim.tpitch, -rp * dt, rp * dt), -0.68, 0.34);
    } else {
      autoState.steering = false;
    }
    // 실제 조준 방향과 표적 각도 비교(1프레임 지연 오차 제거) — 지휘 뷰 AI 사격은 거너 조준각(aim) 기준
    // v4: 정렬 허용 각도를 넓혀 총구를 빠르게 돌리는 중에도 탄막을 끊지 않고 긁어 쓸어버린다
    const eYaw = mode === 'fp' ? Math.abs(wrapPi(cameraAimAngles().yaw - tYaw)) : Math.abs(wrapPi(aim.yaw - tYaw));
    const ePit = mode === 'fp' ? Math.abs(cameraAimAngles().pitch - tPitch) : Math.abs(aim.pitch - tPitch);
    const tol = Math.max(0.045, Math.atan2(tgt.u.rad * tgt.u.sc * 1.15, Math.max(4, ang.hd)) + 0.035);
    const aligned = eYaw <= tol && ePit <= Math.max(0.05, tol * 1.4);
    autoState.aligned = aligned;
    if (!aligned || autoState.heatHold || game.reloading || game.overheated || game.ammo <= 0) return;
    if (aiPlayOn) {
      // v4.2: 점사 2.6~3.8초 연사 → 0.05~0.12초 미세 휴식(과열 임박 93%↑ 시 0.5~0.8초로 줄여 냉각) — 선택한 화기의 연사·과열·관통 그대로 사용
      if (aiState.bursting) {
        if (aiState.burstT <= 0) { aiState.bursting = false; aiState.restT = rand(0.05, 0.12); return; }
        autoState.wantFire = true;
      } else if (aiState.restT <= 0) {
        aiState.bursting = true; aiState.burstT = game.heat > 93 ? rand(0.5, 0.8) : rand(2.6, 3.8); aiState.stats.burstVolleys++;
      }
    } else {
      autoState.wantFire = true;   // 자동사격: 정렬되면 연속 사격 (94% 과열 임계에서 멈춤)
    }
  }

  function updateAutoSystems(dt) {
    autoState.wantFire = false;
    if (state !== 'playing' || nuke.active) { autoState.target = null; autoState.steering = false; autoState.aligned = false; return; }
    if (!(aiPlayOn || autoFireOn)) { autoState.heatHold = false; autoState.target = null; autoState.targetTy = null; autoState.steering = false; return; }
    // v4: 0.35초마다 최밀집 전선(핫 클러스터) 갱신 — 자동사격·AI 타깃팅이 이 방향으로 쓸어 쏜다
    aiState.hotT -= dt;
    if (aiState.hotT <= 0) { aiState.hotT = 0.35; aiState.hot = findDensestCluster(20, 185); }
    // 과열 임계 히스테리시스: 97% 이상 → 냉각 대기, 60% 이하 → 재개 (v4.2 상향)
    if (autoState.heatHold) { if (game.heat <= AUTO_HEAT_RESUME) autoState.heatHold = false; }
    else if (game.heat >= AUTO_HEAT_CAP) autoState.heatHold = true;
    if (aiPlayOn) {
      updateAiCommander(dt);
      if (aiState.bursting) aiState.burstT -= dt; else aiState.restT -= dt;
    }
    updateAutoGunner(dt);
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

    // aim smoothing (fp · 또는 지휘 뷰에서도 AI가 거너를 조준할 수 있게)
    if (state === 'playing' && (mode === 'fp' || aiPlayOn) && !(nuke.active && nuke.phase === 1)) {
      const k = 1 - Math.exp(-dt * 22);
      aim.yaw += (aim.tyaw - aim.yaw) * k;
      aim.pitch += (aim.tpitch - aim.pitch) * k;
    }
    // gun orientation
    gunPivot.position.set(GUN_X, GUN_Y, CZ + GUN_DZ - gunKick * 0.05);
    gunPivot.rotation.set(clamp(aim.pitch + recoilP, -0.78, 0.85), aim.yaw + recoilY, 0, 'YXZ');

    if (state === 'title') {
      const st = wsTime;
      const px = -6.2 + Math.sin(st * 0.055) * 6.2;
      const py = 6.4 + Math.sin(st * 0.09) * 0.3;
      const pz = 45.4 + Math.sin(st * 0.04) * 1.4;
      cam.toPos.set(px, py, pz);
      lookQuat(px, py, pz, px * 0.25 + Math.sin(st * 0.07) * 2.5, 0.8, -44, cam.toQuat);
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
      const fitW = aspect > 1.05 ? 152 : (aspect > 0.8 ? 134 : 104);   // v4.1: 250m+ 스폰 거리까지 한눈에
      const D = (fitW / tanH) * cmd.zoom;
      const pitch = aspect > 0.8 ? 0.88 : 0.88 + (0.8 - aspect) * 0.8;
      const py = Math.sin(pitch) * D, pzz = cmd.pz + Math.cos(pitch) * D;
      cam.toPos.set(cmd.px + shakePx, py, pzz);
      lookQuat(cmd.px + shakePx, py, pzz, cmd.px + shakeY * 20, 0, cmd.pz, cam.toQuat);
    } else {
      // first-person: 고지대 언덕 진지에서 내려다보는 부감 사격
      tmpE.set(clamp(aim.pitch + recoilP + shakeP, -0.78, 0.85), aim.yaw + recoilY + shakeY, shakeR, 'YXZ');
      cam.toPos.set(shakePx, HILL_H + EYE, CZ);
      cam.toQuat.setFromEuler(tmpE);
    }

    // 조준경 FOV 부드러운 보간 (1× → 2.5× → 4×)
    zoom.cur += (zoom.target - zoom.cur) * (1 - Math.exp(-dt * 12));
    if (zoom.cur < 1.0005) zoom.cur = 1;
    const fovT = mode === 'cmd' ? FOV : 2 * Math.atan(Math.tan(FOV * Math.PI / 360) / zoom.cur) * 180 / Math.PI;
    if (Math.abs(camera.fov - fovT) > 0.005) { camera.fov = fovT; camera.updateProjectionMatrix(); }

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
    setTx(el.defN, 'defN', game.breached ? '붕괴' : def + '%');
    const dw = clamp(game.defense, 0, 100);
    if (hudCache.defW !== dw) { hudCache.defW = dw; el.def.style.width = dw + '%'; }
    setCls(el.def, 'defLow', 'low', def <= 35);
    document.body.classList.toggle('lowdef', state === 'playing' && !game.breached && game.defense <= 35);
    const breachedOn = state === 'playing' && game.breached;
    document.body.classList.toggle('breached', breachedOn);
    setCls(el.breachWarn, 'breachHid', 'hidden', !breachedOn);
    setTx(el.ally, 'ally', alliesAliveCount() + '/' + MAX_INFANTRY);
    setTx(el.tank, 'tank', livingTanks() + '/' + MAX_TANKS);
    const hpv = Math.max(0, Math.ceil(game.hp));
    setTx(el.hpN, 'hpN', String(hpv));
    if (hudCache.hpW !== hpv) { hudCache.hpW = hpv; el.hpB.style.width = hpv + '%'; }
    setCls(el.hpB, 'hpLow', 'low', hpv <= 35);
    setTx(el.points, 'points', String(Math.floor(game.points)));
    const gv = game.nukeUnlocked ? 100 : game.gauge;
    if (hudCache.gW !== gv) { hudCache.gW = gv; el.nukeB.style.width = gv + '%'; }
    setTx(el.nukeN, 'nukeN', game.nukeUnlocked ? '승인' : Math.floor(game.gauge) + '%');
    const hv = clamp(game.heat, 0, 100);
    if (hudCache.heatW !== hv) { hudCache.heatW = hv; el.heat.style.width = hv + '%'; }
    setCls(el.heat, 'heatHot', 'hot', game.overheated || game.heat > 75);
    setTx(el.ammo, 'ammo', game.reloading ? '재장전…' : String(game.ammo));
    setCls(el.ammo, 'ammoLow', 'low', game.ammo <= 40 || game.reloading);
    let stat;
    if (!game.playerAlive) stat = '사수 전투불능 — 지휘 뷰에서 남은 병력 지휘';
    else if (nuke.active) stat = '☢ 핵폭격 ' + game.nukeUses + '호 — 전선 소멸';
    else if (game.overheated) stat = '총열 과열 — 냉각 대기';
    else if (game.reloading) stat = '탄띠 교체 중…';
    else if (mode === 'fp' && aiPlayOn) stat = autoState.heatHold ? '🤖 AI 사격 통제 — 총열 냉각 대기' : '🤖 AI 사격 통제 — ' + (autoState.target ? '목표 조준·점사' : '목표 탐색');
    else if (mode === 'fp' && autoFireOn) stat = autoState.heatHold ? '🎯 자동사격 — 과열 방지 냉각' : '🎯 자동사격 ON — ' + (autoState.target ? '목표 추적·사격' : '목표 탐색');
    else if (game.heat > 75) stat = '과열 주의 — 단발/냉각';
    else stat = curW().full + ' — ' + (mode === 'cmd' ? '안전' : '사격 대기');
    setTx(el.gunStat, 'gunStat', stat);
    // support buttons
    setTx(el.cArt, 'cArt', SUPS.art.cost + 'p');
    setTx(el.cTank, 'cTank', SUPS.tank.cost + 'p');
    setTx(el.cCarpet, 'cCarpet', SUPS.carpet.cost + 'p');
    setTx(el.cNuke, 'cNuke', game.nukeUnlocked ? 'READY' : Math.floor(game.gauge) + '%');
    if (el.cNaval) {
      setTx(el.cNaval, 'cNaval', game.navalCd > 0 ? Math.ceil(game.navalCd) + '초' : SUPS.naval.cost + 'p');
      setCls(el.cNaval.parentNode, 'offNaval', 'off', game.points < SUPS.naval.cost || game.navalCd > 0);
    }
    setCls(el.cArt.parentNode, 'offArt', 'off', game.points < SUPS.art.cost);
    setCls(el.cTank.parentNode, 'offTank', 'off', game.points < SUPS.tank.cost || tanks.length >= MAX_TANKS);
    setCls(el.cCarpet.parentNode, 'offCarpet', 'off', game.points < SUPS.carpet.cost || game.carpetT > 0);
    setCls(el.cNuke.parentNode, 'offNuke', 'off', !game.nukeUnlocked);
    setCls(el.cNuke.parentNode, 'readyNuke', 'ready', game.nukeUnlocked);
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
    const ctxO = ovCtx;
    ctxO.setTransform(OVS, 0, 0, OVS, 0, 0);
    ctxO.clearRect(0, 0, OVW, OVH);
    if (state !== 'playing' || mode !== 'cmd' || nuke.active) return;
    // defense arc
    ctxO.beginPath();
    for (let i = 0; i <= 48; i++) {
      const th = -1.55 + (i / 48) * 3.1;
      const p = proj(polarX(R_LINE, th), 0.4, polarZ(R_LINE, th));
      if (i === 0) ctxO.moveTo(p.x, p.y); else ctxO.lineTo(p.x, p.y);
    }
    ctxO.strokeStyle = game.breached ? 'rgba(255,96,64,0.75)' : 'rgba(180,208,236,0.55)';
    ctxO.lineWidth = 1.6; ctxO.setLineDash([6, 5]); ctxO.stroke(); ctxO.setLineDash([]);
    // hill redoubt marker (사수 언덕 진지)
    {
      const ph = proj(CX, HILL_H + 0.1, CZ);
      ctxO.beginPath(); ctxO.arc(ph.x, ph.y, 15, 0, TAU);
      ctxO.strokeStyle = 'rgba(228,220,194,0.45)'; ctxO.lineWidth = 1.3; ctxO.stroke();
      ctxO.beginPath(); ctxO.arc(ph.x, ph.y, 15, 0, TAU);
      ctxO.strokeStyle = 'rgba(180,140,80,0.25)'; ctxO.lineWidth = 5; ctxO.stroke();
      ctxO.beginPath(); ctxO.arc(ph.x, ph.y, 6, 0, TAU);
      ctxO.fillStyle = game.playerAlive ? 'rgba(255,226,140,0.9)' : 'rgba(190,84,64,0.85)'; ctxO.fill();
    }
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
        if (ty === 'general') { ctxO.fillStyle = '#ffe25a'; ctxO.fillRect(p.x - 5.5, p.y - 5.5, 11, 11); ctxO.strokeStyle = '#7a1e12'; ctxO.lineWidth = 1.5; ctxO.strokeRect(p.x - 5.5, p.y - 5.5, 11, 11); }
        else if (ty === 'cav') { ctxO.fillStyle = '#ff9a3c'; ctxO.fillRect(p.x - 2.6, p.y - 2.6, 5.2, 5.2); }
        else if (ty === 'banner') { ctxO.fillStyle = '#ff7d7d'; ctxO.fillRect(p.x - 2.4, p.y - 2.4, 4.8, 4.8); }
        else { ctxO.fillStyle = 'rgba(240,80,56,0.95)'; ctxO.fillRect(p.x - 2.1, p.y - 2.1, 4.2, 4.2); }
      }
    }
    // ── 아군 분대: 선택 링·병과 아이콘·HP 바·이동 경로 ──
    for (let s = 0; s < squads.length; s++) {
      const sq = squads[s];
      if (!sq.selected || squadAliveCount(sq) <= 0 || !sq.goal) continue;
      const c = squadCenter(sq); if (!c) continue;
      const p0 = proj(c.x, groundH(c.x, c.z) + 0.3, c.z);
      const p1 = proj(sq.goal.x, groundH(sq.goal.x, sq.goal.z) + 0.3, sq.goal.z);
      ctxO.strokeStyle = sq.atk ? 'rgba(255,96,64,0.95)' : 'rgba(125,255,154,0.95)';
      ctxO.lineWidth = 2.2; ctxO.setLineDash([8, 6]); ctxO.lineDashOffset = -wsTime * 26;
      ctxO.beginPath(); ctxO.moveTo(p0.x, p0.y); ctxO.lineTo(p1.x, p1.y); ctxO.stroke();
      ctxO.setLineDash([]); ctxO.lineDashOffset = 0;
      ctxO.beginPath(); ctxO.arc(p1.x, p1.y, 8, 0, TAU); ctxO.stroke();
    }
    for (let s = 0; s < squads.length; s++) {
      const sq = squads[s];
      if (squadAliveCount(sq) <= 0) continue;
      const selected = sq.selected;
      const col = sq.ty === 'rifle' ? '#6fd0ff' : sq.ty === 'mg' ? '#ffb04a' : sq.ty === 'mortar' ? '#d59bff' : '#7ff0d0';
      if (sq.ty === 'tank') {
        const tk = sq.tank; if (!tk) continue;
        const gy = groundH(tk.x, tk.z);
        const p = proj(tk.x, gy + 0.5, tk.z);
        const p2 = proj(tk.x - Math.sin(tk.yaw) * 8, gy + 0.5, tk.z - Math.cos(tk.yaw) * 8);
        const ang = Math.atan2(p2.y - p.y, p2.x - p.x);
        ctxO.save(); ctxO.translate(p.x, p.y); ctxO.rotate(ang);
        ctxO.fillStyle = selected ? '#c8fff2' : col;
        ctxO.beginPath(); ctxO.moveTo(10, 0); ctxO.lineTo(-6, -6); ctxO.lineTo(-3, 0); ctxO.lineTo(-6, 6); ctxO.closePath(); ctxO.fill();
        if (selected) { ctxO.strokeStyle = '#fff3c0'; ctxO.lineWidth = 2; ctxO.beginPath(); ctxO.arc(0, 0, 16, 0, TAU); ctxO.stroke(); }
        ctxO.restore();
        const hp = Math.max(0, tk.hp / tk.max);
        ctxO.fillStyle = 'rgba(0,0,0,.62)'; ctxO.fillRect(p.x - 15, p.y - 21, 30, 4);
        ctxO.fillStyle = hp > 0.5 ? '#7ff0d0' : hp > 0.25 ? '#ffcf5a' : '#ff5a3c'; ctxO.fillRect(p.x - 15, p.y - 21, 30 * hp, 4);
        continue;
      }
      for (let i = 0; i < sq.members.length; i++) {
        const a = sq.members[i]; if (a.st !== 0) continue;
        const gy = groundH(a.x, a.z);
        const p = proj(a.x, gy + 1.3, a.z);
        if (!p.vis) continue;
        if (selected) { ctxO.beginPath(); ctxO.arc(p.x, p.y, 12.5, 0, TAU); ctxO.strokeStyle = 'rgba(255,240,180,0.95)'; ctxO.lineWidth = 2; ctxO.stroke(); }
        ctxO.fillStyle = col;
        ctxO.beginPath();
        if (ctxO.roundRect) ctxO.roundRect(p.x - 9, p.y - 7, 18, 14, 4); else ctxO.rect(p.x - 9, p.y - 7, 18, 14);
        ctxO.fill();
        ctxO.fillStyle = '#0d0f0a'; ctxO.font = 'bold 8.5px Arial, sans-serif'; ctxO.textAlign = 'center'; ctxO.textBaseline = 'middle';
        ctxO.fillText(sq.ty === 'rifle' ? 'R' : sq.ty === 'mg' ? 'MG' : 'M', p.x, p.y + 0.5);
        const hp = Math.max(0, a.hp / a.max);
        ctxO.fillStyle = 'rgba(0,0,0,.62)'; ctxO.fillRect(p.x - 10, p.y - 14, 20, 3);
        ctxO.fillStyle = hp > 0.5 ? '#9fe07a' : hp > 0.25 ? '#ffcf5a' : '#ff5a3c'; ctxO.fillRect(p.x - 10, p.y - 14, 20 * hp, 3);
        if (sq.hold) { ctxO.fillStyle = '#ffe25a'; ctxO.font = 'bold 8px Arial, sans-serif'; ctxO.fillText('H', p.x + 13, p.y - 10); }
      }
    }
    // order ping
    if (game.orderPing) {
      const op = game.orderPing; const k = op.t / 1.1;
      if (k > 1) game.orderPing = null;
      else {
        const p = proj(op.x, groundH(op.x, op.z) + 0.3, op.z);
        ctxO.strokeStyle = op.atk ? 'rgba(255,90,60,' + (1 - k).toFixed(2) + ')' : 'rgba(125,255,154,' + (1 - k).toFixed(2) + ')';
        ctxO.lineWidth = 2.5;
        ctxO.beginPath(); ctxO.arc(p.x, p.y, 8 + k * 26, 0, TAU); ctxO.stroke();
        ctxO.beginPath(); ctxO.arc(p.x, p.y, 4, 0, TAU); ctxO.fillStyle = op.atk ? '#ff5a3c' : '#7dff9a'; ctxO.fill();
      }
    }
    // drag box (Shift + drag)
    if (cmdBox.active) {
      const bx = Math.min(cmdBox.x0, cmdBox.x1), by = Math.min(cmdBox.y0, cmdBox.y1);
      const bw = Math.abs(cmdBox.x1 - cmdBox.x0), bh = Math.abs(cmdBox.y1 - cmdBox.y0);
      ctxO.fillStyle = 'rgba(140,210,255,0.14)'; ctxO.fillRect(bx, by, bw, bh);
      ctxO.strokeStyle = 'rgba(160,225,255,0.9)'; ctxO.lineWidth = 1.5; ctxO.setLineDash([5, 4]); ctxO.strokeRect(bx, by, bw, bh); ctxO.setLineDash([]);
    }
    // v3: 융단폭격 띠(직사각형) + 진행 방향 화살표 프리뷰
    const drawCarpetStrip = function (ccx, ccz, uux, uuz, L, W, strong) {
      const ul = Math.hypot(uux, uuz) || 1; uux /= ul; uuz /= ul;
      const vvx = -uuz, vvz = uux;
      const hl = L / 2, hw = W / 2;
      const cs = [
        proj(ccx - uux * hl - vvx * hw, 0.3, ccz - uuz * hl - vvz * hw),
        proj(ccx + uux * hl - vvx * hw, 0.3, ccz + uuz * hl - vvz * hw),
        proj(ccx + uux * hl + vvx * hw, 0.3, ccz + uuz * hl + vvz * hw),
        proj(ccx - uux * hl + vvx * hw, 0.3, ccz - uuz * hl + vvz * hw)
      ];
      ctxO.beginPath();
      ctxO.moveTo(cs[0].x, cs[0].y); for (let i = 1; i < 4; i++) ctxO.lineTo(cs[i].x, cs[i].y); ctxO.closePath();
      ctxO.fillStyle = strong ? 'rgba(255,110,36,0.22)' : 'rgba(255,140,60,0.13)';
      ctxO.fill();
      ctxO.strokeStyle = strong ? 'rgba(255,130,46,0.98)' : 'rgba(255,160,70,0.8)';
      ctxO.lineWidth = strong ? 2.8 : 1.8;
      ctxO.setLineDash(strong ? [] : [8, 6]);
      ctxO.stroke(); ctxO.setLineDash([]);
      // 폭격 진행 방향 화살표 (뒤쪽 → 앞쪽 끝)
      const p0 = proj(ccx - uux * hl * 0.55, 0.3, ccz - uuz * hl * 0.55);
      const p1 = proj(ccx + uux * hl * 0.92, 0.3, ccz + uuz * hl * 0.92);
      ctxO.strokeStyle = strong ? '#ffe25a' : 'rgba(255,220,130,0.8)'; ctxO.lineWidth = strong ? 3 : 2;
      ctxO.beginPath(); ctxO.moveTo(p0.x, p0.y); ctxO.lineTo(p1.x, p1.y); ctxO.stroke();
      const ang = Math.atan2(p1.y - p0.y, p1.x - p0.x), ah = strong ? 13 : 10;
      ctxO.beginPath();
      ctxO.moveTo(p1.x, p1.y); ctxO.lineTo(p1.x - Math.cos(ang - 0.45) * ah, p1.y - Math.sin(ang - 0.45) * ah);
      ctxO.moveTo(p1.x, p1.y); ctxO.lineTo(p1.x - Math.cos(ang + 0.45) * ah, p1.y - Math.sin(ang + 0.45) * ah);
      ctxO.stroke();
      // 중심점
      const pc = proj(ccx, 0.3, ccz);
      ctxO.beginPath(); ctxO.arc(pc.x, pc.y, strong ? 5.5 : 4, 0, TAU); ctxO.fillStyle = '#ffe25a'; ctxO.fill();
      ctxO.strokeStyle = '#3a1c08'; ctxO.lineWidth = 1.4; ctxO.stroke();
      // 라벨 (v4: 실시간 길이×폭)
      const pe = cs[2];
      if (strong) {
        const label = Math.round(L) + '×' + Math.round(W) + 'm';
        ctxO.font = 'bold 13px Pretendard, Arial, sans-serif'; ctxO.textAlign = 'left'; ctxO.textBaseline = 'middle';
        const tw = ctxO.measureText(label).width;
        ctxO.fillStyle = 'rgba(10,8,4,.74)';
        if (ctxO.roundRect) { ctxO.beginPath(); ctxO.roundRect(pe.x + 8, pe.y - 13, tw + 14, 24, 7); ctxO.fill(); } else ctxO.fillRect(pe.x + 8, pe.y - 13, tw + 14, 24);
        ctxO.fillStyle = '#ffd9a8';
        ctxO.fillText(label, pe.x + 15, pe.y - 1);
      }
    };
    // armed preview
    const hov = cmd.hover;
    if (game.armed && hov) {
      const a = game.armed;
      if (a === 'art' || a === 'nuke') {
        const rad = a === 'nuke' ? 36 : 9.6;
        const c = clampPolar(hov.x, hov.z, a === 'nuke' ? 44 : 28, 250);
        ctxO.beginPath();
        for (let i = 0; i <= 40; i++) {
          const ang = (i / 40) * TAU;
          const p = proj(c.x + Math.cos(ang) * rad, 0.3, c.z + Math.sin(ang) * rad);
          if (i === 0) ctxO.moveTo(p.x, p.y); else ctxO.lineTo(p.x, p.y);
        }
        ctxO.strokeStyle = a === 'nuke' ? 'rgba(255,230,110,0.95)' : 'rgba(255,188,74,0.95)';
        ctxO.lineWidth = 2; ctxO.setLineDash([7, 5]); ctxO.stroke(); ctxO.setLineDash([]);
        if (a === 'nuke') {
          const p = proj(c.x, 0.3, c.z);
          ctxO.strokeStyle = 'rgba(255,230,110,0.95)'; ctxO.lineWidth = 2;
          ctxO.beginPath(); ctxO.moveTo(p.x - 9, p.y); ctxO.lineTo(p.x + 9, p.y); ctxO.moveTo(p.x, p.y - 9); ctxO.lineTo(p.x, p.y + 9); ctxO.stroke();
        }
      } else if (a === 'carpet') {
        // v4.1: 무장 즉시 기본 띠가 배치되므로 호버 미리보기는 그리지 않는다(띠는 아래에서 strong으로 항상 표시)
      } else if (a === 'naval') {
        const c = clampPolar(hov.x, hov.z, 30, 240);
        ctxO.beginPath();
        for (let i = 0; i <= 40; i++) {
          const ang = (i / 40) * TAU;
          const p = proj(c.x + Math.cos(ang) * 9.6, 0.3, c.z + Math.sin(ang) * 9.6);
          if (i === 0) ctxO.moveTo(p.x, p.y); else ctxO.lineTo(p.x, p.y);
        }
        ctxO.strokeStyle = 'rgba(120,210,255,0.95)'; ctxO.lineWidth = 2.2; ctxO.setLineDash([10, 6]); ctxO.stroke(); ctxO.setLineDash([]);
        const pn = proj(c.x, 0.3, c.z);
        ctxO.strokeStyle = 'rgba(120,210,255,0.95)'; ctxO.lineWidth = 2.2;
        ctxO.beginPath(); ctxO.moveTo(pn.x - 11, pn.y); ctxO.lineTo(pn.x + 11, pn.y); ctxO.moveTo(pn.x, pn.y - 11); ctxO.lineTo(pn.x, pn.y + 11); ctxO.stroke();
      } else if (a === 'tank') {
        const c = clampPolar(hov.x, hov.z, 38, 130);
        const p0 = proj(polarX(R_LINE, clamp(toPolar(c.x, c.z).th, -1.5, 1.5)), 0.3, polarZ(R_LINE, clamp(toPolar(c.x, c.z).th, -1.5, 1.5)));
        const p1 = proj(c.x, 0.3, c.z);
        ctxO.strokeStyle = 'rgba(111,208,255,0.95)'; ctxO.lineWidth = 2.5; ctxO.setLineDash([8, 6]);
        ctxO.beginPath(); ctxO.moveTo(p0.x, p0.y); ctxO.lineTo(p1.x, p1.y); ctxO.stroke(); ctxO.setLineDash([]);
        ctxO.beginPath(); ctxO.arc(p1.x, p1.y, 9, 0, TAU); ctxO.stroke();
      }
    }
    if (game.armed === 'carpet' && carpetAim.stage === 2) {
      drawCarpetStrip(carpetAim.x, carpetAim.z, carpetAim.ux, carpetAim.uz, carpetAim.len, carpetAim.wid, true);
      if (carpetAim.dragging) {
        // 드래그 중 시작점(손가락을 누른 자리) 마커
        const ps = proj(carpetAim.sx, 0.3, carpetAim.sz);
        ctxO.beginPath(); ctxO.arc(ps.x, ps.y, 9, 0, TAU); ctxO.strokeStyle = '#ffe25a'; ctxO.lineWidth = 3; ctxO.stroke();
        ctxO.beginPath(); ctxO.arc(ps.x, ps.y, 3.5, 0, TAU); ctxO.fillStyle = '#ffe25a'; ctxO.fill();
      }
    }
    if (hov && game.armed) {
      ctxO.fillStyle = 'rgba(255,255,255,0.85)';
      ctxO.beginPath(); ctxO.arc(hov.x, hov.y, 3.5, 0, TAU); ctxO.fill();
    }
  }

  // ───────────────────────── 3D ground marker (command view) ─────────────────────────
  function updateTargetRing() {
    const armCarpet = game.armed === 'carpet';
    const carpetMark = armCarpet && (carpetAim.stage > 0);
    const show = state === 'playing' && mode === 'cmd' && !!game.armed && !nuke.active && (!!cmd.hover || carpetMark);
    targetRing.visible = show; targetRing2.visible = show;
    if (!show) return;
    const a = game.armed;
    let c = cmd.hover, rad = 6;
    if (a === 'art') { c = clampPolar(c.x, c.z, 28, 250); rad = 9.6; targetRing.material.color.setHex(0xffb84a); targetRing2.material.color.setHex(0xffb84a); }
    else if (a === 'nuke') { c = clampPolar(c.x, c.z, 44, 250); rad = 36; targetRing.material.color.setHex(0xffe25a); targetRing2.material.color.setHex(0xffe25a); }
    else if (a === 'naval') { c = clampPolar(c.x, c.z, 30, 240); rad = 9.6; targetRing.material.color.setHex(0x78d2ff); targetRing2.material.color.setHex(0x78d2ff); }
    else if (a === 'tank') { c = clampPolar(c.x, c.z, 38, 130); rad = 4.5; targetRing.material.color.setHex(0x6fd0ff); targetRing2.material.color.setHex(0x6fd0ff); }
    else if (a === 'carpet') {
      // v4.1: 무장 즉시 띠가 배치되므로 항상 띠 중심에 링 표시
      if (carpetAim.stage === 2) { c = { x: carpetAim.x, z: carpetAim.z }; rad = clamp(carpetAim.wid * 0.32, 3, 9); }
      else { targetRing.visible = false; targetRing2.visible = false; return; }
      targetRing.material.color.setHex(0xff9a3c); targetRing2.material.color.setHex(0xff9a3c);
    }
    else { targetRing.visible = false; targetRing2.visible = false; return; }
    targetRing.position.set(c.x, 0.35, c.z); targetRing.scale.setScalar(rad);
    targetRing2.position.set(c.x, 0.35, c.z); targetRing2.scale.setScalar(rad * 1.14);
    targetRing2.rotation.z = wsTime * 0.6;
  }

  // ───────────────────────── run control ─────────────────────────
  function resetRun() {
    curWid = 'm1919'; swapT = 0;
    gameSpeed = 1; updateSpeedUI();
    for (let i = 0; i < WEAPON_ORDER.length; i++) gunModels[WEAPON_ORDER[i]].group.visible = WEAPON_ORDER[i] === curWid;
    updateWeaponUI();
    for (const ty of TYPE_KEYS) { units[ty].length = 0; unitIM[ty].count = 0; }
    flagIM.count = 0;
    for (const tk of tanks) disposeGroup(tk.tk.group); tanks.length = 0;
    for (const p of planes) disposeGroup(p.g); planes.length = 0;
    for (const b of bombs) { b.on = false; b.m.visible = false; }
    for (const s of mortarShells) { s.on = false; s.m.visible = false; }
    allies.length = 0; squads.length = 0;
    for (const ty of ALLY_KEYS) allyIM[ty].count = 0;
    pending.length = 0;
    smokeP.clear(); fireP.clear(); flashS.clear(); fireS.clear(); smokeS.clear(); tracers.clear(); rings.clear(); casings.clear();
    Object.assign(game, {
      wave: 0, waveActive: false, queue: [], spawnT: 0, waveKills: 0, waveTotal: 0,
      waveRate: 2, waveSp: 1, hpMul: 1, waveFinal: false, interT: 0, interNext: 1,
      defense: 100, points: 80, gauge: 0, nukeUnlocked: false, nukeUsed: false, nukeUses: 0, navalCd: 0,
      kills: 0, score: 0, time: 0, shots: 0, hits: 0, carpetT: 0,
      heat: 0, ammo: WEAPONS.m1919.ammoMax, overheated: false, reloading: false, reloadT: 0,
      firing: false, fireAcc: 0, armed: null,
      shotsBy: { m1919: 0, mg42: 0, m2: 0 }, weaponSwaps: 0,
      breached: false, hp: 100, playerAlive: true, allyKills: 0, allyShots: 0,
      squadSeq: 0, alliesLost: 0, orderPing: null, playerDownT: 0
    });
    playerV.st = 0;
    infinite = false;
    nuke.active = false; nuke.phase = 0; nuke.t = 0; nuke.dropped = false;
    for (let i = 0; i < navalShells.length; i++) { navalShells[i].on = false; navalShells[i].m.visible = false; }
    formSeq = 0; spawnSeq = 0;
    aim.yaw = 0; aim.pitch = 0.0; aim.tyaw = 0; aim.tpitch = 0.0;
    recoilP = 0; recoilY = 0; gunKick = 0; trauma = 0; blastI = 0; blastLight.intensity = 0;
    // v3/v4 상태 초기화 (토글 자체는 유지)
    carpetAim.active = false; carpetAim.stage = 0; carpetAim.dragging = false; carpetAim.len = CARPET_LEN_DEF; carpetAim.wid = CARPET_WID_DEF;
    autoState.wantFire = false; autoState.target = null; autoState.targetTy = null; autoState.aligned = false; autoState.heatHold = false; autoState.steering = false; autoState.lastManualAim = -99;
    aiState.thinkT = 0.8; aiState.rtsT = 0.6; aiState.burstT = 0; aiState.restT = 0; aiState.bursting = true; aiState.hot = null; aiState.hotT = 0;
    aiState.lastSupportT = -99; aiState.lastBuildT = -99; aiState.lastRtsTry = -99; aiState.lastRtsAt = -99; aiState.lastNukeTryT = -99;
    aiState.lastAction = ''; aiState.lastActionAt = -99;
    aiState.stats = { supportUses: 0, buildUses: 0, rtsOrders: 0, nukeUses: 0, burstVolleys: 0, nukeSkips: 0 };
    game.carpetLast = null;
    sceneDark = 0; sceneDarkT = 0; hemiFlash = 0; ashT = 0;
    cmd.px = 0; cmd.pz = -14; cmd.zoom = 1; cmd.hover = null; cmd.touched = false;
    cmdPointers.clear(); cmdPinch = null; cmdBox.active = false; shiftZoomPrev = -1;
    el.fxFlash.classList.remove('on'); el.fxHurt.classList.remove('on');
    resetZoom();
    if (guidonMesh) guidonMesh.visible = true;
    document.body.classList.remove('cine', 'nukefx', 'lowdef', 'breached', 'gunner-down', 'scoped', 'zoomed');
    el.breachWarn.classList.add('hidden');
    mode = 'fp'; document.body.dataset.mode = 'fp';
    updateArmUI(); armCache = null; updateArmClasses();
    hudCache.defW = hudCache.gW = hudCache.heatW = hudCache.hpW = undefined;
    rtsDirty = true; rtsSig = '';
    // 초기 아군 전력 배치 (소총수 · 기관총조 · 박격포조 · T-34)
    deployStart();
    updateAllies(0.001);
    updateAutoUI();
    updateHud();
    updateLayoutVars();
    updateTitleBest();
  }

  function startGame() {
    ensureAudio();
    resetRun();
    el.title.classList.add('hidden');
    el.hud.classList.remove('hidden');
    updateLayoutVars();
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
        ['방어선', game.breached ? '붕괴' : Math.ceil(game.defense) + '%'],
        ['아군 생존', (alliesAliveCount() + livingTanks()) + '명'],
        ['사수 HP', Math.ceil(game.hp) + (game.playerAlive ? '' : ' (전투불능)')],
        ['지원 포인트', Math.floor(game.points) + 'p'],
        ['격파', game.kills.toLocaleString() + '명'],
        ['점수', Math.floor(game.score).toLocaleString()],
        ['조작', isTouch ? '드래그 조준 · FIRE 연사 · 🔭 조준경 · 지휘 버튼' : '마우스 조준 · 클릭/스페이스 사격 · Z/우클릭 조준경 · V 지휘']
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
        ['방어선 잔존', game.breached ? '붕괴' : Math.max(0, Math.ceil(game.defense)) + '%'],
        ['아군 생존', (alliesAliveCount() + livingTanks()) + '명']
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

  // 진짜 패배: 고대 군대가 아군 전력(아군 병사 + 전차 + 사수)을 완전히 전멸시켰을 때만 호출된다.
  function gameOver(reason) {
    if (state !== 'playing') return;
    state = 'gameover'; game.firing = false; game.armed = null; updateArmUI();
    saveBest(); A.defeat();
    const p = fromPolar(rand(2, 8), rand(-0.4, 0.4));
    fxExplosion(p.x, p.z, 'arty');
    fxExplosion(p.x + rand(-6, 6), p.z + rand(-2, 2), 'bomb');
    showModal({
      title: '💀 전군 전멸',
      sub: '고대 대군이 아군 전력을 모두 섬멸했다 — 제 ' + game.wave + '웨이브에서 패배',
      stats: [
        ['도달 웨이브', (infinite ? '무한 ' : '') + game.wave + (infinite ? '' : ' / 8')],
        ['격파', game.kills.toLocaleString() + '명'],
        ['점수', Math.floor(game.score).toLocaleString() + '점'],
        ['플레이 시간', fmtTime(game.time)],
        ['아군 전사', game.alliesLost.toLocaleString() + '명'],
        ['방어선', game.breached ? '붕괴' : Math.max(0, Math.ceil(game.defense)) + '%']
      ],
      buttons: [
        { label: '🔄 다시 시작', cls: 'primary', fn: function () { hideModal(); resetRun(); state = 'playing'; el.title.classList.add('hidden'); el.hud.classList.remove('hidden'); beginCamMix(0.1); startWave(1); } },
        { label: '🏠 타이틀', fn: toTitle }
      ]
    });
  }

  function setMode(m, dur) {
    if (mode === m) return;
    if (m === 'fp' && !game.playerAlive) { toast('사수 전투불능 — 지휘 뷰에서 남은 병력을 지휘'); return; }
    mode = m;
    document.body.dataset.mode = m;
    if (m === 'cmd') {
      game.firing = false; game.armed = null; carpetAim.active = false; updateArmUI(); armCache = null; updateArmClasses();
      autoState.wantFire = false; autoState.target = null; autoState.steering = false;
      resetZoom();
      if (camera.aspect < 0.8 && !cmd.touched) cmd.zoom = 1.25;
      cmd.hover = null;
      cmdPointers.clear(); cmdPinch = null; cmdBox.active = false;
    } else { game.armed = null; carpetAim.active = false; updateArmUI(); armCache = null; updateArmClasses(); }
    beginCamMix(dur == null ? 0.45 : dur);
    updateHud();
    updateRtsBar(true);
    updateLayoutVars();
  }
  function toggleView() {
    if (state !== 'playing' || nuke.active) return;
    if (!game.playerAlive) { toast('사수 전투불능 — 지휘 뷰에서 남은 병력을 지휘'); return; }
    ensureAudio(); A.click();
    setMode(mode === 'fp' ? 'cmd' : 'fp');
  }

  // ───────────────────────── 조준경(ADS) ─────────────────────────
  function setZoomStep(i) {
    zoom.step = clamp(i, 0, ZOOM_STEPS.length - 1);
    zoom.target = ZOOM_STEPS[zoom.step];
    document.body.dataset.zoom = String(zoom.step);
    document.body.classList.toggle('zoomed', zoom.step > 0);
    el.scopeMag.textContent = zoom.target + '×';
    el.btnZoomTx.textContent = zoom.target + '×';
  }
  function cycleZoom() {
    if (state !== 'playing' || mode !== 'fp' || nuke.active || !game.playerAlive) return;
    ensureAudio();
    setZoomStep((zoom.step + 1) % ZOOM_STEPS.length);
    A.click();
    toast('조준경 ' + zoom.target + '×' + (zoom.step === 0 ? ' — 기본 시야' : ' — 정밀 사격'));
  }
  function resetZoom() {
    zoom.step = 0; zoom.target = 1; zoom.cur = 1;
    document.body.dataset.zoom = '0';
    document.body.classList.remove('zoomed', 'scoped');
    if (el.scope) el.scope.classList.add('hidden');
    if (el.scopeMag) el.scopeMag.textContent = '2.5×';
    if (el.btnZoomTx) el.btnZoomTx.textContent = '1×';
  }

  // ───────────────────────── input ─────────────────────────
  let aimPid = null, aimLX = 0, aimLY = 0;
  let cmdPtr = null;
  const cmdPointers = new Map();
  let cmdPinch = null;
  const keys = { left: false, right: false, up: false, down: false };
  let shiftZoomPrev = -1;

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

  // 지휘 뷰 카메라 메트릭 (줌 높이 D: cmd.zoom에 비례)
  function cmdMetrics() {
    const aspect = camera.aspect, tanV = Math.tan(FOV * Math.PI / 360), tanH = tanV * aspect;
    const fitW = aspect > 1.05 ? 152 : (aspect > 0.8 ? 134 : 104);   // v4.1: 250m+ 스폰 거리까지 한눈에
    const D = (fitW / tanH) * cmd.zoom;
    const pitch = aspect > 0.8 ? 0.88 : 0.88 + (0.8 - aspect) * 0.8;
    return { D: D, pitch: pitch, sinP: Math.sin(pitch), tanV: tanV, tanH: tanH };
  }
  // 화면 픽셀 이동 → 지면 월드 이동 (줌 거리 D에 비례하는 시원한 1:1 추종, 피드백 루프 없음)
  function panByPixels(dxPix, dyPix) {
    const r = canvas.getBoundingClientRect();
    const mtx = cmdMetrics();
    const wppX = (2 * mtx.D * mtx.tanH) / Math.max(1, r.width);
    const wppY = (2 * mtx.D * mtx.tanV) / Math.max(1, r.height) / Math.max(0.3, mtx.sinP);
    cmd.px = clamp(cmd.px - dxPix * wppX, -210, 210);
    cmd.pz = clamp(cmd.pz - dyPix * wppY, -260, 82);
    cmd.touched = true;
  }
  const CMD_ZOOM_MIN = 0.42, CMD_ZOOM_MAX = 2.4;
  function zoomCmdBy(f) { cmd.zoom = clamp(cmd.zoom * f, CMD_ZOOM_MIN, CMD_ZOOM_MAX); cmd.touched = true; }

  canvas.addEventListener('contextmenu', (e) => e.preventDefault());
  canvas.addEventListener('pointerdown', (e) => {
    ensureAudio();
    if (state !== 'playing') return;
    if (nuke.active) { if (nuke.phase === 1) skipNuke(); return; }
    const isMouse = e.pointerType === 'mouse';
    if (mode === 'cmd') {
      // PC 우클릭: 선택 부대에 이동/집중 공격 명령
      if (isMouse && e.button === 2) { e.preventDefault(); cmdTap(e.clientX, e.clientY, true); return; }
      if (isMouse && e.button !== 0) return;
      cmdPointers.set(e.pointerId, { x: e.clientX, y: e.clientY });
      if (cmdPointers.size === 1) {
        const g0 = screenToGround(e.clientX, e.clientY);
        cmd.hover = g0 ? { x: g0.x, y: e.clientY, z: g0.z } : null;
        if (isMouse && e.shiftKey) {
          // PC Shift+드래그: 박스 선택
          cmdBox.active = true; cmdBox.x0 = cmdBox.x1 = e.clientX; cmdBox.y0 = cmdBox.y1 = e.clientY;
          cmdPtr = { id: e.pointerId, sx: e.clientX, sy: e.clientY, lx: e.clientX, ly: e.clientY, t: performance.now(), moved: true, box: true };
        } else {
          cmdPtr = { id: e.pointerId, sx: e.clientX, sy: e.clientY, lx: e.clientX, ly: e.clientY, t: performance.now(), moved: false, box: false, held: false, carpet: game.armed === 'carpet' };
          // v4.1: 융단폭격 원-드래그 — 누른 지점이 시작점(드래그 시작 전까지는 띠를 건드리지 않음, 떼면 탭=이동)
          if (cmdPtr.carpet && g0) { cmdPtr.gx = g0.x; cmdPtr.gz = g0.z; }
        }
      } else if (cmdPointers.size === 2) {
        // 두 손가락 핀치 줌 + 두 손가락 팬
        const pts = Array.from(cmdPointers.values());
        cmdPinch = { dist: Math.hypot(pts[0].x - pts[1].x, pts[0].y - pts[1].y) || 1, mx: (pts[0].x + pts[1].x) / 2, my: (pts[0].y + pts[1].y) / 2 };
        if (cmdPtr) { if (cmdPtr.carpet && cmdPtr.carpetActive) { carpetDragEnd(); cmdPtr.carpetActive = false; } cmdPtr.moved = true; }
        cmdBox.active = false;
      }
      try { canvas.setPointerCapture(e.pointerId); } catch (err) {}
      e.preventDefault();
      return;
    }
    // fp
    if (isMouse) {
      if (e.button === 2) { e.preventDefault(); cycleZoom(); return; } // 우클릭 = 조준경 단계 전환
      if (e.button !== 0) { e.preventDefault(); return; }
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
      const dxm = e.clientX - lastMouse.x, dym = e.clientY - lastMouse.y;
      const hadLast = lastMouse.on;
      lastMouse.x = e.clientX; lastMouse.y = e.clientY; lastMouse.on = true;
      if (mode === 'fp') {
        autoState.lastManualAim = wsTime;
        const r = canvas.getBoundingClientRect();
        const nx = (e.clientX - r.left) / r.width, ny = (e.clientY - r.top) / r.height;
        if (zoom.target <= 1.001) {
          // 절대 스위블 매핑 (기본 시야): 마우스 위치 = 기관총 방향
          aim.tyaw = clamp(-(nx - 0.5) * 2.7, -1.5, 1.5);
          aim.tpitch = clamp((0.5 - ny) * 1.3, -0.68, 0.34);
        } else if (hadLast) {
          // 조준경 확대 중: 상대 이동 + 배율만큼 감속(정밀 조준)
          const k = 1 / zoom.cur;
          aim.tyaw = clamp(aim.tyaw - dxm * 0.0024 * k, -1.5, 1.5);
          aim.tpitch = clamp(aim.tpitch - dym * 0.0020 * k, -0.68, 0.34);
        }
      } else {
        const g = screenToGround(e.clientX, e.clientY);
        if (g) cmd.hover = { x: g.x, y: e.clientY, z: g.z };
        if (cmdPtr && cmdPtr.id === e.pointerId) {
          if (cmdBox.active && cmdPtr.box) { cmdBox.x1 = e.clientX; cmdBox.y1 = e.clientY; return; }
          if (!cmdPtr.moved && Math.hypot(e.clientX - cmdPtr.sx, e.clientY - cmdPtr.sy) > 8) cmdPtr.moved = true;
          if (cmdPtr.moved) {
            if (cmdPtr.carpet) {
              // v4.1: 드래그 중 — 누른 지점(시작점)→현재 포인터(끝점)로 방향·길이 실시간 갱신
              if (!cmdPtr.carpetActive) { cmdPtr.carpetActive = true; carpetDragStart(cmdPtr.gx, cmdPtr.gz); }
              if (g) carpetDragTo(g.x, g.z);
            } else panByPixels(e.clientX - cmdPtr.lx, e.clientY - cmdPtr.ly);
          }
          cmdPtr.lx = e.clientX; cmdPtr.ly = e.clientY;
        }
      }
      return;
    }
    // touch
    if (mode === 'cmd') {
      if (cmdPointers.has(e.pointerId)) cmdPointers.set(e.pointerId, { x: e.clientX, y: e.clientY });
      if (cmdPointers.size >= 2) {
        const pts = Array.from(cmdPointers.values());
        const d = Math.hypot(pts[0].x - pts[1].x, pts[0].y - pts[1].y) || 1;
        const midx = (pts[0].x + pts[1].x) / 2, midy = (pts[0].y + pts[1].y) / 2;
        if (cmdPinch) {
          zoomCmdBy(cmdPinch.dist / d);   // 손가락 벌리면 확대(줌 높이 감소)
          panByPixels(midx - cmdPinch.mx, midy - cmdPinch.my);
        }
        cmdPinch = { dist: d, mx: midx, my: midy };
        return;
      }
      if (cmdPtr && cmdPtr.id === e.pointerId) {
        if (!cmdPtr.moved && Math.hypot(e.clientX - cmdPtr.sx, e.clientY - cmdPtr.sy) > 8) cmdPtr.moved = true;
        if (cmdPtr.moved) {
          if (cmdPtr.carpet) {
            if (!cmdPtr.carpetActive) { cmdPtr.carpetActive = true; carpetDragStart(cmdPtr.gx, cmdPtr.gz); }
            const g2 = screenToGround(e.clientX, e.clientY);
            if (g2) carpetDragTo(g2.x, g2.z);
          } else panByPixels(e.clientX - cmdPtr.lx, e.clientY - cmdPtr.ly);
        }
        cmdPtr.lx = e.clientX; cmdPtr.ly = e.clientY;
      }
      return;
    }
    if (e.pointerId === aimPid) {
      autoState.lastManualAim = wsTime;
      const dx = e.clientX - aimLX, dy = e.clientY - aimLY;
      aimLX = e.clientX; aimLY = e.clientY;
      const k = 1 / zoom.cur; // ADS 중에는 배율만큼 정밀 감속
      aim.tyaw = clamp(aim.tyaw - dx * 0.0056 * k, -1.5, 1.5);
      aim.tpitch = clamp(aim.tpitch - dy * 0.0040 * k, -0.68, 0.34);
    }
  });
  function canvasPointerEnd(e) {
    if (state !== 'playing') return;
    cmdPointers.delete(e.pointerId);
    if (cmdPointers.size < 2) cmdPinch = null;
    if (mode === 'cmd' && cmdPtr && cmdPtr.id === e.pointerId) {
      const dtBtn = performance.now() - cmdPtr.t;
      if (cmdPtr.box && cmdBox.active) {
        const x0 = Math.min(cmdBox.x0, cmdBox.x1), x1 = Math.max(cmdBox.x0, cmdBox.x1);
        const y0 = Math.min(cmdBox.y0, cmdBox.y1), y1 = Math.max(cmdBox.y0, cmdBox.y1);
        if (x1 - x0 > 6 && y1 - y0 > 6) {
          let n = 0;
          for (let s = 0; s < squads.length; s++) {
            const sq = squads[s];
            if (squadAliveCount(sq) <= 0) { sq.selected = false; continue; }
            let inside = false;
            if (sq.ty === 'tank') { const tk = sq.tank; if (tk) { const p = proj(tk.x, groundH(tk.x, tk.z) + 1, tk.z); inside = p.x >= x0 && p.x <= x1 && p.y >= y0 && p.y <= y1; } }
            else { for (let i = 0; i < sq.members.length; i++) { const a = sq.members[i]; if (a.st !== 0) continue; const p = proj(a.x, groundH(a.x, a.z) + 1.2, a.z); if (p.x >= x0 && p.x <= x1 && p.y >= y0 && p.y <= y1) { inside = true; break; } } }
            sq.selected = inside; if (inside) n++;
          }
          rtsDirty = true;
          toast(n ? '박스 선택 — ' + n + '개 부대' : '선택된 부대 없음');
        }
        cmdBox.active = false; cmdPtr = null;
        return;
      }
      if (cmdPtr.carpet) {
        // v4.1: 융단폭격 — 드래그를 뗐으면 그 자리에서 확정, 짧은 탭이면 띠 중심만 그 지점으로 이동
        if (cmdPtr.carpetActive) {
          const g = screenToGround(e.clientX, e.clientY);
          if (g) carpetDragTo(g.x, g.z);
          carpetDragEnd();
          A.click();
          toast('✈️ 융단폭격 띠 ' + Math.round(carpetAim.len) + '×' + Math.round(carpetAim.wid) + 'm — [투하!]');
        } else if (!cmdPtr.moved) {
          const g = screenToGround(e.clientX, e.clientY);
          if (g) { carpetTapMove(g.x, g.z); A.click(); }
        }
        cmdPtr = null;
        return;
      }
      if (!cmdPtr.moved && dtBtn < 600 && !cmdPtr.held) {
        cmdTap(e.clientX, e.clientY, false);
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
      zoomCmdBy(1 + Math.sign(e.deltaY) * 0.12);
    }
  }, { passive: false });

  window.addEventListener('keydown', (e) => {
    const k = e.key.toLowerCase();
    if (k === ' ' || k === 'spacebar') {
      e.preventDefault();
      if (state === 'playing' && mode === 'fp' && !nuke.active && game.playerAlive) { ensureAudio(); game.firing = true; }
      return;
    }
    if (k === 'shift') {
      // Shift 누르고 있는 동안 2.5× 조준경 (놓치면 복원)
      if (!e.repeat && state === 'playing' && mode === 'fp' && !nuke.active && game.playerAlive) {
        shiftZoomPrev = zoom.step;
        if (zoom.step === 0) setZoomStep(1);
      }
      return;
    }
    if (e.repeat) return;
    if (k === 'f') { toggleAutoFire(); return; }
    if (k === 'g') { toggleAiPlay(); return; }
    if (k === 't') { toggleGameSpeed(); return; }
    if (k === 'v') { toggleView(); return; }
    if (k === 'z') { cycleZoom(); return; }
    if (k === 'escape' || k === 'p') { if (state === 'playing' && !nuke.active) pauseGame(); else if (state === 'paused') resumeGame(); return; }
    if (k === 'm') { toggleSound(); return; }
    if (k === 'r') { if (state === 'playing' && !nuke.active) startReload(true); return; }
    if (k >= '1' && k <= '3' && mode === 'fp') { if (state === 'playing') { ensureAudio(); setWeapon(WEAPON_ORDER[parseInt(k, 10) - 1]); } return; }
    if (k >= '1' && k <= '5') { useSupportButton(['art', 'tank', 'carpet', 'nuke', 'naval'][parseInt(k, 10) - 1]); return; }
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
    if (k === 'shift') {
      if (shiftZoomPrev === 0 && zoom.step === 1) setZoomStep(0);
      shiftZoomPrev = -1;
      return;
    }
    if (k === 'arrowleft' || k === 'a') keys.left = false;
    else if (k === 'arrowright' || k === 'd') keys.right = false;
    else if (k === 'arrowup' || k === 'w') keys.up = false;
    else if (k === 'arrowdown' || k === 's') keys.down = false;
  });
  window.addEventListener('blur', () => { game.firing = false; keys.left = keys.right = keys.up = keys.down = false; aimPid = null; cmdPtr = null; cmdPointers.clear(); cmdPinch = null; cmdBox.active = false; carpetDragEnd(); });
  window.addEventListener('pointerdown', () => { ensureAudio(); }, { capture: true });

  // buttons
  el.btnStart.addEventListener('click', (e) => { e.preventDefault(); el.btnStart.blur(); startGame(); });
  el.btnView.addEventListener('click', (e) => { e.preventDefault(); el.btnView.blur(); toggleView(); });
  if (el.btnZoom) el.btnZoom.addEventListener('click', (e) => { e.preventDefault(); el.btnZoom.blur(); cycleZoom(); });
  el.btnPause.addEventListener('click', (e) => { e.preventDefault(); el.btnPause.blur(); pauseGame(); });
  if (el.btnSpeed) el.btnSpeed.addEventListener('click', (e) => { e.preventDefault(); el.btnSpeed.blur(); toggleGameSpeed(); });
  // 🔊 소리: 탭 = 음소거 토글(해제 시 두 채널 확인음), 600ms 이상 길게 = 상태 유지한 채 확인음 테스트
  let soundHoldTO = 0, soundHoldFired = false;
  el.btnSound.addEventListener('pointerdown', (e) => {
    soundHoldFired = false;
    clearTimeout(soundHoldTO);
    soundHoldTO = setTimeout(() => { soundHoldFired = true; soundTest(); }, 600);
  });
  ['pointerup', 'pointercancel', 'pointerleave'].forEach((ev) => el.btnSound.addEventListener(ev, () => clearTimeout(soundHoldTO)));
  el.btnSound.addEventListener('click', (e) => {
    e.preventDefault(); clearTimeout(soundHoldTO); el.btnSound.blur();
    if (soundHoldFired) { soundHoldFired = false; return; }
    toggleSound();
  });
  // v3: 자동사격 · AI 플레이 토글
  if (el.btnAuto) el.btnAuto.addEventListener('click', (e) => { e.preventDefault(); el.btnAuto.blur(); toggleAutoFire(); });
  if (el.btnAi) el.btnAi.addEventListener('click', (e) => { e.preventDefault(); el.btnAi.blur(); toggleAiPlay(); });
  // v4.1: 융단폭격 간단 패널 — 폭 버튼 3개(14/26/40m) + [투하!] + [취소]만
  if (el.carpetPresets) el.carpetPresets.addEventListener('click', (e) => {
    const b = e.target.closest ? e.target.closest('[data-w]') : null;
    if (b && game.armed === 'carpet') { e.preventDefault(); ensureAudio(); A.click(); setCarpetWid(parseFloat(b.dataset.w)); }
  });
  if (el.carpetFire) el.carpetFire.addEventListener('click', (e) => { e.preventDefault(); ensureAudio(); if (confirmCarpetAim()) A.click(); });
  if (el.carpetCancel) el.carpetCancel.addEventListener('click', (e) => { e.preventDefault(); A.click(); cancelSupportAim(); });
  el.tSound.addEventListener('click', (e) => { e.preventDefault(); el.tSound.blur(); toggleSound(); });
  el.btnHowto.addEventListener('click', (e) => { e.preventDefault(); el.btnHowto.blur(); el.howto.classList.toggle('hidden'); A.click(); });
  // +/- 지휘 줌 버튼: 한 번 누르면 크게, 길게 누르면 연속 줌
  function bindHoldZoom(id, factor) {
    const btn = $(id);
    let t0 = 0, iv = 0;
    const stop = () => { clearTimeout(t0); clearInterval(iv); iv = 0; };
    btn.addEventListener('pointerdown', (e) => {
      e.preventDefault(); ensureAudio();
      if (state !== 'playing' || mode !== 'cmd') return;
      zoomCmdBy(factor);
      try { btn.setPointerCapture(e.pointerId); } catch (err) {}
      t0 = setTimeout(() => {
        iv = setInterval(() => {
          if (state === 'playing' && mode === 'cmd') zoomCmdBy(factor > 1 ? 1.075 : 0.93);
          else stop();
        }, 55);
      }, 240);
    });
    ['pointerup', 'pointercancel', 'lostpointercapture'].forEach((ev) => btn.addEventListener(ev, stop));
    btn.addEventListener('click', (e) => e.preventDefault());
  }
  bindHoldZoom('z-in', 0.64);
  bindHoldZoom('z-out', 1 / 0.64);
  supBtns.forEach((b) => b.addEventListener('click', (e) => { e.preventDefault(); b.blur(); useSupportButton(b.dataset.sup); }));
  // v4.2: 화기 선택 바 — 모바일·PC 모두 한 손으로 톡톡 전환
  wpnBtns.forEach((b) => b.addEventListener('click', (e) => { e.preventDefault(); b.blur(); if (state === 'playing') { ensureAudio(); setWeapon(b.dataset.w); } }));

  // RTS 바: 분대 칩·필터·홀드·증원 버튼 (이벤트 위임)
  el.rtsBar.addEventListener('click', (e) => {
    const tgt = e.target;
    const chip = tgt.closest ? tgt.closest('.sq-chip') : null;
    if (chip) {
      const sq = squads.find(s => s.id === parseInt(chip.dataset.sq, 10));
      if (sq) selectSquad(sq, e.shiftKey || e.ctrlKey || e.metaKey);
      return;
    }
    const f = tgt.closest ? tgt.closest('[data-sel]') : null;
    if (f) { selectByFilter(f.dataset.sel); return; }
    const bld = tgt.closest ? tgt.closest('[data-build]') : null;
    if (bld) { ensureAudio(); buildSquad(bld.dataset.build); return; }
    if (tgt.closest && tgt.closest('#rts-hold')) { ensureAudio(); toggleHold(); return; }
  });

  // fire button (hold to fire, multi-touch friendly)
  const btnFire = el.btnFire;
  btnFire.addEventListener('pointerdown', (e) => {
    e.preventDefault(); ensureAudio();
    if (state === 'playing' && mode === 'fp' && !nuke.active && game.playerAlive) { game.firing = true; btnFire.classList.add('down'); }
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
    updateLayoutVars();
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
      // 키보드 입력: fp 조준 / cmd 카메라 팬(WASD·방향키) — 조준·카메라·UI 반응은 실시간 dt 기준
      if (!nuke.active) {
        if (mode === 'fp' && game.playerAlive) {
          if (keys.left) aim.tyaw = clamp(aim.tyaw + 1.9 * dt, -1.5, 1.5);
          if (keys.right) aim.tyaw = clamp(aim.tyaw - 1.9 * dt, -1.5, 1.5);
          if (keys.up) aim.tpitch = clamp(aim.tpitch + 0.7 * dt, -0.68, 0.34);
          if (keys.down) aim.tpitch = clamp(aim.tpitch - 0.7 * dt, -0.68, 0.34);
          if (keys.left || keys.right || keys.up || keys.down) autoState.lastManualAim = wsTime;
        } else if (mode === 'cmd') {
          const mtx = cmdMetrics();
          const spK = mtx.D * 0.62 * dt;
          let mv = false;
          if (keys.left) { cmd.px -= spK; mv = true; }
          if (keys.right) { cmd.px += spK; mv = true; }
          if (keys.up) { cmd.pz -= spK; mv = true; }
          if (keys.down) { cmd.pz += spK; mv = true; }
          if (mv) { cmd.px = clamp(cmd.px, -210, 210); cmd.pz = clamp(cmd.pz, -260, 82); cmd.touched = true; }
        }
      }
      // v4.2.1: 배속 — 이번 프레임의 시뮬레이션 시간 = dtReal × gameSpeed.
      // 어떤 배속에서도 서브스텝은 최대 0.05초(고정 상한)로 쪼개 물리·탄도·과열이 터지지 않게 하고,
      // 최대 16서브스텝(0.8초)까지만 진행해 프레임 드랍 후 한꺼번에 폭주하지 않게 한다.
      const simAdvance = Math.min(dtReal * gameSpeed, SIM_MAX_ADVANCE);
      const steps = Math.max(1, Math.min(SIM_MAX_SUBSTEPS, Math.ceil(simAdvance / SIM_MAX_STEP)));
      const sdt = simAdvance / steps;
      for (let si = 0; si < steps; si++) {
        if (state !== 'playing') break;
        game.time += sdt;
        if (game.carpetT > 0) game.carpetT = Math.max(0, game.carpetT - sdt);
        if (game.navalCd > 0) game.navalCd = Math.max(0, game.navalCd - sdt);
        if (game.orderPing) game.orderPing.t += sdt;
        updatePending();
        updateNuke(sdt);
        if (state === 'playing') {
          const drain = updateUnits(sdt);
          updateAllies(sdt);
          updateMortarShells(sdt);
          updateAutoSystems(sdt);
          updateMG(sdt);
          updateWaves(sdt);
          updateTanks(sdt);
          updatePlanes(sdt);
          updateBombs(sdt);
          updateNavalShells(sdt);
          // 방어선 HP 0 → 즉시 게임오버가 아니라 방어선 붕괴(돌파 허용, 전 병력 교전)만 발동
          if (!nuke.active && state === 'playing' && drain > 0 && !game.breached) {
            game.defense -= drain * sdt;
            if (game.defense <= 0) { game.defense = 0; onBreach(); }
          }
          // 진짜 패배: 사수 사망 + 아군 병사 0 + 전차 0 (완전 전멸)일 때만
          if (!nuke.active && state === 'playing' && !game.playerAlive && alliesAliveCount() === 0 && tanks.length === 0) {
            gameOver('wiped');
          }
        } else {
          // state changed inside updateNuke (victory)
          updateTanks(sdt); updatePlanes(sdt); updateBombs(sdt); updateNavalShells(sdt); updateAllies(sdt); updateMortarShells(sdt);
        }
      }
    } else if (state === 'title') {
      updateTitle(dt);
      updateBombs(dt);
      updateNavalShells(dt);
    } else if (state === 'paused') {
      // frozen
    } else {
      // victory / gameover: keep fx & units settling
      updateUnits(dt);
      updateAllies(dt);
      updateMortarShells(dt);
      updateTanks(dt); updatePlanes(dt); updateBombs(dt);
    }

    // fx pools — 배속 중에는 이펙트도 같은 시뮬레이션 배율로 진행
    const dtFx = state === 'playing' ? dt * gameSpeed : dt;
    if (state !== 'paused') {
      smokeP.update(dtFx); fireP.update(dtFx);
      flashS.update(dtFx); fireS.update(dtFx); smokeS.update(dtFx);
      tracers.update(dtFx, camera.position);
      rings.update(dtFx);
      casings.update(dtFx);
      // ambient smoke emitters
      for (const em of smokeEmitters) {
        em.t -= dtFx;
        if (em.t <= 0 && state !== 'paused') {
          em.t = em.rate;
          smokeP.spawn({ x: em.x + rand(-0.5, 0.5), y: em.y, z: em.z + rand(-0.5, 0.5), vx: rand(0.4, 1.2), vy: rand(1.6, 2.8), vz: rand(-0.2, 0.4), life: em.life, s0: em.s, s1: em.s * 3.4, c0: [0.2, 0.19, 0.17], c1: [0.34, 0.32, 0.29], a0: 0.5, grav: -0.15, drag: 0.995, fin: 1 });
        }
      }
    }

    updateCamera(dt);
    updateTargetRing();
    drawOverlay(dt);
    // 조준경 오버레이 가시성
    const scopeOn = state === 'playing' && mode === 'fp' && !nuke.active && game.playerAlive && zoom.cur > 1.08;
    if (hudCache.scopeOn !== scopeOn) {
      hudCache.scopeOn = scopeOn;
      el.scope.classList.toggle('hidden', !scopeOn);
      document.body.classList.toggle('scoped', scopeOn);
    }
    if (scopeOn) {
      const ztxt = (Math.round(zoom.cur * 10) / 10) + '×';
      if (hudCache.scopeTx !== ztxt) { hudCache.scopeTx = ztxt; el.scopeMag.textContent = ztxt; }
    }
    // reticle visibility
    const showRet = state === 'playing' && mode === 'fp' && !nuke.active && game.playerAlive && !scopeOn;
    if (hudCache.showRet !== showRet) { hudCache.showRet = showRet; el.reticle.classList.toggle('hidden', !showRet); }
    if (state === 'playing' || state === 'paused') { updateHud(); updateArmClasses(); }
    updateRtsBar(false);
    // cmd hint / zoom visibility
    const isCmd = state === 'playing' && mode === 'cmd';
    const hintHidden = !isCmd || game.breached;
    if (hudCache.isCmd !== isCmd) {
      hudCache.isCmd = isCmd;
      el.cmdZoom.classList.toggle('hidden', !isCmd);
    }
    if (hudCache.hintHid !== hintHidden) {
      hudCache.hintHid = hintHidden;
      el.cmdHint.classList.toggle('hidden', hintHidden);
    }
    const narrow = window.innerWidth < 540;
    let hintTxt;
    if (game.armed === 'carpet') {
      hintTxt = narrow ? '✈️ 드래그=방향·길이 · 탭=이동 · [투하!]' : '✈️ 융단폭격 — 지도 드래그로 방향·길이(25~130m) · 짧게 탭하면 띠 이동 · 폭 선택 → [투하!]';
    }
    else if (game.armed === 'naval') hintTxt = '⚓ 함포 사격 좌표 탭 (취소: 다시 탭)';
    else if (game.armed === 'art') hintTxt = '💥 포격 위치 탭 (취소: 다시 탭)';
    else if (game.armed === 'tank') hintTxt = '🛡️ 전차 진격 목표 탭 (취소: 다시 탭)';
    else if (game.armed === 'nuke') hintTxt = '☢ 핵폭격 폭심지 탭 (취소: 다시 탭)';
    else hintTxt = narrow
      ? '분대 선택 → 지도 탭 명령 · 드래그 이동 · 핀치/± 줌'
      : '분대 선택 → 지도 탭/우클릭 명령 · 지원 무장 후 탭 · 드래그 이동 · WASD · Shift+드래그 박스';
    if (hudCache.hintTxt !== hintTxt) { hudCache.hintTxt = hintTxt; el.cmdHint.textContent = hintTxt; }

    renderer.render(scene, camera);
  }

  // ───────────────────────── boot ─────────────────────────
  resize();
  applyQuality();
  // v4: 하단 바 높이(--hud-bh)·RTS 바 높이(--rts-h)를 실시간 추적 — 토스트가 지원 버튼을 절대 가리지 않도록
  if (window.ResizeObserver) {
    try {
      const ro = new ResizeObserver(function () { updateLayoutVars(); });
      if (el.hudBottom) ro.observe(el.hudBottom);
      if (el.rtsBar) ro.observe(el.rtsBar);
    } catch (err) {}
  }
  updateLayoutVars();
  updateSoundIcons();
  updateSpeedUI();
  updateTitleBest();
  el.title.classList.remove('hidden');
  el.hud.classList.add('hidden');
  document.body.dataset.mode = 'fp';
  state = 'title';
  resetRun();
  state = 'title';

  // debug / test API
  window.W1944 = {
    get state() { return state; }, get mode() { return mode; }, get infinite() { return infinite; },
    get alive() { return activeAlive; }, get fps() { return fpsAvg; }, get quality() { return qLevel; },
    get audioState() { return A.getState(); },
    get zoom() { return { step: zoom.step, target: zoom.target, cur: zoom.cur, fov: camera.fov }; },
    get autofire() { return autoFireOn; }, get aiPlay() { return aiPlayOn; },
    get auto() { return autoState; }, get ai() { return aiState; },
    get weapon() { return curWid; },
    get gameSpeed() { return gameSpeed; },
    get weapons() { return WEAPONS; },
    get gun() {
      const gm = curGun(); gm.muzzle.getWorldPosition(muzzleWorld);
      const models = {};
      for (let i = 0; i < WEAPON_ORDER.length; i++) { const id = WEAPON_ORDER[i]; models[id] = { visible: gunModels[id].group.visible, tris: gunTris(gunModels[id]) }; }
      return { id: curWid, muzzle: [muzzleWorld.x, muzzleWorld.y, muzzleWorld.z], swapT: swapT, models: models, muzzleLocal: [gm.muzzle.position.x, gm.muzzle.position.y, gm.muzzle.position.z] };
    },
    get heatInfo() { return { heat: game.heat, overheated: game.overheated, cap: AUTO_HEAT_CAP, resume: AUTO_HEAT_RESUME }; },
    get renderInfo() { return { ctxLost: renderer.getContext().isContextLost(), sceneDark: sceneDark, sceneDarkT: sceneDarkT, hemiFlash: hemiFlash, blastI: blastI, hemi: hemi.intensity, sun: sun.intensity, blastLight: blastLight.intensity, fog: sceneFog.color.getHexString(), fogOn: scene.fog === sceneFog, flashOn: flashS.items.filter(function (i) { return i.on; }).length, smokeOn: smokeS.items.filter(function (i) { return i.on; }).length, fireOn: fireS.items.filter(function (i) { return i.on; }).length, planes: planes.length, bombsOn: bombs.filter(function (b) { return b.on; }).length }; },
    get carpetAim() { return carpetAim; },
    get carpetLast() { return game.carpetLast || null; },
    get balance() {
      const types = {};
      TYPE_KEYS.forEach(function (k) { types[k] = { sp: TYPES[k].sp, hp: TYPES[k].hp, cap: TYPES[k].cap, pts: TYPES[k].pts, gauge: TYPES[k].gauge, dmg: TYPES[k].dmg, rad: TYPES[k].rad }; });
      return {
        maxInfantry: MAX_INFANTRY, maxTanks: MAX_TANKS, ally: ALLY_TYPES,
        allyBlast: { mortar: MORTAR_DMG, tank: TANK_DMG, oldRifle: 8, oldMg: 6.5, oldMortar: 34, oldMortarShell: 42, oldTank: 75 },
        waves: WAVES.map(w => w.n), waveRates: WAVES.map(w => w.rate), waveSp: WAVES.map(w => w.sp),
        hpMul: waveDef(game.wave || 1).hpMul, skills: Object.keys(BUILDS).map(k => [k, BUILDS[k].n, BUILDS[k].cost]),
        types: types,
        mg: { dmg: MG_DMG, rate: MG_RATE, pierce: MG_PIERCE, falloff: MG_FALLOFF },
        weapons: WEAPON_ORDER.map(function (id) { const w = WEAPONS[id]; return { id: id, name: w.name, full: w.full, dmg: w.dmg, rate: w.rate, pierce: w.pierce, falloff: w.falloff, ammoMax: w.ammoMax, reloadT: w.reloadT, heatPerShot: w.heatPerShot, heatTime: Math.round((100 / (w.rate * w.heatPerShot)) * 100) / 100, coolRate: w.coolRate, overheatCoolRate: w.overheatCoolRate, resumeHeat: w.resumeHeat, audio: w.audio }; }),
        heat: { autoCap: AUTO_HEAT_CAP, autoResume: AUTO_HEAT_RESUME, oldPerShot: 1.55, oldCool: 22, oldOverheatCool: 26, oldReload: 2.1 },
        sups: { art: SUPS.art, tank: SUPS.tank, carpet: SUPS.carpet, nuke: SUPS.nuke, naval: SUPS.naval },
        naval: { shells: NAVAL_SHELLS, killR: NAVAL_KILL_R, hurtR: NAVAL_HURT_R, cd: NAVAL_CD, cost: SUPS.naval.cost },
        carpet: { lenMin: CARPET_LEN_MIN, lenMax: CARPET_LEN_MAX, lenDef: CARPET_LEN_DEF, widMin: CARPET_WID_MIN, widMax: CARPET_WID_MAX, widDef: CARPET_WID_DEF, widPresets: CARPET_WID_PRESETS, bombs: CARPET_BOMBS },
        form: { cols: FORM_COLS, rows: FORM_ROWS, blk: FORM_BLK, sx: FORM_SX, sr: FORM_SR, lanes: FORM_LANES, baseR: FORM_BASE_R },
        qcaps: QCFG.map(function (q) { return q.cap; }), activeCap: activeCap,
        maxEnemies: TYPE_KEYS.reduce(function (s, k) { return s + TYPES[k].cap; }, 0),
        nuke: { tDrop: NUKE_T_DROP, tBlast: NUKE_T_BLAST, tEnd: NUKE_T_END, fall: NUKE_FALL, oldFall: NUKE_OLD_FALL, oldBlast: 4.1, oldEnd: 4.1 + 9.2 },
        speed: { steps: SPEED_STEPS.slice(), maxSubstep: SIM_MAX_STEP, maxSubsteps: SIM_MAX_SUBSTEPS, maxAdvance: SIM_MAX_ADVANCE, aiNukeSkipDrop: 0.8, aiNukeSkipAfterBlast: 1.5 }
      };
    },
    get carpet() { return carpetAim; },
    get navalActive() { let n = 0; for (let i = 0; i < navalShells.length; i++) if (navalShells[i].on) n++; return n; },
    get navalLast() { return game.navalLast || null; },
    get nukeUses() { return game.nukeUses || 0; },
    get maxEnemies() { return TYPE_KEYS.reduce(function (s, k) { return s + TYPES[k].cap; }, 0); },
    get planes() { return planes.map(p => ({ kind: p.kind, path: !!p.path, n: p.bombs ? p.bombs.length : 0, bi: p.bi || 0, alt: p.alt })); },
    get bombsActive() { let n = 0; for (let i = 0; i < bombs.length; i++) if (bombs[i].on) n++; return n; },
    get allies() { return allies; }, get squads() { return squads; },
    get counts() { return { soldiers: alliesAliveCount(), tanks: livingTanks(), total: survivingForces(), enemies: activeAlive, breaches: game.breached, hp: game.hp, playerAlive: game.playerAlive }; },
    game: game, aim: aim, cmd: cmd, cam: cam, units: units, tanks: tanks, nuke: nuke, camera: camera, renderer: renderer, scene: scene,
    HILL_H: HILL_H, groundH: groundH,
    start: startGame, toggleView: toggleView, setMode: setMode, useSupport: useSupportButton, trySupport: trySupport,
    debug: {
      setQuality: function (n) { qLocked = true; qLevel = clamp(n, 0, 3); applyQuality(); },
      lockQuality: function () { qLocked = true; },
      fire: function (on) { game.firing = !!on; },
      addPoints: function (n) { game.points += n; },
      setGauge: function (v) { game.gauge = v; if (v >= 100 && !game.nukeUnlocked) unlockNuke(); },
      unlockNuke: unlockNuke,
      setAim: function (yaw, pitch) { aim.yaw = aim.tyaw = clamp(yaw, -1.5, 1.5); aim.pitch = aim.tpitch = clamp(pitch == null ? 0.05 : pitch, -0.68, 0.34); },
      spawnAt: function (ty, th, r) { const ok = makeUnit(ty, th, r); return ok; },
      fillQueue: function (n) { for (let i = 0; i < n; i++) game.queue.push('spear'); },
      blastAt: blastAt, killAll: function () { for (const ty of TYPE_KEYS) for (const u of units[ty]) if (u.st !== 2) killUnit(u, ty, 'mg', null, null); },
      setDefense: function (v) { game.defense = v; }, setTime: function (v) { game.time = v; },
      win: function (byNuke) { showVictory(!!byNuke); }, over: gameOver, pause: pauseGame, resume: resumeGame,
      startWave: startWave, waveClear: waveClear, skipNuke: skipNuke,
      // v4 제어
      spawnAll: function () {
        let guard = 0;
        while (game.queue.length && activeAlive < activeCap && guard++ < 4000) {
          if (!makeUnit(game.queue[game.queue.length - 1])) break;
          game.queue.pop(); activeAlive++;
        }
        return activeAlive;
      },
      callNavalAt: function (x, z) { return trySupport('naval', x, z); },
      navalImpact: navalImpact,
      fireNaval: fireNavalBarrage,
      // v4.1: 융단폭격 간단 조작 제어
      carpetStart: carpetDragStart, carpetEnd: carpetDragTo, carpetDragEnd: carpetDragEnd,
      carpetTap: carpetTapMove, carpetPlaceDefault: carpetPlaceDefault,
      carpetState: function () { return { stage: carpetAim.stage, active: carpetAim.active, dragging: carpetAim.dragging, x: carpetAim.x, z: carpetAim.z, ux: carpetAim.ux, uz: carpetAim.uz, len: carpetAim.len, wid: carpetAim.wid }; },
      setCarpetStage: function (st) { carpetAim.stage = st; carpetAim.active = st === 2; },
      holdCarpetAt: function (x, z) { initCarpetAimAt(x, z); },
      // v2 제어
      breach: onBreach,
      setZoom: function (i) { if (state === 'playing' && mode === 'fp') setZoomStep(i); },
      cycleZoom: cycleZoom,
      hurtPlayer: hurtPlayer,
      setHp: function (v) { game.hp = v; },
      hurtAlly: hurtAlly, hurtTank: hurtTank,
      killAllies: function () { for (const a of allies.slice()) if (a.st === 0) hurtAlly(a, 99999); },
      killAlliesInstant: function () { for (const a of allies) if (a.st === 0) { a.hp = 0; a.st = 2; a.deadT = 0; } rtsDirty = true; },
      killTanks: function () { for (const tk of tanks.slice()) destroyTank(tk); },
      killPlayer: function () { hurtPlayer(99999); },
      selectSquad: function (id, add) { const sq = squads.find(s => s.id === id); if (sq) selectSquad(sq, !!add); return !!sq; },
      selectFilter: selectByFilter,
      toggleHold: toggleHold,
      build: buildSquad,
      order: function (x, z, atk) { return orderSelected(x, z, !!atk, null); },
      squadInfo: function () { return squads.map(s => ({ id: s.id, ty: s.ty, short: s.short, alive: squadAliveCount(s), max: squadMaxCount(s), hp: squadHpRatio(s), selected: s.selected, hold: s.hold, center: squadCenter(s), goal: s.goal, atk: s.atk, tankGoal: s.tank ? s.tank.goal : null })); },
      cmdMetrics: cmdMetrics, panByPixels: panByPixels, zoomCmdBy: zoomCmdBy,
      // v3 제어
      toggleAutoFire: toggleAutoFire, toggleAiPlay: toggleAiPlay,
      setWeapon: function (id) { if (typeof id === 'number') id = WEAPON_ORDER[id]; return setWeapon(id, true); },
      setSpeed: function (n) { setGameSpeed(n, true); return gameSpeed; },
      setHeat: function (v) { game.heat = clamp(v, 0, 100); if (v < 100) game.overheated = false; },
      setAmmo: function (v) { game.ammo = v; },
      fireCounts: function () { return A.getState().fireCounts; },
      setAutoFire: function (on) { setAutoFire(!!on, true); },
      setAiPlay: function (on) { setAiPlay(!!on, true); },
      cancelSupportAim: cancelSupportAim, confirmCarpet: confirmCarpetAim,
      setCarpetLen: setCarpetLen, setCarpetWid: setCarpetWid,
      callCarpetAt: function (x, z, len, wid) { callCarpet(x, z, len, wid); },
      findDensestCluster: findDensestCluster,
      carpetAimAt: function (x, z) { initCarpetAimAt(x, z); },
      tapGround: function (x, z) { return trySupport(game.armed, x, z); },
      cmdTap: cmdTap,
      lookAtEnemy: function () { const ty = TYPE_KEYS[(Math.random() * 3) | 0]; const l = units[ty]; for (const u of l) { if (u.st !== 2 && u.r < 120) { aim.yaw = aim.tyaw = clamp(-u.thV, -1.5, 1.5); aim.pitch = aim.tpitch = 0.0; return true; } } return false; },
      aimNearest: function (rMax) {
        const lim = rMax || 90; let best = null, bd = 1e9;
        for (const ty of TYPE_KEYS) for (const u of units[ty]) { if (u.st === 2) continue; if (u.r > lim || u.r >= bd) continue; bd = u.r; best = u; }
        if (!best) return false;
        aim.yaw = aim.tyaw = clamp(-best.thV, -1.5, 1.5);
        const cy2 = groundH(best.x, best.z) + best.cy * best.sc;
        const hd = Math.hypot(best.x - CX, best.z - CZ) || 1;
        aim.pitch = aim.tpitch = clamp(Math.atan2(cy2 - (HILL_H + EYE), hd), -0.68, 0.34);
        return true;
      },
      aimAtUnit: function (u) {
        if (!u || u.st === 2) return false;
        const cy2 = groundH(u.x, u.z) + u.cy * u.sc;
        const hd = Math.hypot(u.x - CX, u.z - CZ) || 1;
        aim.yaw = aim.tyaw = clamp(Math.atan2(-(u.x - CX), -(u.z - CZ)), -1.5, 1.5);
        aim.pitch = aim.tpitch = clamp(Math.atan2(cy2 - (HILL_H + EYE), hd), -0.68, 0.34);
        return true;
      },
      firstEnemy: function () { for (const ty of TYPE_KEYS) for (const u of units[ty]) if (u.st !== 2) return u; return null; },
      armAt: function (kind, x, z) { game.armed = kind; cmd.hover = { x: x, z: z, y: 200 }; updateArmUI(); updateArmClasses(); },
      probe: function () {
        let best = null, bd = 1e9;
        for (const ty of TYPE_KEYS) for (const u of units[ty]) { if (u.st === 2) continue; if (u.r < bd) { bd = u.r; best = { ty: ty, u: u }; } }
        camera.getWorldDirection(tmpV); curGun().muzzle.getWorldPosition(muzzleWorld);
        const cp = camera.position;
        let dx = cp.x + tmpV.x * 46 - muzzleWorld.x, dy = cp.y + tmpV.y * 46 - muzzleWorld.y, dz = cp.z + tmpV.z * 46 - muzzleWorld.z;
        const l = Math.hypot(dx, dy, dz) || 1; dx /= l; dy /= l; dz /= l;
        const hit = raycastUnits(muzzleWorld.x, muzzleWorld.y, muzzleWorld.z, dx, dy, dz, 420);
        return { aim: { yaw: aim.yaw, tyaw: aim.tyaw, pitch: aim.pitch, tpitch: aim.tpitch }, camFwd: [tmpV.x, tmpV.y, tmpV.z], camPos: [cp.x, cp.y, cp.z], muzzle: [muzzleWorld.x, muzzleWorld.y, muzzleWorld.z], fov: camera.fov,
          nearest: best ? { ty: best.ty, x: best.u.x, z: best.u.z, r: best.u.r, thV: best.u.thV, cy: best.u.cy * best.u.sc, rad: best.u.rad * best.u.sc, st: best.u.st } : null,
          dir: [dx, dy, dz], hit: hit ? { ty: hit.ty, t: hit.t } : null };
      }
    }
  };

  lastNow = performance.now();
  requestAnimationFrame(frame);
})();
