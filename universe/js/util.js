/* 창세록 : 은하의 신 — 공통 유틸 */
(function (g) {
  'use strict';
  var U = {};

  U.TAU = Math.PI * 2;
  U.DEG = Math.PI / 180;
  U.clamp = function (v, a, b) { return v < a ? a : (v > b ? b : v); };
  U.lerp = function (a, b, t) { return a + (b - a) * t; };
  U.smooth = function (t) { return t * t * (3 - 2 * t); };
  U.sat = function (v) { return v < 0 ? 0 : (v > 1 ? 1 : v); };

  U.mulberry32 = function (seed) {
    var a = seed >>> 0;
    return function () {
      a = (a + 0x6D2B79F5) >>> 0;
      var t = a;
      t = Math.imul(t ^ (t >>> 15), t | 1);
      t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
      return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
    };
  };
  U.rnd = function (rng, a, b) { return a + (b - a) * rng(); };
  U.rint = function (rng, a, b) { return Math.floor(a + (b - a + 1) * rng()); };
  U.pick = function (rng, arr) { return arr[Math.floor(rng() * arr.length) % arr.length]; };

  /* ---- value noise (3D) ---- */
  function hsh(i, j, k) {
    var n = Math.imul(i, 374761393) + Math.imul(j, 668265263) + Math.imul(k, 1274126177);
    n = Math.imul(n ^ (n >>> 13), 1274126177);
    return ((n ^ (n >>> 16)) >>> 0) / 4294967296;
  }
  U.hash3 = hsh;

  U.noise3 = function (x, y, z) {
    var xi = Math.floor(x), yi = Math.floor(y), zi = Math.floor(z);
    var xf = x - xi, yf = y - yi, zf = z - zi;
    var u = U.smooth(xf), v = U.smooth(yf), w = U.smooth(zf);
    var c000 = hsh(xi, yi, zi), c100 = hsh(xi + 1, yi, zi),
      c010 = hsh(xi, yi + 1, zi), c110 = hsh(xi + 1, yi + 1, zi),
      c001 = hsh(xi, yi, zi + 1), c101 = hsh(xi + 1, yi, zi + 1),
      c011 = hsh(xi, yi + 1, zi + 1), c111 = hsh(xi + 1, yi + 1, zi + 1);
    var x00 = c000 + (c100 - c000) * u, x10 = c010 + (c110 - c010) * u;
    var x01 = c001 + (c101 - c001) * u, x11 = c011 + (c111 - c011) * u;
    var y0 = x00 + (x10 - x00) * v, y1 = x01 + (x11 - x01) * v;
    return y0 + (y1 - y0) * w;
  };

  U.fbm3 = function (x, y, z, oct, gain) {
    var s = 0, a = 1, n = 0, f = 1;
    gain = gain === undefined ? 0.5 : gain;
    for (var i = 0; i < oct; i++) {
      s += a * U.noise3(x * f, y * f, z * f);
      n += a; a *= gain; f *= 2.02;
    }
    return s / n;
  };

  U.seedFrom = function (s) {
    var h = 2166136261 >>> 0;
    for (var i = 0; i < s.length; i++) { h ^= s.charCodeAt(i); h = Math.imul(h, 16777619); }
    return h >>> 0;
  };

  /* ---- colors ---- */
  U.mixC = function (a, b, t) {
    return [a[0] + (b[0] - a[0]) * t, a[1] + (b[1] - a[1]) * t, a[2] + (b[2] - a[2]) * t];
  };
  U.lumC = function (c, f) { return [U.clamp(c[0] * f, 0, 255), U.clamp(c[1] * f, 0, 255), U.clamp(c[2] * f, 0, 255)]; };
  U.rgb = function (c) { return 'rgb(' + (c[0] | 0) + ',' + (c[1] | 0) + ',' + (c[2] | 0) + ')'; };
  U.rgba = function (c, a) { return 'rgba(' + (c[0] | 0) + ',' + (c[1] | 0) + ',' + (c[2] | 0) + ',' + a + ')'; };
  U.hexC = function (h) {
    h = h.replace('#', '');
    if (h.length === 3) h = h[0] + h[0] + h[1] + h[1] + h[2] + h[2];
    return [parseInt(h.slice(0, 2), 16), parseInt(h.slice(2, 4), 16), parseInt(h.slice(4, 6), 16)];
  };

  /* ---- numbers / Korean ---- */
  U.fmt = function (n) {
    if (!isFinite(n)) return '0';
    n = Math.max(0, Math.round(n));
    if (n < 10000) return String(n);
    if (n < 1e8) return (n / 1e4).toFixed(n < 1e6 ? 1 : 0) + '만';
    if (n < 1e12) return (n / 1e8).toFixed(n < 1e10 ? 1 : 0) + '억';
    if (n < 1e16) return (n / 1e12).toFixed(1) + '조';
    return (n / 1e16).toFixed(1) + '경';
  };
  U.fmtPop = function (n) { return U.fmt(n) + '명'; };

  /* ---- dom ---- */
  U.$ = function (sel, root) { return (root || document).querySelector(sel); };
  U.$$ = function (sel, root) { return Array.prototype.slice.call((root || document).querySelectorAll(sel)); };
  U.el = function (tag, cls, txt) {
    var e = document.createElement(tag);
    if (cls) e.className = cls;
    if (txt !== undefined) e.textContent = txt;
    return e;
  };
  U.on = function (e, ev, fn, opt) { if (e) e.addEventListener(ev, fn, opt); };
  U.raf = function (fn) { return (g.requestAnimationFrame || function (f) { return setTimeout(function () { f(Date.now()); }, 16); })(fn); };
  U.now = function () { return (g.performance && performance.now) ? performance.now() : Date.now(); };

  /* ---- audio: iPhone webview has no AudioContext -> silent, never throws ---- */
  U.audio = {
    ctx: null, muted: false, master: null, ok: false,
    init: function () {
      if (this.ctx || this.muted) return;
      try {
        var AC = g.AudioContext || g.webkitAudioContext;
        if (!AC) return;
        this.ctx = new AC();
        this.master = this.ctx.createGain();
        this.master.gain.value = 0.16;
        this.master.connect(this.ctx.destination);
        this.ok = true;
      } catch (e) { this.ctx = null; }
    },
    resume: function () { try { if (this.ctx && this.ctx.state === 'suspended') this.ctx.resume(); } catch (e) { } },
    tone: function (freq, dur, type, vol, slide) {
      if (!this.ok || this.muted || !this.ctx) return;
      try {
        var c = this.ctx, t = c.currentTime;
        var o = c.createOscillator(), gn = c.createGain();
        o.type = type || 'sine';
        o.frequency.setValueAtTime(freq, t);
        if (slide) o.frequency.exponentialRampToValueAtTime(Math.max(20, slide), t + dur);
        gn.gain.setValueAtTime(0.0001, t);
        gn.gain.exponentialRampToValueAtTime(vol === undefined ? 0.5 : vol, t + Math.min(0.02, dur * 0.2));
        gn.gain.exponentialRampToValueAtTime(0.0001, t + dur);
        o.connect(gn); gn.connect(this.master);
        o.start(t); o.stop(t + dur + 0.02);
      } catch (e) { }
    },
    noise: function (dur, vol, lp) {
      if (!this.ok || this.muted || !this.ctx) return;
      try {
        var c = this.ctx, t = c.currentTime, n = Math.floor(c.sampleRate * dur);
        var buf = c.createBuffer(1, n, c.sampleRate), d = buf.getChannelData(0);
        for (var i = 0; i < n; i++) d[i] = (Math.random() * 2 - 1) * Math.pow(1 - i / n, 2);
        var src = c.createBufferSource(); src.buffer = buf;
        var f = c.createBiquadFilter(); f.type = 'lowpass'; f.frequency.value = lp || 900;
        var gn = c.createGain(); gn.gain.value = vol === undefined ? 0.5 : vol;
        src.connect(f); f.connect(gn); gn.connect(this.master); src.start(t);
      } catch (e) { }
    },
    play: function (name) {
      if (!this.ok || this.muted) return;
      switch (name) {
        case 'tap': this.tone(660, 0.06, 'sine', 0.18, 880); break;
        case 'ok': this.tone(520, 0.1, 'triangle', 0.3, 880); break;
        case 'create': this.tone(220, 0.5, 'sine', 0.35, 660); this.tone(330, 0.5, 'triangle', 0.2, 990); break;
        case 'meteor': this.noise(0.9, 0.9, 400); this.tone(90, 0.7, 'sine', 0.6, 28); break;
        case 'boom': this.noise(0.5, 0.7, 600); this.tone(70, 0.5, 'sine', 0.5, 24); break;
        case 'lightning': this.noise(0.3, 0.6, 4000); this.tone(1200, 0.2, 'sawtooth', 0.2, 200); break;
        case 'bless': this.tone(523, 0.35, 'sine', 0.3, 784); this.tone(784, 0.45, 'sine', 0.2, 1046); break;
        case 'warp': this.tone(120, 0.6, 'sawtooth', 0.18, 900); this.noise(0.5, 0.25, 3000); break;
        case 'launch': this.tone(160, 0.6, 'sawtooth', 0.22, 640); this.noise(0.4, 0.3, 1400); break;
        case 'war': this.tone(140, 0.4, 'square', 0.22, 60); this.noise(0.4, 0.4, 1200); break;
        case 'dark': this.tone(60, 1.0, 'sine', 0.5, 20); break;
      }
    }
  };

  g.U = U;
})(window);
