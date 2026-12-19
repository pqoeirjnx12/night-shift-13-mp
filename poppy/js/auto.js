/* 플레이타임 : 블루 핸드 — AI 자동 플레이
   · 자동 토글(버튼 / T) · 처음부터 포피 유리 진열장 엔딩까지 실제 입력(이동·시선·그랩팩·상호작용)으로 진행
   · 3D(gl3d) · 2D 폴백(rc2d) 공용 코어 — 게임 입력(Game.setMove/ setRun/ shoot/ interact/ inputCode)만 조작한다
   · 끼임 감지(옆으로 비키기 · 볼트) · 사망 시 체크포인트에서 자동 재개 · 환기구 추격전 경로 추적 */
(function () {
  const PT = (window.PT = window.PT || {});
  const U = PT.U, W = PT.World;
  const A = (PT.Auto = {});

  A.on = false;
  A.taskId = '';
  A.label = '대기';
  A.log = [];
  A._dt = 0.016;
  A.manualT = 0;
  A.actT = 0; A.shootT = 0; A.codeT = 0; A.tapeT = 0; A.cutT = 0; A.deadT = 0;
  A.fieldT = 0; A.fieldCell = '';
  A.taskT = 0;
  A.sideT = 0; A.sideDir = 1;
  A.stuckT = 0; A.lastX = 0; A.lastZ = 0;
  A.px = 0; A.pz = 0; A._ctrl = false;
  A._uiT = 0; A._uiText = '';

  /* ================= 학습(경험) 시스템 — localStorage 영속 =================
     · 위험도 히트맵 : 죽거나 끼인 류 구역(칸)에 페널티 → 경로 비용 · 설 자리 선택에 반영
     · 구간별 기록 : 과제(구간)별 성공 시간 · 최적 설 자리 · 코너링 리드(turnLead) 가중치
     · 에피소드 통계 : 시행(회차) · 클리어 · 최고/평균 시간 · 추격 회피 성공률 */
  const LKEY = 'poppy-auto-learn-v1';
  function freshL() {
    return {
      v: 1, ep: 0, clears: 0, best: 0, sumT: 0, deaths: 0, grabs: 0, chaseRuns: 0, chaseClears: 0,
      cell: {}, seg: {}, opts: { turnLead: 0.42 },
    };
  }
  A.loadLearn = function () {
    let d = null;
    try { const s = window.localStorage && localStorage.getItem(LKEY); if (s) d = JSON.parse(s); } catch (e) { d = null; }
    A.L = (d && d.v === 1) ? d : freshL();
    if (!A.L.cell) A.L.cell = {};
    if (!A.L.seg) A.L.seg = {};
    if (!A.L.opts) A.L.opts = {};
    if (typeof A.L.opts.turnLead !== 'number') A.L.opts.turnLead = 0.42;
    A.L.chaseRuns = A.L.chaseRuns || 0; A.L.chaseClears = A.L.chaseClears || 0;
  };
  A.saveLearn = function () {
    try { if (window.localStorage) localStorage.setItem(LKEY, JSON.stringify(A.L)); } catch (e) {}
  };
  A.resetLearn = function () {
    A.L = freshL(); A.saveLearn();
    A._uiText = '';
    if (PT.Game && PT.Game.msg) PT.Game.msg('AI 학습 데이터를 초기화했다 — Lv.1부터 다시 배운다.', 3.2);
    refreshBadge();
  };
  function cellKey(cx, cz) { return cx + ',' + cz; }
  // 위험 페널티 추가 (kind: 'd' 사망·피격, 's' 끼임)
  function addRisk(cx, cz, kind, amt) {
    if (!A.L) return;
    const k = cellKey(cx, cz);
    const c = A.L.cell[k] || (A.L.cell[k] = { d: 0, s: 0 });
    c[kind] = (c[kind] || 0) + amt;
    if (c.d > 20) { c.d = 20; }
    if (c.s > 8) { c.s = 8; }
    A.saveLearn();
  }
  function riskAtCell(cx, cz) {
    if (!A.L) return 0;
    const c = A.L.cell[cellKey(cx, cz)];
    if (!c) return 0;
    return Math.min(30, (c.d || 0) * 6 + (c.s || 0) * 2);
  }
  function riskAt(x, z) { return riskAtCell(Math.floor(x), Math.floor(z)); }
  function lvOf() {
    const L = A.L || {};
    return 1 + Math.min(19, Math.floor(Math.log2(1 + (L.clears || 0) * 3 + (L.ep || 0) * 0.5)));
  }
  function learnText() {
    const L = A.L || {};
    const cells = Object.keys(L.cell || {}).length;
    let s = 'Lv.' + lvOf() + ' · ' + (L.ep || 1) + '회차';
    if (L.clears > 0) s += ' · 클리어 ' + L.clears + (L.best ? ' (' + Math.round(L.best) + '초)' : '');
    if (cells > 0) s += ' · 위험 ' + cells + '칸 학습';
    else s += ' · 학습 중';
    return s;
  }
  function evadeRate() {
    const L = A.L || {};
    if (!L.chaseRuns) return null;
    return Math.round(100 * Math.max(0, 1 - (L.grabs || 0) / L.chaseRuns));
  }
  A.stats = function () {
    const L = A.L || freshL();
    return { lv: lvOf(), episodes: L.ep, clears: L.clears, bestTime: L.best, avgTime: L.clears ? Math.round((L.sumT / L.clears) * 10) / 10 : 0,
      deaths: L.deaths, grabs: L.grabs, allyGrabs: L.allyGrabs || 0, chaseRuns: L.chaseRuns, chaseClears: L.chaseClears, evadeRate: evadeRate(),
      riskCells: Object.keys(L.cell).length, segs: Object.keys(L.seg), turnLead: Math.round(L.opts.turnLead * 100) / 100 };
  };
  A.loadLearn();

  function rem(msg) {
    A.log.push({ t: Math.round((PT.G.t || 0) * 10) / 10, id: A.taskId, s: msg });
    if (A.log.length > 160) A.log.shift();
  }

  /* ================= 입력 ================= */
  function clearCtrl() {
    if (A._ctrl) { if (PT.Game && PT.Game.keys) PT.Game.keys['control'] = false; A._ctrl = false; }
  }
  A.stop = function () {
    if (PT.Game) { PT.Game.setMove(0, 0); PT.Game.setRun(false); }
    clearCtrl();
    CAM.thr = 0;
  };
  function setCtrl(on) {
    if (!PT.Game || !PT.Game.keys) return;
    if (on) { PT.Game.keys['control'] = true; A._ctrl = true; }
    else clearCtrl();
  }

  /* ================= 시선 카메라 — 사람처럼 부드러운 관성·감쇠 (v11) =================
     · 스프링-댐퍼(임계 감쇠)로 목표 각도까지 회전 — 최대 각속도·각가속도 제한, 뚝 끊기는 스냅 없음
     · 작은 각도 차이(데드존)에서는 속도를 0으로 두어 미세 떨림(지터) 완전 제거
     · 이동 중에는 '지금 카메라가 보는 방향' 기준으로 앞/옆 입력을 나춤으로 경로를 정확히 따라가며 시선은 예측 웨이포인트로 미리 돌린다 */
  const CAM = A.cam = { on: false, yaw: 0, pitch: 0, vYaw: 0, vPitch: 0, tgtYaw: 0, tgtPitch: 0, thr: 0 };
  const CAM_CFG = {
    move: { kY: 30, cY: 10.95, aY: 30, vY: 4.6, dzY: 0.034, kP: 24, cP: 9.8, aP: 14, vP: 1.8, dzP: 0.03 },
    aim:  { kY: 46, cY: 13.56, aY: 40, vY: 5.2, dzY: 0.010, kP: 42, cP: 12.96, aP: 20, vP: 2.4, dzP: 0.009 },
  };
  A.camStats = { maxYawRate: 0, maxPitchRate: 0, steps: 0 };
  function wrapPi(a) { a = (a + Math.PI) % (Math.PI * 2); if (a < 0) a += Math.PI * 2; return a - Math.PI; }
  function angDiff(from, to) { return wrapPi(to - from); }
  function camSync() {
    const p = PT.G.player;
    CAM.yaw = wrapPi(p.yaw || 0); CAM.pitch = p.pitch || 0; CAM.vYaw = 0; CAM.vPitch = 0;
    CAM.tgtYaw = CAM.yaw; CAM.tgtPitch = CAM.pitch; CAM.on = true; CAM.thr = 0;
  }
  function camReset() { CAM.on = false; CAM.vYaw = 0; CAM.vPitch = 0; CAM.thr = 0; }
  function camTurn(tgtYaw, tgtPitch, dt, cfg) {
    const p = PT.G.player;
    if (!CAM.on) camSync();
    dt = Math.min(0.05, Math.max(0.002, dt || A._dt || 0.016));
    const dY = angDiff(CAM.yaw, tgtYaw);
    const tp = tgtPitch == null ? CAM.tgtPitch : tgtPitch;
    const dP = tp - CAM.pitch;
    CAM.tgtYaw = tgtYaw; CAM.tgtPitch = tp;
    // ---- yaw ----
    if (Math.abs(dY) < cfg.dzY && Math.abs(CAM.vYaw) < cfg.vY * 0.25) {
      CAM.vYaw = 0;                       // 데드존: 아무리 오래 서 있어도 떨리지 않는다
    } else {
      const acc = U.clamp(cfg.kY * dY - cfg.cY * CAM.vYaw, -cfg.aY, cfg.aY);
      CAM.vYaw = U.clamp(CAM.vYaw + acc * dt, -cfg.vY, cfg.vY);
      CAM.yaw = wrapPi(CAM.yaw + CAM.vYaw * dt);
    }
    // ---- pitch ----
    if (Math.abs(dP) < cfg.dzP && Math.abs(CAM.vPitch) < cfg.vP * 0.25) {
      CAM.vPitch = 0;
    } else {
      const accP = U.clamp(cfg.kP * dP - cfg.cP * CAM.vPitch, -cfg.aP, cfg.aP);
      CAM.vPitch = U.clamp(CAM.vPitch + accP * dt, -cfg.vP, cfg.vP);
      CAM.pitch = U.clamp(CAM.pitch + CAM.vPitch * dt, -1.35, 1.35);
    }
    p.yaw = CAM.yaw; p.pitch = CAM.pitch;
    const yr = Math.abs(CAM.vYaw), pr = Math.abs(CAM.vPitch);
    if (yr > A.camStats.maxYawRate) A.camStats.maxYawRate = yr;
    if (pr > A.camStats.maxPitchRate) A.camStats.maxPitchRate = pr;
    A.camStats.steps++;
  }
  // 시선이 목표를 충분히 향하고 있는지 (그랩팩을 허공에 쏘지 않도록)
  function aimAligned(n, tol) {
    const p = PT.G.player;
    const ey = 1.55 + (p.py || 0);
    const dx = n.x - p.x, dz = n.z - p.z, dy = (n.y == null ? 1.2 : n.y) - ey;
    const hz = Math.hypot(dx, dz) || 0.001;
    const ty = Math.atan2(-dx, -dz), tp = Math.max(-1.3, Math.min(1.3, Math.atan2(dy, hz)));
    const t = tol == null ? 0.036 : tol;
    return Math.abs(angDiff(p.yaw, ty)) < t && Math.abs((p.pitch || 0) - tp) < t;
  }
  // 월드 방향(dx,dz)으로 이동 — 시선은 (lookDx,lookDz) 쪽으로 부드럽게 돌리고, 카메라 기준 앞/옆 입력으로 민다
  function moveDir(dx, dz, run, dt, slow, lookDx, lookDz) {
    const G = PT.G, p = G.player;
    const m = Math.hypot(dx, dz) || 1;
    dx /= m; dz /= m;
    dt = dt || A._dt || 0.016;
    if (!CAM.on) camSync();
    let lx = lookDx == null ? dx : lookDx, lz = lookDz == null ? dz : lookDz;
    const lm = Math.hypot(lx, lz) || 1; lx /= lm; lz /= lm;
    A.dirX = dx; A.dirZ = dz;
    // 1) 시선: 예측 웨이포인트 방향으로 스프링 회전
    camTurn(Math.atan2(-lx, -lz), 0, dt, CAM_CFG.move);
    // 2) 이동: 지금 보는 방향 기준으로 앞/옆 성분을 나춰 민다 — 시선이 도는 동안에도 실제 경로는 정확히 따라간다
    const yaw = p.yaw;
    const fx = -Math.sin(yaw), fz = -Math.cos(yaw);
    const rx = Math.cos(yaw), rz = -Math.sin(yaw);
    const fwd = dx * fx + dz * fz;
    const right = dx * rx + dz * rz;
    // 3) 출발·도착 가속 완화 (급정거 방지)
    const want = slow == null ? 1 : slow;
    CAM.thr = U.damp(CAM.thr || 0, want, 10, dt);
    if (CAM.thr < 0.02) CAM.thr = want < 0.05 ? 0 : 0.02;
    PT.Game.setMove(right * CAM.thr, -fwd * CAM.thr);
    PT.Game.setRun(!!run);
    // 낮은 천장(환기구 · 환기구 입구)은 Ctrl을 눌러 숙여서 통과 (PC) — 터치 모드는 자동 숙임
    const ahead = W.ceilAt(p.x + dx * 0.9, p.z + dz * 0.9);
    if (W.ceilAt(p.x, p.z) < 2.5 || ahead < 2.5) setCtrl(true); else clearCtrl();
  }
  // 노드(또는 지점)를 정확히 바라본다 — 시선(yaw·pitch)을 스프링으로 부드럽게 회전해 그랩팩 조준
  function aimAt(n) {
    const G = PT.G, p = G.player;
    const ey = 1.55 + (p.py || 0);
    const dx = n.x - p.x, dz = n.z - p.z;
    const dy = (n.y == null ? 1.2 : n.y) - ey;
    const hz = Math.hypot(dx, dz) || 0.001;
    camTurn(Math.atan2(-dx, -dz), Math.max(-1.3, Math.min(1.3, Math.atan2(dy, hz))), A._dt, CAM_CFG.aim);
    PT.Game.setMove(0, 0);
    PT.Game.setRun(false);
    CAM.thr = 0;
  }
  function handCanReach(n, side) {
    const G = PT.G, p = G.player;
    const ey = 1.55 + (p.py || 0);
    const dx = n.x - p.x, dz = n.z - p.z;
    const dy = (n.y == null ? 1.2 : n.y) - ey;
    const d3 = Math.hypot(dx, dy, dz);
    if (d3 > (n.range || 9) * 0.96) return false;
    if (!W.los(p.x, p.z, n.x, n.z, 1.4)) return false;
    return true;
  }

  /* ================= 격자 내비게이션 (높이 · 문 · 차단 칸 반영) ================= */
  let nav = null;
  function buildNav() {
    const n = W.W * W.H;
    const open = new Uint8Array(n), vault = new Uint8Array(n), h = new Float32Array(n);
    // 개찰구처럼 뛰어넘어 통과하는 낮은 장애물이 놓인 칸
    const vprops = [];
    for (let i = 0; i < W.props.length; i++) {
      const pr = W.props[i];
      if (pr.t !== 'turnstile') continue;
      const s = W.propSolid(pr);
      if (s) vprops.push({ x: pr.x, z: pr.z, hw: s[0] + 0.3, hd: s[1] + 0.3 });
    }
    for (let z = 0; z < W.H; z++) {
      for (let x = 0; x < W.W; x++) {
        const i = z * W.W + x;
        const cx = x + 0.5, cz = z + 0.5;
        h[i] = W.groundAt(cx, cz);
        open[i] = (!W.isBlocked(cx, cz) && W.canStand(cx, cz, 0.3)) ? 1 : 0;
        if (!open[i]) {
          for (let k = 0; k < vprops.length; k++) {
            const v = vprops[k];
            if (Math.abs(cx - v.x) < v.hw && Math.abs(cz - v.z) < v.hd) { vault[i] = 1; break; }
          }
        }
      }
    }
    nav = { open, vault, h, ver: W.fieldVersion };
  }
  function ensureNav() {
    // 캣워크 판으로 구멍을 메우면(filled) 높이 지형이 바뀐다 — 게임의 필드 캐시도 함께 갱신
    const hk = W.holes.map((h) => (h.filled ? 1 : 0)).join('');
    if (!nav || nav.ver !== W.fieldVersion || nav.hk !== hk) {
      if (nav && nav.hk !== hk && W.clearFields) W.clearFields();
      buildNav();
      nav.hk = hk;
    }
  }
  function nearestOpenCell(cx, cz, maxR, py, hTol) {
    const tol = hTol == null ? 1.25 : hTol;
    const okCell = (i) => {
      if (!nav.open[i]) return false;
      if (py != null && Math.abs(nav.h[i] - py) > tol) return false;
      return true;
    };
    if (cx >= 0 && cz >= 0 && cx < W.W && cz < W.H && okCell(cz * W.W + cx)) return cz * W.W + cx;
    const R = maxR || 3;
    for (let r = 1; r <= R; r++) {
      let best = -1, bd = 1e9;
      for (let dz = -r; dz <= r; dz++) {
        for (let dx = -r; dx <= r; dx++) {
          if (Math.max(Math.abs(dx), Math.abs(dz)) !== r) continue;
          const x = cx + dx, z = cz + dz;
          if (x < 0 || z < 0 || x >= W.W || z >= W.H) continue;
          const i = z * W.W + x;
          if (!okCell(i)) continue;
          const d = dx * dx + dz * dz;
          if (d < bd) { bd = d; best = i; }
        }
      }
      if (best >= 0) return best;
    }
    return -1;
  }
  A.field = null;
  const DIST_INF = 1e8;
  function buildField() {
    ensureNav();
    const n = W.W * W.H;
    const distA = A._dist || (A._dist = new Int32Array(n));
    const prev = A._prev || (A._prev = new Int32Array(n));
    distA.fill(DIST_INF); prev.fill(-1);
    const start = nearestOpenCell(Math.floor(A.px), Math.floor(A.pz), 4, A.py || 0, 1.25);
    A.field = { dist: distA, prev, start, ver: W.fieldVersion };
    if (start < 0) return;
    // 학습된 위험 히트맵을 간선 비용에 반영한 다익스트라 (Dial 버킷: 간선 비용 10 + 위험패널티 ≤ 40)
    const C = 42;
    const buckets = A._buckets || (A._buckets = []);
    for (let i = 0; i < C; i++) { if (!buckets[i]) buckets[i] = []; else buckets[i].length = 0; }
    distA[start] = 0; buckets[0].push(start);
    let du = 0, pending = 1, guard = 0;
    while (pending > 0 && guard++ < 400000) {
      const b = buckets[du % C];
      if (!b.length) { du++; continue; }
      const cur = b.pop(); pending--;
      if (distA[cur] !== du) continue;
      const cxi = cur % W.W, czi = (cur / W.W) | 0;
      for (let k = 0; k < 4; k++) {
        const nx = cxi + (k === 0 ? 1 : k === 1 ? -1 : 0);
        const nz = czi + (k === 2 ? 1 : k === 3 ? -1 : 0);
        if (nx < 0 || nz < 0 || nx >= W.W || nz >= W.H) continue;
        const ni = nz * W.W + nx;
        if (!(nav.open[ni] || nav.vault[ni])) continue;
        if (Math.abs(nav.h[ni] - nav.h[cur]) > 1.25) continue;   // 캣워크에서 바닥으로 떨어지거나 벽으로 올라가는 칸은 막힘
        const w = 10 + riskAtCell(nx, nz);
        const nd = du + w;
        if (nd < distA[ni]) { distA[ni] = nd; prev[ni] = cur; buckets[nd % C].push(ni); pending++; }
      }
    }
  }
  A._fieldInfo = function () { return A.field ? { start: A.field.start, ver: A.field.ver } : null; };
  function lineClear(ax, az, bx, bz) {
    const dx = bx - ax, dz = bz - az;
    const len = Math.hypot(dx, dz);
    if (len < 0.02) return true;
    const steps = Math.max(1, Math.ceil(len / 0.25));
    let hPrev = W.groundAt(ax, az);
    for (let i = 1; i <= steps; i++) {
      const x = ax + (dx * i) / steps, z = az + (dz * i) / steps;
      if (W.isBlocked(x, z) || !W.canStand(x, z, 0.33)) return false;
      const h = W.groundAt(x, z);
      if (Math.abs(h - hPrev) > 1.25) return false;
      hPrev = h;
    }
    return true;
  }
  function smoothPath(pts) {
    const out = [];
    let ax = A.px, az = A.pz, i = 0;
    let guard = 0;
    while (i < pts.length && guard++ < 4000) {
      let best = i;
      for (let j = Math.min(pts.length - 1, i + 16); j > i; j--) {
        if (lineClear(ax, az, pts[j].x, pts[j].z)) { best = j; break; }
      }
      out.push(pts[best]);
      ax = pts[best].x; az = pts[best].z;
      i = best + 1;
    }
    return out;
  }
  // 플레이어 칸 → 목표 지점까지 셀 경로 (+ 마지막은 정확한 목표점)
  function pathTo(tx, tz) {
    if (!A.field) return null;
    const gi = nearestOpenCell(Math.floor(tx), Math.floor(tz), 3);
    if (gi < 0 || A.field.dist[gi] >= DIST_INF) return null;
    const cells = [];
    let cur = gi, guard = 0;
    while (cur >= 0 && cur !== A.field.start && guard++ < 20000) { cells.push(cur); cur = A.field.prev[cur]; }
    if (cur !== A.field.start) return null;
    cells.reverse();
    const pts = [];
    cells.forEach((i) => {
      // 개찰구 칸은 웨이포인트로 삼지 않는다 — 그 앞뒤를 곧장 이어 지나가며 자동으로 뛰어넘는다
      if (nav.vault[i]) return;
      pts.push({ x: (i % W.W) + 0.5, z: ((i / W.W) | 0) + 0.5 });
    });
    pts.push({ x: tx, z: tz });
    return smoothPath(pts);
  }

  /* ================= 이동 ================= */
  A.path = null; A.pathI = 0; A.pathT = 0; A.goalKey = ''; A.pathCell = '';
  function travel(tx, tz, dt, run) {
    const p = PT.G.player;
    // 계단·캣워크 턱에서 낮은 바닥으로 내려서는 동작 (py를 잠시 낮춰 한 발 내려놓는다)
    if (A.stepDown) {
      const sd = A.stepDown; sd.t -= dt;
      const sdx = sd.x - A.px, sdz = sd.z - A.pz, sdm = Math.hypot(sdx, sdz);
      if (sd.t <= 0 || sdm < 0.14) { A.stepDown = null; A.path = null; A.pathT = 0; }
      else {
        if (p.py > 0.97) p.py = 0.97;
        moveDir(sdx / sdm, sdz / sdm, false, dt, 1);
        return false;
      }
    }
    const pc = Math.floor(A.px) + ',' + Math.floor(A.pz);
    A.pathT -= dt;
    const gk = Math.round(tx * 10) + ',' + Math.round(tz * 10);
    if (!A.path || A.pathT <= 0 || A.goalKey !== gk) {
      A.pathT = 0.32; A.goalKey = gk; A.pathCell = pc;
      A.path = pathTo(tx, tz); A.pathI = 0;
    }
    if (!A.path || !A.path.length) { A.stop(); return false; }
    // 코너링 리드(전환 거리)는 학습 가중치: 추격에서 잡히면 더 일찍 꺾고, 통과하면 타이트하게
    const lead = (A.L && A.L.opts && A.L.opts.turnLead) || 0.42;
    while (A.pathI < A.path.length - 1 && Math.hypot(A.px - A.path[A.pathI].x, A.pz - A.path[A.pathI].z) < lead) A.pathI++;
    const wp = A.path[A.pathI];
    let dx = wp.x - A.px, dz = wp.z - A.pz;
    const m = Math.hypot(dx, dz);
    if (m < 0.04) { A.stop(); return true; }
    dx /= m; dz /= m;
    // 끼임 복구: 옆으로 비켜서며 나간다
    if (A.sideT > 0) {
      A.sideT -= dt;
      const px = -dz * A.sideDir, pz = dx * A.sideDir;
      dx = dx * 0.3 + px * 0.95; dz = dz * 0.3 + pz * 0.95;
    }
    // 예측 시선: 다음 웨이포인트 방향을 미리 섞어 코너를 사람처럼 미리 바라본다
    let lookDx = dx, lookDz = dz;
    if (A.pathI < A.path.length - 1) {
      const nx = A.path[A.pathI + 1].x - A.px, nz = A.path[A.pathI + 1].z - A.pz;
      const nm = Math.hypot(nx, nz) || 1;
      const blend = U.clamp(1 - m / 2.2, 0, 0.62);
      lookDx = dx * (1 - blend) + (nx / nm) * blend;
      lookDz = dz * (1 - blend) + (nz / nm) * blend;
    }
    // 마지막 목표에 가까워지면 속도를 자연스럽게 줄여 급정거를 없앤다
    let slow = 1;
    if (A.pathI === A.path.length - 1) slow = U.clamp(m / 1.15, 0.36, 1);
    moveDir(dx, dz, run, dt, slow, lookDx, lookDz);
    return (A.pathI === A.path.length - 1 && m < Math.min(0.3, lead));
  }
  function onStuck() {
    const G = PT.G, p = G.player;
    // 학습: 이 자리에서 끼었던 기록 → 다음부터는 이 칸을 피해 경로를 잡는다
    addRisk(Math.floor(p.x), Math.floor(p.z), 's', 1);
    // 캣워크·계단 끝단의 턱에 걸렸을 때: 바로 아래에 내려설 수 있는 낮은 바닥이 있으면 한 발 내려선다
    if ((p.py || 0) > 1.0 && W.groundAt(p.x, p.z) < 1.7) {
      let low = null, ld = 1e9;
      for (let r = 0.6; r <= 2.4 && !low; r += 0.3) {
        for (let k = 0; k < 16; k++) {
          const a = (k / 16) * 6.2832;
          const x = p.x + Math.cos(a) * r, z = p.z + Math.sin(a) * r;
          if (W.isBlocked(x, z) || !W.canStand(x, z, 0.32)) continue;
          if (W.groundAt(x, z) > 0.2) continue;
          if (r < ld) { ld = r; low = { x, z }; }
        }
      }
      if (low) { A.stepDown = { x: low.x, z: low.z, t: 0.5 }; A.path = null; A.pathT = 0; A.sideT = 0; A.stand = null; A.poleStand = null; return; }
    }
    A.sideDir = -A.sideDir;
    A.sideT = 0.42;
    A.path = null; A.pathT = 0; A.stand = null; A.poleStand = null;
    // 앞에 넘을 수 있는 낮은 장애물(개찰구 등)이 있으면 점프로 넘어 본다
    const fx = A.dirX != null ? A.dirX : -Math.sin(p.yaw), fz = A.dirZ != null ? A.dirZ : -Math.cos(p.yaw);
    for (let d = 0.35; d <= 2.4; d += 0.35) {
      const x = p.x + fx * d, z = p.z + fz * d;
      for (let i = 0; i < W.props.length; i++) {
        const pr = W.props[i];
        const s = W.propSolid(pr);
        if (!s || (pr.y && pr.y > 0.6)) continue;
        if (pr.t !== 'turnstile' && pr.t !== 'bench' && pr.t !== 'palletStack' && pr.t !== 'barrel' && pr.t !== 'toyHeap' && pr.t !== 'chair' && pr.t !== 'huggyBox') continue;
        if (Math.abs(pr.x - x) < s[0] + 0.3 && Math.abs(pr.z - z) < s[1] + 0.3) {
          if (PT.Game.jump) PT.Game.jump();
          return;
        }
      }
    }
  }

  /* ================= 서기 좋은 자리 고르기 ================= */
  A.stand = null; A.poleStand = null;
  function pickStand(task, n, maxD, needLos, extra) {
    const key = (task.id || task) + ':' + (n.id || (n.x + ',' + n.z));
    if (A.stand && A.stand.key === key && A.stand.life > 0) { A.stand.life -= A._dt; return A.stand.pt; }
    let best = null, bc = 1e9;
    const step = 0.4;
    for (let dz = -maxD; dz <= maxD + 1e-6; dz += step) {
      for (let dx = -maxD; dx <= maxD + 1e-6; dx += step) {
        const x = n.x + dx, z = n.z + dz;
        const dd = Math.hypot(dx, dz);
        if (dd > maxD || dd < 0.35) continue;
        if (W.isBlocked(x, z) || !W.canStand(x, z, 0.33)) continue;
        const py = W.groundAt(x, z);
        if (needLos) {
          const dy = (n.y == null ? 1.2 : n.y) - (1.55 + py);
          if (Math.hypot(dd, dy) > (n.range || 9) * 0.93) continue;
          if (!W.los(x, z, n.x, n.z, 1.4)) continue;
        } else if (n.y != null) {
          if (Math.abs(n.y - (1.45 + py)) > 2.4) continue;
        }
        if (extra && !extra(x, z, py)) continue;
        const ci = Math.floor(z) * W.W + Math.floor(x);
        if (!nav.open[ci] || !A.field || A.field.dist[ci] >= DIST_INF) continue;
        if (Math.abs(nav.h[ci] - py) > 1.25) continue;
        let cost = A.field.dist[ci] + Math.hypot(x - (Math.floor(x) + 0.5), z - (Math.floor(z) + 0.5)) + dd * 0.05;
        cost += riskAtCell(Math.floor(x), Math.floor(z)) * 0.9;   // 학습된 위험 칸은 피한다
        // 학습으로 기억한 성공적인 설 자리(구간별) 가중치
        const sg = A.L && A.L.seg && A.L.seg[task && task.id ? task.id : task];
        if (sg && sg.sx != null && Math.hypot(sg.sx - x, sg.sz - z) < 0.35) cost -= 2.5;
        if (cost < bc) { bc = cost; best = { x, z }; }
      }
    }
    A.stand = { key, pt: best, life: 2.6 };
    return best;
  }
  function poleStand(key, pole, anchor, maxCable) {
    if (A.poleStand && A.poleStand.key === key && A.poleStand.life > 0) { A.poleStand.life -= A._dt; return A.poleStand.pt; }
    let best = null, bc = 1e9;
    for (let a = 0; a < 16; a++) {
      for (let ri = 0; ri < 4; ri++) {
        const r = [1.6, 1.25, 0.95, 0.75][ri];
        const x = pole.x + Math.cos(a / 16 * 6.2832) * r, z = pole.z + Math.sin(a / 16 * 6.2832) * r;
        if (Math.hypot(x - pole.x, z - pole.z) > 2.05) continue;
        if (W.isBlocked(x, z) || !W.canStand(x, z, 0.33)) continue;
        const py = W.groundAt(x, z);
        if (anchor) {
          const d3 = Math.hypot(x - anchor.x, py + 1.55 - anchor.y, z - anchor.z);
          if (d3 > (maxCable || 13.6)) continue;
        }
        const ci = Math.floor(z) * W.W + Math.floor(x);
        if (!nav.open[ci] || !A.field || A.field.dist[ci] >= DIST_INF) continue;
        if (Math.abs(nav.h[ci] - py) > 1.25) continue;
        const cost = A.field.dist[ci] + r + riskAtCell(Math.floor(x), Math.floor(z)) * 0.9;
        if (cost < bc) { bc = cost; best = { x, z }; }
      }
    }
    A.poleStand = { key, pt: best, life: 2.0 };
    return best;
  }

  /* ================= 과제 수행 ================= */
  // 프롬프트(F) 안내가 이 노드를 가리키도록, 다른 프롬프트 노드보다 가까운 자리만 고른다
  const PROMPT_KINDS = ['tape', 'vcr', 'grabpack', 'keypad', 'keylock', 'fuse', 'panel', 'console', 'toy', 'scanner', 'door', 'clue', 'turnstile', 'nameplate'];
  function promptNearestFilter(n) {
    const G = PT.G;
    return function (x, z) {
      const dSelf = Math.hypot(x - n.x, z - n.z);
      for (let i = 0; i < W.nodes.length; i++) {
        const m = W.nodes[i];
        if (m === n || m.taken || m.hidden) continue;
        if (PROMPT_KINDS.indexOf(m.kind) < 0) continue;
        if (m.kind === 'door' && m.id !== 'flowerDoor') continue;
        if (m.kind === 'toy' && !G.toyMade) continue;
        if (m.kind === 'grabpack' && m.hand === 'blue' && !G.tapesWatched.blue) continue;
        if (m.kind === 'grabpack' && m.hand === 'red' && !G.redHandReady) continue;
        if (m.y != null && Math.abs((m.y || 1) - 1.4) > 2.6) continue;
        if (Math.hypot(x - m.x, z - m.z) <= dSelf + 0.55) return false;
      }
      return true;
    };
  }
  function runPromptTask(task, dt) {
    const G = PT.G, p = G.player;
    const n = W.node(task.prompt);
    if (!n) { A.stop(); return; }
    if (G.promptNode && G.promptNode.id === n.id) {
      aimAt(n);
      if (A.actT <= 0) { A.actT = 0.36; PT.Game.interact(); }
      return;
    }
    let sp = pickStand(task, n, 2.35, false, promptNearestFilter(n));
    if (!sp) sp = pickStand(task.id + ':any', n, 2.35, false);
    if (!sp) { A.stop(); return; }
    const d = Math.hypot(p.x - sp.x, p.z - sp.z);
    if (d > 0.26) { travel(sp.x, sp.z, dt, d > 3.0); return; }
    A.stop();
    aimAt(n);
    if (A.actT <= 0 && G.promptNode && G.promptNode.id === n.id) { A.actT = 0.32; PT.Game.interact(); }
    else if (A.actT <= 0) {
      // 다른 노드가 프롬프트를 가져갔으면 — 우리 노드 쪽으로 한 뱃짝 붙어서 프롬프트를 넘겨받는다
      const dx = n.x - p.x, dz = n.z - p.z, m = Math.hypot(dx, dz) || 1;
      if (m > 0.9) {
        const nx = p.x + (dx / m) * 0.4, nz = p.z + (dz / m) * 0.4;
        if (W.canStand(nx, nz, 0.32) && !W.isBlocked(nx, nz)) moveDir(dx, dz, false, dt, 0.7);
      }
    }
  }

  function runHandTask(task, dt) {
    const G = PT.G, p = G.player;
    const n = W.node(task.handNode);
    const side = task.side || 'L';
    const h = G.hands[side];
    if (!n) { A.stop(); return; }
    if (h.state === 'fly') { aimAt(n); return; }
    if (h.state === 'attached') {
      // 붙은 채 유지 — 센서는 게이지가 차오르고, 당기는 손은 진행도가 쌓인다
      aimAt(n);
      if (n.kind === 'sensor' && n.needPower && !G.powered) { A.shootT = 0.5; PT.Game.release(side); }
      return;
    }
    if (h.state === 'retract') return;
    // idle — 자리 잡고 발사
    const maxD = Math.min(3.0, (n.range || 9) - 0.9);
    const sp = pickStand(task, n, maxD, true);
    if (!sp) { A.stop(); return; }
    const d = Math.hypot(p.x - sp.x, p.z - sp.z);
    if (d > 0.3) { travel(sp.x, sp.z, dt, d > 3.0); return; }
    A.stop();
    aimAt(n);
    if (handCanReach(n, side) && aimAligned(n) && h.state === 'idle' && A.shootT <= 0) {
      A.shootT = 0.28;
      PT.Game.shoot(side);
    } else if (h.state === 'idle' && !handCanReach(n, side)) {
      A.stand = null; A.path = null;
    }
  }

  // 양손으로 잡는 노드 (노란 상자 · 유리 진열장)
  function runBothHandsTask(task, dt) {
    const G = PT.G, p = G.player;
    const n = W.node(task.handNode);
    const L = G.hands.L, R = G.hands.R;
    if (!n) { A.stop(); return; }
    if (L.state === 'idle' && R.state === 'idle') {
      const sp = pickStand(task, n, Math.min(3.2, (n.range || 11) - 1.2), true);
      if (!sp) { A.stop(); return; }
      const d = Math.hypot(p.x - sp.x, p.z - sp.z);
      if (d > 0.3) { travel(sp.x, sp.z, dt, d > 3.0); return; }
      A.stop();
      aimAt(n);
      if (A.shootT <= 0 && handCanReach(n, 'L') && aimAligned(n, 0.08)) { A.shootT = 0.32; PT.Game.shoot('L'); }
      return;
    }
    aimAt(n);
    if (L.state === 'attached' && R.state === 'idle' && A.shootT <= 0 && handCanReach(n, 'R') && aimAligned(n, 0.08)) {
      A.shootT = 0.32; PT.Game.shoot('R');
    }
  }

  // 전원실: 소켓에 파란 손 연결 → 기둥 2곳에 전선 감기 → 전원 복구
  function runPowerRoom(task, dt) {
    const G = PT.G, p = G.player;
    if (G.powered) return;
    const sock = W.node('powerSocket'), L = G.hands.L;
    if (L.state === 'idle' || L.state === 'retract') {
      const sp = pickStand(task, sock, 2.8, true);
      if (!sp) { A.stop(); return; }
      const d = Math.hypot(p.x - sp.x, p.z - sp.z);
      if (d > 0.3) { travel(sp.x, sp.z, dt, d > 3.0); return; }
      A.stop(); aimAt(sock);
      if (A.shootT <= 0 && handCanReach(sock, 'L') && aimAligned(sock)) { A.shootT = 0.28; PT.Game.shoot('L'); }
      return;
    }
    if (L.state === 'fly') { aimAt(sock); return; }
    if (L.state === 'attached' && L.node && L.node.id === 'powerSocket') {
      let goal = null;
      if (!G.wires.poleA) goal = W.node('poleA');
      else if (!G.wires.poleB) goal = W.node('poleB');
      if (!goal) return;    // 다 감았으면 게임이 전원을 복구한다
      const sp = poleStand(task.id + ':' + goal.id, goal, sock, 12.8);
      if (!sp) { A.stop(); return; }
      const d = Math.hypot(p.x - sp.x, p.z - sp.z);
      if (d > 0.24) travel(sp.x, sp.z, dt, d > 3.0); else A.stop();
    }
  }

  // 창고 ↔ 컨베이어 양손 스캐너: 파란 손(왼) + 빨간 손(오른)을 동시에
  function runConvPair(task, dt) {
    const G = PT.G, p = G.player;
    if (W.door('storageGate').open) return;
    const nb = W.node('sensorBlue'), nr = W.node('sensorRed');
    const L = G.hands.L, R = G.hands.R;
    if (L.state === 'idle' && R.state === 'idle') {
      // 두 센서가 모두 사정권인 자리로 이동
      const pick = convPairSpot(task);
      if (!pick) { A.stop(); return; }
      const d = Math.hypot(p.x - pick.x, p.z - pick.z);
      if (d > 0.3) { travel(pick.x, pick.z, dt, d > 3.0); return; }
      A.stop(); aimAt(nb);
      if (A.shootT <= 0 && handCanReach(nb, 'L') && aimAligned(nb)) { A.shootT = 0.3; PT.Game.shoot('L'); }
      return;
    }
    if (L.state === 'attached' && L.node === nb) {
      aimAt(nr);
      if (R.state === 'idle' && A.shootT <= 0 && handCanReach(nr, 'R') && aimAligned(nr)) { A.shootT = 0.3; PT.Game.shoot('R'); }
      return;
    }
    aimAt(nb);
  }
  function convPairSpot(task) {
    const key = task.id + ':spot';
    if (A.stand && A.stand.key === key && A.stand.life > 0) { A.stand.life -= A._dt; return A.stand.pt; }
    const nb = W.node('sensorBlue'), nr = W.node('sensorRed');
    let best = null, bc = 1e9;
    for (let z = 6.2; z <= 12.6; z += 0.4) {
      for (let x = 46.0; x <= 52.4; x += 0.4) {
        if (W.isBlocked(x, z) || !W.canStand(x, z, 0.33)) continue;
        const py = W.groundAt(x, z);
        const db = Math.hypot(nb.x - x, nb.y - (1.55 + py), nb.z - z);
        const dr = Math.hypot(nr.x - x, nr.y - (1.55 + py), nr.z - z);
        if (db > 8.3 || dr > 8.3 || db < 1.0 || dr < 1.0) continue;
        if (!W.los(x, z, nb.x, nb.z, 1.4) || !W.los(x, z, nr.x, nr.z, 1.4)) continue;
        const ci = Math.floor(z) * W.W + Math.floor(x);
        if (!nav.open[ci] || !A.field || A.field.dist[ci] >= DIST_INF) continue;
        if (Math.abs(nav.h[ci] - py) > 1.25) continue;
        const cost = A.field.dist[ci];
        if (cost < bc) { bc = cost; best = { x, z }; }
      }
    }
    A.stand = { key, pt: best, life: 3.0 };
    return best;
  }

  // 컨베이어 회로: 왼손 A 소켓 → 기둥에 감기 → 오른손 B 소켓
  function runConvCircuit(task, dt) {
    const G = PT.G, p = G.player;
    if (G.convCircuit) return;
    const sA = W.node('convSocketA'), sB = W.node('convSocketB'), pole = W.node('convPole');
    const L = G.hands.L, R = G.hands.R;
    if (L.state === 'idle' || L.state === 'retract') {
      const sp = pickStand(task.id + 'A', sA, 3.2, true);
      if (!sp) { A.stop(); return; }
      const d = Math.hypot(p.x - sp.x, p.z - sp.z);
      if (d > 0.3) { travel(sp.x, sp.z, dt, d > 3.0); return; }
      A.stop(); aimAt(sA);
      if (A.shootT <= 0 && handCanReach(sA, 'L') && aimAligned(sA)) { A.shootT = 0.28; PT.Game.shoot('L'); }
      return;
    }
    if (L.state === 'fly') { aimAt(sA); return; }
    if (L.state === 'attached' && L.node === sA) {
      if (!G.wires.convPole) {
        const sp = poleStand(task.id + ':pole', pole, sA, 12.8);
        if (!sp) { A.stop(); return; }
        const d = Math.hypot(p.x - sp.x, p.z - sp.z);
        if (d > 0.24) travel(sp.x, sp.z, dt, d > 3.0); else A.stop();
        return;
      }
      if (R.state === 'idle') {
        const sp = pickStand(task.id + 'B', sB, 6.0, true, function (x, z, py) {
          const dB = Math.hypot(sB.x - x, sB.y - (1.55 + py), sB.z - z);
          const dA = Math.hypot(sA.x - x, sA.y - (1.55 + py), sA.z - z);
          return dB <= 10.2 && dA <= 13.6;
        });
        if (!sp) { A.stop(); return; }
        const d = Math.hypot(p.x - sp.x, p.z - sp.z);
        if (d > 0.3) { travel(sp.x, sp.z, dt, d > 3.0); return; }
        A.stop(); aimAt(sB);
        if (A.shootT <= 0 && handCanReach(sB, 'R') && aimAligned(sB)) { A.shootT = 0.28; PT.Game.shoot('R'); }
        return;
      }
      aimAt(sB); return;
    }
    // 왼손이 끊겼으면 다시
    A.path = null; A.stand = null;
  }

  // Make-A-Friend 캣워크 전원 퍼즐: 왼손 A 소켓 → 기둥 2곳 → 오른손 B 소켓
  function runMafPower(task, dt) {
    const G = PT.G, p = G.player;
    if (G.mafPower) return;
    const sA = W.node('mafSocketA'), sB = W.node('mafSocketB');
    const L = G.hands.L, R = G.hands.R;
    if (L.state === 'idle' || L.state === 'retract') {
      const sp = pickStand(task.id + 'A', sA, 2.2, true);
      if (!sp) { A.stop(); return; }
      const d = Math.hypot(p.x - sp.x, p.z - sp.z);
      if (d > 0.3) { travel(sp.x, sp.z, dt, d > 3.0); return; }
      A.stop(); aimAt(sA);
      if (A.shootT <= 0 && handCanReach(sA, 'L') && aimAligned(sA)) { A.shootT = 0.28; PT.Game.shoot('L'); }
      return;
    }
    if (L.state === 'fly') { aimAt(sA); return; }
    if (L.state === 'attached' && L.node === sA) {
      let goal = null;
      if (!G.wires.mafPoleA) goal = W.node('mafPoleA');
      else if (!G.wires.mafPoleB) goal = W.node('mafPoleB');
      if (goal) {
        const sp = poleStand(task.id + ':' + goal.id, goal, sA, 13.9);
        if (!sp) { A.stop(); return; }
        const d = Math.hypot(p.x - sp.x, p.z - sp.z);
        if (d > 0.24) travel(sp.x, sp.z, dt, d > 3.0); else A.stop();
        return;
      }
      if (R.state === 'idle') {
        const sp = pickStand(task.id + 'B', sB, 6.0, true, function (x, z, py) {
          const dB = Math.hypot(sB.x - x, sB.y - (1.55 + py), sB.z - z);
          const dA = Math.hypot(sA.x - x, sA.y - (1.55 + py), sA.z - z);
          return dB <= 10.4 && dA <= 13.9;
        });
        if (!sp) { A.stop(); return; }
        const d = Math.hypot(p.x - sp.x, p.z - sp.z);
        if (d > 0.3) { travel(sp.x, sp.z, dt, d > 3.0); return; }
        A.stop(); aimAt(sB);
        if (A.shootT <= 0 && handCanReach(sB, 'R') && aimAligned(sB)) { A.shootT = 0.28; PT.Game.shoot('R'); }
        return;
      }
      aimAt(sB); return;
    }
    A.stand = null; A.path = null;
  }

  // Make-A-Friend 레버 3개 — 세 레버가 모두 사정권인 자리에서 차례로 당긴다
  function runLevers(task, dt) {
    const G = PT.G, p = G.player;
    if (G.levers[0] && G.levers[1] && G.levers[2]) return;
    let idx = -1;
    for (let i = 0; i < 3; i++) if (!G.levers[i]) { idx = i; break; }
    if (idx < 0) return;
    const n = W.node('lever_' + (idx + 1));
    const L = G.hands.L;
    if (L.state === 'fly') { aimAt(n); return; }
    if (L.state === 'attached') {
      // 엉뚱한 레버(이미 당긴 레버)에 붙었으면 풀고 다시
      if (L.node && L.node.kind === 'lever' && L.node !== n) { PT.Game.release('L'); }
      aimAt(n); return;
    }
    if (L.state === 'retract') return;
    const sp = leverStand(task);
    if (!sp) { A.stop(); return; }
    const d = Math.hypot(p.x - sp.x, p.z - sp.z);
    if (d > 0.3) { travel(sp.x, sp.z, dt, d > 3.0); return; }
    A.stop(); aimAt(n);
    if (A.shootT <= 0 && handCanReach(n, 'L') && aimAligned(n)) { A.shootT = 0.28; PT.Game.shoot('L'); }
  }
  // 그 자리에서 그 레버를 저준하면 그랩팩이 정확히 그 레버를 집어가는지 (앞 레버에 가리지 않는지) 사전 검사
  function leverShootable(x, z, py, target) {
    const eye = 1.55 + py;
    const dx = target.x - x, dy = (target.y || 1.5) - eye, dz = target.z - z;
    const len = Math.hypot(dx, dy, dz) || 1;
    const dir = { x: dx / len, y: dy / len, z: dz / len };
    let best = null, bestScore = -1;
    for (let i = 1; i <= 3; i++) {
      const m = W.node('lever_' + i);
      if (!m) continue;
      const hx = m.x - x, hz = m.z - z, hy = (m.y || 1) - eye;
      const d2 = Math.hypot(hx, hy, hz) || 1;
      if (d2 > (m.range || 9)) continue;
      const dot = (hx / d2) * dir.x + (hy / d2) * dir.y + (hz / d2) * dir.z;
      if (dot < 0.86) continue;
      if (!W.los(x, z, m.x, m.z, 1.4)) continue;
      const sc = dot - d2 * 0.035;
      if (sc > bestScore) { bestScore = sc; best = m; }
    }
    return best === target;
  }
  function leverStand(task) {
    const key = task.id + ':stand';
    if (A.stand && A.stand.key === key && A.stand.life > 0) { A.stand.life -= A._dt; return A.stand.pt; }
    const lv = [W.node('lever_1'), W.node('lever_2'), W.node('lever_3')];
    let best = null, bc = 1e9;
    for (let z = 18.0; z <= 26.0; z += 0.4) {
      for (let x = 84.0; x <= 94.0; x += 0.4) {
        if (W.isBlocked(x, z) || !W.canStand(x, z, 0.33)) continue;
        const py = W.groundAt(x, z);
        if (py > 0.5) continue;
        let ok = true;
        for (let i = 0; i < 3; i++) {
          const d3 = Math.hypot(lv[i].x - x, lv[i].y - (1.55 + py), lv[i].z - z);
          if (d3 > 7.6 || !W.los(x, z, lv[i].x, lv[i].z, 1.4)) { ok = false; break; }
          if (!leverShootable(x, z, py, lv[i])) { ok = false; break; }
        }
        if (!ok) continue;
        const ci = Math.floor(z) * W.W + Math.floor(x);
        if (!nav.open[ci] || !A.field || A.field.dist[ci] >= DIST_INF) continue;
        if (Math.abs(nav.h[ci] - py) > 1.25) continue;
        const cost = A.field.dist[ci] + Math.abs(z - 21.4) * 0.2;
        if (cost < bc) { bc = cost; best = { x, z }; }
      }
    }
    A.stand = { key, pt: best, life: 3.0 };
    return best;
  }

  // 허기 추격전 — 검수 통로에서 환기구 미로를 지나 외부 캣워크까지 달리고, 노란 상자를 양손으로 당긴다
  function runChase(dt) {
    const G = PT.G, p = G.player;
    if (G.chase.phase < 3) {
      // phase 1(검수 통로→MAF→환기구 입구) · phase 2(환기구 미로) : 쫓기며 환기구 출구로
      travel(108.4, 45.4, dt, true);
      return;
    }
    // phase 3: 캣워크 — 노란 상자를 양손으로 당겨 허기를 떨어뜨린다
    A.stop();
    const crate = W.node('crate');
    const L = G.hands.L, R = G.hands.R;
    aimAt(crate);
    if (G.crateState !== 'idle') return;
    if (L.state === 'idle' && R.state === 'idle') {
      if (A.shootT <= 0 && handCanReach(crate, 'L') && aimAligned(crate, 0.09)) { A.shootT = 0.3; PT.Game.shoot('L'); }
      return;
    }
    if (L.state === 'attached' && R.state === 'idle') {
      if (A.shootT <= 0 && handCanReach(crate, 'R') && aimAligned(crate, 0.09)) { A.shootT = 0.3; PT.Game.shoot('R'); }
    }
  }

  // 검수 스캐너 사용 후 검수 통로로 들어가 추격을 시작한다
  function runToExit(task, dt) {
    const G = PT.G, p = G.player;
    if (G.chase.started) return;
    travel(113.4, 9.0, dt, true);
  }

  /* ================= 과제 선택 ================= */
  const FUSES = ['fuse_1', 'fuse_2', 'fuse_3', 'fuse_0'];
  function holeFilled(id) { const h = W.holes.filter((x) => x.id === id)[0]; return !h || !!h.filled; }

  function pickTask() {
    const G = PT.G;
    if (G.won) return null;
    if (!G.notes.train) return { id: 'train', label: '기프트샵 기차 색 확인', prompt: 'train' };
    if (!G.codeSolved) return { id: 'keypad', label: '보안실 키패드 입력', prompt: 'keypad' };
    if (!G.tapes.blue) return { id: 'tape_blue', label: '파란 VHS 줍기', prompt: 'tape_blue' };
    if (!G.tapesWatched.blue) return { id: 'vcr_blue', label: '파란 VCR 재생', prompt: 'vcr_blue' };
    if (!G.hasBlue) return { id: 'grabpack_blue', label: '파란 그랩팩 획득', prompt: 'grabpack_blue' };
    if (!W.door('lobbyDoor').open) return { id: 'lobbySensor', label: '개찰구 옆 파란 손 스캐너', handNode: 'lobbySensor', side: 'L' };
    if (!G.powerOut && !G.powered) return { id: 'powerSensor', label: '로비 서쪽 파란 손 스캐너', handNode: 'powerSensor', side: 'L' };
    if (!G.yellowKey) return { id: 'huggyKey', label: '동상 손의 노란 열쇠', handNode: 'huggyKey', side: 'L' };
    if (!W.door('powerDoor').open) return { id: 'powerDoor', label: '노란 열쇠로 전원실 문 열기', prompt: 'powerDoorLock' };
    if (!G.socketOpen) return { id: 'socketCover', label: '전원 소켓 덮개 열기', handNode: 'socketCover', side: 'L' };
    if (!G.powered) return { id: 'powerRoom', label: '전원실 전선 연결', special: 'powerRoom' };
    if (!W.door('hallDoor').open) return { id: 'lobbyExitSensor', label: '남쪽 벽 파란 손 스캐너', handNode: 'lobbyExitSensor', side: 'L' };
    for (let i = 0; i < FUSES.length; i++) {
      const n = W.node(FUSES[i]);
      if (n && !n.taken) return { id: 'fuse:' + FUSES[i], label: '창고 퓨즈 줍기', prompt: FUSES[i] };
    }
    if (G.panelFill < 4) return { id: 'panel', label: '제어반에 퓨즈 장전', prompt: 'fusePanel' };
    if (!G.hasRed) return { id: 'redHand', label: '빨간 손 획득', prompt: 'redHand' };
    if (!W.door('storageGate').open) return { id: 'convPair', label: '파란·빨간 손 양손 스캐너', special: 'convPair' };
    if (!G.convCircuit) return { id: 'convCircuit', label: '컨베이어 회로 연결', special: 'convCircuit' };
    if (!G.mafPower) {
      if (!holeFilled('gapA')) return { id: 'plankA', label: '캣워크 판 당기기', handNode: 'plankA', side: 'L' };
      if (!holeFilled('gapB')) return { id: 'plankB', label: '캣워크 판 당기기', handNode: 'plankB', side: 'L' };
      return { id: 'mafPower', label: 'Make-A-Friend 캣워크 전원', special: 'mafPower' };
    }
    if (!G.consoleOn) return { id: 'console', label: '콘솔 버튼 누르기', prompt: 'console' };
    if (!(G.levers[0] && G.levers[1] && G.levers[2])) return { id: 'levers', label: '레버 3개 당기기', special: 'levers' };
    if (!G.toyTaken) return { id: 'toy', label: '캣비 줍기', prompt: 'toy' };
    if (!G.scannerUsed) return { id: 'scanner', label: '검수 스캐너에 캣비', prompt: 'scanner' };
    if (!G.chase.started) return { id: 'toExit', label: '검수 통로로', special: 'toExit' };
    if (!W.door('flowerDoor').open) return { id: 'flowerDoor', label: '양귀비 문 열기', prompt: 'flowerDoor' };
    if (!G.caseOpen) return { id: 'poppyCase', label: '포피 유리 진열장 열기', handNode: 'poppyCase', side: 'both' };
    return null;
  }

  function switchTask(task) {
    if (A.taskId === task.id) return;
    // 직전 구간의 성공 기록을 학습한다: 걸린 시간 · 성공했을 때의 설 자리
    if (A.taskId && A.L && A.L.seg && A.taskT > 0.6) {
      const sg = A.L.seg[A.taskId] || (A.L.seg[A.taskId] = { n: 0, best: 0, sum: 0 });
      sg.n++; sg.sum += A.taskT;
      if (!sg.best || A.taskT < sg.best) sg.best = Math.round(A.taskT * 10) / 10;
      if (A.stand && A.stand.pt) { sg.sx = Math.round(A.stand.pt.x * 100) / 100; sg.sz = Math.round(A.stand.pt.z * 100) / 100; }
      A.saveLearn();
    }
    // 추격 구간 진입/통과 집계 (회피 성공률)
    if (A.taskId && A.taskId.indexOf('chase') === 0 && !A.chaseLogged) {
      A.L.chaseRuns++; A.chaseLogged = true; A.saveLearn();
    }
    if (A.taskId && A.taskId.indexOf('chase') === 0 && task.id.indexOf('chase') !== 0) {
      if (PT.G.crateState === 'done' && A.L.chaseRuns >= A.L.chaseClears) { A.L.chaseClears++; A.saveLearn(); }
      A.chaseLogged = false;
    }
    // 이전 과제에서 붙어 있던 손 정리 (새 과제는 다른 손이 필요하므로)
    if (A.taskId) {
      ['L', 'R'].forEach((s) => {
        const h = PT.G.hands[s];
        if (h && h.state === 'attached') PT.Game.release(s);
      });
    }
    A.taskId = task.id;
    A.label = task.label;
    A.path = null; A.goalKey = ''; A.stand = null; A.poleStand = null; A.taskT = 0; A.sideT = 0; A.stepDown = null;
    rem('과제 → ' + task.label);
  }

  /* ================= 오버레이 · 상태 배지 ================= */
  function refreshBadge() {
    const btn = document.getElementById('btn-auto');
    const st = document.getElementById('auto-state');
    const b = document.getElementById('auto-badge');
    if (btn) { btn.classList.toggle('on', A.on); btn.setAttribute('aria-pressed', A.on ? 'true' : 'false'); }
    if (st) st.textContent = A.on ? 'ON' : 'OFF';
    if (!b) return;
    if (!A.on) { b.classList.add('hidden'); return; }
    b.classList.remove('hidden');
    const manual = A.manualT > 0;
    b.classList.toggle('manual', manual);
    const txt = manual ? '직접 조작 우선' : (A.label || '대기');
    if (txt !== A._uiText) { A._uiText = txt; const el = document.getElementById('auto-badge-text'); if (el) el.textContent = txt; }
    // 학습 상태(레벨 · 회차 · 클리어 · 위험 회피 칸 수)
    const lvEl = document.getElementById('auto-lv');
    if (lvEl) { const lt = learnText(); if (lt !== A._lvText) { A._lvText = lt; lvEl.textContent = lt; } }
  }
  A.refreshBadge = refreshBadge;

  A.toggle = function (force) {
    A.on = force == null ? !A.on : !!force;
    A.path = null; A.field = null; A.taskId = ''; A.stand = null; A.poleStand = null;
    A.manualT = 0; A.deadT = 0; A.tapeT = 0; A.cutT = 0; A.taskT = 0;
    A.deathLogged = false; A.winLogged = false; A.chaseLogged = false;
    camReset(); A.camStats = { maxYawRate: 0, maxPitchRate: 0, steps: 0 }; A.stepDown = null; A.dirX = null; A.dirZ = null;
    if (!A.on) { A.stop(); }
    else {
      A.fieldT = 0; A.lastX = A.px; A.lastZ = A.pz; A.stuckT = 0;
      // 새 시행(에피소드) 기록
      A.L.ep++; A.saveLearn();
    }
    if (PT.Audio && PT.Audio.uiClick) PT.Audio.uiClick();
    if (PT.Game && PT.Game.msg) PT.Game.msg(A.on ? '🤖 AI 자동 플레이 켜짐 — AI가 배우며 처음부터 끝까지 조작을 맡습니다 (T)' : '자동 플레이 꺼짐 — 직접 조작', 3.2);
    refreshBadge();
    return A.on;
  };
  A.release = function () { A.stop(); A.path = null; };
  // 동료가 허기에게 잡혔을 때 (game.js 호출) — 그 자리도 학습 위험 히트맵에 기록해 다음 회차에 피해 다닌다
  A.onAllyDown = function (a) {
    if (!A.L || !a) return;
    const cx = Math.floor(a.x), cz = Math.floor(a.z);
    A.L.allyGrabs = (A.L.allyGrabs || 0) + 1;
    addRisk(cx, cz, 'd', 2);
    addRisk(cx + 1, cz, 'd', 1); addRisk(cx - 1, cz, 'd', 1); addRisk(cx, cz + 1, 'd', 1); addRisk(cx, cz - 1, 'd', 1);
    A.saveLearn();
    rem('동료 피격 학습: ' + (a.name || '동료') + ' (' + cx + ',' + cz + ')');
    A._uiText = '';
  };

  // 직접 조작하면 잠시 양보
  const MANUAL_KEYS = { KeyW: 1, KeyA: 1, KeyS: 1, KeyD: 1, ArrowUp: 1, ArrowDown: 1, ArrowLeft: 1, ArrowRight: 1, ShiftLeft: 1, ShiftRight: 1, KeyF: 1, KeyE: 1, KeyQ: 1, Space: 1, ControlLeft: 1, ControlRight: 1 };
  window.addEventListener('keydown', function (e) {
    if (!A.on || !MANUAL_KEYS[e.code]) return;
    A.manualT = 2.4;
  }, true);
  window.addEventListener('touchstart', function (e) {
    if (!A.on) return;
    const t = e.target;
    if (!t || !t.closest) return;
    if (t.closest('#btn-auto, #btn-pause, #btn-chat, #btn-sound, #btn-quality, #btn-full')) return;
    if (t.closest('#app')) A.manualT = 2.4;
  }, true);
  window.addEventListener('mousedown', function (e) {
    if (!A.on) return;
    const t = e.target;
    if (t && t.id === 'view') A.manualT = 2.4;
  }, true);

  // 학습 초기화 버튼 (배지 안의 작은 ↺) — 포인터 이벤트가 막혀 있어도 잡히도록 캐처로 받는다
  window.addEventListener('pointerdown', function (e) {
    const t = e.target;
    if (t && t.id === 'auto-reset') { e.preventDefault(); e.stopPropagation(); A.resetLearn(); }
  }, true);
  window.addEventListener('click', function (e) {
    const t = e.target;
    if (t && t.id === 'auto-reset') { e.preventDefault(); e.stopPropagation(); }
  }, true);

  /* ================= 메인 틱 ================= */
  A.tick = function (dt) {
    if (!A.on) return;
    A._dt = Math.min(0.06, dt || 0.016);
    const G = PT.G;
    if (!G || !G.player || !W || !W.nodes) return;
    if (A.manualT > 0) A.manualT -= A._dt;
    A.actT -= A._dt; A.shootT -= A._dt; A.codeT -= A._dt;
    A.px = G.player.x; A.pz = G.player.z; A.py = G.player.py || 0;

    // 사망 → 잠시 뒤 체크포인트에서 자동 재개
    if (G.over) {
      if (G.won) {
        A.stop(); A.label = '클리어';
        // 학습: 클리어 기록·최고 시간 갱신, 안정적으로 통과했으니 코너링을 더 타이트하게
        if (!A.winLogged) {
          A.winLogged = true;
          A.L.clears++;
          const tt = Math.round(G.t);
          if (!A.L.best || tt < A.L.best) A.L.best = tt;
          A.L.sumT += tt;
          A.L.opts.turnLead = Math.max(0.28, Math.round((A.L.opts.turnLead - 0.02) * 100) / 100);
          A.saveLearn();
        }
        A._uiT -= A._dt; if (A._uiT <= 0) { A._uiT = 0.3; refreshBadge(); }
        return;
      }
      A.stop(); camReset();
      // 학습: 쓰러진 자리와 주변 칸을 위험 히트맵에 기록한다
      if (!A.deathLogged) {
        A.deathLogged = true;
        const cx = Math.floor(G.player.x), cz = Math.floor(G.player.z);
        addRisk(cx, cz, 'd', 3);
        addRisk(cx + 1, cz, 'd', 1); addRisk(cx - 1, cz, 'd', 1); addRisk(cx, cz + 1, 'd', 1); addRisk(cx, cz - 1, 'd', 1);
        A.L.deaths++;
        if (G.chase.active || A.taskId.indexOf('chase') === 0) {
          A.L.grabs++;
          A.L.opts.turnLead = Math.min(0.62, Math.round((A.L.opts.turnLead + 0.04) * 100) / 100);   // 잡혔으니 더 일찍 꺾는다
        }
        A.saveLearn();
        rem('사망 학습: (' + cx + ',' + cz + ') 위험 기록');
      }
      A.deadT += A._dt;
      if (A.deadT > 2.0) {
        A.deadT = 0; A.path = null; A.field = null; A.stand = null; A.poleStand = null; A.goalKey = ''; A.taskId = '';
        rem('사망 → 체크포인트에서 재개');
        PT.Game.respawn();
      }
      return;
    }
    A.deadT = 0; A.deathLogged = false;
    if (!G.running || G.paused) { A.stop(); camReset(); return; }

    // 컷신 · 테이프 · 키패드 오버레이
    if (G.cut) {
      A.stop(); camReset();
      A.cutT += A._dt;
      if (A.cutT > 0.9) { A.cutT = 0; PT.Game.advanceCut(); }
      return;
    }
    A.cutT = 0;
    if (G.tapeOpen) {
      A.stop(); camReset();
      A.tapeT += A._dt;
      if (A.tapeT > 0.45) { A.tapeT = 0; if (PT.UI && PT.UI.skipTape) PT.UI.skipTape(); }
      return;
    }
    A.tapeT = 0;
    if (G.keypadOpen) {
      A.stop(); camReset();
      if (!G.codeSolved) {
        A.codeT -= A._dt;
        if (A.codeT <= 0) {
          A.codeT = 0.34;
          const need = ['green', 'pink', 'yellow', 'red'];
          for (let i = 0; i < need.length; i++) {
            if (G.codeInput.indexOf(need[i]) < 0) { PT.Game.inputCode(need[i]); break; }
          }
        }
      } else {
        // 정답 입력 후 키패드는 게임이 0.7초 뒤에 닫는다 — 빨라도 0.8초 뒤에 확실히 닫아 준다
        A.kpT = (A.kpT || 0) + A._dt;
        if (A.kpT > 0.8) { A.kpT = 0; if (PT.Game.closeKeypad) PT.Game.closeKeypad(); }
      }
      return;
    }
    A.kpT = 0;

    // 사용자가 직접 조작 중이면 비켜준다 (입력은 그대로 둔다)
    if (A.manualT > 0) { camReset(); A._uiT -= A._dt; if (A._uiT <= 0) { A._uiT = 0.2; refreshBadge(); } return; }

    // 내비 필드 갱신 (플레이어 칸 · 문 상태가 바뀌거나 0.18초마다)
    ensureNav();
    A.fieldT -= A._dt;
    const pcell = Math.floor(A.px) + ',' + Math.floor(A.pz);
    if (A.fieldT <= 0 || A.fieldCell !== pcell || !A.field || A.field.ver !== W.fieldVersion) {
      A.fieldT = 0.18; A.fieldCell = pcell; buildField();
    }

    // 끼임 감지
    A.stuckT += A._dt;
    if (A.stuckT > 0.65) {
      A.stuckT = 0;
      if (Math.hypot(A.px - A.lastX, A.pz - A.lastZ) < 0.16) onStuck();
      A.lastX = A.px; A.lastZ = A.pz;
    }

    // 추격전
    if (G.chase.active) {
      switchTask({ id: 'chase' + (G.chase.phase >= 3 ? 3 : 1), label: G.chase.phase >= 3 ? '노란 상자 당기기!' : '환기구로 도망쳐!' });
      A.taskT += A._dt;
      runChase(dt);
      A._uiT -= A._dt; if (A._uiT <= 0) { A._uiT = 0.2; refreshBadge(); }
      return;
    }

    const task = pickTask();
    if (!task) { A.stop(); A.label = '대기'; A._uiT -= A._dt; if (A._uiT <= 0) { A._uiT = 0.2; refreshBadge(); } return; }
    switchTask(task);
    A.taskT += A._dt;
    if (A.taskT > 45) {   // 한 과제에 너무 오래 붙잡혀 있으면 경로·자리·손을 초기화하고 다시 시도
      A.taskT = 0; A.path = null; A.stand = null; A.poleStand = null; A.goalKey = '';
      ['L', 'R'].forEach((s) => { const h = PT.G.hands[s]; if (h && h.state === 'attached') PT.Game.release(s); });
      rem('과제 재시도: ' + task.label);
    }

    if (task.prompt) runPromptTask(task, dt);
    else if (task.special) {
      if (task.special === 'powerRoom') runPowerRoom(task, dt);
      else if (task.special === 'convPair') runConvPair(task, dt);
      else if (task.special === 'convCircuit') runConvCircuit(task, dt);
      else if (task.special === 'mafPower') runMafPower(task, dt);
      else if (task.special === 'levers') runLevers(task, dt);
      else if (task.special === 'toExit') runToExit(task, dt);
    } else if (task.handNode) {
      const n = W.node(task.handNode);
      if (n && (n.kind === 'crate' || n.kind === 'case')) runBothHandsTask(task, dt);
      else runHandTask(task, dt);
    }

    A._uiT -= A._dt;
    if (A._uiT <= 0) { A._uiT = 0.2; refreshBadge(); }
  };
})();
