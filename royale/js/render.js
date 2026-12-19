/* 크라운 로얄 : 아레나 — 2D 캔버스 렌더러 (아레나·강·다리·타워·유닛 19종·투사체·이펙트) */
(function () {
  const RY = (window.RY = window.RY || {});
  const C = RY.C;
  const Rn = (RY.Render = {});
  const TC = ['#3b82f6', '#ef4444'];
  const TCD = ['#1d4ed8', '#b91c1c'];
  const TCL = ['#93c5fd', '#fca5a5'];
  const TAU = Math.PI * 2;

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

  /* ---------------- 작은 도형 도우미 (월드 좌표 = 타일 단위) ---------------- */
  function rr(x, y, w, h, r) {
    r = Math.min(r, w / 2, h / 2);
    ctx.beginPath();
    ctx.moveTo(x + r, y);
    ctx.arcTo(x + w, y, x + w, y + h, r);
    ctx.arcTo(x + w, y + h, x, y + h, r);
    ctx.arcTo(x, y + h, x, y, r);
    ctx.arcTo(x, y, x + w, y, r);
    ctx.closePath();
  }
  function ell(x, y, rx, ry) { ctx.beginPath(); ctx.ellipse(x, y, rx, ry, 0, 0, TAU); }
  function circ(x, y, r) { ctx.beginPath(); ctx.arc(x, y, r, 0, TAU); }
  function shadow(x, y, rx, ry, a) {
    ctx.fillStyle = 'rgba(0,0,0,' + (a == null ? 0.28 : a) + ')';
    ell(x, y, rx, ry); ctx.fill();
  }

  /* ---------------- 아레나 배경 (정적 캐시) ---------------- */
  let bgCanvas = null, bgKey = '';
  const tufts = [];
  (function () {
    let s = 777;
    const rnd = () => { s = (Math.imul(s, 1664525) + 1013904223) >>> 0; return s / 4294967296; };
    for (let i = 0; i < 150; i++) tufts.push({ x: rnd() * C.W, y: rnd() * C.H, s: 0.6 + rnd() * 0.7, k: rnd() < 0.16 ? 1 : 0, a: rnd() * 6 });
  })();

  function buildBg() {
    const px = Math.max(200, Math.round(C.W * view.s * dpr));
    const py = Math.max(300, Math.round(C.H * view.s * dpr));
    const key = px + 'x' + py;
    if (bgCanvas && bgKey === key) return;
    bgKey = key;
    bgCanvas = document.createElement('canvas');
    bgCanvas.width = px; bgCanvas.height = py;
    const b = bgCanvas.getContext('2d');
    b.setTransform(px / C.W, 0, 0, py / C.H, 0, 0);
    // 잔디 타일 (2x2 체크)
    for (let ty = 0; ty < C.H; ty += 2) {
      for (let tx = 0; tx < C.W; tx += 2) {
        const alt = ((tx / 2 + ty / 2) % 2) === 0;
        b.fillStyle = alt ? '#5aab4d' : '#4f9f45';
        b.fillRect(tx, ty, 2, 2);
      }
    }
    // 전체 대각 줄무늬(잔디 깎은 결)
    b.globalAlpha = 0.07;
    for (let i = -C.H; i < C.W + C.H; i += 1.6) {
      b.strokeStyle = i % 3.2 < 1.6 ? '#ffffff' : '#000000';
      b.lineWidth = 0.8;
      b.beginPath(); b.moveTo(i, 0); b.lineTo(i + C.H, C.H); b.stroke();
    }
    b.globalAlpha = 1;
    // 풀숲 디테일
    for (const t of tufts) {
      const by = t.k * 0 ? 1 : 1;
      if (Math.abs(t.y - C.RIVER_Y) < C.RIVER_HALF + 0.3) continue;
      b.globalAlpha = 0.5;
      b.strokeStyle = t.k ? '#e8e07a' : '#3d8a38';
      b.lineWidth = 0.07;
      b.beginPath();
      b.moveTo(t.x, t.y); b.lineTo(t.x - 0.12 * t.s, t.y - 0.26 * t.s);
      b.moveTo(t.x, t.y); b.lineTo(t.x, t.y - 0.32 * t.s);
      b.moveTo(t.x, t.y); b.lineTo(t.x + 0.12 * t.s, t.y - 0.24 * t.s);
      b.stroke();
      if (t.k) { b.fillStyle = '#f7f0b0'; b.beginPath(); b.arc(t.x, t.y - 0.34 * t.s, 0.075 * t.s, 0, TAU); b.fill(); }
    }
    b.globalAlpha = 1;
    // 세로 라인 장식 (타일 경계 옅게)
    b.strokeStyle = 'rgba(0,0,0,0.06)'; b.lineWidth = 0.04;
    for (let x = 2; x < C.W; x += 2) { b.beginPath(); b.moveTo(x, 0); b.lineTo(x, C.H); b.stroke(); }
    for (let y = 2; y < C.H; y += 2) { b.beginPath(); b.moveTo(0, y); b.lineTo(C.W, y); b.stroke(); }
  }

  /* ---------------- 아레나 테두리(성벽) ---------------- */
  function drawBorder(time) {
    // 바깥 석재 벽
    ctx.save();
    ctx.strokeStyle = '#6b7280'; ctx.lineWidth = 0.62;
    ctx.strokeRect(-0.02, -0.02, C.W + 0.04, C.H + 0.04);
    ctx.strokeStyle = '#9ca3af'; ctx.lineWidth = 0.42;
    ctx.strokeRect(-0.02, -0.02, C.W + 0.04, C.H + 0.04);
    ctx.strokeStyle = 'rgba(0,0,0,0.25)'; ctx.lineWidth = 0.05;
    ctx.strokeRect(0.18, 0.18, C.W - 0.36, C.H - 0.36);
    // 성벽 블록 홈
    ctx.fillStyle = 'rgba(0,0,0,0.18)';
    for (let x = 0; x <= C.W; x += 1.2) { ctx.fillRect(x - 0.04, -0.3, 0.08, 0.28); ctx.fillRect(x - 0.04, C.H + 0.02, 0.08, 0.28); }
    for (let y = 0; y <= C.H; y += 1.2) { ctx.fillRect(-0.3, y - 0.04, 0.28, 0.08); ctx.fillRect(C.W + 0.02, y - 0.04, 0.28, 0.08); }
    // 코너 망루 깃발(블루/레드)
    const corners = [[-0.1, C.H + 0.1, 0], [C.W + 0.1, C.H + 0.1, 0], [-0.1, -0.1, 1], [C.W + 0.1, -0.1, 1]];
    for (const [cx, cy, team] of corners) {
      circ(cx, cy, 0.5); ctx.fillStyle = '#4b5563'; ctx.fill();
      circ(cx, cy, 0.34); ctx.fillStyle = TC[team]; ctx.fill();
      circ(cx, cy, 0.14); ctx.fillStyle = TCL[team]; ctx.fill();
    }
    ctx.restore();
  }

  /* ---------------- 강 ---------------- */
  function drawRiver(time) {
    const R = C.RIVER_Y, RH = C.RIVER_HALF;
    const g = ctx.createLinearGradient(0, R - RH, 0, R + RH);
    g.addColorStop(0, '#1f6fc4'); g.addColorStop(0.5, '#4fa3f0'); g.addColorStop(1, '#1f6fc4');
    ctx.fillStyle = g;
    ctx.fillRect(-0.2, R - RH, C.W + 0.4, RH * 2);
    // 흐르는 물결
    ctx.save();
    ctx.beginPath(); ctx.rect(0, R - RH, C.W, RH * 2); ctx.clip();
    ctx.strokeStyle = 'rgba(255,255,255,0.35)'; ctx.lineWidth = 0.09; ctx.lineCap = 'round';
    for (let i = 0; i < 6; i++) {
      const yy = R - RH + 0.3 + i * 0.31;
      ctx.beginPath();
      for (let x = -0.5; x <= C.W + 0.5; x += 0.5) {
        const y2 = yy + Math.sin(x * 0.8 + time * (1.1 + i * 0.12) + i * 1.7) * 0.12;
        if (x === -0.5) ctx.moveTo(x, y2); else ctx.lineTo(x, y2);
      }
      ctx.stroke();
    }
    // 반짝임
    ctx.fillStyle = 'rgba(255,255,255,0.55)';
    for (let i = 0; i < 14; i++) {
      const px = ((i * 3.7 + time * (0.25 + (i % 3) * 0.08)) % (C.W + 1)) - 0.5;
      const py = R - RH + 0.35 + ((i * 1.31) % 1) * (RH * 2 - 0.7);
      const a = 0.4 + 0.4 * Math.sin(time * 3 + i);
      if (a > 0.35) { ctx.globalAlpha = a * 0.6; ell(px, py, 0.16, 0.05); ctx.fill(); }
    }
    ctx.restore();
    // 기슭 흰 물거품
    ctx.strokeStyle = 'rgba(255,255,255,0.5)'; ctx.lineWidth = 0.08;
    for (const e of [R - RH, R + RH]) {
      ctx.beginPath();
      for (let x = 0; x <= C.W; x += 0.4) {
        const y2 = e + Math.sin(x * 1.6 + time * 2.2) * 0.05;
        if (x === 0) ctx.moveTo(x, y2); else ctx.lineTo(x, y2);
      }
      ctx.stroke();
    }
  }

  function drawBridges(time) {
    for (const bx of C.BRIDGES) {
      const w = C.BRIDGE_W, y0 = C.RIVER_Y - C.RIVER_HALF - 1.5, y1 = C.RIVER_Y + C.RIVER_HALF + 1.5;
      // 다리 그림자
      ctx.fillStyle = 'rgba(0,0,0,0.22)';
      rr(bx - w / 2 + 0.08, y0 + 0.12, w, y1 - y0, 0.14); ctx.fill();
      // 나무 바닥
      const g = ctx.createLinearGradient(bx - w / 2, 0, bx + w / 2, 0);
      g.addColorStop(0, '#8a5a34'); g.addColorStop(0.5, '#b57a49'); g.addColorStop(1, '#8a5a34');
      ctx.fillStyle = g;
      rr(bx - w / 2, y0, w, y1 - y0, 0.12); ctx.fill();
      // 판자 줄
      ctx.strokeStyle = 'rgba(60,35,15,0.55)'; ctx.lineWidth = 0.055;
      for (let y = y0 + 0.22; y < y1; y += 0.34) {
        ctx.beginPath(); ctx.moveTo(bx - w / 2 + 0.08, y); ctx.lineTo(bx + w / 2 - 0.08, y); ctx.stroke();
      }
      ctx.strokeStyle = 'rgba(255,220,170,0.22)'; ctx.lineWidth = 0.04;
      for (let y = y0 + 0.38; y < y1; y += 0.34) {
        ctx.beginPath(); ctx.moveTo(bx - w / 2 + 0.1, y); ctx.lineTo(bx + w / 2 - 0.1, y); ctx.stroke();
      }
      // 난간
      for (const side of [-1, 1]) {
        const rx = bx + side * (w / 2 - 0.1);
        ctx.fillStyle = '#6b4226';
        rr(rx - 0.1, y0 + 0.05, 0.2, y1 - y0 - 0.1, 0.08); ctx.fill();
        ctx.fillStyle = '#a06a3c';
        rr(rx - 0.055, y0 + 0.05, 0.11, y1 - y0 - 0.1, 0.05); ctx.fill();
        for (const py of [y0 + 0.1, C.RIVER_Y - 0.5, C.RIVER_Y + 0.5, y1 - 0.1]) {
          circ(rx, py, 0.15); ctx.fillStyle = '#5b371f'; ctx.fill();
          circ(rx, py, 0.08); ctx.fillStyle = '#c98a55'; ctx.fill();
        }
      }
      // 돌 받침
      for (const py of [y0 + 0.35, y1 - 0.35]) {
        ctx.fillStyle = '#7d838d';
        rr(bx - w / 2 - 0.1, py - 0.18, 0.32, 0.36, 0.08); ctx.fill();
        rr(bx + w / 2 - 0.22, py - 0.18, 0.32, 0.36, 0.08); ctx.fill();
      }
      // 다리 위 물살 거품
      ctx.fillStyle = 'rgba(255,255,255,' + (0.16 + 0.08 * Math.sin(time * 3)) + ')';
      ell(bx, C.RIVER_Y, w / 2 + 0.25, C.RIVER_HALF + 0.35); ctx.fill();
    }
  }

  /* ---------------- 배치 구역 하이라이트 ---------------- */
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
    ctx.fillStyle = 'rgba(8,12,24,0.42)';
    ctx.fillRect(0, 0, C.W, C.H);
    // 가능 영역: 밝게(잔디 원래 색이 비치도록)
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
    // 가능 영역 파란 반투명 + 경계선
    ctx.fillStyle = 'rgba(96,165,250,0.16)';
    ctx.fillRect(0, homeTop, C.W, homeH);
    for (let lane = 0; lane < 2; lane++) {
      if (!open[lane]) continue;
      if (team === 0) ctx.fillRect(lane * 9, 5.4, 9, C.RIVER_Y - 1.25 - 5.4);
      else ctx.fillRect(lane * 9, C.RIVER_Y + 1.25, 9, C.H - 5.4 - (C.RIVER_Y + 1.25));
    }
    ctx.strokeStyle = 'rgba(191,219,254,0.9)'; ctx.lineWidth = 0.12; ctx.setLineDash([0.55, 0.35]);
    ctx.strokeRect(0.06, homeTop, C.W - 0.12, homeH);
    for (let lane = 0; lane < 2; lane++) {
      if (!open[lane]) continue;
      if (team === 0) ctx.strokeRect(lane * 9 + 0.06, 5.4, 9 - 0.12, C.RIVER_Y - 1.25 - 5.4);
      else ctx.strokeRect(lane * 9 + 0.06, C.RIVER_Y + 1.25, 9 - 0.12, C.H - 5.4 - (C.RIVER_Y + 1.25));
    }
    ctx.setLineDash([]);
    ctx.restore();
    if (pointer) drawTroopCursor(st, team, card, pointer);
  }

  function drawTroopCursor(st, team, card, pointer) {
    const x = pointer.x, y = pointer.y;
    const ok = pointer.valid;
    // 커서 원
    ctx.save();
    ctx.lineWidth = 0.14;
    ctx.strokeStyle = ok ? 'rgba(255,255,255,0.95)' : 'rgba(248,113,113,0.95)';
    ctx.fillStyle = ok ? 'rgba(255,255,255,0.12)' : 'rgba(239,68,68,0.18)';
    const rad = Math.max(0.75, (card.spread || 0) + 0.55);
    ell(x, y, rad, rad * 0.78); ctx.fill(); ctx.stroke();
    if (!ok) {
      ctx.strokeStyle = '#fca5a5'; ctx.lineWidth = 0.16;
      ctx.beginPath(); ctx.moveTo(x - 0.45, y - 0.4); ctx.lineTo(x + 0.45, y + 0.4); ctx.moveTo(x + 0.45, y - 0.4); ctx.lineTo(x - 0.45, y + 0.4); ctx.stroke();
    } else {
      // 유닛 미리보기 실루엣
      ctx.globalAlpha = 0.55;
      drawUnitBody(card, team, { deploy: 1, alpha: 0.55, time: performance.now() / 1000, scale: 0.95 });
      ctx.globalAlpha = 1;
    }
    ctx.restore();
  }

  function drawSpellCursor(x, y, card, valid, team) {
    ctx.save();
    ctx.strokeStyle = valid ? 'rgba(255,255,255,0.9)' : 'rgba(248,113,113,0.95)';
    ctx.fillStyle = 'rgba(255,255,255,0.10)';
    ctx.lineWidth = 0.14;
    ctx.setLineDash([0.45, 0.3]);
    circ(x, y, card.radius); ctx.fill(); ctx.stroke();
    ctx.setLineDash([]);
    circ(x, y, 0.2); ctx.fillStyle = 'rgba(255,255,255,0.85)'; ctx.fill();
    ctx.restore();
  }

  /* ---------------- 타워 ---------------- */
  function drawTower(t, time) {
    const k = t.r / 1.0; // 스케일 기준
    const team = t.team;
    const flash = t.hitFlash > 0 ? Math.min(1, t.hitFlash * 6) : 0;
    const x = t.x, y = t.y;
    if (!t.alive) {
      // 잔해
      shadow(x, y + 0.1, t.r * 1.15, t.r * 0.55, 0.3);
      ctx.fillStyle = '#5b6070';
      for (let i = 0; i < 7; i++) {
        const a = i * 1.7, rr0 = t.r * (0.25 + (i % 3) * 0.22);
        circ(x + Math.cos(a) * rr0, y + Math.sin(a) * rr0 * 0.6, 0.28 + (i % 2) * 0.12);
        ctx.fill();
      }
      ctx.fillStyle = '#7c8394';
      for (let i = 0; i < 4; i++) {
        const a = i * 2.1 + 0.5, rr0 = t.r * 0.3;
        circ(x + Math.cos(a) * rr0, y + Math.sin(a) * rr0 * 0.5 - 0.15, 0.2); ctx.fill();
      }
      // 부서진 깃대
      ctx.strokeStyle = '#6b4a2f'; ctx.lineWidth = 0.12;
      ctx.beginPath(); ctx.moveTo(x + t.r * 0.5, y); ctx.lineTo(x + t.r * 0.8, y - 0.9); ctx.stroke();
      ctx.fillStyle = 'rgba(60,60,70,0.5)';
      return;
    }
    const king = t.kind === 'king';
    const twoC = t.cannons === 2;
    const baseR = t.r * (king ? 1.0 : 1.05);
    // 그림자
    shadow(x + 0.1, y + 0.22, baseR * 1.25, baseR * 0.65, 0.32);
    // 원형 성벽 기단
    let g = ctx.createRadialGradient(x - baseR * 0.3, y - baseR * 0.2, baseR * 0.1, x, y, baseR * 1.15);
    g.addColorStop(0, '#b9c0cc'); g.addColorStop(1, '#6b7280');
    ctx.fillStyle = g;
    ell(x, y + 0.05, baseR * 1.12, baseR * 0.62); ctx.fill();
    ctx.strokeStyle = '#4b5563'; ctx.lineWidth = 0.07; ctx.stroke();
    // 성벽 총안(톱니)
    ctx.fillStyle = '#8e96a3';
    for (let i = 0; i < 10; i++) {
      const a = (i / 10) * TAU + time * 0.05;
      const px = x + Math.cos(a) * baseR * 0.98, py = y + 0.05 + Math.sin(a) * baseR * 0.54;
      rr(px - 0.14, py - 0.16, 0.28, 0.28, 0.05); ctx.fill();
    }
    // 탑 몸통 (원통)
    const bodyW = king ? (twoC ? 3.6 : 1.9) : 1.45;
    const bodyH = king ? 2.1 : 1.65;
    const bodyTop = y - bodyH;
    g = ctx.createLinearGradient(x - bodyW / 2, 0, x + bodyW / 2, 0);
    g.addColorStop(0, '#6d7480'); g.addColorStop(0.28, '#aab2bf'); g.addColorStop(0.62, '#8f97a5'); g.addColorStop(1, '#5f6672');
    ctx.fillStyle = g;
    rr(x - bodyW / 2, bodyTop, bodyW, bodyH, 0.16); ctx.fill();
    // 돌 이음새
    ctx.strokeStyle = 'rgba(40,45,55,0.28)'; ctx.lineWidth = 0.045;
    for (let r = 1; r < 4; r++) {
      const yy = bodyTop + (bodyH * r) / 4;
      ctx.beginPath(); ctx.moveTo(x - bodyW / 2 + 0.06, yy); ctx.lineTo(x + bodyW / 2 - 0.06, yy); ctx.stroke();
    }
    for (let i = 1; i < 4; i++) {
      const xx = x - bodyW / 2 + (bodyW * i) / 4;
      ctx.beginPath(); ctx.moveTo(xx, bodyTop + 0.05); ctx.lineTo(xx, y - 0.05); ctx.stroke();
    }
    // 팀 색 띠 (성벽 배너)
    ctx.fillStyle = TC[team];
    rr(x - bodyW / 2 - 0.02, bodyTop + bodyH * 0.38, bodyW + 0.04, 0.26, 0.05); ctx.fill();
    ctx.fillStyle = TCL[team];
    rr(x - bodyW / 2 + 0.08, bodyTop + bodyH * 0.38 + 0.05, bodyW - 0.16, 0.07, 0.03); ctx.fill();
    // 탑 꼭대기 참모/지붕
    const roofY = bodyTop;
    // 총안 톱니
    ctx.fillStyle = '#9aa2af';
    const teeth = king ? (twoC ? 11 : 6) : 5;
    for (let i = 0; i < teeth; i++) {
      const tx = x - bodyW / 2 + 0.06 + (i / (teeth - 1)) * (bodyW - 0.24);
      rr(tx, roofY - 0.22, 0.18, 0.26, 0.04); ctx.fill();
    }
    // 지붕 (팀 컬러 삼각/원뿔)
    ctx.fillStyle = TC[team];
    if (king) {
      ctx.beginPath();
      ctx.moveTo(x - bodyW / 2 - 0.1, roofY + 0.02);
      ctx.lineTo(x, roofY - 0.95);
      ctx.lineTo(x + bodyW / 2 + 0.1, roofY + 0.02);
      ctx.closePath(); ctx.fill();
      ctx.fillStyle = TCD[team];
      ctx.beginPath(); ctx.moveTo(x, roofY + 0.02); ctx.lineTo(x, roofY - 0.95); ctx.lineTo(x + bodyW / 2 + 0.1, roofY + 0.02); ctx.closePath(); ctx.fill();
      // 큰 왕관
      drawCrown(x, roofY - 1.15, 0.52, '#ffd34d', '#b45309');
    } else {
      ctx.beginPath();
      ctx.moveTo(x - bodyW / 2 - 0.08, roofY + 0.02);
      ctx.lineTo(x, roofY - 0.72);
      ctx.lineTo(x + bodyW / 2 + 0.08, roofY + 0.02);
      ctx.closePath(); ctx.fill();
      ctx.fillStyle = TCD[team];
      ctx.beginPath(); ctx.moveTo(x, roofY + 0.02); ctx.lineTo(x, roofY - 0.72); ctx.lineTo(x + bodyW / 2 + 0.08, roofY + 0.02); ctx.closePath(); ctx.fill();
      // 작은 깃발
      ctx.strokeStyle = '#4b3524'; ctx.lineWidth = 0.07;
      ctx.beginPath(); ctx.moveTo(x, roofY - 0.7); ctx.lineTo(x, roofY - 1.15); ctx.stroke();
      ctx.fillStyle = TCL[team];
      ctx.beginPath(); ctx.moveTo(x, roofY - 1.15); ctx.lineTo(x + 0.42, roofY - 1.02); ctx.lineTo(x, roofY - 0.88); ctx.closePath(); ctx.fill();
    }
    // 킹 타워 대포 (1문 / 2v2 2문)
    if (king) {
      const cdy = bodyTop + 0.55;
      const cxList = twoC ? [x - 1.15, x + 1.15] : [x];
      for (const cx of cxList) {
        const aim = t.aim || (team === 0 ? -Math.PI / 2 : Math.PI / 2);
        ctx.save();
        ctx.translate(cx, cdy);
        // 포탑 받침
        circ(0, 0, 0.34); ctx.fillStyle = '#4b5563'; ctx.fill();
        ctx.rotate(aim);
        ctx.fillStyle = '#2f3542';
        rr(0.05, -0.14, 0.78, 0.28, 0.1); ctx.fill();
        ctx.fillStyle = '#596273';
        rr(0.15, -0.06, 0.6, 0.08, 0.04); ctx.fill();
        circ(0.82, 0, 0.17); ctx.fillStyle = '#1f2530'; ctx.fill();
        ctx.restore();
      }
      // 무장 전이면 잠자는 표시
      if (!t.active) {
        ctx.globalAlpha = 0.9;
        ctx.fillStyle = 'rgba(15,23,42,0.65)';
        rr(x - 0.72, bodyTop - 0.34, 1.44, 0.42, 0.14); ctx.fill();
        ctx.fillStyle = '#cbd5e1'; ctx.font = 'bold 0.34px Pretendard,sans-serif'; ctx.textAlign = 'center'; ctx.textBaseline = 'middle';
        ctx.fillText('각성 대기', x, bodyTop - 0.13);
        ctx.globalAlpha = 1;
      }
    } else {
      // 프린세스 타워 위에 작은 발사대 (석궁)
      const aim = t.aim != null ? t.aim : (team === 0 ? -Math.PI / 2 : Math.PI / 2);
      ctx.save();
      ctx.translate(x, roofY + 0.05);
      ctx.rotate(aim);
      ctx.fillStyle = '#3f2d1d';
      rr(-0.1, -0.07, 0.8, 0.14, 0.05); ctx.fill();
      ctx.fillStyle = '#8c96a8';
      rr(0.55, -0.11, 0.14, 0.22, 0.04); ctx.fill();
      ctx.restore();
    }
    // 피격 플래시
    if (flash > 0) {
      ctx.globalAlpha = flash * 0.55;
      ctx.fillStyle = '#ffffff';
      rr(x - bodyW / 2, bodyTop - (king ? 1.0 : 0.75), bodyW, bodyH + (king ? 1.0 : 0.75), 0.2); ctx.fill();
      ctx.globalAlpha = 1;
    }
    // 체력바
    const barW = Math.max(1.5, bodyW * 0.95);
    const barY = bodyTop - (king ? (twoC ? 1.25 : 1.2) : 1.35);
    drawHpBar(x - barW / 2, barY, barW, 0.26, t.hp / t.maxHp, team, true);
  }

  function drawCrown(x, y, s, c1, c2) {
    ctx.save();
    ctx.translate(x, y);
    ctx.fillStyle = c1;
    ctx.strokeStyle = c2; ctx.lineWidth = s * 0.12; ctx.lineJoin = 'round';
    ctx.beginPath();
    ctx.moveTo(-s, s * 0.55);
    ctx.lineTo(-s * 1.05, -s * 0.35);
    ctx.lineTo(-s * 0.5, s * 0.05);
    ctx.lineTo(0, -s * 0.65);
    ctx.lineTo(s * 0.5, s * 0.05);
    ctx.lineTo(s * 1.05, -s * 0.35);
    ctx.lineTo(s, s * 0.55);
    ctx.closePath(); ctx.fill(); ctx.stroke();
    // 보석
    ctx.fillStyle = '#ef4444'; circ(-s * 0.45, s * 0.25, s * 0.13); ctx.fill();
    ctx.fillStyle = '#3b82f6'; circ(s * 0.45, s * 0.25, s * 0.13); ctx.fill();
    ctx.fillStyle = '#22c55e'; circ(0, s * 0.25, s * 0.14); ctx.fill();
    ctx.restore();
  }

  function drawHpBar(x, y, w, h, frac, team, big) {
    frac = Math.max(0, Math.min(1, frac));
    ctx.save();
    ctx.fillStyle = 'rgba(10,15,25,0.72)';
    rr(x - 0.06, y - 0.05, w + 0.12, h + 0.1, h * 0.5); ctx.fill();
    ctx.fillStyle = '#374151';
    rr(x, y, w, h, h * 0.45); ctx.fill();
    if (frac > 0) {
      const g = ctx.createLinearGradient(0, y, 0, y + h);
      if (team === 0) { g.addColorStop(0, '#60a5fa'); g.addColorStop(1, '#2563eb'); }
      else { g.addColorStop(0, '#f87171'); g.addColorStop(1, '#dc2626'); }
      ctx.fillStyle = g;
      rr(x, y, Math.max(h * 0.9, w * frac), h, h * 0.45); ctx.fill();
      ctx.fillStyle = 'rgba(255,255,255,0.35)';
      rr(x + 0.05, y + h * 0.14, Math.max(0.1, w * frac - 0.1), h * 0.22, h * 0.15); ctx.fill();
    }
    ctx.restore();
  }

  /* ============================================================
     유닛 그리기
  ============================================================ */
  function drawUnitBody(card, team, o) {
    // o: {attackT, walkT, moving, time, deploy, alpha, aim, face, hop, scale, hitFlash}
    const k = (card.scale || 1) * (o.scale || 1);
    const pal = card.pal || {};
    const tc = TC[team], tcl = TCL[team], tcd = TCD[team];
    const t = o.time || 0;
    const atk = o.attackT || 0;
    const swing = atk > 0 ? Math.sin((1 - atk / 0.32) * Math.PI) : 0;
    const walking = o.moving ? Math.sin((o.walkT || 0)) : 0;
    const bob = o.moving ? Math.abs(Math.sin(o.walkT || 0)) * 0.05 : 0;
    const hopY = o.hop ? -Math.sin(o.hop * Math.PI) * 1.1 : 0;

    ctx.save();
    if (o.alpha != null) ctx.globalAlpha = o.alpha;
    if (o.deploy > 0) {
      // 등장 연출: 작게 시작해 커짐 + 회전 링
      const p = Math.max(0, Math.min(1, 1 - o.deploy));
      ctx.globalAlpha = (o.alpha != null ? o.alpha : 1) * (0.35 + 0.65 * p);
      ctx.scale(0.7 + 0.3 * p, 0.7 + 0.3 * p);
    }
    if (o.facing === -1) ctx.scale(-1, 1);
    ctx.translate(0, -bob + hopY);
    if (atk > 0) ctx.translate(0, -Math.sin((1 - atk / 0.32) * Math.PI) * 0.05);

    const id = card.id;
    // ---- 팀 표시 링 (발밑)
    ctx.strokeStyle = tc; ctx.lineWidth = 0.1;
    ell(0, 0.06 + bob - hopY, 0.42 * k, 0.2 * k); ctx.stroke();
    ctx.strokeStyle = 'rgba(255,255,255,0.35)'; ctx.lineWidth = 0.04;
    ell(0, 0.06 + bob - hopY, 0.42 * k, 0.2 * k); ctx.stroke();

    if (id === 'cannon') { drawCannonBody(pal, team, o); ctx.restore(); return; }
    if (id === 'inferno') { drawInfernoBody(pal, team, o, t); ctx.restore(); return; }
    if (id === 'hog') { drawHogBody(card, pal, team, o, k, swing, walking); ctx.restore(); return; }
    if (id === 'babydragon') { drawDragonBody(card, pal, team, o, k, t, swing); ctx.restore(); return; }
    if (id === 'minions') { drawMinionBody(pal, team, o, k, t, swing); ctx.restore(); return; }
    if (id === 'skarmy') { drawSkeletonBody(pal, team, o, k, swing, walking); ctx.restore(); return; }
    if (id === 'giant') { drawHumanoid(card, pal, team, o, k, swing, walking, 'giant'); ctx.restore(); return; }

    // 일반 인물형 (기사·궁수·미니페카·마법사·발키리·머스킷병·고블린·바바리안)
    drawHumanoid(card, pal, team, o, k, swing, walking, id);
    ctx.restore();
  }

  function legs(k, walking, col) {
    ctx.fillStyle = col || '#3b2f2a';
    const sw = walking * 0.1 * k;
    rr(-0.19 * k + sw, -0.4 * k, 0.16 * k, 0.4 * k, 0.06 * k); ctx.fill();
    rr(0.03 * k - sw, -0.4 * k, 0.16 * k, 0.4 * k, 0.06 * k); ctx.fill();
    // 신발
    ctx.fillStyle = '#221a16';
    rr(-0.2 * k + sw, -0.1 * k, 0.19 * k, 0.1 * k, 0.04 * k); ctx.fill();
    rr(0.01 * k - sw, -0.1 * k, 0.19 * k, 0.1 * k, 0.04 * k); ctx.fill();
  }

  function drawHumanoid(card, pal, team, o, k, swing, walking, kind) {
    const id = card.id;
    const tc = TC[team], tcd = TCD[team], tcl = TCL[team];
    const isBarb = id === 'barbarians', isPekka = id === 'minipekka', isWiz = id === 'wizard';
    const isValk = id === 'valkyrie', isGoblin = id === 'speargoblins', isMusk = id === 'musketeer';
    const isKnight = id === 'knight', isArcher = id === 'archers', isGiant = id === 'giant';

    const bodyTop = isGiant ? -1.15 * k : -0.86 * k;
    const bodyBot = -0.34 * k;
    // 다리
    legs(k, walking, isPekka ? '#1e2636' : isGoblin ? '#3f6b46' : '#3b2f2a');

    // ---- 발키리/기사/바바리안: 몸통
    // 망토/로브
    if (isWiz) {
      ctx.fillStyle = pal.cloth;
      ctx.beginPath();
      ctx.moveTo(-0.26 * k, -0.04 * k); ctx.lineTo(-0.24 * k, bodyTop + 0.04 * k);
      ctx.lineTo(0.24 * k, bodyTop + 0.04 * k); ctx.lineTo(0.27 * k, -0.04 * k);
      ctx.quadraticCurveTo(0, 0.06 * k, -0.26 * k, -0.04 * k);
      ctx.closePath(); ctx.fill();
      ctx.fillStyle = tc;
      rr(-0.052 * k, bodyTop + 0.04 * k, 0.104 * k, -0.04 * k - bodyTop - 0.04 * k, 0.02 * k); ctx.fill();
    } else if (isValk) {
      // 갑옷 + 스커트
      ctx.fillStyle = '#475569';
      rr(-0.27 * k, -0.42 * k, 0.54 * k, 0.24 * k, 0.08 * k); ctx.fill();
      ctx.fillStyle = pal.cloth;
      rr(-0.23 * k, bodyTop + 0.05 * k, 0.46 * k, 0.42 * k, 0.1 * k); ctx.fill();
      ctx.fillStyle = pal.metal;
      rr(-0.2 * k, bodyTop + 0.1 * k, 0.4 * k, 0.2 * k, 0.07 * k); ctx.fill();
      ctx.fillStyle = tc;
      rr(-0.05 * k, bodyTop + 0.06 * k, 0.1 * k, 0.4 * k, 0.02 * k); ctx.fill();
    } else if (isPekka) {
      ctx.fillStyle = pal.cloth;
      rr(-0.3 * k, bodyTop, 0.6 * k, 0.52 * k, 0.12 * k); ctx.fill();
      // 강철 흉갑
      ctx.fillStyle = '#3d4658';
      rr(-0.26 * k, bodyTop + 0.06 * k, 0.52 * k, 0.3 * k, 0.09 * k); ctx.fill();
      ctx.fillStyle = tcl;
      rr(-0.22 * k, bodyTop + 0.1 * k, 0.44 * k, 0.07 * k, 0.03 * k); ctx.fill();
      // 팀 어깨견갑
      ctx.fillStyle = tc;
      circ(-0.3 * k, bodyTop + 0.14 * k, 0.13 * k); ctx.fill();
      circ(0.3 * k, bodyTop + 0.14 * k, 0.13 * k); ctx.fill();
    } else if (isGiant) {
      // 거대한 몸통
      ctx.fillStyle = pal.cloth;
      rr(-0.36 * k, bodyTop, 0.72 * k, 0.82 * k, 0.18 * k); ctx.fill();
      ctx.fillStyle = pal.skin;
      rr(-0.17 * k, bodyTop + 0.02 * k, 0.34 * k, 0.3 * k, 0.1 * k); ctx.fill(); // 가슴팍
      ctx.fillStyle = tc;
      rr(-0.37 * k, -0.42 * k, 0.74 * k, 0.13 * k, 0.05 * k); ctx.fill(); // 허리띠
      ctx.fillStyle = pal.metal;
      rr(-0.09 * k, -0.44 * k, 0.18 * k, 0.17 * k, 0.04 * k); ctx.fill();
    } else if (isMusk || isArcher) {
      ctx.fillStyle = isArcher ? pal.cloth : pal.cloth;
      rr(-0.21 * k, bodyTop + 0.02 * k, 0.42 * k, 0.5 * k, 0.1 * k); ctx.fill();
      ctx.fillStyle = tc;
      rr(-0.22 * k, -0.43 * k, 0.44 * k, 0.09 * k, 0.04 * k); ctx.fill();
      ctx.fillStyle = tcl;
      rr(-0.052 * k, bodyTop + 0.04 * k, 0.104 * k, 0.35 * k, 0.02 * k); ctx.fill();
    } else {
      // 기사/바바리안/고블린
      ctx.fillStyle = isGoblin ? pal.cloth : pal.cloth;
      rr(-0.24 * k, bodyTop + 0.02 * k, 0.48 * k, 0.5 * k, 0.1 * k); ctx.fill();
      ctx.fillStyle = tc;
      rr(-0.25 * k, -0.43 * k, 0.5 * k, 0.1 * k, 0.04 * k); ctx.fill();
      if (isKnight) {
        ctx.fillStyle = pal.metal;
        rr(-0.2 * k, bodyTop + 0.08 * k, 0.4 * k, 0.24 * k, 0.07 * k); ctx.fill(); // 흉갑
        ctx.fillStyle = tcl; circ(0, bodyTop + 0.2 * k, 0.07 * k); ctx.fill();
      } else if (isBarb) {
        ctx.fillStyle = pal.skin;
        rr(-0.14 * k, bodyTop + 0.06 * k, 0.28 * k, 0.2 * k, 0.08 * k); ctx.fill();
        ctx.fillStyle = tc; rr(-0.25 * k, bodyTop + 0.12 * k, 0.1 * k, 0.5 * k, 0.03 * k); ctx.fill(); // 멜빵
      }
    }
    // 팔 (앞쪽)
    ctx.fillStyle = isPekka ? '#2c3446' : isGoblin ? pal.skin : pal.skin;
    const armSwing = swing * 0.5;
    ctx.save();
    ctx.translate(0.17 * k, bodyTop + 0.14 * k);
    ctx.rotate(-0.5 + armSwing);
    rr(0, -0.06 * k, 0.13 * k, 0.36 * k, 0.06 * k); ctx.fill();
    ctx.restore();

    // 머리
    const hy = bodyTop - 0.06 * k;
    if (isKnight) {
      // 철모
      circ(0, hy - 0.12 * k, 0.24 * k); ctx.fillStyle = pal.metal; ctx.fill();
      ctx.fillStyle = '#8d97a8'; rr(-0.24 * k, hy - 0.14 * k, 0.48 * k, 0.08 * k, 0.03 * k); ctx.fill();
      ctx.fillStyle = '#1e293b'; rr(-0.14 * k, hy - 0.07 * k, 0.28 * k, 0.07 * k, 0.03 * k); ctx.fill(); // 바이저 틈
      ctx.fillStyle = tc; // 깃털
      ctx.beginPath(); ctx.moveTo(0, hy - 0.34 * k); ctx.quadraticCurveTo(0.22 * k, hy - 0.52 * k, 0.34 * k, hy - 0.3 * k); ctx.quadraticCurveTo(0.16 * k, hy - 0.36 * k, 0.08 * k, hy - 0.26 * k); ctx.closePath(); ctx.fill();
    } else if (isPekka) {
      circ(0, hy - 0.08 * k, 0.25 * k); ctx.fillStyle = '#39445a'; ctx.fill();
      // 뿔
      ctx.fillStyle = '#cbd5e1';
      ctx.beginPath(); ctx.moveTo(-0.22 * k, hy - 0.2 * k); ctx.lineTo(-0.42 * k, hy - 0.52 * k); ctx.lineTo(-0.1 * k, hy - 0.3 * k); ctx.closePath(); ctx.fill();
      ctx.beginPath(); ctx.moveTo(0.22 * k, hy - 0.2 * k); ctx.lineTo(0.42 * k, hy - 0.52 * k); ctx.lineTo(0.1 * k, hy - 0.3 * k); ctx.closePath(); ctx.fill();
      // 빛나는 눈
      ctx.fillStyle = '#7dd3fc';
      rr(-0.14 * k, hy - 0.1 * k, 0.1 * k, 0.045 * k, 0.02 * k); ctx.fill();
      rr(0.04 * k, hy - 0.1 * k, 0.1 * k, 0.045 * k, 0.02 * k); ctx.fill();
    } else if (isWiz) {
      // 고깔모자
      ctx.fillStyle = pal.skin; circ(0, hy, 0.19 * k); ctx.fill();
      ctx.fillStyle = '#f97316'; // 수염
      ctx.beginPath(); ctx.moveTo(-0.15 * k, hy + 0.04 * k); ctx.quadraticCurveTo(0, hy + 0.4 * k, 0.15 * k, hy + 0.04 * k); ctx.closePath(); ctx.fill();
      ctx.fillStyle = '#1e1b4b'; rr(-0.13 * k, hy - 0.06 * k, 0.07 * k, 0.05 * k, 0.02 * k); ctx.fill(); rr(0.06 * k, hy - 0.06 * k, 0.07 * k, 0.05 * k, 0.02 * k); ctx.fill();
      ctx.fillStyle = pal.cloth;
      ctx.beginPath(); ctx.moveTo(-0.3 * k, hy - 0.1 * k); ctx.lineTo(0, hy - 0.72 * k); ctx.lineTo(0.3 * k, hy - 0.1 * k); ctx.closePath(); ctx.fill();
      ctx.fillStyle = tc;
      rr(-0.29 * k, hy - 0.2 * k, 0.58 * k, 0.09 * k, 0.03 * k); ctx.fill();
      ctx.fillStyle = '#fbbf24'; circ(0, hy - 0.7 * k, 0.06 * k); ctx.fill();
    } else if (isValk) {
      ctx.fillStyle = pal.skin; circ(0, hy, 0.2 * k); ctx.fill();
      ctx.fillStyle = pal.metal; rr(-0.22 * k, hy - 0.22 * k, 0.44 * k, 0.12 * k, 0.05 * k); ctx.fill(); // 투구
      ctx.fillStyle = pal.hair;
      ctx.beginPath(); ctx.moveTo(-0.22 * k, hy - 0.08 * k); ctx.quadraticCurveTo(-0.42 * k, hy + 0.28 * k, -0.26 * k, hy + 0.5 * k); ctx.quadraticCurveTo(-0.14 * k, hy + 0.2 * k, -0.16 * k, hy - 0.02 * k); ctx.closePath(); ctx.fill();
      ctx.fillStyle = '#1e293b'; rr(-0.1 * k, hy - 0.02 * k, 0.06 * k, 0.045 * k, 0.02 * k); ctx.fill(); rr(0.04 * k, hy - 0.02 * k, 0.06 * k, 0.045 * k, 0.02 * k); ctx.fill();
    } else if (isGoblin) {
      ctx.fillStyle = pal.skin; circ(0, hy, 0.2 * k); ctx.fill();
      ctx.beginPath(); ctx.moveTo(-0.18 * k, hy - 0.04 * k); ctx.lineTo(-0.4 * k, hy - 0.18 * k); ctx.lineTo(-0.18 * k, hy + 0.08 * k); ctx.closePath(); ctx.fill();
      ctx.beginPath(); ctx.moveTo(0.18 * k, hy - 0.04 * k); ctx.lineTo(0.4 * k, hy - 0.18 * k); ctx.lineTo(0.18 * k, hy + 0.08 * k); ctx.closePath(); ctx.fill();
      ctx.fillStyle = '#facc15'; rr(-0.11 * k, hy - 0.04 * k, 0.07 * k, 0.05 * k, 0.02 * k); ctx.fill(); rr(0.04 * k, hy - 0.04 * k, 0.07 * k, 0.05 * k, 0.02 * k); ctx.fill();
    } else if (isBarb) {
      ctx.fillStyle = pal.skin; circ(0, hy, 0.2 * k); ctx.fill();
      ctx.fillStyle = pal.hair;
      ctx.beginPath(); ctx.moveTo(-0.22 * k, hy - 0.06 * k); ctx.quadraticCurveTo(-0.08 * k, hy - 0.38 * k, 0.1 * k, hy - 0.28 * k); ctx.quadraticCurveTo(0.24 * k, hy - 0.2 * k, 0.22 * k, hy - 0.04 * k); ctx.quadraticCurveTo(0, hy - 0.2 * k, -0.22 * k, hy - 0.06 * k); ctx.closePath(); ctx.fill();
      ctx.fillStyle = pal.hair; rr(-0.15 * k, hy + 0.06 * k, 0.3 * k, 0.09 * k, 0.04 * k); ctx.fill(); // 콧수염
      ctx.fillStyle = '#1f2937'; rr(-0.1 * k, hy - 0.05 * k, 0.06 * k, 0.045 * k, 0.02 * k); ctx.fill(); rr(0.04 * k, hy - 0.05 * k, 0.06 * k, 0.045 * k, 0.02 * k); ctx.fill();
    } else if (isArcher) {
      ctx.fillStyle = pal.skin; circ(0, hy, 0.19 * k); ctx.fill();
      ctx.fillStyle = pal.cloth; // 후드
      ctx.beginPath(); ctx.arc(0, hy - 0.03 * k, 0.24 * k, Math.PI * 0.95, Math.PI * 2.05); ctx.quadraticCurveTo(0.16 * k, hy + 0.02 * k, 0.1 * k, hy - 0.04 * k); ctx.lineTo(-0.1 * k, hy - 0.04 * k); ctx.quadraticCurveTo(-0.16 * k, hy + 0.02 * k, -0.24 * k, hy - 0.03 * k); ctx.closePath(); ctx.fill();
      ctx.fillStyle = '#1f2937'; rr(-0.09 * k, hy - 0.02 * k, 0.055 * k, 0.04 * k, 0.02 * k); ctx.fill(); rr(0.035 * k, hy - 0.02 * k, 0.055 * k, 0.04 * k, 0.02 * k); ctx.fill();
    } else if (isMusk) {
      ctx.fillStyle = pal.skin; circ(0, hy, 0.2 * k); ctx.fill();
      ctx.fillStyle = pal.hair; ctx.beginPath(); ctx.arc(0, hy - 0.04 * k, 0.22 * k, Math.PI, Math.PI * 2); ctx.fill();
      circ(-0.12 * k, hy + 0.18 * k, 0.13 * k); ctx.fill(); // 땋은머리
      ctx.fillStyle = '#1f2937'; rr(-0.1 * k, hy - 0.02 * k, 0.06 * k, 0.04 * k, 0.02 * k); ctx.fill(); rr(0.04 * k, hy - 0.02 * k, 0.06 * k, 0.04 * k, 0.02 * k); ctx.fill();
    } else if (isGiant) {
      ctx.fillStyle = pal.skin; circ(0, hy - 0.05 * k, 0.26 * k); ctx.fill();
      ctx.fillStyle = pal.hair; // 수염
      ctx.beginPath(); ctx.moveTo(-0.26 * k, hy + 0.02 * k); ctx.quadraticCurveTo(0, hy + 0.46 * k, 0.26 * k, hy + 0.02 * k); ctx.quadraticCurveTo(0.1 * k, hy + 0.12 * k, 0, hy + 0.06 * k); ctx.quadraticCurveTo(-0.1 * k, hy + 0.12 * k, -0.26 * k, hy + 0.02 * k); ctx.closePath(); ctx.fill();
      ctx.fillStyle = '#1f2937'; rr(-0.13 * k, hy - 0.08 * k, 0.08 * k, 0.05 * k, 0.02 * k); ctx.fill(); rr(0.05 * k, hy - 0.08 * k, 0.08 * k, 0.05 * k, 0.02 * k); ctx.fill();
      ctx.fillStyle = pal.hair; rr(-0.22 * k, hy - 0.2 * k, 0.12 * k, 0.05 * k, 0.02 * k); ctx.fill(); rr(0.1 * k, hy - 0.2 * k, 0.12 * k, 0.05 * k, 0.02 * k); ctx.fill();
    } else {
      ctx.fillStyle = pal.skin; circ(0, hy, 0.2 * k); ctx.fill();
      ctx.fillStyle = '#1f2937'; rr(-0.1 * k, hy - 0.03 * k, 0.06 * k, 0.045 * k, 0.02 * k); ctx.fill(); rr(0.04 * k, hy - 0.03 * k, 0.06 * k, 0.045 * k, 0.02 * k); ctx.fill();
    }

    // ---- 무기 & 방패
    const wx = 0.22 * k, wy = bodyTop + 0.2 * k;
    ctx.save();
    ctx.translate(wx, wy);
    ctx.rotate(0.15 + swing * 1.15);
    const w = card.weapon;
    if (w === 'sword' || w === 'bone' || w === 'blade') {
      const bl = w === 'blade' ? 1.05 : w === 'bone' ? 0.5 : 0.8;
      const bw = w === 'blade' ? 0.24 : w === 'bone' ? 0.075 : 0.13;
      ctx.fillStyle = w === 'bone' ? '#e8ecf2' : w === 'blade' ? '#39445a' : '#d7dee9';
      ctx.beginPath();
      ctx.moveTo(-bw / 2, 0.05 * k); ctx.lineTo(-bw / 2, -bl * k + 0.1 * k); ctx.lineTo(0, -bl * k - 0.08 * k);
      ctx.lineTo(bw / 2, -bl * k + 0.1 * k); ctx.lineTo(bw / 2, 0.05 * k); ctx.closePath(); ctx.fill();
      ctx.fillStyle = '#8b5e34'; rr(-bw * 0.9, 0.02 * k, bw * 1.8, 0.1 * k, 0.02 * k); ctx.fill();
      if (w === 'blade') { ctx.fillStyle = '#7dd3fc'; rr(-bw / 2 + 0.03 * k, -bl * k + 0.25 * k, bw - 0.06 * k, 0.33 * k, 0.03 * k); ctx.fill(); }
    } else if (w === 'axe') {
      ctx.fillStyle = '#7c5a35'; rr(-0.045 * k, -0.85 * k, 0.09 * k, 0.95 * k, 0.03 * k); ctx.fill();
      ctx.fillStyle = '#d7dee9';
      ctx.beginPath(); ctx.moveTo(0, -0.86 * k); ctx.quadraticCurveTo(0.5 * k, -0.95 * k, 0.46 * k, -0.5 * k); ctx.quadraticCurveTo(0.24 * k, -0.62 * k, 0, -0.6 * k); ctx.closePath(); ctx.fill();
      ctx.beginPath(); ctx.moveTo(0, -0.86 * k); ctx.quadraticCurveTo(-0.4 * k, -0.92 * k, -0.38 * k, -0.54 * k); ctx.quadraticCurveTo(-0.2 * k, -0.64 * k, 0, -0.6 * k); ctx.closePath(); ctx.fill();
    } else if (w === 'bow') {
      ctx.strokeStyle = '#8b5e34'; ctx.lineWidth = 0.09 * k; ctx.lineCap = 'round';
      ctx.beginPath(); ctx.arc(0.05 * k, -0.32 * k, 0.5 * k, -1.15, 1.15); ctx.stroke();
      ctx.strokeStyle = 'rgba(255,255,255,0.85)'; ctx.lineWidth = 0.03 * k;
      ctx.beginPath(); ctx.moveTo(0.25 * k, -0.78 * k); ctx.lineTo(0.25 * k, 0.14 * k); ctx.stroke();
    } else if (w === 'staff') {
      ctx.fillStyle = '#7c5a35'; rr(-0.045 * k, -0.95 * k, 0.09 * k, 1.1 * k, 0.03 * k); ctx.fill();
      const gl = ctx.createRadialGradient(0, -0.98 * k, 0.02, 0, -0.98 * k, 0.3 * k);
      gl.addColorStop(0, '#fff7cc'); gl.addColorStop(0.5, '#fb923c'); gl.addColorStop(1, 'rgba(239,68,68,0)');
      ctx.fillStyle = gl; circ(0, -0.98 * k, 0.3 * k); ctx.fill();
      ctx.fillStyle = '#fb923c'; circ(0, -0.98 * k, 0.13 * k); ctx.fill();
    } else if (w === 'musket') {
      ctx.rotate(0.95);
      ctx.fillStyle = '#6b4226'; rr(-0.06 * k, -0.95 * k, 0.14 * k, 0.9 * k, 0.04 * k); ctx.fill();
      ctx.fillStyle = '#94a3b8'; rr(-0.035 * k, -1.1 * k, 0.09 * k, 0.4 * k, 0.03 * k); ctx.fill();
      ctx.fillStyle = '#cbd5e1'; circ(-0.0 * k, -0.35 * k, 0.07 * k); ctx.fill();
    } else if (w === 'spear') {
      ctx.fillStyle = '#8b5e34'; rr(-0.04 * k, -0.95 * k, 0.08 * k, 1.1 * k, 0.03 * k); ctx.fill();
      ctx.fillStyle = '#d7dee9';
      ctx.beginPath(); ctx.moveTo(0, -1.2 * k); ctx.lineTo(0.11 * k, -0.98 * k); ctx.lineTo(-0.11 * k, -0.98 * k); ctx.closePath(); ctx.fill();
    } else if (w === 'fist') {
      ctx.fillStyle = pal.skin; circ(0, -0.1 * k, 0.22 * k); ctx.fill();
      ctx.fillStyle = '#8b5e34'; rr(-0.2 * k, -0.26 * k, 0.4 * k, 0.1 * k, 0.04 * k); ctx.fill();
    } else if (w === 'hammer') {
      ctx.fillStyle = '#7c5a35'; rr(-0.045 * k, -0.8 * k, 0.09 * k, 0.85 * k, 0.03 * k); ctx.fill();
      ctx.fillStyle = '#94a3b8'; rr(-0.22 * k, -1.0 * k, 0.44 * k, 0.28 * k, 0.06 * k); ctx.fill();
    } else if (w === 'claw') {
      ctx.fillStyle = '#e9d5ff';
      for (let i = -1; i <= 1; i++) { ctx.beginPath(); ctx.moveTo(i * 0.09 * k, 0); ctx.lineTo(i * 0.09 * k + 0.05 * k, -0.3 * k); ctx.lineTo(i * 0.09 * k - 0.03 * k, -0.04 * k); ctx.closePath(); ctx.fill(); }
    }
    ctx.restore();

    // 방패 (기사)
    if (card.shield) {
      ctx.save();
      ctx.translate(-0.2 * k, bodyTop + 0.26 * k);
      ctx.fillStyle = tc;
      ctx.beginPath(); ctx.moveTo(-0.2 * k, -0.24 * k); ctx.lineTo(0.2 * k, -0.24 * k); ctx.lineTo(0.2 * k, 0.1 * k); ctx.quadraticCurveTo(0, 0.36 * k, -0.2 * k, 0.1 * k); ctx.closePath(); ctx.fill();
      ctx.strokeStyle = pal.metal; ctx.lineWidth = 0.05 * k; ctx.stroke();
      ctx.fillStyle = '#f8fafc'; rr(-0.045 * k, -0.16 * k, 0.09 * k, 0.34 * k, 0.02 * k); ctx.fill(); rr(-0.13 * k, -0.06 * k, 0.26 * k, 0.09 * k, 0.02 * k); ctx.fill();
      ctx.restore();
    }
    // 발키리 방패 없음. 바바리안/미니페카는 표정용 X.
  }

  function drawSkeletonBody(pal, team, o, k, swing, walking) {
    const tc = TC[team];
    legs(k, walking, '#d7dce4');
    ctx.fillStyle = pal.cloth;
    rr(-0.17 * k, -0.72 * k, 0.34 * k, 0.4 * k, 0.08 * k); ctx.fill();
    // 갈비뼈
    ctx.strokeStyle = '#9aa3b2'; ctx.lineWidth = 0.04 * k;
    for (let i = 0; i < 3; i++) { ctx.beginPath(); ctx.moveTo(-0.13 * k, -0.64 * k + i * 0.1 * k); ctx.lineTo(0.13 * k, -0.64 * k + i * 0.1 * k); ctx.stroke(); }
    ctx.fillStyle = tc; rr(-0.18 * k, -0.4 * k, 0.36 * k, 0.07 * k, 0.03 * k); ctx.fill();
    // 해골 머리
    circ(0, -0.9 * k, 0.2 * k); ctx.fillStyle = '#f4f6f9'; ctx.fill();
    rr(-0.12 * k, -0.82 * k, 0.24 * k, 0.12 * k, 0.04 * k); ctx.fill();
    ctx.fillStyle = '#111827';
    circ(-0.075 * k, -0.92 * k, 0.05 * k); ctx.fill();
    circ(0.075 * k, -0.92 * k, 0.05 * k); ctx.fill();
    // 뼈 검
    ctx.save(); ctx.translate(0.2 * k, -0.55 * k); ctx.rotate(0.15 + swing * 1.1);
    ctx.fillStyle = '#e8ecf2'; rr(-0.045 * k, -0.45 * k, 0.09 * k, 0.5 * k, 0.03 * k); ctx.fill();
    ctx.restore();
  }

  function drawHogBody(card, pal, team, o, k, swing, walking) {
    const tc = TC[team];
    // 멧돼지
    ctx.fillStyle = pal.metal;
    ell(0, -0.34 * k, 0.46 * k, 0.3 * k); ctx.fill();
    ctx.fillStyle = '#b8865c';
    ell(-0.05 * k, -0.4 * k, 0.4 * k, 0.22 * k); ctx.fill();
    // 다리
    const sw = walking * 0.08 * k;
    ctx.fillStyle = pal.metal;
    rr(-0.34 * k + sw, -0.18 * k, 0.14 * k, 0.2 * k, 0.05 * k); ctx.fill();
    rr(-0.1 * k - sw, -0.18 * k, 0.14 * k, 0.2 * k, 0.05 * k); ctx.fill();
    rr(0.06 * k + sw, -0.18 * k, 0.14 * k, 0.2 * k, 0.05 * k); ctx.fill();
    rr(0.28 * k - sw, -0.18 * k, 0.14 * k, 0.2 * k, 0.05 * k); ctx.fill();
    // 머리 (앞쪽 = +x)
    circ(0.44 * k, -0.42 * k, 0.2 * k); ctx.fillStyle = '#c99468'; ctx.fill();
    ell(0.62 * k, -0.36 * k, 0.12 * k, 0.1 * k); ctx.fillStyle = '#e0a980'; ctx.fill(); // 주둥이
    ctx.fillStyle = '#fff7ed'; // 엄니
    ctx.beginPath(); ctx.moveTo(0.6 * k, -0.3 * k); ctx.lineTo(0.76 * k, -0.42 * k); ctx.lineTo(0.64 * k, -0.38 * k); ctx.closePath(); ctx.fill();
    ctx.fillStyle = '#1f2937'; circ(0.5 * k, -0.5 * k, 0.04 * k); ctx.fill();
    ctx.fillStyle = pal.skin; // 귀
    ctx.beginPath(); ctx.moveTo(0.33 * k, -0.58 * k); ctx.lineTo(0.26 * k, -0.76 * k); ctx.lineTo(0.44 * k, -0.66 * k); ctx.closePath(); ctx.fill();

    // 라이더
    const rk = 0.82;
    ctx.fillStyle = pal.cloth;
    rr(-0.16 * k, -0.98 * k, 0.34 * k, 0.36 * k, 0.09 * k); ctx.fill();
    ctx.fillStyle = tc; rr(-0.17 * k, -0.72 * k, 0.36 * k, 0.08 * k, 0.03 * k); ctx.fill();
    // 머리 + 모히칸
    ctx.fillStyle = pal.skin; circ(0.03 * k, -1.08 * k, 0.17 * k); ctx.fill();
    ctx.fillStyle = tc;
    ctx.beginPath(); ctx.moveTo(-0.1 * k, -1.18 * k); ctx.lineTo(0.0 * k, -1.48 * k); ctx.lineTo(0.06 * k, -1.2 * k); ctx.closePath(); ctx.fill();
    ctx.fillStyle = '#1f2937'; rr(0.0 * k, -1.1 * k, 0.055 * k, 0.04 * k, 0.02 * k); ctx.fill(); rr(0.09 * k, -1.1 * k, 0.055 * k, 0.04 * k, 0.02 * k); ctx.fill();
    // 망치
    ctx.save(); ctx.translate(0.24 * k, -0.82 * k); ctx.rotate(0.25 + swing * 1.2);
    ctx.fillStyle = '#7c5a35'; rr(-0.04 * k, -0.6 * k, 0.08 * k, 0.65 * k, 0.03 * k); ctx.fill();
    ctx.fillStyle = '#94a3b8'; rr(-0.18 * k, -0.78 * k, 0.36 * k, 0.24 * k, 0.05 * k); ctx.fill();
    ctx.restore();
  }

  function drawDragonBody(card, pal, team, o, k, t, swing) {
    const tc = TC[team];
    const flap = Math.sin(t * 9 + (o.walkT || 0)) * 0.5;
    // 날개 (뒤쪽)
    ctx.fillStyle = '#15803d';
    ctx.save(); ctx.translate(-0.12 * k, -0.82 * k); ctx.rotate(-0.5 - flap * 0.5);
    ctx.beginPath(); ctx.moveTo(0, 0); ctx.quadraticCurveTo(-0.75 * k, -0.5 * k, -0.86 * k, 0.12 * k); ctx.quadraticCurveTo(-0.45 * k, 0.02 * k, 0, 0.24 * k); ctx.closePath(); ctx.fill();
    ctx.restore();
    ctx.save(); ctx.translate(0.12 * k, -0.82 * k); ctx.rotate(0.35 + flap * 0.5);
    ctx.beginPath(); ctx.moveTo(0, 0); ctx.quadraticCurveTo(0.7 * k, -0.55 * k, 0.86 * k, 0.08 * k); ctx.quadraticCurveTo(0.45 * k, 0.0 * k, 0, 0.24 * k); ctx.closePath(); ctx.fill();
    ctx.restore();
    // 꼬리
    ctx.strokeStyle = pal.cloth; ctx.lineWidth = 0.16 * k; ctx.lineCap = 'round';
    ctx.beginPath(); ctx.moveTo(-0.1 * k, -0.26 * k); ctx.quadraticCurveTo(-0.52 * k, -0.1 * k, -0.62 * k, -0.42 * k); ctx.stroke();
    // 몸통
    ctx.fillStyle = pal.cloth;
    ell(0, -0.52 * k, 0.3 * k, 0.32 * k); ctx.fill();
    ctx.fillStyle = '#bbf7d0';
    ell(0.04 * k, -0.46 * k, 0.18 * k, 0.22 * k); ctx.fill();
    // 머리
    ctx.fillStyle = pal.skin;
    circ(0.2 * k, -0.86 * k, 0.26 * k); ctx.fill();
    ell(0.42 * k, -0.8 * k, 0.16 * k, 0.12 * k); ctx.fill(); // 주둥이
    // 뿔
    ctx.fillStyle = '#fef3c7';
    ctx.beginPath(); ctx.moveTo(0.1 * k, -1.05 * k); ctx.lineTo(0.02 * k, -1.34 * k); ctx.lineTo(0.22 * k, -1.1 * k); ctx.closePath(); ctx.fill();
    ctx.beginPath(); ctx.moveTo(0.28 * k, -1.04 * k); ctx.lineTo(0.36 * k, -1.3 * k); ctx.lineTo(0.4 * k, -1.02 * k); ctx.closePath(); ctx.fill();
    // 눈
    ctx.fillStyle = '#fff'; circ(0.24 * k, -0.92 * k, 0.075 * k); ctx.fill();
    ctx.fillStyle = '#111827'; circ(0.26 * k, -0.92 * k, 0.038 * k); ctx.fill();
    // 불꽃 (공격 시)
    if (o.attackT > 0) {
      const a = Math.min(1, o.attackT / 0.32);
      const gl = ctx.createRadialGradient(0.62 * k, -0.8 * k, 0.02, 0.62 * k, -0.8 * k, 0.42 * k * (1.2 - a * 0.4));
      gl.addColorStop(0, '#fff7cc'); gl.addColorStop(0.45, '#fb923c'); gl.addColorStop(1, 'rgba(239,68,68,0)');
      ctx.fillStyle = gl; circ(0.66 * k, -0.8 * k, 0.44 * k * (1.2 - a * 0.4)); ctx.fill();
    }
    // 팀 표시
    ctx.strokeStyle = tc; ctx.lineWidth = 0.09; ell(0, 0.05, 0.34 * k, 0.15 * k); ctx.stroke();
  }

  function drawMinionBody(pal, team, o, k, t, swing) {
    const tc = TC[team];
    const flap = Math.sin(t * 16 + (o.walkT || 0)) * 0.6;
    // 날개
    ctx.fillStyle = '#5b21b6';
    for (const s of [-1, 1]) {
      ctx.save(); ctx.translate(s * 0.12 * k, -0.62 * k); ctx.rotate(s * (0.5 + flap * 0.4));
      ctx.beginPath(); ctx.moveTo(0, 0); ctx.quadraticCurveTo(s * 0.55 * k, -0.5 * k, s * 0.62 * k, 0.05 * k); ctx.quadraticCurveTo(s * 0.3 * k, 0, 0, 0.18 * k); ctx.closePath(); ctx.fill();
      ctx.restore();
    }
    // 몸
    ctx.fillStyle = pal.cloth;
    ell(0, -0.46 * k, 0.26 * k, 0.3 * k); ctx.fill();
    // 머리
    ctx.fillStyle = pal.skin; circ(0, -0.8 * k, 0.24 * k); ctx.fill();
    // 뿔
    ctx.fillStyle = '#ede9fe';
    ctx.beginPath(); ctx.moveTo(-0.16 * k, -0.96 * k); ctx.lineTo(-0.28 * k, -1.2 * k); ctx.lineTo(-0.04 * k, -1.02 * k); ctx.closePath(); ctx.fill();
    ctx.beginPath(); ctx.moveTo(0.16 * k, -0.96 * k); ctx.lineTo(0.28 * k, -1.2 * k); ctx.lineTo(0.04 * k, -1.02 * k); ctx.closePath(); ctx.fill();
    // 눈
    ctx.fillStyle = '#fde047'; circ(-0.09 * k, -0.82 * k, 0.055 * k); ctx.fill(); circ(0.09 * k, -0.82 * k, 0.055 * k); ctx.fill();
    ctx.fillStyle = '#111827'; circ(-0.09 * k, -0.82 * k, 0.025 * k); ctx.fill(); circ(0.09 * k, -0.82 * k, 0.025 * k); ctx.fill();
    // 발톱 (공격)
    if (o.attackT > 0) { ctx.strokeStyle = '#f5f3ff'; ctx.lineWidth = 0.06 * k; ctx.beginPath(); ctx.moveTo(0.18 * k, -0.5 * k); ctx.lineTo(0.42 * k, -0.62 * k); ctx.moveTo(0.2 * k, -0.42 * k); ctx.lineTo(0.44 * k, -0.42 * k); ctx.stroke(); }
    ctx.strokeStyle = tc; ctx.lineWidth = 0.08; ell(0, 0.05, 0.3 * k, 0.13 * k); ctx.stroke();
  }

  function drawCannonBody(pal, team, o) {
    const tc = TC[team];
    // 부모(drawUnitBody)에서 facing -1이면 좌우 반전된 상태 → 포신 각도(aim)는 월드 절대각이므로 반전을 풀고 그린다
    if (o.facing === -1) ctx.scale(-1, 1);
    const aim = o.aim != null ? o.aim : (team === 0 ? -Math.PI / 2 : Math.PI / 2);
    const atk = o.attackT || 0;
    const rec = atk > 0 ? Math.sin(Math.min(1, (1 - atk / 0.32)) * Math.PI) : 0;
    // 나무 받침
    ctx.fillStyle = '#6b4226'; rr(-0.5, -0.3, 1.0, 0.5, 0.12); ctx.fill();
    ctx.fillStyle = '#8b5a34'; rr(-0.42, -0.34, 0.84, 0.14, 0.06); ctx.fill();
    ctx.fillStyle = tc; rr(-0.5, -0.06, 1.0, 0.12, 0.04); ctx.fill();
    // 바퀴
    ctx.fillStyle = '#3f2d1d'; circ(-0.34, 0.1, 0.22); ctx.fill(); circ(0.34, 0.1, 0.22); ctx.fill();
    ctx.fillStyle = '#8b5a34'; circ(-0.34, 0.1, 0.1); ctx.fill(); circ(0.34, 0.1, 0.1); ctx.fill();
    // 포신 (조준 각도로 회전 + 발사 반동)
    ctx.save(); ctx.translate(0, -0.42); ctx.rotate(aim); ctx.translate(-rec * 0.16, 0);
    const g = ctx.createLinearGradient(0, -0.2, 0, 0.2);
    g.addColorStop(0, '#64748b'); g.addColorStop(0.5, '#334155'); g.addColorStop(1, '#1e293b');
    ctx.fillStyle = g; rr(-0.2, -0.17, 0.9, 0.34, 0.12); ctx.fill();
    ctx.fillStyle = '#0f172a'; circ(0.66, 0, 0.17); ctx.fill();
    ctx.fillStyle = '#94a3b8'; rr(-0.2, -0.2, 0.16, 0.4, 0.06); ctx.fill();
    if (atk > 0) {
      // 총구 화염 (밝은 별 모양 + 화염광)
      const fl = Math.max(0.4, atk / 0.32);
      const gl = ctx.createRadialGradient(0.95, 0, 0.02, 0.95, 0, 0.75);
      gl.addColorStop(0, '#fffde7'); gl.addColorStop(0.35, '#fde047'); gl.addColorStop(0.65, '#fb923c'); gl.addColorStop(1, 'rgba(239,68,68,0)');
      ctx.fillStyle = gl; circ(0.98, 0, 0.7 * fl); ctx.fill();
      ctx.fillStyle = '#fff7cc';
      for (let i = 0; i < 4; i++) {
        const a = i * Math.PI / 2 + 0.4;
        ctx.beginPath(); ctx.moveTo(1.02, 0); ctx.lineTo(1.02 + Math.cos(a - 0.25) * 0.34, Math.sin(a - 0.25) * 0.34); ctx.lineTo(1.02 + Math.cos(a + 0.25) * 0.34, Math.sin(a + 0.25) * 0.34); ctx.closePath(); ctx.fill();
      }
      ctx.fillStyle = 'rgba(203,213,225,0.65)';
      circ(1.18, -0.28, 0.18 * (1.4 - fl * 0.6)); ctx.fill(); circ(1.34, 0.1, 0.14 * (1.4 - fl * 0.6)); ctx.fill();
    }
    ctx.restore();
  }

  function drawInfernoBody(pal, team, o, t) {
    const tc = TC[team];
    // 철탑 기단
    ctx.fillStyle = '#334155'; rr(-0.5, -0.4, 1.0, 0.55, 0.1); ctx.fill();
    ctx.fillStyle = tc; rr(-0.5, -0.08, 1.0, 0.12, 0.04); ctx.fill();
    // 탑 몸통
    const g = ctx.createLinearGradient(-0.3, 0, 0.3, 0);
    g.addColorStop(0, '#475569'); g.addColorStop(0.5, '#94a3b8'); g.addColorStop(1, '#334155');
    ctx.fillStyle = g;
    ctx.beginPath(); ctx.moveTo(-0.34, -0.34); ctx.lineTo(-0.26, -1.25); ctx.lineTo(0.26, -1.25); ctx.lineTo(0.34, -0.34); ctx.closePath(); ctx.fill();
    // 굴뚝/노즐
    ctx.fillStyle = '#1e293b'; rr(-0.2, -1.46, 0.4, 0.26, 0.06); ctx.fill();
    // 뜨거운 코어
    const pulse = 0.65 + 0.35 * Math.sin(t * 8);
    const ramp = Math.min(1, (o.rampT || 0) / 5);
    const core = ctx.createRadialGradient(0, -0.8, 0.02, 0, -0.8, 0.34 + ramp * 0.3);
    core.addColorStop(0, '#fff7cc');
    core.addColorStop(0.4, ramp > 0.5 ? '#f97316' : '#fb923c');
    core.addColorStop(1, 'rgba(239,68,68,0)');
    ctx.fillStyle = core; ctx.globalAlpha = pulse; circ(0, -0.8, 0.36 + ramp * 0.3); ctx.fill(); ctx.globalAlpha = 1;
    ctx.fillStyle = '#fef08a'; circ(0, -0.8, 0.13 + ramp * 0.08); ctx.fill();
    // 체력 낮으면 금
    ctx.fillStyle = '#f59e0b'; rr(-0.06, -0.72, 0.12, 0.16, 0.03); ctx.fill();
  }

  /* ---------------- 유닛 한 마리 그리기 (그림자·체력바 포함) ---------------- */
  function drawUnit(u, time) {
    const card = u.card;
    if (!card) return;
    const k = card.scale || 1;
    const hit = u.hitFlash > 0;
    let dx = u.x, dy = u.y;
    let lift = 0;
    if (u.fly) {
      lift = 0.72 + Math.sin(time * 4 + u.id * 1.3) * 0.07;
      shadow(dx, dy + 0.08, 0.36 * k, 0.16 * k, 0.22);
    } else {
      shadow(dx, dy + 0.04, 0.36 * k, 0.17 * k, 0.26);
    }
    ctx.save();
    ctx.translate(dx, dy - lift);
    drawUnitBody(card, u.team, {
      attackT: u.attackT, walkT: u.walkT, moving: u.moving, time, deploy: u.deploy,
      aim: u.aim, hop: u.hop, facing: u.face === -1 ? -1 : 1, rampT: u.rampT,
    });
    ctx.restore();
    // 피격 플래시
    if (hit) {
      ctx.save();
      ctx.globalAlpha = Math.min(0.65, u.hitFlash * 5);
      ctx.fillStyle = '#ffffff';
      ell(dx, dy - (u.fly ? 0.9 : 0.55) * k, 0.34 * k, 0.55 * k); ctx.fill();
      ctx.restore();
    }
    // 인페르노 빔
    if (card.id === 'inferno' && u.beamT > 0 && u.target && !u.target.dead && u.target.alive !== false) {
      const tx = u.target.x, ty = u.target.y;
      const ramp = Math.min(1, (u.rampT || 0) / 4);
      ctx.save();
      const g = ctx.createLinearGradient(dx, dy - 1.4, tx, ty);
      g.addColorStop(0, ramp > 0.5 ? '#fff7cc' : '#fdba74');
      g.addColorStop(0.5, ramp > 0.5 ? '#f97316' : '#fb923c');
      g.addColorStop(1, 'rgba(239,68,68,0.15)');
      ctx.strokeStyle = g; ctx.lineWidth = 0.28 + ramp * 0.3; ctx.lineCap = 'round';
      ctx.globalAlpha = 0.85;
      ctx.beginPath(); ctx.moveTo(dx, dy - 1.4); ctx.lineTo(tx, ty); ctx.stroke();
      ctx.strokeStyle = '#fff7cc'; ctx.lineWidth = 0.1 + ramp * 0.12;
      ctx.beginPath(); ctx.moveTo(dx, dy - 1.4); ctx.lineTo(tx, ty); ctx.stroke();
      ctx.restore();
    }
    // 체력바
    if (u.hp < u.maxHp) {
      const bw = card.kind === 'building' ? 1.05 : u.maxHp >= 800 ? 0.95 : 0.66;
      const by = dy - (u.fly ? lift + 1.15 * k : 1.18 * k) - 0.16;
      drawHpBar(dx - bw / 2, by, bw, 0.13, u.hp / u.maxHp, u.team, false);
    }
    // 등장 중 표시
    if (u.deploy > 0) {
      ctx.save();
      const pr = Math.max(0, Math.min(1, 1 - u.deploy));
      ctx.strokeStyle = TC[u.team]; ctx.lineWidth = 0.09; ctx.globalAlpha = 0.8;
      ell(dx, dy + 0.05, 0.3 + 0.25 * pr, 0.14 + 0.1 * pr); ctx.stroke();
      ctx.restore();
    }
  }

  /* ---------------- 투사체 ---------------- */
  function drawProj(p, time) {
    const x = p.x, y = p.y;
    ctx.save();
    let ang = Math.atan2(p.ty - p.y0 || 0, p.tx - p.x0 || 1);
    if (p.target && p.target.x != null) ang = Math.atan2(p.ty - y, p.tx - x);
    else if (p.x0 != null && (Math.abs(p.x - p.x0) > 0.01 || Math.abs(p.y - p.y0) > 0.01)) ang = Math.atan2(p.y - p.y0, p.x - p.x0);
    if (p.type === 'arrow' || p.type === 'spear' || p.type === 'towerBolt') {
      const len = p.type === 'spear' ? 0.75 : p.type === 'towerBolt' ? 0.55 : 0.55;
      ctx.translate(x, y); ctx.rotate(ang);
      ctx.strokeStyle = p.type === 'towerBolt' ? TC[p.team] : '#f8fafc'; ctx.lineWidth = 0.075; ctx.lineCap = 'round';
      ctx.beginPath(); ctx.moveTo(-len * 0.5, 0); ctx.lineTo(len * 0.5, 0); ctx.stroke();
      ctx.fillStyle = p.type === 'towerBolt' ? '#fef08a' : '#e2e8f0';
      ctx.beginPath(); ctx.moveTo(len * 0.5 + 0.14, 0); ctx.lineTo(len * 0.5 - 0.02, -0.09); ctx.lineTo(len * 0.5 - 0.02, 0.09); ctx.closePath(); ctx.fill();
      ctx.fillStyle = '#cbd5e1'; ctx.beginPath(); ctx.moveTo(-len * 0.5, 0); ctx.lineTo(-len * 0.5 - 0.1, -0.09); ctx.lineTo(-len * 0.5, -0.02); ctx.lineTo(-len * 0.5 - 0.1, 0.09); ctx.closePath(); ctx.fill();
    } else if (p.type === 'bullet') {
      ctx.translate(x, y); ctx.rotate(ang);
      ctx.strokeStyle = '#fde68a'; ctx.lineWidth = 0.08; ctx.lineCap = 'round';
      ctx.beginPath(); ctx.moveTo(-0.4, 0); ctx.lineTo(0.15, 0); ctx.stroke();
      ctx.fillStyle = '#fff'; circ(0.15, 0, 0.07); ctx.fill();
    } else if (p.type === 'fire') {
      // 포물선 아크
      let arcY = 0;
      if (p.x0 != null) {
        const u = Math.max(0, Math.min(1, p.life / (p.total || 1)));
        const ddx = p.tx - p.x0, ddy = p.ty - p.y0;
        const ux = p.x0 + ddx * u, uy = p.y0 + ddy * u;
        arcY = Math.sin(u * Math.PI) * -0.9;
        // 꼬리
        ctx.fillStyle = 'rgba(251,146,60,0.45)';
        for (let i = 1; i <= 3; i++) {
          const u2 = Math.max(0, u - i * 0.09);
          circ(p.x0 + ddx * u2 + 0, p.y0 + ddy * u2 + Math.sin(u2 * Math.PI) * -0.9, 0.2 - i * 0.045); ctx.fill();
        }
        ctx.translate(ux, uy + arcY);
      } else { ctx.translate(x, y); ctx.rotate(ang); }
      const g = ctx.createRadialGradient(0, 0, 0.02, 0, 0, 0.36);
      g.addColorStop(0, '#fff7cc'); g.addColorStop(0.45, '#fb923c'); g.addColorStop(1, 'rgba(239,68,68,0)');
      ctx.fillStyle = g; circ(0, 0, 0.36); ctx.fill();
      ctx.fillStyle = '#fef3c7'; circ(0, 0, 0.13); ctx.fill();
    } else if (p.type === 'cannon' || p.type === 'kingBolt') {
      if (p.type === 'cannon' && p.x0 != null && p.life != null && p.total > 0) {
        // 대포알: 포물선 아크 + 연기 꼬리 (확실히 보이게)
        const u = Math.max(0, Math.min(1, p.life / p.total));
        const ddx = p.tx - p.x0, ddy = p.ty - p.y0;
        const arcH = Math.min(1.5, 0.45 + Math.hypot(ddx, ddy) * 0.12);
        for (let i = 1; i <= 4; i++) {
          const u2 = Math.max(0, u - i * 0.07);
          const tx2 = p.x0 + ddx * u2, ty2 = p.y0 + ddy * u2 - Math.sin(u2 * Math.PI) * arcH;
          ctx.fillStyle = 'rgba(203,213,225,' + (0.42 - i * 0.09) + ')';
          circ(tx2, ty2, 0.24 - i * 0.035); ctx.fill();
        }
        const cx = p.x0 + ddx * u, cy = p.y0 + ddy * u - Math.sin(u * Math.PI) * arcH;
        ctx.translate(cx, cy);
        ctx.fillStyle = '#111827'; circ(0, 0, 0.27); ctx.fill();
        ctx.fillStyle = '#374151'; circ(-0.07, -0.07, 0.12); ctx.fill();
        ctx.fillStyle = 'rgba(255,255,255,0.75)'; circ(-0.1, -0.1, 0.05); ctx.fill();
      } else {
        ctx.translate(x, y);
        if (p.type === 'kingBolt') { ctx.fillStyle = '#fbbf24'; circ(0, 0, 0.2); ctx.fill(); ctx.fillStyle = '#fff7cc'; circ(-0.05, -0.05, 0.08); ctx.fill(); }
        else { ctx.fillStyle = '#111827'; circ(0, 0, 0.25); ctx.fill(); ctx.fillStyle = 'rgba(255,255,255,0.6)'; circ(-0.08, -0.08, 0.06); ctx.fill(); }
      }
    } else {
      ctx.translate(x, y); ctx.rotate(ang); ctx.fillStyle = '#f8fafc'; rr(-0.3, -0.05, 0.6, 0.1, 0.04); ctx.fill();
    }
    ctx.restore();
  }

  /* ---------------- 주문 낙하 연출 ---------------- */
  function drawSpell(s, time) {
    const prog = 1 - Math.max(0, Math.min(1, s.t / (s.total || 1)));
    const card = RY.CARDS[s.cardId];
    ctx.save();
    // 착탄 예고 원
    ctx.strokeStyle = 'rgba(255,255,255,' + (0.35 + 0.35 * Math.sin(time * 14)) + ')';
    ctx.lineWidth = 0.09; ctx.setLineDash([0.35, 0.28]);
    circ(s.x, s.y, s.radius); ctx.stroke(); ctx.setLineDash([]);
    if (s.cardId === 'fireball' || s.cardId === 'rocket') {
      const h = (1 - prog) * 12;
      const mx = s.x, my = s.y - h;
      // 그림자
      ctx.fillStyle = 'rgba(0,0,0,' + (0.15 + prog * 0.25) + ')';
      ell(s.x, s.y, s.radius * 0.5 * prog + 0.2, s.radius * 0.28 * prog + 0.1); ctx.fill();
      if (s.cardId === 'fireball') {
        const r = 0.62;
        for (let i = 1; i <= 5; i++) {
          ctx.fillStyle = 'rgba(251,146,60,' + (0.35 - i * 0.05) + ')';
          circ(mx + i * 0.32, my - h * 0.01 - i * 0.45, r * (1 - i * 0.11)); ctx.fill();
        }
        const g = ctx.createRadialGradient(mx - 0.15, my - 0.15, 0.05, mx, my, r);
        g.addColorStop(0, '#fff7cc'); g.addColorStop(0.45, '#fb923c'); g.addColorStop(1, '#b91c1c');
        ctx.fillStyle = g; circ(mx, my, r); ctx.fill();
      } else {
        // 로켓
        ctx.save(); ctx.translate(mx, my);
        ctx.fillStyle = '#e2e8f0'; rr(-0.26, -0.7, 0.52, 1.1, 0.22); ctx.fill();
        ctx.fillStyle = '#ef4444'; ctx.beginPath(); ctx.moveTo(-0.26, -0.5); ctx.lineTo(0, -1.0); ctx.lineTo(0.26, -0.5); ctx.closePath(); ctx.fill();
        ctx.fillStyle = '#ef4444'; ctx.beginPath(); ctx.moveTo(-0.26, 0.1); ctx.lineTo(-0.52, 0.5); ctx.lineTo(-0.26, 0.4); ctx.closePath(); ctx.fill();
        ctx.beginPath(); ctx.moveTo(0.26, 0.1); ctx.lineTo(0.52, 0.5); ctx.lineTo(0.26, 0.4); ctx.closePath(); ctx.fill();
        ctx.fillStyle = '#38bdf8'; circ(0, -0.12, 0.13); ctx.fill();
        const gl = ctx.createRadialGradient(0, 0.75, 0.03, 0, 0.75, 0.45);
        gl.addColorStop(0, '#fff7cc'); gl.addColorStop(0.5, '#fb923c'); gl.addColorStop(1, 'rgba(239,68,68,0)');
        ctx.fillStyle = gl; circ(0, 0.75, 0.45 + Math.random() * 0.05); ctx.fill();
        ctx.restore();
      }
    } else if (s.cardId === 'arrows') {
      const n = 16;
      for (let i = 0; i < n; i++) {
        const a = (i * 2.399) % TAU, rr0 = s.radius * Math.sqrt((i + 0.5) / n);
        const tx = s.x + Math.cos(a) * rr0, ty = s.y + Math.sin(a) * rr0 * 0.85;
        const delay = (i % 5) * 0.08;
        const pp = Math.max(0, Math.min(1, (prog - delay) * 1.6));
        if (pp <= 0) continue;
        const yy = ty - (1 - pp) * 9;
        ctx.save(); ctx.translate(tx, yy); ctx.rotate(0.12);
        ctx.strokeStyle = '#f8fafc'; ctx.lineWidth = 0.08; ctx.lineCap = 'round';
        ctx.beginPath(); ctx.moveTo(0, -0.55); ctx.lineTo(0, 0.25); ctx.stroke();
        ctx.fillStyle = '#e2e8f0'; ctx.beginPath(); ctx.moveTo(0, 0.42); ctx.lineTo(-0.09, 0.22); ctx.lineTo(0.09, 0.22); ctx.closePath(); ctx.fill();
        ctx.restore();
      }
    } else if (s.cardId === 'zap') {
      if (prog > 0.35) {
        ctx.strokeStyle = 'rgba(147,197,253,' + (0.5 + 0.5 * Math.random()) + ')'; ctx.lineWidth = 0.16; ctx.lineJoin = 'round';
        for (let i = 0; i < 5; i++) {
          const a = (i / 5) * TAU + 0.4;
          ctx.beginPath();
          let px = s.x, py = s.y - 9, ty = s.y;
          ctx.moveTo(px, py);
          for (let k = 1; k <= 5; k++) {
            const yy = s.y - 9 + (k / 5) * 9;
            const xx = s.x + (Math.cos(a) * s.radius * (k / 5)) + (Math.random() - 0.5) * 0.5;
            ctx.lineTo(xx, yy);
          }
          ctx.stroke();
        }
      }
    }
    ctx.restore();
  }

  /* ---------------- 이펙트 ---------------- */
  function drawEffect(e, time) {
    const pr = 1 - Math.max(0, Math.min(1, e.life / e.max)); // 0→1
    ctx.save();
    if (e.t === 'dmg') {
      ctx.globalAlpha = Math.min(1, e.life / e.max * 1.6);
      ctx.font = 'bold ' + (e.big ? 0.58 : 0.42) + 'px Pretendard, sans-serif';
      ctx.textAlign = 'center'; ctx.textBaseline = 'middle';
      ctx.lineWidth = 0.1; ctx.strokeStyle = 'rgba(15,23,42,0.85)'; ctx.strokeText(e.v, e.x, e.y);
      ctx.fillStyle = e.big ? '#fde047' : '#ffffff';
      ctx.fillText(e.v, e.x, e.y);
    } else if (e.t === 'slash') {
      const a = 1 - pr;
      ctx.globalAlpha = a;
      ctx.strokeStyle = e.team != null ? TCL[e.team] : '#ffffff';
      ctx.lineWidth = e.big ? 0.22 : 0.14; ctx.lineCap = 'round';
      if (e.spin) {
        for (let i = 0; i < 2; i++) {
          ctx.beginPath();
          ctx.arc(e.x, e.y, e.r * (0.6 + 0.4 * pr), time * 8 + i * Math.PI, time * 8 + i * Math.PI + 1.9);
          ctx.stroke();
        }
      } else {
        ctx.translate(e.x, e.y); ctx.rotate(e.ang != null ? e.ang : 0);
        ctx.beginPath(); ctx.arc(0, 0, e.r * (0.7 + 0.5 * pr), -0.9, 0.9); ctx.stroke();
      }
    } else if (e.t === 'poof') {
      const a = 1 - pr;
      ctx.globalAlpha = a * 0.8;
      ctx.fillStyle = e.team != null ? TC[e.team] : '#cbd5e1';
      const n = e.big ? 8 : 5;
      for (let i = 0; i < n; i++) {
        const ang = (i / n) * TAU + 0.3;
        const rr0 = pr * (e.big ? 1.1 : 0.6);
        circ(e.x + Math.cos(ang) * rr0, e.y - 0.2 + Math.sin(ang) * rr0 * 0.6, (e.big ? 0.32 : 0.2) * (1 - pr * 0.5)); ctx.fill();
      }
      ctx.globalAlpha = a * 0.5; ctx.fillStyle = '#f1f5f9';
      circ(e.x, e.y - 0.3 - pr * 0.4, (e.big ? 0.45 : 0.26) * (1 - pr * 0.4)); ctx.fill();
    } else if (e.t === 'ring') {
      ctx.globalAlpha = (1 - pr) * 0.9;
      ctx.strokeStyle = TC[e.team]; ctx.lineWidth = 0.13;
      ell(e.x, e.y, 0.25 + e.r * pr, (0.25 + e.r * pr) * 0.55); ctx.stroke();
      ctx.strokeStyle = 'rgba(255,255,255,0.8)'; ctx.lineWidth = 0.05;
      ell(e.x, e.y, 0.25 + e.r * pr, (0.25 + e.r * pr) * 0.55); ctx.stroke();
    } else if (e.t === 'spellmark') {
      ctx.globalAlpha = 0.25 + 0.25 * Math.sin(time * 16);
      ctx.fillStyle = e.kind === 'zap' ? 'rgba(147,197,253,0.5)' : 'rgba(251,146,60,0.45)';
      circ(e.x, e.y, e.r * 0.95); ctx.fill();
    } else if (e.t === 'explosion') {
      drawExplosion(e, pr, time);
    } else if (e.t === 'towerCrash') {
      // 먼지 + 파편
      const a = 1 - pr;
      ctx.globalAlpha = a * 0.75;
      for (let i = 0; i < 14; i++) {
        const ang = i * 0.9 + 0.4;
        const rr0 = pr * (1.2 + (i % 4) * 0.35) * (e.king ? 1.8 : 1.2);
        ctx.fillStyle = i % 2 ? '#94a3b8' : '#cbd5e1';
        ctx.save(); ctx.translate(e.x + Math.cos(ang) * rr0, e.y + Math.sin(ang) * rr0 * 0.6 - pr * 1.2 - (i % 3) * 0.2);
        ctx.rotate(ang + pr * 5); rr(-0.16, -0.12, 0.32, 0.24, 0.04); ctx.fill(); ctx.restore();
      }
      ctx.globalAlpha = a * 0.55; ctx.fillStyle = '#e2e8f0';
      circ(e.x, e.y - 0.4, (e.king ? 1.3 : 0.9) * (0.5 + pr)); ctx.fill();
      // 충격파
      ctx.globalAlpha = a * 0.8; ctx.strokeStyle = '#fff'; ctx.lineWidth = 0.18;
      ell(e.x, e.y, (e.king ? 2.4 : 1.6) * pr + 0.4, ((e.king ? 2.4 : 1.6) * pr + 0.4) * 0.6); ctx.stroke();
    } else if (e.t === 'crown') {
      const yy = e.y - pr * 1.3;
      ctx.globalAlpha = pr < 0.8 ? 1 : (1 - pr) / 0.2;
      const glow = ctx.createRadialGradient(e.x, yy, 0.05, e.x, yy, 1.1);
      glow.addColorStop(0, 'rgba(254,240,138,0.7)'); glow.addColorStop(1, 'rgba(254,240,138,0)');
      ctx.fillStyle = glow; circ(e.x, yy, 1.1); ctx.fill();
      drawCrown(e.x, yy, 0.5, '#ffd34d', '#b45309');
      ctx.font = 'bold 0.46px Pretendard, sans-serif'; ctx.textAlign = 'center'; ctx.textBaseline = 'middle';
      ctx.lineWidth = 0.1; ctx.strokeStyle = 'rgba(15,23,42,0.9)'; ctx.strokeText('크라운!', e.x, yy - 0.75);
      ctx.fillStyle = '#fde047'; ctx.fillText('크라운!', e.x, yy - 0.75);
    } else if (e.t === 'spark') {
      ctx.globalAlpha = 1 - pr;
      ctx.strokeStyle = e.team != null ? TCL[e.team] : '#fff'; ctx.lineWidth = 0.09; ctx.lineCap = 'round';
      for (let i = 0; i < 4; i++) {
        const ang = i * 1.57 + 0.6;
        ctx.beginPath();
        ctx.moveTo(e.x + Math.cos(ang) * 0.1, e.y + Math.sin(ang) * 0.1);
        ctx.lineTo(e.x + Math.cos(ang) * (0.2 + pr * 0.3), e.y + Math.sin(ang) * (0.2 + pr * 0.3));
        ctx.stroke();
      }
    } else if (e.t === 'muzzle') {
      // 대포 총구 화염·연기
      const a = 1 - pr;
      ctx.globalAlpha = a;
      ctx.translate(e.x, e.y); ctx.rotate(e.ang || 0);
      const g = ctx.createRadialGradient(0.55, 0, 0.03, 0.55, 0, 0.75);
      g.addColorStop(0, '#fffde7'); g.addColorStop(0.3, '#fde047'); g.addColorStop(0.6, '#fb923c'); g.addColorStop(1, 'rgba(239,68,68,0)');
      ctx.fillStyle = g; circ(0.55, 0, 0.7 + pr * 0.2); ctx.fill();
      ctx.fillStyle = 'rgba(226,232,240,' + (a * 0.55) + ')';
      circ(0.7 + pr * 0.5, -0.18 - pr * 0.2, 0.2); ctx.fill();
      circ(0.85 + pr * 0.5, 0.14 - pr * 0.15, 0.15); ctx.fill();
    }
    ctx.restore();
  }

  function drawExplosion(e, pr, time) {
    const a = 1 - pr;
    const R = e.r;
    if (e.kind === 'zap') {
      ctx.globalAlpha = a;
      const g = ctx.createRadialGradient(e.x, e.y, 0.05, e.x, e.y, R * (0.6 + pr * 0.5));
      g.addColorStop(0, 'rgba(255,255,255,0.95)'); g.addColorStop(0.4, 'rgba(147,197,253,0.75)'); g.addColorStop(1, 'rgba(59,130,246,0)');
      ctx.fillStyle = g; circ(e.x, e.y, R * (0.6 + pr * 0.5)); ctx.fill();
      ctx.strokeStyle = 'rgba(224,242,254,' + a + ')'; ctx.lineWidth = 0.14;
      for (let i = 0; i < 6; i++) {
        const ang = i * 1.047 + pr;
        ctx.beginPath(); ctx.moveTo(e.x, e.y);
        ctx.lineTo(e.x + Math.cos(ang) * R * (0.3 + pr * 0.7), e.y + Math.sin(ang) * R * (0.3 + pr * 0.7)); ctx.stroke();
      }
      return;
    }
    if (e.kind === 'arrows') {
      ctx.globalAlpha = a * 0.8;
      for (let i = 0; i < 14; i++) {
        const ang = (i * 2.399) % TAU, rr0 = R * Math.sqrt((i + 0.5) / 14);
        ctx.strokeStyle = 'rgba(255,255,255,' + a + ')'; ctx.lineWidth = 0.06;
        const px = e.x + Math.cos(ang) * rr0, py = e.y + Math.sin(ang) * rr0 * 0.85;
        ctx.beginPath(); ctx.moveTo(px, py - 0.35); ctx.lineTo(px, py + 0.1); ctx.stroke();
      }
      return;
    }
    // 화염/폭발
    const rad = R * (0.55 + pr * 0.6);
    const g = ctx.createRadialGradient(e.x, e.y, 0.05, e.x, e.y, rad);
    if (e.kind === 'fire') {
      g.addColorStop(0, 'rgba(255,247,204,' + a + ')');
      g.addColorStop(0.3, 'rgba(251,146,60,' + a + ')');
      g.addColorStop(0.7, 'rgba(220,38,38,' + a * 0.6 + ')');
      g.addColorStop(1, 'rgba(120,20,20,0)');
    } else if (e.kind === 'rocket') {
      g.addColorStop(0, 'rgba(255,255,255,' + a + ')');
      g.addColorStop(0.25, 'rgba(254,240,138,' + a + ')');
      g.addColorStop(0.6, 'rgba(251,146,60,' + a + ')');
      g.addColorStop(1, 'rgba(120,20,20,0)');
    } else {
      g.addColorStop(0, 'rgba(255,247,204,' + a + ')');
      g.addColorStop(0.5, 'rgba(251,146,60,' + a * 0.8 + ')');
      g.addColorStop(1, 'rgba(239,68,68,0)');
    }
    ctx.fillStyle = g; circ(e.x, e.y, rad); ctx.fill();
    // 충격파 링
    ctx.globalAlpha = a * 0.8; ctx.strokeStyle = '#fff7cc'; ctx.lineWidth = 0.12;
    ell(e.x, e.y, R * (0.3 + pr * 0.85), R * (0.3 + pr * 0.85) * 0.72); ctx.stroke();
  }

  /* ---------------- 파트너 배치 예고(고스트) ---------------- */
  function drawGhost(g, time) {
    const card = RY.CARDS[g.cardId];
    if (!card) return;
    const pr = 1 - g.t / g.total;
    ctx.save();
    ctx.globalAlpha = 0.55 + 0.25 * Math.sin(time * 14);
    ctx.strokeStyle = TC[g.team]; ctx.lineWidth = 0.12;
    ctx.setLineDash([0.35, 0.25]);
    ell(g.x, g.y, 0.85, 0.6); ctx.stroke();
    ctx.setLineDash([]);
    // 남은 시간 링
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
    // 라벨
    const isPartner = g.team === 0 && g.playerId !== 0;
    const label = (isPartner ? '🤝 파트너: ' : '') + card.name;
    ctx.save();
    ctx.font = 'bold 0.5px Pretendard, sans-serif';
    const tw = ctx.measureText(label).width + 0.5;
    ctx.fillStyle = 'rgba(8,15,30,0.88)';
    rr(g.x - tw / 2, g.y - 2.12, tw, 0.7, 0.18); ctx.fill();
    ctx.strokeStyle = isPartner ? '#fde047' : TC[g.team]; ctx.lineWidth = 0.08; ctx.stroke();
    ctx.fillStyle = '#fef9c3'; ctx.textAlign = 'center'; ctx.textBaseline = 'middle';
    ctx.fillText(label, g.x, g.y - 1.77);
    ctx.restore();
  }

  /* ============================================================
     프레임 그리기
  ============================================================ */
  Rn.draw = function (st, time, ui) {
    if (!ctx) return;
    computeView();
    buildBg();
    ui = ui || {};

    // 배경
    ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
    ctx.fillStyle = '#0c1f16';
    ctx.fillRect(0, 0, W, H);
    // 숲/대지 배경 장식
    const bgGrad = ctx.createRadialGradient(W / 2, H / 2, Math.min(W, H) * 0.2, W / 2, H / 2, Math.max(W, H) * 0.75);
    bgGrad.addColorStop(0, 'rgba(40,90,60,0.55)'); bgGrad.addColorStop(1, 'rgba(5,15,12,0.9)');
    ctx.fillStyle = bgGrad; ctx.fillRect(0, 0, W, H);

    // 흔들림
    let sx = 0, sy = 0;
    if (shake.t > 0) {
      const a = (shake.t / shake.dur) * shake.mag;
      sx = (Math.random() - 0.5) * a * 2; sy = (Math.random() - 0.5) * a * 2;
    }

    ctx.save();
    ctx.translate(view.ox + sx, view.oy + sy);
    ctx.scale(view.s, view.s);

    // 아레나 잔디 배경
    ctx.imageSmoothingEnabled = true;
    ctx.drawImage(bgCanvas, 0, 0, C.W, C.H);

    drawRiver(time);
    drawBridges(time);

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
    // 무너진 타워 잔해는 유닛 아래에 그리기 위해 따로 먼저? → 여기서 그려도 무방
    for (const t of st.towers) if (!t.alive) drawTower(t, time);

    // 파트너 고스트
    for (const g of st.ghosts || []) drawGhost(g, time);

    // 투사체
    for (const p of st.projs) drawProj(p, time);

    // 이펙트
    for (const e of st.effects) drawEffect(e, time);

    // 아레나 테두리
    drawBorder(time);

    ctx.restore();

    // 화면 밖 어둡게 비네트
    const vg = ctx.createRadialGradient(W / 2, H / 2, Math.min(W, H) * 0.45, W / 2, H / 2, Math.max(W, H) * 0.72);
    vg.addColorStop(0, 'rgba(0,0,0,0)'); vg.addColorStop(1, 'rgba(0,0,0,0.38)');
    ctx.fillStyle = vg; ctx.fillRect(0, 0, W, H);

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

  /* ---------------- 카드 아이콘 그리기 (DOM 캔버스용) ---------------- */
  Rn.drawCardIcon = function (canvas, cardId, team, size) {
    const card = RY.CARDS[cardId];
    if (!card || !canvas) return;
    const px = Math.round((size || 64) * Math.min(window.devicePixelRatio || 1, 2));
    canvas.width = px; canvas.height = px;
    const c = canvas.getContext('2d');
    const old = ctx;
    ctx = c;
    ctx.setTransform(px / 4, 0, 0, px / 4, px * 2 / 4, px * 3.55 / 4);
    if (card.kind === 'spell') {
      drawSpellIcon(card, team);
    } else {
      drawUnitBody(card, team == null ? 0 : team, { time: 0, deploy: 0, scale: card.scale > 1.2 ? 0.78 : 1.02, attackT: 0, walkT: 0 });
    }
    ctx = old;
  };

  function drawSpellIcon(card, team) {
    const id = card.id;
    ctx.save();
    if (id === 'fireball') {
      const g = ctx.createRadialGradient(-0.1, -0.95, 0.05, 0.1, -0.8, 0.95);
      g.addColorStop(0, '#fff7cc'); g.addColorStop(0.4, '#fb923c'); g.addColorStop(1, '#b91c1c');
      ctx.fillStyle = g; circ(0.1, -0.85, 0.8); ctx.fill();
      ctx.fillStyle = 'rgba(251,146,60,0.65)';
      circ(-0.35, -1.25, 0.34); ctx.fill(); circ(0.5, -1.4, 0.26); ctx.fill();
      ctx.fillStyle = '#fef08a'; circ(0.05, -0.9, 0.28); ctx.fill();
    } else if (id === 'arrows') {
      for (let i = 0; i < 5; i++) {
        const x = -0.95 + i * 0.48, y = -1.9 + (i % 3) * 0.42;
        ctx.save(); ctx.translate(x, y); ctx.rotate(0.18);
        ctx.strokeStyle = '#f8fafc'; ctx.lineWidth = 0.11; ctx.lineCap = 'round';
        ctx.beginPath(); ctx.moveTo(0, -0.75); ctx.lineTo(0, 0.45); ctx.stroke();
        ctx.fillStyle = '#e2e8f0'; ctx.beginPath(); ctx.moveTo(0, 0.78); ctx.lineTo(-0.17, 0.4); ctx.lineTo(0.17, 0.4); ctx.closePath(); ctx.fill();
        ctx.fillStyle = '#f87171'; ctx.beginPath(); ctx.moveTo(0, -0.78); ctx.lineTo(-0.15, -0.46); ctx.lineTo(0, -0.52); ctx.lineTo(0.15, -0.46); ctx.closePath(); ctx.fill();
        ctx.restore();
      }
    } else if (id === 'zap') {
      ctx.strokeStyle = '#fef08a'; ctx.lineWidth = 0.3; ctx.lineJoin = 'round';
      ctx.beginPath(); ctx.moveTo(0.35, -1.9); ctx.lineTo(-0.35, -1.0); ctx.lineTo(0.2, -0.95); ctx.lineTo(-0.3, -0.05); ctx.stroke();
      ctx.strokeStyle = '#fff'; ctx.lineWidth = 0.1;
      ctx.beginPath(); ctx.moveTo(0.35, -1.9); ctx.lineTo(-0.35, -1.0); ctx.lineTo(0.2, -0.95); ctx.lineTo(-0.3, -0.05); ctx.stroke();
      const g = ctx.createRadialGradient(0, -0.5, 0.05, 0, -0.5, 1.1);
      g.addColorStop(0, 'rgba(147,197,253,0.6)'); g.addColorStop(1, 'rgba(59,130,246,0)');
      ctx.fillStyle = g; circ(0, -0.5, 1.1); ctx.fill();
    } else if (id === 'rocket') {
      ctx.save(); ctx.translate(0, -1.05); ctx.rotate(0.55);
      ctx.fillStyle = '#e2e8f0'; rr(-0.32, -0.75, 0.64, 1.5, 0.28); ctx.fill();
      ctx.fillStyle = '#ef4444'; ctx.beginPath(); ctx.moveTo(-0.32, -0.6); ctx.lineTo(0, -1.2); ctx.lineTo(0.32, -0.6); ctx.closePath(); ctx.fill();
      ctx.beginPath(); ctx.moveTo(-0.32, 0.2); ctx.lineTo(-0.62, 0.72); ctx.lineTo(-0.32, 0.6); ctx.closePath(); ctx.fill();
      ctx.beginPath(); ctx.moveTo(0.32, 0.2); ctx.lineTo(0.62, 0.72); ctx.lineTo(0.32, 0.6); ctx.closePath(); ctx.fill();
      ctx.fillStyle = '#38bdf8'; circ(0, -0.15, 0.17); ctx.fill();
      const gl = ctx.createRadialGradient(0, 1.0, 0.03, 0, 1.0, 0.55);
      gl.addColorStop(0, '#fff7cc'); gl.addColorStop(0.5, '#fb923c'); gl.addColorStop(1, 'rgba(239,68,68,0)');
      ctx.fillStyle = gl; circ(0, 1.0, 0.55); ctx.fill();
      ctx.restore();
    }
    ctx.restore();
  }
})();
