/* =========================================================================
   야간 당직 : 13번 문  —  render2d.js
   Canvas 2D 3D 폴백 렌더러

   피클 앱(iOS WKWebView)처럼 WebGL 컨텍스트를 못 쓰는 환경에서
   render.js(Renderer) 와 같은 인터페이스로 그대로 동작한다.

     init(canvas) · setStage(stage) · resize(cssW, cssH, dpr)
     setQuality(scale) · render(state) · canvas

   - 그리드 DDA 레이캐스팅(벽/문) + Pitch 오프셋(horizon = H*0.5 + pitch*H*0.42)
   - 손전등 원뿔 광원 · 깜빡이는 형광등 · 붉은 비상등 · 거리 안개
   - 사물함 · 문 번호 표찰 · 퓨즈 · AI 동료(손전등) · 괴물(러시/속삭임/붉은 눈/추격자)
   - 데미지 · 글리치 · 페이드 · 사물함 문틈 슬랫
   ========================================================================= */
(function (NS) {
  'use strict';

  /* ---------------------------------------------------------------- utils */
  const clamp = (v, a, b) => (v < a ? a : v > b ? b : v);
  function smoothstep(e0, e1, x) {
    const t = clamp((x - e0) / (e1 - e0 || 1e-6), 0, 1);
    return t * t * (3 - 2 * t);
  }
  function hash1(n) {
    const s = Math.sin(n * 127.1 + 311.7) * 43758.5453123;
    return s - Math.floor(s);
  }
  function mk(w, h) {
    const c = document.createElement('canvas');
    c.width = Math.max(1, w | 0); c.height = Math.max(1, h | 0);
    return c;
  }
  function by255(v) { return v < 0 ? 0 : v > 255 ? 255 : v | 0; }
  function lum0(L) { return Math.max(L[0], L[1], L[2]); }
  function rgb(r, g, b) { return 'rgb(' + by255(r) + ',' + by255(g) + ',' + by255(b) + ')'; }

  /* GL 셰이더와 같은 ACES 근사 + 감마 0.92 톤매핑 LUT */
  const TN = 1024;
  const TONE = new Float32Array(TN);
  for (let i = 0; i < TN; i++) {
    let v = i / 256;
    v = (v * (2.51 * v + 0.03)) / (v * (2.43 * v + 0.59) + 0.14);
    v = Math.pow(clamp(v, 0, 1), 0.92);
    TONE[i] = v;
  }
  const tone = v => TONE[v <= 0 ? 0 : v >= 3.996 ? TN - 1 : (v * 256) | 0] * 255;

  const nowMs = () => (typeof performance !== 'undefined' && performance.now) ? performance.now() : Date.now();

  /* ------------------------------------------------------------ 스프라이트 아트 */
  function artBlob() {
    const c = mk(64, 64), g = c.getContext('2d');
    const gr = g.createRadialGradient(32, 32, 0, 32, 32, 32);
    gr.addColorStop(0, 'rgba(255,255,255,1)');
    gr.addColorStop(0.28, 'rgba(255,255,255,0.62)');
    gr.addColorStop(0.62, 'rgba(255,255,255,0.18)');
    gr.addColorStop(1, 'rgba(255,255,255,0)');
    g.fillStyle = gr;
    g.fillRect(0, 0, 64, 64);
    return c;
  }

  function artNoise() {
    const c = mk(128, 128), g = c.getContext('2d');
    const im = g.createImageData(128, 128);
    for (let i = 0; i < 128 * 128; i++) {
      const v = 128 + (Math.random() - 0.5) * 170;
      im.data[i * 4] = v; im.data[i * 4 + 1] = v; im.data[i * 4 + 2] = v; im.data[i * 4 + 3] = 255;
    }
    g.putImageData(im, 0, 0);
    return c;
  }

  /* 사물함 문 (0.95m x 2.0m) */
  function artLocker() {
    const W = 64, H = 160, c = mk(W, H), g = c.getContext('2d');
    const gr = g.createLinearGradient(0, 0, 0, H);
    gr.addColorStop(0, '#46525f');
    gr.addColorStop(0.45, '#3a4551');
    gr.addColorStop(1, '#232b35');
    g.fillStyle = gr;
    g.fillRect(0, 0, W, H);
    g.fillStyle = 'rgba(0,0,0,0.18)';
    g.fillRect(5, 6, W - 10, H - 12);
    g.strokeStyle = 'rgba(190,208,225,0.20)';
    g.lineWidth = 1;
    g.strokeRect(5.5, 6.5, W - 11, H - 13);
    g.strokeStyle = 'rgba(160,180,200,0.26)';
    g.lineWidth = 2;
    g.strokeRect(1, 1, W - 2, H - 2);
    // 환기 슬랫 4줄
    for (let i = 0; i < 4; i++) {
      const y = 20 + i * 7;
      g.fillStyle = 'rgba(0,0,0,0.8)';
      g.fillRect(11, y, W - 22, 2);
      g.fillStyle = 'rgba(205,222,240,0.16)';
      g.fillRect(11, y + 2, W - 22, 1);
    }
    // 번호판
    g.fillStyle = '#7d8794';
    g.fillRect(W / 2 - 7, 48, 14, 8);
    g.fillStyle = 'rgba(0,0,0,0.5)';
    g.fillRect(W / 2 - 7, 50, 14, 1);
    // 손잡이
    g.fillStyle = '#8b939c';
    g.fillRect(W - 15, 76, 4, 26);
    g.fillStyle = 'rgba(0,0,0,0.5)';
    g.fillRect(W - 15, 76, 1, 26);
    // 상단 통풍구 / 하단 긁힘
    g.fillStyle = 'rgba(0,0,0,0.6)';
    g.fillRect(7, 3, W - 14, 3);
    g.fillStyle = 'rgba(10,16,24,0.35)';
    g.fillRect(4, H - 26, W - 8, 22);
    g.fillStyle = 'rgba(210,225,245,0.06)';
    g.fillRect(9, H - 40, 6, 18);
    return c;
  }

  /* 퓨즈 (0.16m x 0.26m) */
  function artFuse() {
    const W = 36, H = 56, c = mk(W, H), g = c.getContext('2d');
    g.fillStyle = '#d8cbb0';
    g.beginPath();
    g.ellipse(W / 2, H * 0.42, 9, 17, 0, 0, Math.PI * 2);
    g.fill();
    g.fillStyle = '#9c8f76';
    g.fillRect(W / 2 - 11, 6, 22, 6);
    g.fillRect(W / 2 - 11, H - 12, 22, 6);
    g.fillStyle = 'rgba(255,170,60,0.9)';
    g.fillRect(W / 2 - 2, 18, 4, H - 36);
    g.fillStyle = 'rgba(255,255,255,0.5)';
    g.fillRect(W / 2 - 5, 22, 2, H - 44);
    return c;
  }

  /* 비상 유도등 (0.46m x 0.2m) */
  function artSign() {
    const W = 56, H = 26, c = mk(W, H), g = c.getContext('2d');
    g.fillStyle = '#0d3b21';
    g.fillRect(0, 0, W, H);
    g.fillStyle = '#2ad46a';
    g.fillRect(2, 2, W - 4, H - 4);
    g.fillStyle = '#0a2415';
    // 문 + 화살표 픽토그램
    g.fillRect(9, 8, 9, 12);
    g.fillStyle = '#2ad46a';
    g.fillRect(11, 10, 5, 8);
    g.fillStyle = '#0a2415';
    g.beginPath();
    g.moveTo(26, 13); g.lineTo(36, 6); g.lineTo(36, 10); g.lineTo(46, 10);
    g.lineTo(46, 16); g.lineTo(36, 16); g.lineTo(36, 20);
    g.closePath(); g.fill();
    return c;
  }


  /* 소품 (상자/의자/침대/양동이/책상/소화기) */
  function artCrate() {
    const c = mk(64, 64), g = c.getContext('2d');
    g.fillStyle = '#3a2a19'; g.fillRect(2, 4, 60, 58);
    g.fillStyle = 'rgba(0,0,0,0.35)'; g.fillRect(2, 4, 60, 6);
    g.strokeStyle = 'rgba(120,90,50,0.45)'; g.lineWidth = 3;
    g.strokeRect(4, 6, 56, 54);
    g.beginPath(); g.moveTo(4, 6); g.lineTo(60, 60); g.moveTo(60, 6); g.lineTo(4, 60); g.stroke();
    g.fillStyle = 'rgba(70,38,16,0.5)'; g.fillRect(2, 52, 60, 10);
    return c;
  }
  function artChair() {
    const c = mk(48, 72), g = c.getContext('2d');
    g.fillStyle = '#2c2a22';
    g.fillRect(6, 4, 36, 8);          // 등받이 상단
    g.fillRect(8, 4, 5, 46);          // 등받이 기둥
    g.fillRect(35, 4, 5, 46);
    g.fillStyle = '#332f24'; g.fillRect(8, 30, 32, 8);   // 좌판
    g.fillStyle = '#242219';
    g.fillRect(11, 38, 4, 30); g.fillRect(33, 38, 4, 30);
    g.fillRect(9, 66, 8, 4); g.fillRect(31, 66, 8, 4);
    return c;
  }
  function artGurney() {
    const c = mk(96, 48), g = c.getContext('2d');
    g.fillStyle = '#5b6058'; g.fillRect(4, 14, 88, 10);        // 매트리스
    g.fillStyle = '#8d938a'; g.fillRect(4, 12, 88, 5);
    g.fillStyle = 'rgba(120,20,18,0.45)'; g.fillRect(18, 14, 26, 6);
    g.strokeStyle = '#3a3f39'; g.lineWidth = 4;
    g.beginPath(); g.moveTo(12, 24); g.lineTo(12, 44); g.moveTo(84, 24); g.lineTo(84, 44); g.stroke();
    g.strokeStyle = '#4a4f48'; g.lineWidth = 3;
    g.beginPath(); g.moveTo(4, 8); g.lineTo(4, 22); g.moveTo(92, 8); g.lineTo(92, 22); g.stroke();
    return c;
  }
  function artBucket() {
    const c = mk(32, 32), g = c.getContext('2d');
    g.fillStyle = '#3a4038';
    g.beginPath(); g.moveTo(7, 8); g.lineTo(25, 8); g.lineTo(22, 30); g.lineTo(10, 30); g.closePath(); g.fill();
    g.strokeStyle = '#5c635a'; g.lineWidth = 2;
    g.beginPath(); g.arc(16, 9, 8, Math.PI, 0); g.stroke();
    g.fillStyle = 'rgba(120,140,120,0.25)'; g.fillRect(11, 18, 10, 4);
    return c;
  }
  function artDesk() {
    const c = mk(72, 56), g = c.getContext('2d');
    g.fillStyle = '#3a3126'; g.fillRect(4, 14, 64, 7);
    g.fillStyle = '#241f18'; g.fillRect(7, 21, 6, 32); g.fillRect(59, 21, 6, 32);
    g.fillStyle = '#2c251b'; g.fillRect(13, 21, 46, 24);
    g.fillStyle = '#191510'; g.fillRect(16, 25, 18, 6); g.fillRect(38, 25, 18, 6);
    return c;
  }
  function artExt() {
    const c = mk(24, 56), g = c.getContext('2d');
    g.fillStyle = '#7a1c16'; g.fillRect(7, 10, 10, 34);
    g.fillStyle = '#a8322a'; g.fillRect(7, 10, 4, 34);
    g.fillStyle = '#42423c'; g.fillRect(10, 4, 4, 8); g.fillRect(9, 42, 6, 10);
    g.fillStyle = '#cfc8b4'; g.fillRect(8, 20, 8, 6);
    return c;
  }

  /* 수색 캐비닛 (1.06m x 1.66m) */
  function artCabinet() {
    const W = 72, H = 112, c = mk(W, H), g = c.getContext('2d');
    const gr = g.createLinearGradient(0, 0, 0, H);
    gr.addColorStop(0, '#343b36');
    gr.addColorStop(0.5, '#2a302c');
    gr.addColorStop(1, '#171c1a');
    g.fillStyle = gr; g.fillRect(0, 0, W, H);
    // 두 짝 문
    g.fillStyle = 'rgba(0,0,0,0.30)';
    g.fillRect(2, 3, W / 2 - 4, H - 6);
    g.fillRect(W / 2 + 2, 3, W / 2 - 4, H - 6);
    g.strokeStyle = 'rgba(150,168,155,0.18)'; g.lineWidth = 1;
    g.strokeRect(2 && 2.5, 3.5, W / 2 - 5, H - 7);
    g.strokeRect(W / 2 + 2.5, 3.5, W / 2 - 5, H - 7);
    // 손잡이
    g.fillStyle = '#7a6636';
    g.fillRect(W / 2 - 7, H * 0.46, 3, 12);
    g.fillRect(W / 2 + 4, H * 0.46, 3, 12);
    // 상단 환기 슬랫
    g.fillStyle = 'rgba(0,0,0,0.65)';
    for (let i = 0; i < 3; i++) g.fillRect(12, 8 + i * 3, W - 24, 1.5);
    // 하단 녹
    g.fillStyle = 'rgba(78,40,18,0.5)'; g.fillRect(2, H - 22, W - 4, 20);
    g.fillStyle = 'rgba(60,92,60,0.16)'; g.fillRect(6, H - 40, 5, 26);
    return c;
  }

  /* 게시판 */
  function artBoard() {
    const W = 96, H = 64, c = mk(W, H), g = c.getContext('2d');
    g.fillStyle = '#3a2a18'; g.fillRect(0, 0, W, H);
    g.fillStyle = '#4a3820'; g.fillRect(3, 3, W - 6, H - 6);
    g.fillStyle = 'rgba(0,0,0,0.22)';
    for (let i = 0; i < 26; i++) g.fillRect(3 + (i * 37) % (W - 8), 3 + (i * 23) % (H - 8), 2, 2);
    // 종이 여러 장
    for (let i = 0; i < 5; i++) {
      const x = 6 + (i % 3) * 28 + (i > 2 ? 12 : 0), y = 6 + Math.floor(i / 3) * 26;
      g.fillStyle = 'rgba(212,206,186,0.86)';
      g.fillRect(x, y, 20, 16);
      g.fillStyle = 'rgba(60,58,52,0.55)';
      for (let l = 0; l < 3; l++) g.fillRect(x + 2, y + 3 + l * 3, 15, 1);
    }
    return c;
  }

  /* 쓰레기통 */
  function artTrash() {
    const W = 40, H = 40, c = mk(W, H), g = c.getContext('2d');
    g.fillStyle = '#2c3230';
    g.beginPath(); g.moveTo(9, 10); g.lineTo(31, 10); g.lineTo(28, 38); g.lineTo(12, 38); g.closePath(); g.fill();
    g.fillStyle = 'rgba(0,0,0,0.45)'; g.fillRect(9, 10, 22, 3);
    g.fillStyle = 'rgba(190,184,160,0.25)'; g.fillRect(14, 6, 8, 5);
    g.fillStyle = 'rgba(70,38,16,0.45)'; g.fillRect(12, 30, 16, 8);
    return c;
  }

  /* 상자 더미 */
  function artCrateStack() {
    const c = mk(64, 72), g = c.getContext('2d');
    g.fillStyle = '#3a2a19'; g.fillRect(4, 26, 56, 42);
    g.fillStyle = '#33241a'; g.fillRect(10, 4, 40, 24);
    g.strokeStyle = 'rgba(120,90,50,0.45)'; g.lineWidth = 2;
    g.strokeRect(4, 26, 56, 42); g.strokeRect(10, 4, 40, 24);
    g.fillStyle = 'rgba(70,38,16,0.5)'; g.fillRect(4, 58, 56, 10);
    return c;
  }

  /* 출구 문 (3m x 3m 포털 면) */
  function artDoor(stage, open) {
    const S = 192, c = mk(S, S), g = c.getContext('2d');
    const iron = !!(stage.door && stage.door.kind === 'iron');
    const X = t => (t + 1.5) / 3 * S;
    const Y = y => S - (y / 3) * S;
    // 콘크리트 벽면
    const bg = g.createLinearGradient(0, 0, 0, S);
    bg.addColorStop(0, '#1b1d19');
    bg.addColorStop(1, '#22241f');
    g.fillStyle = bg;
    g.fillRect(0, 0, S, S);
    // 콘크리트 얼룩
    for (let i = 0; i < 40; i++) {
      const x = hash1(i * 3.1) * S, y = hash1(i * 7.7) * S * 0.7;
      g.fillStyle = 'rgba(0,0,0,' + (0.04 + hash1(i) * 0.06) + ')';
      g.fillRect(x, y, 3 + hash1(i * 5) * 9, 2 + hash1(i * 9) * 5);
    }
    // 하단 타일
    g.fillStyle = '#1a231e';
    g.fillRect(0, Y(1.06), S, S - Y(1.06));
    g.fillStyle = 'rgba(0,0,0,0.4)';
    for (let x = 0; x <= S; x += 19) g.fillRect(x, Y(1.06), 1, S - Y(1.06));
    g.fillStyle = 'rgba(150,175,160,0.05)';
    for (let x = 2; x <= S; x += 19) g.fillRect(x, Y(1.06), 1, S - Y(1.06));
    // 걸레받이
    g.fillStyle = '#282c28';
    g.fillRect(0, Y(0.14), S, Y(0) - Y(0.14));
    // 좌우 포털 패널 경계
    g.fillStyle = 'rgba(0,0,0,0.55)';
    g.fillRect(X(-0.80), Y(2.34), 2, Y(0) - Y(2.34));
    g.fillRect(X(0.775), Y(2.34), 2, Y(0) - Y(2.34));
    const x0 = X(-0.775), x1 = X(0.775), y0 = Y(2.32), y1 = Y(0);
    if (!open) {
      const gr = g.createLinearGradient(x0, 0, x1, 0);
      if (iron) {
        gr.addColorStop(0, '#282c30');
        gr.addColorStop(0.4, '#3b4147');
        gr.addColorStop(1, '#1d2124');
      } else {
        gr.addColorStop(0, '#3a2a1b');
        gr.addColorStop(0.4, '#4c3723');
        gr.addColorStop(1, '#2c2014');
      }
      g.fillStyle = gr;
      g.fillRect(x0, y0, x1 - x0, y1 - y0);
      if (iron) {
        // 가로 보강대 · 리벳 · 관찰창
        g.fillStyle = 'rgba(90,64,42,0.55)';
        for (let i = 0; i < 3; i++) g.fillRect(x0 + 4, Y(0.46 + i * 0.66) - 2, x1 - x0 - 8, 3);
        g.fillStyle = 'rgba(160,140,90,0.5)';
        for (let i = 0; i < 8; i++) g.fillRect(x0 + 9 + (i % 4) * 19, Y(0.24 + Math.floor(i / 4) * 1.7), 2, 2);
        g.fillStyle = 'rgba(10,12,14,0.9)';
        g.fillRect(x0 + (x1 - x0) * 0.36, Y(2.02), (x1 - x0) * 0.28, Y(1.7) - Y(2.02));
        g.fillStyle = 'rgba(120,150,170,0.16)';
        g.fillRect(x0 + (x1 - x0) * 0.37, Y(2.0), (x1 - x0) * 0.26, Y(1.72) - Y(2.0));
      }
      // 패널 몰딩
      g.strokeStyle = 'rgba(0,0,0,0.5)';
      g.lineWidth = 2;
      g.strokeRect(x0 + 7, Y(1.92), x1 - x0 - 14, Y(1.44) - Y(1.92));
      g.strokeRect(x0 + 7, Y(1.06), x1 - x0 - 14, Y(0.40) - Y(1.06));
      g.strokeStyle = 'rgba(220,196,152,0.10)';
      g.lineWidth = 1;
      g.strokeRect(x0 + 9, Y(1.90), x1 - x0 - 18, Y(1.46) - Y(1.90));
      g.strokeRect(x0 + 9, Y(1.04), x1 - x0 - 18, Y(0.42) - Y(1.04));
      // 문 번호 표찰
      const px = X(0), py = Y(1.62);
      g.fillStyle = 'rgba(0,0,0,0.5)';
      g.fillRect(px - 15, py - 8, 30, 17);
      g.fillStyle = '#b7af98';
      g.fillRect(px - 14, py - 7, 28, 15);
      g.fillStyle = '#1b1a16';
      g.font = 'bold 12px sans-serif';
      g.textAlign = 'center';
      g.textBaseline = 'middle';
      g.fillText(String(stage.door.number), px, py + 1);
      // 손잡이 / 경첩
      g.fillStyle = '#8a7334';
      g.fillRect(X(0.60), Y(1.12), 5, 4);
      g.fillRect(X(0.60), Y(1.06), 4, 30);
      g.fillStyle = '#55564e';
      g.fillRect(X(-0.75), Y(1.90), 3, 9);
      g.fillRect(X(-0.75), Y(0.50), 3, 9);
    } else {
      const gr = g.createLinearGradient(0, y0, 0, y1);
      gr.addColorStop(0, '#05070a');
      gr.addColorStop(0.65, '#070a0c');
      gr.addColorStop(1, '#0c1213');
      g.fillStyle = gr;
      g.fillRect(x0, y0, x1 - x0, y1 - y0);
      // 너머 바닥 / 복도 빛
      g.fillStyle = 'rgba(140,170,160,0.10)';
      g.fillRect(x0, y1 - 12, x1 - x0, 12);
      g.fillStyle = 'rgba(140,170,160,0.05)';
      g.fillRect(x0 + 8, y0 + 12, x1 - x0 - 16, y1 - y0 - 24);
      // 열린 문짝(경첩 쪽으로 밀려 남은 단면)
      g.fillStyle = iron ? '#2a2e32' : '#3a2a1b';
      g.beginPath();
      g.moveTo(x0, y0);
      g.lineTo(x0 + 16, y0 + 10);
      g.lineTo(x0 + 16, y1 - 2);
      g.lineTo(x0, y1);
      g.closePath();
      g.fill();
      g.fillStyle = 'rgba(0,0,0,0.45)';
      g.fill();
      g.fillStyle = 'rgba(220,196,152,0.06)';
      g.fillRect(x0 + 14, y0 + 12, 1, y1 - y0 - 16);
    }
    // 문 위 큰 번호 표찰
    g.fillStyle = '#bdb59e';
    g.fillRect(X(-0.22), Y(2.72), X(0.22) - X(-0.22), Y(2.46) - Y(2.72));
    g.fillStyle = '#22221d';
    g.font = 'bold 15px sans-serif';
    g.textAlign = 'center';
    g.textBaseline = 'middle';
    g.fillText(String(stage.door.number), X(0), (Y(2.72) + Y(2.46)) / 2 + 1);
    if (stage.door.final) {
      g.fillStyle = '#1f8f47';
      g.fillRect(X(-0.30), Y(2.94), X(0.30) - X(-0.30), Y(2.78) - Y(2.94));
      g.fillStyle = '#08200f';
      g.font = 'bold 10px sans-serif';
      g.fillText('EXIT', X(0), (Y(2.94) + Y(2.78)) / 2 + 1);
    }
    return c;
  }

  /* ------------------------------------------------------------ renderer */
  const R2 = {
    is2D: true,

    canvas: null, ctx: null,
    scene: null, sctx: null,
    W: 0, H: 0, cssW: 320, cssH: 480, dpr: 1,
    sceneScale: 0.6, scaleCap: 0.6, scaleMin: 0.28,
    stage: null, zBuf: null, art: null,
    f: 1, horizon: 0, eye: 1.62, time: 0,
    emaMs: 16, frames: 0, lastScaleCheck: 0,
    profile: null,
    dust: null,

    /* -------------------------------------------------- init */
    init(canvas) {
      let cv = canvas, ctx = null;
      try { ctx = cv.getContext('2d', { alpha: false }); } catch (e) { ctx = null; }
      if (!ctx) {
        // 이미 WebGL 컨텍스트가 잡힌 캔버스는 2D 를 돌려주지 않는다 → 캔버스를 새로 만들어 교체
        const ncv = document.createElement('canvas');
        ncv.id = cv.id || 'view';
        if (cv.className) ncv.className = cv.className;
        if (cv.parentNode) cv.parentNode.replaceChild(ncv, cv);
        else document.body.appendChild(ncv);
        cv = ncv;
        try { ctx = cv.getContext('2d', { alpha: false }); } catch (e) { ctx = null; }
        if (!ctx) { try { ctx = cv.getContext('2d'); } catch (e) { ctx = null; } }
      }
      if (!ctx) throw new Error('2D canvas context unavailable');
      this.canvas = cv;
      this.ctx = ctx;
      this.sctx = ctx;          // 그리기는 전부 이 캔버스에 하고 CSS 로 확대한다
      this.zBuf = new Float32Array(16);
      this.art = {
        blob: artBlob(),
        noise: artNoise(),
        locker: artLocker(),
        crate: artCrate(),
        chair: artChair(),
        gurney: artGurney(),
        bucket: artBucket(),
        desk: artDesk(),
        ext: artExt(),
        cabinet: artCabinet(),
        board: artBoard(),
        trash: artTrash(),
        crateStack: artCrateStack(),
        fuse: artFuse(),
        sign: artSign(),
        doorClosed: null,
        doorOpen: null
      };
      this.dust = [];
      for (let i = 0; i < 110; i++) {
        this.dust.push({
          x: (Math.random() - 0.5) * 16,
          y: Math.random() * 2.9 + 0.05,
          z: (Math.random() - 0.5) * 16,
          s: Math.random(),
          ph: Math.random() * 6.283
        });
      }
      this._L = [0, 0, 0];
      this._fogCss = '#080a09';
      return this;
    },

    setStage(stage) {
      this.stage = stage;
      this.art.doorClosed = artDoor(stage, false);
      this.art.doorOpen = artDoor(stage, true);
      const fc = stage.fogCol || [0.03, 0.03, 0.03];
      this._fogCss = rgb(fc[0] * 255 * 1.5, fc[1] * 255 * 1.5, fc[2] * 255 * 1.5);
    },

    resize(cssW, cssH, dpr) {
      this.cssW = Math.max(2, cssW || 2);
      this.cssH = Math.max(2, cssH || 2);
      this.dpr = dpr || 1;
      // 그리기 버퍼 폭 ~620px (모바일 60fps 목표) — CSS 가 화면 크기로 확대한다
      const sw = this.cssW * this.dpr;
      this.scaleCap = clamp(620 / Math.max(1, sw), 0.2, 1);
      this.scaleMin = Math.min(0.34, this.scaleCap * 0.8);
      if (!this.sceneScale || this.sceneScale > this.scaleCap) this.sceneScale = this.scaleCap;
      if (this.sceneScale < this.scaleMin) this.sceneScale = this.scaleMin;
      this._lastW = 0;
      this.emaMs = 8;              // 해상도가 바뀌면 비용 측정도 새로 시작
      this.frames = 0;
      this.lastScaleCheck = 0;
      this.applyScale();
    },

    setQuality(scale) {
      const s = clamp(scale, this.scaleMin, this.scaleCap);
      if (Math.abs(s - this.sceneScale) < 0.01) return;
      this.sceneScale = s;
      this.applyScale();
    },

    applyScale() {
      const w = Math.max(64, Math.round(this.cssW * this.dpr * this.sceneScale));
      const h = Math.max(64, Math.round(this.cssH * this.dpr * this.sceneScale));
      if (w === this.W && h === this.H && this._lastW === w) return;
      this.W = w; this.H = h;
      this._lastW = w;
      this.canvas.width = w;
      this.canvas.height = h;
      this.canvas.style.width = '100%';
      this.canvas.style.height = '100%';
      this.ctx = this.canvas.getContext('2d', { alpha: false }) || this.canvas.getContext('2d');
      this.sctx = this.ctx;
      this.ctx.imageSmoothingEnabled = false;
      this.zBuf = new Float32Array(w);
      this._vigKey = '';
      this._grainPat = null;
    },

    /* -------------------------------------------------- projection helpers */
    sxOf(side, depth) { return this.W * 0.5 + this.f * side / depth; },
    syOf(yWorld, depth) { return this.horizon - this.f * (yWorld - this.eye) / depth; },

    /* 조명 계수 (ambient + 천장등/비상등 + 손전등) → this._L
       nx,ny,nz : 표면 법선(모두 0이면 카메라를 향한 빌보드로 간주) */
    lightAt(x, y, z, cosA, dist, nx, ny, nz) {
      const S = this.stage, L = this._L;
      const amb = S.amb || [0.05, 0.05, 0.05];
      let lr = amb[0] * 1.40, lg = amb[1] * 1.40, lb = amb[2] * 1.40;
      const hasN = !!(nx || ny || nz);
      const lights = this._lights;
      for (let i = 0; i < lights.length; i++) {
        const l = lights[i];
        if (!l) continue;
        const rad = l.radius || 5;
        const dx = l.x - x, dz = l.z - z, dy = (l.y == null ? 2.7 : l.y) - y;
        const d2 = dx * dx + dz * dz + dy * dy;
        if (d2 > rad * rad) continue;
        const d = Math.sqrt(d2) || 1e-4;
        let att = 1 - d / rad;
        att = att * att * att;
        let k = (l.power == null ? 1 : l.power) * (l.flick == null ? 1 : l.flick) * att;
        if (k <= 0.0005) continue;
        if (hasN) {
          let ndl = (dx * nx + dy * ny + dz * nz) / d;
          ndl = ndl < 0 ? 0 : ndl * 0.92 + 0.08;
          k *= ndl;
        }
        const c = l.color || [1, 1, 1];
        lr += c[0] * k;
        lg += c[1] * k;
        lb += c[2] * k;
      }
      // 손전등
      const fo = this._flashOn;
      if (fo > 0.001) {
        const cone = smoothstep(0.66, 0.945, cosA);
        const fatt = 1 / (1 + 0.010 * dist * dist);
        let k = fo * cone * fatt * this._flashPower;
        if (hasN && k > 0.0005) {
          const hx = this._px - x, hy = this.eye - y, hz = this._pz - z;
          const hl = Math.sqrt(hx * hx + hy * hy + hz * hz) || 1e-4;
          let ndl = (hx * nx + hy * ny + hz * nz) / hl;
          ndl = ndl < 0 ? 0 : ndl * 0.9 + 0.1;
          k *= ndl;
        }
        if (k > 0.0005) {
          const fc = this._flashColor;
          lr += fc[0] * k; lg += fc[1] * k; lb += fc[2] * k;
        }
      }
      L[0] = lr; L[1] = lg; L[2] = lb;
      return L;
    },

    /* 벽면 z-버퍼 기준으로 스프라이트 열을 클립 */
    clipCols(x0, x1, depth, y0, y1) {
      const ctx = this.sctx, zb = this.zBuf, W = this.W;
      const xa = Math.max(0, Math.floor(x0)), xb = Math.min(W - 1, Math.ceil(x1));
      if (xb < xa) return false;
      let runStart = -1, any = false;
      ctx.beginPath();
      for (let x = xa; x <= xb; x++) {
        const vis = zb[x] > depth - 0.04;
        if (vis && runStart < 0) runStart = x;
        if ((!vis || x === xb) && runStart >= 0) {
          const end = vis ? x : x - 1;
          ctx.rect(runStart, y0, end - runStart + 1, y1 - y0);
          any = true;
          runStart = -1;
        }
      }
      if (!any) return false;
      ctx.clip();
      return true;
    },

    /* -------------------------------------------------- render */
    render(state) {
      const S = this.stage;
      if (!S || !this.sctx || !this.W || !this.H) return;
      const t0 = nowMs();
      const ctx = this.sctx, W = this.W, H = this.H;
      const cam = state.cam || {};
      const pos = cam.pos || [0, 1.62, 0];
      const dir = cam.dir || [0, 0, 1];
      const px = pos[0], pz = pos[2];
      const yaw = Math.atan2(dir[0], dir[2]);
      const pitch = Math.asin(clamp(dir[1], -1, 1));
      const dirX = Math.sin(yaw), dirZ = Math.cos(yaw);
      const rgtX = -Math.cos(yaw), rgtZ = Math.sin(yaw);
      const f = Math.max(1, (state.proj && state.proj[5] ? state.proj[5] : 1.22) * H * 0.5);
      const horizon = H * 0.5 + pitch * H * 0.42;

      this.f = f;
      this.horizon = horizon;
      this.eye = pos[1];
      this._px = px;
      this._pz = pz;
      this._dirX = dirX; this._dirZ = dirZ;
      this._rgtX = rgtX; this._rgtZ = rgtZ;
      this.time = state.time || 0;
      this._flashOn = state.flashOn == null ? 1 : state.flashOn;
      this._flashPower = state.flashPower == null ? 2.25 : state.flashPower;
      this._flashColor = state.flashColor || [1, 0.94, 0.82];
      this._lights = state.lights || [];
      const expo = state.exposure == null ? 1.25 : state.exposure;
      const fogK = S.fog || 0.06;
      const fogMul = state.fogMul == null ? 1 : state.fogMul;
      const fogD = fogK * fogMul;
      const G = NS.G || {};

      /* ---------- 1) 천장 / 바닥 ---------- */
      const tA = nowMs();
      this.drawBackdrop(state, ctx, W, H, f, horizon, px, pz, dirX, dirZ, rgtX, rgtZ, expo, fogD);

      /* ---------- 2) 벽 / 문 : DDA ---------- */
      const tB = nowMs();
      this.castWalls(state, ctx, W, H, f, horizon, px, pz, dirX, dirZ, rgtX, rgtZ, expo, fogD);

      /* ---------- 3) 스프라이트 (먼 것부터) ---------- */
      const tC = nowMs();
      this.drawSprites(state, ctx, W, H, f, horizon, px, pz, dirX, dirZ, rgtX, rgtZ, expo, G);

      /* ---------- 4) 글로우 합성 ---------- */
      const tD = nowMs();
      this.drawGlows(state, ctx, W, H, f, horizon, px, pz, dirX, dirZ, rgtX, rgtZ);

      /* ---------- 5) 손전등 속 먼지 ---------- */
      const tE = nowMs();
      this.drawDust(state, ctx, W, H, f, horizon, px, pz, dirX, dirZ, rgtX, rgtZ);

      /* ---------- 6) 화면 합성 / 후처리 ---------- */
      const tF = nowMs();
      this.post(state, G);
      const tG = nowMs();
      if (this.profile) {
        this.profile.backdrop = tB - tA;
        this.profile.walls = tC - tB;
        this.profile.sprites = tD - tC;
        this.profile.glows = tE - tD;
        this.profile.dust = tF - tE;
        this.profile.post = tG - tF;
      }

      /* ---------- 7) 적응형 해상도 ---------- */
      const ms = nowMs() - t0;
      this.emaMs = this.emaMs * 0.88 + ms * 0.12;
      this.frames++;
      // 화질 컨트롤러(NS.Quality)가 해상도를 맡으면 여기서는 건드리지 않는다
      const qOwns = !!(NS.Quality && NS.Quality.active);
      if (!qOwns && this.frames > 40 && this.frames - this.lastScaleCheck > 50) {
        this.lastScaleCheck = this.frames;
        if (this.emaMs > 24 && this.sceneScale > this.scaleMin) {
          this.sceneScale = Math.max(this.scaleMin, this.sceneScale * 0.92);
          this.applyScale();
        } else if (this.emaMs < 10 && this.sceneScale < this.scaleCap) {
          this.sceneScale = Math.min(this.scaleCap, this.sceneScale * 1.06);
          this.applyScale();
        }
      }
    },

    /* -------------------------------------------------- 배경(천장/바닥) */
    drawBackdrop(state, ctx, W, H, f, horizon, px, pz, dirX, dirZ, rgtX, rgtZ, expo, fogD) {
      const S = this.stage;
      const WH = S.WALL_H || 3.0;
      const eye = this.eye;
      const tint = S.tint || [1, 1, 1];
      const fc = S.fogCol || [0.03, 0.03, 0.03];
      const fogR = fc[0], fogG = fc[1], fogB = fc[2];
      const L = this._L;
      const aF = [0.128 * tint[0], 0.140 * tint[1], 0.158 * tint[2]];
      const aC = [0.196 * tint[0], 0.204 * tint[1], 0.214 * tint[2]];
      const hz = clamp(horizon, -H, H * 2);
      const hz0 = clamp(hz, 0, H);
      const band = H > 620 ? 3 : 2;
      const CS = S.CS || 1.5;
      const GS = 0.62;               // 바닥/천장 타일 시각 간격(m)
      const floorK = 0.74, ceilK = 0.60;

      /* 바닥 : 같은 행은 거리가 일정하므로 행 단위로 조명 계산 */
      for (let y = Math.ceil(hz0); y < H; y += band) {
        const ym = y + band * 0.5;
        const dd = clamp(f * eye / Math.max(0.5, ym - hz), 0.5, 64);
        const wx = px + dirX * dd, wz = pz + dirZ * dd;
        this.lightAt(wx, 0, wz, 1, dd, 0, 1, 0);
        let cr = aF[0] * L[0] * floorK, cg = aF[1] * L[1] * floorK, cb = aF[2] * L[2] * floorK;
        const fogF = clamp(1 - Math.exp(-Math.pow(dd * fogD, 2)), 0, 0.985);
        cr += (fogR - cr) * fogF; cg += (fogG - cg) * fogF; cb += (fogB - cb) * fogF;
        ctx.fillStyle = rgb(tone(cr * expo), tone(cg * expo), tone(cb * expo));
        ctx.fillRect(0, y, W, band + 0.7);
      }

      /* 천장 */
      for (let y = Math.floor(hz0); y > -band; y -= band) {
        const ym = y - band * 0.5;
        const dd = clamp(f * (WH - eye) / Math.max(0.5, hz - ym), 0.5, 64);
        const wx = px + dirX * dd, wz = pz + dirZ * dd;
        this.lightAt(wx, WH, wz, 1, dd, 0, -1, 0);
        let cr = aC[0] * L[0] * ceilK, cg = aC[1] * L[1] * ceilK, cb = aC[2] * L[2] * ceilK;
        const fogF = clamp(1 - Math.exp(-Math.pow(dd * fogD, 2)), 0, 0.985);
        cr += (fogR - cr) * fogF; cg += (fogG - cg) * fogF; cb += (fogB - cb) * fogF;
        ctx.fillStyle = rgb(tone(cr * expo), tone(cg * expo), tone(cb * expo));
        ctx.fillRect(0, y - band, W, band + 0.7);
      }

      /* 바닥 / 천장 타일 격자 (원근) */
      const seg = (ax, az, bx, bz, yy, col) => {
        let pax = ax - px, paz = az - pz, pbx = bx - px, pbz = bz - pz;
        let da = pax * dirX + paz * dirZ, db = pbx * dirX + pbz * dirZ;
        if (da < 0.4 && db < 0.4) return;
        if (da < 0.4) {
          const t = (0.4 - da) / (db - da);
          pax += (pbx - pax) * t; paz += (pbz - paz) * t; da = 0.4;
        } else if (db < 0.4) {
          const t = (0.4 - db) / (da - db);
          pbx += (pax - pbx) * t; pbz += (paz - pbz) * t; db = 0.4;
        }
        const sa = pax * rgtX + paz * rgtZ, sb = pbx * rgtX + pbz * rgtZ;
        const x0 = W * 0.5 + f * sa / da, x1 = W * 0.5 + f * sb / db;
        const y0 = this.syOf(yy, da), y1 = this.syOf(yy, db);
        if ((y0 < 0 && y1 < 0) || (y0 > H && y1 > H)) return;
        if (Math.abs(x0) > W * 3 && Math.abs(x1) > W * 3) return;
        ctx.globalAlpha = clamp(col - Math.min(da, db) * 0.045, 0.03, col + 0.2);
        ctx.beginPath();
        ctx.moveTo(x0, y0);
        ctx.lineTo(x1, y1);
        ctx.stroke();
      };
      const R = 9;
      const kx0 = Math.floor((px - R) / GS), kx1 = Math.ceil((px + R) / GS);
      const kz0 = Math.floor((pz - R) / GS), kz1 = Math.ceil((pz + R) / GS);
      ctx.save();
      ctx.lineWidth = 1;
      // 바닥
      if (H > hz0 + 4) {
        ctx.save();
        ctx.beginPath(); ctx.rect(0, hz0, W, H - hz0); ctx.clip();
        ctx.strokeStyle = 'rgba(0,0,0,0.9)';
        for (let k = kx0; k <= kx1; k++) { const x = k * GS; seg(x, pz - R, x, pz + R, 0, 0.62); }
        for (let k = kz0; k <= kz1; k++) { const z = k * GS; seg(px - R, z, px + R, z, 0, 0.62); }
        ctx.restore();
      }
      // 천장
      if (hz0 > 4) {
        ctx.save();
        ctx.beginPath(); ctx.rect(0, 0, W, hz0); ctx.clip();
        ctx.strokeStyle = 'rgba(0,0,0,0.85)';
        for (let k = kx0; k <= kx1; k++) { const x = k * GS; seg(x, pz - R, x, pz + R, WH, 0.55); }
        for (let k = kz0; k <= kz1; k++) { const z = k * GS; seg(px - R, z, px + R, z, WH, 0.55); }
        ctx.restore();
      }
      ctx.restore();

      /* 바닥 웅덩이 — 반사와 빛 번짐 */
      const pud = S.puddles || [];
      if (pud.length && H > hz0 + 2) {
        ctx.save();
        ctx.beginPath(); ctx.rect(0, Math.max(0, hz0), W, H - Math.max(0, hz0)); ctx.clip();
        const pMul = NS.qualityParams ? NS.qualityParams().puddle : 1;
        const pN = Math.min(pud.length, Math.max(6, Math.round(pud.length * pMul)));
        for (let i = 0; i < pN; i++) {
          const q = pud[i];
          const dxp = q.x - px, dzp = q.z - pz;
          const dep = dxp * dirX + dzp * dirZ;
          if (dep < 0.5 || dep > 15) continue;
          const sid = dxp * rgtX + dzp * rgtZ;
          const cxp = W * 0.5 + f * sid / dep;
          const cyp = this.syOf(0.01, dep);
          const rw = f * q.w * 0.5 / dep, rh = Math.max(1, f * q.h * 0.42 / dep);
          if (cxp < -rw || cxp > W + rw) continue;
          this.lightAt(q.x, 0, q.z, 1, dep, 0, 1, 0);
          const lr = Math.min(1, this._L[0] * 1.5), lg = Math.min(1, this._L[1] * 1.5), lb = Math.min(1, this._L[2] * 1.5);
          const a = clamp(q.a * (1 - dep / 16), 0, 0.8);
          const gr = ctx.createRadialGradient(cxp, cyp, 0, cxp, cyp, Math.max(rw, rh));
          gr.addColorStop(0, 'rgba(' + ((30 + lr * 150) | 0) + ',' + ((34 + lg * 152) | 0) + ',' + ((36 + lb * 150) | 0) + ',' + (a * 0.75).toFixed(3) + ')');
          gr.addColorStop(0.7, 'rgba(' + ((18 + lr * 60) | 0) + ',' + ((20 + lg * 62) | 0) + ',' + ((22 + lb * 60) | 0) + ',' + (a * 0.4).toFixed(3) + ')');
          gr.addColorStop(1, 'rgba(10,12,12,0)');
          ctx.fillStyle = gr;
          ctx.beginPath();
          ctx.ellipse(cxp, cyp, rw, rh, 0, 0, Math.PI * 2);
          ctx.fill();
        }
        ctx.restore();
      }

      /* 천장등이 바닥에 만드는 빛 웅덩이 */
      const lights = this._lights;
      ctx.save();
      if (H > hz0 + 2) { ctx.beginPath(); ctx.rect(0, hz0, W, H - hz0); ctx.clip(); }
      ctx.globalCompositeOperation = 'lighter';
      for (let i = 0; i < lights.length; i++) {
        const l = lights[i];
        if (!l || l.kind === 'comp') continue;
        const dx = l.x - px, dz = l.z - pz;
        const dep = dx * dirX + dz * dirZ;
        if (dep < 0.5 || dep > 16) continue;
        const sid = dx * rgtX + dz * rgtZ;
        if (sid * sid + dep * dep > 260) continue;
        const sx = W * 0.5 + f * sid / dep;
        const sy = this.syOf(0, dep);
        if (sx < -W || sx > W * 2 || sy < hz0 - 4) continue;
        const cxr = clamp(Math.floor(sx), 0, W - 1);
        if (this.zBuf[cxr] <= dep - 0.15) continue;
        const rad = clamp(f * (l.radius || 5) * 0.62 / dep, 2, W * 1.4);
        const a = clamp((l.power == null ? 2 : l.power) * 0.055 * (l.flick == null ? 1 : l.flick), 0, 0.42);
        if (a < 0.004) continue;
        const c = l.color || [1, 1, 1];
        const gr = ctx.createRadialGradient(sx, sy, 0, sx, sy, rad);
        const cs = (c[0] * 255 | 0) + ',' + (c[1] * 255 | 0) + ',' + (c[2] * 255 | 0);
        gr.addColorStop(0, 'rgba(' + cs + ',' + a.toFixed(3) + ')');
        gr.addColorStop(0.55, 'rgba(' + cs + ',' + (a * 0.34).toFixed(3) + ')');
        gr.addColorStop(1, 'rgba(' + cs + ',0)');
        ctx.fillStyle = gr;
        ctx.fillRect(sx - rad, sy - rad * 0.9, rad * 2, rad * 1.9);
      }
      ctx.restore();
    },

    /* 13호실 철문 한 열 */
    drawDoorCol(ctx, x, sw, yTop, yBot, d, dt, door, doorArt, doorArtW, lum, fogF, fogCss) {
      const br = clamp(lum * 0.62, 0.06, 1);
      const u = clamp((dt + 1.5) / 3, 0, 0.9995);
      const wpx = Math.max(1.15, sw);
      ctx.drawImage(doorArt, u * doorArtW, 0, Math.max(1, doorArtW / 96), doorArt.height, x, yTop, wpx, yBot - yTop);
      if (br < 0.985) {
        ctx.fillStyle = 'rgba(2,3,4,' + (1 - br).toFixed(3) + ')';
        ctx.fillRect(x, yTop, wpx, yBot - yTop);
      }
      if (fogF > 0.02) {
        ctx.globalAlpha = fogF * 0.95;
        ctx.fillStyle = fogCss;
        ctx.fillRect(x, yTop, wpx, yBot - yTop);
        ctx.globalAlpha = 1;
      }
    },

    /* 교무실 철창 한 열 */
    drawGateCol(ctx, x, sw, yTop, yBot, lum, fogF, gt, gate, d, fogCss) {
      const t = gate.t || 0;
      const u = clamp((gt + 1.5) / 3, 0, 0.9995);
      const openHere = u < t;
      ctx.save();
      if (openHere) {
        // 밀려난 자리 — 철창 너머 교무실의 어둠
        ctx.fillStyle = 'rgba(3,4,5,1)';
        ctx.fillRect(x, yTop, Math.max(1.1, sw), yBot - yTop);
        ctx.globalCompositeOperation = 'lighter';
        ctx.globalAlpha = clamp(lum * 0.09, 0.02, 0.2);
        ctx.fillStyle = 'rgb(120,140,150)';
        ctx.fillRect(x, yTop + (yBot - yTop) * 0.55, Math.max(1.1, sw), (yBot - yTop) * 0.45);
        ctx.globalCompositeOperation = 'source-over';
        ctx.globalAlpha = 1;
      } else {
        // 창살 — 월드 좌표 기준 0.22m 간격
        const ph = ((gt + 1.5) % 0.235 + 0.235) % 0.235;
        const bar = ph < 0.075 || ph > 0.21;
        const lumK = clamp(lum * 0.72, 0.05, 1);
        if (bar) {
          ctx.fillStyle = rgb(38 * lumK * 255 / 255, 40 * lumK * 255 / 255, 44 * lumK * 255 / 255);
          ctx.fillRect(x, yTop, Math.max(1.1, sw), yBot - yTop);
        } else {
          // 창살 사이 — 어두운 개구부 + 교무실 쪽 옅은 빛
          ctx.fillStyle = 'rgba(4,5,6,0.96)';
          ctx.fillRect(x, yTop, Math.max(1.1, sw), yBot - yTop);
          ctx.globalCompositeOperation = 'lighter';
          ctx.globalAlpha = clamp(lum * 0.055, 0.012, 0.12);
          ctx.fillStyle = 'rgb(110,128,140)';
          ctx.fillRect(x, yTop + (yBot - yTop) * 0.62, Math.max(1.1, sw), (yBot - yTop) * 0.38);
          ctx.globalCompositeOperation = 'source-over';
          ctx.globalAlpha = 1;
        }
        // 가로대 — 높이 기준
        const bandY = (y) => this.horizon - this.f * (y - this.eye) / d;
        const rails = [0.08, 1.19, 2.24];
        for (const ry of rails) {
          const y0 = bandY(ry + 0.05), y1 = bandY(ry - 0.05);
          if (y1 - y0 > 0.6) {
            ctx.fillStyle = 'rgba(52,56,60,0.95)';
            ctx.fillRect(x, Math.min(y0, y1), Math.max(1.1, sw), Math.abs(y1 - y0));
          }
        }
      }
      if (fogF > 0.02) {
        ctx.globalAlpha = fogF * 0.95;
        ctx.fillStyle = fogCss;
        ctx.fillRect(x, yTop, Math.max(1.1, sw), yBot - yTop);
        ctx.globalAlpha = 1;
      }
      ctx.restore();
    },

    /* -------------------------------------------------- 벽 / 문 */
    castWalls(state, ctx, W, H, f, horizon, px, pz, dirX, dirZ, rgtX, rgtZ, expo, fogD) {
      const S = this.stage;
      const CS = S.CS || 1.5, GW = S.GW, GH = S.GH, g = S.g;
      const WH = S.WALL_H || 3.0;
      const tint = S.tint || [1, 1, 1];
      const fc = S.fogCol || [0.03, 0.03, 0.03];
      const eye = this.eye;
      const tanH = (W * 0.5) / f;
      const planeX = rgtX * tanH, planeZ = rgtZ * tanH;
      const door = S.door;
      const dOpen = !!door.open;
      const doorArt = dOpen ? this.art.doorOpen : this.art.doorClosed;
      const doorArtW = doorArt.width;
      const drDX = door.dirX, drDZ = door.dirZ;
      const fogR = fc[0], fogG = fc[1], fogB = fc[2];
      const amb = S.amb || [0.05, 0.05, 0.05];
      const zb = this.zBuf;
      const L = this._L;
      const fogCss = this._fogCss;

      // 벽 재질 알베도 (깨끗한 폐교 타일 · 콘크리트)
      const aWallR = 0.300 * tint[0], aWallG = 0.312 * tint[1], aWallB = 0.322 * tint[2];
      const aTileR = 0.118 * tint[0], aTileG = 0.222 * tint[1], aTileB = 0.212 * tint[2];
      const aBaseR = 0.096 * tint[0], aBaseG = 0.104 * tint[1], aBaseB = 0.118 * tint[2];

      const qp = NS.qualityParams ? NS.qualityParams() : { ray: 1 };
      const step = Math.max(1, Math.min(4, Math.round(qp.ray || 1)));
      for (let x = 0; x < W; x += step) {
        const sw = Math.min(step, W - x);          // 이 열이 덮는 픽셀 폭 (rayStep)
        const camX = (2 * (x + sw * 0.5)) / W - 1; // 스트립 중심 광선
        const rdx = dirX + planeX * camX;
        const rdz = dirZ + planeZ * camX;
        const adx = Math.abs(rdx) || 1e-9, adz = Math.abs(rdz) || 1e-9;
        let mapX = Math.floor(px / CS), mapZ = Math.floor(pz / CS);
        const ddx = CS / adx, ddz = CS / adz;
        let stepX, stepZ, sdx, sdz;
        if (rdx < 0) { stepX = -1; sdx = (px - mapX * CS) / adx; }
        else { stepX = 1; sdx = ((mapX + 1) * CS - px) / adx; }
        if (rdz < 0) { stepZ = -1; sdz = (pz - mapZ * CS) / adz; }
        else { stepZ = 1; sdz = ((mapZ + 1) * CS - pz) / adz; }

        let side = 0, dist = 0, hit = false;
        for (let k = 0; k < 72; k++) {
          if (sdx < sdz) { sdx += ddx; mapX += stepX; side = 0; }
          else { sdz += ddz; mapZ += stepZ; side = 1; }
          if (mapX < 0 || mapZ < 0 || mapX >= GW || mapZ >= GH) {
            dist = (side === 0 ? sdx - ddx : sdz - ddz);
            hit = true;
            break;
          }
          if (g[mapZ * GW + mapX] !== 1) {
            dist = (side === 0 ? sdx - ddx : sdz - ddz);
            hit = true;
            break;
          }
        }
        if (!hit) dist = CS * 60;
        const d = Math.max(0.08, dist);
        for (let i = 0; i < sw; i++) zb[x + i] = d;

        const cosA = 1 / Math.sqrt(1 + camX * camX * tanH * tanH);

        /* --- 문 / 철창 평면: 벽보다 가까우면 그 면에서 막힌다 --- */
        let softD = 0, softLat = 0, softKind = null;
        {
          const den = rdx * drDX + rdz * drDZ;
          if (Math.abs(den) > 1e-6) {
            const s0 = ((door.x - px) * drDX + (door.z - pz) * drDZ) / den;
            if (s0 > 0.12 && s0 < d) {
              const lat = (px + rdx * s0 - door.x) * (-drDZ) + (pz + rdz * s0 - door.z) * drDX;
              if (Math.abs(lat) <= 1.5) { softD = s0; softLat = lat; softKind = 'door'; }
            }
          }
          const gate = S.gate;
          if (gate && (gate.t || 0) < 0.9) {
            const den2 = rdx * gate.dirX + rdz * gate.dirZ;
            if (Math.abs(den2) > 1e-6) {
              const s1 = ((gate.x - px) * gate.dirX + (gate.z - pz) * gate.dirZ) / den2;
              if (s1 > 0.12 && s1 < (softKind ? softD : d)) {
                const lat = (px + rdx * s1 - gate.x) * (-gate.dirZ) + (pz + rdz * s1 - gate.z) * gate.dirX;
                if (Math.abs(lat) <= 1.48) { softD = s1; softLat = lat; softKind = 'gate'; }
              }
            }
          }
        }
        if (softKind) {
          const dd = Math.max(0.1, softD);
          for (let i = 0; i < sw; i++) zb[x + i] = dd;
          const sxH = px + rdx * dd, szH = pz + rdz * dd;
          const ny = (softKind === 'door' ? 1 : 1);
          this.lightAt(sxH, this.eye, szH, cosA, dd, -drDX * ny, 0, -drDZ * ny);
          const yB2 = horizon + f * eye / dd;
          const yT2 = horizon - f * (WH - eye) / dd;
          const fogF2 = clamp(1 - Math.exp(-Math.pow(dd * fogD, 2)), 0, 0.985);
          if (yT2 < H && yB2 > 0) {
            if (softKind === 'door') {
              this.drawDoorCol(ctx, x, sw, yT2, yB2, dd, softLat, door, doorArt, doorArtW, lum0(L), fogF2, fogCss);
            } else {
              this.drawGateCol(ctx, x, sw, yT2, yB2, lum0(L), fogF2, softLat, S.gate, dd, fogCss);
            }
          }
          continue;
        }

        const hx = px + rdx * d, hz = pz + rdz * d;
        const nx = side === 0 ? -stepX : 0;
        const nz = side === 1 ? -stepZ : 0;
        this.lightAt(hx, this.eye, hz, cosA, d, nx, 0, nz);

        const yBot = horizon + f * eye / d;
        const yTop = horizon - f * (WH - eye) / d;
        if (yBot < 0 || yTop > H) { continue; }
        const fogF = clamp(1 - Math.exp(-Math.pow(d * fogD, 2)), 0, 0.985);

        /* --- 일반 벽 --- */
        const sideK = side === 1 ? 0.84 : 1.0;
        const u = side === 0 ? hz : hx;
        const panel = Math.floor(u / 0.16);
        const nz2 = 0.84 + hash1(panel * 1.7 + mapX * 13.1 + mapZ * 7.3) * 0.32;
        const nzB = 0.84 + hash1(panel * 3.1 + mapX * 5.7 + mapZ * 11.3) * 0.32;
        const grout = (u / 0.3 - Math.floor(u / 0.3)) < 0.08 ? 0.68 : 1.0;
        const lr = L[0] * sideK, lg = L[1] * sideK, lb = L[2] * sideK;
        const yB = horizon + f * (eye - 1.06) / d;
        const yA = horizon + f * (eye - 0.14) / d;
        const yMid = (yTop + yB) * 0.5;

        // 상단 콘크리트 (위/아래 두 단계로 미세한 세로 명암)
        let cr, cg, cb;
        cr = aWallR * lr * nz2; cg = aWallG * lg * nz2; cb = aWallB * lb * nz2;
        cr += (fogR - cr) * fogF; cg += (fogG - cg) * fogF; cb += (fogB - cb) * fogF;
        ctx.fillStyle = rgb(tone(cr * expo), tone(cg * expo), tone(cb * expo));
        ctx.fillRect(x, yTop, sw , Math.max(0.6, yMid - yTop));
        cr = aWallR * lr * nzB * 0.9; cg = aWallG * lg * nzB * 0.9; cb = aWallB * lb * nzB * 0.9;
        cr += (fogR - cr) * fogF; cg += (fogG - cg) * fogF; cb += (fogB - cb) * fogF;
        ctx.fillStyle = rgb(tone(cr * expo), tone(cg * expo), tone(cb * expo));
        ctx.fillRect(x, yMid, sw , Math.max(0.6, yB - yMid));

        // 하단 타일
        cr = aTileR * lr * grout * nz2; cg = aTileG * lg * grout * nz2; cb = aTileB * lb * grout * nz2;
        cr += (fogR - cr) * fogF; cg += (fogG - cg) * fogF; cb += (fogB - cb) * fogF;
        ctx.fillStyle = rgb(tone(cr * expo), tone(cg * expo), tone(cb * expo));
        ctx.fillRect(x, yB, sw , Math.max(0.6, yA - yB));

        // 걸레받이
        cr = aBaseR * lr * nzB; cg = aBaseG * lg * nzB; cb = aBaseB * lb * nzB;
        cr += (fogR - cr) * fogF; cg += (fogG - cg) * fogF; cb += (fogB - cb) * fogF;
        ctx.fillStyle = rgb(tone(cr * expo), tone(cg * expo), tone(cb * expo));
        ctx.fillRect(x, yA, sw , Math.max(0.6, yBot - yA));

        /* ---- 벽면 디테일 : 깨끗한 판넬 이음선 · 드물 금 · 창문 ---- */
        const wn = hash1(panel * 1.31 + mapX * 3.77 + mapZ * 9.13 + side * 2.7);
        const wn2 = hash1(panel * 2.71 + mapX * 7.91 + mapZ * 4.33 + side * 5.1);
        const yAt = (h) => horizon - f * (h - eye) / d;
        // 판넬 세로 이음선 (1.5m) — 아주 옅게
        if ((u / 1.5 - Math.floor(u / 1.5)) < 0.008) {
          ctx.fillStyle = 'rgba(0,0,0,' + (0.16 * (1 - fogF)).toFixed(2) + ')';
          ctx.fillRect(x, yTop, sw, Math.max(0.6, yB - yTop));
        }
        if (wn2 > 0.94) {
          // 금 간 벽 — 가는 선 하나
          const y0 = yAt(3.0), y1 = yAt(1.2 + wn * 0.6);
          ctx.fillStyle = 'rgba(0,0,0,' + (0.40 * (1 - fogF)).toFixed(2) + ')';
          ctx.fillRect(x, y0, sw, Math.max(0.6, y1 - y0));
        }
        // 타일 세로 줄눈 (하단 타일)
        if ((u * 3.333) % 1 < 0.04) {
          ctx.fillStyle = 'rgba(0,0,0,0.30)';
          ctx.fillRect(x, yB, sw, Math.max(0.6, yA - yB));
        }
        // 깨진 창문 — 복도에서 교실 쪽 벽면을 볼 때
        if (side === 1 && stepZ > 0 && S.winGrid && S.winGrid[mapZ * GW + mapX] === 1) {
          this.drawWindowCol(ctx, x, sw, d, fogF, lr, lg, lb, expo, u);
        }

        // 이음선 (타일 상단 / 걸레받이 상단)
        if (yA - yB > 1.5) {
          ctx.fillStyle = 'rgba(0,0,0,0.45)';
          ctx.fillRect(x, yB, sw , 1);
          ctx.fillRect(x, yA, sw , 1);
        }
        // 가까운 벽은 타일 줄눈을 추가로 그린다
        if (yA - yB > 13) {
          ctx.fillStyle = 'rgba(0,0,0,0.30)';
          if (yA - yB > 34) ctx.fillRect(x, horizon + f * (eye - 0.29) / d, sw , 1);
          ctx.fillRect(x, horizon + f * (eye - 0.59) / d, sw , 1);
          ctx.fillRect(x, horizon + f * (eye - 0.89) / d, sw , 1);
        }
      }
    },

    /* -------------------------------------------------- 깨진 창문 한 열 */
    drawWindowCol(ctx, x, sw, d, fogF, lr, lg, lb, expo, u) {
      const S = this.stage;
      const fc = S.fogCol || [0.05, 0.07, 0.11];
      const y0 = this.syOf(2.50, d), y1 = this.syOf(1.12, d);
      const h = y1 - y0;
      if (h < 1.2) return;
      // 차가운 달빛 유리 — 어두워도 푸르게 빛난다
      let gr = 0.055 + 0.062 * Math.min(lr, 1.3), gg = 0.088 + 0.092 * Math.min(lg, 1.3), gb = 0.152 + 0.165 * Math.min(lb, 1.3);
      gr += (fc[0] - gr) * fogF * 0.85; gg += (fc[1] - gg) * fogF * 0.85; gb += (fc[2] - gb) * fogF * 0.85;
      ctx.fillStyle = rgb(tone(gr * expo), tone(gg * expo), tone(gb * expo));
      ctx.fillRect(x, y0, sw, h);
      // 유리 상단 하이라이트 — 창틀에 걸린 달빛
      let hr = gr * 1.35 + 0.02, hg = gg * 1.35 + 0.03, hb = gb * 1.35 + 0.04;
      ctx.fillStyle = rgb(tone(hr * expo), tone(hg * expo), tone(hb * expo));
      ctx.fillRect(x, y0 + h * 0.05, sw, Math.max(0.8, h * 0.10));
      // 금 간 자국 — 흔히 6열 중 1열만
      const fm = (u * 1.7) % 1;
      if (fm < 0.10) {
        ctx.fillStyle = 'rgba(190,220,255,' + (0.28 * (1 - fogF)).toFixed(2) + ')';
        ctx.fillRect(x, y0 + h * 0.18, sw, Math.max(0.7, h * 0.32));
      }
      // 창틀 / 창대
      const fh = Math.max(1.2, h * 0.05);
      let fr = 0.085 * lr, fg = 0.095 * lg, fb = 0.105 * lb;
      ctx.fillStyle = rgb(tone(fr * expo), tone(fg * expo), tone(fb * expo));
      ctx.fillRect(x, y0 - fh, sw, fh + 0.7);
      ctx.fillRect(x, y1 - 0.7, sw, fh + 0.7);
      // 세로 창틀
      if ((u * 1.44) % 1 < 0.05) ctx.fillRect(x, y0, Math.max(1, sw), h);
      // 가로 창틀
      ctx.fillRect(x, y0 + h * 0.5 - 0.7, sw, Math.max(1, fh * 0.75));
    },

    /* -------------------------------------------------- 스프라이트 */
    drawSprites(state, ctx, W, H, f, horizon, px, pz, dirX, dirZ, rgtX, rgtZ, expo, G) {
      const S = this.stage;
      const items = [];
      const push = (kind, x, z, o) => {
        const ddx = x - px, ddz = z - pz;
        const dep = ddx * dirX + ddz * dirZ;
        if (dep < 0.18 || dep > 34) return;
        const sid = ddx * rgtX + ddz * rgtZ;
        const sxp = W * 0.5 + f * sid / dep;
        if (sxp < -W * 0.9 || sxp > W * 1.9) return;
        items.push({ kind: kind, x: x, z: z, d: dep, side: sid, sx: sxp, o: o });
      };

      // 천장등 / 유도등 / 비상등
      const lights = state.lights || [];
      for (let i = 0; i < lights.length; i++) {
        const l = lights[i];
        if (!l) continue;
        if (l.fixture) push('tube', l.x, l.z, l);
        else if (l.kind === 'sign') push('sign', l.x, l.z, l);
        else if (l.kind === 'red') push('red', l.x, l.z, l);
      }
      // 사물함
      const lockers = S.lockers || [];
      for (let i = 0; i < lockers.length; i++) push('locker', lockers[i].x, lockers[i].z, lockers[i]);
      // 수색 캐비닛
      const cas = S.searchables || [];
      for (let i = 0; i < cas.length; i++) push('cabinet', cas[i].x, cas[i].z, cas[i]);
      // 소품
      const props = S.props || [];
      for (let i = 0; i < props.length; i++) {
        const pr = props[i];
        if (!pr || !this.art[pr.kind]) continue;
        push('prop', pr.x, pr.z, pr);
      }
      // 괴물
      const creatures = state.creatures || [];
      for (let i = 0; i < creatures.length; i++) push('creature', creatures[i].x, creatures[i].z, creatures[i]);
      // 동료
      const comps = state.companions || [];
      for (let i = 0; i < comps.length; i++) push('comp', comps[i].x, comps[i].z, comps[i]);
      // 퓨즈 · 열쇠 · 배터리 (room13)
      const picks = state.pickups || [];
      for (let i = 0; i < picks.length; i++) {
        const pk = picks[i];
        if (!pk || pk.taken) continue;
        push('pickup', pk.x, pk.z, pk);
      }
      // 속삭임: 뒤쪽에 희미한 형체
      if (G.evt === 'whisper' && G.evtPhase === 'warn' && G.evtData && !G.hidden) {
        const sy = G.evtData.srcYaw;
        push('whisper', px + Math.sin(sy) * 3.4, pz + Math.cos(sy) * 3.4, { yaw: sy + Math.PI });
      }

      items.sort((a, b) => b.d - a.d);

      for (let i = 0; i < items.length; i++) {
        const it = items[i];
        switch (it.kind) {
          case 'tube': this.drawTube(it, state); break;
          case 'sign': this.drawSign(it, state); break;
          case 'red': this.drawRed(it, state); break;
          case 'locker': this.drawLocker(it, state); break;
          case 'cabinet': this.drawCabinet(it, state); break;
          case 'creature': this.drawCreature(it, state, G); break;
          case 'comp': this.drawCompanion(it, state); break;
          case 'fuse': this.drawFuse(it, state); break;
          case 'pickup': this.drawPickup(it, state); break;
          case 'prop': this.drawProp(it, state); break;
          case 'whisper': this.drawWhisper(it, state); break;
        }
      }
    },

    _itemLight(it) {
      const cosA = it.d / Math.hypot(it.side, it.d);
      const L = this.lightAt(it.x, 1.05, it.z, cosA, it.d, 0, 0, 0);
      return Math.max(L[0], L[1], L[2]);
    },

    /* 천장 형광등 패널 */
    drawTube(it, state) {
      const ctx = this.sctx, l = it.o, f = this.f;
      const W_CAP = this.W, H_CAP = this.H;
      const y = 2.918;
      const dy = y - this.eye;
      const dist3 = Math.hypot(it.side, dy, it.d);
      const len = ((l.fixture && l.fixture.len) || 1.2) - 0.14;
      // 바로 머리 위에 있는 등은 화면을 덮지 않도록 크기를 제한한다
      const w = Math.min(f * len / it.d, W_CAP * 1.15);
      const h = Math.min(Math.max(1.4, f * Math.abs(dy) * 0.22 / (it.d * it.d)), H_CAP * 0.075);
      const sx = it.sx;
      const sy = this.syOf(y, it.d);
      const fl = clamp(l.flick == null ? 1 : l.flick, 0, 1.5);
      // 머리 위 바로 가까운 등은 눈부심을 줄인다
      const near = clamp((it.d - 1.0) / 1.5, 0, 1);
      if (near <= 0.02) return;
      ctx.save();
      if (!this.clipCols(sx - w / 2, sx + w / 2, it.d, sy - h * 2, sy + h * 2)) { ctx.restore(); return; }
      // 하우징
      ctx.globalAlpha = 0.75 * near;
      ctx.fillStyle = 'rgba(16,18,16,1)';
      const hh = h * 0.8;
      if (ctx.roundRect) {
        ctx.beginPath();
        ctx.roundRect(sx - w / 2 - 1, sy - hh, w + 2, hh * 2, Math.min(6, hh));
        ctx.fill();
      } else {
        ctx.fillRect(sx - w / 2 - 1, sy - hh, w + 2, hh * 2);
      }
      // 발광 튜브 (가로로도 중심이 밝게)
      ctx.globalCompositeOperation = 'lighter';
      ctx.globalAlpha = clamp(fl * 0.95 * near, 0.04, 1);
      const g = ctx.createLinearGradient(0, sy - h * 0.62, 0, sy + h * 0.62);
      g.addColorStop(0, 'rgba(238,246,255,0.85)');
      g.addColorStop(0.5, 'rgba(246,251,255,1)');
      g.addColorStop(1, 'rgba(226,238,255,0.8)');
      ctx.fillStyle = g;
      ctx.fillRect(sx - w / 2, sy - h * 0.6, w, Math.max(1.2, h * 1.2));
      const gx = ctx.createLinearGradient(sx - w / 2, 0, sx + w / 2, 0);
      gx.addColorStop(0, 'rgba(0,0,0,0.55)');
      gx.addColorStop(0.5, 'rgba(0,0,0,0)');
      gx.addColorStop(1, 'rgba(0,0,0,0.55)');
      ctx.globalCompositeOperation = 'destination-out';
      ctx.fillStyle = gx;
      ctx.fillRect(sx - w / 2, sy - h * 0.6, w, Math.max(1.2, h * 1.2));
      ctx.globalCompositeOperation = 'source-over';
      ctx.globalAlpha = 1;
      ctx.restore();
    },

    /* 비상 유도등 */
    drawSign(it, state) {
      const ctx = this.sctx, f = this.f, d = it.d;
      const wW = 0.5, hW = 0.2;
      const y = it.o.y == null ? 2.42 : it.o.y;
      const w = f * wW / d, h = f * hW / d;
      if (w < 1.5) return;
      const sx = it.sx, sy = this.syOf(y, d);
      ctx.save();
      if (!this.clipCols(sx - w / 2, sx + w / 2, d, sy - h / 2, sy + h / 2)) { ctx.restore(); return; }
      ctx.globalAlpha = 0.92;
      ctx.drawImage(this.art.sign, sx - w / 2, sy - h / 2, w, h);
      ctx.restore();
    },

    /* 붉은 비상등 */
    drawRed(it, state) {
      const ctx = this.sctx, f = this.f, d = it.d, l = it.o;
      const wW = 0.2, hW = 0.26;
      const y = l.y == null ? 2.5 : l.y;
      const w = f * wW / d, h = f * hW / d;
      if (w < 1.2) return;
      const sx = it.sx, sy = this.syOf(y, d);
      const fl = clamp(l.flick == null ? 1 : l.flick, 0, 1.4);
      ctx.save();
      if (!this.clipCols(sx - w / 2, sx + w / 2, d, sy - h / 2, sy + h / 2)) { ctx.restore(); return; }
      ctx.globalCompositeOperation = 'lighter';
      ctx.globalAlpha = clamp(fl * 0.9, 0.05, 1);
      ctx.fillStyle = 'rgba(255,40,26,1)';
      ctx.fillRect(sx - w / 2, sy - h / 2, Math.max(1, w), Math.max(1, h));
      ctx.fillStyle = 'rgba(255,120,90,0.5)';
      ctx.fillRect(sx - w * 0.2, sy - h * 0.3, Math.max(1, w * 0.4), Math.max(1, h * 0.6));
      ctx.restore();
    },

    /* 사물함 */
    drawLocker(it, state) {
      const ctx = this.sctx, f = this.f, d = it.d;
      const wW = 0.95, hW = 2.0;
      const w = f * wW / d, h = f * hW / d;
      if (w < 1) return;
      const sx = it.sx;
      const yb = this.syOf(0, d), yt = this.syOf(hW, d);
      const lum = this._itemLight(it);
      const fogF = clamp(1 - Math.exp(-Math.pow(d * (this.stage.fog || 0.06), 2)), 0, 0.98);
      const a = clamp(lum * 0.75, 0.05, 1) * (1 - fogF * 0.72);
      if (a < 0.02) return;
      ctx.save();
      if (!this.clipCols(sx - w / 2, sx + w / 2, d, yt, yb)) { ctx.restore(); return; }
      ctx.globalAlpha = a;
      ctx.drawImage(this.art.locker, sx - w / 2, yt, w, yb - yt);
      ctx.restore();
    },

    /* 수색 캐비닛 */
    drawCabinet(it, state) {
      const ctx = this.sctx, f = this.f, d = it.d, o = it.o || {};
      const wW = 1.06, hW = 1.66;
      const w = f * wW / d, h = f * hW / d;
      if (w < 1) return;
      const sx = it.sx;
      const yb = this.syOf(0, d), yt = this.syOf(hW, d);
      const lum = this._itemLight(it);
      const fogF = clamp(1 - Math.exp(-Math.pow(d * (this.stage.fog || 0.06), 2)), 0, 0.98);
      const a = clamp(lum * 0.8, 0.06, 1) * (1 - fogF * 0.72) * (o.searched ? 0.86 : 1);
      if (a < 0.02) return;
      ctx.save();
      if (!this.clipCols(sx - w / 2, sx + w / 2, d, yt, yb)) { ctx.restore(); return; }
      ctx.globalAlpha = a;
      ctx.drawImage(this.art.cabinet, sx - w / 2, yt, w, yb - yt);
      if (o.searched) {
        ctx.fillStyle = 'rgba(4,5,5,0.75)';
        ctx.fillRect(sx + w * 0.02, yt + h * 0.06, w * 0.1, h * 0.88);
      }
      ctx.restore();
    },

    /* 소품 */
    drawProp(it, state) {
      const ctx = this.sctx, f = this.f, d = it.d, pr = it.o;
      const SZ = {
        crate: [0.88, 0.82], chair: [0.52, 0.92], gurney: [1.9, 0.9],
        bucket: [0.4, 0.36], desk: [0.95, 0.78], ext: [0.24, 0.56],
        board: [1.2, 0.86], trash: [0.42, 0.62], crateStack: [0.95, 1.05]
      }[pr.kind] || [0.6, 0.8];
      const wW = SZ[0], hW = SZ[1];
      const w = f * wW / d, h = f * hW / d;
      if (w < 1 || h < 1) return;
      const sx = it.sx;
      const yb = pr.kind === 'board' ? this.syOf(1.3, d) : this.syOf(0, d);
      const yt = pr.kind === 'board' ? this.syOf(2.12, d) : this.syOf(hW, d);
      const lum = this._itemLight(it);
      const fogF = clamp(1 - Math.exp(-Math.pow(d * (this.stage.fog || 0.06), 2)), 0, 0.98);
      const a = clamp(lum * 0.72, 0.05, 1) * (1 - fogF * 0.75);
      if (a < 0.02) return;
      const art = this.art[pr.kind];
      ctx.save();
      if (!this.clipCols(sx - w / 2, sx + w / 2, d, yt, yb)) { ctx.restore(); return; }
      ctx.globalAlpha = a;
      ctx.drawImage(art, sx - w / 2, yt, w, yb - yt);
      ctx.restore();
    },

    /* 퓨즈 / 열쇠 / 배터리 — 작은 발광 */
    drawPickup(it, state) {
      const ctx = this.sctx, f = this.f, d = it.d, p = it.o;
      const kind = p.kind || 'fuse';
      const lum = this._itemLight(it);
      if (lum < 0.05) return;
      const fogF = clamp(1 - Math.exp(-Math.pow(d * (this.stage.fog || 0.06), 2)), 0, 0.98);
      const a = clamp(lum * 1.25, 0.08, 1) * (1 - fogF * 0.7);
      const w = f * (kind === 'key' ? 0.16 : 0.2) / d, h = f * (kind === 'key' ? 0.2 : 0.3) / d;
      if (w < 0.9) return;
      const sx = it.sx, sy = this.syOf(kind === 'key' ? 1.02 : 0.42, d);
      ctx.save();
      if (!this.clipCols(sx - w / 2, sx + w / 2, d, sy - h * 2, sy + h * 2)) { ctx.restore(); return; }
      ctx.globalCompositeOperation = 'lighter';
      ctx.globalAlpha = a * 0.9;
      const col = kind === 'key' ? [255, 200, 90] : kind === 'battery' ? [120, 210, 255] : [255, 190, 70];
      const gr = ctx.createRadialGradient(sx, sy, 0, sx, sy, w * 2.6);
      gr.addColorStop(0, 'rgba(' + col[0] + ',' + col[1] + ',' + col[2] + ',0.55)');
      gr.addColorStop(1, 'rgba(' + col[0] + ',' + col[1] + ',' + col[2] + ',0)');
      ctx.fillStyle = gr;
      ctx.fillRect(sx - w * 2.6, sy - w * 2.6, w * 5.2, w * 5.2);
      ctx.globalCompositeOperation = 'source-over';
      ctx.globalAlpha = a;
      ctx.fillStyle = 'rgba(' + col[0] + ',' + col[1] + ',' + col[2] + ',0.95)';
      if (kind === 'key') {
        ctx.fillRect(sx - w * 0.12, sy - h, w * 0.24, h);
        ctx.fillRect(sx - w * 0.5, sy - h * 0.15, w, w * 0.2);
      } else {
        ctx.fillRect(sx - w * 0.35, sy - h * 0.5, w * 0.7, h);
        ctx.fillStyle = 'rgba(255,250,230,0.9)';
        ctx.fillRect(sx - w * 0.18, sy - h * 0.32, w * 0.36, h * 0.64);
      }
      ctx.restore();
    },

    /* 퓨즈 */
    drawFuse(it, state) {
      const ctx = this.sctx, f = this.f, d = it.d;
      const w = f * 0.2 / d, h = f * 0.3 / d;
      if (w < 1) return;
      const sx = it.sx, sy = this.syOf(0.42, d);
      ctx.save();
      if (!this.clipCols(sx - w / 2, sx + w / 2, d, sy - h / 2, sy + h / 2)) { ctx.restore(); return; }
      ctx.globalAlpha = 0.95;
      ctx.drawImage(this.art.fuse, sx - w / 2, sy - h / 2, w, h);
      ctx.restore();
    },

    /* AI 동료 / 친구 — 후드·모자·옷깃·관절이 있는 사람 실루엣 + 손전등 불빛 */
    drawCompanion(it, state) {
      const ctx = this.sctx, f = this.f, d = it.d, c = it.o;
      const m = f / d;
      const footY = this.syOf(0, d);
      const top = this.syOf(1.86, d);
      const half = 0.6 * m;
      const lum = this._itemLight(it);
      const fogF = clamp(1 - Math.exp(-Math.pow(d * (this.stage.fog || 0.06), 2)), 0, 0.98);
      const a = clamp(lum * 1.15, 0.07, 1) * (1 - fogF * 0.7);
      if (a < 0.03) return;
      const yaw = c.yaw || 0;
      const phase = c.phase || 0;
      const moving = !!c.moving;
      const sw = Math.sin(phase * 3.1) * (moving ? 0.72 : 0.28);
      const lod = c.lod || 0;
      const crouch = c.crouch ? 1 : 0;
      const sc = c.crouch ? 0.7 : 1;
      const jacket = c.friend ? '#1b2b36' : (c.variant === 2 ? '#22261f' : '#232a20');
      const jacketLit = c.friend ? '#2c4252' : '#333d2c';
      const skin = '#5a4b3b';
      const hair = '#171713';

      ctx.save();
      if (!this.clipCols(it.sx - half, it.sx + half, d, top, footY + 2)) { ctx.restore(); return; }
      ctx.globalAlpha = a;

      /* 발밑 그림자 */
      ctx.fillStyle = 'rgba(0,0,0,0.4)';
      ctx.beginPath();
      ctx.ellipse(it.sx, footY, 0.3 * m, 0.075 * m, 0, 0, Math.PI * 2);
      ctx.fill();

      /* 손전등 바닥 빛 웅덩이 */
      if (c.flashlight !== false && this._dirX != null) {
        const lx = c.x + Math.sin(yaw) * 2.2, lz = c.z + Math.cos(yaw) * 2.2;
        const ddx = lx - this._px, ddz = lz - this._pz;
        const dep = ddx * this._dirX + ddz * this._dirZ;
        if (dep > 0.6) {
          const sid = ddx * this._rgtX + ddz * this._rgtZ;
          const sx = this.W * 0.5 + f * sid / dep;
          const sy = this.syOf(0.01, dep);
          const rad = clamp(f * 1.15 / dep, 3, this.W);
          const gr = ctx.createRadialGradient(sx, sy, 0, sx, sy, rad);
          gr.addColorStop(0, 'rgba(255,238,204,' + (0.16 * a).toFixed(3) + ')');
          gr.addColorStop(0.5, 'rgba(255,226,180,' + (0.05 * a).toFixed(3) + ')');
          gr.addColorStop(1, 'rgba(255,210,160,0)');
          ctx.save();
          ctx.globalCompositeOperation = 'lighter';
          ctx.fillStyle = gr;
          ctx.beginPath();
          ctx.ellipse(sx, sy, rad, rad * 0.42, 0, 0, Math.PI * 2);
          ctx.fill();
          ctx.restore();
        }
      }

      ctx.save();
      ctx.translate(it.sx, footY);
      ctx.scale(m, m * sc);
      ctx.lineJoin = 'round';

      /* 다리 */
      for (let s = -1; s <= 1; s += 2) {
        ctx.save();
        ctx.translate(s * 0.1, -0.88);
        ctx.rotate(sw * s * 0.5);
        ctx.fillStyle = '#1b1f19';
        ctx.fillRect(-0.062, 0, 0.124, 0.62);
        ctx.fillStyle = jacketLit;
        ctx.fillRect(-0.062, 0, 0.124, 0.1);
        // 정강이
        ctx.save();
        ctx.translate(0, 0.6);
        ctx.rotate(-sw * s * 0.3);
        ctx.fillStyle = '#191d18';
        ctx.fillRect(-0.058, 0, 0.116, 0.28);
        // 신발
        ctx.fillStyle = '#11130f';
        ctx.beginPath();
        ctx.ellipse(0.02, 0.3, 0.085, 0.045, 0, 0, Math.PI * 2);
        ctx.fill();
        ctx.restore();
        ctx.restore();
      }

      /* 몸통 — 점퍼, 옷깃, 밑단 */
      ctx.fillStyle = jacket;
      ctx.beginPath();
      ctx.moveTo(-0.2, -0.9);
      ctx.lineTo(-0.21, -1.5);
      ctx.lineTo(-0.13, -1.6);
      ctx.lineTo(0.13, -1.6);
      ctx.lineTo(0.21, -1.5);
      ctx.lineTo(0.2, -0.9);
      ctx.closePath();
      ctx.fill();
      // 옷깃
      ctx.fillStyle = jacketLit;
      ctx.beginPath();
      ctx.moveTo(-0.13, -1.6); ctx.lineTo(0, -1.34); ctx.lineTo(0.13, -1.6);
      ctx.lineTo(0.06, -1.62); ctx.lineTo(0, -1.48); ctx.lineTo(-0.06, -1.62);
      ctx.closePath(); ctx.fill();
      // 지퍼
      ctx.fillStyle = 'rgba(150,155,140,0.35)';
      ctx.fillRect(-0.008, -1.54, 0.016, 0.58);
      // 밑단 그늘
      ctx.fillStyle = 'rgba(0,0,0,0.35)';
      ctx.fillRect(-0.2, -0.97, 0.4, 0.07);

      /* 팔 */
      for (let s = -1; s <= 1; s += 2) {
        ctx.save();
        ctx.translate(s * 0.2, -1.48);
        ctx.rotate(-sw * s * 0.45 + 0.1);
        ctx.fillStyle = jacket;
        ctx.fillRect(-0.055, 0, 0.11, 0.34);
        ctx.save();
        ctx.translate(0, 0.32);
        ctx.rotate(sw * s * 0.3);
        ctx.fillStyle = jacketLit;
        ctx.fillRect(-0.05, 0, 0.1, 0.3);
        // 손
        ctx.fillStyle = skin;
        ctx.beginPath();
        ctx.ellipse(0, 0.33, 0.045, 0.05, 0, 0, Math.PI * 2);
        ctx.fill();
        // 손전등 (오른손)
        if (s > 0 && c.flashlight !== false) {
          ctx.fillStyle = '#3a3d36';
          ctx.fillRect(-0.02, 0.3, 0.07, 0.06);
          ctx.fillStyle = 'rgba(255,242,214,0.95)';
          ctx.fillRect(0.045, 0.305, 0.02, 0.05);
        }
        ctx.restore();
        ctx.restore();
      }

      /* 머리 · 머리카락/모자/후드 */
      if (lod < 2) {
        // 목
        ctx.fillStyle = skin;
        ctx.fillRect(-0.045, -1.66, 0.09, 0.08);
        // 얼굴
        ctx.fillStyle = skin;
        ctx.beginPath();
        ctx.ellipse(0, -1.74, 0.105, 0.125, 0, 0, Math.PI * 2);
        ctx.fill();
        // 헤어 변형
        if (c.variant === 1) {
          // 후드
          ctx.fillStyle = '#20251d';
          ctx.beginPath();
          ctx.ellipse(-0.015, -1.75, 0.14, 0.16, 0, 0, Math.PI * 2);
          ctx.fill();
          ctx.fillStyle = '#2a3126';
          ctx.beginPath();
          ctx.ellipse(0.02, -1.74, 0.105, 0.13, 0, 0, Math.PI * 2);
          ctx.fill();
        } else if (c.variant === 2) {
          // 모자
          ctx.fillStyle = hair;
          ctx.beginPath();
          ctx.ellipse(0, -1.81, 0.115, 0.07, 0, Math.PI, 0);
          ctx.fill();
          ctx.fillRect(-0.02, -1.82, 0.18, 0.025);
        } else {
          ctx.fillStyle = hair;
          ctx.beginPath();
          ctx.ellipse(-0.01, -1.79, 0.11, 0.1, 0, Math.PI * 0.95, Math.PI * 2.05);
          ctx.fill();
        }
        // 마스크
        if (c.variant % 2 === 0) {
          ctx.fillStyle = 'rgba(200,198,182,0.22)';
          ctx.fillRect(-0.07, -1.72, 0.14, 0.06);
        }
        // 눈 (아주 작은 빛)
        ctx.fillStyle = 'rgba(240,232,208,0.7)';
        ctx.fillRect(-0.055, -1.755, 0.022, 0.012);
        ctx.fillRect(0.033, -1.755, 0.022, 0.012);
      }
      ctx.restore();
      ctx.restore();
    },

    /* 괴물: 러시 / 추격자 / 붉은 눈(이상현상) */
    drawCreature(it, state, G) {
      const ctx = this.sctx, f = this.f, d = it.d, c = it.o;
      const kind = c.kind || (c.scale >= 1.45 ? 'chase' : c.scale >= 1.3 ? 'rush' : 'anomaly');
      const sc = c.scale || 1;
      const m = f / d;
      const footY = this.syOf(0, d);
      const top = this.syOf(2.5 * sc, d);
      const half = 1.1 * sc * m;
      const lum = this._itemLight(it);
      const fogF = clamp(1 - Math.exp(-Math.pow(d * (this.stage.fog || 0.06), 2)), 0, 0.98);
      let a = clamp(lum * 1.3, 0.05, 1) * (1 - fogF * 0.8);
      if (kind === 'anomaly') a = Math.max(a, 0.34);
      if (kind === 'rush') a = Math.max(a, 0.22);
      if (a < 0.02) return;

      const t = c.time || 0;
      const speedK = c.speed == null ? 0.6 : c.speed;
      const stride = Math.sin(t * 7.5) * (0.42 + speedK * 0.5);
      const armsK = c.arms ? 1 : 0.22;
      const tilt = (c.headTilt || 0) * 0.7;

      ctx.save();
      if (!this.clipCols(it.sx - half, it.sx + half, d, top - 2, footY + 2)) { ctx.restore(); return; }
      // 일러스트 스프라이트가 있으면 도형 대신 사진 실루엣 (game.js #sp 레이어가 그린다)
      if (NS.MonsterArt && NS.MonsterArt.ready()) {
        const key = kind === 'chase' ? 'pursuer' : (kind === 'rush' ? 'rusher' : 'wraith');
        const h = Math.max(4, footY - top);
        NS.MonsterArt.draw(ctx, key, it.sx, footY, h, { alpha: clamp(a * 0.62, 0, 1) });
        // 붉은 눈 — 어둠 속에서 또렷하게
        if (kind !== 'anomaly' && a > 0.05) {
          const eyeY = footY - h * 0.805;
          const rad = Math.max(1.0, h * 0.0056);
          ctx.save();
          ctx.globalCompositeOperation = 'lighter';
          for (let s2 = -1; s2 <= 1; s2 += 2) {
            const ex = it.sx + s2 * h * 0.018;
            const g = ctx.createRadialGradient(ex, eyeY, 0, ex, eyeY, rad * 2.8);
            g.addColorStop(0, 'rgba(255,86,64,' + (0.95 * a).toFixed(3) + ')');
            g.addColorStop(0.30, 'rgba(228,28,18,' + (0.55 * a).toFixed(3) + ')');
            g.addColorStop(1, 'rgba(140,0,0,0)');
            ctx.fillStyle = g;
            ctx.beginPath();
            ctx.arc(ex, eyeY, rad * 2.8, 0, Math.PI * 2);
            ctx.fill();
          }
          ctx.restore();
        }
        ctx.restore();
        return;
      }
      ctx.save();
      ctx.translate(it.sx, footY);
      ctx.scale(m * sc, m * sc);
      ctx.globalAlpha = a;
      ctx.lineCap = 'round';
      ctx.lineJoin = 'round';

      // 러시: 뒤로 번지는 검은 잔상
      if (kind === 'rush') {
        ctx.fillStyle = 'rgba(2,2,4,0.3)';
        ctx.beginPath();
        ctx.ellipse(-1.1, -1.15, 1.6, 1.25, 0, 0, Math.PI * 2);
        ctx.fill();
      }
      // 발밑 그림자
      ctx.fillStyle = 'rgba(0,0,0,0.42)';
      ctx.beginPath();
      ctx.ellipse(0, 0.01, 0.55, 0.1, 0, 0, Math.PI * 2);
      ctx.fill();

      const body = kind === 'anomaly' ? 'rgba(7,4,10,1)' : 'rgba(4,4,6,1)';
      ctx.fillStyle = body;
      ctx.strokeStyle = body;

      // 다리
      for (let s2 = -1; s2 <= 1; s2 += 2) {
        ctx.save();
        ctx.translate(s2 * 0.13, -0.96);
        ctx.rotate(-stride * s2 * 0.5);
        ctx.lineWidth = 0.125;
        ctx.beginPath();
        ctx.moveTo(0, 0);
        ctx.quadraticCurveTo(0.02, 0.5, 0.025, 0.96);
        ctx.stroke();
        ctx.beginPath();
        ctx.ellipse(0.035, 0.985, 0.075, 0.04, 0, 0, Math.PI * 2);
        ctx.fill();
        ctx.restore();
      }
      // 몸통 (마른 실루엣)
      ctx.beginPath();
      ctx.moveTo(-0.27, -1.86);
      ctx.quadraticCurveTo(-0.29, -1.45, -0.17, -0.93);
      ctx.lineTo(0.17, -0.93);
      ctx.quadraticCurveTo(0.29, -1.45, 0.27, -1.86);
      ctx.quadraticCurveTo(0, -1.94, -0.27, -1.86);
      ctx.closePath();
      ctx.fill();
      // 어깨 / 목
      ctx.beginPath();
      ctx.ellipse(0, -1.85, 0.3, 0.09, 0, 0, Math.PI * 2);
      ctx.fill();
      ctx.fillRect(-0.055, -1.98, 0.11, 0.14);
      // 머리
      ctx.save();
      ctx.translate(0.015, -2.08);
      ctx.rotate(tilt);
      ctx.beginPath();
      ctx.ellipse(0, 0, 0.125, 0.145, 0, 0, Math.PI * 2);
      ctx.fill();
      ctx.restore();
      // 팔 : 추격자는 앞으로 뻗고, 나머지는 축 늘어짐
      for (let s2 = -1; s2 <= 1; s2 += 2) {
        const reach = kind === 'chase';
        const handX = s2 * (reach ? 0.36 : 0.34);
        const handY = reach ? -0.8 : -0.66;
        const swing = stride * s2 * 0.2 * armsK;
        ctx.lineWidth = reach ? 0.115 : 0.095;
        ctx.beginPath();
        ctx.moveTo(s2 * 0.25, -1.83);
        ctx.quadraticCurveTo(s2 * (reach ? 0.4 : 0.37) + swing, -1.3, handX + swing, handY);
        ctx.stroke();
        // 손
        ctx.beginPath();
        ctx.ellipse(handX + swing, handY + 0.02, 0.07, 0.055, 0, 0, Math.PI * 2);
        ctx.fill();
        // 손가락 (추격자)
        if (reach) {
          for (let k = -1; k <= 1; k++) {
            ctx.lineWidth = 0.028;
            ctx.beginPath();
            ctx.moveTo(handX + swing + k * 0.04, handY);
            ctx.lineTo(handX + swing + k * 0.06, handY + 0.14);
            ctx.stroke();
          }
        }
      }
      // 이상현상: 아래로 스러지는 자락
      if (kind === 'anomaly') {
        ctx.globalAlpha = a * 0.5;
        ctx.beginPath();
        ctx.moveTo(-0.21, -0.9);
        ctx.lineTo(0.21, -0.9);
        ctx.lineTo(0.34, 0.02);
        ctx.lineTo(-0.34, 0.02);
        ctx.closePath();
        ctx.fill();
        ctx.globalAlpha = a;
      }
      // 아주 약한 림 라이트
      ctx.strokeStyle = 'rgba(120,132,150,0.09)';
      ctx.lineWidth = 0.018;
      ctx.beginPath();
      ctx.moveTo(-0.27, -1.86);
      ctx.quadraticCurveTo(-0.29, -1.45, -0.17, -0.93);
      ctx.stroke();
      ctx.beginPath();
      ctx.moveTo(0.27, -1.86);
      ctx.quadraticCurveTo(0.29, -1.45, 0.17, -0.93);
      ctx.stroke();

      // 붉은 눈
      if (kind !== 'rush') {
        ctx.globalCompositeOperation = 'lighter';
        const eg = kind === 'anomaly' ? 0.1 : 0.08;
        ctx.globalAlpha = a * (kind === 'anomaly' ? 0.6 : 0.45);
        ctx.drawImage(this.art.blob, -0.075 - eg * 0.5, -2.1 - eg * 0.5, eg, eg);
        ctx.drawImage(this.art.blob, 0.045 - eg * 0.5, -2.1 - eg * 0.5, eg, eg);
        ctx.fillStyle = kind === 'anomaly' ? 'rgba(255,44,120,0.95)' : 'rgba(255,42,22,0.95)';
        ctx.fillRect(-0.055, -2.105, 0.026, 0.018);
        ctx.fillRect(0.032, -2.105, 0.026, 0.018);
        ctx.globalCompositeOperation = 'source-over';
      }
      ctx.restore();
      ctx.restore();
    },

    /* 속삭임의 형체 */
    drawWhisper(it, state) {
      const ctx = this.sctx, f = this.f, d = it.d;
      const m = f / d;
      const footY = this.syOf(0, d);
      const top = this.syOf(2.3, d);
      const half = 0.7 * m;
      ctx.save();
      if (!this.clipCols(it.sx - half, it.sx + half, d, top, footY)) { ctx.restore(); return; }
      ctx.save();
      ctx.translate(it.sx, footY);
      ctx.scale(m, m);
      ctx.globalAlpha = 0.5;
      ctx.fillStyle = 'rgba(3,4,6,0.92)';
      ctx.beginPath();
      ctx.moveTo(-0.22, -1.95);
      ctx.lineTo(0.22, -1.95);
      ctx.lineTo(0.16, 0);
      ctx.lineTo(-0.16, 0);
      ctx.closePath();
      ctx.fill();
      ctx.beginPath();
      ctx.ellipse(0.01, -2.16, 0.14, 0.17, 0, 0, Math.PI * 2);
      ctx.fill();
      ctx.globalCompositeOperation = 'lighter';
      ctx.globalAlpha = 0.55;
      ctx.fillStyle = 'rgba(210,225,215,0.55)';
      ctx.fillRect(-0.08, -2.2, 0.16, 0.02);
      ctx.fillRect(-0.07, -2.14, 0.14, 0.012);
      ctx.restore();
      ctx.restore();
    },

    /* -------------------------------------------------- 글로우 */
    drawGlows(state, ctx, W, H, f, horizon, px, pz, dirX, dirZ, rgtX, rgtZ) {
      const glows = state.glows || [];
      if (!glows.length) return;
      const items = [];
      for (let i = 0; i < glows.length; i++) {
        const g = glows[i];
        if (!isFinite(g.x) || !isFinite(g.z)) continue;
        const ddx = g.x - px, ddz = g.z - pz;
        const dep = ddx * dirX + ddz * dirZ;
        if (dep < 0.15 || dep > 30) continue;
        const sid = ddx * rgtX + ddz * rgtZ;
        items.push({ g: g, d: dep, side: sid, sx: W * 0.5 + f * sid / dep });
      }
      items.sort((a, b) => a.d - b.d);
      const cap = Math.min(items.length, 40);
      ctx.save();
      ctx.globalCompositeOperation = 'lighter';
      for (let i = 0; i < cap; i++) {
        const it = items[i], g = it.g, d = it.d;
        const x = it.sx, y = this.syOf(g.y == null ? 1.2 : g.y, d);
        const rad = f * (g.size == null ? 0.4 : g.size) / d;
        if (!isFinite(x) || !isFinite(y) || !isFinite(rad)) continue;
        if (rad < 0.8 || x < -rad * 2 || x > W + rad * 2) continue;
        const cx = clamp(Math.floor(x), 0, W - 1);
        if (this.zBuf[cx] <= d - 0.12) continue;
        const a = clamp((g.a == null ? 0.2 : g.a) * (1 - d / 32), 0, 1);
        if (a < 0.004) continue;
        const c = g.color || [1, 1, 1];
        const gr = ctx.createRadialGradient(x, y, 0, x, y, rad);
        gr.addColorStop(0, 'rgba(' + (c[0] * 255 | 0) + ',' + (c[1] * 255 | 0) + ',' + (c[2] * 255 | 0) + ',' + a.toFixed(3) + ')');
        gr.addColorStop(0.45, 'rgba(' + (c[0] * 255 | 0) + ',' + (c[1] * 255 | 0) + ',' + (c[2] * 255 | 0) + ',' + (a * 0.35).toFixed(3) + ')');
        gr.addColorStop(1, 'rgba(' + (c[0] * 255 | 0) + ',' + (c[1] * 255 | 0) + ',' + (c[2] * 255 | 0) + ',0)');
        ctx.fillStyle = gr;
        ctx.fillRect(x - rad, y - rad, rad * 2, rad * 2);
      }
      ctx.restore();
    },

    /* -------------------------------------------------- 먼지 */
    drawDust(state, ctx, W, H, f, horizon, px, pz, dirX, dirZ, rgtX, rgtZ) {
      const t = state.time || 0;
      const fl = this._flashOn;
      const tanH = (W * 0.5) / f;
      ctx.save();
      ctx.globalCompositeOperation = 'lighter';
      const dz = this.dust;
      const dMul = NS.qualityParams ? NS.qualityParams().dust : 1;
      const dN = Math.min(dz.length, Math.max(24, Math.round(dz.length * dMul)));
      for (let i = 0; i < dN; i++) {
        const p = dz[i];
        let wx = px + (((p.x + Math.sin(t * 0.13 + p.ph) * 0.6 - px) % 16) + 24) % 16 - 8;
        let wz = pz + (((p.z + Math.cos(t * 0.11 + p.ph * 1.7) * 0.6 - pz) % 16) + 24) % 16 - 8;
        const wy = p.y + Math.sin(t * 0.09 + p.ph * 1.4) * 0.2;
        const ddx = wx - px, ddz = wz - pz;
        const d = ddx * dirX + ddz * dirZ;
        if (d < 0.4 || d > 9) continue;
        const sid = ddx * rgtX + ddz * rgtZ;
        const x = W * 0.5 + f * sid / d;
        if (x < 0 || x > W) continue;
        const y = this.syOf(wy, d);
        if (y < 0 || y > H) continue;
        const cosA = d / Math.hypot(sid, d);
        const a = smoothstep(0.55, 0.9, cosA) * (0.10 + 0.9 * fl) * smoothstep(9, 1.2, d) * (0.4 + 0.6 * Math.sin(t * 1.7 + p.ph * 30));
        if (a < 0.01) continue;
        const r = clamp(f * 0.012 / d + 0.5, 0.6, 3.2);
        ctx.globalAlpha = clamp(a, 0, 0.9);
        ctx.drawImage(this.art.blob, x - r, y - r, r * 2, r * 2);
      }
      ctx.restore();
    },

    /* -------------------------------------------------- 합성 / 후처리 */
    post(state, G) {
      const ctx = this.ctx, sctx = this.sctx;
      const cv = this.canvas;
      const dw = this.W, dh = this.H;
      const W = this.W, H = this.H;
      const pp = this.profile ? (this.profile.postParts = this.profile.postParts || {}) : null;
      let tp = pp ? nowMs() : 0;

      /* ---- 장면 해상도에서 처리 (모바일 비용 절감) ---- */
      // 이상현상 보랏빛
      const anom = clamp(state.anomaly || 0, 0, 1);
      if (anom > 0.01) {
        const g = sctx.createRadialGradient(W * 0.5, H * 0.5, Math.min(W, H) * 0.1, W * 0.5, H * 0.5, Math.max(W, H) * 0.72);
        g.addColorStop(0, 'rgba(60,0,90,0)');
        g.addColorStop(1, 'rgba(85,10,120,' + (0.4 * anom).toFixed(3) + ')');
        sctx.fillStyle = g;
        sctx.fillRect(0, 0, W, H);
      }
      // 피해 : 가장자리 붉은 기
      const dmg = clamp(state.damage || 0, 0, 1);
      if (dmg > 0.01) {
        const g = sctx.createRadialGradient(W * 0.5, H * 0.5, Math.min(W, H) * 0.24, W * 0.5, H * 0.5, Math.max(W, H) * 0.78);
        g.addColorStop(0, 'rgba(120,0,0,0)');
        g.addColorStop(0.6, 'rgba(130,10,8,' + (0.26 * dmg).toFixed(3) + ')');
        g.addColorStop(1, 'rgba(150,12,8,' + (0.72 * dmg).toFixed(3) + ')');
        sctx.fillStyle = g;
        sctx.fillRect(0, 0, W, H);
      }
      // 손전등 원추 조명 — 화면 중앙 아래에서 퍼지는 따뜻한 빛
      const fo = clamp(this._flashOn == null ? 0 : this._flashOn, 0, 1);
      if (fo > 0.02) {
        const cx0 = W * 0.5, cy0 = H * 0.56;
        const g = sctx.createRadialGradient(cx0, cy0, Math.min(W, H) * 0.04, cx0, cy0, Math.max(W, H) * 0.66);
        g.addColorStop(0, 'rgba(246,250,255,' + (0.10 * fo).toFixed(3) + ')');
        g.addColorStop(0.35, 'rgba(232,242,255,' + (0.05 * fo).toFixed(3) + ')');
        g.addColorStop(0.7, 'rgba(214,232,255,' + (0.016 * fo).toFixed(3) + ')');
        g.addColorStop(1, 'rgba(200,220,255,0)');
        sctx.save();
        sctx.globalCompositeOperation = 'lighter';
        sctx.fillStyle = g;
        sctx.fillRect(0, 0, W, H);
        sctx.restore();
      }
      // 비네트 (그라디언트는 크기/세기가 바뀔 때만 새로 만든다)
      const vig = state.vignette == null ? 1 : state.vignette;
      const vkey = W + 'x' + H + 'x' + vig;
      if (this._vigKey !== vkey) {
        const g = sctx.createRadialGradient(W * 0.5, H * 0.48, Math.min(W, H) * 0.16, W * 0.5, H * 0.5, Math.max(W, H) * 0.62);
        g.addColorStop(0, 'rgba(0,0,0,0)');
        g.addColorStop(0.58, 'rgba(0,0,0,' + (0.18 * vig).toFixed(3) + ')');
        g.addColorStop(1, 'rgba(0,0,0,' + (0.62 * vig).toFixed(3) + ')');
        this._vigGrad = g;
        this._vigKey = vkey;
      }
      sctx.fillStyle = this._vigGrad;
      sctx.fillRect(0, 0, W, H);
      if (pp) { const n = nowMs(); pp.tint = n - tp; tp = n; }
      // 필름 그레인
      const grain = state.grain == null ? 0.03 : state.grain;
      if (grain > 0.001) {
        if (!this._grainPat) this._grainPat = sctx.createPattern(this.art.noise, 'repeat');
        sctx.save();
        sctx.globalCompositeOperation = 'overlay';
        sctx.globalAlpha = clamp(grain * 5.5, 0, 0.5);
        sctx.translate(-((Math.random() * 128) | 0), -((Math.random() * 128) | 0));
        sctx.fillStyle = this._grainPat;
        sctx.fillRect(0, 0, W + 128, H + 128);
        sctx.restore();
      }
      if (pp) { const n = nowMs(); pp.grain = n - tp; tp = n; }

      ctx.save();
      ctx.globalCompositeOperation = 'source-over';
      ctx.globalAlpha = 1;

      // 글리치 : 가로 밴드 어긋남
      const glitch = clamp(state.glitch || 0, 0, 1.6);
      if (glitch > 0.02) {
        const bands = 7;
        const bh = dh / bands;
        for (let i = 0; i < bands; i++) {
          if (Math.random() > 0.62 * Math.min(1, glitch)) continue;
          const dx = (Math.random() - 0.5) * dw * 0.045 * glitch;
          const dy = (Math.random() - 0.5) * bh * 0.5 * glitch;
          ctx.drawImage(cv, 0, i * bh, dw, bh, dx, i * bh + dy, dw, bh);
        }
        ctx.globalCompositeOperation = 'lighter';
        ctx.fillStyle = 'rgba(70,0,95,' + (0.05 * Math.min(1, glitch)).toFixed(3) + ')';
        ctx.fillRect(0, 0, dw, dh);
        ctx.globalCompositeOperation = 'source-over';
      }

      // 사물함 문틈 (은신)
      if (G && G.hidden) {
        const g2 = ctx.createRadialGradient(dw * 0.5, dh * 0.47, Math.min(dw, dh) * 0.10, dw * 0.5, dh * 0.47, Math.max(dw, dh) * 0.7);
        g2.addColorStop(0, 'rgba(0,0,0,0)');
        g2.addColorStop(0.5, 'rgba(0,0,0,0.42)');
        g2.addColorStop(1, 'rgba(0,0,0,0.9)');
        ctx.fillStyle = g2;
        ctx.fillRect(0, 0, dw, dh);
        // 금속 슬랫
        const slat = Math.max(5, dh * 0.026);
        ctx.fillStyle = 'rgba(0,0,0,0.34)';
        for (let y = dh * 0.05; y < dh; y += slat * 3) ctx.fillRect(0, y, dw, slat);
        ctx.fillStyle = 'rgba(220,230,220,0.04)';
        for (let y = dh * 0.05 + slat; y < dh; y += slat * 3) ctx.fillRect(0, y, dw, Math.max(1, slat * 0.2));
      }

      // 백색 플래시 / 페이드
      const flash = clamp(state.flash || 0, 0, 1);
      if (flash > 0.005) {
        ctx.fillStyle = 'rgba(255,246,230,' + flash.toFixed(3) + ')';
        ctx.fillRect(0, 0, dw, dh);
      }
      const fade = clamp(state.fade || 0, 0, 1);
      if (fade > 0.005) {
        ctx.fillStyle = 'rgba(2,3,4,' + fade.toFixed(3) + ')';
        ctx.fillRect(0, 0, dw, dh);
      }
      ctx.restore();
    }
  };

  NS.Renderer2D = R2;
})(window.NS);
