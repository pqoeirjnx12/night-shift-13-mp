/* =========================================================================
   야간 당직 : 13번 문  —  mesh.js
   절차적 지오메트리 빌더 / 소품 / 괴물 파트
   ========================================================================= */
(function (NS) {
  'use strict';

  const M = {
    FLOOR: 0, WALL: 1, TILE: 2, CEIL: 3, METAL: 4, WOOD: 5, LOCKER: 6,
    TUBE: 7, EXIT_RED: 8, EXIT_GREEN: 9, PAPER: 10, SHADOW: 11, WATER: 12,
    BRASS: 13, GLASS: 14, BLOOD: 15, RUST: 16, FABRIC: 17, RUBBER: 18, EYE: 19,
    WALLPAPER: 24, GRAFFITI: 25, BOARD: 26, STAIN: 27, CRACK: 28, PLASTER: 29, EXT: 33,
    WINDOW: 34
  };

  function Builder() {
    this.pos = []; this.nrm = []; this.uv = []; this.mat = []; this.ao = [];
  }
  Builder.prototype.vcount = function () { return this.pos.length / 3; };
  Builder.prototype.tri = function (a, b, c, n, ua, ub, uc, m, ao) {
    this.pos.push(a[0], a[1], a[2], b[0], b[1], b[2], c[0], c[1], c[2]);
    const nx = n[0], ny = n[1], nz = n[2];
    this.nrm.push(nx, ny, nz, nx, ny, nz, nx, ny, nz);
    this.uv.push(ua[0], ua[1], ub[0], ub[1], uc[0], uc[1]);
    this.mat.push(m, m, m);
    this.ao.push(ao, ao, ao);
  };
  Builder.prototype.quad = function (p0, p1, p2, p3, n, uv0, uv1, uv2, uv3, m, ao) {
    ao = ao == null ? 1 : ao;
    this.tri(p0, p1, p2, n, uv0, uv1, uv2, m, ao);
    this.tri(p0, p2, p3, n, uv0, uv2, uv3, m, ao);
  };
  Builder.prototype.quadV = function (p0, p1, p2, p3, n, uv0, uv1, uv2, uv3, m, ao0, ao1, ao2, ao3) {
    this.pos.push(p0[0], p0[1], p0[2], p1[0], p1[1], p1[2], p2[0], p2[1], p2[2]);
    this.nrm.push(n[0], n[1], n[2], n[0], n[1], n[2], n[0], n[1], n[2]);
    this.uv.push(uv0[0], uv0[1], uv1[0], uv1[1], uv2[0], uv2[1]);
    this.mat.push(m, m, m);
    this.ao.push(ao0, ao1, ao2);
    this.pos.push(p0[0], p0[1], p0[2], p2[0], p2[1], p2[2], p3[0], p3[1], p3[2]);
    this.nrm.push(n[0], n[1], n[2], n[0], n[1], n[2], n[0], n[1], n[2]);
    this.uv.push(uv0[0], uv0[1], uv2[0], uv2[1], uv3[0], uv3[1]);
    this.mat.push(m, m, m);
    this.ao.push(ao0, ao2, ao3);
  };

  function rotY(x, z, a) {
    // 같은 규약을 셰이더(model rotY)와 맞춘다: x' = x cos + z sin, z' = -x sin + z cos
    const c = Math.cos(a), s = Math.sin(a);
    return [x * c + z * s, -x * s + z * c];
  }

  /* 로컬(중심 원점) 박스. yaw 회전 후 (cx,cy,cz) 로 이동 */
  function box(b, cx, cy, cz, sx, sy, sz, yaw, m, ao, faceSkip) {
    ao = ao == null ? 1 : ao;
    const hx = sx / 2, hy = sy / 2, hz = sz / 2;
    const P = (x, y, z) => {
      const r = rotY(x, z, yaw);
      return [cx + r[0], cy + y, cz + r[1]];
    };
    const N = (x, z) => { const r = rotY(x, z, yaw); return [r[0], 0, r[1]]; };
    // +Z
    if (!faceSkip || !faceSkip.zp) b.quad(P(-hx, -hy, hz), P(hx, -hy, hz), P(hx, hy, hz), P(-hx, hy, hz), N(0, 1),
      [0, 0], [sx, 0], [sx, sy], [0, sy], m, ao);
    if (!faceSkip || !faceSkip.zn) b.quad(P(hx, -hy, -hz), P(-hx, -hy, -hz), P(-hx, hy, -hz), P(hx, hy, -hz), N(0, -1),
      [0, 0], [sx, 0], [sx, sy], [0, sy], m, ao);
    if (!faceSkip || !faceSkip.xp) b.quad(P(hx, -hy, hz), P(hx, -hy, -hz), P(hx, hy, -hz), P(hx, hy, hz), N(1, 0),
      [0, 0], [sz, 0], [sz, sy], [0, sy], m, ao);
    if (!faceSkip || !faceSkip.xn) b.quad(P(-hx, -hy, -hz), P(-hx, -hy, hz), P(-hx, hy, hz), P(-hx, hy, -hz), N(-1, 0),
      [0, 0], [sz, 0], [sz, sy], [0, sy], m, ao);
    if (!faceSkip || !faceSkip.yp) b.quad(P(-hx, hy, hz), P(hx, hy, hz), P(hx, hy, -hz), P(-hx, hy, -hz), [0, 1, 0],
      [0, 0], [sx, 0], [sx, sz], [0, sz], m, ao);
    if (!faceSkip || !faceSkip.yn) b.quad(P(-hx, -hy, -hz), P(hx, -hy, -hz), P(hx, -hy, hz), P(-hx, -hy, hz), [0, -1, 0],
      [0, 0], [sx, 0], [sx, sz], [0, sz], m, ao);
  }

  function cylinder(b, cx, cy, cz, r, h, axis, m, seg) {
    seg = seg || 8;
    for (let i = 0; i < seg; i++) {
      const a0 = i / seg * Math.PI * 2, a1 = (i + 1) / seg * Math.PI * 2;
      const x0 = Math.cos(a0) * r, z0 = Math.sin(a0) * r;
      const x1 = Math.cos(a1) * r, z1 = Math.sin(a1) * r;
      const n0 = [Math.cos(a0), 0, Math.sin(a0)], n1 = [Math.cos(a1), 0, Math.sin(a1)];
      if (axis === 'y') {
        b.quad([cx + x0, cy - h / 2, cz + z0], [cx + x1, cy - h / 2, cz + z1],
               [cx + x1, cy + h / 2, cz + z1], [cx + x0, cy + h / 2, cz + z0],
               n0, [0, 0], [1, 0], [1, 1], [0, 1], m, 0.9);
      } else if (axis === 'x') {
        b.quad([cx - h / 2, cy + x0, cz + z0], [cx - h / 2, cy + x1, cz + z1],
               [cx + h / 2, cy + x1, cz + z1], [cx + h / 2, cy + x0, cz + z0],
               [0, n0[0], n0[2]], [0, 0], [1, 0], [1, 1], [0, 1], m, 0.9);
      } else {
        b.quad([cx + x0, cy + z0, cz - h / 2], [cx + x1, cy + z1, cz - h / 2],
               [cx + x1, cy + z1, cz + h / 2], [cx + x0, cy + z0, cz + h / 2],
               [n0[0], n0[2], 0], [0, 0], [1, 0], [1, 1], [0, 1], m, 0.9);
      }
    }
  }

  /* ---------------- 소품 ---------------- */

  function locker(b, x, z, yaw, num) {
    const W = 0.95, H = 2.0, D = 0.52;
    // 몸체 (벽쪽으로 D/2 밀착)
    box(b, x, H / 2, z, W, H, D, yaw, M.LOCKER, 0.9);
    const r = rotY(0, D / 2 + 0.035, yaw);
    const cx = x + r[0], cz = z + r[1];
    // 도어 패널 이음선(어두운 띠)
    box(b, cx, H / 2, cz, W - 0.08, H - 0.08, 0.04, yaw, M.METAL, 0.75, { zn: false });
    // 환기 슬랫 4줄
    for (let i = 0; i < 4; i++) {
      const y = H - 0.38 - i * 0.075;
      box(b, cx, y, cz + 0.055, W - 0.3, 0.028, 0.014, yaw, M.SHADOW, 0.6);
    }
    // 번호판
    box(b, cx, H - 0.18, cz + 0.062, 0.16, 0.09, 0.012, yaw, M.BRASS, 1);
    // 손잡이
    box(b, cx + rotY(W / 2 - 0.14, 0, yaw)[0], 1.02, cz + rotY(W / 2 - 0.14, 0, yaw)[1] + 0.06, 0.03, 0.22, 0.05, yaw, M.BRASS, 1);
    // 상단 통풍구
    box(b, cx, H - 0.06, cz, W - 0.2, 0.04, 0.03, yaw, M.SHADOW, 0.5);
  }

  function crate(b, x, z, yaw, s) {
    s = s || 0.9;
    const h = 0.75;
    box(b, x, h / 2, z, s, h, s * 0.9, yaw, M.WOOD, 0.85);
    box(b, x, h + 0.03, z, s * 1.01, 0.06, s * 0.91, yaw, M.WOOD, 0.9);
    box(b, x, 0.12, z, s * 1.005, 0.08, s * 0.905, yaw, M.RUST, 0.6);
  }

  function chair(b, x, z, yaw, tipped) {
    const H = 0.45;
    if (tipped) {
      // 쓰러진 의자
      box(b, x, 0.12, z, 0.45, 0.08, 0.45, yaw, M.FABRIC, 0.7);
      box(b, x, 0.3, z, 0.05, 0.5, 0.05, yaw, M.METAL, 0.7);
      box(b, x, 0.55, z, 0.4, 0.05, 0.06, yaw, M.METAL, 0.8);
      return;
    }
    box(b, x, H, z, 0.44, 0.06, 0.44, yaw, M.FABRIC, 0.9);
    box(b, x, H + 0.28, z + 0.2, 0.42, 0.5, 0.05, yaw, M.FABRIC, 0.85);
    for (const sx of [-1, 1]) for (const sz of [-1, 1]) {
      const p = rotY(sx * 0.17, sz * 0.17, yaw);
      box(b, x + p[0], H / 2, z + p[1], 0.04, H, 0.04, yaw, M.METAL, 0.6);
    }
  }

  function gurney(b, x, z, yaw) {
    box(b, x, 0.72, z, 0.72, 0.12, 1.85, yaw, M.FABRIC, 0.85);
    box(b, x, 0.62, z, 0.76, 0.08, 1.9, yaw, M.METAL, 0.9);
    for (const sx of [-1, 1]) for (const sz of [-1, 1]) {
      const p = rotY(sx * 0.3, sz * 0.75, yaw);
      box(b, x + p[0], 0.34, z + p[1], 0.05, 0.6, 0.05, yaw, M.METAL, 0.6);
      box(b, x + p[0], 0.06, z + p[1], 0.1, 0.12, 0.1, yaw, M.RUBBER, 0.4);
    }
    // 낡은 시트 주름
    box(b, x, 0.795, z, 0.6, 0.03, 1.0, yaw, M.PAPER, 0.8);
  }

  function bucket(b, x, z) {
    cylinder(b, x, 0.18, z, 0.19, 0.36, 'y', M.RUST, 10);
    box(b, x + 0.18, 0.9, z + 0.1, 0.05, 1.7, 0.05, 0, M.WOOD, 0.7);
    box(b, x + 0.18, 1.5, z + 0.1, 0.34, 0.16, 0.05, 0, M.FABRIC, 0.8);
  }

  function desk(b, x, z, yaw) {
    box(b, x, 0.74, z, 1.3, 0.06, 0.62, yaw, M.WOOD, 0.9);
    box(b, x, 0.37, z - 0.24, 1.24, 0.7, 0.04, yaw, M.METAL, 0.7);
    box(b, x + 0.45, 0.86, z + 0.05, 0.3, 0.26, 0.02, yaw, M.SHADOW, 0.8);
  }

  function pillar(b, x, z, w) {
    w = w || 0.7;
    box(b, x, 1.5, z, w, 3.0, w, 0, M.WALL, 0.8);
    box(b, x, 0.06, z, w + 0.12, 0.12, w + 0.12, 0, M.METAL, 0.5);
  }

  function pipeRun(b, x, y, z, len, axis, r) {
    cylinder(b, x, y, z, r || 0.06, len, axis, M.RUST, 7);
    // 행거
    const n = Math.max(1, Math.floor(len / 2.5));
    for (let i = 0; i < n; i++) {
      const t = (i + 0.5) / n - 0.5;
      const px = axis === 'x' ? x + t * len : x;
      const pz = axis === 'z' ? z + t * len : z;
      box(b, px, y + 0.16, pz, 0.035, 0.32, 0.035, 0, M.RUST, 0.6);
    }
  }

  function poster(b, x, y, z, yaw, w, h, kind) {
    // 벽면에 붙는 액자/안내판
    box(b, x, y, z, w + 0.08, h + 0.08, 0.03, yaw, M.WOOD, 0.9);
    const r = rotY(0, 0.022, yaw);
    box(b, x + r[0], y, z + r[1], w, h, 0.01, yaw, kind === 'sign' ? M.PAPER : M.PAPER, 1.0);
  }

  function extinguisher(b, x, z) {
    cylinder(b, x, 0.35, z, 0.11, 0.62, 'y', M.EXT, 10);
    box(b, x, 0.7, z, 0.06, 0.12, 0.06, 0, M.METAL, 0.8);
    box(b, x, 0.42, z + 0.09, 0.13, 0.2, 0.012, 0, M.PAPER, 1);
  }

  function ceilingLight(b, x, z, len, yaw, noTube) {
    len = len || 1.25;
    box(b, x, 2.955, z, len, 0.07, 0.3, yaw, M.METAL, 0.5);
    if (!noTube) {
      const r = rotY(0, 0, yaw);
      box(b, x + r[0], 2.918, z + r[1], len - 0.14, 0.012, 0.2, yaw, M.TUBE, 1.0);
    }
  }

  function exitSign(b, x, y, z, yaw, w) {
    box(b, x, y, z, w || 0.5, 0.2, 0.05, yaw, M.EXIT_GREEN, 1);
  }

  function cabinet(b, x, z, yaw) {
    // 복도 캐비닛 — 두 짝 문, 손잡이, 녹, 상단 먼지 (수색 가능한 오브젝트)
    const W = 1.06, H = 1.66, D = 0.5;
    box(b, x, H / 2, z, W, H, D, yaw, M.METAL, 0.92);
    const r = rotY(0, D / 2 + 0.012, yaw);
    const cx = x + r[0], cz = z + r[1];
    for (const s of [-1, 1]) {
      const pr = rotY(s * W * 0.245, 0, yaw);
      box(b, cx + pr[0], H / 2, cz + pr[1], W * 0.46, H - 0.10, 0.025, yaw, M.LOCKER, 0.9, { zn: false });
      // 손잡이
      const hr = rotY(s * 0.09, 0.05, yaw);
      box(b, cx + hr[0], H * 0.52, cz + hr[1], 0.028, 0.16, 0.035, yaw, M.BRASS, 1);
      // 문 패널 홈
      const gr = rotY(s * W * 0.245, 0.04, yaw);
      box(b, cx + gr[0], H * 0.74, cz + gr[1], W * 0.36, 0.02, 0.01, yaw, M.SHADOW, 0.7);
    }
    // 상판 / 하단 녹
    box(b, x, H + 0.02, z, W + 0.04, 0.05, D + 0.04, yaw, M.METAL, 0.7);
    box(b, x, 0.10, z, W + 0.01, 0.2, D + 0.01, yaw, M.RUST, 0.55);
    // 상단 환기 슬랫
    for (let i = 0; i < 3; i++) box(b, cx, H - 0.10 - i * 0.05, cz + 0.02, W - 0.7, 0.018, 0.012, yaw, M.SHADOW, 0.5);
  }

  function board(b, x, y, z, yaw, w, h) {
    // 게시판 — 코르크 + 종이 여러 장 + 못
    w = w || 1.15; h = h || 0.8;
    box(b, x, y, z, w + 0.1, h + 0.1, 0.04, yaw, M.WOOD, 0.85);
    const r = rotY(0, 0.024, yaw);
    box(b, x + r[0], y, z + r[1], w, h, 0.012, yaw, M.BOARD, 1);
    for (let i = 0; i < 4; i++) {
      const ox = ((i % 2) - 0.5) * w * 0.42 + (i > 1 ? 0.02 : -0.02);
      const oy = (i > 1 ? -1 : 1) * h * 0.22;
      const pr = rotY(ox, 0.032, yaw);
      box(b, x + pr[0], y + oy, z + pr[1], w * 0.3, h * 0.32, 0.006, yaw, M.PAPER, 0.95);
    }
  }

  function trash(b, x, z) {
    cylinder(b, x, 0.28, z, 0.19, 0.56, 'y', M.METAL, 8);
    box(b, x, 0.58, z, 0.36, 0.04, 0.36, 0, M.RUBBER, 0.8);
    box(b, x - 0.04, 0.62, z + 0.02, 0.2, 0.08, 0.18, 0.5, M.PAPER, 0.8);
  }

  function plate(b, x, y, z, w, h, yaw, num) {
    // 문패 — UV 를 0~1 로 정규화해 숫자(01~13)가 제대로 찍히게 한다
    const hx = w / 2, hy = h / 2;
    const c = (dx, dy) => { const r = rotY(dx, 0, yaw); return [x + r[0], y + dy, z + r[1]]; };
    const n = rotY(0, 1, yaw);
    const nn = [n[0], 0, n[1]];
    b.quadV(c(-hx, -hy), c(hx, -hy), c(hx, hy), c(-hx, hy), nn,
      [0, 0], [1, 0], [1, 1], [0, 1], 100 + (num | 0), 1, 1, 1, 1);
  }

  function sideDoor(b, x, z, yaw, num, mat) {
    // 벽에 붙은 닫힌 문 (장식용) — 문틀 + 문짝 + 문패(01~13)
    const W = 1.0, H = 2.12, T = 0.05;
    // 문틀
    for (const sgn of [-1, 1]) {
      const p = rotY(sgn * (W / 2 + 0.05), 0.02, yaw);
      box(b, x + p[0], H / 2, z + p[1], 0.09, H + 0.08, 0.09, yaw, M.METAL, 0.9);
    }
    const pt = rotY(0, 0.02, yaw);
    box(b, x + pt[0], H + 0.03, z + pt[1], W + 0.2, 0.09, 0.09, yaw, M.METAL, 0.9);
    // 문짝
    box(b, x, H / 2 - 0.02, z, W, H, T, yaw, mat || M.WOOD, 0.95);
    // 패널
    box(b, x, H * 0.72, z + 0.03, W - 0.24, H * 0.3, 0.02, yaw, mat || M.WOOD, 1);
    box(b, x, H * 0.32, z + 0.03, W - 0.24, H * 0.26, 0.02, yaw, mat || M.WOOD, 1);
    // 문패(번호) + 손잡이
    const nr = rotY(0, 0.04, yaw);
    plate(b, x + nr[0], 1.62, z + nr[1], 0.26, 0.14, yaw, ((num || 0) % 13) || 13);
    box(b, x + rotY(W / 2 - 0.13, 0, yaw)[0], 1.0, z + rotY(W / 2 - 0.13, 0, yaw)[1] + 0.05, 0.04, 0.04, 0.09, yaw, M.BRASS, 1);
  }

  function cable(b, x, y, z, len, axis) {
    box(b, x, y, z, axis === 'x' ? len : 0.02, 0.02, axis === 'z' ? len : 0.02, 0, M.SHADOW, 0.5);
  }

  NS.MESH = {
    M, Builder, box, cylinder, rotY, locker, crate, chair, gurney, bucket, desk,
    pillar, pipeRun, poster, extinguisher, ceilingLight, exitSign, cable, sideDoor,
    cabinet, board, trash, plate
  };
})(window.NS);
