/* ════════════════════════════════════════════════════════════════════
   1944 · 통곡의 전선 — audio.js (v2)
   AudioContext 합성 효과음 (외부 파일 0): 중기관총 연사 · 아군 소총/기관총 ·
   포탄 · 폭격기 · 초저음 핵폭발 · 환경음(바람·원격 포성) · UI
   iOS / Pickle WebView 오디오 언락: 첫 제스처(터치/클릭/키) 동기 콜스택에서
   resume() + 1샘플 무음 버퍼 재생, visibilitychange/pageshow/이후 터치마다
   suspended·interrupted 상태면 재시도.
   ════════════════════════════════════════════════════════════════════ */
(function (global) {
  'use strict';
  let ctx = null, master = null, comp = null, noiseBuf = null, silentBuf = null;
  let muted = false;
  let unlocked = false, initTried = false;
  let ambientOn = false, ambNodes = [];
  let events = 0, lastSound = '', lastEventAt = 0;
  let allyShotAt = 0;
  const MASTER_VOL = 0.85;

  function init() {
    if (ctx) return true;
    if (initTried) return !!ctx;
    initTried = true;
    const AC = global.AudioContext || global.webkitAudioContext;
    if (!AC) { console.warn('[audio] AudioContext 미지원 — 소리 없이 진행'); return false; }
    try {
      try { ctx = new AC({ latencyHint: 'interactive' }); } catch (e1) { ctx = new AC(); }
    } catch (e) {
      ctx = null;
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
        if (pr && pr.then) pr.then(function () { if (ctx && ctx.state === 'running') unlocked = true; }).catch(function (e) { console.warn('[audio] resume 실패:', e && e.name ? e.name : e); });
      }
    } catch (e) { console.warn('[audio] resume 예외:', e); }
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

  // 제스처 안에서 동기적으로 호출: init → resume → 무음 1샘플 재생
  function unlock() {
    if (!init()) return false;
    try {
      if (global.navigator && global.navigator.audioSession && global.navigator.audioSession.type !== 'playback') {
        global.navigator.audioSession.type = 'playback';
      }
    } catch (e) {}
    tryResume();
    playSilent();
    if (ctx && ctx.state === 'running') unlocked = true;
    return !!(ctx && ctx.state === 'running');
  }

  // 첫 제스처 + 이후 터치마다 언락 재시도
  function gestureUnlock() { unlock(); }
  ['touchstart', 'touchend', 'pointerdown', 'click', 'keydown'].forEach(function (t) {
    try { global.addEventListener(t, gestureUnlock, { capture: true, passive: true }); } catch (e) {}
  });
  // 잠금 상태 변동(통화·백그라운드 복귀 등) 대응
  ['touchstart', 'touchend'].forEach(function (t) {
    try {
      global.addEventListener(t, function () { if (ctx && ctx.state !== 'running') { tryResume(); playSilent(); } }, { capture: true, passive: true });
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
  }
  function isMuted() { return muted; }
  function ok() {
    if (!ctx || muted) return false;
    if (ctx.state !== 'running') tryResume();
    return true;
  }
  function now() { return ctx.currentTime; }
  function note(name) {
    events++; lastSound = name; lastEventAt = (global.performance && performance.now) ? performance.now() : Date.now();
    if (!ctx) init();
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
    } catch (e) { console.warn('[audio] noise 오류:', e); }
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
    } catch (e) { console.warn('[audio] tone 오류:', e); }
  }

  // ── effects ──
  function shot() {
    note('shot');
    if (!ok()) return;
    const t = now();
    noise(t, 0.075, 'bandpass', 2400, 700, 0.9, 0.42, 0.003);
    tone(t, 0.09, 'triangle', 170, 52, 0.48, 0.003);
  }
  function allyShot() {
    note('allyShot');
    if (!ok()) return;
    const t = now();
    // 아군 소총이 짧은 시간에 몰리지 않도록 45ms 스로틀
    const ms = (global.performance && performance.now) ? performance.now() : Date.now();
    if (ms - allyShotAt < 45) return;
    allyShotAt = ms;
    noise(t, 0.06, 'bandpass', 1900, 620, 1.0, 0.16, 0.003);
    tone(t, 0.07, 'triangle', 150, 60, 0.14, 0.003);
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
    if (!ok()) return;
    const t = now();
    tone(t, 0.05, 'square', 900, 500, 0.11, 0.004);
    tone(t + 0.16, 0.07, 'square', 700, 380, 0.13, 0.004);
    noise(t + 0.16, 0.08, 'highpass', 2400, 1200, 0.7, 0.13, 0.005);
    noise(t + 0.55, 0.12, 'bandpass', 1500, 700, 1.0, 0.15, 0.005);
    tone(t + 0.72, 0.06, 'square', 520, 300, 0.13, 0.004);
  }
  function click() {
    note('click');
    if (!ok()) return;
    const t = now();
    tone(t, 0.045, 'square', 760, 520, 0.09, 0.003);
  }
  function confirmTone() {
    note('confirm');
    if (!ok()) return;
    const t = now();
    tone(t, 0.09, 'sine', 660, 660, 0.22, 0.004);
    tone(t + 0.085, 0.16, 'sine', 990, 990, 0.24, 0.004);
    tone(t + 0.085, 0.16, 'triangle', 1980, 1980, 0.08, 0.004);
  }
  function whistle() {
    note('whistle');
    if (!ok()) return;
    const t = now();
    tone(t, 0.72, 'sine', 1500, 300, 0.055, 0.12);
  }
  function explode(kind, near) {
    note('explode');
    if (!ok()) return;
    const t = now();
    const v = Math.max(0.14, Math.min(1, near == null ? 0.7 : near));
    const big = kind === 'bomb' ? 1.35 : kind === 'arty' ? 1.0 : kind === 'tank' ? 0.85 : 0.7;
    noise(t, 1.25 * big, 'lowpass', 1600, 70, 0.8, 0.9 * v, 0.012);
    noise(t, 0.16, 'highpass', 2600, 700, 0.7, 0.46 * v, 0.004);
    tone(t, 0.55 * big, 'sine', 92, 26, 1.0 * v, 0.01);
    tone(t, 0.2, 'triangle', 240, 50, 0.4 * v, 0.006);
  }
  function tankCannon() {
    note('tankCannon');
    if (!ok()) return;
    const t = now();
    noise(t, 0.7, 'lowpass', 2000, 120, 0.9, 0.68, 0.008);
    tone(t, 0.45, 'sine', 120, 34, 0.78, 0.008);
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
    if (!ok()) return;
    const t = now();
    noise(t, 0.3, 'highpass', 5200, 1800, 0.7, 0.95, 0.004);
    noise(t, 0.5, 'bandpass', 2400, 500, 0.7, 0.6, 0.006);
    tone(t, 6.0, 'sine', 46, 17, 1.2, 0.03);
    tone(t, 4.2, 'triangle', 86, 24, 0.7, 0.02);
    tone(t + 0.25, 5.0, 'sine', 33, 15, 0.9, 0.5);
    noise(t, 7.5, 'lowpass', 140, 45, 0.9, 1.0, 0.08);
    noise(t + 0.5, 4.5, 'lowpass', 420, 60, 0.6, 0.55, 0.5);
    noise(t + 0.7, 3.2, 'bandpass', 480, 90, 0.5, 0.5, 0.9);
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

  function getState() {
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
      session: (function () { try { return global.navigator && global.navigator.audioSession ? global.navigator.audioSession.type : null; } catch (e) { return null; } })()
    };
  }

  global.WAudio = {
    init, unlock, resume, setMuted, isMuted, getState, started: () => !!ctx,
    shot, allyShot, overheat, reload, click, confirmTone, whistle, explode, tankCannon, planePass, nukeBoom,
    waveHorn, alarm, hurt, victory, defeat, killTick, startAmbient, distantBoom, distantBurst
  };
})(window);
