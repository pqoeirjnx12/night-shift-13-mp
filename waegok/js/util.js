/* 왜곡 — 공용 유틸 */
(function () {
  const WG = (window.WG = window.WG || {});
  const U = (WG.U = {});

  U.CELL = 1.6;          // 1칸 = 1.6m
  U.WALL_H = 3.2;        // 벽 높이(m)
  U.EYE_H = 1.62;        // 시선 높이(m)

  U.clamp = (v, a, b) => (v < a ? a : v > b ? b : v);
  U.lerp = (a, b, t) => a + (b - a) * t;
  U.smooth = (a, b, x) => {
    const t = U.clamp((x - a) / (b - a), 0, 1);
    return t * t * (3 - 2 * t);
  };
  U.rand = (a, b) => a + Math.random() * (b - a);
  U.irand = (a, b) => Math.floor(U.rand(a, b + 1));
  U.choice = (arr) => arr[Math.floor(Math.random() * arr.length)];
  U.dist = (x1, z1, x2, z2) => Math.hypot(x1 - x2, z1 - z2);
  U.angTo = (fx, fz, tx, tz) => Math.atan2(tx - fx, -(tz - fz));
  U.angDiff = (a, b) => {
    let d = a - b;
    while (d > Math.PI) d -= Math.PI * 2;
    while (d < -Math.PI) d += Math.PI * 2;
    return d;
  };
  U.fmt = (n, d) => (n < 10 ? '0' : '') + Number(n).toFixed(d || 0);
  U.clock = (sec) => {
    sec = Math.max(0, sec || 0);
    const m = Math.floor(sec / 60), s = Math.floor(sec % 60);
    return U.fmt(m) + ':' + U.fmt(s);
  };
  U.$ = (sel, root) => (root || document).querySelector(sel);
  U.$$ = (sel, root) => Array.from((root || document).querySelectorAll(sel));
  U.esc = (s) => String(s == null ? '' : s).replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
  U.mixHex = function (h1, h2, t) {
    const a = U.hexRgb(h1), b = U.hexRgb(h2);
    const r = Math.round(U.lerp(a[0], b[0], t)), g = Math.round(U.lerp(a[1], b[1], t)), bl = Math.round(U.lerp(a[2], b[2], t));
    return (r << 16) | (g << 8) | bl;
  };
  U.hexRgb = function (h) {
    if (typeof h === 'string') h = parseInt(h.replace('#', ''), 16);
    return [(h >> 16) & 255, (h >> 8) & 255, h & 255];
  };
  U.css = function (h, a) {
    const c = U.hexRgb(h);
    return 'rgba(' + c[0] + ',' + c[1] + ',' + c[2] + ',' + (a == null ? 1 : a) + ')';
  };

  U.store = {
    get(k, def) {
      try {
        const v = localStorage.getItem('wg.' + k);
        return v == null ? def : JSON.parse(v);
      } catch (e) { return def; }
    },
    set(k, v) {
      try { localStorage.setItem('wg.' + k, JSON.stringify(v)); } catch (e) {}
    },
  };
})();
