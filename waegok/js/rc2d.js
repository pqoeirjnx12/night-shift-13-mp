/* 왜곡 — 2D 레이캐스팅 폴백 렌더러 (명암 · 다층 실루엣 · 파티클 · 스프라이트) */
(function () {
  const WG = (window.WG = window.WG || {});
  const U = WG.U;
  const R = (WG.RC2D = {});
  const C = U.CELL, WH = U.WALL_H, EH = U.EYE_H;
  // 3D 카메라(PerspectiveCamera 세로 72°)와 같은 세로 화각. 초점거리 F = (H*0.5)/tan(36°)를
  // 가로/세로 모든 투영에 공통으로 써서 세로·가로 화면 모두 원근이 어긋나지 않게 한다.
  const VFOV = 72 * Math.PI / 180;
  const TAN_V = Math.tan(VFOV / 2);

  let cv = null, ctx = null, W = 960, H = 540;
  let zbuf = new Float32Array(1024);
  let dpr = 1;
  let colDx = new Float32Array(1), colCos = new Float32Array(1), cols = 1, cw = 1;
  let parts = [], fogSheets = [];
  let noiseCanvas = null, grainCtx = null;
  let vignette = null;

  R.version = 'rc2d-4';
  // 화면 폭을 열(스트립)로 나누고, 각 열의 시선 이탈각 δ=atan((x-W/2)/F)와 어안 보정용 cosδ를 미리 계산해 둔다.
  function layoutCols() {
    const stripW = W > 760 ? 3 : 2;
    cols = Math.max(1, Math.min(340, Math.ceil(W / stripW)));
    cw = W / cols;
    colDx = new Float32Array(cols);
    colCos = new Float32Array(cols);
    const F = (H * 0.5) / TAN_V, halfW = W * 0.5;
    for (let i = 0; i < cols; i++) {
      const dx = ((i + 0.5) * cw - halfW) / F;
      colDx[i] = Math.atan(dx);
      colCos[i] = 1 / Math.sqrt(1 + dx * dx);
    }
  }
  R.init = function (canvas) {
    cv = canvas;
    ctx = cv.getContext('2d');
    R.resize(W, H);
    return true;
  };

  R.resize = function (w, h) {
    W = Math.max(2, Math.floor(w)); H = Math.max(2, Math.floor(h));
    dpr = Math.min(1.4, Math.max(1, Math.min(window.devicePixelRatio || 1, 2) * 0.9));
    if (!cv) return;
    cv.width = Math.floor(W * dpr); cv.height = Math.floor(H * dpr);
    cv.style.width = W + 'px'; cv.style.height = H + 'px';
    zbuf = new Float32Array(Math.ceil(W));
    layoutCols();
    if (ctx) ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
    noiseCanvas = document.createElement('canvas'); noiseCanvas.width = 96; noiseCanvas.height = 96;
    grainCtx = noiseCanvas.getContext('2d');
    const img = ctx.createImageData(96, 96);
    for (let i = 0; i < 96 * 96; i++) { const v = 110 + Math.random() * 90; img.data[i * 4] = v; img.data[i * 4 + 1] = v; img.data[i * 4 + 2] = v; img.data[i * 4 + 3] = 26; }
    grainCtx.putImageData(img, 0, 0);
    vignette = null;
  };

  function pal() { return (WG.Worlds[WG.G.ch] || WG.Worlds[1]).pal; }

  // 2D 폴백에서도 동료 머리 위 말풍선/상태를 띄울 수 있도록 월드→화면 CSS 픽셀 투영
  R.project = function (x, z, y) {
    const G = WG.G;
    if (!G || !G.player) return null;
    const pitch = G.player.pitch || 0;
    const F = (H * 0.5) / TAN_V;
    return project(x, z, y == null ? 1.9 : y, G.player.x, G.player.z, G.player.a, F, Math.cos(pitch), Math.sin(pitch));
  };

  function castRay(G, ang) {
    const map = G.mapArr;
    if (!map) return 40;
    const dx = Math.sin(ang), dz = -Math.cos(ang);
    let x = G.player.x, z = G.player.z;
    let mx = Math.floor(x), mz = Math.floor(z);
    const ddx = Math.abs(1 / (dx || 1e-6)), ddz = Math.abs(1 / (dz || 1e-6));
    let sx, sz, sdx, sdz;
    if (dx < 0) { sx = -1; sdx = (x - mx) * ddx; } else { sx = 1; sdx = (mx + 1 - x) * ddx; }
    if (dz < 0) { sz = -1; sdz = (z - mz) * ddz; } else { sz = 1; sdz = (mz + 1 - z) * ddz; }
    let side = 0, door = null, dist = 40;
    for (let i = 0; i < 96; i++) {
      if (sdx < sdz) { sdx += ddx; mx += sx; side = 0; } else { sdz += ddz; mz += sz; side = 1; }
      if (mx < 0 || mz < 0 || mz >= map.length || mx >= map[0].length) { dist = 40; break; }
      const ch = map[mz][mx];
      if (ch === '#') { dist = side === 0 ? (mx - x + (1 - sx) / 2) / dx : (mz - z + (1 - sz) / 2) / dz; break; }
      if (ch >= 'A' && ch <= 'Z') {
        const d = G.doors && G.doors[ch];
        if (d && !d.open) door = ch;
        dist = side === 0 ? (mx - x + (1 - sx) / 2) / dx : (mz - z + (1 - sz) / 2) / dz;
        break;
      }
    }
    dist = Math.max(0.02, dist);
    const hx = x + dx * dist, hz = z + dz * dist;
    return { dist: dist, side, door, mx, mz, hx: hx, hz: hz };
  }

  function sh(c, k) {
    const r = Math.min(255, ((c >> 16) & 255) * k) | 0, g = Math.min(255, ((c >> 8) & 255) * k) | 0, b = Math.min(255, (c & 255) * k) | 0;
    return 'rgb(' + r + ',' + g + ',' + b + ')';
  }

  function wallColor(def) {
    switch (def.style.wall) {
      case 'tree': return 0x1a3024;
      case 'pillar': return 0x2e2864;
      case 'poolTile': return 0x6e8f98;
      case 'distort': return 0x4a3a68;
      case 'distortRed': return 0x5c3238;
      default: return 0x6a7570;
    }
  }

  // 벽 텍스처 캔버스 (3D와 같은 절차적 표면을 2D에서도 샘플링)
  const wallTexCache = {};
  function wallCanvas(def) {
    const key = def.ch;
    if (wallTexCache[key]) return wallTexCache[key];
    const c = document.createElement('canvas');
    c.width = 192; c.height = 384;
    const x = c.getContext('2d');
    try {
      const t = WG.T.wall(def.style.wall, def.pal);
      if (t && t.image) x.drawImage(t.image, 0, 0, c.width, c.height);
      else throw new Error('no tex');
    } catch (e) {
      x.fillStyle = '#6a7570'; x.fillRect(0, 0, c.width, c.height);
      x.fillStyle = 'rgba(0,0,0,0.25)'; x.fillRect(0, c.height * 0.42, c.width, c.height * 0.58);
    }
    wallTexCache[key] = c;
    return c;
  }

  // 스프라이트(캐릭터) 큐를 위한 정보
  function collectSprites(G) {
    const out = [];
    const p = G.player;
    const add = function (o) {
      o.dx = o.x - p.x; o.dz = o.z - p.z;
      o.dist = Math.hypot(o.dx, o.dz);
      o.ang = Math.atan2(o.dx, -o.dz);
      out.push(o);
    };
    if (G.items) G.items.forEach(function (it) { if (!it.collected) add({ x: it.x, z: it.z, y: 0.9, h: 0.5, kind: 'item', ref: it, color: it.type === 'key' ? 0xffd24a : it.type === 'talisman' ? 0xff6a5a : 0xffe8b0 }); });
    if (G.enemies) G.enemies.forEach(function (e) {
      if (e.dead) return;
      if (e.type === 'otter' && e.submerged) return;
      add({ x: e.x, z: e.z, y: (e.type === 'hand' ? (e.y || 0) : 0), h: e.type === 'hand' ? 1.55 : e.type === 'cinaonna' ? 2.9 : e.type === 'otter' ? 2.6 : e.type === 'soul' ? 1.7 : 1.0, kind: 'enemy', ref: e, color: 0xffffff });
    });
    if (G.allies) G.allies.forEach(function (a) { add({ x: a.x, z: a.z, y: 0, h: 1.8, kind: 'ally', ref: a }); });
    (G.rcProps || G.propsDyn || []).forEach(function (o) { if (Math.abs(o.x - p.x) < 16 && Math.abs(o.z - p.z) < 16) add(o); });
    out.sort(function (a, b) { return b.dist - a.dist; });
    return out;
  }

  // 월드 좌표 → 화면 좌표 (핀홀 투영: 초점 F·피치(cp/sp)까지 3D 카메라와 동일)
  function project(x, z, y, camX, camZ, camA, F, cp, sp) {
    const dx = x - camX, dz = z - camZ;
    const rel = Math.atan2(dx, -dz) - camA;
    const d = Math.hypot(dx, dz);
    if (d < 0.15) return null;
    const depth = d * Math.cos(rel) * C;
    if (depth < 0.12) return null;
    const X = d * Math.sin(rel) * C;
    const vy = (y || 0) - EH;
    let zc = depth * cp + vy * sp;
    if (zc < 0.1) zc = 0.1;
    return {
      sx: W * 0.5 + F * X / zc,
      sy: H * 0.5 - F * (vy * cp - depth * sp) / zc,
      depth: depth, rel: rel,
      k: Math.min(1, Math.max(0.05, 1.15 - depth * 0.05)),
    };
  }

  R.draw = function (dtReal) {
    R.calls = (R.calls || 0) + 1;
    const G = WG.G;
    if (!ctx || !G || !G.mapArr) return;
    const p = pal();
    const def = WG.Worlds[G.ch] || WG.Worlds[1];
    const t = G.t;
    const play = G.phase === 'play';
    const camA = play ? G.player.a : ((def.spawn ? def.spawn.a : 0) + Math.sin(t * 0.24) * 0.35);
    const camX = play ? G.player.x : (def.spawn ? def.spawn.x : 1.5);
    const camZ = play ? G.player.z : (def.spawn ? def.spawn.z : 1.5);
    const pitch = play ? (G.player.pitch || 0) : 0;
    const F = (H * 0.5) / TAN_V, halfH = H * 0.5;
    const cp = Math.cos(pitch), sp = Math.sin(pitch);
    const horizon = halfH + F * Math.tan(pitch);   // 위를 보면(피치 +) 지평선이 아래로 내려온다

    // ── 천장/하늘 ──
    if (def.style.ceil == null) {
      const g = ctx.createLinearGradient(0, 0, 0, horizon + 40);
      const sc = p.sky;
      g.addColorStop(0, sh(sc, 0.7)); g.addColorStop(0.65, sh(sc, 1.35)); g.addColorStop(1, sh(p.fog, 1.0));
      ctx.fillStyle = g; ctx.fillRect(0, 0, W, Math.max(1, horizon + 42));
      // 별
      ctx.fillStyle = 'rgba(200,225,255,0.5)';
      const rnd = WG.T.rnd(41);
      for (let i = 0; i < 70; i++) {
        const sx = ((rnd() * W - camA * 90) % W + W) % W;
        const sy = rnd() * Math.max(10, horizon * 0.8);
        ctx.globalAlpha = 0.14 + rnd() * 0.5; ctx.fillRect(sx, sy, 1.4, 1.4);
      }
      ctx.globalAlpha = 1;
      if (p.moon) {
        const mx = W * 0.24 - camA * 60, my = horizon * 0.32;
        const mg = ctx.createRadialGradient(mx, my, 2, mx, my, 70);
        mg.addColorStop(0, 'rgba(226,240,255,0.75)'); mg.addColorStop(0.22, 'rgba(200,225,255,0.4)'); mg.addColorStop(1, 'rgba(200,225,255,0)');
        ctx.fillStyle = mg; ctx.beginPath(); ctx.arc(mx, my, 70, 0, 7); ctx.fill();
        ctx.fillStyle = '#e8f2ff'; ctx.beginPath(); ctx.arc(mx, my, 15, 0, 7); ctx.fill();
      }
    } else {
      const g = ctx.createLinearGradient(0, 0, 0, horizon + 30);
      g.addColorStop(0, sh(p.ceilColor, 0.55)); g.addColorStop(0.55, sh(p.ceilColor, 0.9)); g.addColorStop(1, sh(p.fog, 1.0));
      ctx.fillStyle = g; ctx.fillRect(0, 0, W, Math.max(1, horizon + 32));
      // 천장 타일 원근선
      ctx.strokeStyle = 'rgba(0,0,0,0.22)'; ctx.lineWidth = 1;
      for (let k2 = 0; k2 < 7; k2++) {
        const zz = 1 / (1 + k2 * 1.15);
        const yy = horizon - (horizon - 0) * (1 - zz) * 0.95;
        ctx.globalAlpha = 0.1 + 0.12 * zz;
        ctx.beginPath(); ctx.moveTo(0, yy); ctx.lineTo(W, yy); ctx.stroke();
      }
      ctx.globalAlpha = 1;
    }

    // ── 바닥 ──
    const fg = ctx.createLinearGradient(0, horizon, 0, H);
    let f1 = 0x2a3330, f2 = 0x11181a;
    if (def.style.floor === 'grass') { f1 = 0x18261a; f2 = 0x0a120c; }
    else if (def.style.floor === 'spiritFloor') { f1 = 0x272354; f2 = 0x0b0920; }
    else if (def.style.floor === 'poolDeck') { f1 = 0x53666c; f2 = 0x1c282c; }
    else if (def.ch === 5) { f1 = 0x3a2a2c; f2 = 0x14090c; }
    else if (def.ch === 3) { f1 = 0x33284a; f2 = 0x100a1c; }
    fg.addColorStop(0, sh(p.fog, 1.15)); fg.addColorStop(0.14, sh(f1, 1.0)); fg.addColorStop(1, sh(f2, 1.0));
    ctx.fillStyle = fg; ctx.fillRect(0, horizon, W, H - horizon);
    // 바닥 타일 원근선
    ctx.strokeStyle = 'rgba(0,0,0,0.16)'; ctx.lineWidth = 1;
    const halfHF = Math.atan((W * 0.5) / F);
    for (let i = -8; i <= 8; i++) {
      const ex = W / 2 + Math.tan((i / 8) * halfHF) * F;
      ctx.beginPath(); ctx.moveTo(W / 2, horizon); ctx.lineTo(ex, H); ctx.stroke();
    }
    for (let k = 0; k < 8; k++) {
      const zz = 1 / (1 + k * 0.9);
      const yy = horizon + (H - horizon) * (1 - zz) * 0.99 + 2;
      ctx.globalAlpha = 0.09 * zz; ctx.beginPath(); ctx.moveTo(0, yy); ctx.lineTo(W, yy); ctx.stroke();
    }
    ctx.globalAlpha = 1;

    // ── 수영장 물 (원근 사각형 + 일렁이는 반사) ──
    if (G.ch === 6 && play) {
      const P = WG.POOL6 || { x0: 9, x1: 22, z0: 5, z1: 18 };
      const corners = [[P.x0, P.z0], [P.x1, P.z0], [P.x0, P.z1], [P.x1, P.z1]];
      const pr = corners.map(function (c) { return project(c[0], c[1], 0.24, camX, camZ, camA, F, cp, sp); });
      if (pr[0] && pr[1] && pr[2] && pr[3]) {
        ctx.save();
        ctx.beginPath();
        ctx.moveTo(pr[0].sx, pr[0].sy);
        ctx.lineTo(pr[1].sx, pr[1].sy);
        ctx.lineTo(pr[3].sx, pr[3].sy);
        ctx.lineTo(pr[2].sx, pr[2].sy);
        ctx.closePath();
        const depthC = pr[0].depth;
        const wg = ctx.createLinearGradient(0, horizon, 0, H);
        wg.addColorStop(0, 'rgba(10,52,66,0.92)');
        wg.addColorStop(0.5, 'rgba(16,78,94,0.9)');
        wg.addColorStop(1, 'rgba(8,40,52,0.95)');
        ctx.fillStyle = wg;
        ctx.fill();
        ctx.clip();
        // 물결 (시간에 따라 흐르는 밝은 선)
        for (let i = 0; i < 16; i++) {
          const yy = horizon + ((i / 16) * H * 0.9 + (t * 14 + i * 9) % 26);
          ctx.strokeStyle = 'rgba(150,230,245,' + (0.03 + 0.05 * Math.abs(Math.sin(t * 0.9 + i))) + ')';
          ctx.lineWidth = 1 + (i % 3);
          ctx.beginPath();
          for (let xx = 0; xx <= W; xx += 24) {
            const wy = yy + Math.sin(xx * 0.02 + t * 1.4 + i) * (3 + i * 0.4);
            if (xx === 0) ctx.moveTo(xx, wy); else ctx.lineTo(xx, wy);
          }
          ctx.stroke();
        }
        // 수면 반사광 (천장 등)
        const rg = ctx.createRadialGradient(W * 0.5, horizon + H * 0.1, 4, W * 0.5, horizon + H * 0.1, H * 0.4);
        rg.addColorStop(0, 'rgba(120,220,240,0.18)');
        rg.addColorStop(1, 'rgba(120,220,240,0)');
        ctx.fillStyle = rg; ctx.fillRect(0, 0, W, H);
        ctx.restore();
        void depthC;
      }
    }

    // ── 벽 레이캐스팅 (실제 벽 텍스처 스트립 + 거리/손전등 셰이딩) ──
    const wc = wallColor(def);
    const flashOn = (G.flashOn !== false) && play;
    const flick = G.fx && G.fx.flashFlicker != null ? G.fx.flashFlicker : 1;
    const isRed = (def.ch === 5 || def.ch === 3);
    const wallImg = wallCanvas(def);
    const iw = wallImg.width, ih = wallImg.height;
    const tintCol = isRed ? 'rgba(90,10,18,' : (def.ch === 4 ? 'rgba(70,40,120,' : (def.ch === 2 ? 'rgba(8,40,26,' : 'rgba(8,14,20,'));
    const vTopW = WH - EH, vBotW = -EH, vDoorW = 2.12 - EH;
    for (let i = 0; i < cols; i++) {
      const delta = colDx[i];
      const a = camA + delta;
      const r = castRay({ mapArr: G.mapArr, player: { x: camX, z: camZ }, doors: G.doors }, a);
      // 어안 보정: 광선 거리(유클리드) × cosδ = 카메라 평면까지의 수직 깊이
      const d = Math.max(0.05, r.dist * C * colCos[i]);
      zbuf[i] = d;
      // 벽 상·하단을 피치까지 반영한 핀홀 투영으로 구한다
      let zT = d * cp + vTopW * sp; if (zT < 0.05) zT = 0.05;
      let zB = d * cp + vBotW * sp; if (zB < 0.05) zB = 0.05;
      const yTop = Math.max(-4 * H, halfH - F * ((vTopW * cp - d * sp) / zT));
      const yBot = Math.min(5 * H, halfH - F * ((vBotW * cp - d * sp) / zB));
      const hgt = Math.max(1, yBot - yTop);
      let k = U.clamp(1.18 - d * (def.style.ceil ? 0.062 : 0.03), 0.06, 1.0);
      if (r.side === 1) k *= 0.84;
      // 손전등 원뿔 (중심이 가장 밝고, 가장자리로 갈수록 급격히 어두워진다)
      let cone = 0.2;
      if (flashOn) {
        const cxN = (i + 0.5) / cols - 0.5;
        cone = 0.2 + 1.0 * Math.exp(-Math.pow(cxN * 3.0, 2)) * flick;
      }
      const lit = U.clamp(k * cone, 0, 1);
      const x0 = i * cw;
      if (r.door) {
        // 문은 텍스처 대신 나무 판으로
        const frac = r.side === 0 ? (r.hz - Math.floor(r.hz)) : (r.hx - Math.floor(r.hx));
        let zD = d * cp + vDoorW * sp; if (zD < 0.05) zD = 0.05;
        const doorTop = halfH - F * ((vDoorW * cp - d * sp) / zD);
        const ph = Math.max(1, yBot - doorTop);
        const edge = (frac < 0.05 || frac > 0.95);
        const woodBase = edge ? 0x2a1c10 : 0x6a4a2c;
        ctx.fillStyle = sh(woodBase, 0.35 + lit * 0.9);
        ctx.fillRect(x0, doorTop, cw + 1.2, ph);
        if (!edge) {
          ctx.fillStyle = sh(0x2f2113, 0.35 + lit * 0.8);
          ctx.fillRect(x0, doorTop + ph * 0.17, cw + 1.2, Math.max(1, ph * 0.22));
          ctx.fillRect(x0, doorTop + ph * 0.52, cw + 1.2, Math.max(1, ph * 0.22));
          if (frac > 0.72 && frac < 0.84) {
            ctx.fillStyle = sh(0xd8c8a0, Math.min(1.2, 0.4 + lit * 1.2));
            ctx.fillRect(x0, doorTop + ph * 0.47, cw + 1.2, Math.max(1.5, ph * 0.03));
          }
          if (frac > 0.22 && frac < 0.78) {
            ctx.fillStyle = sh(0x0d1418, 0.35 + lit * 0.6);
            ctx.fillRect(x0, doorTop + ph * 0.04, cw + 1.2, Math.max(1, ph * 0.1));
          }
        }
      } else {
        // 벽면 텍스처 한 조각 (히트 지점의 벽 좌표)
        const frac = r.side === 0 ? (r.hz - Math.floor(r.hz)) : (r.hx - Math.floor(r.hx));
        const sx = U.clamp(Math.floor(frac * (iw - 2)), 0, iw - 2);
        try { ctx.drawImage(wallImg, sx, 0, 2, ih, x0, yTop, cw + 1.2, hgt); }
        catch (e) { ctx.fillStyle = sh(wc, 0.5); ctx.fillRect(x0, yTop, cw + 1.2, hgt); }
        // 빛의 양만큼 어둡게 덮는다 (거리 + 원뿔)
        if (lit < 0.995) {
          ctx.fillStyle = 'rgba(3,5,9,' + (1 - lit).toFixed(3) + ')';
          ctx.fillRect(x0, yTop, cw + 1.2, hgt);
        }
        // 색 보정 (붉은 왜곡 / 영혼계 보라 / 숲 초록)
        ctx.fillStyle = tintCol + (0.06 + (1 - lit) * 0.2).toFixed(3) + ')';
        ctx.fillRect(x0, yTop, cw + 1.2, hgt);
        // 벽 하단 어두운 접지 (걸레받이 그림자)
        if (d < 9) {
          ctx.fillStyle = 'rgba(0,0,0,' + (0.3 * (1 - d / 9)).toFixed(3) + ')';
          ctx.fillRect(x0, yBot - Math.max(1, F * 0.1 / d), cw + 1.2, Math.max(1, F * 0.1 / d));
        }
      }
      // 발광 악센트
      if (isRed) {
        ctx.fillStyle = 'rgba(255,40,50,' + (0.01 + 0.012 * Math.sin(t * 2.4 + i * 0.06)) + ')';
        ctx.fillRect(x0, yTop, cw + 1.2, hgt);
      }
    }

    // ── 벽·바닥에 번지는 등불 / 형광등 빛 (장면 깊이를 만든다) ──
    if (def.lights && play) {
      for (let li = 0; li < def.lights.length; li++) {
        const L = def.lights[li];
        const pr = project(L.x, L.z, L.y, camX, camZ, camA, F, cp, sp);
        if (!pr || pr.depth > 14) continue;
        const rr = (L.d || 6) * C * F / pr.depth * 0.55;
        const cc = L.color;
        const rgb = ((cc >> 16) & 255) + ',' + ((cc >> 8) & 255) + ',' + (cc & 255);
        const fl2 = 0.8 + 0.2 * Math.sin(t * 9 + li * 2.3) + (L.flick ? Math.sin(t * 23 + li) * 0.12 : 0);
        const g5 = ctx.createRadialGradient(pr.sx, pr.sy, rr * 0.05, pr.sx, pr.sy, rr);
        g5.addColorStop(0, 'rgba(' + rgb + ',' + (0.14 * fl2).toFixed(3) + ')');
        g5.addColorStop(0.45, 'rgba(' + rgb + ',' + (0.05 * fl2).toFixed(3) + ')');
        g5.addColorStop(1, 'rgba(' + rgb + ',0)');
        ctx.save();
        ctx.globalCompositeOperation = 'lighter';
        ctx.fillStyle = g5;
        ctx.beginPath(); ctx.ellipse(pr.sx, pr.sy, rr, rr * 0.85, 0, 0, 7); ctx.fill();
        // 천장 등기구 실루엣
        ctx.fillStyle = 'rgba(' + rgb + ',' + (0.5 * fl2).toFixed(2) + ')';
        ctx.fillRect(pr.sx - rr * 0.16, pr.sy - rr * 0.04, rr * 0.32, Math.max(1.5, rr * 0.035));
        ctx.restore();
      }
    }

    // ── 공기 중 먼지 (손전등 빛기둥 안에서만 보인다) ──
    if (flashOn) {
      ctx.save();
      ctx.globalCompositeOperation = 'lighter';
      for (let i = 0; i < 46; i++) {
        const ph = (t * 0.13 + i * 0.37) % 1;
        const ang = (Math.sin(i * 12.9) * 0.5) + Math.sin(t * 0.3 + i) * 0.06;
        const dd = 0.6 + ph * 6.5;
        const sx2 = W / 2 + Math.tan(ang) * F;
        const sy2 = horizon + Math.sin(t * 0.5 + i * 1.7) * 8 + (dd * 12);
        const a2 = Math.max(0, 0.5 - dd * 0.06) * (0.4 + 0.6 * Math.abs(Math.sin(t + i)));
        ctx.fillStyle = 'rgba(255,240,210,' + a2.toFixed(3) + ')';
        ctx.beginPath(); ctx.arc(sx2, sy2, 1 + (i % 3) * 0.6, 0, 7); ctx.fill();
      }
      ctx.restore();
    }

    // ── 안개 (전체 오버레이: 스트라이프 방지) ──
    const fgrad = ctx.createLinearGradient(0, horizon - H * 0.3, 0, horizon + H * 0.35);
    const fc = p.fog;
    fgrad.addColorStop(0, 'rgba(' + ((fc >> 16) & 255) + ',' + ((fc >> 8) & 255) + ',' + (fc & 255) + ',0)');
    fgrad.addColorStop(0.55, 'rgba(' + ((fc >> 16) & 255) + ',' + ((fc >> 8) & 255) + ',' + (fc & 255) + ',0.30)');
    fgrad.addColorStop(1, 'rgba(' + ((fc >> 16) & 255) + ',' + ((fc >> 8) & 255) + ',' + (fc & 255) + ',0)');
    ctx.fillStyle = fgrad;
    ctx.fillRect(0, 0, W, H);

    // ── 스프라이트 (아이템 및 캐릭터) ──
    const sprites = collectSprites({ player: { x: camX, z: camZ }, items: G.items, enemies: G.enemies, allies: G.allies, propsDyn: G.rcProps });
    let propDrawn = 0;
    // 부유/배경 파티클
    for (let i = 0; i < sprites.length; i++) {
      const s = sprites[i];
      let rel = s.ang - camA;
      while (rel > Math.PI) rel -= Math.PI * 2;
      while (rel < -Math.PI) rel += Math.PI * 2;
      if (Math.abs(rel) > halfHF + 0.35) continue;
      if (s.kind === 'ally' && s.dist < 0.65) continue;   // 카메라 코앞 동료는 화면을 가리지 않게 잠시 숨김
      const depth = s.dist * Math.cos(rel) * C;
      if (depth < 0.12) continue;
      // 스프라이트도 벽과 같은 초점 F·피치 투영을 써서 가장자리에서도 벽과 어긋나지 않는다
      const baseY = s.y || 0, topWorldY = baseY + (s.h || 0.5);
      const vyMid = (baseY + topWorldY) * 0.5 - EH;
      let zMid = depth * cp + vyMid * sp; if (zMid < 0.1) zMid = 0.1;
      const scr = W * 0.5 + F * (s.dist * Math.sin(rel) * C) / zMid;
      let zT = depth * cp + (topWorldY - EH) * sp; if (zT < 0.06) zT = 0.06;
      let zB = depth * cp + (baseY - EH) * sp; if (zB < 0.06) zB = 0.06;
      const topY = Math.max(-4 * H, halfH - F * (((topWorldY - EH) * cp - depth * sp) / zT));
      const botY = Math.min(5 * H, halfH - F * (((baseY - EH) * cp - depth * sp) / zB));
      const sh2 = Math.max(1, botY - topY);
      const colAt = U.clamp(Math.floor((scr / W) * cols), 0, cols - 1);
      const vis = zbuf[colAt] == null ? 1 : (depth <= zbuf[colAt] + 0.22 ? 1 : 0);
      if (!vis) continue;
      const fogA = U.clamp(1 - Math.exp(-depth * (p.fogD * 12)), 0, 0.9);
      if (s.kind === 'item') drawItemSprite(ctx, scr, (topY + botY) * 0.5, sh2, s, t, fogA);
      else if (s.kind === 'enemy') drawEnemySprite(ctx, scr, topY, sh2, s, t, fogA, depth);
      else if (s.kind === 'ally') {
        if (depth < 0.85) continue;   // 카메라 코앞 동료는 화면을 가리지 않게 잠시 숨김
        if (depth < 2.3) { ctx.save(); ctx.globalAlpha = Math.max(0.32, (depth - 0.85) / 1.45); drawAllySprite(ctx, scr, topY, sh2, s, t, fogA); ctx.restore(); }
        else drawAllySprite(ctx, scr, topY, sh2, s, t, fogA);
      }
      else if (propDrawn++ < 46) drawPropSprite(ctx, scr, topY, sh2, s, t, fogA);
    }
    // ── v2 이상현상 마커 (뒤틀린 칠판 · 그림자 · 눈 · 천장 사물 · 은반지) ──
    if (WG.HX && WG.HX.draw2d) { try { WG.HX.draw2d(ctx, W, H, t); } catch (e) { console.warn('hx2d', e); } }
    // ── 잔상 (시네온나 돌진/시선) ──
    if (G.enemies) {
      for (let i = 0; i < G.enemies.length; i++) {
        const e = G.enemies[i];
        if (e.type !== 'cinaonna' || e.dead) continue;
        if (e.state !== 'dash' && e.state !== 'gaze') continue;
        for (let g2 = 1; g2 <= 2; g2++) {
          const bx = e.x - Math.sin(e.dir || 0) * g2 * 0.55, bz = e.z + Math.cos(e.dir || 0) * g2 * 0.55;
          const pr = project(bx, bz, 0, camX, camZ, camA, F, cp, sp);
          if (!pr || pr.depth < 0.3) continue;
          const hh = (2.9 * F) / pr.depth;
          ctx.save();
          ctx.globalCompositeOperation = 'lighter';
          ctx.globalAlpha = 0.2 / g2;
          ctx.fillStyle = '#c040ff';
          ctx.beginPath(); ctx.ellipse(pr.sx, pr.sy - hh * 0.5, hh * 0.2, hh * 0.1, 0, 0, 7); ctx.fill();
          ctx.beginPath(); ctx.ellipse(pr.sx, pr.sy - hh * 0.9, hh * 0.09, hh * 0.06, 0, 0, 7); ctx.fill();
          ctx.beginPath(); ctx.moveTo(pr.sx - hh * 0.3, pr.sy); ctx.lineTo(pr.sx + hh * 0.3, pr.sy); ctx.lineTo(pr.sx + hh * 0.12, pr.sy - hh * 0.5); ctx.lineTo(pr.sx - hh * 0.12, pr.sy - hh * 0.5); ctx.closePath(); ctx.fill();
          ctx.restore();
        }
      }
    }
    // ── 수달귀 잠수 거품 ──
    if (G.ch === 6 && G.boss6 && !G.boss6.dead && G.boss6.submerged) {
      const b = G.boss6;
      const pr = project(b.x, b.z, 0.28, camX, camZ, camA, F, cp, sp);
      if (pr) {
        ctx.save();
        ctx.globalCompositeOperation = 'lighter';
        for (let i = 0; i < 9; i++) {
          const ph = (t * 0.8 + i * 0.37) % 1;
          const rr = (1 - ph) * (pr.depth * 0.09 + 6);
          ctx.strokeStyle = 'rgba(150,240,255,' + (0.5 * (1 - ph)) + ')';
          ctx.lineWidth = 1.6;
          ctx.beginPath(); ctx.ellipse(pr.sx, pr.sy, rr * 1.6, rr * 0.45, 0, 0, 7); ctx.stroke();
        }
        for (let i = 0; i < 12; i++) {
          const ph = (t * 1.3 + i * 0.29) % 1;
          const bx2 = pr.sx + Math.sin(t * 1.7 + i * 2) * 18 * (pr.depth / 10 + 0.4);
          const by2 = pr.sy - ph * (70 / pr.depth + 30);
          ctx.fillStyle = 'rgba(190,250,255,' + (0.5 * (1 - ph)) + ')';
          ctx.beginPath(); ctx.arc(bx2, by2, 1.6 + (i % 3), 0, 7); ctx.fill();
        }
        ctx.restore();
      }
    }
    // ── 경고 범위 (보스 패턴 텔레그래프) — 바닥에 투사 ──
    if (G.warn && G.warn.t > 0) {
      const w = G.warn;
      const pr = project(w.x, w.z, 0.02, camX, camZ, camA, F, cp, sp);
      if (pr) {
        const rr = ((w.r || 1.2) * C * F) / pr.depth;
        const col = w.color || 0xff3030;
        const rgb = ((col >> 16) & 255) + ',' + ((col >> 8) & 255) + ',' + (col & 255);
        ctx.save();
        ctx.globalCompositeOperation = 'lighter';
        ctx.strokeStyle = 'rgba(' + rgb + ',' + (0.3 + 0.28 * Math.abs(Math.sin(t * 10))) + ')';
        ctx.lineWidth = Math.max(2, rr * 0.035);
        ctx.beginPath(); ctx.ellipse(pr.sx, pr.sy, rr, rr * 0.34, 0, 0, 7); ctx.stroke();
        const g3 = ctx.createRadialGradient(pr.sx, pr.sy, rr * 0.1, pr.sx, pr.sy, rr);
        g3.addColorStop(0, 'rgba(' + rgb + ',0.12)'); g3.addColorStop(1, 'rgba(' + rgb + ',0)');
        ctx.fillStyle = g3; ctx.beginPath(); ctx.ellipse(pr.sx, pr.sy, rr, rr * 0.34, 0, 0, 7); ctx.fill();
        ctx.restore();
      }
    }
    // ── 부적 명중: 붉은 한자 인장 폭발 ──
    if (G.sealFx && G.sealFx.length) {
      for (let i = 0; i < G.sealFx.length; i++) {
        const f = G.sealFx[i];
        const k = Math.max(0, 1 - f.t / 0.5);
        if (k <= 0) continue;
        const pr = project(f.x, f.z, f.y || 1.2, camX, camZ, camA, F, cp, sp);
        if (!pr) continue;
        const size = (0.9 * F) / pr.depth * (0.7 + (1 - k) * 1.6);
        ctx.save();
        ctx.globalCompositeOperation = 'lighter';
        ctx.globalAlpha = k;
        ctx.fillStyle = '#e0202a';
        ctx.strokeStyle = '#ff5a50';
        ctx.lineWidth = Math.max(1.5, size * 0.05);
        ctx.strokeRect(pr.sx - size / 2, pr.sy - size / 2, size, size);
        ctx.strokeRect(pr.sx - size * 0.38, pr.sy - size * 0.38, size * 0.76, size * 0.76);
        ctx.font = '900 ' + Math.round(size * 0.55) + 'px "Noto Serif CJK KR", serif';
        ctx.textAlign = 'center'; ctx.textBaseline = 'middle';
        ctx.fillText('封', pr.sx, pr.sy + size * 0.02);
        ctx.restore();
      }
    }

    // ── 손전등 마스크: 원뿔 밖은 어둡게, 빛은 따뜻하게 ──
    if (flashOn) {
      const cx0 = W * 0.5, cy0 = horizon + H * 0.05;
      const mg = ctx.createRadialGradient(cx0, cy0, H * 0.05, cx0, cy0, H * 0.9);
      mg.addColorStop(0, 'rgba(0,0,0,0)');
      mg.addColorStop(0.4, 'rgba(0,0,0,0.14)');
      mg.addColorStop(0.72, 'rgba(0,0,0,0.58)');
      mg.addColorStop(1, 'rgba(0,0,0,0.9)');
      ctx.fillStyle = mg; ctx.fillRect(0, 0, W, H);
      const wg2 = ctx.createRadialGradient(cx0, cy0, 2, cx0, cy0, H * 0.34);
      wg2.addColorStop(0, 'rgba(255,236,200,' + (0.09 * flick).toFixed(3) + ')');
      wg2.addColorStop(1, 'rgba(255,236,200,0)');
      ctx.save(); ctx.globalCompositeOperation = 'lighter';
      ctx.fillStyle = wg2; ctx.fillRect(0, 0, W, H); ctx.restore();
    }

    // ── 손전등 빛무리 / 비네트 / 그레인 ──
    if (flashOn) {
      const lg = ctx.createRadialGradient(W * 0.5, H * 0.5, H * 0.06, W * 0.5, H * 0.5, H * 0.82);
      lg.addColorStop(0, 'rgba(255,240,205,' + (0.1 * flick) + ')'); lg.addColorStop(0.45, 'rgba(255,235,190,' + 0.03 * flick + ')'); lg.addColorStop(1, 'rgba(0,0,0,0)');
      ctx.fillStyle = lg; ctx.fillRect(0, 0, W, H);
    }
    const vg = ctx.createRadialGradient(W / 2, H / 2, Math.min(W, H) * 0.24, W / 2, H / 2, Math.max(W, H) * 0.72);
    vg.addColorStop(0, 'rgba(0,0,0,0)'); vg.addColorStop(0.62, 'rgba(0,0,0,0.16)'); vg.addColorStop(1, 'rgba(0,0,0,0.66)');
    ctx.fillStyle = vg; ctx.fillRect(0, 0, W, H);
    if (grainCtx) {
      ctx.globalAlpha = 0.05;
      const gx = (t * 61) % 96, gy = (t * 37) % 96;
      for (let xx = -96; xx < W; xx += 96) for (let yy = -96; yy < H; yy += 96) ctx.drawImage(noiseCanvas, xx + gx, yy + gy);
      ctx.globalAlpha = 1;
    }
    // 피격/위험 붉은 비네트
    if (G.fx && G.fx.danger > 0.02) {
      const dg = ctx.createRadialGradient(W / 2, H / 2, Math.min(W, H) * 0.28, W / 2, H / 2, Math.max(W, H) * 0.7);
      dg.addColorStop(0, 'rgba(255,20,40,0)'); dg.addColorStop(1, 'rgba(255,20,40,' + Math.min(0.52, G.fx.danger * 0.8) + ')');
      ctx.fillStyle = dg; ctx.fillRect(0, 0, W, H);
    }
    // 먹물/핏빛이 스미는 가장자리
    const ink = Math.min(0.9, (G.ink || 0) + (G.fx && G.fx.danger ? G.fx.danger * 0.2 : 0));
    if (ink > 0.02) {
      const ig = ctx.createRadialGradient(W / 2, H / 2, Math.min(W, H) * 0.3, W / 2, H / 2, Math.max(W, H) * 0.75);
      ig.addColorStop(0, 'rgba(60,4,12,0)'); ig.addColorStop(0.7, 'rgba(60,4,12,' + (ink * 0.32) + ')'); ig.addColorStop(1, 'rgba(20,0,4,' + (ink * 0.8) + ')');
      ctx.fillStyle = ig; ctx.fillRect(0, 0, W, H);
    }
    // 시선 고정 경고 (보라빛)
    if (G.gaze > 0.02) {
      const gg = ctx.createRadialGradient(W / 2, H / 2, Math.min(W, H) * 0.3, W / 2, H / 2, Math.max(W, H) * 0.72);
      gg.addColorStop(0, 'rgba(180,60,220,0)'); gg.addColorStop(1, 'rgba(180,60,220,' + Math.min(0.5, G.gaze * 0.45) + ')');
      ctx.fillStyle = gg; ctx.fillRect(0, 0, W, H);
    }
    // ── 심박 비네팅: 공포·위험·먹물 수치에 맞춰 가장자리가 고동친다 ──
    const fearLv = Math.min(1, Math.max(G.fear || 0, (G.fx && G.fx.danger) || 0, G.ink || 0));
    if (fearLv > 0.04) {
      const beat = 0.5 + 0.5 * Math.sin(t * (4.2 + fearLv * 5.5));
      const pulse = Math.pow(beat, 2.2);
      const ha = Math.min(0.62, (0.16 + 0.34 * fearLv) * (0.55 + 0.45 * pulse));
      const hr = Math.min(W, H) * (0.34 - 0.05 * pulse);
      const hg = ctx.createRadialGradient(W / 2, H / 2, hr, W / 2, H / 2, Math.max(W, H) * 0.74);
      hg.addColorStop(0, 'rgba(120,0,12,0)');
      hg.addColorStop(0.62, 'rgba(120,6,16,' + (ha * 0.42).toFixed(3) + ')');
      hg.addColorStop(1, 'rgba(36,0,4,' + ha.toFixed(3) + ')');
      ctx.fillStyle = hg; ctx.fillRect(0, 0, W, H);
    }
    // ── 공포 안개 띠: 시야를 천천히 가로지르는 흐르는 안개 (2D 폴백 깊이감) ──
    if (play) {
      ctx.save();
      ctx.globalCompositeOperation = 'screen';
      for (let fi = 0; fi < 3; fi++) {
        const fx2 = ((t * (6 + fi * 3.5) + fi * W * 0.37) % (W + 260)) - 130;
        const fy2 = horizon + H * (0.2 + fi * 0.17) + Math.sin(t * 0.35 + fi) * H * 0.04;
        const alpha = Math.max(0, 0.04 + 0.018 * Math.sin(t * 0.5 + fi * 1.7) + fearLv * 0.028);
        const fg2 = ctx.createRadialGradient(fx2, fy2, 8, fx2, fy2, W * (0.42 + fi * 0.08));
        fg2.addColorStop(0, 'rgba(190,200,220,' + alpha.toFixed(3) + ')');
        fg2.addColorStop(1, 'rgba(190,200,220,0)');
        ctx.fillStyle = fg2;
        ctx.beginPath(); ctx.ellipse(fx2, fy2, W * 0.5, H * 0.2, 0, 0, 7); ctx.fill();
      }
      ctx.restore();
    }
  };

  // ── 스프라이트 드로잉 (실루엣 + 명암 + 디테일) ──
  function fogOverlay(ctx, fogA, p, x, y, w, h) {
    if (fogA <= 0.03) return;
    const cx2 = x, cy2 = y + h * 0.5, rr = Math.max(w, h) * 1.15;
    const g = ctx.createRadialGradient(cx2, cy2, rr * 0.15, cx2, cy2, rr);
    const c = p.fog;
    g.addColorStop(0, 'rgba(' + ((c >> 16) & 255) + ',' + ((c >> 8) & 255) + ',' + (c & 255) + ',' + (fogA * 0.85) + ')');
    g.addColorStop(1, 'rgba(' + ((c >> 16) & 255) + ',' + ((c >> 8) & 255) + ',' + (c & 255) + ',0)');
    ctx.fillStyle = g;
    ctx.beginPath(); ctx.arc(cx2, cy2, rr, 0, 7); ctx.fill();
  }

  function drawItemSprite(ctx, x, y, s, sp, t, fogA) {
    const p = pal();
    const r = Math.max(3, s * 0.22);
    const float = Math.sin(t * 2.4 + sp.x) * s * 0.12;
    ctx.save();
    const grd = ctx.createRadialGradient(x, y + float, 1, x, y + float, r * 2.6);
    const cc = sp.color || 0xffd870;
    grd.addColorStop(0, 'rgba(' + ((cc >> 16) & 255) + ',' + ((cc >> 8) & 255) + ',' + (cc & 255) + ',0.55)');
    grd.addColorStop(1, 'rgba(0,0,0,0)');
    ctx.fillStyle = grd; ctx.beginPath(); ctx.arc(x, y + float, r * 2.6, 0, 7); ctx.fill();
    ctx.translate(x, y + float);
    ctx.rotate(Math.sin(t * 1.3 + sp.z) * 0.12);
    if (sp.ref && sp.ref.type === 'battery') {
      // 예비 배터리 (손전등 충전)
      ctx.fillStyle = '#243238'; ctx.strokeStyle = '#b8f08a'; ctx.lineWidth = Math.max(1.2, r * 0.12);
      ctx.fillRect(-r * 0.42, -r * 0.9, r * 0.84, r * 1.8);
      ctx.strokeRect(-r * 0.42, -r * 0.9, r * 0.84, r * 1.8);
      ctx.fillStyle = '#b8f08a'; ctx.fillRect(-r * 0.16, -r * 1.12, r * 0.32, r * 0.24);
      ctx.fillStyle = '#b8f08a'; ctx.fillRect(-r * 0.26, -r * 0.1, r * 0.52, r * 0.22);
    } else if (sp.ref && sp.ref.type === 'key') {
      ctx.strokeStyle = '#ffe07a'; ctx.lineWidth = Math.max(1.5, r * 0.22); ctx.lineCap = 'round';
      ctx.beginPath(); ctx.arc(-r * 0.4, 0, r * 0.5, 0, 7); ctx.stroke();
      ctx.beginPath(); ctx.moveTo(0, 0); ctx.lineTo(r * 0.9, 0); ctx.stroke();
      ctx.beginPath(); ctx.moveTo(r * 0.62, 0); ctx.lineTo(r * 0.62, r * 0.4); ctx.moveTo(r * 0.82, 0); ctx.lineTo(r * 0.82, r * 0.34); ctx.stroke();
    } else {
      // 쪽지/부적
      const w2 = r * 0.85, h2 = r * 1.4;
      ctx.fillStyle = sp.ref && sp.ref.type === 'talisman' ? '#e8d9a0' : '#ded6be';
      ctx.fillRect(-w2 / 2, -h2 / 2, w2, h2);
      ctx.strokeStyle = sp.ref && sp.ref.type === 'talisman' ? '#a81a24' : '#3a3540';
      ctx.lineWidth = Math.max(1, r * 0.09);
      ctx.strokeRect(-w2 / 2 + 1, -h2 / 2 + 1, w2 - 2, h2 - 2);
      for (let i = 0; i < 3; i++) {
        ctx.beginPath(); ctx.moveTo(-w2 * 0.3, -h2 * 0.28 + i * h2 * 0.26); ctx.lineTo(w2 * 0.3, -h2 * 0.28 + i * h2 * 0.26); ctx.stroke();
      }
      if (sp.ref && sp.ref.type === 'talisman') { ctx.beginPath(); ctx.arc(0, h2 * 0.05, w2 * 0.2, 0, 7); ctx.stroke(); }
    }
    ctx.restore();
    fogOverlay(ctx, fogA, p, x, y, s, s);
  }

  function drawAllySprite(ctx, x, topY, h, sp, t, fogA) {
    const p = pal();
    const a = sp.ref;
    const moving = a.moving;
    const ph = moving ? t * 9 : t * 1.4;
    const bodyW = h * 0.24;
    ctx.save();
    ctx.translate(x, topY + h);
    // 그림자
    ctx.fillStyle = 'rgba(0,0,0,0.4)'; ctx.beginPath(); ctx.ellipse(0, 0, bodyW * 0.8, bodyW * 0.25, 0, 0, 7); ctx.fill();
    // 다리
    const legK = Math.sin(ph) * (moving ? 0.5 : 0.05);
    ctx.strokeStyle = '#20242e'; ctx.lineWidth = h * 0.1; ctx.lineCap = 'round';
    ctx.beginPath(); ctx.moveTo(-bodyW * 0.2, -h * 0.45); ctx.lineTo(-bodyW * 0.2 + legK * h * 0.16, 0); ctx.stroke();
    ctx.beginPath(); ctx.moveTo(bodyW * 0.2, -h * 0.45); ctx.lineTo(bodyW * 0.2 - legK * h * 0.16, 0); ctx.stroke();
    // 몸통 (색 있는 옷)
    const cols = [0x3a6ea8, 0x7a4aa8, 0x2e8a6a, 0xa86a2e, 0xa83a5a, 0x3a8a9a, 0x6a6aa8, 0x8a7a3a];
    const cc = cols[(a.idx || 0) % cols.length];
    const bg = ctx.createLinearGradient(-bodyW, -h * 0.8, bodyW, -h * 0.4);
    bg.addColorStop(0, sh(cc, 1.3)); bg.addColorStop(1, sh(cc, 0.6));
    ctx.fillStyle = bg;
    ctx.beginPath(); ctx.moveTo(-bodyW * 0.6, -h * 0.78); ctx.lineTo(bodyW * 0.6, -h * 0.78); ctx.lineTo(bodyW * 0.45, -h * 0.4); ctx.lineTo(-bodyW * 0.45, -h * 0.4); ctx.closePath(); ctx.fill();
    // 팔
    ctx.strokeStyle = sh(cc, 0.9); ctx.lineWidth = h * 0.07;
    const armK = -Math.sin(ph) * (moving ? 0.5 : 0.05);
    ctx.beginPath(); ctx.moveTo(-bodyW * 0.55, -h * 0.74); ctx.lineTo(-bodyW * 0.7 - armK * h * 0.1, -h * 0.5); ctx.stroke();
    ctx.beginPath(); ctx.moveTo(bodyW * 0.55, -h * 0.74); ctx.lineTo(bodyW * 0.7 + armK * h * 0.1, -h * 0.5); ctx.stroke();
    // 머리
    ctx.fillStyle = '#c89a78';
    ctx.beginPath(); ctx.arc(0, -h * 0.87, h * 0.09, 0, 7); ctx.fill();
    ctx.fillStyle = '#1a1410';
    ctx.beginPath(); ctx.arc(0, -h * 0.9, h * 0.095, Math.PI * 1.05, Math.PI * 1.95); ctx.fill();
    // 손전등 빛무리 (동료가 앞을 비추며 수색한다)
    if (a.flashOn !== false) {
      ctx.globalCompositeOperation = 'lighter';
      const fl = 0.7 + 0.3 * Math.sin(t * 6 + (a.slot || 0));
      const gr = ctx.createRadialGradient(0, -h * 0.55, h * 0.03, 0, -h * 0.55, h * (a.fleeing ? 1.0 : 0.85));
      const warm = a.fleeing ? '255,150,120' : '255,232,180';
      gr.addColorStop(0, 'rgba(' + warm + ',' + (0.30 * fl).toFixed(3) + ')');
      gr.addColorStop(0.45, 'rgba(' + warm + ',' + (0.10 * fl).toFixed(3) + ')');
      gr.addColorStop(1, 'rgba(' + warm + ',0)');
      ctx.fillStyle = gr;
      ctx.beginPath(); ctx.ellipse(0, -h * 0.55, h * 0.62, h * 0.92, 0, 0, 7); ctx.fill();
    }
    ctx.restore();
    fogOverlay(ctx, fogA, p, x, topY, h * 0.3, h);
  }

  function drawEnemySprite(ctx, x, topY, h, sp, t, fogA, depth) {
    const p = pal();
    const e = sp.ref;
    ctx.save();
    if (e.type === 'hand') {
      // 다층 실루엣 손 (손바닥 + 5손가락 + 팔 + 눈)
      const w = h * 0.95;
      const cx = x, cy = topY + h * 0.45;
      // 팔
      ctx.strokeStyle = '#2a3a2e'; ctx.lineWidth = h * 0.22; ctx.lineCap = 'round';
      ctx.beginPath(); ctx.moveTo(cx, cy - h * 0.1); ctx.quadraticCurveTo(cx + h * 0.5, cy - h * 0.5, cx + h * 0.9, cy - h * 0.95); ctx.stroke();
      ctx.strokeStyle = '#3e5244'; ctx.lineWidth = h * 0.09;
      ctx.beginPath(); ctx.moveTo(cx, cy - h * 0.1); ctx.quadraticCurveTo(cx + h * 0.5, cy - h * 0.5, cx + h * 0.9, cy - h * 0.95); ctx.stroke();
      // 손바닥 그라데이션
      const pg = ctx.createRadialGradient(cx - w * 0.15, cy - h * 0.12, h * 0.05, cx, cy, w * 0.62);
      pg.addColorStop(0, '#b4bca8'); pg.addColorStop(0.5, '#8a988a'); pg.addColorStop(1, '#3e4c40');
      ctx.fillStyle = pg;
      ctx.beginPath(); ctx.ellipse(cx, cy, w * 0.46, h * 0.26, 0, 0, 7); ctx.fill();
      // 손가락 (관절 3마디)
      const wig = Math.sin(t * 3.4) * 0.16;
      for (let i = 0; i < 4; i++) {
        const fx = cx - w * 0.34 + i * w * 0.225;
        const k = 1 + Math.sin(t * 3 + i * 0.8) * 0.14;
        ctx.strokeStyle = i % 2 ? '#9eaa9a' : '#84927f'; ctx.lineWidth = h * 0.075; ctx.lineCap = 'round';
        ctx.beginPath(); ctx.moveTo(fx, cy - h * 0.16);
        ctx.lineTo(fx + wig * 2, cy - h * 0.34 * k); ctx.lineTo(fx - wig * 3, cy - h * 0.5 * k); ctx.stroke();
        // 손톱
        ctx.strokeStyle = '#1e1e1a'; ctx.lineWidth = h * 0.03;
        ctx.beginPath(); ctx.moveTo(fx - wig * 3, cy - h * 0.47 * k); ctx.lineTo(fx - wig * 3, cy - h * 0.52 * k); ctx.stroke();
      }
      // 엄지
      ctx.strokeStyle = '#9eaa9a'; ctx.lineWidth = h * 0.085;
      ctx.beginPath(); ctx.moveTo(cx + w * 0.36, cy); ctx.lineTo(cx + w * 0.56, cy - h * 0.1); ctx.lineTo(cx + w * 0.62, cy - h * 0.26); ctx.stroke();
      // 손등의 눈
      ctx.fillStyle = '#2a060a';
      ctx.beginPath(); ctx.ellipse(cx + w * 0.02, cy - h * 0.05, w * 0.16, h * 0.075, 0, 0, 7); ctx.fill();
      const eg = ctx.createRadialGradient(cx + w * 0.02, cy - h * 0.05, 1, cx + w * 0.02, cy - h * 0.05, w * 0.18);
      eg.addColorStop(0, 'rgba(255,40,50,0.95)'); eg.addColorStop(0.5, 'rgba(255,20,40,0.4)'); eg.addColorStop(1, 'rgba(255,0,30,0)');
      ctx.fillStyle = eg; ctx.beginPath(); ctx.arc(cx + w * 0.02, cy - h * 0.05, w * 0.18, 0, 7); ctx.fill();
      ctx.fillStyle = '#ff2230'; ctx.beginPath(); ctx.ellipse(cx + w * 0.02, cy - h * 0.05, w * 0.06, h * 0.035, 0, 0, 7); ctx.fill();
      ctx.fillStyle = '#110404'; ctx.beginPath(); ctx.ellipse(cx + w * 0.02, cy - h * 0.05, w * 0.022, h * 0.028, 0, 0, 7); ctx.fill();
      // 입
      ctx.strokeStyle = '#2a060a'; ctx.lineWidth = h * 0.045;
      ctx.beginPath(); ctx.moveTo(cx - w * 0.16, cy + h * 0.14); for (let i = 0; i < 6; i++) ctx.lineTo(cx - w * 0.16 + i * w * 0.055, cy + h * 0.14 + (i % 2 ? h * 0.035 : 0)); ctx.stroke();
    } else if (e.type === 'cinaonna') {
      const cx = x, cy = topY + h * 0.5;
      const w = h * 0.4;
      // 드레스
      const dg = ctx.createLinearGradient(0, topY + h * 0.3, 0, topY + h);
      dg.addColorStop(0, '#3a1c5a'); dg.addColorStop(1, '#12061e');
      ctx.fillStyle = dg;
      ctx.beginPath();
      ctx.moveTo(cx - w * 0.3, topY + h * 0.32); ctx.lineTo(cx + w * 0.3, topY + h * 0.32);
      ctx.quadraticCurveTo(cx + w * 0.75, topY + h * 0.9, cx + w * 0.9, topY + h);
      ctx.lineTo(cx - w * 0.9, topY + h);
      ctx.quadraticCurveTo(cx - w * 0.75, topY + h * 0.9, cx - w * 0.3, topY + h * 0.32);
      ctx.closePath(); ctx.fill();
      // 몸통/목
      ctx.fillStyle = '#8f9fc8'; ctx.fillRect(cx - w * 0.13, topY + h * 0.2, w * 0.26, h * 0.14);
      // 머리
      ctx.fillStyle = '#aebfe4';
      ctx.beginPath(); ctx.ellipse(cx, topY + h * 0.13, w * 0.2, h * 0.075, 0, 0, 7); ctx.fill();
      // 눈 (붉은 발광)
      [-1, 1].forEach(function (sd) {
        const ex = cx + sd * w * 0.075, ey = topY + h * 0.12;
        const eg = ctx.createRadialGradient(ex, ey, 1, ex, ey, w * 0.16);
        eg.addColorStop(0, 'rgba(255,30,50,0.95)'); eg.addColorStop(1, 'rgba(255,20,40,0)');
        ctx.fillStyle = eg; ctx.beginPath(); ctx.arc(ex, ey, w * 0.16, 0, 7); ctx.fill();
        ctx.fillStyle = '#ff1830'; ctx.beginPath(); ctx.ellipse(ex, ey, w * 0.035, h * 0.022, 0, 0, 7); ctx.fill();
      });
      // 긴 머리카락 (여러 가닥)
      for (let i = 0; i < 12; i++) {
        const sx0 = cx - w * 0.26 + i * w * 0.047;
        const sway = Math.sin(t * 1.9 + i * 0.6) * w * 0.08;
        ctx.strokeStyle = i % 3 === 0 ? '#1a1228' : '#0e0a1c';
        ctx.lineWidth = w * 0.03;
        ctx.beginPath(); ctx.moveTo(sx0, topY + h * 0.06);
        ctx.quadraticCurveTo(sx0 + sway, topY + h * 0.34, sx0 + sway * 1.7, topY + h * 0.56 + (i % 4) * h * 0.03);
        ctx.stroke();
      }
      // 뻗은 팔 + 손가락
      ctx.strokeStyle = '#aebfe4'; ctx.lineWidth = w * 0.05; ctx.lineCap = 'round';
      [-1, 1].forEach(function (sd) {
        ctx.beginPath(); ctx.moveTo(cx + sd * w * 0.16, topY + h * 0.24);
        ctx.quadraticCurveTo(cx + sd * w * 0.5, topY + h * 0.3, cx + sd * w * 0.42, topY + h * 0.42); ctx.stroke();
        for (let f = 0; f < 3; f++) {
          ctx.beginPath(); ctx.moveTo(cx + sd * w * 0.42, topY + h * 0.42);
          ctx.lineTo(cx + sd * w * (0.44 + f * 0.04), topY + h * (0.47 + f * 0.02)); ctx.stroke();
        }
      });
      // 오라
      const ag = ctx.createRadialGradient(cx, cy, h * 0.1, cx, cy, h * 0.55);
      ag.addColorStop(0, 'rgba(140,60,255,0.2)'); ag.addColorStop(1, 'rgba(140,60,255,0)');
      ctx.globalCompositeOperation = 'lighter'; ctx.fillStyle = ag; ctx.fillRect(cx - h, topY, h * 2, h); ctx.globalCompositeOperation = 'source-over';
    } else if (e.type === 'otter') {
      const cx = x, cy = topY + h * 0.62;
      const w = h * 0.72;
      // 물보라 오라
      const ag = ctx.createRadialGradient(cx, cy, h * 0.1, cx, cy, h * 0.62);
      ag.addColorStop(0, 'rgba(42,150,208,0.28)'); ag.addColorStop(1, 'rgba(42,150,208,0)');
      ctx.globalCompositeOperation = 'lighter'; ctx.fillStyle = ag; ctx.beginPath(); ctx.arc(cx, cy, h * 0.62, 0, 7); ctx.fill(); ctx.globalCompositeOperation = 'source-over';
      // 꼬리 (물결)
      ctx.strokeStyle = '#1a2b30'; ctx.lineWidth = h * 0.16; ctx.lineCap = 'round';
      ctx.beginPath(); ctx.moveTo(cx - w * 0.4, cy + h * 0.06);
      for (let i = 1; i <= 8; i++) {
        const tt = i / 8;
        ctx.lineTo(cx - w * 0.4 - tt * w * 0.75, cy + h * 0.06 + Math.sin(t * 2.1 - i * 0.5) * h * 0.12 * tt + tt * h * 0.06);
      }
      ctx.stroke();
      // 몸통 (타원 다층)
      const bg = ctx.createLinearGradient(0, topY, 0, topY + h);
      bg.addColorStop(0, '#2c4248'); bg.addColorStop(0.55, '#1a2b30'); bg.addColorStop(1, '#0e181c');
      ctx.fillStyle = bg;
      ctx.beginPath(); ctx.ellipse(cx, cy, w * 0.62, h * 0.3, 0, 0, 7); ctx.fill();
      // 배
      ctx.fillStyle = 'rgba(120,160,168,0.5)';
      ctx.beginPath(); ctx.ellipse(cx, cy + h * 0.12, w * 0.42, h * 0.16, 0, 0, 7); ctx.fill();
      // 머리
      ctx.fillStyle = '#22363c';
      ctx.beginPath(); ctx.ellipse(cx + w * 0.2, cy - h * 0.2, w * 0.3, h * 0.2, 0, 0, 7); ctx.fill();
      // 주둥이
      ctx.fillStyle = '#3c545a';
      ctx.beginPath(); ctx.ellipse(cx + w * 0.42, cy - h * 0.16, w * 0.2, h * 0.12, 0, 0, 7); ctx.fill();
      ctx.fillStyle = '#0a0204'; ctx.beginPath(); ctx.ellipse(cx + w * 0.56, cy - h * 0.19, w * 0.05, h * 0.035, 0, 0, 7); ctx.fill();
      // 귀
      [-0.02, 0.34].forEach(function (k) {
        ctx.fillStyle = '#0e181c'; ctx.beginPath(); ctx.arc(cx + w * k, cy - h * 0.36, w * 0.06, 0, 7); ctx.fill();
      });
      // 붉은 눈
      [-0.04, 0.3].forEach(function (k) {
        const ex = cx + w * k, ey = cy - h * 0.24;
        const eg2 = ctx.createRadialGradient(ex, ey, 1, ex, ey, w * 0.14);
        eg2.addColorStop(0, 'rgba(255,30,50,0.9)'); eg2.addColorStop(1, 'rgba(255,10,30,0)');
        ctx.fillStyle = eg2; ctx.beginPath(); ctx.arc(ex, ey, w * 0.14, 0, 7); ctx.fill();
        ctx.fillStyle = '#ff2030'; ctx.beginPath(); ctx.ellipse(ex, ey, w * 0.028, h * 0.02, 0, 0, 7); ctx.fill();
      });
      // 이빨 (벌린 입)
      ctx.fillStyle = '#0a0204';
      ctx.beginPath(); ctx.ellipse(cx + w * 0.3, cy + h * 0.02, w * 0.16, h * 0.05 + (e.jaw || 0) * h * 0.05, 0, 0, 7); ctx.fill();
      ctx.fillStyle = '#e8e0cc';
      for (let i = 0; i < 5; i++) {
        ctx.beginPath(); ctx.moveTo(cx + w * 0.18 + i * w * 0.055, cy - h * 0.005);
        ctx.lineTo(cx + w * 0.195 + i * w * 0.055, cy + h * 0.035); ctx.lineTo(cx + w * 0.21 + i * w * 0.055, cy - h * 0.005); ctx.fill();
      }
      // 수염
      ctx.strokeStyle = 'rgba(207,216,212,0.6)'; ctx.lineWidth = Math.max(1, h * 0.006);
      for (let i = 0; i < 3; i++) { ctx.beginPath(); ctx.moveTo(cx + w * 0.52, cy - h * 0.16 + i * h * 0.02); ctx.lineTo(cx + w * 0.8, cy - h * 0.2 + i * h * 0.04); ctx.stroke(); }
    } else if (e.type === 'soul') {
      const cx = x, cy = topY + h * 0.5;
      const g = ctx.createLinearGradient(cx, topY, cx, topY + h);
      g.addColorStop(0, 'rgba(140,240,255,0.55)'); g.addColorStop(0.6, 'rgba(90,200,240,0.3)'); g.addColorStop(1, 'rgba(60,160,220,0)');
      ctx.fillStyle = g;
      ctx.beginPath();
      ctx.moveTo(cx, topY + h * 0.06);
      ctx.quadraticCurveTo(cx + h * 0.3, topY + h * 0.3, cx + h * 0.2, topY + h * 0.75);
      ctx.quadraticCurveTo(cx, topY + h * 0.95, cx - h * 0.2, topY + h * 0.75);
      ctx.quadraticCurveTo(cx - h * 0.3, topY + h * 0.3, cx, topY + h * 0.06);
      ctx.fill();
      // 후드 + 어두운 눈
      ctx.fillStyle = 'rgba(20,50,90,0.8)';
      ctx.beginPath(); ctx.ellipse(cx, topY + h * 0.22, h * 0.14, h * 0.16, 0, 0, 7); ctx.fill();
      ctx.fillStyle = '#04121f';
      [-1, 1].forEach(function (sd) { ctx.beginPath(); ctx.ellipse(cx + sd * h * 0.045, topY + h * 0.21, h * 0.022, h * 0.035, 0, 0, 7); ctx.fill(); });
      ctx.globalCompositeOperation = 'lighter';
      const eg3 = ctx.createRadialGradient(cx, cy, 1, cx, cy, h * 0.5);
      eg3.addColorStop(0, 'rgba(110,232,255,0.24)'); eg3.addColorStop(1, 'rgba(110,232,255,0)');
      ctx.fillStyle = eg3; ctx.beginPath(); ctx.arc(cx, cy, h * 0.5, 0, 7); ctx.fill();
      ctx.globalCompositeOperation = 'source-over';
    } else if (e.type === 'imp') {
      const cx = x, base = topY + h;
      const hop = Math.abs(Math.sin(t * 6 + (e.ph || 0))) * h * 0.16;
      ctx.translate(cx, base - hop);
      // 꼬리
      ctx.strokeStyle = '#2a0e12'; ctx.lineWidth = h * 0.03;
      ctx.beginPath(); ctx.moveTo(0, -h * 0.2); ctx.quadraticCurveTo(h * 0.22, -h * 0.35, h * 0.18, -h * 0.5); ctx.stroke();
      // 몸
      const bg2 = ctx.createRadialGradient(-h * 0.05, -h * 0.5, h * 0.02, 0, -h * 0.42, h * 0.26);
      bg2.addColorStop(0, '#5a2028'); bg2.addColorStop(1, '#1e080c');
      ctx.fillStyle = bg2; ctx.beginPath(); ctx.ellipse(0, -h * 0.42, h * 0.17, h * 0.22, 0, 0, 7); ctx.fill();
      // 머리
      ctx.fillStyle = '#3a1418'; ctx.beginPath(); ctx.ellipse(0, -h * 0.7, h * 0.14, h * 0.13, 0, 0, 7); ctx.fill();
      // 뿔
      ctx.fillStyle = '#1a1410';
      [-1, 1].forEach(function (sd) { ctx.beginPath(); ctx.moveTo(sd * h * 0.1, -h * 0.79); ctx.lineTo(sd * h * 0.16, -h * 0.94); ctx.lineTo(sd * h * 0.04, -h * 0.82); ctx.fill(); });
      // 눈
      [-1, 1].forEach(function (sd) {
        const eg4 = ctx.createRadialGradient(sd * h * 0.05, -h * 0.72, 1, sd * h * 0.05, -h * 0.72, h * 0.06);
        eg4.addColorStop(0, 'rgba(255,200,60,0.9)'); eg4.addColorStop(1, 'rgba(255,160,40,0)');
        ctx.fillStyle = eg4; ctx.beginPath(); ctx.arc(sd * h * 0.05, -h * 0.72, h * 0.06, 0, 7); ctx.fill();
        ctx.fillStyle = '#ffc23a'; ctx.beginPath(); ctx.arc(sd * h * 0.05, -h * 0.72, h * 0.018, 0, 7); ctx.fill();
      });
      // 발톱/손톱
      ctx.strokeStyle = '#d8d0c0'; ctx.lineWidth = Math.max(1, h * 0.015);
      [-1, 1].forEach(function (sd) {
        ctx.beginPath(); ctx.moveTo(sd * h * 0.14, -h * 0.5); ctx.lineTo(sd * h * 0.26, -h * 0.34); ctx.stroke();
        ctx.beginPath(); ctx.moveTo(0, -h * 0.2); ctx.lineTo(sd * h * 0.09, 0); ctx.stroke();
      });
    }
    ctx.restore();
    fogOverlay(ctx, fogA, p, x, topY, h * 0.5, h);
  }

  function drawPropSprite(ctx, x, topY, h, sp, t, fogA) {
    const p = pal();
    const o = sp.ref || {};
    const G = WG.G;
    const kind = o.ptype || o.type;
    const baseY = topY + h;
    const st = (G && o.id && G.propState) ? (G.propState(o.id) || {}) : {};
    const colHex = typeof sp.color === 'number' ? sp.color : 0x5ce8e0;
    const col = U.css(colHex, 1);
    ctx.save();
    // 접지 그림자
    ctx.fillStyle = 'rgba(0,0,0,0.35)';
    ctx.beginPath(); ctx.ellipse(x, baseY, h * 0.26, h * 0.06, 0, 0, 7); ctx.fill();

    if (kind === 'portal') {
      if (!(G && G.portalOpen)) { ctx.restore(); return; }
      const r = h * 0.4;
      ctx.globalCompositeOperation = 'lighter';
      const g = ctx.createRadialGradient(x, topY + h * 0.45, r * 0.1, x, topY + h * 0.45, r * 1.6);
      g.addColorStop(0, col); g.addColorStop(0.45, U.css(colHex, 0.45)); g.addColorStop(1, 'rgba(0,0,0,0)');
      ctx.fillStyle = g; ctx.beginPath(); ctx.arc(x, topY + h * 0.45, r * 1.6, 0, 7); ctx.fill();
      ctx.strokeStyle = col; ctx.lineWidth = Math.max(2, r * 0.09);
      ctx.beginPath(); ctx.arc(x, topY + h * 0.45, r, t * 0.6, t * 0.6 + Math.PI * 1.7); ctx.stroke();
      ctx.lineWidth = Math.max(1, r * 0.03);
      ctx.beginPath(); ctx.arc(x, topY + h * 0.45, r * 1.12, -t * 0.8, -t * 0.8 + Math.PI * 1.5); ctx.stroke();
      ctx.globalCompositeOperation = 'source-over';
    } else if (kind === 'altar') {
      const lit = st.lit || st.done;
      ctx.fillStyle = '#3e423c'; ctx.fillRect(x - h * 0.2, topY + h * 0.5, h * 0.4, h * 0.5);
      ctx.fillStyle = '#63675e'; ctx.fillRect(x - h * 0.27, topY + h * 0.42, h * 0.54, h * 0.09);
      // 촛불 4개
      for (let i = 0; i < 4; i++) {
        const cx2 = x + (i % 2 ? 1 : -1) * h * 0.19, cy2 = topY + h * 0.34 - Math.floor(i / 2) * h * 0.02;
        ctx.fillStyle = '#d8d0b8'; ctx.fillRect(cx2 - 1, cy2, 2, h * 0.07);
        ctx.fillStyle = '#ffc060'; ctx.beginPath(); ctx.ellipse(cx2, cy2 - 2 + Math.sin(t * 9 + i) * 1.2, 1.8, 3.6, 0, 0, 7); ctx.fill();
      }
      if (lit) {
        ctx.globalCompositeOperation = 'lighter';
        const g2 = ctx.createRadialGradient(x, topY + h * 0.28, 1, x, topY + h * 0.28, h * 0.42);
        g2.addColorStop(0, 'rgba(150,255,255,0.8)'); g2.addColorStop(1, 'rgba(90,220,255,0)');
        ctx.fillStyle = g2; ctx.beginPath(); ctx.arc(x, topY + h * 0.28, h * 0.42, 0, 7); ctx.fill();
        ctx.fillStyle = '#c8fbff'; ctx.beginPath(); ctx.ellipse(x, topY + h * 0.28 + Math.sin(t * 12) * 2, h * 0.05, h * 0.1, 0, 0, 7); ctx.fill();
        ctx.globalCompositeOperation = 'source-over';
      }
      ctx.strokeStyle = U.css(0x6af0e0, lit ? 0.6 : 0.16); ctx.lineWidth = 1.4;
      ctx.beginPath(); ctx.ellipse(x, baseY - 1, h * 0.52, h * 0.13, 0, 0, 7); ctx.stroke();
    } else if (kind === 'station' || kind === 'breaker') {
      const active = st.active || st.power || st.done;
      const isBreaker = o.variant === 'breaker' || kind === 'breaker';
      ctx.fillStyle = isBreaker ? '#3c4c52' : '#55595a';
      ctx.fillRect(x - h * 0.24, topY + h * 0.25, h * 0.48, h * 0.75);
      ctx.fillStyle = isBreaker ? '#51646c' : '#6c7070';
      ctx.fillRect(x - h * 0.2, topY + h * 0.3, h * 0.4, h * 0.6);
      for (let i = 0; i < 3; i++) {
        ctx.fillStyle = active ? '#5cffb0' : '#4a3a10';
        ctx.beginPath(); ctx.arc(x - h * 0.11 + i * h * 0.11, topY + h * 0.42, h * 0.025, 0, 7); ctx.fill();
      }
      if (isBreaker) {
        ctx.fillStyle = '#a83030';
        ctx.fillRect(x + h * 0.02, topY + h * 0.62, h * 0.03, h * 0.14);
      } else {
        ctx.fillStyle = '#ffb04a'; ctx.beginPath(); ctx.ellipse(x, topY + h * 0.34, h * 0.03, h * 0.06, 0, 0, 7); ctx.fill();
      }
      if (active) {
        ctx.globalCompositeOperation = 'lighter';
        const g2 = ctx.createRadialGradient(x, topY + h * 0.5, 1, x, topY + h * 0.5, h * 0.6);
        g2.addColorStop(0, U.css(0x5ce8e0, 0.32)); g2.addColorStop(1, 'rgba(0,0,0,0)');
        ctx.fillStyle = g2; ctx.beginPath(); ctx.arc(x, topY + h * 0.5, h * 0.6, 0, 7); ctx.fill();
        ctx.globalCompositeOperation = 'source-over';
      }
    } else if (kind === 'stele') {
      ctx.fillStyle = '#4a4e48';
      ctx.fillRect(x - h * 0.16, topY + h * 0.9, h * 0.32, h * 0.12);
      ctx.fillStyle = '#565a50';
      ctx.fillRect(x - h * 0.2, topY + h * 0.1, h * 0.4, h * 0.85);
      ctx.fillStyle = 'rgba(20,26,20,0.5)';
      ctx.fillRect(x - h * 0.17, topY + h * 0.14, h * 0.34, h * 0.78);
      // 세로 한자 각인
      ctx.fillStyle = 'rgba(190,40,40,0.85)';
      ctx.font = '700 ' + Math.round(h * 0.12) + 'px "Noto Serif CJK KR", serif';
      ctx.textAlign = 'center'; ctx.textBaseline = 'middle';
      '封印之記'.split('').forEach(function (ch, i) { ctx.fillText(ch, x, topY + h * 0.26 + i * h * 0.16); });
      if (st.inspected) {
        ctx.globalCompositeOperation = 'lighter';
        const g2 = ctx.createRadialGradient(x, topY + h * 0.4, 1, x, topY + h * 0.4, h * 0.5);
        g2.addColorStop(0, 'rgba(200,60,50,0.3)'); g2.addColorStop(1, 'rgba(200,60,50,0)');
        ctx.fillStyle = g2; ctx.fillRect(x - h * 0.5, topY, h, h);
        ctx.globalCompositeOperation = 'source-over';
      }
    } else if (kind === 'sealStone') {
      ctx.fillStyle = '#4a504a';
      ctx.beginPath(); ctx.ellipse(x, baseY - h * 0.06, h * 0.3, h * 0.1, 0, 0, 7); ctx.fill();
      ctx.fillStyle = '#5a605a';
      ctx.beginPath(); ctx.moveTo(x - h * 0.16, baseY); ctx.lineTo(x - h * 0.12, topY + h * 0.3); ctx.lineTo(x + h * 0.1, topY + h * 0.25); ctx.lineTo(x + h * 0.17, baseY); ctx.closePath(); ctx.fill();
      const done = st.checked;
      ctx.strokeStyle = U.css(done ? 0x5ce8ff : 0xff3a4a, 0.9); ctx.lineWidth = 1.8;
      ctx.beginPath(); ctx.moveTo(x, topY + h * 0.4); ctx.lineTo(x, topY + h * 0.8); ctx.moveTo(x - h * 0.08, topY + h * 0.55); ctx.lineTo(x + h * 0.08, topY + h * 0.55); ctx.stroke();
      ctx.globalCompositeOperation = 'lighter';
      const g2 = ctx.createRadialGradient(x, topY + h * 0.55, 1, x, topY + h * 0.55, h * 0.34);
      g2.addColorStop(0, U.css(done ? 0x5ce8ff : 0xff3a4a, 0.3)); g2.addColorStop(1, 'rgba(0,0,0,0)');
      ctx.fillStyle = g2; ctx.beginPath(); ctx.arc(x, topY + h * 0.55, h * 0.34, 0, 7); ctx.fill();
      ctx.globalCompositeOperation = 'source-over';
    } else if (kind === 'shoeCabinet') {
      ctx.fillStyle = '#4e5e64';
      ctx.fillRect(x - h * 0.28, topY + h * 0.05, h * 0.56, h * 0.95);
      ctx.fillStyle = '#232c30';
      for (let r2 = 0; r2 < 5; r2++) for (let c2 = 0; c2 < 3; c2++) {
        ctx.fillRect(x - h * 0.25 + c2 * h * 0.17, topY + h * 0.1 + r2 * h * 0.17, h * 0.15, h * 0.145);
      }
      ctx.fillStyle = 'rgba(232,228,214,0.75)';
      for (let r2 = 0; r2 < 5; r2++) for (let c2 = 0; c2 < 3; c2++) {
        if ((r2 * 3 + c2) % 3 === 0) ctx.fillRect(x - h * 0.23 + c2 * h * 0.17, topY + h * 0.18 + r2 * h * 0.17, h * 0.1, h * 0.03);
      }
    } else if (kind === 'bulletin') {
      ctx.fillStyle = '#3a2c1c';
      ctx.fillRect(x - h * 0.62, topY + h * 0.30, h * 1.24, h * 0.4);
      ctx.fillStyle = '#6b5433';
      ctx.fillRect(x - h * 0.58, topY + h * 0.33, h * 1.16, h * 0.34);
      for (let i = 0; i < 5; i++) {
        ctx.fillStyle = i % 3 === 0 ? '#e8e2cc' : '#dfe6d2';
        ctx.fillRect(x - h * 0.52 + i * h * 0.22, topY + h * 0.36, h * 0.18, h * 0.24);
        ctx.fillStyle = 'rgba(60,60,60,0.45)';
        ctx.fillRect(x - h * 0.5 + i * h * 0.22, topY + h * 0.42, h * 0.14, 1);
      }
    } else if (kind === 'motto') {
      ctx.fillStyle = '#4a3520';
      ctx.fillRect(x - h * 0.8, topY + h * 0.34, h * 1.6, h * 0.3);
      ctx.fillStyle = 'rgba(242,230,196,0.85)';
      ctx.textAlign = 'center'; ctx.textBaseline = 'middle';
      ctx.font = '700 ' + Math.round(h * 0.14) + 'px "Noto Serif CJK KR", serif';
      ctx.fillText(String(o.text || '').slice(0, 12), x, topY + h * 0.49, h * 1.5);
    } else if (kind === 'shower') {
      ctx.fillStyle = '#6d878c';
      ctx.fillRect(x - h * 0.3, topY + h * 0.08, h * 0.6, h * 0.92);
      ctx.fillStyle = '#4a6064';
      ctx.fillRect(x - h * 0.32, topY + h * 0.08, h * 0.06, h * 0.92);
      ctx.fillStyle = 'rgba(160,200,200,0.55)';
      ctx.fillRect(x - h * 0.22, topY + h * 0.2, h * 0.44, h * 0.62);
      ctx.strokeStyle = '#9aa8ac'; ctx.lineWidth = 1.6;
      ctx.beginPath(); ctx.moveTo(x, topY + h * 0.1); ctx.lineTo(x, topY + h * 0.26); ctx.stroke();
      ctx.beginPath(); ctx.arc(x, topY + h * 0.3, h * 0.04, 0, Math.PI); ctx.stroke();
      ctx.fillStyle = 'rgba(190,232,244,0.35)';
      ctx.fillRect(x - h * 0.2, topY + h * 0.24, h * 0.4, h * 0.4);
    } else if (kind === 'waterCooler') {
      ctx.fillStyle = '#c8ccc4';
      ctx.fillRect(x - h * 0.13, topY + h * 0.42, h * 0.26, h * 0.58);
      ctx.fillStyle = 'rgba(143,216,232,0.65)';
      ctx.beginPath(); ctx.ellipse(x, topY + h * 0.3, h * 0.11, h * 0.14, 0, 0, 7); ctx.fill();
      ctx.fillStyle = '#5cd8ff'; ctx.beginPath(); ctx.arc(x - h * 0.04, topY + h * 0.56, h * 0.018, 0, 7); ctx.fill();
      ctx.fillStyle = '#ff5a4a'; ctx.beginPath(); ctx.arc(x + h * 0.04, topY + h * 0.56, h * 0.018, 0, 7); ctx.fill();
    } else if (kind === 'locker') {
      const wpx = Math.max(6, h * 0.36);
      ctx.fillStyle = '#394a54'; ctx.fillRect(x - wpx / 2, topY, wpx, h);
      ctx.fillStyle = '#2a3840'; ctx.fillRect(x - wpx / 2 + wpx * 0.08, topY + h * 0.05, wpx * 0.84, h * 0.9);
      ctx.fillStyle = 'rgba(160,180,190,0.5)';
      for (let i = 0; i < 5; i++) ctx.fillRect(x - wpx * 0.3, topY + h * 0.16 + i * h * 0.055, wpx * 0.6, Math.max(1, h * 0.012));
      ctx.fillStyle = 'rgba(200,200,170,0.75)'; ctx.fillRect(x - wpx * 0.16, topY + h * 0.58, wpx * 0.32, h * 0.08);
      ctx.fillStyle = 'rgba(220,230,235,0.8)'; ctx.fillRect(x + wpx * 0.3, topY + h * 0.45, Math.max(1, wpx * 0.05), h * 0.1);
    } else if (kind === 'desk' || kind === 'teacherDesk' || kind === 'labTable') {
      const wpx = h * (kind === 'teacherDesk' ? 1.6 : kind === 'labTable' ? 1.75 : 1.2);
      const topH = Math.max(1.5, h * 0.07);
      ctx.fillStyle = kind === 'labTable' ? '#2c3538' : '#6b4a2e';
      ctx.fillRect(x - wpx / 2, topY, wpx, topH);
      ctx.fillStyle = 'rgba(30,22,14,0.55)'; ctx.fillRect(x - wpx / 2 + wpx * 0.05, topY + topH, wpx * 0.9, Math.max(1, h * 0.03));
      // 다리
      ctx.strokeStyle = 'rgba(50,58,64,0.9)'; ctx.lineWidth = Math.max(1.2, wpx * 0.02);
      ctx.beginPath(); ctx.moveTo(x - wpx * 0.42, topY + topH); ctx.lineTo(x - wpx * 0.44, baseY); ctx.moveTo(x + wpx * 0.42, topY + topH); ctx.lineTo(x + wpx * 0.44, baseY); ctx.stroke();
      // 서류/책상 위 소품
      if (kind !== 'labTable') {
        ctx.fillStyle = 'rgba(216,210,188,0.75)'; ctx.fillRect(x - wpx * 0.3, topY - h * 0.02, wpx * 0.24, h * 0.02);
        ctx.fillStyle = kind === 'teacherDesk' ? '#2f4a3a' : '#8a2b2b';
        ctx.fillRect(x + wpx * 0.1, topY - h * 0.04, wpx * 0.12, h * 0.04);
      } else {
        ctx.fillStyle = 'rgba(63,174,138,0.8)'; ctx.fillRect(x - wpx * 0.2, topY - h * 0.08, wpx * 0.05, h * 0.08);
      }
    } else if (kind === 'blackboard') {
      const wpx = h * 2.9;
      ctx.fillStyle = '#1b3329'; ctx.fillRect(x - wpx / 2, topY, wpx, h);
      ctx.fillStyle = 'rgba(240,240,225,0.5)';
      for (let i = 0; i < 3; i++) ctx.fillRect(x - wpx * 0.3, topY + h * (0.3 + i * 0.16), wpx * (0.3 + (i % 2) * 0.22), Math.max(1, h * 0.03));
      ctx.strokeStyle = '#5a4028'; ctx.lineWidth = Math.max(1.5, h * 0.04);
      ctx.strokeRect(x - wpx / 2, topY, wpx, h);
      ctx.fillStyle = 'rgba(242,239,224,0.85)'; ctx.fillRect(x - wpx * 0.12, topY + h + h * 0.02, wpx * 0.1, Math.max(1, h * 0.02));
    } else if (kind === 'bench') {
      const wpx = h * 2.8;
      ctx.fillStyle = '#6b5433'; ctx.fillRect(x - wpx / 2, topY + h * 0.1, wpx, h * 0.14);
      ctx.strokeStyle = 'rgba(60,66,72,0.9)'; ctx.lineWidth = Math.max(1.2, h * 0.05);
      ctx.beginPath(); ctx.moveTo(x - wpx * 0.4, topY + h * 0.24); ctx.lineTo(x - wpx * 0.42, baseY); ctx.moveTo(x + wpx * 0.4, topY + h * 0.24); ctx.lineTo(x + wpx * 0.42, baseY); ctx.stroke();
    } else if (kind === 'bucket') {
      ctx.fillStyle = '#3a6a4a'; ctx.fillRect(x - h * 0.22, topY + h * 0.1, h * 0.44, h * 0.85);
      ctx.strokeStyle = 'rgba(140,145,136,0.8)'; ctx.lineWidth = Math.max(1, h * 0.04);
      ctx.beginPath(); ctx.arc(x, topY + h * 0.1, h * 0.18, Math.PI, 0); ctx.stroke();
      ctx.strokeStyle = '#6b5433'; ctx.lineWidth = Math.max(1, h * 0.03);
      ctx.beginPath(); ctx.moveTo(x + h * 0.16, topY + h * 0.3); ctx.lineTo(x + h * 0.28, baseY - h * 0.6); ctx.stroke();
    } else if (kind === 'chairStack') {
      for (let i = 0; i < 4; i++) {
        ctx.fillStyle = 'rgba(90,64,40,' + (0.9 - i * 0.08) + ')'; ctx.fillRect(x - h * 0.2, topY + h * 0.18 * i, h * 0.4, h * 0.05);
        ctx.fillStyle = 'rgba(70,50,30,0.8)'; ctx.fillRect(x - h * 0.2, topY + h * 0.18 * i + h * 0.02, h * 0.04, h * 0.16);
      }
    } else if (kind === 'lifeRing') {
      ctx.strokeStyle = '#d85a3a'; ctx.lineWidth = Math.max(1.5, h * 0.16);
      ctx.beginPath(); ctx.arc(x, topY + h / 2, h * 0.35, 0, 7); ctx.stroke();
      ctx.strokeStyle = 'rgba(232,226,212,0.85)'; ctx.lineWidth = Math.max(1, h * 0.05);
      ctx.beginPath(); ctx.arc(x, topY + h / 2, h * 0.35, 0.4, 1.1); ctx.stroke();
      ctx.beginPath(); ctx.arc(x, topY + h / 2, h * 0.35, 3.5, 4.2); ctx.stroke();
    } else if (kind === 'startBlock') {
      ctx.fillStyle = '#8a929a'; ctx.fillRect(x - h * 0.5, topY + h * 0.2, h, h * 0.14);
      ctx.fillStyle = '#4a525a'; ctx.fillRect(x - h * 0.1, topY + h * 0.34, h * 0.2, h * 0.6);
      ctx.fillStyle = '#c8c0b0'; ctx.fillRect(x - h * 0.28, topY + h * 0.05, h * 0.5, h * 0.1);
    } else if (kind === 'wetSign') {
      ctx.fillStyle = '#d8bc22';
      ctx.beginPath(); ctx.moveTo(x, topY); ctx.lineTo(x + h * 0.28, baseY); ctx.lineTo(x - h * 0.28, baseY); ctx.closePath(); ctx.fill();
      ctx.fillStyle = '#1a1a1a'; ctx.fillRect(x - h * 0.03, topY + h * 0.22, h * 0.06, h * 0.3);
    } else if (kind === 'incense') {
      ctx.fillStyle = '#5a4a2c'; ctx.beginPath(); ctx.ellipse(x, baseY - h * 0.1, h * 0.3, h * 0.12, 0, 0, 7); ctx.fill();
      ctx.fillStyle = '#ff7a2a'; for (let i = 0; i < 3; i++) ctx.fillRect(x - h * 0.1 + i * h * 0.1, baseY - h * 0.5, 1.4, h * 0.4);
      ctx.globalCompositeOperation = 'lighter';
      const sg = ctx.createRadialGradient(x, baseY - h * 0.7, 1, x, baseY - h * 0.7, h * 0.5);
      sg.addColorStop(0, 'rgba(200,215,200,0.18)'); sg.addColorStop(1, 'rgba(200,215,200,0)');
      ctx.fillStyle = sg; ctx.fillRect(x - h * 0.5, baseY - h * 1.2, h, h);
      ctx.globalCompositeOperation = 'source-over';
    } else if (kind === 'lamp') {
      const lc = typeof o.color === 'number' ? o.color : (p.lampColor || 0xbfd8ff);
      const cc = ((lc >> 16) & 255) + ',' + ((lc >> 8) & 255) + ',' + (lc & 255);
      const fl = Math.min(1, (G.fx && G.fx.flashFlicker != null ? G.fx.flashFlicker : 1) * (0.75 + 0.35 * Math.abs(Math.sin(t * 7 + (o.x || 0)))));
      const wpx = Math.max(10, h * 3.2);
      // 하우징 + 매달린 줄
      ctx.fillStyle = 'rgba(30,36,42,' + (0.9 * fl) + ')'; ctx.fillRect(x - wpx * 0.52, topY - h * 0.3, wpx * 1.04, h * 0.26);
      ctx.fillStyle = 'rgba(120,130,140,' + (0.5 * fl) + ')'; ctx.fillRect(x - wpx * 0.55, topY - h * 0.34, wpx * 1.1, Math.max(1, h * 0.06));
      ctx.fillStyle = 'rgba(70,80,90,' + (0.6) + ')'; ctx.fillRect(x - wpx * 1.6, topY - h * 0.5, wpx * 3.2, Math.max(1, h * 0.32));
      // 빛무리 + 형광관
      ctx.globalCompositeOperation = 'lighter';
      const lg = ctx.createRadialGradient(x, topY, 1, x, topY, wpx * 1.5);
      lg.addColorStop(0, 'rgba(' + cc + ',' + (0.5 * fl) + ')'); lg.addColorStop(0.4, 'rgba(' + cc + ',' + (0.14 * fl) + ')'); lg.addColorStop(1, 'rgba(0,0,0,0)');
      ctx.fillStyle = lg; ctx.fillRect(x - wpx * 1.5, topY - wpx * 1.5, wpx * 3, wpx * 3);
      ctx.fillStyle = 'rgba(' + cc + ',' + (0.95 * fl) + ')'; ctx.fillRect(x - wpx * 0.42, topY + h * 0.02, wpx * 0.84, Math.max(1.5, h * 0.12));
      ctx.globalCompositeOperation = 'source-over';
      // 바닥 반사
      const refl = ctx.createLinearGradient(x, baseY, x, baseY + h * 6);
      refl.addColorStop(0, 'rgba(' + cc + ',' + (0.1 * fl) + ')'); refl.addColorStop(1, 'rgba(' + cc + ',0)');
      ctx.fillStyle = refl; ctx.fillRect(x - wpx * 0.5, baseY, wpx, h * 6);
    } else if (kind === 'window') {
      const wpx = Math.max(12, h * ((o.w || 1.8) / (o.h || 1.35)));
      const hpx = h;
      const tint = typeof o.tint === 'number' ? o.tint : 0x6fa8dc;
      const tc = ((tint >> 16) & 255) * 0.35 | 0, tg = ((tint >> 8) & 255) * 0.4 | 0, tb = (tint & 255) * 0.55 | 0;
      const g = ctx.createLinearGradient(x, topY, x, topY + hpx);
      g.addColorStop(0, 'rgb(' + (tc * 0.5 | 0) + ',' + (tg * 0.5 | 0) + ',' + (tb * 0.6 | 0) + ')');
      g.addColorStop(0.6, 'rgb(' + tc + ',' + tg + ',' + tb + ')');
      g.addColorStop(1, 'rgb(' + (tc * 0.7 | 0) + ',' + (tg * 0.75 | 0) + ',' + (tb * 0.85 | 0) + ')');
      ctx.fillStyle = g; ctx.fillRect(x - wpx / 2, topY, wpx, hpx);
      // 빗줄기
      ctx.save(); ctx.beginPath(); ctx.rect(x - wpx / 2, topY, wpx, hpx); ctx.clip();
      ctx.strokeStyle = 'rgba(190,225,255,0.35)'; ctx.lineWidth = Math.max(0.6, hpx * 0.006);
      for (let i = 0; i < 7; i++) {
        const rx = x - wpx / 2 + ((i * 0.17 + t * 0.05 + (o.z || 0) * 0.1) % 1) * wpx;
        const ry = topY + ((i * 0.31 + t * 0.6) % 1) * hpx;
        ctx.beginPath(); ctx.moveTo(rx, ry); ctx.lineTo(rx - hpx * 0.06, ry + hpx * 0.16); ctx.stroke();
      }
      ctx.restore();
      // 창틀
      ctx.strokeStyle = 'rgba(26,32,38,0.95)'; ctx.lineWidth = Math.max(1.2, hpx * 0.035);
      ctx.strokeRect(x - wpx / 2, topY, wpx, hpx);
      ctx.beginPath(); ctx.moveTo(x, topY); ctx.lineTo(x, topY + hpx); ctx.moveTo(x - wpx / 2, topY + hpx / 2); ctx.lineTo(x + wpx / 2, topY + hpx / 2); ctx.stroke();
      ctx.strokeStyle = 'rgba(180,200,210,0.18)'; ctx.lineWidth = Math.max(1, hpx * 0.012);
      ctx.beginPath(); ctx.moveTo(x - wpx * 0.4, topY + hpx * 0.2); ctx.lineTo(x + wpx * 0.1, topY + hpx * 0.05); ctx.stroke();
    } else if (kind === 'umbrellaStand') {
      ctx.fillStyle = '#5a666c';
      ctx.fillRect(x - h * 0.12, baseY - h * 0.34, h * 0.24, h * 0.34);
      ctx.strokeStyle = '#2a3a4a'; ctx.lineWidth = 1.6;
      for (let i = 0; i < 3; i++) { ctx.beginPath(); ctx.moveTo(x - h * 0.06 + i * h * 0.06, baseY - h * 0.3); ctx.lineTo(x - h * 0.1 + i * h * 0.1, baseY - h * 0.78); ctx.stroke(); }
    }
    ctx.restore();
    fogOverlay(ctx, fogA || 0, p, x, topY, h * 0.5, h);
  }
})();
