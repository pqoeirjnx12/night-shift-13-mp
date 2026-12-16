/* 왜곡 — 2D 레이캐스팅 폴백 렌더러 (명암 · 다층 실루엣 · 파티클 · 스프라이트) */
(function () {
  const WG = (window.WG = window.WG || {});
  const U = WG.U;
  const R = (WG.RC2D = {});
  const C = U.CELL, WH = U.WALL_H, EH = U.EYE_H, FOV = Math.PI / 2.05;

  let cv = null, ctx = null, W = 960, H = 540;
  let zbuf = new Float32Array(1024);
  let dpr = 1;
  let parts = [], fogSheets = [];
  let noiseCanvas = null, grainCtx = null;
  let vignette = null;

  R.version = 'rc2d-3';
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
    if (ctx) ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
    noiseCanvas = document.createElement('canvas'); noiseCanvas.width = 96; noiseCanvas.height = 96;
    grainCtx = noiseCanvas.getContext('2d');
    const img = ctx.createImageData(96, 96);
    for (let i = 0; i < 96 * 96; i++) { const v = 110 + Math.random() * 90; img.data[i * 4] = v; img.data[i * 4 + 1] = v; img.data[i * 4 + 2] = v; img.data[i * 4 + 3] = 26; }
    grainCtx.putImageData(img, 0, 0);
    vignette = null;
  };

  function pal() { return (WG.Worlds[WG.G.ch] || WG.Worlds[1]).pal; }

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
    if (G.items) G.items.forEach(function (it) { if (!it.collected) add({ x: it.x, z: it.z, y: it.y || 0.9, h: 0.5, kind: 'item', ref: it, color: it.type === 'key' ? 0xffd24a : it.type === 'talisman' ? 0xff6a5a : 0xffe8b0 }); });
    if (G.enemies) G.enemies.forEach(function (e) { if (!e.dead) add({ x: e.x, z: e.z, y: 0, h: e.type === 'hand' ? 1.6 : e.type === 'cinaonna' ? 2.9 : e.type === 'otter' ? 2.6 : e.type === 'soul' ? 1.7 : 1.0, kind: 'enemy', ref: e, color: 0xffffff }); });
    if (G.allies) G.allies.forEach(function (a) { add({ x: a.x, z: a.z, y: 0, h: 1.8, kind: 'ally', ref: a }); });
    (G.propsDyn || []).forEach(function (o) { add(o); });
    out.sort(function (a, b) { return b.dist - a.dist; });
    return out;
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
    const horizon = H * 0.5 - pitch * H * 0.9;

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
      // 형광등
      const lc = p.lampColor;
      const step = 130;
      const off = ((-camA / Math.PI) * step * 2) % (step * 2);
      for (let i = -2; i < W / step + 3; i++) {
        const lx = i * step + off;
        const ly = horizon - 16 - Math.sin((i + camA) * 1.3) * 4;
        const lg = ctx.createRadialGradient(lx, ly, 1, lx, ly, 46);
        lg.addColorStop(0, 'rgba(' + ((lc >> 16) & 255) + ',' + ((lc >> 8) & 255) + ',' + (lc & 255) + ',0.34)'); lg.addColorStop(1, 'rgba(0,0,0,0)');
        ctx.fillStyle = lg; ctx.fillRect(lx - 46, ly - 46, 92, 92);
        ctx.fillStyle = sh(lc, 1.1); ctx.fillRect(lx - 12, ly - 2, 24, 3);
      }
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
    for (let i = -6; i < 14; i++) {
      const a = camA + (i / 8) * (FOV / 2);
      const ex = W / 2 + Math.tan(a - camA) / Math.tan(FOV / 2) * (W / 2);
      ctx.beginPath(); ctx.moveTo(W / 2, horizon); ctx.lineTo(ex, H); ctx.stroke();
    }
    for (let k = 0; k < 8; k++) {
      const zz = 1 / (1 + k * 0.9);
      const yy = horizon + (H - horizon) * (1 - zz) * 0.99 + 2;
      ctx.globalAlpha = 0.09 * zz; ctx.beginPath(); ctx.moveTo(0, yy); ctx.lineTo(W, yy); ctx.stroke();
    }
    ctx.globalAlpha = 1;

    // ── 벽 레이캐스팅 ──
    const cols = Math.min(W, 460);
    const cw = W / cols;
    const wc = wallColor(def);
    const flashOn = (G.flashOn !== false) && play;
    const flick = G.fx && G.fx.flashFlicker != null ? G.fx.flashFlicker : 1;
    const scale = (H * 0.5) / Math.tan(FOV / 2);
    const isRed = (def.ch === 5 || def.ch === 3);
    for (let i = 0; i < cols; i++) {
      const a = camA - FOV / 2 + (i / cols) * FOV;
      const r = castRay({ mapArr: G.mapArr, player: { x: camX, z: camZ }, doors: G.doors }, a);
      const d = Math.max(0.05, r.dist * C);
      zbuf[i] = d;
      const hh = Math.min(H * 4, (WH / d) * scale);
      const yTop = horizon + (EH - WH) * scale / d;
      const yBot = horizon + EH * scale / d;
      let k = U.clamp(1.12 - d * (def.style.ceil ? 0.058 : 0.024), 0.10, 0.98);
      if (r.side === 1) k *= 0.82;
      const cone = flashOn ? (0.72 + 0.5 * Math.exp(-Math.pow((i / cols - 0.5) * 3.1, 2))) * flick : 0.30;
      k *= cone;
      const base = r.door ? 0x54402a : U.mixHex(wc, p.accent, def.style.ceil ? 0.045 : 0.02);
      const col1 = sh(base, k * 1.1);
      const col2 = sh(base, k * 0.66);
      const g2 = ctx.createLinearGradient(0, yTop, 0, yBot);
      g2.addColorStop(0, col1); g2.addColorStop(0.66, col1); g2.addColorStop(0.74, col2); g2.addColorStop(1, col2);
      ctx.fillStyle = g2;
      ctx.fillRect(i * cw, yTop, cw + 1.2, Math.max(1, yBot - yTop));
      // 벽 하단 걸레받이 / 상단 몰딩 (원근 보정)
      const yWain = horizon + (EH - 0.92) * scale / d;
      ctx.fillStyle = sh(base, k * 0.42);
      ctx.fillRect(i * cw, yWain, cw + 1.2, Math.max(1, (0.06 * scale) / d));
      const yTrim = horizon + (EH - (WH - 0.12)) * scale / d;
      ctx.fillStyle = sh(base, k * 0.5);
      ctx.fillRect(i * cw, yTrim, cw + 1.2, Math.max(1, (0.08 * scale) / d));
      // 타일 줄눈 (0.45m 간격)
      if (def.style.ceil && d < 12) {
        ctx.fillStyle = 'rgba(0,0,0,0.1)';
        for (let hgt = 0.45; hgt < WH; hgt += 0.62) {
          const yy = horizon + (EH - hgt) * scale / d;
          ctx.fillRect(i * cw, yy, cw + 1.2, Math.max(1, scale * 0.006 / d));
        }
      }
      // 문 (히트 지점의 벽면 좌표로 프레임/손잡이 계산)
      if (r.door) {
        const frac = r.side === 0 ? (r.hz - Math.floor(r.hz)) : (r.hx - Math.floor(r.hx));
        const doorTop = horizon + (EH - 2.12) * scale / d;
        const doorBot = yBot;
        const edge = (frac < 0.05 || frac > 0.95);
        ctx.fillStyle = edge ? sh(0x2a1c10, k * 0.85) : sh(0x6a4a2c, k * 0.92);
        ctx.fillRect(i * cw, doorTop, cw + 1.2, Math.max(1, doorBot - doorTop));
        if (!edge) {
          // 패널 2단 (가로 띠)
          const ph = doorBot - doorTop;
          ctx.fillStyle = sh(0x2f2113, k * 0.85);
          ctx.fillRect(i * cw, doorTop + ph * 0.17, cw + 1.2, Math.max(1, ph * 0.22));
          ctx.fillRect(i * cw, doorTop + ph * 0.52, cw + 1.2, Math.max(1, ph * 0.22));
          // 손잡이
          if (frac > 0.72 && frac < 0.84) {
            ctx.fillStyle = sh(0xd8c8a0, k);
            ctx.fillRect(i * cw, doorTop + ph * 0.47, cw + 1.2, Math.max(1.5, ph * 0.03));
          }
          // 유리창
          if (frac > 0.22 && frac < 0.78) {
            ctx.fillStyle = sh(0x0d1418, k * 0.7);
            ctx.fillRect(i * cw, doorTop + ph * 0.04, cw + 1.2, Math.max(1, ph * 0.1));
          }
        }
      }
      // 발광 악센트
      if (isRed) {
        ctx.fillStyle = 'rgba(255,40,50,' + (0.014 + 0.012 * Math.sin(t * 2.4 + i * 0.06)) + ')';
        ctx.fillRect(i * cw, yTop, cw + 1.2, Math.max(1, yBot - yTop));
      }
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
    // 부유/배경 파티클
    for (let i = 0; i < sprites.length; i++) {
      const s = sprites[i];
      let rel = s.ang - camA;
      while (rel > Math.PI) rel -= Math.PI * 2;
      while (rel < -Math.PI) rel += Math.PI * 2;
      if (Math.abs(rel) > FOV / 2 + 0.35) continue;
      const depth = s.dist * Math.cos(rel) * C;
      if (depth < 0.12) continue;
      const scr = W / 2 + Math.tan(rel) / Math.tan(FOV / 2) * (W / 2);
      const scale = (H * 0.5) / Math.tan(FOV / 2);
      const sh2 = (s.h * scale) / depth;
      const groundY = horizon + (EH * scale) / depth;
      const topY = groundY - sh2;
      const colAt = U.clamp(Math.floor((scr / W) * cols), 0, cols - 1);
      const vis = zbuf[colAt] == null ? 1 : (depth <= zbuf[colAt] + 0.22 ? 1 : 0);
      if (!vis) continue;
      const fogA = U.clamp(1 - Math.exp(-depth * (p.fogD * 12)), 0, 0.9);
      if (s.kind === 'item') drawItemSprite(ctx, scr, (s.y / Math.max(0.2, s.h)) * 0 + groundY - sh2 * 0.5, sh2, s, t, fogA);
      else if (s.kind === 'enemy') drawEnemySprite(ctx, scr, topY, sh2, s, t, fogA, depth);
      else if (s.kind === 'ally') drawAllySprite(ctx, scr, topY, sh2, s, t, fogA);
      else if (s.kind === 'prop') drawPropSprite(ctx, scr, topY, sh2, s, t, fogA);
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
      dg.addColorStop(0, 'rgba(255,20,40,0)'); dg.addColorStop(1, 'rgba(255,20,40,' + Math.min(0.7, G.fx.danger) + ')');
      ctx.fillStyle = dg; ctx.fillRect(0, 0, W, H);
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
    if (sp.ref && sp.ref.type === 'key') {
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
    const o = sp.ref;
    ctx.save();
    if (o.ptype === 'portal') {
      const col = o.color || '#8f5bff';
      const r = h * 0.42;
      ctx.globalCompositeOperation = 'lighter';
      const g = ctx.createRadialGradient(x, topY + h * 0.45, r * 0.1, x, topY + h * 0.45, r * 1.5);
      g.addColorStop(0, col); g.addColorStop(0.5, col + '66'); g.addColorStop(1, 'rgba(0,0,0,0)');
      ctx.fillStyle = g; ctx.beginPath(); ctx.arc(x, topY + h * 0.45, r * 1.5, 0, 7); ctx.fill();
      ctx.globalCompositeOperation = 'source-over';
      ctx.strokeStyle = col; ctx.lineWidth = Math.max(2, r * 0.09);
      ctx.beginPath(); ctx.arc(x, topY + h * 0.45, r, t * 0.6, t * 0.6 + Math.PI * 1.7); ctx.stroke();
    } else if (o.ptype === 'altar') {
      ctx.fillStyle = '#4a4e48'; ctx.fillRect(x - h * 0.2, topY + h * 0.5, h * 0.4, h * 0.5);
      ctx.fillStyle = '#6a6e66'; ctx.fillRect(x - h * 0.26, topY + h * 0.44, h * 0.52, h * 0.08);
      if (o.lit) {
        ctx.globalCompositeOperation = 'lighter';
        const g2 = ctx.createRadialGradient(x, topY + h * 0.32, 1, x, topY + h * 0.32, h * 0.35);
        g2.addColorStop(0, 'rgba(140,255,255,0.85)'); g2.addColorStop(1, 'rgba(90,220,255,0)');
        ctx.fillStyle = g2; ctx.beginPath(); ctx.arc(x, topY + h * 0.32, h * 0.35, 0, 7); ctx.fill();
        ctx.globalCompositeOperation = 'source-over';
        ctx.fillStyle = '#aef8ff'; ctx.beginPath(); ctx.ellipse(x, topY + h * 0.33 + Math.sin(t * 12) * 2, h * 0.04, h * 0.09, 0, 0, 7); ctx.fill();
      }
    }
    ctx.restore();
  }
})();
