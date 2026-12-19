/* 크라운 로얄 : 아레나 — 하이퀄 2.5D 카툰 렌더러 · v4 (2026-12-20 그래픽 퀄리티 대개편)
   v4: 외성 환경(성벽·관중석·숲·횃불·깃발) / 절벽 강둑·통나무 다리 / 3/4뷰 석조 성채 타워·폐허 /
       잉크 아웃라인 유닛 19종·건물 / 투사체·주문·이펙트 리워크 / 카드 포트레이트 신규
   아레나·외성 환경(석조 성벽·관중석·숲·횃불·깃발) · 강·절벽·통나무 다리 · 3/4뷰 석조 성채 타워 ·
   잉크 아웃라인 유닛 19종 · 투사체/이펙트 · 카드 포트레이트 */
(function () {
  const RY = (window.RY = window.RY || {});
  const C = RY.C;
  const Rn = (RY.Render = {});
  const TC = ['#3b82f6', '#ef4444'];
  const TCD = ['#1d4ed8', '#b91c1c'];
  const TCL = ['#93c5fd', '#fca5a5'];
  const TCDK = ['#1e3a8a', '#7f1d1d'];
  const INK = '#241710';
  const TAU = Math.PI * 2;
  const RARITY = { common: ['#9aa7bd', '#5b6b85', '#e8eef8'], rare: ['#ffb53d', '#a85a0c', '#fff0c2'], epic: ['#c084fc', '#5b21b6', '#f3e8ff'] };

  let cv = null, ctx = null, W = 0, H = 0, dpr = 1;
  const view = { s: 20, ox: 0, oy: 0 };
  let shake = { t: 0, dur: 0, mag: 0 };

  Rn.init = function (canvas) {
    cv = canvas;
    ctx = cv.getContext('2d');
    Rn.resize();
  };
  Rn.resize = function () {
    if (!cv) return;
    const rect = cv.getBoundingClientRect();
    W = Math.max(50, rect.width); H = Math.max(50, rect.height);
    dpr = Math.min(window.devicePixelRatio || 1, 2);
    cv.width = Math.round(W * dpr); cv.height = Math.round(H * dpr);
    ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
  };
  Rn.shake = function (mag, dur) {
    if (mag > shake.mag || shake.t <= 0) { shake.mag = mag; shake.dur = dur; shake.t = dur; }
  };
  Rn.tickShake = function (dt) {
    if (shake.t > 0) { shake.t -= dt; if (shake.t <= 0) { shake.mag = 0; shake.t = 0; } }
  };

  function computeView() {
    const padX = 4, padY = 4;
    const s = Math.min((W - padX * 2) / C.W, (H - padY * 2) / C.H);
    view.s = s;
    view.ox = (W - C.W * s) / 2;
    view.oy = (H - C.H * s) / 2;
  }
  Rn.screenToWorld = function (px, py) {
    return [(px - view.ox) / view.s, (py - view.oy) / view.s];
  };
  Rn.worldToScreen = function (x, y) {
    return [view.ox + x * view.s, view.oy + y * view.s];
  };
  Rn.getView = () => view;

  /* ---------------- 도형/색 도우미 ---------------- */
  function rr(x, y, w, h, r) {
    r = Math.max(0, Math.min(r, Math.abs(w) / 2, Math.abs(h) / 2));
    ctx.beginPath();
    ctx.moveTo(x + r, y);
    ctx.arcTo(x + w, y, x + w, y + h, r);
    ctx.arcTo(x + w, y + h, x, y + h, r);
    ctx.arcTo(x, y + h, x, y, r);
    ctx.arcTo(x, y, x + w, y, r);
    ctx.closePath();
  }
  function ell(x, y, rx, ry) {
    ctx.beginPath();
    ctx.ellipse(x, y, Math.max(0.0001, rx), Math.max(0.0001, ry), 0, 0, TAU);
  }
  function circ(x, y, r) { ctx.beginPath(); ctx.arc(x, y, Math.max(0.0001, r), 0, TAU); }
  function poly(pts) {
    ctx.beginPath();
    ctx.moveTo(pts[0][0], pts[0][1]);
    for (let i = 1; i < pts.length; i++) ctx.lineTo(pts[i][0], pts[i][1]);
    ctx.closePath();
  }
  function shadow(x, y, rx, ry, a) {
    ctx.fillStyle = 'rgba(8,18,10,' + (a == null ? 0.30 : a) + ')';
    ell(x, y, rx, ry); ctx.fill();
  }
  function strokeInk(lw, col) {
    ctx.lineJoin = 'round'; ctx.lineCap = 'round';
    ctx.lineWidth = lw == null ? 0.055 : lw;
    ctx.strokeStyle = col || INK;
    ctx.stroke();
  }
  function fillInk(fill, lw, col) {
    if (fill != null) { ctx.fillStyle = fill; ctx.fill(); }
    if (lw !== 0) strokeInk(lw, col);
  }
  function rrInk(x, y, w, h, r, fill, lw, col) { rr(x, y, w, h, r); fillInk(fill, lw, col); }
  function ellInk(x, y, rx, ry, fill, lw, col) { ell(x, y, rx, ry); fillInk(fill, lw, col); }
  function circInk(x, y, r, fill, lw, col) { circ(x, y, r); fillInk(fill, lw, col); }
  function lg(x0, y0, x1, y1, stops) {
    const g = ctx.createLinearGradient(x0, y0, x1, y1);
    for (const s of stops) g.addColorStop(s[0], s[1]);
    return g;
  }
  function rg(x0, y0, r0, x1, y1, r1, stops) {
    const g = ctx.createRadialGradient(x0, y0, r0, x1, y1, r1);
    for (const s of stops) g.addColorStop(s[0], s[1]);
    return g;
  }
  function hexShade(hex, amt) {
    const n = parseInt(hex.slice(1), 16);
    let r = (n >> 16) & 255, g = (n >> 8) & 255, b = n & 255;
    r = Math.max(0, Math.min(255, r + amt)); g = Math.max(0, Math.min(255, g + amt)); b = Math.max(0, Math.min(255, b + amt));
    return 'rgb(' + r + ',' + g + ',' + b + ')';
  }
  function mulberry32(a) {
    return function () {
      a |= 0; a = (a + 0x6D2B79F5) | 0;
      let t = Math.imul(a ^ (a >>> 15), 1 | a);
      t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
      return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
    };
  }

  /* ---------------- 클리핑/가시 범위 ---------------- */
  const BGPAD = 28;
  let vis = { x0: 0, x1: 18, y0: 0, y1: 32 };
  function calcVis() {
    vis.x0 = (-BGPAD - view.ox) / view.s - 1;
    vis.x1 = (W + BGPAD - view.ox) / view.s + 1;
    vis.y0 = (-BGPAD - view.oy) / view.s - 1;
    vis.y1 = (H + BGPAD - view.oy) / view.s + 1;
  }

  /* ============================================================
     외부 환경 데이터 (결정적 시드)
  ============================================================ */
  const TORCHES = [];
  (function () {
    for (const y of [5.2, 8.2, 11.2, 20.8, 23.8, 26.8]) {
      TORCHES.push({ x: -1.28, y, s: 0.95, ph: y * 1.7 });
      TORCHES.push({ x: 19.28, y, s: 0.95, ph: y * 1.7 + 2.1 });
    }
    for (const y of [3.4, 8.2, 13.4, 18.6, 23.8, 28.6]) {
      TORCHES.push({ x: -7.55, y, s: 1.05, ph: y * 1.3 + 0.8 });
      TORCHES.push({ x: 25.55, y, s: 1.05, ph: y * 1.3 + 3.2 });
    }
    for (const p of [[-2.05, 2.45], [20.05, 2.45], [-2.05, 29.55], [20.05, 29.55]]) TORCHES.push({ x: p[0], y: p[1], s: 1.0, ph: p[0] * 0.7 + p[1] });
  })();

  const FLAGS = [];
  (function () {
    for (const y of [2.95, 13.05, 18.95, 29.05]) {
      FLAGS.push({ x: -6.55, y, h: 5.15, team: 0, sz: 0.62, ph: y * 0.7 });
      FLAGS.push({ x: 24.55, y, h: 5.15, team: 1, sz: 0.62, ph: y * 0.7 + 1.4 });
    }
    for (const y of [1.6, 7.6, 12.2, 19.8, 24.4, 30.4]) {
      FLAGS.push({ x: -8.15, y, h: 5.4, team: 0, sz: 0.72, ph: y * 0.9 + 0.4 });
      FLAGS.push({ x: 26.15, y, h: 5.4, team: 1, sz: 0.72, ph: y * 0.9 + 2.2 });
    }
  })();

  const TREES = [];
  (function () {
    const rnd = mulberry32(90210);
    function addZone(x0, x1, y0, y1, step, smin, smax, pineBias) {
      for (let gx = x0; gx <= x1; gx += step) {
        for (let gy = y0; gy <= y1; gy += step) {
          const x = gx + (rnd() - 0.5) * step * 0.8, y = gy + (rnd() - 0.5) * step * 0.8;
          if (x > -11.4 && x < 29.4) continue;
          if (Math.abs(y - C.RIVER_Y) < 2.1) continue;
          if (rnd() < 0.12) continue;
          const s = smin + rnd() * (smax - smin);
          TREES.push({ x, y, s, seed: Math.floor(rnd() * 1e9), type: rnd() < pineBias ? 1 : 0 });
        }
      }
    }
    addZone(-26, -11.8, -5, 37, 2.35, 1.25, 1.85, 0.34);
    addZone(29.8, 45, -5, 37, 2.35, 1.25, 1.85, 0.34);
    addZone(-46, -27.5, -8, 40, 3.0, 1.5, 2.2, 0.30);
    addZone(45.5, 64, -8, 40, 3.0, 1.5, 2.2, 0.30);
    addZone(-82, -46.5, -12, 46, 3.8, 1.7, 2.4, 0.28);
    addZone(64.5, 100, -12, 46, 3.8, 1.7, 2.4, 0.28);
    // 성벽 앞 정원수 (울타리 안쪽 코너)
    for (const p of [[-10.4, 0.1], [-10.7, 31.9], [28.7, 0.1], [29.0, 31.9], [-10.6, 15.0], [28.8, 17.0], [-10.8, 17.0], [28.6, 15.0]]) {
      TREES.push({ x: p[0], y: p[1], s: 1.05, seed: Math.floor(rnd() * 1e9), type: 0 });
    }
    TREES.sort((a, b) => a.y - b.y);
  })();

  /* ---------------- 나무/관목 ---------------- */
  function drawTree(t) {
    const x = t.x, y = t.y, s = t.s;
    const rnd = mulberry32(t.seed);
    ctx.save();
    ctx.fillStyle = 'rgba(6,20,10,0.36)';
    ell(x + 0.42 * s, y + 0.18 * s, 1.08 * s, 0.5 * s); ctx.fill();
    if (t.type === 1) {
      // 소나무 (원뿔 3단)
      rrInk(x - 0.2 * s, y - 0.5 * s, 0.4 * s, 0.55 * s, 0.08 * s, '#6b4526', 0.06 * s);
      const lay = [[-0.55, -0.35, 1.05, 1.25], [-1.15, -0.62, 0.86, 1.05], [-1.7, -0.9, 0.68, 0.85]];
      for (let i = 0; i < lay.length; i++) {
        const [top, half, w, h] = lay[i];
        const baseY = -0.35 * s + (i * 0.44) * s, tipY = baseY - 1.0 * s;
        const gr = lg(x - w * 0.5 * s, 0, x + w * 0.5 * s, 0, [[0, '#3f8f4a'], [0.45, '#2e7740'], [1, '#1e5a31']]);
        poly([[x, tipY - 0.25 * s], [x - w * 0.5 * s, baseY], [x - w * 0.2 * s, baseY - 0.1 * s], [x, baseY], [x + w * 0.2 * s, baseY - 0.1 * s], [x + w * 0.5 * s, baseY]]);
        fillInk(gr, 0.065 * s);
        // 하이라이트
        ctx.strokeStyle = 'rgba(150,220,140,0.55)'; ctx.lineWidth = 0.08 * s; ctx.lineCap = 'round';
        ctx.beginPath(); ctx.moveTo(x - 0.06 * s, tipY); ctx.lineTo(x - w * 0.28 * s, baseY - 0.12 * s); ctx.stroke();
      }
    } else {
      // 참나무 (둥근 수관 클러스터)
      rrInk(x - 0.21 * s, y - 0.95 * s, 0.42 * s, 1.0 * s, 0.1 * s, lg(x - 0.2 * s, 0, x + 0.2 * s, 0, [[0, '#8a5a32'], [1, '#5b3a1e']]), 0.06 * s);
      rrInk(x - 0.26 * s, y - 0.16 * s, 0.52 * s, 0.2 * s, 0.08 * s, '#6b4526', 0.05 * s);
      const blobs = [[-0.62, -1.05, 0.62], [0.6, -1.08, 0.6], [0.02, -1.55, 0.74], [-0.42, -1.62, 0.54], [0.45, -1.7, 0.52], [0, -1.0, 0.66]];
      for (const [bx, by, br] of blobs) {
        const g2 = rg(x + bx * s - br * 0.35 * s, y + by * s - br * 0.4 * s, 0.05, x + bx * s, y + by * s, br * s, [[0, '#74c25f'], [0.55, '#3f9550'], [1, '#246b3c']]);
        circInk(x + bx * s, y + by * s, br * s, g2, 0.065 * s);
      }
      // 잎 하이라이트 점
      for (let i = 0; i < 9; i++) {
        const a = rnd() * TAU, d = (0.2 + rnd() * 0.5) * s;
        ctx.fillStyle = 'rgba(170,230,140,' + (0.35 + rnd() * 0.3) + ')';
        circ(x + Math.cos(a) * d * 0.9, y - 1.45 * s + Math.sin(a) * d * 0.55, 0.09 * s); ctx.fill();
      }
    }
    ctx.restore();
  }
  function drawBush(x, y, s, seed) {
    const rnd = mulberry32(seed);
    ctx.save();
    ctx.fillStyle = 'rgba(6,20,10,0.32)'; ell(x + 0.12 * s, y + 0.08 * s, 0.5 * s, 0.22 * s); ctx.fill();
    const blobs = [[-0.28, -0.18, 0.32], [0.26, -0.2, 0.3], [0, -0.36, 0.36], [0.02, -0.14, 0.3]];
    for (const [bx, by, br] of blobs) {
      const g = rg(x + bx * s - br * 0.3 * s, y + by * s - br * 0.4 * s, 0.02, x + bx * s, y + by * s, br * s, [[0, '#6fbd5a'], [0.6, '#3a8e49'], [1, '#22653a']]);
      circInk(x + bx * s, y + by * s, br * s, g, 0.055 * s);
    }
    for (let i = 0; i < 3; i++) {
      ctx.fillStyle = i === 0 ? '#f9a8d4' : i === 1 ? '#fde68a' : '#fff';
      circ(x + (rnd() - 0.5) * 0.5 * s, y - (0.2 + rnd() * 0.25) * s, 0.055 * s); ctx.fill();
    }
    ctx.restore();
  }

  /* ---------------- 석조 성벽 (세로 방향) ---------------- */
  function drawStoneWallV(x0, x1, y0, y1, o) {
    o = o || {};
    const th = x1 - x0;
    ctx.save();
    // 드롭 섀도 (오른쪽/아래)
    ctx.fillStyle = 'rgba(5,16,10,0.42)';
    ctx.fillRect(x1 - 0.08, y0 + 0.22, th + 0.22, y1 - y0);
    // 본체 (가로 그라데이션: 좌측 광원)
    const body = lg(x0, 0, x1, 0, [[0, '#b7ad9b'], [0.35, '#9c9281'], [0.72, '#7e7566'], [1, '#5e574b']]);
    ctx.fillStyle = body; ctx.fillRect(x0, y0, th, y1 - y0);
    // 돌 블록 줄눈
    let row = 0;
    for (let y = y0; y < y1; y += 0.62, row++) {
      const yy = Math.min(y, y1);
      ctx.strokeStyle = 'rgba(40,30,20,0.33)'; ctx.lineWidth = 0.05;
      ctx.beginPath(); ctx.moveTo(x0 + 0.04, y); ctx.lineTo(x1 - 0.04, y); ctx.stroke();
      ctx.strokeStyle = 'rgba(255,245,225,0.18)'; ctx.lineWidth = 0.035;
      ctx.beginPath(); ctx.moveTo(x0 + 0.04, y + 0.06); ctx.lineTo(x1 - 0.04, y + 0.06); ctx.stroke();
      const off = (row % 2) * 0.32;
      for (let x = x0 + 0.35 + off; x < x1 - 0.1; x += 0.64) {
        ctx.strokeStyle = 'rgba(40,30,20,0.26)'; ctx.lineWidth = 0.045;
        ctx.beginPath(); ctx.moveTo(x, y + 0.02); ctx.lineTo(x, y + 0.6); ctx.stroke();
      }
    }
    // 상단 하이라이트 / 하단 어둠
    ctx.fillStyle = 'rgba(255,248,230,0.20)'; ctx.fillRect(x0, y0, 0.14, y1 - y0);
    ctx.fillStyle = 'rgba(15,12,8,0.28)'; ctx.fillRect(x1 - 0.16, y0, 0.16, y1 - y0);
    // 바깥쪽 흉벽(성곽 톱니) — 바깥 방향 = 왼쪽 벽이면 x0 쪽, 오른쪽 벽이면 x1 쪽
    const outerLeft = o.outerLeft !== false;
    const merlW = 0.42, gap = 0.62, step = merlW + gap;
    for (let y = y0 + 0.2; y < y1 - 0.2; y += step) {
      const mx = outerLeft ? x0 - 0.3 : x1 + 0.3 - merlW;
      rrInk(mx, y, merlW, step - gap * 0.55, 0.07, lg(mx, 0, mx + merlW, 0, [[0, '#c9bfac'], [1, '#8f8676']]), 0.055);
      ctx.fillStyle = 'rgba(255,248,230,0.3)'; ctx.fillRect(mx + 0.05, y + 0.05, merlW - 0.1, 0.07);
    }
    // 안쪽 석재 기단 테두리
    const inX = outerLeft ? x1 - 0.12 : x0;
    ctx.fillStyle = 'rgba(255,244,220,0.25)'; ctx.fillRect(inX, y0, 0.1, y1 - y0);
    ctx.restore();
  }

  function drawWallTower(x, y, r, roofCol, opt) {
    opt = opt || {};
    ctx.save();
    // 그림자
    ctx.fillStyle = 'rgba(5,16,10,0.42)'; ell(x + r * 0.35, y + r * 0.2, r * 1.15, r * 0.6); ctx.fill();
    // 몸통 (원통)
    const g = lg(x - r, 0, x + r, 0, [[0, '#c3b9a6'], [0.4, '#a09684'], [0.75, '#7c7364'], [1, '#5a5347']]);
    rrInk(x - r, y - r * 2.1, r * 2, r * 2.25, 0.18, g, 0.065);
    // 돌 줄눈
    ctx.strokeStyle = 'rgba(40,30,20,0.3)'; ctx.lineWidth = 0.05;
    for (let i = 1; i < 4; i++) { ctx.beginPath(); ctx.moveTo(x - r + 0.08, y - r * 2.1 + (r * 2.1 * i) / 4); ctx.lineTo(x + r - 0.08, y - r * 2.1 + (r * 2.1 * i) / 4); ctx.stroke(); }
    // 총안 창
    rrInk(x - r * 0.16, y - r * 1.55, r * 0.32, r * 0.55, r * 0.14, '#1c2a3a', 0.04);
    ctx.fillStyle = 'rgba(255,200,90,0.5)'; rr(x - r * 0.1, y - r * 1.42, r * 0.2, r * 0.3, r * 0.08); ctx.fill();
    // 상단 흉벽
    rrInk(x - r * 1.12, y - r * 2.32, r * 2.24, r * 0.3, 0.08, lg(x - r, 0, x + r, 0, [[0, '#d3c9b6'], [1, '#8b8272']]), 0.055);
    for (let i = -1; i <= 1; i++) rrInk(x + i * r * 0.62 - r * 0.17, y - r * 2.5, r * 0.34, r * 0.24, 0.05, '#bdb3a0', 0.05);
    // 원뿔 지붕
    if (roofCol) {
      const tipY = y - r * 3.5;
      poly([[x, tipY], [x - r * 1.2, y - r * 2.42], [x, y - r * 2.34], [x + r * 1.2, y - r * 2.42]]);
      fillInk(lg(x - r, 0, x + r, 0, [[0, hexShade(roofCol, 40)], [0.5, roofCol], [1, hexShade(roofCol, -45)]]), 0.065);
      // 지붕 하이라이트
      ctx.strokeStyle = 'rgba(255,255,255,0.35)'; ctx.lineWidth = 0.06; ctx.lineCap = 'round';
      ctx.beginPath(); ctx.moveTo(x - r * 0.1, tipY + r * 0.2); ctx.lineTo(x - r * 0.62, y - r * 2.5); ctx.stroke();
      // 꼭대기 장식
      circInk(x, tipY - 0.1, 0.14, '#f6c453', 0.045);
    } else {
      // 총안 위 어두운 단면
      ellInk(x, y - r * 2.32, r * 0.95, r * 0.26, '#5f574b', 0.055);
    }
    ctx.restore();
  }

  /* ---------------- 관중석 (통나무 계단 + 차양 + 관중) ---------------- */
  function drawStand(left, y0, y1, team) {
    const x0 = left ? -6.55 : 20.05, x1 = left ? -2.05 : 24.55;
    const w = x1 - x0, h = y1 - y0;
    const rnd = mulberry32(left ? (team === 0 ? 4242 : 777) : (team === 1 ? 9191 : 5151));
    ctx.save();
    // 플랫폼 그림자
    ctx.fillStyle = 'rgba(5,16,10,0.45)';
    rr(x0 + 0.25, y0 + 0.3, w, h, 0.25); ctx.fill();
    // 나무 바닥 기단
    rrInk(x0, y0, w, h, 0.22, lg(x0, 0, x1, 0, [[0, '#6d4426'], [0.5, '#8f5c34'], [1, '#5c3a20']]), 0.07);
    // 4열 계단식 좌석 (뒤→앞)
    const rows = 4;
    const rowW = (w - 0.5) / rows;
    for (let r = 0; r < rows; r++) {
      const rx = left ? (x0 + 0.25 + r * rowW) : (x1 - 0.25 - (r + 1) * rowW);
      // 계단판
      rrInk(rx + 0.04, y0 + 0.22, rowW - 0.08, h - 0.5, 0.1, lg(rx, 0, rx + rowW, 0, [[0, r % 2 ? '#a9744a' : '#9b663d'], [1, '#75492a']]), 0.05);
      // 판자 이음선
      ctx.strokeStyle = 'rgba(50,28,12,0.4)'; ctx.lineWidth = 0.04;
      for (let yy = y0 + 0.8; yy < y1 - 0.3; yy += 0.9) { ctx.beginPath(); ctx.moveTo(rx + 0.1, yy); ctx.lineTo(rx + rowW - 0.14, yy); ctx.stroke(); }
      ctx.fillStyle = 'rgba(255,230,190,0.18)'; ctx.fillRect(rx + 0.1, y0 + 0.26, 0.07, h - 0.6);
      // 관중들 (이 열의 좌석 위치)
      const seatX = left ? rx + rowW * 0.55 : rx + rowW * 0.45;
      for (let yy = y0 + 0.62; yy < y1 - 0.5; yy += 0.56) {
        if (rnd() < 0.16) continue;
        const jx = (rnd() - 0.5) * 0.2, jy = (rnd() - 0.5) * 0.16;
        const cx = seatX + jx, cy = yy + jy;
        const shirt = ['#3b82f6', '#ef4444', '#f6c453', '#f8fafc', '#22c55e', '#a855f7', '#f97316', '#38bdf8'][Math.floor(rnd() * 8)];
        const skin = ['#f2c79b', '#e0a878', '#c98a5c', '#8a5a3c', '#f7d7b5'][Math.floor(rnd() * 5)];
        // 몸통(셔츠)
        ellInk(cx, cy + 0.16, 0.2, 0.16, shirt, 0.035);
        // 머리
        circInk(cx, cy - 0.04, 0.145, skin, 0.035);
        // 머리카락
        ctx.fillStyle = ['#3b2a1e', '#6b4526', '#f6c453', '#1f2937', '#b45309', '#e5e7eb'][Math.floor(rnd() * 6)];
        ctx.beginPath(); ctx.arc(cx, cy - 0.06, 0.14, Math.PI * 0.95, Math.PI * 2.05); ctx.fill();
        // 가끔 응원 팔/깃발
        if (rnd() < 0.24) {
          ctx.strokeStyle = skin; ctx.lineWidth = 0.075; ctx.lineCap = 'round';
          ctx.beginPath(); ctx.moveTo(cx + (left ? 0.15 : -0.15), cy + 0.1); ctx.lineTo(cx + (left ? 0.32 : -0.32), cy - 0.22); ctx.stroke();
          if (rnd() < 0.6) {
            poly([[cx + (left ? 0.32 : -0.32), cy - 0.22], [cx + (left ? 0.32 : -0.32) + (left ? 0.34 : -0.34), cy - 0.3], [cx + (left ? 0.32 : -0.32) + (left ? 0.3 : -0.3), cy - 0.12]]);
            ctx.fillStyle = rnd() < 0.5 ? TC[team] : '#fde047'; ctx.fill(); strokeInk(0.03);
          }
        }
      }
    }
    // 차양막 (뒤쪽 가장자리, 팀 컬러 줄무늬 + 스캘럽)
    const ax0 = left ? x0 - 0.25 : x1 - 1.35, ax1 = ax0 + 1.6;
    rrInk(ax0, y0 - 0.15, ax1 - ax0, h + 0.3, 0.2, '#3a2a1c', 0.07);
    for (let yy = y0 - 0.1; yy < y1 + 0.1; yy += 0.56) {
      const c = (Math.round((yy - y0) / 0.56) % 2 === 0) ? '#f8f1e0' : TC[team];
      rr(ax0 + 0.06, yy, ax1 - ax0 - 0.12, 0.54, 0.1); ctx.fillStyle = c; ctx.fill();
    }
    // 차양 하이라이트/그림자
    ctx.fillStyle = 'rgba(255,255,255,0.25)'; ctx.fillRect(ax0 + 0.12, y0 + 0.02, 0.16, h - 0.02);
    ctx.fillStyle = 'rgba(0,0,0,0.22)'; ctx.fillRect(ax1 - 0.3, y0 + 0.02, 0.22, h - 0.02);
    // 스캘럽 가장자리 (안쪽 = 아레나 쪽)
    const edgeX = left ? ax1 : ax0;
    for (let yy = y0; yy <= y1; yy += 0.64) {
      ctx.beginPath(); ctx.arc(edgeX, yy, 0.32, left ? -Math.PI / 2 : Math.PI / 2, left ? Math.PI / 2 : Math.PI * 1.5);
      ctx.fillStyle = '#f8f1e0'; ctx.fill(); strokeInk(0.05);
    }
    // 차양 기둥
    for (const py of [y0, (y0 + y1) / 2, y1]) {
      rrInk(ax0 + (left ? -0.16 : ax1 - ax0 - 0.06), py - 0.22, 0.22, 0.44, 0.08, '#6b4526', 0.05);
    }
    ctx.restore();
  }

  /* ---------------- 아레나 외곽 석조 담장 (바깥 테두리) ---------------- */
  function drawArenaParapet() {
    const th = 0.62;
    // 좌/우 세로 담장 (강 구간은 비움)
    const segs = [[-1.2, C.RIVER_Y - C.RIVER_HALF], [C.RIVER_Y + C.RIVER_HALF, C.H + 1.2]];
    for (const [ya, yb] of segs) {
      // 왼쪽
      ctx.fillStyle = 'rgba(5,16,10,0.4)'; ctx.fillRect(-th, ya + 0.18, th + 0.26, yb - ya);
      ctx.fillStyle = lg(-th, 0, 0, 0, [[0, '#c9bfac'], [0.4, '#a79d8b'], [1, '#7a7162']]);
      ctx.fillRect(-th, ya, th, yb - ya);
      // 오른쪽
      ctx.fillStyle = 'rgba(5,16,10,0.4)'; ctx.fillRect(C.W + 0.12, ya + 0.18, th + 0.26, yb - ya);
      ctx.fillStyle = lg(C.W, 0, C.W + th, 0, [[0, '#847b6b'], [0.6, '#a79d8b'], [1, '#c9bfac']]);
      ctx.fillRect(C.W, ya, th, yb - ya);
      // 돌 줄눈
      for (let side = -1; side <= 1; side += 2) {
        const x0 = side < 0 ? -th : C.W, w0 = th;
        let row = 0;
        for (let y = ya; y < yb; y += 0.55, row++) {
          ctx.strokeStyle = 'rgba(45,34,22,0.32)'; ctx.lineWidth = 0.045;
          ctx.beginPath(); ctx.moveTo(x0 + 0.03, y); ctx.lineTo(x0 + w0 - 0.03, y); ctx.stroke();
          const off = (row % 2) * 0.2;
          for (let xx = x0 + 0.28 + off; xx < x0 + w0 - 0.05; xx += 0.4) {
            ctx.beginPath(); ctx.moveTo(xx, y + 0.02); ctx.lineTo(xx, y + 0.53); ctx.stroke();
          }
        }
        // 흉벽 톱니 (바깥쪽)
        for (let y = ya + 0.1; y < yb - 0.3; y += 1.1) {
          const mx = side < 0 ? -th - 0.2 : C.W + th - 0.2;
          rrInk(mx, y, 0.4, 0.62, 0.06, '#b5ab98', 0.05);
          ctx.fillStyle = 'rgba(255,248,232,0.32)'; ctx.fillRect(mx + 0.05, y + 0.05, 0.3, 0.07);
        }
      }
    }
    // 팀 컬러 배너 (담장 안쪽 면에 매다는 천)
    function banner(x, y, team, w, h, flip) {
      ctx.save();
      rrInk(x, y, w, h, 0.08, lg(x, 0, x + w, 0, [[0, hexShade(TC[team], 35)], [0.5, TC[team]], [1, TCD[team]]]), 0.05);
      // 꼬리 (제비꼬리)
      poly([[x, y + h - 0.02], [x + w / 2, y + h + 0.22], [x + w, y + h - 0.02], [x + w, y + h - 0.22], [x + w / 2, y + h], [x, y + h - 0.22]]);
      ctx.fillStyle = TCD[team]; ctx.fill(); strokeInk(0.045);
      // 금색 엠블럼 (왕관)
      drawCrown(x + w / 2, y + h * 0.42, w * 0.28, '#ffd75e', '#8a4b0c');
      ctx.fillStyle = 'rgba(255,255,255,0.25)'; ctx.fillRect(x + 0.06, y + 0.08, 0.08, h - 0.18);
      ctx.restore();
    }
    // 강 구간 양옆 석조 교각 (물문)
    for (const [ya, yb] of [[C.RIVER_Y - C.RIVER_HALF - 0.5, C.RIVER_Y - C.RIVER_HALF], [C.RIVER_Y + C.RIVER_HALF, C.RIVER_Y + C.RIVER_HALF + 0.5]]) {
      rrInk(-th - 0.18, ya, th + 0.36, yb - ya, 0.07, lg(-th, 0, 0.1, 0, [[0, '#d6ccb8'], [1, '#8f8676']]), 0.06);
      rrInk(C.W - 0.18, ya, th + 0.36, yb - ya, 0.07, lg(C.W - 0.18, 0, C.W + th, 0, [[0, '#8f8676'], [1, '#d6ccb8']]), 0.06);
    }
    for (const bx of [5.6, 12.0]) { /* placeholder no-op */ }
    const bw = [7.6, 10.4];
    banner(-th - 0.36, bw[0], 0, 0.52, 0.86);
    banner(-th - 0.36, bw[1], 0, 0.52, 0.86);
    banner(C.W + 0.02, 20.4, 1, 0.52, 0.86);
    banner(C.W + 0.02, 23.2, 1, 0.52, 0.86);
    // 상/하단 담장 (화면 밖이지만 4px 여백에도 보이게)
    for (const [yy, side] of [[-th, 1], [C.H, -1]]) {
      ctx.fillStyle = side > 0 ? lg(0, -th, 0, 0, [[0, '#c9bfac'], [1, '#8b8272']]) : lg(0, C.H, 0, C.H + th, [[0, '#8b8272'], [1, '#c9bfac']]);
      ctx.fillRect(-th, yy, C.W + th * 2, th);
      for (let x = -th; x < C.W + th; x += 0.9) {
        rrInk(x, yy + (side > 0 ? -0.16 : th - 0.1), 0.5, 0.26, 0.05, '#b5ab98', 0.05);
      }
    }
  }

  /* ---------------- 아레나 잔디 + 길 + 디테일 ---------------- */
  function drawArenaField() {
    const rnd = mulberry32(13579);
    ctx.save();
    ctx.beginPath(); ctx.rect(0, 0, C.W, C.H); ctx.clip();
    // 기본 잔디
    ctx.fillStyle = '#5aa846'; ctx.fillRect(0, 0, C.W, C.H);
    // 2x2 체크 타일 (자연스러운 톤)
    for (let ty = 0; ty < C.H; ty += 2) {
      for (let tx = 0; tx < C.W; tx += 2) {
        if (((tx / 2 + ty / 2) % 2) === 0) { ctx.fillStyle = 'rgba(255,255,190,0.055)'; ctx.fillRect(tx, ty, 2, 2); }
        else { ctx.fillStyle = 'rgba(10,60,20,0.06)'; ctx.fillRect(tx, ty, 2, 2); }
      }
    }
    // 깎은 잔디 결 (대각 줄무늬, 은은하게)
    ctx.save();
    ctx.globalAlpha = 0.05;
    for (let i = -C.H; i < C.W + C.H; i += 1.1) {
      ctx.strokeStyle = (Math.round(i / 1.1) % 2 === 0) ? '#ffffff' : '#0a3a12';
      ctx.lineWidth = 0.55;
      ctx.beginPath(); ctx.moveTo(i, 0); ctx.lineTo(i + C.H, C.H); ctx.stroke();
    }
    ctx.restore();
    // 큰 얼룩 (잔디 색 변화)
    for (let i = 0; i < 10; i++) {
      const px = rnd() * C.W, py = rnd() * C.H, pr = 2 + rnd() * 3;
      const g = ctx.createRadialGradient(px, py, 0.1, px, py, pr);
      const light = rnd() < 0.5;
      g.addColorStop(0, light ? 'rgba(180,230,120,0.10)' : 'rgba(20,80,30,0.10)');
      g.addColorStop(1, 'rgba(0,0,0,0)');
      ctx.fillStyle = g; ctx.fillRect(px - pr, py - pr, pr * 2, pr * 2);
    }
    // 잔디결 노이즈 (작은 풀잎 틱)
    for (let i = 0; i < 1700; i++) {
      const x = rnd() * C.W, y = rnd() * C.H;
      if (Math.abs(y - C.RIVER_Y) < C.RIVER_HALF + 0.15) continue;
      const len = 0.09 + rnd() * 0.13;
      const light = rnd() < 0.45;
      ctx.strokeStyle = light ? 'rgba(150,215,105,0.55)' : 'rgba(35,105,45,0.5)';
      ctx.lineWidth = 0.035 + rnd() * 0.02; ctx.lineCap = 'round';
      ctx.beginPath(); ctx.moveTo(x, y); ctx.lineTo(x + (rnd() - 0.5) * 0.1, y - len); ctx.stroke();
    }
    // 풀숲 포기 (3잎)
    for (let i = 0; i < 130; i++) {
      const x = rnd() * C.W, y = rnd() * C.H, s = 0.55 + rnd() * 0.6;
      if (Math.abs(y - C.RIVER_Y) < C.RIVER_HALF + 0.35) continue;
      if (Math.abs(x - 4.5) < 0.95 || Math.abs(x - 13.5) < 0.95) continue;
      ctx.strokeStyle = 'rgba(42,115,48,0.85)'; ctx.lineWidth = 0.055; ctx.lineCap = 'round';
      ctx.beginPath();
      ctx.moveTo(x, y); ctx.lineTo(x - 0.13 * s, y - 0.28 * s);
      ctx.moveTo(x, y); ctx.lineTo(x, y - 0.36 * s);
      ctx.moveTo(x, y); ctx.lineTo(x + 0.13 * s, y - 0.26 * s);
      ctx.stroke();
      ctx.strokeStyle = 'rgba(160,225,110,0.7)'; ctx.lineWidth = 0.03;
      ctx.beginPath(); ctx.moveTo(x, y); ctx.lineTo(x - 0.02, y - 0.3 * s); ctx.stroke();
    }
    // 들꽃 (흰/노랑/분홍)
    for (let i = 0; i < 90; i++) {
      const x = 0.3 + rnd() * (C.W - 0.6), y = 0.3 + rnd() * (C.H - 0.6);
      if (Math.abs(y - C.RIVER_Y) < C.RIVER_HALF + 0.35) continue;
      if (Math.abs(x - 4.5) < 0.9 || Math.abs(x - 13.5) < 0.9) continue;
      const cols = ['#ffffff', '#fff3a8', '#ffd1dc', '#d8b4fe'];
      ctx.fillStyle = cols[Math.floor(rnd() * cols.length)];
      for (let p = 0; p < 4; p++) { const a = (p / 4) * TAU; circ(x + Math.cos(a) * 0.055, y + Math.sin(a) * 0.055, 0.045); ctx.fill(); }
      ctx.fillStyle = '#facc15'; circ(x, y, 0.04); ctx.fill();
    }
    // 돌멩이
    for (let i = 0; i < 46; i++) {
      const x = rnd() * C.W, y = rnd() * C.H;
      if (Math.abs(y - C.RIVER_Y) < C.RIVER_HALF + 0.3) continue;
      const s = 0.09 + rnd() * 0.1;
      ellInk(x, y, s, s * 0.68, '#a8a59a', 0.03);
      ctx.fillStyle = 'rgba(255,255,255,0.45)'; ell(x - s * 0.2, y - s * 0.2, s * 0.45, s * 0.25); ctx.fill();
    }
    // ---- 돌길 (다리 진입로 → 프린세스 타워 → 킹 타워) ----
    for (let half = 0; half < 2; half++) {
      const my = (y) => (half === 0 ? y : C.H - y);
      for (const lx of [4.5, 13.5]) drawCobblePath(lx, my(17.9), lx, my(29.4), 1.5, rnd);
      drawCobblePath(4.5, my(29.4), 9.0, my(29.4), 1.5, rnd);
      drawCobblePath(9.0, my(29.4), 13.5, my(29.4), 1.5, rnd);
      // 프린세스 타워 앞마당 살짝 넓힘
      drawCobblePatch(4.5, my(23.5), 1.45, 1.2, rnd);
      drawCobblePatch(13.5, my(23.5), 1.45, 1.2, rnd);
      drawCobblePatch(9.0, my(28.2), 1.9, 1.35, rnd);
    }
    ctx.restore();
  }
  function drawCobblePath(x0, y0, x1, y1, w, rnd) {
    ctx.save();
    ctx.lineCap = 'round';
    // 흙 가장자리 + 그림자
    ctx.strokeStyle = 'rgba(25,60,25,0.45)'; ctx.lineWidth = w + 0.34;
    ctx.beginPath(); ctx.moveTo(x0, y0); ctx.lineTo(x1, y1); ctx.stroke();
    ctx.strokeStyle = '#b08b52'; ctx.lineWidth = w;
    ctx.beginPath(); ctx.moveTo(x0, y0); ctx.lineTo(x1, y1); ctx.stroke();
    ctx.strokeStyle = '#cba66a'; ctx.lineWidth = w - 0.34;
    ctx.beginPath(); ctx.moveTo(x0, y0); ctx.lineTo(x1, y1); ctx.stroke();
    // 자갈 타일
    const len = Math.hypot(x1 - x0, y1 - y0);
    const nx = (x1 - x0) / (len || 1), ny = (y1 - y0) / (len || 1);
    const px = -ny, py = nx;
    for (let d = 0.2; d < len; d += 0.42) {
      for (let o = -w / 2 + 0.24; o <= w / 2 - 0.2; o += 0.42) {
        const jx = (rnd() - 0.5) * 0.14, jy = (rnd() - 0.5) * 0.14;
        const cx = x0 + nx * d + px * (o + (rnd() - 0.5) * 0.08) + jx;
        const cy = y0 + ny * d + py * o + jy;
        const ss = 0.13 + rnd() * 0.07;
        ellInk(cx, cy, ss, ss * (0.62 + rnd() * 0.2), ['#ddc592', '#d3b983', '#e6d2a4'][Math.floor(rnd() * 3)], 0.028, 'rgba(80,58,28,0.55)');
        ctx.fillStyle = 'rgba(255,250,230,0.35)'; ell(cx - ss * 0.2, cy - ss * 0.2, ss * 0.4, ss * 0.2); ctx.fill();
      }
    }
    ctx.restore();
  }
  function drawCobblePatch(x, y, rx, ry, rnd) {
    ctx.save();
    ellInk(x, y, rx, ry, '#c39f65', 0.06, 'rgba(25,60,25,0.55)');
    ell(x, y, rx - 0.16, ry - 0.14); ctx.fillStyle = '#d1af75'; ctx.fill();
    for (let i = 0; i < 26; i++) {
      const a = rnd() * TAU, d = Math.sqrt(rnd()) * 0.86;
      const cx = x + Math.cos(a) * (rx - 0.22) * d, cy = y + Math.sin(a) * (ry - 0.2) * d;
      const ss = 0.12 + rnd() * 0.06;
      ellInk(cx, cy, ss, ss * 0.68, ['#ddc592', '#d3b983', '#e6d2a4'][Math.floor(rnd() * 3)], 0.026, 'rgba(80,58,28,0.5)');
    }
    ctx.restore();
  }

  /* ---------------- 아레나 밖 잔디/석조 광장 ---------------- */
  function drawCourtyard() {
    const rnd = mulberry32(24680);
    // 성벽 안쪽 잔디 (담장~외성벽 사이) — 기본
    ctx.fillStyle = '#3a7c3a';
    ctx.fillRect(-9.4, -6, 37.4, 44);
    // 잔디 결 (외곽)
    for (let i = 0; i < 900; i++) {
      const x = -9 + rnd() * 36, y = -4 + rnd() * 40;
      if (x > -2.4 && x < 20.4 && y > -2.4 && y < 34.4) continue;
      if (Math.abs(y - C.RIVER_Y) < 2.0) continue;
      ctx.strokeStyle = rnd() < 0.5 ? 'rgba(120,190,95,0.4)' : 'rgba(20,70,35,0.45)';
      ctx.lineWidth = 0.05; ctx.lineCap = 'round';
      ctx.beginPath(); ctx.moveTo(x, y); ctx.lineTo(x + (rnd() - 0.5) * 0.12, y - 0.16 - rnd() * 0.12); ctx.stroke();
    }
    // 큰 나무 그림자 얼룩
    for (let i = 0; i < 6; i++) {
      const x = (rnd() < 0.5 ? -8 + rnd() * 2 : 23 + rnd() * 2), y = rnd() * 32;
      if (Math.abs(y - 16) < 3) continue;
      ctx.fillStyle = 'rgba(10,40,18,0.16)'; ell(x, y, 2.4, 1.8); ctx.fill();
    }
    // 아레나 둘레 석조 광장 (담장 바깥 ~ 2.4 타일)
    const pad = 2.35;
    rrInk(-pad, -pad, C.W + pad * 2, C.H + pad * 2, 0.5, lg(-pad, -pad, C.W + pad, C.H + pad, [[0, '#b3a48b'], [0.5, '#9c8e77'], [1, '#7f7360']]), 0.08);
    // 돌 타일 격자
    ctx.save();
    rr(-pad, -pad, C.W + pad * 2, C.H + pad * 2, 0.5); ctx.clip();
    for (let x = -pad; x < C.W + pad; x += 0.95) {
      ctx.strokeStyle = 'rgba(60,46,30,0.28)'; ctx.lineWidth = 0.045;
      ctx.beginPath(); ctx.moveTo(x, -pad); ctx.lineTo(x, C.H + pad); ctx.stroke();
      ctx.strokeStyle = 'rgba(255,246,230,0.16)'; ctx.lineWidth = 0.03;
      ctx.beginPath(); ctx.moveTo(x + 0.06, -pad); ctx.lineTo(x + 0.06, C.H + pad); ctx.stroke();
    }
    const tileRow = 0.95, rnd2 = mulberry32(1122);
    let rowi = 0;
    for (let y = -pad; y < C.H + pad; y += tileRow, rowi++) {
      ctx.strokeStyle = 'rgba(60,46,30,0.26)'; ctx.lineWidth = 0.045;
      ctx.beginPath(); ctx.moveTo(-pad, y); ctx.lineTo(C.W + pad, y); ctx.stroke();
      // 일부 타일에 색 변화
      for (let x = -pad + (rowi % 2) * 0.47; x < C.W + pad; x += 0.95) {
        if (rnd2() < 0.32) { ctx.fillStyle = rnd2() < 0.5 ? 'rgba(255,240,210,0.10)' : 'rgba(30,20,10,0.10)'; ctx.fillRect(x, y, 0.95, tileRow); }
      }
    }
    ctx.restore();
    // 이끼/풀 틈새
    for (let i = 0; i < 60; i++) {
      const side = rnd2() < 0.5; const x = side ? -pad + rnd2() * 2.2 : C.W + 0.15 + rnd2() * 2.2; const y = -pad + rnd2() * (C.H + pad * 2);
      if (Math.abs(y - C.RIVER_Y) < 1.4) continue;
      ctx.fillStyle = 'rgba(70,130,55,0.45)'; ell(x, y, 0.14 + rnd2() * 0.2, 0.08 + rnd2() * 0.1); ctx.fill();
    }
    // 문장 타일 장식 (중앙로 입구)
    for (const [x, y] of [[-1.3, 16], [19.3, 16]]) {
      ellInk(x, y, 0.55, 0.4, '#8a7d66', 0.05);
    }
  }

  /* ---------------- 강 절벽 + 물 (정적) ---------------- */
  const RIVER_EXT_X0 = -70, RIVER_EXT_X1 = 90;
  function riverSegments() {
    const xs = [Math.max(vis.x0, RIVER_EXT_X0)];
    const out = [];
    const brs = C.BRIDGES.slice().sort((a, b) => a - b);
    const xe = Math.min(vis.x1, RIVER_EXT_X1);
    let cur = Math.max(vis.x0, RIVER_EXT_X0);
    for (const b of brs) {
      const b0 = b - C.BRIDGE_W / 2 - 0.02, b1 = b + C.BRIDGE_W / 2 + 0.02;
      if (b1 <= cur) continue;
      if (b0 > cur) out.push([cur, Math.min(b0, xe)]);
      cur = Math.max(cur, b1);
    }
    if (cur < xe) out.push([cur, xe]);
    return out.filter((s) => s[1] > s[0]);
  }
  function drawRiverBase() {
    const R = C.RIVER_Y, RH = C.RIVER_HALF;
    const x0 = Math.max(vis.x0 - 0.5, RIVER_EXT_X0), x1 = Math.min(vis.x1 + 0.5, RIVER_EXT_X1);
    ctx.save();
    // 물길 절개(땅 → 물 그늘)
    ctx.fillStyle = '#173a2a'; ctx.fillRect(x0, R - RH - 0.55, x1 - x0, RH * 2 + 1.1);
    // 물 기본 그라데이션 (깊이감)
    const g = lg(0, R - RH, 0, R + RH, [[0, '#1b4f86'], [0.18, '#2f7fc4'], [0.5, '#59afe8'], [0.78, '#2e80c9'], [1, '#173f6b']]);
    ctx.fillStyle = g; ctx.fillRect(x0, R - RH, x1 - x0, RH * 2);
    // 수면 아래 깊이 그늘 (양쪽 가장자리)
    const sg1 = lg(0, R - RH, 0, R - RH + 0.5, [[0, 'rgba(4,20,40,0.65)'], [1, 'rgba(4,20,40,0)']]);
    ctx.fillStyle = sg1; ctx.fillRect(x0, R - RH, x1 - x0, 0.5);
    const sg2 = lg(0, R + RH - 0.5, 0, R + RH, [[0, 'rgba(4,20,40,0)'], [1, 'rgba(4,20,40,0.6)']]);
    ctx.fillStyle = sg2; ctx.fillRect(x0, R + RH - 0.5, x1 - x0, 0.5);
    // 물속 반사 하이라이트 밴드
    ctx.fillStyle = 'rgba(190,235,255,0.16)'; ctx.fillRect(x0, R - 0.28, x1 - x0, 0.5);
    ctx.fillStyle = 'rgba(255,255,255,0.10)'; ctx.fillRect(x0, R - 0.06, x1 - x0, 0.12);

    // --- 북쪽 절벽 (물 위쪽 둑: 돌벽이 물로 내려앉음) ---
    const rb = mulberry32(31415);
    for (let x = Math.floor(x0); x < x1; x += 0.52) {
      const w = 0.52 + rb() * 0.2, h = 0.32 + rb() * 0.22;
      const col = ['#9a9283', '#867e6f', '#b0a796', '#77705f'][Math.floor(rb() * 4)];
      rrInk(x, R - RH - 0.08, w, h, 0.08, col, 0.045);
      ctx.fillStyle = 'rgba(255,250,235,0.35)'; ctx.fillRect(x + 0.06, R - RH - 0.02, w - 0.14, 0.06);
      ctx.fillStyle = 'rgba(10,20,15,0.35)'; ctx.fillRect(x + 0.05, R - RH - 0.08 + h - 0.08, w - 0.12, 0.07);
      // 이끼
      if (rb() < 0.5) { ctx.fillStyle = 'rgba(96,160,70,0.85)'; ell(x + w * rb(), R - RH - 0.12, 0.14 + rb() * 0.1, 0.06); ctx.fill(); }
    }
    // --- 남쪽 절벽 (물 아래쪽 둑: 위에서 내려다보는 돌 테두리) ---
    for (let x = Math.floor(x0); x < x1; x += 0.56) {
      const w = 0.56 + rb() * 0.2, h = 0.28 + rb() * 0.16;
      const col = ['#a39b8b', '#8e8677', '#b6ad9c', '#7e7767'][Math.floor(rb() * 4)];
      rrInk(x, R + RH - 0.12, w, h, 0.08, col, 0.045);
      ctx.fillStyle = 'rgba(255,250,235,0.4)'; ctx.fillRect(x + 0.06, R + RH - 0.06, w - 0.14, 0.06);
    }
    // --- 절벽 그림자(물속으로 드리움) ---
    for (const [seg0, seg1] of riverSegments()) {
      const g2 = lg(0, R - RH, 0, R - RH + 0.34, [[0, 'rgba(2,14,30,0.56)'], [1, 'rgba(2,14,30,0)']]);
      ctx.fillStyle = g2; ctx.fillRect(seg0, R - RH, seg1 - seg0, 0.34);
      const g3 = lg(0, R + RH - 0.34, 0, R + RH, [[0, 'rgba(2,14,30,0)'], [1, 'rgba(2,14,30,0.5)']]);
      ctx.fillStyle = g3; ctx.fillRect(seg0, R + RH - 0.34, seg1 - seg0, 0.34);
    }
    // --- 갈대/수초 (성벽 바깥쪽 물가) ---
    for (let i = 0; i < 46; i++) {
      const side = rb() < 0.5;
      let x = -9 + rb() * 37;
      if (x > -0.8 && x < 18.8) continue;
      if (C.BRIDGES.some((b) => Math.abs(x - b) < 1.6)) continue;
      const y = side ? R - RH - 0.05 : R + RH + 0.05;
      ctx.strokeStyle = '#3f7a3a'; ctx.lineWidth = 0.055; ctx.lineCap = 'round';
      for (let k = -1; k <= 1; k++) { ctx.beginPath(); ctx.moveTo(x + k * 0.06, y); ctx.lineTo(x + k * 0.16 + (rb() - 0.5) * 0.1, y - 0.42 - rb() * 0.16); ctx.stroke(); }
      if (rb() < 0.5) { rrInk(x + 0.1, y - 0.56, 0.09, 0.24, 0.045, '#7a4a26', 0.03); }
    }
    // --- 다리 아래 수면 그림자 ---
    for (const bx of C.BRIDGES) {
      const w = C.BRIDGE_W;
      ctx.fillStyle = 'rgba(2,12,26,0.5)';
      rr(bx - w / 2 - 0.02, R - RH - 0.1, w + 0.3, RH * 2 + 0.35, 0.2); ctx.fill();
      ctx.fillStyle = 'rgba(2,12,26,0.35)';
      ell(bx + 0.28, R + RH + 0.35, w * 0.62, 0.42); ctx.fill();
    }
    // --- 물이 흘러나가는 물문 그림자 (성벽 교각 아래) ---
    for (const wx of [-0.62, C.W]) {
      const gg = lg(wx, 0, wx + 0.62, 0, [[0, 'rgba(2,10,22,0.6)'], [1, 'rgba(2,10,22,0.05)']]);
      ctx.fillStyle = gg; ctx.fillRect(wx, R - RH, 0.62, RH * 2);
    }
    ctx.restore();
  }

  /* ---------------- 통나무 다리 ---------------- */
  function drawBridges() {
    for (const bx of C.BRIDGES) {
      const w = C.BRIDGE_W, y0 = C.RIVER_Y - C.RIVER_HALF - 1.5, y1 = C.RIVER_Y + C.RIVER_HALF + 1.5;
      const x0 = bx - w / 2, x1 = bx + w / 2, len = y1 - y0;
      ctx.save();
      // 받침 돌 (양 끝 모서리)
      for (const py of [y0 + 0.12, y1 - 0.56]) {
        for (const sx of [x0 - 0.16, x1 - 0.28]) {
          rrInk(sx, py, 0.44, 0.5, 0.09, lg(sx, 0, sx + 0.44, 0, [[0, '#c0b6a3'], [1, '#8a8171']]), 0.055);
          ctx.fillStyle = 'rgba(255,248,230,0.3)'; ctx.fillRect(sx + 0.05, py + 0.05, 0.34, 0.07);
        }
      }
      // 다리 바닥 그림자 (살짝 아래)
      ctx.fillStyle = 'rgba(0,0,0,0.28)'; rr(x0 + 0.1, y0 + 0.16, w, len, 0.14); ctx.fill();
      // 판자 (가로 줄무늬, 판자별 색 변화 + 나무결)
      ctx.save();
      rr(x0, y0, w, len, 0.14); ctx.clip();
      const rb = mulberry32(Math.floor(bx * 100));
      let i = 0;
      for (let y = y0; y < y1; y += 0.34, i++) {
        const cols = ['#b97f4c', '#a56b3c', '#c48b58', '#ad7241'];
        ctx.fillStyle = cols[i % 4];
        if (rb() < 0.35) ctx.fillStyle = ((i % 2) ? '#9b6236' : '#c99460');
        ctx.fillRect(x0, y, w, 0.34);
        // 나무결
        ctx.strokeStyle = 'rgba(70,40,18,0.28)'; ctx.lineWidth = 0.028;
        for (let k = 0; k < 3; k++) { const gy = y + 0.06 + rb() * 0.24; ctx.beginPath(); ctx.moveTo(x0 + 0.1 + rb() * 0.5, gy); ctx.lineTo(x0 + 1.2 + rb() * 0.9, gy + (rb() - 0.5) * 0.03); ctx.stroke(); }
        // 판자 이음
        ctx.fillStyle = 'rgba(45,24,10,0.6)'; ctx.fillRect(x0, y + 0.30, w, 0.045);
        ctx.fillStyle = 'rgba(255,230,190,0.22)'; ctx.fillRect(x0, y + 0.02, w, 0.035);
        // 못(리벳)
        ctx.fillStyle = '#3a3a42';
        circ(x0 + 0.26, y + 0.16, 0.04); ctx.fill(); circ(x1 - 0.26, y + 0.16, 0.04); ctx.fill();
        ctx.fillStyle = 'rgba(255,255,255,0.5)'; circ(x0 + 0.25, y + 0.145, 0.017); ctx.fill(); circ(x1 - 0.27, y + 0.145, 0.017); ctx.fill();
      }
      // 중앙 보강 철판 밴드
      for (const by of [C.RIVER_Y - 0.9, C.RIVER_Y + 0.62]) {
        ctx.fillStyle = '#4b5563'; ctx.fillRect(x0 + 0.02, by, w - 0.04, 0.15);
        ctx.fillStyle = 'rgba(255,255,255,0.25)'; ctx.fillRect(x0 + 0.06, by + 0.02, w - 0.12, 0.035);
        for (let rx = x0 + 0.22; rx < x1 - 0.1; rx += 0.32) { ctx.fillStyle = '#cbd5e1'; circ(rx, by + 0.075, 0.03); ctx.fill(); }
      }
      ctx.restore();
      rrInk(x0, y0, w, len, 0.14, null, 0.09);
      // 좌우 통나무 난간 빔
      for (const side of [-1, 1]) {
        const rx = bx + side * (w / 2 - 0.09);
        rrInk(rx - 0.15, y0 - 0.12, 0.3, len + 0.24, 0.15, lg(rx - 0.15, 0, rx + 0.15, 0, [[0, '#c28a57'], [0.45, '#9a6238'], [1, '#6b4224']]), 0.065);
        // 통나무 마디/결
        ctx.strokeStyle = 'rgba(60,32,14,0.5)'; ctx.lineWidth = 0.035;
        for (let k = y0 + 0.5; k < y1; k += 1.0) { ctx.beginPath(); ctx.moveTo(rx - 0.1, k); ctx.lineTo(rx + 0.1, k); ctx.stroke(); }
        // 양 끝 통나무 단면 (나이테)
        for (const ey of [y0 - 0.12, y1 + 0.12]) {
          circInk(rx, ey, 0.15, '#d7a36c', 0.06);
          ctx.strokeStyle = 'rgba(110,70,35,0.65)'; ctx.lineWidth = 0.03;
          circ(rx, ey, 0.09); ctx.stroke(); circ(rx, ey, 0.045); ctx.stroke();
        }
        // 난간 기둥 (4개) + 밧줄
        const postsY = [y0 + 0.35, C.RIVER_Y - 0.55, C.RIVER_Y + 0.55, y1 - 0.35];
        let prev = null;
        for (const py of postsY) {
          rrInk(rx - 0.14, py - 0.34, 0.28, 0.56, 0.09, lg(rx - 0.14, 0, rx + 0.14, 0, [[0, '#d69c64'], [1, '#8a5a34']]), 0.06);
          circInk(rx, py - 0.36, 0.13, '#8b93a3', 0.05);
          ctx.fillStyle = 'rgba(255,255,255,0.45)'; circ(rx - 0.04, py - 0.4, 0.04); ctx.fill();
          if (prev != null) {
            // 처지는 밧줄
            ctx.strokeStyle = INK; ctx.lineWidth = 0.11; ctx.lineCap = 'round';
            ctx.beginPath(); ctx.moveTo(rx, prev - 0.05); ctx.quadraticCurveTo(rx + side * 0.02, (prev + py) / 2 + 0.12, rx, py - 0.05); ctx.stroke();
            ctx.strokeStyle = '#e0bd7a'; ctx.lineWidth = 0.06;
            ctx.beginPath(); ctx.moveTo(rx, prev - 0.05); ctx.quadraticCurveTo(rx + side * 0.02, (prev + py) / 2 + 0.12, rx, py - 0.05); ctx.stroke();
            ctx.strokeStyle = 'rgba(255,255,255,0.4)'; ctx.lineWidth = 0.02;
            ctx.beginPath(); ctx.moveTo(rx - 0.015, prev - 0.06); ctx.quadraticCurveTo(rx + side * 0.02 - 0.015, (prev + py) / 2 + 0.1, rx - 0.015, py - 0.06); ctx.stroke();
          }
          prev = py;
        }
      }
      ctx.restore();
    }
  }

  /* ---------------- 정적 월드 빌드 ---------------- */
  function drawWorldStatic() {
    const x0 = vis.x0 - 2, x1 = vis.x1 + 2, y0 = vis.y0 - 2, y1 = vis.y1 + 2;
    // 1) 외곽 대지
    ctx.fillStyle = '#2c6633'; ctx.fillRect(x0, y0, x1 - x0, y1 - y0);
    // 외곽 숲 바닥 명암
    const grd = lg(x0, 0, x1, 0, [[0, 'rgba(8,28,18,0.65)'], [0.2, 'rgba(20,60,35,0.25)'], [0.5, 'rgba(30,80,45,0)'], [0.8, 'rgba(20,60,35,0.25)'], [1, 'rgba(8,28,18,0.65)']]);
    ctx.fillStyle = grd; ctx.fillRect(x0, y0, x1 - x0, y1 - y0);
    // 멀리 잔디 무늬
    const rr0 = mulberry32(555);
    for (let i = 0; i < 160; i++) {
      const x = x0 + rr0() * (x1 - x0), y = y0 + rr0() * (y1 - y0);
      ctx.fillStyle = rr0() < 0.5 ? 'rgba(90,160,80,0.16)' : 'rgba(10,40,25,0.22)';
      ell(x, y, 1 + rr0() * 3, 0.7 + rr0() * 1.8); ctx.fill();
    }
    // 2) 성 안뜰
    drawCourtyard();

    // 3) 외성벽 (좌/우, 강 구간 제외) + 탑들
    const R = C.RIVER_Y, RH = C.RIVER_HALF;
    for (const side of [-1, 1]) {
      const wx0 = side < 0 ? -8.95 : 25.15, wx1 = side < 0 ? -7.15 : 26.95;
      const segs = [[-8, R - RH - 0.02], [R + RH + 0.02, 40]];
      for (const [ya, yb] of segs) drawStoneWallV(wx0, wx1, ya, yb, { outerLeft: side < 0 });
      // 벽 탑 (원뿔 지붕)
      const towerYs = [1.5, 7.5, 12.2, 19.8, 24.5, 30.5];
      for (const ty of towerYs) {
        const roof = (side < 0 ? '#2f6fd6' : '#c63b3b');
        drawWallTower(side < 0 ? -8.05 : 26.05, ty, 0.86, roof, {});
      }
      // 물문 탑 (지붕 없이 흉벽)
      drawWallTower(side < 0 ? -8.05 : 26.05, 13.7, 0.92, null, {});
      drawWallTower(side < 0 ? -8.05 : 26.05, 18.3, 0.92, null, {});
      // 물문 석조 아치 (탑 사이)
      for (const yy of [R - RH - 0.42, R + RH - 0.1]) {
        rrInk(side < 0 ? wx0 - 0.12 : wx1 - 0.1, yy, 0.5, 0.52, 0.08, '#9a9080', 0.05);
      }
    }

    // 4) 관중석 (좌: 블루, 우: 레드)
    drawStand(true, 2.5, 13.3, 0);
    drawStand(true, 18.7, 29.5, 0);
    drawStand(false, 2.5, 13.3, 1);
    drawStand(false, 18.7, 29.5, 1);

    // 5) 강 + 교각 절벽 + 다리 아래 그림자 (아레나 위를 가로질러 흐름)
    drawRiverBase();

    // 6) 아레나 잔디 + 길
    drawArenaField();

    // 7) 아레나 석조 담장 (+ 물문 교각)
    drawArenaParapet();

    // 8) 다리
    drawBridges();

    // 9) 성안뜰 소품: 통나무 통, 상자, 기둥 화로대(정적 부분), 현수막
    const rp = mulberry32(8888);
    function barrel(x, y, s) {
      ctx.save();
      ctx.fillStyle = 'rgba(5,16,10,0.35)'; ell(x + 0.1 * s, y + 0.08 * s, 0.34 * s, 0.16 * s); ctx.fill();
      rrInk(x - 0.3 * s, y - 0.62 * s, 0.6 * s, 0.68 * s, 0.14 * s, lg(x - 0.3 * s, 0, x + 0.3 * s, 0, [[0, '#c68a54'], [0.5, '#9a6238'], [1, '#69411f']]), 0.055);
      ctx.fillStyle = '#4b5563'; rr(x - 0.31 * s, y - 0.52 * s, 0.62 * s, 0.1 * s, 0.03); ctx.fill(); rr(x - 0.31 * s, y - 0.14 * s, 0.62 * s, 0.1 * s, 0.03); ctx.fill();
      ellInk(x, y - 0.62 * s, 0.3 * s, 0.12 * s, '#b97f4c', 0.05);
      ctx.restore();
    }
    function crate(x, y, s) {
      ctx.save();
      ctx.fillStyle = 'rgba(5,16,10,0.35)'; ell(x + 0.1 * s, y + 0.06 * s, 0.4 * s, 0.17 * s); ctx.fill();
      rrInk(x - 0.34 * s, y - 0.66 * s, 0.68 * s, 0.68 * s, 0.07 * s, lg(x, y - 0.66 * s, x, y, [[0, '#d19a5f'], [1, '#8e5c34']]), 0.055);
      ctx.strokeStyle = 'rgba(70,40,18,0.6)'; ctx.lineWidth = 0.05 * s;
      ctx.beginPath(); ctx.moveTo(x - 0.34 * s, y - 0.66 * s); ctx.lineTo(x + 0.34 * s, y); ctx.moveTo(x + 0.34 * s, y - 0.66 * s); ctx.lineTo(x - 0.34 * s, y); ctx.stroke();
      ctx.restore();
    }
    for (const p of [[-1.7, 1.4], [-1.5, 1.9], [19.4, 30.4], [19.7, 30.7], [-1.75, 30.2], [19.5, 1.6], [-7.0, 1.6], [25.0, 30.3]]) barrel(p[0], p[1], 0.82 + rp() * 0.15);
    for (const p of [[-2.0, 0.5], [19.9, 0.8], [-2.05, 31.4], [19.95, 31.2], [-7.25, 30.8], [25.3, 1.2]]) crate(p[0], p[1], 0.78);

    // 10) 나무 (성벽 바깥 숲) — 매 y마다 정렬되어 있음
    for (const tr of TREES) drawTree(tr);
    // 성벽 앞 관목 (강가·코너)
    for (const [bx, by, bs] of [[-7.6, 15.2, 0.8], [-7.5, 17.1, 0.7], [25.5, 15.1, 0.75], [25.4, 17.2, 0.85], [-2.3, 13.5, 0.6], [20.3, 18.4, 0.65], [-3.2, 30.0, 0.55], [21.2, 2.2, 0.6]]) drawBush(bx, by, bs, Math.floor(bx * 31 + by * 17));

    // 11) 화로대 정적 부분 (기둥/화로 그릇) — 불꽃은 매 프레임
    for (const t of TORCHES) {
      const s = t.s;
      ctx.save();
      ctx.fillStyle = 'rgba(5,16,10,0.4)'; ell(t.x + 0.08 * s, t.y + 0.05 * s, 0.28 * s, 0.12 * s); ctx.fill();
      // 받침 + 기둥
      rrInk(t.x - 0.17 * s, t.y - 0.24 * s, 0.34 * s, 0.26 * s, 0.06 * s, '#3c3f4a', 0.05);
      rrInk(t.x - 0.07 * s, t.y - 0.98 * s, 0.14 * s, 0.78 * s, 0.05 * s, lg(t.x - 0.07 * s, 0, t.x + 0.07 * s, 0, [[0, '#7b8394'], [0.5, '#4b5162'], [1, '#2c303c']]), 0.05);
      // 화로 그릇
      poly([[t.x - 0.22 * s, t.y - 1.06 * s], [t.x + 0.22 * s, t.y - 1.06 * s], [t.x + 0.14 * s, t.y - 0.84 * s], [t.x - 0.14 * s, t.y - 0.84 * s]]);
      fillInk(lg(t.x - 0.22 * s, 0, t.x + 0.22 * s, 0, [[0, '#6b7280'], [0.5, '#3f4450'], [1, '#23262e']]), 0.05);
      ellInk(t.x, t.y - 1.06 * s, 0.22 * s, 0.07 * s, '#2a1a12', 0.045);
      rrInk(t.x - 0.24 * s, t.y - 1.1 * s, 0.48 * s, 0.08 * s, 0.04 * s, '#838b9c', 0.045);
      ctx.restore();
    }
    // 깃대 정적 부분
    for (const f of FLAGS) {
      ctx.save();
      ctx.fillStyle = 'rgba(5,16,10,0.3)'; ell(f.x + 0.06, f.y + 0.03, 0.2, 0.09); ctx.fill();
      rrInk(f.x - 0.055, f.y - f.h, 0.11, f.h, 0.05, lg(f.x - 0.055, 0, f.x + 0.055, 0, [[0, '#f0e2c0'], [0.5, '#c9b183'], [1, '#8a7550']]), 0.045);
      circInk(f.x, f.y - f.h - 0.06, 0.11, '#f6c453', 0.045);
      ctx.restore();
    }
  }

  /* ---------------- 정적 배경 캐시 빌드 ---------------- */
  let bgCanvas = null, bgKey = '';
  function buildBg() {
    const key = W + 'x' + H + '@' + dpr + '@' + view.s.toFixed(3) + '@' + view.ox.toFixed(1) + '@' + view.oy.toFixed(1);
    if (bgCanvas && bgKey === key) return;
    bgKey = key;
    calcVis();
    bgCanvas = document.createElement('canvas');
    bgCanvas.width = Math.round((W + BGPAD * 2) * dpr);
    bgCanvas.height = Math.round((H + BGPAD * 2) * dpr);
    const b = bgCanvas.getContext('2d');
    b.setTransform(dpr, 0, 0, dpr, 0, 0);
    b.translate(BGPAD + view.ox, BGPAD + view.oy);
    b.scale(view.s, view.s);
    const old = ctx; ctx = b;
    try { drawWorldStatic(); } catch (e) { if (window.console) console.warn('bg', e); }
    ctx = old;
  }

  /* ============================================================
     동적 환경 (물결·횃불·깃발·구름 그림자)
  ============================================================ */
  function drawRiverFx(time) {
    const R = C.RIVER_Y, RH = C.RIVER_HALF;
    for (const [sx0, sx1] of riverSegments()) {
      ctx.save();
      ctx.beginPath(); ctx.rect(sx0, R - RH, sx1 - sx0, RH * 2); ctx.clip();
      // 흐르는 물결 (두 겹)
      ctx.lineCap = 'round';
      for (let i = 0; i < 4; i++) {
        const yy = R - RH + 0.26 + i * 0.34;
        const amp = 0.09 + (i % 2) * 0.03, sp = 1.25 + i * 0.16, ph = i * 1.9;
        ctx.strokeStyle = 'rgba(235,250,255,' + (0.26 + 0.1 * Math.sin(time * 1.3 + i)) + ')';
        ctx.lineWidth = 0.075;
        ctx.beginPath();
        for (let x = Math.floor(sx0 * 2) / 2; x <= sx1 + 0.5; x += 0.5) {
          const y2 = yy + Math.sin(x * 0.85 + time * sp + ph) * amp + Math.sin(x * 1.9 - time * sp * 0.7 + i) * 0.03;
          if (x === Math.floor(sx0 * 2) / 2) ctx.moveTo(x, y2); else ctx.lineTo(x, y2);
        }
        ctx.stroke();
        // 어두운 물결 그림자
        ctx.strokeStyle = 'rgba(12,50,95,0.28)'; ctx.lineWidth = 0.06;
        ctx.beginPath();
        for (let x = Math.floor(sx0 * 2) / 2; x <= sx1 + 0.5; x += 0.5) {
          const y2 = yy + 0.11 + Math.sin(x * 0.85 + time * sp + ph - 0.7) * amp;
          if (x === Math.floor(sx0 * 2) / 2) ctx.moveTo(x, y2); else ctx.lineTo(x, y2);
        }
        ctx.stroke();
      }
      // 반짝임 (이동)
      ctx.fillStyle = 'rgba(255,255,255,0.75)';
      for (let i = 0; i < 16; i++) {
        const px = sx0 + ((i * 2.37 + time * (0.35 + (i % 4) * 0.1)) % Math.max(1, (sx1 - sx0)));
        const py = R - RH + 0.22 + ((i * 0.618) % 1) * (RH * 2 - 0.44);
        const a = Math.sin(time * 3.2 + i * 1.7);
        if (a > 0.35) { ctx.globalAlpha = a * 0.75; ell(px, py, 0.17, 0.045); ctx.fill(); }
      }
      ctx.globalAlpha = 1;
      // 가장자리 거품 (물가 따라 흐름)
      for (const edge of [-1, 1]) {
        const ey = R + edge * RH;
        for (let k = 0; k < 2; k++) {
          ctx.strokeStyle = 'rgba(255,255,255,' + (k === 0 ? 0.62 : 0.3) + ')';
          ctx.lineWidth = k === 0 ? 0.07 : 0.13;
          ctx.beginPath();
          for (let x = Math.floor(sx0 * 2) / 2; x <= sx1 + 0.5; x += 0.35) {
            const y2 = ey - edge * (0.075 + Math.sin(x * 1.7 + time * 2.4 + edge) * 0.035 + Math.sin(x * 3.7 - time * 1.7) * 0.02);
            if (x === Math.floor(sx0 * 2) / 2) ctx.moveTo(x, y2); else ctx.lineTo(x, y2);
          }
          ctx.stroke();
        }
        // 흰 거품 방울 (물가·교각 주변)
        ctx.fillStyle = 'rgba(255,255,255,0.7)';
        for (let i = 0; i < 10; i++) {
          const px = sx0 + ((i * 3.11 + time * 0.55) % Math.max(1, (sx1 - sx0)));
          const rr0 = 0.04 + 0.03 * Math.sin(time * 4 + i * 2.1);
          circ(px, ey - edge * 0.1, Math.abs(rr0) + 0.03); ctx.fill();
        }
      }
      ctx.restore();
    }
  }

  function drawEnvFx(time) {
    // 횃불 불꽃 + 빛무리
    const blush = vis.x0 - 2 < 0 && vis.x1 + 2 > 0;
    for (const t of TORCHES) {
      if (t.x < vis.x0 - 3 || t.x > vis.x1 + 3 || t.y < vis.y0 - 3 || t.y > vis.y1 + 3) continue;
      const s = t.s, fx = t.x, fy = t.y - 1.15 * s;
      const flick = 0.82 + 0.18 * Math.sin(time * 11 + t.ph) + 0.08 * Math.sin(time * 23 + t.ph * 2.3);
      // 빛무리
      const gl = ctx.createRadialGradient(fx, fy - 0.12 * s, 0.03, fx, fy - 0.12 * s, 1.5 * s);
      gl.addColorStop(0, 'rgba(255,210,110,0.42)'); gl.addColorStop(0.45, 'rgba(255,150,50,0.16)'); gl.addColorStop(1, 'rgba(255,120,30,0)');
      ctx.fillStyle = gl; circ(fx, fy - 0.12 * s, 1.5 * s); ctx.fill();
      // 불꽃 (바깥 주황 → 안쪽 노랑 → 심지 흰색)
      ctx.save();
      ctx.translate(fx, fy);
      ctx.scale(s * flick, s * (0.92 + (flick - 0.82) * 0.6));
      ctx.fillStyle = '#f97316';
      ctx.beginPath(); ctx.moveTo(0, 0.02); ctx.bezierCurveTo(-0.26, 0.02, -0.22, -0.22, -0.05, -0.36); ctx.bezierCurveTo(-0.02, -0.5, 0.1, -0.56, 0.04, -0.7); ctx.bezierCurveTo(0.26, -0.48, 0.24, -0.2, 0.14, -0.05); ctx.bezierCurveTo(0.1, 0.02, 0.05, 0.03, 0, 0.02); ctx.fill();
      ctx.fillStyle = '#fde047';
      ctx.beginPath(); ctx.moveTo(0.01, 0); ctx.bezierCurveTo(-0.16, 0, -0.13, -0.16, -0.02, -0.26); ctx.bezierCurveTo(0.02, -0.36, 0.08, -0.4, 0.05, -0.48); ctx.bezierCurveTo(0.15, -0.32, 0.13, -0.14, 0.07, -0.03); ctx.closePath(); ctx.fill();
      ctx.fillStyle = '#fffbeb';
      ctx.beginPath(); ctx.ellipse(0.01, -0.1, 0.05, 0.11, 0.1, 0, TAU); ctx.fill();
      ctx.restore();
      // 불티
      for (let i = 0; i < 2; i++) {
        const ph = (time * 1.6 + t.ph + i * 0.5) % 1;
        ctx.fillStyle = 'rgba(255,214,120,' + (1 - ph) * 0.85 + ')';
        circ(fx + Math.sin(time * 5 + i * 3 + t.ph) * 0.14 * s, fy - 0.3 * s - ph * 0.85 * s, 0.045 * s * (1 - ph * 0.5)); ctx.fill();
      }
    }
    // 깃발 펄럭임
    for (const f of FLAGS) {
      if (f.x < vis.x0 - 2 || f.x > vis.x1 + 2) continue;
      const x = f.x, y = f.y - f.h - 0.1, sz = f.sz;
      const dir = f.team === 0 ? 1 : -1; // 바람은 오른쪽으로
      ctx.save();
      ctx.translate(x, y);
      ctx.beginPath();
      const n = 4;
      for (let i = 0; i <= n; i++) {
        const u = i / n;
        const yy = -u * sz * 1.5;
        const xx = dir * dir; // always right
        ctx.lineTo(Math.sin(time * 4.2 + f.ph - u * 3.2) * 0.12 * sz * u + u * sz * 1.9, yy);
      }
      for (let i = n; i >= 0; i--) {
        const u = i / n;
        const yy = -u * sz * 1.1 + sz * 0.4;
        ctx.lineTo(Math.sin(time * 4.2 + f.ph - u * 3.2) * 0.12 * sz * u + u * sz * 1.9, yy);
      }
      ctx.closePath();
      const fg = lg(0, 0, sz * 1.9, 0, [[0, hexShade(TC[f.team], 25)], [0.6, TC[f.team]], [1, TCD[f.team]]]);
      ctx.fillStyle = fg; ctx.fill(); strokeInk(0.05);
      // 금색 띠
      ctx.fillStyle = '#f6c453';
      ctx.beginPath(); ctx.moveTo(0.03, -0.1); ctx.lineTo(sz * 0.55, -0.1 + Math.sin(time * 4.2 + f.ph - 0.4) * 0.03); ctx.lineTo(sz * 0.55, -0.02); ctx.lineTo(0.03, -0.02); ctx.closePath(); ctx.fill();
      ctx.restore();
    }
    // 구름 그림자 (아레나 위를 천천히 지나감)
    ctx.save();
    ctx.beginPath(); ctx.rect(0, 0, C.W, C.H); ctx.clip();
    for (let i = 0; i < 2; i++) {
      const span = C.W + 16;
      const cx = ((time * (2.2 + i * 0.5) + i * 17 + 4) % span) - 8;
      const cy = i === 0 ? 9 : 24;
      ctx.fillStyle = 'rgba(8,30,40,0.075)';
      ell(cx, cy, 5.4, 2.5); ctx.fill();
      ell(cx + 2.2, cy + 0.7, 3.4, 1.8); ctx.fill();
      ell(cx - 2.4, cy - 0.5, 3.0, 1.6); ctx.fill();
    }
    ctx.restore();
  }

  /* ============================================================
     배치 구역 / 커서
  ============================================================ */
  function drawZones(st, team, card, pointer) {
    if (!card || card.kind === 'spell') {
      if (pointer && card) drawSpellCursor(pointer.x, pointer.y, card, pointer.valid, team);
      return;
    }
    const homeTop = team === 0 ? C.RIVER_Y + 1.25 : 0;
    const homeH = team === 0 ? C.H - (C.RIVER_Y + 1.25) : C.RIVER_Y - 1.25;
    const open = [RY.Engine.laneOpen(st, team, 0), RY.Engine.laneOpen(st, team, 1)];
    ctx.save();
    // 불가 영역: 어둡게
    ctx.fillStyle = 'rgba(8,12,24,0.44)';
    ctx.fillRect(0, 0, C.W, C.H);
    // 가능 영역: 밝게
    ctx.save();
    ctx.beginPath();
    ctx.rect(0, homeTop, C.W, homeH);
    for (let lane = 0; lane < 2; lane++) {
      if (!open[lane]) continue;
      if (team === 0) ctx.rect(lane * 9, 5.4, 9, C.RIVER_Y - 1.25 - 5.4);
      else ctx.rect(lane * 9, C.RIVER_Y + 1.25, 9, C.H - 5.4 - (C.RIVER_Y + 1.25));
    }
    ctx.clip();
    ctx.fillStyle = 'rgba(255,255,255,0.10)';
    ctx.fillRect(-0.2, -0.2, C.W + 0.4, C.H + 0.4);
    ctx.restore();
    // 가능 영역 파란 반투명 + 경계선 (글로우)
    ctx.fillStyle = 'rgba(96,165,250,0.15)';
    ctx.fillRect(0, homeTop, C.W, homeH);
    for (let lane = 0; lane < 2; lane++) {
      if (!open[lane]) continue;
      if (team === 0) ctx.fillRect(lane * 9, 5.4, 9, C.RIVER_Y - 1.25 - 5.4);
      else ctx.fillRect(lane * 9, C.RIVER_Y + 1.25, 9, C.H - 5.4 - (C.RIVER_Y + 1.25));
    }
    const rcts = [[0.06, homeTop, C.W - 0.12, homeH]];
    for (let lane = 0; lane < 2; lane++) {
      if (!open[lane]) continue;
      if (team === 0) rcts.push([lane * 9 + 0.06, 5.4, 9 - 0.12, C.RIVER_Y - 1.25 - 5.4]);
      else rcts.push([lane * 9 + 0.06, C.RIVER_Y + 1.25, 9 - 0.12, C.H - 5.4 - (C.RIVER_Y + 1.25)]);
    }
    ctx.setLineDash([0.6, 0.38]);
    for (const [a, b, c, d] of rcts) {
      ctx.strokeStyle = 'rgba(56,130,246,0.55)'; ctx.lineWidth = 0.24; ctx.strokeRect(a, b, c, d);
      ctx.strokeStyle = 'rgba(219,234,254,0.95)'; ctx.lineWidth = 0.1; ctx.strokeRect(a, b, c, d);
    }
    ctx.setLineDash([]);
    ctx.restore();
    if (pointer) drawTroopCursor(st, team, card, pointer);
  }

  function drawTroopCursor(st, team, card, pointer) {
    const x = pointer.x, y = pointer.y;
    const ok = pointer.valid;
    ctx.save();
    const rad = Math.max(0.75, (card.spread || 0) + 0.55);
    const pulse = 0.5 + 0.5 * Math.sin(performance.now() / 160);
    ctx.fillStyle = ok ? 'rgba(255,255,255,' + (0.1 + pulse * 0.06) + ')' : 'rgba(239,68,68,0.18)';
    ell(x, y, rad, rad * 0.78); ctx.fill();
    ctx.lineWidth = 0.2; ctx.strokeStyle = ok ? 'rgba(56,130,246,0.55)' : 'rgba(248,113,113,0.5)';
    ell(x, y, rad, rad * 0.78); ctx.stroke();
    ctx.lineWidth = 0.1; ctx.strokeStyle = ok ? 'rgba(255,255,255,0.98)' : 'rgba(254,202,202,0.98)';
    ctx.setLineDash([0.5, 0.3]); ctx.lineDashOffset = -performance.now() / 90;
    ell(x, y, rad, rad * 0.78); ctx.stroke();
    ctx.setLineDash([]); ctx.lineDashOffset = 0;
    if (!ok) {
      ctx.strokeStyle = '#fca5a5'; ctx.lineWidth = 0.18; ctx.lineCap = 'round';
      ctx.beginPath(); ctx.moveTo(x - 0.45, y - 0.36); ctx.lineTo(x + 0.45, y + 0.36); ctx.moveTo(x + 0.45, y - 0.36); ctx.lineTo(x - 0.45, y + 0.36); ctx.stroke();
    } else {
      ctx.globalAlpha = 0.62;
      ctx.save(); ctx.translate(x, y);
      drawUnitBody(card, team, { deploy: 1, alpha: 0.62, time: performance.now() / 1000, scale: 0.95 });
      ctx.restore();
      ctx.globalAlpha = 1;
    }
    ctx.restore();
  }

  function drawSpellCursor(x, y, card, valid, team) {
    ctx.save();
    const pulse = 0.5 + 0.5 * Math.sin(performance.now() / 170);
    ctx.fillStyle = valid ? 'rgba(255,255,255,' + (0.08 + pulse * 0.06) + ')' : 'rgba(239,68,68,0.16)';
    circ(x, y, card.radius); ctx.fill();
    ctx.lineWidth = 0.22; ctx.strokeStyle = valid ? 'rgba(251,146,60,0.55)' : 'rgba(248,113,113,0.5)';
    circ(x, y, card.radius); ctx.stroke();
    ctx.lineWidth = 0.1; ctx.strokeStyle = valid ? 'rgba(255,255,255,0.95)' : 'rgba(254,202,202,0.95)';
    ctx.setLineDash([0.45, 0.3]); ctx.lineDashOffset = -performance.now() / 80;
    circ(x, y, card.radius); ctx.stroke();
    ctx.setLineDash([]); ctx.lineDashOffset = 0;
    ctx.lineWidth = 0.07; ctx.strokeStyle = 'rgba(255,255,255,0.8)';
    ctx.beginPath(); ctx.moveTo(x - 0.28, y); ctx.lineTo(x + 0.28, y); ctx.moveTo(x, y - 0.28); ctx.lineTo(x, y + 0.28); ctx.stroke();
    ctx.restore();
  }

  /* ============================================================
     타워 (3/4뷰 석조 성채)
  ============================================================ */
  const STONE = { hi: '#efe7d4', mid: '#c7bca6', lo: '#9a8f7a', dark: '#6d6453', deep: '#463f33' };

  function drawCrown(x, y, s, c1, c2) {
    ctx.save();
    ctx.translate(x, y);
    const body = lg(0, -s * 0.65, 0, s * 0.55, [[0, '#fff3a8'], [0.45, c1], [1, '#d99a1b']]);
    ctx.beginPath();
    ctx.moveTo(-s, s * 0.55);
    ctx.lineTo(-s * 1.06, -s * 0.38);
    ctx.lineTo(-s * 0.5, s * 0.04);
    ctx.lineTo(0, -s * 0.68);
    ctx.lineTo(s * 0.5, s * 0.04);
    ctx.lineTo(s * 1.06, -s * 0.38);
    ctx.lineTo(s, s * 0.55);
    ctx.closePath();
    fillInk(body, s * 0.13, c2);
    // 밴드
    rrInk(-s, s * 0.24, s * 2, s * 0.31, s * 0.1, lg(0, s * 0.24, 0, s * 0.55, [[0, c1], [1, '#c98a1b']]), s * 0.09, c2);
    // 보석
    circInk(-s * 0.5, s * 0.39, s * 0.11, '#ef4444', s * 0.05, c2);
    circInk(s * 0.5, s * 0.39, s * 0.11, '#3b82f6', s * 0.05, c2);
    circInk(0, s * 0.39, s * 0.12, '#22c55e', s * 0.05, c2);
    // 꼭대기 보석
    circInk(-s * 1.06, -s * 0.44, s * 0.12, '#fde047', s * 0.05, c2);
    circInk(0, -s * 0.74, s * 0.13, '#fde047', s * 0.05, c2);
    circInk(s * 1.06, -s * 0.44, s * 0.12, '#fde047', s * 0.05, c2);
    // 광택
    ctx.strokeStyle = 'rgba(255,255,255,0.65)'; ctx.lineWidth = s * 0.08; ctx.lineCap = 'round';
    ctx.beginPath(); ctx.moveTo(-s * 0.72, -s * 0.22); ctx.lineTo(-s * 0.3, s * 0.0); ctx.stroke();
    ctx.restore();
  }

  /* 클래시 로얄 스타일 둥근 체력바 */
  function drawHpBar(x, y, w, h, frac, team, big, num) {
    frac = Math.max(0, Math.min(1, frac));
    ctx.save();
    // 바깥 잉크 테두리
    ctx.fillStyle = 'rgba(18,12,8,0.9)';
    rr(x - 0.085, y - 0.085, w + 0.17, h + 0.17, (h + 0.17) / 2); ctx.fill();
    // 트랙
    ctx.fillStyle = '#2a2d38';
    rr(x, y, w, h, h * 0.46); ctx.fill();
    const g = ctx.createLinearGradient(0, y, 0, y + h);
    if (team === 0) { g.addColorStop(0, '#8fd8ff'); g.addColorStop(0.45, '#3b8ff6'); g.addColorStop(1, '#1a4fc4'); }
    else { g.addColorStop(0, '#ffb4a8'); g.addColorStop(0.45, '#f2544a'); g.addColorStop(1, '#b91c1c'); }
    if (frac > 0) {
      const fw = Math.max(h * 0.9, w * frac);
      ctx.fillStyle = g;
      rr(x, y, Math.min(w, fw), h, h * 0.46); ctx.fill();
      // 상단 광택
      ctx.fillStyle = 'rgba(255,255,255,0.42)';
      rr(x + 0.035, y + h * 0.12, Math.max(0.02, Math.min(w, fw) - 0.07), h * 0.26, h * 0.14); ctx.fill();
      // 하단 그늘
      ctx.fillStyle = 'rgba(0,0,20,0.22)';
      rr(x + 0.03, y + h * 0.72, Math.max(0.02, Math.min(w, fw) - 0.06), h * 0.2, h * 0.1); ctx.fill();
    }
    // 칸 구분 눈금 (큰 타워만)
    if (big && w > 1.5) {
      ctx.strokeStyle = 'rgba(20,12,8,0.35)'; ctx.lineWidth = 0.035;
      const n = Math.max(2, Math.round(w / 0.8));
      for (let i = 1; i < n; i++) { const xx = x + (w * i) / n; ctx.beginPath(); ctx.moveTo(xx, y + 0.03); ctx.lineTo(xx, y + h - 0.03); ctx.stroke(); }
    }
    // 테두리 하이라이트
    ctx.strokeStyle = 'rgba(255,255,255,0.25)'; ctx.lineWidth = 0.035;
    rr(x + 0.02, y + 0.02, w - 0.04, h - 0.04, h * 0.42); ctx.stroke();
    // 체력 숫자
    if (num != null) {
      ctx.font = '900 ' + (h * 0.94) + 'px Pretendard, sans-serif';
      ctx.textAlign = 'center'; ctx.textBaseline = 'middle';
      ctx.lineJoin = 'round'; ctx.lineWidth = h * 0.3; ctx.strokeStyle = 'rgba(20,12,6,0.92)';
      ctx.strokeText(String(num), x + w / 2, y + h * 0.54);
      ctx.fillStyle = '#ffffff';
      ctx.fillText(String(num), x + w / 2, y + h * 0.54);
    }
    ctx.restore();
  }

  /* --- 석조 벽면 --- */
  function keepWall(x, yTop, w, h, lit) {
    // 본체 (왼쪽 위 광원)
    rr(x - w / 2, yTop, w, h, 0.16);
    ctx.fillStyle = lg(x - w / 2, 0, x + w / 2, 0, [[0, lit || STONE.hi], [0.32, STONE.mid], [0.7, STONE.lo], [1, STONE.dark]]);
    ctx.fill();
    ctx.fillStyle = lg(0, yTop, 0, yTop + h, [[0, 'rgba(255,255,255,0.16)'], [0.2, 'rgba(255,255,255,0)'], [0.75, 'rgba(0,0,0,0)'], [1, 'rgba(20,12,4,0.35)']]);
    ctx.fill();
    // 벽돌 질감
    ctx.save();
    rr(x - w / 2, yTop, w, h, 0.16); ctx.clip();
    const rows = Math.max(3, Math.round(h / 0.3));
    const rh = h / rows;
    const rb = mulberry32(Math.round(x * 13 + yTop * 7 + w * 31));
    for (let r = 0; r < rows; r++) {
      const yy = yTop + r * rh;
      ctx.strokeStyle = 'rgba(52,38,22,0.30)'; ctx.lineWidth = 0.04;
      ctx.beginPath(); ctx.moveTo(x - w / 2, yy); ctx.lineTo(x + w / 2, yy); ctx.stroke();
      ctx.strokeStyle = 'rgba(255,248,232,0.22)'; ctx.lineWidth = 0.028;
      ctx.beginPath(); ctx.moveTo(x - w / 2, yy + 0.045); ctx.lineTo(x + w / 2, yy + 0.045); ctx.stroke();
      const bw = 0.36 + rb() * 0.12;
      const off = (r % 2) * bw * 0.5;
      for (let bx = x - w / 2 - bw + off; bx < x + w / 2; bx += bw) {
        if (bx > x - w / 2 + 0.05 && bx < x + w / 2 - 0.05) {
          ctx.strokeStyle = 'rgba(52,38,22,0.26)'; ctx.lineWidth = 0.038;
          ctx.beginPath(); ctx.moveTo(bx, yy + 0.02); ctx.lineTo(bx, yy + rh - 0.02); ctx.stroke();
        }
        if (rb() < 0.3) {
          ctx.fillStyle = rb() < 0.5 ? 'rgba(255,250,235,0.13)' : 'rgba(40,28,14,0.14)';
          ctx.fillRect(Math.max(x - w / 2, bx + 0.03), yy + 0.05, Math.min(bw - 0.06, x + w / 2 - bx - 0.03), rh - 0.07);
        }
      }
    }
    ctx.restore();
    // 외곽 잉크
    rr(x - w / 2, yTop, w, h, 0.16); strokeInk(0.075);
  }

  function keepPillar(x, x0, yTop, yBot, w) {
    rrInk(x - w / 2, yTop, w, yBot - yTop, 0.09, lg(x - w / 2, 0, x + w / 2, 0, [[0, '#f4ecd9'], [0.45, '#c9bea8'], [1, '#8a8070']]), 0.06);
    // 마구리 캡
    rrInk(x - w / 2 - 0.06, yTop - 0.07, w + 0.12, 0.16, 0.06, '#ded4bf', 0.055);
    rrInk(x - w / 2 - 0.05, yBot - 0.14, w + 0.1, 0.16, 0.06, '#b3a892', 0.055);
  }

  function keepDoor(cx, yBot, w, h, team) {
    // 돌 아치 문틀
    rrInk(cx - w / 2 - 0.11, yBot - h - 0.08, w + 0.22, h + 0.12, w * 0.55, lg(cx - w / 2, 0, cx + w / 2, 0, [[0, '#e6dcc8'], [1, '#9a8f7a']]), 0.06);
    // 문
    rrInk(cx - w / 2, yBot - h, w, h, w * 0.48, lg(cx - w / 2, 0, cx + w / 2, 0, [[0, '#8a5527'], [0.5, '#6b3f1c'], [1, '#46260f']]), 0.06);
    // 세로 판자
    ctx.strokeStyle = 'rgba(30,16,6,0.55)'; ctx.lineWidth = 0.035;
    for (let i = 1; i < 4; i++) { const xx = cx - w / 2 + (w * i) / 4; ctx.beginPath(); ctx.moveTo(xx, yBot - h + w * 0.3); ctx.lineTo(xx, yBot - 0.02); ctx.stroke(); }
    // 철제 경첩 밴드
    for (const yy of [yBot - h * 0.62, yBot - h * 0.28]) {
      rr(cx - w / 2 + 0.01, yy, w - 0.02, 0.1, 0.03); ctx.fillStyle = '#3b3f4a'; ctx.fill();
      ctx.fillStyle = 'rgba(255,255,255,0.28)'; ctx.fillRect(cx - w / 2 + 0.04, yy + 0.015, w - 0.08, 0.03);
      ctx.fillStyle = '#cbd5e1'; circ(cx - w / 2 + 0.1, yy + 0.05, 0.028); ctx.fill(); circ(cx + w / 2 - 0.1, yy + 0.05, 0.028); ctx.fill();
    }
    // 문 손잡이 고리
    ctx.strokeStyle = '#f6c453'; ctx.lineWidth = 0.05;
    circ(cx + w * 0.18, yBot - h * 0.45, 0.09); ctx.stroke();
    // 움푹한 어둠 (아치 상단)
    ctx.fillStyle = 'rgba(15,8,4,0.45)'; ell(cx, yBot - h + w * 0.26, w * 0.42, 0.14); ctx.fill();
  }

  function keepBanner(cx, yTop, w, h, team, emblem) {
    // 기둥 막대
    rrInk(cx - w / 2 - 0.05, yTop - 0.06, w + 0.1, 0.1, 0.04, '#f6c453', 0.045);
    // 천
    rrInk(cx - w / 2, yTop, w, h, 0.07, lg(cx - w / 2, 0, cx + w / 2, 0, [[0, hexShade(TC[team], 45)], [0.45, TC[team]], [0.8, TCD[team]], [1, TCDK[team]]]), 0.055);
    // 제비꼬리
    poly([[cx - w / 2 + 0.01, yTop + h - 0.02], [cx, yTop + h + 0.17], [cx + w / 2 - 0.01, yTop + h - 0.02], [cx + w / 2 - 0.01, yTop + h - 0.16], [cx, yTop + h + 0.02], [cx - w / 2 + 0.01, yTop + h - 0.16]]);
    ctx.fillStyle = TCD[team]; ctx.fill(); strokeInk(0.045);
    // 금테두리
    ctx.strokeStyle = 'rgba(255,215,94,0.85)'; ctx.lineWidth = 0.04;
    rr(cx - w / 2 + 0.055, yTop + 0.05, w - 0.11, h - 0.16, 0.04); ctx.stroke();
    // 주름 하이라이트/그늘
    ctx.fillStyle = 'rgba(255,255,255,0.28)'; rr(cx - w / 2 + 0.06, yTop + 0.06, w * 0.16, h - 0.2, 0.03); ctx.fill();
    ctx.fillStyle = 'rgba(0,0,0,0.22)'; rr(cx + w / 2 - 0.14, yTop + 0.05, w * 0.12, h - 0.16, 0.03); ctx.fill();
    if (emblem === 'crown') drawCrown(cx, yTop + h * 0.44, w * 0.3, '#ffe07a', '#8a4b0c');
    else if (emblem === 'diamond') {
      poly([[cx, yTop + h * 0.28], [cx + w * 0.24, yTop + h * 0.48], [cx, yTop + h * 0.68], [cx - w * 0.24, yTop + h * 0.48]]);
      fillInk('#ffe07a', 0.045, '#8a4b0c');
    }
  }

  function keepBattlement(cx, yTop, w, n, merlonH, col) {
    // 안쪽 바닥 (원근감)
    ellInk(cx, yTop - 0.1, w / 2, 0.16, '#5f5749', 0.055);
    // 처마 띠
    rrInk(cx - w / 2 - 0.1, yTop - 0.14, w + 0.2, 0.26, 0.09, lg(cx - w / 2, 0, cx + w / 2, 0, [[0, '#f2ead8'], [0.45, '#c2b7a1'], [1, '#8b8171']]), 0.065);
    ctx.fillStyle = 'rgba(255,255,255,0.34)'; rr(cx - w / 2 - 0.04, yTop - 0.1, w + 0.08, 0.06, 0.03); ctx.fill();
    // 흉벽 톱니 (성곽)
    const innerW = w + 0.08, mw = innerW / (n * 2 - 1) * 1.25;
    const gap = (innerW - n * mw) / Math.max(1, n - 1);
    for (let i = 0; i < n; i++) {
      const mx = cx - innerW / 2 + i * (mw + gap);
      rrInk(mx, yTop - 0.16 - merlonH, mw, merlonH + 0.04, 0.05, lg(mx, 0, mx + mw, 0, [[0, col || '#efe7d4'], [1, '#a99e88']]), 0.06);
      ctx.fillStyle = 'rgba(255,255,255,0.4)'; rr(mx + 0.045, yTop - 0.12 - merlonH, mw - 0.09, 0.055, 0.02); ctx.fill();
    }
  }

  function drawCannonTurret(cx, cy, aim, team, sc, recoil, t) {
    ctx.save();
    ctx.translate(cx, cy);
    // 포탑 받침 (돌/나무 원형)
    ellInk(0, 0.04, 0.36 * sc, 0.2 * sc, '#6b6253', 0.06);
    ellInk(0, -0.02, 0.3 * sc, 0.15 * sc, '#9b917d', 0.05);
    ctx.scale(sc, sc);
    ctx.rotate(aim);
    ctx.translate(-(recoil || 0) * 0.22, 0);
    // 포신
    rrInk(-0.22, -0.15, 0.86, 0.3, 0.13, lg(0, -0.15, 0, 0.15, [[0, '#8c96a8'], [0.4, '#4b5568'], [1, '#232936']]), 0.06);
    rrInk(-0.26, -0.2, 0.2, 0.4, 0.08, lg(0, -0.2, 0, 0.2, [[0, '#c9d2e0'], [1, '#7b8496']]), 0.055);
    // 포신 밴드
    ctx.fillStyle = '#f6c453'; rr(-0.04, -0.165, 0.09, 0.33, 0.03); ctx.fill();
    ctx.strokeStyle = 'rgba(60,30,5,0.6)'; ctx.lineWidth = 0.025; rr(-0.04, -0.165, 0.09, 0.33, 0.03); ctx.stroke();
    // 총구
    circInk(0.64, 0, 0.17, '#151b26', 0.055);
    circ(0.62, -0.02, 0.09); ctx.fillStyle = '#0a0e15'; ctx.fill();
    // 하이라이트
    ctx.strokeStyle = 'rgba(255,255,255,0.5)'; ctx.lineWidth = 0.05; ctx.lineCap = 'round';
    ctx.beginPath(); ctx.moveTo(-0.1, -0.08); ctx.lineTo(0.4, -0.08); ctx.stroke();
    // 발사 불꽃(각성 직후 첫 포탄 등)
    if (recoil > 0.02) {
      const fl = Math.min(1, recoil * 2);
      const gl = ctx.createRadialGradient(0.9, 0, 0.02, 0.9, 0, 0.7);
      gl.addColorStop(0, '#fffde7'); gl.addColorStop(0.35, '#fde047'); gl.addColorStop(0.65, '#fb923c'); gl.addColorStop(1, 'rgba(239,68,68,0)');
      ctx.fillStyle = gl; circ(0.92, 0, 0.66 * fl); ctx.fill();
      ctx.fillStyle = '#fff7cc';
      for (let i = 0; i < 4; i++) {
        const a = i * Math.PI / 2 + 0.4;
        poly([[0.96, 0], [0.96 + Math.cos(a - 0.28) * 0.36, Math.sin(a - 0.28) * 0.36], [0.96 + Math.cos(a + 0.28) * 0.36, Math.sin(a + 0.28) * 0.36]]);
        ctx.fill();
      }
      ctx.fillStyle = 'rgba(220,228,240,0.7)';
      circ(1.1, -0.24, 0.16 * (1.3 - fl * 0.4)); ctx.fill(); circ(1.24, 0.14, 0.12 * (1.3 - fl * 0.4)); ctx.fill();
    }
    ctx.restore();
  }

  function drawArcherTop(cx, cy, team, t) {
    // 성벽 뒤에서 엿보는 궁수 (작은 실루엣)
    ctx.save();
    ctx.translate(cx, cy);
    const s = 0.85;
    ctx.scale(s, s);
    // 활
    ctx.strokeStyle = INK; ctx.lineWidth = 0.09; ctx.lineCap = 'round';
    ctx.beginPath(); ctx.arc(0.22, -0.18, 0.34, -1.2, 1.2); ctx.stroke();
    ctx.strokeStyle = '#a66a35'; ctx.lineWidth = 0.055;
    ctx.beginPath(); ctx.arc(0.22, -0.18, 0.34, -1.2, 1.2); ctx.stroke();
    // 몸 (팀 컬러 후드)
    ellInk(0, 0.06, 0.2, 0.2, TC[team], 0.055);
    // 머리
    circInk(0, -0.2, 0.17, '#f2c79b', 0.055);
    // 후드
    ctx.beginPath(); ctx.arc(0, -0.22, 0.19, Math.PI * 0.92, Math.PI * 2.08); ctx.lineTo(0.16, -0.2); ctx.quadraticCurveTo(0, -0.34, -0.16, -0.2); ctx.closePath();
    fillInk(TC[team], 0.05);
    // 눈
    ctx.fillStyle = INK; circ(-0.06, -0.18, 0.032); ctx.fill(); circ(0.06, -0.18, 0.032); ctx.fill();
    ctx.restore();
  }

  function drawTower(t, time) {
    const x = t.x, y = t.y, team = t.team, king = t.kind === 'king', twoC = t.cannons === 2;
    if (!t.alive) { drawRuin(t, time); return; }
    const r = t.r;
    const flash = t.hitFlash > 0 ? Math.min(1, t.hitFlash * 6) : 0;
    ctx.save();

    if (!king) drawPrincessTower(t, x, y, team, flash, time);
    else if (twoC) drawTwinKing(t, x, y, team, flash, time);
    else drawKingTower(t, x, y, team, flash, time);

    ctx.restore();
    // 체력바
    const barW = king ? (twoC ? 4.1 : 2.55) : 2.05;
    const barY = king ? (twoC ? 3.86 : 3.9) : 3.42;
    drawHpBar(x - barW / 2, barY, barW, 0.3, t.hp / t.maxHp, team, true, Math.max(0, Math.ceil(t.hp)));
  }

  function towerHitOverlay(x, yTop, w, h, flash) {
    if (flash <= 0) return;
    ctx.save();
    ctx.globalAlpha = flash * 0.62;
    ctx.fillStyle = '#ffffff';
    rr(x - w / 2 - 0.08, yTop - 0.62, w + 0.16, h + 0.72, 0.28); ctx.fill();
    ctx.restore();
  }

  function drawPrincessTower(t, x, y, team, flash, time) {
    const w = 1.96, h = 2.05, topY = y - h;
    // 그림자
    shadow(x + 0.18, y + 0.24, 1.42, 0.62, 0.38);
    // 기단 (원형 석대)
    ellInk(x, y + 0.14, 1.28, 0.58, '#6d6454', 0.065);
    ellInk(x, y, 1.28, 0.56, lg(x - 1.1, y - 0.5, x + 1.1, y + 0.5, [[0, '#d8cfba'], [0.5, '#b0a590'], [1, '#7e7462']]), 0.065);
    // 기단 돌 테 두께
    ell(x, y - 0.02, 1.12, 0.46); ctx.fillStyle = 'rgba(255,250,236,0.2)'; ctx.fill();
    // 본체
    keepWall(x, topY, w, h + 0.04, null);
    // 옆 코너 기둥
    keepPillar(x - w / 2 + 0.09, 0, topY - 0.02, y + 0.06, 0.3);
    keepPillar(x + w / 2 - 0.09, 0, topY - 0.02, y + 0.06, 0.3);
    // 아치문
    keepDoor(x, y + 0.04, 0.62, 0.74, team);
    // 팀 컬러 배너
    keepBanner(x, topY + 0.26, 0.56, 0.64, team, 'crown');
    // 화살 구멍 창
    rrInk(x - 0.075, topY + 0.1, 0.15, 0.26, 0.06, '#16202e', 0.04);
    rrInk(x - w / 2 + 0.36, topY + 0.5, 0.12, 0.22, 0.05, '#1b2635', 0.035);
    rrInk(x + w / 2 - 0.48, topY + 0.5, 0.12, 0.22, 0.05, '#1b2635', 0.035);
    // 윗단 흉벽
    keepBattlement(x, topY, w, 5, 0.26, '#efe7d4');
    // 작은 궁수 + 석궁 포탑
    drawArcherTop(x - 0.42, topY - 0.5, team, time);
    const aim = t.aim != null ? t.aim : (team === 0 ? -Math.PI / 2 : Math.PI / 2);
    ctx.save();
    ctx.translate(x + 0.16, topY - 0.5);
    ctx.rotate(aim);
    // 석궁 몸통
    rrInk(-0.2, -0.06, 0.62, 0.12, 0.05, '#8a5527', 0.05);
    // 철제 활채
    ctx.strokeStyle = INK; ctx.lineWidth = 0.12; ctx.lineCap = 'round';
    ctx.beginPath(); ctx.arc(0.02, 0, 0.34, -1.35, 1.35); ctx.stroke();
    ctx.strokeStyle = '#cbd5e1'; ctx.lineWidth = 0.07;
    ctx.beginPath(); ctx.arc(0.02, 0, 0.34, -1.35, 1.35); ctx.stroke();
    // 활시위
    ctx.strokeStyle = 'rgba(255,255,255,0.85)'; ctx.lineWidth = 0.03;
    ctx.beginPath(); ctx.moveTo(0.09, -0.33); ctx.lineTo(-0.14, 0); ctx.lineTo(0.09, 0.33); ctx.stroke();
    // 금장 볼트
    ctx.fillStyle = '#f6c453'; ctx.beginPath(); ctx.moveTo(0.5, 0); ctx.lineTo(0.32, -0.07); ctx.lineTo(0.32, 0.07); ctx.closePath(); ctx.fill(); strokeInk(0.035);
    ctx.restore();
    // 꼭대기 깃발 (작은 페넌트)
    const px = x - w / 2 + 0.02, py = topY - 0.42;
    rrInk(px - 0.04, py - 0.72, 0.08, 0.8, 0.04, '#c9b183', 0.045);
    const fw = 0.44, fl = Math.sin(time * 4 + x) * 0.05;
    poly([[px, py - 0.7], [px + fw + fl, py - 0.56], [px, py - 0.4]]);
    fillInk(TC[team], 0.05);
    ctx.fillStyle = 'rgba(255,255,255,0.35)'; poly([[px + 0.03, py - 0.66], [px + fw * 0.55, py - 0.58], [px + 0.03, py - 0.52]]); ctx.fill();
    // 피격 플래시
    towerHitOverlay(x, topY, w, h, flash);
  }

  function drawKingTower(t, x, y, team, flash, time) {
    const w = 2.32, h = 2.28, topY = y - h;
    // 그림자
    shadow(x + 0.22, y + 0.28, 1.85, 0.8, 0.4);
    // 기단
    ellInk(x, y + 0.18, 1.72, 0.76, '#655c4d', 0.07);
    ellInk(x, y, 1.72, 0.72, lg(x - 1.5, y - 0.6, x + 1.5, y + 0.6, [[0, '#ddd4bf'], [0.5, '#b3a892'], [1, '#807663']]), 0.07);
    ell(x, y - 0.03, 1.5, 0.58); ctx.fillStyle = 'rgba(255,250,236,0.2)'; ctx.fill();

    // 양쪽 원뿔 지붕 망루 (뒤쪽)
    for (const sx of [-1, 1]) {
      const tx = x + sx * 1.2;
      const tw = 0.62, tTop = y - 2.3;
      rrInk(tx - tw / 2, tTop, tw, 2.35, 0.1, lg(tx - tw / 2, 0, tx + tw / 2, 0, [[0, '#e3dac5'], [0.5, '#b5aa94'], [1, '#877d6a']]), 0.06);
      // 돌 줄눈
      ctx.strokeStyle = 'rgba(52,38,22,0.28)'; ctx.lineWidth = 0.04;
      for (let yy = tTop + 0.35; yy < y; yy += 0.35) { ctx.beginPath(); ctx.moveTo(tx - tw / 2 + 0.04, yy); ctx.lineTo(tx + tw / 2 - 0.04, yy); ctx.stroke(); }
      // 뾰족 지붕 (팀 컬러)
      const tipY = tTop - 0.78;
      poly([[tx, tipY], [tx - tw * 0.78, tTop + 0.02], [tx, tTop - 0.06], [tx + tw * 0.78, tTop + 0.02]]);
      fillInk(lg(tx - tw, 0, tx + tw, 0, [[0, hexShade(TC[team], 55)], [0.5, TC[team]], [1, TCD[team]]]), 0.065);
      ctx.strokeStyle = 'rgba(255,255,255,0.4)'; ctx.lineWidth = 0.055; ctx.lineCap = 'round';
      ctx.beginPath(); ctx.moveTo(tx - 0.05, tipY + 0.12); ctx.lineTo(tx - tw * 0.36, tTop - 0.06); ctx.stroke();
      // 금장 꼭지
      rrInk(tx - 0.035, tipY - 0.28, 0.07, 0.32, 0.03, '#c9b183', 0.04);
      circInk(tx, tipY - 0.32, 0.11, '#f6c453', 0.045);
      ctx.fillStyle = 'rgba(255,255,255,0.6)'; circ(tx - 0.03, tipY - 0.35, 0.035); ctx.fill();
      // 창문
      rrInk(tx - 0.06, tTop + 0.5, 0.12, 0.3, 0.06, '#182230', 0.04);
      ctx.fillStyle = 'rgba(255,190,80,0.7)'; rr(tx - 0.035, tTop + 0.56, 0.07, 0.2, 0.03); ctx.fill();
    }
    // 중앙 본체
    keepWall(x, topY, w, h + 0.04, null);
    keepPillar(x - w / 2 + 0.1, 0, topY - 0.02, y + 0.06, 0.32);
    keepPillar(x + w / 2 - 0.1, 0, topY - 0.02, y + 0.06, 0.32);
    // 금장 띠 (왕실 문장)
    rrInk(x - w / 2 + 0.18, topY + 0.13, w - 0.36, 0.15, 0.05, lg(0, topY + 0.13, 0, topY + 0.28, [[0, '#ffe58a'], [1, '#d99a1b']]), 0.05);
    // 큰 아치문
    keepDoor(x, y + 0.05, 0.96, 1.08, team);
    // 문 위 금빛 왕관 문장
    circInk(x, y - 1.28, 0.3, lg(0, y - 1.58, 0, y - 0.98, [[0, '#ffe58a'], [1, '#c98a1b']]), 0.055);
    drawCrown(x, y - 1.28, 0.17, '#ffe07a', '#8a4b0c');
    // 좌우 배너
    keepBanner(x - 0.74, topY + 0.42, 0.36, 0.86, team, 'diamond');
    keepBanner(x + 0.74, topY + 0.42, 0.36, 0.86, team, 'diamond');
    // 화살 구멍 창
    rrInk(x - 0.08, topY + 0.44, 0.16, 0.34, 0.07, '#141d2a', 0.045);
    rrInk(x - 0.08, topY + 0.44, 0.16, 0.34, 0.07, null, 0.03, '#8f8674');
    // 윗단 흉벽
    keepBattlement(x, topY, w, 6, 0.28, '#efe7d4');
    // 큰 황금 왕관 (활성 시) 또는 각성 대기 표지 (흉벽 위)
    if (t.active) {
      const glow = 0.55 + 0.25 * Math.sin(time * 3);
      const gl = rg(x, topY - 0.74, 0.05, x, topY - 0.74, 0.95, [[0, 'rgba(255,230,120,' + (0.55 * glow + 0.2) + ')'], [1, 'rgba(255,210,80,0)']]);
      ctx.fillStyle = gl; circ(x, topY - 0.74, 0.95); ctx.fill();
      drawCrown(x, topY - 0.72, 0.46, '#ffd34d', '#8a4b0c');
    } else {
      ctx.save();
      ctx.fillStyle = 'rgba(12,18,32,0.88)';
      rr(x - 0.9, topY - 0.64, 1.8, 0.46, 0.2); ctx.fill();
      ctx.strokeStyle = 'rgba(246,196,83,0.78)'; ctx.lineWidth = 0.055; rr(x - 0.9, topY - 0.64, 1.8, 0.46, 0.2); ctx.stroke();
      drawCrown(x - 0.56, topY - 0.41, 0.11, '#b8b2a8', '#4b4540');
      ctx.fillStyle = '#e2e8f0'; ctx.font = 'bold 0.3px Pretendard,sans-serif'; ctx.textAlign = 'center'; ctx.textBaseline = 'middle';
      ctx.fillText('각성 대기', x + 0.14, topY - 0.38);
      ctx.restore();
    }
    // 대포 (1문) — 왕관 앞쪽에 배치
    const aim = t.aim != null ? t.aim : (team === 0 ? -Math.PI / 2 : Math.PI / 2);
    const rec = t.lastShotT != null ? Math.max(0, 1 - (time - t.lastShotT) * 7) : 0;
    drawCannonTurret(x, topY - 0.44, aim, team, 0.96, rec, time);
    towerHitOverlay(x, topY, w, h, flash);
  }

  function drawTwinKing(t, x, y, team, flash, time) {
    // 2v2 트윈 킹 타워: 쌍둥이 망루 + 연결 성벽 + 대포 2문
    const hMain = 2.1, topMain = y - hMain;
    shadow(x + 0.3, y + 0.3, 2.95, 1.15, 0.42);
    ellInk(x, y + 0.24, 2.75, 1.08, '#655c4d', 0.075);
    ellInk(x, y, 2.75, 1.04, lg(x - 2.4, y - 0.8, x + 2.4, y + 0.8, [[0, '#ddd4bf'], [0.5, '#b3a892'], [1, '#807663']]), 0.075);
    ell(x, y - 0.04, 2.4, 0.86); ctx.fillStyle = 'rgba(255,250,236,0.2)'; ctx.fill();

    // 두 망루 (왼쪽 먼저 → 오른쪽)
    for (const sx of [-1, 1]) {
      const tx = x + sx * 1.42;
      const tw = 1.5, th = 2.36, tTop = y - th;
      keepWall(tx, tTop, tw, th + 0.1, null);
      keepPillar(tx - tw / 2 + 0.08, 0, tTop - 0.02, y + 0.1, 0.26);
      keepPillar(tx + tw / 2 - 0.08, 0, tTop - 0.02, y + 0.1, 0.26);
      keepDoor(tx, y + 0.08, 0.5, 0.66, team);
      keepBanner(tx, tTop + 0.26, 0.44, 0.56, team, 'diamond');
      rrInk(tx - 0.07, tTop + 0.12, 0.14, 0.26, 0.06, '#16202e', 0.04);
      keepBattlement(tx, tTop, tw, 4, 0.26, '#efe7d4');
      // 대포
      const aim = t.aim != null ? t.aim : (team === 0 ? -Math.PI / 2 : Math.PI / 2);
      const rec = t.lastShotT != null ? Math.max(0, 1 - (time - t.lastShotT) * 7) : 0;
      drawCannonTurret(tx + (sx < 0 ? 0.1 : -0.1), tTop - 0.44, aim, team, 0.9, rec, time);
      // 작은 금관
      drawCrown(tx, tTop - 0.74, 0.27, '#ffd34d', '#8a4b0c');
    }
    // 가운데 성벽 + 큰 문 + 큰 왕관
    const cw = 1.9;
    keepWall(x, y - 1.82, cw, 1.85, null);
    keepPillar(x - cw / 2 + 0.08, 0, y - 1.85, y + 0.08, 0.26);
    keepPillar(x + cw / 2 - 0.08, 0, y - 1.85, y + 0.08, 0.26);
    keepDoor(x, y + 0.06, 0.86, 1.0, team);
    keepBanner(x - 0.62, y - 1.66, 0.34, 0.62, team, 'crown');
    keepBanner(x + 0.62, y - 1.66, 0.34, 0.62, team, 'crown');
    keepBattlement(x, y - 1.82, cw, 5, 0.24, '#efe7d4');
    if (t.active) {
      const gl = rg(x, y - 2.6, 0.05, x, y - 2.6, 0.95, [[0, 'rgba(255,230,120,0.6)'], [1, 'rgba(255,210,80,0)']]);
      ctx.fillStyle = gl; circ(x, y - 2.6, 0.95); ctx.fill();
      drawCrown(x, y - 2.58, 0.44, '#ffd34d', '#8a4b0c');
    } else {
      ctx.save();
      ctx.fillStyle = 'rgba(12,18,32,0.92)';
      rr(x - 0.95, y - 2.66, 1.9, 0.5, 0.22); ctx.fill();
      ctx.strokeStyle = 'rgba(246,196,83,0.85)'; ctx.lineWidth = 0.06; rr(x - 0.95, y - 2.66, 1.9, 0.5, 0.22); ctx.stroke();
      drawCrown(x - 0.6, y - 2.41, 0.12, '#b8b2a8', '#4b4540');
      ctx.fillStyle = '#f1f5f9'; ctx.font = 'bold 0.29px Pretendard,sans-serif'; ctx.textAlign = 'center'; ctx.textBaseline = 'middle';
      ctx.fillText('각성 대기', x + 0.14, y - 2.40);
      ctx.restore();
    }
    towerHitOverlay(x, topMain, 4.2, 2.5, flash);
  }

  /* 무너진 타워 잔해: 그을림·폐허·파편·연기 */
  function drawRuin(t, time) {
    const x = t.x, y = t.y, team = t.team, king = t.kind === 'king';
    const sc = king ? (t.cannons === 2 ? 1.75 : 1.2) : 1.0;
    const tid = (parseInt(String(t.id).replace(/[^0-9]/g, ''), 10) || 0) + (t.team || 0) * 7 + (king ? 3 : 0);
    const rb = mulberry32(tid * 131 + 7);
    ctx.save();
    // 그을린 땅
    ctx.fillStyle = 'rgba(18,14,10,0.62)';
    ell(x + 0.12, y + 0.16, 1.55 * sc, 0.72 * sc); ctx.fill();
    ctx.fillStyle = 'rgba(28,22,16,0.55)';
    ell(x - 0.1 * sc, y + 0.05, 1.15 * sc, 0.52 * sc); ctx.fill();
    // 남아 있는 낮은 성벽 파편 (반원형 잔해)
    ctx.save();
    ctx.translate(x, y + 0.05);
    // 뒤쪽 부서진 벽 두 조각
    poly([[-0.95 * sc, 0.1], [-0.82 * sc, -0.62 * sc], [-0.52 * sc, -0.42 * sc], [-0.4 * sc, -0.78 * sc], [-0.16 * sc, -0.5 * sc], [-0.18 * sc, 0.18]]);
    fillInk(lg(-sc, 0, 0, 0, [[0, '#8f8674'], [1, '#4e483d']]), 0.07);
    poly([[0.2 * sc, 0.16], [0.26 * sc, -0.52 * sc], [0.5 * sc, -0.74 * sc], [0.62 * sc, -0.36 * sc], [0.88 * sc, -0.5 * sc], [0.96 * sc, 0.12]]);
    fillInk(lg(0, 0, sc, 0, [[0, '#7a7161'], [1, '#4a443a']]), 0.07);
    // 돌 블록 무늬 (간단)
    ctx.strokeStyle = 'rgba(20,14,8,0.45)'; ctx.lineWidth = 0.045;
    ctx.beginPath(); ctx.moveTo(-0.72 * sc, -0.3 * sc); ctx.lineTo(-0.3 * sc, -0.24 * sc); ctx.moveTo(-0.3 * sc, -0.3 * sc); ctx.lineTo(-0.3 * sc, 0.05 * sc);
    ctx.moveTo(0.34 * sc, -0.3 * sc); ctx.lineTo(0.8 * sc, -0.24 * sc); ctx.moveTo(0.5 * sc, -0.5 * sc); ctx.lineTo(0.52 * sc, -0.1 * sc); ctx.stroke();
    ctx.restore();
    // 부서진 기둥 통
    ellInk(x + 0.1 * sc, y - 0.04 * sc, 0.52 * sc, 0.26 * sc, '#5c5548', 0.06);
    // 흩어진 잔해 돌·숯·파편
    for (let i = 0; i < (king ? 20 : 14); i++) {
      const a = rb() * TAU, d = (0.25 + rb() * 1.1) * sc;
      const px = x + Math.cos(a) * d, py = y + Math.sin(a) * d * 0.5 + 0.08;
      if (i % 4 === 0) {
        // 숯/그을린 목재
        ctx.save(); ctx.translate(px, py); ctx.rotate(rb() * 3);
        rrInk(-0.18 * sc, -0.05 * sc, 0.36 * sc, 0.1 * sc, 0.03, '#2b2420', 0.045); ctx.restore();
      } else {
        const ss = (0.1 + rb() * 0.13) * sc;
        poly([[px - ss, py + ss * 0.4], [px - ss * 0.5, py - ss * 0.6], [px + ss * 0.5, py - ss * 0.7], [px + ss, py + ss * 0.3], [px + ss * 0.2, py + ss * 0.6]]);
        fillInk(['#8c8577', '#6d675b', '#a39a88', '#57524a'][i % 4], 0.05);
        ctx.fillStyle = 'rgba(255,250,236,0.25)'; ctx.fillRect(px - ss * 0.4, py - ss * 0.4, ss * 0.6, ss * 0.2);
      }
    }
    // 부러진 깃대와 찢어진 배너
    ctx.save();
    ctx.translate(x - 0.5 * sc, y - 0.2);
    ctx.rotate(-0.5);
    rrInk(-0.045, -0.95, 0.09, 1.0, 0.04, '#5b4630', 0.05);
    poly([[0.02, -0.9], [0.5, -0.78], [0.38, -0.6], [0.52, -0.42], [0.02, -0.5]]);
    fillInk(hexShade(TC[team], -25), 0.05);
    ctx.restore();
    // 은은한 잔불 + 연기 (깜빡임·상승)
    const flick = 0.6 + 0.4 * Math.sin(time * 6 + tid);
    const eg = rg(x + 0.15 * sc, y - 0.1 * sc, 0.02, x + 0.15 * sc, y - 0.1 * sc, 0.85 * sc, [[0, 'rgba(255,170,60,' + (0.45 * flick) + ')'], [0.5, 'rgba(255,90,30,' + (0.22 * flick) + ')'], [1, 'rgba(255,80,20,0)']]);
    ctx.fillStyle = eg; circ(x + 0.15 * sc, y - 0.1 * sc, 0.85 * sc); ctx.fill();
    for (let i = 0; i < 4; i++) {
      const ph = (time * 0.32 + i * 0.25 + tid * 0.17) % 1;
      const sy = y - 0.3 * sc - ph * (1.9 + (king ? 0.6 : 0)) * sc;
      const sxp = x + (i - 1.5) * 0.24 * sc + Math.sin(time * 1.6 + i * 2.1) * 0.18 * sc + ph * 0.4 * sc;
      const r0 = (0.22 + ph * 0.42) * sc;
      ctx.fillStyle = 'rgba(70,68,70,' + (0.34 * (1 - ph) * Math.min(1, ph * 5)) + ')';
      circ(sxp, sy, r0); ctx.fill();
      ctx.fillStyle = 'rgba(160,158,160,' + (0.2 * (1 - ph) * Math.min(1, ph * 5)) + ')';
      circ(sxp - r0 * 0.25, sy - r0 * 0.2, r0 * 0.55); ctx.fill();
    }
    ctx.restore();
  }

  /* ============================================================
     유닛 그리기 (잉크 아웃라인 + 2~3톤 셀 셰이딩 + 3/4 비율)
     모든 유닛은 로컬 좌표(발밑 원점 y=0, 위쪽 = -y, 오른쪽 = +x)에
     ctx.scale(k,k) 후 그린다.
  ============================================================ */
  function uInk(fill, lw, col) { ctx.fillStyle = fill; ctx.fill(); strokeInk(lw == null ? 0.06 : lw, col); }
  function uCirc(x, y, r, fill, lw, col) { circ(x, y, r); uInk(fill, lw, col); }
  function uEll(x, y, rx, ry, fill, lw, col) { ell(x, y, rx, ry); uInk(fill, lw, col); }
  function uRR(x, y, w, h, r, fill, lw, col) { rr(x, y, w, h, r); uInk(fill, lw, col); }
  function uPoly(pts, fill, lw, col) { poly(pts); uInk(fill, lw, col); }
  function uEye(x, y, r, col) { circ(x, y, r); ctx.fillStyle = col || '#1a120c'; ctx.fill(); }
  function uGlint(x, y, r) { circ(x, y, r); ctx.fillStyle = 'rgba(255,255,255,0.9)'; ctx.fill(); }

  function uLegs(sw, col, bootCol, len, boot) {
    const l = len || 0.36, a = sw * 0.13;
    // 뒷다리
    uRR(-0.19 + a, -l, 0.17, l, 0.075, hexShade(col, -18), 0.055);
    uRR(-0.225 + a, -0.13, 0.24, boot || 0.14, 0.055, bootCol || '#2f1d11', 0.05);
    // 앞다리
    uRR(0.01 - a, -l, 0.17, l, 0.075, col, 0.055);
    uRR(-0.025 - a, -0.13, 0.24, boot || 0.14, 0.055, bootCol || '#2f1d11', 0.05);
    // 부츠 하이라이트
    ctx.fillStyle = 'rgba(255,255,255,0.22)'; rr(-0.2 + a, -0.11, 0.15, 0.04, 0.02); ctx.fill(); rr(-0.01 - a, -0.11, 0.15, 0.04, 0.02); ctx.fill();
  }
  function uArm(sx, sy, ang, len, w, col, lw) {
    ctx.save(); ctx.translate(sx, sy); ctx.rotate(ang);
    uRR(-w / 2, 0, w, len, w * 0.48, col, lw == null ? 0.055 : lw);
    ctx.restore();
  }
  function uSword(hx, hy, ang, len, bw, bladeStops, guardCol, glow) {
    ctx.save(); ctx.translate(hx, hy); ctx.rotate(ang);
    // 칼자루
    uRR(-0.045, 0.02, 0.09, 0.2, 0.035, '#6b4224', 0.05);
    uCirc(0, 0.25, 0.065, '#f6c453', 0.045, '#8a4b0c');
    // 가드
    uRR(-bw * 1.5, -0.03, bw * 3, 0.09, 0.035, guardCol || '#f6c453', 0.05, '#7a4a10');
    // 날
    poly([[-bw / 2, -0.02], [-bw / 2, -len * 0.86], [0, -len], [bw / 2, -len * 0.86], [bw / 2, -0.02]]);
    uInk(lg(-bw, 0, bw, 0, bladeStops || [[0, '#ffffff'], [0.45, '#d7dee9'], [1, '#8c99ad']]), 0.055);
    // 중앙 능선
    ctx.strokeStyle = 'rgba(255,255,255,0.75)'; ctx.lineWidth = bw * 0.22; ctx.lineCap = 'round';
    ctx.beginPath(); ctx.moveTo(0, -len * 0.1); ctx.lineTo(0, -len * 0.84); ctx.stroke();
    if (glow) {
      ctx.strokeStyle = glow; ctx.lineWidth = bw * 0.3; ctx.shadowColor = glow; ctx.shadowBlur = 0.3;
      ctx.beginPath(); ctx.moveTo(-bw / 2 + 0.02, -len * 0.2); ctx.lineTo(-bw / 2 + 0.02, -len * 0.95); ctx.stroke();
      ctx.shadowBlur = 0;
    }
    ctx.restore();
  }

  function drawUnitBody(card, team, o) {
    // o: {attackT, walkT, moving, time, deploy, alpha, aim, face/facing, hop, scale, rampT}
    const k = (card.scale || 1) * (o.scale || 1);
    const tc = TC[team], tcl = TCL[team], tcd = TCD[team];
    const t = o.time || 0;
    const atk = o.attackT || 0;
    const atkP = atk > 0 ? Math.max(0, Math.min(1, atk / 0.32)) : 0;
    const swing = atk > 0 ? Math.sin((1 - atkP) * Math.PI) : 0;
    const walking = o.moving ? Math.sin(o.walkT || 0) : 0;
    const bob = o.moving ? Math.abs(Math.sin(o.walkT || 0)) * 0.055 : 0;
    const hopY = o.hop ? -Math.sin(o.hop * Math.PI) * 1.1 : 0;
    const facing = (o.facing === -1 || o.face === -1) ? -1 : 1;

    ctx.save();
    if (o.alpha != null) ctx.globalAlpha = o.alpha;
    if (o.deploy > 0) {
      const p = Math.max(0, Math.min(1, 1 - o.deploy));
      ctx.globalAlpha = (o.alpha != null ? o.alpha : 1) * (0.35 + 0.65 * p);
      ctx.scale(0.7 + 0.3 * p, 0.7 + 0.3 * p);
    }
    if (facing === -1) ctx.scale(-1, 1);
    ctx.translate(0, -bob + hopY);
    if (atk > 0) ctx.translate(swing * 0.05, -swing * 0.03);

    // 팀 표시 링 (발밑) — 공중 유닛은 그림자가 따로
    ctx.strokeStyle = tc; ctx.lineWidth = 0.085;
    ell(0, 0.06 + bob - hopY, 0.46, 0.21); ctx.stroke();
    ctx.strokeStyle = 'rgba(255,255,255,0.5)'; ctx.lineWidth = 0.03;
    ell(0, 0.06 + bob - hopY, 0.46, 0.21); ctx.stroke();

    ctx.scale(k, k);
    const id = card.id;
    if (id === 'cannon') { drawCannonBody(card, team, o); ctx.restore(); return; }
    if (id === 'inferno') { drawInfernoBody(card, team, o, t); ctx.restore(); return; }
    if (id === 'hog') { drawHogBody(card, team, o, swing, walking, t); ctx.restore(); return; }
    if (id === 'babydragon') { drawDragonBody(card, team, o, t, swing, walking); ctx.restore(); return; }
    if (id === 'minions') { drawMinionBody(card, team, o, t, swing, walking); ctx.restore(); return; }
    if (id === 'skarmy') { drawSkeletonBody(card, team, o, swing, walking); ctx.restore(); return; }
    if (id === 'giant') { drawGiantBody(card, team, o, swing, walking); ctx.restore(); return; }
    drawHumanoid(card, team, o, swing, walking, t);
    ctx.restore();
  }

  /* ---------------- 일반 인물형: 기사·궁수·미니페카·마법사·발키리·머스킷병·고블린·바바리안 ---------------- */
  function drawHumanoid(card, team, o, swing, walking, time) {
    const id = card.id, pal = card.pal || {};
    const tc = TC[team], tcl = TCL[team], tcd = TCD[team];

    if (id === 'knight') {
      // ---- 기사: 강철 판금 + 팀 컬러 연기(망토) + 십자 방패 + 장검
      // 망토 (뒤)
      ctx.beginPath(); ctx.moveTo(-0.18, -0.84); ctx.quadraticCurveTo(-0.5, -0.5, -0.42, -0.08 - swing * 0.04); ctx.quadraticCurveTo(-0.18, -0.16, -0.04, -0.08); ctx.lineTo(-0.02, -0.82); ctx.closePath();
      uInk(lg(-0.5, 0, 0, 0, [[0, TCD[team]], [1, hexShade(TC[team], 20)]]), 0.055);
      uLegs(walking, '#8f9bb0', '#3a2a1e', 0.34);
      // 몸통 흉갑
      uRR(-0.26, -0.88, 0.52, 0.54, 0.17, lg(-0.26, -0.9, 0.26, -0.34, [[0, '#f6f9ff'], [0.4, '#c2cfdf'], [0.75, '#8593a8'], [1, '#5a687d']]), 0.06);
      // 팀 컬러 견갑
      uCirc(-0.27, -0.8, 0.145, lg(-0.4, -0.9, -0.15, -0.7, [[0, tcl], [1, tc]]), 0.055);
      uCirc(0.27, -0.8, 0.145, lg(0.15, -0.9, 0.4, -0.7, [[0, tcl], [1, tc]]), 0.055);
      ctx.fillStyle = 'rgba(255,255,255,0.5)'; circ(-0.31, -0.85, 0.045); ctx.fill(); circ(0.23, -0.85, 0.045); ctx.fill();
      // 팀 컬러 휘장 (가슴)
      uRR(-0.11, -0.8, 0.22, 0.42, 0.05, lg(-0.11, -0.8, 0.11, -0.38, [[0, hexShade(TC[team], 35)], [1, TCD[team]]]), 0.05);
      ctx.fillStyle = '#fff7dc'; rr(-0.032, -0.75, 0.064, 0.3, 0.02); ctx.fill(); rr(-0.085, -0.64, 0.17, 0.06, 0.02); ctx.fill();
      // 허리 벨트
      uRR(-0.27, -0.44, 0.54, 0.1, 0.04, '#6b4224', 0.05);
      uRR(-0.06, -0.455, 0.12, 0.13, 0.03, '#f6c453', 0.04, '#7a4a10');
      // 머리 (투구 + 바이저 + 깃털)
      uCirc(0, -1.06, 0.245, lg(-0.2, -1.3, 0.2, -0.85, [[0, '#ffffff'], [0.45, '#c9d5e4'], [1, '#7c8aa0']]), 0.06);
      // 투구 정수리 하이라이트
      ctx.fillStyle = 'rgba(255,255,255,0.65)'; ell(-0.08, -1.2, 0.1, 0.055); ctx.fill();
      // 바이저 틈
      uRR(-0.17, -1.08, 0.34, 0.095, 0.045, '#16202e', 0.04);
      // 바이저 눈빛
      ctx.fillStyle = '#cbd5e1'; rr(-0.11, -1.055, 0.07, 0.04, 0.02); ctx.fill(); rr(0.04, -1.055, 0.07, 0.04, 0.02); ctx.fill();
      // 턱 가리개
      uRR(-0.13, -0.95, 0.26, 0.1, 0.04, '#9fb0c6', 0.045);
      // 팀 컬러 깃털
      ctx.beginPath(); ctx.moveTo(-0.02, -1.3); ctx.quadraticCurveTo(-0.34, -1.56, -0.2, -1.7); ctx.quadraticCurveTo(-0.02, -1.5, 0.1, -1.3); ctx.closePath();
      uInk(lg(-0.3, -1.7, 0.1, -1.3, [[0, tcl], [1, tc]]), 0.05);
      // ---- 방패 (앞쪽 왼팔)
      ctx.save();
      ctx.translate(-0.25 + swing * 0.06, -0.58);
      ctx.rotate(-0.1 + swing * 0.15);
      ctx.beginPath(); ctx.moveTo(-0.2, -0.25); ctx.lineTo(0.2, -0.25); ctx.lineTo(0.2, 0.06); ctx.quadraticCurveTo(0.18, 0.26, 0, 0.36); ctx.quadraticCurveTo(-0.18, 0.26, -0.2, 0.06); ctx.closePath();
      uInk(lg(-0.2, -0.25, 0.2, 0.36, [[0, hexShade(TC[team], 55)], [0.45, TC[team]], [1, TCD[team]]]), 0.06);
      // 금테두리
      ctx.strokeStyle = '#ffd75e'; ctx.lineWidth = 0.055;
      ctx.beginPath(); ctx.moveTo(-0.14, -0.19); ctx.lineTo(0.14, -0.19); ctx.lineTo(0.14, 0.05); ctx.quadraticCurveTo(0.12, 0.2, 0, 0.27); ctx.quadraticCurveTo(-0.12, 0.2, -0.14, 0.05); ctx.closePath(); ctx.stroke();
      // 십자 문장
      ctx.fillStyle = '#fff8e0'; rr(-0.04, -0.17, 0.08, 0.36, 0.02); ctx.fill(); rr(-0.13, -0.06, 0.26, 0.085, 0.02); ctx.fill();
      ctx.strokeStyle = 'rgba(120,80,20,0.5)'; ctx.lineWidth = 0.02; rr(-0.04, -0.17, 0.08, 0.36, 0.02); ctx.stroke(); rr(-0.13, -0.06, 0.26, 0.085, 0.02); ctx.stroke();
      // 광택
      ctx.fillStyle = 'rgba(255,255,255,0.35)'; ell(-0.1, -0.15, 0.06, 0.045); ctx.fill();
      ctx.restore();
      // ---- 검을 든 팔
      ctx.save();
      ctx.translate(0.24, -0.76);
      ctx.rotate(-0.25 + swing * 1.0);
      uArm(0, 0, 0.25, 0.28, 0.14, '#b9c6d8', 0.055);
      uCirc(0.1, 0.27, 0.075, '#f2c79b', 0.05);
      ctx.restore();
      uSword(0.34, -0.52, 0.45 - swing * 1.75, 0.7, 0.13, [[0, '#ffffff'], [0.5, '#dbe4f0'], [1, '#8d9bb0']], '#f6c453');
      return;
    }

    if (id === 'archers') {
      // ---- 궁수: 초록 후드 망토 + 가죽 조끼 + 화살통 + 활
      // 화살통 (뒤)
      ctx.save(); ctx.translate(-0.16, -0.66); ctx.rotate(0.5);
      uRR(-0.07, -0.2, 0.14, 0.42, 0.05, '#8a5527', 0.05);
      for (let i = 0; i < 3; i++) uPoly([[i * 0.045 - 0.04, -0.2], [i * 0.045 - 0.025, -0.4], [i * 0.045 - 0.01, -0.2]], i % 2 ? '#f87171' : '#f8fafc', 0.035);
      ctx.restore();
      // 망토
      poly([[-0.2, -0.8], [-0.42, -0.3], [-0.34, -0.06 - swing * 0.03], [-0.12, -0.2], [-0.06, -0.78]]);
      uInk(lg(-0.42, 0, 0, 0, [[0, '#2f6b42'], [1, '#4b9a62']]), 0.055);
      uLegs(walking, '#6b5a42', '#3f2b1c', 0.33);
      // 조끼
      uRR(-0.2, -0.82, 0.4, 0.48, 0.13, lg(-0.2, -0.82, 0.2, -0.34, [[0, '#3f8f5a'], [0.6, '#2f7348'], [1, '#1f5232']]), 0.06);
      // 가죽 벨트 + 팀 색 띠
      uRR(-0.21, -0.44, 0.42, 0.09, 0.04, '#6b4224', 0.045);
      uRR(-0.05, -0.445, 0.1, 0.1, 0.03, '#f6c453', 0.035, '#7a4a10');
      uRR(-0.2, -0.72, 0.4, 0.08, 0.04, tc, 0.04);
      // 머리
      uCirc(0, -0.97, 0.19, lg(-0.15, -1.12, 0.15, -0.82, [[0, '#ffe2c0'], [0.6, '#f2c79b'], [1, '#d9a270']]), 0.055);
      // 후드
      ctx.beginPath(); ctx.arc(0, -1.0, 0.235, Math.PI * 0.9, Math.PI * 2.1); ctx.lineTo(0.19, -0.94); ctx.quadraticCurveTo(0.05, -1.08, -0.05, -1.06); ctx.quadraticCurveTo(-0.15, -1.04, -0.2, -0.92); ctx.closePath();
      uInk(lg(-0.24, -1.2, 0.2, -0.9, [[0, '#56a86c'], [1, '#2d6e45']]), 0.055);
      // 앞머리 (금발)
      ctx.beginPath(); ctx.moveTo(-0.16, -1.04); ctx.quadraticCurveTo(0.0, -1.16, 0.16, -1.04); ctx.quadraticCurveTo(0.08, -1.08, 0.02, -1.0); ctx.quadraticCurveTo(-0.06, -1.09, -0.16, -1.04); ctx.closePath();
      ctx.fillStyle = '#f0c96a'; ctx.fill(); strokeInk(0.035);
      // 땋은 머리
      uEll(-0.19, -0.78, 0.055, 0.14, '#f0c96a', 0.04);
      // 눈
      uEye(-0.065, -0.975, 0.03); uEye(0.07, -0.975, 0.03); uGlint(-0.073, -0.985, 0.012); uGlint(0.062, -0.985, 0.012);
      // 볼터치
      ctx.fillStyle = 'rgba(244,114,114,0.45)'; circ(-0.11, -0.92, 0.035); ctx.fill(); circ(0.11, -0.92, 0.035); ctx.fill();
      // 활 (앞손)
      const bx = 0.3, by = -0.56;
      ctx.strokeStyle = INK; ctx.lineWidth = 0.115; ctx.lineCap = 'round';
      ctx.beginPath(); ctx.arc(bx, by, 0.36, -1.25 - swing * 0.1, 1.25 - swing * 0.1); ctx.stroke();
      ctx.strokeStyle = '#a66a35'; ctx.lineWidth = 0.07;
      ctx.beginPath(); ctx.arc(bx, by, 0.36, -1.25 - swing * 0.1, 1.25 - swing * 0.1); ctx.stroke();
      ctx.fillStyle = '#e0a34a'; ctx.beginPath(); ctx.arc(bx, by, 0.36, -0.45, 0.45); ctx.lineTo(bx + 0.36 * Math.cos(0.45) - 0.06, by + 0.36 * Math.sin(0.45) - 0.03); ctx.closePath(); ctx.fill();
      // 활시위 + 화살
      const sx = bx + 0.36 * Math.cos(1.25), sy = by + 0.36 * Math.sin(1.25);
      const pull = swing * 0.18;
      ctx.strokeStyle = 'rgba(255,255,255,0.9)'; ctx.lineWidth = 0.03;
      ctx.beginPath(); ctx.moveTo(sx, sy - 0.03); ctx.lineTo(bx + 0.02 - pull, by); ctx.lineTo(sx, by + 0.36 * Math.sin(1.25) + 0.03); ctx.stroke();
      if (swing > 0.1 || o.attackT > 0) {
        ctx.strokeStyle = '#e2cba0'; ctx.lineWidth = 0.045; ctx.beginPath(); ctx.moveTo(bx + 0.02 - pull, by); ctx.lineTo(bx + 0.5, by); ctx.stroke();
        uPoly([[bx + 0.58, by], [bx + 0.46, by - 0.055], [bx + 0.46, by + 0.055]], '#e2e8f0', 0.035);
      }
      // 팔
      uArm(0.17, -0.72, 0.65, 0.26, 0.115, '#3f8f5a', 0.05);
      uCirc(0.34, -0.58, 0.062, '#f2c79b', 0.045);
      return;
    }

    if (id === 'minipekka') {
      // ---- 미니 P.E.K.K.A: 다크 스틸 중갑 + 뿔 투구 + 청록 발광 눈 + 거대 블레이드
      // 낡은 망토
      poly([[-0.22, -0.9], [-0.5, -0.4], [-0.38, -0.02 - swing * 0.03], [-0.1, -0.16], [-0.02, -0.86]]);
      uInk(lg(-0.5, 0, 0, 0, [[0, '#141b29'], [1, '#2c3550']]), 0.055);
      uLegs(walking, '#3a4258', '#1b2130', 0.34, 0.15);
      // 몸통
      uRR(-0.3, -0.96, 0.6, 0.6, 0.16, lg(-0.3, -0.96, 0.3, -0.36, [[0, '#6f7d95'], [0.4, '#465269'], [1, '#242c3e']]), 0.06);
      // 가슴 팀 컬러 띠 + 청록 코어
      uRR(-0.31, -0.72, 0.62, 0.1, 0.04, tc, 0.045);
      const core = rg(0, -0.5, 0.01, 0, -0.5, 0.17, [[0, '#e0fbff'], [0.4, '#67e8f9'], [1, 'rgba(34,211,238,0)']]);
      ctx.fillStyle = core; circ(0, -0.5, 0.17); ctx.fill();
      uCirc(0, -0.5, 0.06, '#a5f3fc', 0.035, '#0e7490');
      // 어깨 갑판 (가시)
      for (const sx of [-1, 1]) {
        uCirc(sx * 0.3, -0.9, 0.155, lg(sx * 0.15 - 0.2, -1.05, sx * 0.3 + 0.2, -0.75, [[0, '#7c8aa2'], [1, '#2b3448']]), 0.055);
        uPoly([[sx * 0.33, -1.04], [sx * 0.5, -1.24], [sx * 0.42, -0.98]], '#cfd8e6', 0.045);
        ctx.fillStyle = tc; rr(sx * 0.3 - 0.12, -0.92, 0.24, 0.05, 0.02); ctx.fill();
      }
      // 허리
      uRR(-0.3, -0.46, 0.6, 0.09, 0.04, '#1c2230', 0.045);
      // 머리(투구)
      uCirc(0, -1.14, 0.255, lg(-0.2, -1.4, 0.2, -0.9, [[0, '#8c9ab2'], [0.45, '#4e5a70'], [1, '#20283a']]), 0.06);
      // 뿔 (좌우)
      uPoly([[-0.16, -1.3], [-0.46, -1.62], [-0.08, -1.38]], lg(-0.46, -1.6, -0.08, -1.3, [[0, '#f8fafc'], [1, '#94a3b8']]), 0.05);
      uPoly([[0.16, -1.3], [0.46, -1.62], [0.08, -1.38]], lg(0.08, -1.3, 0.46, -1.6, [[1, '#f8fafc'], [0, '#94a3b8']]), 0.05);
      // 얼굴 판 + 발광 눈
      uRR(-0.17, -1.22, 0.34, 0.17, 0.07, '#141a26', 0.045);
      ctx.save();
      ctx.shadowColor = '#67e8f9'; ctx.shadowBlur = 0.28;
      ctx.fillStyle = '#a5f3fc';
      rr(-0.13, -1.17, 0.11, 0.06, 0.03); ctx.fill(); rr(0.02, -1.17, 0.11, 0.06, 0.03); ctx.fill();
      ctx.restore();
      // 허리 천
      uRR(-0.2, -0.4, 0.4, 0.12, 0.04, TCD[team], 0.045);
      // ---- 거대 블레이드
      ctx.save();
      ctx.translate(0.26, -0.82);
      ctx.rotate(-0.35 + swing * 1.55);
      uArm(0, 0, 0.1, 0.3, 0.15, '#3c475d', 0.055);
      ctx.restore();
      ctx.save();
      ctx.translate(0.36, -0.56);
      ctx.rotate(0.5 - swing * 2.0);
      uRR(-0.05, 0.06, 0.1, 0.28, 0.04, '#2a3040', 0.05);
      // 대형 클리버
      poly([[-0.15, 0.06], [-0.19, -0.68], [0.02, -1.02], [0.24, -0.72], [0.17, 0.06]]);
      uInk(lg(-0.19, 0, 0.24, 0, [[0, '#e6ecf5'], [0.35, '#8f9cb2'], [0.75, '#4a5570'], [1, '#2a3245']]), 0.06);
      // 발광 날
      ctx.save(); ctx.shadowColor = '#22d3ee'; ctx.shadowBlur = 0.3;
      ctx.strokeStyle = '#67e8f9'; ctx.lineWidth = 0.06; ctx.lineCap = 'round';
      ctx.beginPath(); ctx.moveTo(-0.14, -0.02); ctx.lineTo(-0.16, -0.66); ctx.lineTo(0.02, -0.95); ctx.stroke();
      ctx.restore();
      // 룬 문양
      ctx.strokeStyle = 'rgba(165,243,252,0.85)'; ctx.lineWidth = 0.035; ctx.lineJoin = 'round';
      ctx.beginPath(); ctx.moveTo(0.02, -0.28); ctx.lineTo(0.11, -0.42); ctx.lineTo(0.02, -0.56); ctx.lineTo(-0.07, -0.42); ctx.closePath(); ctx.stroke();
      ctx.restore();
      return;
    }

    if (id === 'wizard') {
      // ---- 마법사: 보라 로브 + 뾰족 모자 + 불꽃 지팡이
      // 로브 (아래로 퍼짐)
      ctx.beginPath(); ctx.moveTo(-0.22, -0.84); ctx.quadraticCurveTo(-0.34, -0.4, -0.36 + swing * 0.03, -0.02); ctx.quadraticCurveTo(0, 0.05, 0.36 - swing * 0.03, -0.02); ctx.quadraticCurveTo(0.34, -0.4, 0.22, -0.84); ctx.closePath();
      uInk(lg(-0.36, -0.8, 0.36, -0.05, [[0, '#a78bfa'], [0.4, '#7c3aed'], [0.8, '#4c1d95'], [1, '#2e1065']]), 0.06);
      // 로브 팀 컬러 띠 + 금장
      uRR(-0.31, -0.2, 0.62, 0.085, 0.035, tc, 0.045);
      ctx.fillStyle = '#f6c453'; rr(-0.3, -0.115, 0.6, 0.045, 0.02); ctx.fill();
      // 앞 여밈
      ctx.strokeStyle = 'rgba(30,10,60,0.5)'; ctx.lineWidth = 0.04; ctx.beginPath(); ctx.moveTo(0, -0.8); ctx.lineTo(0, -0.1); ctx.stroke();
      // 별 장식
      for (const [sx, sy] of [[-0.18, -0.45], [0.16, -0.58], [-0.08, -0.14], [0.2, -0.25]]) { ctx.fillStyle = '#fde68a'; circ(sx, sy, 0.035); ctx.fill(); }
      // 팔 (소매)
      uArm(0.2, -0.72, -0.6 + swing * 0.35, 0.3, 0.16, '#7c3aed', 0.055);
      // 지팡이
      ctx.save();
      ctx.translate(0.43, -0.34);
      ctx.rotate(-0.06 + swing * 0.28);
      uRR(-0.04, -0.86, 0.08, 1.05, 0.035, lg(-0.04, 0, 0.04, 0, [[0, '#b07a45'], [1, '#6b4224']]), 0.05);
      // 금장 나선
      ctx.strokeStyle = '#f6c453'; ctx.lineWidth = 0.045;
      ctx.beginPath(); ctx.moveTo(-0.045, -0.34); ctx.quadraticCurveTo(0.06, -0.42, -0.045, -0.5); ctx.quadraticCurveTo(0.06, -0.58, -0.045, -0.66); ctx.stroke();
      // 불꽃 오브 + 빛무리
      const pl = 0.75 + 0.25 * Math.sin(time * 7);
      const gl = rg(0, -1.02, 0.02, 0, -1.02, 0.44, [[0, 'rgba(255,247,204,' + (0.95 * pl) + ')'], [0.35, 'rgba(251,146,60,' + (0.75 * pl) + ')'], [1, 'rgba(239,68,68,0)']]);
      ctx.fillStyle = gl; circ(0, -1.02, 0.44); ctx.fill();
      uCirc(0, -1.02, 0.13, rg(-0.04, -1.07, 0.01, 0, -1.02, 0.15, [[0, '#fffbe6'], [0.5, '#fdba74'], [1, '#f97316']]), 0.045, '#9a3412');
      // 작은 불티
      for (let i = 0; i < 2; i++) {
        const ph = (time * 1.4 + i * 0.5) % 1;
        ctx.fillStyle = 'rgba(253,186,116,' + (1 - ph) + ')';
        circ(Math.sin(time * 5 + i * 2.4) * 0.1, -1.2 - ph * 0.3, 0.035 * (1 - ph * 0.5)); ctx.fill();
      }
      ctx.restore();
      // 고깔모자 + 얼굴
      uCirc(0, -1.06, 0.2, lg(-0.15, -1.22, 0.15, -0.9, [[0, '#ffe2c0'], [0.6, '#f2c79b'], [1, '#d9a270']]), 0.055);
      // 수염
      poly([[-0.17, -1.0], [0, -0.62], [0.17, -1.0], [0.08, -1.02], [0, -0.9], [-0.08, -1.02]]);
      uInk(lg(0, -1.0, 0, -0.62, [[0, '#fdba74'], [1, '#ea580c']]), 0.05);
      // 눈 + 눈썹
      uEye(-0.07, -1.08, 0.03); uEye(0.07, -1.08, 0.03); uGlint(-0.078, -1.09, 0.012); uGlint(0.062, -1.09, 0.012);
      ctx.strokeStyle = '#ea580c'; ctx.lineWidth = 0.05; ctx.lineCap = 'round';
      ctx.beginPath(); ctx.moveTo(-0.13, -1.15); ctx.lineTo(-0.03, -1.12); ctx.moveTo(0.13, -1.15); ctx.lineTo(0.03, -1.12); ctx.stroke();
      // 모자
      ctx.beginPath(); ctx.moveTo(-0.3, -1.2); ctx.quadraticCurveTo(-0.12, -1.36, 0.06, -1.62); ctx.quadraticCurveTo(0.2, -1.78, 0.34, -1.62); ctx.quadraticCurveTo(0.16, -1.58, 0.1, -1.46); ctx.quadraticCurveTo(0.24, -1.36, 0.3, -1.2); ctx.closePath();
      uInk(lg(-0.3, -1.4, 0.3, -1.2, [[0, '#a78bfa'], [0.5, '#7c3aed'], [1, '#4c1d95']]), 0.06);
      // 모자 챙 + 금띠
      uRR(-0.34, -1.27, 0.68, 0.1, 0.045, '#5b21b6', 0.055);
      uRR(-0.3, -1.26, 0.6, 0.06, 0.025, '#f6c453', 0.03, '#8a4b0c');
      uCirc(0.02, -1.23, 0.055, '#f6c453', 0.035, '#8a4b0c');
      return;
    }

    if (id === 'valkyrie') {
      // ---- 발키리: 오렌지색 머리 + 날개 투구 + 철갑 + 대형 양날 도끼
      // 뒤로 흩날리는 머리카락
      ctx.beginPath(); ctx.moveTo(-0.1, -1.1); ctx.quadraticCurveTo(-0.46, -0.9, -0.4 - swing * 0.08, -0.38); ctx.quadraticCurveTo(-0.26, -0.5, -0.14, -0.78); ctx.closePath();
      uInk(lg(-0.4, -1, -0.1, -0.4, [[0, '#fbbf24'], [0.6, '#f59e0b'], [1, '#b45309']]), 0.055);
      // 스커트 (오렌지 가죽)
      uPoly([[-0.24, -0.46], [0.24, -0.46], [0.3 + walking * 0.02, -0.16], [0, -0.1], [-0.3 - walking * 0.02, -0.16]], lg(-0.3, -0.4, 0.3, -0.1, [[0, '#fb923c'], [0.6, '#ea580c'], [1, '#9a3412']]), 0.06);
      uLegs(walking, '#5a4634', '#2f1f14', 0.3, 0.21);
      // 흉갑
      uRR(-0.24, -0.84, 0.48, 0.42, 0.14, lg(-0.24, -0.86, 0.24, -0.4, [[0, '#f6f9ff'], [0.4, '#c2cfdf'], [0.8, '#8593a8'], [1, '#5a687d']]), 0.06);
      // 팀 컬러 허리띠 + 흉갑 장식
      uRR(-0.25, -0.49, 0.5, 0.1, 0.04, tc, 0.045);
      uRR(-0.05, -0.5, 0.1, 0.12, 0.03, '#f6c453', 0.035, '#7a4a10');
      // 어깨
      uCirc(-0.27, -0.78, 0.13, lg(-0.4, -0.9, -0.15, -0.68, [[0, '#e8eef8'], [1, '#7c8aa0']]), 0.055);
      uCirc(0.27, -0.78, 0.13, lg(0.15, -0.9, 0.4, -0.68, [[0, '#e8eef8'], [1, '#7c8aa0']]), 0.055);
      // 머리
      uCirc(0, -1.02, 0.2, lg(-0.15, -1.18, 0.15, -0.86, [[0, '#ffe2c0'], [0.6, '#f2c79b'], [1, '#d9a270']]), 0.055);
      // 앞머리
      ctx.beginPath(); ctx.moveTo(-0.2, -1.06); ctx.quadraticCurveTo(-0.04, -1.26, 0.14, -1.14); ctx.quadraticCurveTo(0.06, -1.1, -0.02, -1.02); ctx.quadraticCurveTo(-0.08, -1.1, -0.2, -1.06); ctx.closePath();
      ctx.fillStyle = '#fbbf24'; ctx.fill(); strokeInk(0.035);
      // 날개 투구
      ctx.beginPath(); ctx.arc(0, -1.06, 0.225, Math.PI * 1.05, Math.PI * 1.95); ctx.lineTo(0.16, -1.08); ctx.quadraticCurveTo(0, -1.2, -0.16, -1.08); ctx.closePath();
      uInk(lg(-0.2, -1.3, 0.2, -1.06, [[0, '#ffffff'], [0.5, '#c2cfdf'], [1, '#7c8aa0']]), 0.055);
      // 작은 날개 장식
      uPoly([[-0.2, -1.16], [-0.42, -1.36], [-0.34, -1.12], [-0.44, -1.04]], '#e8eef8', 0.045);
      uPoly([[0.2, -1.16], [0.42, -1.36], [0.34, -1.12], [0.44, -1.04]], '#e8eef8', 0.045);
      // 눈
      uEye(-0.07, -1.0, 0.03); uEye(0.07, -1.0, 0.03); uGlint(-0.078, -1.01, 0.012); uGlint(0.062, -1.01, 0.012);
      // ---- 대형 양날 도끼 (회전 베기: swing 따라 크게 회전)
      ctx.save();
      ctx.translate(0.26, -0.72);
      ctx.rotate(-0.4 + swing * 3.4);
      uArm(0, 0, 0.15, 0.3, 0.14, '#e8eef8', 0.055);
      ctx.translate(0.16, 0.26);
      // 자루
      uRR(-0.05, -0.86, 0.1, 1.02, 0.04, lg(-0.05, 0, 0.05, 0, [[0, '#b07a45'], [1, '#6b4224']]), 0.055);
      // 양날 도끼날
      for (const s of [-1, 1]) {
        ctx.beginPath(); ctx.moveTo(s * 0.04, -0.82); ctx.quadraticCurveTo(s * 0.52, -0.92, s * 0.48, -0.42); ctx.quadraticCurveTo(s * 0.28, -0.54, s * 0.04, -0.5); ctx.closePath();
        uInk(lg(s * 0.05, -0.9, s * 0.5, -0.45, [[0, '#ffffff'], [0.5, '#cfd9e7'], [1, '#8494aa']]), 0.055);
        // 날 하이라이트
        ctx.strokeStyle = 'rgba(255,255,255,0.85)'; ctx.lineWidth = 0.045;
        ctx.beginPath(); ctx.moveTo(s * 0.12, -0.76); ctx.quadraticCurveTo(s * 0.42, -0.82, s * 0.42, -0.5); ctx.stroke();
      }
      uCirc(0, -0.9, 0.075, '#f6c453', 0.045, '#8a4b0c');
      ctx.restore();
      return;
    }

    if (id === 'musketeer') {
      // ---- 머스킷병: 보라 코트 + 삼각모 + 긴 머스킷
      // 코트 자락 (뒤)
      uPoly([[-0.18, -0.5], [0.16, -0.5], [0.26, -0.12], [-0.28 - walking * 0.03, -0.14]], lg(-0.28, -0.5, 0.26, -0.1, [[0, '#a855f7'], [0.6, '#7e22ce'], [1, '#4c1d95']]), 0.055);
      uLegs(walking, '#4b3a2c', '#2b1d13', 0.3, 0.2);
      // 코트 상체
      uRR(-0.22, -0.84, 0.44, 0.46, 0.13, lg(-0.22, -0.84, 0.22, -0.4, [[0, '#c084fc'], [0.45, '#9333ea'], [1, '#581c87']]), 0.06);
      // 금단추 + 팀 컬러 넥타이/스카프
      ctx.fillStyle = '#fde047'; circ(-0.03, -0.72, 0.035); ctx.fill(); circ(-0.03, -0.6, 0.035); ctx.fill(); circ(-0.03, -0.48, 0.035); ctx.fill();
      uRR(-0.21, -0.84, 0.42, 0.08, 0.035, tc, 0.04);
      // 벨트 + 탄약 주머니
      uRR(-0.23, -0.43, 0.46, 0.09, 0.04, '#6b4224', 0.045);
      uRR(0.15, -0.42, 0.13, 0.15, 0.045, '#8a5527', 0.045);
      // 머리
      uCirc(0, -1.0, 0.19, lg(-0.15, -1.15, 0.15, -0.85, [[0, '#ffe2c0'], [0.6, '#f2c79b'], [1, '#d9a270']]), 0.055);
      // 갈색 머리 (땋은머리)
      ctx.beginPath(); ctx.arc(0, -1.04, 0.2, Math.PI * 0.95, Math.PI * 2.05); ctx.quadraticCurveTo(0.02, -1.14, -0.1, -1.06); ctx.closePath();
      ctx.fillStyle = '#7c4a21'; ctx.fill(); strokeInk(0.04);
      uEll(-0.2, -0.82, 0.06, 0.16, '#7c4a21', 0.045);
      uEye(-0.065, -0.995, 0.03); uEye(0.07, -0.995, 0.03); uGlint(-0.073, -1.005, 0.012); uGlint(0.062, -1.005, 0.012);
      // 삼각모 (트라이콘)
      ctx.beginPath(); ctx.moveTo(-0.34, -1.14); ctx.quadraticCurveTo(-0.12, -1.42, 0.14, -1.34); ctx.quadraticCurveTo(0.36, -1.28, 0.3, -1.12); ctx.quadraticCurveTo(0, -1.24, -0.34, -1.14); ctx.closePath();
      uInk(lg(-0.34, -1.3, 0.3, -1.1, [[0, '#4c1d95'], [0.5, '#2e1065'], [1, '#1a0a3a']]), 0.055);
      // 금테두리
      ctx.strokeStyle = '#f6c453'; ctx.lineWidth = 0.045; ctx.lineCap = 'round';
      ctx.beginPath(); ctx.moveTo(-0.3, -1.15); ctx.quadraticCurveTo(0, -1.25, 0.28, -1.13); ctx.stroke();
      // 팀 컬러 깃털
      uPoly([[0.16, -1.32], [0.48, -1.56], [0.3, -1.26]], tc, 0.045);
      // ---- 머스킷 (발사 시 반동)
      ctx.save();
      ctx.translate(0.2, -0.66);
      ctx.rotate(-0.28 - swing * 0.14);
      ctx.translate(-swing * 0.08, 0);
      // 개머리판(나무)
      uPoly([[-0.08, 0.02], [0.16, 0.1], [0.14, -1.02], [0.04, -1.04]], lg(0.04, 0, 0.16, 0, [[0, '#b07a45'], [1, '#6b4224']]), 0.055);
      // 총열
      uRR(0.09, -1.18, 0.1, 0.62, 0.04, lg(0.09, 0, 0.19, 0, [[0, '#e8eef8'], [0.5, '#8b97ab'], [1, '#3f4858']]), 0.05);
      uRR(0.075, -1.24, 0.13, 0.1, 0.04, '#cbd5e1', 0.045);
      // 황동 띠
      ctx.fillStyle = '#f6c453'; rr(0.085, -0.86, 0.12, 0.06, 0.02); ctx.fill();
      // 방아쇠 고리
      ctx.strokeStyle = INK; ctx.lineWidth = 0.04; circ(0.1, -0.36, 0.07); ctx.stroke();
      // 총구 연기 (공격 순간)
      if (swing > 0.25) {
        ctx.fillStyle = 'rgba(241,245,249,' + (swing * 0.85) + ')';
        circ(0.14, -1.34 - swing * 0.1, 0.1 * swing + 0.04); ctx.fill();
        ctx.fillStyle = 'rgba(253,224,71,' + (swing * 0.95) + ')';
        circ(0.14, -1.28, 0.09 * swing + 0.02); ctx.fill();
        circ(0.2, -1.38 - swing * 0.12, 0.06 * swing); ctx.fill();
      }
      ctx.restore();
      // 팔
      uArm(0.18, -0.72, 0.9, 0.24, 0.125, '#9333ea', 0.055);
      uCirc(0.32, -0.64, 0.065, '#f2c79b', 0.045);
      return;
    }

    if (id === 'speargoblins') {
      // ---- 스피어 고블린: 초록 피부 + 뾰족 귀 + 창
      uLegs(walking, '#4a6b3a', '#2b1d13', 0.27, 0.15);
      // 허리 천 (팀 컬러)
      uRR(-0.17, -0.38, 0.34, 0.12, 0.04, TCD[team], 0.045);
      // 몸통 (가죽 조끼)
      uRR(-0.19, -0.72, 0.38, 0.36, 0.11, lg(-0.19, -0.72, 0.19, -0.36, [[0, '#a16207'], [0.6, '#7c4a0c'], [1, '#4a2a06']]), 0.055);
      // 팀 컬러 멜빵
      ctx.strokeStyle = TC[team]; ctx.lineWidth = 0.06; ctx.beginPath(); ctx.moveTo(-0.14, -0.7); ctx.lineTo(0.14, -0.4); ctx.stroke();
      // 머리 (크고 귀가 뾰족)
      uPoly([[-0.17, -0.9], [-0.46, -1.06], [-0.18, -0.8]], '#3f9a5c', 0.055);
      uPoly([[0.17, -0.9], [0.46, -1.06], [0.18, -0.8]], '#3f9a5c', 0.055);
      uCirc(0, -0.9, 0.2, lg(-0.14, -1.04, 0.14, -0.74, [[0, '#a7f3c0'], [0.5, '#6ee7a0'], [1, '#34a35e']]), 0.055);
      // 코 (길쭉)
      uPoly([[0.02, -0.92], [0.16, -0.86], [0.03, -0.81]], '#57c27e', 0.045);
      // 눈 (노랑)
      uEll(-0.075, -0.95, 0.05, 0.062, '#fde047', 0.035);
      uEll(0.06, -0.95, 0.05, 0.062, '#fde047', 0.035);
      uEye(-0.07, -0.95, 0.022, '#7f1d1d'); uEye(0.065, -0.95, 0.022, '#7f1d1d');
      // 이빨 미소
      ctx.strokeStyle = INK; ctx.lineWidth = 0.035; ctx.beginPath(); ctx.moveTo(-0.07, -0.81); ctx.quadraticCurveTo(0, -0.76, 0.08, -0.81); ctx.stroke();
      uPoly([[0.0, -0.81], [0.02, -0.75], [0.04, -0.8]], '#ffffff', 0.025);
      // 창
      ctx.save();
      ctx.translate(0.26, -0.5);
      ctx.rotate(-0.55 + swing * 0.9);
      uRR(-0.035, -0.92, 0.07, 1.15, 0.03, lg(-0.035, 0, 0.035, 0, [[0, '#c08a50'], [1, '#6b4224']]), 0.05);
      uPoly([[0, -1.2], [0.13, -0.94], [0, -0.86], [-0.13, -0.94]], lg(-0.13, 0, 0.13, 0, [[0, '#f8fafc'], [1, '#94a3b8']]), 0.05);
      // 밧줄 감기
      ctx.strokeStyle = '#e2bd7a'; ctx.lineWidth = 0.04; ctx.beginPath(); ctx.moveTo(-0.05, -0.89); ctx.lineTo(0.05, -0.84); ctx.moveTo(-0.05, -0.83); ctx.lineTo(0.05, -0.78); ctx.stroke();
      ctx.restore();
      // 팔
      uArm(0.15, -0.64, 0.55, 0.22, 0.105, '#57c27e', 0.05);
      uCirc(0.26, -0.52, 0.06, '#6ee7a0', 0.045);
      return;
    }

    if (id === 'barbarians') {
      // ---- 바바리안: 금발 폭발머리 + 콧수염 + 맨몸 + 브로드소드
      uLegs(walking, '#5a3d26', '#2f1d11', 0.33, 0.19);
      // 킬트 (팀 컬러)
      uPoly([[-0.24, -0.46], [0.24, -0.46], [0.28, -0.2], [0, -0.14], [-0.28, -0.2]], lg(-0.28, -0.45, 0.28, -0.15, [[0, hexShade(TC[team], 30)], [1, TCD[team]]]), 0.055);
      // 맨몸 상체
      uRR(-0.27, -0.88, 0.54, 0.46, 0.15, lg(-0.27, -0.9, 0.27, -0.4, [[0, '#ffd6ad'], [0.5, '#f2c79b'], [1, '#c98a5c']]), 0.06);
      // 가슴 근육선 + 식스팩 힌트
      ctx.strokeStyle = 'rgba(140,80,40,0.5)'; ctx.lineWidth = 0.035; ctx.lineCap = 'round';
      ctx.beginPath(); ctx.moveTo(0, -0.84); ctx.lineTo(0, -0.5); ctx.moveTo(-0.13, -0.66); ctx.quadraticCurveTo(0, -0.6, 0.13, -0.66); ctx.moveTo(-0.1, -0.54); ctx.lineTo(0.1, -0.54); ctx.stroke();
      // 가죽 멜빵 + 팀 컬러 팔찌
      ctx.strokeStyle = '#7c4a21'; ctx.lineWidth = 0.09; ctx.beginPath(); ctx.moveTo(-0.22, -0.84); ctx.lineTo(0.16, -0.44); ctx.stroke();
      ctx.strokeStyle = INK; ctx.lineWidth = 0.025; ctx.beginPath(); ctx.moveTo(-0.25, -0.87); ctx.lineTo(0.19, -0.43); ctx.stroke();
      // 머리
      uCirc(0, -1.05, 0.2, lg(-0.15, -1.2, 0.15, -0.9, [[0, '#ffe2c0'], [0.6, '#f2c79b'], [1, '#d9a270']]), 0.055);
      // 금발 폭발 머리
      ctx.beginPath(); ctx.moveTo(-0.24, -1.08); ctx.lineTo(-0.3, -1.32); ctx.lineTo(-0.14, -1.24); ctx.lineTo(-0.08, -1.42); ctx.lineTo(0.04, -1.26); ctx.lineTo(0.16, -1.4); ctx.lineTo(0.18, -1.2); ctx.lineTo(0.3, -1.22); ctx.lineTo(0.22, -1.04); ctx.quadraticCurveTo(0, -1.2, -0.24, -1.08); ctx.closePath();
      uInk(lg(-0.2, -1.4, 0.2, -1.05, [[0, '#fde68a'], [0.5, '#fbbf24'], [1, '#d97706']]), 0.055);
      // 큰 콧수염
      ctx.beginPath(); ctx.moveTo(0, -0.98); ctx.quadraticCurveTo(-0.1, -1.04, -0.2, -0.94); ctx.quadraticCurveTo(-0.12, -0.88, 0, -0.94); ctx.quadraticCurveTo(0.12, -0.88, 0.2, -0.94); ctx.quadraticCurveTo(0.1, -1.04, 0, -0.98); ctx.closePath();
      ctx.fillStyle = '#fbbf24'; ctx.fill(); strokeInk(0.04);
      // 눈 + 눈썹
      uEye(-0.07, -1.07, 0.032); uEye(0.07, -1.07, 0.032); uGlint(-0.078, -1.08, 0.012); uGlint(0.062, -1.08, 0.012);
      ctx.strokeStyle = '#b45309'; ctx.lineWidth = 0.055; ctx.lineCap = 'round';
      ctx.beginPath(); ctx.moveTo(-0.14, -1.15); ctx.lineTo(-0.02, -1.1); ctx.moveTo(0.14, -1.15); ctx.lineTo(0.02, -1.1); ctx.stroke();
      // ---- 브로드소드
      ctx.save();
      ctx.translate(0.25, -0.74);
      ctx.rotate(-0.3 + swing * 1.05);
      uArm(0, 0, 0.15, 0.26, 0.13, '#f2c79b', 0.055);
      uRR(-0.07, 0.2, 0.13, 0.07, 0.03, tc, 0.04);
      ctx.restore();
      uSword(0.35, -0.5, 0.5 - swing * 1.85, 0.62, 0.16, [[0, '#ffffff'], [0.5, '#dbe4f0'], [1, '#8d9bb0']], '#b45309');
      return;
    }

    // 기본 (알 수 없는 유닛): 기사 폴백
    uLegs(walking, '#8f9bb0', '#3a2a1e', 0.34);
    uRR(-0.24, -0.86, 0.48, 0.5, 0.15, '#c2cfdf', 0.06);
    uCirc(0, -1.02, 0.2, '#f2c79b', 0.055);
  }

  /* ---------------- 자이언트 ---------------- */
  function drawGiantBody(card, team, o, swing, walking) {
    const tc = TC[team], tcl = TCL[team], tcd = TCD[team];
    // 통큰 다리
    uLegs(walking, '#8a5a34', '#3f2715', 0.44, 0.22);
    // 몸통 (거대한 배 + 민소매 조끼)
    uRR(-0.44, -1.22, 0.88, 0.84, 0.27, lg(-0.44, -1.22, 0.44, -0.38, [[0, '#d99a62'], [0.45, '#b0703c'], [1, '#6f4320']]), 0.065);
    // 배 (살색)
    uEll(0.04, -0.7, 0.26, 0.27, lg(-0.2, -0.95, 0.25, -0.45, [[0, '#ffd6ad'], [0.6, '#f0b78a'], [1, '#c98a5c']]), 0.05);
    // 팀 컬러 허리띠 + 금 버클
    uRR(-0.45, -0.56, 0.9, 0.16, 0.06, lg(0, -0.56, 0, -0.4, [[0, hexShade(TC[team], 35)], [1, TCD[team]]]), 0.055);
    uRR(-0.12, -0.585, 0.24, 0.21, 0.05, '#f6c453', 0.05, '#8a4b0c');
    uRR(-0.05, -0.525, 0.1, 0.09, 0.025, '#b45309', 0.035);
    // 가죽 멜빵
    ctx.strokeStyle = '#6b4224'; ctx.lineWidth = 0.11; ctx.beginPath(); ctx.moveTo(-0.36, -1.12); ctx.lineTo(0.24, -0.62); ctx.stroke();
    ctx.strokeStyle = INK; ctx.lineWidth = 0.03; ctx.beginPath(); ctx.moveTo(-0.4, -1.15); ctx.lineTo(0.28, -0.61); ctx.stroke();
    // 팔 (뒤쪽 팔은 주먹)
    ctx.save(); ctx.translate(-0.4, -1.02); ctx.rotate(0.55 + swing * 0.2);
    uRR(-0.15, 0, 0.3, 0.5, 0.14, lg(-0.15, 0, 0.15, 0, [[0, '#f0b78a'], [1, '#b0703c']]), 0.06);
    uCirc(0, 0.56, 0.17, '#f0b78a', 0.06);
    ctx.fillStyle = tc; rr(-0.15, 0.3, 0.3, 0.09, 0.035); ctx.fill(); strokeInk(0.04);
    ctx.restore();
    // 머리 (큰 얼굴 + 오렌지 머리/수염)
    uCirc(0, -1.42, 0.29, lg(-0.2, -1.65, 0.2, -1.15, [[0, '#ffe2c0'], [0.55, '#f0b78a'], [1, '#c98a5c']]), 0.065);
    // 머리카락
    ctx.beginPath(); ctx.moveTo(-0.28, -1.5); ctx.quadraticCurveTo(-0.3, -1.86, 0, -1.84); ctx.quadraticCurveTo(0.3, -1.86, 0.28, -1.5); ctx.quadraticCurveTo(0.1, -1.66, 0, -1.6); ctx.quadraticCurveTo(-0.1, -1.66, -0.28, -1.5); ctx.closePath();
    uInk(lg(-0.2, -1.84, 0.2, -1.5, [[0, '#fdba74'], [0.5, '#f97316'], [1, '#c2410c']]), 0.055);
    // 큰 수염
    ctx.beginPath(); ctx.moveTo(-0.3, -1.36); ctx.quadraticCurveTo(-0.24, -1.02, 0, -0.94); ctx.quadraticCurveTo(0.24, -1.02, 0.3, -1.36); ctx.quadraticCurveTo(0.14, -1.24, 0, -1.28); ctx.quadraticCurveTo(-0.14, -1.24, -0.3, -1.36); ctx.closePath();
    uInk(lg(0, -1.36, 0, -0.94, [[0, '#fdba74'], [0.5, '#f97316'], [1, '#c2410c']]), 0.055);
    // 눈 + 눈썹
    uEye(-0.11, -1.46, 0.04); uEye(0.11, -1.46, 0.04); uGlint(-0.12, -1.475, 0.015); uGlint(0.1, -1.475, 0.015);
    ctx.strokeStyle = '#c2410c'; ctx.lineWidth = 0.07; ctx.lineCap = 'round';
    ctx.beginPath(); ctx.moveTo(-0.2, -1.56); ctx.lineTo(-0.04, -1.52); ctx.moveTo(0.2, -1.56); ctx.lineTo(0.04, -1.52); ctx.stroke();
    // 앞 팔 + 거대 주먹 (공격 스윙)
    ctx.save(); ctx.translate(0.44, -1.04); ctx.rotate(-0.35 - swing * 0.9);
    uRR(-0.15, 0, 0.3, 0.5, 0.14, lg(-0.15, 0, 0.15, 0, [[0, '#ffd6ad'], [0.5, '#f0b78a'], [1, '#b0703c']]), 0.06);
    ctx.fillStyle = tc; rr(-0.155, 0.32, 0.31, 0.1, 0.04); ctx.fill(); strokeInk(0.045);
    uCirc(0, 0.6, 0.2, lg(-0.15, 0.45, 0.15, 0.8, [[0, '#ffd6ad'], [1, '#c98a5c']]), 0.06);
    ctx.strokeStyle = 'rgba(120,70,30,0.55)'; ctx.lineWidth = 0.035;
    ctx.beginPath(); ctx.moveTo(-0.1, 0.56); ctx.lineTo(-0.1, 0.66); ctx.moveTo(0, 0.55); ctx.lineTo(0, 0.66); ctx.moveTo(0.1, 0.56); ctx.lineTo(0.1, 0.66); ctx.stroke();
    ctx.restore();
    return;
  }

  /* ---------------- 해골 병사 ---------------- */
  function drawSkeletonBody(card, team, o, swing, walking) {
    const tc = TC[team];
    // 다리 뼈
    const a = walking * 0.1;
    uRR(-0.14 + a, -0.34, 0.09, 0.34, 0.04, '#e8ecf2', 0.05);
    uRR(0.05 - a, -0.30, 0.09, 0.3, 0.04, '#d7dce4', 0.05);
    uEll(-0.1 + a, -0.02, 0.09, 0.045, '#cbd5e1', 0.04); uEll(0.1 - a, -0.02, 0.09, 0.045, '#cbd5e1', 0.04);
    // 허리/골반 + 찢어진 팀 컬러 천
    uRR(-0.16, -0.42, 0.32, 0.12, 0.05, '#d7dce4', 0.05);
    uPoly([[-0.15, -0.38], [0.15, -0.38], [0.18, -0.2], [0.06, -0.26], [0, -0.16], [-0.06, -0.26], [-0.18, -0.2]], TCD[team], 0.045);
    // 갈비뼈 몸통
    uRR(-0.17, -0.74, 0.34, 0.36, 0.09, '#f4f6f9', 0.055);
    ctx.strokeStyle = '#8b94a3'; ctx.lineWidth = 0.045; ctx.lineCap = 'round';
    for (let i = 0; i < 3; i++) { ctx.beginPath(); ctx.moveTo(-0.12, -0.68 + i * 0.09); ctx.lineTo(0.12, -0.68 + i * 0.09); ctx.stroke(); }
    // 팀 컬러 어깨끈
    ctx.strokeStyle = tc; ctx.lineWidth = 0.055; ctx.beginPath(); ctx.moveTo(-0.13, -0.72); ctx.lineTo(0.12, -0.42); ctx.stroke();
    // 해골 머리
    uCirc(0, -0.94, 0.21, lg(-0.15, -1.1, 0.14, -0.78, [[0, '#ffffff'], [0.6, '#e8ecf2'], [1, '#b9c2cf']]), 0.055);
    // 턱
    uRR(-0.12, -0.82, 0.24, 0.11, 0.045, '#f4f6f9', 0.045);
    ctx.strokeStyle = '#7e8796'; ctx.lineWidth = 0.03;
    for (let i = -1; i <= 1; i++) { ctx.beginPath(); ctx.moveTo(i * 0.06, -0.82); ctx.lineTo(i * 0.06, -0.72); ctx.stroke(); }
    // 눈구멍 (붉은 점)
    uEll(-0.08, -0.95, 0.062, 0.072, '#111827', 0.03);
    uEll(0.08, -0.95, 0.062, 0.072, '#111827', 0.03);
    ctx.fillStyle = '#ef4444'; circ(-0.08, -0.94, 0.022); ctx.fill(); circ(0.08, -0.94, 0.022); ctx.fill();
    // 코구멍
    uPoly([[0, -0.9], [-0.03, -0.85], [0.03, -0.85]], '#1f2937', 0.02);
    // 금이 간 흉터
    ctx.strokeStyle = 'rgba(60,70,90,0.5)'; ctx.lineWidth = 0.025; ctx.beginPath(); ctx.moveTo(0.1, -1.08); ctx.lineTo(0.14, -1.0); ctx.lineTo(0.1, -0.96); ctx.stroke();
    // 녹슨 뼈검
    ctx.save();
    ctx.translate(0.22, -0.6);
    ctx.rotate(0.2 + swing * 1.15);
    uRR(-0.04, 0.02, 0.08, 0.14, 0.03, '#6b4224', 0.045);
    uRR(-0.12, -0.02, 0.24, 0.07, 0.03, '#94a3b8', 0.04);
    uPoly([[-0.055, -0.02], [-0.065, -0.5], [0.01, -0.6], [0.075, -0.48], [0.055, -0.02]], lg(-0.065, 0, 0.075, 0, [[0, '#f1f5f9'], [0.5, '#cbd5e1'], [1, '#7e8a9c']]), 0.05);
    // 녹
    ctx.fillStyle = 'rgba(180,83,9,0.5)'; ell(0.02, -0.3, 0.03, 0.08); ctx.fill();
    ctx.restore();
    // 팔
    uArm(0.15, -0.66, 0.5 + swing * 0.6, 0.26, 0.075, '#e8ecf2', 0.045);
    return;
  }

  /* ---------------- 호그 라이더 ---------------- */
  function drawHogBody(card, team, o, swing, walking, time) {
    const tc = TC[team], pal = card.pal || {};
    // 멧돼지 몸통
    uEll(0, -0.42, 0.5, 0.33, lg(-0.4, -0.7, 0.3, -0.15, [[0, '#c99468'], [0.5, '#a3693f'], [1, '#6b3f22']]), 0.065);
    // 등털 갈기
    for (let i = 0; i < 6; i++) {
      const bx = -0.38 + i * 0.13, by = -0.72 + Math.abs(i - 2.5) * 0.035;
      uPoly([[bx, by + 0.06], [bx + 0.05, by - 0.14], [bx + 0.11, by + 0.05]], '#4a2c16', 0.04);
    }
    // 다리 4개 (걷기 스윙)
    const sw = walking * 0.12;
    for (const [lx, dir] of [[-0.34, 1], [-0.08, -1], [0.12, 1], [0.36, -1]]) {
      const off = sw * dir;
      uRR(lx - 0.085 + off, -0.22, 0.17, 0.24, 0.06, '#8a5a34', 0.05);
      uRR(lx - 0.1 + off, -0.07, 0.2, 0.09, 0.035, '#2b1a0e', 0.045);
    }
    // 안장 + 팀 컬러 담요
    uRR(-0.35, -0.66, 0.56, 0.14, 0.06, tc, 0.05);
    ctx.fillStyle = '#f6c453'; rr(-0.33, -0.56, 0.52, 0.04, 0.02); ctx.fill();
    uRR(-0.28, -0.74, 0.42, 0.12, 0.06, '#6b4224', 0.05);
    // 머리 (앞쪽 = +x)
    uCirc(0.44, -0.48, 0.24, lg(0.28, -0.68, 0.56, -0.3, [[0, '#d9a677'], [0.6, '#b07a4c'], [1, '#77492a']]), 0.06);
    // 주둥이
    uEll(0.64, -0.42, 0.15, 0.125, '#e0a980', 0.055);
    uCirc(0.7, -0.45, 0.032, '#3a2414', 0.025); uCirc(0.66, -0.38, 0.032, '#3a2414', 0.025);
    // 엄니
    uPoly([[0.61, -0.36], [0.8, -0.52], [0.66, -0.42]], '#fff7ed', 0.045);
    uPoly([[0.66, -0.48], [0.82, -0.6], [0.72, -0.46]], '#fff7ed', 0.04);
    // 눈 (사나운)
    uEll(0.5, -0.56, 0.045, 0.05, '#fde047', 0.03);
    uEye(0.51, -0.56, 0.022, '#111');
    ctx.strokeStyle = INK; ctx.lineWidth = 0.05; ctx.lineCap = 'round';
    ctx.beginPath(); ctx.moveTo(0.42, -0.64); ctx.lineTo(0.56, -0.6); ctx.stroke();
    // 귀
    uPoly([[0.34, -0.66], [0.26, -0.86], [0.46, -0.74]], '#b07a4c', 0.05);
    // ---- 라이더 (모히칸 머리 + 망치)
    // 몸통
    uRR(-0.15, -1.04, 0.36, 0.38, 0.11, lg(-0.15, -1.04, 0.21, -0.66, [[0, '#d99a62'], [1, '#9a6036']]), 0.055);
    uRR(-0.16, -0.78, 0.38, 0.08, 0.035, tc, 0.04);
    // 팔 + 망치
    ctx.save();
    ctx.translate(0.22, -0.86);
    ctx.rotate(-0.2 + swing * 1.25);
    uArm(0, 0, 0.3, 0.24, 0.12, '#d99a62', 0.055);
    // 망치 자루
    uRR(-0.045, -0.66, 0.09, 0.82, 0.035, lg(-0.045, 0, 0.045, 0, [[0, '#b07a45'], [1, '#6b4224']]), 0.05);
    // 망치 머리 (철)
    uRR(-0.23, -0.9, 0.46, 0.28, 0.07, lg(-0.23, -0.9, 0.23, -0.62, [[0, '#e8eef8'], [0.45, '#9aa7ba'], [1, '#4e586a']]), 0.055);
    ctx.fillStyle = 'rgba(255,255,255,0.55)'; rr(-0.18, -0.86, 0.36, 0.06, 0.03); ctx.fill();
    ctx.fillStyle = tc; rr(-0.05, -0.68, 0.1, 0.05, 0.02); ctx.fill();
    ctx.restore();
    // 머리
    uCirc(0.04, -1.14, 0.18, lg(-0.1, -1.3, 0.18, -0.98, [[0, '#ffe2c0'], [0.6, '#d99a62'], [1, '#a36a3c']]), 0.055);
    // 모히칸
    ctx.beginPath(); ctx.moveTo(-0.08, -1.27); ctx.quadraticCurveTo(-0.04, -1.56, 0.1, -1.6); ctx.quadraticCurveTo(0.14, -1.46, 0.16, -1.26); ctx.closePath();
    uInk(lg(-0.05, -1.6, 0.15, -1.25, [[0, hexShade(TC[team], 45)], [1, TCD[team]]]), 0.05);
    uEye(0.06, -1.16, 0.028); uEye(0.15, -1.16, 0.028);
    ctx.strokeStyle = INK; ctx.lineWidth = 0.045; ctx.beginPath(); ctx.moveTo(0.0, -1.22); ctx.lineTo(0.1, -1.19); ctx.stroke();
    // 달리는 먼지 (이동 중)
    if (o.moving) {
      const ph = (time * 2.5) % 1;
      ctx.fillStyle = 'rgba(214,196,160,' + (0.35 * (1 - ph)) + ')';
      circ(-0.5 - ph * 0.3, -0.08 - ph * 0.08, 0.1 + ph * 0.12); ctx.fill();
      circ(-0.66 - ph * 0.2, -0.04 - ph * 0.05, 0.07 + ph * 0.09); ctx.fill();
    }
    return;
  }

  /* ---------------- 베이비 드래곤 ---------------- */
  function drawDragonBody(card, team, o, time, swing, walking) {
    const tc = TC[team];
    const flap = Math.sin(time * 9 + (o.walkT || 0) * 0.5) * 0.5;
    // 날개 (뒤쪽, 박쥐형)
    for (const s of [-1, 1]) {
      ctx.save();
      ctx.translate(s * 0.1, -0.86);
      ctx.rotate(s * (0.35 + flap * 0.55));
      ctx.beginPath();
      ctx.moveTo(0, 0);
      ctx.quadraticCurveTo(s * 0.5, -0.66, s * 0.95, -0.32);
      ctx.quadraticCurveTo(s * 0.7, -0.28, s * 0.66, -0.02);
      ctx.quadraticCurveTo(s * 0.44, -0.14, s * 0.34, 0.14);
      ctx.quadraticCurveTo(s * 0.2, 0.0, 0, 0.2);
      ctx.closePath();
      uInk(lg(-s * 0.2, -0.5, s * 0.9, 0.1, [[0, '#4ade80'], [0.55, '#16a34a'], [1, '#14532d']]), 0.06);
      // 날개 뼈대
      ctx.strokeStyle = 'rgba(190,242,100,0.7)'; ctx.lineWidth = 0.045; ctx.lineCap = 'round';
      ctx.beginPath(); ctx.moveTo(s * 0.05, -0.02); ctx.lineTo(s * 0.75, -0.28); ctx.moveTo(s * 0.05, -0.02); ctx.lineTo(s * 0.5, -0.1); ctx.stroke();
      ctx.restore();
    }
    // 꼬리 (뒤로 살랑)
    ctx.strokeStyle = INK; ctx.lineWidth = 0.2; ctx.lineCap = 'round';
    ctx.beginPath(); ctx.moveTo(-0.12, -0.44); ctx.quadraticCurveTo(-0.52, -0.32 + Math.sin(time * 5) * 0.04, -0.66, -0.64); ctx.stroke();
    ctx.strokeStyle = '#16a34a'; ctx.lineWidth = 0.12;
    ctx.beginPath(); ctx.moveTo(-0.12, -0.44); ctx.quadraticCurveTo(-0.52, -0.32 + Math.sin(time * 5) * 0.04, -0.66, -0.64); ctx.stroke();
    uPoly([[-0.7, -0.76], [-0.5, -0.72], [-0.66, -0.54]], '#f97316', 0.045);
    // 발
    const dangle = Math.sin(time * 5) * 0.04;
    uRR(-0.18, -0.1 + dangle, 0.14, 0.17, 0.06, '#15803d', 0.05);
    uRR(0.04, -0.1 - dangle, 0.14, 0.17, 0.06, '#16a34a', 0.05);
    // 몸통
    uEll(0, -0.54, 0.34, 0.36, lg(-0.25, -0.85, 0.25, -0.2, [[0, '#86efac'], [0.45, '#22c55e'], [1, '#166534']]), 0.065);
    // 배 (크림색)
    uEll(0.05, -0.48, 0.21, 0.25, lg(0, -0.7, 0.1, -0.25, [[0, '#fefce8'], [1, '#bef264']]), 0.05);
    // 등 가시
    for (let i = 0; i < 3; i++) uPoly([[-0.26 - i * 0.07, -0.7 + i * 0.12], [-0.38 - i * 0.07, -0.82 + i * 0.12], [-0.18 - i * 0.06, -0.74 + i * 0.12]], '#f97316', 0.04);
    // 작은 팔
    uArm(0.26, -0.56, -0.9 + swing * 0.5, 0.16, 0.1, '#22c55e', 0.05);
    // 머리 (큼직)
    uCirc(0.22, -0.9, 0.3, lg(0.0, -1.2, 0.45, -0.65, [[0, '#86efac'], [0.5, '#22c55e'], [1, '#166534']]), 0.065);
    // 주둥이
    uEll(0.46, -0.84, 0.19, 0.14, '#4ade80', 0.06);
    // 콧구멍
    uCirc(0.55, -0.88, 0.03, '#14532d', 0.025); uCirc(0.48, -0.9, 0.028, '#14532d', 0.025);
    // 뿔 (오렌지)
    uPoly([[0.1, -1.12], [0.02, -1.44], [0.26, -1.18]], lg(0, -1.44, 0.25, -1.12, [[0, '#fed7aa'], [1, '#f97316']]), 0.055);
    uPoly([[0.32, -1.12], [0.44, -1.42], [0.46, -1.08]], lg(0.32, -1.42, 0.46, -1.08, [[0, '#fed7aa'], [1, '#f97316']]), 0.055);
    // 귀 지느러미
    uPoly([[0.02, -0.98], [-0.16, -1.14], [-0.04, -0.86]], '#f97316', 0.045);
    // 눈 (크고 사나움)
    uEll(0.3, -0.98, 0.085, 0.095, '#ffffff', 0.04);
    uCirc(0.33, -0.98, 0.05, '#b45309', 0.02);
    uCirc(0.335, -0.98, 0.025, '#1c0a00', 0.01);
    uGlint(0.31, -1.0, 0.018);
    ctx.strokeStyle = INK; ctx.lineWidth = 0.055; ctx.lineCap = 'round';
    ctx.beginPath(); ctx.moveTo(0.18, -1.09); ctx.lineTo(0.4, -1.02); ctx.stroke();
    // 이빨
    uPoly([[0.52, -0.78], [0.56, -0.7], [0.6, -0.78]], '#ffffff', 0.03);
    // 불꽃 (공격 시)
    if (o.attackT > 0) {
      const a = Math.min(1, o.attackT / 0.32);
      const r0 = 0.3 + 0.3 * a;
      const gl = rg(0.62, -0.84, 0.02, 0.62, -0.84, r0 * 1.5, [[0, '#fff7cc'], [0.4, '#fdba74'], [0.75, '#fb923c'], [1, 'rgba(239,68,68,0)']]);
      ctx.fillStyle = gl; circ(0.64, -0.84, r0 * 1.5); ctx.fill();
      // 불티
      ctx.fillStyle = 'rgba(254,240,138,0.9)';
      circ(0.76 + a * 0.18, -0.9 - a * 0.08, 0.05); ctx.fill();
      circ(0.8 + a * 0.16, -0.74 + a * 0.06, 0.04); ctx.fill();
    }
    // 팀 표시 (작게)
    ctx.strokeStyle = tc; ctx.lineWidth = 0.07; ell(0, 0.05, 0.36, 0.16); ctx.stroke();
    return;
  }

  /* ---------------- 미니언 ---------------- */
  function drawMinionBody(card, team, o, time, swing, walking) {
    const tc = TC[team];
    const flap = Math.sin(time * 16 + (o.walkT || 0) * 0.4) * 0.6;
    // 박쥐 날개
    for (const s of [-1, 1]) {
      ctx.save();
      ctx.translate(s * 0.1, -0.66);
      ctx.rotate(s * (0.45 + flap * 0.45));
      ctx.beginPath(); ctx.moveTo(0, 0);
      ctx.quadraticCurveTo(s * 0.5, -0.5, s * 0.72, -0.14);
      ctx.quadraticCurveTo(s * 0.5, -0.14, s * 0.44, 0.08);
      ctx.quadraticCurveTo(s * 0.28, -0.04, s * 0.2, 0.18);
      ctx.closePath();
      uInk(lg(0, -0.4, s * 0.7, 0.1, [[0, '#7c3aed'], [1, '#3b0764']]), 0.055);
      ctx.restore();
    }
    // 몸통
    uEll(0, -0.46, 0.25, 0.3, lg(-0.2, -0.72, 0.2, -0.2, [[0, '#c4b5fd'], [0.5, '#8b5cf6'], [1, '#4c1d95']]), 0.06);
    // 배
    uEll(0.02, -0.4, 0.14, 0.17, '#ddd6fe', 0.045);
    // 팀 컬러 목걸이
    ctx.strokeStyle = tc; ctx.lineWidth = 0.06; ctx.beginPath(); ctx.moveTo(-0.14, -0.62); ctx.quadraticCurveTo(0, -0.54, 0.14, -0.62); ctx.stroke();
    // 발톱
    if (o.attackT > 0) {
      ctx.strokeStyle = '#f5f3ff'; ctx.lineWidth = 0.07; ctx.lineCap = 'round';
      ctx.beginPath(); ctx.moveTo(0.2, -0.46); ctx.lineTo(0.46, -0.58); ctx.moveTo(0.22, -0.38); ctx.lineTo(0.48, -0.38); ctx.stroke();
    }
    // 머리
    uCirc(0, -0.82, 0.25, lg(-0.2, -1.05, 0.2, -0.6, [[0, '#ddd6fe'], [0.5, '#a78bfa'], [1, '#6d28d9']]), 0.06);
    // 뿔 (크림)
    uPoly([[-0.14, -1.0], [-0.32, -1.3], [-0.04, -1.06]], lg(-0.3, -1.28, -0.04, -1.0, [[0, '#f5f3ff'], [1, '#c4b5fd']]), 0.05);
    uPoly([[0.14, -1.0], [0.32, -1.3], [0.04, -1.06]], lg(0.04, -1.0, 0.3, -1.28, [[0, '#c4b5fd'], [1, '#f5f3ff']]), 0.05);
    // 뾰족 귀
    uPoly([[-0.22, -0.84], [-0.44, -0.94], [-0.24, -0.7]], '#8b5cf6', 0.05);
    uPoly([[0.22, -0.84], [0.44, -0.94], [0.24, -0.7]], '#8b5cf6', 0.05);
    // 눈 (노랑 + 세로 동공)
    uEll(-0.095, -0.85, 0.075, 0.085, '#fde047', 0.04);
    uEll(0.095, -0.85, 0.075, 0.085, '#fde047', 0.04);
    uEll(-0.09, -0.85, 0.026, 0.06, '#1c0a00', 0.015);
    uEll(0.1, -0.85, 0.026, 0.06, '#1c0a00', 0.015);
    uGlint(-0.11, -0.88, 0.018); uGlint(0.08, -0.88, 0.018);
    // 이빨/입
    ctx.strokeStyle = INK; ctx.lineWidth = 0.04; ctx.beginPath(); ctx.moveTo(-0.08, -0.72); ctx.quadraticCurveTo(0, -0.66, 0.08, -0.72); ctx.stroke();
    uPoly([[-0.04, -0.71], [-0.02, -0.65], [0.0, -0.7]], '#ffffff', 0.025);
    uPoly([[0.04, -0.71], [0.02, -0.65], [0.0, -0.7]], '#ffffff', 0.025);
    // 팀 링
    ctx.strokeStyle = tc; ctx.lineWidth = 0.075; ell(0, 0.05, 0.32, 0.145); ctx.stroke();
    ctx.strokeStyle = 'rgba(255,255,255,0.5)'; ctx.lineWidth = 0.03; ell(0, 0.05, 0.32, 0.145); ctx.stroke();
    return;
  }

  /* ---------------- 대포 (방어 건물) ---------------- */
  function drawCannonBody(card, team, o) {
    const tc = TC[team], tcl = TCL[team], tcd = TCD[team];
    // 부모에서 facing -1이면 좌우 반전된 상태 → 포신 각도(aim)는 월드 절대각이므로 반전을 풀고 그린다
    if (o.facing === -1) ctx.scale(-1, 1);
    const aim = o.aim != null ? o.aim : (team === 0 ? -Math.PI / 2 : Math.PI / 2);
    const atk = o.attackT || 0;
    const atkP = atk > 0 ? Math.max(0, Math.min(1, atk / 0.32)) : 0;
    const rec = atk > 0 ? Math.sin((1 - atkP) * Math.PI) : 0;
    // ---- 나무 포대 (3/4뷰)
    // 받침 그림자
    ctx.fillStyle = 'rgba(0,0,0,0.25)'; ell(0.05, 0.2, 0.68, 0.2); ctx.fill();
    // 바퀴 (뒤쪽 먼저)
    for (const wx of [-0.42, 0.42]) {
      uCirc(wx, 0.06, 0.27, lg(wx - 0.25, -0.2, wx + 0.25, 0.3, [[0, '#8a5a34'], [0.6, '#5c3a1e'], [1, '#33200f']]), 0.06);
      uCirc(wx, 0.06, 0.17, '#b97f4c', 0.045);
      // 바퀴살
      ctx.strokeStyle = '#6b4224'; ctx.lineWidth = 0.05; ctx.lineCap = 'round';
      for (let i = 0; i < 4; i++) { const a = i * Math.PI / 4 + 0.2; ctx.beginPath(); ctx.moveTo(wx - Math.cos(a) * 0.16, 0.06 - Math.sin(a) * 0.16); ctx.lineTo(wx + Math.cos(a) * 0.16, 0.06 + Math.sin(a) * 0.16); ctx.stroke(); }
      // 철제 테
      ctx.strokeStyle = '#3f4653'; ctx.lineWidth = 0.05; circ(wx, 0.06, 0.23); ctx.stroke();
      uCirc(wx, 0.06, 0.06, '#f6c453', 0.04, '#7a4a10');
      ctx.fillStyle = 'rgba(255,255,255,0.4)'; circ(wx - 0.08, -0.02, 0.035); ctx.fill();
    }
    // 포대 몸체 (나무 판 + 철판 + 팀 컬러)
    uRR(-0.54, -0.34, 1.08, 0.46, 0.12, lg(-0.54, -0.34, 0.54, 0.1, [[0, '#c48b58'], [0.45, '#96603a'], [1, '#5e3a1e']]), 0.065);
    // 나무 판 결
    ctx.strokeStyle = 'rgba(60,32,14,0.45)'; ctx.lineWidth = 0.04;
    ctx.beginPath(); ctx.moveTo(-0.5, -0.18); ctx.lineTo(0.5, -0.18); ctx.moveTo(-0.5, -0.04); ctx.lineTo(0.5, -0.04); ctx.stroke();
    // 팀 컬러 띠 + 금장
    uRR(-0.55, -0.2, 1.1, 0.13, 0.04, lg(-0.55, 0, 0.55, 0, [[0, hexShade(TC[team], 30)], [1, TCD[team]]]), 0.05);
    ctx.fillStyle = '#f6c453'; rr(-0.12, -0.195, 0.24, 0.12, 0.03); ctx.fill(); strokeInk(0.04, '#7a4a10');
    // 철판 모서리 + 리벳
    for (const rx of [-0.46, 0.36]) { uRR(rx, -0.36, 0.1, 0.5, 0.03, '#4b5563', 0.045); ctx.fillStyle = '#cbd5e1'; circ(rx + 0.05, -0.28, 0.028); ctx.fill(); circ(rx + 0.05, 0.08, 0.028); ctx.fill(); }
    // 포탄 더미 (옆)
    uCirc(-0.62, -0.14, 0.1, '#2b303c', 0.05); ctx.fillStyle = 'rgba(255,255,255,0.4)'; circ(-0.65, -0.18, 0.03); ctx.fill();
    uCirc(-0.6, -0.28, 0.1, '#343b49', 0.05); ctx.fillStyle = 'rgba(255,255,255,0.4)'; circ(-0.63, -0.32, 0.03); ctx.fill();
    // 팀 깃발
    rrInk(0.5, -0.86, 0.06, 0.56, 0.03, '#c9b183', 0.045);
    poly([[0.55, -0.86 + Math.sin((o.time || 0) * 4) * 0.03], [0.86, -0.76], [0.55, -0.62]]); fillInk(tc, 0.05);
    // ---- 포신 (조준 + 반동)
    ctx.save(); ctx.translate(0, -0.42); ctx.rotate(aim); ctx.translate(-rec * 0.18, 0);
    // 포미(뒤쪽 둥근 캡)
    uCirc(-0.2, 0, 0.13, '#3a4150', 0.055);
    // 포신 몸통
    rr(-0.18, -0.19, 0.86, 0.38, 0.15);
    uInk(lg(0, -0.19, 0, 0.19, [[0, '#aab4c4'], [0.28, '#6d788c'], [0.6, '#3e485b'], [1, '#1d232f']]), 0.06);
    // 포신 밴드 2개
    for (const bx of [-0.06, 0.22]) { uRR(bx, -0.205, 0.1, 0.41, 0.04, lg(0, -0.2, 0, 0.2, [[0, '#e6ecf5'], [0.5, '#8b97ab'], [1, '#3f4858']]), 0.045); }
    // 총구 테
    uCirc(0.66, 0, 0.19, '#2a3040', 0.06);
    uCirc(0.68, 0, 0.13, '#0d1119', 0.04, '#000');
    ctx.fillStyle = 'rgba(120,130,150,0.5)'; circ(0.63, -0.04, 0.05); ctx.fill();
    // 총열 하이라이트
    ctx.strokeStyle = 'rgba(255,255,255,0.5)'; ctx.lineWidth = 0.055; ctx.lineCap = 'round';
    ctx.beginPath(); ctx.moveTo(-0.12, -0.09); ctx.lineTo(0.5, -0.09); ctx.stroke();
    // 팀 컬러 포신 표식
    ctx.fillStyle = tc; rr(0.35, -0.12, 0.14, 0.24, 0.04); ctx.fill(); strokeInk(0.035);
    // 총구 화염
    if (atk > 0) {
      const fl = Math.max(0.45, atkP);
      const gl = rg(1.0, 0, 0.02, 1.0, 0, 0.8, [[0, '#fffde7'], [0.35, '#fde047'], [0.65, '#fb923c'], [1, 'rgba(239,68,68,0)']]);
      ctx.fillStyle = gl; circ(1.02, 0, 0.72 * fl); ctx.fill();
      ctx.fillStyle = '#fff7cc';
      for (let i = 0; i < 5; i++) {
        const a = i * TAU / 5 + 0.3;
        poly([[1.04, 0], [1.04 + Math.cos(a - 0.25) * 0.4 * fl, Math.sin(a - 0.25) * 0.4 * fl], [1.04 + Math.cos(a + 0.25) * 0.4 * fl, Math.sin(a + 0.25) * 0.4 * fl]]);
        ctx.fill();
      }
      ctx.fillStyle = 'rgba(220,228,240,0.7)';
      circ(1.2, -0.3, 0.19 * (1.4 - fl * 0.5)); ctx.fill(); circ(1.38, 0.1, 0.15 * (1.4 - fl * 0.5)); ctx.fill(); circ(1.28, 0.36, 0.12 * (1.4 - fl * 0.5)); ctx.fill();
    }
    ctx.restore();
    // 조준자가 없어도 사거리 내 타겟이 있으면 포신이 따라 도는 것은 엔진 aim 사용
  }

  /* ---------------- 인페르노 타워 (방어 건물) ---------------- */
  function drawInfernoBody(card, team, o, time) {
    const tc = TC[team], tcl = TCL[team];
    const ramp = Math.min(1, (o.rampT || 0) / 5);
    const pulse = 0.65 + 0.35 * Math.sin(time * 8);
    // 기단 (석조 + 철제 테두리)
    ctx.fillStyle = 'rgba(0,0,0,0.25)'; ell(0.04, 0.14, 0.6, 0.22); ctx.fill();
    uEll(0, 0.1, 0.56, 0.24, lg(-0.5, -0.1, 0.5, 0.3, [[0, '#8a919e'], [0.5, '#4a5262'], [1, '#232a36']]), 0.065);
    uEll(0, 0, 0.5, 0.2, lg(-0.4, -0.15, 0.4, 0.15, [[0, '#b3bac8'], [0.5, '#6b7385'], [1, '#353c4b']]), 0.055);
    // 기단 리벳
    for (let i = 0; i < 7; i++) { const a = i / 7 * TAU; ctx.fillStyle = '#cbd5e1'; circ(Math.cos(a) * 0.42, Math.sin(a) * 0.16, 0.028); ctx.fill(); }
    // 본체 (위로 좁아지는 철탑)
    poly([[-0.4, -0.04], [-0.28, -1.28], [0.28, -1.28], [0.4, -0.04]]);
    uInk(lg(-0.4, 0, 0.4, 0, [[0, '#9aa3b4'], [0.35, '#5c667b'], [0.7, '#343c4f'], [1, '#1c2230']]), 0.065);
    // 가로 철판 이음
    ctx.strokeStyle = 'rgba(15,20,30,0.55)'; ctx.lineWidth = 0.045;
    for (const yy of [-0.32, -0.62, -0.92]) { ctx.beginPath(); ctx.moveTo(-0.4 + (yy + 0.04) * -0.22, yy); ctx.lineTo(0.4 + (yy + 0.04) * 0.22, yy); ctx.stroke(); }
    // 리벳 줄
    ctx.fillStyle = '#cbd5e1';
    for (const yy of [-0.24, -0.48, -0.76, -1.04]) { circ(-0.3, yy, 0.028); ctx.fill(); circ(0.3, yy, 0.028); ctx.fill(); }
    // 팀 컬러 띠
    uRR(-0.38, -0.26, 0.76, 0.11, 0.04, lg(-0.38, 0, 0.38, 0, [[0, tcl], [1, TCD[team]]]), 0.045);
    // 뜨거운 코어 창 (불타는 노)
    const cr = 0.24 + ramp * 0.1;
    const cg = rg(-0.04, -0.78, 0.02, 0, -0.76, cr + 0.2, [[0, '#fffbe6'], [0.35, '#fde047'], [0.65, '#f97316'], [1, 'rgba(185,28,28,0)']]);
    ctx.save(); ctx.globalAlpha = pulse; ctx.fillStyle = cg; circ(0, -0.76, cr + 0.22); ctx.fill(); ctx.restore();
    uRR(-0.17, -0.94, 0.34, 0.36, 0.1, '#1a1008', 0.05);
    // 노 안쪽 용광로
    ctx.fillStyle = rg(0, -0.72, 0.01, 0, -0.76, 0.18, [[0, '#fffbe6'], [0.4, ramp > 0.5 ? '#f97316' : '#fb923c'], [1, '#7f1d1d']]);
    rr(-0.12, -0.89, 0.24, 0.26, 0.07); ctx.fill();
    // 뜨거운 금 간 유리 격자
    ctx.strokeStyle = '#2a1408'; ctx.lineWidth = 0.035;
    ctx.beginPath(); ctx.moveTo(0, -0.89); ctx.lineTo(0, -0.63); ctx.moveTo(-0.12, -0.76); ctx.lineTo(0.12, -0.76); ctx.stroke();
    // 상승 열기 그을음
    ctx.fillStyle = 'rgba(20,12,8,0.55)'; ell(0, -1.24, 0.3, 0.08); ctx.fill();
    // 굴뚝 노즐
    uRR(-0.23, -1.48, 0.46, 0.26, 0.08, lg(-0.23, 0, 0.23, 0, [[0, '#7c8699'], [0.5, '#3e4658'], [1, '#1b202c']]), 0.06);
    uRR(-0.27, -1.54, 0.54, 0.1, 0.045, lg(-0.27, 0, 0.27, 0, [[0, '#c9d2e0'], [1, '#5c6678']]), 0.05);
    // 노즐 입구 열광
    ctx.save(); ctx.globalAlpha = 0.7 + 0.3 * pulse;
    ctx.fillStyle = rg(0, -1.56, 0.01, 0, -1.56, 0.3 + ramp * 0.15, [[0, '#fff7cc'], [0.4, '#f97316'], [1, 'rgba(239,68,68,0)']]);
    ell(0, -1.56, 0.24, 0.09); ctx.fill();
    ctx.restore();
    // 옆쪽 증기 배출구
    for (const sx of [-1, 1]) uRR(sx * 0.34 - 0.05, -1.16, 0.1, 0.14, 0.03, '#2a3040', 0.04);
    // 화염 불티 (상승)
    for (let i = 0; i < 3; i++) {
      const ph = (time * 1.3 + i * 0.33) % 1;
      ctx.fillStyle = 'rgba(253,186,116,' + (0.85 * (1 - ph)) + ')';
      circ(Math.sin(time * 4 + i * 2.4) * 0.14, -1.62 - ph * 0.4, 0.04 * (1 - ph * 0.5)); ctx.fill();
    }
    // 팀링
    ctx.strokeStyle = tc; ctx.lineWidth = 0.075; ell(0, 0.16, 0.58, 0.22); ctx.stroke();
    ctx.strokeStyle = 'rgba(255,255,255,0.45)'; ctx.lineWidth = 0.03; ell(0, 0.16, 0.58, 0.22); ctx.stroke();
  }

  /* ============================================================
     유닛 한 마리 그리기 (그림자·체력바·빔·배치 연출 포함)
  ============================================================ */
  function drawUnit(u, time) {
    const card = u.card;
    if (!card) return;
    const k = card.scale || 1;
    const hit = u.hitFlash > 0;
    const dx = u.x, dy = u.y;
    let lift = 0;
    if (u.fly) {
      lift = 0.78 + Math.sin(time * 4 + u.id * 1.3) * 0.07;
      shadow(dx + 0.04, dy + 0.1, 0.4 * k, 0.18 * k, 0.24);
    } else {
      // 접지 그림자 (발밑 타원 + 살짝 아래로)
      shadow(dx + 0.05, dy + 0.05, 0.42 * k * (u.isBuilding ? 1.15 : 1), 0.19 * k * (u.isBuilding ? 1.15 : 1), u.isBuilding ? 0.34 : 0.3);
      if (card.id === 'giant') shadow(dx + 0.05, dy + 0.06, 0.52 * k, 0.24 * k, 0.26);
    }
    ctx.save();
    ctx.translate(dx, dy - lift);
    drawUnitBody(card, u.team, {
      attackT: u.attackT, walkT: u.walkT, moving: u.moving, time, deploy: u.deploy,
      aim: u.aim, hop: u.hop, facing: u.face === -1 ? -1 : 1, rampT: u.rampT,
    });
    ctx.restore();
    // 피격 흰색 플래시
    if (hit) {
      ctx.save();
      ctx.globalAlpha = Math.min(0.6, u.hitFlash * 4.5);
      ctx.fillStyle = '#ffffff';
      ell(dx, dy - (u.fly ? lift + 0.72 * k : 0.62 * k), 0.36 * k, (u.fly ? 0.46 : 0.56) * k); ctx.fill();
      ctx.restore();
    }
    // 인페르노 빔 (단계별 색·굵기·불꽃)
    if (card.id === 'inferno' && u.beamT > 0 && u.target && !u.target.dead && u.target.alive !== false) {
      const tx = u.target.x, ty = u.target.y - 0.35;
      const mx = dx, my = dy - 1.58 * k;
      const ramp = Math.min(1, (u.rampT || 0) / 4);
      ctx.save();
      ctx.lineCap = 'round';
      const fl = 0.75 + 0.25 * Math.sin(time * 30);
      // 바깥 붉은 광휘
      ctx.strokeStyle = 'rgba(239,68,68,' + (0.25 + ramp * 0.2) + ')';
      ctx.lineWidth = (0.34 + ramp * 0.42) * fl;
      ctx.beginPath(); ctx.moveTo(mx, my); ctx.lineTo(tx, ty); ctx.stroke();
      // 주 빔
      const g = lg(mx, my, tx, ty, [[0, ramp > 0.5 ? '#fff7cc' : '#fdba74'], [0.45, ramp > 0.5 ? '#fb923c' : '#fb923c'], [0.8, ramp > 0.5 ? '#f97316' : '#f97316'], [1, 'rgba(239,68,68,0.4)']]);
      ctx.strokeStyle = g; ctx.lineWidth = (0.2 + ramp * 0.26) * fl;
      ctx.beginPath(); ctx.moveTo(mx, my); ctx.lineTo(tx, ty); ctx.stroke();
      // 심지 (흰 노랑)
      ctx.strokeStyle = '#fffbe6'; ctx.lineWidth = (0.07 + ramp * 0.1) * fl;
      ctx.beginPath(); ctx.moveTo(mx, my); ctx.lineTo(tx, ty); ctx.stroke();
      // 나선형 불꽃 가닥
      ctx.strokeStyle = 'rgba(254,240,138,' + (0.5 + ramp * 0.4) + ')'; ctx.lineWidth = 0.06 + ramp * 0.05;
      const segs = 6, dxl = tx - mx, dyl = ty - my, ll = Math.hypot(dxl, dyl) || 1, nx = -dyl / ll, ny = dxl / ll;
      ctx.beginPath();
      for (let i = 0; i <= 14; i++) {
        const uu = i / 14;
        const wob = Math.sin(uu * segs * Math.PI * 2 + time * 22) * (0.12 + ramp * 0.1);
        const px = mx + dxl * uu + nx * wob, py = my + dyl * uu + ny * wob;
        if (i === 0) ctx.moveTo(px, py); else ctx.lineTo(px, py);
      }
      ctx.stroke();
      // 착탄 지점 불꽃 + 불티
      const ig = rg(tx, ty, 0.02, tx, ty, 0.5 + ramp * 0.5, [[0, 'rgba(255,251,230,' + (0.9 * fl) + ')'], [0.4, 'rgba(253,186,116,' + (0.8 * fl) + ')'], [1, 'rgba(239,68,68,0)']]);
      ctx.fillStyle = ig; circ(tx, ty, 0.5 + ramp * 0.5); ctx.fill();
      for (let i = 0; i < 4; i++) {
        const a = (time * 7 + i * 1.7) % TAU;
        ctx.fillStyle = 'rgba(254,240,138,0.9)';
        circ(tx + Math.cos(a) * (0.16 + ramp * 0.16), ty + Math.sin(a) * (0.12 + ramp * 0.12) - 0.1, 0.055); ctx.fill();
      }
      // 노즐 화광
      const ng = rg(mx, my, 0.02, mx, my, 0.34, [[0, 'rgba(255,251,230,0.95)'], [0.5, 'rgba(251,146,60,0.8)'], [1, 'rgba(239,68,68,0)']]);
      ctx.fillStyle = ng; circ(mx, my, 0.34 * fl); ctx.fill();
      ctx.restore();
    }
    // 체력바
    if (u.hp < u.maxHp) {
      const bw = card.kind === 'building' ? 1.1 : u.maxHp >= 800 ? 0.95 : 0.66;
      const by = dy - (u.fly ? lift + 1.42 * k : 1.46 * k) - 0.16;
      drawHpBar(dx - bw / 2, by, bw, 0.14, u.hp / u.maxHp, u.team, false, null);
    }
    // 배치 중: 엘릭서 링 + 방울 연출
    if (u.deploy > 0) {
      ctx.save();
      const pr = Math.max(0, Math.min(1, 1 - u.deploy));
      // 링
      ctx.strokeStyle = 'rgba(232,121,249,0.85)'; ctx.lineWidth = 0.1;
      ell(dx, dy + 0.06, 0.3 + 0.3 * pr, 0.14 + 0.14 * pr); ctx.stroke();
      ctx.strokeStyle = TC[u.team]; ctx.lineWidth = 0.07;
      ctx.beginPath(); ctx.ellipse(dx, dy + 0.06, 0.3 + 0.3 * pr, 0.14 + 0.14 * pr, 0, -Math.PI / 2, -Math.PI / 2 + TAU * pr); ctx.stroke();
      // 떨어지는 엘릭서 방울 (떨어질 때만)
      if (pr < 0.55) {
        const dropY = dy - (1 - pr / 0.55) * 1.4;
        const gl = rg(dx, dropY, 0.01, dx, dropY, 0.3, [[0, 'rgba(240,171,252,0.95)'], [0.5, 'rgba(192,132,252,0.6)'], [1, 'rgba(147,51,234,0)']]);
        ctx.fillStyle = gl; circ(dx, dropY, 0.3); ctx.fill();
        ctx.fillStyle = '#f5d0fe';
        ctx.beginPath(); ctx.moveTo(dx, dropY - 0.2); ctx.bezierCurveTo(dx + 0.13, dropY - 0.02, dx + 0.12, dropY + 0.1, dx, dropY + 0.1); ctx.bezierCurveTo(dx - 0.12, dropY + 0.1, dx - 0.13, dropY - 0.02, dx, dropY - 0.2); ctx.fill();
      }
      ctx.restore();
    }
  }

  /* ---------------- 투사체 ---------------- */
  function drawProj(p, time) {
    const x = p.x, y = p.y;
    ctx.save();
    let ang = Math.atan2((p.ty - (p.y0 != null ? p.y0 : p.y)) || 0, (p.tx - (p.x0 != null ? p.x0 : p.x)) || 1);
    if (p.target && p.target.x != null) ang = Math.atan2(p.ty - y, p.tx - x);
    else if (p.x0 != null && (Math.abs(p.x - p.x0) > 0.01 || Math.abs(p.y - p.y0) > 0.01)) ang = Math.atan2(p.y - p.y0, p.x - p.x0);

    if (p.type === 'arrow' || p.type === 'spear' || p.type === 'towerBolt') {
      const len = p.type === 'spear' ? 0.72 : p.type === 'towerBolt' ? 0.56 : 0.56;
      // 비행 궤적 잔상
      ctx.strokeStyle = p.type === 'towerBolt' ? 'rgba(253,224,71,0.35)' : 'rgba(255,255,255,0.28)';
      ctx.lineWidth = 0.08; ctx.lineCap = 'round';
      ctx.beginPath(); ctx.moveTo(x - Math.cos(ang) * (len + 0.42), y - Math.sin(ang) * (len + 0.42)); ctx.lineTo(x - Math.cos(ang) * len * 0.4, y - Math.sin(ang) * len * 0.4); ctx.stroke();
      ctx.translate(x, y); ctx.rotate(ang);
      // 화살대
      ctx.strokeStyle = INK; ctx.lineWidth = 0.115; ctx.lineCap = 'round';
      ctx.beginPath(); ctx.moveTo(-len * 0.5, 0); ctx.lineTo(len * 0.5, 0); ctx.stroke();
      ctx.strokeStyle = p.type === 'towerBolt' ? '#fde68a' : '#c9a06a'; ctx.lineWidth = 0.065;
      ctx.beginPath(); ctx.moveTo(-len * 0.5, 0); ctx.lineTo(len * 0.5, 0); ctx.stroke();
      // 촉
      poly([[len * 0.5 + 0.17, 0], [len * 0.5 - 0.03, -0.1], [len * 0.5 - 0.03, 0.1]]);
      fillInk(p.type === 'towerBolt' ? '#fff3a8' : '#e2e8f0', 0.045);
      // 깃털 (화살깃)
      ctx.fillStyle = p.type === 'towerBolt' ? TC[p.team] : '#ef4444';
      poly([[-len * 0.5, 0], [-len * 0.5 - 0.13, -0.1], [-len * 0.5 + 0.06, -0.03]]); ctx.fill(); strokeInk(0.03);
      ctx.fillStyle = '#f8fafc';
      poly([[-len * 0.5, 0], [-len * 0.5 - 0.13, 0.1], [-len * 0.5 + 0.06, 0.03]]); ctx.fill(); strokeInk(0.03);
      if (p.type === 'towerBolt') {
        const gl = rg(0, 0, 0.01, 0, 0, 0.34, [[0, 'rgba(254,240,138,0.75)'], [1, 'rgba(253,224,71,0)']]);
        ctx.fillStyle = gl; circ(len * 0.5, 0, 0.34); ctx.fill();
      }
    } else if (p.type === 'bullet') {
      ctx.strokeStyle = 'rgba(255,240,190,0.55)'; ctx.lineWidth = 0.1; ctx.lineCap = 'round';
      ctx.beginPath(); ctx.moveTo(x - Math.cos(ang) * 0.62, y - Math.sin(ang) * 0.62); ctx.lineTo(x - Math.cos(ang) * 0.12, y - Math.sin(ang) * 0.12); ctx.stroke();
      ctx.translate(x, y); ctx.rotate(ang);
      ctx.fillStyle = '#fff7cc'; ell(0.12, 0, 0.17, 0.065); ctx.fill();
      circInk(0.14, 0, 0.075, '#ffffff', 0.035);
    } else if (p.type === 'fire') {
      // 파이어볼/드래곤 불꽃: 포물선 아크 + 이글거리는 꼬리
      let uu = null, ddx = 0, ddy = 0, arcH = 0.55;
      if (p.x0 != null && p.total > 0) {
        uu = Math.max(0, Math.min(1, (p.life || 0) / p.total));
        ddx = p.tx - p.x0; ddy = p.ty - p.y0;
      }
      if (uu != null) {
        // 꼬리 (뒤로 갈수록 작고 투명)
        for (let i = 5; i >= 1; i--) {
          const u2 = Math.max(0, uu - i * 0.062);
          const tx2 = p.x0 + ddx * u2, ty2 = p.y0 + ddy * u2 + Math.sin(u2 * Math.PI) * -arcH;
          const rr0 = 0.3 - i * 0.035;
          ctx.fillStyle = 'rgba(251,' + (120 + i * 12) + ',40,' + (0.5 - i * 0.075) + ')';
          circ(tx2, ty2, rr0); ctx.fill();
        }
        const cx = p.x0 + ddx * uu, cy = p.y0 + ddy * uu + Math.sin(uu * Math.PI) * -arcH;
        ctx.translate(cx, cy);
      } else { ctx.translate(x, y); ctx.rotate(ang); }
      const fl = 0.85 + 0.15 * Math.sin(time * 26 + p.id);
      const g = rg(-0.06, -0.06, 0.02, 0, 0, 0.42 * fl, [[0, '#fffbe6'], [0.35, '#fde047'], [0.65, '#fb923c'], [1, 'rgba(239,68,68,0)']]);
      ctx.fillStyle = g; circ(0, 0, 0.42 * fl); ctx.fill();
      circInk(0, 0, 0.14, '#fff7cc', 0.045, '#c2410c');
      // 불티
      ctx.fillStyle = 'rgba(254,240,138,0.9)'; circ(0.14 + Math.sin(time * 20) * 0.05, -0.16, 0.045); ctx.fill();
    } else if (p.type === 'cannon' || p.type === 'kingBolt') {
      if ((p.type === 'cannon' || p.arc) && p.x0 != null && p.life != null && p.total > 0) {
        // 포물선 아크 + 연기 꼬리 + 크고 묵직한 철구
        const uu = Math.max(0, Math.min(1, p.life / p.total));
        const ddx = p.tx - p.x0, ddy = p.ty - p.y0;
        const arcH = Math.min(1.6, 0.45 + Math.hypot(ddx, ddy) * 0.12);
        // 연기 꼬리
        for (let i = 6; i >= 1; i--) {
          const u2 = Math.max(0, uu - i * 0.052);
          const tx2 = p.x0 + ddx * u2, ty2 = p.y0 + ddy * u2 - Math.sin(u2 * Math.PI) * arcH;
          const rr0 = 0.26 - i * 0.025 + Math.sin(time * 16 + i) * 0.015;
          ctx.fillStyle = 'rgba(214,222,232,' + (0.42 - i * 0.055) + ')';
          circ(tx2, ty2, rr0); ctx.fill();
          ctx.fillStyle = 'rgba(255,255,255,' + (0.2 - i * 0.025) + ')';
          circ(tx2 - rr0 * 0.25, ty2 - rr0 * 0.2, rr0 * 0.55); ctx.fill();
        }
        const cx = p.x0 + ddx * uu, cy = p.y0 + ddy * uu - Math.sin(uu * Math.PI) * arcH;
        ctx.translate(cx, cy);
        // 아래 그림자
        ctx.fillStyle = 'rgba(0,0,0,0.16)';
        ell(0, Math.sin(uu * Math.PI) * arcH, 0.22, 0.09); ctx.fill();
        // 철구
        circInk(0, 0, 0.28, rg(-0.1, -0.1, 0.02, 0, 0, 0.3, [[0, '#8a93a5'], [0.5, '#3b4252'], [1, '#12161f']]), 0.06);
        ctx.fillStyle = 'rgba(255,255,255,0.7)'; circ(-0.1, -0.11, 0.07); ctx.fill();
        ctx.fillStyle = 'rgba(255,255,255,0.35)'; circ(-0.04, -0.17, 0.035); ctx.fill();
      } else {
        ctx.translate(x, y);
        if (p.type === 'kingBolt') {
          const gl = rg(0, 0, 0.01, 0, 0, 0.42, [[0, 'rgba(254,240,138,0.85)'], [1, 'rgba(253,224,71,0)']]);
          ctx.fillStyle = gl; circ(0, 0, 0.42); ctx.fill();
          circInk(0, 0, 0.19, rg(-0.05, -0.06, 0.01, 0, 0, 0.2, [[0, '#fffbe6'], [0.5, '#fbbf24'], [1, '#b45309']]), 0.055, '#7a4a10');
        } else {
          circInk(0, 0, 0.26, rg(-0.09, -0.09, 0.02, 0, 0, 0.28, [[0, '#8a93a5'], [0.5, '#3b4252'], [1, '#12161f']]), 0.06);
          ctx.fillStyle = 'rgba(255,255,255,0.65)'; circ(-0.09, -0.1, 0.06); ctx.fill();
        }
      }
    } else if (p.type === 'split') {
      ctx.translate(x, y); ctx.rotate(ang); ctx.fillStyle = '#f8fafc'; rr(-0.3, -0.05, 0.6, 0.1, 0.04); ctx.fill();
    } else {
      ctx.translate(x, y); ctx.rotate(ang); ctx.fillStyle = '#f8fafc'; rr(-0.3, -0.05, 0.6, 0.1, 0.04); ctx.fill(); strokeInk(0.04);
    }
    ctx.restore();
  }

  /* ---------------- 주문 낙하 연출 ---------------- */
  function drawSpell(s, time) {
    const prog = 1 - Math.max(0, Math.min(1, s.t / (s.total || 1))); // 0→1
    const card = RY.CARDS[s.cardId];
    ctx.save();
    // 착탄 예고 원 (점선 + 안쪽 옅은 원)
    ctx.fillStyle = 'rgba(255,255,255,' + (0.04 + 0.04 * Math.sin(time * 14)) + ')';
    circ(s.x, s.y, s.radius); ctx.fill();
    ctx.strokeStyle = 'rgba(255,255,255,' + (0.4 + 0.3 * Math.sin(time * 14)) + ')';
    ctx.lineWidth = 0.1; ctx.setLineDash([0.38, 0.28]); ctx.lineDashOffset = -time * 1.2;
    circ(s.x, s.y, s.radius); ctx.stroke();
    ctx.setLineDash([]); ctx.lineDashOffset = 0;
    ctx.strokeStyle = 'rgba(255,255,255,0.2)'; ctx.lineWidth = 0.04;
    circ(s.x, s.y, s.radius * (0.985 - prog * 0.9)); ctx.stroke();

    if (s.cardId === 'fireball' || s.cardId === 'rocket') {
      const h = (1 - prog) * 12;
      const mx = s.x, my = s.y - h;
      // 그림자
      ctx.fillStyle = 'rgba(0,0,0,' + (0.12 + prog * 0.3) + ')';
      ell(s.x, s.y, s.radius * 0.5 * prog + 0.2, s.radius * 0.28 * prog + 0.1); ctx.fill();
      if (s.cardId === 'fireball') {
        const r = 0.72;
        // 불꽃 꼬리 (위로 길게)
        for (let i = 6; i >= 1; i--) {
          ctx.fillStyle = 'rgba(251,' + (100 + i * 16) + ',40,' + (0.4 - i * 0.05) + ')';
          circ(mx + i * 0.2, my - i * 0.42, r * (1 - i * 0.1)); ctx.fill();
        }
        const g = rg(mx - 0.18, my - 0.18, 0.05, mx, my, r, [[0, '#fffbe6'], [0.4, '#fde047'], [0.7, '#fb923c'], [1, '#b91c1c']]);
        ctx.fillStyle = g; circ(mx, my, r); ctx.fill();
        strokeInk(0.065, '#7f1d1d');
        // 소용돌이 불꽃 가닥
        ctx.strokeStyle = 'rgba(254,240,138,0.85)'; ctx.lineWidth = 0.09; ctx.lineCap = 'round';
        ctx.beginPath(); ctx.arc(mx, my, r * 0.62, time * 6, time * 6 + 2.2); ctx.stroke();
        ctx.beginPath(); ctx.arc(mx, my, r * 0.4, time * 6 + Math.PI, time * 6 + Math.PI + 1.6); ctx.stroke();
        ctx.fillStyle = '#fff7cc'; circ(mx - 0.1, my - 0.1, 0.16); ctx.fill();
      } else {
        // 로켓
        ctx.save(); ctx.translate(mx, my);
        rr(0.28, -0.4, 0.2, 0.9, 0.09); ctx.fillStyle = 'rgba(220,228,240,0.35)'; ctx.fill();
        // 꼬리 연기
        for (let i = 3; i >= 1; i--) { ctx.fillStyle = 'rgba(220,228,240,' + (0.3 - i * 0.07) + ')'; circ((i % 2 ? 1 : -1) * 0.16 * i, 0.8 + i * 0.3, 0.24 - i * 0.03); ctx.fill(); }
        uRR(-0.27, -0.74, 0.54, 1.18, 0.24, lg(-0.27, 0, 0.27, 0, [[0, '#ffffff'], [0.5, '#d4dde9'], [1, '#8492a8']]), 0.06);
        uPoly([[-0.27, -0.52], [0, -1.04], [0.27, -0.52]], '#ef4444', 0.055);
        uPoly([[-0.27, 0.12], [-0.55, 0.54], [-0.27, 0.42]], '#ef4444', 0.055);
        uPoly([[0.27, 0.12], [0.55, 0.54], [0.27, 0.42]], '#ef4444', 0.055);
        uCirc(0, -0.14, 0.15, rg(-0.04, -0.18, 0.01, 0, -0.14, 0.16, [[0, '#e0f2fe'], [1, '#38bdf8']]), 0.05);
        ctx.fillStyle = '#f6c453'; rr(-0.27, 0.3, 0.54, 0.09, 0.03); ctx.fill(); strokeInk(0.035);
        // 분사 화염
        const fl = 0.9 + 0.1 * Math.sin(time * 40);
        const gl = rg(0, 0.86, 0.03, 0, 0.86, 0.56 * fl, [[0, '#fffbe6'], [0.35, '#fde047'], [0.65, '#fb923c'], [1, 'rgba(239,68,68,0)']]);
        ctx.fillStyle = gl; circ(0, 0.86, 0.56 * fl); ctx.fill();
        uPoly([[-0.14, 0.48], [0, 1.1 * fl], [0.14, 0.48]], '#fef3c7', 0.045, '#c2410c');
        ctx.restore();
      }
    } else if (s.cardId === 'arrows') {
      const n = 18;
      for (let i = 0; i < n; i++) {
        const a = (i * 2.399) % TAU, rr0 = s.radius * Math.sqrt((i + 0.5) / n);
        const tx = s.x + Math.cos(a) * rr0, ty = s.y + Math.sin(a) * rr0 * 0.85;
        const delay = (i % 5) * 0.08;
        const pp = Math.max(0, Math.min(1, (prog - delay) * 1.6));
        if (pp <= 0) continue;
        const yy = ty - (1 - pp) * 9;
        // 낙하 궤적
        ctx.strokeStyle = 'rgba(255,255,255,0.25)'; ctx.lineWidth = 0.07;
        ctx.beginPath(); ctx.moveTo(tx, yy - 1.4); ctx.lineTo(tx, yy); ctx.stroke();
        ctx.save(); ctx.translate(tx, yy); ctx.rotate(0.12);
        ctx.strokeStyle = INK; ctx.lineWidth = 0.11; ctx.beginPath(); ctx.moveTo(0, -0.6); ctx.lineTo(0, 0.3); ctx.stroke();
        ctx.strokeStyle = '#e2cba0'; ctx.lineWidth = 0.06; ctx.beginPath(); ctx.moveTo(0, -0.6); ctx.lineTo(0, 0.3); ctx.stroke();
        uPoly([[0, 0.46], [-0.1, 0.22], [0.1, 0.22]], '#e2e8f0', 0.04);
        ctx.fillStyle = '#f87171'; poly([[0, -0.62], [-0.12, -0.4], [0, -0.46], [0.12, -0.4]]); ctx.fill(); strokeInk(0.03);
        ctx.restore();
      }
    } else if (s.cardId === 'zap') {
      if (prog > 0.3) {
        ctx.lineCap = 'round'; ctx.lineJoin = 'round';
        for (let i = 0; i < 5; i++) {
          const a = (i / 5) * TAU + 0.4;
          const ex = s.x + Math.cos(a) * s.radius * 0.8, ey = s.y + Math.sin(a) * s.radius * 0.6;
          const pts = [[s.x + (Math.random() - 0.5) * 0.4, s.y - 9]];
          const segs = 7;
          for (let k = 1; k <= segs; k++) {
            const tt = k / segs;
            pts.push([s.x + (ex - s.x) * tt + (Math.random() - 0.5) * 0.6 * (1 - tt * 0.4), s.y - 9 + (s.y + (ey - s.y) * tt - (s.y - 9)) * tt + 0]);
          }
          for (const [w, col, al] of [[0.34, 'rgba(96,165,250,' + (0.35 + 0.25 * Math.random()) + ')', 1], [0.18, 'rgba(147,197,253,' + (0.6 + 0.4 * Math.random()) + ')', 1], [0.07, 'rgba(255,255,255,' + (0.85 + 0.15 * Math.random()) + ')', 1]]) {
            ctx.strokeStyle = col; ctx.lineWidth = w;
            ctx.beginPath(); ctx.moveTo(pts[0][0], pts[0][1]);
            for (let k = 1; k < pts.length; k++) ctx.lineTo(pts[k][0], pts[k][1]);
            ctx.stroke();
          }
        }
        // 중앙 전격 광휘
        const gl = rg(s.x, s.y, 0.02, s.x, s.y, s.radius * 0.7, [[0, 'rgba(224,242,254,0.7)'], [0.5, 'rgba(147,197,253,0.35)'], [1, 'rgba(59,130,246,0)']]);
        ctx.fillStyle = gl; circ(s.x, s.y, s.radius * 0.7); ctx.fill();
      }
    }
    ctx.restore();
  }

  /* ---------------- 이펙트 ---------------- */
  function drawEffect(e, time) {
    const pr = 1 - Math.max(0, Math.min(1, e.life / e.max)); // 0→1
    ctx.save();
    if (e.t === 'dmg') {
      const sc = pr < 0.2 ? 0.8 + pr * 1.8 : 1.16 - Math.min(0.16, (pr - 0.2) * 0.4);
      ctx.globalAlpha = Math.min(1, (e.life / e.max) * 1.7);
      ctx.font = '900 ' + ((e.big ? 0.6 : 0.44) * sc) + 'px Pretendard, sans-serif';
      ctx.textAlign = 'center'; ctx.textBaseline = 'middle';
      ctx.lineJoin = 'round'; ctx.lineWidth = 0.13; ctx.strokeStyle = 'rgba(22,12,6,0.92)';
      ctx.strokeText(e.v, e.x, e.y);
      ctx.fillStyle = e.big ? '#fde047' : '#ffffff';
      ctx.fillText(e.v, e.x, e.y);
    } else if (e.t === 'slash') {
      const a = 1 - pr;
      ctx.globalAlpha = a;
      ctx.lineCap = 'round';
      if (e.spin) {
        // 발키리 360° 회전 베기
        for (let i = 0; i < 3; i++) {
          const rd = e.r * (0.55 + 0.45 * pr);
          ctx.strokeStyle = 'rgba(255,255,255,0.35)'; ctx.lineWidth = e.big ? 0.34 : 0.24;
          ctx.beginPath(); ctx.arc(e.x, e.y, rd, time * 8 + i * 2.1, time * 8 + i * 2.1 + 1.9); ctx.stroke();
          ctx.strokeStyle = e.team != null ? TCL[e.team] : '#ffffff'; ctx.lineWidth = e.big ? 0.2 : 0.14;
          ctx.beginPath(); ctx.arc(e.x, e.y, rd, time * 8 + i * 2.1, time * 8 + i * 2.1 + 1.9); ctx.stroke();
          ctx.strokeStyle = '#ffffff'; ctx.lineWidth = 0.06;
          ctx.beginPath(); ctx.arc(e.x, e.y, rd, time * 8 + i * 2.1 + 0.5, time * 8 + i * 2.1 + 1.5); ctx.stroke();
        }
      } else {
        ctx.translate(e.x, e.y); ctx.rotate(e.ang != null ? e.ang : 0);
        const rd = e.r * (0.7 + 0.5 * pr);
        ctx.strokeStyle = e.team != null ? TCL[e.team] : '#ffffff'; ctx.lineWidth = (e.big ? 0.22 : 0.15);
        ctx.beginPath(); ctx.arc(0, 0, rd, -1.0, 1.0); ctx.stroke();
        ctx.strokeStyle = '#ffffff'; ctx.lineWidth = 0.06;
        ctx.beginPath(); ctx.arc(0, 0, rd + 0.07, -0.75, 0.75); ctx.stroke();
      }
    } else if (e.t === 'poof') {
      // 사망 연출: 팀 컬러 연기 + 영혼 불빛 + 파편
      const a = 1 - pr;
      ctx.globalAlpha = a * 0.85;
      const n = e.big ? 9 : 5;
      for (let i = 0; i < n; i++) {
        const ang = (i / n) * TAU + 0.3;
        const rr0 = pr * (e.big ? 1.15 : 0.6);
        ctx.fillStyle = i % 2 ? (e.team != null ? TC[e.team] : '#cbd5e1') : '#f1f5f9';
        circ(e.x + Math.cos(ang) * rr0, e.y - 0.2 + Math.sin(ang) * rr0 * 0.6, (e.big ? 0.34 : 0.22) * (1 - pr * 0.5)); ctx.fill();
      }
      ctx.globalAlpha = a * 0.5; ctx.fillStyle = '#f1f5f9';
      circ(e.x, e.y - 0.3 - pr * 0.4, (e.big ? 0.48 : 0.28) * (1 - pr * 0.4)); ctx.fill();
      // 상승하는 영혼 (작은 빛무리 + 꼬리)
      const sy = e.y - 0.35 - pr * 1.35;
      ctx.globalAlpha = a * 0.9;
      const gl = rg(e.x, sy, 0.01, e.x, sy, 0.34, [[0, 'rgba(224,242,254,0.95)'], [0.5, 'rgba(147,197,253,0.5)'], [1, 'rgba(147,197,253,0)']]);
      ctx.fillStyle = gl; circ(e.x, sy, 0.34); ctx.fill();
      ctx.fillStyle = 'rgba(255,255,255,' + (a * 0.9) + ')';
      ell(e.x, sy, 0.1, 0.14); ctx.fill();
      ell(e.x, sy + 0.17, 0.06, 0.1); ctx.fill();
      ctx.fillStyle = 'rgba(30,41,59,' + (a * 0.7) + ')';
      circ(e.x - 0.04, sy - 0.02, 0.022); ctx.fill(); circ(e.x + 0.04, sy - 0.02, 0.022); ctx.fill();
    } else if (e.t === 'ring') {
      // 배치/각성 링: 이중 링 + 엘릭서 방울
      ctx.globalAlpha = (1 - pr) * 0.95;
      const rx = 0.25 + e.r * pr, ry = rx * 0.55;
      ctx.strokeStyle = TC[e.team]; ctx.lineWidth = 0.14;
      ell(e.x, e.y, rx, ry); ctx.stroke();
      ctx.strokeStyle = 'rgba(255,255,255,0.9)'; ctx.lineWidth = 0.05;
      ell(e.x, e.y, rx, ry); ctx.stroke();
      ctx.strokeStyle = 'rgba(232,121,249,0.7)'; ctx.lineWidth = 0.07;
      ell(e.x, e.y, rx * 0.62, ry * 0.62); ctx.stroke();
      // 튀는 엘릭서 방울
      ctx.fillStyle = '#e879f9';
      for (let i = 0; i < 5; i++) {
        const ang = i * 1.257 + 0.4;
        const d = e.r * 0.5 + pr * e.r * 0.75;
        circ(e.x + Math.cos(ang) * d, e.y + Math.sin(ang) * d * 0.55 - pr * 0.5 * (1 - pr) * 2, 0.075 * (1 - pr * 0.6)); ctx.fill();
      }
    } else if (e.t === 'spellmark') {
      const isZap = e.kind === 'zap';
      ctx.globalAlpha = 0.25 + 0.2 * Math.sin(time * 16);
      const gl = rg(e.x, e.y, 0.05, e.x, e.y, e.r * 0.95, isZap ? [[0, 'rgba(191,219,254,0.5)'], [0.7, 'rgba(96,165,250,0.3)'], [1, 'rgba(59,130,246,0)']] : [[0, 'rgba(254,215,170,0.55)'], [0.7, 'rgba(251,146,60,0.3)'], [1, 'rgba(239,68,68,0)']]);
      ctx.fillStyle = gl; circ(e.x, e.y, e.r * 0.95); ctx.fill();
    } else if (e.t === 'explosion') {
      drawExplosion(e, pr, time);
    } else if (e.t === 'towerCrash') {
      // 타워 붕괴: 석조 파편 + 먼지 구름 + 충격파 + 불티
      const a = 1 - pr;
      const bigK = e.king ? 1.8 : 1.2;
      // 충격파 링
      ctx.globalAlpha = a * 0.85; ctx.strokeStyle = '#fff7dc'; ctx.lineWidth = 0.22;
      const rw = (e.king ? 2.6 : 1.7) * pr + 0.4;
      ell(e.x, e.y, rw, rw * 0.58); ctx.stroke();
      ctx.strokeStyle = TC[e.team]; ctx.lineWidth = 0.12;
      ell(e.x, e.y, rw * 0.86, rw * 0.86 * 0.58); ctx.stroke();
      // 먼지 구름
      ctx.globalAlpha = a * 0.6;
      for (let i = 0; i < 7; i++) {
        const ang = i * 0.9 + 0.25;
        const d = pr * 1.1 * bigK * (0.6 + (i % 3) * 0.25);
        ctx.fillStyle = i % 2 ? '#cfd6e0' : '#9aa3b2';
        circ(e.x + Math.cos(ang) * d, e.y - 0.25 + Math.sin(ang) * d * 0.55 - pr * 0.5, (0.36 - pr * 0.1) * bigK); ctx.fill();
      }
      // 튀는 돌덩이 (잉크 외곽)
      for (let i = 0; i < 16; i++) {
        const ang = i * 0.87 + 0.3;
        const d = pr * (1.2 + (i % 4) * 0.35) * bigK;
        const px = e.x + Math.cos(ang) * d, py = e.y + Math.sin(ang) * d * 0.55 - pr * 1.3 * (0.6 + (i % 3) * 0.2) - (i % 3) * 0.15;
        ctx.save(); ctx.translate(px, py); ctx.rotate(ang + pr * 6);
        ctx.globalAlpha = Math.min(1, a * 1.4);
        const ss = (0.15 + (i % 3) * 0.05) * (e.king ? 1.25 : 1);
        rrInk(-ss, -ss * 0.75, ss * 2, ss * 1.5, ss * 0.3, i % 2 ? '#a9a190' : '#847d6e', 0.05);
        ctx.fillStyle = 'rgba(255,250,236,0.3)'; ctx.fillRect(-ss * 0.7, -ss * 0.55, ss * 1.2, ss * 0.35);
        ctx.restore();
      }
      // 불티
      ctx.globalAlpha = a;
      for (let i = 0; i < 8; i++) {
        const ang = i * 1.37 + pr * 2; const d = pr * 1.5 * bigK;
        ctx.fillStyle = 'rgba(253,186,116,' + a + ')';
        circ(e.x + Math.cos(ang) * d, e.y - 0.4 - pr * 1.1 + Math.sin(ang) * d * 0.4, 0.06 * a + 0.02); ctx.fill();
      }
    } else if (e.t === 'crown') {
      const yy = e.y - pr * 1.35;
      ctx.globalAlpha = pr < 0.8 ? 1 : (1 - pr) / 0.2;
      const glow = rg(e.x, yy, 0.05, e.x, yy, 1.25, [[0, 'rgba(254,240,138,0.85)'], [0.5, 'rgba(253,224,71,0.35)'], [1, 'rgba(254,240,138,0)']]);
      ctx.fillStyle = glow; circ(e.x, yy, 1.25); ctx.fill();
      // 빛살
      ctx.save(); ctx.translate(e.x, yy); ctx.rotate(time * 1.5);
      for (let i = 0; i < 8; i++) {
        ctx.rotate(TAU / 8);
        ctx.fillStyle = 'rgba(254,240,138,0.35)';
        poly([[0.5, 0], [1.05, -0.08], [1.05, 0.08]]); ctx.fill();
      }
      ctx.restore();
      drawCrown(e.x, yy, 0.54, '#ffd34d', '#8a4b0c');
      ctx.font = '900 0.48px Pretendard, sans-serif'; ctx.textAlign = 'center'; ctx.textBaseline = 'middle';
      ctx.lineJoin = 'round'; ctx.lineWidth = 0.13; ctx.strokeStyle = 'rgba(22,12,6,0.92)'; ctx.strokeText('크라운!', e.x, yy - 0.82);
      ctx.fillStyle = '#fde047'; ctx.fillText('크라운!', e.x, yy - 0.82);
    } else if (e.t === 'spark') {
      ctx.globalAlpha = 1 - pr;
      // 별 모양 섬광
      ctx.translate(e.x, e.y); ctx.rotate(pr * 0.6);
      const rr0 = 0.16 + pr * 0.26;
      ctx.fillStyle = e.team != null ? TCL[e.team] : '#ffffff';
      for (let i = 0; i < 4; i++) {
        ctx.rotate(Math.PI / 4);
        poly([[0, -rr0 * 1.3], [rr0 * 0.2, -rr0 * 0.2], [rr0 * 1.3, 0], [rr0 * 0.2, rr0 * 0.2], [0, rr0 * 1.3], [-rr0 * 0.2, rr0 * 0.2], [-rr0 * 1.3, 0], [-rr0 * 0.2, -rr0 * 0.2]]);
        ctx.fill();
      }
      ctx.fillStyle = '#ffffff'; circ(0, 0, rr0 * 0.35); ctx.fill();
    } else if (e.t === 'muzzle') {
      // 대포 총구 화염·연기 (추가 이펙트)
      const a = 1 - pr;
      ctx.globalAlpha = a;
      ctx.translate(e.x, e.y); ctx.rotate(e.ang || 0);
      const g = rg(0.55, 0, 0.03, 0.55, 0, 0.8, [[0, '#fffde7'], [0.3, '#fde047'], [0.6, '#fb923c'], [1, 'rgba(239,68,68,0)']]);
      ctx.fillStyle = g; circ(0.55, 0, 0.72 + pr * 0.22); ctx.fill();
      ctx.fillStyle = 'rgba(226,232,240,' + (a * 0.6) + ')';
      circ(0.72 + pr * 0.55, -0.18 - pr * 0.25, 0.22); ctx.fill();
      circ(0.9 + pr * 0.55, 0.14 - pr * 0.18, 0.16); ctx.fill();
      circ(0.6 + pr * 0.4, 0.26 - pr * 0.1, 0.13); ctx.fill();
    }
    ctx.restore();
  }

  function drawExplosion(e, pr, time) {
    const a = 1 - pr;
    const R = e.r;
    if (e.kind === 'zap') {
      ctx.globalAlpha = a;
      const g = rg(e.x, e.y, 0.05, e.x, e.y, R * (0.6 + pr * 0.5), [[0, 'rgba(255,255,255,0.98)'], [0.35, 'rgba(147,197,253,0.8)'], [1, 'rgba(59,130,246,0)']]);
      ctx.fillStyle = g; circ(e.x, e.y, R * (0.6 + pr * 0.5)); ctx.fill();
      ctx.strokeStyle = 'rgba(224,242,254,' + a + ')'; ctx.lineWidth = 0.16; ctx.lineCap = 'round';
      for (let i = 0; i < 8; i++) {
        const ang = i * 0.785 + pr * 1.2;
        ctx.beginPath(); ctx.moveTo(e.x + Math.cos(ang) * R * 0.2, e.y + Math.sin(ang) * R * 0.2 * 0.7);
        ctx.lineTo(e.x + Math.cos(ang) * R * (0.4 + pr * 0.7), e.y + Math.sin(ang) * R * (0.4 + pr * 0.7) * 0.7); ctx.stroke();
      }
      ctx.strokeStyle = 'rgba(255,255,255,' + a + ')'; ctx.lineWidth = 0.07;
      for (let i = 0; i < 6; i++) {
        const ang = i * 1.047 + pr * 1.2 + 0.5;
        ctx.beginPath(); ctx.moveTo(e.x + Math.cos(ang) * R * 0.2, e.y + Math.sin(ang) * R * 0.2 * 0.7);
        ctx.lineTo(e.x + Math.cos(ang) * R * (0.5 + pr * 0.75), e.y + Math.sin(ang) * R * (0.5 + pr * 0.75) * 0.7); ctx.stroke();
      }
      return;
    }
    if (e.kind === 'arrows') {
      ctx.globalAlpha = a * 0.85;
      for (let i = 0; i < 18; i++) {
        const ang = (i * 2.399) % TAU, rr0 = R * Math.sqrt((i + 0.5) / 18);
        const px = e.x + Math.cos(ang) * rr0, py = e.y + Math.sin(ang) * rr0 * 0.85;
        ctx.strokeStyle = 'rgba(255,255,255,' + a + ')'; ctx.lineWidth = 0.07; ctx.lineCap = 'round';
        ctx.beginPath(); ctx.moveTo(px, py - 0.36); ctx.lineTo(px, py + 0.12); ctx.stroke();
        ctx.fillStyle = 'rgba(255,240,200,' + (a * 0.9) + ')'; circ(px, py, 0.04 + pr * 0.05); ctx.fill();
      }
      return;
    }
    // 화염/폭발
    const rad = R * (0.55 + pr * 0.62);
    if (e.kind === 'rocket') {
      // 로켓: 강렬한 백색 섬광 → 화염 구 → 연기 고리
      ctx.globalAlpha = a;
      const fg = rg(e.x, e.y, 0.05, e.x, e.y, rad * 1.15, [[0, 'rgba(255,255,255,' + a + ')'], [0.25, 'rgba(254,240,138,' + a + ')'], [0.55, 'rgba(251,146,60,' + a + ')'], [0.85, 'rgba(185,28,28,' + a * 0.7 + ')'], [1, 'rgba(60,15,15,0)']]);
      ctx.fillStyle = fg; circ(e.x, e.y, rad * 1.15); ctx.fill();
      // 충격파 이중 링
      ctx.globalAlpha = a * 0.9; ctx.strokeStyle = '#fff7cc'; ctx.lineWidth = 0.24;
      ell(e.x, e.y, R * (0.35 + pr * 1.15), R * (0.35 + pr * 1.15) * 0.72); ctx.stroke();
      ctx.strokeStyle = 'rgba(255,255,255,0.6)'; ctx.lineWidth = 0.1;
      ell(e.x, e.y, R * (0.2 + pr * 0.8), R * (0.2 + pr * 0.8) * 0.72); ctx.stroke();
      // 연기 구름
      for (let i = 0; i < 8; i++) {
        const ang = i * 0.85 + 0.3; const d = R * (0.4 + pr * 0.9);
        ctx.globalAlpha = a * 0.55;
        ctx.fillStyle = i % 2 ? '#b8bcc4' : '#7c828c';
        circ(e.x + Math.cos(ang) * d, e.y + Math.sin(ang) * d * 0.6 - pr * 0.6, R * (0.3 + pr * 0.15)); ctx.fill();
      }
      // 파편 불티
      ctx.globalAlpha = a;
      for (let i = 0; i < 12; i++) {
        const ang = i * 1.37; const d = R * pr * 1.5;
        ctx.fillStyle = 'rgba(254,240,138,' + a + ')';
        circ(e.x + Math.cos(ang) * d, e.y - pr * 1.1 + Math.sin(ang) * d * 0.5, 0.055 * a + 0.02); ctx.fill();
      }
      return;
    }
    ctx.globalAlpha = 1;
    const g = rg(e.x - rad * 0.15, e.y - rad * 0.2, 0.05, e.x, e.y, rad, e.kind === 'fire'
      ? [[0, 'rgba(255,251,230,' + a + ')'], [0.25, 'rgba(254,240,138,' + a + ')'], [0.55, 'rgba(251,146,60,' + a + ')'], [0.85, 'rgba(220,38,38,' + a * 0.6 + ')'], [1, 'rgba(120,20,20,0)']]
      : [[0, 'rgba(255,255,240,' + a + ')'], [0.35, 'rgba(254,215,120,' + a + ')'], [0.7, 'rgba(251,146,60,' + a * 0.8 + ')'], [1, 'rgba(239,68,68,0)']]);
    // 꽃잎 모양 불길 (작은 원 여러 개로 울퉁불퉁)
    ctx.fillStyle = g; circ(e.x, e.y, rad); ctx.fill();
    for (let i = 0; i < 6; i++) {
      const ang = i * 1.047 + 0.4 + pr * 0.5;
      ctx.globalAlpha = a * 0.9;
      circ(e.x + Math.cos(ang) * rad * 0.55, e.y + Math.sin(ang) * rad * 0.4, rad * 0.4); ctx.fill();
    }
    // 충격파 링
    ctx.globalAlpha = a * 0.85; ctx.strokeStyle = '#fff7cc'; ctx.lineWidth = 0.13;
    ell(e.x, e.y, R * (0.3 + pr * 0.9), R * (0.3 + pr * 0.9) * 0.72); ctx.stroke();
    // 연기 + 불티
    ctx.globalAlpha = a * 0.45;
    for (let i = 0; i < 4; i++) {
      const ang = i * 1.57 + 0.6;
      ctx.fillStyle = '#9aa0aa';
      circ(e.x + Math.cos(ang) * R * (0.35 + pr * 0.7), e.y - pr * 0.4 + Math.sin(ang) * R * 0.3, R * 0.28 * (0.7 + pr * 0.4)); ctx.fill();
    }
    ctx.globalAlpha = a;
    ctx.fillStyle = '#fde68a';
    for (let i = 0; i < 6; i++) {
      const ang = i * 1.05 + 0.2; const d = R * pr * 1.25;
      circ(e.x + Math.cos(ang) * d, e.y - pr * 0.9 + Math.sin(ang) * d * 0.5, 0.05 * a + 0.018); ctx.fill();
    }
  }

  /* ---------------- 파트너 배치 예고(고스트) ---------------- */
  function drawGhost(g, time) {
    const card = RY.CARDS[g.cardId];
    if (!card) return;
    const pr = 1 - g.t / g.total;
    ctx.save();
    ctx.globalAlpha = 0.6 + 0.25 * Math.sin(time * 14);
    ctx.strokeStyle = TC[g.team]; ctx.lineWidth = 0.12;
    ctx.setLineDash([0.35, 0.25]);
    ell(g.x, g.y, 0.85, 0.6); ctx.stroke();
    ctx.setLineDash([]);
    ctx.globalAlpha = 0.9;
    ctx.strokeStyle = '#fef08a'; ctx.lineWidth = 0.1;
    ctx.beginPath(); ctx.ellipse(g.x, g.y, 0.85, 0.6, 0, -Math.PI / 2, -Math.PI / 2 + TAU * (1 - pr)); ctx.stroke();
    ctx.restore();
    if (card.kind !== 'spell') {
      ctx.save();
      ctx.translate(g.x, g.y);
      ctx.globalAlpha = 0.5;
      drawUnitBody(card, g.team, { time, alpha: 0.5, scale: 0.85, deploy: 0 });
      ctx.restore();
    }
    const isPartner = g.team === 0 && g.playerId !== 0;
    const label = (isPartner ? '🤝 파트너: ' : '') + card.name;
    ctx.save();
    ctx.font = '900 0.5px Pretendard, sans-serif';
    const tw = ctx.measureText(label).width + 0.55;
    ctx.fillStyle = 'rgba(8,15,30,0.9)';
    rr(g.x - tw / 2, g.y - 2.14, tw, 0.72, 0.2); ctx.fill();
    ctx.strokeStyle = isPartner ? '#fde047' : TC[g.team]; ctx.lineWidth = 0.08; ctx.stroke();
    ctx.fillStyle = '#fef9c3'; ctx.textAlign = 'center'; ctx.textBaseline = 'middle';
    ctx.fillText(label, g.x, g.y - 1.78);
    ctx.restore();
  }

  /* ============================================================
     카드 포트레이트 (캔버스 고퀄 카툰 일러스트 · 19종 통일 화풍)
  ============================================================ */
  function drawPortraitBg(card, team) {
    const kind = card.kind || 'troop';
    const rar = RARITY[card.rarity] || RARITY.common;
    // 배경 그라데이션
    let c0, c1, c2;
    if (kind === 'spell') { c0 = '#5b2330'; c1 = '#2c0f22'; c2 = '#13060f'; }
    else if (kind === 'building') { c0 = '#3d4a66'; c1 = '#1c2538'; c2 = '#0a0f1a'; }
    else { c0 = '#3c78c9'; c1 = '#1b3a72'; c2 = '#0a1730'; }
    const g = lg(0, -2, 0, 2, [[0, c0], [0.55, c1], [1, c2]]);
    ctx.fillStyle = g; ctx.fillRect(-2, -2, 4, 4);
    // 후광 (팀 컬러/레어리티)
    const hx = 0, hy = -0.35;
    const hg = rg(hx, hy, 0.05, hx, hy, 2.3, [[0, hexA(rar[0], 0.5)], [0.5, hexA(TC[team], 0.22)], [1, 'rgba(0,0,0,0)']]);
    ctx.fillStyle = hg; ctx.fillRect(-2, -2, 4, 4);
    // 빛살 (부채꼴)
    ctx.save();
    ctx.translate(hx, hy);
    for (let i = 0; i < 12; i++) {
      ctx.rotate(TAU / 12);
      ctx.fillStyle = 'rgba(255,255,255,' + (i % 2 ? 0.055 : 0.025) + ')';
      ctx.beginPath(); ctx.moveTo(0, 0); ctx.lineTo(2.6, -0.34); ctx.lineTo(2.6, 0.34); ctx.closePath(); ctx.fill();
    }
    ctx.restore();
    // 바닥 원형 무대
    ctx.save();
    const fg = rg(0, 1.7, 0.05, 0, 1.7, 1.75, [[0, hexA(rar[0], 0.4)], [0.55, hexA(rar[0], 0.12)], [1, 'rgba(0,0,0,0)']]);
    ctx.fillStyle = fg; ell(0, 1.7, 1.9, 0.62); ctx.fill();
    ctx.strokeStyle = hexA(rar[0], 0.55); ctx.lineWidth = 0.05; ell(0, 1.7, 1.35, 0.42); ctx.stroke();
    ctx.strokeStyle = hexA(rar[2], 0.3); ctx.lineWidth = 0.025; ell(0, 1.7, 1.55, 0.5); ctx.stroke();
    ctx.restore();
    // 반짝이
    const rb = mulberry32(card.id.length * 71 + card.cost * 13 + (card.name.charCodeAt(0) || 1));
    for (let i = 0; i < 12; i++) {
      const px = -1.7 + rb() * 3.4, py = -1.8 + rb() * 3.1, ss = 0.03 + rb() * 0.05;
      ctx.fillStyle = 'rgba(255,255,255,' + (0.25 + rb() * 0.5) + ')';
      ctx.beginPath(); ctx.moveTo(px, py - ss * 1.6); ctx.lineTo(px + ss * 0.5, py); ctx.lineTo(px, py + ss * 1.6); ctx.lineTo(px - ss * 0.5, py); ctx.closePath(); ctx.fill();
    }
    // 아래쪽 비네트
    const vg = lg(0, 0.9, 0, 2, [[0, 'rgba(0,0,0,0)'], [1, 'rgba(4,6,14,0.72)']]);
    ctx.fillStyle = vg; ctx.fillRect(-2, 0.8, 4, 1.2);
  }
  function hexA(hex, a) {
    const n = parseInt(hex.slice(1), 16);
    return 'rgba(' + ((n >> 16) & 255) + ',' + ((n >> 8) & 255) + ',' + (n & 255) + ',' + a + ')';
  }

  const PORTRAIT_FIT = {
    giant: { zoom: 1.2, fy: 3.76 }, hog: { zoom: 1.9, fy: 3.7 }, minipekka: { zoom: 1.78, fy: 3.72 },
    knight: { zoom: 2.2, fy: 3.76 }, valkyrie: { zoom: 1.98, fy: 3.74 }, barbarians: { zoom: 2.12, fy: 3.76 },
    wizard: { zoom: 1.86, fy: 3.74 }, musketeer: { zoom: 2.08, fy: 3.74 }, archers: { zoom: 2.42, fy: 3.76 },
    speargoblins: { zoom: 2.35, fy: 3.76 }, skarmy: { zoom: 2.75, fy: 3.68 }, minions: { zoom: 2.25, fy: 3.5 },
    babydragon: { zoom: 1.62, fy: 3.62 }, cannon: { zoom: 2.0, fy: 3.68, aim: -1.0 }, inferno: { zoom: 1.86, fy: 3.8 },
  };

  function drawPortrait(card, team) {
    drawPortraitBg(card, team);
    if (card.kind === 'spell') { drawSpellIcon(card, team); return; }
    const fit = PORTRAIT_FIT[card.id] || { zoom: 1.1, fy: 3.68 };
    const gy = fit.fy - 2;
    ctx.save();
    // 접지 그림자
    ctx.fillStyle = 'rgba(0,0,0,0.4)'; ell(0, gy - 0.02, 0.62 * fit.zoom, 0.2 * fit.zoom); ctx.fill();
    ctx.translate(0, gy);
    drawUnitBody(card, team, { scale: fit.zoom, time: 1.3, deploy: 0, facing: 1, attackT: 0, aim: fit.aim });
    ctx.restore();
    // 좌상단 광택 (유리 질감)
    const gl = lg(-2.2, -2.2, 0.8, 0.4, [[0, 'rgba(255,255,255,0.24)'], [0.6, 'rgba(255,255,255,0.03)'], [1, 'rgba(255,255,255,0)']]);
    ctx.fillStyle = gl; ctx.beginPath(); ctx.moveTo(-2, -2); ctx.lineTo(0.1, -2); ctx.lineTo(-1.6, 0.7); ctx.lineTo(-2, 0.7); ctx.closePath(); ctx.fill();
  }

  Rn.drawCardIcon = function (canvas, cardId, team, size) {
    const card = RY.CARDS[cardId];
    if (!card || !canvas) return;
    const mult = Math.min(3, Math.max(2, window.devicePixelRatio || 1));
    const px = Math.max(48, Math.round((size || 64) * mult));
    canvas.width = px; canvas.height = px;
    const c = canvas.getContext('2d');
    const old = ctx;
    ctx = c;
    ctx.setTransform(px / 4, 0, 0, px / 4, px / 2, px / 2);
    try { drawPortrait(card, team == null ? 0 : team); } catch (e) { if (window.console) console.warn('icon', e); }
    ctx = old;
  };

  function drawSpellIcon(card, team) {
    const id = card.id;
    ctx.save();
    if (id === 'fireball') {
      // 궤적 불꽃 고리 + 거대한 불덩이
      for (let i = 5; i >= 1; i--) {
        ctx.fillStyle = 'rgba(251,' + (100 + i * 16) + ',40,' + (0.55 - i * 0.075) + ')';
        circ(0.1 - i * 0.16, -0.9 - i * 0.2, 0.72 - i * 0.085); ctx.fill();
      }
      const g = rg(-0.1, -1.0, 0.05, 0.12, -0.78, 0.92, [[0, '#fffbe6'], [0.35, '#fde047'], [0.65, '#fb923c'], [1, '#b91c1c']]);
      ctx.fillStyle = g; circ(0.12, -0.78, 0.86); ctx.fill();
      strokeInk(0.075, '#7f1d1d');
      ctx.strokeStyle = 'rgba(254,240,138,0.9)'; ctx.lineWidth = 0.12; ctx.lineCap = 'round';
      ctx.beginPath(); ctx.arc(0.12, -0.78, 0.54, 0.2, 2.5); ctx.stroke();
      ctx.beginPath(); ctx.arc(0.12, -0.78, 0.34, 3.4, 5.6); ctx.stroke();
      ctx.fillStyle = '#fff7cc'; circ(0.0, -0.92, 0.2); ctx.fill();
      // 불티
      ctx.fillStyle = '#fde68a'; circ(-0.6, -1.5, 0.08); ctx.fill(); circ(0.9, -1.6, 0.065); ctx.fill(); circ(1.0, -0.5, 0.05); ctx.fill();
    } else if (id === 'arrows') {
      const pos = [[-0.95, -0.55, 0.2], [-0.2, -1.1, 0.14], [0.5, -0.5, 0.2], [-0.6, -1.55, 0.24], [0.9, -1.25, 0.16], [0.1, -1.8, 0.12]];
      for (const [x, y, a] of pos) {
        ctx.save(); ctx.translate(x, y); ctx.rotate(a);
        ctx.strokeStyle = INK; ctx.lineWidth = 0.16; ctx.lineCap = 'round';
        ctx.beginPath(); ctx.moveTo(0, -0.62); ctx.lineTo(0, 0.5); ctx.stroke();
        ctx.strokeStyle = '#e2cba0'; ctx.lineWidth = 0.085;
        ctx.beginPath(); ctx.moveTo(0, -0.62); ctx.lineTo(0, 0.5); ctx.stroke();
        uPoly([[0, 0.86], [-0.18, 0.42], [0.18, 0.42]], lg(-0.18, 0, 0.18, 0, [[0, '#ffffff'], [1, '#94a3b8']]), 0.055);
        ctx.fillStyle = '#f87171'; poly([[0, -0.66], [-0.2, -0.36], [0, -0.46], [0.2, -0.36]]); ctx.fill(); strokeInk(0.045);
        ctx.fillStyle = '#f8fafc'; poly([[0, -0.66], [-0.13, -0.52], [0, -0.58], [0.13, -0.52]]); ctx.fill();
        ctx.restore();
      }
      // 낙하 충격 별
      ctx.strokeStyle = 'rgba(255,255,255,0.8)'; ctx.lineWidth = 0.07;
      ctx.beginPath(); ctx.arc(0, 0.7, 1.0, 0.25, 2.9); ctx.stroke();
    } else if (id === 'zap') {
      const gl = rg(0, -0.4, 0.05, 0, -0.4, 1.9, [[0, 'rgba(191,219,254,0.6)'], [0.5, 'rgba(96,165,250,0.3)'], [1, 'rgba(59,130,246,0)']]);
      ctx.fillStyle = gl; circ(0, -0.4, 1.9); ctx.fill();
      // 번개줄기 (굵은 외곽 + 노랑 + 흰 심)
      const pts = [[0.55, -1.9], [-0.25, -0.95], [0.32, -0.86], [-0.15, -0.1], [0.25, -0.02], [-0.42, 1.05], [0.05, 0.5], [-0.6, 1.0]];
      for (const [w, col] of [[0.42, 'rgba(56,130,246,0.75)'], [0.26, '#fde047'], [0.1, '#ffffff']]) {
        ctx.strokeStyle = col; ctx.lineWidth = w; ctx.lineJoin = 'round'; ctx.lineCap = 'round';
        ctx.beginPath(); ctx.moveTo(pts[0][0], pts[0][1]);
        for (let i = 1; i < 7; i++) ctx.lineTo(pts[i][0], pts[i][1]);
        ctx.stroke();
      }
      // 갈라지는 잔가지
      ctx.strokeStyle = '#e0f2fe'; ctx.lineWidth = 0.09;
      ctx.beginPath(); ctx.moveTo(0.3, -0.86); ctx.lineTo(0.9, -0.55); ctx.lineTo(0.7, -0.35); ctx.moveTo(-0.15, -0.1); ctx.lineTo(-0.85, 0.15); ctx.lineTo(-0.6, 0.4); ctx.stroke();
      // 스파크
      ctx.fillStyle = '#fef08a'; circ(-0.8, -1.3, 0.075); ctx.fill(); circ(1.0, 0.3, 0.06); ctx.fill(); circ(0.7, 1.2, 0.05); ctx.fill();
    } else if (id === 'rocket') {
      // 연기 구름
      for (const [x, y, r] of [[-0.7, 1.2, 0.42], [-0.1, 1.35, 0.5], [0.55, 1.2, 0.4], [-0.5, 1.65, 0.3]]) { uCirc(x, y, r, '#cbd5e1', 0.06); ctx.fillStyle = 'rgba(255,255,255,0.4)'; circ(x - r * 0.25, y - r * 0.2, r * 0.4); ctx.fill(); }
      ctx.save(); ctx.translate(0.05, -0.35); ctx.rotate(0.55);
      // 분사 화염
      const gl = rg(0, 1.0, 0.03, 0, 1.0, 0.7, [[0, '#fffbe6'], [0.35, '#fde047'], [0.65, '#fb923c'], [1, 'rgba(239,68,68,0)']]);
      ctx.fillStyle = gl; circ(0, 1.0, 0.7); ctx.fill();
      uPoly([[-0.16, 0.6], [0, 1.35], [0.16, 0.6]], '#fef3c7', 0.05, '#c2410c');
      // 몸체
      uRR(-0.34, -0.8, 0.68, 1.52, 0.3, lg(-0.34, 0, 0.34, 0, [[0, '#ffffff'], [0.5, '#d4dde9'], [1, '#7c8aa0']]), 0.07);
      // 빨간 노즈콘
      uPoly([[-0.34, -0.56], [0, -1.18], [0.34, -0.56]], lg(-0.34, 0, 0.34, 0, [[0, '#ff8a80'], [0.5, '#ef4444'], [1, '#991b1b']]), 0.065);
      // 핀
      uPoly([[-0.34, 0.2], [-0.72, 0.74], [-0.34, 0.56]], '#ef4444', 0.065);
      uPoly([[0.34, 0.2], [0.72, 0.74], [0.34, 0.56]], '#ef4444', 0.065);
      // 창문
      uCirc(0, -0.12, 0.19, rg(-0.05, -0.18, 0.01, 0, -0.12, 0.2, [[0, '#e0f2fe'], [0.6, '#38bdf8'], [1, '#0369a1']]), 0.055);
      ctx.fillStyle = 'rgba(255,255,255,0.75)'; ell(-0.05, -0.19, 0.05, 0.03); ctx.fill();
      // 금장 띠 + 리벳
      ctx.fillStyle = '#f6c453'; rr(-0.345, 0.42, 0.69, 0.11, 0.04); ctx.fill(); strokeInk(0.04, '#7a4a10');
      for (let i = 0; i < 4; i++) { ctx.fillStyle = '#94a3b8'; circ(-0.2 + i * 0.13, 0.25, 0.03); ctx.fill(); }
      ctx.restore();
    }
    ctx.restore();
  }

  /* ============================================================
     프레임 그리기
  ============================================================ */
  Rn.draw = function (st, time, ui) {
    if (!ctx) return;
    computeView(); calcVis(); buildBg();
    ui = ui || {};

    // 화면 흔들림
    let sx = 0, sy = 0;
    if (shake.t > 0) {
      const a = (shake.t / shake.dur) * shake.mag;
      sx = (Math.random() - 0.5) * a * 2; sy = (Math.random() - 0.5) * a * 2;
    }

    ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
    ctx.fillStyle = '#0f2418'; ctx.fillRect(0, 0, W, H);
    // 정적 월드 캐시 (아레나 + 외부 환경 전체)
    ctx.imageSmoothingEnabled = true;
    ctx.drawImage(bgCanvas, -BGPAD + sx, -BGPAD + sy, W + BGPAD * 2, H + BGPAD * 2);

    ctx.save();
    ctx.translate(view.ox + sx, view.oy + sy);
    ctx.scale(view.s, view.s);

    // 동적 환경 (강 물결, 횃불, 깃발, 구름 그림자)
    drawRiverFx(time);
    drawEnvFx(time);

    // 배치 구역 하이라이트
    if (ui.drag && ui.drag.card) {
      const team = ui.drag.team != null ? ui.drag.team : 0;
      drawZones(st, team, ui.drag.card, ui.drag.overBoard ? { x: ui.drag.x, y: ui.drag.y, valid: ui.drag.valid } : null);
    } else if (ui.pointer && ui.pointer.card) {
      drawZones(st, ui.pointer.team != null ? ui.pointer.team : 0, ui.pointer.card, { x: ui.pointer.x, y: ui.pointer.y, valid: ui.pointer.valid });
    }

    // 주문 예고 원
    for (const s of st.spells) drawSpell(s, time);

    // 타워 + 유닛 (y 순서로 그리기)
    const drawables = [];
    for (const t of st.towers) if (t.alive) drawables.push({ y: t.y - 0.2, kind: 'tower', o: t });
    for (const u of st.units) drawables.push({ y: u.fly ? u.y + 2.5 : u.y, kind: 'unit', o: u });
    drawables.sort((a, b) => a.y - b.y);
    for (const d of drawables) {
      if (d.kind === 'tower') drawTower(d.o, time);
      else drawUnit(d.o, time);
    }
    // 무너진 타워 잔해 (유닛 아래 레이어)
    for (const t of st.towers) if (!t.alive) drawTower(t, time);

    // 파트너 고스트
    for (const g of st.ghosts || []) drawGhost(g, time);

    // 투사체
    for (const p of st.projs) drawProj(p, time);

    // 이펙트
    for (const e of st.effects) drawEffect(e, time);

    ctx.restore();

    // 화면 밖 어둡게 비네트 (은은하게)
    const vg = ctx.createRadialGradient(W / 2, H / 2, Math.min(W, H) * 0.42, W / 2, H / 2, Math.max(W, H) * 0.78);
    vg.addColorStop(0, 'rgba(0,0,0,0)'); vg.addColorStop(1, 'rgba(0,0,0,0.36)');
    ctx.fillStyle = vg; ctx.fillRect(0, 0, W, H);
    // 따뜻한 햇살 느낌 (좌상단)
    const sun = ctx.createRadialGradient(W * 0.18, H * 0.05, 10, W * 0.18, H * 0.05, Math.max(W, H) * 0.7);
    sun.addColorStop(0, 'rgba(255,238,180,0.10)'); sun.addColorStop(1, 'rgba(255,238,180,0)');
    ctx.fillStyle = sun; ctx.fillRect(0, 0, W, H);

    // 2배/3배 엘릭서 / 연장전 배너 효과(화면 테두리)
    if (st.phase !== 'ended') {
      const em = st.elixirMult || (st.doubleElixir ? 2 : 1);
      if (em === 3) {
        const a = 0.35 + 0.2 * Math.sin(time * 6);
        ctx.strokeStyle = 'rgba(232,121,249,' + a + ')'; ctx.lineWidth = 5;
        ctx.strokeRect(2, 2, W - 4, H - 4);
        ctx.strokeStyle = 'rgba(253,224,71,' + (a * 0.7) + ')'; ctx.lineWidth = 2;
        ctx.strokeRect(5, 5, W - 10, H - 10);
      } else if (em === 2) {
        const a = 0.25 + 0.15 * Math.sin(time * 5);
        ctx.strokeStyle = 'rgba(236,72,153,' + a + ')'; ctx.lineWidth = 4;
        ctx.strokeRect(2, 2, W - 4, H - 4);
      }
      if (st.phase === 'overtime') {
        const a = 0.3 + 0.2 * Math.sin(time * 7);
        ctx.strokeStyle = 'rgba(250,204,21,' + a + ')'; ctx.lineWidth = 4;
        ctx.strokeRect(2, 2, W - 4, H - 4);
      }
    }
  };
})();
