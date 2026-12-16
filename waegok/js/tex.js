/* 왜곡 — 절차적 텍스처 & 재질 헬퍼 (외부 이미지 없이 캔버스로 생성) */
(function () {
  const WG = (window.WG = window.WG || {});
  const T = (WG.T = {});

  const texCache = {};

  function mkTex(w, h, fn, opts) {
    const c = document.createElement('canvas');
    c.width = w; c.height = h;
    const x = c.getContext('2d');
    fn(x, w, h);
    const t = new THREE.CanvasTexture(c);
    const pot = (Math.log2(w) % 1 === 0) && (Math.log2(h) % 1 === 0);
    t.wrapS = t.wrapT = pot ? THREE.RepeatWrapping : THREE.ClampToEdgeWrapping;
    if (!pot) { t.generateMipmaps = false; t.minFilter = THREE.LinearFilter; }
    t.anisotropy = 1;
    if (opts && opts.linear) t.encoding = THREE.LinearEncoding;
    return t;
  }
  T.mkTex = mkTex;

  function cached(key, fn) {
    if (!texCache[key]) texCache[key] = fn();
    return texCache[key];
  }

  function rnd(seed) {
    let s = seed || 1;
    return function () {
      s = (s * 16807) % 2147483647;
      return (s - 1) / 2147483646;
    };
  }
  T.rnd = rnd;

  function hexCss(h, a) {
    const c = WG.U.hexRgb(h);
    return 'rgba(' + c[0] + ',' + c[1] + ',' + c[2] + ',' + (a == null ? 1 : a) + ')';
  }

  // ── 벽 텍스처 (1칸: 256 x 512) ──────────────────────────────
  T.wall = function (style, pal) {
    return cached('wall:' + style + ':' + pal.accent + ':' + pal.ceilColor, function () {
      return mkTex(256, 512, function (x, w, h) {
        const r = rnd(style.length * 977 + 13);
        if (style === 'tree') {
          // 나무 껍질 기둥 느낌의 벽면
          const g = x.createLinearGradient(0, 0, w, 0);
          g.addColorStop(0, '#0a1410'); g.addColorStop(0.35, '#1b2b22'); g.addColorStop(0.6, '#0e1a15'); g.addColorStop(1, '#07100c');
          x.fillStyle = g; x.fillRect(0, 0, w, h);
          for (let i = 0; i < 60; i++) {
            x.strokeStyle = 'rgba(60,90,70,' + (0.05 + r() * 0.14) + ')';
            x.lineWidth = 1 + r() * 3;
            const bx = r() * w;
            x.beginPath(); x.moveTo(bx, 0);
            x.bezierCurveTo(bx + (r() - 0.5) * 30, h * 0.33, bx + (r() - 0.5) * 30, h * 0.66, bx + (r() - 0.5) * 24, h);
            x.stroke();
          }
          x.fillStyle = 'rgba(8,30,18,0.65)';
          for (let i = 0; i < 14; i++) { x.beginPath(); x.ellipse(r() * w, r() * h, 10 + r() * 30, 6 + r() * 18, r() * 3, 0, 7); x.fill(); }
          return;
        }
        if (style === 'pillar') {
          const g = x.createLinearGradient(0, 0, w, 0);
          g.addColorStop(0, '#0a0920'); g.addColorStop(0.4, '#2a2558'); g.addColorStop(0.55, '#3a3480'); g.addColorStop(0.7, '#221c4c'); g.addColorStop(1, '#08061a');
          x.fillStyle = g; x.fillRect(0, 0, w, h);
          for (let i = 0; i < 12; i++) {
            x.strokeStyle = 'rgba(120,220,220,' + (0.05 + r() * 0.12) + ')'; x.lineWidth = 1 + r() * 2;
            x.beginPath(); x.moveTo(20 + r() * (w - 40), 0); x.lineTo(20 + r() * (w - 40), h); x.stroke();
          }
          // 룬 무늬
          x.strokeStyle = 'rgba(110,240,230,0.22)'; x.lineWidth = 3;
          x.strokeRect(70, 90, 116, 200);
          x.beginPath(); x.arc(128, 190, 34, 0, 7); x.stroke();
          x.beginPath(); x.moveTo(128, 120); x.lineTo(128, 260); x.moveTo(94, 190); x.lineTo(162, 190); x.stroke();
          x.fillStyle = 'rgba(0,0,0,0.35)';
          for (let i = 0; i < 20; i++) x.fillRect(r() * w, h * 0.6 + r() * h * 0.4, 2 + r() * 20, 2 + r() * 6);
          return;
        }
        // 실내 벽 공통 기본
        let baseTop = '#8d9488', baseBot = '#5d6f66';
        if (style === 'distort') { baseTop = '#6a5a86'; baseBot = '#3d2a5c'; }
        if (style === 'distortRed') { baseTop = '#7e5a5a'; baseBot = '#4a2428'; }
        if (style === 'poolTile') { baseTop = '#89a6ad'; baseBot = '#4f747f'; }
        if (style === 'plaster') { baseTop = '#93a096'; baseBot = '#4c5c58'; }

        const g = x.createLinearGradient(0, 0, 0, h);
        g.addColorStop(0, baseTop); g.addColorStop(0.58, baseTop); g.addColorStop(0.60, baseBot); g.addColorStop(1, '#26302e');
        x.fillStyle = g; x.fillRect(0, 0, w, h);
        // 얼룩/곰팡이
        for (let i = 0; i < 26; i++) {
          const sx = r() * w, sy = r() * h;
          const rad = 12 + r() * 56;
          const rg = x.createRadialGradient(sx, sy, 0, sx, sy, rad);
          rg.addColorStop(0, 'rgba(10,16,12,' + (0.06 + r() * 0.16) + ')');
          rg.addColorStop(1, 'rgba(10,16,12,0)');
          x.fillStyle = rg; x.fillRect(sx - rad, sy - rad, rad * 2, rad * 2);
        }
        // 균열
        x.strokeStyle = 'rgba(12,10,10,0.16)'; x.lineWidth = 1.0;
        for (let i = 0; i < 2; i++) {
          let cx = r() * w, cy = 10 + r() * 80;
          x.beginPath(); x.moveTo(cx, cy);
          for (let k = 0; k < 7; k++) { cx += (r() - 0.5) * 40; cy += 18 + r() * 30; x.lineTo(cx, cy); }
          x.stroke();
        }
        // 하단 계단식 타일 / 판넬
        if (style === 'poolTile') {
          x.strokeStyle = 'rgba(20,40,50,0.4)'; x.lineWidth = 2;
          for (let yy = 0; yy < h; yy += 32) { x.beginPath(); x.moveTo(0, yy); x.lineTo(w, yy); x.stroke(); }
          for (let xx = 0; xx < w; xx += 32) { x.beginPath(); x.moveTo(xx, 0); x.lineTo(xx, h); x.stroke(); }
        } else {
          x.fillStyle = 'rgba(20,32,30,0.45)'; x.fillRect(0, Math.round(h * 0.64) - 5, w, 6);
          for (let i = 0; i < 5; i++) {
            x.strokeStyle = 'rgba(20,30,26,0.35)'; x.lineWidth = 2;
            x.beginPath(); x.moveTo(i * 52 + 20, Math.round(h * 0.64) + 6); x.lineTo(i * 52 + 20, h); x.stroke();
          }
        }
        // 핏빛/보라빛 오염 얼룩
        if (style === 'distort' || style === 'distortRed') {
          for (let i = 0; i < 5; i++) {
            const sx = r() * w, sy = r() * h * 0.8, rad = 20 + r() * 40;
            const rg = x.createRadialGradient(sx, sy, 0, sx, sy, rad);
            rg.addColorStop(0, style === 'distortRed' ? 'rgba(160,20,30,0.35)' : 'rgba(150,40,200,0.28)');
            rg.addColorStop(1, 'rgba(0,0,0,0)');
            x.fillStyle = rg; x.fillRect(sx - rad, sy - rad, rad * 2, rad * 2);
          }
        }
        // 상단 그을음
        const shade = x.createLinearGradient(0, 0, 0, 60);
        shade.addColorStop(0, 'rgba(0,0,0,0.5)'); shade.addColorStop(1, 'rgba(0,0,0,0)');
        x.fillStyle = shade; x.fillRect(0, 0, w, 60);
      });
    });
  };

  // ── 바닥 텍스처 (1칸 타일) ──────────────────────────────
  T.floor = function (style, pal) {
    return cached('floor:' + style + ':' + pal.accent, function () {
      return mkTex(256, 256, function (x, w, h) {
        const r = rnd(style.length * 131 + 7);
        if (style === 'grass') {
          x.fillStyle = '#0c1710'; x.fillRect(0, 0, w, h);
          for (let i = 0; i < 500; i++) {
            x.fillStyle = 'rgba(' + (20 + r() * 30) + ',' + (45 + r() * 55) + ',' + (24 + r() * 26) + ',0.55)';
            const gx = r() * w, gy = r() * h;
            x.fillRect(gx, gy, 2, 4 + r() * 7);
          }
          for (let i = 0; i < 6; i++) {
            x.fillStyle = 'rgba(60,42,26,0.35)';
            x.beginPath(); x.ellipse(r() * w, r() * h, 20 + r() * 40, 12 + r() * 22, r() * 3, 0, 7); x.fill();
          }
          return;
        }
        if (style === 'spiritFloor') {
          const g = x.createRadialGradient(w / 2, h / 2, 8, w / 2, h / 2, w * 0.7);
          g.addColorStop(0, '#2a2760'); g.addColorStop(0.6, '#1a1740'); g.addColorStop(1, '#0d0a24');
          x.fillStyle = g; x.fillRect(0, 0, w, h);
          x.strokeStyle = 'rgba(110,220,230,0.16)'; x.lineWidth = 2;
          x.beginPath(); x.arc(w / 2, h / 2, 60, 0, 7); x.stroke();
          x.beginPath(); x.arc(w / 2, h / 2, 92, 0, 7); x.stroke();
          for (let i = 0; i < 8; i++) { const a = i * Math.PI / 4; x.beginPath(); x.moveTo(w / 2 + Math.cos(a) * 60, h / 2 + Math.sin(a) * 60); x.lineTo(w / 2 + Math.cos(a) * 92, h / 2 + Math.sin(a) * 92); x.stroke(); }
          for (let i = 0; i < 20; i++) { x.fillStyle = 'rgba(0,0,0,0.18)'; x.beginPath(); x.ellipse(r() * w, r() * h, 14 + r() * 30, 8 + r() * 16, r() * 3, 0, 7); x.fill(); }
          return;
        }
        if (style === 'poolDeck') {
          x.fillStyle = '#6d7f84'; x.fillRect(0, 0, w, h);
          x.strokeStyle = 'rgba(30,48,54,0.55)'; x.lineWidth = 3;
          x.strokeRect(0, 0, w, h);
          x.beginPath(); x.moveTo(w / 2, 0); x.lineTo(w / 2, h); x.moveTo(0, h / 2); x.lineTo(w, h / 2); x.stroke();
          for (let i = 0; i < 16; i++) { x.fillStyle = 'rgba(20,35,40,' + (0.05 + r() * 0.13) + ')'; x.beginPath(); x.ellipse(r() * w, r() * h, 10 + r() * 40, 6 + r() * 18, r() * 3, 0, 7); x.fill(); }
          x.fillStyle = 'rgba(230,245,255,0.05)'; x.fillRect(0, 0, w, 8);
          return;
        }
        // tileFloor (학교 바닥)
        const tint = style === 'distort' ? '#3b2c55' : (pal && pal.accent === 0xff3a4a ? '#4a2a2c' : '#5f6a6a');
        x.fillStyle = tint; x.fillRect(0, 0, w, h);
        for (let gy = 0; gy < 4; gy++) for (let gx = 0; gx < 4; gx++) {
          const shade = 0.82 + r() * 0.3;
          x.fillStyle = 'rgba(' + Math.round(120 * shade) + ',' + Math.round(132 * shade) + ',' + Math.round(128 * shade) + ',0.65)';
          x.fillRect(gx * 64 + 2, gy * 64 + 2, 60, 60);
          x.fillStyle = 'rgba(255,255,255,0.045)';
          x.fillRect(gx * 64 + 4, gy * 64 + 4, 56, 3);
        }
        x.strokeStyle = 'rgba(15,20,20,0.5)'; x.lineWidth = 3;
        for (let i = 0; i <= 4; i++) { x.beginPath(); x.moveTo(i * 64, 0); x.lineTo(i * 64, h); x.moveTo(0, i * 64); x.lineTo(w, i * 64); x.stroke(); }
        for (let i = 0; i < 10; i++) { x.fillStyle = 'rgba(10,14,12,' + (0.06 + r() * 0.14) + ')'; x.beginPath(); x.ellipse(r() * w, r() * h, 12 + r() * 34, 8 + r() * 18, r() * 3, 0, 7); x.fill(); }
      });
    });
  };

  T.ceil = function (pal) {
    return cached('ceil:' + pal.ceilColor, function () {
      return mkTex(128, 128, function (x, w, h) {
        x.fillStyle = hexCss(pal.ceilColor);
        x.fillRect(0, 0, w, h);
        x.strokeStyle = 'rgba(0,0,0,0.35)'; x.lineWidth = 2;
        x.strokeRect(0, 0, w, h);
        x.strokeStyle = 'rgba(255,255,255,0.04)';
        x.beginPath(); x.moveTo(0, 64); x.lineTo(w, 64); x.moveTo(64, 0); x.lineTo(64, h); x.stroke();
      });
    });
  };

  T.water = function () {
    return cached('water', function () {
      return mkTex(256, 256, function (x, w, h) {
        x.fillStyle = '#06222e'; x.fillRect(0, 0, w, h);
        for (let i = 0; i < 46; i++) {
          const yy = Math.random() * h;
          x.strokeStyle = 'rgba(90,200,230,' + (0.05 + Math.random() * 0.13) + ')';
          x.lineWidth = 1 + Math.random() * 2;
          x.beginPath(); x.moveTo(0, yy);
          for (let xx = 0; xx <= w; xx += 16) x.lineTo(xx, yy + Math.sin(xx * 0.06 + i) * 5);
          x.stroke();
        }
        for (let i = 0; i < 26; i++) {
          x.fillStyle = 'rgba(140,240,255,0.08)';
          x.beginPath(); x.ellipse(Math.random() * w, Math.random() * h, 10 + Math.random() * 22, 2 + Math.random() * 4, 0, 0, 7); x.fill();
        }
      });
    });
  };

  // ── 칠판/표지판/부적/창문/시계 텍스트 텍스처 ─────────────
  T.board = function (text, bg) {
    return cached('board:' + text + ':' + (bg || ''), function () {
      return mkTex(512, 200, function (x, w, h) {
        x.fillStyle = bg || '#173028'; x.fillRect(0, 0, w, h);
        const r = rnd(text.length * 53 + 3);
        x.fillStyle = 'rgba(255,255,255,0.03)';
        for (let i = 0; i < 30; i++) x.fillRect(r() * w, r() * h, 30 + r() * 90, 2 + r() * 4);
        x.fillStyle = 'rgba(240,240,225,0.86)';
        x.textAlign = 'center'; x.textBaseline = 'middle';
        const lines = String(text).split('\n');
        const fs = lines.length > 1 ? 40 : 44;
        x.font = '700 ' + fs + 'px "Noto Sans CJK KR", "Nanum Pen Script", sans-serif';
        lines.forEach((ln, i) => {
          const yy = h / 2 + (i - (lines.length - 1) / 2) * (fs + 14);
          x.fillText(ln, w / 2, yy, w - 40);
        });
        x.strokeStyle = 'rgba(240,240,225,0.25)'; x.lineWidth = 2;
        x.beginPath(); x.moveTo(30, h - 30); x.lineTo(w * 0.6, h - 34); x.stroke();
      });
    });
  };

  T.sign = function (text, color) {
    return cached('sign:' + text + ':' + color, function () {
      return mkTex(512, 128, function (x, w, h) {
        x.fillStyle = '#14201c'; x.fillRect(0, 0, w, h);
        x.strokeStyle = color || '#7fe0c8'; x.lineWidth = 5; x.strokeRect(6, 6, w - 12, h - 12);
        x.fillStyle = color || '#aef5e2';
        x.textAlign = 'center'; x.textBaseline = 'middle';
        x.font = '800 48px "Noto Sans CJK KR", sans-serif';
        x.fillText(text, w / 2, h / 2 + 2, w - 40);
      });
    });
  };

  T.ofuda = function (variant) {
    return cached('ofuda:' + variant, function () {
      return mkTex(128, 320, function (x, w, h) {
        x.fillStyle = '#e6d9a8'; x.fillRect(0, 0, w, h);
        x.strokeStyle = 'rgba(120,90,40,0.6)'; x.lineWidth = 4; x.strokeRect(4, 4, w - 8, h - 8);
        const ink = variant === 'red' ? '#a8141c' : '#1a1410';
        x.strokeStyle = ink; x.fillStyle = ink;
        x.lineWidth = 7; x.lineCap = 'round';
        // 부적 글자(가짜 주문) 손그림
        const r = rnd(variant ? 91 : 37);
        x.beginPath(); x.moveTo(64, 22); x.lineTo(64, 60); x.moveTo(44, 36); x.lineTo(84, 36); x.moveTo(44, 36); x.lineTo(34, 56); x.moveTo(84, 36); x.lineTo(94, 56); x.stroke();
        x.beginPath(); x.moveTo(34, 76); x.lineTo(94, 76); x.lineTo(94, 108); x.lineTo(34, 108); x.closePath(); x.stroke();
        x.beginPath(); x.moveTo(64, 76); x.lineTo(64, 128); x.stroke();
        x.beginPath(); x.moveTo(40, 122); x.lineTo(88, 122); x.moveTo(40, 122); x.lineTo(30, 146); x.moveTo(88, 122); x.lineTo(98, 146); x.stroke();
        x.beginPath(); x.arc(64, 176, 26, 0, 7); x.stroke();
        x.beginPath(); x.moveTo(38, 176); x.lineTo(90, 176); x.moveTo(64, 150); x.lineTo(64, 202); x.stroke();
        x.beginPath(); x.moveTo(36, 224); x.lineTo(92, 224); x.lineTo(92, 252); x.lineTo(36, 252); x.closePath(); x.stroke();
        x.beginPath(); x.moveTo(64, 224); x.lineTo(64, 290); x.moveTo(44, 272); x.lineTo(84, 272); x.stroke();
        // 얼룩
        for (let i = 0; i < 8; i++) { x.fillStyle = 'rgba(90,60,30,' + (0.06 + r() * 0.12) + ')'; x.beginPath(); x.arc(r() * w, r() * h, 4 + r() * 12, 0, 7); x.fill(); }
      });
    });
  };

  T.paper = function (kind) {
    return cached('paper:' + kind, function () {
      return mkTex(128, 256, function (x, w, h) {
        x.fillStyle = kind === 'talisman' ? '#e9dca6' : '#d8d2be'; x.fillRect(0, 0, w, h);
        x.strokeStyle = 'rgba(80,60,30,0.55)'; x.lineWidth = 3; x.strokeRect(3, 3, w - 6, h - 6);
        x.strokeStyle = kind === 'talisman' ? '#a01018' : '#2a2a35'; x.lineWidth = 3;
        const r = rnd(kind === 'talisman' ? 5 : 9);
        if (kind === 'talisman') {
          x.beginPath(); x.moveTo(64, 20); x.lineTo(64, 140); x.moveTo(36, 44); x.lineTo(92, 44); x.moveTo(42, 80); x.lineTo(86, 80); x.moveTo(38, 112); x.lineTo(90, 112); x.stroke();
          x.beginPath(); x.arc(64, 80, 20, 0, 7); x.stroke();
        } else {
          for (let i = 0; i < 7; i++) { const yy = 28 + i * 17; x.beginPath(); x.moveTo(14, yy); x.lineTo(14 + 60 + r() * 40, yy); x.stroke(); }
          x.strokeStyle = 'rgba(150,30,30,0.7)'; x.beginPath(); x.arc(88, 118, 15, 0, 7); x.stroke();
        }
      });
    });
  };

  T.runeRing = function (color) {
    return cached('ring:' + color, function () {
      return mkTex(256, 256, function (x, w, h) {
        x.clearRect(0, 0, w, h);
        x.strokeStyle = hexCss(color, 0.95); x.lineWidth = 6;
        x.beginPath(); x.arc(128, 128, 104, 0, 7); x.stroke();
        x.lineWidth = 2; x.beginPath(); x.arc(128, 128, 86, 0, 7); x.stroke();
        for (let i = 0; i < 12; i++) {
          const a = i * Math.PI / 6;
          x.beginPath(); x.moveTo(128 + Math.cos(a) * 88, 128 + Math.sin(a) * 88); x.lineTo(128 + Math.cos(a) * 102, 128 + Math.sin(a) * 102); x.stroke();
        }
        x.beginPath(); x.arc(128, 128, 44, 0, 7); x.stroke();
        x.beginPath(); x.moveTo(128, 40); x.lineTo(128, 216); x.moveTo(40, 128); x.lineTo(216, 128); x.stroke();
      });
    });
  };

  T.spiral = function (color) {
    return cached('spiral:' + color, function () {
      return mkTex(256, 256, function (x, w, h) {
        x.clearRect(0, 0, w, h);
        x.strokeStyle = hexCss(color, 0.9); x.lineWidth = 5; x.lineCap = 'round';
        x.beginPath();
        for (let i = 0; i < 90; i++) {
          const a = i * 0.22, rr = 3 + i * 1.35;
          const px = 128 + Math.cos(a) * rr, py = 128 + Math.sin(a) * rr;
          if (i === 0) x.moveTo(px, py); else x.lineTo(px, py);
        }
        x.stroke();
        const g = x.createRadialGradient(128, 128, 2, 128, 128, 120);
        g.addColorStop(0, hexCss(0xffffff, 0.35)); g.addColorStop(0.4, hexCss(color, 0.35)); g.addColorStop(1, hexCss(color, 0));
        x.fillStyle = g; x.fillRect(0, 0, w, h);
      });
    });
  };

  T.glow = function () {
    return cached('glow', function () {
      return mkTex(128, 128, function (x, w, h) {
        x.clearRect(0, 0, w, h);
        const g = x.createRadialGradient(64, 64, 0, 64, 64, 64);
        g.addColorStop(0, 'rgba(255,255,255,1)'); g.addColorStop(0.35, 'rgba(255,255,255,0.5)'); g.addColorStop(1, 'rgba(255,255,255,0)');
        x.fillStyle = g; x.fillRect(0, 0, w, h);
      });
    });
  };

  T.rainWindow = function (tint) {
    return cached('win:' + tint, function () {
      return mkTex(256, 256, function (x, w, h) {
        const g = x.createLinearGradient(0, 0, 0, h);
        const tc = WG.U.hexRgb(tint);
        g.addColorStop(0, 'rgb(' + Math.round(tc[0] * 0.12) + ',' + Math.round(tc[1] * 0.14) + ',' + Math.round(tc[2] * 0.18) + ')');
        g.addColorStop(0.55, 'rgb(' + Math.round(tc[0] * 0.3) + ',' + Math.round(tc[1] * 0.34) + ',' + Math.round(tc[2] * 0.44) + ')');
        g.addColorStop(1, 'rgb(' + Math.round(tc[0] * 0.16) + ',' + Math.round(tc[1] * 0.2) + ',' + Math.round(tc[2] * 0.28) + ')');
        x.fillStyle = g; x.fillRect(0, 0, w, h);
        const r = rnd(tint + 71);
        // 빗줄기
        for (let i = 0; i < 70; i++) {
          const rx = r() * w * 1.3, ry = r() * h, len = 12 + r() * 34;
          x.strokeStyle = 'rgba(190,225,255,' + (0.08 + r() * 0.24) + ')'; x.lineWidth = 1 + r() * 1.2;
          x.beginPath(); x.moveTo(rx, ry); x.lineTo(rx - len * 0.32, ry + len); x.stroke();
        }
        // 유리 물방울 / 김
        for (let i = 0; i < 24; i++) {
          x.fillStyle = 'rgba(200,230,255,0.12)';
          x.beginPath(); x.arc(r() * w, r() * h, 1.5 + r() * 3, 0, 7); x.fill();
        }
        // 창틀 십자
        x.strokeStyle = 'rgba(20,26,32,0.95)'; x.lineWidth = 10;
        x.beginPath(); x.moveTo(w / 2, 0); x.lineTo(w / 2, h); x.moveTo(0, h / 2); x.lineTo(w, h / 2); x.stroke();
        x.strokeStyle = 'rgba(60,72,84,0.9)'; x.lineWidth = 14; x.strokeRect(0, 0, w, h);
        // 창 밖 나뭇가지 실루엣
        x.strokeStyle = 'rgba(5,10,14,0.7)'; x.lineWidth = 5;
        x.beginPath(); x.moveTo(20, h * 0.9); x.quadraticCurveTo(70, h * 0.5, 120, h * 0.3); x.stroke();
        x.beginPath(); x.moveTo(100, h * 0.4); x.quadraticCurveTo(140, h * 0.3, 175, h * 0.15); x.stroke();
      });
    });
  };

  T.clock = function () {
    return cached('clock', function () {
      return mkTex(128, 128, function (x, w, h) {
        x.fillStyle = '#d8d4c4'; x.beginPath(); x.arc(64, 64, 58, 0, 7); x.fill();
        x.strokeStyle = '#1a1a20'; x.lineWidth = 5; x.beginPath(); x.arc(64, 64, 58, 0, 7); x.stroke();
        x.lineWidth = 3;
        for (let i = 0; i < 12; i++) {
          const a = i * Math.PI / 6;
          x.beginPath(); x.moveTo(64 + Math.cos(a) * 46, 64 + Math.sin(a) * 46); x.lineTo(64 + Math.cos(a) * 54, 64 + Math.sin(a) * 54); x.stroke();
        }
        x.lineWidth = 6; x.beginPath(); x.moveTo(64, 64); x.lineTo(64 + Math.cos(-1.2) * 30, 64 + Math.sin(-1.2) * 30); x.stroke();
        x.lineWidth = 4; x.beginPath(); x.moveTo(64, 64); x.lineTo(64 + Math.cos(1.9) * 42, 64 + Math.sin(1.9) * 42); x.stroke();
        x.fillStyle = '#8a1414'; x.beginPath(); x.arc(64, 64, 5, 0, 7); x.fill();
      }, { linear: true });
    });
  };

  T.stele = function () {
    return cached('stele', function () {
      return mkTex(256, 384, function (x, w, h) {
        x.fillStyle = '#4a4e48'; x.fillRect(0, 0, w, h);
        const r = rnd(99);
        for (let i = 0; i < 60; i++) { x.fillStyle = 'rgba(' + (20 + r() * 50) + ',' + (30 + r() * 50) + ',' + (26 + r() * 40) + ',0.2)'; x.beginPath(); x.ellipse(r() * w, r() * h, 8 + r() * 30, 5 + r() * 16, r() * 3, 0, 7); x.fill(); }
        x.strokeStyle = 'rgba(15,20,15,0.5)'; x.lineWidth = 3;
        x.beginPath(); x.moveTo(40, 40); x.lineTo(70, 110); x.lineTo(52, 160); x.lineTo(96, 230); x.stroke();
        // 세로쓰기 붉은 글자
        x.fillStyle = '#9c1c1c';
        x.font = '800 52px "Noto Serif CJK KR", serif'; x.textAlign = 'center'; x.textBaseline = 'middle';
        '봉인기록'.split('').forEach((ch, i) => x.fillText(ch, w / 2, 76 + i * 74));
        x.strokeStyle = 'rgba(30,30,30,0.5)'; x.lineWidth = 4; x.strokeRect(16, 16, w - 32, h - 32);
      });
    });
  };

  T.runeStone = function (color) {
    return cached('runestone:' + color, function () {
      return mkTex(128, 160, function (x, w, h) {
        x.clearRect(0, 0, w, h);
        x.strokeStyle = hexCss(color, 0.95); x.lineWidth = 6; x.lineCap = 'round';
        x.beginPath(); x.moveTo(64, 18); x.lineTo(64, 142); x.moveTo(64, 48); x.lineTo(32, 78); x.moveTo(64, 48); x.lineTo(96, 78);
        x.moveTo(64, 84); x.lineTo(34, 118); x.moveTo(64, 84); x.lineTo(94, 118); x.stroke();
        x.beginPath(); x.arc(64, 110, 20, 0, 7); x.stroke();
        const g = x.createRadialGradient(64, 80, 2, 64, 80, 78);
        g.addColorStop(0, hexCss(color, 0.4)); g.addColorStop(1, hexCss(color, 0));
        x.fillStyle = g; x.fillRect(0, 0, w, h);
      });
    });
  };

  // ── 재질 ───────────────────────────────────────────────
  T.lam = function (color, opts) {
    return new THREE.MeshLambertMaterial(Object.assign({ color: color }, opts || {}));
  };
  T.bas = function (color, opts) {
    return new THREE.MeshBasicMaterial(Object.assign({ color: color }, opts || {}));
  };
  T.phong = function (color, opts) {
    return new THREE.MeshPhongMaterial(Object.assign({ color: color, shininess: 55, specular: 0x88aabb }, opts || {}));
  };
  T.texLam = function (texture, opts) {
    return new THREE.MeshLambertMaterial(Object.assign({ map: texture }, opts || {}));
  };
  T.sprite = function (tex, color, opacity, blending) {
    const m = new THREE.MeshBasicMaterial({
      map: tex, color: color, transparent: true, opacity: opacity == null ? 1 : opacity,
      blending: blending ? THREE.AdditiveBlending : THREE.NormalBlending, depthWrite: false, side: THREE.DoubleSide,
    });
    return m;
  };

  T.mesh = function (geo, mat, x, y, z, parent) {
    const m = new THREE.Mesh(geo, mat);
    if (x != null) m.position.set(x, y || 0, z || 0);
    if (parent) parent.add(m);
    return m;
  };
  T.box = function (w, h, d, mat, x, y, z, parent) {
    return T.mesh(new THREE.BoxGeometry(w, h, d), mat, x, y, z, parent);
  };
  T.cyl = function (rt, rb, h, mat, x, y, z, parent, seg) {
    return T.mesh(new THREE.CylinderGeometry(rt, rb, h, seg || 8), mat, x, y, z, parent);
  };
  T.sph = function (r, mat, x, y, z, parent, seg) {
    return T.mesh(new THREE.SphereGeometry(r, seg || 10, seg ? seg - 2 : 8), mat, x, y, z, parent);
  };
  T.cone = function (r, h, mat, x, y, z, parent, seg) {
    return T.mesh(new THREE.ConeGeometry(r, h, seg || 8), mat, x, y, z, parent);
  };
})();
