/* ════════════════════════════════════════════════════════════════════
   1944 · 통곡의 전선 — audio.js (v3)
   이중 오디오 엔진 (외부 파일·CDN 요청 0):
   ① AudioContext 합성음 — 데스크톱·일반 브라우저용 주 채널
   ② HTML5 <audio> + 런타임 생성 PCM WAV(data:audio/wav;base64) 풀
      — iOS WKWebView(피클 미니앱)에서 AudioContext가 running으로 보여도
        무음이 되는 문제를 우회하는 2차 채널.
      · 기관총·아군 소총·폭발·전차/포격·핵 붐·확인음·클릭은
        AudioContext가 running이 아니면 무조건 HTML <audio> 채널로 재생
      · iOS WebView(UA에 Safari/ 없음)에서는 HTML 채널을 1차로 쓰고
        AudioContext가 살아 있으면 함께 재생(이중)
      · 확인음(confirm/testSound)은 항상 두 채널을 동시에 재생
      · 첫 터치/포인터/클릭/키 제스처에서 짧은 무음 WAV를 재생해
        WKWebView 미디어 세션을 깨운다
   iOS / Pickle WebView 오디오 언락: 제스처 동기 콜스택에서 resume() +
   1샘플 무음 버퍼 재생 + navigator.audioSession.type = 'playback'
   ════════════════════════════════════════════════════════════════════ */
(function (global) {
  'use strict';
  let ctx = null, master = null, comp = null, noiseBuf = null, silentBuf = null;
  let muted = false;
  let unlocked = false, initTried = false;
  let ambientOn = false, ambNodes = [];
  let events = 0, lastSound = '', lastEventAt = 0;
  let allyShotAt = 0;
  const fireCounts = { shot: 0, mg42Fire: 0, m2Fire: 0 };   // v4.2: 화기별 발사음 호출 횟수(진단용)
  let lastError = '';
  const MASTER_VOL = 0.85;

  function nowMs() { return (global.performance && global.performance.now) ? global.performance.now() : Date.now(); }
  function fmtErr(e) { return (e && (e.name || e.message)) ? ((e.name ? e.name + ': ' : '') + (e.message || '')) : String(e); }

  const UA = (global.navigator && global.navigator.userAgent) || '';
  const IS_IOS = /iPad|iPhone|iPod/.test(UA) || !!(global.navigator && global.navigator.platform === 'MacIntel' && global.navigator.maxTouchPoints > 1);
  const IS_WEBVIEW = IS_IOS && !/Safari\//.test(UA);   // iOS WKWebView (피클 미니앱 등)
  let forceHtml = false;                               // 진단/테스트용: HTML 채널 강제

  // ═══════════════════ HTML5 <audio> 런타임 WAV 엔진 ═══════════════════
  const SR = 22050;
  const html = {
    ready: false, tried: false, pools: {}, lastAt: {}, rr: {},
    plays: 0, tries: 0, pings: 0, lastKind: '', lastAtOk: 0,
    lastError: '', pingAt: 0
  };

  // ── WAV 인코더: 모노 16-bit PCM → data:audio/wav;base64 ──
  function synth(sr, dur, peak, raw) {
    const n = Math.max(1, Math.floor(sr * dur));
    const st = raw(sr, n);
    const arr = new Float32Array(n);
    let mx = 0;
    for (let i = 0; i < n; i++) {
      let s = st(i / sr, i, n);
      if (s !== s) s = 0;
      arr[i] = s;
      const a = s < 0 ? -s : s;
      if (a > mx) mx = a;
    }
    const g = mx > 1e-6 ? (peak / mx) : 0;
    const buf = new ArrayBuffer(44 + n * 2);
    const dv = new DataView(buf);
    const wstr = function (o, s) { for (let i = 0; i < s.length; i++) dv.setUint8(o + i, s.charCodeAt(i)); };
    wstr(0, 'RIFF'); dv.setUint32(4, 36 + n * 2, true); wstr(8, 'WAVE'); wstr(12, 'fmt ');
    dv.setUint32(16, 16, true); dv.setUint16(20, 1, true); dv.setUint16(22, 1, true);
    dv.setUint32(24, sr, true); dv.setUint32(28, sr * 2, true); dv.setUint16(32, 2, true); dv.setUint16(34, 16, true);
    wstr(36, 'data'); dv.setUint32(40, n * 2, true);
    for (let i = 0; i < n; i++) {
      let s = arr[i] * g;
      if (s > 1) s = 1; else if (s < -1) s = -1;
      dv.setInt16(44 + i * 2, s < 0 ? Math.round(s * 0x8000) : Math.round(s * 0x7fff), true);
    }
    let bin = '';
    const bytes = new Uint8Array(buf), CH = 0x8000;
    for (let i = 0; i < bytes.length; i += CH) {
      bin += String.fromCharCode.apply(null, bytes.subarray(i, Math.min(bytes.length, i + CH)));
    }
    return 'data:audio/wav;base64,' + global.btoa(bin);
  }

  // ── 사운드별 합성기 ──
  function rawShot(sr) {
    let ph = 0, lp = 0;
    return function (t) {
      const nz = Math.random() * 2 - 1;
      lp += (nz - lp) * 0.55; const hp = nz - lp;
      const f = 46 + 190 * Math.exp(-t * 24); ph += f / sr;
      const thump = Math.sin(ph * 6.2831853) * Math.exp(-t * 22);
      const crack = hp * Math.exp(-t * 46);
      return Math.tanh((thump * 0.62 + crack * 0.58) * 1.25);
    };
  }
  // v4.2: MG 42 — 날카롭고 찢어지는 듯한 고속 연사음('히틀러의 전기톱')
  function rawMg42(sr) {
    let ph = 0, lp = 0, rp = 0;
    return function (t) {
      const nz = Math.random() * 2 - 1;
      lp += (nz - lp) * 0.82; const hp = nz - lp;
      const rip = Math.sin((rp += 145 / sr) * 6.2831853);      // 145Hz 톱니 변조로 찢어지는 질감
      const f = 120 + 430 * Math.exp(-t * 46); ph += f / sr;
      const crack = hp * Math.exp(-t * 68) * (0.72 + 0.28 * rip);
      const body = Math.sin(ph * 6.2831853) * Math.exp(-t * 34);
      return Math.tanh((crack * 0.72 + body * 0.5) * 1.4);
    };
  }
  // v4.2: M2 .50 브라우닝 — 묵직하게 쿵쿵 울리는 저음 대구경 사격음
  function rawM2(sr) {
    let ph = 0, ph2 = 0, lp = 0, lp2 = 0;
    return function (t) {
      const nz = Math.random() * 2 - 1;
      lp += (nz - lp) * (0.2 + 0.5 * Math.exp(-t * 18)); lp2 += (lp - lp2) * 0.25;
      const f = 34 + 120 * Math.exp(-t * 16); ph += f / sr;
      const f2 = 70 + 190 * Math.exp(-t * 26); ph2 += f2 / sr;
      const sub = Math.sin(ph * 6.2831853) * Math.exp(-t * 13);
      const body = Math.sin(ph2 * 6.2831853) * Math.exp(-t * 22);
      const crack = nz * Math.exp(-t * 60) * 0.5;
      const atk = 1 - Math.exp(-t * 420);
      return Math.tanh((sub * 1.0 + body * 0.62 + lp2 * 1.6 * Math.exp(-t * 12) + crack) * atk * 1.15);
    };
  }
  function rawAllyShot(sr) {
    let ph = 0, lp = 0;
    return function (t) {
      const nz = Math.random() * 2 - 1;
      lp += (nz - lp) * 0.35; const hp = nz - lp;
      const f = 40 + 150 * Math.exp(-t * 28); ph += f / sr;
      const thump = Math.sin(ph * 6.2831853) * Math.exp(-t * 26);
      return Math.tanh((thump * 0.45 + hp * Math.exp(-t * 48) * 0.5) * 0.9) * 0.8;
    };
  }
  function rawExplode(sr) {
    let ph = 0, lp = 0, lp2 = 0, lp3 = 0;
    return function (t) {
      const nz = Math.random() * 2 - 1;
      lp += (nz - lp) * (0.03 + 0.22 * Math.exp(-t * 4));
      lp2 += (lp - lp2) * 0.10; lp3 += (lp2 - lp3) * 0.25;
      const f = 28 + 90 * Math.exp(-t * 5.5); ph += f / sr;
      const body = Math.sin(ph * 6.2831853) * Math.exp(-t * 4.6);
      const crack = nz * Math.exp(-t * 55) * 0.45;
      const atk = 1 - Math.exp(-t * 260);
      const env = Math.exp(-t * 2.4);
      return Math.tanh((lp3 * 6.5 * env + body * 0.85 + crack) * atk);
    };
  }
  function rawTank(sr) {
    let ph = 0, lp = 0, lp2 = 0;
    return function (t) {
      const nz = Math.random() * 2 - 1;
      lp += (nz - lp) * (0.05 + 0.25 * Math.exp(-t * 5));
      lp2 += (lp - lp2) * 0.18;
      const f = 34 + 105 * Math.exp(-t * 6); ph += f / sr;
      const body = Math.sin(ph * 6.2831853) * Math.exp(-t * 5.4);
      const crack = nz * Math.exp(-t * 60) * 0.5;
      const atk = 1 - Math.exp(-t * 280);
      return Math.tanh((lp2 * 7.5 * Math.exp(-t * 3.2) + body * 0.9 + crack) * atk);
    };
  }
  function rawNuke(sr) {
    let ph1 = 0, ph2 = 0, lp = 0, lp2 = 0;
    return function (t) {
      const nz = Math.random() * 2 - 1;
      lp += (nz - lp) * (0.008 + 0.09 * Math.exp(-t * 1.6));
      lp2 += (lp - lp2) * 0.06;
      const f1 = 17 + 34 * Math.exp(-t * 1.1); ph1 += f1 / sr;
      const f2 = 24 + 52 * Math.exp(-t * 2.4); ph2 += f2 / sr;
      const sub = Math.sin(ph1 * 6.2831853) * Math.exp(-t * 0.55);
      const body = Math.sin(ph2 * 6.2831853) * Math.exp(-t * 1.25);
      const crack = nz * Math.exp(-t * 20) * 0.55;
      const rumble = lp2 * 11 * Math.exp(-t * 0.62);
      const atk = 1 - Math.exp(-t * (t < 0.02 ? 180 : 30));
      // 2차 럼블 (0.5s 부근)
      const t2 = t - 0.45;
      const sec = t2 > 0 ? (lp * 6 * Math.exp(-t2 * 1.1)) : 0;
      return Math.tanh((sub * 1.0 + body * 0.75 + rumble + sec + crack) * atk * 1.15);
    };
  }
  function rawNaval(sr) {
    // v4: 전함 16인치 함포 폭발 — 묵직한 초저음 + 항아리 같은 저역 럼블 + 충격파
    let ph1 = 0, ph2 = 0, lp = 0, lp2 = 0;
    return function (t) {
      const nz = Math.random() * 2 - 1;
      lp += (nz - lp) * (0.012 + 0.16 * Math.exp(-t * 2.6));
      lp2 += (lp - lp2) * 0.08;
      const f1 = 19 + 46 * Math.exp(-t * 1.9); ph1 += f1 / sr;
      const f2 = 30 + 78 * Math.exp(-t * 4.0); ph2 += f2 / sr;
      const sub = Math.sin(ph1 * 6.2831853) * Math.exp(-t * 1.0);
      const body = Math.sin(ph2 * 6.2831853) * Math.exp(-t * 2.3);
      const crack = nz * Math.exp(-t * 42) * 0.5;
      const rumble = lp2 * 10 * Math.exp(-t * 1.05);
      const atk = 1 - Math.exp(-t * 300);
      return Math.tanh((sub * 1.25 + body * 0.9 + rumble + crack) * atk * 1.2);
    };
  }
  function rawConfirm(sr) {
    let p1 = 0, p2 = 0;
    return function (t) {
      let s = 0;
      if (t < 0.105) {
        p1 += 660 / sr;
        const e = Math.min(1, t / 0.006) * Math.exp(-t * 6);
        s = Math.sin(p1 * 6.2831853) * e * 0.8;
      } else {
        const tt = t - 0.105, d = 0.30;
        p2 += 990 / sr;
        const e = Math.min(1, tt / 0.006) * Math.min(1, Math.max(0, (d - tt) / 0.09));
        s = (Math.sin(p2 * 6.2831853) * 0.8 + Math.sin(p2 * 2 * 6.2831853) * 0.22) * e;
      }
      return s;
    };
  }
  function rawClick(sr) {
    let ph = 0;
    return function (t) {
      const f = 520 + 240 * Math.exp(-t * 60); ph += f / sr;
      const sq = Math.sin(ph * 6.2831853); const s = sq >= 0 ? 0.7 : -0.7;
      return s * Math.exp(-t * 70);
    };
  }
  function rawPing(sr) {
    let ph = 0;
    return function (t) { ph += 440 / sr; return Math.sin(ph * 6.2831853) * 0.5 * Math.min(1, (0.06 - t) / 0.01); };
  }

  // kind: dur(초) · peak(정규화 피크=체감 음량) · size(풀 개수) · gap(ms 최소 간격) · raw
  const HTML_SOUNDS = {
    shot:       { dur: 0.11, peak: 0.55, size: 5, gap: 18,  raw: rawShot },
    mg42Fire:   { dur: 0.075, peak: 0.52, size: 6, gap: 10, raw: rawMg42 },
    m2Fire:     { dur: 0.17, peak: 0.66, size: 4, gap: 20,  raw: rawM2 },
    allyShot:   { dur: 0.09, peak: 0.30, size: 3, gap: 55,  raw: rawAllyShot },
    explode:    { dur: 0.95, peak: 0.85, size: 3, gap: 60,  raw: rawExplode },
    tankCannon: { dur: 0.70, peak: 0.80, size: 2, gap: 80,  raw: rawTank },
    navalBoom:  { dur: 2.40, peak: 1.00, size: 2, gap: 120, raw: rawNaval },
    nukeBoom:   { dur: 3.40, peak: 1.00, size: 1, gap: 200, raw: rawNuke },
    confirm:    { dur: 0.40, peak: 0.55, size: 2, gap: 60,  raw: rawConfirm },
    click:      { dur: 0.05, peak: 0.22, size: 1, gap: 40,  raw: rawClick },
    ping:       { dur: 0.06, peak: 0.03, size: 1, gap: 250, raw: rawPing }
  };

  function buildPool(kind) {
    if (typeof global.Audio !== 'function') return null;
    const cfg = HTML_SOUNDS[kind];
    if (!cfg) return null;
    try {
      if (!cfg.uri) cfg.uri = synth(SR, cfg.dur, cfg.peak, cfg.raw);
      const pool = [];
      for (let i = 0; i < cfg.size; i++) {
        const a = new global.Audio();
        a.preload = 'auto';
        a.playsInline = true;
        try { a.setAttribute('playsinline', ''); } catch (e) {}
        try { a.setAttribute('webkit-playsinline', ''); } catch (e) {}
        a.volume = 1.0;
        a.src = cfg.uri;
        try { a.load(); } catch (e) {}
        pool.push(a);
      }
      html.pools[kind] = pool;
      return pool;
    } catch (e) { html.lastError = fmtErr(e); lastError = 'html-build: ' + html.lastError; return null; }
  }

  function initHtml() {
    if (html.ready) return true;
    if (html.tried) return html.ready;
    html.tried = true;
    try {
      if (typeof global.Audio !== 'function' || typeof global.btoa !== 'function') {
        html.lastError = 'Audio()/btoa 미지원';
        return false;
      }
      for (const k in HTML_SOUNDS) {
        if (k === 'nukeBoom' || k === 'navalBoom') continue;   // 큰 샘플은 첫 사용 시 생성
        buildPool(k);
      }
      html.ready = true;
      return true;
    } catch (e) { html.lastError = fmtErr(e); lastError = 'html-init: ' + html.lastError; return false; }
  }

  function htmlPlay(kind) {
    if (muted) return false;
    if (!initHtml()) return false;
    const cfg = HTML_SOUNDS[kind];
    if (!cfg) return false;
    let pool = html.pools[kind];
    if (!pool) { pool = buildPool(kind); if (!pool) return false; }
    const ms = nowMs();
    if (ms - (html.lastAt[kind] || 0) < (cfg.gap || 0)) return false;
    html.lastAt[kind] = ms;
    let el = null;
    for (let i = 0; i < pool.length; i++) {
      const e = pool[i];
      if (e.paused || e.ended) { el = e; break; }
    }
    if (!el) { const i = (html.rr[kind] = ((html.rr[kind] || 0) + 1) % pool.length); el = pool[i]; }
    try {
      try { el.currentTime = 0; } catch (e0) {}
      const p = el.play();
      if (kind !== 'ping') html.tries++;
      const done = function () {
        if (kind === 'ping') { html.pings++; }
        else { html.plays++; html.lastKind = kind; html.lastAtOk = nowMs(); }
        // 실제 재생(제스처 핑 포함)에 성공하면 이전 제스처 전 autoplay 거부 기록은 지운다
        html.lastError = ''; lastError = '';
      };
      if (p && typeof p.then === 'function') {
        p.then(done).catch(function (err) {
          html.lastError = fmtErr(err);
          lastError = 'html-play(' + kind + '): ' + html.lastError;
        });
      } else done();
      return true;
    } catch (e) {
      html.lastError = fmtErr(e);
      lastError = 'html-play(' + kind + '): ' + html.lastError;
      return false;
    }
  }

  // 제스처 안에서 호출: 짧은 무음 WAV 재생으로 WKWebView 미디어 세션 언락
  function htmlPing() {
    if (muted) return false;
    return htmlPlay('ping');
  }

  function stopHtmlAll() {
    for (const k in html.pools) {
      const pool = html.pools[k];
      for (let i = 0; i < pool.length; i++) {
        try { pool[i].pause(); try { pool[i].currentTime = 0; } catch (e) {} } catch (e) {}
      }
    }
  }

  // ═══════════════════ AudioContext 합성 엔진 ═══════════════════
  function init() {
    if (ctx) return true;
    if (initTried) return !!ctx;
    initTried = true;
    const AC = global.AudioContext || global.webkitAudioContext;
    if (!AC) { console.warn('[audio] AudioContext 미지원 — HTML 오디오 채널 사용'); return false; }
    try {
      try { ctx = new AC({ latencyHint: 'interactive' }); } catch (e1) { ctx = new AC(); }
    } catch (e) {
      ctx = null;
      lastError = 'ctx-init: ' + fmtErr(e);
      console.warn('[audio] AudioContext 생성 실패:', e);
      return false;
    }
    try {
      master = ctx.createGain();
      master.gain.value = muted ? 0 : MASTER_VOL;
      // 클리핑 방지용 컴프레서 (체감 음량 확보 + 피크 억제)
      comp = ctx.createDynamicsCompressor();
      comp.threshold.value = -16; comp.knee.value = 20; comp.ratio.value = 6;
      comp.attack.value = 0.003; comp.release.value = 0.25;
      master.connect(comp); comp.connect(ctx.destination);
    } catch (e) {
      console.warn('[audio] master/compressor 구성 오류:', e);
      try { master = ctx.createGain(); master.gain.value = muted ? 0 : MASTER_VOL; master.connect(ctx.destination); } catch (e2) {}
    }
    // 2s white noise buffer
    try {
      const len = Math.floor(ctx.sampleRate * 2);
      noiseBuf = ctx.createBuffer(1, len, ctx.sampleRate);
      const d = noiseBuf.getChannelData(0);
      for (let i = 0; i < len; i++) d[i] = Math.random() * 2 - 1;
      // 1-sample silent buffer (iOS WebKit 오디오 잠금 해제용)
      silentBuf = ctx.createBuffer(1, 1, ctx.sampleRate);
      silentBuf.getChannelData(0)[0] = 0;
    } catch (e) { console.warn('[audio] buffer 생성 오류:', e); }
    try { if (ctx.addEventListener) ctx.addEventListener('statechange', onStateChange); } catch (e) {}
    if (ctx.state === 'running') unlocked = true;
    return true;
  }

  function onStateChange() {
    if (ctx && ctx.state === 'running') unlocked = true;
  }

  function tryResume() {
    if (!ctx) return;
    try {
      if (ctx.state === 'suspended' || ctx.state === 'interrupted') {
        const pr = ctx.resume();
        if (pr && pr.then) pr.then(function () { if (ctx && ctx.state === 'running') unlocked = true; }).catch(function (e) {
          lastError = 'resume: ' + fmtErr(e && e.name ? e : e);
          console.warn('[audio] resume 실패:', e && e.name ? e.name : e);
        });
      }
    } catch (e) { lastError = 'resume: ' + fmtErr(e); console.warn('[audio] resume 예외:', e); }
  }

  function playSilent() {
    if (!ctx || !silentBuf) return;
    try {
      const s = ctx.createBufferSource();
      s.buffer = silentBuf;
      s.connect(ctx.destination);
      s.start(0);
    } catch (e) {}
  }

  // 제스처 안에서 동기적으로 호출: init → resume → 무음 1샘플 재생 + HTML 무음 WAV 핑
  function unlock() {
    const hasCtx = init();
    let okRun = false;
    if (hasCtx) {
      try {
        if (global.navigator && global.navigator.audioSession && global.navigator.audioSession.type !== 'playback') {
          global.navigator.audioSession.type = 'playback';
        }
      } catch (e) {}
      tryResume();
      playSilent();
      if (ctx && ctx.state === 'running') {
        unlocked = true;
        // 제스처 언락 성공 → 이전 제스처 전 autoplay 거부 기록은 지운다
        lastError = ''; html.lastError = '';
      }
      okRun = !!(ctx && ctx.state === 'running');
    }
    htmlPing();
    return okRun;
  }

  // 첫 제스처 + 이후 터치마다 언락 재시도
  function gestureUnlock() { unlock(); }
  ['touchstart', 'touchend', 'pointerdown', 'click', 'keydown'].forEach(function (t) {
    try { global.addEventListener(t, gestureUnlock, { capture: true, passive: true }); } catch (e) {}
  });
  // 잠금 상태 변동(통화·백그라운드 복귀 등) 대응
  ['touchstart', 'touchend'].forEach(function (t) {
    try {
      global.addEventListener(t, function () { if (ctx && ctx.state !== 'running') { tryResume(); playSilent(); } htmlPing(); }, { capture: true, passive: true });
    } catch (e) {}
  });
  try {
    global.document.addEventListener('visibilitychange', function () {
      if (!global.document.hidden) { tryResume(); playSilent(); }
    });
  } catch (e) {}
  global.addEventListener('pageshow', function () { tryResume(); });
  global.addEventListener('focus', function () { tryResume(); });

  function resume() { tryResume(); }
  function setMuted(m) {
    muted = !!m;
    try { if (master) master.gain.setTargetAtTime(muted ? 0 : MASTER_VOL, ctx.currentTime, 0.02); } catch (e) {}
    if (muted) stopHtmlAll();
  }
  function isMuted() { return muted; }
  function ok() {
    if (!ctx || muted) return false;
    if (ctx.state !== 'running') tryResume();
    return true;
  }
  function now() { return ctx.currentTime; }
  function note(name) {
    events++; lastSound = name; lastEventAt = nowMs();
    if (fireCounts[name] != null) fireCounts[name]++;
    if (!ctx) init();
  }

  // ── 채널 라우팅 ──
  function ctxOn() { return !!(ctx && ctx.state === 'running'); }
  // 핵심 효과: ctx가 running이 아니면 무조건 HTML <audio> 채널로.
  // iOS WebView는 HTML 채널 우선(+ctx 살아 있으면 이중 재생).
  // confirm/forceBoth는 항상 두 채널 동시 재생.
  function route(kind, ctxFn, forceBoth) {
    if (muted) return;
    const c = ctxOn();
    if (forceBoth) {
      if (c) { try { ctxFn(); } catch (e) { lastError = 'ctx-' + kind + ': ' + fmtErr(e); } }
      htmlPlay(kind);
      return;
    }
    if (forceHtml) { htmlPlay(kind); return; }
    if (IS_WEBVIEW) {
      htmlPlay(kind);
      if (c) { try { ctxFn(); } catch (e) {} }
      return;
    }
    if (c) { try { ctxFn(); } catch (e) { lastError = 'ctx-' + kind + ': ' + fmtErr(e); } }
    else htmlPlay(kind);
  }

  // ── building blocks ──
  function noise(t0, dur, type, f0, f1, q, peak, attack, curve) {
    if (!ok()) return;
    try {
      const src = ctx.createBufferSource(); src.buffer = noiseBuf; src.loop = true;
      const flt = ctx.createBiquadFilter();
      flt.type = type || 'lowpass'; flt.Q.value = q == null ? 0.8 : q;
      flt.frequency.setValueAtTime(Math.max(20, f0), t0);
      flt.frequency.exponentialRampToValueAtTime(Math.max(20, f1), t0 + dur);
      const g = ctx.createGain();
      g.gain.setValueAtTime(0.0001, t0);
      g.gain.exponentialRampToValueAtTime(Math.max(0.0002, peak), t0 + (attack || 0.01));
      g.gain.exponentialRampToValueAtTime(0.0001, t0 + dur);
      if (curve === 'lin') { g.gain.linearRampToValueAtTime(0.0001, t0 + dur); }
      src.connect(flt); flt.connect(g); g.connect(master);
      src.start(t0, Math.random() * 1.2); src.stop(t0 + dur + 0.05);
    } catch (e) { lastError = 'noise: ' + fmtErr(e); console.warn('[audio] noise 오류:', e); }
  }
  function tone(t0, dur, type, f0, f1, peak, attack) {
    if (!ok()) return;
    try {
      const o = ctx.createOscillator();
      o.type = type || 'sine';
      o.frequency.setValueAtTime(Math.max(10, f0), t0);
      o.frequency.exponentialRampToValueAtTime(Math.max(10, f1), t0 + dur);
      const g = ctx.createGain();
      g.gain.setValueAtTime(0.0001, t0);
      g.gain.exponentialRampToValueAtTime(Math.max(0.0002, peak), t0 + (attack || 0.008));
      g.gain.exponentialRampToValueAtTime(0.0001, t0 + dur);
      o.connect(g); g.connect(master);
      o.start(t0); o.stop(t0 + dur + 0.05);
    } catch (e) { lastError = 'tone: ' + fmtErr(e); console.warn('[audio] tone 오류:', e); }
  }

  // ── effects ──
  function shot() {
    note('shot');
    route('shot', function () {
      const t = now();
      noise(t, 0.075, 'bandpass', 2400, 700, 0.9, 0.42, 0.003);
      tone(t, 0.09, 'triangle', 170, 52, 0.48, 0.003);
    });
  }
  // v4.2: MG 42 발사음 — AudioContext 채널(날카롭고 찢어지는 연속 전기톱)
  function mg42Fire() {
    note('mg42Fire');
    route('mg42Fire', function () {
      const t = now();
      noise(t, 0.05, 'bandpass', 3800, 1500, 1.5, 0.34, 0.0015);
      noise(t, 0.028, 'highpass', 5600, 2800, 0.8, 0.2, 0.001);
      tone(t, 0.045, 'sawtooth', 320, 130, 0.17, 0.0015);
      tone(t, 0.055, 'triangle', 190, 62, 0.24, 0.0015);
    });
  }
  // v4.2: M2 .50 브라우닝 발사음 — 묵직한 저음 쿵쿵 사격음
  function m2Fire() {
    note('m2Fire');
    route('m2Fire', function () {
      const t = now();
      noise(t, 0.17, 'lowpass', 1100, 120, 0.9, 0.62, 0.004);
      noise(t, 0.04, 'highpass', 2600, 900, 0.7, 0.24, 0.002);
      tone(t, 0.21, 'sine', 96, 28, 0.78, 0.004);
      tone(t, 0.1, 'triangle', 210, 55, 0.42, 0.003);
    });
  }
  // v4.2: 화기 교체 볼트 작동음(짧은 철컥-철컥)
  function bolt() {
    note('bolt');
    route('click', function () {
      const t = now();
      tone(t, 0.04, 'square', 1150, 520, 0.13, 0.003);
      noise(t, 0.05, 'highpass', 3200, 1500, 0.8, 0.15, 0.004);
      tone(t + 0.085, 0.045, 'square', 840, 420, 0.14, 0.003);
      noise(t + 0.085, 0.05, 'bandpass', 2400, 900, 1.0, 0.13, 0.004);
    });
  }
  function allyShot() {
    note('allyShot');
    route('allyShot', function () {
      const t = now();
      // 아군 소총이 짧은 시간에 몰리지 않도록 45ms 스로틀
      const ms = nowMs();
      if (ms - allyShotAt < 45) return;
      allyShotAt = ms;
      noise(t, 0.06, 'bandpass', 1900, 620, 1.0, 0.16, 0.003);
      tone(t, 0.07, 'triangle', 150, 60, 0.14, 0.003);
    });
  }
  function overheat() {
    note('overheat');
    if (!ok()) return;
    const t = now();
    noise(t, 0.85, 'highpass', 3800, 1500, 0.6, 0.30, 0.04);
    noise(t, 0.5, 'bandpass', 600, 250, 1.0, 0.14, 0.05);
  }
  function reload() {
    note('reload');
    route('click', function () {
      const t = now();
      tone(t, 0.05, 'square', 900, 500, 0.11, 0.004);
      tone(t + 0.16, 0.07, 'square', 700, 380, 0.13, 0.004);
      noise(t + 0.16, 0.08, 'highpass', 2400, 1200, 0.7, 0.13, 0.005);
      noise(t + 0.55, 0.12, 'bandpass', 1500, 700, 1.0, 0.15, 0.005);
      tone(t + 0.72, 0.06, 'square', 520, 300, 0.13, 0.004);
    });
  }
  function click() {
    note('click');
    route('click', function () {
      const t = now();
      tone(t, 0.045, 'square', 760, 520, 0.09, 0.003);
    });
  }
  // 확인음: 항상 AudioContext + HTML <audio> 두 채널 동시 재생
  function confirmTone() {
    note('confirm');
    route('confirm', function () {
      const t = now();
      tone(t, 0.09, 'sine', 660, 660, 0.22, 0.004);
      tone(t + 0.085, 0.16, 'sine', 990, 990, 0.24, 0.004);
      tone(t + 0.085, 0.16, 'triangle', 1980, 1980, 0.08, 0.004);
    }, true);
  }
  // 소리 확인용 공개 API: 두 채널 동시 테스트
  function testSound() {
    confirmTone();
    return { ctx: ctxOn(), html: htmlPlay('confirm') || html.ready, muted: muted };
  }
  function whistle() {
    note('whistle');
    if (!ok()) return;
    const t = now();
    tone(t, 0.72, 'sine', 1500, 300, 0.055, 0.12);
  }
  function explode(kind, near) {
    note('explode');
    route('explode', function () {
      const t = now();
      const v = Math.max(0.14, Math.min(1, near == null ? 0.7 : near));
      const big = kind === 'naval' ? 1.9 : kind === 'bomb' ? 1.35 : kind === 'arty' ? 1.0 : kind === 'tank' ? 0.85 : 0.7;
      noise(t, 1.25 * big, 'lowpass', 1600, 70, 0.8, 0.9 * v, 0.012);
      noise(t, 0.16, 'highpass', 2600, 700, 0.7, 0.46 * v, 0.004);
      tone(t, 0.55 * big, 'sine', 92, 26, 1.0 * v, 0.01);
      tone(t, 0.2, 'triangle', 240, 50, 0.4 * v, 0.006);
    });
  }
  function tankCannon() {
    note('tankCannon');
    route('tankCannon', function () {
      const t = now();
      noise(t, 0.7, 'lowpass', 2000, 120, 0.9, 0.68, 0.008);
      tone(t, 0.45, 'sine', 120, 34, 0.78, 0.008);
    });
  }
  // v4: 함포 사격 — 하강 휘파람(포탄 낙하음) + 16인치급 묵직한 저음 폭발
  function navalWhistle() {
    note('navalWhistle');
    if (!ok()) return;
    const t = now();
    tone(t, 1.15, 'sine', 2100, 190, 0.075, 0.22);
    tone(t, 1.15, 'triangle', 1050, 95, 0.05, 0.25);
    noise(t, 1.1, 'bandpass', 2600, 400, 3.0, 0.05, 0.3);
  }
  function navalBoom() {
    note('navalBoom');
    route('navalBoom', function () {
      const t = now();
      noise(t, 2.4, 'lowpass', 1100, 32, 0.9, 1.0, 0.008);
      noise(t, 0.25, 'highpass', 2200, 500, 0.7, 0.5, 0.004);
      tone(t, 1.9, 'sine', 62, 16, 1.25, 0.012);
      tone(t, 1.3, 'triangle', 128, 30, 0.8, 0.01);
      tone(t + 0.18, 1.7, 'sine', 36, 15, 0.95, 0.25);
      noise(t + 0.25, 2.0, 'lowpass', 300, 45, 0.7, 0.55, 0.3);
    });
  }
  function planePass(dur, vol) {
    note('planePass');
    if (!ok()) return;
    try {
      const t = now(), d = dur || 3.2, v = vol == null ? 0.5 : vol;
      const src = ctx.createBufferSource(); src.buffer = noiseBuf; src.loop = true;
      const flt = ctx.createBiquadFilter(); flt.type = 'lowpass'; flt.frequency.value = 320; flt.Q.value = 1.2;
      const g = ctx.createGain();
      g.gain.setValueAtTime(0.0001, t);
      g.gain.exponentialRampToValueAtTime(v, t + d * 0.45);
      g.gain.exponentialRampToValueAtTime(0.0001, t + d);
      src.connect(flt); flt.connect(g); g.connect(master);
      src.start(t); src.stop(t + d + 0.1);
      for (let i = 0; i < 2; i++) {
        const o = ctx.createOscillator(); o.type = 'sawtooth';
        const f = i ? 63 : 94;
        o.frequency.setValueAtTime(f, t);
        o.frequency.linearRampToValueAtTime(f * 1.06, t + d * 0.5);
        o.frequency.linearRampToValueAtTime(f * 0.94, t + d);
        const of = ctx.createBiquadFilter(); of.type = 'lowpass'; of.frequency.value = 260;
        const og = ctx.createGain();
        og.gain.setValueAtTime(0.0001, t);
        og.gain.exponentialRampToValueAtTime(0.16 * v, t + d * 0.45);
        og.gain.exponentialRampToValueAtTime(0.0001, t + d);
        o.connect(of); of.connect(og); og.connect(master);
        o.start(t); o.stop(t + d + 0.1);
      }
    } catch (e) { console.warn('[audio] planePass 오류:', e); }
  }
  function nukeBoom() {
    note('nukeBoom');
    route('nukeBoom', function () {
      const t = now();
      noise(t, 0.3, 'highpass', 5200, 1800, 0.7, 0.95, 0.004);
      noise(t, 0.5, 'bandpass', 2400, 500, 0.7, 0.6, 0.006);
      tone(t, 6.0, 'sine', 46, 17, 1.2, 0.03);
      tone(t, 4.2, 'triangle', 86, 24, 0.7, 0.02);
      tone(t + 0.25, 5.0, 'sine', 33, 15, 0.9, 0.5);
      noise(t, 7.5, 'lowpass', 140, 45, 0.9, 1.0, 0.08);
      noise(t + 0.5, 4.5, 'lowpass', 420, 60, 0.6, 0.55, 0.5);
      noise(t + 0.7, 3.2, 'bandpass', 480, 90, 0.5, 0.5, 0.9);
    });
  }
  function waveHorn() {
    note('waveHorn');
    if (!ok()) return;
    const t = now();
    tone(t, 0.9, 'sawtooth', 98, 104, 0.10, 0.08);
    tone(t, 0.9, 'sawtooth', 147, 150, 0.075, 0.08);
    noise(t, 0.9, 'lowpass', 400, 140, 0.6, 0.17, 0.1);
  }
  function alarm() {
    note('alarm');
    if (!ok()) return;
    const t = now();
    for (let i = 0; i < 4; i++) {
      tone(t + i * 0.34, 0.3, 'sawtooth', i % 2 ? 520 : 660, i % 2 ? 520 : 660, 0.16, 0.01);
      tone(t + i * 0.34, 0.3, 'square', i % 2 ? 260 : 330, i % 2 ? 260 : 330, 0.07, 0.01);
    }
  }
  function hurt() {
    note('hurt');
    if (!ok()) return;
    const t = now();
    noise(t, 0.18, 'lowpass', 700, 180, 0.7, 0.34, 0.004);
    tone(t, 0.2, 'triangle', 120, 55, 0.3, 0.004);
  }
  function victory() {
    note('victory');
    if (!ok()) return;
    const t = now();
    [262, 330, 392, 523, 659].forEach((f, i) => {
      tone(t + i * 0.13, 1.8 - i * 0.12, 'triangle', f, f, 0.15, 0.02);
      tone(t + i * 0.13, 1.8 - i * 0.12, 'sine', f * 0.5, f * 0.5, 0.12, 0.02);
    });
  }
  function defeat() {
    note('defeat');
    if (!ok()) return;
    const t = now();
    tone(t, 0.8, 'sawtooth', 164, 110, 0.18, 0.03);
    tone(t + 0.45, 0.8, 'sawtooth', 146, 92, 0.18, 0.03);
    tone(t + 0.95, 1.8, 'sawtooth', 110, 52, 0.2, 0.03);
    tone(t + 0.95, 1.8, 'sine', 55, 30, 0.32, 0.03);
    noise(t, 1.6, 'lowpass', 300, 60, 0.6, 0.28, 0.2);
  }
  function killTick() {
    note('killTick');
    if (!ok()) return;
    const t = now();
    tone(t, 0.05, 'triangle', 520, 300, 0.09, 0.003);
  }

  // ── ambient loop (wind + far rumble) ──
  function startAmbient() {
    if (!ctx || ambientOn) return;
    ambientOn = true;
    try {
      const t = now();
      const src = ctx.createBufferSource(); src.buffer = noiseBuf; src.loop = true;
      const flt = ctx.createBiquadFilter(); flt.type = 'lowpass'; flt.frequency.value = 240; flt.Q.value = 0.4;
      const g = ctx.createGain(); g.gain.value = 0.085;
      const lfo = ctx.createOscillator(); lfo.frequency.value = 0.11;
      const lg = ctx.createGain(); lg.gain.value = 0.035;
      lfo.connect(lg); lg.connect(g.gain);
      src.connect(flt); flt.connect(g); g.connect(master);
      src.start(t); lfo.start(t);
      ambNodes = [src, lfo, g];
      const src2 = ctx.createBufferSource(); src2.buffer = noiseBuf; src2.loop = true;
      const flt2 = ctx.createBiquadFilter(); flt2.type = 'lowpass'; flt2.frequency.value = 70;
      const g2 = ctx.createGain(); g2.gain.value = 0.16;
      src2.connect(flt2); flt2.connect(g2); g2.connect(master);
      src2.start(t);
      ambNodes.push(src2, g2);
    } catch (e) { console.warn('[audio] ambient 오류:', e); }
  }
  function distantBoom() {
    note('distantBoom');
    if (!ok()) return;
    const t = now();
    noise(t, 1.4, 'lowpass', 180, 40, 0.7, 0.18, 0.09);
    tone(t, 0.6, 'sine', 60, 24, 0.18, 0.03);
  }
  function distantBurst() {
    note('distantBurst');
    if (!ok()) return;
    const t = now();
    for (let i = 0; i < 5; i++) noise(t + i * 0.1, 0.06, 'bandpass', 1400, 500, 0.9, 0.05, 0.003);
  }

  // 백그라운드 탭에서 HTML 엔진(작은 WAV 풀)을 미리 생성해 첫 제스처 지연을 없앤다
  function warmHtml() { try { initHtml(); } catch (e) {} }
  if (global.setTimeout) { try { global.setTimeout(warmHtml, 60); } catch (e) {} }

  function getState() {
    const cs = (global.navigator && global.navigator.audioSession) ? (function () { try { return global.navigator.audioSession.type; } catch (e) { return null; } })() : null;
    return {
      supported: !!(global.AudioContext || global.webkitAudioContext),
      enabled: !!ctx,
      state: ctx ? ctx.state : 'none',
      unlocked: !!(ctx && unlocked && ctx.state === 'running'),
      running: !!(ctx && ctx.state === 'running'),
      muted: muted,
      master: MASTER_VOL,
      compressor: !!comp,
      events: events,
      lastSound: lastSound,
      lastEventAt: lastEventAt,
      sampleRate: ctx ? ctx.sampleRate : 0,
      session: cs,
      // v3 이중 엔진 진단
      htmlAudioReady: !!html.ready,
      htmlAudioPlays: html.plays,
      htmlAudioTries: html.tries,
      htmlAudioPings: html.pings,
      htmlAudioLast: html.lastKind,
      htmlChannelPrimary: IS_WEBVIEW || forceHtml,
      iosWebView: IS_WEBVIEW,
      forceHtml: forceHtml,
      htmlPools: Object.keys(html.pools).length,
      fireCounts: { shot: fireCounts.shot, mg42Fire: fireCounts.mg42Fire, m2Fire: fireCounts.m2Fire },
      lastError: lastError || html.lastError || ''
    };
  }

  global.WAudio = {
    init, unlock, resume, setMuted, isMuted, getState, started: () => !!ctx,
    shot, allyShot, overheat, reload, click, confirmTone, testSound, htmlPing, whisper: htmlPing, whistle, explode, tankCannon, planePass, nukeBoom,
    mg42Fire, m2Fire, bolt,
    navalBoom, navalWhistle,
    waveHorn, alarm, hurt, victory, defeat, killTick, startAmbient, distantBoom, distantBurst,
    _forceHtml: function (on) { forceHtml = !!on; return forceHtml; }
  };
})(window);
