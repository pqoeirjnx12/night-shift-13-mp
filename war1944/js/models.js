/* ════════════════════════════════════════════════════════════════════
   1944 · 통곡의 전선 — models.js
   지오메트리 병합 헬퍼 · 절차적 텍스처 · 고대 병사/전차/폭격기/기관총 모델 ·
   파티클/스프라이트/예광탄/충격파 링 풀
   ════════════════════════════════════════════════════════════════════ */
(function (global) {
  'use strict';
  const THREE = global.THREE;

  // ───────────────────────── utils ─────────────────────────
  function mkCanvas(w, h) { const c = document.createElement('canvas'); c.width = w; c.height = h; return c; }
  function lcg(seed) { let s = seed >>> 0; return function () { s = (s * 1664525 + 1013904223) >>> 0; return s / 4294967296; }; }
  function mat(px, py, pz, rx, ry, rz, sx, sy, sz) {
    const m = new THREE.Matrix4();
    const q = new THREE.Quaternion().setFromEuler(new THREE.Euler(rx || 0, ry || 0, rz || 0));
    m.compose(new THREE.Vector3(px || 0, py || 0, pz || 0), q,
      new THREE.Vector3(sx == null ? 1 : sx, sy == null ? 1 : sy, sz == null ? 1 : sz));
    return m;
  }

  // ───────────────────────── procedural textures ─────────────────────────
  function texSoft() {
    const c = mkCanvas(64, 64), g = c.getContext('2d');
    const gr = g.createRadialGradient(32, 32, 0, 32, 32, 32);
    gr.addColorStop(0, 'rgba(255,255,255,1)');
    gr.addColorStop(0.45, 'rgba(255,255,255,0.55)');
    gr.addColorStop(1, 'rgba(255,255,255,0)');
    g.fillStyle = gr; g.fillRect(0, 0, 64, 64);
    return new THREE.CanvasTexture(c);
  }
  function texSmoke() {
    const c = mkCanvas(128, 128), g = c.getContext('2d'), r = lcg(77);
    g.globalCompositeOperation = 'lighter';
    for (let i = 0; i < 9; i++) {
      const x = 64 + (r() - 0.5) * 46, y = 64 + (r() - 0.5) * 46, rad = 20 + r() * 26;
      const gr = g.createRadialGradient(x, y, 0, x, y, rad);
      gr.addColorStop(0, 'rgba(255,255,255,0.34)');
      gr.addColorStop(1, 'rgba(255,255,255,0)');
      g.fillStyle = gr; g.fillRect(0, 0, 128, 128);
    }
    g.globalCompositeOperation = 'destination-in';
    const mask = g.createRadialGradient(64, 64, 10, 64, 64, 62);
    mask.addColorStop(0, 'rgba(255,255,255,1)');
    mask.addColorStop(0.62, 'rgba(255,255,255,0.8)');
    mask.addColorStop(1, 'rgba(255,255,255,0)');
    g.fillStyle = mask; g.fillRect(0, 0, 128, 128);
    return new THREE.CanvasTexture(c);
  }
  function texFlash() {
    const c = mkCanvas(128, 128), g = c.getContext('2d');
    g.globalCompositeOperation = 'lighter';
    const gr = g.createRadialGradient(64, 64, 0, 64, 64, 64);
    gr.addColorStop(0, 'rgba(255,255,255,1)');
    gr.addColorStop(0.22, 'rgba(255,240,190,0.95)');
    gr.addColorStop(0.5, 'rgba(255,150,50,0.5)');
    gr.addColorStop(1, 'rgba(255,90,10,0)');
    g.fillStyle = gr; g.fillRect(0, 0, 128, 128);
    for (let i = 0; i < 8; i++) {
      const a = (i / 8) * Math.PI * 2 + 0.2;
      g.save(); g.translate(64, 64); g.rotate(a);
      const lg = g.createLinearGradient(0, 0, 62, 0);
      lg.addColorStop(0, 'rgba(255,240,200,0.85)');
      lg.addColorStop(1, 'rgba(255,140,40,0)');
      g.fillStyle = lg;
      g.beginPath(); g.moveTo(0, -5); g.lineTo(62, 0); g.lineTo(0, 5); g.closePath(); g.fill();
      g.restore();
    }
    return new THREE.CanvasTexture(c);
  }
  function texFire() {
    const c = mkCanvas(64, 64), g = c.getContext('2d');
    const gr = g.createRadialGradient(32, 32, 0, 32, 32, 32);
    gr.addColorStop(0, 'rgba(255,255,240,1)');
    gr.addColorStop(0.3, 'rgba(255,220,130,0.9)');
    gr.addColorStop(0.65, 'rgba(255,120,30,0.45)');
    gr.addColorStop(1, 'rgba(255,70,10,0)');
    g.fillStyle = gr; g.fillRect(0, 0, 64, 64);
    return new THREE.CanvasTexture(c);
  }
  function texFlag(char) {
    const c = mkCanvas(160, 120), g = c.getContext('2d');
    g.fillStyle = '#7b5c2c'; g.fillRect(0, 0, 160, 120);
    // weave stripes (movie-style banner: horizontal black bands on the right)
    g.fillStyle = '#1f1a12';
    for (let i = 0; i < 5; i++) g.fillRect(118, 10 + i * 22, 42, 10);
    g.fillStyle = '#3f2d17'; g.fillRect(0, 0, 10, 120); g.fillRect(0, 108, 160, 12);
    g.strokeStyle = '#2a1f10'; g.lineWidth = 4; g.strokeRect(12, 6, 132, 98);
    g.fillStyle = '#17130c';
    g.font = 'bold 74px serif'; g.textAlign = 'center'; g.textBaseline = 'middle';
    g.fillText(char || '漢', 62, 56);
    // tatter notches on the fly edge
    g.globalCompositeOperation = 'destination-out';
    for (let i = 0; i < 6; i++) {
      g.beginPath(); g.moveTo(160, 4 + i * 20); g.lineTo(146 + (i % 3) * 3, 12 + i * 20); g.lineTo(160, 20 + i * 20); g.closePath(); g.fill();
    }
    const t = new THREE.CanvasTexture(c);
    return t;
  }
  function texSky() {
    const W = 512, H = 256, c = mkCanvas(W, H), g = c.getContext('2d'), r = lcg(44);
    const gr = g.createLinearGradient(0, 0, 0, H);
    gr.addColorStop(0.0, '#3a3f43');
    gr.addColorStop(0.28, '#565b5b');
    gr.addColorStop(0.52, '#7c7e77');
    gr.addColorStop(0.68, '#a49f8c');
    gr.addColorStop(0.80, '#c6b998');
    gr.addColorStop(0.90, '#aaa089');
    gr.addColorStop(1.0, '#8a8372');
    g.fillStyle = gr; g.fillRect(0, 0, W, H);
    // storm clouds
    for (let i = 0; i < 130; i++) {
      const x = r() * W, y = r() * H * 0.68, w = 22 + r() * 86, h = 7 + r() * 24;
      const dark = r() < 0.62;
      const cg = g.createRadialGradient(x, y, 0, x, y, w);
      if (dark) { cg.addColorStop(0, 'rgba(38,42,46,0.5)'); cg.addColorStop(1, 'rgba(38,42,46,0)'); }
      else { cg.addColorStop(0, 'rgba(214,208,188,0.30)'); cg.addColorStop(1, 'rgba(214,208,188,0)'); }
      g.fillStyle = cg;
      g.save(); g.translate(x, y); g.scale(1, h / w); g.translate(-x, -y);
      g.beginPath(); g.arc(x, y, w, 0, 6.28); g.fill(); g.restore();
    }
    // horizon glow band (fires / sunset)
    const hg = g.createLinearGradient(0, H * 0.66, 0, H * 0.86);
    hg.addColorStop(0, 'rgba(226,202,150,0)');
    hg.addColorStop(0.6, 'rgba(226,202,150,0.32)');
    hg.addColorStop(1, 'rgba(226,202,150,0)');
    g.fillStyle = hg; g.fillRect(0, H * 0.64, W, H * 0.24);
    return new THREE.CanvasTexture(c);
  }
  function texGround() {
    const S = 512, c = mkCanvas(S, S), g = c.getContext('2d'), r = lcg(1944);
    g.fillStyle = '#443e2d'; g.fillRect(0, 0, S, S);
    const pal = ['#332e22', '#544c36', '#39301f', '#5c533a', '#26231a', '#4f4430', '#655b42', '#3e3728'];
    for (let i = 0; i < 1500; i++) {
      const x = r() * S, y = r() * S, w = 5 + r() * 60, h = 3 + r() * 26;
      g.globalAlpha = 0.12 + r() * 0.24;
      g.fillStyle = pal[(r() * pal.length) | 0];
      g.beginPath(); g.ellipse(x, y, w, h, r() * 3.14, 0, 6.28); g.fill();
      // wrap for seamless tiling
      if (x < 70) { g.beginPath(); g.ellipse(x + S, y, w, h, 0, 0, 6.28); g.fill(); }
      if (y < 70) { g.beginPath(); g.ellipse(x, y + S, w, h, 0, 0, 6.28); g.fill(); }
    }
    g.globalAlpha = 1;
    // dark churned mud streaks / tank ruts
    for (let i = 0; i < 26; i++) {
      const x = r() * S, y = r() * S, L = 50 + r() * 150, a = r() * 3.14;
      g.strokeStyle = r() < 0.6 ? 'rgba(26,22,15,0.34)' : 'rgba(112,100,72,0.22)';
      g.lineWidth = 2 + r() * 5; g.lineCap = 'round';
      g.beginPath(); g.moveTo(x, y);
      g.quadraticCurveTo(x + Math.cos(a) * L * 0.5 + (r() - 0.5) * 30, y + Math.sin(a) * L * 0.5 + (r() - 0.5) * 30, x + Math.cos(a) * L, y + Math.sin(a) * L);
      g.stroke();
    }
    // shell craters
    for (let i = 0; i < 4; i++) {
      const x = r() * S, y = r() * S, rad = 5 + r() * 7;
      g.fillStyle = 'rgba(20,16,11,0.55)';
      g.beginPath(); g.ellipse(x, y, rad, rad * 0.62, 0, 0, 6.28); g.fill();
      g.strokeStyle = 'rgba(132,118,86,0.3)'; g.lineWidth = 2;
      g.beginPath(); g.ellipse(x, y, rad + 2.5, rad * 0.62 + 1.6, 0, 0, 6.28); g.stroke();
    }
    // puddles (cold grey reflections)
    for (let i = 0; i < 8; i++) {
      const x = r() * S, y = r() * S, w = 9 + r() * 16, h = 3 + r() * 5;
      g.fillStyle = 'rgba(108,116,112,0.3)';
      g.beginPath(); g.ellipse(x, y, w, h, 0, 0, 6.28); g.fill();
      g.fillStyle = 'rgba(168,174,164,0.16)';
      g.beginPath(); g.ellipse(x - w * 0.2, y - h * 0.2, w * 0.5, h * 0.4, 0, 0, 6.28); g.fill();
    }
    // dead grass strokes
    for (let i = 0; i < 420; i++) {
      const x = r() * S, y = r() * S;
      g.strokeStyle = r() < 0.5 ? 'rgba(124,114,68,0.4)' : 'rgba(84,76,46,0.4)';
      g.lineWidth = 1.3;
      for (let k = 0; k < 3; k++) {
        g.beginPath(); g.moveTo(x, y); g.lineTo(x + (r() - 0.5) * 8, y - 3 - r() * 7); g.stroke();
      }
    }
    const t = new THREE.CanvasTexture(c);
    t.wrapS = t.wrapT = THREE.RepeatWrapping;
    t.repeat.set(8, 8);
    t.anisotropy = 4;
    return t;
  }

  // ───────────────────────── merged geometry helpers ─────────────────────────
  function bx(w, h, d, x, y, z, col, rx, ry, rz) { return { g: new THREE.BoxGeometry(w, h, d), m: mat(x, y, z, rx, ry, rz), c: col }; }
  function cy(rt, rb, h, seg, x, y, z, col, rx, ry, rz) { return { g: new THREE.CylinderGeometry(rt, rb, h, seg), m: mat(x, y, z, rx, ry, rz), c: col }; }
  function cn(r, h, seg, x, y, z, col, rx, ry, rz) { return { g: new THREE.ConeGeometry(r, h, seg), m: mat(x, y, z, rx, ry, rz), c: col }; }
  function sp(r, ws, hs, x, y, z, col) { return { g: new THREE.SphereGeometry(r, ws || 6, hs || 5), m: mat(x, y, z, 0, 0, 0), c: col }; }

  function mergeParts(parts) {
    const pos = [], nor = [], col = [];
    const tc = new THREE.Color();
    for (let i = 0; i < parts.length; i++) {
      const p = parts[i];
      let g = p.g.index ? p.g.toNonIndexed() : p.g;
      if (g !== p.g) p.g.dispose();
      g.applyMatrix4(p.m);
      const pa = g.attributes.position.array, na = g.attributes.normal.array;
      tc.setHex(p.c == null ? 0xffffff : p.c);
      for (let k = 0; k < pa.length; k += 3) {
        pos.push(pa[k], pa[k + 1], pa[k + 2]);
        nor.push(na[k], na[k + 1], na[k + 2]);
        col.push(tc.r, tc.g, tc.b);
      }
      g.dispose();
    }
    const geo = new THREE.BufferGeometry();
    geo.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
    geo.setAttribute('normal', new THREE.Float32BufferAttribute(nor, 3));
    geo.setAttribute('color', new THREE.Float32BufferAttribute(col, 3));
    geo.computeBoundingSphere();
    return geo;
  }

  // ───────────────────────── ancient army units ─────────────────────────
  const C = {
    armor: 0x5d6457, armorDk: 0x474d43, cloth: 0x2e2a21, skin: 0xa9815d,
    helm: 0x4a4f46, tassel: 0x9c2c1c, wood: 0x4b3826, iron: 0x9aa0a2,
    shield: 0x7c6b43, gold: 0x8a6d32, teal: 0x46564f, tealDk: 0x37443e,
    horse: 0x342920, saddle: 0x6b2d1b, bronze: 0x6f5230, robe: 0x5a2116
  };

  function humanParts(o) {
    o = o || {};
    const A = o.armor || C.armor, AD = o.armorDk || C.armorDk, H = o.helm || C.helm, L = o.cloth || C.cloth;
    return [
      bx(0.34, 0.50, 0.22, 0, 0.25, 0, L),
      bx(0.46, 0.34, 0.28, 0, 0.62, 0, AD),
      bx(0.44, 0.46, 0.26, 0, 1.02, 0, A),
      bx(0.60, 0.14, 0.28, 0, 1.24, 0, AD),
      bx(0.12, 0.42, 0.14, -0.30, 1.00, 0, AD),
      bx(0.12, 0.42, 0.14, 0.30, 1.00, 0, AD),
      sp(0.13, 6, 5, 0, 1.42, 0, C.skin),
      cn(0.20, 0.26, 6, 0, 1.60, 0, H),
      cy(0.25, 0.25, 0.035, 6, 0, 1.47, 0, H),
      bx(0.06, 0.13, 0.06, 0, 1.78, 0, o.tassel || C.tassel)
    ];
  }
  function addSpear(p, x, y, z, rz, len) {
    p.push(cy(0.018, 0.022, len, 5, x, y, z, C.wood, 0, 0, rz));
    const s = Math.sin(rz || 0), c = Math.cos(rz || 0);
    p.push(cn(0.05, 0.26, 4, x - s * (len / 2 + 0.1), y + c * (len / 2 + 0.1), z, C.iron, 0, 0, rz));
  }

  function geoUnit(type) {
    let p;
    if (type === 'spear') {
      p = humanParts({});
      addSpear(p, 0.34, 1.28, 0.02, -0.09, 2.45);
    } else if (type === 'shield') {
      p = humanParts({ armor: C.teal, armorDk: C.tealDk, helm: 0x434b45 });
      p.push(cy(0.4, 0.4, 0.07, 10, -0.2, 1.0, -0.36, C.shield, Math.PI / 2, 0, 0));
      p.push(sp(0.09, 5, 4, -0.2, 1.0, -0.43, C.gold));
      p.push(bx(0.05, 0.62, 0.035, 0.36, 1.18, -0.1, C.iron, 0.5, 0, 0.05));
    } else if (type === 'cav') {
      p = [
        bx(0.55, 0.58, 1.55, 0, 1.18, 0.05, C.horse),
        bx(0.28, 0.62, 0.42, 0, 1.60, -0.62, C.horse, -0.55, 0, 0),
        bx(0.22, 0.26, 0.52, 0, 1.94, -0.93, C.horse, 0.45, 0, 0),
        bx(0.11, 0.86, 0.13, -0.17, 0.43, -0.52, C.horse),
        bx(0.11, 0.86, 0.13, 0.17, 0.43, -0.52, C.horse),
        bx(0.11, 0.86, 0.13, -0.17, 0.43, 0.58, C.horse),
        bx(0.11, 0.86, 0.13, 0.17, 0.43, 0.58, C.horse),
        bx(0.09, 0.55, 0.09, 0, 1.22, 0.86, C.horse, 0.55, 0, 0),
        bx(0.66, 0.1, 0.78, 0, 1.5, 0.02, C.saddle),
        bx(0.42, 0.46, 0.27, 0, 2.02, 0.02, C.armor),
        bx(0.56, 0.13, 0.28, 0, 2.23, 0.02, C.armorDk),
        bx(0.12, 0.4, 0.14, -0.29, 2.0, 0.02, C.armorDk),
        bx(0.13, 0.54, 0.16, -0.32, 1.62, -0.02, C.cloth),
        bx(0.13, 0.54, 0.16, 0.32, 1.62, -0.02, C.cloth),
        sp(0.125, 6, 5, 0, 2.4, 0.02, C.skin),
        cn(0.19, 0.25, 6, 0, 2.57, 0.02, C.helm),
        cy(0.24, 0.24, 0.035, 6, 0, 2.45, 0.02, C.helm),
        bx(0.06, 0.13, 0.06, 0, 2.75, 0.02, C.tassel)
      ];
      addSpear(p, 0.4, 2.02, 0.1, -0.42, 2.5);
    } else if (type === 'banner') {
      p = humanParts({ armor: 0x585f53 });
      p.push(cy(0.03, 0.035, 3.9, 5, 0.44, 1.9, 0.08, C.wood));
      p.push(bx(1.34, 0.06, 0.06, 0.44, 3.72, 0.08, C.wood));
    } else if (type === 'general') {
      p = humanParts({ armor: C.bronze, armorDk: 0x4d3620, helm: 0x3d382c, cloth: C.robe, tassel: 0xc79a3a });
      p.push(bx(0.80, 1.2, 0.08, 0, 1.0, 0.27, C.robe, 0.08, 0, 0));
      p.push(cn(0.1, 0.56, 5, 0, 2.06, 0, 0xa02416));
      p.push(cn(0.25, 0.32, 6, 0, 1.68, 0, 0x3d382c));
      p.push(cy(0.31, 0.31, 0.04, 6, 0, 1.52, 0, 0x3d382c));
      p.push(cy(0.03, 0.03, 3.5, 5, 0.46, 1.6, 0.02, C.wood, 0, 0, -0.05));
      p.push(bx(0.36, 0.52, 0.06, 0.63, 3.35, 0.02, C.iron));
      p.push(bx(0.2, 0.24, 0.06, 0.5, 3.05, 0.02, C.iron, 0, 0, 0.4));
      p.push(bx(0.5, 0.16, 0.32, 0, 1.3, 0, 0xc79a3a));
    } else {
      p = humanParts({});
    }
    return mergeParts(p);
  }

  // ───────────────────────── allied WW2 soldiers (v2) ─────────────────────────
  // 병과별: rifle(소총수) · mg(기관총조) · mortar(박격포조). 모델 정면 = 로컬 -z
  function geoAlly(type) {
    const U = 0x4f5637, UD = 0x3c422c, HLM = 0x3d4434, SKIN = 0xb08a65, WOOD = 0x5b3d22, STEEL = 0x2c2f2c,
      PACK = 0x5c5a3a, BOOT = 0x2a241c, BELT = 0x2c2a20, CRATE = 0x4b5233;
    const p = [];
    if (type === 'rifle') {
      // legs + boots
      p.push(bx(0.17, 0.70, 0.19, -0.11, 0.42, 0.02, UD)); p.push(bx(0.17, 0.70, 0.19, 0.11, 0.42, 0.02, UD));
      p.push(bx(0.18, 0.13, 0.28, -0.11, 0.07, -0.03, BOOT)); p.push(bx(0.18, 0.13, 0.28, 0.11, 0.07, -0.03, BOOT));
      // torso + belt + pouches
      p.push(bx(0.46, 0.54, 0.26, 0, 1.06, 0, U));
      p.push(bx(0.49, 0.08, 0.29, 0, 0.85, 0, BELT));
      p.push(bx(0.42, 0.07, 0.1, 0, 0.84, -0.17, 0x6b5a34));
      // pack + bedroll
      p.push(bx(0.34, 0.38, 0.19, 0, 1.08, 0.24, PACK));
      p.push(cy(0.075, 0.075, 0.36, 6, 0, 1.31, 0.24, 0x6b6146, 0, 0, Math.PI / 2));
      // head + helmet
      p.push(sp(0.135, 7, 5, 0, 1.5, -0.01, SKIN));
      p.push(cy(0.22, 0.23, 0.1, 8, 0, 1.6, -0.01, HLM));
      p.push(sp(0.155, 8, 5, 0, 1.66, -0.01, HLM));
      // arms holding rifle forward
      p.push(bx(0.12, 0.42, 0.13, -0.28, 1.12, -0.06, U));
      p.push(bx(0.12, 0.13, 0.46, -0.24, 1.10, -0.3, U));
      p.push(bx(0.12, 0.42, 0.13, 0.28, 1.15, 0.0, U));
      p.push(bx(0.12, 0.13, 0.34, 0.25, 1.17, -0.22, U));
      // rifle
      p.push(bx(0.05, 0.085, 0.62, 0.2, 1.14, -0.42, WOOD));
      p.push(cy(0.017, 0.017, 0.52, 5, 0.2, 1.16, -0.93, STEEL, Math.PI / 2, 0, 0));
      p.push(bx(0.04, 0.05, 0.2, 0.2, 1.19, -0.72, 0x3a3226));
    } else if (type === 'mg') {
      // crouched gunner behind tripod MG
      p.push(bx(0.4, 0.36, 0.24, -0.15, 0.55, 0.2, UD));
      p.push(bx(0.46, 0.5, 0.26, -0.15, 0.95, 0.15, U));
      p.push(bx(0.34, 0.34, 0.17, -0.15, 1.0, 0.36, PACK));
      p.push(sp(0.13, 7, 5, -0.15, 1.34, 0.08, SKIN));
      p.push(cy(0.21, 0.22, 0.1, 8, -0.15, 1.44, 0.08, HLM));
      p.push(sp(0.15, 8, 5, -0.15, 1.5, 0.08, HLM));
      p.push(bx(0.11, 0.36, 0.12, -0.42, 0.94, -0.02, U));
      p.push(bx(0.11, 0.36, 0.12, 0.12, 0.94, -0.02, U));
      // medium MG on bipod (barrel forward -z)
      p.push(bx(0.13, 0.16, 0.55, 0, 1.02, -0.45, STEEL));
      p.push(cy(0.035, 0.04, 0.7, 6, 0, 1.04, -1.05, 0x1f211f, Math.PI / 2, 0, 0));
      p.push(bx(0.09, 0.09, 0.42, 0, 1.11, -0.86, 0x33362f));
      p.push(cy(0.016, 0.016, 0.55, 4, -0.14, 0.78, -0.78, STEEL, 0.55, 0, 0.35));
      p.push(cy(0.016, 0.016, 0.55, 4, 0.14, 0.78, -0.78, STEEL, 0.55, 0, -0.35));
      p.push(bx(0.17, 0.2, 0.3, 0.26, 0.78, -0.5, CRATE));
    } else {
      // mortar crew: kneeling soldier + tube on baseplate
      p.push(bx(0.4, 0.34, 0.26, -0.42, 0.42, 0.12, UD));
      p.push(bx(0.44, 0.48, 0.26, -0.42, 0.8, 0.08, U));
      p.push(bx(0.32, 0.32, 0.16, -0.42, 0.84, 0.28, PACK));
      p.push(sp(0.13, 7, 5, -0.42, 1.16, 0.02, SKIN));
      p.push(cy(0.21, 0.22, 0.1, 8, -0.42, 1.26, 0.02, HLM));
      p.push(sp(0.15, 8, 5, -0.42, 1.32, 0.02, HLM));
      p.push(bx(0.11, 0.36, 0.34, -0.24, 0.78, -0.14, U));
      p.push(bx(0.42, 0.07, 0.42, 0.2, 0.045, -0.1, 0x33352f));
      p.push(cy(0.055, 0.07, 1.0, 7, 0.2, 0.52, -0.18, 0x232522, -0.72, 0, 0));
      p.push(cy(0.02, 0.02, 0.56, 4, 0.04, 0.5, -0.1, STEEL, 0.5, 0, 0.5));
      p.push(cy(0.02, 0.02, 0.56, 4, 0.36, 0.5, -0.1, STEEL, 0.5, 0, -0.5));
      p.push(bx(0.3, 0.2, 0.24, -0.05, 0.12, 0.42, CRATE));
      p.push(cy(0.04, 0.04, 0.22, 5, 0.0, 0.28, 0.42, 0x3b3d35));
    }
    return mergeParts(p);
  }

  // ───────────────────────── props ─────────────────────────
  function geoBag() {
    const g = new THREE.SphereGeometry(0.5, 6, 4);
    g.scale(1.0, 0.46, 0.66);
    g.computeVertexNormals();
    return g;
  }
  function geoWire() { return new THREE.CylinderGeometry(0.02, 0.02, 1, 4); }
  function geoHedge() { return new THREE.BoxGeometry(0.17, 2.7, 0.17); }
  function geoTree() {
    const p = [
      cy(0.14, 0.32, 5.6, 6, 0, 2.8, 0, 0x241f18),
      cy(0.05, 0.1, 3.0, 5, 0.7, 4.3, 0, 0x241f18, 0, 0, -0.75),
      cy(0.05, 0.09, 2.6, 5, -0.6, 4.7, 0.2, 0x241f18, 0.2, 0, 0.7),
      cy(0.04, 0.08, 2.2, 5, 0.1, 5.2, -0.5, 0x241f18, 0.8, 0, 0.1),
      cy(0.03, 0.06, 1.8, 5, 1.2, 5.1, 0.1, 0x241f18, 0, 0, -1.25),
      cy(0.03, 0.06, 1.6, 5, -1.05, 5.45, 0, 0x241f18, 0, 0, 1.2)
    ];
    return mergeParts(p);
  }
  function geoHouse() {
    const p = [
      bx(10, 4.6, 7, 0, 2.3, 0, 0x4b4338),
      bx(10.4, 0.4, 7.4, 0, 4.55, 0, 0x3a332b),
      bx(5.6, 0.4, 8.2, -2.4, 5.7, 0, 0x332d26, 0, 0, 0.62),
      bx(3.4, 0.4, 8.2, 3.0, 5.5, 0, 0x332d26, 0, 0, -0.55),
      bx(1.7, 2.6, 1.0, -3.6, 5.1, 2.4, 0x3c352e),
      bx(4.6, 2.2, 2.0, 1.0, 1.4, -3.3, 0x3f382f), // broken wall
      bx(1.4, 3.0, 0.3, -2.2, 1.5, -3.56, 0x1c1915) // dark doorway
    ];
    return mergeParts(p);
  }
  function geoWreck() {
    const p = [
      bx(3.0, 1.0, 4.9, 0, 0.9, 0, 0x232120),
      bx(2.4, 0.7, 2.4, 0.2, 1.75, 0.3, 0x1f1d1c, 0, 0.3, 0),
      cy(0.08, 0.09, 2.8, 6, 0.75, 1.95, -1.3, 0x1c1b1a, Math.PI / 2 + 0.2, 0.25, 0),
      bx(0.55, 0.9, 4.4, -1.5, 0.62, 0, 0x181716),
      bx(0.55, 0.9, 4.4, 1.5, 0.62, 0, 0x181716)
    ];
    return mergeParts(p);
  }

  // ───────────────────────── vehicles & gun ─────────────────────────
  function buildTank() {
    const hullGeo = mergeParts([
      bx(3.0, 1.05, 4.9, 0, 1.08, 0, 0x4d5a3a),
      bx(2.55, 0.6, 3.5, 0, 1.85, 0.18, 0x556340),
      bx(2.9, 0.18, 1.5, 0, 1.6, -2.45, 0x475336, 0.62, 0, 0),
      bx(0.56, 0.95, 5.05, -1.55, 0.72, 0, 0x1c1d1a),
      bx(0.56, 0.95, 5.05, 1.55, 0.72, 0, 0x1c1d1a),
      bx(0.62, 0.1, 4.9, -1.55, 1.27, 0, 0x475336),
      bx(0.62, 0.1, 4.9, 1.55, 1.27, 0, 0x475336),
      bx(0.82, 0.4, 0.86, -1.98, 1.52, 1.35, 0x3c4630),
      bx(0.82, 0.4, 0.86, 1.98, 1.52, 1.35, 0x3c4630),
      bx(3.05, 0.5, 0.2, 0, 1.35, 2.5, 0x3a452e)
    ]);
    const hullMat = new THREE.MeshLambertMaterial({ vertexColors: true });
    const g = new THREE.Group();
    const hull = new THREE.Mesh(hullGeo, hullMat);
    g.add(hull);
    const turret = new THREE.Group();
    turret.position.set(0, 2.15, 0.25);
    const tGeo = mergeParts([
      cy(0.8, 1.05, 0.72, 8, 0, 0.32, 0, 0x5a6844),
      bx(0.64, 0.42, 0.6, 0, 0.34, -1.1, 0x4d5a3a),
      bx(0.3, 0.18, 0.3, -0.42, 0.72, -0.15, 0x3d4830),
      bx(0.34, 0.2, 0.34, 0.42, 0.72, -0.1, 0x3d4830)
    ]);
    const tMesh = new THREE.Mesh(tGeo, hullMat);
    turret.add(tMesh);
    const barrel = new THREE.Mesh(new THREE.CylinderGeometry(0.07, 0.095, 3.4, 7), new THREE.MeshLambertMaterial({ color: 0x3e4932 }));
    barrel.rotation.x = Math.PI / 2;
    barrel.position.set(0, 0.34, -2.85);
    turret.add(barrel);
    const muzzle = new THREE.Object3D();
    muzzle.position.set(0, 0.34, -4.55);
    turret.add(muzzle);
    g.add(turret);
    return { group: g, turret: turret, muzzle: muzzle };
  }

  function buildPlane() {
    const geo = mergeParts([
      bx(1.5, 1.5, 13.2, 0, 0, 0.6, 0x303537),
      bx(1.12, 1.12, 2.4, 0, -0.1, -7.1, 0x2c3032),
      bx(0.88, 0.5, 1.8, 0, 0.92, -3.2, 0x3a4042),
      bx(24, 0.3, 3.4, 0, -0.1, -1.0, 0x2b2f30),
      bx(8.2, 0.22, 1.7, 0, 0.3, 6.3, 0x2b2f30),
      bx(0.24, 2.3, 1.6, 0, 1.5, 6.4, 0x2b2f30),
      bx(0.95, 0.95, 2.9, -3.7, -0.15, -1.4, 0x26292a),
      bx(0.95, 0.95, 2.9, 3.7, -0.15, -1.4, 0x26292a),
      bx(0.9, 0.9, 2.7, -7.1, -0.2, -1.2, 0x26292a),
      bx(0.9, 0.9, 2.7, 7.1, -0.2, -1.2, 0x26292a)
    ]);
    const m = new THREE.Mesh(geo, new THREE.MeshLambertMaterial({ vertexColors: true, fog: false }));
    const g = new THREE.Group(); g.add(m);
    return g;
  }

  function buildMG() {
    const steel = new THREE.MeshLambertMaterial({ color: 0x2a2c29 });
    const steel2 = new THREE.MeshLambertMaterial({ color: 0x3a3d38 });
    const olive = new THREE.MeshLambertMaterial({ color: 0x4d5535 });
    const wood = new THREE.MeshLambertMaterial({ color: 0x4a3524 });
    const g = new THREE.Group();
    // tripod
    for (let i = 0; i < 3; i++) {
      const leg = new THREE.Mesh(new THREE.CylinderGeometry(0.022, 0.028, 0.95, 5), steel);
      const a = i * 2.094 + 0.5;
      leg.position.set(Math.sin(a) * 0.3, -0.42, -Math.cos(a) * 0.3 + 0.12);
      leg.rotation.set(Math.cos(a) * 0.42, 0, Math.sin(a) * 0.42);
      g.add(leg);
    }
    const collar = new THREE.Mesh(new THREE.CylinderGeometry(0.05, 0.06, 0.12, 6), steel);
    collar.position.set(0, 0.02, 0.1); g.add(collar);
    // receiver
    const rec = new THREE.Mesh(new THREE.BoxGeometry(0.13, 0.15, 0.58), steel);
    rec.position.set(0, 0.08, 0.12); g.add(rec);
    // barrel shroud + barrel
    const shroud = new THREE.Mesh(new THREE.CylinderGeometry(0.05, 0.05, 0.42, 8), steel2);
    shroud.rotation.x = Math.PI / 2; shroud.position.set(0, 0.09, -0.36); g.add(shroud);
    const barrel = new THREE.Mesh(new THREE.CylinderGeometry(0.02, 0.024, 0.62, 6), steel);
    barrel.rotation.x = Math.PI / 2; barrel.position.set(0, 0.09, -0.84); g.add(barrel);
    const flash = new THREE.Mesh(new THREE.ConeGeometry(0.05, 0.14, 6), steel2);
    flash.rotation.x = -Math.PI / 2; flash.position.set(0, 0.09, -1.16); g.add(flash);
    // ammo box + belt
    const box = new THREE.Mesh(new THREE.BoxGeometry(0.17, 0.2, 0.28), olive);
    box.position.set(0.17, -0.04, 0.08); g.add(box);
    const belt = new THREE.Mesh(new THREE.BoxGeometry(0.05, 0.03, 0.3), new THREE.MeshLambertMaterial({ color: 0x8a7436 }));
    belt.position.set(0.08, 0.1, 0.05); belt.rotation.y = 0.5; g.add(belt);
    // spade grips
    const grip = new THREE.Mesh(new THREE.BoxGeometry(0.05, 0.14, 0.05), wood);
    grip.position.set(0, 0.07, 0.45); g.add(grip);
    const muzzle = new THREE.Object3D();
    muzzle.position.set(0, 0.09, -1.25);
    g.add(muzzle);
    return { group: g, muzzle: muzzle, kind: 'm1919' };
  }

  // ── v4.2: 병합 파츠용 스트럿(두 점을 잇는 원기둥) · 단일 버텍스컬러 메시 ──
  function bar(x0, y0, z0, x1, y1, z1, r, col, seg) {
    const ax = x1 - x0, ay = y1 - y0, az = z1 - z0;
    const len = Math.sqrt(ax * ax + ay * ay + az * az) || 0.001;
    const q = new THREE.Quaternion().setFromUnitVectors(new THREE.Vector3(0, 1, 0), new THREE.Vector3(ax / len, ay / len, az / len));
    const m = new THREE.Matrix4().compose(new THREE.Vector3((x0 + x1) / 2, (y0 + y1) / 2, (z0 + z1) / 2), q, new THREE.Vector3(1, 1, 1));
    return { g: new THREE.CylinderGeometry(r, r, len, seg || 6), m: m, c: col };
  }
  function gunMesh(parts) {
    const mesh = new THREE.Mesh(mergeParts(parts), new THREE.MeshLambertMaterial({ vertexColors: true, fog: false }));
    const g = new THREE.Group(); g.add(mesh);
    return g;
  }

  // ── v4.2: MG 42 — 구멍 뚫린 사각형 냉각 재킷 · 소염기 · 넓은 양각대 · 나무 개머리판 ──
  function buildMG42() {
    const S = 0x2b2e2a, S2 = 0x3c403a, DK = 0x070807, WD = 0x3e2d1e, OL = 0x475033, BLT = 0x8f7a3a;
    const p = [];
    // 넓은 양각대 + 후방 지지대(마운트)
    p.push(bar(0.05, 0.0, -0.62, 0.52, -0.82, -0.98, 0.024, S));
    p.push(bar(-0.05, 0.0, -0.62, -0.52, -0.82, -0.98, 0.024, S));
    p.push(bar(0, -0.03, 0.30, 0, -0.9, 0.58, 0.024, S));
    p.push(bx(0.19, 0.06, 0.24, 0, -0.01, 0.1, S2));
    // 리시버 + 덮개
    p.push(bx(0.12, 0.13, 0.48, 0, 0.09, 0.16, S));
    p.push(bx(0.105, 0.045, 0.36, 0, 0.17, 0.12, S2));
    // 권총 손잡이 + 개머리판
    p.push(bx(0.05, 0.15, 0.07, 0, -0.02, 0.42, WD));
    p.push(bx(0.075, 0.13, 0.34, 0, 0.08, 0.66, WD));
    // 구멍 뚫린 사각형 냉각 재킷(양옆 3줄 × 8개 + 윗면 2줄 × 8개)
    p.push(bx(0.115, 0.115, 0.54, 0, 0.09, -0.36, S2));
    for (let side = -1; side <= 1; side += 2) {
      for (let r = 0; r < 3; r++) {
        for (let c = 0; c < 8; c++) {
          p.push(bx(0.014, 0.021, 0.032, side * 0.0575, 0.062 + r * 0.028, -0.585 + c * 0.065, DK));
        }
      }
    }
    for (let r = 0; r < 2; r++) {
      for (let c = 0; c < 8; c++) p.push(bx(0.022, 0.014, 0.032, -0.026 + r * 0.052, 0.1475, -0.585 + c * 0.065, DK));
    }
    // 총신 + 소염기(양옆 슬롯)
    p.push(cy(0.022, 0.024, 0.5, 8, 0, 0.09, -0.88, 0x222421, Math.PI / 2, 0, 0));
    p.push(cy(0.048, 0.042, 0.16, 8, 0, 0.09, -1.17, 0x343831, Math.PI / 2, 0, 0));
    p.push(bx(0.104, 0.018, 0.034, 0, 0.09, -1.13, DK));
    p.push(bx(0.104, 0.018, 0.034, 0, 0.09, -1.19, DK));
    p.push(cn(0.05, 0.1, 8, 0, 0.09, -1.29, 0x2b2e2a, -Math.PI / 2, 0, 0));
    // 가늠자 · 가늠쇠
    p.push(bx(0.016, 0.08, 0.02, 0, 0.19, -0.86, S));
    p.push(bx(0.07, 0.05, 0.02, 0, 0.19, 0.30, S));
    // 급탄구 + 탄띠 + 탄약통
    p.push(bx(0.22, 0.19, 0.30, 0.22, -0.04, 0.14, OL));
    p.push(bx(0.06, 0.035, 0.30, 0.11, 0.105, 0.06, BLT, 0, 0.45, 0));
    p.push(bx(0.05, 0.02, 0.2, 0.05, 0.152, 0.16, BLT));
    const g = gunMesh(p);
    const muzzle = new THREE.Object3D(); muzzle.position.set(0, 0.09, -1.36); g.add(muzzle);
    return { group: g, muzzle: muzzle, kind: 'mg42' };
  }

  // ── v4.2: M2 .50 브라우닝 — 굵고 긴 총신 · 대형 손잡이(스페이드 그립) · 냉각 구멍 재킷 · 중삼각대 ──
  function buildM2() {
    const S = 0x242624, S2 = 0x363a34, DK = 0x080908, WD = 0x3e2d1e, OL = 0x4a5334, BLT = 0x9a8340;
    const p = [];
    // 묵직한 삼각대(양옆 넓게 + 후방)
    p.push(bar(0.0, -0.03, 0.16, 0.6, -0.82, -0.42, 0.034, S));
    p.push(bar(0.0, -0.03, 0.16, -0.6, -0.82, -0.42, 0.034, S));
    p.push(bar(0.0, -0.03, 0.22, 0.0, -0.9, 0.64, 0.034, S));
    p.push(bx(0.26, 0.085, 0.3, 0, -0.01, 0.08, S2));
    // 대형 리시버 + 덮개 + 급탄 덮개
    p.push(bx(0.16, 0.16, 0.62, 0, 0.10, 0.16, S));
    p.push(bx(0.145, 0.05, 0.48, 0, 0.205, 0.1, S2));
    p.push(bx(0.06, 0.06, 0.2, 0, 0.245, 0.0, S));
    // 냉각 구멍 재킷(원통 + 양옆 2줄 × 8 + 윗면 8)
    p.push(cy(0.068, 0.068, 0.66, 10, 0, 0.10, -0.5, S2, Math.PI / 2, 0, 0));
    for (let side = -1; side <= 1; side += 2) {
      for (let r = 0; r < 2; r++) {
        for (let c = 0; c < 8; c++) {
          p.push(bx(0.016, 0.028, 0.038, side * 0.064, 0.078 + r * 0.048, -0.76 + c * 0.072, DK));
        }
      }
    }
    for (let c = 0; c < 8; c++) p.push(bx(0.032, 0.016, 0.038, 0, 0.168, -0.76 + c * 0.072, DK));
    // 굵고 긴 총신 + 포구 + 소염기
    p.push(cy(0.036, 0.04, 0.78, 8, 0, 0.10, -1.2, 0x1e201e, Math.PI / 2, 0, 0));
    p.push(cy(0.052, 0.048, 0.14, 8, 0, 0.10, -1.56, S2, Math.PI / 2, 0, 0));
    p.push(cn(0.056, 0.2, 8, 0, 0.10, -1.7, S, -Math.PI / 2, 0, 0));
    // 가늠자 · 가늠쇠
    p.push(bx(0.02, 0.1, 0.025, 0, 0.22, -1.0, S));
    p.push(bx(0.09, 0.06, 0.025, 0, 0.22, 0.36, S));
    // 대형 스페이드 그립(양손 손잡이)
    p.push(bx(0.30, 0.05, 0.06, 0, 0.17, 0.55, S2));
    p.push(bx(0.055, 0.2, 0.075, -0.12, 0.06, 0.55, WD));
    p.push(bx(0.055, 0.2, 0.075, 0.12, 0.06, 0.55, WD));
    // 탄띠 + 대형 탄약통
    p.push(bx(0.24, 0.24, 0.34, 0.25, -0.05, 0.14, OL));
    p.push(bx(0.07, 0.04, 0.32, 0.12, 0.10, 0.03, BLT, 0, 0.5, 0));
    const g = gunMesh(p);
    const muzzle = new THREE.Object3D(); muzzle.position.set(0, 0.10, -1.82); g.add(muzzle);
    return { group: g, muzzle: muzzle, kind: 'm2' };
  }

  // ───────────────────────── FX POOLS ─────────────────────────

  // Point-sprite particle pool (custom shader: per-particle size & alpha)
  class PPool {
    constructor(scene, max, additive, tex) {
      this.max = max; this.cur = 0;
      const F = (n) => new Float32Array(n);
      this.pos = F(max * 3); this.col = F(max * 3); this.siz = F(max); this.alp = F(max);
      this.vx = F(max); this.vy = F(max); this.vz = F(max);
      this.life = F(max); this.ml = F(max); this.s0 = F(max); this.s1 = F(max);
      this.c0 = F(max * 3); this.c1 = F(max * 3);
      this.a0 = F(max); this.grav = F(max); this.drag = F(max); this.fin = new Uint8Array(max);
      this.geo = new THREE.BufferGeometry();
      this.geo.setAttribute('position', new THREE.BufferAttribute(this.pos, 3));
      this.geo.setAttribute('pcol', new THREE.BufferAttribute(this.col, 3));
      this.geo.setAttribute('psize', new THREE.BufferAttribute(this.siz, 1));
      this.geo.setAttribute('palpha', new THREE.BufferAttribute(this.alp, 1));
      this.geo.boundingSphere = new THREE.Sphere(new THREE.Vector3(), 1e6);
      this.mat = new THREE.ShaderMaterial({
        uniforms: { tex: { value: tex }, pxScale: { value: 600.0 } },
        vertexShader:
          'attribute float psize; attribute float palpha; attribute vec3 pcol; uniform float pxScale;' +
          'varying float vA; varying vec3 vC;' +
          'void main(){ vA = palpha; vC = pcol; vec4 mv = modelViewMatrix * vec4(position, 1.0);' +
          'gl_PointSize = clamp(psize * pxScale / max(0.6, -mv.z), 0.0, 600.0);' +
          'gl_Position = projectionMatrix * mv; }',
        fragmentShader:
          'uniform sampler2D tex; varying float vA; varying vec3 vC;' +
          'void main(){ float a = texture2D(tex, gl_PointCoord).a * vA; if (a < 0.006) discard; gl_FragColor = vec4(vC, a); }',
        transparent: true, depthWrite: false, depthTest: true,
        blending: additive ? THREE.AdditiveBlending : THREE.NormalBlending
      });
      this.obj = new THREE.Points(this.geo, this.mat);
      this.obj.frustumCulled = false;
      this.obj.renderOrder = additive ? 8 : 6;
      scene.add(this.obj);
    }
    // o: {x,y,z,vx,vy,vz,life,s0,s1,c0:[r,g,b],c1:[r,g,b],a0,grav,drag,fin}
    spawn(o) {
      const i = this.cur; this.cur = (this.cur + 1) % this.max;
      const i3 = i * 3;
      this.pos[i3] = o.x; this.pos[i3 + 1] = o.y; this.pos[i3 + 2] = o.z;
      this.vx[i] = o.vx || 0; this.vy[i] = o.vy || 0; this.vz[i] = o.vz || 0;
      this.life[i] = o.life; this.ml[i] = o.life;
      this.s0[i] = o.s0; this.s1[i] = o.s1 == null ? o.s0 : o.s1;
      const c0 = o.c0 || [1, 1, 1], c1 = o.c1 || c0;
      this.c0[i3] = c0[0]; this.c0[i3 + 1] = c0[1]; this.c0[i3 + 2] = c0[2];
      this.c1[i3] = c1[0]; this.c1[i3 + 1] = c1[1]; this.c1[i3 + 2] = c1[2];
      this.a0[i] = o.a0 == null ? 1 : o.a0;
      this.grav[i] = o.grav || 0; this.drag[i] = o.drag == null ? 1 : o.drag;
      this.fin[i] = o.fin ? 1 : 0;
      this.siz[i] = o.s0; this.alp[i] = 0;
      this.col[i3] = c0[0]; this.col[i3 + 1] = c0[1]; this.col[i3 + 2] = c0[2];
    }
    update(dt) {
      const { pos, col, siz, alp, vx, vy, vz, life, ml, s0, s1, c0, c1, a0, grav, drag, fin } = this;
      for (let i = 0; i < this.max; i++) {
        if (life[i] <= 0) { if (alp[i] !== 0) alp[i] = 0; continue; }
        life[i] -= dt;
        if (life[i] <= 0) { alp[i] = 0; continue; }
        const k = 1 - life[i] / ml[i];
        const dg = Math.pow(drag[i], dt * 60);
        vx[i] *= dg; vy[i] = vy[i] * dg + grav[i] * dt; vz[i] *= dg;
        const i3 = i * 3;
        pos[i3] += vx[i] * dt; pos[i3 + 1] += vy[i] * dt; pos[i3 + 2] += vz[i] * dt;
        if (pos[i3 + 1] < 0.05) { pos[i3 + 1] = 0.05; vy[i] *= -0.25; vx[i] *= 0.6; vz[i] *= 0.6; }
        siz[i] = s0[i] + (s1[i] - s0[i]) * k;
        col[i3] = c0[i3] + (c1[i3] - c0[i3]) * k;
        col[i3 + 1] = c0[i3 + 1] + (c1[i3 + 1] - c0[i3 + 1]) * k;
        col[i3 + 2] = c0[i3 + 2] + (c1[i3 + 2] - c0[i3 + 2]) * k;
        let a = (1 - k) * (1 - k * 0.35);
        if (fin[i]) a *= Math.min(1, k / 0.12);
        else a *= (1 - k * 0.15);
        alp[i] = a0[i] * a;
      }
      this.geo.attributes.position.needsUpdate = true;
      this.geo.attributes.pcol.needsUpdate = true;
      this.geo.attributes.psize.needsUpdate = true;
      this.geo.attributes.palpha.needsUpdate = true;
    }
    clear() {
      for (let i = 0; i < this.max; i++) { this.life[i] = 0; this.alp[i] = 0; }
      this.geo.attributes.palpha.needsUpdate = true;
    }
  }

  // Billboard sprite pool (explosions, flashes, mushroom cloud)
  class SpritePool {
    constructor(scene, tex, count, additive, order) {
      this.items = []; this.cur = 0;
      for (let i = 0; i < count; i++) {
        const m = new THREE.SpriteMaterial({
          map: tex, transparent: true, depthWrite: false, fog: false,
          blending: additive ? THREE.AdditiveBlending : THREE.NormalBlending, opacity: 0
        });
        const s = new THREE.Sprite(m);
        s.visible = false; s.renderOrder = order || 7;
        scene.add(s);
        this.items.push({ s, m, on: false, t: 0, dur: 1, x0: 0, y0: 0, z0: 0, x1: 0, y1: 0, z1: 0, s0: 1, s1: 1, c0: new THREE.Color(), c1: new THREE.Color(), a0: 1, fin: 0, hold: 0, ease: 1 });
      }
    }
    // o: {x,y,z, x1,y1,z1, s0,s1, c0,c1(hex/Color), dur, a0, fin, hold, ease}
    spawn(o) {
      const it = this.items[this.cur]; this.cur = (this.cur + 1) % this.items.length;
      it.on = true; it.t = 0; it.dur = o.dur || 0.5;
      it.x0 = o.x; it.y0 = o.y; it.z0 = o.z;
      it.x1 = o.x1 == null ? o.x : o.x1; it.y1 = o.y1 == null ? o.y : o.y1; it.z1 = o.z1 == null ? o.z : o.z1;
      it.s0 = o.s0; it.s1 = o.s1 == null ? o.s0 : o.s1;
      it.c0.set(o.c0 == null ? 0xffffff : o.c0); it.c1.set(o.c1 == null ? (o.c0 == null ? 0xffffff : o.c0) : o.c1);
      it.a0 = o.a0 == null ? 1 : o.a0;
      it.fin = o.fin || 0; it.hold = o.hold || 0; it.ease = o.ease == null ? 1 : o.ease;
      it.s.visible = true; it.s.position.set(it.x0, it.y0, it.z0);
      it.s.scale.setScalar(it.s0); it.m.color.copy(it.c0); it.m.opacity = 0;
      return it;
    }
    update(dt) {
      for (let i = 0; i < this.items.length; i++) {
        const it = this.items[i]; if (!it.on) continue;
        it.t += dt;
        const k = Math.min(1, it.t / it.dur);
        const e = it.ease ? 1 - (1 - k) * (1 - k) * (1 - k) : k;
        const s = it.s0 + (it.s1 - it.s0) * e;
        it.s.position.set(it.x0 + (it.x1 - it.x0) * e, it.y0 + (it.y1 - it.y0) * e, it.z0 + (it.z1 - it.z0) * e);
        it.s.scale.setScalar(s);
        it.m.color.copy(it.c0).lerp(it.c1, e);
        let a;
        if (it.hold > 0 && k < it.hold) a = it.a0;
        else if (it.hold > 0) { const kk = (k - it.hold) / (1 - it.hold); a = it.a0 * (1 - kk) * (1 - kk); }
        else a = it.a0 * (1 - k) * (1 - k * 0.3);
        if (it.fin) a *= Math.min(1, it.t / (it.dur * 0.14));
        it.m.opacity = a;
        if (k >= 1) { it.on = false; it.s.visible = false; }
      }
    }
    clear() { for (const it of this.items) { it.on = false; it.s.visible = false; } }
  }

  // Tracer tubes
  class TracerPool {
    constructor(scene, count) {
      this.items = []; this.cur = 0;
      const geo = new THREE.CylinderGeometry(1, 1, 1, 5);
      const mat = new THREE.MeshBasicMaterial({ color: 0xffd27a, transparent: true, opacity: 0.95, blending: THREE.AdditiveBlending, depthWrite: false, fog: false });
      this.mat = mat;
      for (let i = 0; i < count; i++) {
        const m = new THREE.Mesh(geo, mat);
        m.visible = false; m.frustumCulled = false; m.renderOrder = 9;
        scene.add(m);
        this.items.push({ m, on: false, x: 0, y: 0, z: 0, dx: 0, dy: 0, dz: 0, sp: 300, len: 8, tr: 0, tot: 100 });
      }
      this._up = new THREE.Vector3(0, 1, 0);
      this._dir = new THREE.Vector3();
      this._q = new THREE.Quaternion();
    }
    fire(x0, y0, z0, x1, y1, z1, speed, len, thick, bright) {
      const it = this.items[this.cur]; this.cur = (this.cur + 1) % this.items.length;
      let dx = x1 - x0, dy = y1 - y0, dz = z1 - z0;
      const L = Math.sqrt(dx * dx + dy * dy + dz * dz) || 1;
      dx /= L; dy /= L; dz /= L;
      it.on = true; it.x = x0; it.y = y0; it.z = z0; it.dx = dx; it.dy = dy; it.dz = dz;
      it.sp = speed || 280; it.len = Math.min(len || 8, L); it.tot = L; it.tr = 0;
      it.thick = thick || 0.075;
      it.m.visible = true;
      this._dir.set(dx, dy, dz);
      this._q.setFromUnitVectors(this._up, this._dir);
      it.m.quaternion.copy(this._q);
    }
    update(dt, camPos) {
      for (const it of this.items) {
        if (!it.on) continue;
        it.tr += it.sp * dt;
        if (it.tr - it.len * 0.5 >= it.tot) { it.on = false; it.m.visible = false; continue; }
        const head = Math.min(it.tr, it.tot), tail = Math.max(0, head - it.len);
        const mid = (head + tail) * 0.5, sl = Math.max(0.05, head - tail);
        it.m.position.set(it.x + it.dx * mid, it.y + it.dy * mid, it.z + it.dz * mid);
        const near = camPos ? Math.max(1.5, Math.hypot(it.m.position.x - camPos.x, it.m.position.y - camPos.y, it.m.position.z - camPos.z)) : 20;
        const th = it.thick * Math.max(1, near / 45); // keep far tracers readable
        it.m.scale.set(th, sl, th);
      }
    }
    clear() { for (const it of this.items) { it.on = false; it.m.visible = false; } }
  }

  // expanding ground shockwave rings
  class RingPool {
    constructor(scene, count) {
      this.items = []; this.cur = 0;
      const geo = new THREE.RingGeometry(0.8, 1.0, 44);
      geo.rotateX(-Math.PI / 2);
      this.geo = geo;
      for (let i = 0; i < count; i++) {
        const m = new THREE.MeshBasicMaterial({ color: 0xffffff, transparent: true, opacity: 0, depthWrite: false, side: THREE.DoubleSide, fog: false, blending: THREE.AdditiveBlending });
        const mesh = new THREE.Mesh(geo, m);
        mesh.visible = false; mesh.renderOrder = 7;
        scene.add(mesh);
        this.items.push({ mesh, m, on: false, t: 0, dur: 0.4, s0: 1, s1: 10, a0: 1, add: true });
      }
    }
    spawn(x, z, s0, s1, dur, color, a0, additive, y) {
      const it = this.items[this.cur]; this.cur = (this.cur + 1) % this.items.length;
      it.on = true; it.t = 0; it.dur = dur; it.s0 = s0; it.s1 = s1; it.a0 = a0; it.add = additive !== false;
      it.m.color.set(color == null ? 0xffffff : color);
      it.m.blending = it.add ? THREE.AdditiveBlending : THREE.NormalBlending;
      it.mesh.position.set(x, y == null ? 0.25 : y, z);
      it.mesh.scale.setScalar(s0); it.mesh.visible = true; it.m.opacity = a0;
    }
    update(dt) {
      for (const it of this.items) {
        if (!it.on) continue;
        it.t += dt;
        const k = Math.min(1, it.t / it.dur);
        const e = 1 - (1 - k) * (1 - k);
        it.mesh.scale.setScalar(it.s0 + (it.s1 - it.s0) * e);
        it.m.opacity = it.a0 * (1 - k) * (1 - k * 0.5);
        if (k >= 1) { it.on = false; it.mesh.visible = false; }
      }
    }
    clear() { for (const it of this.items) { it.on = false; it.mesh.visible = false; } }
  }

  // flying bullet casings
  class CasingPool {
    constructor(scene, count) {
      this.items = []; this.cur = 0;
      const geo = new THREE.CylinderGeometry(0.016, 0.018, 0.075, 5);
      const mat = new THREE.MeshBasicMaterial({ color: 0xc9a24a });
      for (let i = 0; i < count; i++) {
        const m = new THREE.Mesh(geo, mat);
        m.visible = false;
        scene.add(m);
        this.items.push({ m, on: false, x: 0, y: 0, z: 0, vx: 0, vy: 0, vz: 0, rx: 0, ry: 0, t: 0 });
      }
    }
    spawn(x, y, z, vx, vy, vz) {
      const it = this.items[this.cur]; this.cur = (this.cur + 1) % this.items.length;
      it.on = true; it.t = 0; it.x = x; it.y = y; it.z = z; it.vx = vx; it.vy = vy; it.vz = vz;
      it.rx = Math.random() * 6; it.ry = Math.random() * 6;
      it.m.visible = true;
    }
    update(dt) {
      for (const it of this.items) {
        if (!it.on) continue;
        it.t += dt;
        it.vy -= 9.8 * dt;
        it.x += it.vx * dt; it.y += it.vy * dt; it.z += it.vz * dt;
        it.rx += dt * 14; it.ry += dt * 9;
        if (it.y < 0.03) { it.on = false; it.m.visible = false; continue; }
        if (it.t > 3) { it.on = false; it.m.visible = false; continue; }
        it.m.position.set(it.x, it.y, it.z);
        it.m.rotation.set(it.rx, it.ry, 0);
      }
    }
    clear() { for (const it of this.items) { it.on = false; it.m.visible = false; } }
  }

  global.WModels = {
    mkCanvas, lcg, mat, mergeParts,
    texSoft, texSmoke, texFlash, texFire, texFlag, texGround, texSky,
    geoUnit, geoAlly, geoBag, geoWire, geoHedge, geoTree, geoHouse, geoWreck,
    buildTank, buildPlane, buildMG, buildMG42, buildM2,
    PPool, SpritePool, TracerPool, RingPool, CasingPool,
    COLORS: C
  };
})(window);
