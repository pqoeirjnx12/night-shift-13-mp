/* 플레이타임 : 블루 핸드 — 절차적 텍스처/아트 (3D·2D 공용) */
(function () {
  const PT = (window.PT = window.PT || {});
  const U = PT.U;
  const Art = (PT.Art = {});

  const cache = Object.create(null);
  const texCache = Object.create(null);
  Art.cache = cache;

  const FONT_DISPLAY = '"Black Han Sans","Jua","Pretendard",sans-serif';
  const FONT_READ = '"Pretendard","Jua",sans-serif';

  function cv(w, h) { return U.makeCanvas(w, h || w); }
  function grain(ctx, w, h, amt, seed) {
    const r = U.rng(seed || 7);
    const img = ctx.getImageData(0, 0, w, h);
    const d = img.data;
    for (let i = 0; i < d.length; i += 4) {
      const n = (r() - 0.5) * amt;
      d[i] += n; d[i + 1] += n; d[i + 2] += n;
    }
    ctx.putImageData(img, 0, 0);
  }
  function blotches(ctx, w, h, n, color, seed, alpha, rad) {
    const r = U.rng(seed || 3);
    ctx.save();
    for (let i = 0; i < n; i++) {
      const x = r() * w, y = r() * h, rr = (rad || 0.16) * w * (0.25 + r());
      const g = ctx.createRadialGradient(x, y, 0, x, y, rr);
      g.addColorStop(0, color);
      g.addColorStop(1, 'rgba(0,0,0,0)');
      ctx.globalAlpha = alpha == null ? 0.18 : alpha * (0.35 + r());
      ctx.fillStyle = g;
      ctx.beginPath(); ctx.arc(x, y, rr, 0, 6.2832); ctx.fill();
    }
    ctx.restore();
  }
  function cracks(ctx, w, h, n, seed, col) {
    const r = U.rng(seed || 11);
    ctx.save();
    ctx.strokeStyle = col || 'rgba(0,0,0,0.35)';
    ctx.lineCap = 'round';
    for (let i = 0; i < n; i++) {
      let x = r() * w, y = r() * h;
      ctx.beginPath(); ctx.moveTo(x, y);
      ctx.lineWidth = 0.6 + r() * 1.6;
      const steps = 3 + Math.floor(r() * 6);
      for (let k = 0; k < steps; k++) {
        x += (r() - 0.5) * w * 0.16;
        y += (r() - 0.35) * h * 0.16;
        ctx.lineTo(x, y);
      }
      ctx.stroke();
    }
    ctx.restore();
  }
  function star(ctx, x, y, r, points, rot) {
    ctx.beginPath();
    for (let i = 0; i < points * 2; i++) {
      const a = (i * Math.PI) / points + (rot || 0);
      const rr = i % 2 ? r * 0.42 : r;
      const px = x + Math.cos(a) * rr, py = y + Math.sin(a) * rr;
      i ? ctx.lineTo(px, py) : ctx.moveTo(px, py);
    }
    ctx.closePath();
  }
  function poppyFlower(ctx, x, y, R, petal, center, rot) {
    ctx.save();
    ctx.translate(x, y); ctx.rotate(rot || 0);
    for (let i = 0; i < 5; i++) {
      ctx.save();
      ctx.rotate((i * Math.PI * 2) / 5);
      const g = ctx.createRadialGradient(0, -R * 0.55, R * 0.05, 0, -R * 0.55, R * 0.62);
      g.addColorStop(0, petal[0]); g.addColorStop(1, petal[1]);
      ctx.fillStyle = g;
      ctx.beginPath();
      ctx.ellipse(0, -R * 0.52, R * 0.40, R * 0.56, 0, 0, 6.2832);
      ctx.fill();
      ctx.strokeStyle = 'rgba(60,0,10,0.28)'; ctx.lineWidth = Math.max(1, R * 0.03);
      ctx.stroke();
      ctx.restore();
    }
    const cg = ctx.createRadialGradient(0, 0, 0, 0, 0, R * 0.30);
    cg.addColorStop(0, center[0]); cg.addColorStop(1, center[1]);
    ctx.fillStyle = cg;
    ctx.beginPath(); ctx.arc(0, 0, R * 0.30, 0, 6.2832); ctx.fill();
    ctx.fillStyle = 'rgba(255,240,180,0.55)';
    for (let i = 0; i < 12; i++) {
      const a = (i / 12) * 6.2832, rr = R * (0.12 + Math.random() * 0.13);
      ctx.beginPath(); ctx.arc(Math.cos(a) * rr, Math.sin(a) * rr, R * 0.018, 0, 6.2832); ctx.fill();
    }
    ctx.restore();
  }
  Art.poppyFlower = poppyFlower;
  Art.star = star;

  /* ===================== 바닥/벽 재질 ===================== */
  function wallpaper(opts) {
    const S = 512, c = cv(S), ctx = c.getContext('2d');
    const base = opts.base, stripe = opts.stripe, motif = opts.motif;
    ctx.fillStyle = base; ctx.fillRect(0, 0, S, S);
    // 세로 줄무늬
    ctx.globalAlpha = 0.35;
    for (let x = 0; x < S; x += 64) {
      ctx.fillStyle = stripe; ctx.fillRect(x, 0, 26, S);
    }
    ctx.globalAlpha = 1;
    // 별/꽃 문양 반복
    ctx.fillStyle = motif;
    for (let y = 0; y < S; y += 128) {
      for (let x = 0; x < S; x += 128) {
        const ox = (Math.floor(y / 128) % 2) * 64;
        ctx.save();
        ctx.globalAlpha = 0.5;
        star(ctx, x + ox + 32, y + 64, 17, 4, Math.PI / 4);
        ctx.fill();
        ctx.globalAlpha = 0.28;
        ctx.beginPath(); ctx.arc(x + ox + 32, y + 64, 5, 0, 6.2832); ctx.fill();
        ctx.restore();
      }
    }
    // 상단 몰딩 / 하단 걸레받이
    ctx.fillStyle = 'rgba(0,0,0,0.20)'; ctx.fillRect(0, 0, S, 22);
    ctx.fillStyle = 'rgba(255,255,255,0.06)'; ctx.fillRect(0, 22, S, 5);
    ctx.fillStyle = opts.skirting || 'rgba(40,32,22,0.55)';
    ctx.fillRect(0, S - 46, S, 46);
    ctx.fillStyle = 'rgba(255,255,255,0.07)'; ctx.fillRect(0, S - 48, S, 3);
    // 얼룩 · 긁힘 · 벗겨짐
    blotches(ctx, S, S, 16, opts.stain || 'rgba(70,50,20,0.9)', opts.seed || 21, 0.10, 0.22);
    blotches(ctx, S, S, 8, 'rgba(0,0,0,0.9)', (opts.seed || 21) + 5, 0.10, 0.3);
    cracks(ctx, S, S, 9, (opts.seed || 21) + 9, 'rgba(30,22,12,0.22)');
    const r = U.rng((opts.seed || 21) + 2);
    for (let i = 0; i < 26; i++) {
      ctx.strokeStyle = 'rgba(255,255,255,' + (0.02 + r() * 0.05) + ')';
      ctx.lineWidth = 0.5 + r() * 1.4;
      ctx.beginPath();
      const x = r() * S, y = r() * S;
      ctx.moveTo(x, y); ctx.lineTo(x + (r() - 0.5) * 60, y + r() * 90);
      ctx.stroke();
    }
    grain(ctx, S, S, 16, (opts.seed || 21) + 4);
    return c;
  }

  function concreteWall(opts) {
    const S = 512, c = cv(S), ctx = c.getContext('2d');
    ctx.fillStyle = opts.base || '#5b6058'; ctx.fillRect(0, 0, S, S);
    const r = U.rng((opts.seed || 5));
    for (let i = 0; i < 1400; i++) {
      ctx.fillStyle = 'rgba(' + (r() > 0.5 ? '255,255,255' : '0,0,0') + ',' + (0.01 + r() * 0.05) + ')';
      ctx.fillRect(r() * S, r() * S, 1 + r() * 3, 1 + r() * 3);
    }
    for (let y = 0; y < S; y += 128) {
      ctx.fillStyle = 'rgba(0,0,0,0.12)'; ctx.fillRect(0, y, S, 2);
      ctx.fillStyle = 'rgba(255,255,255,0.04)'; ctx.fillRect(0, y + 2, S, 1);
    }
    blotches(ctx, S, S, 20, 'rgba(30,26,20,0.9)', (opts.seed || 5) + 3, 0.12, 0.25);
    blotches(ctx, S, S, 7, 'rgba(120,70,30,0.9)', (opts.seed || 5) + 8, 0.10, 0.14);
    cracks(ctx, S, S, 12, (opts.seed || 5) + 1, 'rgba(0,0,0,0.3)');
    grain(ctx, S, S, 18, (opts.seed || 5) + 6);
    return c;
  }

  function floorTiles(opts) {
    const S = 512, c = cv(S), ctx = c.getContext('2d');
    const n = opts.n || 4, t = S / n;
    for (let y = 0; y < n; y++) for (let x = 0; x < n; x++) {
      const r = U.rng((opts.seed || 1) * 97 + x * 31 + y * 17);
      const v = (r() - 0.5) * (opts.vary == null ? 14 : opts.vary);
      ctx.fillStyle = shade(opts.base || '#9aa3a1', v);
      ctx.fillRect(x * t, y * t, t, t);
      ctx.fillStyle = 'rgba(255,255,255,0.05)';
      ctx.fillRect(x * t + 2, y * t + 2, t - 4, 3);
      ctx.fillStyle = 'rgba(0,0,0,0.06)';
      ctx.fillRect(x * t + 2, y * t + t - 5, t - 4, 3);
    }
    ctx.strokeStyle = opts.grout || 'rgba(30,30,28,0.55)';
    ctx.lineWidth = opts.n > 6 ? 1 : 3;
    for (let i = 0; i <= n; i++) {
      ctx.beginPath(); ctx.moveTo(i * t, 0); ctx.lineTo(i * t, S); ctx.stroke();
      ctx.beginPath(); ctx.moveTo(0, i * t); ctx.lineTo(S, i * t); ctx.stroke();
    }
    blotches(ctx, S, S, 14, 'rgba(25,22,16,0.9)', (opts.seed || 1) + 4, 0.10, 0.3);
    if (opts.scuffs !== false) cracks(ctx, S, S, 5, (opts.seed || 1) + 7, 'rgba(0,0,0,0.14)');
    grain(ctx, S, S, 12, (opts.seed || 1) + 2);
    return c;
  }

  function metalPlate(opts) {
    const S = 512, c = cv(S), ctx = c.getContext('2d');
    ctx.fillStyle = opts.base || '#6b7378'; ctx.fillRect(0, 0, S, S);
    const r = U.rng((opts.seed || 9));
    for (let i = 0; i < 900; i++) {
      ctx.fillStyle = 'rgba(' + (r() > 0.5 ? '255,255,255' : '20,24,26') + ',' + (r() * 0.05) + ')';
      ctx.fillRect(r() * S, r() * S, 1 + r() * 2, 8 + r() * 40);
    }
    // 이음매
    ctx.strokeStyle = 'rgba(20,24,26,0.55)'; ctx.lineWidth = 3;
    ctx.beginPath(); ctx.moveTo(0, S / 2); ctx.lineTo(S, S / 2); ctx.stroke();
    ctx.beginPath(); ctx.moveTo(S / 2, 0); ctx.lineTo(S / 2, S); ctx.stroke();
    ctx.strokeStyle = 'rgba(255,255,255,0.07)'; ctx.lineWidth = 1.5;
    ctx.beginPath(); ctx.moveTo(0, S / 2 + 3); ctx.lineTo(S, S / 2 + 3); ctx.stroke();
    // 리벳
    for (let y = 20; y < S; y += 118) for (let x = 20; x < S; x += 118) {
      const g = ctx.createRadialGradient(x - 2, y - 2, 0, x, y, 7);
      g.addColorStop(0, 'rgba(255,255,255,0.5)'); g.addColorStop(1, 'rgba(20,24,26,0.5)');
      ctx.fillStyle = g; ctx.beginPath(); ctx.arc(x + 40, y, 6, 0, 6.2832); ctx.fill();
    }
    blotches(ctx, S, S, 12, 'rgba(122,68,26,0.9)', (opts.seed || 9) + 2, 0.30, 0.18);
    blotches(ctx, S, S, 6, 'rgba(60,30,10,0.9)', (opts.seed || 9) + 6, 0.36, 0.09);
    grain(ctx, S, S, 16, (opts.seed || 9) + 3);
    return c;
  }

  function floorPlate(opts) {
    const S = 512, c = cv(S), ctx = c.getContext('2d');
    ctx.fillStyle = opts.base || '#4b5157'; ctx.fillRect(0, 0, S, S);
    const r = U.rng((opts.seed || 13));
    // 다이아몬드 패턴 널판
    ctx.strokeStyle = 'rgba(0,0,0,0.30)'; ctx.lineWidth = 4;
    const step = 64;
    for (let y = -S; y < S * 2; y += step) {
      ctx.beginPath(); ctx.moveTo(0, y); ctx.lineTo(S, y + S * 0.5); ctx.stroke();
      ctx.beginPath(); ctx.moveTo(0, y + S * 0.5); ctx.lineTo(S, y); ctx.stroke();
    }
    ctx.strokeStyle = 'rgba(255,255,255,0.05)'; ctx.lineWidth = 1.5;
    for (let y = -S; y < S * 2; y += step) {
      ctx.beginPath(); ctx.moveTo(0, y + 2); ctx.lineTo(S, y + S * 0.5 + 2); ctx.stroke();
    }
    for (let i = 0; i < 700; i++) {
      ctx.fillStyle = 'rgba(' + (r() > 0.5 ? '255,255,255' : '0,0,0') + ',' + (r() * 0.045) + ')';
      ctx.fillRect(r() * S, r() * S, 2 + r() * 3, 2 + r() * 3);
    }
    blotches(ctx, S, S, 14, 'rgba(110,60,22,0.9)', (opts.seed || 13) + 1, 0.26, 0.2);
    blotches(ctx, S, S, 9, 'rgba(0,0,0,0.9)', (opts.seed || 13) + 5, 0.20, 0.28);
    grain(ctx, S, S, 14, (opts.seed || 13) + 2);
    return c;
  }

  function woodFloor(opts) {
    const S = 512, c = cv(S), ctx = c.getContext('2d');
    const r = U.rng((opts.seed || 31));
    ctx.fillStyle = opts.base || '#6b4a2c'; ctx.fillRect(0, 0, S, S);
    const pw = 64, rows = 8;
    for (let y = 0; y < rows; y++) {
      const off = (y % 2) * (pw / 2);
      for (let x = -pw; x < S + pw; x += pw) {
        const v = (r() - 0.5) * 26;
        ctx.fillStyle = shade(opts.base || '#6b4a2c', v);
        ctx.fillRect(x + off, y * (S / rows), pw - 2, S / rows - 2);
        // 나뭇결
        for (let k = 0; k < 5; k++) {
          ctx.strokeStyle = 'rgba(0,0,0,' + (0.04 + r() * 0.07) + ')';
          ctx.lineWidth = 0.7 + r();
          ctx.beginPath();
          const yy = y * (S / rows) + 4 + r() * (S / rows - 8);
          ctx.moveTo(x + off + 2, yy);
          ctx.bezierCurveTo(x + off + pw * 0.3, yy + (r() - 0.5) * 6, x + off + pw * 0.7, yy + (r() - 0.5) * 6, x + off + pw - 2, yy);
          ctx.stroke();
        }
        ctx.fillStyle = 'rgba(0,0,0,0.20)';
        ctx.fillRect(x + off, y * (S / rows) + S / rows - 3, pw - 2, 2);
      }
    }
    blotches(ctx, S, S, 10, 'rgba(30,16,6,0.9)', (opts.seed || 31) + 2, 0.14, 0.25);
    grain(ctx, S, S, 12, (opts.seed || 31) + 3);
    return c;
  }

  function carpet(opts) {
    const S = 512, c = cv(S), ctx = c.getContext('2d');
    ctx.fillStyle = opts.base || '#7b1b24'; ctx.fillRect(0, 0, S, S);
    const r = U.rng((opts.seed || 41));
    for (let i = 0; i < 24000; i++) {
      ctx.fillStyle = 'rgba(' + (r() > 0.5 ? '255,220,200' : '20,0,0') + ',' + (r() * 0.055) + ')';
      ctx.fillRect(r() * S, r() * S, 1, 1 + r() * 2);
    }
    // 문양
    ctx.strokeStyle = 'rgba(232,190,120,0.16)'; ctx.lineWidth = 3;
    for (let y = 32; y < S; y += 96) for (let x = 32; x < S; x += 96) {
      star(ctx, x, y, 22, 6, 0); ctx.stroke();
      ctx.beginPath(); ctx.arc(x, y, 8, 0, 6.2832); ctx.stroke();
    }
    blotches(ctx, S, S, 12, 'rgba(0,0,0,0.9)', (opts.seed || 41) + 1, 0.16, 0.3);
    grain(ctx, S, S, 18, (opts.seed || 41) + 3);
    return c;
  }

  function ventMetal(opts) {
    const S = 512, c = cv(S), ctx = c.getContext('2d');
    ctx.fillStyle = opts.base || '#5a636a'; ctx.fillRect(0, 0, S, S);
    const r = U.rng((opts.seed || 51));
    for (let x = 0; x < S; x += 42) {
      ctx.fillStyle = 'rgba(0,0,0,0.22)'; ctx.fillRect(x, 0, 6, S);
      ctx.fillStyle = 'rgba(255,255,255,0.10)'; ctx.fillRect(x + 6, 0, 3, S);
    }
    for (let y = 0; y < S; y += 128) {
      ctx.fillStyle = 'rgba(0,0,0,0.30)'; ctx.fillRect(0, y, S, 4);
      ctx.fillStyle = 'rgba(255,255,255,0.08)'; ctx.fillRect(0, y + 4, S, 2);
    }
    for (let i = 0; i < 60; i++) {
      ctx.fillStyle = 'rgba(20,16,12,' + (r() * 0.08) + ')';
      ctx.fillRect(r() * S, r() * S, 6 + r() * 40, 1 + r() * 3);
    }
    blotches(ctx, S, S, 10, 'rgba(120,70,26,0.9)', (opts.seed || 51) + 2, 0.22, 0.18);
    grain(ctx, S, S, 14, (opts.seed || 51) + 4);
    return c;
  }

  function shade(hex, amt) {
    const h = hex.replace('#', '');
    let r = parseInt(h.substr(0, 2), 16), g = parseInt(h.substr(2, 2), 16), b = parseInt(h.substr(4, 2), 16);
    r = U.clamp(Math.round(r + amt), 0, 255);
    g = U.clamp(Math.round(g + amt), 0, 255);
    b = U.clamp(Math.round(b + amt), 0, 255);
    return 'rgb(' + r + ',' + g + ',' + b + ')';
  }
  Art.shade = shade;

  /* ===================== 포스터 · 표지판 ===================== */
  function posterBase(ctx, w, h) {
    ctx.fillStyle = '#efe6cf'; ctx.fillRect(0, 0, w, h);
    ctx.strokeStyle = 'rgba(0,0,0,0.25)'; ctx.lineWidth = 4; ctx.strokeRect(3, 3, w - 6, h - 6);
  }
  function torn(ctx, w, h, seed) {
    const r = U.rng(seed || 4);
    ctx.globalCompositeOperation = 'destination-out';
    for (let i = 0; i < 26; i++) {
      const x = r() * w, y = r() * (r() > 0.5 ? h : 0);
      ctx.beginPath();
      ctx.ellipse(x, y, 4 + r() * 18, 4 + r() * 22, r() * 3, 0, 6.2832);
      ctx.fill();
    }
    ctx.globalCompositeOperation = 'source-over';
  }
  function drawHuggyHead(ctx, x, y, R) {
    ctx.save();
    ctx.translate(x, y);
    // 팔 · 몸통 실루엣
    ctx.fillStyle = '#2f6fd0';
    ctx.beginPath(); ctx.ellipse(0, R * 1.75, R * 0.85, R * 1.0, 0, 0, 6.2832); ctx.fill();
    // 머리
    const g = ctx.createRadialGradient(-R * 0.2, -R * 0.3, R * 0.1, 0, 0, R);
    g.addColorStop(0, '#6fb3ff'); g.addColorStop(1, '#1f4f9e');
    ctx.fillStyle = g;
    ctx.beginPath(); ctx.ellipse(0, 0, R * 0.86, R * 0.92, 0, 0, 6.2832); ctx.fill();
    // 귀(털)
    ctx.fillStyle = '#2a63b8';
    for (let s = -1; s <= 1; s += 2) {
      ctx.beginPath(); ctx.ellipse(s * R * 0.72, -R * 0.42, R * 0.22, R * 0.3, s * 0.4, 0, 6.2832); ctx.fill();
    }
    // 눈
    for (let s = -1; s <= 1; s += 2) {
      ctx.fillStyle = '#fff';
      ctx.beginPath(); ctx.ellipse(s * R * 0.34, -R * 0.18, R * 0.24, R * 0.27, 0, 0, 6.2832); ctx.fill();
      ctx.fillStyle = '#0a0a12';
      ctx.beginPath(); ctx.arc(s * R * 0.34 + s * R * 0.04, -R * 0.16, R * 0.115, 0, 6.2832); ctx.fill();
      ctx.fillStyle = 'rgba(255,255,255,0.85)';
      ctx.beginPath(); ctx.arc(s * R * 0.34 + s * R * 0.01, -R * 0.22, R * 0.035, 0, 6.2832); ctx.fill();
    }
    // 입 · 이빨
    ctx.fillStyle = '#0d0e14';
    ctx.beginPath(); ctx.ellipse(0, R * 0.34, R * 0.42, R * 0.34, 0, 0, 6.2832); ctx.fill();
    ctx.fillStyle = '#f4f2e6';
    for (let i = -3; i <= 3; i++) {
      const tx = i * R * 0.115;
      ctx.beginPath();
      ctx.moveTo(tx - R * 0.045, R * 0.06);
      ctx.lineTo(tx + R * 0.045, R * 0.06);
      ctx.lineTo(tx, R * 0.22);
      ctx.closePath(); ctx.fill();
      ctx.beginPath();
      ctx.moveTo(tx - R * 0.04, R * 0.66);
      ctx.lineTo(tx + R * 0.04, R * 0.66);
      ctx.lineTo(tx, R * 0.50);
      ctx.closePath(); ctx.fill();
    }
    ctx.restore();
  }
  Art.drawHuggyHead = drawHuggyHead;

  function drawPoppyDoll(ctx, x, y, R, eyesOpen, glow) {
    ctx.save();
    ctx.translate(x, y);
    // 드레스
    ctx.fillStyle = '#c8342f';
    ctx.beginPath();
    ctx.moveTo(-R * 0.55, R * 0.9); ctx.lineTo(R * 0.55, R * 0.9);
    ctx.lineTo(R * 0.3, R * 0.1); ctx.lineTo(-R * 0.3, R * 0.1);
    ctx.closePath(); ctx.fill();
    // 다리
    ctx.strokeStyle = '#e9c9a3'; ctx.lineWidth = R * 0.11; ctx.lineCap = 'round';
    ctx.beginPath(); ctx.moveTo(-R * 0.16, R * 0.86); ctx.lineTo(-R * 0.2, R * 1.05); ctx.stroke();
    ctx.beginPath(); ctx.moveTo(R * 0.16, R * 0.86); ctx.lineTo(R * 0.2, R * 1.05); ctx.stroke();
    // 머리
    const g = ctx.createRadialGradient(-R * 0.15, -R * 0.25, R * 0.05, 0, 0, R * 0.5);
    g.addColorStop(0, '#f6dfc0'); g.addColorStop(1, '#dcae83');
    ctx.fillStyle = g;
    ctx.beginPath(); ctx.ellipse(0, -R * 0.12, R * 0.30, R * 0.33, 0, 0, 6.2832); ctx.fill();
    // 머리카락
    ctx.fillStyle = '#e8a33c';
    ctx.beginPath(); ctx.ellipse(0, -R * 0.30, R * 0.34, R * 0.26, 0, Math.PI, 6.2832); ctx.fill();
    ctx.beginPath(); ctx.ellipse(-R * 0.30, -R * 0.05, R * 0.10, R * 0.34, 0.15, 0, 6.2832); ctx.fill();
    ctx.beginPath(); ctx.ellipse(R * 0.30, -R * 0.05, R * 0.10, R * 0.34, -0.15, 0, 6.2832); ctx.fill();
    // 눈
    ctx.fillStyle = eyesOpen ? '#141018' : '#7c5f4a';
    for (let s = -1; s <= 1; s += 2) {
      if (eyesOpen) {
        ctx.beginPath(); ctx.ellipse(s * R * 0.105, -R * 0.10, R * 0.062, R * 0.075, 0, 0, 6.2832); ctx.fill();
        if (glow) {
          ctx.fillStyle = 'rgba(255,240,160,0.9)';
          ctx.beginPath(); ctx.arc(s * R * 0.105, -R * 0.11, R * 0.020, 0, 6.2832); ctx.fill();
          ctx.fillStyle = eyesOpen ? '#141018' : '#7c5f4a';
        }
      } else {
        ctx.strokeStyle = '#7c5f4a'; ctx.lineWidth = R * 0.02;
        ctx.beginPath(); ctx.moveTo(s * R * 0.06, -R * 0.10); ctx.lineTo(s * R * 0.16, -R * 0.10); ctx.stroke();
      }
    }
    // 입
    ctx.strokeStyle = '#a4404d'; ctx.lineWidth = R * 0.022;
    ctx.beginPath(); ctx.arc(0, R * 0.02, R * 0.06, 0.2, Math.PI - 0.2); ctx.stroke();
    // 볼
    ctx.fillStyle = 'rgba(214,120,120,0.35)';
    ctx.beginPath(); ctx.arc(-R * 0.19, R * 0.0, R * 0.05, 0, 6.2832); ctx.fill();
    ctx.beginPath(); ctx.arc(R * 0.19, R * 0.0, R * 0.05, 0, 6.2832); ctx.fill();
    ctx.restore();
  }
  Art.drawPoppyDoll = drawPoppyDoll;

  function poster(kind) {
    const W = 384, H = 512, c = cv(W, H), ctx = c.getContext('2d');
    if (kind === 'playtime') {
      ctx.fillStyle = '#123a6e'; ctx.fillRect(0, 0, W, H);
      const g = ctx.createLinearGradient(0, 0, W, H);
      g.addColorStop(0, '#1d4f92'); g.addColorStop(1, '#0b2347');
      ctx.fillStyle = g; ctx.fillRect(0, 0, W, H);
      ctx.fillStyle = '#ffd94a';
      ctx.font = '900 64px ' + FONT_DISPLAY;
      ctx.textAlign = 'center';
      ctx.fillText('PLAYTIME', W / 2, 110);
      ctx.fillStyle = '#fff';
      ctx.font = '900 46px ' + FONT_DISPLAY;
      ctx.fillText('CO.', W / 2, 158);
      drawHuggyHead(ctx, W / 2, 280, 96);
      ctx.fillStyle = '#ffe9a8'; ctx.font = '700 26px ' + FONT_READ;
      ctx.fillText('A TOY FOR EVERY CHILD', W / 2, 452);
      ctx.font = '600 18px ' + FONT_READ;
      ctx.fillStyle = 'rgba(255,255,255,0.6)';
      ctx.fillText('SINCE 1930 · PLAYTIME FACTORY', W / 2, 482);
    } else if (kind === 'huggy') {
      posterBase(ctx, W, H);
      ctx.fillStyle = '#183a6b'; ctx.fillRect(10, 10, W - 20, H - 20);
      drawHuggyHead(ctx, W / 2, 300, 112);
      ctx.textAlign = 'center';
      ctx.fillStyle = '#ffd94a'; ctx.font = '900 54px ' + FONT_DISPLAY;
      ctx.fillText('HUGGY', W / 2, 96);
      ctx.fillText('WUGGY', W / 2, 148);
      ctx.fillStyle = '#fff'; ctx.font = '600 20px ' + FONT_READ;
      ctx.fillText('EVERYONE NEEDS A HUG', W / 2, 470);
      torn(ctx, W, H, 12);
    } else if (kind === 'poppy') {
      posterBase(ctx, W, H);
      ctx.fillStyle = '#2a0f16'; ctx.fillRect(10, 10, W - 20, H - 20);
      poppyFlower(ctx, W / 2, 200, 130, ['#ff5d5d', '#8d0f18'], ['#2a0a0c', '#140506'], 0);
      drawPoppyDoll(ctx, W / 2, 380, 150, true, false);
      ctx.textAlign = 'center';
      ctx.fillStyle = '#ffd7c2'; ctx.font = '900 44px ' + FONT_DISPLAY;
      ctx.fillText('POPPY', W / 2, 60);
      ctx.font = '600 18px ' + FONT_READ;
      ctx.fillStyle = 'rgba(255,220,220,0.7)';
      ctx.fillText('THE FIRST · THE FINAL', W / 2, 496);
      torn(ctx, W, H, 21);
    } else if (kind === 'makefriend') {
      posterBase(ctx, W, H);
      ctx.textAlign = 'center';
      ctx.fillStyle = '#1b7a56'; ctx.font = '900 40px ' + FONT_DISPLAY;
      ctx.fillText('MAKE-A-FRIEND', W / 2, 70);
      ctx.fillStyle = '#123'; ctx.font = '700 22px ' + FONT_READ;
      ctx.fillText('BUILD YOUR OWN TOY!', W / 2, 106);
      // 고양이벌
      ctx.save(); ctx.translate(W / 2, 300);
      ctx.fillStyle = '#ffc53d'; ctx.beginPath(); ctx.ellipse(0, 0, 96, 84, 0, 0, 6.2832); ctx.fill();
      ctx.fillStyle = '#2b2b32';
      for (let i = 0; i < 3; i++) { ctx.beginPath(); ctx.ellipse(0, -20 + i * 26, 78, 11, 0, 0, 6.2832); ctx.fill(); }
      ctx.fillStyle = '#e8a300';
      ctx.beginPath(); ctx.moveTo(-70, -50); ctx.lineTo(-30, -96); ctx.lineTo(-16, -54); ctx.closePath(); ctx.fill();
      ctx.beginPath(); ctx.moveTo(70, -50); ctx.lineTo(30, -96); ctx.lineTo(16, -54); ctx.closePath(); ctx.fill();
      ctx.fillStyle = '#fff';
      for (let s = -1; s <= 1; s += 2) { ctx.beginPath(); ctx.arc(s * 34, -16, 20, 0, 6.2832); ctx.fill(); }
      ctx.fillStyle = '#16161c';
      for (let s = -1; s <= 1; s += 2) { ctx.beginPath(); ctx.arc(s * 34, -16, 9, 0, 6.2832); ctx.fill(); }
      ctx.strokeStyle = '#16161c'; ctx.lineWidth = 4;
      ctx.beginPath(); ctx.arc(0, 10, 26, 0.25, Math.PI - 0.25); ctx.stroke();
      // 더듬이
      ctx.strokeStyle = '#2b2b32'; ctx.lineWidth = 5;
      ctx.beginPath(); ctx.moveTo(-20, -78); ctx.quadraticCurveTo(-46, -120, -66, -110); ctx.stroke();
      ctx.beginPath(); ctx.moveTo(20, -78); ctx.quadraticCurveTo(46, -120, 66, -110); ctx.stroke();
      ctx.restore();
      ctx.fillStyle = '#1b7a56'; ctx.font = '700 20px ' + FONT_READ;
      ctx.fillText('CAT-BEE · AGES 3+', W / 2, 470);
      torn(ctx, W, H, 33);
    } else if (kind === 'grabpack') {
      posterBase(ctx, W, H);
      ctx.fillStyle = '#12332c'; ctx.fillRect(10, 10, W - 20, H - 20);
      ctx.textAlign = 'center';
      ctx.fillStyle = '#7ff0c8'; ctx.font = '900 40px ' + FONT_DISPLAY;
      ctx.fillText('GRAB PACK', W / 2, 74);
      ctx.fillStyle = 'rgba(190,255,235,0.85)'; ctx.font = '600 19px ' + FONT_READ;
      ctx.fillText('TWO HANDS. TWICE THE POWER.', W / 2, 106);
      // 두 손 도해
      for (let i = 0; i < 2; i++) {
        const hx = W / 2 + (i ? 92 : -92), hy = 250;
        const col = i ? '#d1333f' : '#2f74d8';
        ctx.save();
        ctx.translate(hx, hy);
        ctx.fillStyle = col;
        ctx.beginPath(); U.roundRect(ctx, -44, -30, 88, 92, 16); ctx.fill();
        for (let f = 0; f < 4; f++) {
          ctx.save(); ctx.rotate((f - 1.5) * 0.16);
          ctx.beginPath(); U.roundRect(ctx, -40 + f * 21, -92, 18, 70, 9); ctx.fill();
          ctx.restore();
        }
        ctx.save(); ctx.rotate(-0.9);
        ctx.beginPath(); U.roundRect(ctx, -96, -6, 64, 20, 10); ctx.fill();
        ctx.restore();
        ctx.strokeStyle = 'rgba(0,0,0,0.3)'; ctx.lineWidth = 3;
        ctx.beginPath(); U.roundRect(ctx, -44, -30, 88, 92, 16); ctx.stroke();
        ctx.restore();
      }
      ctx.fillStyle = '#7ff0c8'; ctx.font = '700 20px ' + FONT_READ;
      ctx.fillText('L = BLUE HAND · R = RED HAND', W / 2, 400);
      ctx.fillStyle = 'rgba(255,255,255,0.55)'; ctx.font = '500 17px ' + FONT_READ;
      ctx.fillText('AIM AND FIRE · HOLD TO PULL · WALK TO KEEP TENSION', W / 2, 428);
      ctx.fillText('NEVER TOUCH A LIVE SOCKET WITH BARE HANDS', W / 2, 454);
      torn(ctx, W, H, 44);
    } else if (kind === 'nobody') {
      const c2 = cv(512, 256), x2 = c2.getContext('2d');
      x2.fillStyle = '#e9e2c8'; x2.fillRect(0, 0, 512, 256);
      x2.fillStyle = '#8a1b1b'; x2.fillRect(0, 0, 512, 58);
      x2.textAlign = 'center';
      x2.fillStyle = '#ffe9c9'; x2.font = '900 34px ' + FONT_DISPLAY;
      x2.fillText('NOBODY LEAVES', 256, 42);
      x2.fillStyle = '#2a1a12'; x2.font = '900 40px ' + FONT_DISPLAY;
      x2.fillText('WITHOUT MAKING', 256, 122);
      x2.fillText('A TOY', 256, 168);
      x2.font = '700 22px ' + FONT_READ;
      x2.fillText('— PLAYTIME CO. FACTORY RULE #1 —', 256, 214);
      torn(x2, 512, 256, 51);
      return c2;
    } else if (kind === 'safety') {
      const c2 = cv(512, 512), x2 = c2.getContext('2d');
      x2.fillStyle = '#e8c526'; x2.fillRect(0, 0, 512, 512);
      x2.fillStyle = '#1b1b1b';
      x2.beginPath(); x2.moveTo(256, 40); x2.lineTo(486, 460); x2.lineTo(26, 460); x2.closePath(); x2.fill();
      x2.fillStyle = '#e8c526';
      x2.beginPath(); x2.moveTo(256, 96); x2.lineTo(440, 430); x2.lineTo(72, 430); x2.closePath(); x2.fill();
      x2.fillStyle = '#1b1b1b'; x2.textAlign = 'center';
      x2.font = '900 200px ' + FONT_DISPLAY;
      x2.fillText('!', 256, 392);
      return c2;
    } else if (kind === 'missing') {
      posterBase(ctx, W, H);
      ctx.textAlign = 'center';
      ctx.fillStyle = '#8a1b1b'; ctx.font = '900 46px ' + FONT_DISPLAY;
      ctx.fillText('MISSING', W / 2, 70);
      ctx.fillStyle = '#241a14'; ctx.font = '600 20px ' + FONT_READ;
      ctx.fillText('EMPLOYEE · RESEARCH DIV.', W / 2, 100);
      // 인물 실루엣
      ctx.fillStyle = '#b9ac93';
      ctx.beginPath(); ctx.arc(W / 2, 230, 70, 0, 6.2832); ctx.fill();
      ctx.beginPath(); ctx.ellipse(W / 2, 400, 120, 110, 0, 0, 6.2832); ctx.fill();
      ctx.fillStyle = '#241a14'; ctx.font = '700 20px ' + FONT_READ;
      ctx.fillText('LAST SEEN: LEVEL 3', W / 2, 470);
      ctx.font = '500 16px ' + FONT_READ;
      ctx.fillText('CONTACT SECURITY DEPT.', W / 2, 496);
      torn(ctx, W, H, 61);
    } else if (kind === 'map') {
      const c2 = cv(512, 384), x2 = c2.getContext('2d');
      x2.fillStyle = '#0f2a2c'; x2.fillRect(0, 0, 512, 384);
      x2.strokeStyle = '#4fd6bd'; x2.lineWidth = 3;
      x2.strokeRect(16, 16, 480, 352);
      x2.fillStyle = '#9ef2df'; x2.font = '900 26px ' + FONT_DISPLAY; x2.textAlign = 'left';
      x2.fillText('FACTORY MAP · LEVEL 1', 32, 56);
      x2.strokeStyle = 'rgba(120,240,210,0.5)'; x2.lineWidth = 2;
      const rooms = [[60, 90, 90, 60], [170, 90, 70, 60], [260, 90, 110, 60], [60, 190, 140, 50], [230, 190, 140, 50], [100, 270, 260, 50]];
      rooms.forEach((r) => { x2.strokeRect(r[0], r[1], r[2], r[3]); });
      x2.fillStyle = 'rgba(120,240,210,0.7)'; x2.font = '500 14px ' + FONT_READ;
      x2.fillText('RECEPTION', 66, 112); x2.fillText('SECURITY', 174, 112); x2.fillText('GIFT SHOP', 268, 112);
      x2.fillText('LOBBY', 66, 212); x2.fillText('POWER', 236, 212); x2.fillText('WAREHOUSE', 108, 292);
      return c2;
    }
    return c;
  }

  Art.poster = poster;
  Art.sign = function (text, opts) {
    opts = opts || {};
    const key = 'sign|' + text + '|' + (opts.sub || '') + '|' + (opts.bg || '') + '|' + (opts.fg || '') + '|' + (opts.w || 0) + '|' + (opts.h || 0) + '|' + (opts.font || '');
    if (cache[key]) return cache[key];
    const W = opts.w || 512, H = opts.h || 160, c = cv(W, H), ctx = c.getContext('2d');
    ctx.fillStyle = opts.bg || '#12263a'; ctx.fillRect(0, 0, W, H);
    if (opts.border !== false) {
      ctx.strokeStyle = opts.borderCol || 'rgba(255,255,255,0.18)'; ctx.lineWidth = 4;
      ctx.strokeRect(4, 4, W - 8, H - 8);
    }
    ctx.textAlign = 'center';
    ctx.fillStyle = opts.fg || '#f2efe4';
    ctx.font = '900 ' + (opts.size || Math.round(H * 0.42)) + 'px ' + (opts.font || FONT_DISPLAY);
    ctx.fillText(text, W / 2, opts.sub ? H * 0.52 : H * 0.66);
    if (opts.sub) {
      ctx.fillStyle = opts.subCol || 'rgba(240,240,255,0.65)';
      ctx.font = '600 ' + Math.round(H * 0.14) + 'px ' + FONT_READ;
      ctx.fillText(opts.sub, W / 2, H * 0.78);
    }
    if (opts.wear !== false) blotches(ctx, W, H, 6, 'rgba(0,0,0,0.9)', 5, 0.12, 0.25);
    cache[key] = c;
    return c;
  };

  Art.vhsLabel = function (color) {
    const key = 'vhs|' + color;
    if (cache[key]) return cache[key];
    const W = 256, H = 160, c = cv(W, H), ctx = c.getContext('2d');
    ctx.fillStyle = '#14161c'; ctx.fillRect(0, 0, W, H);
    ctx.fillStyle = color; ctx.fillRect(14, 14, W - 28, 50);
    ctx.fillStyle = '#0d0e12'; ctx.font = '900 22px ' + FONT_DISPLAY; ctx.textAlign = 'center';
    ctx.fillText('PLAYTIME VHS', W / 2, 48);
    ctx.fillStyle = 'rgba(230,230,240,0.9)'; ctx.font = '600 15px ' + FONT_READ;
    ctx.fillText('PROPERTY OF PLAYTIME CO.', W / 2, 92);
    ctx.fillStyle = '#c9c9d6'; ctx.font = '500 12px ' + FONT_READ;
    ctx.fillText('DO NOT REMOVE FROM PREMISES', W / 2, 118);
    // 라벨 손글씨
    ctx.strokeStyle = 'rgba(255,255,255,0.35)'; ctx.lineWidth = 1;
    for (let i = 0; i < 3; i++) { ctx.beginPath(); ctx.moveTo(24, 132 + i * 8); ctx.lineTo(W - 24, 132 + i * 8); ctx.stroke(); }
    cache[key] = c;
    return c;
  };

  Art.keypad = function () {
    const key = 'keypad';
    if (cache[key]) return cache[key];
    const W = 256, H = 320, c = cv(W, H), ctx = c.getContext('2d');
    ctx.fillStyle = '#22282c'; ctx.fillRect(0, 0, W, H);
    ctx.strokeStyle = '#0c0e10'; ctx.lineWidth = 6; ctx.strokeRect(4, 4, W - 8, H - 8);
    ctx.fillStyle = '#0d1a14'; ctx.fillRect(24, 22, W - 48, 52);
    ctx.fillStyle = '#6cf0a8'; ctx.font = '700 26px "JetBrains Mono",monospace'; ctx.textAlign = 'center';
    ctx.fillText('ENTER CODE', W / 2, 58);
    const cols = ['#2fa85a', '#e560a6', '#e8c945', '#d1333f'];
    cols.forEach((col, i) => {
      const x = 26 + (i % 2) * 106, y = 96 + Math.floor(i / 2) * 78;
      const g = ctx.createLinearGradient(x, y, x, y + 64);
      g.addColorStop(0, col); g.addColorStop(1, shade(col.startsWith('#') ? col : '#888888', -40));
      ctx.fillStyle = g;
      U.roundRect(ctx, x, y, 92, 64, 8); ctx.fill();
      ctx.strokeStyle = 'rgba(0,0,0,0.4)'; ctx.lineWidth = 3; ctx.stroke();
    });
    ctx.fillStyle = '#5a6168'; ctx.fillRect(26, 258, W - 52, 36);
    ctx.fillStyle = '#2b3136'; ctx.font = '600 16px ' + FONT_READ;
    ctx.fillText('PLAYTIME SECURITY', W / 2, 282);
    cache[key] = c;
    return c;
  };

  Art.monitor = function (kind) {
    const key = 'mon|' + kind;
    if (cache[key]) return cache[key];
    const W = 256, H = 160, c = cv(W, H), ctx = c.getContext('2d');
    ctx.fillStyle = '#05070a'; ctx.fillRect(0, 0, W, H);
    if (kind === 'cctv') {
      ctx.fillStyle = '#0b2a2a'; ctx.fillRect(0, 0, W, H);
      ctx.strokeStyle = 'rgba(120,255,220,0.35)'; ctx.lineWidth = 2;
      for (let i = 0; i < 6; i++) { ctx.beginPath(); ctx.moveTo(0, 30 + i * 22); ctx.lineTo(W, 30 + i * 22); ctx.stroke(); }
      ctx.fillStyle = 'rgba(120,255,220,0.5)'; ctx.font = '600 14px monospace';
      ctx.fillText('CAM 04 · LOBBY', 12, 24);
      ctx.fillText('● REC', W - 70, H - 14);
      drawHuggyHead(ctx, W / 2, 104, 26);
    } else if (kind === 'code') {
      ctx.fillStyle = '#131a12'; ctx.fillRect(0, 0, W, H);
      ctx.fillStyle = '#79e07a'; ctx.font = '600 13px monospace';
      const r = U.rng(9);
      for (let i = 0; i < 12; i++) ctx.fillText('SEC://' + Math.floor(r() * 9999) + ' OK', 10, 18 + i * 12);
    } else {
      ctx.fillStyle = '#101820'; ctx.fillRect(0, 0, W, H);
      ctx.fillStyle = 'rgba(160,220,255,0.8)'; ctx.font = '600 16px monospace';
      ctx.fillText('NO SIGNAL', 66, 86);
    }
    // 스캔라인
    ctx.fillStyle = 'rgba(0,0,0,0.22)';
    for (let y = 0; y < H; y += 3) ctx.fillRect(0, y, W, 1);
    cache[key] = c;
    return c;
  };

  Art.playtimeMural = function () {
    const key = 'mural.playtime';
    if (cache[key]) return cache[key];
    const Wd2 = 1024, Hd = 640, c = cv(Wd2, Hd), ctx = c.getContext('2d');
    const g = ctx.createLinearGradient(0, 0, 0, Hd);
    g.addColorStop(0, '#39544a'); g.addColorStop(0.55, '#2e463d'); g.addColorStop(1, '#1d2f29');
    ctx.fillStyle = g; ctx.fillRect(0, 0, Wd2, Hd);
    // 별 · 장식
    const r = U.rng(303);
    for (let i = 0; i < 160; i++) {
      ctx.fillStyle = 'rgba(240,225,180,' + (0.06 + r() * 0.22) + ')';
      star(ctx, r() * Wd2, r() * Hd, 3 + r() * 9, 4, r() * 3);
      ctx.fill();
    }
    // 큰 로고
    ctx.textAlign = 'center';
    ctx.fillStyle = 'rgba(248,240,220,0.95)';
    ctx.font = '900 152px ' + FONT_DISPLAY;
    ctx.fillText('PLAYTIME', Wd2 / 2, 200);
    ctx.font = '900 110px ' + FONT_DISPLAY;
    ctx.fillText('CO.', Wd2 / 2, 306);
    ctx.fillStyle = 'rgba(232,195,58,0.9)';
    ctx.font = '700 30px ' + FONT_READ;
    ctx.fillText('A TOY FOR EVERY CHILD · SINCE 1930', Wd2 / 2, 340);
    // 장난감 실루엣
    const silhouette = (x, s, kind) => {
      ctx.save(); ctx.translate(x, 560); ctx.scale(s, s);
      ctx.fillStyle = 'rgba(12,20,18,0.55)';
      if (kind === 0) { // 허기
        ctx.beginPath(); ctx.ellipse(0, -70, 46, 90, 0, 0, 6.2832); ctx.fill();
        ctx.beginPath(); ctx.arc(0, -170, 52, 0, 6.2832); ctx.fill();
        for (let k = -1; k <= 1; k += 2) {
          ctx.beginPath(); ctx.arc(k * 30, -180, 16, 0, 6.2832); ctx.fill();
          ctx.fillRect(k * 22 - 6, -175, 12, 10);
        }
        ctx.lineWidth = 16; ctx.strokeStyle = 'rgba(12,20,18,0.55)'; ctx.lineCap = 'round';
        ctx.beginPath(); ctx.moveTo(-40, -70); ctx.lineTo(-80, 30); ctx.stroke();
        ctx.beginPath(); ctx.moveTo(40, -70); ctx.lineTo(80, 30); ctx.stroke();
      } else if (kind === 1) { // 포피
        ctx.beginPath(); ctx.ellipse(0, -55, 40, 62, 0, 0, 6.2832); ctx.fill();
        ctx.beginPath(); ctx.arc(0, -140, 34, 0, 6.2832); ctx.fill();
        ctx.beginPath(); ctx.arc(-26, -160, 12, 0, 6.2832); ctx.fill();
        ctx.beginPath(); ctx.arc(26, -160, 12, 0, 6.2832); ctx.fill();
      } else { // 캣비
        ctx.beginPath(); ctx.ellipse(0, -60, 58, 50, 0, 0, 6.2832); ctx.fill();
        ctx.beginPath(); ctx.arc(0, -120, 36, 0, 6.2832); ctx.fill();
        ctx.beginPath(); ctx.moveTo(-30, -150); ctx.lineTo(-14, -190); ctx.lineTo(-4, -152); ctx.fill();
        ctx.beginPath(); ctx.moveTo(30, -150); ctx.lineTo(14, -190); ctx.lineTo(4, -152); ctx.fill();
      }
      ctx.restore();
    };
    silhouette(250, 1.0, 0);
    silhouette(512, 1.15, 1);
    silhouette(774, 1.0, 2);
    // 페인트 벗겨짐 · 오염
    blotches(ctx, Wd2, Hd, 22, 'rgba(0,0,0,0.9)', 307, 0.28, 0.18);
    blotches(ctx, Wd2, Hd, 8, 'rgba(120,90,50,0.8)', 311, 0.14, 0.2);
    grain(ctx, Wd2, Hd, 16, 313);
    cache[key] = c;
    return c;
  };

  Art.poppyMural = function (variant) {
    const key = 'mural|' + (variant || 0);
    if (cache[key]) return cache[key];
    const W = 1024, H = 512, c = cv(W, H), ctx = c.getContext('2d');
    const g = ctx.createLinearGradient(0, 0, 0, H);
    g.addColorStop(0, '#2a1116'); g.addColorStop(1, '#180a0e');
    ctx.fillStyle = g; ctx.fillRect(0, 0, W, H);
    // 배경 별
    const r = U.rng(77 + (variant || 0));
    ctx.fillStyle = 'rgba(255,220,180,0.25)';
    for (let i = 0; i < 120; i++) {
      const x = r() * W, y = r() * H, s = 1 + r() * 2.5;
      ctx.beginPath(); ctx.arc(x, y, s, 0, 6.2832); ctx.fill();
    }
    // 큰 양귀비 꽃
    for (let i = 0; i < 4; i++) {
      const x = 140 + i * 240 + (r() - 0.5) * 40, y = 250 + (r() - 0.5) * 90, R = 150 + r() * 50;
      poppyFlower(ctx, x, y + 60, R, ['#8d1a22', '#4a0a12'], ['#1a0508', '#0a0203'], r() * 3);
    }
    for (let i = 0; i < 6; i++) {
      const x = 90 + i * 170, R = 54 + r() * 30;
      poppyFlower(ctx, x, 130 + r() * 80, R, ['#c8302f', '#6d0f17'], ['#2a0a0c', '#120405'], r() * 3);
    }
    // 줄기
    ctx.strokeStyle = 'rgba(60,90,50,0.5)'; ctx.lineWidth = 9;
    for (let i = 0; i < 8; i++) {
      const x = 60 + i * 120;
      ctx.beginPath(); ctx.moveTo(x, H); ctx.quadraticCurveTo(x + 24, H - 160, x - 8, H - 300); ctx.stroke();
    }
    // 손글씨 낙서
    ctx.fillStyle = 'rgba(230,220,200,0.22)';
    ctx.font = '700 30px ' + FONT_READ; ctx.textAlign = 'center';
    ctx.fillText('FIND THE FLOWER', W / 2, H - 40);
    blotches(ctx, W, H, 18, 'rgba(0,0,0,0.9)', 99, 0.3, 0.2);
    grain(ctx, W, H, 18, 101);
    cache[key] = c;
    return c;
  };

  Art.trainCarLabel = function (i) { return ['GIFT SHOP', 'MAKE-A-FRIEND', 'PLAYTIME', 'SECURITY'][i % 4]; };

  /* ===================== 캐시 조회 ===================== */
  const makers = {
    'wall.reception': () => wallpaper({ base: '#a8946c', stripe: '#8f7a56', motif: 'rgba(92,66,38,0.5)', seed: 3, skirting: 'rgba(46,34,22,0.8)' }),
    'wall.lobby': () => wallpaper({ base: '#6d7d70', stripe: '#5d6d61', motif: 'rgba(226,214,176,0.28)', seed: 8, skirting: 'rgba(28,34,30,0.85)' }),
    'wall.gift': () => wallpaper({ base: '#c6a86f', stripe: '#9a6f4a', motif: 'rgba(150,60,40,0.35)', seed: 12, skirting: 'rgba(60,36,18,0.6)' }),
    'wall.security': () => floorTiles({ base: '#5d7f80', n: 8, grout: 'rgba(20,30,30,0.5)', seed: 14, vary: 10 }),
    'wall.power': () => concreteWall({ base: '#6b5c48', seed: 17 }),
    'wall.storage': () => concreteWall({ base: '#59605c', seed: 19 }),
    'wall.corridor': () => concreteWall({ base: '#4c5457', seed: 22 }),
    'wall.convey': () => metalPlate({ base: '#6a7176', seed: 25 }),
    'wall.maf': () => wallpaper({ base: '#8d9c84', stripe: '#7a8a72', motif: 'rgba(50,70,50,0.35)', seed: 27, skirting: 'rgba(26,34,26,0.8)' }),
    'wall.vent': () => ventMetal({ base: '#586066', seed: 29 }),
    'wall.poppy': () => woodFloor({ base: '#5b3b22', seed: 33 }),
    'wall.poppyroom': () => wallpaper({ base: '#c8a8a8', stripe: '#b89191', motif: 'rgba(150,70,80,0.3)', seed: 35, skirting: 'rgba(90,40,44,0.55)' }),

    'floor.reception': () => floorTiles({ base: '#8d8a7d', n: 4, grout: 'rgba(30,28,24,0.55)', seed: 2 }),
    'floor.lobby': () => floorTiles({ base: '#6f6c62', n: 2, grout: 'rgba(20,18,14,0.65)', seed: 6, vary: 22 }),
    'floor.gift': () => carpet({ base: '#6d1f28', seed: 9 }),
    'floor.security': () => floorTiles({ base: '#4f6366', n: 8, grout: 'rgba(14,20,22,0.6)', seed: 11, vary: 8 }),
    'floor.power': () => floorPlate({ base: '#4a4741', seed: 15 }),
    'floor.storage': () => floorPlate({ base: '#4e544f', seed: 18 }),
    'floor.corridor': () => floorTiles({ base: '#5a5c58', n: 4, grout: 'rgba(20,20,20,0.55)', seed: 20 }),
    'floor.convey': () => floorPlate({ base: '#565b60', seed: 23 }),
    'floor.maf': () => floorTiles({ base: '#9aa08c', n: 4, grout: 'rgba(30,36,28,0.45)', seed: 26 }),
    'floor.vent': () => ventMetal({ base: '#4e565c', seed: 28 }),
    'floor.catwalk': () => floorPlate({ base: '#43484c', seed: 30 }),
    'floor.poppy': () => floorPlate({ base: '#3e4247', seed: 32 }),
    'floor.poppyroom': () => woodFloor({ base: '#5d3f26', seed: 34 }),

    'wall.generic': () => concreteWall({ base: '#565d5a', seed: 41 }),
    'floor.generic': () => floorTiles({ base: '#6c706a', n: 4, seed: 42 }),

    'prop.crate': () => woodFloor({ base: '#8a6539', seed: 45 }),
    'prop.metal': () => metalPlate({ base: '#787f83', seed: 46 }),
    'prop.rust': () => metalPlate({ base: '#6b5b4a', seed: 47 }),
    'prop.wood': () => woodFloor({ base: '#7a5433', seed: 48 }),
    'prop.desk': () => woodFloor({ base: '#6a4c31', seed: 49 }),
    'prop.steel': () => metalPlate({ base: '#5a6065', seed: 53 }),
    'prop.conveyor': () => {
      const S = 512, c = cv(S), ctx = c.getContext('2d');
      ctx.fillStyle = '#22252a'; ctx.fillRect(0, 0, S, S);
      ctx.strokeStyle = 'rgba(120,126,132,0.55)'; ctx.lineWidth = 8;
      for (let y = 0; y < S; y += 64) { ctx.beginPath(); ctx.moveTo(0, y); ctx.lineTo(S, y + 6); ctx.stroke(); }
      ctx.strokeStyle = 'rgba(0,0,0,0.5)'; ctx.lineWidth = 2;
      for (let y = 20; y < S; y += 64) { ctx.beginPath(); ctx.moveTo(0, y); ctx.lineTo(S, y + 6); ctx.stroke(); }
      grain(ctx, S, S, 16, 55);
      return c;
    },
    'prop.fur': () => {
      const S = 256, c = cv(S), ctx = c.getContext('2d');
      ctx.fillStyle = '#2f6fd0'; ctx.fillRect(0, 0, S, S);
      const r = U.rng(57);
      for (let i = 0; i < 9000; i++) {
        const x = r() * S, y = r() * S, l = 3 + r() * 9, a = r() * 6.2832;
        ctx.strokeStyle = 'rgba(' + (r() > 0.45 ? '150,200,255' : '20,40,90') + ',' + (0.10 + r() * 0.35) + ')';
        ctx.lineWidth = 1 + r() * 1.6;
        ctx.beginPath(); ctx.moveTo(x, y); ctx.lineTo(x + Math.cos(a) * l, y + Math.sin(a) * l); ctx.stroke();
      }
      return c;
    },
    'prop.stone': () => concreteWall({ base: '#8c8a86', seed: 59 }),
    'prop.tile': () => floorTiles({ base: '#c9c4b4', n: 4, seed: 60 }),
    'prop.screen': () => Art.monitor('cctv'),
    'prop.keypad': () => Art.keypad(),
  };

  Art.get = function (key) {
    if (cache[key]) return cache[key];
    const mk = makers[key];
    if (mk) { cache[key] = mk(); return cache[key]; }
    if (key.indexOf('poster|') === 0) {
      cache[key] = poster(key.split('|')[1]);
      return cache[key];
    }
    if (key.indexOf('sign|') === 0) {
      const parts = key.split('|');
      return Art.sign(parts[1], { sub: parts[2], bg: parts[3], fg: parts[4] });
    }
    // 기본값
    cache[key] = makers['wall.generic']();
    return cache[key];
  };

  /* THREE 텍스처 */
  Art.tex = function (key, rx, ry, opts) {
    opts = opts || {};
    rx = rx == null ? 1 : rx; ry = ry == null ? 1 : ry;
    const id = key + '|' + rx + '|' + ry + '|' + (opts.srgb === false ? 0 : 1);
    if (texCache[id]) return texCache[id];
    if (!window.THREE) return null;
    const t = new THREE.CanvasTexture(Art.get(key));
    t.wrapS = t.wrapT = THREE.RepeatWrapping;
    t.repeat.set(rx, ry);
    t.anisotropy = 4;
    if (opts.srgb !== false && THREE.sRGBEncoding) t.encoding = THREE.sRGBEncoding;
    t.needsUpdate = true;
    texCache[id] = t;
    return t;
  };

  /* 재질 → 벽/바닥 키 */
  Art.wallKey = function (mat) { return 'wall.' + mat; };
  Art.floorKey = function (mat) { return 'floor.' + mat; };

  Art.clearCache = function () { for (const k in texCache) delete texCache[k]; };
})();
