/* =========================================================================
   야간 당직 : 13번 문  —  monster-art.js
   괴물 일러스트 스프라이트

   assets/monsters/*.webp 는 검은 배경 일러스트라, 어둠 속에서 '가산 합성'으로
   그리면 배경은 사라지고 윤곽과 얼굴만 떠오른다. 뒤에 검은 번짐을 먼저 깔아
   몸체가 실루엣처럼 장면을 가리게 한다.

   - rush   : 러시형 괴물 얼굴 (rusher)
   - chase  : 추격자 (pursuer)
   - anomaly: 속삭이는 망령 (wraith)
   - 점프스케어 오버레이: jumpscare
   ========================================================================= */
(function (NS) {
  'use strict';

  const SRC = {
    rusher: 'assets/monsters/rusher.webp',
    wraith: 'assets/monsters/wraith.webp',
    pursuer: 'assets/monsters/pursuer.webp',
    jumpscare: 'assets/monsters/jumpscare.webp'
  };
  const IMG = {};
  let waiting = 0;
  const KIND = { rush: 'rusher', chase: 'pursuer', anomaly: 'wraith', whisper: 'wraith', rusher: 'rusher', pursuer: 'pursuer', wraith: 'wraith' };

  function load() {
    for (const k in SRC) {
      if (IMG[k]) continue;
      waiting++;
      const im = new Image();
      im.onload = () => { waiting--; };
      im.onerror = () => { waiting--; IMG[k] = null; };
      im.src = SRC[k];
      IMG[k] = im;
    }
  }

  function ready() {
    return waiting === 0 && !!(IMG.rusher && IMG.rusher.naturalWidth);
  }

  /* --- 행렬 (열 우선, GL 규약) --- */
  function mul(a, b) {
    const o = new Float32Array(16);
    for (let c = 0; c < 4; c++) {
      for (let r = 0; r < 4; r++) {
        o[c * 4 + r] = a[r] * b[c * 4] + a[4 + r] * b[c * 4 + 1] + a[8 + r] * b[c * 4 + 2] + a[12 + r] * b[c * 4 + 3];
      }
    }
    return o;
  }

  /* 월드 좌표 → 화면 좌표 (proj*view 사용) */
  function project(m, x, y, z, W, H) {
    const cx = m[0] * x + m[4] * y + m[8] * z + m[12];
    const cy = m[1] * x + m[5] * y + m[9] * z + m[13];
    const cw = m[3] * x + m[7] * y + m[11] * z + m[15];
    if (cw <= 0.05) return null;
    return { x: (cx / cw * 0.5 + 0.5) * W, y: (1 - (cy / cw * 0.5 + 0.5)) * H, w: cw };
  }

  /* 화면에 스프라이트 한 장 (발밑 좌표 기준) */
  function draw(ctx, key, sx, footY, height, opts) {
    const im = IMG[key];
    if (!im || !im.naturalWidth) return false;
    if (!isFinite(sx) || !isFinite(footY) || !isFinite(height) || !(height > 2)) return false;
    if (height > 4000) height = 4000;
    const o = opts || {};
    const a = o.alpha == null ? 1 : o.alpha;
    if (a <= 0.012) return false;
    const ar = im.naturalWidth / im.naturalHeight;
    const w = height * ar;
    ctx.save();
    ctx.globalCompositeOperation = 'source-over';
    // 몸체 뒤 어둠 — 장면을 가려 실루엣이 서게 한다
    if (o.halo !== false) {
      const g = ctx.createRadialGradient(sx, footY - height * 0.55, 0, sx, footY - height * 0.55, w * 0.78);
      g.addColorStop(0, 'rgba(0,0,0,' + (0.78 * a).toFixed(3) + ')');
      g.addColorStop(0.55, 'rgba(0,0,0,' + (0.46 * a).toFixed(3) + ')');
      g.addColorStop(1, 'rgba(0,0,0,0)');
      ctx.fillStyle = g;
      ctx.beginPath();
      ctx.ellipse(sx, footY - height * 0.5, w * 0.8, height * 0.62, 0, 0, Math.PI * 2);
      ctx.fill();
    }
    ctx.globalCompositeOperation = 'lighter';
    ctx.globalAlpha = Math.min(1, a);
    ctx.translate(sx, footY);
    if (o.rot) ctx.rotate(o.rot);
    const sxk = o.stretch || 1;
    ctx.drawImage(im, -w * 0.5 * sxk, -height, w * sxk, height);
    // 잔상(겁을 줄 때)
    if (o.ghost) {
      ctx.globalAlpha = Math.min(1, a * 0.28);
      ctx.drawImage(im, -w * 0.5 * sxk + o.ghost, -height - Math.abs(o.ghost) * 0.35, w * sxk, height);
    }
    ctx.restore();
    return true;
  }

  /* 상태의 creatures 배열을 화면에 그린다 (WebGL 렌더러 위 오버레이) */
  function drawAll(ctx, state, projectMat, W, H, extra) {
    if (!ready()) return;
    const list = (state.creatures || []).slice();
    if (extra && extra.length) for (const g of extra) list.push(g);
    for (const c of list) {
      const key = KIND[c.kind] || (c.scale >= 1.45 ? 'pursuer' : c.scale >= 1.3 ? 'rusher' : 'wraith');
      const sc = c.scale || 1;
      const foot = project(projectMat, c.x, 0.02, c.z, W, H);
      const head = project(projectMat, c.x, 2.42 * sc, c.z, W, H);
      if (!foot || !head) continue;
      const h = foot.y - head.y;
      if (!isFinite(h) || h < 8) continue;
      // 거리·조명·손전등으로 알파 결정
      const dist = foot.w;
      let a = c.alpha == null ? 1 : c.alpha;
      const near = Math.max(0, Math.min(1, 1 - (dist - 1.2) / 16));
      a *= 0.18 + 0.82 * near;
      if (c.forceAlpha != null) a = c.forceAlpha;
      if (key === 'pursuer') a *= 0.72;      // 실루엣이 더 어둡게
      if (state.flashOn < 0.4) a *= 0.55;
      // 시야 밖으로 나가면 이음
      const jit = c.glitchy ? (Math.random() - 0.5) * h * 0.02 : 0;
      draw(ctx, key, foot.x + jit, foot.y, h, {
        alpha: a,
        rot: c.kind === 'anomaly' ? Math.sin((c.time || 0) * 0.7) * 0.02 : 0,
        stretch: 1 + (Math.random() - 0.5) * 0.02,
        ghost: c.glitchy ? (Math.random() - 0.5) * h * 0.06 : 0
      });
      // 붉은 눈 — 어둠 속에서 또렷하게
      if (key !== 'wraith' && a > 0.06) {
        const eyeY = foot.y - h * 0.805;
        const rad = Math.max(0.9, h * 0.0056);
        ctx.save();
        ctx.globalCompositeOperation = 'lighter';
        for (let s2 = -1; s2 <= 1; s2 += 2) {
          const ex = foot.x + s2 * h * 0.018;
          const g = ctx.createRadialGradient(ex, eyeY, 0, ex, eyeY, rad * 2.6);
          g.addColorStop(0, 'rgba(255,86,64,' + (0.95 * a).toFixed(3) + ')');
          g.addColorStop(0.30, 'rgba(228,28,18,' + (0.55 * a).toFixed(3) + ')');
          g.addColorStop(1, 'rgba(140,0,0,0)');
          ctx.fillStyle = g;
          ctx.beginPath();
          ctx.arc(ex, eyeY, rad * 2.6, 0, Math.PI * 2);
          ctx.fill();
        }
        ctx.restore();
      }
    }
  }

  NS.MonsterArt = { load, ready, draw, drawAll, project, mul, img: k => IMG[k], KIND };
})(window.NS);
