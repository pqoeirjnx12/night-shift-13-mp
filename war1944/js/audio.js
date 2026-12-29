/* ════════════════════════════════════════════════════════════════════
   1944 · 통곡의 전선 — audio.js
   AudioContext 합성 효과음 (외부 파일 0): 중기관총 연사 · 포탄 · 폭격기 ·
   초저음 핵폭발 · 환경음(바람·원격 포성) · UI
   ════════════════════════════════════════════════════════════════════ */
(function (global) {
  'use strict';
  let ctx = null, master = null, noiseBuf = null;
  let muted = false;
  let ambientOn = false, ambNodes = [];
  const MASTER_VOL = 0.6;

  function init() {
    if (ctx) return true;
    const AC = global.AudioContext || global.webkitAudioContext;
    if (!AC) return false;
    try { ctx = new AC(); } catch (e) { ctx = null; return false; }
    master = ctx.createGain();
    master.gain.value = muted ? 0 : MASTER_VOL;
    master.connect(ctx.destination);
    // 2s white noise buffer
    const len = Math.floor(ctx.sampleRate * 2);
    noiseBuf = ctx.createBuffer(1, len, ctx.sampleRate);
    const d = noiseBuf.getChannelData(0);
    for (let i = 0; i < len; i++) d[i] = Math.random() * 2 - 1;
    return true;
  }
  function resume() {
    if (!ctx) return;
    if (ctx.state === 'suspended') { try { ctx.resume(); } catch (e) {} }
  }
  function setMuted(m) {
    muted = !!m;
    if (master) master.gain.setTargetAtTime(muted ? 0 : MASTER_VOL, ctx.currentTime, 0.02);
  }
  function isMuted() { return muted; }
  function ok() { return !!ctx && !muted && ctx.state === 'running'; }
  function now() { return ctx.currentTime; }

  // ── building blocks ──
  function noise(t0, dur, type, f0, f1, q, peak, attack, curve) {
    if (!ok()) return;
    const src = ctx.createBufferSource();
    src.buffer = noiseBuf; src.loop = true;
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
  }
  function tone(t0, dur, type, f0, f1, peak, attack) {
    if (!ok()) return;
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
  }

  // ── effects ──
  function shot() {
    if (!ok()) return;
    const t = now();
    noise(t, 0.07, 'bandpass', 2400, 700, 0.9, 0.30, 0.003);
    tone(t, 0.085, 'triangle', 170, 52, 0.34, 0.003);
  }
  function overheat() {
    if (!ok()) return;
    const t = now();
    noise(t, 0.85, 'highpass', 3800, 1500, 0.6, 0.28, 0.04);
    noise(t, 0.5, 'bandpass', 600, 250, 1.0, 0.12, 0.05);
  }
  function reload() {
    if (!ok()) return;
    const t = now();
    tone(t, 0.05, 'square', 900, 500, 0.10, 0.004);
    tone(t + 0.16, 0.07, 'square', 700, 380, 0.12, 0.004);
    noise(t + 0.16, 0.08, 'highpass', 2400, 1200, 0.7, 0.12, 0.005);
    noise(t + 0.55, 0.12, 'bandpass', 1500, 700, 1.0, 0.14, 0.005);
    tone(t + 0.72, 0.06, 'square', 520, 300, 0.12, 0.004);
  }
  function click() {
    if (!ok()) return;
    const t = now();
    tone(t, 0.04, 'square', 760, 520, 0.07, 0.003);
  }
  function whistle() {
    if (!ok()) return;
    const t = now();
    tone(t, 0.72, 'sine', 1500, 300, 0.045, 0.12);
  }
  function explode(kind, near) {
    if (!ok()) return;
    const t = now();
    const v = Math.max(0.12, Math.min(1, near == null ? 0.7 : near));
    const big = kind === 'bomb' ? 1.35 : kind === 'arty' ? 1.0 : kind === 'tank' ? 0.85 : 0.7;
    noise(t, 1.25 * big, 'lowpass', 1600, 70, 0.8, 0.85 * v, 0.012);
    noise(t, 0.16, 'highpass', 2600, 700, 0.7, 0.42 * v, 0.004);
    tone(t, 0.55 * big, 'sine', 92, 26, 0.95 * v, 0.01);
    tone(t, 0.2, 'triangle', 240, 50, 0.35 * v, 0.006);
  }
  function tankCannon() {
    if (!ok()) return;
    const t = now();
    noise(t, 0.7, 'lowpass', 2000, 120, 0.9, 0.6, 0.008);
    tone(t, 0.45, 'sine', 120, 34, 0.7, 0.008);
  }
  function planePass(dur, vol) {
    if (!ok()) return;
    const t = now(), d = dur || 3.2, v = vol == null ? 0.5 : vol;
    const src = ctx.createBufferSource(); src.buffer = noiseBuf; src.loop = true;
    const flt = ctx.createBiquadFilter(); flt.type = 'lowpass'; flt.frequency.value = 320; flt.Q.value = 1.2;
    const g = ctx.createGain();
    g.gain.setValueAtTime(0.0001, t);
    g.gain.exponentialRampToValueAtTime(v, t + d * 0.45);
    g.gain.exponentialRampToValueAtTime(0.0001, t + d);
    src.connect(flt); flt.connect(g); g.connect(master);
    src.start(t); src.stop(t + d + 0.1);
    // engine drone
    for (let i = 0; i < 2; i++) {
      const o = ctx.createOscillator(); o.type = 'sawtooth';
      const f = i ? 63 : 94;
      o.frequency.setValueAtTime(f, t);
      o.frequency.linearRampToValueAtTime(f * 1.06, t + d * 0.5);
      o.frequency.linearRampToValueAtTime(f * 0.94, t + d);
      const of = ctx.createBiquadFilter(); of.type = 'lowpass'; of.frequency.value = 260;
      const og = ctx.createGain();
      og.gain.setValueAtTime(0.0001, t);
      og.gain.exponentialRampToValueAtTime(0.14 * v, t + d * 0.45);
      og.gain.exponentialRampToValueAtTime(0.0001, t + d);
      o.connect(of); of.connect(og); og.connect(master);
      o.start(t); o.stop(t + d + 0.1);
    }
  }
  function nukeBoom() {
    if (!ok()) return;
    const t = now();
    // flash crack
    noise(t, 0.3, 'highpass', 5200, 1800, 0.7, 0.95, 0.004);
    noise(t, 0.5, 'bandpass', 2400, 500, 0.7, 0.6, 0.006);
    // sub bass
    tone(t, 6.0, 'sine', 46, 17, 1.2, 0.03);
    tone(t, 4.2, 'triangle', 86, 24, 0.7, 0.02);
    tone(t + 0.25, 5.0, 'sine', 33, 15, 0.9, 0.5);
    // long rumble
    noise(t, 7.5, 'lowpass', 140, 45, 0.9, 1.0, 0.08);
    noise(t + 0.5, 4.5, 'lowpass', 420, 60, 0.6, 0.55, 0.5);
    // delayed shock front wind
    noise(t + 0.7, 3.2, 'bandpass', 480, 90, 0.5, 0.5, 0.9);
  }
  function waveHorn() {
    if (!ok()) return;
    const t = now();
    tone(t, 0.9, 'sawtooth', 98, 104, 0.085, 0.08);
    tone(t, 0.9, 'sawtooth', 147, 150, 0.06, 0.08);
    noise(t, 0.9, 'lowpass', 400, 140, 0.6, 0.15, 0.1);
  }
  function victory() {
    if (!ok()) return;
    const t = now();
    [262, 330, 392, 523, 659].forEach((f, i) => {
      tone(t + i * 0.13, 1.8 - i * 0.12, 'triangle', f, f, 0.13, 0.02);
      tone(t + i * 0.13, 1.8 - i * 0.12, 'sine', f * 0.5, f * 0.5, 0.10, 0.02);
    });
  }
  function defeat() {
    if (!ok()) return;
    const t = now();
    tone(t, 0.8, 'sawtooth', 164, 110, 0.16, 0.03);
    tone(t + 0.45, 0.8, 'sawtooth', 146, 92, 0.16, 0.03);
    tone(t + 0.95, 1.8, 'sawtooth', 110, 52, 0.18, 0.03);
    tone(t + 0.95, 1.8, 'sine', 55, 30, 0.3, 0.03);
    noise(t, 1.6, 'lowpass', 300, 60, 0.6, 0.25, 0.2);
  }
  function killTick() {
    if (!ok()) return;
    const t = now();
    tone(t, 0.05, 'triangle', 520, 300, 0.08, 0.003);
  }

  // ── ambient loop (wind + far rumble + occasional distant shots) ──
  function startAmbient() {
    if (!ctx || ambientOn) return;
    ambientOn = true;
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
  }
  function distantBoom() {
    if (!ok()) return;
    const t = now();
    noise(t, 1.4, 'lowpass', 180, 40, 0.7, 0.16, 0.09);
    tone(t, 0.6, 'sine', 60, 24, 0.16, 0.03);
  }
  function distantBurst() {
    if (!ok()) return;
    const t = now();
    for (let i = 0; i < 5; i++) noise(t + i * 0.1, 0.06, 'bandpass', 1400, 500, 0.9, 0.045, 0.003);
  }

  global.WAudio = {
    init, resume, setMuted, isMuted, started: () => !!ctx,
    shot, overheat, reload, click, whistle, explode, tankCannon, planePass, nukeBoom,
    waveHorn, victory, defeat, killTick, startAmbient, distantBoom, distantBurst
  };
})(window);
