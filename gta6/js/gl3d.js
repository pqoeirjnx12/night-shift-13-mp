/* 바이스 6 : 레오니다 — WebGL 3D 렌더러 (외부 라이브러리 없이 raw WebGL) */
(function () {
  const VC6 = window.VC6;
  const U = VC6.U;
  const City = VC6.City;
  const VTYPES = VC6.VTYPE;
  const R3 = (VC6.Renderer3D = { kind: '3d' });
  let gl = null, canvas = null, CW = 0, CH = 0, scale = 1;
  let progs = {}, cityBuf, cityCount = 0, dynBuf, dynOff = {}, skyBuf, waterBuf, glowBuf, signBuf;
  let glowTex, ringTex, signTex = {}, labelTex = {}, texList = [];
  let curSignTex = null;
  let boosted = false;
  const M = {};

  // ================= 행렬 (column-major) =================
  function m4id() { return new Float32Array([1, 0, 0, 0, 0, 1, 0, 0, 0, 0, 1, 0, 0, 0, 0, 1]); }
  function m4mul(a, b) {
    const o = new Float32Array(16);
    for (let c = 0; c < 4; c++) for (let r = 0; r < 4; r++) {
      o[c * 4 + r] = a[r] * b[c * 4] + a[4 + r] * b[c * 4 + 1] + a[8 + r] * b[c * 4 + 2] + a[12 + r] * b[c * 4 + 3];
    }
    return o;
  }
  function m4persp(fovy, aspect, near, far) {
    const f = 1 / Math.tan(fovy / 2), o = new Float32Array(16);
    o[0] = f / aspect; o[5] = f; o[10] = (far + near) / (near - far); o[11] = -1; o[14] = (2 * far * near) / (near - far);
    return o;
  }
  function m4look(eye, at, up) {
    const zx = eye[0] - at[0], zy = eye[1] - at[1], zz = eye[2] - at[2];
    let l = Math.hypot(zx, zy, zz) || 1; const z0 = zx / l, z1 = zy / l, z2 = zz / l;
    let x0 = up[1] * z2 - up[2] * z1, x1 = up[2] * z0 - up[0] * z2, x2 = up[0] * z1 - up[1] * z0;
    l = Math.hypot(x0, x1, x2) || 1; x0 /= l; x1 /= l; x2 /= l;
    const y0 = z1 * x2 - z2 * x1, y1 = z2 * x0 - z0 * x2, y2 = z0 * x1 - z1 * x0;
    return new Float32Array([
      x0, y0, z0, 0, x1, y1, z1, 0, x2, y2, z2, 0,
      -(x0 * eye[0] + x1 * eye[1] + x2 * eye[2]), -(y0 * eye[0] + y1 * eye[1] + y2 * eye[2]), -(z0 * eye[0] + z1 * eye[1] + z2 * eye[2]), 1
    ]);
  }
  function m4trans(x, y, z, ry) {
    const c = Math.cos(ry || 0), s = Math.sin(ry || 0);
    return new Float32Array([c, 0, -s, 0, 0, 1, 0, 0, s, 0, c, 0, x, y, z, 1]);
  }
  function m4transS(x, y, z, ry, sx, sy, sz) {
    const c = Math.cos(ry || 0) * sx, s = Math.sin(ry || 0) * sx;
    return new Float32Array([c, 0, -s, 0, 0, sy, 0, 0, s, 0, c, 0, x, y, z, 1]);
  }

  // ================= 셰이더 =================
  function compile(type, src) {
    const sh = gl.createShader(type);
    gl.shaderSource(sh, src); gl.compileShader(sh);
    if (!gl.getShaderParameter(sh, gl.COMPILE_STATUS)) throw new Error('shader: ' + gl.getShaderInfoLog(sh));
    return sh;
  }
  function program(vs, fs, attribs, uniforms) {
    const p = gl.createProgram();
    gl.attachShader(p, compile(gl.VERTEX_SHADER, vs));
    gl.attachShader(p, compile(gl.FRAGMENT_SHADER, fs));
    gl.linkProgram(p);
    if (!gl.getProgramParameter(p, gl.LINK_STATUS)) throw new Error('link: ' + gl.getProgramInfoLog(p));
    const o = { p, a: {}, u: {} };
    for (const a of attribs) o.a[a] = gl.getAttribLocation(p, a);
    for (const u of uniforms) o.u[u] = gl.getUniformLocation(p, u);
    return o;
  }

  const VS_MAIN = `
    attribute vec3 aPos; attribute vec3 aNrm; attribute vec3 aCol; attribute float aEmis; attribute float aPaint;
    uniform mat4 uProj, uView, uModel; uniform vec3 uCam;
    varying vec3 vCol; varying float vFog;
    uniform vec3 uAmbient, uSunCol, uLightDir, uFogCol, uTint;
    uniform float uGlow, uSunInt, uFogNear, uFogFar;
    void main(){
      vec4 wp = uModel * vec4(aPos, 1.0);
      vec3 n = normalize(mat3(uModel[0].xyz, uModel[1].xyz, uModel[2].xyz) * aNrm);
      vec3 base = mix(aCol, uTint, aPaint);
      float ndl = max(dot(n, uLightDir), 0.0);
      vec3 lit = base * (uAmbient + uSunCol * uSunInt * ndl);
      float em = clamp(aEmis * uGlow, 0.0, 1.0);
      vec3 emc = base * 1.3;
      vec3 col = mix(lit, emc, em);
      float d = length(wp.xyz - uCam);
      vFog = clamp((d - uFogNear) / (uFogFar - uFogNear), 0.0, 1.0);
      vCol = col;
      gl_Position = uProj * uView * wp;
    }`;
  const FS_MAIN = `
    precision mediump float;
    varying vec3 vCol; varying float vFog; uniform vec3 uFogCol;
    void main(){ gl_FragColor = vec4(mix(vCol, uFogCol, vFog * 0.95), 1.0); }`;

  const VS_SKY = `
    attribute vec2 aP; varying vec2 vN;
    void main(){ vN = aP; gl_Position = vec4(aP, 0.0, 1.0); }`;
  const FS_SKY = `
    precision highp float;
    varying vec2 vN;
    uniform vec3 uFwd, uRight, uUp, uTop, uHorizon, uSunCol, uSunDir, uFogCol, uGlowH;
    uniform float uTan, uAspect, uSunVis, uNight, uTime;
    float hash(vec3 p){ return fract(sin(dot(p, vec3(12.9898, 78.233, 37.719))) * 43758.5453); }
    void main(){
      vec3 dir = normalize(uFwd + uRight * (vN.x * uAspect * uTan) + uUp * (vN.y * uTan));
      float h = dir.y;
      vec3 col = mix(uHorizon, uTop, pow(clamp(h * 1.35 + 0.04, 0.0, 1.0), 0.55));
      if (h < 0.0) col = mix(uHorizon, uFogCol, clamp(-h * 5.0, 0.0, 1.0));
      float sd = max(dot(dir, uSunDir), 0.0);
      col += uSunCol * (pow(sd, 650.0) * 4.2 + pow(sd, 28.0) * 0.42 + pow(sd, 5.0) * 0.14) * uSunVis;
      col += uGlowH * exp(-abs(h) * 14.0);
      if (uNight > 0.02) {
        vec3 sp = floor(dir * 210.0);
        float n = hash(sp);
        float star = step(0.9972, n) * smoothstep(0.0, 0.3, h) * uNight;
        float tw = 0.65 + 0.35 * sin(uTime * 3.0 + n * 90.0);
        col += vec3(0.9, 0.95, 1.0) * star * tw * 0.9;
      }
      // 옅은 수평 구름 띠
      float band = sin(dir.x * 6.0 + uTime * 0.01) * sin(dir.z * 4.0 - h * 22.0);
      col += uHorizon * 0.06 * smoothstep(0.55, 1.0, band) * smoothstep(0.02, 0.2, h) * (1.0 - smoothstep(0.25, 0.55, h));
      gl_FragColor = vec4(col, 1.0);
    }`;

  const VS_WATER = `
    attribute vec3 aPos; uniform mat4 uProj, uView;
    varying vec2 vXZ;
    void main(){ vec4 wp = vec4(aPos, 1.0); vXZ = aPos.xz; gl_Position = uProj * uView * wp; }`;
  const FS_WATER = `
    precision mediump float;
    varying vec2 vXZ;
    uniform float uTime, uNight, uFogNear, uFogFar; uniform vec3 uFogCol, uCam;
    void main(){
      float x = vXZ.x, z = vXZ.y;
      float shore = smoothstep(114.0, 165.0, x);
      vec3 shallow = vec3(0.06, 0.68, 0.74);
      vec3 deep = vec3(0.015, 0.14, 0.44);
      vec3 col = mix(shallow, deep, shore);
      float w1 = sin(x * 0.27 + uTime * 1.5 + sin(z * 0.16 + uTime * 0.7) * 2.0);
      float w2 = sin(z * 0.8 + x * 0.22 + uTime * 2.2);
      col += vec3(0.05, 0.09, 0.11) * (w1 * 0.5 + w2 * 0.28);
      float sp = pow(max(sin(x * 1.15 + uTime * 2.6) * sin(z * 0.9 - uTime * 1.7), 0.0), 8.0);
      col += vec3(1.0, 0.93, 0.82) * sp * (1.0 - uNight * 0.75) * (0.35 + shore * 0.65);
      float foamBand = 1.0 - smoothstep(114.0, 123.0, x);
      float foam = smoothstep(0.52, 0.93, sin(x * 1.25 - uTime * 2.4 + sin(z * 0.33 + uTime * 0.35) * 2.2)) * foamBand;
      col = mix(col, vec3(0.96, 0.98, 1.0), foam * 0.88);
      // 노을 반사
      col += vec3(0.95, 0.45, 0.35) * (1.0 - shore) * (0.12 + uNight * 0.08) * (0.5 + 0.5 * w1);
      col *= mix(1.0, 0.55, uNight);
      col += vec3(0.2, 0.07, 0.3) * uNight * 0.18;
      float dist = length(vec3(x, -0.35, z) - uCam);
      float fog = clamp((dist - uFogNear) / (uFogFar - uFogNear), 0.0, 1.0);
      col = mix(col, uFogCol, fog * 0.92);
      gl_FragColor = vec4(col, 1.0);
    }`;

  const VS_BILL = `
    attribute vec3 aPos; attribute vec2 aUV; attribute vec4 aCol;
    uniform mat4 uProj, uView;
    varying vec2 vUV; varying vec4 vCol;
    void main(){ vUV = aUV; vCol = aCol; gl_Position = uProj * uView * vec4(aPos, 1.0); }`;
  const FS_BILL = `
    precision mediump float;
    varying vec2 vUV; varying vec4 vCol; uniform sampler2D uTex;
    void main(){ vec4 t = texture2D(uTex, vUV); gl_FragColor = vec4(t.rgb * vCol.rgb, t.a * vCol.a); }`;

  const VS_SIGN = `
    attribute vec3 aPos; attribute vec2 aUV; varying vec2 vUV; varying float vD;
    uniform mat4 uProj, uView; uniform vec3 uCam;
    void main(){ vUV = aUV; vec4 wp = vec4(aPos, 1.0); vD = length(aPos - uCam); gl_Position = uProj * uView * wp; }`;
  const FS_SIGN = `
    precision mediump float;
    varying vec2 vUV; varying float vD; uniform sampler2D uTex; uniform float uAlpha, uFogNear, uFogFar, uGlow;
    void main(){
      vec4 t = texture2D(uTex, vUV);
      float fog = clamp((vD - uFogNear) / (uFogFar - uFogNear), 0.0, 1.0);
      gl_FragColor = vec4(t.rgb * (0.55 + 0.55 * uGlow), t.a * uAlpha * (1.0 - fog * 0.75));
    }`;

  // ================= 지오메트리 빌더 =================
  function Geo() { this.v = []; }
  Geo.prototype.vert = function (x, y, z, nx, ny, nz, c, emis, paint) {
    this.v.push(x, y, z, nx, ny, nz, c[0], c[1], c[2], emis || 0, paint || 0);
  };
  // 평면 쿼드 (a,b,c,d 반시계, normal n)
  Geo.prototype.quad = function (a, b, c, d, n, col, emis, paint) {
    const v = this.v;
    const push = (p, u) => { v.push(p[0], p[1], p[2], n[0], n[1], n[2], col[0], col[1], col[2], emis || 0, paint || 0); };
    push(a); push(b); push(c);
    push(a); push(c); push(d);
  };
  Geo.prototype.box = function (x0, x1, y0, y1, z0, z1, col, emis, paint) {
    emis = emis || 0; paint = paint || 0;
    // +y
    this.quad([x0, y1, z0], [x0, y1, z1], [x1, y1, z1], [x1, y1, z0], [0, 1, 0], col, emis, paint);
    // -y
    this.quad([x0, y0, z0], [x1, y0, z0], [x1, y0, z1], [x0, y0, z1], [0, -1, 0], col, emis, paint);
    // +x
    this.quad([x1, y0, z0], [x1, y1, z0], [x1, y1, z1], [x1, y0, z1], [1, 0, 0], col, emis, paint);
    // -x
    this.quad([x0, y0, z0], [x0, y0, z1], [x0, y1, z1], [x0, y1, z0], [-1, 0, 0], col, emis, paint);
    // +z
    this.quad([x0, y0, z1], [x1, y0, z1], [x1, y1, z1], [x0, y1, z1], [0, 0, 1], col, emis, paint);
    // -z
    this.quad([x0, y0, z0], [x0, y1, z0], [x1, y1, z0], [x1, y0, z0], [0, 0, -1], col, emis, paint);
  };
  // yaw 회전 박스 (중심 cx,cz)
  Geo.prototype.boxRot = function (cx, cy, cz, sx, sy, sz, yaw, col, emis, paint) {
    const c = Math.cos(yaw), s = Math.sin(yaw);
    const P = (lx, ly, lz) => [cx + lx * c - lz * s, cy + ly, cz + lx * s + lz * c];
    const hx = sx / 2, hy = sy / 2, hz = sz / 2;
    const p000 = P(-hx, -hy, -hz), p100 = P(hx, -hy, -hz), p010 = P(-hx, hy, -hz), p110 = P(hx, hy, -hz);
    const p001 = P(-hx, -hy, hz), p101 = P(hx, -hy, hz), p011 = P(-hx, hy, hz), p111 = P(hx, hy, hz);
    const N = (nx, ny, nz) => [nx * c - nz * s, ny, nx * s + nz * c];
    emis = emis || 0; paint = paint || 0;
    this.quad(p010, p011, p111, p110, N(0, 1, 0), col, emis, paint);
    this.quad(p000, p100, p101, p001, N(0, -1, 0), col, emis, paint);
    this.quad(p100, p110, p111, p101, N(1, 0, 0), col, emis, paint);
    this.quad(p000, p001, p011, p010, N(-1, 0, 0), col, emis, paint);
    this.quad(p001, p101, p111, p011, N(0, 0, 1), col, emis, paint);
    this.quad(p000, p010, p110, p100, N(0, 0, -1), col, emis, paint);
  };

  // ================= 정적 도시 메시 =================
  function buildCity() {
    const g = new Geo();
    const RX = City.RX, RZ = City.RZ;
    const groundC = [0.13, 0.15, 0.16], roadC = [0.11, 0.11, 0.145], walkC = [0.42, 0.42, 0.47], lotC = [0.21, 0.22, 0.27];
    const sandC = [0.83, 0.73, 0.52], wetC = [0.66, 0.56, 0.41], grassC = [0.14, 0.42, 0.2], lineC = [0.95, 0.8, 0.2], whiteC = [0.82, 0.82, 0.85];
    const harborC = [0.3, 0.31, 0.35], woodC = [0.42, 0.28, 0.17], woodD = [0.24, 0.15, 0.09];
    // 지면
    g.quad([-230, 0, -230], [-230, 0, 230], [City.SAND_X0, 0, 230], [City.SAND_X0, 0, -230], [0, 1, 0], groundC, 0);
    // 모래사장
    g.quad([City.SAND_X0, 0.012, -230], [City.SAND_X0, 0.012, 230], [City.OCEAN_X, 0.012, 230], [City.OCEAN_X, 0.012, -230], [0, 1, 0], sandC, 0);
    g.quad([110, 0.02, -230], [110, 0.02, 230], [City.OCEAN_X, 0.02, 230], [City.OCEAN_X, 0.02, -230], [0, 1, 0], wetC, 0);
    // 도로
    for (const rx of RX) {
      const z0 = -132, z1 = 132;
      g.quad([rx - 6, 0.03, z0], [rx - 6, 0.03, z1], [rx + 6, 0.03, z1], [rx + 6, 0.03, z0], [0, 1, 0], roadC, 0);
    }
    for (const rz of RZ) {
      g.quad([-156, 0.03, rz - 6], [-156, 0.03, rz + 6], [96, 0.03, rz + 6], [96, 0.03, rz - 6], [0, 1, 0], roadC, 0);
    }
    // 항구 콘크리트
    g.quad([-160, 0.028, 126], [-160, 0.028, 182], [62, 0.028, 182], [62, 0.028, 126], [0, 1, 0], harborC, 0);
    g.quad([-160, 0.03, 120.5], [-160, 0.03, 127.5], [60, 0.03, 127.5], [60, 0.03, 120.5], [0, 1, 0], roadC, 0);
    // 중앙선 (점선)
    for (const rx of RX) {
      for (let z = -126; z < 126; z += 6) {
        if (RZ.some((rz) => Math.abs(z - rz) < 9)) continue;
        g.quad([rx - 0.13, 0.045, z], [rx - 0.13, 0.045, z + 2.6], [rx + 0.13, 0.045, z + 2.6], [rx + 0.13, 0.045, z], [0, 1, 0], lineC, 0.3);
      }
    }
    for (const rz of RZ) {
      for (let x = -150; x < 90; x += 6) {
        if (RX.some((rx) => Math.abs(x - rx) < 9)) continue;
        g.quad([x, 0.045, rz - 0.13], [x, 0.045, rz + 0.13], [x + 2.6, 0.045, rz + 0.13], [x + 2.6, 0.045, rz - 0.13], [0, 1, 0], lineC, 0.3);
      }
    }
    // 블록: 인도 + 로트 + 횡단보도
    for (let i = 0; i < RX.length - 1; i++) {
      for (let j = 0; j < RZ.length - 1; j++) {
        const o = City.outer(i, j), l = City.lot(i, j);
        const y = 0.06;
        g.quad([o.x0, y, o.z0], [o.x0, y, o.z1], [o.x1, y, o.z1], [o.x1, y, o.z0], [0, 1, 0], walkC, 0);
        const isPark = i === 4 && j === 2;
        if (isPark) {
          g.quad([l.x0, y + 0.01, l.z0], [l.x0, y + 0.01, l.z1], [l.x1, y + 0.01, l.z1], [l.x1, y + 0.01, l.z0], [0, 1, 0], grassC, 0);
          const cx = (l.x0 + l.x1) / 2, cz = (l.z0 + l.z1) / 2, pathC = [0.6, 0.55, 0.47];
          g.quad([l.x0, y + 0.02, cz - 1.3], [l.x0, y + 0.02, cz + 1.3], [l.x1, y + 0.02, cz + 1.3], [l.x1, y + 0.02, cz - 1.3], [0, 1, 0], pathC, 0);
          g.quad([cx - 1.3, y + 0.02, l.z0], [cx - 1.3, y + 0.02, l.z1], [cx + 1.3, y + 0.02, l.z1], [cx + 1.3, y + 0.02, l.z0], [0, 1, 0], pathC, 0);
        } else {
          g.quad([l.x0, y + 0.005, l.z0], [l.x0, y + 0.005, l.z1], [l.x1, y + 0.005, l.z1], [l.x1, y + 0.005, l.z0], [0, 1, 0], lotC, 0);
        }
      }
    }
    // 횡단보도
    for (const it of City.intersections) {
      const x = it.x, z = it.z;
      for (let k = 0; k < 5; k++) {
        const o = -4.6 + k * 2.0;
        g.quad([x + o, 0.05, z - 9.6], [x + o, 0.05, z - 7.7], [x + o + 0.95, 0.05, z - 7.7], [x + o + 0.95, 0.05, z - 9.6], [0, 1, 0], whiteC, 0.12);
        g.quad([x + o, 0.05, z + 7.7], [x + o, 0.05, z + 9.6], [x + o + 0.95, 0.05, z + 9.6], [x + o + 0.95, 0.05, z + 7.7], [0, 1, 0], whiteC, 0.12);
        g.quad([x - 9.6, 0.05, z + o], [x - 9.6, 0.05, z + o + 0.95], [x - 7.7, 0.05, z + o + 0.95], [x - 7.7, 0.05, z + o], [0, 1, 0], whiteC, 0.12);
        g.quad([x + 7.7, 0.05, z + o], [x + 7.7, 0.05, z + o + 0.95], [x + 9.6, 0.05, z + o + 0.95], [x + 9.6, 0.05, z + o], [0, 1, 0], whiteC, 0.12);
      }
    }

    // ---- 건물 ----
    for (const b of City.buildings) buildBuildingGeo(g, b);

    // ---- 부두(피어) ----
    const P = City.PIER, dy = P.deckY;
    g.box(P.x0, P.x1, dy - 0.35, dy, P.z0, P.z1, woodC, 0);
    for (let x = P.x0 + 1; x < P.x1; x += 1.6) {
      g.quad([x, dy + 0.012, P.z0 + 0.3], [x, dy + 0.012, P.z1 - 0.3], [x + 0.1, dy + 0.012, P.z1 - 0.3], [x + 0.1, dy + 0.012, P.z0 + 0.3], [0, 1, 0], woodD, 0);
    }
    for (let x = P.x0 + 2; x <= P.x1; x += 4.5) {
      g.box(x - 0.09, x + 0.09, dy, dy + 1.1, P.z0 + 0.05, P.z0 + 0.23, woodD, 0);
      g.box(x - 0.09, x + 0.09, dy, dy + 1.1, P.z1 - 0.23, P.z1 - 0.05, woodD, 0);
    }
    g.box(P.x0, P.x1, dy + 1.05, dy + 1.16, P.z0 + 0.03, P.z0 + 0.19, woodD, 0);
    g.box(P.x0, P.x1, dy + 1.05, dy + 1.16, P.z1 - 0.19, P.z1 - 0.03, woodD, 0);
    g.box(116.5, 120.5, dy, dy + 3.4, 97.2, 102.8, [0.92, 0.6, 0.72], 0);
    g.box(116.2, 120.8, dy + 3.4, dy + 3.8, 96.9, 103.1, [1, 0.35, 0.68], 0.35);
    g.box(180, 189.5, dy, dy + 5.6, 97.6, 102.6, [0.9, 0.78, 0.8], 0);
    g.box(179.4, 190, dy + 5.6, dy + 6.1, 97.1, 103.1, [1, 0.35, 0.68], 0.4);
    // PIER BAR 간판용 표기 (City.signs에 동적 추가는 하지 않고 여기 그림판만)

    // ---- 구조대 부스 ----
    for (const h of City.huts) {
      for (const [sx, sz] of [[-1.1, -1.1], [1.1, -1.1], [-1.1, 1.1], [1.1, 1.1]]) g.box(h.x + sx - 0.09, h.x + sx + 0.09, 0, 2.4, h.z + sz - 0.09, h.z + sz + 0.09, whiteC, 0);
      g.box(h.x - 1.45, h.x + 1.45, 2.4, 4.7, h.z - 1.45, h.z + 1.45, h.color, 0.05);
      g.box(h.x - 1.75, h.x + 1.75, 4.7, 5.0, h.z - 1.75, h.z + 1.75, [0.95, 0.95, 0.95], 0);
      g.box(h.x - 0.9, h.x + 0.9, 5.0, 5.5, h.z - 0.9, h.z + 0.9, h.color, 0.1);
      g.box(h.x + 1.46, h.x + 1.5, 3.1, 4.3, h.z - 0.8, h.z + 0.8, [0.08, 0.1, 0.14], 0);
    }
    // ---- 파라솔 ----
    for (const u of City.umbrellas) {
      g.box(u.x - 0.05, u.x + 0.05, 0, 2.0, u.z - 0.05, u.z + 0.05, [0.9, 0.9, 0.9], 0);
      const y = 2.0, r = 1.7;
      g.quad([u.x - r, y, u.z], [u.x, y, u.z - r], [u.x + r, y, u.z], [u.x, y, u.z + r], [0, 1, 0], u.color, 0.08);
      g.quad([u.x, y - 0.45, u.z], [u.x + r * 0.55, y - 0.05, u.z - r * 0.55], [u.x, y, u.z], [u.x - r * 0.55, y - 0.05, u.z + r * 0.55], [0, 1, 0], u.color, 0.08);
    }
    // ---- 분수대 / 벤치 ----
    if (City.fountain) {
      const f = City.fountain;
      g.box(f.x - 2.1, f.x + 2.1, 0, 0.85, f.z - 2.1, f.z + 2.1, [0.78, 0.76, 0.8], 0);
      g.quad([f.x - 1.7, 0.88, f.z - 1.7], [f.x - 1.7, 0.88, f.z + 1.7], [f.x + 1.7, 0.88, f.z + 1.7], [f.x + 1.7, 0.88, f.z - 1.7], [0, 1, 0], [0.3, 0.8, 0.95], 0.75);
      g.box(f.x - 0.35, f.x + 0.35, 0.85, 3.4, f.z - 0.35, f.z + 0.35, [0.82, 0.8, 0.86], 0);
      g.box(f.x - 0.9, f.x + 0.9, 3.4, 3.75, f.z - 0.9, f.z + 0.9, [0.82, 0.8, 0.86], 0);
    }
    for (const bn of City.benches) g.boxRot(bn.x, 0.24, bn.z, 2.0, 0.48, 0.62, bn.yaw, [0.4, 0.26, 0.16], 0);

    // ---- 컨테이너 / 크레인 ----
    for (const c of City.containerStacks) g.box(c.x - c.w / 2, c.x + c.w / 2, c.y - c.h / 2, c.y + c.h / 2, c.z - c.d / 2, c.z + c.d / 2, c.color, 0.06);
    if (City.crane) {
      const cr = City.crane;
      g.box(cr.x - 1.2, cr.x + 1.2, 0, cr.h, cr.z - 1.2, cr.z + 1.2, [1, 0.42, 0.12], 0.12);
      g.box(cr.x - 1.6, cr.x + 1.6, cr.h - 1.6, cr.h + 0.4, cr.z - 1.6, cr.z + 1.6, [1, 0.42, 0.12], 0.12);
      g.box(cr.x - cr.jib, cr.x + 3, cr.h + 0.4, cr.h + 1.5, cr.z - 0.7, cr.z + 0.7, [1, 0.5, 0.15], 0.12);
      g.box(cr.x - cr.jib - 4, cr.x - cr.jib, cr.h - 3.2, cr.h + 0.4, cr.z - 0.5, cr.z + 0.5, [0.8, 0.34, 0.1], 0.05);
      g.box(cr.x - 2.4, cr.x - 0.6, cr.h - 3.4, cr.h - 0.6, cr.z + 1.2, cr.z + 3.2, [0.15, 0.17, 0.22], 0.1);
    }

    // ---- 야자수 ----
    const allPalms = City.palms.concat(City.parkPalms || []);
    const trunkC = [0.42, 0.3, 0.2], leafA = [0.1, 0.52, 0.22], leafB = [0.16, 0.66, 0.28];
    for (const p of allPalms) {
      const h = p.h, lean = Math.sin(p.phase) * 0.9;
      const seg = 4;
      for (let k = 0; k < seg; k++) {
        const t0 = k / seg, t1 = (k + 1) / seg;
        const cx0 = p.x + lean * t0 * t0, cx1 = p.x + lean * t1 * t1;
        const w = 0.26 - k * 0.035;
        g.boxRot((cx0 + cx1) / 2, h * (t0 + t1) / 2, p.z, w * 2, h / seg + 0.05, w * 2, 0, trunkC, 0);
      }
      const tx = p.x + lean, ty = h;
      for (let k = 0; k < 6; k++) {
        const a = (k / 6) * Math.PI * 2 + p.phase;
        const len = 3.1 + (k % 2) * 0.5;
        const dx = Math.cos(a), dz = Math.sin(a);
        const px = -dz, pz = dx;
        const w0 = 0.55, w1 = 0.22;
        const mid = [tx + dx * len * 0.5, ty + 0.9, p.z + dz * len * 0.5];
        const tip = [tx + dx * len, ty - 0.35, p.z + dz * len];
        const col = k % 2 ? leafB : leafA;
        // 윗면 두장 (휘어지는 잎)
        g.quad([tx + px * w0, ty, p.z + pz * w0], [tx - px * w0, ty, p.z - pz * w0], [mid[0] - px * 0.45, mid[1], mid[2] - pz * 0.45], [mid[0] + px * 0.45, mid[1], mid[2] + pz * 0.45], [0, 1, 0], col, 0);
        g.quad([mid[0] - px * 0.45, mid[1], mid[2] - pz * 0.45], [mid[0] + px * 0.45, mid[1], mid[2] + pz * 0.45], [tip[0] - px * w1, tip[1], tip[2] - pz * w1], [tip[0] + px * w1, tip[1], tip[2] + pz * w1], [0, 1, 0], col, 0);
        // 아랫면(뒤집힘 방지용)
        g.quad([tx - px * w0, ty - 0.04, p.z - pz * w0], [tx + px * w0, ty - 0.04, p.z + pz * w0], [mid[0] + px * 0.45, mid[1] - 0.04, mid[2] + pz * 0.45], [mid[0] - px * 0.45, mid[1] - 0.04, mid[2] - pz * 0.45], [0, -1, 0], leafA, 0);
      }
    }

    // ---- 가로등 기둥/등 ----
    const poleC = [0.16, 0.17, 0.2], bulbC = [1.0, 0.92, 0.72];
    for (const lp of City.lamps) {
      const baseY = lp.deck ? City.PIER.deckY : 0;
      const h = lp.y;
      g.box(lp.x - 0.09, lp.x + 0.09, baseY, baseY + h, lp.z - 0.09, lp.z + 0.09, poleC, 0);
      let bx = lp.x, bz = lp.z;
      if (lp.side) { bx = lp.x + lp.side * 1.5; g.box(Math.min(lp.x, bx), Math.max(lp.x, bx), baseY + h - 0.12, baseY + h, lp.z - 0.07, lp.z + 0.07, poleC, 0); }
      if (lp.dirZ) { bz = lp.z + lp.dirZ * 1.5; g.box(lp.x - 0.07, lp.x + 0.07, baseY + h - 0.12, baseY + h, Math.min(lp.z, bz), Math.max(lp.z, bz), poleC, 0); }
      lp.bx = bx; lp.bz = bz; lp.by = baseY + h - 0.15;
      g.box(bx - 0.3, bx + 0.3, lp.by - 0.16, lp.by, bz - 0.3, bz + 0.3, bulbC, 1);
    }

    // ---- 교통 신호등 기둥 ----
    const sigPole = [0.15, 0.15, 0.19];
    City.signalPosts = [];
    for (const it of City.intersections) {
      const corners = [[7.4, 7.4, 'z'], [-7.4, -7.4, 'z'], [-7.4, 7.4, 'x'], [7.4, -7.4, 'x']];
      for (const [dx, dz, axis] of corners) {
        const px = it.x + dx, pz = it.z + dz;
        g.box(px - 0.08, px + 0.08, 0, 4.7, pz - 0.08, pz + 0.08, sigPole, 0);
        g.box(px - 0.26, px + 0.26, 4.7, 6.0, pz - 0.26, pz + 0.26, [0.05, 0.05, 0.07], 0);
        City.signalPosts.push({ x: px, z: pz, axis, ix: it.ix, iz: it.iz });
      }
    }

    // ---- 사인 기둥 ----
    for (const sg of City.signs) {
      if (sg.text === 'VICE BEACH' || sg.text === 'OCEAN DRIVE' || sg.text === 'VICE PIER' || sg.text === 'PORT LEONIDA') {
        const n = { x: Math.cos(sg.yaw), z: Math.sin(sg.yaw) };
        const rx = n.z, rz = -n.x;
        for (const sgn of [-1, 1]) {
          const px = sg.x + rx * (sg.w / 2 - 0.4) * sgn, pz = sg.z + rz * (sg.w / 2 - 0.4) * sgn;
          const baseY = sg.text === 'VICE PIER' ? City.PIER.deckY : 0;
          g.box(px - 0.16, px + 0.16, baseY, sg.y + sg.h / 2, pz - 0.16, pz + 0.16, sigPole, 0);
        }
      }
    }

    return g;
  }

  function buildBuildingGeo(g, b) {
    const base = b.base, accent = b.accent;
    const top = [base[0] * 0.85, base[1] * 0.85, base[2] * 0.85];
    g.box(b.x0, b.x1, 0, b.h, b.z0, b.z1, base, 0);
    // 상자 옥상
    g.box(b.x0 + 0.15, b.x1 - 0.15, b.h, b.h + 0.35, b.z0 + 0.15, b.z1 - 0.15, top, 0);
    const tiers = b.tiers || [];
    for (const t of tiers) g.box(t.x0, t.x1, t.y0, t.y1, t.z0, t.z1, base, 0);

    const towerTop = tiers.length ? tiers[tiers.length - 1].y1 : b.h;
    if (b.kind === 'tower') {
      const cx = (b.x0 + b.x1) / 2, cz = (b.z0 + b.z1) / 2;
      g.box(cx - 0.18, cx + 0.18, towerTop, towerTop + 8, cz - 0.18, cz + 0.18, [0.6, 0.62, 0.7], 0);
      g.box(cx - 0.32, cx + 0.32, towerTop + 8, towerTop + 8.5, cz - 0.32, cz + 0.32, [1, 0.15, 0.15], 1);
      g.box(cx - 1.5, cx + 1.5, towerTop, towerTop + 1.6, cz - 1.5, cz + 1.5, top, 0);
    } else if (b.kind !== 'warehouse') {
      // 옥상 AC 유닛
      const cx = (b.x0 + b.x1) / 2, cz = (b.z0 + b.z1) / 2;
      g.box(cx - 3, cx - 1, b.h + 0.35, b.h + 1.3, cz - 2, cz - 0.4, [0.5, 0.52, 0.56], 0);
      g.box(cx + 1.4, cx + 2.6, b.h + 0.35, b.h + 1.1, cz + 0.6, cz + 2.2, [0.5, 0.52, 0.56], 0);
    }

    // ---- 창문 (발광) ----
    const floorH = 3.2;
    const floors = Math.floor((b.h - 1.2) / floorH);
    const warm = [1.0, 0.85, 0.55], cool = [0.55, 0.9, 1.0], pink = [1.0, 0.5, 0.78];
    const litP = b.kind === 'tower' ? 0.5 : b.kind === 'warehouse' ? 0.18 : 0.46;
    const seed = (b.x0 * 13.7 + b.z1 * 7.3 + b.h) | 0;
    const rnd = U.rng(seed);
    const faces = [
      { nx: 1, nz: 0, a: 'z', len: b.z1 - b.z0, fixed: b.x1, o0: b.z0 },
      { nx: -1, nz: 0, a: 'z', len: b.z1 - b.z0, fixed: b.x0, o0: b.z0 },
      { nx: 0, nz: 1, a: 'x', len: b.x1 - b.x0, fixed: b.z1, o0: b.x0 },
      { nx: 0, nz: -1, a: 'x', len: b.x1 - b.x0, fixed: b.z0, o0: b.x0 }
    ];
    for (const f of faces) {
      const cols = Math.max(2, Math.floor(f.len / 2.7));
      const segW = f.len / cols;
      const wW = Math.min(1.7, segW * 0.62), wH = b.kind === 'warehouse' ? 0.9 : 1.35;
      for (let fl = 0; fl < floors; fl++) {
        const wy = fl * floorH + (fl === 0 ? 1.3 : 1.05);
        if (wy + wH > b.h - 0.5) continue;
        for (let c = 0; c < cols; c++) {
          // 1층은 상점 쇼윈도처럼 더 밝게
          const isGround = fl === 0 && b.kind !== 'tower' && b.kind !== 'warehouse';
          const lit = rnd() < (isGround ? 0.8 : litP);
          if (!lit) continue;
          const rr = rnd();
          const col = rr < 0.62 ? warm : rr < 0.85 ? cool : pink;
          const off = 0.07;
          const u0 = f.o0 + c * segW + (segW - wW) / 2, u1 = u0 + wW;
          const em = isGround ? 0.95 : 0.8;
          if (f.nx === 1) g.quad([f.fixed + off, wy, u0], [f.fixed + off, wy, u1], [f.fixed + off, wy + wH, u1], [f.fixed + off, wy + wH, u0], [1, 0, 0], col, em);
          else if (f.nx === -1) g.quad([f.fixed - off, wy, u0], [f.fixed - off, wy + wH, u0], [f.fixed - off, wy + wH, u1], [f.fixed - off, wy, u1], [-1, 0, 0], col, em);
          else if (f.nz === 1) g.quad([u0, wy, f.fixed + off], [u1, wy, f.fixed + off], [u1, wy + wH, f.fixed + off], [u0, wy + wH, f.fixed + off], [0, 0, 1], col, em);
          else g.quad([u0, wy, f.fixed - off], [u0, wy + wH, f.fixed - off], [u1, wy + wH, f.fixed - off], [u1, wy, f.fixed - off], [0, 0, -1], col, em);
        }
      }
    }

    // ---- 아르데코 네온 라인 ----
    if (b.artDeco || b.kind === 'club' || b.kind === 'police') {
      const off = 0.12;
      const bands = [[b.h - 0.7, 0.32], [b.h - 1.25, 0.14]];
      if (b.kind !== 'tower') bands.push([3.5, 0.28]);
      for (const [y, th] of bands) {
        if (y <= 0.5) continue;
        const y0 = y, y1 = y + th;
        g.quad([b.x1 + off, y0, b.z0], [b.x1 + off, y0, b.z1], [b.x1 + off, y1, b.z1], [b.x1 + off, y1, b.z0], [1, 0, 0], accent, 1);
        g.quad([b.x0 - off, y0, b.z0], [b.x0 - off, y1, b.z0], [b.x0 - off, y1, b.z1], [b.x0 - off, y0, b.z1], [-1, 0, 0], accent, 1);
        g.quad([b.x0, y0, b.z1 + off], [b.x1, y0, b.z1 + off], [b.x1, y1, b.z1 + off], [b.x0, y1, b.z1 + off], [0, 0, 1], accent, 1);
        g.quad([b.x0, y0, b.z0 - off], [b.x0, y1, b.z0 - off], [b.x1, y1, b.z0 - off], [b.x1, y0, b.z0 - off], [0, 0, -1], accent, 1);
      }
      // 세로 네온 기둥 (모서리)
      for (const [px, pz] of [[b.x0, b.z0], [b.x1, b.z0], [b.x0, b.z1], [b.x1, b.z1]]) {
        g.box(px - 0.16, px + 0.16, 3.5, b.h - 0.7, pz - 0.16, pz + 0.16, accent, 1);
      }
    }
  }

  // ================= 동적 모델 메시 (차량/사람) =================
  function buildDynModels() {
    const all = [];
    let off = 0;
    const add = (name, geo) => { dynOff[name] = { off, count: geo.v.length / 11 }; all.push(...geo.v); off += geo.v.length / 11; };

    const glass = [0.04, 0.07, 0.11], dark = [0.03, 0.03, 0.04], white = [1, 1, 1], head = [1, 0.96, 0.85], tail = [1, 0.12, 0.12], trim = [0.1, 0.1, 0.12];

    function wheels(g, T, wr, wd, allWheel) {
      const r = wr / 2;
      if (allWheel) {
        for (const sx of [-1, 1]) for (const sz of [-1, 1]) g.box(sx * (T.l * 0.31) - wr / 2, sx * (T.l * 0.31) + wr / 2, "0", "0", "0", "0", dark, 0);
        g.v.length -= 6 * 6 * 11;
        for (const sx of [-1, 1]) for (const sz of [-1, 1]) {
          const wx = sx * T.l * 0.31, wz = sz * (T.w / 2 - 0.1);
          g.box(wx - wr / 2, wx + wr / 2, r * 0.0, wr, wz - wd / 2, wz + wd / 2, dark, 0);
        }
      }
    }

    // ---- sedan ----
    let g = new Geo();
    let T = VTYPES.sedan;
    {
      const L = T.l, W = T.w;
      for (const sx of [-1, 1]) for (const sz of [-1, 1]) g.box(sx * L * 0.31 - 0.33, sx * L * 0.31 + 0.33, 0, 0.66, sz * (W / 2 - 0.1) - 0.13, sz * (W / 2 - 0.1) + 0.13, dark, 0);
      g.box(-L / 2, L / 2, 0.36, 0.92, -W / 2, W / 2, white, 0, 1);
      g.box(L * 0.2, L / 2, 0.36, 0.8, -W / 2 * 0.94, W / 2 * 0.94, white, 0, 1);
      g.box(-L * 0.28, L * 0.18, 0.92, 1.32, -W * 0.43, W * 0.43, glass, 0.05);
      g.box(-L * 0.25, L * 0.15, 1.32, 1.37, -W * 0.42, W * 0.42, white, 0, 1);
      g.box(L / 2, L / 2 + 0.06, 0.58, 0.76, -W * 0.4, -W * 0.24, head, 1);
      g.box(L / 2, L / 2 + 0.06, 0.58, 0.76, W * 0.24, W * 0.4, head, 1);
      g.box(-L / 2 - 0.06, -L / 2, 0.62, 0.78, -W * 0.4, -W * 0.24, tail, 1);
      g.box(-L / 2 - 0.06, -L / 2, 0.62, 0.78, W * 0.24, W * 0.4, tail, 1);
      g.box(L / 2, L / 2 + 0.1, 0.28, 0.46, -W / 2, W / 2, trim, 0);
      g.box(-L / 2 - 0.1, -L / 2, 0.28, 0.46, -W / 2, W / 2, trim, 0);
    }
    add('sedan', g);

    // ---- sports ----
    g = new Geo(); T = VTYPES.sports;
    {
      const L = T.l, W = T.w;
      for (const sx of [-1, 1]) for (const sz of [-1, 1]) g.box(sx * L * 0.31 - 0.34, sx * L * 0.31 + 0.34, 0, 0.64, sz * (W / 2 - 0.08) - 0.14, sz * (W / 2 - 0.08) + 0.14, dark, 0);
      g.box(-L / 2, L / 2, 0.3, 0.72, -W / 2, W / 2, white, 0, 1);
      g.box(L * 0.1, L / 2, 0.3, 0.62, -W / 2 * 0.95, W / 2 * 0.95, white, 0, 1);
      g.box(-L * 0.3, L * 0.12, 0.72, 1.03, -W * 0.4, W * 0.4, glass, 0.05);
      g.box(-L * 0.26, L * 0.08, 1.03, 1.07, -W * 0.37, W * 0.37, white, 0, 1);
      g.box(-L / 2 - 0.12, -L / 2 + 0.12, 0.86, 0.92, -W * 0.48, W * 0.48, white, 0, 1);
      g.box(-L / 2 - 0.08, -L / 2, 0.72, 0.88, -W * 0.44, -W * 0.36, white, 0, 1);
      g.box(-L / 2 - 0.08, -L / 2, 0.72, 0.88, W * 0.36, W * 0.44, white, 0, 1);
      g.box(L / 2, L / 2 + 0.05, 0.5, 0.64, -W * 0.42, -W * 0.24, head, 1);
      g.box(L / 2, L / 2 + 0.05, 0.5, 0.64, W * 0.24, W * 0.42, head, 1);
      g.box(-L / 2 - 0.05, -L / 2, 0.56, 0.68, -W * 0.42, -W * 0.22, tail, 1);
      g.box(-L / 2 - 0.05, -L / 2, 0.56, 0.68, W * 0.22, W * 0.42, tail, 1);
    }
    add('sports', g);

    // ---- muscle ----
    g = new Geo(); T = VTYPES.muscle;
    {
      const L = T.l, W = T.w;
      for (const sx of [-1, 1]) for (const sz of [-1, 1]) g.box(sx * L * 0.31 - 0.34, sx * L * 0.31 + 0.34, 0, 0.7, sz * (W / 2 - 0.08) - 0.14, sz * (W / 2 - 0.08) + 0.14, dark, 0);
      g.box(-L / 2, L / 2, 0.36, 0.95, -W / 2, W / 2, white, 0, 1);
      g.box(L * 0.2, L / 2, 0.36, 0.86, -W / 2 * 0.95, W / 2 * 0.95, white, 0, 1);
      g.box(L * 0.2, L * 0.42, 0.86, 1.0, -0.32, 0.32, trim, 0);
      g.box(-L * 0.3, L * 0.16, 0.95, 1.34, -W * 0.43, W * 0.43, glass, 0.05);
      g.box(-L * 0.26, L * 0.12, 1.34, 1.39, -W * 0.4, W * 0.4, white, 0, 1);
      g.box(-L / 2 - 0.12, -L / 2 + 0.1, 0.99, 1.05, -W * 0.48, W * 0.48, white, 0, 1);
      g.box(L / 2, L / 2 + 0.04, 0.62, 0.74, -W * 0.42, -W * 0.24, head, 1);
      g.box(L / 2, L / 2 + 0.04, 0.62, 0.74, W * 0.24, W * 0.42, head, 1);
      g.box(-L / 2 - 0.04, -L / 2, 0.66, 0.8, -W * 0.42, -W * 0.24, tail, 1);
      g.box(-L / 2 - 0.04, -L / 2, 0.66, 0.8, W * 0.24, W * 0.42, tail, 1);
    }
    add('muscle', g);

    // ---- police ----
    g = new Geo(); T = VTYPES.police;
    {
      const L = T.l, W = T.w;
      for (const sx of [-1, 1]) for (const sz of [-1, 1]) g.box(sx * L * 0.31 - 0.34, sx * L * 0.31 + 0.34, 0, 0.68, sz * (W / 2 - 0.09) - 0.13, sz * (W / 2 - 0.09) + 0.13, dark, 0);
      g.box(-L / 2, L / 2, 0.36, 0.95, -W / 2, W / 2, white, 0, 1);
      g.box(L * 0.2, L / 2, 0.36, 0.84, -W / 2 * 0.95, W / 2 * 0.95, white, 0, 1);
      g.box(-L * 0.28, L * 0.18, 0.95, 1.36, -W * 0.43, W * 0.43, glass, 0.05);
      g.box(-L * 0.25, L * 0.15, 1.36, 1.41, -W * 0.42, W * 0.42, white, 0, 1);
      // 사이드 스트라이프 (남색)
      g.box(-L * 0.46, L * 0.46, 0.6, 0.78, -W / 2 - 0.02, -W / 2 + 0.02, [0.1, 0.2, 0.55], 0.15);
      g.box(-L * 0.46, L * 0.46, 0.6, 0.78, W / 2 - 0.02, W / 2 + 0.02, [0.1, 0.2, 0.55], 0.15);
      // 루프 라이트바
      g.box(-L * 0.1, L * 0.08, 1.41, 1.44, -W * 0.36, W * 0.36, trim, 0);
      g.box(-L * 0.08, L * 0.06, 1.44, 1.56, -W * 0.34, -0.03, [1, 0.1, 0.1], 1);
      g.box(-L * 0.08, L * 0.06, 1.44, 1.56, 0.03, W * 0.34, [0.1, 0.35, 1], 1);
      // 푸시바
      g.box(L / 2 + 0.06, L / 2 + 0.12, 0.3, 0.82, -W * 0.4, W * 0.4, trim, 0);
      g.box(L / 2, L / 2 + 0.05, 0.6, 0.74, -W * 0.42, -W * 0.24, head, 1);
      g.box(L / 2, L / 2 + 0.05, 0.6, 0.74, W * 0.24, W * 0.42, head, 1);
      g.box(-L / 2 - 0.05, -L / 2, 0.64, 0.78, -W * 0.42, -W * 0.24, tail, 1);
      g.box(-L / 2 - 0.05, -L / 2, 0.64, 0.78, W * 0.24, W * 0.42, tail, 1);
    }
    add('police', g);

    // ---- motorcycle ----
    g = new Geo(); T = VTYPES.motorcycle;
    {
      const L = T.l, W = T.w;
      g.box(-L * 0.48, -L * 0.1, 0, 0.62, -0.09, 0.09, dark, 0);
      g.box(L * 0.1, L * 0.48, 0, 0.62, -0.09, 0.09, dark, 0);
      g.box(-L * 0.38, L * 0.3, 0.5, 0.8, -0.2, 0.2, white, 0, 1);
      g.box(-L * 0.3, L * 0.02, 0.8, 0.92, -0.18, 0.18, trim, 0);
      g.box(L * 0.26, L * 0.34, 0.8, 1.02, -0.32, 0.32, trim, 0);
      g.box(L * 0.42, L * 0.5, 0.62, 0.78, -0.11, 0.11, head, 1);
      g.box(-L * 0.5, -L * 0.42, 0.62, 0.74, -0.08, 0.08, tail, 1);
    }
    add('motorcycle', g);

    // ---- van ----
    g = new Geo(); T = VTYPES.van;
    {
      const L = T.l, W = T.w;
      for (const sx of [-1, 1]) for (const sz of [-1, 1]) g.box(sx * L * 0.3 - 0.4, sx * L * 0.3 + 0.4, 0, 0.82, sz * (W / 2 - 0.1) - 0.16, sz * (W / 2 - 0.1) + 0.16, dark, 0);
      g.box(-L / 2, L / 2, 0.42, 2.35, -W / 2, W / 2, white, 0, 1);
      g.box(L / 2, L / 2 + 0.3, 0.42, 1.3, -W / 2 * 0.94, W / 2 * 0.94, white, 0, 1);
      g.box(L / 2 + 0.02, L / 2 + 0.31, 1.32, 1.95, -W * 0.38, W * 0.38, glass, 0.05);
      g.box(-L * 0.42, L * 0.36, 2.35, 2.4, -W * 0.44, W * 0.44, [0.3, 0.32, 0.34], 0);
      // 장갑판 패널
      g.box(-L * 0.44, L * 0.38, 1.15, 1.5, -W / 2 - 0.04, -W / 2, [0.2, 0.22, 0.24], 0.05);
      g.box(-L * 0.44, L * 0.38, 1.15, 1.5, W / 2, W / 2 + 0.04, [0.2, 0.22, 0.24], 0.05);
      g.box(L / 2 + 0.3, L / 2 + 0.37, 0.7, 0.92, -W * 0.42, -W * 0.24, head, 1);
      g.box(L / 2 + 0.3, L / 2 + 0.37, 0.7, 0.92, W * 0.24, W * 0.42, head, 1);
      g.box(-L / 2 - 0.05, -L / 2, 0.9, 1.14, -W * 0.42, -W * 0.24, tail, 1);
      g.box(-L / 2 - 0.05, -L / 2, 0.9, 1.14, W * 0.24, W * 0.42, tail, 1);
    }
    add('van', g);

    // ---- person ----
    g = new Geo();
    {
      const skin = [0.95, 0.78, 0.62], pants = [0.14, 0.16, 0.26], hair = [0.12, 0.08, 0.06];
      g.box(-0.14, 0.14, 0, 0.78, -0.2, -0.03, pants, 0);
      g.box(-0.14, 0.14, 0, 0.78, 0.03, 0.2, pants, 0);
      g.box(-0.17, 0.17, 0.76, 1.38, -0.27, 0.27, white, 0, 1);
      g.box(-0.12, 0.12, 0.82, 1.34, -0.37, -0.27, white, 0, 1);
      g.box(-0.12, 0.12, 0.82, 1.34, 0.27, 0.37, white, 0, 1);
      g.box(-0.13, 0.13, 1.42, 1.7, -0.13, 0.13, skin, 0);
      g.box(-0.145, 0.145, 1.69, 1.78, -0.145, 0.145, hair, 0);
    }
    add('person', g);

    // ---- picket: 수송차 위 표식(현금) — 생략 ----
    return { all, off };
  }

  // ================= 텍스처 =================
  function makeGlowTexture(ring) {
    const c = document.createElement('canvas'); c.width = c.height = 64;
    const x = c.getContext('2d');
    const grd = x.createRadialGradient(32, 32, 0, 32, 32, 32);
    if (ring) {
      grd.addColorStop(0, 'rgba(255,255,255,0)');
      grd.addColorStop(0.62, 'rgba(255,255,255,0)');
      grd.addColorStop(0.8, 'rgba(255,255,255,0.95)');
      grd.addColorStop(0.92, 'rgba(255,255,255,0.35)');
      grd.addColorStop(1, 'rgba(255,255,255,0)');
    } else {
      grd.addColorStop(0, 'rgba(255,255,255,1)');
      grd.addColorStop(0.25, 'rgba(255,255,255,0.75)');
      grd.addColorStop(0.55, 'rgba(255,255,255,0.28)');
      grd.addColorStop(1, 'rgba(255,255,255,0)');
    }
    x.fillStyle = grd; x.fillRect(0, 0, 64, 64);
    return uploadTex(c);
  }
  function uploadTex(c) {
    const t = gl.createTexture();
    gl.bindTexture(gl.TEXTURE_2D, t);
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MIN_FILTER, gl.LINEAR);
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MAG_FILTER, gl.LINEAR);
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_S, gl.CLAMP_TO_EDGE);
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_T, gl.CLAMP_TO_EDGE);
    gl.pixelStorei(gl.UNPACK_PREMULTIPLY_ALPHA_WEBGL, false);
    gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA, gl.RGBA, gl.UNSIGNED_BYTE, c);
    return t;
  }
  function pow2(v) { let n = 64; while (n < v && n < 1024) n *= 2; return n; }
  function signTexture(text, color) {
    const key = text + '|' + color.join(',');
    if (signTex[key]) return signTex[key];
    const c = document.createElement('canvas');
    const ctx = c.getContext('2d');
    const font = 'italic 900 84px "Arial Black", "Barlow Condensed", Impact, sans-serif';
    ctx.font = font;
    const tw = Math.ceil(ctx.measureText(text).width);
    c.width = pow2(tw + 120); c.height = 128;
    const x = c.getContext('2d');
    x.font = font; x.textAlign = 'center'; x.textBaseline = 'middle';
    const css = U.css(color);
    x.shadowColor = css; x.shadowBlur = 22;
    x.fillStyle = css;
    x.fillText(text, c.width / 2, 68);
    x.fillText(text, c.width / 2, 68);
    x.shadowBlur = 8;
    x.fillStyle = '#ffffff';
    x.globalAlpha = 0.75;
    x.fillText(text, c.width / 2, 68);
    x.globalAlpha = 1;
    x.shadowBlur = 0;
    x.lineWidth = 2.5; x.strokeStyle = 'rgba(255,255,255,0.5)';
    x.strokeText(text, c.width / 2, 68);
    const tex = uploadTex(c);
    signTex[key] = { tex, aspect: c.width / c.height };
    return signTex[key];
  }
  function labelTexture(name) {
    if (labelTex[name]) return labelTex[name];
    const c = document.createElement('canvas'); c.width = 256; c.height = 64;
    const x = c.getContext('2d');
    x.font = 'bold 34px Pretendard, "Arial", sans-serif';
    x.textAlign = 'center'; x.textBaseline = 'middle';
    x.fillStyle = 'rgba(8,4,24,0.65)';
    const tw = Math.min(240, x.measureText(name).width + 26);
    x.fillRect(128 - tw / 2, 12, tw, 42);
    x.fillStyle = '#7fe9ff';
    x.fillText(name, 128, 34);
    const tex = uploadTex(c);
    labelTex[name] = { tex, aspect: 4 };
    return labelTex[name];
  }

  // ================= 초기화 =================
  R3.available = function () {
    try {
      const c = document.createElement('canvas');
      const g2 = c.getContext('webgl') || c.getContext('experimental-webgl');
      return !!g2;
    } catch (e) { return false; }
  };

  R3.init = function (cv) {
    canvas = cv;
    signTex = {}; labelTex = {}; glowArr.length = 0; labelQueue.length = 0;
    gl = canvas.getContext('webgl', { antialias: true, alpha: false, powerPreference: 'high-performance' }) || canvas.getContext('experimental-webgl');
    if (!gl) throw new Error('WebGL unavailable');
    progs.main = program(VS_MAIN, FS_MAIN, ['aPos', 'aNrm', 'aCol', 'aEmis', 'aPaint'], ['uProj', 'uView', 'uModel', 'uCam', 'uAmbient', 'uSunCol', 'uLightDir', 'uFogCol', 'uTint', 'uGlow', 'uSunInt', 'uFogNear', 'uFogFar']);
    progs.sky = program(VS_SKY, FS_SKY, ['aP'], ['uFwd', 'uRight', 'uUp', 'uTop', 'uHorizon', 'uSunCol', 'uSunDir', 'uFogCol', 'uGlowH', 'uTan', 'uAspect', 'uSunVis', 'uNight', 'uTime']);
    progs.water = program(VS_WATER, FS_WATER, ['aPos'], ['uProj', 'uView', 'uCam', 'uTime', 'uNight', 'uFogCol', 'uFogNear', 'uFogFar']);
    progs.bill = program(VS_BILL, FS_BILL, ['aPos', 'aUV', 'aCol'], ['uProj', 'uView', 'uTex']);
    progs.sign = program(VS_SIGN, FS_SIGN, ['aPos', 'aUV'], ['uProj', 'uView', 'uCam', 'uTex', 'uAlpha', 'uFogNear', 'uFogFar', 'uGlow']);

    // 정적 도시
    const cityGeo = buildCity();
    cityBuf = gl.createBuffer();
    gl.bindBuffer(gl.ARRAY_BUFFER, cityBuf);
    gl.bufferData(gl.ARRAY_BUFFER, new Float32Array(cityGeo.v), gl.STATIC_DRAW);
    cityCount = cityGeo.v.length / 11;

    // 동적 모델
    const dm = buildDynModels();
    dynBuf = gl.createBuffer();
    gl.bindBuffer(gl.ARRAY_BUFFER, dynBuf);
    gl.bufferData(gl.ARRAY_BUFFER, new Float32Array(dm.all), gl.STATIC_DRAW);

    // 하늘 쿼드
    skyBuf = gl.createBuffer();
    gl.bindBuffer(gl.ARRAY_BUFFER, skyBuf);
    gl.bufferData(gl.ARRAY_BUFFER, new Float32Array([-1, -1, 3, -1, -1, 3]), gl.STATIC_DRAW);

    // 물 평면
    const p = City.PIER;
    waterBuf = gl.createBuffer();
    gl.bindBuffer(gl.ARRAY_BUFFER, waterBuf);
    const wx0 = City.OCEAN_X - 0.2, wx1 = 330, wz0 = -280, wz1 = 280, wy = -0.35;
    gl.bufferData(gl.ARRAY_BUFFER, new Float32Array([
      wx0, wy, wz0, wx0, wy, wz1, wx1, wy, wz1, wx0, wy, wz0, wx1, wy, wz1, wx1, wy, wz0
    ]), gl.STATIC_DRAW);

    glowBuf = gl.createBuffer();
    signBuf = gl.createBuffer();

    glowTex = makeGlowTexture(false);
    ringTex = makeGlowTexture(true);

    gl.enable(gl.DEPTH_TEST);
    gl.depthFunc(gl.LEQUAL);
    gl.disable(gl.CULL_FACE);
    gl.clearColor(0.02, 0.01, 0.06, 1);
    R3.resize();
  };

  R3.resize = function () {
    if (!canvas) return;
    const cw = canvas.clientWidth || window.innerWidth, ch = canvas.clientHeight || window.innerHeight;
    const dpr = Math.min(window.devicePixelRatio || 1, 1.6) * scale;
    const w = Math.max(320, Math.floor(cw * dpr)), h = Math.max(200, Math.floor(ch * dpr));
    if (canvas.width !== w || canvas.height !== h) { canvas.width = w; canvas.height = h; }
    CW = canvas.width; CH = canvas.height;
    if (gl) gl.viewport(0, 0, CW, CH);
  };
  R3.setScale = function (s) { scale = s; R3.resize(); };

  // ================= 프레임 =================
  const glowArr = []; // 9 floats/vert * 6
  const signArr = [];
  const skyKeys = [
    { p: 0.24, top: [0.1, 0.08, 0.3], hor: [0.95, 0.48, 0.52], sun: [1, 0.62, 0.45], sunI: 0.85, amb: [0.36, 0.32, 0.48], ambI: 0.62, fog: [0.42, 0.28, 0.42], night: 0.5, glowH: [0.3, 0.12, 0.2], elev: 8 },
    { p: 0.31, top: [0.14, 0.44, 0.86], hor: [0.62, 0.84, 0.98], sun: [1, 0.95, 0.85], sunI: 1.0, amb: [0.46, 0.56, 0.7], ambI: 0.68, fog: [0.62, 0.8, 0.95], night: 0.0, glowH: [0.0, 0.0, 0.0], elev: 42 },
    { p: 0.56, top: [0.13, 0.42, 0.88], hor: [0.66, 0.86, 0.98], sun: [1, 0.96, 0.88], sunI: 1.05, amb: [0.46, 0.56, 0.7], ambI: 0.7, fog: [0.64, 0.82, 0.96], night: 0.0, glowH: [0.0, 0.0, 0.0], elev: 62 },
    { p: 0.69, top: [0.24, 0.16, 0.54], hor: [1.0, 0.55, 0.36], sun: [1.0, 0.58, 0.28], sunI: 1.3, amb: [0.62, 0.42, 0.46], ambI: 0.82, fog: [0.64, 0.32, 0.34], night: 0.15, glowH: [0.55, 0.18, 0.18], elev: 20 },
    { p: 0.77, top: [0.09, 0.04, 0.26], hor: [0.85, 0.28, 0.45], sun: [1.0, 0.36, 0.22], sunI: 0.9, amb: [0.42, 0.28, 0.48], ambI: 0.78, fog: [0.3, 0.12, 0.3], night: 0.62, glowH: [0.5, 0.12, 0.32], elev: 5 },
    { p: 0.84, top: [0.012, 0.012, 0.075], hor: [0.15, 0.05, 0.3], sun: [0.5, 0.42, 0.85], sunI: 0.22, amb: [0.24, 0.21, 0.44], ambI: 0.78, fog: [0.055, 0.03, 0.12], night: 1.0, glowH: [0.28, 0.07, 0.32], elev: 40 },
    { p: 0.98, top: [0.012, 0.012, 0.075], hor: [0.15, 0.05, 0.3], sun: [0.5, 0.42, 0.85], sunI: 0.22, amb: [0.24, 0.21, 0.44], ambI: 0.78, fog: [0.055, 0.03, 0.12], night: 1.0, glowH: [0.28, 0.07, 0.32], elev: 40 },
    { p: 1.24, top: [0.1, 0.08, 0.3], hor: [0.95, 0.48, 0.52], sun: [1, 0.62, 0.45], sunI: 0.85, amb: [0.36, 0.32, 0.48], ambI: 0.62, fog: [0.42, 0.28, 0.42], night: 0.5, glowH: [0.3, 0.12, 0.2], elev: 8 }
  ];
  function mix3(a, b, t) { return [U.lerp(a[0], b[0], t), U.lerp(a[1], b[1], t), U.lerp(a[2], b[2], t)]; }

  function envAt(ph) {
    let p = ((ph % 1) + 1) % 1;
    if (p < 0.24) p += 1;
    let a = skyKeys[0], b = skyKeys[skyKeys.length - 1];
    for (let i = 0; i < skyKeys.length - 1; i++) {
      if (p >= skyKeys[i].p && p <= skyKeys[i + 1].p) { a = skyKeys[i]; b = skyKeys[i + 1]; break; }
    }
    const t = U.smoothstep(a.p, b.p, p);
    return {
      top: mix3(a.top, b.top, t), hor: mix3(a.hor, b.hor, t), sun: mix3(a.sun, b.sun, t),
      sunI: U.lerp(a.sunI, b.sunI, t), amb: mix3(a.amb, b.amb, t), ambI: U.lerp(a.ambI, b.ambI, t),
      fog: mix3(a.fog, b.fog, t), night: U.lerp(a.night, b.night, t), glowH: mix3(a.glowH, b.glowH, t),
      elev: U.lerp(a.elev, b.elev, t), p
    };
  }

  function setMainAttribs(pg, stride) {
    gl.enableVertexAttribArray(pg.a.aPos); gl.vertexAttribPointer(pg.a.aPos, 3, gl.FLOAT, false, stride * 4, 0);
    gl.enableVertexAttribArray(pg.a.aNrm); gl.vertexAttribPointer(pg.a.aNrm, 3, gl.FLOAT, false, stride * 4, 12);
    gl.enableVertexAttribArray(pg.a.aCol); gl.vertexAttribPointer(pg.a.aCol, 3, gl.FLOAT, false, stride * 4, 24);
    gl.enableVertexAttribArray(pg.a.aEmis); gl.vertexAttribPointer(pg.a.aEmis, 1, gl.FLOAT, false, stride * 4, 36);
    if (pg.a.aPaint >= 0) { gl.enableVertexAttribArray(pg.a.aPaint); gl.vertexAttribPointer(pg.a.aPaint, 1, gl.FLOAT, false, stride * 4, 40); }
  }

  function pushGlow(x, y, z, sx, sy, color, alpha) {
    if (alpha <= 0.01) return;
    // 카메라 빌보드
    const rx = M.right[0], ry = M.right[1], rz = M.right[2], ux = M.up[0], uy = M.up[1], uz = M.up[2];
    const pts = [[-1, -1, 0, 1], [1, -1, 1, 1], [1, 1, 1, 0], [-1, -1, 0, 1], [1, 1, 1, 0], [-1, 1, 0, 0]];
    for (const q of pts) {
      glowArr.push(
        x + rx * sx * q[0] + ux * sy * q[1], y + ry * sx * q[0] + uy * sy * q[1], z + rz * sx * q[0] + uz * sy * q[1],
        q[2], q[3], color[0], color[1], color[2], alpha
      );
    }
  }
  function pushGroundGlow(x, y, z, r, color, alpha) {
    if (alpha <= 0.01) return;
    const pts = [[-1, -1, 0, 1], [1, -1, 1, 1], [1, 1, 1, 0], [-1, -1, 0, 1], [1, 1, 1, 0], [-1, 1, 0, 0]];
    for (const q of pts) glowArr.push(x + r * q[0], y, z + r * q[1], q[2], q[3], color[0], color[1], color[2], alpha);
  }
  function pushBeam(x, y0, y1, z, w, color, alpha) {
    if (alpha <= 0.01) return;
    const rx = M.right[0], rz = M.right[2];
    const h = y1 - y0, ym = (y0 + y1) / 2, hh = h / 2;
    const pts = [[-1, -1, 0, 1], [1, -1, 1, 1], [1, 1, 1, 0], [-1, -1, 0, 1], [1, 1, 1, 0], [-1, 1, 0, 0]];
    for (const q of pts) {
      glowArr.push(x + rx * w * q[0], ym + hh * q[1], z + rz * w * q[0], q[2], q[3], color[0], color[1], color[2], alpha * (0.55 + 0.45 * (q[1] * 0.5 + 0.5)));
    }
  }
  function pushTracer(x0, y0, z0, x1, y1, z1, w, color, alpha) {
    // 카메라 향한 빌보드 리본
    const cx = (x0 + x1) / 2, cy = (y0 + y1) / 2, cz = (z0 + z1) / 2;
    const dx = x1 - x0, dy = y1 - y0, dz = z1 - z0;
    const len = Math.hypot(dx, dy, dz) || 1;
    const tx = dx / len, ty = dy / len, tz = dz / len;
    const vx = M.eye[0] - cx, vy = M.eye[1] - cy, vz = M.eye[2] - cz;
    let sx = ty * vz - tz * vy, sy = tz * vx - tx * vz, sz = tx * vy - ty * vx;
    const sl = Math.hypot(sx, sy, sz) || 1; sx = (sx / sl) * w; sy = (sy / sl) * w; sz = (sz / sl) * w;
    const pts = [[-1, -1, 0, 1], [1, -1, 1, 1], [1, 1, 1, 0], [-1, -1, 0, 1], [1, 1, 1, 0], [-1, 1, 0, 0]];
    for (const q of pts) {
      const ex = (q[0] * len) / 2;
      glowArr.push(cx + tx * ex + sx * q[1], cy + ty * ex + sy * q[1], cz + tz * ex + sz * q[1], q[2], q[3], color[0], color[1], color[2], alpha);
    }
  }

  R3.render = function (dt) {
    const G = VC6.G;
    if (!gl) return;
    R3.resize();
    const W = CW, H = CH, aspect = W / H;
    const cam = G.cam, ct = G.camTarget || { x: 0, y: 1.4, z: 0 };
    const t = G.t;
    const env = envAt(G.phase);
    const night = env.night;
    const glowU = 0.42 + 0.78 * night;

    // --- 카메라 ---
    const shake = cam.shake || 0;
    const sx = (Math.random() - 0.5) * shake * 0.8, sy = (Math.random() - 0.5) * shake * 0.8;
    const fovY = 0.98 + (cam.fovKick || 0) * 0.14;
    const tan = Math.tan(fovY / 2);
    const dist = cam.dist, elev = cam.elev, yaw = cam.yaw;
    const fx = Math.cos(yaw), fz = Math.sin(yaw);
    const ex = ct.x - fx * dist * Math.cos(elev) + sx;
    const ey = Math.max(0.75, ct.y + dist * Math.sin(elev) + sy);
    const ez = ct.z - fz * dist * Math.cos(elev);
    const at = [ct.x + fx * 2.2, ct.y + 0.25, ct.z + fz * 2.2];
    const eye = [ex, ey, ez];
    const view = m4look(eye, at, [0, 1, 0]);
    const proj = m4persp(fovY, aspect, 0.3, 460);
    const VP = m4mul(proj, view);
    const fwd = [fx * Math.cos(elev), -Math.sin(elev), fz * Math.cos(elev)];
    const rightV = [-(fz), 0, fx];
    const upV = [rightV[1] * fwd[2] - rightV[2] * fwd[1], rightV[2] * fwd[0] - rightV[0] * fwd[2], rightV[0] * fwd[1] - rightV[1] * fwd[0]];
    M.eye = eye; M.right = rightV; M.up = upV;
    M.fwd = fwd; M.VP = VP; M.aspect = aspect; M.tan = tan; M.view = view; M.proj = proj;
    M.ct = ct;

    // --- 태양/조명 ---
    let sunDir;
    if (env.p >= 0.26 && env.p <= 0.82) {
      const th = U.clamp((env.p - 0.25) / 0.52, 0, 1) * Math.PI;
      const el = (env.elev * Math.PI) / 180;
      sunDir = [Math.cos(el) * Math.cos(th), Math.sin(el), Math.cos(el) * Math.sin(th) * 0.55 + 0.1];
    } else {
      sunDir = [-0.25, 0.55, -0.5];
    }
    const sl = Math.hypot(sunDir[0], sunDir[1], sunDir[2]); sunDir = [sunDir[0] / sl, sunDir[1] / sl, sunDir[2] / sl];
    const lightDir = sunDir;
    const sunCol = [env.sun[0], env.sun[1], env.sun[2]];
    const sunI = env.sunI * (1 - night * 0.75);
    const amb = [env.amb[0] * env.ambI, env.amb[1] * env.ambI, env.amb[2] * env.ambI];
    const fogC = env.fog;
    const fogNear = 85, fogFar = 260;

    gl.clear(gl.COLOR_BUFFER_BIT | gl.DEPTH_BUFFER_BIT);

    // --- 하늘 ---
    gl.disable(gl.DEPTH_TEST); gl.depthMask(false); gl.disable(gl.BLEND);
    gl.useProgram(progs.sky.p);
    gl.bindBuffer(gl.ARRAY_BUFFER, skyBuf);
    gl.enableVertexAttribArray(progs.sky.a.aP); gl.vertexAttribPointer(progs.sky.a.aP, 2, gl.FLOAT, false, 8, 0);
    let u = progs.sky.u;
    gl.uniform3fv(u.uFwd, fwd); gl.uniform3fv(u.uRight, rightV); gl.uniform3fv(u.uUp, upV);
    gl.uniform3fv(u.uTop, env.top); gl.uniform3fv(u.uHorizon, env.hor);
    gl.uniform3fv(u.uSunCol, sunCol); gl.uniform3fv(u.uSunDir, sunDir); gl.uniform3fv(u.uFogCol, fogC);
    gl.uniform3fv(u.uGlowH, env.glowH);
    gl.uniform1f(u.uTan, tan); gl.uniform1f(u.uAspect, aspect);
    gl.uniform1f(u.uSunVis, env.p > 0.24 && env.p < 0.84 ? 1 : 0.15);
    gl.uniform1f(u.uNight, night); gl.uniform1f(u.uTime, t);
    gl.drawArrays(gl.TRIANGLES, 0, 3);

    // --- 3D 씬 ---
    gl.enable(gl.DEPTH_TEST); gl.depthMask(true);
    gl.useProgram(progs.main.p);
    u = progs.main.u;
    gl.uniformMatrix4fv(u.uProj, false, proj);
    gl.uniformMatrix4fv(u.uView, false, view);
    gl.uniform3fv(u.uCam, eye);
    gl.uniform3fv(u.uAmbient, amb);
    gl.uniform3fv(u.uSunCol, sunCol);
    gl.uniform3fv(u.uLightDir, lightDir);
    gl.uniform3fv(u.uFogCol, fogC);
    gl.uniform1f(u.uGlow, glowU);
    gl.uniform1f(u.uSunInt, sunI);
    gl.uniform1f(u.uFogNear, fogNear); gl.uniform1f(u.uFogFar, fogFar);
    gl.uniform3f(u.uTint, 1, 1, 1);

    // 정적 도시
    const ident = m4id();
    gl.uniformMatrix4fv(u.uModel, false, ident);
    gl.bindBuffer(gl.ARRAY_BUFFER, cityBuf);
    setMainAttribs(progs.main, 11);
    gl.drawArrays(gl.TRIANGLES, 0, cityCount);

    // 물
    gl.enable(gl.BLEND); gl.blendFunc(gl.SRC_ALPHA, gl.ONE_MINUS_SRC_ALPHA);
    gl.useProgram(progs.water.p);
    u = progs.water.u;
    gl.uniformMatrix4fv(u.uProj, false, proj); gl.uniformMatrix4fv(u.uView, false, view);
    gl.uniform3fv(u.uCam, eye); gl.uniform1f(u.uTime, t); gl.uniform1f(u.uNight, night);
    gl.uniform3fv(u.uFogCol, fogC); gl.uniform1f(u.uFogNear, fogNear); gl.uniform1f(u.uFogFar, fogFar);
    gl.bindBuffer(gl.ARRAY_BUFFER, waterBuf);
    gl.enableVertexAttribArray(progs.water.a.aPos); gl.vertexAttribPointer(progs.water.a.aPos, 3, gl.FLOAT, false, 12, 0);
    gl.drawArrays(gl.TRIANGLES, 0, 6);
    gl.disable(gl.BLEND);

    // 동적 모델 (차량 & 사람)
    gl.useProgram(progs.main.p);
    u = progs.main.u;
    gl.uniform1f(u.uGlow, glowU);
    gl.bindBuffer(gl.ARRAY_BUFFER, dynBuf);
    setMainAttribs(progs.main, 11);
    const drawModel = (name, model, tint) => {
      const o = dynOff[name]; if (!o) return;
      gl.uniformMatrix4fv(u.uModel, false, model);
      gl.uniform3fv(u.uTint, tint);
      gl.drawArrays(gl.TRIANGLES, o.off, o.count);
    };
    const tmpCol = [0, 0, 0];
    const drawVehicle = (v, x, z, h, color, type) => {
      const tp = type || v.type;
      const model = m4trans(x, 0, z, -h);
      drawModel(tp, model, color || v.color || [1, 1, 1]);
      // 사이렌 라이트바 하이라이트(밤)
      if (tp === 'police' && v.siren) {
        const ph = Math.floor(t * 7 + (v.id || 0)) % 2;
        const c = ph ? [1, 0.15, 0.15] : [0.15, 0.4, 1];
        const fwdx = Math.cos(h), fwdz = Math.sin(h), rvx = -fwdz, rvz = fwdx;
        const bx = x + fwdx * -0.02, bz = z + fwdz * -0.02;
        const pulse = 0.65 + 0.35 * Math.sin(t * 26);
        pushGlow(bx + rvx * 0.35, 1.75, bz + rvz * 0.35, 1.5 * pulse, 1.2 * pulse, c, 0.85);
        pushGlow(bx - rvx * 0.35, 1.75, bz - rvz * 0.35, 1.5 * pulse, 1.2 * pulse, ph ? [0.15, 0.4, 1] : [1, 0.15, 0.15], 0.85);
      }
      // 헤드/테일 라이트 글로우
      const T = VTYPES[tp];
      const fwdx = Math.cos(h), fwdz = Math.sin(h), rvx = -fwdz, rvz = fwdx;
      if (night > 0.05) {
        pushGlow(x + fwdx * (T.l / 2 + 0.35) + rvx * T.w * 0.3, 0.62, z + fwdz * (T.l / 2 + 0.35) + rvz * T.w * 0.3, 0.85, 0.6, [1, 0.93, 0.75], 0.65 * night);
        pushGlow(x + fwdx * (T.l / 2 + 0.35) - rvx * T.w * 0.3, 0.62, z + fwdz * (T.l / 2 + 0.35) - rvz * T.w * 0.3, 0.85, 0.6, [1, 0.93, 0.75], 0.65 * night);
        pushGlow(x - fwdx * (T.l / 2 + 0.2), 0.68, z - fwdz * (T.l / 2 + 0.2), 0.7, 0.5, [1, 0.15, 0.12], 0.5 * night);
      }
      if (v.boosting) {
        pushGlow(x - fwdx * (T.l / 2 + 0.6), 0.55, z - fwdz * (T.l / 2 + 0.6), 1.0, 0.8, [0.3, 0.7, 1.0], 0.85);
      }
    };
    const drawPerson = (kind, shirtIdx, x, y, z, h, walkPhase, scaleP, name) => {
      let tint = tmpCol;
      if (shirtIdx === 98) tint = VC6.SHIRTS.SHIRT_PLAYER;
      else if (shirtIdx === -1) tint = VC6.SHIRTS.SHIRT_GANG;
      else if (shirtIdx === -2) tint = VC6.SHIRTS.SHIRT_BOSS;
      else if (shirtIdx === -3) tint = VC6.SHIRTS.SHIRT_COP;
      else if (shirtIdx === -4) tint = VC6.SHIRTS.SHIRT_GUARD;
      else tint = VC6.SHIRTS.SHIRTS[shirtIdx % VC6.SHIRTS.SHIRTS.length] || [0.9, 0.9, 0.9];
      const bob = Math.abs(Math.sin(walkPhase || 0)) * 0.045;
      const model = m4transS(x, y + bob, z, -h, scaleP || 1, scaleP || 1, scaleP || 1);
      drawModel('person', model, tint);
      if (name) pushLabel(name, x, y + 2.15, z);
    };

    const G2 = VC6.G;
    // 플레이어
    const p = G2.player;
    if (p) {
      if (p.inCar) drawVehicle(p.inCar, p.inCar.x, p.inCar.z, p.inCar.h);
      else if (!p.dead) {
        drawPerson('player', 98, p.x, p.y, p.z, p.h, p.walkPhase, 1);
      }
    }
    // 차량들
    for (const v of G2.vehicles) {
      if (v.dead) {
        // 잔해: 검게 타버린 차체
        const o = dynOff[v.type]; if (o) drawModel(v.type, m4trans(v.x, 0, v.z, -v.h), [0.1, 0.09, 0.09]);
        if (Math.random() < 0.35) pushGlow(v.x + U.rand(-0.5, 0.5), 1.2, v.z + U.rand(-0.5, 0.5), 1.4, 1.4, [1, 0.45, 0.12], 0.5);
        continue;
      }
      if (v === (p && p.inCar)) continue;
      drawVehicle(v, v.x, v.z, v.h);
      // 오토바이 운전자
      if (v.type === 'motorcycle' && v.driver && v.driver.alive) drawPerson('driver', v.driver.shirt, v.x, 0.12, v.z, v.h, 0, 1);
    }
    // 원격 플레이어
    if (G2.remote) for (const r of G2.remote) {
      if (r.car) {
        const fake = { id: r.id * 7, type: r.car, color: r.carC, siren: false };
        drawVehicle(fake, r.x, r.z, r.h, r.carC, r.car);
        pushLabel(r.name, r.x, r.car === 'van' ? 3.1 : 2.2, r.z);
      } else {
        drawPerson('remote', 98, r.x, 0, r.z, r.h, r.walkPhase, 1, r.name);
      }
    }
    // 사람들
    for (const q of G2.people) {
      if (!q.alive || q.kind === 'driver') continue;
      if (q.kind === 'gang' && q.role === 'boss') drawPerson('gang', -2, q.x, 0, q.z, q.h, q.walkPhase, 1.06);
      else drawPerson(q.kind, q.shirt, q.x, 0, q.z, q.h, q.walkPhase, 1);
    }
    // 원격 플레이어 몸 색상 통일(밝은 흰색) — drawPerson 기본
    // 픽업
    for (const k of G2.pickups) {
      pushGroundGlow(k.x, 0.09, k.z, 1.1, [0.3, 1, 0.5], 0.55 + 0.2 * Math.sin(k.phase * 2));
      pushBeam(k.x, 0, 1.2, k.z, 0.28, [0.35, 1, 0.5], 0.8);
      pushGlow(k.x, 0.75 + Math.sin(k.phase) * 0.15, k.z, 0.4, 0.4, [0.5, 1, 0.6], 0.95);
    }

    // ---- 정적 발광/글로우 (거리 컷) ----
    const px = eye[0], pz = eye[2];
    const inView = (x, z, r) => { const dx = x - px, dz = z - pz; return dx * dx + dz * dz < r * r; };
    // 가로등
    if (City.lamps) for (const lp of City.lamps) {
      if (!inView(lp.x, lp.z, 115)) continue;
      pushGlow(lp.bx, lp.by, lp.bz, 0.85, 0.85, [1, 0.88, 0.62], 0.28 + 0.72 * night);
      pushGroundGlow(lp.bx, (lp.deck ? City.PIER.deckY : 0) + 0.08, lp.bz, 7.5, [1, 0.8, 0.5], 0.22 * night);
    }
    // 교통 신호등
    if (City.signalPosts) for (const sp of City.signalPosts) {
      if (!inView(sp.x, sp.z, 95)) continue;
      const st = City.signalState(sp.ix, sp.iz, sp.axis, t);
      const col = st === 'g' ? [0.2, 1, 0.45] : st === 'y' ? [1, 0.85, 0.2] : [1, 0.18, 0.18];
      const yy = st === 'g' ? 4.95 : st === 'y' ? 5.35 : 5.75;
      pushGlow(sp.x, yy, sp.z, 0.55, 0.55, col, 0.9);
    }
    // 건물 네온/창문 빛무리
    if (City.buildings) for (const b of City.buildings) {
      const cx = (b.x0 + b.x1) / 2, cz = (b.z0 + b.z1) / 2;
      if (!inView(cx, cz, 190)) continue;
      if (b.artDeco || b.kind === 'club' || b.kind === 'police') {
        const a = b.accent;
        pushGlow(b.x1 + 1.2, b.h * 0.55, cz, 5.5, b.h * 0.5, a, 0.16 * glowU);
        pushGlow(b.x0 - 1.2, b.h * 0.55, cz, 5.5, b.h * 0.5, a, 0.16 * glowU);
        pushGlow(cx, b.h * 0.55, b.z0 - 1.2, 5.5, b.h * 0.5, a, 0.14 * glowU);
        pushGlow(cx, b.h * 0.55, b.z1 + 1.2, 5.5, b.h * 0.5, a, 0.14 * glowU);
      }
    }
    // 분수대 글로우
    if (City.fountain) {
      const f = City.fountain;
      if (inView(f.x, f.z, 100)) { pushGlow(f.x, 3.9, f.z, 1.6, 1.6, [0.4, 0.85, 1], 0.45 * glowU); pushGlow(f.x, 1.1, f.z, 2.8, 1.0, [0.4, 0.85, 1], 0.3 * glowU); }
    }
    // 크레인 경고등
    if (City.crane && inView(City.crane.x, City.crane.z, 190)) pushGlow(City.crane.x, City.crane.h + 1.4, City.crane.z, 1.2, 1.2, [1, 0.2, 0.15], 0.5 + 0.5 * Math.sin(t * 3));

    // ---- 미션 마커 / 비콘 ----
    for (const mk of G2.markers) {
      const mx = mk.follow ? mk.follow.x : mk.x, mz = mk.follow ? mk.follow.z : mk.z;
      const c = mk.color;
      const pulse = 0.7 + 0.3 * Math.sin(t * 4 + mx);
      if (mk.kind === 'enemy') {
        pushGroundGlow(mx, 0.1, mz, 1.6, [1, 0.25, 0.3], 0.5 * pulse);
        pushBeam(mx, 0, 3.0, mz, 0.3, [1, 0.3, 0.35], 0.75);
      } else {
        pushGroundGlow(mx, 0.1, mz, mk.r * 1.7, c, 0.55 * pulse);
        pushGroundGlow(mx, 0.12, mz, mk.r * 0.8, [1, 1, 1], 0.35 * pulse);
        pushBeam(mx, 0, 9, mz, 0.9, c, 0.65);
        pushGlow(mx, 9.5 + Math.sin(t * 2.5) * 0.3, mz, 1.1, 1.1, c, 0.95);
      }
    }
    // 배달 지점(항구)은 active일 때만 마커로 표시됨

    // ---- FX 파티클 ----
    for (const f of G2.fx) {
      const k = f.life / f.max;
      if (f.kind === 'ring') {
        const r = U.lerp(f.r0, f.r1, 1 - k);
        pushGroundGlow(f.x, 0.12, f.z, r, f.color, k * 0.85);
        pushGlow(f.x, f.y + 0.3, f.z, r * 0.6, r * 0.45, f.color, k * 0.4);
        continue;
      }
      if (!inView(f.x, f.z, 140)) continue;
      const bright = f.kind === 'smoke' ? 0.55 : 1;
      const size = f.size * (f.muzzle ? (0.6 + (1 - k) * 0.8) : (0.55 + (1 - k) * 0.6));
      pushGlow(f.x, f.y, f.z, size * bright * 2.2, size * bright * 2.2, f.color, Math.min(1, k * (f.kind === 'smoke' ? 0.5 : 1.15)));
    }
    // 트레이서
    for (const tr of G2.tracers) pushTracer(tr.x0, tr.y0, tr.z0, tr.x1, tr.y1, tr.z1, 0.12, tr.color, Math.min(1, (tr.life / tr.max) * 1.2));

    // ---- 발광 배치 렌더 ----
    gl.enable(gl.BLEND); gl.blendFunc(gl.SRC_ALPHA, gl.ONE); gl.depthMask(false);
    gl.useProgram(progs.bill.p);
    gl.uniformMatrix4fv(progs.bill.u.uProj, false, proj);
    gl.uniformMatrix4fv(progs.bill.u.uView, false, view);
    gl.activeTexture(gl.TEXTURE0); gl.bindTexture(gl.TEXTURE_2D, glowTex);
    gl.uniform1i(progs.bill.u.uTex, 0);
    gl.bindBuffer(gl.ARRAY_BUFFER, glowBuf);
    gl.bufferData(gl.ARRAY_BUFFER, new Float32Array(glowArr), gl.DYNAMIC_DRAW);
    gl.enableVertexAttribArray(progs.bill.a.aPos); gl.vertexAttribPointer(progs.bill.a.aPos, 3, gl.FLOAT, false, 36, 0);
    gl.enableVertexAttribArray(progs.bill.a.aUV); gl.vertexAttribPointer(progs.bill.a.aUV, 2, gl.FLOAT, false, 36, 12);
    gl.enableVertexAttribArray(progs.bill.a.aCol); gl.vertexAttribPointer(progs.bill.a.aCol, 4, gl.FLOAT, false, 36, 20);
    gl.drawArrays(gl.TRIANGLES, 0, glowArr.length / 9);
    glowArr.length = 0;

    // ---- 네온 사인 ----
    gl.blendFunc(gl.SRC_ALPHA, gl.ONE_MINUS_SRC_ALPHA);
    gl.useProgram(progs.sign.p);
    gl.uniformMatrix4fv(progs.sign.u.uProj, false, proj);
    gl.uniformMatrix4fv(progs.sign.u.uView, false, view);
    gl.uniform3fv(progs.sign.u.uCam, eye);
    gl.uniform1f(progs.sign.u.uFogNear, fogNear); gl.uniform1f(progs.sign.u.uFogFar, fogFar);
    gl.uniform1f(progs.sign.u.uGlow, glowU);
    gl.uniform1f(progs.sign.u.uAlpha, 0.96);
    gl.bindBuffer(gl.ARRAY_BUFFER, signBuf);
    gl.enableVertexAttribArray(progs.sign.a.aPos); gl.vertexAttribPointer(progs.sign.a.aPos, 3, gl.FLOAT, false, 20, 0);
    gl.enableVertexAttribArray(progs.sign.a.aUV); gl.vertexAttribPointer(progs.sign.a.aUV, 2, gl.FLOAT, false, 20, 12);
    gl.activeTexture(gl.TEXTURE0); gl.uniform1i(progs.sign.u.uTex, 0);
    for (const sg of City.signs) {
      if (!inView(sg.x, sg.z, 185)) continue;
      const ST = signTexture(sg.text, sg.color);
      const h = sg.h, w = Math.min(sg.w, h * ST.aspect);
      const nx = Math.cos(sg.yaw), nz = Math.sin(sg.yaw);
      const rxv = nz, rzv = -nx;
      const cx = sg.x, cy = sg.y, cz = sg.z;
      const L = [cx - rxv * w / 2, cy - h / 2, cz - rzv * w / 2];
      const R = [cx + rxv * w / 2, cy - h / 2, cz + rzv * w / 2];
      const Tp = [cx + rxv * w / 2, cy + h / 2, cz + rzv * w / 2];
      const Lp = [cx - rxv * w / 2, cy + h / 2, cz - rzv * w / 2];
      const arr = [L[0], L[1], L[2], 0, 1, R[0], R[1], R[2], 1, 1, Tp[0], Tp[1], Tp[2], 1, 0, L[0], L[1], L[2], 0, 1, Tp[0], Tp[1], Tp[2], 1, 0, Lp[0], Lp[1], Lp[2], 0, 0];
      gl.bufferData(gl.ARRAY_BUFFER, new Float32Array(arr), gl.DYNAMIC_DRAW);
      gl.bindTexture(gl.TEXTURE_2D, ST.tex);
      gl.drawArrays(gl.TRIANGLES, 0, 6);
    }
    // 라벨(원격 플레이어 이름)
    for (const lb of labelQueue) {
      const LT = labelTexture(lb.text);
      const w = 2.3, h = w / LT.aspect;
      const x = lb.x, y = lb.y, z = lb.z;
      const rxv = rightV[0], ryv = rightV[1], rzv = rightV[2];
      const ux = M.up[0], uy = M.up[1], uz = M.up[2];
      const L = [x - rxv * w / 2 - ux * h / 2, y - ryv * w / 2 - uy * h / 2, z - rzv * w / 2 - uz * h / 2];
      const R = [x + rxv * w / 2 - ux * h / 2, y + ryv * w / 2 - uy * h / 2, z + rzv * w / 2 - uz * h / 2];
      const Tp = [x + rxv * w / 2 + ux * h / 2, y + ryv * w / 2 + uy * h / 2, z + rzv * w / 2 + uz * h / 2];
      const Lp = [x - rxv * w / 2 + ux * h / 2, y - ryv * w / 2 + uy * h / 2, z - rzv * w / 2 + uz * h / 2];
      const arr = [L[0], L[1], L[2], 0, 1, R[0], R[1], R[2], 1, 1, Tp[0], Tp[1], Tp[2], 1, 0, L[0], L[1], L[2], 0, 1, Tp[0], Tp[1], Tp[2], 1, 0, Lp[0], Lp[1], Lp[2], 0, 0];
      gl.bufferData(gl.ARRAY_BUFFER, new Float32Array(arr), gl.DYNAMIC_DRAW);
      gl.bindTexture(gl.TEXTURE_2D, LT.tex);
      gl.drawArrays(gl.TRIANGLES, 0, 6);
    }
    labelQueue.length = 0;
    gl.depthMask(true);
    gl.disable(gl.BLEND);
  };

  const labelQueue = [];
  function pushLabel(text, x, y, z) { labelQueue.push({ text, x, y, z }); }

  R3.unprojectGround = function (sx, sy) {
    // sx,sy: CSS px 화면 좌표
    if (!canvas || !M.eye) return null;
    const rect = canvas.getBoundingClientRect();
    const nx = ((sx - rect.left) / rect.width) * 2 - 1;
    const ny = 1 - ((sy - rect.top) / rect.height) * 2;
    const f = M.fwd, r = M.right, upv = M.up, tan = M.tan, aspect = M.aspect;
    const dx = f[0] + r[0] * nx * aspect * tan + upv[0] * ny * tan;
    const dy = f[1] + r[1] * nx * aspect * tan + upv[1] * ny * tan;
    const dz = f[2] + r[2] * nx * aspect * tan + upv[2] * ny * tan;
    if (Math.abs(dy) < 1e-4) return null;
    const t = (1.0 - M.eye[1]) / dy;
    if (t < 0.5 || t > 260) return null;
    return { x: M.eye[0] + dx * t, z: M.eye[2] + dz * t };
  };

  R3.dispose = function () {
    try { if (gl) { const ext = gl.getExtension('WEBGL_lose_context'); if (ext) ext.loseContext(); } } catch (e) {}
    gl = null; canvas = null; signTex = {}; labelTex = {};
  };
})();
