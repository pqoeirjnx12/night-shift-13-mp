/* 플레이타임 : 블루 핸드 — BGM(<audio>) + WebAudio SFX (iPhone 폴백 <audio> 지원) */
(function () {
  const PT = (window.PT = window.PT || {});
  const U = PT.U;
  const A = (PT.Audio = {});

  A.unlocked = false;
  A.muted = false;
  A.master = 0.85;
  A.ctx = null;
  A.bgmEl = null;
  A._bgmOn = false;
  A._bgmLv = 0.42;
  let noiseBuf = null;
  const fallbackPool = {};
  const fallbackUrl = {};
  const fallbackDefs = {
    grab: [0.13, (t, d) => { const f = 720 - 520 * (t / d); return Math.sin(2 * Math.PI * f * t) * Math.pow(1 - t / d, 1.5) * 0.6 + (Math.random() * 2 - 1) * 0.12 * Math.pow(1 - t / d, 2); }],
    zap: [0.28, (t, d) => { const e = Math.pow(1 - t / d, 1.3); return ((Math.random() * 2 - 1) * 0.7 + Math.sin(2 * Math.PI * (140 - 70 * t / d) * t) * 0.45) * e; }],
    wrong: [0.24, (t, d) => { const f = (Math.floor(t * 26) % 2) ? 98 : 122; return Math.sign(Math.sin(2 * Math.PI * f * t)) * 0.25 * Math.pow(1 - t / d, 0.7); }],
    step: [0.09, (t, d) => { const e = Math.pow(1 - t / d, 2.2); return (Math.sin(2 * Math.PI * 68 * t) * 0.55 + (Math.random() * 2 - 1) * 0.3) * e; }],
    scare: [0.95, (t, d) => { const e = Math.pow(1 - t / d, 0.65); const f = 880 - 700 * (t / d); return ((Math.random() * 2 - 1) * 0.75 + Math.sign(Math.sin(2 * Math.PI * f * t)) * 0.35 + Math.sin(2 * Math.PI * 46 * t) * 0.4) * e; }],
    pickup: [0.22, (t, d) => { const f = t < d * 0.45 ? 660 : 990; return Math.sin(2 * Math.PI * f * t) * Math.pow(1 - t / d, 0.8) * 0.5; }],
    socket: [0.36, (t, d) => { const f = 160 + 420 * (t / d); return (Math.sin(2 * Math.PI * f * t) * 0.35 + Math.sin(2 * Math.PI * 58 * t) * 0.45) * Math.pow(1 - t / d, 0.7); }],
    lever: [0.34, (t, d) => { const e = Math.pow(1 - t / d, 1.8); return (Math.sin(2 * Math.PI * 420 * t) * 0.4 + Math.sin(2 * Math.PI * 285 * t) * 0.3 + (Math.random() * 2 - 1) * 0.2) * e; }],
    win: [0.62, (t, d) => { const notes = [523, 659, 784, 1047]; const f = notes[Math.min(3, Math.floor((t / d) * 4))]; return Math.sin(2 * Math.PI * f * t) * 0.42 * Math.pow(1 - (t / d) * 0.55, 1); }],
    growl: [0.75, (t, d) => { const f = 66 - 20 * (t / d); return (Math.sin(2 * Math.PI * f * t) * 0.5 + (Math.random() * 2 - 1) * 0.15) * Math.sin(Math.PI * t / d) * (0.7 + 0.3 * Math.sin(2 * Math.PI * 17 * t)); }],
    heartbeat: [0.34, (t, d) => { const p = t < d * 0.4 ? 1 : 0; const f = p ? 68 : 52; const tt = p ? t : t - d * 0.4; return Math.sin(2 * Math.PI * f * tt) * Math.exp(-tt * 26) * 0.7; }],
    radio: [0.12, (t, d) => Math.sin(2 * Math.PI * (t < d * 0.5 ? 880 : 660) * t) * 0.2 * Math.pow(1 - t / d, 0.5)],
    slam: [0.7, (t, d) => { const e = Math.pow(1 - t / d, 1.6); const boom = Math.sin(2 * Math.PI * (72 - 42 * t) * t) * 0.8; const crash = (Math.random() * 2 - 1) * 0.55 * Math.exp(-t * 9); return (boom + crash) * e; }],
    ventstep: [0.22, (t, d) => { const e = Math.pow(1 - t / d, 2); return (Math.sin(2 * Math.PI * (72 - 26 * t / d) * t) * 0.8 + (Math.random() * 2 - 1) * 0.25 * Math.exp(-t * 20)) * e; }],
    powerdown: [0.9, (t, d) => { const f = 380 * Math.pow(0.12, t / d); return (Math.sin(2 * Math.PI * f * t) * 0.5 + Math.sin(2 * Math.PI * f * 0.5 * t) * 0.3) * Math.pow(1 - t / d, 0.8); }],
    poweron: [0.5, (t, d) => { const f = 60 + 300 * (t / d) * (t / d); return (Math.sin(2 * Math.PI * f * t) * 0.4 + (Math.random() * 2 - 1) * 0.1) * Math.pow(1 - t / d, 0.6); }],
    arc: [0.11, (t, d) => (Math.random() * 2 - 1) * 0.55 * Math.pow(1 - t / d, 1.4) * (Math.sin(2 * Math.PI * 1500 * t) > 0 ? 1 : -1)],
    codeok: [0.22, (t, d) => { const f = t < d * 0.5 ? 660 : 990; return Math.sin(2 * Math.PI * f * t) * 0.45 * Math.pow(1 - t / d, 0.6); }],
    codewrong: [0.3, (t, d) => Math.sign(Math.sin(2 * Math.PI * 86 * t)) * 0.35 * Math.pow(1 - t / d, 0.5)],
    scan: [0.42, (t, d) => { const seq = [740, 988, 1175, 1480]; const f = seq[Math.min(3, Math.floor((t / d) * 4))]; return Math.sin(2 * Math.PI * f * t) * 0.35 * Math.pow(1 - (t / d) * 0.6, 1); }],
    toyroll: [0.13, (t, d) => { const e = Math.pow(1 - t / d, 1.5); return (Math.sin(2 * Math.PI * 96 * t) * 0.3 + (Math.random() * 2 - 1) * 0.25 * (Math.sin(2 * Math.PI * 23 * t) > 0 ? 1 : 0.2)) * e; }],
    breath: [0.34, (t, d) => { const x = t / d; const env = Math.sin(Math.PI * x); return (Math.random() * 2 - 1) * 0.35 * env * env; }],
    stinger: [0.5, (t, d) => { const e = Math.pow(1 - t / d, 1.2); return (Math.sin(2 * Math.PI * 1245 * t) * 0.25 + Math.sin(2 * Math.PI * 1318 * t) * 0.22 + Math.sin(2 * Math.PI * 1661 * t) * 0.18 + (Math.random() * 2 - 1) * 0.15) * e; }],
    vanish: [0.3, (t, d) => { const e = Math.sin(Math.PI * t / d); return (Math.random() * 2 - 1) * 0.3 * e * (1 - t / d); }],
    peek: [0.45, (t, d) => { const e = Math.sin(Math.PI * t / d); return (Math.random() * 2 - 1) * 0.22 * e; }],
    current: [0.5, (t, d) => { const f = 90 + 160 * (t / d); return Math.sin(2 * Math.PI * f * t) * 0.35 * Math.pow(1 - t / d, 0.7) * (0.6 + 0.4 * Math.sin(2 * Math.PI * 24 * t)); }],
    reel: [0.16, (t, d) => { const f = 900 - 520 * (t / d); return (Math.sin(2 * Math.PI * f * t) * 0.35 + (Math.random() * 2 - 1) * 0.1) * Math.pow(1 - t / d, 1.5); }],
    scream: [0.6, (t, d) => { const e = Math.pow(1 - t / d, 1.1); const f = 940 - 520 * (t / d); return (Math.sin(2 * Math.PI * f * t) * 0.42 + Math.sin(2 * Math.PI * f * 1.32 * t) * 0.2 + (Math.random() * 2 - 1) * 0.18) * e; }],
    collapse: [1.5, (t, d) => { const e = Math.pow(1 - t / d, 1.4); const boom = Math.sin(2 * Math.PI * (56 - 34 * t) * t) * 0.75; const crash = (Math.random() * 2 - 1) * 0.5 * Math.exp(-t * 2.6); return (boom + crash) * e; }],
    doll: [0.9, (t, d) => { const f = [1245, 1661, 415][Math.min(2, Math.floor((t / d) * 3))]; return Math.sin(2 * Math.PI * f * t) * 0.26 * Math.pow(1 - (t / d) * 0.6, 1); }],
  };

  function makeDataUrl(name) {
    if (fallbackUrl[name]) return fallbackUrl[name];
    const def = fallbackDefs[name];
    if (!def) return null;
    const [dur, fn] = def;
    const sr = 8000;
    const n = Math.floor(dur * sr);
    let out = '';
    const buf = new ArrayBuffer(44 + n * 2);
    const dv = new DataView(buf);
    const wstr = (o, s) => { for (let i = 0; i < s.length; i++) dv.setUint8(o + i, s.charCodeAt(i)); };
    wstr(0, 'RIFF'); dv.setUint32(4, 36 + n * 2, true); wstr(8, 'WAVEfmt '); dv.setUint32(16, 16, true);
    dv.setUint16(20, 1, true); dv.setUint16(22, 1, true); dv.setUint32(24, sr, true); dv.setUint32(28, sr * 2, true);
    dv.setUint16(32, 2, true); dv.setUint16(34, 16, true); wstr(36, 'data'); dv.setUint32(40, n * 2, true);
    for (let i = 0; i < n; i++) {
      const t = i / sr;
      let v = fn(t, dur);
      v = U.clamp(v, -1, 1);
      dv.setInt16(44 + i * 2, (v * 18000) | 0, true);
    }
    // base64
    const bytes = new Uint8Array(buf);
    let bin = '';
    for (let i = 0; i < bytes.length; i += 0x8000) bin += String.fromCharCode.apply(null, bytes.subarray(i, i + 0x8000));
    fallbackUrl[name] = 'data:audio/wav;base64,' + btoa(bin);
    return fallbackUrl[name];
  }

  A.load = function (prefix) {
    const base = prefix || '';
    if (A.bgmEl) return;
    try {
      A.bgmEl = new Audio(base + 'assets/audio/bgm.m4a');
      A.bgmEl.preload = 'auto';
      A.bgmEl.loop = true;
      A.bgmEl.volume = 0;
    } catch (e) { A.bgmEl = null; }
    A._base = base;
  };

  A.unlock = function () {
    if (A.unlocked) return;
    A.unlocked = true;
    try {
      const AC = window.AudioContext || window.webkitAudioContext;
      if (AC) {
        A.ctx = new AC();
        if (A.ctx.state === 'suspended') A.ctx.resume().catch(() => {});
        // 노이즈 버퍼
        const len = Math.floor(A.ctx.sampleRate * 1.2);
        noiseBuf = A.ctx.createBuffer(1, len, A.ctx.sampleRate);
        const d = noiseBuf.getChannelData(0);
        for (let i = 0; i < len; i++) d[i] = Math.random() * 2 - 1;
      }
    } catch (e) { A.ctx = null; }
    // iPhone <audio> 잠금 해제용 짧은 무음 재생
    try {
      const a = new Audio(makeDataUrl('radio') || '');
      a.muted = true;
      const p = a.play();
      if (p && p.then) p.then(() => { a.pause(); a.muted = false; }).catch(() => { a.muted = false; });
    } catch (e) {}
    if (A._bgmOn) A.bgm(true, !!A._bgmChase);
  };

  A.setMaster = function (v) {
    A.master = U.clamp(v, 0, 1);
    if (A.bgmEl) A.bgmEl.volume = A.muted ? 0 : A.master * A._bgmLv;
    if (chaseMaster && A.ctx) { try { chaseMaster.gain.value = 0.5 * A.master; } catch (e) {} }
  };

  A.toggleMute = function () {
    A.muted = !A.muted;
    A.setMaster(A.master);
    if (A.muted) { if (A.bgmEl) A.bgmEl.pause(); A.chaseMusic(false); }
    else if (A._bgmOn) A.bgm(true, !!A._bgmChase);
    return A.muted;
  };

  A.bgm = function (on, chase) {
    A._bgmOn = !!on;
    A._bgmChase = !!chase;
    // [v3] 추격 음악: 긴박한 스트링/퍼커션 시퀀서 (WebAudio가 있을 때만)
    A.chaseMusic(!!on && !!chase && !A.muted);
    if (!A.bgmEl) return;
    A._bgmLv = chase ? 0.30 : 0.42;
    if (on && !A.muted) {
      A.bgmEl.volume = A.master * A._bgmLv;
      try {
        if (A.bgmEl.paused) {
          const p = A.bgmEl.play();
          if (p && p.catch) p.catch(() => {});
        }
      } catch (e) {}
    } else if (!on) {
      try { A.bgmEl.pause(); } catch (e) {}
    }
  };

  /* ---------- 추격 음악 (절차적 스트링 + 퍼커션) ---------- */
  let chaseTimer = null, chaseMaster = null, chaseOscs = [], chaseStep = 0;
  function scheduleChaseStep(ctx, master, step, spb) {
    if (!master) return;
    const t0 = ctx.currentTime + 0.03;
    const bar = step % 16;
    // 킥
    if (bar % 4 === 0 || bar === 6 || bar === 11 || bar === 14) {
      const o = ctx.createOscillator(), g = ctx.createGain();
      o.type = 'sine'; o.frequency.setValueAtTime(132, t0); o.frequency.exponentialRampToValueAtTime(42, t0 + 0.15);
      g.gain.setValueAtTime(0.0001, t0); g.gain.exponentialRampToValueAtTime(0.8, t0 + 0.008); g.gain.exponentialRampToValueAtTime(0.0001, t0 + 0.17);
      o.connect(g); g.connect(master); o.start(t0); o.stop(t0 + 0.2);
    }
    // 스네어 · 하이햇
    if ((bar % 4 === 2) || bar === 7 || bar === 15 || bar === 13) {
      if (noiseBuf) {
        const s = ctx.createBufferSource(); s.buffer = noiseBuf;
        const f = ctx.createBiquadFilter(); f.type = 'highpass'; f.frequency.value = bar % 4 === 2 ? 1400 : 3200;
        const g = ctx.createGain(); g.gain.setValueAtTime(0.0001, t0);
        g.gain.exponentialRampToValueAtTime(bar % 4 === 2 ? 0.32 : 0.15, t0 + 0.005);
        g.gain.exponentialRampToValueAtTime(0.0001, t0 + (bar % 4 === 2 ? 0.16 : 0.07));
        s.connect(f); f.connect(g); g.connect(master); s.start(t0, Math.random() * 0.4, 0.2);
      }
    }
    // 스타카토 스트링 스탭
    const chords = [[329.6, 392.0, 466.2], [349.2, 415.3, 493.9], [311.1, 370.0, 440.0], [293.7, 349.2, 415.3]];
    if (bar % 2 === 0) {
      const ch = chords[(Math.floor(step / 2)) % chords.length];
      const len = spb * (bar % 4 === 0 ? 1.6 : 0.8);
      for (const f of ch) {
        const o = ctx.createOscillator(); o.type = 'sawtooth'; o.frequency.value = f * 2;
        const fl = ctx.createBiquadFilter(); fl.type = 'lowpass'; fl.frequency.setValueAtTime(2600, t0); fl.frequency.exponentialRampToValueAtTime(600, t0 + len);
        const g = ctx.createGain(); g.gain.setValueAtTime(0.0001, t0); g.gain.exponentialRampToValueAtTime(0.095, t0 + 0.012); g.gain.exponentialRampToValueAtTime(0.0001, t0 + len);
        o.connect(fl); fl.connect(g); g.connect(master); o.start(t0); o.stop(t0 + len + 0.05);
      }
    }
    // 낮은 금관 펄스
    if (bar === 0 || bar === 8) {
      const o = ctx.createOscillator(); o.type = 'sawtooth'; o.frequency.setValueAtTime(82.4, t0); o.frequency.linearRampToValueAtTime(65.4, t0 + spb * 4);
      const fl = ctx.createBiquadFilter(); fl.type = 'lowpass'; fl.frequency.value = 340;
      const g = ctx.createGain(); g.gain.setValueAtTime(0.0001, t0); g.gain.exponentialRampToValueAtTime(0.18, t0 + 0.03); g.gain.exponentialRampToValueAtTime(0.0001, t0 + spb * 5);
      o.connect(fl); fl.connect(g); g.connect(master); o.start(t0); o.stop(t0 + spb * 5.2);
    }
  }
  function chaseStart() {
    if (!A.ctx || chaseTimer) return;
    try {
      const ctx = A.ctx;
      if (ctx.state === 'suspended') ctx.resume().catch(() => {});
      const master = ctx.createGain();
      master.gain.setValueAtTime(0.0001, ctx.currentTime);
      master.gain.exponentialRampToValueAtTime(0.5 * A.master, ctx.currentTime + 0.25);
      master.connect(ctx.destination);
      chaseMaster = master;
      // 높은 현악기 트레몰로
      const trem = ctx.createGain(); trem.gain.value = 0.045;
      const lfo = ctx.createOscillator(); lfo.frequency.value = 11.5;
      const lfoG = ctx.createGain(); lfoG.gain.value = 0.034;
      lfo.connect(lfoG); lfoG.connect(trem.gain); lfo.start();
      const bp = ctx.createBiquadFilter(); bp.type = 'bandpass'; bp.frequency.value = 1600; bp.Q.value = 1.2;
      trem.connect(bp); bp.connect(master);
      chaseOscs.push(lfo);
      for (const f of [987.8, 1046.5]) {
        const o = ctx.createOscillator(); o.type = 'sawtooth'; o.frequency.value = f; o.connect(trem); o.start();
        chaseOscs.push(o);
      }
      const spb = 60 / 156 / 2;
      chaseStep = 0;
      scheduleChaseStep(ctx, master, chaseStep++, spb);
      chaseTimer = setInterval(() => {
        if (!A.ctx || A.muted) return;
        try { scheduleChaseStep(A.ctx, chaseMaster, chaseStep++, spb); } catch (e) {}
      }, spb * 1000);
    } catch (e) {}
  }
  function chaseStop() {
    if (chaseTimer) { clearInterval(chaseTimer); chaseTimer = null; }
    for (const o of chaseOscs) { try { o.stop(); } catch (e) {} }
    chaseOscs = [];
    if (chaseMaster) {
      const m = chaseMaster; chaseMaster = null;
      try { if (A.ctx) { m.gain.cancelScheduledValues(A.ctx.currentTime); m.gain.setValueAtTime(m.gain.value || 0.3, A.ctx.currentTime); m.gain.exponentialRampToValueAtTime(0.0001, A.ctx.currentTime + 0.22); } } catch (e) {}
      setTimeout(() => { try { m.disconnect(); } catch (e) {} }, 400);
    }
  }
  A.chaseMusic = function (on) { if (on) chaseStart(); else chaseStop(); };

  /* ---------- WebAudio 합성 ---------- */
  function tone(type, f1, f2, dur, vol, delay, dest) {
    const ctx = A.ctx;
    if (!ctx) return;
    try {
      const t0 = ctx.currentTime + (delay || 0);
      const o = ctx.createOscillator();
      const g = ctx.createGain();
      o.type = type;
      o.frequency.setValueAtTime(Math.max(20, f1), t0);
      if (f2 && f2 !== f1) o.frequency.exponentialRampToValueAtTime(Math.max(20, f2), t0 + dur);
      g.gain.setValueAtTime(0.0001, t0);
      g.gain.exponentialRampToValueAtTime(Math.max(0.0002, vol), t0 + 0.012);
      g.gain.exponentialRampToValueAtTime(0.0001, t0 + dur);
      o.connect(g);
      if (dest) g.connect(dest); else g.connect(ctx.destination);
      o.start(t0); o.stop(t0 + dur + 0.02);
    } catch (e) {}
  }
  function noise(dur, vol, delay, hp, lp, dest) {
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
      s.connect(f); f.connect(g);
      if (dest) g.connect(dest); else g.connect(ctx.destination);
      s.start(t0, Math.random() * 0.5, dur + 0.03);
    } catch (e) {}
  }

  function playSynth(name, vol, rate) {
    if (!A.ctx) return false;
    const v = U.clamp(vol == null ? 0.6 : vol, 0, 1.5) * A.master;
    const r = rate || 1;
    try {
      if (A.ctx.state === 'suspended') A.ctx.resume().catch(() => {});
    } catch (e) {}
    switch (name) {
      case 'grab': noise(0.12, v * 0.4, 0, null, 1600); tone('sawtooth', 720 * r, 200 * r, 0.14, v * 0.25); break;
      case 'retract': tone('triangle', 240 * r, 640 * r, 0.13, v * 0.22); noise(0.08, v * 0.12, 0, null, 1200); break;
      case 'grab_hold': tone('square', 180 * r, 95 * r, 0.08, v * 0.25); noise(0.1, v * 0.35, 0, null, 900); break;
      case 'zap': noise(0.26, v * 0.45, 0, 1300); tone('sawtooth', 170 * r, 65 * r, 0.24, v * 0.28); tone('square', 880 * r, 1240 * r, 0.12, v * 0.12, 0.03); noise(0.2, v * 0.3, 0.12, 900); break;
      case 'wrong': tone('square', 120 * r, 96 * r, 0.12, v * 0.2); tone('square', 96 * r, 120 * r, 0.12, v * 0.2, 0.13); break;
      case 'step': noise(0.07, v * 0.3, 0, null, 220 * r); tone('sine', 68 * r, 44 * r, 0.08, v * 0.3); break;
      case 'growl': tone('sawtooth', 70 * r, 46 * r, 0.8, v * 0.3); tone('square', 46 * r, 38 * r, 0.9, v * 0.16, 0.05); noise(0.7, v * 0.1, 0, null, 320); break;
      case 'scare':
        noise(1.0, v * 0.65, 0, 900); noise(0.7, v * 0.5, 0, 1500);
        tone('sawtooth', 880 * r, 130 * r, 0.9, v * 0.32); tone('sawtooth', 932 * r, 150 * r, 0.9, v * 0.26, 0.02);
        tone('square', 440 * r, 90 * r, 0.8, v * 0.2, 0.04); tone('sine', 52 * r, 32 * r, 1.0, v * 0.6);
        break;
      case 'pickup': tone('sine', 660, 660, 0.1, v * 0.25); tone('sine', 990, 990, 0.16, v * 0.25, 0.09); break;
      case 'socket': tone('sine', 120, 62, 0.12, v * 0.45); tone('sawtooth', 180, 520, 0.34, v * 0.2, 0.05); noise(0.12, v * 0.25, 0, null, 1000); break;
      case 'lever': tone('square', 420, 210, 0.2, v * 0.18); tone('triangle', 285, 190, 0.3, v * 0.25, 0.03); noise(0.2, v * 0.28, 0, 1200); break;
      case 'shutter': noise(1.25, v * 0.35, 0, null, 180); tone('sawtooth', 48, 36, 1.25, v * 0.3); tone('square', 220, 190, 0.08, v * 0.14, 0); tone('square', 220, 190, 0.08, v * 0.14, 0.16); break;
      case 'win': [523, 659, 784, 1047].forEach((f, i) => tone('triangle', f, f, 0.22, v * 0.26, i * 0.13)); tone('sine', 262, 262, 0.9, v * 0.2, 0); break;
      case 'radio': noise(0.06, v * 0.3, 0, 1800); tone('square', 880, 880, 0.05, v * 0.12, 0.02); tone('square', 660, 660, 0.06, v * 0.12, 0.08); break;
      case 'heartbeat': tone('sine', 66, 40, 0.12, v * 0.46); tone('sine', 52, 34, 0.14, v * 0.34, 0.14); break;
      case 'alarm': for (let i = 0; i < 2; i++) { tone('sawtooth', 440, 440, 0.28, v * 0.12, i * 0.6); tone('sawtooth', 330, 330, 0.28, v * 0.12, i * 0.6 + 0.3); } break;
      case 'glass': noise(0.18, v * 0.5, 0, 2200); break;
      case 'battery': [392, 523, 659].forEach((f, i) => tone('sine', f, f, 0.1, v * 0.22, i * 0.06)); break;
      case 'slam':
        noise(0.55, v * 0.55, 0, null, 180); noise(0.3, v * 0.42, 0, 1100);
        tone('sine', 78 * r, 30 * r, 0.55, v * 0.72); tone('square', 190 * r, 60 * r, 0.22, v * 0.16);
        noise(0.25, v * 0.3, 0.12, 1500); noise(0.3, v * 0.26, 0.2, null, 240);
        break;
      case 'ventstep': noise(0.11, v * 0.5, 0, null, 240); tone('sine', 72 * r, 34 * r, 0.16, v * 0.72); break;
      case 'powerdown': tone('sawtooth', 420 * r, 42, 0.9, v * 0.32); tone('square', 210 * r, 30, 0.95, v * 0.22, 0.02); noise(0.4, v * 0.24, 0, null, 400); break;
      case 'poweron': tone('sine', 60, 320, 0.45, v * 0.3); tone('sawtooth', 110, 220, 0.4, v * 0.14, 0.05); break;
      case 'arc': noise(0.07, v * 0.55, 0, 1800); tone('square', 1400 * r, 620 * r, 0.06, v * 0.12); break;
      case 'codeok': tone('sine', 660, 660, 0.08, v * 0.3); tone('sine', 990, 990, 0.12, v * 0.3, 0.08); break;
      case 'codewrong': tone('square', 96, 80, 0.12, v * 0.28); tone('square', 80, 96, 0.14, v * 0.28, 0.13); break;
      case 'scan': [740, 988, 1175, 1480].forEach((f, i) => tone('square', f, f, 0.07, v * 0.16, i * 0.085)); noise(0.3, v * 0.08, 0, 2400); break;
      case 'toyroll': noise(0.1, v * 0.35, 0, null, 900); tone('square', 110 * r, 78 * r, 0.07, v * 0.12); break;
      case 'breath': noise(0.34, v * 0.34, 0, null, 520 * r); noise(0.2, v * 0.18, 0.02, 700); break;
      case 'stinger':
        tone('sawtooth', 1245 * r, 1245 * r, 0.45, v * 0.12); tone('sawtooth', 1318 * r, 1318 * r, 0.45, v * 0.11, 0.01);
        tone('sawtooth', 1661 * r, 1661 * r, 0.4, v * 0.09, 0.02); noise(0.35, v * 0.22, 0, 1800); tone('sine', 55, 32, 0.5, v * 0.5);
        break;
      case 'vanish': noise(0.28, v * 0.3, 0, null, 700); tone('sine', 420, 90, 0.26, v * 0.12); break;
      case 'peek': noise(0.45, v * 0.22, 0, null, 320); tone('sine', 58, 44, 0.4, v * 0.16, 0.05); break;
      case 'current': tone('sawtooth', 90, 250, 0.5, v * 0.22); tone('square', 45, 125, 0.5, v * 0.14, 0.03); noise(0.45, v * 0.22, 0, 900); break;
      case 'reel': tone('triangle', 880 * r, 420 * r, 0.14, v * 0.22); noise(0.1, v * 0.16, 0, 1400); break;
      case 'scream':
        // AI 동료가 붙잡히는 비명
        tone('sawtooth', 900 * r, 380 * r, 0.55, v * 0.22);
        tone('sawtooth', 1180 * r, 520 * r, 0.5, v * 0.18, 0.04);
        noise(0.55, v * 0.3, 0, 1500);
        tone('square', 240 * r, 120 * r, 0.4, v * 0.16, 0.1);
        break;
      case 'collapse':
        // 다리 붕괴 · 심연으로 추락
        noise(1.5, v * 0.55, 0, null, 220);
        noise(0.9, v * 0.4, 0.12, 900);
        tone('sine', 62 * r, 26 * r, 1.4, v * 0.7);
        tone('sawtooth', 150 * r, 40 * r, 1.1, v * 0.22, 0.08);
        noise(0.7, v * 0.3, 0.6, null, 320);
        break;
      case 'doll':
        // 유리 케이스 속 인형이 눈을 뜨는 소리
        tone('sine', 1245, 1245, 0.5, v * 0.16);
        tone('sine', 1661, 1661, 0.5, v * 0.12, 0.06);
        tone('triangle', 415, 415, 0.9, v * 0.12, 0.02);
        noise(0.4, v * 0.1, 0, 2400);
        break;
      default: tone('sine', 440, 220, 0.1, v * 0.18); break;
    }
    return true;
  }

  A.play = function (name, vol, rate) {
    if (A.muted) return;
    if (A.ctx) { if (playSynth(name, vol, rate)) return; }
    // WebAudio 불가 환경: <audio> 데이터 URI 폴백
    if (!fallbackDefs[name]) return;
    try {
      const url = makeDataUrl(name);
      if (!url) return;
      let arr = fallbackPool[name];
      if (!arr) arr = fallbackPool[name] = [];
      const el = arr.find((e) => e.paused || e.ended) || arr[0] || new Audio();
      if (!arr.includes(el)) { arr.push(el); el.preload = 'auto'; }
      el.src = url;
      el.volume = U.clamp((vol == null ? 0.6 : vol) * A.master, 0, 1);
      el.playbackRate = rate || 1;
      el.currentTime = 0;
      const p = el.play();
      if (p && p.catch) p.catch(() => {});
    } catch (e) {}
  };

  A.loop = function (name, vol, on) {
    if (on) A.play(name, vol, 1);
  };
})();
