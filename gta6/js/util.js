/* 바이스 6 : 레오니다 — 공용 유틸 */
(function () {
  const VC6 = (window.VC6 = window.VC6 || {});
  const U = (VC6.U = {});

  U.clamp = (v, a, b) => (v < a ? a : v > b ? b : v);
  U.lerp = (a, b, t) => a + (b - a) * t;
  U.damp = (a, b, lambda, dt) => a + (b - a) * (1 - Math.exp(-lambda * dt));
  U.dist = (x1, z1, x2, z2) => Math.hypot(x2 - x1, z2 - z1);
  U.dist2 = (x1, z1, x2, z2) => (x2 - x1) * (x2 - x1) + (z2 - z1) * (z2 - z1);
  U.angTo = (dx, dz) => Math.atan2(dz, dx);
  U.angDiff = (a, b) => {
    let d = (b - a) % (Math.PI * 2);
    if (d > Math.PI) d -= Math.PI * 2;
    if (d < -Math.PI) d += Math.PI * 2;
    return d;
  };
  U.angDamp = (a, b, lambda, dt) => a + U.angDiff(a, b) * (1 - Math.exp(-lambda * dt));
  U.smoothstep = (a, b, x) => {
    const t = U.clamp((x - a) / (b - a), 0, 1);
    return t * t * (3 - 2 * t);
  };
  U.rand = (a, b) => a + Math.random() * (b - a);
  U.randInt = (a, b) => Math.floor(a + Math.random() * (b - a + 1));
  U.choice = (arr) => arr[Math.floor(Math.random() * arr.length)];
  U.chance = (p) => Math.random() < p;

  // 시드 고정 난수 (도시 배치 재현용)
  U.rng = function (seed) {
    let a = seed >>> 0;
    return function () {
      a |= 0;
      a = (a + 0x6d2b79f5) | 0;
      let t = Math.imul(a ^ (a >>> 15), 1 | a);
      t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
      return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
    };
  };

  U.hex = function (h) {
    if (Array.isArray(h)) return h;
    const s = h.replace('#', '');
    return [parseInt(s.slice(0, 2), 16) / 255, parseInt(s.slice(2, 4), 16) / 255, parseInt(s.slice(4, 6), 16) / 255];
  };
  U.css = function (c) {
    return 'rgb(' + Math.round(c[0] * 255) + ',' + Math.round(c[1] * 255) + ',' + Math.round(c[2] * 255) + ')';
  };
  U.rgba = function (c, a) {
    return 'rgba(' + Math.round(c[0] * 255) + ',' + Math.round(c[1] * 255) + ',' + Math.round(c[2] * 255) + ',' + a + ')';
  };
  U.mix = function (a, b, t) {
    return [U.lerp(a[0], b[0], t), U.lerp(a[1], b[1], t), U.lerp(a[2], b[2], t)];
  };
  U.money = function (n) {
    return '$' + Math.round(n).toString().replace(/\B(?=(\d{3})+(?!\d))/g, ',');
  };
  U.esc = function (s) {
    return String(s).replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
  };

  // 원과 AABB 충돌: 겹치면 밀어낼 벡터 반환
  U.circleRect = function (cx, cz, r, rc) {
    const nx = U.clamp(cx, rc.x0, rc.x1);
    const nz = U.clamp(cz, rc.z0, rc.z1);
    let dx = cx - nx, dz = cz - nz;
    let d2 = dx * dx + dz * dz;
    if (d2 > r * r) return null;
    if (d2 > 1e-8) {
      const d = Math.sqrt(d2);
      return { px: (dx / d) * (r - d), pz: (dz / d) * (r - d), nx: dx / d, nz: dz / d, depth: r - d };
    }
    // 중심이 사각형 내부: 가장 가까운 변으로 밀어냄
    const dl = cx - rc.x0, dr = rc.x1 - cx, dt = cz - rc.z0, db = rc.z1 - cz;
    const m = Math.min(dl, dr, dt, db);
    if (m === dl) return { px: -(dl + r), pz: 0, nx: -1, nz: 0, depth: dl + r };
    if (m === dr) return { px: dr + r, pz: 0, nx: 1, nz: 0, depth: dr + r };
    if (m === dt) return { px: 0, pz: -(dt + r), nx: 0, nz: -1, depth: dt + r };
    return { px: 0, pz: db + r, nx: 0, nz: 1, depth: db + r };
  };

  // 선분(ray) vs AABB slab: 첫 진입 t(0..1) 반환 없으면 -1
  U.segRect = function (x0, z0, x1, z1, rc) {
    const dx = x1 - x0, dz = z1 - z0;
    let tmin = 0, tmax = 1;
    for (let i = 0; i < 2; i++) {
      const p = i === 0 ? x0 : z0;
      const d = i === 0 ? dx : dz;
      const lo = i === 0 ? rc.x0 : rc.z0;
      const hi = i === 0 ? rc.x1 : rc.z1;
      if (Math.abs(d) < 1e-9) {
        if (p < lo || p > hi) return -1;
      } else {
        let t1 = (lo - p) / d, t2 = (hi - p) / d;
        if (t1 > t2) { const tt = t1; t1 = t2; t2 = tt; }
        tmin = Math.max(tmin, t1);
        tmax = Math.min(tmax, t2);
        if (tmin > tmax) return -1;
      }
    }
    return tmin;
  };
})();
