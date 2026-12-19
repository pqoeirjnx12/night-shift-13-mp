/* 플레이타임 : 블루 핸드 — 2D 폴백 렌더러: 텍스처 레이캐스터(1인칭) + 캔버스 스프라이트 (피클 앱용) */
(function () {
  const PT = (window.PT = window.PT || {});
  const U = PT.U, Art = PT.Art;
  const R = (PT.RC2D = {});
  R.name = '2d';
  R.is2d = true;
  R.ready = false;

  let canvas, ctx, W, dpr = 1, cssW = 960, cssH = 540;
  let time = 0, bright = 1;
  let grainCanvas = null, grainPat = null;
  let buf = null, bctx = null, bw = 0, bh = 0;
  let zoom = 24, zoomBase = 24;
  const dust = [];
  const sprCache = new Map();
  let texFloor = {}, texWall = {}, texWallS = {}, patFloor = {}, patWall = {}, patCeil = {};
  let patCarpet = null, patToyCeil = null;
  let dynDoor = null;
  let toyCeilMask = null, ceilArr = null, matArr = null, gridArr = null;
  let carpetRects = [];
  let blockTex = null;
  let zbuf = null;

  const VFOV = 68 * Math.PI / 180, PROJ_T = Math.tan(VFOV / 2);
  const MAXD = 34, FOG_START = 7, FOG_R = 5, FOG_G = 7, FOG_B = 10;

  R.init = function (cv) {
    canvas = cv;
    ctx = canvas.getContext('2d');
    R.ready = true;
    for (let i = 0; i < 70; i++) dust.push({ x: Math.random(), y: Math.random(), vx: (Math.random() - 0.5) * 0.012, vy: (Math.random() - 0.5) * 0.012, r: 0.4 + Math.random() * 1.3, a: 0.05 + Math.random() * 0.16 });
    grainCanvas = makeGrain();
    buf = document.createElement('canvas'); buf.width = 480; buf.height = 270;
    bctx = buf.getContext('2d');
    bw = 480; bh = 270;
    return true;
  };

  function makeGrain() {
    const c = U.makeCanvas(128, 128), g = c.getContext('2d');
    const img = g.createImageData(128, 128);
    for (let i = 0; i < img.data.length; i += 4) {
      const v = 110 + Math.random() * 70;
      img.data[i] = v; img.data[i + 1] = v; img.data[i + 2] = v; img.data[i + 3] = Math.random() * 34;
    }
    g.putImageData(img, 0, 0);
    return c;
  }

  function downscale(src, size) {
    const c = U.makeCanvas(size, size), g = c.getContext('2d');
    g.imageSmoothingEnabled = true;
    try { g.imageSmoothingQuality = 'high'; } catch (e) {}
    g.drawImage(src, 0, 0, size, size);
    return c;
  }

  R.build = function (w) {
    W = w;
    texFloor = {}; texWall = {}; texWallS = {}; patFloor = {}; patWall = {}; patCeil = {};
    dynDoor = {};
    W.doors.forEach((d) => { d.cells.forEach((c) => { dynDoor[c[1] * W.W + c[0]] = d; }); });
    W.extraDyn = W.extraDyn || [];
    // 셀별 천장 타일 여부(장난감 구역) · 배열 참조 캐시
    gridArr = W.grid; matArr = W.mat; ceilArr = W.ceil;
    toyCeilMask = new Uint8Array(W.W * W.H);
    W.rooms.forEach((r) => {
      if (r.mat === 'reception' || r.mat === 'gift' || r.mat === 'lobby' || r.mat === 'maf') {
        for (let z = r.z0; z <= r.z1; z++) for (let x = r.x0; x <= r.x1; x++) { if (x >= 0 && z >= 0 && x < W.W && z < W.H) toyCeilMask[z * W.W + x] = 1; }
      }
    });
    const mats = {};
    W.rooms.forEach((r) => { mats[r.mat] = 1; });
    ['corridor', 'vent', 'convey', 'poppy', 'catwalk'].forEach((m) => { mats[m] = 1; });
    Object.keys(mats).forEach((m) => {
      const fc = Art.get(Art.floorKey(m)), wc = Art.get(Art.wallKey(m));
      if (fc) { texFloor[m] = downscale(fc, 128); patFloor[m] = bctx.createPattern(texFloor[m], 'repeat'); }
      if (wc) {
        texWallS[m] = downscale(wc, 128);
        texWall[m] = downscale(wc, 256);
        patWall[m] = bctx.createPattern(texWallS[m], 'repeat');
        patCeil[m] = bctx.createPattern(texWallS[m], 'repeat');
      }
    });
    patToyCeil = bctx.createPattern(downscale(Art.get('prop.tile'), 128), 'repeat');
    patCarpet = bctx.createPattern(downscale(Art.get('prop.carpet'), 128), 'repeat');
    blockTex = makeBlockTex();
    // 붉은 카펫 러너(로비) 영역
    carpetRects = [];
    W.props.forEach((p) => {
      if (p.t !== 'carpetRunner') return;
      const w = p.w || 4, d = p.d || 16;
      carpetRects.push({ x0: p.x - w / 2, x1: p.x + w / 2, z0: p.z - d / 2, z1: p.z + d / 2 });
    });
    sprCache.clear();
  };

  function makeBlockTex() {
    const cv = U.makeCanvas(128, 128), g = cv.getContext('2d');
    g.fillStyle = '#2b3036'; g.fillRect(0, 0, 128, 128);
    g.strokeStyle = '#16191d'; g.lineWidth = 5;
    for (let y = 8; y < 128; y += 22) { g.beginPath(); g.moveTo(0, y); g.lineTo(128, y); g.stroke(); }
    g.fillStyle = 'rgba(232,195,58,0.5)'; g.fillRect(0, 58, 128, 12);
    g.fillStyle = 'rgba(0,0,0,0.4)'; g.fillRect(0, 58, 128, 4);
    return cv;
  }

  R.resize = function () {
    if (!canvas) return;
    dpr = Math.min(window.devicePixelRatio || 1, 1.5);
    const w = window.innerWidth, h = window.innerHeight;
    cssW = w; cssH = h;
    canvas.width = Math.floor(w * dpr);
    canvas.height = Math.floor(h * dpr);
    canvas.style.width = w + 'px';
    canvas.style.height = h + 'px';
    R.setZoomFor(w, h);
    layoutBuf();
  };
  R.setZoomFor = function (w, h) {
    zoomBase = U.clamp(Math.min(w, h) / 17, 18, 36);
    zoom = zoomBase;
  };
  function layoutBuf() {
    if (!buf) return;
    const targetPix = 122000;
    let s = Math.sqrt(targetPix / Math.max(1, cssW * cssH));
    s = U.clamp(s, 0.26, 0.8);
    let w = Math.max(190, Math.round(cssW * s)), h = Math.max(130, Math.round(cssH * s));
    if (h > 430) { const k = 430 / h; h = 430; w = Math.max(170, Math.round(w * k)); }
    if (w !== bw || h !== bh) { bw = w; bh = h; buf.width = bw; buf.height = bh; if (!zbuf || zbuf.length !== bw) zbuf = new Float32Array(bw); }
  }
  R.debug = function () { return { bw: bw, bh: bh, zoom: zoom, pats: Object.keys(patFloor).length }; };
  R.spriteDataUrl = function (key) { const c = sprCache.get(key); return c ? c.toDataURL() : null; };
  R.clearSprites = function () { sprCache.clear(); };
  R.setBrightness = function (b) { bright = b; };
  R.setQuality = function () {};
  R.getQuality = () => '2d';

  /* ================= 타이틀: 2D 폴백용 CCTV 공장 외관 (CRT 모니터 안) ================= */
  let lobbyT = 0;
  R.updateLobby = function (G, dt) {
    if (!R.ready) return;
    lobbyT += dt;
    const W2 = window.innerWidth, H2 = window.innerHeight;
    dpr = Math.min(window.devicePixelRatio || 1, 2);
    if (canvas.width !== Math.floor(W2 * dpr) || canvas.height !== Math.floor(H2 * dpr)) {
      canvas.width = Math.floor(W2 * dpr); canvas.height = Math.floor(H2 * dpr);
    }
    canvas.style.width = W2 + 'px'; canvas.style.height = H2 + 'px';
    ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
    ctx.clearRect(0, 0, W2, H2);
    ctx.fillStyle = '#04060a'; ctx.fillRect(0, 0, W2, H2);
    // CRT 창 위치에 맞춰 그린다
    const win = typeof document !== 'undefined' ? document.getElementById('crt-window') : null;
    let rx = W2 * 0.03, ry = 14, rw = W2 * 0.94, rh = rw * 9 / 16;
    if (win) {
      const rc = win.getBoundingClientRect();
      if (rc.width > 10 && rc.height > 10) { rx = rc.left; ry = rc.top; rw = rc.width; rh = rc.height; }
    }
    const t = lobbyT;
    ctx.save();
    ctx.beginPath(); ctx.roundRect ? ctx.roundRect(rx, ry, rw, rh, 16) : ctx.rect(rx, ry, rw, rh); ctx.clip();
    const hor = ry + rh * 0.64;
    // 밤하늘
    const sky = ctx.createLinearGradient(0, ry, 0, hor);
    sky.addColorStop(0, '#060b16'); sky.addColorStop(0.55, '#0d1626'); sky.addColorStop(1, '#1d2a3c');
    ctx.fillStyle = sky; ctx.fillRect(rx, ry, rw, rh);
    // 별
    const rnd = U.rng(99);
    for (let i = 0; i < 46; i++) {
      const sx = rx + rnd() * rw, sy = ry + rnd() * rh * 0.5, sa = 0.25 + 0.55 * Math.abs(Math.sin(t * (0.4 + rnd()) + i));
      ctx.fillStyle = 'rgba(200,220,255,' + sa.toFixed(2) + ')'; ctx.fillRect(sx, sy, 1.4, 1.4);
    }
    // 달
    { const mx = rx + rw * 0.16, my = ry + rh * 0.16;
      const mg = ctx.createRadialGradient(mx, my, 2, mx, my, rw * 0.13);
      mg.addColorStop(0, 'rgba(205,222,250,0.55)'); mg.addColorStop(0.25, 'rgba(160,185,225,0.22)'); mg.addColorStop(1, 'rgba(120,150,200,0)');
      ctx.fillStyle = mg; ctx.beginPath(); ctx.arc(mx, my, rw * 0.13, 0, 6.2832); ctx.fill();
      ctx.fillStyle = '#cfdcf2'; ctx.beginPath(); ctx.arc(mx, my, rw * 0.026, 0, 6.2832); ctx.fill();
      ctx.fillStyle = 'rgba(140,158,190,0.5)'; ctx.beginPath(); ctx.arc(mx - rw * 0.008, my - rw * 0.006, rw * 0.007, 0, 6.2832); ctx.fill();
      ctx.beginPath(); ctx.arc(mx + rw * 0.01, my + rw * 0.005, rw * 0.005, 0, 6.2832); ctx.fill();
    }
    // 지면 · 앞길
    const gr = ctx.createLinearGradient(0, hor, 0, ry + rh);
    gr.addColorStop(0, '#141b20'); gr.addColorStop(1, '#070a0d');
    ctx.fillStyle = gr; ctx.fillRect(rx, hor, rw, ry + rh - hor);
    const cx = rx + rw * 0.5;
    // 앞길 (원근)
    ctx.fillStyle = 'rgba(30,38,44,0.9)';
    ctx.beginPath(); ctx.moveTo(cx - rw * 0.03, hor); ctx.lineTo(cx + rw * 0.03, hor); ctx.lineTo(cx + rw * 0.16, ry + rh); ctx.lineTo(cx - rw * 0.16, ry + rh); ctx.closePath(); ctx.fill();
    // 공장 본관 (붉은 벽돌 실루엣 + 원근)
    const bw2 = rw * 0.62, bh2 = rh * 0.40, bx = cx - bw2 * 0.5, by = hor - bh2;
    const bg = ctx.createLinearGradient(bx, by, bx, hor);
    bg.addColorStop(0, '#3d2520'); bg.addColorStop(1, '#241512');
    ctx.fillStyle = bg; ctx.fillRect(bx, by, bw2, bh2);
    // 벽돌 줄눈
    ctx.strokeStyle = 'rgba(0,0,0,0.22)'; ctx.lineWidth = 1;
    for (let yy = by + 6; yy < hor; yy += 7) { ctx.beginPath(); ctx.moveTo(bx, yy); ctx.lineTo(bx + bw2, yy); ctx.stroke(); }
    // 지붕 · 처마
    ctx.fillStyle = '#181210'; ctx.fillRect(bx - rw * 0.012, by - rh * 0.035, bw2 + rw * 0.024, rh * 0.04);
    // 좌우 별관
    ctx.fillStyle = '#2a1a17'; ctx.fillRect(bx - rw * 0.14, hor - bh2 * 0.66, rw * 0.15, bh2 * 0.66);
    ctx.fillStyle = '#181210'; ctx.fillRect(bx - rw * 0.145, hor - bh2 * 0.70, rw * 0.16, rh * 0.028);
    ctx.fillStyle = '#2a1a17'; ctx.fillRect(bx + bw2 - rw * 0.01, hor - bh2 * 0.55, rw * 0.12, bh2 * 0.55);
    ctx.fillStyle = '#181210'; ctx.fillRect(bx + bw2 - rw * 0.015, hor - bh2 * 0.59, rw * 0.13, rh * 0.026);
    // 굴뚝 2개 + 연기
    [[-0.24, 0.95, 0.045], [0.22, 0.75, 0.036]].forEach((c, ci) => {
      const chx = cx + bw2 * c[0], chh = bh2 * c[1] * 1.35, chw = rw * c[2];
      ctx.fillStyle = '#321e1a'; ctx.fillRect(chx - chw / 2, by - chh * 0.72, chw, chh * 0.9);
      ctx.fillStyle = '#1c1210'; ctx.fillRect(chx - chw * 0.62, by - chh * 0.74, chw * 1.24, chh * 0.08);
      for (let k = 0; k < 5; k++) {
        const sy2 = by - chh * 0.78 - ((t * 9 + k * 14 + ci * 20) % 70);
        const sr = 4 + ((t * 9 + k * 14) % 70) * 0.22 + 3;
        ctx.fillStyle = 'rgba(90,105,120,' + (0.22 * (1 - ((t * 9 + k * 14) % 70) / 70)).toFixed(2) + ')';
        ctx.beginPath(); ctx.arc(chx + Math.sin((t + k) * 1.3) * 6 + ((t * 9 + k * 14) % 70) * 0.18, sy2, sr, 0, 6.2832); ctx.fill();
      }
    });
    // 창문 그리드 (일부는 깜빡이며 켜짐)
    const cols = 9, rows = 3;
    for (let row = 0; row < rows; row++) for (let col = 0; col < cols; col++) {
      const wx = bx + bw2 * (0.06 + col * 0.105), wy = by + bh2 * (0.16 + row * 0.27);
      const ww = bw2 * 0.058, wh = bh2 * 0.17;
      const lit = (row === 1 && (col === 2 || col === 6)) || (row === 2 && col === 4) || (row === 0 && col === 7);
      if (lit) {
        let k = 0.55 + 0.35 * Math.sin(t * (1.2 + col * 0.4) + row * 2);
        if (Math.sin(t * 7 + col + row) > 0.85) k *= 0.25;
        const wg = ctx.createRadialGradient(wx + ww / 2, wy + wh / 2, 1, wx + ww / 2, wy + wh / 2, ww * 2.4);
        wg.addColorStop(0, 'rgba(255,180,90,0.35)'); wg.addColorStop(1, 'rgba(255,160,70,0)');
        ctx.fillStyle = wg; ctx.fillRect(wx - ww * 2, wy - wh, ww * 4, wh * 3);
        ctx.fillStyle = 'rgba(255,' + Math.round(175 + k * 40) + ',105,' + Math.max(0.4, k).toFixed(2) + ')'; ctx.fillRect(wx, wy, ww, wh);
      } else {
        ctx.fillStyle = 'rgba(12,18,26,0.92)'; ctx.fillRect(wx, wy, ww, wh);
        ctx.fillStyle = 'rgba(90,130,170,0.12)'; ctx.fillRect(wx, wy, ww, wh * 0.35);
      }
      ctx.strokeStyle = '#120d0b'; ctx.lineWidth = 1.4; ctx.strokeRect(wx, wy, ww, wh);
      ctx.beginPath(); ctx.moveTo(wx + ww / 2, wy); ctx.lineTo(wx + ww / 2, wy + wh); ctx.stroke();
    }
    // 옥상 간판 PLAYTIME CO.
    { const sw = bw2 * 0.52, sh = sw * 0.19, sx = cx - sw / 2, sy3 = by - rh * 0.035 - sh * 0.92;
      const flick = Math.sin(t * 9.1) > 0.75 ? 0.35 : 1;
      ctx.save(); ctx.globalAlpha = 0.35 + 0.25 * flick;
      const sg = ctx.createRadialGradient(cx, sy3 + sh / 2, 2, cx, sy3 + sh / 2, sw * 0.75);
      sg.addColorStop(0, 'rgba(255,210,90,0.5)'); sg.addColorStop(1, 'rgba(255,200,80,0)');
      ctx.fillStyle = sg; ctx.fillRect(sx - sw * 0.4, sy3 - sh, sw * 1.8, sh * 3); ctx.restore();
      ctx.fillStyle = '#101c30'; ctx.fillRect(sx, sy3, sw, sh);
      ctx.strokeStyle = 'rgba(255,215,90,' + (0.55 + 0.4 * flick).toFixed(2) + ')'; ctx.lineWidth = 1.5; ctx.strokeRect(sx, sy3, sw, sh);
      ctx.fillStyle = 'rgba(255,216,92,' + (0.75 + 0.25 * flick).toFixed(2) + ')';
      ctx.font = '900 ' + Math.max(8, Math.round(sh * 0.62)) + 'px "Barlow Condensed", "Pretendard", sans-serif';
      ctx.textAlign = 'center'; ctx.textBaseline = 'middle';
      ctx.fillText('PLAYTIME CO.', cx, sy3 + sh * 0.5);
    }
    // 정문 기둥 · 담장 · 철제 개찰문
    ctx.fillStyle = '#1b1e22';
    [cx - rw * 0.11, cx + rw * 0.11].forEach((gx) => { ctx.fillRect(gx - rw * 0.012, hor - rh * 0.16, rw * 0.024, rh * 0.16); ctx.beginPath(); ctx.arc(gx, hor - rh * 0.16, rw * 0.013, 0, 6.2832); ctx.fill(); });
    ctx.fillRect(cx - rw * 0.11, hor - rh * 0.175, rw * 0.22, rh * 0.022);
    // 개찰문 세로살
    ctx.strokeStyle = '#23282e'; ctx.lineWidth = 2;
    for (let i = -5; i <= 5; i++) { if (Math.abs(i) < 1) continue; ctx.beginPath(); ctx.moveTo(cx + i * rw * 0.011, hor); ctx.lineTo(cx + i * rw * 0.011, hor - rh * 0.085); ctx.stroke(); }
    // 담장 (좌우)
    ctx.fillStyle = '#241614'; ctx.fillRect(rx, hor - rh * 0.055, cx - rw * 0.14 - rx, rh * 0.055);
    ctx.fillRect(cx + rw * 0.14, hor - rh * 0.055, rx + rw - (cx + rw * 0.14), rh * 0.055);
    // 담장 위 철조망 기둥
    ctx.strokeStyle = 'rgba(52,60,68,0.9)'; ctx.lineWidth = 1.5;
    for (let i = 0; i < 14; i++) {
      const s = i % 2 ? 1 : -1, fx = cx + s * (rw * 0.15 + (i * rw * 0.028));
      if (fx < rx || fx > rx + rw) continue;
      ctx.beginPath(); ctx.moveTo(fx, hor - rh * 0.055); ctx.lineTo(fx + s * 2, hor - rh * 0.11); ctx.stroke();
    }
    // 가로등 (하나 깜빡임) + 빛 웅덩이
    [[-0.24, 1], [0.27, 0]].forEach((lp, li) => {
      const lx = cx + rw * lp[0], ly = hor - rh * 0.155;
      const flick = lp[1] ? (Math.sin(t * 11 + li) * Math.sin(t * 3.7 + li * 2) > 0.1 ? 1 : 0.2 + Math.random() * 0.25) : 0.9;
      ctx.strokeStyle = '#1a1e22'; ctx.lineWidth = 2.2; ctx.beginPath(); ctx.moveTo(lx, hor); ctx.lineTo(lx, ly); ctx.lineTo(lx + rw * 0.02, ly); ctx.stroke();
      const lg = ctx.createRadialGradient(lx + rw * 0.02, ly + 3, 1, lx + rw * 0.02, ly + 3, rw * 0.11);
      lg.addColorStop(0, 'rgba(255,210,140,' + (0.55 * flick).toFixed(2) + ')'); lg.addColorStop(1, 'rgba(255,200,120,0)');
      ctx.fillStyle = lg; ctx.beginPath(); ctx.arc(lx + rw * 0.02, ly + 3, rw * 0.11, 0, 6.2832); ctx.fill();
      ctx.fillStyle = 'rgba(255,228,170,' + (0.9 * flick).toFixed(2) + ')'; ctx.beginPath(); ctx.arc(lx + rw * 0.02, ly, 3.2, 0, 6.2832); ctx.fill();
      const pool = ctx.createRadialGradient(lx + rw * 0.02, hor + rh * 0.04, 1, lx + rw * 0.02, hor + rh * 0.04, rw * 0.13);
      pool.addColorStop(0, 'rgba(255,200,130,' + (0.20 * flick).toFixed(2) + ')'); pool.addColorStop(1, 'rgba(255,200,130,0)');
      ctx.fillStyle = pool; ctx.beginPath(); ctx.ellipse(lx + rw * 0.02, hor + rh * 0.04, rw * 0.13, rh * 0.07, 0, 0, 6.2832); ctx.fill();
    });
    // 지면 안개 띠
    const mist = ctx.createLinearGradient(0, hor - rh * 0.06, 0, hor + rh * 0.16);
    mist.addColorStop(0, 'rgba(120,145,180,0)'); mist.addColorStop(0.5, 'rgba(120,145,180,0.16)'); mist.addColorStop(1, 'rgba(120,145,180,0)');
    ctx.fillStyle = mist; ctx.fillRect(rx, hor - rh * 0.06, rw, rh * 0.24);
    // CCTV 스캔라인 · 노이즈 · 글리치
    ctx.fillStyle = 'rgba(0,0,0,0.22)';
    for (let yy = ry; yy < ry + rh; yy += 3) ctx.fillRect(rx, yy, rw, 1);
    for (let i = 0; i < 180; i++) {
      const nx = rx + Math.random() * rw, ny = ry + Math.random() * rh;
      ctx.fillStyle = 'rgba(210,230,255,' + (Math.random() * 0.14).toFixed(2) + ')'; ctx.fillRect(nx, ny, 1 + Math.random() * 2.5, 1);
    }
    if (Math.random() < 0.035) { ctx.fillStyle = 'rgba(200,230,255,0.16)'; ctx.fillRect(rx, ry + Math.random() * rh, rw, 2 + Math.random() * 8); }
    const scanY = ry + ((t * 0.12) % 1) * rh;
    const scand = ctx.createLinearGradient(0, scanY - 12, 0, scanY + 12);
    scand.addColorStop(0, 'rgba(255,255,255,0)'); scand.addColorStop(0.5, 'rgba(255,255,255,0.055)'); scand.addColorStop(1, 'rgba(255,255,255,0)');
    ctx.fillStyle = scand; ctx.fillRect(rx, scanY - 12, rw, 24);
    // 비네트
    const vg = ctx.createRadialGradient(rx + rw / 2, ry + rh / 2, Math.min(rw, rh) * 0.3, rx + rw / 2, ry + rh / 2, Math.max(rw, rh) * 0.66);
    vg.addColorStop(0, 'rgba(0,0,0,0)'); vg.addColorStop(1, 'rgba(0,0,0,0.62)');
    ctx.fillStyle = vg; ctx.fillRect(rx, ry, rw, rh);
    ctx.restore();
  };

  /* ================= 1인칭 레이캐스터 렌더 ================= */
  const _m6 = { a: 1, b: 0, c: 0, d: 1, e: 0, f: 0 };
  function setPat(pat, a, b, c, d, e, f) {
    if (!pat) return;
    try { _m6.a = a; _m6.b = b; _m6.c = c; _m6.d = d; _m6.e = e; _m6.f = f; pat.setTransform(_m6); }
    catch (err) { try { pat.setTransform(new DOMMatrix([a, b, c, d, e, f])); } catch (e2) {} }
  }

  R.update = function (G, dt) {
    if (!R.ready) return;
    time += dt;
    const p = G.player;
    for (let i = 0; i < W.doors.length; i++) {
      const d = W.doors[i];
      const tg = d.open ? 1 : 0;
      d.openT = U.damp(d.openT == null ? tg : d.openT, tg, 4.8, dt);
    }
    layoutBuf();
    renderFrame(G, dt);
  };

  function renderFrame(G, dt) {
    if (!W) return;
    const p = G.player;
    const c = bctx;
    const yaw = p.yaw || 0, pitch = p.pitch || 0;
    const crouch = p.crouch || 0;
    const eye = 1.68 - 0.62 * crouch + (p.py || 0) + (p.lift || 0) + (p.bob || 0) * 0.55;
    const dirX = -Math.sin(yaw), dirZ = -Math.cos(yaw);
    const rightX = Math.cos(yaw), rightZ = -Math.sin(yaw);
    const proj = (bh / 2) / PROJ_T;
    const tanHalf = PROJ_T * (bw / bh);
    const horizon = bh / 2 + U.clamp(pitch, -1.15, 1.15) * 0.82 * proj;
    const px = p.x, pz = p.z;
    const cam = { px: px, pz: pz, dirX: dirX, dirZ: dirZ, rightX: rightX, rightZ: rightZ, proj: proj, tanHalf: tanHalf, horizon: horizon, eye: eye, bw: bw, bh: bh, yaw: yaw, pitch: pitch };

    c.setTransform(1, 0, 0, 1, 0, 0);
    c.globalCompositeOperation = 'source-over';
    c.globalAlpha = 1;
    c.imageSmoothingEnabled = true;
    c.fillStyle = 'rgb(' + FOG_R + ',' + FOG_G + ',' + FOG_B + ')';
    c.fillRect(0, 0, bw, bh);

    const fogCol = 'rgb(' + FOG_R + ',' + FOG_G + ',' + FOG_B + ')';
    const _pr = R.prof || (R.prof = { floor: 0, ceil: 0, wall: 0, spr: 0, light: 0, out: 0, hands: 0 });
    let _pt = performance.now();

    // ---------- 바닥 (행 단위 원근 텍스처 매핑) ----------
    const yF0 = Math.max(0, Math.floor(horizon + 0.4));
    for (let y = yF0; y < bh; y++) {
      const dy = y + 0.5 - horizon;
      if (dy < 0.75) { c.fillStyle = fogCol; c.fillRect(0, y, bw, 1.05); continue; }
      const rowDist = (eye * proj) / dy;
      if (rowDist > MAXD) { c.fillStyle = fogCol; c.fillRect(0, y, bw, 1.05); continue; }
      planeRow(c, G, cam, y, dy, rowDist, false, 0);
    }
    _pr.floor += performance.now() - _pt; _pt = performance.now();

    // ---------- 천장 (행 단위 원근 텍스처 매핑) ----------
    const roomCeil = W.ceilAt(px, pz);
    if (eye < 12.5) {
      const yC1 = Math.min(bh - 1, Math.floor(horizon - 0.4));
      for (let y = 0; y <= yC1; y++) {
        const dy = horizon - y - 0.5;
        if (dy < 0.75) { c.fillStyle = fogCol; c.fillRect(0, y, bw, 1.05); continue; }
        if (roomCeil <= 0) { skyRow(c, cam, y); continue; }
        let hc = roomCeil;
        let rowDist = ((hc - eye) * proj) / dy;
        if (rowDist > MAXD) { c.fillStyle = fogCol; c.fillRect(0, y, bw, 1.05); continue; }
        const mx = px + dirX * rowDist, mz = pz + dirZ * rowDist;
        const h2 = W.ceilAt(mx, mz);
        if (h2 <= 0) { skyRow(c, cam, y); continue; }
        if (Math.abs(h2 - hc) > 0.4) { hc = h2; rowDist = ((hc - eye) * proj) / dy; if (rowDist > MAXD) { c.fillStyle = fogCol; c.fillRect(0, y, bw, 1.05); continue; } }
        planeRow(c, G, cam, y, dy, rowDist, true, hc);
      }
    }
    _pr.ceil += performance.now() - _pt; _pt = performance.now();

    // ---------- 벽 (DDA 레이캐스팅) ----------
    if (!zbuf || zbuf.length !== bw) zbuf = new Float32Array(bw);
    const extraArr = (W.extraDyn && W.extraDyn.length) ? W.extraDyn : null;
    let extraIdx = null;
    if (extraArr) { extraIdx = new Set(); extraArr.forEach((q) => extraIdx.add(q[1] * W.W + q[0])); }
    const wx0 = Math.floor(px), wz0 = Math.floor(pz);
    for (let x = 0; x < bw; x++) {
      const camX = (2 * (x + 0.5) / bw - 1) * tanHalf;
      const rdx = dirX + rightX * camX, rdz = dirZ + rightZ * camX;
      let mapX = wx0, mapZ = wz0;
      const ddx = rdx === 0 ? 1e30 : Math.abs(1 / rdx), ddz = rdz === 0 ? 1e30 : Math.abs(1 / rdz);
      let stepX, stepZ, sideX, sideZ;
      if (rdx < 0) { stepX = -1; sideX = (px - mapX) * ddx; } else { stepX = 1; sideX = (mapX + 1 - px) * ddx; }
      if (rdz < 0) { stepZ = -1; sideZ = (pz - mapZ) * ddz; } else { stepZ = 1; sideZ = (mapZ + 1 - pz) * ddz; }
      let side = 0, hit = 0, dist = 0, prevX = mapX, prevZ = mapZ, steps = 0;
      while (steps++ < 160) {
        prevX = mapX; prevZ = mapZ;
        if (sideX < sideZ) { sideX += ddx; mapX += stepX; side = 0; }
        else { sideZ += ddz; mapZ += stepZ; side = 1; }
        if (mapX < 0 || mapZ < 0 || mapX >= W.W || mapZ >= W.H) { hit = -1; break; }
        const idx = mapZ * W.W + mapX;
        if (gridArr[idx] === 1) { hit = 1; dist = side === 0 ? sideX - ddx : sideZ - ddz; break; }
        const dr = dynDoor[idx];
        if (dr && (dr.openT == null ? (dr.open ? 1 : 0) : dr.openT) < 0.72) { hit = 2; dist = side === 0 ? sideX - ddx : sideZ - ddz; break; }
        if (extraIdx && extraIdx.has(idx)) { hit = 3; dist = side === 0 ? sideX - ddx : sideZ - ddz; break; }
      }
      if (!hit || hit < 0 || dist <= 0.06) { zbuf[x] = 1e9; continue; }
      zbuf[x] = dist;
      if (dist > MAXD) continue;
      const idxHit = mapZ * W.W + mapX;
      let hc = 3.4, tex = null, tileW = 4.0;
      let doorH = 0;
      if (hit === 1) {
        hc = W.ceilAt(prevX + 0.5, prevZ + 0.5);
        const mat = W.wallMat[idxHit] || 'corridor';
        tex = texWall[mat] || texWall.corridor;
        tileW = (mat === 'poppyroom') ? 2.4 : (mat === 'lobby' || mat === 'reception' || mat === 'gift' || mat === 'maf') ? 6.6 : 4.0;
      } else if (hit === 2) {
        const dr = dynDoor[idxHit];
        hc = W.ceilAt(mapX + 0.5, mapZ + 0.5);
        if (dr.kind === 'vent') { tex = doorCanvas(dr); doorH = 1.8; hc = Math.min(hc, 1.8); tileW = 1.0; }
        else { tex = doorCanvas(dr); doorH = 2.9; tileW = 1.0; }
      } else {
        hc = W.ceilAt(prevX + 0.5, prevZ + 0.5);
        tex = blockTex; tileW = 1.0;
      }
      if (hc <= 0) hc = 3.4;
      if (!tex) { zbuf[x] = 1e9; continue; }
      const inv = proj / dist;
      const yBot = horizon + eye * inv;
      const yTopFull = horizon - (hc - eye) * inv;
      let yTop = yTopFull, drawH = hc;
      if (doorH > 0 && doorH < hc) {
        // 문 위 린텔: 문 높이까지는 문 텍스처, 그 위는 벽 텍스처
        const yDoorTop = horizon - (doorH - eye) * inv;
        drawColumn(c, tex, x, yDoorTop, yBot, doorH, side, px, pz, rdx, rdz, dist, tileW, 0);
        // 린텔
        const mat = W.matAt(mapX + 0.5, mapZ + 0.5);
        const ltex = texWall[mat] || texWall.corridor;
        drawColumn(c, ltex, x, yTopFull, yDoorTop, Math.max(0.3, hc - doorH), side, px, pz, rdx, rdz, dist, 4.0, 0);
        const fa = 1 - Math.pow(1 - U.clamp((dist - FOG_START) / (MAXD - FOG_START), 0, 1), 1.6);
        if (fa > 0.01) { const ya = Math.max(0, Math.floor(yTopFull)), yb = Math.min(bh, Math.ceil(yBot)); if (yb > ya) { c.fillStyle = 'rgba(' + FOG_R + ',' + FOG_G + ',' + FOG_B + ',' + fa.toFixed(3) + ')'; c.fillRect(x, ya, 1, yb - ya); } }
        continue;
      }
      drawColumn(c, tex, x, yTop, yBot, drawH, side, px, pz, rdx, rdz, dist, tileW, 0);
      const fa = 1 - Math.pow(1 - U.clamp((dist - FOG_START) / (MAXD - FOG_START), 0, 1), 1.6);
      if (fa > 0.01) {
        const ya = Math.max(0, Math.floor(yTop)), yb = Math.min(bh, Math.ceil(yBot));
        if (yb > ya) { c.fillStyle = 'rgba(' + FOG_R + ',' + FOG_G + ',' + FOG_B + ',' + fa.toFixed(3) + ')'; c.fillRect(x, ya, 1, yb - ya); }
      }
    }

    // ---------- 스프라이트 (원근 빌보드) ----------
    _pr.wall += performance.now() - _pt; _pt = performance.now();
    const sprites = [], glows = [];
    collectSprites(G, cam, sprites, glows, dt);
    drawSprites(c, sprites);
    _pr.spr += performance.now() - _pt; _pt = performance.now();

    // ---------- 조명 · 안개 ----------
    drawLighting(c, G, cam, glows);
    _pr.light += performance.now() - _pt; _pt = performance.now();

    // ---------- 화면 출력 ----------
    ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
    ctx.globalCompositeOperation = 'source-over';
    ctx.globalAlpha = 1;
    ctx.imageSmoothingEnabled = true;
    try { ctx.imageSmoothingQuality = 'high'; } catch (e) {}
    ctx.drawImage(buf, 0, 0, bw, bh, 0, 0, cssW, cssH);
    // 은은한 색수차 (밝은 가장자리 프린지)
    ctx.globalCompositeOperation = 'lighter';
    const caOff = 1.6 * Math.min(1.5, cssW / 800);
    ctx.globalAlpha = 0.045; ctx.drawImage(buf, 0, 0, bw, bh, caOff, 0, cssW, cssH);
    ctx.globalCompositeOperation = 'source-over'; ctx.globalAlpha = 1;

    // 필름 그레인 (패턴 1회) · 먼지 (스캔라인은 CSS .fx-scan 담당)
    if (grainCanvas) {
      if (!grainPat) grainPat = ctx.createPattern(grainCanvas, 'repeat');
      if (grainPat) { ctx.save(); ctx.globalAlpha = 0.10; ctx.fillStyle = grainPat; ctx.fillRect(0, 0, cssW, cssH); ctx.restore(); }
    }
    for (let i = 0; i < dust.length; i++) {
      const dd = dust[i];
      dd.x += dd.vx * dt; dd.y += dd.vy * dt;
      if (dd.x < 0) dd.x = 1; if (dd.x > 1) dd.x = 0;
      if (dd.y < 0) dd.y = 1; if (dd.y > 1) dd.y = 0;
      ctx.globalAlpha = dd.a; ctx.fillStyle = '#e8e0d0';
      ctx.beginPath(); ctx.arc(dd.x * cssW, dd.y * cssH, dd.r, 0, 6.2832); ctx.fill();
    }
    ctx.globalAlpha = 1;
    // 달리기 속도선
    if (G.isRunning) {
      ctx.save(); ctx.globalCompositeOperation = 'lighter';
      for (let i = 0; i < 12; i++) {
        const a = (i / 12) * 6.2832 + time * 0.4, rr = Math.max(cssW, cssH) * (0.44 + (i % 3) * 0.06);
        const sx = cssW / 2 + Math.cos(a) * rr, sy = cssH / 2 + Math.sin(a) * rr;
        const lx = cssW / 2 + Math.cos(a) * rr * 0.72, ly = cssH / 2 + Math.sin(a) * rr * 0.72;
        ctx.strokeStyle = 'rgba(220,235,255,0.10)'; ctx.lineWidth = 1.6;
        ctx.beginPath(); ctx.moveTo(sx, sy); ctx.lineTo(lx, ly); ctx.stroke();
      }
      ctx.restore();
    }
    if (G.flash && G.flash > 0) { ctx.fillStyle = 'rgba(255,255,255,' + Math.min(0.85, G.flash) + ')'; ctx.fillRect(0, 0, cssW, cssH); }

    // 1인칭 그랩팩 손 · 케이블
    _pr.out += performance.now() - _pt; _pt = performance.now();
    drawViewHands(ctx, G, cam);
    // 동료 태그 · 말풍선 · 목표 화살표
    drawScreenMarkers(ctx, G, cam);
    _pr.hands += performance.now() - _pt;
  }

  function skyRow(c, cam, y) {
    // 외부(캣워크) — 밤하늘 그라데이션 + 안개
    const t = U.clamp(y / Math.max(1, cam.horizon), 0, 1);
    const r = Math.round(8 + t * 22), g = Math.round(12 + t * 26), b = Math.round(22 + t * 34);
    c.fillStyle = 'rgb(' + r + ',' + g + ',' + b + ')';
    c.fillRect(0, y, cam.bw, 1.05);
    if (t < 0.35) { // 별 몇 점
      const n = ((y * 7919 + 13) % 53);
      if (n < 4) { c.fillStyle = 'rgba(200,220,255,0.5)'; c.fillRect((y * 131 + n * 197) % cam.bw, y, 1.4, 1.4); }
    }
  }

  function floorOrCarpet(x, z) {
    for (let i = 0; i < carpetRects.length; i++) {
      const r = carpetRects[i];
      if (x > r.x0 && x < r.x1 && z > r.z0 && z < r.z1) return '@carpet';
    }
    return W.matAt(x, z);
  }

  // 바닥/천장 가로 행 하나를 원근 텍스처(패턴 + 아핀 변환)로 채운다
  function planeRow(c, G, cam, y, dy, rowDist, isCeil, hc) {
    const bx2 = cam.bw, px = cam.px, pz = cam.pz, dirX = cam.dirX, dirZ = cam.dirZ, rightX = cam.rightX, rightZ = cam.rightZ, tanHalf = cam.tanHalf;
    const T = tanHalf * rowDist;
    const Ax = px + dirX * rowDist - rightX * T, Bx = 2 * rightX * T / bx2;
    const Az = pz + dirZ * rowDist - rightZ * T, Bz = 2 * rightZ * T / bx2;
    const dRowDy = isCeil ? (rowDist / dy) : (-rowDist / dy);
    const step = 14;
    let runStart = 0, runMat = null;
    const X0 = Math.floor(cam.px), Z0 = Math.floor(cam.pz);
    // 먼저 행 중앙의 재질로 시작해 좌→우 로 바뀌는 곳마다 분할
    for (let x = 0; x <= bx2; x += step) {
      const xs = Math.min(bx2, x + step * 0.5);
      const wx = Ax + Bx * xs, wz = Az + Bz * xs;
      const mat = isCeil ? (W.matAt(wx, wz) || 'corridor') : floorOrCarpet(wx, wz);
      if (runMat === null) { runMat = mat; runStart = 0; continue; }
      if (mat !== runMat) {
        fillPlaneRun(c, y, runStart, x, runMat, Ax, Bx, Az, Bz, dRowDy, bx2, tanHalf, dirX, dirZ, rightX, rightZ, isCeil, rowDist, hc);
        runStart = x; runMat = mat;
      }
    }
    fillPlaneRun(c, y, runStart, bx2, runMat, Ax, Bx, Az, Bz, dRowDy, bx2, tanHalf, dirX, dirZ, rightX, rightZ, isCeil, rowDist, hc);
    // 안개 · 천장 어둡기
    const fogA = 1 - Math.pow(1 - U.clamp((rowDist - FOG_START) / (MAXD - FOG_START), 0, 1), 1.6);
    if (isCeil) { c.fillStyle = 'rgba(0,0,0,0.46)'; c.fillRect(0, y, bx2, 1.05); }
    if (fogA > 0.012) { c.fillStyle = 'rgba(' + FOG_R + ',' + FOG_G + ',' + FOG_B + ',' + fogA.toFixed(3) + ')'; c.fillRect(0, y, bx2, 1.05); }
  }

  function fillPlaneRun(c, y, x0, x1, mat, Ax, Bx, Az, Bz, dRowDy, bw2, tanHalf, dirX, dirZ, rightX, rightZ, isCeil, rowDist, hc) {
    if (x1 - x0 < 0.5) return;
    let pat, K;
    if (mat === '@carpet') { pat = patCarpet; K = 128 / 3.4; }
    else if (isCeil) {
      // toy 구역 천장은 타일, 그 외에는 벽 재질
      const cxr = Ax + Bx * ((x0 + x1) / 2), czr = Az + Bz * ((x0 + x1) / 2);
      const xi = Math.floor(cxr), zi = Math.floor(czr);
      const toy = (xi >= 0 && zi >= 0 && xi < W.W && zi < W.H && toyCeilMask[zi * W.W + xi]);
      if (toy) { pat = patToyCeil; K = 128 / 2.6; }
      else { pat = patWall[mat] || patWall.corridor; K = 128 / 3.2; }
    } else { pat = patFloor[mat] || patFloor.corridor; K = 128 / 2.0; }
    if (!pat) return;
    const xm = (x0 + x1) / 2;
    const camXm = (2 * xm / bw2 - 1) * tanHalf;
    const dudx = Bx * K, dvdx = Bz * K;
    const dudy = (dirX + rightX * camXm) * dRowDy * K, dvdy = (dirZ + rightZ * camXm) * dRowDy * K;
    const det = dudx * dvdy - dudy * dvdx;
    if (Math.abs(det) < 1e-12) return;
    const u0 = (Ax + Bx * xm) * K, v0 = (Az + Bz * xm) * K;
    const a = dvdy / det, cc = -dudy / det, b = -dvdx / det, d = dudx / det;
    const e = xm - a * u0 - cc * v0, f = (y + 0.5) - b * u0 - d * v0;
    setPat(pat, a, b, cc, d, e, f);
    c.fillStyle = pat;
    c.fillRect(x0, y, x1 - x0 + 0.4, 1.1);
  }

  // 벽 한 열 그리기 (텍스처 스트립)
  function drawColumn(c, tex, x, yTop, yBot, hc, side, px, pz, rdx, rdz, dist, tileW, doorH) {
    const colH = yBot - yTop;
    if (colH < 0.4) return;
    const yA0 = Math.max(0, Math.floor(yTop)), yB0 = Math.min(bh, Math.ceil(yBot));
    if (yB0 <= yA0) return;
    const texW = tex.width, texH = tex.height;
    // 가로 텍스처 좌표 — 벽면을 따라가는 월드 좌표(연속적)
    let tc = side === 0 ? (pz + dist * rdz) : (px + dist * rdx);
    let u = tc / tileW; u -= Math.floor(u);
    const srcX = Math.min(texW - 1, Math.floor(u * texW));
    const tiles = Math.max(1, Math.round(hc / 3.2));
    const tileHpx = colH / tiles;
    for (let k = 0; k < tiles; k++) {
      const tA = yTop + k * tileHpx, tB = tA + tileHpx;
      const cA = Math.max(yA0, tA), cB = Math.min(yB0, tB);
      if (cB <= cA) continue;
      const sy0 = (cA - tA) / tileHpx * texH, sy1 = (cB - tA) / tileHpx * texH;
      if (sy1 - sy0 < 0.15) continue;
      c.drawImage(tex, srcX, sy0, 1, sy1 - sy0, x, cA, 1.05, cB - cA + 0.06);
    }
  }

  // ---------- 스프라이트 그리기 (z-버퍼 열 클리핑) ----------
  function drawSprites(c, list) {
    list.sort(function (a, b) { return b.depth - a.depth; });
    for (let i = 0; i < list.length; i++) {
      const s = list[i];
      if (s.depth < 0.28 || s.depth > MAXD) continue;
      const sx = bw / 2 + (s.lat / s.depth) * s.proj;
      const wpx = Math.max(1.5, s.w * s.proj / s.depth);
      const hpx = s.h * s.proj / s.depth;
      if (sx + wpx / 2 < 0 || sx - wpx / 2 > bw) continue;
      const yBot = s.horizon + (s.eye - s.yBase) * s.proj / s.depth;
      const yTop = yBot - hpx;
      if (yBot < 0 || yTop > bh) continue;
      const x0 = sx - wpx / 2, x1 = sx + wpx / 2;
      const xa = Math.max(0, Math.floor(x0)), xb = Math.min(bw, Math.ceil(x1));
      const tw = s.tex.width, th = s.tex.height;
      const fogA = 1 - Math.pow(1 - U.clamp((s.depth - FOG_START) / (MAXD - FOG_START), 0, 1), 1.6);
      const al = Math.min(1, (s.alpha == null ? 1 : s.alpha) * (1 - fogA));
      if (al <= 0.02) continue;
      let run0 = -1;
      for (let x = xa; x <= xb; x++) {
        const vis = x < xb && zbuf[x] > s.depth - 0.08;
        if (vis) { if (run0 < 0) run0 = x; }
        else if (run0 >= 0) {
          const sw0 = U.clamp((run0 - x0) / wpx * tw, 0, tw), sw1 = U.clamp((x - x0) / wpx * tw, 0, tw);
          if (sw1 - sw0 > 0.01) { c.globalAlpha = al; c.drawImage(s.tex, sw0, 0, sw1 - sw0, th, run0, yTop, x - run0, hpx); }
          run0 = -1;
        }
      }
      c.globalAlpha = 1;
    }
  }

  // ---------- 조명 ----------
  function drawLighting(c, G, cam, glows) {
    const p = G.player;
    const px = cam.px, pz = cam.pz;
    const room = W.roomAt(px, pz);
    const amb = room.amb == null ? 0.4 : room.amb;
    const dk = U.clamp((G.powerOut ? 0.86 : (0.9 - amb * 0.78)) * (1.5 - 0.5 * bright), 0.1, 0.94);
    const cxL = bw / 2, cyL = bh * 0.5 + (cam.horizon - bh * 0.5) * 0.35;
    const g = c.createRadialGradient(cxL, cyL, Math.min(bw, bh) * 0.08, cxL, cyL, Math.max(bw, bh) * 0.64);
    g.addColorStop(0, 'rgba(4,5,8,' + (dk * 0.42).toFixed(3) + ')');
    g.addColorStop(0.42, 'rgba(4,5,8,' + (dk * 0.78).toFixed(3) + ')');
    g.addColorStop(1, 'rgba(3,4,6,' + dk.toFixed(3) + ')');
    c.fillStyle = g; c.fillRect(0, 0, bw, bh);

    c.globalCompositeOperation = 'lighter';
    // 램프 빛풀 + 볼류메트릭 빛기둥
    const proj = cam.proj, horizon = cam.horizon, eye = cam.eye;
    for (let i = 0; i < W.lamps.length; i++) {
      const l = W.lamps[i];
      const dx = l.x - px, dz = l.z - pz;
      const d2 = dx * dx + dz * dz;
      const range = (l.r || 10) + 9;
      if (d2 > range * range) continue;
      const depth = dx * cam.dirX + dz * cam.dirZ;
      const lat = dx * cam.rightX + dz * cam.rightZ;
      let inten = (l.i == null ? 1 : l.i) * (1 - Math.sqrt(d2) / range) * (G.powerOut ? 0.12 : 1);
      if (l.flick) { const n = Math.sin(time * 13 + l.x) * Math.sin(time * 7.3 + l.z); if (n > 0.55) inten *= 0.22 + Math.random() * 0.3; }
      if (inten <= 0.012) continue;
      let sx, sy;
      if (depth > 0.5) { sx = bw / 2 + (lat / depth) * proj; sy = horizon - ((l.y || 3) - eye) * proj / depth; }
      else { sx = lat >= 0 ? bw * 1.15 : -bw * 0.15; sy = horizon - bh * 0.08; inten *= 0.5; }
      const rr = U.clamp(Math.min(l.r || 10, 12) * proj / Math.max(1.4, Math.abs(depth)) * 0.55, 16, Math.max(bw, bh) * 0.62);
      const col = l.c || [1, 0.9, 0.7];
      const Rr = Math.round(col[0] * 255), Gg = Math.round(col[1] * 255), Bb = Math.round(col[2] * 255);
      const bigRoom = (l.room === 'lobby' || l.room === 'maf' || l.room === 'storage');
      const kL = bigRoom ? 0.26 : 1;
      const gr = c.createRadialGradient(sx, sy, 0, sx, sy, rr);
      gr.addColorStop(0, 'rgba(' + Rr + ',' + Gg + ',' + Bb + ',' + (0.24 * inten * kL).toFixed(3) + ')');
      gr.addColorStop(0.45, 'rgba(' + Rr + ',' + Gg + ',' + Bb + ',' + (0.08 * inten * kL).toFixed(3) + ')');
      gr.addColorStop(1, 'rgba(' + Rr + ',' + Gg + ',' + Bb + ',0)');
      c.fillStyle = gr; c.fillRect(sx - rr, sy - rr, rr * 2, rr * 2);
      if (depth > 0.9 && !bigRoom && l.room !== 'vent' && l.y < 5.8) {
        const beamH = Math.min(rr * 1.5, bh * 0.95);
        const lg = c.createLinearGradient(0, sy, 0, sy + beamH);
        lg.addColorStop(0, 'rgba(' + Rr + ',' + Gg + ',' + Bb + ',' + (0.16 * inten).toFixed(3) + ')');
        lg.addColorStop(1, 'rgba(' + Rr + ',' + Gg + ',' + Bb + ',0)');
        c.fillStyle = lg;
        c.beginPath(); c.moveTo(sx - rr * 0.10, sy); c.lineTo(sx + rr * 0.10, sy);
        c.lineTo(sx + rr * 0.75, sy + beamH); c.lineTo(sx - rr * 0.75, sy + beamH); c.closePath(); c.fill();
      }
    }
    // 손전등 빛 원뿔
    if (G.flashlightOn) {
      const fy = horizon + bh * 0.1;
      const fg = c.createRadialGradient(bw / 2, fy, 0, bw / 2, fy, bh * 0.98);
      fg.addColorStop(0, 'rgba(255,238,200,0.17)');
      fg.addColorStop(0.34, 'rgba(255,232,190,0.10)');
      fg.addColorStop(0.68, 'rgba(255,225,180,0.035)');
      fg.addColorStop(1, 'rgba(255,225,180,0)');
      c.fillStyle = fg; c.fillRect(0, 0, bw, bh);
      const fg2 = c.createRadialGradient(bw / 2, horizon + bh * 0.05, 0, bw / 2, horizon + bh * 0.05, bh * 0.5);
      fg2.addColorStop(0, 'rgba(255,246,220,0.10)'); fg2.addColorStop(1, 'rgba(255,246,220,0)');
      c.fillStyle = fg2; c.fillRect(0, 0, bw, bh);
    }
    // 아이템 · 발광 소품 후광
    if (glows) {
      for (let i = 0; i < glows.length; i++) {
        const gl = glows[i];
        const dx = gl.x - px, dz = gl.z - pz;
        const depth = dx * cam.dirX + dz * cam.dirZ;
        if (depth < 0.4 || depth > 22) continue;
        const lat = dx * cam.rightX + dz * cam.rightZ;
        const sx = bw / 2 + (lat / depth) * proj;
        const sy = horizon - ((gl.y || 1) - eye) * proj / depth;
        const rr = U.clamp((gl.r || 1.4) * proj / depth, 4, bw * 0.8);
        if (sx < -rr || sx > bw + rr || sy < -rr || sy > bh + rr) continue;
        const a = (gl.a == null ? 0.4 : gl.a) * (gl.pulse == null ? 1 : (0.65 + 0.35 * Math.sin(time * 3 + gl.x * 1.7)));
        const gr = c.createRadialGradient(sx, sy, 0, sx, sy, rr);
        const Rr = (gl.c[0] * 255) | 0, Gg = (gl.c[1] * 255) | 0, Bb = (gl.c[2] * 255) | 0;
        gr.addColorStop(0, 'rgba(' + Rr + ',' + Gg + ',' + Bb + ',' + a.toFixed(3) + ')');
        gr.addColorStop(0.4, 'rgba(' + Rr + ',' + Gg + ',' + Bb + ',' + (a * 0.35).toFixed(3) + ')');
        gr.addColorStop(1, 'rgba(' + Rr + ',' + Gg + ',' + Bb + ',0)');
        c.fillStyle = gr; c.fillRect(sx - rr, sy - rr, rr * 2, rr * 2);
      }
    }
    c.globalCompositeOperation = 'source-over';
    // 위험 시 붉은 비네트
    if (G.danger > 0.01) {
      const rg = c.createRadialGradient(bw / 2, bh / 2, Math.min(bw, bh) * 0.2, bw / 2, bh / 2, Math.max(bw, bh) * 0.7);
      rg.addColorStop(0, 'rgba(120,0,0,0)'); rg.addColorStop(1, 'rgba(150,0,0,' + (0.6 * G.danger).toFixed(3) + ')');
      c.fillStyle = rg; c.fillRect(0, 0, bw, bh);
    }
  }

  /* ================= 스프라이트 수집 ================= */
  function addSprite(list, cam, x, z, tex, w, h, yBase, extra) {
    if (!tex) return null;
    const dx = x - cam.px, dz = z - cam.pz;
    const depth = dx * cam.dirX + dz * cam.dirZ;
    if (depth < 0.18 || depth > MAXD + 3) return null;
    const lat = dx * cam.rightX + dz * cam.rightZ;
    const s = { x: x, z: z, tex: tex, w: w, h: h, yBase: yBase || 0, depth: depth, lat: lat, proj: cam.proj, horizon: cam.horizon, eye: cam.eye, alpha: extra && extra.alpha };
    list.push(s);
    return s;
  }
  function addGlow(glows, x, y, z, r, col, a, pulse) { glows.push({ x: x, y: y, z: z, r: r, c: col, a: a, pulse: pulse }); }

  const NODE_TEX = {};
  function collectSprites(G, cam, sprites, glows, dt) {
    // ---- 허기 워기 동상 ----
    if (!G.statueGone) {
      addSprite(sprites, cam, 48, 44, paintSprite('statue', 3.6, 8.4, (g, w, h) => paintHuggy(g, w, h, false, false), 44), 3.6, 8.4, 1.06);
      addGlow(glows, 48, 5.2, 44, 4.2, [1.0, 0.9, 0.72], 0.10, false);
    }
    // ---- 허기 추격 본체 ----
    if (G.huggy && G.huggy.active) {
      const h = G.huggy;
      const ceil = W.ceilAt(h.x, h.z) || 4;
      const fit = U.clamp((ceil - 0.3) / 6.2, 0.32, 1);
      const rage = h.mode === 'chase';
      const tex = paintSprite('huggy' + (rage ? 'R' : 'W'), 5.0, 6.2, (g, w, hh) => paintHuggy(g, w, hh, true, rage), 44);
      addSprite(sprites, cam, h.x, h.z, tex, 5.0 * fit, 6.2 * fit, h.y || 0);
      addGlow(glows, h.x, (h.y || 0) + 4.4 * fit, h.z, 2.4 * fit, rage ? [1.0, 0.22, 0.16] : [0.4, 0.6, 1.0], rage ? 0.3 : 0.12, true);
    }
    // ---- 동료 ----
    const allies = G.allies || [];
    for (let i = 0; i < allies.length; i++) {
      const a = allies[i];
      if (a.state === 'down') {
        addSprite(sprites, cam, a.x, a.z, paintSprite('allyDown', 1.5, 0.5, (g, w, h) => paintAlly(g, w, h, a.color, true), 64), 1.5, 0.5, (a.y || 0) + 0.05);
      } else {
        addSprite(sprites, cam, a.x, a.z, paintSprite('ally|' + (a.color || '#6a7a9a'), 0.72, 1.8, (g, w, h) => paintAlly(g, w, h, a.color || '#6a7a9a', false), 72), 0.72, 1.8, a.y || 0);
        addGlow(glows, a.x, (a.y || 0) + 1.25, a.z, 1.0, [1.0, 0.9, 0.7], 0.14, false);
      }
    }
    // ---- 아이템 노드 ----
    for (let i = 0; i < W.nodes.length; i++) {
      const n = W.nodes[i];
      if (n.taken || n.hidden) continue;
      if (n.kind === 'toy' && !G.toyMade) continue;
      let tex = null, w = 0.55, h = 0.55, col = null;
      if (n.kind === 'tape') { const tc = { green: [0.42, 0.94, 0.63], blue: [0.42, 0.66, 1.0], yellow: [0.94, 0.82, 0.38], pink: [1.0, 0.56, 0.75], gray: [0.78, 0.8, 0.84] }[n.color] || [0.8, 0.8, 0.8]; tex = paintSprite('node|tape|' + n.color, 0.62, 0.44, (g, ww, hh) => paintTape(g, ww, hh, n.color || 'gray'), 96); w = 0.62; h = 0.44; col = tc; }
      else if (n.kind === 'fuse') { tex = paintSprite('node|fuse', 0.36, 0.46, (g, ww, hh) => paintFuse(g, ww, hh), 96); w = 0.36; h = 0.5; col = [0.42, 0.94, 1.0]; }
      else if (n.kind === 'grabpack') { const hd = n.hand === 'red' ? 'red' : 'blue'; tex = paintSprite('node|gp|' + hd, 0.5, 0.5, (g, ww, hh) => paintMiniHand(g, ww, hh, hd), 96); w = 0.5; h = 0.5; col = hd === 'red' ? [1.0, 0.42, 0.46] : [0.42, 0.68, 1.0]; }
      else if (n.kind === 'key') { tex = paintSprite('node|key', 0.5, 0.4, (g, ww, hh) => paintKey(g, ww, hh), 96); w = 0.55; h = 0.42; col = [0.95, 0.84, 0.4]; }
      else if (n.kind === 'toy') { tex = paintSprite('node|toy', 0.8, 0.95, (g, ww, hh) => paintToy(g, ww, hh), 96); w = 0.8; h = 0.95; col = [1.0, 0.8, 0.35]; }
      if (tex) {
        const yc = n.y == null ? 1.1 : n.y;
        addSprite(sprites, cam, n.x, n.z, tex, w, h, yc - h * 0.5);
        if (col) addGlow(glows, n.x, yc, n.z, 1.1, col, 0.42, true);
      }
    }
    // ---- 프롭 ----
    for (let i = 0; i < W.props.length; i++) {
      const p = W.props[i];
      if (p.t === 'statue') continue;
      const es = propEntries(p, G);
      for (let k = 0; k < es.length; k++) {
        const e = es[k];
        addSprite(sprites, cam, p.x + (e.dx || 0), p.z + (e.dz || 0), e.tex, e.w, e.h, e.yBase, e);
      }
      if (p.t === 'pinkLight') addGlow(glows, p.x, p.y || 3.6, p.z, 3.4, [1.0, 0.45, 0.6], 0.4, true);
      else if (p.t === 'hangingLamp') { const l = p.col || [1, 0.9, 0.7]; addGlow(glows, p.x, p.y || 4.4, p.z, 2.2, l, 0.24, false); }
      else if (p.t === 'sensorPanel') {
        const node = p.node ? W.node(p.node) : null;
        let done = !!(node && node.used);
        const col = done ? [0.18, 0.9, 0.55] : (p.hand === 'red' ? [1.0, 0.42, 0.46] : [0.38, 0.68, 1.0]);
        addGlow(glows, p.x, p.y || 1.5, p.z, 1.0, col, 0.4, true);
      }
    }
  }

  /* ================= 프롭 → 스프라이트 ================= */
  function propEntries(p, G) {
    const t = p.t;
    const y = p.y;
    switch (t) {
      case 'poster': {
        const w = p.w || 1.5, h = p.h || 2.0;
        return [{ tex: rawSprite('poster|' + (p.kind || 'playtime')), w: w, h: h, yBase: (y != null ? y : 2.0) - h * 0.5 }];
      }
      case 'postersRow': {
        const kinds = p.kinds || ['huggy', 'poppy', 'boogie'];
        const n = kinds.length, gap = p.gap || 1.8, w = p.w || 1.5, h = p.h || 2.0, yy = y != null ? y : 2.2;
        const out = [];
        const rot = p.rot || 0;
        for (let i = 0; i < n; i++) {
          const off = (i - (n - 1) / 2) * gap;
          out.push({ tex: rawSprite('poster|' + kinds[i]), w: w, h: h, yBase: yy - h * 0.5, dx: Math.cos(rot) * off, dz: -Math.sin(rot) * off });
        }
        return out;
      }
      case 'sign': {
        const w = p.w || 4, h = p.h || 1.2;
        const key = 'sign|' + (p.text || '') + '|' + (p.sub || '') + '|' + (p.bg || '') + '|' + (p.fg || '');
        const tex = rawSprite(key, () => Art.sign(p.text || '', { w: 512, h: Math.round(512 * h / w), sub: p.sub, bg: p.bg, fg: p.fg, size: Math.min(120, Math.floor(470 / Math.max(4, (p.text || '').length * 0.62))) }));
        return [{ tex: tex, w: w, h: h, yBase: (y != null ? y : 3.4) - h * 0.5 }];
      }
      case 'doorSign': { const tex = rawSprite('dsign|' + (p.text || ''), () => Art.sign(p.text || 'POWER', { w: 384, h: 160, bg: '#2a1a12', fg: '#f0d090', size: 92 })); return [{ tex: tex, w: 1.6, h: 0.66, yBase: (y || 2.4) - 0.33 }]; }
      case 'priceSign': { const tex = rawSprite('psign|' + (p.text || ''), () => Art.sign(p.text || '', { w: 256, h: 96, bg: '#f2e6c8', fg: '#7a2222', size: 52 })); return [{ tex: tex, w: 1.25, h: 0.47, yBase: (y || 1.6) - 0.23 }]; }
      case 'signNBM': return [{ tex: rawSprite('poster|nobody'), w: 3.2, h: 1.6, yBase: (y || 2.6) - 0.8 }];
      case 'bannerHang': { const tex = rawSprite('welcome', () => Art.sign('WELCOME BACK', { w: 768, h: 256, sub: 'WE MISSED YOU', bg: '#8a1f24', fg: '#f6e6c4', size: 96 })); return [{ tex: tex, w: 6.2, h: 2.0, yBase: (y || 7) - 1.0 }]; }
      case 'hangingSign': { const w = p.w || 12, h = p.h || 3.75; return [{ tex: rawSprite('boardsign', () => Art.boardSign()), w: w, h: h, yBase: (y || 10.3) - h * 0.5 }]; }
      case 'archPanel': { const w = p.w || 3.6, h = p.h || 4.4; const tex = rawSprite('arch|' + (p.text || '') + '|' + (p.kind || 0) + '|' + (p.col || ''), () => Art.archPanel(p.text || '', p.kind || 0, p.col || '#c8342f')); return [{ tex: tex, w: w, h: h, yBase: (y != null ? y : 4.5) - h * 0.5 }]; }
      case 'graffiti': { const w = p.w || 2.4, h = p.h || 1.2; const tex = rawSprite('graf|' + (p.text || '') + '|' + (p.col || ''), () => Art.graffiti(p.text || 'RUN', p.col || 'rgba(230,220,200,0.85)')); return [{ tex: tex, w: w, h: h, yBase: (y || 2.3) - h * 0.5 }]; }
      case 'muralWall': { const w = p.w || 12, h = p.h || 7.5; const k = p.kind === 'right' ? 1 : 0; const tex = rawSprite('mural|' + k, () => (k ? Art.poppyMural(0) : Art.playtimeMural())); return [{ tex: tex, w: w, h: h, yBase: (y || 7.2) - h * 0.5 }]; }
      case 'flowerMural': return [{ tex: rawSprite('flowermural', () => paintFlowerMural()), w: 3.2, h: 3.2, yBase: 1.2 }];
      case 'blockLetter': { const s2 = (p.s || 1.1); const ch = p.letter || 'G'; return [{ tex: paintSprite('letter|' + ch, s2, s2, (g, w, h) => paintLetterBlock(g, w, h, ch), 96), w: s2, h: s2, yBase: y || 0 }]; }
      case 'woodWallPanel': return [{ tex: rawSprite('woodwall', () => paintWoodPanel()), w: p.w || 12, h: 3.0, yBase: 0 }];

      case 'statuePlinth': { const w = p.w || 6.4, h = p.h || 1.0; return [{ tex: paintSprite('plinth', w, h, (g, cw, ch) => paintPlinth(g, cw, ch), 72), w: w, h: h, yBase: 0 }]; }
      case 'desk': case 'counterLong': case 'secDesk': { const w = p.w || 3, h = p.h || 1.12, d = p.d || 1.4; return [{ tex: paintSprite('desk|' + w + '|' + h + '|' + (t === 'secDesk' ? 's' : 'w'), w, h, (g, cw, ch) => paintDesk(g, cw, ch, t === 'secDesk' ? '#3c4550' : '#6a4a2c'), 64), w: w, h: h, yBase: 0 }]; }
      case 'deskBack': { const w = p.w || 3.6, h = p.h || 1.6; return [{ tex: paintSprite('desk|' + w + '|' + h + '|w', w, h, (g, cw, ch) => paintDesk(g, cw, ch, '#5c4128'), 64), w: w, h: h, yBase: 0 }]; }
      case 'giftCounter': { const w = p.w || 8, h = 1.15; return [{ tex: paintSprite('desk|' + w + '|' + h + '|s', w, h, (g, cw, ch) => paintDesk(g, cw, ch, '#3f4e63'), 64), w: w, h: h, yBase: 0 }]; }
      case 'bench': { const w = p.w || 3.2; return [{ tex: paintSprite('bench|' + w, w, 0.95, (g, cw, ch) => paintBench(g, cw, ch), 72), w: w, h: 0.95, yBase: 0 }]; }
      case 'chair': return [{ tex: paintSprite('chair', 0.62, 0.95, (g, w, h) => paintChair(g, w, h), 100), w: 0.62, h: 0.95, yBase: 0 }];
      case 'plant': return [{ tex: paintSprite('plant', 0.85, 1.35, (g, w, h) => paintPlant(g, w, h), 80), w: 0.85, h: 1.35, yBase: 0 }];
      case 'trash': return [{ tex: paintSprite('trash', 0.6, 0.85, (g, w, h) => paintTrash(g, w, h), 96), w: 0.6, h: 0.85, yBase: 0 }];
      case 'barrel': return [{ tex: paintSprite('barrel', 0.9, 1.15, (g, w, h) => paintBarrel(g, w, h), 80), w: 0.9, h: 1.15, yBase: 0 }];
      case 'crateStack': return [{ tex: paintSprite('crates', 1.5, 1.9, (g, w, h) => paintCrates(g, w, h, p.s || 1), 64), w: 1.5 * (p.s || 1), h: 1.9 * (p.s || 1), yBase: 0 }];
      case 'palletStack': return [{ tex: paintSprite('pallets', 1.5, 1.3, (g, w, h) => paintPallets(g, w, h), 64), w: 1.5 * (p.s || 1), h: 1.3 * (p.s || 1), yBase: 0 }];
      case 'huggyBox': { const w = p.w || 1.05, h = p.h || 1.0; return [{ tex: paintSprite('huggybox|' + w, w, h, (g, cw, ch) => paintHuggyBox(g, cw, ch), 80), w: w, h: h, yBase: 0 }]; }
      case 'locker': return [{ tex: paintSprite('locker', 0.95, 1.95, (g, w, h) => paintLocker(g, w, h), 72), w: 0.95, h: 1.95, yBase: 0 }];
      case 'shelfWall': { const w = p.w || 4; return [{ tex: paintSprite('shelfwall|' + w, w, 2.5, (g, cw, ch) => paintShelf(g, cw, ch, 3), 56), w: w, h: 2.5, yBase: 0 }]; }
      case 'shelfSmall': return [{ tex: paintSprite('shelfsm', 1.3, 1.7, (g, w, h) => paintShelf(g, w, h, 2), 72), w: 1.3, h: 1.7, yBase: 0 }];
      case 'toyShelf': return [{ tex: paintSprite('toyshelf', 1.9, 2.3, (g, w, h) => paintShelf(g, w, h, 3, true), 64), w: 1.9, h: 2.3, yBase: 0 }];
      case 'yvfShelf': return [{ tex: paintSprite('yvfshelf', 2.4, 2.6, (g, w, h) => paintShelf(g, w, h, 3), 56), w: 2.4, h: 2.6, yBase: 0 }];
      case 'vcrStand': return [{ tex: paintSprite('vcrstand', 0.95, 0.95, (g, w, h) => paintVcrStand(g, w, h), 96), w: 0.95, h: 0.95, yBase: 0 }];
      case 'vcrOld': return [{ tex: paintSprite('vcrold', 0.7, 0.55, (g, w, h) => paintVcrStand(g, w, h), 96), w: 0.7, h: 0.55, yBase: 0 }];
      case 'displayStand': return [{ tex: paintSprite('display', 0.95, 1.75, (g, w, h) => paintDisplayStand(g, w, h), 80), w: 0.95, h: 1.75, yBase: 0 }];
      case 'monitorBank': return [{ tex: paintSprite('monitorbank', 3.2, 2.3, (g, w, h) => paintMonitorBank(g, w, h), 60), w: 3.2, h: 2.3, yBase: 0 }];
      case 'monitorWall': return [{ tex: paintSprite('monitorwall', 3.6, 2.4, (g, w, h) => paintMonitorBank(g, w, h), 60), w: 3.6, h: 2.4, yBase: 0 }];
      case 'generator': return [{ tex: paintSprite('generator', 2.5, 1.9, (g, w, h) => paintGenerator(g, w, h), 64), w: 2.5, h: 1.9, yBase: 0 }];
      case 'cableSpool': return [{ tex: paintSprite('spool', 1.3, 1.25, (g, w, h) => paintSpool(g, w, h), 72), w: 1.3, h: 1.25, yBase: 0 }];
      case 'poleStand': { const on = !!(G.poles && G.poles[p.x.toFixed(1)]); return [{ tex: paintSprite('pole|' + (on ? 1 : 0) + (G.powerOut ? 'o' : ''), 0.7, 2.3, (g, w, h) => paintPole(g, w, h, on, G.powerOut), 72), w: 0.7, h: 2.3, yBase: 0 }]; }
      case 'sensorPanel': {
        const node = p.node ? W.node(p.node) : null;
        let prog = 0, active = false;
        if (node) {
          const side = node.hand === 'R' ? 'R' : 'L';
          const hd = G.hands && G.hands[side];
          if (hd && hd.state === 'attached' && hd.node === node) { active = true; prog = U.clamp((hd.holdT || 0) / (node.hold || 1), 0, 1); }
          else if (node.used) prog = 1;
        }
        const step = prog >= 1 ? 10 : Math.floor(prog * 9);
        const key = 'sensor|' + (p.hand || 'blue') + '|' + step + '|' + (active ? 1 : 0);
        const tex = paintSprite(key, 0.95, 0.95, (g, w, h) => paintSensorPanel(g, w, h, p.hand || 'blue', prog, active), 96);
        return [{ tex: tex, w: 0.95, h: 0.95, yBase: (y != null ? y : 1.5) - 0.475 }];
      }
      case 'panel': return [{ tex: paintSprite('panel', 0.95, 0.8, (g, w, h) => paintPanelBox(g, w, h, 'rgba(90,160,255,0.75)'), 96), w: 0.95, h: 0.8, yBase: (y != null ? y : 1.4) - 0.4 }];
      case 'socketPlate': return [{ tex: paintSprite('socket', 0.85, 1.05, (g, w, h) => paintPanelBox(g, w, h, 'rgba(90,255,150,0.8)'), 96), w: 0.85, h: 1.05, yBase: 1.25 }];
      case 'breakerPanel': return [{ tex: paintSprite('breaker', 1.0, 1.4, (g, w, h) => paintBreaker(g, w, h), 88), w: 1.0, h: 1.4, yBase: 1.3 }];
      case 'console': return [{ tex: paintSprite('console', 1.5, 1.05, (g, w, h) => paintConsole(g, w, h, G.consoleOn), 80), w: 1.5, h: 1.05, yBase: 0 }];
      case 'leverBank': { const lv = (G.levers || []).map((v) => (v ? 1 : 0)).join(''); return [{ tex: paintSprite('levers|' + lv, 2.3, 1.35, (g, w, h) => paintLevers(g, w, h, G.levers || []), 72), w: 2.3, h: 1.35, yBase: 0 }]; }
      case 'mafMachine': { const w = p.w || 8, h = p.h || 4.4; return [{ tex: paintSprite('mafmachine|' + w, w, h, (g, cw, ch) => paintMafMachine(g, cw, ch), 48), w: w, h: h, yBase: 0 }]; }
      case 'mafTank': return [{ tex: paintSprite('maftank', 2.8, 3.1, (g, w, h) => paintMafTank(g, w, h), 56), w: 2.8, h: 3.1, yBase: 0 }];
      case 'scannerGate': return [{ tex: paintSprite('scannergate', 1.9, 2.7, (g, w, h) => paintScannerGate(g, w, h, G.powerOut), 72), w: 1.9, h: 2.7, yBase: 0 }];
      case 'turnstile': return [{ tex: paintSprite('turnstile', 3.2, 1.15, (g, w, h) => paintTurnstile(g, w, h), 72), w: 3.2, h: 1.15, yBase: 0 }];
      case 'glassCase': { const open = !!G.caseOpen; return [{ tex: paintSprite('glasscase|' + (open ? 1 : 0), 2.2, 2.7, (g, w, h) => paintGlassCase(g, w, h, open), 72), w: 2.2, h: 2.7, yBase: 0 }]; }
      case 'poppyDoll': { const open = !!G.poppyAwake; return [{ tex: rawSprite('poppydoll|' + (open ? 1 : 0), () => paintPoppyDoll(open)), w: 1.5, h: 1.7, yBase: 0.95 }]; }
      case 'dollhouse': return [{ tex: paintSprite('dollhouse', 2.9, 2.7, (g, w, h) => paintDollhouse(g, w, h), 64), w: 2.9, h: 2.7, yBase: 0 }];
      case 'pillow': return [{ tex: paintSprite('pillow', 0.95, 0.45, (g, w, h) => paintPillow(g, w, h), 96), w: 0.95, h: 0.45, yBase: 0.02 }];
      case 'toyHeap': { const r = p.r || 1.2; return [{ tex: paintSprite('toyheap|' + r, r * 1.9, r * 1.1, (g, cw, ch) => paintToyHeap(g, cw, ch, p.x), 64), w: r * 1.9, h: r * 1.1, yBase: 0 }]; }
      case 'ventFan': return [{ tex: paintSprite('ventfan', 1.6, 1.9, (g, w, h) => paintVentFan(g, w, h), 72), w: 1.6, h: 1.9, yBase: 0 }];
      case 'ventGrate': return [{ tex: paintSprite('ventgrate', 1.2, 0.8, (g, w, h) => paintGrate(g, w, h), 96), w: 1.2, h: 0.8, yBase: 1.3 }];
      case 'ventGrateFloor': return [{ tex: paintSprite('gratefloor', 1.4, 0.3, (g, w, h) => paintGrate(g, w, h), 96), w: 1.4, h: 0.3, yBase: 0.01, alpha: 0.9 }];
      case 'crateAbove': if (G.crateState === 'idle') return [{ tex: paintSprite('crate', 1.8, 1.6, (g, w, h) => paintCrates(g, w, h, 1), 64), w: 1.8, h: 1.6, yBase: y != null ? y : 4.0 }]; return [];
      case 'stairsUp': case 'stairsDown': { const w = p.w || 3.4, h = y || 3.4; return [{ tex: paintSprite('stairs', w, h, (g, cw, ch) => paintStairs(g, cw, ch), 48), w: w, h: h, yBase: 0 }]; }
      case 'conveyorBelt': case 'mafBelt': { const w = p.w || 8, d = p.d || 1.8; return [{ tex: paintSprite('belt|' + w, w, 1.05, (g, cw, ch) => paintBelt(g, cw, ch), 56), w: w, h: 1.05, yBase: 0 }]; }
      case 'beltRamp': return [{ tex: paintSprite('beltramp', 1.8, 1.3, (g, w, h) => paintBelt(g, w, h), 56), w: 1.8, h: 1.3, yBase: 0 }];
      case 'trainTrack': {
        // 기차 4량이 트랙을 돈다 — 색깔별 작은 스프라이트
        const cols = ['#2fa85a', '#e560a6', '#e8c945', '#d1333f'];
        const out = [];
        for (let i = 0; i < 4; i++) {
          const a = time * 0.35 + i * 0.5;
          const cx = p.x + Math.cos(a) * (p.rx || 5.4), cz = p.z + Math.sin(a) * (p.rz || 3.4);
          out.push({ tex: paintSprite('train|' + i, 0.9, 0.75, (g, w, h) => paintTrainCar(g, w, h, cols[i]), 96), w: 0.9, h: 0.75, yBase: (p.y || 4.4) - 0.2, dx: cx - p.x, dz: cz - p.z });
        }
        return out;
      }
      case 'stanchion': return [{ tex: paintSprite('stanchion', 0.36, 1.0, (g, w, h) => paintStanchion(g, w, h), 100), w: 0.36, h: 1.0, yBase: 0 }];
      default: return [];
    }
  }

  function rawSprite(key, make) {
    if (sprCache.has(key)) return sprCache.get(key);
    let cv = null;
    if (typeof make === 'function') cv = make();
    else if (key.indexOf('poster|') === 0) cv = Art.get(key);
    if (cv) sprCache.set(key, cv);
    return cv;
  }
  function paintSprite(key, wM, hM, painter, ppm) {
    if (sprCache.has(key)) return sprCache.get(key);
    ppm = ppm || 56;
    let cw = Math.max(8, Math.round(wM * ppm)), chh = Math.max(8, Math.round(hM * ppm));
    const sc = Math.min(1, 640 / Math.max(cw, chh));
    cw = Math.max(8, Math.round(cw * sc)); chh = Math.max(8, Math.round(chh * sc));
    const cv = U.makeCanvas(cw, chh);
    const g = cv.getContext('2d');
    try { painter(g, cw, chh); } catch (e) { g.fillStyle = '#444'; g.fillRect(0, 0, cw, chh); }
    sprCache.set(key, cv);
    return cv;
  }

  /* ================= 캔버스 스프라이트 페인터 ================= */
  function rr(g, x, y, w, h, r) { g.beginPath(); U.roundRect(g, x, y, w, h, r || 0); }
  function vgrad(g, x0, y0, x1, y1, stops) { const gr = g.createLinearGradient(x0, y0, x1, y1); stops.forEach((s) => gr.addColorStop(s[0], s[1])); return gr; }
  function lgrad(g, x0, y0, x1, y1, stops) { const gr = g.createLinearGradient(x0, y0, x1, y1); stops.forEach((s) => gr.addColorStop(s[0], s[1])); return gr; }
  function rng(seed) { let t = seed; return () => { t = (t * 16807) % 2147483647; return (t - 1) / 2147483646; }; }

  // ---- 허기 워기 (동상=입 다문 웃음, 추격 본체=입 벌림) ----
  function paintHuggy(g, w, h, open, rage) {
    const cx = w / 2, R = h * 0.105, hy = h * 0.165;
    const rnd = rng(open ? 77 : 31);
    const furL = '#5aa2ff', furM = '#2d74e2', furD = '#123c9c', furDD = '#0b2e7e';
    const bodyGr = lgrad(g, cx - w * 0.28, 0, cx + w * 0.28, 0, [[0, furL], [0.45, furM], [1, furD]]);
    // 그림자
    g.fillStyle = 'rgba(0,0,0,0.35)'; g.beginPath(); g.ellipse(cx, h * 0.985, w * 0.26, h * 0.018, 0, 0, 6.2832); g.fill();
    // 다리
    const legW = w * 0.115;
    [-1, 1].forEach((s) => {
      const lx = cx + s * w * 0.115;
      const gr = lgrad(g, lx - legW, 0, lx + legW, 0, [[0, furL], [0.5, furM], [1, furD]]);
      g.strokeStyle = gr; g.lineCap = 'round'; g.lineWidth = legW;
      g.beginPath(); g.moveTo(lx, h * 0.53); g.lineTo(lx, h * 0.93); g.stroke();
      // 무릎 관절 음영
      g.fillStyle = 'rgba(6,24,80,0.35)'; g.beginPath(); g.arc(lx, h * 0.70, legW * 0.42, 0, 6.2832); g.fill();
      // 노란 발
      g.fillStyle = '#f2c022'; g.beginPath(); g.ellipse(lx + s * w * 0.03, h * 0.965, w * 0.115, h * 0.028, 0, 0, 6.2832); g.fill();
      g.fillStyle = 'rgba(120,80,0,0.35)'; g.beginPath(); g.ellipse(lx + s * w * 0.03, h * 0.975, w * 0.11, h * 0.012, 0, 0, 6.2832); g.fill();
    });
    // 몸통
    g.fillStyle = bodyGr; g.beginPath(); g.ellipse(cx, h * 0.455, w * 0.20, h * 0.115, 0, 0, 6.2832); g.fill();
    g.fillStyle = 'rgba(120,180,255,0.45)'; g.beginPath(); g.ellipse(cx, h * 0.475, w * 0.11, h * 0.07, 0, 0, 6.2832); g.fill();
    // 팔
    const armW = w * 0.10;
    if (!open) {
      // 동상: 한쪽 팔은 위로 흔들기, 다른 팔은 아래로 열쇠를 든다
      g.strokeStyle = bodyGr; g.lineCap = 'round'; g.lineWidth = armW;
      g.beginPath(); g.moveTo(cx - w * 0.18, h * 0.40); g.quadraticCurveTo(cx - w * 0.30, h * 0.26, cx - w * 0.30, h * 0.075); g.stroke();
      g.beginPath(); g.moveTo(cx + w * 0.18, h * 0.40); g.quadraticCurveTo(cx + w * 0.29, h * 0.50, cx + w * 0.30, h * 0.60); g.stroke();
      // 노란 손
      g.fillStyle = '#f2c022';
      g.beginPath(); g.ellipse(cx - w * 0.30, h * 0.06, w * 0.085, h * 0.035, -0.2, 0, 6.2832); g.fill();
      g.beginPath(); g.ellipse(cx + w * 0.30, h * 0.615, w * 0.085, h * 0.035, 0.2, 0, 6.2832); g.fill();
      // 열쇠
      g.strokeStyle = '#e8c33a'; g.lineWidth = w * 0.02; g.beginPath(); g.moveTo(cx + w * 0.30, h * 0.64); g.lineTo(cx + w * 0.305, h * 0.70); g.stroke();
      g.beginPath(); g.arc(cx + w * 0.30, h * 0.64, w * 0.026, 0, 6.2832); g.stroke();
    } else {
      // 추격: 양팔을 앞으로 벌리며 달려든다
      g.strokeStyle = bodyGr; g.lineCap = 'round'; g.lineWidth = armW;
      g.beginPath(); g.moveTo(cx - w * 0.18, h * 0.40); g.quadraticCurveTo(cx - w * 0.36, h * 0.46, cx - w * 0.42, h * 0.60 + (rage ? Math.sin(time * 11) * h * 0.012 : 0)); g.stroke();
      g.beginPath(); g.moveTo(cx + w * 0.18, h * 0.40); g.quadraticCurveTo(cx + w * 0.36, h * 0.46, cx + w * 0.42, h * 0.60 - (rage ? Math.sin(time * 11) * h * 0.012 : 0)); g.stroke();
      g.fillStyle = '#f2c022';
      g.beginPath(); g.ellipse(cx - w * 0.43, h * 0.63, w * 0.10, h * 0.042, 0.3, 0, 6.2832); g.fill();
      g.beginPath(); g.ellipse(cx + w * 0.43, h * 0.63, w * 0.10, h * 0.042, -0.3, 0, 6.2832); g.fill();
    }
    // 나비넥타이
    g.fillStyle = '#3cb6ee';
    g.beginPath(); g.moveTo(cx, h * 0.315); g.lineTo(cx - w * 0.11, h * 0.295); g.lineTo(cx - w * 0.11, h * 0.345); g.closePath(); g.fill();
    g.beginPath(); g.moveTo(cx, h * 0.315); g.lineTo(cx + w * 0.11, h * 0.295); g.lineTo(cx + w * 0.11, h * 0.345); g.closePath(); g.fill();
    g.beginPath(); g.arc(cx, h * 0.315, w * 0.028, 0, 6.2832); g.fill();
    // 귀
    g.fillStyle = furD;
    [-1, 1].forEach((s) => {
      g.beginPath(); g.moveTo(cx + s * R * 0.62, hy - R * 0.70); g.lineTo(cx + s * R * 1.18, hy - R * 1.28); g.lineTo(cx + s * R * 1.02, hy - R * 0.30); g.closePath(); g.fill();
    });
    // 머리
    const headGr = lgrad(g, cx - R * 1.2, hy - R, cx + R * 1.2, hy + R, [[0, furL], [0.4, furM], [1, furD]]);
    g.fillStyle = headGr;
    g.beginPath(); g.ellipse(cx, hy, R * 1.18, R * 1.0, 0, 0, 6.2832); g.fill();
    // 털 다발 (가장자리)
    for (let i = 0; i < 46; i++) {
      const a = rnd() * 6.2832, rr = R * (0.55 + rnd() * 0.62);
      const px = cx + Math.cos(a) * rr * 1.18, py = hy + Math.sin(a) * rr;
      if (py > hy + R * 0.72) continue;
      g.strokeStyle = rnd() > 0.5 ? 'rgba(120,180,255,0.4)' : 'rgba(8,30,96,0.45)';
      g.lineWidth = Math.max(1, R * 0.035);
      g.beginPath(); g.moveTo(px, py); g.lineTo(px + Math.cos(a) * R * 0.16, py + Math.sin(a) * R * 0.16); g.stroke();
    }
    // 눈
    const eyeR = R * (rage ? 0.30 : 0.27);
    [-1, 1].forEach((s) => {
      const ex = cx + s * R * 0.44, ey = hy - R * 0.16;
      if (rage) { g.fillStyle = 'rgba(255,240,180,0.5)'; g.beginPath(); g.arc(ex, ey, eyeR * 1.5, 0, 6.2832); g.fill(); }
      g.fillStyle = '#06070d'; g.beginPath(); g.ellipse(ex, ey, eyeR * 0.92, eyeR * 1.08, 0, 0, 6.2832); g.fill();
      g.fillStyle = 'rgba(255,255,255,0.92)';
      g.beginPath(); g.arc(ex - eyeR * 0.30, ey - eyeR * 0.36, eyeR * 0.26, 0, 6.2832); g.fill();
      g.beginPath(); g.arc(ex + eyeR * 0.28, ey + eyeR * 0.34, eyeR * 0.14, 0, 6.2832); g.fill();
    });
    // 입
    const my = hy + R * 0.40;
    if (!open) {
      // 다문 입술 미소
      g.strokeStyle = '#d2141e'; g.lineCap = 'round'; g.lineWidth = R * 0.17;
      g.beginPath(); g.arc(cx, my - R * 0.28, R * 0.56, Math.PI * 0.16, Math.PI * 0.84); g.stroke();
      g.strokeStyle = 'rgba(80,0,6,0.6)'; g.lineWidth = R * 0.035;
      g.beginPath(); g.arc(cx, my - R * 0.30, R * 0.48, Math.PI * 0.22, Math.PI * 0.78); g.stroke();
      g.fillStyle = 'rgba(255,120,120,0.4)'; g.beginPath(); g.ellipse(cx, my - R * 0.36, R * 0.22, R * 0.05, 0, 0, 6.2832); g.fill();
    } else {
      // 입 벌림 — 검붉은 구강 + 침 같은 이빨
      const mrx = R * (rage ? 0.66 : 0.58), mry = R * (rage ? 0.46 : 0.4);
      g.fillStyle = '#16060a';
      g.beginPath(); g.ellipse(cx, my, mrx, mry, 0, 0, 6.2832); g.fill();
      g.fillStyle = rage ? 'rgba(255,40,30,0.35)' : 'rgba(120,20,30,0.3)';
      g.beginPath(); g.ellipse(cx, my + mry * 0.25, mrx * 0.6, mry * 0.5, 0, 0, 6.2832); g.fill();
      g.fillStyle = '#f6f2e2';
      for (let i = 0; i < 9; i++) {
        const tx = cx - mrx * 0.82 + i * (mrx * 1.64 / 8);
        const th2 = mry * (0.34 + (i % 2 ? 0.10 : 0));
        g.beginPath(); g.moveTo(tx - mrx * 0.085, my - mry * 0.78); g.lineTo(tx + mrx * 0.085, my - mry * 0.78); g.lineTo(tx, my - mry * 0.78 + th2); g.closePath(); g.fill();
        g.beginPath(); g.moveTo(tx - mrx * 0.085, my + mry * 0.78); g.lineTo(tx + mrx * 0.085, my + mry * 0.78); g.lineTo(tx, my + mry * 0.78 - th2); g.closePath(); g.fill();
      }
      // 입술 테두리
      g.strokeStyle = '#d2141e'; g.lineWidth = R * (rage ? 0.16 : 0.13);
      g.beginPath(); g.ellipse(cx, my, mrx, mry, 0, 0, 6.2832); g.stroke();
    }
    // 입체 음영 (그린 픽셀에만)
    g.globalCompositeOperation = 'source-atop';
    g.fillStyle = vgrad(g, 0, 0, 0, h, [[0, 'rgba(255,255,255,0.10)'], [0.45, 'rgba(0,0,0,0)'], [1, 'rgba(0,4,30,0.34)']]);
    g.fillRect(0, 0, w, h);
    g.fillStyle = lgrad(g, cx, 0, w, 0, [[0, 'rgba(0,0,0,0)'], [0.62, 'rgba(0,0,0,0)'], [1, 'rgba(0,4,30,0.42)']]);
    g.fillRect(0, 0, w, h);
    g.globalCompositeOperation = 'source-over';
  }

  function paintAlly(g, w, h, color, down) {
    const cx = w / 2;
    if (down) {
      g.fillStyle = 'rgba(0,0,0,0.4)'; g.beginPath(); g.ellipse(cx, h * 0.86, w * 0.44, h * 0.12, 0, 0, 6.2832); g.fill();
      g.fillStyle = color; rr(g, w * 0.16, h * 0.32, w * 0.62, h * 0.42, 8); g.fill();
      g.fillStyle = '#d8b090'; g.beginPath(); g.arc(w * 0.2, h * 0.5, h * 0.22, 0, 6.2832); g.fill();
      g.fillStyle = '#e8c945'; g.beginPath(); g.arc(w * 0.2, h * 0.46, h * 0.22, Math.PI, 0); g.fill();
      return;
    }
    const hw = w * 0.34;
    // 다리
    g.fillStyle = '#222a36'; rr(g, cx - hw * 0.75, h * 0.56, hw * 0.62, h * 0.42, 3); g.fill(); rr(g, cx + hw * 0.13, h * 0.56, hw * 0.62, h * 0.42, 3); g.fill();
    // 그림자
    g.fillStyle = 'rgba(0,0,0,0.3)'; g.beginPath(); g.ellipse(cx, h * 0.985, w * 0.28, h * 0.016, 0, 0, 6.2832); g.fill();
    // 몸통 (작업복)
    const bg = lgrad(g, cx - hw, 0, cx + hw, 0, [[0, '#9aa4b2'], [0.35, color], [1, '#10151f']]);
    g.fillStyle = bg; rr(g, cx - hw, h * 0.3, hw * 2, h * 0.29, 6); g.fill();
    // 그랩팩 백팩
    g.fillStyle = '#2a3038'; rr(g, cx - hw * 1.15, h * 0.33, hw * 0.5, h * 0.2, 3); g.fill();
    // 팔
    g.strokeStyle = color; g.lineWidth = hw * 0.42; g.lineCap = 'round';
    g.beginPath(); g.moveTo(cx - hw * 0.9, h * 0.36); g.lineTo(cx - hw * 1.25, h * 0.55); g.stroke();
    g.beginPath(); g.moveTo(cx + hw * 0.9, h * 0.36); g.lineTo(cx + hw * 1.25, h * 0.55); g.stroke();
    // 머리 · 헬멧
    g.fillStyle = '#d8b090'; g.beginPath(); g.arc(cx, h * 0.235, hw * 0.82, 0, 6.2832); g.fill();
    g.fillStyle = '#e8c945'; g.beginPath(); g.arc(cx, h * 0.225, hw * 0.9, Math.PI * 1.02, Math.PI * 1.98); g.fill();
    g.fillStyle = '#c9a51e'; g.fillRect(cx - hw * 0.9, h * 0.22, hw * 1.8, h * 0.014);
    g.fillStyle = '#fff6cc'; g.beginPath(); g.arc(cx, h * 0.168, hw * 0.22, 0, 6.2832); g.fill();
    g.fillStyle = '#1a1f28'; g.fillRect(cx - hw * 0.5, h * 0.29, hw * 0.26, h * 0.03); g.fillRect(cx + hw * 0.24, h * 0.29, hw * 0.26, h * 0.03); g.fill();
  }

  function paintTape(g, w, h, color) {
    const cols = { green: '#3fbf72', blue: '#3f86e0', yellow: '#e8c945', pink: '#e560a6', gray: '#9aa0aa' };
    const col = cols[color] || '#9aa0aa';
    g.fillStyle = '#0d0f14'; rr(g, 0, 0, w, h, h * 0.12); g.fill();
    g.fillStyle = '#22262e'; rr(g, w * 0.04, h * 0.06, w * 0.92, h * 0.88, h * 0.1); g.fill();
    g.fillStyle = col; g.fillRect(w * 0.1, h * 0.12, w * 0.8, h * 0.2);
    g.fillStyle = 'rgba(0,0,0,0.55)'; rr(g, w * 0.22, h * 0.42, w * 0.56, h * 0.36, 3); g.fill();
    g.fillStyle = '#d8d2c0'; g.beginPath(); g.arc(w * 0.36, h * 0.6, h * 0.1, 0, 6.2832); g.fill(); g.beginPath(); g.arc(w * 0.64, h * 0.6, h * 0.1, 0, 6.2832); g.fill();
    g.fillStyle = '#0d0f14'; g.beginPath(); g.arc(w * 0.36, h * 0.6, h * 0.045, 0, 6.2832); g.fill(); g.beginPath(); g.arc(w * 0.64, h * 0.6, h * 0.045, 0, 6.2832); g.fill();
    g.fillStyle = 'rgba(255,255,255,0.12)'; g.fillRect(w * 0.06, h * 0.05, w * 0.88, h * 0.05);
  }
  function paintFuse(g, w, h) {
    const cx = w / 2;
    g.fillStyle = 'rgba(80,220,255,0.3)'; g.beginPath(); g.ellipse(cx, h * 0.5, w * 0.5, h * 0.52, 0, 0, 6.2832); g.fill();
    g.fillStyle = lgrad(g, cx - w * 0.26, 0, cx + w * 0.26, 0, [[0, '#7fb8ff'], [0.4, '#2f6fd0'], [1, '#12306a']]);
    rr(g, cx - w * 0.26, h * 0.2, w * 0.52, h * 0.6, 4); g.fill();
    g.fillStyle = lgrad(g, cx - w * 0.3, 0, cx + w * 0.3, 0, [[0, '#e8eef4'], [1, '#687078']]);
    rr(g, cx - w * 0.3, h * 0.12, w * 0.6, h * 0.13, 3); g.fill(); rr(g, cx - w * 0.3, h * 0.75, w * 0.6, h * 0.13, 3); g.fill();
    g.fillStyle = '#9ff4ff'; g.beginPath(); g.arc(cx, h * 0.5, w * 0.1, 0, 6.2832); g.fill();
  }
  function paintMiniHand(g, w, h, hd) {
    const c1 = hd === 'red' ? '#e0424e' : '#3b7fe8', c2 = hd === 'red' ? '#7a141c' : '#173a7a';
    g.fillStyle = lgrad(g, 0, 0, w, h, [[0, c1], [1, c2]]);
    rr(g, w * 0.2, h * 0.34, w * 0.62, h * 0.5, w * 0.14); g.fill();
    for (let i = 0; i < 4; i++) { rr(g, w * 0.2 + i * w * 0.155, h * 0.12 + (i === 0 || i === 3 ? h * 0.06 : 0), w * 0.13, h * 0.3, w * 0.06); g.fill(); }
    rr(g, w * 0.02, h * 0.46, w * 0.2, h * 0.16, w * 0.08); g.fill();
    g.fillStyle = hd === 'red' ? '#ff8f98' : '#9fd0ff'; g.beginPath(); g.arc(w * 0.5, h * 0.6, w * 0.1, 0, 6.2832); g.fill();
  }
  function paintKey(g, w, h) {
    const cx = w / 2;
    g.fillStyle = '#f0cc48'; g.strokeStyle = '#f0cc48'; g.lineWidth = w * 0.1;
    g.beginPath(); g.arc(cx - w * 0.22, h * 0.3, w * 0.16, 0, 6.2832); g.stroke();
    g.beginPath(); g.moveTo(cx - w * 0.12, h * 0.42); g.lineTo(cx + w * 0.34, h * 0.86); g.stroke();
    g.lineWidth = w * 0.08;
    g.beginPath(); g.moveTo(cx + w * 0.22, h * 0.74); g.lineTo(cx + w * 0.36, h * 0.6); g.stroke();
    g.beginPath(); g.moveTo(cx + w * 0.12, h * 0.64); g.lineTo(cx + w * 0.26, h * 0.5); g.stroke();
    g.fillStyle = 'rgba(255,255,220,0.5)'; g.beginPath(); g.arc(cx - w * 0.22, h * 0.3, w * 0.08, 0, 6.2832); g.fill();
  }
  function paintToy(g, w, h) {
    const cx = w / 2;
    g.fillStyle = '#ffc53d'; rr(g, cx - w * 0.3, h * 0.42, w * 0.6, h * 0.46, w * 0.2); g.fill();
    g.fillStyle = '#2b2b32'; for (let i = 0; i < 3; i++) g.fillRect(cx - w * 0.28, h * (0.52 + i * 0.1), w * 0.56, h * 0.035);
    g.fillStyle = '#ffc53d'; g.beginPath(); g.arc(cx, h * 0.3, w * 0.28, 0, 6.2832); g.fill();
    [-1, 1].forEach((s) => { g.beginPath(); g.moveTo(cx + s * w * 0.1, h * 0.16); g.lineTo(cx + s * w * 0.26, h * 0.04); g.lineTo(cx + s * w * 0.28, h * 0.2); g.closePath(); g.fill(); });
    g.fillStyle = '#fff'; g.beginPath(); g.arc(cx - w * 0.1, h * 0.29, w * 0.07, 0, 6.2832); g.fill(); g.beginPath(); g.arc(cx + w * 0.1, h * 0.29, w * 0.07, 0, 6.2832); g.fill();
    g.fillStyle = '#111'; g.beginPath(); g.arc(cx - w * 0.1, h * 0.3, w * 0.035, 0, 6.2832); g.fill(); g.beginPath(); g.arc(cx + w * 0.1, h * 0.3, w * 0.035, 0, 6.2832); g.fill();
    g.fillStyle = 'rgba(190,230,255,0.65)'; g.beginPath(); g.ellipse(cx - w * 0.36, h * 0.42, w * 0.14, h * 0.12, -0.4, 0, 6.2832); g.fill(); g.beginPath(); g.ellipse(cx + w * 0.36, h * 0.42, w * 0.14, h * 0.12, 0.4, 0, 6.2832); g.fill();
  }

  function paintFlowerMural() {
    const c = U.makeCanvas(256, 256), g = c.getContext('2d');
    g.fillStyle = '#1d1216'; g.fillRect(0, 0, 256, 256);
    for (let i = 0; i < 3; i++) Art.poppyFlower(g, 48 + i * 80, 100 + (i % 2) * 40, 46, ['#c8302f', '#6d0f17'], ['#2a0a0c', '#120405'], i * 0.4);
    for (let i = 0; i < 2; i++) Art.poppyFlower(g, 96 + i * 80, 190, 34, ['#8d1a22', '#4a0a12'], ['#1a0508', '#0a0203'], i * 0.7);
    g.strokeStyle = 'rgba(60,90,50,0.6)'; g.lineWidth = 5;
    for (let i = 0; i < 4; i++) { g.beginPath(); g.moveTo(50 + i * 54, 256); g.quadraticCurveTo(60 + i * 54, 180, 48 + i * 54, 120); g.stroke(); }
    g.fillStyle = 'rgba(230,220,200,0.3)'; g.font = '700 20px sans-serif'; g.textAlign = 'center'; g.fillText('FIND THE FLOWER', 128, 244);
    return c;
  }
  function paintLetterBlock(g, w, h, ch) {
    const cols = { G: ['#e8c33a', '#a8841a'], U: ['#2f6fd0', '#173b7a'], E: ['#c8342f', '#7a1a16'], T: ['#2fa85a', '#165a2e'] };
    const col = cols[ch] || ['#e8c33a', '#a8841a'];
    g.fillStyle = lgrad(g, 0, 0, w, h, [[0, col[0]], [1, col[1]]]);
    rr(g, 0, 0, w, h, w * 0.12); g.fill();
    g.fillStyle = 'rgba(255,255,255,0.18)'; rr(g, w * 0.06, h * 0.05, w * 0.88, h * 0.16, w * 0.06); g.fill();
    g.fillStyle = '#fff8e6'; g.font = '900 ' + Math.round(h * 0.62) + 'px "Black Han Sans", sans-serif'; g.textAlign = 'center'; g.textBaseline = 'middle';
    g.fillText(ch, w / 2, h * 0.54);
  }
  function paintWoodPanel() {
    const c = U.makeCanvas(384, 96), g = c.getContext('2d');
    const gr = vgrad(g, 0, 0, 0, 96, [[0, '#6b4526'], [0.5, '#4f311a'], [1, '#2c1a0d']]);
    g.fillStyle = gr; g.fillRect(0, 0, 384, 96);
    g.strokeStyle = 'rgba(0,0,0,0.35)'; g.lineWidth = 3;
    for (let x = 0; x < 384; x += 64) { g.beginPath(); g.moveTo(x, 0); g.lineTo(x, 96); g.stroke(); }
    g.fillStyle = 'rgba(255,220,170,0.12)'; g.fillRect(0, 0, 384, 4);
    g.fillStyle = 'rgba(0,0,0,0.4)'; g.fillRect(0, 88, 384, 8);
    return c;
  }
  function paintPlinth(g, w, h) {
    g.fillStyle = vgrad(g, 0, 0, 0, h, [[0, '#f4efe2'], [0.25, '#ded6c4'], [1, '#8f8878']]);
    g.beginPath(); g.moveTo(w * 0.06, 0); g.lineTo(w * 0.94, 0); g.lineTo(w, h * 0.3); g.lineTo(w, h); g.lineTo(0, h); g.lineTo(0, h * 0.3); g.closePath(); g.fill();
    g.fillStyle = 'rgba(255,255,255,0.35)'; g.fillRect(w * 0.06, 0, w * 0.88, h * 0.06);
    g.fillStyle = 'rgba(0,0,0,0.25)'; g.fillRect(0, h * 0.3, w, h * 0.05);
    // 명판
    g.fillStyle = '#1a1a1e'; g.fillRect(w * 0.30, h * 0.42, w * 0.40, h * 0.42);
    g.strokeStyle = '#c8a858'; g.lineWidth = Math.max(1, h * 0.02); g.strokeRect(w * 0.30, h * 0.42, w * 0.40, h * 0.42);
    g.fillStyle = '#f2e6c8'; g.textAlign = 'center'; g.textBaseline = 'middle';
    g.font = '900 ' + Math.round(h * 0.2) + 'px "Black Han Sans", sans-serif'; g.fillText('HUGGY WUGGY', w * 0.5, h * 0.58);
    g.font = '700 ' + Math.round(h * 0.1) + 'px sans-serif'; g.fillStyle = 'rgba(240,230,200,0.7)'; g.fillText('OUR BEST FRIEND · PLAYTIME CO.', w * 0.5, h * 0.75);
  }
  function paintDesk(g, w, h, col) {
    const topH = h * 0.14;
    g.fillStyle = 'rgba(0,0,0,0.35)'; g.fillRect(0, h * 0.94, w, h * 0.06);
    g.fillStyle = vgrad(g, 0, topH, 0, h, [[0, col], [1, '#1b120a']]);
    g.fillRect(0, topH, w, h - topH);
    g.fillStyle = lgrad(g, 0, 0, 0, topH, [[0, '#d9b27a'], [1, '#a07a48']]);
    g.fillRect(-w * 0.01, 0, w * 1.02, topH);
    g.fillStyle = 'rgba(255,255,255,0.16)'; g.fillRect(0, 0, w, Math.max(1, topH * 0.16));
    // 패널 홈
    g.strokeStyle = 'rgba(0,0,0,0.35)'; g.lineWidth = Math.max(1, h * 0.012);
    const n = Math.max(2, Math.round(w / (h * 1.2)));
    for (let i = 1; i < n; i++) { const x = (w * i) / n; g.beginPath(); g.moveTo(x, topH * 1.3); g.lineTo(x, h * 0.86); g.stroke(); }
    g.fillStyle = 'rgba(0,0,0,0.3)'; g.fillRect(0, h * 0.86, w, h * 0.04);
    g.fillStyle = 'rgba(0,0,0,0.5)'; g.fillRect(0, h - h * 0.05, w, h * 0.05);
    // 손잡이
    g.fillStyle = '#c8a858'; g.fillRect(w * 0.08, topH * 1.8, w * 0.1, h * 0.03); g.fillRect(w * 0.82, topH * 1.8, w * 0.1, h * 0.03);
  }
  function paintBench(g, w, h) {
    g.fillStyle = '#2a2a2c'; g.fillRect(w * 0.06, h * 0.5, w * 0.03, h * 0.48); g.fillRect(w * 0.91, h * 0.5, w * 0.03, h * 0.48);
    g.fillStyle = lgrad(g, 0, h * 0.38, 0, h * 0.52, [[0, '#b08858'], [1, '#6a4a28']]); g.fillRect(w * 0.02, h * 0.4, w * 0.96, h * 0.1);
    g.fillStyle = lgrad(g, 0, 0, 0, h * 0.4, [[0, '#8a6a40'], [1, '#5a3e22']]); g.fillRect(w * 0.04, h * 0.08, w * 0.92, h * 0.36);
    g.fillStyle = 'rgba(0,0,0,0.25)'; for (let i = 1; i < 4; i++) g.fillRect(w * 0.04, h * (0.08 + i * 0.09), w * 0.92, Math.max(1, h * 0.012));
  }
  function paintChair(g, w, h) {
    g.fillStyle = '#3a3028'; g.fillRect(w * 0.1, h * 0.5, w * 0.8, h * 0.08);
    g.fillStyle = '#8a6a44'; g.fillRect(w * 0.14, h * 0.12, w * 0.72, h * 0.42);
    g.fillStyle = '#22262c'; g.fillRect(w * 0.14, h * 0.58, w * 0.1, h * 0.42); g.fillRect(w * 0.76, h * 0.58, w * 0.1, h * 0.42);
    g.fillStyle = '#c8a858'; g.fillRect(w * 0.2, h * 0.18, w * 0.6, h * 0.06);
  }
  function paintPlant(g, w, h) {
    g.fillStyle = lgrad(g, 0, h * 0.72, 0, h, [[0, '#8a5a3a'], [1, '#3a2414']]);
    g.beginPath(); g.moveTo(w * 0.24, h * 0.72); g.lineTo(w * 0.76, h * 0.72); g.lineTo(w * 0.66, h); g.lineTo(w * 0.34, h); g.closePath(); g.fill();
    const r = rng(11);
    for (let i = 0; i < 12; i++) {
      const a = -Math.PI / 2 + (r() - 0.5) * 1.7, len = h * (0.35 + r() * 0.38);
      const ex = w / 2 + Math.cos(a) * len * 0.72, ey = h * 0.72 + Math.sin(a) * len;
      g.strokeStyle = i % 2 ? '#2f7a3c' : '#48a054'; g.lineWidth = Math.max(1.5, w * 0.09); g.lineCap = 'round';
      g.beginPath(); g.moveTo(w / 2, h * 0.72); g.quadraticCurveTo(w / 2 + Math.cos(a) * len * 0.3, h * 0.72 + Math.sin(a) * len * 0.6, ex, ey); g.stroke();
    }
  }
  function paintTrash(g, w, h) {
    g.fillStyle = lgrad(g, 0, 0, w, 0, [[0, '#7a8086'], [0.5, '#4c5258'], [1, '#272b30']]);
    g.beginPath(); g.moveTo(w * 0.08, h * 0.14); g.lineTo(w * 0.92, h * 0.14); g.lineTo(w * 0.82, h); g.lineTo(w * 0.18, h); g.closePath(); g.fill();
    g.fillStyle = '#8f969c'; g.fillRect(w * 0.04, h * 0.08, w * 0.92, h * 0.08);
    g.strokeStyle = 'rgba(0,0,0,0.3)'; g.lineWidth = Math.max(1, w * 0.03);
    for (let i = 1; i < 4; i++) { g.beginPath(); g.moveTo(w * (0.24 + i * 0.13), h * 0.18); g.lineTo(w * (0.24 + i * 0.13) * 0.96, h * 0.94); g.stroke(); }
  }
  function paintBarrel(g, w, h) {
    g.fillStyle = lgrad(g, 0, 0, w, 0, [[0, '#b0763e'], [0.45, '#7a4a22'], [1, '#3a220c']]);
    rr(g, w * 0.04, 0, w * 0.92, h, w * 0.12); g.fill();
    g.fillStyle = 'rgba(0,0,0,0.35)'; g.fillRect(0, h * 0.22, w, h * 0.05); g.fillRect(0, h * 0.72, w, h * 0.05);
    g.fillStyle = 'rgba(255,220,170,0.18)'; g.beginPath(); g.ellipse(w * 0.5, h * 0.03, w * 0.44, h * 0.035, 0, 0, 6.2832); g.fill();
    g.fillStyle = '#e8c33a'; g.beginPath(); g.arc(w * 0.5, h * 0.48, w * 0.2, 0, 6.2832); g.fill();
    g.fillStyle = '#1a1a1a'; g.beginPath(); g.moveTo(w * 0.5, h * 0.38); g.lineTo(w * 0.42, h * 0.5); g.lineTo(w * 0.58, h * 0.5); g.closePath(); g.fill();
  }
  function paintCrates(g, w, h, s) {
    const r = rng(Math.floor((w + h) * 13));
    const n = 3;
    let y = h;
    for (let i = 0; i < n; i++) {
      const bh = h * (0.36 - i * 0.03), bw2 = w * (0.92 - i * 0.12), bx = w * (0.04 + i * 0.06 + (r() - 0.5) * 0.06);
      const c0 = i % 2 ? '#b88d58' : '#a07a48';
      g.fillStyle = lgrad(g, bx, 0, bx + bw2, 0, [[0, c0], [0.5, '#8a6436'], [1, '#4a3218']]);
      g.fillRect(bx, y - bh, bw2, bh);
      g.fillStyle = '#d8c8a8'; g.fillRect(bx + bw2 * 0.42, y - bh, bw2 * 0.14, bh);
      g.strokeStyle = 'rgba(0,0,0,0.3)'; g.lineWidth = Math.max(1, bh * 0.03); g.strokeRect(bx + 1, y - bh + 1, bw2 - 2, bh - 2);
      g.fillStyle = 'rgba(255,255,255,0.12)'; g.fillRect(bx, y - bh, bw2, Math.max(1, bh * 0.06));
      y -= bh;
    }
  }
  function paintPallets(g, w, h) {
    for (let i = 0; i < 3; i++) {
      const y = h - (i + 1) * h * 0.3;
      g.fillStyle = '#b08850'; g.fillRect(w * 0.04, y, w * 0.92, h * 0.24);
      g.fillStyle = 'rgba(0,0,0,0.4)'; g.fillRect(w * 0.1, y + h * 0.18, w * 0.2, h * 0.06); g.fillRect(w * 0.6, y + h * 0.18, w * 0.2, h * 0.06);
      g.fillStyle = 'rgba(255,230,190,0.15)'; g.fillRect(w * 0.04, y, w * 0.92, h * 0.03);
    }
  }
  function paintHuggyBox(g, w, h) {
    g.fillStyle = lgrad(g, 0, 0, w, h, [[0, '#3b82e8'], [0.6, '#1e56bc'], [1, '#0d2f74']]);
    g.fillRect(0, h * 0.05, w, h * 0.95);
    g.fillStyle = '#f2c022'; g.fillRect(0, h * 0.05, w, h * 0.09);
    g.fillStyle = '#0c1c3e'; g.fillRect(0, 0, w, h * 0.05);
    Art.drawHuggyHead(g, w * 0.5, h * 0.46, w * 0.2, { body: false });
    g.fillStyle = '#fff8e6'; g.font = '900 ' + Math.round(h * 0.12) + 'px "Black Han Sans", sans-serif'; g.textAlign = 'center';
    g.fillText('HUGGY', w * 0.5, h * 0.84);
    g.fillStyle = 'rgba(255,255,255,0.14)'; g.fillRect(0, h * 0.14, w, h * 0.03);
  }
  function paintLocker(g, w, h) {
    g.fillStyle = lgrad(g, 0, 0, w, 0, [[0, '#7a8a96'], [0.5, '#566472'], [1, '#2a333c']]);
    g.fillRect(w * 0.04, 0, w * 0.92, h);
    g.fillStyle = 'rgba(0,0,0,0.35)'; g.fillRect(w * 0.5, 0, Math.max(1, w * 0.02), h);
    g.strokeStyle = 'rgba(0,0,0,0.3)'; g.lineWidth = Math.max(1, w * 0.02);
    for (let i = 0; i < 2; i++) for (let j = 0; j < 4; j++) g.strokeRect(w * (0.1 + i * 0.46), h * (0.06 + j * 0.03), w * 0.3, h * 0.012);
    g.fillStyle = '#cfd6dc'; g.fillRect(w * 0.78, h * 0.46, w * 0.06, h * 0.08);
    g.fillStyle = 'rgba(255,255,255,0.14)'; g.fillRect(w * 0.04, 0, w * 0.06, h);
  }
  function paintShelf(g, w, h, rows, toys) {
    g.fillStyle = '#36281a'; g.fillRect(0, 0, w, h);
    g.fillStyle = '#5a4228'; g.fillRect(0, 0, w * 0.06, h); g.fillRect(w * 0.94, 0, w * 0.06, h);
    const r = rng(toys ? 5 : 9);
    for (let i = 0; i < rows; i++) {
      const y = h * (0.08 + i * (0.88 / rows));
      g.fillStyle = '#6a4e2e'; g.fillRect(w * 0.05, y + h * (0.8 / rows), w * 0.9, h * 0.035);
      const n = toys ? 4 : Math.round(3 + r() * 3);
      for (let k = 0; k < n; k++) {
        const bw2 = w * (toys ? 0.18 : 0.13 + r() * 0.1), bh = h * (0.5 / rows) * (0.6 + r() * 0.35);
        const bx = w * 0.1 + k * (w * 0.78 / n) + r() * w * 0.02;
        const cols = toys ? ['#d94a4a', '#4a7ad9', '#d9c14a', '#53b06a', '#b35ad9', '#e560a6'] : ['#8a7a5a', '#6a7a64', '#96806a', '#5a6a7a'];
        g.fillStyle = cols[Math.floor(r() * cols.length)];
        rr(g, bx, y + h * (0.8 / rows) - bh, bw2, bh, bh * 0.2); g.fill();
        g.fillStyle = 'rgba(255,255,255,0.14)'; g.fillRect(bx + bw2 * 0.14, y + h * (0.8 / rows) - bh + bh * 0.12, bw2 * 0.2, bh * 0.6);
      }
    }
    g.fillStyle = 'rgba(0,0,0,0.3)'; g.fillRect(0, h * 0.96, w, h * 0.04);
  }
  function paintVcrStand(g, w, h) {
    g.fillStyle = '#2c3036'; g.fillRect(0, 0, w, h);
    g.fillStyle = '#40464e'; g.fillRect(0, 0, w, h * 0.1);
    g.fillStyle = '#0d1014'; g.fillRect(w * 0.1, h * 0.2, w * 0.5, h * 0.28);
    g.fillStyle = '#59e05a'; g.fillRect(w * 0.64, h * 0.24, w * 0.22, h * 0.04);
    g.fillStyle = '#e04a4a'; g.beginPath(); g.arc(w * 0.76, h * 0.36, w * 0.035, 0, 6.2832); g.fill();
    g.fillStyle = 'rgba(0,0,0,0.4)'; g.fillRect(w * 0.08, h * 0.58, w * 0.84, h * 0.06);
    g.fillStyle = '#1a1d22'; g.fillRect(w * 0.08, h * 0.66, w * 0.84, h * 0.28);
    g.fillStyle = '#9fb7c9'; g.fillRect(w * 0.16, h * 0.72, w * 0.3, h * 0.14);
  }
  function paintDisplayStand(g, w, h) {
    g.fillStyle = '#6a4a2c'; g.fillRect(w * 0.08, h * 0.52, w * 0.84, h * 0.48);
    g.fillStyle = 'rgba(255,255,255,0.1)'; g.fillRect(w * 0.08, h * 0.52, w * 0.84, h * 0.04);
    g.fillStyle = '#3b7fe8'; g.beginPath(); g.arc(w * 0.5, h * 0.34, w * 0.30, 0, 6.2832); g.fill();
    g.fillStyle = '#f2c022'; g.beginPath(); g.arc(w * 0.5, h * 0.34, w * 0.16, 0, 6.2832); g.fill();
    g.fillStyle = '#10141c'; g.beginPath(); g.arc(w * 0.4, h * 0.3, w * 0.05, 0, 6.2832); g.fill(); g.beginPath(); g.arc(w * 0.6, h * 0.3, w * 0.05, 0, 6.2832); g.fill();
    g.fillStyle = '#e8e2d2'; g.beginPath(); g.moveTo(w * 0.16, h * 0.12); g.lineTo(w * 0.84, h * 0.12); g.lineTo(w * 0.66, h * 0.3); g.lineTo(w * 0.34, h * 0.3); g.closePath(); g.fill();
  }
  function paintMonitorBank(g, w, h) {
    g.fillStyle = '#1c2128'; g.fillRect(0, h * 0.2, w, h * 0.8);
    g.fillStyle = '#2a313a'; g.fillRect(0, h * 0.18, w, h * 0.05);
    const cols = 3, rows = 2;
    for (let i = 0; i < cols; i++) for (let j = 0; j < rows; j++) {
      const mx = w * (0.07 + i * 0.3), my = h * (0.08 + j * 0.3), mw = w * 0.26, mh = h * 0.24;
      g.fillStyle = '#0b1118'; g.fillRect(mx, my, mw, mh);
      g.fillStyle = (i === 1 && j === 1) ? '#114844' : '#12301c'; g.fillRect(mx + 2, my + 2, mw - 4, mh - 4);
      g.fillStyle = (i === 1 && j === 1) ? 'rgba(120,255,220,0.5)' : 'rgba(120,230,130,0.5)';
      for (let k = 0; k < 4; k++) g.fillRect(mx + mw * 0.1, my + mh * (0.2 + k * 0.18), mw * (0.5 + ((i + j + k) % 3) * 0.12), Math.max(1, mh * 0.07));
      g.fillStyle = 'rgba(200,240,255,0.16)'; g.fillRect(mx, my, mw, mh * 0.2);
    }
    g.fillStyle = '#0e1116'; g.fillRect(w * 0.1, h * 0.86, w * 0.8, h * 0.08);
    g.fillStyle = '#3fe07a'; g.fillRect(w * 0.16, h * 0.88, w * 0.03, h * 0.03); g.fillStyle = '#e04a3a'; g.fillRect(w * 0.22, h * 0.88, w * 0.03, h * 0.03);
  }
  function paintGenerator(g, w, h) {
    g.fillStyle = lgrad(g, 0, 0, w, h, [[0, '#7a8a6a'], [0.5, '#4c5844'], [1, '#222a20']]);
    rr(g, w * 0.04, h * 0.1, w * 0.92, h * 0.9, w * 0.05); g.fill();
    g.fillStyle = '#191d1a'; g.fillRect(w * 0.12, h * 0.2, w * 0.42, h * 0.4);
    g.fillStyle = 'rgba(160,180,150,0.35)'; for (let i = 0; i < 5; i++) g.fillRect(w * 0.14, h * (0.24 + i * 0.07), w * 0.38, h * 0.025);
    g.fillStyle = '#d8b040'; g.beginPath(); g.arc(w * 0.72, h * 0.32, w * 0.07, 0, 6.2832); g.fill();
    g.fillStyle = '#e04a3a'; g.beginPath(); g.arc(w * 0.88, h * 0.32, w * 0.035, 0, 6.2832); g.fill();
    g.fillStyle = '#2a2f2a'; g.fillRect(w * 0.3, h * 0.02, w * 0.14, h * 0.1);
    g.fillStyle = 'rgba(0,0,0,0.35)'; g.fillRect(0, h * 0.9, w, h * 0.1);
  }
  function paintSpool(g, w, h) {
    g.fillStyle = '#6a4a2c'; g.beginPath(); g.ellipse(w * 0.5, h * 0.5, w * 0.48, h * 0.48, 0, 0, 6.2832); g.fill();
    g.fillStyle = '#3a2714'; g.beginPath(); g.ellipse(w * 0.5, h * 0.5, w * 0.34, h * 0.34, 0, 0, 6.2832); g.fill();
    g.strokeStyle = '#c8402e'; g.lineWidth = Math.max(2, w * 0.045);
    for (let i = 0; i < 5; i++) { g.beginPath(); g.ellipse(w * 0.5, h * 0.5, w * (0.36 - i * 0.03), h * (0.36 - i * 0.03), i * 0.4, 0, 6.2832); g.stroke(); }
    g.fillStyle = '#1b1208'; g.beginPath(); g.ellipse(w * 0.5, h * 0.5, w * 0.13, h * 0.13, 0, 0, 6.2832); g.fill();
  }
  function paintPole(g, w, h, on, powerOut) {
    const cx = w * 0.5;
    g.fillStyle = lgrad(g, cx - w * 0.14, 0, cx + w * 0.14, 0, [[0, '#9aa4ac'], [0.5, '#5a646c'], [1, '#22282e']]);
    g.fillRect(cx - w * 0.12, h * 0.06, w * 0.24, h * 0.94);
    g.fillStyle = '#2a3036'; g.fillRect(cx - w * 0.26, h * 0.93, w * 0.52, h * 0.07);
    const col = powerOut ? '#3a4048' : (on ? '#62d8ff' : '#4a3438');
    g.fillStyle = col; g.beginPath(); g.arc(cx, h * 0.07, w * 0.26, 0, 6.2832); g.fill();
    if (on && !powerOut) { g.fillStyle = 'rgba(140,230,255,0.35)'; g.beginPath(); g.arc(cx, h * 0.07, w * 0.42, 0, 6.2832); g.fill(); }
    g.strokeStyle = '#14181c'; g.lineWidth = Math.max(1.5, w * 0.05);
    for (let i = 0; i < 4; i++) { g.beginPath(); g.moveTo(cx - w * 0.1, h * (0.2 + i * 0.18)); g.quadraticCurveTo(cx + w * 0.4, h * (0.22 + i * 0.18), cx + w * 0.14, h * (0.3 + i * 0.18)); g.stroke(); }
  }
  function paintSensorPanel(g, w, h, hand, prog, active) {
    const col = prog >= 1 ? '#2ee884' : (hand === 'red' ? '#ff6a78' : '#5aa8ff');
    g.fillStyle = '#20252b'; rr(g, 0, 0, w, h, w * 0.08); g.fill();
    g.strokeStyle = 'rgba(0,0,0,0.5)'; g.lineWidth = 2; rr(g, 1, 1, w - 2, h - 2, w * 0.08); g.stroke();
    const pulse = active ? (0.6 + 0.4 * Math.abs(Math.sin(time * 14))) : (0.72 + 0.18 * Math.sin(time * 3 + w));
    g.save(); g.globalAlpha = pulse * 0.9;
    g.fillStyle = col; rr(g, w * 0.1, h * 0.1, w * 0.8, h * 0.62, w * 0.06); g.fill(); g.restore();
    // 손 모양 표식
    g.fillStyle = prog >= 1 ? '#072415' : '#0a1628';
    const cx = w / 2, cy = h * 0.42, s = w * 0.30;
    g.beginPath(); g.arc(cx, cy + s * 0.28, s * 0.5, 0, 6.2832); g.fill();
    for (let k = 0; k < 4; k++) g.fillRect(cx - s * 0.46 + k * s * 0.26, cy - s * 0.85, s * 0.16, s * 0.75);
    g.fillStyle = '#12161c'; g.fillRect(w * 0.12, h * 0.78, w * 0.76, h * 0.09);
    if (prog > 0.01) { g.fillStyle = col; g.fillRect(w * 0.14, h * 0.80, w * 0.72 * U.clamp(prog, 0, 1), h * 0.05); }
    g.fillStyle = col; g.beginPath(); g.arc(w * 0.86, h * 0.07, w * 0.035, 0, 6.2832); g.fill();
  }
  function paintPanelBox(g, w, h, glow) {
    g.fillStyle = '#252b31'; rr(g, 0, 0, w, h, w * 0.07); g.fill();
    g.strokeStyle = 'rgba(0,0,0,0.5)'; g.lineWidth = 2; rr(g, 1, 1, w - 2, h - 2, w * 0.07); g.stroke();
    g.fillStyle = glow; rr(g, w * 0.14, h * 0.16, w * 0.72, h * 0.42, w * 0.05); g.fill();
    g.fillStyle = '#0e1116'; g.fillRect(w * 0.16, h * 0.7, w * 0.68, h * 0.1);
    g.fillStyle = 'rgba(255,255,255,0.25)'; for (let i = 0; i < 3; i++) { g.beginPath(); g.arc(w * (0.25 + i * 0.25), h * 0.85, w * 0.04, 0, 6.2832); g.fill(); }
  }
  function paintBreaker(g, w, h) {
    g.fillStyle = '#3a4440'; rr(g, 0, 0, w, h, w * 0.06); g.fill();
    g.fillStyle = '#1c2220'; g.fillRect(w * 0.1, h * 0.08, w * 0.8, h * 0.6);
    for (let i = 0; i < 6; i++) for (let j = 0; j < 2; j++) {
      g.fillStyle = (i + j) % 3 === 0 ? '#c8a838' : '#78807c'; g.fillRect(w * (0.14 + j * 0.38), h * (0.12 + i * 0.09), w * 0.3, h * 0.055);
    }
    g.fillStyle = '#e04a3a'; g.beginPath(); g.arc(w * 0.24, h * 0.78, w * 0.05, 0, 6.2832); g.fill();
    g.fillStyle = '#3fe07a'; g.beginPath(); g.arc(w * 0.42, h * 0.78, w * 0.05, 0, 6.2832); g.fill();
    g.fillStyle = '#111'; g.fillRect(w * 0.58, h * 0.72, w * 0.28, h * 0.12);
    g.fillStyle = '#8f969c'; g.fillRect(w * 0.32, h * 0.88, w * 0.36, h * 0.16);
  }
  function paintConsole(g, w, h, on) {
    g.fillStyle = '#6a4a2c'; g.fillRect(0, h * 0.3, w, h * 0.7);
    g.fillStyle = '#8a6a40'; g.fillRect(w * 0.04, h * 0.3, w * 0.92, h * 0.12);
    g.fillStyle = '#2a3038'; g.fillRect(w * 0.08, h * 0.08, w * 0.84, h * 0.34);
    g.fillStyle = on ? '#3fe07a' : '#123420'; g.fillRect(w * 0.14, h * 0.14, w * 0.72, h * 0.22);
    g.fillStyle = on ? 'rgba(140,255,180,0.6)' : 'rgba(80,180,110,0.4)';
    for (let i = 0; i < 4; i++) g.fillRect(w * (0.18 + i * 0.17), h * (0.2 + (i % 2) * 0.1), w * 0.12, Math.max(1, h * 0.045));
  }
  function paintLevers(g, w, h, levers) {
    g.fillStyle = '#4a5048'; rr(g, 0, 0, w, h, w * 0.05); g.fill();
    g.fillStyle = '#2a2f28'; g.fillRect(w * 0.06, h * 0.1, w * 0.88, h * 0.5);
    g.fillStyle = '#8f969c'; for (let i = 0; i < 6; i++) { g.beginPath(); g.arc(w * (0.12 + i * 0.15), h * 0.15, w * 0.018, 0, 6.2832); g.fill(); }
    for (let i = 0; i < 3; i++) {
      const cx = w * (0.22 + i * 0.28), up = !!(levers && levers[i]);
      g.fillStyle = '#15181c'; g.fillRect(cx - w * 0.05, h * 0.5, w * 0.1, h * 0.2);
      g.strokeStyle = '#c8c0a8'; g.lineWidth = w * 0.035; g.lineCap = 'round';
      g.beginPath(); g.moveTo(cx, h * 0.62); g.lineTo(cx + (up ? w * 0.02 : -w * 0.02), up ? h * 0.2 : h * 0.5); g.stroke();
      g.fillStyle = up ? '#e04a3a' : '#3a7ad0'; g.beginPath(); g.arc(cx + (up ? w * 0.02 : -w * 0.02), up ? h * 0.2 : h * 0.5, w * 0.06, 0, 6.2832); g.fill();
      g.fillStyle = up ? '#3fe07a' : '#402020'; g.beginPath(); g.arc(cx, h * 0.82, w * 0.03, 0, 6.2832); g.fill();
    }
  }
  function paintMafMachine(g, w, h) {
    const gr = lgrad(g, 0, 0, w, h, [[0, '#9aae6a'], [0.45, '#5f7a4a'], [1, '#233420']]);
    rr(g, w * 0.02, h * 0.12, w * 0.96, h * 0.88, w * 0.03); g.fill();
    g.fillStyle = gr; rr(g, w * 0.02, h * 0.12, w * 0.96, h * 0.88, w * 0.03); g.fill();
    // 상단 간판
    g.fillStyle = '#e8c33a'; rr(g, w * 0.18, h * 0.02, w * 0.64, h * 0.13, 6); g.fill();
    g.fillStyle = '#3a2a10'; g.font = '900 ' + Math.round(h * 0.085) + 'px "Black Han Sans", sans-serif'; g.textAlign = 'center'; g.textBaseline = 'middle';
    g.fillText('MAKE-A-FRIEND', w * 0.5, h * 0.09);
    // 파이프 · 창
    g.fillStyle = '#3a4a3a'; g.fillRect(w * 0.06, h * 0.2, w * 0.88, h * 0.08);
    for (let i = 0; i < 3; i++) {
      const x = w * (0.08 + i * 0.3);
      g.fillStyle = '#d8b040'; rr(g, x, h * 0.32, w * 0.24, h * 0.42, 8); g.fill();
      g.fillStyle = '#182019'; rr(g, x + w * 0.03, h * 0.36, w * 0.18, h * 0.2, 6); g.fill();
      g.fillStyle = 'rgba(140,240,200,0.35)'; rr(g, x + w * 0.05, h * 0.38, w * 0.14, h * 0.06, 4); g.fill();
      g.fillStyle = '#c8342f'; g.fillRect(x + w * 0.06, h * 0.64, w * 0.12, h * 0.05);
      g.fillStyle = '#2a3328'; g.fillRect(x - w * 0.01, h * 0.74, w * 0.26, h * 0.2);
    }
    g.fillStyle = '#c8342f'; g.fillRect(w * 0.02, h * 0.92, w * 0.96, h * 0.05);
    g.fillStyle = '#e8c33a'; for (let i = 0; i < 12; i++) g.fillRect(w * (0.04 + i * 0.08), h * 0.92, w * 0.03, h * 0.05);
    g.fillStyle = 'rgba(0,0,0,0.3)'; g.fillRect(0, h * 0.96, w, h * 0.04);
  }
  function paintMafTank(g, w, h) {
    g.fillStyle = '#2a3338'; g.fillRect(w * 0.06, 0, w * 0.88, h);
    g.fillStyle = lgrad(g, 0, 0, w, h, [[0, 'rgba(150,230,210,0.5)'], [0.5, 'rgba(80,160,170,0.32)'], [1, 'rgba(40,90,110,0.5)']]);
    rr(g, w * 0.12, h * 0.06, w * 0.76, h * 0.86, 10); g.fill();
    g.fillStyle = 'rgba(255,255,255,0.3)'; g.fillRect(w * 0.18, h * 0.08, w * 0.06, h * 0.8);
    // 안에 든 인형 실루엣
    g.fillStyle = 'rgba(230,120,160,0.75)'; g.beginPath(); g.arc(w * 0.5, h * 0.42, w * 0.18, 0, 6.2832); g.fill();
    g.beginPath(); g.ellipse(w * 0.5, h * 0.68, w * 0.2, h * 0.16, 0, 0, 6.2832); g.fill();
    g.fillStyle = 'rgba(20,30,34,0.8)'; g.beginPath(); g.arc(w * 0.42, h * 0.4, w * 0.03, 0, 6.2832); g.fill(); g.beginPath(); g.arc(w * 0.58, h * 0.4, w * 0.03, 0, 6.2832); g.fill();
    g.fillStyle = '#4a5560'; g.fillRect(w * 0.02, h * 0.9, w * 0.96, h * 0.1);
    g.fillStyle = '#8f969c'; g.fillRect(w * 0.1, 0, w * 0.8, h * 0.05);
  }
  function paintScannerGate(g, w, h, powerOut) {
    g.fillStyle = '#3d454e'; g.fillRect(0, 0, w * 0.16, h); g.fillRect(w * 0.84, 0, w * 0.16, h); g.fillRect(0, 0, w, h * 0.14);
    g.fillStyle = '#8f9aa4'; g.fillRect(w * 0.04, h * 0.1, w * 0.08, h * 0.86); g.fillRect(w * 0.88, h * 0.1, w * 0.08, h * 0.86);
    const col = powerOut ? '#3a3f46' : '#5ac8ff';
    g.fillStyle = col; g.fillRect(w * 0.2, h * 0.05, w * 0.6, h * 0.035);
    const sy = h * (0.35 + 0.25 * Math.sin(time * 2));
    g.fillStyle = 'rgba(110,200,255,' + (powerOut ? 0.1 : 0.5) + ')'; g.fillRect(w * 0.14, sy, w * 0.72, h * 0.025);
    g.fillStyle = 'rgba(120,200,255,0.15)'; g.fillRect(w * 0.16, h * 0.14, w * 0.68, h * 0.8);
    g.fillStyle = '#1c2228'; g.fillRect(w * 0.08, h * 0.86, w * 0.84, h * 0.14);
  }
  function paintTurnstile(g, w, h) {
    g.fillStyle = '#3a424a'; g.fillRect(0, h * 0.3, w, h * 0.7);
    g.fillStyle = '#8f9aa4'; g.fillRect(0, h * 0.26, w, h * 0.08);
    g.fillStyle = '#5a646c'; g.fillRect(w * 0.46, 0, w * 0.08, h * 0.3);
    g.fillStyle = '#c8d2da'; for (let i = 0; i < 2; i++) { g.save(); g.translate(w * (0.22 + i * 0.56), h * 0.3); g.rotate(i ? 0.5 : -0.5); g.fillRect(-w * 0.02, -h * 0.3, w * 0.04, h * 0.3); g.restore(); }
    g.fillStyle = '#e8c33a'; g.fillRect(w * 0.08, h * 0.5, w * 0.84, h * 0.05);
    g.fillStyle = '#2a3038'; g.fillRect(0, h * 0.86, w, h * 0.14);
  }
  function paintGlassCase(g, w, h, open) {
    // 받침대
    g.fillStyle = lgrad(g, 0, h * 0.72, w, h, [[0, '#6a4a28'], [0.5, '#3e2a14'], [1, '#1a1008']]);
    g.fillRect(w * 0.04, h * 0.72, w * 0.92, h * 0.28);
    g.fillStyle = '#c8a858'; g.fillRect(w * 0.04, h * 0.72, w * 0.92, h * 0.035); g.fillRect(w * 0.04, h * 0.96, w * 0.92, h * 0.03);
    // 유리 진열장 프레임
    g.strokeStyle = '#c8a858'; g.lineWidth = Math.max(3, w * 0.03);
    g.strokeRect(w * 0.06, h * 0.12, w * 0.88, h * 0.6);
    g.fillStyle = open ? 'rgba(190,230,255,0.06)' : 'rgba(170,220,255,0.16)';
    g.fillRect(w * 0.07, h * 0.13, w * 0.86, h * 0.58);
    g.fillStyle = 'rgba(255,255,255,0.2)'; g.beginPath(); g.moveTo(w * 0.12, h * 0.13); g.lineTo(w * 0.3, h * 0.13); g.lineTo(w * 0.1, h * 0.6); g.lineTo(w * 0.07, h * 0.6); g.closePath(); g.fill();
    g.fillStyle = '#5a3a1a'; g.fillRect(w * 0.04, h * 0.1, w * 0.92, h * 0.04);
    if (open) { g.fillStyle = 'rgba(180,220,255,0.14)'; g.beginPath(); g.moveTo(w * 0.94, h * 0.12); g.lineTo(w * 1.06, h * 0.06); g.lineTo(w * 1.06, h * 0.64); g.lineTo(w * 0.94, h * 0.72); g.closePath(); g.fill(); g.stroke(); }
  }
  function paintPoppyDoll(open) {
    const c = U.makeCanvas(180, 200), g = c.getContext('2d');
    const R = 78;
    g.save(); g.translate(90, 96);
    Art.drawPoppyDoll(g, 0, 0, R, open, true);
    g.restore();
    return c;
  }
  function paintDollhouse(g, w, h) {
    g.fillStyle = '#b08860'; g.fillRect(0, h * 0.1, w, h * 0.9);
    g.fillStyle = '#c85a6a'; g.beginPath(); g.moveTo(-w * 0.04, h * 0.12); g.lineTo(w * 0.5, 0); g.lineTo(w * 1.04, h * 0.12); g.closePath(); g.fill();
    g.fillStyle = '#8a5a34'; g.fillRect(0, h * 0.5, w, h * 0.04);
    for (let j = 0; j < 2; j++) for (let i = 0; i < 3; i++) {
      const wx = w * (0.1 + i * 0.3), wy = h * (0.2 + j * 0.36), ww = w * 0.18, wh = h * 0.2;
      g.fillStyle = '#2a1c12'; g.fillRect(wx, wy, ww, wh);
      g.fillStyle = j === 0 ? 'rgba(255,200,120,0.5)' : 'rgba(120,160,200,0.24)'; g.fillRect(wx + 2, wy + 2, ww - 4, wh - 4);
      g.fillStyle = '#d8b080'; g.fillRect(wx + ww / 2 - 1, wy, 2, wh);
    }
    g.fillStyle = '#5a3a20'; g.fillRect(w * 0.42, h * 0.78, w * 0.16, h * 0.22);
  }
  function paintPillow(g, w, h) {
    const c = ['#d88aa0', '#a0b8d8', '#e0c890', '#b090c0'];
    g.fillStyle = lgrad(g, 0, 0, w, h, [[0, '#e8b0c0'], [1, '#7a4a5c']]);
    g.beginPath(); g.ellipse(w * 0.5, h * 0.5, w * 0.46, h * 0.44, 0, 0, 6.2832); g.fill();
    g.fillStyle = 'rgba(255,255,255,0.25)'; g.beginPath(); g.ellipse(w * 0.4, h * 0.34, w * 0.2, h * 0.12, -0.3, 0, 6.2832); g.fill();
  }
  function paintToyHeap(g, w, h, seed) {
    const r = rng(Math.floor(seed * 91) + 3);
    const cols = ['#d94a4a', '#4a7ad9', '#d9c14a', '#53b06a', '#b35ad9', '#e08a3a'];
    for (let i = 0; i < 9; i++) {
      const cx = w * (0.14 + r() * 0.72), cy = h * (0.35 + r() * 0.55), rr2 = h * (0.16 + r() * 0.14);
      g.fillStyle = cols[i % cols.length];
      g.beginPath(); g.arc(cx, cy, rr2, 0, 6.2832); g.fill();
      g.fillStyle = 'rgba(255,255,255,0.22)'; g.beginPath(); g.arc(cx - rr2 * 0.3, cy - rr2 * 0.3, rr2 * 0.3, 0, 6.2832); g.fill();
    }
  }
  function paintVentFan(g, w, h) {
    g.fillStyle = '#2c3238'; g.fillRect(0, 0, w, h);
    const cx = w * 0.5, cy = h * 0.45, R = w * 0.4;
    g.fillStyle = '#101418'; g.beginPath(); g.arc(cx, cy, R, 0, 6.2832); g.fill();
    g.save(); g.translate(cx, cy); g.rotate(time * (time % 1 < 0.5 ? 3.2 : 3.2) * 0.6);
    for (let i = 0; i < 4; i++) { g.rotate(Math.PI / 2); g.fillStyle = i % 2 ? '#7a848c' : '#5a646c'; g.beginPath(); g.ellipse(R * 0.5, 0, R * 0.42, R * 0.17, 0.35, 0, 6.2832); g.fill(); }
    g.restore();
    g.strokeStyle = '#3a4248'; g.lineWidth = Math.max(1.5, w * 0.03);
    for (let i = -3; i <= 3; i++) { g.beginPath(); g.moveTo(cx - R, cy + i * R * 0.28); g.lineTo(cx + R, cy + i * R * 0.28); g.stroke(); }
    g.fillStyle = '#c8342f'; g.fillRect(w * 0.1, h * 0.88, w * 0.8, h * 0.06);
  }
  function paintGrate(g, w, h) {
    g.fillStyle = '#3a4046'; rr(g, 0, 0, w, h, h * 0.08); g.fill();
    g.fillStyle = '#0c0f12'; g.fillRect(w * 0.06, h * 0.1, w * 0.88, h * 0.8);
    g.fillStyle = '#4a5258';
    for (let i = 0; i < 5; i++) g.fillRect(w * 0.08, h * (0.16 + i * 0.15), w * 0.84, h * 0.06);
    g.strokeStyle = 'rgba(0,0,0,0.5)'; g.lineWidth = 2; rr(g, 1, 1, w - 2, h - 2, h * 0.08); g.stroke();
  }
  function paintStairs(g, w, h) {
    g.fillStyle = '#242a30'; g.fillRect(0, 0, w, h);
    const n = 8;
    for (let i = 0; i < n; i++) {
      const x0 = w * (i / n), y = h * (1 - (i + 1) / n);
      g.fillStyle = i % 2 ? '#6a747c' : '#56606a';
      g.fillRect(x0, y, w / n, h * (i + 1) / n);
      g.fillStyle = 'rgba(0,0,0,0.35)'; g.fillRect(x0, y + h * (i + 1) / n - 3, w / n, 3);
    }
    g.strokeStyle = '#8f9aa4'; g.lineWidth = 2; g.beginPath(); g.moveTo(0, h * 0.95); g.lineTo(w, h * 0.05); g.stroke();
  }
  function paintBelt(g, w, h) {
    g.fillStyle = '#1c2024'; g.fillRect(0, 0, w, h);
    g.fillStyle = '#2c3238'; g.fillRect(0, 0, w, h * 0.16);
    const off = (time * 0.6) % 1;
    for (let x = -1; x < w / 12 + 1; x++) {
      const px = (x + off) * 12;
      g.fillStyle = 'rgba(150,160,170,0.25)'; g.fillRect(px, h * 0.16, 3, h * 0.62);
    }
    g.fillStyle = '#565e66'; g.fillRect(0, h * 0.76, w, h * 0.24);
    g.fillStyle = '#8f969c'; for (let x = 10; x < w; x += Math.max(18, w / 8)) { g.beginPath(); g.arc(x, h * 0.86, Math.max(2, h * 0.08), 0, 6.2832); g.fill(); }
  }
  function paintTrainCar(g, w, h, col) {
    g.fillStyle = lgrad(g, 0, 0, w, h, [[0, col], [1, 'rgba(0,0,0,0.55)']]);
    rr(g, 0, h * 0.1, w, h * 0.82, w * 0.1); g.fill();
    g.fillStyle = 'rgba(255,255,255,0.3)'; g.fillRect(w * 0.1, h * 0.16, w * 0.8, h * 0.12);
    g.fillStyle = '#1a1d22'; g.beginPath(); g.arc(w * 0.28, h * 0.94, h * 0.1, 0, 6.2832); g.fill(); g.beginPath(); g.arc(w * 0.72, h * 0.94, h * 0.1, 0, 6.2832); g.fill();
  }
  function paintStanchion(g, w, h) {
    const cx = w * 0.5;
    g.fillStyle = '#c8a858'; g.fillRect(cx - w * 0.09, h * 0.12, w * 0.18, h * 0.88);
    g.beginPath(); g.arc(cx, h * 0.1, w * 0.22, 0, 6.2832); g.fill();
    g.fillStyle = '#e8d088'; g.beginPath(); g.arc(cx, h * 0.1, w * 0.1, 0, 6.2832); g.fill();
    g.fillStyle = '#8a7038'; g.beginPath(); g.ellipse(cx, h * 0.98, w * 0.36, h * 0.03, 0, 0, 6.2832); g.fill();
  }

  // 문 패널 텍스처 (열림 애니메이션과 무관하게 닫힘 상태만)
  function doorCanvas(d) {
    const key = 'door|' + d.id;
    if (sprCache.has(key)) return sprCache.get(key);
    const col = d.color || '#8a949c';
    const cv = U.makeCanvas(128, 192), g = cv.getContext('2d');
    const gr = vgrad(g, 0, 0, 0, 192, [[0, col], [0.5, Art.shade(col, -18)], [1, Art.shade(col, -52)]]);
    g.fillStyle = gr; g.fillRect(0, 0, 128, 192);
    // 가로 리브
    for (let i = 0; i < 6; i++) { g.fillStyle = 'rgba(0,0,0,0.28)'; g.fillRect(4, 16 + i * 30, 120, 5); g.fillStyle = 'rgba(255,255,255,0.14)'; g.fillRect(4, 21 + i * 30, 120, 2); }
    if (d.kind === 'slide' || d.kind === 'swing') {
      g.fillStyle = 'rgba(10,16,24,0.85)'; g.fillRect(26, 26, 76, 52);
      g.fillStyle = 'rgba(120,190,240,0.35)'; g.fillRect(30, 30, 68, 44);
      g.fillStyle = 'rgba(255,255,255,0.25)'; g.beginPath(); g.moveTo(34, 30); g.lineTo(58, 30); g.lineTo(34, 62); g.closePath(); g.fill();
    }
    if (d.kind === 'rollup' || d.kind === 'shutter') {
      g.fillStyle = 'rgba(0,0,0,0.35)'; for (let y = 0; y < 192; y += 12) g.fillRect(0, y, 128, 3);
      g.fillStyle = '#e8c945'; g.fillRect(0, 88, 128, 16);
      g.fillStyle = 'rgba(0,0,0,0.8)'; for (let x = -16; x < 128; x += 24) { g.beginPath(); g.moveTo(x, 104); g.lineTo(x + 10, 88); g.lineTo(x + 20, 88); g.lineTo(x + 10, 104); g.closePath(); g.fill(); }
    }
    if (d.kind === 'vent') {
      g.fillStyle = '#1c2226'; g.fillRect(0, 0, 128, 192);
      g.fillStyle = '#5a646c'; for (let i = 0; i < 8; i++) g.fillRect(8, 10 + i * 22, 112, 9);
    }
    // 손잡이 · 하단 킥 플레이트
    g.fillStyle = '#c8d0d8'; g.fillRect(104, 96, 8, 26);
    g.fillStyle = '#5a626a'; g.fillRect(6, 168, 116, 18);
    g.fillStyle = 'rgba(0,0,0,0.4)'; g.fillRect(0, 0, 6, 192); g.fillRect(122, 0, 6, 192);
    sprCache.set(key, cv);
    return cv;
  }

  /* ================= 1인칭 그랩팩 손 · 케이블 (화면 좌표계) ================= */
  function projectCss(cam, x, y, z) {
    const dx = x - cam.px, dz = z - cam.pz;
    const depth = dx * cam.dirX + dz * cam.dirZ;
    const lat = dx * cam.rightX + dz * cam.rightZ;
    const projC = (cssH / 2) / PROJ_T;
    const horizonC = cssH / 2 + U.clamp(cam.pitch, -1.15, 1.15) * 0.82 * projC;
    const tanHalfC = PROJ_T * (cssW / cssH);
    return { sx: cssW / 2 + (lat / depth) * projC, sy: horizonC - (y - cam.eye) * projC / depth, depth: depth, projC: projC, horizonC: horizonC, tanHalfC: tanHalfC };
  }

  function drawGauntlet(g, hd, firing, t, ph) {
    const main = hd.col, dark = hd.colD, glow = hd.glow;
    // ---- 소매(팔목) : 화면 아래로 이어지는 작업복 ----
    g.beginPath();
    g.moveTo(-46, 8); g.lineTo(46, 8); g.lineTo(66, 300); g.lineTo(88, 520); g.lineTo(-88, 520); g.lineTo(-66, 300); g.closePath();
    g.fillStyle = lgrad(g, -60, 0, 70, 0, [[0, '#3a4a68'], [0.4, '#26324a'], [1, '#0e1420']]);
    g.fill();
    g.strokeStyle = 'rgba(0,0,0,0.45)'; g.lineWidth = 2; g.stroke();
    // 주름
    g.strokeStyle = 'rgba(0,0,0,0.35)'; g.lineWidth = 3;
    for (let i = 0; i < 4; i++) { g.beginPath(); g.moveTo(-56 - i * 5, 80 + i * 70); g.quadraticCurveTo(0, 96 + i * 70, 56 + i * 5, 80 + i * 70); g.stroke(); }
    g.strokeStyle = 'rgba(160,190,255,0.12)'; g.lineWidth = 2;
    g.beginPath(); g.moveTo(-30, 20); g.lineTo(-46, 480); g.stroke();
    // ---- 손목 커프 (금속) ----
    g.fillStyle = lgrad(g, -52, 0, 52, 0, [[0, '#a4b0bc'], [0.45, '#68737d'], [1, '#2b3239']]);
    rr(g, -52, -16, 104, 46, 12); g.fill();
    g.strokeStyle = 'rgba(0,0,0,0.5)'; g.lineWidth = 2; rr(g, -52, -16, 104, 46, 12); g.stroke();
    g.fillStyle = 'rgba(255,255,255,0.25)'; rr(g, -46, -12, 92, 9, 5); g.fill();
    g.fillStyle = '#2a3037';
    [-38, -12, 14, 40].forEach((bx) => { g.beginPath(); g.arc(bx, 4, 4.2, 0, 6.2832); g.fill(); });
    // ---- 손등 하우징 ----
    const hg = lgrad(g, -54, -100, 54, -8, [[0, lighten(main, 34)], [0.45, main], [1, dark]]);
    g.fillStyle = hg; rr(g, -54, -106, 108, 98, 26); g.fill();
    g.strokeStyle = 'rgba(6,10,22,0.65)'; g.lineWidth = 3; rr(g, -54, -106, 108, 98, 26); g.stroke();
    // 패널
    g.fillStyle = 'rgba(8,14,30,0.55)'; rr(g, -38, -94, 76, 60, 12); g.fill();
    g.strokeStyle = 'rgba(255,255,255,0.14)'; g.lineWidth = 1.6; rr(g, -36, -92, 72, 56, 11); g.stroke();
    // 발광 스트립
    const pulse = firing ? (0.75 + 0.25 * Math.sin(t * 34 + ph)) : (0.62 + 0.2 * Math.sin(t * 2.3 + ph));
    g.save();
    g.globalAlpha = pulse;
    g.shadowColor = glow; g.shadowBlur = 18;
    g.fillStyle = glow; rr(g, -11, -88, 22, 48, 7); g.fill();
    g.fillStyle = 'rgba(255,255,255,0.75)'; rr(g, -5, -83, 10, 30, 4); g.fill();
    g.restore();
    // 리벳 · 상태등
    g.fillStyle = '#b8c2cc'; [-44, 44].forEach((bx) => { g.beginPath(); g.arc(bx, -98, 4.2, 0, 6.2832); g.fill(); g.beginPath(); g.arc(bx, -20, 4.2, 0, 6.2832); g.fill(); });
    g.fillStyle = glow; g.beginPath(); g.arc(40, -84, 4.5, 0, 6.2832); g.fill();
    // ---- 케이블 릴 (손목 위 — 발사 시 회전) ----
    g.save();
    g.translate(-34, -6);
    g.fillStyle = '#1b2027'; g.beginPath(); g.arc(0, 0, 19, 0, 6.2832); g.fill();
    g.rotate(firing ? t * 16 : t * 1.2);
    g.strokeStyle = '#c88448'; g.lineWidth = 4;
    for (let i = 0; i < 3; i++) { g.beginPath(); g.arc(0, 0, 13 - i * 3.4, i * 1.1, i * 1.1 + 4.2); g.stroke(); }
    g.restore();
    g.fillStyle = '#8a949d'; g.beginPath(); g.arc(-34, -6, 6, 0, 6.2832); g.fill();
    // ---- 손가락 4개 (구부린 관절 + 벨크로 패드 + 금속 마디판) ----
    const fxs = [-36, -12, 12, 36];
    for (let i = 0; i < 4; i++) {
      const fx = fxs[i];
      const curl = firing ? 0.03 : 0.06;
      g.save();
      g.translate(fx, -102);
      g.rotate((i - 1.5) * 0.05 + (i < 2 ? -curl : curl) * 0.6);
      // proximal
      g.fillStyle = lgrad(g, -11, 0, 12, 0, [[0, lighten(main, 30)], [0.5, main], [1, dark]]);
      rr(g, -10.5, -46, 21, 50, 10); g.fill();
      g.strokeStyle = 'rgba(6,10,22,0.6)'; g.lineWidth = 2; rr(g, -10.5, -46, 21, 50, 10); g.stroke();
      // knuckle
      g.fillStyle = dark; g.beginPath(); g.arc(0, 0, 11, 0, 6.2832); g.fill();
      g.fillStyle = 'rgba(255,255,255,0.14)'; g.beginPath(); g.arc(-3, -3, 4, 0, 6.2832); g.fill();
      // distal
      g.fillStyle = lgrad(g, -9, 0, 10, 0, [[0, lighten(main, 22)], [0.5, main], [1, dark]]);
      rr(g, -9, -84, 18, 44, 9); g.fill();
      g.strokeStyle = 'rgba(6,10,22,0.6)'; g.lineWidth = 2; rr(g, -9, -84, 18, 44, 9); g.stroke();
      // 금속 마디판
      g.fillStyle = '#8a949e'; rr(g, -6, -56, 12, 18, 4); g.fill();
      // 손끝 그립 패드
      g.fillStyle = '#e8c84a'; rr(g, -7.5, -92, 15, 14, 6); g.fill();
      g.fillStyle = 'rgba(120,86,10,0.5)'; g.fillRect(-6.5, -87, 13, 2); g.fillRect(-6.5, -82.5, 13, 2);
      g.restore();
    }
    // ---- 엄지 (안쪽) ----
    g.save();
    g.translate(48, -36);
    g.rotate(-0.72);
    g.fillStyle = dark; g.beginPath(); g.arc(0, 0, 12, 0, 6.2832); g.fill();
    g.fillStyle = lgrad(g, -11, 0, 12, 0, [[0, lighten(main, 28)], [0.5, main], [1, dark]]);
    rr(g, -10.5, -46, 21, 48, 10); g.fill();
    g.strokeStyle = 'rgba(6,10,22,0.6)'; g.lineWidth = 2; rr(g, -10.5, -46, 21, 48, 10); g.stroke();
    g.fillStyle = '#e8c84a'; rr(g, -8, -60, 16, 16, 6); g.fill();
    g.restore();
    // 발사 중 입자 스파크
    if (firing) {
      g.save(); g.globalCompositeOperation = 'lighter';
      const gg = g.createRadialGradient(0, -150, 0, 0, -150, 90);
      gg.addColorStop(0, hexA(glow, 0.42)); gg.addColorStop(1, hexA(glow, 0));
      g.fillStyle = gg; g.beginPath(); g.arc(0, -150, 90, 0, 6.2832); g.fill();
      g.restore();
    }
  }
  function hexA(hex, a) {
    const h = hex.replace('#', '');
    const r = parseInt(h.substr(0, 2), 16), gg = parseInt(h.substr(2, 2), 16), b = parseInt(h.substr(4, 2), 16);
    return 'rgba(' + r + ',' + gg + ',' + b + ',' + a + ')';
  }
  function lighten(hex, amt) {
    const h = hex.replace('#', '');
    let r = parseInt(h.substr(0, 2), 16) + amt, gg = parseInt(h.substr(2, 2), 16) + amt, b = parseInt(h.substr(4, 2), 16) + amt;
    r = U.clamp(r, 0, 255) | 0; gg = U.clamp(gg, 0, 255) | 0; b = U.clamp(b, 0, 255) | 0;
    return 'rgb(' + r + ',' + gg + ',' + b + ')';
  }

  function drawViewHands(g, G, cam) {
    const p = G.player;
    const t = time;
    const bob = p.bob || 0, spd = p.speed || 0;
    const runK = Math.min(1, spd * 0.9);
    const sc = Math.max(0.62, Math.min(1.3, cssH / 540)) * (cssW < cssH ? 0.9 : 1);
    const sides = [
      { side: 'L', on: G.hasBlue, col: '#2f66c8', colD: '#10265a', glow: '#58b4ff', cx: cssW * 0.16, ang: 0.62 },
      { side: 'R', on: G.hasRed, col: '#c32a36', colD: '#57101a', glow: '#ff4a5c', cx: cssW * 0.84, ang: -0.62 },
    ];
    for (let si = 0; si < 2; si++) {
      const hd = sides[si];
      if (!hd.on) continue;
      const st = G.hands[hd.side];
      const rec = Math.min(1, st.animT || 0);
      const firing = (st.state === 'fly' || st.state === 'attached' || st.state === 'pull' || st.state === 'retract');
      const ph = hd.side === 'L' ? 0 : 1.3;
      const sway = Math.sin(t * 7.4 + ph) * 6 * runK * sc;
      const jog = Math.sin(t * 14.8 + ph) * 5 * runK * sc;
      const sgn = hd.side === 'L' ? -1 : 1;
      const baseX = hd.cx + sway + sgn * (rec * 16 * sc + (firing ? 20 * sc : 0));
      const baseY = cssH + 16 * sc + bob * 90 * sc + jog + Math.sin(t * 1.7 + ph) * 4 * sc + rec * 34 * sc + (firing ? 26 * sc : 0);
      const ang = hd.ang * (1 - rec * 0.25) + (firing ? -sgn * 0.12 : 0);
      g.save();
      g.translate(baseX, baseY);
      g.rotate(ang);
      g.scale(sc * 0.96, sc * 0.96);
      if (hd.side === 'R') g.scale(-1, 1);
      drawGauntlet(g, hd, firing, t, ph);
      g.restore();

      if (firing) {
        // 손끝(총구) 화면 좌표
        const tipOff = 130 * sc * 0.96;
        const tx0 = baseX + Math.sin(ang) * tipOff, ty0 = baseY - Math.cos(ang) * tipOff;
        const pr = projectCss(cam, st.wx, st.wy, st.wz);
        if (pr && pr.depth > 0.12) {
          let k = 1;
          if (st.state === 'fly') k = U.clamp((st.t || 0) / (st.dur || 0.16), 0, 1);
          else if (st.state === 'retract') k = 1 - U.clamp((st.t || 0) / (st.dur || 0.18), 0, 1);
          if (pr.sx > -40 && pr.sx < cssW + 40 && pr.sy > -40 && pr.sy < cssH + 40) {
            const hx = tx0 + (pr.sx - tx0) * k, hy = ty0 + (pr.sy - ty0) * k;
            const dx = hx - tx0, dy = hy - ty0;
            const len = Math.hypot(dx, dy);
            const sag = Math.min(60 * sc, 10 * sc + len * 0.06);
            const nx = -dy / (len || 1), ny = dx / (len || 1);
            const mx = (tx0 + hx) / 2 + nx * (hd.side === 'L' ? sag : -sag), my = (ty0 + hy) / 2 + ny * (hd.side === 'L' ? sag : -sag);
            // 케이블 (외곽 → 본체 → 하이라이트)
            g.save();
            g.lineCap = 'round';
            g.strokeStyle = 'rgba(6,8,12,0.85)'; g.lineWidth = 10 * sc;
            g.beginPath(); g.moveTo(tx0, ty0); g.quadraticCurveTo(mx, my, hx, hy); g.stroke();
            g.strokeStyle = hd.col; g.lineWidth = 6.4 * sc;
            g.beginPath(); g.moveTo(tx0, ty0); g.quadraticCurveTo(mx, my, hx, hy); g.stroke();
            g.strokeStyle = 'rgba(255,255,255,0.28)'; g.lineWidth = 1.6 * sc;
            g.beginPath(); g.moveTo(tx0, ty0); g.quadraticCurveTo(mx, my, hx, hy); g.stroke();
            // 장력 일렁임(부착 중)
            if (st.state === 'attached' || st.state === 'pull') {
              const jx = nx * Math.sin(t * 40) * 3 * sc, jy = ny * Math.sin(t * 40) * 3 * sc;
              g.strokeStyle = 'rgba(255,255,255,0.16)'; g.lineWidth = 1.2 * sc;
              g.beginPath(); g.moveTo(tx0, ty0); g.quadraticCurveTo(mx + jx, my + jy, hx, hy); g.stroke();
            }
            g.restore();
            // 날아가는/붙은 손
            const hAng = Math.atan2(hy - ty0, hx - tx0) + Math.PI / 2;
            g.save();
            g.translate(hx, hy); g.rotate(hAng); g.scale(sc * 0.78, sc * 0.78);
            g.save();
            g.globalCompositeOperation = 'lighter';
            const gl = g.createRadialGradient(0, 0, 0, 0, 0, 70);
            gl.addColorStop(0, hexA(hd.glow, 0.4)); gl.addColorStop(1, hexA(hd.glow, 0));
            g.fillStyle = gl; g.beginPath(); g.arc(0, 0, 70, 0, 6.2832); g.fill();
            g.restore();
            g.fillStyle = lgrad(g, -20, 0, 20, 0, [[0, lighten(hd.col, 30)], [0.5, hd.col], [1, hd.colD]]);
            rr(g, -22, -26, 44, 46, 14); g.fill();
            g.strokeStyle = 'rgba(6,10,22,0.7)'; g.lineWidth = 2.4; rr(g, -22, -26, 44, 46, 14); g.stroke();
            for (let i = 0; i < 4; i++) { g.fillStyle = hd.col; rr(g, -20 + i * 10.5, -52, 8.5, 30, 4); g.fill(); g.fillStyle = '#e8c84a'; rr(g, -19 + i * 10.5, -56, 6.5, 9, 3); g.fill(); }
            g.fillStyle = hd.glow; g.beginPath(); g.arc(0, -4, 7, 0, 6.2832); g.fill();
            g.fillStyle = 'rgba(255,255,255,0.6)'; g.beginPath(); g.arc(-2, -6, 2.6, 0, 6.2832); g.fill();
            g.restore();
          }
        }
      }
    }
  }

  /* ================= 화면 표시(동료 태그 · 말풍선 · 목표 화살표) ================= */
  const ALLY_TAG_COL2 = { '사망': '#9aa0aa', '도망 중': '#ff6a6a', '숨는 중': '#e08080', '지원 중': '#c4a0ff', '수색 중': '#ffd24a', '이동 중': '#78c0ff', '퓨즈 찾는 중': '#5fe6ff', '테이프 찾는 중': '#7af0aa', '퓨즈 장전 중': '#ffb95a', '점검 중': '#8ae896' };
  function drawScreenMarkers(g, G, cam) {
    const list = G.allies || [];
    const shown = [];
    for (let i = 0; i < list.length; i++) {
      const a = list[i];
      const pr = projectCss(cam, a.x, (a.y || 0) + 1.85, a.z);
      if (!pr || pr.depth < 0.45 || pr.depth > 26) continue;
      if (pr.sx < -30 || pr.sx > cssW + 30 || pr.sy < -20 || pr.sy > cssH + 20) continue;
      // 벽 가림 검사
      const col = Math.floor(pr.sx / cssW * bw);
      if (col >= 0 && col < bw && zbuf[col] < pr.depth - 0.25) continue;
      shown.push({ a: a, pr: pr });
    }
    shown.sort((u, v) => u.pr.depth - v.pr.depth);
    const bubSet = {};
    for (let i = 0; i < Math.min(3, shown.length); i++) if (shown[i].a.bubble && shown[i].a.bubbleT > 0) bubSet[i] = 1;
    const fs = Math.max(9.5, Math.min(13, cssW / 78));
    for (let i = shown.length - 1; i >= 0; i--) {
      const a = shown[i].a, pr = shown[i].pr;
      const tag = PT.Game.allyTag ? PT.Game.allyTag(a) : (a.tag || '');
      const col = ALLY_TAG_COL2[tag] || '#ffd24a';
      if (a.state === 'down') continue;
      const label = a.name + ' · ' + tag;
      g.save();
      g.font = '700 ' + fs.toFixed(1) + 'px "Pretendard","Noto Sans KR",sans-serif';
      g.textAlign = 'center'; g.textBaseline = 'middle';
      const tw = g.measureText(label).width;
      const by = U.clamp(pr.sy - 14, 8, cssH - 20);
      g.fillStyle = 'rgba(8,10,16,0.72)';
      rr(g, pr.sx - tw / 2 - 6, by - fs * 0.75, tw + 12, fs * 1.5, 5); g.fill();
      g.strokeStyle = 'rgba(255,255,255,0.10)'; g.lineWidth = 1; g.stroke();
      g.fillStyle = col; g.fillText(label, pr.sx, by + 0.5);
      if (bubSet[i]) {
        g.font = '700 ' + (fs + 0.5).toFixed(1) + 'px "Pretendard","Noto Sans KR",sans-serif';
        const bw2 = Math.min(cssW - 24, g.measureText(a.bubble).width + 18);
        const byy = by - fs * 1.1 - fs * 1.7;
        if (byy > 4) {
          g.fillStyle = 'rgba(248,244,236,0.95)';
          rr(g, U.clamp(pr.sx - bw2 / 2, 6, cssW - bw2 - 6), byy, bw2, fs * 1.8, 6); g.fill();
          g.fillStyle = '#14161c'; g.fillText(a.bubble, U.clamp(pr.sx, 6 + bw2 / 2, cssW - 6 - bw2 / 2), byy + fs * 0.95, bw2 - 10);
        }
      }
      g.restore();
    }
    // 목표 방향 화살표 (화면 밖/가려졌을 때)
    const tgt = G.objectiveTarget && G.objectiveTarget();
    if (tgt) {
      const pr = projectCss(cam, tgt.x, 1.0, tgt.z);
      let inView = false;
      if (pr && pr.depth > 0.6 && Math.abs(pr.sx - cssW / 2) < cssW * 0.42 && pr.sy > 40 && pr.sy < cssH - 60) {
        const col = Math.floor(pr.sx / cssW * bw);
        if (!(col >= 0 && col < bw && zbuf[col] < pr.depth - 0.4)) inView = true;
      }
      if (!inView) {
        const dx = tgt.x - G.player.x, dz = tgt.z - G.player.z;
        const relR = dx * cam.rightX + dz * cam.rightZ, relF = dx * cam.dirX + dz * cam.dirZ;
        const ang = Math.atan2(relR, Math.max(0.001, relF));
        const rx = Math.min(cssW, cssH) * 0.30;
        const px = cssW / 2 + Math.sin(ang) * rx, py = cssH * 0.5 - Math.cos(ang) * rx * 0.86;
        g.save();
        g.translate(px, py); g.rotate(ang);
        g.fillStyle = 'rgba(255,210,90,0.92)';
        g.beginPath(); g.moveTo(0, -14); g.lineTo(9, 8); g.lineTo(0, 3); g.lineTo(-9, 8); g.closePath(); g.fill();
        g.restore();
      }
    }
  }
})();
