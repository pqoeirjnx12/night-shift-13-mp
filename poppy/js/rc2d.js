/* 플레이타임 : 블루 핸드 — 2D 레이캐스팅 폴백 렌더러 */
(function () {
  const PT = (window.PT = window.PT || {});
  const U = PT.U;
  const Wd = PT.World;

  class RC2D {
    constructor(canvas) {
      this.canvas = canvas;
      this.ctx = canvas.getContext('2d', { alpha: false });
      this.name = '2D RAYCAST';
      this.ok = true;
      this.canvas.style.imageRendering = 'auto';
      this.zbuf = null;
      this.frame = 0;
      PT.Art.buildAtlas();
    }

    resize(w, h, scale) {
      const rw = Math.max(2, Math.round(w * scale));
      const rh = Math.max(2, Math.round(h * scale));
      if (this.canvas.width !== rw || this.canvas.height !== rh) {
        this.canvas.width = rw; this.canvas.height = rh;
      }
      this.W = rw; this.H = rh;
      this.zbuf = new Float32Array(rw);
      this.ctx.imageSmoothingEnabled = false;
    }

    render(sc, q) {
      const ctx = this.ctx, W = this.W, H = this.H;
      const cam = sc.cam;
      const fov = (sc.fov || 76) * Math.PI / 180;
      const halfFov = fov / 2;
      const planeLen = Math.tan(halfFov);
      const horizon = H * 0.5 + (cam.pitch || 0) * H * 1.15;
      const proj = (H * 0.5) / Math.tan(halfFov);
      const camH = cam.y || 1.62;

      ctx.save();
      // 천장
      const cg = ctx.createLinearGradient(0, 0, 0, Math.max(1, horizon));
      cg.addColorStop(0, 'rgb(9,11,14)');
      cg.addColorStop(0.55, `rgba(${sc.fog[0] * 255 | 0},${sc.fog[1] * 255 | 0},${sc.fog[2] * 255 | 0},1)`);
      cg.addColorStop(1, `rgba(${Math.min(255, sc.fog[0] * 255 + 12) | 0},${Math.min(255, sc.fog[1] * 255 + 16) | 0},${Math.min(255, sc.fog[2] * 255 + 14) | 0},1)`);
      ctx.fillStyle = cg; ctx.fillRect(0, 0, W, Math.max(0, horizon));
      // 천장 원근 타일
      ctx.strokeStyle = 'rgba(120,150,142,0.07)';
      ctx.lineWidth = 1;
      for (let i = 1; i < 9; i++) {
        const z = i * 1.3;
        const y = horizon - (proj * (3.0 - (cam.y || 1.62))) / z;
        if (y < 0 || y > horizon) continue;
        ctx.globalAlpha = U.clamp(0.85 - z / 12, 0.08, 0.6);
        ctx.beginPath(); ctx.moveTo(0, y); ctx.lineTo(W, y); ctx.stroke();
      }
      ctx.globalAlpha = 0.25;
      for (let i = -6; i <= 6; i++) {
        ctx.beginPath(); ctx.moveTo(W / 2 + i * W * 0.014, horizon); ctx.lineTo(W / 2 + i * W * 0.14, 0); ctx.stroke();
      }
      ctx.globalAlpha = 1;
      // 바닥
      const fg = ctx.createLinearGradient(0, Math.max(0, horizon), 0, H);
      fg.addColorStop(0, `rgba(${Math.min(255, sc.fog[0] * 255 + 10) | 0},${Math.min(255, sc.fog[1] * 255 + 13) | 0},${Math.min(255, sc.fog[2] * 255 + 11) | 0},1)`);
      fg.addColorStop(0.35, 'rgb(30,35,34)');
      fg.addColorStop(1, 'rgb(10,12,13)');
      ctx.fillStyle = fg; ctx.fillRect(0, Math.max(0, horizon), W, H - Math.max(0, horizon));

      // 바닥 원근 타일
      ctx.strokeStyle = 'rgba(160,190,180,0.07)';
      ctx.lineWidth = 1;
      for (let i = 1; i < 14; i++) {
        const z = i * 1.1;
        const y = horizon + (proj * camH) / z;
        if (y < 0 || y > H) continue;
        ctx.globalAlpha = U.clamp(1.1 - z / 14, 0.1, 0.7);
        ctx.beginPath(); ctx.moveTo(0, y); ctx.lineTo(W, y); ctx.stroke();
      }
      ctx.globalAlpha = 0.35;
      for (let i = -8; i <= 8; i++) {
        const x = W / 2 + i * W * 0.12;
        ctx.beginPath(); ctx.moveTo(W / 2 + i * W * 0.012, horizon); ctx.lineTo(x, H); ctx.stroke();
      }
      ctx.globalAlpha = 1;

      const dirX = Math.sin(cam.a), dirZ = -Math.cos(cam.a);
      const planeX = Math.cos(cam.a) * planeLen, planeZ = Math.sin(cam.a) * planeLen;
      const step = W > 720 ? 2 : 1;
      const flashDirX = dirX, flashDirZ = dirZ;
      const atlas = PT.Art.atlas;
      const T = PT.Art.TEX;

      for (let x = 0; x < W; x += step) {
        const camX = (2 * x) / W - 1;
        const rdX = dirX + planeX * camX;
        const rdZ = dirZ + planeZ * camX;
        let mapX = Math.floor(cam.x), mapZ = Math.floor(cam.z);
        const dX = Math.abs(1 / (rdX || 1e-9)), dZ = Math.abs(1 / (rdZ || 1e-9));
        let stepX, stepZ, sideX, sideZ;
        if (rdX < 0) { stepX = -1; sideX = (cam.x - mapX) * dX; } else { stepX = 1; sideX = (mapX + 1 - cam.x) * dX; }
        if (rdZ < 0) { stepZ = -1; sideZ = (cam.z - mapZ) * dZ; } else { stepZ = 1; sideZ = (mapZ + 1 - cam.z) * dZ; }
        let hit = 0, side = 0, guard = 0;
        let mat = 'tile';
        while (!hit && guard++ < 80) {
          if (sideX < sideZ) { sideX += dX; mapX += stepX; side = 0; }
          else { sideZ += dZ; mapZ += stepZ; side = 1; }
          if (mapX < 0 || mapZ < 0 || mapX >= Wd.W || mapZ >= Wd.H) { hit = 1; mat = 'concrete'; break; }
          if (Wd.grid[mapZ * Wd.W + mapX] === 1) { hit = 1; mat = Wd.material[mapZ * Wd.W + mapX] || 'tile'; }
        }
        const perp = side === 0 ? sideX - dX : sideZ - dZ;
        const dist = Math.max(0.05, perp);
        const z0 = Math.max(-1, dist);
        this.zbuf[x] = z0;
        if (step === 2) this.zbuf[x + 1] = z0;

        const lineH = proj / dist;
        const top = horizon - lineH * (camH / 3.0) * 1.0 + lineH * 0.0;
        // 벽 높이 3.0, 눈높이 camH → 벽 상단 y = horizon - proj*(3-camH)/dist
        const yTop = horizon - (proj * (3.0 - camH)) / dist;
        const yBot = horizon + (proj * camH) / dist;
        let wallX = side === 0 ? cam.z + dist * rdZ : cam.x + dist * rdX;
        wallX -= Math.floor(wallX);
        let texX = Math.floor(wallX * T);
        if ((side === 0 && rdX > 0) || (side === 1 && rdZ < 0)) texX = T - texX - 1;
        texX = U.clamp(texX, 0, T - 1);
        const ti = PT.Art.tileIndex[mat] || 0;
        const sx = (ti % 4) * T + texX;
        const sy = Math.floor(ti / 4) * T;

        // 조명
        const angToWall = Math.atan2(rdX, -rdZ);
        let cone = Math.cos(U.angDiff(angToWall, cam.a));
        cone = U.clamp((cone - 0.42) / 0.5, 0, 1);
        const flash = sc.flash * cone / (1 + 0.09 * dist * dist) * 2.2;
        let bright = sc.ambient * 0.8 + flash * 0.55;
        for (const L of sc.lights || []) {
          const dl = Math.hypot(L.x - (cam.x + rdX * dist), L.z - (cam.z + rdZ * dist));
          if (dl < L.rad) bright += (1 - dl / L.rad) * (1 - dl / L.rad) * (L.i || 1) * 0.75;
        }
        bright *= sc.flicker;
        const fogK = U.clamp(1 - Math.exp(-dist * 0.062), 0, 0.94);
        try {
          ctx.drawImage(atlas, sx, sy, 1, T, x, yTop, step, Math.max(1, yBot - yTop));
        } catch (e) {}
        // 음영
        bright = bright / (1 + bright * 0.55);
        const shade = U.clamp(1 - bright, 0, 1);
        if (shade > 0.01) {
          ctx.fillStyle = `rgba(3,6,6,${shade * 0.92})`;
          ctx.fillRect(x, yTop, step, Math.max(1, yBot - yTop));
        }
        if (fogK > 0.01) {
          ctx.fillStyle = `rgba(${sc.fog[0] * 255 | 0},${sc.fog[1] * 255 | 0},${sc.fog[2] * 255 | 0},${fogK * 0.85})`;
          ctx.fillRect(x, yTop, step, Math.max(1, yBot - yTop));
        }
      }

      // 스프라이트
      const sprites = (sc.sprites || []).slice().sort((p, q2) => q2.dist - p.dist);
      for (const s of sprites) {
        if (s.alpha <= 0.01) continue;
        const dx = s.x - cam.x, dz = s.z - cam.z;
        const invDet = 1 / (planeX * dirZ - dirX * planeZ);
        const tx = invDet * (dirZ * dx - dirX * dz);
        const ty = invDet * (-planeZ * dx + planeX * dz);
        if (ty <= 0.12) continue;
        const screenX = (W / 2) * (1 + tx / ty);
        const h = (proj * (s.h || 1)) / ty;
        const w = (proj * (s.w || 1)) / ty;
        const bottom = horizon + (proj * (camH - (s.y0 || 0))) / ty;
        const top = bottom - h;
        const left = screenX - w / 2;
        if (left > W || left + w < 0) continue;
        let bright = s.bright == null ? 0.85 : s.bright;
        const alpha = Math.min(1, s.alpha) * U.clamp(bright, 0.05, 1);
        // 컬럼 단위 클리핑
        const x0 = Math.max(0, Math.floor(left));
        const x1 = Math.min(W - 1, Math.ceil(left + w));
        const stripW = Math.max(1, w / 24);
        ctx.save();
        for (let px = x0; px <= x1; px += Math.max(1, Math.floor(stripW))) {
          const col = Math.min(W - 1, px);
          if (this.zbuf[col] < ty - 0.15) continue;
          const u0 = (px - left) / w;
          const u1 = Math.min(1, (px + stripW - left) / w);
          if (u1 <= 0) continue;
          const sw = Math.max(1, (u1 - u0) * s.img.width);
          try {
            ctx.globalAlpha = alpha;
            ctx.drawImage(s.img, u0 * s.img.width, 0, sw, s.img.height, px, top, Math.max(1, stripW), h);
          } catch (e) {}
        }
        ctx.restore();
      }

      // 손전등 광원
      if (sc.flash > 0.02) {
        const g = ctx.createRadialGradient(W / 2, horizon + H * 0.06, H * 0.02, W / 2, horizon + H * 0.06, H * 0.72);
        g.addColorStop(0, `rgba(255,240,210,${0.05 * sc.flash})`);
        g.addColorStop(0.35, `rgba(210,230,215,${0.02 * sc.flash})`);
        g.addColorStop(1, 'rgba(0,0,0,0)');
        ctx.fillStyle = g; ctx.fillRect(0, 0, W, H);
      }

      // 비네트
      const vg = ctx.createRadialGradient(W / 2, H / 2, H * 0.22, W / 2, H / 2, H * 0.85);
      vg.addColorStop(0, 'rgba(0,0,0,0)'); vg.addColorStop(1, 'rgba(0,0,0,0.78)');
      ctx.fillStyle = vg; ctx.fillRect(0, 0, W, H);
      ctx.restore();
    }
  }

  PT.RC2D = RC2D;
})();
