/* 창세록 : 은하의 신 — WebGL(Three.js) 렌더러 */
(function (g) {
  'use strict';
  var G = { ok: false, level: '', pickables: [], planetPicks: [] };
  var THREE = g.THREE;
  var P = {}; // 재사용 텍스처

  function llPos(lat, lon, r) {
    var cl = Math.cos(lat);
    return new THREE.Vector3(cl * Math.cos(lon) * r, Math.sin(lat) * r, -cl * Math.sin(lon) * r);
  }
  function posLL(v) {
    var n = v.clone().normalize();
    return { lat: Math.asin(U.clamp(n.y, -1, 1)), lon: Math.atan2(-n.z, n.x) };
  }
  G.llPos = llPos;

  /* ---------- 주민·신 아바타 텍스처 (스프라이트) ---------- */
  var LC = { person: {}, label: {}, bubble: {}, ring: null, smoke: null };
  var JOB_MARK = { farmer: '🌾', warrior: '⚔️', scholar: '📜', merchant: '💰', priest: '🙏', leader: '👑' };
  function personRadius(p, lat, lon) {
    var r = 1.0;
    if (!p || p.gas) return r + 0.005;
    try {
      var sd = SIM.sample(SIM.ensureSurface(p), lat, lon);
      if (sd && sd.h > p.sea) r += Math.min(0.06, (sd.h - p.sea) * 0.048);
    } catch (e) { }
    return r + 0.0016;
  }
  /* v11 대도시·인물 스케일 (rc2d.js와 동일한 식) */
  var CITY_RC_BASE = 0.030, CITY_RC_SIZE = 0.030, STORY_RC = 0.07, PERSON_H_RC = 0.075, HK_CITY = 0.86;
  function cityRcOf(size) { return CITY_RC_BASE + U.clamp(size === undefined ? 0.4 : size, 0.25, 1.25) * CITY_RC_SIZE; }
  function cityRcAt(st, p, lat, lon) {
    var best = 0.045, bd = 9;
    if (!p || !p.civs) return best;
    for (var i = 0; i < p.civs.length; i++) {
      var cv = SIM.civ(st, p.civs[i]);
      if (!cv || !cv.alive) continue;
      var cs = cv.cities || [];
      for (var k = 0; k < cs.length; k++) {
        var d = Math.sin(lat) * Math.sin(cs[k].lat) + Math.cos(lat) * Math.cos(cs[k].lat) * Math.cos(lon - cs[k].lon);
        var ang = Math.acos(U.clamp(d, -1, 1));
        if (ang < bd) { bd = ang; best = cityRcOf(cs[k].size); }
      }
    }
    return best;
  }
  function makeElevFn(n, east, south, rc, relC, surf, sea, safeCoast) {
    return function (u, v) {
      var curv = -0.5 * (u * u + v * v) * rc * rc; // 행성 곡률 보정
      if (!safeCoast) return curv;
      var tx = n.x + east.x * (u * rc) + south.x * (v * rc), ty = n.y + east.y * (u * rc) + south.y * (v * rc), tz = n.z + east.z * (u * rc) + south.z * (v * rc);
      var tl = Math.sqrt(tx * tx + ty * ty + tz * tz) || 1;
      var sd = SIM.sample(surf, Math.asin(U.clamp(ty / tl, -1, 1)), Math.atan2(-tz / tl, tx / tl));
      var e = (Math.max(0, sd.h - sea) - relC) * 0.048 * 0.88;
      return U.clamp(e, -0.0032, 0.0075) + curv;
    };
  }
  function figureTex(color, opts) {
    var key = color + '|' + (opts.avatar ? 'A' : (opts.leader ? 'L' : opts.job));
    if (LC.person[key]) return LC.person[key];
    var c = document.createElement('canvas'); c.width = 96; c.height = 144;
    var x = c.getContext('2d');
    var rgb = U.hexC(color || '#8fd8ff');
    var colS = rgb[0] + ',' + rgb[1] + ',' + rgb[2];
    var g0 = x.createRadialGradient(48, 84, 4, 48, 84, 46);
    g0.addColorStop(0, 'rgba(' + colS + ',0.55)');
    g0.addColorStop(1, 'rgba(' + colS + ',0)');
    x.fillStyle = g0; x.fillRect(0, 30, 96, 110);
    if (opts.avatar) {
      x.strokeStyle = 'rgba(255,230,150,0.95)'; x.lineWidth = 5;
      x.beginPath(); x.ellipse(48, 30, 27, 8, 0, 0, Math.PI * 2); x.stroke();
      x.fillStyle = 'rgba(255,236,160,0.75)';
      x.beginPath(); x.arc(48, 30, 22, 0, Math.PI * 2); x.fill();
      var gb = x.createLinearGradient(0, 44, 0, 140);
      gb.addColorStop(0, '#fff6d6'); gb.addColorStop(0.5, '#ffd98a'); gb.addColorStop(1, '#c8943e');
      x.fillStyle = gb;
    } else {
      x.fillStyle = opts.leader ? '#f5d27a' : ('rgb(' + colS + ')');
    }
    x.beginPath();
    x.moveTo(48, 42); x.quadraticCurveTo(74, 56, 72, 112); x.lineTo(24, 112); x.quadraticCurveTo(22, 56, 48, 42); x.closePath(); x.fill();
    x.fillStyle = opts.avatar ? 'rgba(255,250,230,0.9)' : 'rgba(255,255,255,0.22)';
    x.beginPath(); x.moveTo(30, 58); x.lineTo(66, 58); x.lineTo(74, 104); x.lineTo(22, 104); x.closePath(); x.fill();
    x.fillStyle = opts.avatar ? '#fff8e6' : '#f2c9a0';
    x.beginPath(); x.arc(48, 26, 17, 0, Math.PI * 2); x.fill();
    if (opts.leader) {
      x.fillStyle = '#ffd76a';
      x.beginPath(); x.moveTo(30, 18); x.lineTo(37, 5); x.lineTo(44, 15); x.lineTo(52, 3); x.lineTo(58, 15); x.lineTo(65, 5); x.lineTo(66, 18); x.closePath(); x.fill();
    } else if (opts.avatar) {
      x.fillStyle = 'rgba(255,250,220,0.95)';
      x.beginPath(); x.arc(48, 21, 19, Math.PI, 0); x.fill();
    } else {
      x.fillStyle = 'rgba(50,36,28,0.85)';
      x.beginPath(); x.arc(48, 22, 17, Math.PI, 0); x.fill();
    }
    x.fillStyle = opts.avatar ? '#ffe6a0' : 'rgba(30,34,52,0.9)';
    x.fillRect(34, 110, 10, 26); x.fillRect(52, 110, 10, 26);
    if (!opts.avatar) {
      var mark = opts.leader ? '👑' : JOB_MARK[opts.job];
      if (mark) { x.font = '22px sans-serif'; x.textAlign = 'center'; x.textBaseline = 'middle'; x.fillText(mark, 48, 86); }
    }
    var tex = new THREE.CanvasTexture(c);
    tex.minFilter = THREE.LinearFilter;
    LC.person[key] = tex;
    return tex;
  }
  function textSprite(text, color, bold) {
    var key = text + '|' + color + '|' + (bold ? 1 : 0);
    if (LC.label[key]) return LC.label[key];
    var fs = 26, c = document.createElement('canvas');
    var x = c.getContext('2d');
    x.font = (bold ? '700 ' : '600 ') + fs + 'px Pretendard, sans-serif';
    var w = Math.max(30, Math.ceil(x.measureText(text).width) + 22);
    c.width = w; c.height = fs + 14;
    x = c.getContext('2d');
    x.font = (bold ? '700 ' : '600 ') + fs + 'px Pretendard, sans-serif';
    x.textAlign = 'center'; x.textBaseline = 'middle';
    x.shadowColor = 'rgba(0,0,0,0.95)'; x.shadowBlur = 6;
    x.fillStyle = color || '#ffffff';
    x.fillText(text, w / 2, (fs + 14) / 2 + 1);
    var tex = new THREE.CanvasTexture(c); tex.minFilter = THREE.LinearFilter;
    LC.label[key] = { tex: tex, aspect: w / (fs + 14) };
    return LC.label[key];
  }
  function bubbleSprite(text, accent) {
    var key = text + '|' + (accent || '');
    if (LC.bubble[key]) return LC.bubble[key];
    var fs = 24, c = document.createElement('canvas');
    var x = c.getContext('2d');
    x.font = '600 ' + fs + 'px Pretendard, sans-serif';
    var tw = Math.ceil(x.measureText(text).width);
    var w = tw + 30, h = fs + 22;
    c.width = w; c.height = h + 8;
    x = c.getContext('2d');
    x.fillStyle = 'rgba(8,12,26,0.88)';
    x.strokeStyle = accent || 'rgba(233,197,131,0.85)'; x.lineWidth = 2.5;
    var r = 12;
    x.beginPath();
    x.moveTo(r, 1); x.lineTo(w - r, 1); x.quadraticCurveTo(w - 1, 1, w - 1, r);
    x.lineTo(w - 1, h - r); x.quadraticCurveTo(w - 1, h, w - r, h);
    x.lineTo(w / 2 + 7, h); x.lineTo(w / 2, h + 7); x.lineTo(w / 2 - 7, h);
    x.lineTo(r, h); x.quadraticCurveTo(1, h, 1, h - r); x.lineTo(1, r); x.quadraticCurveTo(1, 1, r, 1);
    x.closePath(); x.fill(); x.stroke();
    x.font = '600 ' + fs + 'px Pretendard, sans-serif';
    x.textAlign = 'center'; x.textBaseline = 'middle';
    x.fillStyle = '#f2f6ff';
    x.fillText(text, w / 2, h / 2 + 2);
    var tex = new THREE.CanvasTexture(c); tex.minFilter = THREE.LinearFilter;
    LC.bubble[key] = { tex: tex, aspect: w / (h + 8) };
    return LC.bubble[key];
  }
  function ringTexture() {
    if (LC.ring) return LC.ring;
    var c = document.createElement('canvas'); c.width = c.height = 128;
    var x = c.getContext('2d');
    x.strokeStyle = 'rgba(255,236,170,1)'; x.lineWidth = 9;
    x.beginPath(); x.arc(64, 64, 48, 0, Math.PI * 2); x.stroke();
    x.strokeStyle = 'rgba(255,236,170,0.35)'; x.lineWidth = 4;
    x.beginPath(); x.arc(64, 64, 60, 0, Math.PI * 2); x.stroke();
    var tex = new THREE.CanvasTexture(c); tex.minFilter = THREE.LinearFilter;
    LC.ring = tex;
    return tex;
  }
  function smokeTexture() {
    if (LC.smoke) return LC.smoke;
    var c = document.createElement('canvas'); c.width = c.height = 64;
    var x = c.getContext('2d');
    var g0 = x.createRadialGradient(32, 32, 2, 32, 32, 31);
    g0.addColorStop(0, 'rgba(120,110,104,0.85)');
    g0.addColorStop(0.55, 'rgba(70,62,58,0.45)');
    g0.addColorStop(1, 'rgba(40,34,32,0)');
    x.fillStyle = g0; x.fillRect(0, 0, 64, 64);
    var tex = new THREE.CanvasTexture(c); tex.minFilter = THREE.LinearFilter;
    LC.smoke = tex;
    return tex;
  }

  /* ---------- 절차적 텍스처 ---------- */
  function dotTex() {
    if (P.dot) return P.dot;
    var c = document.createElement('canvas'); c.width = c.height = 64;
    var x = c.getContext('2d');
    var gr = x.createRadialGradient(32, 32, 0, 32, 32, 32);
    gr.addColorStop(0, 'rgba(255,255,255,1)');
    gr.addColorStop(0.25, 'rgba(255,255,255,0.75)');
    gr.addColorStop(0.6, 'rgba(255,255,255,0.18)');
    gr.addColorStop(1, 'rgba(255,255,255,0)');
    x.fillStyle = gr; x.fillRect(0, 0, 64, 64);
    P.dot = new THREE.CanvasTexture(c);
    return P.dot;
  }
  function glowTex() {
    if (P.glow) return P.glow;
    var c = document.createElement('canvas'); c.width = c.height = 128;
    var x = c.getContext('2d');
    var gr = x.createRadialGradient(64, 64, 0, 64, 64, 64);
    gr.addColorStop(0, 'rgba(255,255,255,1)');
    gr.addColorStop(0.12, 'rgba(255,255,255,0.85)');
    gr.addColorStop(0.35, 'rgba(255,255,255,0.25)');
    gr.addColorStop(0.7, 'rgba(255,255,255,0.05)');
    gr.addColorStop(1, 'rgba(255,255,255,0)');
    x.fillStyle = gr; x.fillRect(0, 0, 128, 128);
    P.glow = new THREE.CanvasTexture(c);
    return P.glow;
  }
  function cloudTex() {
    if (P.cloud) return P.cloud;
    var w = 256, h = 128, c = document.createElement('canvas');
    c.width = w; c.height = h;
    var x = c.getContext('2d'), img = x.createImageData(w, h);
    for (var y = 0; y < h; y++) {
      var lat = (0.5 - (y + 0.5) / h) * Math.PI;
      for (var xx = 0; xx < w; xx++) {
        var lon = ((xx + 0.5) / w) * U.TAU - Math.PI;
        var cl = Math.cos(lat);
        var sx = cl * Math.cos(lon), sy = Math.sin(lat), sz = cl * Math.sin(lon);
        var n = U.fbm3(sx * 2.6 + 11, sy * 2.6 + 4, sz * 2.6 + 7, 4, 0.55);
        var a = U.sat((n - 0.42) * 3.4);
        a = a * a * 255;
        var i = (y * w + xx) * 4;
        img.data[i] = 255; img.data[i + 1] = 255; img.data[i + 2] = 255; img.data[i + 3] = a;
      }
    }
    x.putImageData(img, 0, 0);
    P.cloud = new THREE.CanvasTexture(c);
    return P.cloud;
  }
  function labelTex2(text, sub, color, subColor) {
    var c = document.createElement('canvas');
    var pad = 8, fs = 34, fss = 24;
    var x0 = c.getContext('2d');
    x0.font = '600 ' + fs + 'px Pretendard, sans-serif';
    var w = Math.ceil(x0.measureText(text).width);
    x0.font = '600 ' + fss + 'px Pretendard, sans-serif';
    w = Math.max(w, Math.ceil(x0.measureText(sub).width)) + pad * 2;
    c.width = w; c.height = fs + fss + pad * 2 + 6;
    x0 = c.getContext('2d');
    x0.textAlign = 'center';
    x0.textBaseline = 'middle';
    x0.shadowColor = 'rgba(0,0,0,0.85)'; x0.shadowBlur = 8;
    x0.font = '600 ' + fs + 'px Pretendard, sans-serif';
    x0.fillStyle = color || 'rgba(235,244,255,0.92)';
    x0.fillText(text, c.width / 2, pad + fs / 2);
    x0.font = '600 ' + fss + 'px Pretendard, sans-serif';
    x0.fillStyle = subColor || 'rgba(255,214,140,0.9)';
    x0.fillText(sub, c.width / 2, pad + fs + 4 + fss / 2);
    return { tex: new THREE.CanvasTexture(c), aspect: c.width / c.height };
  }

  function labelTex(text, color) {
    var c = document.createElement('canvas');
    var pad = 8, fs = 34;
    var x0 = c.getContext('2d');
    x0.font = '600 ' + fs + 'px Pretendard, sans-serif';
    var w = Math.ceil(x0.measureText(text).width) + pad * 2;
    c.width = w; c.height = fs + pad * 2;
    x0 = c.getContext('2d');
    x0.font = '600 ' + fs + 'px Pretendard, sans-serif';
    x0.textBaseline = 'middle'; x0.textAlign = 'center';
    x0.shadowColor = 'rgba(0,0,0,0.85)'; x0.shadowBlur = 8;
    x0.fillStyle = color || 'rgba(235,244,255,0.92)';
    x0.fillText(text, c.width / 2, c.height / 2);
    var t = new THREE.CanvasTexture(c);
    return { tex: t, aspect: c.width / c.height };
  }

  /* ---------- 초기화 ---------- */
  G.init = function (canvas) {
    if (!THREE) return false;
    try {
      var r = new THREE.WebGLRenderer({ canvas: canvas, antialias: true, alpha: false, powerPreference: 'high-performance' });
      if (!r.getContext()) return false;
      r.setClearColor(0x03040c, 1);
      r.setPixelRatio(Math.min(2, g.devicePixelRatio || 1));
      G.renderer = r;
      G.scene = new THREE.Scene();
      G.camera = new THREE.PerspectiveCamera(52, 1, 0.01, 4000);
      G.camera.position.set(0, 0, 10);
      G.root = new THREE.Group(); G.scene.add(G.root);
      G.uni = new THREE.Group(); G.root.add(G.uni);
      G.gal = new THREE.Group(); G.root.add(G.gal);
      G.pl = new THREE.Group(); G.root.add(G.pl);
      G.fx = new THREE.Group(); G.pl.add(G.fx);
      G.sysG = new THREE.Group(); G.root.add(G.sysG); G.sysG.visible = false;
      G.bg = new THREE.Group(); G.root.add(G.bg);
      buildStarfield();
      buildFarGalaxies();
      G.clock = { t: 0 };
      G.ok = true;
      return true;
    } catch (e) {
      G.ok = false;
      return false;
    }
  };

  function buildStarfield() {
    var n = 2400, pos = new Float32Array(n * 3), col = new Float32Array(n * 3);
    var rng = U.mulberry32(12345);
    for (var i = 0; i < n; i++) {
      var u = rng() * 2 - 1, th = rng() * U.TAU, r = 420 + rng() * 700;
      var s = Math.sqrt(1 - u * u);
      pos[i * 3] = Math.cos(th) * s * r;
      pos[i * 3 + 1] = u * r;
      pos[i * 3 + 2] = Math.sin(th) * s * r;
      var tint = rng();
      var c = tint < 0.15 ? [1, 0.85, 0.7] : (tint < 0.4 ? [0.75, 0.86, 1] : [1, 1, 1]);
      var b = 0.35 + rng() * 0.65;
      col[i * 3] = c[0] * b; col[i * 3 + 1] = c[1] * b; col[i * 3 + 2] = c[2] * b;
    }
    var geo = new THREE.BufferGeometry();
    geo.setAttribute('position', new THREE.BufferAttribute(pos, 3));
    geo.setAttribute('color', new THREE.BufferAttribute(col, 3));
    var mat = new THREE.PointsMaterial({ size: 2.4, map: dotTex(), vertexColors: true, transparent: true, depthWrite: false, blending: THREE.AdditiveBlending, sizeAttenuation: false });
    G.stars = new THREE.Points(geo, mat);
    G.bg.add(G.stars);
  }

  function buildFarGalaxies() {
    var n = 260, pos = new Float32Array(n * 3), col = new Float32Array(n * 3);
    var rng = U.mulberry32(777);
    for (var i = 0; i < n; i++) {
      var u = rng() * 2 - 1, th = rng() * U.TAU, r = 60 + rng() * 260;
      var s = Math.sqrt(1 - u * u);
      pos[i * 3] = Math.cos(th) * s * r;
      pos[i * 3 + 1] = u * r * 0.8;
      pos[i * 3 + 2] = Math.sin(th) * s * r;
      var w = rng();
      var c = w < 0.3 ? [0.75, 0.82, 1] : (w < 0.6 ? [1, 0.9, 0.75] : [0.95, 0.8, 1]);
      var b = 0.12 + rng() * 0.35;
      col[i * 3] = c[0] * b; col[i * 3 + 1] = c[1] * b; col[i * 3 + 2] = c[2] * b;
    }
    var geo = new THREE.BufferGeometry();
    geo.setAttribute('position', new THREE.BufferAttribute(pos, 3));
    geo.setAttribute('color', new THREE.BufferAttribute(col, 3));
    var mat = new THREE.PointsMaterial({ size: 7, map: glowTex(), vertexColors: true, transparent: true, depthWrite: false, blending: THREE.AdditiveBlending, sizeAttenuation: false, opacity: 0.55 });
    G.farGal = new THREE.Points(geo, mat);
    G.bg.add(G.farGal);
  }

  /* ---------- 은하 파티클 ---------- */
  var galCache = {};
  function galaxyCloud(gal, fresh) {
    var key = gal.id + (fresh ? 'v' : 'u');
    if (!fresh && galCache[key]) return galCache[key];
    var rng = U.mulberry32(gal.seed || 7);
    var n = 2400, pos = new Float32Array(n * 3), col = new Float32Array(n * 3);
    var base = new THREE.Color();
    var hue = (gal.hue || 220) / 360;
    for (var i = 0; i < n; i++) {
      var p = null;
      var t = gal.type;
      if (t === 'elliptical') {
        var g1 = (rng() + rng() + rng() - 1.5) * 0.55, g2 = (rng() + rng() + rng() - 1.5) * 0.55, g3 = (rng() + rng() + rng() - 1.5) * 0.4;
        p = { x: g1, y: g3, z: g2 };
      } else if (t === 'ring') {
        var a = rng() * U.TAU, rr = 0.6 + Math.pow(rng(), 2) * 0.32;
        p = { x: Math.cos(a) * rr, y: (rng() - 0.5) * 0.06, z: Math.sin(a) * rr };
      } else if (t === 'irregular' || t === 'dwarf') {
        var rr2 = Math.pow(rng(), 0.6) * (t === 'dwarf' ? 0.5 : 0.92);
        var a2 = rng() * U.TAU;
        p = { x: Math.cos(a2) * rr2 * 1.1, y: (rng() - 0.5) * 0.3 * (1 - rr2 * 0.5), z: Math.sin(a2) * rr2 };
      } else {
        var arms = t === 'grand' ? 4 : (t === 'nebula' ? 3 : 2);
        var arm = i % arms;
        var rad = 0.06 + Math.pow(rng(), 0.62) * 0.94;
        var ang = (arm / arms) * U.TAU + rad * (t === 'quasar' ? 3.0 : 2.5) + (rng() - 0.5) * (0.9 * (1 - rad) + 0.22);
        var spread = (rng() + rng() - 1) * (0.03 + rad * 0.09);
        p = {
          x: Math.cos(ang) * rad + spread, y: (rng() - 0.5) * (0.026 + rad * 0.05) + spread * 0.4,
          z: Math.sin(ang) * rad + spread
        };
        if (t === 'barred' && rad < 0.34) {
          p.x = (rng() - 0.5) * 0.62; p.z = (rng() - 0.5) * 0.11; p.y = (rng() - 0.5) * 0.05;
        }
      }
      pos[i * 3] = p.x * gal.radius * 1.0;
      pos[i * 3 + 1] = p.y * gal.radius;
      pos[i * 3 + 2] = p.z * gal.radius;
      var rn = Math.min(1, Math.sqrt(p.x * p.x + p.z * p.z) / gal.radius);
      var h2 = hue + (rng() - 0.5) * 0.08 + rn * 0.06;
      base.setHSL((h2 + 1) % 1, 0.7 - rn * 0.25, 0.45 + rn * 0.18);
      if (rn < 0.16) base.setHSL(0.11, 0.55, 0.72);
      else if (Math.pow(rng(), 6) > 0.985) base.setHSL(0.58, 0.2, 0.95);
      col[i * 3] = base.r; col[i * 3 + 1] = base.g; col[i * 3 + 2] = base.b;
    }
    var geo = new THREE.BufferGeometry();
    geo.setAttribute('position', new THREE.BufferAttribute(pos, 3));
    geo.setAttribute('color', new THREE.BufferAttribute(col, 3));
    var mat = new THREE.PointsMaterial({ size: 0.085, map: dotTex(), vertexColors: true, transparent: true, opacity: 0.92, depthWrite: false, blending: THREE.AdditiveBlending, sizeAttenuation: true });
    var pts = new THREE.Points(geo, mat);
    pts.name = 'cloud';
    var grp = new THREE.Group();
    grp.add(pts);
    // 중심광
    var coreCol = gal.core === 'gold' ? '#ffd9a0' : (gal.core === 'blue' ? '#bcd8ff' : (gal.core === 'white' ? '#ffffff' : '#ffe6c0'));
    var sp = new THREE.Sprite(new THREE.SpriteMaterial({ map: glowTex(), color: new THREE.Color(coreCol), transparent: true, blending: THREE.AdditiveBlending, depthWrite: false, opacity: 0.9 }));
    sp.scale.setScalar(0.55 * gal.radius);
    grp.add(sp);
    if (gal.type === 'quasar') {
      var disk = new THREE.Mesh(new THREE.TorusGeometry(0.16 * gal.radius, 0.012, 8, 48),
        new THREE.MeshBasicMaterial({ color: 0xffb070, transparent: true, opacity: 0.85, blending: THREE.AdditiveBlending }));
      disk.rotation.x = Math.PI / 2.2;
      grp.add(disk);
      var jet = new THREE.Mesh(new THREE.CylinderGeometry(0.012, 0.06, 0.9, 10, 1, true),
        new THREE.MeshBasicMaterial({ color: 0xa0d8ff, transparent: true, opacity: 0.5, blending: THREE.AdditiveBlending, side: THREE.DoubleSide }));
      jet.position.y = 0.45; grp.add(jet);
      var jet2 = jet.clone(); jet2.position.y = -0.45; grp.add(jet2);
    }
    galCache[key] = grp;
    return grp;
  }

  /* ---------- 우주 뷰 ---------- */
  G.buildUniverse = function (st) {
    while (G.uni.children.length) G.uni.remove(G.uni.children[0]);
    G.pickables = [];
    G.labels = G.labels || [];
    G.labels.length = 0;
    st.galaxies.forEach(function (gal) {
      var grp = galaxyCloud(gal);
      grp.position.set(gal.x, gal.y, gal.z);
      grp.rotation.set(gal.tilt * 0.5, gal.rot, 0);
      grp.userData.gal = gal; grp.userData.spin = gal.spin;
      G.uni.add(grp);
      var nCiv = 0;
      gal.systems.forEach(function (sy) { sy.planets.forEach(function (pp) { pp.civs.forEach(function (cid) { var cc = SIM.civ(st, cid); if (cc && cc.alive) nCiv++; }); }); });
      var lb = nCiv ? labelTex2(gal.name, '문명 ' + nCiv, 'rgba(220,236,255,0.9)', 'rgba(255,214,140,0.92)')
                    : labelTex(gal.name, 'rgba(220,236,255,0.9)');
      var s = new THREE.Sprite(new THREE.SpriteMaterial({ map: lb.tex, transparent: true, depthWrite: false, depthTest: false, opacity: 0.92, sizeAttenuation: false }));
      s.scale.set(0.052 * lb.aspect, 0.052, 1);
      s.position.set(gal.x, gal.y - gal.radius * 0.55 - 0.25, gal.z);
      G.uni.add(s);
      G.labels.push({ obj: s, gal: gal, baseY: s.position.y });
      // 픽 프록시
      G.pickables.push({ kind: 'galaxy', id: gal.id, obj: grp, r: gal.radius * 1.15 });
    });
    // 문명 비콘: 각 은하의 대표 문명으로 바로 이동하는 마커
    G._civBeacons = [];
    st.galaxies.forEach(function (gal) {
      var top = null;
      gal.systems.forEach(function (sy) { sy.planets.forEach(function (pp) { pp.civs.forEach(function (cid) { var cc = SIM.civ(st, cid); if (cc && cc.alive && (!top || cc.pop > top.pop)) top = cc; }); }); });
      if (!top) return;
      var sp = new THREE.Sprite(new THREE.SpriteMaterial({ map: glowTex(), color: new THREE.Color(top.color || '#ffd27a'), transparent: true, blending: THREE.AdditiveBlending, depthWrite: false, depthTest: false, opacity: 0.95 }));
      sp.scale.setScalar(gal.radius * 0.24);
      sp.position.set(gal.x + gal.radius * 0.62, gal.y + gal.radius * 0.42, gal.z);
      G.uni.add(sp);
      G._civBeacons.push({ galId: gal.id, civId: top.id, sprite: sp });
    });
    G.level = 'universe';
    G.pl.visible = false; G.gal.visible = false; G.uni.visible = true;
    if (G.sysG) G.sysG.visible = false;
  };

  /* ---------- 은하(항성계) 뷰 ---------- */
  G.buildGalaxy = function (st, gal) {
    while (G.gal.children.length) { var c = G.gal.children.pop(); disposeTree(c); }
    G.pickables = [];
    G._galMarks = [];
    G._galHudLabels = [];
    G.shipGroup = null;
    var SC_G = 2.4 / gal.radius;
    G.galScale = SC_G;
    var scale = 1;
    var grp = galaxyCloud(gal, true);
    grp.traverse(function(o){ if(o.isPoints) { o.material.size = 0.020; o.material.opacity = 0.85; } });
    grp.position.set(0, 0, 0);
    grp.rotation.set(gal.tilt * 0.5, 0, 0);
    grp.scale.setScalar(2.9 / gal.radius);
    G.gal.add(grp);
    G.galCloud = grp;
    gal.systems.forEach(function (sys) {
      var sp = new THREE.Sprite(new THREE.SpriteMaterial({ map: glowTex(), color: new THREE.Color(sys.starColor), transparent: true, blending: THREE.AdditiveBlending, depthWrite: false, opacity: 0.95 }));
      var sz = 0.10 + (sys.starTemp || 0.7) * 0.10;
      sp.scale.setScalar(sz);
      sp.position.set(sys.x * SC_G, sys.y * SC_G, sys.z * SC_G);
      G.gal.add(sp);
      // 궤도
      var orbK = sys.orbitK || 0.22;
      sys.planets.forEach(function (p, i) {
        var orb = new THREE.Mesh(new THREE.RingGeometry(p.orbitR * orbK * 0.96, p.orbitR * orbK + 0.003, 48),
          new THREE.MeshBasicMaterial({ color: 0x8fb4ff, transparent: true, opacity: 0.16, side: THREE.DoubleSide, depthWrite: false, blending: THREE.AdditiveBlending }));
        orb.rotation.x = Math.PI / 2 + p.incl;
        orb.position.copy(sp.position);
        G.gal.add(orb);
        var pm = new THREE.Mesh(new THREE.SphereGeometry(0.020 + p.radius * 0.014, 12, 10),
          new THREE.MeshBasicMaterial({ color: new THREE.Color((DATA.TYPE_BY_ID[p.typeId] || {}).layers ? DATA.TYPE_BY_ID[p.typeId].layers[5] : '#9ab') }));
        if (p.earth) pm.material.color.set(0x5fb4ff);
        G.gal.add(pm);
        p._mesh = pm; p._orb = orb; p._orbK = orbK;
        p._topCivId = 0;
        var top0 = null;
        for (var ci0 = 0; ci0 < p.civs.length; ci0++) { var cc0 = SIM.civ(st, p.civs[ci0]); if (cc0 && cc0.alive && (!top0 || cc0.pop > top0.pop)) top0 = cc0; }
        if (top0) {
          p._topCivId = top0.id;
          var mk = new THREE.Sprite(new THREE.SpriteMaterial({ map: glowTex(), color: new THREE.Color(top0.color || '#ffd27a'), transparent: true, blending: THREE.AdditiveBlending, depthWrite: false, opacity: 0.95 }));
          mk.scale.setScalar(0.08);
          G.gal.add(mk);
          G._galMarks.push({ civId: top0.id, planetId: p.id, sprite: mk, p: p });
          G.pickables.push({ kind: 'civ', id: top0.id, obj: mk, r: 0.06 });
          // v12: 행성 옆에 문명 시대 + 카르다쉬프 배지
          var er0 = U.eraOf(top0), kd0 = U.kard(st, top0);
          var bt0 = labelTex(er0.icon + ' ' + er0.name + ' · ' + (kd0 ? kd0.badge : ''), 'rgba(255,226,170,0.95)');
          var bs0 = new THREE.Sprite(new THREE.SpriteMaterial({ map: bt0.tex, transparent: true, depthWrite: false, depthTest: false, opacity: 0.95, sizeAttenuation: false }));
          bs0.scale.set(0.019 * Math.min(1.6, bt0.aspect * 0.42), 0.019, 1);
          bs0.position.set(pm.position.x + 0.055, pm.position.y + 0.045, pm.position.z);
          bs0.userData = { planetId: p.id, off: 0.045 };
          G.gal.add(bs0);
          G._galHudLabels.push(bs0);
        }
        G.pickables.push({ kind: 'planet', id: p.id, obj: pm, r: 0.05 });
      });
      G.pickables.push({ kind: 'system', id: sys.id, obj: sp, r: sz * 1.3 });
      if (sys.sol) {
        var hl = new THREE.Sprite(new THREE.SpriteMaterial({ map: glowTex(), color: 0xffd27a, transparent: true, blending: THREE.AdditiveBlending, depthWrite: false, opacity: 0.5 }));
        hl.scale.setScalar(sz * 3.4);
        hl.position.copy(sp.position);
        G.gal.add(hl);
      }
      var topSysCiv = null;
      sys.planets.forEach(function (pp0) { pp0.civs.forEach(function (cid0) { var cc0e = SIM.civ(st, cid0); if (cc0e && cc0e.alive && (!topSysCiv || cc0e.pop > topSysCiv.pop)) topSysCiv = cc0e; }); });
      var subSys = '';
      if (topSysCiv) { var erG = U.eraOf(topSysCiv), kdG = U.kard(st, topSysCiv); subSys = erG.icon + ' ' + erG.name + ' · ' + (kdG ? kdG.badge : '') + ' · 문명 ' + sys.planets.reduce(function (a, pp1) { return a + pp1.civs.length; }, 0); }
      var lb = sys.sol ? labelTex2('☀ 태양계', '우리 태양계 · 행성 8개', '#ffe6a8', '#9fe4ff') : (subSys ? labelTex2(sys.name, subSys, 'rgba(200,220,255,0.86)', 'rgba(255,222,160,0.95)') : labelTex(sys.name, 'rgba(200,220,255,0.8)'));
      var ls = new THREE.Sprite(new THREE.SpriteMaterial({ map: lb.tex, transparent: true, depthWrite: false, depthTest: false, opacity: sys.sol ? 0.95 : 0.82, sizeAttenuation: false }));
      ls.scale.set((sys.sol ? 0.036 : 0.026) * lb.aspect, sys.sol ? 0.036 : 0.026, 1);
      ls.position.set(sys.x * SC_G, sys.y * SC_G - (sys.sol ? 0.24 : 0.18), sys.z * SC_G);
      G.gal.add(ls);
      G._galHudLabels.push(ls);
    });
    G.level = 'galaxy';
    G.galGalaxy = gal;
    G.pl.visible = false; G.uni.visible = false; G.gal.visible = true;
    if (G.sysG) G.sysG.visible = false;
  };

  /* ---------- 행성 뷰 ---------- */
  function planetMaterial(t, surf, sunDir, p) {
    var palHex = (p && p.earth) ? DATA.EARTH_PALETTE : (t.layers || DATA.PLANET_TYPES[0].layers);
    var pal = palHex.map(function (h) { return new THREE.Color(h); });
    while (pal.length < 10) pal.push(pal[pal.length - 1]);
    var mat = new THREE.ShaderMaterial({
      uniforms: {
        uH: { value: surf.tex },
        uSun: { value: sunDir },
        uSea: { value: p ? p.sea : t.sea },
        uDisp: { value: t.gas ? 0.0 : 0.048 },
        uDispK: { value: 1.0 },
        uTime: { value: 0 },
        uAtmo: { value: new THREE.Color(t.atmo || '#7fb4ff') },
        uGas: { value: t.gas ? 1 : 0 },
        uZoom: { value: 8.0 },
        uEarth: { value: p && p.earth ? 1 : 0 },
        uSpot: { value: p && p.spot ? 1 : 0 },
        uTerrOn: { value: 0 },
        uTerrA: { value: 0.55 },
        uTerr: { value: null },
        uP0: { value: pal[0] }, uP1: { value: pal[1] }, uP2: { value: pal[2] }, uP3: { value: pal[3] },
        uP4: { value: pal[4] }, uP5: { value: pal[5] }, uP6: { value: pal[6] }, uP7: { value: pal[7] },
        uP8: { value: pal[8] }, uP9: { value: pal[9] }
      },
      vertexShader: [
        'uniform sampler2D uH; uniform float uSea; uniform float uDisp; uniform float uDispK;',
        'varying vec2 vUv; varying vec3 vN; varying vec3 vP;',
        'void main(){',
        ' vUv = uv;',
        ' float h = texture2D(uH, vec2(uv.x, 1.0-uv.y)).r;',
        ' float hh = max(h, uSea);',
        ' vec3 p = position + normal * ((hh-uSea) * uDisp * uDispK);',
        ' vN = normalize(normalMatrix * normal);',
        ' vP = normalize(position);',
        ' gl_Position = projectionMatrix * modelViewMatrix * vec4(p,1.0);',
        '}'
      ].join('\n'),
      fragmentShader: [
        'uniform sampler2D uH; uniform sampler2D uTerr; uniform vec3 uSun; uniform float uSea; uniform float uTime; uniform float uGas;',
        'uniform vec3 uAtmo;',
        'uniform vec3 uP0,uP1,uP2,uP3,uP4,uP5,uP6,uP7,uP8,uP9;',
        'uniform float uZoom; uniform float uEarth; uniform float uSpot; uniform float uTerrOn; uniform float uTerrA;',
        'varying vec2 vUv; varying vec3 vN; varying vec3 vP;',
        'float h21(vec2 p){ p = fract(p * vec2(123.34, 456.21)); p += dot(p, p + 45.32); return fract(p.x * p.y); }',
        'float vn(vec2 p){ vec2 i = floor(p), f = fract(p); f = f * f * (3.0 - 2.0 * f);',
        '  float a = h21(i), b = h21(i + vec2(1.0, 0.0)), c = h21(i + vec2(0.0, 1.0)), d = h21(i + vec2(1.0, 1.0));',
        '  return mix(mix(a, b, f.x), mix(c, d, f.x), f.y); }',
        'vec3 ramp(float t){',
        '  t = clamp(t,0.0,1.0);',
        '  float s = t*9.0; int i = int(floor(s)); float f = fract(s);',
        '  vec3 a = uP0; vec3 b = uP1;',
        '  if(i==1){a=uP1;b=uP2;} else if(i==2){a=uP2;b=uP3;} else if(i==3){a=uP3;b=uP4;}',
        '  else if(i==4){a=uP4;b=uP5;} else if(i==5){a=uP5;b=uP6;} else if(i==6){a=uP6;b=uP7;}',
        '  else if(i==7){a=uP7;b=uP8;} else if(i==8){a=uP8;b=uP9;}',
        '  return mix(a,b,f);',
        '}',
        'void main(){',
        '  float detC = clamp((3.0 - uZoom) / 1.6, 0.0, 1.0); detC = detC * detC * (3.0 - 2.0 * detC);',
        '  float fine = clamp((2.0 - uZoom) / 0.45, 0.0, 1.0); fine = fine * fine * (3.0 - 2.0 * fine);',
        '  vec4 tex = texture2D(uH, vec2(vUv.x, 1.0-vUv.y));',
        '  float h = clamp(tex.r + (vn(vUv*vec2(700.0,350.0)) - 0.5)*0.006*fine + (vn(vUv*vec2(1800.0,900.0)) - 0.5)*0.003*fine, 0.0, 1.0);',
        '  float veg = tex.g; float lights = tex.b;',
        '  float sea = uSea;',
        '  vec3 col;',
        '  if(uGas > 0.5){',
        '    float by = (vUv.y-0.5)*34.0 + sin(vUv.x*8.0)*0.55 + (h-0.5)*7.0;',
        '    float band = sin(by) * 0.5 + 0.5;',
        '    float band2 = sin(by*2.6 + 1.3) * 0.5 + 0.5;',
        '    col = mix(uP1, uP4, band);',
        '    col = mix(col, uP2, smoothstep(0.5, 0.88, band2) * 0.55);',
        '    col = mix(col, uP6, smoothstep(0.62, 0.95, band) * 0.38);',
        '    if (uSpot > 0.5) {',
        '      float sdx = abs(vUv.x - 0.64); sdx = min(sdx, 1.0 - sdx);',
        '      float sdy = vUv.y - 0.40;',
        '      float sr = sqrt((sdx/0.032)*(sdx/0.032) + (sdy/0.018)*(sdy/0.018));',
        '      float sp = smoothstep(1.05, 0.45, sr);',
        '      col = mix(col, vec3(0.93, 0.84, 0.72), smoothstep(1.35, 0.95, sr) * (1.0 - sp) * 0.25);',
        '      col = mix(col, vec3(0.78, 0.30, 0.17), sp * 0.88);',
        '    }',
        '  } else {',
        '    float t = (h - sea) / max(0.001, 1.0-sea);',
        '    if(h < sea){ t = h/sea*0.30; } else { t = 0.30 + pow(t, 0.45)*0.70; }',
        '    col = ramp(t);',
        '    if (uEarth > 0.5) {',
        '      if (h < sea) {',
        '        float dpt = clamp((sea - h) / max(0.001, sea), 0.0, 1.0);',
        '        col = mix(uP2, uP0, pow(dpt, 0.55));',
        '      } else {',
        '        float mm = clamp((h - sea) / max(0.001, 1.0 - sea), 0.0, 1.0);',
        '        float veg2 = clamp(veg + (vn(vUv*vec2(220.0,110.0)) - 0.5)*0.12*fine + (vn(vUv*vec2(900.0,450.0)) - 0.5)*0.06*fine, 0.0, 1.0);',
        '        float mm2 = clamp(mm + (vn(vUv*vec2(260.0,130.0)) - 0.5)*0.10*fine + (vn(vUv*vec2(1000.0,500.0)) - 0.5)*0.05*fine, 0.0, 1.0);',
        '        float dry = 1.0 - smoothstep(0.08, 0.50, veg2);',
        '        col = mix(uP4, uP5, smoothstep(0.18, 0.85, veg2));',
        '        col = mix(col, col * (0.90 + 0.20*vn(vUv*vec2(1500.0,750.0))), fine);',
        '        col = mix(col, uP3, dry * 0.50);',
        '        col = mix(col, uP7, smoothstep(0.52, 0.76, mm2) * 0.78);',
        '        col = mix(col, uP8, smoothstep(0.72, 0.86, mm2));',
        '        col = mix(col, uP9, smoothstep(0.88, 0.97, mm2));',
        '      }',
        '    }',
        '  }',
        '  if (uEarth > 0.5) {',
        '    float latN = (vUv.y - 0.5) * 3.14159265;',
        '    float nI = vn(vUv * vec2(64.0, 32.0));',
        '    float ice = smoothstep(1.10, 1.28, abs(latN) + (nI - 0.5) * 0.12);',
        '    col = mix(col, vec3(0.84, 0.91, 1.0), ice * 0.95);',
        '  }',
        '  if (fine > 0.002) {',
        '    float mE = clamp((h - sea) / max(0.001, 1.0 - sea), 0.0, 1.0);',
        '    float wm = 1.0 - smoothstep(sea - 0.004, sea + 0.008, h);',
        '    if (uEarth > 0.5 && sea > 0.001) {',
        '      float nb = vn(vUv*vec2(900.0,450.0));',
        '      float beach = (1.0 - smoothstep(0.004, 0.020 + (nb - 0.5)*0.014, h - sea)) * step(sea, h);',
        '      col = mix(col, vec3(0.86, 0.79, 0.58), beach * 0.78 * fine);',
        '      float cf = 1.0 - smoothstep(0.0, 0.006 + nb*0.005, sea - h);',
        '      float foam = clamp((cf * (0.55 + 0.75*vn(vUv*vec2(1500.0,750.0))) - 0.45) / 0.3, 0.0, 1.0) * wm;',
        '      col = mix(col, vec3(0.92, 0.96, 1.0), foam * 0.55 * fine);',
        '      float cnd = mE * 30.0 + vn(vUv*vec2(200.0,100.0))*0.35;',
        '      float cfr = abs(cnd - floor(cnd + 0.5));',
        '      float cln = 1.0 - smoothstep(0.0, 0.05, cfr);',
        '      col *= 1.0 - cln * 0.13 * fine * (1.0 - wm);',
        '    }',
        '    float wv = sin(vUv.x*940.0 + vUv.y*700.0 + vn(vUv*vec2(500.0,250.0))*11.0 + uTime*1.3)*0.5 + sin(vUv.y*820.0 - vUv.x*300.0 + vn(vUv*vec2(800.0,400.0))*13.0 - uTime*1.9)*0.5;',
        '    col += vec3(0.22, 0.32, 0.42) * smoothstep(0.62, 0.99, wv + vn(vUv*vec2(900.0,450.0))*0.45) * 0.48 * wm * fine;',
        '  }',
        '  if (uTerrOn > 0.5) {',
        '    vec4 tt = texture2D(uTerr, vec2(vUv.x, 1.0 - vUv.y));',
        '    if (tt.a > 0.01) {',
        '      float hatch = 0.975 + 0.05 * vn(vUv * vec2(52.0, 26.0));',
        '      col = mix(col, tt.rgb * hatch, tt.a * uTerrA);',
        '    }',
        '  }',
        '  vec3 N = normalize(vN);',
        '  // 미세 기복 음영',
        '  float e = 0.0045;',
        '  float hL = texture2D(uH, vec2(vUv.x-e, 1.0-vUv.y)).r;',
        '  float hR = texture2D(uH, vec2(vUv.x+e, 1.0-vUv.y)).r;',
        '  float hD = texture2D(uH, vec2(vUv.x, 1.0-vUv.y-e)).r;',
        '  float hU = texture2D(uH, vec2(vUv.x, 1.0-vUv.y+e)).r;',
        '  float rel = 1.0 - smoothstep(sea, sea+0.03, h);',
        '  vec3 tx = normalize(cross(vec3(0.0,1.0,0.0), normalize(vP)) + vec3(0.0001));',
        '  vec3 ty = normalize(cross(normalize(vP), tx));',
        '  N = normalize(N + (tx*(hL-hR) + ty*(hD-hU)) * (uEarth > 0.5 ? 0.5 : 5.0) * (1.0-rel));',
        '  float det = detC;',
        '  if (det > 0.002) {',
        '    float landm = smoothstep(sea - 0.004, sea + 0.03, h);',
        '    vec2 qd = vUv * vec2(760.0, 380.0);',
        '    float n1 = vn(qd);',
        '    float n2 = vn(qd * 3.1);',
        '    col *= 1.0 + ((n1 - 0.5) * 0.14 + (n2 - 0.5) * 0.08) * fine * landm;',
        '    vec2 qdS = vUv * vec2(150.0, 75.0);',
        '    float gx = vn(qdS + vec2(0.7, 0.0)) - vn(qdS - vec2(0.7, 0.0));',
        '    float gy = vn(qdS + vec2(0.0, 0.7)) - vn(qdS - vec2(0.0, 0.7));',
        '    vec3 tx2 = normalize(cross(vec3(0.0, 1.0, 0.0), normalize(vP)) + vec3(0.0001));',
        '    vec3 ty2 = normalize(cross(normalize(vP), tx2));',
        '    N = normalize(N + (tx2 * gx + ty2 * gy) * 0.5 * fine * landm);',
        '    float waterm = 1.0 - smoothstep(sea - 0.004, sea + 0.008, h);',
        '    col = mix(col, col * (1.0 + (vn(vUv * vec2(2400.0, 1200.0)) - 0.5) * 0.20), waterm * det);',
        '  }',
        '  vec3 L = normalize(uSun);',
        '  float ndl = max(dot(N, L), 0.0);',
        '  float rim = pow(1.0 - max(dot(normalize(vP), N), 0.0), 3.0);',
        '  vec3 lit = col * (0.15 + 0.86 * pow(ndl, 0.80)) * (1.0 - 0.05 * fine);',
        '  lit += uAtmo * rim * 0.26 * (0.3 + ndl);',
        '  lit += uAtmo * pow(ndl, 4.0) * 0.06;',
        '  if (det > 0.002) {',
        '    float waterm2 = 1.0 - smoothstep(sea - 0.004, sea + 0.006, h);',
        '    vec3 Vv = normalize(vec3(0.0, 0.0, 1.0));',
        '    float spec = pow(max(dot(reflect(-L, N), Vv), 0.0), 22.0);',
        '    lit += vec3(0.62, 0.82, 1.0) * spec * waterm2 * det * 0.55;',
        '  }',
        '  float night = pow(1.0 - ndl, 1.6);',
        '  lit += vec3(1.0, 0.80, 0.42) * min(lights, 0.75) * night * 1.5;',
        '  gl_FragColor = vec4(lit, 1.0);',
        '}'
      ].join('\n')
    });
    return mat;
  }

  function atmoMaterial(color) {
    return new THREE.ShaderMaterial({
      uniforms: { uColor: { value: new THREE.Color(color) }, uSun: { value: new THREE.Vector3(1, 0.3, 0.7) } },
      vertexShader: 'varying vec3 vP; void main(){ vP = normalize(position); gl_Position = projectionMatrix * modelViewMatrix * vec4(position,1.0); }',
      fragmentShader: [
        'uniform vec3 uColor; varying vec3 vP;',
        'void main(){',
        ' float f = pow(1.0 - abs(dot(normalize(vP), vec3(0.0,0.0,1.0))), 3.4);',
        ' gl_FragColor = vec4(uColor * f * 1.2, f * 0.75);',
        '}'
      ].join('\n'),
      transparent: true, blending: THREE.AdditiveBlending, depthWrite: false, side: THREE.BackSide
    });
  }

  /* ---------- 고리 셰이더(매의 띠) ---------- */
  function ringMaterial(inner, outer, colorA, colorB, op) {
    return new THREE.ShaderMaterial({
      uniforms: {
        uInner: { value: inner }, uOuter: { value: outer },
        uC1: { value: new THREE.Color(colorA) }, uC2: { value: new THREE.Color(colorB) },
        uOp: { value: op === undefined ? 0.9 : op }
      },
      vertexShader: 'varying vec3 vPos; void main(){ vPos = position; gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0); }',
      fragmentShader: [
        'uniform float uInner; uniform float uOuter; uniform vec3 uC1; uniform vec3 uC2; uniform float uOp;',
        'varying vec3 vPos;',
        'void main(){',
        '  float r = length(vPos.xy);',
        '  float t = clamp((r - uInner) / max(0.0001, uOuter - uInner), 0.0, 1.0);',
        '  float b1 = sin(t * 46.0 + sin(t * 21.0) * 1.4) * 0.5 + 0.5;',
        '  float b2 = sin(t * 97.0 + 1.3) * 0.5 + 0.5;',
        '  float a = (0.42 + 0.58 * b1) * (0.74 + 0.26 * b2);',
        '  float gap = 1.0 - smoothstep(0.0, 0.045, abs(t - 0.63)) * 0.88;',
        '  a *= gap;',
        '  a = clamp(a * 1.55, 0.0, 1.0);',
        '  a *= smoothstep(0.0, 0.05, t) * (1.0 - smoothstep(0.95, 1.0, t));',
        '  vec3 col = mix(uC1, uC2, b1 * 0.65 + t * 0.35);',
        '  gl_FragColor = vec4(col, a * uOp);',
        '}'
      ].join('\n'),
      transparent: true, depthWrite: false, side: THREE.DoubleSide
    });
  }

  function flareTex() {
    if (P.flare) return P.flare;
    var c = document.createElement('canvas'); c.width = c.height = 128;
    var x = c.getContext('2d');
    x.translate(64, 64);
    var gr = x.createRadialGradient(0, 0, 0, 0, 0, 62);
    gr.addColorStop(0, 'rgba(255,255,255,1)'); gr.addColorStop(0.22, 'rgba(255,226,160,0.9)');
    gr.addColorStop(0.55, 'rgba(255,140,60,0.35)'); gr.addColorStop(1, 'rgba(255,100,40,0)');
    x.fillStyle = gr;
    for (var i = 0; i < 14; i++) {
      x.save(); x.rotate(i * Math.PI / 7 + (i % 2) * 0.17);
      x.beginPath(); x.moveTo(0, 0);
      x.quadraticCurveTo(14, 20, 0, 42 + (i % 3) * 9);
      x.quadraticCurveTo(-14, 20, 0, 0); x.fill();
      x.restore();
    }
    P.flare = new THREE.CanvasTexture(c);
    return P.flare;
  }

  function sunTexture() {
    if (P.sun) return P.sun;
    var w = 256, h = 128, c = document.createElement('canvas'); c.width = w; c.height = h;
    var x = c.getContext('2d'), img = x.createImageData(w, h);
    for (var y = 0; y < h; y++) {
      for (var xx = 0; xx < w; xx++) {
        var lat = (0.5 - (y + 0.5) / h) * Math.PI, lon = ((xx + 0.5) / w) * U.TAU - Math.PI;
        var cl = Math.cos(lat), sx = cl * Math.cos(lon), sy = Math.sin(lat), sz = cl * Math.sin(lon);
        var n = U.fbm3(sx * 5 + 3, sy * 5 + 7, sz * 5 + 1, 4, 0.55);
        var n2 = U.fbm3(sx * 14 + 11, sy * 14 + 2, sz * 14 + 5, 3, 0.5);
        var b = 0.72 + n * 0.42 + (n2 - 0.5) * 0.3;
        var spot = U.sat((0.42 - n) * 3.5);
        var o = (y * w + xx) * 4;
        img.data[o] = U.clamp(255 * b, 0, 255);
        img.data[o + 1] = U.clamp(190 * b * (0.82 + n * 0.3) - spot * 40, 0, 255);
        img.data[o + 2] = U.clamp(70 * b * (0.7 + n * 0.4) - spot * 30, 0, 255);
        img.data[o + 3] = 255;
      }
    }
    x.putImageData(img, 0, 0);
    P.sun = new THREE.CanvasTexture(c);
    return P.sun;
  }

  var sysTexCache = {};
  function planetTex3D(typeId, isEarth) {
    var key = typeId + (isEarth ? '_e' : '');
    if (sysTexCache[key]) return sysTexCache[key];
    var w = 256, h = 128, c = document.createElement('canvas'); c.width = w; c.height = h;
    var x = c.getContext('2d');
    var t = DATA.TYPE_BY_ID[typeId] || DATA.PLANET_TYPES[0];
    var pal = (isEarth ? DATA.EARTH_PALETTE : t.layers).map(U.hexC);
    if (isEarth) {
      for (var yy = 0; yy < h; yy++) {
        var la = (0.5 - (yy + 0.5) / h) * Math.PI;
        for (var xx = 0; xx < w; xx++) {
          var lo = ((xx + 0.5) / w) * U.TAU - Math.PI;
          var m = SIM.earthMaskAt ? SIM.earthMaskAt(la, lo) : 0;
          var v = SIM.earthVAt ? SIM.earthVAt(la, lo) : 0.5;
          var col;
          if (m > 0.5) {
            col = U.mixC(pal[4], pal[5], U.sat(v * 1.1));
            if (v < 0.25) col = U.mixC(pal[3], pal[4], U.sat(v * 2.2));
            if (Math.abs(la) > 1.1) col = U.mixC(col, pal[9], U.sat((Math.abs(la) - 1.1) * 5));
          } else {
            col = U.mixC(pal[1], pal[2], U.sat(1 - (0.5 - m) * 2.4));
          }
          x.fillStyle = U.rgb(col); x.fillRect(xx, yy, 1, 1);
        }
      }
    } else if (t.gas) {
      for (var y = 0; y < h; y++) {
        var lat = (0.5 - (y + 0.5) / h);
        var band = Math.sin(lat * 34 + Math.sin(lat * 11) * 1.5) * 0.5 + 0.5;
        var col2 = U.mixC(pal[1], pal[4], band * 0.8 + 0.1);
        col2 = U.mixC(col2, pal[6], U.sat((band - 0.62) * 2) * 0.5);
        x.fillStyle = U.rgb(col2); x.fillRect(0, y, w, 1);
      }
      if (typeId === 'jupiter') {
        x.save(); x.translate(w * 0.64, h * 0.60); x.scale(1, 0.5);
        var gr = x.createRadialGradient(0, 0, 1, 0, 0, 26);
        gr.addColorStop(0, 'rgba(190,70,40,0.95)'); gr.addColorStop(0.55, 'rgba(200,110,70,0.65)'); gr.addColorStop(1, 'rgba(200,110,70,0)');
        x.fillStyle = gr; x.fillRect(-26, -26, 52, 52); x.restore();
      }
    } else {
      var rng = U.mulberry32((typeId.length * 7919 + 13) | 0);
      for (var y2 = 0; y2 < h; y2++) {
        for (var x2 = 0; x2 < w; x2++) {
          var la2 = (0.5 - (y2 + 0.5) / h) * Math.PI, lo2 = ((x2 + 0.5) / w) * U.TAU - Math.PI;
          var cl2 = Math.cos(la2);
          var nn = U.fbm3(cl2 * Math.cos(lo2) * 4 + 1, Math.sin(la2) * 4 + 3, cl2 * Math.sin(lo2) * 4 + 5, 4, 0.55);
          var col3 = U.mixC(pal[3], pal[6], nn);
          if (typeId === 'mars' && Math.abs(la2) > 1.25) col3 = U.mixC(col3, [240, 235, 225], 0.75);
          if (typeId === 'venus') col3 = U.mixC(pal[3], pal[6], U.sat(nn * 0.6 + 0.4));
          x.fillStyle = U.rgb(col3); x.fillRect(x2, y2, 1, 1);
        }
      }
      // 크레이터 몇 개
      if (typeId === 'mercury') {
        for (var k = 0; k < 26; k++) {
          var cx2 = rng() * w, cy2 = rng() * h, cr = 2 + rng() * 6;
          var g2 = x.createRadialGradient(cx2, cy2, 0, cx2, cy2, cr);
          g2.addColorStop(0, 'rgba(40,42,48,0.55)'); g2.addColorStop(0.7, 'rgba(120,124,132,0.3)'); g2.addColorStop(1, 'rgba(120,124,132,0)');
          x.fillStyle = g2; x.beginPath(); x.arc(cx2, cy2, cr, 0, U.TAU); x.fill();
        }
      }
    }
    var tex = new THREE.CanvasTexture(c);
    sysTexCache[key] = tex;
    return tex;
  }

  /* ---------- 행성 뷰 ---------- */
  G.buildPlanet = function (st, p) {
    while (G.pl.children.length) { var c = G.pl.children.pop(); if (c !== G.fx) disposeTree(c); }
    G.pickables = [];
    G.lifePool = {}; G._lifePicks = []; G.lifeList = [];
    G.selRing3D = null; G.civRing3D = null; G.avGrp = null;
    G.surfGroup = new THREE.Group();
    G.pl.add(G.surfGroup);
    G.lifeGrp = new THREE.Group();
    G.surfGroup.add(G.lifeGrp);
    G.fx = new THREE.Group();
    G.surfGroup.add(G.fx);
    G.terrTex = null; G.terrBorders = null; G.terrBorderPts = null; G.terrLabels = null; G.terrCaps = null; G.terrVer = -1;
    G.cityFx3 = {}; G.cityList = []; G._civSig = null;
    var surf = SIM.ensureSurface(p);
    uploadSurface(surf, true);
    var t = DATA.TYPE_BY_ID[p.typeId] || DATA.PLANET_TYPES[0];
    var sunDir = new THREE.Vector3(0.74, 0.34, 0.58).normalize();
    var geo = new THREE.SphereGeometry(1, 384, 240);
    var mat = planetMaterial(t, surf, sunDir, p);
    var globe = new THREE.Mesh(geo, mat);
    globe.userData.globe = true;
    G.surfGroup.add(globe);
    G.globe = globe; G.globeMat = mat; G.surf = surf; G.planet = p;
    // 바다 반짝임용 보조 (대기)
    var atmo = new THREE.Mesh(new THREE.SphereGeometry(1.045, 48, 32), atmoMaterial(t.atmo || '#7fb4ff'));
    G.pl.add(atmo); G.atmo = atmo;
    // 구름
    if (!t.gas && p.typeId !== 'barren' && p.typeId !== 'lava') {
      var cl = new THREE.Mesh(new THREE.SphereGeometry(1.022, 64, 40),
        new THREE.MeshBasicMaterial({ map: cloudTex(), transparent: true, opacity: p.earth ? 0.24 : 0.13 + (t.cloud || 0.5) * 0.16, depthWrite: false, color: 0xffffff }));
      G.surfGroup.add(cl); G.clouds = cl;
    } else G.clouds = null;
    // 고리 (입체 띠 고리 — 토성 등)
    if (p.ring) {
      var rIn = p.ringInner || 1.42, rOut = p.ringOuter || 2.1;
      var rm = (p.gas && !p.ringFaint) ? ringMaterial(rIn, rOut, 0xdcc493, 0xfff3d6, 0.95) :
        (p.ringFaint ? ringMaterial(rIn, rOut, 0x9fd8e8, 0xd8f4ff, 0.32) : ringMaterial(rIn, rOut, 0xbfc8dc, 0xe8f0ff, 0.55));
      var ring = new THREE.Mesh(new THREE.RingGeometry(rIn, rOut, 128, 1), rm);
      ring.rotation.x = Math.PI / 2 - (p.ringTilt || 0.35);
      G.pl.add(ring);
    }
    // 위성 + 달 궤도선
    G.moons = [];
    (p.moons || []).forEach(function (m) {
      var mm = new THREE.Mesh(new THREE.SphereGeometry(m.r, 20, 14), new THREE.MeshStandardMaterial({ color: new THREE.Color(m.color || '#cfd6e0'), roughness: 0.95, metalness: 0 }));
      G.pl.add(mm); G.moons.push({ mesh: mm, data: m });
      var mr = Math.max(1.25, m.dist * 0.62);
      var oring = new THREE.Mesh(new THREE.RingGeometry(mr - 0.003, mr + 0.003, 96, 1),
        new THREE.MeshBasicMaterial({ color: 0x9fc4ff, transparent: true, opacity: 0.18, side: THREE.DoubleSide, depthWrite: false, blending: THREE.AdditiveBlending }));
      oring.rotation.x = Math.PI / 2 - 0.30;
      G.pl.add(oring);
      G.moons[G.moons.length - 1].ring = oring;
    });
    // 먼곳의 태양 (빛나는 별)
    var sunSp = new THREE.Sprite(new THREE.SpriteMaterial({ map: glowTex(), color: 0xffdca0, transparent: true, blending: THREE.AdditiveBlending, depthWrite: false, depthTest: false, opacity: 0.95 }));
    sunSp.scale.setScalar(12);
    sunSp.position.copy(sunDir).multiplyScalar(70);
    G.pl.add(sunSp);
    G.amb = new THREE.AmbientLight(0x9fb4dc, 0.58);
    G.pl.add(G.amb);
    var dl = new THREE.DirectionalLight(0xfff2e0, 1.15);
    dl.position.copy(sunDir).multiplyScalar(10);
    G.pl.add(dl); G.sunLight = dl;
    G.pickables.push({ kind: 'globe', id: p.id, obj: globe, r: 1.05 });
    rebuildCities(st, p);
    // 영토 표시
    G.planetBaseDist = 6;
    if (G.w && G.h) {
      var ff = (G.h / 2) / Math.tan(52 * Math.PI / 360);
      var Rt = Math.min(G.w, G.h) * 0.345;
      G.planetBaseDist = Math.sqrt(1 + (ff / Rt) * (ff / Rt));
    }
    if (p.terr && p.terr._land) {
      G.globeMat.uniforms.uTerrOn.value = 1;
      uploadTerritoryTex(st, p);
      G.globeMat.uniforms.uTerr.value = G.terrTex;
      G.terrVer = p.terr.version;
      rebuildTerrDecor(st, p);
    }
    G.level = 'planet';
    G.pl.visible = true; G.uni.visible = false; G.gal.visible = false;
    if (G.sysG) G.sysG.visible = false;
  };

  /* ---------- 영토 텍스처·국경선·수도·국명 ---------- */
  function uploadTerritoryTex(st, p) {
    var T = p.terr; if (!T) return;
    var W = T.w, H = T.h;
    if (!G.terrData || G.terrData.length !== W * H * 4) G.terrData = new Uint8Array(W * H * 4);
    var d = G.terrData, cols = {};
    var W2 = W, H2 = H;
    function ownerAt(x, y) {
      if (y < 0 || y >= H2) return -1;
      return T.owner[y * W2 + (((x % W2) + W2) % W2)];
    }
    for (var i = 0; i < T.owner.length; i++) {
      var o = T.owner[i], o4 = i * 4;
      if (!o) { d[o4 + 3] = 0; continue; }
      var c = cols[o];
      if (c === undefined) {
        var civ = SIM.civ(st, o);
        c = civ && civ.alive ? U.hexC(civ.color || '#8fd8ff') : [0, 0, 0];
        cols[o] = c;
      }
      var x = i % W2, y = (i / W2) | 0;
      var edge = (ownerAt(x + 1, y) !== o) || (ownerAt(x - 1, y) !== o) || (ownerAt(x, y + 1) !== o) || (ownerAt(x, y - 1) !== o);
      if (edge) {
        // 국경 띠: 색을 밝게 올려 뚜렷하게
        d[o4] = Math.min(255, c[0] * 0.22 + 40);
        d[o4 + 1] = Math.min(255, c[1] * 0.22 + 40);
        d[o4 + 2] = Math.min(255, c[2] * 0.22 + 46);
      } else {
        d[o4] = c[0]; d[o4 + 1] = c[1]; d[o4 + 2] = c[2];
      }
      d[o4 + 3] = 255;
    }
    if (!G.terrTex) {
      G.terrTex = new THREE.DataTexture(d, W, H, THREE.RGBAFormat);
      G.terrTex.minFilter = THREE.LinearFilter;
      G.terrTex.magFilter = THREE.LinearFilter;
      G.terrTex.wrapS = THREE.RepeatWrapping;
      G.terrTex.wrapT = THREE.ClampToEdgeWrapping;
    }
    G.terrTex.needsUpdate = true;
    if (G.globeMat) {
      G.globeMat.uniforms.uTerr.value = G.terrTex;
      G.globeMat.uniforms.uTerrOn.value = 1;
    }
  }

  function buildBorders(st, p) {
    var T = p.terr; if (!T || !T._land) return;
    var pos = [], col = [], W = T.w, H = T.h, cols = {};
    function colorOf(o) {
      var c = cols[o];
      if (!c) {
        var civ = SIM.civ(st, o);
        var rgb = civ && civ.alive ? U.hexC(civ.color || '#8fd8ff') : [200, 200, 200];
        c = [Math.min(255, rgb[0] * 0.35 + 170), Math.min(255, rgb[1] * 0.35 + 170), Math.min(255, rgb[2] * 0.35 + 170)];
        cols[o] = c;
      }
      return c;
    }
    function seg(lat1, lon1, lat2, lon2, c) {
      var a = llPos(lat1, lon1, 1.0065), b = llPos(lat2, lon2, 1.0065);
      pos.push(a.x, a.y, a.z, b.x, b.y, b.z);
      col.push(c[0] / 255, c[1] / 255, c[2] / 255, c[0] / 255, c[1] / 255, c[2] / 255);
    }
    for (var y = 0; y < H; y++) {
      var latT = (0.5 - y / H) * Math.PI, latB = (0.5 - (y + 1) / H) * Math.PI;
      for (var x = 0; x < W; x++) {
        var i = y * W + x, o = T.owner[i]; if (!o) continue;
        var c = colorOf(o);
        var ir = y * W + ((x + 1) % W);
        if (T._land[ir] && T.owner[ir] !== o) {
          var lonR = ((x + 1) / W) * U.TAU - Math.PI;
          seg(latT, lonR, latB, lonR, c);
        }
        if (y < H - 1) {
          var idn = (y + 1) * W + x;
          if (T._land[idn] && T.owner[idn] !== o) {
            var lonL = (x / W) * U.TAU - Math.PI, lonRR = ((x + 1) / W) * U.TAU - Math.PI;
            seg(latB, lonL, latB, lonRR, c);
          }
        }
      }
    }
    if (G.terrBorders) { G.surfGroup.remove(G.terrBorders); G.terrBorders.geometry.dispose(); G.terrBorders.material.dispose(); G.terrBorders = null; }
    if (!pos.length) return;
    var geo = new THREE.BufferGeometry();
    geo.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
    geo.setAttribute('color', new THREE.Float32BufferAttribute(col, 3));
    var mat = new THREE.LineBasicMaterial({ vertexColors: true, transparent: true, opacity: 0.95 });
    G.terrBorders = new THREE.LineSegments(geo, mat);
    G.surfGroup.add(G.terrBorders);
    // 국경을 점으로 한 번 더 찍어 두껍게 보이게
    if (G.terrBorderPts) { G.surfGroup.remove(G.terrBorderPts); G.terrBorderPts.geometry.dispose(); G.terrBorderPts.material.dispose(); }
    var pgeo = new THREE.BufferGeometry();
    pgeo.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
    pgeo.setAttribute('color', new THREE.Float32BufferAttribute(col, 3));
    var pmat = new THREE.PointsMaterial({ size: 0.0075, map: glowTex(), vertexColors: true, transparent: true, opacity: 0.9, depthWrite: false, blending: THREE.AdditiveBlending, sizeAttenuation: true });
    G.terrBorderPts = new THREE.Points(pgeo, pmat);
    G.surfGroup.add(G.terrBorderPts);
  }

  function starTexture() {
    if (P.star) return P.star;
    var c = document.createElement('canvas'); c.width = c.height = 64;
    var x = c.getContext('2d'); x.translate(32, 32);
    var g = x.createRadialGradient(0, 0, 0, 0, 0, 30);
    g.addColorStop(0, 'rgba(255,255,255,1)'); g.addColorStop(0.3, 'rgba(255,255,255,0.55)'); g.addColorStop(1, 'rgba(255,255,255,0)');
    x.fillStyle = g; x.beginPath(); x.arc(0, 0, 30, 0, U.TAU); x.fill();
    x.fillStyle = 'rgba(255,255,255,0.98)';
    x.beginPath();
    for (var i = 0; i < 8; i++) {
      var a = i * Math.PI / 4, rr = (i % 2 === 0) ? 26 : 8;
      if (i === 0) x.moveTo(Math.cos(a) * rr, Math.sin(a) * rr); else x.lineTo(Math.cos(a) * rr, Math.sin(a) * rr);
    }
    x.closePath(); x.fill();
    P.star = new THREE.CanvasTexture(c);
    return P.star;
  }

  function rebuildTerrDecor(st, p) {
    buildBorders(st, p);
    // 수뇌 별표
    if (G.terrCaps) { G.surfGroup.remove(G.terrCaps); G.terrCaps.geometry.dispose(); G.terrCaps.material.dispose(); G.terrCaps = null; }
    if (G.terrLabels) { G.terrLabels.forEach(function (s) { G.surfGroup.remove(s); if (s.material.map) s.material.map.dispose(); s.material.dispose(); }); }
    G.terrLabels = [];
    var T = p.terr; if (!T || !T._land) return;
    var stats = SIM.territoryStats(st, p);
    var cpos = [], ccol = [];
    for (var i = 0; i < stats.length; i++) {
      var c = stats[i].civ;
      var cv = llPos(c.homeLat, c.homeLon, 1.03);
      cpos.push(cv.x, cv.y, cv.z);
      var rgb = U.hexC(c.color || '#8fd8ff');
      ccol.push(Math.min(255, rgb[0] * 0.45 + 150) / 255, Math.min(255, rgb[1] * 0.45 + 150) / 255, Math.min(255, rgb[2] * 0.45 + 150) / 255);
      var cen = T.centroid[c.id];
      if (!cen) continue;
      var lb = labelTex2(c.name, U.eraOf(c).icon + ' ' + U.eraOf(c).name + ' · ' + (U.kard(st, c) ? U.kard(st, c).badge : '') + ' · 영토 ' + stats[i].share.toFixed(1) + '%', '#ffffff', lightHex(c.color || '#8fd8ff'));
      var sp = new THREE.Sprite(new THREE.SpriteMaterial({ map: lb.tex, transparent: true, depthWrite: false, depthTest: true, opacity: 0.96, sizeAttenuation: true }));
      sp.position.copy(llPos(cen.lat, cen.lon, 1.075));
      sp.userData = { aspect: lb.aspect, civId: c.id };
      G.surfGroup.add(sp);
      G.terrLabels.push(sp);
    }
    if (cpos.length) {
      var g2 = new THREE.BufferGeometry();
      g2.setAttribute('position', new THREE.Float32BufferAttribute(cpos, 3));
      g2.setAttribute('color', new THREE.Float32BufferAttribute(ccol, 3));
      var m2 = new THREE.PointsMaterial({ size: 0.085, map: starTexture(), vertexColors: true, transparent: true, depthWrite: false, blending: THREE.AdditiveBlending, sizeAttenuation: true });
      G.terrCaps = new THREE.Points(g2, m2);
      G.surfGroup.add(G.terrCaps);
    }
  }
  function lightHex(h) {
    var c = U.hexC(h);
    return 'rgb(' + Math.min(255, c[0] * 0.5 + 140 | 0) + ',' + Math.min(255, c[1] * 0.5 + 140 | 0) + ',' + Math.min(255, c[2] * 0.5 + 140 | 0) + ')';
  }

  /* ---------- 항성계 뷰 ---------- */
  G.buildSystem = function (st, sys, gal) {
    while (G.sysG.children.length) { var c0 = G.sysG.children.pop(); disposeTree(c0); }
    G.pickables = [];
    var root = G.sysG;
    G.sys = sys; G.sysGal = gal;
    root.add(new THREE.PointLight(0xfff2d8, 2.6, 0, 1));
    root.add(new THREE.AmbientLight(0x8899cc, 0.8));
    // 태양
    var SR = 0.62;
    var sun = new THREE.Mesh(new THREE.SphereGeometry(SR, 48, 32), new THREE.MeshBasicMaterial({ map: sunTexture(), color: 0xffffff }));
    root.add(sun); G.sunMesh = sun;
    var corona = new THREE.Sprite(new THREE.SpriteMaterial({ map: glowTex(), color: 0xffc45a, transparent: true, blending: THREE.AdditiveBlending, depthWrite: false, opacity: 0.95 }));
    corona.scale.setScalar(SR * 6.0); root.add(corona);
    var corona2 = new THREE.Sprite(new THREE.SpriteMaterial({ map: glowTex(), color: 0xff8a3a, transparent: true, blending: THREE.AdditiveBlending, depthWrite: false, opacity: 0.5 }));
    corona2.scale.setScalar(SR * 11); root.add(corona2);
    // 플레어(홍염)
    G.flares = [];
    for (var fi = 0; fi < 8; fi++) {
      var fl = new THREE.Sprite(new THREE.SpriteMaterial({ map: flareTex(), color: [0xffd27a, 0xff9a4a, 0xffe9b0][fi % 3], transparent: true, blending: THREE.AdditiveBlending, depthWrite: false, opacity: 0.8 }));
      fl.userData = { a: fi * 0.82 + 0.3, sp: 0.22 + (fi % 3) * 0.14, ph: fi * 1.7, elev: 0.25 + (fi % 2) * 0.45 };
      root.add(fl); G.flares.push(fl);
    }
    // 행성들 + 궤도
    G.sysPlanets = [];
    sys.planets.forEach(function (p) {
      var pts = [], N = 128;
      for (var k = 0; k <= N; k++) {
        var a = k / N * U.TAU;
        pts.push(new THREE.Vector3(Math.cos(a) * p.orbitR, Math.sin(a) * p.orbitR * Math.sin(p.incl) * 0.7, Math.sin(a) * p.orbitR));
      }
      var og = new THREE.BufferGeometry().setFromPoints(pts);
      var ol = new THREE.Line(og, new THREE.LineBasicMaterial({ color: p.earth ? 0x9fd8ff : 0x7d9bd8, transparent: true, opacity: p.earth ? 0.55 : 0.28 }));
      root.add(ol);
      var R3 = p.radius * 0.20;
      var mesh = new THREE.Mesh(new THREE.SphereGeometry(R3, 40, 28), new THREE.MeshStandardMaterial({ map: planetTex3D(p.typeId, p.earth), roughness: 0.92, metalness: 0 }));
      root.add(mesh);
      if (p.ring) {
        var ri = p.ringInner * R3, ro = p.ringOuter * R3;
        var rm = (p.gas && !p.ringFaint) ? ringMaterial(ri, ro, 0xdcc493, 0xfff3d6, 0.95) :
          (p.ringFaint ? ringMaterial(ri, ro, 0x9fd8e8, 0xd8f4ff, 0.32) : ringMaterial(ri, ro, 0xbfc8dc, 0xe8f0ff, 0.55));
        var ring = new THREE.Mesh(new THREE.RingGeometry(ri, ro, 96, 1), rm);
        ring.rotation.x = Math.PI / 2 - (p.ringTilt || 0.35);
        mesh.add(ring);
      }
      var moons = [];
      (p.moons || []).forEach(function (m) {
        var mm = new THREE.Mesh(new THREE.SphereGeometry(Math.max(0.028, m.r * R3 * 1.5), 12, 10), new THREE.MeshStandardMaterial({ color: new THREE.Color(m.color || '#cfd6e0'), roughness: 1 }));
        root.add(mm);
        moons.push({ mesh: mm, data: m });
      });
      var topS = null;
      for (var tsi = 0; tsi < p.civs.length; tsi++) { var ctsi = SIM.civ(st, p.civs[tsi]); if (ctsi && ctsi.alive && (!topS || ctsi.pop > topS.pop)) topS = ctsi; }
      var subS = '';
      if (topS) { var erP = U.eraOf(topS), kdP = U.kard(st, topS); subS = erP.icon + ' ' + erP.name + ' · ' + (kdP ? kdP.badge : ''); }
      var lb = subS ? labelTex2(p.name, subS, p.earth ? '#bfe8ff' : '#e8f0ff', 'rgba(255,222,160,0.95)') : labelTex(p.name, p.earth ? '#bfe8ff' : '#e8f0ff');
      var ls = new THREE.Sprite(new THREE.SpriteMaterial({ map: lb.tex, transparent: true, depthWrite: false, depthTest: true, opacity: 0.92, sizeAttenuation: true }));
      ls.userData = { aspect: lb.aspect };
      root.add(ls);
      G.sysPlanets.push({ p: p, mesh: mesh, orbit: ol, moons: moons, label: ls, R3: R3 });
      G.pickables.push({ kind: 'planet', id: p.id, obj: mesh, r: Math.max(0.16, R3 * 2.0) });
    });
    G.level = 'system';
    G.pl.visible = false; G.uni.visible = false; G.gal.visible = false; G.sysG.visible = true;
  };

  function SW_H(surf) { return surf.w * surf.h; }

  function uploadSurface(surf, force) {
    var n = surf.w * surf.h;
    if (!surf.data) surf.data = new Uint8Array(n * 4);
    var d = surf.data, hh = surf.hgt, vv = surf.v, ll = surf.light;
    for (var i = 0; i < n; i++) {
      d[i * 4] = (hh[i] * 255) | 0;
      d[i * 4 + 1] = (vv[i] * 255) | 0;
      d[i * 4 + 2] = ll[i];
      d[i * 4 + 3] = 255;
    }
    if (!surf.tex) {
      surf.tex = new THREE.DataTexture(d, surf.w, surf.h, THREE.RGBAFormat);
      surf.tex.minFilter = THREE.LinearFilter;
      surf.tex.magFilter = THREE.LinearFilter;
      surf.tex.wrapS = THREE.RepeatWrapping;
      surf.tex.needsUpdate = true;
    } else { surf.tex.needsUpdate = true; }
  }
  G.uploadSurface = uploadSurface;

  function clearPts(key) {
    var o = G[key];
    if (!o) return;
    if (o.parent) o.parent.remove(o);
    o.geometry.dispose();
    o.material.dispose();
    G[key] = null;
  }

  function ptsMaterial(size, color) {
    return new THREE.PointsMaterial({
      size: size, map: glowTex(), vertexColors: true, transparent: true,
      depthWrite: false, blending: THREE.AdditiveBlending, sizeAttenuation: true
    });
  }

  function rebuildCities(st, p) {
    clearPts('cityPts'); clearPts('cityDots'); clearPts('naturePts');
    var pos = [], col = [];
    var dotPos = [], dotCol = [];
    for (var i = 0; i < p.civs.length; i++) {
      var civ = SIM.civ(st, p.civs[i]);
      if (!civ || !civ.alive) continue;
      var c3 = U.hexC(civ.color || '#8fd8ff');
      for (var k = 0; k < civ.cities.length; k++) {
        var ct = civ.cities[k];
        var v = llPos(ct.lat, ct.lon, 1.012);
        pos.push(v.x, v.y, v.z);
        var b = 0.65 + ct.size * 0.5;
        col.push(c3[0] / 255 * b, c3[1] / 255 * b, c3[2] / 255 * b);
        // 도시 건물 군집: 조금씩 흩어진 작은 불빛
        var rng = U.mulberry32(((ct.lat * 99991 + ct.lon * 7717) | 0) ^ 0x2545);
        var nb = 6 + Math.round(ct.size * 10);
        if (p.earth) nb = 3 + Math.round(ct.size * 4);
        for (var n = 0; n < nb; n++) {
          var dl = ct.lat + (rng() - 0.5) * (0.006 + ct.size * 0.010);
          var dn = ct.lon + (rng() - 0.5) * (0.008 + ct.size * 0.014) / Math.max(0.2, Math.cos(ct.lat));
          var dv = llPos(dl, dn, 1.012);
          dotPos.push(dv.x, dv.y, dv.z);
          var lb = 0.55 + rng() * 0.65;
          if (p.earth) lb *= 0.55;
          dotCol.push(1 * lb, 0.86 * lb, 0.55 * lb);
        }
      }
    }
    if (pos.length) {
      var geo = new THREE.BufferGeometry();
      geo.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
      geo.setAttribute('color', new THREE.Float32BufferAttribute(col, 3));
      G.cityPts = new THREE.Points(geo, ptsMaterial(p.earth ? 0.030 : 0.042));
      (G.surfGroup || G.pl).add(G.cityPts);
    }
    if (dotPos.length) {
      var geo2 = new THREE.BufferGeometry();
      geo2.setAttribute('position', new THREE.Float32BufferAttribute(dotPos, 3));
      geo2.setAttribute('color', new THREE.Float32BufferAttribute(dotCol, 3));
      var m2 = ptsMaterial(p.earth ? 0.0095 : 0.013);
      m2.opacity = 0.9;
      G.cityDots = new THREE.Points(geo2, m2);
      (G.surfGroup || G.pl).add(G.cityDots);
    }
    buildNature(p);
    if (G.surfGroup) buildCity3D(st, p);
  }

  /* 숲과 산맥: 표면 격자에서 뽑아 점으로 (근접 확대에서 결이 보이게) */
  function buildNature(p) {
    clearPts('forestPts'); clearPts('mountPts');
    var surf = SIM.ensureSurface(p);
    var t = DATA.TYPE_BY_ID[p.typeId] || DATA.PLANET_TYPES[0];
    if (t.gas) return;
    var w = surf.w, h = surf.h, hgt = surf.hgt, vv = surf.v;
    var fp = [], fc = [], mp = [], mc = [];
    var nf = 0, nm = 0;
    for (var y = 2; y < h - 2; y += 2) {
      var lat = (0.5 - (y + 0.5) / h) * Math.PI;
      var cl = Math.cos(lat), sl = Math.sin(lat);
      for (var x = 0; x < w; x += 2) {
        var idx = y * w + x;
        var hh = hgt[idx];
        if (hh <= p.sea + 0.012) continue;
        var vg = vv[idx];
        var lon = ((x + 0.5) / w) * U.TAU - Math.PI;
        var px = cl * Math.cos(lon), py = sl, pz = -cl * Math.sin(lon);
        if (hh > p.sea + 0.40 + (1 - vg) * 0.14) {
          if (nm >= 1400) continue;
          nm++;
          var hb = 1.0 + (hh - p.sea) * 0.03;
          mp.push(px * hb, py * hb, pz * hb);
          mc.push(0.95, 0.96, 1.0);
        } else if (vg > 0.56) {
          if (nf >= 2200) continue;
          nf++;
          fp.push(px * 1.006, py * 1.006, pz * 1.006);
          var g = 0.30 + U.hash3(x, y, 5) * 0.35;
          fc.push(0.16 * g, 0.62 * g, 0.28 * g);
        }
      }
    }
    function mk(pp, cc, size, op) {
      if (!pp.length) return null;
      var g2 = new THREE.BufferGeometry();
      g2.setAttribute('position', new THREE.Float32BufferAttribute(pp, 3));
      g2.setAttribute('color', new THREE.Float32BufferAttribute(cc, 3));
      var m = ptsMaterial(size);
      m.opacity = op;
      var o = new THREE.Points(g2, m);
      (G.surfGroup || G.pl).add(o);
      return o;
    }
    G.forestPts = mk(fp, fc, 0.006, 0.8);
    G.mountPts = mk(mp, mc, 0.007, 0.85);
  }
  G.rebuildCities = rebuildCities;

  /* ---------- 3D 도시: 시대별 프로시저럴 빌딩 (근접 확대용) ---------- */
  var B3 = null;
  function b3reset(rgb) { B3 = { pos: [], col: [], rgb: rgb || [0.8, 0.8, 0.8] }; }
  function b3push(x, y, z) { B3.pos.push(x, y, z); B3.col.push(B3.rgb[0], B3.rgb[1], B3.rgb[2]); }
  function b3shade(c, f) { return [Math.min(1, c[0] * f), Math.min(1, c[1] * f), Math.min(1, c[2] * f)]; }
  function b3box(cx, baseY, cz, sx, sy, sz, c, rot) {
    var hx = sx / 2, hz = sz / 2, cs = rot ? Math.cos(rot) : 1, sn = rot ? Math.sin(rot) : 0;
    function P(x, y, z) { return [cx + x * cs + z * sn, y, cz - x * sn + z * cs]; }
    var faces = [
      { v: [[-hx, baseY, hz], [hx, baseY, hz], [hx, baseY + sy, hz], [-hx, baseY + sy, hz]], f: 0.88 },
      { v: [[hx, baseY, hz], [hx, baseY, -hz], [hx, baseY + sy, -hz], [hx, baseY + sy, hz]], f: 0.68 },
      { v: [[hx, baseY, -hz], [-hx, baseY, -hz], [-hx, baseY + sy, -hz], [hx, baseY + sy, -hz]], f: 0.62 },
      { v: [[-hx, baseY, -hz], [-hx, baseY, hz], [-hx, baseY + sy, hz], [-hx, baseY + sy, -hz]], f: 0.74 },
      { v: [[-hx, baseY + sy, -hz], [hx, baseY + sy, -hz], [hx, baseY + sy, hz], [-hx, baseY + sy, hz]], f: 0.96 }
    ];
    for (var i = 0; i < faces.length; i++) {
      B3.rgb = b3shade(c, faces[i].f);
      var v = faces[i].v;
      var a = P(v[0][0], v[0][1], v[0][2]), b = P(v[1][0], v[1][1], v[1][2]), cc = P(v[2][0], v[2][1], v[2][2]), d = P(v[3][0], v[3][1], v[3][2]);
      b3push(a[0], a[1], a[2]); b3push(b[0], b[1], b[2]); b3push(cc[0], cc[1], cc[2]);
      b3push(a[0], a[1], a[2]); b3push(cc[0], cc[1], cc[2]); b3push(d[0], d[1], d[2]);
    }
  }
  function b3prism(cx, baseY, cz, sx, sz, h, c) {
    var hx = sx / 2, hz = sz / 2, ry = baseY + h;
    B3.rgb = b3shade(c, 0.96);
    b3push(cx - hx, baseY, cz + hz); b3push(cx + hx, baseY, cz + hz); b3push(cx + hx, ry, cz);
    b3push(cx - hx, baseY, cz + hz); b3push(cx + hx, ry, cz); b3push(cx - hx, ry, cz);
    B3.rgb = b3shade(c, 1.12);
    b3push(cx - hx, baseY, cz - hz); b3push(cx + hx, ry, cz); b3push(cx + hx, baseY, cz - hz);
    b3push(cx - hx, baseY, cz - hz); b3push(cx - hx, ry, cz); b3push(cx + hx, ry, cz);
    B3.rgb = b3shade(c, 0.72);
    b3push(cx + hx, baseY, cz - hz); b3push(cx + hx, baseY, cz + hz); b3push(cx + hx, ry, cz);
    b3push(cx - hx, baseY, cz - hz); b3push(cx - hx, ry, cz); b3push(cx - hx, baseY, cz + hz);
  }
  function b3cone(cx, baseY, cz, r, h, c, seg) {
    seg = seg || 6;
    for (var i = 0; i < seg; i++) {
      var a0 = i / seg * Math.PI * 2, a1 = (i + 1) / seg * Math.PI * 2;
      var sh = 0.68 + 0.3 * Math.max(0, Math.cos((a0 + a1) / 2 - 0.6));
      B3.rgb = b3shade(c, sh);
      b3push(cx + Math.cos(a0) * r, baseY, cz + Math.sin(a0) * r);
      b3push(cx + Math.cos(a1) * r, baseY, cz + Math.sin(a1) * r);
      b3push(cx, baseY + h, cz);
    }
  }
  function b3cyl(cx, baseY, cz, r, h, c, seg, rTop) {
    seg = seg || 6; if (rTop === undefined) rTop = r;
    for (var i = 0; i < seg; i++) {
      var a0 = i / seg * Math.PI * 2, a1 = (i + 1) / seg * Math.PI * 2;
      var sh = 0.68 + 0.32 * Math.max(0, Math.cos((a0 + a1) / 2 - 0.6));
      B3.rgb = b3shade(c, sh);
      var b0x = cx + Math.cos(a0) * r, b0z = cz + Math.sin(a0) * r, b1x = cx + Math.cos(a1) * r, b1z = cz + Math.sin(a1) * r;
      var t0x = cx + Math.cos(a0) * rTop, t0z = cz + Math.sin(a0) * rTop, t1x = cx + Math.cos(a1) * rTop, t1z = cz + Math.sin(a1) * rTop;
      b3push(b0x, baseY, b0z); b3push(b1x, baseY, b1z); b3push(t1x, baseY + h, t1z);
      b3push(b0x, baseY, b0z); b3push(t1x, baseY + h, t1z); b3push(t0x, baseY + h, t0z);
    }
    if (rTop > 0.000001) {
      B3.rgb = b3shade(c, 1.05);
      for (var j = 1; j < seg - 1; j++) {
        var c0 = j / seg * Math.PI * 2, c1 = (j + 1) / seg * Math.PI * 2;
        b3push(cx, baseY + h, cz);
        b3push(cx + Math.cos(c1) * rTop, baseY + h, cz + Math.sin(c1) * rTop);
        b3push(cx + Math.cos(c0) * rTop, baseY + h, cz + Math.sin(c0) * rTop);
      }
    }
  }
  function b3disc(cx, y, cz, r, c, seg) {
    seg = seg || 18;
    B3.rgb = c;
    for (var i = 0; i < seg; i++) {
      var a0 = i / seg * Math.PI * 2, a1 = (i + 1) / seg * Math.PI * 2;
      b3push(cx, y, cz);
      b3push(cx + Math.cos(a1) * r, y, cz + Math.sin(a1) * r);
      b3push(cx + Math.cos(a0) * r, y, cz + Math.sin(a0) * r);
    }
  }
  function b3quad(cx, y, cz, sx, sz, c, rot) {
    var hx = sx / 2, hz = sz / 2, cs = rot ? Math.cos(rot) : 1, sn = rot ? Math.sin(rot) : 0;
    function P(x, z) { return [cx + x * cs + z * sn, cz - x * sn + z * cs]; }
    var a = P(-hx, -hz), b = P(hx, -hz), cc = P(hx, hz), d = P(-hx, hz);
    B3.rgb = c;
    b3push(a[0], y, a[1]); b3push(b[0], y, b[1]); b3push(cc[0], y, cc[1]);
    b3push(a[0], y, a[1]); b3push(cc[0], y, cc[1]); b3push(d[0], y, d[1]);
  }
  function b3dome(cx, baseY, cz, r, c) {
    var rings = 4, seg = 8;
    for (var ri = 0; ri < rings; ri++) {
      var p0 = ri / rings * Math.PI / 2, p1 = (ri + 1) / rings * Math.PI / 2;
      var r0 = Math.cos(p0) * r, y0 = baseY + Math.sin(p0) * r, r1 = Math.cos(p1) * r, y1 = baseY + Math.sin(p1) * r;
      for (var s = 0; s < seg; s++) {
        var a0 = s / seg * Math.PI * 2, a1 = (s + 1) / seg * Math.PI * 2;
        B3.rgb = b3shade(c, 0.62 + 0.38 * ri / rings);
        var x0 = cx + Math.cos(a0) * r0, z0 = cz + Math.sin(a0) * r0, x1 = cx + Math.cos(a1) * r0, z1 = cz + Math.sin(a1) * r0;
        var x2 = cx + Math.cos(a1) * r1, z2 = cz + Math.sin(a1) * r1, x3 = cx + Math.cos(a0) * r1, z3 = cz + Math.sin(a0) * r1;
        b3push(x0, y0, z0); b3push(x1, y0, z1); b3push(x2, y1, z2);
        b3push(x0, y0, z0); b3push(x2, y1, z2); b3push(x3, y1, z3);
      }
    }
  }

  function b3quadPts(p0, p1, p2, p3, c) {
    B3.rgb = c;
    b3push(p0[0], p0[1], p0[2]); b3push(p1[0], p1[1], p1[2]); b3push(p2[0], p2[1], p2[2]);
    b3push(p0[0], p0[1], p0[2]); b3push(p2[0], p2[1], p2[2]); b3push(p3[0], p3[1], p3[2]);
  }
  function b3windows(cx, baseY, cz, sx, sy, sz, rot, winCol, cols, rows, seed, litP, y0f) {
    if (!cols || !rows) return;
    var hx = sx / 2, hz = sz / 2, cs = rot ? Math.cos(rot) : 1, sn = rot ? Math.sin(rot) : 0;
    function P(x, y, z) { return [cx + x * cs + z * sn, y, cz - x * sn + z * cs]; }
    var startY = baseY + sy * (y0f === undefined ? 0.14 : y0f), spanY = sy * (y0f === undefined ? 0.78 : (1 - y0f - 0.06));
    var wh = spanY / rows * 0.48, wf = 0.52;
    var faces = [
      { a: [hx, hz], b: [-hx, hz], n: [0, 1] },
      { a: [-hx, hz], b: [-hx, -hz], n: [-1, 0] },
      { a: [-hx, -hz], b: [hx, -hz], n: [0, -1] },
      { a: [hx, -hz], b: [hx, hz], n: [1, 0] }
    ];
    for (var f = 0; f < 4; f++) {
      var fc = faces[f];
      for (var r = 0; r < rows; r++) {
        for (var c = 0; c < cols; c++) {
          var hv = ((seed * 31 + f * 17 + r * 13 + c * 7 + 3) % 100) / 100;
          var lit = hv < litP;
          if (!lit && sy < sz * 0.6) continue;
          var col = lit ? winCol : [0.22, 0.30, 0.42];
          var mult = lit ? (0.78 + 0.22 * hv) : 0.85;
          var cc = [Math.min(1, col[0] * mult), Math.min(1, col[1] * mult), Math.min(1, col[2] * mult)];
          var t0 = (c + (1 - wf) / 2) / cols, t1 = (c + (1 + wf) / 2) / cols;
          var x0 = fc.a[0] + (fc.b[0] - fc.a[0]) * t0, z0 = fc.a[1] + (fc.b[1] - fc.a[1]) * t0;
          var x1 = fc.a[0] + (fc.b[0] - fc.a[0]) * t1, z1 = fc.a[1] + (fc.b[1] - fc.a[1]) * t1;
          var off = 0.000028;
          var ox = fc.n[0] * off, oz = fc.n[1] * off;
          var ya = startY + (r / rows) * spanY, yb = ya + wh;
          b3quadPts(P(x0 + ox, ya, z0 + oz), P(x1 + ox, ya, z1 + oz), P(x1 + ox, yb, z1 + oz), P(x0 + ox, yb, z0 + oz), cc);
        }
      }
    }
  }
  function b3cityGround(stage, rng, sz, rc) {
    // 지면은 buildCity3D의 해안 마스크 다각형이 담당한다. 여기서는 도로 포장·차선·횡단보도·가로수를 얹는다.
    if (stage <= 2) {
      var rc1 = stage === 2 ? [0.36, 0.34, 0.32] : [0.55, 0.42, 0.28];
      b3quad(0, 0.0009, 0, rc * 1.9, rc * 0.12, rc1, 0);
      b3quad(0, 0.0009, 0, rc * 0.12, rc * 1.9, rc1, 0);
      if (stage === 2) {
        b3disc(0, 0.00095, 0, rc * 0.30, [0.54, 0.51, 0.46], 14);
        for (var q = 0; q < 4; q++) b3quad(Math.cos(q * 1.57) * rc * 0.43, 0.001, Math.sin(q * 1.57) * rc * 0.43, rc * 0.13, rc * 0.07, [0.40, 0.44, 0.40], q * 1.57);
      } else {
        b3disc(0, 0.00095, 0, rc * 0.18, stage === 0 ? [0.46, 0.36, 0.24] : [0.58, 0.52, 0.38], 14);
      }
    } else {
      var roadCol = stage >= 5 ? [0.08, 0.10, 0.18] : [0.13, 0.14, 0.17];
      var lineCol = stage >= 5 ? [0.25, 0.85, 0.95] : [0.88, 0.78, 0.40];
      var edgeCol = stage >= 5 ? [0.55, 0.24, 0.52] : [0.28, 0.28, 0.30];
      b3quad(0, 0.0009, 0, rc * 1.98, rc * 0.235, edgeCol, 0);
      b3quad(0, 0.0009, 0, rc * 0.235, rc * 1.98, edgeCol, 0);
      b3quad(0, 0.0010, 0, rc * 1.96, rc * 0.185, roadCol, 0);
      b3quad(0, 0.0010, 0, rc * 0.185, rc * 1.96, roadCol, 0);
      // 중앙 차선 점선
      for (var d = -4; d <= 4; d++) {
        if (d === 0) continue;
        b3quad(d * rc * 0.22, 0.0011, 0, rc * 0.10, rc * 0.018, lineCol, 0);
        b3quad(0, 0.0011, d * rc * 0.22, rc * 0.018, rc * 0.10, lineCol, 0);
      }
      // 횡단보도
      for (var cb = -2; cb <= 2; cb++) {
        if (!cb) continue;
        b3quad(cb * rc * 0.045, 0.00115, rc * 0.155, rc * 0.028, rc * 0.055, [0.78, 0.80, 0.82], 0);
        b3quad(cb * rc * 0.045, 0.00115, -rc * 0.155, rc * 0.028, rc * 0.055, [0.78, 0.80, 0.82], 0);
        b3quad(rc * 0.155, 0.00115, cb * rc * 0.045, rc * 0.055, rc * 0.028, [0.78, 0.80, 0.82], 0);
        b3quad(-rc * 0.155, 0.00115, cb * rc * 0.045, rc * 0.055, rc * 0.028, [0.78, 0.80, 0.82], 0);
      }
      // 광장 / 공원
      if (stage === 4 || stage === 5) {
        b3disc(rc * 0.42, 0.0011, rc * 0.38, rc * 0.22, stage >= 5 ? [0.10, 0.26, 0.30] : [0.16, 0.34, 0.18], 14);
      } else {
        b3disc(rc * 0.40, 0.0011, -rc * 0.38, rc * 0.18, [0.42, 0.39, 0.34], 12);
      }
      // 가로등
      var lampC = stage >= 5 ? [0.4, 0.95, 1.0] : [1.0, 0.86, 0.52];
      for (var l = 0; l < 8; l++) {
        var la = (l / 8) * U.TAU + 0.39;
        var lr = rc * 0.30;
        var lx = Math.cos(la) * lr, lz = Math.sin(la) * lr;
        if (l % 2 === 0) {
          b3cyl(lx, 0.001, lz, rc * 0.008, rc * 0.22, [0.22, 0.24, 0.28], 4);
          b3box(lx, 0.001 + rc * 0.22, lz, rc * 0.045, rc * 0.038, rc * 0.045, lampC);
        }
      }
    }
  }

  function b3cityBuildings(stage, rng, sz, rc, footLand, maxR, localElev) {
    var placed = [];
    var limitR = maxR || 0.9;
    function gy(u, v) { return localElev ? localElev(u, v) : 0; }
    function free(u, v, w, d, maxR2) {
      var lim = (maxR2 !== undefined ? Math.min(maxR2, limitR) : limitR);
      if (u * u + v * v > lim * lim) return false;
      if (footLand && !footLand(u, v, w, d)) return false;
      for (var i = 0; i < placed.length; i++) {
        var q = placed[i];
        if (Math.abs(u - q.u) < (w + q.w) * 0.5 + 0.02 && Math.abs(v - q.v) < (d + q.d) * 0.5 + 0.02) return false;
      }
      return true;
    }
    function put(u, v, w, d) { placed.push({ u: u, v: v, w: w, d: d }); }
    function freeList(n, w, d, maxR2) {
      var out = [], tries = 0;
      while (out.length < n && tries < n * 20) {
        tries++;
        var a = rng() * U.TAU, r = Math.sqrt(rng()) * Math.min(maxR2 || 0.88, limitR);
        var u = Math.cos(a) * r, v = Math.sin(a) * r * 0.92;
        if (!free(u, v, w, d, maxR2)) continue;
        put(u, v, w, d);
        out.push([u, v]);
      }
      return out;
    }
    put(0, 0, 0.42, 0.42);
    var list, i, u, v, s2, ang2;
    var warm = [1.0, 0.86, 0.52], neonC = [0.45, 0.95, 1.0];
    if (stage === 0) {
      list = freeList(8 + Math.round(sz * 4), 0.16, 0.16, 0.78);
      for (i = 0; i < list.length; i++) {
        u = list[i][0]; v = list[i][1];
        var by0 = gy(u, v) + 0.0008;
        if (rng() < 0.55) {
          var r0 = rc * (0.10 + rng() * 0.05);
          b3cyl(u * rc, by0, v * rc, r0, rc * 0.14, [0.60, 0.46, 0.30], 6);
          b3cone(u * rc, by0 + rc * 0.14, v * rc, r0 * 1.2, rc * 0.20, [0.76, 0.62, 0.36], 6);
        } else b3cone(u * rc, by0, v * rc, rc * 0.11, rc * 0.30, rng() < 0.5 ? [0.72, 0.58, 0.38] : [0.62, 0.46, 0.34], 4);
      }
      b3cone(0, 0.004, 0, rc * 0.06, rc * 0.14, [1.0, 0.55, 0.18], 5);
    } else if (stage === 1) {
      for (var ti = 0; ti < 3; ti++) {
        var f = 1 - ti * 0.26;
        b3box(0, 0.0008 + ti * rc * 0.11, 0, rc * 0.50 * f, rc * 0.11, rc * 0.42 * f, [0.80, 0.70, 0.50]);
      }
      b3box(0, 0.0008 + rc * 0.34, 0, rc * 0.10, rc * 0.10, rc * 0.10, [0.95, 0.82, 0.45]);
      list = freeList(12 + Math.round(sz * 7), 0.18, 0.17, 0.84);
      for (i = 0; i < list.length; i++) {
        u = list[i][0]; v = list[i][1];
        var by1 = gy(u, v) + 0.0008;
        var w1 = rc * (0.14 + rng() * 0.08), d1 = rc * (0.13 + rng() * 0.06), h1 = rc * (0.10 + rng() * 0.10);
        b3box(u * rc, by1, v * rc, w1, h1, d1, rng() < 0.5 ? [0.82, 0.72, 0.52] : [0.76, 0.66, 0.48]);
        if (i % 2 === 0) b3windows(u * rc, by1, v * rc, w1, h1, d1, 0, warm, 2, 1, 11 + i, 0.35, 0.28);
      }
      for (s2 = 0; s2 < 12; s2++) {
        ang2 = s2 / 12 * U.TAU;
        if (Math.sin(ang2) > 0.86 || !footLand(Math.cos(ang2) * 1.02, Math.sin(ang2) * 1.02, 0.36, 0.06)) continue;
        b3box(Math.cos(ang2) * rc * 1.02, 0.0008, Math.sin(ang2) * rc * 1.02, rc * 0.36, rc * 0.12, rc * 0.06, [0.60, 0.56, 0.46], -ang2);
      }
      if (footLand(0, 1.04, 0.1, 0.1)) b3cyl(0, 0.0008, rc * 1.04, rc * 0.05, rc * 0.34, [0.92, 0.82, 0.52], 4, rc * 0.025);
    } else if (stage === 2) {
      if (footLand(0, -0.46, 0.30, 0.22)) {
        b3box(0, 0.0008, -rc * 0.46, rc * 0.30, rc * 0.34, rc * 0.22, [0.62, 0.60, 0.56]);
        for (var c4 = 0; c4 < 4; c4++) {
          var cxs = (c4 % 2 ? 1 : -1) * rc * 0.15, czs = (c4 < 2 ? -1 : 1) * rc * 0.10 - rc * 0.46;
          b3cyl(cxs, 0.0008, czs, rc * 0.055, rc * 0.44, [0.66, 0.64, 0.60], 6);
          b3cone(cxs, 0.0008 + rc * 0.44, czs, rc * 0.065, rc * 0.16, [0.34, 0.38, 0.52], 6);
        }
      }
      if (footLand(0.44, 0.14, 0.16, 0.26)) {
        b3box(rc * 0.44, 0.0008, rc * 0.14, rc * 0.16, rc * 0.27, rc * 0.26, [0.84, 0.82, 0.76]);
        b3prism(rc * 0.44, 0.0008 + rc * 0.27, rc * 0.14, rc * 0.16, rc * 0.26, rc * 0.07, [0.36, 0.40, 0.52]);
        b3cyl(rc * 0.44, 0.0008 + rc * 0.27, rc * 0.14, rc * 0.07, rc * 0.20, [0.84, 0.82, 0.76], 6, rc * 0.055);
        b3cone(rc * 0.44, 0.0008 + rc * 0.47, rc * 0.14, rc * 0.07, rc * 0.24, [0.34, 0.38, 0.52], 6);
        b3windows(rc * 0.44, 0.0008 + rc * 0.27 + rc * 0.05, rc * 0.14, rc * 0.15, rc * 0.12, rc * 0.25, 0, [1.0, 0.84, 0.48], 2, 2, 51, 0.65);
      }
      list = freeList(16 + Math.round(sz * 8), 0.17, 0.16, 0.84);
      var rcols = [[0.70, 0.30, 0.20], [0.76, 0.36, 0.24], [0.36, 0.42, 0.56], [0.56, 0.28, 0.20]];
      for (i = 0; i < list.length; i++) {
        u = list[i][0]; v = list[i][1];
        var by2 = gy(u, v) + 0.0008;
        var w2 = rc * (0.13 + rng() * 0.06), d2 = rc * (0.11 + rng() * 0.04), h2 = rc * (0.11 + rng() * 0.06);
        b3box(u * rc, by2, v * rc, w2, h2, d2, [0.88, 0.84, 0.74]);
        b3prism(u * rc, by2 + h2, v * rc, w2, d2, rc * (0.07 + rng() * 0.03), rcols[(rng() * rcols.length) | 0]);
        b3windows(u * rc, by2, v * rc, w2, h2, d2, 0, [1.0, 0.82, 0.46], 2, 2, 71 + i, 0.34);
      }
    } else if (stage === 3) {
      if (footLand(-0.36, -0.34, 0.30, 0.24)) {
        b3box(-rc * 0.36, 0.0008, -rc * 0.34, rc * 0.30, rc * 0.15, rc * 0.24, [0.66, 0.36, 0.27]);
        b3prism(-rc * 0.36, 0.0008 + rc * 0.15, -rc * 0.34, rc * 0.30, rc * 0.24, rc * 0.06, [0.30, 0.28, 0.30]);
        b3cyl(-rc * 0.44, 0.0008 + rc * 0.13, -rc * 0.30, rc * 0.035, rc * 0.50, [0.56, 0.42, 0.36], 6, rc * 0.028);
        b3cyl(-rc * 0.30, 0.0008 + rc * 0.13, -rc * 0.26, rc * 0.030, rc * 0.42, [0.50, 0.38, 0.32], 6, rc * 0.024);
        b3windows(-rc * 0.36, 0.0008, -rc * 0.34, rc * 0.30, rc * 0.15, rc * 0.24, 0, warm, 3, 2, 91, 0.55);
      }
      if (footLand(0.36, -0.32, 0.10, 0.10)) {
        b3box(rc * 0.36, 0.0008, -rc * 0.32, rc * 0.10, rc * 0.38, rc * 0.10, [0.62, 0.38, 0.28]);
        b3cone(rc * 0.36, 0.0008 + rc * 0.38, -rc * 0.32, rc * 0.07, rc * 0.14, [0.26, 0.30, 0.40], 4);
        b3windows(rc * 0.36, 0.0008 + rc * 0.17, -rc * 0.32, rc * 0.10, rc * 0.15, rc * 0.10, 0, [1.0, 0.9, 0.6], 1, 2, 93, 0.8);
      }
      list = freeList(15 + Math.round(sz * 8), 0.17, 0.14, 0.84);
      var bks = [[0.66, 0.36, 0.27], [0.62, 0.33, 0.25], [0.70, 0.42, 0.30], [0.56, 0.44, 0.36]];
      for (i = 0; i < list.length; i++) {
        u = list[i][0]; v = list[i][1];
        var by3 = gy(u, v) + 0.0008;
        var w3 = rc * (0.13 + rng() * 0.08), d3 = rc * (0.10 + rng() * 0.04), h3 = rc * (0.12 + rng() * 0.12);
        b3box(u * rc, by3, v * rc, w3, h3, d3, bks[(rng() * bks.length) | 0]);
        b3prism(u * rc, by3 + h3, v * rc, w3, d3, rc * 0.05, [0.27, 0.27, 0.32]);
        b3windows(u * rc, by3, v * rc, w3, h3, d3, 0, [1.0, 0.84, 0.5], 2, 3, 101 + i, 0.42);
      }
    } else if (stage === 4) {
      list = freeList(7 + Math.round(sz * 6), 0.20, 0.18, 0.42);
      var glass = [[0.42, 0.62, 0.80], [0.54, 0.70, 0.84], [0.74, 0.78, 0.82]];
      for (i = 0; i < list.length; i++) {
        u = list[i][0]; v = list[i][1];
        var by4 = gy(u, v) + 0.0008;
        var hh4 = rc * (0.55 + rng() * 0.75), w4 = rc * (0.15 + rng() * 0.06);
        b3box(u * rc, by4, v * rc, w4, hh4, w4 * 0.9, glass[(rng() * glass.length) | 0]);
        b3box(u * rc, by4 + hh4, v * rc, w4 * 0.5, rc * 0.04, w4 * 0.45, [0.30, 0.34, 0.42]);
        b3windows(u * rc, by4, v * rc, w4, hh4, w4 * 0.9, 0, warm, 3, Math.min(9, Math.max(4, Math.round(hh4 / (rc * 0.12)))), 131 + i, 0.56);
        if (i % 2 === 0) b3cyl(u * rc + w4 * 0.18, by4 + hh4 + rc * 0.04, v * rc, rc * 0.009, rc * 0.30, [0.62, 0.66, 0.72], 4);
      }
      if (footLand(-0.54, -0.46, 0.10, 0.10)) {
        b3cyl(-rc * 0.54, 0.0008, -rc * 0.46, rc * 0.045, rc * 1.15, [0.72, 0.76, 0.82], 6, rc * 0.022);
        b3cyl(-rc * 0.54, 0.0008 + rc * 0.82, -rc * 0.46, rc * 0.085, rc * 0.07, [0.94, 0.82, 0.50], 8, rc * 0.085);
        b3cone(-rc * 0.54, 0.0008 + rc * 1.15, -rc * 0.46, rc * 0.02, rc * 0.25, [0.80, 0.84, 0.90], 5);
      }
      list = freeList(15 + Math.round(sz * 8), 0.24, 0.16, 0.88);
      for (i = 0; i < list.length; i++) {
        u = list[i][0]; v = list[i][1];
        var by5 = gy(u, v) + 0.0008;
        var apt = rng() < 0.45;
        var w5 = rc * (apt ? 0.28 : 0.15), d5 = rc * (apt ? 0.11 : 0.12), h5 = rc * (apt ? 0.34 : 0.16) + rc * rng() * 0.18;
        b3box(u * rc, by5, v * rc, w5, h5, d5, apt ? [0.80, 0.82, 0.86] : [0.70, 0.72, 0.76]);
        if (apt) b3box(u * rc, by5 + h5, v * rc, w5 * 0.9, rc * 0.025, d5 * 0.8, [0.40, 0.44, 0.52]);
        b3windows(u * rc, by5, v * rc, w5, h5, d5, 0, apt ? warm : [0.85, 0.92, 1.0], apt ? 3 : 2, apt ? 6 : 3, 151 + i, apt ? 0.52 : 0.48);
      }
      // 도시 공원 나무
      if (footLand(0.42, 0.38, 0.12, 0.12)) {
        for (var tr = 0; tr < 5; tr++) {
          var ta = tr * 1.35 + 0.4, trr = rc * (0.10 + (tr % 3) * 0.045);
          b3cyl(rc * 0.42 + Math.cos(ta) * trr, 0.001, rc * 0.38 + Math.sin(ta) * trr, rc * 0.012, rc * 0.10, [0.32, 0.22, 0.14], 5);
          b3cone(rc * 0.42 + Math.cos(ta) * trr, 0.001 + rc * 0.09, rc * 0.38 + Math.sin(ta) * trr, rc * 0.055, rc * 0.16, [0.18, 0.50, 0.22], 6);
        }
      }
    } else {
      list = freeList(10 + Math.round(sz * 6), 0.17, 0.16, 0.86);
      for (i = 0; i < list.length; i++) {
        u = list[i][0]; v = list[i][1];
        var by6 = gy(u, v) + 0.0008;
        var hh6 = rc * (0.55 + rng() * 1.05), w6 = rc * (0.11 + rng() * 0.05);
        b3box(u * rc, by6, v * rc, w6, hh6, w6, [0.14, 0.18, 0.30]);
        var nc = rng() < 0.5 ? [0.35, 0.94, 1.0] : [1.0, 0.38, 0.86];
        b3box(u * rc, by6 + hh6, v * rc, w6 * 1.04, rc * 0.035, w6 * 1.04, nc);
        if (rng() < 0.5) b3cyl(u * rc, by6 + hh6 + rc * 0.035, v * rc, rc * 0.012, rc * 0.22, nc, 4, rc * 0.004);
        b3windows(u * rc, by6, v * rc, w6, hh6, w6, 0, nc[0] > 0.8 ? [1.0, 0.55, 0.9] : [0.55, 0.95, 1.0], 3, Math.min(9, Math.max(4, Math.round(hh6 / (rc * 0.12)))), 181 + i, 0.62);
      }
      if (footLand(0, 0, 0.14, 0.14)) {
        b3cyl(0, 0.0008, 0, rc * 0.10, rc * 0.9, [0.16, 0.22, 0.38], 6, rc * 0.03);
        b3cyl(0, 0.0008 + rc * 0.9, 0, rc * 0.05, rc * 0.16, [0.40, 0.94, 1.0], 6, rc * 0.01);
      }
      for (var dd = 0; dd < 2; dd++) {
        var da = dd * 2.4 + rng() * 0.6;
        var dux = Math.cos(da) * 0.55, dvx = Math.sin(da) * 0.5;
        if (footLand(dux, dvx, 0.30, 0.30)) {
          b3dome(dux * rc, gy(dux, dvx) + 0.0008, dvx * rc, rc * 0.15, [0.36, 0.72, 0.86]);
        }
      }
      if (footLand(-0.46, 0.44, 0.28, 0.26)) {
        b3cyl(-rc * 0.46, 0.0008, rc * 0.44, rc * 0.13, rc * 0.03, [0.30, 0.32, 0.38], 8);
        b3cyl(-rc * 0.46, 0.0008 + rc * 0.03, rc * 0.44, rc * 0.045, rc * 0.55, [0.90, 0.92, 0.95], 6);
        b3cone(-rc * 0.46, 0.0008 + rc * 0.58, rc * 0.44, rc * 0.045, rc * 0.14, [0.86, 0.30, 0.24], 6);
      }
    }
  }

  /* ================= v11 대도시 레이아웃 → 3D 메시 (rc2d.cityLayout 공유) =================
     격자 도로·횡단보도·광장·공원·고층 빌딩·옥상 설비·간판·신호등·가로등·나무·분수까지
     rc2d와 똑같은 도시 배치(L)를 그대로 3D로 세운다 → 2D/3D 충돌(blockedAt) 일치. */
  function c255(c) { return [c[0] / 255, c[1] / 255, c[2] / 255]; }
  function b3winLit(cx, baseY, cz, sx, sy, sz, winCol, cols, rows, seed, litP, nFaces) {
    var hx = sx / 2, hz = sz / 2;
    var startY = baseY + sy * 0.12, spanY = sy * 0.80;
    var wh = spanY / rows * 0.46, wf = 0.56;
    var faces = [
      { a: [hx, hz], b: [-hx, hz], n: [0, 1] },
      { a: [hx, -hz], b: [hx, hz], n: [1, 0] },
      { a: [-hx, -hz], b: [hx, -hz], n: [0, -1] },
      { a: [-hx, hz], b: [-hx, -hz], n: [-1, 0] }
    ];
    var off = 0.006 * Math.min(sx, sz) + 0.00002;
    var nf = Math.min(faces.length, nFaces || faces.length);
    // 기본은 두 면만(삼각형 절약): 씨드에 따라 남/동 또는 북/서 → 건물마다 보이는 면이 달라 도시가 입체적으로 보인다
    var fpA = (nf >= 4) ? 0 : (seed & 1) ? 0 : 2;
    var fList = (nf >= 4) ? [0, 1, 2, 3] : [fpA, fpA + 1];
    for (var fi2 = 0; fi2 < fList.length; fi2++) {
      var f = fList[fi2];
      var fc = faces[f];
      for (var r = 0; r < rows; r++) {
        for (var c = 0; c < cols; c++) {
          var hv = ((seed * 31 + f * 17 + r * 13 + c * 7 + 3) % 100) / 100;
          var cc;
          if (hv > litP) {
            // 어두운 창(유리 반사·반사광) — 일부만 그려 삼각형 수를 줄이면서도 벽면이 빈 판처럼 보이지 않게
            if (rows <= 4) continue;
            if (((seed * 7 + r * 13 + c * 5 + f * 3) % 10) < 5) continue;
            var dk = 0.72 + 0.28 * hv;
            var isGlass = (winCol[2] - winCol[0]) > 0.18;
            cc = isGlass ? [Math.min(1, 0.28 * dk), Math.min(1, 0.40 * dk), Math.min(1, 0.58 * dk)] : [Math.min(1, 0.20 * dk), Math.min(1, 0.19 * dk), Math.min(1, 0.20 * dk)];
          } else {
            var mult = 0.80 + 0.20 * hv;
            cc = [Math.min(1, winCol[0] * mult), Math.min(1, winCol[1] * mult), Math.min(1, winCol[2] * mult)];
          }
          var t0 = (c + (1 - wf) / 2) / cols, t1 = (c + (1 + wf) / 2) / cols;
          var x0 = fc.a[0] + (fc.b[0] - fc.a[0]) * t0, z0 = fc.a[1] + (fc.b[1] - fc.a[1]) * t0;
          var x1 = fc.a[0] + (fc.b[0] - fc.a[0]) * t1, z1 = fc.a[1] + (fc.b[1] - fc.a[1]) * t1;
          var ox = fc.n[0] * off, oz = fc.n[1] * off;
          var ya = startY + (r / rows) * spanY, yb = ya + wh;
          B3.rgb = cc;
          b3push(cx + x0 + ox, ya, cz + z0 + oz); b3push(cx + x1 + ox, ya, cz + z1 + oz); b3push(cx + x1 + ox, yb, cz + z1 + oz);
          b3push(cx + x0 + ox, ya, cz + z0 + oz); b3push(cx + x1 + ox, yb, cz + z1 + oz); b3push(cx + x0 + ox, yb, cz + z0 + oz);
        }
      }
    }
  }

  function buildLayoutCity3D(L, rc, rng, footOK, gy) {
    var HK = 0.86, stage = L.stage;
    b3reset([0.8, 0.8, 0.8]);
    var yBase = 0.006 * rc; // 도로 바닥 두께(인물 키 0.075rc의 8%)
    var gi2, g, pi, p;
    // ---- 지면: 도로·표식·광장·공원·순환도로·철도 ----
    for (gi2 = 0; gi2 < L.grounds.length; gi2++) {
      g = L.grounds[gi2];
      if (g.k === 'road') {
        var isP = g.kind === 'plasma';
        var base = isP ? [0.055, 0.08, 0.16] : [0.235, 0.245, 0.275];
        var edgeC = isP ? c255(g.glow) : [0.13, 0.14, 0.17];
        var dashC = isP ? c255(g.glow) : [0.95, 0.86, 0.45];
        for (var sg = 0; sg < g.pts.length - 1; sg++) {
          var a0 = g.pts[sg], a1 = g.pts[sg + 1];
          var du = a1[0] - a0[0], dv = a1[1] - a0[1];
          var vertical = Math.abs(dv) >= Math.abs(du);
          var lenN = Math.hypot(du, dv) || 0.001;
          var NS = 6;
          for (var q = 0; q < NS; q++) {
            var t0 = q / NS, t1 = (q + 1) / NS;
            var mu = a0[0] + du * (t0 + t1) / 2, mv = a0[1] + dv * (t0 + t1) / 2;
            if (!footOK(mu, mv, g.w * 0.4, g.w * 0.4)) continue;
            var cx = mu * rc, cz = mv * rc, y = gy(mu, mv) + yBase;
            var segL = (lenN / NS) * rc + rc * 0.0004;
            if (vertical) {
              b3quad(cx, y, cz, g.w * 1.16 * rc, segL, edgeC, 0);
              b3quad(cx, y + yBase * 0.14, cz, g.w * rc, segL, base, 0);
              if (q % 2 === 0) b3quad(cx, y + yBase * 0.30, cz, g.w * 0.115 * rc, segL * 0.6, dashC, 0);
            } else {
              b3quad(cx, y, cz, segL, g.w * 1.16 * rc, edgeC, 0);
              b3quad(cx, y + yBase * 0.14, cz, segL, g.w * rc, base, 0);
              if (q % 2 === 0) b3quad(cx, y + yBase * 0.30, cz, segL * 0.6, g.w * 0.115 * rc, dashC, 0);
            }
          }
        }
      } else if (g.k === 'strip') {
        if (!footOK(g.u, g.v, g.w, g.d)) continue;
        b3quad(g.u * rc, gy(g.u, g.v) + yBase * 1.35, g.v * rc, g.w * rc, g.d * rc, c255(g.col || [236, 240, 246]), 0);
      } else if (g.k === 'plaza') {
        b3disc(g.u * rc, gy(g.u, g.v) + yBase * 1.05, g.v * rc, g.r * rc, c255(g.col), 20);
        b3disc(g.u * rc, gy(g.u, g.v) + yBase * 1.2, g.v * rc, g.r * 0.66 * rc, c255(g.col).map(function (x) { return x * 1.07; }), 18);
      } else if (g.k === 'park') {
        b3disc(g.u * rc, gy(g.u, g.v) + yBase * 1.05, g.v * rc, g.r * rc, [0.22, 0.48, 0.25], 18);
        b3disc(g.u * rc, gy(g.u + g.r * 0.15, g.v + g.r * 0.12) + yBase * 1.2, g.v * rc + g.r * 0.11 * rc, g.r * 0.34 * rc, [0.30, 0.62, 0.78], 14);
        for (var ptk = 0; ptk < 5; ptk++) {
          var pa = ptk * 1.25 + 0.3, prr = g.r * (0.45 + (ptk % 3) * 0.16);
          var tx = g.u + Math.cos(pa) * prr, tz = g.v + Math.sin(pa) * prr * 0.85;
          var ty = gy(tx, tz) + yBase;
          b3cyl(tx * rc, ty, tz * rc, rc * 0.008, rc * 0.035, [0.26, 0.18, 0.11], 5);
          b3cone(tx * rc, ty + rc * 0.030, tz * rc, rc * 0.028, rc * 0.070, [0.16, 0.46, 0.22], 6);
        }
      } else if (g.k === 'ringroad') {
        var R0 = g.r, segs = 36, rgc = c255(g.glow);
        for (var rs = 0; rs < segs; rs++) {
          var aa = rs / segs * U.TAU, ab = (rs + 1) / segs * U.TAU;
          var x0 = Math.cos(aa) * R0 * rc, z0 = Math.sin(aa) * R0 * rc, x1 = Math.cos(ab) * R0 * rc, z1 = Math.sin(ab) * R0 * rc;
          var dxr = x1 - x0, dzr = z1 - z0, dlr = Math.hypot(dxr, dzr) || 1;
          var wN = R0 * 0.045 * rc;
          var nx2 = dzr / dlr * wN, nz2 = -dxr / dlr * wN;
          var yR = gy(Math.cos(aa) * R0, Math.sin(aa) * R0) + yBase * 1.1;
          b3quadPts([x0 + nx2, yR, z0 + nz2], [x1 + nx2, yR, z1 + nz2], [x1 - nx2, yR, z1 - nz2], [x0 - nx2, yR, z0 - nz2], [0.05, 0.07, 0.15]);
          b3quadPts([x0 + nx2 * 0.22, yR + yBase * 0.15, z0 + nz2 * 0.22], [x1 + nx2 * 0.22, yR + yBase * 0.15, z1 + nz2 * 0.22], [x1 - nx2 * 0.22, yR + yBase * 0.15, z1 - nz2 * 0.22], [x0 - nx2 * 0.22, yR + yBase * 0.15, z0 - nz2 * 0.22], rgc);
        }
      } else if (g.k === 'rail') {
        var yRl = gy(0, g.v) + yBase * 0.95, rl = Math.abs(g.u1 - g.u0) * rc, rcx = (g.u0 + g.u1) / 2 * rc;
        b3quad(rcx, yRl, g.v * rc, rl, 0.10 * rc, [0.40, 0.36, 0.32], 0);
        b3quad(rcx, yRl + yBase * 0.12, g.v * rc, rl, 0.065 * rc, [0.27, 0.25, 0.23], 0);
        b3quad(rcx, yRl + yBase * 0.30, g.v * rc - 0.021 * rc, rl, 0.013 * rc, [0.72, 0.76, 0.82], 0);
        b3quad(rcx, yRl + yBase * 0.30, g.v * rc + 0.021 * rc, rl, 0.013 * rc, [0.72, 0.76, 0.82], 0);
      }
    }
    // ---- 건물과 소품 ----
    for (pi = 0; pi < L.props.length; pi++) {
      p = L.props[pi];
      var pu = p.u * rc, pv = p.v * rc;
      var pBy = gy(p.u, p.v) + yBase * 1.22;
      switch (p.k) {
        case 'bld': {
          if (!footOK(p.u, p.v, p.w, p.d)) break;
          var w = p.w * rc, d = p.d * rc, h = p.h * rc * HK;
          // v12 접지: AO 그림자 쿼드 + 기단(plinth) + 본체 → 지면과 자연스럽게 이어짐
          b3quad(pu, pBy - yBase * 0.04, pv, w * 1.30 + rc * 0.006, d * 1.30 + rc * 0.006, [0.075, 0.085, 0.105], 0);
          var wcC = c255(p.wc);
          var darkC = [wcC[0] * 0.62, wcC[1] * 0.62, wcC[2] * 0.66];
          var plinthH = p.h > 0.3 ? (rc * 0.012 + h * 0.03) : 0;
          if (plinthH > 0) b3box(pu, pBy, pv, w * 1.07, plinthH, d * 1.07, darkC, 0);
          var bY = pBy + plinthH;
          b3box(pu, bY, pv, w, h, d, wcC, 0);
          var winC = stage >= 5 ? c255(p.neon || [140, 235, 255]) : (p.winCol ? c255(p.winCol) : [1.0, 0.86, 0.52]);
          var cols = Math.max(2, Math.min(3, Math.round(p.w / 0.062)));
          var rows = Math.max(2, Math.min(5, Math.round(p.h / 0.135)));
          b3winLit(pu, bY, pv, w, h, d, winC, cols, rows, p.seed || 1, (p.lit === undefined ? 0.5 : p.lit) * 0.92, p.h > 1.2 ? 4 : 2);
          // 층 구분 밴드(마천루에 수직 디테일)
          if (p.h > 1.0) {
            var bandN = Math.min(2, Math.floor(p.h / 0.5));
            for (var fb = 1; fb <= bandN; fb++) {
              b3box(pu, bY + h * fb / (bandN + 1) - rc * 0.004, pv, w * 1.012, rc * 0.007, d * 1.012, [wcC[0] * 0.70, wcC[1] * 0.72, wcC[2] * 0.78], 0);
            }
          }
          if (p.roof) for (var rfi = 0; rfi < p.roof.length; rfi++) {
            var rf = p.roof[rfi];
            b3box(pu + rf.du * rc, bY + h, pv + rf.dv * rc, rf.w * rc, rf.h * rc * HK, rf.d * rc, c255(rf.c), 0);
          }
          if (p.neon) {
            b3box(pu, bY + h - 0.022 * rc, pv, w * 1.02, 0.020 * rc, d * 1.02, c255(p.neon).map(function (x) { return x * 0.88; }), 0);
            if (p.h > 0.55) b3box(pu + w * 0.34, bY + h * 0.52, pv + d * 0.505, w * 0.10, h * 0.34, rc * 0.006, c255(p.neon).map(function (x) { return x * 0.95; }), 0);
          }
          // 헬리패드 / 옥상 안테나
          if (p.h > 0.95 && ((p.seed || 0) % 4 === 0)) b3disc(pu, bY + h + 0.0003, pv, Math.min(w, d) * 0.26, [0.30, 0.34, 0.40], 10);
          if (p.spire) {
            b3box(pu, bY + h, pv, 0.030 * rc, p.spire * rc * HK * 0.62, 0.030 * rc, wcC, 0);
            b3box(pu, bY + h + p.spire * rc * HK * 0.62, pv, 0.016 * rc, p.spire * rc * HK * 0.38, 0.016 * rc, p.neon ? c255(p.neon) : [1.0, 0.34, 0.30], 0);
          }
          break;
        }
        case 'tower': {
          if (!footOK(p.u, p.v, p.w, p.d)) break;
          b3box(pu, pBy, pv, p.w * rc, p.h * rc * HK, p.d * rc, c255(p.c || [160, 154, 144]), 0);
          if (p.rt === 2) b3cone(pu, pBy + p.h * rc * HK, pv, p.w * rc * 0.62, p.w * rc * 0.7, c255(p.rc || [90, 96, 112]), 4);
          break;
        }
        case 'factory': {
          if (!footOK(p.u, p.v, p.w, p.d)) break;
          var fw = p.w * rc, fd = p.d * rc, fh = p.h * rc * HK;
          b3box(pu, pBy, pv, fw, fh, fd, [0.62, 0.36, 0.27], 0);
          b3prism(pu, pBy + fh, pv, fw, fd, 0.05 * rc, [0.36, 0.33, 0.34]);
          b3winLit(pu, pBy, pv, fw, fh, fd, [1.0, 0.84, 0.50], 3, 2, p.seed || 1, 0.55);
          var chs = p.ch || [[0.36, 0.26]];
          for (var ci3 = 0; ci3 < chs.length; ci3++) {
            var chH = (chs[ci3][0] || 0.28) * rc;
            b3cyl(pu + (ci3 === 0 ? -0.22 : 0.18) * fw, pBy + fh, pv + fd * 0.08, 0.034 * rc, chH, [0.41, 0.37, 0.36], 7, 0.026 * rc);
          }
          break;
        }
        case 'clocktower': {
          if (!footOK(p.u, p.v, p.w, p.d)) break;
          var cw2 = p.w * rc, ch2 = p.h * rc * HK;
          b3box(pu, pBy, pv, cw2, ch2, cw2, [0.56, 0.34, 0.26], 0);
          b3cone(pu, pBy + ch2, pv, cw2 * 0.68, cw2 * 0.85, [0.25, 0.28, 0.36], 4);
          b3box(pu, pBy + ch2, pv, cw2 * 0.08, p.spire * rc * HK, cw2 * 0.08, [0.82, 0.86, 0.92], 0);
          break;
        }
        case 'landmark': {
          if (!footOK(p.u, p.v, 0.16, 0.16)) break;
          var lh = p.h * rc * HK;
          for (var sg2 = 0; sg2 < 3; sg2++) {
            var ww3 = (0.135 - sg2 * 0.030) * rc, h0l = lh * sg2 / 3, h1l = lh * (sg2 + 1) / 3;
            b3box(pu, pBy + h0l, pv, ww3, h1l - h0l, ww3 * 0.9, c255(p.c), 0);
            b3winLit(pu, pBy + h0l, pv, ww3, h1l - h0l, ww3 * 0.9, [0.55, 0.90, 1.0], 3, 5, (p.seed || 1) + sg2, 0.62);
          }
          b3cyl(pu, pBy + lh, pv, 0.012 * rc, 0.30 * rc, [0.72, 0.78, 0.86], 5, 0.004 * rc);
          b3box(pu, pBy + lh + 0.26 * rc, pv, 0.05 * rc, 0.05 * rc, 0.05 * rc, [0.55, 0.95, 1.0], 0);
          b3disc(pu, pBy + lh * 0.72, pv, 0.085 * rc, c255(p.c), 12);
          break;
        }
        case 'spire': {
          if (!footOK(p.u, p.v, p.r * 2, p.r * 2)) break;
          var spR = p.r * rc, spH = p.h * rc * HK;
          b3cyl(pu, pBy, pv, spR * 0.55, spH * 0.9, [0.17, 0.23, 0.42], 8, spR * 0.20);
          b3cyl(pu, pBy + spH * 0.9, pv, spR * 0.13, spH * 0.26, [0.48, 0.92, 1.0], 6, spR * 0.02);
          b3disc(pu, pBy + spH * 0.42, pv, spR * 1.05, [0.30, 0.55, 0.85], 12);
          break;
        }
        case 'dome': {
          if (!footOK(p.u, p.v, p.r * 2, p.r * 2)) break;
          var dr = p.r * rc, dh2 = p.h * rc * HK;
          b3cyl(pu, pBy, pv, dr, dh2 * 0.32, c255(p.c), 10);
          b3dome(pu, pBy + dh2 * 0.32, pv, dr, c255(p.c));
          break;
        }
        case 'rocket': {
          if (!footOK(p.u, p.v, 0.14, 0.14)) break;
          var rkH = p.h * rc * HK;
          b3cyl(pu, pBy, pv, 0.050 * rc, rkH, [0.88, 0.91, 0.95], 8, 0.030 * rc);
          b3cone(pu, pBy + rkH, pv, 0.030 * rc, rkH * 0.26, [0.84, 0.30, 0.24], 8);
          b3disc(pu, pBy, pv, 0.085 * rc, [0.30, 0.32, 0.38], 10);
          break;
        }
        case 'fountain': {
          var fr = p.r * rc;
          b3cyl(pu, pBy, pv, fr, 0.045 * rc, [0.68, 0.66, 0.62], 10);
          b3cyl(pu, pBy + 0.040 * rc, pv, fr * 0.82, 0.012 * rc, [0.36, 0.66, 0.82], 10);
          b3cyl(pu, pBy + 0.040 * rc, pv, fr * 0.16, 0.14 * rc, [0.76, 0.74, 0.70], 6);
          b3cone(pu, pBy + 0.18 * rc, pv, fr * 0.30, 0.09 * rc, [0.72, 0.90, 1.0], 6);
          break;
        }
        case 'lamp': {
          if (!footOK(p.u, p.v, 0.05, 0.05)) break;
          var lph = p.h * rc * HK;
          b3cyl(pu, pBy, pv, 0.007 * rc, lph, [0.27, 0.30, 0.34], 4);
          b3box(pu, pBy + lph, pv, 0.040 * rc, 0.022 * rc, 0.040 * rc, stage >= 5 ? [0.45, 0.95, 1.0] : [1.0, 0.90, 0.60], 0);
          break;
        }
        case 'signal': {
          if (!footOK(p.u, p.v, 0.05, 0.05)) break;
          var sph = p.h * rc * HK;
          b3cyl(pu, pBy, pv, 0.006 * rc, sph, [0.23, 0.25, 0.29], 4);
          b3box(pu, pBy + sph, pv, 0.026 * rc, 0.050 * rc, 0.022 * rc, [0.08, 0.09, 0.12], 0);
          var sigOn = (Math.floor(rng() * 3)) % 3;
          b3box(pu, pBy + sph + (sigOn === 0 ? 0.034 : (sigOn === 1 ? 0.017 : 0.002)) * rc, pv + 0.013 * rc, 0.014 * rc, 0.012 * rc, 0.006 * rc, sigOn === 0 ? [1.0, 0.30, 0.26] : (sigOn === 1 ? [1.0, 0.80, 0.30] : [0.35, 0.95, 0.55]), 0);
          break;
        }
        case 'tree': {
          if (!footOK(p.u, p.v, 0.04, 0.04)) break;
          var trr = (p.r || 0.024) * rc;
          b3cyl(pu, pBy, pv, trr * 0.22, trr * 1.2, [0.30, 0.20, 0.12], 5);
          b3cone(pu, pBy + trr * 1.0, pv, trr * 1.05, trr * 2.4, p.kind === 1 ? [0.12, 0.36, 0.20] : [0.16, 0.50, 0.24], 6);
          break;
        }
        default: break;
      }
    }
  }

  var CITY3_EFF_R = { lightning: 0.032, quake: 0.07, smoke: 0.06, meteor: 0.05, volcano: 0.045, blackhole: 0.085, beast: 0.028 };
  function angDist3(aLat, aLon, bLat, bLon) {
    var d = Math.sin(aLat) * Math.sin(bLat) + Math.cos(aLat) * Math.cos(bLat) * Math.cos(aLon - bLon);
    return Math.acos(U.clamp(d, -1, 1));
  }

  function buildCity3D(st, p) {
    if (G.cityG) {
      if (G.cityG.parent) G.cityG.parent.remove(G.cityG);
      G.cityG.traverse(function (n) { if (n.geometry) n.geometry.dispose(); if (n.material) n.material.dispose(); });
    }
    if (G.citySmokes) { for (var si = 0; si < G.citySmokes.length; si++) { var sm = G.citySmokes[si]; if (sm.parent) sm.parent.remove(sm); sm.material.dispose(); } }
    G.citySmokes = [];
    if (G.cityLabels) { G.cityLabels.forEach(function (s) { if (s.parent) s.parent.remove(s); if (s.material.map) s.material.map.dispose(); s.material.dispose(); }); }
    G.cityLabels = [];
    G.cityG = new THREE.Group();
    G.surfGroup.add(G.cityG);
    G.cityList = [];
    var surf = SIM.ensureSurface(p);
    var sea = p.sea || 0;
    var safeCoast = sea > 0.008;
    for (var i = 0; i < p.civs.length; i++) {
      var civ = SIM.civ(st, p.civs[i]);
      if (!civ || !civ.alive) continue;
      var stage = U.clamp(civ.stage | 0, 0, 5);
      for (var k = 0; k < civ.cities.length; k++) {
        var ct = civ.cities[k];
        var rc = cityRcOf(ct.size);
        var sz = U.clamp((ct.size || 0.4), 0.25, 1.25);
        var rng = U.mulberry32((((ct.lat * 99991) ^ (ct.lon * 7717) ^ (stage * 7919)) | 0) >>> 0);
        var n = llPos(ct.lat, ct.lon, 1); n.normalize();
        var east = new THREE.Vector3().crossVectors(new THREE.Vector3(0, 1, 0), n);
        if (east.lengthSq() < 1e-6) east.set(1, 0, 0);
        east.normalize();
        var north = new THREE.Vector3().crossVectors(n, east).normalize();
        var south = north.clone().negate();
        var cSd = SIM.sample(surf, ct.lat, ct.lon);
        if (safeCoast && cSd.h < sea - 0.006) continue; // 바다 한가운데 도시는 그리지 않는다
        var relC = Math.max(0, cSd.h - sea);
        var baseR = 1 + Math.min(0.06, relC * 0.048) + 0.0012;
        var tmpV = new THREE.Vector3();
        function llAtLocal(u, v) {
          tmpV.set(n.x + east.x * (u * rc) + south.x * (v * rc), n.y + east.y * (u * rc) + south.y * (v * rc), n.z + east.z * (u * rc) + south.z * (v * rc)).normalize();
          return posLL(tmpV);
        }
        function landAt(u, v) {
          if (!safeCoast) return true;
          var ll = llAtLocal(u, v);
          var sd = SIM.sample(surf, ll.lat, ll.lon);
          return sd.h > sea + 0.006;
        }
        function footLand(u, v, w, d) {
          if (!safeCoast) return true;
          return landAt(u, v) && landAt(u + w * 0.44, v) && landAt(u - w * 0.44, v) && landAt(u, v + d * 0.44) && landAt(u, v - d * 0.44);
        }
        var elevFn = makeElevFn(n.clone(), east.clone(), south.clone(), rc, relC, surf, sea, safeCoast);
        var localElev = elevFn;
        // ---- 지면: 해안선에 맞춰 육지만 남기는 불규칙 다각형 ----
        var gpos = [], gcol = [];
        function gp(x, y, z, c) { gpos.push(x, y, z); gcol.push(c[0], c[1], c[2]); }
        var segN = 36, edgeR = [];
        for (var sIdx = 0; sIdx < segN; sIdx++) {
          var ang = sIdx / segN * U.TAU;
          var rOk = 1.28;
          if (safeCoast) {
            rOk = 0;
            var cau = Math.cos(ang), sau = Math.sin(ang);
            for (var rr = 0.10; rr <= 1.32; rr += 0.06) {
              if (landAt(cau * rr, sau * rr)) rOk = rr; else break;
            }
          }
          edgeR.push(rOk);
        }
        // 이웃과 평균을 내 부드러운 해안선
        var edgeS = [];
        for (var e1 = 0; e1 < segN; e1++) edgeS[e1] = Math.min(edgeR[e1], (edgeR[(e1 + segN - 1) % segN] + edgeR[e1] + edgeR[(e1 + 1) % segN]) / 3);
        var anyLand = false;
        for (var e2 = 0; e2 < segN; e2++) if (edgeS[e2] > 0.07) anyLand = true;
        if (!anyLand) continue;
        var gcolBase = stage <= 1 ? [0.48, 0.40, 0.28] : (stage === 2 ? [0.44, 0.41, 0.37] : (stage === 3 ? [0.33, 0.31, 0.29] : (stage === 4 ? [0.35, 0.37, 0.40] : [0.07, 0.10, 0.20])));
        var gcolEdge = stage <= 1 ? [0.40, 0.33, 0.23] : (stage === 2 ? [0.37, 0.35, 0.32] : (stage === 3 ? [0.26, 0.25, 0.24] : (stage === 4 ? [0.28, 0.31, 0.34] : [0.05, 0.08, 0.16])));
        var cy0 = localElev(0, 0);
        for (var s2 = 0; s2 < segN; s2++) {
          var a0 = s2 / segN * U.TAU, a1 = (s2 + 1) / segN * U.TAU;
          var r0 = edgeS[s2], r1 = edgeS[(s2 + 1) % segN];
          var p0u = Math.cos(a0) * r0, p0v = Math.sin(a0) * r0, p1u = Math.cos(a1) * r1, p1v = Math.sin(a1) * r1;
          var y0 = localElev(p0u, p0v), y1 = localElev(p1u, p1v);
          var shade = 0.94 + 0.10 * (s2 % 3 === 0 ? 0.5 : 0);
          var cC = [gcolBase[0] * 1.04, gcolBase[1] * 1.04, gcolBase[2] * 1.04];
          var cE0 = [gcolEdge[0] * shade, gcolEdge[1] * shade, gcolEdge[2] * shade];
          gp(0, cy0, 0, cC); gp(p1u * rc, y1, p1v * rc, cE0); gp(p0u * rc, y0, p0v * rc, cE0);
          // (호안 벽·외곽 스커트는 근접에서 톱니처럼 보여 제거 — 해안선은 지면 다각형 자체로 마감)
        }
        // 해안 부두·방파제 (바다 쪽으로 자연스럽게 뻗는 목재 잔교)
        var seaAngs = [];
        for (var e3 = 0; e3 < segN; e3++) if (edgeR[e3] < 0.66 && edgeR[e3] > 0.05 && landAt(Math.cos(e3 / segN * U.TAU) * Math.min(0.2, edgeR[e3] * 0.8), Math.sin(e3 / segN * U.TAU) * Math.min(0.2, edgeR[e3] * 0.8))) seaAngs.push(e3);
        if (safeCoast && seaAngs.length) {
          var pickAngs = [seaAngs[Math.floor(seaAngs.length * 0.25)], seaAngs[Math.floor(seaAngs.length * 0.78)]];
          var doneAng = [];
          for (var pa = 0; pa < pickAngs.length; pa++) {
            var aPi = pickAngs[pa], aa = aPi / segN * U.TAU;
            if (doneAng.some(function (q) { return Math.abs(q - aPi) < 4 || Math.abs(q - aPi) > segN - 4; })) continue;
            doneAng.push(aPi);
            var rStart = edgeS[aPi];
            var midR = Math.min(1.24, rStart + 0.13);
            var pxu = Math.cos(aa) * midR, pzv = Math.sin(aa) * midR;
            b3reset([0.62, 0.45, 0.27]);
            var deckL = 0.24 * rc, deckW = 0.058 * rc;
            b3box(pxu * rc, 0.0012, pzv * rc, deckL, 0.0065 * rc, deckW, [0.52, 0.36, 0.21], -aa);
            // 난간 기둥
            var cosA = Math.cos(aa), sinA = Math.sin(aa);
            for (var qd = 0; qd < 4; qd++) {
              var rq = rStart + 0.015 + qd * 0.065;
              var qx = cosA * rq, qz = sinA * rq;
              b3box(qx * rc - sinA * deckW * 0.42, 0.001, qz * rc + cosA * deckW * 0.42, 0.028 * rc, 0.030 * rc, 0.028 * rc, [0.38, 0.27, 0.16], 0);
              b3box(qx * rc + sinA * deckW * 0.42, 0.001, qz * rc - cosA * deckW * 0.42, 0.028 * rc, 0.030 * rc, 0.028 * rc, [0.38, 0.27, 0.16], 0);
            }
            // 작은 배 한 척 정박
            b3box((pxu + Math.cos(aa + 1.25) * 0.10) * rc, -0.0015, (pzv + Math.sin(aa + 1.25) * 0.10) * rc, 0.16 * rc, 0.016 * rc, 0.055 * rc, [0.86, 0.88, 0.92], -(aa + 1.25));
            for (var qk = 0; qk < gpos.length; qk++) { }
            for (var qp = 0; qp < B3.pos.length; qp += 3) { gpos.push(B3.pos[qp], B3.pos[qp + 1], B3.pos[qp + 2]); gcol.push(B3.col[qp], B3.col[qp + 1], B3.col[qp + 2]); }
          }
        }
        // 가로등·광장 불빛 점 (근접 연출)
        var gGeo = new THREE.BufferGeometry();
        gGeo.setAttribute('position', new THREE.Float32BufferAttribute(gpos, 3));
        gGeo.setAttribute('color', new THREE.Float32BufferAttribute(gcol, 3));
        gGeo.computeVertexNormals();
        var gMat = new THREE.MeshBasicMaterial({ vertexColors: true, side: THREE.DoubleSide, polygonOffset: true, polygonOffsetFactor: -2, polygonOffsetUnits: -2 });
        var gMesh = new THREE.Mesh(gGeo, gMat);
        // ---- 건물: 해안·물속 자리는 건너뛰고 지형 높이에 맞춤 ----
        b3reset([0.8, 0.8, 0.8]);
        var maxR = Math.max(0.35, Math.min(1.30, edgeS.reduce(function (a, b) { return Math.max(a, b); }, 0) * 0.96));
        // 해안 연결 영역(중심에서 이어진 육지 다각형) 밖의 섬·건너편 육지에는 건물을 두지 않는다
        function edgeOK(u, v) {
          if (!safeCoast) return true;
          var rr = Math.hypot(u, v);
          if (rr < 0.06) return true;
          var ang = Math.atan2(v, u); if (ang < 0) ang += U.TAU;
          var f = ang / U.TAU * segN, i0 = Math.floor(f) % segN, i1 = (i0 + 1) % segN, tt = f - Math.floor(f);
          var er = edgeS[i0] * (1 - tt) + edgeS[i1] * tt;
          return rr <= er * 0.93;
        }
        function footLandEdge(u, v, w, d) { return edgeOK(u, v) && footLand(u, v, w, d); }
        var layoutL = null;
        if (stage >= 3 && g.RC2D && g.RC2D.cityLayout) {
          // 산업·현대·우주 도시: 2D 폴백과 같은 대도시 레이아웃을 3D로 세운다
          var coastF = false, coastDirF = null;
          if (safeCoast) {
            var prb3 = rc * 3.6;
            for (var da3 = 0; da3 < 6 && !coastF; da3++) {
              var aa3 = da3 * (U.TAU / 6) + (ct.lat + ct.lon) * 1.7;
              var la3 = ct.lat + Math.sin(aa3) * prb3, lo3 = ct.lon + Math.cos(aa3) * prb3 / Math.max(0.25, Math.cos(ct.lat));
              if (SIM.sample(surf, la3, lo3).h < sea) { coastF = true; coastDirF = aa3; }
            }
          }
          layoutL = g.RC2D.cityLayout(ct, civ, coastF, coastDirF);
          buildLayoutCity3D(layoutL, rc, rng, footLandEdge, localElev);
        } else {
          b3cityBuildings(stage, rng, sz, rc, footLandEdge, maxR, localElev);
        }
        if (!B3.pos.length) {
          // 건물이 하나도 안 들어가면 최소 광장 하나는 남긴다
          b3box(0, 0.0008, 0, rc * 0.20, rc * 0.08, rc * 0.20, [0.58, 0.56, 0.52], 0);
        }
        var sGeo = new THREE.BufferGeometry();
        sGeo.setAttribute('position', new THREE.Float32BufferAttribute(B3.pos, 3));
        sGeo.setAttribute('color', new THREE.Float32BufferAttribute(B3.col, 3));
        sGeo.computeVertexNormals();
        var sMat = new THREE.MeshBasicMaterial({ vertexColors: true, side: THREE.DoubleSide });
        var sMesh = new THREE.Mesh(sGeo, sMat);
        var m4 = new THREE.Matrix4();
        m4.makeBasis(east, n, south);
        var grp = new THREE.Group();
        grp.quaternion.setFromRotationMatrix(m4);
        grp.position.copy(n).multiplyScalar(baseR);
        grp.add(gMesh);
        grp.add(sMesh);
        G.cityG.add(grp);
        var key = 'c' + Math.round(ct.lat * 1e4) + '_' + Math.round(ct.lon * 1e4);
        // v12: 도시 이름 + 시대·카르다쉬프 배지 라벨
        if (g.RC2D) {
          var erC = U.eraOf(civ), kdC = U.kard(st, civ);
          var lblC = labelTex2(civ.name, erC.icon + ' ' + erC.name + ' · ' + (kdC ? kdC.badge : ''), '#ffffff', 'rgba(255,222,160,0.95)');
          var clsC = new THREE.Sprite(new THREE.SpriteMaterial({ map: lblC.tex, transparent: true, depthWrite: false, depthTest: false, opacity: 0.92, sizeAttenuation: false }));
          clsC.scale.set(0.023 * lblC.aspect, 0.021, 1);
          clsC.position.copy(llPos(ct.lat, ct.lon, baseR + rc * 1.0));
          clsC.userData = { cityKey: key };
          G.surfGroup.add(clsC);
          G.cityLabels.push(clsC);
        }
        var fx = G.cityFx3 && G.cityFx3[key];
        if (!fx) fx = G.cityFx3[key] = { seen: {}, shakeUntil: 0, shakeAmp: 0, collapse: 0, smokeUntil: 0, seed: (ct.lat * 7919) | 0 };
        G.cityList.push({ grp: grp, gMat: gMat, sMat: sMat, n: n.clone(), east: east.clone(), south: south.clone(), rc: rc, lat: ct.lat, lon: ct.lon, size: ct.size || 0.4, key: key, fx: fx, smoke: null, baseR: baseR, civId: civ.id, stage: stage, elev: elevFn, L: layoutL });
      }
    }
  }
  G.buildCity3D = buildCity3D;

  function updateCities3D(st, p, v, time, dt) {
    if (!G.cityG) return;
    var effects = SIM.effectsOn(st, p.id) || [];
    var show3d = v.dist < 2.36; // 너무 먼 궤도에서는 도시 메시를 숨긴다(행성 실루엣에 마천루가 튀어나오지 않게)
    G.cityG.visible = show3d;
    if (!show3d) return;
    // 시야 밖 먼 도시는 숨겨 그리기 부담을 줄인다
    var _fLatC, _fLonC;
    if (v.focus && v.focus.lat !== undefined) { _fLatC = v.focus.lat; _fLonC = v.focus.lon; }
    else { var _cp = G.camera.position.clone().normalize(); _fLatC = Math.asin(U.clamp(_cp.y, -1, 1)); _fLonC = Math.atan2(-_cp.z, _cp.x) - (v.spin || 0); }
    var _maxAngC = U.clamp((v.dist - 1) * 2.4 + 0.22, 0.34, 2.4);
    for (var i = 0; i < G.cityList.length; i++) {
      var e = G.cityList[i], fx = e.fx;
      var _dc = Math.sin(_fLatC) * Math.sin(e.lat) + Math.cos(_fLatC) * Math.cos(e.lat) * Math.cos(_fLonC - e.lon);
      e.grp.visible = Math.acos(U.clamp(_dc, -1, 1)) < _maxAngC + e.rc * 1.3;
      for (var k = 0; k < effects.length; k++) {
        var ef = effects[k];
        var rr0 = CITY3_EFF_R[ef.type]; if (!rr0) continue;
        if (fx.seen[ef.id]) continue;
        fx.seen[ef.id] = 1;
        var d = angDist3(ef.lat || 0, ef.lon || 0, e.lat, e.lon);
        var cr = 0.012 + e.size * 0.016;
        if (d > rr0 + cr) continue;
        var ff = U.sat(1 - d / (rr0 + cr));
        fx.shakeUntil = Math.max(fx.shakeUntil || 0, time + 0.9 + 0.9 * ff);
        fx.shakeAmp = Math.max(fx.shakeAmp || 0, 0.6 + ff);
        fx.collapse = Math.min(1, fx.collapse + 0.16 + 0.5 * ff);
        fx.smokeUntil = Math.max(fx.smokeUntil || 0, time + 4.0 + 2.2 * ff);
        if (Object.keys(fx.seen).length > 48) fx.seen = {};
        // 연기 스프라이트 (도시당 3개)
        if (!e.smoke) {
          e.smoke = [];
          for (var si = 0; si < 3; si++) {
            var smat = new THREE.SpriteMaterial({ map: smokeTexture(), color: 0x8f8880, transparent: true, depthWrite: false, opacity: 0 });
            var sp = new THREE.Sprite(smat);
            G.fx.add(sp);
            e.smoke.push(sp);
            G.citySmokes.push(sp);
          }
        }
      }
      var grp = e.grp;
      var ox = 0, oz = 0;
      if (time < (fx.shakeUntil || 0)) {
        var kk = U.sat((fx.shakeUntil - time) / 1.2);
        var amp = (fx.shakeAmp || 1) * kk * e.rc * 0.06;
        ox = Math.sin(time * 61 + fx.seed) * amp;
        oz = Math.cos(time * 53 + fx.seed * 1.7) * amp * 0.7;
      }
      var br = e.baseR || 1;
      grp.position.set(e.n.x * br + e.east.x * ox + e.south.x * oz, e.n.y * br + e.east.y * ox + e.south.y * oz, e.n.z * br + e.east.z * ox + e.south.z * oz);
      var col = U.clamp(fx.collapse, 0, 1);
      grp.scale.set(1, 1 - col * 0.80, 1);
      var dim = 1 - col * 0.34;
      e.sMat.color.setRGB(dim, dim, dim);
      e.gMat.color.setRGB(dim, dim, dim);
      // 연기 애니메이션
      if (e.smoke) {
        var active = time < (fx.smokeUntil || 0);
        var smA = active ? U.sat((fx.smokeUntil - time) / 1.6) : 0;
        for (var sj = 0; sj < e.smoke.length; sj++) {
          var sp2 = e.smoke[sj];
          if (!active) { sp2.visible = false; continue; }
          sp2.visible = true;
          var ph = (time * 0.32 + sj * 0.31 + (fx.seed % 11) * 0.06) % 1;
          var rad = (e.baseR || 1) + ph * 0.055;
          sp2.position.set(e.n.x * rad + e.east.x * Math.sin(time + sj * 2.1) * e.rc * 0.5, e.n.y * rad, e.n.z * rad + e.south.z * Math.cos(time * 0.9 + sj) * e.rc * 0.4);
          var ss = e.rc * (1.3 + ph * 2.6);
          sp2.scale.set(ss, ss, 1);
          sp2.material.opacity = smA * (1 - ph) * 0.55;
        }
      }
    }
    updateCityTraffic(v, time);
  }

  var _dynPool = [];
  function updateCityTraffic(v, time) {
    if (!G.cityList || !G.cityList.length) return;
    var fLat, fLon;
    if (v.focus && v.focus.lat !== undefined) { fLat = v.focus.lat; fLon = v.focus.lon; }
    else { var cp = G.camera.position.clone().normalize(); fLat = Math.asin(U.clamp(cp.y, -1, 1)); fLon = Math.atan2(-cp.z, cp.x); }
    var best = null, bd = 1e9;
    for (var i = 0; i < G.cityList.length; i++) {
      var e = G.cityList[i]; if (!e.L || !e.L.dyn || !e.L.dyn.length) continue;
      var d = Math.sin(fLat) * Math.sin(e.lat) + Math.cos(fLat) * Math.cos(e.lat) * Math.cos(fLon - e.lon);
      var ang = Math.acos(U.clamp(d, -1, 1));
      if (ang < bd) { bd = ang; best = e; }
    }
    if (!best || v.dist > 2.0 || bd > 0.26) { for (var h = 0; h < _dynPool.length; h++) _dynPool[h].visible = false; return; }
    var L = best.L, rc = best.rc, grp = best.grp;
    var items = [];
    for (var di = 0; di < L.dyn.length; di++) {
      var dy = L.dyn[di];
      if (dy.k === 'car') {
        var spanT = dy.span || 1.05;
        var s = ((dy.phase + time * dy.speed) % 1 + 1) % 1, pos = -spanT + s * 2 * spanT;
        if (dy.dir < 0) pos = -pos;
        var u = dy.axis === 0 ? pos : dy.lane, vv = dy.axis === 0 ? dy.lane : pos;
        items.push({ u: u, v: vv, hv: dy.hover ? 0.10 : 0, w: (dy.big ? 0.085 : 0.062), d: (dy.big ? 0.042 : 0.030), h: dy.hover ? 0.018 : 0.030, c: dy.c, rot: dy.axis === 0 ? 0 : Math.PI / 2 });
      } else if (dy.k === 'train') {
        var s3 = ((dy.phase + time * dy.speed) % 1 + 1) % 1, px = -1.05 + s3 * 2.1;
        for (var cw = 0; cw < 4; cw++) items.push({ u: px - cw * 0.11, v: dy.v, hv: 0, w: 0.10, d: 0.045, h: cw === 0 ? 0.070 : 0.055, c: cw === 0 ? [46, 50, 62] : [108, 100, 94], rot: 0 });
      }
    }
    while (_dynPool.length < items.length) {
      var m = new THREE.Mesh(new THREE.BoxGeometry(1, 1, 1), new THREE.MeshBasicMaterial({ color: 0xffffff }));
      m.frustumCulled = false;
      _dynPool.push(m);
    }
    for (var k = 0; k < _dynPool.length; k++) {
      var mesh = _dynPool[k];
      if (k >= items.length) { mesh.visible = false; continue; }
      var it = items[k];
      if (mesh.parent !== grp) grp.add(mesh);
      mesh.visible = true;
      var gy2 = best.elev(it.u, it.v) + rc * (0.010 + it.hv) + it.h * rc * 0.43;
      mesh.position.set(it.u * rc, gy2, it.v * rc);
      mesh.scale.set(it.w * rc, it.h * rc * 0.86, it.d * rc);
      mesh.rotation.y = it.rot;
      mesh.material.color.setRGB(it.c[0] / 255, it.c[1] / 255, it.c[2] / 255);
    }
  }

  /* ---------- 이펙트 ---------- */
  function disposeTree(o) {
    o.traverse && o.traverse(function (n) {
      if (n.geometry) n.geometry.dispose();
      if (n.material) {
        if (n.material.map && n.material.map !== dotTex() && n.material.map !== glowTex() && n.material.map !== cloudTex()) { }
        n.material.dispose();
      }
    });
  }

  var fxObjs = {};
  function ringMat(color, op) {
    return new THREE.MeshBasicMaterial({ color: new THREE.Color(color), transparent: true, opacity: op === undefined ? 0.8 : op, side: THREE.DoubleSide, depthWrite: false, blending: THREE.AdditiveBlending });
  }

  G.syncEffects = function (st, p) {
    var list = SIM.effectsOn(st, p.id);
    var seen = {};
    for (var i = 0; i < list.length; i++) {
      var ef = list[i];
      seen[ef.id] = 1;
      if (!fxObjs[ef.id]) fxObjs[ef.id] = buildEffect(ef, p);
    }
    for (var id in fxObjs) {
      if (!seen[id]) {
        var o = fxObjs[id];
        if (o && o.parent) o.parent.remove(o);
        disposeTree(o);
        delete fxObjs[id];
      }
    }
  };

  function buildEffect(ef, p) {
    var grp = new THREE.Group();
    var anchor = llPos(ef.lat || 0, ef.lon || 0, 1.0);
    var nrm = anchor.clone().normalize();
    var up = new THREE.Vector3(0, 1, 0);
    var q = new THREE.Quaternion().setFromUnitVectors(up, nrm);
    grp.position.copy(anchor);
    grp.quaternion.copy(q);
    ef._grp = grp;
    var color = ef.color || '#ffcf6a';
    if (ef.type === 'meteor') {
      var m = new THREE.Mesh(new THREE.SphereGeometry(0.07, 12, 10), new THREE.MeshBasicMaterial({ color: 0xffe6b0 }));
      m.position.set(0, 1.6, 0); grp.add(m); ef._ball = m;
      var tr = new THREE.Mesh(new THREE.ConeGeometry(0.09, 0.7, 10, 1, true), new THREE.MeshBasicMaterial({ color: 0xff9a4a, transparent: true, opacity: 0.6, blending: THREE.AdditiveBlending, side: THREE.DoubleSide }));
      tr.position.set(0, 1.95, 0); tr.rotation.x = Math.PI; grp.add(tr);
      var rg = new THREE.Mesh(new THREE.RingGeometry(0.01, 0.02, 32), ringMat('#ffd08a', 0.9));
      rg.rotation.x = -Math.PI / 2; rg.position.y = 0.002; grp.add(rg); ef._ring = rg;
      var fl = new THREE.Sprite(new THREE.SpriteMaterial({ map: glowTex(), color: 0xffc070, transparent: true, blending: THREE.AdditiveBlending, depthWrite: false, opacity: 0 }));
      fl.scale.setScalar(0.1); fl.position.y = 0.03; grp.add(fl); ef._flash = fl;
    } else if (ef.type === 'volcano') {
      var cone = new THREE.Mesh(new THREE.ConeGeometry(0.09, 0.22, 14), new THREE.MeshBasicMaterial({ color: 0x2a1a12 }));
      cone.position.y = 0.09; grp.add(cone);
      var lv = new THREE.Mesh(new THREE.ConeGeometry(0.035, 0.16, 10, 1, true), new THREE.MeshBasicMaterial({ color: 0xff7a2a, transparent: true, opacity: 0.9, blending: THREE.AdditiveBlending }));
      lv.position.y = 0.24; grp.add(lv);
      var gl = new THREE.Sprite(new THREE.SpriteMaterial({ map: glowTex(), color: 0xff8a3a, transparent: true, blending: THREE.AdditiveBlending, depthWrite: false, opacity: 0.7 }));
      gl.scale.setScalar(0.5); gl.position.y = 0.1; grp.add(gl);
    } else if (ef.type === 'lightning') {
      var mat = new THREE.LineBasicMaterial({ color: 0xbfe8ff, transparent: true, opacity: 0.95, blending: THREE.AdditiveBlending });
      var pts = [new THREE.Vector3(0, 0, 0)];
      var yy = 0;
      for (var i2 = 0; i2 < 7; i2++) { yy += 0.16; pts.push(new THREE.Vector3((Math.random() - 0.5) * 0.12, yy, (Math.random() - 0.5) * 0.12)); }
      var lg = new THREE.BufferGeometry().setFromPoints(pts);
      var ln = new THREE.Line(lg, mat); grp.add(ln); ef._bolt = ln;
      var f2 = new THREE.Sprite(new THREE.SpriteMaterial({ map: glowTex(), color: 0xd8f4ff, transparent: true, blending: THREE.AdditiveBlending, depthWrite: false, opacity: 0.9 }));
      f2.scale.setScalar(0.55); f2.position.y = 0.06; grp.add(f2); ef._flash = f2;
    } else if (ef.type === 'blackhole') {
      var bh = new THREE.Mesh(new THREE.SphereGeometry(0.075, 20, 16), new THREE.MeshBasicMaterial({ color: 0x000000 }));
      bh.position.y = 0.1; grp.add(bh);
      var disk2 = new THREE.Mesh(new THREE.TorusGeometry(0.13, 0.012, 8, 40), ringMat('#c07dff', 0.9));
      disk2.position.y = 0.1; disk2.rotation.x = Math.PI / 2.2; grp.add(disk2); ef._disk = disk2;
      var gg = new THREE.Sprite(new THREE.SpriteMaterial({ map: glowTex(), color: 0x9a5aff, transparent: true, blending: THREE.AdditiveBlending, depthWrite: false, opacity: 0.75 }));
      gg.scale.setScalar(0.6); gg.position.y = 0.1; grp.add(gg);
      ef._hole = bh;
    } else if (ef.type === 'beast') {
      var body = new THREE.Mesh(new THREE.SphereGeometry(0.05, 10, 8), new THREE.MeshBasicMaterial({ color: 0x140a18 }));
      body.scale.set(1.6, 0.9, 1.1); body.position.y = 0.04; grp.add(body); ef._ball = body;
      var eye = new THREE.Sprite(new THREE.SpriteMaterial({ map: glowTex(), color: 0xff3355, transparent: true, blending: THREE.AdditiveBlending, depthWrite: false }));
      eye.scale.setScalar(0.06); eye.position.set(0.045, 0.055, 0.03); grp.add(eye);
    } else if (ef.type === 'smoke') {
      var gl3 = new THREE.Sprite(new THREE.SpriteMaterial({ map: glowTex(), color: 0xff8a3a, transparent: true, blending: THREE.AdditiveBlending, depthWrite: false, opacity: 0.95 }));
      gl3.scale.setScalar(0.22); gl3.position.y = 0.02; grp.add(gl3); ef._fire = gl3;
      ef._puffs = [];
      for (var sp3 = 0; sp3 < 7; sp3++) {
        var pfm = new THREE.SpriteMaterial({ map: smokeTexture(), color: 0x8f8880, transparent: true, depthWrite: false, opacity: 0 });
        var pf = new THREE.Sprite(pfm);
        pf.position.set((sp3 % 3 - 1) * 0.05, 0.02, ((sp3 >> 1) - 1) * 0.05);
        pf.scale.setScalar(0.07); grp.add(pf); ef._puffs.push(pf);
      }
      var ring3 = new THREE.Mesh(new THREE.RingGeometry(0.06, 0.1, 32), ringMat('#2a1a12', 0.85));
      ring3.rotation.x = -Math.PI / 2; ring3.position.y = 0.004; grp.add(ring3); ef._ring = ring3;
    } else {
      // ring / birth / bless / descend / heal / quake / plague / trade / battle
      var col2 = ef.type === 'plague' ? '#9a3aff' : (ef.type === 'quake' ? '#ffb066' : (ef.type === 'battle' ? '#ff6a3a' : (ef.type === 'trade' ? '#8ef2c8' : (ef.type === 'heal' ? '#8ef2c8' : (ef.type === 'descend' ? '#ffe6a0' : color)))));
      var rg2 = new THREE.Mesh(new THREE.RingGeometry(0.5, 0.56, 48), ringMat(col2, 0.9));
      rg2.rotation.x = -Math.PI / 2; rg2.position.y = 0.01; rg2.scale.setScalar(0.02); grp.add(rg2); ef._ring = rg2;
      if (ef.type === 'birth' || ef.type === 'bless' || ef.type === 'trade' || ef.type === 'descend' || ef.type === 'heal') {
        var beam = new THREE.Mesh(new THREE.CylinderGeometry(0.035, 0.06, 0.7, 12, 1, true),
          new THREE.MeshBasicMaterial({ color: new THREE.Color(col2), transparent: true, opacity: 0.5, blending: THREE.AdditiveBlending, side: THREE.DoubleSide }));
        beam.position.y = 0.35; grp.add(beam); ef._beam = beam;
      }
      if (ef.type === 'battle') {
        var lmat = new THREE.LineBasicMaterial({ color: 0xff8a5a, transparent: true, opacity: 0.9, blending: THREE.AdditiveBlending });
        ef._lasers = [];
        for (var k2 = 0; k2 < 4; k2++) {
          var lg2 = new THREE.BufferGeometry().setFromPoints([new THREE.Vector3(0, 0.02, 0), new THREE.Vector3(0.09, 0.12, 0.05)]);
          var l2 = new THREE.Line(lg2, lmat); grp.add(l2); ef._lasers.push(l2);
        }
      }
    }
    grp.position.set(anchor.x, anchor.y, anchor.z);
    G.fx.add(grp);
    return grp;
  }

  function updateShipFx() {}

  /* ---------- 주민·신 아바타 렌더 (행성 표면) ---------- */
  /* ---------- 3D 인물 모델 (머리·헤어·눈·의상·관절·소품·그림자) ---------- */
  var PGEO = null, PMAT = {};
  function pgeo() {
    if (PGEO) return PGEO;
    PGEO = {
      sph: new THREE.SphereGeometry(1, 16, 12),
      box: new THREE.BoxGeometry(1, 1, 1),
      cyl: new THREE.CylinderGeometry(1, 1, 1, 12),
      cyl6: new THREE.CylinderGeometry(1, 1, 1, 6),
      cone: new THREE.ConeGeometry(1, 1, 12),
      tor: new THREE.TorusGeometry(1, 0.16, 8, 24),
      circle: new THREE.CircleGeometry(1, 22)
    };
    return PGEO;
  }
  function pmat(rgb, opts) {
    opts = opts || {};
    var key = rgb[0].toFixed(2) + ',' + rgb[1].toFixed(2) + ',' + rgb[2].toFixed(2) + '|' + (opts.basic ? 'b' : 'l') + (opts.op !== undefined ? '|' + opts.op : '') + (opts.side === 2 ? '|d' : '');
    if (PMAT[key]) return PMAT[key];
    var col = new THREE.Color(rgb[0], rgb[1], rgb[2]);
    var m;
    if (opts.basic) m = new THREE.MeshBasicMaterial({ color: col });
    else m = new THREE.MeshLambertMaterial({ color: col });
    if (opts.op !== undefined && opts.op < 1) { m.transparent = true; m.opacity = opts.op; m.depthWrite = false; }
    if (opts.side === 2) m.side = THREE.DoubleSide;
    PMAT[key] = m;
    return m;
  }
  function pmesh(parent, geo, rgb, sx, sy, sz, x, y, z, opts) {
    opts = opts || {};
    var m = new THREE.Mesh(pgeo()[geo], pmat(rgb, opts));
    m.position.set(x || 0, y || 0, z || 0);
    m.scale.set(sx || 1, sy || 1, sz || 1);
    if (opts.rotX) m.rotation.x = opts.rotX;
    if (opts.rotY) m.rotation.y = opts.rotY;
    if (opts.rotZ) m.rotation.z = opts.rotZ;
    parent.add(m);
    return m;
  }
  function mix3(a, b, t) { return [a[0] + (b[0] - a[0]) * t, a[1] + (b[1] - a[1]) * t, a[2] + (b[2] - a[2]) * t]; }

  function makePersonModel(per, civ, st, opts) {
    opts = opts || {};
    var root = new THREE.Group();
    var shadow = pmesh(root, 'circle', [0.015, 0.015, 0.03], 0.33, 0.33, 1, 0, 0.006, 0, { op: 0.36, rotX: -Math.PI / 2, side: 2 });
    var inner = new THREE.Group(); root.add(inner);
    var stage = U.clamp(opts.stage || 0, 0, 5);
    var cc = U.hexC((civ && civ.color) || '#8fd8ff'); var civN = [cc[0] / 255, cc[1] / 255, cc[2] / 255];
    var seed = Math.abs((per.traitSeed || 0.31) + (per.id || 0) * 0.137);
    var skinTones = [[0.90, 0.74, 0.58], [0.84, 0.65, 0.48], [0.72, 0.52, 0.36], [0.95, 0.82, 0.68]];
    var skin = skinTones[Math.floor(seed * 7) % skinTones.length];
    var hairCols = [[0.07, 0.055, 0.045], [0.19, 0.12, 0.075], [0.43, 0.29, 0.15], [0.72, 0.65, 0.52], [0.52, 0.52, 0.56], [0.34, 0.14, 0.10]];
    var hairC = hairCols[Math.floor(seed * 13) % hairCols.length];
    var outfit, pantsCol, trim, isArmor = false, isRobe = false, shirtC = null, tieC = null;
    if (stage === 0) { outfit = mix3([0.47, 0.34, 0.22], civN, 0.16); pantsCol = [0.31, 0.22, 0.16]; trim = [0.66, 0.54, 0.36]; }
    else if (stage === 1) { outfit = mix3([0.86, 0.79, 0.61], civN, 0.28); pantsCol = [0.55, 0.43, 0.30]; trim = [0.36, 0.25, 0.15]; }
    else if (stage === 2) {
      if (per.isLeader || per.job === 'warrior') { outfit = [0.55, 0.59, 0.66]; pantsCol = [0.21, 0.23, 0.29]; trim = [0.84, 0.69, 0.35]; isArmor = true; }
      else { outfit = mix3([0.36, 0.26, 0.48], civN, 0.40); pantsCol = [0.22, 0.20, 0.25]; trim = [0.80, 0.69, 0.42]; isRobe = true; }
    }
    else if (stage === 3) { outfit = [0.21, 0.19, 0.19]; pantsCol = [0.18, 0.18, 0.21]; trim = [0.73, 0.70, 0.64]; }
    else if (stage === 4) {
      if (per.isLeader) { outfit = [0.13, 0.15, 0.20]; pantsCol = [0.12, 0.14, 0.18]; trim = [0.74, 0.69, 0.55]; shirtC = [0.83, 0.85, 0.88]; tieC = mix3(civN, [0.72, 0.20, 0.20], 0.45); }
      else { outfit = mix3([0.34, 0.50, 0.72], civN, 0.34); if (seed * 7 % 1 < 0.22) outfit = [0.67, 0.33, 0.26]; if (seed * 11 % 1 < 0.18) outfit = [0.28, 0.52, 0.40]; pantsCol = [0.18, 0.21, 0.29]; trim = [0.88, 0.88, 0.84]; }
    } else { outfit = [0.86, 0.90, 0.95]; pantsCol = [0.68, 0.74, 0.84]; trim = mix3(civN, [0.40, 0.95, 1.0], 0.35); }

    // 다리 (관절 그룹)
    var legL = new THREE.Group(); legL.position.set(-0.112, 0.49, 0); inner.add(legL);
    var legR = new THREE.Group(); legR.position.set(0.112, 0.49, 0); inner.add(legR);
    [legL, legR].forEach(function (lg) {
      pmesh(lg, 'cyl', pantsCol, 0.072, 0.40, 0.072, 0, -0.20, 0);
      pmesh(lg, 'sph', pantsCol, 0.074, 0.06, 0.074, 0, -0.005, 0);
      pmesh(lg, 'box', [0.13, 0.10, 0.09], 0.135, 0.085, 0.23, 0, -0.435, 0.045);
      if (stage >= 3) pmesh(lg, 'box', trim, 0.146, 0.025, 0.235, 0, -0.475, 0.045);
    });
    // 골반·허리
    pmesh(inner, 'cyl', pantsCol, 0.165, 0.13, 0.128, 0, 0.51, 0);
    pmesh(inner, 'cyl', [0.24, 0.18, 0.12], 0.176, 0.055, 0.139, 0, 0.585, 0);
    // 몸통 그룹
    var torsoG = new THREE.Group(); torsoG.position.set(0, 0.58, 0); inner.add(torsoG);
    pmesh(torsoG, 'cyl', outfit, 0.185, 0.34, 0.13, 0, 0.17, 0);
    pmesh(torsoG, 'box', outfit, 0.40, 0.075, 0.155, 0, 0.335, 0);
    if (isArmor) {
      pmesh(torsoG, 'box', [0.68, 0.72, 0.78], 0.23, 0.19, 0.035, 0, 0.21, 0.118);
      pmesh(torsoG, 'box', trim, 0.055, 0.32, 0.025, -0.105, 0.18, 0.115);
      pmesh(torsoG, 'box', trim, 0.055, 0.32, 0.025, 0.105, 0.18, 0.115);
      pmesh(torsoG, 'sph', [0.68, 0.72, 0.78], 0.12, 0.075, 0.09, -0.22, 0.33, 0);
      pmesh(torsoG, 'sph', [0.68, 0.72, 0.78], 0.12, 0.075, 0.09, 0.22, 0.33, 0);
    } else if (isRobe) {
      pmesh(torsoG, 'cyl', mix3(outfit, [0.95, 0.91, 0.78], 0.28), 0.065, 0.36, 0.02, 0, 0.17, 0.125);
      pmesh(torsoG, 'cone', outfit, 0.25, 0.55, 0.19, 0, -0.13, 0);
      pmesh(torsoG, 'cyl', trim, 0.19, 0.03, 0.14, 0, 0.34, 0);
    } else if (shirtC) {
      pmesh(torsoG, 'box', shirtC, 0.105, 0.25, 0.025, 0, 0.24, 0.121);
      pmesh(torsoG, 'box', tieC, 0.032, 0.17, 0.022, 0, 0.23, 0.135);
      pmesh(torsoG, 'box', outfit, 0.035, 0.25, 0.022, -0.06, 0.22, 0.122, { rotZ: -0.09 });
      pmesh(torsoG, 'box', outfit, 0.035, 0.25, 0.022, 0.06, 0.22, 0.122, { rotZ: 0.09 });
    } else if (stage === 4) {
      pmesh(torsoG, 'box', trim, 0.14, 0.14, 0.022, 0, 0.18, 0.122);
      pmesh(torsoG, 'cyl', trim, 0.10, 0.045, 0.10, 0, 0.345, 0.01);
    } else if (stage === 3) {
      pmesh(torsoG, 'box', [0.44, 0.30, 0.21], 0.20, 0.26, 0.025, 0, 0.19, 0.116);
      pmesh(torsoG, 'box', trim, 0.035, 0.30, 0.024, 0, 0.19, 0.131);
      pmesh(torsoG, 'box', outfit, 0.055, 0.48, 0.026, -0.15, 0.13, 0.108);
      pmesh(torsoG, 'box', outfit, 0.055, 0.48, 0.026, 0.15, 0.13, 0.108);
    } else if (stage === 0) {
      pmesh(torsoG, 'tor', trim, 0.18, 0.14, 0.18, 0, 0.335, 0, { rotX: Math.PI / 2 });
      pmesh(torsoG, 'box', [0.30, 0.22, 0.15], 0.07, 0.26, 0.025, 0.11, 0.12, 0.118, { rotZ: 0.3 });
    } else if (stage === 1) {
      pmesh(torsoG, 'box', trim, 0.17, 0.035, 0.025, 0, 0.23, 0.123);
      pmesh(torsoG, 'box', trim, 0.035, 0.28, 0.025, 0, 0.21, 0.124);
    } else if (stage === 5) {
      pmesh(torsoG, 'box', trim, 0.28, 0.045, 0.025, 0, 0.20, 0.126);
      pmesh(torsoG, 'box', [0.22, 0.28, 0.36], 0.32, 0.34, 0.17, 0, 0.18, -0.17);
      pmesh(torsoG, 'box', trim, 0.24, 0.035, 0.025, 0, 0.28, -0.262);
    }
    // 팔 (관절 그룹)
    var armL = new THREE.Group(); armL.position.set(-0.245, 0.87, 0); inner.add(armL);
    var armR = new THREE.Group(); armR.position.set(0.245, 0.87, 0); inner.add(armR);
    [armL, armR].forEach(function (ag) {
      pmesh(ag, 'sph', outfit, 0.082, 0.075, 0.08, 0, 0, 0);
      pmesh(ag, 'cyl', outfit, 0.058, 0.34, 0.058, 0, -0.17, 0);
      pmesh(ag, 'cyl', trim, 0.062, 0.04, 0.062, 0, -0.335, 0);
      pmesh(ag, 'sph', skin, 0.060, 0.068, 0.060, 0, -0.39, 0);
      if (stage === 5) { pmesh(ag, 'cyl', trim, 0.066, 0.05, 0.066, 0, -0.13, 0); }
    });
    // 목·머리
    pmesh(inner, 'cyl', skin, 0.052, 0.10, 0.052, 0, 0.945, 0);
    var headG = new THREE.Group(); headG.position.set(0, 1.06, 0); inner.add(headG);
    pmesh(headG, 'sph', skin, 0.134, 0.154, 0.131, 0, 0, 0);
    pmesh(headG, 'sph', skin, 0.034, 0.054, 0.028, -0.137, -0.006, 0);
    pmesh(headG, 'sph', skin, 0.034, 0.054, 0.028, 0.137, -0.006, 0);
    pmesh(headG, 'sph', skin, 0.028, 0.038, 0.036, 0, -0.012, 0.134);
    // 눈 (흰자+동공+반짝임)
    [-1, 1].forEach(function (sd) {
      pmesh(headG, 'sph', [0.97, 0.97, 0.95], 0.041, 0.030, 0.020, sd * 0.052, 0.024, 0.119);
      pmesh(headG, 'sph', [0.10, 0.11, 0.16], 0.020, 0.022, 0.014, sd * 0.050, 0.023, 0.137);
      pmesh(headG, 'sph', [0.03, 0.03, 0.05], 0.010, 0.012, 0.009, sd * 0.049, 0.022, 0.146);
      pmesh(headG, 'box', hairC, 0.068, 0.014, 0.022, sd * 0.052, 0.063, 0.123, { rotZ: sd * -0.10 });
    });
    pmesh(headG, 'box', [0.42, 0.19, 0.17], 0.066, 0.014, 0.024, 0, -0.062, 0.125);
    // 헤어 스타일
    var hStyle = Math.floor(seed * 17) % 5;
    pmesh(headG, 'sph', hairC, 0.145, 0.108, 0.132, 0, 0.084, -0.030);
    pmesh(headG, 'sph', hairC, 0.118, 0.038, 0.060, 0, 0.114, 0.068);
    if (hStyle === 1) pmesh(headG, 'box', hairC, 0.24, 0.35, 0.075, 0, -0.105, -0.102);
    else if (hStyle === 2) { pmesh(headG, 'sph', hairC, 0.062, 0.062, 0.062, 0, 0.178, -0.085); pmesh(headG, 'box', hairC, 0.20, 0.30, 0.075, 0, -0.075, -0.108); }
    else if (hStyle === 3) { pmesh(headG, 'sph', hairC, 0.045, 0.080, 0.09, -0.128, 0.01, -0.02); pmesh(headG, 'sph', hairC, 0.045, 0.080, 0.09, 0.128, 0.01, -0.02); }
    else if (hStyle === 4) { pmesh(headG, 'cone', hairC, 0.06, 0.11, 0.06, 0.04, 0.185, -0.028, { rotZ: -0.4 }); pmesh(headG, 'cone', hairC, 0.055, 0.09, 0.055, -0.055, 0.18, -0.03, { rotZ: 0.45 }); }
    if (seed > 0.68 && stage <= 3) pmesh(headG, 'sph', hairC, 0.088, 0.065, 0.045, 0, -0.095, 0.078);
    // 직업·시대 모자·투구·장신구
    if (per.job === 'farmer' || stage === 0) {
      pmesh(headG, 'cyl', [0.80, 0.67, 0.39], 0.255, 0.022, 0.255, 0, 0.142, 0, { rotX: 0.04 });
      pmesh(headG, 'cone', [0.86, 0.73, 0.44], 0.17, 0.11, 0.17, 0, 0.19, 0);
    } else if (isArmor && !per.isLeader) {
      pmesh(headG, 'sph', [0.58, 0.62, 0.68], 0.142, 0.125, 0.140, 0, 0.065, -0.01);
      pmesh(headG, 'box', [0.58, 0.62, 0.68], 0.032, 0.10, 0.035, 0, 0.02, 0.134);
    } else if (stage === 3) {
      pmesh(headG, 'cyl', [0.16, 0.14, 0.14], 0.17, 0.05, 0.17, 0, 0.17, 0);
      pmesh(headG, 'cyl', [0.16, 0.14, 0.14], 0.24, 0.022, 0.24, 0, 0.148, 0);
    } else if (stage === 5) {
      pmesh(headG, 'sph', [0.58, 0.86, 1.0], 0.205, 0.215, 0.205, 0, 0.01, 0.012, { op: 0.22, side: 2 });
      pmesh(headG, 'tor', [0.86, 0.90, 0.96], 0.16, 0.16, 0.14, 0, -0.12, 0, { rotX: Math.PI / 2 });
    }
    if (per.isLeader) {
      pmesh(headG, 'cyl', [1.0, 0.82, 0.32], 0.115, 0.055, 0.115, 0, 0.175, 0);
      for (var cr = 0; cr < 5; cr++) {
        var ca = cr / 5 * Math.PI * 2;
        pmesh(headG, 'cone', [1.0, 0.86, 0.40], 0.026, 0.075, 0.026, Math.cos(ca) * 0.09, 0.232, Math.sin(ca) * 0.09);
      }
      pmesh(headG, 'sph', [1.0, 0.42, 0.34], 0.028, 0.028, 0.028, 0, 0.205, 0.105);
      // 망토
      var capeG = new THREE.Group(); capeG.position.set(0, 0.91, -0.10); inner.add(capeG);
      var capeCol = mix3(civN, [0.78, 0.20, 0.24], 0.35);
      if (stage >= 4) capeCol = mix3(civN, [0.16, 0.22, 0.46], 0.45);
      pmesh(capeG, 'box', capeCol, 0.40, 0.60, 0.035, 0, -0.30, 0.0, { rotX: -0.08 });
      pmesh(inner, 'sph', [1.0, 0.84, 0.36], 0.06, 0.06, 0.045, -0.16, 0.91, 0.072);
      pmesh(inner, 'sph', [1.0, 0.84, 0.36], 0.06, 0.06, 0.045, 0.16, 0.91, 0.072);
    }
    // 직업 소품 (오른손)
    if (per.job === 'warrior' || (per.isLeader && stage <= 3 && stage >= 1)) {
      pmesh(armR, 'box', [0.36, 0.24, 0.14], 0.035, 0.16, 0.035, 0.015, -0.38, 0.075, { rotX: 0.5 });
      pmesh(armR, 'box', [0.80, 0.68, 0.32], 0.14, 0.035, 0.045, 0.015, -0.35, 0.14);
      pmesh(armR, 'box', [0.82, 0.86, 0.94], 0.055, 0.52, 0.022, 0.015, -0.62, 0.20, { rotX: 0.5 });
    } else if (per.job === 'priest') {
      pmesh(armR, 'cyl', [0.42, 0.31, 0.19], 0.024, 0.72, 0.024, 0.035, -0.26, 0.04);
      pmesh(armR, 'tor', [1.0, 0.84, 0.40], 0.06, 0.06, 0.06, 0.035, -0.64, 0.04, { rotX: Math.PI / 2 });
    } else if (per.job === 'scholar') {
      pmesh(armR, 'box', [0.35, 0.22, 0.16], 0.19, 0.045, 0.25, 0.01, -0.39, 0.07);
      pmesh(armR, 'box', [0.91, 0.86, 0.74], 0.17, 0.06, 0.23, 0.01, -0.365, 0.07);
    } else if (per.job === 'merchant') {
      pmesh(inner, 'box', [0.50, 0.35, 0.19], 0.22, 0.18, 0.11, 0.20, 0.63, 0.02);
      pmesh(inner, 'box', [0.80, 0.68, 0.34], 0.06, 0.06, 0.035, 0.20, 0.63, 0.08);
    } else if (per.job === 'farmer') {
      pmesh(armR, 'cyl', [0.46, 0.33, 0.19], 0.022, 0.70, 0.022, 0.03, -0.27, 0.04);
      pmesh(armR, 'box', [0.52, 0.54, 0.58], 0.10, 0.035, 0.14, 0.03, -0.60, 0.10);
    }
    return { root: root, inner: inner, shadow: shadow, legL: legL, legR: legR, armL: armL, armR: armR, torsoG: torsoG, headG: headG, seed: seed, stage: stage };
  }

  function makeGodModel() {
    var root = new THREE.Group();
    var shadow = pmesh(root, 'circle', [0.02, 0.015, 0.02], 0.50, 0.50, 1, 0, 0.006, 0, { op: 0.30, rotX: -Math.PI / 2, side: 2 });
    var inner = new THREE.Group(); root.add(inner);
    var gold = [1.0, 0.83, 0.42], goldD = [0.82, 0.62, 0.25], pale = [1.0, 0.95, 0.78], white = [0.98, 0.94, 0.82], cyan = [0.55, 0.90, 1.0];
    // 발밑 구름/광휘
    pmesh(inner, 'cyl', pale, 0.34, 0.09, 0.34, 0, 0.08, 0);
    // 로브 (아래로 퍼지는 천)
    pmesh(inner, 'cone', white, 0.40, 1.05, 0.34, 0, 0.58, 0);
    pmesh(inner, 'cone', goldD, 0.33, 0.72, 0.29, 0, 0.46, 0.015);
    pmesh(inner, 'cyl', white, 0.16, 0.36, 0.12, 0, 0.94, 0);
    pmesh(inner, 'cyl', gold, 0.19, 0.065, 0.15, 0, 0.80, 0);
    pmesh(inner, 'box', gold, 0.42, 0.075, 0.15, 0, 1.10, 0);
    // 가슴 문양
    pmesh(inner, 'sph', [1.0, 0.96, 0.72], 0.055, 0.07, 0.035, 0, 0.98, 0.125, { basic: true });
    pmesh(inner, 'tor', gold, 0.100, 0.100, 0.10, 0, 0.98, 0.133);
    // 망토 날개 (양쪽 관절)
    var capeL = new THREE.Group(); capeL.position.set(-0.20, 1.08, -0.10); inner.add(capeL);
    var capeR = new THREE.Group(); capeR.position.set(0.20, 1.08, -0.10); inner.add(capeR);
    pmesh(capeL, 'box', goldD, 0.34, 0.86, 0.03, -0.12, -0.43, -0.02, { rotZ: 0.14 });
    pmesh(capeR, 'box', goldD, 0.34, 0.86, 0.03, 0.12, -0.43, -0.02, { rotZ: -0.14 });
    pmesh(capeL, 'box', cyan, 0.30, 0.42, 0.025, -0.22, -0.55, -0.06, { rotZ: 0.20 });
    pmesh(capeR, 'box', cyan, 0.30, 0.42, 0.025, 0.22, -0.55, -0.06, { rotZ: -0.20 });
    // 팔·손 (관절)
    var armL = new THREE.Group(); armL.position.set(-0.255, 1.07, 0); inner.add(armL);
    var armR = new THREE.Group(); armR.position.set(0.255, 1.07, 0); inner.add(armR);
    [armL, armR].forEach(function (ag) {
      pmesh(ag, 'sph', white, 0.085, 0.08, 0.085, 0, 0, 0);
      pmesh(ag, 'cyl', white, 0.062, 0.36, 0.062, 0, -0.18, 0);
      pmesh(ag, 'cyl', gold, 0.068, 0.045, 0.068, 0, -0.34, 0);
      pmesh(ag, 'sph', [1.0, 0.96, 0.72], 0.068, 0.075, 0.068, 0, -0.41, 0, { basic: true });
      pmesh(ag, 'sph', [1.0, 0.92, 0.60], 0.11, 0.11, 0.11, 0, -0.41, 0, { basic: true, op: 0.24 });
    });
    // 목·머리
    pmesh(inner, 'cyl', [1.0, 0.95, 0.84], 0.050, 0.10, 0.050, 0, 1.18, 0);
    var headG = new THREE.Group(); headG.position.set(0, 1.335, 0); inner.add(headG);
    pmesh(headG, 'sph', [1.0, 0.96, 0.86], 0.140, 0.162, 0.136, 0, 0, 0);
    pmesh(headG, 'sph', white, 0.150, 0.112, 0.140, 0, 0.085, -0.030);
    pmesh(headG, 'sph', white, 0.120, 0.040, 0.060, 0, 0.112, 0.070);
    pmesh(headG, 'box', white, 0.20, 0.32, 0.068, 0, -0.08, -0.105);
    // 빛나는 눈
    [-1, 1].forEach(function (sd) {
      pmesh(headG, 'sph', [1.0, 0.98, 0.80], 0.030, 0.022, 0.016, sd * 0.052, 0.026, 0.122, { basic: true });
      pmesh(headG, 'sph', [1.0, 0.88, 0.40], 0.056, 0.046, 0.022, sd * 0.052, 0.026, 0.128, { basic: true, op: 0.30 });
      pmesh(headG, 'box', white, 0.072, 0.016, 0.024, sd * 0.052, 0.068, 0.122, { rotZ: sd * -0.10 });
    });
    pmesh(headG, 'box', [0.86, 0.62, 0.30], 0.070, 0.015, 0.026, 0, -0.060, 0.126);
    // 왕관
    pmesh(headG, 'cyl', gold, 0.125, 0.065, 0.125, 0, 0.182, 0);
    for (var k = 0; k < 7; k++) {
      var ka = k / 7 * Math.PI * 2;
      pmesh(headG, 'cone', [1.0, 0.90, 0.52], 0.026, 0.095, 0.026, Math.cos(ka) * 0.10, 0.255, Math.sin(ka) * 0.10);
    }
    pmesh(headG, 'sph', [1.0, 0.98, 0.80], 0.035, 0.045, 0.03, 0, 0.205, 0.112, { basic: true });
    // 후광 고리 (머리 뒤, 회전)
    var haloG = new THREE.Group(); haloG.position.set(0, 1.36, -0.17); inner.add(haloG);
    pmesh(haloG, 'tor', [1.0, 0.88, 0.48], 0.31, 0.31, 0.31, 0, 0, 0, { basic: true });
    pmesh(haloG, 'tor', [1.0, 0.94, 0.70], 0.235, 0.235, 0.235, 0, 0, 0, { basic: true, op: 0.55 });
    for (var hr = 0; hr < 12; hr++) {
      var ha = hr / 12 * Math.PI * 2;
      pmesh(haloG, 'cone', [1.0, 0.90, 0.52], 0.022, 0.14, 0.022, Math.cos(ha) * 0.40, Math.sin(ha) * 0.40, 0, { basic: true, rotZ: ha - Math.PI / 2 });
    }
    return { root: root, inner: inner, shadow: shadow, armL: armL, armR: armR, headG: headG, haloG: haloG, capeL: capeL, capeR: capeR };
  }

  /* ---------- 지면 기준점(도시 평면/행성 표면) — 인물·신·카메라가 같은 바닥을 쓴다 ---------- */
  G.groundAnchor = function (p, lat, lon) {
    var bestC = null, bd = 1e9, bu = 0, bv = 0, ci;
    if (G.cityList) {
      for (ci = 0; ci < G.cityList.length; ci++) {
        var c = G.cityList[ci]; if (!c.elev) continue;
        var dLat = lat - c.lat, dLon = (lon - c.lon) * Math.cos(c.lat);
        if (dLon > Math.PI) dLon -= U.TAU; else if (dLon < -Math.PI) dLon += U.TAU;
        var u = dLon / c.rc, v = -dLat / c.rc;
        var rr = Math.hypot(u, v);
        if (rr < 1.0 && rr < bd) { bd = rr; bestC = c; bu = u; bv = v; }
      }
    }
    if (bestC) {
      var pos = bestC.grp.position.clone().addScaledVector(bestC.east, bu * bestC.rc).addScaledVector(bestC.n, bestC.elev(bu, bv) + 0.00025).addScaledVector(bestC.south, bv * bestC.rc);
      return { pos: pos, up: bestC.n.clone(), rc: bestC.rc, city: bestC, u: bu, v: bv };
    }
    var cl = Math.cos(lat);
    var v3 = new THREE.Vector3(cl * Math.cos(lon), Math.sin(lat), -cl * Math.sin(lon)).normalize();
    return { pos: v3.clone().multiplyScalar(personRadius(p, lat, lon)), up: v3, rc: 0.045, city: null };
  };

  function avoidBuilding3D(city, lookAtP, camPos) {
    var L = city.L; if (!L) return camPos;
    var rc = city.rc, gp = city.grp.position, e = city.east, so = city.south, n = city.n;
    var d = new THREE.Vector3(), q = new THREE.Vector3();
    var props = L.props;
    var lastOK = 1;
    for (var s = 1; s <= 8; s++) {
      var f = s / 8;
      q.set(lookAtP.x + (camPos.x - lookAtP.x) * f, lookAtP.y + (camPos.y - lookAtP.y) * f, lookAtP.z + (camPos.z - lookAtP.z) * f);
      d.copy(q).sub(gp);
      var lu = d.dot(e) / rc, lv = d.dot(so) / rc, lh = d.dot(n) / rc;
      var blocked = false;
      for (var i = 0; i < props.length; i++) {
        var pr = props[i], kk = pr.k;
        if (kk !== 'bld' && kk !== 'landmark' && kk !== 'factory' && kk !== 'clocktower' && kk !== 'dome' && kk !== 'spire' && kk !== 'rocket') continue;
        var hw = (pr.w || (pr.r ? pr.r * 2 : 0.14)) * 0.5 + 0.02, hd = (pr.d || (pr.r ? pr.r * 2 : 0.14)) * 0.5 + 0.02;
        if (Math.abs(lu - pr.u) < hw && Math.abs(lv - pr.v) < hd && lh < (pr.h || 0.1) * HK_CITY + 0.03) { blocked = true; break; }
      }
      if (blocked) break;
      lastOK = f;
    }
    if (lastOK >= 0.99) return camPos;
    var f2 = Math.max(0.14, lastOK - 0.06);
    return new THREE.Vector3(lookAtP.x + (camPos.x - lookAtP.x) * f2, lookAtP.y + (camPos.y - lookAtP.y) * f2, lookAtP.z + (camPos.z - lookAtP.z) * f2);
  }

  /* ---------- 주민·신 아바타 렌더 (행성 표면) ---------- */
  function updateLife3D(st, p, v, time, dt) {
    var grp = G.lifeGrp;
    if (!grp) return;
    G.lifeList.length = 0;
    var people = p._people;
    var show = !!people && people.length > 0 && v.dist < 2.36;
    grp.visible = show;
    var selId = v.selPerson || 0;

    var selCiv = (!st.possess || !st.possess.on) ? (v.selCiv ? SIM.civ(st, v.selCiv) : null) : null;
    if (selCiv && (!selCiv.alive || selCiv.planetId !== p.id)) selCiv = null;
    if (selCiv) {
      if (!G.civRing3D) {
        G.civRing3D = new THREE.Sprite(new THREE.SpriteMaterial({ map: ringTexture(), color: 0xffe6a0, transparent: true, depthWrite: false, depthTest: false, opacity: 0.95, blending: THREE.AdditiveBlending }));
        G.surfGroup.add(G.civRing3D);
      }
      var cr = personRadius(p, selCiv.homeLat, selCiv.homeLon) + 0.002;
      G.civRing3D.position.copy(llPos(selCiv.homeLat, selCiv.homeLon, cr));
      var kc = Math.max(0.55, (v.dist - 1) * 0.55);
      var crc = cityRcAt(st, p, selCiv.homeLat, selCiv.homeLon);
      var cs = (crc * 0.66 + crc * 0.06 * Math.sin(time * 4)) * kc;
      G.civRing3D.material.color.set(selCiv.color || '#ffe6a0');
      G.civRing3D.material.opacity = 0.55;
      G.civRing3D.scale.set(cs, cs * 0.5, 1);
      G.civRing3D.visible = true;
    } else if (G.civRing3D) G.civRing3D.visible = false;

    if (show) {
      var bubbleCands = [];
      var zK = U.clamp((v.dist - 1.02) / 0.42, 0.28, 1);
      var cLat = U.clamp(v.pitch, -1.4, 1.4), cLon = -Math.PI / 2 - (v.spin || 0);
      var horizon = Math.acos(U.clamp(1 / Math.max(1.0001, v.dist), -1, 1));
      if (v.focus) { cLat = v.focus.lat; cLon = v.focus.lon; horizon = 1.9; }
      // 시야 밖 먼 인물은 그리지 않아 3D 모델 비용을 아낀다 (가까운 40명까지)
      var peopleList = people;
      if (v.focus && people.length > 40) {
        var tmpP = people.slice().sort(function (a, b) {
          var da = Math.acos(U.clamp(Math.sin(a.lat) * Math.sin(cLat) + Math.cos(a.lat) * Math.cos(cLat) * Math.cos(a.lon - cLon), -1, 1));
          var db = Math.acos(U.clamp(Math.sin(b.lat) * Math.sin(cLat) + Math.cos(b.lat) * Math.cos(cLat) * Math.cos(b.lon - cLon), -1, 1));
          return da - db;
        });
        peopleList = tmpP.slice(0, 40);
      }
      var basisE = new THREE.Vector3(), basisS = new THREE.Vector3(), basisN = new THREE.Vector3(), tmpN = new THREE.Vector3();
      var m4 = new THREE.Matrix4(), q4 = new THREE.Quaternion();
      var _footV = new THREE.Vector3(), _footV2 = new THREE.Vector3(), _upRad = new THREE.Vector3();
      function placePerson(per, jumpH, out) {
        var bestC = null, bd = 1e9, bu = 0, bv = 0, ci;
        for (ci = 0; ci < G.cityList.length; ci++) {
          var c = G.cityList[ci]; if (!c.elev) continue;
          var dLat = per.lat - c.lat, dLon = (per.lon - c.lon) * Math.cos(c.lat);
          if (dLon > Math.PI) dLon -= U.TAU; else if (dLon < -Math.PI) dLon += U.TAU;
          var u = dLon / c.rc, v = -dLat / c.rc;
          var rr = Math.hypot(u, v);
          if (rr < 1.0 && rr < bd) { bd = rr; bestC = c; bu = u; bv = v; }
        }
        if (bestC) {
          var y = bestC.elev(bu, bv) + 0.00025 + jumpH;
          out.copy(bestC.grp.position).addScaledVector(bestC.east, bu * bestC.rc).addScaledVector(bestC.n, y).addScaledVector(bestC.south, bv * bestC.rc);
          return { rc: bestC.rc, city: bestC };
        }
        _upRad.set(Math.cos(per.lat) * Math.cos(per.lon), Math.sin(per.lat), -Math.cos(per.lat) * Math.sin(per.lon));
        out.copy(_upRad).multiplyScalar(personRadius(p, per.lat, per.lon) + jumpH);
        return { rc: per.rc || 0.045, city: null };
      }
      var fPer = (st.possess && st.possess.on && p._pmap) ? p._pmap[st.possess.personId] : null;
      for (var i = 0; i < peopleList.length; i++) {
        var per = peopleList[i];
        var civP = SIM.civ(st, per.civId);
        var stageP = civP ? U.clamp(civP.stage | 0, 0, 5) : 0;
        var isPoss = !!(st.possess && st.possess.on && st.possess.personId === per.id);
        // 빙의 중에는 카메라 바로 앞을 가로막는 주변 군중을 잠시 숨겨 조작 대상을 또렷하게 보여 준다
        if (fPer && !isPoss) {
          var dFoc = Math.acos(U.clamp(Math.sin(per.lat) * Math.sin(fPer.lat) + Math.cos(per.lat) * Math.cos(fPer.lat) * Math.cos(per.lon - fPer.lon), -1, 1));
          if (dFoc < Math.max(0.006, (per.rc || 0.045) * 0.28)) {
            var rc0 = G.lifePool[per.id];
            if (rc0) { rc0.model.root.visible = false; rc0.lab.visible = false; rc0.bub.visible = false; }
            continue;
          }
        }
        var key = stageP + '|' + per.job + '|' + (per.isLeader ? 1 : 0) + '|' + per.species;
        var rec = G.lifePool[per.id];
        if (!rec || rec.key !== key) {
          if (rec && rec.model && rec.model.root.parent) rec.model.root.parent.remove(rec.model.root);
          if (rec) { if (rec.lab.parent) rec.lab.parent.remove(rec.lab); if (rec.bub.parent) rec.bub.parent.remove(rec.bub); }
          var model = makePersonModel(per, civP, st, { stage: stageP });
          grp.add(model.root);
          var lab = new THREE.Sprite(new THREE.SpriteMaterial({ map: textSprite(' ', '#fff').tex, transparent: true, depthWrite: false, depthTest: true, opacity: 0.95 }));
          lab.center.set(0.5, 0); grp.add(lab);
          var bub = new THREE.Sprite(new THREE.SpriteMaterial({ map: bubbleSprite(' ', '#fff').tex, transparent: true, depthWrite: false, depthTest: false, opacity: 1 }));
          bub.center.set(0.5, 0); bub.visible = false; grp.add(bub);
          rec = { key: key, model: model, lab: lab, bub: bub, labKey: '', bubKey: '', animT: Math.random() * 6, spd: 0, plat: per.lat, plon: per.lon, faceYaw: per._faceYaw || 0, seed: model.seed };
          G.lifePool[per.id] = rec;
        }
        var dVis = Math.acos(U.clamp(Math.sin(per.lat) * Math.sin(cLat) + Math.cos(per.lat) * Math.cos(cLat) * Math.cos(per.lon - cLon), -1, 1));
        if (dVis > horizon * 0.985) {
          rec.model.root.visible = false; rec.lab.visible = false; rec.bub.visible = false;
          continue;
        }
        var down = per.down || per.hp <= 0;
        var jumpH = isPoss ? (per.jumpH || 0) : 0;
        var rGround = personRadius(p, per.lat, per.lon);
        var plInfo = placePerson(per, jumpH, _footV);
        var rcP = plInfo.rc;
        var modelH = rcP * 0.060 * (per.isLeader ? 1.08 : 1) * (isPoss ? 1.04 : 1);
        // 이동·방향 추적
        var dl = per.lat - rec.plat, dn = (per.lon - rec.plon) * Math.cos(per.lat);
        var md = Math.hypot(dl, dn);
        rec.plat = per.lat; rec.plon = per.lon;
        var spd = md / Math.max(0.001, dt);
        rec.spd += (spd - rec.spd) * 0.30;
        var moving = rec.spd > 0.003 && !down;
        if (md > 1e-7) {
          var fy = Math.atan2(dn, dl);
          rec.faceYaw = fy;
        }
        if (isPoss && per._faceYaw !== undefined) rec.faceYaw = per._faceYaw;
        var isRun = !!per._run || rec.spd > 0.085;
        rec.animT += dt * (moving ? (isRun ? 13 : 8.5) : 1.7);

        // 모델 배치
        var m = rec.model;
        m.root.visible = true;
        tmpN.set(Math.cos(per.lat) * Math.cos(per.lon), Math.sin(per.lat), -Math.cos(per.lat) * Math.sin(per.lon));
        basisE.crossVectors(new THREE.Vector3(0, 1, 0), tmpN); if (basisE.lengthSq() < 1e-8) basisE.set(1, 0, 0); basisE.normalize();
        basisN.crossVectors(tmpN, basisE).normalize(); basisS.copy(basisN).negate();
        m4.makeBasis(basisE, tmpN, basisS); q4.setFromRotationMatrix(m4);
        var bob = moving ? Math.abs(Math.sin(rec.animT)) * 0.012 : Math.sin(rec.animT * 0.6) * 0.005;
        m.root.position.copy(_footV);
        m.root.quaternion.copy(q4);
        if (down) {
          m.root.scale.setScalar(modelH * 0.88);
          m.inner.rotation.z = 1.42; m.inner.rotation.y = rec.faceYaw;
        } else {
          m.root.scale.setScalar(modelH);
          m.inner.rotation.z = 0;
          m.inner.rotation.y = rec.faceYaw;
          m.inner.position.y = bob * 0.35;
        }
        // 팔다리 애니메이션
        if (!down) {
          var swing = moving ? Math.sin(rec.animT) * (isRun ? 0.88 : 0.55) : 0;
          var jumpK = U.clamp(jumpH / (rcP * PERSON_H_RC * 0.42), 0, 1);
          m.legL.rotation.x = swing + jumpK * 0.55;
          m.legR.rotation.x = -swing - jumpK * 0.15;
          m.armL.rotation.x = -swing * 0.85 - jumpK * 0.35;
          m.armR.rotation.x = swing * 0.85 - jumpK * 0.35;
          m.armL.rotation.z = 0.06 + jumpK * 0.25;
          m.armR.rotation.z = -0.06 - jumpK * 0.25;
          if (per.mode === 'talk') {
            m.armR.rotation.x = -0.85 + Math.sin(time * 5 + rec.seed) * 0.28;
            m.armR.rotation.z = -0.15;
          }
          var swUntil = per.swingUntil || 0;
          if (swUntil > time * 1000) {
            var sp = U.clamp(1 - (swUntil - time * 1000) / 480, 0, 1);
            m.armR.rotation.x = -Math.sin(sp * Math.PI) * 2.1;
            m.armR.rotation.z = -0.35 * Math.sin(sp * Math.PI);
          }
          if (isPoss) { m.inner.rotation.z = Math.sin(rec.animT * 0.9) * 0.012 * (moving ? 1 : 0); }
          m.headG.rotation.y = (moving ? 0 : Math.sin(time * 1.3 + rec.seed * 9) * 0.16);
          m.torsoG.position.y = 0.58 + (moving ? Math.sin(rec.animT * 2) * 0.004 : Math.sin(rec.animT * 0.6) * 0.003);
        }
        // 이름표
        var labText = (per.isLeader ? '👑 ' + per.name + ' ' + per.title : per.name) + (isPoss ? ' · 빙의 중' : '');
        var focalLife = !!v.focus;
        var showLab = !down && !G.hudOff && (per.id === selId || isPoss || per.isLeader || (!focalLife && v.dist < 2.7));
        rec.lab.visible = showLab;
        if (showLab) {
          var lk = labText + (isPoss ? 'g' : (per.isLeader ? 'y' : 'w'));
          if (rec.labKey !== lk) {
            rec.labKey = lk;
            var lt = textSprite(labText, isPoss ? '#ffe6a0' : (per.isLeader ? '#ffd76a' : '#eef4ff'), isPoss || per.isLeader);
            rec.lab.material.map = lt.tex; rec.lab.material.needsUpdate = true;
            rec.lab.userData.aspect = lt.aspect;
          }
          var camDl = Math.max(0.004, (v.dist - 1) * 1.25);
          var lh = Math.min(camDl * 0.026, Math.max(modelH * 0.90, camDl * 0.012)) * (per.isLeader ? 1.08 : 1) * (isPoss ? 1.06 : 1);
          rec.lab.scale.set(lh * (rec.lab.userData.aspect || 3), lh, 1);
          rec.lab.position.copy(_footV).addScaledVector(tmpN, modelH * 1.42);
        }
        // 말풍선
        if (!G.hudOff && per.bubbleT > 0 && per.bubble && v.dist < 2.5) {
          if (rec.bubKey !== per.bubble) {
            rec.bubKey = per.bubble;
            var bt = bubbleSprite(per.bubble, 'rgba(233,197,131,0.85)');
            rec.bub.material.map = bt.tex; rec.bub.material.needsUpdate = true;
            rec.bub.userData.aspect = bt.aspect;
          }
          var camDb = Math.max(0.004, (v.dist - 1) * 1.25);
          var bh = Math.max(camDb * 0.085 * zK, modelH * 0.95 * zK);
          rec.bub.visible = false;
          rec.bub.material.opacity = Math.min(1, per.bubbleT * 3);
          rec.bub.scale.set(bh * (rec.bub.userData.aspect || 3), bh, 1);
          rec.bub.position.copy(_footV).addScaledVector(tmpN, modelH * 1.75 + bh * 0.5);
          bubbleCands.push({ rec: rec, d: dVis + (per.isLeader ? -0.02 : 0), lat: per.lat, lon: per.lon });
        } else rec.bub.visible = false;
        G.lifeList.push({ id: per.id, obj: m.root, hWorld: modelH * 1.25 });
      }
      bubbleCands.sort(function (a, b) { return a.d - b.d; });
      var chosenB = [];
      var sepRad = Math.min(0.16, 95 * Math.max(0.1, v.dist - 1) / ((G.h / 2) / Math.tan(26 * Math.PI / 180)));
      var passB;
      for (passB = 0; passB < 2 && chosenB.length < 5; passB++) {
        for (var bi = 0; bi < bubbleCands.length && chosenB.length < 5; bi++) {
          var cb = bubbleCands[bi];
          if (cb.rec.bub.visible) continue;
          var okb = passB === 1;
          if (passB === 0) {
            okb = true;
            for (var cj = 0; cj < chosenB.length; cj++) {
              var dd0 = Math.acos(U.clamp(Math.sin(cb.lat) * Math.sin(chosenB[cj].lat) + Math.cos(cb.lat) * Math.cos(chosenB[cj].lat) * Math.cos(cb.lon - chosenB[cj].lon), -1, 1));
              if (dd0 < sepRad) { okb = false; break; }
            }
          }
          if (okb) { cb.rec.bub.visible = true; chosenB.push(cb); }
        }
      }
      // 선택한 사람 표식
      if (selId && p._pmap && p._pmap[selId]) {
        var selP = p._pmap[selId];
        if (!G.selRing3D) {
          G.selRing3D = new THREE.Sprite(new THREE.SpriteMaterial({ map: ringTexture(), color: 0xffd76a, transparent: true, depthWrite: false, depthTest: false, opacity: 0.62, blending: THREE.AdditiveBlending }));
          grp.add(G.selRing3D);
        }
        var srI = placePerson(selP, isPoss ? (selP.jumpH || 0) : 0, _footV2);
        var sw = srI.rc * PERSON_H_RC * (0.62 + 0.04 * Math.sin(time * 5));
        G.selRing3D.visible = true;
        G.selRing3D.position.copy(_footV2).addScaledVector(tmpN, srI.rc * 0.010);
        G.selRing3D.scale.set(sw, sw * 0.5, 1);
      } else if (G.selRing3D) G.selRing3D.visible = false;
    }
    updateAvatar3D(st, p, v, time, dt);
  }

  function updateAvatar3D(st, p, v, time, dt) {
    var av = st.avatar;
    if (!av || !av.on || av.planetId !== p.id) {
      if (G.avGrp) G.avGrp.visible = false;
      return;
    }
    if (!G.avGrp) {
      G.avGrp = new THREE.Group();
      var glow = new THREE.Sprite(new THREE.SpriteMaterial({ map: glowTex(), color: 0xffe6a0, transparent: true, blending: THREE.AdditiveBlending, depthWrite: false, opacity: 0.8 }));
      G.avGrp.add(glow); G.avGrp.userData.glow = glow;
      var ring = new THREE.Sprite(new THREE.SpriteMaterial({ map: ringTexture(), color: 0xfff0b0, transparent: true, depthWrite: false, depthTest: false, opacity: 1, blending: THREE.AdditiveBlending }));
      G.avGrp.add(ring); G.avGrp.userData.ring = ring;
      var beam = new THREE.Mesh(new THREE.CylinderGeometry(0.04, 0.075, 1, 16, 1, true), new THREE.MeshBasicMaterial({ color: 0xffe6a0, transparent: true, opacity: 0.4, blending: THREE.AdditiveBlending, side: THREE.DoubleSide, depthWrite: false }));
      G.avGrp.add(beam); G.avGrp.userData.beam = beam;
      var gm = makeGodModel();
      G.avGrp.add(gm.root); G.avGrp.userData.model = gm;
      G.surfGroup.add(G.avGrp);
    }
    var size = av.size || 1;
    var ancA = G.groundAnchor(p, av.lat, av.lon);
    var rcA = ancA.rc;
    var hover = av.flying ? rcA * 0.10 * Math.min(5, size) : 0;
    var bobFly = av.flying ? Math.sin(time * 2.6) * rcA * 0.03 : 0;
    var ud = G.avGrp.userData;
    var baseH = rcA * 0.0606 * size;
    var gm2 = ud.model;
    var nrm = ancA.up;
    var east = new THREE.Vector3().crossVectors(new THREE.Vector3(0, 1, 0), nrm); if (east.lengthSq() < 1e-8) east.set(1, 0, 0); east.normalize();
    var north = new THREE.Vector3().crossVectors(nrm, east).normalize();
    var south = north.clone().negate();
    var m4 = new THREE.Matrix4(); m4.makeBasis(east, nrm, south);
    gm2.root.position.copy(ancA.pos).addScaledVector(nrm, hover + bobFly);
    gm2.root.quaternion.setFromRotationMatrix(m4);
    gm2.root.scale.setScalar(baseH);
    gm2.root.visible = true;
    // 애니메이션: 부유·날갯짓(망토)·양팔·후광 회전
    var fy = av._faceYaw || 0;
    gm2.inner.rotation.y = fy;
    gm2.inner.rotation.z = Math.sin(time * 1.4) * 0.025 + (av.flying ? Math.sin(time * 2.2) * 0.05 : 0);
    gm2.inner.position.y = 0.02 + Math.sin(time * 1.8) * 0.025 + (av.flying ? 0.05 : 0);
    gm2.armL.rotation.z = 0.22 + Math.sin(time * 1.5) * 0.10 + (av.flying ? 0.55 : 0);
    gm2.armR.rotation.z = -0.22 - Math.sin(time * 1.5 + 0.8) * 0.10 - (av.flying ? 0.55 : 0);
    gm2.armL.rotation.x = -0.28 + Math.sin(time * 1.2) * 0.08;
    gm2.armR.rotation.x = -0.28 - Math.sin(time * 1.2 + 1) * 0.08;
    gm2.haloG.rotation.z = time * 0.28;
    gm2.haloG.scale.setScalar(1 + 0.025 * Math.sin(time * 3.2));
    gm2.capeL.rotation.z = 0.05 + Math.sin(time * 2.1) * 0.10 + (av.flying ? 0.22 : 0);
    gm2.capeR.rotation.z = -0.05 - Math.sin(time * 2.1 + 0.7) * 0.10 - (av.flying ? 0.22 : 0);
    gm2.headG.rotation.y = Math.sin(time * 0.8) * 0.10;
    ud.glow.position.copy(ancA.pos).addScaledVector(nrm, hover + bobFly + baseH * 0.65);
    var gsz = baseH * (2.3 + 0.25 * Math.sin(time * 3));
    ud.glow.scale.set(gsz, gsz, 1);
    ud.ring.position.copy(ancA.pos).addScaledVector(nrm, hover + 0.0004);
    var rs = baseH * (1.35 + 0.12 * Math.sin(time * 4));
    ud.ring.scale.set(rs, rs * 0.42, 1);
    var beamH = 0.10 + 0.022 * Math.min(8, size);
    var beamW = 0.26 + 0.10 * Math.min(6, size);
    ud.beam.visible = false; // 근접 3D에서는 후광·글로우로 충분하고 큰 반투명 기둥은 배경을 가려 제거
    G.avGrp.visible = true;
  }
  G.setOffsetY = function (px) { G.offY = px || 0; };

  /* ---------- 매 프레임 ---------- */
  G.render = function (st, view, time, dt) {
    if (!G.ok) return;
    var cam = G.camera;
    var v = view;
    // 패널(시트)이 화면을 가리면 행성 중심을 가리지 않은 곳으로 옮긴다
    var offY = G.offY || 0;
    if (offY !== G._offApplied) {
      G._offApplied = offY;
      if (offY) cam.setViewOffset(G.w, G.h, 0, -offY, G.w, G.h); else cam.clearViewOffset();
      cam.updateProjectionMatrix();
    }
    // 카메라
    var dist = v.dist, yaw = v.yaw, pitch = v.pitch;
    cam.up.set(0, 1, 0); cam.near = 0.01;
    cam.position.set(
      Math.cos(pitch) * Math.sin(yaw) * dist,
      Math.sin(pitch) * dist,
      Math.cos(pitch) * Math.cos(yaw) * dist
    );
    cam.lookAt(0, 0, 0);
    // 은하 회전
    if (G.level === 'universe') {
      for (var i = 0; i < G.uni.children.length; i++) {
        var ch = G.uni.children[i];
        if (ch.userData.gal) { ch.rotation.y += ch.userData.spin * dt; }
      }
    }
    if (G.level === 'galaxy' && G.galGalaxy) {
      var gg = G.galGalaxy;
      if (G.galCloud) G.galCloud.rotation.y += gg.spin * dt * 0.6;
      // 행성 공전
      gg.systems.forEach(function (sys) {
        sys.planets.forEach(function (p, idx) {
          if (!p._mesh || !p._orb) return;
          var a = p.orbitA + st.time * p.orbitSpeed * 0.35;
          var sc = G.galScale;
          var orbK = sys.orbitK || 0.22;
          p._mesh.position.set(
            sys.x * sc + Math.cos(a) * p.orbitR * orbK,
            sys.y * sc + Math.sin(a) * p.orbitR * orbK * Math.sin(p.incl + 0.4) * 0.5,
            sys.z * sc + Math.sin(a) * p.orbitR * orbK
          );
          p._orb.position.set(sys.x * sc, sys.y * sc, sys.z * sc);
        });
      });
      updateShipsGalaxy(st, gg);
      if (G._galMarks) G._galMarks.forEach(function (mk) {
        if (mk.p && mk.p._mesh) mk.sprite.position.set(mk.p._mesh.position.x + 0.05, mk.p._mesh.position.y + 0.045, mk.p._mesh.position.z);
      });
      if (G._galHudLabels) {
        for (var gli = 0; gli < G._galHudLabels.length; gli++) {
          var glb = G._galHudLabels[gli];
          glb.visible = !G.hudOff;
          if (glb.userData && glb.userData.planetId) {
            for (var gmi = 0; gmi < G._galMarks.length; gmi++) {
              var gmk = G._galMarks[gmi];
              if (gmk.planetId === glb.userData.planetId && gmk.p._mesh) { glb.position.set(gmk.p._mesh.position.x + 0.055, gmk.p._mesh.position.y + glb.userData.off, gmk.p._mesh.position.z); break; }
            }
          }
        }
      }
    }
    if (G.level === 'system' && G.sys) {
      for (var si = 0; si < G.sysPlanets.length; si++) {
        var rec = G.sysPlanets[si], sp = rec.p;
        var sa = sp.orbitA + st.time * sp.orbitSpeed * 0.35;
        var sx2 = Math.cos(sa) * sp.orbitR, sz2 = Math.sin(sa) * sp.orbitR, sy2 = Math.sin(sa) * sp.orbitR * Math.sin(sp.incl) * 0.7;
        rec.mesh.position.set(sx2, sy2, sz2);
        rec.mesh.rotation.y = time * (0.22 + (si % 4) * 0.05) + si;
        rec.label.position.set(sx2, sy2 + rec.R3 + 0.14, sz2);
        var lk = U.clamp(dist / 7.5, 0.5, 2.8);
        rec.label.scale.set(0.115 * lk * rec.label.userData.aspect, 0.115 * lk, 1);
        rec.label.visible = dist < 26 && !G.hudOff;
        for (var mi = 0; mi < rec.moons.length; mi++) {
          var mm = rec.moons[mi], md = mm.data;
          var ma = md.phase + time * md.speed * 0.8;
          var mr = rec.R3 * (md.dist * 0.62);
          mm.mesh.position.set(sx2 + Math.cos(ma) * mr, sy2 + Math.sin(ma * 0.6) * mr * 0.18, sz2 + Math.sin(ma) * mr);
        }
      }
      if (G.flares) {
        for (var f = 0; f < G.flares.length; f++) {
          var fl = G.flares[f], u = fl.userData;
          var ang = u.a + time * u.sp * 0.3;
          var fr = 0.64;
          fl.position.set(Math.cos(ang) * fr, Math.sin(ang * 0.8 + u.ph) * fr * u.elev, Math.sin(ang) * fr);
          var puls = 0.8 + 0.35 * Math.sin(time * 1.9 + u.ph);
          fl.scale.setScalar(0.62 * puls);
          fl.material.opacity = 0.55 + 0.3 * Math.sin(time * 2.3 + u.ph * 2);
        }
      }
      if (G.sunMesh) G.sunMesh.rotation.y += dt * 0.08;
    }
    if (G.level === 'planet' && G.globe) {
      var pl = G.planet;
      G.surfGroup.rotation.y = v.spin || 0;
      if (v.focus) {
        var fc = v.focus, spinA = v.spin || 0, csA = Math.cos(spinA), snA = Math.sin(spinA);
        function rotA(vx, vy, vz) { return new THREE.Vector3(vx * csA + vz * snA, vy, -vx * snA + vz * csA); }
        var anc = G.groundAnchor(pl, fc.lat, fc.lon);
        var fLat = anc.city ? anc.city.lat : fc.lat, fLon = anc.city ? anc.city.lon : fc.lon;
        var n0 = llPos(fLat, fLon, 1).normalize();
        var e0 = new THREE.Vector3(-Math.sin(fLon), 0, -Math.cos(fLon)).normalize();
        var no0 = new THREE.Vector3(-Math.sin(fLat) * Math.cos(fLon), Math.cos(fLat), Math.sin(fLat) * Math.sin(fLon)).normalize();
        var nUp = rotA(n0.x, n0.y, n0.z), eE = rotA(e0.x, e0.y, e0.z), nN = rotA(no0.x, no0.y, no0.z);
        var sS = nN.clone().negate();
        var rcF = anc.rc, isOrbF = fc.mode === 'orbit';
        var modelH = isOrbF ? rcF * 0.060 : (fc.mode === 'god' ? rcF * 0.0606 * Math.max(1, fc.size || 1) : rcF * 0.060);
        var jump = fc.jumpH || 0;
        var baseW = rotA(anc.pos.x, anc.pos.y, anc.pos.z).addScaledVector(nUp, jump);
        var camD = Math.max(0.006, (v.dist - 1) * 1.25);
        var eP = U.clamp(fc.pitch === undefined ? 0.16 : fc.pitch, -0.55, 1.38);
        var yA = fc.yaw || 0;
        var horiz = eE.clone().multiplyScalar(Math.sin(yA)).add(sS.clone().multiplyScalar(Math.cos(yA)));
        var rightV = eE.clone().multiplyScalar(Math.cos(yA)).add(nN.clone().multiplyScalar(Math.sin(yA)));
        var lookH = isOrbF ? rcF * 0.40 : modelH * (fc.mode === 'god' ? 1.02 : 0.78);
        var lookAtP = baseW.clone().add(nUp.clone().multiplyScalar(lookH)).add(rightV.clone().multiplyScalar(camD * 0.04));
        var camY = lookH + camD * Math.sin(eP);
        var minCamY = isOrbF ? rcF * 0.05 : Math.max(0.0006, modelH * 0.30);
        if (camY < minCamY) camY = minCamY;
        var camPos = baseW.clone().add(nUp.clone().multiplyScalar(camY)).add(horiz.clone().multiplyScalar(camD * Math.cos(eP)));
        if (anc.city) camPos = avoidBuilding3D(anc.city, lookAtP, camPos);
        cam.position.copy(camPos);
        cam.up.copy(nUp);
        cam.lookAt(lookAtP);
        cam.near = Math.max(0.0004, camD * 0.05);
        cam.updateProjectionMatrix();
      } else {
        cam.up.set(0, 1, 0);
        cam.near = 0.01;
      }
      if (G.clouds) {
        G.clouds.rotation.y = time * 0.012;
        var _ct = DATA.TYPE_BY_ID[pl.typeId] || DATA.PLANET_TYPES[0];
        var _co = pl.earth ? 0.24 : 0.13 + (_ct.cloud || 0.5) * 0.16;
        G.clouds.material.opacity = _co * U.clamp((v.dist - 1.32) / 0.6, 0, 1);
        G.clouds.visible = v.dist > 1.34;
      }
      G.globeMat.uniforms.uTime.value = time;
      if (G.globeMat.uniforms.uZoom) G.globeMat.uniforms.uZoom.value = v.dist;
      if (G.globeMat.uniforms.uTerrA) G.globeMat.uniforms.uTerrA.value = U.clamp((v.dist - 1.15) / 0.55, 0.06, 0.46);
      if (G.globeMat.uniforms.uDispK) G.globeMat.uniforms.uDispK.value = v.focus ? 1.0 : U.clamp((v.dist - 1.02) / 0.75, 0.2, 1.0);
      if (G.terrBorders) G.terrBorders.material.opacity = U.clamp((v.dist - 1.45) * 0.42, 0, 0.9);
      if (G.terrBorderPts) G.terrBorderPts.material.opacity = U.clamp((v.dist - 1.45) * 0.42, 0, 0.85);
      if (G.clouds) G.clouds.material.map.offset.x = (G.clouds.material.map.offset.x + dt * 0.004) % 1;
      if (G.surf.lv !== G.lastLv) { uploadSurface(G.surf); G.lastLv = G.surf.lv; G._civSig = null; }
      else if (G.surf.dirty) { uploadSurface(G.surf); G.surf.dirty = false; G.needNature = true; }
      var _sig = '';
      for (var _ci = 0; _ci < pl.civs.length; _ci++) {
        var _cv = SIM.civ(st, pl.civs[_ci]);
        if (_cv && _cv.alive) _sig += _cv.stage + ':' + _cv.cities.length + ',';
      }
      if (_sig !== G._civSig || !G.cityG) { G._civSig = _sig; rebuildCities(st, pl); }
      if (G.needNature && time - (G.natureT || 0) > 0.4) { G.natureT = time; G.needNature = false; buildNature(pl); }
      // 영토 변경 반영
      if (pl.terr && pl.terr._land && pl.terr.version !== G.terrVer) {
        G.terrVer = pl.terr.version;
        uploadTerritoryTex(st, pl);
        rebuildTerrDecor(st, pl);
      }
      if (G.atmo) G.atmo.visible = v.dist < (G.planetBaseDist || 6) * 1.3;
      // 근접 확대 시 점(수도 별표·도시 불빛·자연)이 화면을 덮지 않도록 월드 크기를 줄인다
      var pk = U.clamp((v.dist - 1) / 1.2, 0.16, 1);
      if (G.terrCaps) G.terrCaps.material.size = 0.085 * pk;
      if (G.cityPts) { G.cityPts.material.size = (pl.earth ? 0.030 : 0.042) * pk; G.cityPts.visible = v.dist >= 1.9; }
      if (G.cityDots) { G.cityDots.material.size = (pl.earth ? 0.0095 : 0.013) * pk; G.cityDots.visible = v.dist >= 1.9; }
      updateCities3D(st, pl, v, time, dt);
      if (G.forestPts) G.forestPts.material.size = 0.006 * pk;
      if (G.mountPts) G.mountPts.material.size = 0.007 * pk;
      if (G.convPts) G.convPts.material.size = 0.014 * pk;
      if (G.terrLabels) {
        var lscale = U.clamp(v.dist / (G.planetBaseDist || 6), 0.55, 1.6);
        var showLabels = v.dist < (G.planetBaseDist || 6) * 1.5;
        var statsL = showLabels ? SIM.territoryStats(st, pl) : [];
        var topIds = {};
        for (var ti = 0; ti < Math.min(lscale < 0.8 ? 8 : 6, statsL.length); ti++) topIds[statsL[ti].civ.id] = 1;
        if (G.selCiv) topIds[G.selCiv] = 1;
        var fpxL = (G.h / 2) / Math.tan(26 * Math.PI / 180);
        var lpx = U.clamp(11 + 3.2 * (v.dist / Math.max(1, G.planetBaseDist || 6)), 11, 22);
        for (var li = 0; li < G.terrLabels.length; li++) {
          var ls = G.terrLabels[li], asp = ls.userData.aspect;
          var hh = lpx * Math.max(0.04, v.dist - 1) / fpxL;
          ls.scale.set(hh * asp, hh, 1);
          ls.visible = showLabels && topIds[ls.userData.civId] && !G.hudOff;
        }
      }
      updateConvoys(st, pl, time);
      if (G.cityLabels) { var showCL = !G.hudOff && v.dist < 1.72; for (var cli0 = 0; cli0 < G.cityLabels.length; cli0++) G.cityLabels[cli0].visible = showCL; }
      (G.moons || []).forEach(function (m) {
        var a = m.data.phase + time * m.data.speed * 0.25;
        var mr2 = Math.max(1.25, m.data.dist * 0.62);
        m.mesh.position.set(Math.cos(a) * mr2, Math.sin(a * 0.6) * mr2 * 0.32, Math.sin(a) * mr2);
        // 표면 초근접에서는 달이 구체 앞을 가로지르지 않도록 숨기고, 행성 전체가 보일 때 보여준다
        var showMoon = v.dist > (G.planetBaseDist || 6) * 1.12;
        m.mesh.visible = showMoon;
        if (m.ring) m.ring.visible = showMoon;
      });
      updatePlanetFx(st, pl, time, dt, v);
      updateLife3D(st, pl, v, time, dt);
    }
    if (G.stars) G.stars.rotation.y += dt * 0.004;
    G.renderer.render(G.scene, cam);
    // 화면 좌표 계산 (피킹용)
    updateScreenPicks(v, st);
  };

  var tmpV = new THREE.Vector3();
  function toScreen(obj, w, h, rWorld) {
    var p = obj.getWorldPosition(tmpV).clone();
    p.project(G.camera);
    return { x: (p.x * 0.5 + 0.5) * w, y: (-p.y * 0.5 + 0.5) * h, z: p.z };
  }

  G.screenPicks = [];
  function updateScreenPicks(v, st) {
    var w = G.w, h = G.h;
    if (!w) return;
    var out = [];
    for (var i = 0; i < G.pickables.length; i++) {
      var pk = G.pickables[i];
      if (!pk.obj || !pk.obj.getWorldPosition) continue;
      var s = toScreen(pk.obj, w, h);
      if (s.z > 1) continue;
      if (pk.kind === 'globe') continue;
      var rad;
      if (pk.kind === 'galaxy') rad = U.clamp((pk.r / Math.max(1, v.dist)) * h * 1.02, 38, h * 0.38);
      else if (pk.kind === 'planet') rad = U.clamp((pk.r / Math.max(0.5, v.dist)) * h * 1.0, levelIsSys() ? 34 : 30, 58);
      else if (pk.kind === 'civ') rad = levelIsSys() ? 34 : 30;
      else rad = 32;
      var kind = pk.kind, id = pk.id;
      if (pk.kind === 'planet' && st && (G.level === 'galaxy' || G.level === 'system')) {
        var pr = SIM.planetRef(st, pk.id);
        var top = pr ? topCivOf(st, pr.p) : null;
        if (top) { kind = 'civ'; id = top.id; }
      }
      out.push({ kind: kind, id: id, x: s.x, y: s.y, r: rad });
    }
    if (G.level === 'universe' && G._civBeacons) {
      for (var b = 0; b < G._civBeacons.length; b++) {
        var bc = G._civBeacons[b];
        var sb = toScreen(bc.sprite, w, h);
        if (sb.z < 1) out.push({ kind: 'civ', id: bc.civId, x: sb.x, y: sb.y, r: 20, beacon: 1 });
      }
    }
    if (G.level === 'galaxy' && G.shipGroup && st) {
      for (var sh = 0; sh < st.ships.length && sh < G.shipGroup.children.length; sh++) {
        var sm = G.shipGroup.children[sh];
        if (!sm || !sm.visible) continue;
        var ss = toScreen(sm, w, h);
        if (ss.z < 1) out.push({ kind: 'civ', id: st.ships[sh].civId, x: ss.x, y: ss.y, r: 18, ship: 1 });
      }
    }
    if (G.level === 'planet' && G.lifeList) {
      var fpx = (h / 2) / Math.tan(26 * Math.PI / 180);
      for (var li = 0; li < G.lifeList.length; li++) {
        var it = G.lifeList[li];
        if (!it.obj || !it.obj.visible) continue;
        var wpos = it.obj.getWorldPosition(tmpV).clone();
        var sl = toScreen(it.obj, w, h);
        if (sl.z > 1) continue;
        if (sl.x < 2 || sl.x > w - 2 || sl.y < 2 || sl.y > h + 60) continue;
        var distC = G.camera.position.distanceTo(wpos);
        var pxH = fpx * (it.hWorld / Math.max(0.006, distC));
        out.push({ kind: 'person', id: it.id, x: sl.x, y: sl.y - pxH * 0.45, r: U.clamp(Math.max(38, pxH * 0.66), 38, 66) });
      }
    }
    if (G.level === 'planet' && G.cityList && v.dist < 3.4) {
      for (var ci3 = 0; ci3 < G.cityList.length; ci3++) {
        var ct3 = G.cityList[ci3];
        if (!ct3.grp || !ct3.grp.visible) continue;
        var sc3 = toScreen(ct3.grp, w, h);
        if (sc3.z > 1 || sc3.x < 0 || sc3.x > w || sc3.y < 0 || sc3.y > h) continue;
        var wc3 = ct3.grp.getWorldPosition(tmpV).clone();
        var rad3 = U.clamp((ct3.rc / Math.max(0.01, G.camera.position.distanceTo(wc3))) * fpx * 0.9, 28, 48);
        out.push({ kind: 'city', id: ct3.civId, x: sc3.x, y: sc3.y, r: rad3 });
      }
    }
    G.screenPicks = out;
  }
  function topCivOf(st, p) {
    var top = null;
    for (var i = 0; i < p.civs.length; i++) {
      var c = SIM.civ(st, p.civs[i]);
      if (c && c.alive && (!top || c.pop > top.pop)) top = c;
    }
    return top;
  }
  function levelIsSys() { return G.level === 'system'; }

  function updateConvoys(st, p, time) {
    if (!G.surfGroup) return;
    var list = SIM.convoys(st, p, time * 0.55);
    var max = 96;
    if (!G.convPts) {
      var g0 = new THREE.BufferGeometry();
      g0.setAttribute('position', new THREE.Float32BufferAttribute(new Float32Array(max * 3), 3));
      g0.setAttribute('color', new THREE.Float32BufferAttribute(new Float32Array(max * 3), 3));
      var m0 = ptsMaterial(0.014);
      m0.opacity = 1;
      G.convPts = new THREE.Points(g0, m0);
      G.convPts.frustumCulled = false;
      G.surfGroup.add(G.convPts);
    }
    var posA = G.convPts.geometry.getAttribute('position');
    var colA = G.convPts.geometry.getAttribute('color');
    var n = Math.min(max, list.length);
    for (var i = 0; i < max; i++) {
      if (i < n) {
        var q = list[i];
        var v = llPos(q.lat, q.lon, 1.016);
        posA.setXYZ(i, v.x, v.y, v.z);
        var cc = U.hexC(q.war ? '#ff966e' : (q.color || '#dcf6ff'));
        colA.setXYZ(i, cc[0] / 255, cc[1] / 255, cc[2] / 255);
      } else {
        posA.setXYZ(i, 0, 0, 0);
        colA.setXYZ(i, 0, 0, 0);
      }
    }
    posA.needsUpdate = true; colA.needsUpdate = true;
  }

  function updateShipsGalaxy(st, gal) {
    if (!G.shipGroup) { G.shipGroup = new THREE.Group(); G.gal.add(G.shipGroup); }
    var grp = G.shipGroup;
    while (grp.children.length < st.ships.length) {
      var m = new THREE.Mesh(new THREE.SphereGeometry(0.035, 8, 6), new THREE.MeshBasicMaterial({ color: 0x9fe8ff }));
      grp.add(m);
    }
    var sc = G.galScale;
    for (var i = 0; i < st.ships.length; i++) {
      var s = st.ships[i], m2 = grp.children[i];
      var fr = st._p[s.from], to = st._p[s.to];
      if (!fr || !to) { m2.visible = false; continue; }
      m2.visible = true;
      var a = fr.sys, b = to.sys;
      var t = U.clamp(s.t / s.dur, 0, 1);
      var ease = t * t * (3 - 2 * t);
      var arc = Math.sin(t * Math.PI) * 0.6;
      var x = U.lerp(a.x, b.x, ease) * sc, y = U.lerp(a.y, b.y, ease) * sc + arc, z = U.lerp(a.z, b.z, ease) * sc;
      m2.position.set(x, y, z);
      m2.material.color.set(s.mode === 'war' ? 0xff7a4a : (s.mode === 'colonize' ? 0x8ef2c8 : 0x9fe8ff));
    }
    for (var j = st.ships.length; j < grp.children.length; j++) grp.children[j].visible = false;
  }

  function updatePlanetFx(st, p, time, dt, v) {
    G.syncEffects(st, p);
    var list = SIM.effectsOn(st, p.id);
    for (var i = 0; i < list.length; i++) {
      var ef = list[i];
      var grp = fxObjs[ef.id];
      if (!grp) continue;
      var t = U.clamp(ef.age / ef.dur, 0, 1);
      if (ef.type === 'meteor') {
        var fall = Math.min(1, ef.age / 0.55);
        ef._ball.position.y = 1.6 * (1 - fall * fall);
        if (ef._flash) { ef._flash.material.opacity = Math.max(0, 1 - Math.abs(ef.age - 0.62) * 2.2); ef._flash.scale.setScalar(0.1 + t * 2.4); }
        if (ef._ring) { ef._ring.scale.setScalar(0.05 + t * 6); ef._ring.material.opacity = Math.max(0, 0.9 - t * 1.1); }
        if (fall >= 1 && ef._ball) ef._ball.visible = false;
      } else if (ef.type === 'volcano') {
        grp.rotation.y += dt * 0.3;
        grp.scale.setScalar(1 + Math.sin(ef.age * 9) * 0.03);
      } else if (ef.type === 'lightning') {
        if (ef._bolt) ef._bolt.material.opacity = Math.max(0, 1 - t * 1.2) * (Math.random() > 0.35 ? 1 : 0.2);
        if (ef._flash) ef._flash.material.opacity = Math.max(0, 0.9 - t * 1.4);
      } else if (ef.type === 'blackhole') {
        if (ef._disk) ef._disk.rotation.z += dt * 2.2;
        if (ef._hole) ef._hole.scale.setScalar(1 + t * 1.6);
        grp.scale.setScalar(1 + t * 0.2);
      } else if (ef.type === 'beast') {
        var a2 = ef.age * 0.5;
        grp.position.copy(llPos(ef.lat + Math.sin(a2) * 0.12, ef.lon + Math.cos(a2 * 0.7) * 0.18, 1.0));
      } else if (ef.type === 'smoke') {
        if (ef._fire) {
          var fl = 0.18 + 0.07 * Math.sin(ef.age * 17) + 0.04 * Math.sin(ef.age * 29);
          ef._fire.scale.setScalar(fl * (1.1 - t * 0.5));
          ef._fire.material.opacity = Math.max(0, 0.95 * (1 - t * 1.15));
        }
        if (ef._puffs) {
          for (var pi2 = 0; pi2 < ef._puffs.length; pi2++) {
            var pf2 = ef._puffs[pi2];
            var tt2 = (ef.age * 0.55 + pi2 * 0.11) % 1;
            pf2.position.y = 0.02 + tt2 * 0.42;
            pf2.scale.setScalar(0.07 + tt2 * 0.22);
            pf2.material.opacity = Math.max(0, (1 - tt2) * 0.72 * (1 - t * 0.6));
            pf2.position.x += Math.sin(ef.age * 2 + pi2) * 0.0006;
          }
        }
        if (ef._ring) { ef._ring.scale.setScalar(0.2 + t * 3.4); ef._ring.material.opacity = Math.max(0, 0.85 * (1 - t)); }
      } else {
        var efdk = U.clamp(Math.pow((v.dist - 1) / 2.2, 2), 0.06, 1);
        if (ef._ring) {
          ef._ring.scale.setScalar((0.04 + t * (ef.small ? 0.17 : 3.2)) * (ef.small ? U.clamp(efdk * 2.2, 0.15, 1) : efdk));
          ef._ring.material.opacity = Math.max(0, (ef.small ? 0.72 : 0.9) * (1 - t));
        }
        if (ef._beam) { var bsc = Math.max(0.06, efdk); ef._beam.material.opacity = Math.max(0, 0.50 * (1 - t) * Math.min(1, bsc * 5)); ef._beam.scale.set(bsc, (1 - t * 0.6) * Math.max(0.3, efdk), bsc); }
        if (ef._lasers) {
          var lsc = ef.small ? 0.45 : 1;
          ef._lasers.forEach(function (l) {
            l.material.opacity = Math.random() * 0.9 * (1 - t);
            var arr = [new THREE.Vector3(0, 0.02, 0), new THREE.Vector3((Math.random() - 0.5) * 0.2 * lsc, (0.04 + Math.random() * 0.16) * lsc, (Math.random() - 0.5) * 0.2 * lsc)];
            l.geometry.setFromPoints(arr);
          });
        }
      }
    }
  }

  G.resize = function (w, h, dpr) {
    if (!G.ok) return;
    G.w = w; G.h = h;
    G._offApplied = null;
    G.renderer.setPixelRatio(Math.min(2, dpr || 1));
    G.renderer.setSize(w, h, false);
    G.camera.aspect = w / h;
    G.camera.updateProjectionMatrix();
  };

  G.pick = function (x, y) {
    var best = null, bd = 1e9, bestP = null, bdP = 1e9;
    for (var i = 0; i < G.screenPicks.length; i++) {
      var pk = G.screenPicks[i];
      var d = Math.hypot(pk.x - x, pk.y - y);
      if (d < pk.r) {
        if (pk.kind === 'person') { if (d < bdP) { bdP = d; bestP = pk; } }
        else if (d < bd) { bd = d; best = pk; }
      }
    }
    return bestP || best;
  };

  G.pickPlanet = function (x, y) {
    if (!G.ok || !G.globe) return null;
    var cam = G.camera;
    var ndc = new THREE.Vector2((x / G.w) * 2 - 1, -(y / G.h) * 2 + 1);
    var ray = new THREE.Raycaster();
    ray.setFromCamera(ndc, cam);
    var hit = ray.intersectObject(G.globe, false);
    if (!hit.length) return null;
    var local = G.globe.worldToLocal(hit[0].point.clone());
    var ny = local.y, nx = local.x, nz = local.z;
    var lat = Math.asin(U.clamp(ny, -1, 1));
    var lon = Math.atan2(-nz, nx);
    return { lat: lat, lon: lon };
  };

  G.dispose = function () {
    try {
      if (G.renderer) G.renderer.dispose();
      for (var k in galCache) { disposeTree(galCache[k]); }
      galCache = {};
    } catch (e) { }
    G.ok = false;
  };

  g.GL3D = G;
})(window);
