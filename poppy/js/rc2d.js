/* 플레이타임 : 블루 핸드 — 2D 탑다운 폴백 렌더러 (피클 앱용) */
(function () {
  const PT = (window.PT = window.PT || {});
  const U = PT.U, Art = PT.Art;
  const R = (PT.RC2D = {});
  R.name = '2d';
  R.is2d = true;
  R.ready = false;

  let canvas, ctx, W, dpr = 1;
  let cam = { x: 48, z: 69 };
  let zoom = 20;
  let time = 0;
  let bright = 1;
  let patterns = {};
  let grainCanvas = null;
  const dust = [];

  R.init = function (cv) {
    canvas = cv;
    ctx = canvas.getContext('2d');
    R.ready = true;
    for (let i = 0; i < 90; i++) dust.push({ x: Math.random(), y: Math.random(), vx: (Math.random() - 0.5) * 0.01, vy: (Math.random() - 0.5) * 0.01, r: 0.4 + Math.random() * 1.4, a: 0.06 + Math.random() * 0.2 });
    grainCanvas = makeGrain();
    return true;
  };

  function makeGrain() {
    const c = U.makeCanvas(128, 128), g = c.getContext('2d');
    const img = g.createImageData(128, 128);
    for (let i = 0; i < img.data.length; i += 4) {
      const v = 120 + Math.random() * 60;
      img.data[i] = v; img.data[i + 1] = v; img.data[i + 2] = v; img.data[i + 3] = Math.random() * 30;
    }
    g.putImageData(img, 0, 0);
    return c;
  }

  R.build = function (w) {
    W = w;
    patterns = {};
    // 미리 패턴 생성
    W.rooms.forEach((r) => {
      if (!patterns[r.mat]) patterns[r.mat] = mkPattern(Art.floorKey(r.mat), 150);
      if (!patterns['wall_' + r.mat]) patterns['wall_' + r.mat] = mkPattern(Art.wallKey(r.mat), 130);
    });
    ['corridor', 'vent', 'convey', 'poppy', 'catwalk'].forEach((m) => {
      if (!patterns[m]) patterns[m] = mkPattern(Art.floorKey(m), 150);
      if (!patterns['wall_' + m]) patterns['wall_' + m] = mkPattern(Art.wallKey(m), 130);
    });
  };

  function mkPattern(key, scale) {
    const c = Art.get(key);
    if (!c) return null;
    const g = ctx.createPattern(c, 'repeat');
    if (!g) return null;
    g.__scale = scale;
    return g;
  }

  R.resize = function () {
    if (!canvas) return;
    dpr = Math.min(window.devicePixelRatio || 1, 2);
    const w = window.innerWidth, h = window.innerHeight;
    canvas.width = Math.floor(w * dpr);
    canvas.height = Math.floor(h * dpr);
    canvas.style.width = w + 'px';
    canvas.style.height = h + 'px';
    R.setZoomFor(w, h);
  };
  R.debug = function () { return { zoom: zoom, sc: patterns.reception && patterns.reception.__scale, pats: Object.keys(patterns).length }; };
  R.setZoomFor = function (w, h) {
    const base = Math.min(w, h);
    zoom = U.clamp(base / 17, 18, 36);
  };
  R.setBrightness = function (b) { bright = b; };
  R.setQuality = function () {};
  R.getQuality = () => '2d';

  R.update = function (G, dt) {
    if (!R.ready) return;
    time += dt;
    const p = G.player;
    // 카메라 부드럽게
    cam.x = U.damp(cam.x, p.x, 8, dt);
    cam.z = U.damp(cam.z, p.z, 8, dt);
    draw(G, dt);
  };

  function w2s(x, z) {
    const w = canvas.width / dpr, h = canvas.height / dpr;
    return { x: w / 2 + (x - cam.x) * zoom, y: h / 2 + (z - cam.z) * zoom };
  }

  function draw(G, dt) {
    const w = canvas.width / dpr, h = canvas.height / dpr;
    ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
    ctx.clearRect(0, 0, w, h);
    const p = G.player;
    // 배경
    ctx.fillStyle = '#05070a';
    ctx.fillRect(0, 0, w, h);

    ctx.save();
    ctx.translate(w / 2, h / 2);
    ctx.scale(zoom, zoom);
    ctx.translate(-cam.x, -cam.z);

    const viewR = Math.hypot(w, h) / zoom / 2 + 3;
    const x0 = Math.max(0, Math.floor(cam.x - viewR)), x1 = Math.min(W.W - 1, Math.ceil(cam.x + viewR));
    const z0 = Math.max(0, Math.floor(cam.z - viewR)), z1 = Math.min(W.H - 1, Math.ceil(cam.z + viewR));

    // 바닥
    for (let z = z0; z <= z1; z++) for (let x = x0; x <= x1; x++) {
      if (W.grid[z * W.W + x] === 1) continue;
      const mat = W.matAt(x + 0.5, z + 0.5);
      const pat = patterns[mat];
      ctx.fillStyle = colourFor(mat);
      ctx.fillRect(x, z, 1.02, 1.02);
      if (pat) {
        ctx.save();
        ctx.globalAlpha = 0.78;
        const s = pat.__scale || 150;
        const m = new DOMMatrix();
        m.a = 1 / s; m.d = 1 / s;
        m.e = x; m.f = z;
        pat.setTransform(m);
        ctx.fillStyle = pat;
        ctx.fillRect(x, z, 1.02, 1.02);
        ctx.restore();
      }
    }

    // 벽 그림자(AO)
    ctx.save();
    for (let z = z0; z <= z1; z++) for (let x = x0; x <= x1; x++) {
      if (W.grid[z * W.W + x] === 1) continue;
      const g = ctx.createRadialGradient(x + 0.5, z + 0.5, 0.1, x + 0.5, z + 0.5, 1.1);
      g.addColorStop(0, 'rgba(0,0,0,0)');
      g.addColorStop(1, 'rgba(0,0,0,0.22)');
      ctx.fillStyle = g;
      ctx.fillRect(x, z, 1, 1);
    }
    ctx.restore();

    // 벽
    for (let z = z0; z <= z1; z++) for (let x = x0; x <= x1; x++) {
      if (W.grid[z * W.W + x] !== 1) continue;
      // 주변에 바닥이 있는 벽만 그린다
      let edge = false;
      for (let k = 0; k < 4; k++) {
        const nx = x + [1, -1, 0, 0][k], nz = z + [0, 0, 1, -1][k];
        if (nx < 0 || nz < 0 || nx >= W.W || nz >= W.H) continue;
        if (W.grid[nz * W.W + nx] === 0) { edge = true; break; }
      }
      if (!edge) continue;
      const mat = W.wallMat[z * W.W + x] || 'corridor';
      ctx.fillStyle = wallColour(mat);
      ctx.fillRect(x, z, 1.02, 1.02);
      const pat = patterns['wall_' + mat];
      if (pat) {
        ctx.save();
        ctx.globalAlpha = 0.7;
        const s = pat.__scale || 130;
        const m = new DOMMatrix();
        m.a = 1 / s; m.d = 1 / s; m.e = x; m.f = z;
        pat.setTransform(m);
        ctx.fillStyle = pat;
        ctx.fillRect(x, z, 1.02, 1.02);
        ctx.restore();
      }
      // 벽 상단 하이라이트 + 바닥 그림자
      ctx.fillStyle = 'rgba(255,240,210,0.10)';
      ctx.fillRect(x, z, 1.02, 0.18);
      ctx.fillStyle = 'rgba(0,0,0,0.18)';
      ctx.fillRect(x, z + 0.86, 1.02, 0.16);
    }

    // 방 앰비언트 틴트
    const roomNow = W.roomAt(p.x, p.z);
    if (roomNow && roomNow.tint) {
      const t3 = roomNow.tint;
      ctx.save();
      ctx.globalCompositeOperation = 'lighter';
      ctx.fillStyle = 'rgba(' + Math.round(t3[0] * 34) + ',' + Math.round(t3[1] * 28) + ',' + Math.round(t3[2] * 22) + ',0.22)';
      ctx.fillRect(x0, z0, (x1 - x0) + 1, (z1 - z0) + 1);
      ctx.restore();
    }

    // 프로프
    W.props.forEach((pr) => {
      if (pr.x < cam.x - viewR - 4 || pr.x > cam.x + viewR + 4) return;
      if (pr.z < cam.z - viewR - 4 || pr.z > cam.z + viewR + 4) return;
      drawProp(pr, G);
    });

    // 문
    W.doors.forEach((d) => {
      const t = d.openT == null ? (d.open ? 1 : 0) : d.openT;
      if (t > 0.94) return;
      ctx.save();
      ctx.globalAlpha = 1 - t * 0.85;
      d.cells.forEach((c) => {
        ctx.fillStyle = d.color || '#8a949c';
        ctx.fillRect(c[0], c[1], 1, 1);
        ctx.fillStyle = 'rgba(0,0,0,0.25)';
        ctx.fillRect(c[0], c[1] + 0.8, 1, 0.2);
      });
      ctx.restore();
    });

    // 노드 표시
    W.nodes.forEach((n) => {
      if (n.hidden) return;
      const d = U.dist2(p.x, p.z, n.x, n.z);
      if (d > 14) return;
      const cs = w2s(n.x, n.z);
      // 아이템 글로우
      let col = null;
      if (n.kind === 'tape') col = { green: '#6cf0a0', blue: '#6aa8ff', yellow: '#f0d060', pink: '#ff8fc0', gray: '#c8c8d0' }[n.color];
      if (n.kind === 'fuse') col = '#6cf0ff';
      if (n.kind === 'key') col = '#f0d060';
      if (n.kind === 'grabpack') col = n.hand === 'red' ? '#ff6a78' : '#6aa8ff';
      if (col) {
        const pulse = 0.55 + Math.sin(time * 3 + n.x) * 0.25;
        const g = ctx.createRadialGradient(n.x, n.z, 0.05, n.x, n.z, 1.4);
        g.addColorStop(0, col);
        g.addColorStop(1, 'rgba(0,0,0,0)');
        ctx.save();
        ctx.globalAlpha = pulse * 0.45;
        ctx.fillStyle = g;
        ctx.beginPath(); ctx.arc(n.x, n.z, 1.4, 0, 6.2832); ctx.fill();
        ctx.restore();
        ctx.save();
        ctx.globalAlpha = 0.9;
        ctx.translate(n.x, n.z);
        ctx.rotate(time * 0.8);
        ctx.fillStyle = col;
        ctx.fillRect(-0.1, -0.1, 0.2, 0.2);
        ctx.restore();
      }
      if (n.kind === 'sensor' || n.kind === 'socket' || n.kind === 'panel' || n.kind === 'keypad' || n.kind === 'keylock' || n.kind === 'lever' || n.kind === 'console' || n.kind === 'scanner' || n.kind === 'crate' || n.kind === 'case' || n.kind === 'plank') {
        const glow = (n.kind === 'socket') ? '#5aff9a' : (n.hand === 'both' ? '#ffd060' : n.hand === 'R' ? '#ff6a78' : '#6aa8ff');
        ctx.save();
        ctx.globalAlpha = 0.5 + Math.sin(time * 2.4 + n.z) * 0.2;
        ctx.strokeStyle = glow;
        ctx.lineWidth = 0.06;
        ctx.beginPath(); ctx.arc(n.x, n.z, 0.42, 0, 6.2832); ctx.stroke();
        ctx.restore();
      }
    });

    // 손 케이블
    ['L', 'R'].forEach((side) => {
      const st = G.hands[side];
      if (st.state === 'fly' || st.state === 'attached' || st.state === 'pull') {
        const ax = p.x, az = p.z;
        const col = side === 'L' ? 'rgba(90,150,255,' : 'rgba(255,90,110,';
        ctx.save();
        ctx.lineWidth = 0.055;
        ctx.strokeStyle = col + '0.85)';
        const mx = (ax + st.wx) / 2, mz = (az + st.wz) / 2;
        const dx = st.wx - ax, dz = st.wz - az;
        const len = Math.hypot(dx, dz);
        const nx = -dz / (len || 1), nz = dx / (len || 1);
        const bend = Math.min(0.7, len * 0.08);
        ctx.beginPath();
        ctx.moveTo(ax, az);
        ctx.quadraticCurveTo(mx + nx * bend, mz + nz * bend, st.wx, st.wz);
        ctx.stroke();
        // 손
        ctx.translate(st.wx, st.wz);
        ctx.rotate(Math.atan2(-dz, -dx));
        ctx.fillStyle = side === 'L' ? '#3b7fe8' : '#e0424e';
        U.roundRect(ctx, -0.05, -0.16, 0.2, 0.32, 0.06); ctx.fill();
        ctx.fillStyle = 'rgba(255,255,255,0.35)';
        ctx.fillRect(0.04, -0.1, 0.05, 0.2);
        ctx.restore();
      }
    });

    // 동료
    (G.allies || []).forEach((a) => {
      if (a.state === 'down') {
        ctx.save();
        ctx.translate(a.x, a.z);
        ctx.rotate(1.4);
        ctx.fillStyle = 'rgba(120,40,50,0.9)';
        U.roundRect(ctx, -0.18, -0.4, 0.36, 0.8, 0.14); ctx.fill();
        ctx.restore();
        return;
      }
      drawPerson(a.x, a.z, a.yaw, a.color || '#6a7a9a', a.speed || 0);
    });

    // 허기
    if (G.huggy && G.huggy.active) drawHuggy2D(G.huggy);

    // 플레이어
    drawPlayer(G, p);

    ctx.restore();

    drawLighting(G, w, h, dt);
    drawHUDMarkers(G, w, h);
  }

  function colourFor(mat) {
    return ({
      reception: '#8a8274', gift: '#7a5a50', security: '#587274', lobby: '#8f8a7a', power: '#7a6b52',
      corridor: '#70777a', storage: '#747b74', convey: '#6f757c', maf: '#8f9a76', vent: '#6a7073',
      catwalk: '#5c6366', poppy: '#6a5a60', poppyroom: '#7a5c5c',
    })[mat] || '#4a4d50';
  }
  function wallColour(mat) {
    return ({
      reception: '#d8cba8', gift: '#e0c898', security: '#7fa2a8', lobby: '#d8cca8', power: '#a8946e',
      corridor: '#8a9194', storage: '#8f9790', convey: '#939aa0', maf: '#bcc99a', vent: '#868d92',
      catwalk: '#767d81', poppy: '#96684c', poppyroom: '#c9a0a4',
    })[mat] || '#6a7074';
  }

  function drawProp(p, G) {
    ctx.save();
    const t = p.t;
    const rot = p.rot || 0;
    if (t === 'poster' || t === 'sign' || t === 'signNBM' || t === 'doorSign') {
      // 2D에서도 벽 포스터를 작은 색면으로 보여 준다 (밋밋한 벽 방지)
      if (t === 'poster') {
        const cols = { huggy: '#2f6fd0', poppy: '#8d1a22', boogie: '#2f9a5a', candycat: '#e560a6', kissy: '#f08fc0', playtime: '#1d4f92', makefriend: '#2f9a5a', grabpack: '#7ff0c8', safety: '#e8c526', map: '#0f2a2c', missing: '#e0d6bc' };
        ctx.save();
        ctx.globalAlpha = 0.9;
        ctx.fillStyle = cols[p.kind] || '#c8b898';
        const w = (p.w || 1.5) * 0.5, h = 0.26;
        ctx.fillRect(p.x - w / 2, p.z - h / 2, w, h);
        ctx.strokeStyle = 'rgba(255,255,255,0.35)'; ctx.lineWidth = 0.03;
        ctx.strokeRect(p.x - w / 2, p.z - h / 2, w, h);
        ctx.restore();
      }
      ctx.restore(); return;
    }
    if (t === 'postersRow') {
      const kinds = p.kinds || [];
      const cols = { huggy: '#2f6fd0', poppy: '#8d1a22', boogie: '#2f9a5a', candycat: '#e560a6', kissy: '#f08fc0', catbee: '#e8c33a', playtime: '#1d4f92', makefriend: '#2f9a5a' };
      ctx.save();
      ctx.globalAlpha = 0.9;
      kinds.forEach((k, i) => {
        const x = p.x + (i - (kinds.length - 1) / 2) * (p.gap || 1.8);
        ctx.fillStyle = cols[k] || '#c8b898';
        ctx.fillRect(x - 0.32, p.z - 0.13, 0.64, 0.26);
      });
      ctx.restore();
      ctx.restore(); return;
    }
    if (t === 'archPanel' || t === 'graffiti') {
      ctx.save();
      ctx.globalAlpha = t === 'graffiti' ? 0.7 : 0.85;
      ctx.fillStyle = t === 'graffiti' ? '#e8e0cc' : (p.col || '#c8342f');
      ctx.fillRect(p.x - 0.5, p.z - 0.07, 1.0, 0.14);
      ctx.restore();
      ctx.restore(); return;
    }
    if (t === 'blockLetter') {
      const s2 = (p.s || 1.1) * 0.6;
      ctx.fillStyle = ['#e8c33a', '#2f6fd0', '#c8342f', '#2fa85a'][(p.letter || 'G').charCodeAt(0) % 4];
      U.roundRect(ctx, p.x - s2, p.z - s2, s2 * 2, s2 * 2, 0.1); ctx.fill();
      ctx.restore(); return;
    }
    if (t === 'huggyBox') {
      ctx.fillStyle = '#c8a878';
      U.roundRect(ctx, p.x - 0.5, p.z - 0.4, 1.0, 0.8, 0.08); ctx.fill();
      ctx.fillStyle = '#2f6fd0';
      ctx.beginPath(); ctx.arc(p.x, p.z, 0.2, 0, 6.2832); ctx.fill();
      ctx.restore(); return;
    }
    if (t === 'statue' || t === 'statuePlinth') {
      if (t === 'statuePlinth') {
        ctx.fillStyle = '#e8e2d4';
        U.roundRect(ctx, p.x - 3.2, p.z - 2.3, 6.4, 4.6, 0.3); ctx.fill();
        ctx.strokeStyle = 'rgba(120,100,60,0.6)'; ctx.lineWidth = 0.1; ctx.stroke();
      } else if (!G.statueGone) {
        // 거대 동상 (위에서 본 형태 · 코발트 블루 털, 빨간 입술, 노란 손발)
        ctx.save();
        ctx.translate(p.x, p.z);
        // 그림자
        const sg = ctx.createRadialGradient(0, 0.4, 0.5, 0, 0.4, 5.5);
        sg.addColorStop(0, 'rgba(0,0,0,0.55)'); sg.addColorStop(1, 'rgba(0,0,0,0)');
        ctx.fillStyle = sg; ctx.beginPath(); ctx.arc(0, 0.4, 5.5, 0, 6.2832); ctx.fill();
        // 팔
        ctx.strokeStyle = '#1e5ec4'; ctx.lineWidth = 0.9; ctx.lineCap = 'round';
        ctx.beginPath(); ctx.moveTo(-1.2, 0.2); ctx.lineTo(-3.4, -2.2); ctx.stroke();
        ctx.beginPath(); ctx.moveTo(1.2, 0.2); ctx.lineTo(3.0, 1.6); ctx.stroke();
        // 노란 손
        ctx.fillStyle = '#f0c020';
        ctx.beginPath(); ctx.arc(-3.4, -2.2, 0.42, 0, 6.2832); ctx.fill();
        ctx.beginPath(); ctx.arc(3.0, 1.6, 0.42, 0, 6.2832); ctx.fill();
        // 몸통
        ctx.fillStyle = '#2a72de';
        ctx.beginPath(); ctx.ellipse(0, 0, 1.5, 1.1, 0, 0, 6.2832); ctx.fill();
        // 머리
        ctx.fillStyle = '#5aa0ff';
        ctx.beginPath(); ctx.arc(0, -0.2, 0.95, 0, 6.2832); ctx.fill();
        // 빨간 입술
        ctx.strokeStyle = '#c81420'; ctx.lineWidth = 0.16;
        ctx.beginPath(); ctx.ellipse(0, -0.45, 0.55, 0.28, 0, 0.2, Math.PI - 0.2); ctx.stroke();
        // 눈
        ctx.fillStyle = '#0a0a12';
        ctx.beginPath(); ctx.arc(-0.34, -0.75, 0.12, 0, 6.2832); ctx.fill();
        ctx.beginPath(); ctx.arc(0.34, -0.75, 0.12, 0, 6.2832); ctx.fill();
        // 열쇠
        ctx.fillStyle = '#e8c33a';
        ctx.save(); ctx.translate(3.0, 1.6); ctx.rotate(0.4);
        ctx.fillRect(-0.12, -0.5, 0.24, 0.9);
        ctx.beginPath(); ctx.arc(0, -0.5, 0.24, 0, 6.2832); ctx.fill();
        ctx.restore();
        ctx.restore();
      }
      ctx.restore(); return;
    }
    if (t === 'mafMachine') {
      ctx.fillStyle = '#6a6458';
      U.roundRect(ctx, p.x - 4, p.z - 2.1, 8, 4.2, 0.4); ctx.fill();
      ctx.fillStyle = '#3a5a48';
      U.roundRect(ctx, p.x - 3.2, p.z - 1.4, 6.4, 2.8, 0.3); ctx.fill();
      ctx.fillStyle = 'rgba(140,240,200,0.25)';
      U.roundRect(ctx, p.x - 1.2, p.z - 0.6, 2.4, 1.2, 0.2); ctx.fill();
      ctx.restore(); return;
    }
    if (t === 'glassCase') {
      ctx.fillStyle = '#4a3a2a';
      U.roundRect(ctx, p.x - 1.1, p.z - 0.9, 2.2, 1.8, 0.2); ctx.fill();
      ctx.fillStyle = G.caseOpen ? 'rgba(180,220,255,0.10)' : 'rgba(180,220,255,0.24)';
      U.roundRect(ctx, p.x - 1.0, p.z - 0.8, 2.0, 1.6, 0.15); ctx.fill();
      ctx.strokeStyle = '#c8a858'; ctx.lineWidth = 0.06;
      U.roundRect(ctx, p.x - 1.0, p.z - 0.8, 2.0, 1.6, 0.15); ctx.stroke();
      ctx.restore(); return;
    }
    if (t === 'poppyDoll') {
      ctx.save();
      ctx.translate(p.x, p.z);
      const glow = ctx.createRadialGradient(0, 0, 0.1, 0, 0, 1.6);
      glow.addColorStop(0, 'rgba(255,140,170,0.30)'); glow.addColorStop(1, 'rgba(255,120,150,0)');
      ctx.fillStyle = glow; ctx.beginPath(); ctx.arc(0, 0, 1.6, 0, 6.2832); ctx.fill();
      Art.drawPoppyDoll(ctx, 0, -0.15, 0.5, !!G.poppyAwake, true);
      ctx.restore();
      ctx.restore(); return;
    }
    if (t === 'conveyorBelt' || t === 'mafBelt') {
      const w = p.w || 10, d = p.d || 1.8;
      ctx.fillStyle = '#22262a';
      ctx.fillRect(p.x - w / 2, p.z - d / 2, w, d);
      ctx.strokeStyle = 'rgba(160,170,180,0.35)';
      ctx.lineWidth = 0.06;
      for (let i = 0; i < w; i += 0.6) {
        const off = (time * 0.9) % 0.6;
        ctx.beginPath();
        ctx.moveTo(p.x - w / 2 + i + off, p.z - d / 2);
        ctx.lineTo(p.x - w / 2 + i + off, p.z + d / 2);
        ctx.stroke();
      }
      ctx.strokeStyle = 'rgba(120,130,140,0.5)';
      ctx.strokeRect(p.x - w / 2, p.z - d / 2, w, d);
      ctx.restore(); return;
    }
    if (t === 'catwalk' || t === 'catwalkMaf' || t === 'catwalkMafSide') {
      const w = p.w || 10, d = p.d || 4;
      const y = p.y || 0;
      ctx.save();
      ctx.globalAlpha = y > 1 ? 0.32 : 1;
      ctx.fillStyle = y > 1 ? '#4a5054' : '#3a4044';
      ctx.fillRect(p.x - w / 2, p.z - d / 2, w, d);
      ctx.strokeStyle = 'rgba(150,160,170,0.25)'; ctx.lineWidth = 0.04;
      for (let i = -w / 2; i < w / 2; i += 1) {
        ctx.beginPath(); ctx.moveTo(p.x + i, p.z - d / 2); ctx.lineTo(p.x + i, p.z + d / 2); ctx.stroke();
      }
      ctx.restore();
      ctx.restore(); return;
    }
    if (t === 'railMaf' || t === 'railing') {
      const w = p.w || 10;
      ctx.strokeStyle = 'rgba(180,190,200,0.55)'; ctx.lineWidth = 0.07;
      ctx.beginPath(); ctx.moveTo(p.x - w / 2, p.z); ctx.lineTo(p.x + w / 2, p.z); ctx.stroke();
      ctx.restore(); return;
    }
    if (t === 'crateAbove') {
      if (G.crateState === 'idle') {
        ctx.save();
        ctx.globalAlpha = 0.9;
        ctx.fillStyle = '#e0b83c';
        U.roundRect(ctx, p.x - 0.9, p.z - 0.8, 1.8, 1.6, 0.12); ctx.fill();
        ctx.fillStyle = 'rgba(59,127,232,0.9)';
        ctx.fillRect(p.x - 0.55, p.z - 0.25, 0.3, 0.5);
        ctx.fillRect(p.x + 0.25, p.z - 0.25, 0.3, 0.5);
        ctx.restore();
      }
      ctx.restore(); return;
    }
    if (t === 'carpetRunner') {
      ctx.save();
      ctx.globalAlpha = 0.9;
      ctx.fillStyle = '#5a1218';
      ctx.fillRect(p.x - (p.w || 4) / 2, p.z - (p.d || 16) / 2, (p.w || 4), (p.d || 16));
      ctx.strokeStyle = 'rgba(200,168,88,0.6)';
      ctx.lineWidth = 0.08;
      ctx.strokeRect(p.x - (p.w || 4) / 2 + 0.06, p.z - (p.d || 16) / 2 + 0.06, (p.w || 4) - 0.12, (p.d || 16) - 0.12);
      ctx.restore();
      ctx.restore(); return;
    }
    if (t === 'stanchion') {
      ctx.save();
      ctx.fillStyle = '#c8a858';
      ctx.beginPath(); ctx.arc(p.x, p.z, 0.14, 0, 6.2832); ctx.fill();
      if (p.rope) {
        ctx.strokeStyle = 'rgba(150,30,40,0.8)'; ctx.lineWidth = 0.05;
        ctx.beginPath();
        ctx.moveTo(p.x, p.z);
        ctx.quadraticCurveTo(p.x, p.z + p.rope / 2, p.x, p.z + p.rope);
        ctx.stroke();
      }
      ctx.restore(); ctx.restore(); return;
    }
    if (t === 'ceilingBeam') { ctx.restore(); return; }
    if (t === 'flowerMural') {
      ctx.save();
      ctx.globalAlpha = 0.75;
      ctx.translate(p.x, p.z);
      for (let i = 0; i < 3; i++) Art.poppyFlower(ctx, (i - 1) * 0.9, 0, 0.55, ['#c8302f', '#6d0f17'], ['#2a0a0c', '#120405'], i * 0.4);
      ctx.restore();
      ctx.restore(); return;
    }
    if (t === 'pillow') {
      ctx.fillStyle = ['#d88aa0', '#a0b8d8', '#e0c890', '#b090c0'][Math.floor(p.x * 7) % 4];
      ctx.beginPath(); ctx.ellipse(p.x, p.z, 0.5, 0.4, 0.3, 0, 6.2832); ctx.fill();
      ctx.restore(); return;
    }
    if (t === 'toyHeap') {
      const r = p.r || 1.2;
      for (let i = 0; i < 6; i++) {
        const a = (i / 6) * 6.2832 + p.x;
        ctx.fillStyle = ['#d94a4a', '#4a7ad9', '#d9c14a', '#53b06a', '#b35ad9'][i % 5];
        ctx.globalAlpha = 0.8;
        ctx.beginPath(); ctx.arc(p.x + Math.cos(a) * r * 0.5, p.z + Math.sin(a) * r * 0.5, 0.22, 0, 6.2832); ctx.fill();
      }
      ctx.globalAlpha = 1;
      ctx.restore(); return;
    }
    if (t === 'trainTrack') {
      ctx.save();
      ctx.strokeStyle = 'rgba(150,160,170,0.25)';
      ctx.lineWidth = 0.06;
      ctx.beginPath(); ctx.ellipse(p.x, p.z, p.rx || 5, p.rz || 3, 0, 0, 6.2832); ctx.stroke();
      // 기차 4량
      const cols = ['#2fa85a', '#e560a6', '#e8c945', '#d1333f'];
      for (let i = 0; i < 4; i++) {
        const a = time * 0.35 + i * 0.1;
        ctx.fillStyle = cols[i];
        ctx.globalAlpha = 0.85;
        ctx.fillRect(p.x + Math.cos(a) * (p.rx || 5) - 0.3, p.z + Math.sin(a) * (p.rz || 3) - 0.2, 0.6, 0.4);
      }
      ctx.globalAlpha = 1;
      ctx.restore(); ctx.restore(); return;
    }
    if (t === 'hangingToy') {
      ctx.save();
      ctx.globalAlpha = 0.6;
      ctx.fillStyle = '#8a6a4a';
      ctx.beginPath(); ctx.arc(p.x, p.z, 0.18, 0, 6.2832); ctx.fill();
      ctx.restore(); ctx.restore(); return;
    }
    if (t === 'pipesWall' || t === 'pipesCeil' || t === 'cableTray') {
      ctx.restore(); return;
    }
    if (t === 'hangingLamp') {
      const l = p.col || [1, 0.9, 0.7];
      ctx.save();
      const g = ctx.createRadialGradient(p.x, p.z, 0.1, p.x, p.z, 3.2);
      g.addColorStop(0, 'rgba(' + Math.round(l[0] * 255) + ',' + Math.round(l[1] * 255) + ',' + Math.round(l[2] * 255) + ',0.12)');
      g.addColorStop(1, 'rgba(0,0,0,0)');
      ctx.fillStyle = g;
      ctx.beginPath(); ctx.arc(p.x, p.z, 3.2, 0, 6.2832); ctx.fill();
      ctx.restore(); ctx.restore(); return;
    }
    if (t === 'poleStand') {
      ctx.fillStyle = G.poles && G.poles[p.x.toFixed(1)] ? '#7ad8ff' : '#5a6068';
      ctx.beginPath(); ctx.arc(p.x, p.z, 0.26, 0, 6.2832); ctx.fill();
      ctx.strokeStyle = 'rgba(200,210,220,0.5)'; ctx.lineWidth = 0.05; ctx.stroke();
      ctx.restore(); return;
    }
    if (t === 'generator') {
      ctx.fillStyle = '#5a5a52';
      U.roundRect(ctx, p.x - 1.2, p.z - 0.9, 2.4, 1.8, 0.2); ctx.fill();
      ctx.restore(); return;
    }
    if (t === 'panel' || t === 'socketPlate' || t === 'sensorPanel' || t === 'breakerPanel' || t === 'console') {
      const glow = t === 'socketPlate' ? 'rgba(90,255,150,0.6)' : 'rgba(90,160,255,0.6)';
      ctx.fillStyle = '#2a2f34';
      U.roundRect(ctx, p.x - 0.55, p.z - 0.4, 1.1, 0.8, 0.1); ctx.fill();
      ctx.fillStyle = glow;
      ctx.fillRect(p.x - 0.35, p.z - 0.18, 0.7, 0.34);
      ctx.restore(); return;
    }
    if (t === 'locker' || t === 'shelfWall' || t === 'shelfSmall' || t === 'toyShelf' || t === 'vcrStand' || t === 'vcrOld') {
      const w = t === 'locker' ? 0.9 : (p.w || 2.4), d = t === 'locker' ? 0.9 : 1.0;
      ctx.fillStyle = '#4a4a44';
      U.roundRect(ctx, p.x - w / 2, p.z - d / 2, w, d, 0.08); ctx.fill();
      ctx.strokeStyle = 'rgba(0,0,0,0.35)'; ctx.lineWidth = 0.05; ctx.stroke();
      ctx.restore(); return;
    }
    if (t === 'crateStack' || t === 'palletStack' || t === 'barrel' || t === 'mug' || t === 'chair' || t === 'trash' || t === 'plant' || t === 'bench' || t === 'desk' || t === 'deskBack' || t === 'secDesk' || t === 'giftCounter' || t === 'counterLong' || t === 'displayStand' || t === 'monitorBank' || t === 'monitorWall' || t === 'turnstile' || t === 'mafTank' || t === 'leverBank' || t === 'scannerGate' || t === 'crane' || t === 'dollhouse' || t === 'candle' || t === 'pinkLight' || t === 'stairsUp' || t === 'stairsDown' || t === 'dollhouse' || t === 'woodWallPanel' || t === 'priceSign' || t === 'bannerHang' || t === 'yvfShelf' || t === 'beltRamp' || t === 'cableSpool' || t === 'railingGap' || t === 'ventGrate' || t === 'ventGrateFloor' || t === 'ventFan' || t === 'doorFrame' || t === 'muralWall') {
      const s = W.propSolid(p);
      const w = s ? s[0] * 2 : 1.4, d = s ? s[1] * 2 : 1.0;
      const cmap = { desk: '#5a4632', deskBack: '#5a4632', secDesk: '#4a4a52', giftCounter: '#3a4a5a', counterLong: '#5a4632', crateStack: '#8a6539', palletStack: '#7a6548', barrel: '#7a5a3a', bench: '#6a5438', locker: '#5a5f66', mafTank: '#6a5a4a', dollhouse: '#5a4030', stairsUp: '#4a4f54', stairsDown: '#4a4f54', displayStand: '#4a5560', monitorBank: '#2a3038', monitorWall: '#2a3038', console: '#39424a', leverBank: '#5a5f52', scannerGate: '#49525a', turnstile: '#5a6068', crane: '#6a5a44' };
      ctx.fillStyle = cmap[t] || '#4a4f54';
      U.roundRect(ctx, p.x - w / 2, p.z - d / 2, w, d, 0.1); ctx.fill();
      ctx.strokeStyle = 'rgba(0,0,0,0.3)'; ctx.lineWidth = 0.05; ctx.stroke();
      if (t === 'crateStack') {
        ctx.strokeStyle = 'rgba(230,210,170,0.25)'; ctx.lineWidth = 0.05;
        ctx.beginPath(); ctx.moveTo(p.x - w / 2, p.z - d / 2); ctx.lineTo(p.x + w / 2, p.z + d / 2); ctx.stroke();
      }
      ctx.restore(); return;
    }
    ctx.restore();
  }

  function drawPerson(x, z, yaw, color, speed) {
    ctx.save();
    ctx.translate(x, z);
    // 그림자
    ctx.fillStyle = 'rgba(0,0,0,0.4)';
    ctx.beginPath(); ctx.ellipse(0.06, 0.1, 0.32, 0.26, 0, 0, 6.2832); ctx.fill();
    ctx.rotate(yaw);
    // 몸
    ctx.fillStyle = color;
    U.roundRect(ctx, -0.26, -0.24, 0.52, 0.48, 0.14); ctx.fill();
    // 머리
    ctx.fillStyle = '#d8b090';
    ctx.beginPath(); ctx.arc(0, -0.02, 0.16, 0, 6.2832); ctx.fill();
    // 헬멧
    ctx.fillStyle = '#e8c945';
    ctx.beginPath(); ctx.arc(0, -0.02, 0.16, Math.PI, 0); ctx.fill();
    ctx.restore();
  }

  function drawPlayer(G, p) {
    ctx.save();
    ctx.translate(p.x, p.z);
    // 손전등 빛줄기 (위에서 보이는 부채꼴)
    ctx.save();
    ctx.rotate(p.yaw);
    const fl = G.flashlightOn ? 0.22 : 0.08;
    const g = ctx.createLinearGradient(0, 0, 7, 0);
    g.addColorStop(0, 'rgba(255,240,200,' + fl + ')');
    g.addColorStop(1, 'rgba(255,240,200,0)');
    ctx.fillStyle = g;
    ctx.beginPath();
    ctx.moveTo(0, 0);
    ctx.arc(0, 0, 7, -0.42, 0.42);
    ctx.closePath();
    ctx.fill();
    ctx.restore();
    // 그림자
    ctx.fillStyle = 'rgba(0,0,0,0.45)';
    ctx.beginPath(); ctx.ellipse(0.05, 0.08, 0.3, 0.26, 0, 0, 6.2832); ctx.fill();
    ctx.rotate(p.yaw);
    // 그랩팩 백팩
    ctx.fillStyle = '#2a3038';
    U.roundRect(ctx, -0.18, 0.12, 0.36, 0.18, 0.06); ctx.fill();
    if (G.hasBlue) { ctx.fillStyle = '#3b7fe8'; ctx.beginPath(); ctx.arc(-0.14, 0.24, 0.075, 0, 6.2832); ctx.fill(); }
    if (G.hasRed) { ctx.fillStyle = '#e0424e'; ctx.beginPath(); ctx.arc(0.14, 0.24, 0.075, 0, 6.2832); ctx.fill(); }
    // 몸
    ctx.fillStyle = '#4a5563';
    U.roundRect(ctx, -0.26, -0.28, 0.52, 0.56, 0.16); ctx.fill();
    ctx.fillStyle = '#4a5a6a';
    U.roundRect(ctx, -0.14, -0.18, 0.28, 0.22, 0.1); ctx.fill();
    // 어깨
    ctx.fillStyle = '#2a323c';
    ctx.beginPath(); ctx.arc(-0.2, -0.02, 0.1, 0, 6.2832); ctx.fill();
    ctx.beginPath(); ctx.arc(0.2, -0.02, 0.1, 0, 6.2832); ctx.fill();
    // 머리
    ctx.fillStyle = '#d8b090';
    ctx.beginPath(); ctx.arc(0, -0.18, 0.17, 0, 6.2832); ctx.fill();
    ctx.fillStyle = '#2b2320';
    ctx.beginPath(); ctx.arc(0, -0.19, 0.15, Math.PI, 0); ctx.fill();
    ctx.restore();
  }

  function drawHuggy2D(h) {
    ctx.save();
    ctx.translate(h.x, h.z);
    // 그림자
    const sg = ctx.createRadialGradient(0, 0.3, 0.4, 0, 0.3, 2.6);
    sg.addColorStop(0, 'rgba(0,0,0,0.6)'); sg.addColorStop(1, 'rgba(0,0,0,0)');
    ctx.fillStyle = sg; ctx.beginPath(); ctx.arc(0, 0.3, 2.6, 0, 6.2832); ctx.fill();
    ctx.rotate(h.yaw || 0);
    const w = Math.sin(time * 14) * 0.5;
    // 긴 팔
    ctx.strokeStyle = '#1e5ec4'; ctx.lineWidth = 0.42; ctx.lineCap = 'round';
    ctx.beginPath(); ctx.moveTo(-0.6, 0); ctx.lineTo(-1.5, -1.4 + w * 0.3); ctx.stroke();
    ctx.beginPath(); ctx.moveTo(0.6, 0); ctx.lineTo(1.5, -1.4 - w * 0.3); ctx.stroke();
    // 노란 손
    ctx.fillStyle = '#f0c020';
    ctx.beginPath(); ctx.arc(-1.5, -1.4 + w * 0.3, 0.24, 0, 6.2832); ctx.fill();
    ctx.beginPath(); ctx.arc(1.5, -1.4 - w * 0.3, 0.24, 0, 6.2832); ctx.fill();
    // 다리
    ctx.strokeStyle = '#1852b0'; ctx.lineWidth = 0.34;
    ctx.beginPath(); ctx.moveTo(-0.3, 0.5); ctx.lineTo(-0.3, 1.4 + w * 0.2); ctx.stroke();
    ctx.beginPath(); ctx.moveTo(0.3, 0.5); ctx.lineTo(0.3, 1.4 - w * 0.2); ctx.stroke();
    // 몸통
    ctx.fillStyle = '#2a72de';
    ctx.beginPath(); ctx.ellipse(0, 0.2, 0.7, 0.85, 0, 0, 6.2832); ctx.fill();
    // 머리
    ctx.fillStyle = '#4a8ef0';
    ctx.beginPath(); ctx.arc(0, -0.5, 0.8, 0, 6.2832); ctx.fill();
    // 빨간 입술
    ctx.strokeStyle = '#c81420'; ctx.lineWidth = 0.2;
    ctx.beginPath(); ctx.ellipse(0, -0.42, 0.46, 0.3, 0, 0.15, Math.PI - 0.15); ctx.stroke();
    // 눈
    ctx.fillStyle = '#fff';
    ctx.beginPath(); ctx.arc(-0.28, -0.62, 0.2, 0, 6.2832); ctx.fill();
    ctx.beginPath(); ctx.arc(0.28, -0.62, 0.2, 0, 6.2832); ctx.fill();
    ctx.fillStyle = '#0a0a12';
    ctx.beginPath(); ctx.arc(-0.26, -0.6, 0.1, 0, 6.2832); ctx.fill();
    ctx.beginPath(); ctx.arc(0.30, -0.6, 0.1, 0, 6.2832); ctx.fill();
    // 입 · 이빨
    ctx.fillStyle = '#0d0e14';
    ctx.beginPath(); ctx.ellipse(0, -0.2, 0.38, 0.24, 0, 0, 6.2832); ctx.fill();
    ctx.fillStyle = '#f4f2e6';
    for (let i = -2; i <= 2; i++) {
      ctx.beginPath();
      ctx.moveTo(i * 0.12 - 0.05, -0.3);
      ctx.lineTo(i * 0.12 + 0.05, -0.3);
      ctx.lineTo(i * 0.12, -0.12);
      ctx.closePath(); ctx.fill();
    }
    ctx.restore();
  }

  function drawLighting(G, w, h, dt) {
    // 어둠 오버레이 + 손전등
    const p = G.player;
    const dark = ctx.createRadialGradient(w / 2, h / 2, zoom * 0.8, w / 2, h / 2, zoom * 13);
    const amb = G.powerOut ? 0.78 : 0.30;
    dark.addColorStop(0, 'rgba(0,0,0,0)');
    dark.addColorStop(0.3, 'rgba(0,0,0,' + (amb * 0.25) + ')');
    dark.addColorStop(0.65, 'rgba(0,0,0,' + (amb * 0.62) + ')');
    dark.addColorStop(1, 'rgba(0,0,0,' + amb + ')');
    ctx.save();
    ctx.fillStyle = dark;
    ctx.fillRect(0, 0, w, h);

    // 램프 광원
    ctx.globalCompositeOperation = 'lighter';
    W.lamps.forEach((l) => {
      const d = U.dist2(p.x, p.z, l.x, l.z);
      if (d > 26) return;
      const s = w2s(l.x, l.z);
      const rr = (l.r || 10) * zoom * 0.9;
      const inten = (l.i || 1) * (1 - d / 26) * (G.powerOut ? 0.15 : 1);
      const g = ctx.createRadialGradient(s.x, s.y, 0, s.x, s.y, rr);
      g.addColorStop(0, 'rgba(' + Math.round(l.c[0] * 255) + ',' + Math.round(l.c[1] * 255) + ',' + Math.round(l.c[2] * 255) + ',' + (0.20 * inten) + ')');
      g.addColorStop(0.55, 'rgba(' + Math.round(l.c[0] * 255) + ',' + Math.round(l.c[1] * 255) + ',' + Math.round(l.c[2] * 255) + ',' + (0.08 * inten) + ')');
      g.addColorStop(1, 'rgba(0,0,0,0)');
      ctx.fillStyle = g;
      ctx.beginPath(); ctx.arc(s.x, s.y, rr, 0, 6.2832); ctx.fill();
    });
    // 손전등
    if (G.flashlightOn) {
      const s = w2s(p.x, p.z);
      ctx.save();
      ctx.translate(s.x, s.y);
      ctx.rotate(p.yaw + Math.PI / 2);
      const grad = ctx.createRadialGradient(0, 0, 0, 0, 0, zoom * 9);
      grad.addColorStop(0, 'rgba(255,250,220,0.42)');
      grad.addColorStop(0.4, 'rgba(255,240,190,0.20)');
      grad.addColorStop(1, 'rgba(255,240,190,0)');
      ctx.fillStyle = grad;
      ctx.beginPath();
      ctx.moveTo(0, 0);
      ctx.arc(0, 0, zoom * 9, -Math.PI / 2 - 0.5, -Math.PI / 2 + 0.5);
      ctx.closePath(); ctx.fill();
      ctx.restore();
    }
    ctx.restore();

    // 플레이어 주변 은은한 빛
    ctx.save();
    ctx.globalCompositeOperation = 'lighter';
    const ps2 = w2s(p.x, p.z);
    const pl = ctx.createRadialGradient(ps2.x, ps2.y, 0, ps2.x, ps2.y, zoom * 4.2);
    pl.addColorStop(0, 'rgba(255,244,214,0.10)');
    pl.addColorStop(1, 'rgba(255,244,214,0)');
    ctx.fillStyle = pl;
    ctx.beginPath(); ctx.arc(ps2.x, ps2.y, zoom * 4.2, 0, 6.2832); ctx.fill();
    ctx.restore();

    // 비네트
    const vig = ctx.createRadialGradient(w / 2, h / 2, Math.min(w, h) * 0.28, w / 2, h / 2, Math.max(w, h) * 0.72);
    vig.addColorStop(0, 'rgba(0,0,0,0)');
    vig.addColorStop(1, 'rgba(0,0,0,0.42)');
    ctx.fillStyle = vig;
    ctx.fillRect(0, 0, w, h);

    // 위험 시 붉은 비네트
    if (G.danger > 0.01) {
      const rg = ctx.createRadialGradient(w / 2, h / 2, Math.min(w, h) * 0.2, w / 2, h / 2, Math.max(w, h) * 0.7);
      rg.addColorStop(0, 'rgba(120,0,0,0)');
      rg.addColorStop(1, 'rgba(150,0,0,' + (0.55 * G.danger) + ')');
      ctx.fillStyle = rg;
      ctx.fillRect(0, 0, w, h);
    }
    // 먼지 · 필름 그레인
    if (grainCanvas) {
      ctx.save();
      ctx.globalAlpha = 0.10;
      const g2 = ctx.createPattern(grainCanvas, 'repeat');
      ctx.fillStyle = g2;
      ctx.fillRect(0, 0, w, h);
      ctx.restore();
    }
    dust.forEach((dt2) => {
      dt2.x += dt2.vx * dt; dt2.y += dt2.vy * dt;
      if (dt2.x < 0) dt2.x = 1; if (dt2.x > 1) dt2.x = 0;
      if (dt2.y < 0) dt2.y = 1; if (dt2.y > 1) dt2.y = 0;
      ctx.globalAlpha = dt2.a;
      ctx.fillStyle = '#e8e0d0';
      ctx.beginPath(); ctx.arc(dt2.x * w, dt2.y * h, dt2.r, 0, 6.2832); ctx.fill();
    });
    ctx.globalAlpha = 1;
    if (G.flash && G.flash > 0) {
      ctx.fillStyle = 'rgba(255,255,255,' + Math.min(0.85, G.flash) + ')';
      ctx.fillRect(0, 0, w, h);
    }
  }

  function drawHUDMarkers(G, w, h) {
    // 목표 방향 화살표
    const tgt = G.objectiveTarget && G.objectiveTarget();
    if (!tgt) return;
    const s = w2s(tgt.x, tgt.z);
    const inView = s.x > 40 && s.x < w - 40 && s.y > 70 && s.y < h - 120;
    if (inView) return;
    const cx = w / 2, cy = h / 2;
    const a = Math.atan2(s.y - cy, s.x - cx);
    const rx = Math.min(w, h) * 0.32;
    const px = cx + Math.cos(a) * rx, py = cy + Math.sin(a) * rx;
    ctx.save();
    ctx.translate(px, py);
    ctx.rotate(a);
    ctx.fillStyle = 'rgba(255,210,90,0.9)';
    ctx.beginPath();
    ctx.moveTo(14, 0); ctx.lineTo(-8, 8); ctx.lineTo(-8, -8);
    ctx.closePath(); ctx.fill();
    ctx.restore();
  }
})();
