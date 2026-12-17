/* 창세록 : 은하의 신 — Canvas 2D 렌더러 (미니앱 WebView용) */
(function (g) {
  'use strict';
  var R = { ok: false, level: '', screenPicks: [] };

  var FOV = 52 * Math.PI / 180;
  var TAU = U.TAU;

  R.init = function (canvas) {
    R.canvas = canvas;
    R.ctx = canvas.getContext('2d', { alpha: false });
    if (!R.ctx) return false;
    R.ok = true;
    R.level = '';
    buildBg();
    return true;
  };

  R.resize = function (w, h, dpr) {
    if (!R.ok) return;
    R.w = w; R.h = h; R.dpr = dpr || 1;
    R.canvas.width = Math.floor(w * R.dpr);
    R.canvas.height = Math.floor(h * R.dpr);
    R.canvas.style.width = w + 'px';
    R.canvas.style.height = h + 'px';
    R.ctx.setTransform(R.dpr, 0, 0, R.dpr, 0, 0);
    PB.geo = null; PB.img = null;
  };

  /* ---------- 카메라 ---------- */
  function cam(view) {
    var d = view.dist, yaw = view.yaw, pitch = U.clamp(view.pitch, -1.4, 1.4);
    var cp = Math.cos(pitch), sp = Math.sin(pitch);
    var ex = cp * Math.sin(yaw) * d, ey = sp * d, ez = cp * Math.cos(yaw) * d;
    // forward = -eye 정규화
    var fx = -ex / d, fy = -ey / d, fz = -ez / d;
    // right = normalize(cross(fwd, up)) with up=(0,1,0)  → 화면 +x 가 월드 +x 와 같아진다
    var rx = -fz, ry = 0, rz = fx;
    var rl = Math.sqrt(rx * rx + rz * rz) || 1;
    rx /= rl; rz /= rl;
    // up2 = cross(right, fwd)
    var ux = ry * fz - rz * fy, uy = rz * fx - rx * fz, uz = rx * fy - ry * fx;
    var f = (R.h / 2) / Math.tan(FOV / 2);
    return { ex: ex, ey: ey, ez: ez, fx: fx, fy: fy, fz: fz, rx: rx, ry: ry, rz: rz, ux: ux, uy: uy, uz: uz, f: f, d: d };
  }
  function proj(c, x, y, z) {
    var dx = x - c.ex, dy = y - c.ey, dz = z - c.ez;
    var vz = dx * c.fx + dy * c.fy + dz * c.fz;
    if (vz < 0.08) return null;
    var vx = dx * c.rx + dy * c.ry + dz * c.rz;
    var vy = dx * c.ux + dy * c.uy + dz * c.uz;
    return { x: R.w / 2 + c.f * vx / vz, y: R.h / 2 - c.f * vy / vz, z: vz, s: c.f / vz };
  }

  /* ---------- 배경 ---------- */
  var bgStars = null, bgNebula = null;
  function buildBg() {
    var rng = U.mulberry32(99);
    bgStars = [];
    for (var i = 0; i < 760; i++) {
      var u = rng() * 2 - 1, th = rng() * TAU, r = 1;
      var s = Math.sqrt(1 - u * u);
      bgStars.push({
        x: Math.cos(th) * s * r, y: u * r, z: Math.sin(th) * s * r,
        b: 0.25 + rng() * 0.75, sz: rng() < 0.12 ? 2.1 : 1.15,
        tint: rng() < 0.2 ? 1 : (rng() < 0.35 ? 2 : 0)
      });
    }
    bgNebula = [];
    for (var k = 0; k < 16; k++) {
      bgNebula.push({ a: rng() * TAU, b: (rng() - 0.5) * 1.6, s: 0.3 + rng() * 0.9, h: rng() < 0.5 ? 270 : (rng() < 0.5 ? 205 : 330), al: 0.05 + rng() * 0.1 });
    }
  }

  function drawBackdrop(view, t) {
    var ctx = R.ctx, w = R.w, h = R.h;
    var grd = ctx.createRadialGradient(w * 0.5, h * 0.42, 10, w * 0.5, h * 0.5, Math.max(w, h) * 0.85);
    grd.addColorStop(0, '#0a0d22');
    grd.addColorStop(0.45, '#060814');
    grd.addColorStop(1, '#02030a');
    ctx.fillStyle = grd;
    ctx.fillRect(0, 0, w, h);
    // 성운 얼룩
    ctx.save();
    ctx.globalCompositeOperation = 'lighter';
    for (var i = 0; i < bgNebula.length; i++) {
      var n = bgNebula[i];
      var ang = n.a + view.yaw * 0.05;
      var px = w / 2 + Math.cos(ang) * w * 0.5 * n.s;
      var py = h / 2 + Math.sin(n.b + ang * 0.2) * h * 0.4 * n.s;
      var rr = Math.min(w, h) * 0.3 * n.s;
      var g2 = ctx.createRadialGradient(px, py, 0, px, py, rr);
      g2.addColorStop(0, 'hsla(' + n.h + ',80%,60%,' + (n.al * 0.9) + ')');
      g2.addColorStop(1, 'hsla(' + n.h + ',80%,60%,0)');
      ctx.fillStyle = g2;
      ctx.fillRect(px - rr, py - rr, rr * 2, rr * 2);
    }
    ctx.restore();
    // 별
    var c = cam(view);
    ctx.save();
    ctx.globalCompositeOperation = 'lighter';
    for (var s = 0; s < bgStars.length; s++) {
      var st = bgStars[s];
      var p = proj(c, st.x * 900, st.y * 900, st.z * 900);
      if (!p) continue;
      var tw = 0.72 + 0.28 * Math.sin(t * 1.7 + s);
      ctx.fillStyle = st.tint === 1 ? 'rgba(180,205,255,' + (st.b * tw) + ')' : (st.tint === 2 ? 'rgba(255,225,180,' + (st.b * tw) + ')' : 'rgba(255,255,255,' + (st.b * tw) + ')');
      var sz = st.sz * (R.dpr > 1.5 ? 1 : 1.2);
      ctx.fillRect(p.x, p.y, sz, sz);
    }
    ctx.restore();
  }

  /* ---------- 은하 스프라이트 ---------- */
  var galSprites = {}, galSpriteN = 0;
  function galaxySprite(gal, S) {
    S = S || 512;
    var key = gal.id + '_' + S;
    if (galSprites[key]) return galSprites[key];
    if (galSpriteN > 14) { galSprites = {}; galSpriteN = 0; }
    galSpriteN++;
    var df = 1.25 * Math.max(0.55, 384 / S);
    var cv = document.createElement('canvas');
    cv.width = cv.height = S;
    var x = cv.getContext('2d');
    var rng = U.mulberry32(gal.seed || 3);
    x.globalCompositeOperation = 'lighter';
    var n = 2100;
    var hue = gal.hue || 220;
    for (var i = 0; i < n; i++) {
      var p = galPoint(gal, rng);
      var rr = Math.sqrt(p[0] * p[0] + p[2] * p[2]);
      var px = S / 2 + p[0] * S * 0.46, py = S / 2 + p[2] * S * 0.46;
      var rn = Math.min(1, rr);
      var sat = 70 - rn * 30, lig = 34 + rn * 34;
      if (rn < 0.15) { sat = 50; lig = 66; }
      var bright = 0.35 + rng() * 0.65;
      x.fillStyle = 'hsla(' + Math.round(hue + (rng() - 0.5) * 26 + rn * 22) + ',' + sat + '%,' + lig + '%,' + bright + ')';
      var sz = (rng() < 0.08 ? 2.6 : (rng() < 0.4 ? 1.6 : 1.05)) * df * (S / 512);
      x.fillRect(px, py, sz, sz);
    }
    // 중심광
    var coreCol = gal.core === 'gold' ? '255,217,160' : (gal.core === 'blue' ? '188,216,255' : (gal.core === 'white' ? '255,255,255' : '255,230,192'));
    var g1 = x.createRadialGradient(S / 2, S / 2, 0, S / 2, S / 2, S * 0.34);
    g1.addColorStop(0, 'rgba(' + coreCol + ',0.95)');
    g1.addColorStop(0.18, 'rgba(' + coreCol + ',0.55)');
    g1.addColorStop(0.45, 'rgba(' + coreCol + ',0.14)');
    g1.addColorStop(1, 'rgba(' + coreCol + ',0)');
    x.fillStyle = g1; x.fillRect(0, 0, S, S);
    if (gal.type === 'ring') {
      x.strokeStyle = 'rgba(190,170,255,0.20)';
      x.lineWidth = S * 0.03;
      x.beginPath(); x.arc(S / 2, S / 2, S * 0.36, 0, TAU); x.stroke();
    }
    if (gal.type === 'quasar') {
      var jg = x.createLinearGradient(S / 2, S * 0.1, S / 2, S * 0.9);
      jg.addColorStop(0, 'rgba(160,216,255,0)');
      jg.addColorStop(0.5, 'rgba(190,235,255,0.55)');
      jg.addColorStop(1, 'rgba(160,216,255,0)');
      x.fillStyle = jg;
      x.fillRect(S / 2 - S * 0.012, S * 0.06, S * 0.024, S * 0.88);
    }
    galSprites[key] = cv;
    return cv;
  }
  function galPoint(gal, rng) {
    var t = gal.type, p;
    if (t === 'elliptical') {
      var g1 = (rng() + rng() + rng() - 1.5) * 0.6, g2 = (rng() + rng() + rng() - 1.5) * 0.6, g3 = (rng() + rng() + rng() - 1.5) * 0.42;
      p = [g1, g3, g2];
    } else if (t === 'ring') {
      var a = rng() * TAU, rr = 0.62 + Math.pow(rng(), 2) * 0.3;
      p = [Math.cos(a) * rr, (rng() - 0.5) * 0.05, Math.sin(a) * rr];
    } else if (t === 'irregular' || t === 'dwarf') {
      var r2 = Math.pow(rng(), 0.6) * (t === 'dwarf' ? 0.5 : 0.92), a2 = rng() * TAU;
      p = [Math.cos(a2) * r2 * 1.1, (rng() - 0.5) * 0.28 * (1 - r2 * 0.5), Math.sin(a2) * r2];
    } else {
      var arms = t === 'grand' ? 4 : (t === 'nebula' ? 3 : 2);
      var arm = Math.floor(rng() * arms);
      var rad = 0.05 + Math.pow(rng(), 0.62) * 0.95;
      var ang = (arm / arms) * TAU + rad * (t === 'quasar' ? 3.0 : 2.5) + (rng() - 0.5) * (0.85 * (1 - rad) + 0.2);
      var sp = (rng() + rng() - 1) * (0.03 + rad * 0.09);
      p = [Math.cos(ang) * rad + sp, (rng() - 0.5) * (0.03 + rad * 0.05) + sp * 0.4, Math.sin(ang) * rad + sp];
      if (t === 'barred' && rad < 0.34) p = [(rng() - 0.5) * 0.64, (rng() - 0.5) * 0.05, (rng() - 0.5) * 0.1];
    }
    return p;
  }

  function drawGalaxy(gal, c, sx, sy, rad, spin, tilt, alpha, S) {
    var img = galaxySprite(gal, S || (rad * 2 < 300 ? 256 : 512));
    var ctx = R.ctx;
    ctx.save();
    ctx.translate(sx, sy);
    ctx.rotate(spin);
    ctx.scale(1, Math.max(0.12, Math.cos(tilt)));
    ctx.globalCompositeOperation = 'lighter';
    ctx.globalAlpha = alpha === undefined ? 0.95 : alpha;
    ctx.drawImage(img, -rad, -rad, rad * 2, rad * 2);
    ctx.restore();
  }

  /* ---------- 뷰 빌드 ---------- */
  R.buildUniverse = function (st) {
    R.level = 'universe';
    R.screenPicks = [];
    R.uniT = 0;
  };
  R.buildGalaxy = function (st, gal) {
    R.level = 'galaxy';
    R.gal = gal;
    R.screenPicks = [];
  };
  R.buildPlanet = function (st, p) {
    R.level = 'planet';
    R.planet = p;
    R.surf = SIM.ensureSurface(p);
    R.cmap = null;
    PB.geo = null; PB.img = null;
    R.screenPicks = [];
    R.cloudPuffs = null;
    R.csspin = 0;
    R.detail = null;
  };

  /* ---------- 표면 색상 맵 ---------- */
  var CW = 1024, CH = 512;
  function buildCmap(p, surf) {
    var t = DATA.TYPE_BY_ID[p.typeId] || DATA.PLANET_TYPES[0];
    var layers = t.layers.map(U.hexC);
    var cm = new Uint8ClampedArray(CW * CH * 4);
    var sea = t.sea;
    var sw = surf.w, sh = surf.h, hc = surf.hgt, vc = surf.v, lc = surf.light;
    for (var y = 0; y < CH; y++) {
      var fy = (y / CH) * sh;
      var y0 = Math.min(sh - 1, Math.floor(fy)), ty = fy - y0;
      var y1 = Math.min(sh - 1, y0 + 1);
      for (var x = 0; x < CW; x++) {
        var fxs = (x / CW) * sw;
        var x0 = Math.floor(fxs), tx = fxs - x0;
        var x1 = (x0 + 1) % sw;
        var i00 = y0 * sw + x0, i10 = y0 * sw + x1, i01 = y1 * sw + x0, i11 = y1 * sw + x1;
        var h00 = hc[i00], h10 = hc[i10], h01 = hc[i01], h11 = hc[i11];
        var h = (h00 * (1 - tx) + h10 * tx) * (1 - ty) + (h01 * (1 - tx) + h11 * tx) * ty;
        var v = (vc[i00] * (1 - tx) + vc[i10] * tx) * (1 - ty) + (vc[i01] * (1 - tx) + vc[i11] * tx) * ty;
        var li = lc[i00];
        if (ty > 0.5) li = lc[i01];
        if (tx > 0.5) li = ty > 0.5 ? lc[i11] : lc[i10];
        var col;
        if (t.gas) {
          var band = Math.sin((y / CH - 0.5) * 34 + Math.sin(x / CW * TAU * 2) * 0.5) * 0.5 + 0.5;
          col = U.mixC(layers[2], layers[5], band * 0.8 + h * 0.25);
          col = U.mixC(col, layers[8], U.sat((band - 0.62) * 2) * 0.5);
        } else {
          var tt = h < sea ? (h / Math.max(0.001, sea)) * 0.30 : 0.30 + Math.pow((h - sea) / Math.max(0.001, 1 - sea), 0.45) * 0.70;
          tt = U.clamp(tt + (v - 0.5) * 0.05, 0, 1);
          col = rampC(layers, tt);
          if (h > sea + 0.004) {
            var veg = U.sat((h - sea) / 0.05) * v;
            col = U.mixC(col, rampC(layers, 0.40 + v * 0.26), veg * 0.62);
          }
        }
        if (!t.gas) {
          var iL2 = y0 * sw + ((x0 - 1 + sw) % sw), iR2 = y0 * sw + ((x0 + 1) % sw);
          var iU2 = Math.max(0, y0 - 1) * sw + x0, iD2 = Math.min(sh - 1, y0 + 1) * sw + x0;
          var dxh = (hc[iR2] - hc[iL2]) * 4.0, dyh = (hc[iD2] - hc[iU2]) * 4.0;
          if (h <= sea + 0.004) { dxh *= 0.22; dyh *= 0.22; }
          var nl = Math.sqrt(dxh * dxh + dyh * dyh + 1);
          var nd = (-dxh * 0.42 - dyh * 0.42 + 0.80) / nl;
          var rf = 0.76 + 0.32 * U.clamp(nd, 0, 1.2);
          col = [col[0] * rf, col[1] * rf, col[2] * rf];
        }
        // 미세 결 (근접 확대에서 뭉개지지 않게)
        var gr = 0.94 + U.hash3(x, y, 17) * 0.12;
        var o = (y * CW + x) * 4;
        cm[o] = col[0] * gr; cm[o + 1] = col[1] * gr; cm[o + 2] = col[2] * gr; cm[o + 3] = li;
      }
    }
    return cm;
  }
  function rampC(layers, t) {
    var s = U.sat(t) * (layers.length - 1);
    var i = Math.floor(s); if (i >= layers.length - 1) i = layers.length - 2;
    return U.mixC(layers[i], layers[i + 1], s - i);
  }

  /* ---------- 행성 표면 버퍼 (화면 해상도 — 근접 확대해도 뭉개지지 않는다) ---------- */
  var SUNL = [0.62, 0.30, 0.72];
  (function () {
    var l = Math.sqrt(SUNL[0] * SUNL[0] + SUNL[1] * SUNL[1] + SUNL[2] * SUNL[2]) || 1;
    SUNL[0] /= l; SUNL[1] /= l; SUNL[2] /= l;
  })();

  var PB = { geo: null, cv: null, ctx: null, img: null, data: null, W: 0, H: 0, t: -9 };

  function pbNewImage(w, h) {
    var W = Math.max(1, Math.ceil(R.w)), H = Math.max(1, Math.ceil(R.h));
    if (PB.W !== W || PB.H !== H || !PB.cv) {
      PB.W = W; PB.H = H;
      PB.cv = document.createElement('canvas');
      PB.cv.width = W; PB.cv.height = H;
      PB.ctx = PB.cv.getContext('2d');
      PB.img = null;
    }
    PB.img = PB.ctx.createImageData(w, h);
    PB.data = PB.img.data;
    PB.ctx.clearRect(0, 0, W, H);
  }

  function buildPlanetBuf(view, f, silR) {
    var W = Math.max(1, Math.ceil(R.w)), H = Math.max(1, Math.ceil(R.h));
    var d = view.dist;
    var pitch = U.clamp(view.pitch, -1.2, 1.2);
    var cx = W / 2, cy = H / 2;
    var x0 = Math.max(0, Math.floor(cx - silR - 3)), x1 = Math.min(W, Math.ceil(cx + silR + 3));
    var y0 = Math.max(0, Math.floor(cy - silR - 3)), y1 = Math.min(H, Math.ceil(cy + silR + 3));
    var w = Math.max(1, x1 - x0), h = Math.max(1, y1 - y0), N = w * h;
    var u = new Float32Array(N), v = new Int16Array(N), sh = new Float32Array(N),
      ni = new Float32Array(N), nz = new Float32Array(N), ins = new Uint8Array(N);
    var cp = Math.cos(pitch), sp = Math.sin(pitch);
    var cc = d * d - 1;
    var L0 = SUNL[0], L1 = SUNL[1], L2 = SUNL[2];
    for (var py = 0; py < h; py++) {
      var ay = -((y0 + py + 0.5) - cy) / f;
      for (var px = 0; px < w; px++) {
        var i = py * w + px;
        var ax = ((x0 + px + 0.5) - cx) / f;
        var len = Math.sqrt(ax * ax + ay * ay + 1);
        var dx = ax / len, dy = ay / len, dz = -1 / len;
        var bb = -d * dz;
        var discr = bb * bb - cc;
        if (discr <= 0) continue;
        var tt = bb - Math.sqrt(discr);
        var hx = dx * tt, hy = dy * tt, hz = dz * tt + d;
        var nh = Math.sqrt(hx * hx + hy * hy + hz * hz) || 1;
        var nx = hx / nh, ny = hy / nh, nzc = hz / nh;
        var oy = ny * cp + nzc * sp, oz = -ny * sp + nzc * cp, ox = nx;
        var lat = Math.asin(U.clamp(oy, -1, 1));
        var lon = Math.atan2(-oz, ox);
        u[i] = ((lon + Math.PI) / U.TAU) * CW;
        v[i] = U.clamp(Math.round((0.5 - lat / Math.PI) * CH), 0, CH - 1);
        var ndl = nx * L0 + ny * L1 + nzc * L2;
        var ss = ndl > 0 ? ndl : 0;
        sh[i] = 0.05 + 1.12 * Math.pow(ss, 0.78);
        ni[i] = Math.pow(1 - ss, 1.6);
        nz[i] = nzc;
        ins[i] = 1;
      }
    }
    pbNewImage(w, h);
    return {
      W: W, H: H, w: w, h: h, x0: x0, y0: y0, u: u, v: v, sh: sh, ni: ni, nz: nz, ins: ins,
      dist: d, pitch: pitch, silR: silR, f: f
    };
  }

  function drawPlanetSphere(st, p, view, t) {
    var surf = R.surf;
    if (!R.cmap || surf.cmapLv !== surf.lv || R.cmapDirty) {
      R.cmap = buildCmap(p, surf);
      surf.cmapLv = surf.lv;
      R.cmapDirty = false;
    }
    var c = cam(view);
    var f = c.f, d = view.dist;
    var silR = f / Math.sqrt(Math.max(0.2, d * d - 1));
    var cx = R.w / 2, cy = R.h / 2;
    var pitch = U.clamp(view.pitch, -1.2, 1.2);
    var tdef = DATA.TYPE_BY_ID[p.typeId] || DATA.PLANET_TYPES[0];
    var ctx = R.ctx;

    // 고리 뒤쪽
    if (p.ring) {
      ctx.save();
      ctx.translate(cx, cy);
      ctx.rotate(-0.22);
      ctx.scale(1, 0.26);
      ctx.strokeStyle = 'rgba(210,220,240,0.30)';
      ctx.lineWidth = silR * 0.30;
      ctx.beginPath(); ctx.arc(0, 0, silR * 1.62, 0, TAU); ctx.stroke();
      ctx.restore();
    }
    // 대기 글로우
    ctx.save();
    ctx.globalCompositeOperation = 'lighter';
    var ag = ctx.createRadialGradient(cx, cy, silR * 0.90, cx, cy, silR * 1.30);
    ag.addColorStop(0, hexA(tdef.atmo || '#7fb4ff', 0.26));
    ag.addColorStop(0.45, hexA(tdef.atmo || '#7fb4ff', 0.10));
    ag.addColorStop(1, hexA(tdef.atmo || '#7fb4ff', 0));
    ctx.fillStyle = ag;
    ctx.beginPath(); ctx.arc(cx, cy, silR * 1.30, 0, TAU); ctx.fill();
    ctx.restore();

    var W = Math.max(1, Math.ceil(R.w)), H = Math.max(1, Math.ceil(R.h));
    var g = PB.geo;
    var sizeChanged = !g || g.W !== W || g.H !== H;
    var stale = sizeChanged || Math.abs(g.pitch - pitch) > 0.0035 || Math.abs(g.dist - d) > Math.max(0.002, d * 0.0012);
    if (stale && (sizeChanged || !g || t - PB.t > 0.10)) {
      g = PB.geo = buildPlanetBuf(view, f, silR);
      PB.t = t;
    }
    g = PB.geo;
    var k = (g.silR > 0) ? silR / g.silR : 1;

    // 픽셀 채우기: 회전만 매 프레임 반영
    var cm = R.cmap, data = PB.data, ins = g.ins, uu = g.u, vv = g.v, ssh = g.sh, nni = g.ni;
    var spinU = ((view.spin || 0) / TAU) * CW;
    var N = g.w * g.h;
    for (var i = 0; i < N; i++) {
      var o = i * 4;
      if (!ins[i]) { data[o + 3] = 0; continue; }
      var u = uu[i] - spinU;
      u = u - CW * Math.floor(u / CW);
      var ui = u | 0;
      if (ui >= CW) ui = CW - 1;
      var ci = (vv[i] * CW + ui) * 4;
      var sh = ssh[i], ni = nni[i];
      var r = cm[ci] * sh + 15 * (1 - sh);
      var gg2 = cm[ci + 1] * sh + 20 * (1 - sh);
      var bb2 = cm[ci + 2] * sh + 32 * (1 - sh);
      var li = cm[ci + 3];
      var jt = (U.hash3(ui, vv[i], 91) - 0.5) * 9;
      r += jt; gg2 += jt; bb2 += jt;
      if (li) {
        var add = (li < 200 ? li : 200) * ni * 0.95;
        r += add; gg2 += add * 0.80; bb2 += add * 0.42;
      }
      data[o] = r; data[o + 1] = gg2; data[o + 2] = bb2; data[o + 3] = 255;
    }
    PB.ctx.putImageData(PB.img, g.x0, g.y0);

    ctx.save();
    ctx.imageSmoothingEnabled = true;
    var dx = cx + (g.x0 - cx) * k, dy = cy + (g.y0 - cy) * k;
    ctx.drawImage(PB.cv, g.x0, g.y0, g.w, g.h, dx, dy, g.w * k, g.h * k);
    ctx.restore();

    R.silR = silR; R.cx = cx; R.cy = cy;

    // 구름
    if (!tdef.gas && p.typeId !== 'barren' && p.typeId !== 'lava') {
      drawClouds(p, view, t, cx, cy, silR);
    }
    // 고리 앞쪽
    if (p.ring) {
      ctx.save();
      ctx.translate(cx, cy);
      ctx.rotate(-0.22);
      ctx.scale(1, 0.26);
      ctx.globalCompositeOperation = 'lighter';
      ctx.strokeStyle = 'rgba(220,232,255,0.42)';
      ctx.lineWidth = silR * 0.30;
      ctx.beginPath(); ctx.arc(0, 0, silR * 1.62, Math.PI * 1.04, Math.PI * 1.96); ctx.stroke();
      ctx.restore();
    }
  }

  function drawClouds(p, view, t, cx, cy, silR) {
    if (!R.cloudPuffs) {
      var rng = U.mulberry32((p.seed | 0) + 77);
      R.cloudPuffs = [];
      var n = 16;
      for (var i = 0; i < n; i++) {
        R.cloudPuffs.push({
          lat: Math.asin(rng() * 1.9 - 0.95) * 0.9,
          lon: rng() * TAU - Math.PI,
          s: 0.04 + rng() * 0.09, a: 0.035 + rng() * 0.055
        });
      }
    }
    var ctx = R.ctx, spin = (view.spin || 0) * 1.05 + t * 0.012;
    var c = cam(view);
    ctx.save();
    ctx.beginPath(); ctx.arc(cx, cy, silR * 0.995, 0, TAU); ctx.clip();
    ctx.globalCompositeOperation = 'source-over';
    var L = SUNL;
    for (var i = 0; i < R.cloudPuffs.length; i++) {
      var q = R.cloudPuffs[i];
      var lon = q.lon + spin;
      var cl = Math.cos(q.lat);
      var px = cl * Math.cos(lon), py = Math.sin(q.lat), pz = -cl * Math.sin(lon);
      var vz = px * 0 + py * 0 + pz * 1; // 정면 여부 (view 공간 근사)
      if (pz < -0.05) continue;
      var proj2 = proj(c, px, py, pz);
      if (!proj2) continue;
      var ndl = Math.max(0, px * L[0] + py * L[1] + pz * L[2]);
      var rr = q.s * silR * 1.15;
      var g3 = ctx.createRadialGradient(proj2.x, proj2.y, 0, proj2.x, proj2.y, rr);
      var al = q.a * (0.18 + ndl * 0.85);
      g3.addColorStop(0, 'rgba(248,252,255,' + al + ')');
      g3.addColorStop(1, 'rgba(255,255,255,0)');
      ctx.fillStyle = g3;
      ctx.beginPath(); ctx.ellipse(proj2.x, proj2.y, rr, rr * 0.72, 0, 0, TAU); ctx.fill();
    }
    ctx.restore();
  }

  function hexA(h, a) {
    var c = U.hexC(h);
    return 'rgba(' + c[0] + ',' + c[1] + ',' + c[2] + ',' + a + ')';
  }

  /* ---------- 라벨 충돌 회피 ---------- */
  var labelRects = [];
  function labelY(x, y, w, h) {
    for (var ty = 0; ty < 4; ty++) {
      var yy = y + ty * (h + 3);
      var bad = false;
      for (var i = 0; i < labelRects.length; i++) {
        var r = labelRects[i];
        if (Math.abs(r.x - x) < (r.w + w) / 2 + 4 && Math.abs(r.y - yy) < (r.h + h) / 2 + 2) { bad = true; break; }
      }
      if (!bad) { labelRects.push({ x: x, y: yy, w: w, h: h }); return yy; }
    }
    return null;
  }

  /* ---------- 유니버스 ---------- */
  function drawUniverse(st, view, t, dt) {
    var ctx = R.ctx, h = R.h;
    var c = cam(view);
    R.screenPicks = [];
    var list = [];
    for (var i = 0; i < st.galaxies.length; i++) {
      var gal = st.galaxies[i];
      var p = proj(c, gal.x, gal.y, gal.z);
      if (!p) continue;
      var rad = c.f * gal.radius / p.z * 1.0;
      list.push({ gal: gal, p: p, rad: rad, depth: p.z });
    }
    list.sort(function (a, b) { return b.depth - a.depth; });
    for (var k = 0; k < list.length; k++) {
      var it = list[k];
      var gal2 = it.gal;
      var spin = gal2.rot + t * gal2.spin * 2.2;
      drawGalaxy(gal2, c, it.p.x, it.p.y, it.rad, spin, gal2.tilt * 0.55, 0.96);
      ctx.save();
      var fsz = Math.max(10, Math.min(13, it.rad * 0.24));
      ctx.font = '600 ' + fsz + 'px Pretendard, sans-serif';
      ctx.textAlign = 'center';
      ctx.fillStyle = 'rgba(200,222,255,0.8)';
      ctx.shadowColor = 'rgba(0,0,0,0.95)'; ctx.shadowBlur = 6;
      var lw = ctx.measureText(gal2.name).width;
      var ly = labelY(it.p.x, it.p.y + it.rad * 0.94 + 13, Math.max(lw, 46), fsz * 2.6);
      if (ly !== null) ctx.fillText(gal2.name, it.p.x, ly);
      if (ly !== null) labelRects.push({ x: it.p.x, y: ly + fsz * 1.15, w: 46, h: fsz * 1.1 });
      ctx.restore();
      R.screenPicks.push({ kind: 'galaxy', id: gal2.id, x: it.p.x, y: it.p.y, r: Math.max(30, it.rad * 0.95) });
      // 문명 수 배지
      var cc = 0;
      for (var si = 0; si < gal2.systems.length; si++) {
        for (var pi = 0; pi < gal2.systems[si].planets.length; pi++) {
          var pl = gal2.systems[si].planets[pi];
          for (var ci = 0; ci < pl.civs.length; ci++) { var cv2 = SIM.civ(st, pl.civs[ci]); if (cv2 && cv2.alive) cc++; }
        }
      }
      if (cc) {
        ctx.save();
        ctx.font = '600 10px Pretendard, sans-serif';
        ctx.textAlign = 'center';
        ctx.fillStyle = 'rgba(255,214,140,0.85)';
        var badgeY = ly !== null ? ly + Math.max(11, fsz * 1.15) : (it.p.y + it.rad * 0.94 + 25);
        ctx.fillText('문명 ' + cc, it.p.x, badgeY);
        ctx.restore();
      }
    }
    // 은하 간 우주선
    for (var s2 = 0; s2 < st.ships.length; s2++) {
      var sh = st.ships[s2];
      var fr = st._p[sh.from], to = st._p[sh.to];
      if (!fr || !to || fr.gal.id === to.gal.id) continue;
      drawShipBetween(c, fr.gal, to.gal, sh, true);
    }
  }

  function drawShipBetween(c, ga, gb, sh, isUni) {
    var t = U.clamp(sh.t / sh.dur, 0, 1);
    var ease = t * t * (3 - 2 * t);
    var x = U.lerp(ga.x, gb.x, ease), y = U.lerp(ga.y, gb.y, ease), z = U.lerp(ga.z, gb.z, ease);
    var p = proj(c, x, y, z);
    if (!p) return;
    var ctx = R.ctx;
    ctx.save();
    ctx.globalCompositeOperation = 'lighter';
    var col = sh.mode === 'war' ? '255,120,70' : (sh.mode === 'colonize' ? '140,242,200' : '160,232,255');
    var g4 = ctx.createRadialGradient(p.x, p.y, 0, p.x, p.y, 9);
    g4.addColorStop(0, 'rgba(' + col + ',0.95)');
    g4.addColorStop(1, 'rgba(' + col + ',0)');
    ctx.fillStyle = g4;
    ctx.beginPath(); ctx.arc(p.x, p.y, 9, 0, TAU); ctx.fill();
    ctx.restore();
  }

  /* ---------- 은하(항성계) ---------- */
  function drawGalaxyView(st, view, t, dt) {
    var ctx = R.ctx;
    var c = cam(view);
    var gal = R.gal;
    R.screenPicks = [];
    // 은하 배경
    var p0 = proj(c, 0, 0, 0);
    if (p0) {
      var spin = t * gal.spin * 0.8;
      drawGalaxy(gal, c, p0.x, p0.y, Math.min(R.w, R.h) * 0.72, spin, gal.tilt * 0.55, 0.5);
    }
    var SC = 2.4 / gal.radius;
    var sysList = [];
    gal.systems.forEach(function (sys) {
      var p = proj(c, sys.x * SC, sys.y * SC, sys.z * SC);
      sysList.push({ sys: sys, p: p });
    });
    sysList.sort(function (a, b) { return (b.p ? b.p.z : 9e9) - (a.p ? a.p.z : 9e9); });
    // 궤도 + 행성
    sysList.forEach(function (it) {
      if (!it.p) return;
      var sys = it.sys;
      ctx.save();
      ctx.globalCompositeOperation = 'lighter';
      for (var i = 0; i < sys.planets.length; i++) {
        var pl = sys.planets[i];
        var a = pl.orbitA + st.time * pl.orbitSpeed * 0.35;
        var rx = pl.orbitR * 0.22 * c.f / it.p.z, ry = rx * Math.abs(Math.sin(pl.incl + 0.5));
        ctx.strokeStyle = 'rgba(110,150,220,0.13)';
        ctx.lineWidth = 1;
        ctx.beginPath();
        ctx.ellipse(it.p.x, it.p.y, Math.max(2, rx), Math.max(1, ry), 0, 0, TAU);
        ctx.stroke();
        var px = it.p.x + Math.cos(a) * rx;
        var py = it.p.y + Math.sin(a) * ry;
        var tdef = DATA.TYPE_BY_ID[pl.typeId] || DATA.PLANET_TYPES[0];
        var rad = U.clamp(pl.radius * c.f / it.p.z * 0.010 + 1.6, 1.6, 5.2);
        var pg = ctx.createRadialGradient(px - rad * 0.35, py - rad * 0.35, 0, px, py, rad);
        pg.addColorStop(0, tdef.layers[6] || tdef.layers[5]);
        pg.addColorStop(0.7, tdef.layers[4]);
        pg.addColorStop(1, tdef.layers[2]);
        ctx.fillStyle = pg;
        ctx.beginPath(); ctx.arc(px, py, rad, 0, TAU); ctx.fill();
        ctx.strokeStyle = 'rgba(4,8,18,0.55)';
        ctx.lineWidth = 0.8;
        ctx.stroke();
        if (pl.civs.length) {
          var civCol = 'rgba(255,210,130,0.9)';
          var cc0 = SIM.civ(st, pl.civs[0]);
          if (cc0) civCol = cc0.color;
          ctx.fillStyle = civCol;
          ctx.beginPath(); ctx.arc(px + rad * 0.8, py - rad * 0.8, Math.max(1.4, rad * 0.3), 0, TAU); ctx.fill();
        }
        R.screenPicks.push({ kind: 'planet', id: pl.id, x: px, y: py, r: Math.max(13, rad * 2.2) });
      }
      // 별
      var srad = Math.max(3.4, 5.5 * (sys.starTemp || 0.7));
      var sg = ctx.createRadialGradient(it.p.x, it.p.y, 0, it.p.x, it.p.y, srad * 2.2);
      sg.addColorStop(0, 'rgba(255,255,255,0.95)');
      sg.addColorStop(0.18, hexA(sys.starColor, 0.85));
      sg.addColorStop(0.45, hexA(sys.starColor, 0.22));
      sg.addColorStop(1, hexA(sys.starColor, 0));
      ctx.fillStyle = sg;
      ctx.beginPath(); ctx.arc(it.p.x, it.p.y, srad * 2.2, 0, TAU); ctx.fill();
      ctx.restore();
      ctx.save();
      ctx.font = '500 9px Pretendard, sans-serif';
      ctx.textAlign = 'center';
      ctx.fillStyle = 'rgba(190,215,255,0.62)';
      ctx.shadowColor = 'rgba(0,0,0,0.9)'; ctx.shadowBlur = 5;
      var sw = ctx.measureText(sys.name).width;
      var sy2 = labelY(it.p.x, it.p.y - srad * 2.1 - 5, sw, 11);
      if (sy2 !== null) ctx.fillText(sys.name, it.p.x, sy2);
      ctx.restore();
      R.screenPicks.push({ kind: 'system', id: sys.id, x: it.p.x, y: it.p.y, r: srad * 1.8 });
    });
    // 행성 간 우주선
    for (var s = 0; s < st.ships.length; s++) {
      var sh = st.ships[s];
      var fr = st._p[sh.from], to = st._p[sh.to];
      if (!fr || !to) continue;
      if (fr.gal.id !== gal.id && to.gal.id !== gal.id) continue;
      var ax = fr.sys.x * SC, ay = fr.sys.y * SC, az = fr.sys.z * SC;
      var bx = to.sys.x * SC, by = to.sys.y * SC, bz = to.sys.z * SC;
      var tt = U.clamp(sh.t / sh.dur, 0, 1);
      var ease = tt * tt * (3 - 2 * tt);
      var arc = Math.sin(tt * Math.PI) * 0.8;
      var px2 = U.lerp(ax, bx, ease), py2 = U.lerp(ay, by, ease) + arc, pz2 = U.lerp(az, bz, ease);
      var pp = proj(c, px2, py2, pz2);
      if (!pp) continue;
      var col2 = sh.mode === 'war' ? '255,120,70' : (sh.mode === 'colonize' ? '140,242,200' : '160,232,255');
      ctx.save();
      ctx.globalCompositeOperation = 'lighter';
      var lg = ctx.createLinearGradient(U.lerp(ax, bx, Math.max(0, ease - 0.05)), U.lerp(ay, by, Math.max(0, ease - 0.05)), 0, 0, 0);
      var gp = ctx.createRadialGradient(pp.x, pp.y, 0, pp.x, pp.y, 9);
      gp.addColorStop(0, 'rgba(' + col2 + ',1)');
      gp.addColorStop(1, 'rgba(' + col2 + ',0)');
      ctx.fillStyle = gp;
      ctx.beginPath(); ctx.arc(pp.x, pp.y, 8, 0, TAU); ctx.fill();
      if (sh.mode === 'war' && Math.random() < 0.5) {
        for (var lz = 0; lz < 2; lz++) {
          var tgt = proj(c, bx, by, bz);
          if (!tgt) continue;
          ctx.strokeStyle = 'rgba(255,120,80,' + (0.35 + Math.random() * 0.5) + ')';
          ctx.lineWidth = 1.2;
          ctx.beginPath();
          ctx.moveTo(pp.x, pp.y);
          ctx.lineTo(tgt.x + (Math.random() - 0.5) * 8, tgt.y + (Math.random() - 0.5) * 8);
          ctx.stroke();
        }
      }
      ctx.restore();
    }
  }

  /* ---------- 행성 뷰 ---------- */
  function drawPlanetView(st, view, t, dt) {
    var p = R.planet;
    drawPlanetSphere(st, p, view, t);
    drawSurfaceDetail(st, p, view, t);
    drawConvoys(st, p, view, t);
    drawCities2D(st, p, view, t);
    drawPlanetShips(st, p, view, t);
    drawEffects2D(st, p, view, t);
    drawSpaceStation(st, p, view, t);
  }

  function llToView(view, lat, lon, pitch) {
    var cl = Math.cos(lat);
    var x = cl * Math.cos(lon), y = Math.sin(lat), z = -cl * Math.sin(lon);
    // Rx(pitch) 적용 (객체 -> 뷰)
    var cp = Math.cos(pitch), sp = Math.sin(pitch);
    var y2 = y * cp - z * sp, z2 = y * sp + z * cp;
    return [x, y2, z2];
  }

  /* ---------- 표면 디테일: 숲·산맥 ---------- */
  function buildDetail(p, surf) {
    var t = DATA.TYPE_BY_ID[p.typeId] || DATA.PLANET_TYPES[0];
    var arr = [];
    if (t.gas) return arr;
    var w = surf.w, h = surf.h;
    var maxF = 2400, maxM = 1500, nf = 0, nm = 0;
    for (var y = 2; y < h - 2; y += 2) {
      var lat = (0.5 - (y + 0.5) / h) * Math.PI;
      var cl = Math.cos(lat), sl = Math.sin(lat);
      for (var x = 0; x < w; x += 2) {
        var i = y * w + x;
        var hh = surf.hgt[i];
        if (hh <= p.sea + 0.012) continue;
        var vg = surf.v[i];
        var kind = -1;
        if (hh > p.sea + 0.40 + (1 - vg) * 0.14) { if (nm >= maxM) continue; nm++; kind = 1; }
        else if (vg > 0.56) { if (nf >= maxF) continue; nf++; kind = 0; }
        else continue;
        var lon = ((x + 0.5) / w) * U.TAU - Math.PI;
        arr.push({ cl: cl, sl: sl, lon: lon, k: kind, s: 0.6 + U.hash3(x, y, 3) * 0.9 });
      }
    }
    return arr;
  }

  function drawSurfaceDetail(st, p, view, t) {
    if (R.silR < 52) return;
    if (!R.detail) R.detail = buildDetail(p, R.surf);
    var list = R.detail;
    if (!list.length) return;
    var ctx = R.ctx, c = cam(view);
    var pitch = U.clamp(view.pitch, -1.2, 1.2);
    var cp = Math.cos(pitch), sp = Math.sin(pitch);
    var spin = view.spin || 0;
    var sc = Math.sin(spin), cc2 = Math.cos(spin);
    ctx.save();
    for (var pass = 0; pass < 2; pass++) {
      ctx.fillStyle = pass === 0 ? 'rgba(28,86,44,0.55)' : 'rgba(224,228,236,0.62)';
      for (var i = 0; i < list.length; i++) {
        var q = list[i];
        if (q.k !== pass) continue;
        var cs = Math.cos(q.lon), sn = Math.sin(q.lon);
        var x = q.cl * (cs * cc2 - sn * sc), z = -q.cl * (sn * cc2 + cs * sc);
        var y2 = q.sl * cp - z * sp, z2 = q.sl * sp + z * cp;
        if (z2 < 0.02) continue;
        var pp = proj(c, x, y2, z2);
        if (!pp) continue;
        var sz = Math.max(0.9, pp.s * (pass === 1 ? 0.006 : 0.0042) * q.s);
        ctx.fillRect(pp.x - sz * 0.5, pp.y - sz * 0.5, sz, sz);
      }
    }
    ctx.restore();
  }

  /* ---------- 표면을 오가는 개척단·함대 ---------- */
  function drawConvoys(st, p, view, t) {
    if (R.silR < 40) return;
    var list = SIM.convoys(st, p, t * 0.55);
    if (!list.length) return;
    var ctx = R.ctx, c = cam(view);
    var pitch = U.clamp(view.pitch, -1.2, 1.2);
    ctx.save();
    ctx.globalCompositeOperation = 'lighter';
    for (var i = 0; i < list.length; i++) {
      var q = list[i];
      var v = llToView(view, q.lat, q.lon + (view.spin || 0), pitch);
      if (v[2] < 0.03) continue;
      var pp = proj(c, v[0], v[1], v[2]);
      if (!pp) continue;
      var sz = Math.max(1.1, pp.s * 0.0045);
      ctx.fillStyle = q.war ? 'rgba(255,150,110,0.92)' : 'rgba(220,246,255,0.92)';
      ctx.beginPath(); ctx.arc(pp.x, pp.y, sz, 0, TAU); ctx.fill();
    }
    ctx.restore();
  }

  function drawCities2D(st, p, view, t) {
    var ctx = R.ctx, c = cam(view);
    var pitch = U.clamp(view.pitch, -1.2, 1.2);
    var spin = view.spin || 0;
    var cx = R.cx || R.w / 2, cy = R.cy || R.h / 2;
    ctx.save();
    ctx.globalCompositeOperation = 'lighter';
    for (var i = 0; i < p.civs.length; i++) {
      var civ = SIM.civ(st, p.civs[i]);
      if (!civ || !civ.alive) continue;
      var col = U.hexC(civ.color || '#8fd8ff');
      var colS = (col[0] | 0) + ',' + (col[1] | 0) + ',' + (col[2] | 0);
      for (var k = 0; k < civ.cities.length; k++) {
        var ct = civ.cities[k];
        var v = llToView(view, ct.lat, ct.lon + spin, pitch);
        if (v[2] < -0.06) continue;
        var pp = proj(c, v[0], v[1], v[2]);
        if (!pp) continue;
        var facing = Math.max(0, v[2]);
        var rp = Math.max(1.2, pp.s * (0.0072 + ct.size * 0.0112));
        if (rp < 2.6) {
          var halo = ctx.createRadialGradient(pp.x, pp.y, 0, pp.x, pp.y, rp * 2.4);
          halo.addColorStop(0, 'rgba(' + colS + ',' + (0.42 + facing * 0.5) + ')');
          halo.addColorStop(0.45, 'rgba(' + colS + ',' + (0.16 * facing) + ')');
          halo.addColorStop(1, 'rgba(' + colS + ',0)');
          ctx.fillStyle = halo;
          ctx.beginPath(); ctx.arc(pp.x, pp.y, rp * 2.4, 0, TAU); ctx.fill();
          ctx.fillStyle = 'rgba(255,246,222,' + (0.45 + facing * 0.5) + ')';
          ctx.beginPath(); ctx.arc(pp.x, pp.y, Math.max(0.8, rp * 0.55), 0, TAU); ctx.fill();
        } else {
          drawCityCluster(ctx, pp.x, pp.y, rp, colS, ct, facing, cx, cy);
        }
      }
    }
    ctx.restore();
  }

  function drawCityCluster(ctx, x, y, r, colS, ct, facing, cx, cy) {
    var ux = x - cx, uy = y - cy;
    var ul = Math.sqrt(ux * ux + uy * uy) || 1;
    ux /= ul; uy /= ul;
    var rng = U.mulberry32(((ct.lat * 99991 + ct.lon * 7717) | 0) ^ 0x5f3a);
    // 도시 빛무리
    var g = ctx.createRadialGradient(x, y, 0, x, y, r * 3.0);
    g.addColorStop(0, 'rgba(255,236,190,' + (0.30 * facing + 0.10) + ')');
    g.addColorStop(0.32, 'rgba(' + colS + ',' + (0.22 * facing + 0.06) + ')');
    g.addColorStop(1, 'rgba(' + colS + ',0)');
    ctx.fillStyle = g;
    ctx.beginPath(); ctx.arc(x, y, r * 3.0, 0, TAU); ctx.fill();
    // 도로: 짧은 선 몇 개
    ctx.strokeStyle = 'rgba(255,238,206,' + (0.13 * facing + 0.04) + ')';
    ctx.lineWidth = Math.max(0.5, r * 0.09);
    for (var i = 0; i < 4; i++) {
      var a = i * 0.78 + (ct.lat + ct.lon) * 0.35;
      var l1 = r * (0.8 + rng() * 0.7), l2 = r * (0.8 + rng() * 0.7);
      ctx.beginPath();
      ctx.moveTo(x + Math.cos(a) * l1, y + Math.sin(a) * l1);
      ctx.lineTo(x - Math.cos(a) * l2, y - Math.sin(a) * l2);
      ctx.stroke();
    }
    // 건물 군집
    var nb = 10 + Math.round(ct.size * 14);
    ctx.fillStyle = 'rgba(255,248,228,' + (0.55 * facing + 0.15) + ')';
    for (var b = 0; b < nb; b++) {
      var a2 = rng() * TAU, d = Math.sqrt(rng()) * r * 1.9;
      var bx = x + Math.cos(a2) * d, by = y + Math.sin(a2) * d * 0.88;
      var bh = Math.max(1.1, r * (0.25 + rng() * 0.55));
      var bw = Math.max(0.9, r * 0.14);
      ctx.fillRect(bx - ux * bh, by - uy * bh, bw, bw);
      ctx.fillRect(bx - ux * bh * 0.9, by - uy * bh * 0.9, bh, bw);
    }
    // 중심 탑
    var tw = Math.max(1.2, r * 0.16);
    ctx.fillStyle = 'rgba(255,240,190,' + (0.9 * facing) + ')';
    ctx.fillRect(x - ux * r * 1.3 - tw * 0.5, y - uy * r * 1.3 - tw * 0.5, tw, tw);
    ctx.beginPath(); ctx.arc(x, y, Math.max(1.1, r * 0.26), 0, TAU); ctx.fill();
  }

  function drawPlanetShips(st, p, view, t) {
    var ctx = R.ctx, c = cam(view);
    var hasSpace = false;
    for (var i = 0; i < p.civs.length; i++) {
      var civ = SIM.civ(st, p.civs[i]);
      if (civ && civ.alive && civ.stage >= 5) hasSpace = true;
    }
    if (!hasSpace) return;
    ctx.save();
    ctx.globalCompositeOperation = 'lighter';
    for (var s = 0; s < 7; s++) {
      var a = t * (0.35 + s * 0.05) + s * 0.9;
      var rx = R.silR * (1.24 + (s % 3) * 0.09);
      var x = R.cx + Math.cos(a) * rx;
      var y = R.cy + Math.sin(a) * rx * 0.30;
      if (Math.sin(a) < -0.2) continue;
      ctx.fillStyle = 'rgba(170,235,255,0.9)';
      ctx.beginPath(); ctx.arc(x, y, 1.7, 0, TAU); ctx.fill();
    }
    ctx.restore();
  }

  function drawSpaceStation(st, p, view, t) {
    var ctx = R.ctx;
    var hasSpace = false;
    for (var i = 0; i < p.civs.length; i++) {
      var civ = SIM.civ(st, p.civs[i]);
      if (civ && civ.alive && civ.stage >= 5) hasSpace = true;
    }
    if (!hasSpace) return;
    ctx.save();
    ctx.globalCompositeOperation = 'lighter';
    var g6 = ctx.createRadialGradient(R.cx + R.silR * 1.28, R.cy - R.silR * 0.5, 0, R.cx + R.silR * 1.28, R.cy - R.silR * 0.5, 14);
    g6.addColorStop(0, 'rgba(200,240,255,0.85)');
    g6.addColorStop(1, 'rgba(120,200,255,0)');
    ctx.fillStyle = g6;
    ctx.beginPath(); ctx.arc(R.cx + R.silR * 1.28, R.cy - R.silR * 0.5, 14, 0, TAU); ctx.fill();
    ctx.restore();
  }

  function drawEffects2D(st, p, view, t) {
    var list = SIM.effectsOn(st, p.id);
    if (!list.length) return;
    var ctx = R.ctx, c = cam(view);
    var pitch = U.clamp(view.pitch, -1.2, 1.2);
    for (var i = 0; i < list.length; i++) {
      var ef = list[i];
      var tt = U.clamp(ef.age / ef.dur, 0, 1);
      var lat = ef.lat || 0, lon = ef.lon || 0;
      var v = llToView(view, lat, lon + (view.spin || 0), pitch);
      if (v[2] < -0.05) continue;
      var pp = proj(c, v[0], v[1], v[2]);
      if (!pp) continue;
      var facing = Math.max(0.15, v[2]);
      ctx.save();
      if (ef.type === 'meteor') {
        var fall = Math.min(1, ef.age / 0.55);
        var hv = llToView(view, lat + (1 - fall) * 0.6, lon + (view.spin || 0), pitch);
        var hp = proj(c, hv[0], hv[1], hv[2]);
        ctx.globalCompositeOperation = 'lighter';
        if (hp && fall < 1) {
          var mg = ctx.createRadialGradient(hp.x, hp.y, 0, hp.x, hp.y, 13);
          mg.addColorStop(0, 'rgba(255,240,200,1)');
          mg.addColorStop(0.4, 'rgba(255,170,80,0.7)');
          mg.addColorStop(1, 'rgba(255,120,40,0)');
          ctx.fillStyle = mg;
          ctx.beginPath(); ctx.arc(hp.x, hp.y, 13, 0, TAU); ctx.fill();
        }
        if (ef.age > 0.5) {
          var rr = pp.s * (0.05 + (ef.age - 0.5) * 0.9);
          ctx.strokeStyle = 'rgba(255,200,130,' + Math.max(0, 0.9 - (ef.age - 0.5) * 1.1) + ')';
          ctx.lineWidth = 3;
          ctx.beginPath(); ctx.ellipse(pp.x, pp.y, rr, rr * 0.42, 0, 0, TAU); ctx.stroke();
          var fg = ctx.createRadialGradient(pp.x, pp.y, 0, pp.x, pp.y, Math.max(8, pp.s * 0.2));
          fg.addColorStop(0, 'rgba(255,240,210,' + Math.max(0, 0.95 - ef.age * 1.4) + ')');
          fg.addColorStop(1, 'rgba(255,140,60,0)');
          ctx.fillStyle = fg;
          ctx.beginPath(); ctx.arc(pp.x, pp.y, Math.max(8, pp.s * 0.2), 0, TAU); ctx.fill();
        }
      } else if (ef.type === 'lightning') {
        ctx.globalCompositeOperation = 'lighter';
        ctx.strokeStyle = 'rgba(200,240,255,' + Math.max(0, 0.95 - tt * 1.2) + ')';
        ctx.lineWidth = 2.2;
        ctx.beginPath();
        var lx = pp.x, ly = pp.y;
        ctx.moveTo(lx, ly);
        var rng = U.mulberry32((ef.id | 0) + 7);
        for (var s = 1; s < 7; s++) {
          lx += (rng() - 0.5) * pp.s * 0.10;
          ly -= pp.s * 0.055;
          ctx.lineTo(lx, ly);
        }
        ctx.stroke();
        var fg2 = ctx.createRadialGradient(pp.x, pp.y, 0, pp.x, pp.y, pp.s * 0.16);
        fg2.addColorStop(0, 'rgba(230,248,255,' + Math.max(0, 0.9 - tt) + ')');
        fg2.addColorStop(1, 'rgba(150,210,255,0)');
        ctx.fillStyle = fg2;
        ctx.beginPath(); ctx.arc(pp.x, pp.y, pp.s * 0.16, 0, TAU); ctx.fill();
      } else if (ef.type === 'blackhole') {
        ctx.globalCompositeOperation = 'source-over';
        var br = pp.s * (0.02 + tt * 0.14);
        ctx.fillStyle = 'rgba(0,0,8,0.95)';
        ctx.beginPath(); ctx.arc(pp.x, pp.y, br, 0, TAU); ctx.fill();
        ctx.globalCompositeOperation = 'lighter';
        for (var k2 = 0; k2 < 3; k2++) {
          ctx.strokeStyle = 'rgba(170,110,255,' + (0.55 - k2 * 0.14) + ')';
          ctx.lineWidth = 2;
          ctx.beginPath();
          ctx.ellipse(pp.x, pp.y, br * (1.7 + k2 * 0.5), br * (0.5 + k2 * 0.16), ef.age * (0.6 + k2 * 0.4), 0, TAU);
          ctx.stroke();
        }
      } else if (ef.type === 'volcano') {
        ctx.globalCompositeOperation = 'lighter';
        var vg = ctx.createRadialGradient(pp.x, pp.y, 0, pp.x, pp.y, pp.s * 0.22);
        vg.addColorStop(0, 'rgba(255,230,170,' + (0.85 - tt * 0.5) + ')');
        vg.addColorStop(0.35, 'rgba(255,120,40,' + (0.65 - tt * 0.4) + ')');
        vg.addColorStop(1, 'rgba(200,40,10,0)');
        ctx.fillStyle = vg;
        ctx.beginPath(); ctx.arc(pp.x, pp.y, pp.s * 0.22, 0, TAU); ctx.fill();
        ctx.strokeStyle = 'rgba(255,160,80,' + (0.5 - tt * 0.3) + ')';
        ctx.lineWidth = 1.5;
        for (var j = 0; j < 3; j++) {
          ctx.beginPath();
          ctx.moveTo(pp.x, pp.y);
          ctx.lineTo(pp.x + (j - 1) * pp.s * 0.14, pp.y + pp.s * 0.18);
          ctx.stroke();
        }
      } else if (ef.type === 'beast') {
        var a2 = ef.age * 0.5;
        var bv = llToView(view, lat + Math.sin(a2) * 0.12, lon + Math.cos(a2 * 0.7) * 0.2 + (view.spin || 0), pitch);
        var bp = bv[2] < -0.05 ? null : proj(c, bv[0], bv[1], bv[2]);
        if (bp) {
          ctx.globalCompositeOperation = 'source-over';
          ctx.fillStyle = 'rgba(16,8,22,0.92)';
          ctx.beginPath(); ctx.ellipse(bp.x, bp.y, pp.s * 0.045, pp.s * 0.026, 0, 0, TAU); ctx.fill();
          ctx.globalCompositeOperation = 'lighter';
          ctx.fillStyle = 'rgba(255,60,90,0.95)';
          ctx.beginPath(); ctx.arc(bp.x + pp.s * 0.014, bp.y, 1.6, 0, TAU); ctx.fill();
        }
      } else {
        // ring / birth / bless / quake / plague / trade / battle
        ctx.globalCompositeOperation = 'lighter';
        var col = ef.type === 'plague' ? '154,58,255' : (ef.type === 'quake' ? '255,176,102' : (ef.type === 'battle' ? '255,106,58' : (ef.type === 'trade' ? '142,242,200' : (ef.color ? U.hexC(ef.color).join(',') : '255,207,106'))));
        var rr2 = pp.s * (0.03 + tt * 0.22);
        ctx.strokeStyle = 'rgba(' + col + ',' + Math.max(0, 0.85 * (1 - tt)) + ')';
        ctx.lineWidth = 2.4;
        ctx.beginPath(); ctx.ellipse(pp.x, pp.y, rr2 * (0.9 + 0.1 * Math.sin(t * 9)), rr2 * 0.42, 0, 0, TAU); ctx.stroke();
        if (ef.type === 'birth' || ef.type === 'bless' || ef.type === 'trade') {
          var bg2 = ctx.createLinearGradient(pp.x, pp.y - pp.s * 0.2, pp.x, pp.y);
          bg2.addColorStop(0, 'rgba(' + col + ',0)');
          bg2.addColorStop(1, 'rgba(' + col + ',' + (0.5 * (1 - tt)) + ')');
          ctx.fillStyle = bg2;
          ctx.fillRect(pp.x - pp.s * 0.012, pp.y - pp.s * 0.2, pp.s * 0.024, pp.s * 0.2);
        }
        if (ef.type === 'battle') {
          for (var b = 0; b < 3; b++) {
            var ang = Math.random() * TAU;
            ctx.strokeStyle = 'rgba(255,140,90,' + (Math.random() * 0.8) + ')';
            ctx.lineWidth = 1.4;
            ctx.beginPath();
            ctx.moveTo(pp.x + Math.cos(ang) * pp.s * 0.02, pp.y + Math.sin(ang) * pp.s * 0.01);
            ctx.lineTo(pp.x + Math.cos(ang) * pp.s * 0.10, pp.y + Math.sin(ang) * pp.s * 0.05);
            ctx.stroke();
          }
        }
        if (ef.type === 'plague') {
          for (var q = 0; q < 5; q++) {
            var qa = q * 1.3 + ef.age;
            ctx.fillStyle = 'rgba(' + col + ',' + (0.35 * (1 - tt)) + ')';
            ctx.beginPath();
            ctx.arc(pp.x + Math.cos(qa) * pp.s * 0.05, pp.y + Math.sin(qa) * pp.s * 0.03, pp.s * 0.012, 0, TAU);
            ctx.fill();
          }
        }
        if (ef.type === 'quake') {
          ctx.strokeStyle = 'rgba(255,190,120,' + (0.5 * (1 - tt)) + ')';
          ctx.lineWidth = 1.2;
          for (var w = 0; w < 3; w++) {
            ctx.beginPath();
            ctx.moveTo(pp.x - pp.s * 0.1 + w * pp.s * 0.02, pp.y - pp.s * 0.04);
            ctx.lineTo(pp.x - pp.s * 0.04 + w * pp.s * 0.02, pp.y + pp.s * 0.02);
            ctx.lineTo(pp.x - pp.s * 0.07 + w * pp.s * 0.02, pp.y + pp.s * 0.05);
            ctx.stroke();
          }
        }
      }
      ctx.restore();
    }
  }

  /* ---------- 렌더 ---------- */
  R.render = function (st, view, time, dt) {
    if (!R.ok) return;
    labelRects.length = 0;
    drawBackdrop(view, time);
    if (R.level === 'universe') drawUniverse(st, view, time, dt);
    else if (R.level === 'galaxy') drawGalaxyView(st, view, time, dt);
    else if (R.level === 'planet') drawPlanetView(st, view, time, dt);
  };

  /* ---------- 피킹 ---------- */
  R.pick = function (x, y) {
    var best = null, bd = 1e9;
    for (var i = 0; i < R.screenPicks.length; i++) {
      var pk = R.screenPicks[i];
      var d = Math.hypot(pk.x - x, pk.y - y);
      if (d < pk.r && d < bd) { bd = d; best = pk; }
    }
    return best;
  };

  R.pickPlanet = function (x, y) {
    if (!R.silR) return null;
    var cx = R.cx, cy = R.cy, silR = R.silR;
    var nx = (x - cx) / silR, ny = -(y - cy) / silR;
    var view = R._view;
    if (!view) return null;
    var d = view.dist;
    // 이미지 평면 좌표 (실루엣 반지름 대비)
    var tanA = 1 / Math.sqrt(Math.max(0.2, d * d - 1));
    var ax = nx * tanA, ay = ny * tanA;
    var len = Math.sqrt(ax * ax + ay * ay + 1);
    var dx = ax / len, dy = ay / len, dz = -1 / len;
    var b = dz * (-d);
    var discr = b * b - (d * d - 1);
    if (discr <= 0) return null;
    var tt = b - Math.sqrt(discr);
    var hx = dx * tt, hy = dy * tt, hz = dz * tt + d;
    var nh = Math.sqrt(hx * hx + hy * hy + hz * hz) || 1;
    var vx = hx / nh, vy = hy / nh, vz = hz / nh;
    var pitch = U.clamp(view.pitch, -1.2, 1.2);
    var cp = Math.cos(pitch), sp = Math.sin(pitch);
    // Rx(-pitch) → object space (spin 제외)
    var oy = vy * cp + vz * sp, oz = -vy * sp + vz * cp, ox = vx;
    var lat = Math.asin(U.clamp(oy, -1, 1));
    var lon = Math.atan2(-oz, ox) - (view.spin || 0);
    while (lon < -Math.PI) lon += TAU;
    while (lon > Math.PI) lon -= TAU;
    return { lat: lat, lon: lon };
  };

  R.setView = function (v) { R._view = v; };
  R._pb = PB;

  R.invalidateSurface = function () { R.cmap = null; };

  R.dispose = function () { R.ok = false; galSprites = {}; PB.geo = null; PB.img = null; R.cmap = null; };

  g.RC2D = R;
})(window);
