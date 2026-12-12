/* =========================================================================
   야간 당직 : 13번 문  —  render.js
   순수 WebGL : 절차적 재질 · 손전등 스포트 · 점광원 · 지수 안개 · 글로우 · 포스트
   ========================================================================= */
(function (NS) {
  'use strict';
  const { M4, GL } = NS;
  const M = NS.MESH.M;

  const NL = 6;

  /* ------------------------------------------------------------ shaders */
  const WORLD_VS = `
attribute vec3 aPos;
attribute vec3 aNrm;
attribute vec2 aUV;
attribute float aMat;
attribute float aAO;
uniform mat4 uProj, uView, uModel;
uniform mat3 uNrmMat;
varying vec3 vP;
varying vec3 vN;
varying vec2 vUV;
varying float vMat;
varying float vAO;
void main() {
  vec4 wp = uModel * vec4(aPos, 1.0);
  vP = wp.xyz;
  vN = normalize(uNrmMat * aNrm);
  vUV = aUV;
  vMat = aMat;
  vAO = aAO;
  gl_Position = uProj * uView * wp;
}`;

  const WORLD_FS_BODY = `
precision highp float;
varying vec3 vP;
varying vec3 vN;
varying vec2 vUV;
varying float vMat;
varying float vAO;

uniform float uTime;
uniform vec3 uCam;
uniform vec3 uCamDir;
uniform vec3 uAmb;
uniform vec3 uFogCol;
uniform float uFogD;
uniform vec3 uTint;
uniform float uWet;
uniform float uEmit;
uniform float uOverride;
uniform vec3 uOverrideCol;
uniform float uAnom;

uniform vec3 uLPos[${NL}];
uniform vec3 uLCol[${NL}];
uniform float uLRange[${NL}];
uniform float uLFlick[${NL}];

uniform vec3 uFlashCol;
uniform float uFlashOn;
uniform vec3 uFlashDir;
uniform float uFlashInner;
uniform float uFlashOuter;
uniform float uFlashDist;
uniform float uExposure;
uniform float uFlashPower;
uniform float uDbg;
uniform float uMatForce;

float hash21(vec2 p) {
  p = fract(p * vec2(123.34, 456.21));
  p += dot(p, p + 45.32);
  return fract(p.x * p.y);
}
float vnoise(vec2 p) {
  vec2 i = floor(p), f = fract(p);
  f = f * f * (3.0 - 2.0 * f);
  float a = hash21(i), b = hash21(i + vec2(1.0, 0.0));
  float c = hash21(i + vec2(0.0, 1.0)), d = hash21(i + vec2(1.0, 1.0));
  return mix(mix(a, b, f.x), mix(c, d, f.x), f.y);
}
float fbm(vec2 p) {
  float s = 0.0, a = 0.5;
  for (int i = 0; i < 3; i++) { s += a * vnoise(p); p *= 2.03; a *= 0.5; }
  return s;
}
float seg(vec2 q, vec2 c, vec2 h) {
  vec2 d = abs(q - c) - h;
  return 1.0 - smoothstep(0.0, 0.012, max(d.x, d.y));
}
float digitMask(vec2 q, int D) {
  if (q.x < 0.02 || q.x > 0.98 || q.y < 0.02 || q.y > 0.98) return 0.0;
  float th = 0.045;
  float on[7];
  on[0] = (D != 1 && D != 4) ? 1.0 : 0.0;
  on[1] = (D != 5 && D != 6) ? 1.0 : 0.0;
  on[2] = (D != 2) ? 1.0 : 0.0;
  on[3] = (D != 1 && D != 4 && D != 7) ? 1.0 : 0.0;
  on[4] = (D == 0 || D == 2 || D == 6 || D == 8) ? 1.0 : 0.0;
  on[5] = (D == 0 || D == 4 || D == 5 || D == 6 || D == 8 || D == 9) ? 1.0 : 0.0;
  on[6] = (D == 2 || D == 3 || D == 4 || D == 5 || D == 6 || D == 8 || D == 9) ? 1.0 : 0.0;
  float m = 0.0;
  if (on[0] > 0.5) m = max(m, seg(q, vec2(0.5, 0.94), vec2(0.30, th)));
  if (on[1] > 0.5) m = max(m, seg(q, vec2(0.91, 0.72), vec2(th, 0.18)));
  if (on[2] > 0.5) m = max(m, seg(q, vec2(0.91, 0.28), vec2(th, 0.18)));
  if (on[3] > 0.5) m = max(m, seg(q, vec2(0.5, 0.06), vec2(0.30, th)));
  if (on[4] > 0.5) m = max(m, seg(q, vec2(0.09, 0.28), vec2(th, 0.18)));
  if (on[5] > 0.5) m = max(m, seg(q, vec2(0.09, 0.72), vec2(th, 0.18)));
  if (on[6] > 0.5) m = max(m, seg(q, vec2(0.5, 0.50), vec2(0.30, th)));
  return m;
}

void main() {
  vec3 N = normalize(vN);
  vec2 uv = vUV;
  vec3 alb = vec3(0.3);
  float rough = 0.85;
  float specAmt = 0.0;
  float emitAmt = 0.0;
  vec3 emitCol = vec3(0.0);

  int mi = int(vMat + 0.5);
  if (uMatForce > 0.5) mi = int(uMatForce + 0.5);

  if (mi == 0) {                                   /* 바닥 타일 (리놀륨) */
    vec2 g = uv / 0.6;
    vec2 id = floor(g);
    vec2 f = fract(g);
    float edge = min(min(f.x, 1.0 - f.x), min(f.y, 1.0 - f.y));
    float grout = smoothstep(0.0, 0.016, edge);
    float checker = mod(id.x + id.y, 2.0);
    vec3 base = mix(vec3(0.096, 0.106, 0.120), vec3(0.120, 0.130, 0.144), checker);
    base *= 0.97 + 0.07 * hash21(id * 1.7);
    alb = mix(vec3(0.052, 0.058, 0.070), base, grout);
    alb *= 0.96 + 0.08 * fbm(uv * 0.5 + 4.0);
    float pud = smoothstep(0.66, 0.88, fbm(uv * 0.33 + 11.0)) * uWet;
    alb = mix(alb, alb * 0.55 + vec3(0.03, 0.045, 0.065), pud);
    rough = mix(0.34, 0.08, pud);
    specAmt = mix(0.30, 0.9, pud);
  } else if (mi == 1) {                            /* 콘크리트 벽 */
    alb = vec3(0.200, 0.211, 0.224) * uTint;
    float n = fbm(vec2(uv.x * 0.5, uv.y * 0.7));
    alb *= 0.94 + 0.12 * n;
    // 이음선 — 1.5m 판넬
    float sx = fract(uv.x / 1.5), sy = fract(uv.y / 1.5);
    float seam = min(smoothstep(0.0, 0.012, sx), smoothstep(0.0, 0.012, 1.0 - sx));
    seam = min(seam, smoothstep(0.0, 0.012, sy));
    alb *= mix(0.80, 1.0, seam);
    // 벽 하단의 옅은 얼룩만 (지저분하지 않게)
    alb *= mix(0.94, 1.0, smoothstep(0.0, 1.1, uv.y));
    // 가까이에서만 보이는 미세 입자·흙손 자국 (멀리서는 사라져 깔끔)
    float dc = length(vP - uCam);
    float near = 1.0 - smoothstep(4.0, 11.0, dc);
    alb *= 1.0 + (vnoise(uv * 26.0) - 0.5) * 0.11 * near;
    alb *= 1.0 + (vnoise(uv * vec2(3.0, 24.0)) - 0.5) * 0.05 * near;
    rough = 0.92;
  } else if (mi == 2) {                            /* 하단 청록 타일 */
    vec2 g = vec2(uv.x / 0.3, uv.y / 0.15);
    vec2 id = floor(g);
    vec2 f = fract(g);
    float edge = min(min(f.x, 1.0 - f.x), min(f.y, 1.0 - f.y));
    float grout = smoothstep(0.0, 0.05, edge);
    alb = vec3(0.103, 0.180, 0.172) * uTint;
    alb *= 0.94 + 0.10 * hash21(id * 2.3);
    alb = mix(vec3(0.052, 0.072, 0.076), alb, grout);
    alb *= mix(0.82, 1.0, smoothstep(0.0, 0.4, uv.y));
    rough = 0.20 + 0.16 * (1.0 - grout);
    specAmt = 0.62;
  } else if (mi == 3) {                            /* 천장 패널 */
    vec2 g = uv / 0.6;
    vec2 id = floor(g);
    vec2 f = fract(g);
    float edge = min(min(f.x, 1.0 - f.x), min(f.y, 1.0 - f.y));
    float seam = smoothstep(0.0, 0.035, edge);
    alb = vec3(0.162, 0.169, 0.177) * uTint;
    alb *= 0.96 + 0.05 * hash21(id * 3.7);
    alb = mix(vec3(0.092, 0.098, 0.106), alb, seam);
    rough = 0.9;
  } else if (mi == 4) {                            /* 도장 금속 */
    alb = vec3(0.150, 0.166, 0.176) * uTint;
    alb *= 0.96 + 0.07 * fbm(vec2(uv.x * 6.0, uv.y * 30.0));
    float chip = smoothstep(0.82, 0.92, fbm(uv * 5.0 + 12.0));
    alb = mix(alb, vec3(0.17, 0.18, 0.185), chip * 0.55);
    rough = 0.34 + 0.3 * chip;
    specAmt = 0.45;
  } else if (mi == 5) {                            /* 나무 */
    alb = vec3(0.138, 0.085, 0.050) * uTint;
    float grain = fbm(vec2(uv.x * 3.0, uv.y * 40.0));
    alb *= 0.90 + 0.20 * grain;
    alb *= 0.96 + 0.08 * fbm(uv * 1.3);
    rough = 0.55;
    specAmt = 0.14;
  } else if (mi == 6) {                            /* 사물함 철판 */
    alb = vec3(0.112, 0.128, 0.138) * uTint;
    alb *= 0.97 + 0.05 * fbm(vec2(uv.x * 10.0, uv.y * 2.5) + 5.0);
    alb *= 0.985 + 0.03 * sin(uv.y * 240.0);
    // 가느다란 긁힌 자국만
    float sc = smoothstep(0.008, 0.0, abs(fract(uv.x * 1.6 + 0.3) - 0.5) - 0.48);
    alb = mix(alb, alb * 1.25, sc * 0.5);
    rough = 0.34;
    specAmt = 0.5;
  } else if (mi == 7) {                            /* 형광등 */
    alb = vec3(0.98);
    emitAmt = 3.4;
    emitCol = vec3(0.93, 0.98, 1.0);
    rough = 0.3;
  } else if (mi == 8) {                            /* 적색 비상등 */
    alb = vec3(0.6, 0.05, 0.03);
    emitAmt = 1.5;
    emitCol = vec3(1.0, 0.09, 0.05);
  } else if (mi == 9) {                            /* 비상구 */
    alb = vec3(0.1, 0.7, 0.3);
    emitAmt = 1.0;
    emitCol = vec3(0.16, 1.0, 0.42);
  } else if (mi == 10) {                           /* 종이 / 안내판 */
    alb = vec3(0.185, 0.178, 0.158) * uTint;
    alb *= 0.75 + 0.3 * fbm(uv * 4.0);
    float lines = step(0.55, fract(uv.y * 26.0)) * step(0.12, fract(uv.x * 1.1));
    alb = mix(alb, vec3(0.20, 0.19, 0.17), lines * 0.55);
    alb = mix(alb, vec3(0.30, 0.05, 0.05), smoothstep(0.8, 0.95, uv.y) * 0.5);
    rough = 0.9;
  } else if (mi == 11) {                           /* 그림자 괴물 */
    alb = vec3(0.014, 0.014, 0.017);
    float n = fbm(uv * 6.0 + uTime * 0.15);
    alb += vec3(0.018) * n;
    rough = 0.75;
    specAmt = 0.35;
  } else if (mi == 12) {                           /* 물바닥 */
    alb = vec3(0.082, 0.104, 0.122);
    float w = fbm(uv * 1.2 + vec2(uTime * 0.06, uTime * 0.04));
    alb *= 0.78 + 0.5 * w;
    rough = 0.05;
    specAmt = 1.0;
  } else if (mi == 13) {                           /* 놋쇠 */
    alb = vec3(0.30, 0.23, 0.10);
    alb *= 0.8 + 0.3 * fbm(uv * 20.0);
    rough = 0.35;
    specAmt = 0.7;
  } else if (mi == 14) {                           /* 유리 */
    alb = vec3(0.03, 0.045, 0.05);
    rough = 0.1;
    specAmt = 0.9;
  } else if (mi == 15) {                           /* 핏자국 */
    alb = vec3(0.09, 0.012, 0.01);
    alb *= 0.6 + 0.7 * fbm(uv * 3.0);
    rough = 0.15;
    specAmt = 0.8;
  } else if (mi == 16) {                           /* 배관 (도장 강관) */
    alb = vec3(0.108, 0.122, 0.134) * uTint;
    alb *= 0.92 + 0.16 * fbm(uv * 12.0);
    rough = 0.52;
    specAmt = 0.3;
  } else if (mi == 17) {                           /* 패브릭 */
    alb = vec3(0.115, 0.135, 0.125) * uTint;
    alb *= 0.8 + 0.3 * fbm(uv * 14.0);
    rough = 1.0;
  } else if (mi == 18) {                           /* 고무 */
    alb = vec3(0.035, 0.035, 0.035);
    rough = 0.9;
  } else if (mi == 19) {                           /* 괴물 눈 */
    alb = vec3(0.9, 0.1, 0.08);
    emitAmt = 3.0;
    emitCol = vec3(1.0, 0.12, 0.06);
  } else if (mi == 20) {                           /* 동료 재킷 */
    alb = vec3(0.075, 0.082, 0.070) * uTint;
    alb *= 0.82 + 0.3 * fbm(uv * 9.0);
    alb *= 0.9 + 0.2 * fbm(vec2(uv.x * 20.0, uv.y * 20.0));
    rough = 0.95;
  } else if (mi == 21) {                           /* 동료 피부 */
    alb = vec3(0.115, 0.092, 0.074) * uTint;
    alb *= 0.85 + 0.25 * fbm(uv * 12.0);
    rough = 0.8;
  } else if (mi == 22) {                           /* 손전등 렌즈 */
    alb = vec3(1.0);
    emitAmt = 3.0;
    emitCol = vec3(1.0, 0.94, 0.78);
  } else if (mi == 23) {                           /* 친구 재킷 (남색) */
    alb = vec3(0.062, 0.080, 0.098) * uTint;
    alb *= 0.82 + 0.26 * fbm(uv * 8.0);
    alb *= 0.92 + 0.18 * fbm(vec2(uv.x * 24.0, uv.y * 18.0));
    rough = 0.9;
    specAmt = 0.22;
  } else if (mi == 24) {                           /* 패인트 마감 벽 */
    alb = vec3(0.218, 0.222, 0.220) * uTint;
    alb *= 0.95 + 0.06 * fbm(uv * 7.0 + 21.0);
    alb *= 1.0 - 0.07 * step(0.86, fract(uv.x * 14.0));
    rough = 0.9;
  } else if (mi == 25) {                           /* 낙서 */
    alb = vec3(0.118, 0.120, 0.126) * uTint;
    float stroke = fbm(vec2(uv.x * 7.0, uv.y * 22.0) + 4.0);
    float paint = smoothstep(0.58, 0.66, stroke);
    vec3 pc = mix(vec3(0.16, 0.045, 0.042), vec3(0.075, 0.085, 0.10), smoothstep(0.4, 0.7, fbm(uv * 2.0)));
    alb = mix(alb, pc, paint * 0.85);
    rough = 0.9;
  } else if (mi == 26) {                           /* 게시판 코르크 */
    alb = vec3(0.245, 0.186, 0.116) * uTint;
    alb *= 0.86 + 0.24 * fbm(uv * 26.0);
    alb *= 0.94 + 0.10 * fbm(uv * 6.0 + 9.0);
    rough = 0.96;
  } else if (mi == 27) {                           /* 옅은 물얼룩 */
    alb = vec3(0.128, 0.138, 0.152) * uTint;
    float b = fbm(uv * 4.5 + 17.0);
    alb *= 0.86 + 0.28 * b;
    float rim = smoothstep(0.0, 0.12, min(min(uv.x, 1.0 - uv.x), min(uv.y, 1.0 - uv.y)));
    alb = mix(alb * 1.12, alb, rim);
    rough = 0.55;
    specAmt = 0.14;
  } else if (mi == 28) {                           /* 금 간 타일 */
    alb = vec3(0.062, 0.066, 0.074);
    alb *= 0.9 + 0.2 * fbm(uv * 30.0);
    rough = 0.4;
    specAmt = 0.3;
  } else if (mi == 29) {                           /* 회벽 패치 */
    alb = vec3(0.252, 0.256, 0.252) * uTint;
    alb *= 0.94 + 0.10 * fbm(uv * 8.0 + 2.0);
    rough = 0.94;
  } else if (mi == 30) {                           /* 동료 점퍼 (어두운 천) */
    alb = vec3(0.112, 0.118, 0.112) * uTint;
    alb *= 0.85 + 0.3 * fbm(vec2(uv.x * 26.0, uv.y * 18.0));
    alb *= 0.9 + 0.2 * fbm(uv * 6.0);
    // 천 주름
    alb *= 0.82 + 0.36 * fbm(vec2(uv.x * 3.0, uv.y * 16.0) + 5.0);
    rough = 0.97;
  } else if (mi == 31) {                           /* 동료 바지 (데님) */
    alb = vec3(0.072, 0.076, 0.086) * uTint;
    alb *= 0.8 + 0.4 * fbm(vec2(uv.x * 30.0, uv.y * 30.0));
    rough = 0.95;
  } else if (mi == 32) {                           /* 머리카락 */
    alb = vec3(0.024, 0.024, 0.026) * uTint;
    alb *= 0.7 + 0.6 * fbm(vec2(uv.x * 40.0, uv.y * 10.0));
    rough = 0.72;
    specAmt = 0.18;
  } else if (mi == 33) {                           /* 소화기 도장 */
    alb = vec3(0.185, 0.038, 0.030) * uTint;
    alb *= 0.8 + 0.4 * fbm(uv * 20.0);
    float chip2 = smoothstep(0.68, 0.8, fbm(uv * 8.0 + 7.0));
    alb = mix(alb, vec3(0.09, 0.09, 0.085), chip2 * 0.7);
    rough = 0.55;
    specAmt = 0.4;
  } else if (mi == 34) {                           /* 깨진 창문 — 달빛 */
    alb = vec3(0.012, 0.020, 0.034);
    // 유리 금 간 자리
    float d1 = abs(fract(uv.x * 0.9) - 0.5 + (uv.y - 1.8) * 0.35);
    float d2 = abs(fract(uv.y * 1.3 + uv.x * 0.4) - 0.5);
    float crack = (1.0 - smoothstep(0.008, 0.028, d1)) + (1.0 - smoothstep(0.006, 0.02, d2));
    crack = clamp(crack, 0.0, 1.0) * step(0.55, hash21(floor(uv * 2.0)));
    alb += vec3(0.035, 0.055, 0.085) * crack;
    emitAmt = 0.20 + 0.10 * crack;
    emitCol = vec3(0.26, 0.40, 0.70);
    rough = 0.16;
    specAmt = 0.30;
  } else if (mi >= 100) {                          /* 문 번호 표찰 */
    int num = mi - 100;
    float tens = floor(float(num) / 10.0);
    float ones = float(num) - tens * 10.0;
    alb = vec3(0.24, 0.23, 0.195);
    alb *= 0.8 + 0.25 * fbm(uv * 18.0);
    float m = 0.0;
    if (tens > 0.5) {
      m = digitMask(vec2((uv.x - 0.08) / 0.34, uv.y), int(tens + 0.5));
      m = max(m, digitMask(vec2((uv.x - 0.56) / 0.34, uv.y), int(ones + 0.5)));
    } else {
      m = digitMask(vec2((uv.x - 0.33) / 0.34, uv.y), int(ones + 0.5));
    }
    alb = mix(alb, vec3(0.82, 0.80, 0.72), m);
    emitAmt = m * 0.18;
    emitCol = vec3(0.9, 0.87, 0.78);
    rough = 0.4;
    specAmt = 0.5;
  }

  /* --- 절차적 노멀 (그라우트/이음선) --- */
  vec3 Np = N;
  float bump = 0.0;
  if (mi == 0 || mi == 2 || mi == 3) {
    float px = 0.6, py = 0.6;
    if (mi == 2) { px = 0.3; py = 0.15; }
    vec2 g = vec2(uv.x / px, uv.y / py);
    vec2 f = fract(g);
    float edge = min(min(f.x, 1.0 - f.x), min(f.y, 1.0 - f.y));
    bump = smoothstep(0.0, 0.035, edge) * 0.6;
  } else if (mi == 6) {
    bump = 0.0;
  } else if (mi == 5) {
    bump = fbm(vec2(uv.x * 4.0, uv.y * 30.0)) * 0.35;
  } else if (mi == 1) {
    bump = fbm(uv * 2.0) * 0.25;
  }
  if (bump > 0.001) {
#ifdef HAS_DERIV
    vec3 dpx = dFdx(vP), dpy = dFdy(vP);
    vec3 t = normalize(dpx - N * dot(dpx, N));
    vec3 bt = normalize(cross(N, t));
    float hx = dFdx(bump), hy = dFdy(bump);
    Np = normalize(N - t * hx * 3.0 - bt * hy * 3.0);
#endif
  }
  N = Np;

  vec3 V = normalize(uCam - vP);

  /* --- 조명 --- */
  vec3 col = alb * uAmb * (0.44 + 0.56 * vAO) * mix(0.68, 1.0, N.y * 0.5 + 0.5);
  // 바닥/천장 반사광 — 차가운 남색
  col += alb * uAmb * 0.38 * mix(vec3(0.42, 0.60, 0.88), vec3(0.52, 0.56, 0.62), N.y * 0.5 + 0.5) * vAO;

  for (int i = 0; i < ${NL}; i++) {
    vec3 Ld = uLPos[i] - vP;
    float d = length(Ld);
    if (d > uLRange[i]) continue;
    float att = 1.0 - d / uLRange[i];
    att = pow(att, 2.2);
    float ndl = max(dot(N, Ld / d), 0.0);
    float wrap = ndl * 0.92 + 0.08;
    col += alb * uLCol[i] * att * wrap * (0.35 + 0.65 * vAO) * uLFlick[i];
  }

  // 손전등
  vec3 toF = normalize(vP - uCam);
  float cosA = dot(toF, uFlashDir);
  float cone = smoothstep(uFlashInner, uFlashOuter, cosA);
  float fd = length(vP - uCam);
  float fatt = 1.0 / (1.0 + 0.010 * fd * fd);
  float ndlF = max(dot(N, -toF), 0.0);
  col += alb * uFlashCol * cone * fatt * uFlashOn * (ndlF * 0.9 + 0.1) * uFlashDist * uFlashPower;
  // 카메라 주변 미약한 반사광 (손전등을 꺼도 윤곽이 남는다)
  col += alb * vec3(0.052, 0.070, 0.104) * (1.0 / (1.0 + 0.28 * fd * fd)) * vAO;
  // 손전등 근처 산란광
  col += alb * uFlashCol * uFlashOn * 0.06 * fatt * vAO;

  // 스페큘러
  if (specAmt > 0.001) {
    vec3 H = normalize(V - uCamDir);
    float s = pow(max(dot(N, H), 0.0), 26.0) * specAmt * (0.3 + 0.7 * cone) * uFlashOn;
    col += uFlashCol * s * 0.22;
    // 천장등 스페큘러
    for (int i = 0; i < ${NL}; i++) {
      vec3 Ld = uLPos[i] - vP;
      float d = length(Ld);
      if (d > uLRange[i]) continue;
      vec3 Hc = normalize(V + Ld / d);
      float s2 = pow(max(dot(N, Hc), 0.0), 48.0) * specAmt;
      col += uLCol[i] * s2 * 0.05 * uLFlick[i];
    }
  }

  // 발광
  if (uOverride > 0.5) {
    col = uOverrideCol * uEmit;
    emitAmt = 0.0;
  } else if (emitAmt > 0.001) {
    col += emitCol * emitAmt * uEmit;
  }

  // 이상현상 색
  col += uAnom * vec3(0.06, 0.0, 0.11) * (0.4 + 0.6 * vAO);

  vec3 litCol = col;
  if (uDbg > 0.5) {
    if (uDbg < 1.5) col = alb;
    else if (uDbg < 2.5) col = vec3(float(mi) / 20.0);
    else if (uDbg < 3.5) col = N * 0.5 + 0.5;
    else col = litCol;
    gl_FragColor = vec4(col, 1.0);
    return;
  }
  // 안개
  float dist = length(vP - uCam);
  float fog = 1.0 - exp(-pow(dist * uFogD, 2.0));
  fog = clamp(fog, 0.0, 0.985);
  col = mix(col, uFogCol * (0.7 + 0.5 * vAO), fog);

  col *= uExposure;
  col = (col * (2.51 * col + 0.03)) / (col * (2.43 * col + 0.59) + 0.14);
  col = pow(clamp(col, 0.0, 1.0), vec3(0.92));
  gl_FragColor = vec4(max(col, vec3(0.0)), 1.0);
}`;

  const GLOW_VS = `
attribute vec3 aPos;
attribute vec2 aCorner;
attribute vec4 aColor;
attribute vec2 aSize;
uniform mat4 uProj, uView;
varying vec2 vC;
varying vec4 vCol;
void main() {
  vec4 vp = uView * vec4(aPos, 1.0);
  vp.x += aCorner.x * aSize.x;
  vp.y += aCorner.y * aSize.y;
  vC = aCorner;
  vCol = aColor;
  gl_Position = uProj * vp;
}`;

  const GLOW_FS = `
precision mediump float;
varying vec2 vC;
varying vec4 vCol;
void main() {
  float r = length(vC);
  if (r > 1.0) discard;
  float a = pow(1.0 - r, 2.6);
  gl_FragColor = vec4(vCol.rgb * vCol.a * a, 1.0);
}`;

  const DUST_VS = `
attribute vec3 aPos;
attribute float aSeed;
uniform mat4 uProj, uView;
uniform vec3 uCam;
uniform vec3 uCamDir;
uniform float uTime;
uniform float uFlashOn;
uniform float uPx;
varying float vA;
void main() {
  vec3 p = aPos;
  p.x += sin(uTime * 0.13 + aSeed * 6.28) * 0.6;
  p.y += sin(uTime * 0.09 + aSeed * 11.0) * 0.25 + mod(uTime * 0.02 + aSeed, 1.0) * 0.3;
  p.z += cos(uTime * 0.11 + aSeed * 3.1) * 0.6;
  // 카메라 주위로 감싸기
  vec3 rel = p - uCam;
  rel.xz = mod(rel.xz + 8.0, 16.0) - 8.0;
  p = uCam + rel;
  vec4 vp = uView * vec4(p, 1.0);
  gl_Position = uProj * vp;
  float d = length(p - uCam);
  vec3 toP = normalize(p - uCam);
  float cone = smoothstep(0.42, 0.86, dot(toP, uCamDir));
  float a = cone * (0.10 + 0.9 * uFlashOn) * smoothstep(9.0, 1.0, d);
  a *= 0.55 + 0.45 * sin(uTime * 1.7 + aSeed * 30.0);
  vA = a;
  gl_PointSize = max(1.0, uPx * (1.4 / (1.0 + d * 0.45)));
}`;

  const DUST_FS = `
precision mediump float;
varying float vA;
void main() {
  vec2 c = gl_PointCoord - 0.5;
  float r = length(c);
  if (r > 0.5) discard;
  float a = pow(1.0 - r * 2.0, 2.0) * vA;
  gl_FragColor = vec4(vec3(0.85, 0.82, 0.7) * a, 1.0);
}`;

  const POST_VS = `
attribute vec2 aPos;
varying vec2 vUv;
void main() { vUv = aPos * 0.5 + 0.5; gl_Position = vec4(aPos, 0.0, 1.0); }`;

  const POST_FS = `
precision mediump float;
varying vec2 vUv;
uniform sampler2D uTex;
uniform vec2 uRes;
uniform float uTime;
uniform float uVig;
uniform float uGrain;
uniform float uDamage;
uniform float uGlitch;
uniform float uFade;
uniform float uFlash;
uniform vec3 uTint;

float hash(vec2 p) {
  p = fract(p * vec2(443.897, 441.423));
  p += dot(p, p + 19.19);
  return fract(p.x * p.y);
}
void main() {
  vec2 c = vUv - 0.5;
  float r2 = dot(c, c);
  vec2 uv = 0.5 + c * (1.0 - 0.06 * r2 * 1.4);
  float t = uTime;
  if (uGlitch > 0.002) {
    float band = floor(uv.y * 52.0 + t * 2.4);
    float h = hash(vec2(band, floor(t * 16.0)));
    float on = step(0.62, hash(vec2(band * 1.7, floor(t * 7.0))));
    uv.x += (h - 0.5) * 0.05 * uGlitch * on;
    uv.y += (hash(vec2(band, 3.0)) - 0.5) * 0.004 * uGlitch;
  }
  float ab = 0.0011 + uDamage * 0.0035 + uGlitch * 0.005;
  vec3 col;
  col.r = texture2D(uTex, uv + vec2(ab, 0.0)).r;
  col.g = texture2D(uTex, uv).g;
  col.b = texture2D(uTex, uv - vec2(ab, 0.0)).b;

  float l = dot(col, vec3(0.299, 0.587, 0.114));
  col = mix(vec3(l) * vec3(0.74, 0.90, 1.10), col, 0.86);
  col = pow(max(col, 0.0), vec3(0.93, 0.98, 1.10)) * uTint;
  col = (col - 0.5) * 1.12 + 0.472;

  float v = smoothstep(1.05, 0.22, length(c) * uVig);
  col *= v;

  float edge = smoothstep(0.30, 0.86, length(c));
  col += vec3(0.32, 0.015, 0.012) * edge * uDamage;
  col += vec3(0.05, 0.0, 0.08) * uGlitch * (0.4 + edge);

  float g = hash(uv * uRes + t * 61.0) - 0.5;
  col += g * uGrain;
  col *= 1.0 - 0.013 * sin(vUv.y * uRes.y * 1.5);
  col = mix(col, vec3(1.0, 0.96, 0.9), uFlash);
  col *= (1.0 - uFade);
  gl_FragColor = vec4(max(col, 0.0), 1.0);
}`;

  /* ------------------------------------------------------------ renderer */
  const R = {
    gl: null, canvas: null,
    W: 1, H: 1, sceneScale: 1, dpr: 1,
    world: null, glow: null, dust: null, post: null,
    mesh: null, doorMesh: null, unit: null,
    fbo: null, fboTex: null, fboDepth: null,
    glowBuf: null, glowData: null, dustBuf: null, dustCount: 420,
    postBuf: null, stats: { tris: 0, drawCalls: 0 },
    attrCache: {},

    init(canvas) {
      const gl = canvas.getContext('webgl', {
        alpha: false, antialias: true, depth: true, stencil: false,
        powerPreference: 'high-performance', preserveDrawingBuffer: false
      }) || canvas.getContext('webgl') || canvas.getContext('experimental-webgl') || canvas.getContext('webgl2');
      if (!gl) throw new Error('WebGL context unavailable');
      this.gl = gl; this.canvas = canvas;
      const hasDeriv = !!gl.getExtension('OES_standard_derivatives');
      gl.getExtension('OES_element_index_uint');

      const worldFs = (hasDeriv ? '#extension GL_OES_standard_derivatives : enable\n#define HAS_DERIV 1\n' : '') + WORLD_FS_BODY;
      this.world = GL.program(gl, WORLD_VS, worldFs, 'world');
      this.glow = GL.program(gl, GLOW_VS, GLOW_FS, 'glow');
      this.dust = GL.program(gl, DUST_VS, DUST_FS, 'dust');
      this.post = GL.program(gl, POST_VS, POST_FS, 'post');

      // 풀스크린 트라이앵글
      this.postBuf = GL.buffer(gl, new Float32Array([-1, -1, 3, -1, -1, 3]));
      // 글로우 동적 버퍼
      this.glowMax = 96;
      this.glowData = new Float32Array(this.glowMax * 4 * 11);
      this.glowBuf = gl.createBuffer();
      gl.bindBuffer(gl.ARRAY_BUFFER, this.glowBuf);
      gl.bufferData(gl.ARRAY_BUFFER, this.glowData.byteLength, gl.DYNAMIC_DRAW);

      // 먼지
      const dp = new Float32Array(this.dustCount * 4);
      for (let i = 0; i < this.dustCount; i++) {
        dp[i * 4] = (Math.random() - 0.5) * 16;
        dp[i * 4 + 1] = Math.random() * 2.9 + 0.05;
        dp[i * 4 + 2] = (Math.random() - 0.5) * 16;
        dp[i * 4 + 3] = Math.random();
      }
      this.dustArr = dp;
      this.dustBuf = GL.buffer(gl, dp);

      // 단위 박스 / 구
      this.unit = this.makeUnitMeshes();
      return this;
    },

    makeUnitMeshes() {
      const { Builder, box } = NS.MESH;
      const b = new Builder();
      box(b, 0, 0, 0, 1, 1, 1, 0, 11, 1);
      const boxMesh = this.upload(b);
      const s = new Builder();
      const seg = 10, rings = 7;
      for (let r = 0; r < rings; r++) {
        const v0 = r / rings * Math.PI, v1 = (r + 1) / rings * Math.PI;
        for (let i = 0; i < seg; i++) {
          const u0 = i / seg * Math.PI * 2, u1 = (i + 1) / seg * Math.PI * 2;
          const P = (u, v) => [Math.sin(v) * Math.cos(u) * 0.5, Math.cos(v) * 0.5, Math.sin(v) * Math.sin(u) * 0.5];
          const Nn = (u, v) => [Math.sin(v) * Math.cos(u), Math.cos(v), Math.sin(v) * Math.sin(u)];
          const a = P(u0, v0), c = P(u1, v0), d = P(u1, v1), e = P(u0, v1);
          s.tri(a, c, d, Nn(u0, v0), [u0, v0], [u1, v0], [u1, v1], 11, 1);
          s.tri(a, d, e, Nn(u0, v0), [u0, v0], [u1, v1], [u0, v1], 11, 1);
        }
      }
      return { box: boxMesh, sphere: this.upload(s) };
    },

    upload(builder) {
      const gl = this.gl;
      const n = builder.uv ? builder.mat.length : 0;
      const data = new Float32Array(n * 10);
      for (let i = 0; i < n; i++) {
        data[i * 10] = builder.pos[i * 3];
        data[i * 10 + 1] = builder.pos[i * 3 + 1];
        data[i * 10 + 2] = builder.pos[i * 3 + 2];
        data[i * 10 + 3] = builder.nrm[i * 3];
        data[i * 10 + 4] = builder.nrm[i * 3 + 1];
        data[i * 10 + 5] = builder.nrm[i * 3 + 2];
        data[i * 10 + 6] = builder.uv[i * 2];
        data[i * 10 + 7] = builder.uv[i * 2 + 1];
        data[i * 10 + 8] = builder.mat[i];
        data[i * 10 + 9] = builder.ao[i];
      }
      const buf = gl.createBuffer();
      gl.bindBuffer(gl.ARRAY_BUFFER, buf);
      gl.bufferData(gl.ARRAY_BUFFER, data, gl.STATIC_DRAW);
      return { buf, count: n };
    },

    setStage(stage) {
      const gl = this.gl;
      if (this.mesh) { gl.deleteBuffer(this.mesh.buf); this.mesh = null; }
      if (this.doorMesh) { gl.deleteBuffer(this.doorMesh.buf); }
      this.stage = stage;
      this.mesh = this.upload(stage.mesh);
      this.doorMesh = this.upload(this.buildDoorMesh(stage.door));
      if (this.gateMesh) { gl.deleteBuffer(this.gateMesh.buf); this.gateMesh = null; }
      if (stage.gate) this.gateMesh = this.upload(this.buildGateMesh(stage.gate));
      this.stats.tris = this.mesh.count / 3;
    },

    buildDoorMesh(door) {
      const { Builder, box } = NS.MESH;
      const b = new Builder();
      const W = 1.55, H = 2.32, T = 0.09;
      const iron = door && door.kind === 'iron';
      const skin = iron ? M.METAL : M.WOOD;
      // 문짝 본체 (앞면 z=+T/2)
      box(b, W / 2, H / 2, 0, W, H, T, 0, skin, 0.95);
      if (iron) {
        // 철문 — 가로 보강대와 리벳, 작은 관찰창
        for (let i = 0; i < 3; i++) box(b, W / 2, 0.42 + i * 0.66, T / 2 + 0.02, W - 0.12, 0.055, 0.03, 0, M.METAL, 1);
        for (let i = 0; i < 8; i++) {
          box(b, 0.14 + (i % 4) * 0.4, 0.24 + Math.floor(i / 4) * 1.7, T / 2 + 0.045, 0.045, 0.045, 0.02, 0, M.BRASS, 1);
        }
        box(b, W / 2, 1.86, T / 2 + 0.012, 0.34, 0.2, 0.02, 0, M.SHADOW, 0.9);
        box(b, W / 2, 1.86, T / 2 + 0.02, 0.3, 0.16, 0.012, 0, M.GLASS, 0.8);
        // 자물쇠 고리
        box(b, W - 0.2, 1.0, T / 2 + 0.05, 0.11, 0.16, 0.07, 0, M.RUST, 1);
      } else {
        // 패널 몰딩 2개
        box(b, W / 2, H * 0.72, T / 2 + 0.012, W - 0.28, H * 0.32, 0.03, 0, M.WOOD, 1);
        box(b, W / 2, H * 0.30, T / 2 + 0.012, W - 0.28, H * 0.30, 0.03, 0, M.WOOD, 1);
      }
      // 번호 표찰
      NS.MESH.plate(b, W / 2, 1.5, T / 2 + 0.03, 0.42, 0.24, 0, door.number);
      // 손잡이
      box(b, W - 0.17, 1.02, T / 2 + 0.05, 0.035, 0.035, 0.11, 0, M.BRASS, 1);
      box(b, W - 0.17, 0.92, T / 2 + 0.05, 0.035, 0.2, 0.035, 0, M.BRASS, 1);
      // 경첩
      box(b, 0.05, 1.9, -T / 2 - 0.01, 0.06, 0.16, 0.04, 0, M.METAL, 1);
      box(b, 0.05, 0.45, -T / 2 - 0.01, 0.06, 0.16, 0.04, 0, M.METAL, 1);
      return b;
    },

    buildGateMesh(gate) {
      const { Builder, box } = NS.MESH;
      const b = new Builder();
      const W = gate ? gate.width : 2.94, H = 2.3;
      // 위/아래 가로대
      box(b, W / 2, H - 0.06, 0, W, 0.1, 0.09, 0, M.METAL, 0.95);
      box(b, W / 2, 0.08, 0, W, 0.12, 0.09, 0, M.METAL, 0.95);
      box(b, W / 2, H * 0.52, 0, W, 0.05, 0.065, 0, M.METAL, 0.9);
      // 세로 창살
      const n = 12;
      for (let i = 0; i <= n; i++) {
        const x = 0.06 + (W - 0.12) * (i / n);
        box(b, x, H / 2, 0, 0.055, H - 0.12, 0.055, 0, M.METAL, 1);
      }
      // 걸쇠 / 자물쇠
      box(b, W - 0.16, 1.0, 0.05, 0.13, 0.17, 0.08, 0, M.RUST, 1);
      return b;
    },

    resize(cssW, cssH, dpr) {
      const gl = this.gl;
      this.dpr = dpr;
      this.W = Math.max(2, Math.round(cssW * dpr * this.sceneScale));
      this.H = Math.max(2, Math.round(cssH * dpr * this.sceneScale));
      this.canvas.width = Math.round(cssW * dpr);
      this.canvas.height = Math.round(cssH * dpr);
      this.canvas.style.width = cssW + 'px';
      this.canvas.style.height = cssH + 'px';
      if (this.fbo) {
        gl.deleteFramebuffer(this.fbo); gl.deleteTexture(this.fboTex); gl.deleteRenderbuffer(this.fboDepth);
      }
      this.fboTex = GL.texture(gl, this.W, this.H);
      this.fboDepth = gl.createRenderbuffer();
      gl.bindRenderbuffer(gl.RENDERBUFFER, this.fboDepth);
      gl.renderbufferStorage(gl.RENDERBUFFER, gl.DEPTH_COMPONENT16, this.W, this.H);
      this.fbo = gl.createFramebuffer();
      gl.bindFramebuffer(gl.FRAMEBUFFER, this.fbo);
      gl.framebufferTexture2D(gl.FRAMEBUFFER, gl.COLOR_ATTACHMENT0, gl.TEXTURE_2D, this.fboTex, 0);
      gl.framebufferRenderbuffer(gl.FRAMEBUFFER, gl.DEPTH_ATTACHMENT, gl.RENDERBUFFER, this.fboDepth);
      gl.bindFramebuffer(gl.FRAMEBUFFER, null);
    },

    setQuality(scale) {
      if (Math.abs(scale - this.sceneScale) < 0.01) return;
      this.sceneScale = scale;
      const c = this.canvas;
      this.resize(parseFloat(c.style.width) || c.clientWidth, parseFloat(c.style.height) || c.clientHeight, this.dpr);
    },

    /* -------------------------------------------------- draw */
    render(state) {
      const gl = this.gl, S = this.stage;
      if (!S) return;
      gl.bindFramebuffer(gl.FRAMEBUFFER, this.fbo);
      gl.viewport(0, 0, this.W, this.H);
      gl.clearColor(S.fogCol[0], S.fogCol[1], S.fogCol[2], 1);
      gl.clear(gl.COLOR_BUFFER_BIT | gl.DEPTH_BUFFER_BIT);
      gl.enable(gl.DEPTH_TEST);
      gl.depthFunc(gl.LEQUAL);
      gl.disable(gl.CULL_FACE);
      gl.disable(gl.BLEND);
      gl.depthMask(true);

      const cam = state.cam;
      const proj = state.proj;
      const view = state.view;
      const p = this.world;

      gl.useProgram(p);

      gl.uniformMatrix4fv(p.u('uProj'), false, proj);
      gl.uniformMatrix4fv(p.u('uView'), false, view);
      gl.uniform1f(p.u('uTime'), state.time);
      gl.uniform3fv(p.u('uCam'), cam.pos);
      gl.uniform3fv(p.u('uCamDir'), cam.dir);
      gl.uniform3fv(p.u('uAmb'), S.amb);
      gl.uniform3fv(p.u('uFogCol'), S.fogCol);
      gl.uniform1f(p.u('uFogD'), S.fog * (state.fogMul || 1));
      gl.uniform3fv(p.u('uTint'), S.tint);
      gl.uniform1f(p.u('uWet'), S.wet);
      gl.uniform1f(p.u('uEmit'), state.emitMul == null ? 1 : state.emitMul);
      gl.uniform1f(p.u('uOverride'), 0);
      gl.uniform3fv(p.u('uOverrideCol'), [0, 0, 0]);
      gl.uniform1f(p.u('uAnom'), state.anomaly || 0);

      // 조명 업로드
      const lp = new Float32Array(NL * 3), lc = new Float32Array(NL * 3),
            lr = new Float32Array(NL), lf = new Float32Array(NL);
      for (let i = 0; i < NL; i++) {
        const l = state.lights[i];
        if (l) {
          lp[i * 3] = l.x; lp[i * 3 + 1] = l.y; lp[i * 3 + 2] = l.z;
          const k = l.power * (l.flick != null ? l.flick : 1);
          lc[i * 3] = l.color[0] * k; lc[i * 3 + 1] = l.color[1] * k; lc[i * 3 + 2] = l.color[2] * k;
          lr[i] = l.radius; lf[i] = 1;
        } else { lr[i] = 0; }
      }
      gl.uniform3fv(p.u('uLPos'), lp);
      gl.uniform3fv(p.u('uLCol'), lc);
      gl.uniform1fv(p.u('uLRange'), lr);
      gl.uniform1fv(p.u('uLFlick'), lf);

      gl.uniform3fv(p.u('uFlashCol'), state.flashColor);
      gl.uniform1f(p.u('uFlashOn'), state.flashOn);
      gl.uniform3fv(p.u('uFlashDir'), cam.dir);
      gl.uniform1f(p.u('uFlashInner'), state.flashInner);
      gl.uniform1f(p.u('uFlashOuter'), state.flashOuter);
      gl.uniform1f(p.u('uFlashDist'), state.flashDist == null ? 1 : state.flashDist);
      gl.uniform1f(p.u('uExposure'), state.exposure == null ? 1.25 : state.exposure);
      gl.uniform1f(p.u('uFlashPower'), state.flashPower == null ? 0.85 : state.flashPower);
      gl.uniform1f(p.u('uDbg'), state.dbg || 0);
      gl.uniform1f(p.u('uMatForce'), -1);

      // 정적 메시
      const I = M4.ident();
      gl.uniformMatrix4fv(p.u('uModel'), false, I);
      gl.uniformMatrix3fv(p.u('uNrmMat'), false, new Float32Array([1,0,0,0,1,0,0,0,1]));
      this.drawMesh(this.mesh, p);

      // 문
      const d = S.door;
      const yaw = Math.atan2(-d.dirX, -d.dirZ);
      const hx = d.x + (-d.dirZ) * (-0.77), hz = d.z + (d.dirX) * (-0.77);
      const dm = M4.trs(hx, 0, hz, yaw + d.angle, 1, 1, 1);
      gl.uniformMatrix4fv(p.u('uModel'), false, dm);
      gl.uniformMatrix3fv(p.u('uNrmMat'), false, M4.normalMat(dm));
      this.drawMesh(this.doorMesh, p);

      // 교무실 철창 — 잠겨 있으면 닫혀 있고, 열리면 옆으로 밀려 들어간다
      if (this.gateMesh && S.gate) {
        const G2 = S.gate;
        const gyaw = Math.atan2(-G2.dirX, -G2.dirZ);
        const ax = -G2.dirZ, az = G2.dirX;
        const slide = (G2.t || 0) * 2.9;
        const gx = G2.x + ax * (-1.47 + slide), gz = G2.z + az * (-1.47 + slide);
        const gm = M4.trs(gx, 0, gz, gyaw, 1, 1, 1);
        gl.uniformMatrix4fv(p.u('uModel'), false, gm);
        gl.uniformMatrix3fv(p.u('uNrmMat'), false, M4.normalMat(gm));
        this.drawMesh(this.gateMesh, p);
      }

      // 괴물/그림자
      if (state.creatures) {
        for (const c of state.creatures) this.drawCreature(p, c, state);
      }
      // AI 동료
      if (state.companions) {
        for (const c of state.companions) this.drawCompanion(p, c);
        gl.uniform1f(p.u('uMatForce'), -1);
      }

      // 발광 패널 (깜빡임)
      if (state.emitters) {
        gl.uniform1f(p.u('uOverride'), 1);
        for (const e of state.emitters) {
          gl.uniform3fv(p.u('uOverrideCol'), e.color);
          gl.uniform1f(p.u('uEmit'), e.level);
          const m = M4.trs(e.x, e.y, e.z, e.yaw || 0, e.sx || 1, e.sy || 1, e.sz || 1);
          gl.uniformMatrix4fv(p.u('uModel'), false, m);
          gl.uniformMatrix3fv(p.u('uNrmMat'), false, M4.normalMat(m));
          this.drawMesh(this.unit.box, p);
        }
        gl.uniform1f(p.u('uOverride'), 0);
      }

      // 글로우 (가산 합성)
      gl.enable(gl.BLEND);
      gl.blendFunc(gl.ONE, gl.ONE);
      gl.depthMask(false);
      this.drawGlow(state.glows || []);
      this.drawDust(state);
      gl.depthMask(true);
      gl.disable(gl.BLEND);

      // 포스트
      gl.bindFramebuffer(gl.FRAMEBUFFER, null);
      gl.viewport(0, 0, this.canvas.width, this.canvas.height);
      gl.disable(gl.DEPTH_TEST);
      const q = this.post;
      gl.useProgram(q);
      gl.bindBuffer(gl.ARRAY_BUFFER, this.postBuf);
      const aPos = q.a('aPos');
      gl.enableVertexAttribArray(aPos);
      gl.vertexAttribPointer(aPos, 2, gl.FLOAT, false, 0, 0);
      gl.activeTexture(gl.TEXTURE0);
      gl.bindTexture(gl.TEXTURE_2D, this.fboTex);
      gl.uniform1i(q.u('uTex'), 0);
      gl.uniform2f(q.u('uRes'), this.W, this.H);
      gl.uniform1f(q.u('uTime'), state.time);
      gl.uniform1f(q.u('uVig'), state.vignette == null ? 1 : state.vignette);
      gl.uniform1f(q.u('uGrain'), state.grain == null ? 0.055 : state.grain);
      gl.uniform1f(q.u('uDamage'), state.damage || 0);
      gl.uniform1f(q.u('uGlitch'), state.glitch || 0);
      gl.uniform1f(q.u('uFade'), state.fade || 0);
      gl.uniform1f(q.u('uFlash'), state.flash || 0);
      gl.uniform3fv(q.u('uTint'), state.tint || [1, 1, 1]);
      gl.drawArrays(gl.TRIANGLES, 0, 3);
      gl.disableVertexAttribArray(aPos);
    },

    drawMesh(mesh, prog) {
      const gl = this.gl;
      gl.bindBuffer(gl.ARRAY_BUFFER, mesh.buf);
      const stride = 10 * 4;
      const a = prog.a('aPos'), n = prog.a('aNrm'), u = prog.a('aUV'), m = prog.a('aMat'), ao = prog.a('aAO');
      gl.enableVertexAttribArray(a); gl.vertexAttribPointer(a, 3, gl.FLOAT, false, stride, 0);
      gl.enableVertexAttribArray(n); gl.vertexAttribPointer(n, 3, gl.FLOAT, false, stride, 12);
      gl.enableVertexAttribArray(u); gl.vertexAttribPointer(u, 2, gl.FLOAT, false, stride, 24);
      gl.enableVertexAttribArray(m); gl.vertexAttribPointer(m, 1, gl.FLOAT, false, stride, 32);
      gl.enableVertexAttribArray(ao); gl.vertexAttribPointer(ao, 1, gl.FLOAT, false, stride, 36);
      gl.drawArrays(gl.TRIANGLES, 0, mesh.count);
      this.stats.drawCalls++;
    },

    drawPart(prog, x, y, z, yaw, sx, sy, sz, pitch, roll) {
      const m = M4.trs(x, y, z, yaw || 0, sx, sy, sz);
      if (pitch || roll) {
        const c = Math.cos(pitch || 0), s = Math.sin(pitch || 0);
        // 간단한 X축 회전
        const r0 = m[0], r1 = m[1], r2 = m[2];
        const r4 = m[4], r5 = m[5], r6 = m[6];
        const r8 = m[8], r9 = m[9], r10 = m[10];
        m[4] = r4 * c + r8 * s; m[5] = r5 * c + r9 * s; m[6] = r6 * c + r10 * s;
        m[8] = -r4 * s + r8 * c; m[9] = -r5 * s + r9 * c; m[10] = -r6 * s + r10 * c;
      }
      const gl = this.gl;
      gl.uniformMatrix4fv(prog.u('uModel'), false, m);
      gl.uniformMatrix3fv(prog.u('uNrmMat'), false, M4.normalMat(m));
    },

    drawCreature(prog, c, state) {
      const gl = this.gl;
      // 괴물 일러스트 스프라이트가 준비되면 상자·구 도형 대신 사진 실루엣이 그려진다(game.js #sp)
      if (NS.MonsterArt && NS.MonsterArt.ready()) return;
      const t = c.time || 0;
      const speed = c.speed || 0;
      const stride = Math.sin(t * 7.5) * (0.5 + speed * 0.5);
      const lean = c.lean || 0;
      const yaw = c.yaw;
      const sc = c.scale || 1;
      // 몸통
      this.drawPart(prog, c.x, 1.32 * sc, c.z, yaw, 0.62 * sc, 1.15 * sc, 0.34 * sc, lean);
      this.drawMesh(this.unit.box, prog);
      // 어깨
      this.drawPart(prog, c.x, 1.86 * sc, c.z, yaw, 0.86 * sc, 0.22 * sc, 0.3 * sc, lean);
      this.drawMesh(this.unit.box, prog);
      // 머리
      const hx = c.x + Math.sin(yaw) * (0.12 * sc), hz = c.z + Math.cos(yaw) * (0.12 * sc);
      this.drawPart(prog, hx, 2.06 * sc, hz, yaw, 0.3 * sc, 0.34 * sc, 0.3 * sc, lean + (c.headTilt || 0));
      this.drawMesh(this.unit.sphere, prog);
      // 팔
      for (const s of [-1, 1]) {
        const ox = Math.cos(yaw) * s * 0.42 * sc, oz = -Math.sin(yaw) * s * 0.42 * sc;
        this.drawPart(prog, c.x + ox, 1.55 * sc, c.z + oz, yaw, 0.13 * sc, 0.8 * sc, 0.13 * sc, 0.35 + stride * s * 0.9 * (c.arms ? 1 : 0.2));
        this.drawMesh(this.unit.box, prog);
        this.drawPart(prog, c.x + ox * 1.1, 0.95 * sc, c.z + oz * 1.1, yaw, 0.11 * sc, 0.7 * sc, 0.11 * sc, 0.15 + stride * s * 0.5);
        this.drawMesh(this.unit.box, prog);
      }
      // 다리
      for (const s of [-1, 1]) {
        const ox = Math.cos(yaw) * s * 0.17 * sc, oz = -Math.sin(yaw) * s * 0.17 * sc;
        this.drawPart(prog, c.x + ox, 0.55 * sc, c.z + oz, yaw, 0.17 * sc, 0.9 * sc, 0.17 * sc, -stride * s * 0.8);
        this.drawMesh(this.unit.box, prog);
        this.drawPart(prog, c.x + ox, 0.14 * sc, c.z + oz, yaw, 0.15 * sc, 0.3 * sc, 0.2 * sc, stride * s * 0.3);
        this.drawMesh(this.unit.box, prog);
      }
    },

    /* AI 동료 / 친구 — 학생복·후드·야간 점퍼 차림의 사람 모델.
       네모 박스+달걀 머리를 버리고 팔·다리 관절, 옷깃·주름, 머리카락/모자/후드,
       눈·마스크, 손전등 빛까지 그린다. 거리에 따라 부위 수를 줄인다. */
    drawCompanion(prog, c) {
      const gl = this.gl;
      const yaw = c.yaw || 0;
      const ph = c.phase || 0;
      const lod = c.lod || 0;
      const sc = 0.94;
      const crouch = c.crouch ? 1 : 0;
      const lift = crouch ? -0.38 : 0;
      const lean = (crouch ? 0.42 : 0.02) + (c.lean || 0);
      const moving = !!c.moving;
      const amp = moving ? 0.72 : 0.2;
      const sw = Math.sin(ph * 3.1) * amp;
      const sw2 = Math.sin(ph * 3.1 + Math.PI) * amp;
      const bob = Math.sin(ph * 6.2) * (moving ? 0.018 : 0.006);
      const fx = Math.sin(yaw), fz = Math.cos(yaw);       // 정면
      const rx = Math.cos(yaw), rz = -Math.sin(yaw);      // 오른쪽
      const jm = c.friend ? 23 : 30;
      const PM = 31, HR = 32, SK = 21;
      const at = (f, r, y) => [c.x + fx * f * sc + rx * r * sc, (y * sc) + lift + bob, c.z + fz * f * sc + rz * r * sc];
      const part = (mat, f, r, y, sx, sy, sz, pitch) => {
        const p = at(f, r, y);
        gl.uniform1f(prog.u('uMatForce'), mat);
        this.drawPart(prog, p[0], p[1], p[2], yaw, sx * sc, sy * sc, sz * sc, pitch || 0);
        this.drawMesh(this.unit.box, prog);
      };
      const sph = (mat, f, r, y, sx, sy, sz, pitch) => {
        const p = at(f, r, y);
        gl.uniform1f(prog.u('uMatForce'), mat);
        this.drawPart(prog, p[0], p[1], p[2], yaw, sx * sc, sy * sc, sz * sc, pitch == null ? lean * 0.5 : pitch);
        this.drawMesh(this.unit.sphere, prog);
      };

      /* 다리 — 허벅지·정강이·신발 */
      if (lod < 2) {
        for (const s of [-1, 1]) {
          const w = s < 0 ? sw : sw2;
          part(PM, 0.005, s * 0.088, 0.70, 0.125, 0.36, 0.135, w * 0.45);
          part(PM, 0.005, s * 0.098, 0.34, 0.115, 0.34, 0.125, -w * 0.28);
          part(11, 0.035, s * 0.10, 0.055, 0.125, 0.09, 0.235, 0);
        }
      } else {
        part(PM, 0, 0, 0.44, 0.24, 0.82, 0.17, 0);
      }

      /* 몸통 — 허리에서 어깨로 좁아지는 점퍼 */
      part(jm, 0, 0, 1.02, 0.30, 0.30, 0.185, lean * 0.3);
      part(jm, 0.005, 0, 1.27, 0.345, 0.28, 0.205, lean * 0.4);
      if (lod < 2) {
        part(jm, 0.01, 0, 1.415, 0.375, 0.11, 0.225, lean * 0.3);
        // 옷깃
        part(jm, 0.10, 0.062, 1.40, 0.10, 0.16, 0.028, lean * 0.3 - 0.3);
        part(jm, 0.10, -0.062, 1.40, 0.10, 0.16, 0.028, lean * 0.3 + 0.3);
        // 지퍼 · 밑단
        part(11, 0.10, 0, 1.16, 0.014, 0.44, 0.018, lean * 0.3);
        part(11, 0.005, 0, 0.885, 0.305, 0.05, 0.19, 0);
      }
      if (lod === 0 && c.variant === 3) part(5, -0.16, 0, 1.22, 0.20, 0.34, 0.16, 0.05);

      /* 팔 — 어깨에서 붙어 내려오는 관절 */
      if (lod < 2) {
        for (const s of [-1, 1]) {
          const w = (s < 0 ? sw2 : sw) * 0.75;
          part(jm, 0.005, s * 0.195, 1.315, 0.10, 0.27, 0.115, w * 0.55);
          if (lod === 0) {
            part(jm, 0.02, s * 0.215, 1.06, 0.09, 0.25, 0.10, -w * 0.4);
            part(SK, 0.03, s * 0.222, 0.90, 0.075, 0.10, 0.085, 0);
          }
        }
      }

      /* 목 · 머리 · 머리카락/모자 · 마스크 · 눈 */
      part(SK, 0.005, 0, 1.475, 0.09, 0.09, 0.09, 0);
      if (lod < 2) {
        sph(SK, 0.008, 0, 1.615, 0.215, 0.255, 0.215, lean * 0.4);
        if (c.variant === 1) {
          // 후드 — 머리 뒤에 늘어진 천
          sph(jm, -0.035, 0, 1.625, 0.265, 0.275, 0.25, lean * 0.4);
          part(jm, -0.10, 0, 1.30, 0.24, 0.28, 0.16, 0.16);
        } else if (c.variant === 2) {
          // 야구모자
          sph(HR, -0.005, 0, 1.665, 0.225, 0.185, 0.225, lean * 0.4);
          part(HR, 0.135, 0, 1.635, 0.16, 0.028, 0.20, 0.05);
        } else {
          // 머리카락 — 정수리를 덮는 얇은 층
          sph(HR, -0.012, 0, 1.665, 0.222, 0.19, 0.222, lean * 0.4);
          if (c.variant === 3) part(HR, 0.085, 0, 1.685, 0.10, 0.075, 0.18, 0.28);
        }
        // 마스크 (아래 얼굴)
        if (c.variant % 2 === 0) part(17, 0.105, 0, 1.585, 0.125, 0.10, 0.115, 0.15);
        // 눈 — 작은 발광점
        gl.uniform1f(prog.u('uMatForce'), 22);
        for (const s of [-1, 1]) {
          const p = at(0.108, s * 0.045, 1.638);
          this.drawPart(prog, p[0], p[1], p[2], yaw, 0.022, 0.013, 0.01, 0);
          this.drawMesh(this.unit.box, prog);
        }
      }

      /* 손전등 — 오른손에 들고 렌즈가 발광 */
      if (lod < 2 && c.flashlight !== false) {
        const p = at(0.09, 0.225, 0.90);
        gl.uniform1f(prog.u('uMatForce'), 4);
        this.drawPart(prog, p[0], p[1], p[2], yaw, 0.05, 0.05, 0.17, 0.15);
        this.drawMesh(this.unit.box, prog);
        const q = at(0.18, 0.225, 0.905);
        gl.uniform1f(prog.u('uMatForce'), 22);
        this.drawPart(prog, q[0], q[1], q[2], yaw, 0.06, 0.06, 0.025, 0.15);
        this.drawMesh(this.unit.box, prog);
      }
      gl.uniform1f(prog.u('uMatForce'), -1);
    },

    drawGlow(glows) {
      const gl = this.gl, prog = this.glow;
      if (!glows.length) return;
      const n = Math.min(glows.length, this.glowMax);
      const arr = this.glowData;
      const S = 11;
      let o = 0;
      const cs = [[-1, -1], [1, -1], [1, 1], [-1, 1]];
      for (let i = 0; i < n; i++) {
        const g = glows[i];
        for (let c = 0; c < 4; c++) {
          arr[o++] = g.x; arr[o++] = g.y; arr[o++] = g.z;
          arr[o++] = cs[c][0]; arr[o++] = cs[c][1];
          arr[o++] = g.color[0]; arr[o++] = g.color[1]; arr[o++] = g.color[2];
          arr[o++] = g.a;
          arr[o++] = g.size; arr[o++] = g.size;
        }
      }
      gl.useProgram(prog);
      gl.bindBuffer(gl.ARRAY_BUFFER, this.glowBuf);
      gl.bufferData(gl.ARRAY_BUFFER, arr.subarray(0, n * 4 * S), gl.DYNAMIC_DRAW);
      const strideB = S * 4;
      const aP = prog.a('aPos'), aC = prog.a('aCorner'), aCol = prog.a('aColor'), aS = prog.a('aSize');
      gl.enableVertexAttribArray(aP); gl.vertexAttribPointer(aP, 3, gl.FLOAT, false, strideB, 0);
      gl.enableVertexAttribArray(aC); gl.vertexAttribPointer(aC, 2, gl.FLOAT, false, strideB, 12);
      gl.enableVertexAttribArray(aCol); gl.vertexAttribPointer(aCol, 4, gl.FLOAT, false, strideB, 20);
      gl.enableVertexAttribArray(aS); gl.vertexAttribPointer(aS, 2, gl.FLOAT, false, strideB, 36);
      gl.uniformMatrix4fv(prog.u('uProj'), false, this._proj);
      gl.uniformMatrix4fv(prog.u('uView'), false, this._view);
      for (let i = 0; i < n; i++) gl.drawArrays(gl.TRIANGLE_FAN, i * 4, 4);
    },

    drawDust(state) {
      const gl = this.gl, prog = this.dust;
      gl.useProgram(prog);
      gl.bindBuffer(gl.ARRAY_BUFFER, this.dustBuf);
      const aP = prog.a('aPos'), aS = prog.a('aSeed');
      gl.enableVertexAttribArray(aP); gl.vertexAttribPointer(aP, 3, gl.FLOAT, false, 16, 0);
      gl.enableVertexAttribArray(aS); gl.vertexAttribPointer(aS, 1, gl.FLOAT, false, 16, 12);
      gl.uniformMatrix4fv(prog.u('uProj'), false, this._proj);
      gl.uniformMatrix4fv(prog.u('uView'), false, this._view);
      gl.uniform3fv(prog.u('uCam'), state.cam.pos);
      gl.uniform3fv(prog.u('uCamDir'), state.cam.dir);
      gl.uniform1f(prog.u('uTime'), state.time);
      gl.uniform1f(prog.u('uFlashOn'), state.flashOn);
      gl.uniform1f(prog.u('uPx'), 2.4 * this.dpr * this.sceneScale);
      gl.drawArrays(gl.POINTS, 0, this.dustCount);
    }
  };

  // proj/view 캐시 (글로우/먼지 셰이더용)
  const origRender = R.render;
  R.render = function (state) {
    this._proj = state.proj; this._view = state.view;
    return origRender.call(this, state);
  };

  NS.Renderer = R;
})(window.NS);
