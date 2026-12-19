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
  // 위에서 흘러내린 물때 · 녹 자국 (벽 상단 → 아래로 길게)
  function drips(ctx, w, h, n, seed, col, maxLen) {
    const r = U.rng(seed || 17);
    ctx.save();
    for (let i = 0; i < n; i++) {
      const x = r() * w, y0 = r() * h * 0.35, len = h * (0.18 + r() * (maxLen || 0.55));
      const wd = 1.5 + r() * 5;
      const g = ctx.createLinearGradient(0, y0, 0, y0 + len);
      g.addColorStop(0, col); g.addColorStop(0.25, col.replace(/[\d.]+\)$/, '0.55)')); g.addColorStop(1, 'rgba(0,0,0,0)');
      ctx.fillStyle = g;
      ctx.beginPath();
      ctx.moveTo(x - wd * 0.5, y0); ctx.lineTo(x + wd * 0.5, y0);
      ctx.lineTo(x + wd * 1.6, y0 + len); ctx.lineTo(x - wd * 1.6, y0 + len);
      ctx.closePath(); ctx.fill();
      // 흘러내린 끝의 작은 방울
      ctx.fillStyle = col.replace(/[\d.]+\)$/, '0.5)');
      ctx.beginPath(); ctx.ellipse(x + (r() - 0.5) * wd, y0 + len * (0.55 + r() * 0.4), wd * 0.55, wd * 0.8, 0, 0, 6.2832); ctx.fill();
    }
    ctx.restore();
  }
  // 페인트 벗겨짐 — 아래 회벽/석고가 드러난 얇은 조각
  function peel(ctx, w, h, n, seed, underCol, edgeCol) {
    const r = U.rng(seed || 23);
    ctx.save();
    for (let i = 0; i < n; i++) {
      const cx = r() * w, cy = r() * h, R = w * (0.012 + r() * 0.035);
      ctx.beginPath();
      const pts = 6 + Math.floor(r() * 4);
      for (let k = 0; k < pts; k++) {
        const a = (k / pts) * 6.2832 + r() * 0.4, rr = R * (0.45 + r() * 0.85);
        const px = cx + Math.cos(a) * rr, py = cy + Math.sin(a) * rr * 0.85;
        k ? ctx.lineTo(px, py) : ctx.moveTo(px, py);
      }
      ctx.closePath();
      ctx.fillStyle = underCol; ctx.fill();
      ctx.strokeStyle = edgeCol; ctx.lineWidth = 1.2; ctx.stroke();
      // 떨어진 자리의 윗면 하이라이트
      ctx.strokeStyle = 'rgba(255,250,235,0.22)'; ctx.lineWidth = 1;
      ctx.beginPath(); ctx.moveTo(cx - R * 0.5, cy - R * 0.35); ctx.lineTo(cx, cy - R * 0.6); ctx.lineTo(cx + R * 0.45, cy - R * 0.3); ctx.stroke();
    }
    ctx.restore();
  }
  // 벽 하단/전체 입체 음영 (바닥 가까이 어둡게 — 접지 그림자 느낌)
  function wallAO(ctx, S, top, bot) {
    const g = ctx.createLinearGradient(0, S * (top == null ? 0.66 : top), 0, S);
    g.addColorStop(0, 'rgba(0,0,0,0)'); g.addColorStop(0.72, 'rgba(0,0,0,' + (bot == null ? 0.16 : bot * 0.55) + ')'); g.addColorStop(1, 'rgba(0,0,0,' + (bot == null ? 0.34 : bot) + ')');
    ctx.fillStyle = g; ctx.fillRect(0, S * (top == null ? 0.66 : top), S, S * (1 - (top == null ? 0.66 : top)));
    // 천장 가까이 살짝 어둡게 (처마 그늘)
    const g2 = ctx.createLinearGradient(0, 0, 0, S * 0.12);
    g2.addColorStop(0, 'rgba(0,0,0,0.26)'); g2.addColorStop(1, 'rgba(0,0,0,0)');
    ctx.fillStyle = g2; ctx.fillRect(0, 0, S, S * 0.12);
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

  /* 장난감 공장 벽지 — 크림 벽 + 액자형 색면 패널 + 금장 라인 (플레이타임 로비/접수처) */
  function toyWall(opts) {
    const S = 512, c = cv(S), ctx = c.getContext('2d');
    const r = U.rng((opts.seed || 71));
    const cream = opts.cream || '#ddd0b2';
    // 바탕: 크림 도장벽 (위→아래 미세한 명암)
    const bg = ctx.createLinearGradient(0, 0, 0, S);
    bg.addColorStop(0, shade(cream, -16)); bg.addColorStop(0.35, cream); bg.addColorStop(1, shade(cream, -8));
    ctx.fillStyle = bg; ctx.fillRect(0, 0, S, S);
    // 벽의 세로 홈 (플루팅) — 0.06~0.72 구간
    ctx.save();
    for (let x = 0; x < S; x += 10) {
      ctx.fillStyle = 'rgba(120,102,70,0.10)'; ctx.fillRect(x, 0.06 * S, 4, 0.66 * S);
      ctx.fillStyle = 'rgba(255,252,240,0.16)'; ctx.fillRect(x + 5, 0.06 * S, 3, 0.66 * S);
    }
    ctx.restore();

    // 액자형 패널 (1행 · 넓은 크림 여백)
    const cols = opts.cols || ['#7d2a2e', '#8a6a20', '#22406e', '#1e5a3c'];
    const n = opts.perRow || 3;
    const rowY = 0.13 * S, rowH = 0.42 * S;
    const cellW = S / n, framePad = 22;
    for (let i = 0; i < n; i++) {
      const x0 = i * cellW + framePad, w = cellW - framePad * 2;
      const col = cols[(i + (opts.seed || 0)) % cols.length];
      // 금장 액자
      ctx.fillStyle = 'rgba(196,160,88,0.85)';
      ctx.fillRect(x0 - 7, rowY - 7, w + 14, rowH + 14);
      // 패널 바탕 (안쪽 어두운 그라데이션)
      const pg = ctx.createLinearGradient(0, rowY, 0, rowY + rowH);
      pg.addColorStop(0, shade(col, 26)); pg.addColorStop(0.45, col); pg.addColorStop(1, shade(col, -40));
      ctx.fillStyle = pg; ctx.fillRect(x0, rowY, w, rowH);
      // 패널 안쪽 베벨
      ctx.strokeStyle = 'rgba(0,0,0,0.35)'; ctx.lineWidth = 5;
      ctx.strokeRect(x0 + 2.5, rowY + 2.5, w - 5, rowH - 5);
      ctx.strokeStyle = 'rgba(255,248,228,0.22)'; ctx.lineWidth = 2;
      ctx.strokeRect(x0 + 6, rowY + 6, w - 12, rowH - 12);
      // 장식: 마스코트 실루엣 + 별
      ctx.save();
      ctx.globalAlpha = 0.16;
      mascotSilhouette(ctx, x0 + w / 2, rowY + rowH * 0.52, Math.min(w, rowH) * 0.36, (i + (opts.seed || 0)) % 3);
      ctx.restore();
      ctx.save(); ctx.globalAlpha = 0.22; ctx.fillStyle = '#fff6de';
      star(ctx, x0 + w / 2, rowY + 18, 9, 4, Math.PI / 4); ctx.fill();
      star(ctx, x0 + w / 2, rowY + rowH - 18, 9, 4, Math.PI / 4); ctx.fill();
      ctx.restore();
      // 페인트 벗겨짐 · 스크래치
      ctx.save();
      ctx.globalAlpha = 0.13;
      ctx.fillStyle = cream;
      for (let k = 0; k < 4; k++) {
        ctx.beginPath();
        ctx.ellipse(x0 + r() * w, rowY + r() * rowH, 5 + r() * 18, 4 + r() * 12, r() * 3, 0, 6.2832);
        ctx.fill();
      }
      ctx.restore();
    }

    // 하단 크림 몰딩 띠 + 금장 라인
    ctx.fillStyle = shade(cream, 10); ctx.fillRect(0, 0.58 * S, S, 0.24 * S);
    ctx.fillStyle = 'rgba(178,142,62,0.75)'; ctx.fillRect(0, 0.583 * S, S, 3);
    ctx.fillStyle = 'rgba(0,0,0,0.18)'; ctx.fillRect(0, 0.588 * S, S, 2);
    ctx.fillStyle = 'rgba(178,142,62,0.6)'; ctx.fillRect(0, 0.795 * S, S, 2.5);
    // 띠 장식: 작은 별 · 다이아
    ctx.save(); ctx.globalAlpha = 0.35; ctx.fillStyle = 'rgba(150,116,44,0.95)';
    for (let i = 0; i < 8; i++) { star(ctx, (i + 0.5) * (S / 8), 0.69 * S, 7, 4, Math.PI / 4); ctx.fill(); }
    ctx.restore();
    // 진청 걸레받이 + 노란 라인
    ctx.fillStyle = opts.base || '#14243f';
    ctx.fillRect(0, 0.82 * S, S, 0.18 * S);
    ctx.fillStyle = 'rgba(198,158,64,0.9)'; ctx.fillRect(0, 0.824 * S, S, 0.012 * S);
    ctx.fillStyle = 'rgba(0,0,0,0.25)'; ctx.fillRect(0, 0.86 * S, S, 2);
    // 상단 처마 몰딩
    ctx.fillStyle = shade(cream, -26); ctx.fillRect(0, 0, S, 0.055 * S);
    ctx.fillStyle = 'rgba(255,255,255,0.18)'; ctx.fillRect(0, 0.052 * S, S, 3);
    ctx.fillStyle = 'rgba(0,0,0,0.22)'; ctx.fillRect(0, 0.058 * S, S, 2);
    // 오염 · 긁힘 · 이음매
    blotches(ctx, S, S, 14, 'rgba(70,50,20,0.9)', (opts.seed || 71) + 3, 0.07, 0.18);
    blotches(ctx, S, S, 8, 'rgba(0,0,0,0.9)', (opts.seed || 71) + 7, 0.1, 0.26);
    cracks(ctx, S, S, 6, (opts.seed || 71) + 11, 'rgba(30,22,12,0.16)');
    // 흘러내린 물때 · 곰팡이 자국 · 페인트 벗겨짐 · 접지 음영
    drips(ctx, S, S, 10, (opts.seed || 71) + 21, 'rgba(58,40,18,0.42)', 0.52);
    blotches(ctx, S, S, 6, 'rgba(28,34,22,0.95)', (opts.seed || 71) + 23, 0.16, 0.2);
    peel(ctx, S, S, 9, (opts.seed || 71) + 31, 'rgba(196,184,160,0.9)', 'rgba(40,30,20,0.5)');
    // 벽 하단 끈적한 때(바닥 몰딩 위)
    const gr = ctx.createLinearGradient(0, 0.62 * S, 0, 0.82 * S);
    gr.addColorStop(0, 'rgba(20,14,8,0)'); gr.addColorStop(1, 'rgba(20,14,8,0.30)');
    ctx.fillStyle = gr; ctx.fillRect(0, 0.62 * S, S, 0.2 * S);
    wallAO(ctx, S, 0.68, 0.34);
    grain(ctx, S, S, 14, (opts.seed || 71) + 5);
    return c;
  }

  // 3D 없이 그림자 실루엣만 — 벽 패널 장식용
  function mascotSilhouette(ctx, x, y, R, kind) {
    ctx.save();
    ctx.translate(x, y);
    ctx.fillStyle = '#fff8e6';
    if (kind === 0) {
      // 허기: 큰 머리 + 귀 + 긴 팔
      ctx.beginPath(); ctx.ellipse(0, -R * 0.55, R * 0.75, R * 0.72, 0, 0, 6.2832); ctx.fill();
      ctx.beginPath(); ctx.ellipse(-R * 0.6, -R * 1.05, R * 0.2, R * 0.3, -0.5, 0, 6.2832); ctx.fill();
      ctx.beginPath(); ctx.ellipse(R * 0.6, -R * 1.05, R * 0.2, R * 0.3, 0.5, 0, 6.2832); ctx.fill();
      ctx.beginPath(); ctx.ellipse(0, R * 0.35, R * 0.34, R * 0.5, 0, 0, 6.2832); ctx.fill();
      ctx.lineWidth = R * 0.22; ctx.strokeStyle = '#fff8e6'; ctx.lineCap = 'round';
      ctx.beginPath(); ctx.moveTo(-R * 0.28, R * 0.2); ctx.lineTo(-R * 0.55, R * 1.15); ctx.stroke();
      ctx.beginPath(); ctx.moveTo(R * 0.28, R * 0.2); ctx.lineTo(R * 0.55, R * 1.15); ctx.stroke();
    } else if (kind === 1) {
      // 포피: 양갈래 곱슬머리 + 드레스
      ctx.beginPath();
      ctx.moveTo(-R * 0.55, R * 1.0); ctx.lineTo(R * 0.55, R * 1.0);
      ctx.lineTo(R * 0.28, R * 0.1); ctx.lineTo(-R * 0.28, R * 0.1); ctx.closePath(); ctx.fill();
      ctx.beginPath(); ctx.arc(0, -R * 0.25, R * 0.34, 0, 6.2832); ctx.fill();
      ctx.beginPath(); ctx.arc(-R * 0.52, -R * 0.35, R * 0.24, 0, 6.2832); ctx.fill();
      ctx.beginPath(); ctx.arc(R * 0.52, -R * 0.35, R * 0.24, 0, 6.2832); ctx.fill();
    } else {
      // 캣비: 동글몸 + 더듬이
      ctx.beginPath(); ctx.ellipse(0, R * 0.3, R * 0.62, R * 0.52, 0, 0, 6.2832); ctx.fill();
      ctx.beginPath(); ctx.arc(0, -R * 0.3, R * 0.4, 0, 6.2832); ctx.fill();
      ctx.beginPath(); ctx.moveTo(-R * 0.3, -R * 0.55); ctx.lineTo(-R * 0.16, -R * 0.95); ctx.lineTo(-R * 0.04, -R * 0.58); ctx.fill();
      ctx.beginPath(); ctx.moveTo(R * 0.3, -R * 0.55); ctx.lineTo(R * 0.16, -R * 0.95); ctx.lineTo(R * 0.04, -R * 0.58); ctx.fill();
      ctx.lineWidth = R * 0.06; ctx.strokeStyle = '#fff8e6';
      ctx.beginPath(); ctx.moveTo(-R * 0.2, -R * 0.6); ctx.quadraticCurveTo(-R * 0.6, -R * 1.0, -R * 0.7, -R * 0.85); ctx.stroke();
      ctx.beginPath(); ctx.moveTo(R * 0.2, -R * 0.6); ctx.quadraticCurveTo(R * 0.6, -R * 1.0, R * 0.7, -R * 0.85); ctx.stroke();
    }
    ctx.restore();
  }
  Art.mascotSilhouette = mascotSilhouette;

  /* 붉은 벽돌 공장 외벽 — 타이틀 CRT 및 외관용 */
  function brickWall(opts) {
    opts = opts || {};
    const S = 512, c = cv(S), ctx = c.getContext('2d');
    const r = U.rng(opts.seed || 81);
    ctx.fillStyle = '#2a1a16'; ctx.fillRect(0, 0, S, S);
    const rows = 16, bw = S / 8, bh = S / rows;
    for (let y = 0; y < rows; y++) {
      const off = (y % 2) * (bw / 2);
      for (let x = -1; x < 9; x++) {
        const v = (r() - 0.5) * 34;
        const base = [138 + v, 52 + v * 0.5, 40 + v * 0.4];
        ctx.fillStyle = 'rgb(' + base.map((q) => Math.max(0, Math.min(255, Math.round(q)))).join(',') + ')';
        ctx.fillRect(x * bw + off + 2, y * bh + 2, bw - 4, bh - 4);
        ctx.fillStyle = 'rgba(255,220,190,0.06)';
        ctx.fillRect(x * bw + off + 2, y * bh + 2, bw - 4, 2);
        ctx.fillStyle = 'rgba(0,0,0,0.18)';
        ctx.fillRect(x * bw + off + 2, y * bh + bh - 4, bw - 4, 2);
      }
    }
    blotches(ctx, S, S, 22, 'rgba(12,10,8,0.95)', (opts.seed || 81) + 4, 0.28, 0.3);
    blotches(ctx, S, S, 8, 'rgba(40,60,30,0.9)', (opts.seed || 81) + 8, 0.18, 0.2);
    for (let i = 0; i < 14; i++) {
      const x = r() * S, y = r() * S * 0.5, w = 6 + r() * 16, h = 60 + r() * 160;
      const g = ctx.createLinearGradient(0, y, 0, y + h);
      g.addColorStop(0, 'rgba(0,0,0,0.42)'); g.addColorStop(1, 'rgba(0,0,0,0)');
      ctx.fillStyle = g; ctx.fillRect(x, y, w, h);
    }
    cracks(ctx, S, S, 10, (opts.seed || 81) + 2, 'rgba(0,0,0,0.32)');
    grain(ctx, S, S, 18, (opts.seed || 81) + 6);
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
    // 거푸집 이음 자국(가로/세로) · 물때 · 습기 얼룩 · 벗겨진 부위
    for (let x = 0; x < S; x += 170) {
      ctx.fillStyle = 'rgba(0,0,0,0.16)'; ctx.fillRect(x, 0, 3, S);
      ctx.fillStyle = 'rgba(255,255,255,0.05)'; ctx.fillRect(x + 3, 0, 1.5, S);
      for (let y = 40; y < S; y += 120) {
        ctx.fillStyle = 'rgba(0,0,0,0.22)'; ctx.beginPath(); ctx.arc(x + 30, y, 3.2, 0, 6.2832); ctx.fill();
        ctx.fillStyle = 'rgba(255,255,255,0.07)'; ctx.beginPath(); ctx.arc(x + 30, y - 1, 1.6, 0, 6.2832); ctx.fill();
      }
    }
    drips(ctx, S, S, 12, (opts.seed || 5) + 27, 'rgba(24,20,14,0.5)', 0.66);
    blotches(ctx, S, S, 8, 'rgba(46,54,34,0.95)', (opts.seed || 5) + 29, 0.22, 0.24);
    peel(ctx, S, S, 5, (opts.seed || 5) + 33, 'rgba(104,98,88,0.85)', 'rgba(10,10,8,0.5)');
    wallAO(ctx, S, 0.64, 0.36);
    grain(ctx, S, S, 20, (opts.seed || 5) + 6);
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

  /* 체커보드 바닥 (로비 · MAF) */
  function checkeredFloor(opts) {
    const S = 512, c = cv(S), ctx = c.getContext('2d');
    const n = opts.n || 4, t = S / n;
    const base = opts.base || '#e4dcc4', alt = opts.alt || '#4f7f96';
    for (let y = 0; y < n; y++) for (let x = 0; x < n; x++) {
      const r = U.rng((opts.seed || 1) * 91 + x * 13 + y * 29);
      const dark = (x + y) % 2 === 1;
      const v = (r() - 0.5) * 14;
      ctx.fillStyle = shade(dark ? alt : base, v);
      ctx.fillRect(x * t, y * t, t, t);
      // 타일 광택 그라데이션 (위에서 비치는 빛 반사 — 검사 타일 대비)
      const gl = ctx.createLinearGradient(x * t, y * t, x * t + t * 0.85, y * t + t);
      if (dark) {
        gl.addColorStop(0, 'rgba(186,236,255,0.13)');
        gl.addColorStop(0.45, 'rgba(120,190,220,0.03)');
        gl.addColorStop(1, 'rgba(0,0,0,0.18)');
      } else {
        gl.addColorStop(0, 'rgba(255,255,246,0.34)');
        gl.addColorStop(0.4, 'rgba(255,255,255,0.06)');
        gl.addColorStop(1, 'rgba(40,30,20,0.16)');
      }
      ctx.fillStyle = gl;
      ctx.fillRect(x * t, y * t, t, t);
      // 베벨 (위·왼쪽 하이라이트 / 아래쪽 그림자)
      ctx.fillStyle = 'rgba(255,255,255,' + (dark ? 0.12 : 0.3) + ')';
      ctx.fillRect(x * t + 4, y * t + 4, t - 8, 3);
      ctx.fillStyle = 'rgba(0,0,0,0.2)';
      ctx.fillRect(x * t + 4, y * t + t - 9, t - 8, 5);
      ctx.fillStyle = 'rgba(255,255,255,0.09)';
      ctx.fillRect(x * t + 4, y * t + 4, 3, t - 8);
    }
    // 그라우트 줄눈 (어둡고 살짝 파인 듯)
    for (let i = 0; i <= n; i++) {
      ctx.fillStyle = 'rgba(16,14,10,0.6)';
      ctx.fillRect(i * t - 2, 0, 4, S);
      ctx.fillRect(0, i * t - 2, S, 4);
      ctx.fillStyle = 'rgba(255,255,250,0.12)';
      ctx.fillRect(i * t + 2, 0, 1.5, S);
      ctx.fillRect(0, i * t + 2, S, 1.5);
    }
    // 얼룩 · 때 · 미끄러운 자국
    blotches(ctx, S, S, 14, 'rgba(40,30,18,0.9)', (opts.seed || 1) + 4, 0.14, 0.3);
    blotches(ctx, S, S, 6, 'rgba(255,250,235,0.9)', (opts.seed || 1) + 9, 0.07, 0.22);
    cracks(ctx, S, S, 6, (opts.seed || 1) + 7, 'rgba(0,0,0,0.14)');
    grain(ctx, S, S, 10, (opts.seed || 1) + 2);
    return c;
  }

  function metalPlate(opts) {    const S = 512, c = cv(S), ctx = c.getContext('2d');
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
    drips(ctx, S, S, 9, (opts.seed || 9) + 17, 'rgba(96,52,18,0.55)', 0.5);
    // 패널 이음매 강조 · 스크래치
    ctx.strokeStyle = 'rgba(0,0,0,0.4)'; ctx.lineWidth = 2.5;
    ctx.strokeRect(4, 4, S - 8, S - 8);
    wallAO(ctx, S, 0.7, 0.3);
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
    // 녹물 흘러내림 · 리벳 · 그림자
    drips(ctx, S, S, 8, (opts.seed || 51) + 19, 'rgba(104,58,20,0.5)', 0.42);
    for (let y = 28; y < S; y += 124) for (let x = 20; x < S; x += 84) {
      const g = ctx.createRadialGradient(x - 1.5, y - 1.5, 0, x, y, 5);
      g.addColorStop(0, 'rgba(255,255,255,0.4)'); g.addColorStop(1, 'rgba(10,12,14,0.55)');
      ctx.fillStyle = g; ctx.beginPath(); ctx.arc(x, y, 4.2, 0, 6.2832); ctx.fill();
    }
    wallAO(ctx, S, 0.7, 0.32);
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
  function furStroke(ctx, cx, cy, rad, n, seed, a0, a1) {
    const r = U.rng(seed || 5);
    for (let i = 0; i < n; i++) {
      const a = a0 + r() * (a1 - a0);
      const rr = rad * (0.9 + r() * 0.1);
      const len = rad * (0.06 + r() * 0.14);
      const x = cx + Math.cos(a) * rr, y = cy + Math.sin(a) * rr;
      ctx.strokeStyle = 'rgba(' + (r() > 0.5 ? '150,205,255' : '12,52,130') + ',' + (0.25 + r() * 0.5) + ')';
      ctx.lineWidth = Math.max(0.8, rad * 0.022);
      ctx.beginPath();
      ctx.moveTo(x, y);
      ctx.lineTo(x + Math.cos(a) * len, y + Math.sin(a) * len);
      ctx.stroke();
    }
  }

  /* 원작 허기 워기 — 코발트 블루 털, 노란 손발, 빨간 큰 입술, 하늘색 나비넥타이 */
  function drawHuggyHead(ctx, x, y, R, opts) {
    opts = opts || {};
    ctx.save();
    ctx.translate(x, y);
    const body = opts.body !== false;
    if (body) {
      // 몸통 · 긴 팔 · 다리 (작게)
      ctx.fillStyle = '#1b57b8';
      ctx.beginPath(); ctx.ellipse(0, R * 1.5, R * 0.42, R * 0.6, 0, 0, 6.2832); ctx.fill();
      ctx.strokeStyle = '#1b57b8'; ctx.lineWidth = R * 0.13; ctx.lineCap = 'round';
      for (let s = -1; s <= 1; s += 2) {
        ctx.beginPath(); ctx.moveTo(s * R * 0.3, R * 1.25); ctx.quadraticCurveTo(s * R * 0.9, R * 1.7, s * R * 0.95, R * 2.5); ctx.stroke();
        ctx.beginPath(); ctx.moveTo(s * R * 0.16, R * 1.9); ctx.lineTo(s * R * 0.2, R * 2.9); ctx.stroke();
      }
      // 노란 손발
      ctx.fillStyle = '#f0c020';
      for (let s = -1; s <= 1; s += 2) {
        ctx.beginPath(); ctx.ellipse(s * R * 0.95, R * 2.56, R * 0.13, R * 0.16, 0, 0, 6.2832); ctx.fill();
        ctx.beginPath(); ctx.ellipse(s * R * 0.2, R * 2.98, R * 0.14, R * 0.09, 0, 0, 6.2832); ctx.fill();
      }
    }
    // 귀(뾰족한 털)
    ctx.fillStyle = '#1e5ec4';
    for (let s = -1; s <= 1; s += 2) {
      ctx.beginPath();
      ctx.moveTo(s * R * 0.54, -R * 0.72);
      ctx.lineTo(s * R * 0.96, -R * 1.16);
      ctx.lineTo(s * R * 0.84, -R * 0.42);
      ctx.closePath(); ctx.fill();
    }
    // 머리 (위가 넓은 사다리꼴 느낌)
    const g = ctx.createRadialGradient(-R * 0.22, -R * 0.34, R * 0.12, 0, 0, R * 1.05);
    g.addColorStop(0, '#5aa0ff'); g.addColorStop(0.55, '#2a72de'); g.addColorStop(1, '#14479c');
    ctx.fillStyle = g;
    ctx.beginPath();
    ctx.moveTo(-R * 0.92, -R * 0.42);
    ctx.quadraticCurveTo(-R * 0.95, -R * 1.0, 0, -R * 1.0);
    ctx.quadraticCurveTo(R * 0.95, -R * 1.0, R * 0.92, -R * 0.42);
    ctx.quadraticCurveTo(R * 0.86, R * 0.55, R * 0.52, R * 0.72);
    ctx.quadraticCurveTo(0, R * 0.92, -R * 0.52, R * 0.72);
    ctx.quadraticCurveTo(-R * 0.86, R * 0.55, -R * 0.92, -R * 0.42);
    ctx.closePath(); ctx.fill();
    // 털 결
    furStroke(ctx, 0, -R * 0.1, R * 0.78, 220, 12, 0, 6.2832);
    // 눈 — 크고 검은, 흰 하이라이트
    for (let s = -1; s <= 1; s += 2) {
      ctx.fillStyle = '#f6f8ff';
      ctx.beginPath(); ctx.ellipse(s * R * 0.34, -R * 0.3, R * 0.235, R * 0.255, 0, 0, 6.2832); ctx.fill();
      ctx.fillStyle = '#08080f';
      ctx.beginPath(); ctx.ellipse(s * R * 0.34, -R * 0.29, R * 0.175, R * 0.21, 0, 0, 6.2832); ctx.fill();
      ctx.fillStyle = 'rgba(255,255,255,0.92)';
      ctx.beginPath(); ctx.arc(s * R * 0.34 + s * R * 0.05, -R * 0.36, R * 0.045, 0, 6.2832); ctx.fill();
      ctx.beginPath(); ctx.arc(s * R * 0.34 - s * R * 0.05, -R * 0.22, R * 0.022, 0, 6.2832); ctx.fill();
    }
    // 빨간 입술 (큰 U자) + 이빨
    ctx.fillStyle = '#12060a';
    ctx.beginPath(); ctx.ellipse(0, R * 0.3, R * 0.6, R * 0.42, 0, 0, 6.2832); ctx.fill();
    ctx.fillStyle = '#f2eee0';
    for (let i = -4; i <= 4; i++) {
      const tx = i * R * 0.115, depth = R * (0.30 - Math.abs(i) * 0.022);
      ctx.beginPath();
      ctx.moveTo(tx - R * 0.042, R * 0.1);
      ctx.lineTo(tx + R * 0.042, R * 0.1);
      ctx.lineTo(tx, R * 0.1 + depth);
      ctx.closePath(); ctx.fill();
      ctx.beginPath();
      ctx.moveTo(tx - R * 0.038, R * 0.56);
      ctx.lineTo(tx + R * 0.038, R * 0.56);
      ctx.lineTo(tx, R * 0.56 - depth * 0.9);
      ctx.closePath(); ctx.fill();
    }
    ctx.strokeStyle = '#c81420';
    ctx.lineWidth = R * 0.13;
    ctx.lineCap = 'round';
    ctx.beginPath();
    ctx.ellipse(0, R * 0.14, R * 0.6, R * 0.42, 0, 0.18, Math.PI - 0.18);
    ctx.stroke();
    ctx.strokeStyle = 'rgba(255,90,90,0.55)';
    ctx.lineWidth = R * 0.035;
    ctx.beginPath();
    ctx.ellipse(0, R * 0.12, R * 0.58, R * 0.40, 0, 0.3, Math.PI - 0.3);
    ctx.stroke();
    // 나비넥타이
    const by = R * 1.02;
    ctx.fillStyle = '#8fe0f4';
    ctx.beginPath(); ctx.moveTo(-R * 0.34, by - R * 0.1); ctx.lineTo(0, by); ctx.lineTo(-R * 0.34, by + R * 0.1); ctx.closePath(); ctx.fill();
    ctx.beginPath(); ctx.moveTo(R * 0.34, by - R * 0.1); ctx.lineTo(0, by); ctx.lineTo(R * 0.34, by + R * 0.1); ctx.closePath(); ctx.fill();
    ctx.fillStyle = '#aeeefb';
    ctx.beginPath(); ctx.arc(0, by, R * 0.075, 0, 6.2832); ctx.fill();
    ctx.restore();
  }
  Art.drawHuggyHead = drawHuggyHead;

  function drawPoppyDoll(ctx, x, y, R, eyesOpen, glow) {
    ctx.save();
    ctx.translate(x, y);
    // ---- 다리 · 메리제인 ----
    ctx.strokeStyle = '#f4e6d8'; ctx.lineWidth = R * 0.10; ctx.lineCap = 'round';
    ctx.beginPath(); ctx.moveTo(-R * 0.14, R * 0.82); ctx.lineTo(-R * 0.17, R * 1.06); ctx.stroke();
    ctx.beginPath(); ctx.moveTo(R * 0.14, R * 0.82); ctx.lineTo(R * 0.17, R * 1.06); ctx.stroke();
    ctx.fillStyle = '#141018';
    ctx.beginPath(); ctx.ellipse(-R * 0.18, R * 1.10, R * 0.09, R * 0.055, 0, 0, 6.2832); ctx.fill();
    ctx.beginPath(); ctx.ellipse(R * 0.18, R * 1.10, R * 0.09, R * 0.055, 0, 0, 6.2832); ctx.fill();
    // ---- 드레스 (파우더 블루 · 프릴) ----
    const dg = ctx.createLinearGradient(0, R * 0.1, 0, R * 0.95);
    dg.addColorStop(0, '#a8d8ef'); dg.addColorStop(0.6, '#8cc6e4'); dg.addColorStop(1, '#6fb0d4');
    ctx.fillStyle = dg;
    ctx.beginPath();
    ctx.moveTo(-R * 0.26, R * 0.12);
    ctx.lineTo(R * 0.26, R * 0.12);
    ctx.bezierCurveTo(R * 0.5, R * 0.5, R * 0.62, R * 0.8, R * 0.6, R * 0.9);
    ctx.quadraticCurveTo(0, R * 0.98, -R * 0.6, R * 0.9);
    ctx.bezierCurveTo(-R * 0.62, R * 0.8, -R * 0.5, R * 0.5, -R * 0.26, R * 0.12);
    ctx.closePath(); ctx.fill();
    ctx.strokeStyle = 'rgba(255,255,255,0.55)'; ctx.lineWidth = R * 0.018;
    for (let i = 0; i < 3; i++) {
      ctx.beginPath();
      ctx.moveTo(-R * (0.32 + i * 0.1), R * (0.35 + i * 0.16));
      ctx.quadraticCurveTo(0, R * (0.5 + i * 0.18), R * (0.32 + i * 0.1), R * (0.35 + i * 0.16));
      ctx.stroke();
    }
    // 리본 몇 개
    ctx.fillStyle = '#e8f4ff';
    for (let i = -1; i <= 1; i += 2) {
      ctx.beginPath(); ctx.ellipse(i * R * 0.2, R * 0.30, R * 0.05, R * 0.03, i * 0.5, 0, 6.2832); ctx.fill();
    }
    // 소매 · 팔
    ctx.fillStyle = '#a8d8ef';
    for (let i = -1; i <= 1; i += 2) {
      ctx.beginPath(); ctx.ellipse(i * R * 0.32, R * 0.16, R * 0.12, R * 0.1, i * 0.35, 0, 6.2832); ctx.fill();
      ctx.strokeStyle = '#f4e6d8'; ctx.lineWidth = R * 0.07;
      ctx.beginPath(); ctx.moveTo(i * R * 0.34, R * 0.2); ctx.lineTo(i * R * 0.44, R * 0.44); ctx.stroke();
    }
    // ---- 머리 (자기 · 도자기 피부) ----
    const g = ctx.createRadialGradient(-R * 0.12, -R * 0.26, R * 0.04, 0, -R * 0.1, R * 0.42);
    g.addColorStop(0, '#fdf6ee'); g.addColorStop(1, '#e8d8ca');
    ctx.fillStyle = g;
    ctx.beginPath(); ctx.ellipse(0, -R * 0.12, R * 0.30, R * 0.34, 0, 0, 6.2832); ctx.fill();
    // 주근깨 · 볼
    ctx.fillStyle = 'rgba(206,120,120,0.30)';
    ctx.beginPath(); ctx.arc(-R * 0.19, R * 0.0, R * 0.06, 0, 6.2832); ctx.fill();
    ctx.beginPath(); ctx.arc(R * 0.19, R * 0.0, R * 0.06, 0, 6.2832); ctx.fill();
    ctx.fillStyle = 'rgba(150,90,70,0.45)';
    for (let i = 0; i < 7; i++) {
      const a = i * 2.1;
      ctx.beginPath();
      ctx.arc(-R * 0.17 + Math.cos(a) * R * 0.05, -R * 0.02 + Math.sin(a) * R * 0.035, R * 0.008, 0, 6.2832);
      ctx.fill();
      ctx.beginPath();
      ctx.arc(R * 0.17 + Math.cos(a) * R * 0.05, -R * 0.02 + Math.sin(a) * R * 0.035, R * 0.008, 0, 6.2832);
      ctx.fill();
    }
    // ---- 붉은 곱슬머리 · 양갈래 ----
    const hairCol = '#b4242c';
    const hairHi = '#e04a44';
    const curls = (cx, cy, rad, n, seed) => {
      const r = U.rng(seed || 3);
      for (let i = 0; i < n; i++) {
        const a = (i / n) * 6.2832;
        const rr = rad * (0.62 + r() * 0.42);
        ctx.fillStyle = r() > 0.45 ? hairCol : hairHi;
        ctx.beginPath();
        ctx.arc(cx + Math.cos(a) * rr, cy + Math.sin(a) * rr, rad * (0.28 + r() * 0.2), 0, 6.2832);
        ctx.fill();
      }
    };
    // 머리 위 · 옆머리
    ctx.fillStyle = hairCol;
    ctx.beginPath();
    ctx.ellipse(0, -R * 0.30, R * 0.32, R * 0.24, 0, Math.PI, 6.2832);
    ctx.fill();
    ctx.beginPath(); ctx.ellipse(-R * 0.28, -R * 0.20, R * 0.09, R * 0.2, 0.12, 0, 6.2832); ctx.fill();
    ctx.beginPath(); ctx.ellipse(R * 0.28, -R * 0.20, R * 0.09, R * 0.2, -0.12, 0, 6.2832); ctx.fill();
    curls(-R * 0.30, -R * 0.26, R * 0.10, 9, 5);
    curls(R * 0.30, -R * 0.26, R * 0.10, 9, 9);
    // 양갈래 곱슬 다발
    curls(-R * 0.46, -R * 0.36, R * 0.22, 16, 13);
    curls(R * 0.46, -R * 0.36, R * 0.22, 16, 17);
    // 하늘색 리본
    ctx.fillStyle = '#9ad8ef';
    for (let i = -1; i <= 1; i += 2) {
      ctx.beginPath(); ctx.ellipse(i * R * 0.40, -R * 0.50, R * 0.07, R * 0.045, i * 0.6, 0, 6.2832); ctx.fill();
      ctx.beginPath(); ctx.ellipse(i * R * 0.44, -R * 0.44, R * 0.06, R * 0.04, i * -0.5, 0, 6.2832); ctx.fill();
    }
    // ---- 눈 (파란 눈 · 속눈썹) ----
    for (let i = -1; i <= 1; i += 2) {
      if (eyesOpen) {
        ctx.fillStyle = '#f8fbff';
        ctx.beginPath(); ctx.ellipse(i * R * 0.105, -R * 0.13, R * 0.072, R * 0.086, 0, 0, 6.2832); ctx.fill();
        ctx.fillStyle = '#3a7fc4';
        ctx.beginPath(); ctx.arc(i * R * 0.105, -R * 0.12, R * 0.052, 0, 6.2832); ctx.fill();
        ctx.fillStyle = '#0a0a12';
        ctx.beginPath(); ctx.arc(i * R * 0.105, -R * 0.12, R * 0.026, 0, 6.2832); ctx.fill();
        ctx.fillStyle = glow ? 'rgba(255,246,190,0.95)' : 'rgba(255,255,255,0.9)';
        ctx.beginPath(); ctx.arc(i * R * 0.09, -R * 0.145, R * 0.016, 0, 6.2832); ctx.fill();
        ctx.strokeStyle = '#1a1216'; ctx.lineWidth = R * 0.016;
        ctx.beginPath();
        ctx.ellipse(i * R * 0.105, -R * 0.13, R * 0.08, R * 0.09, 0, Math.PI + 0.35, 6.2832 - 0.35);
        ctx.stroke();
      } else {
        ctx.strokeStyle = '#7a5f52'; ctx.lineWidth = R * 0.02;
        ctx.beginPath();
        ctx.arc(i * R * 0.105, -R * 0.15, R * 0.08, 0.35, Math.PI - 0.35);
        ctx.stroke();
        ctx.strokeStyle = '#1a1216'; ctx.lineWidth = R * 0.014;
        ctx.beginPath(); ctx.moveTo(i * R * 0.05, -R * 0.10); ctx.lineTo(i * R * 0.16, -R * 0.10); ctx.stroke();
      }
      // 눈썹
      ctx.strokeStyle = 'rgba(30,20,24,0.7)'; ctx.lineWidth = R * 0.012;
      ctx.beginPath(); ctx.arc(i * R * 0.105, -R * 0.20, R * 0.075, Math.PI + 0.5, 6.2832 - 0.5); ctx.stroke();
    }
    // ---- 입 (진한 빨강 립스틱) ----
    ctx.strokeStyle = '#a8202c'; ctx.lineWidth = R * 0.026;
    ctx.beginPath(); ctx.arc(0, R * 0.02, R * 0.07, 0.35, Math.PI - 0.35); ctx.stroke();
    ctx.fillStyle = 'rgba(168,32,44,0.5)';
    ctx.beginPath(); ctx.ellipse(0, R * 0.04, R * 0.05, R * 0.024, 0, 0, 6.2832); ctx.fill();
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
      drawHuggyHead(ctx, W / 2, 290, 86);
      ctx.fillStyle = '#ffe9a8'; ctx.font = '700 26px ' + FONT_READ;
      ctx.fillText('A TOY FOR EVERY CHILD', W / 2, 452);
      ctx.font = '600 18px ' + FONT_READ;
      ctx.fillStyle = 'rgba(255,255,255,0.6)';
      ctx.fillText('SINCE 1930 · PLAYTIME FACTORY', W / 2, 482);
      torn(ctx, W, H, 7);
    } else if (kind === 'huggy') {
      posterBase(ctx, W, H);
      ctx.fillStyle = '#183a6b'; ctx.fillRect(10, 10, W - 20, H - 20);
      drawHuggyHead(ctx, W / 2, 280, 96);
      ctx.textAlign = 'center';
      ctx.fillStyle = '#ffd94a'; ctx.font = '900 54px ' + FONT_DISPLAY;
      ctx.fillText('HUGGY', W / 2, 96);
      ctx.fillText('WUGGY', W / 2, 148);
      ctx.fillStyle = '#fff'; ctx.font = '600 20px ' + FONT_READ;
      ctx.fillText('EVERYONE NEEDS A HUG', W / 2, 474);
      torn(ctx, W, H, 12);
    } else if (kind === 'boogie') {
      posterBase(ctx, W, H);
      ctx.fillStyle = '#0f3a2c'; ctx.fillRect(10, 10, W - 20, H - 20);
      ctx.save(); ctx.translate(W / 2, 300);
      ctx.fillStyle = '#4fbf5a';
      ctx.beginPath(); ctx.ellipse(0, 40, 84, 70, 0, 0, 6.2832); ctx.fill();
      ctx.beginPath(); ctx.ellipse(0, -40, 60, 54, 0, 0, 6.2832); ctx.fill();
      ctx.fillStyle = '#2f8a3c';
      for (let i = 0; i < 3; i++) { ctx.beginPath(); ctx.ellipse(0, -10 + i * 34, 52, 9, 0, 0, 6.2832); ctx.fill(); }
      ctx.fillStyle = '#fff';
      for (let s = -1; s <= 1; s += 2) { ctx.beginPath(); ctx.arc(s * 26, -52, 20, 0, 6.2832); ctx.fill(); }
      ctx.fillStyle = '#10161a';
      for (let s = -1; s <= 1; s += 2) { ctx.beginPath(); ctx.arc(s * 26, -52, 9, 0, 6.2832); ctx.fill(); }
      ctx.strokeStyle = '#10161a'; ctx.lineWidth = 5;
      ctx.beginPath(); ctx.arc(0, -24, 26, 0.2, Math.PI - 0.2); ctx.stroke();
      ctx.strokeStyle = '#2f8a3c'; ctx.lineWidth = 10; ctx.lineCap = 'round';
      ctx.beginPath(); ctx.moveTo(-46, 20); ctx.lineTo(-92, 70); ctx.stroke();
      ctx.beginPath(); ctx.moveTo(46, 20); ctx.lineTo(92, 70); ctx.stroke();
      ctx.restore();
      ctx.textAlign = 'center';
      ctx.fillStyle = '#c8ffb0'; ctx.font = '900 44px ' + FONT_DISPLAY;
      ctx.fillText('BOOGIE BOT', W / 2, 80);
      ctx.fillStyle = 'rgba(210,255,200,0.75)'; ctx.font = '600 19px ' + FONT_READ;
      ctx.fillText('HE DANCES ALL NIGHT LONG', W / 2, 470);
      torn(ctx, W, H, 17);
    } else if (kind === 'candycat') {
      posterBase(ctx, W, H);
      ctx.fillStyle = '#3a1a3e'; ctx.fillRect(10, 10, W - 20, H - 20);
      ctx.save(); ctx.translate(W / 2, 310);
      ctx.fillStyle = '#e56fb0';
      ctx.beginPath(); ctx.ellipse(0, 30, 92, 78, 0, 0, 6.2832); ctx.fill();
      ctx.beginPath(); ctx.arc(0, -56, 62, 0, 6.2832); ctx.fill();
      ctx.beginPath(); ctx.moveTo(-56, -86); ctx.lineTo(-30, -146); ctx.lineTo(-12, -92); ctx.fill();
      ctx.beginPath(); ctx.moveTo(56, -86); ctx.lineTo(30, -146); ctx.lineTo(12, -92); ctx.fill();
      ctx.fillStyle = '#fff';
      for (let s = -1; s <= 1; s += 2) { ctx.beginPath(); ctx.arc(s * 24, -64, 19, 0, 6.2832); ctx.fill(); }
      ctx.fillStyle = '#1a1018';
      for (let s = -1; s <= 1; s += 2) { ctx.beginPath(); ctx.arc(s * 24, -64, 9, 0, 6.2832); ctx.fill(); }
      ctx.fillStyle = '#ffe0f0';
      ctx.beginPath(); ctx.moveTo(-9, -40); ctx.lineTo(9, -40); ctx.lineTo(0, -30); ctx.closePath(); ctx.fill();
      ctx.strokeStyle = '#1a1018'; ctx.lineWidth = 4;
      ctx.beginPath(); ctx.arc(0, -40, 22, 0.15, Math.PI - 0.15); ctx.stroke();
      ctx.strokeStyle = 'rgba(255,255,255,0.7)'; ctx.lineWidth = 6;
      for (let i = -1; i <= 1; i += 2) {
        ctx.beginPath(); ctx.moveTo(i * 30, -20); ctx.lineTo(i * 96, -6); ctx.stroke();
        ctx.beginPath(); ctx.moveTo(i * 30, -4); ctx.lineTo(i * 96, 16); ctx.stroke();
      }
      ctx.restore();
      ctx.textAlign = 'center';
      ctx.fillStyle = '#ffc8e8'; ctx.font = '900 42px ' + FONT_DISPLAY;
      ctx.fillText('CANDY CAT', W / 2, 76);
      ctx.fillStyle = 'rgba(255,220,240,0.72)'; ctx.font = '600 19px ' + FONT_READ;
      ctx.fillText('SWEETER THAN CANDY', W / 2, 480);
      torn(ctx, W, H, 23);
    } else if (kind === 'kissy') {
      posterBase(ctx, W, H);
      ctx.fillStyle = '#2b1a3f'; ctx.fillRect(10, 10, W - 20, H - 20);
      ctx.save(); ctx.translate(W / 2, 292);
      ctx.fillStyle = '#f08fc0';
      ctx.beginPath(); ctx.ellipse(0, 40, 54, 96, 0, 0, 6.2832); ctx.fill();
      ctx.beginPath(); ctx.ellipse(-70, 10, 18, 74, 0.3, 0, 6.2832); ctx.fill();
      ctx.beginPath(); ctx.ellipse(70, 10, 18, 74, -0.3, 0, 6.2832); ctx.fill();
      ctx.beginPath(); ctx.ellipse(0, -92, 64, 62, 0, 0, 6.2832); ctx.fill();
      ctx.fillStyle = '#ffe6f4';
      for (let s = -1; s <= 1; s += 2) { ctx.beginPath(); ctx.arc(s * 24, -100, 18, 0, 6.2832); ctx.fill(); }
      ctx.fillStyle = '#1a1018';
      for (let s = -1; s <= 1; s += 2) { ctx.beginPath(); ctx.arc(s * 24, -100, 8, 0, 6.2832); ctx.fill(); }
      ctx.strokeStyle = '#c8143c'; ctx.lineWidth = 12; ctx.lineCap = 'round';
      ctx.beginPath(); ctx.ellipse(0, -70, 34, 22, 0, 0.2, Math.PI - 0.2); ctx.stroke();
      ctx.strokeStyle = '#f08fc0'; ctx.lineWidth = 26;
      ctx.beginPath(); ctx.moveTo(-44, 90); ctx.lineTo(-52, 168); ctx.stroke();
      ctx.beginPath(); ctx.moveTo(44, 90); ctx.lineTo(52, 168); ctx.stroke();
      ctx.fillStyle = '#f0c020';
      ctx.beginPath(); ctx.ellipse(-52, 176, 20, 12, 0, 0, 6.2832); ctx.fill();
      ctx.beginPath(); ctx.ellipse(52, 176, 20, 12, 0, 0, 6.2832); ctx.fill();
      ctx.restore();
      ctx.textAlign = 'center';
      ctx.fillStyle = '#ffd0e8'; ctx.font = '900 44px ' + FONT_DISPLAY;
      ctx.fillText('KISSY MISSY', W / 2, 74);
      ctx.fillStyle = 'rgba(255,225,240,0.72)'; ctx.font = '600 19px ' + FONT_READ;
      ctx.fillText('A KISS FOR EVERYONE', W / 2, 476);
      torn(ctx, W, H, 29);
    } else if (kind === 'catbee') {
      posterBase(ctx, W, H);
      ctx.fillStyle = '#f2c33a'; ctx.fillRect(10, 10, W - 20, H - 20);
      ctx.save(); ctx.translate(W / 2, 300);
      // 날개
      ctx.fillStyle = 'rgba(255,255,255,0.75)';
      for (let s = -1; s <= 1; s += 2) {
        ctx.beginPath(); ctx.ellipse(s * 74, -34, 40, 62, s * 0.4, 0, 6.2832); ctx.fill();
      }
      // 몸통 줄무니
      ctx.fillStyle = '#e8a300';
      ctx.beginPath(); ctx.ellipse(0, 30, 78, 66, 0, 0, 6.2832); ctx.fill();
      ctx.fillStyle = '#2b2b32';
      for (let i = 0; i < 3; i++) { ctx.beginPath(); ctx.ellipse(0, 8 + i * 26, 66, 10, 0, 0, 6.2832); ctx.fill(); }
      // 머리 · 눈
      ctx.fillStyle = '#e8a300';
      ctx.beginPath(); ctx.arc(0, -52, 50, 0, 6.2832); ctx.fill();
      ctx.fillStyle = '#fff';
      for (let s = -1; s <= 1; s += 2) { ctx.beginPath(); ctx.arc(s * 20, -58, 16, 0, 6.2832); ctx.fill(); }
      ctx.fillStyle = '#16161c';
      for (let s = -1; s <= 1; s += 2) { ctx.beginPath(); ctx.arc(s * 20, -58, 7, 0, 6.2832); ctx.fill(); }
      // 더듬이
      ctx.strokeStyle = '#2b2b32'; ctx.lineWidth = 5;
      ctx.beginPath(); ctx.moveTo(-14, -94); ctx.quadraticCurveTo(-34, -128, -50, -118); ctx.stroke();
      ctx.beginPath(); ctx.moveTo(14, -94); ctx.quadraticCurveTo(34, -128, 50, -118); ctx.stroke();
      ctx.restore();
      ctx.textAlign = 'center';
      ctx.fillStyle = '#4a2a00'; ctx.font = '900 46px ' + FONT_DISPLAY;
      ctx.fillText('CAT-BEE', W / 2, 78);
      ctx.fillStyle = 'rgba(70,40,0,0.72)'; ctx.font = '600 19px ' + FONT_READ;
      ctx.fillText('SWAP-IMALS · AGES 3+', W / 2, 478);
      torn(ctx, W, H, 37);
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
    } else if (kind === 'bron') {
      // 'Eat healthy like Bron' — 초록 브론 캐릭터 영양 포스터
      posterBase(ctx, W, H);
      ctx.fillStyle = '#1f5a3a'; ctx.fillRect(10, 10, W - 20, H - 20);
      ctx.save(); ctx.translate(W / 2, 295);
      ctx.fillStyle = '#6fd06a'; ctx.beginPath(); ctx.ellipse(0, 20, 98, 86, 0, 0, 6.2832); ctx.fill();
      ctx.beginPath(); ctx.arc(0, -70, 66, 0, 6.2832); ctx.fill();
      ctx.fillStyle = '#3f9a4a';
      ctx.beginPath(); ctx.ellipse(0, 30, 64, 46, 0, 0, 6.2832); ctx.fill();
      ctx.fillStyle = '#fff'; for (let s = -1; s <= 1; s += 2) { ctx.beginPath(); ctx.arc(s * 26, -82, 20, 0, 6.2832); ctx.fill(); }
      ctx.fillStyle = '#10241a'; for (let s = -1; s <= 1; s += 2) { ctx.beginPath(); ctx.arc(s * 26, -80, 9, 0, 6.2832); ctx.fill(); }
      ctx.strokeStyle = '#10241a'; ctx.lineWidth = 6; ctx.beginPath(); ctx.arc(0, -58, 28, 0.2, Math.PI - 0.2); ctx.stroke();
      // 사과
      ctx.fillStyle = '#d1333f'; ctx.beginPath(); ctx.arc(92, 24, 26, 0, 6.2832); ctx.fill();
      ctx.fillStyle = '#3f9a4a'; ctx.beginPath(); ctx.ellipse(100, 0, 12, 6, 0.6, 0, 6.2832); ctx.fill();
      ctx.restore();
      ctx.textAlign = 'center';
      ctx.fillStyle = '#eaffd0'; ctx.font = '900 40px ' + FONT_DISPLAY;
      ctx.fillText('EAT HEALTHY', W / 2, 78);
      ctx.fillStyle = '#ffd94a'; ctx.font = '900 54px ' + FONT_DISPLAY;
      ctx.fillText('LIKE BRON!', W / 2, 138);
      ctx.fillStyle = 'rgba(220,255,200,0.78)'; ctx.font = '600 20px ' + FONT_READ;
      ctx.fillText('A TOY FOR A HEALTHY DAY', W / 2, 470);
      torn(ctx, W, H, 23);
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
    // 원작의 경고 낙서 — RUN / GO BACK / STOP / DANGER / TURN AROUND
    const warn = [
      ['RUN', 130, 120, -0.16, 64], ['GO BACK', 330, 330, 0.08, 52],
      ['STOP', 760, 110, 0.12, 62], ['DANGER', 860, 350, -0.1, 48],
      ['TURN AROUND', 520, 90, 0.05, 40], ['RUN', 640, 430, -0.06, 44],
      ['STOP', 170, 430, 0.1, 40],
    ];
    warn.forEach((wline) => {
      ctx.save();
      ctx.translate(wline[1], wline[2]);
      ctx.rotate(wline[3]);
      ctx.globalAlpha = 0.55;
      ctx.fillStyle = '#f2ead6';
      ctx.font = '900 ' + wline[4] + 'px ' + FONT_DISPLAY;
      ctx.textAlign = 'center';
      ctx.fillText(wline[0], 0, 0);
      ctx.restore();
    });
    // 붉은 손자국
    ctx.save();
    ctx.globalAlpha = 0.35;
    ctx.fillStyle = '#7a1018';
    for (let i = 0; i < 4; i++) {
      ctx.save();
      ctx.translate(220 + i * 190, 260 + (i % 2) * 90);
      ctx.rotate(-0.4 + i * 0.2);
      ctx.beginPath(); ctx.ellipse(0, 0, 22, 34, 0, 0, 6.2832); ctx.fill();
      for (let f = 0; f < 4; f++) {
        ctx.beginPath(); ctx.ellipse(-16 + f * 11, -42, 5, 18, 0, 0, 6.2832); ctx.fill();
      }
      ctx.restore();
    }
    ctx.restore();
    blotches(ctx, W, H, 18, 'rgba(0,0,0,0.9)', 99, 0.3, 0.2);
    grain(ctx, W, H, 18, 101);
    cache[key] = c;
    return c;
  };

  /* 문 위 아치 장식 패널 — 원작 로비의 마스코트 컷아웃 + 구역명 */
  Art.archPanel = function (label, kind, col) {
    const W2 = 512, H2 = 640, c = cv(W2, H2), ctx = c.getContext('2d');
    ctx.fillStyle = col || '#c8342f';
    ctx.fillRect(0, 0, W2, H2);
    // 크림 아치
    ctx.fillStyle = '#efe4c8';
    ctx.beginPath();
    ctx.moveTo(40, H2); ctx.lineTo(40, 260);
    ctx.quadraticCurveTo(W2 / 2, 20, W2 - 40, 260);
    ctx.lineTo(W2 - 40, H2); ctx.closePath(); ctx.fill();
    // 안쪽 색면 아치
    ctx.fillStyle = col || '#c8342f';
    ctx.beginPath();
    ctx.moveTo(74, H2); ctx.lineTo(74, 275);
    ctx.quadraticCurveTo(W2 / 2, 70, W2 - 74, 275);
    ctx.lineTo(W2 - 74, H2); ctx.closePath(); ctx.fill();
    // 마스코트
    ctx.save();
    ctx.globalAlpha = 0.9;
    mascotSilhouette(ctx, W2 / 2, 400, 118, kind == null ? 0 : kind);
    ctx.restore();
    // 라벨
    ctx.fillStyle = '#fdf6e4';
    ctx.font = '900 62px ' + FONT_DISPLAY;
    ctx.textAlign = 'center';
    ctx.fillText(label || '', W2 / 2, 590);
    ctx.strokeStyle = 'rgba(0,0,0,0.25)'; ctx.lineWidth = 5;
    ctx.strokeRect(6, 6, W2 - 12, H2 - 12);
    blotches(ctx, W2, H2, 9, 'rgba(0,0,0,0.9)', 871, 0.16, 0.2);
    grain(ctx, W2, H2, 12, 873);
    return c;
  };

  /* 벽에 붙은 손글씨 경고 */
  Art.graffiti = function (text, col) {
    const key = 'graf|' + text + '|' + (col || '');
    if (cache[key]) return cache[key];
    const W2 = 512, H2 = 256, c = cv(W2, H2), ctx = c.getContext('2d');
    ctx.clearRect(0, 0, W2, H2);
    ctx.save();
    ctx.translate(W2 / 2, H2 / 2);
    ctx.rotate(-0.06);
    ctx.textAlign = 'center';
    ctx.font = '900 118px ' + FONT_DISPLAY;
    ctx.fillStyle = col || 'rgba(235,225,205,0.9)';
    ctx.fillText(text, 0, 40);
    ctx.restore();
    // 번진 자국
    for (let i = 0; i < 14; i++) {
      ctx.fillStyle = 'rgba(235,225,205,0.18)';
      ctx.beginPath();
      ctx.ellipse(40 + Math.random() * (W2 - 80), 90 + Math.random() * 140, 4 + Math.random() * 14, 2 + Math.random() * 5, 0, 0, 6.2832);
      ctx.fill();
    }
    cache[key] = c;
    return c;
  };

  Art.trainCarLabel = function (i) { return ['GIFT SHOP', 'MAKE-A-FRIEND', 'PLAYTIME', 'SECURITY'][i % 4]; };

  /* 원작 로비의 노란 Playtime Co. 간판 */
  Art.boardSign = function (opts) {
    opts = opts || {};
    const W2 = 1024, H2 = 320, c = cv(W2, H2), ctx = c.getContext('2d');
    // 노란 보드
    const g = ctx.createLinearGradient(0, 0, 0, H2);
    g.addColorStop(0, opts.bg0 || '#f2cf3a');
    g.addColorStop(1, opts.bg1 || '#d9a91f');
    ctx.fillStyle = g;
    U.roundRect(ctx, 4, 4, W2 - 8, H2 - 8, 18); ctx.fill();
    ctx.strokeStyle = 'rgba(80,50,0,0.45)'; ctx.lineWidth = 8;
    U.roundRect(ctx, 4, 4, W2 - 8, H2 - 8, 18); ctx.stroke();
    // "Playtime" — 진남색 둥근 글씨
    ctx.textAlign = 'left';
    ctx.fillStyle = opts.ink || '#101a3a';
    ctx.font = '900 176px ' + FONT_DISPLAY;
    ctx.save();
    ctx.translate(56, 210);
    ctx.rotate(-0.012);
    ctx.fillText('Playtime', 0, 0);
    ctx.restore();
    // "CO." 파란 박스
    const bx = 760, by = 70, bw = 210, bh = 120;
    ctx.fillStyle = '#1f5fc0';
    U.roundRect(ctx, bx, by, bw, bh, 10); ctx.fill();
    ctx.strokeStyle = 'rgba(255,255,255,0.8)'; ctx.lineWidth = 6;
    U.roundRect(ctx, bx + 4, by + 4, bw - 8, bh - 8, 8); ctx.stroke();
    ctx.fillStyle = '#fff';
    ctx.font = '900 96px ' + FONT_DISPLAY;
    ctx.fillText('CO.', bx + 34, by + 96);
    // 나사 · 오염
    ctx.fillStyle = 'rgba(60,40,0,0.35)';
    [[26, 26], [W2 - 26, 26], [26, H2 - 26], [W2 - 26, H2 - 26]].forEach((p) => {
      ctx.beginPath(); ctx.arc(p[0], p[1], 8, 0, 6.2832); ctx.fill();
    });
    blotches(ctx, W2, H2, 10, 'rgba(110,80,20,0.9)', 123, 0.16, 0.2);
    grain(ctx, W2, H2, 12, 127);
    return c;
  };

  /* 원작 오프닝의 편지 — 크레용 글씨 + 양귀비 그림 */
  Art.letterNote = function () {
    const W2 = 720, H2 = 920, c = cv(W2, H2), ctx = c.getContext('2d');
    const r = U.rng(555);
    // 종이
    const g = ctx.createLinearGradient(0, 0, W2, H2);
    g.addColorStop(0, '#efe6cf'); g.addColorStop(1, '#ddd0b2');
    ctx.fillStyle = g; ctx.fillRect(0, 0, W2, H2);
    // 구김
    ctx.strokeStyle = 'rgba(120,100,70,0.14)'; ctx.lineWidth = 2;
    for (let i = 0; i < 26; i++) {
      ctx.beginPath();
      const y = r() * H2;
      ctx.moveTo(0, y); ctx.bezierCurveTo(W2 * 0.3, y + 14, W2 * 0.6, y - 12, W2, y + 4);
      ctx.stroke();
    }
    blotches(ctx, W2, H2, 8, 'rgba(120,90,40,0.9)', 559, 0.10, 0.20);
    // 양귀비 그림 (글자 뒤에 깔리도록 먼저)
    poppyFlower(ctx, 574, 806, 96, ['#d4382f', '#8d0f18'], ['#2a0a0c', '#140506'], 0.2);
    // 크레용 글씨
    ctx.fillStyle = '#3a2a22';
    ctx.font = '900 58px ' + FONT_DISPLAY;
    ctx.textAlign = 'left';
    const lines = ['EVERYONE THINKS', 'THE STAFF', 'DISAPPEARED', '10 YEARS AGO.'];
    lines.forEach((ln, i) => {
      ctx.save();
      ctx.translate(i % 2 ? 68 : 42, 176 + i * 74);
      ctx.rotate((r() - 0.5) * 0.02);
      ctx.fillText(ln, 0, 0);
      ctx.restore();
    });
    ctx.save();
    ctx.translate(44, 530);
    ctx.rotate(-0.02);
    ctx.fillStyle = '#8a1b1b';
    ctx.font = '900 60px ' + FONT_DISPLAY;
    ctx.fillText("WE'RE STILL HERE.", 0, 0);
    ctx.restore();
    ctx.save();
    ctx.translate(58, 688);
    ctx.rotate(0.015);
    ctx.fillStyle = '#b8202a';
    ctx.font = '900 84px ' + FONT_DISPLAY;
    ctx.fillText('FIND THE', 0, 0);
    ctx.translate(24, 96);
    ctx.fillText('FLOWER', 0, 0);
    ctx.restore();
    // 긁힌 자국 · 얼룩
    ctx.strokeStyle = 'rgba(150,30,30,0.30)'; ctx.lineWidth = 4;
    ctx.beginPath(); ctx.moveTo(392, 610); ctx.lineTo(560, 760); ctx.stroke();
    blotches(ctx, 220, 200, 3, 'rgba(110,20,20,0.8)', 561, 0.18, 0.35);
    return c;
  };

  /* 원작 로비의 노란 Playtime Co. 간판 */
  Art.boardSign = function (opts) {
    opts = opts || {};
    const W2 = 1024, H2 = 320, c = cv(W2, H2), ctx = c.getContext('2d');
    // 노란 보드
    const g = ctx.createLinearGradient(0, 0, 0, H2);
    g.addColorStop(0, opts.bg0 || '#f2cf3a');
    g.addColorStop(1, opts.bg1 || '#d9a91f');
    ctx.fillStyle = g;
    U.roundRect(ctx, 4, 4, W2 - 8, H2 - 8, 18); ctx.fill();
    ctx.strokeStyle = 'rgba(80,50,0,0.45)'; ctx.lineWidth = 8;
    U.roundRect(ctx, 4, 4, W2 - 8, H2 - 8, 18); ctx.stroke();
    // "Playtime" — 진남색 둥근 글씨
    ctx.textAlign = 'left';
    ctx.fillStyle = opts.ink || '#101a3a';
    ctx.font = '900 176px ' + FONT_DISPLAY;
    ctx.save();
    ctx.translate(56, 210);
    ctx.rotate(-0.012);
    ctx.fillText('Playtime', 0, 0);
    ctx.restore();
    // "CO." 파란 박스
    const bx = 760, by = 70, bw = 210, bh = 120;
    ctx.fillStyle = '#1f5fc0';
    U.roundRect(ctx, bx, by, bw, bh, 10); ctx.fill();
    ctx.strokeStyle = 'rgba(255,255,255,0.8)'; ctx.lineWidth = 6;
    U.roundRect(ctx, bx + 4, by + 4, bw - 8, bh - 8, 8); ctx.stroke();
    ctx.fillStyle = '#fff';
    ctx.font = '900 96px ' + FONT_DISPLAY;
    ctx.fillText('CO.', bx + 34, by + 96);
    // 나사 · 오염
    ctx.fillStyle = 'rgba(60,40,0,0.35)';
    [[26, 26], [W2 - 26, 26], [26, H2 - 26], [W2 - 26, H2 - 26]].forEach((p) => {
      ctx.beginPath(); ctx.arc(p[0], p[1], 8, 0, 6.2832); ctx.fill();
    });
    blotches(ctx, W2, H2, 10, 'rgba(110,80,20,0.9)', 123, 0.16, 0.2);
    grain(ctx, W2, H2, 12, 127);
    return c;
  };

  /* 원작 오프닝의 편지 — 크레용 글씨 + 양귀비 그림 */

  /* ===================== 캐시 조회 ===================== */
  const makers = {
    'wall.reception': () => toyWall({ cols: ['#7d2a2e', '#8a6a20', '#22406e', '#1e5a3c'], perRow: 3, seed: 3, cream: '#ded1b1', base: '#17294a' }),
    'wall.lobby': () => toyWall({ cols: ['#7d2a2e', '#8a6a20', '#22406e', '#1e5a3c'], perRow: 3, seed: 6, cream: '#d9cbaa', base: '#14243f' }),
    'wall.gift': () => toyWall({ cols: ['#94661c', '#7d2a2e', '#1e6a44', '#8a3560'], perRow: 3, seed: 12, cream: '#e2d4b3', base: '#48161f' }),
    'wall.security': () => floorTiles({ base: '#6f9298', n: 8, grout: 'rgba(20,30,30,0.5)', seed: 14, vary: 10 }),
    'wall.power': () => concreteWall({ base: '#8a7256', seed: 17 }),
    'wall.storage': () => concreteWall({ base: '#78807a', seed: 19 }),
    'wall.corridor': () => concreteWall({ base: '#6a7376', seed: 22 }),
    'wall.convey': () => metalPlate({ base: '#868d92', seed: 25 }),
    'wall.maf': () => toyWall({ cols: ['#1e6a44', '#8a6a20', '#22406e', '#7d2a2e'], perRow: 3, seed: 27, cream: '#dccfab', base: '#173a2c' }),
    'wall.vent': () => ventMetal({ base: '#6e767c', seed: 29 }),
    'wall.poppy': () => woodFloor({ base: '#7a5230', seed: 33 }),
    'wall.poppyroom': () => wallpaper({ base: '#e2c3c3', stripe: '#d3aeae', motif: 'rgba(150,70,80,0.35)', seed: 35, skirting: 'rgba(90,40,44,0.55)' }),

    'floor.reception': () => floorTiles({ base: '#c9bfa6', n: 4, grout: 'rgba(60,50,40,0.45)', seed: 2, vary: 12 }),
    'floor.lobby': () => checkeredFloor({ base: '#d8cdb0', alt: '#2c6177', n: 4, seed: 6 }),
    'floor.gift': () => carpet({ base: '#8a2530', seed: 9 }),
    'floor.security': () => floorTiles({ base: '#688a8e', n: 8, grout: 'rgba(14,20,22,0.6)', seed: 11, vary: 8 }),
    'floor.power': () => floorPlate({ base: '#5e5a50', seed: 15 }),
    'floor.storage': () => floorPlate({ base: '#60665f', seed: 18 }),
    'floor.corridor': () => floorTiles({ base: '#7c7e78', n: 4, grout: 'rgba(20,20,20,0.45)', seed: 20 }),
    'floor.convey': () => floorPlate({ base: '#6c7176', seed: 23 }),
    'floor.maf': () => checkeredFloor({ base: '#e8e2c8', alt: '#5f9a72', n: 4, seed: 26 }),
    'floor.vent': () => ventMetal({ base: '#626a70', seed: 28 }),
    'floor.catwalk': () => floorPlate({ base: '#565b60', seed: 30 }),
    'floor.poppy': () => floorPlate({ base: '#4f5459', seed: 32 }),
    'floor.poppyroom': () => woodFloor({ base: '#7a5636', seed: 34 }),

    'wall.generic': () => concreteWall({ base: '#6e7672', seed: 41 }),
    'wall.brick': () => brickWall({ seed: 81 }),
    'prop.brick': () => brickWall({ seed: 83 }),
    'floor.exterior': () => concreteWall({ base: '#23282a', seed: 87 }),
    'floor.generic': () => floorTiles({ base: '#8a8e88', n: 4, seed: 42 }),

    'prop.crate': () => woodFloor({ base: '#a87c48', seed: 45 }),
    'prop.metal': () => metalPlate({ base: '#8f969a', seed: 46 }),
    'prop.rust': () => metalPlate({ base: '#88745c', seed: 47 }),
    'prop.wood': () => woodFloor({ base: '#96683f', seed: 48 }),
    'prop.desk': () => woodFloor({ base: '#85603c', seed: 49 }),
    'prop.steel': () => metalPlate({ base: '#767c81', seed: 53 }),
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
      // 밝은 코발트 블루 플러시 털 — 부드러운 큰 결 (먼 거리에서도 노이즈로 보이지 않게)
      ctx.fillStyle = '#1f66da'; ctx.fillRect(0, 0, S, S);
      const r = U.rng(57);
      for (let i = 0; i < 26; i++) {
        const x = r() * S, y = r() * S, rad = 32 + r() * 58;
        const g = ctx.createRadialGradient(x, y, 2, x, y, rad);
        const bright = r() > 0.45;
        g.addColorStop(0, bright ? 'rgba(96,164,255,0.22)' : 'rgba(6,30,96,0.20)');
        g.addColorStop(1, 'rgba(0,0,0,0)');
        ctx.fillStyle = g; ctx.fillRect(0, 0, S, S);
      }
      // 빗질한 긴 털 결
      for (let i = 0; i < 3400; i++) {
        const x = r() * S, y = r() * S, l = 12 + r() * 28, a = Math.PI / 2 + (r() - 0.5) * 0.45;
        ctx.strokeStyle = 'rgba(' + (r() > 0.55 ? '112,178,255' : '8,36,112') + ',' + (0.05 + r() * 0.15) + ')';
        ctx.lineWidth = 0.8 + r() * 1.6;
        ctx.beginPath(); ctx.moveTo(x, y); ctx.lineTo(x + Math.cos(a) * l * 0.32, y + Math.sin(a) * l); ctx.stroke();
      }
      // 포근한 하이라이트 가닥
      for (let i = 0; i < 240; i++) {
        const x = r() * S, y = r() * S;
        ctx.strokeStyle = 'rgba(170,214,255,' + (0.08 + r() * 0.16) + ')';
        ctx.lineWidth = 1 + r() * 1.2;
        ctx.beginPath(); ctx.moveTo(x, y); ctx.lineTo(x + (r() - 0.5) * 4, y - 9 - r() * 14); ctx.stroke();
      }
      return c;
    },
    'prop.furDark': () => {
      const S = 256, c = cv(S), ctx = c.getContext('2d');
      ctx.fillStyle = '#154bb4'; ctx.fillRect(0, 0, S, S);
      const r = U.rng(67);
      for (let i = 0; i < 2200; i++) {
        const x = r() * S, y = r() * S, l = 10 + r() * 22, a = Math.PI / 2 + (r() - 0.5) * 0.45;
        ctx.strokeStyle = 'rgba(' + (r() > 0.5 ? '76,144,238' : '4,22,66') + ',' + (0.06 + r() * 0.16) + ')';
        ctx.lineWidth = 1 + r() * 1.6;
        ctx.beginPath(); ctx.moveTo(x, y); ctx.lineTo(x + Math.cos(a) * l * 0.32, y + Math.sin(a) * l); ctx.stroke();
      }
      return c;
    },
    'prop.carpet': () => {
      const S = 512, c = cv(S), ctx = c.getContext('2d');
      ctx.fillStyle = '#6e1218'; ctx.fillRect(0, 0, S, S);
      const r = U.rng(91);
      // 벨벳 결
      for (let i = 0; i < 26000; i++) {
        ctx.fillStyle = 'rgba(' + (r() > 0.5 ? '255,170,150' : '20,0,0') + ',' + (r() * 0.06) + ')';
        ctx.fillRect(r() * S, r() * S, 1, 1 + r() * 2);
      }
      // 풍성한 붉은 결 (카펫 파일)
      for (let i = 0; i < 3600; i++) {
        const x = r() * S, y = r() * S;
        ctx.strokeStyle = 'rgba(' + (r() > 0.5 ? '196,52,48' : '42,4,8') + ',' + (0.08 + r() * 0.14) + ')';
        ctx.lineWidth = 1 + r() * 1.4;
        ctx.beginPath(); ctx.moveTo(x, y); ctx.lineTo(x + (r() - 0.5) * 3, y - 4 - r() * 8); ctx.stroke();
      }
      // 중앙 다이아몬드 메달리온
      ctx.save();
      ctx.translate(S / 2, S / 2);
      ctx.strokeStyle = 'rgba(216,176,100,0.9)'; ctx.lineWidth = 5;
      ctx.beginPath(); ctx.moveTo(0, -172); ctx.lineTo(152, 0); ctx.lineTo(0, 172); ctx.lineTo(-152, 0); ctx.closePath(); ctx.stroke();
      ctx.strokeStyle = 'rgba(216,176,100,0.6)'; ctx.lineWidth = 2.5;
      ctx.beginPath(); ctx.moveTo(0, -130); ctx.lineTo(114, 0); ctx.lineTo(0, 130); ctx.lineTo(-114, 0); ctx.closePath(); ctx.stroke();
      ctx.fillStyle = 'rgba(216,176,100,0.55)';
      star(ctx, 0, 0, 48, 8, 0); ctx.fill();
      ctx.fillStyle = 'rgba(120,18,24,0.95)'; ctx.beginPath(); ctx.arc(0, 0, 15, 0, 6.2832); ctx.fill();
      ctx.restore();
      // 모서리 원형 장식
      ctx.strokeStyle = 'rgba(216,176,100,0.5)'; ctx.lineWidth = 3;
      [[0, 0], [S, 0], [0, S], [S, S]].forEach((p) => {
        ctx.beginPath(); ctx.arc(p[0], p[1], 88, 0, 6.2832); ctx.stroke();
        ctx.beginPath(); ctx.arc(p[0], p[1], 58, 0, 6.2832); ctx.stroke();
      });
      // 마모 · 먼지 얼룩
      blotches(ctx, S, S, 14, 'rgba(0,0,0,0.9)', 93, 0.17, 0.32);
      blotches(ctx, S, S, 8, 'rgba(120,70,40,0.9)', 97, 0.1, 0.24);
      grain(ctx, S, S, 16, 95);
      return c;
    },
    'prop.velcro': () => {
      const S = 128, c = cv(S), ctx = c.getContext('2d');
      ctx.fillStyle = '#f5d75a'; ctx.fillRect(0, 0, S, S);
      const r = U.rng(71);
      for (let i = 0; i < 2600; i++) {
        ctx.fillStyle = 'rgba(' + (r() > 0.5 ? '255,255,220' : '150,110,10') + ',' + (0.15 + r() * 0.4) + ')';
        ctx.beginPath(); ctx.arc(r() * S, r() * S, 0.6 + r() * 1.1, 0, 6.2832); ctx.fill();
      }
      return c;
    },
    'prop.stone': () => concreteWall({ base: '#d3cfc6', seed: 59 }),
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

  /* ================= PBR 보조 맵 (노멀 · 러프니스) — 알베도 캔버스에서 절차적으로 유도 ================= */
  const pbrCache = Object.create(null);
  function pbrSource(key) {
    const c = Art.get(key);
    return c;
  }
  // 알베도 밝기(요철) + 시드 노이즈로 노멀 맵 생성
  Art.getNormal = function (key, strength) {
    const id = 'N|' + key + '|' + (strength || 2.4);
    if (pbrCache[id]) return pbrCache[id];
    const src = pbrSource(key);
    const S = 256, c = cv(S), ctx = c.getContext('2d');
    ctx.drawImage(src, 0, 0, S, S);
    const img = ctx.getImageData(0, 0, S, S), d = img.data;
    const h = new Float32Array(S * S);
    const rng = U.rng((U.hash ? U.hash(key) : 7) + 3);
    for (let i = 0; i < S * S; i++) {
      const lum = (d[i * 4] * 0.3 + d[i * 4 + 1] * 0.59 + d[i * 4 + 2] * 0.11) / 255;
      h[i] = lum * 0.72 + rng() * 0.28;
    }
    const out = ctx.createImageData(S, S), o = out.data;
    const st = strength || 2.4;
    for (let y = 0; y < S; y++) for (let x = 0; x < S; x++) {
      const xl = (x - 1 + S) % S, xr = (x + 1) % S, yu = (y - 1 + S) % S, yd = (y + 1) % S;
      const dx = (h[y * S + xr] - h[y * S + xl]) * st;
      const dy = (h[yd * S + x] - h[yu * S + x]) * st;
      let nx = -dx, ny = dy, nz = 1;
      const len = Math.hypot(nx, ny, nz) || 1;
      const i = (y * S + x) * 4;
      o[i] = (nx / len * 0.5 + 0.5) * 255;
      o[i + 1] = (ny / len * 0.5 + 0.5) * 255;
      o[i + 2] = (nz / len * 0.5 + 0.5) * 255;
      o[i + 3] = 255;
    }
    ctx.putImageData(out, 0, 0);
    pbrCache[id] = c;
    return c;
  };
  // 러프니스 맵: 밝을수록 거칠고 어두울수록 번들거림 (물기·기름때 얼룩)
  Art.getRough = function (key) {
    const id = 'R|' + key;
    if (pbrCache[id]) return pbrCache[id];
    const src = pbrSource(key);
    const S = 256, c = cv(S), ctx = c.getContext('2d');
    ctx.drawImage(src, 0, 0, S, S);
    const img = ctx.getImageData(0, 0, S, S), d = img.data;
    const rng = U.rng((U.hash ? U.hash(key) : 11) + 19);
    for (let i = 0; i < S * S; i++) {
      const lum = (d[i * 4] * 0.3 + d[i * 4 + 1] * 0.59 + d[i * 4 + 2] * 0.11) / 255;
      // 밝은 곳은 살짝 거칠고, 어두운 얼룩은 번들거리게(낮은 값)
      let v = 150 + (lum - 0.5) * 70 + (rng() - 0.5) * 70;
      v = Math.max(35, Math.min(250, v));
      d[i * 4] = v; d[i * 4 + 1] = v; d[i * 4 + 2] = v; d[i * 4 + 3] = 255;
    }
    ctx.putImageData(img, 0, 0);
    pbrCache[id] = c;
    return c;
  };

  /* THREE 텍스처 */
  Art.tex = function (key, rx, ry, opts) {
    opts = opts || {};
    rx = rx == null ? 1 : rx; ry = ry == null ? 1 : ry;
    const kind = opts.kind || 'map';
    const id = key + '|' + rx + '|' + ry + '|' + (opts.srgb === false ? 0 : 1) + '|' + kind;
    if (texCache[id]) return texCache[id];
    if (!window.THREE) return null;
    const canvas = kind === 'normal' ? Art.getNormal(key, opts.strength) : kind === 'rough' ? Art.getRough(key) : Art.get(key);
    const t = new THREE.CanvasTexture(canvas);
    t.wrapS = t.wrapT = THREE.RepeatWrapping;
    t.repeat.set(rx, ry);
    t.anisotropy = kind === 'map' ? 4 : 1;
    if (kind === 'map' && opts.srgb !== false && THREE.sRGBEncoding) t.encoding = THREE.sRGBEncoding;
    t.needsUpdate = true;
    texCache[id] = t;
    return t;
  };
  // PBR 텍스처 세트를 한 번에: { map, normalMap, roughnessMap }
  Art.pbr = function (key, rx, ry) {
    return {
      map: Art.tex(key, rx, ry),
      normalMap: Art.tex(key, rx, ry, { kind: 'normal' }),
      roughnessMap: Art.tex(key, rx, ry, { kind: 'rough' }),
    };
  };

  /* 재질 → 벽/바닥 키 */
  Art.wallKey = function (mat) { return 'wall.' + mat; };
  Art.floorKey = function (mat) { return 'floor.' + mat; };

  Art.clearCache = function () { for (const k in texCache) delete texCache[k]; };
})();
