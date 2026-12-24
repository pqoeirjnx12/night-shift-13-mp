/* 왜곡 — BGM(<audio> mp3 · 한국 오컬트 호러) + 절차적 합성 SFX 파일 + WebAudio 합성 + Data URI 폴백 */
(function () {
  const WG = (window.WG = window.WG || {});
  const A = (WG.Audio = {});
  A.muted = false;
  A.master = 0.82;
  A.ctx = null;
  A.bgmEl = null;
  A._bgmOn = false;
  A._bgmLv = 0.42;
  A._bgmRate = 1;
  A.tension = 0;
  let noiseBuf = null;
  const fbUrl = {}, fbPool = {};

  // ── 절차 합성 SFX 파일(assets/audio/sfx/*.mp3) ─────────
  // <audio> 재생은 아이폰 미니앱에서 AudioContext가 없어도 들린다.
  const SFX_FILES = {
    stinger: 'assets/audio/sfx/stinger.mp3',
    jumpscare: 'assets/audio/sfx/jumpscare.mp3',
    doorSlam: 'assets/audio/sfx/doorSlam.mp3',
    bang: 'assets/audio/sfx/bang.mp3',
    whisper: 'assets/audio/sfx/whisper.mp3',
    heartbeat: 'assets/audio/sfx/heartbeat.mp3',
    breath: 'assets/audio/sfx/breath.mp3',
    breathFast: 'assets/audio/sfx/breathFast.mp3',
    stepWet: 'assets/audio/sfx/stepWet.mp3',
    creak: 'assets/audio/sfx/creak.mp3',
    bell: 'assets/audio/sfx/bell.mp3',
    whoosh: 'assets/audio/sfx/whoosh.mp3',
  };
  const FILE_FIRST = {};
  Object.keys(SFX_FILES).forEach(function (k) { FILE_FIRST[k] = true; });
  const filePool = {}, fileErr = {};

  // ── Data URI 폴백 파형 ────────────────────────────────
  const DEF = {
    step: [0.1, (t, d) => { const e = Math.pow(1 - t / d, 2.4); return (Math.sin(2 * Math.PI * 72 * t) * 0.5 + (Math.random() * 2 - 1) * 0.34) * e; }],
    pickup: [0.26, (t, d) => { const f = t < d * 0.4 ? 880 : (t < d * 0.72 ? 1174 : 1568); return Math.sin(2 * Math.PI * f * t) * Math.pow(1 - t / d, 0.7) * 0.5; }],
    seal: [0.5, (t, d) => { const f = 220 * Math.pow(2, t * 2.2); return (Math.sin(2 * Math.PI * f * t) * 0.35 + Math.sin(2 * Math.PI * f * 1.5 * t) * 0.2) * Math.pow(1 - t / d, 0.8); }],
    sealHit: [0.4, (t, d) => { const e = Math.pow(1 - t / d, 1.1); return ((Math.random() * 2 - 1) * 0.6 + Math.sin(2 * Math.PI * (900 - 700 * t / d) * t) * 0.4) * e; }],
    throw: [0.2, (t, d) => { const f = 1400 - 1100 * (t / d); const e = Math.pow(1 - t / d, 1.6); return ((Math.random() * 2 - 1) * 0.4 + Math.sin(2 * Math.PI * f * t) * 0.3) * e; }],
    wrong: [0.22, (t, d) => { const f = Math.floor(t * 28) % 2 ? 110 : 96; return Math.sign(Math.sin(2 * Math.PI * f * t)) * 0.22 * Math.pow(1 - t / d, 0.8); }],
    door: [0.75, (t, d) => { const e = Math.exp(-t * 2.2); return (Math.sin(2 * Math.PI * (58 - 20 * t / d) * t) * 0.5 + (Math.random() * 2 - 1) * 0.22) * e; }],
    gate: [1.2, (t, d) => { const e = Math.pow(1 - t / d, 0.6); return ((Math.random() * 2 - 1) * 0.3 + Math.sin(2 * Math.PI * 44 * t) * 0.4 + Math.sin(2 * Math.PI * 305 * t) * 0.12) * e; }],
    fire: [0.8, (t, d) => { const e = Math.sin(Math.PI * Math.min(1, t / 0.25)) * Math.pow(1 - t / d, 0.5); return ((Math.random() * 2 - 1) * 0.4 + Math.sin(2 * Math.PI * 120 * t) * 0.2) * e; }],
    power: [0.9, (t, d) => { const f = 90 + 400 * (t / d); return (Math.sin(2 * Math.PI * f * t) * 0.3 + Math.sign(Math.sin(2 * Math.PI * 60 * t)) * 0.1) * Math.pow(1 - t / d, 0.7); }],
    portal: [1.3, (t, d) => { const f = 180 + 520 * (t / d); return (Math.sin(2 * Math.PI * f * t) * 0.26 + Math.sin(2 * Math.PI * f * 0.5 * t) * 0.2) * Math.pow(1 - t / d, 0.5); }],
    curse: [1.5, (t, d) => { const e = Math.pow(1 - t / d, 0.5); return ((Math.random() * 2 - 1) * 0.45 + Math.sin(2 * Math.PI * (170 - 120 * t / d) * t) * 0.45) * e; }],
    boss: [1.4, (t, d) => { const f = 70 - 24 * (t / d); return (Math.sin(2 * Math.PI * f * t) * 0.5 + (Math.random() * 2 - 1) * 0.16) * Math.sin(Math.PI * t / d); }],
    bossDie: [1.6, (t, d) => { const f = 260 * Math.exp(-t * 1.2) + 40; return (Math.sin(2 * Math.PI * f * t) * 0.4 + (Math.random() * 2 - 1) * 0.2) * Math.pow(1 - t / d, 0.6); }],
    hurt: [0.42, (t, d) => { const e = Math.pow(1 - t / d, 0.9); return ((Math.random() * 2 - 1) * 0.55 + Math.sin(2 * Math.PI * 220 * t) * 0.3) * e; }],
    death: [1.9, (t, d) => { const f = 140 * Math.exp(-t * 0.9) + 28; return (Math.sin(2 * Math.PI * f * t) * 0.45 + Math.sin(2 * Math.PI * f * 1.5 * t) * 0.2 + (Math.random() * 2 - 1) * 0.1) * Math.pow(1 - t / d, 0.5); }],
    heartbeat: [0.4, (t, d) => { const p = t < d * 0.34; const f = p ? 66 : 48; const tt = p ? t : t - d * 0.34; return Math.sin(2 * Math.PI * f * tt) * Math.exp(-tt * 24) * 0.7; }],
    handCrawl: [0.7, (t, d) => { const e = Math.sin(Math.PI * t / d); return ((Math.random() * 2 - 1) * 0.35 + Math.sin(2 * Math.PI * 150 * t) * 0.1) * e; }],
    imp: [0.5, (t, d) => { const f = 300 + 260 * Math.sin(t * 40); return (Math.sin(2 * Math.PI * f * t) * 0.3 + (Math.random() * 2 - 1) * 0.15) * Math.pow(1 - t / d, 0.8); }],
    impHit: [0.4, (t, d) => { const e = Math.pow(1 - t / d, 1.2); return ((Math.random() * 2 - 1) * 0.5 + Math.sin(2 * Math.PI * 90 * t) * 0.3) * e; }],
    splash: [0.9, (t, d) => { const e = Math.pow(1 - t / d, 0.8); return ((Math.random() * 2 - 1) * 0.55 + Math.sin(2 * Math.PI * 320 * t) * 0.1) * e; }],
    wave: [0.9, (t, d) => { const f = 120 + 90 * Math.sin(t * 12); return (Math.sin(2 * Math.PI * f * t) * 0.35 + (Math.random() * 2 - 1) * 0.1) * Math.pow(1 - t / d, 0.6); } ],
    roar: [1.1, (t, d) => { const f = 96 - 46 * (t / d); return (Math.sin(2 * Math.PI * f * t) * 0.5 + Math.sin(2 * Math.PI * f * 0.5 * t) * 0.3 + (Math.random() * 2 - 1) * 0.15) * Math.sin(Math.PI * t / d); }],
    dive: [0.7, (t, d) => { const f = 400 - 340 * (t / d); return (Math.sin(2 * Math.PI * f * t) * 0.3 + (Math.random() * 2 - 1) * 0.2) * Math.pow(1 - t / d, 1.2); }],
    teleport: [0.55, (t, d) => { const f = 600 + 1400 * (t / d); return (Math.sin(2 * Math.PI * f * t) * 0.22 + (Math.random() * 2 - 1) * 0.1) * Math.pow(1 - t / d, 0.7); }],
    dash: [0.34, (t, d) => { const e = Math.pow(1 - t / d, 1.5); return ((Math.random() * 2 - 1) * 0.4 + Math.sin(2 * Math.PI * (240 - 180 * t / d) * t) * 0.24) * e; }],
    claw: [0.3, (t, d) => { const e = Math.pow(1 - t / d, 1.4); return ((Math.random() * 2 - 1) * 0.5 + Math.sin(2 * Math.PI * 640 * t) * 0.2) * e; }],
    exorcise: [0.7, (t, d) => { const notes = [523, 659, 784]; const f = notes[Math.min(2, Math.floor(t / d * 3))]; return Math.sin(2 * Math.PI * f * t) * 0.36 * Math.pow(1 - t / d, 0.6); }],
    whisper: [1.2, (t, d) => { return ((Math.random() * 2 - 1) * 0.14) * Math.sin(Math.PI * t / d) * (0.6 + 0.4 * Math.sin(2 * Math.PI * 7 * t)); }],
    jumpscare: [1.2, (t, d) => { const e = Math.pow(1 - t / d, 0.5); return ((Math.random() * 2 - 1) * 0.7 + Math.sign(Math.sin(2 * Math.PI * (1100 - 900 * t / d) * t)) * 0.3 + Math.sin(2 * Math.PI * 42 * t) * 0.4) * e; }],
    buzz: [0.5, (t, d) => { const e = Math.sin(Math.PI * t / d); return (Math.sin(2 * Math.PI * 120 * t) * 0.12 + Math.sin(2 * Math.PI * 240 * t) * 0.06 + (Math.random() * 2 - 1) * 0.05) * e; }],
    thunder: [2.0, (t, d) => { const e = Math.pow(1 - t / d, 1.4); return ((Math.random() * 2 - 1) * 0.35 + Math.sin(2 * Math.PI * 42 * t) * 0.3) * e * (t < 0.12 ? 1.6 : 1); }],
    crow: [0.75, (t, d) => { const e = Math.pow(1 - t / d, 1.2); const f = 620 - 220 * (t / d); return (Math.sin(2 * Math.PI * f * t) * 0.16 + (Math.random() * 2 - 1) * 0.1) * e; }],
    ropeWind: [1.6, (t, d) => { const e = Math.sin(Math.PI * t / d); return (Math.random() * 2 - 1) * 0.08 * e * (0.5 + 0.5 * Math.sin(2 * Math.PI * 1.7 * t)); }],
    stepGrass: [0.13, (t, d) => { const e = Math.pow(1 - t / d, 1.8); return ((Math.random() * 2 - 1) * 0.4 + Math.sin(2 * Math.PI * 110 * t) * 0.12) * e; }],
    stepTile: [0.1, (t, d) => { const e = Math.pow(1 - t / d, 2.6); return (Math.sin(2 * Math.PI * 260 * t) * 0.16 + (Math.random() * 2 - 1) * 0.18) * e; }],
    stepWet: [0.16, (t, d) => { const e = Math.pow(1 - t / d, 1.6); return ((Math.random() * 2 - 1) * 0.28 + Math.sin(2 * Math.PI * 320 * t) * 0.12) * e; }],
    scratch: [0.34, (t, d) => { const e = Math.pow(1 - t / d, 1.2); return ((Math.random() * 2 - 1) * 0.5 + Math.sin(2 * Math.PI * 1800 * t) * 0.12) * e * (0.6 + 0.4 * Math.sin(2 * Math.PI * 40 * t)); }],
    wince: [0.6, (t, d) => { const e = Math.pow(1 - t / d, 1.4); return (Math.sin(2 * Math.PI * (180 - 90 * t / d) * t) * 0.24 + (Math.random() * 2 - 1) * 0.12) * e; }],
    sealBoom: [0.7, (t, d) => { const e = Math.pow(1 - t / d, 1.1); return (Math.sin(2 * Math.PI * 70 * t) * 0.4 + (Math.random() * 2 - 1) * 0.28 + Math.sin(2 * Math.PI * 1300 * t) * 0.1) * e; }],
    gaze: [0.9, (t, d) => { const e = Math.sin(Math.PI * t / d); const f = 880 + 40 * Math.sin(t * 30); return (Math.sin(2 * Math.PI * f * t) * 0.12 + Math.sin(2 * Math.PI * 1320 * t) * 0.07) * e; }],
    breath: [0.9, (t, d) => { const e = Math.sin(Math.PI * t / d); return (Math.random() * 2 - 1) * 0.09 * e; }],
    breathFast: [0.55, (t, d) => { const e = Math.sin(Math.PI * t / d); return (Math.random() * 2 - 1) * 0.14 * e; }],
    drop: [0.12, (t, d) => { const e = Math.pow(1 - t / d, 2); return Math.sin(2 * Math.PI * (900 - 500 * t / d) * t) * 0.1 * e; }],
    cineType: [0.04, (t, d) => Math.sin(2 * Math.PI * 1600 * t) * 0.06 * Math.pow(1 - t / d, 2)],
    click: [0.09, (t, d) => Math.sin(2 * Math.PI * 900 * t) * 0.2 * Math.pow(1 - t / d, 1.5)],
    win: [1.0, (t, d) => { const notes = [392, 523, 659, 784, 1047]; const f = notes[Math.min(4, Math.floor(t / d * 5))]; return Math.sin(2 * Math.PI * f * t) * 0.34 * Math.pow(1 - (t / d) * 0.4, 1); }],
    stinger: [1.3, (t, d) => { const e = Math.pow(1 - t / d, 0.6) * (t < 0.02 ? t / 0.02 : 1); const a = Math.sin(2 * Math.PI * 1244 * t) * 0.35 + Math.sin(2 * Math.PI * 1318 * t) * 0.3 + Math.sin(2 * Math.PI * 1864 * t) * 0.24 + Math.sin(2 * Math.PI * 622 * t) * 0.28; const n = (Math.random() * 2 - 1) * 0.35 * Math.exp(-t * 5); return (a * (0.6 + 0.4 * Math.sin(2 * Math.PI * 9 * t)) + n) * e; }],
    doorSlam: [1.2, (t, d) => { const e = Math.exp(-t * 5.2); return (Math.sin(2 * Math.PI * (86 - 30 * t) * t) * 0.7 + (Math.random() * 2 - 1) * 0.5 * Math.exp(-t * 12) + Math.sin(2 * Math.PI * 310 * t) * 0.14) * e; }],
    bang: [0.9, (t, d) => { const e = Math.exp(-t * 6); return (Math.sin(2 * Math.PI * 190 * t) * 0.5 + Math.sin(2 * Math.PI * 392 * t) * 0.3 + (Math.random() * 2 - 1) * 0.45 * Math.exp(-t * 16)) * e; }],
    creak: [1.2, (t, d) => { const f = 180 * Math.exp(-t * 0.9) + 60; return (Math.sign(Math.sin(2 * Math.PI * f * t)) * 0.18 + Math.sin(2 * Math.PI * f * 2 * t) * 0.08) * Math.sin(Math.PI * t / d); }],
    bell: [2.2, (t, d) => { const e = Math.pow(1 - t / d, 1.2); return (Math.sin(2 * Math.PI * 146.8 * t) * 0.36 + Math.sin(2 * Math.PI * 293.7 * t) * 0.24 + Math.sin(2 * Math.PI * 440 * t) * 0.16 + Math.sin(2 * Math.PI * 831 * t) * 0.08) * e; }],
    whoosh: [0.5, (t, d) => { const e = Math.sin(Math.PI * t / d); return ((Math.random() * 2 - 1) * 0.4 * (0.4 + 0.6 * Math.sin(Math.PI * t / d)) + Math.sin(2 * Math.PI * 60 * t) * 0.2) * e; }],
    static: [0.4, (t, d) => { const e = Math.pow(1 - t / d, 0.7); return ((Math.random() * 2 - 1) * 0.42 + Math.sign(Math.sin(2 * Math.PI * 110 * t)) * 0.14) * e; }],
    gasp: [0.36, (t, d) => { const e = Math.pow(1 - t / d, 0.8); return ((Math.random() * 2 - 1) * 0.4 + Math.sin(2 * Math.PI * (240 - 300 * t / d) * t) * 0.12) * e; }],
    paChime: [1.4, (t, d) => { const f = t < 0.3 ? 784 : 587.3; const tt = t < 0.3 ? t : t - 0.3; return (Math.sin(2 * Math.PI * f * tt) + Math.sin(2 * Math.PI * f * 2 * tt) * 0.25) * 0.3 * Math.exp(-tt * 3.2); }],
  };

  function dataUrl(name) {
    if (fbUrl[name]) return fbUrl[name];
    const def = DEF[name];
    if (!def) return null;
    const [dur, fn] = def;
    const sr = 8000;
    const n = Math.floor(dur * sr);
    const buf = new ArrayBuffer(44 + n * 2);
    const dv = new DataView(buf);
    const wstr = (o, s) => { for (let i = 0; i < s.length; i++) dv.setUint8(o + i, s.charCodeAt(i)); };
    wstr(0, 'RIFF'); dv.setUint32(4, 36 + n * 2, true); wstr(8, 'WAVEfmt ');
    dv.setUint32(16, 16, true); dv.setUint16(20, 1, true); dv.setUint16(22, 1, true);
    dv.setUint32(24, sr, true); dv.setUint32(28, sr * 2, true);
    dv.setUint16(32, 2, true); dv.setUint16(34, 16, true); wstr(36, 'data'); dv.setUint32(40, n * 2, true);
    for (let i = 0; i < n; i++) {
      const t = i / sr;
      let v = fn(t, dur);
      v = v < -1 ? -1 : v > 1 ? 1 : v;
      dv.setInt16(44 + i * 2, (v * 17000) | 0, true);
    }
    const bytes = new Uint8Array(buf);
    let bin = '';
    for (let i = 0; i < bytes.length; i += 0x8000) bin += String.fromCharCode.apply(null, bytes.subarray(i, i + 0x8000));
    fbUrl[name] = 'data:audio/wav;base64,' + btoa(bin);
    return fbUrl[name];
  }

  A.load = function () {
    if (A.bgmEl) return;
    try {
      A.bgmEl = new Audio('assets/audio/bgm.mp3');
      A.bgmEl.preload = 'auto';
      A.bgmEl.loop = true;
      A.bgmEl.volume = 0;
    } catch (e) { A.bgmEl = null; }
    // 공포 SFX 미리 받아 두기(첫 재생 지연 방지)
    ['stinger', 'jumpscare', 'doorSlam', 'whisper', 'heartbeat', 'breathFast'].forEach(function (n) {
      try {
        const a = new Audio();
        a.preload = 'auto';
        a._sfx = SFX_FILES[n];
        a.src = SFX_FILES[n];
        filePool[n] = [a];
      } catch (e) {}
    });
  };

  // 영혼 드론(보스·추격 긴장감): 낮은 저역 맥동이 BGM 밑을 깔린다
  A._drone = function (v) {
    const ctx = A.ctx;
    if (!ctx) return;
    try {
      if (!droneNodes) {
        const g = ctx.createGain(); g.gain.value = 0;
        const lp = ctx.createBiquadFilter(); lp.type = 'lowpass'; lp.frequency.value = 220; lp.Q.value = 2;
        const o1 = ctx.createOscillator(); o1.type = 'sine'; o1.frequency.value = 41.2;
        const o2 = ctx.createOscillator(); o2.type = 'sawtooth'; o2.frequency.value = 41.9;
        const o3 = ctx.createOscillator(); o3.type = 'sine'; o3.frequency.value = 82.4;
        const g3 = ctx.createGain(); g3.gain.value = 0.18;
        const lfo = ctx.createOscillator(); lfo.type = 'sine'; lfo.frequency.value = 1.4;
        const lg = ctx.createGain(); lg.gain.value = 0.35;
        lfo.connect(lg); lg.connect(g.gain);
        o1.connect(g); o2.connect(lp); lp.connect(g); o3.connect(g3); g3.connect(g);
        g.connect(ctx.destination);
        o1.start(); o2.start(); o3.start(); lfo.start();
        droneNodes = { g: g, base: 0 };
      }
      if (A.muted) v = 0;
      const target = Math.max(0, Math.min(1, v)) * 0.11 * A.master;
      droneNodes.g.gain.cancelScheduledValues(ctx.currentTime);
      droneNodes.g.gain.setTargetAtTime(target, ctx.currentTime, 0.4);
    } catch (e) {}
  };

  A.setTension = function (v) {
    v = Math.max(0, Math.min(1, v || 0));
    if (Math.abs(v - A.tension) < 0.01) return;
    A.tension = v;
    if (A.bgmEl) {
      try { A.bgmEl.playbackRate = A._bgmRate * (1 + v * 0.06); } catch (e) {}
      if (A._bgmOn && !A.muted) {
        try { A.bgmEl.volume = Math.min(1, A.master * A._bgmLv * (1 + v * 0.45)); } catch (e) {}
      }
    }
    A._drone(v);
  };

  A.unlock = function () {
    if (A.ctx) { if (A.ctx.state === 'suspended') { try { A.ctx.resume(); } catch (e) {} } return; }
    try {
      const AC = window.AudioContext || window.webkitAudioContext;
      if (AC) {
        A.ctx = new AC();
        if (A.ctx.state === 'suspended') A.ctx.resume().catch(function () {});
        if (A.tension > 0) A._drone(A.tension);
        const len = Math.floor(A.ctx.sampleRate * 1.4);
        noiseBuf = A.ctx.createBuffer(1, len, A.ctx.sampleRate);
        const d = noiseBuf.getChannelData(0);
        for (let i = 0; i < len; i++) d[i] = Math.random() * 2 - 1;
      }
    } catch (e) { A.ctx = null; }
    try {
      const a = new Audio(dataUrl('click'));
      a.muted = true;
      const p = a.play();
      if (p && p.then) p.then(function () { a.pause(); a.muted = false; }).catch(function () { a.muted = false; });
    } catch (e) {}
    if (A._bgmOn && A.bgmEl && A.bgmEl.paused && !A.muted) {
      try { const p = A.bgmEl.play(); if (p && p.catch) p.catch(function () {}); } catch (e) {}
    }
  };

  A.setMaster = function (v) {
    A.master = Math.max(0, Math.min(1, v));
    if (A.bgmEl) A.bgmEl.volume = A.muted ? 0 : Math.min(1, A.master * A._bgmLv * (1 + (A.tension || 0) * 0.45));
  };
  A.toggleMute = function () {
    A.muted = !A.muted;
    if (A.bgmEl) {
      if (A.muted) { try { A.bgmEl.pause(); } catch (e) {} }
      else if (A._bgmOn) { A.bgmEl.volume = Math.min(1, A.master * A._bgmLv * (1 + (A.tension || 0) * 0.45)); try { const p = A.bgmEl.play(); if (p && p.catch) p.catch(function () {}); } catch (e) {} }
    }
    A._drone(A.muted ? 0 : A.tension);
    return A.muted;
  };

  A.bgm = function (on, ch) {
    A._bgmOn = !!on;
    if (!on) { A.tension = 0; A._drone(0); }
    if (!A.bgmEl) return;
    if (ch == null) {
      // 재개 호출: 곡을 처음으로 되돌리지 않고 이어 재생만 한다
      if (on && !A.muted) {
        try { const p = A.bgmEl.play(); if (p && p.catch) p.catch(function () {}); } catch (e) {}
      } else if (!on) { try { A.bgmEl.pause(); } catch (e) {} }
      return;
    }
    A._bgmLv = ch === 6 ? 0.36 : ch === 3 || ch === 5 ? 0.4 : 0.42;
    A._bgmRate = ch === 6 ? 0.9 : ch === 3 || ch === 5 ? 0.96 : 1;
    if (on && !A.muted) {
      A.bgmEl.volume = A.master * A._bgmLv;
      A.bgmEl.playbackRate = A._bgmRate;
      try { A.bgmEl.currentTime = 0; } catch (e) {}
      try {
        if (A.bgmEl.paused) { const p = A.bgmEl.play(); if (p && p.catch) p.catch(function () {}); }
      } catch (e) {}
    } else if (!on) {
      try { A.bgmEl.pause(); } catch (e) {}
    }
  };

  // ── WebAudio 합성 ────────────────────────────────────
  function tone(type, f1, f2, dur, vol, delay, dest) {
    const ctx = A.ctx;
    if (!ctx) return;
    try {
      const t0 = ctx.currentTime + (delay || 0);
      const o = ctx.createOscillator(), g = ctx.createGain();
      o.type = type;
      o.frequency.setValueAtTime(Math.max(20, f1), t0);
      if (f2 && f2 !== f1) o.frequency.exponentialRampToValueAtTime(Math.max(20, f2), t0 + dur);
      g.gain.setValueAtTime(0.0001, t0);
      g.gain.exponentialRampToValueAtTime(Math.max(0.0002, vol), t0 + 0.012);
      g.gain.exponentialRampToValueAtTime(0.0001, t0 + dur);
      o.connect(g);
      g.connect(dest || ctx.destination);
      o.start(t0); o.stop(t0 + dur + 0.03);
    } catch (e) {}
  }
  function noise(dur, vol, delay, hp, lp) {
    const ctx = A.ctx;
    if (!ctx || !noiseBuf) return;
    try {
      const t0 = ctx.currentTime + (delay || 0);
      const s = ctx.createBufferSource();
      s.buffer = noiseBuf;
      const g = ctx.createGain();
      const f = ctx.createBiquadFilter();
      f.type = hp ? 'highpass' : 'lowpass';
      f.frequency.setValueAtTime(hp || lp || 800, t0);
      g.gain.setValueAtTime(vol, t0);
      g.gain.exponentialRampToValueAtTime(0.0001, t0 + dur);
      s.connect(f); f.connect(g); g.connect(ctx.destination);
      s.start(t0, Math.random() * 0.4, dur + 0.03);
    } catch (e) {}
  }

  function swp(dur, vol, f1, f2, q, delay, type) {
    const ctx = A.ctx;
    if (!ctx || !noiseBuf) return;
    try {
      const t0 = ctx.currentTime + (delay || 0);
      const s = ctx.createBufferSource(); s.buffer = noiseBuf;
      const f = ctx.createBiquadFilter(); f.type = type || 'bandpass';
      f.frequency.setValueAtTime(Math.max(30, f1), t0);
      if (f2 && f2 !== f1) f.frequency.exponentialRampToValueAtTime(Math.max(30, f2), t0 + dur);
      f.Q.value = q || 3;
      const g = ctx.createGain();
      g.gain.setValueAtTime(0.0001, t0);
      g.gain.exponentialRampToValueAtTime(Math.max(0.0002, vol), t0 + 0.02);
      g.gain.exponentialRampToValueAtTime(0.0001, t0 + dur);
      s.connect(f); f.connect(g); g.connect(ctx.destination);
      s.start(t0, Math.random() * 0.5, dur + 0.05);
    } catch (e) {}
  }

  function synth(name, vol, rate) {
    if (!A.ctx) return false;
    const v = Math.max(0, Math.min(1.6, vol == null ? 0.6 : vol)) * A.master;
    const r = rate || 1;
    try { if (A.ctx.state === 'suspended') A.ctx.resume().catch(function () {}); } catch (e) {}
    switch (name) {
      case 'step': noise(0.08, v * 0.26, 0, null, 240 * r); tone('sine', 70 * r, 42 * r, 0.09, v * 0.3); break;
      case 'pickup': tone('sine', 880, 880, 0.09, v * 0.24); tone('sine', 1174, 1174, 0.1, v * 0.22, 0.08); tone('sine', 1568, 1568, 0.16, v * 0.18, 0.16); break;
      case 'seal': tone('sine', 220, 660, 0.4, v * 0.24); tone('triangle', 330, 990, 0.5, v * 0.16); noise(0.4, v * 0.1, 0, 1800); break;
      case 'sealHit':
        noise(0.35, v * 0.5, 0, 1200); tone('sawtooth', 900, 220, 0.32, v * 0.24);
        tone('square', 1400, 600, 0.14, v * 0.14, 0.02); tone('sine', 60, 34, 0.4, v * 0.34); break;
      case 'throw': noise(0.18, v * 0.35, 0, 2400); tone('sine', 1400, 320, 0.2, v * 0.16); break;
      case 'wrong': tone('square', 112, 96, 0.12, v * 0.18); tone('square', 96, 112, 0.12, v * 0.16, 0.13); break;
      case 'door': noise(0.7, v * 0.28, 0, null, 420); tone('sine', 58, 34, 0.8, v * 0.3); tone('triangle', 210, 140, 0.5, v * 0.08, 0.1); break;
      case 'gate': noise(1.0, v * 0.34, 0, null, 260); tone('sawtooth', 48, 32, 1.1, v * 0.26); for (let i = 0; i < 5; i++) tone('square', 320, 260, 0.05, v * 0.1, i * 0.14); break;
      case 'fire': noise(0.8, v * 0.35, 0, 700); tone('sine', 140, 70, 0.6, v * 0.16); noise(0.5, v * 0.18, 0.2, 2200); break;
      case 'power': tone('sawtooth', 80, 460, 0.8, v * 0.2); noise(0.7, v * 0.18, 0, 900); tone('square', 60, 60, 0.9, v * 0.16); break;
      case 'portal': tone('sine', 180, 700, 1.2, v * 0.2); tone('triangle', 260, 990, 1.2, v * 0.14, 0.05); noise(1.2, v * 0.12, 0, 2000); break;
      case 'curse': tone('sawtooth', 170, 48, 1.4, v * 0.3); noise(1.3, v * 0.3, 0, 900); tone('square', 70, 44, 1.4, v * 0.2); break;
      case 'boss': tone('sawtooth', 70, 42, 1.4, v * 0.34); tone('square', 46, 32, 1.5, v * 0.2); noise(1.2, v * 0.18, 0, 500); break;
      case 'bossDie': tone('sine', 260, 40, 1.5, v * 0.32); noise(1.2, v * 0.22, 0, 1400); tone('triangle', 400, 90, 1.2, v * 0.16, 0.1); break;
      case 'hurt':
        noise(0.3, v * 0.5, 0, 900); tone('sawtooth', 220, 70, 0.3, v * 0.3); tone('sine', 60, 34, 0.4, v * 0.4); break;
      case 'death': tone('sine', 140, 28, 1.8, v * 0.36); tone('sawtooth', 90, 24, 1.6, v * 0.2); noise(1.5, v * 0.2, 0, 400); break;
      case 'heartbeat': tone('sine', 68, 34, 0.14, v * 0.58); noise(0.06, v * 0.14, 0, null, 110); tone('sine', 60, 32, 0.16, v * 0.42, 0.165); break;
      case 'stinger':
        [620, 1244, 1318, 1864, 932].forEach(function (f, i) {
          tone('sawtooth', f * 0.84, f, 0.2, v * 0.15, 0, null);
          tone('sawtooth', f, f * 0.985, 1.0, v * 0.15, 0.05 + i * 0.004);
          tone('square', f * 1.5, f * 1.48, 0.32, v * 0.05, 0.02);
        });
        swp(1.0, v * 0.5, 3500, 2000, 6, 0); tone('sine', 84, 28, 0.9, v * 0.6); noise(0.12, v * 0.5, 0, 900); break;
      case 'doorSlam':
        noise(0.5, v * 0.5, 0, 700); tone('sine', 98, 34, 0.5, v * 0.62); tone('triangle', 320, 190, 0.36, v * 0.34, 0.02);
        swp(0.25, v * 0.3, 2400, 1200, 5, 0.05); tone('sine', 96, 40, 0.3, v * 0.3, 0.135); swp(0.2, v * 0.22, 2600, 1400, 5, 0.18); break;
      case 'bang':
        noise(0.26, v * 0.5, 0, 2800); [196, 392, 712, 1180, 2030].forEach(function (f, i) { tone('triangle', f, f * 0.985, 0.42 - i * 0.05, v * 0.18, i * 0.008); });
        tone('sine', 90, 36, 0.4, v * 0.42); break;
      case 'creak':
        tone('sawtooth', 170, 82, 1.1, v * 0.16); tone('sawtooth', 340, 164, 1.0, v * 0.07, 0.03); swp(0.9, v * 0.13, 900, 500, 7, 0.05); break;
      case 'bell':
        [146.8, 293.7, 440, 587.3, 830.6, 1244].forEach(function (f, i) { tone('sine', f, f, 2.2 - i * 0.24, v * (0.24 - i * 0.03), i * 0.007); }); noise(0.06, v * 0.14, 0, 4000); break;
      case 'whoosh':
        swp(0.45, v * 0.3, 260, 1900, 1.2, 0); swp(0.45, v * 0.24, 1800, 300, 1.2, 0.2); tone('sine', 58, 44, 0.45, v * 0.18); break;
      case 'handCrawl': noise(0.4, v * 0.22, 0, null, 700); tone('sine', 150 * r, 90, 0.4, v * 0.1); break;
      case 'imp': tone('square', 300, 460, 0.18, v * 0.12); tone('square', 460, 300, 0.16, v * 0.1, 0.16); break;
      case 'impHit': noise(0.3, v * 0.4, 0, 900); tone('sine', 90, 40, 0.3, v * 0.3); break;
      case 'splash': noise(0.8, v * 0.4, 0, 300); noise(0.4, v * 0.28, 0.05, 1800); tone('sine', 320, 90, 0.5, v * 0.14); break;
      case 'wave': tone('sine', 120, 200, 0.7, v * 0.2); noise(0.8, v * 0.28, 0, null, 1200); break;
      case 'roar': tone('sawtooth', 96, 44, 1.0, v * 0.34); tone('square', 60, 34, 1.0, v * 0.2); noise(0.8, v * 0.2, 0, 600); break;
      case 'dive': tone('sine', 420, 70, 0.6, v * 0.2); noise(0.6, v * 0.24, 0, null, 800); break;
      case 'teleport': tone('sine', 600, 2000, 0.4, v * 0.14); noise(0.35, v * 0.16, 0, 2500); break;
      case 'dash': noise(0.3, v * 0.3, 0, 700); tone('sawtooth', 240, 90, 0.28, v * 0.18); break;
      case 'claw': noise(0.22, v * 0.42, 0, 2200); tone('square', 640, 220, 0.18, v * 0.14); break;
      case 'exorcise': [523, 659, 784].forEach((f, i) => tone('triangle', f, f, 0.18, v * 0.22, i * 0.1)); break;
      case 'whisper':
        [[0, 900, 2300, 0.24], [0.17, 1300, 2800, 0.2], [0.32, 700, 1900, 0.26], [0.52, 1000, 2500, 0.2], [0.7, 800, 2200, 0.24], [0.88, 1400, 3000, 0.18], [1.04, 700, 2000, 0.22], [1.28, 1200, 2400, 0.2], [1.46, 800, 1900, 0.24]].forEach(function (s) { swp(s[3], v * 0.32, s[1], s[2], 7, s[0]); });
        swp(1.2, v * 0.09, 420, 470, 1, 0); break;
      case 'jumpscare':
        [830, 1175, 1244, 1760, 2093].forEach(function (f, i) {
          tone('sawtooth', f * 1.3, f, 0.14, v * 0.16, 0, null);
          tone('sawtooth', f, f * 0.96, 0.95, v * 0.15, 0.04 + i * 0.004);
        });
        swp(0.55, v * 0.55, 3200, 1800, 5, 0); tone('sine', 92, 26, 1.0, v * 0.68); noise(0.16, v * 0.5, 0, 1200);
        tone('square', 1480, 620, 0.9, v * 0.2, 0.02); break;
      case 'buzz':
        tone('sawtooth', 120, 118, 0.42, v * 0.07); tone('square', 240, 238, 0.4, v * 0.04);
        noise(0.3, v * 0.05, 0, 2400); if (Math.random() < 0.5) tone('sawtooth', 100, 60, 0.12, v * 0.05, 0.34); break;
      case 'thunder':
        noise(1.7, v * 0.34, 0.05, null, 320); tone('sine', 46, 26, 1.7, v * 0.33);
        noise(0.5, v * 0.16, 0, 900); tone('triangle', 90, 40, 1.2, v * 0.1, 0.2); break;
      case 'crow':
        for (let i = 0; i < 2; i++) { tone('sawtooth', 640 - i * 40, 420, 0.18, v * 0.13, i * 0.26); noise(0.12, v * 0.08, i * 0.26, 1500); } break;
      case 'ropeWind': noise(1.4, v * 0.07, 0, null, 900); tone('sine', 180, 150, 1.2, v * 0.03); break;
      case 'stepGrass': noise(0.12, v * 0.3, 0, 900); tone('sine', 120 * r, 60, 0.1, v * 0.12); break;
      case 'stepTile': noise(0.07, v * 0.2, 0, 2600); tone('sine', 300 * r, 140, 0.07, v * 0.16); break;
      case 'stepWet': swp(0.2, v * 0.36, 760, 320, 2.2, 0); swp(0.07, v * 0.26, 2600, 2000, 1.5, 0); tone('sine', 240 * r, 90, 0.16, v * 0.16); tone('sine', 1500, 1750, 0.05, v * 0.05, 0.14); break;
      case 'scratch':
        noise(0.3, v * 0.34, 0, 2200); tone('sawtooth', 1900, 700, 0.26, v * 0.1);
        tone('square', 2400, 1200, 0.1, v * 0.05, 0.05); break;
      case 'wince':
        tone('sawtooth', 190, 90, 0.5, v * 0.18); noise(0.4, v * 0.16, 0, 1600); tone('square', 120, 60, 0.3, v * 0.1, 0.1); break;
      case 'sealBoom':
        noise(0.6, v * 0.42, 0, 1400); tone('sine', 72, 32, 0.7, v * 0.4);
        tone('triangle', 1400, 400, 0.3, v * 0.14, 0.02); tone('square', 220, 90, 0.24, v * 0.12, 0.04); break;
      case 'gaze':
        tone('sine', 880, 920, 0.85, v * 0.07); tone('sine', 1320, 1360, 0.8, v * 0.05, 0.04);
        noise(0.7, v * 0.05, 0, 3000); break;
      case 'breath': swp(0.55, v * 0.17, 700, 1500, 1.4, 0); swp(0.72, v * 0.2, 900, 520, 1.4, 0.62); break;
      case 'breathFast': swp(0.32, v * 0.2, 900, 1700, 1.4, 0); swp(0.42, v * 0.24, 1100, 600, 1.4, 0.36); break;
      case 'drop': tone('sine', 1100, 520, 0.11, v * 0.1); break;
      case 'cineType': tone('square', 1500 + Math.random() * 300, 1400, 0.03, v * 0.05); break;
      case 'click': tone('sine', 900, 700, 0.06, v * 0.14); break;
      case 'win': [392, 523, 659, 784, 1047].forEach((f, i) => tone('triangle', f, f, 0.3, v * 0.2, i * 0.14)); break;
      // ── v2 공포 확장 절차 음향 ──
      case 'static':
        swp(0.45, v * 0.4, 1800, 3200, 1.2, 0); noise(0.42, v * 0.18, 0, 2600);
        tone('sawtooth', 120, 118, 0.3, v * 0.05); if (Math.random() < 0.6) swp(0.12, v * 0.3, 900, 2400, 2, 0.24); break;
      case 'warpSwell':
        tone('sine', 44, 30, 1.5, v * 0.3); tone('sawtooth', 62, 58, 1.4, v * 0.08, 0.1);
        tone('sine', 440, 466, 1.2, v * 0.04, 0.15); noise(1.3, v * 0.12, 0, null, 420);
        swp(0.9, v * 0.14, 300, 1400, 4, 0.1); break;
      case 'knock':
        [0, 0.26, 0.52].forEach(function (d, i) { tone('sine', 94 - i * 6, 52, 0.16, v * 0.5, d); noise(0.08, v * 0.22, d, null, 260); }); break;
      case 'stepFar':
        noise(0.14, v * 0.2, 0, null, 190); tone('sine', 58 * r, 40, 0.14, v * 0.26); noise(0.1, v * 0.08, 0.02, 600); break;
      case 'gasp':
        swp(0.16, v * 0.55, 500, 2400, 1.6, 0); swp(0.32, v * 0.4, 1900, 700, 1.4, 0.12); tone('sine', 210, 130, 0.2, v * 0.12, 0.02); break;
      case 'lockerIn':
        noise(0.16, v * 0.4, 0, 900); tone('square', 260, 180, 0.12, v * 0.16); tone('sawtooth', 170, 90, 0.5, v * 0.12, 0.06); swp(0.4, v * 0.16, 800, 420, 6, 0.08); break;
      case 'battPick':
        tone('triangle', 620, 760, 0.1, v * 0.22); tone('triangle', 760, 1040, 0.16, v * 0.2, 0.09); tone('sine', 120, 90, 0.12, v * 0.16); break;
      case 'paChime':
        tone('sine', 784, 784, 0.9, v * 0.24, 0); tone('sine', 587.3, 587.3, 1.2, v * 0.22, 0.34);
        tone('sine', 1568, 1568, 0.5, v * 0.07, 0.02); noise(0.25, v * 0.07, 0, 2600); break;
      default: return false;
    }
    return true;
  }

  function playFile(name, vol, rate) {
    const url = SFX_FILES[name];
    if (!url || fileErr[name] === true) return false;
    try {
      let arr = filePool[name];
      if (!arr) arr = filePool[name] = [];
      let el = null;
      for (let i = 0; i < arr.length; i++) { if (arr[i].paused || arr[i].ended) { el = arr[i]; break; } }
      if (!el) {
        if (arr.length >= 4) el = arr[0];
        else { el = new Audio(); el.preload = 'auto'; arr.push(el); }
      }
      if (el._sfx !== url) { el._sfx = url; el.src = url; }
      el.volume = Math.max(0, Math.min(1, (vol == null ? 0.6 : vol) * A.master));
      el.playbackRate = Math.max(0.5, Math.min(2, rate || 1));
      try { el.currentTime = 0; } catch (e) {}
      const p = el.play();
      if (p && p.catch) p.catch(function (err) {
        const nm = (err && err.name) || '';
        if (/NotSupported|Abort|Encoding/i.test(nm) && !/NotAllowed/i.test(nm)) fileErr[name] = true;
      });
      return true;
    } catch (e) { return false; }
  }

  A.play = function (name, vol, rate) {
    if (A.muted) return;
    let g = vol == null ? 0.6 : vol;
    // 갑작스러운 스팅어/점프스케어 음향 토글 (과하지 않게)
    if (A.stingerOn === false && (name === 'stinger' || name === 'jumpscare')) g *= 0.12;
    // 1) 절차 합성 파일이 있으면 우선 재생 (아이폰 <audio> 포함)
    if (SFX_FILES[name] && fileErr[name] !== true && (FILE_FIRST[name] || !A.ctx)) {
      if (playFile(name, g, rate)) return;
    }
    // 2) WebAudio 합성
    if (A.ctx && synth(name, vol, rate)) return;
    // 3) 파일 재시도 / Data URI 폴백
    if (SFX_FILES[name] && fileErr[name] !== true) { if (playFile(name, g, rate)) return; }
    if (!DEF[name]) return;
    try {
      const url = dataUrl(name);
      if (!url) return;
      let arr = fbPool[name];
      if (!arr) arr = fbPool[name] = [];
      let el = null;
      for (let i = 0; i < arr.length; i++) { if (arr[i].paused || arr[i].ended) { el = arr[i]; break; } }
      if (!el) { el = new Audio(); el.preload = 'auto'; arr.push(el); }
      el.src = url;
      el.volume = Math.max(0, Math.min(1, (vol == null ? 0.6 : vol) * A.master));
      el.playbackRate = rate || 1;
      el.currentTime = 0;
      const p = el.play();
      if (p && p.catch) p.catch(function () {});
    } catch (e) {}
  };
})();
