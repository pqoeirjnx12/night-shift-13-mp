/* 플레이타임 : 블루 핸드 — 공용 유틸 (챕터 1 원작 재현 v5) */
(function () {
  const PT = (window.PT = window.PT || {});
  const U = (PT.U = {});

  U.clamp = (v, a, b) => (v < a ? a : v > b ? b : v);
  U.lerp = (a, b, t) => a + (b - a) * t;
  U.inv = (a, b, v) => (b === a ? 0 : (v - a) / (b - a));
  U.rand = (a, b) => a + Math.random() * (b - a);
  U.randInt = (a, b) => Math.floor(a + Math.random() * (b - a + 1));
  U.pick = (arr) => arr[Math.floor(Math.random() * arr.length)];
  U.shuffle = (arr) => {
    const a = arr.slice();
    for (let i = a.length - 1; i > 0; i--) {
      const j = Math.floor(Math.random() * (i + 1));
      const t = a[i]; a[i] = a[j]; a[j] = t;
    }
    return a;
  };
  U.dist2 = (x1, z1, x2, z2) => Math.hypot(x2 - x1, z2 - z1);
  U.dist3 = (x1, y1, z1, x2, y2, z2) => Math.hypot(x2 - x1, y2 - y1, z2 - z1);
  U.angDiff = (a, b) => {
    let d = (b - a) % (Math.PI * 2);
    if (d > Math.PI) d -= Math.PI * 2;
    if (d < -Math.PI) d += Math.PI * 2;
    return d;
  };
  U.damp = (cur, target, lambda, dt) => U.lerp(cur, target, 1 - Math.exp(-lambda * dt));
  U.ease = {
    outCubic: (t) => 1 - Math.pow(1 - t, 3),
    inCubic: (t) => t * t * t,
    inOut: (t) => (t < 0.5 ? 4 * t * t * t : 1 - Math.pow(-2 * t + 2, 3) / 2),
    outBack: (t) => 1 + 2.2 * Math.pow(t - 1, 3) + 1.2 * Math.pow(t - 1, 2),
    outElastic: (t) => {
      if (t <= 0) return 0; if (t >= 1) return 1;
      return Math.pow(2, -9 * t) * Math.sin((t - 0.075) * (2 * Math.PI) / 0.3) + 1;
    },
  };
  U.fmtTime = (sec) => {
    sec = Math.max(0, Math.floor(sec));
    const m = Math.floor(sec / 60), s = sec % 60;
    return m + ':' + (s < 10 ? '0' : '') + s;
  };
  U.now = () => performance.now() / 1000;
  U.byId = (id) => document.getElementById(id);
  U.$$ = (sel, root) => Array.prototype.slice.call((root || document).querySelectorAll(sel));
  U.on = (el, ev, fn, opt) => { if (el) el.addEventListener(ev, fn, opt); };
  U.html = (el, s) => { if (el) el.innerHTML = s; };
  U.show = (el, yes) => { if (el) el.classList[yes ? 'remove' : 'add']('hidden'); };
  U.deg = (d) => (d * Math.PI) / 180;
  U.isTouch = () => ('ontouchstart' in window) || (navigator.maxTouchPoints > 0);

  U.hash = (str) => {
    let h = 2166136261;
    for (let i = 0; i < str.length; i++) { h ^= str.charCodeAt(i); h = Math.imul(h, 16777619); }
    return h >>> 0;
  };

  /* 시드 기반 난수 — 절차적 텍스처를 항상 같은 모양으로 */
  U.rng = function (seed) {
    let s = seed >>> 0 || 1;
    return function () {
      s ^= s << 13; s >>>= 0;
      s ^= s >> 17;
      s ^= s << 5; s >>>= 0;
      return s / 4294967296;
    };
  };

  U.roundRect = function (ctx, x, y, w, h, r) {
    r = Math.min(r, w / 2, h / 2);
    ctx.beginPath();
    ctx.moveTo(x + r, y);
    ctx.arcTo(x + w, y, x + w, y + h, r);
    ctx.arcTo(x + w, y + h, x, y + h, r);
    ctx.arcTo(x, y + h, x, y, r);
    ctx.arcTo(x, y, x + w, y, r);
    ctx.closePath();
  };

  U.makeCanvas = function (w, h) {
    const c = document.createElement('canvas');
    c.width = w; c.height = h || w;
    return c;
  };

  U.fmtObj = (o) => JSON.stringify(o);
})();
