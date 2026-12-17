/* 바이스 6 : 레오니다 — 건물 실내(Interior) 탐험 시스템
   도시의 입구 문 앞에서 E(또는 문으로 걸어 들어가면) 실제 3D 실내 공간으로 전환되고,
   진열대·카운터·바·금고·링·열차 사이를 걸어 다니며 상호작용한 뒤 출구로 나온다.
   실내는 도시 밖 먼 좌표에 각각 하나씩 지어 두고(원점 기준 회전 배치), 들어갈 때 그 방으로 이동한다.
   2D 폴백에서도 실내 평면도 + 가구 + 사람으로 같은 공간을 보여준다. */
(function () {
  const VC6 = window.VC6;
  const U = VC6.U;
  const City = VC6.City;
  const TX = (VC6.TexAtlas && VC6.TexAtlas.ID) || {};
  const I = (VC6.Interior = {});
  const PI = Math.PI;

  const S = (I.state = { id: null, cool: 0, t: 0, ride: 0, rideTo: null, seen: {} });
  const LIST = (I.LIST = []);

  // ───────────────────────────── 좌표 변환 (실내 로컬 → 월드, 90° 단위 회전)
  function rot(x, z, k) {
    if (k === 1) return [-z, x];
    if (k === 2) return [-x, -z];
    if (k === 3) return [z, -x];
    return [x, z];
  }

  // ───────────────────────────── 빌더 (프림 기록 + 충돌체 + 조명 + NPC + 구역)
  function Builder(it) {
    this.it = it;
    this.prims = it.prims = [];
    this.zones = it.zones = [];
    this.npcs = it.npcs = [];
    this.lights = it.lights = [];
    this.spots = it.spots = [];
    this.signs = it.signs = [];
    this.colliders = it.colliders = [];
    this.k = it.k;
    this.ox = it.ox;
    this.oz = it.oz;
  }
  const BP = Builder.prototype;
  BP.w = function (lx, lz) { const r = rot(lx, lz, this.k); return [this.ox + r[0], this.oz + r[1]]; };
  BP.rect = function (x0, x1, z0, z1) {
    const a = this.w(x0, z0), b = this.w(x1, z1);
    return { x0: Math.min(a[0], b[0]), x1: Math.max(a[0], b[0]), z0: Math.min(a[1], b[1]), z1: Math.max(a[1], b[1]) };
  };
  BP.box = function (x0, x1, y0, y1, z0, z1, col, opt) {
    opt = opt || {};
    const r = this.rect(x0, x1, z0, z1);
    this.prims.push({ t: 'box', x0: r.x0, x1: r.x1, y0: y0, y1: y1, z0: r.z0, z1: r.z1, c: col, e: opt.e || 0, tile: opt.tile == null ? -1 : opt.tile, sc: opt.sc || 3 });
    if (opt.solid) this.colliders.push({ x0: r.x0, x1: r.x1, z0: r.z0, z1: r.z1, h: y1, tag: 'interior' });
    return this;
  };
  BP.cyl = function (cx, cy, cz, r0, r1, len, seg, col, opt) {
    opt = opt || {};
    const p = this.w(cx, cz);
    this.prims.push({ t: 'cyl', x: p[0], y: cy, z: p[1], r0: r0, r1: r1, len: len, seg: seg, c: col, e: opt.e || 0 });
    if (opt.solid) {
      const rr = Math.max(r0, r1);
      this.colliders.push({ x0: p[0] - rr, x1: p[0] + rr, z0: p[1] - rr, z1: p[1] + rr, h: cy + len / 2, tag: 'interior' });
    }
    return this;
  };
  BP.sph = function (cx, cy, cz, rx, ry, rz, seg, rings, col, opt) {
    opt = opt || {};
    const p = this.w(cx, cz);
    this.prims.push({ t: 'sph', x: p[0], y: cy, z: p[1], rx: rx, ry: ry, rz: rz, seg: seg, rings: rings, c: col, e: opt.e || 0 });
    return this;
  };
  BP.light = function (x, y, z, sx, sy, col, a) {
    const p = this.w(x, z);
    this.lights.push({ x: p[0], y: y, z: p[1], sx: sx, sy: sy, c: col, a: a });
    return this;
  };
  BP.pool = function (x, y, z, r, col, a) {
    const p = this.w(x, z);
    this.lights.push({ x: p[0], y: y, z: p[1], pool: r, c: col, a: a });
    return this;
  };
  BP.spot = function (x, y, z, tx, ty, tz, col, a) {
    const p = this.w(x, z), q = this.w(tx, tz);
    this.spots.push({ x: p[0], y: y, z: p[1], tx: q[0], ty: ty, tz: q[1], c: col, a: a });
    return this;
  };
  BP.sign = function (text, col, x, y, z, w2, h2, yaw) {
    const p = this.w(x, z);
    this.signs.push({ text: text, color: col, x: p[0], y: y, z: p[1], w: w2, h: h2, yaw: (yaw == null ? PI / 2 : yaw) + this.k * PI / 2 });
    return this;
  };
  BP.npc = function (x, z, hd, role, shirt, opt) {
    const p = this.w(x, z);
    this.npcs.push(Object.assign({
      x: p[0], z: p[1], bx: p[0], bz: p[1], h: (hd || 0) + this.k * PI / 2,
      role: role || 'patron', shirt: shirt == null ? 3 : shirt, phase: Math.random() * 6.28, walk: Math.random() * 6
    }, opt || {}));
    return this;
  };
  BP.zone = function (x, z, r, label, act, arg) {
    const p = this.w(x, z);
    this.zones.push({ x: p[0], z: p[1], r: r, label: label, act: act, arg: arg || null });
    return this;
  };
  BP.solid = function (x0, x1, z0, z1, hgt) {
    const r = this.rect(x0, x1, z0, z1);
    this.colliders.push({ x0: r.x0, x1: r.x1, z0: r.z0, z1: r.z1, h: hgt, tag: 'interior' });
    return this;
  };
  // 벽 + 바닥 + 천장 + 출입문 기본 골조
  BP.shell = function (o) {
    const W = this.it.w / 2, D = this.it.d / 2, H = this.it.h, t = 0.34, dw = 2.7;
    const wc = o.wall || [0.62, 0.62, 0.66], trim = o.trim || [0.35, 0.9, 1];
    this.box(-W, W, -0.14, 0, -D, D, o.floor || [0.34, 0.34, 0.38], { tile: o.floorTile == null ? TX.TILE : o.floorTile, sc: o.floorScale || 3.2 });
    this.box(-W, W, H, H + 0.32, -D, D, o.ceil || [0.09, 0.09, 0.12]);
    this.box(-W, W, 0, H, -D, -D + t, wc, { solid: true });
    this.box(-W, -W + t, 0, H, -D, D, wc, { solid: true });
    this.box(W - t, W, 0, H, -D, D, wc, { solid: true });
    this.box(-W, -dw / 2, 0, H, D - t, D, wc, { solid: true });
    this.box(dw / 2, W, 0, H, D - t, D, wc, { solid: true });
    this.box(-dw / 2, dw / 2, 2.62, H, D - t, D, wc);
    // 걸레받이 + 네온 몰딩
    this.box(-W + t, W - t, 0.01, 0.14, -D + t, -D + t + 0.07, trim, { e: 0.35 });
    this.box(-W + t, -W + t + 0.07, 0.01, 0.14, -D + t, D - t, trim, { e: 0.35 });
    this.box(W - t - 0.07, W - t, 0.01, 0.14, -D + t, D - t, trim, { e: 0.35 });
    // 출입문 프레임 + 유리문(열린 상태)
    this.box(-dw / 2 - 0.14, -dw / 2, 0, 2.75, D - t - 0.08, D - t + 0.04, trim, { e: 0.2 });
    this.box(dw / 2, dw / 2 + 0.14, 0, 2.75, D - t - 0.08, D - t + 0.04, trim, { e: 0.2 });
    this.box(-dw / 2 - 0.14, dw / 2 + 0.14, 2.62, 2.8, D - t - 0.08, D - t + 0.04, trim, { e: 0.75 });
    this.box(-dw / 2, -dw / 2 + 0.12, 0.1, 2.5, D - t + 0.02, D - t + 0.1, [0.55, 0.7, 0.8], { e: 0.35 });
    this.box(dw / 2 - 0.12, dw / 2, 0.1, 2.5, D - t + 0.02, D - t + 0.1, [0.55, 0.7, 0.8], { e: 0.35 });
    // 입구 매트 + 바닥 표시
    this.box(-1.7, 1.7, 0, 0.035, D - 2.8, D - 0.5, [0.12, 0.12, 0.16]);
    this.light(0, 2.5, D - 1.3, 1.8, 0.7, [1, 0.92, 0.74], 0.2);
    return this;
  };
  // 천장 조명 줄
  BP.ceilLights = function (n, col, inten) {
    const W = this.it.w / 2, D = this.it.d / 2, H = this.it.h;
    const c = col || [1, 0.95, 0.84];
    for (let i = 0; i < n; i++) {
      const x = -W + (this.it.w * (i + 0.5)) / n;
      this.box(x - 1.5, x + 1.5, H - 0.16, H - 0.05, -1.4, 1.4, [0.92, 0.9, 0.86], { e: 0.55 });
      this.light(x, H - 0.3, 0, 1.7, 0.6, c, (inten == null ? 0.16 : inten * 0.38));
      this.pool(x, 0.045, 0, 4.0, c, (inten == null ? 0.09 : inten * 0.18));
    }
    return this;
  };

  // ───────────────────────────── 복싱 링 (지하 격투장 · 도장 공용)
  function buildRing(h, cx, cz, rw, opt) {
    opt = opt || {};
    const acc = opt.accent || [1, 0.3, 0.35];
    const canvasC = opt.canvas || [0.88, 0.86, 0.82], ropeC = opt.rope || [0.94, 0.94, 0.98];
    // 아프론 + 매트
    h.box(cx - rw - 1.0, cx + rw + 1.0, 0.02, 0.8, cz - rw - 1.0, cz + rw + 1.0, [0.13, 0.13, 0.17], { solid: true });
    h.box(cx - rw, cx + rw, 0.8, 0.96, cz - rw, cz + rw, canvasC);
    h.box(cx - rw + 0.25, cx + rw - 0.25, 0.96, 0.975, cz - rw + 0.25, cz + rw - 0.25, [0.78, 0.2, 0.24]);
    // 코너 포스트 + 로프
    for (const sx of [-1, 1]) {
      for (const sz of [-1, 1]) {
        h.cyl(cx + sx * rw, 1.85, cz + sz * rw, 0.14, 0.12, 1.9, 8, [0.52, 0.52, 0.58], {});
        h.cyl(cx + sx * rw, 2.92, cz + sz * rw, 0.2, 0.2, 0.26, 8, acc, { e: 0.9 });
        h.light(cx + sx * rw, 3.15, cz + sz * rw, 1.1, 0.8, acc, 0.5);
      }
    }
    for (const y of [1.35, 1.85, 2.35]) {
      h.box(cx - rw, cx + rw, y - 0.05, y + 0.05, cz - rw - 0.1, cz - rw, ropeC, { e: 0.2 });
      h.box(cx - rw, cx + rw, y - 0.05, y + 0.05, cz + rw, cz + rw + 0.1, ropeC, { e: 0.2 });
      h.box(cx - rw - 0.1, cx - rw, y - 0.05, y + 0.05, cz - rw, cz + rw, ropeC, { e: 0.2 });
      h.box(cx + rw, cx + rw + 0.1, y - 0.05, y + 0.05, cz - rw, cz + rw, ropeC, { e: 0.2 });
    }
    // 스포트라이트 4기 (링 위 사선 빛줄기)
    for (const sx of [-1, 1]) {
      for (const sz of [-1, 1]) {
        const lx = cx + sx * (rw + 2.4), lz = cz + sz * (rw + 2.4);
        h.cyl(lx, h.it.h - 0.65, lz, 0.22, 0.3, 0.3, 8, [0.18, 0.18, 0.22], {});
        h.light(lx, h.it.h - 0.55, lz, 0.9, 0.7, opt.spotC || [1, 0.96, 0.86], 0.95);
        h.spot(lx, h.it.h - 0.6, lz, cx + sx * rw * 0.4, 1.0, cz + sz * rw * 0.4, [1, 0.94, 0.8], 0.16);
      }
    }
    h.pool(cx, 0.05, cz, rw + 2.2, [1, 0.94, 0.82], 0.2);
    return this;
  }

  // ───────────────────────────── 실내 정의
  const DEFS = [
    // ① 24시 편의점 ------------------------------------------------------------
    {
      id: 'store', name: '24H 마트', icon: '🏪', kind: 'shop',
      door: { x: -50, z: 96.9, k: 0, ox: 0, oz: 1.3 },
      w: 18, d: 14, h: 3.8,
      build(h) {
        const D = 7, W = 9, H = 3.8;
        h.shell({ wall: [0.58, 0.6, 0.58], floor: [0.30, 0.31, 0.34], floorTile: TX.TILE, ceil: [0.12, 0.12, 0.15], trim: [0.3, 1, 0.62] });
        h.ceilLights(4, [0.96, 1, 0.95], 0.46);
        // 뒤쪽 냉장고 진열
        for (let i = 0; i < 4; i++) {
          const x0 = 1.4 + i * 1.95, x1 = x0 + 1.8;
          h.box(x0, x1, 0.04, 2.35, -D + 0.36, -D + 1.05, [0.42, 0.5, 0.56]);
          h.box(x0 + 0.08, x1 - 0.08, 0.45, 2.2, -D + 1.05, -D + 1.09, [0.6, 0.86, 0.96], { e: 0.55 });
          for (let s = 0; s < 3; s++) h.box(x0 + 0.12, x1 - 0.12, 0.6 + s * 0.55, 0.66 + s * 0.55, -D + 1.0, -D + 1.06, [0.8, 0.9, 0.95], { e: 0.25 });
          h.box(x0 + 0.14, x0 + 0.22, 1.0, 1.8, -D + 1.09, -D + 1.15, [0.85, 0.87, 0.9]);
          for (let s = 0; s < 3; s++) h.box(x0 + 0.35, x1 - 0.35, 0.5 + s * 0.5, 0.9 + s * 0.5, -D + 1.06, -D + 1.1, [[1, 0.5, 0.45], [0.5, 0.85, 1], [1, 0.85, 0.4]][s], { e: 0.2 });
        }
        // 매대 3줄 (상품)
        const cans = [[0.95, 0.35, 0.3], [0.3, 0.7, 0.95], [1, 0.82, 0.3], [0.45, 0.9, 0.55], [0.9, 0.5, 0.9], [1, 0.6, 0.3]];
        for (let r = 0; r < 3; r++) {
          const z0 = -4.0 + r * 2.7;
          h.box(-6.6, -0.8, 0.04, 0.95, z0, z0 + 1.1, [0.56, 0.56, 0.6]);
          h.box(-6.6, -0.8, 1.55, 1.62, z0, z0 + 1.1, [0.7, 0.7, 0.74]);
          h.box(-6.55, -0.85, 0.95, 1.0, z0 + 0.05, z0 + 1.05, [0.4, 0.4, 0.45]);
          for (let i = 0; i < 7; i++) {
            const bx = -6.4 + i * 0.8;
            h.box(bx, bx + 0.55, 1.0, 1.35, z0 + 0.2, z0 + 0.9, cans[(i + r) % cans.length], { e: 0.1 });
            h.box(bx, bx + 0.55, 1.62, 1.9, z0 + 0.2, z0 + 0.9, cans[(i + r + 2) % cans.length], { e: 0.1 });
          }
          h.solid(-6.6, -0.8, z0, z0 + 1.1, 1.62);
        }
        // 계산대 (오른쪽 앞) + 점원 자리
        h.box(2.4, 6.6, 0.04, 1.12, 2.6, 3.7, [0.26, 0.32, 0.38], { solid: true });
        h.box(2.3, 6.7, 1.12, 1.22, 2.52, 3.78, [0.82, 0.85, 0.86]);
        h.box(3.3, 4.1, 1.22, 1.62, 2.9, 3.3, [0.14, 0.14, 0.18]);
        h.box(3.35, 4.05, 1.45, 1.58, 2.94, 3.0, [0.4, 1, 0.8], { e: 1 });
        h.box(5.2, 6.0, 1.22, 1.4, 2.9, 3.3, [0.2, 0.2, 0.24]);
        h.light(4.4, 1.75, 3.0, 1.2, 0.7, [0.5, 1, 0.85], 0.28);
        // 담배 · 상품 진열 (계산대 뒤)
        h.box(2.6, 6.4, 0.03, 1.0, 0.7, 1.05, [0.18, 0.18, 0.22], { solid: true });
        for (let i = 0; i < 6; i++) h.box(2.8 + i * 0.6, 3.2 + i * 0.6, 1.0, 1.55, 0.74, 1.0, [[0.9, 0.8, 0.2], [0.85, 0.85, 0.9], [0.3, 0.6, 0.9]][i % 3], { e: 0.15 });
        // ATM (오른쪽 벽)
        h.box(7.6, 8.6, 0.04, 2.0, -2.6, -1.4, [0.2, 0.24, 0.3], { solid: true });
        h.box(7.54, 7.6, 1.15, 1.75, -2.45, -1.55, [0.35, 0.85, 0.95], { e: 0.85 });
        h.box(7.54, 7.6, 0.55, 0.95, -2.45, -1.55, [0.75, 0.78, 0.82], {});
        h.light(7.2, 1.5, -2.0, 1.0, 0.8, [0.4, 0.9, 1], 0.24);
        // 창가 냉동고
        h.box(-8.6, -4.2, 0.04, 1.15, -D + 0.4, -D + 2.4, [0.35, 0.42, 0.5], {});
        h.box(-8.55, -4.25, 1.15, 1.22, -D + 0.45, -D + 2.35, [0.7, 0.9, 1], { e: 0.3 });
        // 간판 + 가격 표지
        h.sign('24H MART', [0.4, 1, 0.7], 0, 3.1, -D + 0.42, 9, 1.1, PI / 2);
        h.sign('OPEN', [1, 0.45, 0.5], -6.6, 2.6, -D + 0.42, 2.4, 0.7, PI / 2);
        // NPC · 구역
        h.npc(4.6, 2.0, PI / 2, 'clerk', 2, { name: '점원' });
        h.npc(-4.2, -0.4, -PI / 2, 'patron', 5);
        h.zone(4.6, 4.4, 2.6, '계산대 — 구매 / 금고 털기', 'shop');
        h.zone(7.0, -2.0, 1.9, 'ATM — 인출 / 해킹', 'atm', 'atm_store');
        h.zone(-4.0, 1.2, 2.2, '진열대 — 상품 보기', 'shelf');
      }
    },
    // ② NEON PALMS 클럽 -------------------------------------------------------
    {
      id: 'club', name: 'NEON PALMS 클럽', icon: '🪩', kind: 'club',
      door: { x: 31, z: 55.4, k: 2, ox: 0, oz: -1 },
      w: 24, d: 20, h: 7,
      build(h) {
        const W = 12, D = 10, H = 7;
        h.shell({ wall: [0.16, 0.1, 0.24], floor: [0.12, 0.1, 0.18], floorTile: TX.PLASTER, ceil: [0.08, 0.06, 0.12], trim: [1, 0.28, 0.62] });
        h.ceilLights(3, [0.8, 0.5, 1], 0.2);
        // 댄스플로어 (발광 타일)
        const tileC = [[1, 0.3, 0.7], [0.35, 0.85, 1], [0.7, 0.4, 1], [1, 0.85, 0.3]];
        for (let ix = 0; ix < 6; ix++) {
          for (let iz = 0; iz < 6; iz++) {
            const x = -5.2 + ix * 1.75, z = -5.2 + iz * 1.75;
            h.box(x, x + 1.6, 0.03, 0.09, z, z + 1.6, tileC[(ix + iz) % 4], { e: 0.55 });
          }
        }
        h.pool(0, 0.06, 0, 8.6, [0.85, 0.4, 1], 0.3);
        // DJ 부스 (뒤 왼쪽, 단상)
        h.box(-11.4, -6.4, 0.02, 0.7, -D + 0.5, -6.2, [0.1, 0.1, 0.14], { solid: true });
        h.box(-10.6, -7.2, 0.7, 1.25, -D + 1.2, -7.4, [0.2, 0.2, 0.26]);
        h.box(-10.4, -7.4, 1.25, 1.32, -D + 1.4, -7.6, [0.3, 0.9, 1], { e: 1 });
        h.cyl(-9.0, 1.5, -8.4, 0.32, 0.32, 0.2, 12, [0.14, 0.14, 0.18], {});
        h.box(-11.2, -10.6, 0.7, 3.4, -D + 0.4, -D + 1.0, [0.1, 0.1, 0.14]);
        h.box(-11.2, -10.6, 1.2, 3.2, -D + 1.0, -D + 1.06, [1, 0.3, 0.7], { e: 0.5 });
        h.box(-7.2, -6.6, 0.7, 3.4, -D + 0.4, -D + 1.0, [0.1, 0.1, 0.14]);
        h.box(-7.2, -6.6, 1.2, 3.2, -D + 1.0, -D + 1.06, [0.35, 0.85, 1], { e: 0.5 });
        h.light(-9, 2.4, -8.0, 1.8, 1.1, [1, 0.4, 0.75], 0.3);
        h.npc(-9.0, -7.9, -PI / 2, 'dj', 7, { name: 'DJ' });
        // 바 (왼쪽 벽)
        h.box(-W + 0.4, -W + 3.6, 0.02, 1.2, -4.5, 5.4, [0.14, 0.1, 0.1], { solid: true });
        h.box(-W + 0.3, -W + 3.8, 1.2, 1.32, -4.7, 5.6, [0.24, 0.18, 0.16]);
        h.box(-W + 0.3, -W + 3.8, 1.18, 1.24, -4.7, 5.6, [1, 0.45, 0.2], { e: 0.9 });
        for (let i = 0; i < 16; i++) {
          const z = -4.2 + i * 0.6;
          const cc = [[0.9, 0.5, 0.2], [0.4, 0.9, 0.6], [0.85, 0.85, 0.9], [1, 0.3, 0.5]][i % 4];
          h.cyl(-W + 1.4, 1.55 + (i % 3) * 0.42, z, 0.07, 0.05, 0.34, 6, cc, { e: 0.35 });
        }
        h.box(-W + 0.3, -W + 1.0, 1.35, 2.9, -4.6, 5.7, [0.12, 0.1, 0.14]);
        h.box(-W + 1.0, -W + 1.06, 1.5, 2.7, -4.4, 5.5, [1, 0.6, 0.25], { e: 0.4 });
        h.light(-W + 2.0, 2.3, 0.5, 2.0, 1.2, [1, 0.6, 0.3], 0.28);
        h.npc(-W + 4.3, 0.6, PI, 'bartender', 1, { name: '바텐더' });
        // VIP 소파 (오른쪽)
        for (let i = 0; i < 2; i++) {
          const z = -2.0 + i * 4.6;
          h.box(W - 5.0, W - 1.2, 0.02, 0.55, z, z + 2.6, [0.3, 0.12, 0.3], { solid: true });
          h.box(W - 5.0, W - 1.2, 0.55, 1.0, z, z + 0.45, [0.36, 0.15, 0.36]);
          h.box(W - 5.0, W - 1.2, 0.02, 0.45, z + 2.2, z + 2.6, [0.36, 0.15, 0.36]);
          h.cyl(W - 3.1, 0.06, z + 1.3, 0.7, 0.7, 0.06, 12, [0.5, 0.2, 0.5], {});
          h.npc(W - 3.2, z + 1.2, -PI / 2, 'vip', 4);
        }
        // 스피커 스택 + 조명 트러스
        for (const sz of [-1, 1]) {
          for (let k = 0; k < 2; k++) {
            const x = 2.0 + k * 1.4;
            h.box(x, x + 1.2, 0.02, 2.4, sz < 0 ? -6.6 : 5.4, sz < 0 ? -5.4 : 6.6, [0.1, 0.1, 0.13], { solid: true });
            h.box(x + 0.12, x + 1.08, 0.3, 1.0, sz < 0 ? -6.62 : 6.62, sz < 0 ? -6.56 : 6.68, [0.2, 0.2, 0.26]);
          }
          h.light(2.6 + (sz > 0 ? 0 : 0), 2.6, sz < 0 ? -6.0 : 6.0, 1.6, 1.4, sz < 0 ? [0.5, 0.5, 1] : [1, 0.4, 0.6], 0.35);
        }
        // 천장 스포트라이트 (춤추는 빛)
        const spotC = [[1, 0.35, 0.7], [0.4, 0.9, 1], [1, 0.85, 0.35], [0.75, 0.45, 1]];
        for (let i = 0; i < 4; i++) {
          const sx = -6 + i * 4, sz = i % 2 ? -4 : 4;
          h.cyl(sx, H - 0.5, sz, 0.2, 0.26, 0.4, 8, [0.1, 0.1, 0.14], {});
          h.light(sx, H - 0.45, sz, 0.8, 0.6, spotC[i], 0.9);
          h.spot(sx, H - 0.5, sz, sx * 0.3, 0.2, sz * 0.3, spotC[i], 0.2);
        }
        // 입구 쪽 (경비 + 초대 표지)
        h.npc(3.6, D - 1.8, -PI / 2, 'bouncer', 0, { name: '경비' });
        h.box(4.4, 4.7, 0, 1.1, D - 3.4, D - 3.1, [0.5, 0.5, 0.56], {});
        h.sign('NEON PALMS', [1, 0.3, 0.7], 0, H - 1.1, -D + 0.4, 13, 1.5, PI / 2);
        h.sign('VIP', [1, 0.85, 0.3], W - 1.2, 3.0, 0, 3.2, 1.0, -PI / 2);
        // 댄서들
        const dn = [[-1.6, 0.4], [1.4, -1.4], [0.2, 2.2], [-2.8, -2.6], [2.6, 1.0]];
        for (let i = 0; i < dn.length; i++) h.npc(dn[i][0], dn[i][1], (i % 2 ? 0.4 : -0.6), 'dancer', i + 2);
        h.zone(-9.0, -6.6, 2.2, 'DJ 부스 — 음악 / 조명', 'dj');
        h.zone(-W + 4.6, 1.2, 2.4, '바 — 음료 / 판돈', 'bar');
        h.zone(0, 0, 3.6, '댄스플로어 — 춤추기', 'dance');
        h.zone(W - 3.2, 0.8, 2.6, 'VIP 라운지', 'vip');
      }
    },
    // ③ VICE BANK -------------------------------------------------------------
    {
      id: 'bank', name: '바이스 은행', icon: '🏦', kind: 'bank',
      door: { x: -90, z: -92.9, k: 2, ox: 0, oz: -1 },
      w: 22, d: 18, h: 6.4,
      build(h) {
        const W = 11, D = 9, H = 6.4;
        h.shell({ wall: [0.78, 0.74, 0.66], floor: [0.74, 0.72, 0.66], floorTile: TX.STONE, ceil: [0.55, 0.52, 0.46], trim: [0.6, 0.85, 1], floorScale: 2.6 });
        h.ceilLights(4, [1, 0.96, 0.86], 0.4);
        // 대리석 기둥 4개
        for (const x of [-6.2, 6.2]) {
          for (const z of [-3.4, 2.2]) {
            h.cyl(x, 3.0, z, 0.42, 0.36, 6.0, 12, [0.86, 0.84, 0.78], { solid: true });
            h.cyl(x, 0.08, z, 0.55, 0.55, 0.16, 12, [0.7, 0.68, 0.62], {});
            h.cyl(x, 6.0, z, 0.5, 0.5, 0.18, 12, [0.7, 0.68, 0.62], {});
          }
        }
        // 출납창구 (뒤 벽) + 유리
        h.box(-8.0, 8.0, 0.04, 1.15, -D + 0.5, -D + 2.0, [0.3, 0.26, 0.2], { solid: true });
        h.box(-8.1, 8.1, 1.15, 1.28, -D + 0.6, -D + 2.15, [0.36, 0.3, 0.24]);
        h.box(-8.0, 8.0, 1.28, 3.1, -D + 1.1, -D + 1.2, [0.5, 0.78, 0.9], { e: 0.3 });
        for (let i = 0; i < 4; i++) {
          const x = -6.8 + i * 4.4;
          h.box(x + 1.3, x + 1.45, 1.28, 3.1, -D + 1.0, -D + 1.3, [0.24, 0.2, 0.16]);
          h.box(x + 0.1, x + 1.2, 1.55, 1.62, -D + 1.9, -D + 2.1, [0.85, 0.85, 0.82]);
          h.box(x + 0.2, x + 1.1, 1.28, 1.5, -D + 1.95, -D + 2.05, [0.12, 0.12, 0.16]);
          h.light(x + 0.6, 2.2, -D + 2.2, 1.4, 0.9, [1, 0.94, 0.8], 0.35);
        }
        h.npc(-2.4, -D + 2.9, PI / 2, 'teller1', 3, { name: '출납원' });
        h.npc(2.0, -D + 2.9, PI / 2, 'teller2', 6, { name: '출납원' });
        // 대기 줄 로프 + 바닥 유도선
        for (let i = 0; i < 5; i++) {
          h.cyl(-1.6, 0.5, 2.0 - i * 1.4, 0.08, 0.08, 0.9, 6, [0.75, 0.65, 0.3], {});
          h.box(-1.7, -1.5, 0.85, 0.92, 1.4 - i * 1.4, 2.0 - i * 1.4, [0.7, 0.15, 0.2], {});
        }
        // 금고 (뒤 오른쪽, 원형 강철문)
        h.box(5.6, 10.4, 0.02, 4.6, -D + 2.2, -D + 4.6, [0.34, 0.35, 0.38], { solid: true });
        h.box(6.0, 10.0, 1.0, 3.9, -D + 4.6, -D + 4.75, [0.42, 0.44, 0.48]);
        h.cyl(8.0, 2.45, -D + 4.8, 1.25, 1.25, 0.24, 18, [0.3, 0.32, 0.36], {});
        h.cyl(8.0, 2.45, -D + 4.95, 0.9, 0.9, 0.2, 18, [0.55, 0.57, 0.62], {});
        h.cyl(8.0, 2.45, -D + 5.08, 0.16, 0.16, 0.22, 10, [0.8, 0.7, 0.3], {});
        for (const a of [0, 1.57, 3.14, 4.71]) {
          h.box(8.0 + Math.cos(a) * 0.55 - 0.06, 8.0 + Math.cos(a) * 0.55 + 0.06, 2.39, 2.51, -D + 5.0, -D + 5.14, [0.6, 0.62, 0.66], {});
        }
        h.light(8.0, 3.4, -D + 4.9, 1.6, 1.2, [0.5, 0.85, 1], 0.45);
        // 금괴 · 지폐 더미
        for (let i = 0; i < 12; i++) {
          const x = 6.6 + (i % 4) * 0.9, z = -D + 2.6 + Math.floor(i / 4) * 0.6;
          h.box(x, x + 0.7, 0.05 + (i % 3) * 0.14, 0.19 + (i % 3) * 0.14, z, z + 0.45, [0.95, 0.8, 0.25], { e: 0.25 });
        }
        h.pool(8.0, 0.06, -D + 3.2, 3.0, [1, 0.85, 0.4], 0.18);
        // ATM + 안내 데스크
        h.box(-W + 1.0, -W + 2.6, 0.02, 2.0, 4.4, 5.4, [0.22, 0.24, 0.3], { solid: true });
        h.box(-W + 1.15, -W + 2.45, 1.1, 1.7, 4.32, 4.38, [0.4, 0.85, 1], { e: 0.85 });
        h.light(-W + 1.8, 1.5, 4.3, 1.2, 0.9, [0.45, 0.9, 1], 0.35);
        h.npc(-7.0, 3.4, -PI / 2, 'guard', 0, { gear: 'gear_cop', headGear: 'head_cop', name: '경비원', gun: false });
        // 촬영 금지 표지 · 은행 간판
        h.sign('VICE BANK', [0.5, 1, 0.7], 0, H - 1.3, -D + 0.45, 14, 1.5, PI / 2);
        h.sign('VAULT', [1, 0.85, 0.3], 8.0, 4.3, -D + 4.5, 4.2, 0.9, PI / 2);
        h.zone(8.0, -D + 3.0, 2.8, '금고 — 드릴로 열기', 'vault');
        h.zone(-W + 2.0, 3.4, 2.0, 'ATM — 인출 / 해킹', 'atm', 'atm_bank');
        h.zone(-1.6, -D + 3.2, 2.6, '출납창구 — 송금 / 예금', 'teller');
      }
    },
    // ④ VCPD 경찰서 -----------------------------------------------------------
    {
      id: 'police', name: 'VCPD 경찰서', icon: '🚔', kind: 'police',
      door: { x: -10, z: 15.2, k: 2, ox: 0, oz: -1 },
      w: 22, d: 18, h: 5.4,
      build(h) {
        const W = 11, D = 9, H = 5.4;
        h.shell({ wall: [0.74, 0.78, 0.84], floor: [0.52, 0.55, 0.6], floorTile: TX.TILE, ceil: [0.5, 0.53, 0.58], trim: [0.25, 0.5, 1], floorScale: 2.4 });
        h.ceilLights(4, [0.92, 0.96, 1], 0.5);
        // 안내 데스크 (가운데)
        h.box(-4.2, 4.2, 0.02, 1.15, 1.0, 2.6, [0.24, 0.3, 0.42], { solid: true });
        h.box(-4.3, 4.3, 1.15, 1.24, 0.9, 2.7, [0.78, 0.82, 0.88]);
        h.box(-1.0, 0.2, 1.24, 1.5, 1.3, 1.9, [0.14, 0.14, 0.18]);
        h.box(-0.95, 0.15, 1.32, 1.46, 1.28, 1.34, [0.4, 0.8, 1], { e: 0.9 });
        h.box(1.6, 3.2, 1.24, 1.34, 1.2, 2.4, [0.3, 0.32, 0.38]);
        h.npc(0.2, 0.4, PI / 2, 'sergeant', 0, { gear: 'gear_cop', headGear: 'head_cop', name: '근무 서장' });
        h.light(0, 2.0, 1.8, 2.4, 1.4, [0.85, 0.92, 1], 0.4);
        // 대기 벤치
        for (const x of [-8.4, 7.0]) {
          h.box(x, x + 2.6, 0.02, 0.5, 4.6, 5.4, [0.3, 0.34, 0.42], { solid: true });
          h.box(x, x + 2.6, 0.5, 1.0, 5.3, 5.4, [0.34, 0.38, 0.46]);
        }
        // 유치장 (왼쪽 벽, 철창)
        h.box(-W + 0.4, -4.8, 0.02, 3.2, -D + 0.5, -2.0, [0.42, 0.44, 0.48], { solid: true });
        for (let i = 0; i < 12; i++) {
          const x = -W + 0.6 + i * 0.52;
          h.box(x, x + 0.1, 0.1, 3.0, -2.05, -1.95, [0.6, 0.62, 0.68], {});
        }
        h.box(-W + 0.4, -4.8, 2.9, 3.15, -2.1, -1.9, [0.55, 0.57, 0.62], {});
        for (let i = 0; i < 3; i++) {
          const z = -7.6 + i * 1.9;
          h.box(-W + 0.8, -5.6, 0.02, 0.5, z, z + 1.4, [0.34, 0.3, 0.28], { solid: true });
          h.box(-W + 0.8, -5.6, 0.5, 0.62, z, z + 1.4, [0.5, 0.48, 0.5]);
        }
        h.npc(-8.0, -6.2, -PI / 2, 'inmate', 5);
        h.npc(-8.0, -4.2, -PI / 2, 'inmate', 6);
        h.light(-8.0, 3.6, -5.0, 2.2, 1.2, [0.9, 0.95, 1], 0.3);
        // 증거품 보관함 (뒤 오른쪽)
        h.box(4.4, 9.6, 0.02, 2.6, -D + 0.6, -D + 1.6, [0.3, 0.34, 0.4], { solid: true });
        for (let i = 0; i < 6; i++) {
          h.box(4.6 + i * 0.82, 5.2 + i * 0.82, 0.2, 2.4, -D + 1.6, -D + 1.66, [0.5, 0.54, 0.6], {});
          h.box(4.7 + i * 0.82, 5.1 + i * 0.82, 1.2, 1.3, -D + 1.66, -D + 1.7, [0.85, 0.7, 0.3], { e: 0.3 });
        }
        // 무기고 (뒤 오른쪽 끝, 철제 커튼)
        h.box(7.2, 10.4, 2.6, 4.4, -D + 0.4, -D + 1.8, [0.22, 0.24, 0.28], { solid: true });
        for (let i = 0; i < 8; i++) {
          const z = -D + 0.5 + i * 0.18;
          h.box(7.3, 10.3, 2.6, 4.3, z, z + 0.08, [0.35, 0.37, 0.42], {});
        }
        h.light(8.8, 3.4, -D + 1.2, 1.8, 1.2, [1, 0.4, 0.3], 0.4);
        // 게시판 · 간판
        h.sign('VCPD', [0.3, 0.6, 1], 0, H - 1.2, -D + 0.42, 10, 1.4, PI / 2);
        h.sign('WANTED', [1, 0.85, 0.3], 2.0, 3.4, -D + 0.42, 4.0, 1.0, PI / 2);
        h.zone(8.8, -D + 2.2, 2.2, '무기고 — 총기 탈취 (수배 ★3)', 'armory');
        h.zone(5.0, -D + 2.4, 2.4, '증거품 보관함 — 뒤지기 (수배 ★2)', 'evidence');
        h.zone(-8.0, -1.4, 2.4, '유치장 — 수감자 면회', 'jail');
        h.zone(0.2, 1.0, 2.6, '안내 데스크 — 수배 확인 / 신고', 'desk');
      }
    },
    // ⑤ 지하 격투장 (불법) ----------------------------------------------------
    {
      id: 'fight', name: '뒷골목 지하 격투장', icon: '🥊', kind: 'fight',
      door: { x: -96, z: 72.6, k: 0, ox: 0, oz: 1 },
      w: 26, d: 22, h: 9,
      build(h) {
        const W = 13, D = 11, H = 9;
        h.shell({ wall: [0.24, 0.23, 0.25], floor: [0.26, 0.25, 0.26], floorTile: TX.CONCRETE, ceil: [0.12, 0.12, 0.14], trim: [1, 0.35, 0.2], floorScale: 4 });
        h.ceilLights(3, [1, 0.85, 0.6], 0.18);
        // 콘크리트 기둥
        for (const x of [-9.0, 9.0]) for (const z of [-6.0, 4.4]) h.cyl(x, 4.5, z, 0.5, 0.5, 9.0, 8, [0.3, 0.3, 0.32], { solid: true });
        // 링
        buildRing(h, 0, -2.4, 4.2, { accent: [1, 0.3, 0.3], canvas: [0.82, 0.8, 0.78], spotC: [1, 0.95, 0.82] });
        // 관중 (링 둘레 3열)
        for (let i = 0; i < 16; i++) {
          const a = (i / 16) * PI * 2 + 0.2;
          const rr = 7.4 + (i % 3) * 0.9;
          const x = Math.cos(a) * rr, z = -2.4 + Math.sin(a) * rr * 0.92;
          if (z > D - 2.2) continue;
          h.npc(x, z, Math.atan2(-2.4 - z, -x), 'crowd', (i % 8) + 1, { cheer: 0.6 + (i % 3) * 0.2 });
        }
        // 관중석 단 (계단형)
        for (let i = 0; i < 3; i++) {
          const y = 0.02 + i * 0.32;
          h.box(-11.5, 11.5, y, y + 0.32, -D + 1.0, -D + 1.9 + i * 0.5, [0.2, 0.2, 0.22]);
        }
        // 판돈 걸기 창구
        h.box(8.6, 12.2, 0.02, 1.2, 4.6, 5.8, [0.2, 0.18, 0.16], { solid: true });
        h.box(8.5, 12.3, 1.2, 1.3, 4.5, 5.9, [0.3, 0.26, 0.22]);
        for (let i = 0; i < 5; i++) h.box(8.75 + i * 0.66, 9.25 + i * 0.66, 1.3, 1.6, 4.65, 5.75, [0.9, 0.85, 0.3], { e: 0.2 });
        h.box(9.4, 10.4, 1.3, 1.9, 5.0, 5.4, [0.12, 0.12, 0.16]);
        h.box(9.45, 10.35, 1.45, 1.85, 4.98, 5.02, [0.5, 1, 0.6], { e: 0.9 });
        h.npc(9.6, 5.9, -PI / 2, 'bookie', 2, { name: '부키' });
        h.light(9.8, 2.0, 5.2, 1.8, 1.2, [1, 0.85, 0.4], 0.4);
        // 바 (왼쪽 벽) · 술통
        h.box(-W + 0.4, -W + 3.4, 0.02, 1.15, 0.2, 7.0, [0.22, 0.16, 0.14], { solid: true });
        h.box(-W + 0.3, -W + 3.5, 1.15, 1.26, 0.1, 7.1, [0.32, 0.24, 0.2]);
        h.box(-W + 0.3, -W + 3.5, 1.13, 1.18, 0.1, 7.1, [1, 0.5, 0.2], { e: 0.8 });
        for (let i = 0; i < 4; i++) h.cyl(-W + 1.2 + i * 0.7, 0.55, 7.9, 0.45, 0.45, 1.1, 10, [0.35, 0.22, 0.14], {});
        h.light(-W + 2.0, 2.2, 3.4, 2.4, 1.6, [1, 0.6, 0.3], 0.35);
        h.npc(-W + 4.2, 3.4, PI, 'bartender', 1);
        // 낙서 · 현수막
        h.sign('FIGHT CLUB', [1, 0.3, 0.25], 0, H - 1.4, -D + 0.45, 12, 1.6, PI / 2);
        h.sign('NO RULES', [1, 0.85, 0.3], -W + 1.6, 3.2, 4.0, 5.0, 1.0, PI / 2);
        // 계단 입구 (문 쪽) 난간
        for (const x of [-2.2, 2.2]) {
          for (let i = 0; i < 4; i++) h.box(x - 0.06, x + 0.06, 0, 1.0, D - 3.4 + i * 0.7, D - 3.34 + i * 0.7, [0.45, 0.45, 0.48], {});
          h.box(x - 0.08, x + 0.08, 1.0, 1.08, D - 3.4, D - 1.4, [0.55, 0.55, 0.6], {});
        }
        h.zone(0, 1.2, 5.0, '링 — 판돈 3연전 (초급/중급/챔피언)', 'ring');
        h.zone(9.6, 4.4, 2.0, '판돈 창구', 'ring');
        h.zone(-W + 4.4, 3.4, 2.2, '지하 바 — 한 잔', 'bar');
      }
    }
  ];

  // ⑥ 지하철/KTX 역 (3곳 공통 템플릿) -----------------------------------------
  function stationDef(id, name, kind, door, dests) {
    return {
      id: id, name: name, icon: kind === 'KTX' ? '🚄' : '🚇', kind: 'station', station: kind,
      door: door, w: 52, d: 16, h: 5.4, dests: dests,
      build(h) {
        const W = 26, D = 8, H = 5.4;
        const acc = kind === 'KTX' ? [0.35, 0.7, 1] : [0.4, 1, 0.7];
        // 바닥 (승강장) + 선로
        h.box(-W, W, -0.14, 0, -D, D, [0.42, 0.43, 0.46], { tile: TX.CONCRETE, sc: 4 });
        h.box(-W, W, H, H + 0.32, -D, D, [0.2, 0.21, 0.24]);
        // 벽: 뒤(+z, 출입구) · 양옆 · 선로쪽(-z)은 터널 개구부
        h.box(-W, W, 0, H, D - 0.34, D, [0.6, 0.62, 0.64], { solid: true });
        h.box(-W, -W + 0.34, 0, H, -D, D, [0.55, 0.57, 0.6], { solid: true });
        h.box(W - 0.34, W, 0, H, -D, D, [0.55, 0.57, 0.6], { solid: true });
        h.box(-W, W, 0, H, -D, -D + 0.3, [0.17, 0.17, 0.2], { solid: true });
        // 터널 입구 (양 끝) — 열차가 이 벽을 통과해 들어온다
        for (const s of [-1, 1]) {
          const tx = s * (W - 0.4);
          h.box(tx - 3.6, tx + 3.6, 0, 3.3, -D + 0.3, -D + 0.36, [0.04, 0.04, 0.06], { e: 0.02 });
          h.box(tx - 3.9, tx + 3.9, 3.3, 3.6, -D + 0.28, -D + 0.42, [0.3, 0.3, 0.34]);
          h.light(tx, 3.0, -D + 1.0, 2.6, 1.2, [1, 0.9, 0.7], 0.3);
        }
        // 출입구 (뒤 벽 가운데) — 계단이 위로 올라간다
        h.box(-2.1, 2.1, 0, 3.4, D - 0.5, D - 0.34, [0.16, 0.17, 0.2], { e: 0.1 });
        for (let i = 0; i < 6; i++) {
          h.box(-2.0, 2.0, 0.02 + i * 0.01, 0.4 + i * 0.42, D - 2.4 + i * 0.34, D - 2.1 + i * 0.34, [0.5, 0.52, 0.55], { solid: false });
        }
        h.box(-2.3, -2.1, 0, 1.2, D - 2.6, D - 0.5, [0.7, 0.72, 0.75]);
        h.box(2.1, 2.3, 0, 1.2, D - 2.6, D - 0.5, [0.7, 0.72, 0.75]);
        h.light(0, 3.0, D - 1.6, 2.6, 1.2, [1, 0.95, 0.82], 0.45);
        // 선로 (승강장과 같은 높이의 궤도) — 안전선
        h.box(-W, W, 0, 0.05, -D, -2.0, [0.19, 0.19, 0.22]);
        h.box(-W, W, 0.02, 0.05, -2.35, -2.0, [0.95, 0.82, 0.2], { e: 0.35 });
        h.box(-W, W, 0.05, 0.1, -2.55, -2.35, [0.7, 0.7, 0.72]);
        // 레일 · 침목
        for (const rz of [-6.4, -3.6]) h.box(-W, W, 0.06, 0.14, rz - 0.08, rz + 0.08, [0.74, 0.74, 0.78], { e: 0.05 });
        for (let i = 0; i < 26; i++) {
          const x = -W + i * 2.0;
          h.box(x, x + 0.5, 0.03, 0.07, -7.2, -2.8, [0.27, 0.23, 0.19]);
        }
        h.box(-W, W, 0.02, 0.06, -D, -D + 0.5, [0.32, 0.32, 0.36]);
        // 승강장 기둥 + 벤치 + 노선도
        for (const x of [-18, -9, 9, 18]) {
          h.cyl(x, 2.7, 2.2, 0.35, 0.35, 5.4, 10, [0.66, 0.68, 0.7], { solid: true });
        }
        for (const x of [-13.5, 13.5]) {
          h.box(x - 2.4, x + 2.4, 0.02, 0.48, 4.2, 5.0, [0.3, 0.34, 0.4], { solid: true });
          h.box(x - 2.4, x + 2.4, 0.48, 1.05, 4.9, 5.0, [0.34, 0.38, 0.44]);
          h.box(x - 2.4, x + 2.4, 0.48, 0.56, 4.15, 5.0, [0.4, 0.44, 0.5]);
        }
        h.box(-6.5, -3.5, 1.4, 3.2, D - 0.42, D - 0.36, [0.1, 0.1, 0.14], { e: 0.2 });
        h.box(-6.4, -3.6, 1.5, 3.1, D - 0.45, D - 0.42, [0.85, 0.9, 0.95], { e: 0.35 });
        h.cyl(-1.2, 1.0, 4.6, 0.55, 0.55, 1.9, 10, [0.2, 0.26, 0.34], { solid: true });
        h.box(-1.7, -0.7, 1.2, 1.9, 4.3, 4.34, [0.5, 0.85, 1], { e: 0.7 });
        h.light(-1.2, 1.6, 4.2, 1.4, 1.0, [0.6, 0.9, 1], 0.35);
        // 천장 조명 + 매다는 안내판
        for (let i = 0; i < 5; i++) {
          const x = -20 + i * 10;
          h.box(x - 2.2, x + 2.2, H - 0.18, H - 0.06, -1.0, 1.6, [0.95, 0.94, 0.9], { e: 0.9 });
          h.light(x, H - 0.5, 0, 3.6, 1.6, [1, 0.96, 0.88], 0.3);
          h.pool(x, 0.04, 0, 5.0, [1, 0.96, 0.88], 0.12);
        }
        h.box(-3.4, 3.4, 3.4, 4.3, -0.2, 0.2, [0.08, 0.08, 0.12], { e: 0.3 });
        h.box(-3.3, 3.3, 3.45, 4.25, 0.2, 0.24, acc, { e: 0.85 });
        h.sign(name, acc, 0, 4.6, D - 0.4, 12, 1.2, PI / 2);
        h.sign('PLATFORM 1', acc, -12, 2.6, D - 0.4, 5.5, 0.8, PI / 2);
        // 터널 개구부 (양 끝) — 시각적 틀
        for (const x of [-W + 0.2, W - 0.2]) {
          h.box(x - 0.32, x + 0.32, 0, 3.6, -D, -D + 7.2, [0.08, 0.08, 0.1]);
        }
        h.zone(0, -3.6, 4.0, '열차 탑승 — 문이 열리면', 'train');
        h.zone(-1.2, 3.6, 2.0, '자판기 — 음료 $4', 'vend');
        h.zone(-5.0, 3.0, 2.4, '노선도', 'map');
      }
    };
  }

  const ST_DESTS = {
    st_dt: [['st_neon', '네온 스트립역'], ['st_air', '공항역 (KTX)']],
    st_neon: [['st_dt', '다운타운역'], ['st_air', '공항역 (KTX)']],
    st_air: [['st_dt', '다운타운역'], ['st_neon', '네온 스트립역']]
  };
  DEFS.push(stationDef('st_dt', '다운타운역', '지하철', { x: -70, z: -33.2, k: 2, ox: 0, oz: -1 }, ST_DESTS.st_dt));
  DEFS.push(stationDef('st_neon', '네온 스트립역', '지하철', { x: 30, z: 46.9, k: 2, ox: 0, oz: -1 }, ST_DESTS.st_neon));
  DEFS.push(stationDef('st_air', '공항역 (KTX)', 'KTX', { x: -160, z: 129.0, k: 0, ox: 0, oz: 1 }, ST_DESTS.st_air));

  // ───────────────────────────── 컴파일 (좌표 확정 · 충돌체 · 조명)
  function compile() {
    for (let i = 0; i < DEFS.length; i++) {
      const it = DEFS[i];
      it.idx = i;
      const k = it.door.k || 0;
      it.k = k;
      // 실내는 도시 밖 빈 땅에 지어 둔다 (도시 건물과 겹치지 않게)
      it.ox = 336 + i * 66;
      it.oz = 336;
      it.doorW = [it.door.x, it.door.z];
      // 복도(문 안쪽) 위치 · 나갈 때 위치
      const inside = rot(0, it.d / 2 - 3.0, k);
      it.spawn = [it.ox + inside[0], it.oz + inside[1]];
      const dIn = rot(0, it.d / 2 - 0.6, k);
      it.doorIn = [it.ox + dIn[0], it.oz + dIn[1]];
      // 실내 경계 상자 (카메라 가둠 · 2D)
      const c1 = rot(-it.w / 2, -it.d / 2, k), c2 = rot(it.w / 2, it.d / 2, k);
      it.aabb = {
        x0: it.ox + Math.min(c1[0], c2[0]), x1: it.ox + Math.max(c1[0], c2[0]),
        z0: it.oz + Math.min(c1[1], c2[1]), z1: it.oz + Math.max(c1[1], c2[1])
      };
      it.outPos = [it.door.x + (it.door.ox || 0) * 2.0, it.door.z + (it.door.oz || 1) * 2.0];
      it.outH = Math.atan2(it.door.oz || 1, it.door.ox || 0);
      it.inH = it.outH + PI;
      const h = new Builder(it);
      it.builder = h;
      it.build(h);
      // 경계 클램프용 반경
      it.bw = it.w / 2 - 0.6;
      it.bd = it.d / 2 - 0.6;
      it.train = { got: 0, cars: [] };
      LIST.push(it);
      // 카메라 가림 · 총알 판정에도 실내 벽이 쓰이도록 도시 충돌체 목록에 등록
      for (let ci = 0; ci < it.colliders.length; ci++) City.colliders.push(it.colliders[ci]);
      // 도시 쪽 간판 (건물 문 위)
      if (it.kind !== 'station') addDoorSign(it);
    }
  }

  function addDoorSign(it) {
    const colors = { shop: [0.4, 1, 0.7], club: [1, 0.3, 0.7], bank: [0.5, 1, 0.75], police: [0.3, 0.6, 1], fight: [1, 0.35, 0.25] };
    const c = colors[it.kind] || [1, 0.9, 0.6];
    City.signs.push({ text: it.name, color: c, x: it.door.x, y: 3.5, z: it.door.z + (it.door.oz || 1) * 0.35, w: Math.min(9, 2.6 + it.name.length * 0.9), h: 1.3, yaw: it.outH });
    // 바닥 유도 표시
    City.signs.push({ text: '▲ 입구', color: [0.85, 0.9, 1], x: it.door.x + (it.door.ox || 0) * 3.2, y: 0.5, z: it.door.z + (it.door.oz || 1) * 3.2, w: 2.2, h: 0.7, yaw: it.outH });
  }

  // ───────────────────────────── 조회
  I.camClamp = function (eye) {
    const it = I.active();
    if (!it || !it.aabb) return null;
    const a = it.aabb, m = 0.75;
    eye[0] = U.clamp(eye[0], a.x0 + m, a.x1 - m);
    eye[2] = U.clamp(eye[2], a.z0 + m, a.z1 - m);
    eye[1] = U.clamp(eye[1], 0.7, it.h - 0.45);
    return eye;
  };

  function byId(id) {
    for (let i = 0; i < LIST.length; i++) if (LIST[i].id === id) return LIST[i];
    return null;
  }
  I.byId = byId;
  I.active = function () { return S.id ? byId(S.id) : null; };
  I.isInside = function () { return !!S.id; };

  // ───────────────────────────── 입장 / 퇴장
  function placePlayer(p, x, z, hd) {
    p.inCar = null; p.ridingBus = null;
    p.x = x; p.z = z; p.y = 0; p.vx = 0; p.vz = 0;
    p.h = hd; p.vy = 0; p.swim = false;
    const cam = VC6.G.cam;
    cam.yaw = hd; cam.elev = 0.24; cam.dist = 5.0; cam.lastManual = -99;
    cam._eye = null; cam._at = null;
  }

  I.enter = function (id, quiet) {
    const it = byId(id);
    const G = VC6.G;
    if (!it || !G.player) return false;
    const p = G.player;
    if (p.dead) return false;
    S.id = id; S.cool = 0.6; S.seen[id] = true;
    placePlayer(p, it.spawn[0], it.spawn[1], it.inH);
    it.train.got = 0;
    if (VC6.Sandbox && VC6.Sandbox.fade) VC6.Sandbox.fade((it.icon || '') + ' ' + it.name, 0.85);
    if (VC6.Audio) VC6.Audio.play('door', { vol: 0.5 });
    if (!quiet) {
      const lines = {
        shop: '🏪 매장 안 — 진열대 사이를 걸어 다닐 수 있다. 계산대에서 구매, 총을 꺼내면 강도.',
        club: '🪩 클럽 안 — 바에서 한 잔, 댄스플로어에서 춤, VIP 라운지.',
        bank: '🏦 은행 로비 — 출납창구·ATM·금고. 금고 앞에서 드릴을 쓸 수 있다.',
        police: '🚔 경찰서 로비 — 수배 중이면 즉시 체포된다. 무기고·증거품을 노릴 수 있다.',
        fight: '🥊 지하 격투장 — 링에 올라 판돈 3연전. 관중이 둘러싸고 있다.',
        station: '🚇 승강장 — 열차가 들어오면 문이 열린다. 타면 다음 역으로.'
      };
      if (lines[it.kind] && VC6.Game.toast) VC6.Game.toast(lines[it.kind], 'info');
    }
    if (it.kind === 'police' && p.stars > 0) {
      VC6.Game.addWanted(1, '경찰서 난입', true);
      if (VC6.Game.toast) VC6.Game.toast('🚨 경찰이 너를 알아봤다 — 수배 ★' + p.stars, 'warn');
    }
    return true;
  };

  I.exit = function (quiet) {
    const it = I.active();
    const G = VC6.G;
    if (!it) return false;
    const p = G.player;
    S.id = null; S.cool = 0.5;
    placePlayer(p, it.outPos[0], it.outPos[1], it.outH);
    if (VC6.Sandbox && VC6.Sandbox.fade) VC6.Sandbox.fade(it.name + ' 나옴', 0.6);
    if (VC6.Audio) VC6.Audio.play('door', { vol: 0.4 });
    if (!quiet && VC6.Game.toast) VC6.Game.toast('🚪 밖으로 나왔다', 'info');
    return true;
  };

  // ───────────────────────────── 이동/충돌 (실내 전용)
  I.collide = function (x, z, r) {
    const it = I.active();
    if (!it) return null;
    let px = 0, pz = 0, nx = 0, nz = 0, hit = false;
    const cols = it.colliders;
    for (let i = 0; i < cols.length; i++) {
      const rc = cols[i];
      if (!rc) continue;
      if (x < rc.x0 - r - 1 || x > rc.x1 + r + 1 || z < rc.z0 - r - 1 || z > rc.z1 + r + 1) continue;
      const hh = U.circleRect(x + px, z + pz, r, rc);
      if (hh) { px += hh.px; pz += hh.pz; nx = hh.nx; nz = hh.nz; hit = true; }
    }
    // 문 개구부 밖으로 못 나가게 (벽 통과 방지는 위 충돌로 처리되고, 여기선 방 경계)
    return hit ? { px: px, pz: pz, nx: nx, nz: nz } : null;
  };

  // ───────────────────────────── 프롬프트 / 상호작용
  I.promptFor = function () {
    const G = VC6.G;
    const p = G.player;
    if (!p || p.dead || !G.started || p.inCar) return null;
    const it = I.active();
    if (it) {
      // 출구
      const dm = rot(0, it.d / 2 - 1.0, it.k);
      const dx = it.ox + dm[0], dz = it.oz + dm[1];
      if (U.dist(p.x, p.z, dx, dz) < 2.2) return { kind: 'exit', label: it.name + ' 나가기', icon: '🚪', key: 'E' };
      let best = null, bd = 3.0;
      for (let i = 0; i < it.zones.length; i++) {
        const zn = it.zones[i];
        const d = U.dist(p.x, p.z, zn.x, zn.z);
        if (d < Math.max(1.9, zn.r) && d < bd) { bd = d; best = zn; }
      }
      if (best) return { kind: 'use', id: best.act, label: best.label, icon: it.icon, key: 'E' };
      return null;
    }
    // 도시: 입구 문
    for (let i = 0; i < LIST.length; i++) {
      const q = LIST[i];
      const d = U.dist(p.x, p.z, q.door.x, q.door.z);
      if (d < 3.2) return { kind: 'door', id: q.id, label: (q.icon || '') + ' ' + q.name + ' 들어가기', icon: q.icon, key: 'E', near: d < 1.25 };
    }
    return null;
  };

  I.interact = function () {
    const G = VC6.G;
    const p = G.player;
    if (!p || p.dead || !G.started || p.inCar) return false;
    const it = I.active();
    if (it) {
      const dm = rot(0, it.d / 2 - 1.0, it.k);
      if (U.dist(p.x, p.z, it.ox + dm[0], it.oz + dm[1]) < 2.2) { I.exit(); return true; }
      let best = null, bd = 3.0;
      for (let i = 0; i < it.zones.length; i++) {
        const zn = it.zones[i];
        const d = U.dist(p.x, p.z, zn.x, zn.z);
        if (d < Math.max(1.9, zn.r) && d < bd) { bd = d; best = zn; }
      }
      if (best) { act(it, best); return true; }
      return false;
    }
    for (let i = 0; i < LIST.length; i++) {
      const q = LIST[i];
      if (U.dist(p.x, p.z, q.door.x, q.door.z) < 3.2) { I.enter(q.id); return true; }
    }
    return false;
  };

  // ───────────────────────────── 구역 동작
  function panel(kind, html, bind) {
    const SB = VC6.Sandbox;
    if (!SB || !SB.openPanel) return;
    SB.openPanel(kind, html);
    const card = document.getElementById('sb-card');
    if (card && bind) {
      bind(card);
      card.querySelectorAll('.sb-x').forEach((b) => b.addEventListener('click', (e) => { e.stopPropagation(); SB.closePanel(); }));
    }
  }
  const close = () => { if (VC6.Sandbox && VC6.Sandbox.closePanel) VC6.Sandbox.closePanel(); };
  const toast = (m, k) => { if (VC6.Game && VC6.Game.toast) VC6.Game.toast(m, k || 'info'); };
  const money = () => '$' + Math.round(VC6.G.player.money).toLocaleString();

  function act(it, zn) {
    const p = VC6.G.player;
    const SB = VC6.Sandbox || {};
    if (zn.act === 'shop') {
      if (SB.openStore) SB.openStore();
      else if (SB.robStore) SB.robStore();
      return;
    }
    if (zn.act === 'shelf') {
      toast('🛒 진열대 — 컵라면·샌드위치·에너지드링크가 가지런히 놓여 있다', 'info');
      if (SB.openStore) SB.openStore();
      return;
    }
    if (zn.act === 'atm') {
      if (SB.openATM) SB.openATM(zn.arg || 'atm_it');
      else toast('ATM을 사용할 수 없다', 'warn');
      return;
    }
    if (zn.act === 'bar') {
      const drinks = [['🍺 맥주', 12, 18], ['🥃 위스키', 30, 34], ['🍸 칵테일', 22, 26]];
      panel('bar', '<div class="sb-head"><b>🍸 바</b><span class="sb-sub">' + it.name + '</span><button class="sb-x">✕</button></div>'
        + '<div class="sb-body">' + drinks.map((d, i) => '<button class="sb-row" data-drink="' + i + '"><span>' + d[0] + '<i>체력 +' + d[2] + '</i></span><em>$' + d[1] + '</em></button>').join('')
        + '<div class="sb-note">현금 ' + money() + ' · 취하면 화면이 살짝 흔들린다</div></div>',
        (card) => card.querySelectorAll('[data-drink]').forEach((b) => b.addEventListener('click', () => {
          const d = drinks[parseInt(b.dataset.drink, 10)];
          if (p.money < d[1]) { toast('💸 현금이 부족하다', 'warn'); return; }
          VC6.Game.addMoney(-d[1], true);
          p.hp = Math.min(p.maxHp, p.hp + d[2]);
          if (VC6.Game.shakeCam) VC6.Game.shakeCam(0.12);
          if (VC6.Audio) VC6.Audio.play('pickup');
          toast(d[0] + ' 한 잔 — 체력 +' + d[2], 'good');
          close();
        })));
      return;
    }
    if (zn.act === 'dance') {
      p.danceT = 3.6;
      toast('🕺 음악에 맞춰 춤을 춘다', 'good');
      if (VC6.Audio) VC6.Audio.play('pickup', { vol: 0.4 });
      return;
    }
    if (zn.act === 'dj') {
      toast('🎧 DJ: "다음 곡은 네가 골라!" — ' + (VC6.Audio && VC6.Audio.radio ? '라디오 B키로 채널 변경' : '음악이 더 커진다'), 'info');
      return;
    }
    if (zn.act === 'vip') {
      panel('vip', '<div class="sb-head"><b>🥂 VIP 라운지</b><span class="sb-sub">NEON PALMS</span><button class="sb-x">✕</button></div>'
        + '<div class="sb-body"><div class="sb-label">샴페인을 걸고 사교한다</div>'
        + '<button class="sb-row" data-vip="1"><span>🍾 샴페인 병<i>체력 회복 · 기력 +100 · 저장</i></span><em>$120</em></button>'
        + '<div class="sb-note">현금 ' + money() + '</div></div>',
        (card) => card.querySelectorAll('[data-vip]').forEach((b) => b.addEventListener('click', () => {
          if (p.money < 120) { toast('💸 현금이 부족하다', 'warn'); return; }
          VC6.Game.addMoney(-120, true);
          p.hp = p.maxHp; p.stamina = 100;
          if (VC6.Game.saveGame) VC6.Game.saveGame();
          toast('🥂 샴페인 — 체력/기력 회복 · 저장', 'good');
          close();
        })));
      return;
    }
    if (zn.act === 'vault') {
      if (!p.vaultT) p.vaultT = 0;
      panel('vault', '<div class="sb-head"><b>🔓 금고</b><span class="sb-sub">VICE BANK · 강철문</span><button class="sb-x">✕</button></div>'
        + '<div class="sb-body"><div class="sb-label">드릴로 강철문을 뚫는다 (8초 · 경보)</div>'
        + '<button class="sb-btn" id="sb-drill">🔧 드릴 시작</button>'
        + '<div class="sb-note">성공하면 $6,000~$9,500 · 수배 ★3. 경찰서가 바로 출동한다.</div></div>',
        (card) => {
          const btn = card.querySelector('#sb-drill');
          if (btn) btn.addEventListener('click', () => {
            close();
            if (VC6.Game.toast) toast('🔧 드릴 가동… 8초', 'warn');
            p.drillT = 8.0;
            p.drillDone = false;
            if (VC6.Audio) VC6.Audio.play('reload', { vol: 0.5 });
          });
        });
      return;
    }
    if (zn.act === 'teller') {
      panel('teller', '<div class="sb-head"><b>🏦 출납창구</b><span class="sb-sub">VICE BANK</span><button class="sb-x">✕</button></div>'
        + '<div class="sb-body"><div class="sb-label">현금 ' + money() + ' · 계좌 잔고 $' + Math.round(p.bank || 0).toLocaleString() + '</div>'
        + '<button class="sb-row" data-bank="1000"><span>💵 $1,000 입금</span><em>입금</em></button>'
        + '<button class="sb-row" data-bank="-1000"><span>💸 $1,000 인출</span><em>인출</em></button>'
        + '<div class="sb-note">계좌는 저장되며, 사망해도 잔고는 남는다</div></div>',
        (card) => card.querySelectorAll('[data-bank]').forEach((b) => b.addEventListener('click', () => {
          const v = parseInt(b.dataset.bank, 10);
          p.bank = p.bank || 0;
          if (v > 0) {
            if (p.money < v) { toast('💸 현금이 부족하다', 'warn'); return; }
            VC6.Game.addMoney(-v, true); p.bank += v;
          } else {
            if (p.bank < -v) { toast('잔고가 부족하다', 'warn'); return; }
            p.bank += v; VC6.Game.addMoney(-v, true);
          }
          if (VC6.Audio) VC6.Audio.play('cash');
          toast('🏦 계좌 $' + Math.round(p.bank).toLocaleString() + ' · 현금 ' + money(), 'good');
          close();
        })));
      return;
    }
    if (zn.act === 'armory') {
      panel('armory', '<div class="sb-head"><b>🔫 무기고</b><span class="sb-sub">VCPD · 잠금</span><button class="sb-x">✕</button></div>'
        + '<div class="sb-body"><div class="sb-label">철제 커튼을 뜯고 총기를 챙긴다</div>'
        + '<button class="sb-row" data-arm="3"><span>🔫 라이플<i>장착 · 수배 ★3</i></span><em>꺼내기</em></button>'
        + '<button class="sb-row" data-arm="2"><span>💥 SMG<i>장착 · 수배 ★3</i></span><em>꺼내기</em></button>'
        + '<div class="sb-note">경찰서 무기 탈취는 즉시 최고 등급 추격을 부릅니다.</div></div>',
        (card) => card.querySelectorAll('[data-arm]').forEach((b) => b.addEventListener('click', () => {
          p.weapon = parseInt(b.dataset.arm, 10);
          VC6.Game.addWanted(3, '경찰서 무기 탈취', true);
          if (VC6.Audio) VC6.Audio.play('star');
          toast('🔫 무기 탈취 — 수배 ★' + p.stars, 'warn');
          close();
        })));
      return;
    }
    if (zn.act === 'evidence') {
      panel('evidence', '<div class="sb-head"><b>📦 증거품 보관함</b><span class="sb-sub">VCPD</span><button class="sb-x">✕</button></div>'
        + '<div class="sb-body"><div class="sb-label">봉인된 증거품을 뒤진다</div>'
        + '<button class="sb-row" data-ev="1"><span>💵 압수 현금 찾기<i>수배 ★2</i></span><em>뒤지기</em></button>'
        + '<button class="sb-row" data-ev="2"><span>🛡 압수 방탄복<i>방탄복 +40</i></span><em>뒤지기</em></button>'
        + '<div class="sb-note">CCTV가 돌아가고 있다.</div></div>',
        (card) => card.querySelectorAll('[data-ev]').forEach((b) => b.addEventListener('click', () => {
          if (b.dataset.ev === '1') {
            const amt = U.randInt(260, 520);
            VC6.Game.addMoney(amt, true);
            toast('💵 압수 현금 ' + U.money(amt) + ' 확보 (수배 ★2)', 'warn');
          } else {
            p.armor = Math.min(100, (p.armor || 0) + 40);
            toast('🛡 압수 방탄복 착용 — 방탄복 +40 (수배 ★2)', 'warn');
          }
          VC6.Game.addWanted(2, '경찰서 증거품 절도', true);
          if (VC6.Audio) VC6.Audio.play('star');
          close();
        })));
      return;
    }
    if (zn.act === 'jail') {
      panel('jail', '<div class="sb-head"><b>🔒 유치장</b><span class="sb-sub">VCPD</span><button class="sb-x">✕</button></div>'
        + '<div class="sb-body"><div class="sb-label">수감자들이 널브러져 있다</div>'
        + '<button class="sb-row" data-jail="1"><span>💬 말 걸기<i>뒷골목 정보를 준다</i></span><em>대화</em></button>'
        + '<button class="sb-row" data-jail="2"><span>🔑 문 따기<i>수감자 석방 · 수배 ★2</i></span><em>열기</em></button>'
        + '<div class="sb-note">석방하면 경찰이 곧바로 달려온다.</div></div>',
        (card) => card.querySelectorAll('[data-jail]').forEach((b) => b.addEventListener('click', () => {
          if (b.dataset.jail === '1') toast('💬 "지하 격투장에서 큰돈 만질 수 있어. 뒷골목 호텔 뒤 계단으로 가봐."', 'info');
          else {
            VC6.Game.addWanted(2, '수감자 석방', true);
            toast('🔑 유치장 문을 열었다 — 수배 ★' + p.stars, 'warn');
          }
          close();
        })));
      return;
    }
    if (zn.act === 'desk') {
      panel('desk', '<div class="sb-head"><b>🚔 안내 데스크</b><span class="sb-sub">VCPD</span><button class="sb-x">✕</button></div>'
        + '<div class="sb-body"><div class="sb-label">근무 서장이 고개를 든다</div>'
        + '<div class="sb-note">"수배 ' + (p.stars > 0 ? '★' + p.stars + ' — 지금 자수하면 깔끔하게 끝난다."' : '없음 — 조용히 하세요."') + '</div>'
        + '<button class="sb-row" data-desk="1"><span>🙋 자수하기<i>수배 해제 · 현금 $200 벌금</i></span><em>자수</em></button>'
        + '<div class="sb-note">현금 ' + money() + '</div></div>',
        (card) => card.querySelectorAll('[data-desk]').forEach((b) => b.addEventListener('click', () => {
          if (p.stars <= 0) { toast('수배가 없다', 'info'); close(); return; }
          VC6.Game.addMoney(-Math.min(200, p.money), true);
          p.stars = 0; p.evadeT = 0;
          for (const q of VC6.G.people) if (q.kind === 'cop') { q.state = 'leave'; q.leaveT = 4; q.aggroT = 0; }
          toast('🙋 자수 — 수배 해제 (벌금 $200)', 'good');
          close();
        })));
      return;
    }
    if (zn.act === 'ring') {
      if (SB.clubPanel) SB.clubPanel();
      return;
    }
    if (zn.act === 'vend') {
      if (p.money < 4) { toast('💸 현금이 부족하다', 'warn'); return; }
      VC6.Game.addMoney(-4, true);
      p.hp = Math.min(p.maxHp, p.hp + 15);
      if (VC6.Audio) VC6.Audio.play('pickup');
      toast('🥤 자판기 음료 — 체력 +15', 'good');
      return;
    }
    if (zn.act === 'map') {
      const it2 = I.active();
      const rows = (it2 && it2.dests ? it2.dests : []).map((d) => '<div class="sb-note">➡ ' + d[1] + '</div>').join('');
      panel('map', '<div class="sb-head"><b>🗺 노선도</b><span class="sb-sub">' + (it2 ? it2.name : '') + '</span><button class="sb-x">✕</button></div>'
        + '<div class="sb-body">' + rows + '<div class="sb-note">열차가 정차하면 승강장 문 앞에서 E로 탑승한다.</div></div>');
      return;
    }
    if (zn.act === 'train') {
      const it2 = I.active();
      const tr = it2 && it2.trainState;
      if (!tr || tr.phase !== 'stopped') { toast('🚇 열차가 아직 오지 않았다 — 문이 열리면 탑승', 'warn'); return; }
      boardTrain();
      return;
    }
    if (zn.act === 'exit') { I.exit(); return; }
  }

  // ───────────────────────────── 열차
  function trainPhase(it) {
    // 34초 주기: 0~13 없음 · 13~20 진입 · 20~30 정차(문 열림) · 30~34 출발
    const ct = (S.t + it.idx * 7.3) % 34;
    if (ct < 13) return { phase: 'away', x: -70, t: ct };
    if (ct < 20) return { phase: 'arriving', x: -46 + 46 * (1 - Math.pow(1 - (ct - 13) / 7, 2)), t: ct };
    if (ct < 30) return { phase: 'stopped', x: 0, t: ct, open: ct < 28.5 };
    return { phase: 'leaving', x: 46 * Math.pow((ct - 30) / 4, 1.6), t: ct };
  }
  I.trainPhase = trainPhase;

  function boardTrain() {
    const it = I.active();
    if (!it || !it.dests) return;
    const tr = trainPhase(it);
    if (tr.phase !== 'stopped') { toast('🚇 문이 닫혔다 — 다음 열차를 기다려라', 'warn'); return; }
    const dest = it.dests[Math.floor(Math.random() * it.dests.length)];
    S.ride = 1;
    if (VC6.Sandbox && VC6.Sandbox.fade) VC6.Sandbox.fade('🚇 ' + dest[1] + ' 행 열차 탑승', 1.5);
    if (VC6.Audio) VC6.Audio.play('door', { vol: 0.6 });
    const toId = dest[0];
    setTimeout(() => {
      const dst = byId(toId);
      if (!dst) return;
      S.id = toId; S.cool = 0.6;
      const p = VC6.G.player;
      const sp = rot(0, dst.d / 2 - 4.0, dst.k);
      placePlayer(p, dst.ox + sp[0], dst.oz + sp[1], dst.inH);
      if (VC6.Sandbox && VC6.Sandbox.fade) VC6.Sandbox.fade(dst.icon + ' ' + dst.name + ' 도착', 1.2);
      toast('🚇 ' + dst.name + ' 도착', 'good');
    }, 1150);
  }

  // ───────────────────────────── 매 프레임 업데이트
  I.update = function (dt) {
    const G = VC6.G;
    const p = G.player;
    S.t += dt;
    if (S.cool > 0) S.cool -= dt;
    const it = I.active();
    if (!p) return;
    if (!it) {
      // 도시: 건물 문 앞으로 걸어 들어가면 자동 입장
      if (S.cool <= 0 && !p.inCar && !p.dead) {
        for (let i = 0; i < LIST.length; i++) {
          const q = LIST[i];
          if (U.dist(p.x, p.z, q.door.x, q.door.z) < 1.05) { I.enter(q.id); break; }
        }
      }
      return;
    }
    // 훈련/춤 자세 유지
    if (p.danceT > 0) { p.danceT -= dt; p.poseDebug = p.danceT > 0 ? 'punch' : null; }
    // 금고 드릴
    if (p.drillT > 0) {
      p.drillT -= dt;
      p.poseDebug = 'punch';
      if (Math.random() < dt * 8 && p.x) {
        if (VC6.Game.burst) VC6.Game.burst(p.x, 1.2, p.z, 3, [1, 0.8, 0.4], 2.4, 0.2, 'glow', 0.3);
      }
      if (p.drillT <= 0) {
        p.poseDebug = null;
        const amt = U.randInt(6000, 9500);
        VC6.Game.addMoney(amt, true);
        VC6.Game.addWanted(3, '은행 금고 강도', true);
        if (VC6.Audio) { VC6.Audio.play('explosion'); VC6.Audio.play('cash'); }
        toast('💥 금고 개방! 현금 ' + U.money(amt) + ' — 수배 ★' + p.stars, 'warn');
      }
    }
    // 출구 쪽으로 걸어가면 자동 퇴장
    if (S.cool <= 0) {
      const dm = rot(0, it.d / 2 - 0.5, it.k);
      if (U.dist(p.x, p.z, it.ox + dm[0], it.oz + dm[1]) < 0.95) I.exit(true);
    }
    // NPC 애니메이션
    for (let i = 0; i < it.npcs.length; i++) {
      const q = it.npcs[i];
      q.walk += dt * (q.role === 'dancer' ? 5.2 : q.role === 'crowd' ? 3.4 : 1.4);
      if (q.role === 'dancer') {
        q.h = (q.baseH || (q.baseH = q.h)) + Math.sin(S.t * 3.4 + q.phase) * 0.9;
        q.moving = true;
      } else if (q.role === 'crowd') {
        q.h = Math.atan2(it.oz - q.z, it.ox - q.x);
        q.moving = Math.sin(S.t * 4 + q.phase) > 0.85;
      } else if (q.role === 'clerk' || q.role === 'bartender' || q.role === 'bookie') {
        const d = U.dist(q.x, q.z, p.x, p.z);
        if (d < 7) q.h = Math.atan2(p.z - q.z, p.x - q.x);
      }
    }
  };

  // ───────────────────────────── 3D 지오메트리 빌드 (gl3d에서 호출)
  function bake(geo, prims) {
    for (let j = 0; j < prims.length; j++) {
      const pr = prims[j];
      if (pr.t === 'box') {
        if (pr.tile >= 0 && geo.boxTex) geo.boxTex(pr.x0, pr.x1, pr.y0, pr.y1, pr.z0, pr.z1, pr.tile, pr.sc, pr.c, pr.e);
        else geo.box(pr.x0, pr.x1, pr.y0, pr.y1, pr.z0, pr.z1, pr.c, pr.e);
      } else if (pr.t === 'cyl') {
        geo.cyl('y', pr.x, pr.y, pr.z, pr.r0, pr.r1, pr.len, pr.seg || 10, pr.c, pr.e);
      } else if (pr.t === 'sph') {
        geo.sphere(pr.x, pr.y, pr.z, pr.rx, pr.ry, pr.rz, pr.seg || 10, pr.rings || 6, pr.c, pr.e);
      }
    }
  }

  I.buildModels = function (add, Geo) {
    for (let i = 0; i < LIST.length; i++) {
      const it = LIST[i];
      it.model = 'int_' + it.id;
      const geo = new Geo();
      bake(geo, it.prims);
      add(it.model, geo);
    }
    // 열차 차량 (공용 모델, +x 방향 · 바닥이 승강장과 같은 높이)
    const tr = new Geo();
    {
      const body = [0.74, 0.76, 0.8], dark = [0.1, 0.11, 0.13], glass = [0.55, 0.82, 0.95];
      const acc = [0.35, 0.8, 1];
      const L = 6.4, Hw = 1.45, y0 = 0.1, hh = 3.0;
      tr.box(-L, L, y0, y0 + 0.3, -Hw, Hw, [0.26, 0.28, 0.32], 0);
      tr.box(-L, L, y0 + 0.3, y0 + hh, -Hw, -Hw + 0.14, body, 0);
      tr.box(-L, L, y0 + 0.3, y0 + hh, Hw - 0.14, Hw, body, 0);
      tr.box(-L, L, y0 + hh - 0.22, y0 + hh + 0.1, -Hw, Hw, [0.42, 0.44, 0.48], 0);
      tr.box(-L, L, y0 + hh - 0.3, y0 + hh - 0.24, -Hw - 0.02, Hw + 0.02, acc, 0.6);
      for (let i = 0; i < 4; i++) {
        const x0 = -L + 1.0 + i * 2.9;
        tr.box(x0, x0 + 2.0, y0 + 1.75, y0 + 2.5, -Hw - 0.03, -Hw, glass, 0.85);
        tr.box(x0, x0 + 2.0, y0 + 1.75, y0 + 2.5, Hw, Hw + 0.03, glass, 0.85);
      }
      for (const dx of [-3.4, 3.4]) {
        tr.box(dx - 0.7, dx + 0.7, y0 + 0.3, y0 + 2.4, Hw, Hw + 0.05, [0.2, 0.24, 0.3], 0.1);
        tr.box(dx - 0.6, dx + 0.6, y0 + 1.4, y0 + 2.3, Hw + 0.05, Hw + 0.09, glass, 0.7);
      }
      tr.box(-L - 0.05, -L, y0 + 0.5, y0 + 2.6, -Hw + 0.1, Hw - 0.1, [0.16, 0.2, 0.26], 0.08);
      tr.box(L, L + 0.05, y0 + 0.5, y0 + 2.6, -Hw + 0.1, Hw - 0.1, [0.5, 0.8, 0.95], 0.7);
      tr.box(L, L + 0.12, y0 + 0.9, y0 + 1.25, -Hw + 0.3, -Hw + 0.75, [1, 0.95, 0.8], 1);
      tr.box(L, L + 0.12, y0 + 0.9, y0 + 1.25, Hw - 0.75, Hw - 0.3, [1, 0.95, 0.8], 1);
    }
    add('train_car', tr);
  };

  // ───────────────────────────── 3D 그리기 (gl3d.render 안에서 호출)
  I.draw3d = function (drawModel, m4trans, t, pushGlow, pushGroundGlow, pushSearchBeam) {
    const it = I.active();
    if (!it) return;
    const same = m4trans(0, 0, 0, 0);
    if (it.model) drawModel(it.model, same, null, null);
    // 열차
    if (it.kind === 'station') {
      const tr = trainPhase(it);
      if (tr.phase !== 'away') {
        const tk = rot(tr.x, -5.0, it.k);
        const wx = it.ox + tk[0], wz = it.oz + tk[1];
        const yaw = -it.k * PI / 2;
        for (let i = 0; i < 3; i++) {
          const off = (i - 1) * 13.6;
          const cx = wx + Math.cos(yaw) * off * 1, cz = wz - Math.sin(yaw) * off;
          drawModel('train_car', m4trans(cx, 0, cz, yaw), [1, 1, 1]);
          if (tr.phase === 'stopped') {
            // 열린 문 안쪽 불빛
            const d1 = rot(tr.x + off, -3.4, it.k);
            pushGlow(it.ox + d1[0], 1.5, it.oz + d1[1], 1.8, 1.4, [1, 0.92, 0.7], 0.5);
          }
        }
        // 헤드라이트
        const hp = rot(tr.x + 20, -5.0, it.k);
        const hx = it.ox + hp[0], hz = it.oz + hp[1];
        pushGlow(hx, 0.7, hz, 1.6, 1.1, [1, 0.95, 0.8], tr.phase === 'arriving' ? 0.9 : 0.4);
        pushGroundGlow(hx, 0.06, hz, 4.0, [1, 0.94, 0.8], 0.2);
      }
    }
    // 조명 · 스포트라이트
    for (let i = 0; i < it.lights.length; i++) {
      const L = it.lights[i];
      if (L.pool) pushGroundGlow(L.x, L.y, L.z, L.pool, L.c, L.a);
      else pushGlow(L.x, L.y, L.z, L.sx, L.sy, L.c, L.a);
    }
    for (let i = 0; i < it.spots.length; i++) {
      const sp = it.spots[i];
      pushSearchBeam(sp.x, sp.y, sp.z, sp.tx, sp.ty, sp.tz, 0.5, 3.4, sp.c, sp.a);
    }
  };

  I.drawNpcs = function (drawPerson) {
    const it = I.active();
    if (!it) return;
    for (let i = 0; i < it.npcs.length; i++) {
      const q = it.npcs[i];
      const pose = q.role === 'dancer' || q.role === 'crowd' ? (Math.sin(S.t * 4 + q.phase) > 0 ? 'punch' : null) : null;
      drawPerson(q.shirt, q.x, 0, q.z, q.h, q.walk, 1, {
        gear: q.gear || null, headGear: q.headGear || null, pose: pose,
        moving: !!q.moving, gun: !!q.gun, skin: (i % 4), name: null
      });
    }
  };

  // ───────────────────────────── 2D 폴백 실내 뷰
  I.render2d = function (ctx, X, Y, ppm, t, W, H) {
    const it = I.active();
    if (!it) return false;
    const p = VC6.G.player;
    const bg = '#0b0713';
    ctx.fillStyle = bg;
    ctx.fillRect(0, 0, W, H);
    // 바닥 / 벽 (프림 상자 → 평면 사각형)
    for (let i = 0; i < it.prims.length; i++) {
      const pr = it.prims[i];
      const x = X(pr.t === 'box' ? pr.x0 : pr.x - (pr.r0 || 0.4));
      const y = Y(pr.t === 'box' ? pr.z0 : pr.z - (pr.r0 || 0.4));
      const w = (pr.t === 'box' ? pr.x1 - pr.x0 : (pr.r0 || 0.4) * 2) * ppm;
      const h = (pr.t === 'box' ? pr.z1 - pr.z0 : (pr.r0 || 0.4) * 2) * ppm;
      if (x + w < -40 || y + h < -40 || x > W + 40 || y > H + 40) continue;
      const c = pr.c || [0.5, 0.5, 0.5];
      const top = (pr.y1 != null && pr.y1 > 2.2) || pr.t === 'cyl';
      ctx.globalAlpha = pr.t === 'box' && pr.y1 != null && pr.y1 < 0.12 ? 1 : 0.92;
      ctx.fillStyle = 'rgb(' + Math.round(c[0] * 255) + ',' + Math.round(c[1] * 255) + ',' + Math.round(c[2] * 255) + ')';
      ctx.fillRect(x, y, Math.max(1, w), Math.max(1, h));
      if (top && pr.t === 'box') {
        ctx.strokeStyle = 'rgba(0,0,0,0.35)';
        ctx.lineWidth = 1;
        ctx.strokeRect(x, y, Math.max(1, w), Math.max(1, h));
      }
      if (pr.e > 0.5) {
        ctx.globalAlpha = 0.25;
        ctx.fillStyle = 'rgba(255,255,255,1)';
        ctx.fillRect(x, y, Math.max(1, w), Math.max(1, h));
      }
    }
    ctx.globalAlpha = 1;
    // 조명 웅덩이
    for (let i = 0; i < it.lights.length; i++) {
      const L = it.lights[i];
      const g2 = ctx.createRadialGradient(X(L.x), Y(L.z), 0, X(L.x), Y(L.z), Math.max(8, (L.pool || L.sx || 2) * ppm));
      g2.addColorStop(0, 'rgba(255,238,200,' + (0.18 * (L.a || 0.4)) + ')');
      g2.addColorStop(1, 'rgba(255,238,200,0)');
      ctx.fillStyle = g2;
      ctx.beginPath();
      ctx.arc(X(L.x), Y(L.z), Math.max(8, (L.pool || L.sx || 2) * ppm), 0, Math.PI * 2);
      ctx.fill();
    }
    // NPC
    for (let i = 0; i < it.npcs.length; i++) {
      const q = it.npcs[i];
      const px = X(q.x), py = Y(q.z), r = Math.max(2.4, 0.42 * ppm);
      ctx.fillStyle = 'rgba(0,0,0,0.45)';
      ctx.beginPath(); ctx.ellipse(px + 1.5, py + 2, r, r * 0.8, 0, 0, Math.PI * 2); ctx.fill();
      ctx.fillStyle = q.role === 'cop' || q.gear === 'gear_cop' ? '#5b8bff' : '#d8a0ff';
      ctx.beginPath(); ctx.ellipse(px, py, r * 0.92, r, q.h, 0, Math.PI * 2); ctx.fill();
      ctx.fillStyle = '#f0c9a8';
      ctx.beginPath(); ctx.arc(px + Math.cos(q.h) * r * 0.2, py + Math.sin(q.h) * r * 0.2, r * 0.45, 0, Math.PI * 2); ctx.fill();
    }
    // 플레이어
    if (p) {
      const px = X(p.x), py = Y(p.z), r = Math.max(2.8, 0.5 * ppm);
      ctx.fillStyle = 'rgba(120,240,255,0.25)';
      ctx.beginPath(); ctx.arc(px, py, r * 2.1, 0, Math.PI * 2); ctx.fill();
      ctx.fillStyle = '#ffffff';
      ctx.beginPath(); ctx.ellipse(px, py, r * 0.95, r * 1.05, p.h, 0, Math.PI * 2); ctx.fill();
      ctx.strokeStyle = 'rgba(255,255,255,0.9)';
      ctx.lineWidth = 2;
      ctx.beginPath(); ctx.moveTo(px, py); ctx.lineTo(px + Math.cos(p.h) * r * 1.6, py + Math.sin(p.h) * r * 1.6); ctx.stroke();
      ctx.strokeStyle = 'rgba(120,240,255,0.85)';
      ctx.lineWidth = 1.6;
      ctx.beginPath(); ctx.ellipse(px, py, r * 0.95, r * 1.05, p.h, 0, Math.PI * 2); ctx.stroke();
    }
    // 열차
    if (it.kind === 'station') {
      const tr = trainPhase(it);
      if (tr.phase !== 'away') {
        for (let i = 0; i < 3; i++) {
          const off = (i - 1) * 13.6;
          const tk = rot(tr.x + off, -5.0, it.k);
          const x = X(it.ox + tk[0] - 6.4), y = Y(it.oz + tk[1] - 1.45);
          ctx.fillStyle = '#9aa3b0';
          ctx.fillRect(x, y, 12.8 * ppm, 2.9 * ppm);
          ctx.fillStyle = 'rgba(160,220,255,0.85)';
          ctx.fillRect(x + 0.6 * ppm, y + 0.5 * ppm, 2.2 * ppm, 0.8 * ppm);
          ctx.fillRect(x + 4.6 * ppm, y + 0.5 * ppm, 2.2 * ppm, 0.8 * ppm);
        }
      }
    }
    return true;
  };

  // ───────────────────────────── 도시 쪽 입구 구조물 (정적 메시)
  I.buildCityGeo = function (g, TXid) {
    for (let i = 0; i < LIST.length; i++) {
      const it = LIST[i];
      if (it.kind === 'station') {
        // 지하철 입구: 난간 + 계단 표시 + 표지판 박스
        const ox = it.door.ox || 0, oz = it.door.oz || 1;
        const nx = ox, nz = oz;
        const px = -nz, pz = nx;
        const cx = it.door.x - nx * 2.2, cz = it.door.z - nz * 2.2;
        const acc = it.station === 'KTX' ? [0.35, 0.7, 1] : [0.4, 1, 0.7];
        g.box(cx - Math.abs(px) * 2.6 - Math.abs(nx) * 2.4, cx + Math.abs(px) * 2.6 + Math.abs(nx) * 2.4, 0, 0.12, cz - Math.abs(pz) * 2.6 - Math.abs(nz) * 2.4, cz + Math.abs(pz) * 2.6 + Math.abs(nz) * 2.4, [0.2, 0.21, 0.24], 0);
        for (const s of [-1, 1]) {
          const rx = cx + px * s * 2.3, rz = cz + pz * s * 2.3;
          g.box(rx - 0.12, rx + 0.12, 0, 1.15, rz - 0.12, rz + 0.12, [0.55, 0.57, 0.6], 0);
          g.box(rx - 0.12, rx + 0.12, 1.05, 1.15, rz - 0.12, rz + 0.12, acc, 0.8);
        }
        g.box(cx - 2.6, cx + 2.6, 1.05, 1.15, cz - Math.abs(nz) * 2.4 - 0.06, cz + Math.abs(nz) * 2.4 + 0.06, [0.6, 0.62, 0.66], 0);
        g.box(cx + nx * 2.5, cx + nx * 3.3, 2.4, 3.0, cz + nz * 2.5 - 1.4, cz + nz * 2.5 + 1.4, acc, 0.9);
        continue;
      }
      // 건물 입구: 셔터 프레임 + 네온 (문 위치)
      const d = it.door;
      const nx = d.ox || 0, nz = d.oz || 1;
      const px = -nz, pz = nx;
      const col = { shop: [0.4, 1, 0.7], club: [1, 0.3, 0.7], bank: [0.5, 1, 0.8], police: [0.35, 0.6, 1], fight: [1, 0.35, 0.25] }[it.kind] || [1, 0.9, 0.6];
      // 문틀
      for (const s of [-1, 1]) {
        const rx = d.x + px * s * 1.75 + nx * 0.15, rz = d.z + pz * s * 1.75 + nz * 0.15;
        g.box(rx - 0.16, rx + 0.16, 0, 2.9, rz - 0.16, rz + 0.16, [0.14, 0.14, 0.18], 0);
      }
      g.box(d.x + px * 1.9 + nx * 0.15 - Math.abs(nx) * 0.18, d.x - px * 1.9 + nx * 0.15 + Math.abs(nx) * 0.18, 2.9, 3.25,
        d.z + pz * 1.9 + nz * 0.15 - Math.abs(nz) * 0.18, d.z - pz * 1.9 + nz * 0.15 + Math.abs(nz) * 0.18, [0.1, 0.1, 0.14], 0);
      // 안쪽에서 새는 빛
      g.box(d.x + nx * 0.05 - Math.abs(px) * 1.5, d.x + nx * 0.05 + Math.abs(px) * 1.5, 0.06, 0.08,
        d.z + nz * 0.05 - Math.abs(pz) * 1.5, d.z + nz * 0.05 + Math.abs(pz) * 1.5, col, 0.5);
      // 문 위 네온
      g.box(d.x + nx * 0.22 - Math.abs(px) * 1.9, d.x + nx * 0.22 + Math.abs(px) * 1.9, 3.25, 3.45,
        d.z + nz * 0.22 - Math.abs(pz) * 1.9, d.z + nz * 0.22 + Math.abs(pz) * 1.9, col, 0.9);
      // 바닥 유도선
      g.box(d.x + nx * 1.0 - Math.abs(px) * 1.2, d.x + nx * 3.0 + Math.abs(px) * 1.2, 0.05, 0.07,
        d.z + nz * 1.0 - Math.abs(pz) * 1.2, d.z + nz * 3.0 + Math.abs(pz) * 1.2, [0.22, 0.24, 0.28], 0);
    }
  };

  // ───────────────────────────── 채팅 명령 (자연어)
  I.command = function (t0) {
    const map = { '편의점': 'store', '마트': 'store', '클럽': 'club', '나이트': 'club', '은행': 'bank', '경찰서': 'police', '격투장': 'fight', '지하': 'fight', '지하철': 'st_dt', '역': 'st_dt', 'ktx': 'st_air' };
    if (!/들어|입장|들어가/.test(t0)) return false;
    for (const key in map) {
      if (t0.indexOf(key) >= 0) {
        const it = byId(map[key]);
        if (it) { I.enter(it.id); return true; }
      }
    }
    if (/나가|나올|나가줘|출구/.test(t0) && I.active()) { I.exit(); return true; }
    return false;
  };

  // ───────────────────────────── 디버그 훅
  I.debug = {
    list: () => LIST.map((it) => ({ id: it.id, name: it.name, door: [it.door.x, it.door.z], k: it.k, spawn: it.spawn.map(Math.round), zones: it.zones.length, npcs: it.npcs.length, prims: it.prims.length })),
    enter: (id) => I.enter(id, true),
    exit: () => I.exit(true),
    active: () => (I.active() ? I.active().id : null),
    pos: () => { const p = VC6.G.player; return [Math.round(p.x * 10) / 10, Math.round(p.z * 10) / 10, Math.round(p.h * 100) / 100]; },
    zone: () => { const p = VC6.G.player; const it = I.active(); if (!it) return null; let b = null, bd = 9; for (const zn of it.zones) { const d = U.dist(p.x, p.z, zn.x, zn.z); if (d < bd) { bd = d; b = zn; } } return b ? { label: b.label, act: b.act, dist: Math.round(bd * 10) / 10 } : null; },
    tp: (x, z) => { const p = VC6.G.player; p.x = x; p.z = z; p.vx = p.vz = 0; },
    train: () => { const it = I.active(); return it ? trainPhase(it) : null; },
    prompt: () => I.promptFor(),
    inside: () => !!S.id
  };

  // ───────────────────────────── 게임 루프 · 프롬프트 연결
  const Game = VC6.Game;
  if (Game) {
    const p0 = Game.getPrompt;
    Game.getPrompt = function () {
      if (I.active()) return I.promptFor();
      const q = I.promptFor();
      if (q) return q;
      return p0.apply(Game, arguments);
    };
    const c0 = Game.tryContext;
    Game.tryContext = function () {
      if (I.active()) { I.interact(); return; }
      const q = I.promptFor();
      if (q) { I.interact(); return; }
      return c0.apply(Game, arguments);
    };
    const u0 = Game.update;
    Game.update = function (dt) {
      u0.apply(Game, arguments);
      const G2 = VC6.G;
      if (!G2.started || G2.paused || G2.uiLock) return;
      try { I.update(Math.min(dt || 0.016, 0.05)); } catch (e) { console.error('interior update:', e); }
    };
  }

  compile();
  VC6.Interior = I;
})();
