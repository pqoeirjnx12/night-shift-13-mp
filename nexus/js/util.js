/* 심야 관제실 : 404 — 공용 유틸 */
(function () {
  const NX = (window.NX = window.NX || {});
  const U = (NX.U = {});

  U.clamp = (v, a, b) => (v < a ? a : v > b ? b : v);
  U.lerp = (a, b, t) => a + (b - a) * t;
  U.smooth = (a, b, t) => {
    t = U.clamp((t - a) / (b - a), 0, 1);
    return t * t * (3 - 2 * t);
  };
  U.rand = (a, b) => a + Math.random() * (b - a);
  U.irand = (a, b) => Math.floor(U.rand(a, b + 1));
  U.choice = (arr) => arr[Math.floor(Math.random() * arr.length)];
  U.shuffle = (arr) => {
    const a = arr.slice();
    for (let i = a.length - 1; i > 0; i--) {
      const j = Math.floor(Math.random() * (i + 1));
      [a[i], a[j]] = [a[j], a[i]];
    }
    return a;
  };
  U.dist = (a, b) => Math.hypot(a.x - b.x, a.z - b.z);
  U.dist2 = (x1, z1, x2, z2) => Math.hypot(x1 - x2, z1 - z2);
  U.angDiff = (a, b) => {
    let d = a - b;
    while (d > Math.PI) d -= Math.PI * 2;
    while (d < -Math.PI) d += Math.PI * 2;
    return d;
  };
  U.angTo = (fromX, fromZ, toX, toZ) => Math.atan2(toX - fromX, -(toZ - fromZ));
  U.fmt = (n, d) => (n < 10 ? '0' : '') + n.toFixed(d || 0);
  U.clock = (sec) => {
    sec = Math.max(0, sec);
    const m = Math.floor(sec / 60), s = Math.floor(sec % 60);
    return U.fmt(m) + ':' + U.fmt(s);
  };
  U.el = (sel, root) => (root || document).querySelector(sel);
  U.els = (sel, root) => Array.from((root || document).querySelectorAll(sel));
  U.cls = (el, name, on) => {
    if (!el) return;
    if (on) el.classList.add(name);
    else el.classList.remove(name);
  };
  U.on = (el, ev, fn, opt) => el && el.addEventListener(ev, fn, opt);
  U.escape = (s) =>
    String(s).replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));

  // 간단한 가중 랜덤
  U.wpick = (pairs) => {
    let total = 0;
    for (const p of pairs) total += p[1];
    let r = Math.random() * total;
    for (const p of pairs) {
      r -= p[1];
      if (r <= 0) return p[0];
    }
    return pairs[pairs.length - 1][0];
  };

  U.storage = {
    get(k, def) {
      try {
        const v = localStorage.getItem('nx404.' + k);
        return v == null ? def : JSON.parse(v);
      } catch (e) {
        return def;
      }
    },
    set(k, v) {
      try {
        localStorage.setItem('nx404.' + k, JSON.stringify(v));
      } catch (e) {}
    },
  };
})();
