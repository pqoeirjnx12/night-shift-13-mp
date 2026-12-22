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
    return { x: R.w / 2 + c.f * vx / vz, y: R.h / 2 + (R.cyOff || 0) - c.f * vy / vz, z: vz, s: c.f / vz };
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
  R.buildSystem = function (st, sys, gal) {
    R.level = 'system';
    R.sys = sys; R.sysGal = gal;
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
  function buildCmap(p, surf, st) {
    var t = DATA.TYPE_BY_ID[p.typeId] || DATA.PLANET_TYPES[0];
    var layers = (p.earth ? DATA.EARTH_PALETTE : t.layers).map(U.hexC);
    var cm = new Uint8ClampedArray(CW * CH * 4);
    var sea = p.sea;
    var sw = surf.w, sh = surf.h, hc = surf.hgt, vc = surf.v, lc = surf.light;
    var TW = SIM.TW, TH = SIM.TH;
    var terrOn = !!(p.terr && p.terr._land && p.terr.claimed > 0);
    var terrCols = {};
    for (var y = 0; y < CH; y++) {
      var fy = (y / CH) * sh;
      var y0 = Math.min(sh - 1, Math.floor(fy)), ty = fy - y0;
      var y1 = Math.min(sh - 1, y0 + 1);
      var latRow = (0.5 - (y + 0.5) / CH) * Math.PI;
      var tyTerr = Math.min(TH - 1, Math.floor(y / CH * TH));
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
          var by = (y / CH - 0.5) * 34 + Math.sin(x / CW * TAU * 2) * 0.55 + (h - 0.5) * 7;
          var band = Math.sin(by) * 0.5 + 0.5;
          var band2 = Math.sin(by * 2.6 + 1.3) * 0.5 + 0.5;
          col = U.mixC(layers[1], layers[4], band);
          col = U.mixC(col, layers[2], U.sat((band2 - 0.5) * 2.6) * 0.55);
          col = U.mixC(col, layers[6], U.sat((band - 0.62) * 3.0) * 0.38);
          if (p.spot) {
            var sdx = Math.abs(x / CW - 0.64); sdx = Math.min(sdx, 1 - sdx);
            var sdy = (y / CH) - 0.40;
            var sr = Math.sqrt((sdx / 0.032) * (sdx / 0.032) + (sdy / 0.018) * (sdy / 0.018));
            if (sr < 1.3) {
              col = U.mixC(col, [238, 212, 180], U.sat((1.35 - sr) / 0.4) * 0.24);
              col = U.mixC(col, [198, 76, 44], U.sat((1.05 - sr) / 0.6) * 0.85);
            }
          }
        } else {
          var tt = h < sea ? (h / Math.max(0.001, sea)) * 0.30 : 0.30 + Math.pow((h - sea) / Math.max(0.001, 1 - sea), 0.45) * 0.70;
          tt = U.clamp(tt + (v - 0.5) * 0.05, 0, 1);
          col = rampC(layers, tt);
          if (h > sea + 0.004) {
            var veg = U.sat((h - sea) / 0.05) * v;
            col = U.mixC(col, rampC(layers, 0.40 + v * 0.26), veg * 0.62);
          }
          if (p.earth) {
            if (h < sea) {
              var dpt = U.sat((sea - h) / Math.max(0.001, sea));
              col = U.mixC(layers[2], layers[0], Math.pow(dpt, 0.55));
            } else {
              var mm = U.sat((h - sea) / Math.max(0.001, 1 - sea));
              var dry = 1 - U.sat((v - 0.12) / 0.5);
              col = U.mixC(layers[4], layers[5], U.sat((v - 0.18) / 0.67));
              col = U.mixC(col, layers[3], dry * 0.72);
              col = U.mixC(col, layers[7], U.sat((mm - 0.42) / 0.30) * 0.9);
              col = U.mixC(col, layers[8], U.sat((mm - 0.66) / 0.16));
              col = U.mixC(col, layers[9], U.sat((mm - 0.84) / 0.12));
            }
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
        // 지구 극지방 빙ꘄ
        if (p.earth) {
          var iceN = U.hash3(Math.floor(x / 10), Math.floor(y / 10), 23);
          var ice = U.sat((Math.abs(latRow) - 1.10) / 0.16 + (iceN - 0.5) * 0.5);
          if (ice > 0) col = U.mixC(col, [224, 238, 252], ice * 0.94);
        }
        // 영토 색 반점
        if (terrOn) {
          var txx = Math.floor(x / CW * TW);
          var oo = p.terr.owner[tyTerr * TW + txx];
          if (oo) {
            var cc = terrCols[oo];
            if (cc === undefined) {
              var cv = st ? SIM.civ(st, oo) : null;
              cc = cv && cv.alive ? U.hexC(cv.color || '#8fd8ff') : null;
              terrCols[oo] = cc;
            }
            if (cc) {
              var hatch = 0.975 + U.hash3(x >> 2, y >> 2, 37) * 0.05;
              col = U.mixC(col, [cc[0] * hatch, cc[1] * hatch, cc[2] * hatch], 0.55);
              // 국경 띠
              var T2 = p.terr, xx = Math.floor(x / CW * TW), yy2 = tyTerr;
              var l = T2.owner[yy2 * TW + ((xx + TW - 1) % TW)], r2 = T2.owner[yy2 * TW + ((xx + 1) % TW)];
              var u2 = yy2 > 0 ? T2.owner[(yy2 - 1) * TW + xx] : -1, d2 = yy2 < TH - 1 ? T2.owner[(yy2 + 1) * TW + xx] : -1;
              if (l !== oo || r2 !== oo || u2 !== oo || d2 !== oo) {
                col = [Math.min(255, cc[0] * 0.22 + 38), Math.min(255, cc[1] * 0.22 + 38), Math.min(255, cc[2] * 0.22 + 44)];
              }
            }
          }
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
    var cx = W / 2, cy = H / 2 + (R.cyOff || 0);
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
      dist: d, pitch: pitch, silR: silR, f: f, cy0: (R.cyOff || 0)
    };
  }

  function drawPlanetSphere(st, p, view, t) {
    var surf = R.surf;
    if (!R.cmap || surf.cmapLv !== surf.lv || R.cmapDirty || (p.terr && R.cmapTerr !== p.terr.version)) {
      R.cmap = buildCmap(p, surf, st);
      surf.cmapLv = surf.lv;
      R.cmapDirty = false;
      R.cmapTerr = p.terr ? p.terr.version : 0;
    }
    var c = cam(view);
    var f = c.f, d = view.dist;
    var silR = f / Math.sqrt(Math.max(0.2, d * d - 1));
    var cx = R.w / 2, cy = R.h / 2 + (R.cyOff || 0);
    var pitch = U.clamp(view.pitch, -1.2, 1.2);
    var tdef = DATA.TYPE_BY_ID[p.typeId] || DATA.PLANET_TYPES[0];
    var ctx = R.ctx;

    // 고리 뒤쪽(매리 여러 띠)
    if (p.ring) drawRing2D(ctx, cx, cy, silR, p, false);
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
    var sizeChanged = !g || g.W !== W || g.H !== H || (g.cy0 || 0) !== (R.cyOff || 0);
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
    if (p.ring) drawRing2D(ctx, cx, cy, silR, p, true);
    // 위성 궤도와 달
    drawMoons2D(p, view, t, cx, cy, silR, pitch);
  }

  function drawRing2D(ctx, cx, cy, silR, p, front) {
    var inner = (p.ringInner || 1.42) * silR, outer = (p.ringOuter || 2.1) * silR;
    var faint = !!p.ringFaint;
    var squash = faint ? 0.82 : 0.27;
    var rot = faint ? 0.55 : -0.24;
    var bands = 8;
    ctx.save();
    ctx.translate(cx, cy); ctx.rotate(rot); ctx.scale(1, squash);
    ctx.globalCompositeOperation = 'lighter';
    for (var i = 0; i < bands; i++) {
      var tt = (i + 0.5) / bands;
      var rr = inner + (outer - inner) * tt;
      var a = (faint ? 0.15 : 0.30) * (0.55 + 0.45 * Math.abs(Math.sin(tt * 11.3 + 1.3))) * 1.45;
      if (!faint && tt > 0.56 && tt < 0.68) a *= 0.12; // 카시니 틈
      ctx.strokeStyle = faint ? 'rgba(160,225,242,' + a.toFixed(3) + ')' : 'rgba(228,214,180,' + a.toFixed(3) + ')';
      ctx.lineWidth = Math.max(1, (outer - inner) / bands * 1.02);
      ctx.beginPath();
      if (front) ctx.ellipse(0, 0, rr, rr, 0, Math.PI * 1.03, Math.PI * 1.97);
      else ctx.ellipse(0, 0, rr, rr, 0, 0, TAU);
      ctx.stroke();
    }
    ctx.restore();
  }

  function drawMoons2D(p, view, t, cx, cy, silR, pitch) {
    var moons = p.moons || [];
    if (!moons.length || silR < 14) return;
    var base = R.planetBase || (R.h / 2) / Math.tan(FOV / 2) / Math.sqrt(3.2);
    if (view.dist < base * 1.12) return; // 표면 초근접에서는 달 숨김
    var ctx = R.ctx;
    ctx.save();
    for (var i = 0; i < moons.length; i++) {
      var m = moons[i];
      var mr = silR * Math.max(1.25, m.dist * 0.62);
      var sq = 0.20;
      ctx.strokeStyle = 'rgba(150,190,255,0.22)';
      ctx.lineWidth = 1;
      ctx.beginPath(); ctx.ellipse(cx, cy, mr, Math.max(1, mr * sq), 0, 0, TAU); ctx.stroke();
    }
    for (var j = 0; j < moons.length; j++) {
      var m2 = moons[j];
      var mr2 = silR * Math.max(1.25, m2.dist * 0.62);
      var ma = m2.phase + t * m2.speed * 0.25;
      var mx = cx + Math.cos(ma) * mr2, my = cy + Math.sin(ma) * mr2 * 0.22 - mr2 * 0.13;
      if (Math.sin(ma) < 0 && Math.abs(mx - cx) < silR * 1.02) continue; // 본체 뒤로 숨음
      var rrad = Math.max(1.8, silR * m2.r * 0.72);
      var mg = ctx.createRadialGradient(mx - rrad * 0.35, my - rrad * 0.35, 0, mx, my, rrad);
      mg.addColorStop(0, '#f2f5fa'); mg.addColorStop(0.55, m2.color || '#cfd6e0'); mg.addColorStop(1, '#4a5262');
      ctx.fillStyle = mg;
      ctx.beginPath(); ctx.arc(mx, my, rrad, 0, TAU); ctx.fill();
    }
    ctx.restore();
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
      // 문명 수 배지 + 대표 문명 비콘(클릭하면 그 문명으로 바로 이동)
      var cc = 0, topCiv = null;
      for (var si = 0; si < gal2.systems.length; si++) {
        for (var pi = 0; pi < gal2.systems[si].planets.length; pi++) {
          var pl = gal2.systems[si].planets[pi];
          for (var ci = 0; ci < pl.civs.length; ci++) {
            var cv2 = SIM.civ(st, pl.civs[ci]);
            if (cv2 && cv2.alive) { cc++; if (!topCiv || cv2.pop > topCiv.pop) topCiv = cv2; }
          }
        }
      }
      if (cc) {
        ctx.save();
        ctx.font = '600 10px Pretendard, sans-serif';
        ctx.textAlign = 'center';
        ctx.fillStyle = 'rgba(255,214,140,0.85)';
        var badgeY = ly !== null ? ly + Math.max(11, fsz * 1.15) : (it.p.y + it.rad * 0.94 + 25);
        ctx.fillText('문명 ' + cc, it.p.x, badgeY);
        // 비콘
        if (topCiv) {
          var bx = U.clamp(it.p.x + it.rad * 0.5, 14, R.w - 14), by = U.clamp(it.p.y - it.rad * 0.42, 80, R.h - 40);
          var rgbB = U.hexC(topCiv.color || '#ffd27a');
          ctx.globalCompositeOperation = 'lighter';
          var bg2 = ctx.createRadialGradient(bx, by, 0, bx, by, 12);
          bg2.addColorStop(0, 'rgba(' + rgbB[0] + ',' + rgbB[1] + ',' + rgbB[2] + ',0.95)');
          bg2.addColorStop(0.4, 'rgba(' + rgbB[0] + ',' + rgbB[1] + ',' + rgbB[2] + ',0.5)');
          bg2.addColorStop(1, 'rgba(' + rgbB[0] + ',' + rgbB[1] + ',' + rgbB[2] + ',0)');
          ctx.fillStyle = bg2;
          ctx.beginPath(); ctx.arc(bx, by, 12, 0, TAU); ctx.fill();
          ctx.fillStyle = 'rgba(255,255,255,0.95)';
          ctx.beginPath(); ctx.arc(bx, by, 2.6, 0, TAU); ctx.fill();
          ctx.restore();
          R.screenPicks.push({ kind: 'civ', id: topCiv.id, x: bx, y: by, r: 18, beacon: 1 });
        } else ctx.restore();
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
    R.screenPicks.push({ kind: 'civ', id: sh.civId, x: p.x, y: p.y, r: 16, ship: 1 });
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
        var orbK = sys.orbitK || 0.22;
        var a = pl.orbitA + st.time * pl.orbitSpeed * 0.35;
        var rx = pl.orbitR * orbK * c.f / it.p.z, ry = rx * Math.abs(Math.sin(pl.incl + 0.5));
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
        var topCivP = null;
        if (pl.civs.length) {
          for (var cci = 0; cci < pl.civs.length; cci++) { var cco = SIM.civ(st, pl.civs[cci]); if (cco && cco.alive && (!topCivP || cco.pop > topCivP.pop)) topCivP = cco; }
        }
        if (topCivP) {
          ctx.fillStyle = topCivP.color || 'rgba(255,210,130,0.9)';
          ctx.beginPath(); ctx.arc(px + rad * 0.8, py - rad * 0.8, Math.max(1.8, rad * 0.36), 0, TAU); ctx.fill();
        }
        if (topCivP) R.screenPicks.push({ kind: 'civ', id: topCivP.id, x: px, y: py, r: Math.max(13, rad * 2.2) });
        else R.screenPicks.push({ kind: 'planet', id: pl.id, x: px, y: py, r: Math.max(13, rad * 2.2) });
      }
      // 별
      var srad = Math.max(3.4, 5.5 * (sys.starTemp || 0.7));
      if (sys.sol) {
        ctx.save();
        ctx.globalCompositeOperation = 'lighter';
        var hg = ctx.createRadialGradient(it.p.x, it.p.y, 0, it.p.x, it.p.y, srad * 4.2);
        hg.addColorStop(0, 'rgba(255,214,130,0.55)'); hg.addColorStop(0.5, 'rgba(255,190,90,0.18)'); hg.addColorStop(1, 'rgba(255,190,90,0)');
        ctx.fillStyle = hg;
        ctx.beginPath(); ctx.arc(it.p.x, it.p.y, srad * 4.2, 0, TAU); ctx.fill();
        ctx.strokeStyle = 'rgba(255,226,160,0.85)'; ctx.lineWidth = 1.4;
        ctx.beginPath(); ctx.arc(it.p.x, it.p.y, srad * 1.7, 0, TAU); ctx.stroke();
        ctx.restore();
        ctx.save();
      }
      var sg = ctx.createRadialGradient(it.p.x, it.p.y, 0, it.p.x, it.p.y, srad * 2.2);
      sg.addColorStop(0, 'rgba(255,255,255,0.95)');
      sg.addColorStop(0.18, hexA(sys.starColor, 0.85));
      sg.addColorStop(0.45, hexA(sys.starColor, 0.22));
      sg.addColorStop(1, hexA(sys.starColor, 0));
      ctx.fillStyle = sg;
      ctx.beginPath(); ctx.arc(it.p.x, it.p.y, srad * 2.2, 0, TAU); ctx.fill();
      ctx.restore();
      if (sys.sol) ctx.restore();
      ctx.save();
      ctx.font = sys.sol ? '700 11px Pretendard, sans-serif' : '500 9px Pretendard, sans-serif';
      ctx.textAlign = 'center';
      ctx.fillStyle = sys.sol ? '#ffe6a8' : 'rgba(190,215,255,0.62)';
      ctx.shadowColor = 'rgba(0,0,0,0.9)'; ctx.shadowBlur = 5;
      var sysName = sys.sol ? '☀ 태양계' : sys.name;
      var sw = ctx.measureText(sysName).width;
      var sy2 = labelY(it.p.x, it.p.y - srad * 2.1 - 5, sys.sol ? Math.max(sw, 60) : sw, sys.sol ? 24 : 11);
      if (sy2 !== null) {
        ctx.fillText(sysName, it.p.x, sy2);
        if (sys.sol) { ctx.font = '600 8.5px Pretendard, sans-serif'; ctx.fillStyle = 'rgba(159,228,255,0.9)'; ctx.fillText('우리 태양계 · 행성 8개', it.p.x, sy2 + 11); }
      }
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
      R.screenPicks.push({ kind: 'civ', id: sh.civId, x: pp.x, y: pp.y, r: 16, ship: 1 });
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
    R.screenPicks = [];
    drawPlanetSphere(st, p, view, t);
    drawSurfaceDetail(st, p, view, t);
    drawConvoys(st, p, view, t);
    drawCities2D(st, p, view, t);
    drawTerritory2D(st, p, view, t);
    drawPlanetShips(st, p, view, t);
    drawEffects2D(st, p, view, t);
    drawSpaceStation(st, p, view, t);
    drawLife2D(st, p, view, t, dt);
  }

  /* ---------- 주민 · 신 아바타 (2D) ---------- */
  function drawBubble2D(ctx, x, y, text, alpha, fs) {
    ctx.save();
    ctx.globalAlpha = alpha;
    var fs2 = fs;
    ctx.font = '700 ' + fs2 + 'px Pretendard, sans-serif';
    var tw = ctx.measureText(text).width;
    if (tw > R.w - 44) {
      fs2 = Math.max(9, fs2 * (R.w - 44) / tw);
      ctx.font = '700 ' + fs2 + 'px Pretendard, sans-serif';
      tw = ctx.measureText(text).width;
    }
    var w = Math.min(R.w - 16, tw + 22), h = fs2 + 14;
    var bx = U.clamp(x - w / 2, 8, Math.max(8, R.w - w - 8)), by = Math.max(8, y - h - 7);
    var rr = 9;
    // 그림자 + 꼬리 (화자를 향해)
    ctx.shadowColor = 'rgba(0,0,0,0.6)'; ctx.shadowBlur = 10; ctx.shadowOffsetY = 3;
    var tx = U.clamp(x, bx + 16, bx + w - 16);
    ctx.fillStyle = 'rgba(8,12,26,0.93)';
    ctx.beginPath();
    if (ctx.roundRect) ctx.roundRect(bx, by, w, h, rr); else ctx.rect(bx, by, w, h);
    ctx.fill();
    ctx.shadowColor = 'transparent'; ctx.shadowBlur = 0; ctx.shadowOffsetY = 0;
    ctx.beginPath();
    ctx.moveTo(tx - 6, by + h - 0.5); ctx.lineTo(tx, by + h + 6); ctx.lineTo(tx + 6, by + h - 0.5); ctx.closePath();
    ctx.fill();
    // 금빛 테두리
    ctx.strokeStyle = 'rgba(233,197,131,0.92)'; ctx.lineWidth = 1.5;
    ctx.beginPath();
    if (ctx.roundRect) ctx.roundRect(bx + 0.75, by + 0.75, w - 1.5, h - 1.5, rr); else ctx.rect(bx + 0.75, by + 0.75, w - 1.5, h - 1.5);
    ctx.stroke();
    ctx.fillStyle = '#f7faff'; ctx.textAlign = 'center'; ctx.textBaseline = 'middle';
    ctx.fillText(text, bx + w / 2, by + h / 2 + 1);
    ctx.restore();
  }

  function drawAvatar2D(ctx, c, view, av, t, pitch, spin) {
    var vv = llToView(view, av.lat, av.lon + spin, pitch);
    if (vv[2] < 0.02) return;
    var pp = proj(c, vv[0], vv[1], vv[2]);
    if (!pp) return;
    var size = av.size || 1;
    var hPx = U.clamp(pp.s * 0.017 * size, 12, R.h * 0.95);
    R._lifeDbg = R._lifeDbg || {}; R._lifeDbg.av = { x: Math.round(pp.x), y: Math.round(pp.y), h: +hPx.toFixed(1) };
    var rx = pp.x, ry = pp.y;
    ctx.save();
    // 빛기둥
    var beamH = hPx * 4.2, beamW = Math.max(8, hPx * 0.55);
    var bg = ctx.createLinearGradient(0, ry - beamH, 0, ry);
    bg.addColorStop(0, 'rgba(255,236,170,0)');
    bg.addColorStop(0.55, 'rgba(255,236,170,' + (0.26 + 0.05 * Math.sin(t * 5)) + ')');
    bg.addColorStop(1, 'rgba(255,246,210,' + (0.55 + 0.08 * Math.sin(t * 4)) + ')');
    ctx.fillStyle = bg;
    ctx.fillRect(rx - beamW / 2, ry - beamH, beamW, beamH);
    // 후광 + 회전하는 빛살
    ctx.globalCompositeOperation = 'lighter';
    var hg = ctx.createRadialGradient(rx, ry - hPx * 1.15, 0, rx, ry - hPx * 1.15, hPx * 1.1);
    hg.addColorStop(0, 'rgba(255,240,190,0.95)'); hg.addColorStop(1, 'rgba(255,220,130,0)');
    ctx.fillStyle = hg;
    ctx.beginPath(); ctx.arc(rx, ry - hPx * 1.15, hPx * 1.1, 0, TAU); ctx.fill();
    if (hPx >= 16) {
      ctx.save();
      ctx.translate(rx, ry - hPx * 1.12);
      ctx.rotate(t * 0.35);
      ctx.strokeStyle = 'rgba(255,238,180,' + (0.42 + 0.14 * Math.sin(t * 4)) + ')';
      ctx.lineWidth = Math.max(1.2, hPx * 0.028);
      ctx.lineCap = 'round';
      var rayN = 8, rayIn = hPx * 0.34, rayOut = hPx * (0.62 + 0.05 * Math.sin(t * 3));
      for (var ri = 0; ri < rayN; ri++) {
        var ra = (ri / rayN) * TAU;
        var rl = ri % 2 === 0 ? rayOut : rayOut * 0.82;
        ctx.beginPath();
        ctx.moveTo(Math.cos(ra) * rayIn, Math.sin(ra) * rayIn);
        ctx.lineTo(Math.cos(ra) * rl, Math.sin(ra) * rl);
        ctx.stroke();
      }
      ctx.restore();
    }
    // 발밑 링 (이중)
    ctx.strokeStyle = 'rgba(255,236,170,0.95)'; ctx.lineWidth = Math.max(2, hPx * 0.05);
    var rr = hPx * (0.8 + 0.08 * Math.sin(t * 4));
    ctx.beginPath(); ctx.ellipse(rx, ry, rr, rr * 0.42, 0, 0, TAU); ctx.stroke();
    ctx.globalAlpha = 0.55;
    ctx.beginPath(); ctx.ellipse(rx, ry, rr * 1.35, rr * 1.35 * 0.42, 0, 0, TAU); ctx.stroke();
    ctx.globalAlpha = 1;
    ctx.globalCompositeOperation = 'source-over';
    // 몸 (빛)
    var bodyG = ctx.createLinearGradient(0, ry - hPx, 0, ry);
    bodyG.addColorStop(0, '#fff8dc'); bodyG.addColorStop(0.5, '#ffd98a'); bodyG.addColorStop(1, '#c8943e');
    ctx.fillStyle = bodyG;
    ctx.beginPath();
    ctx.moveTo(rx, ry - hPx * 0.74);
    ctx.quadraticCurveTo(rx + hPx * 0.42, ry - hPx * 0.56, rx + hPx * 0.34, ry);
    ctx.quadraticCurveTo(rx + hPx * 0.34, ry + hPx * 0.045, rx + hPx * 0.2, ry + hPx * 0.05);
    ctx.lineTo(rx - hPx * 0.2, ry + hPx * 0.05);
    ctx.quadraticCurveTo(rx - hPx * 0.34, ry + hPx * 0.045, rx - hPx * 0.34, ry);
    ctx.quadraticCurveTo(rx - hPx * 0.42, ry - hPx * 0.56, rx, ry - hPx * 0.74);
    ctx.closePath(); ctx.fill();
    // 옷자락 금빛 띠
    ctx.strokeStyle = 'rgba(255,248,215,0.9)'; ctx.lineWidth = Math.max(1.2, hPx * 0.035);
    ctx.beginPath();
    ctx.moveTo(rx - hPx * 0.2, ry - hPx * 0.42);
    ctx.lineTo(rx, ry - hPx * 0.2);
    ctx.lineTo(rx + hPx * 0.2, ry - hPx * 0.42);
    ctx.stroke();
    // 후광 고리
    ctx.strokeStyle = 'rgba(255,230,150,0.98)'; ctx.lineWidth = Math.max(1.6, hPx * 0.06);
    ctx.beginPath(); ctx.ellipse(rx, ry - hPx * 1.02, hPx * 0.26, hPx * 0.09, 0, 0, TAU); ctx.stroke();
    // 머리
    var headG = ctx.createRadialGradient(rx - hPx * 0.05, ry - hPx * 0.95, 0, rx, ry - hPx * 0.9, hPx * 0.22);
    headG.addColorStop(0, '#ffffff'); headG.addColorStop(1, '#ffedbe');
    ctx.fillStyle = headG;
    ctx.beginPath(); ctx.arc(rx, ry - hPx * 0.9, hPx * 0.2, 0, TAU); ctx.fill();
    // 얼굴 (가까이서만)
    if (hPx >= 22) {
      ctx.fillStyle = 'rgba(90,62,20,0.85)';
      var ey = ry - hPx * 0.925, er = Math.max(0.9, hPx * 0.024);
      ctx.beginPath(); ctx.arc(rx - hPx * 0.072, ey, er, 0, TAU); ctx.fill();
      ctx.beginPath(); ctx.arc(rx + hPx * 0.072, ey, er, 0, TAU); ctx.fill();
      ctx.strokeStyle = 'rgba(120,80,30,0.8)'; ctx.lineWidth = Math.max(1, hPx * 0.02); ctx.lineCap = 'round';
      ctx.beginPath(); ctx.arc(rx, ry - hPx * 0.865, hPx * 0.055, 0.18 * Math.PI, 0.82 * Math.PI); ctx.stroke();
    }
    ctx.restore();
    // 이름표
    ctx.save();
    ctx.font = '700 ' + Math.max(10, Math.min(15, hPx * 0.24 + 8)) + 'px Pretendard, sans-serif';
    ctx.textAlign = 'center';
    ctx.fillStyle = '#ffe6a0';
    ctx.shadowColor = 'rgba(0,0,0,0.95)'; ctx.shadowBlur = 6;
    ctx.fillText('✨ 신' + (av.flying ? ' · 비행' : '') + ' ×' + size, rx, ry + 14);
    ctx.restore();
  }

  function drawLife2D(st, p, view, t, dt) {
    var people = p._people;
    var av = (st.avatar && st.avatar.on && st.avatar.planetId === p.id) ? st.avatar : null;
    var showPeople = !!people && people.length > 0 && view.dist < 3.4;
    var selId = view.selPerson || 0;
    var ctx = R.ctx, c = cam(view);
    var pitch = U.clamp(view.pitch, -1.2, 1.2);
    var spin = view.spin || 0;

    // 선택한 문명 수도 하이라이트
    var selCiv = view.selCiv ? SIM.civ(st, view.selCiv) : null;
    if (selCiv && (!selCiv.alive || selCiv.planetId !== p.id)) selCiv = null;
    if (selCiv) {
      var vv0 = llToView(view, selCiv.homeLat, selCiv.homeLon + spin, pitch);
      if (vv0[2] > 0.02) {
        var pp0 = proj(c, vv0[0], vv0[1], vv0[2]);
        if (pp0) {
          var rgb0 = U.hexC(selCiv.color || '#ffe6a0');
          var rr0 = U.clamp(pp0.s * 0.022, 9, 46) * (1 + 0.08 * Math.sin(t * 4));
          ctx.save();
          ctx.globalCompositeOperation = 'lighter';
          ctx.strokeStyle = 'rgba(' + rgb0[0] + ',' + rgb0[1] + ',' + rgb0[2] + ',0.95)';
          ctx.lineWidth = 2.2;
          ctx.beginPath(); ctx.ellipse(pp0.x, pp0.y, rr0, rr0 * 0.45, 0, 0, TAU); ctx.stroke();
          ctx.globalAlpha = 0.45;
          ctx.beginPath(); ctx.ellipse(pp0.x, pp0.y, rr0 * 1.55, rr0 * 0.7, 0, 0, TAU); ctx.stroke();
          ctx.restore();
        }
      }
    }

    if (showPeople) {
      var drawn = [];
      for (var i = 0; i < people.length; i++) {
        var per = people[i];
        var vv = llToView(view, per.lat, per.lon + spin, pitch);
        if (vv[2] < 0.03) continue;
        var pp = proj(c, vv[0], vv[1], vv[2]);
        if (!pp) continue;
        if (pp.x < -80 || pp.x > R.w + 80 || pp.y < -80 || pp.y > R.h + 80) continue;
        var isPoss = !!(st.possess && st.possess.on && st.possess.personId === per.id);
        var hPx = U.clamp(pp.s * 0.0125 * (per.isLeader ? 1.2 : 1) * (isPoss ? 1.15 : 1), 3, 96);
        drawn.push({ per: per, pp: pp, hPx: hPx, z: vv[2], isPoss: isPoss });
      }
      drawn.sort(function (a, b) { return a.z - b.z; });
      R._lifeDbg = { n: drawn.length, d0: drawn[0] ? { x: Math.round(drawn[0].pp.x), y: Math.round(drawn[0].pp.y), h: +drawn[0].hPx.toFixed(1) } : null, dist: +view.dist.toFixed(2) };
      var bubCands2 = [];
      var ccy = R.h / 2 + (R.cyOff || 0);
      for (var k = 0; k < drawn.length; k++) {
        var d = drawn[k], per2 = d.per, pp2 = d.pp, hPx2 = d.hPx;
        var civ = SIM.civ(st, per2.civId);
        var colHex = (civ && civ.color) || '#8fd8ff';
        var rgb = U.hexC(colHex);
        var colS = rgb[0] + ',' + rgb[1] + ',' + rgb[2];
        var isSel = per2.id === selId || d.isPoss;
        var down = per2.down || per2.hp <= 0;
        // 표식 링
        if (isSel || per2.isLeader) {
          ctx.save();
          ctx.globalCompositeOperation = 'lighter';
          ctx.strokeStyle = isSel ? 'rgba(255,230,160,0.95)' : 'rgba(255,215,106,0.8)';
          ctx.lineWidth = Math.max(1.5, hPx2 * 0.07);
          var rrg = Math.max(8, hPx2 * (isSel ? 0.75 : 0.6)) * (1 + 0.06 * Math.sin(t * 5));
          ctx.beginPath(); ctx.ellipse(pp2.x, pp2.y + hPx2 * 0.04, rrg, rrg * 0.42, 0, 0, TAU); ctx.stroke();
          ctx.restore();
        }
        // 발밑 광휘
        ctx.save();
        ctx.globalCompositeOperation = 'lighter';
        var gr = ctx.createRadialGradient(pp2.x, pp2.y, 0, pp2.x, pp2.y, hPx2 * 0.7);
        gr.addColorStop(0, 'rgba(' + colS + ',0.6)'); gr.addColorStop(1, 'rgba(' + colS + ',0)');
        ctx.fillStyle = gr;
        ctx.beginPath(); ctx.ellipse(pp2.x, pp2.y, hPx2 * 0.62, hPx2 * 0.25, 0, 0, TAU); ctx.fill();
        ctx.restore();
        if (down) {
          ctx.save();
          ctx.globalAlpha = 0.6;
          ctx.fillStyle = 'rgb(' + colS + ')';
          ctx.beginPath(); ctx.ellipse(pp2.x, pp2.y - hPx2 * 0.15, hPx2 * 0.55, hPx2 * 0.22, 0, 0, TAU); ctx.fill();
          ctx.restore();
        } else {
          ctx.save();
          // 몸통
          ctx.fillStyle = per2.isLeader ? '#f5d27a' : ('rgb(' + colS + ')');
          ctx.beginPath();
          ctx.moveTo(pp2.x, pp2.y - hPx2 * 0.72);
          ctx.quadraticCurveTo(pp2.x + hPx2 * 0.36, pp2.y - hPx2 * 0.55, pp2.x + hPx2 * 0.3, pp2.y);
          ctx.lineTo(pp2.x - hPx2 * 0.3, pp2.y);
          ctx.quadraticCurveTo(pp2.x - hPx2 * 0.36, pp2.y - hPx2 * 0.55, pp2.x, pp2.y - hPx2 * 0.72);
          ctx.closePath(); ctx.fill();
          ctx.fillStyle = 'rgba(255,255,255,0.24)';
          ctx.fillRect(pp2.x - hPx2 * 0.27, pp2.y - hPx2 * 0.5, hPx2 * 0.54, hPx2 * 0.11);
          // 머리
          ctx.fillStyle = '#f2c9a0';
          ctx.beginPath(); ctx.arc(pp2.x, pp2.y - hPx2 * 0.9, hPx2 * 0.2, 0, TAU); ctx.fill();
          if (hPx2 >= 14) {
            ctx.fillStyle = 'rgba(30,22,24,0.85)';
            var eeR = Math.max(0.8, hPx2 * 0.026), eeY = pp2.y - hPx2 * 0.915;
            ctx.beginPath(); ctx.arc(pp2.x - hPx2 * 0.07, eeY, eeR, 0, TAU); ctx.fill();
            ctx.beginPath(); ctx.arc(pp2.x + hPx2 * 0.07, eeY, eeR, 0, TAU); ctx.fill();
          }
          if (per2.isLeader) {
            ctx.fillStyle = '#ffd76a';
            ctx.beginPath();
            ctx.moveTo(pp2.x - hPx2 * 0.2, pp2.y - hPx2 * 1.05);
            ctx.lineTo(pp2.x - hPx2 * 0.13, pp2.y - hPx2 * 1.24);
            ctx.lineTo(pp2.x - hPx2 * 0.05, pp2.y - hPx2 * 1.1);
            ctx.lineTo(pp2.x, pp2.y - hPx2 * 1.28);
            ctx.lineTo(pp2.x + hPx2 * 0.05, pp2.y - hPx2 * 1.1);
            ctx.lineTo(pp2.x + hPx2 * 0.13, pp2.y - hPx2 * 1.24);
            ctx.lineTo(pp2.x + hPx2 * 0.2, pp2.y - hPx2 * 1.05);
            ctx.closePath(); ctx.fill();
          } else {
            ctx.fillStyle = 'rgba(50,36,28,0.85)';
            ctx.beginPath(); ctx.arc(pp2.x, pp2.y - hPx2 * 0.94, hPx2 * 0.2, Math.PI, 0); ctx.fill();
          }
          // 직업 표식
          if (hPx2 >= 16) {
            ctx.font = Math.round(hPx2 * 0.42) + 'px sans-serif';
            ctx.textAlign = 'center'; ctx.textBaseline = 'middle';
            ctx.fillText(per2.isLeader ? '👑' : ((LIFE.JOBS[per2.job] || {}).icon || ''), pp2.x, pp2.y - hPx2 * 0.38);
          }
          ctx.restore();
          // 이름표
          if (hPx2 >= 7 || isSel) {
            ctx.save();
            ctx.font = (isSel || per2.isLeader ? '700 ' : '600 ') + Math.max(9, Math.min(13, hPx2 * 0.28 + 7)) + 'px Pretendard, sans-serif';
            ctx.textAlign = 'center';
            ctx.fillStyle = isSel ? '#ffe6a0' : (per2.isLeader ? '#ffd76a' : 'rgba(238,244,255,0.92)');
            ctx.shadowColor = 'rgba(0,0,0,0.95)'; ctx.shadowBlur = 5;
            var ltxt = (per2.isLeader ? '👑 ' + per2.name + ' ' + per2.title : per2.name) + (d.isPoss ? ' · 빙의 중' : '');
            ctx.fillText(ltxt, pp2.x, pp2.y + hPx2 * 0.2 + (hPx2 >= 12 ? 11 : 6));
            ctx.restore();
          }
          // 말풍선 (화면 중앙에 가까운 사람 5명만)
          if (per2.bubbleT > 0 && per2.bubble && hPx2 >= 8 && view.dist < 2.6) {
            bubCands2.push({ x: pp2.x, y: pp2.y - hPx2 * 1.38, text: per2.bubble, alpha: Math.min(1, per2.bubbleT * 3),
              fs: Math.max(11, Math.min(14, hPx2 * 0.3 + 7)), d: Math.hypot(pp2.x - R.w / 2, pp2.y - ccy) + (per2.isLeader ? -14 : 0) });
          }
        }
        if (pp2.x > 8 && pp2.x < R.w - 8 && pp2.y > 8 && pp2.y < R.h - 8)
          R.screenPicks.push({ kind: 'person', id: per2.id, x: pp2.x, y: pp2.y - hPx2 * 0.55, r: U.clamp(hPx2 * 0.85, 16, 40) });
      }
      bubCands2.sort(function (a, b) { return a.d - b.d; });
      var chosen2 = [];
      for (var pi3 = 0; pi3 < bubCands2.length && chosen2.length < 5; pi3++) {
        var bcc = bubCands2[pi3];
        var ok2 = true;
        for (var cj2 = 0; cj2 < chosen2.length; cj2++) {
          if (Math.hypot(bcc.x - chosen2[cj2].x, bcc.y - chosen2[cj2].y) < 120) { ok2 = false; break; }
        }
        if (ok2) chosen2.push(bcc);
      }
      for (var pq2 = 0; pq2 < bubCands2.length && chosen2.length < Math.min(4, bubCands2.length); pq2++) {
        if (chosen2.indexOf(bubCands2[pq2]) < 0) chosen2.push(bubCands2[pq2]);
      }
      for (var bi2 = 0; bi2 < chosen2.length; bi2++) {
        var bc2 = chosen2[bi2];
        drawBubble2D(ctx, bc2.x, bc2.y, bc2.text, bc2.alpha, bc2.fs);
      }
    }
    if (av) drawAvatar2D(ctx, c, view, av, t, pitch, spin);
  }

  /* ---------- 영토 국경선·수도·국명 (2D) ---------- */
  function buildBorders2D(p) {
    var T = p.terr; if (!T || !T._land) return [];
    var W = T.w, H = T.h, out = [];
    for (var y = 0; y < H; y++) {
      var latT = (0.5 - y / H) * Math.PI, latB = (0.5 - (y + 1) / H) * Math.PI;
      for (var x = 0; x < W; x++) {
        var i = y * W + x, o = T.owner[i]; if (!o) continue;
        var ir = y * W + ((x + 1) % W);
        if (T._land[ir] && T.owner[ir] !== o) {
          var lonR = ((x + 1) / W) * U.TAU - Math.PI;
          out.push(latT, lonR, latB, lonR, o);
        }
        if (y < H - 1) {
          var idn = (y + 1) * W + x;
          if (T._land[idn] && T.owner[idn] !== o) {
            var lonL = (x / W) * U.TAU - Math.PI, lonRR = ((x + 1) / W) * U.TAU - Math.PI;
            out.push(latB, lonL, latB, lonRR, o);
          }
        }
      }
    }
    T.borders = out;
    return out;
  }

  function drawStar4(ctx, x, y, r, r2) {
    ctx.beginPath();
    for (var i = 0; i < 8; i++) {
      var a = i * Math.PI / 4 - Math.PI / 2, rr = (i % 2 === 0) ? r : r2;
      if (i === 0) ctx.moveTo(x + Math.cos(a) * rr, y + Math.sin(a) * rr); else ctx.lineTo(x + Math.cos(a) * rr, y + Math.sin(a) * rr);
    }
    ctx.closePath(); ctx.fill();
  }

  function drawTerritory2D(st, p, view, t) {
    var T = p.terr; if (!T || !T._land || !T.claimed) return;
    var silR = R.silR || 0; if (silR < 28) return;
    var ctx = R.ctx, c = cam(view);
    var pitch = U.clamp(view.pitch, -1.2, 1.2);
    var spin = view.spin || 0;
    // 국경선
    if (silR > 56) {
      if (!T.borders) buildBorders2D(p);
      var B = T.borders;
      var colCache = {};
      ctx.save();
      ctx.lineCap = 'round';
      ctx.lineWidth = U.clamp(silR / 70, 1.9, 3.6);
      for (var i = 0; i < B.length; i += 5) {
        var o = B[i + 4];
        var v1 = llToView(view, B[i], B[i + 1] + spin, pitch);
        if (v1[2] < 0.02) continue;
        var v2 = llToView(view, B[i + 2], B[i + 3] + spin, pitch);
        if (v2[2] < 0.02) continue;
        var p1 = proj(c, v1[0], v1[1], v1[2]), p2 = proj(c, v2[0], v2[1], v2[2]);
        if (!p1 || !p2) continue;
        var col = colCache[o];
        if (!col) {
          var cv = SIM.civ(st, o);
          var rgb = cv && cv.alive ? U.hexC(cv.color || '#8fd8ff') : [200, 200, 200];
          col = 'rgba(' + (Math.min(255, rgb[0] * 0.35 + 165) | 0) + ',' + (Math.min(255, rgb[1] * 0.35 + 165) | 0) + ',' + (Math.min(255, rgb[2] * 0.35 + 165) | 0) + ',0.95)';
          colCache[o] = col;
        }
        ctx.strokeStyle = col;
        ctx.beginPath(); ctx.moveTo(p1.x, p1.y); ctx.lineTo(p2.x, p2.y); ctx.stroke();
      }
      ctx.restore();
    }
    // 수도 별표 + 국명
    if (silR > 62) {
      var stats = SIM.territoryStats(st, p);
      ctx.save();
      for (var s = 0; s < stats.length; s++) {
        var cv2 = stats[s].civ;
        var vv = llToView(view, cv2.homeLat, cv2.homeLon + spin, pitch);
        if (vv[2] < 0.08) continue;
        var pp = proj(c, vv[0], vv[1], vv[2]);
        if (!pp) continue;
        var rgb2 = U.hexC(cv2.color || '#8fd8ff');
        var light = 'rgb(' + (Math.min(255, rgb2[0] * 0.45 + 150) | 0) + ',' + (Math.min(255, rgb2[1] * 0.45 + 150) | 0) + ',' + (Math.min(255, rgb2[2] * 0.45 + 150) | 0) + ')';
        var sr = Math.max(4, silR * 0.015);
        ctx.fillStyle = light;
        ctx.shadowColor = 'rgba(0,0,0,0.9)'; ctx.shadowBlur = 5;
        drawStar4(ctx, pp.x, pp.y, sr, sr * 0.42);
        var fsz = Math.round(U.clamp(silR * 0.034, 9.5, 13));
        ctx.font = '700 ' + fsz + 'px Pretendard, sans-serif';
        ctx.textAlign = 'center';
        var lw = ctx.measureText(cv2.name).width;
        var ly = labelY(pp.x, pp.y + sr + 6, Math.max(lw, 58), fsz * 2.4);
        if (ly !== null) {
          ctx.fillStyle = light;
          ctx.fillText(cv2.name, pp.x, ly + fsz);
          ctx.font = '600 ' + Math.max(8, fsz - 2) + 'px Pretendard, sans-serif';
          ctx.fillStyle = 'rgba(255,240,205,0.92)';
          ctx.fillText('영토 ' + stats[s].share.toFixed(1) + '%', pp.x, ly + fsz + fsz * 0.95);
          labelRects.push({ x: pp.x, y: ly + fsz * 1.1, w: lw, h: fsz * 1.1 });
        }
      }
      ctx.restore();
    }
  }

  function llToView(view, lat, lon, pitch) {
    // proj(cam(view))가 카메라 피치를 이미 반영하므로 표면 위 월드 좌표를 그대로 돌려준다
    var cl = Math.cos(lat);
    return [cl * Math.cos(lon), Math.sin(lat), -cl * Math.sin(lon)];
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
    var spin = view.spin || 0;
    ctx.save();
    for (var pass = 0; pass < 2; pass++) {
      ctx.fillStyle = pass === 0 ? 'rgba(28,86,44,0.55)' : 'rgba(224,228,236,0.62)';
      for (var i = 0; i < list.length; i++) {
        var q = list[i];
        if (q.k !== pass) continue;
        var lo = q.lon + spin;
        var x = q.cl * Math.cos(lo), z = -q.cl * Math.sin(lo), y2 = q.sl;
        if (z < 0.02) continue;
        var pp = proj(c, x, y2, z);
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
    var isE = !!(R.planet && R.planet.earth);
    var f = U.clamp(facing * 1.2, 0.15, 1);
    if (isE) f *= 0.6;
    // 도시 빛무리
    var g = ctx.createRadialGradient(x, y, 0, x, y, r * 3.2);
    g.addColorStop(0, 'rgba(255,238,196,' + (0.26 * f) + ')');
    g.addColorStop(0.30, 'rgba(' + colS + ',' + (0.20 * f) + ')');
    g.addColorStop(1, 'rgba(' + colS + ',0)');
    ctx.fillStyle = g;
    ctx.beginPath(); ctx.arc(x, y, r * 3.2, 0, TAU); ctx.fill();
    // 도로: 중심을 지나는 짧은 선
    ctx.strokeStyle = 'rgba(255,238,206,' + (0.10 * f) + ')';
    ctx.lineWidth = Math.max(0.5, r * 0.08);
    for (var i = 0; i < 2; i++) {
      var a = i * 1.1 + (ct.lat + ct.lon) * 0.35;
      ctx.beginPath();
      ctx.moveTo(x + Math.cos(a) * r * 1.9, y + Math.sin(a) * r * 1.9);
      ctx.lineTo(x - Math.cos(a) * r * 1.9, y - Math.sin(a) * r * 1.9);
      ctx.stroke();
    }
    // 건물 군집
    var nb = 9 + Math.round(ct.size * 12);
    if (isE) nb = 4 + Math.round(ct.size * 5);
    for (var b = 0; b < nb; b++) {
      var a2 = rng() * TAU, d = Math.sqrt(rng()) * r * 1.6;
      var bx = x + Math.cos(a2) * d, by = y + Math.sin(a2) * d * 0.86;
      var sz = Math.max(1, r * (0.14 + rng() * 0.22));
      var br = 0.35 + rng() * 0.5;
      ctx.fillStyle = 'rgba(255,246,224,' + (br * f) + ')';
      ctx.fillRect(bx - sz * 0.5, by - sz * 0.5, sz, sz);
    }
    // 중심부
    var cs = Math.max(1.1, r * 0.30);
    ctx.fillStyle = 'rgba(255,240,196,' + (0.75 * f) + ')';
    ctx.fillRect(x - cs * 0.5, y - cs * 0.5, cs, cs);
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
      } else if (ef.type === 'smoke') {
        ctx.globalCompositeOperation = 'lighter';
        var fireR = pp.s * (0.016 + 0.012 * Math.sin(ef.age * 17) + 0.006 * Math.sin(ef.age * 29)) * (1.1 - tt * 0.5);
        if (fireR > 0) {
          var fg3 = ctx.createRadialGradient(pp.x, pp.y, 0, pp.x, pp.y, fireR);
          fg3.addColorStop(0, 'rgba(255,230,150,' + Math.max(0, 0.95 - tt * 1.1) + ')');
          fg3.addColorStop(0.45, 'rgba(255,130,50,' + Math.max(0, 0.7 - tt * 0.9) + ')');
          fg3.addColorStop(1, 'rgba(200,50,10,0)');
          ctx.fillStyle = fg3;
          ctx.beginPath(); ctx.arc(pp.x, pp.y, fireR, 0, TAU); ctx.fill();
        }
        ctx.globalCompositeOperation = 'source-over';
        for (var pk2 = 0; pk2 < 7; pk2++) {
          var ptt = (ef.age * 0.55 + pk2 * 0.13) % 1;
          var pxx = pp.x + Math.sin(ef.age * 1.6 + pk2 * 1.9) * pp.s * 0.03;
          var pyy = pp.y - ptt * pp.s * 0.14;
          var prr = pp.s * (0.014 + ptt * 0.045);
          var pg2 = ctx.createRadialGradient(pxx, pyy, 0, pxx, pyy, prr);
          pg2.addColorStop(0, 'rgba(120,112,106,' + (Math.max(0, (1 - ptt) * 0.72 * (1 - tt * 0.5))).toFixed(3) + ')');
          pg2.addColorStop(1, 'rgba(60,54,50,0)');
          ctx.fillStyle = pg2;
          ctx.beginPath(); ctx.arc(pxx, pyy, prr, 0, TAU); ctx.fill();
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
        var col = ef.type === 'plague' ? '154,58,255' : (ef.type === 'quake' ? '255,176,102' : (ef.type === 'battle' ? '255,106,58' : (ef.type === 'trade' ? '142,242,200' : (ef.type === 'heal' ? '142,242,200' : (ef.type === 'descend' ? '255,230,160' : (ef.color ? U.hexC(ef.color).join(',') : '255,207,106'))))));
        var efdk2 = U.clamp(Math.pow((view.dist - 1) / 2.2, 2), 0.06, 1);
        if (!ef.small) efdk2 = Math.max(0.2, efdk2);
        var rr2 = pp.s * efdk2 * (ef.small ? (0.008 + tt * 0.026) : (0.03 + tt * 0.22));
        ctx.strokeStyle = 'rgba(' + col + ',' + Math.max(0, 0.85 * (1 - tt)) + ')';
        ctx.lineWidth = 2.4;
        ctx.beginPath(); ctx.ellipse(pp.x, pp.y, rr2 * (0.9 + 0.1 * Math.sin(t * 9)), rr2 * 0.42, 0, 0, TAU); ctx.stroke();
        if (ef.type === 'birth' || ef.type === 'bless' || ef.type === 'trade' || ef.type === 'descend' || ef.type === 'heal') {
          var bg2 = ctx.createLinearGradient(pp.x, pp.y - pp.s * 0.2 * efdk2, pp.x, pp.y);
          bg2.addColorStop(0, 'rgba(' + col + ',0)');
          bg2.addColorStop(1, 'rgba(' + col + ',' + (0.5 * (1 - tt)) + ')');
          ctx.fillStyle = bg2;
          ctx.fillRect(pp.x - pp.s * 0.012 * efdk2, pp.y - pp.s * 0.2 * efdk2, pp.s * 0.024 * efdk2, pp.s * 0.2 * efdk2);
        }
        if (ef.type === 'battle') {
          var lsc = ef.small ? 0.4 : 1;
          for (var b = 0; b < 3; b++) {
            var ang = Math.random() * TAU;
            ctx.strokeStyle = 'rgba(255,140,90,' + (Math.random() * 0.8) + ')';
            ctx.lineWidth = 1.4;
            ctx.beginPath();
            ctx.moveTo(pp.x + Math.cos(ang) * pp.s * 0.02 * lsc, pp.y + Math.sin(ang) * pp.s * 0.01 * lsc);
            ctx.lineTo(pp.x + Math.cos(ang) * pp.s * 0.10 * lsc, pp.y + Math.sin(ang) * pp.s * 0.05 * lsc);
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

  /* ---------- 항성계 뷰 (태양계 등) ---------- */
  function drawSmallRing(ctx, p, x, y, rad, t, front) {
    var inner = (p.ringInner || 1.42) * rad, outer = (p.ringOuter || 2.1) * rad;
    var faint = !!p.ringFaint;
    var squash = faint ? 0.78 : 0.30;
    var rot = faint ? 0.5 : -0.26;
    var bands = 5;
    ctx.save();
    ctx.translate(x, y); ctx.rotate(rot); ctx.scale(1, squash);
    ctx.globalCompositeOperation = 'lighter';
    for (var i = 0; i < bands; i++) {
      var tt = (i + 0.5) / bands;
      var rr = inner + (outer - inner) * tt;
      var a = (faint ? 0.22 : 0.42) * (0.6 + 0.4 * Math.abs(Math.sin(tt * 9 + 1.2)));
      if (!faint && tt > 0.56 && tt < 0.68) a *= 0.2;
      ctx.strokeStyle = faint ? 'rgba(160,225,242,' + a.toFixed(3) + ')' : 'rgba(232,216,176,' + a.toFixed(3) + ')';
      ctx.lineWidth = Math.max(1, (outer - inner) / bands * 1.05);
      ctx.beginPath();
      if (front) ctx.ellipse(0, 0, rr, rr, 0, Math.PI * 1.02, Math.PI * 1.98);
      else ctx.ellipse(0, 0, rr, rr, 0, 0, TAU);
      ctx.stroke();
    }
    ctx.restore();
  }

  function drawSystemPlanet2D(ctx, p, x, y, rad, t, sx, sy) {
    var tdef = DATA.TYPE_BY_ID[p.typeId] || DATA.PLANET_TYPES[0];
    var pal = (p.earth ? DATA.EARTH_PALETTE : tdef.layers).map(U.hexC);
    if (p.ring) drawSmallRing(ctx, p, x, y, rad, t, false);
    ctx.save();
    ctx.beginPath(); ctx.arc(x, y, rad, 0, TAU); ctx.clip();
    if (tdef.gas) {
      ctx.fillStyle = U.rgb(pal[2]); ctx.fillRect(x - rad, y - rad, rad * 2, rad * 2);
      for (var b = -6; b <= 6; b++) {
        var yy = y + b * rad * 0.17;
        var band = Math.sin(b * 1.35 + 0.5) * 0.5 + 0.5;
        var col = U.mixC(pal[1], pal[4], band * 0.8 + 0.1);
        col = U.mixC(col, pal[6], U.sat((band - 0.62) * 2) * 0.5);
        ctx.fillStyle = U.rgb(col);
        ctx.fillRect(x - rad, yy - rad * 0.09, rad * 2, rad * 0.18 + 1);
      }
      if (p.spot) {
        ctx.fillStyle = 'rgba(196,74,42,0.9)';
        ctx.beginPath(); ctx.ellipse(x + rad * 0.24, y + rad * 0.22, rad * 0.26, rad * 0.12, 0, 0, TAU); ctx.fill();
      }
    } else if (p.earth) {
      ctx.fillStyle = U.rgb(pal[1]); ctx.fillRect(x - rad, y - rad, rad * 2, rad * 2);
      var rng = U.mulberry32(77);
      for (var i = 0; i < 16; i++) {
        var a = rng() * TAU, rr = Math.sqrt(rng()) * rad * 0.9;
        ctx.fillStyle = i % 3 === 0 ? U.rgb(pal[3]) : (i % 2 ? U.rgb(pal[4]) : U.rgb(pal[5]));
        ctx.beginPath(); ctx.ellipse(x + Math.cos(a) * rr, y + Math.sin(a) * rr * 0.9, rad * (0.16 + rng() * 0.24), rad * (0.10 + rng() * 0.18), rng() * 3, 0, TAU); ctx.fill();
      }
      // 북반구 빙원
      ctx.fillStyle = 'rgba(235,245,255,0.9)';
      ctx.fillRect(x - rad, y - rad, rad * 2, rad * 0.22);
      ctx.fillRect(x - rad, y + rad * 0.80, rad * 2, rad * 0.22);
    } else {
      ctx.fillStyle = U.rgb(pal[4]); ctx.fillRect(x - rad, y - rad, rad * 2, rad * 2);
      ctx.fillStyle = U.rgb(pal[2]); ctx.globalAlpha = 0.45;
      ctx.beginPath(); ctx.arc(x + rad * 0.22, y + rad * 0.16, rad * 0.55, 0, TAU); ctx.fill();
      ctx.globalAlpha = 0.3; ctx.fillStyle = U.rgb(pal[7]);
      ctx.beginPath(); ctx.arc(x - rad * 0.3, y - rad * 0.25, rad * 0.4, 0, TAU); ctx.fill();
      ctx.globalAlpha = 1;
      if (p.typeId === 'mars') {
        ctx.fillStyle = 'rgba(240,238,232,0.9)';
        ctx.fillRect(x - rad, y - rad, rad * 2, rad * 0.16);
      }
    }
    // 태양 방향 음영
    var ld = Math.hypot(sx - x, sy - y) || 1;
    var lx = x + (sx - x) / ld * rad * 0.5, ly = y + (sy - y) / ld * rad * 0.5;
    var sh = ctx.createRadialGradient(lx, ly, rad * 0.08, x, y, rad * 1.28);
    sh.addColorStop(0, 'rgba(0,0,10,0)');
    sh.addColorStop(0.58, 'rgba(0,0,10,0.05)');
    sh.addColorStop(0.84, 'rgba(0,0,10,0.58)');
    sh.addColorStop(1, 'rgba(0,0,14,0.92)');
    ctx.fillStyle = sh; ctx.fillRect(x - rad, y - rad, rad * 2, rad * 2);
    if (p.earth) {
      ctx.strokeStyle = 'rgba(130,190,255,0.8)';
      ctx.lineWidth = Math.max(1, rad * 0.07);
      ctx.beginPath(); ctx.arc(x, y, rad - 0.5, 0, TAU); ctx.stroke();
    }
    ctx.restore();
    if (p.ring) drawSmallRing(ctx, p, x, y, rad, t, true);
  }

  function drawSystemView(st, view, t, dt) {
    var ctx = R.ctx;
    var c = cam(view);
    var sys = R.sys;
    if (!sys) return;
    R.screenPicks = [];
    var p0 = proj(c, 0, 0, 0);
    if (!p0) return;
    var cx = p0.x, cy = p0.y;
    // 궤도선
    for (var i = 0; i < sys.planets.length; i++) {
      var pl = sys.planets[i];
      ctx.save();
      ctx.strokeStyle = pl.earth ? 'rgba(150,210,255,0.5)' : 'rgba(120,150,220,0.24)';
      ctx.lineWidth = pl.earth ? 1.4 : 1;
      ctx.beginPath();
      var N = 72, started = false;
      for (var k = 0; k <= N; k++) {
        var a = k / N * TAU;
        var q = proj(c, Math.cos(a) * pl.orbitR, Math.sin(a) * pl.orbitR * Math.sin(pl.incl) * 0.7, Math.sin(a) * pl.orbitR);
        if (!q) continue;
        if (!started) { ctx.moveTo(q.x, q.y); started = true; } else ctx.lineTo(q.x, q.y);
      }
      ctx.stroke();
      ctx.restore();
    }
    // 태양: 코로나·플레어
    var sunW = 0.62;
    var srad = sunW * c.f / p0.z;
    ctx.save();
    ctx.globalCompositeOperation = 'lighter';
    var cg = ctx.createRadialGradient(cx, cy, 0, cx, cy, srad * 5.4);
    cg.addColorStop(0, 'rgba(255,246,220,0.95)');
    cg.addColorStop(0.13, 'rgba(255,206,110,0.72)');
    cg.addColorStop(0.36, 'rgba(255,150,60,0.24)');
    cg.addColorStop(1, 'rgba(255,120,40,0)');
    ctx.fillStyle = cg;
    ctx.beginPath(); ctx.arc(cx, cy, srad * 5.4, 0, TAU); ctx.fill();
    for (var fl = 0; fl < 12; fl++) {
      var fa = fl * 0.524 + t * (0.22 + (fl % 3) * 0.09);
      var fdist = srad * (2.1 + 1.0 * Math.abs(Math.sin(t * 1.7 + fl * 1.3)));
      var fx = cx + Math.cos(fa) * fdist, fy = cy + Math.sin(fa) * fdist * 0.62;
      var fg = ctx.createRadialGradient(fx, fy, 0, fx, fy, srad * 1.05);
      fg.addColorStop(0, 'rgba(255,238,176,0.85)'); fg.addColorStop(0.4, 'rgba(255,150,60,0.4)'); fg.addColorStop(1, 'rgba(255,120,40,0)');
      ctx.fillStyle = fg;
      ctx.beginPath(); ctx.arc(fx, fy, srad * 1.05, 0, TAU); ctx.fill();
    }
    var sg = ctx.createRadialGradient(cx - srad * 0.25, cy - srad * 0.25, srad * 0.08, cx, cy, srad);
    sg.addColorStop(0, '#fffdf2'); sg.addColorStop(0.55, '#ffe18a'); sg.addColorStop(0.86, '#ffb347'); sg.addColorStop(1, '#ff8a2a');
    ctx.fillStyle = sg;
    ctx.beginPath(); ctx.arc(cx, cy, srad, 0, TAU); ctx.fill();
    ctx.globalCompositeOperation = 'source-over';
    ctx.globalAlpha = 0.14;
    for (var sp2 = 0; sp2 < 5; sp2++) {
      var spx = cx + Math.cos(sp2 * 1.7 + t * 0.08) * srad * 0.42, spy = cy + Math.sin(sp2 * 2.1 + t * 0.06) * srad * 0.32;
      ctx.fillStyle = '#b85a10';
      ctx.beginPath(); ctx.ellipse(spx, spy, srad * 0.2, srad * 0.13, sp2 * 1.2, 0, TAU); ctx.fill();
    }
    ctx.restore();
    // 행성들
    var list = [];
    for (var j = 0; j < sys.planets.length; j++) {
      var p = sys.planets[j];
      var a2 = p.orbitA + st.time * p.orbitSpeed * 0.35;
      var X = Math.cos(a2) * p.orbitR, Z = Math.sin(a2) * p.orbitR, Y = Math.sin(a2) * p.orbitR * Math.sin(p.incl) * 0.7;
      var pp = proj(c, X, Y, Z);
      if (pp) list.push({ p: p, pp: pp });
    }
    list.sort(function (a, b) { return b.pp.z - a.pp.z; });
    for (var n = 0; n < list.length; n++) {
      var it = list[n], pl2 = it.p, s = it.pp;
      var R3 = pl2.radius * 0.28;
      var rad = Math.max(2.2, R3 * c.f / s.z);
      drawSystemPlanet2D(ctx, pl2, s.x, s.y, rad, t, cx, cy);
      // 위성
      var moons = pl2.moons || [];
      for (var mi = 0; mi < moons.length; mi++) {
        var md = moons[mi];
        var ma = md.phase + t * md.speed * 0.8;
        var orbR = rad * md.dist * 0.62;
        ctx.save();
        ctx.strokeStyle = 'rgba(160,200,255,0.2)'; ctx.lineWidth = 0.8;
        ctx.beginPath(); ctx.ellipse(s.x, s.y, orbR, Math.max(0.5, orbR * 0.25), 0, 0, TAU); ctx.stroke();
        var mx = s.x + Math.cos(ma) * orbR, my = s.y + Math.sin(ma) * orbR * 0.25;
        var mr = Math.max(1, rad * md.r * 1.5);
        ctx.fillStyle = md.color || '#cfd6e0';
        ctx.beginPath(); ctx.arc(mx, my, mr, 0, TAU); ctx.fill();
        ctx.restore();
      }
      // 이름 라벨
      ctx.save();
      ctx.font = (pl2.earth ? '700 ' : '500 ') + Math.max(9.5, Math.min(12, rad * 0.32)) + 'px Pretendard, sans-serif';
      ctx.textAlign = 'center';
      ctx.fillStyle = pl2.earth ? '#bfe8ff' : 'rgba(214,226,248,0.88)';
      ctx.shadowColor = 'rgba(0,0,0,0.95)'; ctx.shadowBlur = 5;
      var lw = ctx.measureText(pl2.name).width;
      var ly = labelY(s.x, s.y + rad + 6, lw, 13);
      if (ly !== null && view.dist < 30) ctx.fillText(pl2.name, s.x, ly + 10);
      ctx.restore();
      var topSys = null;
      for (var ts = 0; ts < pl2.civs.length; ts++) { var cts = SIM.civ(st, pl2.civs[ts]); if (cts && cts.alive && (!topSys || cts.pop > topSys.pop)) topSys = cts; }
      if (topSys) R.screenPicks.push({ kind: 'civ', id: topSys.id, x: s.x, y: s.y, r: Math.max(20, rad * 1.35) });
      else R.screenPicks.push({ kind: 'planet', id: pl2.id, x: s.x, y: s.y, r: Math.max(20, rad * 1.35) });
    }
  }

  /* ---------- 렌더 ---------- */
  R.render = function (st, view, time, dt) {
    if (!R.ok) return;
    labelRects.length = 0;
    drawBackdrop(view, time);
    if (R.level === 'universe') drawUniverse(st, view, time, dt);
    else if (R.level === 'galaxy') drawGalaxyView(st, view, time, dt);
    else if (R.level === 'system') drawSystemView(st, view, time, dt);
    else if (R.level === 'planet') drawPlanetView(st, view, time, dt);
  };

  /* ---------- 피킹 ---------- */
  R.pick = function (x, y) {
    var best = null, bd = 1e9, bestP = null, bdP = 1e9;
    for (var i = 0; i < R.screenPicks.length; i++) {
      var pk = R.screenPicks[i];
      var d = Math.hypot(pk.x - x, pk.y - y);
      if (d < pk.r) {
        if (pk.kind === 'person') { if (d < bdP) { bdP = d; bestP = pk; } }
        else if (d < bd) { bd = d; best = pk; }
      }
    }
    return bestP || best;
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
  R.setOffsetY = function (px) { R.cyOff = px || 0; };
  R._pb = PB;

  R.invalidateSurface = function () { R.cmap = null; };

  R.dispose = function () { R.ok = false; galSprites = {}; PB.geo = null; PB.img = null; R.cmap = null; };

  g.RC2D = R;
})(window);
