/* 플레이타임 : 블루 핸드 — 2D 레이캐스팅 폴백 렌더러 (텍스처 바닥·천장 캐스팅 + 정교한 음영) */
(function () {
  const PT = (window.PT = window.PT || {});
  const U = PT.U;
  const Wd = PT.World;

  // 바닥/천장 샘플용 저해상도 버퍼
  let lowCv = null, lowCtx = null;

  function tileData(name) {
    const atlas = PT.Art.atlas, T = PT.Art.TEX;
    const i = PT.Art.tileIndex[name] == null ? 0 : PT.Art.tileIndex[name];
    const c = document.createElement('canvas');
    c.width = T; c.height = T;
    const x = c.getContext('2d');
    x.drawImage(atlas, (i % 4) * T, Math.floor(i / 4) * T, T, T, 0, 0, T, T);
    return x.getImageData(0, 0, T, T).data;
  }

  class RC2D {
    constructor(canvas) {
      this.canvas = canvas;
      this.ctx = canvas.getContext('2d', { alpha: false });
      this.name = '2D RAYCAST';
      this.ok = true;
      this.hands3d = false;
      this.mode3d = false;
      this.canvas.style.imageRendering = 'auto';
      this.zbuf = null;
      this.frame = 0;
      PT.Art.buildAtlas();
      this.floorPx = tileData('floor');
      this.ceilPx = tileData('ceil');
      this.texT = PT.Art.TEX;
      lowCv = document.createElement('canvas');
      lowCtx = lowCv.getContext('2d');
      this.lowData = null;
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
      // 저해상도 버퍼 크기
      const ds = rw > 900 ? 3 : 2.5;
      this.lw = Math.max(24, Math.ceil(rw / ds));
      this.lh = Math.max(24, Math.ceil(rh / ds));
      lowCv.width = this.lw; lowCv.height = this.lh;
      this.lowImg = lowCtx.createImageData(this.lw, this.lh);
      this.lowBuf = this.lowImg.data;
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
      const dirX = Math.sin(cam.a), dirZ = -Math.cos(cam.a);
      const planeX = Math.cos(cam.a) * planeLen, planeZ = Math.sin(cam.a) * planeLen;
      this.castFloorCeiling(sc, horizon, proj, camH, dirX, dirZ, planeX, planeZ);
      // 저해상도 버퍼를 화면에 확대 (부드럽게)
      ctx.imageSmoothingEnabled = true;
      this.ctx.drawImage(lowCv, 0, 0, W, H);
      ctx.imageSmoothingEnabled = false;

      const step = W > 720 ? 2 : 1;
      const atlas = PT.Art.atlas;
      const T = PT.Art.TEX;
      const fog = sc.fog;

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
        let mat = 'concrete';
        while (!hit && guard++ < 80) {
          if (sideX < sideZ) { sideX += dX; mapX += stepX; side = 0; }
          else { sideZ += dZ; mapZ += stepZ; side = 1; }
          if (mapX < 0 || mapZ < 0 || mapX >= Wd.W || mapZ >= Wd.H) { hit = 1; mat = 'concrete'; break; }
          if (Wd.grid[mapZ * Wd.W + mapX] === 1) { hit = 1; mat = Wd.material[mapZ * Wd.W + mapX] || 'lobby'; }
        }
        const perp = side === 0 ? sideX - dX : sideZ - dZ;
        const dist = Math.max(0.05, perp);
        this.zbuf[x] = dist;
        if (step === 2) this.zbuf[x + 1] = dist;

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

        // 조명: 손전등 원뿔 + 거리 감쇠 + 램프
        const angToWall = Math.atan2(rdX, -rdZ);
        let cone = Math.cos(U.angDiff(angToWall, cam.a));
        cone = U.clamp((cone - 0.4) / 0.52, 0, 1);
        const wx = cam.x + rdX * dist, wz = cam.z + rdZ * dist;
        const flash = sc.flash * cone / (1 + 0.075 * dist * dist) * 2.3;
        let bright = sc.ambient * 0.55 + flash * 0.62;
        for (const L of sc.lights || []) {
          const dl = Math.hypot(L.x - wx, L.z - wz);
          if (dl < L.rad) { const k = 1 - dl / L.rad; bright += k * k * (L.i || 1) * 0.55; }
        }
        bright *= sc.flicker;
        const shade = U.clamp(1 - bright, 0, 1);
        const fogK = U.clamp(1 - Math.exp(-dist * 0.07), 0, 0.95);

        // 벽면 세로 음영 (위·아래 모서리 어둡게)
        const hPix = Math.max(1, yBot - yTop);
        try {
          ctx.drawImage(atlas, sx, sy, 1, T, x, yTop, step, hPix);
        } catch (e) {}
        if (shade > 0.01) {
          ctx.fillStyle = 'rgba(3,6,7,' + (shade * 0.9).toFixed(3) + ')';
          ctx.fillRect(x, yTop, step, hPix);
        }
        if (fogK > 0.01) {
          ctx.fillStyle = 'rgba(' + (fog[0] * 255 | 0) + ',' + (fog[1] * 255 | 0) + ',' + (fog[2] * 255 | 0) + ',' + (fogK * 0.9).toFixed(3) + ')';
          ctx.fillRect(x, yTop, step, hPix);
        }
        // 상단 그라디언트(천장 접합부 어둡게)
        const gradH = Math.min(hPix, Math.max(6, hPix * 0.22));
        const gTop = ctx.createLinearGradient(0, yTop, 0, yTop + gradH);
        gTop.addColorStop(0, 'rgba(0,0,0,0.55)');
        gTop.addColorStop(1, 'rgba(0,0,0,0)');
        ctx.fillStyle = gTop;
        ctx.fillRect(x, yTop, step, gradH);
        // 하단 접지부 어둡게
        const gBot = ctx.createLinearGradient(0, yBot - gradH * 0.7, 0, yBot);
        gBot.addColorStop(0, 'rgba(0,0,0,0)');
        gBot.addColorStop(1, 'rgba(0,0,0,0.5)');
        ctx.fillStyle = gBot;
        ctx.fillRect(x, yBot - gradH * 0.7, step, gradH * 0.7);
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
        const x0 = Math.max(0, Math.floor(left));
        const x1 = Math.min(W - 1, Math.ceil(left + w));
        const stripW = Math.max(1, w / 24);
        // 바닥 접지 그림자
        if (s.h > 0.7 && ty < 12) {
          const sg = ctx.createRadialGradient(screenX, bottom, 1, screenX, bottom, w * 0.42);
          sg.addColorStop(0, 'rgba(0,0,0,0.55)');
          sg.addColorStop(1, 'rgba(0,0,0,0)');
          ctx.save();
          ctx.globalAlpha = U.clamp(1.2 - ty / 12, 0, 1) * 0.8;
          ctx.fillStyle = sg;
          ctx.beginPath();
          ctx.ellipse(screenX, bottom, w * 0.42, Math.max(3, w * 0.12), 0, 0, 7);
          ctx.fill();
          ctx.restore();
        }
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
        // 어둠 속 실루엣 보정: 위쪽을 살짝 어둡게
        if (bright < 0.75) {
          ctx.globalAlpha = U.clamp((0.78 - bright) * 0.9, 0, 0.55);
          ctx.fillStyle = '#04080a';
          ctx.fillRect(Math.max(0, left), top, Math.min(W, w), h * 0.35);
        }
        ctx.restore();
      }

      // 손전등 광원
      if (sc.flash > 0.02) {
        const g = ctx.createRadialGradient(W / 2, horizon + H * 0.06, H * 0.02, W / 2, horizon + H * 0.06, H * 0.72);
        g.addColorStop(0, 'rgba(255,240,210,' + (0.05 * sc.flash) + ')');
        g.addColorStop(0.35, 'rgba(210,230,215,' + (0.02 * sc.flash) + ')');
        g.addColorStop(1, 'rgba(0,0,0,0)');
        ctx.fillStyle = g; ctx.fillRect(0, 0, W, H);
      }

      // 비네트
      const vg = ctx.createRadialGradient(W / 2, H / 2, H * 0.2, W / 2, H / 2, H * 0.88);
      vg.addColorStop(0, 'rgba(0,0,0,0)'); vg.addColorStop(1, 'rgba(0,0,0,0.8)');
      ctx.fillStyle = vg; ctx.fillRect(0, 0, W, H);
    }

    // 바닥·천장 텍스처 캐스팅 (저해상도 버퍼에 직접 픽셀 기록)
    castFloorCeiling(sc, horizon, proj, camH, dirX, dirZ, planeX, planeZ) {
      const buf = this.lowBuf;
      const lw = this.lw, lh = this.lh;
      const fw = this.W, fh = this.H;
      const T = this.texT;
      const fpx = this.floorPx, cpx = this.ceilPx;
      const fog = sc.fog;
      const fogR = fog[0] * 255, fogG = fog[1] * 255, fogB = fog[2] * 255;
      const amb = sc.ambient * sc.flicker;
      const lights = (sc.lights || []).slice(0, 3);
      const flash = sc.flash;
      const camA = sc.cam.a;
      for (let ly = 0; ly < lh; ly++) {
        // 화면 좌표
        const sy = (ly + 0.5) * (fh / lh);
        const isCeil = sy < horizon;
        const p = Math.abs(sy - horizon) + 0.6;
        // 천장은 (3.0 - camH), 바닥은 camH 높이
        const hgt = isCeil ? Math.max(0.05, 3.0 - camH) : camH;
        const rowDist = (proj * hgt) / p;
        if (rowDist > 46) {
          for (let lx = 0; lx < lw; lx++) {
            const i4 = (ly * lw + lx) * 4;
            buf[i4] = fogR; buf[i4 + 1] = fogG; buf[i4 + 2] = fogB; buf[i4 + 3] = 255;
          }
          continue;
        }
        const stepX = (rowDist * 2 * planeX) / lw;
        const stepZ = (rowDist * 2 * planeZ) / lw;
        let wx = sc.cam.x + rowDist * (dirX - planeX);
        let wz = sc.cam.z + rowDist * (dirZ - planeZ);
        const fogK = U.clamp(1 - Math.exp(-rowDist * 0.075), 0, 0.95);
        const src = isCeil ? cpx : fpx;
        for (let lx = 0; lx < lw; lx++) {
          const i4 = (ly * lw + lx) * 4;
          // 타일 좌표 (2m 간격 반복)
          let tu = (wx * 0.5) % 1; if (tu < 0) tu += 1;
          let tv = (wz * 0.5) % 1; if (tv < 0) tv += 1;
          const px4 = ((tv * T | 0) * T + (tu * T | 0)) * 4;
          let r = src[px4], g = src[px4 + 1], b = src[px4 + 2];
          // 조명
          let light = amb * 0.7;
          if (flash > 0.01) {
            const ang = Math.atan2(wx - sc.cam.x, -(wz - sc.cam.z));
            let cone = Math.cos(U.angDiff(ang, camA));
            cone = U.clamp((cone - 0.45) / 0.5, 0, 1);
            light += flash * cone / (1 + 0.07 * rowDist * rowDist) * 1.5;
          }
          for (let li = 0; li < lights.length; li++) {
            const L = lights[li];
            const dl = (L.x - wx) * (L.x - wx) + (L.z - wz) * (L.z - wz);
            if (dl < L.rad * L.rad) {
              const k = 1 - Math.sqrt(dl) / L.rad;
              light += k * k * (L.i || 1) * (0.45 + (L.r + L.g + L.b) * 0.2);
            }
          }
          light = U.clamp(light, 0.03, 1.7);
          r *= light; g *= light; b *= light;
          // 안개
          r = r * (1 - fogK) + fogR * fogK;
          g = g * (1 - fogK) + fogG * fogK;
          b = b * (1 - fogK) + fogB * fogK;
          buf[i4] = r; buf[i4 + 1] = g; buf[i4 + 2] = b; buf[i4 + 3] = 255;
          wx += stepX; wz += stepZ;
        }
      }
      lowCtx.putImageData(this.lowImg, 0, 0);
    }
  }

  PT.RC2D = RC2D;
})();
