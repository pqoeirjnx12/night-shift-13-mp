/* 심야 관제실 : 404 — 절차적 텍스처 · 프롭 아트 · CCTV 피드 */
(function () {
  const NX = (window.NX = window.NX || {});
  const U = NX.U;
  const Art = (NX.Art = {});

  const TEX = 128;
  Art.TEX = TEX;

  function cv(w, h) {
    const c = document.createElement('canvas');
    c.width = w; c.height = h;
    return c;
  }
  Art.cv = cv;

  function rnd(seed) {
    let s = seed >>> 0;
    return function () {
      s = (s * 1664525 + 1013904223) >>> 0;
      return s / 4294967296;
    };
  }

  function noiseOver(ctx, w, h, amount, alpha, seed) {
    const r = rnd(seed || 7);
    const img = ctx.getImageData(0, 0, w, h);
    const d = img.data;
    for (let i = 0; i < d.length; i += 4) {
      const n = (r() - 0.5) * amount;
      d[i] = U.clamp(d[i] + n, 0, 255);
      d[i + 1] = U.clamp(d[i + 1] + n, 0, 255);
      d[i + 2] = U.clamp(d[i + 2] + n, 0, 255);
      d[i + 3] = d[i + 3];
    }
    ctx.putImageData(img, 0, 0);
  }
  Art.noiseOver = noiseOver;

  function stain(ctx, x, y, r, color, seed) {
    const rnd2 = rnd(seed || 3);
    ctx.save();
    ctx.globalAlpha = 0.16;
    ctx.fillStyle = color;
    for (let i = 0; i < 16; i++) {
      const a = rnd2() * Math.PI * 2, d = rnd2() * r;
      ctx.beginPath();
      ctx.arc(x + Math.cos(a) * d, y + Math.sin(a) * d * 1.6, r * (0.18 + rnd2() * 0.4), 0, 7);
      ctx.fill();
    }
    ctx.restore();
  }

  function grime(ctx, w, h, seed) {
    const g = ctx.createLinearGradient(0, 0, 0, h);
    g.addColorStop(0, 'rgba(0,0,0,0.02)');
    g.addColorStop(0.72, 'rgba(0,0,0,0.18)');
    g.addColorStop(1, 'rgba(0,0,0,0.42)');
    ctx.fillStyle = g;
    ctx.fillRect(0, 0, w, h);
  }

  /* ---------- 벽/바닥 텍스처 ---------- */
  const painters = {
    tile(ctx, s) {
      ctx.fillStyle = '#59655e'; ctx.fillRect(0, 0, s, s);
      const n = 4, t = s / n;
      for (let y = 0; y < n; y++) for (let x = 0; x < n; x++) {
        const v = 118 + Math.floor(rnd(x * 31 + y * 7 + 5)() * 24);
        ctx.fillStyle = `rgb(${v - 12},${v},${v - 18})`;
        ctx.fillRect(x * t + 1.5, y * t + 1.5, t - 3, t - 3);
        ctx.fillStyle = 'rgba(255,255,255,0.06)';
        ctx.fillRect(x * t + 2, y * t + 2, t - 4, 2);
      }
      stain(ctx, s * 0.24, s * 0.7, s * 0.3, '#4a5b45', 11);
      stain(ctx, s * 0.8, s * 0.2, s * 0.24, '#3a4a3c', 19);
      // 금 간 타일
      ctx.strokeStyle = 'rgba(30,36,32,0.55)'; ctx.lineWidth = 1;
      ctx.beginPath(); ctx.moveTo(s * 0.62, s * 0.1); ctx.lineTo(s * 0.55, s * 0.4); ctx.lineTo(s * 0.66, s * 0.62); ctx.stroke();
      grime(ctx, s, s);
      noiseOver(ctx, s, s, 18, 1, 5);
    },
    tile2(ctx, s) {
      ctx.fillStyle = '#46524c'; ctx.fillRect(0, 0, s, s);
      const n = 4, t = s / n;
      for (let y = 0; y < n; y++) for (let x = 0; x < n; x++) {
        ctx.fillStyle = (x + y) % 2 ? '#6f7c73' : '#65726a';
        ctx.fillRect(x * t + 1, y * t + 1, t - 2, t - 2);
      }
      stain(ctx, s * 0.5, s * 0.5, s * 0.34, '#2f3d33', 31);
      stain(ctx, s * 0.15, s * 0.85, s * 0.2, '#3b3126', 44);
      grime(ctx, s, s);
      noiseOver(ctx, s, s, 22, 1, 9);
    },
    concrete(ctx, s) {
      ctx.fillStyle = '#6a6f6b'; ctx.fillRect(0, 0, s, s);
      const r = rnd(77);
      for (let i = 0; i < 90; i++) {
        ctx.fillStyle = `rgba(${40 + r() * 70 | 0},${44 + r() * 70 | 0},${40 + r() * 60 | 0},0.35)`;
        ctx.beginPath(); ctx.arc(r() * s, r() * s, r() * 9, 0, 7); ctx.fill();
      }
      ctx.strokeStyle = 'rgba(25,28,25,0.4)';
      for (let i = 0; i < 3; i++) {
        ctx.beginPath(); ctx.moveTo(r() * s, 0); ctx.lineTo(r() * s, s); ctx.stroke();
      }
      grime(ctx, s, s);
      noiseOver(ctx, s, s, 26, 1, 13);
    },
    rust(ctx, s) {
      ctx.fillStyle = '#5b4a3c'; ctx.fillRect(0, 0, s, s);
      const r = rnd(91);
      for (let i = 0; i < 70; i++) {
        ctx.fillStyle = `rgba(${90 + r() * 60 | 0},${50 + r() * 30 | 0},${20 + r() * 20 | 0},${0.15 + r() * 0.4})`;
        ctx.beginPath(); ctx.ellipse(r() * s, r() * s, r() * 22, r() * 12, r() * 3, 0, 7); ctx.fill();
      }
      ctx.strokeStyle = 'rgba(28,20,14,0.6)';
      for (let i = 0; i < 5; i++) {
        ctx.beginPath(); ctx.moveTo(r() * s, 0); ctx.lineTo(r() * s + (r() - 0.5) * 20, s); ctx.stroke();
      }
      // 리벳
      for (let i = 0; i < 6; i++) {
        const x = 10 + (i % 3) * 52, y = 12 + Math.floor(i / 3) * 100;
        ctx.fillStyle = '#3a3229'; ctx.beginPath(); ctx.arc(x, y, 3.5, 0, 7); ctx.fill();
        ctx.fillStyle = 'rgba(255,220,180,0.25)'; ctx.beginPath(); ctx.arc(x - 1, y - 1, 1.6, 0, 7); ctx.fill();
      }
      noiseOver(ctx, s, s, 24, 1, 17);
    },
    door(ctx, s) {
      ctx.fillStyle = '#4f5a5e'; ctx.fillRect(0, 0, s, s);
      ctx.fillStyle = '#5c686c'; ctx.fillRect(4, 4, s - 8, s - 8);
      ctx.strokeStyle = '#2e3639'; ctx.lineWidth = 3; ctx.strokeRect(4, 4, s - 8, s - 8);
      ctx.fillStyle = '#485356'; ctx.fillRect(10, 10, s - 20, 46);
      ctx.fillStyle = '#394346'; ctx.fillRect(10, 64, s - 20, 54);
      // 경첩
      ctx.fillStyle = '#8c9698'; ctx.fillRect(0, 18, 7, 16); ctx.fillRect(0, s - 34, 7, 16);
      // 손잡이
      ctx.fillStyle = '#a8b0ae'; ctx.fillRect(s - 22, s * 0.52, 16, 5);
      ctx.fillStyle = '#6d7776'; ctx.fillRect(s - 26, s * 0.44, 6, 22);
      // 작은 창
      ctx.fillStyle = '#1b2426'; ctx.fillRect(22, 18, s - 60, 30);
      ctx.strokeStyle = 'rgba(200,220,220,0.18)'; ctx.strokeRect(22, 18, s - 60, 30);
      stain(ctx, s * 0.7, s * 0.8, s * 0.18, '#5a2318', 23);
      grime(ctx, s, s);
      noiseOver(ctx, s, s, 16, 1, 21);
    },
    freeze(ctx, s) {
      ctx.fillStyle = '#6d7c82'; ctx.fillRect(0, 0, s, s);
      const rows = 3, rh = s / rows;
      for (let i = 0; i < rows; i++) {
        ctx.fillStyle = i % 2 ? '#7d8c92' : '#74838a';
        ctx.fillRect(3, i * rh + 3, s - 6, rh - 6);
        ctx.strokeStyle = '#39464b'; ctx.lineWidth = 2;
        ctx.strokeRect(3, i * rh + 3, s - 6, rh - 6);
        ctx.fillStyle = '#b9c4c4'; ctx.fillRect(s * 0.2, i * rh + rh * 0.45, s * 0.6, 4);
        ctx.fillStyle = '#2c363a'; ctx.fillRect(s * 0.42, i * rh + rh * 0.3, s * 0.16, rh * 0.28);
      }
      ctx.fillStyle = 'rgba(150,200,210,0.12)'; ctx.fillRect(0, 0, s, s);
      grime(ctx, s, s);
      noiseOver(ctx, s, s, 14, 1, 25);
    },
    blood(ctx, s) {
      painters.tile2(ctx, s);
      const r = rnd(55);
      ctx.fillStyle = 'rgba(86,14,10,0.82)';
      for (let i = 0; i < 5; i++) {
        ctx.beginPath();
        ctx.ellipse(s * 0.5 + (r() - 0.5) * 30, s * 0.34 + (r() - 0.5) * 24, 8 + r() * 20, 14 + r() * 26, r() * 2, 0, 7);
        ctx.fill();
      }
      ctx.strokeStyle = 'rgba(70,10,8,0.85)';
      for (let i = 0; i < 7; i++) {
        ctx.lineWidth = 1 + r() * 3;
        ctx.beginPath();
        const x = s * 0.4 + r() * s * 0.3;
        ctx.moveTo(x, s * 0.4);
        ctx.bezierCurveTo(x + 4, s * 0.58, x - 6, s * 0.7, x + 2, s * 0.92);
        ctx.stroke();
      }
      noiseOver(ctx, s, s, 12, 1, 29);
    },
    locker(ctx, s) {
      ctx.fillStyle = '#4a5f63'; ctx.fillRect(0, 0, s, s);
      for (let i = 0; i < 2; i++) {
        const x = 6 + i * 60;
        ctx.fillStyle = i ? '#5b7276' : '#54696d';
        ctx.fillRect(x, 4, 54, s - 8);
        ctx.strokeStyle = '#2a3a3d'; ctx.lineWidth = 2; ctx.strokeRect(x, 4, 54, s - 8);
        ctx.strokeStyle = '#3b4e52';
        for (let k = 0; k < 4; k++) { ctx.beginPath(); ctx.moveTo(x + 8, 10 + k * 4); ctx.lineTo(x + 46, 10 + k * 4); ctx.stroke(); }
        ctx.beginPath(); ctx.moveTo(x + 8, 30); ctx.lineTo(x + 46, 30); ctx.stroke();
        ctx.beginPath(); ctx.moveTo(x + 8, 96); ctx.lineTo(x + 46, 96); ctx.stroke();
        ctx.fillStyle = '#9aa8a8'; ctx.fillRect(x + 44, 44, 5, 12);
        ctx.fillStyle = '#1d282a'; ctx.fillRect(x + 20, 44, 14, 8);
      }
      grime(ctx, s, s);
      noiseOver(ctx, s, s, 18, 1, 33);
    },
    shutter(ctx, s) {
      ctx.fillStyle = '#4c5052'; ctx.fillRect(0, 0, s, s);
      for (let y = 0; y < s; y += 8) {
        ctx.fillStyle = y % 16 ? '#5b6062' : '#464b4d';
        ctx.fillRect(0, y, s, 7);
        ctx.fillStyle = 'rgba(0,0,0,0.35)'; ctx.fillRect(0, y + 7, s, 1);
      }
      ctx.fillStyle = '#b8342c'; ctx.fillRect(0, s * 0.45, s, 12);
      ctx.fillStyle = '#e8e2d0'; ctx.font = 'bold 15px sans-serif'; ctx.textAlign = 'center';
      ctx.fillText('비상구', s / 2, s * 0.55);
      grime(ctx, s, s);
      noiseOver(ctx, s, s, 12, 1, 37);
    },
    panel(ctx, s) {
      ctx.fillStyle = '#2c3a3d'; ctx.fillRect(0, 0, s, s);
      ctx.fillStyle = '#35474b'; ctx.fillRect(4, 4, s - 8, s - 8);
      ctx.strokeStyle = '#1a2426'; ctx.lineWidth = 2;
      for (let i = 1; i < 4; i++) { ctx.beginPath(); ctx.moveTo(4, i * s / 4); ctx.lineTo(s - 4, i * s / 4); ctx.stroke(); }
      for (let i = 0; i < 7; i++) {
        ctx.fillStyle = i === 2 ? '#c4452f' : (i === 5 ? '#4fae7a' : '#6d7f80');
        ctx.beginPath(); ctx.arc(18 + (i % 4) * 26, 20 + Math.floor(i / 4) * 70, 4, 0, 7); ctx.fill();
      }
      noiseOver(ctx, s, s, 12, 1, 41);
    },
    floor(ctx, s) {
      ctx.fillStyle = '#4c544d'; ctx.fillRect(0, 0, s, s);
      const n = 2, t = s / n;
      for (let y = 0; y < n; y++) for (let x = 0; x < n; x++) {
        const v = (x + y) % 2 ? 96 : 84;
        ctx.fillStyle = `rgb(${v - 6},${v + 4},${v - 4})`;
        ctx.fillRect(x * t, y * t, t, t);
        ctx.fillStyle = 'rgba(255,255,255,0.04)';
        ctx.fillRect(x * t + 2, y * t + 2, t - 4, 2);
      }
      stain(ctx, s * 0.4, s * 0.6, s * 0.4, '#2b332c', 51);
      grime(ctx, s, s);
      noiseOver(ctx, s, s, 20, 1, 45);
    },
    ceil(ctx, s) {
      ctx.fillStyle = '#3c433f'; ctx.fillRect(0, 0, s, s);
      ctx.strokeStyle = '#232a27'; ctx.lineWidth = 3;
      ctx.strokeRect(1, 1, s - 2, s - 2);
      ctx.fillStyle = '#5a6159';
      ctx.fillRect(6, 6, s - 12, s - 12);
      ctx.fillStyle = '#2b312d';
      for (let i = 0; i < 6; i++) ctx.fillRect(10 + i * 18, 8, 2, s - 16);
      stain(ctx, s * 0.7, s * 0.4, s * 0.3, '#3b3126', 61);
      noiseOver(ctx, s, s, 14, 1, 49);
    },
  };

  painters.lamp = function (ctx, s) {
    const c = s / 2;
    const g = ctx.createRadialGradient(c, c, 2, c, c, s * 0.5);
    g.addColorStop(0, 'rgba(235,255,245,1)');
    g.addColorStop(0.22, 'rgba(180,240,220,0.75)');
    g.addColorStop(0.55, 'rgba(90,170,150,0.22)');
    g.addColorStop(1, 'rgba(0,0,0,0)');
    ctx.fillStyle = g; ctx.fillRect(0, 0, s, s);
    ctx.fillStyle = 'rgba(245,255,250,0.95)';
    ctx.fillRect(s * 0.28, s * 0.44, s * 0.44, s * 0.12);
    ctx.fillStyle = 'rgba(30,45,42,0.9)';
    ctx.fillRect(s * 0.26, s * 0.4, s * 0.48, 3);
  };

  Art.TILES = ['tile', 'tile2', 'concrete', 'rust', 'door', 'freeze', 'blood', 'locker', 'shutter', 'panel', 'floor', 'ceil'];
  Art.tileIndex = {};
  Art.TILES.forEach((n, i) => (Art.tileIndex[n] = i));

  Art.buildAtlas = function () {
    if (Art.atlas) return Art.atlas;
    const cols = 4, size = TEX;
    const c = cv(size * cols, size * cols);
    const ctx = c.getContext('2d');
    ctx.fillStyle = '#000'; ctx.fillRect(0, 0, c.width, c.height);
    Art.TILES.forEach((name, i) => {
      const x = (i % cols) * size, y = Math.floor(i / cols) * size;
      const t = cv(size, size);
      painters[name](t.getContext('2d'), size);
      ctx.drawImage(t, x, y);
    });
    // 전체 톤 다운 + 대비
    ctx.fillStyle = 'rgba(6,10,9,0.30)';
    ctx.fillRect(0, 0, c.width, c.height);
    Art.atlas = c;
    Art.atlasCols = cols;
    return c;
  };

  Art.tileUV = function (name) {
    const i = Art.tileIndex[name] || 0, cols = 4;
    const u = (i % cols) / cols, v = Math.floor(i / cols) / cols;
    return [u, v, 1 / cols, 1 / cols];
  };

  /* ---------- 프롭 스프라이트 (2D 아트, 검은 배경 알파) ---------- */
  const propCache = {};
  Art.prop = function (name) {
    if (propCache[name]) return propCache[name];
    const p = paintersProp[name];
    if (!p) return null;
    const c = p();
    propCache[name] = c;
    return c;
  };

  const paintersProp = {
    locker() {
      const c = cv(96, 160), x = c.getContext('2d');
      x.fillStyle = '#3f5256'; x.fillRect(14, 12, 68, 146);
      x.fillStyle = '#4c6367'; x.fillRect(18, 16, 28, 138); x.fillRect(50, 16, 28, 138);
      x.strokeStyle = '#22302f'; x.lineWidth = 2; x.strokeRect(14, 12, 68, 146); x.strokeRect(48, 16, 2, 138);
      for (let i = 0; i < 6; i++) { x.fillStyle = 'rgba(24,34,34,0.7)'; x.fillRect(22, 22 + i * 5, 20, 2); x.fillRect(54, 22 + i * 5, 20, 2); }
      x.fillStyle = '#aab6b4'; x.fillRect(42, 76, 6, 14); x.fillRect(58, 76, 6, 14);
      x.fillStyle = 'rgba(10,16,16,0.55)'; x.fillRect(18, 124, 60, 20);
      return c;
    },
    gurney() {
      const c = cv(150, 110), x = c.getContext('2d');
      x.fillStyle = '#8d9290'; x.fillRect(16, 40, 118, 12);
      x.fillStyle = '#b9bdb6'; x.fillRect(16, 32, 118, 10);
      x.fillStyle = '#5c6462'; x.fillRect(24, 52, 8, 50); x.fillRect(118, 52, 8, 50);
      x.strokeStyle = '#4a5250'; x.lineWidth = 2;
      for (let i = 0; i < 3; i++) { x.beginPath(); x.moveTo(26, 106); x.lineTo(18 + i * 12, 110); x.stroke(); }
      x.fillStyle = '#2a2f2e'; x.beginPath(); x.arc(24, 104, 7, 0, 7); x.arc(126, 104, 7, 0, 7); x.fill();
      x.fillStyle = 'rgba(120,20,16,0.5)'; x.beginPath(); x.ellipse(80, 36, 26, 7, 0, 0, 7); x.fill();
      // 시트 주름
      x.strokeStyle = 'rgba(70,78,74,0.5)';
      x.beginPath(); x.moveTo(40, 34); x.lineTo(44, 44); x.moveTo(78, 34); x.lineTo(76, 44); x.stroke();
      return c;
    },
    wheelchair() {
      const c = cv(90, 110), x = c.getContext('2d');
      x.strokeStyle = '#9aa3a1'; x.lineWidth = 3;
      x.beginPath(); x.arc(26, 84, 20, 0, 7); x.stroke();
      x.beginPath(); x.arc(66, 88, 13, 0, 7); x.stroke();
      x.strokeStyle = '#6f7876'; x.lineWidth = 4;
      x.beginPath(); x.moveTo(26, 84); x.lineTo(44, 50); x.lineTo(74, 50); x.moveTo(44, 50); x.lineTo(40, 26); x.stroke();
      x.fillStyle = '#3b4644'; x.fillRect(38, 42, 30, 18);
      x.strokeStyle = '#a7b0ad'; x.lineWidth = 2;
      x.beginPath(); x.moveTo(26, 84); x.lineTo(22, 96); x.moveTo(66, 88); x.lineTo(70, 100); x.stroke();
      return c;
    },
    mannequin() {
      const c = cv(80, 170), x = c.getContext('2d');
      const g = x.createLinearGradient(0, 0, 0, 170);
      g.addColorStop(0, '#cfc8b8'); g.addColorStop(0.6, '#b9b1a1'); g.addColorStop(1, '#8a8375');
      x.fillStyle = g;
      x.beginPath(); x.ellipse(40, 24, 12, 15, 0, 0, 7); x.fill();
      x.fillRect(33, 38, 14, 8);
      x.beginPath(); x.moveTo(26, 46); x.lineTo(54, 46); x.lineTo(50, 100); x.lineTo(30, 100); x.fill();
      x.fillRect(24, 50, 6, 44); x.fillRect(50, 50, 6, 44);
      x.fillRect(32, 100, 8, 58); x.fillRect(42, 100, 8, 58);
      x.fillStyle = 'rgba(30,26,22,0.35)'; x.beginPath(); x.ellipse(40, 24, 6, 8, 0, 0, 7); x.fill();
      x.strokeStyle = 'rgba(60,54,46,0.35)';
      x.beginPath(); x.moveTo(33, 120); x.lineTo(39, 140); x.stroke();
      return c;
    },
    generator() {
      const c = cv(150, 130), x = c.getContext('2d');
      x.fillStyle = '#4a4f48'; x.fillRect(14, 34, 122, 82);
      x.fillStyle = '#5d635a'; x.fillRect(18, 38, 114, 30);
      x.fillStyle = '#3a3f39'; x.fillRect(18, 74, 114, 38);
      x.strokeStyle = '#22261f'; x.lineWidth = 3; x.strokeRect(14, 34, 122, 82);
      x.fillStyle = '#c9b23a'; x.fillRect(26, 44, 18, 8);
      x.fillStyle = '#8a2f24'; x.fillRect(52, 44, 18, 8);
      x.fillStyle = '#67a2b8'; x.fillRect(78, 44, 18, 8);
      x.fillStyle = '#25291f'; x.fillRect(26, 84, 40, 22);
      x.fillStyle = '#7f8a7a'; x.fillRect(76, 84, 44, 14);
      x.fillStyle = '#1d211c'; x.fillRect(20, 116, 12, 10); x.fillRect(118, 116, 12, 10);
      x.fillStyle = '#2a2e28'; x.beginPath(); x.arc(112, 24, 12, 0, 7); x.fill();
      x.fillStyle = '#3f453c'; x.fillRect(104, 4, 16, 20);
      x.fillStyle = 'rgba(0,0,0,0.4)'; x.fillRect(14, 100, 122, 6);
      return c;
    },
    altar() {
      const c = cv(150, 130), x = c.getContext('2d');
      x.fillStyle = '#2e2a26'; x.fillRect(10, 70, 130, 50);
      x.fillStyle = '#3b3530'; x.fillRect(18, 44, 114, 28);
      x.fillStyle = '#57493a'; x.fillRect(24, 76, 102, 12);
      x.strokeStyle = '#191612'; x.lineWidth = 3; x.strokeRect(10, 40, 130, 80);
      // 촛대
      for (const cx of [34, 75, 116]) {
        x.fillStyle = '#c9b587'; x.fillRect(cx - 2, 20, 4, 22);
        const g = x.createRadialGradient(cx, 16, 1, cx, 16, 12);
        g.addColorStop(0, 'rgba(255,220,140,0.95)'); g.addColorStop(1, 'rgba(255,150,40,0)');
        x.fillStyle = g; x.beginPath(); x.arc(cx, 16, 12, 0, 7); x.fill();
      }
      // 성물/사진
      x.fillStyle = '#8e8a7a'; x.fillRect(62, 50, 26, 20);
      x.fillStyle = '#20221f'; x.fillRect(65, 53, 20, 14);
      x.fillStyle = 'rgba(180,30,24,0.55)'; x.fillRect(18, 96, 114, 6);
      // 부적
      x.fillStyle = '#d8c78a'; x.fillRect(70, 58, 10, 26);
      x.strokeStyle = '#7a1c14'; x.lineWidth = 1; x.beginPath(); x.moveTo(75, 62); x.lineTo(75, 82); x.stroke();
      return c;
    },
    fusebox() {
      const c = cv(80, 110), x = c.getContext('2d');
      x.fillStyle = '#4b5250'; x.fillRect(12, 10, 56, 92);
      x.fillStyle = '#5b6462'; x.fillRect(16, 14, 48, 84);
      x.fillStyle = '#222a29'; x.fillRect(22, 22, 36, 30);
      for (let i = 0; i < 6; i++) { x.fillStyle = i < 3 ? '#c9b23a' : '#7c8a7a'; x.fillRect(26 + (i % 3) * 10, 58 + Math.floor(i / 3) * 12, 7, 8); }
      x.fillStyle = '#8a2f24'; x.fillRect(26, 84, 28, 6);
      x.strokeStyle = '#2a3230'; x.lineWidth = 2; x.strokeRect(12, 10, 56, 92);
      return c;
    },
    chair() {
      const c = cv(70, 90), x = c.getContext('2d');
      x.strokeStyle = '#7b8482'; x.lineWidth = 3;
      x.beginPath(); x.moveTo(20, 70); x.lineTo(20, 24); x.lineTo(48, 24); x.lineTo(48, 70); x.stroke();
      x.fillStyle = '#4c5654'; x.fillRect(16, 30, 38, 26);
      x.fillStyle = '#5b6664'; x.fillRect(16, 56, 38, 10);
      x.beginPath(); x.moveTo(20, 70); x.lineTo(14, 88); x.moveTo(48, 70); x.lineTo(54, 88); x.stroke();
      return c;
    },
    bodybag() {
      const c = cv(140, 66), x = c.getContext('2d');
      x.fillStyle = '#1e2322';
      x.beginPath(); x.moveTo(10, 40); x.quadraticCurveTo(30, 12, 70, 14); x.quadraticCurveTo(112, 14, 130, 42);
      x.quadraticCurveTo(112, 58, 70, 56); x.quadraticCurveTo(28, 56, 10, 40); x.fill();
      x.strokeStyle = '#3d4544'; x.lineWidth = 2; x.stroke();
      x.strokeStyle = '#6a7472'; x.lineWidth = 1.5;
      x.beginPath(); x.moveTo(34, 30); x.quadraticCurveTo(70, 22, 104, 32); x.stroke();
      x.fillStyle = 'rgba(180,190,185,0.18)'; x.beginPath(); x.ellipse(70, 26, 50, 6, 0, 0, 7); x.fill();
      return c;
    },
    crashcart() {
      const c = cv(80, 110), x = c.getContext('2d');
      x.fillStyle = '#8d3428'; x.fillRect(14, 26, 52, 58);
      x.fillStyle = '#a8402f'; x.fillRect(18, 30, 44, 20);
      x.fillStyle = '#c8cdc8'; x.fillRect(20, 56, 40, 6); x.fillRect(20, 70, 40, 6);
      x.fillStyle = '#3a3f3b'; x.fillRect(20, 86, 10, 14); x.fillRect(50, 86, 10, 14);
      x.strokeStyle = '#2a221f'; x.lineWidth = 2; x.strokeRect(14, 26, 52, 58);
      x.fillStyle = '#d8dcd6'; x.fillRect(28, 8, 24, 16);
      return c;
    },
    barricade() {
      const c = cv(150, 70), x = c.getContext('2d');
      x.save(); x.translate(75, 40); x.rotate(-0.06);
      x.fillStyle = '#7b5a34'; x.fillRect(-70, -6, 140, 14);
      x.fillStyle = '#8c6a3c'; x.fillRect(-64, 8, 128, 10);
      x.strokeStyle = '#4c3820'; x.lineWidth = 2; x.strokeRect(-70, -6, 140, 14);
      for (let i = 0; i < 4; i++) { x.fillStyle = '#5a4227'; x.fillRect(-60 + i * 34, -4, 4, 10); }
      x.restore();
      x.fillStyle = 'rgba(0,0,0,0.5)'; x.fillRect(6, 52, 138, 12);
      return c;
    },
    plant() {
      const c = cv(70, 100), x = c.getContext('2d');
      x.fillStyle = '#4a3a2a'; x.fillRect(22, 66, 26, 26);
      x.strokeStyle = '#2f4a2c'; x.lineWidth = 3;
      for (let i = 0; i < 7; i++) {
        x.beginPath(); x.moveTo(35, 68);
        x.quadraticCurveTo(35 + (i - 3) * 12, 30 + i * 2, 35 + (i - 3) * 18, 8 + i * 5); x.stroke();
      }
      return c;
    },
    ivstand() {
      const c = cv(60, 150), x = c.getContext('2d');
      x.strokeStyle = '#a9b2b0'; x.lineWidth = 4;
      x.beginPath(); x.moveTo(30, 22); x.lineTo(30, 130); x.stroke();
      x.lineWidth = 2; x.beginPath(); x.moveTo(30, 130); x.lineTo(14, 146); x.moveTo(30, 130); x.lineTo(46, 146); x.moveTo(30, 130); x.lineTo(30, 146); x.stroke();
      x.beginPath(); x.moveTo(30, 30); x.lineTo(50, 30); x.stroke();
      x.fillStyle = 'rgba(190,210,200,0.6)'; x.fillRect(44, 34, 12, 26);
      x.fillStyle = 'rgba(160,40,30,0.35)'; x.fillRect(46, 46, 8, 12);
      return c;
    },
    camera() {
      const c = cv(80, 60), x = c.getContext('2d');
      x.fillStyle = '#3f4644'; x.fillRect(18, 20, 34, 20);
      x.fillStyle = '#20262a'; x.beginPath(); x.arc(54, 30, 9, 0, 7); x.fill();
      x.fillStyle = '#7f8f92'; x.beginPath(); x.arc(54, 30, 4, 0, 7); x.fill();
      x.strokeStyle = '#2a302e'; x.lineWidth = 3; x.beginPath(); x.moveTo(18, 30); x.lineTo(6, 22); x.stroke();
      x.fillStyle = '#c0392b'; x.beginPath(); x.arc(24, 26, 2, 0, 7); x.fill();
      return c;
    },
    console() {
      const c = cv(260, 150), x = c.getContext('2d');
      // 책상
      x.fillStyle = '#3a4744'; x.fillRect(6, 96, 248, 16);
      x.fillStyle = '#2b3734'; x.fillRect(10, 112, 240, 30);
      x.strokeStyle = '#1a2422'; x.lineWidth = 3; x.strokeRect(6, 96, 248, 46);
      // 모니터 3대
      for (let i = 0; i < 3; i++) {
        const mx = 26 + i * 74, my = 20 + (i === 1 ? -6 : 0), mw = 62, mh = 62;
        x.fillStyle = '#222d2b'; x.fillRect(mx - 4, my - 4, mw + 8, mh + 8);
        x.fillStyle = '#0b1412'; x.fillRect(mx, my, mw, mh);
        // 화면 잡음
        for (let k = 0; k < 70; k++) {
          x.fillStyle = 'rgba(120,230,190,' + (0.04 + Math.random() * 0.1) + ')';
          x.fillRect(mx + Math.random() * mw, my + Math.random() * mh, 2, 1);
        }
        x.fillStyle = 'rgba(140,240,205,0.35)';
        x.fillRect(mx + 6, my + 8, mw - 12, 1.5);
        x.fillRect(mx + 6, my + 14, mw - 22, 1);
        x.fillStyle = '#2b3734'; x.fillRect(mx + mw / 2 - 5, my + mh, 10, 8);
        x.fillStyle = '#4a5a56'; x.fillRect(mx + mw / 2 - 14, my + mh + 8, 28, 4);
      }
      // 책상 위 서류/무전기
      x.fillStyle = '#c9c2a8'; x.fillRect(190, 88, 30, 10); x.fillRect(226, 84, 24, 14);
      x.fillStyle = '#2a3331'; x.fillRect(120, 84, 34, 14);
      x.fillStyle = '#7fffe0'; x.fillRect(146, 88, 3, 3);
      return c;
    },
    lamp() {
      const c = cv(128, 80), x = c.getContext('2d');
      const g = x.createRadialGradient(64, 40, 2, 64, 40, 62);
      g.addColorStop(0, 'rgba(235,255,245,0.95)'); g.addColorStop(0.3, 'rgba(170,235,215,0.5)');
      g.addColorStop(0.65, 'rgba(90,170,150,0.14)'); g.addColorStop(1, 'rgba(0,0,0,0)');
      x.fillStyle = g; x.beginPath(); x.ellipse(64, 40, 64, 40, 0, 0, 7); x.fill();
      x.fillStyle = 'rgba(245,255,250,0.92)'; x.fillRect(30, 34, 68, 8);
      x.fillStyle = 'rgba(40,60,55,0.85)'; x.fillRect(28, 28, 72, 4);
      return c;
    },
    barrel() {
      const c = cv(90, 110), x = c.getContext('2d');
      x.fillStyle = '#4b4a3c'; x.fillRect(18, 20, 54, 84);
      x.fillStyle = '#5c5b49'; x.fillRect(22, 24, 46, 76);
      x.strokeStyle = '#2c2b22'; x.lineWidth = 3; x.strokeRect(18, 20, 54, 84);
      x.fillStyle = '#2f2e25'; x.fillRect(18, 40, 54, 5); x.fillRect(18, 74, 54, 5);
      x.fillStyle = '#8a7a3a'; x.fillRect(30, 50, 30, 18);
      x.fillStyle = 'rgba(30,28,20,0.6)'; x.fillRect(24, 90, 42, 12);
      return c;
    },
    fuse() {
      const c = cv(40, 60), x = c.getContext('2d');
      x.fillStyle = '#2b2f2a'; x.fillRect(10, 12, 20, 36);
      x.fillStyle = '#c9b23a'; x.fillRect(10, 12, 20, 8); x.fillRect(10, 40, 20, 8);
      x.fillStyle = '#8a2f24'; x.fillRect(14, 24, 12, 12);
      x.fillStyle = 'rgba(255,230,150,0.6)'; x.fillRect(17, 27, 6, 6);
      return c;
    },
  };

  Art.drawImageKeyed = function (img, x, y, w, h) {
    x.drawImage(img, y, w, h);
  };

  /* ---------- CCTV 피드 ---------- */
  Art.drawCamFeed = function (ctx, W, H, opt) {
    const zone = opt.zone;
    const t = opt.time || 0;
    const glitch = opt.glitch || 0;
    const anomaly = opt.anomaly;
    const ents = opt.entities || [];
    ctx.save();
    ctx.clearRect(0, 0, W, H);
    const hz = H * 0.44;

    // 기본 톤
    const base = ctx.createLinearGradient(0, 0, 0, H);
    base.addColorStop(0, '#1a2422');
    base.addColorStop(0.44, '#0e1615');
    base.addColorStop(1, '#050908');
    ctx.fillStyle = base; ctx.fillRect(0, 0, W, H);

    // 뒷벽
    const bw = W * (0.34 + (zone.depth || 0.2));
    const bx = W / 2 - bw / 2, by = H * 0.16, bh = hz - by;
    ctx.fillStyle = zone.backTone || '#2b3a37';
    ctx.fillRect(bx, by, bw, bh);
    // 벽 타일 줄
    ctx.strokeStyle = 'rgba(150,180,170,0.10)'; ctx.lineWidth = 1;
    for (let i = 1; i < 6; i++) { ctx.beginPath(); ctx.moveTo(bx, by + (bh / 6) * i); ctx.lineTo(bx + bw, by + (bh / 6) * i); ctx.stroke(); }
    for (let i = 1; i < 4; i++) { ctx.beginPath(); ctx.moveTo(bx + (bw / 4) * i, by); ctx.lineTo(bx + (bw / 4) * i, hz); ctx.stroke(); }

    // 좌우 벽
    const lg = ctx.createLinearGradient(0, 0, bx, 0);
    lg.addColorStop(0, '#060a09'); lg.addColorStop(1, zone.sideTone || '#1f2b29');
    ctx.fillStyle = lg;
    ctx.beginPath(); ctx.moveTo(0, 0); ctx.lineTo(bx, by); ctx.lineTo(bx, hz); ctx.lineTo(0, H); ctx.closePath(); ctx.fill();
    const rg = ctx.createLinearGradient(W, 0, bx + bw, 0);
    rg.addColorStop(0, '#060a09'); rg.addColorStop(1, zone.sideTone || '#1f2b29');
    ctx.fillStyle = rg;
    ctx.beginPath(); ctx.moveTo(W, 0); ctx.lineTo(bx + bw, by); ctx.lineTo(bx + bw, hz); ctx.lineTo(W, H); ctx.closePath(); ctx.fill();

    // 바닥
    ctx.fillStyle = zone.floorTone || '#131c1b';
    ctx.beginPath(); ctx.moveTo(0, H); ctx.lineTo(bx, hz); ctx.lineTo(bx + bw, hz); ctx.lineTo(W, H); ctx.closePath(); ctx.fill();
    ctx.strokeStyle = 'rgba(160,190,180,0.07)';
    for (let i = -3; i <= 3; i++) {
      ctx.beginPath(); ctx.moveTo(W / 2 + i * (W / 12), hz); ctx.lineTo(W / 2 + i * (W / 3.2), H); ctx.stroke();
    }
    for (let i = 1; i < 6; i++) {
      const y = hz + Math.pow(i / 6, 1.7) * (H - hz);
      ctx.beginPath(); ctx.moveTo(0, y); ctx.lineTo(W, y); ctx.stroke();
    }

    // 천장 형광등
    ctx.fillStyle = 'rgba(150,210,200,0.16)';
    ctx.fillRect(W * 0.42, by + 2, bw * 0.16, 3);
    const fl = ctx.createRadialGradient(W / 2, by + 6, 2, W / 2, by + 6, W * 0.42);
    fl.addColorStop(0, 'rgba(160,220,210,0.10)'); fl.addColorStop(1, 'rgba(0,0,0,0)');
    ctx.fillStyle = fl; ctx.fillRect(0, 0, W, H);

    // 구역별 가구 (뒷벽 실루엣)
    drawZoneFurniture(ctx, zone.id, bx, by, bw, bh, W, H, hz, t);

    // CCTV 안의 개체 실루엣
    for (const e of ents) {
      const s = e.s || 0.5;
      const px = bx + bw * s;
      const ph = bh * (0.42 + (e.scale || 0.1));
      ctx.save();
      ctx.translate(px, hz - 2);
      ctx.globalAlpha = e.alpha == null ? 0.9 : e.alpha;
      ctx.fillStyle = '#050706';
      if (e.type === 'watcher') {
        ctx.beginPath(); ctx.ellipse(0, -ph * 0.94, ph * 0.055, ph * 0.075, 0, 0, 7); ctx.fill();
        ctx.fillRect(-ph * 0.055, -ph * 0.9, ph * 0.11, ph * 0.5);
        ctx.fillRect(-ph * 0.05, -ph * 0.44, ph * 0.032, ph * 0.44);
        ctx.fillRect(ph * 0.018, -ph * 0.44, ph * 0.032, ph * 0.44);
        ctx.strokeStyle = '#050706'; ctx.lineWidth = Math.max(1.5, ph * 0.02);
        ctx.beginPath(); ctx.moveTo(-ph * 0.05, -ph * 0.86); ctx.lineTo(-ph * 0.13, -ph * 0.52);
        ctx.moveTo(ph * 0.05, -ph * 0.86); ctx.lineTo(ph * 0.14, -ph * 0.5); ctx.stroke();
        // 눈
        ctx.fillStyle = 'rgba(220,235,225,0.55)';
        ctx.beginPath(); ctx.arc(-ph * 0.02, -ph * 0.94, ph * 0.008 + 0.4, 0, 7); ctx.arc(ph * 0.02, -ph * 0.94, ph * 0.008 + 0.4, 0, 7); ctx.fill();
      } else if (e.type === 'stalker') {
        ctx.beginPath();
        ctx.ellipse(0, -ph * 0.16, ph * 0.2, ph * 0.14, 0, 0, 7);
        ctx.fill();
        ctx.beginPath(); ctx.ellipse(-ph * 0.16, -ph * 0.05, ph * 0.05, ph * 0.09, 0.2, 0, 7); ctx.fill();
        ctx.beginPath(); ctx.ellipse(ph * 0.17, -ph * 0.03, ph * 0.05, ph * 0.09, -0.2, 0, 7); ctx.fill();
        ctx.beginPath(); ctx.ellipse(ph * 0.16, -ph * 0.24, ph * 0.06, ph * 0.08, 0, 0, 7); ctx.fill();
      } else {
        // 모방체: 사람 형상
        ctx.beginPath(); ctx.ellipse(0, -ph * 0.9, ph * 0.075, ph * 0.09, 0, 0, 7); ctx.fill();
        ctx.beginPath(); ctx.moveTo(-ph * 0.07, -ph * 0.83); ctx.lineTo(ph * 0.07, -ph * 0.83);
        ctx.lineTo(ph * 0.09, -ph * 0.36); ctx.lineTo(-ph * 0.09, -ph * 0.36); ctx.fill();
        ctx.fillRect(-ph * 0.075, -ph * 0.36, ph * 0.05, ph * 0.36);
        ctx.fillRect(ph * 0.025, -ph * 0.36, ph * 0.05, ph * 0.36);
        ctx.fillStyle = 'rgba(230,235,225,0.7)';
        ctx.beginPath(); ctx.arc(-ph * 0.028, -ph * 0.9, 0.5 + ph * 0.006, 0, 7); ctx.arc(ph * 0.028, -ph * 0.9, 0.5 + ph * 0.006, 0, 7); ctx.fill();
      }
      ctx.restore();
    }

    if (anomaly) Art.drawAnomaly(ctx, anomaly, bx, by, bw, bh, W, H, hz, t);

    // 노이즈/스캔라인
    Art.filmGrain(ctx, W, H, 0.10);
    ctx.globalAlpha = 0.18; ctx.fillStyle = '#000';
    for (let y = 0; y < H; y += 3) ctx.fillRect(0, y, W, 1);
    ctx.globalAlpha = 1;
    // 롤링 밴드
    const bandY = ((t * 26) % (H + 30)) - 15;
    const bg = ctx.createLinearGradient(0, bandY - 10, 0, bandY + 10);
    bg.addColorStop(0, 'rgba(180,220,210,0)'); bg.addColorStop(0.5, 'rgba(180,220,210,0.06)'); bg.addColorStop(1, 'rgba(180,220,210,0)');
    ctx.fillStyle = bg; ctx.fillRect(0, bandY - 10, W, 20);

    if (glitch > 0.01) {
      const n = Math.ceil(glitch * 7);
      for (let i = 0; i < n; i++) {
        const gy = Math.random() * H, gh = 2 + Math.random() * 10;
        ctx.drawImage(ctx.canvas, 0, gy, W, gh, (Math.random() - 0.5) * glitch * 26, gy, W, gh);
      }
      ctx.fillStyle = `rgba(200,230,220,${glitch * 0.08})`; ctx.fillRect(0, 0, W, H);
    }

    // 오버레이 텍스트
    ctx.fillStyle = 'rgba(190,225,215,0.72)';
    ctx.font = 'bold 9px "JetBrains Mono", monospace';
    ctx.textAlign = 'left';
    ctx.fillText(zone.cam ? zone.cam : 'CAM', 5, 11);
    ctx.textAlign = 'right';
    ctx.fillText(opt.rec ? '● REC' : '○ STBY', W - 5, 11);
    if (opt.rec) {
      ctx.fillStyle = `rgba(230,70,55,${0.45 + 0.55 * Math.abs(Math.sin(t * 2.4))})`;
      ctx.beginPath(); ctx.arc(W - 44, 8, 2.2, 0, 7); ctx.fill();
    }
    ctx.fillStyle = 'rgba(190,225,215,0.45)';
    ctx.font = '8px "JetBrains Mono", monospace';
    ctx.textAlign = 'left';
    ctx.fillText('22:' + U.fmt(Math.floor(t / 60) % 60) + ':' + U.fmt(Math.floor(t) % 60), 5, H - 5);
    ctx.textAlign = 'right';
    ctx.fillText(zone.name, W - 5, H - 5);
    // 비네트
    const vg = ctx.createRadialGradient(W / 2, H / 2, H * 0.2, W / 2, H / 2, H * 0.8);
    vg.addColorStop(0, 'rgba(0,0,0,0)'); vg.addColorStop(1, 'rgba(0,0,0,0.65)');
    ctx.fillStyle = vg; ctx.fillRect(0, 0, W, H);
    ctx.restore();
  };

  function drawZoneFurniture(ctx, id, bx, by, bw, bh, W, H, hz, t) {
    ctx.save();
    ctx.fillStyle = 'rgba(4,8,7,0.92)';
    const drawLockers = (x, y, w, h, n) => {
      for (let i = 0; i < n; i++) {
        ctx.fillRect(x + i * (w / n), y, w / n - 1, h);
        ctx.strokeStyle = 'rgba(120,150,140,0.10)'; ctx.strokeRect(x + i * (w / n), y, w / n - 1, h);
      }
    };
    if (id === 'morgue') {
      // 냉동 캐비닛 3열
      for (let r = 0; r < 3; r++) for (let c = 0; c < 2; c++) {
        const w = bw * 0.19, h = bh * 0.2;
        const x = bx + bw * 0.16 + c * bw * 0.36, y = by + bh * 0.14 + r * bh * 0.26;
        ctx.fillStyle = 'rgba(120,145,145,0.16)'; ctx.fillRect(x, y, w, h);
        ctx.fillStyle = 'rgba(210,225,220,0.20)'; ctx.fillRect(x + w * 0.2, y + h * 0.5, w * 0.6, 1.4);
      }
      // 중앙 해부대
      ctx.fillStyle = 'rgba(5,9,8,0.95)';
      ctx.fillRect(W * 0.28, hz - H * 0.11, W * 0.44, H * 0.05);
      ctx.fillRect(W * 0.32, hz - H * 0.06, W * 0.05, H * 0.06);
      ctx.fillRect(W * 0.63, hz - H * 0.06, W * 0.05, H * 0.06);
    } else if (id === 'power') {
      ctx.fillStyle = 'rgba(5,9,8,0.95)';
      // 배전반 벽
      for (let i = 0; i < 5; i++) {
        const x = bx + bw * 0.08 + i * bw * 0.18;
        ctx.fillStyle = 'rgba(5,9,8,0.95)';
        ctx.fillRect(x, by + bh * 0.2, bw * 0.13, hz - (by + bh * 0.2));
        ctx.fillStyle = 'rgba(88,170,138,0.28)';
        ctx.fillRect(x + bw * 0.02, by + bh * 0.28, bw * 0.03, 2);
        ctx.fillRect(x + bw * 0.02, by + bh * 0.4, bw * 0.03, 2);
        ctx.fillStyle = 'rgba(200,80,50,0.28)';
        ctx.fillRect(x + bw * 0.08, by + bh * 0.34, bw * 0.02, 2);
      }
      // 케이블
      ctx.strokeStyle = 'rgba(6,10,9,0.9)'; ctx.lineWidth = 2;
      for (let i = 0; i < 4; i++) {
        ctx.beginPath(); ctx.moveTo(bx + bw * (0.1 + i * 0.22), by + bh * 0.02);
        ctx.bezierCurveTo(bx + bw * 0.3, by + bh * 0.3, bx + bw * 0.6, by + bh * 0.1, bx + bw * 0.9, by + bh * 0.35);
        ctx.stroke();
      }
    } else if (id === 'stairs') {
      ctx.fillStyle = 'rgba(5,9,8,0.95)';
      for (let i = 0; i < 7; i++) {
        const w = bw * (0.5 - i * 0.05), x = W / 2 - w / 2;
        const y = hz - (i + 1) * (bh * 0.1);
        ctx.fillRect(x, y, w, bh * 0.09);
      }
      ctx.fillStyle = 'rgba(4,8,7,0.95)';
      ctx.fillRect(bx, by, bw * 0.08, bh);
    } else if (id === 'or') {
      // 수술대 + 무영등
      ctx.fillStyle = 'rgba(5,9,8,0.95)';
      ctx.fillRect(W * 0.3, hz - H * 0.1, W * 0.4, H * 0.045);
      ctx.fillRect(W * 0.46, hz - H * 0.16, W * 0.08, H * 0.06);
      ctx.beginPath(); ctx.arc(W / 2, by + bh * 0.22, W * 0.07, 0, 7); ctx.fill();
      ctx.strokeStyle = 'rgba(8,14,12,0.95)'; ctx.lineWidth = 2;
      ctx.beginPath(); ctx.moveTo(W / 2, by + bh * 0.22); ctx.lineTo(W / 2, 0); ctx.stroke();
      // 기구 트레이
      for (let i = 0; i < 3; i++) {
        ctx.fillStyle = 'rgba(120,150,145,0.16)';
        ctx.fillRect(bx + bw * 0.08 + i * bw * 0.28, by + bh * 0.55, bw * 0.16, 2);
      }
      // 커튼
      ctx.fillStyle = 'rgba(140,165,158,0.10)';
      for (let i = 0; i < 4; i++) ctx.fillRect(bx + bw * (0.02 + i * 0.25), by, bw * 0.2, bh * 0.9);
    } else if (id === 'lobby') {
      // 접수 데스크 + 의자
      ctx.fillStyle = 'rgba(5,9,8,0.95)';
      ctx.fillRect(bx + bw * 0.2, hz - H * 0.16, bw * 0.6, H * 0.15);
      ctx.fillRect(bx + bw * 0.26, by + bh * 0.34, bw * 0.48, bh * 0.16);
      for (let i = 0; i < 4; i++) {
        ctx.fillStyle = 'rgba(5,9,8,0.9)';
        ctx.fillRect(W * 0.2 + i * W * 0.16, hz + H * 0.03, W * 0.07, H * 0.05);
      }
      // 형광등 꺼짐
      ctx.fillStyle = 'rgba(120,150,145,0.10)'; ctx.fillRect(bx + bw * 0.3, by + 3, bw * 0.4, 2);
    } else if (id === 'corridor') {
      // 긴 복도 원근
      ctx.strokeStyle = 'rgba(120,150,140,0.10)'; ctx.lineWidth = 2;
      for (let i = 0; i < 5; i++) {
        ctx.beginPath(); ctx.moveTo(0, by + bh * (0.15 + i * 0.18)); ctx.lineTo(W, by + bh * (0.15 + i * 0.18)); ctx.stroke();
      }
      // 천장 등
      for (let i = 0; i < 3; i++) {
        const s = 1 - i * 0.24;
        ctx.fillStyle = `rgba(150,205,190,${0.04 + i * 0.03})`;
        ctx.fillRect(W / 2 - bw * s * 0.16, by + bh * (0.05 + i * 0.13), bw * s * 0.32, 2);
      }
      // 문
      ctx.fillStyle = 'rgba(4,8,7,0.95)';
      ctx.fillRect(bx + bw * 0.05, hz - bh * 0.5, bw * 0.14, bh * 0.5);
      ctx.fillRect(bx + bw * 0.8, hz - bh * 0.5, bw * 0.14, bh * 0.5);
    }
    ctx.restore();
  }

  /* 이상현상 드로잉 */
  Art.drawAnomaly = function (ctx, a, bx, by, bw, bh, W, H, hz, t) {
    const k = a.type;
    ctx.save();
    if (k === 'mannequin') {
      // 마네킹이 카메라를 정면
      const x = bx + bw * (a.p || 0.72), y = hz - H * 0.02;
      const h = H * 0.36;
      ctx.fillStyle = '#ded6c2';
      ctx.beginPath(); ctx.ellipse(x, y - h * 0.92, h * 0.055, h * 0.07, 0, 0, 7); ctx.fill();
      ctx.beginPath(); ctx.moveTo(x - h * 0.07, y - h * 0.83); ctx.lineTo(x + h * 0.07, y - h * 0.83);
      ctx.lineTo(x + h * 0.05, y - h * 0.42); ctx.lineTo(x - h * 0.05, y - h * 0.42); ctx.fill();
      ctx.fillRect(x - h * 0.09, y - h * 0.8, h * 0.03, h * 0.38);
      ctx.fillRect(x + h * 0.06, y - h * 0.8, h * 0.03, h * 0.38);
      ctx.fillRect(x - h * 0.05, y - h * 0.42, h * 0.035, h * 0.42);
      ctx.fillRect(x + h * 0.015, y - h * 0.42, h * 0.035, h * 0.42);
      ctx.fillStyle = 'rgba(30,24,20,0.5)';
      ctx.beginPath(); ctx.ellipse(x, y - h * 0.92, h * 0.03, h * 0.045, 0, 0, 7); ctx.fill();
    } else if (k === 'blood') {
      ctx.globalAlpha = 0.75;
      const x = bx + bw * (a.p || 0.3), y = by + bh * (0.25 + (a.q || 0) * 0.4);
      ctx.fillStyle = '#5e0f0b';
      ctx.beginPath(); ctx.ellipse(x, y, bw * 0.1, bh * 0.18, 0.2, 0, 7); ctx.fill();
      for (let i = 0; i < 6; i++) {
        ctx.fillRect(x - bw * 0.06 + i * bw * 0.022, y + bh * 0.1, 2 + (i % 3), bh * (0.08 + (i % 4) * 0.05));
      }
      // 손자국
      ctx.globalAlpha = 0.55;
      ctx.beginPath(); ctx.ellipse(x + bw * 0.1, y - bh * 0.06, bw * 0.02, bh * 0.05, 0.3, 0, 7); ctx.fill();
    } else if (k === 'stare') {
      // 카메라를 뚫어져라 보는 그림자
      const w = W * 0.44, h = H * 0.72, x = W / 2, y = hz + 4;
      const g = ctx.createRadialGradient(x, y - h * 0.8, 2, x, y - h * 0.5, w * 0.8);
      g.addColorStop(0, 'rgba(2,4,4,0.98)'); g.addColorStop(1, 'rgba(2,4,4,0)');
      ctx.fillStyle = g;
      ctx.beginPath(); ctx.ellipse(x, y - h * 0.82, w * 0.26, h * 0.14, 0, 0, 7); ctx.fill();
      ctx.beginPath(); ctx.moveTo(x - w * 0.23, y - h * 0.74); ctx.lineTo(x + w * 0.23, y - h * 0.74);
      ctx.lineTo(x + w * 0.3, y - h * 0.2); ctx.lineTo(x - w * 0.3, y - h * 0.2); ctx.fill();
      ctx.fillRect(x - w * 0.08, y - h * 0.2, w * 0.06, h * 0.2);
      ctx.fillRect(x + w * 0.02, y - h * 0.2, w * 0.06, h * 0.2);
      // 눈
      // 윤곽 하이라이트
      ctx.strokeStyle = 'rgba(175,210,200,0.16)'; ctx.lineWidth = 3;
      ctx.beginPath(); ctx.ellipse(x, y - h * 0.82, w * 0.27, h * 0.15, 0, 0, 7); ctx.stroke();
      ctx.fillStyle = 'rgba(245,255,250,0.95)';
      const er = 2.6 + Math.sin(t * 3) * 0.6;
      ctx.beginPath(); ctx.arc(x - w * 0.075, y - h * 0.85, er, 0, 7);
      ctx.arc(x + w * 0.075, y - h * 0.85, er, 0, 7); ctx.fill();
      // 입
      ctx.strokeStyle = 'rgba(210,235,225,0.35)'; ctx.lineWidth = 1.6;
      ctx.beginPath(); ctx.ellipse(x, y - h * 0.72, w * 0.05, h * 0.035, 0, 0, 7); ctx.stroke();
    } else if (k === 'inverted') {
      // 거꾸로 매달린 실루엣
      const x = bx + bw * (a.p || 0.5), top = by + bh * 0.05;
      ctx.fillStyle = 'rgba(3,6,5,0.95)';
      ctx.beginPath(); ctx.ellipse(x, top + bh * 0.3, bw * 0.05, bh * 0.1, 0, 0, 7); ctx.fill();
      ctx.fillRect(x - bw * 0.005, top, bw * 0.01, bh * 0.2);
      ctx.beginPath(); ctx.moveTo(x - bw * 0.06, top + bh * 0.34); ctx.lineTo(x + bw * 0.06, top + bh * 0.34);
      ctx.lineTo(x + bw * 0.04, top + bh * 0.58); ctx.lineTo(x - bw * 0.04, top + bh * 0.58); ctx.fill();
      ctx.fillRect(x - bw * 0.055, top + bh * 0.54, bw * 0.02, bh * 0.3);
      ctx.fillRect(x + bw * 0.035, top + bh * 0.54, bw * 0.02, bh * 0.3);
    } else if (k === 'swarm') {
      // 물체 증식 (의자/마네킹 다수)
      for (let i = 0; i < 9; i++) {
        const x = bx + bw * (0.08 + (i * 0.37 % 0.84));
        const y = hz + (i % 3) * 6;
        const h = H * (0.06 + (i % 3) * 0.012);
        ctx.fillStyle = 'rgba(190,186,170,0.55)';
        ctx.fillRect(x, y - h, h * 0.35, h * 0.12);
        ctx.fillRect(x + h * 0.14, y - h * 0.88, h * 0.06, h * 0.88);
        ctx.fillRect(x + h * 0.02, y - h * 0.88, h * 0.3, h * 0.08);
      }
    } else if (k === 'face') {
      // 렌즈를 덮은 얼굴
      const g = ctx.createRadialGradient(W / 2, H / 2, 4, W / 2, H / 2, W * 0.45);
      g.addColorStop(0, 'rgba(150,150,140,0.10)'); g.addColorStop(1, 'rgba(0,0,0,0)');
      ctx.fillStyle = g; ctx.fillRect(0, 0, W, H);
      ctx.fillStyle = 'rgba(2,4,4,0.9)';
      ctx.beginPath(); ctx.ellipse(W / 2, H * 0.55, W * 0.22, H * 0.3, 0, 0, 7); ctx.fill();
      ctx.fillStyle = 'rgba(200,210,200,0.5)';
      ctx.beginPath(); ctx.ellipse(W / 2 - W * 0.07, H * 0.46, W * 0.03, H * 0.02, 0, 0, 7); ctx.fill();
      ctx.beginPath(); ctx.ellipse(W / 2 + W * 0.07, H * 0.46, W * 0.03, H * 0.02, 0, 0, 7); ctx.fill();
    }
    ctx.restore();
  };

  Art.filmGrain = function (ctx, w, h, alpha) {
    const n = Math.floor(w * h * 0.045);
    ctx.save();
    ctx.globalAlpha = alpha == null ? 0.12 : alpha;
    for (let i = 0; i < n; i++) {
      const x = Math.random() * w, y = Math.random() * h;
      const v = Math.random() * 255 | 0;
      ctx.fillStyle = `rgba(${v},${v},${v},${Math.random() * 0.5})`;
      ctx.fillRect(x, y, 1.3, 1.3);
    }
    ctx.restore();
  };
})();
