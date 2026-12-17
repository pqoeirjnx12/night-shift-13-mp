/* 바이스 6 : 레오니다 — 절차적 고해상도 텍스처 아틀라스
   아스팔트·보도블록·모래·잔디·콘크리트·판자·스터코·유리 커튼월·골판지·벽돌·옥상 등
   캔버스로 생성해 WebGL 아틀라스 1장으로 묶는다. 타일은 이음매 없이 반복된다. */
(function () {
  const VC6 = (window.VC6 = window.VC6 || {});
  const T = (VC6.TexAtlas = VC6.TexAtlas || {});

  const SIZE = 2048, TILE = 256, COLS = 8;

  // ---- 타일 인덱스 ----
  const ID = (T.ID = {
    ASPHALT: 0,
    SIDEWALK: 1,
    SAND: 2,
    GRASS: 3,
    CONCRETE: 4,
    WOOD: 5,
    STUCCO: 6,
    STUCCO_PINK: 7,
    STUCCO_MINT: 8,
    GLASS_A: 9,
    GLASS_B: 10,
    PANEL: 11,
    METAL: 12,
    BRICK: 13,
    ROOF: 14,
    TILE: 15,
    PLASTER: 16,
    ASPHALT_LOT: 17,
    SAND_WET: 18,
    HEDGE: 19,
    STONE: 20,
    SHADOW: 21
  });

  // ---- 작은 난수 ----
  function mulberry(seed) {
    let a = seed >>> 0;
    return function () {
      a = (a + 0x6d2b79f5) | 0;
      let t = Math.imul(a ^ (a >>> 15), 1 | a);
      t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
      return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
    };
  }

  // 픽셀 단위 노이즈 (타일 내부, 이음매 없이: 좌표를 타일 크기로 wrap)
  function grain(ctx, tx, ty, amt, opts) {
    opts = opts || {};
    const w = TILE, h = TILE;
    const img = ctx.getImageData(tx, ty, w, h);
    const d = img.data;
    const rnd = mulberry(opts.seed || (tx * 131 + ty * 977 + 13));
    const tint = opts.tint || [1, 1, 1];
    const mono = opts.mono !== false;
    const wrapAmt = opts.wrap === true;
    // 저주파 흐림용 그리드 (부드러운 얼룩)
    let grid = null;
    if (opts.blotch) {
      const N = 8;
      grid = new Float32Array((N + 1) * (N + 1));
      for (let i = 0; i < grid.length; i++) grid[i] = rnd() * 2 - 1;
    }
    const sample = (x, y) => {
      const N = 8;
      const fx = (x / w) * N, fy = (y / h) * N;
      const x0 = Math.floor(fx) % N, y0 = Math.floor(fy) % N;
      const x1 = (x0 + 1) % N, y1 = (y0 + 1) % N;
      const tx2 = fx - Math.floor(fx), ty2 = fy - Math.floor(fy);
      const sx2 = tx2 * tx2 * (3 - 2 * tx2), sy2 = ty2 * ty2 * (3 - 2 * ty2);
      const a = grid[y0 * (N + 1) + x0], b = grid[y0 * (N + 1) + x1];
      const c = grid[y1 * (N + 1) + x0], e = grid[y1 * (N + 1) + x1];
      return (a + (b - a) * sx2) * (1 - sy2) + (c + (e - c) * sx2) * sy2;
    };
    for (let y = 0; y < h; y++) {
      for (let x = 0; x < w; x++) {
        const i = (y * w + x) * 4;
        let n = (rnd() * 2 - 1) * (mono ? 1 : 1);
        if (grid) n += sample(x, y) * (opts.blotch || 1);
        const v = n * amt;
        d[i] = Math.max(0, Math.min(255, d[i] + v * tint[0]));
        d[i + 1] = Math.max(0, Math.min(255, d[i + 1] + v * tint[1]));
        d[i + 2] = Math.max(0, Math.min(255, d[i + 2] + v * tint[2]));
      }
    }
    ctx.putImageData(img, tx, ty);
  }

  function tileOrigin(i) {
    return { x: (i % COLS) * TILE, y: Math.floor(i / COLS) * TILE };
  }

  // --- 이음매 없는 선 그리기: 타일 경계를 넘으면 반대편에도 그린다
  function seg(ctx, tx, ty, x0, y0, x1, y1, style, lw) {
    ctx.save();
    ctx.beginPath();
    ctx.rect(tx, ty, TILE, TILE);
    ctx.clip();
    ctx.strokeStyle = style;
    ctx.lineWidth = lw || 1;
    ctx.lineCap = 'round';
    const draw = (ox, oy) => {
      ctx.beginPath();
      ctx.moveTo(tx + x0 + ox, ty + y0 + oy);
      ctx.lineTo(tx + x1 + ox, ty + y1 + oy);
      ctx.stroke();
    };
    draw(0, 0);
    if (x0 < 0 || x1 < 0 || x0 > TILE || x1 > TILE) { draw(TILE, 0); draw(-TILE, 0); }
    if (y0 < 0 || y1 < 0 || y0 > TILE || y1 > TILE) { draw(0, TILE); draw(0, -TILE); }
    ctx.restore();
  }

  // ================= 타일 페인터 =================
  function paintAsphalt(ctx, tx, ty, light) {
    const base = light ? '#545560' : '#494a54';
    ctx.fillStyle = base;
    ctx.fillRect(tx, ty, TILE, TILE);
    // 큰 얼룩(기름때/보수 자국)
    const rnd = mulberry(light ? 7717 : 991);
    for (let k = 0; k < 9; k++) {
      const cx = tx + rnd() * TILE, cy = ty + rnd() * TILE, r = 20 + rnd() * 62;
      const g = ctx.createRadialGradient(cx, cy, 0, cx, cy, r);
      const dark = rnd() < 0.55;
      g.addColorStop(0, dark ? 'rgba(28,28,34,0.30)' : 'rgba(126,128,138,0.20)');
      g.addColorStop(1, 'rgba(0,0,0,0)');
      ctx.fillStyle = g;
      ctx.beginPath(); ctx.arc(cx, cy, r, 0, Math.PI * 2); ctx.fill();
    }
    // 균열
    ctx.globalAlpha = 0.5;
    for (let k = 0; k < 4; k++) {
      let x = rnd() * TILE, y = rnd() * TILE;
      let ang = rnd() * Math.PI * 2;
      for (let s = 0; s < 9; s++) {
        const nx = x + Math.cos(ang) * (6 + rnd() * 16), ny = y + Math.sin(ang) * (6 + rnd() * 16);
        seg(ctx, tx, ty, x, y, nx, ny, 'rgba(24,24,28,0.75)', 1.1);
        x = nx; y = ny; ang += (rnd() - 0.5) * 1.1;
      }
    }
    ctx.globalAlpha = 1;
    // 아스팔트 골재 알갱이
    grain(ctx, tx, ty, light ? 15 : 17, { seed: 4242 + (light ? 7 : 0), blotch: 6 });
  }

  function paintSidewalk(ctx, tx, ty) {
    ctx.fillStyle = '#b9b6ae';
    ctx.fillRect(tx, ty, TILE, TILE);
    const rnd = mulberry(313);
    const P = 64; // 보도블록 한 장
    for (let row = 0; row < TILE / P; row++) {
      const off = (row % 2) * (P / 2);
      for (let col = -1; col < TILE / P + 1; col++) {
        const x = col * P + off, y = row * P;
        const tone = 168 + Math.floor(rnd() * 42);
        ctx.fillStyle = 'rgb(' + tone + ',' + (tone - 3) + ',' + (tone - 10) + ')';
        ctx.fillRect(tx + x + 1.5, ty + y + 1.5, P - 3, P - 3);
        // 블록 표면 미세 결
        ctx.globalAlpha = 0.10;
        ctx.strokeStyle = '#5c5a54';
        for (let k = 0; k < 4; k++) {
          const yy = y + 6 + rnd() * (P - 12);
          ctx.beginPath(); ctx.moveTo(tx + x + 4, ty + yy); ctx.lineTo(tx + x + P - 4, ty + yy + (rnd() - 0.5) * 3); ctx.stroke();
        }
        ctx.globalAlpha = 1;
      }
    }
    // 줄눈 그림자
    ctx.strokeStyle = 'rgba(80,78,72,0.55)';
    ctx.lineWidth = 2.4;
    for (let row = 0; row <= TILE / P; row++) {
      ctx.beginPath(); ctx.moveTo(tx, ty + row * P); ctx.lineTo(tx + TILE, ty + row * P); ctx.stroke();
    }
    grain(ctx, tx, ty, 9, { seed: 515, blotch: 7 });
  }

  function paintSand(ctx, tx, ty, wet) {
    ctx.fillStyle = wet ? '#b39a72' : '#d9c49b';
    ctx.fillRect(tx, ty, TILE, TILE);
    const rnd = mulberry(wet ? 4141 : 199);
    // 물결 자국
    for (let k = 0; k < (wet ? 14 : 22); k++) {
      const y0 = rnd() * TILE;
      ctx.strokeStyle = wet ? 'rgba(120,102,74,0.30)' : 'rgba(178,158,120,0.38)';
      ctx.lineWidth = 1.2 + rnd() * 1.8;
      ctx.beginPath();
      for (let x = 0; x <= TILE; x += 8) {
        const y = y0 + Math.sin((x / TILE) * Math.PI * 2 * (1 + Math.floor(rnd() * 2)) + k) * 4.5;
        if (x === 0) ctx.moveTo(tx + x, ty + y); else ctx.lineTo(tx + x, ty + y);
      }
      ctx.stroke();
    }
    // 자갈/조개 파편
    for (let k = 0; k < 120; k++) {
      const x = rnd() * TILE, y = rnd() * TILE, r = 0.6 + rnd() * 1.7;
      const b = 200 + rnd() * 55;
      ctx.fillStyle = 'rgba(' + ((b | 0)) + ',' + ((b - 8) | 0) + ',' + ((b - 26) | 0) + ',' + (wet ? 0.35 : 0.55) + ')';
      ctx.beginPath(); ctx.arc(tx + x, ty + y, r, 0, Math.PI * 2); ctx.fill();
    }
    grain(ctx, tx, ty, wet ? 12 : 15, { seed: wet ? 888 : 777, blotch: 9 });
  }

  function paintGrass(ctx, tx, ty) {
    ctx.fillStyle = '#4a7038';
    ctx.fillRect(tx, ty, TILE, TILE);
    const rnd = mulberry(6161);
    for (let k = 0; k < 1400; k++) {
      const x = rnd() * TILE, y = rnd() * TILE;
      const g = 70 + rnd() * 70;
      ctx.strokeStyle = 'rgba(' + ((40 + rnd() * 30) | 0) + ',' + (g | 0) + ',' + ((30 + rnd() * 30) | 0) + ',0.55)';
      ctx.lineWidth = 0.8 + rnd() * 0.9;
      ctx.beginPath(); ctx.moveTo(tx + x, ty + y); ctx.lineTo(tx + x + (rnd() - 0.5) * 4, ty + y - 2 - rnd() * 5); ctx.stroke();
    }
    // 잔디 얼룩(깎은 자국)
    for (let k = 0; k < 6; k++) {
      const cx = rnd() * TILE, cy = rnd() * TILE, r = 30 + rnd() * 60;
      const gr = ctx.createRadialGradient(tx + cx, ty + cy, 0, tx + cx, ty + cy, r);
      gr.addColorStop(0, 'rgba(120,168,86,0.22)');
      gr.addColorStop(1, 'rgba(0,0,0,0)');
      ctx.fillStyle = gr; ctx.beginPath(); ctx.arc(tx + cx, ty + cy, r, 0, Math.PI * 2); ctx.fill();
    }
    grain(ctx, tx, ty, 12, { seed: 212, blotch: 10 });
  }

  function paintConcrete(ctx, tx, ty, stone) {
    ctx.fillStyle = stone ? '#9a978f' : '#93939a';
    ctx.fillRect(tx, ty, TILE, TILE);
    const rnd = mulberry(stone ? 2020 : 1234);
    // 판 이음매
    ctx.strokeStyle = 'rgba(84,84,90,0.55)';
    ctx.lineWidth = 2;
    for (const p of [0, 128]) {
      ctx.beginPath(); ctx.moveTo(tx + p, ty); ctx.lineTo(tx + p, ty + TILE); ctx.stroke();
      ctx.beginPath(); ctx.moveTo(tx, ty + p); ctx.lineTo(tx + TILE, ty + p); ctx.stroke();
    }
    // 오염 얼룩
    for (let k = 0; k < 10; k++) {
      const cx = rnd() * TILE, cy = rnd() * TILE, r = 12 + rnd() * 46;
      const g = ctx.createRadialGradient(tx + cx, ty + cy, 0, tx + cx, ty + cy, r);
      g.addColorStop(0, rnd() < 0.6 ? 'rgba(70,70,74,0.22)' : 'rgba(200,200,204,0.18)');
      g.addColorStop(1, 'rgba(0,0,0,0)');
      ctx.fillStyle = g; ctx.beginPath(); ctx.arc(tx + cx, ty + cy, r, 0, Math.PI * 2); ctx.fill();
    }
    grain(ctx, tx, ty, stone ? 16 : 11, { seed: 2929, blotch: 8 });
  }

  function paintWood(ctx, tx, ty) {
    ctx.fillStyle = '#8a6236';
    ctx.fillRect(tx, ty, TILE, TILE);
    const rnd = mulberry(4747);
    const P = 32;
    for (let row = 0; row < TILE / P; row++) {
      const y = row * P;
      const tone = 118 + Math.floor(rnd() * 34);
      ctx.fillStyle = 'rgb(' + tone + ',' + ((tone * 0.68) | 0) + ',' + ((tone * 0.4) | 0) + ')';
      ctx.fillRect(tx, ty + y + 1, TILE, P - 2);
      // 나뭇결
      ctx.globalAlpha = 0.20;
      for (let k = 0; k < 8; k++) {
        const yy = y + 3 + rnd() * (P - 6);
        seg(ctx, tx, ty, 0, yy, TILE, yy + (rnd() - 0.5) * 1.6, 'rgba(60,38,18,0.9)', 0.9);
      }
      ctx.globalAlpha = 1;
      // 판 사이 그림자
      ctx.fillStyle = 'rgba(40,24,10,0.55)';
      ctx.fillRect(tx, ty + y, TILE, 1.6);
    }
    // 못
    for (let k = 0; k < 26; k++) {
      const x = rnd() * TILE, y = Math.floor(rnd() * (TILE / P)) * P + P / 2;
      ctx.fillStyle = 'rgba(40,40,44,0.7)';
      ctx.beginPath(); ctx.arc(tx + x, ty + y, 1.5, 0, Math.PI * 2); ctx.fill();
    }
    grain(ctx, tx, ty, 9, { seed: 3434, blotch: 5 });
  }

  function paintStucco(ctx, tx, ty, col) {
    ctx.fillStyle = col;
    ctx.fillRect(tx, ty, TILE, TILE);
    const rnd = mulberry(5858);
    // 스터코 입자
    for (let k = 0; k < 2600; k++) {
      const x = rnd() * TILE, y = rnd() * TILE;
      ctx.fillStyle = rnd() < 0.5 ? 'rgba(255,255,255,0.16)' : 'rgba(90,80,80,0.13)';
      ctx.fillRect(tx + x, ty + y, 1.4, 1.4);
    }
    // 흐르는 자국
    for (let k = 0; k < 7; k++) {
      const x = rnd() * TILE;
      const g = ctx.createLinearGradient(tx + x, ty, tx + x, ty + TILE);
      g.addColorStop(0, 'rgba(120,110,110,0.0)');
      g.addColorStop(0.4, 'rgba(120,110,110,0.10)');
      g.addColorStop(1, 'rgba(120,110,110,0.0)');
      ctx.fillStyle = g;
      ctx.fillRect(tx + x, ty, 5 + rnd() * 9, TILE);
    }
    grain(ctx, tx, ty, 7, { seed: 1234, blotch: 5 });
    return ctx;
  }

  function paintGlass(ctx, tx, ty, teal) {
    // 커튼월: 아래에서 위로 밝아지는 반사 + 창틀 격자
    const g = ctx.createLinearGradient(tx, ty + TILE, tx, ty);
    if (teal) {
      g.addColorStop(0, '#2a4d52'); g.addColorStop(0.55, '#3d7079'); g.addColorStop(1, '#5b96a2');
    } else {
      g.addColorStop(0, '#243146'); g.addColorStop(0.55, '#3b5170'); g.addColorStop(1, '#6a83a8');
    }
    ctx.fillStyle = g;
    ctx.fillRect(tx, ty, TILE, TILE);
    // 반사 띠
    const rnd = mulberry(teal ? 3366 : 2244);
    for (let k = 0; k < 5; k++) {
      const x = rnd() * TILE, w = 20 + rnd() * 48;
      const gg = ctx.createLinearGradient(tx + x, ty, tx + x + w, ty + TILE);
      gg.addColorStop(0, 'rgba(255,240,235,0.0)');
      gg.addColorStop(0.5, 'rgba(255,238,230,' + (0.06 + rnd() * 0.10).toFixed(3) + ')');
      gg.addColorStop(1, 'rgba(255,240,235,0.0)');
      ctx.fillStyle = gg;
      ctx.fillRect(tx + x, ty, w, TILE);
    }
    // 창틀 (가로 32, 세로 64)
    ctx.fillStyle = 'rgba(24,28,38,0.85)';
    for (let y = 0; y <= TILE; y += 64) ctx.fillRect(tx, ty + y - 1, TILE, 2.4);
    for (let x = 0; x <= TILE; x += 64) ctx.fillRect(tx + x - 1, ty, 2.2, TILE);
    // 창틀 하이라이트
    ctx.fillStyle = 'rgba(190,210,235,0.18)';
    for (let y = 0; y <= TILE; y += 64) ctx.fillRect(tx, ty + y + 1.4, TILE, 0.9);
    grain(ctx, tx, ty, 4, { seed: 66, blotch: 4 });
  }

  function paintPanel(ctx, tx, ty) {
    ctx.fillStyle = '#9aa0a8';
    ctx.fillRect(tx, ty, TILE, TILE);
    const rnd = mulberry(7474);
    for (let y = 0; y < TILE; y += 128) {
      for (let x = 0; x < TILE; x += 128) {
        const t = 148 + Math.floor(rnd() * 26);
        ctx.fillStyle = 'rgba(' + t + ',' + t + ',' + (t + 4) + ',0.85)';
        ctx.fillRect(tx + x + 2, ty + y + 2, 124, 124);
        ctx.strokeStyle = 'rgba(60,62,68,0.5)';
        ctx.lineWidth = 1.6;
        ctx.strokeRect(tx + x + 2, ty + y + 2, 124, 124);
        // 볼트
        ctx.fillStyle = 'rgba(70,72,78,0.5)';
        for (const [bx, by] of [[10, 10], [118, 10], [10, 118], [118, 118]]) {
          ctx.beginPath(); ctx.arc(tx + x + bx, ty + y + by, 1.8, 0, Math.PI * 2); ctx.fill();
        }
      }
    }
    grain(ctx, tx, ty, 8, { seed: 789, blotch: 6 });
  }

  function paintMetal(ctx, tx, ty) {
    ctx.fillStyle = '#8d939b';
    ctx.fillRect(tx, ty, TILE, TILE);
    for (let x = 0; x < TILE; x += 16) {
      const g = ctx.createLinearGradient(tx + x, ty, tx + x + 16, ty);
      g.addColorStop(0, 'rgba(60,64,70,0.55)');
      g.addColorStop(0.45, 'rgba(190,196,204,0.30)');
      g.addColorStop(0.7, 'rgba(120,126,134,0.15)');
      g.addColorStop(1, 'rgba(50,54,60,0.55)');
      ctx.fillStyle = g;
      ctx.fillRect(tx + x, ty, 16, TILE);
    }
    const rnd = mulberry(8181);
    // 녹/오염
    for (let k = 0; k < 16; k++) {
      const x = rnd() * TILE, y = rnd() * TILE, r = 4 + rnd() * 18;
      const g = ctx.createRadialGradient(tx + x, ty + y, 0, tx + x, ty + y, r);
      g.addColorStop(0, 'rgba(120,86,50,0.30)');
      g.addColorStop(1, 'rgba(0,0,0,0)');
      ctx.fillStyle = g; ctx.beginPath(); ctx.arc(tx + x, ty + y, r, 0, Math.PI * 2); ctx.fill();
    }
    grain(ctx, tx, ty, 10, { seed: 919, blotch: 6 });
  }

  function paintBrick(ctx, tx, ty) {
    ctx.fillStyle = '#8d8378';
    ctx.fillRect(tx, ty, TILE, TILE);
    const rnd = mulberry(1357);
    const RH = 24, BW = 56;
    for (let row = 0; row < TILE / RH; row++) {
      const off = (row % 2) * (BW / 2);
      for (let col = -1; col < TILE / BW + 1; col++) {
        const x = col * BW + off, y = row * RH;
        const r = 128 + Math.floor(rnd() * 46), g2 = 62 + Math.floor(rnd() * 26), b = 52 + Math.floor(rnd() * 22);
        ctx.fillStyle = 'rgb(' + r + ',' + g2 + ',' + b + ')';
        ctx.fillRect(tx + x + 2, ty + y + 2, BW - 4, RH - 4);
        ctx.fillStyle = 'rgba(255,235,220,0.07)';
        ctx.fillRect(tx + x + 2, ty + y + 2, BW - 4, 2);
      }
    }
    grain(ctx, tx, ty, 12, { seed: 4321, blotch: 8 });
  }

  function paintRoof(ctx, tx, ty) {
    ctx.fillStyle = '#4c4c52';
    ctx.fillRect(tx, ty, TILE, TILE);
    const rnd = mulberry(2468);
    // 타르 자갈
    for (let k = 0; k < 2600; k++) {
      const x = rnd() * TILE, y = rnd() * TILE, r = 0.7 + rnd() * 1.5;
      const v = 60 + rnd() * 70;
      ctx.fillStyle = 'rgba(' + ((v) | 0) + ',' + ((v) | 0) + ',' + ((v + 4) | 0) + ',0.65)';
      ctx.beginPath(); ctx.arc(tx + x, ty + y, r, 0, Math.PI * 2); ctx.fill();
    }
    // 이음매
    ctx.strokeStyle = 'rgba(30,30,34,0.55)';
    ctx.lineWidth = 3;
    for (const p of [0, 128]) { ctx.beginPath(); ctx.moveTo(tx + p, ty); ctx.lineTo(tx + p, ty + TILE); ctx.stroke(); }
    grain(ctx, tx, ty, 14, { seed: 555, blotch: 10 });
  }

  function paintTile(ctx, tx, ty) {
    ctx.fillStyle = '#c9c6bd';
    ctx.fillRect(tx, ty, TILE, TILE);
    const P = 32;
    ctx.strokeStyle = 'rgba(150,148,140,0.8)';
    ctx.lineWidth = 1.6;
    for (let y = 0; y <= TILE; y += P) { ctx.beginPath(); ctx.moveTo(tx, ty + y); ctx.lineTo(tx + TILE, ty + y); ctx.stroke(); }
    for (let x = 0; x <= TILE; x += P) { ctx.beginPath(); ctx.moveTo(tx + x, ty); ctx.lineTo(tx + x, ty + TILE); ctx.stroke(); }
    const rnd = mulberry(963);
    for (let k = 0; k < 10; k++) {
      const cx = rnd() * TILE, cy = rnd() * TILE, r = 10 + rnd() * 30;
      const g = ctx.createRadialGradient(tx + cx, ty + cy, 0, tx + cx, ty + cy, r);
      g.addColorStop(0, 'rgba(160,158,150,0.25)'); g.addColorStop(1, 'rgba(0,0,0,0)');
      ctx.fillStyle = g; ctx.beginPath(); ctx.arc(tx + cx, ty + cy, r, 0, Math.PI * 2); ctx.fill();
    }
    grain(ctx, tx, ty, 7, { seed: 159, blotch: 5 });
  }

  function paintHedge(ctx, tx, ty) {
    ctx.fillStyle = '#2f5a2c';
    ctx.fillRect(tx, ty, TILE, TILE);
    const rnd = mulberry(3579);
    for (let k = 0; k < 2200; k++) {
      const x = rnd() * TILE, y = rnd() * TILE;
      const g = 60 + rnd() * 90;
      ctx.fillStyle = 'rgba(' + ((20 + rnd() * 40) | 0) + ',' + (g | 0) + ',' + ((24 + rnd() * 26) | 0) + ',0.7)';
      ctx.beginPath(); ctx.arc(tx + x, ty + y, 1 + rnd() * 2.2, 0, Math.PI * 2); ctx.fill();
    }
    grain(ctx, tx, ty, 12, { seed: 753, blotch: 8 });
  }

  // 소프트 그림자 얼룩(알파) — 같은 아틀라스에 넣어 텍스처 전환 비용 제거
  function paintShadowBlob(ctx, tx, ty) {
    const g = ctx.createRadialGradient(tx + 128, ty + 128, 0, tx + 128, ty + 128, 126);
    g.addColorStop(0, 'rgba(0,0,0,0.95)');
    g.addColorStop(0.42, 'rgba(0,0,0,0.66)');
    g.addColorStop(0.72, 'rgba(0,0,0,0.26)');
    g.addColorStop(1, 'rgba(0,0,0,0)');
    ctx.save();
    ctx.beginPath(); ctx.rect(tx, ty, TILE, TILE); ctx.clip();
    ctx.fillStyle = g;
    ctx.fillRect(tx, ty, TILE, TILE);
    ctx.restore();
  }

  // ================= 아틀라스 생성 =================
  let canvas = null, url = null;

  T.build = function () {
    if (canvas) return canvas;
    const c = document.createElement('canvas');
    c.width = c.height = SIZE;
    const ctx = c.getContext('2d');
    ctx.fillStyle = '#808080';
    ctx.fillRect(0, 0, SIZE, SIZE);

    const at = (id) => tileOrigin(id);
    let o;

    o = at(ID.ASPHALT); paintAsphalt(ctx, o.x, o.y, false);
    o = at(ID.ASPHALT_LOT); paintAsphalt(ctx, o.x, o.y, true);
    o = at(ID.SIDEWALK); paintSidewalk(ctx, o.x, o.y);
    o = at(ID.SAND); paintSand(ctx, o.x, o.y, false);
    o = at(ID.SAND_WET); paintSand(ctx, o.x, o.y, true);
    o = at(ID.GRASS); paintGrass(ctx, o.x, o.y);
    o = at(ID.CONCRETE); paintConcrete(ctx, o.x, o.y, false);
    o = at(ID.STONE); paintConcrete(ctx, o.x, o.y, true);
    o = at(ID.WOOD); paintWood(ctx, o.x, o.y);
    o = at(ID.STUCCO); paintStucco(ctx, o.x, o.y, '#e6dfd2');
    o = at(ID.STUCCO_PINK); paintStucco(ctx, o.x, o.y, '#e8b8bd');
    o = at(ID.STUCCO_MINT); paintStucco(ctx, o.x, o.y, '#b4ddcb');
    o = at(ID.GLASS_A); paintGlass(ctx, o.x, o.y, false);
    o = at(ID.GLASS_B); paintGlass(ctx, o.x, o.y, true);
    o = at(ID.PANEL); paintPanel(ctx, o.x, o.y);
    o = at(ID.METAL); paintMetal(ctx, o.x, o.y);
    o = at(ID.BRICK); paintBrick(ctx, o.x, o.y);
    o = at(ID.ROOF); paintRoof(ctx, o.x, o.y);
    o = at(ID.TILE); paintTile(ctx, o.x, o.y);
    o = at(ID.PLASTER); paintStucco(ctx, o.x, o.y, '#f1ece2');
    o = at(ID.HEDGE); paintHedge(ctx, o.x, o.y);
    o = at(ID.SHADOW); paintShadowBlob(ctx, o.x, o.y);

    canvas = c;
    return c;
  };

  // 아이콘/표지용 dataURL (디버그/미리보기)
  T.dataURL = function () {
    if (!canvas) T.build();
    if (!url) url = canvas.toDataURL('image/png');
    return url;
  };

  // ================= 소품용 텍스처 (그라데이션/그림자) =================
  T.shadowTex = function () {
    const c = document.createElement('canvas');
    c.width = 128; c.height = 128;
    const x = c.getContext('2d');
    const g = x.createRadialGradient(64, 64, 0, 64, 64, 64);
    g.addColorStop(0, 'rgba(0,0,0,0.92)');
    g.addColorStop(0.45, 'rgba(0,0,0,0.62)');
    g.addColorStop(0.72, 'rgba(0,0,0,0.26)');
    g.addColorStop(1, 'rgba(0,0,0,0)');
    x.fillStyle = g;
    x.fillRect(0, 0, 128, 128);
    return c;
  };
})();
