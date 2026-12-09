/* =========================================================================
   야간 당직 : 13번 문  —  render2d.js
   WebGL 을 못 쓰는 브라우저(iOS WKWebView, 카톡·피클 인앱 뷰 등)를 위한
   Canvas 2D 폴백 렌더러. Renderer(render.js)와 같은 인터페이스를 쓴다.
     init(canvas) · resize(w,h,dpr) · setStage(stage) · render(state) · setQuality(s)
   레벨 메시의 삼각형을 직접 투영해 원근·거리 안개·손전등·조명을 흉내 낸다.
   ========================================================================= */
(function (NS) {
  'use strict';

  /* 재질별 기본 색 (render.js 셰이더의 albedo 근사) */
  const MAT = {
    0: [0.100, 0.100, 0.090], 1: [0.170, 0.176, 0.160], 2: [0.165, 0.190, 0.172],
    3: [0.115, 0.115, 0.108], 4: [0.155, 0.165, 0.158], 5: [0.115, 0.065, 0.036],
    6: [0.105, 0.125, 0.118], 7: [0.980, 0.960, 0.880], 8: [0.700, 0.070, 0.040],
    9: [0.200, 0.900, 0.420], 10: [0.300, 0.290, 0.255], 11: [0.020, 0.020, 0.024],
    12: [0.045, 0.060, 0.062], 13: [0.300, 0.230, 0.100], 14: [0.040, 0.055, 0.060],
    15: [0.090, 0.012, 0.010], 16: [0.200, 0.115, 0.065], 17: [0.115, 0.135, 0.125],
    18: [0.035, 0.035, 0.035], 19: [0.900, 0.100, 0.080], 20: [0.075, 0.082, 0.070],
    21: [0.105, 0.082, 0.066], 22: [1.000, 0.940, 0.780], 23: [0.070, 0.098, 0.115]
  };
  const EMIT = { 7: 1.6, 8: 1.0, 9: 0.9, 19: 2.0, 22: 2.2 };
  const hasProp = Object.prototype.hasOwnProperty;

  function matColor(m) {
    if (m >= 100) return [0.240, 0.230, 0.195];
    return MAT[m] || [0.15, 0.15, 0.15];
  }

  const R2 = {
    mode: '2d', is2d: true,
    canvas: null, ctx: null, buf: null, bctx: null,
    W: 1, H: 1, dpr: 1, sceneScale: 0.62, stats: { tris: 0, drawCalls: 0 },
    hasDeriv: false, ctxName: '2d', gl: null,
    stage: null, tris: null, doorTris: null, _acc: 0,

    /* ------------------------------------------------------------ init */
    init(canvas) {
      this.canvas = canvas;
      const ctx = canvas.getContext('2d');
      if (!ctx) throw new Error('2D canvas unavailable');
      this.ctx = ctx;
      this.buf = document.createElement('canvas');
      this.bctx = this.buf.getContext('2d');
      canvas.classList.add('gl2d');
      return this;
    },

    resize(cssW, cssH, dpr) {
      // 폰에서도 돌아가게: 저해상도 백버퍼에 그린 뒤 한 번에 확대
      this.dpr = 1;
      const k = this.sceneScale;
      const maxW = 700;
      const w = Math.max(2, Math.min(cssW * k, maxW, cssW));
      const s = w / Math.max(1, cssW);
      this.W = Math.round(w);
      this.H = Math.max(2, Math.round(cssH * s));
      this.canvas.width = Math.round(cssW);
      this.canvas.height = Math.round(cssH);
      this.canvas.style.width = cssW + 'px';
      this.canvas.style.height = cssH + 'px';
      this.buf.width = this.W;
      this.buf.height = this.H;
      if (this.bctx) this.bctx.imageSmoothingEnabled = true;
    },

    setQuality(scale) {
      if (Math.abs(scale - this.sceneScale) < 0.01) return;
      this.sceneScale = scale;
      const c = this.canvas;
      this.resize(parseFloat(c.style.width) || c.clientWidth, parseFloat(c.style.height) || c.clientHeight, this.dpr);
    },

    /* ------------------------------------------------------------ 지오메트리 */
    setStage(stage) {
      this.stage = stage;
      this.tris = this.bake(stage.mesh);
      this.doorTris = this.bake(this.buildDoor(stage.door));
      this.stats.tris = (this.tris.n + this.doorTris.n);
    },

    bake(mesh) {
      const nv = mesh.pos.length / 3;
      const n = Math.floor(nv / 3);
      const pos = new Float32Array(n * 9);
      const nrm = new Float32Array(n * 3);
      const col = new Float32Array(n * 3);
      const emit = new Float32Array(n);
      for (let i = 0; i < n; i++) {
        const m = mesh.mat ? mesh.mat[i * 3] : 1;
        const c = matColor(m);
        val: {
          col[i * 3] = c[0]; col[i * 3 + 1] = c[1]; col[i * 3 + 2] = c[2];
        }
        emit[i] = hasProp.call(EMIT, m) ? EMIT[m] : 0;
        // 법선(삼각형 평균) — 방향 판정용
        let nx = 0, ny = 0, nz = 0;
        for (let v = 0; v < 3; v++) {
          const b = (i * 3 + v);
          nx += mesh.nrm[b * 3]; ny += mesh.nrm[b * 3 + 1]; nz += mesh.nrm[b * 3 + 2];
          pos[i * 9 + v * 3] = mesh.pos[b * 3];
          pos[i * 9 + v * 3 + 1] = mesh.pos[b * 3 + 1];
          pos[i * 9 + v * 3 + 2] = mesh.pos[b * 3 + 2];
        }
        const l = Math.hypot(nx, ny, nz) || 1;
        nrm[i * 3] = nx / l; nrm[i * 3 + 1] = ny / l; nrm[i * 3 + 2] = nz / l;
      }
      return { n: n, pos: pos, nrm: nrm, col: col, emit: emit };
    },

    buildDoor(door) {
      const { Builder, box, M } = NS.MESH;
      const b = new Builder();
      const W = 1.55, H = 2.32, T = 0.085;
      box(b, W / 2, H / 2, 0, W, H, T, 0, M.WOOD, 0.95);
      box(b, W - 0.17, 1.02, T / 2 + 0.06, 0.05, 0.05, 0.12, 0, M.BRASS, 1);
      box(b, W / 2, 1.62, T / 2 + 0.03, 0.42, 0.24, 0.02, 0, 100 + door.number, 1);
      return b;
    },

    /* ------------------------------------------------------------ render */
    render(state) {
      const ctx = this.bctx, S = this.stage;
      if (!S || !ctx) return;
      const W = this.W, H = this.H;
      const cam = state.cam, proj = state.proj, view = state.view;
      const vp = NS.M4.mul(proj, view);

      const fog = S.fogCol || [0.03, 0.032, 0.034];
      const fogCss = `rgb(${(fog[0] * 255) | 0},${(fog[1] * 255) | 0},${(fog[2] * 255) | 0})`;
      ctx.setTransform(1, 0, 0, 1, 0, 0);
      ctx.globalAlpha = 1;
      ctx.fillStyle = fogCss;
      ctx.fillRect(0, 0, W, H);
      this.stats.drawCalls = 0;

      const cx = cam.pos[0], cy = cam.pos[1], cz = cam.pos[2];
      const dx = cam.dir[0], dy = cam.dir[1], dz = cam.dir[2];
      const amb = S.amb || [0.05, 0.055, 0.06];
      const fogD = S.fog || 0.06;
      const flashOn = state.flashOn == null ? 1 : state.flashOn;
      const flashCol = state.flashColor || [1, 0.94, 0.82];
      const power = state.flashPower || 2.25;
      const lights = (state.lights || []).slice(0, 6);
      const LN = lights.length;

      // 화면 투영 헬퍼
      const px = [0, 0, 0], py = [0, 0, 0], pw = [0, 0, 0];
      let ok = true;

      const list = [];
      // 정적 메시
      this.collect(list, this.tris, vp, W, H, cx, cz, 30);
      // 문 (열림 각도 반영)
      const d = S.door;
      const dyaw = Math.atan2(-d.dirX, -d.dirZ) + (d.angle || 0);
      const hx = d.x + (-d.dirZ) * (-0.77), hz = d.z + (d.dirX) * (-0.77);
      this.collect(list, this.doorTris, vp, W, H, cx, cz, 24, [hx, 0, hz], dyaw);

      list.sort((a, b) => b.d - a.d);

      ctx.lineJoin = 'bevel';
      ctx.lineWidth = 1;

      for (let i = 0; i < list.length; i++) {
        const t = list[i];
        // 조명 계산
        const mx = (t.x0 + t.x1 + t.x2) / 3, my = (t.y0 + t.y1 + t.y2) / 3, mz = (t.z0 + t.z1 + t.z2) / 3;
        let r = amb[0] * 1.75, g = amb[1] * 1.75, b = amb[2] * 1.75;
        const nx = t.nx, ny = t.ny, nz = t.nz;
        if (t.emit > 0) {
          r += t.cr * t.emit; g += t.cg * t.emit; b += t.cb * t.emit;
        } else {
          // 손전등
          if (flashOn > 0.01) {
            let vx = mx - cx, vy = my - cy, vz = mz - cz;
            const dist = Math.hypot(vx, vy, vz) || 1;
            vx /= dist; vy /= dist; vz /= dist;
            const cosA = vx * dx + vy * dy + vz * dz;
            const cone = this.smooth(0.66, 0.905, cosA);
            if (cone > 0.001) {
              const ndl = Math.max(-(nx * vx + ny * vy + nz * vz), 0.08);
              const att = 1 / (1 + 0.018 * dist * dist);
              const k = cone * att * flashOn * power * (ndl * 0.9 + 0.1) * 0.52;
              r += t.cr * flashCol[0] * k; g += t.cg * flashCol[1] * k; b += t.cb * flashCol[2] * k;
            }
          }
          // 천장등 / 비상등
          for (let li = 0; li < LN; li++) {
            const L = lights[li];
            const lx = L.x - mx, ly = (L.y || 2.6) - my, lz = L.z - mz;
            const ld = Math.hypot(lx, ly, lz) || 1;
            const rad = L.radius || 5;
            if (ld > rad) continue;
            const a = 1 - ld / rad;
            const att = a * a;
            const ndl = Math.max((nx * lx + ny * ly + nz * lz) / ld, 0);
            const flick = (L.flick == null ? 1 : L.flick) * (L.power || 1) * 0.30;
            const k = att * (ndl * 0.85 + 0.15) * flick;
            r += t.cr * (L.color[0] * k); g += t.cg * (L.color[1] * k); b += t.cb * (L.color[2] * k);
          }
        }
        // 거리 안개
        const dd = Math.hypot(mx - cx, my - cy, mz - cz);
        const fg = Math.min(0.99, 1 - Math.exp(-Math.pow(dd * fogD * 1.22, 2)));
        r = r * (1 - fg) + fog[0] * fg;
        g = g * (1 - fg) + fog[1] * fg;
        b = b * (1 - fg) + fog[2] * fg;
        const exp = (state.exposure == null ? 1.25 : state.exposure) * 0.55;
        r = Math.pow(Math.min(1, r * exp), 0.85) * 255;
        g = Math.pow(Math.min(1, g * exp), 0.85) * 255;
        b = Math.pow(Math.min(1, b * exp), 0.85) * 255;
        ctx.fillStyle = `rgb(${r | 0},${g | 0},${b | 0})`;
        ctx.beginPath();
        ctx.moveTo(t.sx0, t.sy0);
        ctx.lineTo(t.sx1, t.sy1);
        ctx.lineTo(t.sx2, t.sy2);
        ctx.closePath();
        ctx.fill();
        this.stats.drawCalls++;
      }

      /* ---------- 발광 글로우 ---------- */
      ctx.globalCompositeOperation = 'lighter';
      const glows = state.glows || [];
      for (let i = 0; i < glows.length; i++) {
        const g0 = glows[i];
        const p = this.project(vp, g0.x, g0.y, g0.z, W, H);
        if (!p) continue;
        const dist = Math.hypot(g0.x - cx, g0.y - cy, g0.z - cz);
        const rad = Math.max(2, (g0.size || 0.5) * 120 / Math.max(0.6, dist));
        const a = Math.min(0.85, (g0.a == null ? 0.2 : g0.a) * (1 / (1 + dist * 0.12)));
        if (a < 0.01 || rad < 1.2) continue;
        const grd = ctx.createRadialGradient(p[0], p[1], 0, p[0], p[1], rad);
        grd.addColorStop(0, `rgba(${(g0.color[0] * 255) | 0},${(g0.color[1] * 255) | 0},${(g0.color[2] * 255) | 0},${a})`);
        grd.addColorStop(1, 'rgba(0,0,0,0)');
        ctx.fillStyle = grd;
        ctx.fillRect(p[0] - rad, p[1] - rad, rad * 2, rad * 2);
      }
      ctx.globalCompositeOperation = 'source-over';

      /* ---------- 괴물 / 동료 실루엣 ---------- */
      if (state.creatures && !(NS.MonsterArt && NS.MonsterArt.ready())) for (const c of state.creatures) this.drawActor(ctx, vp, W, H, c, c.kind === 'chase' ? [0.03, 0.03, 0.036] : [0.05, 0.03, 0.03], c.scale || 1, cx, cy, cz);
      if (state.companions) for (const c of state.companions) this.drawActor(ctx, vp, W, H, c, c.friend ? [0.16, 0.24, 0.30] : [0.13, 0.15, 0.13], 0.95, cx, cy, cz);

      /* ---------- 손전등 빛무리 ---------- */
      if (flashOn > 0.02) {
        const gx = W * 0.5, gy = H * 0.52;
        const rad = Math.max(W, H) * 0.62;
        const grd = ctx.createRadialGradient(gx, gy, 0, gx, gy, rad);
        grd.addColorStop(0, `rgba(255,244,225,${0.10 * flashOn})`);
        grd.addColorStop(0.45, `rgba(255,236,205,${0.045 * flashOn})`);
        grd.addColorStop(1, 'rgba(0,0,0,0)');
        ctx.globalCompositeOperation = 'lighter';
        ctx.fillStyle = grd;
        ctx.fillRect(0, 0, W, H);
        ctx.globalCompositeOperation = 'source-over';
      }

      /* ---------- 비네트 · 피격 · 페이드 ---------- */
      const vig = state.vignette == null ? 1 : state.vignette;
      const vg = ctx.createRadialGradient(W / 2, H / 2, Math.min(W, H) * 0.10 * vig, W / 2, H / 2, Math.max(W, H) * 0.62 * vig);
      vg.addColorStop(0, 'rgba(0,0,0,0)');
      vg.addColorStop(0.72, 'rgba(0,0,0,0.55)');
      vg.addColorStop(1, 'rgba(0,0,0,0.96)');
      ctx.fillStyle = vg;
      ctx.fillRect(0, 0, W, H);

      if (state.damage > 0.01) {
        const dg = ctx.createRadialGradient(W / 2, H / 2, Math.min(W, H) * 0.28, W / 2, H / 2, Math.max(W, H) * 0.7);
        dg.addColorStop(0, 'rgba(0,0,0,0)');
        dg.addColorStop(1, `rgba(120,10,8,${0.75 * state.damage})`);
        ctx.fillStyle = dg;
        ctx.fillRect(0, 0, W, H);
      }
      if (state.glitch > 0.01) {
        ctx.fillStyle = `rgba(40,0,60,${0.18 * Math.min(1, state.glitch)})`;
        ctx.fillRect(0, 0, W, H);
      }
      if (state.flash > 0.01) {
        ctx.fillStyle = `rgba(255,246,232,${Math.min(1, state.flash)})`;
        ctx.fillRect(0, 0, W, H);
      }
      if (state.fade > 0.001) {
        ctx.fillStyle = `rgba(0,0,0,${Math.min(1, state.fade)})`;
        ctx.fillRect(0, 0, W, H);
      }

      /* ---------- 업스케일 ---------- */
      const o = this.ctx;
      o.setTransform(1, 0, 0, 1, 0, 0);
      o.imageSmoothingEnabled = true;
      o.drawImage(this.buf, 0, 0, this.canvas.width, this.canvas.height);
    },

    smooth(a, b, x) {
      const t = Math.max(0, Math.min(1, (x - a) / (b - a || 1)));
      return t * t * (3 - 2 * t);
    },

    collect(out, mesh, vp, W, H, cx, cz, maxDist, offset, yaw) {
      if (!mesh || !mesh.n) return;
      const pos = mesh.pos;
      const ca = yaw != null ? Math.cos(yaw) : 1, sa = yaw != null ? Math.sin(yaw) : 0;
      const ox = offset ? offset[0] : 0, oy = offset ? offset[1] : 0, oz = offset ? offset[2] : 0;
      const near = 0.10;
      for (let i = 0; i < mesh.n; i++) {
        let x0 = pos[i * 9], y0 = pos[i * 9 + 1], z0 = pos[i * 9 + 2];
        let x1 = pos[i * 9 + 3], y1 = pos[i * 9 + 4], z1 = pos[i * 9 + 5];
        let x2 = pos[i * 9 + 6], y2 = pos[i * 9 + 7], z2 = pos[i * 9 + 8];
        if (yaw != null) {
          const rx0 = x0 * ca + z0 * sa, rz0 = -x0 * sa + z0 * ca;
          const rx1 = x1 * ca + z1 * sa, rz1 = -x1 * sa + z1 * ca;
          const rx2 = x2 * ca + z2 * sa, rz2 = -x2 * sa + z2 * ca;
          x0 = rx0; z0 = rz0; x1 = rx1; z1 = rz1; x2 = rx2; z2 = rz2;
        }
        x0 += ox; y0 += oy; z0 += oz;
        x1 += ox; y1 += oy; z1 += oz;
        x2 += ox; y2 += oy; z2 += oz;
        // 거리 컷
        const mxd = (x0 + x1 + x2) / 3 - cx, mzd = (z0 + z1 + z2) / 3 - cz;
        if (mxd * mxd + mzd * mzd > maxDist * maxDist) continue;
        // 클립 공간
        const a = this.clip(vp, x0, y0, z0), b = this.clip(vp, x1, y1, z1), c = this.clip(vp, x2, y2, z2);
        if (a[3] < near || b[3] < near || c[3] < near) continue;
        const ax = (a[0] / a[3] * 0.5 + 0.5) * W, ay = (1 - (a[1] / a[3] * 0.5 + 0.5)) * H;
        const bx = (b[0] / b[3] * 0.5 + 0.5) * W, by = (1 - (b[1] / b[3] * 0.5 + 0.5)) * H;
        const cxx = (c[0] / c[3] * 0.5 + 0.5) * W, cyy = (1 - (c[1] / c[3] * 0.5 + 0.5)) * H;
        // 화면 밖
        if ((ax < -W && bx < -W && cxx < -W) || (ax > W * 2 && bx > W * 2 && cxx > W * 2)) continue;
        if ((ay < -H && by < -H && cyy < -H) || (ay > H * 2 && by > H * 2 && cyy > H * 2)) continue;
        // 뒤집힘(역방향) 컷
        const area = (bx - ax) * (cyy - ay) - (cxx - ax) * (by - ay);
        if (area >= -0.4) continue;
        out.push({
          sx0: ax, sy0: ay, sx1: bx, sy1: by, sx2: cxx, sy2: cyy,
          x0: x0, y0: y0, z0: z0, x1: x1, y1: y1, z1: z1, x2: x2, y2: y2, z2: z2,
          nx: mesh.nrm[i * 3], ny: mesh.nrm[i * 3 + 1], nz: mesh.nrm[i * 3 + 2],
          cr: mesh.col[i * 3], cg: mesh.col[i * 3 + 1], cb: mesh.col[i * 3 + 2],
          emit: mesh.emit[i],
          d: (a[3] + b[3] + c[3]) / 3
        });
      }
    },

    clip(vp, x, y, z) {
      return [
        vp[0] * x + vp[4] * y + vp[8] * z + vp[12],
        vp[1] * x + vp[5] * y + vp[9] * z + vp[13],
        vp[2] * x + vp[6] * y + vp[10] * z + vp[14],
        vp[3] * x + vp[7] * y + vp[11] * z + vp[15]
      ];
    },

    project(vp, x, y, z, W, H) {
      const c = this.clip(vp, x, y, z);
      if (c[3] < 0.08) return null;
      return [(c[0] / c[3] * 0.5 + 0.5) * W, (1 - (c[1] / c[3] * 0.5 + 0.5)) * H, c[3]];
    },

    /* 사람/괴물 실루엣 (빌보드) */
    drawActor(ctx, vp, W, H, a, col, sc, cx, cy, cz) {
      const base = this.project(vp, a.x, 0.02, a.z, W, H);
      const head = this.project(vp, a.x, 1.75 * sc, a.z, W, H);
      if (!base || !head) return;
      const dist = Math.hypot(a.x - cx, a.z - cz);
      const hgt = Math.abs(base[1] - head[1]);
      if (hgt < 1.5) return;
      const wid = Math.min(hgt * 0.24, W * 0.28);
      const x = (base[0] + head[0]) / 2;
      const yb = base[1], yt = head[1];
      const alpha = Math.max(0.12, Math.min(1, 1 - dist / 22));
      ctx.globalAlpha = alpha;
      // 몸통
      ctx.fillStyle = `rgb(${(col[0] * 255) | 0},${(col[1] * 255) | 0},${(col[2] * 255) | 0})`;
      ctx.beginPath();
      ctx.ellipse(x, (yb + yt) / 2 + hgt * 0.12, wid * 0.55, hgt * 0.42, 0, 0, Math.PI * 2);
      ctx.fill();
      // 머리
      ctx.beginPath();
      ctx.arc(x, yt + hgt * 0.06, wid * 0.26, 0, Math.PI * 2);
      ctx.fill();
      // 다리
      ctx.fillRect(x - wid * 0.26, (yb + yt) / 2 + hgt * 0.35, wid * 0.18, hgt * 0.28);
      ctx.fillRect(x + wid * 0.08, (yb + yt) / 2 + hgt * 0.35, wid * 0.18, hgt * 0.28);
      // 눈 (괴물)
      if (a.kind === 'chase' || a.kind === 'rush') {
        ctx.globalCompositeOperation = 'lighter';
        const ex = x + Math.sin(a.yaw || 0) * wid * 0.1;
        const ey = yt + hgt * 0.05;
        const rg = ctx.createRadialGradient(ex, ey, 0, ex, ey, Math.max(2, wid * 0.5));
        rg.addColorStop(0, 'rgba(255,30,20,0.9)');
        rg.addColorStop(1, 'rgba(255,20,10,0)');
        ctx.fillStyle = rg;
        ctx.fillRect(ex - wid, ey - wid, wid * 2, wid * 2);
        ctx.globalCompositeOperation = 'source-over';
      }
      ctx.globalAlpha = 1;
    },

    /* Renderer(render.js) 인스턴스에 2D 구현을 갈아끼운다 */
    attach(target, canvas) {
      R2.init(canvas);                       // 실패하면 그대로 던져 game.js 가 안내문을 띄운다
      const keys = ['init', 'resize', 'setStage', 'render', 'setQuality', 'smooth', 'collect', 'clip', 'project', 'drawActor', 'bake', 'buildDoor'];
      for (const k of keys) target[k] = R2[k].bind(R2);
      target.is2d = true;
      target.mode = '2d';
      target.canvas = canvas;
      target.sceneScale = R2.sceneScale;
      target.stats = R2.stats;
      target.hasDeriv = false;
      target.ctxName = '2d';
      return target;
    }
  };

  NS.Renderer2D = R2;
})(window.NS);
