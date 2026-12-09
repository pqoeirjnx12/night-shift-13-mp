/* =========================================================================
   야간 당직 : 13번 문  —  gl.js
   최소 수학/GL 유틸 (외부 라이브러리 없음)
   ========================================================================= */
window.NS = window.NS || {};
(function (NS) {
  'use strict';

  const M4 = {
    ident() { return new Float32Array([1,0,0,0, 0,1,0,0, 0,0,1,0, 0,0,0,1]); },
    mul(a, b, out) {
      out = out || new Float32Array(16);
      for (let c = 0; c < 4; c++) {
        for (let r = 0; r < 4; r++) {
          out[c * 4 + r] =
            a[r] * b[c * 4] + a[4 + r] * b[c * 4 + 1] +
            a[8 + r] * b[c * 4 + 2] + a[12 + r] * b[c * 4 + 3];
        }
      }
      return out;
    },
    perspective(fovy, aspect, near, far) {
      const f = 1 / Math.tan(fovy / 2), nf = 1 / (near - far);
      return new Float32Array([
        f / aspect, 0, 0, 0,
        0, f, 0, 0,
        0, 0, (far + near) * nf, -1,
        0, 0, 2 * far * near * nf, 0
      ]);
    },
    lookAt(eye, fwd, up) {
      // 오른손 좌표계, 카메라가 -z 를 바라봄
      let zx = -fwd[0], zy = -fwd[1], zz = -fwd[2];
      let zl = Math.hypot(zx, zy, zz) || 1; zx /= zl; zy /= zl; zz /= zl;
      let xx = up[1] * zz - up[2] * zy;
      let xy = up[2] * zx - up[0] * zz;
      let xz = up[0] * zy - up[1] * zx;
      let xl = Math.hypot(xx, xy, xz) || 1; xx /= xl; xy /= xl; xz /= xl;
      const yx = zy * xz - zz * xy, yy = zz * xx - zx * xz, yz = zx * xy - zy * xx;
      return new Float32Array([
        xx, yx, zx, 0,
        xy, yy, zy, 0,
        xz, yz, zz, 0,
        -(xx * eye[0] + xy * eye[1] + xz * eye[2]),
        -(yx * eye[0] + yy * eye[1] + yz * eye[2]),
        -(zx * eye[0] + zy * eye[1] + zz * eye[2]), 1
      ]);
    },
    trs(tx, ty, tz, ry, sx, sy, sz) {
      const c = Math.cos(ry), s = Math.sin(ry);
      sx = sx == null ? 1 : sx; sy = sy == null ? 1 : sy; sz = sz == null ? 1 : sz;
      return new Float32Array([
        c * sx, 0, -s * sx, 0,
        0, sy, 0, 0,
        s * sz, 0, c * sz, 0,
        tx, ty, tz, 1
      ]);
    },
    /* 모델 행렬의 회전+스케일 부분의 역전치 (법선용) */
    normalMat(m) {
      const a = m[0], b = m[1], c = m[2],
            d = m[4], e = m[5], f = m[6],
            g = m[8], h = m[9], i = m[10];
      const A = e * i - f * h, B = -(d * i - f * g), C = d * h - e * g;
      const det = a * A + b * B + c * C;
      if (Math.abs(det) < 1e-8) return new Float32Array([1,0,0, 0,1,0, 0,0,1]);
      const id = 1 / det;
      // inverse
      const i0 = A * id, i1 = -(b * i - c * h) * id, i2 = (b * f - c * e) * id;
      const i3 = B * id, i4 = (a * i - c * g) * id, i5 = -(a * f - c * d) * id;
      const i6 = C * id, i7 = -(a * h - b * g) * id, i8 = (a * e - b * d) * id;
      // transpose(inverse)
      return new Float32Array([i0, i3, i6, i1, i4, i7, i2, i5, i8]);
    }
  };

  const GL = {
    shader(gl, type, src, label) {
      const s = gl.createShader(type);
      gl.shaderSource(s, src);
      gl.compileShader(s);
      if (!gl.getShaderParameter(s, gl.COMPILE_STATUS)) {
        const log = gl.getShaderInfoLog(s);
        console.error('[shader ' + (label || '') + ']', log, '\n', src.split('\n').map((l, i) => (i + 1) + ': ' + l).join('\n'));
        throw new Error('shader compile: ' + log);
      }
      return s;
    },
    program(gl, vs, fs, label) {
      const p = gl.createProgram();
      gl.attachShader(p, GL.shader(gl, gl.VERTEX_SHADER, vs, label + '.vs'));
      gl.attachShader(p, GL.shader(gl, gl.FRAGMENT_SHADER, fs, label + '.fs'));
      gl.linkProgram(p);
      if (!gl.getProgramParameter(p, gl.LINK_STATUS)) {
        const log = gl.getProgramInfoLog(p);
        console.error('[link ' + label + ']', log);
        throw new Error('program link: ' + log);
      }
      const cache = {};
      p.u = (name) => {
        if (!(name in cache)) cache[name] = gl.getUniformLocation(p, name);
        return cache[name];
      };
      p.a = (name) => {
        const key = '@' + name;
        if (!(key in cache)) cache[key] = gl.getAttribLocation(p, name);
        return cache[key];
      };
      return p;
    },
    buffer(gl, data, target) {
      const b = gl.createBuffer();
      gl.bindBuffer(target || gl.ARRAY_BUFFER, b);
      gl.bufferData(target || gl.ARRAY_BUFFER, data, gl.STATIC_DRAW);
      return b;
    },
    texture(gl, w, h) {
      const t = gl.createTexture();
      gl.bindTexture(gl.TEXTURE_2D, t);
      gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA, w, h, 0, gl.RGBA, gl.UNSIGNED_BYTE, null);
      gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MIN_FILTER, gl.LINEAR);
      gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MAG_FILTER, gl.LINEAR);
      gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_S, gl.CLAMP_TO_EDGE);
      gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_T, gl.CLAMP_TO_EDGE);
      return t;
    }
  };

  NS.M4 = M4;
  NS.GL = GL;
})(window.NS);
