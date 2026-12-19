/* 바이스 6 : 레오니다 — Canvas 2D 탑다운 폴백 렌더러 (WebGL 차단 환경용) */
(function () {
  const VC6 = window.VC6;
  const U = VC6.U;
  const City = VC6.City;
  const VTYPES = VC6.VTYPE;
  const R2 = (VC6.Renderer2D = { kind: '2d' });
  let canvas = null, ctx = null, W = 0, H = 0, dpr = 1;
  let ppm = 7, camX = 0, camZ = 0, viewL = 0, viewT = 0;
  let pats = null, patCanvases = {};

  R2.init = function (cv) {
    canvas = cv;
    ctx = canvas.getContext('2d', { alpha: false });
    if (!ctx) throw new Error('2D context unavailable');
    R2.resize();
  };
  R2.resize = function () {
    if (!canvas) return;
    const cw = canvas.clientWidth || window.innerWidth, ch = canvas.clientHeight || window.innerHeight;
    dpr = Math.min(window.devicePixelRatio || 1, 2);
    const w = Math.max(320, Math.floor(cw * dpr)), h = Math.max(200, Math.floor(ch * dpr));
    if (canvas.width !== w || canvas.height !== h) { canvas.width = w; canvas.height = h; }
    W = cw; H = ch;
    ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
  };
  R2.setScale = function () {};
  R2.dispose = function () { ctx = null; canvas = null; };

  const X = (wx) => (wx - viewL) * ppm;
  const Y = (wz) => (wz - viewT) * ppm;

  function palette(phase) {
    const info = VC6.Game.todInfo(phase);
    const n = info.night;
    const daySand = [226, 200, 143], nightSand = [72, 62, 58];
    const mix = (a, b, t) => [U.lerp(a[0], b[0], t), U.lerp(a[1], b[1], t), U.lerp(a[2], b[2], t)];
    return {
      night: n, sunset: info.sunset,
      sand: mix(daySand, nightSand, n),
      ground: mix([52, 58, 62], [18, 18, 30], n),
      road: mix([44, 44, 58], [16, 16, 28], n),
      walk: mix([128, 128, 140], [44, 44, 62], n),
      lot: mix([70, 72, 84], [26, 26, 40], n),
      grass: mix([56, 132, 74], [22, 52, 42], n),
      oceanA: mix([36, 196, 210], [10, 40, 78], n), oceanB: mix([16, 86, 178], [6, 18, 56], n),
      harbor: mix([106, 108, 118], [38, 40, 52], n),
      isNight: n > 0.45, n
    };
  }

  function roundRect(x, y, w, h, r) {
    ctx.beginPath();
    ctx.moveTo(x + r, y);
    ctx.arcTo(x + w, y, x + w, y + h, r);
    ctx.arcTo(x + w, y + h, x, y + h, r);
    ctx.arcTo(x, y + h, x, y, r);
    ctx.arcTo(x, y, x + w, y, r);
    ctx.closePath();
  }

  // ---- 3D 아틀라스에서 탑다운용 텍스처 타일을 떼어 패턴으로 ----
  function buildPats() {
    const AT = VC6.TexAtlas;
    if (!AT || !AT.build) { pats = {}; return; }
    const atlas = AT.build();
    const ID = AT.ID;
    const list = {
      asphalt: [ID.ASPHALT, 0.30], sidewalk: [ID.SIDEWALK, 0.30], sand: [ID.SAND, 0.26],
      grass: [ID.GRASS, 0.34], lot: [ID.ASPHALT_LOT, 0.32], wood: [ID.WOOD, 0.32],
      concrete: [ID.CONCRETE, 0.30], roof: [ID.ROOF, 0.34], tile: [ID.TILE, 0.30],
      glassA: [ID.GLASS_A, 0.30], hedge: [ID.HEDGE, 0.30], stone: [ID.STONE, 0.30]
    };
    pats = {};
    for (const k in list) {
      const id = list[k][0];
      const tx = (id % 8) * 256, ty = Math.floor(id / 8) * 256;
      const c = document.createElement('canvas');
      c.width = c.height = 256;
      const cc = c.getContext('2d');
      // 탑다운에서는 확대되어 얼룩이 커지므로 대비를 낮춰 부드럽게
      cc.fillStyle = '#8e8e8e';
      cc.fillRect(0, 0, 256, 256);
      cc.globalAlpha = 0.52;
      cc.drawImage(atlas, tx, ty, 256, 256, 0, 0, 256, 256);
      cc.globalAlpha = 1;
      patCanvases[k] = c;
      pats[k] = ctx.createPattern(c, 'repeat');
    }
  }

  // 월드 좌표 기준 패턴 채우기 (타일 = tileWorld 미터)
  function fillTex(name, tileWorld, x0, z0, w, h, tint) {
    const p = pats && pats[name];
    const px = X(x0), py = Y(z0), pw = w * ppm, ph = h * ppm;
    if (!p) { ctx.fillStyle = tint || '#888'; ctx.fillRect(px, py, pw, ph); return; }
    const tw = Math.max(1, tileWorld * ppm);
    const s = tw / 256;
    try {
      p.setTransform(new DOMMatrix([s, 0, 0, s, X(0) % tw, Y(0) % tw]));
    } catch (e) {}
    ctx.fillStyle = p;
    ctx.fillRect(px, py, pw, ph);
    if (tint) { ctx.fillStyle = tint; ctx.fillRect(px, py, pw, ph); }
  }

  // ================= 파손·붕괴 건물 2D 연출 =================
  function drawDamageOverlay2D(b, n) {
    const rnd = U.rng((b.id * 131 + 17) | 0);
    const bx = X(b.x0), bz = Y(b.z0), bw = (b.x1 - b.x0) * ppm, bh = (b.z1 - b.z0) * ppm;
    // 그을음 얼룩
    ctx.save();
    for (let i = 0; i < 8; i++) {
      const ux = bx + rnd() * bw, uz = bz + rnd() * bh;
      const rr = Math.max(4, (0.8 + rnd() * 1.8) * ppm);
      ctx.fillStyle = 'rgba(8,8,12,' + (0.26 + rnd() * 0.28).toFixed(2) + ')';
      ctx.beginPath(); ctx.ellipse(ux, uz, rr, rr * (0.6 + rnd() * 0.5), rnd() * 3, 0, Math.PI * 2); ctx.fill();
    }
    // 균열선
    ctx.strokeStyle = 'rgba(4,4,8,0.85)';
    ctx.lineWidth = Math.max(1, ppm * 0.12);
    for (let i = 0; i < 6; i++) {
      let x = bx + rnd() * bw, y = bz + rnd() * bh;
      ctx.beginPath(); ctx.moveTo(x, y);
      for (let k = 0; k < 4; k++) { x += (rnd() - 0.5) * 3 * ppm; y += (rnd() - 0.5) * 3 * ppm; ctx.lineTo(x, y); }
      ctx.stroke();
    }
    // 깨진 유리 반짝임
    ctx.fillStyle = 'rgba(150,225,255,' + (0.5 + 0.3 * n) + ')';
    for (let i = 0; i < 9; i++) {
      const gx = bx + rnd() * bw, gy = bz + rnd() * bh;
      ctx.fillRect(gx, gy, Math.max(1.2, ppm * 0.16), Math.max(1.2, ppm * 0.16));
    }
    ctx.restore();
  }

  function drawPartialRuin2D(b, n) {
    const bx = X(b.x0), bz = Y(b.z0), bw = (b.x1 - b.x0) * ppm, bh = (b.z1 - b.z0) * ppm;
    ctx.save();
    // 무너져 내린 어두운 내부
    ctx.fillStyle = 'rgba(22,20,22,0.96)';
    ctx.fillRect(bx + 1.5, bz + 1.5, bw - 3, bh - 3);
    fillTex('roof', 10, b.x0, b.z0, b.x1 - b.x0, b.z1 - b.z0, 'rgba(40,38,36,0.5)');
    // 잔존 외벽 (드문드문 남은 벽 조각)
    const rnd = U.rng((b.id * 211 + 53) | 0);
    const th = Math.max(2.4, ppm * 0.42);
    const wallC = 'rgba(128,124,118,0.95)', wallD = 'rgba(84,80,76,0.95)';
    const seg = 5;
    const sides = [
      { x: bx, y: bz, w: bw, h: th, hor: true, len: bw }, { x: bx, y: bz + bh - th, w: bw, h: th, hor: true, len: bw },
      { x: bx, y: bz, w: th, h: bh, hor: false, len: bh }, { x: bx + bw - th, y: bz, w: th, h: bh, hor: false, len: bh }
    ];
    for (const sd of sides) {
      const sl = sd.len / seg;
      for (let k = 0; k < seg; k++) {
        if (rnd() < 0.34) continue; // 완전히 무너진 구간
        ctx.fillStyle = rnd() < 0.5 ? wallC : wallD;
        if (sd.hor) ctx.fillRect(sd.x + k * sl + 1, sd.y, sl - 2, sd.h);
        else ctx.fillRect(sd.x, sd.y + k * sl + 1, sd.w, sl - 2);
      }
    }
    // 드러난 바닥 슬래브
    ctx.strokeStyle = 'rgba(170,166,160,0.5)'; ctx.lineWidth = Math.max(1, ppm * 0.14);
    for (let k = 1; k <= 2; k++) {
      ctx.strokeRect(bx + bw * 0.12 * k, bz + bh * 0.12 * k, bw * (1 - 0.24 * k), bh * (1 - 0.24 * k));
    }
    // 철골·철근
    ctx.strokeStyle = 'rgba(150,100,66,0.9)'; ctx.lineWidth = Math.max(1.2, ppm * 0.16);
    for (let k = 0; k < 7; k++) {
      const x = bx + rnd() * bw, y = bz + rnd() * bh;
      ctx.beginPath(); ctx.moveTo(x, y); ctx.lineTo(x + (rnd() - 0.5) * 3 * ppm, y + (rnd() - 0.5) * 3 * ppm); ctx.stroke();
    }
    // 중앙 잔해 더미
    for (let k = 0; k < 16; k++) {
      const x = bx + rnd() * bw, y = bz + rnd() * bh, s = (0.3 + rnd() * 0.8) * ppm;
      ctx.fillStyle = rnd() < 0.5 ? 'rgba(138,134,128,0.9)' : 'rgba(92,88,84,0.9)';
      ctx.beginPath(); ctx.rect(x, y, s, s * (0.6 + rnd() * 0.8)); ctx.fill();
    }
    // 불길·연기
    const t2 = VC6.G.t || 0;
    ctx.globalCompositeOperation = 'lighter';
    for (let k = 0; k < 5; k++) {
      const fx2 = bx + bw * (0.2 + ((k * 37) % 60) / 100), fy2 = bz + bh * (0.25 + ((k * 53) % 55) / 100);
      const fl = 0.5 + 0.5 * Math.sin(t2 * 9 + k * 2.1);
      const gr = ctx.createRadialGradient(fx2, fy2, 0, fx2, fy2, (0.8 + fl * 0.7) * ppm);
      gr.addColorStop(0, 'rgba(255,190,90,' + (0.5 * (0.5 + fl * 0.5)) + ')');
      gr.addColorStop(0.5, 'rgba(255,110,30,0.3)'); gr.addColorStop(1, 'rgba(255,80,20,0)');
      ctx.fillStyle = gr; ctx.beginPath(); ctx.arc(fx2, fy2, (0.8 + fl * 0.7) * ppm, 0, Math.PI * 2); ctx.fill();
    }
    ctx.globalCompositeOperation = 'source-over';
    // 연기
    for (let k = 0; k < 4; k++) {
      const ph = ((t2 * 0.35 + k * 0.25 + b.id * 0.13) % 1);
      ctx.fillStyle = 'rgba(42,38,36,' + (0.34 * (1 - ph)) + ')';
      ctx.beginPath(); ctx.arc(bx + bw * (0.3 + 0.4 * ((k * 41) % 10) / 10), bz + bh * 0.45 - ph * 2.4 * ppm, (0.5 + ph * 0.9) * ppm, 0, Math.PI * 2); ctx.fill();
    }
    // 이름 라벨 (붕괴 표시)
    if (ppm >= 5.2 && bw > 34) {
      ctx.font = '700 ' + Math.min(11, Math.max(8, ppm * 1.0)) + 'px "Barlow Condensed", "Arial Narrow", sans-serif';
      ctx.textAlign = 'center'; ctx.textBaseline = 'middle';
      ctx.fillStyle = 'rgba(0,0,0,0.6)'; ctx.fillText('⚡ ' + (b.name || '') + ' 붕괴', bx + bw / 2, bz + bh / 2);
    }
    ctx.restore();
  }

  function drawRubble2D(b, n) {
    const bx = X(b.x0), bz = Y(b.z0), bw = (b.x1 - b.x0) * ppm, bh = (b.z1 - b.z0) * ppm;
    const cxw = (b.x0 + b.x1) / 2, czw = (b.z0 + b.z1) / 2;
    const rnd = U.rng((b.id * 307 + 91) | 0);
    ctx.save();
    // 무너진 기초·먼지 바닥
    ctx.fillStyle = 'rgba(74,72,70,0.92)';
    roundRect(bx + 1, bz + 1, bw - 2, bh - 2, 3); ctx.fill();
    // 잔해 언덕 (겹겹의 콘크리트 덩어리, 가운데가 밝고 두툼하게)
    const nChunks = Math.max(18, Math.round(bw * bh / (ppm * ppm) * 0.9));
    for (let i = 0; i < nChunks; i++) {
      const fx2 = rnd(), fz2 = rnd();
      const x = bx + fx2 * bw, y = bz + fz2 * bh;
      const cd = Math.min(fx2, 1 - fx2, fz2, 1 - fz2);
      const s = (0.45 + rnd() * 0.9 + cd * 0.8) * ppm;
      const k = 0.66 + rnd() * 0.34 + cd * 0.18;
      ctx.fillStyle = 'rgba(' + Math.round(150 * k) + ',' + Math.round(147 * k) + ',' + Math.round(141 * k) + ',0.95)';
      ctx.save(); ctx.translate(x, y); ctx.rotate(rnd() * 3);
      ctx.fillRect(-s * 0.5, -s * 0.35, s, s * (0.55 + rnd() * 0.4));
      ctx.restore();
    }
    // 드러난 철골·철근
    ctx.strokeStyle = 'rgba(120,80,54,0.95)'; ctx.lineWidth = Math.max(1.1, ppm * 0.14);
    for (let k = 0; k < 9; k++) {
      const x = bx + rnd() * bw, y = bz + rnd() * bh;
      ctx.beginPath(); ctx.moveTo(x, y); ctx.lineTo(x + (rnd() - 0.5) * 2.6 * ppm, y + (rnd() - 0.5) * 2.6 * ppm); ctx.stroke();
    }
    // 먼지·연기
    const t2 = VC6.G.t || 0;
    const age = b._d ? (b._d.ruinAge || 0) : 99;
    const alive = Math.max(0.25, 1 - age / 55);
    for (let k = 0; k < 5; k++) {
      const ph = ((t2 * 0.3 + k * 0.2 + b.id * 0.11) % 1);
      ctx.fillStyle = 'rgba(54,50,48,' + (0.3 * (1 - ph) * alive) + ')';
      ctx.beginPath(); ctx.arc(bx + bw * (0.25 + 0.5 * ((k * 43) % 10) / 10), bz + bh * 0.5 - ph * 2.8 * ppm, (0.5 + ph * 1.0) * ppm, 0, Math.PI * 2); ctx.fill();
    }
    if (age < 22) {
      ctx.globalCompositeOperation = 'lighter';
      for (let k = 0; k < 3; k++) {
        const ffl = 0.5 + 0.5 * Math.sin(t2 * 10 + k * 2.4);
        const r = (0.6 + ffl * 0.5) * ppm;
        const gr = ctx.createRadialGradient(bx + bw * 0.5, bz + bh * 0.5, 0, bx + bw * 0.5, bz + bh * 0.5, r * (1.6 + k * 0.5));
        gr.addColorStop(0, 'rgba(255,150,60,' + (0.38 * alive) + ')');
        gr.addColorStop(1, 'rgba(255,80,20,0)');
        ctx.fillStyle = gr; ctx.beginPath(); ctx.arc(bx + bw * (0.35 + k * 0.15), bz + bh * (0.4 + 0.2 * (k % 2)), r * (1.6 + k * 0.5), 0, Math.PI * 2); ctx.fill();
      }
      ctx.globalCompositeOperation = 'source-over';
    }
    if (ppm >= 5.2 && bw > 34) {
      ctx.font = '700 ' + Math.min(11, Math.max(8, ppm * 1.0)) + 'px "Barlow Condensed", "Arial Narrow", sans-serif';
      ctx.textAlign = 'center'; ctx.textBaseline = 'middle';
      ctx.fillStyle = 'rgba(255,235,200,0.8)';
      ctx.fillText('💥 ' + (b.name || '') + ' 잔해', cxw ? X(cxw) : bx + bw / 2, Y(czw));
    }
    ctx.restore();
  }

  R2.render = function (dt) {
    const G = VC6.G;
    if (!ctx) return;
    R2.resize();
    const t = G.t;
    if (!pats) buildPats();
    const pal = palette(G.phase);
    const n = pal.night;
    const ct = G.camTarget || { x: G.player ? G.player.x : 0, z: G.player ? G.player.z : 0 };
    const inCar = G.player && G.player.inCar;
    const targetPpm = U.clamp(Math.min(W, H) / (inCar ? 108 : 92), 4.6, 11) * (inCar ? 0.9 : 1);
    ppm = U.damp(ppm, targetPpm, 3, dt || 0.016);
    // 카메라 약간 앞을 내다봄
    let laX = 0, laZ = 0;
    if (inCar) { laX = inCar.vx * 0.55; laZ = inCar.vz * 0.55; }
    camX = U.damp(camX, ct.x + laX, 8, dt || 0.016);
    camZ = U.damp(camZ, ct.z + laZ, 8, dt || 0.016);
    viewL = camX - W / 2 / ppm; viewT = camZ - H / 2 / ppm;
    const viewR = viewL + W / ppm, viewB = viewT + H / ppm;
    const vis = (x0, z0, x1, z1) => x1 >= viewL - 6 && x0 <= viewR + 6 && z1 >= viewT - 6 && z0 <= viewB + 6;

    // ---------- 건물 실내 (탑다운 평면도) ----------
    if (VC6.Interior && VC6.Interior.isInside && VC6.Interior.isInside()) {
      const itA = VC6.Interior.active();
      const rw = itA ? Math.max(itA.w, itA.d) : 22;
      const tgt = U.clamp((Math.min(W, H) * 0.72) / rw, 5, 90);
      ppm = U.damp(ppm, tgt, 3, dt || 0.016);
      camX = U.damp(camX, ct.x, 10, dt || 0.016);
      camZ = U.damp(camZ, ct.z, 10, dt || 0.016);
      viewL = camX - W / 2 / ppm; viewT = camZ - H / 2 / ppm;
      if (VC6.Interior.render2d(ctx, X, Y, ppm, t, W, H)) return;
    }

    // ---------- 바다 ----------
    const og = ctx.createLinearGradient(X(City.OCEAN_X), 0, X(City.OCEAN_X + 90), 0);
    og.addColorStop(0, U.css(pal.oceanA.map((v) => v / 255)));
    og.addColorStop(1, U.css(pal.oceanB.map((v) => v / 255)));
    ctx.fillStyle = og;
    ctx.fillRect(Math.max(0, X(City.OCEAN_X)), 0, W - Math.max(0, X(City.OCEAN_X)), H);
    // 물결/거품
    ctx.save();
    ctx.strokeStyle = 'rgba(255,255,255,' + (0.55 - n * 0.3) + ')';
    ctx.lineWidth = Math.max(1.5, ppm * 0.28);
    for (let k = 0; k < 4; k++) {
      ctx.beginPath();
      const baseX = City.OCEAN_X + 0.8 + k * 4.2 + Math.sin(t * 1.4 + k) * 1.4;
      if (baseX > viewR) continue;
      for (let wz = Math.floor(viewT / 8) * 8; wz <= viewB + 8; wz += 8) {
        const px = X(baseX + Math.sin(wz * 0.35 + t * 1.5) * 0.8), py = Y(wz);
        if (wz === Math.floor(viewT / 8) * 8) ctx.moveTo(px, py); else ctx.lineTo(px, py);
      }
      ctx.globalAlpha = 0.55 - k * 0.13;
      ctx.stroke();
    }
    ctx.restore();

    // ---------- 모래 / 지면 (텍스처) ----------
    const nightT = 'rgba(10,10,26,' + (n * 0.62).toFixed(3) + ')';
    if (X(City.SAND_X0) > 0) fillTex('concrete', 10, viewL, viewT, Math.min(City.SAND_X0, viewR + 4) - viewL, viewB - viewT, 'rgba(24,26,30,0.55)');
    if (X(City.OCEAN_X) > 0 && X(96) < W) {
      fillTex('sand', 8, Math.max(96, viewL), viewT, Math.min(City.OCEAN_X, viewR + 4) - Math.max(96, viewL), viewB - viewT, 'rgba(255,240,210,0.10)');
      if (n > 0.05) { ctx.fillStyle = nightT; ctx.fillRect(Math.max(0, X(96)), 0, Math.min(W, X(City.OCEAN_X)) - Math.max(0, X(96)), H); }
    }
    // 물가 젖은 모래
    ctx.fillStyle = 'rgba(120,96,58,' + (0.30 + n * 0.1) + ')';
    ctx.fillRect(X(110), 0, Math.min(W - X(110), X(City.OCEAN_X) - X(110)), H);

    // ---------- 항구 콘크리트 / 피어 ----------
    const hb = City.HARBOR, P = City.PIER;
    if (vis(hb.x0, hb.z0, hb.x1, hb.z1)) {
      fillTex('concrete', 10, hb.x0, hb.z0, hb.x1 - hb.x0, hb.z1 - hb.z0, 'rgba(24,26,34,' + (0.14 + n * 0.44).toFixed(3) + ')');
    }
    if (vis(P.x0, P.z0, P.x1, P.z1)) {
      fillTex('wood', 6, P.x0, P.z0, P.x1 - P.x0, P.z1 - P.z0, 'rgba(24,18,12,' + (0.10 + n * 0.46).toFixed(3) + ')');
      ctx.strokeStyle = 'rgba(0,0,0,0.28)'; ctx.lineWidth = 1;
      for (let x = P.x0 + 1.6; x < P.x1; x += 1.6) {
        if (x < viewL || x > viewR) continue;
        ctx.beginPath(); ctx.moveTo(X(x), Y(P.z0)); ctx.lineTo(X(x), Y(P.z1)); ctx.stroke();
      }
    }

    // ---------- 도로 ----------
    const RX = City.RX, RZ = City.RZ;
    const roadTint = 'rgba(16,16,30,' + (0.30 + n * 0.30).toFixed(3) + ')';
    for (const rx of RX) {
      if (rx + 6 < viewL || rx - 6 > viewR) continue;
      fillTex('asphalt', 13, rx - 6, Math.max(-132, viewT), 12, Math.min(132, viewB) - Math.max(-132, viewT), roadTint);
    }
    for (const rz of RZ) {
      if (rz + 6 < viewT || rz - 6 > viewB) continue;
      fillTex('asphalt', 13, Math.max(-156, viewL), rz - 6, Math.min(96, viewR) - Math.max(-156, viewL), 12, roadTint);
    }
    // 도로 가장자리 네온 라인
    if (ppm > 4.4) {
      const edgeA = (0.2 + 0.24 * n).toFixed(3);
      ctx.strokeStyle = 'rgba(40, 225, 255, ' + edgeA + ')';
      ctx.lineWidth = Math.max(1, ppm * 0.12);
      const y0 = Math.max(0, Y(-132)), y1 = Math.min(H, Y(132));
      const x0 = Math.max(0, X(-156)), x1 = Math.min(W, X(96));
      for (const rx of RX) {
        if (rx + 6 < viewL || rx - 6 > viewR) continue;
        ctx.beginPath(); ctx.moveTo(X(rx - 5.55), y0); ctx.lineTo(X(rx - 5.55), y1); ctx.stroke();
        ctx.beginPath(); ctx.moveTo(X(rx + 5.55), y0); ctx.lineTo(X(rx + 5.55), y1); ctx.stroke();
      }
      for (const rz of RZ) {
        if (rz + 6 < viewT || rz - 6 > viewB) continue;
        ctx.beginPath(); ctx.moveTo(x0, Y(rz - 5.55)); ctx.lineTo(x1, Y(rz - 5.55)); ctx.stroke();
        ctx.beginPath(); ctx.moveTo(x0, Y(rz + 5.55)); ctx.lineTo(x1, Y(rz + 5.55)); ctx.stroke();
      }
    }
    // 중앙선 (네온 글로우 + 코어) 점선
    if (ppm > 5.0) {
      const dashLen = 2.8, step = 6.2;
      const glowW = Math.max(2.2, 0.5 * ppm), coreW = Math.max(1.1, 0.2 * ppm);
      const glowCol = 'rgba(255, 176, 56, ' + (0.18 + 0.16 * n).toFixed(3) + ')';
      const coreCol = 'rgba(255, 222, 104, ' + (0.72 + 0.26 * n).toFixed(3) + ')';
      for (const rx of RX) {
        if (rx < viewL - 1 || rx > viewR + 1) continue;
        for (let z = Math.floor((viewT - 4) / step) * step; z < viewB + 4; z += step) {
          if (RZ.some((rz) => Math.abs(z - rz) < 9)) continue;
          if (z < -126 || z > 126) continue;
          ctx.fillStyle = glowCol; ctx.fillRect(X(rx) - glowW / 2, Y(z), glowW, dashLen * ppm);
          ctx.fillStyle = coreCol; ctx.fillRect(X(rx) - coreW / 2, Y(z), coreW, dashLen * ppm);
        }
      }
      for (const rz of RZ) {
        if (rz < viewT - 1 || rz > viewB + 1) continue;
        for (let x = Math.floor((viewL - 4) / step) * step; x < viewR + 4; x += step) {
          if (RX.some((rx) => Math.abs(x - rx) < 9)) continue;
          if (x < -152 || x > 92) continue;
          ctx.fillStyle = glowCol; ctx.fillRect(X(x), Y(rz) - glowW / 2, dashLen * ppm, glowW);
          ctx.fillStyle = coreCol; ctx.fillRect(X(x), Y(rz) - coreW / 2, dashLen * ppm, coreW);
        }
      }
    }
    // 횡단보도 + 정지선
    if (ppm > 5.3) {
      ctx.fillStyle = 'rgba(232,244,255,' + (0.6 - n * 0.16).toFixed(3) + ')';
      for (const it of City.intersections) {
        if (!vis(it.x - 11, it.z - 11, it.x + 11, it.z + 11)) continue;
        for (let k = 0; k < 5; k++) {
          const o = -4.6 + k * 2.0;
          ctx.fillRect(X(it.x + o), Y(it.z - 9.4), 0.95 * ppm, 1.6 * ppm);
          ctx.fillRect(X(it.x + o), Y(it.z + 7.8), 0.95 * ppm, 1.6 * ppm);
          ctx.fillRect(X(it.x - 9.4), Y(it.z + o), 1.6 * ppm, 0.95 * ppm);
          ctx.fillRect(X(it.x + 7.8), Y(it.z + o), 1.6 * ppm, 0.95 * ppm);
        }
      }
    }

    // ---------- 블록(인도/로트/공원) ----------
    for (let i = 0; i < RX.length - 1; i++) {
      for (let j = 0; j < RZ.length - 1; j++) {
        const o = City.outer(i, j), l = City.lot(i, j);
        if (!vis(o.x0, o.z0, o.x1, o.z1)) continue;
        fillTex('sidewalk', 6, o.x0, o.z0, 28, 28, 'rgba(40,42,54,' + (0.34 + n * 0.36).toFixed(3) + ')');
        const isPark = i === 4 && j === 2;
        fillTex(isPark ? 'grass' : 'lot', 11, l.x0, l.z0, 22, 22, isPark ? 'rgba(0,20,10,' + (n * 0.4).toFixed(3) + ')' : 'rgba(20,20,34,' + (0.18 + n * 0.40).toFixed(3) + ')');
        if (isPark) {
          ctx.fillStyle = n > 0.5 ? '#5a5468' : '#b9a98e';
          const cx = (l.x0 + l.x1) / 2, cz = (l.z0 + l.z1) / 2;
          ctx.fillRect(X(l.x0), Y(cz - 1.3), 22 * ppm, 2.6 * ppm);
          ctx.fillRect(X(cx - 1.3), Y(l.z0), 2.6 * ppm, 22 * ppm);
        }
      }
    }

    // ---------- 건물 (그림자 → 지붕 텍스처 → 디테일) ----------
    // 태양 반대 방향 그림자
    const sunAng2 = (() => { const g = VC6.Game.todInfo ? VC6.Game.todInfo(G.phase) : null; return g && g.sunDir ? Math.atan2(g.sunDir[2], g.sunDir[0]) : -2.2; })();
    for (const b of City.buildings) {
      if (!vis(b.x0, b.z0, b.x1, b.z1)) continue;
      if (b._d && b._d.stage >= 2) continue; // 붕괴한 건물은 그림자 생략
      const shx = Math.cos(sunAng2 + Math.PI) * (2.6 + n * 1.2), shz = Math.sin(sunAng2 + Math.PI) * (2.6 + n * 1.2);
      ctx.fillStyle = 'rgba(4,4,14,' + (0.26 - n * 0.08).toFixed(3) + ')';
      ctx.fillRect(X(b.x0 + shx * 0.5), Y(b.z0 + shz * 0.5), (b.x1 - b.x0) * ppm, (b.z1 - b.z0) * ppm);
      ctx.fillStyle = 'rgba(4,4,14,' + (0.16 - n * 0.05).toFixed(3) + ')';
      ctx.fillRect(X(b.x0 + shx), Y(b.z0 + shz), (b.x1 - b.x0) * ppm, (b.z1 - b.z0) * ppm);
    }
    for (const b of City.buildings) {
      if (!vis(b.x0, b.z0, b.x1, b.z1)) continue;
      const bd = b._d;
      if (bd && bd.stage >= 3) { drawRubble2D(b, n); continue; }
      if (bd && bd.stage === 2) { drawPartialRuin2D(b, n); continue; }
      const bx = X(b.x0), bz = Y(b.z0), bw = (b.x1 - b.x0) * ppm, bh = (b.z1 - b.z0) * ppm;
      const base = b.base;
      // 밤에는 살짝 어둡게
      const k = 1 - n * 0.34;
      const R = Math.round(base[0] * 255 * k), Gc = Math.round(base[1] * 255 * k), B = Math.round(base[2] * 255 * k);
      // 건물 벽면(탑다운 사선 느낌) — 지붕을 살짝 띄워 입체감
      const wOff = b.h > 5 ? Math.min(34, (b.h / 26) * 20 * (ppm / 7)) : 0;
      if (wOff > 1.5) {
        const wr = Math.round(R * 0.62), wg = Math.round(Gc * 0.62), wb = Math.round(B * 0.70);
        ctx.fillStyle = 'rgb(' + wr + ',' + wg + ',' + wb + ')';
        ctx.fillRect(bx + wOff * 0.10, bz + wOff * 0.16, bw, bh + wOff);
        // 벽면 창문 불빛
        if (wOff > 8 && n > 0.25) {
          const rows = Math.max(1, Math.round(wOff / 5));
          for (let ri = 0; ri < rows; ri++) {
            const wy = bz + bh + 2 + ri * (wOff - 2) / rows;
            for (let ci = 0; ci < Math.max(1, Math.floor(bw / 9)); ci++) {
              const hsh = (b.id * 13 + ri * 7 + ci * 11) % 5;
              if (hsh > 1) continue;
              ctx.fillStyle = (hsh === 0 ? 'rgba(255,220,130,' : 'rgba(150,225,255,') + (0.30 + 0.4 * n).toFixed(2) + ')';
              ctx.fillRect(bx + 3 + ci * 9, wy, 4.5, Math.max(1.6, (wOff - 4) / rows * 0.55));
            }
          }
        }
        // 벽 하단 어둠
        const wg2 = ctx.createLinearGradient(0, bz + bh, 0, bz + bh + wOff);
        wg2.addColorStop(0, 'rgba(0,0,0,0)');
        wg2.addColorStop(1, 'rgba(0,0,10,' + (0.45 + n * 0.2).toFixed(2) + ')');
        ctx.fillStyle = wg2;
        ctx.fillRect(bx + wOff * 0.10, bz + bh, bw, wOff);
      }
      // 지붕 입체 그라데이션
      // 지붕 표면: 타워는 유리/금속, 나머지는 아스팔트 루프 텍스처
      const dR = Math.round((R + Gc + B) / 3 * 0.55 + R * 0.12), dG = Math.round((R + Gc + B) / 3 * 0.55 + Gc * 0.12), dB = Math.round((R + Gc + B) / 3 * 0.55 + B * 0.12);
      fillTex(b.kind === 'tower' ? 'glassA' : (b.kind === 'warehouse' ? 'concrete' : 'roof'), b.kind === 'tower' ? 14 : 10, b.x0, b.z0, b.x1 - b.x0, b.z1 - b.z0, 'rgba(' + dR + ',' + dG + ',' + dB + ',0.28)');
      const bg = ctx.createLinearGradient(bx, bz, bx + bw, bz + bh);
      bg.addColorStop(0, 'rgba(255,255,255,' + (0.10 - n * 0.06).toFixed(3) + ')');
      bg.addColorStop(0.55, 'rgba(255,255,255,0)');
      bg.addColorStop(1, 'rgba(0,0,10,' + (0.18 + n * 0.12).toFixed(3) + ')');
      ctx.fillStyle = bg;
      ctx.fillRect(bx, bz, bw, bh);
      // 지붕 내부 패널
      if (bw > 40 && bh > 28) {
        const ix = bx + bw * 0.14, iy = bz + bh * 0.16, iw = bw * 0.72, ih = bh * 0.68;
        ctx.fillStyle = b.kind === 'tower' ? 'rgba(160,220,255,' + (0.07 + 0.06 * n).toFixed(3) + ')' : 'rgba(255,255,255,' + (0.05 + 0.05 * n).toFixed(3) + ')';
        ctx.fillRect(ix, iy, iw, ih);
        ctx.strokeStyle = 'rgba(255,255,255,' + (0.1 + 0.08 * n).toFixed(3) + ')';
        ctx.lineWidth = 1;
        ctx.strokeRect(ix + 0.5, iy + 0.5, iw - 1, ih - 1);
      }
      // 옥상 구조물
      if (b.kind === 'tower') {
        ctx.fillStyle = 'rgba(10,16,36,' + (0.35 + 0.25 * n).toFixed(3) + ')';
        ctx.fillRect(bx + bw * 0.36, bz + bh * 0.36, bw * 0.28, bh * 0.28);
        ctx.strokeStyle = U.rgba(b.accent, 0.5 + 0.35 * n);
        ctx.lineWidth = Math.max(1, ppm * 0.12);
        ctx.strokeRect(bx + bw * 0.36, bz + bh * 0.36, bw * 0.28, bh * 0.28);
      } else if (bw > 52 && bh > 34) {
        ctx.fillStyle = 'rgba(10,14,30,' + (0.22 + 0.18 * n).toFixed(3) + ')';
        ctx.fillRect(bx + bw * 0.68, bz + bh * 0.2, Math.max(4, bw * 0.13), Math.max(3, bh * 0.16));
        ctx.fillRect(bx + bw * 0.2, bz + bh * 0.68, Math.max(4, bw * 0.16), Math.max(3, bh * 0.14));
      }
      // 아르데코 네온 테두리 (소프트 글로우 + 선명한 코어)
      const neon = !!(b.artDeco || b.kind === 'club' || b.kind === 'police' || b.kind === 'tower');
      if (neon) {
        const a = 0.32 + 0.6 * n;
        ctx.strokeStyle = U.rgba(b.accent, a * 0.26);
        ctx.lineWidth = Math.max(3, ppm * 0.56);
        ctx.strokeRect(bx + 1.5, bz + 1.5, bw - 3, bh - 3);
        ctx.strokeStyle = U.rgba(b.accent, a);
        ctx.lineWidth = Math.max(1.3, ppm * 0.2);
        ctx.strokeRect(bx + 1.5, bz + 1.5, bw - 3, bh - 3);
        if (Math.min(bw, bh) > 34) {
          ctx.strokeStyle = U.rgba(b.accent, a * 0.32);
          ctx.lineWidth = 1;
          ctx.strokeRect(bx + 5, bz + 5, bw - 10, bh - 10);
        }
      } else {
        ctx.strokeStyle = 'rgba(190,215,255,' + (0.1 + 0.12 * n).toFixed(3) + ')';
        ctx.lineWidth = 1;
        ctx.strokeRect(bx + 1, bz + 1, bw - 2, bh - 2);
      }
      // 파라펫(옥상 담장) — 안쪽 그림자 + 바깥 하이라이트
      const pw2 = Math.max(2, ppm * 0.30);
      ctx.strokeStyle = 'rgba(0,0,8,' + (0.34 + n * 0.16).toFixed(3) + ')';
      ctx.lineWidth = pw2;
      ctx.strokeRect(bx + pw2 * 0.5, bz + pw2 * 0.5, bw - pw2, bh - pw2);
      ctx.strokeStyle = 'rgba(255,255,255,' + (0.16 - n * 0.08).toFixed(3) + ')';
      ctx.lineWidth = Math.max(1, pw2 * 0.45);
      ctx.strokeRect(bx + 1, bz + 1, bw - 2, bh - 2);
      // 옥상 설비: 환기구 · 물탱크 · 계단실
      if (bw > 30 && bh > 24 && b.kind !== 'tower') {
        const rr = Math.max(2, bw * 0.045);
        ctx.fillStyle = 'rgba(40,44,56,' + (0.55 + n * 0.2).toFixed(2) + ')';
        ctx.fillRect(bx + bw * 0.16, bz + bh * 0.2, Math.max(4, bw * 0.10), Math.max(3, bh * 0.10));
        ctx.fillRect(bx + bw * 0.62, bz + bh * 0.58, Math.max(3, bw * 0.07), Math.max(3, bh * 0.08));
        ctx.beginPath(); ctx.arc(bx + bw * 0.74, bz + bh * 0.28, rr, 0, Math.PI * 2);
        ctx.fillStyle = 'rgba(120,124,136,' + (0.5 + n * 0.2).toFixed(2) + ')'; ctx.fill();
        ctx.strokeStyle = 'rgba(30,32,40,0.5)'; ctx.lineWidth = 1; ctx.stroke();
        // 계단실
        ctx.fillStyle = 'rgba(24,26,34,' + (0.5 + n * 0.2).toFixed(2) + ')';
        ctx.fillRect(bx + bw * 0.30, bz + bh * 0.64, Math.max(5, bw * 0.14), Math.max(4, bh * 0.16));
      }
      // 상단 하이라이트
      ctx.fillStyle = 'rgba(255,255,255,' + (0.12 - n * 0.07).toFixed(3) + ')';
      ctx.fillRect(bx + 2, bz + 2, bw - 4, Math.max(1.2, ppm * 0.22));
      // 야간 불빛 띠 (건물 지붕 가장자리)
      if (n > 0.24 && b.kind !== 'warehouse' && b.kind !== 'harbor' && bw > 22 && bh > 14) {
        const cols = Math.max(2, Math.floor(bw / Math.max(7, ppm * 1.35)));
        const rows = Math.max(1, Math.floor(bh / Math.max(7, ppm * 1.35)));
        const wW = Math.max(1.6, ppm * 0.5), wH = Math.max(1.6, ppm * 0.5);
        const litK = Math.min(1, (n - 0.2) / 0.5);
        for (let ci = 0; ci < cols; ci++) for (let ri = 0; ri < rows; ri++) {
          const hsh = (b.id * 37 + ci * 17 + ri * 29) % 11;
          if (hsh > 3) continue;
          const wx2 = bx + bw * (0.12 + 0.76 * (ci + 0.5) / cols);
          const wy2 = bz + bh * (0.14 + 0.72 * (ri + 0.5) / rows);
          const colr = hsh === 0 ? 'rgba(255,225,120,' : hsh === 1 ? 'rgba(255,200,140,' : hsh === 2 ? 'rgba(120,225,255,' : 'rgba(255,150,200,';
          ctx.fillStyle = colr + ((0.26 + 0.42 * n) * litK).toFixed(3) + ')';
          ctx.fillRect(wx2 - wW / 2, wy2 - wH / 2, wW, wH);
          if (ppm > 6) {
            ctx.fillStyle = colr + (0.12 * litK).toFixed(3) + ')';
            ctx.fillRect(wx2 - wW, wy2 - wH, wW * 2, wH * 2);
          }
        }
      }
      // 이름 텍스트 (호텔/클럽/경찰서/큰 타워)
      if (ppm >= 6.3 && (b.kind === 'hotel' || b.kind === 'club' || b.kind === 'police' || b.kind === 'tower') && bw > 46) {
        ctx.save();
        ctx.font = '700 ' + Math.min(11, Math.max(8.5, ppm * 1.08)) + 'px "Barlow Condensed", "Arial Narrow", sans-serif';
        ctx.textAlign = 'center'; ctx.textBaseline = 'middle';
        const tw = ctx.measureText(b.name).width + 12;
        ctx.fillStyle = 'rgba(8,5,22,0.72)';
        roundRect(bx + bw / 2 - tw / 2, bz + bh / 2 - 8, tw, 16, 4); ctx.fill();
        ctx.strokeStyle = U.rgba(b.accent, 0.55);
        ctx.lineWidth = 1; ctx.stroke();
        ctx.fillStyle = U.css(b.accent);
        ctx.fillText(b.name, bx + bw / 2, bz + bh / 2 + 0.5);
        ctx.restore();
      }
      if (bd && bd.stage === 1) drawDamageOverlay2D(b, n);
    }

    // ---------- 항구 디테일 ----------
    if (City.containerStacks) for (const c of City.containerStacks) {
      if (c.y > 2) continue; // 위층 컨테이너는 생략(겹쳐 보임)
      if (!vis(c.x - 3, c.z - 1.4, c.x + 3, c.z + 1.4)) continue;
      ctx.fillStyle = U.rgbStr ? U.rgbStr(c.color) : U.css(c.color);
      ctx.fillRect(X(c.x - c.w / 2), Y(c.z - c.d / 2), c.w * ppm, c.d * ppm);
      ctx.fillStyle = 'rgba(0,0,0,0.18)';
      ctx.fillRect(X(c.x - c.w / 2), Y(c.z - c.d / 2), c.w * ppm, c.d * ppm * 0.25);
    }
    if (City.crane) {
      const cr = City.crane;
      if (vis(cr.x - cr.jib, cr.z - 3, cr.x + 4, cr.z + 3)) {
        ctx.strokeStyle = n > 0.5 ? '#c05a20' : '#e06a28'; ctx.lineWidth = Math.max(2, ppm * 0.5);
        ctx.beginPath(); ctx.moveTo(X(cr.x + 2), Y(cr.z)); ctx.lineTo(X(cr.x - cr.jib), Y(cr.z)); ctx.stroke();
        ctx.fillStyle = '#d06020'; ctx.fillRect(X(cr.x - 1.5), Y(cr.z - 1.5), 3 * ppm, 3 * ppm);
      }
    }

    // ---------- 소품: 파라솔/벤치/분수/구조대 부스 ----------
    for (const u of City.umbrellas) {
      if (!vis(u.x - 2, u.z - 2, u.x + 2, u.z + 2)) continue;
      ctx.fillStyle = U.css(u.color.map((v) => v * (1 - n * 0.4)));
      ctx.beginPath(); ctx.arc(X(u.x), Y(u.z), Math.max(1.5, 1.6 * ppm), 0, Math.PI * 2); ctx.fill();
      ctx.fillStyle = 'rgba(255,255,255,0.4)';
      ctx.beginPath(); ctx.arc(X(u.x), Y(u.z), Math.max(0.8, 0.5 * ppm), 0, Math.PI * 2); ctx.fill();
    }
    for (const h of City.huts) {
      if (!vis(h.x - 2, h.z - 2, h.x + 2, h.z + 2)) continue;
      ctx.fillStyle = U.css(h.color.map((v) => v * (1 - n * 0.3)));
      ctx.fillRect(X(h.x - 1.5), Y(h.z - 1.5), 3 * ppm, 3 * ppm);
      ctx.strokeStyle = 'rgba(255,255,255,0.6)'; ctx.lineWidth = 1; ctx.strokeRect(X(h.x - 1.5), Y(h.z - 1.5), 3 * ppm, 3 * ppm);
    }
    for (const bn of City.benches) {
      if (!vis(bn.x - 1, bn.z - 1, bn.x + 1, bn.z + 1)) continue;
      ctx.fillStyle = '#6a4526';
      ctx.fillRect(X(bn.x - 1), Y(bn.z - 0.3), 2 * ppm, 0.6 * ppm);
    }
    if (City.fountain && vis(City.fountain.x - 3, City.fountain.z - 3, City.fountain.x + 3, City.fountain.z + 3)) {
      const f = City.fountain;
      ctx.fillStyle = n > 0.5 ? '#4d5566' : '#c0c0c8';
      ctx.beginPath(); ctx.arc(X(f.x), Y(f.z), 2.1 * ppm, 0, Math.PI * 2); ctx.fill();
      ctx.fillStyle = n > 0.5 ? '#3aa8ff' : '#4fc3e8';
      ctx.beginPath(); ctx.arc(X(f.x), Y(f.z), 1.6 * ppm, 0, Math.PI * 2); ctx.fill();
    }

    // ---------- 야자수 (그림자 + 곡선 잎) ----------
    const allPalms = City.palms.concat(City.parkPalms || []);
    ctx.lineCap = 'round';
    const shAlpha = Math.max(0.06, (0.25 + 0.05 * (pal.sunset || 0)) * (1 - n * 0.62));
    const shDirX = -0.24, shDirZ = 0.17;
    for (const p of allPalms) {
      if (p.x < viewL - 4 || p.x > viewR + 4 || p.z < viewT - 4 || p.z > viewB + 4) continue;
      const px = X(p.x), py = Y(p.z);
      const rr = Math.max(3.2, ppm * 1.18);
      const hgt = p.h || 7.5;
      if (p.prop && p.prop.down) {
        // 쓰러진 야자수: 넘어진 줄기 + 바닥에 깔린 잎
        const ta = p.prop.tiltA || 0;
        const tl = (p.prop.tilt == null ? 1 : p.prop.tilt) * hgt * ppm * 0.92;
        const ex = px + Math.cos(ta) * tl, ey = py + Math.sin(ta) * tl;
        ctx.save();
        ctx.strokeStyle = n > 0.5 ? '#4a3622' : '#7a5634';
        ctx.lineWidth = Math.max(2.2, ppm * 0.4); ctx.lineCap = 'round';
        ctx.beginPath(); ctx.moveTo(px, py); ctx.lineTo(ex, ey); ctx.stroke();
        ctx.fillStyle = n > 0.5 ? 'rgba(34,104,70,0.8)' : 'rgba(64,158,86,0.88)';
        for (let k = 0; k < 7; k++) {
          const a = (k / 7) * Math.PI * 2 + p.phase;
          ctx.beginPath(); ctx.ellipse(ex + Math.cos(a) * rr * 0.5, ey + Math.sin(a) * rr * 0.5, rr * 0.56, rr * 0.28, a, 0, Math.PI * 2); ctx.fill();
        }
        ctx.restore();
        continue;
      }
      // 그림자 (잎 + 줄기)
      const sx = px + shDirX * hgt * ppm * 0.62, sy = py + shDirZ * hgt * ppm * 0.62;
      ctx.save();
      ctx.strokeStyle = 'rgba(5, 8, 22, ' + shAlpha.toFixed(3) + ')';
      ctx.lineWidth = Math.max(2, ppm * 0.52);
      for (let k = 0; k < 7; k++) {
        const a = (k / 7) * Math.PI * 2 + p.phase;
        const ex = sx + Math.cos(a) * rr * 1.02, ey = sy + Math.sin(a) * rr * 1.02;
        const cxm = sx + Math.cos(a) * rr * 0.5, cym = sy + Math.sin(a) * rr * 0.5;
        ctx.beginPath(); ctx.moveTo(sx, sy); ctx.quadraticCurveTo(cxm, cym, ex, ey); ctx.stroke();
      }
      ctx.fillStyle = 'rgba(5, 8, 22, ' + (shAlpha * 0.9).toFixed(3) + ')';
      ctx.beginPath(); ctx.ellipse(sx, sy, rr * 0.3, rr * 0.26, 0, 0, Math.PI * 2); ctx.fill();
      ctx.restore();
      // 줄기(밑동)
      ctx.fillStyle = n > 0.5 ? '#3a2a1a' : '#6b4a2c';
      ctx.beginPath(); ctx.arc(px, py, Math.max(1.4, ppm * 0.32), 0, Math.PI * 2); ctx.fill();
      // 잎 (어두운 밑선 + 밝은 윗선)
      for (let pass = 0; pass < 2; pass++) {
        ctx.strokeStyle = pass === 0 ? (n > 0.5 ? '#0e3022' : '#166b33') : (n > 0.5 ? '#1f6e45' : '#37ad59');
        ctx.lineWidth = pass === 0 ? Math.max(2, ppm * 0.5) : Math.max(1.1, ppm * 0.24);
        for (let k = 0; k < 7; k++) {
          const a = (k / 7) * Math.PI * 2 + p.phase + Math.sin(t * 1.15 + p.phase) * 0.09;
          const ex = px + Math.cos(a) * rr, ey = py + Math.sin(a) * rr;
          const wob = a + Math.sin(t * 1.3 + p.phase + k) * 0.16;
          const cxm = px + Math.cos(wob) * rr * 0.56, cym = py + Math.sin(wob) * rr * 0.56;
          ctx.beginPath(); ctx.moveTo(px, py); ctx.quadraticCurveTo(cxm, cym, ex, ey); ctx.stroke();
        }
      }
      ctx.fillStyle = n > 0.5 ? 'rgba(70,140,95,0.55)' : 'rgba(120,215,120,0.6)';
      ctx.beginPath(); ctx.arc(px, py, Math.max(1.1, ppm * 0.24), 0, Math.PI * 2); ctx.fill();
    }

    // ---------- 스키드마크 / GPS 경로 ----------
    const skids = VC6.G.skids || [];
    if (skids.length) {
      ctx.save();
      ctx.strokeStyle = 'rgba(12,10,14,' + (0.42 - n * 0.12) + ')';
      ctx.lineCap = 'round';
      for (const s of skids) {
        if (s.x < viewL - 4 || s.x > viewR + 4 || s.z < viewT - 4 || s.z > viewB + 4) continue;
        const k = Math.min(1, s.life / 6);
        ctx.globalAlpha = k * 0.55;
        ctx.lineWidth = Math.max(1.4, s.w * ppm);
        const dx = Math.cos(s.h) * 0.55, dz = Math.sin(s.h) * 0.55;
        ctx.beginPath();
        ctx.moveTo(X(s.x - dx), Y(s.z - dz));
        ctx.lineTo(X(s.x + dx), Y(s.z + dz));
        ctx.stroke();
      }
      ctx.restore();
    }
    const route = VC6.G.route || [];
    if (route.length > 1) {
      ctx.save();
      ctx.strokeStyle = 'rgba(60,225,255,' + (0.34 + 0.16 * Math.sin(t * 3)) + ')';
      ctx.lineWidth = Math.max(2.5, ppm * 0.5);
      ctx.lineJoin = 'round';
      ctx.beginPath();
      ctx.moveTo(X(route[0].x), Y(route[0].z));
      for (let i = 1; i < route.length; i++) ctx.lineTo(X(route[i].x), Y(route[i].z));
      ctx.stroke();
      ctx.restore();
    }

    // ---------- 샌드박스 시설물 (도색샵·세이프하우스·주유소·마트 카운터) ----------
    const SBs = VC6.Sandbox;
    if (SBs && SBs.structures) for (const st of SBs.structures) {
      if (st.kind === 'helipad') continue;
      if (st.x0 == null) continue;
      if (!vis(st.x0, st.z0, st.x1, st.z1)) continue;
      const w = (st.x1 - st.x0) * ppm, h = (st.z1 - st.z0) * ppm;
      const px0 = X(st.x0), py0 = Y(st.z0);
      const inner = st.kind === 'spray' ? 'rgba(30,22,36,0.92)' : st.kind === 'safe' ? 'rgba(96,80,62,0.92)' : 'rgba(52,50,58,0.92)';
      const wallC = st.kind === 'spray' ? 'rgba(255,84,168,0.95)' : st.kind === 'safe' ? 'rgba(190,160,116,0.95)' : 'rgba(255,150,60,0.9)';
      ctx.fillStyle = inner;
      ctx.fillRect(px0, py0, w, h);
      ctx.strokeStyle = wallC;
      ctx.lineWidth = Math.max(2, ppm * 0.42);
      ctx.strokeRect(px0, py0, w, h);
      if (st.kind === 'safe') {
        // 침대 / 소파
        ctx.fillStyle = 'rgba(236,232,240,0.85)';
        ctx.fillRect(X(st.x1 - 3.8), Y(st.z0 + 0.9), 2.4 * ppm, 1.8 * ppm);
        ctx.fillStyle = 'rgba(90,104,130,0.9)';
        ctx.fillRect(X(st.x0 + 1.2), Y(st.z1 - 1.6), 2.0 * ppm, 0.8 * ppm);
        // 출입문
        ctx.fillStyle = 'rgba(60,240,255,0.9)';
        ctx.fillRect(X(st.x0) - 1, Y(st.z0 + 3.4), Math.max(2, ppm * 0.5), 1.6 * ppm);
        ctx.font = '800 ' + Math.round(Math.max(7, ppm * 1.15)) + 'px Pretendard, sans-serif';
        ctx.textAlign = 'center'; ctx.textBaseline = 'middle';
        ctx.fillStyle = 'rgba(120,240,255,0.95)';
        ctx.fillText('SAFEHOUSE', px0 + w / 2, py0 + h / 2 - ppm * 2.4);
      } else if (st.kind === 'spray') {
        ctx.fillStyle = 'rgba(120,124,136,0.8)';
        ctx.fillRect(X((st.x0 + st.x1) / 2 - 1.4), Y(st.z0 + 2.2), 2.8 * ppm, 3.2 * ppm);
        ctx.font = '800 ' + Math.round(Math.max(7, ppm * 1.05)) + 'px Pretendard, sans-serif';
        ctx.textAlign = 'center'; ctx.textBaseline = 'middle';
        ctx.fillStyle = 'rgba(255,110,190,0.95)';
        ctx.fillText("PAY 'N' SPRAY", px0 + w / 2, py0 + h / 2);
      } else if (st.kind === 'gas') {
        ctx.fillStyle = 'rgba(200,200,210,0.28)';
        ctx.fillRect(px0 + ppm * 0.5, py0 + ppm * 0.5, w - ppm, h - ppm);
        ctx.font = '800 ' + Math.round(Math.max(7, ppm * 1.05)) + 'px Pretendard, sans-serif';
        ctx.textAlign = 'center'; ctx.textBaseline = 'middle';
        ctx.fillStyle = 'rgba(255,170,70,0.95)';
        ctx.fillText('GAS', px0 + w / 2, py0 + h / 2);
      }
    }
    // 24시 마트 카운터
    if (SBs) {
      ctx.fillStyle = 'rgba(52,96,72,0.95)';
      ctx.fillRect(X(-52), Y(97.9), 4 * ppm, 1.0 * ppm);
      ctx.font = '800 ' + Math.round(Math.max(7, ppm * 1.0)) + 'px Pretendard, sans-serif';
      ctx.textAlign = 'center'; ctx.textBaseline = 'middle';
      ctx.fillStyle = 'rgba(90,255,170,0.95)';
      ctx.fillText('24H MART', X(-50), Y(98.4));
    }

    // ---------- 샌드박스 소품 (소화전·가로등·신호등·벤치·주유기·ATM) ----------
    const SB2 = VC6.Sandbox;
    if (SB2 && SB2.props) {
      for (const pr of SB2.props) {
        if (pr.x < viewL - 6 || pr.x > viewR + 6 || pr.z < viewT - 6 || pr.z > viewB + 6) continue;
        const cx = X(pr.x), cy = Y(pr.z);
        const down = pr.down;
        if (pr.kind === 'lamp') {
          ctx.strokeStyle = down ? 'rgba(140,140,160,0.6)' : 'rgba(30,32,44,0.95)';
          ctx.lineWidth = Math.max(1.6, ppm * 0.16);
          ctx.beginPath();
          if (down) { ctx.moveTo(cx, cy); ctx.lineTo(cx + Math.cos(pr.yaw) * (pr.isH ? 4 : 5) * ppm, cy + Math.sin(pr.yaw) * 5 * ppm); }
          else { ctx.moveTo(cx, cy); ctx.lineTo(cx, cy - Math.max(6, ppm * 0.9)); }
          ctx.stroke();
        } else if (pr.kind === 'signal') {
          ctx.strokeStyle = down ? 'rgba(120,120,140,0.6)' : 'rgba(30,32,44,0.95)';
          ctx.lineWidth = Math.max(1.4, ppm * 0.13);
          ctx.beginPath(); ctx.moveTo(cx, cy);
          if (down) ctx.lineTo(cx + Math.cos(pr.yaw) * 3.4 * ppm, cy + Math.sin(pr.yaw) * 3.4 * ppm);
          else ctx.lineTo(cx, cy - Math.max(5, ppm * 0.7));
          ctx.stroke();
        } else if (pr.kind === 'hydrant') {
          ctx.fillStyle = down ? 'rgba(150,60,60,0.8)' : '#e33a2e';
          ctx.beginPath(); ctx.arc(cx, cy, Math.max(1.6, ppm * 0.17), 0, Math.PI * 2); ctx.fill();
        } else if (pr.kind === 'pump') {
          ctx.fillStyle = down ? 'rgba(90,90,96,0.8)' : '#e8ecf2';
          roundRect(cx - ppm * 0.5, cy - ppm * 0.34, ppm, ppm * 0.68, 2); ctx.fill();
          ctx.fillStyle = down ? 'rgba(200,90,40,0.5)' : '#ff8a3d';
          ctx.fillRect(cx - ppm * 0.4, cy - ppm * 0.26, ppm * 0.8, ppm * 0.16);
        } else if (pr.kind === 'bench') {
          ctx.fillStyle = down ? 'rgba(120,96,70,0.7)' : '#7a5230';
          roundRect(cx - ppm * 0.9, cy - ppm * 0.26, ppm * 1.8, ppm * 0.52, 2); ctx.fill();
        } else if (pr.kind === 'fence') {
          ctx.strokeStyle = down ? 'rgba(150,150,160,0.5)' : 'rgba(200,204,214,0.85)';
          ctx.lineWidth = Math.max(1.4, ppm * 0.14);
          ctx.beginPath(); ctx.moveTo(cx - ppm * 1.05, cy); ctx.lineTo(cx + ppm * 1.05, cy); ctx.stroke();
        } else if (pr.kind === 'atm' && !down) {
          ctx.fillStyle = '#2b3348';
          roundRect(cx - ppm * 0.6, cy - ppm * 0.3, ppm * 1.2, ppm * 0.6, 2); ctx.fill();
          ctx.fillStyle = '#5ef0d8';
          ctx.fillRect(cx - ppm * 0.42, cy - ppm * 0.2, ppm * 0.84, ppm * 0.24);
        } else if (pr.kind === 'trash') {
          ctx.save();
          if (down) { ctx.translate(cx, cy); ctx.rotate(pr.tiltA || 1); ctx.translate(-cx, -cy); }
          ctx.fillStyle = down ? 'rgba(40,80,60,0.75)' : '#1f5a3a';
          ctx.beginPath(); ctx.arc(cx, cy, Math.max(2, ppm * 0.34), 0, Math.PI * 2); ctx.fill();
          ctx.strokeStyle = 'rgba(10,26,18,0.9)'; ctx.lineWidth = 1.4;
          ctx.beginPath(); ctx.arc(cx, cy, Math.max(2, ppm * 0.34), 0, Math.PI * 2); ctx.stroke();
          ctx.fillStyle = 'rgba(140,160,150,0.55)';
          ctx.beginPath(); ctx.arc(cx, cy, Math.max(1.2, ppm * 0.15), 0, Math.PI * 2); ctx.fill();
          ctx.restore();
        } else if (pr.kind === 'pole') {
          ctx.strokeStyle = down ? 'rgba(120,90,64,0.7)' : '#4a3622';
          ctx.lineWidth = Math.max(2, ppm * 0.28);
          ctx.beginPath(); ctx.moveTo(cx, cy);
          if (down) ctx.lineTo(cx + Math.cos(pr.tiltA || 0) * 7 * ppm, cy + Math.sin(pr.tiltA || 0) * 7 * ppm);
          else ctx.lineTo(cx, cy);
          ctx.stroke();
          if (!down) {
            // 십자 완철 (위에서 본 모습)
            ctx.strokeStyle = '#5e4630'; ctx.lineWidth = Math.max(1.6, ppm * 0.2);
            ctx.beginPath(); ctx.moveTo(cx - ppm * 1.15, cy); ctx.lineTo(cx + ppm * 1.15, cy); ctx.stroke();
            ctx.fillStyle = '#cfe2ee';
            for (const s of [-1.15, -0.45, 0.45, 1.15]) { ctx.beginPath(); ctx.arc(cx + s * ppm, cy, Math.max(1, ppm * 0.1), 0, Math.PI * 2); ctx.fill(); }
          }
        } else if (pr.kind === 'barrier') {
          ctx.save();
          ctx.translate(cx, cy);
          ctx.rotate(pr.yaw || 0);
          if (down) ctx.rotate(0.4);
          ctx.fillStyle = down ? 'rgba(110,108,104,0.8)' : '#8d8b87';
          roundRect(-ppm * 1.3, -ppm * 0.32, ppm * 2.6, ppm * 0.64, 2); ctx.fill();
          ctx.strokeStyle = 'rgba(30,30,30,0.55)'; ctx.lineWidth = 1; ctx.stroke();
          ctx.fillStyle = down ? 'rgba(180,120,70,0.6)' : '#ff8c24';
          ctx.fillRect(-ppm * 0.95, -ppm * 0.16, ppm * 1.9, ppm * 0.12);
          ctx.fillRect(-ppm * 0.95, ppm * 0.04, ppm * 1.9, ppm * 0.12);
          ctx.restore();
        } else if (pr.kind === 'palm') {
          // 야자수는 별도 루프에서 그린다
        }
        if (pr.kind === 'hydrant' && pr.down) {
          ctx.strokeStyle = 'rgba(190,230,255,' + (0.5 + 0.3 * Math.sin(t * 6)) + ')';
          ctx.lineWidth = 2;
          ctx.beginPath(); ctx.arc(cx, cy, Math.max(4, ppm * (0.6 + 0.4 * Math.sin(t * 3))), 0, Math.PI * 2); ctx.stroke();
        }
      }
    }
    // 헬리패드
    if (SB2 && SB2.structures) for (const s of SB2.structures) {
      if (s.kind !== 'helipad') continue;
      if (s.x < viewL - 12 || s.x > viewR + 12 || s.z < viewT - 12 || s.z > viewB + 12) continue;
      const cx = X(s.x), cy = Y(s.z), r = (s.r || 5) * ppm;
      ctx.strokeStyle = 'rgba(255,220,80,0.75)'; ctx.lineWidth = 2;
      ctx.beginPath(); ctx.arc(cx, cy, r, 0, Math.PI * 2); ctx.stroke();
      ctx.fillStyle = 'rgba(255,255,255,0.85)';
      ctx.font = '800 ' + Math.round(r * 1.2) + 'px Pretendard, sans-serif';
      ctx.textAlign = 'center'; ctx.textBaseline = 'middle';
      ctx.fillText('H', cx, cy);
    }

    // ---------- 차량 ----------
    const shadeCol = (c, f) => [Math.min(1, c[0] * f), Math.min(1, c[1] * f), Math.min(1, c[2] * f)];
    const drawCar2D = (v, isP) => {
      const T = VTYPES[v.type];
      if (!T || !isFinite(v.x) || !isFinite(v.z)) return;
      const x = X(v.x), y = Y(v.z);
      const hw = (T.w / 2) * ppm, hl = (T.l / 2) * ppm;
      if (x < -60 || y < -60 || x > W + 60 || y > H + 60) return;
      const col = v.dead ? [0.14, 0.12, 0.12] : v.color;
      const k = 1 - n * 0.2;
      const dmg = Math.max(0, Math.min(1, 1 - (v.hp != null ? v.hp : 1) / (v.maxHp || 1)));
      const shade = (c, f) => [Math.min(1, c[0] * f), Math.min(1, c[1] * f), Math.min(1, c[2] * f)];
      const bodyC = dmg > 0.3 ? shade(col, 1 - dmg * 0.4) : col;
      ctx.save();
      ctx.translate(x, y);
      ctx.rotate(v.h);
      // 그림자
      ctx.fillStyle = 'rgba(0,0,0,0.42)';
      ctx.beginPath();
      ctx.ellipse(ppm * 0.18, ppm * 0.3, hl * 1.02, hw * 1.06, 0, 0, Math.PI * 2);
      ctx.fill();
      // 차체 실루엣 (앞은 뾰족, 뒤는 둥글게)
      const bodyPath = () => {
        ctx.beginPath();
        ctx.moveTo(hl, -hw * 0.52);
        ctx.quadraticCurveTo(hl * 0.98, -hw * 0.94, hl * 0.62, -hw);
        ctx.lineTo(-hl * 0.72, -hw);
        ctx.quadraticCurveTo(-hl * 1.0, -hw * 0.92, -hl, -hw * 0.42);
        ctx.lineTo(-hl, hw * 0.42);
        ctx.quadraticCurveTo(-hl * 1.0, hw * 0.92, -hl * 0.72, hw);
        ctx.lineTo(hl * 0.62, hw);
        ctx.quadraticCurveTo(hl * 0.98, hw * 0.94, hl, hw * 0.52);
        ctx.closePath();
      };
      const bg = ctx.createLinearGradient(0, -hw, 0, hw);
      bg.addColorStop(0, U.css(shade(bodyC, 1.26 * k)));
      bg.addColorStop(0.42, U.css(shade(bodyC, 1.0 * k)));
      bg.addColorStop(1, U.css(shade(bodyC, 0.66 * k)));
      bodyPath();
      ctx.fillStyle = bg;
      ctx.fill();
      ctx.strokeStyle = 'rgba(6,8,20,0.75)';
      ctx.lineWidth = Math.max(1, ppm * 0.07);
      ctx.stroke();
      // 유리 캐빈 (앞유리 → 루프 → 뒷유리)
      const cabF = hl * 0.30, cabR = -hl * 0.52, cabW = hw * 0.74;
      const glass = ctx.createLinearGradient(cabF, 0, cabR, 0);
      glass.addColorStop(0, 'rgba(140,225,255,0.72)');
      glass.addColorStop(0.4, 'rgba(14,24,44,0.92)');
      glass.addColorStop(1, 'rgba(30,44,66,0.88)');
      ctx.beginPath();
      ctx.moveTo(cabF, -cabW);
      ctx.quadraticCurveTo(cabF * 0.55 + cabR * 0.45, -cabW * 0.98, cabR, -cabW * 0.9);
      ctx.lineTo(cabR, cabW * 0.9);
      ctx.quadraticCurveTo(cabF * 0.55 + cabR * 0.45, cabW * 0.98, cabF, cabW);
      ctx.closePath();
      ctx.fillStyle = glass;
      ctx.fill();
      // 루프
      ctx.fillStyle = U.css(shade(bodyC, 1.08 * k));
      ctx.beginPath();
      ctx.roundRect ? ctx.roundRect(cabR * 0.36, -cabW * 0.86, Math.abs(cabR - cabF) * 0.5, cabW * 1.72, cabW * 0.28) : ctx.rect(cabR * 0.36, -cabW * 0.86, Math.abs(cabR - cabF) * 0.5, cabW * 1.72);
      ctx.fill();
      // 보닛 / 트렁크 라인
      ctx.strokeStyle = 'rgba(255,255,255,0.20)';
      ctx.lineWidth = Math.max(1, ppm * 0.05);
      ctx.beginPath(); ctx.moveTo(hl * 0.34, -hw * 0.62); ctx.lineTo(hl * 0.92, -hw * 0.36); ctx.stroke();
      ctx.beginPath(); ctx.moveTo(cabR * 0.9, -hw * 0.6); ctx.lineTo(-hl * 0.94, -hw * 0.5); ctx.stroke();
      // 휠 (앞바퀴는 조향각 반영)
      const wheelR = Math.max(2, ppm * (T.w * 0.16));
      const steer = (v.steerVis || v.steerAng || 0);
      for (const [wx, wz, fr] of [[hl * 0.62, -hw * 0.98, 1], [hl * 0.62, hw * 0.98, 1], [-hl * 0.66, -hw * 0.98, 0], [-hl * 0.66, hw * 0.98, 0]]) {
        ctx.save();
        ctx.translate(wx, wz);
        ctx.rotate(fr ? steer : 0);
        ctx.fillStyle = '#0a0c14';
        ctx.beginPath();
        ctx.ellipse(0, 0, wheelR * 1.25, wheelR * 0.72, 0, 0, Math.PI * 2);
        ctx.fill();
        ctx.fillStyle = 'rgba(150,160,180,0.55)';
        ctx.beginPath();
        ctx.ellipse(0, 0, wheelR * 0.62, wheelR * 0.4, 0, 0, Math.PI * 2);
        ctx.fill();
        ctx.restore();
      }
      // 헤드/테일 램프
      if (!v.dead) {
        const lw = Math.max(1.8, ppm * 0.22), lh = hw * 0.34;
        ctx.fillStyle = '#fff6cf';
        ctx.beginPath(); ctx.ellipse(hl * 0.94, -hw * 0.6, lw, lh, 0, 0, Math.PI * 2); ctx.fill();
        ctx.beginPath(); ctx.ellipse(hl * 0.94, hw * 0.6, lw, lh, 0, 0, Math.PI * 2); ctx.fill();
        ctx.fillStyle = v.braking ? '#ff5566' : '#d61f34';
        ctx.beginPath(); ctx.ellipse(-hl * 0.96, -hw * 0.62, lw * 0.8, lh * 0.9, 0, 0, Math.PI * 2); ctx.fill();
        ctx.beginPath(); ctx.ellipse(-hl * 0.96, hw * 0.62, lw * 0.8, lh * 0.9, 0, 0, Math.PI * 2); ctx.fill();
      }
      // 경찰 라이트바
      if (v.type === 'police' && !v.dead) {
        const ph = Math.floor(t * 7 + (v.id || 0)) % 2;
        ctx.fillStyle = 'rgba(8,10,18,0.9)';
        ctx.beginPath(); ctx.ellipse(-hl * 0.06, 0, hl * 0.16, hw * 0.62, 0, 0, Math.PI * 2); ctx.fill();
        ctx.fillStyle = ph ? '#ff2a35' : '#2f7dff';
        ctx.fillRect(-hl * 0.14, -hw * 0.58, hl * 0.16, hw * 0.5);
        ctx.fillStyle = ph ? '#2f7dff' : '#ff2a35';
        ctx.fillRect(-hl * 0.14, hw * 0.08, hl * 0.16, hw * 0.5);
      }
      // 부스트 배기 불꽃
      if (v.boosting) {
        const fl = hl * (0.45 + 0.2 * Math.sin(t * 40 + v.id));
        const fg = ctx.createLinearGradient(-hl - fl, 0, -hl, 0);
        fg.addColorStop(0, 'rgba(80,170,255,0)'); fg.addColorStop(1, 'rgba(150,230,255,0.9)');
        ctx.fillStyle = fg;
        ctx.beginPath(); ctx.moveTo(-hl, -hw * 0.34); ctx.lineTo(-hl - fl, 0); ctx.lineTo(-hl, hw * 0.34); ctx.closePath(); ctx.fill();
      }
      ctx.restore();
      // 차량 위 표식 (미션 대상)
      if (v.missionId || v.tag === 'heist') {
        ctx.strokeStyle = 'rgba(80,255,235,' + (0.6 + 0.4 * Math.sin(t * 5)) + ')';
        ctx.lineWidth = 2;
        ctx.beginPath(); ctx.arc(x, y, Math.max(hl, hw) + 6, 0, Math.PI * 2); ctx.stroke();
      }
    };
    for (const v of G.vehicles) if (!v.dead) drawCar2D(v);

    // ---------- 사람 ----------
    const shirtCol = (q) => {
      if (q.shirt === 98) return VC6.SHIRTS.SHIRT_PLAYER;
      if (q.shirt === -1) return VC6.SHIRTS.SHIRT_GANG;
      if (q.shirt === -2) return VC6.SHIRTS.SHIRT_BOSS;
      if (q.shirt === -3) return VC6.SHIRTS.SHIRT_COP;
      if (q.shirt === -4) return VC6.SHIRTS.SHIRT_GUARD;
      return VC6.SHIRTS.SHIRTS[q.shirt % VC6.SHIRTS.SHIRTS.length] || [0.9, 0.9, 0.9];
    };
    const drawBody2D = (x, z, h, colArr, radius, isPlayer) => {
      const px = X(x), py = Y(z);
      h = isFinite(h) ? h : 0;
      if (!isFinite(px) || !isFinite(py) || !isFinite(radius)) return;
      if (px < -20 || py < -20 || px > W + 20 || py > H + 20) return;
      const r = Math.max(2.2, radius * ppm);
      if (isPlayer) {
        ctx.fillStyle = 'rgba(120,240,255,0.26)';
        ctx.beginPath(); ctx.arc(px, py, r * 2.1, 0, Math.PI * 2); ctx.fill();
      }
      // 그림자
      ctx.fillStyle = 'rgba(0,0,0,0.42)';
      ctx.beginPath(); ctx.ellipse(px + r * 0.22, py + r * 0.34, r * 1.05, r * 0.85, 0, 0, Math.PI * 2); ctx.fill();
      const k = 1 - n * 0.18;
      const sx = Math.cos(h), sz = Math.sin(h);
      // 어깨 (몸통)
      const bg = ctx.createLinearGradient(px - sx * r, py - sz * r, px + sx * r, py + sz * r);
      bg.addColorStop(0, 'rgb(' + Math.round(colArr[0] * 255 * k) + ',' + Math.round(colArr[1] * 255 * k) + ',' + Math.round(colArr[2] * 255 * k) + ')');
      bg.addColorStop(1, 'rgb(' + Math.round(colArr[0] * 190 * k) + ',' + Math.round(colArr[1] * 190 * k) + ',' + Math.round(colArr[2] * 190 * k) + ')');
      ctx.fillStyle = bg;
      ctx.beginPath();
      ctx.ellipse(px, py, r * 0.92, r * 1.02, h, 0, Math.PI * 2);
      ctx.fill();
      // 머리 (어깨보다 작게, 진행 방향으로 살짝)
      ctx.fillStyle = 'rgb(' + Math.round(235 * k) + ',' + Math.round(198 * k) + ',' + Math.round(165 * k) + ')';
      ctx.beginPath();
      ctx.arc(px + sx * r * 0.16, py + sz * r * 0.16, r * 0.5, 0, Math.PI * 2);
      ctx.fill();
      if (isPlayer) { ctx.strokeStyle = '#ffffff'; ctx.lineWidth = 1.6; ctx.beginPath(); ctx.ellipse(px, py, r * 0.92, r * 1.02, h, 0, Math.PI * 2); ctx.stroke(); }
    // 방향 표시
      ctx.strokeStyle = 'rgba(255,255,255,0.85)';
      ctx.lineWidth = Math.max(1.2, r * 0.32);
      ctx.beginPath(); ctx.moveTo(px, py); ctx.lineTo(px + Math.cos(h) * r * 1.55, py + Math.sin(h) * r * 1.55); ctx.stroke();
    };
    for (const q of G.people) {
      if (!q.alive || q.kind === 'driver') continue;
      drawBody2D(q.x, q.z, q.h, shirtCol(q), q.kind === 'gang' && q.role === 'boss' ? 0.5 : 0.42, false);
    }
    // 플레이어
    const p = G.player;
    if (p && !p.inCar && !p.dead && !p.hidden) {
      const clo = (p.clothes && p.clothes.shirt != null && p.clothes.shirt !== 98) ? (VC6.SHIRTS.SHIRTS[p.clothes.shirt % VC6.SHIRTS.SHIRTS.length] || VC6.SHIRTS.SHIRT_PLAYER) : VC6.SHIRTS.SHIRT_PLAYER;
      drawBody2D(p.x, p.z, p.h, clo, 0.5, true);
      if (p.swim) {
        ctx.strokeStyle = 'rgba(190,235,255,' + (0.5 + 0.25 * Math.sin(t * 4)) + ')';
        ctx.lineWidth = 1.6;
        for (let k = 0; k < 2; k++) {
          ctx.beginPath(); ctx.arc(X(p.x), Y(p.z), (0.9 + ((t * 0.9 + k * 1.5) % 2)) * ppm * 0.7, 0, Math.PI * 2); ctx.stroke();
        }
      }
    }
    // 원격 플레이어
    for (const r of G.remote || []) {
      if (r.car) drawCar2D({ id: r.id * 7, type: r.car, color: r.carC, x: r.x, z: r.z, h: r.h, dead: false }, false);
      else drawBody2D(r.x, r.z, r.h, [0.35, 0.9, 1.0], 0.5, false);
      ctx.font = '600 10px Pretendard, Arial, sans-serif'; ctx.textAlign = 'center';
      ctx.fillStyle = '#7fe9ff';
      ctx.fillText(r.name, X(r.x), Y(r.z) - 10);
    }

    // ---------- 보급품 상자 ----------
    for (const s of G.supplies || []) {
      if (s.cd > 0) continue;
      if (s.x < viewL - 6 || s.x > viewR + 6 || s.z < viewT - 6 || s.z > viewB + 6) continue;
      const col = s.kind === 'health' ? '#5bff8a' : s.kind === 'armor' ? '#78b4ff' : '#ffd54a';
      const px = X(s.x), py = Y(s.z), r = Math.max(3, ppm * 0.55);
      ctx.fillStyle = 'rgba(10,6,22,0.75)';
      ctx.strokeStyle = col; ctx.lineWidth = 1.4;
      roundRect(px - r, py - r, r * 2, r * 2, 2); ctx.fill(); ctx.stroke();
      ctx.fillStyle = col;
      ctx.font = '700 ' + Math.round(r * 1.7) + 'px Pretendard, sans-serif';
      ctx.textAlign = 'center'; ctx.textBaseline = 'middle';
      ctx.fillText(s.kind === 'health' ? '+' : s.kind === 'armor' ? '▲' : '•', px, py + 0.5);
    }

    // ---------- 날씨: 비 ----------
    const rainK2 = VC6.Sandbox && VC6.Sandbox.rainAmount ? VC6.Sandbox.rainAmount() : 0;
    if (rainK2 > 0.02) {
      ctx.save();
      ctx.strokeStyle = 'rgba(200,225,255,' + (0.28 * rainK2) + ')';
      ctx.lineWidth = 1.2;
      for (let i = 0; i < 120; i++) {
        const sx = ((i * 97 + t * 900) % (W + 120)) - 60;
        const sy = ((i * 61 + t * 1400) % (H + 120)) - 60;
        ctx.beginPath(); ctx.moveTo(sx, sy); ctx.lineTo(sx - 5, sy + 14); ctx.stroke();
      }
      ctx.restore();
    }

    // ---------- 야간 틴트 ----------
    if (n > 0.02) {
      ctx.fillStyle = 'rgba(14,8,48,' + (0.42 * n) + ')';
      ctx.fillRect(0, 0, W, H);
    }

    // ---------- 비 오버레이 ----------
    const rainAmt = (VC6.Sandbox && VC6.Sandbox.rainAmount) ? VC6.Sandbox.rainAmount() : 0;
    if (rainAmt > 0.05) {
      ctx.save();
      ctx.strokeStyle = 'rgba(180,210,240,' + (0.28 * rainAmt) + ')';
      ctx.lineWidth = 1.2;
      const nDrops = Math.floor(90 * rainAmt);
      for (let i = 0; i < nDrops; i++) {
        const rx2 = ((i * 97 + t * 520) % (W + 120)) - 60;
        const ry2 = ((i * 173 + t * 900) % (H + 80)) - 40;
        ctx.beginPath();
        ctx.moveTo(rx2, ry2);
        ctx.lineTo(rx2 + 5, ry2 + 16);
        ctx.stroke();
      }
      ctx.restore();
    }

    // ---------- 가산 발광(불빛/네온/마커/FX) ----------
    ctx.save();
    ctx.globalCompositeOperation = 'lighter';
    const glowDot = (wx, wz, rM, color, alpha) => {
      const px = X(wx), py = Y(wz);
      if (!isFinite(px) || !isFinite(py) || !isFinite(rM) || !color) return;
      if (px < -60 || py < -60 || px > W + 60 || py > H + 60) return;
      const r = Math.max(2, (isFinite(rM) ? rM : 1) * ppm);
      if (!isFinite(r) || r <= 0) return;
      const g = ctx.createRadialGradient(px, py, 0, px, py, r);
      const c = U.css(color);
      g.addColorStop(0, U.rgba(color, alpha));
      g.addColorStop(0.45, U.rgba(color, alpha * 0.4));
      g.addColorStop(1, U.rgba(color, 0));
      ctx.fillStyle = g;
      ctx.beginPath(); ctx.arc(px, py, r, 0, Math.PI * 2); ctx.fill();
    };
    // 가로등 불빛
    if (n > 0.03) for (const lp of City.lamps) {
      if (lp.x < viewL - 10 || lp.x > viewR + 10 || lp.z < viewT - 10 || lp.z > viewB + 10) continue;
      glowDot(lp.bx, lp.bz, 3.2, [255, 214, 140], 0.42 * n);
      ctx.fillStyle = 'rgba(255,235,180,' + (0.75 * n) + ')';
      ctx.beginPath(); ctx.arc(X(lp.bx), Y(lp.bz), Math.max(1.2, ppm * 0.35), 0, Math.PI * 2); ctx.fill();
    }
    // 건물 네온 발광
    for (const b of City.buildings) {
      if (!vis(b.x0, b.z0, b.x1, b.z1)) continue;
      if (b.artDeco || b.kind === 'club' || b.kind === 'police') {
        glowDot((b.x0 + b.x1) / 2, (b.z0 + b.z1) / 2, Math.max(b.x1 - b.x0, b.z1 - b.z0) * 0.62, b.accent, 0.1 + 0.2 * n);
      }
    }
    // 신호등
    for (const sp of City.signalPosts || []) {
      if (sp.x < viewL - 4 || sp.x > viewR + 4 || sp.z < viewT - 4 || sp.z > viewB + 4) continue;
      const st = City.signalState(sp.ix, sp.iz, sp.axis, t);
      glowDot(sp.x, sp.z, 1.5, st === 'g' ? [60, 255, 120] : st === 'y' ? [255, 210, 60] : [255, 60, 60], 0.85);
    }
    // 차량 헤드라이트 / 사이렌
    for (const v of G.vehicles) {
      if (v.dead) continue;
      const T = VTYPES[v.type];
      const fx = Math.cos(v.h), fz = Math.sin(v.h), sxv = -fz, szv = fx;
      const hx = v.x + fx * (T.l / 2 + 1.4), hz = v.z + fz * (T.l / 2 + 1.4);
      if (hx > viewL - 8 && hx < viewR + 8 && hz > viewT - 8 && hz < viewB + 8) {
        const side = T.w * 0.3;
        const beam = 0.32 + 0.32 * n;
        glowDot(hx + sxv * side + fx * 0.8, hz + szv * side + fz * 0.8, 2.7, [255, 236, 176], beam);
        glowDot(hx - sxv * side + fx * 0.8, hz - szv * side + fz * 0.8, 2.7, [255, 236, 176], beam);
        glowDot(v.x - fx * (T.l / 2 + 0.4), v.z - fz * (T.l / 2 + 0.4), 1.5, [255, 60, 76], 0.28 + 0.25 * n);
      }
      if (v.type === 'police' && (v.siren || (v.ai && v.ai.kind === 'chase'))) {
        const ph = Math.floor(t * 7 + (v.id || 0)) % 2;
        glowDot(v.x, v.z, 5.5, ph ? [255, 50, 50] : [60, 120, 255], 0.6);
      }
      if (v.boosting) glowDot(v.x - fx * T.l * 0.55, v.z - fz * T.l * 0.55, 2.2, [90, 180, 255], 0.8);
    }
    // 미션 마커
    for (const mk of G.markers) {
      const mx = mk.follow ? mk.follow.x : mk.x, mz = mk.follow ? mk.follow.z : mk.z;
      if (mx < viewL - 15 || mx > viewR + 15 || mz < viewT - 15 || mz > viewB + 15) continue;
      const pulse = 0.6 + 0.4 * Math.sin(t * 4 + mx);
      const px = X(mx), py = Y(mz);
      const r = Math.max(9, mk.r * ppm);
      ctx.strokeStyle = U.rgba(mk.color, 0.95 * pulse);
      ctx.lineWidth = 2.5;
      ctx.beginPath(); ctx.arc(px, py, r * (0.85 + 0.15 * pulse), 0, Math.PI * 2); ctx.stroke();
      glowDot(mx, mz, mk.r * 1.4, mk.color, 0.3 * pulse);
      // 다이아몬드 아이콘
      ctx.save();
      ctx.translate(px, py - r - 10 + Math.sin(t * 3 + mx) * 2);
      ctx.rotate(Math.PI / 4);
      ctx.fillStyle = U.rgba(mk.color, 0.95);
      ctx.fillRect(-5, -5, 10, 10);
      ctx.restore();
      if (mk.label) {
        ctx.font = '700 11px Pretendard, "Malgun Gothic", sans-serif';
        ctx.textAlign = 'center'; ctx.textBaseline = 'top';
        ctx.fillStyle = 'rgba(8,4,24,0.7)';
        const tw = ctx.measureText(mk.label).width + 10;
        ctx.fillRect(px - tw / 2, py + r + 3, tw, 15);
        ctx.fillStyle = '#fff3b0';
        ctx.fillText(mk.label, px, py + r + 5);
      }
    }
    // 픽업
    for (const k of G.pickups) {
      glowDot(k.x, k.z, 1.4, [80, 255, 130], 0.65 + 0.25 * Math.sin(k.phase * 2));
    }
    // FX
    for (const f of G.fx) {
      const lifeK = f.life / f.max;
      if (f.kind === 'ring') {
        const r = U.lerp(f.r0, f.r1, 1 - lifeK);
        ctx.strokeStyle = U.rgba(f.color, Math.min(1, lifeK));
        ctx.lineWidth = 2.5;
        ctx.beginPath(); ctx.arc(X(f.x), Y(f.z), r * ppm, 0, Math.PI * 2); ctx.stroke();
        glowDot(f.x, f.z, r * 0.8, f.color, lifeK * 0.4);
      } else if (f.kind === 'debris') {
        // 콘크리트 파편: 굴러가는 작은 사각형
        const s = Math.max(1.2, (f.size || 0.2) * ppm * 1.6);
        ctx.save();
        ctx.translate(X(f.x), Y(f.z));
        ctx.rotate((f.max - f.life) * (f.spin || 6));
        ctx.globalAlpha = Math.min(1, lifeK * 2);
        ctx.fillStyle = U.css(f.color || [0.6, 0.58, 0.56]);
        ctx.fillRect(-s, -s * 0.6, s * 2, s * 1.2);
        ctx.restore();
      } else {
        glowDot(f.x, f.z, f.size * (f.kind === 'smoke' ? 1.6 : 1.1) * (0.5 + (1 - lifeK) * 0.6), f.kind === 'smoke' ? [90, 84, 90] : f.color, Math.min(1, lifeK * (f.kind === 'smoke' ? 0.45 : 1)));
      }
    }
    // 화염지대 / 투사체 / 헬기
    for (const fr of G.fires || []) {
      if (fr.x < viewL - 10 || fr.x > viewR + 10 || fr.z < viewT - 10 || fr.z > viewB + 10) continue;
      const kk = Math.min(1, fr.life / 2.5);
      glowDot(fr.x, fr.z, fr.r * 1.1, [255, 96, 32], 0.3 * kk);
      glowDot(fr.x, fr.z, fr.r * 0.5, [255, 180, 80], 0.28 * kk);
      for (let i = 0; i < 6; i++) {
        const a = fr.seed + i * 1.7 + t * (1.8 + (i % 3) * 0.4);
        const rr = fr.r * (0.15 + 0.6 * ((i * 37) % 10) / 10);
        const fx2 = fr.x + Math.cos(a) * rr, fz2 = fr.z + Math.sin(a) * rr;
        const hh = 0.5 + 0.5 * Math.sin(t * 8 + i * 2.1);
        glowDot(fx2, fz2, (0.5 + hh * 0.5) * 1.1, [255, 160 + hh * 70, 50], 0.5 * kk);
      }
    }
    for (const pr of G.projectiles || []) {
      if (pr.kind === 'rocket') {
        glowDot(pr.x, pr.z, 1.15, [255, 242, 210], 1);
        glowDot(pr.x, pr.z, 2.0, [255, 170, 80], 0.55);
        // 꼬리 연기
        ctx.strokeStyle = 'rgba(225,228,235,0.6)';
        ctx.lineWidth = Math.max(2, ppm * 0.34); ctx.lineCap = 'round';
        ctx.beginPath(); ctx.moveTo(X(pr.x), Y(pr.z)); ctx.lineTo(X(pr.x - pr.vx * 0.06), Y(pr.z - pr.vz * 0.06)); ctx.stroke();
      } else if (pr.kind === 'ugrenade') {
        glowDot(pr.x, pr.z, 0.7, [170, 220, 120], 0.95);
        glowDot(pr.x, pr.z, 0.3, [255, 210, 120], 0.7);
      } else {
        glowDot(pr.x, pr.z, 0.7, pr.kind === 'molotov' ? [255, 140, 50] : [180, 200, 130], 0.95);
      }
    }
    // C4 깜박임 · 미니건 총열 회전
    {
      const D2 = VC6.Destruct;
      if (D2 && D2.c4s) for (const c of D2.c4s) {
        const bl = Math.sin(t * 11) > 0 ? 1 : 0.2;
        glowDot(c.x, c.z, 1.2, [255, 40, 30], 0.85 * bl);
        ctx.fillStyle = 'rgba(255,60,50,' + 0.9 * bl + ')';
        ctx.beginPath(); ctx.arc(X(c.x), Y(c.z), Math.max(2, ppm * 0.22), 0, Math.PI * 2); ctx.fill();
      }
      const pl = p;
      const wNow = pl ? (VC6.WEAPONS && VC6.WEAPONS[pl.weapon]) : null;
      if (pl && wNow && wNow.spinup && !pl.inCar && !pl.dead && (pl.spin || 0) > 0.04) {
        const sp = pl.spin || 0;
        const cx2 = X(pl.x), cy2 = Y(pl.z);
        const ang0 = t * (3 + sp * 42);
        ctx.save();
        ctx.strokeStyle = 'rgba(200,205,215,0.9)'; ctx.lineWidth = Math.max(1.4, ppm * 0.14); ctx.lineCap = 'round';
        for (let k = 0; k < 3; k++) {
          const ba = ang0 + k * Math.PI / 1.5;
          const ox = Math.cos(ba) * 0.16 * ppm, oy = Math.sin(ba) * 0.16 * ppm;
          const fx2 = Math.cos(pl.aimDir) * 0.9 * ppm, fy2 = Math.sin(pl.aimDir) * 0.9 * ppm;
          ctx.beginPath(); ctx.moveTo(cx2 + ox, cy2 + oy); ctx.lineTo(cx2 + fx2 + ox, cy2 + fy2 + oy); ctx.stroke();
        }
        ctx.fillStyle = sp > 0.55 ? 'rgba(255,170,80,0.9)' : 'rgba(180,190,205,0.7)';
        ctx.beginPath(); ctx.arc(cx2 + Math.cos(pl.aimDir) * 0.95 * ppm, cy2 + Math.sin(pl.aimDir) * 0.95 * ppm, Math.max(1.5, ppm * (0.16 + sp * 0.16)), 0, Math.PI * 2); ctx.fill();
        ctx.restore();
      }
    }
    const heli = G.heli;
    if (heli) {
      const hx = X(heli.x), hz = Y(heli.z);
      const shadowOx = heli.x, shadowOz = heli.z;
      const lx = p ? X(p.inCar ? p.inCar.x : p.x) : hx, lz = p ? Y(p.inCar ? p.inCar.z : p.z) : hz;
      // 탐조등
      ctx.save();
      ctx.strokeStyle = 'rgba(220,235,255,0.55)';
      ctx.lineWidth = Math.max(4, ppm * 0.9);
      ctx.beginPath(); ctx.moveTo(hx, hz); ctx.lineTo(lx, lz); ctx.stroke();
      glowDot(p ? (p.inCar ? p.inCar.x : p.x) : heli.x, p ? (p.inCar ? p.inCar.z : p.z) : heli.z, 5, [210, 230, 255], 0.4);
      ctx.restore();
      ctx.fillStyle = '#0c0e18';
      ctx.beginPath(); ctx.arc(hx, hz, Math.max(4, ppm * 0.9), 0, Math.PI * 2); ctx.fill();
      ctx.strokeStyle = 'rgba(255,255,255,0.5)'; ctx.lineWidth = 1;
      ctx.beginPath(); ctx.moveTo(hx - ppm * 1.6, hz - ppm * 0.8); ctx.lineTo(hx + ppm * 1.6, hz + ppm * 0.8); ctx.stroke();
      glowDot(heli.x, heli.z, 1.6, Math.floor(t * 6) % 2 ? [255, 60, 60] : [80, 140, 255], 0.9);
    }
    // 트레이서
    ctx.lineCap = 'round';
    for (const tr of G.tracers) {
      const a = tr.life / tr.max;
      const th = tr.thick || 0;
      ctx.strokeStyle = U.rgba(tr.color, Math.min(1, a * 1.3) * (th ? 0.55 : 0.35));
      ctx.lineWidth = th ? Math.max(5, ppm * 0.62) : 4;
      ctx.beginPath(); ctx.moveTo(X(tr.x0), Y(tr.z0)); ctx.lineTo(X(tr.x1), Y(tr.z1)); ctx.stroke();
      ctx.strokeStyle = U.rgba([Math.min(1, tr.color[0] + 0.35), Math.min(1, tr.color[1] + 0.35), Math.min(1, tr.color[2] + 0.35)], Math.min(1, a * 1.4));
      ctx.lineWidth = th ? Math.max(2.4, ppm * 0.28) : 1.8;
      ctx.beginPath(); ctx.moveTo(X(tr.x0), Y(tr.z0)); ctx.lineTo(X(tr.x1), Y(tr.z1)); ctx.stroke();
    }
    // 분수대 빛
    if (City.fountain) glowDot(City.fountain.x, City.fountain.z, 4, [90, 200, 255], 0.25 + 0.25 * n);
    ctx.restore();

    // ---------- 시간대 대기 그라데이션 (노을 핑크·밤 남색·낮 맑은 하늘) ----------
    {
      const info = VC6.Game.todInfo(G.phase);
      ctx.save();
      if (info.night > 0.02) {
        const vg = ctx.createRadialGradient(W / 2, H / 2, Math.min(W, H) * 0.24, W / 2, H / 2, Math.max(W, H) * 0.78);
        vg.addColorStop(0, 'rgba(18,8,56,0)');
        vg.addColorStop(1, 'rgba(8,4,36,' + (0.5 * info.night).toFixed(3) + ')');
        ctx.fillStyle = vg; ctx.fillRect(0, 0, W, H);
      }
      if (info.sunset > 0.02) {
        const sg = ctx.createLinearGradient(0, 0, 0, H);
        sg.addColorStop(0, 'rgba(255,110,150,' + (0.20 * info.sunset).toFixed(3) + ')');
        sg.addColorStop(0.5, 'rgba(255,150,80,' + (0.08 * info.sunset).toFixed(3) + ')');
        sg.addColorStop(1, 'rgba(96,40,180,' + (0.2 * info.sunset).toFixed(3) + ')');
        ctx.fillStyle = sg; ctx.fillRect(0, 0, W, H);
      } else if (info.night < 0.25) {
        const dg = ctx.createLinearGradient(0, 0, 0, H * 0.5);
        dg.addColorStop(0, 'rgba(120,190,255,' + (0.10 * (1 - info.night * 4)).toFixed(3) + ')');
        dg.addColorStop(1, 'rgba(120,190,255,0)');
        ctx.fillStyle = dg; ctx.fillRect(0, 0, W, H * 0.5);
      }
      ctx.restore();
    }

    // 화면 밖 미션/목표 화살표 (가장자리 표시)
    if (p) {
      for (const mk of G.markers) {
        if (mk.kind === 'enemy') continue;
        const mx = mk.follow ? mk.follow.x : mk.x, mz = mk.follow ? mk.follow.z : mk.z;
        const px = X(mx), py = Y(mz);
        if (px >= 30 && px <= W - 30 && py >= 30 && py <= H - 30) continue;
        const cx = W / 2, cy = H / 2;
        const ang = Math.atan2(py - cy, px - cx);
        const rx = Math.min(cx - 26, Math.abs(Math.cos(ang)) > 0.01 ? (cy - 26) / Math.abs(Math.sin(ang)) : 9999);
        const dist = Math.min(rx, Math.min(cx - 26, cy - 26) / Math.max(Math.abs(Math.sin(ang)), Math.abs(Math.cos(ang)) * 0.6));
        const ex = cx + Math.cos(ang) * Math.min(cx - 26, Math.abs(Math.cos(ang)) * 2000, 2000) * (Math.abs(Math.sin(ang)) > Math.abs(Math.cos(ang)) ? (cy - 30) / (Math.abs(Math.sin(ang)) * 2000) : 1);
        const ey = cy + Math.sin(ang) * (Math.abs(Math.sin(ang)) > Math.abs(Math.cos(ang)) ? (cy - 30) / Math.abs(Math.sin(ang)) : (cx - 30) / Math.abs(Math.cos(ang)));
        const ax = Math.max(28, Math.min(W - 28, ex)), ay = Math.max(40, Math.min(H - 28, ey));
        ctx.save();
        ctx.translate(ax, ay); ctx.rotate(ang);
        ctx.fillStyle = U.css(mk.color);
        ctx.beginPath(); ctx.moveTo(10, 0); ctx.lineTo(-6, -7); ctx.lineTo(-6, 7); ctx.closePath(); ctx.fill();
        ctx.restore();
      }
    }
  };

  // 월드 좌표 → 화면 좌표 (DOM 말풍선·이름표용, 탑다운)
  R2.project = function (x, y, z) {
    const sx = X(x), sy = Y(z);
    if (sx < -70 || sx > W + 70 || sy < -50 || sy > H + 50) return null;
    const up = Math.max(10, ppm * 1.5);
    return { x: sx, y: sy - up, depth: 0, on: sx > -30 && sx < W + 30 && sy > -30 && sy < H + 30 };
  };

  R2.unprojectGround = function (sx, sy) {
    if (!canvas) return null;
    const rect = canvas.getBoundingClientRect();
    return { x: viewL + (sx - rect.left) / ppm, z: viewT + (sy - rect.top) / ppm };
  };
})();
