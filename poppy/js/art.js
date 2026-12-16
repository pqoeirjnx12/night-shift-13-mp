/* 플레이타임 : 블루 핸드 — 절차적 텍스처 · 프롭 · 괴물 아트 */
(function () {
  const PT = (window.PT = window.PT || {});
  const U = PT.U;
  const Art = (PT.Art = {});
  const TEX = 128;
  Art.TEX = TEX;

  function cv(w, h) {
    const c = document.createElement('canvas');
    c.width = w; c.height = h;
    return c;
  }
  Art.cv = cv;

  function rnd(seed) {
    let s = (seed >>> 0) || 1;
    return function () {
      s = (s * 1664525 + 1013904223) >>> 0;
      return s / 4294967296;
    };
  }

  function noiseOver(ctx, w, h, amount, seed) {
    try {
      const r = rnd(seed || 7);
      const img = ctx.getImageData(0, 0, w, h);
      const d = img.data;
      for (let i = 0; i < d.length; i += 4) {
        const n = (r() - 0.5) * amount;
        d[i] = U.clamp(d[i] + n, 0, 255);
        d[i + 1] = U.clamp(d[i + 1] + n, 0, 255);
        d[i + 2] = U.clamp(d[i + 2] + n, 0, 255);
      }
      ctx.putImageData(img, 0, 0);
    } catch (e) {}
  }
  Art.noiseOver = noiseOver;

  function grime(ctx, w, h, a) {
    const g = ctx.createLinearGradient(0, 0, 0, h);
    g.addColorStop(0, 'rgba(0,0,0,0.03)');
    g.addColorStop(0.68, 'rgba(0,0,0,' + (a == null ? 0.16 : a * 0.5) + ')');
    g.addColorStop(1, 'rgba(0,0,0,' + (a == null ? 0.42 : a) + ')');
    ctx.fillStyle = g;
    ctx.fillRect(0, 0, w, h);
  }

  function stain(ctx, x, y, r, color, seed, alpha) {
    const r2 = rnd(seed || 3);
    ctx.save();
    ctx.globalAlpha = alpha == null ? 0.18 : alpha;
    ctx.fillStyle = color;
    for (let i = 0; i < 14; i++) {
      const a = r2() * Math.PI * 2, d = r2() * r;
      ctx.beginPath();
      ctx.arc(x + Math.cos(a) * d, y + Math.sin(a) * d * 1.4, r * (0.18 + r2() * 0.36), 0, 7);
      ctx.fill();
    }
    ctx.restore();
  }

  function hazard(ctx, x, y, w, h, c1, c2, step) {
    ctx.save();
    ctx.beginPath(); ctx.rect(x, y, w, h); ctx.clip();
    ctx.fillStyle = c1 || '#e7b325';
    ctx.fillRect(x, y, w, h);
    ctx.fillStyle = c2 || '#1a1a18';
    step = step || 16;
    for (let i = -h; i < w + h; i += step * 2) {
      ctx.beginPath();
      ctx.moveTo(x + i, y + h); ctx.lineTo(x + i + step, y + h);
      ctx.lineTo(x + i + step + h, y); ctx.lineTo(x + i + h, y);
      ctx.closePath(); ctx.fill();
    }
    ctx.restore();
  }

  /* ================= 벽/바닥 텍스처 ================= */
  const painters = {
    lobby(ctx, s) {
      // 노란 벽지 + 청록 세로 줄무늬, 낡은 장난감 공장 로비
      ctx.fillStyle = '#b9963f'; ctx.fillRect(0, 0, s, s);
      for (let x = 0; x < s; x += 32) {
        ctx.fillStyle = (x / 32) % 2 ? '#1f6f78' : '#c9a64a';
        ctx.fillRect(x, 0, 16, s);
        ctx.fillStyle = 'rgba(255,235,170,0.14)';
        ctx.fillRect(x, 0, 3, s);
      }
      // 아래쪽 나무 몰딩
      ctx.fillStyle = '#5d3c24'; ctx.fillRect(0, s - 26, s, 26);
      ctx.fillStyle = '#7b5332'; ctx.fillRect(0, s - 26, s, 4);
      ctx.fillStyle = 'rgba(0,0,0,0.3)'; ctx.fillRect(0, s - 4, s, 4);
      // 찢긴 벽지와 얼룩
      stain(ctx, s * 0.28, s * 0.45, s * 0.25, '#2b2317', 12, 0.3);
      stain(ctx, s * 0.78, s * 0.22, s * 0.22, '#3b1d16', 15, 0.28);
      ctx.strokeStyle = 'rgba(20,16,10,0.55)'; ctx.lineWidth = 2;
      ctx.beginPath(); ctx.moveTo(s * 0.6, s * 0.08); ctx.lineTo(s * 0.53, s * 0.36); ctx.lineTo(s * 0.64, s * 0.55); ctx.stroke();
      // 붉은 손자국
      ctx.save(); ctx.globalAlpha = 0.4; ctx.fillStyle = '#7d1f19';
      for (let i = 0; i < 4; i++) { ctx.beginPath(); ctx.ellipse(s * 0.72 + i * 5, s * 0.64 - (i === 1 || i === 2 ? 8 : 0), 2.4, 9, 0.15, 0, 7); ctx.fill(); }
      ctx.beginPath(); ctx.ellipse(s * 0.73, s * 0.72, 8, 7, 0, 0, 7); ctx.fill();
      ctx.restore();
      grime(ctx, s, s, 0.38);
      noiseOver(ctx, s, s, 20, 5);
    },
    power(ctx, s) {
      // 녹슨 철판 + 배관 + 고압 표시
      ctx.fillStyle = '#3a3b3d'; ctx.fillRect(0, 0, s, s);
      for (let y = 0; y < s; y += 42) {
        for (let x = 0; x < s; x += 64) {
          const ox = (Math.floor(y / 42) % 2) * 32;
          ctx.fillStyle = (Math.floor(x / 64 + y / 42) % 2) ? '#45474a' : '#3f4144';
          ctx.fillRect(((x + ox) % s), y + 1, 62, 40);
          ctx.strokeStyle = 'rgba(10,10,12,0.55)'; ctx.lineWidth = 2;
          ctx.strokeRect(((x + ox) % s), y + 1, 62, 40);
        }
      }
      // 리벳
      for (let i = 0; i < 6; i++) {
        const x = 10 + (i % 3) * 52, y = 14 + Math.floor(i / 3) * 60;
        ctx.fillStyle = '#1f2022'; ctx.beginPath(); ctx.arc(x, y, 3.2, 0, 7); ctx.fill();
        ctx.fillStyle = 'rgba(255,240,210,0.25)'; ctx.beginPath(); ctx.arc(x - 1, y - 1, 1.4, 0, 7); ctx.fill();
      }
      // 녹
      for (let i = 0; i < 8; i++) stain(ctx, rnd(i + 30)() * s, rnd(i + 50)() * s, s * 0.24, i % 2 ? '#7a4a22' : '#5a3218', i + 31, 0.34);
      // 상단 파이프
      ctx.fillStyle = '#6d4f2c'; ctx.fillRect(0, 8, s, 11);
      ctx.fillStyle = '#a97b42'; ctx.fillRect(0, 8, s, 3);
      ctx.fillStyle = '#24201c'; ctx.fillRect(s * 0.22, 4, 8, 20); ctx.fillRect(s * 0.7, 4, 8, 20);
      hazard(ctx, 0, s - 18, s, 18, '#d9aa24', '#171716', 14);
      grime(ctx, s, s, 0.36);
      noiseOver(ctx, s, s, 24, 13);
    },
    warehouse(ctx, s) {
      // 골판지 철벽 + 노란 위험 표시
      ctx.fillStyle = '#31414a'; ctx.fillRect(0, 0, s, s);
      for (let x = 0; x < s; x += 16) {
        const g = ctx.createLinearGradient(x, 0, x + 16, 0);
        g.addColorStop(0, '#243138'); g.addColorStop(0.45, '#4c626c'); g.addColorStop(0.7, '#3c4e57'); g.addColorStop(1, '#1d282e');
        ctx.fillStyle = g; ctx.fillRect(x, 0, 16, s);
      }
      for (let i = 0; i < 7; i++) stain(ctx, rnd(i + 70)() * s, rnd(i + 90)() * s, s * 0.26, i % 3 ? '#7b4621' : '#2b3d28', i + 71, 0.32);
      ctx.fillStyle = 'rgba(232,190,70,0.75)'; ctx.font = 'bold 18px sans-serif'; ctx.textAlign = 'center';
      ctx.fillText('TOYS', s * 0.5, s * 0.52);
      ctx.fillStyle = 'rgba(232,190,70,0.35)'; ctx.fillRect(s * 0.16, s * 0.58, s * 0.68, 3);
      hazard(ctx, 0, s - 15, s, 15, '#d7a827', '#1c1b18', 12);
      grime(ctx, s, s, 0.4);
      noiseOver(ctx, s, s, 22, 17);
    },
    assembly(ctx, s) {
      // 청록 도장 패널 + 볼트 + 버튼
      ctx.fillStyle = '#2b6f72'; ctx.fillRect(0, 0, s, s);
      ctx.fillStyle = '#347f83'; ctx.fillRect(3, 3, s - 6, s * 0.48);
      ctx.fillStyle = '#286266'; ctx.fillRect(3, s * 0.5, s - 6, s * 0.47);
      ctx.strokeStyle = '#163b3e'; ctx.lineWidth = 3; ctx.strokeRect(3, 3, s - 6, s - 6);
      ctx.strokeStyle = 'rgba(160,230,225,0.14)'; ctx.strokeRect(8, 8, s - 16, s * 0.44);
      // 볼트
      for (const [bx, by] of [[10, 10], [s - 10, 10], [10, s - 10], [s - 10, s - 10], [s * 0.5, 10], [s * 0.5, s - 10]]) {
        ctx.fillStyle = '#152c2e'; ctx.beginPath(); ctx.arc(bx, by, 3, 0, 7); ctx.fill();
        ctx.fillStyle = 'rgba(200,255,250,0.28)'; ctx.beginPath(); ctx.arc(bx - 1, by - 1, 1.3, 0, 7); ctx.fill();
      }
      // 버튼 박스
      ctx.fillStyle = '#26393d'; ctx.fillRect(s * 0.6, s * 0.2, s * 0.28, s * 0.26);
      ctx.fillStyle = '#e0433f'; ctx.beginPath(); ctx.arc(s * 0.67, s * 0.3, 5, 0, 7); ctx.fill();
      ctx.fillStyle = '#f2c331'; ctx.beginPath(); ctx.arc(s * 0.76, s * 0.3, 5, 0, 7); ctx.fill();
      ctx.fillStyle = '#3fc4ff'; ctx.beginPath(); ctx.arc(s * 0.84, s * 0.3, 5, 0, 7); ctx.fill();
      stain(ctx, s * 0.2, s * 0.73, s * 0.25, '#3f2515', 61, 0.4);
      grime(ctx, s, s, 0.34);
      noiseOver(ctx, s, s, 18, 23);
    },
    vent(ctx, s) {
      // 어두운 철제 환기 덕트 + 가로 루버
      ctx.fillStyle = '#1c2428'; ctx.fillRect(0, 0, s, s);
      for (let y = 8; y < s; y += 18) {
        const g = ctx.createLinearGradient(0, y, 0, y + 12);
        g.addColorStop(0, '#3c4a50'); g.addColorStop(0.5, '#232e33'); g.addColorStop(1, '#101619');
        ctx.fillStyle = g; ctx.fillRect(4, y, s - 8, 11);
        ctx.fillStyle = 'rgba(180,220,230,0.08)'; ctx.fillRect(4, y, s - 8, 2);
      }
      // 패널 이음새와 볼트
      ctx.strokeStyle = '#0a0e10'; ctx.lineWidth = 4; ctx.strokeRect(2, 2, s - 4, s - 4);
      ctx.fillStyle = '#55656c';
      for (const [bx, by] of [[8, 8], [s - 8, 8], [8, s - 8], [s - 8, s - 8], [s * 0.5, 7], [s * 0.5, s - 7]]) { ctx.beginPath(); ctx.arc(bx, by, 2.2, 0, 7); ctx.fill(); }
      stain(ctx, s * 0.4, s * 0.5, s * 0.24, '#5e2a18', 71, 0.35);
      grime(ctx, s, s, 0.5);
      noiseOver(ctx, s, s, 16, 29);
    },
    exit(ctx, s) {
      // 콘크리트 + EXIT 표시
      ctx.fillStyle = '#5d615d'; ctx.fillRect(0, 0, s, s);
      const r = rnd(77);
      for (let i = 0; i < 70; i++) {
        ctx.fillStyle = `rgba(${50 + r() * 60 | 0},${54 + r() * 60 | 0},${50 + r() * 50 | 0},0.28)`;
        ctx.beginPath(); ctx.arc(r() * s, r() * s, r() * 9, 0, 7); ctx.fill();
      }
      ctx.fillStyle = 'rgba(20,22,20,0.55)'; ctx.fillRect(0, s * 0.4, s, 2);
      ctx.fillStyle = 'rgba(210,230,210,0.55)'; ctx.font = 'bold 26px sans-serif'; ctx.textAlign = 'center';
      ctx.fillText('EXIT', s * 0.5, s * 0.57);
      ctx.fillStyle = '#2f8c55'; ctx.fillRect(s * 0.34, s * 0.62, s * 0.32, 12);
      ctx.fillStyle = '#eaf5e8'; ctx.beginPath(); ctx.moveTo(s * 0.5, s * 0.63); ctx.lineTo(s * 0.57, s * 0.68); ctx.lineTo(s * 0.53, s * 0.68); ctx.lineTo(s * 0.53, s * 0.72); ctx.lineTo(s * 0.47, s * 0.72); ctx.lineTo(s * 0.47, s * 0.68); ctx.lineTo(s * 0.43, s * 0.68); ctx.closePath(); ctx.fill();
      hazard(ctx, 0, s - 14, s, 14, '#cfa82b', '#1b1b19', 12);
      grime(ctx, s, s, 0.36);
      noiseOver(ctx, s, s, 22, 33);
    },
    door(ctx, s) {
      ctx.fillStyle = '#3a4b55'; ctx.fillRect(0, 0, s, s);
      ctx.fillStyle = '#495d68'; ctx.fillRect(5, 5, s - 10, s - 10);
      ctx.strokeStyle = '#1b262c'; ctx.lineWidth = 4; ctx.strokeRect(5, 5, s - 10, s - 10);
      ctx.fillStyle = '#2b3c46'; ctx.fillRect(14, 14, s - 28, 36);
      ctx.fillStyle = '#20303a'; ctx.fillRect(14, 60, s - 28, 54);
      // 작은 창
      ctx.fillStyle = '#0e171d'; ctx.fillRect(24, 68, s - 48, 30);
      ctx.strokeStyle = 'rgba(170,220,240,0.25)'; ctx.lineWidth = 2; ctx.strokeRect(24, 68, s - 48, 30);
      // 손잡이·경첩
      ctx.fillStyle = '#9aa9ad'; ctx.fillRect(s - 25, s * 0.52, 16, 5);
      ctx.fillStyle = '#6f7e82'; ctx.fillRect(s - 29, s * 0.44, 6, 22);
      ctx.fillStyle = '#8c9b9e'; ctx.fillRect(0, 18, 7, 16); ctx.fillRect(0, s - 34, 7, 16);
      // 손자국
      ctx.save(); ctx.globalAlpha = 0.5; ctx.fillStyle = '#7a2018';
      ctx.beginPath(); ctx.ellipse(s * 0.32, s * 0.66, 9, 8, 0, 0, 7); ctx.fill();
      for (let i = 0; i < 4; i++) { ctx.beginPath(); ctx.ellipse(s * 0.27 + i * 5, s * 0.58 - (i === 1 || i === 2 ? 6 : 0), 2.2, 7, 0, 0, 7); ctx.fill(); }
      ctx.restore();
      grime(ctx, s, s, 0.3);
      noiseOver(ctx, s, s, 14, 37);
    },
    shutter(ctx, s) {
      ctx.fillStyle = '#5c5a52'; ctx.fillRect(0, 0, s, s);
      for (let y = 0; y < s; y += 11) {
        ctx.fillStyle = y % 22 === 0 ? '#767268' : '#4e4c45';
        ctx.fillRect(0, y, s, 8);
        ctx.fillStyle = 'rgba(255,245,220,0.09)'; ctx.fillRect(0, y, s, 2);
        ctx.fillStyle = 'rgba(0,0,0,0.25)'; ctx.fillRect(0, y + 8, s, 3);
      }
      hazard(ctx, 0, s - 20, s, 20, '#d6a928', '#1c1b18', 14);
      stain(ctx, s * 0.3, s * 0.4, s * 0.28, '#71351d', 91, 0.35);
      grime(ctx, s, s, 0.42);
      noiseOver(ctx, s, s, 18, 41);
    },
    floor(ctx, s) {
      // 낡은 체커보드 장난감 공장 바닥
      ctx.fillStyle = '#1c2c32'; ctx.fillRect(0, 0, s, s);
      const n = 4, t = s / n;
      for (let y = 0; y < n; y++) for (let x = 0; x < n; x++) {
        const k = (x + y) % 2;
        ctx.fillStyle = k ? '#355a63' : '#6c6337';
        ctx.fillRect(x * t + 1, y * t + 1, t - 2, t - 2);
        ctx.fillStyle = 'rgba(255,255,255,0.05)'; ctx.fillRect(x * t + 2, y * t + 2, t - 4, 2);
      }
      stain(ctx, s * 0.3, s * 0.4, s * 0.24, '#171b14', 61, 0.45);
      stain(ctx, s * 0.75, s * 0.72, s * 0.22, '#3a1b13', 65, 0.35);
      // 바퀴 자국
      ctx.strokeStyle = 'rgba(10,12,12,0.32)'; ctx.lineWidth = 5;
      ctx.beginPath(); ctx.moveTo(s * 0.1, s * 0.8); ctx.quadraticCurveTo(s * 0.5, s * 0.62, s * 0.92, s * 0.2); ctx.stroke();
      grime(ctx, s, s, 0.25);
      noiseOver(ctx, s, s, 16, 43);
    },
    ceil(ctx, s) {
      ctx.fillStyle = '#141a1d'; ctx.fillRect(0, 0, s, s);
      for (let y = 0; y < s; y += 42) for (let x = 0; x < s; x += 42) {
        ctx.fillStyle = (Math.floor(x / 42) + Math.floor(y / 42)) % 2 ? '#1d2629' : '#182023';
        ctx.fillRect(x + 2, y + 2, 38, 38);
        ctx.strokeStyle = '#0a0e10'; ctx.lineWidth = 2; ctx.strokeRect(x + 2, y + 2, 38, 38);
      }
      ctx.fillStyle = '#2c3437'; ctx.fillRect(s * 0.1, 0, 10, s); ctx.fillRect(s * 0.72, 0, 8, s);
      stain(ctx, s * 0.4, s * 0.35, s * 0.24, '#2c1d12', 81, 0.4);
      noiseOver(ctx, s, s, 14, 47);
    },
    poster(ctx, s) {
      // PLAY TIME 포스터
      ctx.fillStyle = '#d9c478'; ctx.fillRect(0, 0, s, s);
      ctx.fillStyle = '#b43a30'; ctx.fillRect(0, 0, s, 24);
      ctx.fillStyle = '#f6e9c2'; ctx.font = 'bold 20px sans-serif'; ctx.textAlign = 'center';
      ctx.fillText('PLAYTIME', s * 0.5, 19);
      // 마스코트 얼굴
      ctx.fillStyle = '#1f63c8'; ctx.beginPath(); ctx.ellipse(s * 0.5, s * 0.45, 34, 30, 0, 0, 7); ctx.fill();
      ctx.fillStyle = '#fff'; ctx.beginPath(); ctx.arc(s * 0.39, s * 0.41, 8, 0, 7); ctx.fill(); ctx.beginPath(); ctx.arc(s * 0.61, s * 0.41, 8, 0, 7); ctx.fill();
      ctx.fillStyle = '#111'; ctx.beginPath(); ctx.arc(s * 0.4, s * 0.42, 3.2, 0, 7); ctx.fill(); ctx.beginPath(); ctx.arc(s * 0.6, s * 0.42, 3.2, 0, 7); ctx.fill();
      ctx.fillStyle = '#a81f2a'; ctx.beginPath(); ctx.ellipse(s * 0.5, s * 0.59, 21, 10, 0, 0, 7); ctx.fill();
      ctx.fillStyle = '#f5efe2'; for (let i = 0; i < 6; i++) { ctx.beginPath(); ctx.moveTo(s * 0.36 + i * 6, s * 0.565); ctx.lineTo(s * 0.39 + i * 6, s * 0.61); ctx.lineTo(s * 0.42 + i * 6, s * 0.565); ctx.closePath(); ctx.fill(); }
      ctx.fillStyle = '#25343b'; ctx.font = 'bold 13px sans-serif';
      ctx.fillText('A HAPPY TOY', s * 0.5, s * 0.78);
      ctx.fillText('IS A GOOD TOY', s * 0.5, s * 0.88);
      // 찢김
      ctx.fillStyle = 'rgba(30,22,12,0.7)'; ctx.beginPath(); ctx.moveTo(s * 0.82, 0); ctx.lineTo(s, 0); ctx.lineTo(s, s * 0.24); ctx.lineTo(s * 0.9, s * 0.16); ctx.closePath(); ctx.fill();
      stain(ctx, s * 0.3, s * 0.7, s * 0.2, '#5a2418', 95, 0.35);
      grime(ctx, s, s, 0.32);
      noiseOver(ctx, s, s, 16, 51);
    },
    ventgate(ctx, s) {
      ctx.fillStyle = '#2a3439'; ctx.fillRect(0, 0, s, s);
      ctx.strokeStyle = '#11171a'; ctx.lineWidth = 5; ctx.strokeRect(3, 3, s - 6, s - 6);
      hazard(ctx, 0, 0, s, 18, '#d9ad2b', '#191917', 12);
      hazard(ctx, 0, s - 18, s, 18, '#d9ad2b', '#191917', 12);
      // 환기 그릴
      for (let y = 28; y < s - 26; y += 15) {
        ctx.fillStyle = '#0c1114'; ctx.fillRect(16, y, s - 32, 8);
        ctx.fillStyle = 'rgba(160,190,200,0.18)'; ctx.fillRect(16, y, s - 32, 2);
      }
      ctx.fillStyle = '#b53a2d'; ctx.beginPath(); ctx.arc(s * 0.5, s * 0.5, 8, 0, 7); ctx.fill();
      ctx.fillStyle = '#ff6a58'; ctx.beginPath(); ctx.arc(s * 0.5, s * 0.5, 3, 0, 7); ctx.fill();
      grime(ctx, s, s, 0.4);
      noiseOver(ctx, s, s, 16, 55);
    },
  };

  Art.TILES = ['lobby', 'power', 'warehouse', 'assembly', 'vent', 'exit', 'door', 'shutter', 'floor', 'ceil', 'poster', 'ventgate'];
  Art.tileIndex = {};
  Art.TILES.forEach((n, i) => (Art.tileIndex[n] = i));

  Art.buildAtlas = function () {
    if (Art.atlas) return;
    const cols = 4, rows = 3;
    const atlas = cv(cols * TEX, rows * TEX);
    const actx = atlas.getContext('2d');
    Art.TILES.forEach((name, i) => {
      const c = cv(TEX, TEX);
      const ctx = c.getContext('2d');
      if (painters[name]) painters[name](ctx, TEX);
      actx.drawImage(c, (i % cols) * TEX, Math.floor(i / cols) * TEX);
    });
    Art.atlas = atlas;
  };

  /* ================= 마스코트 드로잉 ================= */
  function furTufts(ctx, cx, cy, rx, ry, color, seed, n) {
    const r = rnd(seed || 11);
    ctx.fillStyle = color;
    for (let i = 0; i < (n || 26); i++) {
      const a = (i / (n || 26)) * Math.PI * 2 + r() * 0.12;
      const x = cx + Math.cos(a) * rx * 0.94, y = cy + Math.sin(a) * ry * 0.94;
      const len = 7 + r() * 9;
      ctx.beginPath();
      ctx.moveTo(x + Math.cos(a + 1.5) * 6, y + Math.sin(a + 1.5) * 6);
      ctx.lineTo(x + Math.cos(a) * len, y + Math.sin(a) * len);
      ctx.lineTo(x + Math.cos(a - 1.5) * 6, y + Math.sin(a - 1.5) * 6);
      ctx.closePath(); ctx.fill();
    }
  }

  // 공용 블루 마스코트 (허기 스타일 오리지널 마스코트)
  function drawMascot(ctx, cx, top, H, o) {
    o = o || {};
    const open = o.open == null ? 0.55 : o.open; // 입 벌림 0..1
    const run = !!o.run;
    const lean = o.lean || 0;
    const stat = !!o.statue;
    const R = H * 0.155; // 머리 반지름
    const hy = top + R * 1.05;
    const hx = cx + lean * H * 0.04;
    const bodyTop = hy + R * 0.72;
    const hipY = top + H * 0.72;
    const footY = top + H * 0.985;
    const shoulderY = bodyTop + H * 0.055;

    const outline = stat ? '#0b2350' : '#071430';
    const darkBlue = stat ? '#143f9a' : '#0e2f78';
    const midBlue = stat ? '#1e5ecb' : '#1548b3';
    const liteBlue = stat ? '#4b92f2' : '#2f6fdc';

    // 다리
    ctx.save();
    ctx.lineCap = 'round';
    const legOff = run ? H * 0.055 : H * 0.025;
    for (const s of [-1, 1]) {
      const hipX = cx + s * H * 0.055;
      const footX = cx + s * (H * 0.07) + (run ? s * legOff * 0.6 : 0);
      const kneeX = cx + s * (H * 0.085) + (run ? -s * legOff : 0);
      ctx.strokeStyle = outline; ctx.lineWidth = H * 0.052;
      ctx.beginPath(); ctx.moveTo(hipX, hipY); ctx.quadraticCurveTo(kneeX, (hipY + footY) * 0.5, footX, footY - 10); ctx.stroke();
      ctx.strokeStyle = midBlue; ctx.lineWidth = H * 0.04;
      ctx.beginPath(); ctx.moveTo(hipX, hipY); ctx.quadraticCurveTo(kneeX, (hipY + footY) * 0.5, footX, footY - 10); ctx.stroke();
      // 발
      ctx.fillStyle = outline; ctx.beginPath(); ctx.ellipse(footX + s * 6, footY - 4, H * 0.05, H * 0.024, 0, 0, 7); ctx.fill();
      ctx.fillStyle = midBlue; ctx.beginPath(); ctx.ellipse(footX + s * 6, footY - 6, H * 0.043, H * 0.019, 0, 0, 7); ctx.fill();
    }

    // 팔 (길쭉한 블루 팔)
    for (const s of [-1, 1]) {
      const shX = cx + s * H * 0.075, shY = shoulderY;
      let elX, elY, haX, haY;
      if (o.armsUp) {
        elX = cx + s * H * 0.25; elY = shoulderY - H * 0.08;
        haX = cx + s * H * 0.34; haY = top + H * 0.22;
      } else if (run) {
        elX = cx + s * H * 0.2; elY = shoulderY + H * 0.13;
        haX = cx + s * H * 0.34; haY = shoulderY + H * 0.04;
      } else {
        elX = cx + s * H * 0.17; elY = shoulderY + H * 0.2;
        haX = cx + s * H * 0.16; haY = top + H * 0.79;
      }
      ctx.strokeStyle = outline; ctx.lineWidth = H * 0.048;
      ctx.beginPath(); ctx.moveTo(shX, shY); ctx.quadraticCurveTo(elX, elY, haX, haY); ctx.stroke();
      ctx.strokeStyle = midBlue; ctx.lineWidth = H * 0.036;
      ctx.beginPath(); ctx.moveTo(shX, shY); ctx.quadraticCurveTo(elX, elY, haX, haY); ctx.stroke();
      ctx.strokeStyle = liteBlue; ctx.lineWidth = H * 0.009; ctx.globalAlpha = 0.45;
      ctx.beginPath(); ctx.moveTo(shX, shY - H * 0.008); ctx.quadraticCurveTo(elX, elY - H * 0.008, haX, haY - H * 0.008); ctx.stroke();
      ctx.globalAlpha = 1;
      // 큰 손
      ctx.fillStyle = outline; ctx.beginPath(); ctx.arc(haX, haY, H * 0.04, 0, 7); ctx.fill();
      ctx.fillStyle = stat ? '#c7b06d' : midBlue; ctx.beginPath(); ctx.arc(haX, haY, H * 0.032, 0, 7); ctx.fill();
      // 손가락
      ctx.strokeStyle = stat ? '#c7b06d' : midBlue; ctx.lineWidth = H * 0.014; ctx.lineCap = 'round';
      for (let f = -1; f <= 1; f++) {
        ctx.beginPath(); ctx.moveTo(haX + f * H * 0.014, haY + H * 0.02);
        ctx.lineTo(haX + f * H * 0.024, haY + H * 0.062); ctx.stroke();
      }
    }

    // 몸통
    const bodyW = H * 0.105, bodyH = (hipY - bodyTop) * 0.52;
    const bodyCY = (bodyTop + hipY) * 0.5;
    // 털 달린 몸통
    furTufts(ctx, cx, bodyCY, bodyW, bodyH, outline, 21, 24);
    const bg = ctx.createLinearGradient(cx - bodyW, 0, cx + bodyW, 0);
    bg.addColorStop(0, darkBlue); bg.addColorStop(0.42, midBlue); bg.addColorStop(0.75, liteBlue); bg.addColorStop(1, midBlue);
    ctx.fillStyle = bg;
    ctx.beginPath(); ctx.ellipse(cx, bodyCY, bodyW, bodyH, 0, 0, 7); ctx.fill();
    ctx.strokeStyle = outline; ctx.lineWidth = 3; ctx.stroke();
    // 배색 털결
    ctx.strokeStyle = 'rgba(120,180,255,0.22)'; ctx.lineWidth = 2;
    for (let i = -2; i <= 2; i++) {
      ctx.beginPath(); ctx.moveTo(cx + i * bodyW * 0.28, bodyCY - bodyH * 0.7);
      ctx.quadraticCurveTo(cx + i * bodyW * 0.36, bodyCY, cx + i * bodyW * 0.22, bodyCY + bodyH * 0.72); ctx.stroke();
    }

    // 머리 (둥글고 털복숭이)
    furTufts(ctx, hx, hy, R * 1.06, R * 1.02, outline, 33, 30);
    furTufts(ctx, hx, hy, R * 0.96, R * 0.92, midBlue, 35, 24);
    const hg = ctx.createRadialGradient(hx - R * 0.35, hy - R * 0.4, R * 0.1, hx, hy, R * 1.1);
    hg.addColorStop(0, liteBlue); hg.addColorStop(0.55, midBlue); hg.addColorStop(1, darkBlue);
    ctx.fillStyle = hg;
    ctx.beginPath(); ctx.ellipse(hx, hy, R * 0.94, R * 0.9, 0, 0, 7); ctx.fill();
    ctx.strokeStyle = outline; ctx.lineWidth = 3; ctx.stroke();
    // 귀
    for (const s of [-1, 1]) {
      ctx.fillStyle = outline; ctx.beginPath(); ctx.ellipse(hx + s * R * 0.76, hy - R * 0.45, R * 0.24, R * 0.3, s * 0.4, 0, 7); ctx.fill();
      ctx.fillStyle = midBlue; ctx.beginPath(); ctx.ellipse(hx + s * R * 0.76, hy - R * 0.45, R * 0.17, R * 0.22, s * 0.4, 0, 7); ctx.fill();
    }

    // 눈: 크고 흰자에 혈관, 까만 동공
    for (const s of [-1, 1]) {
      const ex = hx + s * R * 0.38, ey = hy - R * 0.14;
      ctx.fillStyle = '#08101a'; ctx.beginPath(); ctx.ellipse(ex, ey, R * 0.3, R * 0.32, 0, 0, 7); ctx.fill();
      const eg = ctx.createRadialGradient(ex - R * 0.06, ey - R * 0.06, 1, ex, ey, R * 0.25);
      eg.addColorStop(0, '#ffffff'); eg.addColorStop(0.65, '#f5d6d8'); eg.addColorStop(1, '#c96b78');
      ctx.fillStyle = eg; ctx.beginPath(); ctx.ellipse(ex, ey, R * 0.24, R * 0.25, 0, 0, 7); ctx.fill();
      ctx.strokeStyle = 'rgba(160,30,40,0.5)'; ctx.lineWidth = 1;
      ctx.beginPath(); ctx.moveTo(ex - R * 0.2, ey - R * 0.05); ctx.lineTo(ex - R * 0.08, ey); ctx.moveTo(ex + R * 0.2, ey + R * 0.03); ctx.lineTo(ex + R * 0.1, ey); ctx.stroke();
      ctx.fillStyle = '#0a0808'; ctx.beginPath(); ctx.arc(ex + (o.look ? o.look * R * 0.06 : 0), ey + R * 0.015, R * 0.1, 0, 7); ctx.fill();
      ctx.fillStyle = 'rgba(255,255,255,0.8)'; ctx.beginPath(); ctx.arc(ex - R * 0.07, ey - R * 0.07, R * 0.025, 0, 7); ctx.fill();
    }

    // 입: 크고 붉은 입술, 뾰족한 이빨
    const my = hy + R * 0.42;
    const mw = R * 0.72, mh = R * 0.2 + open * R * 0.38;
    ctx.fillStyle = '#2a0608';
    ctx.beginPath(); ctx.ellipse(hx, my, mw * 0.9, mh * 0.82, 0, 0, 7); ctx.fill();
    // 입술
    ctx.strokeStyle = stat ? '#9e1c2a' : '#c41f35'; ctx.lineWidth = R * 0.17; ctx.lineCap = 'round';
    ctx.beginPath(); ctx.ellipse(hx, my, mw * 0.88, mh * 0.8, 0, Math.PI * 0.95, Math.PI * 2.05); ctx.stroke();
    ctx.beginPath(); ctx.ellipse(hx, my, mw * 0.88, mh * 0.8, 0, Math.PI * 0.06, Math.PI * 1.02); ctx.stroke();
    ctx.strokeStyle = stat ? '#d0444c' : '#f04a58'; ctx.lineWidth = R * 0.055;
    ctx.beginPath(); ctx.ellipse(hx - R * 0.04, my - mh * 0.2, mw * 0.78, mh * 0.66, 0, Math.PI * 1.05, Math.PI * 1.75); ctx.stroke();
    // 이빨
    ctx.fillStyle = stat ? '#efe6cf' : '#f8f4e8';
    const nt = 9;
    for (let i = 0; i < nt; i++) {
      const tx = hx - mw * 0.72 + (i / (nt - 1)) * mw * 1.44;
      const edge = 1 - Math.pow(Math.abs(i - (nt - 1) / 2) / ((nt - 1) / 2), 2) * 0.35;
      const th = mh * 0.5 * edge;
      ctx.beginPath(); ctx.moveTo(tx - mw * 0.06, my - mh * 0.62); ctx.lineTo(tx + mw * 0.06, my - mh * 0.62); ctx.lineTo(tx, my - mh * 0.62 + th); ctx.closePath(); ctx.fill();
      ctx.beginPath(); ctx.moveTo(tx - mw * 0.055, my + mh * 0.62); ctx.lineTo(tx + mw * 0.055, my + mh * 0.62); ctx.lineTo(tx, my + mh * 0.62 - th); ctx.closePath(); ctx.fill();
    }
    // 침 흔적
    if (!stat) {
      ctx.strokeStyle = 'rgba(220,235,240,0.35)'; ctx.lineWidth = 1.4;
      ctx.beginPath(); ctx.moveTo(hx - mw * 0.2, my + mh * 0.55); ctx.lineTo(hx - mw * 0.25, my + mh * 0.9); ctx.stroke();
    }
    ctx.restore();
  }

  function mascotStandalone(frame, opts) {
    const w = 260, h = 500;
    const c = cv(w, h), ctx = c.getContext('2d');
    const o = opts || {};
    if (frame === 0) drawMascot(ctx, w / 2, 22, 455, { open: 0.32, lean: -0.25, look: 0.3 });
    else if (frame === 1) drawMascot(ctx, w / 2, 10, 475, { open: 0.95, run: true, lean: 0.5, look: 1, armsUp: false });
    else drawMascot(ctx, w / 2, 40, 430, { open: 1.0, armsUp: true, lean: 0.2, look: 0 });
    // 눈 발광
    const g = ctx.createRadialGradient(w / 2, 95, 2, w / 2, 95, 92);
    g.addColorStop(0, 'rgba(255,245,240,0.26)'); g.addColorStop(1, 'rgba(255,245,240,0)');
    ctx.globalCompositeOperation = 'lighter';
    ctx.fillStyle = g; ctx.fillRect(0, 0, w, h * 0.45);
    ctx.globalCompositeOperation = 'source-over';
    return c;
  }

  const monsterCache = {};
  Art.monster = function (frame) {
    frame = U.clamp(frame | 0, 0, 2);
    return monsterCache[frame] || (monsterCache[frame] = mascotStandalone(frame));
  };

  /* ================= 프롭 드로잉 ================= */
  function roundRect(ctx, x, y, w, h, r) {
    r = Math.min(r, w / 2, h / 2);
    ctx.beginPath();
    ctx.moveTo(x + r, y); ctx.lineTo(x + w - r, y); ctx.quadraticCurveTo(x + w, y, x + w, y + r);
    ctx.lineTo(x + w, y + h - r); ctx.quadraticCurveTo(x + w, y + h, x + w - r, y + h);
    ctx.lineTo(x + r, y + h); ctx.quadraticCurveTo(x, y + h, x, y + h - r);
    ctx.lineTo(x, y + r); ctx.quadraticCurveTo(x, y, x + r, y); ctx.closePath();
  }

  function glow(ctx, x, y, r, color) {
    const g = ctx.createRadialGradient(x, y, 1, x, y, r);
    g.addColorStop(0, color); g.addColorStop(1, 'rgba(0,0,0,0)');
    ctx.save(); ctx.globalCompositeOperation = 'lighter'; ctx.fillStyle = g; ctx.beginPath(); ctx.arc(x, y, r, 0, 7); ctx.fill(); ctx.restore();
  }

  const propPainters = {
    statue(ctx, w, h) {
      // 받침대
      const pg = ctx.createLinearGradient(0, h - 80, 0, h);
      pg.addColorStop(0, '#5f5644'); pg.addColorStop(1, '#2c271e');
      ctx.fillStyle = pg; roundRect(ctx, w * 0.14, h - 88, w * 0.72, 82, 8); ctx.fill();
      ctx.strokeStyle = '#17130e'; ctx.lineWidth = 4; ctx.stroke();
      ctx.fillStyle = '#c9a848'; ctx.font = 'bold 20px sans-serif'; ctx.textAlign = 'center';
      ctx.fillText('PLAYTIME', w * 0.5, h - 38);
      ctx.fillStyle = '#8d7a42'; ctx.font = '11px sans-serif'; ctx.fillText('SINCE 1930', w * 0.5, h - 20);
      drawMascot(ctx, w * 0.5, 16, h - 112, { open: 0.28, statue: true, lean: 0 });
      // 먼지·웹
      ctx.strokeStyle = 'rgba(220,230,230,0.14)'; ctx.lineWidth = 1.2;
      ctx.beginPath(); ctx.moveTo(w * 0.14, h - 86); ctx.quadraticCurveTo(w * 0.3, h - 22, w * 0.5, h - 80); ctx.stroke();
      stain(ctx, w * 0.7, h * 0.4, 20, '#08152c', 5, 0.28);
    },
    powerpole(ctx, w, h, opts) {
      const side = opts[1] || 'blue';
      const letter = opts[2] || 'A';
      const on = opts.indexOf('on') >= 0;
      const main = side === 'blue' ? '#2f7bff' : '#ff3a52';
      const dark = side === 'blue' ? '#0d2b6e' : '#6a0f1c';
      const lite = side === 'blue' ? '#8fc4ff' : '#ff9aa8';
      // 받침
      ctx.fillStyle = '#2d3238'; roundRect(ctx, w * 0.22, h - 42, w * 0.56, 40, 5); ctx.fill();
      ctx.strokeStyle = '#0e1114'; ctx.lineWidth = 3; ctx.stroke();
      ctx.fillStyle = '#6b737b'; ctx.fillRect(w * 0.25, h - 44, w * 0.5, 5);
      // 기둥
      const g = ctx.createLinearGradient(w * 0.36, 0, w * 0.64, 0);
      g.addColorStop(0, '#3c434a'); g.addColorStop(0.45, '#8b959e'); g.addColorStop(0.7, '#5b646c'); g.addColorStop(1, '#252a2f');
      ctx.fillStyle = g; roundRect(ctx, w * 0.4, 34, w * 0.2, h - 72, 6); ctx.fill();
      ctx.strokeStyle = '#101418'; ctx.lineWidth = 3; ctx.stroke();
      // 코일 링
      for (let i = 0; i < 4; i++) {
        const y = 86 + i * 46;
        ctx.strokeStyle = dark; ctx.lineWidth = 11; ctx.beginPath(); ctx.ellipse(w * 0.5, y, w * 0.3, 12, 0, 0, 7); ctx.stroke();
        ctx.strokeStyle = on ? lite : main; ctx.lineWidth = 6; ctx.beginPath(); ctx.ellipse(w * 0.5, y, w * 0.3, 12, 0, 0, 7); ctx.stroke();
        if (on) { ctx.strokeStyle = 'rgba(255,255,255,0.7)'; ctx.lineWidth = 2; ctx.beginPath(); ctx.ellipse(w * 0.5, y - 2, w * 0.27, 8, 0, Math.PI * 1.05, Math.PI * 1.95); ctx.stroke(); }
      }
      // 상단 오브
      const oy = 44;
      glow(ctx, w * 0.5, oy, on ? 46 : 26, main);
      ctx.fillStyle = dark; ctx.beginPath(); ctx.arc(w * 0.5, oy, 19, 0, 7); ctx.fill();
      ctx.fillStyle = on ? '#ffffff' : main; ctx.beginPath(); ctx.arc(w * 0.5, oy, 12, 0, 7); ctx.fill();
      ctx.strokeStyle = '#e8eef4'; ctx.lineWidth = 2; ctx.beginPath(); ctx.arc(w * 0.5, oy, 16, 0, 7); ctx.stroke();
      // 회로 문자
      ctx.fillStyle = '#f4f0dc'; ctx.font = 'bold 34px sans-serif'; ctx.textAlign = 'center';
      ctx.fillText(letter, w * 0.5, h - 12);
      // 손바닥 표식
      ctx.fillStyle = main; ctx.beginPath(); ctx.arc(w * 0.5, h - 140, 13, 0, 7); ctx.fill();
      ctx.fillStyle = 'rgba(255,255,255,0.75)'; ctx.font = 'bold 16px sans-serif'; ctx.fillText(side === 'blue' ? 'L' : 'R', w * 0.5, h - 134);
      if (on) glow(ctx, w * 0.5, h * 0.5, 90, 'rgba(120,190,255,0.25)');
    },
    battery(ctx, w, h) {
      glow(ctx, w * 0.5, h * 0.5, 48, 'rgba(120,255,150,0.35)');
      const g = ctx.createLinearGradient(w * 0.28, 0, w * 0.72, 0);
      g.addColorStop(0, '#1d6d3a'); g.addColorStop(0.45, '#51e07d'); g.addColorStop(0.7, '#b7ffc9'); g.addColorStop(1, '#1f7a42');
      ctx.fillStyle = g; roundRect(ctx, w * 0.28, h * 0.2, w * 0.44, h * 0.66, 10); ctx.fill();
      ctx.strokeStyle = '#0b2c16'; ctx.lineWidth = 4; ctx.stroke();
      ctx.fillStyle = '#26323a'; roundRect(ctx, w * 0.38, h * 0.1, w * 0.24, h * 0.14, 5); ctx.fill();
      ctx.strokeStyle = '#10171b'; ctx.lineWidth = 3; ctx.stroke();
      // 번개
      ctx.fillStyle = '#0e2e18'; ctx.beginPath();
      ctx.moveTo(w * 0.53, h * 0.32); ctx.lineTo(w * 0.4, h * 0.53); ctx.lineTo(w * 0.49, h * 0.53); ctx.lineTo(w * 0.44, h * 0.72);
      ctx.lineTo(w * 0.61, h * 0.47); ctx.lineTo(w * 0.51, h * 0.47); ctx.closePath(); ctx.fill();
      ctx.fillStyle = 'rgba(255,255,255,0.35)'; ctx.fillRect(w * 0.33, h * 0.24, 5, h * 0.56);
    },
    socket(ctx, w, h, opts) {
      const on = opts.indexOf('on') >= 0;
      // 콘솔 본체
      ctx.fillStyle = '#242d33'; roundRect(ctx, w * 0.14, h * 0.26, w * 0.72, h * 0.7, 8); ctx.fill();
      ctx.strokeStyle = '#0c1114'; ctx.lineWidth = 4; ctx.stroke();
      ctx.fillStyle = '#35434b'; roundRect(ctx, w * 0.2, h * 0.32, w * 0.6, h * 0.24, 4); ctx.fill();
      ctx.fillStyle = on ? '#66ff9c' : '#ffd24a'; ctx.font = 'bold 15px sans-serif'; ctx.textAlign = 'center';
      ctx.fillText(on ? 'CELL OK' : 'INSERT CELL', w * 0.5, h * 0.43);
      ctx.fillStyle = '#0e1418'; ctx.fillRect(w * 0.26, h * 0.47, w * 0.48, 10);
      // 소켓 원
      const sy = h * 0.68;
      glow(ctx, w * 0.5, sy, on ? 42 : 24, on ? 'rgba(110,255,160,0.45)' : 'rgba(255,200,80,0.3)');
      ctx.fillStyle = '#0b1114'; ctx.beginPath(); ctx.arc(w * 0.5, sy, w * 0.2, 0, 7); ctx.fill();
      ctx.strokeStyle = '#7b8a91'; ctx.lineWidth = 4; ctx.beginPath(); ctx.arc(w * 0.5, sy, w * 0.2, 0, 7); ctx.stroke();
      if (on) {
        const g = ctx.createLinearGradient(w * 0.4, 0, w * 0.6, 0);
        g.addColorStop(0, '#1f7a42'); g.addColorStop(0.5, '#87ffaa'); g.addColorStop(1, '#1f7a42');
        ctx.fillStyle = g; roundRect(ctx, w * 0.42, sy - 22, w * 0.16, 44, 5); ctx.fill();
        ctx.strokeStyle = '#0e301c'; ctx.lineWidth = 2; ctx.stroke();
      } else {
        ctx.fillStyle = '#ffd24a'; ctx.beginPath(); ctx.arc(w * 0.5, sy, 5, 0, 7); ctx.fill();
      }
      // 케이블
      ctx.strokeStyle = '#11181c'; ctx.lineWidth = 5;
      ctx.beginPath(); ctx.moveTo(w * 0.2, h * 0.9); ctx.quadraticCurveTo(w * 0.05, h, w * 0.18, h * 0.98); ctx.stroke();
    },
    scanner(ctx, w, h, opts) {
      const on = opts.indexOf('on') >= 0;
      ctx.fillStyle = '#252f36'; roundRect(ctx, w * 0.1, h * 0.06, w * 0.8, h * 0.88, 10); ctx.fill();
      ctx.strokeStyle = '#0b1013'; ctx.lineWidth = 4; ctx.stroke();
      ctx.fillStyle = '#121b20'; roundRect(ctx, w * 0.18, h * 0.14, w * 0.64, h * 0.28, 5); ctx.fill();
      ctx.fillStyle = on ? '#61ff96' : '#ff4b5c'; ctx.font = 'bold 16px sans-serif'; ctx.textAlign = 'center';
      ctx.fillText(on ? 'OPEN' : 'RED HAND', w * 0.5, h * 0.27);
      ctx.fillStyle = on ? '#61ff96' : '#ffb0b7'; ctx.font = '10px sans-serif';
      ctx.fillText(on ? 'VENT UNLOCKED' : 'SCAN TO ENTER', w * 0.5, h * 0.36);
      // 빨간 손바닥 아이콘
      const hx = w * 0.5, hy = h * 0.68;
      glow(ctx, hx, hy, on ? 38 : 26, 'rgba(255,60,80,0.35)');
      ctx.fillStyle = '#b5182a'; ctx.beginPath(); ctx.ellipse(hx, hy + 8, w * 0.16, w * 0.15, 0, 0, 7); ctx.fill();
      for (let i = 0; i < 4; i++) {
        const fx = hx - w * 0.13 + i * w * 0.087;
        ctx.beginPath(); ctx.ellipse(fx, hy - 20 - (i === 1 || i === 2 ? 8 : 0), 6, 15, 0, 0, 7); ctx.fill();
      }
      ctx.fillStyle = on ? '#61ff96' : '#ff5a6b'; ctx.beginPath(); ctx.arc(hx + w * 0.25, h * 0.16, 5, 0, 7); ctx.fill();
    },
    lever(ctx, w, h, opts) {
      const on = opts.indexOf('on') >= 0;
      ctx.fillStyle = '#262e34'; roundRect(ctx, w * 0.16, h * 0.08, w * 0.68, h * 0.86, 8); ctx.fill();
      ctx.strokeStyle = '#0a0e11'; ctx.lineWidth = 4; ctx.stroke();
      ctx.fillStyle = '#151c20'; ctx.fillRect(w * 0.32, h * 0.22, w * 0.36, h * 0.56);
      // 레버 암
      ctx.save();
      ctx.translate(w * 0.5, h * 0.62);
      ctx.rotate(on ? 0.9 : -0.75);
      const lg = ctx.createLinearGradient(-6, 0, 6, 0); lg.addColorStop(0, '#565e64'); lg.addColorStop(0.5, '#c3ccd2'); lg.addColorStop(1, '#4a5258');
      ctx.fillStyle = lg; roundRect(ctx, -7, -h * 0.34, 14, h * 0.34, 6); ctx.fill();
      ctx.strokeStyle = '#0e1215'; ctx.lineWidth = 2; ctx.stroke();
      glow(ctx, 0, -h * 0.34, 34, 'rgba(255,60,70,0.4)');
      const kg = ctx.createRadialGradient(-5, -h * 0.37, 2, 0, -h * 0.34, 22);
      kg.addColorStop(0, '#ff8d96'); kg.addColorStop(0.5, '#ff3348'); kg.addColorStop(1, '#8e1120');
      ctx.fillStyle = kg; ctx.beginPath(); ctx.arc(0, -h * 0.34, 20, 0, 7); ctx.fill();
      ctx.strokeStyle = '#4a0911'; ctx.lineWidth = 3; ctx.stroke();
      ctx.restore();
      ctx.fillStyle = on ? '#61ff96' : '#ffd24a'; ctx.font = 'bold 14px sans-serif'; ctx.textAlign = 'center';
      ctx.fillText(on ? 'OPEN' : 'PULL', w * 0.5, h * 0.15);
      ctx.fillStyle = '#ff5062'; ctx.font = 'bold 12px sans-serif'; ctx.fillText('R', w * 0.5, h * 0.9);
      hazard(ctx, w * 0.2, h * 0.93, w * 0.6, 8, '#d9ad2b', '#171716', 7);
    },
    conveyor(ctx, w, h) {
      // 벨트 상판
      ctx.fillStyle = '#1a2228'; roundRect(ctx, w * 0.02, h * 0.32, w * 0.96, h * 0.24, 10); ctx.fill();
      ctx.strokeStyle = '#080c0f'; ctx.lineWidth = 3; ctx.stroke();
      const bg = ctx.createLinearGradient(0, h * 0.34, 0, h * 0.52);
      bg.addColorStop(0, '#4e5a62'); bg.addColorStop(0.5, '#2a343a'); bg.addColorStop(1, '#161d21');
      ctx.fillStyle = bg; roundRect(ctx, w * 0.04, h * 0.35, w * 0.92, h * 0.16, 7); ctx.fill();
      for (let x = 16; x < w - 12; x += 22) { ctx.fillStyle = 'rgba(10,14,16,0.6)'; ctx.fillRect(x, h * 0.36, 4, h * 0.14); }
      // 롤러·프레임
      for (let i = 0; i < 6; i++) {
        const x = w * 0.08 + i * w * 0.168;
        ctx.fillStyle = '#59646b'; ctx.beginPath(); ctx.arc(x, h * 0.6, 13, 0, 7); ctx.fill();
        ctx.fillStyle = '#1c2327'; ctx.beginPath(); ctx.arc(x, h * 0.6, 6, 0, 7); ctx.fill();
      }
      hazard(ctx, w * 0.03, h * 0.58, w * 0.94, h * 0.16, '#d9ad2b', '#181816', 15);
      ctx.fillStyle = '#161c20'; ctx.fillRect(w * 0.04, h * 0.74, 8, h * 0.22); ctx.fillRect(w * 0.92, h * 0.74, 8, h * 0.22);
      // 위의 장난감 부품
      ctx.fillStyle = '#d24c42'; ctx.beginPath(); ctx.arc(w * 0.25, h * 0.32, 16, 0, 7); ctx.fill();
      ctx.fillStyle = '#f4e8cf'; ctx.beginPath(); ctx.arc(w * 0.24, h * 0.3, 4, 0, 7); ctx.fill(); ctx.beginPath(); ctx.arc(w * 0.3, h * 0.3, 4, 0, 7); ctx.fill();
      ctx.fillStyle = '#2f7bd8'; roundRect(ctx, w * 0.58, h * 0.2, 26, 30, 5); ctx.fill();
      ctx.fillStyle = '#f4e8cf'; ctx.beginPath(); ctx.arc(w * 0.61, h * 0.27, 4, 0, 7); ctx.fill(); ctx.beginPath(); ctx.arc(w * 0.66, h * 0.27, 4, 0, 7); ctx.fill();
      ctx.fillStyle = '#e7b52f'; roundRect(ctx, w * 0.82, h * 0.22, 30, 24, 4); ctx.fill();
    },
    crate(ctx, w, h) {
      const g = ctx.createLinearGradient(0, 0, 0, h);
      g.addColorStop(0, '#8b6a3d'); g.addColorStop(1, '#5a3f22');
      ctx.fillStyle = g; roundRect(ctx, w * 0.08, h * 0.1, w * 0.84, h * 0.86, 4); ctx.fill();
      ctx.strokeStyle = '#2a1c0f'; ctx.lineWidth = 3; ctx.stroke();
      ctx.strokeStyle = 'rgba(30,20,10,0.55)'; ctx.lineWidth = 2;
      ctx.beginPath(); ctx.moveTo(w * 0.08, h * 0.1); ctx.lineTo(w * 0.92, h * 0.96); ctx.moveTo(w * 0.92, h * 0.1); ctx.lineTo(w * 0.08, h * 0.96); ctx.stroke();
      ctx.strokeStyle = '#6f6a60'; ctx.lineWidth = 3; ctx.strokeRect(w * 0.08, h * 0.42, w * 0.84, h * 0.14);
      ctx.fillStyle = '#e8d8a4'; ctx.font = 'bold 19px sans-serif'; ctx.textAlign = 'center';
      ctx.fillText('TOYS', w * 0.5, h * 0.55);
      ctx.fillStyle = '#c33a34'; ctx.font = 'bold 11px sans-serif'; ctx.fillText('FRAGILE', w * 0.5, h * 0.32);
      stain(ctx, w * 0.7, h * 0.78, 22, '#3d2112', 12, 0.4);
      noiseOver(ctx, w, h, 14, 67);
    },
    shelf(ctx, w, h) {
      ctx.fillStyle = '#3b444a'; ctx.fillRect(w * 0.08, h * 0.05, 10, h * 0.92); ctx.fillRect(w * 0.86, h * 0.05, 10, h * 0.92);
      for (let i = 0; i < 4; i++) {
        const y = h * 0.1 + i * h * 0.23;
        ctx.fillStyle = '#566168'; ctx.fillRect(w * 0.06, y, w * 0.88, 10);
        ctx.fillStyle = '#1d2428'; ctx.fillRect(w * 0.06, y + 10, w * 0.88, 5);
        // 장난감 상자/인형
        const colors = ['#2f7bd8', '#d84a4a', '#e2b23a', '#3ca56b'];
        for (let k = 0; k < 3; k++) {
          const bx = w * 0.14 + k * w * 0.25, bh = h * 0.15;
          ctx.fillStyle = colors[(i + k) % 4]; roundRect(ctx, bx, y - bh, w * 0.2, bh, 5); ctx.fill();
          ctx.strokeStyle = 'rgba(0,0,0,0.4)'; ctx.lineWidth = 2; ctx.stroke();
          if ((i + k) % 2 === 0) {
            // 곰 인형 얼굴
            ctx.fillStyle = '#6a4b2a'; ctx.beginPath(); ctx.arc(bx + w * 0.1, y - bh * 0.58, bh * 0.26, 0, 7); ctx.fill();
            ctx.beginPath(); ctx.arc(bx + w * 0.065, y - bh * 0.85, bh * 0.11, 0, 7); ctx.fill();
            ctx.beginPath(); ctx.arc(bx + w * 0.135, y - bh * 0.85, bh * 0.11, 0, 7); ctx.fill();
            ctx.fillStyle = '#f2e6d0'; ctx.beginPath(); ctx.arc(bx + w * 0.085, y - bh * 0.6, 2.4, 0, 7); ctx.fill(); ctx.beginPath(); ctx.arc(bx + w * 0.115, y - bh * 0.6, 2.4, 0, 7); ctx.fill();
          } else if ((i + k) % 3 === 0) {
            // 파란 인형 얼굴
            ctx.fillStyle = '#1b56b8'; ctx.beginPath(); ctx.ellipse(bx + w * 0.1, y - bh * 0.55, bh * 0.25, bh * 0.22, 0, 0, 7); ctx.fill();
            ctx.fillStyle = '#fff'; ctx.beginPath(); ctx.arc(bx + w * 0.086, y - bh * 0.6, 3, 0, 7); ctx.fill(); ctx.beginPath(); ctx.arc(bx + w * 0.114, y - bh * 0.6, 3, 0, 7); ctx.fill();
            ctx.fillStyle = '#bd2130'; ctx.fillRect(bx + w * 0.078, y - bh * 0.44, w * 0.045, 4);
          }
        }
      }
      stain(ctx, w * 0.3, h * 0.7, 26, '#2f1c10', 21, 0.35);
      noiseOver(ctx, w, h, 12, 71);
    },
    press(ctx, w, h) {
      // 거대 장난감 프레스 기계
      ctx.fillStyle = '#313e45'; roundRect(ctx, w * 0.08, h * 0.1, w * 0.84, h * 0.86, 14); ctx.fill();
      ctx.strokeStyle = '#0c1114'; ctx.lineWidth = 5; ctx.stroke();
      ctx.fillStyle = '#1c262b'; roundRect(ctx, w * 0.2, h * 0.24, w * 0.6, h * 0.42, 8); ctx.fill();
      // 위쪽 톱니/프레스 헤드
      ctx.fillStyle = '#57656d'; roundRect(ctx, w * 0.3, h * 0.1, w * 0.4, h * 0.16, 6); ctx.fill();
      ctx.fillStyle = '#263137'; ctx.fillRect(w * 0.42, h * 0.24, w * 0.16, h * 0.28);
      // 프레스 날
      ctx.fillStyle = '#8c9aa2';
      for (let i = 0; i < 6; i++) { ctx.beginPath(); ctx.moveTo(w * 0.31 + i * w * 0.067, h * 0.52); ctx.lineTo(w * 0.345 + i * w * 0.067, h * 0.62); ctx.lineTo(w * 0.38 + i * w * 0.067, h * 0.52); ctx.closePath(); ctx.fill(); }
      // 붉은 경고등
      glow(ctx, w * 0.5, h * 0.18, 42, 'rgba(255,70,60,0.4)');
      ctx.fillStyle = '#ff4c4c'; ctx.beginPath(); ctx.arc(w * 0.5, h * 0.18, 14, 0, 7); ctx.fill();
      ctx.fillStyle = '#ffe1de'; ctx.beginPath(); ctx.arc(w * 0.47, h * 0.16, 4, 0, 7); ctx.fill();
      hazard(ctx, w * 0.08, h * 0.84, w * 0.84, h * 0.12, '#d9ad2b', '#181816', 15);
      ctx.fillStyle = '#f3e8c8'; ctx.font = 'bold 15px sans-serif'; ctx.textAlign = 'center'; ctx.fillText('TOY PRESS', w * 0.5, h * 0.79);
      // 좌우 파이프
      ctx.strokeStyle = '#6d4f2c'; ctx.lineWidth = 12;
      ctx.beginPath(); ctx.moveTo(w * 0.1, h * 0.2); ctx.quadraticCurveTo(w * 0.02, h * 0.2, w * 0.02, h * 0.5); ctx.stroke();
      ctx.beginPath(); ctx.moveTo(w * 0.9, h * 0.2); ctx.quadraticCurveTo(w * 0.98, h * 0.2, w * 0.98, h * 0.5); ctx.stroke();
      stain(ctx, w * 0.66, h * 0.68, 28, '#4a1812', 33, 0.4);
      noiseOver(ctx, w, h, 12, 73);
    },
    toyheap(ctx, w, h) {
      // 바닥에 흩어진 장난감 부품·머리
      const cols = ['#c9413b', '#2f73cc', '#e0b53a', '#48a76c', '#8a5cc7'];
      for (let i = 0; i < 8; i++) {
        const x = w * (0.1 + (i % 4) * 0.23), y = h * (0.55 + Math.floor(i / 4) * 0.24) + (i % 2) * 8;
        ctx.fillStyle = cols[i % cols.length];
        if (i % 3 === 0) { ctx.beginPath(); ctx.arc(x, y, 17, 0, 7); ctx.fill(); ctx.fillStyle = '#fff'; ctx.beginPath(); ctx.arc(x - 6, y - 3, 4, 0, 7); ctx.fill(); ctx.beginPath(); ctx.arc(x + 6, y - 3, 4, 0, 7); ctx.fill(); ctx.fillStyle = '#111'; ctx.beginPath(); ctx.arc(x - 6, y - 3, 1.6, 0, 7); ctx.fill(); ctx.beginPath(); ctx.arc(x + 6, y - 3, 1.6, 0, 7); ctx.fill(); }
        else { ctx.beginPath(); ctx.ellipse(x, y, 22, 11, i * 0.5, 0, 7); ctx.fill(); ctx.strokeStyle = 'rgba(0,0,0,0.4)'; ctx.lineWidth = 2; ctx.stroke(); }
      }
    },
    teddy(ctx, w, h) {
      // 낡은 거대 곰인형
      const g = ctx.createRadialGradient(w * 0.4, h * 0.35, 10, w * 0.5, h * 0.5, w * 0.7);
      g.addColorStop(0, '#8b6b42'); g.addColorStop(0.6, '#5c4226'); g.addColorStop(1, '#2c1e10');
      ctx.fillStyle = g;
      ctx.beginPath(); ctx.ellipse(w * 0.5, h * 0.68, w * 0.3, h * 0.28, 0, 0, 7); ctx.fill();
      ctx.beginPath(); ctx.ellipse(w * 0.22, h * 0.76, w * 0.14, h * 0.18, 0.3, 0, 7); ctx.fill();
      ctx.beginPath(); ctx.ellipse(w * 0.78, h * 0.76, w * 0.14, h * 0.18, -0.3, 0, 7); ctx.fill();
      ctx.beginPath(); ctx.arc(w * 0.5, h * 0.3, w * 0.29, 0, 7); ctx.fill();
      ctx.beginPath(); ctx.arc(w * 0.27, h * 0.12, w * 0.12, 0, 7); ctx.fill();
      ctx.beginPath(); ctx.arc(w * 0.73, h * 0.12, w * 0.12, 0, 7); ctx.fill();
      // 주둥이
      ctx.fillStyle = '#c4a77d'; ctx.beginPath(); ctx.ellipse(w * 0.5, h * 0.36, w * 0.14, h * 0.1, 0, 0, 7); ctx.fill();
      ctx.fillStyle = '#1d140c'; ctx.beginPath(); ctx.ellipse(w * 0.5, h * 0.33, 8, 6, 0, 0, 7); ctx.fill();
      // 단추 눈·꿰맨 입
      ctx.fillStyle = '#15100b';
      for (const s of [-1, 1]) {
        ctx.beginPath(); ctx.arc(w * 0.5 + s * w * 0.12, h * 0.25, 7, 0, 7); ctx.fill();
        ctx.strokeStyle = '#b9a488'; ctx.lineWidth = 2; ctx.beginPath(); ctx.moveTo(w * (0.5 + s * 0.12) - 4, h * 0.25); ctx.lineTo(w * (0.5 + s * 0.12) + 4, h * 0.25); ctx.stroke();
      }
      ctx.strokeStyle = '#1d130b'; ctx.lineWidth = 3;
      ctx.beginPath(); ctx.moveTo(w * 0.4, h * 0.4); ctx.lineTo(w * 0.5, h * 0.44); ctx.lineTo(w * 0.6, h * 0.4); ctx.stroke();
      for (let i = 0; i < 5; i++) { const x = w * (0.43 + i * 0.035); ctx.beginPath(); ctx.moveTo(x, h * 0.43); ctx.lineTo(x, h * 0.47); ctx.stroke(); }
      // 찢어진 배
      ctx.fillStyle = '#d9d2c0'; ctx.beginPath(); ctx.ellipse(w * 0.55, h * 0.7, 20, 12, 0.4, 0, 7); ctx.fill();
      noiseOver(ctx, w, h, 18, 79);
    },
    barrel(ctx, w, h) {
      const g = ctx.createLinearGradient(w * 0.1, 0, w * 0.9, 0);
      g.addColorStop(0, '#3a2a1c'); g.addColorStop(0.45, '#7b512c'); g.addColorStop(0.7, '#a16c3a'); g.addColorStop(1, '#38281a');
      ctx.fillStyle = g; roundRect(ctx, w * 0.16, h * 0.08, w * 0.68, h * 0.9, 10); ctx.fill();
      ctx.strokeStyle = '#18100a'; ctx.lineWidth = 3; ctx.stroke();
      ctx.fillStyle = '#2b2218'; ctx.fillRect(w * 0.14, h * 0.25, w * 0.72, 9); ctx.fillRect(w * 0.14, h * 0.7, w * 0.72, 9);
      hazard(ctx, w * 0.16, h * 0.42, w * 0.68, h * 0.16, '#d6a928', '#1a1917', 12);
      stain(ctx, w * 0.65, h * 0.78, 20, '#3d2413', 7, 0.45);
      noiseOver(ctx, w, h, 20, 83);
    },
    pallet(ctx, w, h) {
      ctx.fillStyle = '#5b4328'; ctx.fillRect(w * 0.04, h * 0.78, w * 0.92, h * 0.1);
      ctx.fillStyle = '#3e2d1a'; for (let i = 0; i < 4; i++) ctx.fillRect(w * (0.08 + i * 0.24), h * 0.88, w * 0.1, h * 0.1);
      ctx.fillStyle = '#7b5d37'; roundRect(ctx, w * 0.12, h * 0.36, w * 0.34, h * 0.44, 4); ctx.fill();
      ctx.fillStyle = '#c0443c'; roundRect(ctx, w * 0.5, h * 0.46, w * 0.36, h * 0.34, 4); ctx.fill();
      ctx.strokeStyle = 'rgba(0,0,0,0.4)'; ctx.lineWidth = 3; ctx.strokeRect(w * 0.12, h * 0.36, w * 0.34, h * 0.44); ctx.strokeRect(w * 0.5, h * 0.46, w * 0.36, h * 0.34);
      ctx.fillStyle = '#f1e4bf'; ctx.font = 'bold 14px sans-serif'; ctx.textAlign = 'center'; ctx.fillText('PLAY', w * 0.68, h * 0.68);
    },
    lamp(ctx, w, h) {
      ctx.fillStyle = '#2a3034'; roundRect(ctx, w * 0.06, h * 0.2, w * 0.88, h * 0.55, 6); ctx.fill();
      const g = ctx.createLinearGradient(0, h * 0.3, 0, h * 0.62);
      g.addColorStop(0, '#fffbe8'); g.addColorStop(0.5, '#ffe9a8'); g.addColorStop(1, '#d7b765');
      ctx.fillStyle = g; roundRect(ctx, w * 0.14, h * 0.32, w * 0.72, h * 0.3, 4); ctx.fill();
      glow(ctx, w * 0.5, h * 0.48, w * 0.5, 'rgba(255,235,170,0.45)');
    },
    fan(ctx, w, h) {
      ctx.fillStyle = '#283237'; roundRect(ctx, w * 0.08, h * 0.08, w * 0.84, h * 0.84, 8); ctx.fill();
      ctx.strokeStyle = '#0d1215'; ctx.lineWidth = 4; ctx.stroke();
      ctx.fillStyle = '#0c1215'; ctx.beginPath(); ctx.arc(w * 0.5, h * 0.5, w * 0.3, 0, 7); ctx.fill();
      ctx.strokeStyle = '#7a878e'; ctx.lineWidth = 4;
      for (let i = 0; i < 4; i++) {
        const a = i * Math.PI / 2 + 0.4;
        ctx.beginPath(); ctx.moveTo(w * 0.5, h * 0.5);
        ctx.quadraticCurveTo(w * 0.5 + Math.cos(a) * w * 0.24, h * 0.5 + Math.sin(a) * h * 0.24, w * 0.5 + Math.cos(a + 0.7) * w * 0.24, h * 0.5 + Math.sin(a + 0.7) * h * 0.24); ctx.stroke();
      }
      ctx.fillStyle = '#aeb8bd'; for (let i = 0; i < 5; i++) ctx.fillRect(w * 0.16, h * (0.24 + i * 0.13), w * 0.68, 3);
      ctx.fillStyle = '#ff5a4d'; ctx.beginPath(); ctx.arc(w * 0.85, h * 0.15, 4, 0, 7); ctx.fill();
    },
    ventgate(ctx, w, h) {
      ctx.fillStyle = '#2d383e'; roundRect(ctx, w * 0.04, h * 0.04, w * 0.92, h * 0.92, 6); ctx.fill();
      ctx.strokeStyle = '#0b1013'; ctx.lineWidth = 5; ctx.stroke();
      hazard(ctx, w * 0.04, h * 0.06, w * 0.92, h * 0.14, '#d9ad2b', '#181816', 15);
      hazard(ctx, w * 0.04, h * 0.82, w * 0.92, h * 0.12, '#d9ad2b', '#181816', 15);
      for (let y = h * 0.26; y < h * 0.78; y += h * 0.085) {
        ctx.fillStyle = '#0a0f12'; ctx.fillRect(w * 0.16, y, w * 0.68, h * 0.045);
        ctx.fillStyle = 'rgba(180,210,220,0.16)'; ctx.fillRect(w * 0.16, y, w * 0.68, 2);
      }
      ctx.fillStyle = '#ff5046'; ctx.beginPath(); ctx.arc(w * 0.5, h * 0.5, 10, 0, 7); ctx.fill();
      ctx.fillStyle = '#3a0d0a'; ctx.font = 'bold 16px sans-serif'; ctx.textAlign = 'center'; ctx.fillText('VENT', w * 0.5, h * 0.95);
      noiseOver(ctx, w, h, 14, 89);
    },
    exitshutter(ctx, w, h, opts) {
      const open = opts.indexOf('open') >= 0;
      if (open) {
        // 열린 셔터: 위로 말린 셔터와 초록빛 출구
        const g = ctx.createLinearGradient(0, h * 0.1, 0, h);
        g.addColorStop(0, '#0b2a1a'); g.addColorStop(0.6, '#2f8d56'); g.addColorStop(1, '#c8f7d8');
        ctx.fillStyle = g; ctx.fillRect(w * 0.12, h * 0.18, w * 0.76, h * 0.82);
        ctx.strokeStyle = '#0b1013'; ctx.lineWidth = 6; ctx.strokeRect(w * 0.12, h * 0.18, w * 0.76, h * 0.82);
        // 말려 올라간 셔터
        ctx.fillStyle = '#6e6a5d'; roundRect(ctx, w * 0.08, 0, w * 0.84, h * 0.2, 8); ctx.fill();
        ctx.strokeStyle = '#1a1a17'; ctx.lineWidth = 4; ctx.stroke();
        for (let y = 10; y < h * 0.18; y += 9) { ctx.fillStyle = 'rgba(0,0,0,0.3)'; ctx.fillRect(w * 0.1, y, w * 0.8, 3); }
        hazard(ctx, w * 0.08, h * 0.17, w * 0.84, h * 0.035, '#d9ad2b', '#181816', 12);
        ctx.fillStyle = '#eafff0'; ctx.font = 'bold 26px sans-serif'; ctx.textAlign = 'center';
        ctx.fillText('EXIT', w * 0.5, h * 0.44);
        ctx.font = 'bold 14px sans-serif'; ctx.fillText('OPEN', w * 0.5, h * 0.54);
        glow(ctx, w * 0.5, h * 0.6, w * 0.45, 'rgba(130,255,180,0.45)');
      } else {
        ctx.fillStyle = '#565349'; roundRect(ctx, w * 0.07, h * 0.04, w * 0.86, h * 0.94, 5); ctx.fill();
        ctx.strokeStyle = '#0d0f0f'; ctx.lineWidth = 6; ctx.stroke();
        for (let y = 12; y < h * 0.9; y += 14) {
          ctx.fillStyle = y % 28 < 14 ? '#797466' : '#4a473f';
          ctx.fillRect(w * 0.1, y, w * 0.8, 10);
          ctx.fillStyle = 'rgba(255,245,215,0.1)'; ctx.fillRect(w * 0.1, y, w * 0.8, 2);
          ctx.fillStyle = 'rgba(0,0,0,0.25)'; ctx.fillRect(w * 0.1, y + 10, w * 0.8, 3);
        }
        hazard(ctx, w * 0.07, h * 0.84, w * 0.86, h * 0.12, '#d9ad2b', '#181816', 16);
        ctx.fillStyle = '#1a1915'; roundRect(ctx, w * 0.3, h * 0.3, w * 0.4, h * 0.16, 4); ctx.fill();
        ctx.fillStyle = '#ff4e44'; ctx.font = 'bold 26px sans-serif'; ctx.textAlign = 'center'; ctx.fillText('EXIT', w * 0.5, h * 0.42);
        stain(ctx, w * 0.7, h * 0.6, 30, '#6f2e19', 97, 0.36);
        noiseOver(ctx, w, h, 16, 97);
      }
    },
    ventdoor(ctx, w, h) {
      ctx.fillStyle = '#3b4447'; roundRect(ctx, w * 0.05, h * 0.06, w * 0.9, h * 0.88, 6); ctx.fill();
      ctx.strokeStyle = '#0b0f11'; ctx.lineWidth = 5; ctx.stroke();
      for (let x = w * 0.18; x < w * 0.86; x += w * 0.15) {
        ctx.fillStyle = '#151d20'; ctx.fillRect(x, h * 0.16, w * 0.055, h * 0.7);
        ctx.fillStyle = 'rgba(150,190,200,0.2)'; ctx.fillRect(x, h * 0.16, w * 0.015, h * 0.7);
      }
      hazard(ctx, w * 0.05, h * 0.06, w * 0.9, h * 0.1, '#d9ad2b', '#181816', 12);
      ctx.fillStyle = '#ff5046'; ctx.beginPath(); ctx.arc(w * 0.5, h * 0.5, 8, 0, 7); ctx.fill();
      noiseOver(ctx, w, h, 12, 101);
    },
    beacon(ctx, w, h) {
      glow(ctx, w * 0.5, h * 0.5, w * 0.48, 'rgba(255,220,90,0.55)');
      ctx.save(); ctx.translate(w * 0.5, h * 0.5); ctx.rotate(Math.PI / 4);
      ctx.fillStyle = '#ffe37a'; ctx.fillRect(-w * 0.18, -h * 0.18, w * 0.36, h * 0.36);
      ctx.strokeStyle = '#fff7d2'; ctx.lineWidth = 4; ctx.strokeRect(-w * 0.18, -h * 0.18, w * 0.36, h * 0.36);
      ctx.restore();
    },
    poster(ctx, w, h) {
      ctx.save();
      ctx.scale(w / 128, h / 128);
      if (painters.poster) painters.poster(ctx, 128);
      ctx.restore();
      ctx.strokeStyle = '#241a10'; ctx.lineWidth = 4; ctx.strokeRect(2, 2, w - 4, h - 4);
    },
    chains(ctx, w, h) {
      ctx.strokeStyle = '#272d30'; ctx.lineWidth = 6;
      for (let i = 0; i < 3; i++) {
        const x = w * (0.2 + i * 0.3);
        ctx.beginPath(); ctx.moveTo(x, 0); ctx.lineTo(x + (i - 1) * 5, h * 0.9); ctx.stroke();
        ctx.strokeStyle = '#555f63'; ctx.lineWidth = 2;
        ctx.beginPath(); ctx.moveTo(x - 2, 0); ctx.lineTo(x + (i - 1) * 5 - 2, h * 0.9); ctx.stroke();
        ctx.strokeStyle = '#272d30'; ctx.lineWidth = 6;
        ctx.fillStyle = '#3c454a'; ctx.beginPath(); ctx.moveTo(x + (i - 1) * 5 - 12, h * 0.86); ctx.lineTo(x + (i - 1) * 5 + 12, h * 0.86); ctx.lineTo(x + (i - 1) * 5 + 7, h); ctx.lineTo(x + (i - 1) * 5 - 7, h); ctx.closePath(); ctx.fill();
      }
    },
    handprint(ctx, w, h) {
      ctx.save(); ctx.globalAlpha = 0.8; ctx.fillStyle = '#8b1c17';
      ctx.beginPath(); ctx.ellipse(w * 0.5, h * 0.64, w * 0.2, h * 0.2, 0, 0, 7); ctx.fill();
      for (let i = 0; i < 4; i++) { ctx.beginPath(); ctx.ellipse(w * 0.32 + i * w * 0.12, h * 0.38 - (i === 1 || i === 2 ? h * 0.1 : 0), w * 0.055, h * 0.18, 0, 0, 7); ctx.fill(); }
      ctx.restore();
      // 아래로 흐르는 자국
      ctx.fillStyle = 'rgba(139,28,23,0.55)'; ctx.fillRect(w * 0.46, h * 0.8, w * 0.05, h * 0.18);
    },
    pedestal(ctx, w, h) {
      // [고증] 동상이 사라진 빈 받침대
      const pg = ctx.createLinearGradient(0, h - 96, 0, h);
      pg.addColorStop(0, '#5f5644'); pg.addColorStop(1, '#2c271e');
      ctx.fillStyle = pg; roundRect(ctx, w * 0.14, h - 92, w * 0.72, 86, 8); ctx.fill();
      ctx.strokeStyle = '#17130e'; ctx.lineWidth = 4; ctx.stroke();
      ctx.fillStyle = 'rgba(0,0,0,0.55)'; ctx.beginPath(); ctx.ellipse(w * 0.5, h - 92, w * 0.3, 9, 0, 0, 7); ctx.fill();
      ctx.fillStyle = '#c9a848'; ctx.font = 'bold 20px sans-serif'; ctx.textAlign = 'center';
      ctx.fillText('PLAYTIME', w * 0.5, h - 40);
      ctx.fillStyle = '#8d7a42'; ctx.font = '11px sans-serif'; ctx.fillText('SINCE 1930', w * 0.5, h - 20);
      // 사라진 자리의 흔적
      ctx.fillStyle = 'rgba(8,12,20,0.5)';
      ctx.beginPath(); ctx.ellipse(w * 0.4, h - 98, 14, 5, 0.2, 0, 7); ctx.fill();
      ctx.beginPath(); ctx.ellipse(w * 0.6, h - 103, 14, 5, -0.1, 0, 7); ctx.fill();
      stain(ctx, w * 0.66, h * 0.55, 20, '#0a1526', 5, 0.25);
    },
    part(ctx, w, h, opts) {
      const pid = opts[1] || 'R';
      const on = opts[2] === 'on';
      const col = pid === 'R' ? '#ff3a4e' : pid === 'Y' ? '#ffd23e' : '#3b8bff';
      const dk = pid === 'R' ? '#640d1a' : pid === 'Y' ? '#6e560c' : '#0d2b6e';
      ctx.fillStyle = '#20292f'; roundRect(ctx, w * 0.1, h * 0.3, w * 0.8, h * 0.62, 6); ctx.fill();
      ctx.strokeStyle = '#0a0f12'; ctx.lineWidth = 3; ctx.stroke();
      ctx.fillStyle = '#6b7a82'; ctx.fillRect(w * 0.16, h * 0.24, w * 0.68, 7);
      if (on) glow(ctx, w * 0.5, h * 0.56, w * 0.62, col);
      ctx.fillStyle = dk; ctx.beginPath(); ctx.arc(w * 0.5, h * 0.56, w * 0.25, 0, 7); ctx.fill();
      ctx.fillStyle = on ? '#ffffff' : col; ctx.beginPath(); ctx.arc(w * 0.5, h * 0.56, w * 0.18, 0, 7); ctx.fill();
      ctx.strokeStyle = col; ctx.lineWidth = 4; ctx.beginPath(); ctx.arc(w * 0.5, h * 0.56, w * 0.27, 0, 7); ctx.stroke();
      ctx.fillStyle = '#f4f0dc'; ctx.font = 'bold 11px sans-serif'; ctx.textAlign = 'center';
      ctx.fillText(pid === 'R' ? 'R' : pid === 'B' ? 'L' : 'L/R', w * 0.5, h * 0.99);
    },
    codemonitor(ctx, w, h, opts) {
      const seq = (opts[1] || 'BYR').split('');
      const idx = +(opts[2] || 0);
      const done = opts[3] === '1';
      const COL = { R: '#ff4a5e', Y: '#ffd23e', B: '#4aa0ff' };
      ctx.fillStyle = '#0a1016'; roundRect(ctx, 0, 0, w, h, 8); ctx.fill();
      ctx.strokeStyle = '#c8a12a'; ctx.lineWidth = 4; ctx.strokeRect(3, 3, w - 6, h - 6);
      ctx.fillStyle = '#e9d9a6'; ctx.font = 'bold 15px sans-serif'; ctx.textAlign = 'center';
      ctx.fillText('MAKE-A-FRIEND · 색상 코드', w * 0.5, h * 0.2);
      for (let i = 0; i < 3; i++) {
        const x = w * (0.26 + i * 0.24), y = h * 0.55, lit = done || i < idx;
        ctx.beginPath(); ctx.arc(x, y, w * 0.075, 0, 7);
        ctx.fillStyle = '#16222a'; ctx.fill();
        ctx.lineWidth = 4; ctx.strokeStyle = COL[seq[i]] || '#888'; ctx.stroke();
        if (lit) { ctx.fillStyle = COL[seq[i]]; ctx.beginPath(); ctx.arc(x, y, w * 0.075 - 3, 0, 7); ctx.fill(); ctx.fillStyle = '#fff'; ctx.font = 'bold 15px sans-serif'; ctx.fillText('✓', x, y + 5); }
        else if (i === idx) { ctx.strokeStyle = '#ffffff'; ctx.lineWidth = 2; ctx.beginPath(); ctx.arc(x, y, w * 0.095, 0, 7); ctx.stroke(); }
        if (i < 2) { ctx.fillStyle = '#c8a12a'; ctx.font = 'bold 16px sans-serif'; ctx.fillText('→', x + w * 0.12, y + 5); }
      }
      ctx.fillStyle = done ? '#7dffb0' : '#8fa6b4'; ctx.font = 'bold 12px sans-serif';
      ctx.fillText(done ? 'CODE OK — 레버를 당겨라!' : '순서대로 부품을 연결', w * 0.5, h * 0.9);
    },
    makelever(ctx, w, h, opts) {
      const state = opts[1] || 'off';
      const done = state === 'on', ready = state === 'ready';
      ctx.fillStyle = '#20292f'; roundRect(ctx, w * 0.22, h * 0.1, w * 0.56, h * 0.86, 6); ctx.fill();
      ctx.strokeStyle = '#0a0f12'; ctx.lineWidth = 3; ctx.stroke();
      hazard(ctx, w * 0.22, h * 0.86, w * 0.56, h * 0.12, '#d9ad2b', '#181816', 8);
      ctx.fillStyle = done ? '#61ff96' : ready ? '#ffb347' : '#ff4a44';
      if (ready || done) glow(ctx, w * 0.5, h * 0.3, 26, done ? 'rgba(110,255,160,0.4)' : 'rgba(255,190,80,0.4)');
      ctx.beginPath(); ctx.arc(w * 0.5, h * 0.3, 5, 0, 7); ctx.fill();
      ctx.save(); ctx.translate(w * 0.5, h * 0.54); ctx.rotate(done ? 0.9 : -0.7);
      const lg = ctx.createLinearGradient(-5, 0, 5, 0); lg.addColorStop(0, '#565e64'); lg.addColorStop(0.5, '#c3ccd2'); lg.addColorStop(1, '#4a5258');
      ctx.fillStyle = lg; roundRect(ctx, -5, -h * 0.34, 10, h * 0.34, 5); ctx.fill();
      const kg = ctx.createRadialGradient(-4, -h * 0.37, 1, 0, -h * 0.34, 14); kg.addColorStop(0, '#ff8d96'); kg.addColorStop(0.5, '#ff3348'); kg.addColorStop(1, '#8e1120');
      ctx.fillStyle = kg; ctx.beginPath(); ctx.arc(0, -h * 0.34, 13, 0, 7); ctx.fill();
      ctx.restore();
      ctx.fillStyle = '#f4f0dc'; ctx.font = 'bold 10px sans-serif'; ctx.textAlign = 'center';
      ctx.fillText('R', w * 0.5, h * 0.84);
    },
    dropcrate(ctx, w, h) {
      // 천장에 매달린 철제 상자 (추격 클라이맥스에서 떨어짐)
      ctx.fillStyle = '#2b343a'; roundRect(ctx, w * 0.06, h * 0.1, w * 0.88, h * 0.82, 4); ctx.fill();
      ctx.strokeStyle = '#0a0e11'; ctx.lineWidth = 4; ctx.stroke();
      for (let i = 0; i < 4; i++) { ctx.fillStyle = '#546169'; ctx.fillRect(w * 0.1, h * (0.2 + i * 0.17), w * 0.8, 5); }
      hazard(ctx, w * 0.06, h * 0.42, w * 0.88, h * 0.14, '#e0b530', '#181816', 12);
      ctx.strokeStyle = '#8b979e'; ctx.lineWidth = 3;
      ctx.beginPath(); ctx.moveTo(w * 0.26, 0); ctx.lineTo(w * 0.26, h * 0.12); ctx.moveTo(w * 0.74, 0); ctx.lineTo(w * 0.74, h * 0.12); ctx.stroke();
      glow(ctx, w * 0.5, h * 0.5, w * 0.5, 'rgba(255,140,70,0.3)');
      ctx.fillStyle = '#ffb15a'; ctx.font = 'bold 13px sans-serif'; ctx.textAlign = 'center'; ctx.fillText('중량물', w * 0.5, h * 0.76);
      noiseOver(ctx, w, h, 16, 133);
    },
    toy(ctx, w, h) {
      glow(ctx, w * 0.5, h * 0.42, w * 0.55, 'rgba(130,200,255,0.42)');
      ctx.fillStyle = '#d9822a'; roundRect(ctx, w * 0.16, h * 0.52, w * 0.68, h * 0.4, 5); ctx.fill();
      ctx.strokeStyle = '#5a3410'; ctx.lineWidth = 3; ctx.stroke();
      ctx.fillStyle = '#ffd23e'; ctx.fillRect(w * 0.16, h * 0.52, w * 0.68, 7);
      ctx.fillStyle = '#2f6fd6'; ctx.beginPath(); ctx.arc(w * 0.5, h * 0.36, w * 0.24, 0, 7); ctx.fill();
      for (const s of [-1, 1]) { ctx.beginPath(); ctx.arc(w * 0.5 + s * w * 0.19, h * 0.17, w * 0.085, 0, 7); ctx.fill(); }
      for (const s of [-1, 1]) {
        ctx.fillStyle = '#fff'; ctx.beginPath(); ctx.arc(w * 0.5 + s * w * 0.085, h * 0.34, w * 0.045, 0, 7); ctx.fill();
        ctx.fillStyle = '#111'; ctx.beginPath(); ctx.arc(w * 0.5 + s * w * 0.085, h * 0.34, w * 0.02, 0, 7); ctx.fill();
      }
      ctx.fillStyle = '#8fc6ff'; ctx.beginPath(); ctx.ellipse(w * 0.5, h * 0.43, w * 0.1, w * 0.07, 0, 0, 7); ctx.fill();
      ctx.fillStyle = '#12203a'; ctx.beginPath(); ctx.arc(w * 0.5, h * 0.41, w * 0.03, 0, 7); ctx.fill();
      ctx.fillStyle = '#f4f0dc'; ctx.font = 'bold 11px sans-serif'; ctx.textAlign = 'center'; ctx.fillText('FRIEND', w * 0.5, h * 0.86);
    },
    peek(ctx, w, h) {
      // [고증] 어둠 속에서 먼저 빛나는 붉은 눈 + 모퉁이를 감싸 쥔 긴 팔
      ctx.save();
      ctx.fillStyle = 'rgba(4,10,24,0.92)';
      ctx.beginPath(); ctx.ellipse(w * 0.56, h * 0.62, w * 0.26, h * 0.3, 0, 0, 7); ctx.fill();
      ctx.beginPath(); ctx.ellipse(w * 0.54, h * 0.26, w * 0.22, h * 0.16, 0, 0, 7); ctx.fill();
      ctx.globalCompositeOperation = 'lighter';
      for (const s of [-1, 1]) {
        const ex = w * 0.54 + s * w * 0.09, ey = h * 0.25;
        const g = ctx.createRadialGradient(ex, ey, 1, ex, ey, w * 0.2);
        g.addColorStop(0, 'rgba(255,90,60,0.95)'); g.addColorStop(0.35, 'rgba(255,50,30,0.5)'); g.addColorStop(1, 'rgba(255,0,0,0)');
        ctx.fillStyle = g; ctx.beginPath(); ctx.arc(ex, ey, w * 0.2, 0, 7); ctx.fill();
        ctx.fillStyle = '#ffb090'; ctx.beginPath(); ctx.ellipse(ex, ey, w * 0.035, w * 0.022, 0, 0, 7); ctx.fill();
      }
      ctx.globalCompositeOperation = 'source-over';
      ctx.strokeStyle = '#2f6fd6'; ctx.lineWidth = w * 0.11; ctx.lineCap = 'round';
      ctx.beginPath(); ctx.moveTo(w * 0.2, h * 0.68); ctx.quadraticCurveTo(w * 0.06, h * 0.52, w * 0.13, h * 0.42); ctx.stroke();
      ctx.strokeStyle = '#4f8ff0'; ctx.lineWidth = w * 0.055;
      ctx.beginPath(); ctx.moveTo(w * 0.2, h * 0.68); ctx.quadraticCurveTo(w * 0.06, h * 0.52, w * 0.13, h * 0.42); ctx.stroke();
      const hx = w * 0.14, hy = h * 0.42;
      ctx.fillStyle = '#2456b0'; ctx.beginPath(); ctx.arc(hx, hy, w * 0.085, 0, 7); ctx.fill();
      ctx.strokeStyle = '#1b3f86'; ctx.lineWidth = w * 0.04;
      for (let i = -1; i <= 1; i++) { ctx.beginPath(); ctx.moveTo(hx + i * w * 0.05, hy + w * 0.04); ctx.lineTo(hx + i * w * 0.05 + w * 0.02, hy + w * 0.15); ctx.stroke(); }
      ctx.restore();
    },
    /* ================= [v4] 챕터 1 소품 ================= */
    desk(ctx, w, h) {
      const g = ctx.createLinearGradient(0, h * 0.2, 0, h);
      g.addColorStop(0, '#8d6a3f'); g.addColorStop(1, '#3a2917');
      ctx.fillStyle = '#4a3520'; roundRect(ctx, w * 0.03, h * 0.24, w * 0.94, h * 0.74, 4); ctx.fill();
      ctx.fillStyle = g; roundRect(ctx, w * 0.01, h * 0.18, w * 0.98, h * 0.14, 3); ctx.fill();
      ctx.strokeStyle = '#221608'; ctx.lineWidth = 3; ctx.stroke();
      for (let i = 0; i < 3; i++) { ctx.fillStyle = '#5d4227'; roundRect(ctx, w * (0.08 + i * 0.31), h * 0.42, w * 0.26, h * 0.42, 3); ctx.fill(); ctx.strokeStyle = '#2a1c0d'; ctx.lineWidth = 1.6; ctx.stroke(); }
      ctx.fillStyle = '#c9a94a'; roundRect(ctx, w * 0.34, h * 0.30, w * 0.32, h * 0.06, 2); ctx.fill();
      noiseOver(ctx, w, h, 10, 211);
    },
    logowall(ctx, w, h) {
      ctx.fillStyle = '#111a22'; ctx.fillRect(0, 0, w, h);
      ctx.strokeStyle = '#c8a12a'; ctx.lineWidth = Math.max(3, w * 0.014); ctx.strokeRect(w * 0.03, h * 0.06, w * 0.94, h * 0.88);
      ctx.fillStyle = '#f0dfa8'; ctx.font = `bold ${Math.round(w * 0.125)}px Pretendard, sans-serif`; ctx.textAlign = 'center';
      ctx.fillText('PLAYTIME', w * 0.5, h * 0.44);
      ctx.fillStyle = '#8fb3c4'; ctx.font = `${Math.round(w * 0.052)}px Pretendard, sans-serif`;
      ctx.fillText('TOY FACTORY · EST. 1994', w * 0.5, h * 0.64);
      ctx.fillStyle = '#c8a12a'; ctx.fillRect(w * 0.24, h * 0.74, w * 0.52, Math.max(2, h * 0.02));
      glow(ctx, w * 0.5, h * 0.4, w * 0.5, 'rgba(255,210,140,0.12)');
    },
    vhs(ctx, w, h) {
      ctx.fillStyle = '#262d33'; roundRect(ctx, w * 0.06, h * 0.18, w * 0.62, h * 0.7, 4); ctx.fill();
      ctx.strokeStyle = '#0b0f12'; ctx.lineWidth = 2.5; ctx.stroke();
      ctx.fillStyle = '#2a6a8a'; roundRect(ctx, w * 0.11, h * 0.26, w * 0.52, h * 0.48, 3); ctx.fill();
      glow(ctx, w * 0.37, h * 0.5, w * 0.32, 'rgba(90,200,255,0.3)');
      ctx.fillStyle = '#1a1c1f'; roundRect(ctx, w * 0.66, h * 0.72, w * 0.28, h * 0.14, 2); ctx.fill();
      ctx.fillStyle = '#c9a94a'; ctx.fillRect(w * 0.69, h * 0.75, w * 0.1, h * 0.03);
    },
    banner(ctx, w, h) {
      ctx.fillStyle = '#8f2230'; ctx.fillRect(w * 0.04, h * 0.12, w * 0.92, h * 0.76);
      ctx.fillStyle = 'rgba(0,0,0,0.22)'; ctx.fillRect(w * 0.04, h * 0.7, w * 0.92, h * 0.18);
      ctx.fillStyle = '#f4dfa8'; ctx.font = `bold ${Math.round(w * 0.12)}px Pretendard, sans-serif`; ctx.textAlign = 'center';
      ctx.fillText('MAKE A FRIEND', w * 0.5, h * 0.46);
      ctx.fillStyle = '#e8b8b8'; ctx.font = `${Math.round(w * 0.055)}px Pretendard, sans-serif`;
      ctx.fillText('TODAY IS THE DAY', w * 0.5, h * 0.68);
      ctx.strokeStyle = '#2a2a2a'; ctx.lineWidth = Math.max(3, h * 0.06);
      ctx.beginPath(); ctx.moveTo(w * 0.02, h * 0.1); ctx.lineTo(w * 0.98, h * 0.1); ctx.stroke();
    },
    handstand(ctx, w, h) {
      ctx.fillStyle = '#2c3438'; ctx.beginPath(); ctx.ellipse(w * 0.5, h * 0.97, w * 0.42, h * 0.05, 0, 0, 7); ctx.fill();
      ctx.fillStyle = '#59636a'; ctx.fillRect(w * 0.44, h * 0.3, w * 0.12, h * 0.66);
      ctx.fillStyle = '#3a4348'; ctx.fillRect(w * 0.3, h * 0.93, w * 0.4, h * 0.06);
      ctx.fillStyle = '#c8bda6'; ctx.beginPath(); ctx.ellipse(w * 0.5, h * 0.26, w * 0.13, h * 0.1, 0, 0, 7); ctx.fill();
    },
    handpickup(ctx, w, h, opts) {
      const blue = (opts[1] || 'blue') !== 'red';
      const taken = opts.indexOf('taken') >= 0;
      const base = blue ? '#3b8bff' : '#e0424e';
      const dark = blue ? '#1b4fa8' : '#8e1c2c';
      if (taken) return;
      glow(ctx, w * 0.5, h * 0.5, w * 0.62, blue ? 'rgba(90,160,255,0.42)' : 'rgba(255,110,130,0.42)');
      // 장갑 손
      ctx.fillStyle = base;
      ctx.beginPath(); ctx.ellipse(w * 0.5, h * 0.58, w * 0.24, h * 0.24, 0, 0, 7); ctx.fill();
      ctx.strokeStyle = dark; ctx.lineWidth = 2.5; ctx.stroke();
      for (let i = 0; i < 4; i++) {
        ctx.fillStyle = base;
        ctx.beginPath(); ctx.ellipse(w * (0.33 + i * 0.115), h * (0.3 + (i % 2) * 0.03), w * 0.052, h * 0.14, 0, 0, 7); ctx.fill();
        ctx.strokeStyle = dark; ctx.lineWidth = 2; ctx.stroke();
      }
      ctx.fillStyle = base; ctx.beginPath(); ctx.ellipse(w * 0.76, h * 0.5, w * 0.055, h * 0.12, -0.7, 0, 7); ctx.fill();
      ctx.fillStyle = '#2c3438'; roundRect(ctx, w * 0.36, h * 0.78, w * 0.28, h * 0.12, 3); ctx.fill();
      ctx.fillStyle = '#f4f0dc'; ctx.font = `bold ${Math.round(w * 0.26)}px Pretendard, sans-serif`; ctx.textAlign = 'center';
      ctx.fillText('L', w * 0.18, h * 0.94);
      if (!blue) ctx.fillText('R', w * 0.18, h * 0.94);
    },
    grabposter(ctx, w, h) {
      ctx.fillStyle = '#e8e2d2'; ctx.fillRect(0, 0, w, h);
      ctx.fillStyle = '#1e3f7a'; ctx.fillRect(0, 0, w, h * 0.17);
      ctx.fillStyle = '#f4ecc8'; ctx.font = `bold ${Math.round(w * 0.13)}px Pretendard, sans-serif`; ctx.textAlign = 'center';
      ctx.fillText('GRAB PACK', w * 0.5, h * 0.12);
      ctx.fillStyle = '#2a2a2a'; ctx.font = `${Math.round(w * 0.082)}px Pretendard, sans-serif`;
      ctx.fillText('왼손(파랑) = 당기기', w * 0.5, h * 0.32);
      ctx.fillText('오른손(빨강) = 중량물', w * 0.5, h * 0.44);
      ctx.strokeStyle = '#1e3f7a'; ctx.lineWidth = 3; ctx.beginPath(); ctx.arc(w * 0.5, h * 0.68, w * 0.17, 0, 7); ctx.stroke();
      ctx.fillStyle = '#3b8bff'; ctx.beginPath(); ctx.arc(w * 0.42, h * 0.64, w * 0.06, 0, 7); ctx.fill();
      ctx.fillStyle = '#e0424e'; ctx.beginPath(); ctx.arc(w * 0.58, h * 0.72, w * 0.06, 0, 7); ctx.fill();
      ctx.fillStyle = '#2a2a2a'; ctx.font = `${Math.round(w * 0.062)}px Pretendard, sans-serif`; ctx.fillText('전원을 끄지 마시오', w * 0.5, h * 0.94);
    },
    codepanel(ctx, w, h, opts) {
      const seq = opts[1] || 'RYB';
      const idx = parseInt(opts[2] || '0', 10) || 0;
      const open = String(opts[3]) === '1';
      const cols = { R: '#e0424e', Y: '#e8c945', B: '#3b7fe8' };
      ctx.fillStyle = '#242c31'; roundRect(ctx, w * 0.02, h * 0.06, w * 0.96, h * 0.88, 5); ctx.fill();
      ctx.strokeStyle = '#0a0e11'; ctx.lineWidth = 3; ctx.stroke();
      hazard(ctx, w * 0.02, h * 0.06, w * 0.96, h * 0.1, '#d6a928', '#181816', 12);
      ctx.fillStyle = open ? '#0c3a24' : '#122b3a'; roundRect(ctx, w * 0.14, h * 0.24, w * 0.72, h * 0.28, 3); ctx.fill();
      ctx.fillStyle = open ? '#6dffa8' : '#7fd0ff'; ctx.font = `bold ${Math.round(h * 0.16)}px Pretendard, sans-serif`; ctx.textAlign = 'center';
      ctx.fillText(open ? 'OPEN' : `${idx}/3`, w * 0.5, h * 0.44);
      for (let i = 0; i < 3; i++) {
        const c = cols[seq[i]] || '#888';
        ctx.fillStyle = i < idx || open ? c : 'rgba(120,130,140,0.5)';
        ctx.beginPath(); ctx.arc(w * (0.26 + i * 0.24), h * 0.68, w * 0.055, 0, 7); ctx.fill();
        if (i < idx || open) glow(ctx, w * (0.26 + i * 0.24), h * 0.68, w * 0.12, 'rgba(255,255,255,0.25)');
      }
      ctx.fillStyle = '#9fb4c0'; ctx.font = `${Math.round(h * 0.09)}px Pretendard, sans-serif`;
      ctx.fillText('SECURITY CODE', w * 0.5, h * 0.85);
    },
    codebtn(ctx, w, h, opts) {
      const c = ({ R: '#e0424e', Y: '#e8c945', B: '#3b7fe8' })[opts[1]] || '#888';
      const on = opts[2] === 'on';
      if (on) glow(ctx, w * 0.5, h * 0.5, w * 0.62, 'rgba(255,255,255,0.3)');
      ctx.fillStyle = on ? c : 'rgba(90,100,108,0.9)';
      ctx.beginPath(); ctx.arc(w * 0.5, h * 0.46, w * 0.34, 0, 7); ctx.fill();
      ctx.strokeStyle = '#1b2226'; ctx.lineWidth = 2; ctx.stroke();
      ctx.fillStyle = 'rgba(255,255,255,0.28)';
      ctx.beginPath(); ctx.arc(w * 0.42, h * 0.36, w * 0.1, 0, 7); ctx.fill();
    },
    traindisplay(ctx, w, h, opts) {
      const seq = opts[1] || 'RYB';
      const cols = { R: '#e0424e', Y: '#e8c945', B: '#3b7fe8' };
      ctx.fillStyle = '#5d4227'; roundRect(ctx, w * 0.02, h * 0.66, w * 0.96, h * 0.32, 3); ctx.fill();
      ctx.strokeStyle = '#2a1c0d'; ctx.lineWidth = 2; ctx.stroke();
      for (let i = 0; i < 3; i++) {
        const bx = w * (0.1 + i * 0.29), by = h * 0.3;
        const c = cols[seq[i]] || '#888';
        ctx.fillStyle = c; roundRect(ctx, bx, by, w * 0.25, h * 0.34, 3); ctx.fill();
        ctx.strokeStyle = 'rgba(0,0,0,0.45)'; ctx.lineWidth = 2; ctx.stroke();
        ctx.fillStyle = '#2c3438'; roundRect(ctx, bx, by - h * 0.09, w * 0.25, h * 0.1, 2); ctx.fill();
        ctx.fillStyle = '#1a1e21';
        ctx.beginPath(); ctx.arc(bx + w * 0.06, by + h * 0.36, h * 0.05, 0, 7); ctx.fill();
        ctx.beginPath(); ctx.arc(bx + w * 0.19, by + h * 0.36, h * 0.05, 0, 7); ctx.fill();
        glow(ctx, bx + w * 0.12, by + h * 0.16, w * 0.16, 'rgba(255,255,255,0.14)');
      }
      ctx.fillStyle = '#f4e8c8'; ctx.font = `bold ${Math.round(h * 0.13)}px Pretendard, sans-serif`; ctx.textAlign = 'center';
      ctx.fillText('TOY TRAIN', w * 0.5, h * 0.95);
    },
    secconsole(ctx, w, h) {
      ctx.fillStyle = '#2c3438'; roundRect(ctx, w * 0.03, h * 0.52, w * 0.94, h * 0.44, 4); ctx.fill();
      ctx.strokeStyle = '#0a0e11'; ctx.lineWidth = 3; ctx.stroke();
      for (let i = 0; i < 3; i++) {
        const sx = w * (0.08 + i * 0.3);
        ctx.fillStyle = '#1d4a52'; roundRect(ctx, sx, h * 0.2, w * 0.24, h * 0.3, 2); ctx.fill();
        glow(ctx, sx + w * 0.12, h * 0.34, w * 0.13, 'rgba(90,230,210,0.22)');
        ctx.strokeStyle = '#4a565c'; ctx.lineWidth = 2; ctx.stroke();
      }
    },
    powerpillar(ctx, w, h, opts) {
      const on = opts[1] === 'on';
      ctx.fillStyle = '#2c3438'; roundRect(ctx, w * 0.22, h * 0.08, w * 0.56, h * 0.9, 4); ctx.fill();
      ctx.strokeStyle = '#0a0e11'; ctx.lineWidth = 3; ctx.stroke();
      // 감긴 전선
      ctx.strokeStyle = on ? '#7fc0ff' : '#14181b'; ctx.lineWidth = Math.max(2, w * 0.09);
      for (let i = 0; i < 7; i++) {
        const y = h * (0.24 + i * 0.09);
        ctx.beginPath(); ctx.moveTo(w * 0.16, y); ctx.quadraticCurveTo(w * 0.5, y + h * 0.03, w * 0.84, y); ctx.stroke();
      }
      ctx.fillStyle = on ? '#9fd0ff' : '#3b7fe8';
      ctx.beginPath(); ctx.arc(w * 0.5, h * 0.16, w * 0.12, 0, 7); ctx.fill();
      if (on) glow(ctx, w * 0.5, h * 0.16, w * 0.55, 'rgba(120,190,255,0.4)');
    },
    generator(ctx, w, h) {
      ctx.fillStyle = '#333b40'; roundRect(ctx, w * 0.04, h * 0.24, w * 0.92, h * 0.72, 6); ctx.fill();
      ctx.strokeStyle = '#0a0e11'; ctx.lineWidth = 3; ctx.stroke();
      ctx.fillStyle = '#4a545a'; roundRect(ctx, w * 0.04, h * 0.2, w * 0.92, h * 0.08, 3); ctx.fill();
      for (let i = 0; i < 6; i++) { ctx.fillStyle = '#1b2226'; ctx.fillRect(w * 0.16, h * (0.4 + i * 0.08), w * 0.6, h * 0.03); }
      ctx.fillStyle = '#6a4a33'; ctx.fillRect(w * 0.08, h * 0.06, w * 0.08, h * 0.22);
      glow(ctx, w * 0.84, h * 0.34, w * 0.16, 'rgba(255,70,60,0.3)');
      ctx.fillStyle = '#ff4a44'; ctx.beginPath(); ctx.arc(w * 0.84, h * 0.34, w * 0.03, 0, 7); ctx.fill();
      noiseOver(ctx, w, h, 10, 307);
    },
    breaker(ctx, w, h) {
      ctx.fillStyle = '#2c3438'; roundRect(ctx, w * 0.04, h * 0.04, w * 0.92, h * 0.92, 4); ctx.fill();
      ctx.strokeStyle = '#0a0e11'; ctx.lineWidth = 3; ctx.stroke();
      for (let i = 0; i < 4; i++) {
        ctx.fillStyle = '#59636a'; roundRect(ctx, w * (0.16 + (i % 2) * 0.4), h * (0.18 + Math.floor(i / 2) * 0.26), w * 0.24, h * 0.1, 2); ctx.fill();
      }
      glow(ctx, w * 0.76, h * 0.16, w * 0.2, 'rgba(255,70,60,0.28)');
      ctx.fillStyle = '#ff4a44'; ctx.beginPath(); ctx.arc(w * 0.76, h * 0.16, w * 0.035, 0, 7); ctx.fill();
      hazard(ctx, w * 0.04, h * 0.8, w * 0.92, h * 0.08, '#d6a928', '#181816', 10);
    },
    cablecoil(ctx, w, h) {
      for (let i = 0; i < 4; i++) {
        ctx.strokeStyle = i % 2 ? '#1d2428' : '#2b3338'; ctx.lineWidth = Math.max(2, h * 0.09);
        ctx.beginPath(); ctx.ellipse(w * 0.5, h * (0.62 - i * 0.12), w * (0.4 - i * 0.03), h * (0.13 - i * 0.015), 0, 0, 7); ctx.stroke();
      }
    },
    stairs(ctx, w, h) {
      for (let i = 0; i < 6; i++) {
        ctx.fillStyle = i % 2 ? '#3a4348' : '#2c3438';
        roundRect(ctx, w * (0.1 + i * 0.02), h * (0.86 - i * 0.14), w * (0.8 - i * 0.04), h * 0.13, 2); ctx.fill();
        ctx.strokeStyle = '#0f1416'; ctx.lineWidth = 2; ctx.stroke();
      }
      ctx.strokeStyle = '#59636a'; ctx.lineWidth = Math.max(2, w * 0.03);
      ctx.beginPath(); ctx.moveTo(w * 0.12, h * 0.9); ctx.lineTo(w * 0.12, h * 0.2); ctx.stroke();
      ctx.beginPath(); ctx.moveTo(w * 0.88, h * 0.9); ctx.lineTo(w * 0.88, h * 0.9); ctx.stroke();
    },
    railing(ctx, w, h) {
      ctx.strokeStyle = '#59636a'; ctx.lineWidth = Math.max(3, h * 0.05);
      ctx.beginPath(); ctx.moveTo(0, h * 0.18); ctx.lineTo(w, h * 0.18); ctx.stroke();
      ctx.lineWidth = Math.max(2, h * 0.035);
      ctx.beginPath(); ctx.moveTo(0, h * 0.55); ctx.lineTo(w, h * 0.55); ctx.stroke();
      for (let i = 0; i <= 4; i++) { ctx.beginPath(); ctx.moveTo(w * (i / 4), h * 0.18); ctx.lineTo(w * (i / 4), h); ctx.stroke(); }
    },
    workbench(ctx, w, h) {
      ctx.fillStyle = '#5d4227'; roundRect(ctx, 0, h * 0.3, w, h * 0.12, 2); ctx.fill();
      ctx.strokeStyle = '#2a1c0d'; ctx.lineWidth = 2; ctx.stroke();
      ctx.fillStyle = '#2c3438';
      ctx.fillRect(w * 0.06, h * 0.42, w * 0.07, h * 0.56);
      ctx.fillRect(w * 0.86, h * 0.42, w * 0.07, h * 0.56);
      ctx.fillStyle = '#59636a'; roundRect(ctx, w * 0.28, h * 0.24, w * 0.28, h * 0.06, 2); ctx.fill();
      ctx.fillStyle = '#e0424e'; roundRect(ctx, w * 0.66, h * 0.16, w * 0.14, h * 0.14, 2); ctx.fill();
    },
    locker(ctx, w, h) {
      ctx.fillStyle = '#39434a'; roundRect(ctx, w * 0.06, 0, w * 0.88, h, 3); ctx.fill();
      ctx.strokeStyle = '#0f1416'; ctx.lineWidth = 3; ctx.stroke();
      ctx.fillStyle = '#2b3338'; ctx.fillRect(w * 0.49, h * 0.03, w * 0.03, h * 0.94);
      for (let i = 0; i < 4; i++) { ctx.fillStyle = 'rgba(255,255,255,0.06)'; ctx.fillRect(w * 0.12, h * (0.12 + i * 0.06), w * 0.3, h * 0.02); }
      ctx.fillStyle = '#59636a'; ctx.fillRect(w * 0.42, h * 0.42, w * 0.03, h * 0.1); ctx.fillRect(w * 0.56, h * 0.42, w * 0.03, h * 0.1);
    },
    tablesmall(ctx, w, h) {
      ctx.fillStyle = '#5d4227'; roundRect(ctx, 0, h * 0.22, w, h * 0.1, 2); ctx.fill();
      ctx.fillStyle = '#3a2917';
      ctx.fillRect(w * 0.08, h * 0.32, w * 0.06, h * 0.66);
      ctx.fillRect(w * 0.86, h * 0.32, w * 0.06, h * 0.66);
    },
    sectable(ctx, w, h) {
      ctx.fillStyle = '#2c3438'; roundRect(ctx, 0, h * 0.2, w, h * 0.12, 3); ctx.fill();
      ctx.strokeStyle = '#0f1416'; ctx.lineWidth = 2.5; ctx.stroke();
      ctx.fillStyle = '#39434a'; roundRect(ctx, w * 0.04, h * 0.32, w * 0.92, h * 0.66, 3); ctx.fill();
    },
    bench(ctx, w, h) {
      ctx.fillStyle = '#5d4227'; roundRect(ctx, 0, h * 0.46, w, h * 0.1, 3); ctx.fill();
      ctx.fillStyle = '#4a3520'; roundRect(ctx, 0, h * 0.2, w, h * 0.14, 3); ctx.fill();
      ctx.fillStyle = '#2c3438';
      ctx.fillRect(w * 0.06, h * 0.56, w * 0.05, h * 0.44);
      ctx.fillRect(w * 0.89, h * 0.56, w * 0.05, h * 0.44);
    },
    statuekey(ctx, w, h) {
      glow(ctx, w * 0.5, h * 0.6, w * 0.6, 'rgba(255,215,120,0.42)');
      ctx.strokeStyle = '#8b8f92'; ctx.lineWidth = Math.max(2, w * 0.05);
      ctx.beginPath(); ctx.moveTo(w * 0.5, 0); ctx.lineTo(w * 0.5, h * 0.3); ctx.stroke();
      ctx.strokeStyle = '#e0bb4a'; ctx.lineWidth = Math.max(3, w * 0.11);
      ctx.beginPath(); ctx.arc(w * 0.5, h * 0.38, w * 0.17, 0, 7); ctx.stroke();
      ctx.fillStyle = '#e0bb4a';
      ctx.fillRect(w * 0.45, h * 0.44, w * 0.1, h * 0.4);
      ctx.fillRect(w * 0.55, h * 0.68, w * 0.22, h * 0.08);
      ctx.fillRect(w * 0.55, h * 0.79, w * 0.16, h * 0.07);
    },
    bridge(ctx, w, h, opts) {
      const broken = opts.indexOf('broken') >= 0;
      ctx.fillStyle = '#2c3438';
      if (!broken) {
        roundRect(ctx, 0, h * 0.2, w, h * 0.7, 3); ctx.fill();
        for (let i = 0; i < 8; i++) { ctx.fillStyle = 'rgba(255,255,255,0.06)'; ctx.fillRect(w * (i / 8) + 2, h * 0.24, w * 0.08, h * 0.6); }
        ctx.strokeStyle = '#59636a'; ctx.lineWidth = 2; ctx.strokeRect(0, h * 0.2, w, h * 0.7);
      } else {
        ctx.fillStyle = '#241a14';
        ctx.beginPath(); ctx.moveTo(0, h); ctx.lineTo(0, h * 0.4); ctx.lineTo(w * 0.4, h * 0.62); ctx.lineTo(w * 0.4, h); ctx.closePath(); ctx.fill();
        ctx.fillStyle = '#1a1410';
        ctx.beginPath(); ctx.moveTo(w, h); ctx.lineTo(w, h * 0.4); ctx.lineTo(w * 0.62, h * 0.66); ctx.lineTo(w * 0.62, h); ctx.closePath(); ctx.fill();
        glow(ctx, w * 0.5, h * 0.75, w * 0.3, 'rgba(120,80,255,0.32)');
        ctx.strokeStyle = '#7a5a3a'; ctx.lineWidth = 3;
        ctx.beginPath(); ctx.moveTo(w * 0.4, h * 0.62); ctx.lineTo(w * 0.62, h * 0.6); ctx.stroke();
      }
    },
    abyss(ctx, w, h) {
      const g = ctx.createRadialGradient(w * 0.5, h * 0.6, 2, w * 0.5, h * 0.6, w * 0.5);
      g.addColorStop(0, 'rgba(30,16,60,0.9)'); g.addColorStop(1, 'rgba(0,0,0,0.95)');
      ctx.fillStyle = g; ctx.beginPath(); ctx.ellipse(w * 0.5, h * 0.6, w * 0.5, h * 0.5, 0, 0, 7); ctx.fill();
      glow(ctx, w * 0.5, h * 0.6, w * 0.4, 'rgba(120,80,255,0.22)');
    },
    ventpipe(ctx, w, h) {
      ctx.fillStyle = '#59636a'; roundRect(ctx, w * 0.1, h * 0.1, w * 0.8, h * 0.8, 6); ctx.fill();
      ctx.strokeStyle = '#2c3438'; ctx.lineWidth = 3; ctx.stroke();
      ctx.fillStyle = '#2c3438'; ctx.fillRect(w * 0.1, h * 0.44, w * 0.8, h * 0.1);
    },
    poppymural(ctx, w, h) {
      const g = ctx.createLinearGradient(0, 0, 0, h);
      g.addColorStop(0, '#241016'); g.addColorStop(1, '#3a1520');
      ctx.fillStyle = g; ctx.fillRect(0, 0, w, h);
      const r = (s => { let v = s; return () => { v = (v * 1664525 + 1013904223) >>> 0; return v / 4294967296; }; })(97);
      for (let i = 0; i < 26; i++) {
        const px = w * (0.06 + r() * 0.9), py = h * (0.15 + r() * 0.75), s = w * (0.05 + r() * 0.07);
        ctx.strokeStyle = 'rgba(70,110,60,0.8)'; ctx.lineWidth = Math.max(1.5, s * 0.12);
        ctx.beginPath(); ctx.moveTo(px, py); ctx.quadraticCurveTo(px + s * 0.2, py + s, px - s * 0.1, py + s * 2); ctx.stroke();
        for (let k = 0; k < 4; k++) {
          const a = k * Math.PI / 2 + r() * 0.4;
          ctx.fillStyle = r() > 0.35 ? 'rgba(214,38,48,0.95)' : 'rgba(166,20,34,0.95)';
          ctx.beginPath(); ctx.ellipse(px + Math.cos(a) * s * 0.4, py + Math.sin(a) * s * 0.4, s * 0.44, s * 0.32, a, 0, 7); ctx.fill();
        }
        ctx.fillStyle = '#1a1012'; ctx.beginPath(); ctx.arc(px, py, s * 0.16, 0, 7); ctx.fill();
      }
      const fr = ctx.createLinearGradient(0, h * 0.82, 0, h);
      fr.addColorStop(0, 'rgba(0,0,0,0)'); fr.addColorStop(1, 'rgba(20,8,12,0.85)');
      ctx.fillStyle = fr; ctx.fillRect(0, h * 0.82, w, h * 0.18);
    },
    poppybox(ctx, w, h) {
      ctx.fillStyle = '#3a2917'; roundRect(ctx, w * 0.04, h * 0.6, w * 0.92, h * 0.38, 3); ctx.fill();
      ctx.strokeStyle = '#1a1008'; ctx.lineWidth = 2; ctx.stroke();
      for (let i = 0; i < 5; i++) {
        const x = w * (0.16 + i * 0.17), top = h * (0.3 + (i % 2) * 0.06);
        ctx.strokeStyle = '#3f6a34'; ctx.lineWidth = Math.max(1.5, w * 0.02);
        ctx.beginPath(); ctx.moveTo(x, h * 0.62); ctx.lineTo(x, top); ctx.stroke();
        ctx.fillStyle = i % 2 ? '#d42a36' : '#b31c28';
        ctx.beginPath(); ctx.ellipse(x, top, w * 0.1, h * 0.08, 0, 0, 7); ctx.fill();
        ctx.fillStyle = '#1a1012'; ctx.beginPath(); ctx.arc(x, top, w * 0.025, 0, 7); ctx.fill();
      }
      glow(ctx, w * 0.5, h * 0.45, w * 0.5, 'rgba(255,90,110,0.18)');
    },
    poppypetals(ctx, w, h) {
      const r = (s => { let v = s; return () => { v = (v * 1103515245 + 12345) >>> 0; return v / 4294967296; }; })(31);
      for (let i = 0; i < 16; i++) {
        ctx.fillStyle = r() > 0.5 ? 'rgba(200,42,54,0.9)' : 'rgba(150,26,40,0.9)';
        ctx.beginPath(); ctx.ellipse(r() * w, h * (0.4 + r() * 0.5), w * 0.04, h * 0.1, r() * 3, 0, 7); ctx.fill();
      }
    },
    glasscase(ctx, w, h) {
      ctx.fillStyle = '#2a2226'; ctx.fillRect(0, h * 0.94, w, h * 0.06);
      ctx.fillStyle = '#39434a'; roundRect(ctx, w * 0.04, h * 0.84, w * 0.92, h * 0.1, 2); ctx.fill();
      const g = ctx.createLinearGradient(0, h * 0.1, 0, h * 0.85);
      g.addColorStop(0, 'rgba(170,220,255,0.30)'); g.addColorStop(0.5, 'rgba(200,235,255,0.12)'); g.addColorStop(1, 'rgba(170,220,255,0.24)');
      ctx.fillStyle = g; ctx.fillRect(w * 0.08, h * 0.1, w * 0.84, h * 0.76);
      ctx.strokeStyle = 'rgba(220,240,255,0.55)'; ctx.lineWidth = 2; ctx.strokeRect(w * 0.08, h * 0.1, w * 0.84, h * 0.76);
      ctx.fillStyle = '#39434a'; ctx.fillRect(w * 0.08, h * 0.06, w * 0.06, h * 0.8); ctx.fillRect(w * 0.86, h * 0.06, w * 0.06, h * 0.8);
      ctx.fillStyle = '#59636a'; roundRect(ctx, w * 0.04, h * 0.02, w * 0.92, h * 0.05, 2); ctx.fill();
      glow(ctx, w * 0.5, h * 0.5, w * 0.5, 'rgba(255,140,160,0.18)');
    },
    casedoll(ctx, w, h, opts) {
      const open = opts.indexOf('open') >= 0;
      // 원피스
      ctx.fillStyle = '#8d1f2e';
      ctx.beginPath(); ctx.moveTo(w * 0.34, h * 0.44); ctx.lineTo(w * 0.66, h * 0.44); ctx.lineTo(w * 0.74, h * 0.96); ctx.lineTo(w * 0.26, h * 0.96); ctx.closePath(); ctx.fill();
      // 팔
      ctx.fillStyle = '#e8cfc0'; ctx.fillRect(w * 0.26, h * 0.48, w * 0.07, h * 0.24); ctx.fillRect(w * 0.67, h * 0.48, w * 0.07, h * 0.24);
      // 머리
      ctx.fillStyle = '#e8cfc0'; ctx.beginPath(); ctx.arc(w * 0.5, h * 0.28, w * 0.17, 0, 7); ctx.fill();
      ctx.fillStyle = '#2a1a1a'; ctx.beginPath(); ctx.arc(w * 0.5, h * 0.24, w * 0.18, Math.PI, 0); ctx.fill();
      ctx.fillStyle = '#1a1010'; ctx.beginPath(); ctx.arc(w * 0.43, h * 0.3, w * 0.025, 0, 7); ctx.fill(); ctx.beginPath(); ctx.arc(w * 0.57, h * 0.3, w * 0.025, 0, 7); ctx.fill();
      ctx.fillStyle = '#b5464f'; ctx.beginPath(); ctx.arc(w * 0.5, h * 0.36, w * 0.03, 0, 7); ctx.fill();
      if (open) {
        glow(ctx, w * 0.43, h * 0.3, w * 0.16, 'rgba(255,60,40,0.55)');
        glow(ctx, w * 0.57, h * 0.3, w * 0.16, 'rgba(255,60,40,0.55)');
      }
    },
    casedesk(ctx, w, h) {
      ctx.fillStyle = '#2a2226'; roundRect(ctx, 0, h * 0.3, w, h * 0.6, 3); ctx.fill();
      ctx.fillStyle = '#3a2c30'; roundRect(ctx, w * 0.03, 0, w * 0.94, h * 0.36, 3); ctx.fill();
      ctx.strokeStyle = '#150f12'; ctx.lineWidth = 2; ctx.stroke();
    },
  };

  const propSizes = {
    statue: [2.5, 3.0], powerpole: [0.72, 2.35], battery: [0.55, 0.72], socket: [0.95, 1.15], scanner: [0.8, 1.15],
    lever: [0.8, 1.05], conveyor: [2.1, 1.0], crate: [1.0, 1.0], shelf: [1.35, 1.9], press: [2.5, 2.5], toyheap: [1.2, 0.72],
    teddy: [1.1, 1.35], barrel: [0.7, 1.05], pallet: [1.15, 0.85], lamp: [1.5, 0.75], fan: [1.0, 1.0],
    ventgate: [2.1, 2.35], exitshutter: [2.2, 2.85], ventdoor: [2.0, 2.15], beacon: [0.55, 0.55], poster: [1.0, 1.35],
    chains: [1.2, 2.4], handprint: [0.6, 0.7], pedestal: [2.5, 3.0], part: [0.5, 0.5], codemonitor: [1.65, 0.64],
    makelever: [0.5, 0.95], dropcrate: [1.2, 1.15], toy: [0.52, 0.56], peek: [1.25, 2.05],
    // [v4] 챕터 1
    desk: [3.2, 1.05], logowall: [4.4, 1.65], vhs: [0.72, 0.55], banner: [3.4, 1.2],
    handstand: [0.62, 1.25], handpickup: [0.52, 0.55], grabposter: [1.3, 1.62],
    codepanel: [1.5, 1.0], codebtn: [0.26, 0.26], traindisplay: [1.95, 0.78], secconsole: [1.7, 1.3],
    powerpillar: [0.52, 2.4], generator: [1.8, 1.7], breaker: [0.72, 0.95], cablecoil: [0.75, 0.4],
    stairs: [1.6, 1.1], railing: [3.0, 1.15], workbench: [1.8, 1.05], locker: [0.7, 1.95],
    tablesmall: [1.3, 0.95], sectable: [1.8, 0.9], bench: [1.45, 0.95], statuekey: [0.5, 0.9],
    bridge: [3.0, 0.35], abyss: [3.0, 0.5], ventpipe: [0.62, 0.62],
    poppymural: [3.0, 2.6], poppybox: [0.75, 0.85], poppypetals: [2.4, 0.5],
    glasscase: [1.1, 2.15], casedoll: [0.45, 1.0], casedesk: [1.5, 0.35],
  };
  Art.propSizes = propSizes;

  const cache = {};
  Art.prop = function (name) {
    if (cache[name]) return cache[name];
    const parts = String(name).split(':');
    const base = parts[0];
    const sizes = {
      statue: [250, 430], powerpole: [140, 360], battery: [110, 150], socket: [160, 210], scanner: [140, 210],
      lever: [150, 200], conveyor: [280, 140], crate: [160, 160], shelf: [220, 300], press: [330, 340], toyheap: [210, 130],
      teddy: [190, 240], barrel: [120, 170], pallet: [190, 140], lamp: [190, 95], fan: [170, 170],
      ventgate: [260, 280], exitshutter: [270, 350], ventdoor: [220, 250], beacon: [110, 110], poster: [170, 230],
      chains: [160, 300], handprint: [100, 115], pedestal: [250, 430], part: [90, 100], codemonitor: [280, 120],
      makelever: [100, 180], dropcrate: [180, 200], toy: [120, 140], peek: [180, 300],
      desk: [320, 120], logowall: [360, 140], vhs: [110, 90], banner: [300, 110], handstand: [110, 220],
      handpickup: [110, 120], grabposter: [170, 210], codepanel: [210, 140], codebtn: [70, 70],
      traindisplay: [200, 90], secconsole: [240, 190], powerpillar: [110, 340], generator: [220, 210],
      breaker: [110, 150], cablecoil: [120, 70], stairs: [200, 150], railing: [300, 120],
      workbench: [220, 130], locker: [110, 260], tablesmall: [170, 130], sectable: [220, 120],
      bench: [180, 120], statuekey: [100, 170], bridge: [300, 60], abyss: [280, 70],
      ventpipe: [100, 100], poppymural: [300, 260], poppybox: [120, 130], poppypetals: [240, 60],
      glasscase: [150, 280], casedoll: [90, 190], casedesk: [180, 60],
    };
    const sz = sizes[base] || [160, 180];
    const c = cv(sz[0], sz[1]);
    const ctx = c.getContext('2d');
    const fn = propPainters[base];
    if (fn) {
      try { fn(ctx, sz[0], sz[1], parts); } catch (e) { console.warn('prop paint', name, e); }
    }
    cache[name] = c;
    return c;
  };

  /* ================= 쓰러진 동료 ================= */
  const allyDownCache = {};
  Art.allyDown = function (idx) {
    idx = ((idx | 0) % 6 + 6) % 6;
    if (allyDownCache[idx]) return allyDownCache[idx];
    const suits = ['#e08a2e', '#3a8fd0', '#4caf6a', '#b055c9', '#d4b13c', '#d05a5a'];
    const w = 260, h = 140;
    const c = cv(w, h), ctx = c.getContext('2d');
    const col = suits[idx];
    // 바닥에 누운 작업복 차림의 동료
    ctx.save();
    ctx.translate(w * 0.5, h * 0.72);
    ctx.rotate(-0.06);
    // 다리
    ctx.fillStyle = '#2b2f33';
    roundRect(ctx, -w * 0.42, -h * 0.16, w * 0.3, h * 0.2, 8); ctx.fill();
    roundRect(ctx, -w * 0.42, h * 0.0, w * 0.3, h * 0.2, 8); ctx.fill();
    // 몸통
    ctx.fillStyle = col;
    roundRect(ctx, -w * 0.14, -h * 0.24, w * 0.42, h * 0.42, 12); ctx.fill();
    ctx.strokeStyle = 'rgba(0,0,0,0.45)'; ctx.lineWidth = 3; ctx.stroke();
    // 팔
    ctx.fillStyle = '#c2926f';
    roundRect(ctx, w * 0.16, -h * 0.34, w * 0.22, h * 0.12, 6); ctx.fill();
    roundRect(ctx, w * 0.16, h * 0.06, w * 0.2, h * 0.12, 6); ctx.fill();
    // 머리
    ctx.fillStyle = '#c2926f';
    ctx.beginPath(); ctx.arc(w * 0.32, -h * 0.02, h * 0.17, 0, 7); ctx.fill();
    ctx.fillStyle = '#1c1f22';
    ctx.beginPath(); ctx.arc(w * 0.37, -h * 0.04, h * 0.035, 0, 7); ctx.fill();
    ctx.beginPath(); ctx.arc(w * 0.31, -h * 0.07, h * 0.03, 0, 7); ctx.fill();
    // 작업모
    ctx.fillStyle = '#eef1f4';
    ctx.beginPath(); ctx.arc(w * 0.32, -h * 0.12, h * 0.15, Math.PI, 0); ctx.fill();
    ctx.restore();
    // 피 웅덩이
    ctx.fillStyle = 'rgba(110,16,20,0.55)';
    ctx.beginPath(); ctx.ellipse(w * 0.58, h * 0.82, w * 0.24, h * 0.1, 0, 0, 7); ctx.fill();
    // 어두운 윤곽
    ctx.globalAlpha = 0.25; ctx.fillStyle = '#02060a';
    roundRect(ctx, w * 0.1, h * 0.6, w * 0.8, h * 0.16, 10); ctx.fill();
    ctx.globalAlpha = 1;
    allyDownCache[idx] = c;
    return c;
  };

  /* ================= 동료 작업복 캐릭터 ================= */
  const allyCache = {};
  Art.ally = function (idx) {
    idx = ((idx | 0) % 6 + 6) % 6;
    if (allyCache[idx]) return allyCache[idx];
    const w = 160, h = 260;
    const c = cv(w, h), ctx = c.getContext('2d');
    const suits = ['#e08a2e', '#3a8fd0', '#4caf6a', '#b055c9', '#d4b13c', '#d05a5a'];
    const hats = ['#f2c331', '#f0f2f4', '#ff7a3c', '#54d1c9', '#f2e8c8', '#f2c331'];
    const suit = suits[idx], hat = hats[idx];
    // 다리
    ctx.fillStyle = '#202a34'; roundRect(ctx, w * 0.34, h * 0.6, w * 0.14, h * 0.32, 6); ctx.fill();
    roundRect(ctx, w * 0.52, h * 0.6, w * 0.14, h * 0.32, 6); ctx.fill();
    ctx.fillStyle = '#12161b'; roundRect(ctx, w * 0.3, h * 0.88, w * 0.2, h * 0.09, 5); ctx.fill();
    roundRect(ctx, w * 0.5, h * 0.88, w * 0.2, h * 0.09, 5); ctx.fill();
    // 몸통 작업복
    const g = ctx.createLinearGradient(w * 0.25, 0, w * 0.75, 0);
    g.addColorStop(0, '#1d2530'); g.addColorStop(0.3, suit); g.addColorStop(0.62, suit); g.addColorStop(1, '#1b222b');
    ctx.fillStyle = g; roundRect(ctx, w * 0.26, h * 0.32, w * 0.48, h * 0.34, 12); ctx.fill();
    ctx.strokeStyle = '#10151b'; ctx.lineWidth = 4; ctx.stroke();
    // 가슴 주머니·반사띠
    ctx.fillStyle = 'rgba(255,255,255,0.3)'; ctx.fillRect(w * 0.3, h * 0.52, w * 0.4, 6);
    ctx.fillStyle = '#1a222b'; roundRect(ctx, w * 0.36, h * 0.4, w * 0.12, h * 0.08, 3); ctx.fill();
    // 그랩팩 백팩 + 파랑/빨강 손
    ctx.fillStyle = '#2c363e'; roundRect(ctx, w * 0.12, h * 0.34, w * 0.18, h * 0.28, 6); ctx.fill();
    ctx.strokeStyle = '#0d1114'; ctx.lineWidth = 3; ctx.stroke();
    // 왼팔(파랑)
    ctx.strokeStyle = '#1e5fd0'; ctx.lineWidth = 12; ctx.lineCap = 'round';
    ctx.beginPath(); ctx.moveTo(w * 0.2, h * 0.4); ctx.quadraticCurveTo(w * 0.05, h * 0.52, w * 0.1, h * 0.68); ctx.stroke();
    ctx.fillStyle = '#2d7bff'; ctx.beginPath(); ctx.arc(w * 0.1, h * 0.71, 13, 0, 7); ctx.fill(); ctx.strokeStyle = '#0b1430'; ctx.lineWidth = 3; ctx.stroke();
    // 오른팔(빨강)
    ctx.strokeStyle = '#c02035'; ctx.lineWidth = 12;
    ctx.beginPath(); ctx.moveTo(w * 0.8, h * 0.4); ctx.quadraticCurveTo(w * 0.95, h * 0.52, w * 0.9, h * 0.68); ctx.stroke();
    ctx.fillStyle = '#ff3850'; ctx.beginPath(); ctx.arc(w * 0.9, h * 0.71, 13, 0, 7); ctx.fill(); ctx.strokeStyle = '#3a070f'; ctx.lineWidth = 3; ctx.stroke();
    // 머리
    ctx.fillStyle = '#e8b98f'; ctx.beginPath(); ctx.ellipse(w * 0.5, h * 0.22, w * 0.17, h * 0.11, 0, 0, 7); ctx.fill();
    ctx.strokeStyle = '#3b2416'; ctx.lineWidth = 3; ctx.stroke();
    // 눈·입
    ctx.fillStyle = '#1b1310'; ctx.beginPath(); ctx.arc(w * 0.45, h * 0.21, 3.2, 0, 7); ctx.fill(); ctx.beginPath(); ctx.arc(w * 0.55, h * 0.21, 3.2, 0, 7); ctx.fill();
    ctx.strokeStyle = '#6b3a2a'; ctx.lineWidth = 2.4; ctx.beginPath(); ctx.arc(w * 0.5, h * 0.245, 7, 0.2, Math.PI - 0.2); ctx.stroke();
    // 안전모
    ctx.fillStyle = hat; ctx.beginPath(); ctx.ellipse(w * 0.5, h * 0.125, w * 0.21, h * 0.075, 0, Math.PI, 0); ctx.fill();
    ctx.fillStyle = 'rgba(255,255,255,0.35)'; ctx.beginPath(); ctx.ellipse(w * 0.44, h * 0.1, w * 0.06, h * 0.02, -0.3, 0, 7); ctx.fill();
    ctx.fillStyle = hat; roundRect(ctx, w * 0.26, h * 0.12, w * 0.48, h * 0.035, 5); ctx.fill();
    ctx.strokeStyle = '#10151b'; ctx.lineWidth = 3; ctx.stroke();
    allyCache[idx] = c;
    return c;
  };

  /* ================= 그랩팩 손 (오버레이) ================= */
  const handCache = {};
  Art.hand = function (side, open) {
    const key = side + (open ? ':o' : ':c');
    if (handCache[key]) return handCache[key];
    const w = 130, h = 140;
    const c = cv(w, h), ctx = c.getContext('2d');
    const isBlue = side === 'blue';
    const c0 = isBlue ? '#0f3c99' : '#991428';
    const c1 = isBlue ? '#2d7bff' : '#ff3850';
    const c2 = isBlue ? '#9bc8ff' : '#ffb3bd';
    // 소매/커프
    ctx.fillStyle = '#1b2228'; roundRect(ctx, w * 0.28, h * 0.78, w * 0.44, h * 0.22, 10); ctx.fill();
    ctx.strokeStyle = '#070a0c'; ctx.lineWidth = 4; ctx.stroke();
    ctx.fillStyle = '#4b5861'; ctx.fillRect(w * 0.32, h * 0.82, w * 0.36, 6);
    // 손바닥
    const g = ctx.createRadialGradient(w * 0.4, h * 0.55, 6, w * 0.5, h * 0.6, w * 0.45);
    g.addColorStop(0, c2); g.addColorStop(0.35, c1); g.addColorStop(1, c0);
    ctx.fillStyle = g;
    ctx.beginPath(); ctx.ellipse(w * 0.5, h * 0.62, w * 0.3, h * 0.23, 0, 0, 7); ctx.fill();
    ctx.strokeStyle = '#08101e'; ctx.lineWidth = 4; ctx.stroke();
    // 손가락 4개 + 엄지
    const spread = open ? 1 : 0.55;
    const lens = open ? 0.3 : 0.22;
    for (let i = 0; i < 4; i++) {
      const fx = w * (0.3 + i * 0.135 * spread + (1 - spread) * 0.06);
      const fy = h * 0.48;
      ctx.save(); ctx.translate(fx, fy); ctx.rotate((i - 1.5) * (open ? 0.14 : 0.05));
      const fg = ctx.createLinearGradient(-8, 0, 8, 0);
      fg.addColorStop(0, c0); fg.addColorStop(0.5, c1); fg.addColorStop(0.8, c2); fg.addColorStop(1, c0);
      ctx.fillStyle = fg; roundRect(ctx, -9, -h * lens, 18, h * (lens + 0.12), 9); ctx.fill();
      ctx.strokeStyle = '#08101e'; ctx.lineWidth = 3; ctx.stroke();
      ctx.fillStyle = 'rgba(255,255,255,0.35)'; roundRect(ctx, -4, -h * lens + 6, 5, h * lens * 0.55, 3); ctx.fill();
      ctx.restore();
    }
    // 엄지
    ctx.save(); ctx.translate(w * 0.78, h * 0.6); ctx.rotate(open ? 0.85 : 0.45);
    ctx.fillStyle = c1; roundRect(ctx, -8, -h * 0.2, 16, h * 0.28, 8); ctx.fill(); ctx.strokeStyle = '#08101e'; ctx.lineWidth = 3; ctx.stroke();
    ctx.restore();
    // 손바닥 무늬·하이라이트
    ctx.strokeStyle = 'rgba(8,16,30,0.45)'; ctx.lineWidth = 2;
    ctx.beginPath(); ctx.arc(w * 0.5, h * 0.64, 16, 0.2, Math.PI - 0.2); ctx.stroke();
    ctx.fillStyle = 'rgba(255,255,255,0.25)'; ctx.beginPath(); ctx.ellipse(w * 0.4, h * 0.56, 9, 5, -0.4, 0, 7); ctx.fill();
    handCache[key] = c;
    return c;
  };
})();
