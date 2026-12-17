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
    G.level = 'universe';
    G.pl.visible = false; G.gal.visible = false; G.uni.visible = true;
  };

  /* ---------- 은하(항성계) 뷰 ---------- */
  G.buildGalaxy = function (st, gal) {
    while (G.gal.children.length) { var c = G.gal.children.pop(); disposeTree(c); }
    G.pickables = [];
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
      sys.planets.forEach(function (p, i) {
        var orb = new THREE.Mesh(new THREE.RingGeometry(p.orbitR * 0.22 * 0.96, p.orbitR * 0.22 + 0.004, 48),
          new THREE.MeshBasicMaterial({ color: 0x8fb4ff, transparent: true, opacity: 0.16, side: THREE.DoubleSide, depthWrite: false, blending: THREE.AdditiveBlending }));
        orb.rotation.x = Math.PI / 2 + p.incl;
        orb.position.copy(sp.position);
        G.gal.add(orb);
        var pm = new THREE.Mesh(new THREE.SphereGeometry(0.026 + p.radius * 0.020, 12, 10),
          new THREE.MeshBasicMaterial({ color: new THREE.Color((DATA.TYPE_BY_ID[p.typeId] || {}).layers ? DATA.TYPE_BY_ID[p.typeId].layers[5] : '#9ab') }));
        G.gal.add(pm);
        p._mesh = pm; p._orb = orb;
        G.pickables.push({ kind: 'planet', id: p.id, obj: pm, r: 0.05 });
      });
      G.pickables.push({ kind: 'system', id: sys.id, obj: sp, r: sz * 1.3 });
      var lb = labelTex(sys.name, 'rgba(200,220,255,0.8)');
      var ls = new THREE.Sprite(new THREE.SpriteMaterial({ map: lb.tex, transparent: true, depthWrite: false, depthTest: false, opacity: 0.72, sizeAttenuation: false }));
      ls.scale.set(0.028 * lb.aspect, 0.028, 1);
      ls.position.set(sys.x * SC_G, sys.y * SC_G - 0.18, sys.z * SC_G);
      G.gal.add(ls);
    });
    G.level = 'galaxy';
    G.galGalaxy = gal;
    G.pl.visible = false; G.uni.visible = false; G.gal.visible = true;
  };

  /* ---------- 행성 뷰 ---------- */
  var planetShader = null;
  function planetMaterial(t, surf, sunDir) {
    var pal = (t.layers || DATA.PLANET_TYPES[0].layers).map(function (h) { return new THREE.Color(h); });
    while (pal.length < 10) pal.push(pal[pal.length - 1]);
    var mat = new THREE.ShaderMaterial({
      uniforms: {
        uH: { value: surf.tex },
        uSun: { value: sunDir },
        uSea: { value: t.sea },
        uDisp: { value: t.gas ? 0.0 : 0.055 },
        uTime: { value: 0 },
        uAtmo: { value: new THREE.Color(t.atmo || '#7fb4ff') },
        uGas: { value: t.gas ? 1 : 0 },
        uZoom: { value: 8.0 },
        uP0: { value: pal[0] }, uP1: { value: pal[1] }, uP2: { value: pal[2] }, uP3: { value: pal[3] },
        uP4: { value: pal[4] }, uP5: { value: pal[5] }, uP6: { value: pal[6] }, uP7: { value: pal[7] },
        uP8: { value: pal[8] }, uP9: { value: pal[9] }
      },
      vertexShader: [
        'uniform sampler2D uH; uniform float uSea; uniform float uDisp;',
        'varying vec2 vUv; varying vec3 vN; varying vec3 vP;',
        'void main(){',
        ' vUv = uv;',
        ' float h = texture2D(uH, vec2(uv.x, 1.0-uv.y)).r;',
        ' float hh = max(h, uSea);',
        ' vec3 p = position + normal * ((hh-uSea) * uDisp);',
        ' vN = normalize(normalMatrix * normal);',
        ' vP = normalize(position);',
        ' gl_Position = projectionMatrix * modelViewMatrix * vec4(p,1.0);',
        '}'
      ].join('\n'),
      fragmentShader: [
        'uniform sampler2D uH; uniform vec3 uSun; uniform float uSea; uniform float uTime; uniform float uGas;',
        'uniform vec3 uAtmo;',
        'uniform vec3 uP0,uP1,uP2,uP3,uP4,uP5,uP6,uP7,uP8,uP9;',
        'uniform float uZoom;',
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
        '  vec4 tex = texture2D(uH, vec2(vUv.x, 1.0-vUv.y));',
        '  float h = tex.r; float veg = tex.g; float lights = tex.b;',
        '  float sea = uSea;',
        '  vec3 col;',
        '  if(uGas > 0.5){',
        '    float band = sin((vUv.y-0.5)*36.0 + sin(vUv.x*8.0)*0.6) * 0.5 + 0.5;',
        '    col = mix(uP1, uP4, band*0.75 + h*0.35);',
        '    col = mix(col, uP6, smoothstep(0.55,0.9,band)*0.3);',
        '  } else {',
        '    float t = (h - sea) / max(0.001, 1.0-sea);',
        '    if(h < sea){ t = h/sea*0.30; } else { t = 0.30 + pow(t, 0.45)*0.70; }',
        '    col = ramp(t);',
        '    col = mix(col, ramp(0.42 + veg*0.22), smoothstep(sea+0.004, sea+0.05, h) * 0.55 * (0.35+veg));',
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
        '  N = normalize(N + (tx*(hL-hR) + ty*(hD-hU)) * 5.0 * (1.0-rel));',
        '  float det = smoothstep(4.4, 2.0, uZoom);',
        '  if (det > 0.002) {',
        '    float landm = smoothstep(sea - 0.004, sea + 0.03, h);',
        '    vec2 qd = vUv * vec2(760.0, 380.0);',
        '    float n1 = vn(qd);',
        '    float n2 = vn(qd * 3.1);',
        '    col *= 1.0 + ((n1 - 0.5) * 0.40 + (n2 - 0.5) * 0.22) * det * landm;',
        '    float gx = vn(qd + vec2(1.4, 0.0)) - vn(qd - vec2(1.4, 0.0));',
        '    float gy = vn(qd + vec2(0.0, 1.4)) - vn(qd - vec2(0.0, 1.4));',
        '    vec3 tx2 = normalize(cross(vec3(0.0, 1.0, 0.0), normalize(vP)) + vec3(0.0001));',
        '    vec3 ty2 = normalize(cross(normalize(vP), tx2));',
        '    N = normalize(N + (tx2 * gx + ty2 * gy) * 2.6 * det * landm);',
        '    float waterm = 1.0 - smoothstep(sea - 0.004, sea + 0.008, h);',
        '    col = mix(col, col * (1.0 + (vn(vUv * vec2(2400.0, 1200.0)) - 0.5) * 0.26), waterm * det);',
        '  }',
        '  vec3 L = normalize(uSun);',
        '  float ndl = max(dot(N, L), 0.0);',
        '  float rim = pow(1.0 - max(dot(normalize(vP), N), 0.0), 3.0);',
        '  vec3 lit = col * (0.16 + 1.02 * pow(ndl, 0.78));',
        '  lit += uAtmo * rim * 0.35 * (0.3 + ndl);',
        '  lit += uAtmo * pow(ndl, 4.0) * 0.10;',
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

  G.buildPlanet = function (st, p) {
    while (G.pl.children.length) { var c = G.pl.children.pop(); if (c !== G.fx) disposeTree(c); }
    if (G.fx) { while (G.fx.children.length) { var f0 = G.fx.children.pop(); disposeTree(f0); } }
    G.pickables = [];
    G.surfGroup = new THREE.Group();
    G.pl.add(G.surfGroup);
    G.fx = new THREE.Group();
    G.surfGroup.add(G.fx);
    var surf = SIM.ensureSurface(p);
    uploadSurface(surf, true);
    var t = DATA.TYPE_BY_ID[p.typeId] || DATA.PLANET_TYPES[0];
    var sunDir = new THREE.Vector3(0.74, 0.34, 0.58).normalize();
    var geo = new THREE.SphereGeometry(1, 256, 160);
    var mat = planetMaterial(t, surf, sunDir);
    var globe = new THREE.Mesh(geo, mat);
    globe.userData.globe = true;
    G.surfGroup.add(globe);
    G.globe = globe; G.globeMat = mat; G.surf = surf; G.planet = p;
    // 바다 반짝임용 보조 (대기)
    var atmo = new THREE.Mesh(new THREE.SphereGeometry(1.045, 48, 32), atmoMaterial(t.atmo || '#7fb4ff'));
    G.pl.add(atmo);
    // 구름
    if (!t.gas && p.typeId !== 'barren' && p.typeId !== 'lava') {
      var cl = new THREE.Mesh(new THREE.SphereGeometry(1.022, 64, 40),
        new THREE.MeshBasicMaterial({ map: cloudTex(), transparent: true, opacity: 0.13 + (t.cloud || 0.5) * 0.16, depthWrite: false, color: 0xffffff }));
      G.surfGroup.add(cl); G.clouds = cl;
    } else G.clouds = null;
    // 고리
    if (p.ring) {
      var rg = new THREE.RingGeometry(1.42, 2.1, 96, 1);
      var rm = new THREE.MeshBasicMaterial({ color: t.gas ? 0xe8d0a0 : 0xbfd4e8, transparent: true, opacity: 0.35, side: THREE.DoubleSide, depthWrite: false });
      var ring = new THREE.Mesh(rg, rm);
      ring.rotation.x = Math.PI / 2 - 0.35;
      G.pl.add(ring);
    }
    // 위성
    G.moons = [];
    (p.moons || []).forEach(function (m) {
      var mm = new THREE.Mesh(new THREE.SphereGeometry(m.r, 14, 12), new THREE.MeshStandardMaterial({ color: 0xb9c2cf, roughness: 1, metalness: 0 }));
      G.pl.add(mm); G.moons.push({ mesh: mm, data: m });
    });
    G.amb = new THREE.AmbientLight(0x7788aa, 0.25);
    G.pl.add(G.amb);
    G.pickables.push({ kind: 'globe', id: p.id, obj: globe, r: 1.05 });
    rebuildCities(st, p);
    G.level = 'planet';
    G.pl.visible = true; G.uni.visible = false; G.gal.visible = false;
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
        for (var n = 0; n < nb; n++) {
          var dl = ct.lat + (rng() - 0.5) * (0.006 + ct.size * 0.010);
          var dn = ct.lon + (rng() - 0.5) * (0.008 + ct.size * 0.014) / Math.max(0.2, Math.cos(ct.lat));
          var dv = llPos(dl, dn, 1.012);
          dotPos.push(dv.x, dv.y, dv.z);
          var lb = 0.55 + rng() * 0.65;
          dotCol.push(1 * lb, 0.86 * lb, 0.55 * lb);
        }
      }
    }
    if (pos.length) {
      var geo = new THREE.BufferGeometry();
      geo.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
      geo.setAttribute('color', new THREE.Float32BufferAttribute(col, 3));
      G.cityPts = new THREE.Points(geo, ptsMaterial(0.042));
      (G.surfGroup || G.pl).add(G.cityPts);
    }
    if (dotPos.length) {
      var geo2 = new THREE.BufferGeometry();
      geo2.setAttribute('position', new THREE.Float32BufferAttribute(dotPos, 3));
      geo2.setAttribute('color', new THREE.Float32BufferAttribute(dotCol, 3));
      var m2 = ptsMaterial(0.013);
      m2.opacity = 0.9;
      G.cityDots = new THREE.Points(geo2, m2);
      (G.surfGroup || G.pl).add(G.cityDots);
    }
    buildNature(p);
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
    } else {
      // ring / birth / bless / quake / plague / trade / battle
      var col2 = ef.type === 'plague' ? '#9a3aff' : (ef.type === 'quake' ? '#ffb066' : (ef.type === 'battle' ? '#ff6a3a' : (ef.type === 'trade' ? '#8ef2c8' : color)));
      var rg2 = new THREE.Mesh(new THREE.RingGeometry(0.5, 0.56, 48), ringMat(col2, 0.9));
      rg2.rotation.x = -Math.PI / 2; rg2.position.y = 0.01; rg2.scale.setScalar(0.02); grp.add(rg2); ef._ring = rg2;
      if (ef.type === 'birth' || ef.type === 'bless' || ef.type === 'trade') {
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

  /* ---------- 매 프레임 ---------- */
  G.render = function (st, view, time, dt) {
    if (!G.ok) return;
    var cam = G.camera;
    var v = view;
    // 카메라
    var dist = v.dist, yaw = v.yaw, pitch = v.pitch;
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
          p._mesh.position.set(
            sys.x * sc + Math.cos(a) * p.orbitR * 0.22,
            sys.y * sc + Math.sin(a) * p.orbitR * 0.22 * Math.sin(p.incl + 0.4) * 0.5,
            sys.z * sc + Math.sin(a) * p.orbitR * 0.22
          );
          p._orb.position.set(sys.x * sc, sys.y * sc, sys.z * sc);
        });
      });
      updateShipsGalaxy(st, gg);
    }
    if (G.level === 'planet' && G.globe) {
      var pl = G.planet;
      G.surfGroup.rotation.y = v.spin || 0;
      if (G.clouds) { G.clouds.rotation.y = time * 0.012; }
      G.globeMat.uniforms.uTime.value = time;
      if (G.globeMat.uniforms.uZoom) G.globeMat.uniforms.uZoom.value = v.dist;
      if (G.clouds) G.clouds.material.map.offset.x = (G.clouds.material.map.offset.x + dt * 0.004) % 1;
      if (G.surf.lv !== G.lastLv) { uploadSurface(G.surf); G.lastLv = G.surf.lv; rebuildCities(st, pl); }
      else if (G.surf.dirty) { uploadSurface(G.surf); G.surf.dirty = false; G.needNature = true; }
      if (G.needNature && time - (G.natureT || 0) > 0.4) { G.natureT = time; G.needNature = false; buildNature(pl); }
      updateConvoys(st, pl, time);
      (G.moons || []).forEach(function (m) {
        var a = m.data.phase + time * m.data.speed * 0.25;
        m.mesh.position.set(Math.cos(a) * m.data.dist * 0.16, Math.sin(a * 0.6) * 0.05, Math.sin(a) * m.data.dist * 0.16);
      });
      updatePlanetFx(st, pl, time, dt, v);
    }
    if (G.stars) G.stars.rotation.y += dt * 0.004;
    G.renderer.render(G.scene, cam);
    // 화면 좌표 계산 (피킹용)
    updateScreenPicks(v);
  };

  var tmpV = new THREE.Vector3();
  function toScreen(obj, w, h, rWorld) {
    var p = obj.getWorldPosition(tmpV).clone();
    p.project(G.camera);
    return { x: (p.x * 0.5 + 0.5) * w, y: (-p.y * 0.5 + 0.5) * h, z: p.z };
  }

  G.screenPicks = [];
  function updateScreenPicks(v) {
    var w = G.w, h = G.h;
    if (!w) return;
    var out = [];
    for (var i = 0; i < G.pickables.length; i++) {
      var pk = G.pickables[i];
      if (!pk.obj || !pk.obj.getWorldPosition) continue;
      var s = toScreen(pk.obj, w, h);
      if (s.z > 1) continue;
      var rad;
      if (pk.kind === 'galaxy') rad = U.clamp((pk.r / Math.max(1, v.dist)) * h * 1.02, 30, h * 0.35);
      else if (pk.kind === 'planet') rad = U.clamp((pk.r / Math.max(0.5, v.dist)) * h * 1.0, 18, 44);
      else rad = 26;
      out.push({ kind: pk.kind, id: pk.id, x: s.x, y: s.y, r: rad });
    }
    G.screenPicks = out;
  }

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
      } else {
        if (ef._ring) {
          ef._ring.scale.setScalar(0.04 + t * 3.2);
          ef._ring.material.opacity = Math.max(0, 0.9 * (1 - t));
        }
        if (ef._beam) { ef._beam.material.opacity = Math.max(0, 0.55 * (1 - t)); ef._beam.scale.set(1, 1 - t * 0.6, 1); }
        if (ef._lasers) {
          ef._lasers.forEach(function (l) {
            l.material.opacity = Math.random() * 0.9 * (1 - t);
            var arr = [new THREE.Vector3(0, 0.02, 0), new THREE.Vector3((Math.random() - 0.5) * 0.2, 0.04 + Math.random() * 0.16, (Math.random() - 0.5) * 0.2)];
            l.geometry.setFromPoints(arr);
          });
        }
      }
    }
  }

  G.resize = function (w, h, dpr) {
    if (!G.ok) return;
    G.w = w; G.h = h;
    G.renderer.setPixelRatio(Math.min(2, dpr || 1));
    G.renderer.setSize(w, h, false);
    G.camera.aspect = w / h;
    G.camera.updateProjectionMatrix();
  };

  G.pick = function (x, y) {
    var best = null, bd = 1e9;
    for (var i = 0; i < G.screenPicks.length; i++) {
      var pk = G.screenPicks[i];
      var d = Math.hypot(pk.x - x, pk.y - y);
      if (d < pk.r && d < bd) { bd = d; best = pk; }
    }
    return best;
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
