/* 바이스 6 : 레오니다 — 오디오 (BGM <audio> + WebAudio 합성 SFX/엔진/사이렌) */
(function () {
  const VC6 = window.VC6;
  const U = VC6.U;
  const A = (VC6.Audio = {});
  A.musicOn = true;
  A.sfxOn = true;
  A.musicVol = 0.5;
  A.sfxVol = 0.6;
  A.ctx = null;
  A.bgm = null;
  let noiseBuf = null;
  let lastAt = {};
  let engine = null;
  let siren = null;

  A.init = function () {
    A.bgm = document.getElementById('bgm');
    if (A.bgm) {
      A.bgm.loop = true;
      A.bgm.volume = A.musicOn ? A.musicVol : 0;
      A.bgm.addEventListener('error', () => {});
    }
  };

  function AC() {
    return window.AudioContext || window.webkitAudioContext || null;
  }
  A.hasCtx = function () {
    return !!AC();
  };

  A.unlock = function () {
    const Ctor = AC();
    if (Ctor && !A.ctx) {
      try {
        A.ctx = new Ctor();
        noiseBuf = A.ctx.createBuffer(1, Math.floor(A.ctx.sampleRate * 1.2), A.ctx.sampleRate);
        const d = noiseBuf.getChannelData(0);
        for (let i = 0; i < d.length; i++) d[i] = Math.random() * 2 - 1;
      } catch (e) { A.ctx = null; }
    }
    if (A.ctx && A.ctx.state === 'suspended') { try { A.ctx.resume(); } catch (e) {} }
    if (A.bgm && A.musicOn) {
      A.bgm.volume = A.musicVol;
      try {
        const p = A.bgm.play();
        if (p && p.catch) p.catch(() => {});
      } catch (e) {}
    }
  };

  A.setMusic = function (on) {
    A.musicOn = on;
    if (A.bgm) {
      if (on) {
        A.bgm.volume = A.musicVol;
        try { const p = A.bgm.play(); if (p && p.catch) p.catch(() => {}); } catch (e) {}
      } else {
        try { A.bgm.pause(); } catch (e) {}
      }
    }
  };
  A.setMusicVol = function (v) {
    A.musicVol = U.clamp(v, 0, 1);
    if (A.bgm && A.musicOn) A.bgm.volume = A.musicVol;
  };
  A.setSfxVol = function (v) {
    A.sfxVol = U.clamp(v, 0, 1);
  };

  function now() {
    return A.ctx ? A.ctx.currentTime : 0;
  }
  function ok(name, gap) {
    if (!A.sfxOn || !A.ctx) return false;
    const t = now();
    if (lastAt[name] && t - lastAt[name] < (gap || 0.035)) return false;
    lastAt[name] = t;
    return true;
  }
  function env(g, t, a, peak, d, end) {
    g.gain.setValueAtTime(0.0001, t);
    g.gain.linearRampToValueAtTime(peak, t + a);
    g.gain.exponentialRampToValueAtTime(Math.max(0.0001, end || 0.0001), t + a + d);
  }
  function noise(t, dur, filterType, f0, f1, vol) {
    const ctx = A.ctx;
    const src = ctx.createBufferSource();
    src.buffer = noiseBuf;
    src.loop = true;
    const flt = ctx.createBiquadFilter();
    flt.type = filterType || 'lowpass';
    flt.frequency.setValueAtTime(f0, t);
    if (f1 && f1 !== f0) flt.frequency.exponentialRampToValueAtTime(f1, t + dur);
    const g = ctx.createGain();
    env(g, t, 0.004, vol * A.sfxVol, dur, 0.0001);
    src.connect(flt); flt.connect(g); g.connect(ctx.destination);
    src.start(t); src.stop(t + dur + 0.05);
  }
  function tone(t, type, f0, f1, dur, vol, delay) {
    const ctx = A.ctx;
    const o = ctx.createOscillator();
    o.type = type || 'sine';
    const tt = t + (delay || 0);
    o.frequency.setValueAtTime(f0, tt);
    if (f1 && f1 !== f0) o.frequency.exponentialRampToValueAtTime(Math.max(20, f1), tt + dur);
    const g = ctx.createGain();
    env(g, tt, 0.006, vol * A.sfxVol, dur, 0.0001);
    o.connect(g); g.connect(ctx.destination);
    o.start(tt); o.stop(tt + dur + 0.05);
  }

  A.play = function (name, opt) {
    if (!A.ctx || !A.sfxOn) return;
    try {
      const t = now();
      opt = opt || {};
      const v = opt.vol != null ? opt.vol : 1;
      switch (name) {
        case 'pistol':
          if (!ok(name)) return;
          noise(t, 0.16, 'lowpass', 3200, 500, 0.55 * v);
          tone(t, 'triangle', 180, 50, 0.14, 0.35 * v);
          break;
        case 'smg':
          if (!ok(name, 0.055)) return;
          noise(t, 0.09, 'bandpass', 2400, 900, 0.38 * v);
          tone(t, 'square', 150, 60, 0.07, 0.22 * v);
          break;
        case 'rifle':
          if (!ok(name)) return;
          noise(t, 0.28, 'lowpass', 4200, 300, 0.7 * v);
          tone(t, 'sawtooth', 130, 34, 0.22, 0.4 * v);
          break;
        case 'fist':
          if (!ok(name, 0.08)) return;
          noise(t, 0.07, 'lowpass', 600, 200, 0.3 * v);
          tone(t, 'sine', 110, 55, 0.08, 0.3 * v);
          break;
        case 'hit':
          if (!ok(name, 0.03)) return;
          noise(t, 0.05, 'highpass', 1500, 800, 0.25 * v);
          break;
        case 'explosion':
          if (!ok(name, 0.1)) return;
          noise(t, 1.05, 'lowpass', 900, 60, 0.95 * v);
          tone(t, 'sine', 90, 26, 0.85, 0.8 * v);
          tone(t, 'sawtooth', 55, 20, 0.5, 0.45 * v);
          break;
        case 'crash':
          if (!ok(name, 0.12)) return;
          noise(t, 0.18, 'bandpass', 900, 300, 0.5 * v);
          tone(t, 'square', 240, 70, 0.1, 0.2 * v);
          break;
        case 'cash':
          if (!ok(name, 0.08)) return;
          tone(t, 'triangle', 880, 880, 0.1, 0.35 * v);
          tone(t, 'triangle', 1320, 1320, 0.16, 0.35 * v, 0.07);
          break;
        case 'pickup':
          if (!ok(name, 0.05)) return;
          tone(t, 'triangle', 1200, 1800, 0.09, 0.3 * v);
          break;
        case 'star':
          if (!ok(name, 0.3)) return;
          tone(t, 'square', 660, 660, 0.16, 0.28 * v);
          tone(t, 'square', 440, 440, 0.22, 0.28 * v, 0.13);
          break;
        case 'click':
          tone(t, 'triangle', 720, 520, 0.05, 0.25 * v);
          break;
        case 'jump':
          tone(t, 'sine', 260, 520, 0.13, 0.18 * v);
          break;
        case 'reload':
          if (!ok(name, 0.1)) return;
          noise(t, 0.04, 'highpass', 2600, 1800, 0.2 * v);
          noise(t, 0.05, 'highpass', 2000, 1400, 0.2 * v);
          tone(t, 'square', 900, 900, 0.03, 0.1 * v, 0.14);
          break;
        case 'hurt':
          if (!ok(name, 0.15)) return;
          tone(t, 'sawtooth', 220, 90, 0.16, 0.3 * v);
          break;
        case 'splash':
          if (!ok(name, 0.2)) return;
          noise(t, 0.4, 'lowpass', 1600, 300, 0.4 * v);
          break;
        case 'horn':
          if (!ok(name, 0.3)) return;
          tone(t, 'square', 392, 392, 0.3, 0.16 * v);
          tone(t, 'square', 494, 494, 0.3, 0.14 * v);
          break;
      }
    } catch (e) {}
  };

  // ---- 엔진음 루프 ----
  A.engineStart = function () {
    if (!A.ctx || engine) return;
    try {
      const c = A.ctx;
      const o1 = c.createOscillator(); o1.type = 'sawtooth'; o1.frequency.value = 55;
      const o2 = c.createOscillator(); o2.type = 'square'; o2.frequency.value = 27;
      const f = c.createBiquadFilter(); f.type = 'lowpass'; f.frequency.value = 320;
      const g = c.createGain(); g.gain.value = 0.0001;
      o1.connect(f); o2.connect(f); f.connect(g); g.connect(c.destination);
      o1.start(); o2.start();
      engine = { o1, o2, f, g };
    } catch (e) { engine = null; }
  };
  A.engineUpdate = function (active, speed01, throttle, boost) {
    if (!engine) { if (active) A.engineStart(); if (!engine) return; }
    try {
      const c = A.ctx;
      const tt = c.currentTime;
      const target = active ? (0.035 + 0.05 * Math.min(1, speed01 + throttle * 0.3)) * (boost ? 1.3 : 1) : 0.0001;
      const fq = 48 + speed01 * 130 + throttle * 26 + (boost ? 40 : 0);
      engine.g.gain.setTargetAtTime(target * A.sfxVol, tt, 0.08);
      engine.o1.frequency.setTargetAtTime(fq, tt, 0.06);
      engine.o2.frequency.setTargetAtTime(fq * 0.5, tt, 0.06);
      engine.f.frequency.setTargetAtTime(260 + speed01 * 760 + throttle * 200, tt, 0.08);
    } catch (e) {}
  };

  // ---- 경찰 사이렌 ----
  A.sirenUpdate = function (prox) {
    // prox 0..1 (가까울수록 1)
    if (!A.ctx || !A.sfxOn) { if (siren && siren.g) { try { siren.g.gain.setTargetAtTime(0.0001, A.ctx.currentTime, 0.1); } catch (e) {} } return; }
    if (!siren) {
      try {
        const c = A.ctx;
        const o = c.createOscillator(); o.type = 'triangle'; o.frequency.value = 760;
        const lfo = c.createOscillator(); lfo.type = 'sine'; lfo.frequency.value = 1.9;
        const lg = c.createGain(); lg.gain.value = 210;
        lfo.connect(lg); lg.connect(o.frequency);
        const f = c.createBiquadFilter(); f.type = 'bandpass'; f.frequency.value = 850; f.Q.value = 0.8;
        const g = c.createGain(); g.gain.value = 0.0001;
        o.connect(f); f.connect(g); g.connect(c.destination);
        o.start(); lfo.start();
        siren = { o, lfo, f, g };
      } catch (e) { siren = null; return; }
    }
    try {
      const tt = A.ctx.currentTime;
      const target = prox > 0.02 ? Math.min(0.16, 0.02 + prox * 0.13) * A.sfxVol : 0.0001;
      siren.g.gain.setTargetAtTime(target, tt, 0.18);
    } catch (e) {}
  };

  A.stopLoops = function () {
    A.engineUpdate(false, 0, 0, false);
    A.sirenUpdate(0);
  };
})();
