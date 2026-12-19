/* 플레이타임 : 블루 핸드 — 소리 (WebAudio 절차적 + BGM) */
(function () {
  const PT = (window.PT = window.PT || {});
  const U = PT.U;
  const A = (PT.Audio = {});

  let ctx = null, master = null, ambGain = null, sfxGain = null, noiseBuf = null;
  let started = false, muted = false, volume = 0.9;
  // BGM: 탐색용(음산한 오르골·장난감 멜로디 앰비언스) / 추격용(심장박동·날카로운 스트링) — <audio> 요소로 재생 (iPhone WebView 포함)
  let bgmExplore = null, bgmChase = null, bgmPoppy = null, bgmMode = 'explore';
  const bgmVol = { explore: 0, chase: 0, poppy: 0 };
  const BGM_TARGET = { explore: 0.52, chase: 0.72, poppy: 0.62 };
  const BGM_EL = { explore: null, chase: null, poppy: null };
  let bgmTimer = null;
  A.available = false;
  A.usingAudio = false;
  A.bgmMode = 'explore';

  function makeNoise() {
    if (!ctx) return null;
    if (noiseBuf) return noiseBuf;
    const len = ctx.sampleRate * 2;
    const b = ctx.createBuffer(1, len, ctx.sampleRate);
    const d = b.getChannelData(0);
    for (let i = 0; i < len; i++) d[i] = Math.random() * 2 - 1;
    noiseBuf = b;
    return b;
  }

  /* ============ 효과음 파일 (mp3) — WebAudio가 막히는 iPhone WebView에서도 <audio>로 들리게 ============ */
  // 3채널 풀: 각 채널의 src만 바꿔 재생 (iOS는 첫 제스처에서 한 번 재생된 Audio 엘리먼트의 이후 재생을 허용)
  const sfxPool = [];
  let sfxInited = false, sfxPrimed = false, sfxIdx = 0, filmEl = null;

  /* ============ 발소리 (v11) — 실제 타일 바닥 걷기/달리기 ============
     · WebAudio 가능(데스크톱): mp3를 AudioBuffer로 미리 디코딩해 지연 없이 재생 (피치·좌우 패닝)
     · iPhone WebView: <audio> 요소 8개(run 4 · walk 4)를 미리 불러 두고 src 교체 없이 재사용
     · 둘 다 막히면 절차적 합성(노이즈 타격 + 저역 쿵 + 짧은 잔향) 폴백 */
  const STEP_N = 4;
  const stepEls = { run: [], walk: [] };
  const stepBufs = { run: [], walk: [] };
  let stepLr = 0, stepLastAt = -1e9, stepDecodeStarted = false, stepElsInited = false;
  A.stepStats = { count: 0, ignored: 0, run: 0, walk: 0, buf: 0, el: 0, synth: 0, lastKind: '', lastAt: 0, rate: 1 };
  A.stepLog = [];
  function stepUrl(kind, i) { return 'assets/sfx/' + (kind === 'run' ? 'run_step' : 'walk_step') + (i + 1) + '.mp3'; }
  function initStepEls() {
    if (stepElsInited) return;
    stepElsInited = true;
    ['run', 'walk'].forEach(function (kind) {
      for (let i = 0; i < STEP_N; i++) {
        try {
          const a = new Audio();
          a.preload = 'auto';
          a.setAttribute('playsinline', '');
          a.src = stepUrl(kind, i);
          stepEls[kind].push(a);
        } catch (e) {}
      }
    });
  }
  function decodeStepBufs() {
    if (stepDecodeStarted || !ctx || !ctx.decodeAudioData || typeof fetch !== 'function') return;
    stepDecodeStarted = true;
    ['run', 'walk'].forEach(function (kind) {
      for (let i = 0; i < STEP_N; i++) {
        try {
          fetch(stepUrl(kind, i)).then(function (r) { return r.arrayBuffer(); }).then(function (ab) {
            return new Promise(function (res, rej) { ctx.decodeAudioData(ab, res, rej); });
          }).then(function (buf) { stepBufs[kind][i] = buf; }).catch(function () {});
        } catch (e) {}
      }
    });
  }
  function primeStepEls() {
    initStepEls();
    ['run', 'walk'].forEach(function (kind) {
      stepEls[kind].forEach(function (a) {
        try {
          a.muted = true;
          const p = a.play();
          const done = function () { try { a.pause(); a.currentTime = 0; } catch (e) {} a.muted = false; };
          if (p && p.then) p.then(function () { setTimeout(done, 30); }).catch(function () { a.muted = false; });
          else setTimeout(done, 30);
        } catch (e) { try { a.muted = false; } catch (e2) {} }
      });
    });
  }
  function initSfxFiles() {
    if (sfxInited) return;
    sfxInited = true;
    for (let i = 0; i < 3; i++) {
      try {
        const a = new Audio();
        a.preload = 'auto';
        a.setAttribute('playsinline', '');
        sfxPool.push(a);
      } catch (e) {}
    }
    try {
      filmEl = new Audio();
      filmEl.preload = 'auto';
      filmEl.setAttribute('playsinline', '');
      filmEl.src = 'assets/sfx/film_1940s.mp3';
    } catch (e) { filmEl = null; }
    initStepEls();
  }
  function primeSfxFiles() {
    if (sfxPrimed) return;
    sfxPrimed = true;
    try {
      if (!sfxPool.length) return;
      const a = sfxPool[0];
      a.src = 'assets/sfx/static.mp3';
      a.muted = true;
      const p = a.play();
      if (p && p.then) p.then(function () { try { a.pause(); a.currentTime = 0; } catch (e) {} a.muted = false; }).catch(function () { a.muted = false; });
      else { try { a.pause(); a.currentTime = 0; } catch (e) {} a.muted = false; }
      if (filmEl) { filmEl.muted = true; const p2 = filmEl.play(); if (p2 && p2.then) p2.then(function () { try { filmEl.pause(); filmEl.currentTime = 0; } catch (e) {} filmEl.muted = false; }).catch(function () { filmEl.muted = false; }); else { try { filmEl.pause(); filmEl.currentTime = 0; } catch (e) {} filmEl.muted = false; } }
      // 발소리 전용 <audio> 8개(run 4 · walk 4)도 첫 제스처 안에서 미리 재생해 잠금을 풀어 둔다 (iPhone WebView)
      primeStepEls();
    } catch (e) {}
  }
  A.sfxFile = function (name, vol) {
    if (muted) return false;
    if (!sfxInited) initSfxFiles();
    try {
      let el;
      if (name === 'film_1940s') {
        el = filmEl;
        if (!el) return false;
      } else {
        if (!sfxPool.length) return false;
        sfxIdx = (sfxIdx + 1) % sfxPool.length;
        el = sfxPool[sfxIdx];
        try { el.pause(); } catch (e) {}
        el.src = 'assets/sfx/' + name + '.mp3';
      }
      el.volume = Math.max(0, Math.min(1, (vol == null ? 0.8 : vol) * volume));
      try { el.currentTime = 0; } catch (e) {}
      const p = el.play();
      if (p && p.catch) p.catch(function () {});
      A.usingAudio = true;
      return true;
    } catch (e) { return false; }
  };
  A.stopFilm = function () {
    if (!filmEl) return;
    try { filmEl.pause(); filmEl.currentTime = 0; } catch (e) {}
  };

  A.init = function () {
    if (started) return;
    started = true;
    try {
      const AC = window.AudioContext || window.webkitAudioContext;
      if (AC) {
        ctx = new AC();
        master = ctx.createGain(); master.gain.value = volume; master.connect(ctx.destination);
        sfxGain = ctx.createGain(); sfxGain.gain.value = 0.9; sfxGain.connect(master);
        ambGain = ctx.createGain(); ambGain.gain.value = 0.0; ambGain.connect(master);
        A.available = true;
        A.usingAudio = true;
        startAmbience();
        decodeStepBufs();
      }
    } catch (e) { A.available = false; }
    // BGM — <audio> 태그 (index.html에 있으면 그것을 사용, 없으면 생성)
    try {
      initSfxFiles();
      bgmExplore = getBgmEl('bgm-explore', 'assets/audio/bgm_explore.mp3');
      bgmChase = getBgmEl('bgm-chase', 'assets/audio/bgm_chase.mp3');
      bgmPoppy = getBgmEl('bgm-poppy', 'assets/audio/bgm_poppy.mp3');
      BGM_EL.explore = bgmExplore; BGM_EL.chase = bgmChase; BGM_EL.poppy = bgmPoppy;
      A.usingAudio = true;
      if (!bgmTimer) bgmTimer = setInterval(bgmFadeTick, 120);
    } catch (e) { bgmExplore = null; bgmChase = null; bgmPoppy = null; }
  };

  function bgmFadeTick() {
    ['explore', 'chase', 'poppy'].forEach(function (m) {
      const el = BGM_EL[m] || (m === 'chase' ? bgmChase : m === 'poppy' ? bgmPoppy : bgmExplore);
      if (!el) return;
      const target = (m === bgmMode && !muted) ? BGM_TARGET[m] * volume : 0;
      let v = bgmVol[m];
      if (v < target) v = Math.min(target, v + 0.035);
      else if (v > target) v = Math.max(target, v - 0.03);
      bgmVol[m] = v;
      try { el.volume = Math.max(0, Math.min(1, v)); } catch (e) {}
      if (target > 0 && el.paused) {
        const p = el.play();
        if (p && p.catch) p.catch(function () {});
      } else if (target === 0 && v <= 0.001) {
        if (!el.paused) { try { el.pause(); } catch (e) {} }
      }
    });
  }

  // BGM 모드 전환: 'explore' | 'chase' | 'poppy' | 'off'
  A.setBgm = function (mode, restart) {
    if (['explore', 'chase', 'poppy', 'off'].indexOf(mode) < 0) return;
    bgmMode = mode;
    A.bgmMode = mode;
    const el = mode === 'chase' ? bgmChase : mode === 'poppy' ? bgmPoppy : bgmExplore;
    if (mode !== 'off' && el) {
      if (restart !== false) { try { el.currentTime = 0; } catch (e) {} }
      try { el.volume = Math.max(bgmVol[mode] || 0, 0.001); } catch (e) {}
      const p = el.play(); if (p && p.catch) p.catch(function () {});
    }
  };

  A.resume = function () {
    if (ctx && ctx.state === 'suspended') ctx.resume();
    // 첫 사용자 제스처 안에서 현재 모드 BGM을 반드시 재생 시도 (iOS Safari/WebView)
    const el = bgmMode === 'chase' ? bgmChase : bgmMode === 'poppy' ? bgmPoppy : bgmExplore;
    if (el) {
      if (bgmMode !== 'off') {
        const p = el.play();
        if (p && p.catch) p.catch(function () {});
      }
    }
  };
  // 첫 터치/클릭/키 입력에서 오디오 잠금 해제 (iOS는 사용자 제스처 안에서만 재생 허용)
  if (typeof window !== 'undefined') {
    const unlock = function () { try { initSfxFiles(); primeSfxFiles(); A.resume(); } catch (e) {} };
    window.addEventListener('pointerdown', unlock, { once: true, passive: true });
    window.addEventListener('touchend', unlock, { once: true, passive: true });
    window.addEventListener('keydown', unlock, { once: true });
  }

  A.setMuted = function (m) {
    muted = !!m;
    if (master) master.gain.value = muted ? 0 : volume;
  };
  A.isMuted = () => muted;
  A.setVolume = function (v) {
    volume = U.clamp(v, 0, 1);
    if (master) master.gain.value = muted ? 0 : volume;
  };

  /* ============ 기본 합성 ============ */
  function env(gain, t0, a, d, peak) {
    gain.gain.setValueAtTime(0.0001, t0);
    gain.gain.exponentialRampToValueAtTime(Math.max(0.0002, peak), t0 + a);
    gain.gain.exponentialRampToValueAtTime(0.0001, t0 + a + d);
  }
  function tone(freq, dur, type, peak, slideTo, delay) {
    if (!ctx || muted) return;
    const t = ctx.currentTime + (delay || 0);
    const o = ctx.createOscillator(), g = ctx.createGain();
    o.type = type || 'sine';
    o.frequency.setValueAtTime(freq, t);
    if (slideTo) o.frequency.exponentialRampToValueAtTime(Math.max(20, slideTo), t + dur);
    env(g, t, Math.min(0.02, dur * 0.2), dur, peak == null ? 0.2 : peak);
    o.connect(g); g.connect(sfxGain);
    o.start(t); o.stop(t + dur + 0.05);
  }
  function noise(dur, filterType, freq, q, peak, sweepTo, delay) {
    if (!ctx || muted) return;
    const buf = makeNoise(); if (!buf) return;
    const t = ctx.currentTime + (delay || 0);
    const src = ctx.createBufferSource(); src.buffer = buf;
    src.loop = true;
    const f = ctx.createBiquadFilter(); f.type = filterType || 'bandpass';
    f.frequency.setValueAtTime(freq || 900, t);
    if (sweepTo) f.frequency.exponentialRampToValueAtTime(Math.max(40, sweepTo), t + dur);
    f.Q.value = q || 1.2;
    const g = ctx.createGain();
    env(g, t, Math.min(0.03, dur * 0.15), dur, peak == null ? 0.14 : peak);
    src.connect(f); f.connect(g); g.connect(sfxGain);
    src.start(t); src.stop(t + dur + 0.05);
  }

  function startAmbience() {
    if (!ctx) return;
    // 공장 저음 드론
    const o1 = ctx.createOscillator(), o2 = ctx.createOscillator();
    o1.type = 'sawtooth'; o1.frequency.value = 42;
    o2.type = 'sine'; o2.frequency.value = 63.5;
    const f = ctx.createBiquadFilter(); f.type = 'lowpass'; f.frequency.value = 160; f.Q.value = 2;
    const g = ctx.createGain(); g.gain.value = 0.10;
    o1.connect(f); o2.connect(f); f.connect(g); g.connect(ambGain);
    o1.start(); o2.start();
    // 바람
    const buf = makeNoise();
    if (buf) {
      const n = ctx.createBufferSource(); n.buffer = buf; n.loop = true;
      const nf = ctx.createBiquadFilter(); nf.type = 'bandpass'; nf.frequency.value = 420; nf.Q.value = 0.6;
      const ng = ctx.createGain(); ng.gain.value = 0.03;
      n.connect(nf); nf.connect(ng); ng.connect(ambGain); n.start();
    }
    ambGain.gain.setTargetAtTime(0.55, ctx.currentTime, 2);
  }

  /* ============ 사운드 목록 ============ */
  // v11 발소리 — 걷기/달리기 각각 4종을 왼발·오른발 교대로. 쿨다운으로 중복 재생을 막는다.
  A.footstep = function (surface, running) {
    const kind = running ? 'run' : 'walk';
    const now = (typeof performance !== 'undefined' && performance.now) ? performance.now() : Date.now();
    const cool = kind === 'run' ? 170 : 230;   // 이 간격보다 짧게 다시 울리면 무시 (중복 재생 방지)
    if (now - stepLastAt < cool) { A.stepStats.ignored++; return false; }
    stepLastAt = now;
    stepLr ^= 1;
    const footL = stepLr === 0;                // 왼발↔오른발 교대
    const i = (footL ? 0 : 1) + (Math.random() < 0.5 ? 0 : 2);
    // 왼발은 살짝 낮게, 오른발은 살짝 높게 — 자연스러운 좌우 비대칭
    let rate = (footL ? 0.975 : 1.028) * (0.994 + Math.random() * 0.012);
    let vol = kind === 'run' ? 0.82 : 0.58;
    if (surface === 'carpet') { rate *= 0.93; vol *= 0.60; }
    else if (surface === 'metal' || surface === 'grate') { rate *= 1.045; vol *= 0.90; }
    A.stepStats.count++; A.stepStats[kind]++; A.stepStats.lastKind = kind; A.stepStats.lastAt = now; A.stepStats.rate = Math.round(rate * 1000) / 1000;
    A.stepLog.push({ t: Math.round(now), kind: kind, i: i, foot: footL ? 'L' : 'R', rate: Math.round(rate * 100) / 100, surf: surface || 'stone' });
    if (A.stepLog.length > 80) A.stepLog.shift();
    if (muted) return false;
    // 1) WebAudio AudioBuffer (데스크톱) — 미리 디코딩한 mp3를 지연 없이, 피치·좌우 패닝까지
    if (ctx && ctx.state === 'running' && stepBufs[kind][i]) {
      try {
        const src = ctx.createBufferSource(); src.buffer = stepBufs[kind][i];
        src.playbackRate.value = rate;
        const g = ctx.createGain(); g.gain.value = vol;
        src.connect(g);
        if (ctx.createStereoPanner) { const pn = ctx.createStereoPanner(); pn.pan.value = footL ? -0.16 : 0.16; g.connect(pn); pn.connect(sfxGain); }
        else g.connect(sfxGain);
        src.start();
        A.usingAudio = true;
        A.stepStats.buf = (A.stepStats.buf || 0) + 1;
        return true;
      } catch (e) {}
    }
    // 2) <audio> 폴백 (iPhone WebView) — 미리 불러 둔 전용 엘리먼트 재사용
    initStepEls();
    const el = stepEls[kind][i];
    if (el) {
      try {
        try { el.pause(); el.currentTime = 0; } catch (e) {}
        try { el.playbackRate = rate; } catch (e) {}
        el.volume = Math.max(0, Math.min(1, vol * volume));
        const p = el.play();
        if (p && p.catch) p.catch(function () {});
        A.usingAudio = true;
        A.stepStats.el = (A.stepStats.el || 0) + 1;
        return true;
      } catch (e) {}
    }
    // 3) 절차적 합성 폴백
    stepSynth(surface, kind === 'run', rate, vol);
    A.stepStats.synth = (A.stepStats.synth || 0) + 1;
    return false;
  };
  A.runStep = function (surface) { return A.footstep(surface, true); };
  function stepSynth(surface, running, rate, vol) {
    if (!ctx || muted) return;
    const p = rate || 1, k = (running ? 1.0 : 0.6) * (vol || 0.7);
    // 광대역 타격 → 저역 쿵 → 중역 공명 → 짧은 잔향
    noise(0.014, 'highpass', 1900 * p, 0.8, 0.16 * k, 900);
    tone(98 * p, 0.085, 'sine', 0.14 * k, 58 * p);
    noise(0.05, 'bandpass', 560 * p, 1.2, 0.10 * k, 320 * p, 0.001);
    noise(0.07, 'bandpass', 1500, 1.4, 0.045 * k, 900, 0.006);
    if (running) { noise(0.032, 'bandpass', 2400 * p, 1.0, 0.07 * k, 1500, 0.027); tone(124 * p, 0.05, 'sine', 0.05 * k, 80, 0.028); }
    noise(0.18, 'bandpass', 1100, 0.9, 0.022 * k, 620, 0.012);
  }
  // 그랩팩 모터 '위잉~' 합성 폴백 (파일을 못 쓸 때)
  function winch(out) {
    if (!ctx || muted) return;
    const t0 = ctx.currentTime, dur = out ? 0.42 : 0.38;
    const o = ctx.createOscillator(), o2 = ctx.createOscillator(), g = ctx.createGain(), f = ctx.createBiquadFilter();
    o.type = 'sawtooth'; o2.type = 'sine';
    o.frequency.setValueAtTime(out ? 210 : 640, t0);
    o.frequency.exponentialRampToValueAtTime(out ? 620 : 230, t0 + dur);
    o2.frequency.setValueAtTime(out ? 420 : 1280, t0);
    o2.frequency.exponentialRampToValueAtTime(out ? 1240 : 460, t0 + dur);
    f.type = 'bandpass'; f.frequency.value = out ? 900 : 700; f.Q.value = 1.1;
    const lfo = ctx.createOscillator(), lg = ctx.createGain();
    lfo.frequency.value = 50; lg.gain.value = 0.22;
    lfo.connect(lg); lg.connect(g.gain);
    g.gain.setValueAtTime(0.0001, t0);
    g.gain.exponentialRampToValueAtTime(0.16, t0 + 0.03);
    g.gain.setValueAtTime(0.16, t0 + dur - 0.1);
    g.gain.exponentialRampToValueAtTime(0.0001, t0 + dur);
    o.connect(f); o2.connect(f); f.connect(g); g.connect(sfxGain);
    o.start(t0); o2.start(t0); lfo.start(t0);
    o.stop(t0 + dur + 0.05); o2.stop(t0 + dur + 0.05); lfo.stop(t0 + dur + 0.05);
    noise(dur, 'bandpass', out ? 2600 : 1400, 1.2, 0.05, out ? 5200 : 700);
  }
  const cableOutSynth = function () { noise(0.16, 'highpass', 1400, 1, 0.10, 3200); tone(520, 0.12, 'triangle', 0.06, 900); };
  A.cableOut = function () { if (!A.sfxFile('grab_winch_out', 0.66)) winch(true); if (!A.sfxFile('grab_shoot', 0.55)) cableOutSynth(); };
  A.cableHit = function () { tone(880, 0.13, 'square', 0.10, 320); noise(0.1, 'bandpass', 2200, 3, 0.09); tone(120, 0.18, 'sine', 0.12, 60); };
  A.cableRetract = function () { if (!A.sfxFile('grab_winch_in', 0.6)) winch(false); };
  A.zap = function () { noise(0.22, 'highpass', 2600, 1, 0.14, 5000); tone(120, 0.2, 'sawtooth', 0.10, 48); };
  A.powerOn = function () { tone(60, 0.5, 'sine', 0.16, 240); tone(120, 0.4, 'triangle', 0.1, 480, 0.02); noise(0.6, 'lowpass', 800, 1, 0.06, 200, 0.05); };
  A.powerDown = function () { tone(200, 0.9, 'sawtooth', 0.14, 40); noise(0.8, 'lowpass', 1200, 1, 0.10, 120); };
  A.key = function () { [880, 1320, 1760].forEach((f, i) => tone(f, 0.22, 'triangle', 0.06, f * 1.01, i * 0.07)); };
  A.switchClick = function () { tone(1200, 0.05, 'square', 0.06); noise(0.04, 'highpass', 3000, 2, 0.05); };
  A.keypadOk = function () { tone(660, 0.1, 'sine', 0.1); tone(990, 0.16, 'sine', 0.09, null, 0.1); };
  A.keypadBad = function () { tone(160, 0.22, 'square', 0.1, 90); };
  // 파란 손 스캔 중 짧은 '삑' — 오디오 파일 풀(웹·미니앱 공통) 우선, 실패 시 합성
  A.scanTick = function () { if (A.sfxFile('keypad_beep', 0.32)) return; tone(880, 0.05, 'square', 0.05); };
  A.doorSlide = function () { noise(0.9, 'lowpass', 500, 1.2, 0.12, 160); tone(70, 0.7, 'sawtooth', 0.06, 45); };
  A.shutter = function () { noise(1.1, 'bandpass', 700, 1, 0.14, 260); tone(54, 0.9, 'square', 0.08, 40); };
  A.ventCrawl = function () { noise(0.3, 'lowpass', 700, 1.4, 0.05, 300); };
  A.staticBurst = function () { noise(0.9, 'highpass', 1800, 0.6, 0.10, 6000); tone(60, 0.6, 'sawtooth', 0.04); };
  A.tapeOn = function () { noise(0.4, 'bandpass', 1200, 0.8, 0.08); tone(50, 0.5, 'sine', 0.08); };
  A.lever = function () { tone(180, 0.12, 'square', 0.10, 90); noise(0.18, 'bandpass', 900, 2, 0.10); };
  A.machine = function (len) { noise(len || 2.2, 'bandpass', 480, 1.4, 0.09, 300); tone(80, len || 2.2, 'sawtooth', 0.07, 62); };
  A.toyBeep = function () { [1046, 1318, 1568].forEach((f, i) => tone(f, 0.14, 'square', 0.07, null, i * 0.11)); };
  A.scanner = function () { tone(300, 0.5, 'sine', 0.08, 1200); noise(0.5, 'highpass', 2000, 1, 0.05); };
  A.crateFall = function () { noise(1.6, 'lowpass', 900, 1, 0.20, 80); tone(48, 1.4, 'sine', 0.16, 30); };
  A.crash = function () { noise(1.2, 'lowpass', 1400, 0.8, 0.22, 90); tone(60, 1.0, 'sawtooth', 0.14, 30); };
  A.roar = function () {
    if (!ctx || muted) return;
    const t = ctx.currentTime;
    const o = ctx.createOscillator(), g = ctx.createGain(), f = ctx.createBiquadFilter();
    o.type = 'sawtooth';
    o.frequency.setValueAtTime(120, t);
    o.frequency.exponentialRampToValueAtTime(46, t + 1.4);
    f.type = 'lowpass'; f.frequency.setValueAtTime(900, t); f.frequency.exponentialRampToValueAtTime(220, t + 1.5);
    f.Q.value = 3;
    g.gain.setValueAtTime(0.0001, t);
    g.gain.exponentialRampToValueAtTime(0.30, t + 0.12);
    g.gain.exponentialRampToValueAtTime(0.0001, t + 1.6);
    o.connect(f); f.connect(g); g.connect(sfxGain);
    o.start(t); o.stop(t + 1.7);
    noise(1.4, 'bandpass', 700, 0.8, 0.12, 300);
  };
  A.scream = function (far) {
    const base = far ? 620 : 880;
    if (!ctx || muted) return;
    const t = ctx.currentTime;
    const o = ctx.createOscillator(), g = ctx.createGain();
    o.type = 'sawtooth';
    o.frequency.setValueAtTime(base, t);
    o.frequency.linearRampToValueAtTime(base * 1.5, t + 0.18);
    o.frequency.exponentialRampToValueAtTime(base * 0.7, t + 0.9);
    g.gain.setValueAtTime(0.0001, t);
    g.gain.exponentialRampToValueAtTime(far ? 0.06 : 0.16, t + 0.05);
    g.gain.exponentialRampToValueAtTime(0.0001, t + 1.0);
    o.connect(g); g.connect(sfxGain); o.start(t); o.stop(t + 1.05);
  };
  A.whisper = function () { noise(1.4, 'bandpass', 1500, 3.5, 0.045, 800); };
  A.heartbeat = function (strength) {
    const p = 0.06 + 0.16 * (strength || 0.5);
    tone(56, 0.16, 'sine', p, 40);
    tone(48, 0.20, 'sine', p * 0.8, 34, 0.19);
  };
  A.stinger = function () {
    if (!ctx || muted) return;
    const t = ctx.currentTime;
    [220, 233, 466, 700].forEach((f, i) => {
      const o = ctx.createOscillator(), g = ctx.createGain();
      o.type = i % 2 ? 'sawtooth' : 'square';
      o.frequency.setValueAtTime(f * 1.6, t);
      o.frequency.exponentialRampToValueAtTime(f * 0.5, t + 1.1);
      g.gain.setValueAtTime(0.0001, t);
      g.gain.exponentialRampToValueAtTime(0.10, t + 0.02);
      g.gain.exponentialRampToValueAtTime(0.0001, t + 1.2);
      o.connect(g); g.connect(sfxGain); o.start(t); o.stop(t + 1.25);
    });
    noise(1.1, 'highpass', 1200, 0.7, 0.16, 5000);
  };
  A.spotted = function () { A.stinger(); A.roar(); };
  A.uiClick = function () { tone(760, 0.05, 'triangle', 0.06); };
  A.uiOpen = function () { tone(520, 0.12, 'sine', 0.05, 760); };
  A.objective = function () { tone(880, 0.12, 'sine', 0.06); tone(1240, 0.16, 'sine', 0.05, null, 0.1); };
  A.pickup = function () { tone(660, 0.1, 'triangle', 0.08); tone(990, 0.14, 'triangle', 0.07, null, 0.08); };
  A.thud = function () { noise(0.28, 'lowpass', 320, 1, 0.16, 80); tone(60, 0.25, 'sine', 0.14, 30); };
  A.fall = function () { noise(0.9, 'lowpass', 700, 0.8, 0.14, 90); tone(300, 0.7, 'sine', 0.1, 60); };

  A.startChase = function () {
    if (ctx) ambGain.gain.setTargetAtTime(0.25, ctx.currentTime, 0.6);
    A.setBgm('chase');
  };
  A.endChase = function () {
    if (ctx) ambGain.gain.setTargetAtTime(0.55, ctx.currentTime, 1.5);
    A.setBgm('explore');
  };
  A.ending = function () { [392, 466, 587, 698].forEach((f, i) => tone(f, 1.6, 'sine', 0.06, null, i * 0.18)); A.setBgm('off'); };
  A.jump = function (vault) {
    // kind 0 = 제자리 점프, 1 = 장애물 넘기(볼트)
    noise(vault ? 0.22 : 0.16, 'bandpass', vault ? 900 : 600, 1.1, 0.07, vault ? 1800 : 1200);
    tone(vault ? 150 : 120, 0.18, 'triangle', 0.08, vault ? 240 : 190);
  };
  A.land = function () {
    noise(0.12, 'lowpass', 420, 1.0, 0.12, 160);
    tone(74, 0.1, 'sine', 0.11, 46);
  };

  /* ============ 원작 효과음 매핑 — 파일 우선, 실패 시 WebAudio 합성 폴백 ============ */
  function wrapFile(fnName, fileName, vol) {
    const orig = A[fnName];
    if (!orig) return;
    A[fnName] = function () {
      if (A.sfxFile(fileName, vol)) return;
      return orig.apply(A, arguments);
    };
  }
  // 그랩팩 발사: '위잉~' 모터 + '쉭' (grab_shoot) 둘 다 — 위 A.cableOut 에서 이미 위잉을 재생한다
  wrapFile('cableHit', 'grab_hit', 0.82);
  wrapFile('tapeOn', 'vcr_click', 0.78);
  wrapFile('keypadOk', 'keypad_beep', 0.7);
  wrapFile('doorSlide', 'door_open', 0.8);
  wrapFile('shutter', 'shutter', 0.85);
  wrapFile('zap', 'zap', 0.8);
  wrapFile('powerOn', 'power_on', 0.82);
  wrapFile('powerDown', 'power_down', 0.82);
  wrapFile('stinger', 'stinger', 0.85);
  wrapFile('machine', 'machine', 0.75);
  wrapFile('scanner', 'scale_ding', 0.8);
  wrapFile('crash', 'crate_crash', 0.9);
  wrapFile('roar', 'roar', 0.95);
  wrapFile('staticBurst', 'static', 0.62);
  // 새 효과음
  A.wireWrap = function () {
    if (A.sfxFile('wire_wrap', 0.8)) return;
    A.zap();
  };
  A.tapePick = function () {
    if (A.sfxFile('tape_pick', 0.75)) return;
    A.pickup();
  };
  A.nameplate = function () {
    if (A.sfxFile('nameplate', 0.82)) return;
    [523.25, 659.25, 783.99, 1046.5].forEach(function (f, i) { tone(f, 0.6, 'sine', 0.08, null, i * 0.3); });
  };
  A.caseOpen = function () {
    if (A.sfxFile('case_open', 0.82)) return;
    A.switchClick(); A.tapeOn();
  };
  A.chaseStep = function () {
    if (A.sfxFile('chase_step', 0.62)) return;
    A.heartbeat(0.9);
  };
  A.trainWhistle = function () {
    if (A.sfxFile('train', 0.6)) return;
    [392, 494, 587].forEach(function (f) { tone(f, 0.7, 'triangle', 0.06, null, 0); });
  };
})();
