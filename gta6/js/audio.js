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
        case 'shotgun':
          if (!ok(name, 0.1)) return;
          noise(t, 0.34, 'lowpass', 2600, 220, 0.85 * v);
          tone(t, 'sawtooth', 150, 38, 0.26, 0.5 * v);
          noise(t, 0.1, 'highpass', 1600, 900, 0.25 * v);
          break;
        case 'bat':
          if (!ok(name, 0.08)) return;
          noise(t, 0.09, 'bandpass', 1200, 420, 0.42 * v);
          tone(t, 'sine', 220, 90, 0.12, 0.4 * v);
          break;
        case 'throw':
          if (!ok(name, 0.1)) return;
          noise(t, 0.16, 'bandpass', 700, 2200, 0.18 * v);
          break;
        case 'bounce':
          noise(t, 0.06, 'bandpass', 900, 500, 0.22 * v);
          tone(t, 'triangle', 180, 120, 0.05, 0.12 * v);
          break;
        case 'door':
          if (!ok(name, 0.15)) return;
          noise(t, 0.09, 'lowpass', 700, 240, 0.34 * v);
          tone(t, 'square', 120, 70, 0.07, 0.16 * v);
          break;
        case 'backfire':
          if (!ok(name, 0.05)) return;
          noise(t, 0.07, 'bandpass', 420, 180, 0.4 * v);
          tone(t, 'square', 90, 55, 0.06, 0.2 * v);
          break;
        case 'grenade':
          if (!ok(name, 0.09)) return;
          noise(t, 1.25, 'lowpass', 700, 45, 1.0 * v);
          tone(t, 'sine', 78, 22, 1.0, 0.85 * v);
          tone(t, 'sawtooth', 46, 18, 0.6, 0.5 * v);
          noise(t, 0.2, 'highpass', 2400, 800, 0.4 * v);
          break;
        case 'scream':
          if (!ok(name, 0.5)) return;
          tone(t, 'sawtooth', 620 + Math.random() * 160, 380, 0.42, 0.1 * v);
          tone(t, 'triangle', 900, 520, 0.35, 0.06 * v, 0.04);
          break;
        case 'step':
          if (!ok(name, 0.16)) return;
          noise(t, 0.06, 'lowpass', 520, 180, 0.12 * v);
          break;
        case 'hitmark':
          if (!ok(name, 0.03)) return;
          tone(t, 'triangle', 1500, 1200, 0.05, 0.12 * v);
          break;
        // ---- 중화기 · 파괴 ----
        case 'lmg':
          if (!ok(name, 0.05)) return;
          noise(t, 0.11, 'bandpass', 2100, 700, 0.62 * v);
          tone(t, 'sawtooth', 155, 48, 0.09, 0.34 * v);
          noise(t, 0.05, 'highpass', 2600, 1200, 0.22 * v);
          break;
        case 'minigun':
          if (!ok(name, 0.028)) return;
          noise(t, 0.055, 'bandpass', 2300, 900, 0.42 * v);
          tone(t, 'square', 170, 70, 0.045, 0.22 * v);
          noise(t, 0.03, 'highpass', 3200, 1500, 0.16 * v);
          break;
        case 'rocket':
          if (!ok(name, 0.1)) return;
          noise(t, 0.62, 'bandpass', 420, 2600, 0.62 * v);
          noise(t, 0.28, 'lowpass', 900, 160, 0.5 * v);
          tone(t, 'sawtooth', 190, 55, 0.4, 0.34 * v);
          break;
        case 'gl':
          if (!ok(name, 0.08)) return;
          noise(t, 0.16, 'lowpass', 900, 220, 0.55 * v);
          tone(t, 'sine', 150, 46, 0.18, 0.46 * v);
          break;
        case 'flame':
          if (!ok(name, 0.07)) return;
          noise(t, 0.22, 'bandpass', 480, 1250, 0.26 * v);
          noise(t, 0.1, 'highpass', 1900, 1100, 0.08 * v);
          break;
        case 'bigboom':
          if (!ok(name, 0.08)) return;
          noise(t, 1.9, 'lowpass', 760, 30, 1.0 * v);
          tone(t, 'sine', 64, 15, 1.5, 0.95 * v);
          tone(t, 'sawtooth', 42, 12, 0.9, 0.55 * v);
          noise(t, 0.34, 'highpass', 2600, 700, 0.45 * v);
          break;
        case 'collapse':
          if (!ok(name, 0.25)) return;
          noise(t, 2.4, 'lowpass', 420, 38, 0.9 * v);
          tone(t, 'sine', 52, 17, 2.0, 0.7 * v);
          noise(t, 0.5, 'bandpass', 700, 220, 0.5 * v);
          noise(t, 0.4, 'bandpass', 520, 160, 0.42 * v, 0.35);
          break;
        case 'crack':
          if (!ok(name, 0.06)) return;
          noise(t, 0.12, 'bandpass', 1400, 500, 0.42 * v);
          tone(t, 'square', 210, 80, 0.08, 0.16 * v);
          break;
        case 'shatter':
          if (!ok(name, 0.08)) return;
          noise(t, 0.28, 'highpass', 2800, 1400, 0.36 * v);
          tone(t, 'triangle', 2100, 1300, 0.14, 0.12 * v);
          tone(t, 'triangle', 2700, 1700, 0.18, 0.1 * v, 0.05);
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
      // 기어 변속 모델: 속도 구간마다 RPM이 올라갔다 꺾이며 변속감을 준다
      const gears = 5;
      const gp = U.clamp(speed01, 0, 1) * gears;
      const gear = Math.min(gears - 1, Math.floor(gp));
      const rpm01 = 0.32 + (gp - gear) * 0.68;
      const fq = 46 + rpm01 * 128 + throttle * 18 + (boost ? 36 : 0);
      engine.g.gain.setTargetAtTime(target * A.sfxVol, tt, 0.08);
      engine.o1.frequency.setTargetAtTime(fq, tt, 0.05);
      engine.o2.frequency.setTargetAtTime(fq * 0.5, tt, 0.05);
      engine.f.frequency.setTargetAtTime(240 + rpm01 * 820 + throttle * 200, tt, 0.07);
    } catch (e) {}
  };

  // ---- 경찰 사이렌 ----
  A.sirenUpdate = function (prox, closing) {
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
      // 도플러: 다가오면 음이 높고, 멀어지면 낮게
      const dop = U.clamp((closing || 0) / 55, -0.22, 0.22);
      siren.o.frequency.setTargetAtTime(760 * (1 + dop), tt, 0.25);
    } catch (e) {}
  };

  // ---- 타이어 스키드음 루프 ----
  let skid = null;
  A.skidUpdate = function (active, intensity) {
    if (!A.ctx || !A.sfxOn || !active) {
      if (skid) { try { skid.g.gain.setTargetAtTime(0.0001, A.ctx.currentTime, 0.08); } catch (e) {} }
      return;
    }
    if (!skid) {
      try {
        const c = A.ctx;
        const src = c.createBufferSource(); src.buffer = noiseBuf; src.loop = true;
        const f = c.createBiquadFilter(); f.type = 'bandpass'; f.frequency.value = 1500; f.Q.value = 1.6;
        const f2 = c.createBiquadFilter(); f2.type = 'highpass'; f2.frequency.value = 700;
        const g = c.createGain(); g.gain.value = 0.0001;
        src.connect(f); f.connect(f2); f2.connect(g); g.connect(c.destination);
        src.start();
        skid = { src, f, g };
      } catch (e) { skid = null; return; }
    }
    try {
      const tt = A.ctx.currentTime;
      const k = U.clamp(intensity == null ? 0.6 : intensity, 0, 1);
      skid.g.gain.setTargetAtTime((0.02 + 0.075 * k) * A.sfxVol, tt, 0.07);
      skid.f.frequency.setTargetAtTime(1100 + k * 1500, tt, 0.1);
    } catch (e) {}
  };

  // ---- 미니건 모터 루프 (스핀업 회전음) ----
  let minigun = null;
  A.minigunUpdate = function (active, spin) {
    if (!A.ctx || !A.sfxOn || !active) {
      if (minigun) { try { minigun.g.gain.setTargetAtTime(0.0001, A.ctx.currentTime, 0.08); } catch (e) {} }
      return;
    }
    if (!minigun) {
      try {
        const c = A.ctx;
        const o = c.createOscillator(); o.type = 'sawtooth'; o.frequency.value = 70;
        const o2 = c.createOscillator(); o2.type = 'square'; o2.frequency.value = 140;
        const f = c.createBiquadFilter(); f.type = 'lowpass'; f.frequency.value = 900;
        const g = c.createGain(); g.gain.value = 0.0001;
        o.connect(f); o2.connect(f); f.connect(g); g.connect(c.destination);
        o.start(); o2.start();
        minigun = { o, o2, f, g };
      } catch (e) { minigun = null; return; }
    }
    try {
      const tt = A.ctx.currentTime;
      const k = U.clamp(spin == null ? 0.5 : spin, 0, 1);
      minigun.g.gain.setTargetAtTime((0.03 + 0.055 * k) * A.sfxVol, tt, 0.05);
      minigun.o.frequency.setTargetAtTime(52 + k * 150, tt, 0.06);
      minigun.o2.frequency.setTargetAtTime(104 + k * 300, tt, 0.06);
      minigun.f.frequency.setTargetAtTime(500 + k * 1500, tt, 0.08);
    } catch (e) {}
  };

  // ---- 경찰 헬기 로터 루프 ----
  let heli = null;
  A.heliUpdate = function (prox, on) {
    if (!A.ctx || !A.sfxOn || !on || prox <= 0.01) {
      if (heli) { try { heli.g.gain.setTargetAtTime(0.0001, A.ctx.currentTime, 0.15); } catch (e) {} }
      return;
    }
    if (!heli) {
      try {
        const c = A.ctx;
        const o = c.createOscillator(); o.type = 'sawtooth'; o.frequency.value = 46;
        const o2 = c.createOscillator(); o2.type = 'square'; o2.frequency.value = 23;
        const lfo = c.createOscillator(); lfo.type = 'sine'; lfo.frequency.value = 13.5;
        const lg = c.createGain(); lg.gain.value = 0.5;
        const g = c.createGain(); g.gain.value = 0.0001;
        const mod = c.createGain(); mod.gain.value = 1;
        o.connect(g); o2.connect(g);
        lfo.connect(lg); lg.connect(mod.gain);
        g.connect(mod); mod.connect(c.destination);
        o.start(); o2.start(); lfo.start();
        heli = { o, o2, lfo, g, mod };
      } catch (e) { heli = null; return; }
    }
    try {
      const tt = A.ctx.currentTime;
      heli.g.gain.setTargetAtTime(Math.min(0.11, 0.02 + prox * 0.09) * A.sfxVol, tt, 0.2);
      heli.o.frequency.setTargetAtTime(44 + prox * 18, tt, 0.3);
      heli.lfo.frequency.setTargetAtTime(12 + prox * 5, tt, 0.4);
    } catch (e) {}
  };

  // ---- GTA 스타일 신스웨이브 라디오 (절차 합성 BGM) ----
  const R = (A.radio = { on: false, vol: 0.3, step: 0, nextT: 0, timer: null, bus: null, station: 0 });
  const STATIONS = (A.STATIONS = [
    { name: 'WAVE 103 · 신스웨이브', bpm: 104, root: 45, chord: [0, 7, 12, 15], lead: [0, 3, 7, 10, 12, 15], vibe: 'warm' },
    { name: 'NEON FM · 다크 신스', bpm: 118, root: 41, chord: [0, 3, 10, 12], lead: [0, 3, 5, 7, 10], vibe: 'dark' }
  ]);
  function mtof(m) { return 440 * Math.pow(2, (m - 69) / 12); }
  function radioNote(t, freq, dur, vol, type, filt) {
    const c = A.ctx;
    const o = c.createOscillator(); o.type = type || 'sawtooth';
    o.frequency.setValueAtTime(freq, t);
    const f = c.createBiquadFilter(); f.type = 'lowpass'; f.frequency.value = filt || 1800; f.Q.value = 3;
    const g = c.createGain();
    g.gain.setValueAtTime(0.0001, t);
    g.gain.linearRampToValueAtTime(vol, t + 0.012);
    g.gain.exponentialRampToValueAtTime(0.0001, t + dur);
    o.connect(f); f.connect(g); g.connect(R.bus);
    o.start(t); o.stop(t + dur + 0.05);
  }
  function radioDrum(t, kind, vol) {
    const c = A.ctx;
    if (kind === 'kick') {
      const o = c.createOscillator(); o.type = 'sine';
      o.frequency.setValueAtTime(120, t);
      o.frequency.exponentialRampToValueAtTime(42, t + 0.13);
      const g = c.createGain();
      g.gain.setValueAtTime(vol, t); g.gain.exponentialRampToValueAtTime(0.0001, t + 0.22);
      o.connect(g); g.connect(R.bus); o.start(t); o.stop(t + 0.26);
    } else {
      const src = c.createBufferSource(); src.buffer = noiseBuf; src.loop = true;
      const f = c.createBiquadFilter(); f.type = 'highpass'; f.frequency.value = kind === 'hat' ? 7000 : 2600;
      const g = c.createGain();
      g.gain.setValueAtTime(vol, t); g.gain.exponentialRampToValueAtTime(0.0001, t + (kind === 'hat' ? 0.045 : 0.2));
      src.connect(f); f.connect(g); g.connect(R.bus);
      src.start(t); src.stop(t + 0.25);
    }
  }
  function radioSchedule() {
    if (!R.on || !A.ctx || !R.bus) return;
    const S2 = STATIONS[R.station % STATIONS.length];
    const spb = 60 / S2.bpm / 4; // 16분음표
    const now = A.ctx.currentTime;
    if (R.nextT < now) R.nextT = now + 0.06;
    while (R.nextT < now + 0.5) {
      const t = R.nextT, s = R.step % 32, bar = Math.floor(R.step / 32) % 4;
      // 베이스
      if (s % 2 === 0) {
        const n = S2.root + (s % 8 === 6 ? 12 : 0) + S2.chord[(s / 8 | 0) % S2.chord.length] * 0;
        radioNote(t, mtof(n), spb * 1.7, 0.11, 'sawtooth', 420);
      }
      // 아르프 리드
      if (s % 2 === 1) {
        const li = (R.step * 3 + bar) % S2.lead.length;
        const n = S2.root + 24 + S2.lead[li];
        radioNote(t, mtof(n), spb * 0.9, 0.035, 'square', 2600);
      }
      // 패드 (4마디 코드)
      if (s === 0) {
        for (const iv of S2.chord) radioNote(t, mtof(S2.root + 12 + iv), spb * 15, 0.028, 'triangle', 900);
      }
      // 드럼
      if (s % 8 === 0) radioDrum(t, 'kick', 0.16);
      if (s % 8 === 4) radioDrum(t, 'snare', 0.09);
      if (s % 2 === 0) radioDrum(t, 'hat', 0.022);
      R.nextT += spb;
      R.step++;
    }
  }
  A.setRadio = function (on) {
    R.on = !!on;
    if (!A.ctx) return R.on;
    if (R.on) {
      if (!R.bus) {
        try {
          R.bus = A.ctx.createGain();
          R.bus.gain.value = R.vol * 0.5;
          R.bus.connect(A.ctx.destination);
        } catch (e) { R.bus = null; return false; }
      }
      R.bus.gain.setTargetAtTime(R.vol * 0.5, A.ctx.currentTime, 0.3);
      R.step = 0; R.nextT = A.ctx.currentTime + 0.1;
      if (!R.timer) R.timer = setInterval(radioSchedule, 180);
    } else if (R.bus) {
      try { R.bus.gain.setTargetAtTime(0.0001, A.ctx.currentTime, 0.2); } catch (e) {}
      if (R.timer) { clearInterval(R.timer); R.timer = null; }
    }
    return R.on;
  };
  A.nextStation = function () {
    R.station = (R.station + 1) % STATIONS.length;
    R.step = 0;
    return STATIONS[R.station].name;
  };

  A.stopLoops = function () {
    A.engineUpdate(false, 0, 0, false);
    A.sirenUpdate(0);
    if (A.skidUpdate) A.skidUpdate(false, 0);
    if (A.heliUpdate) A.heliUpdate(0, false);
    if (A.minigunUpdate) A.minigunUpdate(false, 0);
  };
})();
