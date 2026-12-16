/* 플레이타임 : 블루 핸드 — WebGL 3D 렌더러 */
(function () {
  const PT = (window.PT = window.PT || {});
  const U = PT.U;
  const Wd = PT.World;

  const VS = `
attribute vec3 aPos; attribute vec2 aUV;
uniform mat4 uVP;
varying vec3 vPos; varying vec2 vUV; varying float vDepth;
void main(){
  vPos = aPos;
  vUV = aUV;
  vec4 c = uVP * vec4(aPos, 1.0);
  vDepth = c.w;
  gl_Position = c;
}`;

  const FS = `
precision mediump float;
varying vec3 vPos; varying vec2 vUV; varying float vDepth;
uniform sampler2D uTex;
uniform vec3 uCam, uFlashDir, uFog, uTint;
uniform float uFlash, uAmbient, uFlicker, uAlpha;
uniform vec3 uL0, uL1, uL2;
uniform vec3 uC0, uC1, uC2;
uniform float uR0, uR1, uR2;
vec3 lightAt(vec3 p){
  vec3 base = uTint * uAmbient * uFlicker;
  vec3 L = p - uCam;
  float d = length(L);
  vec3 dir = L / max(d, 0.001);
  float cone = smoothstep(0.42, 0.93, dot(dir, uFlashDir));
  float dd = max(d, 0.6);
  float fall = 1.0 / (1.0 + 0.18 * dd * dd);
  float near = 0.30 + 0.70 * smoothstep(0.3, 1.9, d);
  base += vec3(1.0, 0.95, 0.82) * uFlash * cone * fall * near * 2.5;
  vec3 dl;
  dl = uL0 - p; base += uC0 * pow(max(0.0, 1.0 - length(dl) / uR0), 2.0);
  dl = uL1 - p; base += uC1 * pow(max(0.0, 1.0 - length(dl) / uR1), 2.0);
  dl = uL2 - p; base += uC2 * pow(max(0.0, 1.0 - length(dl) / uR2), 2.0);
  return base;
}
void main(){
  vec4 tex = texture2D(uTex, vUV);
  vec3 lit = tex.rgb * lightAt(vPos);
  float fog = 1.0 - exp(-vDepth * 0.052);
  lit = mix(lit, uFog, clamp(fog, 0.0, 0.95));
  lit = lit / (1.0 + lit * 1.25);
  gl_FragColor = vec4(lit, tex.a * uAlpha);
  if (gl_FragColor.a < 0.02) discard;
}`;

  function mat4() { return new Float32Array(16); }
  function perspective(out, fovy, aspect, near, far) {
    const f = 1 / Math.tan(fovy / 2);
    out.fill(0);
    out[0] = f / aspect; out[5] = f; out[11] = -1;
    out[10] = (far + near) / (near - far);
    out[14] = (2 * far * near) / (near - far);
    return out;
  }
  function mul(out, a, b) {
    for (let i = 0; i < 4; i++) for (let j = 0; j < 4; j++) {
      out[i * 4 + j] = a[j] * b[i * 4] + a[4 + j] * b[i * 4 + 1] + a[8 + j] * b[i * 4 + 2] + a[12 + j] * b[i * 4 + 3];
    }
    return out;
  }

  class GL3D {
    constructor(canvas) {
      this.canvas = canvas;
      this.ok = false;
      this.name = 'WEBGL';
      const opts = { alpha: false, antialias: false, depth: true, powerPreference: 'high-performance' };
      const gl = canvas.getContext('webgl2', opts) || canvas.getContext('webgl', opts) || canvas.getContext('experimental-webgl', opts);
      if (!gl) return;
      this.gl = gl;
      this.isGL2 = !!(window.WebGL2RenderingContext && gl instanceof window.WebGL2RenderingContext);
      try {
        this.prog = this.link(VS, FS);
        if (!this.prog) return;
      } catch (e) {
        return;
      }
      this.ok = true;
      this.bufs = {};
      this.tex = {};
      this.sceneKey = '';
      this.flicker = 1;
      gl.enable(gl.DEPTH_TEST);
      gl.disable(gl.CULL_FACE);
      gl.enable(gl.BLEND);
      gl.blendFunc(gl.SRC_ALPHA, gl.ONE_MINUS_SRC_ALPHA);
      this.u = {};
      const names = ['uVP', 'uTex', 'uCam', 'uFlashDir', 'uFog', 'uTint', 'uFlash', 'uAmbient', 'uFlicker', 'uAlpha', 'uL0', 'uL1', 'uL2', 'uC0', 'uC1', 'uC2', 'uR0', 'uR1', 'uR2'];
      for (const n of names) this.u[n] = gl.getUniformLocation(this.prog, n);
      this.attr = { pos: gl.getAttribLocation(this.prog, 'aPos'), uv: gl.getAttribLocation(this.prog, 'aUV') };
      PT.Art.buildAtlas();
      this.buildWorld();
    }

    link(vsSrc, fsSrc) {
      const gl = this.gl;
      const vs = gl.createShader(gl.VERTEX_SHADER);
      gl.shaderSource(vs, vsSrc); gl.compileShader(vs);
      if (!gl.getShaderParameter(vs, gl.COMPILE_STATUS)) { console.warn('VS', gl.getShaderInfoLog(vs)); return null; }
      const fs = gl.createShader(gl.FRAGMENT_SHADER);
      gl.shaderSource(fs, fsSrc); gl.compileShader(fs);
      if (!gl.getShaderParameter(fs, gl.COMPILE_STATUS)) { console.warn('FS', gl.getShaderInfoLog(fs)); return null; }
      const p = gl.createProgram();
      gl.attachShader(p, vs); gl.attachShader(p, fs); gl.linkProgram(p);
      if (!gl.getProgramParameter(p, gl.LINK_STATUS)) { console.warn('LINK', gl.getProgramInfoLog(p)); return null; }
      return p;
    }

    makeTexture(canvas, repeat) {
      const gl = this.gl;
      const t = gl.createTexture();
      gl.bindTexture(gl.TEXTURE_2D, t);
      gl.pixelStorei(gl.UNPACK_PREMULTIPLY_ALPHA_WEBGL, false);
      gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA, gl.RGBA, gl.UNSIGNED_BYTE, canvas);
      gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_S, repeat ? gl.REPEAT : gl.CLAMP_TO_EDGE);
      gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_T, repeat ? gl.REPEAT : gl.CLAMP_TO_EDGE);
      gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MIN_FILTER, gl.LINEAR_MIPMAP_LINEAR);
      gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MAG_FILTER, gl.LINEAR);
      gl.generateMipmap(gl.TEXTURE_2D);
      return t;
    }

    buildWorld() {
      const gl = this.gl;
      // 재질별 벽 지오메트리
      const groups = {};
      const addQuad = (arr, a, b, c, d, uvs)  => {
        // a,b,c,d: [x,y,z] 반시계
        const v = [a, b, c, a, c, d];
        for (let i = 0; i < 6; i++) {
          arr.push(v[i][0], v[i][1], v[i][2]);
          const uv = uvs[i];
          arr.push(uv[0], uv[1]);
        }
      };
      const WH = 3.0;
      for (let z = 0; z < Wd.H; z++) {
        for (let x = 0; x < Wd.W; x++) {
          if (!Wd.isWall(x + 0.5, z + 0.5)) continue;
          const m = Wd.material[z * Wd.W + x] || 'tile';
          const arr = groups[m] || (groups[m] = []);
          const n = (dx, dz) => !Wd.isWall(x + 0.5 + dx, z + 0.5 + dz);
          const VB = 3.0, VT = 0.0;
          const uvs = [[0, VB], [1, VB], [1, VT], [0, VT], [1, VT], [0, VT]];
          // 남쪽 면 (+z)
          if (n(0, 1)) addQuad(arr, [x, 0, z + 1], [x + 1, 0, z + 1], [x + 1, WH, z + 1], [x, WH, z + 1], uvs);
          // 북쪽 면 (-z)
          if (n(0, -1)) addQuad(arr, [x + 1, 0, z], [x, 0, z], [x, WH, z], [x + 1, WH, z], uvs);
          // 동쪽 면 (+x)
          if (n(1, 0)) addQuad(arr, [x + 1, 0, z + 1], [x + 1, 0, z], [x + 1, WH, z], [x + 1, WH, z + 1], uvs);
          // 서쪽 면 (-x)
          if (n(-1, 0)) addQuad(arr, [x, 0, z], [x, 0, z + 1], [x, WH, z + 1], [x, WH, z], uvs);
        }
      }
      this.groups = {};
      for (const m in groups) {
        const data = new Float32Array(groups[m]);
        const b = gl.createBuffer();
        gl.bindBuffer(gl.ARRAY_BUFFER, b);
        gl.bufferData(gl.ARRAY_BUFFER, data, gl.STATIC_DRAW);
        const canv = PT.Art.cv(PT.Art.TEX, PT.Art.TEX);
        // 재질 캔버스 재생성 (아틀라스에서 잘라오기)
        const atlas = PT.Art.atlas;
        const i = PT.Art.tileIndex[m] || 0, cols = 4;
        canv.getContext('2d').drawImage(atlas, (i % cols) * PT.Art.TEX, Math.floor(i / cols) * PT.Art.TEX, PT.Art.TEX, PT.Art.TEX, 0, 0, PT.Art.TEX, PT.Art.TEX);
        this.groups[m] = { buf: b, count: data.length / 5, tex: this.makeTexture(canv, true) };
      }
      // 바닥/천장
      const fcanvas = PT.Art.cv(128, 128);
      this.paintSimple(fcanvas, 'floor');
      this.floorTex = this.makeTexture(fcanvas, true);
      const ccanvas = PT.Art.cv(128, 128);
      this.paintSimple(ccanvas, 'ceil');
      this.ceilTex = this.makeTexture(ccanvas, true);
      const buildPlane = (y, uvScale) => {
        const data = [];
        const x0 = 0, z0 = 0, x1 = Wd.W, z1 = Wd.H;
        const s = uvScale;
        const quad = (ax, az, bx, bz) => {
          data.push(ax, y, az, ax / s, az / s, bx, y, az, bx / s, az / s, bx, y, bz, bx / s, bz / s,
            ax, y, az, ax / s, az / s, bx, y, bz, bx / s, bz / s, ax, y, bz, ax / s, bz / s);
        };
        quad(x0, z0, x1, z1);
        const b = gl.createBuffer();
        gl.bindBuffer(gl.ARRAY_BUFFER, b);
        gl.bufferData(gl.ARRAY_BUFFER, new Float32Array(data), gl.STATIC_DRAW);
        return { buf: b, count: 6 };
      };
      this.floor = buildPlane(0, 2.0);
      this.ceil = buildPlane(3.0, 2.0);
    }

    paintSimple(canvas, kind) {
      const ctx = canvas.getContext('2d');
      const atlas = PT.Art.atlas;
      const i = PT.Art.tileIndex[kind] || 0, cols = 4;
      ctx.drawImage(atlas, (i % cols) * PT.Art.TEX, Math.floor(i / cols) * PT.Art.TEX, PT.Art.TEX, PT.Art.TEX, 0, 0, 128, 128);
    }

    spriteTexture(src) {
      const key = src.nxKey || (src.nxKey = 's' + Math.random().toString(36).slice(2));
      if (this.tex[key]) return this.tex[key];
      const gl = this.gl;
      const t = gl.createTexture();
      gl.bindTexture(gl.TEXTURE_2D, t);
      gl.pixelStorei(gl.UNPACK_PREMULTIPLY_ALPHA_WEBGL, false);
      gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA, gl.RGBA, gl.UNSIGNED_BYTE, src);
      gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_S, gl.CLAMP_TO_EDGE);
      gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_T, gl.CLAMP_TO_EDGE);
      gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MIN_FILTER, gl.LINEAR_MIPMAP_LINEAR);
      gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MAG_FILTER, gl.LINEAR);
      gl.generateMipmap(gl.TEXTURE_2D);
      this.tex[key] = t;
      return t;
    }

    resize(w, h, scale) {
      const c = this.canvas;
      const rw = Math.max(2, Math.round(w * scale));
      const rh = Math.max(2, Math.round(h * scale));
      if (c.width !== rw || c.height !== rh) { c.width = rw; c.height = rh; }
      this.gl.viewport(0, 0, rw, rh);
      this.rw = rw; this.rh = rh;
    }

    render(sc, q) {
      const gl = this.gl;
      if (!this.ok) return;
      const W = this.rw || this.canvas.width, H = this.rh || this.canvas.height;
      gl.clearColor(sc.fog[0], sc.fog[1], sc.fog[2], 1);
      gl.clear(gl.COLOR_BUFFER_BIT | gl.DEPTH_BUFFER_BIT);
      const proj = mat4();
      perspective(proj, (sc.fov || 76) * Math.PI / 180, W / H, 0.06, 70);
      // view matrix
      const a = sc.cam.a, p = sc.cam.pitch || 0;
      const cp = Math.cos(p), sp = Math.sin(p);
      const fx = Math.sin(a) * cp, fy = sp, fz = -Math.cos(a) * cp;
      const rx = Math.cos(a), ry = 0, rz = Math.sin(a);
      const ux = -rz * fy, uy = cp, uz = rx * fy;
      const view = mat4();
      view[0] = rx; view[4] = ry; view[8] = rz; view[12] = -(rx * sc.cam.x + rz * sc.cam.z);
      view[1] = ux; view[5] = uy; view[9] = uz; view[13] = -(ux * sc.cam.x + uy * sc.cam.y + uz * sc.cam.z);
      view[2] = -fx; view[6] = -fy; view[10] = -fz; view[14] = (fx * sc.cam.x + fy * sc.cam.y + fz * sc.cam.z);
      view[3] = 0; view[7] = 0; view[11] = 0; view[15] = 1;
      const vp = mat4();
      mul(vp, proj, view);

      gl.useProgram(this.prog);
      gl.uniformMatrix4fv(this.u.uVP, false, vp);
      gl.uniform3f(this.u.uCam, sc.cam.x, sc.cam.y, sc.cam.z);
      const fd = [Math.sin(a) * Math.cos(p), Math.sin(p), -Math.cos(a) * Math.cos(p)];
      gl.uniform3f(this.u.uFlashDir, fd[0], fd[1], fd[2]);
      gl.uniform3f(this.u.uFog, sc.fog[0], sc.fog[1], sc.fog[2]);
      gl.uniform3f(this.u.uTint, sc.tint[0], sc.tint[1], sc.tint[2]);
      gl.uniform1f(this.u.uFlash, sc.flash);
      gl.uniform1f(this.u.uAmbient, sc.ambient);
      gl.uniform1f(this.u.uFlicker, sc.flicker);
      const L = sc.lights || [];
      const lp = [[0, 0, 0], [0, 0, 0], [0, 0, 0]];
      const lc = [[0, 0, 0], [0, 0, 0], [0, 0, 0]];
      const lr = [0.001, 0.001, 0.001];
      for (let i = 0; i < 3; i++) {
        if (L[i]) {
          lp[i] = [L[i].x, L[i].y == null ? 2.4 : L[i].y, L[i].z];
          const k = L[i].i == null ? 1 : L[i].i;
          lc[i] = [L[i].r * k, L[i].g * k, L[i].b * k];
          lr[i] = L[i].rad || 8;
        }
      }
      gl.uniform3fv(this.u.uL0, lp[0]); gl.uniform3fv(this.u.uL1, lp[1]); gl.uniform3fv(this.u.uL2, lp[2]);
      gl.uniform3fv(this.u.uC0, lc[0]); gl.uniform3fv(this.u.uC1, lc[1]); gl.uniform3fv(this.u.uC2, lc[2]);
      gl.uniform1f(this.u.uR0, lr[0]); gl.uniform1f(this.u.uR1, lr[1]); gl.uniform1f(this.u.uR2, lr[2]);
      gl.uniform1f(this.u.uAlpha, 1);

      const bindBuf = (b) => {
        gl.bindBuffer(gl.ARRAY_BUFFER, b);
        gl.enableVertexAttribArray(this.attr.pos);
        gl.vertexAttribPointer(this.attr.pos, 3, gl.FLOAT, false, 20, 0);
        gl.enableVertexAttribArray(this.attr.uv);
        gl.vertexAttribPointer(this.attr.uv, 2, gl.FLOAT, false, 20, 12);
      };

      // 바닥
      gl.activeTexture(gl.TEXTURE0);
      gl.bindTexture(gl.TEXTURE_2D, this.floorTex);
      gl.uniform1i(this.u.uTex, 0);
      bindBuf(this.floor.buf);
      gl.drawArrays(gl.TRIANGLES, 0, this.floor.count);
      // 천장
      gl.bindTexture(gl.TEXTURE_2D, this.ceilTex);
      bindBuf(this.ceil.buf);
      gl.drawArrays(gl.TRIANGLES, 0, this.ceil.count);
      // 벽
      for (const m in this.groups) {
        const g = this.groups[m];
        gl.bindTexture(gl.TEXTURE_2D, g.tex);
        bindBuf(g.buf);
        gl.drawArrays(gl.TRIANGLES, 0, g.count);
      }

      // 스프라이트
      const sprites = sc.sprites || [];
      sprites.sort((p, q2) => q2.dist - p.dist);
      gl.depthMask(false);
      gl.uniform1f(this.u.uAlpha, 1);
      for (const s of sprites) {
        if (s.alpha <= 0.01) continue;
        const tex = this.spriteTexture(s.img);
        const w = s.w || 1, h = s.h || 1;
        const x = s.x, z = s.z, y0 = s.y0 || 0;
        const rx = Math.cos(a), rz = Math.sin(a); // camera right in world
        const ax = x - rx * w / 2, az = z - rz * w / 2;
        const bx = x + rx * w / 2, bz = z + rz * w / 2;
        const data = [
          ax, y0, az, 0, 1, bx, y0, bz, 1, 1, bx, y0 + h, bz, 1, 0,
          ax, y0, az, 0, 1, bx, y0 + h, bz, 1, 0, ax, y0 + h, az, 0, 0,
        ];
        const b = this.sbuf || (this.sbuf = gl.createBuffer());
        gl.bindBuffer(gl.ARRAY_BUFFER, b);
        gl.bufferData(gl.ARRAY_BUFFER, new Float32Array(data), gl.DYNAMIC_DRAW);
        bindBuf(b);
        gl.bindTexture(gl.TEXTURE_2D, tex);
        const br = s.bright == null ? 0.8 : s.bright;
        gl.uniform3f(this.u.uTint, sc.tint[0] * br, sc.tint[1] * br, sc.tint[2] * br);
        gl.uniform1f(this.u.uFlash, s.flash == null ? sc.flash * 0.22 : s.flash);
        gl.uniform1f(this.u.uAlpha, Math.min(1, s.alpha));
        gl.drawArrays(gl.TRIANGLES, 0, 6);
        gl.uniform3f(this.u.uTint, sc.tint[0], sc.tint[1], sc.tint[2]);
        gl.uniform1f(this.u.uFlash, sc.flash);
      }
      gl.depthMask(true);
      gl.uniform1f(this.u.uAlpha, 1);
    }
  }

  PT.GL3D = GL3D;
})();
