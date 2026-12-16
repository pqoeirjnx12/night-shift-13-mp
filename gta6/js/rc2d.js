/* 바이스 6 : 레오니다 — Canvas 2D 탑다운 폴백 렌더러 (WebGL 차단 환경용) */
(function () {
  const VC6 = window.VC6;
  const U = VC6.U;
  const City = VC6.City;
  const VTYPES = VC6.VTYPE;
  const R2 = (VC6.Renderer2D = { kind: '2d' });
  let canvas = null, ctx = null, W = 0, H = 0, dpr = 1;
  let ppm = 7, camX = 0, camZ = 0, viewL = 0, viewT = 0;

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

  R2.render = function (dt) {
    const G = VC6.G;
    if (!ctx) return;
    R2.resize();
    const t = G.t;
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

    // ---------- 모래 / 지면 ----------
    ctx.fillStyle = U.css(pal.ground.map((v) => v / 255));
    ctx.fillRect(0, 0, Math.min(W, X(City.SAND_X0)), H);
    ctx.fillStyle = U.css(pal.sand.map((v) => v / 255));
    if (X(City.OCEAN_X) > 0 && X(96) < W) ctx.fillRect(Math.max(0, X(96)), 0, Math.min(W, X(City.OCEAN_X)) - Math.max(0, X(96)), H);
    // 물가 젖은 모래
    ctx.fillStyle = 'rgba(90,70,40,' + (0.25 + n * 0.1) + ')';
    ctx.fillRect(X(110), 0, Math.min(W - X(110), X(City.OCEAN_X) - X(110)), H);

    // ---------- 항구 콘크리트 / 피어 ----------
    const hb = City.HARBOR, P = City.PIER;
    if (vis(hb.x0, hb.z0, hb.x1, hb.z1)) {
      ctx.fillStyle = U.css(pal.harbor.map((v) => v / 255));
      ctx.fillRect(X(hb.x0), Y(hb.z0), (hb.x1 - hb.x0) * ppm, (hb.z1 - hb.z0) * ppm);
    }
    if (vis(P.x0, P.z0, P.x1, P.z1)) {
      ctx.fillStyle = n > 0.5 ? '#4a3524' : '#7a5a38';
      ctx.fillRect(X(P.x0), Y(P.z0), (P.x1 - P.x0) * ppm, (P.z1 - P.z0) * ppm);
      ctx.strokeStyle = 'rgba(0,0,0,0.28)'; ctx.lineWidth = 1;
      for (let x = P.x0 + 1.6; x < P.x1; x += 1.6) {
        if (x < viewL || x > viewR) continue;
        ctx.beginPath(); ctx.moveTo(X(x), Y(P.z0)); ctx.lineTo(X(x), Y(P.z1)); ctx.stroke();
      }
    }

    // ---------- 도로 ----------
    const RX = City.RX, RZ = City.RZ;
    ctx.fillStyle = U.css(pal.road.map((v) => v / 255));
    for (const rx of RX) {
      if (rx + 6 < viewL || rx - 6 > viewR) continue;
      ctx.fillRect(X(rx - 6), Math.max(0, Y(-132)), 12 * ppm, Math.min(H, Y(132)) - Math.max(0, Y(-132)));
    }
    for (const rz of RZ) {
      if (rz + 6 < viewT || rz - 6 > viewB) continue;
      ctx.fillRect(Math.max(0, X(-156)), Y(rz - 6), Math.min(W, X(96)) - Math.max(0, X(-156)), 12 * ppm);
    }
    // 중앙선 점선
    if (ppm > 5.2) {
      ctx.fillStyle = 'rgba(240,205,70,' + (0.55 + n * 0.3) + ')';
      for (const rx of RX) {
        if (rx < viewL - 1 || rx > viewR + 1) continue;
        for (let z = Math.floor(viewT / 6) * 6; z < viewB; z += 6) {
          if (RZ.some((rz) => Math.abs(z - rz) < 9)) continue;
          if (z < -126 || z > 126) continue;
          ctx.fillRect(X(rx - 0.14), Y(z), Math.max(1, 0.28 * ppm), 2.6 * ppm);
        }
      }
      for (const rz of RZ) {
        if (rz < viewT - 1 || rz > viewB + 1) continue;
        for (let x = Math.floor(viewL / 6) * 6; x < viewR; x += 6) {
          if (RX.some((rx) => Math.abs(x - rx) < 9)) continue;
          if (x < -152 || x > 92) continue;
          ctx.fillRect(X(x), Y(rz - 0.14), 2.6 * ppm, Math.max(1, 0.28 * ppm));
        }
      }
    }
    // 횡단보도
    if (ppm > 5.5) {
      ctx.fillStyle = 'rgba(225,225,235,' + (0.5 - n * 0.15) + ')';
      for (const it of City.intersections) {
        if (!vis(it.x - 10, it.z - 10, it.x + 10, it.z + 10)) continue;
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
        ctx.fillStyle = U.css(pal.walk.map((v) => v / 255));
        ctx.fillRect(X(o.x0), Y(o.z0), 28 * ppm, 28 * ppm);
        const isPark = i === 4 && j === 2;
        ctx.fillStyle = U.css((isPark ? pal.grass : pal.lot).map((v) => v / 255));
        ctx.fillRect(X(l.x0), Y(l.z0), 22 * ppm, 22 * ppm);
        if (isPark) {
          ctx.fillStyle = n > 0.5 ? '#5a5468' : '#b9a98e';
          const cx = (l.x0 + l.x1) / 2, cz = (l.z0 + l.z1) / 2;
          ctx.fillRect(X(l.x0), Y(cz - 1.3), 22 * ppm, 2.6 * ppm);
          ctx.fillRect(X(cx - 1.3), Y(l.z0), 2.6 * ppm, 22 * ppm);
        }
      }
    }

    // ---------- 건물 ----------
    for (const b of City.buildings) {
      if (!vis(b.x0, b.z0, b.x1, b.z1)) continue;
      const bx = X(b.x0), bz = Y(b.z0), bw = (b.x1 - b.x0) * ppm, bh = (b.z1 - b.z0) * ppm;
      const base = b.base;
      // 밤에는 살짝 어둡게
      const k = 1 - n * 0.35;
      ctx.fillStyle = 'rgb(' + Math.round(base[0] * 255 * k) + ',' + Math.round(base[1] * 255 * k) + ',' + Math.round(base[2] * 255 * k) + ')';
      ctx.fillRect(bx, bz, bw, bh);
      // 외벽 하이라이트
      ctx.fillStyle = 'rgba(255,255,255,' + (0.16 - n * 0.12) + ')';
      ctx.fillRect(bx, bz, bw, Math.max(1, ppm * 0.35));
      // 아르데코 네온 외곽선
      if (b.artDeco || b.kind === 'club' || b.kind === 'police' || b.kind === 'tower') {
        ctx.strokeStyle = U.css(b.accent);
        ctx.globalAlpha = 0.35 + 0.55 * n;
        ctx.lineWidth = Math.max(1.2, ppm * (b.kind === 'tower' ? 0.16 : 0.24));
        ctx.strokeRect(bx + 1, bz + 1, bw - 2, bh - 2);
        ctx.globalAlpha = 1;
      }
      // 옥상 디테일
      if (b.kind === 'tower') {
        ctx.fillStyle = 'rgba(255,255,255,0.08)';
        ctx.fillRect(bx + bw * 0.28, bz + bh * 0.28, bw * 0.44, bh * 0.44);
      }
      // 이름 텍스트 (호텔/클럽/경찰서/큰 타워)
      if (ppm >= 6.6 && (b.kind === 'hotel' || b.kind === 'club' || b.kind === 'police' || b.kind === 'tower') && bw > 46) {
        ctx.save();
        ctx.font = '700 ' + Math.min(11, Math.max(8, ppm * 1.05)) + 'px "Barlow Condensed", "Arial Narrow", sans-serif';
        ctx.textAlign = 'center'; ctx.textBaseline = 'middle';
        ctx.fillStyle = 'rgba(10,6,24,0.55)';
        const tw = ctx.measureText(b.name).width + 8;
        ctx.fillRect(bx + bw / 2 - tw / 2, bz + bh / 2 - 7, tw, 14);
        ctx.fillStyle = U.css(b.accent);
        ctx.fillText(b.name, bx + bw / 2, bz + bh / 2);
        ctx.restore();
      }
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

    // ---------- 야자수 ----------
    const allPalms = City.palms.concat(City.parkPalms || []);
    ctx.lineCap = 'round';
    for (const p of allPalms) {
      if (p.x < viewL - 3 || p.x > viewR + 3 || p.z < viewT - 3 || p.z > viewB + 3) continue;
      const px = X(p.x), py = Y(p.z);
      const rr = Math.max(2.2, ppm * 0.95);
      ctx.strokeStyle = n > 0.5 ? '#14402a' : '#1d7a38';
      ctx.lineWidth = Math.max(1.6, ppm * 0.42);
      for (let k = 0; k < 6; k++) {
        const a = (k / 6) * Math.PI * 2 + p.phase + Math.sin(t * 1.2 + p.phase) * 0.08;
        ctx.beginPath();
        ctx.moveTo(px, py);
        ctx.lineTo(px + Math.cos(a) * rr, py + Math.sin(a) * rr);
        ctx.stroke();
      }
      ctx.fillStyle = n > 0.5 ? '#3a2a1a' : '#6b4a2c';
      ctx.beginPath(); ctx.arc(px, py, Math.max(1.2, ppm * 0.3), 0, Math.PI * 2); ctx.fill();
    }

    // ---------- 차량 ----------
    const drawCar2D = (v, isP) => {
      const T = VTYPES[v.type];
      const x = X(v.x), y = Y(v.z);
      const hw = (T.w / 2) * ppm, hl = (T.l / 2) * ppm;
      if (x < -40 || y < -40 || x > W + 40 || y > H + 40) return;
      ctx.save();
      ctx.translate(x, y);
      ctx.rotate(v.h);
      // 그림자
      ctx.fillStyle = 'rgba(0,0,0,0.35)';
      roundRect(-hl + 2, -hw + 3, hl * 2, hw * 2, Math.min(hw, hl) * 0.4); ctx.fill();
      // 차체
      const col = v.dead ? [0.12, 0.1, 0.1] : v.color;
      const k = 1 - n * 0.22;
      ctx.fillStyle = 'rgb(' + Math.round(col[0] * 255 * k) + ',' + Math.round(col[1] * 255 * k) + ',' + Math.round(col[2] * 255 * k) + ')';
      roundRect(-hl, -hw, hl * 2, hw * 2, Math.min(hw, hl) * 0.38); ctx.fill();
      // 지붕/창
      ctx.fillStyle = 'rgba(10,16,28,0.82)';
      const cw = hl * 1.05, ch = hw * 1.5;
      roundRect(-hl * 0.28 - cw * 0.1, -ch / 2, cw, ch, Math.min(ch, cw) * 0.25); ctx.fill();
      // 헤드라이트
      if (!v.dead) {
        ctx.fillStyle = '#fff2b8';
        ctx.fillRect(hl - Math.max(1.5, ppm * 0.22), -hw * 0.82, Math.max(1.5, ppm * 0.3), hw * 0.36);
        ctx.fillRect(hl - Math.max(1.5, ppm * 0.22), hw * 0.46, Math.max(1.5, ppm * 0.3), hw * 0.36);
        ctx.fillStyle = '#ff3b3b';
        ctx.fillRect(-hl, -hw * 0.82, Math.max(1.2, ppm * 0.2), hw * 0.36);
        ctx.fillRect(-hl, hw * 0.46, Math.max(1.2, ppm * 0.2), hw * 0.36);
      }
      // 경찰 라이트바
      if (v.type === 'police' && !v.dead) {
        const ph = Math.floor(t * 7 + (v.id || 0)) % 2;
        ctx.fillStyle = ph ? '#ff2a2a' : '#2a6bff';
        ctx.fillRect(-hl * 0.1, -hw * 0.75, hl * 0.3, hw * 0.7);
        ctx.fillStyle = ph ? '#2a6bff' : '#ff2a2a';
        ctx.fillRect(-hl * 0.1, hw * 0.05, hl * 0.3, hw * 0.7);
      }
      ctx.restore();
      // 차량 위 표식 (미션 대상)
      if (v.missionId) {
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
      if (px < -20 || py < -20 || px > W + 20 || py > H + 20) return;
      const r = Math.max(2.2, radius * ppm);
      if (isPlayer) {
        ctx.fillStyle = 'rgba(120,240,255,0.28)';
        ctx.beginPath(); ctx.arc(px, py, r * 2.1, 0, Math.PI * 2); ctx.fill();
      }
      ctx.fillStyle = 'rgba(0,0,0,0.4)';
      ctx.beginPath(); ctx.arc(px + 1, py + 1.5, r, 0, Math.PI * 2); ctx.fill();
      const k = 1 - n * 0.18;
      ctx.fillStyle = 'rgb(' + Math.round(colArr[0] * 255 * k) + ',' + Math.round(colArr[1] * 255 * k) + ',' + Math.round(colArr[2] * 255 * k) + ')';
      ctx.beginPath(); ctx.arc(px, py, r, 0, Math.PI * 2); ctx.fill();
      if (isPlayer) { ctx.strokeStyle = '#ffffff'; ctx.lineWidth = 1.6; ctx.stroke(); }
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
    if (p && !p.inCar && !p.dead) drawBody2D(p.x, p.z, p.h, VC6.SHIRTS.SHIRT_PLAYER, 0.5, true);
    // 원격 플레이어
    for (const r of G.remote || []) {
      if (r.car) drawCar2D({ id: r.id * 7, type: r.car, color: r.carC, x: r.x, z: r.z, h: r.h, dead: false }, false);
      else drawBody2D(r.x, r.z, r.h, [0.35, 0.9, 1.0], 0.5, false);
      ctx.font = '600 10px Pretendard, Arial, sans-serif'; ctx.textAlign = 'center';
      ctx.fillStyle = '#7fe9ff';
      ctx.fillText(r.name, X(r.x), Y(r.z) - 10);
    }

    // ---------- 야간 틴트 ----------
    if (n > 0.02) {
      ctx.fillStyle = 'rgba(14,8,48,' + (0.42 * n) + ')';
      ctx.fillRect(0, 0, W, H);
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
    // 차량 헤드라이트 / 경찰 사이렌
    for (const v of G.vehicles) {
      if (v.dead) continue;
      const T = VTYPES[v.type];
      const fx = Math.cos(v.h), fz = Math.sin(v.h);
      const hx = v.x + fx * (T.l / 2 + 1.8), hz = v.z + fz * (T.l / 2 + 1.8);
      if (hx > viewL - 6 && hx < viewR + 6 && hz > viewT - 6 && hz < viewB + 6) {
        glowDot(hx, hz, 2.6, [255, 235, 170], 0.3 + 0.25 * n);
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
      } else {
        glowDot(f.x, f.z, f.size * (f.kind === 'smoke' ? 1.6 : 1.1) * (0.5 + (1 - lifeK) * 0.6), f.kind === 'smoke' ? [90, 84, 90] : f.color, Math.min(1, lifeK * (f.kind === 'smoke' ? 0.45 : 1)));
      }
    }
    // 트레이서
    ctx.lineCap = 'round';
    for (const tr of G.tracers) {
      const a = tr.life / tr.max;
      ctx.strokeStyle = U.rgba(tr.color, Math.min(1, a * 1.3));
      ctx.lineWidth = 2;
      ctx.beginPath(); ctx.moveTo(X(tr.x0), Y(tr.z0)); ctx.lineTo(X(tr.x1), Y(tr.z1)); ctx.stroke();
    }
    // 분수대 빛
    if (City.fountain) glowDot(City.fountain.x, City.fountain.z, 4, [90, 200, 255], 0.25 + 0.25 * n);
    ctx.restore();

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

  R2.unprojectGround = function (sx, sy) {
    if (!canvas) return null;
    const rect = canvas.getBoundingClientRect();
    return { x: viewL + (sx - rect.left) / ppm, z: viewT + (sy - rect.top) / ppm };
  };
})();
