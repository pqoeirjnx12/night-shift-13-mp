/* 바이스 6 : 레오니다 — WebGL 3D 렌더러 v2 (외부 라이브러리 없이 raw WebGL)
   3D 차량(유선형 차체·회전 바퀴·헤드라이트 빔·언더글로우·부스트 화염), 관절 인물(팔다리 흔들림·총기·경찰 모자/제복),
   바이스 시티 해변(파도·야자수·파라솔·판자길·구조대·요트·관람차), 네온 호텔 간판/마퀴/루프 네온, 가로등 빛기둥, 야간 스카이라인. */
(function () {
  const VC6 = window.VC6;
  const U = VC6.U;
  const City = VC6.City;
  const VTYPES = VC6.VTYPE;
  const R3 = (VC6.Renderer3D = { kind: '3d' });
  let gl = null, canvas = null, CW = 0, CH = 0, scale = 1;
  let progs = {}, cityBuf, cityCount = 0, dynBuf, dynOff = {}, skyBuf, waterBuf, glowBuf, signBuf, skidBuf;
  let ruinBuf = null, ruinCount = 0, ruinVersion = -1;
  // 도시 정적 메시 안에서 건물 영역의 범위(파괴된 건물을 건너뛰고 그리기 위해)
  const staticSplit = { bStart: 0, bEnd: 0, ranges: [] };
  let glowTex, ringTex, signTex = {}, labelTex = {}, texList = [];
  let atlasTex = null, shadowTex = null, shadowBuf = null;
  let postQuad = null, post = null, postOn = true;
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
  // 차체 자세(요·피치·롤) 행렬: T(x,y,z) * Ry(-h) * Rz(pitch) * Rx(roll)
  // 로컬 +X(차량 정면/헤드라이트)가 월드 (cos h, sin h) — 물리 전진 벡터 — 를 향하도록 회전한다.
  // (Ry(θ)는 col0=(cosθ,0,-sinθ) 규약이므로 θ=-h가 되어야 +X → (cos h, 0, sin h))
  function m4car(x, y, z, h, pitch, roll) {
    const ca = Math.cos(h || 0), sa = Math.sin(h || 0);
    const cp = Math.cos(pitch || 0), sp = Math.sin(pitch || 0);
    const cr = Math.cos(roll || 0), sr = Math.sin(roll || 0);
    // col0 = R*e_x
    let x0 = ca * cp, y0 = sp, z0 = sa * cp;
    // col1 = R*e_y
    let x1 = -ca * sp * cr - sa * sr, y1 = cp * cr, z1 = -sa * sp * cr + ca * sr;
    // col2 = R*e_z
    let x2 = ca * sp * sr - sa * cr, y2 = -cp * sr, z2 = sa * sp * sr + ca * cr;
    return new Float32Array([x0, y0, z0, 0, x1, y1, z1, 0, x2, y2, z2, 0, x, y, z, 1]);
  }
  // base * T(px,py,pz) * Ry(ry) * Rz(rz) * S(sx,sy,sz)  — 한 번에 계산
  function xform(base, px, py, pz, ry, rz, sx, sy, sz) {
    const ca = Math.cos(ry || 0), sa = Math.sin(ry || 0);
    const cb = Math.cos(rz || 0), sb = Math.sin(rz || 0);
    const sX = sx == null ? 1 : sx, sY = sy == null ? sX : sy, sZ = sz == null ? sX : sz;
    const r00 = ca * cb, r10 = sb, r20 = -sa * cb;
    const r01 = -ca * sb, r11 = cb, r21 = sa * sb;
    const r02 = sa, r12 = 0, r22 = ca;
    const b0x = base[0], b0y = base[1], b0z = base[2];
    const b1x = base[4], b1y = base[5], b1z = base[6];
    const b2x = base[8], b2y = base[9], b2z = base[10];
    const o = new Float32Array(16);
    o[0] = (b0x * r00 + b1x * r10 + b2x * r20) * sX; o[1] = (b0y * r00 + b1y * r10 + b2y * r20) * sX; o[2] = (b0z * r00 + b1z * r10 + b2z * r20) * sX; o[3] = 0;
    o[4] = (b0x * r01 + b1x * r11 + b2x * r21) * sY; o[5] = (b0y * r01 + b1y * r11 + b2y * r21) * sY; o[6] = (b0z * r01 + b1z * r11 + b2z * r21) * sY; o[7] = 0;
    o[8] = (b0x * r02 + b1x * r12 + b2x * r22) * sZ; o[9] = (b0y * r02 + b1y * r12 + b2y * r22) * sZ; o[10] = (b0z * r02 + b1z * r12 + b2z * r22) * sZ; o[11] = 0;
    o[12] = base[12] + b0x * px + b1x * py + b2x * pz;
    o[13] = base[13] + b0y * px + b1y * py + b2y * pz;
    o[14] = base[14] + b0z * px + b1z * py + b2z * pz;
    o[15] = 1;
    return o;
  }

  // 관절 파츠용: base * T(pos) * Ry*Rz*Rx
  function m4part(base, px, py, pz, rx, ry, rz, sc) {
    const cx = Math.cos(rx || 0), sx = Math.sin(rx || 0);
    const cy = Math.cos(ry || 0), sy = Math.sin(ry || 0);
    const cz = Math.cos(rz || 0), sz = Math.sin(rz || 0);
    const r00 = cy * cz, r01 = -cy * sz * cx + sy * sx, r02 = cy * sz * sx + sy * cx;
    const r10 = sz, r11 = cz * cx, r12 = -cz * sx;
    const r20 = -sy * cz, r21 = sy * sz * cx + cy * sx, r22 = -sy * sz * sx + cy * cx;
    const s = sc == null ? 1 : sc;
    const b0x = base[0], b0y = base[1], b0z = base[2];
    const b1x = base[4], b1y = base[5], b1z = base[6];
    const b2x = base[8], b2y = base[9], b2z = base[10];
    const o = new Float32Array(16);
    o[0] = (b0x * r00 + b1x * r10 + b2x * r20) * s; o[1] = (b0y * r00 + b1y * r10 + b2y * r20) * s; o[2] = (b0z * r00 + b1z * r10 + b2z * r20) * s; o[3] = 0;
    o[4] = (b0x * r01 + b1x * r11 + b2x * r21) * s; o[5] = (b0y * r01 + b1y * r11 + b2y * r21) * s; o[6] = (b0z * r01 + b1z * r11 + b2z * r21) * s; o[7] = 0;
    o[8] = (b0x * r02 + b1x * r12 + b2x * r22) * s; o[9] = (b0y * r02 + b1y * r12 + b2y * r22) * s; o[10] = (b0z * r02 + b1z * r12 + b2z * r22) * s; o[11] = 0;
    o[12] = base[12] + b0x * px + b1x * py + b2x * pz;
    o[13] = base[13] + b0y * px + b1y * py + b2y * pz;
    o[14] = base[14] + b0z * px + b1z * py + b2z * pz;
    o[15] = 1;
    return o;
  }
  const rotXY = (ang, x, y) => [x * Math.cos(ang) - y * Math.sin(ang), x * Math.sin(ang) + y * Math.cos(ang)];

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
    attribute vec2 aUV; attribute float aTile;
    uniform mat4 uProj, uView, uModel; uniform vec3 uCam;
    varying vec3 vCol; varying float vFog; varying float vShine;
    varying vec2 vTexUV; varying float vTexAmt; varying float vTexFade;
    uniform vec3 uAmbient, uSunCol, uLightDir, uFogCol, uTint, uTint2, uSkyCol;
    uniform float uGlow, uSunInt, uFogNear, uFogFar, uTileN, uWet;
    void main(){
      vec4 wp = uModel * vec4(aPos, 1.0);
      vec3 n = normalize(mat3(uModel[0].xyz, uModel[1].xyz, uModel[2].xyz) * aNrm);
      vec3 base = aPaint > 1.5 ? uTint2 : mix(aCol, uTint, aPaint);
      float ndl = max(dot(n, uLightDir), 0.0);
      float hemi = n.y * 0.5 + 0.5;
      vec3 amb = uAmbient * (0.64 + 0.34 * hemi) + uSkyCol * hemi * 0.05;
      vec3 lit = base * (amb + uSunCol * uSunInt * ndl);
      // 페인트(차체) 광택 + 약한 프레넬 림
      vec3 vd = normalize(uCam - wp.xyz);
      vec3 hvec = normalize(uLightDir + vd);
      float isPaint = (aPaint > 0.5 && aPaint < 1.5) ? 1.0 : 0.0;
      float spec = pow(max(dot(n, hvec), 0.0), 46.0) * (0.08 + 1.05 * isPaint);
      float fres = pow(1.0 - max(dot(n, vd), 0.0), 3.0) * (0.04 + 0.22 * isPaint);
      lit += uSunCol * uSunInt * spec * 1.15 + (uSkyCol * 0.35 + uSunCol * 0.2) * fres;
      // 젖은 노면: 하늘 반사 + 어두운 아스팔트 + 젖은 광택
      float groundK = uWet * smoothstep(0.55, 0.95, n.y);
      lit = mix(lit, lit * 0.42 + uSkyCol * 1.05 + uSunCol * 0.16, groundK * 0.72);
      float em = clamp(aEmis * uGlow, 0.0, 1.0);
      vec3 emc = base * 1.45 + vec3(0.07) * aEmis;
      vec3 col = mix(lit, emc, em);
      float d = length(wp.xyz - uCam);
      vFog = clamp((d - uFogNear) / (uFogFar - uFogNear), 0.0, 1.0);
      vCol = col;
      // 텍스처 아틀라스: 타일 내부에서 반복 (UV는 월드 좌표 기준)
      float tAmt = step(0.0, aTile);
      float tIdx = max(aTile, 0.0);
      vec2 tOff = vec2(mod(tIdx, 8.0), floor(tIdx / 8.0 + 0.001));
      vTexUV = (tOff + 0.0035 + fract(aUV) * 0.9930) * uTileN;
      vTexAmt = tAmt;
      vTexFade = smoothstep(45.0, 135.0, d);
      vShine = (aPaint > 0.18 && aPaint < 0.55) ? 1.0 : 0.0;
      gl_Position = uProj * uView * wp;
    }`;
  const FS_MAIN = `
    precision mediump float;
    varying vec3 vCol; varying float vFog; varying float vShine;
    varying vec2 vTexUV; varying float vTexAmt; varying float vTexFade;
    uniform vec3 uFogCol; uniform sampler2D uAtlas; uniform float uTexTime;
    void main(){
      vec3 c = vCol;
      if (vTexAmt > 0.5) {
        vec3 t = texture2D(uAtlas, vTexUV).rgb;
        // 원거리: 디테일 대신 평균 밝기로 (반짝임 방지)
        float avg = (t.r + t.g + t.b) * 0.3333;
        t = mix(t, vec3(avg * 0.92 + 0.30), vTexFade * 0.85);
        c *= t * 1.55;
      }
      gl_FragColor = vec4(mix(c, uFogCol, vFog * 0.95), 1.0);
    }`;

  // ---- 후처리: 블룸(밝은 부분 추출→블러) + 톤매핑/색보정 ----
  const VS_POST = `
    attribute vec2 aP; varying vec2 vUV;
    void main(){ vUV = aP * 0.5 + 0.5; gl_Position = vec4(aP, 0.0, 1.0); }`;
  const FS_BRIGHT = `
    precision mediump float;
    varying vec2 vUV; uniform sampler2D uTex; uniform vec2 uPx; uniform float uThresh, uKnee;
    void main(){
      vec3 c = vec3(0.0);
      // 4탭 다운샘플
      c += texture2D(uTex, vUV + vec2(-uPx.x, -uPx.y)).rgb;
      c += texture2D(uTex, vUV + vec2( uPx.x, -uPx.y)).rgb;
      c += texture2D(uTex, vUV + vec2(-uPx.x,  uPx.y)).rgb;
      c += texture2D(uTex, vUV + vec2( uPx.x,  uPx.y)).rgb;
      c *= 0.25;
      float l = dot(c, vec3(0.2126, 0.7152, 0.0722));
      float k = max(0.0, l - uThresh) / max(uKnee, 0.001);
      k = k / (1.0 + k);
      gl_FragColor = vec4(c * k, 1.0);
    }`;
  const FS_BLUR = `
    precision mediump float;
    varying vec2 vUV; uniform sampler2D uTex; uniform vec2 uDir;
    void main(){
      vec3 c = texture2D(uTex, vUV).rgb * 0.227027;
      c += texture2D(uTex, vUV + uDir * 1.3846).rgb * 0.316216;
      c += texture2D(uTex, vUV - uDir * 1.3846).rgb * 0.316216;
      c += texture2D(uTex, vUV + uDir * 3.2308).rgb * 0.070270;
      c += texture2D(uTex, vUV - uDir * 3.2308).rgb * 0.070270;
      gl_FragColor = vec4(c, 1.0);
    }`;
  const FS_COMP = `
    precision mediump float;
    varying vec2 vUV;
    uniform sampler2D uScene, uBloom;
    uniform float uBloomAmt, uExposure, uNight, uTime, uSat, uVig;
    float hash(vec2 p){ return fract(sin(dot(p, vec2(41.0, 289.0))) * 45758.5453); }
    void main(){
      vec3 c = texture2D(uScene, vUV).rgb;
      vec3 b = texture2D(uBloom, vUV).rgb;
      c += b * uBloomAmt;
      c *= uExposure;
      // ACES 근사 톤매핑
      c = (c * (2.51 * c + 0.03)) / (c * (2.43 * c + 0.59) + 0.14);
      // 색보정: 그림자 차갑게 / 하이라이트 따뜻하게
      float l = dot(c, vec3(0.2126, 0.7152, 0.0722));
      c = mix(c, c * vec3(0.92, 0.97, 1.10), (1.0 - l) * 0.45);
      c = mix(c, c * vec3(1.07, 1.01, 0.93), l * 0.45);
      // 채도
      c = mix(vec3(l), c, uSat);
      // 약간의 흑백 리프트(색 짓누름)
      c = c * 0.96 + vec3(0.022, 0.020, 0.034);
      // 비네트
      vec2 q = vUV - 0.5;
      float v = smoothstep(0.86, 0.24, length(q * vec2(1.05, 1.15)) * 1.32);
      c *= mix(1.0 - uVig, 1.0, v);
      // 필름 그레인
      float g = hash(vUV * 840.0 + fract(uTime) * 91.7) - 0.5;
      c += g * 0.018;
      gl_FragColor = vec4(c, 1.0);
    }`;

  const VS_SKY = `
    attribute vec2 aP; varying vec2 vN;
    void main(){ vN = aP; gl_Position = vec4(aP, 0.0, 1.0); }`;
  const FS_SKY = `
    precision highp float;
    varying vec2 vN;
    uniform vec3 uFwd, uRight, uUp, uTop, uHorizon, uSunCol, uSunDir, uFogCol, uGlowH;
    uniform float uTan, uAspect, uSunVis, uNight, uTime;
    float hash(vec3 p){ return fract(sin(dot(p, vec3(12.9898, 78.233, 37.719))) * 43758.5453); }
    float h2(vec2 p){ return fract(sin(dot(p, vec2(127.1, 311.7))) * 43758.5453); }
    float vn(vec2 p){ vec2 i = floor(p), f = fract(p); f = f * f * (3.0 - 2.0 * f);
      return mix(mix(h2(i), h2(i + vec2(1.0, 0.0)), f.x), mix(h2(i + vec2(0.0, 1.0)), h2(i + vec2(1.0, 1.0)), f.x), f.y); }
    float fbm(vec2 p){ float a = 0.5, s = 0.0; for (int i = 0; i < 4; i++){ s += a * vn(p); p *= 2.03; a *= 0.5; } return s; }
    void main(){
      vec3 dir = normalize(uFwd + uRight * (vN.x * uAspect * uTan) + uUp * (vN.y * uTan));
      float h = dir.y;
      vec3 col = mix(uHorizon, uTop, pow(clamp(h * 1.35 + 0.04, 0.0, 1.0), 0.55));
      if (h < 0.0) col = mix(uHorizon, uFogCol, clamp(-h * 5.0, 0.0, 1.0));
      float sd = max(dot(dir, uSunDir), 0.0);
      col += uSunCol * (pow(sd, 650.0) * 4.2 + pow(sd, 28.0) * 0.44 + pow(sd, 5.0) * 0.16) * uSunVis;
      // 달
      float moon = smoothstep(0.45, 0.95, uNight);
      float md = max(dot(dir, normalize(vec3(-0.32, 0.50, -0.46))), 0.0);
      col += vec3(0.84, 0.90, 1.0) * (pow(md, 1500.0) * 3.0 + pow(md, 100.0) * 0.26 + pow(md, 12.0) * 0.06) * moon;
      // 지평선 도시 불빛
      col += uGlowH * exp(-abs(h) * 14.0);
      if (uNight > 0.02) {
        vec3 sp = floor(dir * 210.0);
        float n = hash(sp);
        float star = step(0.9970, n) * smoothstep(0.0, 0.3, h) * uNight;
        float tw = 0.6 + 0.4 * sin(uTime * 3.0 + n * 90.0);
        vec3 sc = mix(vec3(0.9, 0.95, 1.0), vec3(1.0, 0.85, 0.7), step(0.5, fract(n * 71.3)));
        col += sc * star * tw * (0.65 + 0.8 * fract(n * 37.0));
        float mw = exp(-pow(dot(dir, normalize(vec3(0.35, 0.42, -0.84))) * 3.4, 2.0));
        col += vec3(0.14, 0.12, 0.3) * mw * 0.10 * uNight;
      }
      // 움직이는 FBM 구름 (낮엔 하얗게, 노을엔 핑크·주황, 밤엔 짙은 남색)
      if (h > 0.008) {
        vec2 uv = dir.xz / (h + 0.22) * 1.45 + vec2(uTime * 0.006, uTime * 0.002);
        float n = fbm(uv);
        float c = smoothstep(0.50, 0.80, n) * smoothstep(0.008, 0.18, h) * 0.92;
        float sunK = pow(sd, 3.0);
        vec3 dayC = mix(vec3(0.97, 0.97, 0.99), uSunCol * 1.05 + vec3(0.1), sunK * 0.55 + (1.0 - smoothstep(0.1, 0.5, uSunVis * 0.9)) * 0.0);
        vec3 sunC = mix(uHorizon * 1.02 + vec3(0.10, 0.02, 0.05), vec3(1.0, 0.62, 0.46), sunK * 0.6);
        vec3 nightC = vec3(0.11, 0.12, 0.22);
        // uSunVis 가 낮음(노을/밤)일수록 따뜻한 색 구름
        float dusk = clamp(1.0 - uSunVis, 0.0, 1.0) * (1.0 - uNight * 0.75);
        vec3 cc = mix(dayC, sunC, dusk * 0.85);
        cc = mix(cc, nightC, uNight * 0.92);
        col = mix(col, cc, c * 0.82);
      }
      // 그라데이션 밴딩 제거용 디더
      float dth = fract(sin(dot(gl_FragCoord.xy + uTime * 13.0, vec2(12.9898, 78.233))) * 43758.5453);
      col += (dth - 0.5) * 0.012;
      gl_FragColor = vec4(col, 1.0);
    }`;

  const VS_SKY2 = VS_SKY;
  function VS_WATER_S() {
    return `
    attribute vec3 aPos; uniform mat4 uProj, uView;
    varying vec2 vXZ;
    void main(){ vec4 wp = vec4(aPos, 1.0); vXZ = aPos.xz; gl_Position = uProj * uView * wp; }`;
  }
  const VS_WATER = VS_WATER_S();
  const FS_WATER = `
    precision mediump float;
    varying vec2 vXZ;
    uniform float uTime, uNight, uFogNear, uFogFar; uniform vec3 uFogCol, uCam, uSunDir, uSunCol;
    void main(){
      float x = vXZ.x, z = vXZ.y;
      float shore = smoothstep(114.0, 168.0, x);
      vec3 shallow = vec3(0.09, 0.46, 0.50);
      vec3 mid = vec3(0.03, 0.20, 0.38);
      vec3 deep = vec3(0.008, 0.055, 0.20);
      vec3 col = mix(shallow, mid, smoothstep(0.0, 0.45, shore));
      col = mix(col, deep, smoothstep(0.3, 1.0, shore));
      float w1 = sin(x * 0.27 + uTime * 1.5 + sin(z * 0.16 + uTime * 0.7) * 2.0);
      float w2 = sin(z * 0.8 + x * 0.22 + uTime * 2.2);
      float w3 = sin(z * 1.9 - x * 0.5 + uTime * 3.1 + sin(x * 0.3) * 1.5);
      col += vec3(0.05, 0.09, 0.11) * (w1 * 0.5 + w2 * 0.28 + w3 * 0.12);
      float glit = pow(max(sin(x * 1.15 + uTime * 2.6) * sin(z * 0.9 - uTime * 1.7), 0.0), 8.0);
      float glit2 = pow(max(sin(x * 2.4 - uTime * 3.4) * sin(z * 1.7 + uTime * 2.3), 0.0), 12.0);
      col += uSunCol * (glit * 0.75 + glit2 * 0.55) * (1.0 - uNight * 0.7) * (0.3 + shore * 0.7);
      col += vec3(0.5, 0.65, 1.0) * glit2 * uNight * 0.26;
      // 파도 거품 여러 겹
      float sw = sin(z * 0.33 + uTime * 0.35);
      float foamBand = 1.0 - smoothstep(114.0, 124.0, x);
      float foam = smoothstep(0.5, 0.92, sin(x * 1.25 - uTime * 2.4 + sw * 2.2)) * foamBand;
      float wash = 1.0 - smoothstep(114.0, 117.4 + sin(z * 0.4 + uTime * 0.6) * 1.2, x);
      col = mix(col, vec3(0.96, 0.98, 1.0), clamp(foam * 0.9 + wash * 0.5, 0.0, 1.0));
      float foam2 = smoothstep(0.72, 0.96, sin(x * 0.62 - uTime * 1.15 + sin(z * 0.21 + uTime * 0.4) * 2.6)) * smoothstep(118.0, 128.0, x) * (1.0 - smoothstep(160.0, 220.0, x));
      col = mix(col, vec3(0.85, 0.96, 1.0), foam2 * 0.40);
      col += vec3(0.95, 0.42, 0.32) * (1.0 - shore) * (0.14 - uNight * 0.10) * (0.5 + 0.5 * w1);
      col += vec3(0.2, 0.07, 0.3) * uNight * 0.22;
      col *= mix(1.0, 0.58, uNight);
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
    varying vec2 vUV; varying float vD; uniform sampler2D uTex; uniform float uAlpha, uFogNear, uFogFar, uGlow, uTime, uSeed;
    void main(){
      vec4 t = texture2D(uTex, vUV);
      float flick = 0.90 + 0.10 * sin(uTime * 13.0 + uSeed) * sin(uTime * 3.1 + uSeed * 2.0);
      if (fract(uSeed * 0.137) > 0.74) flick *= (0.55 + 0.45 * step(0.35, fract(sin(floor(uTime * 9.0 + uSeed)) * 43758.5)));
      float fog = clamp((vD - uFogNear) / (uFogFar - uFogNear), 0.0, 1.0);
      gl_FragColor = vec4(t.rgb * (0.55 + 0.60 * uGlow) * flick, t.a * uAlpha * (1.0 - fog * 0.75));
    }`;

  // ================= 지오메트리 빌더 =================
  function Geo() { this.v = []; }
  const GP = Geo.prototype;
  GP.vert = function (x, y, z, nx, ny, nz, c, emis, paint, u, v, tile) {
    this.v.push(x, y, z, nx, ny, nz, c[0], c[1], c[2], emis || 0, paint || 0, u || 0, v || 0, tile == null ? -1 : tile);
  };
  GP.triN = function (a, b, c, n, col, emis, paint) {
    this.vert(a[0], a[1], a[2], n[0], n[1], n[2], col, emis, paint);
    this.vert(b[0], b[1], b[2], n[0], n[1], n[2], col, emis, paint);
    this.vert(c[0], c[1], c[2], n[0], n[1], n[2], col, emis, paint);
  };
  GP.quad = function (a, b, c, d, n, col, emis, paint) {
    this.triN(a, b, c, n, col, emis, paint);
    this.triN(a, c, d, n, col, emis, paint);
  };
  // 월드 좌표 기반 자동 UV (벽은 수평축·높이, 바닥은 x·z)
  function autoUV(p, n, scale) {
    const s = scale || 4;
    if (Math.abs(n[1]) > 0.6) return [p[0] / s, p[2] / s];
    if (Math.abs(n[0]) > 0.5) return [p[2] / s, p[1] / s];
    return [p[0] / s, p[1] / s];
  }
  function pushT(g, p, n, col, emis, paint, tile, scale) {
    const uv = autoUV(p, n, scale);
    g.vert(p[0], p[1], p[2], n[0], n[1], n[2], col, emis, paint, uv[0], uv[1], tile);
  }
  // 텍스처를 입힌 쿼드 (월드 좌표 UV)
  GP.quadT = function (a, b, c, d, n, col, emis, paint, tile, scale) {
    pushT(this, a, n, col, emis, paint, tile, scale);
    pushT(this, b, n, col, emis, paint, tile, scale);
    pushT(this, c, n, col, emis, paint, tile, scale);
    pushT(this, a, n, col, emis, paint, tile, scale);
    pushT(this, c, n, col, emis, paint, tile, scale);
    pushT(this, d, n, col, emis, paint, tile, scale);
  };
  // 텍스처 박스 (6면). skip: 'y'면 제외 같은 옵션은 faces 문자열로 지정 ('nswe','t','b')
  GP.boxTex = function (x0, x1, y0, y1, z0, z1, tile, scale, col, emis, paint, faces) {
    emis = emis || 0; paint = paint || 0;
    const f = faces || 'nswebt';
    if (f.indexOf('t') >= 0) this.quadT([x0, y1, z0], [x0, y1, z1], [x1, y1, z1], [x1, y1, z0], [0, 1, 0], col, emis, paint, tile, scale);
    if (f.indexOf('b') >= 0) this.quadT([x0, y0, z0], [x1, y0, z0], [x1, y0, z1], [x0, y0, z1], [0, -1, 0], col, emis, paint, tile, scale);
    if (f.indexOf('e') >= 0) this.quadT([x1, y0, z0], [x1, y1, z0], [x1, y1, z1], [x1, y0, z1], [1, 0, 0], col, emis, paint, tile, scale);
    if (f.indexOf('w') >= 0) this.quadT([x0, y0, z0], [x0, y0, z1], [x0, y1, z1], [x0, y1, z0], [-1, 0, 0], col, emis, paint, tile, scale);
    if (f.indexOf('s') >= 0) this.quadT([x0, y0, z1], [x1, y0, z1], [x1, y1, z1], [x0, y1, z1], [0, 0, 1], col, emis, paint, tile, scale);
    if (f.indexOf('n') >= 0) this.quadT([x0, y0, z0], [x0, y1, z0], [x1, y1, z0], [x1, y0, z0], [0, 0, -1], col, emis, paint, tile, scale);
  };
  GP.quadAuto = function (a, b, c, d, col, emis, paint) {
    const ux = b[0] - a[0], uy = b[1] - a[1], uz = b[2] - a[2], vx = d[0] - a[0], vy = d[1] - a[1], vz = d[2] - a[2];
    let nx = uy * vz - uz * vy, ny = uz * vx - ux * vz, nz = ux * vy - uy * vx;
    const l = Math.hypot(nx, ny, nz) || 1;
    this.quad(a, b, c, d, [nx / l, ny / l, nz / l], col, emis, paint);
  };
  GP.box = function (x0, x1, y0, y1, z0, z1, col, emis, paint) {
    emis = emis || 0; paint = paint || 0;
    this.quad([x0, y1, z0], [x0, y1, z1], [x1, y1, z1], [x1, y1, z0], [0, 1, 0], col, emis, paint);
    this.quad([x0, y0, z0], [x1, y0, z0], [x1, y0, z1], [x0, y0, z1], [0, -1, 0], col, emis, paint);
    this.quad([x1, y0, z0], [x1, y1, z0], [x1, y1, z1], [x1, y0, z1], [1, 0, 0], col, emis, paint);
    this.quad([x0, y0, z0], [x0, y0, z1], [x0, y1, z1], [x0, y1, z0], [-1, 0, 0], col, emis, paint);
    this.quad([x0, y0, z1], [x1, y0, z1], [x1, y1, z1], [x0, y1, z1], [0, 0, 1], col, emis, paint);
    this.quad([x0, y0, z0], [x0, y1, z0], [x1, y1, z0], [x1, y0, z0], [0, 0, -1], col, emis, paint);
  };
  GP.boxRot = function (cx, cy, cz, sx, sy, sz, yaw, col, emis, paint) {
    const c = Math.cos(yaw), s = Math.sin(yaw);
    const P = (lx, ly, lz) => [cx + lx * c - lz * s, cy + ly, cz + lx * s + lz * c];
    const hx = sx / 2, hy = sy / 2, hz = sz / 2;
    const N = (nx, ny, nz) => [nx * c - nz * s, ny, nx * s + nz * c];
    const b = [P(-hx, -hy, -hz), P(hx, -hy, -hz), P(hx, -hy, hz), P(-hx, -hy, hz)];
    const t = [P(-hx, hy, -hz), P(hx, hy, -hz), P(hx, hy, hz), P(-hx, hy, hz)];
    this.quad(t[0], t[3], t[2], t[1], N(0, 1, 0), col, emis, paint);
    this.quad(b[0], b[1], b[2], b[3], N(0, -1, 0), col, emis, paint);
    this.quad(b[1], t[1], t[2], b[2], N(1, 0, 0), col, emis, paint);
    this.quad(b[3], t[3], t[0], b[0], N(-1, 0, 0), col, emis, paint);
    this.quad(b[2], t[2], t[3], b[3], N(0, 0, 1), col, emis, paint);
    this.quad(b[0], t[0], t[1], b[1], N(0, 0, -1), col, emis, paint);
  };
  // 8코너 임의 육면체: b/t = [x0z0, x1z0, x1z1, x0z1]
  GP.hexa = function (b, t, col, emis, paint) {
    this.quadAuto(b[0], b[1], b[2], b[3], col, emis, paint);
    this.quadAuto(t[0], t[3], t[2], t[1], col, emis, paint);
    this.quadAuto(b[0], t[0], t[1], b[1], col, emis, paint);
    this.quadAuto(b[1], t[1], t[2], b[2], col, emis, paint);
    this.quadAuto(b[2], t[2], t[3], b[3], col, emis, paint);
    this.quadAuto(b[3], t[3], t[0], b[0], col, emis, paint);
  };
  GP.frustum = function (x0, x1, z0, z1, y0, tx0, tx1, tz0, tz1, y1, col, emis, paint) {
    this.hexa([[x0, y0, z0], [x1, y0, z0], [x1, y0, z1], [x0, y0, z1]], [[tx0, y1, tz0], [tx1, y1, tz0], [tx1, y1, tz1], [tx0, y1, tz1]], col, emis, paint);
  };
  // 축 방향 원기둥 (r0: -len/2 쪽, r1: +len/2 쪽)
  GP.cyl = function (axis, cx, cy, cz, r0, r1, len, seg, col, emis, paint, noCaps) {
    let A, Uv, Vv;
    if (axis === 'z') { A = [0, 0, 1]; Uv = [1, 0, 0]; Vv = [0, 1, 0]; }
    else if (axis === 'x') { A = [1, 0, 0]; Uv = [0, 1, 0]; Vv = [0, 0, 1]; }
    else { A = [0, 1, 0]; Uv = [0, 0, 1]; Vv = [1, 0, 0]; }
    const h = len / 2;
    const P = (r, i, s) => {
      const a = (i / seg) * Math.PI * 2, cu = Math.cos(a), si = Math.sin(a);
      return [cx + (Uv[0] * cu + Vv[0] * si) * r + A[0] * s, cy + (Uv[1] * cu + Vv[1] * si) * r + A[1] * s, cz + (Uv[2] * cu + Vv[2] * si) * r + A[2] * s];
    };
    const Nn = (i) => {
      const a = (i / seg) * Math.PI * 2, cu = Math.cos(a), si = Math.sin(a);
      const nx = Uv[0] * cu + Vv[0] * si, ny = Uv[1] * cu + Vv[1] * si, nz = Uv[2] * cu + Vv[2] * si;
      const l = Math.hypot(nx, ny, nz) || 1;
      return [nx / l, ny / l, nz / l];
    };
    for (let i = 0; i < seg; i++) {
      const a0 = P(r0, i, -h), a1 = P(r0, i + 1, -h), b0 = P(r1, i, h), b1 = P(r1, i + 1, h);
      this.quad(a0, a1, b1, b0, Nn(i + 0.5), col, emis, paint);
    }
    if (!noCaps) {
      const negA = [-A[0], -A[1], -A[2]];
      const c0 = [cx - A[0] * h, cy - A[1] * h, cz - A[2] * h];
      const c1 = [cx + A[0] * h, cy + A[1] * h, cz + A[2] * h];
      for (let i = 0; i < seg; i++) {
        this.triN(c0, P(r0, i + 1, -h), P(r0, i, -h), negA, col, emis, paint);
        this.triN(c1, P(r0, i, h), P(r0, i + 1, h), A, col, emis, paint);
      }
    }
  };
  // 구/타원체
  GP.sphere = function (cx, cy, cz, rx, ry, rz, seg, rings, col, emis, paint) {
    const pt = (i, j) => {
      const a = (i / seg) * Math.PI * 2, b = (j / rings) * Math.PI;
      const sy = Math.cos(b), sr = Math.sin(b), sx = Math.cos(a) * sr, sz = Math.sin(a) * sr;
      return { p: [cx + sx * rx, cy + sy * ry, cz + sz * rz], n: [sx / rx, sy / ry, sz / rz] };
    };
    const nrm = (x, y, z) => { const l = Math.hypot(x, y, z) || 1; return [x / l, y / l, z / l]; };
    for (let j = 0; j < rings; j++) for (let i = 0; i < seg; i++) {
      const a = pt(i, j), b = pt(i + 1, j), c = pt(i + 1, j + 1), d = pt(i, j + 1);
      const n = nrm(a.n[0] + b.n[0] + c.n[0] + d.n[0], a.n[1] + b.n[1] + c.n[1] + d.n[1], a.n[2] + b.n[2] + c.n[2] + d.n[2]);
      this.triN(a.p, b.p, c.p, n, col, emis, paint); this.triN(a.p, c.p, d.p, n, col, emis, paint);
    }
  };
  // 두 점 사이 직육면체 빔 (관람차 살/철골/안테나)
  GP.beam = function (p0, p1, tw, th, col, emis, paint) {
    let dx = p1[0] - p0[0], dy = p1[1] - p0[1], dz = p1[2] - p0[2];
    const L = Math.hypot(dx, dy, dz) || 1; dx /= L; dy /= L; dz /= L;
    let ux = 0, uy = 1, uz = 0;
    if (Math.abs(dy) > 0.92) { ux = 1; uy = 0; uz = 0; }
    let sx = dy * uz - dz * uy, sy = dz * ux - dx * uz, sz = dx * uy - dy * ux;
    let sl = Math.hypot(sx, sy, sz) || 1; sx /= sl; sy /= sl; sz /= sl;
    const u2x = sy * dz - sz * dy, u2y = sz * dx - sx * dz, u2z = sx * dy - sy * dx;
    const hw = tw / 2, hh = th / 2;
    const C = (p, a, b) => [p[0] + sx * a + u2x * b, p[1] + sy * a + u2y * b, p[2] + sz * a + u2z * b];
    const a0 = C(p0, -hw, -hh), a1 = C(p0, hw, -hh), a2 = C(p0, hw, hh), a3 = C(p0, -hw, hh);
    const b0 = C(p1, -hw, -hh), b1 = C(p1, hw, -hh), b2 = C(p1, hw, hh), b3 = C(p1, -hw, hh);
    const nS = [sx, sy, sz], nU = [u2x, u2y, u2z], nD = [dx, dy, dz];
    const nUneg = [-u2x, -u2y, -u2z], nSneg = [-sx, -sy, -sz], nDneg = [-dx, -dy, -dz];
    this.quad(a0, b0, b1, a1, nUneg, col, emis, paint);
    this.quad(a3, a2, b2, b3, nU, col, emis, paint);
    this.quad(a0, a3, b3, b0, nSneg, col, emis, paint);
    this.quad(a1, b1, b2, a2, nS, col, emis, paint);
    this.quad(a0, a1, a2, a3, nDneg, col, emis, paint);
    this.quad(b0, b3, b2, b1, nD, col, emis, paint);
  };

  // ================= 정적 도시 메시 =================
  function buildCity() {
    const g = new Geo();
    const RX = City.RX, RZ = City.RZ;
    const TX = VC6.TexAtlas.ID;
    const groundC = [0.30, 0.30, 0.32], roadC = [0.40, 0.40, 0.45], walkC = [0.36, 0.35, 0.34], lotC = [0.34, 0.34, 0.37];
    const sandC = [0.80, 0.755, 0.645], wetC = [0.66, 0.60, 0.50], grassC = [0.62, 0.86, 0.46], lineC = [0.96, 0.82, 0.22], whiteC = [0.84, 0.84, 0.88];
    const harborC = [0.66, 0.66, 0.70], woodC = [0.52, 0.44, 0.34], woodD = [0.29, 0.18, 0.1], woodL = [0.68, 0.52, 0.34];
    // 지면 (내륙 바탕 — 자갈/흙)
    flat(g, -230, City.SAND_X0, -230, 230, 0, groundC, 0, 22, TX.CONCRETE, 7);
    // 모래사장 (마른 모래 → 젖은 모래)
    flat(g, City.SAND_X0, City.OCEAN_X, -230, 230, 0.012, sandC, 0, 16, TX.SAND, 5);
    flat(g, 104, City.OCEAN_X, -230, 230, 0.016, [0.86, 0.80, 0.68], 0, 16, TX.SAND, 5);
    flat(g, 110, City.OCEAN_X, -230, 230, 0.02, wetC, 0, 14, TX.SAND_WET, 4.5);
    // 해변 판자길 (오션 드라이브 옆)
    const bw0 = 96.0, bw1 = 99.2;
    flat(g, bw0, bw1, -132, 132, 0.04, woodC, 0, 20, TX.WOOD, 3.2);
    for (let z = -132; z < 132; z += 1.6) {
      g.quad([bw0, 0.048, z], [bw0, 0.048, z + 0.08], [bw1, 0.048, z + 0.08], [bw1, 0.048, z], [0, 1, 0], woodD, 0);
    }
    g.box(bw0 - 0.06, bw0 + 0.02, 0.04, 0.16, -132, 132, woodL, 0);
    // 도로 (아스팔트 결)
    for (const rx of RX) {
      flat(g, rx - 6, rx + 6, -132, 132, 0.03, roadC, 0, 12, TX.ASPHALT, 7);
    }
    for (const rz of RZ) {
      flat(g, -156, 96, rz - 6, rz + 6, 0.03, roadC, 0, 12, TX.ASPHALT, 7);
    }
    // 항구 콘크리트
    flat(g, -160, 62, 126, 182, 0.028, harborC, 0, 16, TX.CONCRETE, 6);
    flat(g, -160, 60, 120.5, 127.5, 0.03, roadC, 0, 12, TX.ASPHALT, 7);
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
    // 블록: 인도 + 로트 + 공원
    for (let i = 0; i < RX.length - 1; i++) {
      for (let j = 0; j < RZ.length - 1; j++) {
        const o = City.outer(i, j), l = City.lot(i, j);
        const y = 0.06;
        g.quadT([o.x0, y, o.z0], [o.x0, y, o.z1], [o.x1, y, o.z1], [o.x1, y, o.z0], [0, 1, 0], walkC, 0, 0, TX.SIDEWALK, 4.2);
        const isPark = i === 4 && j === 2;
        if (isPark) {
          g.quadT([l.x0, y + 0.01, l.z0], [l.x0, y + 0.01, l.z1], [l.x1, y + 0.01, l.z1], [l.x1, y + 0.01, l.z0], [0, 1, 0], grassC, 0, 0, TX.GRASS, 6);
          const cx = (l.x0 + l.x1) / 2, cz = (l.z0 + l.z1) / 2, pathC = [0.92, 0.86, 0.74];
          g.quadT([l.x0, y + 0.02, cz - 1.3], [l.x0, y + 0.02, cz + 1.3], [l.x1, y + 0.02, cz + 1.3], [l.x1, y + 0.02, cz - 1.3], [0, 1, 0], pathC, 0, 0, TX.STONE, 3);
          g.quadT([cx - 1.3, y + 0.02, l.z0], [cx - 1.3, y + 0.02, l.z1], [cx + 1.3, y + 0.02, l.z1], [cx + 1.3, y + 0.02, l.z0], [0, 1, 0], pathC, 0, 0, TX.STONE, 3);
        } else {
          g.quadT([l.x0, y + 0.005, l.z0], [l.x0, y + 0.005, l.z1], [l.x1, y + 0.005, l.z1], [l.x1, y + 0.005, l.z0], [0, 1, 0], lotC, 0, 0, TX.ASPHALT_LOT, 6);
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
    staticSplit.bStart = g.v.length / 14;
    staticSplit.ranges = [];
    for (const b of City.buildings) {
      const v0 = g.v.length / 14;
      buildBuildingGeo(g, b);
      staticSplit.ranges.push([v0, g.v.length / 14 - v0]);
    }
    staticSplit.bEnd = g.v.length / 14;

    // ---- 건물 실내 입구 구조물 (문틀 · 네온 · 지하철 입구) ----
    if (VC6.Interior && VC6.Interior.buildCityGeo) {
      try { VC6.Interior.buildCityGeo(g, TX); } catch (e) { console.error('interior city geo:', e); }
    }

    // ---- 부두(피어) ----
    const P = City.PIER, dy = P.deckY;
    g.boxTex(P.x0, P.x1, dy - 0.35, dy, P.z0, P.z1, TX.WOOD, 3.2, woodC, 0, 0, 'nswe');
    flat(g, P.x0, P.x1, P.z0, P.z1, dy + 0.002, woodC, 0, 14, TX.WOOD, 3.2);
    for (let x = P.x0 + 0.8; x < P.x1; x += 1.1) {
      g.quad([x, dy + 0.012, P.z0 + 0.3], [x, dy + 0.012, P.z1 - 0.3], [x + 0.08, dy + 0.012, P.z1 - 0.3], [x + 0.08, dy + 0.012, P.z0 + 0.3], [0, 1, 0], woodD, 0);
    }
    for (let x = P.x0 + 2; x <= P.x1; x += 4.5) {
      g.box(x - 0.09, x + 0.09, dy, dy + 1.1, P.z0 + 0.05, P.z0 + 0.23, woodD, 0);
      g.box(x - 0.09, x + 0.09, dy, dy + 1.1, P.z1 - 0.23, P.z1 - 0.05, woodD, 0);
    }
    g.box(P.x0, P.x1, dy + 1.05, dy + 1.16, P.z0 + 0.03, P.z0 + 0.19, woodD, 0);
    g.box(P.x0, P.x1, dy + 1.05, dy + 1.16, P.z1 - 0.19, P.z1 - 0.03, woodD, 0);
    // 피어 입구 아치
    g.box(115.6, 116.4, dy, dy + 5.2, 95.6, 96.2, [0.95, 0.85, 0.9], 0);
    g.box(115.6, 116.4, dy, dy + 5.2, 103.8, 104.4, [0.95, 0.85, 0.9], 0);
    g.box(115.3, 116.7, dy + 4.8, dy + 5.7, 95.3, 104.7, [1, 0.35, 0.68], 0.45);
    g.box(115.5, 116.5, dy + 5.7, dy + 6.0, 96.6, 103.4, [1, 0.9, 0.55], 0.5);
    g.box(116.5, 120.5, dy, dy + 3.4, 97.2, 102.8, [0.92, 0.6, 0.72], 0);
    g.box(116.2, 120.8, dy + 3.4, dy + 3.8, 96.9, 103.1, [1, 0.35, 0.68], 0.35);
    g.box(180, 189.5, dy, dy + 5.6, 97.6, 102.6, [0.9, 0.78, 0.8], 0);
    g.box(179.4, 190, dy + 5.6, dy + 6.1, 97.1, 103.1, [1, 0.35, 0.68], 0.4);

    // ---- 관람차(바이스 피어 랜드마크) 지지대 ----
    const F = (City.ferris = City.ferris || { x: 170, y: 10.6, z: 100, r: 8.6 });
    {
      const poleC = [0.86, 0.84, 0.92], baseY = dy;
      // A자 지지 다리 4개
      for (const sgn of [-1, 1]) {
        const hullX = F.x + sgn * 2.2;
        for (const dzs of [-1, 1]) {
          g.beam([hullX, baseY, F.z + dzs * 3.0], [F.x + sgn * 0.9, F.y, F.z], 0.34, 0.34, poleC, 0.1);
        }
        g.beam([hullX, baseY + 3.0, F.z - 2.4], [hullX, baseY + 3.0, F.z + 2.4], 0.2, 0.2, poleC, 0.1);
      }
      g.beam([F.x - 2.6, F.y, F.z], [F.x + 2.6, F.y, F.z], 0.3, 0.3, [0.7, 0.7, 0.8], 0.12);
      g.box(F.x - 0.6, F.x + 0.6, baseY, baseY + 0.6, F.z - 4.2, F.z + 4.2, [0.24, 0.24, 0.3], 0);
    }

    // ---- 구조대 부스 (다리·데크·경사지붕·창문·깃발) ----
    for (const h of City.huts) {
      for (const [sx, sz] of [[-1.1, -1.1], [1.1, -1.1], [-1.1, 1.1], [1.1, 1.1]]) g.box(h.x + sx - 0.09, h.x + sx + 0.09, 0, 1.1, h.z + sz - 0.09, h.z + sz + 0.09, [0.92, 0.92, 0.96], 0);
      g.box(h.x - 1.6, h.x + 1.6, 1.1, 1.28, h.z - 1.6, h.z + 1.6, [0.82, 0.78, 0.74], 0);
      g.box(h.x - 1.35, h.x + 1.35, 1.28, 1.75, h.z - 1.35, h.z + 1.35, h.color.map((v) => v * 0.82), 0);
      g.box(h.x - 1.3, h.x + 1.3, 1.75, 3.4, h.z - 1.3, h.z + 1.3, h.color, 0.04);
      // 창문(앞뒤)
      g.box(h.x - 1.33, h.x + 1.33, 2.35, 3.05, h.z - 1.34, h.z - 1.31, [0.06, 0.1, 0.16], 0.08);
      g.box(h.x - 1.33, h.x + 1.33, 2.35, 3.05, h.z + 1.31, h.z + 1.34, [0.06, 0.1, 0.16], 0.08);
      // 경사지붕
      g.hexa([[h.x - 1.75, 3.4, h.z - 1.75], [h.x + 1.75, 3.4, h.z - 1.75], [h.x + 1.75, 3.4, h.z + 1.75], [h.x - 1.75, 3.4, h.z + 1.75]],
        [[h.x - 1.35, 4.55, h.z - 1.0], [h.x + 1.35, 4.55, h.z - 1.0], [h.x + 1.35, 4.55, h.z + 1.0], [h.x - 1.35, 4.55, h.z + 1.0]], [0.96, 0.96, 0.98], 0.03);
      g.box(h.x - 1.5, h.x + 1.5, 4.45, 4.64, h.z - 0.14, h.z + 0.14, h.color, 0.15);
      // 계단/난간
      for (let k = 0; k < 3; k++) g.box(h.x + 1.2 + k * 0.32, h.x + 1.8 + k * 0.32, 0.9 - k * 0.3, 0.98 - k * 0.3, h.z - 0.55, h.z + 0.55, [0.86, 0.8, 0.72], 0);
      g.box(h.x - 1.5, h.x - 1.42, 4.55, 6.3, h.z - 0.05, h.z + 0.05, [0.85, 0.85, 0.9], 0.1);
      g.quad([h.x - 1.5, 5.3, h.z + 0.05], [h.x - 2.55, 5.4, h.z + 0.05], [h.x - 2.55, 5.9, h.z + 0.05], [h.x - 1.5, 6.25, h.z + 0.05], [0, 0, 1], h.color, 0.35);
    }

    // ---- 파라솔(8각 우산 + 조각 장식) + 비치 타월 ----
    const rndU = U.rng(5151);
    for (const u of City.umbrellas) {
      g.cyl('y', u.x, 1.2, u.z, 0.045, 0.045, 2.4, 6, [0.9, 0.9, 0.95], 0.05);
      g.cyl('y', u.x, 0.05, u.z, 0.3, 0.24, 0.1, 8, [0.5, 0.5, 0.55], 0);
      const segN = 8, rimR = 1.85, rimY = 2.02, apexY = 2.62;
      const stripe = [0.96, 0.94, 0.9];
      for (let k = 0; k < segN; k++) {
        const a0 = (k / segN) * Math.PI * 2 + u.phase, a1 = ((k + 1) / segN) * Math.PI * 2 + u.phase;
        const p0 = [u.x + Math.cos(a0) * rimR, rimY, u.z + Math.sin(a0) * rimR];
        const p1 = [u.x + Math.cos(a1) * rimR, rimY, u.z + Math.sin(a1) * rimR];
        const apex = [u.x, apexY, u.z];
        const col = k % 2 ? u.color : (k % 4 === 0 ? stripe : u.color.map((v) => v * 1.18));
        const n = [Math.cos((a0 + a1) / 2) * 0.3, 1, Math.sin((a0 + a1) / 2) * 0.3];
        g.triN(apex, p0, p1, n, col, 0.1);
        // 처마 늘어진 천
        g.quad(p0, p1, [p1[0] * 0.93 + u.x * 0.07, rimY - 0.3, p1[2] * 0.93 + u.z * 0.07], [p0[0] * 0.93 + u.x * 0.07, rimY - 0.3, p0[2] * 0.93 + u.z * 0.07], n, col.map((v) => v * 0.82), 0.05);
      }
      // 비치 타월
      if (u.towel !== false) {
        const tc = [[0.95, 0.35, 0.6], [0.2, 0.8, 0.9], [0.95, 0.85, 0.3], [0.5, 0.9, 0.55]][Math.floor(rndU() * 4)];
        const tx = u.x + (rndU() - 0.5) * 2.4, tz = u.z + (rndU() - 0.5) * 2.4;
        g.quad([tx - 0.5, 0.03, tz - 0.95], [tx - 0.5, 0.03, tz + 0.95], [tx + 0.5, 0.03, tz + 0.95], [tx + 0.5, 0.03, tz - 0.95], [0, 1, 0], tc, 0.04);
        g.quad([tx - 0.5, 0.035, tz - 0.15], [tx - 0.5, 0.035, tz + 0.15], [tx + 0.5, 0.035, tz + 0.15], [tx + 0.5, 0.035, tz - 0.15], [0, 1, 0], [0.98, 0.98, 0.98], 0.04);
      }
    }

    // ---- 서핑보드 (구조대 부스 옆) ----
    {
      const sbCols = [[1, 0.45, 0.65], [0.2, 0.85, 0.95], [1, 0.85, 0.3], [0.5, 0.95, 0.6]];
      let bi = 0;
      for (const h of City.huts) {
        for (const off of [-2.6, 2.5]) {
          const col = sbCols[bi++ % sbCols.length];
          g.boxRot(h.x + off, 1.05, h.z + 0.4, 0.1, 2.0, 0.58, 0.35, col, 0.12);
          g.boxRot(h.x + off, 1.05, h.z + 0.4, 0.11, 0.25, 0.59, 0.35, [0.96, 0.96, 0.96], 0.12);
        }
      }
    }

    // ---- 분수대 ----
    if (City.fountain) {
      const f = City.fountain;
      g.cyl('y', f.x, 0.42, f.z, 2.25, 2.1, 0.84, 16, [0.8, 0.78, 0.84], 0);
      g.cyl('y', f.x, 0.88, f.z, 1.75, 1.75, 0.04, 16, [0.26, 0.78, 0.95], 0.7);
      g.cyl('y', f.x, 1.9, f.z, 0.32, 0.22, 2.2, 10, [0.84, 0.82, 0.88], 0);
      g.cyl('y', f.x, 3.4, f.z, 0.95, 0.95, 0.22, 14, [0.84, 0.82, 0.88], 0);
      g.cyl('y', f.x, 3.55, f.z, 0.55, 0.3, 0.25, 10, [0.86, 0.84, 0.9], 0);
    }

    // ---- 컨테이너 / 크레인 ----
    for (const c of City.containerStacks) {
      g.box(c.x - c.w / 2, c.x + c.w / 2, c.y - c.h / 2, c.y + c.h / 2, c.z - c.d / 2, c.z + c.d / 2, c.color, 0.06);
      for (let k = -2; k <= 2; k++) g.box(c.x + k * 1.15 - 0.03, c.x + k * 1.15 + 0.03, c.y - c.h / 2 + 0.08, c.y + c.h / 2 - 0.08, c.z - c.d / 2 - 0.02, c.z - c.d / 2 + 0.02, c.color.map((v) => v * 0.7), 0);
    }
    if (City.crane) {
      const cr = City.crane;
      g.box(cr.x - 1.2, cr.x + 1.2, 0, cr.h, cr.z - 1.2, cr.z + 1.2, [1, 0.42, 0.12], 0.12);
      g.box(cr.x - 1.6, cr.x + 1.6, cr.h - 1.6, cr.h + 0.4, cr.z - 1.6, cr.z + 1.6, [1, 0.42, 0.12], 0.12);
      g.box(cr.x - cr.jib, cr.x + 3, cr.h + 0.4, cr.h + 1.5, cr.z - 0.7, cr.z + 0.7, [1, 0.5, 0.15], 0.12);
      g.box(cr.x - cr.jib - 4, cr.x - cr.jib, cr.h - 3.2, cr.h + 0.4, cr.z - 0.5, cr.z + 0.5, [0.8, 0.34, 0.1], 0.05);
      g.box(cr.x - 2.4, cr.x - 0.6, cr.h - 3.4, cr.h - 0.6, cr.z + 1.2, cr.z + 3.2, [0.15, 0.17, 0.22], 0.1);
      g.beam([cr.x - cr.jib + 1, cr.h + 1.5, cr.z], [cr.x - cr.jib + 1, cr.h - 12, cr.z], 0.08, 0.08, [0.2, 0.2, 0.24], 0);
      g.box(cr.x - cr.jib + 0.4, cr.x - cr.jib + 1.6, cr.h - 13.4, cr.h - 12, cr.z - 0.6, cr.z + 0.6, [1, 0.85, 0.2], 0.3);
    }

    // ---- 야자수: 동적 소품(샌드박스 props)으로 렌더 — 총·폭발로 쓰러뜨릴 수 있다 ----
    // (정적 메시에서는 제외하고, 렌더 시 샌드박스 palm 소품으로 그린다)

    // ---- 가로등 기둥/등: 동적 소품으로 렌더 (샌드박스에서 쓰러뜨릴 수 있음) ----
    for (const lp of City.lamps) {
      const baseY = lp.deck ? City.PIER.deckY : 0;
      lp.baseY = baseY;
      let bx = lp.x, bz = lp.z;
      if (lp.side) bx = lp.x + lp.side * 1.5;
      if (lp.dirZ) bz = lp.z + lp.dirZ * 1.5;
      lp.bx = bx; lp.bz = bz; lp.by = baseY + lp.y - 0.15;
    }

    // ---- 교통 신호등 기둥 (머리부만 정적, 기둥은 동적 소품) ----
    const sigPole = [0.15, 0.15, 0.19];
    City.signalPosts = [];
    for (const it of City.intersections) {
      const corners = [[7.4, 7.4, 'z'], [-7.4, -7.4, 'z'], [-7.4, 7.4, 'x'], [7.4, -7.4, 'x']];
      for (const [dx, dz, axis] of corners) {
        const px = it.x + dx, pz = it.z + dz;
        City.signalPosts.push({ x: px, z: pz, axis, ix: it.ix, iz: it.iz });
      }
    }

    // ---- 사인 기둥 ----
    for (const sg of City.signs) {
      if (sg.street) continue;
      if (sg.text === 'VICE BEACH' || sg.text === 'OCEAN DRIVE' || sg.text === 'VICE PIER' || sg.text === 'PORT LEONIDA') {
        const n = { x: Math.cos(sg.yaw), z: Math.sin(sg.yaw) };
        const rx = n.z, rz = -n.x;
        const baseY = sg.text === 'VICE PIER' ? City.PIER.deckY : 0;
        const postC = [0.30, 0.32, 0.38], postHi = [0.46, 0.48, 0.54];
        const topY = sg.y - sg.h / 2 + 0.25;
        for (const sgn of [-1, 1]) {
          const px = sg.x + rx * (sg.w / 2 - 0.5) * sgn, pz = sg.z + rz * (sg.w / 2 - 0.5) * sgn;
          g.box(px - 0.075, px + 0.075, baseY, topY, pz - 0.075, pz + 0.075, postC, 0);
          g.box(px + 0.02, px + 0.075, baseY, topY, pz - 0.075, pz + 0.075, postHi, 0);
          // 받침
          g.box(px - 0.16, px + 0.16, baseY, baseY + 0.22, pz - 0.16, pz + 0.16, postC, 0);
        }
      }
    }
    // ---- 거리 이름 표지판 기둥 ----
    if (City.streetSigns) for (const sg of City.streetSigns) {
      g.box(sg.x - 0.07, sg.x + 0.07, 0, sg.y + sg.h / 2, sg.z - 0.07, sg.z + 0.07, [0.72, 0.74, 0.8], 0);
    }

    // ---- 해변 소품: 쓰레기통 / 소화전 / 피크닉 테이블 ----
    {
      const r2 = U.rng(80808);
      for (let k = 0; k < 26; k++) {
        const ix = 1 + Math.floor(r2() * 5), iz = Math.floor(r2() * 6);
        const o = City.outer(ix, iz);
        const side = Math.floor(r2() * 4);
        let x, z;
        if (side === 0) { x = o.x0 + 2 + r2() * (o.x1 - o.x0 - 4); z = o.z0 + 1.0; }
        else if (side === 1) { x = o.x0 + 2 + r2() * (o.x1 - o.x0 - 4); z = o.z1 - 1.0; }
        else if (side === 2) { x = o.x0 + 1.0; z = o.z0 + 2 + r2() * (o.z1 - o.z0 - 4); }
        else { x = o.x1 - 1.0; z = o.z0 + 2 + r2() * (o.z1 - o.z0 - 4); }
        if (k % 3 === 0) continue; // 소화전은 동적 소품(샌드박스)으로
        { // 쓰레기통
          g.cyl('y', x, 0.5, z, 0.3, 0.34, 1.0, 8, [0.14, 0.32, 0.24], 0.03);
          g.cyl('y', x, 1.03, z, 0.37, 0.37, 0.08, 8, [0.1, 0.2, 0.16], 0.03);
        }
      }
      // 피크닉 테이블 (공원)
      if (City.fountain) {
        const f = City.fountain;
        for (const [tx, tz] of [[f.x - 6.5, f.z + 4.5], [f.x + 6.2, f.z - 4.8]]) {
          g.box(tx - 1.1, tx + 1.1, 0.72, 0.8, tz - 0.55, tz + 0.55, [0.62, 0.42, 0.24], 0);
          g.box(tx - 1.1, tx + 1.1, 0.42, 0.48, tz - 1.0, tz - 0.72, [0.56, 0.38, 0.22], 0);
          g.box(tx - 1.1, tx + 1.1, 0.42, 0.48, tz + 0.72, tz + 1.0, [0.56, 0.38, 0.22], 0);
          for (const sx of [-0.85, 0.85]) g.box(tx + sx - 0.06, tx + sx + 0.06, 0, 0.8, tz - 0.45, tz + 0.45, [0.3, 0.22, 0.14], 0);
        }
      }
    }

    // ---- 바다 위 요트/보트 ----
    buildBoat(g, 138, 24, 0.4, 1.0, 0.2);
    buildBoat(g, 156, 142, 154, 1.5, 2.2);
    buildBoat(g, 130, -52, -0.5, 0.8, 1.0);

    // ---- 샌드박스 구조물 (도색샵 · 세이프하우스 · 주유소 캐노피 · 헬리패드 · 마트 카운터) ----
    buildSandboxStructures(g);

    // 구역 충돌체 등록 도우미
    function col(x0, x1, z0, z1, tag, h) { City.colliders.push({ x0, x1, z0, z1, tag, h }); }
    // ---- 레오니다 국제공항 (활주로 · 계류장 · 격납고 · 관제탑) ----
    (function buildAirport() {
      const A = City.AIRPORT, R = A.runway;
      const asphalt = [0.30, 0.30, 0.33], taxiC = [0.34, 0.34, 0.37], grassC = [0.42, 0.55, 0.32];
      const white = [0.92, 0.92, 0.95], yellow = [0.95, 0.82, 0.24], steel = [0.55, 0.57, 0.62];
      // 잔디 바탕
      flat(g, A.x0, A.x1, A.z0, A.z1, 0.02, grassC, 0, 18, TX.GRASS, 6);
      // 활주로
      flat(g, R.x - R.hw, R.x + R.hw, R.z0, R.z1, 0.05, asphalt, 0, 14, TX.ASPHALT, 6);
      // 센터라인 + 숫자
      for (let z = R.z0 + 6; z < R.z1 - 6; z += 9) {
        g.box(R.x - 0.22, R.x + 0.22, 0.06, 0.07, z, z + 4.2, white, 0.15);
      }
      for (const zz of [R.z0 + 0.8, R.z1 - 1.6]) {
        for (let k = -4; k <= 4; k++) {
          if (Math.abs(k) < 1) continue;
          g.box(R.x + k * 1.6 - 0.45, R.x + k * 1.6 + 0.45, 0.06, 0.07, zz, zz + 1.2, white, 0.12);
        }
      }
      // 유도로 (활주로 → 계류장)
      flat(g, A.apron.x0, R.x + R.hw, 136, 148, 0.05, taxiC, 0, 14, TX.ASPHALT_LOT, 6);
      // 계류장
      flat(g, A.apron.x0, A.apron.x1, A.apron.z0, A.apron.z1, 0.05, [0.36, 0.36, 0.39], 0, 14, TX.ASPHALT_LOT, 5);
      // 계류장 유도선
      for (const [lx, lz] of [[-146, 132], [-134, 132], [-146, 148]]) {
        g.box(lx - 0.16, lx + 0.16, 0.06, 0.07, lz, lz + 8, yellow, 0.12);
      }
      // 활주로 가장자리 등
      for (let z = R.z0; z <= R.z1; z += 11) {
        for (const sg of [-1, 1]) {
          g.box(R.x + sg * (R.hw + 0.6) - 0.18, R.x + sg * (R.hw + 0.6) + 0.18, 0.07, 0.22, z - 0.18, z + 0.18, [1, 0.86, 0.5], 1);
        }
      }
      // 격납고 (아치형)
      const hx0 = -150, hx1 = -128, hz0 = 160, hz1 = 184, hh = 11;
      g.box(hx0, hx1, 0, hh * 0.62, hz0, hz0 + 0.6, [0.42, 0.44, 0.48], 0);
      g.box(hx0, hx1, 0, hh * 0.62, hz1 - 0.6, hz1, [0.42, 0.44, 0.48], 0);
      g.box(hx0, hx0 + 0.6, 0, hh * 0.62, hz0, hz1, [0.42, 0.44, 0.48], 0);
      g.box(hx1 - 0.6, hx1, 0, hh * 0.62, hz0, hz1, [0.42, 0.44, 0.48], 0);
      // 아치 지붕
      for (let k = 0; k < 12; k++) {
        const a0 = Math.PI * (k / 12), a1 = Math.PI * ((k + 1) / 12);
        const az0 = (hz0 + hz1) / 2 - Math.cos(a0) * ((hz1 - hz0) / 2), az1 = (hz0 + hz1) / 2 - Math.cos(a1) * ((hz1 - hz0) / 2);
        const ay0 = hh * 0.62 + Math.sin(a0) * hh * 0.38, ay1 = hh * 0.62 + Math.sin(a1) * hh * 0.38;
        g.quadAuto([hx0, ay0, az0], [hx1, ay0, az0], [hx1, ay1, az1], [hx0, ay1, az1], [0, 0.7, 0.7], 0.05);
      }
      // 격납고 문 (열린 어두운 입구)
      g.box(hx1 - 0.05, hx1 + 0.05, 0, hh * 0.6, hz0 + 3, hz1 - 3, [0.05, 0.05, 0.07], 0.05);
      // 관제탑
      const tx = -206, tz = 132;
      g.box(tx - 4, tx + 4, 0, 16, tz - 4, tz + 4, [0.50, 0.52, 0.56], 0);
      g.frustum(tx - 5.2, tx + 5.2, tz - 5.2, tz + 5.2, 16, tx - 4.4, tx + 4.4, tz - 4.4, tz + 4.4, 19.5, [0.30, 0.36, 0.44], 0.5);
      g.box(tx - 5.4, tx + 5.4, 19.5, 20.1, tz - 5.4, tz + 5.4, [0.42, 0.44, 0.48], 0);
      g.cyl('y', tx, 22, tz, 0.14, 0.1, 4.4, 6, steel, 0);
      g.sphere(tx, 24.4, tz, 0.3, 0.3, 0.3, 8, 4, [1, 0.2, 0.2], 1);
      // 창문 띠
      for (const [ax, az, w, d] of [[tx, tz - 5.25, 8, 0.1], [tx, tz + 5.25, 8, 0.1], [tx - 5.25, tz, 0.1, 8], [tx + 5.25, tz, 0.1, 8]]) {
        g.box(ax - w / 2, ax + w / 2, 16.8, 18.9, az - d / 2, az + d / 2, [0.35, 0.75, 0.9], 0.75);
      }
      // 연료 탱크 + 차량
      for (const [fx, fz] of [[-160, 172], [-160, 184]]) {
        g.cyl('y', fx, 2.4, fz, 2.6, 2.6, 4.8, 12, [0.72, 0.74, 0.78], 0.05);
        g.cyl('y', fx, 4.9, fz, 2.2, 0.6, 0.6, 12, [0.6, 0.62, 0.66], 0.05);
      }
      // 공항 사인
      g.box(-150, -146, 0, 2.2, 118.4, 118.7, [0.1, 0.12, 0.2], 0.2);
      // 담장 (충돌)
      for (const [x0, x1, z0, z1] of [[A.x0, A.x0 + 1, A.z0, A.z1], [A.x0, A.x1, A.z1 - 1, A.z1]]) {
        col(x0, x1, z0, z1, 'airport', 2.2);
        g.box(x0, x1, 0, 2.2, z0, z1, [0.62, 0.63, 0.66], 0);
      }
      // 격납고/관제탑 충돌
      col(hx0, hx1, hz0, hz0 + 0.8, 'hangar', hh);
      col(hx0, hx1, hz1 - 0.8, hz1, 'hangar', hh);
      col(hx0, hx0 + 0.8, hz0, hz1, 'hangar', hh);
      col(tx - 4.2, tx + 4.2, tz - 4.2, tz + 4.2, 'tower', 24);
      for (const [fx, fz] of [[-160, 172], [-160, 184]]) col(fx - 2.7, fx + 2.7, fz - 2.7, fz + 2.7, 'tank', 6);
    })();

    // ---- 그래스리버 늪지대 (물길 · 죽은 나무 · 갈대 · 오두막) ----
    (function buildSwamp() {
      const S = City.SWAMP;
      const mud = [0.33, 0.30, 0.22], mudD = [0.24, 0.22, 0.16], waterC = [0.16, 0.30, 0.26], reedC = [0.42, 0.52, 0.28], deadC = [0.28, 0.24, 0.20];
      flat(g, S.x0, S.x1, S.z0, S.z1, 0.015, mud, 0, 16, TX.SAND, 5);
      const rr = U.rng(70707);
      // 물길 / 늪 웅덩이
      for (let k = 0; k < 16; k++) {
        const cx = S.x0 + 8 + rr() * (S.x1 - S.x0 - 16);
        const cz = S.z0 + 8 + rr() * (S.z1 - S.z0 - 16);
        const rw = 5 + rr() * 13, rd = 4 + rr() * 9;
        g.quadAuto([cx - rw, 0.028, cz - rd], [cx + rw, 0.028, cz - rd], [cx + rw, 0.028, cz + rd], [cx - rw, 0.028, cz + rd], waterC, 0.06);
        g.quadAuto([cx - rw * 0.7, 0.032, cz - rd * 0.7], [cx + rw * 0.7, 0.032, cz - rd * 0.7], [cx + rw * 0.7, 0.032, cz + rd * 0.7], [cx - rw * 0.7, 0.032, cz + rd * 0.7], [0.10, 0.22, 0.22], 0.10);
      }
      // 흙길 (그리드에서 늪으로)
      flat(g, -36, -24, S.z1 - 4, -112, 0.03, mudD, 0, 14, TX.ASPHALT_LOT, 6);
      // 죽은 나무
      for (let k = 0; k < 26; k++) {
        const tx = S.x0 + 6 + rr() * (S.x1 - S.x0 - 12);
        const tz = S.z0 + 6 + rr() * (S.z1 - S.z0 - 12);
        const h = 4 + rr() * 5;
        g.cyl('y', tx, h / 2, tz, 0.28, 0.14, h, 7, deadC, 0);
        for (let b = 0; b < 3; b++) {
          const a = rr() * Math.PI * 2, bl = 1.4 + rr() * 2.2;
          const by = h * (0.55 + rr() * 0.4);
          g.beam([tx, by, tz], [tx + Math.cos(a) * bl, by + 0.8 + rr() * 0.9, tz + Math.sin(a) * bl], 0.12, 0.12, deadC, 0);
        }
        col(tx - 0.4, tx + 0.4, tz - 0.4, tz + 0.4, 'tree', h);
      }
      // 갈대 (얇은 다발)
      for (let k = 0; k < 120; k++) {
        const rx2 = S.x0 + 3 + rr() * (S.x1 - S.x0 - 6);
        const rz2 = S.z0 + 3 + rr() * (S.z1 - S.z0 - 6);
        for (let b = 0; b < 3; b++) {
          const bx = rx2 + (rr() - 0.5) * 1.4, bz = rz2 + (rr() - 0.5) * 1.4, bh = 0.8 + rr() * 1.2;
          g.beam([bx, 0.05, bz], [bx + (rr() - 0.5) * 0.4, bh, bz + (rr() - 0.5) * 0.4], 0.07, 0.07, reedC, 0);
        }
      }
      // 늪 오두막 (파일 위)
      const cx = -66, cz = -186;
      for (const [px2, pz2] of [[cx - 4, cz - 4], [cx + 4, cz - 4], [cx - 4, cz + 4], [cx + 4, cz + 4]]) g.cyl('y', px2, 0.9, pz2, 0.22, 0.22, 1.8, 6, deadC, 0);
      g.box(cx - 4.4, cx + 4.4, 1.8, 2.0, cz - 4.4, cz + 4.4, [0.30, 0.24, 0.18], 0);
      g.box(cx - 4.0, cx + 4.0, 2.0, 4.4, cz - 4.0, cz + 4.0, [0.36, 0.28, 0.20], 0);
      g.frustum(cx - 4.6, cx + 4.6, cz - 4.6, cz + 4.6, 4.4, cx - 3.0, cx + 3.0, cz - 3.0, cz + 3.0, 6.0, [0.22, 0.18, 0.14], 0);
      g.box(cx - 0.9, cx + 0.9, 2.0, 3.9, cz + 3.9, cz + 4.05, [0.08, 0.07, 0.06], 0.02);
      g.box(cx - 2.6, cx - 0.6, 2.9, 3.6, cz + 3.95, cz + 4.1, [0.6, 0.75, 0.4], 0.35);
      col(cx - 4.1, cx + 4.1, cz - 4.1, cz + 4.1, 'shack', 5.2);
      // 늪 물안개 (낮은 빛무리 대신 안개색 바닥)
      g.quadAuto([S.x0, 0.05, S.z0], [S.x1, 0.05, S.z0], [S.x1, 0.05, S.z1], [S.x0, 0.05, S.z1], [0.30, 0.38, 0.34], 0.04);
    })();
    return g;
  }

  // 샌드박스 시설물 정적 메시
  function buildSandboxStructures(g) {
    const SB = VC6.Sandbox;
    if (!SB || !SB.structures) return;
    const TX = VC6.TexAtlas.ID;
    const wallC = [0.32, 0.3, 0.38], wallD = [0.2, 0.19, 0.25], roofC = [0.14, 0.13, 0.18];
    const concrete = [0.42, 0.42, 0.46], metal = [0.55, 0.57, 0.62], dark = [0.09, 0.09, 0.12];
    for (const s of SB.structures) {
      if (s.kind === 'gym') {
        // ---- 머슬 비치 (야외 근력장) ----
        const padC = [0.52, 0.50, 0.46], padD = [0.40, 0.38, 0.35];
        const steel = [0.62, 0.64, 0.70], rubber = [0.12, 0.12, 0.14], accent = s.accent || [1, 0.72, 0.25];
        flat(g, s.x0, s.x1, s.z0, s.z1, 0.04, padC, 0, 8, TX.CONCRETE, 4);
        g.box(s.x0, s.x1, 0.04, 0.10, s.z0, s.z0 + 0.4, padD, 0);
        g.box(s.x0, s.x1, 0.04, 0.10, s.z1 - 0.4, s.z1, padD, 0);
        // 울타리 기둥
        for (let x = s.x0; x <= s.x1; x += 3.5) {
          for (const z of [s.z0, s.z1]) {
            g.box(x - 0.1, x + 0.1, 0.1, 1.3, z - 0.1, z + 0.1, [0.35, 0.33, 0.3], 0);
          }
        }
        // 간판
        g.box(s.x0 + 4.4, s.x0 + 11.4, 2.3, 3.2, s.z0 - 0.2, s.z0 + 0.05, [0.12, 0.1, 0.14], 0.1);
        g.box(s.x0 + 4.6, s.x0 + 11.2, 2.45, 3.05, s.z0 - 0.3, s.z0 - 0.2, accent, 0.85);
        for (const bx of [s.x0 + 4.7, s.x0 + 10.6]) g.box(bx, bx + 0.2, 0, 2.3, s.z0 - 0.15, s.z0 + 0.05, [0.3, 0.28, 0.26], 0);
        // 벤치프레스 (101.2, 55.5)
        const bx = 101.2, bz = 55.5;
        g.box(bx - 0.5, bx + 0.5, 0.42, 0.56, bz - 1.05, bz + 1.05, [0.15, 0.15, 0.18], 0.02);
        for (const pz of [-0.85, 0.85]) g.box(bx - 0.18, bx + 0.18, 0.1, 0.42, bz + pz - 0.1, bz + pz + 0.1, steel, 0);
        for (const pz of [-0.95, 0.95]) {
          g.box(bx - 0.62, bx - 0.5, 0.1, 1.35, bz + pz - 0.08, bz + pz + 0.08, steel, 0);
          g.box(bx + 0.5, bx + 0.62, 0.1, 1.35, bz + pz - 0.08, bz + pz + 0.08, steel, 0);
        }
        g.cyl('z', bx, 1.42, bz, 0.09, 0.09, 1.9, 8, [0.75, 0.76, 0.8], 0.05);
        for (const pz of [-1.0, 1.0]) g.cyl('z', bx, 1.42, bz + pz * 0.86, 0.30, 0.30, 0.22, 12, rubber, 0);
        // 샌드백 (106.5, 53.4)
        const sx2 = 106.5, sz2 = 53.4;
        g.box(sx2 - 1.6, sx2 + 1.6, 0.1, 0.22, sz2 - 0.9, sz2 + 0.9, [0.2, 0.2, 0.22], 0);
        for (const dx of [-1.4, 1.4]) g.box(sx2 + dx - 0.09, sx2 + dx + 0.09, 0.2, 3.5, sz2 - 0.09, sz2 + 0.09, steel, 0);
        g.box(sx2 - 1.5, sx2 + 1.5, 3.4, 3.55, sz2 - 0.1, sz2 + 0.1, steel, 0);
        g.cyl('y', sx2, 2.35, sz2, 0.34, 0.30, 1.7, 12, [0.28, 0.16, 0.14], 0.02);
        g.cyl('y', sx2, 1.42, sz2, 0.30, 0.34, 0.2, 12, [0.22, 0.12, 0.1], 0.02);
        // 러닝머신 (110.0, 58.5)
        const tx2 = 110.0, tz2 = 58.5;
        g.box(tx2 - 0.75, tx2 + 0.75, 0.12, 0.34, tz2 - 1.4, tz2 + 1.4, [0.14, 0.14, 0.16], 0);
        g.box(tx2 - 0.62, tx2 + 0.62, 0.34, 0.38, tz2 - 1.3, tz2 + 1.3, [0.09, 0.09, 0.11], 0);
        for (const dx of [-0.66, 0.66]) g.box(tx2 + dx - 0.06, tx2 + dx + 0.06, 0.34, 1.25, tz2 - 1.42, tz2 - 1.3, steel, 0);
        g.box(tx2 - 0.7, tx2 + 0.7, 1.2, 1.3, tz2 - 1.5, tz2 - 1.2, [0.1, 0.1, 0.12], 0.15);
        g.box(tx2 - 0.5, tx2 + 0.5, 0.36, 0.42, tz2 + 1.2, tz2 + 1.36, accent, 0.5);
        // 타이어 (104.0, 61.0)
        const rx3 = 104.0, rz3 = 61.0;
        g.cyl('y', rx3, 0.52, rz3, 0.95, 0.95, 0.42, 16, [0.09, 0.09, 0.11], 0.02);
        g.cyl('y', rx3, 0.52, rz3, 0.62, 0.62, 0.46, 16, [0.5, 0.5, 0.45], 0);
        // 덤벨 랙
        g.box(s.x1 - 3.2, s.x1 - 0.4, 0.1, 0.9, s.z0 + 0.6, s.z0 + 1.4, [0.22, 0.22, 0.26], 0);
        for (let k = 0; k < 5; k++) g.box(s.x1 - 3.0 + k * 0.55, s.x1 - 2.7 + k * 0.55, 0.9, 1.15, s.z0 + 0.9, s.z0 + 1.1, steel, 0.05);
        // 벤치 근처 충돌
        City.colliders.push({ x0: bx - 0.65, x1: bx + 0.65, z0: bz - 1.1, z1: bz + 1.1, tag: 'gym', h: 1.4 });
        City.colliders.push({ x0: tx2 - 0.8, x1: tx2 + 0.8, z0: tz2 - 1.5, z1: tz2 + 1.5, tag: 'gym', h: 1.4 });
      }
      if (s.kind === 'dojo') {
        // ---- 격투기 체육관 (복싱 링 + MMA 매트) ----
        const wallC2 = [0.30, 0.24, 0.26], wallD2 = [0.18, 0.15, 0.17], accent = s.accent || [1, 0.3, 0.35];
        const ringC = [0.16, 0.16, 0.20], ropeC = [0.95, 0.95, 0.98];
        const matC = [0.22, 0.32, 0.42], matD = [0.16, 0.24, 0.34];
        flat(g, s.x0, s.x1, s.z0, s.z1, 0.05, [0.26, 0.24, 0.24], 0, 10, TX.WOOD, 4);
        const doorW = 3.2, dz = s.z1;
        // 남쪽 벽 (출입구 포함), 나머지 벽
        g.box(s.x0, (s.x0 + s.x1) / 2 - doorW / 2, 0, s.h, dz - 0.4, dz, wallC2, 0);
        g.box((s.x0 + s.x1) / 2 + doorW / 2, s.x1, 0, s.h, dz - 0.4, dz, wallC2, 0);
        g.box((s.x0 + s.x1) / 2 - doorW / 2, (s.x0 + s.x1) / 2 + doorW / 2, 3.0, s.h, dz - 0.4, dz, wallC2, 0);
        g.box(s.x0, s.x1, 0, s.h, s.z0, s.z0 + 0.4, wallC2, 0);
        g.box(s.x0, s.x0 + 0.4, 0, s.h, s.z0, dz, wallC2, 0);
        g.box(s.x1 - 0.4, s.x1, 0, s.h, s.z0, dz, wallC2, 0);
        // 지붕 + 네온 띠
        g.box(s.x0 - 0.2, s.x1 + 0.2, s.h, s.h + 0.3, s.z0 - 0.2, dz + 0.2, [0.12, 0.11, 0.13], 0);
        g.box(s.x0, s.x1, s.h - 0.5, s.h - 0.25, dz - 0.05, dz + 0.05, accent, 1);
        g.box(s.x0 - 0.05, s.x0 + 0.05, s.h - 0.5, s.h - 0.25, s.z0, dz, accent, 1);
        // 벽 충돌
        City.colliders.push({ x0: s.x0, x1: (s.x0 + s.x1) / 2 - doorW / 2, z0: dz - 0.5, z1: dz, tag: 'dojo', h: s.h });
        City.colliders.push({ x0: (s.x0 + s.x1) / 2 + doorW / 2, x1: s.x1, z0: dz - 0.5, z1: dz, tag: 'dojo', h: s.h });
        City.colliders.push({ x0: s.x0, x1: s.x1, z0: s.z0, z1: s.z0 + 0.5, tag: 'dojo', h: s.h });
        City.colliders.push({ x0: s.x0, x1: s.x0 + 0.5, z0: s.z0, z1: dz, tag: 'dojo', h: s.h });
        City.colliders.push({ x0: s.x1 - 0.5, x1: s.x1, z0: s.z0, z1: dz, tag: 'dojo', h: s.h });
        // 복싱 링 (30, -24)
        const rx4 = 30, rz4 = -24, rw = 3.6;
        g.box(rx4 - rw, rx4 + rw, 0.05, 0.65, rz4 - rw, rz4 + rw, ringC, 0.02);
        g.box(rx4 - rw - 0.15, rx4 + rw + 0.15, 0.65, 0.78, rz4 - rw - 0.15, rz4 + rw + 0.15, [0.3, 0.3, 0.34], 0);
        for (const [px3, pz3] of [[rx4 - rw, rz4 - rw], [rx4 + rw, rz4 - rw], [rx4 - rw, rz4 + rw], [rx4 + rw, rz4 + rw]]) {
          g.cyl('y', px3, 1.6, pz3, 0.12, 0.12, 1.9, 8, [0.42, 0.42, 0.48], 0.05);
          for (const ry2 of [0.9, 1.35, 1.8]) g.box(px3 - 0.15, px3 + 0.15, ry2 - 0.06, ry2 + 0.06, pz3 - 0.15, pz3 + 0.15, accent, 0.5);
        }
        for (const ry2 of [0.95, 1.45, 1.95]) {
          g.box(rx4 - rw, rx4 + rw, ry2 - 0.03, ry2 + 0.03, rz4 - rw - 0.06, rz4 - rw + 0.02, ropeC, 0.15);
          g.box(rx4 - rw, rx4 + rw, ry2 - 0.03, ry2 + 0.03, rz4 + rw - 0.02, rz4 + rw + 0.06, ropeC, 0.15);
          g.box(rx4 - rw - 0.06, rx4 - rw + 0.02, ry2 - 0.03, ry2 + 0.03, rz4 - rw, rz4 + rw, ropeC, 0.15);
          g.box(rx4 + rw - 0.02, rx4 + rw + 0.06, ry2 - 0.03, ry2 + 0.03, rz4 - rw, rz4 + rw, ropeC, 0.15);
        }
        City.colliders.push({ x0: rx4 - rw - 0.2, x1: rx4 + rw + 0.2, z0: rz4 - rw - 0.2, z1: rz4 + rw + 0.2, tag: 'ring', h: 0.9 });
        // MMA 매트 (30, -14)
        const mx = 30, mz = -14;
        g.box(mx - 4.2, mx + 4.2, 0.05, 0.12, mz - 4.0, mz + 4.0, matC, 0.02);
        g.box(mx - 4.0, mx + 4.0, 0.12, 0.14, mz - 3.8, mz + 3.8, matD, 0.02);
        // 케이지 펜스 (뒤/좌/우)
        for (let k = 0; k <= 8; k++) {
          const px4 = mx - 4.2 + (8.4 * k) / 8;
          g.cyl('y', px4, 1.2, mz - 4.2, 0.06, 0.06, 2.4, 6, [0.4, 0.4, 0.44], 0);
        }
        g.box(mx - 4.2, mx + 4.2, 2.3, 2.42, mz - 4.3, mz - 4.1, [0.35, 0.35, 0.4], 0.05);
        // 펀칭백 2개 + 락커 + 코치 자리
        g.cyl('y', s.x0 + 3, 1.5, s.z0 + 4, 0.32, 0.28, 2.2, 10, [0.24, 0.14, 0.12], 0.02);
        g.cyl('y', s.x0 + 3, 3.0, s.z0 + 4, 0.06, 0.06, 1.2, 6, [0.4, 0.4, 0.44], 0);
        for (let k = 0; k < 4; k++) g.box(s.x1 - 2.6, s.x1 - 1.6, 0.1 + k * 0.55, 0.5 + k * 0.55, s.z0 + 3, s.z0 + 4.2, [0.2, 0.24, 0.3], 0.02);
        g.box(s.x0 + 1.2, s.x0 + 8.4, 3.4, 4.4, s.z0 + 0.45, s.z0 + 0.6, [0.1, 0.1, 0.12], 0.1);
        g.box(s.x0 + 1.4, s.x0 + 8.2, 3.55, 4.25, s.z0 + 0.35, s.z0 + 0.45, accent, 0.8);
      }

      if (s.kind === 'spray') {
        const ac = s.accent || [1, 0.32, 0.72];
        flat(g, -61, -39, 98.5, 111, 0.02, [0.36, 0.36, 0.4], 0.04, 6);
        flat(g, s.x0 - 0.6, s.x1 + 0.6, s.z0 - 0.4, s.z1 + 2.2, 0.035, concrete, 0, 6);
        g.box(s.x0, s.x1, 0, s.h, s.z0, s.z0 + 0.8, wallC, 0);
        g.box(s.x0, s.x0 + 0.8, 0, s.h, s.z0, s.z1, wallC, 0);
        g.box(s.x1 - 0.8, s.x1, 0, s.h, s.z0, s.z1, wallC, 0);
        // 루프 + 네온 테두리
        g.box(s.x0 - 0.25, s.x1 + 0.25, s.h, s.h + 0.32, s.z0 - 0.25, s.z1 + 0.35, roofC, 0);
        g.box(s.x0 - 0.25, s.x1 + 0.25, s.h - 0.08, s.h, s.z1 + 0.25, s.z1 + 0.35, ac, 1);
        g.box(s.x0 - 0.35, s.x0 - 0.25, s.h - 0.5, s.h + 0.1, s.z0, s.z1, ac, 1);
        g.box(s.x1 + 0.25, s.x1 + 0.35, s.h - 0.5, s.h + 0.1, s.z0, s.z1, ac, 1);
        // 입구 위 네온 바
        g.box(s.x0 + 1.2, s.x1 - 1.2, s.h - 0.9, s.h - 0.65, s.z1 - 0.18, s.z1 - 0.06, ac, 1);
        // 실내: 리프트 · 공구장 · 페인트 통
        g.box((s.x0 + s.x1) / 2 - 1.4, (s.x0 + s.x1) / 2 + 1.4, 0.02, 0.22, s.z0 + 2.2, s.z0 + 5.4, metal, 0.02);
        g.box(s.x0 + 0.9, s.x0 + 2.1, 0, 1.1, s.z0 + 0.9, s.z0 + 1.8, [0.6, 0.24, 0.16], 0);
        for (let k = 0; k < 4; k++) g.cyl('y', s.x1 - 1.5, 0.2, s.z0 + 1.4 + k * 0.5, 0.16, 0.16, 0.4, 8, [0.9, 0.35, 0.7], 0);
        // 실내 형광등
        g.box(s.x0 + 2, s.x1 - 2, s.h - 0.18, s.h - 0.1, s.z0 + 3, s.z1 - 2.4, [1, 0.96, 0.82], 1);
      } else if (s.kind === 'safe') {
        const ac = s.accent || [0.2, 0.95, 1];
        const wc = [0.93, 0.88, 0.78], wcD = [0.78, 0.72, 0.6];
        const x0 = s.x0, x1 = s.x1, z0 = s.z0, z1 = s.z1, zc = (z0 + z1) / 2;
        const doorZ0 = z0 + 3.4, doorZ1 = z0 + 5.0;
        flat(g, x0 - 0.4, x1 + 0.4, z0 - 0.4, z1 + 0.4, 0.02, [0.62, 0.56, 0.46], 0, 5);
        g.box(x0, x1, 0, s.h, z0, z0 + 0.7, wc, 0);
        g.box(x0, x1, 0, s.h, z1 - 0.7, z1, wc, 0);
        g.box(x1 - 0.7, x1, 0, s.h, z0, z1, wc, 0);
        g.box(x0, x0 + 0.7, 0, s.h, z0, doorZ0, wc, 0);
        g.box(x0, x0 + 0.7, 0, s.h, doorZ1, z1, wc, 0);
        // 문틀 + 네온
        g.box(x0 - 0.06, x0 + 0.1, 2.15, 2.3, doorZ0 - 0.12, doorZ1 + 0.12, ac, 1);
        g.box(x0 - 0.05, x0 + 0.12, 0, 2.3, doorZ0 - 0.12, doorZ0, ac, 1);
        g.box(x0 - 0.05, x0 + 0.12, 0, 2.3, doorZ1, doorZ1 + 0.12, ac, 1);
        // 지붕 (테라스 난간 포함)
        g.box(x0 - 0.35, x1 + 0.35, s.h, s.h + 0.3, z0 - 0.35, z1 + 0.35, [0.56, 0.5, 0.44], 0);
        for (const yy of [s.h + 0.3, s.h + 0.72]) {
          g.box(x0 - 0.35, x1 + 0.35, yy, yy + 0.08, z1 + 0.22, z1 + 0.3, [0.78, 0.72, 0.64], 0);
          g.box(x0 - 0.35, x0 - 0.27, yy, yy + 0.08, z0 - 0.3, z1 + 0.3, [0.78, 0.72, 0.64], 0);
        }
        // 창문 (따뜻한 빛) — 남/북 벽
        g.box(x0 + 2.2, x0 + 4.6, 1.5, 2.6, z0 + 0.62, z0 + 0.74, [1, 0.86, 0.55], 0.7);
        g.box(x0 + 1.6, x0 + 3.2, 1.5, 2.6, z1 - 0.74, z1 - 0.62, [1, 0.86, 0.58], 0.65);
        // 차양
        g.box(x0 - 1.6, x0 + 0.1, 2.5, 2.6, doorZ0 - 0.2, doorZ1 + 0.2, [0.66, 0.32, 0.4], 0);
        for (const pz2 of [doorZ0, doorZ1]) g.box(x0 - 1.55, x0 - 1.45, 0, 2.5, pz2 - 0.05, pz2 + 0.05, wcD, 0);
        // 실내 마감 — 은은한 발광으로 내부가 보이게
        flat(g, x0 + 0.7, x1 - 0.7, z0 + 0.7, z1 - 0.7, 0.03, [0.62, 0.55, 0.46], 0.22, 4);
        g.box(x0 + 0.72, x0 + 0.8, 0.06, 2.45, z1 - 1.7, z1 - 0.72, [0.86, 0.78, 0.66], 0.16);
        g.box(x0 + 0.7, x1 - 0.7, 0.06, 2.45, z0 + 0.7, z0 + 0.78, [0.86, 0.78, 0.66], 0.16);
        // 서쪽(출입구 쪽) 창문 + 현관 조명
        g.box(x0 - 0.02, x0 + 0.1, 1.45, 2.45, (doorZ0 + doorZ1) / 2 + 1.0, (doorZ0 + doorZ1) / 2 + 2.4, [1, 0.9, 0.66], 0.55);
        // 실내: 침대 · 옷장 · 소파 · 러그 · TV
        g.box(x1 - 3.8, x1 - 1.4, 0.02, 0.5, z0 + 0.9, z0 + 2.7, [0.42, 0.26, 0.22], 0);
        g.box(x1 - 3.8, x1 - 1.4, 0.5, 0.72, z0 + 0.9, z0 + 2.7, [0.95, 0.93, 0.97], 0);
        g.box(x1 - 1.3, x1 - 0.75, 0, 2.1, z0 + 0.9, z0 + 2.9, [0.4, 0.28, 0.22], 0);
        g.box(x0 + 1.2, x0 + 3.2, 0, 0.85, z1 - 1.6, z1 - 0.8, [0.3, 0.36, 0.5], 0);
        g.box(x0 + 1.0, x0 + 3.6, 0.02, 0.05, zc - 1.2, z1 - 1.8, [0.55, 0.24, 0.3], 0);
        g.box(x0 + 0.75, x0 + 0.85, 1.2, 1.9, zc - 0.8, zc + 0.4, [0.06, 0.06, 0.09], 0.15);
        // 동쪽 안벽 마감 (문으로 들어갔을 때 보이는 면)
        g.box(x1 - 0.76, x1 - 0.7, 0.06, 2.5, z0 + 0.7, z1 - 0.7, [0.9, 0.82, 0.68], 0.30);
        g.box(x0 + 0.7, x1 - 0.7, 0.06, 2.5, z1 - 0.78, z1 - 0.7, [0.88, 0.8, 0.66], 0.26);
        // 실내등 (천장 조명 2개)
        g.box(x0 + 1.6, x1 - 1.6, s.h - 0.18, s.h - 0.1, zc - 1.2, zc + 1.2, [1, 0.92, 0.74], 1);
        g.box(x0 + 1.1, x0 + 2.9, s.h - 0.16, s.h - 0.1, z0 + 1.4, z0 + 2.2, [1, 0.9, 0.7], 1);
      } else if (s.kind === 'gas') {
        const ac = s.accent || [1, 0.6, 0.2];
        flat(g, s.x0, s.x1, s.z0, s.z1, 0.03, [0.36, 0.35, 0.37], 0, 8);
        // 캐노피
        g.box(s.x0, s.x1, s.h - 0.5, s.h, s.z0, s.z1, [0.82, 0.82, 0.86], 0);
        g.box(s.x0, s.x1, s.h - 0.62, s.h - 0.5, s.z0, s.z1, ac, 0.85);
        g.box(s.x0, s.x1, s.h - 0.68, s.h - 0.62, s.z0 + 0.6, s.z1 - 0.6, [1, 0.95, 0.8], 1);
        for (const [gx, gz] of [[26, 129.4], [38, 129.4], [26, 134], [38, 134]]) {
          g.cyl('y', gx, (s.h - 0.5) / 2, gz, 0.2, 0.2, s.h - 0.5, 8, metal, 0);
        }
        // 매점
        g.box(s.x0, s.x0 + 6.2, 0, 3.2, s.z1 - 2.4, s.z1, [0.72, 0.68, 0.62], 0);
        g.box(s.x0 + 0.4, s.x0 + 5.6, 1.4, 2.4, s.z1 - 2.5, s.z1 - 2.38, [0.2, 0.7, 0.9], 0.55);
        // 기름값 표지판
        g.cyl('y', 22.4, 3.2, 128.4, 0.14, 0.14, 6.4, 8, metal, 0);
        g.box(20.6, 24.2, 6.4, 8.4, 128.2, 128.6, [0.1, 0.1, 0.14], 0);
        g.box(20.8, 24.0, 6.6, 8.2, 128.14, 128.18, ac, 0.9);
      } else if (s.kind === 'store') {
        // 24시 마트 앞 카운터 + 차양
        const ac = s.accent || [0.3, 1, 0.65];
        g.box(-52, -48, 0, 1.15, 97.9, 98.9, [0.25, 0.42, 0.34], 0);
        g.box(-52, -48, 1.15, 1.25, 97.8, 99.0, [0.86, 0.84, 0.8], 0);
        g.box(-50.6, -49.9, 1.25, 1.62, 98.1, 98.6, [0.16, 0.16, 0.2], 0.15);
        g.box(-50.55, -49.95, 1.35, 1.52, 98.08, 98.12, [0.35, 0.95, 0.75], 1);
        // 차양 (건물 앞)
        g.box(-52.4, -47.6, 2.62, 2.74, 97.0, 99.9, [0.2, 0.22, 0.26], 0);
        g.box(-52.4, -47.6, 2.56, 2.62, 99.86, 99.94, ac, 1);
        g.box(-52.4, -47.6, 2.2, 2.26, 99.9, 99.96, [1, 0.95, 0.8], 1);
        for (const px2 of [-52.3, -47.7]) g.box(px2 - 0.06, px2 + 0.06, 0, 2.62, 99.8, 99.92, [0.16, 0.16, 0.2], 0);
        // 매대
        g.box(-55.4, -52.4, 0, 1.1, 97.6, 98.4, [0.3, 0.3, 0.36], 0);
        // 매장 안쪽 따뜻한 빛 (계산대 뒤)
        g.box(-56.6, -47.4, 2.55, 2.62, 97.02, 97.4, [1, 0.9, 0.62], 1);
        for (let k = 0; k < 6; k++) g.box(-55.2 + k * 0.45, -55.0 + k * 0.45, 1.1, 1.24, 97.7, 98.3, [0.9, 0.6, 0.3], 0.25);
      } else if (s.kind === 'helipad') {
        const y = s.y || 0, r = s.r || 5;
        g.cyl('y', s.x, y + 0.03, s.z, r, r, 0.06, 24, [0.18, 0.18, 0.2], 0);
        g.cyl('y', s.x, y + 0.07, s.z, r - 0.35, r - 0.35, 0.03, 24, [0.92, 0.88, 0.2], 0.55);
        const wc = [0.98, 0.98, 0.98];
        g.box(s.x - 2.0, s.x - 1.0, y + 0.08, y + 0.12, s.z - 1.9, s.z + 1.9, wc, 0.5);
        g.box(s.x + 1.0, s.x + 2.0, y + 0.08, y + 0.12, s.z - 1.9, s.z + 1.9, wc, 0.5);
        g.box(s.x - 1.0, s.x + 1.0, y + 0.08, y + 0.12, s.z - 0.5, s.z + 0.5, wc, 0.5);
      }
    }
  }

  // 큰 바닥면을 쪼개 그리기 (정점별 안개 보간 오차 방지 — 먼 곳만 자연스럽게 안개에 묻히도록)
  function flat(g, x0, x1, z0, z1, y, col, emis, step, tile, uvs) {
    step = step || 18;
    const dx = x1 - x0, dz = z1 - z0;
    const nx = Math.max(1, Math.ceil(Math.abs(dx) / step)), nz = Math.max(1, Math.ceil(Math.abs(dz) / step));
    for (let i = 0; i < nx; i++) {
      const ax = x0 + (dx * i) / nx, bx = x0 + (dx * (i + 1)) / nx;
      for (let j = 0; j < nz; j++) {
        const az = z0 + (dz * j) / nz, bz = z0 + (dz * (j + 1)) / nz;
        if (tile != null && tile >= 0) g.quadT([ax, y, az], [ax, y, bz], [bx, y, bz], [bx, y, az], [0, 1, 0], col, emis || 0, 0, tile, uvs || 4);
        else g.quad([ax, y, az], [ax, y, bz], [bx, y, bz], [bx, y, az], [0, 1, 0], col, emis || 0);
      }
    }
  }

  function buildPalm(g, p) {
    const h = p.h, lean = Math.sin(p.phase) * 1.25;
    const trunkC = [0.50, 0.36, 0.24], trunkD = [0.36, 0.25, 0.16], trunkL = [0.62, 0.47, 0.31];
    const leafDeep = [0.09, 0.34, 0.15], leafA = [0.13, 0.46, 0.2], leafB = [0.18, 0.56, 0.24], leafC = [0.26, 0.63, 0.3];
    // ---- 굽은 원통 줄기: 10마디 테이퍼 + 마디 테 (각진 상자 느낌 제거) ----
    const SEG = 10;
    const ptAt = (t) => [
      p.x + lean * t * t + Math.sin(p.phase * 2) * 0.35 * t * t,
      h * t,
      p.z + Math.sin(p.phase * 2) * 0.45 * t * t + Math.cos(p.phase) * 0.3 * t * t
    ];
    // 뿌리 플레어 (밑동)
    g.cyl('y', p.x, 0.16, p.z, 0.55, 0.4, 0.32, 9, trunkD, 0);
    for (let k = 0; k < SEG; k++) {
      const t0 = k / SEG, t1 = (k + 1) / SEG;
      const c0 = ptAt(t0), c1 = ptAt(t1);
      const r0 = 0.35 - t0 * 0.20, r1 = 0.35 - t1 * 0.20;
      const col = k % 2 ? trunkC : (k % 3 === 0 ? trunkD : trunkL);
      const dx = c1[0] - c0[0], dy = c1[1] - c0[1], dz = c1[2] - c0[2];
      const len = Math.hypot(dx, dy, dz) || 1;
      const ax = [dx / len, dy / len, dz / len];
      // 수직에 가까운 횡단 축 두 개
      let ux = [1, 0, 0];
      if (Math.abs(ax[0]) > 0.9) ux = [0, 0, 1];
      // 횡단축 직교화
      const d0 = ux[0] * ax[0] + ux[1] * ax[1] + ux[2] * ax[2];
      ux = [ux[0] - ax[0] * d0, ux[1] - ax[1] * d0, ux[2] - ax[2] * d0];
      const ul = Math.hypot(ux[0], ux[1], ux[2]) || 1;
      ux = [ux[0] / ul, ux[1] / ul, ux[2] / ul];
      const vx = [ax[1] * ux[2] - ax[2] * ux[1], ax[2] * ux[0] - ax[0] * ux[2], ax[0] * ux[1] - ax[1] * ux[0]];
      const NS = 8;
      for (let i = 0; i < NS; i++) {
        const a0 = (i / NS) * Math.PI * 2, a1 = ((i + 1) / NS) * Math.PI * 2;
        const P0 = (r, a, c) => [
          c[0] + ux[0] * Math.cos(a) * r + vx[0] * Math.sin(a) * r,
          c[1] + ux[1] * Math.cos(a) * r + vx[1] * Math.sin(a) * r,
          c[2] + ux[2] * Math.cos(a) * r + vx[2] * Math.sin(a) * r
        ];
        const n0 = [ux[0] * Math.cos((a0 + a1) / 2) + vx[0] * Math.sin((a0 + a1) / 2), ux[1] * Math.cos((a0 + a1) / 2) + vx[1] * Math.sin((a0 + a1) / 2), ux[2] * Math.cos((a0 + a1) / 2) + vx[2] * Math.sin((a0 + a1) / 2)];
        g.quad(P0(r0, a0, c0), P0(r0, a1, c0), P0(r1, a1, c1), P0(r1, a0, c1), n0, col, 0);
      }
    }
    const top = ptAt(1);
    const tx = top[0], ty = top[1], tz = top[2];
    // 코코넛 다발
    if (Math.sin(p.phase * 3.1) > -0.35) {
      for (let k = 0; k < 4; k++) {
        const a = p.phase + k * 1.7;
        g.sphere(tx + Math.cos(a) * 0.3, ty - 0.26, tz + Math.sin(a) * 0.3, 0.2, 0.22, 0.2, 7, 4, [0.33, 0.22, 0.12], 0);
      }
    }
    // ---- 잎: 줄기(라키스) + 양쪽 잎갈래 다수 = 깃털 모양 ----
    const fronds = 11;
    const rnd = U.rng(1013 + Math.floor(p.phase * 91));
    for (let f = 0; f < fronds; f++) {
      const a = (f / fronds) * Math.PI * 2 + p.phase * 1.7;
      const len = 3.1 + rnd() * 1.7;
      const dx = Math.cos(a), dz = Math.sin(a);
      const sx = -dz, sz = dx;
      const droop = 0.7 + rnd() * 1.0;
      const lift = 0.5 + rnd() * 0.5;
      const N = 12;
      const pt = (u) => [
        tx + dx * len * u,
        ty + 0.22 + Math.sin(u * Math.PI * 0.9) * lift * 1.5 - u * u * droop * 2.6,
        tz + dz * len * u
      ];
      // 라키스(잎 중앙 줄기)
      for (let s = 0; s < 5; s++) {
        const u0 = s / 5, u1 = (s + 1) / 5;
        const p0 = pt(u0), p1 = pt(u1);
        const w0 = 0.055 * (1 - u0 * 0.7), w1 = 0.055 * (1 - u1 * 0.7);
        g.quad(
          [p0[0] + sx * w0, p0[1], p0[2] + sz * w0], [p0[0] - sx * w0, p0[1], p0[2] - sz * w0],
          [p1[0] - sx * w1, p1[1], p1[2] - sz * w1], [p1[0] + sx * w1, p1[1], p1[2] + sz * w1],
          [0, 1, 0], leafDeep, 0);
      }
      // 잎갈래 (양쪽)
      for (let s = 1; s < N; s++) {
        const u0 = s / N, u1 = Math.min(1, u0 + 0.14);
        const c0 = pt(u0), c1 = pt(u1);
        const ll = (0.95 - u0 * 0.5) * (0.8 + rnd() * 0.4);
        for (const sgn of [-1, 1]) {
          const tipX = c1[0] + sx * sgn * ll * 0.85 + dx * ll * 0.22;
          const tipZ = c1[2] + sz * sgn * ll * 0.85 + dz * ll * 0.22;
          const tipY = c1[1] - ll * (0.16 + u0 * 0.30);
          const col = sgn > 0 ? (u0 > 0.55 ? leafC : leafB) : (u0 > 0.55 ? leafB : leafA);
          g.quad(
            [c0[0] + sx * sgn * 0.02, c0[1], c0[2] + sz * sgn * 0.02],
            [c0[0], c0[1] - 0.01, c0[2]],
            [tipX + sx * sgn * 0.07, tipY + 0.03, tipZ + sz * sgn * 0.07],
            [tipX - sx * sgn * 0.07, tipY - 0.02, tipZ - sz * sgn * 0.07],
            [sx * sgn * 0.35, 1, sz * sgn * 0.35], col, 0);
        }
      }
    }
    // 시든 잎(갈색 스커트) — 나무마다 몇 장
    const dead = 3 + (Math.floor(p.phase * 10) % 3);
    for (let d = 0; d < dead; d++) {
      const a = (d / dead) * Math.PI * 2 + p.phase;
      const dx = Math.cos(a), dz = Math.sin(a);
      const sx = -dz, sz = dx;
      const len = 1.5 + (d % 2) * 0.5;
      g.quad(
        [tx, ty - 0.1, tz], [tx - sx * 0.18, ty - 0.25, tz - sz * 0.18],
        [tx + dx * len, ty - 0.95 - len * 0.35, tz + dz * len], [tx + dx * len * 0.8 + sx * 0.2, ty - 0.75, tz + dz * len * 0.8 + sz * 0.2],
        [0, 1, 0], [0.34, 0.24, 0.13], 0);
    }
  }

  function buildBoat(g, x, z, yaw, sc, hue) {
    const hull = [0.95, 0.95, 0.98], stripe = hue > 1 ? [1, 0.3, 0.6] : [0.15, 0.65, 0.9], deck = [0.82, 0.68, 0.5];
    const L = 9 * sc, W = 3 * sc, c = Math.cos(yaw), s = Math.sin(yaw);
    const P = (lx, y, lz) => [x + lx * c - lz * s, y, z + lx * s + lz * c];
    const b = [P(-L / 2, -0.25, -W / 2), P(L / 2, -0.25, -W / 2), P(L / 2, -0.25, W / 2), P(-L / 2, -0.25, W / 2)];
    const t = [P(-L / 2, 0.5, -W / 2 * 0.8), P(L / 2 * 1.15, 0.62, -W / 2 * 0.45), P(L / 2 * 1.15, 0.62, W / 2 * 0.45), P(-L / 2, 0.5, W / 2 * 0.8)];
    g.hexa(b, t, hull, 0.06);
    // 데크
    const d0 = P(-L / 2 * 0.95, 0.52, -W / 2 * 0.7), d1 = P(L / 2 * 0.96, 0.63, -W / 2 * 0.38), d2 = P(L / 2 * 0.96, 0.63, W / 2 * 0.38), d3 = P(-L / 2 * 0.95, 0.52, W / 2 * 0.7);
    g.quad(d0, d1, d2, d3, [0, 1, 0], deck, 0);
    // 선체 스트라이프
    const s0 = P(-L / 2, 0.08, -W / 2 - 0.04), s1 = P(L / 2 * 1.06, 0.2, -W / 2 * 0.72), s2 = P(L / 2 * 1.06, 0.2, W / 2 * 0.72), s3 = P(-L / 2, 0.08, W / 2 + 0.04);
    g.quad(s0, s1, s2, s3, [0, 0.3, -1], stripe, 0.15);
    // 캐빈
    g.frustum(-L * 0.22, L * 0.12, -W * 0.32, W * 0.32, 0.56, -L * 0.16, L * 0.06, -W * 0.24, W * 0.24, 1.55 * sc + 0.2, hull, 0.06);
    g.box(-L * 0.15, L * 0.05, 1.0 * sc + 0.1, 1.35 * sc + 0.1, -W * 0.25, W * 0.25, [0.06, 0.1, 0.16], 0.12);
    g.box(-L * 0.12, L * 0.02, 1.55 * sc + 0.2, 1.62 * sc + 0.22, -W * 0.22, W * 0.22, stripe, 0.15);
    // 돛대와 등
    g.box(-L * 0.02, -L * 0.02 + 0.1 * sc, 1.6 * sc + 0.2, 1.6 * sc + 0.2 + 2.8 * sc, -0.05 * sc, 0.05 * sc, [0.8, 0.8, 0.86], 0.05);
    g.sphere(-L * 0.02 + 0.05 * sc, 1.6 * sc + 0.2 + 2.85 * sc, 0, 0.12 * sc, 0.12 * sc, 0.12 * sc, 6, 4, [1, 0.85, 0.4], 1);
  }

  function wallTileFor(b) {
    const TX = VC6.TexAtlas.ID;
    const k = b.kind;
    if (k === 'tower') {
      // 유리 커튼월: 색온도에 따라 두 종류
      return (b.base[2] > b.base[0] + 0.03) ? TX.GLASS_B : TX.GLASS_A;
    }
    if (k === 'warehouse') return TX.METAL;
    if (k === 'police') return TX.PANEL;
    if (k === 'harbor') return TX.CONCRETE;
    // 나머지(호텔·상점·클럽·모텔)는 스터코 계열 — 색상 성분으로 고른다
    const r = b.base[0], g2 = b.base[1], b2 = b.base[2];
    if (g2 > r + 0.04) return TX.STUCCO_MINT;
    if (r > b2 + 0.10) return TX.STUCCO_PINK;
    if (r > 0.9 && g2 > 0.88) return TX.PLASTER;
    return TX.STUCCO;
  }

  function buildBuildingGeo(g, b) {
    const base = b.base, accent = b.accent;
    const TX = VC6.TexAtlas.ID;
    const top = [base[0] * 0.82, base[1] * 0.82, base[2] * 0.82];
    const darkTrim = [0.09, 0.09, 0.12];
    const wt = wallTileFor(b);
    const glassy = b.kind === 'tower';
    // 벽면 자체 색감은 타일 밝기에 맞춰 보정 (유리는 살짝 밝게)
    const wallTint = glassy
      ? [Math.min(1, base[0] * 2.5 + 0.10), Math.min(1, base[1] * 2.5 + 0.11), Math.min(1, base[2] * 2.5 + 0.14)]
      : base;
    g.boxTex(b.x0, b.x1, 0, b.h, b.z0, b.z1, wt, glassy ? 8 : 4.2, wallTint, 0, 0, 'nswe');
    // 옥상 바닥
    g.quadT([b.x0, b.h, b.z0], [b.x0, b.h, b.z1], [b.x1, b.h, b.z1], [b.x1, b.h, b.z0], [0, 1, 0], top, 0, 0, TX.ROOF, 3);
    // 1층 스타일러스 베이스 몰딩
    g.box(b.x0 - 0.12, b.x1 + 0.12, 0, 0.55, b.z0 - 0.12, b.z1 + 0.12, [base[0] * 0.6, base[1] * 0.6, base[2] * 0.62], 0);
    // 상자 옥상
    g.boxTex(b.x0 + 0.15, b.x1 - 0.15, b.h, b.h + 0.35, b.z0 + 0.15, b.z1 - 0.15, TX.CONCRETE, 3, top, 0, 0, 'nswe');
    const tiers = b.tiers || [];
    for (const t of tiers) {
      g.boxTex(t.x0, t.x1, t.y0, t.y1, t.z0, t.z1, wt, glassy ? 8 : 4.2, wallTint, 0, 0, 'nswe');
      g.quadT([t.x0, t.y1, t.z0], [t.x0, t.y1, t.z1], [t.x1, t.y1, t.z1], [t.x1, t.y1, t.z0], [0, 1, 0], top, 0, 0, TX.ROOF, 3);
    }

    const towerTop = tiers.length ? tiers[tiers.length - 1].y1 : b.h;
    const cx = (b.x0 + b.x1) / 2, cz = (b.z0 + b.z1) / 2;
    if (b.kind === 'tower') {
      g.box(cx - 0.18, cx + 0.18, towerTop, towerTop + 8, cz - 0.18, cz + 0.18, [0.6, 0.62, 0.7], 0);
      g.box(cx - 0.32, cx + 0.32, towerTop + 8, towerTop + 8.5, cz - 0.32, cz + 0.32, [1, 0.15, 0.15], 1);
      g.box(cx - 1.5, cx + 1.5, towerTop, towerTop + 1.6, cz - 1.5, cz + 1.5, top, 0);
      // 타워 네온 크라운(상단 띠) + 모서리 네온 버티컬
      const yb = b.h - 1.0, yb2 = towerTop - 0.9;
      for (const [ya, yc] of [[yb, yb + 0.34], [yb2, yb2 + 0.28]]) {
        g.box(b.x0 - 0.14, b.x1 + 0.14, ya, yc, b.z0 - 0.14, b.z0 - 0.02, accent, 1);
        g.box(b.x0 - 0.14, b.x1 + 0.14, ya, yc, b.z1 + 0.02, b.z1 + 0.14, accent, 1);
        g.box(b.x0 - 0.14, b.x0 - 0.02, ya, yc, b.z0, b.z1, accent, 1);
        g.box(b.x1 + 0.02, b.x1 + 0.14, ya, yc, b.z0, b.z1, accent, 1);
      }
      for (const [ex, ez] of [[b.x0, b.z0], [b.x1, b.z0], [b.x0, b.z1], [b.x1, b.z1]]) {
        g.box(ex - 0.12, ex + 0.12, 4, b.h - 1.0, ez - 0.12, ez + 0.12, accent, 0.95);
      }
      // 상단 티어 창문 발광 띠
      for (let k = 0; k < tiers.length; k++) {
        const t = tiers[k];
        g.box(t.x0, t.x1, t.y1 - 0.5, t.y1 - 0.2, t.z0 - 0.05, t.z0, accent, 0.85);
        g.box(t.x0, t.x1, t.y1 - 0.5, t.y1 - 0.2, t.z1, t.z1 + 0.05, accent, 0.85);
        g.box(t.x0 - 0.05, t.x0, t.y1 - 0.5, t.y1 - 0.2, t.z0, t.z1, accent, 0.85);
        g.box(t.x1, t.x1 + 0.05, t.y1 - 0.5, t.y1 - 0.2, t.z0, t.z1, accent, 0.85);
      }
    } else if (b.kind !== 'warehouse') {
      // 옥상 AC 유닛 + 물탱크
      g.box(cx - 3, cx - 1, b.h + 0.35, b.h + 1.3, cz - 2, cz - 0.4, [0.5, 0.52, 0.56], 0);
      g.box(cx + 1.4, cx + 2.6, b.h + 0.35, b.h + 1.1, cz + 0.6, cz + 2.2, [0.5, 0.52, 0.56], 0);
      if (b.kind === 'hotel') {
        g.cyl('y', cx + 3.2, b.h + 1.3, cz - 2.4, 1.05, 1.05, 2.0, 10, [0.55, 0.45, 0.38], 0);
        g.cyl('y', cx + 3.2, b.h + 2.4, cz - 2.4, 0.5, 0.05, 0.35, 10, [0.4, 0.33, 0.28], 0);
      }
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
      // 층별 실외기/발코니 라인 (호텔)
      if (b.kind === 'hotel') {
        for (let fl = 1; fl < floors; fl++) {
          const ly = fl * floorH - 0.18;
          if (ly + 0.25 > b.h - 0.5) break;
          if (f.nx === 1) g.box(f.fixed, f.fixed + 0.45, ly, ly + 0.18, f.o0 + 0.6, f.o0 + f.len - 0.6, [base[0] * 0.78, base[1] * 0.78, base[2] * 0.78], 0);
          else if (f.nx === -1) g.box(f.fixed - 0.45, f.fixed, ly, ly + 0.18, f.o0 + 0.6, f.o0 + f.len - 0.6, [base[0] * 0.78, base[1] * 0.78, base[2] * 0.78], 0);
          else if (f.nz === 1) g.box(f.o0 + 0.6, f.o0 + f.len - 0.6, ly, ly + 0.18, f.fixed, f.fixed + 0.45, [base[0] * 0.78, base[1] * 0.78, base[2] * 0.78], 0);
          else g.box(f.o0 + 0.6, f.o0 + f.len - 0.6, ly, ly + 0.18, f.fixed - 0.45, f.fixed, [base[0] * 0.78, base[1] * 0.78, base[2] * 0.78], 0);
        }
      }
      for (let fl = 0; fl < floors; fl++) {
        const wy = fl * floorH + (fl === 0 ? 1.3 : 1.05);
        if (wy + wH > b.h - 0.5) continue;
        for (let c = 0; c < cols; c++) {
          const isGround = fl === 0 && b.kind !== 'tower' && b.kind !== 'warehouse';
          const lit = rnd() < (isGround ? 0.8 : litP);
          if (!lit) {
            // 꺼진 창도 어두운 유리로 보이게
            if (fl > 0) {
              const c0 = [0.05, 0.08, 0.13];
              const off = 0.04;
              const u0 = f.o0 + c * segW + (segW - wW) / 2, u1 = u0 + wW;
              if (f.nx === 1) g.quad([f.fixed + off, wy, u0], [f.fixed + off, wy, u1], [f.fixed + off, wy + wH, u1], [f.fixed + off, wy + wH, u0], [1, 0, 0], c0, 0.02);
              else if (f.nx === -1) g.quad([f.fixed - off, wy, u0], [f.fixed - off, wy + wH, u0], [f.fixed - off, wy + wH, u1], [f.fixed - off, wy, u1], [-1, 0, 0], c0, 0.02);
              else if (f.nz === 1) g.quad([u0, wy, f.fixed + off], [u1, wy, f.fixed + off], [u1, wy + wH, f.fixed + off], [u0, wy + wH, f.fixed + off], [0, 0, 1], c0, 0.02);
              else g.quad([u0, wy, f.fixed - off], [u0, wy + wH, f.fixed - off], [u1, wy + wH, f.fixed - off], [u1, wy, f.fixed - off], [0, 0, -1], c0, 0.02);
            }
            continue;
          }
          const rr = rnd();
          const col = rr < 0.62 ? warm : rr < 0.85 ? cool : pink;
          const off = 0.07;
          const u0 = f.o0 + c * segW + (segW - wW) / 2, u1 = u0 + wW;
          const em = isGround ? 0.72 : 0.60;
          const wTile = TX.GLASS_A, wScale = 2.6;
          if (f.nx === 1) g.quadT([f.fixed + off, wy, u0], [f.fixed + off, wy, u1], [f.fixed + off, wy + wH, u1], [f.fixed + off, wy + wH, u0], [1, 0, 0], col, em, 0, wTile, wScale);
          else if (f.nx === -1) g.quadT([f.fixed - off, wy, u0], [f.fixed - off, wy + wH, u0], [f.fixed - off, wy + wH, u1], [f.fixed - off, wy, u1], [-1, 0, 0], col, em, 0, wTile, wScale);
          else if (f.nz === 1) g.quadT([u0, wy, f.fixed + off], [u1, wy, f.fixed + off], [u1, wy + wH, f.fixed + off], [u0, wy + wH, f.fixed + off], [0, 0, 1], col, em, 0, wTile, wScale);
          else g.quadT([u0, wy, f.fixed - off], [u0, wy + wH, f.fixed - off], [u1, wy + wH, f.fixed - off], [u1, wy, f.fixed - off], [0, 0, -1], col, em, 0, wTile, wScale);
        }
      }
      // 1층 상점 쇼윈도 띠 (호텔/상점/클럽/경찰서)
      if (b.kind !== 'tower' && b.kind !== 'warehouse' && b.kind !== 'harbor') {
        const sy0 = 0.75, sy1 = 3.0, off = 0.08;
        const c1 = [1.0, 0.82, 0.5], c2 = [0.5, 0.85, 1.0], c3 = [1.0, 0.55, 0.8];
        let u = f.o0 + 1.0;
        let seg = 0;
        while (u + 2.4 < f.o0 + f.len - 0.8) {
          const col = seg % 3 === 0 ? c1 : seg % 3 === 1 ? c2 : c3;
          if (rnd() < 0.78) {
            if (f.nx === 1) g.quad([f.fixed + off, sy0, u], [f.fixed + off, sy0, u + 2.0], [f.fixed + off, sy1, u + 2.0], [f.fixed + off, sy1, u], [1, 0, 0], col, 0.62);
            else if (f.nx === -1) g.quad([f.fixed - off, sy0, u], [f.fixed - off, sy1, u], [f.fixed - off, sy1, u + 2.0], [f.fixed - off, sy0, u + 2.0], [-1, 0, 0], col, 0.62);
            else if (f.nz === 1) g.quad([u, sy0, f.fixed + off], [u + 2.0, sy0, f.fixed + off], [u + 2.0, sy1, f.fixed + off], [u, sy1, f.fixed + off], [0, 0, 1], col, 0.62);
            else g.quad([u, sy0, f.fixed - off], [u, sy1, f.fixed - off], [u + 2.0, sy1, f.fixed - off], [u + 2.0, sy0, f.fixed - off], [0, 0, -1], col, 0.62);
          }
          u += 2.8; seg++;
        }
      }
    }

    // ---- 아르데코 네온 라인 (호텔/클럽/경찰서) + 루프 네온 크라운 ----
    if (b.artDeco || b.kind === 'club' || b.kind === 'police' || b.kind === 'hotel') {
      const off = 0.12;
      const bands = [[b.h - 0.55, 0.34], [b.h - 1.15, 0.14]];
      if (b.kind !== 'tower') bands.push([3.5, 0.26]);
      for (const [y, th] of bands) {
        if (y <= 0.5) continue;
        const y0 = y, y1 = y + th;
        g.quad([b.x1 + off, y0, b.z0], [b.x1 + off, y0, b.z1], [b.x1 + off, y1, b.z1], [b.x1 + off, y1, b.z0], [1, 0, 0], accent, 1);
        g.quad([b.x0 - off, y0, b.z0], [b.x0 - off, y1, b.z0], [b.x0 - off, y1, b.z1], [b.x0 - off, y0, b.z1], [-1, 0, 0], accent, 1);
        g.quad([b.x0, y0, b.z1 + off], [b.x1, y0, b.z1 + off], [b.x1, y1, b.z1 + off], [b.x0, y1, b.z1 + off], [0, 0, 1], accent, 1);
        g.quad([b.x0, y0, b.z0 - off], [b.x0, y1, b.z0 - off], [b.x1, y1, b.z0 - off], [b.x1, y0, b.z0 - off], [0, 0, -1], accent, 1);
      }
      for (const [px, pz] of [[b.x0, b.z0], [b.x1, b.z0], [b.x0, b.z1], [b.x1, b.z1]]) {
        g.box(px - 0.16, px + 0.16, 3.5, b.h - 0.55, pz - 0.16, pz + 0.16, accent, 1);
      }
      // 옥상 네온 라인
      const ry = b.h + 0.05;
      g.box(b.x0 - 0.05, b.x1 + 0.05, ry, ry + 0.18, b.z0 - 0.05, b.z0 + 0.05, accent, 1);
      g.box(b.x0 - 0.05, b.x1 + 0.05, ry, ry + 0.18, b.z1 - 0.05, b.z1 + 0.05, accent, 1);
      g.box(b.x0 - 0.05, b.x0 + 0.05, ry, ry + 0.18, b.z0, b.z1, accent, 1);
      g.box(b.x1 - 0.05, b.x1 + 0.05, ry, ry + 0.18, b.z0, b.z1, accent, 1);
    }

    // ---- 출입구 마퀴(차양) 캐노피 — 호텔/클럽/경찰서/상점 ----
    if (R3._canopy !== false && (b.kind === 'hotel' || b.kind === 'club' || b.kind === 'police' || b.kind === 'shop')) {
      const sides = [];
      if (b.z1 - b.z0 > 8) { sides.push({ z: b.z1, dir: 1 }); sides.push({ z: b.z0, dir: -1 }); }
      if (b.x1 - b.x0 > 8) { sides.push({ x: b.x1, dir: 1, axis: 'x' }); sides.push({ x: b.x0, dir: -1, axis: 'x' }); }
      for (const sd of sides) {
        const isX = sd.axis === 'x';
        const len = 5.6;
        const c = isX ? (b.z0 + b.z1) / 2 : (b.x0 + b.x1) / 2;
        const out = 1.9;
        const y0 = 3.3, y1 = 3.48;
        if (!isX) {
          const za = sd.z + sd.dir * 0.05, zb = sd.z + sd.dir * out;
          g.box(c - len / 2, c + len / 2, y0, y1, Math.min(za, zb), Math.max(za, zb), [0.09, 0.09, 0.13], 0);
          // 네온 테두리
          g.box(c - len / 2, c + len / 2, y0 - 0.07, y0, Math.min(za, zb) - (sd.dir > 0 ? 0 : 0), Math.min(za, zb) + 0.001, accent, 1);
          g.box(c - len / 2, c - len / 2 + 0.1, y0 - 0.07, y1 + 0.05, Math.min(za, zb), Math.max(za, zb), accent, 1);
          g.box(c + len / 2 - 0.1, c + len / 2, y0 - 0.07, y1 + 0.05, Math.min(za, zb), Math.max(za, zb), accent, 1);
          g.box(c - len / 2, c + len / 2, y1, y1 + 0.07, Math.min(za, zb), Math.max(za, zb), accent, 0.9);
          // 천장 다운라이트 (작은 원형 3개)
          for (const lx of [-len * 0.26, 0, len * 0.26]) {
            g.cyl('y', c + lx, y0 - 0.02, (Math.min(za, zb) + Math.max(za, zb)) / 2, 0.16, 0.16, 0.03, 8, [1, 0.9, 0.72], 0.85);
          }
          // 지지 기둥
          for (const sx of [-1, 1]) {
            const px = c + sx * (len / 2 - 0.35), pz = sd.z + sd.dir * (out - 0.35);
            g.box(px - 0.06, px + 0.06, 0, y0, pz - 0.06, pz + 0.06, darkTrim, 0);
          }
        } else {
          const xa = sd.x + sd.dir * 0.05, xb = sd.x + sd.dir * out;
          g.box(Math.min(xa, xb), Math.max(xa, xb), y0, y1, c - len / 2, c + len / 2, [0.09, 0.09, 0.13], 0);
          g.box(Math.min(xa, xb), Math.max(xa, xb), y1, y1 + 0.07, c - len / 2, c + len / 2, accent, 0.9);
          g.box(Math.min(xa, xb), Math.max(xa, xb), y0 - 0.07, y1 + 0.05, c - len / 2, c - len / 2 + 0.1, accent, 1);
          g.box(Math.min(xa, xb), Math.max(xa, xb), y0 - 0.07, y1 + 0.05, c + len / 2 - 0.1, c + len / 2, accent, 1);
          for (const lz of [-len * 0.26, 0, len * 0.26]) {
            g.cyl('y', (Math.min(xa, xb) + Math.max(xa, xb)) / 2, y0 - 0.02, c + lz, 0.16, 0.16, 0.03, 8, [1, 0.9, 0.72], 0.85);
          }
          for (const sz of [-1, 1]) {
            const pz = c + sz * (len / 2 - 0.35), px = sd.x + sd.dir * (out - 0.35);
            g.box(px - 0.06, px + 0.06, 0, y0, pz - 0.06, pz + 0.06, darkTrim, 0);
          }
        }
      }
    }
  }

  // ================= 파괴된 건물 메시 (균열 → 외벽 붕괴 → 잔해) =================
  function buildRuinGeo() {
    const g = new Geo();
    const D = VC6.Destruct;
    if (!D || !D.list) return new Float32Array(0);
    for (const b of D.list) {
      const d = b._d;
      if (!d || d.stage <= 0) continue;
      if (d.stage === 1) addDamageOverlayGeo(g, b, d);
      else if (d.stage === 2) addPartialRuinGeo(g, b, d);
      else addCollapsedRuinGeo(g, b, d);
    }
    let bad = 0;
    for (let i = 0; i < g.v.length; i++) if (!isFinite(g.v[i])) bad++;
    if (bad) console.error('VC6 ruin NaN/Inf floats:', bad);
    return new Float32Array(g.v);
  }

  // 1단계: 균열·그을음·바닥 파편 오버레이
  function addDamageOverlayGeo(g, b, d) {
    const rnd = U.rng(b.id * 131 + 17);
    const cx = (b.x0 + b.x1) / 2, cz = (b.z0 + b.z1) / 2;
    const w = b.x1 - b.x0, dp = b.z1 - b.z0;
    const h = Math.max(4, b.h);
    const scorch = [0.10, 0.09, 0.10], crackC = [0.07, 0.07, 0.08];
    const faces = [
      { axis: 'x', fixed: b.x1, sign: 1, o0: b.z0, len: dp },
      { axis: 'x', fixed: b.x0, sign: -1, o0: b.z0, len: dp },
      { axis: 'z', fixed: b.z1, sign: 1, o0: b.x0, len: w },
      { axis: 'z', fixed: b.z0, sign: -1, o0: b.x0, len: w }
    ];
    for (const f of faces) {
      const n = 6 + Math.floor(rnd() * 4);
      for (let i = 0; i < n; i++) {
        const u = f.o0 + 1.2 + rnd() * Math.max(0.5, f.len - 2.4);
        const halfW = 0.8 + rnd() * 2.2;
        const y0 = Math.min(h - 1.2, 1.2 + rnd() * Math.max(1, h * 0.62));
        const y1 = Math.min(h - 0.6, y0 + 1.4 + rnd() * Math.min(5, h * 0.3));
        const u0 = Math.max(f.o0 + 0.1, u - halfW), u1 = Math.min(f.o0 + f.len - 0.1, u + halfW);
        if (u1 - u0 < 0.3) continue;
        const off = 0.07 * f.sign;
        if (f.axis === 'x') {
          const x = f.fixed + off;
          if (f.sign > 0) g.quad([x, y0, u0], [x, y0, u1], [x, y1, u1], [x, y1, u0], [1, 0, 0], scorch, 0.02);
          else g.quad([x, y0, u0], [x, y1, u0], [x, y1, u1], [x, y0, u1], [-1, 0, 0], scorch, 0.02);
        } else {
          const z = f.fixed + off;
          if (f.sign > 0) g.quad([u0, y0, z], [u1, y0, z], [u1, y1, z], [u0, y1, z], [0, 0, 1], scorch, 0.02);
          else g.quad([u0, y0, z], [u0, y1, z], [u1, y1, z], [u1, y0, z], [0, 0, -1], scorch, 0.02);
        }
      }
      for (let i = 0; i < 4; i++) {
        const u = f.o0 + 1 + rnd() * Math.max(0.5, f.len - 2);
        const ya = Math.min(h - 1, 1 + rnd() * Math.max(1, h * 0.6));
        const len = 1.5 + rnd() * Math.min(6, h * 0.4);
        const du = (rnd() - 0.5) * 2.4;
        const yb = Math.min(h - 0.4, ya + len);
        const off = 0.1 * f.sign;
        let a, c;
        if (f.axis === 'x') { a = [f.fixed + off, ya, u]; c = [f.fixed + off, yb, u + du]; }
        else { a = [u, ya, f.fixed + off]; c = [u + du, yb, f.fixed + off]; }
        g.beam(a, c, 0.09, 0.09, crackC, 0);
      }
    }
    for (let i = 0; i < 7; i++) {
      const a = rnd() * Math.PI * 2;
      const x = cx + Math.cos(a) * (w * 0.5 + 0.6 + rnd() * 1.4);
      const z = cz + Math.sin(a) * (dp * 0.5 + 0.6 + rnd() * 1.4);
      const s = 0.3 + rnd() * 0.45;
      g.boxRot(x, s * 0.5, z, s * 1.5, s, s * 1.2, rnd() * 6, [0.55 + rnd() * 0.1, 0.53, 0.5], 0);
    }
  }

  // 2단계: 외벽 붕괴 — 들쭉날쭉한 잔벽 + 드러난 바닥 슬래브 + 철골 + 잔해
  function addPartialRuinGeo(g, b, d) {
    const rnd = U.rng(b.id * 211 + 53);
    const w = b.x1 - b.x0, dp = b.z1 - b.z0;
    const cx = (b.x0 + b.x1) / 2, cz = (b.z0 + b.z1) / 2;
    const partH = b._roofY != null ? b._roofY : Math.max(4, b.h * 0.4);
    const cw = [0.62, 0.61, 0.59], cwD = [0.4, 0.39, 0.38], slab = [0.5, 0.49, 0.48], dark = [0.12, 0.11, 0.12];
    // 안쪽 어두운 코어 (뻥 뚫린 내부)
    g.box(b.x0 + 0.4, b.x1 - 0.4, 0.02, partH * 0.86, b.z0 + 0.4, b.z1 - 0.4, dark, 0);
    const sides = [
      { ax: 'x', x0: b.x0, x1: b.x1, z: b.z0 },
      { ax: 'x', x0: b.x0, x1: b.x1, z: b.z1 },
      { ax: 'z', z0: b.z0, z1: b.z1, x: b.x0 },
      { ax: 'z', z0: b.z0, z1: b.z1, x: b.x1 }
    ];
    const th = 0.55;
    for (const sd of sides) {
      const len = sd.ax === 'x' ? (sd.x1 - sd.x0) : (sd.z1 - sd.z0);
      const segs = Math.max(3, Math.round(len / 4.2));
      const sl = len / segs;
      for (let k = 0; k < segs; k++) {
        const rr = rnd();
        const hh = rr < 0.32 ? 0.15 + rnd() * 0.5 : partH * (0.55 + rnd() * 0.5);
        const kk = 0.8 + rnd() * 0.35;
        const col = [cw[0] * kk, cw[1] * kk, cw[2] * kk];
        const a0 = (sd.ax === 'x' ? sd.x0 : sd.z0) + k * sl;
        if (sd.ax === 'x') {
          g.box(a0, a0 + sl * 0.96, 0, hh, sd.z - th / 2, sd.z + th / 2, col, 0);
          if (hh > partH * 0.5 && rnd() < 0.5) g.box(a0 + sl * 0.1, a0 + sl * 0.5, hh, hh + rnd() * 0.8, sd.z - th / 2, sd.z + th / 2, cwD, 0);
        } else {
          g.box(sd.x - th / 2, sd.x + th / 2, 0, hh, a0, a0 + sl * 0.96, col, 0);
          if (hh > partH * 0.5 && rnd() < 0.5) g.box(sd.x - th / 2, sd.x + th / 2, hh, hh + rnd() * 0.8, a0 + sl * 0.1, a0 + sl * 0.5, cwD, 0);
        }
      }
    }
    const floors = Math.max(1, Math.floor(partH / 3.4));
    for (let fl = 1; fl <= floors; fl++) {
      const fy = fl * 3.4;
      if (fy > partH - 0.4) break;
      const shrink = 0.3 + rnd() * 1.2;
      g.box(b.x0 + shrink, b.x1 - shrink, fy - 0.22, fy, b.z0 + shrink * 0.6, b.z1 - shrink * 0.6, slab, 0);
    }
    const steel = [0.36, 0.24, 0.17], steelD = [0.3, 0.32, 0.36];
    const corners = [[b.x0 + 0.7, b.z0 + 0.7], [b.x1 - 0.7, b.z0 + 0.7], [b.x0 + 0.7, b.z1 - 0.7], [b.x1 - 0.7, b.z1 - 0.7]];
    for (const [px, pz] of corners) {
      const top = partH * (0.8 + rnd() * 0.5);
      g.box(px - 0.14, px + 0.14, 0, top, pz - 0.14, pz + 0.14, steelD, 0.04);
      if (rnd() < 0.6) g.beam([px, top, pz], [px + (rnd() - 0.5) * 2.4, top + 1.2 + rnd() * 2.2, pz + (rnd() - 0.5) * 2.4], 0.09, 0.09, steel, 0);
    }
    for (let i = 0; i < 6; i++) {
      const x = b.x0 + 1 + rnd() * Math.max(1, w - 2), z = b.z0 + 1 + rnd() * Math.max(1, dp - 2);
      const hh = 0.4 + rnd() * partH * 0.6;
      g.beam([x, 0.2, z], [x + (rnd() - 0.5) * 1.6, hh + 1.2 + rnd() * 2, z + (rnd() - 0.5) * 1.6], 0.07, 0.07, steel, 0);
    }
    for (let i = 0; i < 22; i++) {
      const x = cx + (rnd() - 0.5) * w * 0.95, z = cz + (rnd() - 0.5) * dp * 0.95;
      const sx = 0.8 + rnd() * 2.2, sy = 0.25 + rnd() * 0.9, sz = 0.8 + rnd() * 2.2;
      const kk2 = 0.55 + rnd() * 0.35;
      g.boxRot(x, sy * 0.5, z, sx, sy, sz, rnd() * 6, [cw[0] * kk2, cw[1] * kk2, cw[2] * kk2], 0);
    }
    for (let i = 0; i < 8; i++) {
      const a = rnd() * Math.PI * 2, rx2 = w * 0.55 + 1 + rnd() * 3, rz2 = dp * 0.55 + 1 + rnd() * 3;
      const x = cx + Math.cos(a) * rx2, z = cz + Math.sin(a) * rz2;
      const sx = 0.5 + rnd() * 0.9, sy = 0.18 + rnd() * 0.4;
      g.boxRot(x, sy * 0.5, z, sx, sy, sx, rnd() * 6, cwD, 0);
    }
  }

  // 3단계: 완전 붕괴 — 콘크리트 잔해 언덕 + 드러난 철골·철근 + 흘러나온 먼지
  function addCollapsedRuinGeo(g, b, d) {
    const rnd = U.rng(b.id * 307 + 91);
    const w = b.x1 - b.x0, dp = b.z1 - b.z0;
    const cx = (b.x0 + b.x1) / 2, cz = (b.z0 + b.z1) / 2;
    const con = [0.58, 0.57, 0.54], conD = [0.4, 0.39, 0.37], conM = [0.49, 0.48, 0.46], dust = [0.67, 0.65, 0.62];
    const steel = [0.34, 0.23, 0.16], steelD = [0.3, 0.32, 0.36];
    g.box(b.x0 + 0.2, b.x1 - 0.2, 0.02, 0.1, b.z0 + 0.2, b.z1 - 0.2, conD, 0);
    const n = Math.max(26, Math.round(w * dp / 8));
    for (let i = 0; i < n; i++) {
      const fx = rnd(), fz = rnd();
      const x = b.x0 + 0.5 + fx * Math.max(0.5, w - 1), z = b.z0 + 0.5 + fz * Math.max(0.5, dp - 1);
      const cd = Math.min(fx, 1 - fx, fz, 1 - fz) * 2.2;
      const sy = 0.22 + rnd() * 0.42 + cd * (0.42 + rnd() * 0.34);
      const sx = 0.9 + rnd() * 2.6, sz = 0.9 + rnd() * 2.6;
      const kk3 = 0.72 + rnd() * 0.42;
      g.boxRot(x, sy * 0.5 + 0.06, z, sx, sy, sz, rnd() * 6, [con[0] * kk3, con[1] * kk3, con[2] * kk3], 0);
    }
    // 비스듬히 얹힌 큰 슬래브 조각
    for (let i = 0; i < 5; i++) {
      const x = cx + (rnd() - 0.5) * w * 0.6, z = cz + (rnd() - 0.5) * dp * 0.6;
      const ll = 2 + rnd() * Math.min(5, Math.min(w, dp) * 0.5);
      const y0 = 0.45 + rnd() * 0.5;
      g.beam([x - ll, y0, z], [x + ll, y0 + rnd() * 0.9, z + (rnd() - 0.5) * 1.2], ll * 0.7, 0.2, conM, 0);
    }
    // 드러난 철골·철근
    const corners = [[b.x0 + 0.8, b.z0 + 0.8], [b.x1 - 0.8, b.z0 + 0.8], [b.x0 + 0.8, b.z1 - 0.8], [b.x1 - 0.8, b.z1 - 0.8]];
    for (const [px, pz] of corners) {
      const top = 1.2 + rnd() * 2.6;
      g.beam([px, 0.1, pz], [px + (rnd() - 0.5) * 1.8, top, pz + (rnd() - 0.5) * 1.8], 0.16, 0.16, steelD, 0.03);
    }
    for (let i = 0; i < 12; i++) {
      const x = b.x0 + 1 + rnd() * Math.max(1, w - 2), z = b.z0 + 1 + rnd() * Math.max(1, dp - 2);
      const hh = 0.6 + rnd() * 2.4;
      g.beam([x, 0.15, z], [x + (rnd() - 0.5) * 2, hh, z + (rnd() - 0.5) * 2], 0.07, 0.07, steel, 0);
    }
    // 밖으로 흘러나온 잔해·먼지
    for (let i = 0; i < 14; i++) {
      const a = rnd() * Math.PI * 2;
      const out = 1 + rnd() * 3.2;
      const x = cx + Math.cos(a) * (w * 0.5 + out), z = cz + Math.sin(a) * (dp * 0.5 + out);
      const sx = 0.5 + rnd() * 1.4, sy = 0.15 + rnd() * 0.45;
      const kk4 = 0.72 + rnd() * 0.3;
      g.boxRot(x, sy * 0.5, z, sx, sy, sx * (0.7 + rnd() * 0.6), rnd() * 6, [dust[0] * kk4, dust[1] * kk4, dust[2] * kk4], 0);
    }
  }

  // ================= 동적 모델 메시 (차량/바퀴/인물) =================
  function buildDynModels() {
    const all = [];
    let off = 0;
    const add = (name, geo) => { dynOff[name] = { off, count: geo.v.length / 14 }; all.push(...geo.v); off += geo.v.length / 14; };

    const glass = [0.05, 0.09, 0.14], dark = [0.035, 0.035, 0.045], trim = [0.09, 0.09, 0.11];
    const chrome = [0.62, 0.65, 0.72], metal = [0.3, 0.32, 0.36];
    const white = [1, 1, 1], head = [1, 0.97, 0.86], tail = [1, 0.09, 0.09], amber = [1, 0.55, 0.1];
    const redSiren = [1, 0.08, 0.1], blueSiren = [0.1, 0.35, 1];

    function pillars(g, pts, col, th) {
      for (const [a, b] of pts) g.beam(a, b, th || 0.07, th || 0.07, col, 0, 1);
    }

    // ================= 샌드박스 소품 모델 (원점 = 밑동, +x = 정면/팔) =================
    // ---- 가로등 ----
    let gp = new Geo();
    {
      const poleC = [0.15, 0.16, 0.2], bulbC = [1.0, 0.94, 0.78];
      gp.cyl('y', 0, 0.36, 0, 0.17, 0.12, 0.72, 8, poleC, 0);
      gp.box(-0.075, 0.075, 0, 6.6, -0.075, 0.075, poleC, 0);
      gp.box(0, 1.5, 6.48, 6.6, -0.06, 0.06, poleC, 0);
      gp.box(1.14, 1.86, 6.33, 6.42, -0.26, 0.26, [0.12, 0.12, 0.15], 0);
      gp.box(1.22, 1.78, 6.24, 6.33, -0.2, 0.2, bulbC, 1);
    }
    add('lamp', gp);

    // ---- 교통 신호등 (기둥 + 신호 머리) ----
    gp = new Geo();
    {
      const poleC = [0.15, 0.15, 0.19];
      gp.cyl('y', 0, 0.3, 0, 0.12, 0.09, 0.6, 8, poleC, 0);
      gp.box(-0.08, 0.08, 0, 4.7, -0.08, 0.08, poleC, 0);
      gp.box(-0.27, 0.27, 4.7, 6.0, -0.27, 0.27, [0.05, 0.05, 0.07], 0);
      gp.box(-0.32, 0.32, 5.96, 6.04, -0.32, 0.32, [0.04, 0.04, 0.06], 0);
    }
    add('signal', gp);

    // ---- 소화전 ----
    gp = new Geo();
    {
      const red = [0.9, 0.16, 0.14], redD = [0.68, 0.1, 0.1];
      gp.cyl('y', 0, 0.06, 0, 0.2, 0.18, 0.12, 10, redD, 0);
      gp.cyl('y', 0, 0.46, 0, 0.14, 0.12, 0.72, 10, red, 0.12);
      gp.sphere(0, 0.88, 0, 0.15, 0.13, 0.15, 8, 5, red, 0.12);
      gp.cyl('z', 0, 0.56, 0, 0.055, 0.055, 0.46, 6, redD, 0.1);
      gp.cyl('x', 0, 0.7, 0, 0.05, 0.05, 0.34, 6, redD, 0.1);
    }
    add('hydrant', gp);

    // ---- 주유기 ----
    gp = new Geo();
    {
      const bd = [0.86, 0.87, 0.9], bdD = [0.3, 0.31, 0.35], scr = [0.3, 0.9, 0.7], hose = [0.08, 0.08, 0.09];
      gp.box(-0.18, 0.18, 0, 0.16, -0.5, 0.5, bdD, 0);
      gp.box(-0.42, 0.42, 0.16, 1.9, -0.5, 0.5, bd, 0);
      gp.box(-0.5, 0.5, 1.9, 2.05, -0.58, 0.58, [1, 0.5, 0.16], 0.3);
      gp.box(-0.44, 0.44, 1.28, 1.62, -0.56, -0.5, scr, 1);
      gp.box(-0.36, 0.36, 0.7, 1.0, -0.56, -0.52, [0.12, 0.12, 0.16], 0);
      gp.cyl('y', 0.5, 1.2, 0.28, 0.05, 0.05, 1.4, 6, hose, 0);
      gp.box(0.34, 0.6, 0.5, 1.28, 0.2, 0.42, hose, 0);
      gp.box(-0.34, 0.34, 1.9, 1.98, -0.4, 0.4, [1, 0.95, 0.85], 0.8);
    }
    add('pump', gp);

    // ---- 벤치 ----
    gp = new Geo();
    {
      const wood = [0.44, 0.28, 0.17], woodD = [0.3, 0.19, 0.11], iron = [0.16, 0.16, 0.18];
      gp.box(-1.0, 1.0, 0.4, 0.52, -0.31, 0.31, wood, 0);
      gp.box(-1.0, 1.0, 0.55, 0.9, -0.34, -0.24, woodD, 0);
      gp.box(-0.95, -0.75, 0, 0.4, -0.3, 0.3, iron, 0);
      gp.box(0.75, 0.95, 0, 0.4, -0.3, 0.3, iron, 0);
    }
    add('bench', gp);

    // ---- 울타리 ----
    gp = new Geo();
    {
      const rail = [0.82, 0.84, 0.88], post = [0.55, 0.57, 0.62];
      gp.box(-1.1, -1.0, 0, 1.1, -0.05, 0.05, post, 0);
      gp.box(1.0, 1.1, 0, 1.1, -0.05, 0.05, post, 0);
      gp.box(-1.05, 1.05, 0.95, 1.05, -0.04, 0.04, rail, 0.15);
      gp.box(-1.05, 1.05, 0.55, 0.65, -0.04, 0.04, rail, 0.15);
    }
    add('fence', gp);

    // ---- ATM ----
    gp = new Geo();
    {
      const body = [0.22, 0.26, 0.36], trim = [0.6, 0.64, 0.72], scr = [0.35, 0.9, 0.85];
      gp.box(-0.65, 0.65, 0, 2.0, -0.28, 0.28, body, 0);
      gp.box(-0.66, 0.66, 2.0, 2.1, -0.3, 0.3, trim, 0.1);
      gp.box(-0.52, 0.52, 1.2, 1.78, 0.27, 0.32, scr, 0.9);
      gp.box(-0.5, 0.5, 0.92, 1.05, 0.28, 0.33, [0.9, 0.9, 0.8], 0);
      gp.box(-0.3, 0.3, 0.68, 0.86, 0.28, 0.34, [0.12, 0.12, 0.16], 0);
      gp.box(-0.62, 0.62, 0.08, 0.18, -0.28, 0.3, [0.5, 1, 0.7], 0.6);
    }
    add('atm', gp);

    // ---- 쓰레기통 (동적 소품) ----
    gp = new Geo();
    {
      const body = [0.14, 0.34, 0.24], rim = [0.09, 0.2, 0.15], lid = [0.24, 0.3, 0.28];
      gp.cyl('y', 0, 0.5, 0, 0.3, 0.34, 1.0, 10, body, 0.03);
      gp.cyl('y', 0, 1.04, 0, 0.37, 0.37, 0.09, 10, rim, 0.03);
      gp.cyl('y', 0, 1.12, 0, 0.3, 0.16, 0.14, 8, lid, 0.04);
      for (let k = 0; k < 4; k++) {
        const a = k * Math.PI / 2 + 0.4;
        gp.box(Math.cos(a) * 0.3 - 0.04, Math.cos(a) * 0.3 + 0.04, 0.1, 0.95, Math.sin(a) * 0.3 - 0.04, Math.sin(a) * 0.3 + 0.04, rim, 0);
      }
    }
    add('trash', gp);

    // ---- 전봇대 ----
    gp = new Geo();
    {
      const wood = [0.3, 0.22, 0.15], woodD = [0.2, 0.15, 0.1], arm = [0.24, 0.19, 0.14], ins = [0.78, 0.86, 0.92], wire = [0.06, 0.06, 0.07];
      gp.cyl('y', 0, 0.35, 0, 0.24, 0.2, 0.7, 10, woodD, 0);
      gp.cyl('y', 0, 4.4, 0, 0.15, 0.11, 8.0, 8, wood, 0);
      // 십자 완철 2단
      for (const yy of [6.9, 7.9]) {
        gp.box(-1.5, 1.5, yy - 0.07, yy + 0.07, -0.08, 0.08, arm, 0);
        for (const sx of [-1.3, -0.5, 0.5, 1.3]) {
          gp.cyl('y', sx, yy + 0.14, 0, 0.07, 0.05, 0.16, 6, ins, 0.1);
        }
      }
      // 변압기
      gp.cyl('y', 0.35, 5.4, 0, 0.28, 0.28, 0.85, 8, [0.36, 0.38, 0.44], 0.05);
      // 늘어진 전선 느낌(짧은 굽은 선 대신 위에서 내려오는 어두운 선)
      gp.beam([-1.3, 8.05, 0], [-1.3, 9.4, 0.3], 0.03, 0.03, wire, 0);
      gp.beam([1.3, 8.05, 0], [1.3, 9.4, -0.3], 0.03, 0.03, wire, 0);
    }
    add('pole', gp);

    // ---- 콘크리트 바리케이드 / 담장 ----
    gp = new Geo();
    {
      const con = [0.62, 0.61, 0.59], conD = [0.42, 0.41, 0.4], stripe = [1, 0.55, 0.14];
      gp.box(-1.3, 1.3, 0, 0.28, -0.42, 0.42, conD, 0);
      gp.frustum(-1.28, 1.28, -0.34, 0.34, 0.28, -1.25, 1.25, -0.16, 0.16, 1.05, con, 0);
      gp.box(-1.0, 1.0, 0.62, 0.8, -0.17, -0.145, stripe, 0.25);
      gp.box(-1.0, 1.0, 0.62, 0.8, 0.145, 0.17, stripe, 0.25);
    }
    add('barrier', gp);

    // ---- 파편 조각 (콘크리트·벽돌·유리 파편용 단위 박스) ----
    gp = new Geo();
    {
      gp.box(-0.5, 0.5, -0.5, 0.5, -0.5, 0.5, [1, 1, 1], 0, 1);
    }
    add('debris', gp);

    // ---- 야자수 (동적 소품: 쓰러뜨릴 수 있다) ----
    gp = new Geo();
    buildPalm(gp, { x: 0, z: 0, h: 8.2, phase: 1.0 });
    add('palm', gp);

    // ---- 스피드보트 (원점=수면 중심, +x 전방) ----
    let gb = new Geo();
    {
      const hull = [0.94, 0.95, 1.0], hullD = [0.1, 0.12, 0.18], deck = [0.8, 0.82, 0.86];
      const seat = [0.62, 0.18, 0.2], glassB = [0.12, 0.22, 0.32], stripe = [0.15, 0.72, 0.95];
      // 중앙 선체 (V자 바닥 → 넓은 상단)
      gb.hexa([[-2.2, -0.42, -0.95], [1.6, -0.42, -0.7], [1.6, -0.42, 0.7], [-2.2, -0.42, 0.95]],
        [[-2.2, 0.16, -1.24], [1.6, 0.16, -0.92], [1.6, 0.16, 0.92], [-2.2, 0.16, 1.24]], hull, 0.05, 1);
      // 뾰족한 앞머리 (bow)
      gb.hexa([[1.6, -0.4, -0.7], [3.05, -0.18, -0.06], [3.05, -0.18, 0.06], [1.6, -0.4, 0.7]],
        [[1.6, 0.16, -0.92], [2.95, 0.24, -0.2], [2.95, 0.24, 0.2], [1.6, 0.16, 0.92]], hull, 0.05, 1);
      // 선체 상단 테두리(건웨일)
      for (const sg of [-1, 1]) {
        gb.box(-2.25, 1.7, 0.16, 0.3, sg * 1.0 - 0.11, sg * 1.0 + 0.11, hullD, 0);
      }
      gb.box(-2.25, -2.1, 0.16, 0.34, -1.24, 1.24, hullD, 0);
      // 데크 바닥 (살짝 들어간 콕핏)
      gb.hexa([[-2.1, 0.05, -0.95], [1.5, 0.05, -0.7], [1.5, 0.05, 0.7], [-2.1, 0.05, 0.95]],
        [[-2.1, 0.1, -1.0], [1.5, 0.1, -0.76], [1.5, 0.1, 0.76], [-2.1, 0.1, 1.0]], deck, 0.02, 1);
      // 측면 스트라이프
      for (const sg of [-1, 1]) gb.box(-2.25, 1.55, -0.16, -0.02, sg * 1.27 - 0.02, sg * 1.27 + 0.02, stripe, 0.5);
      // 윈드스크린
      gb.hexa([[1.05, 0.3, -0.85], [1.22, 0.3, -0.78], [1.22, 0.3, 0.78], [1.05, 0.3, 0.85]],
        [[0.55, 0.92, -0.6], [0.7, 0.92, -0.54], [0.7, 0.92, 0.54], [0.55, 0.92, 0.6]], glassB, 0.3);
      // 좌석 2개 + 조타대
      for (const sg of [-1, 1]) {
        gb.box(-1.35, -0.45, 0.12, 0.5, sg * 0.3 - 0.26, sg * 0.3 + 0.26, seat, 0);
        gb.box(-1.48, -1.32, 0.12, 0.72, sg * 0.3 - 0.26, sg * 0.3 + 0.26, seat, 0);
      }
      gb.box(0.05, 0.5, 0.1, 0.36, -0.38, 0.38, hullD, 0);
      gb.cyl('z', 0.28, 0.46, 0, 0.035, 0.035, 0.72, 6, [0.85, 0.87, 0.92], 0.3);
      // 아웃보드 모터
      gb.box(-2.7, -2.32, -0.05, 0.5, -0.24, 0.24, [0.12, 0.12, 0.15], 0);
      gb.cyl('x', -2.5, -0.34, 0, 0.06, 0.06, 0.85, 6, [0.72, 0.74, 0.8], 0);
      gb.box(-2.62, -2.42, 0.5, 0.62, -0.16, 0.16, [0.9, 0.9, 0.2], 0.4);
    }
    add('speedboat', gb);

    // ---- 제트스키 (원점=수면 중심, +x 전방) ----
    gb = new Geo();
    {
      const hull = [1.0, 0.42, 0.1], hullD = [0.14, 0.12, 0.12], seatC = [0.1, 0.1, 0.13], handle = [0.82, 0.84, 0.9];
      const stripe2 = [0.95, 0.95, 1.0];
      gb.hexa([[-1.3, -0.26, -0.5], [1.0, -0.26, -0.32], [1.0, -0.26, 0.32], [-1.3, -0.26, 0.5]],
        [[-1.3, 0.12, -0.56], [1.0, 0.12, -0.34], [1.0, 0.12, 0.34], [-1.3, 0.12, 0.56]], hull, 0.05, 1);
      // 뾰족한 앞코
      gb.hexa([[1.0, -0.24, -0.32], [1.75, -0.1, -0.04], [1.75, -0.1, 0.04], [1.0, -0.24, 0.32]],
        [[1.0, 0.12, -0.34], [1.7, 0.18, -0.12], [1.7, 0.18, 0.12], [1.0, 0.12, 0.34]], hull, 0.05, 1);
      // 상단 테두리 + 좌석
      for (const sg of [-1, 1]) gb.box(-1.32, 1.0, 0.12, 0.22, sg * 0.55 - 0.06, sg * 0.55 + 0.06, hullD, 0);
      gb.hexa([[-1.1, 0.12, -0.4], [0.6, 0.12, -0.26], [0.6, 0.12, 0.26], [-1.1, 0.12, 0.4]],
        [[-1.05, 0.3, -0.34], [0.55, 0.34, -0.2], [0.55, 0.34, 0.2], [-1.05, 0.3, 0.34]], seatC, 0);
      gb.box(-0.95, 0.35, 0.3, 0.46, -0.19, 0.19, seatC, 0);
      // 조타 핸들
      gb.box(0.5, 0.72, 0.22, 0.6, -0.26, 0.26, hullD, 0);
      gb.cyl('z', 0.6, 0.62, 0, 0.028, 0.028, 0.56, 6, handle, 0.3);
      // 흰 스트라이프
      for (const sg of [-1, 1]) gb.box(-1.25, 0.95, -0.1, 0.0, sg * 0.585 - 0.015, sg * 0.585 + 0.015, stripe2, 0.35);
      gb.box(-1.45, -1.28, 0.0, 0.2, -0.1, 0.1, hullD, 0);
    }
    add('jetski', gb);

    // ---- 모자 (플레이어 옷장 스타일) : +x = 챙 방향 ----
    gb = new Geo();
    {
      const white = [1, 1, 1], dark = [0.16, 0.16, 0.2];
      gb.sphere(0, 0, 0, 0.19, 0.12, 0.19, 10, 4, white, 0, 1);
      gb.box(-0.19, 0.19, -0.05, 0.02, -0.19, 0.19, white, 0, 1);
      gb.box(0.12, 0.33, -0.04, 0.01, -0.15, 0.15, white, 0, 1);
      gb.box(-0.05, 0.05, 0.02, 0.06, -0.05, 0.05, dark, 0, 1);
    }
    add('cap', gb);

    // ================= 차량 모델 : 유선형 프로파일 압출 (전면 리빌드) =================
    // 옆모습 프로파일을 z 방향으로 밀어내고, 위치별 반폭/베벨을 주어 실제 차체 곡면을 만든다.
    function cents(prof) {
      let cx = 0, cy = 0;
      for (const p of prof) { cx += p[0]; cy += p[1]; }
      return [cx / prof.length, cy / prof.length];
    }
    function shrinkBy(prof, d) {
      const c = cents(prof);
      return prof.map((p) => {
        const dx = p[0] - c[0], dy = p[1] - c[1], l = Math.hypot(dx, dy) || 1;
        return [p[0] - (dx / l) * d, p[1] - (dy / l) * d];
      });
    }
    // 3D 링 로프트 — 정점 법선을 누적해 부드러운 곡면 음영
    function loftRings(g, rings, col, emis, paint, opts) {
      opts = opts || {};
      const R = rings.length, n = rings[0].length;
      const nrm = [];
      for (let i = 0; i < R; i++) { const row = []; for (let j = 0; j < n; j++) row.push([0, 0, 0]); nrm.push(row); }
      let cx = 0, cy = 0, cz = 0, cN = 0;
      for (const ring of rings) for (const p of ring) { cx += p[0]; cy += p[1]; cz += p[2]; cN++; }
      cx /= cN; cy /= cN; cz /= cN;
      const tris = [];
      const closed = opts.open !== true;
      const segN = closed ? n : n - 1;
      const addTri = (i0, j0, i1, j1, i2, j2) => {
        const A = rings[i0][j0], B = rings[i1][j1], C = rings[i2][j2];
        const ux = B[0] - A[0], uy = B[1] - A[1], uz = B[2] - A[2];
        const vx = C[0] - A[0], vy = C[1] - A[1], vz = C[2] - A[2];
        let nx = uy * vz - uz * vy, ny = uz * vx - ux * vz, nz = ux * vy - uy * vx;
        const mx = (A[0] + B[0] + C[0]) / 3 - cx, my = (A[1] + B[1] + C[1]) / 3 - cy, mz = (A[2] + B[2] + C[2]) / 3 - cz;
        if (nx * mx + ny * my + nz * mz < 0) { nx = -nx; ny = -ny; nz = -nz; }
        nrm[i0][j0][0] += nx; nrm[i0][j0][1] += ny; nrm[i0][j0][2] += nz;
        nrm[i1][j1][0] += nx; nrm[i1][j1][1] += ny; nrm[i1][j1][2] += nz;
        nrm[i2][j2][0] += nx; nrm[i2][j2][1] += ny; nrm[i2][j2][2] += nz;
        tris.push([i0, j0, i1, j1, i2, j2]);
      };
      for (let i = 0; i < R - 1; i++) {
        for (let j = 0; j < segN; j++) {
          const j2 = (j + 1) % n;
          addTri(i, j, i, j2, i + 1, j2);
          addTri(i, j, i + 1, j2, i + 1, j);
        }
      }
      if (opts.ringLoop) {
        for (let j = 0; j < segN; j++) {
          const j2 = (j + 1) % n;
          addTri(R - 1, j, R - 1, j2, 0, j2);
          addTri(R - 1, j, 0, j2, 0, j);
        }
      }
      for (const t of tris) {
        for (let k = 0; k < 3; k++) {
          const p = rings[t[k * 2]][t[k * 2 + 1]], nn = nrm[t[k * 2]][t[k * 2 + 1]];
          const l = Math.hypot(nn[0], nn[1], nn[2]) || 1;
          g.vert(p[0], p[1], p[2], nn[0] / l, nn[1] / l, nn[2] / l, col, emis, paint);
        }
      }
    }
    function capPoly(g, ring, col, emis, paint) {
      const c = [0, 0, 0];
      for (const p of ring) { c[0] += p[0]; c[1] += p[1]; c[2] += p[2]; }
      c[0] /= ring.length; c[1] /= ring.length; c[2] /= ring.length;
      let nx = 0, ny = 0, nz = 0;
      for (let i = 0; i < ring.length; i++) {
        const a = ring[i], b = ring[(i + 1) % ring.length];
        nx += (a[1] - b[1]) * (a[2] + b[2]);
        ny += (a[2] - b[2]) * (a[0] + b[0]);
        nz += (a[0] - b[0]) * (a[1] + b[1]);
      }
      const l = Math.hypot(nx, ny, nz) || 1;
      const n = [nx / l, ny / l, nz / l];
      for (let i = 0; i < ring.length; i++) g.triN(c, ring[i], ring[(i + 1) % ring.length], n, col, emis, paint);
    }
    // 옆모습 프로파일 압출 (가장자리 베벨)
    function extrudeSide(g, prof, hwFn, col, emis, paint, opts) {
      opts = opts || {};
      const bev = opts.bev == null ? 0.055 : opts.bev;
      const HW = prof.map((p) => Math.max(0.02, hwFn(p[0], p[1])));
      const inner = shrinkBy(prof, bev);
      const ringAt = (poly, zf) => poly.map((p, i) => [p[0], p[1], zf(HW[i])]);
      const rings = [
        ringAt(inner, (h) => -h),
        ringAt(prof, (h) => -(h - bev * 0.55)),
        ringAt(prof, (h) => h - bev * 0.55),
        ringAt(inner, (h) => h)
      ];
      loftRings(g, rings, col, emis, paint, opts);
      capPoly(g, rings[0], col, emis, paint);
      capPoly(g, rings[3], col, emis, paint);
    }
    // x 축 단면 로프트 (보트 선체·헬기 동체)
    function sectionLoftX(g, secs, col, emis, paint, opts) {
      const rings = secs.map((s) => s.pts.map((p) => [s.x, p[0], p[1]]));
      loftRings(g, rings, col, emis, paint, opts);
      if (!opts || opts.caps !== false) {
        capPoly(g, rings[0], col, emis, paint);
        capPoly(g, rings[rings.length - 1], col, emis, paint);
      }
    }
    // x 위치별 반폭 보간
    function widthFn(table) {
      return (x) => {
        let a = table[0], b = table[table.length - 1];
        if (x <= table[0][0]) return table[0][1];
        if (x >= table[table.length - 1][0]) return table[table.length - 1][1];
        for (let i = 0; i < table.length - 1; i++) {
          if (x >= table[i][0] && x <= table[i + 1][0]) { a = table[i]; b = table[i + 1]; break; }
        }
        const t = b[0] === a[0] ? 0 : (x - a[0]) / (b[0] - a[0]);
        return U.lerp(a[1], b[1], t);
      };
    }
    // 차체 옆모습 조립: 바닥(휠 아치 컷아웃) + 앞면 + 상단 + 뒷면
    function carProfile(o) {
      const pts = [];
      const gap = o.archGap == null ? 0.075 : o.archGap;
      pts.push([-o.hd, o.rearBot]);
      pts.push([-o.hd + 0.10, o.sill + 0.01]);
      const ws = (o.wheels || []).slice().sort((a, b) => a[0] - b[0]);
      let prevX = -o.hd + 0.10;
      for (const w of ws) {
        const wx = w[0], wr = w[1], R = wr + gap;
        const xa = wx - R, xb = wx + R;
        if (xa > prevX + 0.08) pts.push([xa - 0.06, o.sill]);
        for (let k = 0; k <= 9; k++) {
          const a = Math.PI - (Math.PI * k) / 9;
          pts.push([wx + Math.cos(a) * R, wr + Math.sin(a) * R]);
        }
        if (xb + 0.06 < o.hd - 0.2) pts.push([xb + 0.06, o.sill]);
        prevX = xb;
      }
      pts.push([o.hd - 0.12, o.sill]);
      pts.push([o.hd, o.frontBot]);
      return pts.concat(o.front || [], o.top || [], o.rear || []);
    }
    // 휠 아치(펜더 립) + 휠 하우스
    function wheelArch(g, wx, wr, gap, hw, col) {
      const R = wr + gap;
      arcBand(g, wx, wr, R - 0.012, R + 0.05, hw - 0.155, hw + 0.012, 0.03, Math.PI - 0.03, 11, col, 0, 1);
      // 휠 하우스 안쪽 (어두운 곡면)
      const rings = [];
      for (let k = 0; k <= 11; k++) {
        const a = 0.0 + (Math.PI) * (k / 11);
        const ca = Math.cos(a), sa = Math.sin(a);
        rings.push([[wx + ca * (R - 0.03), wr + sa * (R - 0.03), -(hw - 0.145)], [wx + ca * (R - 0.03), wr + sa * (R - 0.03), hw - 0.145]]);
      }
      loftRings(g, rings, [0.025, 0.025, 0.032], 0, 0, { open: true });
      // 안쪽 벽 마개
      capPoly(g, [[wx - R * 0.98, wr - 0.02, -(hw - 0.145)], [wx + R * 0.98, wr - 0.02, -(hw - 0.145)], [wx + R * 0.9, wr + R * 0.6, -(hw - 0.145)], [wx - R * 0.9, wr + R * 0.6, -(hw - 0.145)]], [0.03, 0.03, 0.04], 0, 0);
      capPoly(g, [[wx - R * 0.98, wr - 0.02, hw - 0.145], [wx - R * 0.9, wr + R * 0.6, hw - 0.145], [wx + R * 0.9, wr + R * 0.6, hw - 0.145], [wx + R * 0.98, wr - 0.02, hw - 0.145]], [0.03, 0.03, 0.04], 0, 0);
    }
    function arcBand(g, cx, cy, rIn, rOut, z0, z1, a0, a1, seg, col, emis, paint) {
      const rings = [];
      for (let k = 0; k <= seg; k++) {
        const a = a0 + (a1 - a0) * (k / seg), ca = Math.cos(a), sa = Math.sin(a);
        rings.push([
          [cx + ca * rIn, cy + sa * rIn, z0], [cx + ca * rOut, cy + sa * rOut, z0],
          [cx + ca * rOut, cy + sa * rOut, z1], [cx + ca * rIn, cy + sa * rIn, z1]
        ]);
      }
      loftRings(g, rings, col, emis, paint, { open: true });
      capPoly(g, rings[0], col, emis, paint);
      capPoly(g, rings[seg], col, emis, paint);
    }
    // 둥근 막대 (범퍼·스포일러·스포크)
    function bar(g, a, b, th, col, emis, paint) { g.beam(a, b, th, th, col, emis, paint); }
    function sidePanel(g, x0, y0, x1, y1, hw, col, emis, paint) {
      g.quadAuto([x0, y0, hw], [x1, y0, hw], [x1, y1, hw], [x0, y1, hw], col, emis, paint);
      g.quadAuto([x0, y0, -hw], [x0, y1, -hw], [x1, y1, -hw], [x1, y0, -hw], col, emis, paint);
    }
    // 앞/뒤 범퍼 (차체 폭을 따라 휘어지는 바)
    function bumper(g, x, y, wf, col, emis, paint, thick) {
      const hw = wf(x) - 0.04, th = thick || 0.09;
      const segs = 5;
      for (let i = 0; i < segs; i++) {
        const t0 = i / segs, t1 = (i + 1) / segs;
        const z0 = -hw + 2 * hw * t0, z1 = -hw + 2 * hw * t1;
        const b0 = Math.sin(t0 * Math.PI) * 0.05, b1 = Math.sin(t1 * Math.PI) * 0.05;
        bar(g, [x + b0, y, z0], [x + b1, y, z1], th, col, emis, paint);
      }
    }
    // 사이드 미러
    function mirror(g, x, y, hw, col) {
      for (const sg of [-1, 1]) {
        g.beam([x, y, sg * (hw - 0.02)], [x - 0.03, y + 0.03, sg * (hw + 0.09)], 0.032, 0.032, col, 0, 1);
        g.box(x - 0.09, x + 0.03, y + 0.02, y + 0.11, sg > 0 ? hw + 0.05 : -hw - 0.13, sg > 0 ? hw + 0.13 : -hw - 0.05, col, 0, 1);
        g.box(x - 0.08, x + 0.01, y + 0.035, y + 0.095, sg > 0 ? hw + 0.125 : -hw - 0.135, sg > 0 ? hw + 0.135 : -hw - 0.125, glass, 0.15);
      }
    }
    // 차체 옆면 디테일 (도어 컷 라인 + 손잡이 + 사이드 스커트)
    function sideDetails(g, o, wf) {
      const hw = wf(o.doorX);
      for (const sg of [-1, 1]) {
        const z = sg * (hw + 0.004);
        for (const dx of (o.seams || [])) {
          g.quadAuto([dx, o.seamY0, z], [dx + 0.012, o.seamY0, z], [dx + 0.012, o.seamY1, z], [dx, o.seamY1, z], [0.05, 0.05, 0.07], 0, 0);
        }
        for (const hx of (o.handles || [])) {
          g.box(hx, hx + 0.15, o.seamY1 - 0.11, o.seamY1 - 0.055, sg > 0 ? hw - 0.01 : -hw - 0.03, sg > 0 ? hw + 0.03 : -hw + 0.01, chrome, 0.1);
        }
      }
      for (const sg of [-1, 1]) {
        g.box(o.skirt[0], o.skirt[1], o.skirt[2], o.skirt[3], sg > 0 ? wf(o.skirt[0]) - 0.09 : -wf(o.skirt[0]) + 0.01, sg > 0 ? wf(o.skirt[0]) - 0.01 : -wf(o.skirt[0]) + 0.09, trim, 0);
      }
    }

    // ---- sedan ----
    let g = new Geo();
    let T = VTYPES.sedan, L = T.l, W = T.w, hw = W / 2;
    {
      const wf = widthFn([[-2.2, 0.78], [-1.95, 0.94], [-1.30, 1.00], [-0.5, 0.975], [0.9, 0.965], [1.30, 1.00], [1.9, 0.93], [2.2, 0.80]]);
      const prof = carProfile({
        hd: 2.2, sill: 0.30, rearBot: 0.40, frontBot: 0.46, wheels: [[1.30, 0.34], [-1.30, 0.34]],
        front: [[2.235, 0.56], [2.22, 0.68], [2.16, 0.76]],
        top: [[2.04, 0.80], [1.62, 0.86], [1.02, 0.925], [0.30, 0.935], [-1.42, 0.94], [-1.98, 0.915]],
        rear: [[-2.18, 0.86], [-2.245, 0.70], [-2.24, 0.54], [-2.22, 0.44]]
      });
      extrudeSide(g, prof, (x) => wf(x), white, 0, 1, { bev: 0.065 });
      g.box(-2.0, 2.0, 0.20, 0.30, -wf(0) + 0.10, wf(0) - 0.10, [0.05, 0.05, 0.06], 0);
      wheelArch(g, 1.30, 0.34, 0.075, wf(1.3), white);
      wheelArch(g, -1.30, 0.34, 0.075, wf(-1.3), white);
      // 실내 바닥
      g.box(-1.6, 1.0, 0.86, 0.90, -0.72, 0.72, [0.05, 0.055, 0.07], 0);
      // 캐빈(유리) — 경사 앞유리 A필러, 파스트백 트렁크
      const cw = widthFn([[-1.60, 0.74], [-0.98, 0.705], [0.28, 0.74], [1.02, 0.83]]);
      extrudeSide(g, [[1.02, 0.90], [0.30, 1.345], [-0.96, 1.35], [-1.60, 0.91], [-1.58, 0.87], [1.00, 0.87]], (x) => cw(x), glass, 0.055, 0, { bev: 0.04 });
      extrudeSide(g, [[0.30, 1.315], [-0.96, 1.32], [-0.96, 1.375], [0.30, 1.372]], () => 0.755, white, 0, 1, { bev: 0.03 });
      for (const sg of [-1, 1]) {
        bar(g, [1.03, 0.90, sg * 0.815], [0.32, 1.34, sg * 0.735], 0.055, white, 0, 1);
        bar(g, [-0.30, 0.90, sg * 0.745], [-0.30, 1.345, sg * 0.725], 0.05, white, 0, 1);
        bar(g, [-0.96, 1.345, sg * 0.725], [-1.58, 0.90, sg * 0.755], 0.06, white, 0, 1);
        bar(g, [1.03, 0.895, sg * 0.82], [-1.58, 0.895, sg * 0.76], 0.022, chrome, 0.15);
      }
      bumper(g, 2.20, 0.46, wf, trim, 0, 0, 0.11);
      bumper(g, -2.22, 0.46, wf, trim, 0, 0, 0.11);
      g.box(2.14, 2.255, 0.50, 0.64, -0.52, 0.52, [0.04, 0.04, 0.05], 0);
      g.box(2.15, 2.26, 0.545, 0.60, -0.55, 0.55, chrome, 0.22);
      g.box(2.24, 2.27, 0.34, 0.44, -0.26, 0.26, [0.88, 0.88, 0.82], 0.18);
      g.box(-2.27, -2.24, 0.34, 0.44, -0.26, 0.26, [0.88, 0.88, 0.82], 0.18);
      for (const sg of [-1, 1]) {
        const z0 = sg > 0 ? 0.28 : -0.70, z1 = sg > 0 ? 0.70 : -0.28;
        g.box(2.10, 2.245, 0.655, 0.745, z0, z1, head, 1);
        g.box(2.14, 2.25, 0.66, 0.74, z0 + 0.03, z1 - 0.03, [1, 0.98, 0.9], 1);
        g.box(-2.265, -2.10, 0.715, 0.80, z0, z1, tail, 1);
        g.box(-2.20, -2.10, 0.72, 0.795, z0 + 0.03, z1 - 0.03, [1, 0.25, 0.2], 1);
      }
      mirror(g, 0.80, 0.955, wf(0.8), white);
      sideDetails(g, { doorX: 0.3, seams: [0.62, -0.58], seamY0: 0.34, seamY1: 0.90, handles: [0.10, -1.05], skirt: [-0.75, 0.80, 0.26, 0.33] }, wf);
      g.cyl('x', -2.30, 0.34, -0.46, 0.062, 0.062, 0.18, 8, metal, 0.05, 0, true);
      g.cyl('x', -2.30, 0.34, 0.46, 0.062, 0.062, 0.18, 8, metal, 0.05, 0, true);
    }
    add('sedan', g);

    // ---- sports (미드십 슈퍼카) ----
    g = new Geo(); T = VTYPES.sports; L = T.l; W = T.w;
    {
      const wf = widthFn([[-2.30, 0.86], [-2.00, 1.055], [-1.30, 1.075], [-0.40, 0.97], [0.85, 0.975], [1.32, 1.06], [1.95, 0.94], [2.30, 0.74]]);
      const prof = carProfile({
        hd: 2.30, sill: 0.22, rearBot: 0.32, frontBot: 0.44, wheels: [[1.32, 0.35], [-1.30, 0.35]], archGap: 0.07,
        front: [[2.315, 0.46], [2.30, 0.55], [2.22, 0.62]],
        top: [[2.02, 0.68], [1.55, 0.76], [0.90, 0.845], [-1.25, 0.90], [-1.90, 0.895], [-2.16, 0.86]],
        rear: [[-2.28, 0.76], [-2.315, 0.56], [-2.30, 0.40]]
      });
      extrudeSide(g, prof, (x) => wf(x), white, 0, 1, { bev: 0.07 });
      g.box(-2.1, 2.1, 0.14, 0.22, -wf(0) + 0.14, wf(0) - 0.14, [0.04, 0.04, 0.05], 0);
      wheelArch(g, 1.32, 0.35, 0.07, wf(1.32), white);
      wheelArch(g, -1.30, 0.35, 0.07, wf(-1.3), white);
      g.box(-1.55, 0.9, 0.845, 0.885, -0.70, 0.70, [0.045, 0.05, 0.065], 0);
      const cw = widthFn([[-1.55, 0.74], [-0.85, 0.675], [0.10, 0.71], [0.88, 0.79]]);
      extrudeSide(g, [[0.88, 0.83], [0.10, 1.145], [-0.85, 1.165], [-1.55, 0.885], [-1.52, 0.83], [0.86, 0.80]], (x) => cw(x), glass, 0.055, 0, { bev: 0.04 });
      extrudeSide(g, [[0.10, 1.115], [-0.85, 1.135], [-0.85, 1.19], [0.10, 1.175]], () => 0.705, white, 0, 1, { bev: 0.028 });
      for (const sg of [-1, 1]) {
        bar(g, [0.89, 0.83, sg * 0.775], [0.11, 1.14, sg * 0.70], 0.05, white, 0, 1);
        bar(g, [-0.85, 1.145, sg * 0.685], [-1.55, 0.875, sg * 0.755], 0.055, white, 0, 1);
      }
      for (const sg of [-1, 1]) {
        g.beam([-1.95, 0.90, sg * 0.58], [-2.13, 1.12, sg * 0.58], 0.06, 0.055, trim, 0);
        g.box(-2.26, -2.02, 1.09, 1.135, sg > 0 ? 0.10 : -0.92, sg > 0 ? 0.92 : -0.10, [0.06, 0.06, 0.075], 0.02);
      }
      g.box(1.86, 2.32, 0.13, 0.215, -wf(2.0) + 0.06, wf(2.0) - 0.06, trim, 0);
      for (const sg of [-1, 1]) {
        g.box(-1.0, 0.95, 0.11, 0.21, sg > 0 ? wf(0) - 0.09 : -wf(0) + 0.01, sg > 0 ? wf(0) - 0.01 : -wf(0) + 0.09, trim, 0);
        // 사이드 인테이크 (뒷바퀴 앞)
        g.box(-1.02, -0.72, 0.50, 0.66, sg > 0 ? wf(-0.9) - 0.03 : -wf(-0.9) - 0.05, sg > 0 ? wf(-0.9) + 0.05 : -wf(-0.9) + 0.03, [0.02, 0.02, 0.03], 0);
      }
      g.box(-2.30, -1.98, 0.14, 0.32, -0.92, 0.92, [0.05, 0.05, 0.06], 0);
      for (const sg of [-1, 1]) {
        const z0 = sg > 0 ? 0.30 : -0.76, z1 = sg > 0 ? 0.76 : -0.30;
        g.box(2.12, 2.32, 0.475, 0.545, z0, z1, head, 1);
        g.box(-2.30, -2.14, 0.70, 0.755, z0, z1, tail, 1);
      }
      g.box(2.24, 2.33, 0.34, 0.44, -0.30, 0.30, [0.03, 0.03, 0.04], 0);
      for (const z of [-0.42, -0.26, 0.26, 0.42]) g.cyl('x', -2.36, 0.28, z, 0.052, 0.052, 0.16, 8, chrome, 0.08, 0, true);
      mirror(g, 0.72, 0.86, wf(0.72), white);
      sideDetails(g, { doorX: -0.2, seams: [-0.18], seamY0: 0.26, seamY1: 0.86, handles: [-0.32], skirt: [-0.55, 0.85, 0.18, 0.24] }, wf);
    }
    add('sports', g);

    // ---- muscle (아메리칸 머슬카) ----
    g = new Geo(); T = VTYPES.muscle; L = T.l; W = T.w;
    {
      const wf = widthFn([[-2.35, 0.88], [-2.05, 1.05], [-1.36, 1.075], [-0.6, 0.985], [0.95, 0.985], [1.36, 1.07], [2.0, 0.95], [2.35, 0.80]]);
      const prof = carProfile({
        hd: 2.35, sill: 0.26, rearBot: 0.38, frontBot: 0.52, wheels: [[1.36, 0.36], [-1.36, 0.36]], archGap: 0.075,
        front: [[2.36, 0.54], [2.33, 0.68], [2.24, 0.79]],
        top: [[2.05, 0.865], [1.60, 0.915], [0.94, 0.975], [-1.22, 0.995], [-1.98, 0.965], [-2.22, 0.92]],
        rear: [[-2.34, 0.82], [-2.375, 0.60], [-2.36, 0.44]]
      });
      extrudeSide(g, prof, (x) => wf(x), white, 0, 1, { bev: 0.07 });
      g.box(-2.15, 2.15, 0.16, 0.25, -wf(0) + 0.12, wf(0) - 0.12, [0.04, 0.04, 0.05], 0);
      wheelArch(g, 1.36, 0.36, 0.075, wf(1.36), white);
      wheelArch(g, -1.36, 0.36, 0.075, wf(-1.36), white);
      g.box(-1.55, 0.92, 0.94, 0.98, -0.72, 0.72, [0.05, 0.05, 0.06], 0);
      const cw = widthFn([[-1.58, 0.80], [-1.02, 0.755], [0.30, 0.785], [0.94, 0.855]]);
      extrudeSide(g, [[0.94, 0.95], [0.30, 1.355], [-1.02, 1.365], [-1.58, 0.955], [-1.55, 0.91], [0.92, 0.91]], (x) => cw(x), glass, 0.05, 0, { bev: 0.04 });
      extrudeSide(g, [[0.30, 1.325], [-1.02, 1.335], [-1.02, 1.395], [0.30, 1.385]], () => 0.795, white, 0, 1, { bev: 0.03 });
      for (const sg of [-1, 1]) {
        bar(g, [0.95, 0.95, sg * 0.845], [0.32, 1.35, sg * 0.775], 0.055, white, 0, 1);
        bar(g, [-0.32, 0.95, sg * 0.775], [-0.32, 1.36, sg * 0.765], 0.05, white, 0, 1);
        bar(g, [-1.02, 1.36, sg * 0.765], [-1.58, 0.95, sg * 0.80], 0.06, white, 0, 1);
      }
      g.box(1.00, 1.62, 0.955, 1.03, -0.34, 0.34, [0.06, 0.06, 0.07], 0.02);
      g.box(1.02, 1.60, 1.02, 1.05, -0.28, 0.28, [0.03, 0.03, 0.04], 0);
      for (const zz of [-0.36, 0.30]) {
        g.box(0.96, 2.10, 0.90, 0.925, zz, zz + 0.075, [0.06, 0.06, 0.075], 0.02);
        g.box(0.30, 0.94, 0.975, 0.995, zz, zz + 0.075, [0.06, 0.06, 0.075], 0.02);
      }
      for (const sg of [-1, 1]) g.beam([-2.10, 0.95, sg * 0.62], [-2.24, 1.09, sg * 0.62], 0.06, 0.05, trim, 0);
      g.box(-2.38, -2.10, 1.06, 1.10, -0.90, 0.90, [0.06, 0.06, 0.075], 0.02);
      bumper(g, 2.34, 0.40, wf, chrome, 0.12, 0, 0.10);
      bumper(g, -2.36, 0.42, wf, chrome, 0.12, 0, 0.10);
      g.box(2.22, 2.36, 0.52, 0.70, -0.60, 0.60, [0.04, 0.04, 0.05], 0);
      for (const sg of [-1, 1]) {
        g.cyl('x', 2.26, 0.62, sg * 0.40, 0.115, 0.115, 0.16, 10, head, 1);
        g.cyl('x', 2.30, 0.62, sg * 0.40, 0.085, 0.085, 0.06, 10, [1, 1, 0.92], 1);
        for (const dz of [-0.08, 0.08]) {
          g.box(-2.375, -2.20, 0.74, 0.86, sg * 0.34 + dz - 0.055, sg * 0.34 + dz + 0.055, tail, 1);
        }
      }
      g.box(-2.38, -2.34, 0.46, 0.56, -0.28, 0.28, [0.9, 0.9, 0.8], 0.2);
      g.cyl('x', -2.40, 0.28, -0.55, 0.065, 0.065, 0.2, 8, chrome, 0.1, 0, true);
      g.cyl('x', -2.40, 0.28, 0.55, 0.065, 0.065, 0.2, 8, chrome, 0.1, 0, true);
      mirror(g, 0.80, 1.02, wf(0.80), white);
      sideDetails(g, { doorX: 0.2, seams: [0.55, -0.55], seamY0: 0.30, seamY1: 0.96, handles: [0.0, -1.05], skirt: [-0.85, 0.90, 0.22, 0.29] }, wf);
    }
    add('muscle', g);

    // ---- police (경찰 순찰차) ----
    g = new Geo(); T = VTYPES.police; L = T.l; W = T.w;
    {
      const wf = widthFn([[-2.35, 0.80], [-2.05, 0.96], [-1.35, 1.03], [-0.5, 1.00], [0.9, 0.99], [1.35, 1.02], [1.95, 0.95], [2.35, 0.82]]);
      const prof = carProfile({
        hd: 2.35, sill: 0.30, rearBot: 0.40, frontBot: 0.46, wheels: [[1.35, 0.35], [-1.35, 0.35]],
        front: [[2.365, 0.58], [2.34, 0.70], [2.26, 0.78]],
        top: [[2.12, 0.82], [1.65, 0.88], [1.05, 0.935], [0.30, 0.945], [-1.45, 0.95], [-2.02, 0.925]],
        rear: [[-2.24, 0.87], [-2.30, 0.72], [-2.30, 0.56], [-2.28, 0.46]]
      });
      extrudeSide(g, prof, (x) => wf(x), white, 0, 1, { bev: 0.065 });
      g.box(-2.1, 2.1, 0.20, 0.30, -wf(0) + 0.10, wf(0) - 0.10, [0.05, 0.05, 0.06], 0);
      wheelArch(g, 1.35, 0.35, 0.075, wf(1.35), white);
      wheelArch(g, -1.35, 0.35, 0.075, wf(-1.35), white);
      g.box(-1.62, 1.02, 0.86, 0.90, -0.74, 0.74, [0.05, 0.055, 0.07], 0);
      const cw = widthFn([[-1.62, 0.76], [-1.00, 0.725], [0.30, 0.76], [1.05, 0.85]]);
      extrudeSide(g, [[1.05, 0.90], [0.30, 1.355], [-0.98, 1.36], [-1.62, 0.905], [-1.60, 0.87], [1.03, 0.87]], (x) => cw(x), glass, 0.05, 0, { bev: 0.04 });
      extrudeSide(g, [[0.30, 1.325], [-0.98, 1.33], [-0.98, 1.385], [0.30, 1.382]], () => 0.775, white, 0, 1, { bev: 0.03 });
      for (const sg of [-1, 1]) {
        bar(g, [1.06, 0.90, sg * 0.835], [0.32, 1.35, sg * 0.755], 0.055, white, 0, 1);
        bar(g, [-0.30, 0.90, sg * 0.755], [-0.30, 1.355, sg * 0.745], 0.05, white, 0, 1);
        bar(g, [-0.98, 1.355, sg * 0.745], [-1.62, 0.90, sg * 0.775], 0.06, white, 0, 1);
      }
      g.box(-0.18, -0.56, 1.385, 1.43, -0.68, 0.68, [0.05, 0.05, 0.07], 0);
      g.box(-0.22, -0.52, 1.43, 1.545, -0.64, -0.04, redSiren, 1);
      g.box(-0.22, -0.52, 1.43, 1.545, 0.04, 0.64, blueSiren, 1);
      g.box(-0.19, -0.55, 1.542, 1.555, -0.66, 0.66, [0.85, 0.9, 1], 0.5);
      g.beam([2.42, 0.34, -0.62], [2.42, 0.34, 0.62], 0.07, 0.07, trim, 0);
      g.beam([2.42, 0.34, -0.62], [2.40, 0.94, -0.62], 0.07, 0.07, trim, 0);
      g.beam([2.42, 0.34, 0.62], [2.40, 0.94, 0.62], 0.07, 0.07, trim, 0);
      g.beam([2.40, 0.94, -0.62], [2.39, 0.92, 0.62], 0.06, 0.06, trim, 0);
      sidePanel(g, -1.9, 0.50, 2.1, 0.70, wf(0) + 0.006, [0.09, 0.17, 0.48], 0.16, 0);
      for (const sg of [-1, 1]) {
        g.box(-0.62, 0.36, 0.56, 0.80, sg > 0 ? wf(0) - 0.02 : -wf(0) - 0.03, sg > 0 ? wf(0) + 0.03 : -wf(0) + 0.02, [0.93, 0.95, 0.99], 0.12);
        g.box(0.9, 1.35, 0.42, 0.56, sg > 0 ? wf(0) - 0.02 : -wf(0) - 0.03, sg > 0 ? wf(0) + 0.03 : -wf(0) + 0.02, [0.09, 0.17, 0.48], 0.16);
      }
      bumper(g, 2.30, 0.46, wf, trim, 0, 0, 0.11);
      bumper(g, -2.28, 0.48, wf, trim, 0, 0, 0.11);
      g.box(2.24, 2.37, 0.52, 0.66, -0.54, 0.54, [0.04, 0.04, 0.05], 0);
      g.box(2.25, 2.38, 0.555, 0.62, -0.58, 0.58, chrome, 0.2);
      for (const sg of [-1, 1]) {
        const z0 = sg > 0 ? 0.28 : -0.72, z1 = sg > 0 ? 0.72 : -0.28;
        g.box(2.16, 2.375, 0.68, 0.77, z0, z1, head, 1);
        g.box(-2.32, -2.16, 0.73, 0.83, z0, z1, tail, 1);
      }
      g.box(-2.32, -2.28, 0.44, 0.54, -0.26, 0.26, [0.9, 0.9, 0.8], 0.2);
      g.cyl('x', 0.86, 0.99, 0.86, 0.06, 0.075, 0.14, 8, [0.8, 0.9, 1], 0.9);
      g.beam([-1.9, 0.95, -0.80], [-1.95, 1.45, -0.80], 0.02, 0.02, [0.1, 0.1, 0.12], 0);
      mirror(g, 0.82, 0.96, wf(0.82), white);
      sideDetails(g, { doorX: 0.3, seams: [0.64, -0.60], seamY0: 0.32, seamY1: 0.90, handles: [0.10, -1.05], skirt: [-0.78, 0.82, 0.26, 0.33] }, wf);
      g.cyl('x', -2.34, 0.34, -0.5, 0.058, 0.058, 0.16, 8, metal, 0.05, 0, true);
    }
    add('police', g);

    // ---- motorcycle (스포츠 바이크) ----
    g = new Geo(); T = VTYPES.motorcycle; L = T.l; W = T.w;
    {
      const hd = L / 2;
      sectionLoftX(g, [
        { x: 0.46, pts: [[0.74, -0.10], [0.80, 0], [0.74, 0.10], [0.66, 0.10], [0.62, 0], [0.66, -0.10]] },
        { x: 0.26, pts: [[0.86, -0.16], [0.94, 0], [0.86, 0.16], [0.70, 0.16], [0.64, 0], [0.70, -0.16]] },
        { x: 0.02, pts: [[0.84, -0.18], [0.92, 0], [0.84, 0.18], [0.66, 0.18], [0.60, 0], [0.66, -0.18]] },
        { x: -0.22, pts: [[0.78, -0.15], [0.84, 0], [0.78, 0.15], [0.64, 0.15], [0.60, 0], [0.64, -0.15]] },
        { x: -0.46, pts: [[0.80, -0.13], [0.84, 0], [0.80, 0.13], [0.70, 0.13], [0.68, 0], [0.70, -0.13]] },
        { x: -0.72, pts: [[0.82, -0.11], [0.86, 0], [0.82, 0.11], [0.74, 0.11], [0.72, 0], [0.74, -0.11]] }
      ], white, 0, 1, {});
      g.box(-0.34, 0.30, 0.40, 0.70, -0.20, 0.20, [0.12, 0.12, 0.14], 0.02);
      g.cyl('z', 0.02, 0.56, 0, 0.13, 0.13, 0.42, 10, metal, 0.02);
      g.box(-0.68, -0.10, 0.84, 0.90, -0.13, 0.13, [0.07, 0.07, 0.09], 0.03);
      g.box(-0.40, -0.14, 0.90, 0.93, -0.10, 0.10, [0.09, 0.09, 0.11], 0.03);
      g.box(-hd - 0.04, -0.62, 0.84, 0.94, -0.10, 0.10, white, 0, 1);
      g.box(-hd - 0.07, -hd + 0.02, 0.78, 0.86, -0.08, 0.08, tail, 1);
      g.cyl('x', -0.62, 0.44, 0, 0.075, 0.085, 0.66, 8, chrome, 0.12, 0, true);
      for (const sg of [-1, 1]) g.beam([hd - 0.16, 0.32, sg * 0.10], [hd - 0.30, 1.02, sg * 0.10], 0.05, 0.05, chrome, 0.1);
      g.beam([hd - 0.30, 1.02, -0.36], [hd - 0.30, 1.02, 0.36], 0.045, 0.045, trim, 0);
      sectionLoftX(g, [
        { x: hd - 0.16, pts: [[0.72, -0.16], [0.86, 0], [0.72, 0.16], [0.66, 0.16], [0.62, 0], [0.66, -0.16]] },
        { x: hd - 0.02, pts: [[0.84, -0.20], [1.00, 0], [0.84, 0.20], [0.70, 0.20], [0.66, 0], [0.70, -0.20]] },
        { x: hd + 0.06, pts: [[0.80, -0.14], [0.94, 0], [0.80, 0.14], [0.72, 0.14], [0.70, 0], [0.72, -0.14]] }
      ], white, 0, 1, {});
      g.cyl('x', hd + 0.02, 0.86, 0, 0.10, 0.085, 0.14, 10, head, 1);
      g.box(hd - 0.02, hd + 0.10, 1.0, 1.06, -0.13, 0.13, glass, 0.2);
      g.box(-0.30, -0.05, 0.36, 0.42, -0.30, -0.24, trim, 0);
      g.box(-0.30, -0.05, 0.36, 0.42, 0.24, 0.30, trim, 0);
      g.box(-hd - 0.10, -hd - 0.02, 0.62, 0.76, -0.09, 0.09, [0.9, 0.9, 0.8], 0.2);
      g.cyl('x', -hd - 0.10, 0.44, 0, 0.045, 0.045, 0.14, 8, metal, 0.05, 0, true);
    }
    add('motorcycle', g);

    // ---- van (현금 수송차) ----
    g = new Geo(); T = VTYPES.van; L = T.l; W = T.w;
    {
      const wf = widthFn([[-2.8, 1.10], [-2.4, 1.20], [-1.5, 1.20], [0.6, 1.18], [1.62, 1.19], [2.2, 1.12], [2.8, 0.98]]);
      const prof = carProfile({
        hd: 2.80, sill: 0.32, rearBot: 0.52, frontBot: 0.60, wheels: [[1.62, 0.44], [-1.50, 0.44]], archGap: 0.075,
        front: [[2.79, 0.64], [2.80, 0.90], [2.72, 1.06], [2.55, 1.14], [2.30, 1.20]],
        top: [[-2.70, 1.20]],
        rear: [[-2.80, 1.14], [-2.82, 0.96], [-2.80, 0.70]]
      });
      extrudeSide(g, prof, (x) => wf(x), white, 0, 1, { bev: 0.075 });
      g.box(-2.5, 2.2, 0.24, 0.34, -wf(0) + 0.12, wf(0) - 0.12, [0.05, 0.05, 0.06], 0);
      wheelArch(g, 1.62, 0.44, 0.075, wf(1.62), white);
      wheelArch(g, -1.50, 0.44, 0.075, wf(-1.5), white);
      const uw = widthFn([[-2.72, 1.14], [-1.6, 1.19], [1.5, 1.17], [2.30, 1.10], [2.56, 1.02]]);
      extrudeSide(g, [[2.56, 1.14], [2.32, 1.86], [2.10, 2.40], [-2.70, 2.44], [-2.76, 2.34], [-2.76, 1.14]], (x) => uw(x), white, 0, 1, { bev: 0.07 });
      g.quadAuto([2.54, 1.20, -1.02], [2.32, 1.84, -1.02], [2.32, 1.84, 1.02], [2.54, 1.20, 1.02], glass, 0.1);
      g.quadAuto([2.50, 1.20, -1.06], [2.28, 1.86, -1.06], [2.28, 1.86, 1.06], [2.50, 1.20, 1.06], glass, 0.1);
      for (const sg of [-1, 1]) {
        g.quadAuto([2.30, 1.32, sg * 1.16], [1.30, 1.32, sg * 1.17], [1.30, 1.92, sg * 1.17], [2.24, 1.86, sg * 1.16], glass, 0.1);
        g.box(1.28, 1.34, 1.28, 1.94, sg > 0 ? 1.13 : -1.18, sg > 0 ? 1.18 : -1.13, white, 0, 1);
      }
      for (const sg of [-1, 1]) {
        g.box(-2.4, 1.10, 1.30, 1.70, sg > 0 ? 1.18 : -1.22, sg > 0 ? 1.22 : -1.18, [0.16, 0.17, 0.21], 0.04);
        g.box(-2.30, -2.18, 1.34, 1.66, sg > 0 ? 1.20 : -1.25, sg > 0 ? 1.25 : -1.20, [0.2, 0.21, 0.26], 0.02);
        g.box(-0.9, -0.6, 1.42, 1.66, sg > 0 ? 1.21 : -1.24, sg > 0 ? 1.24 : -1.21, [1, 0.8, 0.28], 0.3);
      }
      g.box(-2.5, 0.4, 2.44, 2.50, -1.05, -0.92, trim, 0);
      g.box(-2.5, 0.4, 2.44, 2.50, 0.92, 1.05, trim, 0);
      for (let k = 0; k < 4; k++) g.box(-2.3 + k * 1.0, -2.15 + k * 1.0, 2.44, 2.49, -1.02, 1.02, trim, 0);
      g.box(1.9, 2.2, 2.44, 2.50, -0.24, 0.24, amber, 0.9);
      bumper(g, 2.78, 0.52, wf, [0.2, 0.21, 0.25], 0, 0, 0.14);
      bumper(g, -2.80, 0.52, wf, [0.2, 0.21, 0.25], 0, 0, 0.14);
      g.beam([2.92, 0.36, -0.98], [2.92, 0.34, 0.98], 0.08, 0.08, trim, 0);
      g.beam([2.92, 0.36, -0.98], [2.90, 1.10, -0.98], 0.08, 0.08, trim, 0);
      g.beam([2.92, 0.36, 0.98], [2.90, 1.10, 0.98], 0.08, 0.08, trim, 0);
      for (const sg of [-1, 1]) {
        g.box(2.72, 2.84, 0.62, 0.78, sg > 0 ? 0.34 : -0.84, sg > 0 ? 0.84 : -0.34, head, 1);
        g.box(-2.82, -2.74, 0.70, 0.90, sg > 0 ? 0.40 : -0.98, sg > 0 ? 0.98 : -0.40, tail, 1);
      }
      g.box(-2.84, -2.80, 0.40, 0.52, -0.26, 0.26, [0.9, 0.9, 0.8], 0.2);
      mirror(g, 2.44, 1.34, 1.18, white);
      sideDetails(g, { doorX: 2.0, seams: [1.30, -2.20], seamY0: 0.36, seamY1: 1.16, handles: [1.42], skirt: [-1.0, 1.2, 0.26, 0.34] }, wf);
    }
    add('van', g);

    // ---- ambulance (구급차) ----
    g = new Geo(); T = VTYPES.ambulance; L = T.l; W = T.w;
    {
      const wf = widthFn([[-2.70, 1.12], [-2.3, 1.20], [-1.55, 1.20], [0.6, 1.18], [1.55, 1.19], [2.1, 1.12], [2.70, 0.99]]);
      const prof = carProfile({
        hd: 2.70, sill: 0.30, rearBot: 0.50, frontBot: 0.58, wheels: [[1.55, 0.42], [-1.55, 0.42]], archGap: 0.075,
        front: [[2.70, 0.62], [2.72, 0.88], [2.64, 1.04], [2.48, 1.12], [2.24, 1.18]],
        top: [[-2.60, 1.18]],
        rear: [[-2.70, 1.12], [-2.72, 0.94], [-2.70, 0.68]]
      });
      extrudeSide(g, prof, (x) => wf(x), white, 0, 1, { bev: 0.075 });
      g.box(-2.4, 2.1, 0.22, 0.32, -wf(0) + 0.12, wf(0) - 0.12, [0.05, 0.05, 0.06], 0);
      wheelArch(g, 1.55, 0.42, 0.075, wf(1.55), white);
      wheelArch(g, -1.55, 0.42, 0.075, wf(-1.55), white);
      const uw = widthFn([[-2.62, 1.14], [-1.6, 1.19], [1.5, 1.17], [2.24, 1.10], [2.50, 1.02]]);
      extrudeSide(g, [[2.50, 1.12], [2.26, 1.84], [2.04, 2.38], [-2.60, 2.42], [-2.66, 2.32], [-2.66, 1.12]], (x) => uw(x), white, 0, 1, { bev: 0.07 });
      g.quadAuto([2.48, 1.18, -1.02], [2.26, 1.82, -1.02], [2.26, 1.82, 1.02], [2.48, 1.18, 1.02], glass, 0.1);
      for (const sg of [-1, 1]) {
        g.quadAuto([2.24, 1.30, sg * 1.16], [1.28, 1.30, sg * 1.17], [1.28, 1.90, sg * 1.17], [2.18, 1.84, sg * 1.16], glass, 0.1);
        g.box(1.26, 1.32, 1.26, 1.92, sg > 0 ? 1.13 : -1.18, sg > 0 ? 1.18 : -1.13, white, 0, 1);
      }
      sidePanel(g, -2.3, 0.46, 2.2, 0.60, wf(0) + 0.006, [0.85, 0.12, 0.14], 0.25, 0);
      for (const sg of [-1, 1]) {
        g.box(-0.9, -0.7, 1.58, 1.96, sg > 0 ? 1.18 : -1.22, sg > 0 ? 1.22 : -1.18, [0.88, 0.12, 0.14], 0.3);
        g.box(-1.02, -0.58, 1.68, 1.86, sg > 0 ? 1.19 : -1.23, sg > 0 ? 1.23 : -1.19, [0.88, 0.12, 0.14], 0.3);
      }
      g.box(-0.3, 0.5, 2.42, 2.47, -0.9, 0.9, [0.05, 0.05, 0.07], 0);
      g.box(-0.26, 0.06, 2.47, 2.58, -0.86, -0.10, redSiren, 1);
      g.box(0.10, 0.46, 2.47, 2.58, 0.10, 0.86, redSiren, 1);
      g.box(0.06, 0.10, 2.47, 2.56, -0.86, 0.86, [0.9, 0.95, 1], 0.6);
      bumper(g, 2.70, 0.50, wf, [0.22, 0.23, 0.27], 0, 0, 0.13);
      bumper(g, -2.72, 0.50, wf, [0.22, 0.23, 0.27], 0, 0, 0.13);
      for (const sg of [-1, 1]) {
        g.box(2.64, 2.76, 0.60, 0.76, sg > 0 ? 0.34 : -0.84, sg > 0 ? 0.84 : -0.34, head, 1);
        g.box(-2.74, -2.66, 0.68, 0.88, sg > 0 ? 0.40 : -0.98, sg > 0 ? 0.98 : -0.40, tail, 1);
      }
      mirror(g, 2.38, 1.32, 1.18, white);
    }
    add('ambulance', g);

    // ---- armored (경찰 장갑차 / APC) ----
    g = new Geo(); T = VTYPES.armored; L = T.l; W = T.w;
    {
      const wf = widthFn([[-2.5, 1.02], [-2.2, 1.14], [-1.42, 1.16], [-0.4, 1.10], [1.42, 1.13], [2.0, 1.05], [2.5, 0.92]]);
      const prof = carProfile({
        hd: 2.50, sill: 0.42, rearBot: 0.62, frontBot: 0.66, wheels: [[1.42, 0.46], [-1.42, 0.46]], archGap: 0.085,
        front: [[2.56, 0.86], [2.50, 1.22], [2.30, 1.52]],
        top: [[1.90, 1.72], [-2.30, 1.76]],
        rear: [[-2.48, 1.66], [-2.54, 1.30], [-2.50, 0.82]]
      });
      extrudeSide(g, prof, (x) => wf(x), [0.20, 0.24, 0.20], 0, 0, { bev: 0.07 });
      g.box(-2.2, 2.2, 0.30, 0.44, -wf(0) + 0.12, wf(0) - 0.12, [0.10, 0.11, 0.10], 0);
      wheelArch(g, 1.42, 0.46, 0.085, wf(1.42), [0.16, 0.19, 0.16]);
      wheelArch(g, -1.42, 0.46, 0.085, wf(-1.42), [0.16, 0.19, 0.16]);
      for (const sg of [-1, 1]) {
        g.box(1.94, 2.30, 1.10, 1.26, sg > 0 ? 0.30 : -0.80, sg > 0 ? 0.80 : -0.30, [0.02, 0.03, 0.05], 0.25);
        g.box(0.10, 1.30, 1.24, 1.40, sg > 0 ? 1.10 : -1.16, sg > 0 ? 1.16 : -1.10, [0.02, 0.03, 0.05], 0.25);
        g.box(-1.9, -1.2, 1.22, 1.38, sg > 0 ? 1.10 : -1.16, sg > 0 ? 1.16 : -1.10, [0.02, 0.03, 0.05], 0.25);
      }
      g.cyl('y', -0.9, 1.80, 0.4, 0.30, 0.28, 0.12, 10, [0.14, 0.16, 0.14], 0.02);
      g.box(0.5, 0.9, 1.76, 1.86, -0.24, 0.24, redSiren, 1);
      g.box(0.5, 0.9, 1.76, 1.86, 0.30, 0.74, blueSiren, 1);
      g.beam([-1.6, 1.76, -0.9], [-1.75, 2.42, -0.9], 0.025, 0.025, [0.1, 0.11, 0.1], 0);
      g.beam([2.66, 0.42, -0.95], [2.66, 0.40, 0.95], 0.10, 0.10, [0.12, 0.13, 0.12], 0);
      g.beam([2.66, 0.42, -0.95], [2.64, 1.02, -0.95], 0.09, 0.09, [0.12, 0.13, 0.12], 0);
      g.beam([2.66, 0.42, 0.95], [2.64, 1.02, 0.95], 0.09, 0.09, [0.12, 0.13, 0.12], 0);
      for (const sg of [-1, 1]) {
        g.box(2.46, 2.58, 0.92, 1.06, sg > 0 ? 0.34 : -0.86, sg > 0 ? 0.86 : -0.34, head, 1);
        g.box(-2.56, -2.46, 1.02, 1.22, sg > 0 ? 0.30 : -0.88, sg > 0 ? 0.88 : -0.30, tail, 1);
      }
      mirror(g, 2.1, 1.32, 1.08, [0.18, 0.21, 0.18]);
    }
    add('armored', g);

    // ---- plane (경비행기: 동체 · 주익 · 꼬리 · 조종석) ----
    g = new Geo();
    {
      const whiteBody = [1, 1, 1], stripe = [1.0, 0.32, 0.35], darkG = [0.10, 0.14, 0.2];
      // 동체 (앞이 뾰족, 뒤로 갈수록 가는 꼬리)
      sectionLoftX(g, [
        { x: 3.55, pts: [[-0.18, 0], [0, 0.30], [0.18, 0], [0, -0.30]] },
        { x: 3.10, pts: [[-0.42, -0.52], [0.46, -0.52], [0.46, 0.52], [-0.42, 0.52]] },
        { x: 2.40, pts: [[-0.52, -0.62], [0.58, -0.62], [0.58, 0.62], [-0.52, 0.62]] },
        { x: 1.30, pts: [[-0.56, -0.66], [0.62, -0.66], [0.62, 0.66], [-0.56, 0.66]] },
        { x: 0.10, pts: [[-0.50, -0.60], [0.58, -0.60], [0.58, 0.60], [-0.50, 0.60]] },
        { x: -1.30, pts: [[-0.40, -0.46], [0.48, -0.46], [0.48, 0.46], [-0.40, 0.46]] },
        { x: -2.60, pts: [[-0.22, -0.26], [0.30, -0.26], [0.30, 0.26], [-0.22, 0.26]] },
        { x: -3.60, pts: [[-0.10, -0.12], [0.16, -0.12], [0.16, 0.12], [-0.10, 0.12]] }
      ], whiteBody, 0, 1, {});
      // 조종석 유리
      sectionLoftX(g, [
        { x: 1.55, pts: [[0.42, -0.46], [0.86, -0.40], [0.86, 0.40], [0.42, 0.46]] },
        { x: 0.85, pts: [[0.44, -0.50], [0.98, -0.42], [0.98, 0.42], [0.44, 0.50]] },
        { x: 0.20, pts: [[0.42, -0.46], [0.92, -0.40], [0.92, 0.40], [0.42, 0.46]] }
      ], [0.12, 0.22, 0.32], 0.12, 0, { caps: false });
      // 주익 (가운데가 두껍고 끝이 얇은 테이퍼)
      for (const sg of [-1, 1]) {
        g.hexa([[0.55, 0.10, sg * 0.45], [-0.85, 0.10, sg * 0.45], [-1.05, 0.10, sg * 5.4], [0.72, 0.10, sg * 5.4]],
          [[0.55, 0.30, sg * 0.45], [-0.85, 0.26, sg * 0.45], [-1.05, 0.20, sg * 5.4], [0.72, 0.20, sg * 5.4]], whiteBody, 0, 1);
        // 익단 경광등
        g.box(0.58, 0.74, 0.18, 0.28, sg > 0 ? 5.3 : -5.5, sg > 0 ? 5.5 : -5.3, sg > 0 ? [0.2, 1, 0.3] : [1, 0.2, 0.2], 1);
        // 스트라이프
        g.box(0.0, 0.5, 0.16, 0.2, sg * 1.2 - 0.18, sg * 1.2 + 0.18, stripe, 0.2);
      }
      // 수평 꼬리날개
      g.hexa([[-2.9, 0.16, -1.7], [-3.7, 0.16, -1.7], [-3.7, 0.16, 1.7], [-2.9, 0.16, 1.7]],
        [[-2.9, 0.34, -1.7], [-3.7, 0.28, -1.7], [-3.7, 0.28, 1.7], [-2.9, 0.34, 1.7]], whiteBody, 0, 1);
      // 수직 꼬리
      g.hexa([[-2.55, 0.30, -0.06], [-3.62, 0.30, -0.06], [-3.62, 0.30, 0.06], [-2.55, 0.30, 0.06]],
        [[-2.95, 1.75, -0.05], [-3.5, 1.5, -0.05], [-3.5, 1.5, 0.05], [-2.95, 1.75, 0.05]], stripe, 0.15, 1);
      // 프로펠러 축 + 스피너
      g.cyl('x', 3.62, 0.30, 0, 0.16, 0.06, 0.4, 10, [0.3, 0.32, 0.36], 0.05);
      // 착륙 바퀴 다리
      for (const sg of [-1, 1]) g.beam([-0.2, 0.0, sg * 0.5], [-0.1, -0.5, sg * 0.95], 0.10, 0.10, [0.25, 0.26, 0.3], 0);
      g.beam([2.6, 0.0, 0], [2.6, -0.5, 0], 0.09, 0.09, [0.25, 0.26, 0.3], 0);
      // 창틀/도어 라인
      g.box(0.2, 1.6, 0.36, 0.44, -0.62, -0.58, [0.2, 0.22, 0.26], 0);
      g.box(0.2, 1.6, 0.36, 0.44, 0.58, 0.62, [0.2, 0.22, 0.26], 0);
    }
    add('plane', g);

    // 프로펠러 (원점 = 축, x축 회전)
    g = new Geo();
    {
      g.sphere(0, 0, 0, 0.11, 0.11, 0.11, 8, 4, [0.3, 0.3, 0.34], 0.12);
      g.box(0.0, 0.05, -0.10, 0.10, -1.35, 1.35, [0.16, 0.16, 0.2], 0.04);
      g.box(0.0, 0.05, -1.35, 1.35, -0.10, 0.10, [0.16, 0.16, 0.2], 0.04);
    }
    add('prop', g);

    // ---- wheel (타이어 + 5스포크 림 + 브레이크 디스크) ----
    g = new Geo();
    {
      const tire = [0.045, 0.047, 0.052], tread = [0.026, 0.028, 0.032], rimC = [0.44, 0.47, 0.54], rimD = [0.15, 0.16, 0.19], disc = [0.17, 0.17, 0.19];
      const R = 0.36;
      const rings = [];
      for (let i = 0; i < 20; i++) {
        const a = (i / 20) * Math.PI * 2, ca = Math.cos(a), sa = Math.sin(a);
        const prof2 = [[R * 0.90, -0.108], [R * 0.995, -0.086], [R * 0.995, 0.086], [R * 0.90, 0.108]];
        rings.push(prof2.map((p) => [ca * p[0], sa * p[0], p[1]]));
      }
      loftRings(g, rings, tire, 0, 0, { ringLoop: true });
      for (const zz of [-0.058, 0, 0.058]) {
        const ring2 = [];
        for (let i = 0; i < 20; i++) {
          const a = (i / 20) * Math.PI * 2, ca = Math.cos(a), sa = Math.sin(a);
          ring2.push([[ca * (R + 0.003), sa * (R + 0.003), zz - 0.011], [ca * (R + 0.003), sa * (R + 0.003), zz + 0.011]]);
        }
        loftRings(g, ring2, tread, 0, 0, { ringLoop: true, open: true });
      }
      g.cyl('z', 0, 0, 0.02, R * 0.55, R * 0.55, 0.10, 16, rimD, 0);
      g.cyl('z', 0, 0, 0.072, R * 0.62, R * 0.56, 0.03, 16, rimC, 0.18);
      g.cyl('z', 0, 0, -0.072, R * 0.56, R * 0.52, 0.03, 16, rimC, 0.1);
      for (let k = 0; k < 5; k++) {
        const a = (k / 5) * Math.PI * 2 + 0.3;
        const ca = Math.cos(a), sa = Math.sin(a);
        g.beam([ca * 0.05, sa * 0.05, 0.062], [ca * R * 0.57, sa * R * 0.57, 0.062], 0.05, 0.048, rimC, 0.12);
        g.beam([ca * 0.05, sa * 0.05, -0.062], [ca * R * 0.57, sa * R * 0.57, -0.062], 0.046, 0.044, rimC, 0.08);
      }
      g.cyl('z', 0, 0, 0.082, 0.07, 0.058, 0.02, 10, [0.72, 0.75, 0.8], 0.2);
      g.cyl('z', 0, 0, 0.0, 0.215, 0.215, 0.014, 18, disc, 0.02);
      g.box(-0.055, 0.055, 0.155, 0.25, -0.05, 0.02, [0.62, 0.14, 0.09], 0.05);
      for (let k = 0; k < 5; k++) {
        const a = (k / 5) * Math.PI * 2;
        g.cyl('z', Math.cos(a) * 0.045, Math.sin(a) * 0.045, 0.09, 0.013, 0.013, 0.02, 6, [0.5, 0.52, 0.58], 0.1);
      }
    }
    add('wheel', g);

    // ---- 인물 파츠 (관절 스켈레톤: 골반·허리·가슴·목·머리·상박·전완·허벅지·정강이·발) ----
    const skinC = [0.95, 0.78, 0.62], pantsC = [0.17, 0.19, 0.30], shoeC = [0.92, 0.92, 0.96], soleC = [0.07, 0.07, 0.09];
    const hairC = [0.09, 0.062, 0.045], darkC = [0.05, 0.05, 0.08], beltC = [0.06, 0.06, 0.07];
    const eyeC = [0.06, 0.05, 0.06], lipC = [0.62, 0.32, 0.30];

    // 수직(y) 로프트 헬퍼: secs = [[y, 반폭x, 반폭z, 지수]]
    function yLoft(g, secs, col, emis, paint, caps) {
      const n = 12;
      const rings = secs.map((s) => {
        const pts = [];
        const e = s[3] || 2.6;
        for (let i = 0; i < n; i++) {
          const a = (i / n) * Math.PI * 2, ca = Math.cos(a), sa = Math.sin(a);
          const px = s[1] * Math.sign(ca) * Math.pow(Math.abs(ca), 2 / e);
          const pz = s[2] * Math.sign(sa) * Math.pow(Math.abs(sa), 2 / e);
          pts.push([px, s[0], pz]);
        }
        return pts;
      });
      loftRings(g, rings, col, emis, paint, {});
      if (caps !== false) { capPoly(g, rings[0], col, emis, paint); capPoly(g, rings[rings.length - 1], col, emis, paint); }
    }

    // 골반 (원점 = 고관절 중심)
    g = new Geo();
    {
      yLoft(g, [[-0.115, 0.115, 0.085, 2.4], [-0.05, 0.150, 0.110, 2.6], [0.02, 0.150, 0.108, 2.6], [0.075, 0.138, 0.100, 2.6]], pantsC, 0, 0);
      g.box(-0.145, 0.145, 0.02, 0.062, -0.105, 0.105, [0.10, 0.11, 0.17], 0);
      g.box(0.10, 0.15, 0.028, 0.054, -0.035, 0.035, [0.85, 0.72, 0.3], 0.3);
    }
    add('p_hips', g);

    // 허리~가슴~어깨 (원점 = 허리, 위로 +y)
    g = new Geo();
    {
      yLoft(g, [[0.0, 0.135, 0.098, 2.5], [0.10, 0.148, 0.104, 2.6], [0.22, 0.168, 0.115, 2.7], [0.34, 0.188, 0.124, 2.8], [0.435, 0.196, 0.120, 2.9], [0.50, 0.170, 0.103, 2.6], [0.545, 0.110, 0.082, 2.3]], white, 0, 1);
      // 어깨 둥글게
      g.sphere(0, 0.445, -0.175, 0.082, 0.078, 0.085, 9, 5, white, 0, 1);
      g.sphere(0, 0.445, 0.175, 0.082, 0.078, 0.085, 9, 5, white, 0, 1);
      // 등/가슴 라인 보강
      g.sphere(0.02, 0.30, 0, 0.155, 0.13, 0.108, 10, 6, white, 0, 1);
      // 셔츠 깃
      g.cyl('y', 0, 0.535, 0, 0.078, 0.070, 0.035, 10, [0.95, 0.95, 0.97], 0, 1);
      // 지퍼/단추 라인
      g.box(0.145, 0.155, 0.02, 0.50, -0.012, 0.012, [0.9, 0.9, 0.94], 0.05, 1);
    }
    add('p_torso', g);

    // 머리 (원점 = 목 밑동)
    g = new Geo();
    {
      // 목
      g.cyl('y', 0, 0.005, 0, 0.062, 0.055, 0.09, 10, skinC, 0, 2);
      // 두개골 + 얼굴 (타원체, 턱으로 갈수록 좁게)
      yLoft(g, [[0.045, 0.055, 0.050, 2.4], [0.09, 0.078, 0.076, 2.3], [0.145, 0.094, 0.093, 2.2], [0.205, 0.096, 0.098, 2.1], [0.255, 0.086, 0.088, 2.2], [0.285, 0.055, 0.062, 2.2]], skinC, 0, 2);
      // 얼굴 앞면(광대·턱 보강)
      g.sphere(0.055, 0.155, 0, 0.055, 0.075, 0.075, 10, 6, skinC, 0, 2);
      // 코
      g.sphere(0.104, 0.16, 0, 0.024, 0.03, 0.022, 8, 4, skinC, 0, 2);
      // 귀
      g.sphere(0.0, 0.165, -0.092, 0.020, 0.032, 0.014, 7, 4, skinC, 0, 2);
      g.sphere(0.0, 0.165, 0.092, 0.020, 0.032, 0.014, 7, 4, skinC, 0, 2);
      // 눈 (흰자 + 눈동자)
      for (const sg of [-1, 1]) {
        g.box(0.086, 0.098, 0.178, 0.196, sg > 0 ? 0.018 : -0.062, sg > 0 ? 0.062 : -0.018, [0.96, 0.96, 0.94], 0.02);
        g.box(0.095, 0.104, 0.180, 0.194, sg > 0 ? 0.026 : -0.048, sg > 0 ? 0.048 : -0.026, eyeC, 0.02);
        // 눈썹
        g.box(0.088, 0.100, 0.200, 0.209, sg > 0 ? 0.014 : -0.062, sg > 0 ? 0.062 : -0.014, hairC, 0);
      }
      // 입
      g.box(0.096, 0.104, 0.105, 0.118, -0.026, 0.026, lipC, 0.02);
      // 머리카락 (윗머리 + 뒷머리 + 옆머리)
      yLoft(g, [[0.175, 0.100, 0.101, 2.1], [0.225, 0.101, 0.103, 2.1], [0.268, 0.092, 0.096, 2.1], [0.298, 0.062, 0.070, 2.2]], hairC, 0, 0);
      g.sphere(-0.032, 0.19, 0, 0.078, 0.085, 0.098, 10, 6, hairC, 0);
      // 앞머리
      g.box(0.070, 0.095, 0.196, 0.235, -0.088, 0.088, hairC, 0);
    }
    add('p_head', g);

    // 상박 (원점 = 어깨관절, 아래로 -y) — 소매
    g = new Geo();
    {
      g.sphere(0, 0, 0, 0.072, 0.070, 0.072, 9, 5, white, 0, 1);
      g.cyl('y', 0, -0.14, 0, 0.058, 0.066, 0.30, 10, white, 0, 1);
      g.sphere(0, -0.285, 0, 0.052, 0.050, 0.052, 8, 4, white, 0, 1);
      // 소매 끝 단
      g.cyl('y', 0, -0.285, 0, 0.053, 0.053, 0.014, 10, [0.86, 0.86, 0.9], 0, 1);
    }
    add('p_uarm', g);

    // 전완 + 손 (원점 = 팔꿈치, 아래로 -y)
    g = new Geo();
    {
      g.sphere(0, 0, 0, 0.050, 0.048, 0.050, 8, 4, skinC, 0, 2);
      g.cyl('y', 0, -0.115, 0, 0.040, 0.049, 0.23, 9, skinC, 0, 2);
      g.sphere(0, -0.238, 0, 0.037, 0.034, 0.038, 8, 4, skinC, 0, 2);
      // 손바닥 + 손가락 + 엄지
      g.sphere(0.004, -0.272, 0, 0.045, 0.048, 0.030, 9, 5, skinC, 0, 2);
      g.box(-0.010, 0.020, -0.318, -0.268, -0.032, 0.032, skinC, 0, 2);
      g.sphere(0.026, -0.285, -0.032, 0.018, 0.024, 0.014, 7, 4, skinC, 0, 2);
    }
    add('p_farm', g);

    // 허벅지 (원점 = 고관절, 아래로 -y)
    g = new Geo();
    {
      g.sphere(0, 0, 0, 0.088, 0.086, 0.090, 9, 5, pantsC, 0);
      g.cyl('y', 0, -0.22, 0, 0.068, 0.082, 0.44, 10, pantsC, 0);
      g.sphere(0, -0.445, 0, 0.062, 0.058, 0.064, 9, 5, pantsC, 0);
      // 바지 시접
      g.box(0.06, 0.075, -0.40, -0.02, -0.010, 0.010, [0.13, 0.15, 0.24], 0);
    }
    add('p_thigh', g);

    // 정강이 + 발 (원점 = 무릎, 아래로 -y)
    g = new Geo();
    {
      g.sphere(0, 0, 0, 0.062, 0.058, 0.064, 9, 5, pantsC, 0);
      g.cyl('y', 0, -0.20, 0, 0.046, 0.058, 0.38, 10, pantsC, 0);
      g.sphere(0, -0.395, 0, 0.042, 0.038, 0.044, 8, 4, pantsC, 0);
      // 발목
      g.cyl('y', 0, -0.425, 0, 0.038, 0.040, 0.05, 8, shoeC, 0.02);
      // 신발 (코가 +x, 밑창)
      yLoft(g, [[-0.44, 0.045, 0.040, 2.4], [-0.462, 0.052, 0.044, 2.6], [-0.478, 0.048, 0.042, 3.0]], shoeC, 0.02, 0);
      g.box(-0.058, 0.115, -0.470, -0.440, -0.048, 0.048, shoeC, 0.02);
      g.box(-0.060, 0.125, -0.480, -0.468, -0.050, 0.050, soleC, 0);
      g.sphere(0.098, -0.458, 0, 0.030, 0.022, 0.044, 8, 4, shoeC, 0.02);
      g.box(-0.02, 0.02, -0.452, -0.444, -0.045, 0.045, [0.95, 0.95, 0.98], 0.05);
    }
    add('p_shin', g);

    // 우산 (원점 = 머리 위, +y = 위)
    g = new Geo();
    {
      const pale = [0.92, 0.94, 0.98];
      g.cyl('y', 0, 0.10, 0, 0.58, 0.05, 0.22, 12, white, 0, 1);
      g.cyl('y', 0, -0.02, 0, 0.60, 0.58, 0.03, 12, [0.9, 0.9, 0.95], 0, 1);
      // 살대
      for (let k = 0; k < 8; k++) {
        const a = (k / 8) * Math.PI * 2;
        g.beam([0, 0.20, 0], [Math.cos(a) * 0.58, 0.02, Math.sin(a) * 0.58], 0.012, 0.012, [0.75, 0.76, 0.8], 0);
      }
      g.cyl('y', 0, -0.16, 0, 0.016, 0.016, 0.36, 6, [0.5, 0.52, 0.56], 0);
      g.cyl('y', 0, 0.235, 0, 0.02, 0.012, 0.06, 6, [0.5, 0.52, 0.56], 0);
      g.sphere(0.02, -0.34, 0, 0.03, 0.03, 0.03, 7, 4, [0.45, 0.42, 0.4], 0);
    }
    add('umbrella', g);

    // 권총 (원점 = 손바닥, +x = 총구)
    g = new Geo();
    {
      g.box(-0.02, 0.20, -0.016, 0.028, -0.016, 0.016, [0.15, 0.16, 0.19], 0.05);
      g.box(0.02, 0.05, -0.016, 0.044, -0.018, 0.018, [0.10, 0.10, 0.12], 0.03);
      g.box(-0.028, 0.022, -0.098, -0.014, -0.015, 0.015, [0.09, 0.09, 0.11], 0.02);
      g.box(0.20, 0.235, -0.008, 0.020, -0.012, 0.012, [0.06, 0.06, 0.08], 0);
      g.box(0.02, 0.12, -0.040, -0.016, -0.010, 0.010, [0.09, 0.09, 0.11], 0.02);
    }
    add('gun', g);

    // 경찰 장비 (허리 좌표계: 원점 = 골반 위 허리)
    g = new Geo();
    {
      const capC = [0.07, 0.13, 0.3], gold = [1.0, 0.82, 0.3];
      g.box(-0.155, 0.155, 0.005, 0.075, -0.108, 0.108, [0.04, 0.04, 0.05], 0);
      g.box(0.152, 0.168, 0.28, 0.36, -0.055, 0.055, gold, 0.5);
      g.box(-0.02, 0.06, 0.415, 0.465, -0.205, -0.16, gold, 0.35);
      g.box(-0.02, 0.06, 0.415, 0.465, 0.16, 0.205, gold, 0.35);
      // 무전기 · 총집
      g.box(-0.06, 0.05, 0.03, 0.16, -0.135, -0.098, [0.06, 0.06, 0.07], 0);
      g.box(-0.07, 0.04, -0.10, 0.06, 0.10, 0.14, [0.06, 0.06, 0.07], 0);
      g.box(-0.03, 0.06, 0.47, 0.52, -0.06, 0.06, capC, 0.02);
    }
    add('gear_cop', g);

    // 갱단 (목걸이 + 어깨 문신 느낌)
    g = new Geo();
    {
      g.box(0.13, 0.152, 0.33, 0.40, -0.09, 0.09, [1, 0.8, 0.3], 0.4);
      g.box(0.14, 0.16, 0.35, 0.38, -0.035, 0.035, [0.2, 0.16, 0.1], 0.05);
      g.box(-0.16, -0.10, 0.30, 0.42, 0.045, 0.10, [0.32, 0.20, 0.42], 0);
    }
    add('gear_gang', g);

    // 두목 (금 목걸이 + 시계 + 코트 어깨)
    g = new Geo();
    {
      const gold = [1.0, 0.82, 0.28];
      g.box(0.132, 0.158, 0.30, 0.42, -0.10, 0.10, gold, 0.55);
      g.box(0.14, 0.17, 0.34, 0.38, -0.04, 0.04, [0.2, 0.15, 0.1], 0.05);
      g.box(-0.06, 0.05, 0.05, 0.10, -0.145, -0.105, gold, 0.45);
      // 털 코트 깃
      yLoft(g, [[0.30, 0.205, 0.135, 2.8], [0.44, 0.215, 0.140, 2.9], [0.50, 0.180, 0.120, 2.7]], [0.10, 0.08, 0.12], 0.04, 0);
      g.box(-0.17, -0.075, 0.30, 0.50, -0.135, 0.135, [0.12, 0.09, 0.14], 0.02);
      g.box(0.075, 0.17, 0.30, 0.50, -0.135, 0.135, [0.12, 0.09, 0.14], 0.02);
    }
    add('gear_boss', g);

    // 경비 (방탄조끼)
    g = new Geo();
    {
      const vest = [0.11, 0.11, 0.14];
      yLoft(g, [[0.06, 0.160, 0.115, 2.6], [0.22, 0.175, 0.128, 2.7], [0.38, 0.196, 0.135, 2.8], [0.46, 0.188, 0.128, 2.8]], vest, 0.03, 0);
      g.box(0.150, 0.172, 0.20, 0.34, -0.075, 0.075, [0.75, 0.14, 0.12], 0.1);
      g.box(-0.155, 0.155, 0.02, 0.08, -0.11, 0.11, [0.05, 0.05, 0.06], 0);
    }
    add('gear_guard', g);

    // 머리 장비: 경찰 모자 / 두건 / 헬멧 (원점 = 목 밑동)
    g = new Geo();
    {
      const capC = [0.07, 0.13, 0.3], capD = [0.04, 0.07, 0.18], gold = [1.0, 0.82, 0.3];
      yLoft(g, [[0.235, 0.104, 0.108, 2.2], [0.275, 0.108, 0.112, 2.2], [0.300, 0.092, 0.098, 2.2]], capC, 0.03, 0);
      g.box(-0.02, 0.12, 0.232, 0.252, -0.115, 0.115, capD, 0);
      g.box(0.02, 0.09, 0.252, 0.30, -0.03, 0.03, gold, 0.55);
      g.box(0.10, 0.16, 0.228, 0.246, -0.10, 0.10, capD, 0);
    }
    add('head_cop', g);
    g = new Geo();
    {
      g.box(-0.075, 0.055, 0.215, 0.245, -0.098, 0.098, [0.72, 0.08, 0.14], 0.05);
      g.box(-0.135, -0.06, 0.195, 0.245, -0.05, 0.02, [0.72, 0.08, 0.14], 0.05);
      g.sphere(-0.10, 0.19, 0, 0.035, 0.03, 0.045, 7, 4, [0.72, 0.08, 0.14], 0.03);
    }
    add('head_band', g);
    g = new Geo();
    {
      const helm = [0.13, 0.13, 0.16];
      yLoft(g, [[0.20, 0.108, 0.112, 2.1], [0.245, 0.118, 0.122, 2.1], [0.285, 0.100, 0.106, 2.1], [0.305, 0.055, 0.062, 2.2]], helm, 0.05, 0);
      g.box(0.085, 0.12, 0.178, 0.222, -0.098, 0.098, [0.04, 0.06, 0.10], 0.15);
      g.box(-0.01, 0.03, 0.185, 0.30, -0.015, 0.015, [0.3, 0.3, 0.36], 0);
    }
    add('head_helmet', g);

    // 원거리 LOD (한 덩어리 실루엣)
    g = new Geo();
    {
      yLoft(g, [[0.0, 0.135, 0.10, 2.4], [0.5, 0.175, 0.115, 2.7], [0.96, 0.115, 0.085, 2.4]], pantsC, 0, 0);
      g.box(-0.07, 0.07, 0.0, 0.96, -0.16, -0.03, pantsC, 0);
      g.box(-0.07, 0.07, 0.0, 0.96, 0.03, 0.16, pantsC, 0);
      yLoft(g, [[0.94, 0.155, 0.108, 2.6], [1.16, 0.180, 0.118, 2.7], [1.40, 0.190, 0.115, 2.8], [1.48, 0.120, 0.090, 2.3]], white, 0, 1);
      g.sphere(0.01, 1.63, 0, 0.098, 0.118, 0.098, 8, 5, skinC, 0, 2);
      yLoft(g, [[1.60, 0.100, 0.100, 2.2], [1.70, 0.098, 0.100, 2.2], [1.745, 0.055, 0.060, 2.2]], hairC, 0, 0);
    }
    add('person_far', g);

    // ---- ferris wheel (로컬 x-y 평면, z축 회전; 반지름 8.6) ----
    g = new Geo();
    {
      const R = 8.6, N = 24;
      const steel = [0.82, 0.82, 0.9], neonA = [1, 0.32, 0.68], neonB = [0.15, 0.85, 1];
      for (let k = 0; k < N; k++) {
        const a0 = (k / N) * Math.PI * 2, a1 = ((k + 1) / N) * Math.PI * 2;
        const p0 = [Math.cos(a0) * R, Math.sin(a0) * R, 0], p1 = [Math.cos(a1) * R, Math.sin(a1) * R, 0];
        const col = k % 2 ? neonA : neonB;
        // 앞뒤 림 링
        g.beam([p0[0], p0[1], 0.55], [p1[0], p1[1], 0.55], 0.22, 0.22, steel, 0.35);
        g.beam([p0[0], p0[1], -0.55], [p1[0], p1[1], -0.55], 0.22, 0.22, steel, 0.35);
        // 링 네온
        g.beam([p0[0] * 1.03, p0[1] * 1.03, 0.68], [p1[0] * 1.03, p1[1] * 1.03, 0.68], 0.1, 0.1, col, 1);
        g.beam([p0[0] * 1.03, p0[1] * 1.03, -0.68], [p1[0] * 1.03, p1[1] * 1.03, -0.68], 0.1, 0.1, col, 1);
        // 지그재그 크로스 브레이스
        if (k % 2 === 0) g.beam([p0[0], p0[1], 0.55], [p1[0], p1[1], -0.55], 0.07, 0.07, steel, 0.2);
        else g.beam([p0[0], p0[1], -0.55], [p1[0], p1[1], 0.55], 0.07, 0.07, steel, 0.2);
      }
      // 스포크 12개
      for (let k = 0; k < 12; k++) {
        const a = (k / 12) * Math.PI * 2;
        const px = Math.cos(a) * R, py = Math.sin(a) * R;
        g.beam([0, 0, 0.55], [px, py, 0.55], 0.08, 0.08, steel, 0.25);
        g.beam([0, 0, -0.55], [px, py, -0.55], 0.08, 0.08, steel, 0.25);
      }
      // 허브
      g.cyl('z', 0, 0, 0, 0.95, 0.95, 1.5, 12, [0.78, 0.8, 0.88], 0.15);
      g.cyl('z', 0, 0, 0, 1.2, 1.2, 0.3, 12, neonA, 0.8);
    }
    add('ferris', g);

    // ---- gondola (부양 좌석; 원점 = 축 연결점, 아래로 매달림) ----
    g = new Geo();
    {
      const frame = [0.86, 0.86, 0.92], gl = [0.05, 0.09, 0.14];
      g.beam([0, 0, 0], [0, -0.55, 0], 0.08, 0.08, frame, 0.2);
      g.box(-0.5, 0.5, -0.62, -0.55, -0.5, 0.5, frame, 0, 1);
      g.frustum(-0.5, 0.5, -0.5, 0.5, -1.6, -0.56, 0.56, -0.56, 0.56, -0.64, frame, 0, 1);
      g.frustum(-0.56, 0.56, -0.56, 0.56, -1.62, -0.42, 0.42, -0.42, 0.42, -1.95, frame, 0, 1);
      g.box(-0.52, 0.52, -1.42, -0.82, 0.5, 0.53, gl, 0.28);
      g.box(-0.52, 0.52, -1.42, -0.82, -0.53, -0.5, gl, 0.28);
      g.box(0.51, 0.54, -1.42, -0.82, -0.46, 0.46, gl, 0.28);
      g.box(-0.54, -0.51, -1.42, -0.82, -0.46, 0.46, gl, 0.28);
      g.cyl('y', 0, -2.0, 0, 0.1, 0.06, 0.12, 6, [1, 0.86, 0.5], 0.9);
    }
    add('gondola', g);

    // ---- door (차 문짝: 원점 = 경첩, 뒤쪽(-x)으로 문체, +z가 바깥면) ----
    g = new Geo();
    {
      g.box(-1.18, 0, 0.06, 1.0, -0.05, 0.05, white, 0, 1);
      // 유리창 (상단)
      g.box(-1.02, -0.14, 0.5, 0.9, -0.062, 0.062, glass, 0.06);
      // 손잡이 / 몰딩
      g.box(-0.28, -0.12, 0.36, 0.44, 0.05, 0.09, chrome, 0.2);
      g.box(-1.18, 0, 0.06, 0.14, -0.056, 0.056, trim, 0);
    }
    add('door', g);

    // ---- 경찰 헬기 (원점 = 기체 중심, +x 전방) ----
    g = new Geo();
    {
      const body = [0.9, 0.92, 0.98], trimH = [0.1, 0.12, 0.16];
      g.hexa([[-1.7, 0.25, -0.75], [1.5, 0.25, -0.75], [1.5, 0.25, 0.75], [-1.7, 0.25, 0.75]],
        [[-1.5, 1.0, -0.6], [1.7, 0.9, -0.6], [1.7, 0.9, 0.6], [-1.5, 1.0, 0.6]], body, 0.04, 1);
      // 조종석 유리
      g.hexa([[0.9, 0.55, -0.55], [1.75, 0.5, -0.5], [1.75, 0.5, 0.5], [0.9, 0.55, 0.55]],
        [[1.2, 0.95, -0.45], [1.62, 0.88, -0.42], [1.62, 0.88, 0.42], [1.2, 0.95, 0.45]], glass, 0.1);
      // 꼬리짐 + 꼬리 회전날
      g.beam([-1.6, 0.62, 0], [-4.6, 0.72, 0], 0.2, 0.1, body, 0.03, 1);
      g.box(-4.85, -4.55, 0.35, 1.25, -0.06, 0.06, body, 0.05);
      // 스키드
      g.box(-1.1, 1.2, 0.1, 0.25, -0.9, -0.72, trimH, 0);
      g.box(-1.1, 1.2, 0.1, 0.25, 0.72, 0.9, trimH, 0);
      // 사이렌 + 탐조등
      g.box(0.9, 1.15, 1.0, 1.14, -0.2, 0.2, redSiren, 1);
      g.box(-0.35, 0.05, 1.0, 1.14, -0.18, 0.18, blueSiren, 1);
      g.cyl('x', 1.62, 0.42, 0, 0.2, 0.24, 0.16, 10, [1, 0.98, 0.85], 1);
      // 루터 기둥
      g.cyl('y', 0.1, 1.15, 0, 0.12, 0.1, 0.22, 8, trimH, 0);
      // 경찰 마킹
      g.box(-1.2, 0.6, 0.26, 0.4, -0.78, -0.72, [0.15, 0.3, 0.85], 0.25);
      g.box(-1.2, 0.6, 0.26, 0.4, 0.72, 0.78, [0.15, 0.3, 0.85], 0.25);
    }
    add('heli', g);

    // ---- 헬기 로터 (원점=축, x-z 평면 4엽) ----
    g = new Geo();
    {
      for (let k = 0; k < 2; k++) {
        const a = k * Math.PI / 2;
        const ca = Math.cos(a), sa = Math.sin(a);
        g.beam([-2.9 * ca, 0, -2.9 * sa], [2.9 * ca, 0, 2.9 * sa], 0.09, 0.09, [0.16, 0.17, 0.2], 0);
      }
      g.cyl('y', 0, 0, 0, 0.16, 0.16, 0.1, 8, [0.2, 0.2, 0.24], 0);
    }
    add('heli_rotor', g);

    // ---- 건물 실내 모델 (편의점 · 클럽 · 은행 · 경찰서 · 격투장 · 역) + 열차 ----
    if (VC6.Interior && VC6.Interior.buildModels) {
      try { VC6.Interior.buildModels(add, Geo); } catch (e) { console.error('interior models:', e); }
    }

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
  function signTexture(text, color, plain) {
    const key = text + '|' + color.join(',') + (plain ? '|p' : '');
    if (signTex[key]) return signTex[key];
    const c = document.createElement('canvas');
    const ctx = c.getContext('2d');
    const font = plain ? '700 64px "Barlow Condensed", "Arial Narrow", Arial, sans-serif' : 'italic 900 84px "Arial Black", "Barlow Condensed", Impact, sans-serif';
    ctx.font = font;
    const tw = Math.ceil(ctx.measureText(text).width);
    c.width = pow2(tw + 120); c.height = 128;
    const x = c.getContext('2d');
    x.font = font; x.textAlign = 'center'; x.textBaseline = 'middle';
    const css = U.css(color);
    if (plain) {
      x.fillStyle = 'rgba(10,40,60,0.88)';
      x.fillRect(8, 22, c.width - 16, 84);
      x.strokeStyle = 'rgba(190,240,255,0.9)'; x.lineWidth = 5;
      x.strokeRect(8, 22, c.width - 16, 84);
      x.fillStyle = '#eafaff';
      x.fillText(text, c.width / 2, 66);
    } else {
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
    }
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
    progs.main = program(VS_MAIN, FS_MAIN, ['aPos', 'aNrm', 'aCol', 'aEmis', 'aPaint', 'aUV', 'aTile'], ['uProj', 'uView', 'uModel', 'uCam', 'uAmbient', 'uSunCol', 'uLightDir', 'uFogCol', 'uTint', 'uTint2', 'uSkyCol', 'uGlow', 'uSunInt', 'uFogNear', 'uFogFar', 'uAtlas', 'uTileN', 'uTexTime', 'uWet']);
    progs.sky = program(VS_SKY, FS_SKY, ['aP'], ['uFwd', 'uRight', 'uUp', 'uTop', 'uHorizon', 'uSunCol', 'uSunDir', 'uFogCol', 'uGlowH', 'uTan', 'uAspect', 'uSunVis', 'uNight', 'uTime']);
    progs.water = program(VS_WATER, FS_WATER, ['aPos'], ['uProj', 'uView', 'uCam', 'uTime', 'uNight', 'uFogCol', 'uFogNear', 'uFogFar', 'uSunDir', 'uSunCol']);
    progs.bill = program(VS_BILL, FS_BILL, ['aPos', 'aUV', 'aCol'], ['uProj', 'uView', 'uTex']);
    progs.sign = program(VS_SIGN, FS_SIGN, ['aPos', 'aUV'], ['uProj', 'uView', 'uCam', 'uTex', 'uAlpha', 'uFogNear', 'uFogFar', 'uGlow', 'uTime', 'uSeed']);
    progs.bright = program(VS_POST, FS_BRIGHT, ['aP'], ['uTex', 'uPx', 'uThresh', 'uKnee']);
    progs.blur = program(VS_POST, FS_BLUR, ['aP'], ['uTex', 'uDir']);
    progs.comp = program(VS_POST, FS_COMP, ['aP'], ['uScene', 'uBloom', 'uBloomAmt', 'uExposure', 'uNight', 'uTime', 'uSat', 'uVig']);
    postQuad = gl.createBuffer();
    gl.bindBuffer(gl.ARRAY_BUFFER, postQuad);
    gl.bufferData(gl.ARRAY_BUFFER, new Float32Array([-1, -1, 3, -1, -1, 3]), gl.STATIC_DRAW);

    // 정적 도시
    const cityGeo = buildCity();
    {
      let bad = 0;
      for (let i = 0; i < cityGeo.v.length; i++) if (!isFinite(cityGeo.v[i])) bad++;
      if (bad) console.error('VC6 city NaN/Inf floats:', bad);
    }
    cityBuf = gl.createBuffer();
    gl.bindBuffer(gl.ARRAY_BUFFER, cityBuf);
    gl.bufferData(gl.ARRAY_BUFFER, new Float32Array(cityGeo.v), gl.STATIC_DRAW);
    R3._cityV = cityGeo.v; // 디버그용 참조
    cityCount = cityGeo.v.length / 14;
    R3._staticSplit = staticSplit;
    ruinBuf = gl.createBuffer();
    ruinCount = 0; ruinVersion = -1;

    // 텍스처 아틀라스
    atlasTex = uploadTex(VC6.TexAtlas.build());
    shadowTex = uploadTex(VC6.TexAtlas.shadowTex());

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
    waterBuf = gl.createBuffer();
    gl.bindBuffer(gl.ARRAY_BUFFER, waterBuf);
    const wx0 = City.OCEAN_X - 0.2, wx1 = 330, wz0 = -280, wz1 = 280, wy = -0.35;
    gl.bufferData(gl.ARRAY_BUFFER, new Float32Array([
      wx0, wy, wz0, wx0, wy, wz1, wx1, wy, wz1, wx0, wy, wz0, wx1, wy, wz1, wx1, wy, wz0
    ]), gl.STATIC_DRAW);

    glowBuf = gl.createBuffer();
    signBuf = gl.createBuffer();
    skidBuf = gl.createBuffer();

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
    if (gl && postOn && (!post || post.w !== CW || post.h !== CH)) buildPost();
  };

  // ---- 후처리 렌더 타깃 ----
  function makeTarget(w, h, withDepth) {
    const tex = gl.createTexture();
    gl.bindTexture(gl.TEXTURE_2D, tex);
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MIN_FILTER, gl.LINEAR);
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MAG_FILTER, gl.LINEAR);
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_S, gl.CLAMP_TO_EDGE);
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_T, gl.CLAMP_TO_EDGE);
    gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA, w, h, 0, gl.RGBA, gl.UNSIGNED_BYTE, null);
    const fbo = gl.createFramebuffer();
    gl.bindFramebuffer(gl.FRAMEBUFFER, fbo);
    gl.framebufferTexture2D(gl.FRAMEBUFFER, gl.COLOR_ATTACHMENT0, gl.TEXTURE_2D, tex, 0);
    let depth = null;
    if (withDepth) {
      depth = gl.createRenderbuffer();
      gl.bindRenderbuffer(gl.RENDERBUFFER, depth);
      gl.renderbufferStorage(gl.RENDERBUFFER, gl.DEPTH_COMPONENT16, w, h);
      gl.framebufferRenderbuffer(gl.FRAMEBUFFER, gl.DEPTH_ATTACHMENT, gl.RENDERBUFFER, depth);
    }
    gl.bindFramebuffer(gl.FRAMEBUFFER, null);
    const ok = gl.checkFramebufferStatus(gl.FRAMEBUFFER) === gl.FRAMEBUFFER_COMPLETE;
    return { fbo, tex, depth, ok, w, h };
  }

  function buildPost() {
    try {
      if (post) {
        gl.deleteFramebuffer(post.scene.fbo); gl.deleteTexture(post.scene.tex);
        if (post.scene.depth) gl.deleteRenderbuffer(post.scene.depth);
        gl.deleteFramebuffer(post.a.fbo); gl.deleteTexture(post.a.tex);
        gl.deleteFramebuffer(post.b.fbo); gl.deleteTexture(post.b.tex);
      }
      const bw = Math.max(64, Math.floor(CW / 4)), bh = Math.max(48, Math.floor(CH / 4));
      const scene = makeTarget(CW, CH, true);
      const a = makeTarget(bw, bh, false);
      const b = makeTarget(bw, bh, false);
      post = { scene, a, b, w: CW, h: CH, bw, bh };
      postOn = scene.ok && a.ok && b.ok;
    } catch (e) { postOn = false; post = null; }
  }

  function drawQuad() {
    gl.bindBuffer(gl.ARRAY_BUFFER, postQuad);
    gl.drawArrays(gl.TRIANGLES, 0, 3);
  }

  function composite(t, night) {
    // 1) 밝은 부분 추출 (1/4 해상도)
    gl.disable(gl.DEPTH_TEST); gl.disable(gl.BLEND); gl.depthMask(false);
    gl.bindFramebuffer(gl.FRAMEBUFFER, post.a.fbo);
    gl.viewport(0, 0, post.bw, post.bh);
    gl.useProgram(progs.bright.p);
    gl.activeTexture(gl.TEXTURE0); gl.bindTexture(gl.TEXTURE_2D, post.scene.tex);
    gl.uniform1i(progs.bright.u.uTex, 0);
    gl.uniform2f(progs.bright.u.uPx, 1 / CW, 1 / CH);
    const thresh = night > 0.45 ? 0.62 : 0.80;
    gl.uniform1f(progs.bright.u.uThresh, thresh);
    gl.uniform1f(progs.bright.u.uKnee, 0.55);
    gl.enableVertexAttribArray(progs.bright.a.aP); gl.vertexAttribPointer(progs.bright.a.aP, 2, gl.FLOAT, false, 8, 0);
    drawQuad();
    // 2) 블러 H → b, V → a
    gl.useProgram(progs.blur.p);
    gl.bindFramebuffer(gl.FRAMEBUFFER, post.b.fbo);
    gl.bindTexture(gl.TEXTURE_2D, post.a.tex);
    gl.uniform1i(progs.blur.u.uTex, 0);
    gl.uniform2f(progs.blur.u.uDir, 1.4 / post.bw, 0);
    gl.enableVertexAttribArray(progs.blur.a.aP); gl.vertexAttribPointer(progs.blur.a.aP, 2, gl.FLOAT, false, 8, 0);
    drawQuad();
    gl.bindFramebuffer(gl.FRAMEBUFFER, post.a.fbo);
    gl.bindTexture(gl.TEXTURE_2D, post.b.tex);
    gl.uniform2f(progs.blur.u.uDir, 0, 1.8 / post.bh);
    drawQuad();
    // 3) 합성 + 톤매핑 (화면)
    gl.bindFramebuffer(gl.FRAMEBUFFER, null);
    gl.viewport(0, 0, CW, CH);
    gl.useProgram(progs.comp.p);
    gl.activeTexture(gl.TEXTURE0); gl.bindTexture(gl.TEXTURE_2D, post.scene.tex);
    gl.uniform1i(progs.comp.u.uScene, 0);
    gl.activeTexture(gl.TEXTURE1); gl.bindTexture(gl.TEXTURE_2D, post.a.tex);
    gl.uniform1i(progs.comp.u.uBloom, 1);
    gl.uniform1f(progs.comp.u.uBloomAmt, 0.55 + 0.55 * night);
    gl.uniform1f(progs.comp.u.uExposure, 1.02 + 0.06 * night);
    gl.uniform1f(progs.comp.u.uNight, night);
    gl.uniform1f(progs.comp.u.uTime, t);
    gl.uniform1f(progs.comp.u.uSat, 1.14);
    gl.uniform1f(progs.comp.u.uVig, 0.40);
    gl.enableVertexAttribArray(progs.comp.a.aP); gl.vertexAttribPointer(progs.comp.a.aP, 2, gl.FLOAT, false, 8, 0);
    drawQuad();
    gl.activeTexture(gl.TEXTURE0);
    gl.enable(gl.DEPTH_TEST); gl.depthMask(true);
  }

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
    { p: 0.84, top: [0.014, 0.014, 0.085], hor: [0.17, 0.06, 0.32], sun: [0.5, 0.42, 0.85], sunI: 0.22, amb: [0.29, 0.26, 0.52], ambI: 0.92, fog: [0.055, 0.03, 0.12], night: 1.0, glowH: [0.28, 0.07, 0.32], elev: 40 },
    { p: 0.98, top: [0.014, 0.014, 0.085], hor: [0.17, 0.06, 0.32], sun: [0.5, 0.42, 0.85], sunI: 0.22, amb: [0.29, 0.26, 0.52], ambI: 0.92, fog: [0.055, 0.03, 0.12], night: 1.0, glowH: [0.28, 0.07, 0.32], elev: 40 },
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
    if (pg.a.aUV >= 0) { gl.enableVertexAttribArray(pg.a.aUV); gl.vertexAttribPointer(pg.a.aUV, 2, gl.FLOAT, false, stride * 4, 44); }
    if (pg.a.aTile >= 0) { gl.enableVertexAttribArray(pg.a.aTile); gl.vertexAttribPointer(pg.a.aTile, 1, gl.FLOAT, false, stride * 4, 52); }
  }

  // ---- 빌보드/글로우 헬퍼 ----
  function pushGlow(x, y, z, sx, sy, color, alpha) {
    if (alpha <= 0.01) return;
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
    if (alpha <= 0.01) return;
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
  // 화면 향한 평면 쿼드 글로우 (간판 후광 등)
  function pushGlowQuad(c, rv, uv, color, alpha) {
    if (alpha <= 0.01) return;
    const P = (sr, su, u, v) => glowArr.push(c[0] + rv[0] * sr + uv[0] * su, c[1] + rv[1] * sr + uv[1] * su, c[2] + rv[2] * sr + uv[2] * su, u, v, color[0], color[1], color[2], alpha);
    P(-1, -1, 0, 1); P(1, -1, 1, 1); P(1, 1, 1, 0);
    P(-1, -1, 0, 1); P(1, 1, 1, 0); P(-1, 1, 0, 0);
  }
  // 바닥에 비치는 사각/부채꼴 빛 웅덩이 (헤드라이트·마퀴·머즐)
  function pushLightPool(x, y, z, fx, fz, len, halfWNear, halfWFar, color, alpha) {
    if (alpha <= 0.01) return;
    const rx = -fz, rz = fx;
    const nx = x + fx * 0.3, nz = z + fz * 0.3;
    const farx = x + fx * len, farz = z + fz * len;
    const a = [nx - rx * halfWNear, y, nz - rz * halfWNear], b = [nx + rx * halfWNear, y, nz + rz * halfWNear];
    const c = [farx + rx * halfWFar, y, farz + rz * halfWFar], d = [farx - rx * halfWFar, y, farz - rz * halfWFar];
    const P = (p, u, v, al) => glowArr.push(p[0], p[1], p[2], u, v, color[0], color[1], color[2], al);
    P(a, 0.42, 0.0, alpha); P(b, 0.58, 0.0, alpha); P(c, 1.0, 0.96, alpha * 0.45);
    P(a, 0.42, 0.0, alpha); P(c, 1.0, 0.96, alpha * 0.45); P(d, 0.0, 0.96, alpha * 0.45);
  }
  // 가로등 아래로 퍼지는 빛기둥 (카메라 교차 빌보드 2장)
  function pushLightCone(x, yTop, yBot, z, rTop, rBot, color, aTop, aBot) {
    if (aTop <= 0.01) return;
    const rh = [M.right[0], M.right[2]];
    let rl = Math.hypot(rh[0], rh[1]) || 1; const ax = rh[0] / rl, az = rh[1] / rl;
    const dirs = [[ax, az], [-az, ax]];
    for (const [dx, dz] of dirs) {
      const tl = [x - dx * rTop, yTop, z - dz * rTop], tr = [x + dx * rTop, yTop, z + dz * rTop];
      const br = [x + dx * rBot, yBot, z + dz * rBot], bl = [x - dx * rBot, yBot, z - dz * rBot];
      const P = (p, u, v, al) => glowArr.push(p[0], p[1], p[2], u, v, color[0], color[1], color[2], al);
      P(tl, 0, 0.5, aTop); P(tr, 1, 0.5, aTop); P(br, 1, 1.0, aBot);
      P(tl, 0, 0.5, aTop); P(br, 1, 1.0, aBot); P(bl, 0, 1.0, aBot);
    }
  }
  // 두 지점 사이 기울어진 탐조등 빔
  function pushSearchBeam(x0, y0, z0, x1, y1, z1, w0, w1, color, alpha) {
    if (alpha <= 0.01) return;
    const cx = (x0 + x1) / 2, cy = (y0 + y1) / 2, cz = (z0 + z1) / 2;
    const dx = x1 - x0, dy = y1 - y0, dz = z1 - z0;
    const vx = M.eye[0] - cx, vy = M.eye[1] - cy, vz = M.eye[2] - cz;
    let sx = dy * vz - dz * vy, sy = dz * vx - dx * vz, sz = dx * vy - dy * vx;
    const sl = Math.hypot(sx, sy, sz) || 1; sx /= sl; sy /= sl; sz /= sl;
    const a = [x0 - sx * w0, y0 - sy * w0, z0 - sz * w0], b = [x0 + sx * w0, y0 + sy * w0, z0 + sz * w0];
    const c = [x1 + sx * w1, y1 + sy * w1, z1 + sz * w1], d = [x1 - sx * w1, y1 - sy * w1, z1 - sz * w1];
    const P = (p, u, v, al) => glowArr.push(p[0], p[1], p[2], u, v, color[0], color[1], color[2], al);
    P(a, 0, 0.5, alpha); P(b, 1, 0.5, alpha); P(c, 1, 1.0, alpha * 0.25);
    P(a, 0, 0.5, alpha); P(c, 1, 1.0, alpha * 0.25); P(d, 0, 1.0, alpha * 0.25);
  }

  // ---- 바퀴 설정 ----
  function wheelSet(L, hw, fx, rx, r, wMul) {
    const wm = wMul || 1;
    return [
      { x: L * fx, z: hw - 0.04, r, front: true, wm }, { x: L * fx, z: -(hw - 0.04), r, front: true, wm },
      { x: -L * rx, z: hw - 0.04, r, wm }, { x: -L * rx, z: -(hw - 0.04), r, wm }
    ];
  }
  // 바퀴 위치·반지름 (신형 차체의 휠 아치와 정확히 일치)
  function ws(fx, rx, hw, r, wm) {
    const w = wm == null ? 1 : wm;
    return [
      { x: fx, z: hw - 0.135, r, front: true, wm: w }, { x: fx, z: -(hw - 0.135), r, front: true, wm: w },
      { x: rx, z: hw - 0.135, r, wm: w }, { x: rx, z: -(hw - 0.135), r, wm: w }
    ];
  }
  const WHEEL_CFG = {
    sedan: ws(1.30, -1.30, VTYPES.sedan.w / 2, 0.34, 1.0),
    sports: ws(1.32, -1.30, VTYPES.sports.w / 2, 0.35, 1.05),
    muscle: ws(1.36, -1.36, VTYPES.muscle.w / 2, 0.36, 1.08),
    police: ws(1.35, -1.35, VTYPES.police.w / 2, 0.35, 1.02),
    van: ws(1.62, -1.50, VTYPES.van.w / 2, 0.44, 1.16),
    ambulance: ws(1.55, -1.55, VTYPES.ambulance.w / 2, 0.42, 1.1),
    armored: ws(1.42, -1.42, VTYPES.armored.w / 2, 0.46, 1.2),
    motorcycle: [{ x: 0.72, z: 0, r: 0.32, front: true, wm: 0.5 }, { x: -0.68, z: 0, r: 0.34, wm: 0.62 }],
    plane: [{ x: 2.6, z: 0, r: 0.26, front: true, wm: 0.6 }, { x: -0.1, z: 0.95, r: 0.3, wm: 0.7 }, { x: -0.1, z: -0.95, r: 0.3, wm: 0.7 }]
  };

  // ---- 인물 애니메이션 상태 ----
  const animMap = new WeakMap();
  function animAmp(ref, moving, dt) {
    if (!ref) return moving ? 1 : 0;
    let st = animMap.get(ref);
    if (!st) { st = { amp: moving ? 1 : 0 }; animMap.set(ref, st); }
    const target = moving ? 1 : 0;
    st.amp += (target - st.amp) * Math.min(1, dt * 10);
    return st.amp;
  }
  const SKINS = [[0.95, 0.78, 0.62], [0.8, 0.57, 0.41], [0.52, 0.36, 0.26]];
  const UMB_COLORS = [[0.95, 0.25, 0.35], [0.25, 0.5, 0.95], [0.9, 0.85, 0.3], [0.3, 0.85, 0.6], [0.6, 0.35, 0.9]];
  function shirtTint(shirtIdx) {
    if (shirtIdx === 98) return VC6.SHIRTS.SHIRT_PLAYER;
    if (shirtIdx === -1) return VC6.SHIRTS.SHIRT_GANG;
    if (shirtIdx === -2) return VC6.SHIRTS.SHIRT_BOSS;
    if (shirtIdx === -3) return VC6.SHIRTS.SHIRT_COP;
    if (shirtIdx === -4) return VC6.SHIRTS.SHIRT_GUARD;
    return VC6.SHIRTS.SHIRTS[shirtIdx % VC6.SHIRTS.SHIRTS.length] || [0.9, 0.9, 0.9];
  }

  R3.render = function (dt) {
    const G = VC6.G;
    if (!gl) return;
    dt = Math.min(dt || 0.016, 0.05);
    R3.resize();
    const W = CW, H = CH, aspect = W / H;
    const cam = G.cam, ct = G.camTarget || { x: 0, y: 1.4, z: 0 };
    const t = G.t;
    const env = envAt(G.phase);
    const night = env.night;
    // 낮에는 창문이 은은하게, 해질녘·밤에는 또렷하게 점등 (NeonBay2 스타일)
    const glowU = 0.16 + 1.06 * night + (env.sunset || 0) * 0.12;

    // --- 카메라 ---
    const shake = cam.shake || 0;
    const sx = (Math.random() - 0.5) * shake * 0.8, sy = (Math.random() - 0.5) * shake * 0.8;
    const inCarNow = !!(G.player && G.player.inCar);
    const aiming = !inCarNow && !!cam.shoulder;
    const fovY = (inCarNow ? 0.95 : 0.99) + (cam.fovKick || 0) * (inCarNow ? 0.20 : 0.10);
    const tan = Math.tan(fovY / 2);
    const dist0 = cam.dist, elev = cam.elev, yaw = cam.yaw;
    const fx = Math.cos(yaw), fz = Math.sin(yaw);
    const rx0 = -fz, rz0 = fx;
    // 어깨 너머 시점 (도보 조준) — 목표를 살짝 옆으로
    const shOff = aiming ? (cam.shoulderX || 0.42) : 0;
    const tx0 = ct.x + rx0 * shOff, tz0 = ct.z + rz0 * shOff;
    // 카메라 가림: 건물에 파고들면 앞으로 당긴다
    let dist = dist0;
    {
      const dxs = Math.sin(yaw) * Math.cos(elev), dzs = Math.cos(yaw) * Math.cos(elev);
      const bx = tx0 - fx * dist0 * Math.cos(elev), bz = tz0 - fz * dist0 * Math.cos(elev);
      const by = ct.y + dist0 * Math.sin(elev);
      let hitT = 1;
      const cols = City.colliders;
      for (let i = 0; i < cols.length; i++) {
        const rc = cols[i];
        const h = rc.h == null ? 99 : rc.h;
        if (Math.min(ct.y, by) > h) continue;
        // XZ 슬랩 테스트
        let t0 = 0, t1 = 1;
        const ddx = bx - tx0, ddz = bz - tz0;
        let ok = true;
        if (Math.abs(ddx) < 1e-6) { if (tx0 < rc.x0 || tx0 > rc.x1) ok = false; }
        else {
          let ta = (rc.x0 - tx0) / ddx, tb = (rc.x1 - tx0) / ddx;
          if (ta > tb) { const q = ta; ta = tb; tb = q; }
          t0 = Math.max(t0, ta); t1 = Math.min(t1, tb);
        }
        if (ok) {
          if (Math.abs(ddz) < 1e-6) { if (tz0 < rc.z0 || tz0 > rc.z1) ok = false; }
          else {
            let ta = (rc.z0 - tz0) / ddz, tb = (rc.z1 - tz0) / ddz;
            if (ta > tb) { const q = ta; ta = tb; tb = q; }
            t0 = Math.max(t0, ta); t1 = Math.min(t1, tb);
          }
        }
        if (ok && t0 < t1 && t0 > 0.02 && t0 < hitT) hitT = t0;
      }
      if (hitT < 1) dist = Math.max(2.4, dist0 * hitT - 0.4);
    }
    const exR = tx0 - fx * dist * Math.cos(elev), ezR = tz0 - fz * dist * Math.cos(elev);
    const eyR = Math.max(0.8, ct.y + dist * Math.sin(elev));
    const atR = [ct.x + fx * 2.4 + rx0 * shOff * 0.5, ct.y + 0.28, ct.z + fz * 2.4 + rz0 * shOff * 0.5];
    // 스프링-댐퍼 추적: 위치·시선을 관성으로 부드럽게 (급정지/충돌 시 묵직함)
    if (!cam._eye) { cam._eye = [exR, eyR, ezR]; cam._ev = [0, 0, 0]; cam._at = atR.slice(); cam._av = [0, 0, 0]; }
    {
      const kPos = 260, cPos = 2 * Math.sqrt(kPos) * 0.85;
      const kAt = 190, cAt = 2 * Math.sqrt(kAt) * 0.9;
      const dtc = Math.min(0.05, Math.max(0.004, dt || 0.016));
      const eDes = [exR, eyR, ezR];
      for (let i = 0; i < 3; i++) {
        let ax = (eDes[i] - cam._eye[i]) * kPos - cam._ev[i] * cPos;
        cam._ev[i] += ax * dtc; cam._eye[i] += cam._ev[i] * dtc;
        let bx2 = (atR[i] - cam._at[i]) * kAt - cam._av[i] * cAt;
        cam._av[i] += bx2 * dtc; cam._at[i] += cam._av[i] * dtc;
      }
      // 충돌 충격은 카메라만 살짝 흔든다
      cam._eye[0] += sx; cam._eye[1] += sy;
    }
    if (VC6.CAMDBG) {   // 모델 검수용 카메라 고정 (개발 전용)
      const d = VC6.CAMDBG;
      cam._eye = [d.ex, d.ey, d.ez]; cam._at = [d.ax, d.ay, d.az];
    }
    // 실내에서는 카메라를 방 안에 가둔다 (문 밖으로 빠지지 않게)
    if (VC6.Interior && VC6.Interior.isInside && VC6.Interior.isInside() && VC6.Interior.camClamp) {
      VC6.Interior.camClamp(cam._eye);
    }
    const ex = cam._eye[0], ey = Math.max(0.62, cam._eye[1]), ez = cam._eye[2];
    const at = cam._at;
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
    let amb = [env.amb[0] * env.ambI, env.amb[1] * env.ambI, env.amb[2] * env.ambI];
    // 실내: 태양광 대신 고른 실내 환경광
    const indoor = !!(VC6.Interior && VC6.Interior.isInside && VC6.Interior.isInside());
    if (indoor) { amb = [0.56, 0.54, 0.58]; }
    const fogC = env.fog;
    const fogNear = 85, fogFar = 260;
    const skyCol = [0.28 + 0.1 * night, 0.34 + 0.12 * night, 0.52 + 0.2 * night];

    if (postOn && post && R3.bloom !== false) { gl.bindFramebuffer(gl.FRAMEBUFFER, post.scene.fbo); gl.viewport(0, 0, CW, CH); }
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
    gl.uniform3fv(u.uSkyCol, skyCol);
    gl.uniform1f(u.uGlow, glowU);
    gl.uniform1f(u.uWet, (G.weather && G.weather.wet) || 0);
    gl.uniform1f(u.uSunInt, sunI);
    gl.uniform1f(u.uFogNear, fogNear); gl.uniform1f(u.uFogFar, fogFar);
    gl.uniform3f(u.uTint, 1, 1, 1);
    gl.uniform3f(u.uTint2, 1, 1, 1);

    // 정적 도시 (파괴된 건물은 건너뛰고 그린다)
    const ident = m4id();
    gl.uniformMatrix4fv(u.uModel, false, ident);
    gl.activeTexture(gl.TEXTURE0); gl.bindTexture(gl.TEXTURE_2D, atlasTex);
    gl.uniform1i(u.uAtlas, 0);
    gl.uniform1f(u.uTileN, 1 / 8);
    gl.bindBuffer(gl.ARRAY_BUFFER, cityBuf);
    setMainAttribs(progs.main, 14);
    {
      const Dc = VC6.Destruct;
      if (Dc && staticSplit.ranges.length) {
        const bs = Math.max(0, staticSplit.bStart);
        if (bs > 0) gl.drawArrays(gl.TRIANGLES, 0, bs);
        for (let bi = 0; bi < City.buildings.length; bi++) {
          const b = City.buildings[bi];
          if (b._d && b._d.stage >= 2) continue; // 붕괴·외벽 붕괴된 건물은 잔해 메시로 대체
          const rg = staticSplit.ranges[bi]; if (!rg) continue;
          gl.drawArrays(gl.TRIANGLES, rg[0], rg[1]);
        }
        const be = staticSplit.bEnd;
        if (cityCount > be) gl.drawArrays(gl.TRIANGLES, be, cityCount - be);
        // ---- 파손/붕괴 건물의 동적 메시 (균열·외벽 붕괴·잔해) ----
        if (Dc.geoVersion !== ruinVersion) {
          ruinVersion = Dc.geoVersion;
          try {
            const rv = buildRuinGeo();
            gl.bindBuffer(gl.ARRAY_BUFFER, ruinBuf);
            gl.bufferData(gl.ARRAY_BUFFER, rv, gl.DYNAMIC_DRAW);
            ruinCount = rv.length / 14;
            R3._ruinV = rv;
          } catch (e) { console.error('ruin geo:', e); ruinCount = 0; }
          gl.bindBuffer(gl.ARRAY_BUFFER, cityBuf);
          setMainAttribs(progs.main, 14);
        }
        if (ruinCount > 0) {
          gl.bindBuffer(gl.ARRAY_BUFFER, ruinBuf);
          setMainAttribs(progs.main, 14);
          gl.drawArrays(gl.TRIANGLES, 0, ruinCount);
        }
      } else {
        gl.drawArrays(gl.TRIANGLES, 0, cityCount);
      }
    }

    // --- 타이어 스키드마크 (지면 검은 자국, 일반 알파 블렌딩) ---
    const skids = VC6.G.skids;
    if (skids && skids.length) {
      const arr = [];
      const sc = night > 0.45 ? [0.15, 0.14, 0.16] : [0.05, 0.045, 0.055];
      for (const s of skids) {
        const a = Math.min(1, s.life / 6) * (s.a || 0.5) * (night > 0.45 ? 0.9 : 1);
        if (a <= 0.01) continue;
        const fx2 = Math.cos(s.h), fz2 = Math.sin(s.h);
        const rx2 = -fz2, rz2 = fx2;
        const hl = 0.55, hw = (s.w || 0.26) * 0.5;
        const x0 = s.x - fx2 * hl, z0 = s.z - fz2 * hl;
        const x1 = s.x + fx2 * hl, z1 = s.z + fz2 * hl;
        const P = (px2, pz2, u, v) => [px2, 0.035, pz2, u, v, sc[0], sc[1], sc[2], a];
        const A = P(x0 + rx2 * hw, z0 + rz2 * hw, 0, 0), B = P(x0 - rx2 * hw, z0 - rz2 * hw, 0, 1);
        const C = P(x1 - rx2 * hw, z1 - rz2 * hw, 1, 1), D = P(x1 + rx2 * hw, z1 + rz2 * hw, 1, 0);
        arr.push(...A, ...B, ...C, ...A, ...C, ...D);
      }
      if (arr.length) {
        gl.enable(gl.BLEND); gl.blendFunc(gl.SRC_ALPHA, gl.ONE_MINUS_SRC_ALPHA); gl.depthMask(false);
        gl.useProgram(progs.bill.p);
        gl.uniformMatrix4fv(progs.bill.u.uProj, false, proj);
        gl.uniformMatrix4fv(progs.bill.u.uView, false, view);
        gl.activeTexture(gl.TEXTURE0); gl.bindTexture(gl.TEXTURE_2D, glowTex);
        gl.uniform1i(progs.bill.u.uTex, 0);
        gl.bindBuffer(gl.ARRAY_BUFFER, skidBuf);
        gl.bufferData(gl.ARRAY_BUFFER, new Float32Array(arr), gl.DYNAMIC_DRAW);
        gl.enableVertexAttribArray(progs.bill.a.aPos); gl.vertexAttribPointer(progs.bill.a.aPos, 3, gl.FLOAT, false, 36, 0);
        gl.enableVertexAttribArray(progs.bill.a.aUV); gl.vertexAttribPointer(progs.bill.a.aUV, 2, gl.FLOAT, false, 36, 12);
        gl.enableVertexAttribArray(progs.bill.a.aCol); gl.vertexAttribPointer(progs.bill.a.aCol, 4, gl.FLOAT, false, 36, 20);
        gl.drawArrays(gl.TRIANGLES, 0, arr.length / 9);
        gl.depthMask(true); gl.disable(gl.BLEND);
        gl.useProgram(progs.main.p);
        u = progs.main.u;
        gl.activeTexture(gl.TEXTURE0); gl.bindTexture(gl.TEXTURE_2D, atlasTex);
        gl.uniform1i(u.uAtlas, 0);
        gl.uniformMatrix4fv(u.uProj, false, proj);
        gl.uniformMatrix4fv(u.uView, false, view);
        gl.uniform3fv(u.uCam, eye);
        gl.uniform3fv(u.uAmbient, amb);
        gl.uniform3fv(u.uSunCol, sunCol);
        gl.uniform3fv(u.uLightDir, lightDir);
        gl.uniform3fv(u.uFogCol, fogC);
        gl.uniform3fv(u.uSkyCol, skyCol);
        gl.uniform1f(u.uGlow, glowU);
    gl.uniform1f(u.uWet, (G.weather && G.weather.wet) || 0);
        gl.uniform1f(u.uSunInt, sunI);
        gl.uniform1f(u.uFogNear, fogNear); gl.uniform1f(u.uFogFar, fogFar);
      }
    }

    // 물
    gl.enable(gl.BLEND); gl.blendFunc(gl.SRC_ALPHA, gl.ONE_MINUS_SRC_ALPHA);
    gl.useProgram(progs.water.p);
    u = progs.water.u;
    gl.uniformMatrix4fv(u.uProj, false, proj); gl.uniformMatrix4fv(u.uView, false, view);
    gl.uniform3fv(u.uCam, eye); gl.uniform1f(u.uTime, t); gl.uniform1f(u.uNight, night);
    gl.uniform3fv(u.uFogCol, fogC); gl.uniform1f(u.uFogNear, fogNear); gl.uniform1f(u.uFogFar, fogFar);
    gl.uniform3fv(u.uSunDir, sunDir); gl.uniform3fv(u.uSunCol, sunCol);
    gl.bindBuffer(gl.ARRAY_BUFFER, waterBuf);
    gl.enableVertexAttribArray(progs.water.a.aPos); gl.vertexAttribPointer(progs.water.a.aPos, 3, gl.FLOAT, false, 12, 0);
    gl.drawArrays(gl.TRIANGLES, 0, 6);
    gl.disable(gl.BLEND);

    // ------------------------------------------------------------
    // 접지 그림자 (건물 AO · 야자수 · 차량 · 인물)
    // ------------------------------------------------------------
    if (R3.shadows !== false) {
      const shArr = [];
      const inView = (x, z, r) => { const dx = x - eye[0], dz = z - eye[2]; return dx * dx + dz * dz < r * r; };
      const pushSh = (x, y, z, rx, rz, rot, alpha) => {
        if (alpha <= 0.02) return;
        const c = Math.cos(rot || 0), s = Math.sin(rot || 0);
        // 전용 방사형 그라데이션 알파 텍스처(shadowTex) — 부드러운 원형 그림자
        const P = (lx, lz, u, v) => [x + lx * c - lz * s, y, z + lx * s + lz * c, 0.02 + u * 0.96, 0.02 + v * 0.96, 0, 0, 0, alpha];
        const A = P(-rx, -rz, 0, 1), B = P(-rx, rz, 0, 0), C = P(rx, rz, 1, 0), D = P(rx, -rz, 1, 1);
        shArr.push(...A, ...B, ...C, ...A, ...C, ...D);
      };
      const dayA = 1 - night * 0.45;
      const shSun = [sunDir[0], sunDir[2]];
      const sunLen = Math.hypot(shSun[0], shSun[1]) || 1;
      const sunAng = Math.atan2(shSun[1] / sunLen, shSun[0] / sunLen);
      const gY = (x, z) => {
        if (City.inPier(x, z)) return City.PIER.deckY + 0.012;
        if (x > City.SAND_X0 && x < City.OCEAN_X) return 0.03;
        return 0.075;
      };
      // 건물 접지 AO (벽 밖 얇은 띠 — 오버드로 최소화)
      if (R3._shAO !== false) for (const b of City.buildings) {
        if (b._d && b._d.stage >= 2) continue; // 붕괴된 건물은 AO 제거
        const cx = (b.x0 + b.x1) / 2, cz = (b.z0 + b.z1) / 2;
        const dd = Math.hypot(cx - eye[0], cz - eye[2]);
        if (dd > 78) continue;
        // 카메라 바로 옆 띠는 너무 진하게 보이므로 거리 페이드
        const near = U.clamp((dd - 10) / 14, 0, 1);
        const a = (0.34 * dayA * (1 - dd / 90) + 0.06) * near;
        const w = 1.1;
        const hw = (b.x1 - b.x0) / 2, hd = (b.z1 - b.z0) / 2;
        // 카메라를 향한 면만 그린다 (오버드로 절감)
        if (eye[2] < cz) pushSh(cx, 0.046, b.z0 - w / 2, hw + w, w / 2, 0, a);
        else pushSh(cx, 0.046, b.z1 + w / 2, hw + w, w / 2, 0, a);
        if (eye[0] < cx) pushSh(b.x0 - w / 2, 0.046, cz, w / 2, hd + w, 0, a);
        else pushSh(b.x1 + w / 2, 0.046, cz, w / 2, hd + w, 0, a);
      }
      // 야자수 그림자 (줄기 + 잎 그름자)
      if (R3._shPalm !== false) for (const pm of City.palms) {
        if (pm.prop && pm.prop.down) continue; // 쓰러진 야자수는 그림자 생략
        if (!inView(pm.x, pm.z, 120)) continue;
        const gx = gY(pm.x, pm.z);
        const off = 1.1 + pm.h * 0.06;
        pushSh(pm.x + Math.cos(sunAng + Math.PI) * off * 0.3, gx, pm.z + Math.sin(sunAng + Math.PI) * off * 0.3, 0.55, 0.55, 0, 0.42 * dayA);
        pushSh(pm.x + Math.cos(sunAng + Math.PI) * off * 1.4, gx + 0.001, pm.z + Math.sin(sunAng + Math.PI) * off * 1.4, 2.3, 1.9, sunAng, 0.26 * dayA);
      }
      // 차량 · 인물 그림자
      const VS2 = VC6.VTYPE;
      if (R3._shCar !== false) for (const v of (VC6.G.vehicles || [])) {
        if (v.dead || !inView(v.x, v.z, 130)) continue;
        const T = VS2[v.type]; if (!T || T.air) continue;
        if (T.water && v.y != null && v.y < -0.1) continue;
        const gy = gY(v.x, v.z);
        pushSh(v.x + Math.cos(sunAng + Math.PI) * 0.22, gy, v.z + Math.sin(sunAng + Math.PI) * 0.22, T.w * 0.58, T.l * 0.56, v.h, 0.55 * dayA);
      }
      const pl = VC6.G.player;
      const allP = (VC6.G.people || []).slice();
      if (pl && !pl.inCar) allP.push({ x: pl.x, z: pl.z, dead: pl.dead, pl: true });
      for (const q of allP) {
        if (q.dead || !inView(q.x, q.z, 70)) continue;
        const gy = gY(q.x, q.z);
        pushSh(q.x, gy, q.z, 0.36, 0.42, 0, (q.pl ? 0.58 : 0.48) * dayA);
      }
      if (shArr.length) {
        gl.enable(gl.BLEND); gl.blendFunc(gl.SRC_ALPHA, gl.ONE_MINUS_SRC_ALPHA); gl.depthMask(false);
        gl.useProgram(progs.bill.p);
        gl.uniformMatrix4fv(progs.bill.u.uProj, false, proj);
        gl.uniformMatrix4fv(progs.bill.u.uView, false, view);
        gl.activeTexture(gl.TEXTURE0); gl.bindTexture(gl.TEXTURE_2D, shadowTex || atlasTex);
        gl.uniform1i(progs.bill.u.uTex, 0);
        if (!shadowBuf) shadowBuf = gl.createBuffer();
        gl.bindBuffer(gl.ARRAY_BUFFER, shadowBuf);
        gl.bufferData(gl.ARRAY_BUFFER, new Float32Array(shArr), gl.DYNAMIC_DRAW);
        gl.enableVertexAttribArray(progs.bill.a.aPos); gl.vertexAttribPointer(progs.bill.a.aPos, 3, gl.FLOAT, false, 36, 0);
        gl.enableVertexAttribArray(progs.bill.a.aUV); gl.vertexAttribPointer(progs.bill.a.aUV, 2, gl.FLOAT, false, 36, 12);
        gl.enableVertexAttribArray(progs.bill.a.aCol); gl.vertexAttribPointer(progs.bill.a.aCol, 4, gl.FLOAT, false, 36, 20);
        gl.drawArrays(gl.TRIANGLES, 0, shArr.length / 9);
        gl.depthMask(true); gl.disable(gl.BLEND);
        gl.useProgram(progs.main.p);
        u = progs.main.u;
        gl.activeTexture(gl.TEXTURE0); gl.bindTexture(gl.TEXTURE_2D, atlasTex);
        gl.uniform1i(u.uAtlas, 0);
        gl.uniformMatrix4fv(u.uProj, false, proj);
        gl.uniformMatrix4fv(u.uView, false, view);
        gl.uniform3fv(u.uCam, eye);
        gl.uniform3fv(u.uAmbient, amb);
        gl.uniform3fv(u.uSunCol, sunCol);
        gl.uniform3fv(u.uLightDir, lightDir);
        gl.uniform3fv(u.uFogCol, fogC);
        gl.uniform3fv(u.uSkyCol, skyCol);
        gl.uniform1f(u.uGlow, glowU);
    gl.uniform1f(u.uWet, (G.weather && G.weather.wet) || 0);
        gl.uniform1f(u.uSunInt, sunI);
        gl.uniform1f(u.uFogNear, fogNear); gl.uniform1f(u.uFogFar, fogFar);
      }
    }

    // ------------------------------------------------------------
    // 노면 물웅덩이 (젖은 반사)
    const wetK2 = (G.weather && G.weather.wet) || 0;
    if (wetK2 > 0.12) {
      if (!R3._puddles) {
        R3._puddles = [];
        const rr = U.rng(9911);
        for (const ax of City.RX) for (const az of City.RZ) {
          for (let k = 0; k < 5; k++) {
            const ex2 = k < 3 ? ax + (rr() - 0.5) * 14 : ax + (rr() - 0.5) * 7;
            const ez2 = k < 3 ? az + (rr() - 0.5) * 9 : az + (rr() - 0.5) * 16;
            R3._puddles.push({ x: ex2, z: ez2, r: 1.4 + rr() * 2.6 });
          }
        }
      }
      for (const pd of R3._puddles) {
        if (Math.abs(pd.x - eye[0]) > 70 || Math.abs(pd.z - eye[2]) > 70) continue;
        pushGroundGlow(pd.x, 0.085, pd.z, pd.r, [0.5, 0.66, 0.95], 0.20 * wetK2);
        pushGroundGlow(pd.x, 0.087, pd.z, pd.r * 0.45, [0.85, 0.92, 1.0], 0.14 * wetK2);
      }
    }

    // ------------------------------------------------------------
    // 동적 모델 (차량 & 인물 & 관람차)
    // ------------------------------------------------------------
    gl.useProgram(progs.main.p);
    u = progs.main.u;
    gl.uniform1f(u.uGlow, glowU);
    gl.uniform1f(u.uWet, (G.weather && G.weather.wet) || 0);
    gl.bindBuffer(gl.ARRAY_BUFFER, dynBuf);
    setMainAttribs(progs.main, 14);
    const SKIN0 = SKINS[0];
    const drawModel = (name, model, tint, tint2) => {
      const o = dynOff[name]; if (!o) return;
      gl.uniformMatrix4fv(u.uModel, false, model);
      gl.uniform3fv(u.uTint, tint || [1, 1, 1]);
      gl.uniform3fv(u.uTint2, tint2 || SKIN0);
      gl.drawArrays(gl.TRIANGLES, o.off, o.count);
    };
    // 실내 공간 (들어가 있을 때만)
    if (VC6.Interior && VC6.Interior.draw3d) {
      try { VC6.Interior.draw3d(drawModel, m4trans, t, pushGlow, pushGroundGlow, pushSearchBeam); } catch (e) { console.error('interior draw:', e); }
    }

    const px = eye[0], pz = eye[2];
    const inView = (x, z, r) => { const dx = x - px, dz = z - pz; return dx * dx + dz * dz < r * r; };

    const drawVehicle = (v, x, z, h, color, type, dtv) => {
      const tp = type || v.type;
      const T = VTYPES[tp];
      const col = color || v.color || [1, 1, 1];
      const base = m4car(x, v.y || 0, z, h, v.pitch || 0, v.roll || 0);
      const isPlayerCar = G.player && G.player.inCar === v;
      // 바퀴 굴림 누적
      const wc = WHEEL_CFG[tp];
      if (wc && v.vx != null) {
        const sp = Math.hypot(v.vx || 0, v.vz || 0);
        v._spin = ((v._spin || 0) + sp * (dtv || dt) / wc[0].r) % (Math.PI * 200);
      }
      // 파손도에 따른 차체 변색 + 미세 찌그러짐
      const dmgK = Math.max(0, Math.min(1, 1 - (v.hp != null ? v.hp : 1) / (v.maxHp || 1)));
      const bodyCol = dmgK > 0.25
        ? [col[0] * (1 - dmgK * 0.42) + 0.06 * dmgK, col[1] * (1 - dmgK * 0.42) + 0.05 * dmgK, col[2] * (1 - dmgK * 0.40) + 0.05 * dmgK]
        : col;
      drawModel(tp, base, bodyCol);
      // 바퀴 4개 (앞바퀴 조향 + 굴림)
      if (wc) {
        // 앞바퀴 실제 조향 각도 (물리에서 계산된 값) + 타이어 회전
        const st = v.steerVis != null ? v.steerVis : (v.steerAng || 0);
        const spin = v._spin || 0;
        for (const w of wc) {
          const s = w.r / 0.36;
          const m = xform(base, w.x, w.r, w.z, w.front ? st : 0, -spin, s, s, s * (w.wm || 1));
          drawModel('wheel', m, col);
        }
      }
      // 차 문 열림 애니메이션 (탑승/하차 순간 문이 열렸다 닫힌다)
      if (v.doorT > 0) {
        const k = 1 - v.doorT;
        const ang = Math.sin(k * Math.PI) * 1.3;
        if (k > 0.02 && k < 0.98) {
          const hx = T.l * 0.3, hz = -T.w * 0.5;
          drawModel('door', xform(base, hx, 0.04, hz, -ang, 0, 1, 1, 1), col);
        }
      }
      const fwdx = Math.cos(h), fwdz = Math.sin(h), rvx = -fwdz, rvz = fwdx;
      const hd = T.l / 2, hw = T.w / 2;
      const lightsOn = isPlayerCar || !!v.ai || !!v.siren || (v.driver && v.driver.alive) || !!v.patrol;
      // 네온 언더글로우 (스포츠카/머슬카/경찰차 — 밤에 강하게)
      if (night > 0.08 && (tp === 'sports' || tp === 'muscle' || tp === 'police' || tp === 'sedan')) {
        const gc = tp === 'police' ? [0.25, 0.5, 1.0] : [Math.min(1, col[0] * 0.5 + 0.45), Math.min(1, col[1] * 0.5 + 0.45), Math.min(1, col[2] * 0.5 + 0.45)];
        const ug = night * (isPlayerCar ? 0.5 : tp === 'sports' || tp === 'muscle' ? 0.34 : 0.18);
        pushGroundGlow(x, 0.07, z, 2.5, gc, ug);
        pushGroundGlow(x - fwdx * 0.4, 0.075, z - fwdz * 0.4, 1.5, [1, 1, 1], ug * 0.35);
      }
      if (lightsOn) {
        // 헤드라이트 빛줄기 + 바닥 웅덩이 (밤/노을)
        if (night > 0.12) {
          const hx = x + fwdx * (hd + 0.02), hz = z + fwdz * (hd + 0.02);
          for (const sg of [-1, 1]) {
            const ox = hx + rvx * sg * hw * 0.62, oz = hz + rvz * sg * hw * 0.62;
            pushLightPool(ox, 0.06, oz, fwdx, fwdz, 17, 0.35, 3.4, [1, 0.93, 0.76], 0.36 * night);
            pushGlow(ox, 0.64, oz, 0.5, 0.42, [1, 0.95, 0.82], 0.75 * night);
            // 헤드라이트 빔 (앞으로 퍼지는 부채꼴 2장)
            pushSearchBeam(ox, 0.64, oz, ox + fwdx * 13 + rvx * sg * 0.5, 0.2, oz + fwdz * 13 + rvz * sg * 0.5, 0.16, 2.2, [1, 0.93, 0.78], 0.20 * night);
          }
          // 테일라이트 붉은 빛무리 + 바닥 반사
          pushGlow(x - fwdx * (hd + 0.1), 0.66, z - fwdz * (hd + 0.1), 0.85, 0.4, [1, 0.12, 0.1], 0.55 * night);
          pushGroundGlow(x - fwdx * (hd + 0.9), 0.065, z - fwdz * (hd + 0.9), 1.8, [1, 0.12, 0.1], 0.26 * night);
        } else {
          // 낮에도 은은한 램프 반사
          pushGlow(x + fwdx * (hd + 0.1) + rvx * hw * 0.6, 0.62, z + fwdz * (hd + 0.1) + rvz * hw * 0.6, 0.4, 0.3, [1, 0.95, 0.82], 0.25);
          pushGlow(x + fwdx * (hd + 0.1) - rvx * hw * 0.6, 0.62, z + fwdz * (hd + 0.1) - rvz * hw * 0.6, 0.4, 0.3, [1, 0.95, 0.82], 0.25);
        }
      }
      // 사이렌
      if (tp === 'police' && (v.siren || (v.ai && v.ai.kind === 'chase'))) {
        const ph = Math.floor(t * 7 + (v.id || 0)) % 2;
        const c = ph ? [1, 0.15, 0.15] : [0.15, 0.4, 1];
        const bx = x - fwdx * 0.02, bz = z - fwdz * 0.02;
        const pulse = 0.65 + 0.35 * Math.sin(t * 26);
        pushGlow(bx + rvx * 0.36, 1.82, bz + rvz * 0.36, 1.7 * pulse, 1.25 * pulse, c, 0.9);
        pushGlow(bx - rvx * 0.36, 1.82, bz - rvz * 0.36, 1.7 * pulse, 1.25 * pulse, ph ? [0.15, 0.4, 1] : [1, 0.15, 0.15], 0.9);
        pushGroundGlow(bx + rvx * 0.9, 0.08, bz + rvz * 0.9, 3.4, c, 0.34 * pulse * (0.4 + 0.6 * night));
        pushGroundGlow(bx - rvx * 0.9, 0.08, bz - rvz * 0.9, 3.4, ph ? [0.15, 0.4, 1] : [1, 0.15, 0.15], 0.34 * pulse * (0.4 + 0.6 * night));
      }
      // 부스트 배기 불꽃
      if (v.boosting) {
        const fl = 0.85 + 0.25 * Math.sin(t * 42 + (v.id || 0));
        const exX = x - fwdx * (hd + 0.06), exZ = z - fwdz * (hd + 0.06);
        const zOff = tp === 'motorcycle' ? 0 : hw * 0.34;
        for (const sg of (tp === 'motorcycle' ? [0] : [-1, 1])) {
          const ox = exX + rvx * sg * zOff, oz = exZ + rvz * sg * zOff;
          const y = tp === 'van' ? 0.55 : 0.33;
          // 파란 심지 + 주황 불꽃 + 끝의 푸른 꼬리
          pushTracer(ox, y, oz, ox - fwdx * (0.7 + fl * 0.6), y + 0.05, oz - fwdz * (0.7 + fl * 0.6), 0.17, [1, 0.62, 0.22], 0.9);
          pushTracer(ox, y, oz, ox - fwdx * (1.6 + fl * 1.2), y + 0.16, oz - fwdz * (1.6 + fl * 1.2), 0.11, [0.35, 0.75, 1.0], 0.75);
          pushGlow(ox - fwdx * 0.15, y, oz - fwdz * 0.15, 0.5 * fl, 0.4 * fl, [1, 0.7, 0.35], 0.95);
          pushGlow(ox - fwdx * 0.6, y + 0.05, oz - fwdz * 0.6, 0.42 * fl, 0.34 * fl, [0.4, 0.8, 1.0], 0.8);
        }
        pushGroundGlow(exX - fwdx * 0.8, 0.07, exZ - fwdz * 0.8, 2.2, [0.3, 0.65, 1.0], 0.4);
      }
    };

    // ---- 관절 인물 그리기 (스켈레톤 + 자세 블렌딩) ----
    const drawPerson = (shirtIdx, x, y, z, h, walkPhase, scaleP, opts) => {
      opts = opts || {};
      const tint = shirtTint(shirtIdx);
      const skin = SKINS[(opts.skin || 0) % SKINS.length];
      const s = scaleP || 1;
      if (opts.far) {
        drawModel('person_far', m4transS(x, y + 0.02, z, -h, s, s, s), tint, skin);
        return;
      }
      const ph = walkPhase || 0;
      const amp = opts.dead ? 0 : animAmp(opts.ref, opts.moving, dt);
      const seed = opts.seed || ((opts.ref && opts.ref.id) || 0) * 0.7;
      let pose = opts.pose;
      if (!pose) pose = opts.dead ? 'dead' : (opts.moving ? (opts.run ? 'run' : 'walk') : 'idle');
      if (opts.cower) pose = 'cower';
      if (opts.swim) pose = 'swim';
      if (opts.drive) pose = 'drive';
      if (opts.dive) pose = 'dive';
      const sw = Math.sin(ph), cw = Math.cos(ph);
      // 자세 기본값
      let hip = 0.96, lean = 0.02, bodyRz = 0, bodyRx = 0, twist = 0;
      let thigh = [0.02, -0.02], knee = [-0.05, -0.05], arm = [0.03, -0.03], elbow = [0.20, 0.20];
      let abduct = [0.07, 0.07], armYaw = [0, 0], headYaw = opts.headYaw || 0, headPitch = opts.headPitch || 0;
      let hipZ = 0, kneeOut = [0.02, 0.02];
      const shiver = opts.cower ? Math.sin(t * 26 + seed) * 0.025 : 0;

      if (pose === 'walk' || pose === 'run') {
        const k = pose === 'run' ? 1.45 : 1;
        thigh = [sw * 0.60 * k * amp, -sw * 0.60 * k * amp];
        knee = [-Math.max(0, -cw) * 1.05 * k * amp - 0.06, -Math.max(0, cw) * 1.05 * k * amp - 0.06];
        arm = [-sw * 0.52 * k * amp, sw * 0.52 * k * amp];
        elbow = [0.34 + Math.max(0, -sw) * 0.55 * k * amp, 0.34 + Math.max(0, sw) * 0.55 * k * amp];
        abduct = [0.10, 0.10];
        hip = 0.96 - Math.abs(sw) * 0.018 * k - (pose === 'run' ? 0.03 : 0);
        lean = (pose === 'run' ? 0.17 : 0.06);
        hipZ = cw * 0.022;
        twist = -sw * 0.10;
        headPitch = (opts.headPitch || 0) - lean * 0.45;
        kneeOut = [0.03, 0.03];
      } else if (pose === 'idle') {
        const br = Math.sin(t * 1.6 + seed) * 0.02;
        arm = [0.06 + br, -0.06 - br];
        elbow = [0.20 + br, 0.20 - br];
        abduct = [0.10, 0.10];
        hip = 0.96 + Math.sin(t * 1.6 + seed) * 0.004;
        lean = 0.03;
        thigh = [0.02, -0.04]; knee = [-0.06, -0.02];
        if (opts.gun) {
          // 양손 사격 자세: 팔꿈치를 굽히고 총을 정면에 모은다
          arm = [0.62, 0.70]; elbow = [0.92, 0.84]; armYaw = [0.30, -0.02];
          abduct = [0.12, 0.30]; twist = 0.10; headPitch = 0.02;
        }
        if (opts.phone) {
          arm = [0.55, 0.34]; elbow = [1.55, 0.55]; armYaw = [-0.5, 0]; abduct = [0.10, 0.16];
          headPitch = 0.34;
        }
      } else if (pose === 'talk') {
        const g1 = Math.sin(t * 3.1 + seed), g2 = Math.sin(t * 2.3 + seed * 1.7);
        arm = [0.75 + g1 * 0.28, 0.45 + g2 * 0.18];
        elbow = [1.15 + g2 * 0.35, 0.85 + g1 * 0.22];
        armYaw = [0.30, 0.18]; abduct = [0.12, 0.12];
        lean = 0.05; headPitch = 0.04 + Math.sin(t * 2.2 + seed) * 0.08;
        headYaw = opts.headYaw || 0;
        thigh = [0.02, -0.05]; knee = [-0.05, -0.03];
      } else if (pose === 'sit') {
        hip = opts.seatY || 0.50; thigh = [1.45, 1.42]; knee = [-1.42, -1.38];
        lean = -0.06; arm = [0.30, 0.26]; elbow = [0.62, 0.58]; abduct = [0.12, 0.12];
        kneeOut = [0.10, 0.10];
        headPitch = (opts.headPitch || 0);
      } else if (pose === 'bench') {
        // 벤치프레스: 누워서 바를 미는 자세
        hip = 0.56; bodyRz = -1.52; thigh = [0.55, 0.5]; knee = [-1.05, -1.0];
        arm = [1.35 + Math.sin(t * 3 + seed) * 0.55, 1.35 + Math.sin(t * 3 + seed) * 0.55];
        elbow = [0.75, 0.75]; abduct = [0.22, 0.22]; headPitch = -0.2;
      } else if (pose === 'punch') {
        hip = 0.92; lean = 0.10; twist = Math.sin(t * 7 + seed) * 0.18;
        thigh = [0.35, -0.3]; knee = [-0.5, -0.35];
        arm = [0.85 + Math.sin(t * 8 + seed) * 0.45, 0.7 + Math.cos(t * 8 + seed) * 0.45];
        elbow = [1.25, 1.2]; armYaw = [0.25, 0.15]; abduct = [0.14, 0.14];
      } else if (pose === 'lift') {
        hip = 0.52; lean = 0.65; thigh = [1.05, 1.0]; knee = [-1.85, -1.8];
        arm = [1.05, 1.0]; elbow = [0.35, 0.3]; abduct = [0.18, 0.18]; headPitch = -0.25;
      } else if (pose === 'cover') {
        hip = 0.60; thigh = [1.18, 0.70]; knee = [-1.62, -1.12];
        lean = 0.30; arm = [1.32, 1.26]; elbow = [0.38, 0.44]; abduct = [0.14, 0.26];
        armYaw = [0.24, -0.06]; headPitch = -0.06; kneeOut = [0.12, 0.12];
      } else if (pose === 'cower') {
        hip = 0.56; thigh = [1.30, 1.26]; knee = [-1.95, -1.90];
        lean = 0.52; arm = [2.35, 2.30]; elbow = [2.05, 2.00]; abduct = [0.30, 0.30];
        headPitch = 0.42; twist = shiver; kneeOut = [0.16, 0.16];
      } else if (pose === 'swim') {
        bodyRz = -1.42; hip = 0.44;
        const stroke = Math.sin(t * 3.2 + seed);
        arm = [2.55 + stroke * 0.9, 2.55 - stroke * 0.9];
        elbow = [0.25 + Math.max(0, stroke) * 0.5, 0.25 + Math.max(0, -stroke) * 0.5];
        abduct = [0.16, 0.16]; lean = 0.10;
        thigh = [Math.sin(t * 5.5 + seed) * 0.28, -Math.sin(t * 5.5 + seed) * 0.28];
        knee = [-0.18, -0.18];
        headPitch = -0.55;
      } else if (pose === 'dive') {
        hip = 0.66; bodyRx = (opts.dive || 1) * 0.55; bodyRz = -0.35;
        thigh = [0.85, 0.55]; knee = [-1.25, -0.85];
        arm = [1.75, 1.35]; elbow = [0.45, 0.30]; abduct = [0.5, 0.35];
        lean = 0.25; headPitch = 0.1;
      } else if (pose === 'drive') {
        hip = 0.56; thigh = [1.38, 1.34]; knee = [-1.30, -1.26];
        lean = 0.12; arm = [1.12, 1.08]; elbow = [0.62, 0.66]; abduct = [0.16, 0.16];
        armYaw = [0.16, -0.16]; kneeOut = [0.12, 0.12];
      } else if (pose === 'dead') {
        hip = 0.20; bodyRz = -1.48; bodyRx = (opts.fallSide || 1) * 0.18;
        thigh = [0.18, -0.12]; knee = [-0.30, -0.10];
        arm = [0.9, 0.35]; elbow = [0.35, 0.55]; abduct = [0.55, 0.30];
        lean = -0.05; headPitch = -0.15; headYaw = 0.4;
      }

      // 루트: 발밑 → 골반(회전 피벗)
      const base0 = m4transS(x, y, z, -h, s, s, s);
      const root = m4part(base0, 0, hip, 0, bodyRx, 0, bodyRz);
      // 골반
      drawModel('p_hips', root, tint, skin);
      // 몸통 (허리 피벗에서 앞뒤 기울기 + 비틀기)
      const torsoM = m4part(root, 0, 0, hipZ * 0.4, 0, twist, -lean);
      drawModel('p_torso', torsoM, tint, skin);
      if (opts.gear) drawModel(opts.gear, torsoM, tint, skin);
      // 머리 (목 밑동에서 고개 돌리기/끄덕임)
      const headM = m4part(torsoM, 0.004, 0.545, 0, 0, headYaw, -headPitch);
      drawModel('p_head', headM, tint, skin);
      if (opts.headGear) drawModel(opts.headGear, headM, tint, skin);
      if (opts.umbrella) drawModel('umbrella', m4part(headM, 0.04, 0.30, 0, 0, 0, 0.06, 1), UMB_COLORS[(opts.skin || 0) % UMB_COLORS.length], skin);
      if (opts.hat) {
        const HC = [[0.2, 0.9, 1], [1, 0.3, 0.65], [1, 0.82, 0.28]];
        drawModel('cap', m4part(headM, 0.004, 0.222, 0, 0, 0, 0, 1), HC[(opts.hat - 1) % HC.length], skin);
      }
      // ---- 다리 ----
      for (let i = 0; i < 2; i++) {
        const sg = i === 0 ? -1 : 1;
        const zz = sg * (0.105 + kneeOut[i] * 0.15);
        const th = thigh[i], kn = knee[i];
        const kp = rotXY(th, 0, -0.445);
        const shinM = m4part(root, kp[0], kp[1], zz, 0, 0, th + kn);
        drawModel('p_thigh', m4part(root, 0, 0, zz, 0, 0, th), tint, skin);
        drawModel('p_shin', shinM, tint, skin);
      }
      // ---- 팔 ----
      for (let i = 0; i < 2; i++) {
        const sg = i === 0 ? -1 : 1;
        const shx = -sg * 0.012, shz = sg * 0.183;
        const ua = arm[i], fa = elbow[i];
        const ep = rotXY(ua, 0, -0.295);
        const uarmM = m4part(torsoM, shx, 0.445, shz, -sg * abduct[i], armYaw[i], ua);
        const farmM = m4part(torsoM, shx + ep[0], 0.445 + ep[1], shz, -sg * abduct[i], armYaw[i], ua + fa);
        drawModel('p_uarm', uarmM, tint, skin);
        drawModel('p_farm', farmM, tint, skin);
        // 총기 (오른손)
        if (opts.gun && i === 1) {
          drawModel('gun', m4part(farmM, 0.02, -0.30, 0, 0, 0.0, 1.05), [0.16, 0.17, 0.2], skin);
        }
      }
      if (opts.name) pushLabel(opts.name, x, y + 2.05, z);
    };

    const G2 = VC6.G;
    const camTx = ct.x, camTz = ct.z;
    const NEAR2 = 28 * 28; // 이 거리 안쪽만 관절 인물로 자세히

    // 플레이어
    const p = G2.player;
    if (p) {
      if (p.inCar) {
        if (p.inCar.dead) drawVehicle(p.inCar, p.inCar.x, p.inCar.z, p.inCar.h, [0.1, 0.09, 0.09]);
        else drawVehicle(p.inCar, p.inCar.x, p.inCar.z, p.inCar.h);
        const pT = VTYPES[p.inCar.type];
        if (!p.inCar.dead && (pT.water || pT.air)) {
          const v = p.inCar;
          const ox = pT.air ? Math.cos(v.h) * 0.5 : 0, oz = pT.air ? Math.sin(v.h) * 0.5 : 0;
          const sh = (p.clothes && p.clothes.shirt != null) ? p.clothes.shirt : 98;
          drawPerson(sh, v.x + ox, (v.y || 0) + (pT.air ? 0.10 : 0.30), v.z + oz, v.h, 0, 1, { ref: p, moving: false, skin: 0, gun: false, drive: true, hat: (p.clothes && p.clothes.style) || 0 });
        }
        if (p.inCar.type === 'heli') {
          p.inCar.rotor = ((p.inCar.rotor || 0) + (dt || 0.016) * (26 + Math.abs(p.inCar.airspeed || 0) * 1.6)) % (Math.PI * 2);
          drawModel('heli_rotor', m4trans(p.inCar.x, (p.inCar.y || 0) + 1.4, p.inCar.z, p.inCar.rotor), [0.28, 0.3, 0.34]);
        }
      } else if (!p.dead && !p.hidden) {
        const w = VC6.WEAPONS[p.weapon];
        const shirtIdx = (p.clothes && p.clothes.shirt != null) ? p.clothes.shirt : 98;
        drawPerson(shirtIdx === 98 ? 98 : shirtIdx, p.x, p.y, p.z, p.h, p.walkPhase, 1, {
          gun: !!(w && !w.melee) && !p.swim, ref: p, moving: !!p.moving, skin: 0, gear: null, pose: p.poseDebug,
          hat: (p.clothes && p.clothes.style) || 0, swim: !!p.swim, run: !!p.sprintAnim,
          headYaw: p.headYaw || 0, headPitch: p.headPitch || 0
        });
        // 수영 중 파문
        if (p.swim) {
          for (let k = 0; k < 2; k++) {
            const rr = 0.8 + ((t * 0.8 + k * 1.6) % 2) * 1.1;
            pushGroundGlow(p.x, 0.05, p.z, rr, [0.75, 0.92, 1], 0.28 * (1 - (rr - 0.8) / 2.2));
          }
        }
      }
    }
    // 차량들
    for (const v of G2.vehicles) {
      if (v.dead) {
        // 잔해: 검게 타버린 차체 (바퀴 없이) + 불티
        const o = dynOff[v.type]; if (o) drawModel(v.type, m4trans(v.x, 0, v.z, -v.h), [0.1, 0.09, 0.09]);
        if (Math.random() < 0.5) pushGlow(v.x + U.rand(-0.5, 0.5), 1.2, v.z + U.rand(-0.5, 0.5), 1.6, 1.6, [1, 0.45, 0.12], 0.55);
        continue;
      }
      if (v === (p && p.inCar)) continue;
      if (!inView(v.x, v.z, 150)) continue;
      const parked = !v.ai && !v.driver && !v.controlled && !v.boosting;
      if (parked) {
        // 주차 차량은 라이트/언더글로우 없이 조용히
        const T = VTYPES[v.type];
        const base = m4trans(v.x, v.y || 0, v.z, -v.h);
        drawModel(v.type, base, v.color || [1, 1, 1]);
        const wc = WHEEL_CFG[v.type];
        if (wc) for (const w of wc) { const s = w.r / 0.36; drawModel('wheel', xform(base, w.x, w.r, w.z, 0, 0, s, s, s * (w.wm || 1)), v.color); }
      } else {
        drawVehicle(v, v.x, v.z, v.h);
      }
      // 경비행기 프로펠러
      if (v.type === 'plane') {
        const px2 = v.x + Math.cos(v.h) * 3.72, pz2 = v.z + Math.sin(v.h) * 3.72;
        const base2 = m4transS(px2, (v.y || 0) + 0.30, pz2, -v.h, 1, 1, 1);
        if (v.controlled || (v.ai && v.ai.kind === 'chase')) drawModel('prop', m4part(base2, 0, 0, 0, v.rotor || 0, 0, 0, 1), [0.3, 0.3, 0.34]);
        else drawModel('prop', m4part(base2, 0, 0, 0, 0.4, 0, 0, 1), [0.3, 0.3, 0.34]);
      }
      // 헬기 로터 (플레이어/주차 모두)
      if (v.type === 'heli') {
        v.rotor = ((v.rotor || 0) + (dt || 0.016) * (14 + Math.abs(v.airspeed || 0) * 1.6 + (v.controlled || (v.ai && v.type === 'heli') ? 10 : 0))) % (Math.PI * 2);
        drawModel('heli_rotor', m4trans(v.x, (v.y || 0) + 1.4, v.z, v.rotor), [0.28, 0.3, 0.34]);
      }
      // 오토바이 운전자
      if (v.type === 'motorcycle' && v.driver && v.driver.alive) {
        const drv = v.driver;
        const near = (v.x - camTx) * (v.x - camTx) + (v.z - camTz) * (v.z - camTz) < NEAR2;
        drawPerson(drv.shirt, v.x, 0.06, v.z, v.h, 0, 1, { gun: false, ref: drv, moving: false, skin: drv.skin || 0, far: !near, drive: true, lean: -0.18, gear: drv.shirt === -3 ? 'gear_cop' : null });
      }
    }
    // 원격 플레이어
    if (G2.remote) for (const r of G2.remote) {
      if (r.car) {
        const fake = { id: r.id * 7, type: r.car, color: r.carC, siren: false, x: r.x, z: r.z, h: r.h, vx: 0, vz: 0, y: r.y || 0 };
        drawVehicle(fake, r.x, r.z, r.h, r.carC, r.car);
        pushLabel(r.name, r.x, r.car === 'van' ? 3.2 : 2.2, r.z);
      } else {
        const near = (r.x - camTx) * (r.x - camTx) + (r.z - camTz) * (r.z - camTz) < NEAR2;
        drawPerson(98, r.x, 0, r.z, r.h, r.walkPhase, 1, { gun: false, ref: r, moving: !!r.moving, far: !near, name: r.name, skin: 0, run: !!r.run, swim: !!r.swim });
      }
    }
    // 사람들
    for (const q of G2.people) {
      if (q.kind === 'driver') continue;
      if (!q.alive) {
        if (q.deadT > 0.05 && inView(q.x, q.z, 90)) {
          const near = (q.x - camTx) * (q.x - camTx) + (q.z - camTz) * (q.z - camTz) < NEAR2;
          let gear = null;
          if (q.kind === 'cop') gear = 'gear_cop';
          else if (q.kind === 'gang') gear = q.role === 'boss' ? 'gear_boss' : (q.role === 'guard' ? 'gear_guard' : 'gear_gang');
          drawPerson(q.shirt, q.x, 0, q.z, q.h, 0, 1, { dead: true, gear: near ? gear : null, far: !near, skin: q.skin || 0, gun: false, fallSide: q.fallSide || 1 });
        }
        continue;
      }
      if (!inView(q.x, q.z, 120)) continue;
      const near = (q.x - camTx) * (q.x - camTx) + (q.z - camTz) * (q.z - camTz) < NEAR2;
      let gear = null, headGear = null, gun = false;
      if (q.kind === 'cop') { gear = 'gear_cop'; headGear = 'head_cop'; gun = q.state === 'chase' || q.aggroT > 0; }
      else if (q.kind === 'gang') {
        gun = q.aggroT > 0;
        gear = q.role === 'boss' ? 'gear_boss' : (q.role === 'guard' ? 'gear_guard' : 'gear_gang');
        headGear = q.role === 'guard' ? 'head_helmet' : 'head_band';
      }
      drawPerson(q.shirt, q.x, q.y || 0, q.z, q.h, q.walkPhase, q.kind === 'gang' && q.role === 'boss' ? 1.06 : 1, {
        gun, gear: near ? gear : null, headGear: near ? headGear : null, ref: q, moving: !!q.moving, far: !near, skin: q.skin || 0,
        pose: q.pose, cower: q.cowering, dive: q.diveDir, swim: q.swimming, run: q.running, umbrella: q.umbrella && !q.panicT,
        headYaw: q.lookYaw || 0, headPitch: q.lookPitch || 0, seatY: q.seatY, seed: q.id * 0.6
      });
    }

    // ---- 건물 실내 NPC (점원 · 댄서 · 관중 · 서장 …) ----
    if (VC6.Interior && VC6.Interior.drawNpcs) {
      try { VC6.Interior.drawNpcs(drawPerson); } catch (e) { console.error('interior npc:', e); }
    }

    // ---- 샌드박스 거리 소품 (소화전·가로등·신호등·벤치·울타리·주유기·ATM) ----
    const SBcur = VC6.Sandbox;
    if (SBcur && SBcur.props) {
      for (const pr of SBcur.props) {
        if (!inView(pr.x, pr.z, 95)) continue;
        const py = pr.y || 0;
        let m;
        if (pr.kind === 'palm') {
          // 야자수: 원점 모델을 회전·높이 스케일해서 배치. 쓰러지면 넘어뜨린다
          const sc = (pr.phH || 7.5) / 8.2;
          if (pr.down) {
            const tilt = (pr.tilt || 0) * 1.5;
            m = m4car(pr.x, 0.05, pr.z, (pr.ph || 0), -tilt, 0);
            m = xform(m, 0, 0, 0, 0, 0, sc, sc, sc);
          } else {
            m = m4trans(pr.x, py, pr.z, -(pr.ph || 0));
            m = xform(m, 0, 0, 0, 0, 0, sc, sc, sc);
          }
          drawModel('palm', m);
          continue;
        }
        if (pr.down) {
          if (pr.kind === 'atm') continue;
          const tilt = (pr.tilt || 0) * (pr.kind === 'bench' || pr.kind === 'fence' ? 1.45 : 1.5);
          m = m4car(pr.x, py + 0.06, pr.z, pr.yaw || 0, -tilt, pr.kind === 'bench' ? 0.25 : 0);
        } else {
          m = m4trans(pr.x, py, pr.z, -(pr.yaw || 0));
        }
        if (pr.kind === 'lamp') {
          const hs = pr.hs || 1;
          if (hs !== 1) m = xform(m, 0, 0, 0, 0, 0, 1, hs, 1);
        }
        if (pr.kind === 'palm') m = xform(m, 0, 0, 0, 0, 0, (pr.phH || 7.5) / 8.2, (pr.phH || 7.5) / 8.2, (pr.phH || 7.5) / 8.2);
        drawModel(pr.kind, m);
        // 쓰러진 소화전/주유기에서 피어오르는 연기
        if (pr.down && (pr.kind === 'pump' || pr.kind === 'hydrant') && Math.random() < 0.25) {
          pushGlow(pr.x + U.rand(-0.4, 0.4), 0.5 + Math.random() * 0.6, pr.z + U.rand(-0.4, 0.4), 0.9, 0.9, pr.kind === 'pump' ? [0.35, 0.32, 0.3] : [0.7, 0.85, 0.95], 0.18);
        }
      }
    }

    // ---- 소화전 물기둥 (가로등/소화전 파손 연출) ----
    if (SBcur && SBcur.geyserList) {
      for (const g2 of SBcur.geyserList()) {
        if (!inView(g2.x, g2.z, 90)) continue;
        const k2 = Math.min(1, (g2.geyser || 0) / 3);
        const hh = 5.4 + Math.sin(t * 6 + g2.seed) * 0.7;
        const flick = 0.8 + 0.2 * Math.sin(t * 22 + g2.seed * 3);
        pushBeam(g2.x, 0.3, 0.3 + hh, g2.z, 0.42 * k2 * flick, [0.66, 0.88, 1], 0.5 * k2);
        pushBeam(g2.x, 0.3, 0.3 + hh * 0.7, g2.z, 0.7 * k2, [0.4, 0.66, 0.86], 0.28 * k2);
        for (let k = 0; k < 5; k++) {
          const yy = 0.6 + ((t * 5 + k * 1.4 + g2.seed) % 1) * hh;
          pushGlow(g2.x + Math.sin(t * 3 + k) * 0.35 * (yy / hh), yy, g2.z + Math.cos(t * 2.6 + k) * 0.35 * (yy / hh), 0.55, 0.55, [0.8, 0.94, 1], 0.35 * k2);
        }
        pushGlow(g2.x, 0.3 + hh, g2.z, 1.3, 1.0, [0.85, 0.96, 1], 0.5 * k2);
        pushGroundGlow(g2.x, 0.06, g2.z, 3.4, [0.4, 0.62, 0.78], 0.3 * k2);
      }
    }

    // ---- 경찰 헬기 (수배 ★5) ----
    const heli = G2.heli;
    if (heli) {
      const hm = m4trans(heli.x, heli.y, heli.z, -heli.ang);
      drawModel('heli', hm, [0.92, 0.94, 1]);
      drawModel('heli_rotor', m4trans(heli.x, heli.y + 1.35, heli.z, heli.rotor), [0.3, 0.3, 0.34]);
      // 꼬리 회전날 (고속 회전 — 얇은 판 두장 교차)
      pushTracer(heli.x - 4.6 * Math.cos(heli.ang), heli.y + 0.8, heli.z - 4.6 * Math.sin(heli.ang),
        heli.x - 4.6 * Math.cos(heli.ang), heli.y + 1.5, heli.z - 4.6 * Math.sin(heli.ang), 0.12, [0.35, 0.35, 0.4], 0.7);
      // 사이렌
      const ph2 = Math.floor(t * 7) % 2;
      pushGlow(heli.x + 1.0 * Math.cos(heli.ang), heli.y + 1.08, heli.z + 1.0 * Math.sin(heli.ang), 1.3, 1.0, ph2 ? [1, 0.2, 0.2] : [0.2, 0.4, 1], 0.85);
      // 탐조등 → 플레이어
      const lx = G2.player ? (G2.player.inCar ? G2.player.inCar.x : G2.player.x) : heli.x;
      const lz = G2.player ? (G2.player.inCar ? G2.player.inCar.z : G2.player.z) : heli.z;
      const bm = heli.beam || 0.6;
      pushSearchBeam(heli.x + Math.cos(heli.ang) * 1.4, heli.y + 0.3, heli.z + Math.sin(heli.ang) * 1.4, lx, 0.2, lz, 0.5, 5.5, [0.92, 0.96, 1], 0.20 * bm);
      pushGroundGlow(lx, 0.12, lz, 7.5, [0.85, 0.92, 1], 0.28 * bm);
      pushGlow(heli.x + Math.cos(heli.ang) * 1.7, heli.y + 0.4, heli.z + Math.sin(heli.ang) * 1.7, 0.7, 0.6, [1, 0.98, 0.9], 0.95);
    }

    // ---- 관람차 (회전) ----
    if (City.ferris && inView(City.ferris.x, City.ferris.z, 200)) {
      const F = City.ferris, R = F.r;
      const ang = t * 0.16;
      const wheelBase = m4trans(F.x, F.y, F.z, 0);
      drawModel('ferris', xform(wheelBase, 0, 0, 0, Math.PI / 2, ang), [1, 1, 1]);
      const gonCols = [[1, 0.3, 0.65], [0.2, 0.85, 1.0], [1, 0.82, 0.3], [0.5, 1.0, 0.55], [0.7, 0.45, 1.0]];
      for (let k = 0; k < 12; k++) {
        const a = ang + (k / 12) * Math.PI * 2;
        const ly = Math.sin(a) * R, lx = Math.cos(a) * R;
        // 로컬 x → 월드 -z (Ry(π/2)), 로컬 z → 월드 x
        const wx = F.x, wy = F.y + ly, wz = F.z - lx;
        const gc = gonCols[k % gonCols.length];
        const gm = m4trans(wx, wy, wz, 0);
        drawModel('gondola', gm, gc);
        pushGlow(wx, wy - 1.3, wz, 1.0, 0.8, gc, 0.55 * glowU);
      }
      // 림 네온 점등
      for (let k = 0; k < 24; k++) {
        const a = ang + (k / 24) * Math.PI * 2;
        const wx = F.x, wy = F.y + Math.sin(a) * R, wz = F.z - Math.cos(a) * R;
        pushGlow(wx, wy, wz, 0.55, 0.55, k % 2 ? [1, 0.35, 0.7] : [0.2, 0.85, 1], 0.5 * glowU);
      }
      pushGlow(F.x, F.y, F.z, 4.5, 4.5, [1, 0.45, 0.75], 0.25 * glowU);
    }

    // ---- 날아다니는 파편 조각 (콘크리트·벽돌·유리) 3D 박스 패스 ----
    if (G2.fx.length) {
      for (const f of G2.fx) {
        if (f.kind !== 'debris' || f.ring) continue;
        if (!inView(f.x, f.z, 140)) continue;
        const age = f.max - f.life;
        const rot = age * (f.spin || 6);
        const sc = Math.max(0.05, f.size || 0.2) * 1.9;
        const m = m4part(m4trans(f.x, f.y, f.z, 0), 0, 0, 0, f.rx || 0.4, rot, f.rz || 0.3, sc);
        drawModel('debris', m, f.color || [0.6, 0.58, 0.56]);
      }
    }

    // 픽업
    for (const k of G2.pickups) {
      const pc = k.color || (k.kind === 'health' ? [0.4, 1, 0.55] : k.kind === 'armor' ? [0.45, 0.72, 1] : k.kind === 'ammo' ? [1, 0.86, 0.35] : [0.3, 1, 0.5]);
      pushGroundGlow(k.x, 0.09, k.z, 1.1, pc, 0.55 + 0.2 * Math.sin(k.phase * 2));
      pushBeam(k.x, 0, 1.2, k.z, 0.28, pc, 0.8);
      pushGlow(k.x, 0.75 + Math.sin(k.phase) * 0.15, k.z, 0.4, 0.4, pc, 0.95);
    }
    // 보급품 상자 (체력/방탄복/탄약)
    for (const s of G2.supplies || []) {
      if (s.cd > 0) continue;
      if (!inView(s.x, s.z, 120)) continue;
      const sc = s.kind === 'health' ? [0.35, 1, 0.5] : s.kind === 'armor' ? [0.4, 0.65, 1] : [1, 0.85, 0.3];
      pushGroundGlow(s.x, 0.1, s.z, 1.6, sc, 0.5 + 0.18 * Math.sin(s.phase * 2));
      pushBeam(s.x, 0, 2.2, s.z, 0.22, sc, 0.55);
      pushGlow(s.x, 0.55 + Math.sin(s.phase) * 0.1, s.z, 0.5, 0.5, sc, 0.9);
    }
    // 화염지대 (화염병)
    for (const fr of G2.fires || []) {
      if (!inView(fr.x, fr.z, 140)) continue;
      const kk = Math.min(1, fr.life / 2.5);
      const flick = 0.85 + 0.15 * Math.sin(t * 11 + fr.seed);
      pushGroundGlow(fr.x, 0.11, fr.z, fr.r * 1.1, [1, 0.38, 0.1], 0.34 * kk * flick);
      pushGroundGlow(fr.x, 0.13, fr.z, fr.r * 0.5, [1, 0.68, 0.26], 0.3 * kk);
      // 불꽃 다발: 낮게 타오르는 작은 불꽃 여러 개 + 가끔 큰 불티
      for (let i = 0; i < 9; i++) {
        const a = fr.seed + i * 1.7 + t * (1.6 + (i % 3) * 0.5);
        const rr = fr.r * (0.15 + 0.62 * ((i * 37) % 10) / 10);
        const fx2 = fr.x + Math.cos(a) * rr, fz2 = fr.z + Math.sin(a) * rr;
        const hh = 0.5 + 0.5 * Math.sin(t * (7 + i % 4) + i * 2.1);
        const hgt = 0.22 + hh * (0.65 + (i % 3) * 0.3);
        pushGlow(fx2, hgt, fz2, 0.3 + hh * 0.12, 0.62 + hh * 0.55, [1, 0.48 + hh * 0.2, 0.12], 0.5 * kk);
        if (i % 3 === 0) pushGlow(fx2, hgt + 0.62, fz2, 0.2, 0.5, [1, 0.76, 0.34], 0.34 * kk);
      }
      // 검은 연기 기둥
      for (let i = 0; i < 3; i++) {
        const a = fr.seed * 2 + i * 2.1 + t * 0.9;
        pushGlow(fr.x + Math.cos(a) * fr.r * 0.35, 1.5 + i * 0.5, fr.z + Math.sin(a) * fr.r * 0.35,
          1.3 + i * 0.5, 1.6 + i * 0.7, [0.24, 0.21, 0.22], 0.22 * kk);
      }
    }
    // 투사체 (수류탄 / 화염병)
    for (const pr of G2.projectiles || []) {
      if (!inView(pr.x, pr.z, 140)) continue;
      if (pr.kind === 'molotov') {
        pushGlow(pr.x, pr.y, pr.z, 0.6, 0.6, [1, 0.6, 0.2], 0.95);
        pushTracer(pr.x, pr.y, pr.z, pr.x - pr.vx * 0.05, pr.y - pr.vy * 0.05, pr.z - pr.vz * 0.05, 0.28, [1, 0.5, 0.15], 0.8);
      } else {
        pushGlow(pr.x, pr.y, pr.z, 0.38, 0.38, [0.65, 0.78, 0.5], 0.9);
        const blink = Math.sin(t * 20) > 0 ? 1 : 0.2;
        pushGlow(pr.x, pr.y + 0.12, pr.z, 0.24 * blink, 0.24 * blink, [1, 0.25, 0.2], 0.95);
      }
    }
    // GPS 경로 점멸선
    if (G2.route && G2.route.length > 1) {
      let acc = 0;
      for (let i = 0; i < G2.route.length - 1; i++) {
        const a0 = G2.route[i], a1 = G2.route[i + 1];
        const dx = a1.x - a0.x, dz = a1.z - a0.z, len = Math.hypot(dx, dz);
        if (len < 0.01) continue;
        const ux = dx / len, uz = dz / len;
        for (let d = acc % 9; d < len; d += 9) {
          const gx = a0.x + ux * d, gz = a0.z + uz * d;
          if (!inView(gx, gz, 130)) continue;
          const pulse = 0.34 + 0.18 * Math.sin(t * 3.4 - (d + i * 9) * 0.06);
          pushGroundGlow(gx, 0.088, gz, 3.1, [0.22, 0.85, 1], pulse);
        }
        acc += len;
      }
    }

    // ---- 샌드박스 시설 실내 조명 ----
    if (SBcur && SBcur.structures) for (const s of SBcur.structures) {
      if (!inView((s.x0 + s.x1) / 2 || s.x || 0, (s.z0 + s.z1) / 2 || s.z || 0, 120)) continue;
      if (s.kind === 'spray') {
        const cxm = (s.x0 + s.x1) / 2;
        pushGroundGlow(-55, 0.09, 110.5, 9, [1, 0.9, 0.7], 0.14 + 0.2 * night);
        pushGlow(cxm, s.h - 0.25, (s.z0 + s.z1) / 2, 5.6, 1.4, [1, 0.94, 0.8], 0.5);
        pushGlow(cxm, s.h - 0.3, s.z0 + 3.2, 4.0, 1.0, [1, 0.9, 0.72], 0.4);
        pushGroundGlow(cxm, 0.08, (s.z0 + s.z1) / 2, 5.2, [1, 0.92, 0.8], 0.3);
        pushGlow(cxm, 1.6, s.z1 - 0.5, 3.0, 1.4, s.accent, 0.22 * glowU);
      } else if (s.kind === 'safe') {
        const cxm = (s.x0 + s.x1) / 2, czm = (s.z0 + s.z1) / 2;
        pushGlow(cxm, s.h - 0.3, czm, 6.2, 1.6, [1, 0.93, 0.76], 0.55);
        pushGlow(cxm - 1.4, 1.9, s.z0 + 1.8, 3.2, 1.4, [1, 0.9, 0.72], 0.35);
        pushGlow(cxm + 1.6, 1.2, czm + 1.2, 3.0, 1.2, [1, 0.88, 0.7], 0.28);
        pushGroundGlow(cxm, 0.07, czm, 4.6, [1, 0.88, 0.66], 0.32);
      } else if (s.kind === 'store') {
        pushGlow(-50, 2.7, 98.6, 4.6, 1.5, [1, 0.92, 0.72], 0.34);
        pushGroundGlow(-50, 0.06, 98.9, 4.2, [1, 0.9, 0.66], 0.24);
      } else if (s.kind === 'gas') {
        pushGlow((s.x0 + s.x1) / 2, s.h - 0.8, (s.z0 + s.z1) / 2, 9, 1.6, [1, 0.97, 0.9], 0.30);
        pushGroundGlow((s.x0 + s.x1) / 2, 0.08, (s.z0 + s.z1) / 2, 8, [1, 0.95, 0.86], 0.22);
      }
    }
    // ---- 정적 발광/글로우 (거리 컷) ----
    // 헬리패드 착륙 유도등 (노란 링 점멸)
    if (SBcur && SBcur.structures) for (const s of SBcur.structures) {
      if (s.kind !== 'helipad' || !inView(s.x, s.z, 140)) continue;
      const y0 = (s.y || 0);
      pushGroundGlow(s.x, y0 + 0.1, s.z, (s.r || 5) * 1.15, [1, 0.88, 0.25], 0.22 + 0.1 * Math.sin(t * 2.4));
      for (let k = 0; k < 8; k++) {
        const a = (k / 8) * Math.PI * 2 + t * 0.2;
        const bl = 0.4 + 0.6 * (Math.sin(t * 5 + k) > 0 ? 1 : 0.2);
        pushGlow(s.x + Math.cos(a) * (s.r || 5), y0 + 0.22, s.z + Math.sin(a) * (s.r || 5), 0.42, 0.3, [1, 0.8, 0.3], 0.7 * bl);
      }
    }
    // 가로등: 등구 글로우 + 아래로 퍼지는 빛기둥 + 바닥 웅덩이
    if (City.lamps) for (const lp of City.lamps) {
      if (!inView(lp.x, lp.z, 115)) continue;
      const alive = !(lp.prop && lp.prop.down);
      const k2 = alive ? 1 : 0.1;
      const by0 = (lp.deck ? City.PIER.deckY : 0);
      const ly = alive ? lp.by : by0 + 0.35;
      pushGlow(alive ? lp.bx : lp.x + 0.6, ly, alive ? lp.bz : lp.z, 0.95, 0.95, [1, 0.88, 0.62], (0.3 + 0.72 * night) * k2);
      if (alive) {
        pushLightCone(lp.bx, lp.by - 0.05, by0 + 0.05, lp.bz, 0.32, 4.4, [1, 0.82, 0.55], 0.5 * (0.25 + 0.75 * night), 0.04);
        pushGroundGlow(lp.bx, by0 + 0.08, lp.bz, 8.0, [1, 0.8, 0.5], 0.26 * (0.35 + 0.65 * night));
      }
    }
    // 교통 신호등
    if (City.signalPosts) for (const sp of City.signalPosts) {
      if (!inView(sp.x, sp.z, 95)) continue;
      const st = City.signalState(sp.ix, sp.iz, sp.axis, t);
      const col = st === 'g' ? [0.2, 1, 0.45] : st === 'y' ? [1, 0.85, 0.2] : [1, 0.18, 0.18];
      const off = sp.prop && sp.prop.down;
      const yy = st === 'g' ? 4.95 : st === 'y' ? 5.35 : 5.75;
      pushGlow(sp.x, off ? 0.5 : yy, sp.z, 0.6, 0.6, col, off ? 0.12 : 0.95);
      if (!off) pushGroundGlow(sp.x, 0.08, sp.z, 1.8, col, 0.22);
    }
    // 건물 네온/창문 빛무리 + 타워 비콘 + 탐조등
    if (City.buildings) for (const b of City.buildings) {
      const cx = (b.x0 + b.x1) / 2, cz = (b.z0 + b.z1) / 2;
      if (!inView(cx, cz, 200)) continue;
      if (b.artDeco || b.kind === 'club' || b.kind === 'police' || b.kind === 'hotel') {
        const a = b.accent;
        pushGlow(b.x1 + 1.2, b.h * 0.55, cz, 5.5, b.h * 0.5, a, 0.16 * glowU);
        pushGlow(b.x0 - 1.2, b.h * 0.55, cz, 5.5, b.h * 0.5, a, 0.16 * glowU);
        pushGlow(cx, b.h * 0.55, b.z0 - 1.2, 5.5, b.h * 0.5, a, 0.14 * glowU);
        pushGlow(cx, b.h * 0.55, b.z1 + 1.2, 5.5, b.h * 0.5, a, 0.14 * glowU);
        // 로비 마퀴 빛
        pushGlow(cx, 3.2, b.z1 + 1.4, 4.2, 1.0, a, 0.28 * glowU);
        pushGlow(cx, 3.2, b.z0 - 1.4, 4.2, 1.0, a, 0.28 * glowU);
        pushGroundGlow(cx, 0.075, b.z1 + 2.6, 5.0, a, 0.20 * (0.3 + 0.7 * night));
        pushGroundGlow(cx, 0.075, b.z0 - 2.6, 5.0, a, 0.20 * (0.3 + 0.7 * night));
      }
      if (b.kind === 'tower') {
        const tiers = b.tiers || [];
        const top = tiers.length ? tiers[tiers.length - 1].y1 : b.h;
        const blink = Math.sin(t * 2.6 + cx * 0.7) > 0.2 ? 1 : 0.25;
        pushGlow(cx, top + 8.6, cz, 1.5 * blink, 1.5 * blink, [1, 0.18, 0.15], 0.85 * (0.4 + 0.6 * night));
        pushGlow(cx, top + 1.5, cz, 8, 5, b.accent, 0.14 * glowU);
      }
    }
    // 야간 탐조등 (다운타운 타워 & 클럽)
    if (night > 0.3) {
      const beams = [
        { x: 31, y: 13.5, z: 52, ph: 0, c: [1, 0.4, 0.78] },
        { x: -130, y: 99, z: -70, ph: 1.7, c: [0.5, 0.8, 1.0] },
        { x: -50, y: 82, z: -50, ph: 3.1, c: [0.85, 0.65, 1.0] },
        { x: 30, y: 30, z: -30, ph: 4.4, c: [1, 0.6, 0.85] }
      ];
      for (const bm of beams) {
        if (!inView(bm.x, bm.z, 260)) continue;
        const a = Math.sin(t * 0.32 + bm.ph) * 0.65;
        const tx = bm.x + Math.sin(a) * 90, tz = bm.z + Math.cos(a * 0.8) * 70;
        pushSearchBeam(bm.x, bm.y, bm.z, tx, bm.y + 75, tz, 0.7, 7.5, bm.c, 0.22 * (night - 0.3) / 0.7);
        pushGlow(bm.x, bm.y, bm.z, 2.2, 2.2, bm.c, 0.55);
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

    // ---- 미니건 총열 회전 · 달궈진 총열 연출 ----
    {
      const pl = G2.player;
      const wNow = pl ? (VC6.WEAPONS && VC6.WEAPONS[pl.weapon]) : null;
      if (pl && wNow && wNow.spinup && !pl.inCar && !pl.dead) {
        const sp = pl.spin || 0;
        const adx = Math.cos(pl.aimDir), adz = Math.sin(pl.aimDir);
        const mx = pl.x + adx * 0.95, mz = pl.z + adz * 0.95, my = 1.06 + (pl.y || 0);
        if (sp > 0.04) {
          const ang0 = (G2.t || t) * (2 + sp * 38);
          const nx = -adz, nz = adx;
          for (let k = 0; k < 3; k++) {
            const ba = ang0 + k * (Math.PI / 3) * 2;
            const o1 = Math.cos(ba) * 0.12, o2 = Math.sin(ba) * 0.12;
            pushTracer(mx + nx * o1, my + o2, mz + nz * o1, mx + adx * 0.8 + nx * o1, my + o2, mz + adz * 0.8 + nz * o1, 0.045, [0.5, 0.52, 0.58], 0.9);
            pushGlow(mx + adx * 0.8 + nx * o1, my + o2, mz + adz * 0.8 + nz * o1, 0.09, 0.09, sp > 0.6 ? [1, 0.66, 0.28] : [0.7, 0.72, 0.78], 0.6 * sp);
          }
          pushGlow(mx + adx * 0.85, my, mz + adz * 0.85, 0.32 + sp * 0.3, 0.32 + sp * 0.3, sp > 0.55 ? [1, 0.6, 0.24] : [0.62, 0.64, 0.7], 0.42 * sp);
        }
      }
    }
    // ---- C4 폭탄 깜박이는 적색등 ----
    if (VC6.Destruct && VC6.Destruct.c4s) {
      for (const c of VC6.Destruct.c4s) {
        if (!inView(c.x, c.z, 95)) continue;
        const bl = Math.sin(t * 11) > 0 ? 1 : 0.22;
        pushGlow(c.x, (c.y || 0.4) + 0.08, c.z, 0.34, 0.34, [1, 0.16, 0.12], 0.9 * bl);
        pushGroundGlow(c.x, 0.08, c.z, 1.6, [1, 0.16, 0.12], 0.35 * bl);
      }
    }
    // ---- 무너진 건물의 연기 기둥 · 화염 ----
    if (VC6.Destruct && VC6.Destruct.list) {
      for (const b of VC6.Destruct.list) {
        const d = b._d;
        if (!d || d.stage < 2) continue;
        const cx = (b.x0 + b.x1) / 2, cz = (b.z0 + b.z1) / 2;
        if (!inView(cx, cz, 190)) continue;
        const alive = d.stage === 3 ? Math.max(0.2, 1 - (d.ruinAge || 0) / 55) : 1;
        const w = b.x1 - b.x0, dp = b.z1 - b.z0;
        // 검은 연기 기둥
        for (let k = 0; k < 5; k++) {
          const ph = ((t * 0.22) + k / 5 + (b.id * 0.17)) % 1;
          const yy = 0.8 + ph * (d.stage === 3 ? 15 : 24);
          const sway = Math.sin(t * 0.7 + k * 1.7 + b.id) * (0.5 + ph * 1.6);
          pushGlow(cx + sway, yy, cz + Math.cos(t * 0.5 + k * 1.3) * (0.4 + ph), 1.8 + ph * 3.6, 1.8 + ph * 3.6, [0.2, 0.18, 0.18], (0.34 - ph * 0.26) * alive);
        }
        // 불길(외벽 붕괴 단계이거나 붕괴 직후)
        if (d.stage === 2 || (d.ruinAge || 0) < 26) {
          for (let k = 0; k < 4; k++) {
            const a = t * 1.3 + k * 1.9 + b.id;
            const fxp = cx + Math.cos(a) * Math.min(w, dp) * 0.24, fzp = cz + Math.sin(a * 1.1) * Math.min(w, dp) * 0.24;
            const fl = 0.6 + 0.4 * Math.sin(t * 9 + k * 2.1);
            pushGlow(fxp, 1.0 + fl * 1.4, fzp, 1.1 + fl * 0.5, 2.2 + fl * 0.9, [1, 0.5, 0.14], 0.45 * alive);
            pushGlow(fxp, 2.6 + fl, fzp, 0.7, 1.4, [1, 0.78, 0.34], 0.3 * alive);
          }
          pushGroundGlow(cx, 0.12, cz, Math.min(w, dp) * 0.75, [1, 0.42, 0.12], 0.26 * alive);
        }
      }
    }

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
      if (f.muzzle) {
        // 총구 섬광: 밝은 코어 + 별 모양 불꽃 + 전방 짧은 빛줄기
        const a = Math.min(1, k * 1.4);
        const mdx = f.dx != null ? f.dx : 1, mdz = f.dz != null ? f.dz : 0;
        pushGlow(f.x, f.y, f.z, 1.15, 0.95, [1, 0.92, 0.62], a);
        pushGlow(f.x, f.y, f.z, 0.55, 0.5, [1, 1, 0.95], a);
        pushTracer(f.x, f.y, f.z, f.x + mdx * 1.1, f.y, f.z + mdz * 1.1, 0.16, [1, 0.82, 0.4], a);
        for (const ang of [0.65, -0.65, 1.35, -1.35]) {
          const ca = Math.cos(ang), sa = Math.sin(ang);
          const dxr = mdx * ca - mdz * sa, dzr = mdx * sa + mdz * ca;
          pushTracer(f.x, f.y, f.z, f.x + dxr * 0.55, f.y + 0.06, f.z + dzr * 0.55, 0.1, [1, 0.75, 0.35], a * 0.85);
        }
        pushLightPool(f.x, 0.08, f.z, mdx, mdz, 3.6, 0.25, 1.3, [1, 0.86, 0.55], a * 0.5);
        continue;
      }
      if (f.kind === 'puddle') {
        const pk = Math.min(1, k * 1.6);
        pushGroundGlow(f.x, 0.045, f.z, f.size, [0.3, 0.46, 0.6], 0.32 * pk);
        continue;
      }
      const bright = f.kind === 'smoke' ? 0.55 : 1;
      const size = f.size * (0.55 + (1 - k) * 0.6);
      if (f.kind === 'smoke') {
        pushGlow(f.x, f.y, f.z, size * 1.9, size * 1.9, f.color, Math.min(1, k * 0.5));
      } else {
        pushGlow(f.x, f.y, f.z, size * bright * 2.2, size * bright * 2.2, f.color, Math.min(1, k * 1.15));
      }
    }
    // 트레이서 (넓은 잔광 + 밝은 심 + 끝점 불똥)
    for (const tr of G2.tracers) {
      const kk = Math.min(1, (tr.life / tr.max) * 1.2);
      const c = tr.color;
      pushTracer(tr.x0, tr.y0, tr.z0, tr.x1, tr.y1, tr.z1, 0.3, c, kk * 0.38);
      pushTracer(tr.x0, tr.y0, tr.z0, tr.x1, tr.y1, tr.z1, 0.085, [Math.min(1, c[0] + 0.5), Math.min(1, c[1] + 0.5), Math.min(1, c[2] + 0.5)], kk);
      pushGlow(tr.x1, tr.y1, tr.z1, 0.32, 0.32, c, kk * 0.8);
    }

    // ---- 간판 후광 (발광 배치 전에 미리 쌓기) ----
    if (City.signs) for (let si = 0; si < City.signs.length; si++) {
      const sg = City.signs[si];
      if (sg.b && sg.b._d && sg.b._d.stage >= 2) continue; // 붕괴한 건물의 간판은 꺼진다
      if (!inView(sg.x, sg.z, 185)) continue;
      const ST = signTexture(sg.text, sg.color, sg.street);
      const h = sg.h * 1.55, w = Math.min(sg.w, sg.h * ST.aspect) * 1.35;
      const nx = Math.cos(sg.yaw), nz = Math.sin(sg.yaw);
      const rxv = nz * w / 2, rzv = -nx * w / 2;
      const uvx = 0, uvy = h / 2, uvz = 0;
      const c = [sg.x, sg.y, sg.z];
      const gl = sg.street ? [0.3, 0.9, 1.0] : sg.color;
      pushGlowQuad(c, [rxv, 0, rzv], [uvx, uvy, uvz], gl, 0.32 * glowU);
    }

    // ---- 비 (날씨): 화면 주변에 떨어지는 빗줄기 ----
    const rainAmt = SBcur && SBcur.rainAmount ? SBcur.rainAmount() : 0;
    if (rainAmt > 0.02) {
      const rcx = ct.x, rcz = ct.z;
      const nDrop = Math.floor(210 * rainAmt) + 40;
      for (let i = 0; i < nDrop; i++) {
        const ox = (((i * 37) % 41) / 41 - 0.5) * 46;
        const oz = (((i * 61) % 43) / 43 - 0.5) * 46;
        const ph = (t * (2.6 + (i % 5) * 0.18) + i * 0.173) % 1;
        const yy = 14 - ph * 14;
        const ax = rcx + ox + Math.sin(t * 0.7 + i) * 0.8, az = rcz + oz;
        pushTracer(ax, yy + 1.5, az, ax + 0.45, yy, az, 0.055, [0.78, 0.88, 1.0], (0.42 + 0.28 * rainAmt) * rainAmt);
      }
      // 번개 섬광 (천둥번개)
      if (VC6.Sandbox && VC6.Sandbox.weatherInfo && VC6.Sandbox.weatherInfo().name === '천둥번개' && Math.sin(t * 0.7) > 0.985) {
        pushGlow(rcx + 30, 45, rcz + 20, 60, 60, [0.9, 0.95, 1], 0.5);
      }
    }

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
    gl.uniform1f(progs.sign.u.uTime, t);
    gl.uniform1f(progs.sign.u.uAlpha, 0.96);
    gl.bindBuffer(gl.ARRAY_BUFFER, signBuf);
    gl.enableVertexAttribArray(progs.sign.a.aPos); gl.vertexAttribPointer(progs.sign.a.aPos, 3, gl.FLOAT, false, 20, 0);
    gl.enableVertexAttribArray(progs.sign.a.aUV); gl.vertexAttribPointer(progs.sign.a.aUV, 2, gl.FLOAT, false, 20, 12);
    gl.activeTexture(gl.TEXTURE0); gl.uniform1i(progs.sign.u.uTex, 0);
    if (City.signs) for (let si = 0; si < City.signs.length; si++) {
      const sg = City.signs[si];
      if (sg.b && sg.b._d && sg.b._d.stage >= 2) continue;
      if (!inView(sg.x, sg.z, 185)) continue;
      const ST = signTexture(sg.text, sg.color, sg.street);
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
      gl.uniform1f(progs.sign.u.uSeed, si * 1.37 + 2.1);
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
      gl.uniform1f(progs.sign.u.uSeed, 0);
      gl.bindTexture(gl.TEXTURE_2D, LT.tex);
      gl.drawArrays(gl.TRIANGLES, 0, 6);
    }
    labelQueue.length = 0;
    gl.depthMask(true);
    gl.disable(gl.BLEND);
    // ---- 후처리 합성 (블룸 + 톤매핑 + 색보정) ----
    if (postOn && post && R3.bloom !== false) { try { composite(t, night); } catch (e) { postOn = false; gl.bindFramebuffer(gl.FRAMEBUFFER, null); } }
  };

  const labelQueue = [];
  function pushLabel(text, x, y, z) { labelQueue.push({ text, x, y, z }); }

  // 월드 좌표 → 화면 좌표 (DOM 말풍선·이름표 원근 투영)
  R3.project = function (x, y, z) {
    if (!M.eye || !M.fwd) return null;
    const dx = x - M.eye[0], dy = y - M.eye[1], dz = z - M.eye[2];
    const fz = dx * M.fwd[0] + dy * M.fwd[1] + dz * M.fwd[2];
    if (fz < 0.35) return null;
    const rx = dx * M.right[0] + dy * M.right[1] + dz * M.right[2];
    const uy = dx * M.up[0] + dy * M.up[1] + dz * M.up[2];
    const nx = rx / (fz * M.tan * M.aspect), ny = uy / (fz * M.tan);
    const w = canvas ? canvas.clientWidth : window.innerWidth, h = canvas ? canvas.clientHeight : window.innerHeight;
    return { x: (nx * 0.5 + 0.5) * w, y: (-ny * 0.5 + 0.5) * h, depth: fz, on: Math.abs(nx) < 1.25 && Math.abs(ny) < 1.25 };
  };

  R3.unprojectGround = function (sx, sy) {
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
