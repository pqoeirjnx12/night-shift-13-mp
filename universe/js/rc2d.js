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
    R._fillKey = null; R._fillGeo = null; R._terrBlur = null;
    RM.sig = ''; RM.row = 0; RM.cm = null;
  };

  /* ---------- 부드러운 지형 셰이딩용 타일 노이즈 텍스처 ---------- */
  var NTW = 256, NT = null, NT2 = null, _RC = [0, 0, 0], E_ = null, PI_ = Math.PI;
  function buildNoiseTex(seed) {
    var S = NTW, arr = new Float32Array(S * S);
    var specs = [[8, 0.44], [16, 0.28], [32, 0.18], [64, 0.10]];
    var rng = U.mulberry32(seed);
    var oct = [];
    for (var o = 0; o < specs.length; o++) {
      var per = specs[o][0], lat = new Float32Array(per * per);
      for (var i = 0; i < per * per; i++) lat[i] = rng();
      oct.push({ p: per, a: specs[o][1], lat: lat });
    }
    var mn = 9, mx = -9;
    for (var y = 0; y < S; y++) {
      for (var x = 0; x < S; x++) {
        var v = 0;
        for (var k = 0; k < oct.length; k++) {
          var q = oct[k], pp = q.p;
          var fx = (x / S) * pp, fy = (y / S) * pp;
          var x0 = Math.floor(fx), y0 = Math.floor(fy);
          var tx = U.smooth(fx - x0), ty = U.smooth(fy - y0);
          x0 = ((x0 % pp) + pp) % pp; y0 = ((y0 % pp) + pp) % pp;
          var x1 = (x0 + 1) % pp, y1 = (y0 + 1) % pp;
          var a = q.lat[y0 * pp + x0], b = q.lat[y0 * pp + x1], c = q.lat[y1 * pp + x0], d = q.lat[y1 * pp + x1];
          var ab = a + (b - a) * tx, cd = c + (d - c) * tx;
          v += q.a * (ab + (cd - ab) * ty);
        }
        arr[y * S + x] = v;
        if (v < mn) mn = v; if (v > mx) mx = v;
      }
    }
    var sc = 1 / Math.max(0.0001, mx - mn);
    for (var j = 0; j < arr.length; j++) arr[j] = (arr[j] - mn) * sc;
    return arr;
  }
  function ensureNoise() { if (!NT) { NT = buildNoiseTex(1337); NT2 = buildNoiseTex(90210); } }
  function sampleN(arr, u, v) {
    var x0 = Math.floor(u), y0 = Math.floor(v);
    var fx = u - x0, fy = v - y0;
    x0 &= 255; y0 &= 255; var x1 = (x0 + 1) & 255, y1 = (y0 + 1) & 255;
    var a = arr[y0 * 256 + x0], b = arr[y0 * 256 + x1], c = arr[y1 * 256 + x0], d = arr[y1 * 256 + x1];
    var ab = a + (b - a) * fx, cd = c + (d - c) * fx;
    return ab + (cd - ab) * fy;
  }
  function rampAt(layers, t) {
    var s = U.sat(t) * (layers.length - 1);
    var i = Math.floor(s); if (i >= layers.length - 1) i = layers.length - 2;
    var f = s - i, a = layers[i], b = layers[i + 1];
    _RC[0] = a[0] + (b[0] - a[0]) * f; _RC[1] = a[1] + (b[1] - a[1]) * f; _RC[2] = a[2] + (b[2] - a[2]) * f;
    return _RC;
  }
  function earthCols() {
    if (E_) return E_;
    var raw = DATA.EARTH_PALETTE.map(U.hexC);
    E_ = { deep: raw[0], sea: raw[1], shallow: raw[2], sand: raw[3], grass: raw[4], forest: raw[5], grass2: raw[6], rock: raw[7], rock2: raw[8], snow: raw[9], sandL: [234, 218, 166] };
    return E_;
  }

  /* ---------- 영토 색조 (부드럽게 번진 반투명 안개) ---------- */
  function ensureTerrBlur(st, p) {
    var T = p.terr;
    if (!T || !T._land) return null;
    var ver = (T.version || 0) + '_' + (st.idc || 0) + '_' + (p.id || 0);
    if (R._terrBlur && R._terrBlur.ver === ver) return R._terrBlur;
    var W = T.w, H = T.h, n = W * H;
    var cols = {}, cR = new Float32Array(n), cG = new Float32Array(n), cB = new Float32Array(n), cA = new Float32Array(n);
    for (var i = 0; i < n; i++) {
      var o = T.owner[i]; if (!o) continue;
      var c = cols[o];
      if (c === undefined) {
        var cv = st ? SIM.civ(st, o) : null;
        c = (cv && cv.alive) ? U.hexC(cv.color || '#8fd8ff') : null;
        cols[o] = c || [0, 0, 0];
      }
      cR[i] = c[0]; cG[i] = c[1]; cB[i] = c[2]; cA[i] = 1;
    }
    for (var pass = 0; pass < 2; pass++) {
      var nR = new Float32Array(n), nG = new Float32Array(n), nB = new Float32Array(n), nA = new Float32Array(n);
      for (var y = 0; y < H; y++) {
        for (var x = 0; x < W; x++) {
          var sr = 0, sg = 0, sb = 0, sa = 0;
          for (var dy = -1; dy <= 1; dy++) {
            var yy = y + dy; if (yy < 0 || yy >= H) continue;
            for (var dx = -1; dx <= 1; dx++) {
              var xx = ((x + dx) % W + W) % W, j = yy * W + xx;
              sr += cR[j] * cA[j]; sg += cG[j] * cA[j]; sb += cB[j] * cA[j]; sa += cA[j];
            }
          }
          var idx = y * W + x;
          if (sa > 0.001) { nR[idx] = sr / sa; nG[idx] = sg / sa; nB[idx] = sb / sa; nA[idx] = Math.min(1, sa / 7); }
        }
      }
      cR = nR; cG = nG; cB = nB; cA = nA;
    }
    R._terrBlur = { ver: ver, w: W, h: H, r: cR, g: cG, b: cB, a: cA };
    return R._terrBlur;
  }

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
    var u = new Float32Array(N), v = new Int16Array(N), vf = new Float32Array(N), sh = new Float32Array(N),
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
        var vr = (0.5 - lat / Math.PI) * CH;
        v[i] = U.clamp(Math.round(vr), 0, CH - 1);
        vf[i] = vr;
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
      W: W, H: H, w: w, h: h, x0: x0, y0: y0, u: u, v: v, vf: vf, sh: sh, ni: ni, nz: nz, ins: ins,
      dist: d, pitch: pitch, silR: silR, f: f, cy0: (R.cyOff || 0)
    };
  }

  /* ---------- v13: 바위 행성 색상 맵(적도 좌표계) ----------
     기존엔 행성을 돌릴 때마다 화면 픽셀 전부(수만~수십만 픽셀)에 노이즈·지형 셰이딩을 다시 계산해
     한 프레임에 100ms 이상이 걸렸다(폰에서는 회전이 아예 안 되는 것처럼 느껴짐).
     행성 색은 회전과 무관하므로 적도 좌표 색상 맵을 한 번 만들어 두고(프레임당 예산만큼 나눠 빌드),
     매 프레임은 가스 행성처럼 싼 조회만 한다. */
  var RCW = 512, RCH = 256;
  var RM = { sig: '', cm: null, row: 0, c: null };
  function rockMapSig(st, p, surf) {
    // surf.lv·st.idc 는 수시로 올라가므로 서명에 넣지 않는다(지형·영토가 실제로 바뀔 때만 다시 굽는다)
    return p.id + '_' + (p.edits ? p.edits.length : 0) + '_' + ((p.terr && p.terr.version) || 0) + '_' + p.sea + '_' + p.typeId + '_' + (p.earth ? 1 : 0);
  }
  function ensureRockMap(st, p, surf, tdef, budgetMs) {
    var sig = rockMapSig(st, p, surf);
    if (RM.sig !== sig) {
      RM.sig = sig; RM.cm = new Uint8ClampedArray(RCW * RCH * 4); RM.row = 0;
      RM.c = { sw: surf.w, sh: surf.h, hc: surf.hgt, vc: surf.v, sea: p.sea, isE: !!p.earth, E: p.earth ? earthCols() : null, layers: (p.earth ? DATA.EARTH_PALETTE : (tdef.layers || [])).map(U.hexC) };
      ensureNoise();
    }
    if (RM.row >= RCH) return RM.cm;
    var t0 = performance.now();
    var c = RM.c, cm = RM.cm, sw = c.sw, shh = c.sh, hc = c.hc, vc = c.vc, sea = c.sea, isE = c.isE, E = c.E, layers = c.layers;
    while (RM.row < RCH) {
      var ys = RM.row, ye = Math.min(RCH, RM.row + 4);
      for (var my = ys; my < ye; my++) {
        var vrF = (my + 0.5) / RCH * CH;
        var latP = (0.5 - vrF / CH) * PI_;
        var fy = (vrF / CH) * shh;
        var y0 = fy | 0; if (y0 < 0) y0 = 0; else if (y0 > shh - 2) y0 = shh - 2;
        var tyy = fy - y0; if (tyy < 0) tyy = 0; else if (tyy > 1) tyy = 1;
        var y1 = y0 + 1;
        var nty = (vrF / CH) * 128 + 512;
        for (var mx = 0; mx < RCW; mx++) {
          var lon = ((mx + 0.5) / RCW) * TAU - PI_;
          var fx = ((mx + 0.5) / RCW) * sw;
          var x0 = Math.floor(fx), txx = fx - x0;
          x0 = x0 % sw; if (x0 < 0) x0 += sw;
          var x1 = x0 + 1; if (x1 >= sw) x1 = 0;
          var i00 = y0 * sw + x0, i10 = y0 * sw + x1, i01 = y1 * sw + x0, i11 = y1 * sw + x1;
          var tqb = 0;
          var ntx = ((lon + PI_) / TAU) * 256;
          var nA = sampleN(NT, ntx, nty);
          var nB = sampleN(NT2, ntx, nty);
          var nM = sampleN(NT, ntx * 4, nty * 4);
          var nF = sampleN(NT2, ntx * 16, nty * 16);
          var cr, cg, cb;
        var h00 = hc[i00], h10 = hc[i10], h01 = hc[i01], h11 = hc[i11];
        var txs = txx * txx * (3 - 2 * txx), tys = tyy * tyy * (3 - 2 * tyy);
        var hA = h00 + (h10 - h00) * txs, hB = h01 + (h11 - h01) * txs;
        var h = hA + (hB - hA) * tys;
        var v00 = vc[i00], v10 = vc[i10], v01 = vc[i01], v11 = vc[i11];
        var vA = v00 + (v10 - v00) * txs, vB2 = v01 + (v11 - v01) * txs;
        var veg = vA + (vB2 - vA) * tys;
        // 이음매 없는 다중 스케일 노이즈
        var ntx = ((lon + PI_) / TAU) * 256;
        var nty = (vrF / CH) * 128 + 512;
        var nA = sampleN(NT, ntx, nty);
        var nB = sampleN(NT2, ntx, nty);
        var nM = sampleN(NT, ntx * 4, nty * 4);
        var nF = sampleN(NT2, ntx * 16, nty * 16);
        var cr, cg, cb;
        var latP = (0.5 - vrF / CH) * PI_;
        // 해안선을 자연스럽게 흔드는 다중 스케일 디테일 (격자 계단 제거)
        var hd = h + (nM - 0.5) * 0.011 + (nF - 0.5) * 0.005;
        if (hd < sea) {
          // ----- 바다 -----
          var depth = U.sat((sea - hd) / Math.max(0.05, sea));
          if (isE) {
            var d1 = U.sat(depth * 1.7);
            cr = E.shallow[0] + (E.sea[0] - E.shallow[0]) * d1;
            cg = E.shallow[1] + (E.sea[1] - E.shallow[1]) * d1;
            cb = E.shallow[2] + (E.sea[2] - E.shallow[2]) * d1;
            var d2 = U.sat((depth - 0.22) / 0.62);
            cr += (E.deep[0] - cr) * d2; cg += (E.deep[1] - cg) * d2; cb += (E.deep[2] - cb) * d2;
          } else {
            rampAt(layers, depth * 0.30);
            cr = _RC[0]; cg = _RC[1]; cb = _RC[2];
          }
          // 연안 얕은 물빛
          var shelf = 1 - U.sat((sea - hd) / 0.028);
          cr += (92 - cr) * shelf * 0.28; cg += (196 - cg) * shelf * 0.28; cb += (208 - cb) * shelf * 0.28;
          // 물결 반짝임 (느리게 애니메이션)
          var wv = Math.sin(lon * 150 + latP * 120 + nM * 11.0 + tqb * 1.3) * 0.5 +
            Math.sin(latP * 210 - lon * 90 + nF * 13.0 - tqb * 1.9 + nB * 5.0) * 0.5;
          var glint = U.sat((wv + nF * 0.5 - 0.86) / 0.26) * 0.60;
          cr += 70 * glint; cg += 90 * glint; cb += 110 * glint;
          // 해안 포말선
          var cf = 1 - U.sat((sea - hd) / (0.0035 + nB * 0.004));
          var foam = U.sat((cf * (0.55 + nF * 0.75) - 0.45) / 0.3);
          cr += (232 - cr) * foam * 0.60; cg += (246 - cg) * foam * 0.60; cb += (255 - cb) * foam * 0.60;
        } else {
          // ----- 육지 -----
          var m = (hd - sea) / Math.max(0.001, 1 - sea);
          if (isE) {
            var dry = 1 - U.sat((veg + (nA - 0.5) * 0.22 - 0.10) / 0.5);
            var vg = U.sat((veg + (nM - 0.5) * 0.18 - 0.18) / 0.62);
            cr = E.grass[0] + (E.forest[0] - E.grass[0]) * vg;
            cg = E.grass[1] + (E.forest[1] - E.grass[1]) * vg;
            cb = E.grass[2] + (E.forest[2] - E.grass[2]) * vg;
            var clump = U.sat((nM * 0.6 + nF * 0.4 - 0.50) / 0.28) * (1 - dry);
            cr += (E.grass2[0] - cr) * clump * 0.55; cg += (E.grass2[1] - cg) * clump * 0.55; cb += (E.grass2[2] - cb) * clump * 0.55;
            cr += (E.sand[0] - cr) * dry * 0.76; cg += (E.sand[1] - cg) * dry * 0.76; cb += (E.sand[2] - cb) * dry * 0.76;
            // 산악 암석
            var rk = U.sat((m + (nB - 0.5) * 0.14 - 0.40) / 0.24);
            if (rk > 0) {
              var rr2 = U.sat((m - 0.55 + (nM - 0.5) * 0.10) / 0.20);
              var rkr = E.rock[0] + (E.rock2[0] - E.rock[0]) * rr2;
              var rkg = E.rock[1] + (E.rock2[1] - E.rock[1]) * rr2;
              var rkb = E.rock[2] + (E.rock2[2] - E.rock[2]) * rr2;
              cr += (rkr - cr) * rk * 0.86; cg += (rkg - cg) * rk * 0.86; cb += (rkb - cb) * rk * 0.86;
            }
            // 설선·만년설
            var sn = U.sat((m + (nA - 0.5) * 0.10 - 0.66) / 0.10);
            if (sn > 0) { cr += (E.snow[0] - cr) * sn; cg += (E.snow[1] - cg) * sn; cb += (E.snow[2] - cb) * sn; }
            // 해변 모래
            if (sea > 0.001) {
              var bch = 1 - U.sat((hd - sea - (0.004 + nA * 0.012)) / 0.022);
              if (bch > 0) {
                cr += (E.sandL[0] - cr) * bch * 0.88; cg += (E.sandL[1] - cg) * bch * 0.88; cb += (E.sandL[2] - cb) * bch * 0.88;
              }
            }
            // 극지 빙상
            var ice = U.sat((Math.abs(latP) - 1.10 + (nA - 0.5) * 0.12) / 0.16);
            if (ice > 0) { cr += (228 - cr) * ice * 0.95; cg += (240 - cg) * ice * 0.95; cb += (252 - cb) * ice * 0.95; }
          } else {
            var tt = 0.30 + Math.pow(U.sat(m), 0.45) * 0.70 + (veg - 0.5) * 0.05;
            rampAt(layers, tt);
            cr = _RC[0]; cg = _RC[1]; cb = _RC[2];
            var vg2 = U.sat((hd - sea) / 0.05) * veg;
            rampAt(layers, 0.40 + veg * 0.26);
            var mixv = vg2 * 0.62;
            cr += (_RC[0] - cr) * mixv; cg += (_RC[1] - cg) * mixv; cb += (_RC[2] - cb) * mixv;
            var bch2 = 1 - U.sat((hd - sea - (0.004 + nA * 0.010)) / 0.03);
            if (bch2 > 0 && sea > 0.001) { cr += (226 - cr) * bch2 * 0.55; cg += (208 - cg) * bch2 * 0.55; cb += (166 - cb) * bch2 * 0.55; }
            var sn2 = U.sat((m + (nA - 0.5) * 0.10 - 0.70) / 0.12);
            if (sn2 > 0) { cr += (238 - cr) * sn2 * 0.9; cg += (242 - cg) * sn2 * 0.9; cb += (248 - cb) * sn2 * 0.9; }
          }
          // 풀결·바위결 미세 입자
          var grain = 1 + (nF - 0.5) * 0.20 + (nM - 0.5) * 0.10;
          cr *= grain; cg *= grain; cb *= grain;
          // 등고선
          if (isE) {
            var cbnd = m * 34 + nA * 0.35;
            var cfr = Math.abs(cbnd - Math.round(cbnd));
            var cln = 1 - U.sat(cfr / 0.055);
            if (cln > 0) { cr *= 1 - cln * 0.13; cg *= 1 - cln * 0.13; cb *= 1 - cln * 0.13; }
          }
          // 기복 음영: 부드러운 노이즈 미세 음영 + 완만한 지형 경사 (격자 블록 없음)
          var dhx = (h10 - h00) + ((h11 - h01) - (h10 - h00)) * tyy;
          var dhy = (h01 - h00) + ((h11 - h10) - (h01 - h00)) * txx;
          var nMs = sampleN(NT, ntx + 9, nty + 6);
          var nFs = sampleN(NT2, ntx * 16 + 48, nty * 16 + 30);
          var lit = (dhx * 0.95 + dhy * 0.72) * 4.5 + (nMs - nM) * 3.2 + (nFs - nF) * 1.4;
          lit = lit < -0.17 ? -0.17 : (lit > 0.18 ? 0.18 : lit);
          var lk = 1 + lit * U.sat((hd - sea) / 0.025);
          cr *= lk; cg *= lk; cb *= lk;
        }
          var mo = (my * RCW + mx) * 4;
          cm[mo] = cr; cm[mo + 1] = cg; cm[mo + 2] = cb; cm[mo + 3] = 255;
        }
      }
      RM.row = ye;
      if (performance.now() - t0 > budgetMs) break;
    }
    return RM.row >= RCH ? RM.cm : null;
  }

  function drawPlanetSphere(st, p, view, t) {
    var surf = R.surf;
    var tdef = DATA.TYPE_BY_ID[p.typeId] || DATA.PLANET_TYPES[0];
    if (tdef.gas && (!R.cmap || surf.cmapLv !== surf.lv || R.cmapDirty)) {
      R.cmap = buildCmap(p, surf, st);
      surf.cmapLv = surf.lv;
      R.cmapDirty = false;
    }
    var c = cam(view);
    var f = c.f, d = view.dist;
    var silR = f / Math.sqrt(Math.max(0.2, d * d - 1));
    var cx = R.w / 2, cy = R.h / 2 + (R.cyOff || 0);
    var pitch = U.clamp(view.pitch, -1.2, 1.2);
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

    // 픽셀 채우기: 가스 행성은 색상 맵, 그 외에는 부드러운 프로시저럴 셰이딩(모자이크 없음)
    var data = PB.data, ins = g.ins, uu = g.u, vv = g.v, ssh = g.sh, nni = g.ni;
    var spin = view.spin || 0;
    var N = g.w * g.h;
    var rockCm = tdef.gas ? null : ensureRockMap(st, p, surf, tdef, 5);
    var fillKey = Math.round(spin * 6000) + '|' + (rockCm ? 'rm' : Math.floor(t * 7)) + '|' + (surf.lv || 0) + '|' + (p.terr ? p.terr.version : 0) + '|' + (st.idc || 0);
    if (R._fillGeo === g && R._fillKey === fillKey) {
      // 같은 회전·지형이면 캐시된 픽셀 재사용
    } else if (rockCm) {
      // v13: 미리 구워둔 적도 좌표 색상 맵 조회 (매 회전마다 픽셀 셰이더를 다시 돌리던 비용 제거)
      var rcm = rockCm;
      var rSpinU = (spin / TAU) * CW;
      var rsw = surf.w, rsh = surf.h, rlc = surf.light, rvfa = g.vf;
      var rTerrB = (p.terr && p.terr._land && p.terr.claimed) ? ensureTerrBlur(st, p) : null;
      var rTFade = U.clamp((d - 1.12) / 0.55, 0, 1) * 0.38;
      var rTw = rTerrB ? rTerrB.w : 0, rTh = rTerrB ? rTerrB.h : 0;
      var rUseTerr = !!(rTerrB && rTFade > 0.01);
      for (var ri2 = 0; ri2 < N; ri2++) {
        var ro = ri2 * 4;
        if (!ins[ri2]) { data[ro + 3] = 0; continue; }
        var ru = uu[ri2] - rSpinU;
        ru = ru - CW * Math.floor(ru / CW);
        var rui = ((ru / CW) * RCW) | 0; if (rui >= RCW) rui = RCW - 1; if (rui < 0) rui = 0;
        var rvi = ((vv[ri2] * RCH / CH) | 0); if (rvi >= RCH) rvi = RCH - 1; if (rvi < 0) rvi = 0;
        var rci = (rvi * RCW + rui) * 4;
        var rcr = rcm[rci], rcg = rcm[rci + 1], rcb = rcm[rci + 2];
        var rvf = rvfa ? rvfa[ri2] : (vv[ri2] + 0.5);
        if (rUseTerr) {
          var rtxf = (ru / CW) * rTw;
          var rtx0 = Math.floor(rtxf), rtfx = rtxf - rtx0;
          rtx0 = ((rtx0 % rTw) + rTw) % rTw; var rtx1 = rtx0 + 1; if (rtx1 >= rTw) rtx1 = 0;
          var rtyf = (rvf / CH) * rTh;
          var rty0 = rtyf | 0; if (rty0 < 0) rty0 = 0; else if (rty0 > rTh - 2) rty0 = rTh - 2;
          var rtfy = rtyf - rty0; if (rtfy < 0) rtfy = 0; else if (rtfy > 1) rtfy = 1;
          var rty1 = rty0 + 1;
          var rj00 = rty0 * rTw + rtx0, rj10 = rty0 * rTw + rtx1, rj01 = rty1 * rTw + rtx0, rj11 = rty1 * rTw + rtx1;
          var rta = rTerrB.a;
          var raA = rta[rj00] + (rta[rj10] - rta[rj00]) * rtfx, raB = rta[rj01] + (rta[rj11] - rta[rj01]) * rtfx;
          var raa = (raA + (raB - raA) * rtfy) * rTFade;
          if (raa > 0.004) {
            var rtr = rTerrB.r, rtg = rTerrB.g, rtb = rTerrB.b;
            var rr1 = rtr[rj00] + (rtr[rj10] - rtr[rj00]) * rtfx, rr2b = rtr[rj01] + (rtr[rj11] - rtr[rj01]) * rtfx;
            var rg1 = rtg[rj00] + (rtg[rj10] - rtg[rj00]) * rtfx, rg2b = rtg[rj01] + (rtg[rj11] - rtg[rj01]) * rtfx;
            var rb1 = rtb[rj00] + (rtb[rj10] - rtb[rj00]) * rtfx, rb2b = rtb[rj01] + (rtb[rj11] - rtb[rj01]) * rtfx;
            rcr += ((rr1 + (rr2b - rr1) * rtfy) - rcr) * raa;
            rcg += ((rg1 + (rg2b - rg1) * rtfy) - rcg) * raa;
            rcb += ((rb1 + (rb2b - rb1) * rtfy) - rcb) * raa;
          }
        }
        var rsh2 = ssh[ri2], rni2 = nni[ri2];
        var rr3 = rcr * rsh2 + 15 * (1 - rsh2);
        var rg3 = rcg * rsh2 + 20 * (1 - rsh2);
        var rb3 = rcb * rsh2 + 32 * (1 - rsh2);
        // 도시 불빛 (가장 가까운 격자값으로 싼 조회)
        var rlx = ((ru / CW) * rsw) | 0; if (rlx >= rsw) rlx = rsw - 1;
        var rly = ((rvf / CH) * rsh) | 0; if (rly < 0) rly = 0; else if (rly > rsh - 1) rly = rsh - 1;
        var rli = rlc[rly * rsw + rlx];
        if (rli > 2) {
          var radd = (rli < 200 ? rli : 200) * rni2 * 0.95;
          rr3 += radd; rg3 += radd * 0.80; rb3 += radd * 0.42;
        }
        data[ro] = rr3; data[ro + 1] = rg3; data[ro + 2] = rb3; data[ro + 3] = 255;
      }
      PB.ctx.putImageData(PB.img, g.x0, g.y0);
      R._fillGeo = g; R._fillKey = fillKey;
    } else if (tdef.gas) {
      var cm = R.cmap;
      var spinU = (spin / TAU) * CW;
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
        if (li) {
          var add = (li < 200 ? li : 200) * ni * 0.95;
          r += add; gg2 += add * 0.80; bb2 += add * 0.42;
        }
        data[o] = r; data[o + 1] = gg2; data[o + 2] = bb2; data[o + 3] = 255;
      }
      PB.ctx.putImageData(PB.img, g.x0, g.y0);
      R._fillGeo = g; R._fillKey = fillKey;
    } else {
      ensureNoise();
      var sw = surf.w, shh = surf.h, hc = surf.hgt, vc = surf.v, lc = surf.light;
      var vfa = g.vf;
      var sea = p.sea, isE = !!p.earth, E = isE ? earthCols() : null;
      var layers = (isE ? DATA.EARTH_PALETTE : tdef.layers).map(U.hexC);
      var terrB = (p.terr && p.terr._land && p.terr.claimed) ? ensureTerrBlur(st, p) : null;
      var tFade = U.clamp((d - 1.12) / 0.55, 0, 1) * 0.38;
      var twT = terrB ? terrB.w : 0, thT = terrB ? terrB.h : 0;
      var useTerr = !!(terrB && tFade > 0.01);
      var tqb = Math.floor(t * 7) / 7;
      for (var i = 0; i < N; i++) {
        var o = i * 4;
        if (!ins[i]) { data[o + 3] = 0; continue; }
        var lon = (uu[i] / CW) * TAU - PI_ - spin;
        var vrF = vfa ? vfa[i] : (vv[i] + 0.5);
        // 고도·습도 이중선형 샘플 (격자 512x256)
        var fx = ((lon + PI_) / TAU) * sw;
        var x0 = Math.floor(fx), txx = fx - x0;
        x0 = x0 % sw; if (x0 < 0) x0 += sw;
        var x1 = x0 + 1; if (x1 >= sw) x1 = 0;
        var fy = (vrF / CH) * shh;
        var y0 = fy | 0; if (y0 < 0) y0 = 0; else if (y0 > shh - 2) y0 = shh - 2;
        var tyy = fy - y0; if (tyy < 0) tyy = 0; else if (tyy > 1) tyy = 1;
        var y1 = y0 + 1;
        var i00 = y0 * sw + x0, i10 = y0 * sw + x1, i01 = y1 * sw + x0, i11 = y1 * sw + x1;
        var h00 = hc[i00], h10 = hc[i10], h01 = hc[i01], h11 = hc[i11];
        var txs = txx * txx * (3 - 2 * txx), tys = tyy * tyy * (3 - 2 * tyy);
        var hA = h00 + (h10 - h00) * txs, hB = h01 + (h11 - h01) * txs;
        var h = hA + (hB - hA) * tys;
        var v00 = vc[i00], v10 = vc[i10], v01 = vc[i01], v11 = vc[i11];
        var vA = v00 + (v10 - v00) * txs, vB2 = v01 + (v11 - v01) * txs;
        var veg = vA + (vB2 - vA) * tys;
        // 이음매 없는 다중 스케일 노이즈
        var ntx = ((lon + PI_) / TAU) * 256;
        var nty = (vrF / CH) * 128 + 512;
        var nA = sampleN(NT, ntx, nty);
        var nB = sampleN(NT2, ntx, nty);
        var nM = sampleN(NT, ntx * 4, nty * 4);
        var nF = sampleN(NT2, ntx * 16, nty * 16);
        var cr, cg, cb;
        var latP = (0.5 - vrF / CH) * PI_;
        // 해안선을 자연스럽게 흔드는 다중 스케일 디테일 (격자 계단 제거)
        var hd = h + (nM - 0.5) * 0.011 + (nF - 0.5) * 0.005;
        if (hd < sea) {
          // ----- 바다 -----
          var depth = U.sat((sea - hd) / Math.max(0.05, sea));
          if (isE) {
            var d1 = U.sat(depth * 1.7);
            cr = E.shallow[0] + (E.sea[0] - E.shallow[0]) * d1;
            cg = E.shallow[1] + (E.sea[1] - E.shallow[1]) * d1;
            cb = E.shallow[2] + (E.sea[2] - E.shallow[2]) * d1;
            var d2 = U.sat((depth - 0.22) / 0.62);
            cr += (E.deep[0] - cr) * d2; cg += (E.deep[1] - cg) * d2; cb += (E.deep[2] - cb) * d2;
          } else {
            rampAt(layers, depth * 0.30);
            cr = _RC[0]; cg = _RC[1]; cb = _RC[2];
          }
          // 연안 얕은 물빛
          var shelf = 1 - U.sat((sea - hd) / 0.028);
          cr += (92 - cr) * shelf * 0.28; cg += (196 - cg) * shelf * 0.28; cb += (208 - cb) * shelf * 0.28;
          // 물결 반짝임 (느리게 애니메이션)
          var wv = Math.sin(lon * 150 + latP * 120 + nM * 11.0 + tqb * 1.3) * 0.5 +
            Math.sin(latP * 210 - lon * 90 + nF * 13.0 - tqb * 1.9 + nB * 5.0) * 0.5;
          var glint = U.sat((wv + nF * 0.5 - 0.86) / 0.26) * 0.60;
          cr += 70 * glint; cg += 90 * glint; cb += 110 * glint;
          // 해안 포말선
          var cf = 1 - U.sat((sea - hd) / (0.0035 + nB * 0.004));
          var foam = U.sat((cf * (0.55 + nF * 0.75) - 0.45) / 0.3);
          cr += (232 - cr) * foam * 0.60; cg += (246 - cg) * foam * 0.60; cb += (255 - cb) * foam * 0.60;
        } else {
          // ----- 육지 -----
          var m = (hd - sea) / Math.max(0.001, 1 - sea);
          if (isE) {
            var dry = 1 - U.sat((veg + (nA - 0.5) * 0.22 - 0.10) / 0.5);
            var vg = U.sat((veg + (nM - 0.5) * 0.18 - 0.18) / 0.62);
            cr = E.grass[0] + (E.forest[0] - E.grass[0]) * vg;
            cg = E.grass[1] + (E.forest[1] - E.grass[1]) * vg;
            cb = E.grass[2] + (E.forest[2] - E.grass[2]) * vg;
            var clump = U.sat((nM * 0.6 + nF * 0.4 - 0.50) / 0.28) * (1 - dry);
            cr += (E.grass2[0] - cr) * clump * 0.55; cg += (E.grass2[1] - cg) * clump * 0.55; cb += (E.grass2[2] - cb) * clump * 0.55;
            cr += (E.sand[0] - cr) * dry * 0.76; cg += (E.sand[1] - cg) * dry * 0.76; cb += (E.sand[2] - cb) * dry * 0.76;
            // 산악 암석
            var rk = U.sat((m + (nB - 0.5) * 0.14 - 0.40) / 0.24);
            if (rk > 0) {
              var rr2 = U.sat((m - 0.55 + (nM - 0.5) * 0.10) / 0.20);
              var rkr = E.rock[0] + (E.rock2[0] - E.rock[0]) * rr2;
              var rkg = E.rock[1] + (E.rock2[1] - E.rock[1]) * rr2;
              var rkb = E.rock[2] + (E.rock2[2] - E.rock[2]) * rr2;
              cr += (rkr - cr) * rk * 0.86; cg += (rkg - cg) * rk * 0.86; cb += (rkb - cb) * rk * 0.86;
            }
            // 설선·만년설
            var sn = U.sat((m + (nA - 0.5) * 0.10 - 0.66) / 0.10);
            if (sn > 0) { cr += (E.snow[0] - cr) * sn; cg += (E.snow[1] - cg) * sn; cb += (E.snow[2] - cb) * sn; }
            // 해변 모래
            if (sea > 0.001) {
              var bch = 1 - U.sat((hd - sea - (0.004 + nA * 0.012)) / 0.022);
              if (bch > 0) {
                cr += (E.sandL[0] - cr) * bch * 0.88; cg += (E.sandL[1] - cg) * bch * 0.88; cb += (E.sandL[2] - cb) * bch * 0.88;
              }
            }
            // 극지 빙상
            var ice = U.sat((Math.abs(latP) - 1.10 + (nA - 0.5) * 0.12) / 0.16);
            if (ice > 0) { cr += (228 - cr) * ice * 0.95; cg += (240 - cg) * ice * 0.95; cb += (252 - cb) * ice * 0.95; }
          } else {
            var tt = 0.30 + Math.pow(U.sat(m), 0.45) * 0.70 + (veg - 0.5) * 0.05;
            rampAt(layers, tt);
            cr = _RC[0]; cg = _RC[1]; cb = _RC[2];
            var vg2 = U.sat((hd - sea) / 0.05) * veg;
            rampAt(layers, 0.40 + veg * 0.26);
            var mixv = vg2 * 0.62;
            cr += (_RC[0] - cr) * mixv; cg += (_RC[1] - cg) * mixv; cb += (_RC[2] - cb) * mixv;
            var bch2 = 1 - U.sat((hd - sea - (0.004 + nA * 0.010)) / 0.03);
            if (bch2 > 0 && sea > 0.001) { cr += (226 - cr) * bch2 * 0.55; cg += (208 - cg) * bch2 * 0.55; cb += (166 - cb) * bch2 * 0.55; }
            var sn2 = U.sat((m + (nA - 0.5) * 0.10 - 0.70) / 0.12);
            if (sn2 > 0) { cr += (238 - cr) * sn2 * 0.9; cg += (242 - cg) * sn2 * 0.9; cb += (248 - cb) * sn2 * 0.9; }
          }
          // 풀결·바위결 미세 입자
          var grain = 1 + (nF - 0.5) * 0.20 + (nM - 0.5) * 0.10;
          cr *= grain; cg *= grain; cb *= grain;
          // 등고선
          if (isE) {
            var cbnd = m * 34 + nA * 0.35;
            var cfr = Math.abs(cbnd - Math.round(cbnd));
            var cln = 1 - U.sat(cfr / 0.055);
            if (cln > 0) { cr *= 1 - cln * 0.13; cg *= 1 - cln * 0.13; cb *= 1 - cln * 0.13; }
          }
          // 기복 음영: 부드러운 노이즈 미세 음영 + 완만한 지형 경사 (격자 블록 없음)
          var dhx = (h10 - h00) + ((h11 - h01) - (h10 - h00)) * tyy;
          var dhy = (h01 - h00) + ((h11 - h10) - (h01 - h00)) * txx;
          var nMs = sampleN(NT, ntx + 9, nty + 6);
          var nFs = sampleN(NT2, ntx * 16 + 48, nty * 16 + 30);
          var lit = (dhx * 0.95 + dhy * 0.72) * 4.5 + (nMs - nM) * 3.2 + (nFs - nF) * 1.4;
          lit = lit < -0.17 ? -0.17 : (lit > 0.18 ? 0.18 : lit);
          var lk = 1 + lit * U.sat((hd - sea) / 0.025);
          cr *= lk; cg *= lk; cb *= lk;
        }
        // 영토 색조: 부드럽게 번진 반투명 안개 (근접하면 사라짐)
        if (useTerr) {
          var txf = ((lon + PI_) / TAU) * twT;
          var tx0 = Math.floor(txf), tfx = txf - tx0;
          tx0 = ((tx0 % twT) + twT) % twT; var tx1 = tx0 + 1; if (tx1 >= twT) tx1 = 0;
          var tyf = (vrF / CH) * thT;
          var ty0 = tyf | 0; if (ty0 < 0) ty0 = 0; else if (ty0 > thT - 2) ty0 = thT - 2;
          var tfy = tyf - ty0; if (tfy < 0) tfy = 0; else if (tfy > 1) tfy = 1;
          var ty1 = ty0 + 1;
          var j00 = ty0 * twT + tx0, j10 = ty0 * twT + tx1, j01 = ty1 * twT + tx0, j11 = ty1 * twT + tx1;
          var tA = terrB.a;
          var aA = tA[j00] + (tA[j10] - tA[j00]) * tfx, aB = tA[j01] + (tA[j11] - tA[j01]) * tfx;
          var aa = (aA + (aB - aA) * tfy) * tFade;
          if (aa > 0.004) {
            var tR2 = terrB.r, tG2 = terrB.g, tB2 = terrB.b;
            var rA2 = tR2[j00] + (tR2[j10] - tR2[j00]) * tfx, rB2 = tR2[j01] + (tR2[j11] - tR2[j01]) * tfx;
            var gA2 = tG2[j00] + (tG2[j10] - tG2[j00]) * tfx, gB2 = tG2[j01] + (tG2[j11] - tG2[j01]) * tfx;
            var bA2 = tB2[j00] + (tB2[j10] - tB2[j00]) * tfx, bB2 = tB2[j01] + (tB2[j11] - tB2[j01]) * tfx;
            cr += ((rA2 + (rB2 - rA2) * tfy) - cr) * aa;
            cg += ((gA2 + (gB2 - gA2) * tfy) - cg) * aa;
            cb += ((bA2 + (bB2 - bA2) * tfy) - cb) * aa;
          }
        }
        var shd = ssh[i], nii = nni[i];
        var r = cr * shd + 15 * (1 - shd);
        var gg2 = cg * shd + 20 * (1 - shd);
        var bb2 = cb * shd + 32 * (1 - shd);
        // 도시 불빛
        var lA = lc[i00] + (lc[i10] - lc[i00]) * txx, lB = lc[i01] + (lc[i11] - lc[i01]) * txx;
        var li = lA + (lB - lA) * tyy;
        if (li > 2) {
          var add = (li < 200 ? li : 200) * nii * 0.95;
          r += add; gg2 += add * 0.80; bb2 += add * 0.42;
        }
        data[o] = r; data[o + 1] = gg2; data[o + 2] = bb2; data[o + 3] = 255;
      }
      PB.ctx.putImageData(PB.img, g.x0, g.y0);
      R._fillGeo = g; R._fillKey = fillKey;
    }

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
      if (!R.hudOff) {
        if (ly !== null) ctx.fillText(gal2.name, it.p.x, ly);
        if (ly !== null) labelRects.push({ x: it.p.x, y: ly + fsz * 1.15, w: 46, h: fsz * 1.1 });
      }
      ctx.restore();
      R.screenPicks.push({ kind: 'galaxy', id: gal2.id, x: it.p.x, y: it.p.y, r: Math.max(38, it.rad * 1.05) });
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
        if (!R.hudOff) ctx.fillText('문명 ' + cc, it.p.x, badgeY);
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
          R.screenPicks.push({ kind: 'civ', id: topCiv.id, x: bx, y: by, r: 30, beacon: 1 });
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
    R.screenPicks.push({ kind: 'civ', id: sh.civId, x: p.x, y: p.y, r: 28, ship: 1 });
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
        if (topCivP) R.screenPicks.push({ kind: 'civ', id: topCivP.id, x: px, y: py, r: Math.max(32, rad * 2.4) });
        else R.screenPicks.push({ kind: 'planet', id: pl.id, x: px, y: py, r: Math.max(32, rad * 2.4) });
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
      if (R.hudOff) { ctx.restore(); R.screenPicks.push({ kind: 'system', id: sys.id, x: it.p.x, y: it.p.y, r: Math.max(36, srad * 1.9) }); return; }
      ctx.font = sys.sol ? '700 11px Pretendard, sans-serif' : '500 9px Pretendard, sans-serif';
      ctx.textAlign = 'center';
      ctx.fillStyle = sys.sol ? '#ffe6a8' : 'rgba(190,215,255,0.62)';
      ctx.shadowColor = 'rgba(0,0,0,0.9)'; ctx.shadowBlur = 5;
      var sysName = sys.sol ? '☀ 태양계' : sys.name;
      var sw = ctx.measureText(sysName).width;
      var topEraCiv = null;
      for (var spi = 0; spi < sys.planets.length; spi++) { var plE = sys.planets[spi]; for (var cj = 0; cj < plE.civs.length; cj++) { var ce = SIM.civ(st, plE.civs[cj]); if (ce && ce.alive && (!topEraCiv || ce.pop > topEraCiv.pop)) topEraCiv = ce; } }
      var badgeTxt = '';
      if (topEraCiv) { var erE = U.eraOf(topEraCiv), kdE = U.kard(st, topEraCiv); badgeTxt = erE.icon + ' ' + erE.name + ' · ' + (kdE ? kdE.badge : ''); }
      var sy2 = labelY(it.p.x, it.p.y - srad * 2.1 - 5, Math.max(sys.sol ? Math.max(sw, 60) : sw, topEraCiv ? 62 : 0), sys.sol ? 24 : (topEraCiv ? 22 : 11));
      if (sy2 !== null) {
        ctx.fillText(sysName, it.p.x, sy2);
        if (sys.sol) { ctx.font = '600 8.5px Pretendard, sans-serif'; ctx.fillStyle = 'rgba(159,228,255,0.9)'; ctx.fillText('우리 태양계 · 행성 8개', it.p.x, sy2 + 11); }
        else if (topEraCiv) { ctx.font = '600 8px Pretendard, sans-serif'; ctx.fillStyle = 'rgba(255,226,170,0.92)'; ctx.fillText(badgeTxt, it.p.x, sy2 + 10); }
      }
      ctx.restore();
      R.screenPicks.push({ kind: 'system', id: sys.id, x: it.p.x, y: it.p.y, r: Math.max(36, srad * 1.9) });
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
      R.screenPicks.push({ kind: 'civ', id: sh.civId, x: pp.x, y: pp.y, r: 28, ship: 1 });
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
    if (view.focus) { drawSurfaceLocal(st, view, t, dt); return; }
    R._localActive = false;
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
  function measureBubble2D(ctx, text, fs) {
    var fs2 = fs;
    ctx.font = '700 ' + fs2 + 'px Pretendard, sans-serif';
    var cap = R.w < 520 ? R.w * 0.62 : R.w * 0.42;
    cap = Math.min(cap, R.w - 24);
    var tw = ctx.measureText(text).width;
    if (tw + 22 > cap) {
      fs2 = Math.max(10, fs2 * (cap - 22) / tw);
      ctx.font = '700 ' + fs2 + 'px Pretendard, sans-serif';
      tw = ctx.measureText(text).width;
    }
    if (tw + 22 > cap) {
      var cut = text;
      while (cut.length > 2 && ctx.measureText(cut + '…').width + 22 > cap) cut = cut.slice(0, -1);
      text = cut + '…';
      tw = ctx.measureText(text).width;
    }
    return { text: text, fs: fs2, w: Math.min(R.w - 16, tw + 22), h: fs2 + 14 };
  }

  function drawBubble2D(ctx, x, y, text, alpha, fs, box) {
    ctx.save();
    ctx.globalAlpha = alpha;
    var fs2 = box ? box.fs : fs, w, h;
    if (box) { w = box.w; h = box.h; text = box.text; }
    else {
      var mb = measureBubble2D(ctx, text, fs);
      text = mb.text; fs2 = mb.fs; w = mb.w; h = mb.h;
    }
    var bx = U.clamp(x - w / 2, 8, Math.max(8, R.w - w - 8)), by = Math.max(8, y - h - 7);
    if (box && box.bx !== undefined) { bx = box.bx; by = box.by; }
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
    var rcaIso = rcNearPoint(R.planet, av.lat, av.lon);
    var hPx = U.clamp(pp.s * rcaIso * 0.10 * size, 12, R.h * 0.95);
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
    if (!R.hudOff) ctx.fillText('✨ 신' + (av.flying ? ' · 비행' : '') + ' ×' + size, rx, ry + 14);
    ctx.restore();
  }

  function drawLife2D(st, p, view, t, dt) {
    var people = p._people;
    var av = (st.avatar && st.avatar.on && st.avatar.planetId === p.id) ? st.avatar : null;
    var showPeople = !!people && people.length > 0 && view.dist < 2.36;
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
        var rpIso = per.rc || 0.045;
        var hPx = U.clamp(pp.s * rpIso * PERSON_H_RC * (per.isLeader ? 1.08 : 1) * (isPoss ? 1.05 : 1), 3, 96);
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
        // 표식 링 (빙의 중에는 빙의 대상 본인만 — 주변 링 난립 제거)
        var anyPossIso = !!(st.possess && st.possess.on);
        if (!anyPossIso && (isSel || per2.isLeader)) {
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
          if (!R.hudOff && (hPx2 >= 7 || isSel)) {
            ctx.save();
            ctx.font = (isSel || per2.isLeader ? '700 ' : '600 ') + Math.max(9, Math.min(13, hPx2 * 0.28 + 7)) + 'px Pretendard, sans-serif';
            ctx.textAlign = 'center';
            ctx.fillStyle = isSel ? '#ffe6a0' : (per2.isLeader ? '#ffd76a' : 'rgba(238,244,255,0.92)');
            ctx.shadowColor = 'rgba(0,0,0,0.95)'; ctx.shadowBlur = 5;
            var ltxt = (per2.isLeader ? '👑 ' + per2.name + ' ' + per2.title : per2.name) + (d.isPoss ? ' · 빙의 중' : '');
            ctx.fillText(ltxt, pp2.x, pp2.y + hPx2 * 0.2 + (hPx2 >= 12 ? 11 : 6));
            ctx.restore();
          }
          // 말풍선 후보 (실제 박스 크기를 재어 겹침을 피한다)
          if (!R.hudOff && per2.bubbleT > 0 && per2.bubble && hPx2 >= 8 && view.dist < 2.6) {
            var mb2 = measureBubble2D(ctx, per2.bubble, Math.max(11, Math.min(14, hPx2 * 0.3 + 7)));
            bubCands2.push({ x: pp2.x, y: pp2.y - hPx2 * 1.38, text: mb2.text, alpha: Math.min(1, per2.bubbleT * 3),
              fs: mb2.fs, w: mb2.w, h: mb2.h, d: Math.hypot(pp2.x - R.w / 2, pp2.y - ccy) + (per2.isLeader ? -14 : 0) });
          }
        }
        if (pp2.x > 8 && pp2.x < R.w - 8 && pp2.y > 8 && pp2.y < R.h - 8)
          R.screenPicks.push({ kind: 'person', id: per2.id, x: pp2.x, y: pp2.y - hPx2 * 0.55, r: U.clamp(Math.max(38, hPx2 * 0.85), 38, 58) });
      }
      bubCands2.sort(function (a, b) { return a.d - b.d; });
      // 신 아바타·다른 말풍선과 겹치지 않는 자리에만 최대 3~4개 배치
      var reserved2 = [];
      if (av) {
        var vvA = llToView(view, av.lat, av.lon + spin, pitch);
        if (vvA[2] > 0.02) {
          var ppA = proj(c, vvA[0], vvA[1], vvA[2]);
          if (ppA) {
            var hA = U.clamp(ppA.s * 0.017 * (av.size || 1), 12, R.h * 0.95);
            reserved2.push({ x: ppA.x - hA * 0.55, y: ppA.y - hA * 1.30, w: hA * 1.1, h: hA * 1.36 });
          }
        }
      }
      var maxBub = R.w < 520 ? 3 : 4;
      var chosen2 = [];
      var placedRects = [];
      function rectHit(a, bx, by, bw, bh) {
        var m = 5;
        return !(bx + bw + m < a.x || bx > a.x + a.w + m || by + bh + m < a.y || by > a.y + a.h + m);
      }
      for (var pi3 = 0; pi3 < bubCands2.length && chosen2.length < maxBub; pi3++) {
        var bcc = bubCands2[pi3];
        var baseX = U.clamp(bcc.x - bcc.w / 2, 8, Math.max(8, R.w - bcc.w - 8));
        var baseY = bcc.y - bcc.h - 7;
        var offs = [0, -(bcc.h + 6), bcc.h + 8, -(bcc.h * 2 + 12)];
        for (var oi = 0; oi < offs.length; oi++) {
          var by2 = baseY + offs[oi];
          if (by2 < 8 || by2 + bcc.h > R.h - 120) continue;
          var hit = false;
          for (var rj = 0; rj < reserved2.length; rj++) { if (rectHit(reserved2[rj], baseX, by2, bcc.w, bcc.h)) { hit = true; break; } }
          if (!hit) for (var cj2 = 0; cj2 < placedRects.length; cj2++) { if (rectHit(placedRects[cj2], baseX, by2, bcc.w, bcc.h)) { hit = true; break; } }
          if (!hit) {
            bcc.bx = baseX; bcc.by = by2;
            placedRects.push({ x: baseX, y: by2, w: bcc.w, h: bcc.h });
            chosen2.push(bcc);
            break;
          }
        }
      }
      for (var bi2 = 0; bi2 < chosen2.length; bi2++) {
        var bc2 = chosen2[bi2];
        drawBubble2D(ctx, bc2.x, bc2.y, bc2.text, bc2.alpha, bc2.fs, bc2);
      }
    }
    if (av) drawAvatar2D(ctx, c, view, av, t, pitch, spin);
  }

  /* ---------- 영토 국경선·수도·국명 (2D) ---------- */
  function buildBorders2D(p) {
    var T = p.terr; if (!T || !T._land) return [];
    var W = T.w, H = T.h;
    function own(x, y) {
      if (y < 0 || y >= H) return -1;
      x = ((x % W) + W) % W;
      return T._land[y * W + x] ? T.owner[y * W + x] : -1; // 바다는 -1 (해안선에는 국경을 긋지 않음)
    }
    var edges = [], starts = {};
    function addEdge(sx, sy, dx, dy, o) {
      var idx = edges.length;
      edges.push({ x: sx, y: sy, dx: dx, dy: dy, o: o });
      var k = (((sx % W) + W) % W) + ',' + sy;
      var l = starts[k]; if (!l) starts[k] = l = [];
      l.push(idx);
    }
    for (var y = 0; y < H; y++) {
      for (var x = 0; x < W; x++) {
        var i = y * W + x, o = T.owner[i];
        if (!o || !T._land[i]) continue;
        var nbR = own(x + 1, y), nbD = own(x, y + 1), nbL = own(x - 1, y), nbU = own(x, y - 1);
        if (nbR !== o && nbR !== -1) addEdge(x + 1, y, 0, 1, o);
        if (nbD !== o && nbD !== -1) addEdge(x + 1, y + 1, -1, 0, o);
        if (nbL !== o && nbL !== -1) addEdge(x, y + 1, 0, -1, o);
        if (nbU !== o && nbU !== -1) addEdge(x, y, 1, 0, o);
      }
    }
    var used = {}, chains = [];
    for (var ei = 0; ei < edges.length; ei++) {
      if (used[ei]) continue;
      var curI = ei, cur = edges[ei];
      var cx = cur.x, cy = cur.y, o2 = cur.o;
      var pts = [cx, cy];
      var guard = 0;
      while (curI !== null && guard++ < 20000) {
        used[curI] = 1;
        cx += cur.dx; cy += cur.dy;
        pts.push(cx, cy);
        var nk = ((((cx % W) + W) % W)) + ',' + cy;
        var lst = starts[nk], nxt = null;
        if (lst) { for (var j = 0; j < lst.length; j++) { if (!used[lst[j]] && edges[lst[j]].o === o2) { nxt = lst[j]; break; } } }
        if (nxt === null) break;
        curI = nxt; cur = edges[nxt];
      }
      if (pts.length >= 6) chains.push({ o: o2, g: chaikinGrid(pts, W) });
    }
    var out = [];
    for (var ci = 0; ci < chains.length; ci++) {
      var g = chains[ci].g, ll = new Float32Array(g.length);
      for (var k2 = 0; k2 < g.length; k2 += 2) {
        ll[k2] = (0.5 - g[k2 + 1] / H) * Math.PI;
        ll[k2 + 1] = (g[k2] / W) * U.TAU - Math.PI;
      }
      out.push({ o: chains[ci].o, ll: ll });
    }
    T.borders = true;
    T.borders2 = out;
    return out;
  }
  function chaikinGrid(pts, W) {
    var n = pts.length / 2;
    if (n < 3) return pts;
    var dxl = (((pts[0] - pts[pts.length - 2]) % W) + W) % W;
    var closed = (dxl < 0.001 || dxl > W - 0.001) && Math.abs(pts[1] - pts[pts.length - 1]) < 0.001;
    var P = pts.slice(0);
    if (closed) P.length = (n - 1) * 2;
    for (var it = 0; it < 2; it++) {
      var out = [];
      var m = P.length / 2;
      if (!closed) out.push(P[0], P[1]);
      var lim = closed ? m : m - 1;
      for (var i = 0; i < lim; i++) {
        var ai = i, bi = (i + 1) % m;
        var ax = P[ai * 2], ay = P[ai * 2 + 1], bx = P[bi * 2], by = P[bi * 2 + 1];
        if (bi === 0) {
          var d = bx - ax; if (d > W / 2) bx -= W; else if (d < -W / 2) bx += W;
        }
        out.push(ax * 0.75 + bx * 0.25, ay * 0.75 + by * 0.25);
        out.push(ax * 0.25 + bx * 0.75, ay * 0.25 + by * 0.75);
      }
      if (closed) { out.push(out[0], out[1]); } else { out.push(P[P.length - 2], P[P.length - 1]); }
      P = out;
    }
    return P;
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
    // 국경선 — 부드러운 곡선 + 반투명 점선 (네모 블록 없음)
    if (silR > 48) {
      if (!T.borders || !T.borders2) buildBorders2D(p);
      var B2 = T.borders2 || [];
      var colCache = {};
      ctx.save();
      ctx.lineCap = 'round';
      ctx.lineJoin = 'round';
      var baseW = U.clamp(silR / 86, 1.5, 2.8);
      var dash = U.clamp(silR * 0.020, 5, 15);
      for (var bi = 0; bi < B2.length; bi++) {
        var ch = B2[bi], o = ch.o;
        var cs = colCache[o];
        if (!cs) {
          var cv = SIM.civ(st, o);
          var rgb = cv && cv.alive ? U.hexC(cv.color || '#8fd8ff') : [200, 200, 200];
          var lr = Math.min(255, rgb[0] * 0.42 + 156) | 0, lg = Math.min(255, rgb[1] * 0.42 + 156) | 0, lb = Math.min(255, rgb[2] * 0.42 + 156) | 0;
          cs = {
            glow: 'rgba(' + (Math.min(255, rgb[0] * 0.5 + 120) | 0) + ',' + (Math.min(255, rgb[1] * 0.5 + 120) | 0) + ',' + (Math.min(255, rgb[2] * 0.5 + 120) | 0) + ',0.34)',
            line: 'rgba(' + lr + ',' + lg + ',' + lb + ',0.92)',
            soft: 'rgba(' + lr + ',' + lg + ',' + lb + ',0.28)'
          };
          colCache[o] = cs;
        }
        var pts = ch.ll, n = pts.length / 2;
        ctx.beginPath();
        var started = false, pathN = 0;
        for (var k = 0; k < n; k++) {
          var v1 = llToView(view, pts[k * 2], pts[k * 2 + 1] + spin, pitch);
          var pr = v1[2] > 0.02 ? proj(c, v1[0], v1[1], v1[2]) : null;
          if (!pr) { started = false; continue; }
          if (!started) { ctx.moveTo(pr.x, pr.y); started = true; } else ctx.lineTo(pr.x, pr.y);
          pathN++;
        }
        if (pathN < 2) continue;
        ctx.setLineDash([]);
        ctx.strokeStyle = cs.glow; ctx.lineWidth = baseW * 3.6; ctx.globalAlpha = 0.55;
        ctx.stroke();
        ctx.strokeStyle = cs.soft; ctx.lineWidth = baseW * 0.85; ctx.globalAlpha = 0.55;
        ctx.stroke();
        ctx.setLineDash([dash, dash * 0.8]);
        ctx.strokeStyle = cs.line; ctx.lineWidth = baseW; ctx.globalAlpha = 0.92;
        ctx.stroke();
        ctx.setLineDash([]);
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
        var ly = labelY(pp.x, pp.y + sr + 6, Math.max(lw, 84), fsz * 2.6);
        if (ly !== null && !R.hudOff) {
          ctx.fillStyle = light;
          ctx.fillText(cv2.name, pp.x, ly + fsz);
          ctx.font = '600 ' + Math.max(8, fsz - 2) + 'px Pretendard, sans-serif';
          ctx.fillStyle = 'rgba(255,240,205,0.92)';
          ctx.fillText(U.eraOf(cv2).icon + ' ' + U.eraOf(cv2).name + ' · ' + (U.kard(st, cv2) ? U.kard(st, cv2).badge : '') + ' · 영토 ' + stats[s].share.toFixed(1) + '%', pp.x, ly + fsz + fsz * 0.95);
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
        // 규칙 격자 대신 듬성듬성 흩어진 나무·산봉우리 (해시 기반 지터)
        if (kind === 0 && U.hash3(x, y, 53) > 0.40) continue;
        if (kind === 1 && U.hash3(x, y, 57) > 0.30) continue;
        var jx = (U.hash3(x, y, 61) - 0.5) * 1.7, jy = (U.hash3(x, y, 63) - 0.5) * 1.7;
        var latj = (0.5 - (y + jy + 0.5) / h) * Math.PI;
        var lonj = ((x + jx + 0.5) / w) * U.TAU - Math.PI;
        arr.push({ cl: Math.cos(latj), sl: Math.sin(latj), lon: lonj, k: kind, s: 0.55 + U.hash3(x, y, 3) * 1.15 });
      }
    }
    return arr;
  }

  function drawSurfaceDetail(st, p, view, t) {
    if (R.silR < 52) return;
    if (!R.detail) R.detail = buildDetail(p, R.surf);
    var list = R.detail;
    if (!list.length) return;
    if (view.dist < 1.85) return; // 초근접에서는 표면 셰이딩이 숲·산맥 디테일을 담당
    var ctx = R.ctx, c = cam(view);
    var spin = view.spin || 0;
    ctx.save();
    for (var pass = 0; pass < 2; pass++) {
      for (var i = 0; i < list.length; i++) {
        var q = list[i];
        if (q.k !== pass) continue;
        var lo = q.lon + spin;
        var x = q.cl * Math.cos(lo), z = -q.cl * Math.sin(lo), y2 = q.sl;
        if (z < 0.02) continue;
        var pp = proj(c, x, y2, z);
        if (!pp) continue;
        var sz = U.clamp(pp.s * (pass === 1 ? 0.0028 : 0.0024) * q.s, 0.9, 4.2);
        if (pass === 0) {
          // 둥근 수관 (부드러운 원형)
          ctx.fillStyle = 'rgba(20,72,34,' + (0.30 + 0.16 * q.s / 1.5).toFixed(3) + ')';
          ctx.beginPath(); ctx.arc(pp.x, pp.y, sz, 0, TAU); ctx.fill();
        } else {
          var g = ctx.createRadialGradient(pp.x - sz * 0.32, pp.y - sz * 0.32, 0, pp.x, pp.y, sz);
          g.addColorStop(0, 'rgba(246,250,255,0.82)'); g.addColorStop(0.6, 'rgba(206,216,232,0.44)'); g.addColorStop(1, 'rgba(176,188,208,0)');
          ctx.fillStyle = g;
          ctx.beginPath(); ctx.arc(pp.x, pp.y, sz, 0, TAU); ctx.fill();
        }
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

  /* ---------- 시대별 프로시저럴 도시 (2D) ---------- */
  var cityCache = {};
  /* ================= v11 대도시 스케일 =================
     rc = 도시 반지름(라디안). 기존(0.0072+size*0.0112)의 약 3배로 키워 진짜 대도시 크기로 만든다.
     1층 = 0.07 rc, 주민 키 = 0.075 rc(약 1층) → 고층 빌딩(12~30층)의 1/14~1/30, 단층 주택과는 비슷한 자연스러운 사람 키. */
  var CITY_RC_BASE = 0.030, CITY_RC_SIZE = 0.030, STORY_RC = 0.07, PERSON_H_RC = 0.075, CITY_RC_V12 = 1.20;
  function cityRcOf(size) { return (CITY_RC_BASE + U.clamp(size === undefined ? 0.4 : size, 0.25, 1.25) * CITY_RC_SIZE) * CITY_RC_V12; }
  R.cityRc = cityRcOf; R.PERSON_H_RC = PERSON_H_RC; R.STORY_RC = STORY_RC;
  function rcNearPoint(p, lat, lon) {
    var best = 0.045, bd = 9;
    if (!p || !p.civs) return best;
    var stt = R._st || null;
    for (var i = 0; i < p.civs.length; i++) {
      var cv = SIM.civ(stt, p.civs[i]);
      if (!cv || !cv.alive) continue;
      var cs = cv.cities || [];
      for (var k = 0; k < cs.length; k++) {
        var d = angDistLL(lat, lon, cs[k].lat, cs[k].lon);
        if (d < bd) { bd = d; best = cityRcOf(cs[k].size); }
      }
    }
    return best;
  }
  R.rcNear = rcNearPoint;
  function cityRng(ct, stage) {
    return U.mulberry32((((ct.lat * 99991) ^ (ct.lon * 7717) ^ (stage * 7919)) | 0) >>> 0);
  }
  function cAdd(L, u, v, w, d) { L.placed.push({ u: u, v: v, w: w, d: d }); }
  function cFree(L, u, v, w, d, maxR) {
    if (u * u + v * v > (maxR || 0.9) * (maxR || 0.9)) return false;
    for (var i = 0; i < L.placed.length; i++) {
      var q = L.placed[i];
      if (Math.abs(u - q.u) < (w + q.w) * 0.5 + 0.012 && Math.abs(v - q.v) < (d + q.d) * 0.5 + 0.012) return false;
    }
    return true;
  }
  function cScatter(L, rng, n, w, d, cb, maxR) {
    var tries = 0, placed = 0;
    while (placed < n && tries < n * 16) {
      tries++;
      var a = rng() * U.TAU, r = Math.sqrt(rng()) * (maxR || 0.9);
      var u = Math.cos(a) * r, v = Math.sin(a) * r * 0.92;
      if (!cFree(L, u, v, w, d, maxR)) continue;
      cAdd(L, u, v, w, d);
      cb(u, v, placed);
      placed++;
    }
  }
  function cTree(L, rng, u, v, r, kind) { L.props.push({ k: 'tree', u: u, v: v, r: r, kind: kind || 0, seed: (rng() * 1000) | 0, col: 1.2 }); }

  function genPrimitive(L, rng, sz) {
    L.grounds.push({ k: 'road', kind: 'dirt', w: 0.10, pts: [[0, 0], [0.35, -0.2], [0.82, -0.52]] });
    L.grounds.push({ k: 'road', kind: 'dirt', w: 0.09, pts: [[0, 0], [-0.3, 0.3], [-0.72, 0.72]] });
    L.grounds.push({ k: 'road', kind: 'dirt', w: 0.08, pts: [[0, 0], [0.5, 0.34], [0.86, 0.5]] });
    L.grounds.push({ k: 'plaza', u: 0, v: 0, r: 0.20, col: [128, 100, 68] });
    L.grounds.push({ k: 'field', u: -0.55, v: -0.45, w: 0.24, d: 0.15, ang: 0.4, c1: [122, 96, 54], c2: [88, 122, 52] });
    L.grounds.push({ k: 'field', u: 0.55, v: 0.5, w: 0.2, d: 0.14, ang: -0.2, c1: [122, 96, 54], c2: [96, 128, 56] });
    cAdd(L, 0, 0, 0.30, 0.30);
    L.props.push({ k: 'fire', u: 0, v: 0, r: 0.075, seed: (rng() * 999) | 0, col: 1.2 });
    var nh = 7 + Math.round(sz * 4);
    cScatter(L, rng, nh, 0.14, 0.14, function (u, v) {
      var ww = 0.115 + rng() * 0.03, dd = 0.115 + rng() * 0.03;
      L.placed.push({ u: u, v: v, w: ww, d: dd });
      if (rng() < 0.62) L.props.push({ k: 'hut', u: u, v: v, r: 0.075 + rng() * 0.035, h: 0.17 + rng() * 0.07, seed: (rng() * 999) | 0, col: rng() });
      else L.props.push({ k: 'tent', u: u, v: v, r: 0.085 + rng() * 0.03, h: 0.20 + rng() * 0.05, seed: (rng() * 999) | 0, col: rng(), c: rng() < 0.5 ? [178, 142, 96] : [150, 110, 84] });
    }, 0.78);
    L.props.push({ k: 'tent', u: -0.28, v: -0.38, r: 0.12, h: 0.26, seed: 7, col: 1.2, c: [190, 150, 96] });
    L.props.push({ k: 'stone', u: 0.28, v: -0.42, r: 0.06, h: 0.20, seed: 3, col: 1.2 });
    L.props.push({ k: 'stone', u: 0.36, v: -0.34, r: 0.045, h: 0.15, seed: 4, col: 1.2 });
    cScatter(L, rng, 10, 0.02, 0.02, function (u, v) { cTree(L, rng, u, v, 0.05 + rng() * 0.04, 0); }, 1.04);
    cScatter(L, rng, 5, 0.02, 0.02, function (u, v) { L.props.push({ k: 'rock', u: u, v: v, r: 0.04 + rng() * 0.04, seed: (rng() * 999) | 0, col: 1.2 }); }, 1.02);
  }

  function genAncient(L, rng, sz) {
    L.grounds.push({ k: 'plaza', u: 0, v: 0, r: 0.30, col: [196, 178, 140] });
    L.grounds.push({ k: 'road', kind: 'stone', w: 0.13, pts: [[0, -1.0], [0, 0], [0, 1.0]] });
    L.grounds.push({ k: 'road', kind: 'stone', w: 0.11, pts: [[-1.0, 0], [0, 0], [1.0, 0]] });
    cAdd(L, 0, 0, 0.46, 0.46);
    L.props.push({ k: 'ziggurat', u: 0, v: -0.06, w: 0.34, d: 0.30, h: 0.20, tiers: 3, seed: 11, col: 1.2, c: [208, 186, 136] });
    L.props.push({ k: 'obelisk', u: 0.28, v: 0.24, h: 0.30, seed: 5, col: 1.2, c: [224, 202, 150] });
    var segN = 14, wr = 1.02;
    for (var s = 0; s < segN; s++) {
      var amid = (s + 0.5) / segN * U.TAU;
      var my = Math.sin(amid), mx = Math.cos(amid);
      if (my > 0.88 || my < -0.90) continue;
      L.props.push({ k: 'wallseg', u: mx * wr, v: my * wr, ang: amid + Math.PI / 2, len: 0.42 * wr, h: 0.085, c: [164, 152, 128], col: 1.2 });
      if (s % 3 === 0) L.props.push({ k: 'tower', u: mx * wr, v: my * wr, w: 0.13, d: 0.10, h: 0.17, rc: [186, 160, 112], rt: 0, c: [176, 162, 132], seed: s * 7 + 1, col: 1.2 });
    }
    L.props.push({ k: 'gate', u: 0, v: wr, w: 0.20, d: 0.08, h: 0.14, c: [176, 160, 128], col: 1.2 });
    var nh = 11 + Math.round(sz * 7);
    cScatter(L, rng, nh, 0.16, 0.15, function (u, v) {
      var ww = 0.11 + rng() * 0.07, dd = 0.10 + rng() * 0.05, hh = 0.07 + rng() * 0.07;
      L.placed.push({ u: u, v: v, w: ww, d: dd });
      L.props.push({ k: 'bld', u: u, v: v, w: ww, d: dd, h: hh, wc: [214, 190, 140], rc: [192, 164, 118], rt: 0, win: 1, lit: 0.15, seed: (rng() * 999) | 0, col: rng() });
    }, 0.84);
    for (var f = 0; f < 4; f++) {
      var fa = rng() * U.TAU, fr = 1.04 + rng() * 0.05;
      L.grounds.push({ k: 'field', u: Math.cos(fa) * fr, v: Math.sin(fa) * fr, w: 0.26, d: 0.15, ang: fa + 1.57, c1: [176, 156, 86], c2: [122, 140, 62] });
    }
    cScatter(L, rng, 8, 0.02, 0.02, function (u, v) { cTree(L, rng, u, v, 0.05 + rng() * 0.03, 1); }, 1.03);
  }

  function genMedieval(L, rng, sz) {
    L.grounds.push({ k: 'plaza', u: 0, v: 0.05, r: 0.25, col: [150, 143, 132] });
    L.grounds.push({ k: 'road', kind: 'cobble', w: 0.11, pts: [[0, 0.05], [0, -0.95]] });
    L.grounds.push({ k: 'road', kind: 'cobble', w: 0.11, pts: [[0, 0.05], [0, 0.95]] });
    L.grounds.push({ k: 'road', kind: 'cobble', w: 0.09, pts: [[0, 0.05], [-0.9, 0.3]] });
    L.grounds.push({ k: 'road', kind: 'cobble', w: 0.09, pts: [[0, 0.05], [0.9, 0.3]] });
    cAdd(L, 0, 0.05, 0.42, 0.42);
    L.props.push({ k: 'fountain', u: 0, v: 0.05, r: 0.075, seed: 3, col: 1.2 });
    cAdd(L, 0, -0.44, 0.46, 0.30);
    L.props.push({ k: 'castle', u: 0, v: -0.44, w: 0.34, d: 0.22, h: 0.30, seed: 21, col: 1.2 });
    cAdd(L, 0.46, 0.16, 0.26, 0.30);
    L.props.push({ k: 'cathedral', u: 0.46, v: 0.16, w: 0.16, d: 0.24, h: 0.26, spire: 0.26, seed: 17, col: 1.2 });
    var segN = 16, wr = 1.03;
    for (var s = 0; s < segN; s++) {
      var amid = (s + 0.5) / segN * U.TAU;
      var my = Math.sin(amid), mx = Math.cos(amid);
      if (my > 0.90) continue;
      L.props.push({ k: 'wallseg', u: mx * wr, v: my * wr, ang: amid + Math.PI / 2, len: 0.40 * wr, h: 0.10, c: [146, 142, 134], col: 1.2, bat: 1 });
      if (s % 4 === 1) L.props.push({ k: 'tower', u: mx * wr, v: my * wr, w: 0.13, d: 0.11, h: 0.20, rc: [92, 104, 134], rt: 2, c: [158, 154, 146], seed: s * 5 + 3, col: 1.2, flag: 1 });
    }
    L.props.push({ k: 'gate', u: 0, v: wr, w: 0.22, d: 0.09, h: 0.17, c: [160, 154, 144], col: 1.2, bat: 1 });
    var nh = 16 + Math.round(sz * 9);
    var rc2 = [[176, 68, 46], [188, 82, 54], [86, 100, 132], [120, 74, 54], [170, 90, 58]];
    cScatter(L, rng, nh, 0.15, 0.14, function (u, v) {
      var ww = 0.10 + rng() * 0.06, dd = 0.09 + rng() * 0.04, hh = 0.08 + rng() * 0.06;
      L.placed.push({ u: u, v: v, w: ww, d: dd });
      L.props.push({ k: 'bld', u: u, v: v, w: ww, d: dd, h: hh, wc: [232, 222, 200], rc: rc2[(rng() * rc2.length) | 0], rt: 1, beams: 1, win: 1, lit: 0.35, seed: (rng() * 999) | 0, col: rng(), ch: rng() < 0.4 ? 0.05 : 0 });
    }, 0.84);
    for (var m = 0; m < 3; m++) {
      var ma = 0.5 + m * 2.1 + rng();
      L.props.push({ k: 'stall', u: Math.cos(ma) * 0.32, v: 0.05 + Math.sin(ma) * 0.26, w: 0.09, d: 0.07, c: m % 2 ? [200, 64, 56] : [232, 196, 84], seed: m * 3 + 1, col: rng() });
    }
    L.props.push({ k: 'windmill', u: -0.66, v: -0.42, r: 0.11, h: 0.26, seed: 8, col: 1.2 });
    for (var f = 0; f < 4; f++) {
      var fa = rng() * U.TAU, fr = 1.05 + rng() * 0.04;
      L.grounds.push({ k: 'field', u: Math.cos(fa) * fr, v: Math.sin(fa) * fr, w: 0.26, d: 0.15, ang: fa + 1.57, c1: [186, 166, 78], c2: [104, 136, 54] });
    }
    cScatter(L, rng, 7, 0.02, 0.02, function (u, v) { cTree(L, rng, u, v, 0.045 + rng() * 0.025, 2); }, 1.0);
  }

  /* ---------- v11 대도시 생성기 ----------
     격자 도로망(대로·사거리·횡단보도·가로등·신호등) + 고층 빌딩 숲(유리 커튼월·옥상 설비·간판·첨탑)
     + 아파트 단지 + 공원/광장/분수 + 움직이는 차량/기차. 좌표는 도시 반지름 rc 기준 [-1,1]. */
  function gRoad(L, kind, w, pts, opt) {
    var g = { k: 'road', kind: kind, w: w, pts: pts };
    if (opt) for (var kk in opt) g[kk] = opt[kk];
    L.grounds.push(g);
  }
  function gStrip(L, u, v, w, d, col) { L.grounds.push({ k: 'strip', u: u, v: v, w: w, d: d, col: col || [236, 240, 246] }); }

  // 사거리 횡단보도: wV = 세로 도로 폭, wH = 가로 도로 폭 (해당 도로가 없으면 0)
  function addCross(L, u, v, wV, wH, col) {
    var c = col || [236, 240, 246];
    if (wV) {
      var n = 4, sw = wV / (n * 2.0), off = (wH ? wH * 0.5 : 0.02) + 0.030;
      for (var s = 0; s < n; s++) {
        var ou = u - wV * 0.5 + (s + 0.5) * wV / n;
        gStrip(L, ou, v - off, sw, 0.034, c);
        gStrip(L, ou, v + off, sw, 0.034, c);
      }
    }
    if (wH) {
      var n2 = 4, sw2 = wH / (n2 * 2.0), off2 = (wV ? wV * 0.5 : 0.02) + 0.030;
      for (var s2 = 0; s2 < n2; s2++) {
        var ov = v - wH * 0.5 + (s2 + 0.5) * wH / n2;
        gStrip(L, u - off2, ov, 0.034, sw2, c);
        gStrip(L, u + off2, ov, 0.034, sw2, c);
      }
    }
  }

  // 블록 하나를 채운다: tier = 'tall' | 'mid' | 'low' | 'apt' | 'neon' | 'brick'
  function blockFill(L, rng, x0, x1, y0, y1, tier) {
    var W = x1 - x0, D = y1 - y0;
    var nx = W >= 0.235 ? 2 : 1, ny = D >= 0.235 ? 2 : 1;
    var gap = 0.022;
    var cw = (W - gap * (nx + 1)) / nx, ch = (D - gap * (ny + 1)) / ny;
    for (var ix = 0; ix < nx; ix++) for (var iy = 0; iy < ny; iy++) {
      var roll = rng();
      if (roll < (tier === 'tall' ? 0.12 : 0.10)) continue;         // 빈 터/주차장
      var su0 = x0 + gap + ix * (cw + gap), sv0 = y0 + gap + iy * (ch + gap);
      var ww, dd, hh, wc, rc2, win, lit, neon = null, spire = 0, rt = 0, beams = 0;
      if (tier === 'tall') {
        ww = cw * (0.86 + rng() * 0.12); dd = ch * (0.86 + rng() * 0.12);
        hh = 0.85 + rng() * 0.75;
        if (rng() < 0.22) hh = 1.60 + rng() * 0.70;                // 초고층 마천루
        var gl = rng();
        wc = gl < 0.28 ? [88, 128, 164] : (gl < 0.52 ? [114, 148, 176] : (gl < 0.76 ? [164, 172, 184] : [66, 100, 136]));
        rc2 = [50, 60, 78]; win = 2; lit = 0.58;
        if (rng() < 0.45) spire = 0.12 + rng() * 0.22;
        if (rng() < 0.42) neon = rng() < 0.5 ? [96, 206, 232] : [230, 112, 194];
      } else if (tier === 'neon') {
        ww = cw * (0.84 + rng() * 0.14); dd = ch * (0.84 + rng() * 0.14);
        hh = 0.80 + rng() * 1.10;
        if (rng() < 0.24) hh = 1.75 + rng() * 0.85;
        wc = rng() < 0.5 ? [30, 38, 66] : [38, 44, 82];
        rc2 = [22, 28, 52]; win = 2; lit = 0.64;
        neon = rng() < 0.5 ? [90, 224, 242] : [236, 104, 216];
        if (rng() < 0.5) spire = 0.16 + rng() * 0.26;
      } else if (tier === 'apt') {
        if (rng() < 0.5) { ww = cw * (0.9 + rng() * 0.08); dd = ch * (0.46 + rng() * 0.14); }
        else { ww = cw * (0.46 + rng() * 0.14); dd = ch * (0.9 + rng() * 0.08); }
        hh = 0.46 + rng() * 0.34;
        wc = rng() < 0.5 ? [190, 190, 196] : [170, 180, 192]; rc2 = [100, 108, 124]; win = 1; lit = 0.54;
      } else if (tier === 'mid') {
        ww = cw * (0.86 + rng() * 0.12); dd = ch * (0.86 + rng() * 0.12);
        hh = 0.36 + rng() * 0.42;
        wc = rng() < 0.5 ? [150, 156, 168] : [172, 166, 156]; rc2 = [72, 80, 94]; win = 2; lit = 0.52;
        if (rng() < 0.36) neon = rng() < 0.5 ? [230, 104, 178] : [86, 202, 226];
        if (rng() < 0.3) beams = 1;
      } else if (tier === 'brick') {
        ww = cw * (0.86 + rng() * 0.12); dd = ch * (0.86 + rng() * 0.12);
        hh = 0.22 + rng() * 0.30;
        var bk = rng();
        wc = bk < 0.4 ? [144, 92, 72] : (bk < 0.7 ? [130, 84, 68] : [150, 110, 88]); rc2 = [68, 64, 70]; win = 1; lit = 0.44; rt = rng() < 0.5 ? 1 : 0;
      } else {  // low 상가
        ww = cw * (0.88 + rng() * 0.10); dd = ch * (0.88 + rng() * 0.10);
        if (rng() < 0.3) { dd = ch * 0.62; hh = 0.20 + rng() * 0.16; }
        else hh = 0.16 + rng() * 0.24;
        var lt = rng();
        wc = lt < 0.3 ? [194, 184, 168] : (lt < 0.55 ? [168, 176, 190] : (lt < 0.8 ? [148, 142, 134] : [150, 120, 102]));
        rc2 = [68, 74, 86]; win = 2; lit = 0.54;
        if (rng() < 0.45) neon = rng() < 0.4 ? [236, 184, 104] : (rng() < 0.5 ? [230, 104, 178] : [86, 202, 226]);
      }
      var cu = su0 + cw / 2 + (rng() - 0.5) * cw * 0.06, cv = sv0 + ch / 2 + (rng() - 0.5) * ch * 0.06;
      // v12 스카이라인 그라데이션: 중심부일수록 높고 외곽으로 갈수록 낮아진다
      var rrH = Math.hypot(cu, cv);
      var hMul = U.clamp(1.24 - rrH * 0.36, 0.52, 1.20);
      if (tier === 'tall' || tier === 'neon' || tier === 'mid') hh *= hMul;
      var pr = { k: 'bld', u: cu, v: cv, w: ww, d: dd, h: hh, wc: wc, rc: rc2, rt: rt, win: win, lit: lit, neon: neon, spire: spire, beams: beams, seed: (rng() * 9999) | 0, col: rng() };
      if (tier === 'tall' || tier === 'neon' || (tier !== 'low' && rng() < 0.7)) {
        var nr = rng() < 0.55 ? 2 : 1;
        pr.roof = [];
        for (var r2 = 0; r2 < nr; r2++) {
          pr.roof.push({ du: (rng() - 0.5) * ww * 0.55, dv: (rng() - 0.5) * dd * 0.55, w: ww * (0.16 + rng() * 0.16), d: dd * (0.16 + rng() * 0.16), h: 0.05 + rng() * 0.07, c: rng() < 0.5 ? [130, 140, 156] : [96, 104, 120] });
        }
      }
      L.props.push(pr);
      L.placed.push({ u: cu, v: cv, w: ww, d: dd });
    }
  }

  function genIndustrial(L, rng, sz) {
    // 격자 도로: 남북 대로 1 + 보조 2, 동서 대로 1 + 보조 2 + 철도
    var V = [-0.58, 0, 0.58], H = [-0.58, 0, 0.58];
    for (var i = 0; i < V.length; i++) gRoad(L, 'asphalt', V[i] === 0 ? 0.17 : 0.085, [[V[i], -0.80], [V[i], 0.80]], { lanes: 1 });
    for (var j = 0; j < H.length; j++) gRoad(L, 'asphalt', H[j] === 0 ? 0.15 : 0.085, [[-0.95, H[j]], [0.95, H[j]]], { lanes: 1 });
    L.grounds.push({ k: 'rail', u0: -1.02, u1: 1.02, v: 0.88 });
    addCross(L, 0, 0, 0.17, 0.15); addCross(L, 0, -0.58, 0.17, 0.085); addCross(L, 0, 0.58, 0.17, 0.085); addCross(L, 0.58, 0, 0.085, 0.15);
    // 중앙 광장·시계탑
    L.grounds.push({ k: 'plaza', u: 0, v: 0, r: 0.16, col: [146, 142, 136] });
    L.props.push({ k: 'fountain', u: 0, v: 0, r: 0.038, seed: 3, col: 1.2 });
    // 블록 격자
    var XB = [[-0.945, -0.63], [-0.53, -0.09], [0.09, 0.53], [0.63, 0.945]];
    var YB = [[-0.945, -0.63], [-0.53, -0.09], [0.09, 0.53], [0.63, 0.83]];
    for (var bi = 0; bi < 4; bi++) for (var bj = 0; bj < 4; bj++) {
      var x0 = XB[bi][0], x1 = XB[bi][1], y0 = YB[bj][0], y1 = YB[bj][1];
      if (Math.hypot((x0 + x1) / 2, (y0 + y1) / 2) > 0.97) continue;
      if (bi === 1 && bj === 1) { blockFill(L, rng, x0, x1, y0, y1, 'brick'); continue; }
      blockFill(L, rng, x0, x1, y0, y1, rng() < 0.3 ? 'brick' : 'mid');
    }
    // 공장 2곳 (연기 굴뚝)
    L.props.push({ k: 'factory', u: -0.36, v: -0.78, w: 0.26, d: 0.15, h: 0.15, seed: 31, col: 1.2, ch: [[0.50, 0.34], [0.42, 0.26]] });
    L.props.push({ k: 'factory', u: 0.78, v: 0.62, w: 0.20, d: 0.16, h: 0.14, seed: 32, col: 1.3, ch: [[0.46, 0.30]] });
    L.props.push({ k: 'clocktower', u: 0.78, v: -0.78, w: 0.085, d: 0.085, h: 0.50, spire: 0.16, seed: 33, col: 1.3 });
    // 가로등·신호등·가로수
    for (var l = 0; l < 10; l++) {
      var lv = -0.76 + l * 0.165; if (Math.abs(lv) < 0.10 || Math.abs(lv + 0.58) < 0.10 || Math.abs(lv - 0.58) < 0.10) continue;
      L.props.push({ k: 'lamp', u: 0.105, v: lv, h: 0.24, seed: l, col: 1.2 });
      L.props.push({ k: 'lamp', u: -0.105, v: lv, h: 0.24, seed: l + 20, col: 1.2 });
    }
    L.props.push({ k: 'signal', u: 0.115, v: 0.095, h: 0.28, seed: 1, col: 1.2 });
    L.props.push({ k: 'signal', u: -0.115, v: -0.095, h: 0.28, seed: 2, col: 1.2 });
    for (var t = 0; t < 6; t++) cTree(L, rng, (rng() < 0.5 ? -1 : 1) * (0.40 + rng() * 0.12), (rng() < 0.5 ? -1 : 1) * (0.40 + rng() * 0.12), 0.026 + rng() * 0.012, 2);
    // 동적: 기차 + 자동차
    L.dyn.push({ k: 'train', v: 0.88, speed: 0.13, phase: rng() });
    for (var c = 0; c < 5; c++) L.dyn.push({ k: 'car', axis: c % 2, dir: (c % 4 < 2) ? 1 : -1, lane: (c % 4 < 2) ? 0.050 : -0.050, speed: 0.08 + rng() * 0.06, phase: rng(), c: rng() < 0.5 ? [60, 56, 52] : [150, 60, 48], big: true });
    L.dyn.push({ k: 'car', axis: 0, dir: -1, lane: 0.035, speed: 0.10, phase: rng(), c: [78, 72, 66], big: true });
  }

  function genModern(L, rng, sz, coast, coastDir) {
    // ---- v12 7×7 대도시 격자: 중심 초고층 코어 → 중층 링 → 외곽 주거·저층·공원 ----
    var mainW = 0.125, secW = 0.080, ringW = 0.072;
    var V = [-0.93, -0.62, -0.21, 0.21, 0.62, 0.93], H = [-0.93, -0.62, -0.21, 0.21, 0.62, 0.93];
    function roadW(u) { var a = Math.abs(u); return a < 0.3 ? mainW : (a < 0.7 ? secW : ringW); }
    for (var i = 0; i < V.length; i++) gRoad(L, 'asphalt', roadW(V[i]), [[V[i], -1.30], [V[i], 1.30]], { lanes: 2 });
    for (var j = 0; j < H.length; j++) gRoad(L, 'asphalt', roadW(H[j]), [[-1.30, H[j]], [1.30, H[j]]], { lanes: 2 });
    // 사거리 횡단보도 (중심 대로 + 외곽 교차로)
    addCross(L, -0.21, -0.21, mainW, mainW); addCross(L, 0.21, -0.21, mainW, mainW);
    addCross(L, -0.21, 0.21, mainW, mainW); addCross(L, 0.21, 0.21, mainW, mainW);
    addCross(L, -0.62, 0, secW, mainW); addCross(L, 0.62, 0, secW, mainW);
    addCross(L, 0, -0.62, mainW, secW); addCross(L, 0, 0.62, mainW, secW);
    addCross(L, -0.93, 0.62, ringW, secW); addCross(L, 0.93, -0.62, ringW, secW);
    // ---- 중앙 광장과 분수 ----
    L.grounds.push({ k: 'plaza', u: 0, v: 0, r: 0.150, col: [158, 158, 162] });
    L.props.push({ k: 'fountain', u: 0, v: 0, r: 0.042, seed: 7, col: 1.2 });
    for (var fq = 0; fq < 4; fq++) {
      var fa = fq * Math.PI / 2 + 0.62;
      L.props.push({ k: 'tree', u: Math.cos(fa) * 0.115, v: Math.sin(fa) * 0.115, r: 0.024, kind: 3, seed: 40 + fq, col: 1.2 });
    }
    // ---- 블록 격자: 7×7 (도로 가장자리에서 0.032 안쪽) ----
    var XB = [[-1.272, -0.972], [-0.884, -0.665], [-0.575, -0.278], [-0.144, 0.144], [0.278, 0.575], [0.665, 0.884], [0.972, 1.272]];
    var YB = XB;
    for (var ci = 0; ci < 7; ci++) for (var cj = 0; cj < 7; cj++) {
      if (ci === 3 && cj === 3) continue;                         // 중앙 광장
      var x0 = XB[ci][0], x1 = XB[ci][1], y0 = YB[cj][0], y1 = YB[cj][1];
      var cx0 = (x0 + x1) / 2, cy0 = (y0 + y1) / 2;
      var rr0 = Math.hypot(cx0, cy0);
      if (rr0 > 1.34) continue;
      // 공원 2곳 (링 구역 대각) + 외곽 호수 공원 1곳
      if ((ci === 1 && cj === 5) || (ci === 5 && cj === 1)) {
        L.grounds.push({ k: 'park', u: cx0, v: cy0, r: 0.108, seed: (rng() * 999) | 0 });
        continue;
      }
      if (ci === 0 && cj === 3) { L.grounds.push({ k: 'park', u: cx0, v: cy0, r: 0.088, seed: (rng() * 999) | 0 }); continue; }
      // v12 성능·자연스러움: 외곽 링 블록은 듬성듬성만 채워 교외처럼 보이게
      if ((ci === 0 || ci === 6 || cj === 0 || cj === 6) && rng() < 0.58) continue;
      var tier;
      if (rr0 < 0.72) tier = (ci === 3 || cj === 3) ? 'mid' : 'tall';   // 중심 초고층 코어
      else if (rr0 < 1.0) tier = rng() < 0.45 ? 'apt' : (rng() < 0.55 ? 'mid' : 'low'); // 중층 링
      else tier = rng() < 0.4 ? 'apt' : (rng() < 0.35 ? 'brick' : 'low'); // 외곽 저층/주거
      blockFill(L, rng, x0, x1, y0, y1, tier);
    }
    // ---- 랜드마크 초고층 타워 2기 (코어 대각) ----
    L.props.push({ k: 'landmark', u: 0.40, v: -0.40, h: 2.95, seed: (rng() * 999) | 0, col: 1.5, c: [158, 176, 196], glow: [120, 220, 255] });
    L.placed.push({ u: 0.40, v: -0.40, w: 0.13, d: 0.13 });
    L.props.push({ k: 'landmark', u: -0.40, v: 0.40, h: 2.15, seed: (rng() * 999) | 0, col: 1.4, c: [150, 168, 190], glow: [255, 190, 120] });
    L.placed.push({ u: -0.40, v: 0.40, w: 0.12, d: 0.12 });
    // ---- 가로등 (대로 변) · 신호등 (주요 사거리) · 가로수 ----
    for (var l = 0; l < 13; l++) {
      var lv = -1.22 + l * 0.203;
      if (Math.abs(Math.abs(lv) - 0.21) < 0.10 || Math.abs(Math.abs(lv) - 0.62) < 0.085 || Math.abs(Math.abs(lv) - 0.93) < 0.07) continue;
      L.props.push({ k: 'lamp', u: 0.148, v: lv, h: 0.22, seed: l, col: 1.2 });
      L.props.push({ k: 'lamp', u: -0.148, v: lv, h: 0.22, seed: l + 30, col: 1.2 });
      L.props.push({ k: 'lamp', u: lv, v: 0.148, h: 0.22, seed: l + 60, col: 1.2 });
    }
    var sg = [[-0.155, -0.155], [0.155, -0.155], [-0.155, 0.155], [0.155, 0.155], [-0.285, -0.155], [0.285, 0.155], [-0.155, 0.285], [0.155, -0.285], [-0.555, -0.155], [0.555, 0.155]];
    for (var s2 = 0; s2 < sg.length; s2++) L.props.push({ k: 'signal', u: sg[s2][0], v: sg[s2][1], h: 0.27, seed: s2 + 1, col: 1.2 });
    for (var tr = 0; tr < 12; tr++) {
      var ta = tr / 12 * U.TAU + 0.3;
      cTree(L, rng, Math.cos(ta) * 1.21, Math.sin(ta) * 1.21, 0.022 + rng() * 0.010, 3);
    }
    // ---- 움직이는 차량: 중심 대로 + 외곽 도로 ----
    var lanes = [
      { axis: 0, lane: -0.172, dir: 1 }, { axis: 0, lane: -0.248, dir: -1 }, { axis: 0, lane: 0.248, dir: -1 }, { axis: 0, lane: 0.172, dir: 1 },
      { axis: 1, lane: -0.172, dir: -1 }, { axis: 1, lane: -0.248, dir: 1 }, { axis: 1, lane: 0.248, dir: 1 }, { axis: 1, lane: 0.172, dir: -1 },
      { axis: 0, lane: 0.592, dir: 1 }, { axis: 0, lane: -0.648, dir: -1 }, { axis: 1, lane: 0.592, dir: -1 }, { axis: 1, lane: -0.648, dir: 1 }
    ];
    for (var c = 0; c < 16; c++) {
      var ln = lanes[(rng() * lanes.length) | 0];
      var cc = rng(); var colC = cc < 0.3 ? [232, 214, 168] : (cc < 0.55 ? [198, 104, 96] : (cc < 0.8 ? [176, 190, 204] : [104, 150, 196]));
      L.dyn.push({ k: 'car', axis: ln.axis, dir: ln.dir, lane: ln.lane, speed: 0.10 + rng() * 0.14, phase: rng(), c: colC, big: rng() < 0.35, span: 1.25 });
    }
    if (coast && coastDir !== null) {
      L.dyn.push({ k: 'ship', phase: rng(), ang: coastDir, sp: 0.035 + rng() * 0.02, dir: 1 });
      L.dyn.push({ k: 'ship', phase: rng(), ang: coastDir, sp: 0.030 + rng() * 0.02, dir: -1 });
    }
  }

  function genSpace(L, rng, sz, coast) {
    // v12 우주 시대 네온 메가시티: 7×7 플라즈마 도로 격자 + 순환 도로 + 초고층 네온 빌딩 숲
    var mainW = 0.125, secW = 0.080, ringW = 0.072;
    var V = [-0.93, -0.62, -0.21, 0.21, 0.62, 0.93], H = [-0.93, -0.62, -0.21, 0.21, 0.62, 0.93];
    function roadW(u) { var a = Math.abs(u); return a < 0.3 ? mainW : (a < 0.7 ? secW : ringW); }
    for (var i = 0; i < V.length; i++) gRoad(L, 'plasma', roadW(V[i]), [[V[i], -1.30], [V[i], 1.30]], { glow: V[i] < 0 ? [90, 220, 245] : [235, 120, 225] });
    for (var j = 0; j < H.length; j++) gRoad(L, 'plasma', roadW(H[j]), [[-1.30, H[j]], [1.30, H[j]]], { glow: H[j] < 0 ? [235, 120, 225] : [90, 220, 245] });
    L.grounds.push({ k: 'ringroad', r: 1.14, glow: [110, 230, 255] });
    var ncol = [110, 235, 255];
    addCross(L, -0.21, -0.21, mainW, mainW, ncol); addCross(L, 0.21, -0.21, mainW, mainW, ncol);
    addCross(L, -0.21, 0.21, mainW, mainW, ncol); addCross(L, 0.21, 0.21, mainW, mainW, ncol);
    // 중앙 광장 + 스파이어
    L.grounds.push({ k: 'plaza', u: 0, v: 0, r: 0.150, col: [40, 52, 92] });
    L.props.push({ k: 'spire', u: 0, v: 0, r: 0.055, h: 1.85, seed: 41, col: 1.5 });
    // 돔 4곳 (코어 주변)
    for (var d = 0; d < 4; d++) {
      var da = d * 1.57 + 0.4, dr = 0.47;
      var du = Math.cos(da) * dr, dv = Math.sin(da) * dr * 0.92;
      if (Math.hypot(du, dv) > 0.9) continue;
      L.props.push({ k: 'dome', u: du * 0.42, v: dv * 0.42, r: 0.075, h: 0.15, seed: (rng() * 999) | 0, col: rng(), c: rng() < 0.5 ? [108, 210, 245] : [176, 150, 245] });
    }
    var XB = [[-1.272, -0.972], [-0.884, -0.665], [-0.575, -0.278], [-0.144, 0.144], [0.278, 0.575], [0.665, 0.884], [0.972, 1.272]];
    for (var ci = 0; ci < 7; ci++) for (var cj = 0; cj < 7; cj++) {
      if (ci === 3 && cj === 3) continue;
      var x0 = XB[ci][0], x1 = XB[ci][1], y0 = XB[cj][0], y1 = XB[cj][1];
      var cx0 = (x0 + x1) / 2, cy0 = (y0 + y1) / 2, rr0 = Math.hypot(cx0, cy0);
      if (rr0 > 1.34) continue;
      if ((ci === 0 || ci === 6 || cj === 0 || cj === 6) && rng() < 0.58) continue;
      var tier = rr0 < 0.9 ? 'neon' : (rng() < 0.55 ? 'neon' : (rng() < 0.5 ? 'mid' : 'low'));
      blockFill(L, rng, x0, x1, y0, y1, tier);
    }
    // 로켓 발사대 · 프링(에너지 고리) · 신호등 · 가로등
    L.props.push({ k: 'rocket', u: -1.04, v: 1.04, h: 1.07, seed: 47, col: 1.5 });
    L.props.push({ k: 'fring', u: 1.04, v: 1.04, h: 0.92, rx: 0.22, seed: (rng() * 999) | 0, col: 1.5 });
    L.props.push({ k: 'fring', u: -1.04, v: -1.04, h: 0.84, rx: 0.19, seed: (rng() * 999) | 0, col: 1.5 });
    L.props.push({ k: 'signal', u: 0.150, v: 0.150, h: 0.27, seed: 1, col: 1.2 });
    L.props.push({ k: 'signal', u: -0.150, v: -0.150, h: 0.27, seed: 2, col: 1.2 });
    L.props.push({ k: 'lamp', u: 0.148, v: 0.56, h: 0.24, seed: 3, col: 1.2 });
    L.props.push({ k: 'lamp', u: -0.148, v: -0.56, h: 0.24, seed: 4, col: 1.2 });
    L.props.push({ k: 'lamp', u: 0.56, v: 0.148, h: 0.24, seed: 5, col: 1.2 });
    L.props.push({ k: 'lamp', u: -0.56, v: -0.148, h: 0.24, seed: 6, col: 1.2 });
    // 호버 카
    var lanes = [
      { axis: 0, lane: -0.172, dir: 1 }, { axis: 0, lane: -0.248, dir: -1 }, { axis: 0, lane: 0.248, dir: -1 }, { axis: 0, lane: 0.172, dir: 1 },
      { axis: 1, lane: -0.172, dir: -1 }, { axis: 1, lane: -0.248, dir: 1 }, { axis: 1, lane: 0.248, dir: 1 }, { axis: 1, lane: 0.172, dir: -1 },
      { axis: 0, lane: 0.592, dir: 1 }, { axis: 1, lane: -0.648, dir: -1 }
    ];
    for (var c = 0; c < 15; c++) {
      var ln = lanes[(rng() * lanes.length) | 0];
      L.dyn.push({ k: 'car', axis: ln.axis, dir: ln.dir, lane: ln.lane, speed: 0.18 + rng() * 0.16, phase: rng(), c: rng() < 0.5 ? [104, 224, 240] : [238, 118, 216], big: rng() < 0.3, hover: 0.12, span: 1.25 });
    }
  }

  function cityLayout(ct, civ, coast, coastDir) {
    var stage = U.clamp(civ.stage | 0, 0, 5);
    var key = Math.round(ct.lat * 1e4) + '_' + Math.round(ct.lon * 1e4) + '_' + stage + '_' + Math.round((ct.size || 0.4) * 5) + (coast ? 'c' + (coastDir === null ? -1 : Math.round(coastDir * 8 / U.TAU)) : '');
    if (cityCache[key]) return cityCache[key];
    var rng = cityRng(ct, stage);
    var sz = U.clamp((ct.size || 0.4), 0.25, 1.25);
    var L = { stage: stage, grounds: [], props: [], dyn: [], placed: [], coast: !!coast, coastDir: coastDir, seed: ((ct.lat * 99991) | 0) ^ ((ct.lon * 7717) | 0) };
    if (stage === 0) genPrimitive(L, rng, sz);
    else if (stage === 1) genAncient(L, rng, sz);
    else if (stage === 2) genMedieval(L, rng, sz);
    else if (stage === 3) genIndustrial(L, rng, sz);
    else if (stage === 4) genModern(L, rng, sz, coast, coastDir);
    else genSpace(L, rng, sz, coast);
    L.props.sort(function (a, b) { return a.v - b.v; });
    if (Object.keys(cityCache).length > 280) cityCache = {};
    cityCache[key] = L;
    return L;
  }

  /* 빙의 이동 충돌: 근처 도시의 건물·성벽 발자국에 들어가면 막는다 (슬라이딩은 ui.js에서 처리) */
  R.blockedAt = function (st, p, lat, lon) {
    if (!st || !p) return false;
    for (var i = 0; i < p.civs.length; i++) {
      var civ = SIM.civ(st, p.civs[i]);
      if (!civ || !civ.alive) continue;
      for (var k = 0; k < civ.cities.length; k++) {
        var ct = civ.cities[k];
        var rcW = cityRcOf(ct.size);
        var dLat = lat - ct.lat;
        var dLon = _wrapPi(lon - ct.lon) * Math.cos(ct.lat);
        if (Math.abs(dLat) > rcW * 1.2 || Math.abs(dLon) > rcW * 1.2) continue;
        var u = dLon / rcW, v = -dLat / rcW;
        if (u * u + v * v > 1.08) continue;
        var coastB = false, coastDirB = null;
        if (R.planet && (R.planet.sea || 0) > 0.01 && R.surf) {
          var prbB = rcW * 3.6;
          for (var dbb = 0; dbb < 6 && !coastB; dbb++) {
            var ab = dbb * (U.TAU / 6) + (ct.lat + ct.lon) * 1.7;
            var laB = ct.lat + Math.sin(ab) * prbB, loB = ct.lon + Math.cos(ab) * prbB / Math.max(0.25, Math.cos(ct.lat));
            if (sampleSurf(R.surf, laB, loB).h < R.planet.sea) { coastB = true; coastDirB = ab; }
          }
        }
        var L = cityLayout(ct, civ, coastB, coastDirB);
        for (var pi = 0; pi < L.props.length; pi++) {
          var pr = L.props[pi], kind = pr.k;
          var dx = u - pr.u, dz = v - pr.v;
          var ang = pr.ang || 0, cs = Math.cos(ang), sn = Math.sin(ang);
          var du = dx * cs + dz * sn, dv = -dx * sn + dz * cs;
          if (kind === 'bld' || kind === 'tower' || kind === 'castle' || kind === 'cathedral' || kind === 'factory' || kind === 'clocktower' || kind === 'stall' || kind === 'gate' || kind === 'rocket' || kind === 'landmark') {
            var w = pr.w || (pr.r ? pr.r * 1.5 : 0.14), d = pr.d || (pr.r ? pr.r * 1.5 : 0.12);
            if (Math.abs(du) < w * 0.5 + 0.025 && Math.abs(dv) < d * 0.5 + 0.025) return true;
          } else if (kind === 'hut' || kind === 'tent' || kind === 'dome' || kind === 'spire' || kind === 'fountain' || kind === 'fire') {
            var rad = (pr.r || 0.06) * (kind === 'tent' ? 1.0 : 1.1) + 0.025;
            if (du * du + dv * dv < rad * rad) return true;
          } else if (kind === 'ziggurat' || kind === 'obelisk') {
            var zw = (pr.w || 0.12) * 0.55 + 0.025, zd = (pr.d || 0.12) * 0.55 + 0.025;
            if (Math.abs(du) < zw && Math.abs(dv) < zd) return true;
          } else if (kind === 'wallseg') {
            if (Math.abs(du) < (pr.len || 0.4) * 0.5 + 0.02 && Math.abs(dv) < 0.055) return true;
          }
        }
      }
    }
    return false;
  };

  var CITY_EFF_R = { lightning: 0.032, quake: 0.07, smoke: 0.06, meteor: 0.05, volcano: 0.045, blackhole: 0.085, beast: 0.028 };
  function angDistLL(aLat, aLon, bLat, bLon) {
    var d = Math.sin(aLat) * Math.sin(bLat) + Math.cos(aLat) * Math.cos(bLat) * Math.cos(aLon - bLon);
    return Math.acos(U.clamp(d, -1, 1));
  }

  function drawCities2D(st, p, view, t) {
    var ctx = R.ctx, c = cam(view);
    var pitch = U.clamp(view.pitch, -1.2, 1.2);
    var spin = view.spin || 0;
    var effects = SIM.effectsOn(st, p.id) || [];
    if (!R.cityFx) R.cityFx = {};
    var surf = R.surf;
    for (var i = 0; i < p.civs.length; i++) {
      var civ = SIM.civ(st, p.civs[i]);
      if (!civ || !civ.alive) continue;
      var col = U.hexC(civ.color || '#8fd8ff');
      for (var k = 0; k < civ.cities.length; k++) {
        var ct = civ.cities[k];
        var v = llToView(view, ct.lat, ct.lon + spin, pitch);
        if (v[2] < 0.03) continue;
        var pp = proj(c, v[0], v[1], v[2]);
        if (!pp) continue;
        if (pp.x < -150 || pp.x > R.w + 150 || pp.y < -170 || pp.y > R.h + 90) continue;
        var facing = Math.max(0, v[2]);
        var rp = Math.max(1.2, pp.s * cityRcOf(ct.size));
        if (pp.x > -30 && pp.x < R.w + 30 && pp.y > -30 && pp.y < R.h + 30) {
          R.screenPicks.push({ kind: 'city', id: civ.id, x: pp.x, y: pp.y, r: U.clamp(Math.max(26, rp * 1.15), 26, 48) });
        }
        if (rp < 9.5) {
          // 먼 거리: 부드러운 도시 불빛
          ctx.save();
          ctx.globalCompositeOperation = 'lighter';
          var hr = Math.max(4, rp * 2.6);
          var halo = ctx.createRadialGradient(pp.x, pp.y, 0, pp.x, pp.y, hr);
          halo.addColorStop(0, 'rgba(' + col[0] + ',' + col[1] + ',' + col[2] + ',' + (0.34 + facing * 0.45) + ')');
          halo.addColorStop(0.45, 'rgba(' + col[0] + ',' + col[1] + ',' + col[2] + ',' + (0.14 * facing) + ')');
          halo.addColorStop(1, 'rgba(' + col[0] + ',' + col[1] + ',' + col[2] + ',0)');
          ctx.fillStyle = halo;
          ctx.beginPath(); ctx.arc(pp.x, pp.y, hr, 0, TAU); ctx.fill();
          ctx.fillStyle = 'rgba(255,244,214,' + (0.55 + facing * 0.4) + ')';
          ctx.beginPath(); ctx.arc(pp.x, pp.y, Math.max(0.9, rp * 0.55), 0, TAU); ctx.fill();
          ctx.restore();
          continue;
        }
        // 해안 도시 판별 (주변에 바다가 있는지 + 방향) — 도시 반지름(rc)에 비례해 탐색
        var coast = false, coastDir = null;
        if (surf && p.sea > 0.01) {
          var prbC = cityRcOf(ct.size) * 3.6;
          for (var da = 0; da < 6 && !coast; da++) {
            var aa = da * (U.TAU / 6) + (ct.lat + ct.lon) * 1.7;
            var la2 = ct.lat + Math.sin(aa) * prbC, lo2 = ct.lon + Math.cos(aa) * prbC / Math.max(0.25, Math.cos(ct.lat));
            var sx2 = Math.floor(((lo2 + Math.PI) / U.TAU) * surf.w); sx2 = ((sx2 % surf.w) + surf.w) % surf.w;
            var sy2 = U.clamp(Math.floor((0.5 - la2 / Math.PI) * surf.h), 0, surf.h - 1);
            if (surf.hgt[sy2 * surf.w + sx2] < p.sea) { coast = true; coastDir = aa; }
          }
        }
        var L = cityLayout(ct, civ, coast, coastDir);
        var key = 'c' + Math.round(ct.lat * 1e4) + '_' + Math.round(ct.lon * 1e4);
        var fx = R.cityFx[key];
        if (!fx) fx = R.cityFx[key] = { seen: {}, shakeUntil: 0, shakeAmp: 0, collapse: 0, debris: [], smokeUntil: 0, seed: (ct.lat * 7919) | 0 };
        // 충격·번개·지진·운석 → 도시 흔들림·붕괴·파편·연기
        for (var e = 0; e < effects.length; e++) {
          var ef = effects[e];
          var rr0 = CITY_EFF_R[ef.type]; if (!rr0) continue;
          if (fx.seen[ef.id]) continue;
          fx.seen[ef.id] = 1;
          var dd0 = angDistLL(ef.lat || 0, ef.lon || 0, ct.lat, ct.lon);
          var cr = 0.012 + (ct.size || 0.4) * 0.016;
          if (dd0 > rr0 + cr) continue;
          var ff = U.sat(1 - dd0 / (rr0 + cr));
          fx.shakeUntil = Math.max(fx.shakeUntil || 0, t + 0.9 + 0.9 * ff);
          fx.shakeAmp = Math.max(fx.shakeAmp || 0, 0.6 + ff);
          fx.collapse = Math.min(1, fx.collapse + 0.16 + 0.5 * ff);
          fx.smokeUntil = Math.max(fx.smokeUntil || 0, t + 4.0 + 2.2 * ff);
          var dn = Math.round(5 + 11 * ff);
          var rngD = U.mulberry32((((ef.id | 0) * 9973 + key.length * 37 + e) >>> 0));
          for (var dk = 0; dk < dn; dk++) {
            var an = rngD() * U.TAU, rad = rngD() * 0.5;
            fx.debris.push({
              u: Math.cos(an) * rad, v: Math.sin(an) * rad, t0: t + dk * 0.015,
              vx: Math.cos(an) * (0.25 + rngD() * 0.75), vy: Math.sin(an) * (0.2 + rngD() * 0.6) - 0.25,
              vz: 0.35 + rngD() * 0.95, rot: rngD() * 6.28, vr: (rngD() - 0.5) * 9,
              sz: 0.028 + rngD() * 0.045, life: 0.85 + rngD() * 0.75, tone: rngD()
            });
          }
          if (fx.debris.length > 70) fx.debris.splice(0, fx.debris.length - 70);
          if (Object.keys(fx.seen).length > 48) fx.seen = {};
        }
        drawCity2D(ctx, pp.x, pp.y, rp * 1.22, L, civ, ct, facing, t, fx, col);
      }
    }
  }

  function drawCity2D(ctx, x, y, rr, L, civ, ct, facing, t, fx, col) {
    var detail = rr >= 26 ? 2 : (rr >= 14 ? 1 : 0);
    var lumK = 0.74 + 0.34 * facing;
    var shkA = 0;
    if (t < (fx.shakeUntil || 0)) {
      var kk = U.sat((fx.shakeUntil - t) / 1.2);
      shkA = (fx.shakeAmp || 1) * kk;
      x += Math.sin(t * 61 + fx.seed) * rr * 0.035 * shkA;
      y += Math.cos(t * 53 + fx.seed * 1.7) * rr * 0.02 * shkA;
    }
    var collapse = U.clamp(fx.collapse, 0, 1);

    function css(cc, f, a) {
      var r = Math.min(255, cc[0] * f * lumK) | 0, g = Math.min(255, cc[1] * f * lumK) | 0, b = Math.min(255, cc[2] * f * lumK) | 0;
      return 'rgba(' + r + ',' + g + ',' + b + ',' + (a === undefined ? 1 : a) + ')';
    }
    function sx(u, v) { return x + (u + v * 0.20) * rr; }
    function sy(v, h) { return y + (v * 0.88 - (h || 0) * 0.62) * rr; }
    function quadg(u1, v1, h1, u2, v2, h2, u3, v3, h3, u4, v4, h4, fill) {
      ctx.beginPath();
      ctx.moveTo(sx(u1, v1), sy(v1, h1));
      ctx.lineTo(sx(u2, v2), sy(v2, h2));
      ctx.lineTo(sx(u3, v3), sy(v3, h3));
      ctx.lineTo(sx(u4, v4), sy(v4, h4));
      ctx.closePath();
      ctx.fillStyle = fill; ctx.fill();
    }
    function lineg(u1, v1, h1, u2, v2, h2, stroke, lw) {
      ctx.beginPath();
      ctx.moveTo(sx(u1, v1), sy(v1, h1));
      ctx.lineTo(sx(u2, v2), sy(v2, h2));
      ctx.strokeStyle = stroke; ctx.lineWidth = lw; ctx.stroke();
    }
    function drawChimney(u, v, baseH, chH, seed) {
      chH = +chH || 0.06;
      var ww = 0.032, dd = 0.032, hh = baseH + chH;
      quadg(u + ww, v - dd, baseH, u + ww, v + dd, baseH, u + ww, v + dd, hh, u + ww, v - dd, hh, css([92, 82, 78], 0.72, 1));
      quadg(u - ww, v + dd, baseH, u + ww, v + dd, baseH, u + ww, v + dd, hh, u - ww, v + dd, hh, css([122, 108, 102], 1, 1));
      quadg(u - ww, v - dd, hh, u + ww, v - dd, hh, u + ww, v + dd, hh, u - ww, v + dd, hh, css([54, 46, 44], 1, 1));
      if (detail >= 1) {
        var cx0 = sx(u, v), cy0 = sy(v, hh);
        for (var s = 0; s < 3; s++) {
          var ph = (t * 0.35 + s * 0.33 + (seed % 17) * 0.07) % 1;
          var srr = rr * (0.045 + ph * 0.09);
          var ax2 = cx0 + Math.sin(t * 1.3 + s * 2.1 + seed) * rr * 0.03 + ph * rr * 0.10;
          var ay2 = cy0 - ph * rr * 0.34;
          var sg = ctx.createRadialGradient(ax2, ay2, 0, ax2, ay2, srr);
          sg.addColorStop(0, 'rgba(214,210,206,' + ((1 - ph) * 0.34).toFixed(3) + ')');
          sg.addColorStop(1, 'rgba(170,166,162,0)');
          ctx.fillStyle = sg; ctx.beginPath(); ctx.arc(ax2, ay2, srr, 0, TAU); ctx.fill();
        }
      }
    }
    function drawRubble(p) {
      var rngR = U.mulberry32(((p.seed * 7919 + 13) >>> 0));
      var sz = Math.max(p.w || 0.1, p.d || 0.1);
      for (var i = 0; i < 5; i++) {
        var ux = (p.u || 0) + (rngR() - 0.5) * (p.w || 0.12), vy = (p.v || 0) + (rngR() - 0.5) * (p.d || 0.12);
        var rad = sz * (0.22 + rngR() * 0.28);
        var px2 = sx(ux, vy), py2 = sy(vy, 0);
        var tone = 66 + rngR() * 50;
        ctx.fillStyle = css([tone + 14, tone + 4, tone - 8], 1, 0.95);
        ctx.beginPath(); ctx.ellipse(px2, py2, rad * rr, rad * 0.62 * rr, rngR() * 3, 0, TAU); ctx.fill();
        ctx.fillStyle = css([tone + 46, tone + 36, tone + 18], 1, 0.7);
        ctx.beginPath(); ctx.ellipse(px2 - rad * rr * 0.22, py2 - rad * rr * 0.16, rad * rr * 0.45, rad * rr * 0.24, rngR() * 3, 0, TAU); ctx.fill();
      }
      if (t < (fx.smokeUntil || 0)) {
        var gl = 0.5 + 0.5 * Math.sin(t * 9 + p.seed);
        var gx = sx(p.u || 0, p.v || 0), gy = sy(p.v || 0, 0);
        var gr = ctx.createRadialGradient(gx, gy, 0, gx, gy, rr * 0.16);
        gr.addColorStop(0, 'rgba(255,150,60,' + (0.35 * gl).toFixed(3) + ')');
        gr.addColorStop(1, 'rgba(255,90,30,0)');
        ctx.fillStyle = gr; ctx.beginPath(); ctx.arc(gx, gy, rr * 0.16, 0, TAU); ctx.fill();
      }
    }
    function drawWindowsSouth(u, v, w, d, h, p) {
      var rx0 = sx(u - w / 2, v + d / 2);
      var ryBot = sy(v + d / 2, 0);
      var wpx = w * rr, hpx = h * 0.62 * rr;
      var cols = p.win === 2 ? Math.max(1, Math.min(5, Math.round(wpx / Math.max(3.2, rr * 0.05)))) : Math.max(1, Math.min(4, Math.round(wpx / Math.max(4, rr * 0.07))));
      var rows = Math.max(1, Math.min(p.win === 2 ? 9 : 4, Math.round(hpx / Math.max(3.2, rr * 0.08))));
      var cw = wpx / cols, chh = hpx / rows;
      var wwid = cw * 0.56, whei = chh * 0.5;
      if (wwid < 1.3 || whei < 1.3) return;
      var darkA = 0.40 + 0.22 * lumK;
      for (var r = 0; r < rows; r++) {
        for (var c2 = 0; c2 < cols; c2++) {
          var hv = ((p.seed * 31 + r * 17 + c2 * 13 + 7) % 100) / 100;
          var lit = hv < (p.lit || 0.3);
          var wx = rx0 + (cols - 1 - c2) * cw + (cw - wwid) / 2;
          var wy = ryBot - (r + 1) * chh + (chh - whei) / 2;
          if (lit) {
            var fl = 0.82 + 0.18 * Math.sin(t * 2.2 + hv * 40 + p.seed);
            ctx.fillStyle = p.winCol ? css(p.winCol, 1, 0.95 * fl) : 'rgba(255,224,140,' + (0.95 * fl).toFixed(3) + ')';
          } else {
            ctx.fillStyle = p.winCol ? 'rgba(16,26,48,' + darkA.toFixed(3) + ')' : 'rgba(22,32,52,' + darkA.toFixed(3) + ')';
          }
          ctx.fillRect(wx, wy, wwid, whei);
        }
      }
    }
    function drawFlag(u, v, h, stroke, seed) {
      var fpx = sx(u, v), fpy = sy(v, h);
      var poleH = rr * 0.15;
      ctx.strokeStyle = 'rgba(70,62,54,0.95)'; ctx.lineWidth = Math.max(1, rr * 0.014);
      ctx.beginPath(); ctx.moveTo(fpx, fpy); ctx.lineTo(fpx, fpy - poleH); ctx.stroke();
      var wv = Math.sin(t * 5 + seed) * rr * 0.02;
      ctx.fillStyle = stroke;
      ctx.beginPath();
      ctx.moveTo(fpx, fpy - poleH);
      ctx.quadraticCurveTo(fpx + rr * 0.07, fpy - poleH + rr * 0.02 + wv, fpx + rr * 0.13, fpy - poleH + rr * 0.05 + wv * 1.4);
      ctx.lineTo(fpx, fpy - poleH + rr * 0.095);
      ctx.closePath(); ctx.fill();
    }
    function drawBld(p) {
      if ((p.col !== undefined) && p.col < collapse) { drawRubble(p); return; }
      var u = p.u, v = p.v, w = p.w, d = p.d, h = p.h;
      var sh = h * 0.5;
      quadg(u - w / 2 + sh * 0.55, v - d / 2 + sh * 0.42, 0, u + w / 2 + sh * 0.55, v - d / 2 + sh * 0.42, 0,
        u + w / 2 + sh * 0.55, v + d / 2 + sh * 0.42, 0, u - w / 2 + sh * 0.55, v + d / 2 + sh * 0.42, 0,
        'rgba(6,10,22,' + (0.26 * (0.55 + 0.45 * lumK)).toFixed(3) + ')');
      // 동쪽 벽
      quadg(u + w / 2, v - d / 2, 0, u + w / 2, v + d / 2, 0, u + w / 2, v + d / 2, h, u + w / 2, v - d / 2, h, css(p.wc, 0.56, 1));
      // 남쪽 벽
      quadg(u - w / 2, v + d / 2, 0, u + w / 2, v + d / 2, 0, u + w / 2, v + d / 2, h, u - w / 2, v + d / 2, h, css(p.wc, p.beams ? 0.98 : 0.85, 1));
      if (p.beams && detail >= 1) {
        var bcol = css([92, 66, 42], 1, 0.9);
        var bl = Math.max(1, rr * 0.011);
        lineg(u - w / 2, v + d / 2, 0, u - w / 2, v + d / 2, h, bcol, bl);
        lineg(u + w / 2, v + d / 2, 0, u + w / 2, v + d / 2, h, bcol, bl);
        lineg(u, v + d / 2, 0, u, v + d / 2, h, bcol, bl);
        lineg(u - w / 2, v + d / 2, h * 0.52, u + w / 2, v + d / 2, h * 0.52, bcol, bl);
      }
      if (detail >= 2 && p.win) drawWindowsSouth(u, v, w, d, h, p);
      // 지붕
      if (p.rt === 1) {
        var rise = p.rise || Math.min(w, d) * 0.40;
        quadg(u - w / 2, v - d / 2, h, u + w / 2, v - d / 2, h, u + w / 2, v, h + rise, u - w / 2, v, h + rise, css(p.rc, 1.14, 1));
        quadg(u - w / 2, v + d / 2, h, u + w / 2, v + d / 2, h, u + w / 2, v, h + rise, u - w / 2, v, h + rise, css(p.rc, 0.94, 1));
        lineg(u - w / 2, v, h + rise, u + w / 2, v, h + rise, css(p.rc, 1.32, 0.85), Math.max(1, rr * 0.014));
      } else if (p.rt === 2) {
        var rise2 = p.rise || Math.min(w, d) * 0.62;
        quadg(u - w / 2, v - d / 2, h, u + w / 2, v - d / 2, h, u, v, h + rise2, u, v, h + rise2, css(p.rc, 1.16, 1));
        quadg(u - w / 2, v + d / 2, h, u + w / 2, v + d / 2, h, u, v, h + rise2, u, v, h + rise2, css(p.rc, 0.92, 1));
        quadg(u - w / 2, v - d / 2, h, u - w / 2, v + d / 2, h, u, v, h + rise2, u, v, h + rise2, css(p.rc, 0.66, 1));
        quadg(u + w / 2, v - d / 2, h, u + w / 2, v + d / 2, h, u, v, h + rise2, u, v, h + rise2, css(p.rc, 0.82, 1));
      } else {
        quadg(u - w / 2, v - d / 2, h, u + w / 2, v - d / 2, h, u + w / 2, v + d / 2, h, u - w / 2, v + d / 2, h, css(p.rc, 1.0, 1));
        lineg(u - w / 2, v + d / 2, h, u + w / 2, v + d / 2, h, css(p.wc, 0.55, 0.9), Math.max(1, rr * 0.014));
        if (p.neon && detail >= 1) {
          var nc = css(p.neon, 1, 0.95);
          ctx.save(); ctx.shadowColor = css(p.neon, 1, 0.9); ctx.shadowBlur = rr * 0.06;
          lineg(u - w / 2, v + d / 2, h + 0.004, u - w / 2, v - d / 2, h + 0.004, nc, Math.max(1.4, rr * 0.022));
          lineg(u - w / 2, v - d / 2, h + 0.004, u + w / 2, v - d / 2, h + 0.004, nc, Math.max(1.4, rr * 0.022));
          ctx.restore();
        }
      }
      if (p.spire) {
        var rTop = h + (p.rt === 2 ? (p.rise || Math.min(w, d) * 0.62) : 0);
        lineg(u, v, rTop, u, v, rTop + p.spire, css(p.wc, 0.9, 0.95), Math.max(1, rr * 0.016));
        if (detail >= 1) {
          var bl2 = 0.55 + 0.45 * Math.sin(t * 3.2 + p.seed);
          ctx.fillStyle = 'rgba(255,84,84,' + bl2.toFixed(3) + ')';
          ctx.beginPath(); ctx.arc(sx(u, v), sy(v, rTop + p.spire), Math.max(1, rr * 0.018), 0, TAU); ctx.fill();
        }
      }
      if (p.ch) drawChimney(u + w * 0.22, v - d * 0.16, h, p.ch, p.seed);
    }

    function drawTree(p) {
      var u = p.u, v = p.v, r = p.r || 0.05;
      var px2 = sx(u, v), py2 = sy(v, 0);
      var pr = r * rr;
      ctx.fillStyle = 'rgba(8,14,10,' + (0.28 * lumK).toFixed(3) + ')';
      ctx.beginPath(); ctx.ellipse(px2 + pr * 0.35, py2 + pr * 0.22, pr * 0.95, pr * 0.42, 0, 0, TAU); ctx.fill();
      if (p.kind === 1) {
        var th = pr * 3.2;
        lineg(u, v, 0, u, v, th * 0.55, css([86, 66, 44], 1, 0.9), Math.max(1, pr * 0.22));
        ctx.fillStyle = css([26, 78, 42], 1, 1);
        ctx.beginPath(); ctx.ellipse(px2, py2 - th * 0.72, pr * 0.62, pr * 1.15, 0, 0, TAU); ctx.fill();
        ctx.fillStyle = css([58, 130, 66], 1, 0.85);
        ctx.beginPath(); ctx.ellipse(px2 - pr * 0.16, py2 - th * 0.82, pr * 0.32, pr * 0.68, 0, 0, TAU); ctx.fill();
      } else {
        var th2 = pr * (p.kind === 3 ? 1.1 : 0.85);
        lineg(u, v, 0, u, v, th2 * 0.6, css([94, 70, 46], 1, 0.9), Math.max(1, pr * 0.24));
        ctx.fillStyle = css([26, 74, 38], 1, 1);
        ctx.beginPath(); ctx.arc(px2, py2 - th2, pr * 1.05, 0, TAU); ctx.fill();
        ctx.fillStyle = css([58, 126, 62], 1, 1);
        ctx.beginPath(); ctx.arc(px2 - pr * 0.16, py2 - th2 - pr * 0.16, pr * 0.86, 0, TAU); ctx.fill();
        ctx.fillStyle = css([112, 178, 94], 1, 0.78);
        ctx.beginPath(); ctx.arc(px2 - pr * 0.34, py2 - th2 - pr * 0.36, pr * 0.42, 0, TAU); ctx.fill();
      }
    }
    function drawHut(p) {
      if (p.col < collapse) { drawRubble({ u: p.u, v: p.v, w: p.r * 1.4, d: p.r * 1.4, seed: p.seed }); return; }
      var u = p.u, v = p.v, r = p.r, h = p.h;
      var px2 = sx(u, v), py2 = sy(v, 0);
      var pr = r * rr, hh = h * 0.62 * rr;
      ctx.fillStyle = 'rgba(8,12,10,' + (0.3 * lumK).toFixed(3) + ')';
      ctx.beginPath(); ctx.ellipse(px2 + pr * 0.4, py2 + pr * 0.2, pr * 1.05, pr * 0.45, 0, 0, TAU); ctx.fill();
      ctx.fillStyle = css([150, 112, 72], 0.86, 1);
      ctx.beginPath(); ctx.ellipse(px2, py2, pr, pr * 0.55, 0, 0, Math.PI); ctx.lineTo(px2 - pr, py2 - hh * 0.6); ctx.ellipse(px2, py2 - hh * 0.6, pr, pr * 0.55, 0, Math.PI, 0, true); ctx.closePath(); ctx.fill();
      ctx.fillStyle = css([186, 152, 92], 1, 1);
      ctx.beginPath(); ctx.moveTo(px2 - pr * 1.12, py2 - hh * 0.62); ctx.lineTo(px2, py2 - hh * 1.55); ctx.lineTo(px2 + pr * 1.12, py2 - hh * 0.62);
      ctx.quadraticCurveTo(px2, py2 - hh * 0.42, px2 - pr * 1.12, py2 - hh * 0.62); ctx.closePath(); ctx.fill();
      ctx.fillStyle = css([222, 190, 122], 1, 0.75);
      ctx.beginPath(); ctx.moveTo(px2, py2 - hh * 1.55); ctx.lineTo(px2 - pr * 1.12, py2 - hh * 0.62); ctx.quadraticCurveTo(px2 - pr * 0.5, py2 - hh * 0.55, px2 - pr * 0.22, py2 - hh * 0.6); ctx.closePath(); ctx.fill();
      ctx.fillStyle = 'rgba(46,32,20,0.85)';
      ctx.beginPath(); ctx.ellipse(px2, py2 - hh * 0.04, pr * 0.24, hh * 0.32, 0, Math.PI, 0); ctx.lineTo(px2 + pr * 0.24, py2); ctx.lineTo(px2 - pr * 0.24, py2); ctx.fill();
    }
    function drawTent(p) {
      if (p.col < collapse) { drawRubble({ u: p.u, v: p.v, w: p.r * 1.4, d: p.r * 1.4, seed: p.seed }); return; }
      var u = p.u, v = p.v, r = p.r, h = p.h;
      var px2 = sx(u, v), py2 = sy(v, 0), pr = r * rr, hh = h * 0.62 * rr;
      ctx.fillStyle = 'rgba(8,12,10,' + (0.28 * lumK).toFixed(3) + ')';
      ctx.beginPath(); ctx.ellipse(px2 + pr * 0.4, py2 + pr * 0.22, pr * 1.15, pr * 0.44, 0, 0, TAU); ctx.fill();
      ctx.fillStyle = css(p.c, 0.72, 1);
      ctx.beginPath(); ctx.moveTo(px2 - pr, py2); ctx.lineTo(px2 + pr * 0.25, py2 - hh * 1.5); ctx.lineTo(px2 + pr, py2); ctx.closePath(); ctx.fill();
      ctx.fillStyle = css(p.c, 1.05, 1);
      ctx.beginPath(); ctx.moveTo(px2 - pr, py2); ctx.lineTo(px2 + pr * 0.25, py2 - hh * 1.5); ctx.lineTo(px2 + pr * 0.1, py2); ctx.closePath(); ctx.fill();
      ctx.strokeStyle = css(p.c, 0.6, 0.9); ctx.lineWidth = Math.max(1, rr * 0.014);
      ctx.beginPath(); ctx.moveTo(px2 - pr, py2); ctx.lineTo(px2 + pr, py2); ctx.stroke();
      ctx.fillStyle = 'rgba(40,28,18,0.8)';
      ctx.beginPath(); ctx.moveTo(px2 - pr * 0.1, py2); ctx.lineTo(px2 + pr * 0.22, py2 - hh * 0.9); ctx.lineTo(px2 + pr * 0.42, py2); ctx.closePath(); ctx.fill();
    }
    function drawShaft(u, v, h) {
      var w = 0.04;
      quadg(u + w, v - w, 0, u + w, v + w, 0, u + w, v + w, h, u + w, v - w, h, css([120, 112, 104], 0.66, 1));
      quadg(u - w, v + w, 0, u + w, v + w, 0, u + w, v + w, h, u - w, v + w, h, css([172, 162, 148], 1, 1));
      quadg(u - w, v - w, h, u + w, v - w, h, u + w, v + w, h, u - w, v + w, h, css([214, 206, 190], 1, 1));
    }

    // ---- 도시 바닥 (지형 위에 자연스럽게 깔리는 기단) ----
    (function () {
      var gx0 = x, gy0 = y, gr0 = rr * 1.02;
      var gc1, gc2;
      if (L.stage <= 2) { gc1 = [166, 146, 108]; gc2 = [150, 132, 98]; }
      else if (L.stage === 3) { gc1 = [118, 112, 104]; gc2 = [100, 96, 92]; }
      else if (L.stage === 4) { gc1 = [132, 136, 138]; gc2 = [116, 120, 124]; }
      else { gc1 = [34, 44, 78]; gc2 = [20, 28, 54]; }
      var bg = ctx.createRadialGradient(gx0, gy0, gr0 * 0.18, gx0, gy0, gr0);
      bg.addColorStop(0, css(gc1, 1, L.stage >= 5 ? 0.82 : 0.62));
      bg.addColorStop(0.72, css(gc2, 1, L.stage >= 5 ? 0.74 : 0.5));
      bg.addColorStop(1, css(gc2, 1, 0));
      ctx.fillStyle = bg;
      ctx.beginPath(); ctx.ellipse(gx0, gy0, gr0, gr0 * 0.88, 0, 0, TAU); ctx.fill();
      if (L.stage >= 5) {
        ctx.save(); ctx.globalCompositeOperation = 'lighter';
        ctx.strokeStyle = 'rgba(110,235,255,0.32)'; ctx.lineWidth = Math.max(1, rr * 0.02);
        ctx.beginPath(); ctx.ellipse(gx0, gy0, gr0 * 0.88, gr0 * 0.78, 0, 0, TAU); ctx.stroke();
        ctx.restore();
      }
    })();
    // ---- 지면 ----
    for (var gi = 0; gi < L.grounds.length; gi++) {
      var g = L.grounds[gi];
      if (g.k === 'plaza') {
        ctx.beginPath(); ctx.ellipse(sx(g.u, g.v), sy(g.v, 0), g.r * rr, g.r * 0.82 * rr, 0, 0, TAU);
        ctx.fillStyle = css(g.col, 1, 1); ctx.fill();
        ctx.strokeStyle = css(g.col, 0.72, 0.9); ctx.lineWidth = Math.max(1, rr * 0.02); ctx.stroke();
        ctx.strokeStyle = css(g.col, 0.8, 0.55); ctx.lineWidth = Math.max(1, rr * 0.012);
        ctx.beginPath(); ctx.ellipse(sx(g.u, g.v), sy(g.v, 0), g.r * 0.62 * rr, g.r * 0.50 * rr, 0, 0, TAU); ctx.stroke();
      } else if (g.k === 'park') {
        var gpx = sx(g.u, g.v), gpy = sy(g.v, 0), grx = g.r * rr, gry = g.r * 0.82 * rr;
        ctx.beginPath(); ctx.ellipse(gpx, gpy, grx, gry, 0, 0, TAU);
        var gc = ctx.createRadialGradient(gpx - grx * 0.3, gpy - gry * 0.3, 0, gpx, gpy, grx);
        gc.addColorStop(0, css([86, 156, 78], 1, 1)); gc.addColorStop(1, css([46, 112, 58], 1, 1));
        ctx.fillStyle = gc; ctx.fill();
        ctx.beginPath(); ctx.ellipse(gpx + grx * 0.25, gpy + gry * 0.16, grx * 0.42, gry * 0.28, 0.3, 0, TAU);
        ctx.fillStyle = 'rgba(84,168,206,0.9)'; ctx.fill();
        ctx.fillStyle = 'rgba(220,246,255,0.55)';
        ctx.beginPath(); ctx.ellipse(gpx + grx * 0.19, gpy + gry * 0.11, grx * 0.16, gry * 0.06, 0.3, 0, TAU); ctx.fill();
        ctx.beginPath(); ctx.ellipse(gpx, gpy, grx * 0.78, gry * 0.64, 0.4, 0.2, 2.4);
        ctx.strokeStyle = css([214, 198, 160], 1, 0.85); ctx.lineWidth = Math.max(1, rr * 0.035); ctx.stroke();
        var rngP = U.mulberry32(g.seed || 7);
        for (var pt = 0; pt < 6; pt++) {
          var pa2 = rngP() * U.TAU, pr2 = (0.35 + rngP() * 0.5) * g.r;
          var tx2 = sx(g.u + Math.cos(pa2) * pr2, g.v + Math.sin(pa2) * pr2 * 0.82);
          var ty2 = sy(g.v + Math.sin(pa2) * pr2 * 0.82, 0);
          var tr2 = Math.max(1.5, rr * 0.055);
          ctx.fillStyle = css([28, 78, 40], 0.8, 1);
          ctx.beginPath(); ctx.arc(tx2 + tr2 * 0.25, ty2 + tr2 * 0.3, tr2, 0, TAU); ctx.fill();
          ctx.fillStyle = css([64, 138, 66], 1.1, 1);
          ctx.beginPath(); ctx.arc(tx2, ty2, tr2, 0, TAU); ctx.fill();
          ctx.fillStyle = css([118, 184, 100], 1.15, 0.72);
          ctx.beginPath(); ctx.arc(tx2 - tr2 * 0.3, ty2 - tr2 * 0.32, tr2 * 0.48, 0, TAU); ctx.fill();
        }
      } else if (g.k === 'field') {
        ctx.save();
        ctx.translate(sx(g.u, g.v), sy(g.v, 0));
        ctx.rotate(g.ang || 0);
        var fw = g.w * rr, fd = g.d * rr;
        ctx.fillStyle = css(g.c1, 1, 0.95); ctx.fillRect(-fw / 2, -fd / 2, fw, fd);
        ctx.fillStyle = css(g.c2, 1, 0.85);
        var stp = Math.max(2, fw / 7);
        for (var sx3 = -fw / 2 + stp * 0.4; sx3 < fw / 2; sx3 += stp) ctx.fillRect(sx3, -fd / 2 + 1, stp * 0.42, fd - 2);
        ctx.strokeStyle = css([60, 48, 30], 1, 0.55); ctx.lineWidth = Math.max(1, rr * 0.012);
        ctx.strokeRect(-fw / 2, -fd / 2, fw, fd);
        ctx.restore();
      } else if (g.k === 'strip') {
        var spx = sx(g.u, g.v), spy = sy(g.v, 0.003);
        ctx.save(); ctx.fillStyle = css(g.col || [236, 240, 246], 1, 0.9);
        ctx.fillRect(spx - g.w * rr * 0.5, spy - g.d * rr * 0.5, g.w * rr, g.d * rr); ctx.restore();
      } else if (g.k === 'road') {
        ctx.lineCap = 'round'; ctx.lineJoin = 'round';
        var rw = g.w * rr;
        var baseCol, edgeCol;
        if (g.kind === 'dirt') { baseCol = css([136, 104, 68], 1, 0.85); edgeCol = css([96, 72, 46], 1, 0.45); }
        else if (g.kind === 'stone' || g.kind === 'cobble') { baseCol = css(g.kind === 'stone' ? [198, 182, 144] : [142, 134, 122], 1, 0.92); edgeCol = css([70, 64, 56], 1, 0.5); }
        else if (g.kind === 'plasma') { baseCol = 'rgba(14,20,40,0.92)'; edgeCol = 'rgba(' + g.glow[0] + ',' + g.glow[1] + ',' + g.glow[2] + ',0.95)'; }
        else { baseCol = css([58, 62, 72], 1, 0.96); edgeCol = css([168, 172, 180], 1, 0.55); }
        var drawPath = function (lineW, col) {
          ctx.beginPath();
          for (var pi2 = 0; pi2 < g.pts.length; pi2++) {
            var qx = sx(g.pts[pi2][0], g.pts[pi2][1]), qy = sy(g.pts[pi2][1], 0);
            if (pi2 === 0) ctx.moveTo(qx, qy); else ctx.lineTo(qx, qy);
          }
          ctx.lineWidth = lineW; ctx.strokeStyle = col; ctx.stroke();
        };
        if (g.kind === 'plasma') {
          ctx.save();
          drawPath(rw * 1.55, 'rgba(' + g.glow[0] + ',' + g.glow[1] + ',' + g.glow[2] + ',0.22)');
          drawPath(rw, baseCol);
          ctx.setLineDash([Math.max(2, rw * 0.35), Math.max(2, rw * 0.3)]);
          ctx.lineDashOffset = -t * rr * 0.9;
          drawPath(Math.max(1.2, rw * 0.16), edgeCol);
          ctx.restore();
        } else {
          drawPath(rw + Math.max(1.5, rr * 0.03), edgeCol);
          drawPath(rw, baseCol);
          if (g.kind === 'asphalt') {
            ctx.save();
            ctx.setLineDash([Math.max(2.5, rw * 0.22), Math.max(2.5, rw * 0.18)]);
            drawPath(Math.max(1, rw * 0.07), 'rgba(244,220,120,0.9)');
            ctx.restore();
          } else if (g.kind === 'cobble' || g.kind === 'stone') {
            ctx.save();
            ctx.setLineDash([Math.max(1.5, rw * 0.16), Math.max(1.5, rw * 0.14)]);
            drawPath(Math.max(1, rw * 0.05), 'rgba(60,52,42,0.45)');
            ctx.restore();
          }
        }
      } else if (g.k === 'rail') {
        var y0r = sy(g.v, 0), x0r = sx(g.u0, g.v), x1r = sx(g.u1, g.v);
        ctx.fillStyle = css([92, 84, 76], 1, 0.9); ctx.fillRect(x0r, y0r - rr * 0.055, x1r - x0r, rr * 0.11);
        ctx.strokeStyle = css([50, 46, 44], 1, 0.9); ctx.lineWidth = Math.max(1, rr * 0.012);
        for (var tie = x0r; tie < x1r; tie += Math.max(3, rr * 0.06)) { ctx.beginPath(); ctx.moveTo(tie, y0r - rr * 0.045); ctx.lineTo(tie, y0r + rr * 0.045); ctx.stroke(); }
        ctx.strokeStyle = css([188, 190, 200], 1, 0.95); ctx.lineWidth = Math.max(1, rr * 0.014);
        ctx.beginPath(); ctx.moveTo(x0r, y0r - rr * 0.03); ctx.lineTo(x1r, y0r - rr * 0.03); ctx.stroke();
        ctx.beginPath(); ctx.moveTo(x0r, y0r + rr * 0.03); ctx.lineTo(x1r, y0r + rr * 0.03); ctx.stroke();
      } else if (g.k === 'ringroad') {
        ctx.save();
        ctx.beginPath(); ctx.ellipse(x, y, g.r * rr, g.r * 0.88 * rr, 0, 0, TAU);
        ctx.lineWidth = rr * 0.28; ctx.strokeStyle = 'rgba(' + g.glow[0] + ',' + g.glow[1] + ',' + g.glow[2] + ',0.16)'; ctx.stroke();
        ctx.lineWidth = rr * 0.11; ctx.strokeStyle = 'rgba(16,24,46,0.9)'; ctx.stroke();
        ctx.lineWidth = Math.max(1, rr * 0.035); ctx.setLineDash([rr * 0.10, rr * 0.08]); ctx.lineDashOffset = -t * rr * 0.6;
        ctx.strokeStyle = 'rgba(' + g.glow[0] + ',' + g.glow[1] + ',' + g.glow[2] + ',0.95)'; ctx.stroke();
        ctx.restore();
      }
    }

    // ---- 도시 요소 (북쪽 → 남쪽 순) ----
    var isoBudget = detail >= 2 ? 96 : (detail >= 1 ? 72 : 40);
    for (var pi = 0; pi < L.props.length; pi++) {
      var p = L.props[pi];
      var isSmallIso = p.k === 'tree' || p.k === 'lamp' || p.k === 'signal';
      if (isSmallIso && detail < 1) continue;
      if (!isSmallIso) { if (isoBudget <= 0) continue; isoBudget--; }
      switch (p.k) {
        case 'bld': drawBld(p); break;
        case 'hut': drawHut(p); break;
        case 'tent': drawTent(p); break;
        case 'tree': drawTree(p); break;
        case 'rock': {
          var rpx = sx(p.u, p.v), rpy = sy(p.v, 0), rpr = p.r * rr;
          ctx.fillStyle = 'rgba(8,10,14,' + (0.26 * lumK).toFixed(3) + ')';
          ctx.beginPath(); ctx.ellipse(rpx + rpr * 0.3, rpy + rpr * 0.15, rpr * 1.05, rpr * 0.5, 0, 0, TAU); ctx.fill();
          ctx.fillStyle = css([132, 130, 128], 0.9, 1);
          ctx.beginPath(); ctx.ellipse(rpx, rpy - rpr * 0.3, rpr, rpr * 0.66, 0, 0, TAU); ctx.fill();
          ctx.fillStyle = css([190, 188, 182], 1, 0.75);
          ctx.beginPath(); ctx.ellipse(rpx - rpr * 0.26, rpy - rpr * 0.48, rpr * 0.45, rpr * 0.26, 0, 0, TAU); ctx.fill();
          break;
        }
        case 'stone': {
          if (p.col < collapse) { drawRubble({ u: p.u, v: p.v, w: p.r * 1.4, d: p.r * 1.4, seed: p.seed }); break; }
          drawShaft(p.u, p.v, p.h);
          ctx.fillStyle = 'rgba(120,136,150,' + (0.35 + 0.15 * Math.sin(t * 1.2 + p.seed)).toFixed(3) + ')';
          ctx.beginPath(); ctx.arc(sx(p.u, p.v), sy(p.v, p.h * 0.82), Math.max(1, rr * 0.018), 0, TAU); ctx.fill();
          break;
        }
        case 'fire': {
          var fpx = sx(p.u, p.v), fpy = sy(p.v, 0), fr = p.r * rr;
          ctx.fillStyle = css([118, 110, 102], 1, 1);
          ctx.beginPath(); ctx.ellipse(fpx, fpy + fr * 0.12, fr * 1.25, fr * 0.55, 0, 0, TAU); ctx.fill();
          ctx.fillStyle = 'rgba(20,14,10,0.85)';
          ctx.beginPath(); ctx.ellipse(fpx, fpy + fr * 0.05, fr * 0.9, fr * 0.36, 0, 0, TAU); ctx.fill();
          if (detail >= 1) {
            ctx.save();
            ctx.globalCompositeOperation = 'lighter';
            var fgl = 0.75 + 0.25 * Math.sin(t * 11 + p.seed);
            var fg = ctx.createRadialGradient(fpx, fpy - fr * 1.0, 0, fpx, fpy - fr * 0.8, fr * 4.2);
            fg.addColorStop(0, 'rgba(255,220,140,' + (0.55 * fgl).toFixed(3) + ')');
            fg.addColorStop(0.4, 'rgba(255,140,50,' + (0.24 * fgl).toFixed(3) + ')');
            fg.addColorStop(1, 'rgba(255,90,30,0)');
            ctx.fillStyle = fg; ctx.beginPath(); ctx.arc(fpx, fpy - fr * 0.8, fr * 4.2, 0, TAU); ctx.fill();
            for (var fl = 0; fl < 3; fl++) {
              var fh = fr * (1.1 + 0.5 * fl * 0.6) * (0.85 + 0.15 * Math.sin(t * 13 + fl * 2 + p.seed));
              var fw2 = fr * (0.42 - fl * 0.08);
              ctx.fillStyle = fl === 0 ? 'rgba(255,120,40,0.9)' : (fl === 1 ? 'rgba(255,180,70,0.9)' : 'rgba(255,236,170,0.95)');
              ctx.beginPath();
              ctx.moveTo(fpx - fw2, fpy - fr * 0.1);
              ctx.quadraticCurveTo(fpx - fw2 * 0.4 + Math.sin(t * 9 + fl) * fr * 0.12, fpy - fh * 0.6, fpx + Math.sin(t * 7 + fl * 2) * fr * 0.1, fpy - fh);
              ctx.quadraticCurveTo(fpx + fw2 * 0.5, fpy - fh * 0.55, fpx + fw2, fpy - fr * 0.1);
              ctx.closePath(); ctx.fill();
            }
            for (var sp = 0; sp < 4; sp++) {
              var sph = (t * 0.5 + sp * 0.27 + (p.seed % 9) * 0.1) % 1;
              ctx.fillStyle = 'rgba(255,190,90,' + ((1 - sph) * 0.8).toFixed(3) + ')';
              ctx.beginPath(); ctx.arc(fpx + Math.sin(t * 2 + sp * 2.3) * fr * 0.6, fpy - fr * 0.5 - sph * fr * 3.0, Math.max(0.8, fr * 0.14), 0, TAU); ctx.fill();
            }
            ctx.restore();
          }
          break;
        }
        case 'fountain': {
          var fpx2 = sx(p.u, p.v), fpy2 = sy(p.v, 0), fr2 = p.r * rr;
          ctx.fillStyle = css([168, 162, 152], 1, 1);
          ctx.beginPath(); ctx.ellipse(fpx2, fpy2, fr2, fr2 * 0.62, 0, 0, TAU); ctx.fill();
          ctx.fillStyle = css([96, 172, 210], 1, 1);
          ctx.beginPath(); ctx.ellipse(fpx2, fpy2 - fr2 * 0.08, fr2 * 0.78, fr2 * 0.46, 0, 0, TAU); ctx.fill();
          ctx.fillStyle = 'rgba(224,246,255,0.7)';
          ctx.beginPath(); ctx.ellipse(fpx2 - fr2 * 0.2, fpy2 - fr2 * 0.16, fr2 * 0.24, fr2 * 0.1, 0, 0, TAU); ctx.fill();
          ctx.fillStyle = css([188, 180, 168], 1, 1);
          ctx.fillRect(fpx2 - fr2 * 0.12, fpy2 - fr2 * 0.9, fr2 * 0.24, fr2 * 0.8);
          if (detail >= 1) {
            for (var dq = 0; dq < 4; dq++) {
              var ph3 = (t * 0.9 + dq * 0.25) % 1;
              ctx.fillStyle = 'rgba(210,240,255,' + ((1 - ph3) * 0.75).toFixed(3) + ')';
              ctx.beginPath(); ctx.arc(fpx2 + Math.cos(dq * 1.57) * fr2 * (0.2 + ph3 * 0.5), fpy2 - fr2 * 0.9 - Math.sin(ph3 * Math.PI) * fr2 * 0.5, Math.max(0.8, fr2 * 0.08), 0, TAU); ctx.fill();
            }
          }
          break;
        }
        case 'ziggurat': {
          if (p.col < collapse) { drawRubble({ u: p.u, v: p.v, w: p.w, d: p.d, seed: p.seed }); break; }
          var tiers = p.tiers || 3;
          quadg(p.u - p.w / 2 + 0.05, p.v - p.d / 2 + 0.04, 0, p.u + p.w / 2 + 0.05, p.v - p.d / 2 + 0.04, 0, p.u + p.w / 2 + 0.05, p.v + p.d / 2 + 0.04, 0, p.u - p.w / 2 + 0.05, p.v + p.d / 2 + 0.04, 0, 'rgba(6,10,22,0.3)');
          for (var ti = 0; ti < tiers; ti++) {
            var fr2b = 1 - ti * (0.24);
            var tw = p.w * fr2b, td = p.d * fr2b;
            var h0 = p.h * (ti / tiers), h1 = p.h * ((ti + 1) / tiers);
            quadg(p.u + tw / 2, p.v - td / 2, h0, p.u + tw / 2, p.v + td / 2, h0, p.u + tw / 2, p.v + td / 2, h1, p.u + tw / 2, p.v - td / 2, h1, css(p.c, 0.58, 1));
            quadg(p.u - tw / 2, p.v + td / 2, h0, p.u + tw / 2, p.v + td / 2, h0, p.u + tw / 2, p.v + td / 2, h1, p.u - tw / 2, p.v + td / 2, h1, css(p.c, 0.86, 1));
            quadg(p.u - tw / 2, p.v - td / 2, h1, p.u + tw / 2, p.v - td / 2, h1, p.u + tw / 2, p.v + td / 2, h1, p.u - tw / 2, p.v + td / 2, h1, css(p.c, 1.08, 1));
            if (detail >= 1) {
              for (var st2 = 0; st2 < 3; st2++) {
                var sxx = p.u + (st2 - 1) * tw * 0.16;
                lineg(sxx, p.v + td / 2, h0, sxx, p.v + td / 2, h1, css(p.c, 0.62, 0.8), Math.max(1, rr * 0.012));
              }
            }
          }
          var thh = p.h + 0.06;
          quadg(p.u - 0.05, p.v + 0.04, p.h, p.u + 0.05, p.v + 0.04, p.h, p.u + 0.05, p.v + 0.04, thh, p.u - 0.05, p.v + 0.04, thh, css([230, 200, 110], 1, 1));
          if (detail >= 1) {
            ctx.fillStyle = 'rgba(255,214,110,' + (0.65 + 0.3 * Math.sin(t * 4 + p.seed)).toFixed(3) + ')';
            ctx.beginPath(); ctx.arc(sx(p.u, p.v), sy(p.v, thh), Math.max(1.2, rr * 0.03), 0, TAU); ctx.fill();
          }
          break;
        }
        case 'obelisk': {
          if (p.col < collapse) { drawRubble({ u: p.u, v: p.v, w: 0.1, d: 0.1, seed: p.seed }); break; }
          quadg(p.u + 0.03, p.v - 0.03, 0, p.u + 0.03, p.v + 0.03, 0, p.u + 0.012, p.v + 0.012, p.h, p.u + 0.012, p.v - 0.012, p.h, css(p.c, 0.66, 1));
          quadg(p.u - 0.03, p.v + 0.03, 0, p.u + 0.03, p.v + 0.03, 0, p.u + 0.012, p.v + 0.012, p.h, p.u - 0.012, p.v + 0.012, p.h, css(p.c, 1, 1));
          ctx.fillStyle = css([255, 214, 110], 1, 1);
          ctx.beginPath(); ctx.arc(sx(p.u, p.v), sy(p.v, p.h + 0.01), Math.max(1.1, rr * 0.022), 0, TAU); ctx.fill();
          break;
        }
        case 'wallseg': {
          if (p.col < collapse) break;
          ctx.save();
          ctx.translate(sx(p.u, p.v), sy(p.v, 0));
          ctx.rotate(p.ang || 0);
          var wl = p.len * rr, wh = p.h * 0.62 * rr, wt = Math.max(2, rr * 0.05);
          ctx.fillStyle = 'rgba(6,10,16,0.26)'; ctx.fillRect(-wl / 2 + wt * 0.5, wt * 0.3, wl, wt);
          ctx.fillStyle = css(p.c, 0.72, 1); ctx.fillRect(-wl / 2, -wh, wl, wh);
          ctx.fillStyle = css(p.c, 1.05, 1); ctx.fillRect(-wl / 2, -wh - wt, wl, wt);
          if (p.bat) {
            ctx.fillStyle = css(p.c, 1.05, 1);
            var bn = Math.max(2, Math.round(wl / (wt * 1.4)));
            for (var bi = 0; bi < bn; bi++) ctx.fillRect(-wl / 2 + bi * (wl / bn) + (wl / bn) * 0.15, -wh - wt * 1.8, (wl / bn) * 0.6, wt * 0.85);
          }
          if (detail >= 1 && wh > 4) {
            ctx.strokeStyle = css(p.c, 0.55, 0.4); ctx.lineWidth = 1;
            for (var ly = -wh + wh * 0.3; ly < 0; ly += wh * 0.3) { ctx.beginPath(); ctx.moveTo(-wl / 2, ly); ctx.lineTo(wl / 2, ly); ctx.stroke(); }
          }
          ctx.restore();
          break;
        }
        case 'gate': {
          if (p.col < collapse) { drawRubble({ u: p.u, v: p.v, w: p.w, d: p.d, seed: 99 }); break; }
          var gu = p.u, gv = p.v, gw = p.w, gd = p.d, gh = p.h;
          quadg(gu + gw / 2, gv - gd / 2, 0, gu + gw / 2, gv + gd / 2, 0, gu + gw / 2, gv + gd / 2, gh, gu + gw / 2, gv - gd / 2, gh, css(p.c, 0.6, 1));
          quadg(gu - gw / 2, gv + gd / 2, 0, gu + gw / 2, gv + gd / 2, 0, gu + gw / 2, gv + gd / 2, gh, gu - gw / 2, gv + gd / 2, gh, css(p.c, 0.86, 1));
          quadg(gu - gw / 2, gv - gd / 2, gh, gu + gw / 2, gv - gd / 2, gh, gu + gw / 2, gv + gd / 2, gh, gu - gw / 2, gv + gd / 2, gh, css(p.c, 1.08, 1));
          var gx0 = sx(gu, gv + gd / 2), gy0 = sy(gv + gd / 2, 0), gwp = gw * rr * 0.34, ghp = gh * 0.62 * rr * 0.72;
          ctx.fillStyle = 'rgba(26,20,16,0.88)';
          ctx.beginPath(); ctx.moveTo(gx0 - gwp, gy0); ctx.lineTo(gx0 - gwp, gy0 - ghp * 0.6);
          ctx.arc(gx0, gy0 - ghp * 0.6, gwp, Math.PI, 0); ctx.lineTo(gx0 + gwp, gy0); ctx.closePath(); ctx.fill();
          if (p.bat) {
            var bn2 = 5;
            for (var bi2 = 0; bi2 < bn2; bi2++) quadg(gu - gw / 2 + bi2 * (gw / bn2) + gw / bn2 * 0.15, gv + gd / 2, gh, gu - gw / 2 + bi2 * (gw / bn2) + gw / bn2 * 0.15, gv + gd / 2, gh + 0.03, gu - gw / 2 + bi2 * (gw / bn2) + gw / bn2 * 0.75, gv + gd / 2, gh + 0.03, gu - gw / 2 + bi2 * (gw / bn2) + gw / bn2 * 0.75, gv + gd / 2, gh, css(p.c, 1.02, 1));
          }
          break;
        }
        case 'tower': {
          if (p.col < collapse) { drawRubble({ u: p.u, v: p.v, w: p.w, d: p.d, seed: p.seed }); break; }
          drawBld({ u: p.u, v: p.v, w: p.w, d: p.d, h: p.h, wc: p.c, rc: p.rc, rt: p.rt || 0, win: 0, seed: p.seed, col: 9 });
          if (p.flag && detail >= 1) drawFlag(p.u, p.v, p.h + (p.rt === 2 ? Math.min(p.w, p.d) * 0.62 : 0.1) + 0.02, css([220, 60, 56], 1, 0.95), p.seed);
          break;
        }
        case 'castle': {
          if (p.col < collapse) { drawRubble({ u: p.u, v: p.v, w: p.w, d: p.d, seed: p.seed }); break; }
          var cu = p.u, cv = p.v, cw = p.w, cd = p.d, ch2 = p.h;
          drawBld({ u: cu, v: cv, w: cw * 0.72, d: cd * 0.72, h: ch2, wc: [150, 144, 136], rc: [92, 98, 112], rt: 0, win: 1, lit: 0.3, seed: p.seed, col: 9 });
          drawBld({ u: cu, v: cv + cd * 0.34, w: cw * 1.02, d: cd * 0.22, h: ch2 * 0.52, wc: [138, 132, 124], rc: [110, 112, 120], rt: 0, win: 0, seed: p.seed + 1, col: 9 });
          var corners = [[-1, -1], [1, -1], [1, 1], [-1, 1]];
          for (var tc = 0; tc < 4; tc++) {
            var tu = cu + corners[tc][0] * cw * 0.48, tv = cv + corners[tc][1] * cd * 0.46;
            var tw2 = 0.11, th3 = ch2 + (corners[tc][1] < 0 ? 0.12 : 0.06);
            drawBld({ u: tu, v: tv, w: tw2, d: tw2, h: th3, wc: [162, 156, 148], rc: [78, 88, 112], rt: 2, win: 0, seed: p.seed + tc * 3, col: 9 });
            if (detail >= 1) drawFlag(tu, tv, th3 + tw2 * 0.62 + 0.03, css([212, 58, 54], 1, 0.95), p.seed + tc);
          }
          break;
        }
        case 'cathedral': {
          if (p.col < collapse) { drawRubble({ u: p.u, v: p.v, w: p.w, d: p.d, seed: p.seed }); break; }
          var nu = p.u, nv = p.v, nw = p.w, nd = p.d, nh = p.h;
          drawBld({ u: nu, v: nv + nd * 0.12, w: nw, d: nd * 0.72, h: nh, wc: [206, 200, 188], rc: [92, 98, 118], rt: 1, win: 1, lit: 0.55, seed: p.seed, col: 9, rise: nw * 0.4 });
          var fu = nu, fv = nv + nd * 0.46;
          drawBld({ u: fu, v: fv, w: nw * 0.86, d: nw * 0.72, h: nh * 1.55, wc: [214, 208, 196], rc: [86, 92, 114], rt: 2, win: 0, seed: p.seed + 3, col: 9, rise: 0.1 });
          if (detail >= 1) {
            var rw2 = sx(fu, fv + nw * 0.36), rh2 = sy(fv + nw * 0.36, nh * 1.05);
            var rrr = Math.max(1.5, rr * 0.028);
            ctx.fillStyle = 'rgba(110,170,255,0.85)';
            ctx.beginPath(); ctx.arc(rw2, rh2, rrr, 0, TAU); ctx.fill();
            ctx.strokeStyle = 'rgba(255,230,160,0.8)'; ctx.lineWidth = 1; ctx.stroke();
          }
          var spTop = nh * 1.55 + 0.1 + p.spire;
          lineg(fu, fv, nh * 1.55 + 0.1, fu, fv, spTop, css([214, 208, 196], 1, 1), Math.max(1.2, rr * 0.024));
          lineg(fu - 0.025, fv, spTop - 0.01, fu + 0.025, fv, spTop - 0.01, 'rgba(255,220,130,0.95)', Math.max(1.2, rr * 0.016));
          break;
        }
        case 'stall': {
          if (p.col < collapse) break;
          drawBld({ u: p.u, v: p.v, w: p.w, d: p.d, h: p.d * 0.5, wc: [150, 116, 80], rc: p.c, rt: 0, win: 0, seed: p.seed, col: 9 });
          if (detail >= 1) {
            var ax3 = sx(p.u, p.v + p.d / 2), ay3 = sy(p.v + p.d / 2, p.d * 0.5);
            var aw = p.w * rr, ah = p.d * 0.62 * rr;
            ctx.save(); ctx.beginPath(); ctx.rect(ax3 - aw / 2, ay3 - ah, aw, ah * 0.36); ctx.clip();
            for (var st3 = 0; st3 < 5; st3++) { ctx.fillStyle = st3 % 2 ? 'rgba(255,255,255,0.85)' : css(p.c, 1, 0.95); ctx.fillRect(ax3 - aw / 2 + st3 * aw / 5, ay3 - ah, aw / 5 + 0.5, ah * 0.36); }
            ctx.restore();
          }
          break;
        }
        case 'windmill': {
          if (p.col < collapse) { drawRubble({ u: p.u, v: p.v, w: p.r * 1.5, d: p.r * 1.5, seed: p.seed }); break; }
          var wu = p.u, wv = p.v;
          drawBld({ u: wu, v: wv, w: p.r * 1.25, d: p.r * 1.25, h: p.h, wc: [206, 196, 176], rc: [116, 82, 60], rt: 2, win: 1, lit: 0.3, seed: p.seed, col: 9, rise: p.r * 0.5 });
          if (detail >= 1) {
            var mx2 = sx(wu, wv), my2 = sy(wv, p.h * 0.95);
            var bl = p.r * rr * 2.4, ang0 = t * 0.9 + p.seed;
            ctx.save(); ctx.translate(mx2, my2);
            for (var b4 = 0; b4 < 4; b4++) {
              ctx.save(); ctx.rotate(ang0 + b4 * Math.PI / 2);
              ctx.fillStyle = 'rgba(238,228,204,0.9)'; ctx.fillRect(0, -bl * 0.07, bl, bl * 0.14);
              ctx.fillStyle = 'rgba(150,116,80,0.85)'; ctx.fillRect(bl * 0.2, -bl * 0.22, bl * 0.65, bl * 0.16);
              ctx.restore();
            }
            ctx.fillStyle = 'rgba(70,52,36,0.95)'; ctx.beginPath(); ctx.arc(0, 0, Math.max(1.4, bl * 0.08), 0, TAU); ctx.fill();
            ctx.restore();
          }
          break;
        }
        case 'lamp': {
          if (detail < 1) break;
          var lu2 = p.u, lv2 = p.v, lh = p.h;
          lineg(lu2, lv2, 0, lu2, lv2, lh, css([70, 74, 82], 1, 0.95), Math.max(1, rr * 0.012));
          var lpx = sx(lu2, lv2), lpy = sy(lv2, lh);
          var lg = ctx.createRadialGradient(lpx, lpy, 0, lpx, lpy, rr * 0.15);
          lg.addColorStop(0, 'rgba(255,228,150,0.85)'); lg.addColorStop(1, 'rgba(255,200,90,0)');
          ctx.fillStyle = lg; ctx.beginPath(); ctx.arc(lpx, lpy, rr * 0.15, 0, TAU); ctx.fill();
          ctx.fillStyle = '#fff2c8'; ctx.beginPath(); ctx.arc(lpx, lpy, Math.max(1, rr * 0.016), 0, TAU); ctx.fill();
          break;
        }
        case 'signal': {
          if (detail < 1) break;
          lineg(p.u, p.v, 0, p.u, p.v, p.h, css([58, 62, 72], 1, 0.95), Math.max(1, rr * 0.016));
          var sgx = sx(p.u, p.v), sgy = sy(p.v, p.h);
          var swS = Math.max(1.6, rr * 0.024), shS = Math.max(2.6, rr * 0.048);
          ctx.fillStyle = 'rgba(20,24,32,0.96)'; ctx.fillRect(sgx - swS * 0.5, sgy - shS, swS, shS);
          var phI = Math.floor(t * 0.8 + (p.seed || 0)) % 3;
          ctx.fillStyle = phI === 0 ? 'rgba(255,80,70,0.98)' : 'rgba(255,80,70,0.22)'; ctx.fillRect(sgx - swS * 0.3, sgy - shS * 0.94, swS * 0.6, shS * 0.18);
          ctx.fillStyle = phI === 1 ? 'rgba(255,200,70,0.98)' : 'rgba(255,200,70,0.22)'; ctx.fillRect(sgx - swS * 0.3, sgy - shS * 0.64, swS * 0.6, shS * 0.18);
          ctx.fillStyle = phI === 2 ? 'rgba(90,240,140,0.98)' : 'rgba(90,240,140,0.22)'; ctx.fillRect(sgx - swS * 0.3, sgy - shS * 0.34, swS * 0.6, shS * 0.18);
          break;
        }
        case 'factory': {
          if (p.col < collapse) { drawRubble({ u: p.u, v: p.v, w: p.w, d: p.d, seed: p.seed }); break; }
          var fu2 = p.u, fv2 = p.v, fw2 = p.w, fd2 = p.d, fh2 = p.h;
          drawBld({ u: fu2, v: fv2, w: fw2, d: fd2, h: fh2, wc: [158, 92, 70], rc: [92, 84, 84], rt: 0, win: 2, lit: 0.55, seed: p.seed, col: 9 });
          if (detail >= 1) {
            for (var saw = 0; saw < 4; saw++) {
              var sxA = fu2 - fw2 / 2 + saw * fw2 / 4;
              quadg(sxA, fv2 - fd2 / 2, fh2, sxA + fw2 / 4, fv2 - fd2 / 2, fh2 + 0.045, sxA + fw2 / 4, fv2 - fd2 / 2, fh2, sxA + fw2 / 4, fv2 - fd2 / 2, fh2, css([160, 168, 178], 0.9, 0.9));
            }
          }
          var chs = p.ch || [[0.36, 0.26]];
          for (var ci2 = 0; ci2 < chs.length; ci2++) drawChimney(fu2 + fw2 * (ci2 === 0 ? -0.22 : 0.18), fv2 + fd2 * 0.1, fh2, chs[ci2], p.seed + ci2 * 5);
          break;
        }
        case 'clocktower': {
          if (p.col < collapse) { drawRubble({ u: p.u, v: p.v, w: p.w, d: p.d, seed: p.seed }); break; }
          drawBld({ u: p.u, v: p.v, w: p.w, d: p.d, h: p.h, wc: [142, 86, 66], rc: [64, 70, 88], rt: 2, win: 1, lit: 0.4, seed: p.seed, col: 9, rise: p.spire * 0.9 });
          if (detail >= 1) {
            var cpx = sx(p.u, p.v + p.d / 2), cpy = sy(p.v + p.d / 2, p.h * 0.82), cr2 = Math.max(1.8, rr * 0.042);
            ctx.fillStyle = 'rgba(246,238,214,0.98)'; ctx.beginPath(); ctx.arc(cpx, cpy, cr2, 0, TAU); ctx.fill();
            ctx.strokeStyle = 'rgba(54,44,34,0.9)'; ctx.lineWidth = Math.max(1, cr2 * 0.16); ctx.stroke();
            var angH = (Math.floor(t * 0.05) % 60) * 0.105;
            ctx.strokeStyle = 'rgba(40,32,26,0.95)'; ctx.lineWidth = Math.max(1, cr2 * 0.16);
            ctx.beginPath(); ctx.moveTo(cpx, cpy); ctx.lineTo(cpx + Math.cos(angH - 1.57) * cr2 * 0.62, cpy + Math.sin(angH - 1.57) * cr2 * 0.62); ctx.stroke();
            ctx.beginPath(); ctx.moveTo(cpx, cpy); ctx.lineTo(cpx + Math.cos(angH * 6 - 1.57) * cr2 * 0.8, cpy + Math.sin(angH * 6 - 1.57) * cr2 * 0.8); ctx.stroke();
          }
          break;
        }
        case 'landmark': {
          if (p.col < collapse) { drawRubble({ u: p.u, v: p.v, w: 0.14, d: 0.14, seed: p.seed }); break; }
          var lm = p, lu3 = lm.u, lv3 = lm.v, lh2 = lm.h;
          quadg(lu3 - 0.06 + lh2 * 0.3, lv3 - 0.05 + lh2 * 0.22, 0, lu3 + 0.06 + lh2 * 0.3, lv3 - 0.05 + lh2 * 0.22, 0, lu3 + 0.06 + lh2 * 0.3, lv3 + 0.05 + lh2 * 0.22, 0, lu3 - 0.06 + lh2 * 0.3, lv3 + 0.05 + lh2 * 0.22, 0, 'rgba(6,10,22,0.22)');
          for (var seg2 = 0; seg2 < 3; seg2++) {
            var y0h = lh2 * seg2 / 3, y1h = lh2 * (seg2 + 1) / 3;
            var ww3 = 0.062 - seg2 * 0.014, dd3 = 0.055 - seg2 * 0.012;
            quadg(lu3 + ww3, lv3 - dd3, y0h, lu3 + ww3, lv3 + dd3, y0h, lu3 + ww3 * 0.86, lv3 + dd3 * 0.86, y1h, lu3 + ww3 * 0.86, lv3 - dd3 * 0.86, y1h, css(lm.c, 0.62, 1));
            quadg(lu3 - ww3, lv3 + dd3, y0h, lu3 + ww3, lv3 + dd3, y0h, lu3 + ww3 * 0.86, lv3 + dd3 * 0.86, y1h, lu3 - ww3 * 0.86, lv3 + dd3 * 0.86, y1h, css(lm.c, 0.92, 1));
          }
          var pqx = sx(lu3, lv3), pqy = sy(lv3, lh2 * 0.72);
          ctx.fillStyle = css(lm.c, 1.15, 1);
          ctx.beginPath(); ctx.ellipse(pqx, pqy, rr * 0.085, rr * 0.045, 0, 0, TAU); ctx.fill();
          ctx.fillStyle = 'rgba(255,214,120,0.9)';
          ctx.beginPath(); ctx.ellipse(pqx, pqy - rr * 0.012, rr * 0.06, rr * 0.02, 0, 0, TAU); ctx.fill();
          lineg(lu3, lv3, lh2, lu3, lv3, lh2 + 0.2, css(lm.c, 0.9, 1), Math.max(1, rr * 0.016));
          if (detail >= 1) {
            var bn3 = 0.55 + 0.45 * Math.sin(t * 3.4 + p.seed);
            var bg3 = ctx.createRadialGradient(sx(lu3, lv3), sy(lv3, lh2 + 0.2), 0, sx(lu3, lv3), sy(lv3, lh2 + 0.2), rr * 0.12);
            bg3.addColorStop(0, 'rgba(140,230,255,' + (0.9 * bn3).toFixed(3) + ')');
            bg3.addColorStop(1, 'rgba(110,200,255,0)');
            ctx.fillStyle = bg3; ctx.beginPath(); ctx.arc(sx(lu3, lv3), sy(lv3, lh2 + 0.2), rr * 0.12, 0, TAU); ctx.fill();
          }
          break;
        }
        case 'dome': {
          if (p.col < collapse) { drawRubble({ u: p.u, v: p.v, w: p.r * 1.6, d: p.r * 1.6, seed: p.seed }); break; }
          var dx2 = sx(p.u, p.v), dy2 = sy(p.v, 0), dr = p.r * rr, dh = p.h * 0.62 * rr;
          ctx.fillStyle = 'rgba(8,14,26,0.3)';
          ctx.beginPath(); ctx.ellipse(dx2 + dr * 0.25, dy2 + dr * 0.14, dr * 1.05, dr * 0.5, 0, 0, TAU); ctx.fill();
          var dgr = ctx.createRadialGradient(dx2 - dr * 0.35, dy2 - dh - dr * 0.3, dr * 0.1, dx2, dy2 - dh * 0.5, dr * 1.2);
          dgr.addColorStop(0, 'rgba(210,246,255,0.85)');
          dgr.addColorStop(0.45, css(p.c, 0.9, 0.55));
          dgr.addColorStop(1, css(p.c, 0.4, 0.82));
          ctx.fillStyle = dgr;
          ctx.beginPath(); ctx.ellipse(dx2, dy2 - dh * 0.15, dr, dr * (0.85 + dh / Math.max(1, dr) * 0.4), 0, Math.PI, 0); ctx.lineTo(dx2 + dr, dy2 - dh * 0.15); ctx.ellipse(dx2, dy2 - dh * 0.15, dr, dr * 0.32, 0, 0, Math.PI, true); ctx.closePath(); ctx.fill();
          if (detail >= 1) {
            ctx.strokeStyle = css(p.c, 1.25, 0.6); ctx.lineWidth = Math.max(1, rr * 0.01);
            ctx.beginPath(); ctx.ellipse(dx2, dy2 - dh * 0.15, dr * 0.55, dr * (0.48 + dh / Math.max(1, dr) * 0.22), 0, Math.PI, 0); ctx.stroke();
            for (var ml = 0; ml < 3; ml++) {
              var mx2b = dx2 + (ml - 1) * dr * 0.55;
              ctx.beginPath(); ctx.ellipse(dx2, dy2 - dh * 0.15, Math.abs(mx2b - dx2), dr * (0.85 + dh / Math.max(1, dr) * 0.4), 0, Math.PI, 0); ctx.stroke();
            }
            ctx.fillStyle = 'rgba(255,255,255,0.4)';
            ctx.beginPath(); ctx.ellipse(dx2 - dr * 0.3, dy2 - dh - dr * 0.32, dr * 0.2, dr * 0.09, -0.5, 0, TAU); ctx.fill();
          }
          break;
        }
        case 'fring': {
          if (detail < 1) break;
          var fqx = sx(p.u, p.v), fqy = sy(p.v, p.h), frx = p.rx * rr;
          var wob = Math.sin(t * 0.9 + p.seed) * 0.08;
          ctx.save();
          ctx.translate(fqx, fqy + Math.sin(t * 1.3 + p.seed) * rr * 0.02);
          ctx.rotate(0.2 + wob);
          ctx.globalCompositeOperation = 'lighter';
          ctx.strokeStyle = 'rgba(120,230,255,0.28)'; ctx.lineWidth = Math.max(2, rr * 0.05);
          ctx.beginPath(); ctx.ellipse(0, 0, frx, frx * 0.34, 0, 0, TAU); ctx.stroke();
          ctx.strokeStyle = 'rgba(150,240,255,0.92)'; ctx.lineWidth = Math.max(1, rr * 0.016);
          ctx.beginPath(); ctx.ellipse(0, 0, frx, frx * 0.34, 0, 0, TAU); ctx.stroke();
          ctx.strokeStyle = 'rgba(255,120,230,0.6)'; ctx.lineWidth = Math.max(1, rr * 0.012);
          ctx.beginPath(); ctx.ellipse(0, 0, frx * 0.7, frx * 0.24, 0, 0, TAU); ctx.stroke();
          for (var fd = 0; fd < 5; fd++) {
            var fa2 = t * 0.7 + fd * 1.256 + p.seed;
            ctx.fillStyle = 'rgba(210,250,255,0.95)';
            ctx.beginPath(); ctx.arc(Math.cos(fa2) * frx, Math.sin(fa2) * frx * 0.34, Math.max(1, rr * 0.016), 0, TAU); ctx.fill();
          }
          ctx.restore();
          break;
        }
        case 'rocket': {
          if (p.col < collapse) { drawRubble({ u: p.u, v: p.v, w: 0.16, d: 0.16, seed: p.seed }); break; }
          var rx2 = sx(p.u, p.v), ry2 = sy(p.v, 0), rrp = rr * 0.13;
          ctx.fillStyle = css([72, 78, 92], 1, 1);
          ctx.beginPath(); ctx.ellipse(rx2, ry2, rrp * 1.5, rrp * 0.7, 0, 0, TAU); ctx.fill();
          ctx.strokeStyle = 'rgba(255,206,90,0.85)'; ctx.lineWidth = Math.max(1, rr * 0.014);
          ctx.beginPath(); ctx.ellipse(rx2, ry2, rrp * 1.5, rrp * 0.7, 0, 0, TAU); ctx.stroke();
          var rhh = p.h * 0.62 * rr * 1.35;
          ctx.fillStyle = css([228, 234, 242], 1, 1);
          ctx.beginPath(); ctx.moveTo(rx2 - rrp * 0.42, ry2 - rrp * 0.2); ctx.lineTo(rx2 - rrp * 0.42, ry2 - rhh * 0.82); ctx.quadraticCurveTo(rx2, ry2 - rhh * 1.25, rx2 + rrp * 0.42, ry2 - rhh * 0.82); ctx.lineTo(rx2 + rrp * 0.42, ry2 - rrp * 0.2); ctx.closePath(); ctx.fill();
          ctx.fillStyle = css([210, 70, 60], 0.95, 1);
          ctx.beginPath(); ctx.moveTo(rx2 - rrp * 0.34, ry2 - rhh * 0.86); ctx.quadraticCurveTo(rx2, ry2 - rhh * 1.22, rx2 + rrp * 0.34, ry2 - rhh * 0.86); ctx.closePath(); ctx.fill();
          ctx.fillStyle = css([70, 120, 200], 0.9, 1);
          ctx.beginPath(); ctx.arc(rx2, ry2 - rhh * 0.55, rrp * 0.17, 0, TAU); ctx.fill();
          lineg(p.u + 0.07, p.v, 0, p.u + 0.07, p.v, p.h * 0.95, css([110, 118, 134], 1, 0.95), Math.max(1.2, rr * 0.02));
          lineg(p.u + 0.07, p.v, p.h * 0.62, p.u, p.v, p.h * 0.62, css([110, 118, 134], 1, 0.95), Math.max(1, rr * 0.016));
          if (detail >= 1) {
            ctx.save(); ctx.globalCompositeOperation = 'lighter';
            var flm = 0.7 + 0.3 * Math.sin(t * 14 + p.seed) * Math.sin(t * 9.3);
            var flg = ctx.createRadialGradient(rx2, ry2 - rrp * 0.2, 0, rx2, ry2 - rrp * 0.1, rrp * 1.8);
            flg.addColorStop(0, 'rgba(255,240,190,' + (0.9 * flm).toFixed(3) + ')');
            flg.addColorStop(0.4, 'rgba(255,150,60,' + (0.55 * flm).toFixed(3) + ')');
            flg.addColorStop(1, 'rgba(255,100,30,0)');
            ctx.fillStyle = flg; ctx.beginPath(); ctx.arc(rx2, ry2 - rrp * 0.1, rrp * 1.8, 0, TAU); ctx.fill();
            ctx.restore();
          }
          break;
        }
        case 'spire': {
          if (p.col < collapse) { drawRubble({ u: p.u, v: p.v, w: 0.14, d: 0.14, seed: p.seed }); break; }
          var spx = sx(p.u, p.v), spy = sy(p.v, 0), spr = p.r * rr, sph = p.h * 0.62 * rr;
          ctx.fillStyle = 'rgba(6,10,22,0.3)'; ctx.beginPath(); ctx.ellipse(spx + spr * 0.4, spy + spr * 0.18, spr * 1.05, spr * 0.45, 0, 0, TAU); ctx.fill();
          ctx.fillStyle = css([26, 34, 58], 1, 1);
          ctx.beginPath(); ctx.ellipse(spx, spy, spr * 1.25, spr * 0.6, 0, 0, TAU); ctx.fill();
          var sgr = ctx.createLinearGradient(spx - spr, 0, spx + spr, 0);
          sgr.addColorStop(0, css([30, 44, 80], 1, 1)); sgr.addColorStop(0.55, css([54, 76, 128], 1, 1)); sgr.addColorStop(1, css([20, 28, 54], 1, 1));
          ctx.fillStyle = sgr;
          ctx.beginPath(); ctx.moveTo(spx - spr * 0.55, spy - spr * 0.2); ctx.lineTo(spx - spr * 0.16, spy - sph); ctx.lineTo(spx + spr * 0.16, spy - sph); ctx.lineTo(spx + spr * 0.55, spy - spr * 0.2); ctx.closePath(); ctx.fill();
          ctx.save(); ctx.globalCompositeOperation = 'lighter';
          var pul = 0.62 + 0.38 * Math.sin(t * 3.2 + p.seed);
          var sgl = ctx.createLinearGradient(0, spy - sph - sph * 1.6, 0, spy - sph);
          sgl.addColorStop(0, 'rgba(110,235,255,0)');
          sgl.addColorStop(0.7, 'rgba(110,235,255,' + (0.35 * pul).toFixed(3) + ')');
          sgl.addColorStop(1, 'rgba(190,250,255,' + (0.75 * pul).toFixed(3) + ')');
          ctx.fillStyle = sgl;
          ctx.beginPath(); ctx.moveTo(spx - spr * 0.16, spy - sph); ctx.lineTo(spx - spr * 0.42, spy - sph - sph * 1.5); ctx.lineTo(spx + spr * 0.42, spy - sph - sph * 1.5); ctx.lineTo(spx + spr * 0.16, spy - sph); ctx.closePath(); ctx.fill();
          if (detail >= 1) {
            ctx.strokeStyle = 'rgba(255,110,230,' + (0.75 * pul).toFixed(3) + ')'; ctx.lineWidth = Math.max(1, rr * 0.016);
            ctx.beginPath(); ctx.ellipse(spx, spy - sph * 0.55, spr * 1.05, spr * 0.32, Math.sin(t * 0.7) * 0.3, 0, TAU); ctx.stroke();
          }
          ctx.fillStyle = 'rgba(210,250,255,' + (0.9 * pul).toFixed(3) + ')';
          ctx.beginPath(); ctx.arc(spx, spy - sph, Math.max(1.6, spr * 0.32), 0, TAU); ctx.fill();
          ctx.restore();
          break;
        }
        default: break;
      }
    }

    // ---- 동적 요소: 자동차·기차·배 ----
    for (var di2 = 0; di2 < L.dyn.length; di2++) {
      var dy = L.dyn[di2];
      if (dy.k === 'car') {
        var s2 = ((dy.phase + t * dy.speed) % 1 + 1) % 1;
        var pos2 = -1.05 + s2 * 2.1;
        if (dy.dir < 0) pos2 = -pos2;
        var cu2, cv2;
        if (dy.axis === 0) { cu2 = pos2; cv2 = dy.lane; } else { cu2 = dy.lane; cv2 = pos2; }
        var cxx = sx(cu2, cv2), cyy = sy(cv2, dy.hover || 0);
        var cw2 = rr * (dy.big ? 0.075 : 0.05), chh2 = rr * (dy.big ? 0.036 : 0.026);
        if (dy.hover) {
          ctx.save(); ctx.globalCompositeOperation = 'lighter';
          ctx.fillStyle = 'rgba(' + dy.c[0] + ',' + dy.c[1] + ',' + dy.c[2] + ',0.25)';
          ctx.beginPath(); ctx.ellipse(cxx - dy.dir * cw2 * 1.1, cyy, cw2 * 1.6, chh2 * 0.8, 0, 0, TAU); ctx.fill();
          ctx.fillStyle = 'rgba(' + dy.c[0] + ',' + dy.c[1] + ',' + dy.c[2] + ',0.95)';
          ctx.beginPath(); ctx.ellipse(cxx, cyy, cw2 * 0.7, chh2 * 0.5, 0, 0, TAU); ctx.fill();
          ctx.restore();
        } else {
          ctx.fillStyle = 'rgba(8,10,16,0.3)';
          ctx.beginPath(); ctx.ellipse(cxx + cw2 * 0.2 + rr * 0.012, cyy + chh2 * 0.5, cw2 * 0.72, chh2 * 0.55, 0, 0, TAU); ctx.fill();
          ctx.fillStyle = css(dy.c, 0.9, 1);
          if (ctx.roundRect) { ctx.beginPath(); ctx.roundRect(cxx - cw2 * 0.7, cyy - chh2 * 0.6, cw2 * 1.4, chh2 * 1.2, chh2 * 0.5); ctx.fill(); }
          else ctx.fillRect(cxx - cw2 * 0.7, cyy - chh2 * 0.6, cw2 * 1.4, chh2 * 1.2);
          if (detail >= 1) {
            ctx.fillStyle = 'rgba(255,250,220,0.95)';
            ctx.beginPath(); ctx.arc(cxx + dy.dir * cw2 * 0.55, cyy - chh2 * 0.1, Math.max(0.7, chh2 * 0.3), 0, TAU); ctx.fill();
          }
        }
      } else if (dy.k === 'train') {
        var s3 = ((dy.phase + t * dy.speed) % 1 + 1) % 1;
        var px3 = -1.05 + s3 * 2.1;
        var tx3 = sx(px3, dy.v), ty3 = sy(dy.v, 0);
        var tw3 = rr * 0.12, th3 = rr * 0.075, gap3 = rr * 0.135;
        for (var cw3 = 0; cw3 < 4; cw3++) {
          var cxp = tx3 - cw3 * gap3;
          ctx.fillStyle = cw3 === 0 ? css([46, 48, 58], 1, 1) : css([92, 84, 78], 1, 1);
          ctx.fillRect(cxp - tw3 / 2, ty3 - th3 * (cw3 === 0 ? 1.3 : 1), tw3, th3 * (cw3 === 0 ? 1.3 : 1));
          if (detail >= 1) {
            ctx.fillStyle = 'rgba(255,220,140,0.9)';
            for (var w3 = 0; w3 < 3; w3++) ctx.fillRect(cxp - tw3 / 2 + tw3 * (0.14 + w3 * 0.28), ty3 - th3 * 0.68, tw3 * 0.18, th3 * 0.28);
            if (cw3 === 0) { ctx.fillStyle = 'rgba(255,236,150,0.95)'; ctx.fillRect(cxp + tw3 * 0.36, ty3 - th3 * 0.5, tw3 * 0.16, th3 * 0.3); }
          }
        }
        if (detail >= 1) {
          var ph4 = (t * 0.6) % 1;
          var tg = ctx.createRadialGradient(tx3, ty3 - th3 * 1.5 - ph4 * rr * 0.2, 0, tx3, ty3 - th3 * 1.4 - ph4 * rr * 0.2, rr * 0.09);
          tg.addColorStop(0, 'rgba(220,216,210,' + ((1 - ph4) * 0.4).toFixed(3) + ')'); tg.addColorStop(1, 'rgba(180,176,170,0)');
          ctx.fillStyle = tg; ctx.beginPath(); ctx.arc(tx3, ty3 - th3 * 1.4 - ph4 * rr * 0.2, rr * 0.09, 0, TAU); ctx.fill();
        }
      } else if (dy.k === 'ship') {
        if (detail < 1) continue;
        var s4 = ((dy.phase + t * dy.sp * dy.dir) % 1 + 1) % 1;
        var off4 = (s4 - 0.5) * 0.55;
        var ca = Math.cos(dy.ang), sa = Math.sin(dy.ang);
        var shu = Math.cos(dy.ang) * 1.04 - sa * off4, shv = Math.sin(dy.ang) * 1.04 + ca * off4;
        var shx = sx(shu, shv), shy = sy(shv, 0);
        ctx.save();
        ctx.translate(shx, shy);
        ctx.rotate(dy.ang + Math.PI);
        var sw4 = rr * 0.09, sd4 = rr * 0.03;
        ctx.fillStyle = 'rgba(230,240,250,0.35)';
        ctx.beginPath(); ctx.ellipse(dy.dir * sw4 * 0.9, 0, sw4 * 0.9, sd4 * 0.6, 0, 0, TAU); ctx.fill();
        ctx.fillStyle = css([62, 66, 76], 1, 1);
        ctx.beginPath(); ctx.moveTo(-sw4, -sd4); ctx.lineTo(sw4, -sd4); ctx.lineTo(sw4 * 0.7, sd4); ctx.lineTo(-sw4 * 0.7, sd4); ctx.closePath(); ctx.fill();
        ctx.fillStyle = css([236, 234, 226], 1, 1);
        ctx.fillRect(-sw4 * 0.35, -sd4 * 2.4, sw4 * 0.6, sd4 * 1.5);
        ctx.fillStyle = css([210, 70, 60], 1, 1);
        ctx.fillRect(-sw4 * 0.35, -sd4 * 2.4, sw4 * 0.6, sd4 * 0.4);
        ctx.restore();
      }
    }

    // ---- 파편(비산) ----
    if (fx.debris && fx.debris.length) {
      var keep = [];
      for (var dbi = 0; dbi < fx.debris.length; dbi++) {
        var q2 = fx.debris[dbi];
        var age = t - q2.t0;
        if (age < 0) { keep.push(q2); continue; }
        if (age > q2.life) continue;
        keep.push(q2);
        var uu2 = q2.u + q2.vx * age, vv2 = q2.v + q2.vy * age, hh2 = Math.max(0, q2.vz * age - 1.7 * age * age);
        var dxp = sx(uu2, vv2), dyp = sy(vv2, hh2);
        var a2 = 1 - age / q2.life;
        var szp = q2.sz * rr * (0.7 + 0.5 * a2);
        ctx.save();
        ctx.translate(dxp, dyp); ctx.rotate(q2.rot + q2.vr * age);
        ctx.fillStyle = q2.tone < 0.5 ? 'rgba(92,84,76,' + (0.9 * a2).toFixed(3) + ')' : 'rgba(156,146,130,' + (0.88 * a2).toFixed(3) + ')';
        ctx.fillRect(-szp * 0.5, -szp * 0.36, szp, szp * 0.72);
        ctx.restore();
      }
      fx.debris = keep;
    }
    // ---- 연기 기둥 + 잔불 ----
    if (t < (fx.smokeUntil || 0)) {
      if (detail >= 1) {
        var smA = U.sat((fx.smokeUntil - t) / 1.6);
        for (var sk = 0; sk < 5; sk++) {
          var ph5 = (t * 0.30 + sk * 0.19 + (fx.seed % 13) * 0.05) % 1;
          var su2 = ((Math.abs(fx.seed * 7 + sk * 131) % 100) / 100 - 0.5) * 0.66;
          var sv2 = ((Math.abs(fx.seed * 11 + sk * 71) % 100) / 100 - 0.5) * 0.66;
          var sx5 = sx(su2, sv2), sy5 = sy(sv2, 0) - ph5 * rr * 0.95;
          var srd = rr * (0.15 + ph5 * 0.26);
          var sg2 = ctx.createRadialGradient(sx5, sy5, 0, sx5, sy5, srd);
          sg2.addColorStop(0, 'rgba(124,116,110,' + (smA * (1 - ph5) * 0.42).toFixed(3) + ')');
          sg2.addColorStop(1, 'rgba(70,66,62,0)');
          ctx.fillStyle = sg2; ctx.beginPath(); ctx.arc(sx5, sy5, srd, 0, TAU); ctx.fill();
        }
        ctx.save(); ctx.globalCompositeOperation = 'lighter';
        var em = 0.5 + 0.5 * Math.sin(t * 11 + fx.seed);
        var eg2 = ctx.createRadialGradient(x, y, 0, x, y, rr * 0.7);
        eg2.addColorStop(0, 'rgba(255,140,60,' + (0.16 * smA * em).toFixed(3) + ')');
        eg2.addColorStop(1, 'rgba(255,90,30,0)');
        ctx.fillStyle = eg2; ctx.beginPath(); ctx.arc(x, y, rr * 0.7, 0, TAU); ctx.fill();
        ctx.restore();
      }
    }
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
      var topSys = null;
      for (var ts = 0; ts < pl2.civs.length; ts++) { var cts = SIM.civ(st, pl2.civs[ts]); if (cts && cts.alive && (!topSys || cts.pop > topSys.pop)) topSys = cts; }
      // 이름 라벨 · 문명 시대+카르다쉬프 배지
      var eraTxt = '';
      if (topSys) { var erS = U.eraOf(topSys), kdS = U.kard(st, topSys); eraTxt = erS.icon + ' ' + erS.name + ' · ' + (kdS ? kdS.badge : ''); }
      if (!R.hudOff) {
        ctx.save();
        ctx.font = (pl2.earth ? '700 ' : '500 ') + Math.max(9.5, Math.min(12, rad * 0.32)) + 'px Pretendard, sans-serif';
        ctx.textAlign = 'center';
        ctx.fillStyle = pl2.earth ? '#bfe8ff' : 'rgba(214,226,248,0.88)';
        ctx.shadowColor = 'rgba(0,0,0,0.95)'; ctx.shadowBlur = 5;
        var lw = ctx.measureText(pl2.name).width;
        var ly = labelY(s.x, s.y + rad + 6, Math.max(lw, eraTxt ? 66 : 0), eraTxt ? 24 : 13);
        if (ly !== null && view.dist < 30) {
          ctx.fillText(pl2.name, s.x, ly + 10);
          if (topSys) { ctx.font = '600 8px Pretendard, sans-serif'; ctx.fillStyle = 'rgba(255,226,170,0.92)'; ctx.fillText(eraTxt, s.x, ly + 21); }
        }
        ctx.restore();
      }
      if (topSys) R.screenPicks.push({ kind: 'civ', id: topSys.id, x: s.x, y: s.y, r: Math.max(34, rad * 1.5) });
      else R.screenPicks.push({ kind: 'planet', id: pl2.id, x: s.x, y: s.y, r: Math.max(34, rad * 1.5) });
    }
  }


  /* ================= 소프트웨어 3D 표면 렌더러 (2D 폴백) =================
     평면 아이소메트릭 대신 실제 원근 카메라로 지형·도시·인물을 3D 투영한다. */
  var LSRF = { terrain: null, key: '' };
  function _llpos(lat, lon, r) { var cl = Math.cos(lat); return [cl * Math.cos(lon) * r, Math.sin(lat) * r, -cl * Math.sin(lon) * r]; }
  function _dot3(a, b) { return a[0] * b[0] + a[1] * b[1] + a[2] * b[2]; }
  function _cross3(a, b) { return [a[1] * b[2] - a[2] * b[1], a[2] * b[0] - a[0] * b[2], a[0] * b[1] - a[1] * b[0]]; }
  function _norm3(a) { var l = Math.sqrt(_dot3(a, a)) || 1; return [a[0] / l, a[1] / l, a[2] / l]; }
  function _wrapPi(a) { while (a > Math.PI) a -= Math.PI * 2; while (a < -Math.PI) a += Math.PI * 2; return a; }
  function surfFrame(lat0, lon0) {
    var cl = Math.cos(lat0), sl = Math.sin(lat0), co = Math.cos(lon0), so = Math.sin(lon0);
    var n = [cl * co, sl, -cl * so];
    var e = [-so, 0, -co];
    var no = [-sl * co, cl, sl * so];
    var s = [-no[0], -no[1], -no[2]];
    return { lat0: lat0, lon0: lon0, n: n, e: e, no: no, s: s };
  }
  function localOf(fr, lat, lon, rad) {
    rad = rad === undefined ? 1 : rad;
    var cl = Math.cos(lat), sl = Math.sin(lat), co = Math.cos(lon), so = Math.sin(lon);
    var w = [cl * co * rad, sl * rad, -cl * so * rad];
    var rx = w[0] - fr.n[0], ry = w[1] - fr.n[1], rz = w[2] - fr.n[2];
    return { x: rx * fr.e[0] + ry * fr.e[1] + rz * fr.e[2], y: rx * fr.n[0] + ry * fr.n[1] + rz * fr.n[2], z: rx * fr.s[0] + ry * fr.s[1] + rz * fr.s[2] };
  }
  function latLonOfLocal(fr, x, y, z) {
    var w = [fr.n[0] * (1 + y) + fr.e[0] * x + fr.s[0] * z, fr.n[1] * (1 + y) + fr.e[1] * x + fr.s[1] * z, fr.n[2] * (1 + y) + fr.e[2] * x + fr.s[2] * z];
    var l = Math.sqrt(w[0] * w[0] + w[1] * w[1] + w[2] * w[2]) || 1;
    w[0] /= l; w[1] /= l; w[2] /= l;
    return { lat: Math.asin(U.clamp(w[1], -1, 1)), lon: Math.atan2(-w[2], w[0]) };
  }
  function sampleSurf(surf, lat, lon) {
    var w = surf.w, h = surf.h, hc = surf.hgt, vc = surf.v;
    var fx = ((lon + Math.PI) / U.TAU) * w, fy = ((Math.PI / 2 - lat) / Math.PI) * h;
    var x0 = Math.floor(fx), y0 = Math.floor(fy), tx = fx - x0, ty = fy - y0;
    x0 = ((x0 % w) + w) % w; var x1 = (x0 + 1) % w;
    y0 = U.clamp(y0, 0, h - 1); var y1 = U.clamp(y0 + 1, 0, h - 1);
    var i00 = y0 * w + x0, i10 = y0 * w + x1, i01 = y1 * w + x0, i11 = y1 * w + x1;
    var hh = (hc[i00] * (1 - tx) + hc[i10] * tx) * (1 - ty) + (hc[i01] * (1 - tx) + hc[i11] * tx) * ty;
    var vv = (vc[i00] * (1 - tx) + vc[i10] * tx) * (1 - ty) + (vc[i01] * (1 - tx) + vc[i11] * tx) * ty;
    return { h: hh, v: vv };
  }
  function ensureLocalCmap(st, p, surf) {
    if (!R.cmap || surf.cmapLv !== surf.lv || R.cmapDirty) {
      R.cmap = buildCmap(p, surf, st);
      surf.cmapLv = surf.lv;
      R.cmapDirty = false;
    }
  }
  function cmapAt(lat, lon) {
    var cm = R.cmap; if (!cm) return [80, 120, 70, 1];
    var fx = ((lon + Math.PI) / U.TAU) * CW, fy = ((Math.PI / 2 - lat) / Math.PI) * CH;
    var x0 = Math.floor(fx), y0 = Math.floor(fy), tx = fx - x0, ty = fy - y0;
    x0 = ((x0 % CW) + CW) % CW; var x1 = (x0 + 1) % CW;
    y0 = U.clamp(y0, 0, CH - 1); var y1 = U.clamp(y0 + 1, 0, CH - 1);
    var i00 = (y0 * CW + x0) * 4, i10 = (y0 * CW + x1) * 4, i01 = (y1 * CW + x0) * 4, i11 = (y1 * CW + x1) * 4;
    var out = [0, 0, 0, 0];
    for (var k = 0; k < 3; k++) out[k] = (cm[i00 + k] * (1 - tx) + cm[i10 + k] * tx) * (1 - ty) + (cm[i01 + k] * (1 - tx) + cm[i11 + k] * tx) * ty;
    return out;
  }
  function makeLocalCam(fr, f, camDist, y0, modelH) {
    var yaw = f.yaw || 0, elev = U.clamp(f.pitch === undefined ? 0.18 : f.pitch, -0.55, 1.38);
    var cy = Math.cos(yaw), sy = Math.sin(yaw), ce = Math.cos(elev), se = Math.sin(elev);
    // 로컬 프레임 좌표계(x=동, y=위, z=남)에서의 수평/오른쪽 방향 (이전엔 월드 벡터 성분을 잘못 써서 고위도에서 카메라가 비껴났다)
    var horiz = [sy, 0, cy];
    var rightV = [cy, 0, -sy];
    var lookH = modelH * (f.mode === 'god' ? 1.02 : 0.78), jump = f.jumpH || 0;
    var tbY = y0 + jump;
    var lookT = [rightV[0] * camDist * 0.04, tbY + lookH, rightV[2] * camDist * 0.04];
    var camY = tbY + lookH + camDist * se;
    var minCamY = tbY + Math.max(0.0006, modelH * 0.30); // 아주 낮은 로우앵글에서도 지면 아래로 파고들지 않게
    if (camY < minCamY) camY = minCamY;
    var camP = [horiz[0] * camDist * ce, camY, horiz[2] * camDist * ce];
    var fwd = _norm3([lookT[0] - camP[0], lookT[1] - camP[1], lookT[2] - camP[2]]);
    var right = _norm3(_cross3(fwd, [0, 1, 0]));
    if (!isFinite(right[0]) || Math.abs(right[0]) + Math.abs(right[1]) + Math.abs(right[2]) < 1e-5) right = [1, 0, 0];
    var up = _cross3(right, fwd);
    return { ex: camP[0], ey: camP[1], ez: camP[2], fx: fwd[0], fy: fwd[1], fz: fwd[2], rx: right[0], ry: right[1], rz: right[2], ux: up[0], uy: up[1], uz: up[2], f: (R.h / 2) / Math.tan(FOV / 2), dist: camDist, fr: fr, rightV: rightV };
  }
  function projL(cam, x, y, z) {
    var dx = x - cam.ex, dy = y - cam.ey, dz = z - cam.ez;
    var vz = dx * cam.fx + dy * cam.fy + dz * cam.fz;
    if (vz < 0.0025) return null;
    var vx = dx * cam.rx + dy * cam.ry + dz * cam.rz;
    var vy = dx * cam.ux + dy * cam.uy + dz * cam.uz;
    return { x: R.w / 2 + cam.f * vx / vz, y: R.h / 2 + (R.cyOff || 0) - cam.f * vy / vz, z: vz, s: cam.f / vz };
  }

  /* ---------- 2D 폴백 소프트웨어 3D 지형 ---------- */
  function buildLocalTerrain(st, p, fr, half, N) {
    var surf = R.surf, sea = p.sea, cols = N + 1, verts = [];
    var sunW = _norm3(SUNL);
    var sunL = [_dot3(sunW, fr.e), _dot3(sunW, fr.n), _dot3(sunW, fr.s)];
    // 초점 근처는 촘촘하고 먼 곳은 넓게: x = half * u*|u| (비균일 격자, 적은 셀로 고품질 근접 지형)
    for (var j = 0; j <= N; j++) {
      var vv = -1 + 2 * j / N;
      var z = half * vv * Math.abs(vv);
      for (var i = 0; i <= N; i++) {
        var uu = -1 + 2 * i / N;
        var x = half * uu * Math.abs(uu);
        var r2 = x * x + z * z;
        var curve = Math.sqrt(Math.max(0.03, 1 - r2)) - 1;
        var ll = latLonOfLocal(fr, x, curve, z);
        var sd = sampleSurf(surf, ll.lat, ll.lon);
        var water = sd.h < sea - 0.0005;
        var y = curve + Math.max(0, sd.h - sea) * 0.048;
        var col = cmapAt(ll.lat, ll.lon);
        verts.push({ x: x, y: y, z: z, h: sd.h, water: water, col: col, lat: ll.lat, lon: ll.lon, curve: curve });
      }
    }
    var cells = [];
    for (var cj = 0; cj < N; cj++) {
      for (var ci = 0; ci < N; ci++) {
        var a = verts[cj * cols + ci], b = verts[cj * cols + ci + 1], c = verts[(cj + 1) * cols + ci], d = verts[(cj + 1) * cols + ci + 1];
        if (!a || !b || !c || !d) continue;
        var dx1 = Math.max(1e-5, b.x - a.x), dz1 = Math.max(1e-5, c.z - a.z);
        var sx1 = (b.y - a.y) / dx1, sz1 = (c.y - a.y) / dz1;
        var nn = _norm3([-sx1, 1, -sz1]);
        var ndl = Math.max(0, nn[0] * sunL[0] + nn[1] * sunL[1] + nn[2] * sunL[2]);
        var isW = a.water && b.water && c.water && d.water;
        var shade = isW ? (0.86 + 0.14 * ndl) : (0.66 + 0.52 * ndl);
        var r = (a.col[0] + b.col[0] + c.col[0] + d.col[0]) / 4 * shade;
        var g = (a.col[1] + b.col[1] + c.col[1] + d.col[1]) / 4 * shade;
        var bl = (a.col[2] + b.col[2] + c.col[2] + d.col[2]) / 4 * shade;
        var jit = 0.95 + U.hash3(ci, cj, 991) * 0.10;
        cells.push({ r: U.clamp(r * jit, 0, 255) | 0, g: U.clamp(g * jit, 0, 255) | 0, bcol: U.clamp(bl * jit, 0, 255) | 0, water: isW });
      }
    }
    return { cols: cols, N: N, half: half, verts: verts, cells: cells, sunL: sunL };
  }
  function drawLocalTerrain(ctx, p, view, t, cam, fr, half, N) {
    var key = fr.lat0.toFixed(2) + '|' + fr.lon0.toFixed(2) + '|' + N + '|' + half.toFixed(2) + '|' + p.id + '|' + (p.terr ? p.terr.version : 0);
    if (!LSRF.terrain || LSRF.key !== key) { LSRF.terrain = buildLocalTerrain(R, p, fr, half, N); LSRF.key = key; }
    var G = LSRF.terrain, cols = G.cols, verts = G.verts;
    var nV = verts.length;
    if (!LSRF._vx || LSRF._vx.length !== nV) { LSRF._vx = new Float32Array(nV); LSRF._vy = new Float32Array(nV); LSRF._vz = new Float32Array(nV); LSRF._ok = new Uint8Array(nV); }
    var vx = LSRF._vx, vy = LSRF._vy, vz = LSRF._vz, okV = LSRF._ok;
    for (var i = 0; i < nV; i++) {
      var v = verts[i];
      var pr = projL(cam, v.x, v.y, v.z);
      if (pr && pr.z < 80) { vx[i] = pr.x; vy[i] = pr.y; vz[i] = pr.z; okV[i] = 1; } else okV[i] = 0;
    }
    var N2 = G.N;
    var list = LSRF._list || (LSRF._list = []);
    list.length = 0;
    for (var cj = 0; cj < N2; cj++) {
      var r0 = cj * cols, r1 = (cj + 1) * cols;
      for (var ci2 = 0; ci2 < N2; ci2++) {
        var ia = r0 + ci2, ib = r0 + ci2 + 1, ic = r1 + ci2, id = r1 + ci2 + 1;
        if (!okV[ia] || !okV[ib] || !okV[ic] || !okV[id]) continue;
        var minx = Math.min(vx[ia], vx[ib], vx[ic], vx[id]), maxx = Math.max(vx[ia], vx[ib], vx[ic], vx[id]);
        var miny = Math.min(vy[ia], vy[ib], vy[ic], vy[id]), maxy = Math.max(vy[ia], vy[ib], vy[ic], vy[id]);
        if (maxx < -4 || minx > R.w + 4 || maxy < -4 || miny > R.h + 4) continue;
        var cellq = G.cells[cj * N2 + ci2];
        if (!cellq) continue;
        list.push({ ia: ia, ib: ib, ic: ic, id: id, z: (vz[ia] + vz[ib] + vz[ic] + vz[id]) / 4, q: cellq });
      }
    }
    list.sort(function (x, y) { return y.z - x.z; });
    ctx.save();
    for (var li = 0; li < list.length; li++) {
      var it = list[li], q2 = it.q;
      ctx.fillStyle = 'rgb(' + q2.r + ',' + q2.g + ',' + q2.bcol + ')';
      ctx.beginPath();
      ctx.moveTo(vx[it.ia], vy[it.ia]); ctx.lineTo(vx[it.ib], vy[it.ib]); ctx.lineTo(vx[it.id], vy[it.id]); ctx.lineTo(vx[it.ic], vy[it.ic]);
      ctx.closePath(); ctx.fill();
    }
    // 가까운 풀·모래 디테일 (초근접)
    if (cam.dist < 0.16) {
      var surf = R.surf;
      for (var gk = 0; gk < 90; gk++) {
        var ga = U.hash3(gk, 7, 33) * U.TAU, gr = Math.sqrt(U.hash3(gk, 9, 51)) * Math.min(0.10, half * 0.35);
        var lx = Math.cos(ga) * gr, lz = Math.sin(ga) * gr;
        var curveG = Math.sqrt(Math.max(0.03, 1 - lx * lx - lz * lz)) - 1;
        var llg = latLonOfLocal(fr, lx, curveG, lz);
        var sdg = sampleSurf(surf, llg.lat, llg.lon);
        if (sdg.h < p.sea + 0.006) continue;
        var gy = curveG + (sdg.h - p.sea) * 0.048;
        var pg = projL(cam, lx, gy, lz);
        if (!pg || pg.x < -4 || pg.x > R.w + 4 || pg.y < -4 || pg.y > R.h + 4) continue;
        var tuftH = Math.max(1.2, pg.s * (0.0016 + U.hash3(gk, 12, 77) * 0.0022));
        ctx.strokeStyle = (gk % 3 === 0) ? 'rgba(140,170,90,0.45)' : 'rgba(34,74,32,0.48)';
        ctx.lineWidth = Math.max(0.7, tuftH * 0.16);
        ctx.beginPath(); ctx.moveTo(pg.x, pg.y); ctx.lineTo(pg.x + (ga - 3.14) * tuftH * 0.35, pg.y - tuftH); ctx.stroke();
      }
      for (var wk = 0; wk < 28; wk++) {
        var wa = U.hash3(wk, 3, 11) * U.TAU + t * 0.04, wr = Math.sqrt(U.hash3(wk, 5, 17)) * Math.min(0.14, half * 0.5);
        var wx2 = Math.cos(wa) * wr, wz2 = Math.sin(wa) * wr;
        var cw2 = Math.sqrt(Math.max(0.03, 1 - wx2 * wx2 - wz2 * wz2)) - 1;
        var llw = latLonOfLocal(fr, wx2, cw2, wz2);
        var sdw = sampleSurf(surf, llw.lat, llw.lon);
        if (sdw.h >= p.sea - 0.004) continue;
        var pw = projL(cam, wx2, cw2, wz2);
        if (!pw) continue;
        var shim = 0.5 + 0.5 * Math.sin(t * 2.2 + wk * 1.7);
        ctx.strokeStyle = 'rgba(210,238,255,' + (0.16 + 0.20 * shim).toFixed(3) + ')';
        ctx.lineWidth = 1;
        ctx.beginPath(); ctx.moveTo(pw.x - pw.s * 0.008, pw.y); ctx.lineTo(pw.x + pw.s * 0.008, pw.y); ctx.stroke();
      }
    }
    ctx.restore();
  }

  /* ---------- 2D 폴백 3D 스타일 인물·신 ---------- */
  function personPalette(per, civ, stage) {
    var cc = U.hexC((civ && civ.color) || '#8fd8ff'), civN = [cc[0] / 255, cc[1] / 255, cc[2] / 255];
    var seed = Math.abs((per.traitSeed || 0.31) + (per.id || 0) * 0.137);
    var skins = [[236, 198, 160], [222, 176, 136], [196, 150, 110], [246, 218, 188]];
    var hairs = [[26, 20, 17], [56, 38, 26], [116, 80, 44], [196, 180, 146], [136, 136, 146], [98, 42, 32]];
    var skin = skins[Math.floor(seed * 7) % skins.length], hair = hairs[Math.floor(seed * 13) % hairs.length];
    function mix(a, b, t) { return [a[0] + (b[0] - a[0]) * t, a[1] + (b[1] - a[1]) * t, a[2] + (b[2] - a[2]) * t]; }
    var civC = [cc[0], cc[1], cc[2]];
    var out, pants, trim, armor = false, robe = false, shirt = null, tie = null;
    if (stage === 0) { out = mix([132, 96, 64], civC, 0.16); pants = [92, 68, 48]; trim = [176, 148, 96]; }
    else if (stage === 1) { out = mix([226, 206, 162], civC, 0.28); pants = [150, 116, 82]; trim = [102, 72, 44]; }
    else if (stage === 2) {
      if (per.isLeader || per.job === 'warrior') { out = [150, 158, 172]; pants = [62, 68, 84]; trim = [224, 190, 92]; armor = true; }
      else { out = mix([112, 86, 152], civC, 0.40); pants = [68, 60, 76]; trim = [214, 184, 112]; robe = true; }
    } else if (stage === 3) { out = [60, 54, 54]; pants = [54, 54, 64]; trim = [198, 188, 168]; }
    else if (stage === 4) {
      if (per.isLeader) { out = [38, 42, 58]; pants = [34, 38, 50]; trim = [206, 192, 156]; shirt = [226, 230, 236]; tie = mix(civC, [190, 56, 56], 0.4); }
      else { out = mix([100, 140, 200], civC, 0.34); if (seed * 7 % 1 < 0.22) out = [188, 96, 76]; if (seed * 11 % 1 < 0.18) out = [80, 148, 112]; pants = [52, 62, 84]; trim = [232, 232, 226]; }
    } else { out = [236, 244, 252]; pants = [180, 196, 218]; trim = mix(civC, [110, 240, 255], 0.4); }
    return { out: out, pants: pants, trim: trim, skin: skin, hair: hair, armor: armor, robe: robe, shirt: shirt, tie: tie, seed: seed, civC: civC };
  }
  function css3(c, f, a) {
    return 'rgba(' + Math.min(255, Math.max(0, c[0] * f) | 0) + ',' + Math.min(255, Math.max(0, c[1] * f) | 0) + ',' + Math.min(255, Math.max(0, c[2] * f) | 0) + ',' + (a === undefined ? 1 : a) + ')';
  }
  function drawLimb2(ctx, x0, y0, x1, y1, w, col, hi) {
    ctx.lineCap = 'round';
    ctx.strokeStyle = css3(col, 0.72, 1); ctx.lineWidth = w; ctx.beginPath(); ctx.moveTo(x0, y0); ctx.lineTo(x1, y1); ctx.stroke();
    ctx.strokeStyle = css3(col, 1.12, 1); ctx.lineWidth = w * 0.62; ctx.beginPath(); ctx.moveTo(x0 - w * 0.14, y0); ctx.lineTo(x1 - w * 0.14, y1); ctx.stroke();
    if (hi) { ctx.strokeStyle = 'rgba(255,255,255,0.22)'; ctx.lineWidth = w * 0.18; ctx.beginPath(); ctx.moveTo(x0 - w * 0.22, y0); ctx.lineTo(x1 - w * 0.22, y1); ctx.stroke(); }
  }
  function drawPerson2D3(ctx, per, civ, sx, sy, H, t, anim) {
    // sx,sy = 발밑 지면 접점, H = 머리끝까지 픽셀 높이
    if (H < 3) return;
    var stage = civ ? U.clamp(civ.stage | 0, 0, 5) : 0;
    var pal = personPalette(per, civ, stage);
    var det = H >= 34 ? 2 : (H >= 15 ? 1 : 0);
    var moving = anim.moving, run = anim.run, jump = anim.jump || 0;
    var sw = moving ? Math.sin(anim.animT) * (run ? 0.95 : 0.62) : 0;
    var bob = moving ? Math.abs(Math.sin(anim.animT)) * H * 0.012 : Math.sin(anim.animT * 0.6) * H * 0.006;
    var lift = jump * H * 0.75;
    var fy = sy - lift - bob;
    // 접지 그림자
    ctx.save();
    var shr = U.sat(1 - lift / (H * 0.9));
    ctx.fillStyle = 'rgba(2,5,12,' + (0.36 * shr).toFixed(3) + ')';
    ctx.beginPath(); ctx.ellipse(sx + H * 0.05, sy + H * 0.01, H * 0.26 * shr + 2, H * 0.095 * shr + 1, 0, 0, TAU); ctx.fill();
    ctx.restore();
    var isPoss = !!(anim.possessed);
    // 빙의 발밑 금빛 링
    if (isPoss) {
      ctx.save(); ctx.globalCompositeOperation = 'lighter';
      ctx.strokeStyle = 'rgba(255,224,140,' + (0.85 + 0.12 * Math.sin(t * 5)).toFixed(3) + ')';
      ctx.lineWidth = Math.max(1.4, H * 0.022);
      var rr0 = H * (0.30 + 0.02 * Math.sin(t * 4));
      ctx.beginPath(); ctx.ellipse(sx, sy + H * 0.015, rr0, rr0 * 0.36, 0, 0, TAU); ctx.stroke();
      ctx.globalAlpha = 0.45; ctx.beginPath(); ctx.ellipse(sx, sy + H * 0.015, rr0 * 1.45, rr0 * 0.52, 0, 0, TAU); ctx.stroke();
      ctx.restore();
    }
    // 망토(지도자·중세)
    if (per.isLeader) {
      var capeC = stage >= 4 ? personPalette(per, civ, stage).civC.map(function (x) { return x * 0.55 + 40; }) : [150 + pal.civC[0] * 0.2, 46 + pal.civC[1] * 0.12, 48 + pal.civC[2] * 0.12];
      var cw = H * 0.26, sway = Math.sin(t * 2.2 + pal.seed * 7) * H * 0.025 + (moving ? Math.sin(anim.animT) * H * 0.02 : 0);
      var cg = ctx.createLinearGradient(sx - cw, 0, sx + cw, 0);
      cg.addColorStop(0, css3(capeC, 0.62, 1)); cg.addColorStop(0.5, css3(capeC, 1.0, 1)); cg.addColorStop(1, css3(capeC, 0.62, 1));
      ctx.fillStyle = cg;
      ctx.beginPath();
      ctx.moveTo(sx - H * 0.15, fy - H * 0.79);
      ctx.quadraticCurveTo(sx - cw - sway, fy - H * 0.40, sx - cw * 1.15 + sway, fy - H * 0.05);
      ctx.lineTo(sx + cw * 1.15 + sway, fy - H * 0.05);
      ctx.quadraticCurveTo(sx + cw - sway, fy - H * 0.40, sx + H * 0.15, fy - H * 0.79);
      ctx.closePath(); ctx.fill();
    }
    // 다리
    var hipY = fy - H * 0.47, footY = fy - H * 0.035;
    var legW = Math.max(1.6, H * 0.105);
    var lfx = sx - H * 0.085 + Math.sin(sw) * H * 0.10 + (jump > 0 ? H * 0.03 : 0);
    var rfx = sx + H * 0.085 - Math.sin(sw) * H * 0.10 - (jump > 0 ? H * 0.03 : 0);
    var lfy = footY - Math.max(0, Math.sin(sw)) * H * 0.06 - jump * H * 0.5;
    var rfy = footY - Math.max(0, -Math.sin(sw)) * H * 0.06 - jump * H * 0.5;
    drawLimb2(ctx, sx - H * 0.075, hipY, lfx, lfy, legW, pal.pants, det >= 1);
    drawLimb2(ctx, sx + H * 0.075, hipY, rfx, rfy, legW, pal.pants, det >= 1);
    // 신발
    ctx.fillStyle = stage >= 4 ? css3([40, 44, 58], 1, 1) : css3([54, 40, 28], 1, 1);
    ctx.beginPath(); ctx.ellipse(lfx, lfy + H * 0.018, H * 0.07, H * 0.032, 0, 0, TAU); ctx.fill();
    ctx.beginPath(); ctx.ellipse(rfx, rfy + H * 0.018, H * 0.07, H * 0.032, 0, 0, TAU); ctx.fill();
    if (stage >= 3 && det >= 1) {
      ctx.fillStyle = css3(pal.trim, 1, 0.9);
      ctx.fillRect(lfx - H * 0.065, lfy + H * 0.025, H * 0.13, H * 0.012);
      ctx.fillRect(rfx - H * 0.065, rfy + H * 0.025, H * 0.13, H * 0.012);
    }
    // 몸통 (시대별 의상)
    var shY = fy - H * 0.78, waY = fy - H * 0.45, tw = H * 0.165;
    if (pal.robe) {
      var rg = ctx.createLinearGradient(sx - tw * 1.4, 0, sx + tw * 1.4, 0);
      rg.addColorStop(0, css3(pal.out, 0.66, 1)); rg.addColorStop(0.45, css3(pal.out, 1.05, 1)); rg.addColorStop(1, css3(pal.out, 0.70, 1));
      ctx.fillStyle = rg;
      ctx.beginPath(); ctx.moveTo(sx - H * 0.15, shY); ctx.lineTo(sx + H * 0.15, shY);
      ctx.quadraticCurveTo(sx + tw * 1.55, fy - H * 0.24, sx + tw * 1.65, fy - H * 0.075);
      ctx.quadraticCurveTo(sx, fy - H * 0.03, sx - tw * 1.65, fy - H * 0.075);
      ctx.quadraticCurveTo(sx - tw * 1.55, fy - H * 0.24, sx - H * 0.15, shY); ctx.closePath(); ctx.fill();
      ctx.strokeStyle = css3(pal.trim, 1, 0.95); ctx.lineWidth = Math.max(1, H * 0.018);
      ctx.beginPath(); ctx.moveTo(sx - H * 0.055, shY + H * 0.01); ctx.lineTo(sx, waY + H * 0.08); ctx.lineTo(sx + H * 0.055, shY + H * 0.01); ctx.stroke();
      ctx.beginPath(); ctx.moveTo(sx - tw * 1.5, waY + H * 0.10); ctx.quadraticCurveTo(sx, waY + H * 0.14, sx + tw * 1.5, waY + H * 0.10); ctx.stroke();
    } else {
      var tg = ctx.createLinearGradient(sx - tw, 0, sx + tw, 0);
      tg.addColorStop(0, css3(pal.out, 0.68, 1)); tg.addColorStop(0.42, css3(pal.out, 1.06, 1)); tg.addColorStop(1, css3(pal.out, 0.72, 1));
      ctx.fillStyle = tg;
      if (ctx.roundRect) { ctx.beginPath(); ctx.roundRect(sx - tw, shY, tw * 2, waY - shY + H * 0.05, H * 0.055); ctx.fill(); }
      else ctx.fillRect(sx - tw, shY, tw * 2, waY - shY + H * 0.05);
      // 어깨
      ctx.fillStyle = css3(pal.out, 1.02, 1);
      ctx.beginPath(); ctx.ellipse(sx - H * 0.17, shY + H * 0.025, H * 0.085, H * 0.052, -0.18, 0, TAU); ctx.fill();
      ctx.beginPath(); ctx.ellipse(sx + H * 0.17, shY + H * 0.025, H * 0.085, H * 0.052, 0.18, 0, TAU); ctx.fill();
      if (pal.armor) {
        var ag = ctx.createLinearGradient(sx - tw, shY, sx + tw, waY);
        ag.addColorStop(0, 'rgba(240,246,255,0.55)'); ag.addColorStop(0.5, css3([170,180,196], 1, 1)); ag.addColorStop(1, css3([96,104,120], 1, 1));
        ctx.fillStyle = ag;
        ctx.beginPath(); ctx.roundRect ? ctx.roundRect(sx - tw * 0.82, shY + H * 0.06, tw * 1.64, H * 0.19, H * 0.03) : ctx.rect(sx - tw * 0.82, shY + H * 0.06, tw * 1.64, H * 0.19); ctx.fill();
        ctx.strokeStyle = css3(pal.trim, 1, 0.95); ctx.lineWidth = Math.max(1, H * 0.014);
        ctx.beginPath(); ctx.moveTo(sx - tw * 0.6, shY + H * 0.06); ctx.lineTo(sx - tw * 0.6, waY - H * 0.02); ctx.moveTo(sx + tw * 0.6, shY + H * 0.06); ctx.lineTo(sx + tw * 0.6, waY - H * 0.02); ctx.stroke();
        ctx.fillStyle = css3(pal.trim, 1.1, 1); ctx.beginPath(); ctx.arc(sx, shY + H * 0.14, H * 0.024, 0, TAU); ctx.fill();
      } else if (pal.shirt) {
        ctx.fillStyle = css3(pal.shirt, 1, 1);
        ctx.beginPath(); ctx.moveTo(sx - H * 0.055, shY + H * 0.01); ctx.lineTo(sx + H * 0.055, shY + H * 0.01); ctx.lineTo(sx, shY + H * 0.15); ctx.closePath(); ctx.fill();
        ctx.fillStyle = css3(pal.tie, 1, 1);
        ctx.beginPath(); ctx.moveTo(sx - H * 0.013, shY + H * 0.035); ctx.lineTo(sx + H * 0.013, shY + H * 0.035); ctx.lineTo(sx + H * 0.017, shY + H * 0.16); ctx.lineTo(sx, shY + H * 0.185); ctx.lineTo(sx - H * 0.017, shY + H * 0.16); ctx.closePath(); ctx.fill();
        ctx.fillStyle = css3(pal.out, 0.88, 1);
        ctx.beginPath(); ctx.moveTo(sx - H * 0.13, shY + H * 0.02); ctx.lineTo(sx - H * 0.035, shY + H * 0.02); ctx.lineTo(sx - H * 0.055, shY + H * 0.14); ctx.lineTo(sx - H * 0.13, shY + H * 0.16); ctx.closePath(); ctx.fill();
        ctx.beginPath(); ctx.moveTo(sx + H * 0.13, shY + H * 0.02); ctx.lineTo(sx + H * 0.035, shY + H * 0.02); ctx.lineTo(sx + H * 0.055, shY + H * 0.14); ctx.lineTo(sx + H * 0.13, shY + H * 0.16); ctx.closePath(); ctx.fill();
      } else if (stage === 4) {
        // 캐주얼 후드·포켓
        ctx.fillStyle = css3(pal.trim, 1, 0.85);
        ctx.beginPath(); ctx.roundRect ? ctx.roundRect(sx - H * 0.07, waY - H * 0.12, H * 0.14, H * 0.075, H * 0.02) : ctx.rect(sx - H * 0.07, waY - H * 0.12, H * 0.14, H * 0.075); ctx.fill();
        ctx.strokeStyle = css3(pal.out, 1.35, 0.9); ctx.lineWidth = Math.max(1, H * 0.012);
        ctx.beginPath(); ctx.moveTo(sx - H * 0.05, shY + H * 0.02); ctx.lineTo(sx - H * 0.035, shY + H * 0.13); ctx.moveTo(sx + H * 0.05, shY + H * 0.02); ctx.lineTo(sx + H * 0.035, shY + H * 0.13); ctx.stroke();
      } else if (stage === 5) {
        ctx.fillStyle = css3(pal.trim, 1, 0.95); ctx.fillRect(sx - tw * 0.9, shY + H * 0.14, tw * 1.8, H * 0.03);
        ctx.fillStyle = 'rgba(255,255,255,0.30)'; ctx.fillRect(sx - tw * 0.72, shY + H * 0.055, tw * 0.36, H * 0.055);
        ctx.fillStyle = css3([38, 46, 70], 1, 1); ctx.fillRect(sx + tw * 0.35, shY + H * 0.06, tw * 0.42, H * 0.10);
        ctx.fillStyle = css3(pal.trim, 1, 1); ctx.fillRect(sx + tw * 0.45, shY + H * 0.085, tw * 0.22, H * 0.02);
      } else if (stage === 3) {
        ctx.fillStyle = css3([146, 100, 66], 1, 1);
        ctx.beginPath(); ctx.moveTo(sx - tw * 0.55, shY + H * 0.05); ctx.lineTo(sx + tw * 0.55, shY + H * 0.05); ctx.lineTo(sx + tw * 0.42, waY + H * 0.05); ctx.lineTo(sx - tw * 0.42, waY + H * 0.05); ctx.closePath(); ctx.fill();
        ctx.fillStyle = css3(pal.out, 1.25, 1);
        ctx.beginPath(); ctx.moveTo(sx - tw * 0.95, shY + H * 0.03); ctx.lineTo(sx - tw * 0.4, shY + H * 0.03); ctx.lineTo(sx - tw * 0.48, waY + H * 0.08); ctx.lineTo(sx - tw * 0.95, waY + H * 0.08); ctx.closePath(); ctx.fill();
        ctx.beginPath(); ctx.moveTo(sx + tw * 0.95, shY + H * 0.03); ctx.lineTo(sx + tw * 0.4, shY + H * 0.03); ctx.lineTo(sx + tw * 0.48, waY + H * 0.08); ctx.lineTo(sx + tw * 0.95, waY + H * 0.08); ctx.closePath(); ctx.fill();
        ctx.fillStyle = css3([226, 198, 120], 1, 1); ctx.beginPath(); ctx.arc(sx - tw * 0.28, shY + H * 0.13, H * 0.014, 0, TAU); ctx.fill();
      } else if (stage === 0) {
        // 원시 가죽·털옷
        ctx.fillStyle = css3(pal.trim, 1, 0.95);
        ctx.beginPath(); ctx.ellipse(sx, shY + H * 0.025, H * 0.19, H * 0.055, 0, 0, TAU); ctx.fill();
        ctx.strokeStyle = css3([92, 64, 42], 1, 0.9); ctx.lineWidth = Math.max(1, H * 0.012);
        ctx.beginPath(); ctx.moveTo(sx - tw * 1.15, waY + H * 0.03); ctx.lineTo(sx + tw * 1.1, waY - H * 0.01); ctx.stroke();
        ctx.beginPath(); ctx.moveTo(sx + tw * 0.45, shY + H * 0.02); ctx.lineTo(sx - tw * 0.55, waY); ctx.stroke();
      } else if (stage === 1) {
        // 고대 튜닉 끈·벨트
        ctx.fillStyle = css3(pal.trim, 1, 0.95);
        ctx.fillRect(sx - tw * 1.02, waY - H * 0.03, tw * 2.04, H * 0.035);
        ctx.fillStyle = css3([236, 226, 196], 1, 0.9);
        ctx.beginPath(); ctx.moveTo(sx - H * 0.065, shY + H * 0.01); ctx.lineTo(sx + H * 0.065, shY + H * 0.01); ctx.lineTo(sx + H * 0.03, shY + H * 0.11); ctx.lineTo(sx - H * 0.03, shY + H * 0.11); ctx.closePath(); ctx.fill();
      } else if (stage === 2) {
        // 중세 튜닉 자락·버클
        ctx.fillStyle = css3(pal.out, 1.25, 1);
        ctx.beginPath(); ctx.moveTo(sx - tw * 0.85, waY + H * 0.02); ctx.lineTo(sx - tw * 0.45, waY + H * 0.02); ctx.lineTo(sx - tw * 0.5, waY + H * 0.16); ctx.lineTo(sx - tw * 0.8, waY + H * 0.16); ctx.closePath(); ctx.fill();
        ctx.fillStyle = css3(pal.trim, 1, 1); ctx.fillRect(sx - tw * 1.0, waY - H * 0.025, tw * 2.0, H * 0.03);
        ctx.fillStyle = css3(pal.trim, 1.2, 1); ctx.fillRect(sx - H * 0.025, waY - H * 0.028, H * 0.05, H * 0.036);
      }
    }
    // 허리띠
    if (!pal.robe && stage >= 1 && stage <= 3) {
      ctx.fillStyle = css3([64, 46, 28], 1, 0.95); ctx.fillRect(sx - tw * 1.02, waY - H * 0.03, tw * 2.04, H * 0.03);
      ctx.fillStyle = css3([226, 194, 110], 1, 1); ctx.fillRect(sx - H * 0.025, waY - H * 0.035, H * 0.05, H * 0.04);
    }
    // 팔
    var shLx = sx - H * 0.165, shRx = sx + H * 0.165;
    var armW = Math.max(1.5, H * 0.082);
    var laHx = shLx - H * 0.045 + Math.sin(sw) * H * 0.065, laHy = shY + H * 0.27 - Math.abs(Math.sin(sw)) * H * 0.03;
    var raHx = shRx + H * 0.045 - Math.sin(sw) * H * 0.065, raHy = shY + H * 0.27 - Math.abs(Math.sin(sw)) * H * 0.03;
    var swT = anim.swing || 0;
    if (swT > 0) { raHx = shRx + H * 0.10 * Math.sin(swT * Math.PI); raHy = shY + H * (0.27 - 0.25 * Math.sin(swT * Math.PI)); }
    if (per.mode === 'talk' && !moving) { raHx = shRx + H * 0.13 + Math.sin(t * 5 + pal.seed) * H * 0.045; raHy = shY + H * 0.12 - Math.abs(Math.sin(t * 5)) * H * 0.04; }
    if (jump > 0) { laHy -= H * 0.10 * jump; raHy -= H * 0.10 * jump; }
    drawLimb2(ctx, shLx, shY + H * 0.06, laHx, laHy, armW, pal.out, det >= 1);
    drawLimb2(ctx, shRx, shY + H * 0.06, raHx, raHy, armW, pal.out, det >= 1);
    // 손
    ctx.fillStyle = css3(pal.skin, 1, 1);
    ctx.beginPath(); ctx.arc(laHx, laHy + H * 0.025, H * 0.042, 0, TAU); ctx.fill();
    ctx.beginPath(); ctx.arc(raHx, raHy + H * 0.025, H * 0.042, 0, TAU); ctx.fill();
    // 직업 소품
    var job = per.job;
    if (det >= 1) {
      if (job === 'farmer' || stage === 0) {
        ctx.strokeStyle = 'rgba(128,92,52,0.95)'; ctx.lineWidth = Math.max(1, H * 0.02);
        ctx.beginPath(); ctx.moveTo(raHx, raHy + H * 0.02); ctx.lineTo(raHx + H * 0.02, raHy - H * 0.18); ctx.stroke();
        ctx.fillStyle = 'rgba(120,130,142,0.95)'; ctx.fillRect(raHx - H * 0.04, raHy - H * 0.19, H * 0.10, H * 0.035);
      } else if (job === 'warrior' || (per.isLeader && stage <= 3 && stage >= 1)) {
        ctx.save(); ctx.translate(raHx, raHy + H * 0.03); ctx.rotate(-0.25 - Math.sin(t * 1.4 + pal.seed) * 0.03);
        ctx.fillStyle = 'rgba(92,66,38,0.98)'; ctx.fillRect(-H * 0.018, -H * 0.02, H * 0.036, H * 0.08);
        ctx.fillStyle = css3(pal.trim, 1.2, 1); ctx.fillRect(-H * 0.06, -H * 0.03, H * 0.12, H * 0.028);
        var bg = ctx.createLinearGradient(-H * 0.02, 0, H * 0.02, 0);
        bg.addColorStop(0, '#f4f8ff'); bg.addColorStop(0.5, '#bfcbdc'); bg.addColorStop(1, '#7f8ca2');
        ctx.fillStyle = bg; ctx.beginPath(); ctx.moveTo(-H * 0.024, -H * 0.03); ctx.lineTo(H * 0.024, -H * 0.03); ctx.lineTo(H * 0.02, -H * 0.34); ctx.lineTo(0, -H * 0.39); ctx.lineTo(-H * 0.02, -H * 0.34); ctx.closePath(); ctx.fill();
        ctx.restore();
      } else if (job === 'priest') {
        ctx.strokeStyle = 'rgba(120,88,48,0.98)'; ctx.lineWidth = Math.max(1.2, H * 0.022);
        ctx.beginPath(); ctx.moveTo(raHx + H * 0.01, raHy + H * 0.13); ctx.lineTo(raHx + H * 0.01, raHy - H * 0.27); ctx.stroke();
        ctx.fillStyle = 'rgba(255,224,132,0.95)'; ctx.beginPath(); ctx.arc(raHx + H * 0.01, raHy - H * 0.28, H * 0.034, 0, TAU); ctx.fill();
        ctx.strokeStyle = 'rgba(255,230,150,0.65)'; ctx.lineWidth = Math.max(1, H * 0.014); ctx.beginPath(); ctx.arc(raHx + H * 0.01, raHy - H * 0.28, H * 0.065, 0, TAU); ctx.stroke();
      } else if (job === 'scholar') {
        ctx.save(); ctx.translate(raHx - H * 0.03, raHy + H * 0.03); ctx.rotate(-0.15);
        ctx.fillStyle = '#522f22'; ctx.fillRect(-H * 0.055, -H * 0.04, H * 0.12, H * 0.15);
        ctx.fillStyle = '#efe4c4'; ctx.fillRect(-H * 0.042, -H * 0.025, H * 0.094, H * 0.12);
        ctx.strokeStyle = 'rgba(90,60,40,0.6)'; ctx.lineWidth = 1; for (var bl = 0; bl < 3; bl++) { ctx.beginPath(); ctx.moveTo(-H * 0.03, bl * H * 0.03); ctx.lineTo(H * 0.038, bl * H * 0.03); ctx.stroke(); }
        ctx.restore();
      } else if (job === 'merchant') {
        ctx.fillStyle = 'rgba(132,92,50,0.98)'; ctx.beginPath(); ctx.ellipse(sx - H * 0.19, waY + H * 0.07, H * 0.07, H * 0.08, 0, 0, TAU); ctx.fill();
        ctx.fillStyle = 'rgba(226,190,104,0.95)'; ctx.beginPath(); ctx.arc(sx - H * 0.19, waY + H * 0.06, H * 0.02, 0, TAU); ctx.fill();
      }
    }
    // 목
    ctx.fillStyle = css3(pal.skin, 0.86, 1); ctx.fillRect(sx - H * 0.045, fy - H * 0.845, H * 0.09, H * 0.065);
    // 머리
    var hy = fy - H * 0.90, hr = H * 0.105;
    // 뒤 머리
    if (pal.seed > 0.35) {
      ctx.fillStyle = css3(pal.hair, 0.86, 1);
      ctx.beginPath(); ctx.ellipse(sx, hy + hr * 0.35, hr * 1.08, hr * 1.35, 0, 0, TAU); ctx.fill();
    }
    var hg = ctx.createRadialGradient(sx - hr * 0.32, hy - hr * 0.34, hr * 0.1, sx, hy, hr * 1.15);
    hg.addColorStop(0, css3(pal.skin, 1.18, 1)); hg.addColorStop(0.55, css3(pal.skin, 1, 1)); hg.addColorStop(1, css3(pal.skin, 0.72, 1));
    ctx.fillStyle = hg; ctx.beginPath(); ctx.arc(sx, hy, hr, 0, TAU); ctx.fill();
    // 귀
    ctx.fillStyle = css3(pal.skin, 0.84, 1);
    ctx.beginPath(); ctx.ellipse(sx - hr * 1.02, hy + hr * 0.06, hr * 0.2, hr * 0.32, 0, 0, TAU); ctx.fill();
    ctx.beginPath(); ctx.ellipse(sx + hr * 1.02, hy + hr * 0.06, hr * 0.2, hr * 0.32, 0, 0, TAU); ctx.fill();
    // 헤어 (앞머리·스타일)
    var hs = Math.floor(pal.seed * 17) % 5;
    var hcol = pal.hair;
    ctx.fillStyle = css3(hcol, 1, 1);
    ctx.beginPath();
    ctx.arc(sx, hy - hr * 0.12, hr * 1.07, Math.PI * 1.02, Math.PI * 1.98);
    ctx.quadraticCurveTo(sx + hr * 0.7, hy - hr * 0.36, sx + hr * 0.18, hy - hr * 0.44);
    ctx.quadraticCurveTo(sx - hr * 0.3, hy - hr * 0.78, sx - hr * 0.92, hy - hr * 0.30);
    ctx.closePath(); ctx.fill();
    // 윤기
    ctx.strokeStyle = 'rgba(255,255,255,0.16)'; ctx.lineWidth = Math.max(1, hr * 0.12);
    ctx.beginPath(); ctx.arc(sx - hr * 0.08, hy - hr * 0.18, hr * 0.78, Math.PI * 1.15, Math.PI * 1.6); ctx.stroke();
    if (hs === 2) { ctx.fillStyle = css3(hcol, 1, 1); ctx.beginPath(); ctx.arc(sx, hy - hr * 1.25, hr * 0.42, 0, TAU); ctx.fill(); }
    else if (hs === 1) { ctx.beginPath(); ctx.ellipse(sx, hy + hr * 0.85, hr * 0.9, hr * 1.0, 0, 0, TAU); ctx.fill(); }
    else if (hs === 3) { ctx.beginPath(); ctx.ellipse(sx - hr * 0.95, hy + hr * 0.05, hr * 0.28, hr * 0.75, 0.1, 0, TAU); ctx.fill(); ctx.beginPath(); ctx.ellipse(sx + hr * 0.95, hy + hr * 0.05, hr * 0.28, hr * 0.75, -0.1, 0, TAU); ctx.fill(); }
    // 얼굴 디테일
    if (det >= 1) {
      var ey = hy + hr * 0.02, ex = hr * 0.42;
      [-1, 1].forEach(function (sd) {
        ctx.fillStyle = 'rgba(250,250,248,0.98)';
        ctx.beginPath(); ctx.ellipse(sx + sd * ex, ey, hr * 0.29, hr * 0.205, 0, 0, TAU); ctx.fill();
        ctx.fillStyle = stage === 5 ? '#3fd8ff' : '#2a2420';
        ctx.beginPath(); ctx.arc(sx + sd * ex + ((moving || per.mode === 'talk') ? sd * hr * 0.02 : 0), ey + hr * 0.01, hr * 0.155, 0, TAU); ctx.fill();
        if (det >= 2) { ctx.fillStyle = 'rgba(255,255,255,0.95)'; ctx.beginPath(); ctx.arc(sx + sd * ex - hr * 0.055, ey - hr * 0.05, hr * 0.045, 0, TAU); ctx.fill(); }
        ctx.strokeStyle = css3(hcol, 0.8, 0.95); ctx.lineWidth = Math.max(1, hr * 0.11); ctx.lineCap = 'round';
        ctx.beginPath(); ctx.moveTo(sx + sd * ex - hr * 0.25, ey - hr * 0.035); ctx.lineTo(sx + sd * ex + hr * 0.25, ey - hr * 0.035); ctx.stroke();
        if (sd > 0 && per.mode === 'talk') { ctx.beginPath(); ctx.moveTo(sx + ex, ey - hr * 0.36); ctx.lineTo(sx + ex + hr * 0.22, ey - hr * 0.32); ctx.stroke(); }
      });
      ctx.fillStyle = css3(pal.skin, 0.78, 0.9);
      ctx.beginPath(); ctx.ellipse(sx - hr * 0.05, hy + hr * 0.14, hr * 0.12, hr * 0.14, 0.2, 0, TAU); ctx.fill();
      ctx.strokeStyle = css3(pal.skin, 0.62, 0.9); ctx.lineWidth = Math.max(1, hr * 0.055);
      ctx.beginPath(); ctx.moveTo(sx, hy + hr * 0.06); ctx.lineTo(sx - hr * 0.03, hy + hr * 0.26); ctx.lineTo(sx + hr * 0.04, hy + hr * 0.28); ctx.stroke();
      ctx.strokeStyle = 'rgba(120,52,44,0.9)'; ctx.lineWidth = Math.max(1, hr * 0.08);
      ctx.beginPath();
      if (per.mode === 'talk' || moving) { ctx.arc(sx, hy + hr * 0.32, hr * 0.2, 0.12 * Math.PI, 0.88 * Math.PI); }
      else { ctx.moveTo(sx - hr * 0.18, hy + hr * 0.46); ctx.quadraticCurveTo(sx, hy + hr * 0.53, sx + hr * 0.18, hy + hr * 0.46); }
      ctx.stroke();
      if (pal.seed > 0.66 && stage <= 3) {
        ctx.fillStyle = css3(hcol, 1, 0.96);
        ctx.beginPath(); ctx.ellipse(sx, hy + hr * 0.78, hr * 0.58, hr * 0.38, 0, 0, TAU); ctx.fill();
      }
    } else if (det >= 0) {
      ctx.fillStyle = '#2a2420';
      ctx.beginPath(); ctx.arc(sx - hr * 0.38, hy + hr * 0.05, Math.max(0.8, hr * 0.13), 0, TAU); ctx.fill();
      ctx.beginPath(); ctx.arc(sx + hr * 0.38, hy + hr * 0.05, Math.max(0.8, hr * 0.13), 0, TAU); ctx.fill();
    }
    // 모자·왕관·투구
    var cropY = hy + hr * 0.5;
    if (per.job === 'farmer' || stage === 0) {
      ctx.fillStyle = css3([214, 180, 106], 1, 1);
      ctx.beginPath(); ctx.ellipse(sx, hy - hr * 0.72, hr * 1.55, hr * 0.34, 0, 0, TAU); ctx.fill();
      ctx.beginPath(); ctx.moveTo(sx - hr * 0.72, hy - hr * 0.78); ctx.quadraticCurveTo(sx, hy - hr * 1.75, sx + hr * 0.72, hy - hr * 0.78); ctx.closePath(); ctx.fill();
      ctx.strokeStyle = css3([150, 114, 58], 0.9, 0.9); ctx.lineWidth = Math.max(1, hr * 0.08);
      ctx.beginPath(); ctx.ellipse(sx, hy - hr * 0.82, hr * 0.68, hr * 0.16, 0, 0, TAU); ctx.stroke();
    } else if (pal.armor && !per.isLeader) {
      var mg = ctx.createLinearGradient(sx - hr, hy - hr, sx + hr, hy + hr * 0.5);
      mg.addColorStop(0, '#cfd8e6'); mg.addColorStop(0.5, '#8c98aa'); mg.addColorStop(1, '#566172');
      ctx.fillStyle = mg;
      ctx.beginPath(); ctx.arc(sx, hy - hr * 0.14, hr * 1.09, Math.PI * 1.02, Math.PI * 1.98); ctx.lineTo(sx + hr * 0.98, hy + hr * 0.05); ctx.lineTo(sx - hr * 0.98, hy + hr * 0.05); ctx.closePath(); ctx.fill();
      ctx.fillStyle = '#8c98aa'; ctx.fillRect(sx - hr * 0.12, hy - hr * 0.9, hr * 0.24, hr * 0.72);
      ctx.fillStyle = css3(pal.trim, 1.05, 1); ctx.fillRect(sx - hr * 1.05, hy - hr * 0.14, hr * 2.1, hr * 0.13);
    } else if (stage === 3) {
      ctx.fillStyle = '#3a3434'; ctx.beginPath(); ctx.ellipse(sx, hy - hr * 0.62, hr * 1.20, hr * 0.46, 0, 0, TAU); ctx.fill();
      ctx.fillRect(sx - hr * 1.18, hy - hr * 0.64, hr * 2.36, hr * 0.14);
    } else if (stage === 5) {
      ctx.save();
      var vg = ctx.createRadialGradient(sx - hr * 0.35, hy - hr * 0.3, hr * 0.1, sx, hy, hr * 1.45);
      vg.addColorStop(0, 'rgba(220,246,255,0.30)'); vg.addColorStop(0.7, 'rgba(110,200,255,0.18)'); vg.addColorStop(1, 'rgba(120,220,255,0.42)');
      ctx.fillStyle = vg; ctx.beginPath(); ctx.arc(sx, hy - hr * 0.02, hr * 1.36, 0, TAU); ctx.fill();
      ctx.strokeStyle = 'rgba(225,248,255,0.88)'; ctx.lineWidth = Math.max(1.2, hr * 0.12);
      ctx.beginPath(); ctx.arc(sx, hy - hr * 0.02, hr * 1.34, 0, TAU); ctx.stroke();
      ctx.strokeStyle = 'rgba(110,235,255,0.9)'; ctx.lineWidth = Math.max(1, hr * 0.1);
      ctx.beginPath(); ctx.arc(sx, hy - hr * 0.02, hr * 1.12, Math.PI * 1.15, Math.PI * 1.45); ctx.stroke();
      ctx.restore();
    }
    if (per.isLeader) {
      var cg2 = ctx.createLinearGradient(sx - hr, 0, sx + hr, 0);
      cg2.addColorStop(0, '#b8862e'); cg2.addColorStop(0.45, '#fff0b0'); cg2.addColorStop(1, '#b8862e');
      ctx.fillStyle = cg2;
      ctx.beginPath();
      ctx.moveTo(sx - hr * 0.78, hy - hr * 0.68); ctx.lineTo(sx - hr * 0.82, hy - hr * 1.26); ctx.lineTo(sx - hr * 0.43, hy - hr * 0.94);
      ctx.lineTo(sx, hy - hr * 1.42); ctx.lineTo(sx + hr * 0.43, hy - hr * 0.94); ctx.lineTo(sx + hr * 0.82, hy - hr * 1.26); ctx.lineTo(sx + hr * 0.78, hy - hr * 0.68);
      ctx.closePath(); ctx.fill();
      ctx.fillStyle = '#ff5a4c'; ctx.beginPath(); ctx.arc(sx, hy - hr * 0.86, hr * 0.12, 0, TAU); ctx.fill();
      ctx.fillStyle = '#4bc8ff'; ctx.beginPath(); ctx.arc(sx - hr * 0.47, hy - hr * 0.78, hr * 0.085, 0, TAU); ctx.fill();
      ctx.fillStyle = '#4bc8ff'; ctx.beginPath(); ctx.arc(sx + hr * 0.47, hy - hr * 0.78, hr * 0.085, 0, TAU); ctx.fill();
    }
    // 빙의 금빛 오라 (실루엣)
    if (isPoss) {
      ctx.save(); ctx.globalCompositeOperation = 'lighter';
      var og = ctx.createRadialGradient(sx, fy - H * 0.5, H * 0.1, sx, fy - H * 0.5, H * 0.75);
      og.addColorStop(0, 'rgba(255,224,150,0.16)'); og.addColorStop(1, 'rgba(255,210,110,0)');
      ctx.fillStyle = og; ctx.beginPath(); ctx.ellipse(sx, fy - H * 0.45, H * 0.45, H * 0.62, 0, 0, TAU); ctx.fill();
      ctx.restore();
    }
  }

  function drawGod2D3(ctx, sx, sy, H, t, av, o) {
    if (H < 6) return;
    var det = H >= 38 ? 2 : 1;
    var flying = !!(av && av.flying);
    var bob = Math.sin(t * 1.8) * H * 0.028 + (flying ? H * 0.07 : 0);
    var fy = sy - bob;
    var sway = Math.sin(t * 2.0) * H * 0.03;
    ctx.save();
    // 발밑 그림자
    ctx.fillStyle = 'rgba(4,6,14,' + (0.30 * (flying ? 0.55 : 1)).toFixed(3) + ')';
    ctx.beginPath(); ctx.ellipse(sx, sy + H * 0.012, H * 0.34, H * 0.12, 0, 0, TAU); ctx.fill();
    // 신성 광휘
    ctx.globalCompositeOperation = 'lighter';
    var og = ctx.createRadialGradient(sx, fy - H * 0.55, H * 0.05, sx, fy - H * 0.55, H * 0.95);
    og.addColorStop(0, 'rgba(255,238,180,' + (0.30 + 0.06 * Math.sin(t * 3)).toFixed(3) + ')');
    og.addColorStop(0.45, 'rgba(255,210,120,0.12)'); og.addColorStop(1, 'rgba(255,190,90,0)');
    ctx.fillStyle = og; ctx.beginPath(); ctx.ellipse(sx, fy - H * 0.55, H * 0.85, H * 0.95, 0, 0, TAU); ctx.fill();
    ctx.globalCompositeOperation = 'source-over';
    // 발밑 이중 링
    ctx.save(); ctx.globalCompositeOperation = 'lighter';
    ctx.strokeStyle = 'rgba(255,236,170,' + (0.85 + 0.12 * Math.sin(t * 4)).toFixed(3) + ')'; ctx.lineWidth = Math.max(2, H * 0.025);
    var rr = H * (0.34 + 0.02 * Math.sin(t * 3.4));
    ctx.beginPath(); ctx.ellipse(sx, sy, rr, rr * 0.38, 0, 0, TAU); ctx.stroke();
    ctx.globalAlpha = 0.5; ctx.beginPath(); ctx.ellipse(sx, sy, rr * 1.5, rr * 0.58, 0, 0, TAU); ctx.stroke();
    ctx.restore();
    // 후광 (머리 뒤, 회전하는 빛살)
    var hy = fy - H * 0.80, hr = H * 0.105;
    ctx.save(); ctx.translate(sx, hy); ctx.rotate(t * 0.22);
    ctx.globalCompositeOperation = 'lighter';
    var hg = ctx.createRadialGradient(0, 0, hr * 0.4, 0, 0, hr * 2.6);
    hg.addColorStop(0, 'rgba(255,244,190,0.55)'); hg.addColorStop(0.5, 'rgba(255,214,120,0.20)'); hg.addColorStop(1, 'rgba(255,196,80,0)');
    ctx.fillStyle = hg; ctx.beginPath(); ctx.arc(0, 0, hr * 2.6, 0, TAU); ctx.fill();
    ctx.strokeStyle = 'rgba(255,238,170,0.95)'; ctx.lineWidth = Math.max(1.5, H * 0.019);
    ctx.beginPath(); ctx.arc(0, 0, hr * 1.66, 0, TAU); ctx.stroke();
    ctx.strokeStyle = 'rgba(255,224,130,0.6)'; ctx.lineWidth = Math.max(1, H * 0.011);
    ctx.beginPath(); ctx.arc(0, 0, hr * 1.38, 0, TAU); ctx.stroke();
    ctx.strokeStyle = 'rgba(255,244,190,0.75)'; ctx.lineWidth = Math.max(1, H * 0.014); ctx.lineCap = 'round';
    for (var ri = 0; ri < 16; ri++) {
      var ra = ri / 16 * TAU, rl = hr * (ri % 2 ? 1.88 : 2.20);
      ctx.beginPath(); ctx.moveTo(Math.cos(ra) * hr * 1.66, Math.sin(ra) * hr * 1.66); ctx.lineTo(Math.cos(ra) * rl, Math.sin(ra) * rl); ctx.stroke();
    }
    ctx.restore();
    // 망토 (양쪽 펄럭임)
    var cg = ctx.createLinearGradient(sx - H * 0.42, 0, sx + H * 0.42, 0);
    cg.addColorStop(0, 'rgba(150,104,32,0.95)'); cg.addColorStop(0.32, 'rgba(255,220,130,0.98)'); cg.addColorStop(0.68, 'rgba(255,236,170,0.98)'); cg.addColorStop(1, 'rgba(150,104,32,0.95)');
    ctx.fillStyle = cg;
    ctx.beginPath();
    ctx.moveTo(sx - H * 0.16, fy - H * 0.72);
    ctx.quadraticCurveTo(sx - H * 0.31 - sway, fy - H * 0.42, sx - H * 0.33 - sway * 1.4, fy - H * 0.03);
    ctx.quadraticCurveTo(sx - H * 0.30, fy - H * 0.06, sx - H * 0.20, fy - H * 0.02);
    ctx.lineTo(sx + H * 0.20, fy - H * 0.02);
    ctx.quadraticCurveTo(sx + H * 0.34, fy - H * 0.06, sx + H * 0.46 + sway * 1.5, fy - H * 0.02);
    ctx.quadraticCurveTo(sx + H * 0.31 + sway, fy - H * 0.42, sx + H * 0.16, fy - H * 0.72);
    ctx.closePath(); ctx.fill();
    ctx.strokeStyle = 'rgba(255,246,210,0.55)'; ctx.lineWidth = Math.max(1, H * 0.012);
    ctx.beginPath(); ctx.moveTo(sx - H * 0.50 - sway, fy - H * 0.16); ctx.lineTo(sx + H * 0.50 + sway, fy - H * 0.16); ctx.stroke();
    // 로브
    var rg = ctx.createLinearGradient(sx - H * 0.30, 0, sx + H * 0.30, 0);
    rg.addColorStop(0, 'rgba(186,158,96,0.96)'); rg.addColorStop(0.28, 'rgba(255,252,240,1)'); rg.addColorStop(0.62, 'rgba(255,244,214,1)'); rg.addColorStop(1, 'rgba(196,164,98,0.96)');
    ctx.fillStyle = rg;
    ctx.beginPath(); ctx.moveTo(sx - H * 0.115, fy - H * 0.72); ctx.lineTo(sx + H * 0.115, fy - H * 0.72);
    ctx.quadraticCurveTo(sx + H * 0.21, fy - H * 0.38, sx + H * 0.27 + sway * 0.4, fy - H * 0.045);
    ctx.quadraticCurveTo(sx, fy - H * 0.015, sx - H * 0.27 + sway * 0.4, fy - H * 0.045);
    ctx.quadraticCurveTo(sx - H * 0.21, fy - H * 0.38, sx - H * 0.115, fy - H * 0.72); ctx.closePath(); ctx.fill();
    // 로브 세로 주름과 금빛 단
    for (var rfi = -2; rfi <= 2; rfi++) {
      ctx.strokeStyle = 'rgba(150,104,36,' + (rfi === 0 ? 0.28 : 0.17) + ')'; ctx.lineWidth = Math.max(1, H * 0.009);
      ctx.beginPath(); ctx.moveTo(sx + rfi * H * 0.042, fy - H * 0.64); ctx.quadraticCurveTo(sx + rfi * H * 0.060, fy - H * 0.32, sx + rfi * H * 0.076 + sway * 0.3, fy - H * 0.055); ctx.stroke();
    }
    ctx.strokeStyle = 'rgba(255,250,224,0.9)'; ctx.lineWidth = Math.max(1.2, H * 0.015);
    ctx.beginPath(); ctx.moveTo(sx - H * 0.255 + sway * 0.4, fy - H * 0.065); ctx.quadraticCurveTo(sx, fy - H * 0.034, sx + H * 0.255 + sway * 0.4, fy - H * 0.065); ctx.stroke();
    // 발밑 구름
    for (var cfi = -1; cfi <= 1; cfi++) {
      ctx.fillStyle = cfi === 0 ? 'rgba(255,250,228,0.92)' : 'rgba(255,238,190,0.8)';
      ctx.beginPath(); ctx.ellipse(sx + cfi * H * 0.10 + sway * 0.3, fy - H * 0.02 + (cfi === 0 ? -H * 0.012 : 0), H * 0.095, H * 0.035, 0, 0, TAU); ctx.fill();
    }
    // 옷자락 문양
    ctx.strokeStyle = 'rgba(255,250,220,0.78)'; ctx.lineWidth = Math.max(1, H * 0.013);
    ctx.beginPath(); ctx.moveTo(sx - H * 0.07, fy - H * 0.68); ctx.lineTo(sx, fy - H * 0.42); ctx.lineTo(sx + H * 0.07, fy - H * 0.68); ctx.stroke();
    ctx.beginPath(); ctx.moveTo(sx - H * 0.30, fy - H * 0.16); ctx.quadraticCurveTo(sx, fy - H * 0.10, sx + H * 0.30, fy - H * 0.16); ctx.stroke();
    ctx.beginPath(); ctx.moveTo(sx - H * 0.19, fy - H * 0.36); ctx.quadraticCurveTo(sx, fy - H * 0.30, sx + H * 0.19, fy - H * 0.36); ctx.stroke();
    // 허리띠·가슴 문양
    ctx.strokeStyle = '#ffe08a'; ctx.lineWidth = Math.max(1.5, H * 0.022); ctx.beginPath(); ctx.moveTo(sx - H * 0.17, fy - H * 0.47); ctx.quadraticCurveTo(sx, fy - H * 0.44, sx + H * 0.17, fy - H * 0.47); ctx.stroke();
    ctx.save(); ctx.globalCompositeOperation = 'lighter';
    ctx.fillStyle = 'rgba(255,244,190,0.95)'; ctx.beginPath(); ctx.arc(sx, fy - H * 0.58, H * 0.035, 0, TAU); ctx.fill();
    ctx.strokeStyle = 'rgba(255,224,130,0.85)'; ctx.lineWidth = Math.max(1, H * 0.012); ctx.beginPath(); ctx.arc(sx, fy - H * 0.58, H * 0.06, 0, TAU); ctx.stroke();
    ctx.restore();
    // 팔 (양쪽으로 펼침)
    var shY = fy - H * 0.70, armSwing = Math.sin(t * 1.5) * H * 0.025 + (flying ? -H * 0.06 : 0);
    var laX = sx - H * 0.275 - sway * 0.35, laY = shY + H * 0.12 + armSwing;
    var raX = sx + H * 0.275 + sway * 0.35, raY = shY + H * 0.12 + armSwing;
    drawLimb2(ctx, sx - H * 0.125, shY, laX, laY, Math.max(2, H * 0.072), [248, 232, 184], true);
    drawLimb2(ctx, sx + H * 0.125, shY, raX, raY, Math.max(2, H * 0.072), [248, 232, 184], true);
    ctx.save(); ctx.globalCompositeOperation = 'lighter';
    for (var hd = 0; hd < 2; hd++) {
      var px = hd ? raX : laX, py = hd ? raY + H * 0.03 : laY + H * 0.03;
      var pg = ctx.createRadialGradient(px, py, 0, px, py, H * 0.11);
      pg.addColorStop(0, 'rgba(255,248,206,0.95)'); pg.addColorStop(0.45, 'rgba(255,214,120,0.45)'); pg.addColorStop(1, 'rgba(255,190,80,0)');
      ctx.fillStyle = pg; ctx.beginPath(); ctx.arc(px, py, H * 0.11, 0, TAU); ctx.fill();
      ctx.fillStyle = 'rgba(255,246,204,0.95)'; ctx.beginPath(); ctx.arc(px, py, H * 0.036, 0, TAU); ctx.fill();
    }
    ctx.restore();
    // 목·머리
    ctx.fillStyle = 'rgba(255,240,204,1)'; ctx.fillRect(sx - H * 0.045, fy - H * 0.77, H * 0.09, H * 0.07);
    var headG = ctx.createRadialGradient(sx - hr * 0.3, hy - hr * 0.32, hr * 0.1, sx, hy, hr * 1.15);
    headG.addColorStop(0, '#fffdf2'); headG.addColorStop(0.55, '#ffedbe'); headG.addColorStop(1, '#d8b468');
    ctx.fillStyle = headG; ctx.beginPath(); ctx.arc(sx, hy, hr, 0, TAU); ctx.fill();
    // 백발
    ctx.fillStyle = '#fff7e2';
    ctx.beginPath(); ctx.arc(sx, hy - hr * 0.10, hr * 1.07, Math.PI * 1.02, Math.PI * 1.98);
    ctx.quadraticCurveTo(sx + hr * 0.7, hy - hr * 0.35, sx + hr * 0.15, hy - hr * 0.4);
    ctx.quadraticCurveTo(sx - hr * 0.35, hy - hr * 0.75, sx - hr * 0.95, hy - hr * 0.26); ctx.closePath(); ctx.fill();
    ctx.beginPath(); ctx.ellipse(sx, hy + hr * 0.9, hr * 0.85, hr * 0.95, 0, 0, TAU); ctx.fill();
    // 빛나는 눈·미소
    if (det >= 1) {
      [-1, 1].forEach(function (sd) {
        ctx.save(); ctx.globalCompositeOperation = 'lighter';
        var eg = ctx.createRadialGradient(sx + sd * hr * 0.42, hy + hr * 0.04, 0, sx + sd * hr * 0.42, hy + hr * 0.04, hr * 0.34);
        eg.addColorStop(0, 'rgba(255,252,220,1)'); eg.addColorStop(0.5, 'rgba(255,224,120,0.55)'); eg.addColorStop(1, 'rgba(255,200,80,0)');
        ctx.fillStyle = eg; ctx.beginPath(); ctx.arc(sx + sd * hr * 0.42, hy + hr * 0.04, hr * 0.34, 0, TAU); ctx.fill();
        ctx.restore();
        ctx.fillStyle = '#fffbe8'; ctx.beginPath(); ctx.ellipse(sx + sd * hr * 0.42, hy + hr * 0.04, hr * 0.24, hr * 0.14, sd * 0.12, 0, TAU); ctx.fill();
      });
      // 눈썹·콧날·볼 훈기·미소
      ctx.strokeStyle = 'rgba(214,194,150,0.9)'; ctx.lineWidth = Math.max(1, hr * 0.07); ctx.lineCap = 'round';
      [-1, 1].forEach(function (sd) { ctx.beginPath(); ctx.moveTo(sx + sd * hr * 0.24, hy - hr * 0.10); ctx.lineTo(sx + sd * hr * 0.60, hy - hr * 0.16); ctx.stroke(); });
      ctx.strokeStyle = 'rgba(190,156,96,0.65)'; ctx.lineWidth = Math.max(1, hr * 0.06);
      ctx.beginPath(); ctx.moveTo(sx - hr * 0.04, hy + hr * 0.10); ctx.lineTo(sx - hr * 0.07, hy + hr * 0.28); ctx.lineTo(sx + hr * 0.05, hy + hr * 0.30); ctx.stroke();
      ctx.fillStyle = 'rgba(255,190,150,0.28)';
      ctx.beginPath(); ctx.arc(sx - hr * 0.56, hy + hr * 0.32, hr * 0.15, 0, TAU); ctx.fill();
      ctx.beginPath(); ctx.arc(sx + hr * 0.56, hy + hr * 0.32, hr * 0.15, 0, TAU); ctx.fill();
      ctx.strokeStyle = 'rgba(150,104,40,0.85)'; ctx.lineWidth = Math.max(1, hr * 0.08); ctx.lineCap = 'round';
      ctx.beginPath(); ctx.arc(sx, hy + hr * 0.38, hr * 0.2, 0.12 * Math.PI, 0.88 * Math.PI); ctx.stroke();
    }
    // 왕관
    var cg3 = ctx.createLinearGradient(sx - hr, 0, sx + hr, 0);
    cg3.addColorStop(0, '#c38a2c'); cg3.addColorStop(0.45, '#fff4bc'); cg3.addColorStop(1, '#c38a2c');
    ctx.fillStyle = cg3;
    ctx.beginPath();
    ctx.moveTo(sx - hr * 0.78, hy - hr * 0.66); ctx.lineTo(sx - hr * 0.86, hy - hr * 1.32); ctx.lineTo(sx - hr * 0.44, hy - hr * 0.95);
    ctx.lineTo(sx, hy - hr * 1.50); ctx.lineTo(sx + hr * 0.44, hy - hr * 0.95); ctx.lineTo(sx + hr * 0.86, hy - hr * 1.32); ctx.lineTo(sx + hr * 0.78, hy - hr * 0.66);
    ctx.closePath(); ctx.fill();
    ctx.save(); ctx.globalCompositeOperation = 'lighter';
    ctx.fillStyle = 'rgba(255,250,220,0.95)'; ctx.beginPath(); ctx.arc(sx, hy - hr * 1.05, hr * 0.14, 0, TAU); ctx.fill();
    ctx.restore();
    ctx.restore();
  }

  function localPersonScreen(cam, fr, lat, lon, extraH) {
    var ll = localOf(fr, lat, lon, 1);
    var curve = ll.y; // = cos(angle)-1 approx
    // 지형 높이 보정
    var sd = sampleSurf(R.surf, lat, lon);
    var sea = R.planet.sea;
    var gy = curve + Math.max(0, sd.h - sea) * 0.048;
    var pr = projL(cam, ll.x, gy, ll.z);
    return { pr: pr, lx: ll.x, ly: gy, lz: ll.z };
  }

  function drawPeopleLayerLocal(ctx, st, p, view, cam, fr, t, dt, animMap) {
    var people = p._people;
    if (!people || !people.length) return;
    var f = view.focus || {};
    var focusLat = f.lat, focusLon = f.lon;
    var ccy = R.h / 2 + (R.cyOff || 0);
    var ppl = [];
    for (var i = 0; i < people.length; i++) {
      var per = people[i];
      var ll = localOf(fr, per.lat, per.lon, 1);
      var curvy = ll.y;
      var sd = sampleSurf(R.surf, per.lat, per.lon);
      var gy = curvy + Math.max(0, sd.h - p.sea) * 0.048;
      var jumpH = (st.possess && st.possess.on && st.possess.personId === per.id) ? (per.jumpH || 0) : 0;
      var pr = projL(cam, ll.x, gy + jumpH, ll.z);
      if (!pr) continue;
      if (pr.x < -120 || pr.x > R.w + 120 || pr.y < -200 || pr.y > R.h + 180) continue;
      var rcP = per.rc || 0.045;
      var H = pr.s * (rcP * PERSON_H_RC * (per.isLeader ? 1.08 : 1) * (isPoss ? 1.04 : 1));
      if (H < 2.2) continue;
      var isPoss = !!(st.possess && st.possess.on && st.possess.personId === per.id);
      // 카메라 바로 앞을 가로막는 다른 주민은 건너뛰어 시야 확보
      var focalId = (st.possess && st.possess.on) ? st.possess.personId : 0;
      if (focalId && !isPoss && pr.z < cam.dist * 1.12) continue;
      if (pr.z < 0.012) continue;
      var rec = animMap[per.id];
      if (!rec) { rec = animMap[per.id] = { animT: Math.random() * 6, spd: 0, plat: per.lat, plon: per.lon }; }
      var dl = per.lat - rec.plat, dn = (per.lon - rec.plon) * Math.cos(per.lat);
      var md = Math.hypot(dl, dn);
      rec.plat = per.lat; rec.plon = per.lon;
      var spd = md / Math.max(0.001, dt);
      rec.spd += (spd - rec.spd) * 0.30;
      var moving = rec.spd > 0.003 && !(per.down || per.hp <= 0);
      var run = !!per._run || rec.spd > 0.085;
      rec.animT += dt * (moving ? (run ? 13 : 8.5) : 1.7);
      var swing = 0;
      if (per.swingUntil && per.swingUntil > t * 1000) swing = U.clamp(1 - (per.swingUntil - t * 1000) / 480, 0.01, 1);
      ppl.push({ per: per, pr: pr, H: H, isPoss: isPoss, moving: moving, run: run, animT: rec.animT, swing: swing, jump: jumpH / (rcP * PERSON_H_RC), depth: isPoss ? -1e9 : pr.z });
    }
    var DQ = R._dq || (R._dq = []);
    var anyPossL = !!(st.possess && st.possess.on);
    var bubCands = [];
    function drawOneP(d) {
      var per2 = d.per, pr2 = d.pr, H2 = d.H;
      var civ = SIM.civ(st, per2.civId);
      if (R.hudOff) {
        if (!(per2.down || per2.hp <= 0)) drawPerson2D3(ctx, per2, civ, pr2.x, pr2.y, H2, t, { moving: d.moving, run: d.run, animT: d.animT, swing: d.swing, jump: d.jump, possessed: d.isPoss });
        return;
      }
      var isSel = per2.id === view.selPerson || d.isPoss;
      var down = per2.down || per2.hp <= 0;
      if (down) {
        ctx.save(); ctx.globalAlpha = 0.55;
        ctx.fillStyle = css3(personPalette(per2, civ, civ ? civ.stage : 0).out, 0.8, 1);
        ctx.beginPath(); ctx.ellipse(pr2.x, pr2.y - H2 * 0.10, H2 * 0.34, H2 * 0.12, 0, 0, TAU); ctx.fill();
        ctx.restore();
        return;
      }
      // 선택/지도자 표식 (빙의 중에는 그리지 않는다 — 빙의 대상의 금빛 링 하나만)
      if (!anyPossL && (isSel || per2.isLeader)) {
        ctx.save(); ctx.globalCompositeOperation = 'lighter';
        ctx.strokeStyle = isSel ? 'rgba(255,230,160,0.95)' : 'rgba(255,215,106,0.7)';
        ctx.lineWidth = Math.max(1.4, H2 * 0.02);
        var rrg = Math.max(8, H2 * (isSel ? 0.34 : 0.27)) * (1 + 0.06 * Math.sin(t * 5));
        ctx.beginPath(); ctx.ellipse(pr2.x, pr2.y + H2 * 0.01, rrg, rrg * 0.36, 0, 0, TAU); ctx.stroke();
        ctx.restore();
      }
      drawPerson2D3(ctx, per2, civ, pr2.x, pr2.y, H2, t, { moving: d.moving, run: d.run, animT: d.animT, swing: d.swing, jump: d.jump, possessed: d.isPoss });
      // 이름표
      var showLab = d.isPoss || (!anyPossL && (isSel || per2.isLeader));
      if (showLab) {
        var ltxt = (per2.isLeader ? '👑 ' + per2.name + ' ' + per2.title : per2.name) + (d.isPoss ? ' · 빙의 중' : '');
        ctx.save();
        ctx.font = (isSel || per2.isLeader ? '700 ' : '600 ') + U.clamp(Math.round(H2 * 0.14 + 6), 9, 17) + 'px Pretendard, sans-serif';
        ctx.textAlign = 'center'; ctx.textBaseline = 'bottom';
        ctx.fillStyle = isSel ? '#ffe6a0' : (per2.isLeader ? '#ffd76a' : 'rgba(238,244,255,0.94)');
        ctx.shadowColor = 'rgba(0,0,0,0.95)'; ctx.shadowBlur = 6;
        var ly2 = pr2.y - H2 - 7;
        ctx.fillText(ltxt, pr2.x, ly2);
        ctx.restore();
      }
    }
    // v12: 인물을 건물·차량과 같은 단일 깊이 큐에 넣는다 (뒤에 있는 인물은 건물에 가려짐)
    for (var k = 0; k < ppl.length; k++) {
      var d0 = ppl[k], per0 = d0.per, pr0 = d0.pr, H0 = d0.H;
      DQ.push({ z: pr0.z, fn: (function (dd) { return function () { drawOneP(dd); }; })(d0) });
      if (per0.bubbleT > 0 && per0.bubble && H0 >= 5) {
        var fsB = U.clamp(Math.round(H0 * 0.12 + 7), 10, 15);
        var mb = measureBubble2D(ctx, per0.bubble, fsB);
        bubCands.push({ x: pr0.x, y: pr0.y - H0 - 24, text: mb.text, alpha: Math.min(1, per0.bubbleT * 3), fs: mb.fs, w: mb.w, h: mb.h, d: Math.hypot(pr0.x - R.w / 2, pr0.y - ccy) + (per0.isLeader ? -14 : 0) });
      }
      if (pr0.x > 2 && pr0.x < R.w - 2 && pr0.y > -40 && pr0.y < R.h + 40) {
        R.screenPicks.push({ kind: 'person', id: per0.id, x: pr0.x, y: pr0.y - H0 * 0.48, r: U.clamp(Math.max(38, H0 * 0.60), 38, 66) });
      }
    }
    R._dqBubbles = bubCands;
  }

  function drawDepthBubbles(ctx) {
    var bubCands = R._dqBubbles || []; R._dqBubbles = null;
    if (R.hudOff) { R._cityLabels = null; return; }
    // v12: 도시 이름 + 시대/카르다쉬프 배지 라벨 (HUD 숨김 모드에서는 숨김)
    if (!R.hudOff && R._cityLabels && R._cityLabels.length) {
      var cl = R._cityLabels.slice().sort(function (a, b) { return a.d - b.d; });
      var shown = 0;
      for (var cli = 0; cli < cl.length && shown < 5; cli++) {
        var cL = cl[cli];
        var txt1 = cL.name, txt2 = cL.era.icon + ' ' + cL.era.name + ' · ' + (cL.kd ? cL.kd.badge : '');
        ctx.save();
        ctx.textAlign = 'center'; ctx.textBaseline = 'bottom';
        ctx.font = '700 11px Pretendard, sans-serif';
        var w1 = ctx.measureText(txt1).width; ctx.font = '600 9px Pretendard, sans-serif';
        var w2 = ctx.measureText(txt2).width; var bw = Math.max(w1, w2) + 14;
        var bx = U.clamp(cL.x - bw / 2, 4, Math.max(4, R.w - bw - 4)), by = Math.max(R.w < 520 ? 92 : 44, cL.y - 32);
        var hit = false; if (bubCands.some(function (b) { return !(bx + bw + 2 < b.x - b.w / 2 || bx > b.x + b.w / 2 + 2 || by + 32 + 2 < b.y - b.h || by > b.y + 2); })) hit = true;
        if (hit) { ctx.restore(); continue; }
        shown++;
        labelRects.push({ x: bx, y: by, w: bw, h: 32 });
        ctx.fillStyle = 'rgba(8,12,26,0.72)'; ctx.strokeStyle = 'rgba(233,197,131,0.35)'; ctx.lineWidth = 1;
        ctx.beginPath(); ctx.roundRect ? ctx.roundRect(bx, by, bw, 32, 7) : ctx.rect(bx, by, bw, 32); ctx.fill(); ctx.stroke();
        ctx.fillStyle = cL.civColor; ctx.beginPath(); ctx.arc(bx + 7, by + 9, 2.6, 0, TAU); ctx.fill();
        ctx.fillStyle = '#f3f7ff'; ctx.font = '700 11px Pretendard, sans-serif'; ctx.fillText(txt1, bx + bw / 2 + 3, by + 13);
        ctx.fillStyle = 'rgba(255,226,170,0.95)'; ctx.font = '600 9px Pretendard, sans-serif'; ctx.fillText(txt2, bx + bw / 2, by + 28);
        ctx.restore();
      }
    }
    // 말풍선 겹침 회피 (최대 4개)
    bubCands.sort(function (a, b) { return a.d - b.d; });
    var maxB = R.w < 520 ? 3 : 4, placed = [], chosen = [];
    for (var bi = 0; bi < bubCands.length && chosen.length < maxB; bi++) {
      var bc = bubCands[bi];
      var bx = U.clamp(bc.x - bc.w / 2, 8, Math.max(8, R.w - bc.w - 8)), by = Math.max(8, bc.y - bc.h);
      var offs = [0, -(bc.h + 6), bc.h + 8, -(bc.h * 2 + 12)], picked = false;
      for (var oi = 0; oi < offs.length && !picked; oi++) {
        var yy = Math.max(8, by + offs[oi]), hit = false;
        for (var rj = 0; rj < placed.length; rj++) {
          var aR = placed[rj];
          if (!(bx + bc.w + 5 < aR.x || bx > aR.x + aR.w + 5 || yy + bc.h + 5 < aR.y || yy > aR.y + aR.h + 5)) { hit = true; break; }
        }
        if (!hit) { bc.bx = bx; bc.by = yy; placed.push({ x: bx, y: yy, w: bc.w, h: bc.h }); chosen.push(bc); picked = true; }
      }
    }
    for (var ci = 0; ci < chosen.length; ci++) {
      var b2 = chosen[ci];
      drawBubble2D(ctx, b2.x, b2.y, b2.text, b2.alpha, b2.fs, b2);
    }
  }

  function flushDepthQueue(ctx) {
    var dq = R._dq; if (!dq || !dq.length) return;
    dq.sort(function (a, b) { return b.z - a.z; }); // 먼 것부터(카메라 거리 기준)
    for (var i = 0; i < dq.length; i++) { try { dq[i].fn(ctx); } catch (e) { } }
    dq.length = 0;
  }

  function drawAvatarLocal(ctx, st, p, view, cam, fr, t, dt) {
    var av = (st.avatar && st.avatar.on && st.avatar.planetId === p.id) ? st.avatar : null;
    if (!av) return;
    var ll = localOf(fr, av.lat, av.lon, 1);
    var sd = sampleSurf(R.surf, av.lat, av.lon);
    var gy = ll.y + Math.max(0, sd.h - p.sea) * 0.048;
    var size = av.size || 1;
    var rcA = rcNearPoint(p, av.lat, av.lon);
    var H = rcA * 0.10 * size;
    var jumpH = av.flying ? rcA * 0.10 * Math.min(5, size) : 0;
    var pr = projL(cam, ll.x, gy + jumpH, ll.z);
    if (!pr) return;
    var DQ = R._dq || (R._dq = []);
    DQ.push({ z: pr.z, fn: function () {
    var Hpx = pr.s * H;
    // 빛기둥 (가깝고 클 때만)
    if (Hpx > 24) {
      var bh = Hpx * 2.2, bw = Math.max(8, Hpx * 0.26);
      var bg = ctx.createLinearGradient(0, pr.y - bh, 0, pr.y);
      bg.addColorStop(0, 'rgba(255,236,170,0)'); bg.addColorStop(0.62, 'rgba(255,236,170,' + (0.07 + 0.02 * Math.sin(t * 5)).toFixed(3) + ')'); bg.addColorStop(1, 'rgba(255,246,210,' + (0.16 + 0.03 * Math.sin(t * 4)).toFixed(3) + ')');
      ctx.save(); ctx.fillStyle = bg;
      ctx.beginPath(); ctx.moveTo(pr.x - bw * 0.22, pr.y - bh); ctx.lineTo(pr.x + bw * 0.22, pr.y - bh); ctx.lineTo(pr.x + bw * 0.5, pr.y); ctx.lineTo(pr.x - bw * 0.5, pr.y); ctx.closePath(); ctx.fill(); ctx.restore();
    }
    drawGod2D3(ctx, pr.x, pr.y, Hpx * 1.08, t, av, {});
    // 이름표
    if (!R.hudOff) {
      ctx.save();
      ctx.font = '700 ' + U.clamp(Math.round(Hpx * 0.10 + 9), 10, 19) + 'px Pretendard, sans-serif';
      ctx.textAlign = 'center'; ctx.textBaseline = 'bottom';
      ctx.fillStyle = '#ffe6a0'; ctx.shadowColor = 'rgba(0,0,0,0.95)'; ctx.shadowBlur = 7;
      ctx.fillText('✨ 신' + (av.flying ? ' · 비행' : '') + ' ×' + size, pr.x, pr.y - Hpx * 1.22 - 7);
      ctx.restore();
    }
    // 신도 선택 가능(신 강림 중 상호작용용) 픽은 생략
    } });
  }

  /* ---------- 소프트웨어 3D 표면 씬 진입점 ---------- */
  function drawLocalSky(ctx, p, tdef, t) {
    var w = R.w, h = R.h;
    var atmo = U.hexC(tdef.atmo || '#7fb4ff');
    var hasAir = !(tdef.id === 'barren' || tdef.id === 'lava' || p.typeId === 'barren');
    var top = hasAir ? [Math.max(6, atmo[0] * 0.13), Math.max(10, atmo[1] * 0.15), Math.max(24, atmo[2] * 0.28)] : [2, 3, 10];
    var hor = hasAir ? [Math.max(48, atmo[0] * 0.68), Math.max(72, atmo[1] * 0.76), Math.max(104, atmo[2] * 0.90)] : [8, 12, 30];
    var g = ctx.createLinearGradient(0, 0, 0, h);
    g.addColorStop(0, 'rgb(' + (top[0] | 0) + ',' + (top[1] | 0) + ',' + (top[2] | 0) + ')');
    g.addColorStop(0.58, 'rgb(' + (((top[0] + hor[0]) / 2) | 0) + ',' + (((top[1] + hor[1]) / 2) | 0) + ',' + (((top[2] + hor[2]) / 2) | 0) + ')');
    g.addColorStop(1, 'rgb(' + (hor[0] | 0) + ',' + (hor[1] | 0) + ',' + (hor[2] | 0) + ')');
    ctx.fillStyle = g; ctx.fillRect(0, 0, w, h);
    // 별 (희박한 대기에서도)
    if (!hasAir) {
      ctx.save(); ctx.globalCompositeOperation = 'lighter';
      for (var i = 0; i < 90; i++) {
        var sx = U.hash3(i, 3, 1) * w, sy = U.hash3(i, 5, 2) * h * 0.75;
        var tw = 0.45 + 0.55 * Math.abs(Math.sin(t * 1.1 + i));
        ctx.fillStyle = 'rgba(230,240,255,' + (0.35 + 0.5 * tw).toFixed(3) + ')';
        ctx.fillRect(sx, sy, i % 11 === 0 ? 2 : 1.2, i % 11 === 0 ? 2 : 1.2);
      }
      ctx.restore();
    }
    // 태양 광휘
    ctx.save(); ctx.globalCompositeOperation = 'lighter';
    var sunX = w * 0.17, sunY = h * 0.16;
    var sg = ctx.createRadialGradient(sunX, sunY, 0, sunX, sunY, Math.min(w, h) * 0.55);
    sg.addColorStop(0, 'rgba(255,246,214,0.55)'); sg.addColorStop(0.15, 'rgba(255,220,150,0.22)'); sg.addColorStop(1, 'rgba(255,200,120,0)');
    ctx.fillStyle = sg; ctx.fillRect(0, 0, w, h);
    ctx.restore();
  }

  /* v12: 2D 폴백 카메라가 건물 footprint 안에 들어가지 않도록 초점 주변 건물을 보고 카메라 거리를 줄인다 */
  function avoidCam2D(st, p, fr, f, camDist) {
    try {
      var yaw = f.yaw || 0, elev = U.clamp(f.pitch === undefined ? 0.18 : f.pitch, -0.55, 1.38);
      var ce = Math.cos(elev);
      var d = camDist;
      var list = [];
      for (var i = 0; i < p.civs.length; i++) {
        var cv = SIM.civ(st, p.civs[i]); if (!cv || !cv.alive) continue;
        for (var k = 0; k < cv.cities.length; k++) {
          var ct = cv.cities[k];
          var dd = angDistLL(f.lat, f.lon, ct.lat, ct.lon);
          var rc0 = cityRcOf(ct.size);
          if (dd < rc0 * 2.2) list.push({ ct: ct, cv: cv, rc: rc0 });
        }
      }
      if (!list.length) return d;
      var lays = list.slice(0, 2).map(function (c) {
        var loc = localOf(fr, c.ct.lat, c.ct.lon, 1);
        return { cx: loc.x, cz: loc.z, rc: c.rc, L: cityLayout(c.ct, c.cv, false, null) };
      });
      for (var tries = 0; tries < 9; tries++) {
        var px = Math.sin(yaw) * d * ce, pz = Math.cos(yaw) * d * ce;
        var hit = false;
        for (var li = 0; li < lays.length && !hit; li++) {
          var ly = lays[li];
          var u = (px - ly.cx) / ly.rc, v = (pz - ly.cz) / ly.rc;
          if (u * u + v * v > 1.9 * 1.9) continue;
          for (var pi = 0; pi < ly.L.placed.length; pi++) {
            var q = ly.L.placed[pi];
            if (Math.abs(u - q.u) < q.w * 0.5 + 0.045 && Math.abs(v - q.v) < q.d * 0.5 + 0.045) { hit = true; break; }
          }
        }
        if (!hit) break;
        d *= 0.80;
        if (d < 0.006) break;
      }
      return d;
    } catch (e) { return camDist; }
  }

  function drawSurfaceLocal(st, view, t, dt) {
    var p = R.planet;
    var f = view.focus || {};
    var tdef = DATA.TYPE_BY_ID[p.typeId] || DATA.PLANET_TYPES[0];
    var fr = surfFrame(U.clamp(f.lat, -1.45, 1.45), _wrapPi(f.lon));
    R._localFrame = fr;
    var camDist = Math.max(0.007, (f.dist - 1) * 1.25);
    if (f.lat !== undefined) camDist = Math.max(0.007, avoidCam2D(st, p, fr, f, camDist));
    var sea = p.sea || 0;
    var sd0 = sampleSurf(R.surf, f.lat, f.lon);
    var y0 = Math.max(0, sd0.h - sea) * 0.048;
    var rcF = rcNearPoint(p, f.lat, f.lon);
    var modelH = f.mode === 'god' ? rcF * 0.0606 * Math.max(1, f.size || 1) : (f.mode === 'orbit' ? rcF * 0.50 : rcF * 0.060);
    var cam = makeLocalCam(fr, f, camDist, y0, modelH);
    R._localCam = cam; R._localActive = true;
    ensureLocalCmap(st, p, R.surf);
    var _fl = function () { if (R._profFlush) { try { R.ctx.getImageData(0, 0, 1, 1); } catch (e) { } } };
    var _pt0 = performance.now();
    drawLocalSky(R.ctx, p, tdef, t); _fl();
    var half = U.clamp(camDist * 4.6, 0.085, f.mode === 'orbit' ? 0.42 : 1.15);
    var N = camDist < 0.12 ? 22 : 18;
    var _pt1 = performance.now();
    drawLocalTerrain(R.ctx, p, view, t, cam, fr, half, N); _fl();
    var _pt2 = performance.now();
    var animMap = R._patAnim || (R._patAnim = {});
    R._dq = []; R._dqBubbles = null; R._cityLabels = [];
    drawCitiesLocal3D(st, p, view, t, dt, cam, fr, half); _fl();
    var _pt3 = performance.now();
    drawEffectsLocal3D(st, p, view, t, cam, fr); _fl();
    var _pt4 = performance.now();
    drawPeopleLayerLocal(R.ctx, st, p, view, cam, fr, t, dt, animMap);
    drawAvatarLocal(R.ctx, st, p, view, cam, fr, t, dt);
    // v12: 건물·소품·차량·인물·신을 하나의 깊이 큐로 한 번에 정렬해 그린다
    flushDepthQueue(R.ctx);
    drawDepthBubbles(R.ctx); _fl();
    var _pt5 = performance.now();
    var _pt6 = _pt5;
    R._tp = { sky: Math.round(_pt1 - _pt0), terr: Math.round(_pt2 - _pt1), city: Math.round(_pt3 - _pt2), fx: Math.round(_pt4 - _pt3), ppl: Math.round(_pt5 - _pt4), av: Math.round(_pt6 - _pt5) };
  }

  /* ---------- 2D 폴백 도시: 실제 원근 3D 박스 건물·지붕·창문·그림자·차량 ---------- */
  function _projPolyOK(pts) { if (!pts || pts.length < 3) return false; for (var i = 0; i < pts.length; i++) if (!pts[i]) return false; return true; }
  function _fillProj(ctx, pts, fill, stroke, lw) {
    if (!_projPolyOK(pts)) return;
    ctx.beginPath(); ctx.moveTo(pts[0].x, pts[0].y);
    for (var i = 1; i < pts.length; i++) ctx.lineTo(pts[i].x, pts[i].y);
    ctx.closePath();
    if (fill) { ctx.fillStyle = fill; ctx.fill(); }
    if (stroke) { ctx.strokeStyle = stroke; ctx.lineWidth = lw || 1; ctx.stroke(); }
  }
  // 근평면(카메라 앞) 클리핑 후 투영 — 카메라에 바짝 다가가도 큰 지면·도로가 통째로 사라지지 않게
  function fillProjClip(ctx, cam, pts3, fill, stroke, lw) {
    var out = [], n = pts3.length, NEAR = 0.003;
    for (var i = 0; i < n; i++) {
      var a = pts3[i], b = pts3[(i + 1) % n];
      var az = (a[0] - cam.ex) * cam.fx + (a[1] - cam.ey) * cam.fy + (a[2] - cam.ez) * cam.fz;
      var bz = (b[0] - cam.ex) * cam.fx + (b[1] - cam.ey) * cam.fy + (b[2] - cam.ez) * cam.fz;
      if (az >= NEAR) out.push(a);
      if ((az >= NEAR) !== (bz >= NEAR)) {
        var tt = (NEAR - az) / (bz - az);
        out.push([a[0] + (b[0] - a[0]) * tt, a[1] + (b[1] - a[1]) * tt, a[2] + (b[2] - a[2]) * tt]);
      }
    }
    if (out.length < 3) return;
    var pts = [];
    for (var k = 0; k < out.length; k++) {
      var pr = projL(cam, out[k][0], out[k][1], out[k][2]);
      if (!pr) { pts = null; break; }
      pts.push(pr);
    }
    if (pts) _fillProj(ctx, pts, fill, stroke, lw);
  }
  function _drawCircleGround(ctx, cam, cx, cyy, cz, rx, rz, fill, stroke, lw, seg) {
    seg = seg || 16;
    var pts = [];
    for (var i = 0; i < seg; i++) {
      var a = i / seg * U.TAU;
      pts.push(projL(cam, cx + Math.cos(a) * rx, cyy, cz + Math.sin(a) * rz));
    }
    if (!_projPolyOK(pts)) return;
    var minx = 1e9, maxx = -1e9, miny = 1e9, maxy = -1e9;
    for (var k = 0; k < pts.length; k++) { minx = Math.min(minx, pts[k].x); maxx = Math.max(maxx, pts[k].x); miny = Math.min(miny, pts[k].y); maxy = Math.max(maxy, pts[k].y); }
    ctx.save();
    ctx.beginPath(); ctx.ellipse((minx + maxx) / 2, (miny + maxy) / 2, Math.max(0.5, (maxx - minx) / 2), Math.max(0.4, (maxy - miny) / 2), 0, 0, TAU);
    if (fill) { ctx.fillStyle = fill; ctx.fill(); }
    if (stroke) { ctx.strokeStyle = stroke; ctx.lineWidth = lw || 1; ctx.stroke(); }
    ctx.restore();
  }

  function _cityFxUpdate(st, p, ct, key, effects, t) {
    if (!R.cityFx) R.cityFx = {};
    var fx = R.cityFx[key];
    if (!fx) fx = R.cityFx[key] = { seen: {}, shakeUntil: 0, shakeAmp: 0, collapse: 0, debris: [], smokeUntil: 0, seed: (ct.lat * 7919) | 0 };
    for (var e = 0; e < effects.length; e++) {
      var ef = effects[e];
      var rr0 = CITY_EFF_R[ef.type]; if (!rr0) continue;
      if (fx.seen[ef.id]) continue;
      fx.seen[ef.id] = 1;
      var dd0 = angDistLL(ef.lat || 0, ef.lon || 0, ct.lat, ct.lon);
      var cr = 0.012 + (ct.size || 0.4) * 0.016;
      if (dd0 > rr0 + cr) continue;
      var ff = U.sat(1 - dd0 / (rr0 + cr));
      fx.shakeUntil = Math.max(fx.shakeUntil || 0, t + 0.9 + 0.9 * ff);
      fx.shakeAmp = Math.max(fx.shakeAmp || 0, 0.6 + ff);
      fx.collapse = Math.min(1, fx.collapse + 0.16 + 0.5 * ff);
      fx.smokeUntil = Math.max(fx.smokeUntil || 0, t + 4.0 + 2.2 * ff);
      var dn = Math.round(5 + 11 * ff);
      var rngD = U.mulberry32((((ef.id | 0) * 9973 + key.length * 37 + e) >>> 0));
      for (var dk = 0; dk < dn; dk++) {
        var an = rngD() * U.TAU, rad = rngD() * 0.5;
        fx.debris.push({ u: Math.cos(an) * rad, v: Math.sin(an) * rad, t0: t + dk * 0.015, vx: Math.cos(an) * (0.25 + rngD() * 0.75), vy: Math.sin(an) * (0.2 + rngD() * 0.6) - 0.25, vz: 0.35 + rngD() * 0.95, rot: rngD() * 6.28, vr: (rngD() - 0.5) * 9, sz: 0.028 + rngD() * 0.045, life: 0.85 + rngD() * 0.75, tone: rngD() });
      }
      if (fx.debris.length > 70) fx.debris.splice(0, fx.debris.length - 70);
      if (Object.keys(fx.seen).length > 48) fx.seen = {};
    }
    return fx;
  }

  function drawCity3DLocal(ctx, st, p, civ, ct, L, fx, cam, fr, ox, oy, oz, rc, rcPx, t, sunL, sea, surf) {
    var HK = 0.86;
    var stage = L.stage;
    var cdu = (cam.ex - ox) / rc, cdv = (cam.ez - oz) / rc;
    var detail = rcPx >= 34 ? 2 : (rcPx >= 14 ? 1 : 0);
    var winBudget = detail >= 2 ? 260 : 110;
    if (cam.dist > 0.085) { detail = Math.min(detail, 1); winBudget = Math.min(winBudget, 46); } // 궤도 근접(원거리 도시)에서는 가볍게
    var _curv0 = Math.sqrt(Math.max(0.03, 1 - ox * ox - oz * oz));
    function PW(u, v, h) {
      var px = ox + u * rc, pz = oz + v * rc;
      var curv = Math.sqrt(Math.max(0.03, 1 - px * px - pz * pz)) - _curv0; // 행성 곡률 보정(도시가 지형 곡면을 따라간다)
      return [px, oy + curv + (h || 0) * rc * HK, pz];
    }
    function PT(u, v, h) { var w = PW(u, v, h); return projL(cam, w[0], w[1], w[2]); }
    function PClip(list, fill, stroke, lw) { fillProjClip(ctx, cam, list, fill, stroke, lw); }
    function RP(cu, cv, du, dv, ang) { var cs = Math.cos(ang || 0), sn = Math.sin(ang || 0); return [cu + du * cs - dv * sn, cv + du * sn + dv * cs]; }
    function C(u, v, h) { var pr = PT(u, v, h); return pr ? { x: pr.x, y: pr.y, z: pr.z, s: pr.s } : null; }
    function cssC(c, f, a) { return 'rgba(' + Math.min(255, Math.max(0, c[0] * f) | 0) + ',' + Math.min(255, Math.max(0, c[1] * f) | 0) + ',' + Math.min(255, Math.max(0, c[2] * f) | 0) + ',' + (a === undefined ? 1 : a) + ')'; }

    // 지면(해안선에 맞춤) ------------------------------------------------
    var boundary = [], segN = 24;
    for (var bi = 0; bi < segN; bi++) {
      var ba = bi / segN * U.TAU, br = 1.30;
      if (sea > 0.008) {
        br = 0;
        for (var rr = 0.10; rr <= 1.30; rr += 0.07) {
          var lu = Math.cos(ba) * rr, lv = Math.sin(ba) * rr;
          var la = ct.lat - lv * rc, lo = ct.lon + lu * rc / Math.max(0.25, Math.cos(ct.lat));
          var sd = sampleSurf(surf, la, lo);
          if (sd.h > sea + 0.006) br = rr; else break;
        }
      }
      boundary.push(br);
    }
    function edgePt(u, v) {
      if (!(sea > 0.008)) return true;
      var rr = Math.hypot(u, v); if (rr < 0.06) return true;
      if (rr > 1.34) return false;
      var ang = Math.atan2(v, u); if (ang < 0) ang += U.TAU;
      var f = ang / U.TAU * segN, i0 = Math.floor(f) % segN, i1 = (i0 + 1) % segN, tt = f - Math.floor(f);
      var er = boundary[i0] * (1 - tt) + boundary[i1] * tt;
      return rr <= er * 0.93;
    }
    function edgeOKc(u, v, hw, hd) {
      if (!(sea > 0.008)) return true;
      if (!edgePt(u, v)) return false;
      if (hw || hd) {
        hw = hw || 0; hd = hd || 0;
        if (!edgePt(u - hw, v - hd) || !edgePt(u + hw, v - hd) || !edgePt(u - hw, v + hd) || !edgePt(u + hw, v + hd)) return false;
      }
      return true;
    }
    var gcol1, gcol2;
    if (stage <= 2) { gcol1 = [168, 148, 110]; gcol2 = [140, 124, 96]; }
    else if (stage === 3) { gcol1 = [116, 110, 104]; gcol2 = [90, 88, 86]; }
    else if (stage === 4) { gcol1 = [132, 136, 140]; gcol2 = [108, 113, 118]; }
    else { gcol1 = [32, 42, 78]; gcol2 = [18, 26, 54]; }
    var gpts3 = [PW(0, 0, 0.002)];
    for (var gi = 0; gi < segN; gi++) {
      var ga = gi / segN * U.TAU, gr = boundary[gi];
      gpts3.push(PW(Math.cos(ga) * gr, Math.sin(ga) * gr, 0.002));
    }
    PClip(gpts3, cssC(gcol2, 1, stage >= 5 ? 0.88 : 0.84));
    var inPts3 = [];
    for (var gi2 = 0; gi2 < segN; gi2++) {
      var ga2 = gi2 / segN * U.TAU, gr2 = boundary[gi2] * 0.72;
      inPts3.push(PW(Math.cos(ga2) * gr2, Math.sin(ga2) * gr2, 0.0025));
    }
    if (detail >= 1) PClip(inPts3, cssC(gcol1, 1, 0.55));
    if (stage >= 5) {
      var ringPts = [];
      for (var ri2 = 0; ri2 < 28; ri2++) { var ra = ri2 / 28 * U.TAU; ringPts.push(C(Math.cos(ra) * 0.90, Math.sin(ra) * 0.90, 0.003)); }
      if (_projPolyOK(ringPts)) { ctx.save(); ctx.globalCompositeOperation = 'lighter'; ctx.strokeStyle = 'rgba(110,235,255,0.65)'; ctx.lineWidth = Math.max(1.2, rcPx * 0.025); ctx.beginPath(); ctx.moveTo(ringPts[0].x, ringPts[0].y); for (var rj = 1; rj < ringPts.length; rj++) ctx.lineTo(ringPts[rj].x, ringPts[rj].y); ctx.closePath(); ctx.stroke(); ctx.restore(); }
    }

    // 도로·광장·공원·들판 ------------------------------------------------
    function groundCircle(u, v, r, fill, stroke, lw, sy) {
      var pts = [];
      for (var i = 0; i < 20; i++) { var a = i / 20 * U.TAU; pts.push(PT(u + Math.cos(a) * r, v + Math.sin(a) * r * (sy || 0.86), 0.003)); }
      if (_projPolyOK(pts)) {
        var minx = 1e9, maxx = -1e9, miny = 1e9, maxy = -1e9;
        for (var k = 0; k < pts.length; k++) { minx = Math.min(minx, pts[k].x); maxx = Math.max(maxx, pts[k].x); miny = Math.min(miny, pts[k].y); maxy = Math.max(maxy, pts[k].y); }
        ctx.beginPath(); ctx.ellipse((minx + maxx) / 2, (miny + maxy) / 2, Math.max(0.5, (maxx - minx) / 2), Math.max(0.4, (maxy - miny) / 2), 0, 0, TAU);
        ctx.fillStyle = fill; ctx.fill();
        if (stroke) { ctx.strokeStyle = stroke; ctx.lineWidth = lw || 1; ctx.stroke(); }
      } else {
        var p3 = [];
        for (var i2 = 0; i2 < 20; i2++) { var a2 = i2 / 20 * U.TAU; p3.push(PW(u + Math.cos(a2) * r, v + Math.sin(a2) * r * (sy || 0.86), 0.003)); }
        PClip(p3, fill, null);
      }
    }
    function groundQuad(cu, cv, w, d, ang, fill, stroke) {
      var a = RP(cu, cv, -w / 2, -d / 2, ang), b = RP(cu, cv, w / 2, -d / 2, ang), c = RP(cu, cv, w / 2, d / 2, ang), e = RP(cu, cv, -w / 2, d / 2, ang);
      PClip([PW(a[0], a[1], 0.003), PW(b[0], b[1], 0.003), PW(c[0], c[1], 0.003), PW(e[0], e[1], 0.003)], fill, stroke, 1);
      return [a, b, c, e];
    }
    for (var gci = 0; gci < L.grounds.length; gci++) {
      var g = L.grounds[gci];
      if (g.k === 'plaza') {
        groundCircle(g.u, g.v, g.r, cssC(g.col, 1, 1), cssC(g.col, 0.7, 0.9), Math.max(1, rcPx * 0.025), 0.88);
        if (detail >= 1) groundCircle(g.u, g.v, g.r * 0.62, null, cssC(g.col, 0.78, 0.7), Math.max(1, rcPx * 0.018), 0.88);
      } else if (g.k === 'park') {
        groundCircle(g.u, g.v, g.r, cssC([64, 136, 68], 1, 0.95), null, 1, 0.88);
        groundCircle(g.u + g.r * 0.15, g.v + g.r * 0.12, g.r * 0.34, 'rgba(88,172,212,0.92)', 'rgba(220,246,255,0.45)', 1, 0.88);
        groundCircle(g.u, g.v, g.r * 0.76, null, cssC([208, 194, 158], 1, 0.8), Math.max(1, rcPx * 0.02), 0.88);
        if (detail >= 1) {
          for (var pt = 0; pt < 5; pt++) {
            var pa = pt * 1.25 + 0.3, prr = g.r * (0.35 + (pt % 3) * 0.18);
            var tx = g.u + Math.cos(pa) * prr, tz = g.v + Math.sin(pa) * prr * 0.85;
            var pp = PT(tx, tz, 0.03); if (!pp) continue;
            var tr = Math.max(1.5, pp.s * rc * 0.045);
            ctx.fillStyle = cssC([32, 88, 46], 0.9, 1); ctx.beginPath(); ctx.arc(pp.x + tr * 0.25, pp.y + tr * 0.2, tr, 0, TAU); ctx.fill();
            ctx.fillStyle = cssC([68, 146, 72], 1, 1); ctx.beginPath(); ctx.arc(pp.x, pp.y, tr, 0, TAU); ctx.fill();
            ctx.fillStyle = cssC([126, 192, 108], 1.1, 0.72); ctx.beginPath(); ctx.arc(pp.x - tr * 0.3, pp.y - tr * 0.32, tr * 0.45, 0, TAU); ctx.fill();
          }
        }
      } else if (g.k === 'field') {
        groundQuad(g.u, g.v, g.w, g.d, g.ang || 0, cssC(g.c1, 1, 0.94), cssC([58, 46, 28], 1, 0.5));
        if (detail >= 1) {
          var nstripe = 6, aL = RP(g.u, g.v, -g.w / 2, -g.d / 2, g.ang || 0), bL = RP(g.u, g.v, g.w / 2, -g.d / 2, g.ang || 0);
          for (var si = 0; si < nstripe; si += 2) {
            var t0 = si / nstripe, t1 = (si + 0.45) / nstripe;
            var p0 = [aL[0] + (bL[0] - aL[0]) * t0, aL[1] + (bL[1] - aL[1]) * t0], p1 = [aL[0] + (bL[0] - aL[0]) * t1, aL[1] + (bL[1] - aL[1]) * t1];
            var p2 = RP(g.u, g.v, -g.w / 2 + g.w * t1, g.d / 2, g.ang || 0), p3 = RP(g.u, g.v, -g.w / 2 + g.w * t0, g.d / 2, g.ang || 0);
            _fillProj(ctx, [PT(p0[0], p0[1], 0.003), PT(p1[0], p1[1], 0.003), PT(p2[0], p2[1], 0.003), PT(p3[0], p3[1], 0.003)], cssC(g.c2, 1, 0.78));
          }
        }
      } else if (g.k === 'strip') {
        groundQuad(g.u, g.v, g.w, g.d, 0, cssC(g.col || [236, 240, 246], 1, 0.9), null);
      } else if (g.k === 'road') {
        var rw = g.w, kind = g.kind;
        var base = kind === 'dirt' ? [138, 106, 70] : (kind === 'stone' ? [200, 184, 146] : (kind === 'cobble' ? [144, 136, 124] : [58, 62, 72]));
        if (kind === 'plasma') base = [14, 20, 40];
        var NS = 6;
        for (var seg = 0; seg < g.pts.length - 1; seg++) {
          var a0 = g.pts[seg], a1 = g.pts[seg + 1];
          var du = a1[0] - a0[0], dv = a1[1] - a0[1], dl = Math.hypot(du, dv) || 1;
          var nu = -dv / dl * rw / 2, nv = du / dl * rw / 2;
          for (var qs = 0; qs < NS; qs++) {
            var tt0 = qs / NS, tt1 = (qs + 1) / NS;
            var b0 = [a0[0] + du * tt0, a0[1] + dv * tt0], b1 = [a0[0] + du * tt1, a0[1] + dv * tt1];
            var mx = (b0[0] + b1[0]) / 2, my = (b0[1] + b1[1]) / 2;
            if (!edgeOKc(mx, my)) continue;
            PClip([PW(b0[0] + nu, b0[1] + nv, 0.004), PW(b1[0] + nu, b1[1] + nv, 0.004), PW(b1[0] - nu, b1[1] - nv, 0.004), PW(b0[0] - nu, b0[1] - nv, 0.004)], cssC(base, 1, kind === 'plasma' ? 0.95 : 0.97), cssC(kind === 'plasma' ? g.glow : base, kind === 'plasma' ? 1 : 0.6, 0.55), Math.max(1, rcPx * 0.010));
            if (kind === 'asphalt') {
              var m0 = PT(b0[0], b0[1], 0.0045), m1 = PT(b1[0], b1[1], 0.0045);
              if (m0 && m1) {
                ctx.save(); ctx.setLineDash([Math.max(2, rcPx * 0.085), Math.max(2, rcPx * 0.075)]);
                ctx.strokeStyle = 'rgba(244,220,120,0.92)'; ctx.lineWidth = Math.max(1, rcPx * 0.016);
                ctx.beginPath(); ctx.moveTo(m0.x, m0.y); ctx.lineTo(m1.x, m1.y); ctx.stroke(); ctx.restore();
              }
            } else if (kind === 'plasma') {
              var pm0 = PT(b0[0], b0[1], 0.0045), pm1 = PT(b1[0], b1[1], 0.0045);
              if (pm0 && pm1) {
                ctx.save(); ctx.globalCompositeOperation = 'lighter'; ctx.setLineDash([Math.max(2, rcPx * 0.075), Math.max(2, rcPx * 0.060)]);
                ctx.lineDashOffset = -t * rcPx * 0.7;
                ctx.strokeStyle = 'rgba(' + g.glow[0] + ',' + g.glow[1] + ',' + g.glow[2] + ',0.95)'; ctx.lineWidth = Math.max(1, rcPx * 0.022);
                ctx.beginPath(); ctx.moveTo(pm0.x, pm0.y); ctx.lineTo(pm1.x, pm1.y); ctx.stroke(); ctx.restore();
              }
            }
          }
        }
      } else if (g.k === 'rail') {
        var rp0 = PT(g.u0, g.v, 0.004), rp1 = PT(g.u1, g.v, 0.004);
        if (rp0 && rp1) {
          ctx.strokeStyle = cssC([94, 86, 78], 1, 0.95); ctx.lineWidth = Math.max(2, rcPx * 0.055);
          ctx.beginPath(); ctx.moveTo(rp0.x, rp0.y); ctx.lineTo(rp1.x, rp1.y); ctx.stroke();
          if (detail >= 1) {
            ctx.strokeStyle = cssC([190, 194, 204], 1, 0.95); ctx.lineWidth = Math.max(1, rcPx * 0.015);
            ctx.beginPath(); ctx.moveTo(rp0.x, rp0.y - rcPx * 0.02); ctx.lineTo(rp1.x, rp1.y - rcPx * 0.02); ctx.stroke();
            ctx.beginPath(); ctx.moveTo(rp0.x, rp0.y + rcPx * 0.02); ctx.lineTo(rp1.x, rp1.y + rcPx * 0.02); ctx.stroke();
          }
        }
      } else if (g.k === 'ringroad') {
        var rpts = [];
        for (var ri3 = 0; ri3 < 30; ri3++) { var ra3 = ri3 / 30 * U.TAU; rpts.push(PT(Math.cos(ra3) * g.r, Math.sin(ra3) * g.r * 0.9, 0.004)); }
        if (_projPolyOK(rpts)) {
          ctx.save(); ctx.beginPath(); ctx.moveTo(rpts[0].x, rpts[0].y); for (var rj3 = 1; rj3 < rpts.length; rj3++) ctx.lineTo(rpts[rj3].x, rpts[rj3].y); ctx.closePath();
          ctx.strokeStyle = 'rgba(' + g.glow[0] + ',' + g.glow[1] + ',' + g.glow[2] + ',0.28)'; ctx.lineWidth = Math.max(3, rcPx * 0.26); ctx.stroke();
          ctx.strokeStyle = 'rgba(16,24,46,0.9)'; ctx.lineWidth = Math.max(2, rcPx * 0.10); ctx.stroke();
          ctx.setLineDash([Math.max(2, rcPx * 0.08), Math.max(2, rcPx * 0.07)]); ctx.lineDashOffset = -t * rcPx * 0.5;
          ctx.strokeStyle = 'rgba(' + g.glow[0] + ',' + g.glow[1] + ',' + g.glow[2] + ',0.95)'; ctx.lineWidth = Math.max(1, rcPx * 0.032); ctx.stroke(); ctx.restore();
        }
      }
    }

    // 그림자 콜렉터 -------------------------------------------------------
    var shadowPolys = [];
    function addShadow(cu, cv, w, d, h, ang) {
      var su = -sunL[0] * h * 0.42, sv = -sunL[2] * h * 0.42 + h * 0.08;
      var a = RP(cu + su, cv + sv, -w / 2, -d / 2, ang), b = RP(cu + su, cv + sv, w / 2, -d / 2, ang), c = RP(cu + su, cv + sv, w / 2, d / 2, ang), e = RP(cu + su, cv + sv, -w / 2, d / 2, ang);
      shadowPolys.push([PT(a[0], a[1], 0.0035), PT(b[0], b[1], 0.0035), PT(c[0], c[1], 0.0035), PT(e[0], e[1], 0.0035)]);
    }

    // 3D 상자 + 지붕 + 창문 ----------------------------------------------
    var winColModern = stage >= 5 ? null : [255, 222, 138];
    function drawWindows(cu, cv, w, d, h0, h, ang, face, sideDef, rn, pixelsH) {
      if (!face || winBudget <= 0 || pixelsH < 12) return;
      var rows = Math.max(2, Math.min(stage >= 5 ? 8 : 6, Math.round(h * (rcPx * HK) / Math.max(8, rcPx * 0.22))));
      var cols = Math.max(2, Math.min(4, Math.round(w * rcPx / Math.max(10, rcPx * 0.22))));
      var nA = sideDef.a, nB = sideDef.b;
      for (var r = 0; r < rows && winBudget > 0; r++) {
        for (var c = 0; c < cols && winBudget > 0; c++) {
          var hv = ((face.seed * 31 + r * 17 + c * 13 + 7) % 100) / 100;
          var lit = hv < (face.lit === undefined ? 0.5 : face.lit);
          if (!lit && detail < 2) continue;
          var t0 = (c + 0.24) / cols, t1 = (c + 0.76) / cols;
          var hf0 = 0.16 + 0.76 * (r / rows), hf1 = hf0 + (0.76 / rows) * 0.52;
          var off = 0.006;
          var p0 = [nA[0] + (nB[0] - nA[0]) * t0 + rn[0] * off, nA[1] + (nB[1] - nA[1]) * t0 + rn[1] * off];
          var p1 = [nA[0] + (nB[0] - nA[0]) * t1 + rn[0] * off, nA[1] + (nB[1] - nA[1]) * t1 + rn[1] * off];
          var q0 = RP(cu, cv, p0[0], p0[1], ang), q1 = RP(cu, cv, p1[0], p1[1], ang);
          var pts = [PT(q0[0], q0[1], h0 + h * hf0), PT(q1[0], q1[1], h0 + h * hf0), PT(q1[0], q1[1], h0 + h * hf1), PT(q0[0], q0[1], h0 + h * hf1)];
          if (!_projPolyOK(pts)) continue;
          var wc = face.winCol || (stage >= 5 ? [140, 235, 255] : winColModern);
          if (lit) {
            var fl = 0.84 + 0.16 * Math.sin(t * 2.2 + hv * 40 + face.seed);
            ctx.fillStyle = cssC(wc, 1, 0.92 * fl);
          } else ctx.fillStyle = stage >= 5 ? 'rgba(14,24,48,0.88)' : 'rgba(22,32,52,0.78)';
          ctx.beginPath(); ctx.moveTo(pts[0].x, pts[0].y); ctx.lineTo(pts[1].x, pts[1].y); ctx.lineTo(pts[2].x, pts[2].y); ctx.lineTo(pts[3].x, pts[3].y); ctx.closePath(); ctx.fill();
          winBudget--;
        }
      }
    }
    function drawBox(cu, cv, w, d, h0, h, col, opts) {
      opts = opts || {};
      var ang = opts.rot || 0, cs = Math.cos(ang), sn = Math.sin(ang);
      var sides = [
        { n: [0, 1], a: [-w / 2, d / 2], b: [w / 2, d / 2] },
        { n: [1, 0], a: [w / 2, d / 2], b: [w / 2, -d / 2] },
        { n: [0, -1], a: [w / 2, -d / 2], b: [-w / 2, -d / 2] },
        { n: [-1, 0], a: [-w / 2, -d / 2], b: [-w / 2, d / 2] }
      ];
      var faces = [];
      for (var s = 0; s < 4; s++) {
        var sd = sides[s];
        var rn = [sd.n[0] * cs - sd.n[1] * sn, sd.n[0] * sn + sd.n[1] * cs];
        if (rn[0] * (cdu - cu) + rn[1] * (cdv - cv) <= -0.10) continue;
        var ra = RP(cu, cv, sd.a[0], sd.a[1], ang), rb = RP(cu, cv, sd.b[0], sd.b[1], ang);
        var p0 = PT(ra[0], ra[1], h0), p1 = PT(rb[0], rb[1], h0), p2 = PT(rb[0], rb[1], h0 + h), p3 = PT(ra[0], ra[1], h0 + h);
        if (!p0 || !p1 || !p2 || !p3) continue;
        var lit = 0.58 + 0.44 * Math.max(0, rn[0] * sunL[0] + rn[1] * sunL[2]) + (rn[1] < 0 ? 0.07 : 0) + 0.10 * Math.max(0, sunL[1]);
        faces.push({ pts: [p0, p1, p2, p3], lit: lit, z: (p0.z + p1.z + p2.z + p3.z) / 4, ra: ra, rb: rb, rn: rn, pxH: Math.max(Math.abs(p0.y - p3.y), Math.abs(p1.y - p2.y)) });
      }
      faces.sort(function (a, b) { return b.z - a.z; });
      var winKind = opts.win || 0;
      for (var f = 0; f < faces.length; f++) {
        var fc = faces[f];
        _fillProj(ctx, fc.pts, cssC(col, fc.lit, 1));
        // v12: 유리 커튼월 반사 띠 (왼쪽 밝은 사각 반사 + 얇은 세로 매트릭스)
        if (opts.win === 2 && detail >= 1 && fc.pxH > 8) {
          var pa = fc.pts[0], pb = fc.pts[1], pc = fc.pts[2], pd = fc.pts[3];
          function lp3(t2, tt) { var bx = pa.x + (pb.x - pa.x) * t2, by = pa.y + (pb.y - pa.y) * t2, tx = pd.x + (pc.x - pd.x) * t2, ty = pd.y + (pc.y - pd.y) * t2; return { x: bx + (tx - bx) * tt, y: by + (ty - by) * tt }; }
          ctx.save(); ctx.globalCompositeOperation = 'lighter';
          var lk = 0.05 + 0.05 * Math.abs(Math.sin((opts.seed || 1) * 1.7));
          ctx.fillStyle = stage >= 5 ? 'rgba(140,235,255,' + lk.toFixed(3) + ')' : 'rgba(200,230,255,' + (lk * 0.9).toFixed(3) + ')';
          var q1 = lp3(0.16, 0.08), q2 = lp3(0.34, 0.08), q3 = lp3(0.34, 0.92), q4 = lp3(0.16, 0.92);
          ctx.beginPath(); ctx.moveTo(q1.x, q1.y); ctx.lineTo(q2.x, q2.y); ctx.lineTo(q3.x, q3.y); ctx.lineTo(q4.x, q4.y); ctx.closePath(); ctx.fill();
          var r1 = lp3(0.55, 0.08), r2 = lp3(0.61, 0.08), r3 = lp3(0.61, 0.92), r4 = lp3(0.55, 0.92);
          ctx.beginPath(); ctx.moveTo(r1.x, r1.y); ctx.lineTo(r2.x, r2.y); ctx.lineTo(r3.x, r3.y); ctx.lineTo(r4.x, r4.y); ctx.closePath(); ctx.fill();
          ctx.restore();
        }
        // 벽 모서리·층 구분선
        if (opts.armor || opts.beams) {
          ctx.strokeStyle = cssC(opts.beams ? [92, 66, 42] : [70, 74, 86], 1, 0.75); ctx.lineWidth = Math.max(1, rcPx * 0.012);
          ctx.beginPath(); ctx.moveTo(fc.pts[0].x, fc.pts[0].y); ctx.lineTo(fc.pts[3].x, fc.pts[3].y); ctx.moveTo(fc.pts[1].x, fc.pts[1].y); ctx.lineTo(fc.pts[2].x, fc.pts[2].y); ctx.stroke();
          if (opts.beams) { var mid = [(fc.pts[0].x + fc.pts[1].x) / 2, (fc.pts[0].y + fc.pts[1].y) / 2], midT = [(fc.pts[3].x + fc.pts[2].x) / 2, (fc.pts[3].y + fc.pts[2].y) / 2]; ctx.beginPath(); ctx.moveTo(mid[0], mid[1]); ctx.lineTo(midT[0], midT[1]); ctx.stroke(); }
        }
        if (winKind && detail >= 1) {
          var segDef = { a: [fc.ra[0] - cu, fc.ra[1] - cv], b: [fc.rb[0] - cu, fc.rb[1] - cv] };
          // 로컬 좌표로 되돌리기 위해 RP의 역변환 대신 원래 정의 사용
          var origSide = sides[f];
          // rn에 맞는 원래 side 찾기
          var nearest = sides[0], bestd = 9;
          for (var ss = 0; ss < 4; ss++) { var nn = sides[ss].n; var r2 = [nn[0] * cs - nn[1] * sn, nn[0] * sn + nn[1] * cs]; var dd = Math.abs(r2[0] - fc.rn[0]) + Math.abs(r2[1] - fc.rn[1]); if (dd < bestd) { bestd = dd; nearest = sides[ss]; } }
          drawWindows(cu, cv, w, d, h0, h, ang, { seed: opts.seed || 1, lit: opts.lit, winCol: opts.winCol }, nearest, fc.rn, fc.pxH);
        }
      }
      // 위쪽 면
      var t0 = RP(cu, cv, -w / 2, -d / 2, ang), t1 = RP(cu, cv, w / 2, -d / 2, ang), t2 = RP(cu, cv, w / 2, d / 2, ang), t3 = RP(cu, cv, -w / 2, d / 2, ang);
      var tp = [PT(t0[0], t0[1], h0 + h), PT(t1[0], t1[1], h0 + h), PT(t2[0], t2[1], h0 + h), PT(t3[0], t3[1], h0 + h)];
      var topCol = opts.rc || [col[0] * 0.9, col[1] * 0.9, col[2] * 0.95];
      _fillProj(ctx, tp, cssC(topCol, 1.02 + 0.1 * Math.max(0, sunL[1]), 1), cssC(col, 0.55, 0.85), Math.max(1, rcPx * 0.012));
      if (opts.neon && detail >= 1 && _projPolyOK(tp)) {
        ctx.save(); ctx.globalCompositeOperation = 'lighter';
        // 소프트웨어 캔버스에서 비싼 shadowBlur 대신 굵고 반투명한 외곽선 + 얇은 심선으로 네온 발광
        ctx.strokeStyle = cssC(opts.neon, 1, 0.30); ctx.lineWidth = Math.max(3, rcPx * 0.075);
        ctx.beginPath(); ctx.moveTo(tp[0].x, tp[0].y); ctx.lineTo(tp[1].x, tp[1].y); ctx.lineTo(tp[2].x, tp[2].y); ctx.lineTo(tp[3].x, tp[3].y); ctx.closePath(); ctx.stroke();
        ctx.strokeStyle = cssC(opts.neon, 1, 0.95); ctx.lineWidth = Math.max(1.3, rcPx * 0.022);
        ctx.stroke(); ctx.restore();
      }
      // 지붕 종류
      var rt = opts.rt || 0;
      if (rt === 1) {
        var rise = opts.rise || Math.min(w, d) * 0.42;
        var rA = RP(cu, cv, -w / 2, 0, ang), rB = RP(cu, cv, w / 2, 0, ang);
        var rpA = PT(rA[0], rA[1], h0 + h + rise), rpB = PT(rB[0], rB[1], h0 + h + rise);
        _fillProj(ctx, [tp[0], tp[1], rpB, rpA], cssC(opts.rc, 0.78, 1));
        _fillProj(ctx, [tp[3], tp[2], rpB, rpA], cssC(opts.rc, 1.08, 1));
        _fillProj(ctx, [tp[1], tp[0], rpA], cssC(opts.rc, 0.66, 1));
        _fillProj(ctx, [tp[2], tp[3], rpA], cssC(opts.rc, 0.86, 1));
        if (detail >= 1) {
          var ridge = [rpA, rpB]; if (ridge[0] && ridge[1]) { ctx.strokeStyle = cssC(opts.rc, 1.28, 0.9); ctx.lineWidth = Math.max(1, rcPx * 0.018); ctx.beginPath(); ctx.moveTo(ridge[0].x, ridge[0].y); ctx.lineTo(ridge[1].x, ridge[1].y); ctx.stroke(); }
        }
      } else if (rt === 2) {
        var rise2 = opts.rise || Math.min(w, d) * 0.66;
        var apexR = RP(cu, cv, 0, 0, ang); var ap = PT(apexR[0], apexR[1], h0 + h + rise2);
        if (ap) {
          var tris = [[tp[0], tp[1], cssC(opts.rc, 0.72, 1)], [tp[1], tp[2], cssC(opts.rc, 0.86, 1)], [tp[2], tp[3], cssC(opts.rc, 1.12, 1)], [tp[3], tp[0], cssC(opts.rc, 0.66, 1)]];
          for (var tr = 0; tr < tris.length; tr++) _fillProj(ctx, [tris[tr][0], tris[tr][1], ap], tris[tr][2]);
        }
      }
      if (opts.spire) {
        var spR = RP(cu, cv, 0, 0, ang), spB = PT(spR[0], spR[1], h0 + h + (rt === 2 ? (opts.rise || Math.min(w, d) * 0.66) : (rt === 1 ? (opts.rise || Math.min(w, d) * 0.42) : 0)));
        var spT = PT(spR[0], spR[1], h0 + h + (rt === 2 ? (opts.rise || Math.min(w, d) * 0.66) : 0) + opts.spire);
        if (spB && spT) {
          ctx.strokeStyle = cssC(col, 0.82, 0.95); ctx.lineWidth = Math.max(1, rcPx * 0.018);
          ctx.beginPath(); ctx.moveTo(spB.x, spB.y); ctx.lineTo(spT.x, spT.y); ctx.stroke();
          if (detail >= 1) { ctx.fillStyle = 'rgba(255,84,84,' + (0.55 + 0.45 * Math.sin(t * 3.2 + (opts.seed || 1))).toFixed(3) + ')'; ctx.beginPath(); ctx.arc(spT.x, spT.y, Math.max(1.2, rcPx * 0.018), 0, TAU); ctx.fill(); }
        }
      }
      return tp;
    }
    function drawCyl(cu, cv, r, rTop, h0, h, col, seg, lit) {
      seg = seg || 8;
      var minx = 1e9, maxx = -1e9, miny = 1e9, maxy = -1e9;
      var ptop = PT(cu, cv, h0 + h), pbot = PT(cu, cv, h0);
      if (!ptop || !pbot) return;
      // 원기둥 외곽 (화면 실루엣) + 명암
      var rpxB = pbot.s * r * rc, rpxT = ptop.s * rTop * rc;
      var g = ctx.createLinearGradient(pbot.x - rpxB, 0, pbot.x + rpxB, 0);
      g.addColorStop(0, cssC(col, 0.58 * (lit || 1), 1)); g.addColorStop(0.45, cssC(col, 1.02 * (lit || 1), 1)); g.addColorStop(1, cssC(col, 0.62 * (lit || 1), 1));
      ctx.fillStyle = g;
      ctx.beginPath();
      ctx.moveTo(pbot.x - rpxB, pbot.y); ctx.lineTo(pbot.x + rpxB, pbot.y);
      ctx.lineTo(ptop.x + rpxT, ptop.y); ctx.lineTo(ptop.x - rpxT, ptop.y); ctx.closePath(); ctx.fill();
      ctx.beginPath(); ctx.ellipse(pbot.x, pbot.y, rpxB, Math.max(0.5, rpxB * 0.32), 0, 0, TAU); ctx.fill();
      ctx.fillStyle = cssC(col, 1.12 * (lit || 1), 1);
      ctx.beginPath(); ctx.ellipse(ptop.x, ptop.y, rpxT, Math.max(0.5, rpxT * 0.32), 0, 0, TAU); ctx.fill();
      return { x: ptop.x, y: ptop.y, s: ptop.s };
    }

    // 소품 정렬 (카메라 먼 것부터) -----------------------------------------
    var props = [];
    for (var pi = 0; pi < L.props.length; pi++) {
      var pp = L.props[pi];
      var dxp = ox + pp.u * rc - cam.ex, dzp = oz + pp.v * rc - cam.ez;
      props.push({ p: pp, i: pi, d: dxp * dxp + dzp * dzp });
    }
    props.sort(function (a, b) { return b.d - a.d; });

    var collapse = U.clamp(fx.collapse, 0, 1);
    var shakeX = 0, shakeY = 0;
    if (t < (fx.shakeUntil || 0)) { var kk = U.sat((fx.shakeUntil - t) / 1.2); shakeX = Math.sin(t * 61 + fx.seed) * rcPx * 0.035 * kk; shakeY = Math.cos(t * 53 + fx.seed * 1.7) * rcPx * 0.02 * kk; }
    ctx.save(); ctx.translate(shakeX, shakeY);

    // 그림자 먼저 그리기
    for (var psi = 0; psi < props.length; psi++) {
      var qp = props[psi].p;
      var isBld = qp.k === 'bld' || qp.k === 'tower' || qp.k === 'castle' || qp.k === 'cathedral' || qp.k === 'factory' || qp.k === 'clocktower' || qp.k === 'landmark' || qp.k === 'ziggurat' || qp.k === 'gate' || qp.k === 'stall' || qp.k === 'windmill' || qp.k === 'dome' || qp.k === 'rocket' || qp.k === 'spire' || qp.k === 'hut' || qp.k === 'tent';
      if (!isBld) continue;
      if (qp.col !== undefined && qp.col < collapse) continue;
      var sw2 = qp.w || (qp.r ? qp.r * 1.3 : 0.14), sd2 = qp.d || (qp.r ? qp.r * 1.3 : 0.12), shh = qp.h || 0.12;
      addShadow(qp.u, qp.v, sw2, sd2, shh, qp.ang || 0);
    }
    for (var shI = 0; shI < shadowPolys.length; shI++) _fillProj(ctx, shadowPolys[shI], 'rgba(4,8,18,' + (0.28 * (0.6 + 0.4 * Math.max(0.2, sunL[1]))).toFixed(3) + ')');
    ctx.restore();
    // v12: 건물·소품·가로등·차량·파편을 단일 깊이 큐에 넣는다 → 인물·신과 함께 카메라 거리순으로 정렬
    var DQ = R._dq || (R._dq = []);
    function qwrap(fn) {
      if (!shakeX && !shakeY) return fn;
      return function (c2) { c2.save(); c2.translate(shakeX, shakeY); try { fn(c2); } finally { c2.restore(); } };
    }
    function qz(u, v, h) { var prq = PT(u, v, h || 0); return prq ? prq.z : 1e9; }
    void collapse;

    function drawProp(p) {
      var _hw = (p.w || (p.r ? p.r * 1.3 : (p.h_length || 0.14))) * 0.5, _hd = (p.d || (p.r ? p.r * 1.3 : 0.12)) * 0.5;
      if (p.k === 'tree' || p.k === 'lamp' || p.k === 'signal' || p.k === 'fountain') { _hw = 0; _hd = 0; }
      // v12 컷어웨이: 카메라가 들어간 건물은 그리지 않는다 (벽면 내부가 화면을 덮지 않게)
      if ((p.k === 'bld' || p.k === 'landmark' || p.k === 'tower' || p.k === 'factory' || p.k === 'clocktower' || p.k === 'spire' || p.k === 'cathedral' || p.k === 'castle') &&
        Math.abs(cdu - p.u) < (p.w || (p.r || 0.06) * 2) * 0.5 + 0.035 && Math.abs(cdv - p.v) < (p.d || (p.r || 0.06) * 2) * 0.5 + 0.035) return;
      if (!edgeOKc(p.u, p.v, _hw, _hd)) return;
      if (p.col !== undefined && p.col < collapse && p.k !== 'tree' && p.k !== 'lamp' && p.k !== 'signal' && p.k !== 'fire' && p.k !== 'fountain' && p.k !== 'rock' && p.k !== 'stone') {
        // 붕괴 잔해
        var prR = PT(p.u, p.v, 0);
        if (!prR) return;
        var rrpx = Math.max(1.5, prR.s * rc * 0.16);
        for (var i = 0; i < 4; i++) {
          var ang = i * 1.57 + (p.seed || 0);
          ctx.fillStyle = (i % 2) ? 'rgba(116,108,96,0.95)' : 'rgba(88,80,72,0.95)';
          ctx.beginPath(); ctx.ellipse(prR.x + Math.cos(ang) * rrpx * 0.5, prR.y - rrpx * 0.1 + Math.sin(ang) * rrpx * 0.2, rrpx * 0.55, rrpx * 0.34, ang * 0.3, 0, TAU); ctx.fill();
        }
        if (t < (fx.smokeUntil || 0)) {
          var gl = 0.5 + 0.5 * Math.sin(t * 9 + (p.seed || 1));
          var grd = ctx.createRadialGradient(prR.x, prR.y, 0, prR.x, prR.y, rrpx * 2.4);
          grd.addColorStop(0, 'rgba(255,150,60,' + (0.35 * gl).toFixed(3) + ')'); grd.addColorStop(1, 'rgba(255,90,30,0)');
          ctx.fillStyle = grd; ctx.beginPath(); ctx.arc(prR.x, prR.y, rrpx * 2.4, 0, TAU); ctx.fill();
        }
        return;
      }
      switch (p.k) {
        case 'bld': {
          var w = p.w, d = p.d, h = p.h;
          // v12 접지 기단(plinth): 본체보다 살짝 넓고 어두운 바닥 띠
          drawBox(p.u, p.v, w * 1.06, d * 1.06, 0, Math.min(0.036, Math.max(0.012, h * 0.05)), [p.wc[0] * 0.62, p.wc[1] * 0.62, p.wc[2] * 0.68], { rc: [p.wc[0] * 0.5, p.wc[1] * 0.5, p.wc[2] * 0.55], seed: p.seed, rot: p.ang || 0 });
          drawBox(p.u, p.v, w, d, 0, h, p.wc, { rc: p.rc, rt: p.rt, win: p.win, lit: p.lit, beams: detail >= 1 ? p.beams : 0, neon: p.neon, spire: p.spire, rise: p.rise, seed: p.seed, winCol: p.winCol, rot: p.ang || 0 });
          if (p.ch) { drawBox(p.u + w * 0.24, p.v - d * 0.16, 0.03, 0.03, h, p.ch, [108, 96, 90], { rot: 0 }); }
          if (p.roof && detail >= 2) {
            for (var rf = 0; rf < p.roof.length; rf++) {
              var rfu = p.roof[rf];
              drawBox(p.u + rfu.du, p.v + rfu.dv, rfu.w, rfu.d, h, rfu.h, rfu.c, { rc: [rfu.c[0] * 0.9, rfu.c[1] * 0.9, rfu.c[2] * 0.95], seed: p.seed + rf, rot: 0 });
            }
          }
          break;
        }
        case 'tower': {
          drawBox(p.u, p.v, p.w, p.d, 0, p.h, p.c || [160, 154, 144], { rc: p.rc, rt: p.rt || 0, seed: p.seed });
          if (p.flag && detail >= 1) {
            var tpF = PT(p.u, p.v, p.h + (p.rt === 2 ? Math.min(p.w, p.d) * 0.66 : 0.02));
            if (tpF) { ctx.strokeStyle = '#5a4a3a'; ctx.lineWidth = Math.max(1, rcPx * 0.012); ctx.beginPath(); ctx.moveTo(tpF.x, tpF.y); ctx.lineTo(tpF.x, tpF.y - rcPx * 0.14); ctx.stroke(); ctx.fillStyle = 'rgba(220,60,56,0.95)'; ctx.beginPath(); var fx0 = tpF.x, fy0 = tpF.y - rcPx * 0.14, wv = Math.sin(t * 5 + (p.seed || 1)) * rcPx * 0.02; ctx.moveTo(fx0, fy0); ctx.quadraticCurveTo(fx0 + rcPx * 0.07, fy0 + rcPx * 0.02 + wv, fx0 + rcPx * 0.13, fy0 + rcPx * 0.05 + wv); ctx.lineTo(fx0, fy0 + rcPx * 0.09); ctx.closePath(); ctx.fill(); }
          }
          break;
        }
        case 'castle': {
          drawBox(p.u, p.v, p.w * 0.74, p.d * 0.74, 0, p.h, [152, 146, 138], { rc: [92, 98, 112], rt: 0, win: 1, lit: 0.32, seed: p.seed });
          drawBox(p.u, p.v + p.d * 0.34, p.w * 1.04, p.d * 0.24, 0, p.h * 0.54, [138, 132, 124], { rc: [110, 112, 120], rt: 0, seed: p.seed + 1 });
          for (var tc = 0; tc < 4; tc++) {
            var cx2 = (tc % 2 ? 1 : -1) * p.w * 0.48, cv2 = (tc < 2 ? -1 : 1) * p.d * 0.46;
            drawBox(p.u + cx2, p.v + cv2, 0.11, 0.11, 0, p.h + (tc < 2 ? 0.12 : 0.06), [164, 158, 150], { rc: [78, 88, 112], rt: 2, rise: 0.06, seed: p.seed + tc * 3 });
          }
          break;
        }
        case 'cathedral': {
          drawBox(p.u, p.v + p.d * 0.12, p.w, p.d * 0.72, 0, p.h, [208, 202, 190], { rc: [92, 98, 118], rt: 1, win: 1, lit: 0.55, seed: p.seed, rise: p.w * 0.34 });
          drawBox(p.u, p.v + p.d * 0.46, p.w * 0.86, p.w * 0.72, 0, p.h * 1.55, [216, 210, 198], { rc: [86, 92, 114], rt: 2, rise: 0.10, seed: p.seed + 3 });
          var spT = PT(p.u, p.v + p.d * 0.46, p.h * 1.55 + 0.1 + p.spire);
          var spB = PT(p.u, p.v + p.d * 0.46, p.h * 1.55 + 0.1);
          if (spB && spT) { ctx.strokeStyle = '#d8d2c4'; ctx.lineWidth = Math.max(1.2, rcPx * 0.022); ctx.beginPath(); ctx.moveTo(spB.x, spB.y); ctx.lineTo(spT.x, spT.y); ctx.stroke(); ctx.strokeStyle = 'rgba(255,220,130,0.95)'; ctx.lineWidth = Math.max(1, rcPx * 0.015); ctx.beginPath(); ctx.moveTo(spT.x - rcPx * 0.025, spT.y + rcPx * 0.02); ctx.lineTo(spT.x + rcPx * 0.025, spT.y + rcPx * 0.02); ctx.stroke(); }
          if (detail >= 1) { var wR = PT(p.u, p.v + p.d * 0.46 + p.w * 0.4, p.h * 1.1); if (wR) { ctx.fillStyle = 'rgba(110,170,255,0.88)'; ctx.beginPath(); ctx.arc(wR.x, wR.y, Math.max(1.5, rcPx * 0.028), 0, TAU); ctx.fill(); } }
          break;
        }
        case 'factory': {
          drawBox(p.u, p.v, p.w, p.d, 0, p.h, [158, 92, 70], { rc: [92, 84, 84], rt: 1, rise: p.w * 0.10, win: 1, lit: 0.55, seed: p.seed });
          var chs = p.ch || [[0.36, 0.26]];
          for (var ci3 = 0; ci3 < chs.length; ci3++) {
            var chH = chs[ci3][0] || 0.28;
            drawCyl(p.u + p.w * (ci3 === 0 ? -0.22 : 0.18), p.v + p.d * 0.08, 0.032, 0.026, p.h, chH, [104, 94, 90], 7);
            if (detail >= 1) {
              var topC = PT(p.u + p.w * (ci3 === 0 ? -0.22 : 0.18), p.v + p.d * 0.08, p.h + chH);
              if (topC) for (var sk = 0; sk < 3; sk++) {
                var ph = (t * 0.35 + sk * 0.33 + (p.seed % 17) * 0.06) % 1;
                var sr = Math.max(2, topC.s * rc * (0.04 + ph * 0.09));
                var ax = topC.x + Math.sin(t * 1.3 + sk * 2.1 + p.seed) * sr * 0.4 + ph * sr * 0.9, ay = topC.y - ph * sr * 2.8;
                var gr = ctx.createRadialGradient(ax, ay, 0, ax, ay, sr);
                gr.addColorStop(0, 'rgba(214,210,206,' + ((1 - ph) * 0.36).toFixed(3) + ')'); gr.addColorStop(1, 'rgba(170,166,162,0)');
                ctx.fillStyle = gr; ctx.beginPath(); ctx.arc(ax, ay, sr, 0, TAU); ctx.fill();
              }
            }
          }
          break;
        }
        case 'clocktower': {
          drawBox(p.u, p.v, p.w, p.d, 0, p.h, [142, 86, 66], { rc: [64, 70, 88], rt: 2, rise: p.spire * 0.8, win: 1, lit: 0.4, seed: p.seed });
          if (detail >= 1) {
            var clk = PT(p.u, p.v + p.d * 0.5, p.h * 0.82);
            if (clk) {
              var cr3 = Math.max(2, clk.s * rc * 0.045);
              ctx.fillStyle = 'rgba(246,238,214,0.98)'; ctx.beginPath(); ctx.arc(clk.x, clk.y, cr3, 0, TAU); ctx.fill();
              ctx.strokeStyle = 'rgba(54,44,34,0.9)'; ctx.lineWidth = Math.max(1, cr3 * 0.16); ctx.stroke();
              var angH = (Math.floor(t * 0.05) % 60) * 0.105;
              ctx.beginPath(); ctx.moveTo(clk.x, clk.y); ctx.lineTo(clk.x + Math.cos(angH - 1.57) * cr3 * 0.6, clk.y + Math.sin(angH - 1.57) * cr3 * 0.6); ctx.stroke();
              ctx.beginPath(); ctx.moveTo(clk.x, clk.y); ctx.lineTo(clk.x + Math.cos(angH * 6 - 1.57) * cr3 * 0.78, clk.y + Math.sin(angH * 6 - 1.57) * cr3 * 0.78); ctx.stroke();
            }
          }
          break;
        }
        case 'windmill': {
          drawBox(p.u, p.v, p.r * 1.2, p.r * 1.2, 0, p.h, [208, 198, 178], { rc: [116, 82, 60], rt: 2, rise: p.r * 0.5, win: 1, lit: 0.3, seed: p.seed });
          if (detail >= 1) {
            var hub = PT(p.u, p.v, p.h * 0.95);
            if (hub) {
              var bl = hub.s * rc * p.r * 2.2, a0 = t * 0.9 + p.seed;
              ctx.save(); ctx.translate(hub.x, hub.y);
              for (var b4 = 0; b4 < 4; b4++) { ctx.save(); ctx.rotate(a0 + b4 * Math.PI / 2); ctx.fillStyle = 'rgba(238,228,204,0.92)'; ctx.fillRect(0, -bl * 0.055, bl, bl * 0.11); ctx.fillStyle = 'rgba(150,116,80,0.88)'; ctx.fillRect(bl * 0.2, -bl * 0.18, bl * 0.62, bl * 0.13); ctx.restore(); }
              ctx.fillStyle = 'rgba(70,52,36,0.95)'; ctx.beginPath(); ctx.arc(0, 0, Math.max(1.4, bl * 0.08), 0, TAU); ctx.fill(); ctx.restore();
            }
          }
          break;
        }
        case 'stall': {
          drawBox(p.u, p.v, p.w, p.d, 0, p.d * 0.55, [150, 116, 80], { rc: p.c, seed: p.seed });
          if (detail >= 1) {
            var awP = PT(p.u, p.v + p.d * 0.3, p.d * 0.8);
            if (awP) { var aw = awP.s * rc * p.w, ah = aw * 0.28; for (var st3 = 0; st3 < 5; st3++) { ctx.fillStyle = st3 % 2 ? 'rgba(255,255,255,0.88)' : cssC(p.c, 1, 0.95); ctx.fillRect(awP.x - aw / 2 + st3 * aw / 5, awP.y - ah * 0.5, aw / 5 + 0.5, ah * 0.5); } }
          }
          break;
        }
        case 'lamp': {
          if (detail < 1) break;
          var lb = PT(p.u, p.v, 0), lt = PT(p.u, p.v, p.h);
          if (lb && lt) {
            ctx.strokeStyle = cssC([70, 74, 82], 1, 0.9); ctx.lineWidth = Math.max(1, rcPx * 0.012); ctx.beginPath(); ctx.moveTo(lb.x, lb.y); ctx.lineTo(lt.x, lt.y); ctx.stroke();
            var lg = ctx.createRadialGradient(lt.x, lt.y, 0, lt.x, lt.y, Math.max(3, lt.s * rc * 0.10));
            lg.addColorStop(0, 'rgba(255,228,150,0.9)'); lg.addColorStop(1, 'rgba(255,200,90,0)');
            ctx.fillStyle = lg; ctx.beginPath(); ctx.arc(lt.x, lt.y, Math.max(3, lt.s * rc * 0.10), 0, TAU); ctx.fill();
            ctx.fillStyle = '#fff2c8'; ctx.beginPath(); ctx.arc(lt.x, lt.y, Math.max(1, rcPx * 0.016), 0, TAU); ctx.fill();
          }
          break;
        }
        case 'signal': {
          var sb0 = PT(p.u, p.v, 0), st0 = PT(p.u, p.v, p.h);
          if (sb0 && st0) {
            ctx.strokeStyle = cssC([58, 62, 72], 1, 0.95); ctx.lineWidth = Math.max(1.2, rcPx * 0.016); ctx.lineCap = 'round';
            ctx.beginPath(); ctx.moveTo(sb0.x, sb0.y); ctx.lineTo(st0.x, st0.y); ctx.stroke();
            // 신호등 상자 + 3색 불빛
            var hwS = Math.max(1.6, st0.s * rc * 0.024), hhS = Math.max(2.6, st0.s * rc * 0.048);
            ctx.fillStyle = 'rgba(20,24,32,0.96)';
            ctx.fillRect(st0.x - hwS * 0.5, st0.y - hhS, hwS, hhS);
            var phS = Math.floor(t * 0.8 + (p.seed || 0)) % 3;
            var colS = phS === 0 ? 'rgba(255,80,70,0.98)' : 'rgba(255,80,70,0.22)';
            var colA = phS === 1 ? 'rgba(255,200,70,0.98)' : 'rgba(255,200,70,0.22)';
            var colG = phS === 2 ? 'rgba(90,240,140,0.98)' : 'rgba(90,240,140,0.22)';
            var lr = Math.max(0.8, hwS * 0.32);
            ctx.fillStyle = colS; ctx.beginPath(); ctx.arc(st0.x, st0.y - hhS * 0.82, lr, 0, TAU); ctx.fill();
            ctx.fillStyle = colA; ctx.beginPath(); ctx.arc(st0.x, st0.y - hhS * 0.52, lr, 0, TAU); ctx.fill();
            ctx.fillStyle = colG; ctx.beginPath(); ctx.arc(st0.x, st0.y - hhS * 0.22, lr, 0, TAU); ctx.fill();
            if (detail >= 1) {
              ctx.save(); ctx.globalCompositeOperation = 'lighter';
              var grS = ctx.createRadialGradient(st0.x, st0.y - hhS * (phS === 0 ? 0.82 : (phS === 1 ? 0.52 : 0.22)), 0, st0.x, st0.y - hhS * 0.5, hwS * 3.2);
              grS.addColorStop(0, phS === 0 ? 'rgba(255,90,70,0.5)' : (phS === 1 ? 'rgba(255,200,80,0.5)' : 'rgba(100,255,150,0.5)')); grS.addColorStop(1, 'rgba(0,0,0,0)');
              ctx.fillStyle = grS; ctx.beginPath(); ctx.arc(st0.x, st0.y - hhS * 0.5, hwS * 3.2, 0, TAU); ctx.fill(); ctx.restore();
            }
          }
          break;
        }
        case 'landmark': {
          var lh = p.h, lu = p.u, lv = p.v;
          for (var sg = 0; sg < 3; sg++) {
            var ww3 = 0.062 - sg * 0.014, h0l = lh * sg / 3, h1l = lh * (sg + 1) / 3;
            drawBox(lu, lv, ww3 * 2, ww3 * 1.8, h0l, h1l - h0l, p.c, { rc: p.c, seed: p.seed, rot: 0 });
          }
          var antB = PT(lu, lv, lh), antT = PT(lu, lv, lh + 0.2);
          if (antB && antT) { ctx.strokeStyle = cssC(p.c, 0.9, 0.95); ctx.lineWidth = Math.max(1, rcPx * 0.016); ctx.beginPath(); ctx.moveTo(antB.x, antB.y); ctx.lineTo(antT.x, antT.y); ctx.stroke(); }
          if (detail >= 1 && antT) {
            var bn3 = 0.55 + 0.45 * Math.sin(t * 3.4 + p.seed);
            var bg3 = ctx.createRadialGradient(antT.x, antT.y, 0, antT.x, antT.y, Math.max(3, antT.s * rc * 0.10));
            bg3.addColorStop(0, 'rgba(140,230,255,' + (0.9 * bn3).toFixed(3) + ')'); bg3.addColorStop(1, 'rgba(110,200,255,0)');
            ctx.fillStyle = bg3; ctx.beginPath(); ctx.arc(antT.x, antT.y, Math.max(3, antT.s * rc * 0.10), 0, TAU); ctx.fill();
          }
          // 전망대 원반
          drawCyl(lu, lv, 0.085, 0.085, lh * 0.72, 0.02, p.c, 10, 1.05);
          break;
        }
        case 'dome': {
          var dr = p.r, dh = p.h;
          for (var dm = 0; dm < 4; dm++) {
            var ph0 = dm / 4 * Math.PI / 2, ph1 = (dm + 1) / 4 * Math.PI / 2;
            var rrA = Math.cos(ph0) * dr, rrB = Math.cos(ph1) * dr;
            drawCyl(p.u, p.v, rrA, rrB, dh * Math.sin(ph0), dh * (Math.sin(ph1) - Math.sin(ph0)), p.c, 10, 0.92 + dm * 0.04);
          }
          if (detail >= 1) { var dmT = PT(p.u, p.v, dh + 0.005); if (dmT) { ctx.fillStyle = 'rgba(220,248,255,0.5)'; ctx.beginPath(); ctx.ellipse(dmT.x - dmT.s * rc * dr * 0.25, dmT.y + dmT.s * rc * dr * 0.2, Math.max(1, dmT.s * rc * dr * 0.25), Math.max(0.8, dmT.s * rc * dr * 0.1), -0.4, 0, TAU); ctx.fill(); } }
          break;
        }
        case 'fring': {
          if (detail < 1) break;
          var frT = PT(p.u, p.v, p.h);
          if (frT) {
            var frx = frT.s * rc * p.rx, wob = Math.sin(t * 0.9 + p.seed) * 0.08;
            ctx.save(); ctx.translate(frT.x, frT.y + Math.sin(t * 1.3 + p.seed) * rcPx * 0.02); ctx.rotate(0.2 + wob);
            ctx.globalCompositeOperation = 'lighter';
            ctx.strokeStyle = 'rgba(120,230,255,0.30)'; ctx.lineWidth = Math.max(2, rcPx * 0.05); ctx.beginPath(); ctx.ellipse(0, 0, frx, frx * 0.34, 0, 0, TAU); ctx.stroke();
            ctx.strokeStyle = 'rgba(150,240,255,0.92)'; ctx.lineWidth = Math.max(1, rcPx * 0.016); ctx.beginPath(); ctx.ellipse(0, 0, frx, frx * 0.34, 0, 0, TAU); ctx.stroke();
            ctx.strokeStyle = 'rgba(255,120,230,0.62)'; ctx.lineWidth = Math.max(1, rcPx * 0.012); ctx.beginPath(); ctx.ellipse(0, 0, frx * 0.7, frx * 0.24, 0, 0, TAU); ctx.stroke();
            for (var fd = 0; fd < 5; fd++) { var fa2 = t * 0.7 + fd * 1.256 + p.seed; ctx.fillStyle = 'rgba(210,250,255,0.95)'; ctx.beginPath(); ctx.arc(Math.cos(fa2) * frx, Math.sin(fa2) * frx * 0.34, Math.max(1, rcPx * 0.016), 0, TAU); ctx.fill(); }
            ctx.restore();
          }
          break;
        }
        case 'rocket': {
          drawCyl(p.u, p.v, 0.055, 0.035, 0, p.h, [228, 234, 242], 9, 1.05);
          drawCyl(p.u, p.v, 0.036, 0.004, p.h, p.h * 0.24, [210, 70, 60], 8, 1.0);
          if (detail >= 1) {
            var flB = PT(p.u, p.v, 0.0);
            if (flB) {
              ctx.save(); ctx.globalCompositeOperation = 'lighter';
              var flm = 0.7 + 0.3 * Math.sin(t * 14 + p.seed) * Math.sin(t * 9.3);
              var flg = ctx.createRadialGradient(flB.x, flB.y, 0, flB.x, flB.y, Math.max(4, rcPx * 0.18));
              flg.addColorStop(0, 'rgba(255,240,190,' + (0.9 * flm).toFixed(3) + ')'); flg.addColorStop(0.4, 'rgba(255,150,60,' + (0.55 * flm).toFixed(3) + ')'); flg.addColorStop(1, 'rgba(255,100,30,0)');
              ctx.fillStyle = flg; ctx.beginPath(); ctx.arc(flB.x, flB.y, Math.max(4, rcPx * 0.18), 0, TAU); ctx.fill(); ctx.restore();
            }
          }
          break;
        }
        case 'spire': {
          drawCyl(p.u, p.v, p.r, p.r * 0.34, 0, p.h * 0.85, [44, 58, 102], 9, 1.0);
          drawCyl(p.u, p.v, p.r * 0.22, p.r * 0.04, p.h * 0.85, p.h * 0.32, [120, 235, 255], 8, 1.15);
          if (detail >= 1) {
            var spT2 = PT(p.u, p.v, p.h * 1.2);
            if (spT2) {
              ctx.save(); ctx.globalCompositeOperation = 'lighter';
              var pul = 0.62 + 0.38 * Math.sin(t * 3.2 + p.seed);
              var sg2 = ctx.createRadialGradient(spT2.x, spT2.y, 0, spT2.x, spT2.y, Math.max(4, spT2.s * rc * 0.26));
              sg2.addColorStop(0, 'rgba(190,250,255,' + (0.8 * pul).toFixed(3) + ')'); sg2.addColorStop(1, 'rgba(110,235,255,0)');
              ctx.fillStyle = sg2; ctx.beginPath(); ctx.arc(spT2.x, spT2.y, Math.max(4, spT2.s * rc * 0.26), 0, TAU); ctx.fill();
              ctx.strokeStyle = 'rgba(255,110,230,' + (0.75 * pul).toFixed(3) + ')'; ctx.lineWidth = Math.max(1, rcPx * 0.016);
              ctx.beginPath(); ctx.ellipse(spT2.x, spT2.y + spT2.s * rc * 0.2, spT2.s * rc * p.r * 1.1, spT2.s * rc * p.r * 0.34, 0, 0, TAU); ctx.stroke();
              ctx.restore();
            }
          }
          break;
        }
        case 'hut': {
          drawCyl(p.u, p.v, p.r, p.r * 0.96, 0, p.h * 0.45, [156, 118, 78], 8, 0.95);
          drawCyl(p.u, p.v, p.r * 1.15, 0.004, p.h * 0.45, p.h * 0.55, [188, 154, 94], 8, 1.02);
          break;
        }
        case 'tent': {
          var tpC = PT(p.u, p.v, p.h);
          var tb0 = PT(p.u - p.r, p.v, 0), tb1 = PT(p.u + p.r, p.v, 0), tb2 = PT(p.u, p.v - p.r * 0.8, 0);
          if (tpC && tb0 && tb1 && tb2) {
            _fillProj(ctx, [tb2, tb1, tpC], cssC(p.c, 0.72, 1));
            _fillProj(ctx, [tb2, tb0, tpC], cssC(p.c, 1.02, 1));
            _fillProj(ctx, [tb0, tb1, tpC], cssC(p.c, 0.88, 1));
            ctx.fillStyle = 'rgba(40,28,18,0.8)'; ctx.beginPath(); ctx.moveTo((tb0.x + tb1.x) / 2 - rcPx * 0.02, (tb0.y + tb1.y) / 2); ctx.lineTo(tpC.x, tpC.y + (tb0.y - tpC.y) * 0.35); ctx.lineTo((tb0.x + tb1.x) / 2 + rcPx * 0.03, (tb1.y + tb0.y) / 2); ctx.closePath(); ctx.fill();
          }
          break;
        }
        case 'fire': {
          var fp = PT(p.u, p.v, 0.02);
          if (fp) {
            var fgl = 0.75 + 0.25 * Math.sin(t * 11 + p.seed), fr3 = Math.max(3, fp.s * rc * p.r * 1.2);
            ctx.save(); ctx.globalCompositeOperation = 'lighter';
            var fg = ctx.createRadialGradient(fp.x, fp.y - fr3, 0, fp.x, fp.y - fr3 * 0.6, fr3 * 3.8);
            fg.addColorStop(0, 'rgba(255,220,140,' + (0.55 * fgl).toFixed(3) + ')'); fg.addColorStop(0.4, 'rgba(255,140,50,' + (0.24 * fgl).toFixed(3) + ')'); fg.addColorStop(1, 'rgba(255,90,30,0)');
            ctx.fillStyle = fg; ctx.beginPath(); ctx.arc(fp.x, fp.y - fr3 * 0.6, fr3 * 3.8, 0, TAU); ctx.fill();
            for (var fl = 0; fl < 3; fl++) { var fh = fr3 * (1.1 + 0.5 * fl * 0.6) * (0.85 + 0.15 * Math.sin(t * 13 + fl * 2 + p.seed)); var fw2 = fr3 * (0.42 - fl * 0.08); ctx.fillStyle = fl === 0 ? 'rgba(255,120,40,0.9)' : (fl === 1 ? 'rgba(255,180,70,0.9)' : 'rgba(255,236,170,0.95)'); ctx.beginPath(); ctx.moveTo(fp.x - fw2, fp.y); ctx.quadraticCurveTo(fp.x - fw2 * 0.4 + Math.sin(t * 9 + fl) * fr3 * 0.12, fp.y - fh * 0.6, fp.x + Math.sin(t * 7 + fl * 2) * fr3 * 0.1, fp.y - fh); ctx.quadraticCurveTo(fp.x + fw2 * 0.5, fp.y - fh * 0.55, fp.x + fw2, fp.y); ctx.closePath(); ctx.fill(); }
            ctx.restore();
          }
          break;
        }
        case 'fountain': {
          drawCyl(p.u, p.v, p.r, p.r, 0, 0.035, [176, 170, 160], 10);
          drawCyl(p.u, p.v, p.r * 0.78, p.r * 0.78, 0.03, 0.012, [96, 176, 214], 10, 1.05);
          drawCyl(p.u, p.v, p.r * 0.16, p.r * 0.12, 0.03, 0.13, [202, 194, 182], 8);
          if (detail >= 1) { var fq = PT(p.u, p.v, 0.17); if (fq) { ctx.save(); ctx.globalCompositeOperation = 'lighter'; for (var dq = 0; dq < 4; dq++) { var ph3 = (t * 0.9 + dq * 0.25) % 1; ctx.fillStyle = 'rgba(210,240,255,' + ((1 - ph3) * 0.75).toFixed(3) + ')'; ctx.beginPath(); ctx.arc(fq.x + Math.cos(dq * 1.57) * fq.s * rc * p.r * (0.2 + ph3 * 0.5), fq.y - Math.sin(ph3 * Math.PI) * fq.s * rc * p.r * 0.45, Math.max(0.8, fq.s * rc * p.r * 0.08), 0, TAU); ctx.fill(); } ctx.restore(); } }
          break;
        }
        case 'ziggurat': {
          var tiers = p.tiers || 3;
          for (var ti2 = 0; ti2 < tiers; ti2++) {
            var frB = 1 - ti2 * 0.24, tw2 = p.w * frB, td2 = p.d * frB, h0z = p.h * (ti2 / tiers), h1z = p.h * ((ti2 + 1) / tiers);
            drawBox(p.u, p.v, tw2, td2, h0z, h1z - h0z, p.c, { rc: p.c, seed: p.seed + ti2, rot: 0 });
          }
          drawBox(p.u, p.v + 0.04, 0.10, 0.08, p.h, 0.06, [230, 200, 110], { rc: [250, 220, 120], seed: p.seed, rot: 0 });
          break;
        }
        case 'obelisk': {
          drawBox(p.u, p.v, 0.06, 0.06, 0, p.h, p.c, { rc: [255, 220, 120], seed: p.seed, rot: 0 });
          var obT = PT(p.u, p.v, p.h + 0.01); if (obT) { ctx.fillStyle = 'rgba(255,214,110,0.95)'; ctx.beginPath(); ctx.arc(obT.x, obT.y, Math.max(1.2, obT.s * rc * 0.022), 0, TAU); ctx.fill(); }
          break;
        }
        case 'wallseg': {
          drawBox(p.u, p.v, p.len, 0.055, 0, p.h, p.c, { rc: [p.c[0] * 1.12, p.c[1] * 1.12, p.c[2] * 1.12], seed: p.seed || 1, rot: p.ang || 0 });
          if (p.bat && detail >= 1) {
            var nb = Math.max(2, Math.round(p.len / 0.09));
            for (var bti = 0; bti < nb; bti++) {
              var offu = -p.len / 2 + (bti + 0.5) * (p.len / nb);
              var bt = RP(p.u, p.v, offu, 0, p.ang || 0);
              drawBox(bt[0], bt[1], (p.len / nb) * 0.55, 0.06, p.h, 0.035, p.c, { rc: p.c, seed: bti, rot: p.ang || 0 });
            }
          }
          break;
        }
        case 'gate': {
          drawBox(p.u, p.v, p.w, p.d, 0, p.h, p.c, { rc: [p.c[0] * 1.1, p.c[1] * 1.1, p.c[2] * 1.1], seed: p.seed || 1, rot: 0 });
          if (detail >= 1) {
            var gdP = PT(p.u, p.v + p.d / 2, p.h * 0.45);
            if (gdP) { var gw = Math.max(2, gdP.s * rc * p.w * 0.3), gh2 = Math.max(2, gdP.s * rc * p.h * 0.45); ctx.fillStyle = 'rgba(20,16,14,0.86)'; ctx.beginPath(); ctx.moveTo(gdP.x - gw, gdP.y + gh2 * 0.5); ctx.lineTo(gdP.x - gw, gdP.y); ctx.arc(gdP.x, gdP.y, gw, Math.PI, 0); ctx.lineTo(gdP.x + gw, gdP.y + gh2 * 0.5); ctx.closePath(); ctx.fill(); }
          }
          break;
        }
        case 'tree': {
          var trB = PT(p.u, p.v, 0), trT = PT(p.u, p.v, (p.r || 0.05) * (p.kind === 1 ? 2.2 : 1.3));
          if (!trB || !trT) break;
          var prr = Math.max(1.5, trB.s * rc * (p.r || 0.05));
          ctx.fillStyle = 'rgba(8,14,10,0.30)'; ctx.beginPath(); ctx.ellipse(trB.x + prr * 0.35, trB.y + prr * 0.18, prr * 0.95, prr * 0.4, 0, 0, TAU); ctx.fill();
          ctx.strokeStyle = cssC([86, 64, 42], 1, 0.95); ctx.lineWidth = Math.max(1.2, prr * 0.24); ctx.lineCap = 'round'; ctx.beginPath(); ctx.moveTo(trB.x, trB.y); ctx.lineTo(trT.x, trT.y); ctx.stroke();
          var topY = trT.y, colT = p.kind === 1 ? [30, 86, 48] : [30, 84, 42];
          ctx.fillStyle = cssC(colT, 0.78, 1); ctx.beginPath(); ctx.arc(trT.x + prr * 0.18, topY + prr * 0.2, prr * (p.kind === 1 ? 1.05 : 1.0), 0, TAU); ctx.fill();
          ctx.fillStyle = cssC(colT, 1.08, 1); ctx.beginPath(); ctx.arc(trT.x, topY, prr * 1.05, 0, TAU); ctx.fill();
          ctx.fillStyle = cssC([106, 172, 94], 1.06, 0.78); ctx.beginPath(); ctx.arc(trT.x - prr * 0.32, topY - prr * 0.32, prr * 0.46, 0, TAU); ctx.fill();
          break;
        }
        case 'rock': case 'stone': {
          var rkB = PT(p.u, p.v, 0), rkT = PT(p.u, p.v, p.h || p.r);
          if (!rkB || !rkT) break;
          var rr4 = Math.max(1.5, rkB.s * rc * (p.r || 0.04));
          ctx.fillStyle = cssC([132, 130, 128], 0.86, 1); ctx.beginPath(); ctx.ellipse(rkB.x, rkB.y - rr4 * 0.35, rr4, rr4 * 0.7, 0, 0, TAU); ctx.fill();
          ctx.fillStyle = cssC([196, 194, 188], 1.05, 0.78); ctx.beginPath(); ctx.ellipse(rkB.x - rr4 * 0.26, rkB.y - rr4 * 0.55, rr4 * 0.45, rr4 * 0.26, 0, 0, TAU); ctx.fill();
          break;
        }
        default: break;
      }
    }
    for (var prI = 0; prI < props.length; prI++) {
      var pq = props[prI].p;
      var billboard = (pq.k === 'tree' || pq.k === 'lamp' || pq.k === 'signal' || pq.k === 'fountain');
      DQ.push({ z: qz(pq.u, pq.v, 0) + (billboard ? -0.0004 : 0), fn: qwrap((function (q3) { return function () { drawProp(q3); }; })(pq)) });
    }

    // 동적 요소: 차·기차·배도 같은 깊이 큐로 (건물 벽면 뒤에서 자연스럽게 가려짐) ------
    for (var di2 = 0; di2 < L.dyn.length; di2++) {
      (function (dy, dIdx) {
        if (dy.k === 'car') {
          var spanC = dy.span || 1.05;
          var s2 = ((dy.phase + t * dy.speed) % 1 + 1) % 1, pos2 = -spanC + s2 * 2 * spanC;
          if (dy.dir < 0) pos2 = -pos2;
          var cu2, cv2;
          if (dy.axis === 0) { cu2 = pos2; cv2 = dy.lane; } else { cu2 = dy.lane; cv2 = pos2; }
          var pcar = PT(cu2, cv2, 0); if (!pcar) return;
          DQ.push({ z: pcar.z, fn: qwrap(function () {
            drawBox(cu2, cv2, dy.big ? 0.085 : 0.06, dy.big ? 0.045 : 0.035, dy.hover ? 0.06 : 0, dy.hover ? 0.022 : 0.032, dy.c, { rc: dy.c, seed: dIdx, rot: dy.axis === 0 ? 0 : Math.PI / 2 });
            if (dy.hover && detail >= 1) { var hp = PT(cu2, cv2, dy.hover); if (hp) { ctx.save(); ctx.globalCompositeOperation = 'lighter'; var hg2 = ctx.createRadialGradient(hp.x, hp.y, 0, hp.x, hp.y, Math.max(2, hp.s * rc * 0.10)); hg2.addColorStop(0, 'rgba(' + dy.c[0] + ',' + dy.c[1] + ',' + dy.c[2] + ',0.55)'); hg2.addColorStop(1, 'rgba(' + dy.c[0] + ',' + dy.c[1] + ',' + dy.c[2] + ',0)'); ctx.fillStyle = hg2; ctx.beginPath(); ctx.arc(hp.x, hp.y, Math.max(2, hp.s * rc * 0.10), 0, TAU); ctx.fill(); ctx.restore(); } }
            if (detail >= 1 && !dy.hover) { // 헤드라이트 글로우
              var hu = cu2 + (dy.axis === 0 ? dy.dir * 0.048 : 0), hv = cv2 + (dy.axis === 1 ? dy.dir * 0.030 : 0);
              var hlp = PT(hu, hv, 0.018);
              if (hlp) { ctx.save(); ctx.globalCompositeOperation = 'lighter'; var hlr = Math.max(2.2, hlp.s * rc * 0.085); var hl = ctx.createRadialGradient(hlp.x, hlp.y, 0, hlp.x, hlp.y, hlr); hl.addColorStop(0, 'rgba(255,244,200,0.85)'); hl.addColorStop(0.5, 'rgba(255,224,150,0.32)'); hl.addColorStop(1, 'rgba(255,210,120,0)'); ctx.fillStyle = hl; ctx.beginPath(); ctx.arc(hlp.x, hlp.y, hlr, 0, TAU); ctx.fill(); ctx.restore(); }
            }
          }) });
        } else if (dy.k === 'train') {
          var s3 = ((dy.phase + t * dy.speed) % 1 + 1) % 1, px3 = -1.05 + s3 * 2.1;
          var ptr = PT(px3, dy.v, 0); if (!ptr) return;
          DQ.push({ z: ptr.z, fn: qwrap(function () {
            for (var cw3 = 0; cw3 < 4; cw3++) {
              var cu3 = px3 - cw3 * 0.11;
              drawBox(cu3, dy.v, 0.10, 0.045, 0, cw3 === 0 ? 0.075 : 0.055, cw3 === 0 ? [46, 50, 62] : [108, 100, 94], { rc: [60, 64, 76], seed: cw3 + dIdx, rot: 0 });
            }
          }) });
        } else if (dy.k === 'ship') {
          if (detail < 1) return;
          var s4 = ((dy.phase + t * dy.sp * dy.dir) % 1 + 1) % 1, off4 = (s4 - 0.5) * 0.55;
          var ca = Math.cos(dy.ang), sa = Math.sin(dy.ang);
          var shu = ca * 1.03 - sa * off4, shv = sa * 1.03 + ca * off4;
          var psh = PT(shu, shv, 0); if (!psh) return;
          DQ.push({ z: psh.z, fn: qwrap(function () {
            drawBox(shu, shv, 0.16, 0.055, 0.002, 0.035, [62, 66, 78], { rc: [236, 234, 226], seed: 3, rot: dy.ang + Math.PI / 2 || 0 });
            drawBox(shu, shv, 0.04, 0.04, 0.035, 0.045, [210, 70, 60], { rc: [255, 230, 210], seed: 4, rot: 0 });
          }) });
        }
      })(L.dyn[di2], di2);
    }

    // 파편·연기 ------------------------------------------------------------
    if (fx.debris && fx.debris.length) {
      var keep = [];
      for (var dbi = 0; dbi < fx.debris.length; dbi++) {
        var q2 = fx.debris[dbi], age = t - q2.t0;
        if (age < 0) { keep.push(q2); continue; }
        if (age > q2.life) continue;
        keep.push(q2);
        var uu2 = q2.u + q2.vx * age, vv2 = q2.v + q2.vy * age, hh2 = Math.max(0, q2.vz * age - 1.7 * age * age);
        var dp0 = PT(uu2, vv2, hh2);
        if (!dp0) continue;
        (function (qq, ag, pp2) {
          DQ.push({ z: pp2.z, fn: qwrap(function () {
            var a2 = 1 - ag / qq.life, szp = Math.max(1.2, pp2.s * rc * qq.sz * 2.2 * (0.7 + 0.5 * a2));
            ctx.save(); ctx.translate(pp2.x, pp2.y); ctx.rotate(qq.rot + qq.vr * ag);
            ctx.fillStyle = qq.tone < 0.5 ? 'rgba(92,84,76,' + (0.9 * a2).toFixed(3) + ')' : 'rgba(156,146,130,' + (0.88 * a2).toFixed(3) + ')';
            ctx.fillRect(-szp * 0.5, -szp * 0.36, szp, szp * 0.72); ctx.restore();
          }) });
        })(q2, age, dp0);
      }
      fx.debris = keep;
    }
    if (t < (fx.smokeUntil || 0) && detail >= 1) {
      DQ.push({ z: qz(0, 0, 0) - 0.0002, fn: qwrap(function () {
        var smA = U.sat((fx.smokeUntil - t) / 1.6);
        for (var sk2 = 0; sk2 < 5; sk2++) {
          var ph5 = (t * 0.30 + sk2 * 0.19 + (fx.seed % 13) * 0.05) % 1;
          var su2 = ((Math.abs(fx.seed * 7 + sk2 * 131) % 100) / 100 - 0.5) * 0.66;
          var sv2 = ((Math.abs(fx.seed * 11 + sk2 * 71) % 100) / 100 - 0.5) * 0.66;
          var sp5 = PT(su2, sv2, ph5 * 0.85); if (!sp5) continue;
          var srd = Math.max(2, sp5.s * rc * (0.15 + ph5 * 0.26));
          var sg2 = ctx.createRadialGradient(sp5.x, sp5.y, 0, sp5.x, sp5.y, srd);
          sg2.addColorStop(0, 'rgba(124,116,110,' + (smA * (1 - ph5) * 0.42).toFixed(3) + ')'); sg2.addColorStop(1, 'rgba(70,66,62,0)');
          ctx.fillStyle = sg2; ctx.beginPath(); ctx.arc(sp5.x, sp5.y, srd, 0, TAU); ctx.fill();
        }
        var cG = PT(0, 0, 0.01);
        if (cG) {
          ctx.save(); ctx.globalCompositeOperation = 'lighter';
          var em = 0.5 + 0.5 * Math.sin(t * 11 + fx.seed), eg2 = ctx.createRadialGradient(cG.x, cG.y, 0, cG.x, cG.y, rcPx * 0.7);
          eg2.addColorStop(0, 'rgba(255,140,60,' + (0.16 * smA * em).toFixed(3) + ')'); eg2.addColorStop(1, 'rgba(255,90,30,0)');
          ctx.fillStyle = eg2; ctx.beginPath(); ctx.arc(cG.x, cG.y, rcPx * 0.7, 0, TAU); ctx.fill(); ctx.restore();
        }
      }) });
    }
  }

  function drawCitiesLocal3D(st, p, view, t, dt, cam, fr, half) {
    var ctx = R.ctx, surf = R.surf, sea = p.sea || 0;
    var effects = SIM.effectsOn(st, p.id) || [];
    var sunL = LSRF.terrain ? LSRF.terrain.sunL : [0.3, 0.7, 0.4];
    for (var i = 0; i < p.civs.length; i++) {
      var civ = SIM.civ(st, p.civs[i]);
      if (!civ || !civ.alive) continue;
      for (var k = 0; k < civ.cities.length; k++) {
        var ct = civ.cities[k];
        var size = ct.size || 0.4, rc = cityRcOf(size);
        var loc = localOf(fr, ct.lat, ct.lon, 1);
        var sdC = sampleSurf(surf, ct.lat, ct.lon);
        var gy = loc.y + Math.max(0, sdC.h - sea) * 0.048;
        if (Math.hypot(loc.x, loc.y, loc.z) > half * 1.15 + rc) continue; // 지형 패치 밖 먼 도시는 그리지 않는다(공중에 뜬 미니어처 방지)
        var pc = projL(cam, loc.x, gy, loc.z);
        if (!pc) continue;
        var rcPx = pc.s * rc;
        if (pc.x < -320 || pc.x > R.w + 320 || pc.y < -280 || pc.y > R.h + 280) continue;
        // 해안 판별 (도시 반지름에 비례)
        var coast = false, coastDir = null;
        if (sea > 0.01) {
          var prbL = rc * 3.6;
          for (var da = 0; da < 6 && !coast; da++) {
            var aa = da * (U.TAU / 6) + (ct.lat + ct.lon) * 1.7;
            var la2 = ct.lat + Math.sin(aa) * prbL, lo2 = ct.lon + Math.cos(aa) * prbL / Math.max(0.25, Math.cos(ct.lat));
            var sd2 = sampleSurf(surf, la2, lo2);
            if (sd2.h < sea) { coast = true; coastDir = aa; }
          }
        }
        var L = cityLayout(ct, civ, coast, coastDir);
        var key = 'c' + Math.round(ct.lat * 1e4) + '_' + Math.round(ct.lon * 1e4);
        var fx = _cityFxUpdate(st, p, ct, key, effects, t);
        if (rcPx < 3.2) {
          // 먼 도시는 부드러운 불빛
          var col = U.hexC(civ.color || '#8fd8ff');
          ctx.save(); ctx.globalCompositeOperation = 'lighter';
          var hr = Math.max(3, rcPx * 2.8), halo = ctx.createRadialGradient(pc.x, pc.y, 0, pc.x, pc.y, hr);
          halo.addColorStop(0, 'rgba(' + col[0] + ',' + col[1] + ',' + col[2] + ',0.55)'); halo.addColorStop(0.5, 'rgba(' + col[0] + ',' + col[1] + ',' + col[2] + ',0.18)'); halo.addColorStop(1, 'rgba(' + col[0] + ',' + col[1] + ',' + col[2] + ',0)');
          ctx.fillStyle = halo; ctx.beginPath(); ctx.arc(pc.x, pc.y, hr, 0, TAU); ctx.fill();
          ctx.fillStyle = 'rgba(255,244,214,0.85)'; ctx.beginPath(); ctx.arc(pc.x, pc.y, Math.max(1, rcPx * 0.7), 0, TAU); ctx.fill();
          ctx.restore();
        } else {
          drawCity3DLocal(ctx, st, p, civ, ct, L, fx, cam, fr, loc.x, gy, loc.z, rc, rcPx, t, sunL, sea, surf);
        }
        if (pc.x > -20 && pc.x < R.w + 20 && pc.y > -20 && pc.y < R.h + 20) {
          R.screenPicks.push({ kind: 'city', id: civ.id, x: pc.x, y: pc.y, r: U.clamp(Math.max(28, rcPx * 0.85), 28, 54) });
          if (rcPx >= 18 && pc.x > 30 && pc.x < R.w - 30 && pc.y > 20 && pc.y < R.h - 20 && !(st.possess && st.possess.on) && !(st.avatar && st.avatar.on)) {
            (R._cityLabels || (R._cityLabels = [])).push({ x: pc.x, y: pc.y - rcPx * 1.18, name: civ.name, era: U.eraOf(civ), kd: U.kard(st, civ), civColor: civ.color || '#ffd27a', d: pc.z });
          }
        }
      }
    }
  }

  function drawEffectsLocal3D(st, p, view, t, cam, fr) {
    var effects = SIM.effectsOn(st, p.id) || [];
    if (!effects.length) return;
    var ctx = R.ctx, sea = p.sea || 0, surf = R.surf;
    for (var i = 0; i < effects.length; i++) {
      var ef = effects[i];
      var k = U.clamp((ef.age || 0) / Math.max(0.01, ef.dur || 2), 0, 1);
      var ll = localOf(fr, ef.lat || 0, ef.lon || 0, 1);
      var sd = sampleSurf(surf, ef.lat || 0, ef.lon || 0);
      var gy = ll.y + Math.max(0, sd.h - sea) * 0.048;
      var pr = projL(cam, ll.x, gy, ll.z);
      if (!pr) continue;
      var col = U.hexC(ef.color || '#ffe6a0');
      var cs = col[0] + ',' + col[1] + ',' + col[2];
      var s = pr.s;
      // 근접 로컬 씬에서는 실제 반경(라디안) 기준으로 작게 그린다
      var pxr = s; // px per radian at effect depth
      ctx.save();
      if (ef.type === 'lightning') {
        var a1 = 1 - k;
        ctx.globalCompositeOperation = 'lighter'; ctx.strokeStyle = 'rgba(220,240,255,' + a1.toFixed(3) + ')'; ctx.lineWidth = Math.max(1.5, pxr * 0.0012);
        ctx.beginPath(); var lx = pr.x, ly = pr.y - pxr * 0.055;
        ctx.moveTo(pr.x + Math.sin(ef.seed || 1) * pxr * 0.01, pr.y - pxr * 0.052);
        for (var sgi = 1; sgi <= 5; sgi++) { lx = pr.x + Math.sin((ef.seed || 1) + sgi * 2.7) * pxr * 0.006 * sgi * 0.5; ly += pxr * 0.011; ctx.lineTo(lx, ly); }
        ctx.stroke();
        var lgr = ctx.createRadialGradient(pr.x, pr.y, 0, pr.x, pr.y, pxr * 0.020); lgr.addColorStop(0, 'rgba(210,240,255,' + (a1 * 0.8).toFixed(3) + ')'); lgr.addColorStop(1, 'rgba(120,190,255,0)');
        ctx.fillStyle = lgr; ctx.beginPath(); ctx.arc(pr.x, pr.y, pxr * 0.020, 0, TAU); ctx.fill();
      } else if (ef.type === 'meteor') {
        var mk = U.clamp(k * 1.4, 0, 1), mx = pr.x - pxr * 0.045 * (1 - mk), my = pr.y - pxr * 0.055 * (1 - mk);
        ctx.globalCompositeOperation = 'lighter';
        ctx.strokeStyle = 'rgba(255,180,90,' + (1 - k).toFixed(3) + ')'; ctx.lineWidth = Math.max(1.5, pxr * 0.0022); ctx.beginPath(); ctx.moveTo(mx + pxr * 0.015, my - pxr * 0.018); ctx.lineTo(mx, my); ctx.stroke();
        var mg = ctx.createRadialGradient(mx, my, 0, mx, my, Math.max(2.5, pxr * 0.007)); mg.addColorStop(0, 'rgba(255,240,190,0.95)'); mg.addColorStop(1, 'rgba(255,120,40,0)'); ctx.fillStyle = mg; ctx.beginPath(); ctx.arc(mx, my, Math.max(2.5, pxr * 0.007), 0, TAU); ctx.fill();
        if (k > 0.35) drawLocalRing(ctx, pr.x, pr.y, pxr * (0.008 + 0.03 * (k - 0.35)), 'rgba(255,150,70,' + (1 - k).toFixed(3) + ')', 0.36);
      } else if (ef.type === 'quake') {
        drawLocalRing(ctx, pr.x, pr.y, pxr * (0.007 + 0.032 * k), 'rgba(255,180,100,' + (0.8 * (1 - k)).toFixed(3) + ')', 0.34);
        drawLocalRing(ctx, pr.x, pr.y, pxr * (0.005 + 0.020 * k), 'rgba(255,230,170,' + (0.5 * (1 - k)).toFixed(3) + ')', 0.34);
      } else if (ef.type === 'bless' || ef.type === 'heal' || ef.type === 'birth') {
        ctx.globalCompositeOperation = 'lighter';
        drawLocalRing(ctx, pr.x, pr.y, pxr * (0.005 + 0.016 * k), 'rgba(' + cs + ',' + (0.85 * (1 - k)).toFixed(3) + ')', 0.36);
        var bg = ctx.createRadialGradient(pr.x, pr.y - pxr * 0.014, 0, pr.x, pr.y - pxr * 0.014, Math.max(3, pxr * 0.014));
        bg.addColorStop(0, 'rgba(' + cs + ',' + (0.32 * (1 - k)).toFixed(3) + ')'); bg.addColorStop(1, 'rgba(' + cs + ',0)');
        ctx.fillStyle = bg; ctx.beginPath(); ctx.arc(pr.x, pr.y - pxr * 0.014, Math.max(3, pxr * 0.014), 0, TAU); ctx.fill();
      } else if (ef.type === 'smoke' || ef.type === 'plague' || ef.type === 'volcano') {
        var nSm = 8;
        for (var sm = 0; sm < nSm; sm++) {
          var ph = (k + sm * 0.13) % 1, ang = sm * 1.7;
          var sx2 = pr.x + Math.cos(ang) * pxr * 0.010 * ph, sy2 = pr.y - pxr * 0.022 * ph;
          var srr = Math.max(2.5, pxr * (0.005 + ph * 0.010));
          var sg = ctx.createRadialGradient(sx2, sy2, 0, sx2, sy2, srr);
          sg.addColorStop(0, ef.type === 'volcano' ? 'rgba(255,110,46,' + (0.5 * (1 - ph)).toFixed(3) + ')' : 'rgba(120,110,104,' + (0.42 * (1 - ph)).toFixed(3) + ')');
          sg.addColorStop(1, 'rgba(70,66,62,0)');
          ctx.fillStyle = sg; ctx.beginPath(); ctx.arc(sx2, sy2, srr, 0, TAU); ctx.fill();
        }
      } else if (ef.type === 'blackhole' || ef.type === 'beast' || ef.type === 'battle' || ef.type === 'ring' || ef.type === 'descend') {
        ctx.globalCompositeOperation = 'lighter';
        drawLocalRing(ctx, pr.x, pr.y, pxr * (0.005 + 0.018 * k), 'rgba(' + cs + ',' + (0.8 * (1 - k)).toFixed(3) + ')', 0.36);
        if (ef.type === 'descend') {
          var dg = ctx.createLinearGradient(0, pr.y - pxr * 0.07, 0, pr.y);
          dg.addColorStop(0, 'rgba(255,236,170,0)'); dg.addColorStop(1, 'rgba(255,240,190,' + (0.11 * (1 - k)).toFixed(3) + ')');
          ctx.fillStyle = dg; ctx.beginPath(); ctx.moveTo(pr.x - pxr * 0.0015, pr.y - pxr * 0.06); ctx.lineTo(pr.x + pxr * 0.0015, pr.y - pxr * 0.06); ctx.lineTo(pr.x + pxr * 0.004, pr.y); ctx.lineTo(pr.x - pxr * 0.004, pr.y); ctx.closePath(); ctx.fill();
        }
      }
      ctx.restore();
    }
  }
  function drawLocalRing(ctx, x, y, rad, stroke, flat) {
    if (!(rad > 1)) return;
    ctx.save(); ctx.strokeStyle = stroke; ctx.lineWidth = Math.max(1.2, rad * 0.07);
    ctx.beginPath(); ctx.ellipse(x, y, rad, rad * (flat || 0.35), 0, 0, TAU); ctx.stroke(); ctx.restore();
  }

  /* ---------- 렌더 ---------- */
  R.render = function (st, view, time, dt) {
    if (!R.ok) return;
    R._st = st;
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
    if (R._localActive && R._localCam && R._localFrame) {
      var lcam = R._localCam;
      var nx = (x - R.w / 2) / lcam.f, ny = -(y - (R.h / 2 + (R.cyOff || 0))) / lcam.f;
      var dx = lcam.fx + lcam.rx * nx + lcam.ux * ny, dy = lcam.fy + lcam.ry * nx + lcam.uy * ny, dz = lcam.fz + lcam.rz * nx + lcam.uz * ny;
      var dl = Math.sqrt(dx * dx + dy * dy + dz * dz) || 1; dx /= dl; dy /= dl; dz /= dl;
      var ox = lcam.ex, oy = lcam.ey + 1, oz = lcam.ez;
      var bb = ox * dx + oy * dy + oz * dz, cc = ox * ox + oy * oy + oz * oz - 1;
      var disc = bb * bb - cc; if (disc <= 0) return null;
      var tt = -bb - Math.sqrt(disc);
      var hx = ox + dx * tt, hy = oy + dy * tt - 1, hz = oz + dz * tt;
      var ll0 = latLonOfLocal(R._localFrame, hx, hy, hz);
      return { lat: ll0.lat, lon: _wrapPi(ll0.lon) };
    }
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

  R.cityLayout = cityLayout;
  R.setView = function (v) { R._view = v; };
  R.setOffsetY = function (px) { R.cyOff = px || 0; };
  R._pb = PB;

  R.invalidateSurface = function () { R.cmap = null; R._fillKey = null; R._fillGeo = null; RM.sig = ''; RM.row = 0; RM.cm = null; };

  R.dispose = function () { R.ok = false; galSprites = {}; PB.geo = null; PB.img = null; R.cmap = null; };

  g.RC2D = R;
})(window);
