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
    if (A._bgmOn) A.bgm(true);
  };

  A.setMaster = function (v) {
    A.master = U.clamp(v, 0, 1);
    if (A.bgmEl) A.bgmEl.volume = A.muted ? 0 : A.master * A._bgmLv;
  };

  A.toggleMute = function () {
    A.muted = !A.muted;
    A.setMaster(A.master);
    if (A.muted) { if (A.bgmEl) A.bgmEl.pause(); }
    else if (A._bgmOn) A.bgm(true);
    return A.muted;
  };

  A.bgm = function (on, chase) {
    A._bgmOn = !!on;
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
      case 'radio': tone('square', 880, 880, 0.05, v * 0.12); tone('square', 660, 660, 0.06, v * 0.12, 0.06); break;
      case 'heartbeat': tone('sine', 66, 40, 0.12, v * 0.46); tone('sine', 52, 34, 0.14, v * 0.34, 0.14); break;
      case 'alarm': for (let i = 0; i < 2; i++) { tone('sawtooth', 440, 440, 0.28, v * 0.12, i * 0.6); tone('sawtooth', 330, 330, 0.28, v * 0.12, i * 0.6 + 0.3); } break;
      case 'glass': noise(0.18, v * 0.5, 0, 2200); break;
      case 'battery': [392, 523, 659].forEach((f, i) => tone('sine', f, f, 0.1, v * 0.22, i * 0.06)); break;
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
