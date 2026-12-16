/* 플레이타임 : 블루 핸드 — 공용 유틸 */
(function () {
  const PT = (window.PT = window.PT || {});
  const U = (PT.U = {});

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
  U.fmt = (n, d) => (n < 10 ? '0' : '') + Number(n).toFixed(d || 0);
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

  U.storage = {
    get(k, def) {
      try {
        const v = localStorage.getItem('ptbh.' + k);
        return v == null ? def : JSON.parse(v);
      } catch (e) {
        return def;
      }
    },
    set(k, v) {
      try {
        localStorage.setItem('ptbh.' + k, JSON.stringify(v));
      } catch (e) {}
    },
  };

  // 3D 카메라 투영 (3D WebGL · 2D 레이캐스트 오버레이 공용)
  U.project = function (cam, x, y, z, W, H, fovDeg) {
    const a = cam.a, p = cam.pitch || 0;
    const dx = x - cam.x, dy = y - (cam.y || 1.62), dz = z - cam.z;
    const sa = Math.sin(a), ca = Math.cos(a), sp = Math.sin(p), cp = Math.cos(p);
    const fwdX = sa * cp, fwdY = sp, fwdZ = -ca * cp;
    const depth = dx * fwdX + dy * fwdY + dz * fwdZ;
    const rightX = ca, rightZ = sa;
    const side = dx * rightX + dz * rightZ;
    const upX = -sa * sp, upY = cp, upZ = ca * sp;
    const up = dx * upX + dy * upY + dz * upZ;
    const focal = (H * 0.5) / Math.tan(((fovDeg || 77) * Math.PI) / 360);
    return {
      x: W * 0.5 + (side / Math.max(0.05, depth)) * focal,
      y: H * 0.5 - (up / Math.max(0.05, depth)) * focal,
      depth,
      side,
    };
  };
})();
