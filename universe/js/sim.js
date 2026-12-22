/* 창세록 : 은하의 신 — 세계 시뮬레이션 */
(function (g) {
  'use strict';
  var SIM = {};
  var SW = 512, SH = 256; // 표면 격자 (경도 x 위도) — 근접 확대용 고해상도
  SIM.SW = SW; SIM.SH = SH;

  var SPEC = function (id) { return DATA.SPECIES_BY_ID[id] || DATA.SPECIES[0]; };

  /* ---- 행성 지형 함수 (표면 격자와 한 점 샘플이 같은 식을 쓴다) ---- */
  function fieldOf(p) {
    var f = p._fld;
    if (f) return f;
    var t = DATA.TYPE_BY_ID[p.typeId] || DATA.PLANET_TYPES[0];
    var s = p.seed | 0;
    f = {
      cont: 1.0 + (s % 100) / 300,                       // 대륙 크기 변화
      ox: (s % 977) * 0.137, oy: ((s >> 7) % 811) * 0.173, oz: ((s >> 13) % 733) * 0.211,
      ox2: (s >> 3) % 61 * 0.31, oz2: (s >> 11) % 67 * 0.29,
      gas: !!t.gas, sea: t.sea
    };
    p._fld = f;
    return f;
  }
  SIM.fieldOf = fieldOf;

  /* 방향벡터 기반 3D 노이즈 → 경도 0/2π 이음매도, 좌우 대칭도 없는 대륙 */
  SIM.rawH = function (p, lat, lon, f) {
    f = f || fieldOf(p);
    if (p.earth) return earthH(lat, lon);
    var cl = Math.cos(lat), sl = Math.sin(lat);
    var sx = cl * Math.cos(lon), sy = sl, sz = cl * Math.sin(lon);
    var n = U.fbm3(sx * 2.1 * f.cont + f.ox, sy * 2.1 * f.cont + f.oy, sz * 2.1 * f.cont + f.oz, 4, 0.52);
    var rid = U.fbm3(sx * 4.4 + f.ox2, sy * 4.4 + f.oy, sz * 4.4 + f.oz2, 4, 0.5);
    var ridge = 1 - Math.abs(rid * 2 - 1);
    var val = n * 0.86 + Math.pow(ridge, 2.6) * 0.34;
    if (f.gas) val = 0.5 + Math.sin(sy * 9 + n * 5) * 0.18 + n * 0.16;
    return val;
  };

  /* 표면을 통째로 만들지 않고 육지/바다를 가리는 기준값 (문명 배치용, 빠름) */
  SIM.landRef = function (p) {
    var f = fieldOf(p);
    if (p.earth) { f.seaRaw = 0.42; f.spread = 1; f.hiRaw = 1; return f; }
    if (f.seaRaw !== undefined) return f;
    var vals = [], i = 0, x, y, lat, lon;
    for (y = 0; y < 30; y++) {
      lat = (0.5 - (y + 0.5) / 30) * Math.PI;
      for (x = 0; x < 60; x++) {
        lon = ((x + 0.5) / 60) * U.TAU - Math.PI;
        vals.push(SIM.rawH(p, lat, lon, f));
      }
    }
    vals.sort(function (a, b) { return a - b; });
    var q = U.clamp(1 - f.sea, 0.03, 0.97);
    var idx = Math.min(vals.length - 1, Math.round(q * (vals.length - 1)));
    f.seaRaw = vals[idx];
    f.spread = Math.max(0.02, vals[vals.length - 1] - vals[0]);
    f.hiRaw = vals[vals.length - 1];
    return f;
  };

  SIM.landAt = function (p, lat, lon) {
    var f = SIM.landRef(p);
    return SIM.rawH(p, lat, lon, f) > f.seaRaw + f.spread * 0.035;
  };
  SIM.earthMaskAt = function (lat, lon) { return sampleMask(lat, lon); };
  SIM.earthVAt = function (lat, lon) { return earthV(lat, lon); };

  /* ================= 지구 실제 지형 ================= */
  var EG = null;
  function earthMask() {
    if (EG) return EG;
    var W = 720, H = 360;
    var land = new Float32Array(W * H);
    function pxx(lon) { return ((lon + 180) / 360) * W; }
    function pyy(lat) { return ((90 - lat) / 180) * H; }
    DATA.EARTH_LAND.forEach(function (poly) {
      var n = poly.length / 2, i;
      var latMin = 90, latMax = -90;
      for (i = 0; i < n; i++) { var la = poly[i * 2 + 1]; if (la < latMin) latMin = la; if (la > latMax) latMax = la; }
      var y0 = Math.max(0, Math.floor(pyy(latMax))), y1 = Math.min(H - 1, Math.ceil(pyy(latMin)));
      for (var y = y0; y <= y1; y++) {
        var lat = 90 - (y + 0.5) / H * 180;
        var xs = [];
        for (i = 0; i < n; i++) {
          var x1 = poly[i * 2], y1v = poly[i * 2 + 1];
          var x2 = poly[((i + 1) % n) * 2], y2v = poly[((i + 1) % n) * 2 + 1];
          if ((y1v <= lat && y2v > lat) || (y2v <= lat && y1v > lat)) {
            xs.push(x1 + (lat - y1v) / (y2v - y1v) * (x2 - x1));
          }
        }
        xs.sort(function (a, b) { return a - b; });
        for (i = 0; i + 1 < xs.length; i += 2) {
          var xa = Math.max(0, Math.ceil(pxx(xs[i]) - 0.5)), xb = Math.min(W - 1, Math.floor(pxx(xs[i + 1]) - 0.5));
          for (var x = xa; x <= xb; x++) land[y * W + x] = 1;
        }
      }
    });
    // 남극 대륙
    for (var y2 = 0; y2 < H; y2++) {
      var lat2 = 90 - (y2 + 0.5) / H * 180;
      for (var x3 = 0; x3 < W; x3++) {
        var lon2 = (x3 + 0.5) / W * 360 - 180;
        var edge = -66 + Math.sin(lon2 * Math.PI / 180 * 3) * 2.2 + Math.cos(lon2 * Math.PI / 180 * 5) * 1.8 + Math.sin(lon2 * Math.PI / 180 * 9) * 1.0;
        if (lat2 < edge) land[y2 * W + x3] = 1;
      }
    }
    // 해안선 부드럽게(박스 블러 1회 — 좁은 바다가 이어지지 않을 정도로만)
    var tmp = new Float32Array(W * H), m = land;
    for (var pass = 0; pass < 1; pass++) {
      for (var yy = 0; yy < H; yy++) {
        var row = yy * W;
        for (var xx = 0; xx < W; xx++) {
          var a = m[row + ((xx + W - 1) % W)], b = m[row + xx], c = m[row + ((xx + 1) % W)];
          tmp[row + xx] = (a + b + c) / 3;
        }
      }
      for (var yy2 = 0; yy2 < H; yy2++) {
        var r2 = yy2 * W, up = Math.max(0, yy2 - 1) * W, dn = Math.min(H - 1, yy2 + 1) * W;
        for (var xx2 = 0; xx2 < W; xx2++) m[r2 + xx2] = (tmp[up + xx2] + tmp[r2 + xx2] * 2 + tmp[dn + xx2]) / 4;
      }
    }
    EG = { w: W, h: H, mask: m };
    return EG;
  }
  function sampleMask(lat, lon) {
    var E = earthMask();
    var fx = ((lon + Math.PI) / U.TAU) * E.w, fy = ((Math.PI / 2 - lat) / Math.PI) * E.h;
    var x0 = Math.floor(fx), y0 = Math.floor(fy), tx = fx - x0, ty = fy - y0;
    x0 = ((x0 % E.w) + E.w) % E.w; var x1 = (x0 + 1) % E.w;
    y0 = U.clamp(y0, 0, E.h - 1); var y1 = U.clamp(y0 + 1, 0, E.h - 1);
    var M = E.mask;
    return (M[y0 * E.w + x0] * (1 - tx) + M[y0 * E.w + x1] * tx) * (1 - ty) + (M[y1 * E.w + x0] * (1 - tx) + M[y1 * E.w + x1] * tx) * ty;
  }
  function blobIn(lat, lon, list) {
    var best = 0, latD = lat * 57.2958, lonD = lon * 57.2958;
    for (var i = 0; i < list.length; i++) {
      var z = list[i];
      var dLat = latD - z[0], dLon = (lonD - z[1]) * Math.max(0.25, Math.cos(lat));
      var d2 = dLat * dLat + dLon * dLon, r2 = z[2] * z[2];
      if (d2 < r2 * 4) { var g = Math.exp(-d2 / r2); if (g * z[3] > best) best = g * z[3]; }
    }
    return best;
  }
  function earthH(lat, lon) {
    var cl = Math.cos(lat), sx = cl * Math.cos(lon), sy = Math.sin(lat), sz = cl * Math.sin(lon);
    var m = sampleMask(lat, lon);
    var n1 = U.fbm3(sx * 3.1 + 3.7, sy * 3.1 + 8.1, sz * 3.1 + 1.9, 4, 0.52);
    var ms = m + (n1 - 0.5) * 0.20;
    if (ms <= 0.5) {
      var depth = U.sat((0.5 - ms) * 2.2);
      return 0.30 - depth * 0.24 + (n1 - 0.5) * 0.04;
    }
    var t = U.sat((ms - 0.5) * 2.4);
    var rid = U.fbm3(sx * 6.1 + 17.3, sy * 6.1 + 4.1, sz * 6.1 + 9.7, 4, 0.5);
    var ridge = 1 - Math.abs(rid * 2 - 1);
    var mount = blobIn(lat, lon, DATA.EARTH_MOUNTAIN);
    var ice = Math.max(0, (Math.abs(lat) - 1.12) / 0.35);
    var h = 0.437 + t * 0.085 + Math.pow(ridge, 3) * (0.035 + mount * 0.9) + mount * 0.10 + (n1 - 0.5) * 0.03 + ice * 0.22;
    return U.clamp(h, 0.428, 0.99);
  }
  function earthV(lat, lon) {
    var cl = Math.cos(lat), sx = cl * Math.cos(lon), sy = Math.sin(lat), sz = cl * Math.sin(lon);
    var n = U.fbm3(sx * 2.2 + 41.7, sy * 2.2 + 7.3, sz * 2.2 + 21.1, 3, 0.5);
    var latD = Math.abs(lat) * 57.2958, lonD = lon * 57.2958;
    var v = 0.80 - latD / 90 * 0.28 + (n - 0.5) * 0.26;
    var dry = 0;
    for (var i = 0; i < DATA.EARTH_DESERT.length; i++) {
      var z = DATA.EARTH_DESERT[i];
      var dLat = latD - z[0], dLon = (lonD - z[1]) * Math.max(0.25, Math.cos(lat));
      var d2 = dLat * dLat + dLon * dLon, r2 = z[2] * z[2];
      if (d2 < r2 * 2.4) dry = Math.max(dry, Math.exp(-d2 / r2 * 1.6));
    }
    v = v * (1 - dry * 0.95) - dry * 0.10;
    var mount = blobIn(lat, lon, DATA.EARTH_MOUNTAIN);
    v -= mount * 0.30;
    if (latD > 60) v -= (latD - 60) / 22 * 0.35;
    return U.clamp(v, 0.02, 1);
  }
  /* 지구 가까운 바다/육지 판정 (가벼움) */
  function earthSnap(lat, lon) {
    if (sampleMask(lat, lon) > 0.58) return { lat: lat, lon: lon };
    for (var r = 1; r <= 8; r++) {
      for (var k = 0; k < 16; k++) {
        var a = k * Math.PI / 8;
        var dd = r * 0.035;
        var la = U.clamp(lat + Math.cos(a) * dd, -1.4, 1.4);
        var lo = lon + Math.sin(a) * dd / Math.max(0.2, Math.cos(lat));
        if (sampleMask(la, lo) > 0.58) return { lat: la, lon: lo };
      }
    }
    return { lat: lat, lon: lon };
  }

  /* ================= 지형 생성 ================= */
  SIM.ensureSurface = function (p) {
    if (p.surf) return p.surf;
    var t = DATA.TYPE_BY_ID[p.typeId] || DATA.PLANET_TYPES[0];
    var f = fieldOf(p);
    var h = new Float32Array(SW * SH), v = new Float32Array(SW * SH);
    var light = new Uint8Array(SW * SH);
    var min = 9, max = -9, i = 0, x, y;
    var ox = f.ox, oy = f.oy, oz = f.oz, cont = f.cont, ox2 = f.ox2, oz2 = f.oz2;
    for (y = 0; y < SH; y++) {
      var lat = (0.5 - (y + 0.5) / SH) * Math.PI;
      var cl = Math.cos(lat), sl = Math.sin(lat);
      for (x = 0; x < SW; x++) {
        var lon = ((x + 0.5) / SW) * U.TAU - Math.PI;
        if (p.earth) {
          h[i] = earthH(lat, lon); v[i] = earthV(lat, lon); i++;
          continue;
        }
        var sx = cl * Math.cos(lon), sy = sl, sz = cl * Math.sin(lon);
        var n = U.fbm3(sx * 2.1 * cont + ox, sy * 2.1 * cont + oy, sz * 2.1 * cont + oz, 4, 0.52);
        var rid = U.fbm3(sx * 4.4 + ox2, sy * 4.4 + oy, sz * 4.4 + oz2, 4, 0.5);
        var ridge = 1 - Math.abs(rid * 2 - 1);
        var val = n * 0.86 + Math.pow(ridge, 2.6) * 0.34;
        if (t.gas) val = 0.5 + Math.sin(sy * 9 + n * 5) * 0.18 + n * 0.16;
        h[i] = val;
        // 기후: 적도가 습하고 극이 건조 + 대륙성 습도 + 좌우 비대칭 편차
        var moist = U.fbm3(sx * 1.4 + 31.7, sy * 1.4 + 11.3, sz * 1.4 + 5.9, 3, 0.5);
        var dry = U.fbm3(sx * 3.1 + 5.1, sy * 3.1 + 21.9, sz * 3.1 + 13.3, 3, 0.55);
        v[i] = U.sat(moist * 0.72 + 0.34 * (1 - Math.abs(sy)) + n * 0.18 - dry * 0.22 + 0.12);
        if (val < min) min = val; if (val > max) max = val;
        i++;
      }
    }
    if (p.earth) { min = 0; max = 1; }
    var sc = 1 / Math.max(0.0001, (max - min));
    if (!p.earth) for (i = 0; i < h.length; i++) h[i] = U.sat((h[i] - min) * sc);

    var surf = { w: SW, h: SH, hgt: h, v: v, light: light, dirty: true, lv: 0, ev: 0, troops: null, mn: min, mx: max };
    p.surf = surf;
    // 저장된 지형 편집 다시 적용
    if (p.edits && p.edits.length) applyEdits(p);
    return surf;
  };

  function applyEdits(p) {
    for (var i = 0; i < p.edits.length; i++) {
      var e = p.edits[i];
      paintRaw(p.surf, e.power, e.lat, e.lon, e.r, true);
    }
  }

  /* ---- 브러시 ---- */
  function paintRaw(surf, power, lat, lon, r, silent) {
    var w = surf.w, hh = surf.h, H = surf.hgt, V = surf.v;
    var cl = Math.cos(lat), sl = Math.sin(lat);
    var tx = cl * Math.cos(lon), ty = sl, tz = cl * Math.sin(lon);
    var rr = Math.max(0.04, r);
    var cs = Math.cos(rr);
    var y0 = Math.max(0, Math.floor(((Math.PI / 2 - (lat + rr)) / Math.PI) * hh) - 1);
    var y1 = Math.min(hh - 1, Math.ceil(((Math.PI / 2 - (lat - rr)) / Math.PI) * hh) + 1);
    var amp = rr * 4;
    for (var y = y0; y <= y1; y++) {
      var la = (0.5 - (y + 0.5) / hh) * Math.PI;
      var cla = Math.cos(la), sla = Math.sin(la);
      var spanLon = rr / Math.max(0.08, cla);
      var cx = Math.floor(((lon + Math.PI) / U.TAU) * w);
      var stepN = Math.ceil(w / 4);
      for (var k = -stepN; k <= stepN; k++) {
        var x = ((cx + k) % w + w) % w;
        var lo = ((x + 0.5) / w) * U.TAU - Math.PI;
        // 경도 거리 검사 (빠른 컷)
        var dLon = Math.abs(((lo - lon + Math.PI * 3) % (U.TAU)) - Math.PI);
        if (dLon > spanLon) continue;
        var px = cla * Math.cos(lo), py = sla, pz = cla * Math.sin(lo);
        var dot = px * tx + py * ty + pz * tz;
        if (dot < cs) continue;
        var ang = Math.acos(U.clamp(dot, -1, 1));
        var f = 1 - ang / rr;
        f = f * f * (3 - 2 * f);
        var idx = y * w + x;
        switch (power) {
          case 'raise': H[idx] = U.sat(H[idx] + amp * f * 0.5); break;
          case 'lower': H[idx] = U.sat(H[idx] - amp * f * 0.5); break;
          case 'mountain': H[idx] = U.sat(H[idx] + amp * f * 1.9); break;
          case 'ocean': H[idx] = U.sat(H[idx] - amp * f * 1.4); break;
          case 'forest': V[idx] = U.sat(V[idx] + 0.55 * f); break;
          case 'crater': H[idx] = U.sat(H[idx] - 0.32 * f); V[idx] = U.sat(V[idx] - 0.5 * f); break;
          case 'volcano': H[idx] = U.sat(H[idx] + (f > 0.62 ? 0.55 : 0.18) * f * 1.4); V[idx] = 0; break;
          case 'blackhole': H[idx] = U.sat(H[idx] * (1 - 0.85 * f)); V[idx] = 0; break;
          case 'plague': V[idx] = U.sat(V[idx] - 0.2 * f); break;
        }
      }
    }
    surf.dirty = true;
  }

  SIM.paintRaw = paintRaw;

  /* ================= 이름 ================= */
  function civName(rng, sp, stage) {
    var base = U.pick(rng, sp.names);
    var gov = sp.gov[Math.min(sp.gov.length - 1, stage)] || sp.gov[0];
    return base + ' ' + gov;
  }

  function makeCiv(st, planet, spId, lat, lon, tech, pop) {
    var rng = U.mulberry32((planet.seed ^ (st.idc * 2654435761)) >>> 0);
    var sp = SPEC(spId);
    var stage = DATA.stageOf(tech);
    var civ = {
      id: st.idc++, name: civName(rng, sp, stage), species: spId,
      planetId: planet.id, pop: pop, tech: tech, stage: stage,
      born: st.time, alive: true, relation: {}, cities: [],
      color: sp.color, lastLaunch: st.time + U.rnd(rng, 0, 40), bless: 0,
      homeLat: lat, homeLon: lon, parent: 0, wars: 0, kills: 0
    };
    planet.civs.push(civ.id);
    st.civs.push(civ);
    if (st._c) st._c[civ.id] = civ;
    // 도시 1개
    addCity(st, civ, planet, lat, lon, 0.6);
    return civ;
  }
  SIM.makeCiv = makeCiv;

  function addCity(st, civ, planet, lat, lon, size) {
    if (civ.cities.length > 30) return;
    civ.cities.push({ lat: lat, lon: lon, size: size || 0.4, t: st.time });
    if (planet) planet.surfDirty = true;
    st.surfDirty = true;
  }
  SIM.addCity = addCity;

  /* 도시를 땅 위로 옮기기 */
  SIM.snapToLand = function (p, lat, lon) {
    var s = SIM.ensureSurface(p);
    for (var tryI = 0; tryI < 14; tryI++) {
      var la = U.clamp(lat + (Math.random() - 0.5) * 0.5 * tryI, -1.4, 1.4);
      var lo = lon + (Math.random() - 0.5) * 0.9 * tryI;
      var x = ((Math.floor(((lo + Math.PI) / U.TAU) * s.w) % s.w) + s.w) % s.w;
      var y = U.clamp(Math.floor(((Math.PI / 2 - la) / Math.PI) * s.h), 0, s.h - 1);
      if (s.hgt[y * s.w + x] > p.sea + 0.02) return { lat: la, lon: lo };
    }
    return { lat: lat, lon: lon };
  };

  function snapToLand(p, lat, lon) {
    var s = SIM.ensureSurface(p);
    var t = DATA.TYPE_BY_ID[p.typeId];
    for (var tryI = 0; tryI < 14; tryI++) {
      var la = U.clamp(lat + (Math.random() - 0.5) * 0.5 * tryI, -1.4, 1.4);
      var lo = lon + (Math.random() - 0.5) * 0.9 * tryI;
      var x = ((Math.floor(((lo + Math.PI) / U.TAU) * s.w) % s.w) + s.w) % s.w;
      var y = U.clamp(Math.floor(((Math.PI / 2 - la) / Math.PI) * s.h), 0, s.h - 1);
      if (s.hgt[y * s.w + x] > p.sea + 0.02) return { lat: la, lon: lo };
    }
    return { lat: lat, lon: lon };
  }

  /* ================= 세계 생성 ================= */
  SIM.createUniverse = function (seed) {
    var rng = U.mulberry32(seed);
    var st = {
      v: 3, seed: seed, godName: '', time: 0, speed: 2, power: 55, powerMax: 100,
      galaxies: [], civs: [], ships: [], effects: [], log: [], idc: 1,
      objectives: [], objDone: {}, visited: {}, kills: 0, wars: 0, colonies: 0,
      createdAt: Date.now(), surfDirty: true, paused: false, observedCiv: false,
      ach: {}, flags: {}
    };
    var typeOrder = ['spiral', 'grand', 'barred', 'elliptical', 'ring', 'irregular', 'nebula', 'quasar', 'dwarf'];
    var names = DATA.GALAXY_NAMES.slice().sort(function () { return rng() - 0.5; });
    var n = typeOrder.length;
    for (var gi = 0; gi < n; gi++) {
      var tdef = null;
      for (var k = 0; k < DATA.GALAXY_TYPES.length; k++) if (DATA.GALAXY_TYPES[k].id === typeOrder[gi]) tdef = DATA.GALAXY_TYPES[k];
      if (!tdef) tdef = DATA.GALAXY_TYPES[0];
      // 구면 위에 고르게 배치
      var phi = Math.acos(1 - 2 * (gi + 0.5) / n);
      var theta = Math.PI * (1 + Math.sqrt(5)) * gi;
      var rad = 9.6 + U.rnd(rng, -1.6, 1.6);
      var gx = Math.sin(phi) * Math.cos(theta) * rad, gy = Math.cos(phi) * rad * 0.75, gz = Math.sin(phi) * Math.sin(theta) * rad;
      var gal = {
        id: st.idc++, name: gi === 0 ? '은하수' : names[gi], type: tdef.id, typeName: tdef.name,
        desc: tdef.desc, hue: tdef.hue, core: tdef.core, x: gx, y: gy, z: gz,
        radius: gi === 0 ? 3.3 : U.rnd(rng, 2.3, 3.0), spin: U.rnd(rng, 0.05, 0.16),
        tilt: U.rnd(rng, -0.6, 0.6), rot: rng() * U.TAU, seed: (rng() * 1e9) | 0,
        systems: [], explored: false, civCount: 0
      };
      if (gi === 0) gal.typeName = '나선은하';
      var nSys = U.rint(rng, 7, 11);
      if (gi === 0) nSys = 9;
      var layout = DATA.systemLayout(gal.type, nSys, rng);
      for (var si = 0; si < nSys; si++) {
        if (gal.name === '은하수' && si === 0) {
          gal.systems.push(makeSolarSystem(st, rng, gal));
          continue;
        }
        var star = U.pick(rng, DATA.STAR_COLORS);
        var lp = layout[si];
        var sys = {
          id: st.idc++, name: U.pick(rng, DATA.STAR_NAMES) + ' ' + (si + 1) + '계',
          x: lp.x * gal.radius, y: lp.y * gal.radius, z: lp.z * gal.radius,
          starColor: star.c, starName: star.name, starTemp: star.temp, seed: (rng() * 1e9) | 0,
          planets: [], galaxyId: gal.id
        };
        var nPl = U.rint(rng, 2, 4);
        for (var pi = 0; pi < nPl; pi++) {
          sys.planets.push(makePlanet(st, rng, gal, sys, pi, nPl));
        }
        gal.systems.push(sys);
      }
      st.galaxies.push(gal);
    }
    // 지구 지정
    var home = st.galaxies[0], sun = home.systems[0];
    var earth = null;
    for (var ei = 0; ei < sun.planets.length; ei++) if (sun.planets[ei].earth) earth = sun.planets[ei];
    st.earthId = earth.id;

    buildIndex(st);
    seedLife(st, rng);
    SIM.resetObjectives(st);
    var nCiv = 0, nSpace = 0;
    st.civs.forEach(function (c) { if (c.alive) { nCiv++; if (c.stage >= 5) nSpace++; } });
    st.nCiv0 = nCiv;
    SIM.log(st, '신이 눈을 떴다. 은하 ' + st.galaxies.length + '개, 항성계 ' + countSystems(st) + '곳.\n이미 ' + nCiv + '개의 문명이 도시를 세우고 별을 오가고 있다.', 'myth');
    return st;
  };

  function countSystems(st) { var c = 0; st.galaxies.forEach(function (g) { c += g.systems.length; }); return c; }
  SIM.countSystems = countSystems;

  /* ================= 우리 태양계 ================= */
  function makeSolarSystem(st, rng, gal) {
    var sun = DATA.SOLAR_SUN;
    var sys = {
      id: st.idc++, name: '태양계',
      x: Math.cos(0.9) * 0.40 * gal.radius, y: 0, z: Math.sin(0.9) * 0.40 * gal.radius,
      starColor: sun.color, starName: '황색 항성', starTemp: 1.0, seed: (rng() * 1e9) | 0,
      planets: [], galaxyId: gal.id, sol: 1, orbitK: 0.085
    };
    for (var i = 0; i < DATA.SOLAR_PLANETS.length; i++) {
      var d = DATA.SOLAR_PLANETS[i];
      var t = DATA.TYPE_BY_ID[d.typeId] || DATA.PLANET_TYPES[0];
      var p = {
        id: st.idc++, name: d.name, typeId: d.typeId, icon: d.earth ? '🌍' : t.icon,
        hab: d.hab, sea: d.earth ? 0.42 : t.sea, radius: d.radius,
        orbitR: d.orbitR, orbitA: d.orbitA, orbitSpeed: d.orbitSpeed, incl: d.incl || 0.04,
        seed: (rng() * 1e9) | 0, galaxyId: gal.id, sysId: sys.id,
        civs: [], surf: null, edits: [], gas: d.gas ? 1 : 0, ring: !!d.ring,
        ringInner: d.ringInner || 1.4, ringOuter: d.ringOuter || 2.1, ringTilt: d.ringTilt || 0.35, ringFaint: d.ringFaint || 0,
        moons: (d.moons || []).map(function (m) { return { dist: m.dist, r: m.r, speed: m.speed, phase: m.phase, color: m.color }; }),
        temp: d.temp, surfDirty: true, explored: false, sol: 1,
        earth: d.earth ? 1 : 0, spot: d.spot || 0
      };
      sys.planets.push(p);
    }
    return sys;
  }

  function makePlanet(st, rng, gal, sys, idx, total) {
    var types = DATA.PLANET_TYPES;
    var tw = [];
    for (var i = 0; i < types.length; i++) tw.push(types[i].weight);
    var pick = weighted(rng, tw);
    var t = types[pick];
    var nameBase = U.pick(rng, DATA.PLANET_NAMES);
    var orbitR = 0.55 + idx * 0.42 + U.rnd(rng, -0.08, 0.08);
    var isGas = t.gas || rng() < 0.08;
    if (isGas) t = DATA.TYPE_BY_ID.gas;
    var p = {
      id: st.idc++, name: nameBase + ' ' + roman(idx + 1), typeId: t.id, icon: t.icon,
      hab: U.rnd(rng, 0.25, 0.95) * (t.hab || 0.5) + (t.id === 'earth' ? 0.35 : 0),
      sea: t.sea, radius: isGas ? U.rnd(rng, 1.3, 1.9) : U.rnd(rng, 0.55, 1.05),
      orbitR: orbitR, orbitA: rng() * U.TAU, orbitSpeed: 0.32 / Math.pow(orbitR, 1.5),
      incl: U.rnd(rng, -0.16, 0.16), seed: (rng() * 1e9) | 0, galaxyId: gal.id, sysId: sys.id,
      civs: [], surf: null, edits: [], gas: isGas ? 1 : 0, ring: rng() < (t.id === 'gas' ? 0.55 : 0.12),
      moons: [], temp: t.id === 'ice' ? '극한' : (t.id === 'lava' ? '작열' : (t.id === 'desert' ? '건조' : '온화')),
      surfDirty: true, explored: false
    };
    p.hab = U.clamp(p.hab, 0.05, 1);
    var mn = rng() < 0.35 ? U.rint(rng, 1, 2) : 0;
    for (var m = 0; m < mn; m++) p.moons.push({ dist: 2 + m * 0.7, r: U.rnd(rng, 0.1, 0.22), speed: U.rnd(rng, 0.4, 1.2), phase: rng() * U.TAU, color: '#cfd6e0' });
    return p;
  }

  function weighted(rng, w) {
    var s = 0, i; for (i = 0; i < w.length; i++) s += w[i];
    var r = rng() * s;
    for (i = 0; i < w.length; i++) { r -= w[i]; if (r <= 0) return i; }
    return w.length - 1;
  }

  var ROMAN = ['I', 'II', 'III', 'IV', 'V', 'VI'];
  function roman(n) { return ROMAN[n] || String(n + 1); }

  function buildIndex(st) {
    st._p = {}; st._s = {}; st._g = {};
    st.civs.forEach(function (c) { st._p[c.planetId] = st._p[c.planetId] || null; });
    st.galaxies.forEach(function (gal) {
      st._g[gal.id] = gal;
      gal.civCount = 0;
      gal.systems.forEach(function (sys) {
        sys.galaxyId = gal.id;
        st._s[sys.id] = { sys: sys, gal: gal };
        sys.planets.forEach(function (p) {
          p.galaxyId = gal.id; p.sysId = sys.id;
          st._p[p.id] = { p: p, sys: sys, gal: gal };
        });
      });
    });
  }
  SIM.buildIndex = buildIndex;

  SIM.planetRef = function (st, id) { return st._p[id]; };
  SIM.planet = function (st, id) { var r = st._p[id]; return r ? r.p : null; };
  SIM.galaxy = function (st, id) { return st._g[id]; };
  SIM.systemRef = function (st, id) { return st._s[id]; };

  /* ---- 이미 존재하는 문명들 ----
     게임을 켜자마자 은하 전역에 고대·중세·산업·현대·우주 시대의 문명들이 도시를 세우고
     우주선을 띄운 상태로 시작한다. (지구만 비워 두고 플레이어가 창조·관찰·간섭) */
  var STAGE_PLAN = [0, 1, 1, 2, 2, 2, 3, 3, 3, 4, 4, 5, 5]; // 한 은하에 돌려 끼우는 시대 배분
  function techForStage(stage, rng) {
    var a = DATA.STAGES[stage].at;
    var b = stage < DATA.STAGES.length - 1 ? DATA.STAGES[stage + 1].at : 1.30;
    return U.clamp(U.rnd(rng, a + (b - a) * 0.14, b - (b - a) * 0.08), 0.02, 1.32);
  }
  function popForStage(stage, rng, hab) {
    var base = [9e4, 8e5, 6e6, 6e7, 2.4e8, 7e8][stage] || 1e6;
    return base * U.rnd(rng, 0.55, 1.7) * (0.35 + U.clamp(hab, 0.1, 1) * 0.9);
  }

  function developCiv(st, p, spId, tech, pop, rng, tag) {
    var pos = SIM.pickLand(st, p, rng);
    var civ = makeCiv(st, p, spId, pos.lat, pos.lon, tech, pop);
    civ.ancient = tech > 0.55 ? 1 : 0;
    if (tag) civ.tag = tag;
    if (st._used) st._used[p.id] = 1;
    // 발달한 문명일수록 도시가 많다
    var extra = Math.min(26, Math.round(tech * 14 + Math.log10(Math.max(1, pop)) * 1.2 - 8));
    for (var k = 0; k < extra; k++) {
      var q = SIM.pickLand(st, p, rng, k % 3 === 0 ? { lat: civ.homeLat, lon: civ.homeLon } : null);
      addCity(st, civ, p, q.lat, q.lon, 0.35 + tech * 0.75 * U.rnd(rng, 0.8, 1.15));
    }
    for (var ci = 0; ci < civ.cities.length; ci++) {
      civ.cities[ci].size = U.clamp(civ.cities[ci].size, 0.3, 1.25);
    }
    return civ;
  }

  function seedLife(st, rng) {
    var cands = [];
    st.galaxies.forEach(function (gal) {
      gal.systems.forEach(function (sys) {
        sys.planets.forEach(function (p) {
          if (p.sol) return;                 // 태양계 행성들은 실제 모습대로 — 외계 문명은 지구 국가들만
          if (p.gas) return;
          if (p.hab > 0.26) cands.push(p);
        });
      });
    });
    st._used = {};
    var pool = cands.slice();

    st.galaxies.forEach(function (gal, gi) {
      var local = [];
      for (var k = pool.length - 1; k >= 0; k--) {
        if (pool[k].galaxyId === gal.id) { local.push(pool[k]); pool.splice(k, 1); }
      }
      var want = Math.min(local.length, U.rint(rng, 9, 14));
      for (var i = 0; i < want; i++) {
        var p = local[i];
        var stage = STAGE_PLAN[(i + gi * 3) % STAGE_PLAN.length];
        var tech = techForStage(stage, rng);
        var sp = U.pick(rng, DATA.SPECIES);
        developCiv(st, p, sp.id, tech, popForStage(stage, rng, p.hab), rng);
      }
      for (var j = want; j < local.length; j++) pool.push(local[j]);
    });

    /* 지구 주변: 이웃 항성계에도 이미 발달한 문명 */
    var homeGal = st.galaxies[0];
    for (var s2 = 1; s2 < Math.min(4, homeGal.systems.length); s2++) {
      var sy = homeGal.systems[s2];
      var cand2 = sy.planets.filter(function (p) { return p.id !== st.earthId && !p.gas && !st._used[p.id]; });
      if (!cand2.length) continue;
      var p2 = cand2[0];
      var stage3 = s2 === 1 ? 5 : 4;
      var c2 = developCiv(st, p2, U.pick(rng, DATA.SPECIES).id, techForStage(stage3, rng), popForStage(stage3, rng, p2.hab), rng, 'near');
      c2.tag = '이웃 항성계';
    }

    /* 두 종족이 한 행성에 함께 사는 곳 */
    var multi = pool.filter(function (p) { return p.hab > 0.45; }).slice(0, 10);
    for (var m = 0; m < multi.length; m += 2) {
      var pm = multi[m];
      var stg = U.rint(rng, 1, 4);
      var cm = developCiv(st, pm, U.pick(rng, DATA.SPECIES).id, techForStage(stg, rng), popForStage(stg, rng, pm.hab) * 0.5, rng);
      var other = SIM.civ(st, pm.civs[0]);
      if (other) setRel(cm, other, U.rnd(rng, -55, 20));
    }

    /* 관계: 이웃한 문명끼리 미리 긴장·우호를 만들어 둔다 */
    st.civs.forEach(function (a) {
      st.civs.forEach(function (b) {
        if (a.id >= b.id) return;
        if (a.planetId !== b.planetId) return;
        setRel(a, b, U.rnd(rng, -60, 30));
      });
    });

    /* 이미 날아다니는 함대·탐사선·교역선 */
    st.civs.forEach(function (c) {
      if (!c.alive || c.tech < 0.60) return;
      var p = SIM.planet(st, c.planetId);
      if (!p) return;
      var nShips = c.tech > 0.85 ? U.rint(rng, 1, 3) : (rng() < 0.6 ? 1 : 0);
      for (var k = 0; k < nShips; k++) {
        var before = st.ships.length;
        launchShip(st, c, p, true);
        if (st.ships.length > before) {
          var sh = st.ships[st.ships.length - 1];
          sh.t = U.rnd(rng, 0.15, 0.85) * sh.dur;      // 도중부터
        }
      }
    });
    /* 지구: 실제 나라들 (기본 국가) */
    seedEarthNations(st);

    st.shipDirty = true;
    st.stageDirty = true;
    st.surfDirty = true;
  }

  /* ================= 지구의 기본 국가들 ================= */
  function seedEarthNations(st) {
    var earth = null;
    st.galaxies[0].systems.forEach(function (sy) { sy.planets.forEach(function (p) { if (p.earth) earth = p; }); });
    if (!earth) return null;
    var byName = {};
    DATA.EARTH_NATIONS.forEach(function (n) {
      var tech = n.tech, stage = DATA.stageOf(tech);
      var pos = earthSnap(n.lat * U.DEG, n.lon * U.DEG);
      var civ = {
        id: st.idc++, name: n.name, species: 'human', planetId: earth.id, pop: n.pop, tech: tech, stage: stage,
        born: st.time, alive: true, relation: {}, cities: [],
        color: n.color, lastLaunch: st.time + 9999, bless: 0,
        homeLat: pos.lat, homeLon: pos.lon, parent: 0, wars: 0, kills: 0, mine: 0, earthNation: 1,
        cores: n.cores ? n.cores.map(function (c) { return { lat: c[0] * U.DEG, lon: c[1] * U.DEG }; }) : null
      };
      earth.civs.push(civ.id);
      st.civs.push(civ);
      if (st._c) st._c[civ.id] = civ;
      addCity(st, civ, earth, pos.lat, pos.lon, 0.85 + tech * 0.35);
      byName[n.name] = civ;
    });
    DATA.EARTH_NATIONS.forEach(function (n) {
      var a = byName[n.name];
      if (!a || !n.rel) return;
      for (var k in n.rel) {
        var b = byName[k]; if (!b) continue;
        a.relation[b.id] = n.rel[k];
      }
    });
    // 반대 방향 관계도 채운다
    DATA.EARTH_NATIONS.forEach(function (n) {
      var a = byName[n.name]; if (!a) return;
      DATA.EARTH_NATIONS.forEach(function (m) {
        var b = byName[m.name]; if (!b || b === a) return;
        if (a.relation[b.id] === undefined && b.relation[a.id] !== undefined) a.relation[b.id] = b.relation[a.id];
        if (a.relation[b.id] === undefined) a.relation[b.id] = 0;
      });
    });
    st._used = st._used || {}; st._used[earth.id] = 1;
    return earth;
  }

  SIM.pickLand = function (st, p, rng, near) {
    rng = rng || Math.random;
    var s = p.surf;
    for (var i = 0; i < 44; i++) {
      var lat, lon;
      if (near && i < 28) {
        lat = U.clamp(near.lat + (rng() - 0.5) * 1.1, -1.35, 1.35);
        lon = near.lon + (rng() - 0.5) * 1.4;
      } else {
        lat = Math.asin(rng() * 2 - 1);
        lon = rng() * U.TAU - Math.PI;
      }
      if (s) {
        var x = ((Math.floor(((lon + Math.PI) / U.TAU) * s.w) % s.w) + s.w) % s.w;
        var y = U.clamp(Math.floor(((Math.PI / 2 - lat) / Math.PI) * s.h), 0, s.h - 1);
        if (s.hgt[y * s.w + x] > p.sea + 0.015) return { lat: lat, lon: lon };
      } else if (SIM.landAt(p, lat, lon)) {
        return { lat: lat, lon: lon };
      }
    }
    return { lat: 0.2, lon: 0 };
  };

  /* 표면 샘플 */
  SIM.sample = function (s, lat, lon) {
    var x = ((Math.floor(((lon + Math.PI) / U.TAU) * s.w) % s.w) + s.w) % s.w;
    var y = U.clamp(Math.floor(((Math.PI / 2 - lat) / Math.PI) * s.h), 0, s.h - 1);
    var i = y * s.w + x;
    return { h: s.hgt[i], v: s.v[i], i: i };
  };

  /* ================= 도시 불빛 텍스처용 ================= */
  SIM.rebuildLights = function (st, p) {
    var s = SIM.ensureSurface(p);
    var L = s.light;
    for (var i = 0; i < L.length; i++) L[i] = 0;
    for (var ci = 0; ci < p.civs.length; ci++) {
      var civ = SIM.civ(st, p.civs[ci]);
      if (!civ || !civ.alive) continue;
      for (var k = 0; k < civ.cities.length; k++) {
        var c = civ.cities[k];
        var rad = Math.min(0.075, 0.022 + c.size * 0.038);
        var amp = Math.min(255, 90 + c.size * 130);
        if (p.earth) { rad *= 0.55; amp = 60 + c.size * 55; }
        splatLight(s, c.lat, c.lon, rad, amp);
      }
    }
    s.dirty = true;
    s.lv = (s.lv || 0) + 1;
  };
  var stRef = null;

  function splatLight(s, lat, lon, r, amp) {
    var w = s.w, h = s.h;
    var cx = ((Math.floor(((lon + Math.PI) / U.TAU) * w) % w) + w) % w;
    var cy = U.clamp(Math.floor(((Math.PI / 2 - lat) / Math.PI) * h), 0, h - 1);
    var rx = Math.max(1, Math.round(r * w)), ry = Math.max(1, Math.round(r * h * 0.6));
    for (var y = -ry; y <= ry; y++) {
      var yy = cy + y; if (yy < 0 || yy >= h) continue;
      for (var x = -rx; x <= rx; x++) {
        var xx = ((cx + x) % w + w) % w;
        var d = Math.sqrt((x / rx) * (x / rx) + (y / ry) * (y / ry));
        if (d > 1) continue;
        var a = Math.round(amp * (1 - d) * (1 - d));
        var idx = yy * w + xx;
        if (s.light[idx] + a > 255) s.light[idx] = 255; else s.light[idx] += a;
      }
    }
  }

  /* ================= 스텝 ================= */
  SIM.log = function (st, text, kind) {
    st.log.push({ t: st.time, text: text, kind: kind || '' });
    if (st.log.length > 160) st.log.shift();
    st.logDirty = true;
  };
  SIM.civ = function (st, id) {
    if (!st._c) { st._c = {}; st.civs.forEach(function (c) { st._c[c.id] = c; }); }
    return st._c[id];
  };
  SIM.reindexCivs = function (st) { st._c = {}; st.civs.forEach(function (c) { st._c[c.id] = c; }); };

  SIM.rel = function (a, b) {
    var v = a.relation[b.id];
    if (v === undefined) {
      var ra = SPEC(a.species).aggression, rb = SPEC(b.species).aggression;
      v = Math.round(18 - (ra + rb) * 34 + (a.id % 7) * 3 - 9);
      a.relation[b.id] = v;
    }
    return v;
  };
  function setRel(a, b, d) {
    var v = U.clamp(SIM.rel(a, b) + d, -100, 100);
    a.relation[b.id] = v; b.relation[a.id] = v;
    return v;
  }
  SIM.setRel = setRel;

  SIM.step = function (st, dtReal) {
    if (st.paused) return;
    var dt = Math.min(0.25, dtReal) * st.speed;
    if (dt <= 0) return;
    st.time += dt;
    st.power = Math.min(st.powerMax, st.power + dt * 1.9);
    stRef = st;

    var i, civ;
    for (i = 0; i < st.civs.length; i++) {
      civ = st.civs[i];
      if (!civ.alive) continue;
      var pr = st._p[civ.planetId];
      if (!pr) continue;
      var p = pr.p;
      var sp = SPEC(civ.species);
      var cap = 8e8 * Math.max(0.15, p.hab) * (0.7 + sp.growth);
      var f = U.clamp(civ.pop / cap, 0, 1);
      civ.pop *= (1 + dt * 0.028 * sp.growth * (1 - Math.pow(f, 0.8)) * (civ.bless > 0 ? 2.2 : 1));
      if (civ.bless > 0) civ.bless -= dt;
      var techRate = 0.0030 * sp.tech * (0.55 + 0.9 * U.clamp(civ.pop / 4e7, 0, 1)) * (civ.bless > 0 ? 2.0 : 1);
      civ.tech = Math.min(1.35, civ.tech + dt * techRate * 0.28);
      var newStage = DATA.stageOf(civ.tech);
      if (newStage !== civ.stage) {
        civ.stage = newStage;
        var sn = DATA.STAGES[newStage];
        SIM.log(st, '「' + civ.name + '」이(가) ' + sn.name + ' 시대로 들어섰다.', 'stage');
        if (newStage >= 5) {
          SIM.log(st, '🚀 ' + civ.name + '이(가) 우주 시대에 도달했다. 별을 향해 배를 띄울 것이다.', 'space');
          SIM.addEffect(st, { type: 'ring', planetId: p.id, lat: civ.homeLat, lon: civ.homeLon, color: '#7fe6ff', dur: 3.2 });
        }
        st.stageDirty = true;
      }
      // 도시 성장
      var want = Math.min(30, 1 + Math.floor(civ.pop / 4e6));
      if (civ.cities.length < want && civ.pop > 1.2e6) {
        if (st.time - (civ._lastCity || 0) > 3.5) {
          civ._lastCity = st.time;
          var q = SIM.pickLand(st, p, Math.random, civ.cities.length ? civ.cities[civ.cities.length - 1] : { lat: civ.homeLat, lon: civ.homeLon });
          addCity(st, civ, p, q.lat, q.lon, 0.3 + Math.min(0.9, civ.tech));
        }
      }
      for (var c = 0; c < civ.cities.length; c++) {
        civ.cities[c].size = Math.min(1.25, civ.cities[c].size + dt * 0.006);
      }
      // 우주선 발사
      if (civ.tech >= 0.88 && st.time - civ.lastLaunch > U.clamp(70 - civ.tech * 28, 26, 70)) {
        civ.lastLaunch = st.time;
        launchShip(st, civ, p);
      }
      // 지상 전쟁
      if (p.civs.length > 1 && civ.alive) {
        civ._warT = (civ._warT || 0) + dt;
        if (civ._warT > 14) {
          civ._warT = 0;
          for (var j = 0; j < p.civs.length; j++) {
            var other = SIM.civ(st, p.civs[j]);
            if (!other || other.id === civ.id || !other.alive) continue;
            if (SIM.rel(civ, other) < -38 && Math.random() < 0.5) {
              var dmg = 0.05 + Math.random() * 0.06;
              civ.pop *= (1 - dmg); other.pop *= (1 - dmg * 0.8);
              civ.wars++; other.wars++; st.wars++;
              var lp = civ.cities[0] || { lat: civ.homeLat, lon: civ.homeLon };
              SIM.addEffect(st, { type: 'battle', planetId: p.id, lat: lp.lat, lon: lp.lon, dur: 2.4, color: '#ff8a5a', small: 1 });
              SIM.log(st, '⚔ ' + civ.name + '과(와) ' + other.name + '이(가) ' + p.name + '에서 충돌했다.', 'war');
              SIM.sfxWar = true;
              break;
            }
          }
        }
      }
      if (civ.pop < 300) {
        civ.alive = false;
        SIM.log(st, '☠ ' + civ.name + '이(가) 역사에서 사라졌다.', 'death');
        var rr = st._p[civ.planetId];
        if (rr) rr.p.surfDirty = true;
        st.stageDirty = true;
      }
    }

    // 우주선
    for (i = st.ships.length - 1; i >= 0; i--) {
      var sh = st.ships[i];
      sh.t += dt;
      if (sh.t >= sh.dur) { arriveShip(st, sh); st.ships.splice(i, 1); }
    }

    // 이펙트
    for (i = st.effects.length - 1; i >= 0; i--) {
      var ef = st.effects[i];
      ef.age = (ef.age || 0) + dt;
      if (ef.age >= ef.dur) st.effects.splice(i, 1);
    }

    // 괴수
    for (i = 0; i < st.civs.length; i++) {
      civ = st.civs[i];
      if (!civ.kaiju) continue;
      civ.kaiju.t -= dt;
      civ.pop *= (1 - dt * 0.02);
      if (civ.kaiju.t <= 0) civ.kaiju = null;
    }

    SIM.checkObjectives(st);
    terrStep(st);
    if (Math.floor(st.time) % 25 === 0) st.surfDirty = true;
  };

  function launchShip(st, civ, p, quiet) {
    if (st.ships.length > 80) return;
    var rng = Math.random;
    var galaxyTargetSame = rng() < 0.72;
    var dest = null, tries = 0;
    while (tries++ < 40) {
      var gal = st.galaxies[Math.floor(rng() * st.galaxies.length)];
      if (galaxyTargetSame && gal.id !== p.galaxyId) continue;
      if (!galaxyTargetSame && gal.id === p.galaxyId) continue;
      var sys = gal.systems[Math.floor(rng() * gal.systems.length)];
      var cand = sys.planets[Math.floor(rng() * sys.planets.length)];
      if (cand.id === p.id) continue;
      // 지구는 플레이어의 몫 — 플레이어가 문명을 만들기 전에는 아무도 내려앉지 않는다
      if (cand.id === st.earthId) {
        var ec = (cand.civs || []).some(function (cid) { var cc = SIM.civ(st, cid); return cc && cc.alive; });
        if (!ec) continue;
      }
      dest = cand; break;
    }
    if (!dest) return;
    var mode = 'explore';
    var occupied = dest.civs.filter(function (id) { var c = SIM.civ(st, id); return c && c.alive; });
    if (occupied.length) {
      var a = SIM.civ(st, occupied[0]);
      mode = SIM.rel(civ, a) < -25 || (SPEC(civ.species).aggression > 0.62 && Math.random() < 0.5) ? 'war' : (Math.random() < 0.45 ? 'trade' : 'explore');
    } else if (dest.hab > 0.32 && !dest.gas) mode = 'colonize';
    var dist = shipDist(st, p, dest);
    st.ships.push({
      id: st.idc++, civId: civ.id, from: p.id, to: dest.id, t: 0,
      dur: 14 + dist * 0.55, mode: mode, color: civ.color, species: civ.species
    });
    if (mode === 'war') { if (!quiet) SIM.log(st, '⚔ ' + civ.name + '의 함대가 ' + dest.name + '을(를) 향해 출항했다.', 'war'); }
    else if (mode === 'colonize') { if (!quiet) SIM.log(st, '🚀 ' + civ.name + '의 식민선이 ' + dest.name + '으로 향한다.', 'ship'); }
    else { if (!quiet) SIM.log(st, '🛰 ' + civ.name + '의 탐사선이 ' + dest.name + '으로 출발했다.', 'ship'); }
    st.shipDirty = true;
  }
  SIM.launchShip = launchShip;

  function shipDist(st, a, b) {
    var ga = st._g[a.galaxyId], gb = st._g[b.galaxyId];
    if (!ga || !gb) return 6;
    if (ga.id === gb.id) {
      var sa = st._s[a.sysId], sb = st._s[b.sysId];
      var dx = sa.sys.x - sb.sys.x, dy = sa.sys.y - sb.sys.y, dz = sa.sys.z - sb.sys.z;
      return Math.sqrt(dx * dx + dy * dy + dz * dz) * 2.2 + 1.5;
    }
    var gx = ga.x - gb.x, gy = ga.y - gb.y, gz = ga.z - gb.z;
    return Math.sqrt(gx * gx + gy * gy + gz * gz) * 0.9 + 4;
  }
  SIM.shipDist = shipDist;

  function arriveShip(st, sh) {
    var civ = SIM.civ(st, sh.civId);
    var dest = SIM.planet(st, sh.to);
    if (!civ || !dest || !civ.alive) return;
    var alive = dest.civs.map(function (id) { return SIM.civ(st, id); }).filter(function (c) { return c && c.alive; });
    if (sh.mode === 'war' && alive.length) {
      var foe = alive[0];
      setRel(civ, foe, -30);
      foe.pop *= 0.86; civ.pop *= 0.96;
      civ.wars++; foe.wars++; st.wars++;
      SIM.addEffect(st, { type: 'battle', planetId: dest.id, lat: foe.homeLat, lon: foe.homeLon, dur: 3.2, color: '#ff7a4a', space: true });
      SIM.log(st, '💥 ' + civ.name + ' 함대와 ' + foe.name + ' 방어대가 ' + dest.name + ' 궤도에서 교전했다.', 'war');
      SIM.sfxWar = true;
    } else if (alive.length) {
      var fr = alive[0];
      setRel(civ, fr, sh.mode === 'trade' ? 16 : 7);
      civ.tech = Math.min(1.35, civ.tech + 0.02); fr.tech = Math.min(1.35, fr.tech + 0.01);
      SIM.addEffect(st, { type: 'trade', planetId: dest.id, lat: fr.homeLat, lon: fr.homeLon, dur: 2.6, color: '#8ef2c8', space: true });
      SIM.log(st, '🤝 ' + civ.name + '이(가) ' + fr.name + '과(와) ' + dest.name + '에서 교류했다.', 'diplo');
    } else if (sh.mode === 'colonize') {
      var pos = SIM.pickLand(st, dest, Math.random);
      var nc = makeCiv(st, dest, civ.species, pos.lat, pos.lon, 0.8, Math.max(2e5, civ.pop * 0.02));
      nc.name = civ.name.replace(/ .*/, '') + ' 식민지';
      nc.parent = civ.id;
      nc.color = civ.color;
      st.colonies++;
      dest.explored = true;
      SIM.addEffect(st, { type: 'ring', planetId: dest.id, lat: pos.lat, lon: pos.lon, dur: 3.4, color: civ.color });
      SIM.log(st, '🏙 ' + civ.name + '이(가) ' + dest.name + '에 식민지를 세웠다.', 'colony');
    } else {
      dest.explored = true;
      civ.tech = Math.min(1.35, civ.tech + 0.012);
      SIM.log(st, '🛰 ' + civ.name + '의 탐사선이 ' + dest.name + '을(를) 조사했다.', 'ship');
    }
    st.stageDirty = true;
  }

  /* ================= 이펙트 ================= */
  SIM.addEffect = function (st, ef) {
    ef.id = st.idc++;
    ef.age = 0;
    if (ef.dur === undefined) ef.dur = 2;
    st.effects.push(ef);
    if (st.effects.length > 60) st.effects.shift();
    return ef;
  };

  SIM.effectsOn = function (st, planetId) {
    var out = [];
    for (var i = 0; i < st.effects.length; i++) if (st.effects[i].planetId === planetId) out.push(st.effects[i]);
    return out;
  };

  /* ================= 권능 ================= */
  SIM.spend = function (st, cost) {
    if (st.power < cost) return false;
    st.power -= cost;
    return true;
  };

  SIM.nearestCiv = function (st, p, lat, lon) {
    var best = null, bd = 9;
    for (var i = 0; i < p.civs.length; i++) {
      var c = SIM.civ(st, p.civs[i]);
      if (!c || !c.alive) continue;
      for (var k = 0; k < c.cities.length; k++) {
        var ci = c.cities[k];
        var d = Math.acos(U.clamp(Math.sin(lat) * Math.sin(ci.lat) + Math.cos(lat) * Math.cos(ci.lat) * Math.cos(ci.lon - lon), -1, 1));
        if (d < bd) { bd = d; best = c; }
      }
      var dh = Math.acos(U.clamp(Math.sin(lat) * Math.sin(c.homeLat) + Math.cos(lat) * Math.cos(c.homeLat) * Math.cos(c.homeLon - lon), -1, 1));
      if (dh < bd) { bd = dh; best = c; }
    }
    return best;
  };

  SIM.applyPower = function (st, id, p, lat, lon, speciesId) {
    var def = DATA.POWER_BY_ID[id];
    if (!def) return { ok: false, msg: '알 수 없는 권능' };
    if (def.cost > 0 && st.power < def.cost) return { ok: false, msg: '신성력이 부족합니다 (' + def.cost + ' 필요)' };
    var s = SIM.ensureSurface(p);
    switch (id) {
      case 'civ': {
        var sample = SIM.sample(s, lat, lon);
        if (sample.h <= p.sea + 0.005) {
          var found2 = null;
          for (var stp = 0.07; stp <= 0.42 && !found2; stp += 0.07) {
            for (var kk = 0; kk < 12; kk++) {
              var aa = kk * Math.PI / 6 + stp * 5.3;
              var la2 = U.clamp(lat + Math.cos(aa) * stp, -1.42, 1.42);
              var lo2 = lon + Math.sin(aa) * stp / Math.max(0.25, Math.cos(lat));
              if (SIM.sample(s, la2, lo2).h > p.sea + 0.02) { found2 = { lat: la2, lon: lo2 }; break; }
            }
          }
          if (!found2) return { ok: false, msg: '가까운 곳에 대륙이 없습니다. 다른 곳을 눌러보세요.' };
          lat = found2.lat; lon = found2.lon;
        }
        var aliveN = p.civs.filter(function (cid) { var c = SIM.civ(st, cid); return c && c.alive; }).length;
        if (aliveN >= (p.earth ? 16 : 6)) return { ok: false, msg: '이 행성은 이미 문명이 가득합니다.' };
        st.power -= def.cost;
        var sp = speciesId || DATA.SPECIES[Math.floor(Math.random() * DATA.SPECIES.length)].id;
        var c2 = makeCiv(st, p, sp, lat, lon, 0.02, 800);
        c2.mine = 1;
        c2.name = civName(Math.random, SPEC(sp), 0);
        p.civs.forEach(function (cid) {
          var o = SIM.civ(st, cid);
          if (o && o.id !== c2.id && o.alive) { setRel(c2, o, -8); }
        });
        SIM.ensureTerritory(st, p);
        claimAround(st, p, c2, lat, lon, 34);
        SIM.addEffect(st, { type: 'birth', planetId: p.id, lat: lat, lon: lon, dur: 3.0, color: SPEC(sp).color });
        SIM.log(st, '✨ ' + SPEC(sp).name + ' 「' + c2.name + '」이(가) ' + p.name + '에 창조되었다.', 'create');
        p.surfDirty = true; st.stageDirty = true;
        return { ok: true, msg: SPEC(sp).name + ' 문명이 탄생했습니다', civ: c2 };
      }
      case 'bless': {
        var c3 = SIM.nearestCiv(st, p, lat, lon);
        if (!c3) return { ok: false, msg: '축복할 문명이 근처에 없습니다.' };
        st.power -= def.cost;
        c3.pop *= 1.8; c3.tech = Math.min(1.35, c3.tech + 0.05); c3.bless = 26;
        if (p.terr && p.terr._land) {
          var Lb = p.terr.lists[c3.id] || [];
          for (var gb = 0; gb < 8; gb++) if (claimFrontier(p.terr, c3.id, Lb) < 0) break;
          updateCentroids(p); markTerr(p);
        }
        SIM.addEffect(st, { type: 'bless', planetId: p.id, lat: lat, lon: lon, dur: 3.2, color: '#ffe08a' });
        SIM.log(st, '🌟 ' + c3.name + '에 축복이 내렸다.', 'bless');
        return { ok: true, msg: c3.name + ' 축복', civ: c3 };
      }
      case 'meteor': {
        st.power -= def.cost;
        paintRaw(s, 'crater', lat, lon, 0.13);
        SIM.addEffect(st, { type: 'meteor', planetId: p.id, lat: lat, lon: lon, dur: 2.6, seed: Math.random() * 100 });
        killNearby(st, p, lat, lon, 0.2, 0.18);
        territoryDamage(st, p, lat, lon, 0.26, 0.55);
        SIM.log(st, '☄️ 거대한 운석이 ' + p.name + '에 떨어졌다.', 'disaster');
        return { ok: true, msg: '운석 충돌! 분화구가 생겼습니다' };
      }
      case 'volcano': {
        st.power -= def.cost;
        paintRaw(s, 'volcano', lat, lon, 0.1);
        SIM.addEffect(st, { type: 'volcano', planetId: p.id, lat: lat, lon: lon, dur: 4.0 });
        killNearby(st, p, lat, lon, 0.16, 0.12);
        territoryDamage(st, p, lat, lon, 0.2, 0.4);
        SIM.log(st, '🌋 ' + p.name + '에서 화산이 폭발했다.', 'disaster');
        return { ok: true, msg: '화산 폭발! 용암이 흐릅니다' };
      }
      case 'lightning': {
        st.power -= def.cost;
        SIM.addEffect(st, { type: 'lightning', planetId: p.id, lat: lat, lon: lon, dur: 1.4, seed: Math.random() * 100 });
        killNearby(st, p, lat, lon, 0.08, 0.04);
        return { ok: true, msg: '번개가 내리쳤습니다' };
      }
      case 'heal': {
        st.power -= def.cost;
        var chh = SIM.nearestCiv(st, p, lat, lon);
        if (chh) {
          chh.faith = Math.min(100, (chh.faith || 0) + 4);
          chh.fear = Math.max(0, (chh.fear || 0) - 5);
          chh.pop *= 1.012;
          chh.tech = Math.min(1.35, chh.tech + 0.002);
        }
        if (p.people) {
          for (var hi = 0; hi < p.people.length; hi++) {
            var hpP = p.people[hi];
            var dh = Math.acos(U.clamp(Math.sin(lat) * Math.sin(hpP.lat) + Math.cos(lat) * Math.cos(hpP.lat) * Math.cos(hpP.lon - lon), -1, 1));
            if (dh < 0.32) {
              hpP.hp = Math.min(hpP.hpMax, hpP.hp + 65);
              hpP.mood = Math.min(100, hpP.mood + 12);
              hpP.fear = Math.max(0, hpP.fear - 22);
              hpP.anger = Math.max(0, hpP.anger - 10);
              if (hpP.down) { hpP.down = false; hpP.mode = 'wander'; hpP.hp = Math.max(hpP.hp, 45); }
            }
          }
        }
        SIM.addEffect(st, { type: 'heal', planetId: p.id, lat: lat, lon: lon, dur: 2.4, color: '#8ef2c8' });
        return { ok: true, msg: '치유의 빛이 내렸습니다' };
      }
      case 'quake': {
        st.power -= def.cost;
        SIM.addEffect(st, { type: 'quake', planetId: p.id, lat: lat, lon: lon, dur: 3.4 });
        var cs = p.civs.map(function (id) { return SIM.civ(st, id); }).filter(Boolean);
        cs.forEach(function (c) { if (c.alive) c.pop *= 0.9; });
        SIM.log(st, '🌐 ' + p.name + '의 대지가 갈라졌다.', 'disaster');
        return { ok: true, msg: '지진! 도시가 흔들립니다' };
      }
      case 'plague': {
        var c4 = SIM.nearestCiv(st, p, lat, lon);
        if (!c4) return { ok: false, msg: '병들 문명이 근처에 없습니다.' };
        st.power -= def.cost;
        c4.pop *= 0.45; c4.tech = Math.max(0.02, c4.tech - 0.02);
        if (p.terr && p.terr._land && p.terr.lists[c4.id]) {
          var Lp = p.terr.lists[c4.id], drop = Math.max(1, Math.floor(Lp.length * 0.22));
          for (var pp = 0; pp < drop && Lp.length; pp++) terrRemove(p.terr, Lp[(Math.random() * Lp.length) | 0], c4.id);
          updateCentroids(p); markTerr(p);
        }
        SIM.addEffect(st, { type: 'plague', planetId: p.id, lat: lat, lon: lon, dur: 5.0 });
        SIM.log(st, '🦠 ' + c4.name + '에 전염병이 퍼졌다.', 'disaster');
        return { ok: true, msg: c4.name + ' 전염병', civ: c4 };
      }
      case 'blackhole': {
        st.power -= def.cost;
        var ef = SIM.addEffect(st, { type: 'blackhole', planetId: p.id, lat: lat, lon: lon, dur: 9.0, seed: Math.random() * 100 });
        paintRaw(s, 'blackhole', lat, lon, 0.16);
        killNearby(st, p, lat, lon, 0.22, 0.35);
        territoryDamage(st, p, lat, lon, 0.3, 0.85);
        SIM.log(st, '🕳 소형 블랙홀이 ' + p.name + '의 땅을 집어삼키기 시작했다.', 'disaster');
        return { ok: true, msg: '블랙홀 생성! 공간이 휘어집니다' };
      }
      case 'conquer': {
        var cw = SIM.nearestCiv(st, p, lat, lon);
        if (!cw) return { ok: false, msg: '전쟁을 일으킬 문명이 근처에 없습니다.' };
        var foe0 = SIM.findNearestOtherCiv(st, p, cw, cw.homeLat, cw.homeLon);
        if (!foe0) return { ok: false, msg: '이 행성에는 정복할 이웃 나라가 없습니다.' };
        st.power -= def.cost;
        setRel(cw, foe0, -200);
        cw.conquerT = 42;
        SIM.addEffect(st, { type: 'battle', planetId: p.id, lat: foe0.homeLat, lon: foe0.homeLon, dur: 3.0, color: '#ff8a5a', small: 1 });
        SIM.log(st, '⚔ 신의 명으로 ' + cw.name + '이(가) ' + foe0.name + '에게 전쟁을 선포했다!', 'war');
        st.sfxWar = true;
        return { ok: true, msg: cw.name + ' → ' + foe0.name + ' 정복 전쟁 시작', civ: cw };
      }
      case 'beast': {
        var c5 = SIM.nearestCiv(st, p, lat, lon);
        st.power -= def.cost;
        SIM.addEffect(st, { type: 'beast', planetId: p.id, lat: lat, lon: lon, dur: 12.0, seed: Math.random() * 100 });
        if (c5) { c5.kaiju = { t: 14, lat: lat, lon: lon }; SIM.log(st, '🐉 괴수가 ' + c5.name + '을(를) 습격했다.', 'disaster'); }
        else SIM.log(st, '🐉 거대한 괴수가 ' + p.name + '에 나타났다.', 'disaster');
        return { ok: true, msg: '괴수 소환!' };
      }
      case 'raise': case 'lower': case 'ocean': case 'forest': case 'mountain': {
        if (st.power < 1) return { ok: false, msg: '신성력이 부족합니다' };
        st.power = Math.max(0, st.power - def.cost * 0.5);
        paintRaw(s, id, lat, lon, 0.075);
        p.edits.push({ power: id, lat: lat, lon: lon, r: 0.075 });
        if (p.edits.length > 900) p.edits.shift();
        p.surfDirty = true; st.surfDirty = true;
        // 도시가 바다에 잠기면?
        return { ok: true, msg: '', silent: true };
      }
    }
    return { ok: false, msg: '아무 일도 일어나지 않았다' };
  };

  function killNearby(st, p, lat, lon, rad, frac) {
    for (var i = 0; i < p.civs.length; i++) {
      var c = SIM.civ(st, p.civs[i]);
      if (!c || !c.alive) continue;
      for (var k = c.cities.length - 1; k >= 0; k--) {
        var ci = c.cities[k];
        var d = Math.acos(U.clamp(Math.sin(lat) * Math.sin(ci.lat) + Math.cos(lat) * Math.cos(ci.lat) * Math.cos(ci.lon - lon), -1, 1));
        if (d < rad) {
          c.pop *= (1 - frac);
          if (d < rad * 0.5 && c.cities.length > 1 && Math.random() < 0.45) c.cities.splice(k, 1);
        }
      }
      if (c.cities.length === 0) c.pop *= 0.5;
    }
    p.surfDirty = true;
  }

  /* ================= 거대 신 충격파: 땅·도시·문명을 실제로 파괴 ================= */
  SIM.impact = function (st, p, lat, lon, rad, power, quiet) {
    power = power === undefined ? 1 : power;
    rad = Math.max(0.01, rad || 0.06);
    var s = SIM.ensureSurface(p);
    SIM.ensureTerritory(st, p);
    paintRaw(s, 'crater', lat, lon, U.clamp(0.04 + rad * 0.55, 0.05, 0.28));
    p.surfDirty = true; st.surfDirty = true;
    territoryDamage(st, p, lat, lon, rad, U.clamp(0.45 * power, 0.1, 0.9));
    var out = { cities: 0, popLoss: 0, techLoss: 0, civs: [] };
    for (var i = 0; i < p.civs.length; i++) {
      var c = SIM.civ(st, p.civs[i]);
      if (!c || !c.alive) continue;
      var destroyed = 0, hit = false;
      for (var k = c.cities.length - 1; k >= 0; k--) {
        var ci = c.cities[k];
        var d = Math.acos(U.clamp(Math.sin(lat) * Math.sin(ci.lat) + Math.cos(lat) * Math.cos(ci.lat) * Math.cos(ci.lon - lon), -1, 1));
        if (d >= rad) continue;
        hit = true;
        var f = 1 - d / rad;
        if (Math.random() < 0.30 + 0.55 * f * Math.min(1.6, power)) {
          c.cities.splice(k, 1); destroyed++;
        } else {
          ci.size = Math.max(0.22, ci.size * (1 - 0.45 * f));
        }
      }
      if (!hit) continue;
      var frac = Math.min(0.55, (0.05 + 0.09 * power) + destroyed * 0.035);
      var before = c.pop;
      c.pop *= (1 - frac);
      if (c.cities.length === 0) { c.pop *= 0.55; }
      var tl = Math.min(0.03, destroyed * (0.003 + 0.0025 * power));
      c.tech = Math.max(0.02, c.tech - tl);
      c.fear = Math.min(100, (c.fear || 0) + 9 + 5 * power);
      c.faith = Math.min(100, (c.faith || 0) + 2 + 2 * power);
      c.anger = Math.min(100, (c.anger || 0) + 5 + 3 * power);
      c.prosperity = Math.max(0, (c.prosperity === undefined ? 50 : c.prosperity) - 8 * power);
      out.cities += destroyed;
      out.popLoss += before - c.pop;
      out.techLoss += tl;
      out.civs.push(c.id);
      if (c.cities.length === 0) { c.cities.push({ lat: c.homeLat, lon: c.homeLon, size: 0.35, t: st.time }); }
    }
    SIM.addEffect(st, { type: 'smoke', planetId: p.id, lat: lat, lon: lon, dur: quiet ? 2.6 : 4.5, seed: Math.random() * 100 });
    if (!quiet) {
      SIM.addEffect(st, { type: 'quake', planetId: p.id, lat: lat, lon: lon, dur: 2.4 });
      if (out.cities > 0 || out.civs.length) {
        SIM.log(st, '💥 거대한 신의 충격파가 ' + p.name + '의 땅과 도시를 짓밟았다. (도시 ' + out.cities + '곳 파괴)', 'disaster');
      }
    }
    p.surfDirty = true; st.surfDirty = true;
    return out;
  };
  SIM.convoys = function (st, p, time) {
    var out = [];
    if (!p.civs || p.civs.length === 0) return out;
    for (var ci = 0; ci < p.civs.length; ci++) {
      var civ = SIM.civ(st, p.civs[ci]);
      if (!civ || !civ.alive || civ.cities.length < 2) continue;
      var n = civ.tech > 0.75 ? 4 : (civ.tech > 0.3 ? 3 : 2);
      for (var k = 0; k < n; k++) {
        var a = civ.cities[(k * 3 + ci) % civ.cities.length];
        var b = civ.cities[(k * 3 + 1 + ci) % civ.cities.length];
        if (a === b) continue;
        var spd = 0.026 + 0.012 * ((civ.id + k) % 4);
        var ph = (time * spd + (civ.id % 11) * 0.081 + k * 0.27) % 1;
        var f = ph * 2;
        if (f > 1) f = 2 - f;                        // 왕복
        var sl = Math.sin, cs = Math.cos;
        var la1 = a.lat, lo1 = a.lon, la2 = b.lat, lo2 = b.lon;
        var x1 = cs(la1) * cs(lo1), y1 = sl(la1), z1 = cs(la1) * sl(lo1);
        var x2 = cs(la2) * cs(lo2), y2 = sl(la2), z2 = cs(la2) * sl(lo2);
        var dot = U.clamp(x1 * x2 + y1 * y2 + z1 * z2, -1, 1);
        var om = Math.acos(dot);
        var sx, sy2, sz;
        if (om < 0.0008) { sx = x1; sy2 = y1; sz = z1; }
        else {
          var s1 = Math.sin((1 - f) * om) / Math.sin(om), s2 = Math.sin(f * om) / Math.sin(om);
          sx = x1 * s1 + x2 * s2; sy2 = y1 * s1 + y2 * s2; sz = z1 * s1 + z2 * s2;
        }
        var lat = Math.asin(U.clamp(sy2, -1, 1));
        var lon = Math.atan2(sz, sx);
        out.push({ lat: lat, lon: lon, color: civ.color, war: civ.wars > 0, civ: civ.id });
      }
    }
    return out;
  };

  /* ================= 문명·국가 영토 시스템 ================= */
  var TW = 240, TH = 120;
  SIM.TW = TW; SIM.TH = TH;
  var TERR_TICK = 6; /* 게임 시간 단위마다 영토 갱신 */

  function terrOf(p) {
    if (!p.terr) p.terr = { w: TW, h: TH, owner: new Int16Array(TW * TH), lists: {}, land: 0, claimed: 0, version: 0, borders: null, _land: null, counts: {}, centroid: {} };
    return p.terr;
  }
  SIM.terrOf = terrOf;

  function cellIndex(p, lat, lon) {
    var x = Math.floor(((lon + Math.PI) / U.TAU) * TW); x = ((x % TW) + TW) % TW;
    var y = U.clamp(Math.floor(((Math.PI / 2 - lat) / Math.PI) * TH), 0, TH - 1);
    return y * TW + x;
  }
  function cellLat(i) { return (0.5 - (Math.floor(i / TW) + 0.5) / TH) * Math.PI; }
  function cellLon(i) { return (((i % TW) + 0.5) / TW) * U.TAU - Math.PI; }
  SIM.cellLL = function (i) { return { lat: cellLat(i), lon: cellLon(i) }; };
  SIM.cellIndex = function (p, lat, lon) { return cellIndex(p, lat, lon); };
  SIM.cellMeta = function (i) { return { x: i % TW, y: Math.floor(i / TW) }; };

  function buildLand(T, p) {
    if (T._land) return;
    var s = SIM.ensureSurface(p);
    var L = new Uint8Array(TW * TH), n = 0;
    for (var y = 0; y < TH; y++) {
      var lat = (0.5 - (y + 0.5) / TH) * Math.PI;
      for (var x = 0; x < TW; x++) {
        var lon = ((x + 0.5) / TW) * U.TAU - Math.PI;
        var sm = SIM.sample(s, lat, lon);
        if (sm.h > p.sea + 0.022) { L[y * TW + x] = 1; n++; }
      }
    }
    T._land = L; T.land = n;
  }

  function neighbors4(i) {
    var x = i % TW, y = Math.floor(i / TW);
    var out = [y * TW + ((x + 1) % TW), y * TW + ((x + TW - 1) % TW)];
    if (y > 0) out.push((y - 1) * TW + x);
    if (y < TH - 1) out.push((y + 1) * TW + x);
    return out;
  }

  function terrAdd(T, i, id) {
    T.owner[i] = id;
    var L = T.lists[id] || (T.lists[id] = []);
    L.push(i);
    T.counts[id] = (T.counts[id] || 0) + 1;
  }
  function terrRemove(T, i, id) {
    T.owner[i] = 0;
    var L = T.lists[id]; if (!L) return;
    for (var k = 0; k < L.length; k++) if (L[k] === i) { L[k] = L[L.length - 1]; L.pop(); break; }
    T.counts[id] = Math.max(0, (T.counts[id] || 1) - 1);
  }

  function nearestLandCell(T, ci) {
    if (T._land[ci]) return ci;
    var x0 = ci % TW, y0 = Math.floor(ci / TW);
    for (var r = 1; r <= 9; r++) {
      var best = -1, bd = 1e9;
      for (var dy = -r; dy <= r; dy++) {
        var y = y0 + dy; if (y < 0 || y >= TH) continue;
        for (var dx = -r; dx <= r; dx++) {
          if (Math.max(Math.abs(dx), Math.abs(dy)) !== r) continue;
          var x = ((x0 + dx) % TW + TW) % TW;
          var i = y * TW + x;
          if (!T._land[i]) continue;
          var cl = Math.max(0.25, Math.cos((0.5 - (y + 0.5) / TH) * Math.PI));
          var d = dx * cl * dx * cl + dy * dy;
          if (d < bd) { bd = d; best = i; }
        }
      }
      if (best >= 0) return best;
    }
    return ci;
  }

  function claimQuotas(T, civs) {
    var ws = [], sum = 0, i;
    for (i = 0; i < civs.length; i++) {
      var w = Math.pow(Math.max(1000, civs[i].pop), 0.24) * (0.55 + civs[i].tech);
      ws.push(w); sum += w;
    }
    var out = [];
    for (i = 0; i < civs.length; i++) out.push(Math.max(12, Math.round(T.land * 0.62 * ws[i] / Math.max(1e-6, sum))));
    return out;
  }

  function landCellCount(p) {
    var T = terrOf(p);
    if (!T._land) buildLand(T, p);
    return T.land;
  }
  SIM.landCellCount = function (p) { return landCellCount(p); };

  function updateCentroids(p) {
    var T = p.terr; if (!T) return;
    T.centroid = {};
    for (var id in T.lists) {
      var L = T.lists[id]; if (!L || !L.length) continue;
      var sx = 0, sy = 0, sz = 0;
      for (var k = 0; k < L.length; k++) {
        var i = L[k], lat = cellLat(i), lon = cellLon(i), cl = Math.cos(lat);
        sx += cl * Math.cos(lon); sy += Math.sin(lat); sz += cl * Math.sin(lon);
      }
      var len = Math.sqrt(sx * sx + sy * sy + sz * sz) || 1;
      T.centroid[id] = { lat: Math.asin(U.clamp(sy / len, -1, 1)), lon: Math.atan2(sz / len, sx / len), n: L.length };
    }
  }

  function markTerr(p) {
    var T = p.terr; if (!T) return;
    T.claimed = 0;
    for (var id in T.counts) T.claimed += T.counts[id];
    T.version++;
    T.borders = null; T.borders2 = null;
    p.surfDirty = true;
    p.terrDirty = true;
  }

  SIM.ensureTerritory = function (st, p) {
    if (p.terr) {
      if (!p.terr._land) {
        if (p.gas) { p.terr._land = new Uint8Array(TW * TH); p.terr.land = 0; }
        else { buildLand(p.terr, p); rebuildListsFromOwner(st, p); }
      }
      st._terrP = st._terrP || {}; st._terrP[p.id] = p;
      return p.terr;
    }
    var T = terrOf(p);
    st._terrP = st._terrP || {}; st._terrP[p.id] = p;
    if (p.gas) { T._land = new Uint8Array(TW * TH); T.land = 0; return T; }
    buildLand(T, p);
    SIM.rebuildTerritory(st, p, true);
    return T;
  };

  function rebuildListsFromOwner(st, p) {
    var T = p.terr; if (!T) return;
    T.lists = {}; T.counts = {}; T.claimed = 0;
    for (var i = 0; i < T.owner.length; i++) {
      var o = T.owner[i]; if (!o) continue;
      (T.lists[o] || (T.lists[o] = [])).push(i);
      T.counts[o] = (T.counts[o] || 0) + 1; T.claimed++;
    }
    for (var k = 0; k < p.civs.length; k++) {
      var c = SIM.civ(st, p.civs[k]); if (!c) continue;
      if (c.capitalCell === undefined) c.capitalCell = cellIndex(p, c.homeLat, c.homeLon);
    }
    updateCentroids(p);
    T.borders = null; T.borders2 = null;
    T.version++;
  }

  SIM.rebuildTerritory = function (st, p, clear) {
    var T = p.terr; if (!T) return;
    var owner = T.owner, i, k;
    if (clear) { owner.fill(0); T.lists = {}; T.counts = {}; }
    var civs = p.civs.map(function (id) { return SIM.civ(st, id); }).filter(function (c) { return c && c.alive; });
    if (!civs.length) { T.claimed = 0; T.version++; return; }
    var quotas = claimQuotas(T, civs);
    var queues = [], claimed = [], seeds = [];
    var seen = [];
    for (i = 0; i < civs.length; i++) seen.push(new Uint8Array(TW * TH));
    for (i = 0; i < civs.length; i++) {
      var c = civs[i];
      var ci = nearestLandCell(T, cellIndex(p, c.homeLat, c.homeLon));
      seeds.push(ci); c.capitalCell = ci;
      c.homeLat = cellLat(ci); c.homeLon = cellLon(ci);
      if (c.cities.length) { c.cities[0].lat = c.homeLat; c.cities[0].lon = c.homeLon; }
      var q0 = [ci];
      if (c.cores) {
        for (var ck = 0; ck < c.cores.length; ck++) {
          var qi = nearestLandCell(T, cellIndex(p, c.cores[ck].lat, c.cores[ck].lon));
          if (q0.indexOf(qi) < 0) q0.push(qi);
        }
      }
      queues.push(q0); claimed.push(0);
    }
    // 다중 시작 BFS(물결 확장): 모든 나라의 씨앗에서 매 물결마다 한 겹씩 넓히고 먼저 닿는 나라가 가져간다
    var front = [], nCiv = civs.length;
    for (i = 0; i < nCiv; i++) front.push([]);
    for (i = 0; i < nCiv; i++) {
      var q0 = queues[i];
      for (var s0 = 0; s0 < q0.length; s0++) {
        var c0 = q0[s0];
        if (T._land[c0] && owner[c0] === 0) { terrAdd(T, c0, civs[i].id); claimed[i]++; front[i].push(c0); }
      }
    }
    var wave = 0, guard = 4000;
    while (guard-- > 0) {
      var any = false, nextF = [];
      for (i = 0; i < nCiv; i++) nextF.push([]);
      for (var kk = 0; kk < nCiv; kk++) {
        var k2 = (kk + wave) % nCiv;
        if (claimed[k2] >= quotas[k2] || !front[k2].length) continue;
        var f2 = front[k2];
        for (var fi = 0; fi < f2.length && claimed[k2] < quotas[k2]; fi++) {
          var cur2 = f2[fi];
          var nb2 = neighbors4(cur2);
          for (var m2 = 0; m2 < nb2.length && claimed[k2] < quotas[k2]; m2++) {
            var j2 = nb2[m2];
            if (T._land[j2] && owner[j2] === 0) {
              terrAdd(T, j2, civs[k2].id); claimed[k2]++; nextF[k2].push(j2); any = true;
            }
          }
        }
      }
      front = nextF;
      wave++;
      if (!any) break;
    }
    // 수도가 남의 영토에 밀려 빈 영토가 된 나라
    for (k = 0; k < civs.length; k++) {
      if ((T.counts[civs[k].id] || 0) === 0) {
        var si = seeds[k];
        if (owner[si] !== 0) terrRemove(T, si, owner[si]);
        terrAdd(T, si, civs[k].id);
      }
    }
    // 영토 안에 도시들을 흩어 놓는다(도시 불빛·수도 표시용)
    for (k = 0; k < civs.length; k++) {
      var cv = civs[k], L = T.lists[cv.id] || [];
      var want = Math.min(8, 1 + Math.round(cv.tech * 5));
      var tries = 0;
      while (cv.cities.length < want && L.length > 4 && tries++ < 60) {
        var cell = L[(Math.random() * L.length) | 0];
        var la = cellLat(cell), lo = cellLon(cell);
        var dup = false;
        for (var d2 = 0; d2 < cv.cities.length; d2++) {
          var ct = cv.cities[d2];
          if (Math.abs(ct.lat - la) < 0.12 && Math.abs(ct.lon - lo) < 0.12) { dup = true; break; }
        }
        if (!dup) addCity(st, cv, p, la, lo, (p.earth ? 0.28 : 0.35) + cv.tech * (p.earth ? 0.32 : 0.6) + Math.random() * 0.12);
      }
      // 도시가 영토 밖이면 영토 안으로
      for (var c2 = 1; c2 < cv.cities.length; c2++) {
        var city = cv.cities[c2];
        if (owner[cellIndex(p, city.lat, city.lon)] !== cv.id && L.length) {
          var cl2 = L[(Math.random() * L.length) | 0];
          city.lat = cellLat(cl2); city.lon = cellLon(cl2);
        }
      }
    }
    updateCentroids(p);
    markTerr(p);
  };

  function claimFrontier(T, civId, L) {
    var tries = Math.min(L.length, 26);
    for (var t = 0; t < tries; t++) {
      var idx = L[(Math.random() * L.length) | 0];
      var nb = neighbors4(idx);
      if (Math.random() < 0.5) { var sw = nb[0]; nb[0] = nb[1]; nb[1] = sw; }
      if (Math.random() < 0.5) { var sw2 = nb[2]; nb[2] = nb[3]; nb[3] = sw2; }
      for (var k = 0; k < nb.length; k++) {
        var j = nb[k];
        if (T._land[j] && T.owner[j] === 0) { terrAdd(T, j, civId); return j; }
      }
    }
    return -1;
  }

  function captureCell(T, attId, defId) {
    var LA = T.lists[attId], LD = T.lists[defId];
    if (!LA || !LD || !LA.length || !LD.length) return -1;
    var t, k, idx, nb;
    for (t = 0; t < 36; t++) {
      idx = LD[(Math.random() * LD.length) | 0];
      nb = neighbors4(idx);
      for (k = 0; k < nb.length; k++) {
        if (T.owner[nb[k]] === attId) { terrRemove(T, idx, defId); terrAdd(T, idx, attId); return idx; }
      }
    }
    for (t = 0; t < 36; t++) {
      idx = LA[(Math.random() * LA.length) | 0];
      nb = neighbors4(idx);
      for (k = 0; k < nb.length; k++) {
        if (T.owner[nb[k]] === defId) { var j = nb[k]; terrRemove(T, j, defId); terrAdd(T, j, attId); return j; }
      }
    }
    return -1;
  }

  function annexCiv(st, p, att, def) {
    if (!def.alive) return;
    var T = p.terr;
    var L = T.lists[def.id] || [];
    for (var k = L.length - 1; k >= 0; k--) {
      var i = L[k]; terrRemove(T, i, def.id); terrAdd(T, i, att.id);
    }
    def.alive = false;
    def.annexedBy = att.id;
    att.pop += def.pop * 0.6;
    att.wars++; def.wars++; st.wars++;
    def.cities = [];
    SIM.log(st, '🏴 ' + att.name + '이(가) ' + def.name + '을(를) 전쟁으로 합병했다! ' + p.name + ' 영토가 하나로 합쳐졌다.', 'war');
    SIM.addEffect(st, { type: 'battle', planetId: p.id, lat: def.homeLat, lon: def.homeLon, dur: 3.2, color: '#ff8a5a', small: 1 });
    st.sfxWar = true;
    p.surfDirty = true; st.stageDirty = true;
  }

  function territoryTick(st, p) {
    var T = p.terr; if (!T || !T._land || !T.land) return;
    var civs = p.civs.map(function (id) { return SIM.civ(st, id); }).filter(function (c) { return c && c.alive; });
    var changed = false, i, k;
    // 멸망한 나라 영토 정리
    for (i = 0; i < p.civs.length; i++) {
      var cd = SIM.civ(st, p.civs[i]);
      if (cd && !cd.alive && T.lists[cd.id] && T.lists[cd.id].length) {
        var Ld = T.lists[cd.id];
        while (Ld.length) terrRemove(T, Ld[Ld.length - 1], cd.id);
        changed = true;
      }
    }
    if (!civs.length) { if (changed) { updateCentroids(p); markTerr(p); } return; }
    var quotas = claimQuotas(T, civs), quotaById = {};
    for (i = 0; i < civs.length; i++) quotaById[civs[i].id] = quotas[i];

    // 1) 개척·성장: 빈 땅으로 영토 확장
    for (k = 0; k < civs.length; k++) {
      var c = civs[k];
      if (c.conquerT > 0) c.conquerT -= TERR_TICK;
      var L = T.lists[c.id] || (T.lists[c.id] = []);
      if (!L.length) continue;
      var want = 1 + (c.tech > 0.55 ? 1 : 0) + (c.bless > 0 ? 3 : 0) + (c.pop > 5e8 ? 1 : 0);
      if (L.length >= quotaById[c.id]) want = 0;
      for (var g = 0; g < want; g++) {
        if (claimFrontier(T, c.id, L) < 0) break;
        changed = true;
      }
    }
    // 2) 전쟁: 국경을 밀고 상대 영토를 점령
    for (var a = 0; a < civs.length; a++) {
      var att = civs[a];
      if (!att.alive) continue;
      for (var b = 0; b < civs.length; b++) {
        if (a === b) continue;
        var def = civs[b];
        if (!def.alive) continue;
        if (SIM.rel(att, def) > -30) continue;
        var pa = Math.pow(Math.max(1000, att.pop), 0.30) * (0.55 + att.tech) * (att.conquerT > 0 ? 2.4 : 1) * (0.78 + Math.random() * 0.44);
        var pb = Math.pow(Math.max(1000, def.pop), 0.30) * (0.55 + def.tech) * (def.conquerT > 0 ? 2.4 : 1) * (0.78 + Math.random() * 0.44);
        if (pa <= pb) continue;
        var cell = captureCell(T, att.id, def.id);
        if (cell < 0) continue;
        changed = true;
        att.wars++; def.wars++; st.wars++;
        def.pop *= 0.992;
        if (Math.random() < 0.4) {
          var ll = SIM.cellLL(cell);
          SIM.addEffect(st, { type: 'battle', planetId: p.id, lat: ll.lat, lon: ll.lon, dur: 2.4, color: '#ff8a5a', small: 1 });
        }
        if (Math.random() < 0.45) SIM.log(st, '⚔ ' + att.name + '이(가) ' + def.name + '의 국경을 밀어냈다. (남은 영토 ' + (T.counts[def.id] || 0) + '칸)', 'war');
        if ((T.counts[def.id] || 0) <= 0 || (def.capitalCell !== undefined && T.owner[def.capitalCell] === att.id)) {
          annexCiv(st, p, att, def);
        }
      }
    }
    if (changed) {
      updateCentroids(p);
      markTerr(p);
      st.stageDirty = true;
    }
    T._lastT = st.time;
  }

  /* 영토 손실(재앙): 반경 안의 땅을 빈 땅으로 */
  function territoryDamage(st, p, lat, lon, rad, frac) {
    var T = p.terr; if (!T || !T._land || !T.land) return;
    var changed = false, x, y;
    var cr = Math.cos(rad);
    for (y = 0; y < TH; y++) {
      var la = (0.5 - (y + 0.5) / TH) * Math.PI;
      var cl = Math.cos(la), sl = Math.sin(la);
      for (x = 0; x < TW; x++) {
        var i = y * TW + x, o = T.owner[i];
        if (!o) continue;
        var lo = ((x + 0.5) / TW) * U.TAU - Math.PI;
        var dot = sl * Math.sin(lat) + cl * Math.cos(lat) * Math.cos(lo - lon);
        if (dot < cr) continue;
        if (Math.random() < frac) { terrRemove(T, i, o); changed = true; }
      }
    }
    if (changed) { updateCentroids(p); markTerr(p); }
  }

  /* 새 나라/문명의 영토를 수도 주변에 세우고, 빈 땅(모자라면 이웃 영토)을 조금씩 가져온다 */
  function claimAround(st, p, civ, lat, lon, n) {
    var T = p.terr; if (!T || !T._land) return;
    var start = nearestLandCell(T, cellIndex(p, lat, lon));
    civ.capitalCell = start;
    civ.homeLat = cellLat(start); civ.homeLon = cellLon(start);
    if (civ.cities.length) { civ.cities[0].lat = civ.homeLat; civ.cities[0].lon = civ.homeLon; }
    if (T.owner[start] && T.owner[start] !== civ.id) terrRemove(T, start, T.owner[start]);
    if (T.owner[start] !== civ.id) terrAdd(T, start, civ.id);
    var seen = new Uint8Array(TW * TH);
    var q = [start], got = 1, guard = 1200;
    seen[start] = 1;
    while (q.length && got < n && guard-- > 0) {
      var cur = q.shift();
      var nb = neighbors4(cur);
      if (Math.random() < 0.5) { var sw = nb[0]; nb[0] = nb[1]; nb[1] = sw; }
      for (var k = 0; k < nb.length; k++) {
        var j = nb[k];
        if (seen[j] || !T._land[j]) continue;
        seen[j] = 1;
        q.push(j);
        var o = T.owner[j];
        if (o === civ.id) continue;
        if (o) terrRemove(T, j, o);
        terrAdd(T, j, civ.id);
        got++;
        if (got >= n) break;
      }
    }
    updateCentroids(p);
    markTerr(p);
  }

  function terrStep(st) {
    if (!st._terrP) return;
    for (var id in st._terrP) {
      var p = st._terrP[id];
      if (!p || !p.terr) continue;
      if (st.time - (p.terr._lastT || 0) < TERR_TICK) continue;
      territoryTick(st, p);
    }
  }

  /* 영토 점유율 통계 (UI·렌더용) */
  SIM.territoryStats = function (st, p) {
    var out = [];
    if (!p) return out;
    var T = p.terr;
    var includeAlive = function (c) { return c && c.alive; };
    var civs = p.civs.map(function (id) { return SIM.civ(st, id); }).filter(includeAlive);
    if (!T || !T._land) {
      civs.forEach(function (c) { out.push({ civ: c, cells: 0, share: 0, rate: 0 }); });
      return out;
    }
    var total = Math.max(1, T.land), claimed = 0, i;
    for (i = 0; i < civs.length; i++) claimed += (T.counts[civs[i].id] || 0);
    for (i = 0; i < civs.length; i++) {
      var c2 = civs[i], cells = T.counts[c2.id] || 0;
      out.push({ civ: c2, cells: cells, share: cells / total * 100, rate: claimed ? cells / claimed * 100 : 0 });
    }
    out.sort(function (a, b) { return b.cells - a.cells; });
    return out;
  };
  SIM.territoryClaimed = function (p) {
    if (!p || !p.terr || !p.terr._land || !p.terr.land) return 0;
    return p.terr.claimed / p.terr.land * 100;
  };

  /* 외교 상태 */
  SIM.diploClass = function (v) {
    if (v <= -30) return { code: 'war', label: '전쟁', icon: '⚔', color: '#ff8a6a' };
    if (v >= 25) return { code: 'ally', label: '동맹', icon: '🤝', color: '#8ef2c8' };
    return { code: 'neutral', label: '중립', icon: '·', color: '#9fb0cc' };
  };
  SIM.civDiplomacy = function (st, civ) {
    var wars = [], allies = [];
    var ref = st._p[civ.planetId];
    var list = ref ? ref.p.civs : [];
    for (var i = 0; i < list.length; i++) {
      var o = SIM.civ(st, list[i]);
      if (!o || !o.alive || o.id === civ.id) continue;
      var v = SIM.rel(civ, o);
      if (v <= -30) wars.push(o); else if (v >= 25) allies.push(o);
    }
    var code = wars.length ? 'war' : (allies.length ? 'ally' : 'neutral');
    var d = SIM.diploClass(code === 'war' ? -50 : (code === 'ally' ? 40 : 0));
    d.wars = wars; d.allies = allies;
    return d;
  };
  SIM.findNearestOtherCiv = function (st, p, civ, lat, lon) {
    var best = null, bd = 1e9;
    for (var i = 0; i < p.civs.length; i++) {
      var c = SIM.civ(st, p.civs[i]);
      if (!c || !c.alive || c.id === civ.id) continue;
      var d = Math.acos(U.clamp(Math.sin(lat) * Math.sin(c.homeLat) + Math.cos(lat) * Math.cos(c.homeLat) * Math.cos(c.homeLon - lon), -1, 1));
      if (d < bd) { bd = d; best = c; }
    }
    return best;
  };

  /* ================= 목표 ================= */
  SIM.resetObjectives = function (st) {
    st.objectives = [
      { id: 'observe', text: '이미 발달한 문명을 찾아가라', hint: '가까운 행성의 문명을 눌러 관할하세요', reward: 20, go: 'near' },
      { id: 'create', text: '지구에 인류를 창조하라', hint: '✨ 문명 창조 → 인류 → 대륙을 누르세요', reward: 25, go: 'earth' },
      { id: 'bless', text: '문명에 축복을 내려라', hint: '🌟 축복을 골라 도시를 누르세요', reward: 12 },
      { id: 'disaster', text: '하늘의 재앙을 내려라', hint: '☄️ 운석 낙하를 골라 행성을 누르세요', reward: 15 },
      { id: 'space', text: '문명을 우주 시대로 이끌어라', hint: '배속을 올리고 축복으로 기술을 키우세요', reward: 40 },
      { id: 'travel', text: '다른 은하를 3곳 탐험하라', hint: '은하를 눌러 들어가 보세요', reward: 20 },
      { id: 'war', text: '성간 전쟁이나 식민지를 목격하라', hint: '우주 시대 문명은 스스로 별을 향해 갑니다', reward: 30 }
    ];
    st.objDone = st.objDone || {};
  };

  SIM.checkObjectives = function (st) {
    if (!st.objectives || !st.objectives.length) return;
    var done = st.objDone;
    function finish(id) {
      if (done[id]) return;
      done[id] = true;
      for (var i = 0; i < st.objectives.length; i++) {
        if (st.objectives[i].id === id) {
          st.power = Math.min(st.powerMax + 30, st.power + st.objectives[i].reward);
          SIM.log(st, '🏆 목표 달성 : ' + st.objectives[i].text + ' (+' + st.objectives[i].reward + ' 신성력)', 'goal');
          st.goalToast = st.objectives[i].text;
        }
      }
      st.objDirty = true;
    }
    if (!done.create) {
      var has = st.civs.some(function (c) { return c.alive && c.mine; });
      if (has) finish('create');
    }
    if (!done.observe && st.observedCiv) finish('observe');
    if (!done.space) {
      var sp = st.civs.some(function (c) { return c.alive && c.mine && c.stage >= 5; });
      if (sp) finish('space');
    }
    if (!done.travel) {
      var n = 0; for (var k in st.visited) if (st.visited[k]) n++;
      if (n >= 3) finish('travel');
    }
    if (!done.war && (st.wars >= 1 || st.colonies >= 1)) finish('war');
  };

  SIM.markPower = function (st, id) {
    if (!st.objDone) return;
    if (id === 'bless' && !st.objDone.bless) { st.objDone.bless = true; SIM.log(st, '🏆 목표 달성 : 문명에 축복을 내려라 (+12 신성력)', 'goal'); st.goalToast = '문명에 축복을 내려라'; }
    if ((id === 'meteor' || id === 'volcano' || id === 'quake' || id === 'plague' || id === 'blackhole' || id === 'lightning') && !st.objDone.disaster) {
      st.objDone.disaster = true; SIM.log(st, '🏆 목표 달성 : 하늘의 재앙을 내려라 (+15 신성력)', 'goal'); st.goalToast = '하늘의 재앙을 내려라';
    }
  };

  /* ================= 저장 ================= */
  function rleEncode(arr) {
    var out = [], i = 0, n = arr.length;
    while (i < n) {
      var v = arr[i], j = i + 1;
      while (j < n && arr[j] === v) j++;
      out.push((j - i) + ':' + v);
      i = j;
    }
    return out.join(',');
  }
  function rleDecode(str, out) {
    var parts = (str || '').split(','), pos = 0;
    for (var i = 0; i < parts.length; i++) {
      var kv = parts[i].split(':');
      var cnt = parseInt(kv[0], 10) | 0, v = parseInt(kv[1], 10) | 0;
      for (var k = 0; k < cnt && pos < out.length; k++) out[pos++] = v;
    }
  }
  SIM.serialize = function (st) {
    var civs = st.civs.map(function (c) {
      return {
        id: c.id, n: c.name, sp: c.species, pid: c.planetId, pop: Math.round(c.pop), tech: +c.tech.toFixed(4),
        st: c.stage, born: Math.round(c.born), alive: c.alive, rel: c.relation, col: c.color,
        ci: c.cities.map(function (x) { return [ +x.lat.toFixed(3), +x.lon.toFixed(3), +x.size.toFixed(2) ]; }),
        hl: [+c.homeLat.toFixed(3), +c.homeLon.toFixed(3)], ll: Math.round(c.lastLaunch), pa: c.parent || 0, mi: c.mine ? 1 : 0,
        en: c.earthNation ? 1 : 0
      };
    });
    var ships = st.ships.slice(0, 40).map(function (s) {
      return { i: s.civId, f: s.from, t: s.to, tt: +s.t.toFixed(2), d: +s.dur.toFixed(2), m: s.mode, c: s.color, sp: s.species };
    });
    var edits = {};
    st.galaxies.forEach(function (gl) { gl.systems.forEach(function (sy) { sy.planets.forEach(function (p) { if (p.edits && p.edits.length) edits[p.id] = p.edits.slice(-400); }); }); });
    var terr = {};
    for (var tid in (st._terrP || {})) {
      var tp = st._terrP[tid];
      if (tp && tp.terr && tp.terr._land && tp.terr.claimed > 0) terr[tid] = rleEncode(tp.terr.owner);
    }
    return {
      v: 5, seed: st.seed, god: st.godName, time: Math.round(st.time), power: Math.round(st.power),
      idc: st.idc, civs: civs, ships: ships, edits: edits, terr: terr, obj: st.objDone,
      visited: st.visited, wars: st.wars, colonies: st.colonies, kills: st.kills,
      log: st.log.slice(-40), created: st.createdAt,
      ach: st.ach || {}, flags: st.flags || {}
    };
  };

  SIM.applySave = function (st, sv) {
    if (!sv || (sv.v !== 5 && sv.v !== 4)) return st;   // v4(이전 저장)도 그대로 이어서 연다
    try {
      st.godName = sv.god || '';
      st.time = sv.time || 0;
      st.power = sv.power || 50;
      st.idc = Math.max(st.idc, sv.idc || 1);
      st.objDone = sv.obj || {};
      st.ach = sv.ach || {};
      st.flags = sv.flags || {};
      st.visited = sv.visited || {};
      st.wars = sv.wars || 0; st.colonies = sv.colonies || 0;
      st.log = (sv.log || []).slice(-40);
      // 지형 편집
      for (var pid in sv.edits) {
        var ref = st._p[pid];
        if (ref) { ref.p.edits = sv.edits[pid]; ref.p.surf = null; }
      }
      // 기존 초기 문명 제거 후 저장된 문명으로 교체
      st.galaxies.forEach(function (gl) { gl.systems.forEach(function (sy) { sy.planets.forEach(function (p) { p.civs = []; p.surfDirty = true; p.terr = null; }); }); });
      st.civs = [];
      (sv.civs || []).forEach(function (c) {
        var ref = st._p[c.pid]; if (!ref) return;
        var civ = {
          id: c.id, name: c.n, species: c.sp, planetId: c.pid, pop: c.pop, tech: c.tech, stage: c.st,
          born: c.born, alive: c.alive, relation: c.rel || {}, cities: (c.ci || []).map(function (x) { return { lat: x[0], lon: x[1], size: x[2], t: 0 }; }),
          color: c.col, homeLat: c.hl ? c.hl[0] : 0, homeLon: c.hl ? c.hl[1] : 0, lastLaunch: c.ll || 0,
          bless: 0, parent: c.pa || 0, wars: 0, kills: 0, mine: c.mi || 0, earthNation: c.en || 0
        };
        ref.p.civs.push(civ.id);
        st.civs.push(civ);
      });
      st.ships = (sv.ships || []).map(function (s) {
        return { id: st.idc++, civId: s.i, from: s.f, to: s.t, t: s.tt, dur: s.d, mode: s.m, color: s.c, species: s.sp };
      });
      SIM.reindexCivs(st);
      st.galaxies.forEach(function (gl) { gl.systems.forEach(function (sy) { sy.planets.forEach(function (p) { p.edits = p.edits || []; }); }); });
      // 저장된 영토 복원
      st._terrP = {};
      for (var tpid in (sv.terr || {})) {
        var tref = st._p[tpid]; if (!tref) continue;
        var p2 = tref.p;
        var T = terrOf(p2);
        T.owner = new Int16Array(TW * TH);
        rleDecode(sv.terr[tpid], T.owner);
        T._land = null; T.borders = null; T.borders2 = null; T.version++;
        st._terrP[p2.id] = p2;
      }
      st.surfDirty = true; st.stageDirty = true; st.logDirty = true;
    } catch (e) { }
    return st;
  };

  g.SIM = SIM;
})(window);
