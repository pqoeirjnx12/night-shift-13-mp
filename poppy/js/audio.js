/* 플레이타임 : 블루 핸드 — 소리 (WebAudio 절차적 + BGM) */
(function () {
  const PT = (window.PT = window.PT || {});
  const U = PT.U;
  const A = (PT.Audio = {});

  let ctx = null, master = null, ambGain = null, sfxGain = null, noiseBuf = null;
  let started = false, muted = false, volume = 0.9;
  let bgm = null;
  A.available = false;
  A.usingAudio = false;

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
      }
    } catch (e) { A.available = false; }
    // BGM (mp3/m4a는 아이폰에서도 재생)
    try {
      bgm = new Audio('assets/audio/bgm.m4a');
      bgm.loop = true;
      bgm.volume = 0;
      bgm.preload = 'auto';
      const p = bgm.play();
      if (p && p.catch) p.catch(function () {});
      A.usingAudio = true;
    } catch (e) { bgm = null; }
  };

  A.resume = function () {
    if (ctx && ctx.state === 'suspended') ctx.resume();
    if (bgm && bgm.paused) { const p = bgm.play(); if (p && p.catch) p.catch(function () {}); }
  };

  A.setMuted = function (m) {
    muted = !!m;
    if (master) master.gain.value = muted ? 0 : volume;
    if (bgm) bgm.volume = muted ? 0 : 0.32 * volume;
  };
  A.isMuted = () => muted;
  A.setVolume = function (v) {
    volume = U.clamp(v, 0, 1);
    if (master) master.gain.value = muted ? 0 : volume;
    if (bgm) bgm.volume = muted ? 0 : 0.32 * volume;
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
  A.footstep = function (surface, running) {
    const p = running ? 0.16 : 0.10;
    if (surface === 'metal' || surface === 'grate') { noise(0.10, 'bandpass', 1800, 2.4, p, 900); tone(120, 0.06, 'triangle', p * 0.7); }
    else if (surface === 'carpet') { noise(0.12, 'lowpass', 520, 1, p * 0.8); }
    else { noise(0.09, 'bandpass', 780, 1.6, p, 420); tone(90, 0.05, 'sine', p * 0.5); }
  };
  A.cableOut = function () { noise(0.16, 'highpass', 1400, 1, 0.10, 3200); tone(520, 0.12, 'triangle', 0.06, 900); };
  A.cableHit = function () { tone(880, 0.13, 'square', 0.10, 320); noise(0.1, 'bandpass', 2200, 3, 0.09); tone(120, 0.18, 'sine', 0.12, 60); };
  A.cableRetract = function () { noise(0.18, 'bandpass', 2400, 1.4, 0.07, 700); };
  A.zap = function () { noise(0.22, 'highpass', 2600, 1, 0.14, 5000); tone(120, 0.2, 'sawtooth', 0.10, 48); };
  A.powerOn = function () { tone(60, 0.5, 'sine', 0.16, 240); tone(120, 0.4, 'triangle', 0.1, 480, 0.02); noise(0.6, 'lowpass', 800, 1, 0.06, 200, 0.05); };
  A.powerDown = function () { tone(200, 0.9, 'sawtooth', 0.14, 40); noise(0.8, 'lowpass', 1200, 1, 0.10, 120); };
  A.key = function () { [880, 1320, 1760].forEach((f, i) => tone(f, 0.22, 'triangle', 0.06, f * 1.01, i * 0.07)); };
  A.switchClick = function () { tone(1200, 0.05, 'square', 0.06); noise(0.04, 'highpass', 3000, 2, 0.05); };
  A.keypadOk = function () { tone(660, 0.1, 'sine', 0.1); tone(990, 0.16, 'sine', 0.09, null, 0.1); };
  A.keypadBad = function () { tone(160, 0.22, 'square', 0.1, 90); };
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

  A.startChase = function () { if (ctx) ambGain.gain.setTargetAtTime(0.25, ctx.currentTime, 0.6); };
  A.endChase = function () { if (ctx) ambGain.gain.setTargetAtTime(0.55, ctx.currentTime, 1.5); };
  A.ending = function () { [392, 466, 587, 698].forEach((f, i) => tone(f, 1.6, 'sine', 0.06, null, i * 0.18)); };
})();
