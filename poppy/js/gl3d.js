/* 플레이타임 : 블루 핸드 — Three.js WebGL 3D 렌더러 (입체 메쉬 · 실시간 조명 · 그랩팩 뷰모델) */
(function () {
  const PT = (window.PT = window.PT || {});
  const U = PT.U;
  const Wd = PT.World;

  class GL3D {
    constructor(canvas) {
      this.canvas = canvas;
      this.ok = false;
      this.name = 'WEBGL 3D';
      this.hands3d = true;
      this.mode3d = true;
      if (!window.THREE || !PT.Models || !PT.Models.ready) return;
      // WebGL 사용 가능 여부를 먼저 확인 (불가능하면 조용히 2D 폴백으로)
      try {
        const probe = document.createElement('canvas');
        const glp = probe.getContext('webgl2') || probe.getContext('webgl') || probe.getContext('experimental-webgl');
        if (!glp) return;
        const lose = glp.getExtension('WEBGL_lose_context');
        if (lose) lose.loseContext();
      } catch (e) {
        return;
      }
      let renderer;
      try {
        renderer = new THREE.WebGLRenderer({ canvas, antialias: false, alpha: false, powerPreference: 'high-performance', stencil: false });
      } catch (e) {
        return;
      }
      if (!renderer) return;
      this.renderer = renderer;
      renderer.setClearColor(0x05080d, 1);
      renderer.autoClear = false;
      renderer.outputEncoding = THREE.sRGBEncoding;
      renderer.toneMapping = THREE.ACESFilmicToneMapping;
      renderer.toneMappingExposure = 1.05;
      // [v3] 실시간 그림자 (손전등 스포트라이트 섀도우 맵) + 접지 블롭 섀도우
      try {
        renderer.shadowMap.enabled = true;
        renderer.shadowMap.type = THREE.PCFSoftShadowMap;
      } catch (e) {}
      this.shadowsOn = true;
      this.scene = new THREE.Scene();
      this.camera = new THREE.PerspectiveCamera(78, 1, 0.05, 90);
      this.camera.rotation.order = 'YXZ';
      this.handScene = new THREE.Scene();
      this.handCam = new THREE.PerspectiveCamera(78, 1, 0.02, 4);
      this.clock = 0;
      this.ok = true;

      this.texCache = {};
      this.sprites = null;
      this.props = [];
      this.allies = new Map();
      this.others = new Map();
      this.monster = null;
      this.peekGroup = null;
      this.toyObj = null;

      PT.Art.buildAtlas();
      this.buildEnvironment();
      this.buildLights();
      this.buildVolumetric();
      this.buildHands();
      this.buildParticles();
    }

    /* ---------------- [v3] 적응형 그림자 품질 ---------------- */
    setShadows(on) {
      if (!this.renderer || this.shadowsOn === !!on) return;
      this.shadowsOn = !!on;
      try {
        this.renderer.shadowMap.enabled = !!on;
        if (this.flash) this.flash.castShadow = !!on;
        this.scene.traverse((o) => {
          if (o.material) {
            const ms = Array.isArray(o.material) ? o.material : [o.material];
            for (const m of ms) m.needsUpdate = true;
          }
        });
      } catch (e) {}
    }

    setShadow(obj, cast, recv) {
      if (!obj) return;
      obj.traverse((o) => {
        if (o.isMesh && o.material && !o.material.isSpriteMaterial) {
          if (cast) o.castShadow = true;
          if (recv) o.receiveShadow = true;
        }
      });
    }

    /* ---------------- 텍스처 ---------------- */
    tileTexture(name) {
      if (this.texCache[name]) return this.texCache[name];
      const atlas = PT.Art.atlas;
      const T = PT.Art.TEX;
      const i = PT.Art.tileIndex[name] == null ? 0 : PT.Art.tileIndex[name];
      const cols = 4;
      const c = document.createElement('canvas');
      c.width = T; c.height = T;
      const ctx = c.getContext('2d');
      ctx.drawImage(atlas, (i % cols) * T, Math.floor(i / cols) * T, T, T, 0, 0, T, T);
      const t = new THREE.CanvasTexture(c);
      t.wrapS = t.wrapT = THREE.RepeatWrapping;
      t.encoding = THREE.sRGBEncoding;
      t.anisotropy = 2;
      this.texCache[name] = t;
      return t;
    }

    /* ---------------- 절차적 벽 텍스처 ---------------- */
    wallTexture(name) {
      const key = 'W:' + name;
      if (this.texCache[key]) return this.texCache[key];
      const S = 128;
      const c = document.createElement('canvas');
      c.width = S; c.height = S;
      const x = c.getContext('2d');
      let sd = 11;
      for (const ch of name) sd = (sd * 33 + ch.charCodeAt(0)) % 99991;
      const r = (() => { let v = sd || 7; return () => { v = (v * 1664525 + 1013904223) >>> 0; return v / 4294967296; }; })();
      if (name === 'exitwall') {
        x.fillStyle = '#464d4e'; x.fillRect(0, 0, S, S);
        for (let i = 0; i < 320; i++) {
          const px = r() * S, py = r() * S, s2 = 1 + r() * 7;
          x.fillStyle = r() > 0.5 ? 'rgba(120,128,126,' + (0.03 + r() * 0.12) + ')' : 'rgba(18,22,22,' + (0.05 + r() * 0.18) + ')';
          x.fillRect(px, py, s2, s2 * (0.4 + r()));
        }
        // 패널 이음새
        x.strokeStyle = 'rgba(12,16,16,0.55)'; x.lineWidth = 2;
        x.beginPath(); x.moveTo(0, S * 0.52); x.lineTo(S, S * 0.52); x.stroke();
        x.beginPath(); x.moveTo(S * 0.5, 0); x.lineTo(S * 0.5, S); x.stroke();
        // 아래 위험 표시 띠
        x.save(); x.beginPath(); x.rect(0, S - 16, S, 16); x.clip();
        x.fillStyle = '#c8a12a'; x.fillRect(0, S - 16, S, 16);
        x.fillStyle = '#161614';
        for (let i = -16; i < S + 16; i += 14) { x.beginPath(); x.moveTo(i, S); x.lineTo(i + 7, S); x.lineTo(i + 15, S - 16); x.lineTo(i + 8, S - 16); x.closePath(); x.fill(); }
        x.restore();
        // 녹 자국
        for (let i = 0; i < 10; i++) {
          x.fillStyle = 'rgba(96,58,32,' + (0.05 + r() * 0.16) + ')';
          const px = r() * S, py = r() * S * 0.8;
          x.beginPath(); x.ellipse(px, py, 2 + r() * 8, 6 + r() * 22, 0, 0, 7); x.fill();
        }
      } else if (name === 'ventwall') {
        x.fillStyle = '#3b4243'; x.fillRect(0, 0, S, S);
        for (let i = 0; i < 260; i++) {
          x.fillStyle = r() > 0.5 ? 'rgba(150,168,170,' + (0.02 + r() * 0.1) + ')' : 'rgba(10,14,14,' + (0.05 + r() * 0.2) + ')';
          x.fillRect(r() * S, r() * S, 1 + r() * 5, 1 + r() * 3);
        }
        // 리벳
        for (let gy = 12; gy < S; gy += 32) for (let gx = 12; gx < S; gx += 32) {
          x.fillStyle = 'rgba(30,36,36,0.9)'; x.beginPath(); x.arc(gx, gy, 2.6, 0, 7); x.fill();
          x.fillStyle = 'rgba(180,196,196,0.25)'; x.beginPath(); x.arc(gx - 0.7, gy - 0.7, 1.2, 0, 7); x.fill();
        }
        x.strokeStyle = 'rgba(14,18,18,0.6)'; x.lineWidth = 3;
        x.beginPath(); x.moveTo(0, S * 0.5); x.lineTo(S, S * 0.5); x.stroke();
      } else {
        x.fillStyle = '#3f4649'; x.fillRect(0, 0, S, S);
        for (let i = 0; i < 200; i++) { x.fillStyle = 'rgba(0,0,0,' + (0.04 + r() * 0.2) + ')'; x.fillRect(r() * S, r() * S, 1 + r() * 6, 1 + r() * 3); }
      }
      const t = new THREE.CanvasTexture(c);
      t.wrapS = t.wrapT = THREE.RepeatWrapping;
      t.encoding = THREE.sRGBEncoding;
      t.anisotropy = 2;
      this.texCache[key] = t;
      return t;
    }

    materialTexture(m) {
      if (m === 'exit' || m === 'shutter') return this.wallTexture('exitwall');
      if (m === 'vent' || m === 'door') return this.wallTexture('ventwall');
      return this.tileTexture(m);
    }

    /* ---------------- 환경 ---------------- */
    buildEnvironment() {
      const MT = PT.Models.materials();
      const scene = this.scene;
      const W = Wd.W, H = Wd.H, WH = 3.0;

      // 벽 (재질별 병합 지오메트리)
      const groups = {};
      const addQuad = (arr, a, b, c, d, uv, n) => {
        const verts = [a, b, c, a, c, d];
        const uvs = [uv[0], uv[1], uv[2], uv[0], uv[2], uv[3]];
        for (let i = 0; i < 6; i++) {
          arr.pos.push(verts[i][0], verts[i][1], verts[i][2]);
          arr.uv.push(uvs[i][0], uvs[i][1]);
          arr.nor.push(n[0], n[1], n[2]);
        }
      };
      const nx = (dx, dz) => !Wd.isWall(0.5 + dx, 0.5 + dz);
      for (let z = 0; z < H; z++) {
        for (let x = 0; x < W; x++) {
          if (!Wd.isWall(x + 0.5, z + 0.5)) continue;
          const m = Wd.material[z * W + x] || 'lobby';
          const arr = groups[m] || (groups[m] = { pos: [], uv: [], nor: [] });
          const open = (dx, dz) => !Wd.isWall(x + 0.5 + dx, z + 0.5 + dz);
          // 재질별 타일 크기 (큰 무늬는 2m, 일반은 1m) + 칸마다 미세한 오프셋으로 반복감 완화
          const big = (m === 'exit' || m === 'vent' || m === 'shutter' || m === 'door');
          const span = big ? 0.5 : 1;
          const vSpan = m === 'exit' || m === 'shutter' ? 1 : m === 'vent' || m === 'door' ? 1.5 : WH;
          let hsh = ((x * 73856093) ^ (z * 19349663)) >>> 0;
          const jU = ((hsh % 101) / 101) * span * 0.5;
          const u0 = jU, u1 = jU + span, v1 = vSpan, v0 = 0;
          const uvS = [[u0, v1], [u1, v1], [u1, v0], [u0, v0]];
          if (open(0, 1)) addQuad(arr, [x, 0, z + 1], [x + 1, 0, z + 1], [x + 1, WH, z + 1], [x, WH, z + 1], uvS, [0, 0, 1]);
          if (open(0, -1)) addQuad(arr, [x + 1, 0, z], [x, 0, z], [x, WH, z], [x + 1, WH, z], uvS, [0, 0, -1]);
          if (open(1, 0)) addQuad(arr, [x + 1, 0, z + 1], [x + 1, 0, z], [x + 1, WH, z], [x + 1, WH, z + 1], uvS, [1, 0, 0]);
          if (open(-1, 0)) addQuad(arr, [x, 0, z], [x, 0, z + 1], [x, WH, z + 1], [x, WH, z], uvS, [-1, 0, 0]);
        }
      }
      this.wallMats = {};
      for (const m in groups) {
        const g = groups[m];
        const geo = new THREE.BufferGeometry();
        geo.setAttribute('position', new THREE.BufferAttribute(new Float32Array(g.pos), 3));
        geo.setAttribute('uv', new THREE.BufferAttribute(new Float32Array(g.uv), 2));
        geo.setAttribute('normal', new THREE.BufferAttribute(new Float32Array(g.nor), 3));
        const mat = new THREE.MeshLambertMaterial({ map: this.materialTexture(m), color: m === 'exit' || m === 'vent' ? 0x9aa1a2 : 0x9aa4a9 });
        // 벽 상단 어둡게 하는 세로 그라디언트는 정점 색으로
        const colors = new Float32Array(g.pos.length);
        for (let i = 0; i < g.pos.length; i += 3) {
          const y = g.pos[i + 1];
          const k = 0.62 + 0.38 * Math.min(1, y / 2.2);
          colors[i] = k; colors[i + 1] = k; colors[i + 2] = k;
        }
        geo.setAttribute('color', new THREE.BufferAttribute(colors, 3));
        mat.vertexColors = true;
        const mesh = new THREE.Mesh(geo, mat);
        mesh.frustumCulled = false;
        mesh.receiveShadow = true;
        scene.add(mesh);
        this.wallMats[m] = mesh;
      }

      // 바닥
      const floorT = this.tileTexture('floor');
      floorT.repeat.set(W / 2, H / 2);
      const floorGeo = new THREE.PlaneGeometry(W, H);
      floorGeo.rotateX(-Math.PI / 2);
      const floor = new THREE.Mesh(floorGeo, new THREE.MeshLambertMaterial({ map: floorT, color: 0x8e979b }));
      floor.position.set(W / 2, 0, H / 2);
      floor.receiveShadow = true;
      scene.add(floor);

      // 천장
      const ceilT = this.tileTexture('ceil');
      ceilT.repeat.set(W / 2, H / 2);
      const ceilGeo = new THREE.PlaneGeometry(W, H);
      ceilGeo.rotateX(Math.PI / 2);
      const ceil = new THREE.Mesh(ceilGeo, new THREE.MeshLambertMaterial({ map: ceilT, color: 0x6f787c }));
      ceil.position.set(W / 2, WH, H / 2);
      scene.add(ceil);

      // ---- [v3] 바닥 물·기름 웅덩이 (반사감) ----
      {
        const puddleGeo = new THREE.CircleGeometry(1, 22);
        puddleGeo.rotateX(-Math.PI / 2);
        const puddleMat = new THREE.MeshPhongMaterial({ color: 0x0a0f12, specular: 0xcfe6ff, shininess: 150, transparent: true, opacity: 0.64, depthWrite: false });
        const glowGeo = new THREE.CircleGeometry(1, 20);
        glowGeo.rotateX(-Math.PI / 2);
        const spots = [
          [21.6, 29.6, 1.5, 0.85, 0xffd98a], [26.2, 25.2, 1.1, 0.65, 0x6fc8ff],
          [7.2, 29.2, 1.4, 0.8, 0xffb65a], [10.0, 25.8, 0.9, 0.55, 0xffa040],
          [37.6, 28.2, 1.7, 0.95, 0x8fd8ff], [39.6, 24.8, 1.0, 0.55, 0xff8a70],
          [24.2, 16.2, 1.35, 0.75, 0x8fe8d0], [21.4, 13.2, 1.0, 0.6, 0x8fe8d0],
          [27.4, 6.7, 0.85, 0.45, 0xff6a4a], [37.2, 8.4, 1.2, 0.65, 0x7fe0b0], [40.2, 11.2, 1.0, 0.55, 0xffd28a],
        ];
        for (const s of spots) {
          if (Wd.isWall(s[0], s[1])) continue;
          const p = new THREE.Mesh(puddleGeo, puddleMat);
          p.position.set(s[0], 0.011, s[1]);
          p.scale.set(s[2], 1, s[3]);
          p.rotation.y = (s[0] * 1.7 + s[1]) % 6.28;
          p.renderOrder = 1;
          this.scene.add(p);
          // 조명이 물기·기름에 번져 반사되는 느낌 (가산 글로우)
          const gl = new THREE.Mesh(glowGeo, new THREE.MeshBasicMaterial({
            map: PT.Models.glowTex('rgba(255,255,255,0.9)'), color: s[4], transparent: true, opacity: 0.22,
            blending: THREE.AdditiveBlending, depthWrite: false, fog: false,
          }));
          gl.position.set(s[0] + 0.06, 0.0125, s[1] + 0.05);
          gl.scale.set(s[2] * 0.72, 1, s[3] * 0.72);
          gl.rotation.y = p.rotation.y;
          gl.renderOrder = 2;
          this.scene.add(gl);
        }
      }

      // ---- 설비 디테일: 천장 배관 ----
      const pipe = (x0, z0, x1, z1, y, r, mat) => {
        const len = Math.hypot(x1 - x0, z1 - z0);
        const g = new THREE.CylinderGeometry(r, r, len, 8);
        g.rotateZ(Math.PI / 2);
        const m = new THREE.Mesh(g, mat);
        m.position.set((x0 + x1) / 2, y, (z0 + z1) / 2);
        m.rotation.y = -Math.atan2(z1 - z0, x1 - x0);
        scene.add(m);
        return m;
      };
      const MT2 = new THREE.MeshPhongMaterial({ color: 0x394246, map: PT.Models.metalTex(), shininess: 30, specular: 0x333a3e });
      const rustP = new THREE.MeshLambertMaterial({ color: 0x4a3122, map: PT.Models.metalTex() });
      pipe(16.4, 35.3, 30.2, 35.3, 2.78, 0.075, MT2);
      pipe(16.4, 34.9, 30.2, 34.9, 2.74, 0.045, rustP);
      pipe(2.3, 32.8, 12.2, 32.8, 2.8, 0.07, MT2);
      pipe(2.3, 32.45, 12.2, 32.45, 2.76, 0.05, rustP);
      pipe(33.2, 34.8, 43.2, 34.8, 2.8, 0.08, MT2);
      pipe(33.2, 34.4, 43.2, 34.4, 2.76, 0.05, new THREE.MeshLambertMaterial({ color: 0x3c4649, map: PT.Models.metalTex() }));
      pipe(16.3, 9.3, 30.2, 9.3, 2.8, 0.07, MT2);
      pipe(16.3, 9.7, 30.2, 9.7, 2.76, 0.045, rustP);
      pipe(20.2, 2.4, 20.2, 8.2, 2.72, 0.06, MT2);
      // 배관 지지대
      for (let i = 0; i < 6; i++) {
        const br = new THREE.Mesh(new THREE.BoxGeometry(0.06, 0.2, 0.22), MT2);
        br.position.set(18 + i * 2.4, 2.9, 35.3);
        scene.add(br);
      }
      // 배관 밸브
      for (const p of [[6.5, 32.8, 2.78], [38.5, 34.8, 2.78], [22.5, 9.3, 2.78]]) {
        const wheel = new THREE.Mesh(new THREE.TorusGeometry(0.1, 0.022, 5, 12), rustP);
        wheel.position.set(p[0], p[1] - 0.1, p[2]);
        wheel.rotation.x = Math.PI / 2;
        scene.add(wheel);
      }

      // ---- 늘어진 전선 케이블 ----
      const cable = (pts, r) => {
        const cv = new THREE.CatmullRomCurve3(pts.map((p) => new THREE.Vector3(p[0], p[1], p[2])));
        const m = new THREE.Mesh(new THREE.TubeGeometry(cv, 18, r || 0.018, 5, false), new THREE.MeshLambertMaterial({ color: 0x0b0e11 }));
        scene.add(m);
      };
      cable([[17.2, 2.92, 30.0], [19.0, 2.5, 30.4], [21.0, 2.34, 30.1], [23.2, 2.52, 30.6]]);
      cable([[25.4, 2.92, 24.5], [27.2, 2.46, 24.2], [29.2, 2.36, 24.6], [30.4, 2.7, 24.3]]);
      cable([[4.0, 2.9, 22.0], [6.2, 2.3, 22.4], [8.6, 2.44, 21.9]]);
      cable([[34.2, 2.9, 26.0], [36.4, 2.36, 26.4], [38.8, 2.3, 26.0], [41.4, 2.5, 26.5]]);
      cable([[26.0, 2.9, 12.0], [27.4, 2.3, 12.4], [29.0, 2.42, 12.0]]);
      cable([[21.0, 2.7, 4.4], [22.6, 2.28, 4.8], [24.6, 2.36, 4.4]]);

      // ---- 부서진 문 (탈출구 옆) ----
      {
        const door = new THREE.Group();
        const panel = new THREE.Mesh(new THREE.BoxGeometry(1.0, 2.0, 0.07), new THREE.MeshPhongMaterial({ color: 0x4b5559, map: PT.Models.metalTex(), shininess: 26 }));
        door.add(panel);
        door.add(new THREE.Mesh(new THREE.BoxGeometry(0.9, 0.14, 0.09), new THREE.MeshLambertMaterial({ color: 0xc8a12a }), 0, -0.6, 0.01));
        const handle = new THREE.Mesh(new THREE.CylinderGeometry(0.02, 0.02, 0.16, 6), MT2);
        handle.position.set(0.34, -0.05, 0.06);
        door.add(handle);
        door.position.set(43.0, 1.05, 8.3);
        door.rotation.y = Math.PI * 0.62;
        door.rotation.z = 0.16;
        scene.add(door);
        // 떨어진 경첩 조각
        const hinge = new THREE.Mesh(new THREE.BoxGeometry(0.09, 0.24, 0.06), MT2);
        hinge.position.set(43.3, 1.55, 8.9);
        hinge.rotation.set(0.4, 0.5, 0.2);
        scene.add(hinge);
      }

      // ---- 바닥 잔해 · 종이 조각 ----
      {
        const r = (s => { let x = s; return () => { x = (x * 1664525 + 1013904223) >>> 0; return x / 4294967296; }; })(911);
        const paper = new THREE.MeshLambertMaterial({ color: 0x8f8a76, side: THREE.DoubleSide });
        for (let i = 0; i < 26; i++) {
          const x = 16.6 + r() * 13.2, z = 22.6 + r() * 12.4;
          if (Wd.isWall(x, z)) continue;
          const p = new THREE.Mesh(new THREE.PlaneGeometry(0.16 + r() * 0.12, 0.2 + r() * 0.14), paper);
          p.rotation.set(-Math.PI / 2, 0, r() * 6.28);
          p.position.set(x, 0.014, z);
          scene.add(p);
        }
        const bolt = new THREE.MeshLambertMaterial({ color: 0x5a6266 });
        for (let i = 0; i < 18; i++) {
          const x = 33.4 + r() * 9.6, z = 4.4 + r() * 11.2;
          if (Wd.isWall(x, z)) continue;
          const b = new THREE.Mesh(new THREE.CylinderGeometry(0.022, 0.022, 0.05, 6), bolt);
          b.position.set(x, 0.026, z);
          b.rotation.set(r() * 3, r() * 3, 0);
          scene.add(b);
        }
      }

      // ---- 천장 보 · 덕트 (천장이 비지 않게) ----
      {
        const beamMat = new THREE.MeshLambertMaterial({ color: 0x1b1f21 });
        const beamGeo = new THREE.BoxGeometry(W, 0.26, 0.3);
        for (let z = 3; z < H - 1; z += 4) {
          const b = new THREE.Mesh(beamGeo, beamMat);
          b.position.set(W / 2, 2.86, z);
          scene.add(b);
        }
        const beamGeo2 = new THREE.BoxGeometry(0.3, 0.26, H);
        for (let x = 3; x < W - 1; x += 6) {
          const b = new THREE.Mesh(beamGeo2, beamMat);
          b.position.set(x, 2.84, H / 2);
          scene.add(b);
        }
        // 환기 덕트 (창고)
        const ductMat = new THREE.MeshPhongMaterial({ color: 0x59666b, map: PT.Models.metalTex(), shininess: 24, specular: 0x2e3639 });
        const duct = new THREE.Mesh(new THREE.BoxGeometry(0.7, 0.5, 12), ductMat);
        duct.position.set(41.6, 2.6, 27.5);
        scene.add(duct);
        for (let i = 0; i < 6; i++) {
          const band = new THREE.Mesh(new THREE.BoxGeometry(0.76, 0.56, 0.08), MT2);
          band.position.set(41.6, 2.6, 22.2 + i * 2.15);
          scene.add(band);
        }
        const duct2 = new THREE.Mesh(new THREE.BoxGeometry(12, 0.42, 0.6), ductMat);
        duct2.position.set(23, 2.62, 10.2);
        scene.add(duct2);
        for (let i = 0; i < 5; i++) {
          const band = new THREE.Mesh(new THREE.BoxGeometry(0.08, 0.48, 0.66), MT2);
          band.position.set(17.8 + i * 2.4, 2.62, 10.2);
          scene.add(band);
        }
        // 매달린 안전 표지판
        const signC = document.createElement('canvas');
        signC.width = 128; signC.height = 64;
        const sc2 = signC.getContext('2d');
        sc2.fillStyle = '#c8a12a'; sc2.fillRect(0, 0, 128, 64);
        sc2.fillStyle = '#141414'; sc2.font = 'bold 26px Pretendard, sans-serif'; sc2.textAlign = 'center';
        sc2.fillText('주의', 64, 30); sc2.font = 'bold 15px Pretendard, sans-serif'; sc2.fillText('출입금지', 64, 52);
        const signT2 = new THREE.CanvasTexture(signC);
        signT2.encoding = THREE.sRGBEncoding;
        for (const p of [[33.2, 1.9, 21.7], [20.4, 1.95, 8.9]]) {
          const sg = new THREE.Mesh(new THREE.PlaneGeometry(0.6, 0.3), new THREE.MeshBasicMaterial({ map: signT2, side: THREE.DoubleSide }));
          sg.position.set(p[0], p[1], p[2]);
          sg.rotation.y = p[2] > 15 ? 0 : Math.PI;
          scene.add(sg);
        }
      }

      // ---- 벽가 잔돌 · 상자 · 통 (벽을 따라 배치) ----
      {
        const free = (x, z) => !Wd.isWall(x, z) && !Wd.props.some((p) => p.solid && Math.abs(p.x - x) < 0.9 && Math.abs(p.z - z) < 0.9);
        const r = (s2 => { let v = s2; return () => { v = (v * 1103515245 + 12345) >>> 0; return v / 4294967296; }; })(1234);
        const zones = [[17, 23, 29, 34], [3, 21, 11, 32], [34, 21, 42, 34], [17, 10, 29, 18], [34, 5, 42, 15]];
        let placed = 0;
        for (const zn of zones) {
          for (let i = 0; i < 22 && placed < 26; i++) {
            const x = zn[0] + r() * (zn[2] - zn[0]);
            const z = zn[1] + r() * (zn[3] - zn[1]);
            if (!free(x, z)) continue;
            // 벽에 붙어 있는 자리만
            let nearWall = false;
            for (const [dx, dz] of [[1, 0], [-1, 0], [0, 1], [0, -1]]) if (Wd.isWall(x + dx * 1.1, z + dz * 1.1)) nearWall = true;
            if (!nearWall) continue;
            const kind = r();
            let api;
            if (kind < 0.45) api = PT.Models.prop('crate', { s: 0.85 });
            else if (kind < 0.75) api = PT.Models.prop('barrel', {});
            else api = PT.Models.prop('pallet', {});
            api.obj.position.set(x, 0, z);
            api.obj.rotation.y = r() * 6.28;
            this.setShadow(api.obj, true, true);
            const bl = PT.Models.blob(0.5);
            bl.scale.set(kind < 0.45 ? 1.25 : kind < 0.75 ? 0.85 : 1.25, 1, kind < 0.45 ? 1.15 : kind < 0.75 ? 0.85 : 0.95);
            bl.position.set(x, 0.013, z);
            scene.add(bl);
            scene.add(api.obj);
            this.props.push({ api, pr: { type: 'static' }, state: null, stateFn: () => null });
            placed++;
          }
        }
        // 기름 자국 · 피 웅덩이
        const stainC = document.createElement('canvas');
        stainC.width = 64; stainC.height = 64;
        const sx = stainC.getContext('2d');
        const gs = sx.createRadialGradient(32, 32, 3, 32, 32, 30);
        gs.addColorStop(0, 'rgba(20,10,8,0.85)'); gs.addColorStop(0.7, 'rgba(28,16,10,0.35)'); gs.addColorStop(1, 'rgba(0,0,0,0)');
        sx.fillStyle = gs; sx.fillRect(0, 0, 64, 64);
        const stainT = new THREE.CanvasTexture(stainC);
        stainT.encoding = THREE.sRGBEncoding;
        const stainMat = new THREE.MeshBasicMaterial({ map: stainT, transparent: true, depthWrite: false });
        for (let i = 0; i < 20; i++) {
          const x = 3 + r() * 40, z = 3 + r() * 32;
          if (Wd.isWall(x, z)) continue;
          const pl = new THREE.Mesh(new THREE.PlaneGeometry(0.8 + r() * 1.6, 0.8 + r() * 1.4), stainMat);
          pl.rotation.x = -Math.PI / 2;
          pl.rotation.z = r() * 6.28;
          pl.position.set(x, 0.008, z);
          scene.add(pl);
        }
      }

      // ---- 회전 경고등 ----
      this.beacons = [];
      const beaconSpots = [[20.6, 9.9, 0xff3a2a], [43.0, 10.5, 0xff5a2a], [22.8, 20.6, 0xff3a2a], [31.8, 27.4, 0xffb23a], [14.6, 27.2, 0xffb23a]];
      for (const b of beaconSpots) {
        const g = PT.Models.warningBeacon(b[2]);
        g.position.set(b[0], 2.72, b[1]);
        scene.add(g);
        this.beacons.push(g);
      }

      // ---- 프롭 인스턴스 ----
      const stateOf = (pr) => {
        const G = PT.G || {};
        switch (pr.type) {
          case 'powerpole': {
            const pole = Wd.poles.find((q) => q.id === pr.poleId);
            if (!pole) return { latched: false };
            const c = G.circuits && G.circuits[pole.pair];
            const latched = !!(c && (c.done || c[pole.side === 0 ? 'blue' : 'red']));
            return { latched };
          }
          case 'socket': return { done: !!G.socketDone };
          case 'scanner': return { done: !!G.scannerDone };
          case 'lever': return { done: !!G.leverPulled };
          case 'exitshutter': return { open: !!G.exitOpen };
          case 'ventgate': return { open: !!G.ventGateOpen };
          case 'ventdoor': return { closed: !!G.ventDoorClosed };
          case 'part': {
            const mk = G.make || {};
            const lit = !!G.powered && !!G.socketDone && !!(mk.done || (mk.seq || []).slice(0, mk.idx || 0).includes(pr.partId));
            return { lit };
          }
          case 'codemonitor': return G.make ? { seq: G.make.seq, idx: G.make.idx, done: !!G.make.done } : null;
          case 'makelever': return G.make ? { ready: !!G.make.done, done: !!G.make.leverPulled } : null;
          case 'press': return G.make ? { slam: !!G.make.leverPulled, slamT: G.make.leverT } : null;
          case 'conveyor': {
            const isAsm = Math.abs(pr.x - 27.5) < 0.25 && Math.abs(pr.z - 17.6) < 0.25;
            const run = isAsm ? (G.socketDone ? (G.make && G.make.leverPulled ? 2.4 : 0.75) : 0.05) : 0.7;
            return { run };
          }
          case 'dropcrate': return { drop: G.crateDropped ? (G.crateFall || 0) : -1, hang: !!G.ventChase && !G.crateDropped };
          default: return null;
        }
      };
      for (let i = 0; i < Wd.props.length; i++) {
        const pr = Wd.props[i];
        if (pr.type === 'beacon') continue;
        let opt = { s: pr.s || 1, seed: i * 37 + 11 };
        if (pr.type === 'powerpole') {
          const pole = Wd.poles.find((q) => q.id === pr.poleId);
          if (!pole) continue;
          opt.side = pole.side;
        }
        let api;
        try {
          api = PT.Models.prop(pr.type, opt);
        } catch (e) {
          console.warn('prop3d', pr.type, e);
          continue;
        }
        if (!api) continue;
        const obj = api.obj;
        obj.position.set(pr.x, pr.y0 || 0, pr.z);
        // 벽 부착형은 열린 쪽을 바라보게
        if (pr.type === 'poster' || pr.type === 'handprint') {
          let best = 0, bestD = -1;
          for (const [dx, dz] of [[0, 1], [0, -1], [1, 0], [-1, 0]]) {
            let d = 0;
            for (let k = 1; k <= 3; k++) {
              if (Wd.isWall(pr.x + dx * k * 0.6, pr.z + dz * k * 0.6)) break;
              d += 1;
            }
            if (d > bestD) { bestD = d; best = Math.atan2(dx, dz); }
          }
          obj.rotation.y = best;
        } else if (pr.type === 'statue') {
          obj.rotation.y = Math.PI;
        } else if (pr.type === 'lever') {
          obj.rotation.y = -Math.PI / 2;
        } else if (pr.type === 'exitshutter' || pr.type === 'ventdoor' || pr.type === 'ventgate') {
          // 벽을 따라 정렬
          if (Math.abs(pr.x - 43.55) < 0.4) obj.rotation.y = Math.PI / 2;
          else if (Math.abs(pr.x - 34.5) < 0.5) obj.rotation.y = Math.PI / 2;
          else if (pr.type === 'ventgate') obj.rotation.y = 0;
        }
        obj.userData.propIndex = i;
        this.setShadow(obj, true, true);
        if (pr.solid && (pr.y0 || 0) < 0.1 && pr.type !== 'statue') {
          const bl = PT.Models.blob(0.5);
          const hw = pr.solid[0], hd = pr.solid[1];
          bl.scale.set(Math.max(0.5, hw * 2.3), 1, Math.max(0.5, hd * 2.3));
          bl.position.set(pr.x, 0.013, pr.z);
          this.scene.add(bl);
        }
        this.scene.add(obj);
        this.props.push({ api, pr, state: stateOf(pr), stateFn: stateOf });
      }

      // 조명 기구
      this.lampSprites = [];
      for (const l of Wd.lamps) {
        const api = PT.Models.prop('lamp', {});
        api.obj.position.set(l.x, 2.9, l.z);
        this.scene.add(api.obj);
        const spr = new THREE.Sprite(new THREE.SpriteMaterial({
          map: PT.Models.glowTex('rgba(255,240,200,0.95)'), color: new THREE.Color(l.c[0], l.c[1], l.c[2]),
          transparent: true, blending: THREE.AdditiveBlending, depthWrite: false, opacity: 0.6,
        }));
        spr.scale.set(2.6, 1.5, 1);
        spr.position.set(l.x, 2.78, l.z);
        this.scene.add(spr);
        this.lampSprites.push({ l, spr });
      }

      // 동상 앞 안내 표지판
      {
        const c = document.createElement('canvas');
        c.width = 256; c.height = 96;
        const ctx = c.getContext('2d');
        ctx.fillStyle = '#101820'; ctx.fillRect(0, 0, 256, 96);
        ctx.strokeStyle = '#c8a12a'; ctx.lineWidth = 4; ctx.strokeRect(3, 3, 250, 90);
        ctx.fillStyle = '#e8d9a8'; ctx.font = 'bold 30px Pretendard, sans-serif'; ctx.textAlign = 'center';
        ctx.fillText('PLAYTIME', 128, 42);
        ctx.fillStyle = '#8fa6b4'; ctx.font = '16px Pretendard, sans-serif';
        ctx.fillText('TOY FACTORY · 1994', 128, 70);
        const t = new THREE.CanvasTexture(c);
        t.encoding = THREE.sRGBEncoding;
        const sign = new THREE.Mesh(new THREE.PlaneGeometry(1.0, 0.38), new THREE.MeshBasicMaterial({ map: t }));
        sign.position.set(23.0, 1.05, 26.4);
        sign.rotation.y = Math.PI;
        this.scene.add(sign);
      }
    }

    /* ---------------- 조명 ---------------- */
    buildLights() {
      const scene = this.scene;
      this.ambient = new THREE.AmbientLight(0xffffff, 0.5);
      scene.add(this.ambient);
      this.hemi = new THREE.HemisphereLight(0x93b6c4, 0x1a1712, 0.45);
      scene.add(this.hemi);
      this.points = [];
      for (let i = 0; i < 3; i++) {
        const p = new THREE.PointLight(0xffe6b0, 0, 11, 2);
        scene.add(p);
        this.points.push(p);
      }
      // 손전등 (그림자 캐스터)
      this.flash = new THREE.SpotLight(0xfff3d0, 0, 26, 0.46, 0.55, 1.4);
      this.flashTarget = new THREE.Object3D();
      scene.add(this.flash);
      scene.add(this.flashTarget);
      this.flash.target = this.flashTarget;
      try {
        this.flash.castShadow = true;
        this.flash.shadow.mapSize.set(512, 512);
        this.flash.shadow.camera.near = 0.28;
        this.flash.shadow.camera.far = 24;
        this.flash.shadow.bias = -0.0022;
        if ('normalBias' in this.flash.shadow) this.flash.shadow.normalBias = 0.035;
      } catch (e) {}
      // 손 뷰모델 조명
      this.handAmb = new THREE.AmbientLight(0xdfe9f2, 0.34);
      this.handScene.add(this.handAmb);
      this.handKey = new THREE.PointLight(0xfff0d8, 0.5, 3.2, 2);
      this.handKey.position.set(0.25, 0.5, 0.35);
      this.handScene.add(this.handKey);
      const hf = new THREE.PointLight(0x7fb6ff, 0.28, 2.6, 2);
      hf.position.set(-0.4, -0.2, 0.2);
      this.handScene.add(hf);
    }

    /* ---------------- [v3] 손전등 볼류메트릭 빛 원뿔 (가산 블렌드) ---------------- */
    buildVolumetric() {
      const c = document.createElement('canvas');
      c.width = 64; c.height = 128;
      const x = c.getContext('2d');
      const g = x.createLinearGradient(0, 0, 0, 128);
      g.addColorStop(0, 'rgba(255,246,220,0.34)');
      g.addColorStop(0.1, 'rgba(255,244,214,0.42)');
      g.addColorStop(0.45, 'rgba(255,240,205,0.18)');
      g.addColorStop(1, 'rgba(255,235,200,0)');
      x.fillStyle = g; x.fillRect(0, 0, 64, 128);
      const tex = new THREE.CanvasTexture(c);
      tex.encoding = THREE.sRGBEncoding;
      const make = (rad, h, opacity, color) => {
        const geo = new THREE.ConeGeometry(rad, h, 24, 1, true);
        geo.rotateX(Math.PI / 2);
        geo.translate(0, 0, -h / 2);
        const mat = new THREE.MeshBasicMaterial({
          map: tex, transparent: true, opacity, blending: THREE.AdditiveBlending, depthWrite: false,
          side: THREE.DoubleSide, color, fog: false,
        });
        const m = new THREE.Mesh(geo, mat);
        m.position.set(0.16, -0.14, -0.18);
        m.rotation.x = 0.015;
        m.renderOrder = 5;
        m.frustumCulled = false;
        this.camera.add(m);
        return m;
      };
      this.volCone = make(1.9, 8.6, 0.36, 0xfff0cf);
      this.volCore = make(0.88, 5.4, 0.44, 0xfff6dc);
      this.volCore.renderOrder = 6;
      // 카메라가 씬 그래프에 있어야 자식(빛 원뿔)이 렌더된다
      this.scene.add(this.camera);
    }

    /* ---------------- 그랩팩 뷰모델 ---------------- */
    buildHands() {
      this.hands = [];
      for (let side = 0; side < 2; side++) {
        const g = PT.Models.grabbpackHand(side);
        this.handScene.add(g);
        const wire = new THREE.Group();
        this.handScene.add(wire);
        this.hands.push({ side, group: g, wire, wireMesh: null, tip: null, pos: new THREE.Vector3(), ndc: new THREE.Vector2() });
      }
      this.wireMatBlue = new THREE.MeshBasicMaterial({ color: 0x59a4ff, transparent: true, opacity: 0.95, blending: THREE.AdditiveBlending, depthWrite: false });
      this.wireMatRed = new THREE.MeshBasicMaterial({ color: 0xff6a7d, transparent: true, opacity: 0.95, blending: THREE.AdditiveBlending, depthWrite: false });
      this.wireCoreMat = new THREE.MeshBasicMaterial({ color: 0xffffff, transparent: true, opacity: 0.6, depthWrite: false });
    }

    /* ---------------- 입자 ---------------- */
    buildParticles() {
      this.dust = PT.Models.dust(520, { x0: 2, x1: 44, z0: 2, z1: 36, y0: 0.25, y1: 2.85 });
      this.scene.add(this.dust);
      this.sparks = PT.Models.sparks(60);
      this.scene.add(this.sparks);
      this.sparkPts = [[4.8, 1.6, 24.0], [9.2, 1.6, 24.0], [35.2, 1.6, 23.4], [41.0, 1.6, 23.4], [27.6, 1.2, 11.2], [22.6, 1.7, 9.3]];
      if (Wd.parts) for (const pt of Wd.parts) this.sparkPts.push([pt.x, pt.y + 0.05, pt.z + 0.1]);
      if (Wd.makeLever) this.sparkPts.push([Wd.makeLever.x, Wd.makeLever.y, Wd.makeLever.z + 0.1]);
      if (Wd.dropCrate) this.sparkPts.push([Wd.dropCrate.x, 1.2, Wd.dropCrate.z]);
      this.sparkT = 0;
    }

    /* ---------------- 크기 ---------------- */
    resize(w, h, scale) {
      this.W = w; this.H = h;
      this.scale = Math.min(1.35, Math.max(0.4, scale || 0.9));
      const rw = Math.max(2, Math.round(w * this.scale));
      const rh = Math.max(2, Math.round(h * this.scale));
      this.renderer.setPixelRatio(1);
      this.renderer.setSize(rw, rh, false);
      this.camera.aspect = w / Math.max(1, h);
      this.camera.updateProjectionMatrix();
      this.handCam.aspect = this.camera.aspect;
      this.handCam.fov = this.camera.fov;
      this.handCam.updateProjectionMatrix();
      this.layoutHands();
    }

    layoutHands() {
      const cam = this.camera;
      const dist = 0.52;
      const halfH = Math.tan((cam.fov * Math.PI) / 360) * dist;
      const halfW = halfH * cam.aspect;
      const aspect = cam.aspect;
      // 화면 비율에 따라 손 크기·위치를 조정 (세로에서는 하단 버튼 위로)
      let ndcX, ndcY, sizeK;
      if (aspect < 0.85) { ndcX = 0.62; ndcY = -0.34; sizeK = 0.4; }
      else if (aspect < 1.35) { ndcX = 0.68; ndcY = -0.62; sizeK = 0.55; }
      else { ndcX = 0.74; ndcY = -0.86; sizeK = 0.68; }
      for (const hd of this.hands) {
        const s = hd.side === 0 ? -1 : 1;
        hd.rest = new THREE.Vector3(s * ndcX * halfW, ndcY * halfH, -dist);
        hd.idleQ = new THREE.Quaternion().setFromEuler(new THREE.Euler(0.16, -s * 0.24, s * 0.14));
        hd.group.position.copy(hd.rest);
        hd.group.quaternion.copy(hd.idleQ);
        hd.group.scale.setScalar(sizeK);
        hd.halfH = halfH; hd.halfW = halfW; hd.dist = dist;
      }
    }

    /* ---------------- 렌더 ---------------- */
    render(sc) {
      if (!this.ok) return;
      const G = PT.G || {};
      const t = G.t || 0;
      const dt = Math.min(0.06, (sc.dt == null ? 0.016 : sc.dt));
      this.clock += dt;
      const cam = this.camera;
      cam.position.set(sc.cam.x, sc.cam.y, sc.cam.z);
      cam.rotation.set(sc.cam.pitch || 0, -(sc.cam.a || 0), sc.cam.roll || 0);
      // [v3] 손전등 볼류메트릭 빛 원뿔 강도
      if (this.volCone) {
        const fl = sc.flash || 0;
        const on = fl > 0.05 && !G.over;
        this.volCone.visible = on; if (this.volCore) this.volCore.visible = on;
        const op = U.clamp(fl / 0.9, 0, 1) * (sc.flicker || 1);
        this.volCone.material.opacity = (0.36 + Math.sin(t * 23) * 0.03) * op;
        if (this.volCore) this.volCore.material.opacity = (0.44 + Math.sin(t * 31) * 0.04) * op;
      }

      // 안개 · 색조
      if (!this.scene.fog) this.scene.fog = new THREE.FogExp2(new THREE.Color(sc.fog[0], sc.fog[1], sc.fog[2]), 0.055);
      this.scene.fog.color.setRGB(sc.fog[0], sc.fog[1], sc.fog[2]);
      this.scene.fog.density = G.ventChase ? 0.105 : 0.074;
      this.renderer.setClearColor(new THREE.Color(sc.fog[0], sc.fog[1], sc.fog[2]), 1);

      const amb = sc.ambient * 0.62 * (sc.flicker || 1);
      this.ambient.color.setRGB(sc.tint[0], sc.tint[1], sc.tint[2]);
      this.ambient.intensity = amb;
      this.hemi.color.setRGB(sc.tint[0] * 0.7, sc.tint[1] * 0.82, sc.tint[2]);
      this.hemi.intensity = amb * 0.42;

      // 포인트 라이트 (최대 3)
      const Ls = sc.lights || [];
      for (let i = 0; i < 3; i++) {
        const p = this.points[i];
        const L = Ls[i];
        if (!L) { p.intensity = 0; continue; }
        p.position.set(L.x, L.y == null ? 2.4 : L.y, L.z);
        p.color.setRGB(L.r, L.g, L.b);
        p.distance = (L.rad || 8) * 0.95;
        p.intensity = (L.i == null ? 1 : L.i) * 0.52 * (sc.flicker || 1);
      }
      // 손전등
      const fw = new THREE.Vector3(0, 0, -1).applyEuler(cam.rotation);
      this.flash.position.set(sc.cam.x, sc.cam.y, sc.cam.z);
      this.flashTarget.position.set(sc.cam.x + fw.x * 8, sc.cam.y + fw.y * 8, sc.cam.z + fw.z * 8);
      this.flash.intensity = (sc.flash || 0) * 0.92;
      this.flash.angle = 0.5;

      // 프롭 상태 · 애니메이션
      for (const P of this.props) {
        const st = P.stateFn(P.pr);
        const type = P.pr.type;
        if (type === 'ventgate') P.api.obj.visible = !(st && st.open);
        if (type === 'ventdoor') P.api.obj.visible = !!(st && st.closed);
        if (type === 'exitshutter' && P.api.update) P.api.update(dt, t, { open: st && st.open });
        else if (P.api.update) P.api.update(dt, t, st);
        if (type === 'poster' || type === 'handprint') {
          // 손전등 쪽을 약간 밝게: 별도 처리 없음
        }
      }
      for (const b of this.beacons) {
        const d = b.userData;
        d.spin.rotation.y += dt * 2.2;
        if (d.light) d.light.intensity = 0.32 + Math.abs(Math.sin(t * 1.6 + b.position.x)) * 0.4;
      }

      // 배터리 셀 (바닥에 있을 때)
      if (!this.batteryObj) {
        const api = PT.Models.prop('battery', {});
        this.batteryObj = api;
        this.batteryObj.obj.position.set(Wd.batteryPos.x, 0.72, Wd.batteryPos.z);
        this.scene.add(this.batteryObj.obj);
      }
      const batVisible = G.battery && G.battery.state === 'world';
      this.batteryObj.obj.visible = !!batVisible;
      if (batVisible && this.batteryObj.update) this.batteryObj.update(dt, t);

      // 동료
      this.syncWorkers(G, dt, t);
      // 동상 (전원 복구 후 사라짐)
      this.syncStatue(t, G);
      // 괴물
      this.syncMonster(G, dt, t);
      // [v3] 엿보는 블루 · 완성 장난감
      this.syncPeek(G, t);
      this.syncToy(G, dt, t);
      // 입자
      this.updateParticles(G, dt, t, sc);
      // 램프 밝기
      this.updateLamps(G, t);
      // 그랩팩
      this.updateHands(G, sc, dt, t);

      this.renderer.clear(true, true, true);
      this.renderer.render(this.scene, cam);
      this.renderer.clearDepth();
      this.renderer.render(this.handScene, this.handCam);
    }

    syncStatue(t, G) {
      G = G || PT.G || {};
      for (const P of this.props) {
        if (P.pr.type !== 'statue') continue;
        const mono = P.api.obj.userData.monster;
        if (!mono) continue;
        // [고증] 전원 복구 후 동상(블루)은 사라지고 받침대만 남는다
        mono.visible = !G.statueGone;
        const d = mono.userData;
        if (d.eyes) {
          for (const e of d.eyes) {
            e.glow.material.opacity = 0.18 + Math.abs(Math.sin(t * 0.7)) * 0.1;
          }
        }
        if (P.api.light) P.api.light.intensity = G.statueGone ? 0 : 0.4 + Math.abs(Math.sin(t * 0.9)) * 0.18;
      }
    }

    /* ---------------- [v3] 엿보는 블루 (붉은 눈 + 긴 팔) ---------------- */
    syncPeek(G, t) {
      const pk = G.peek;
      if (!pk || !pk.active) { if (this.peekGroup) this.peekGroup.visible = false; return; }
      if (!this.peekGroup) {
        this.peekGroup = PT.Models.peek();
        this.setShadow(this.peekGroup, true, true);
        this.scene.add(this.peekGroup);
      }
      const g = this.peekGroup;
      g.visible = true;
      g.position.set(pk.x, 0, pk.z);
      const p = G.player || { x: 0, z: 0 };
      g.rotation.y = Math.atan2(p.x - pk.x, p.z - pk.z);
      const live = Math.sin(pk.t * 2.6);
      const d = g.userData;
      for (let i = 0; i < d.eyes.length; i++) {
        const e = d.eyes[i];
        const blink = (Math.sin(pk.t * 9 + i * 2.2) > 0.96) ? 0.25 : 1;
        e.glow.material.opacity = (0.75 + live * 0.2) * blink;
        const sc = 0.5 + Math.sin(pk.t * 5 + i) * 0.06 * blink;
        e.glow.scale.set(sc, sc * 0.76, 1);
      }
      d.arm.rotation.y = Math.sin(pk.t * 1.4) * 0.1;
      const ext = Math.min(1, pk.t / 1.2);
      d.arm.position.z = -0.02 + ext * 0.18;
      d.arm.position.x = 0.28 - ext * 0.1;
      if (d.elbowG) d.elbowG.rotation.x = -0.18 * ext + Math.sin(pk.t * 2.2) * 0.05;
      for (let i = 0; i < d.fingers.length; i++) {
        d.fingers[i].rotation.z = (i - 1.5) * 0.2 + Math.sin(pk.t * 3.6 + i) * 0.14;
        d.fingers[i].rotation.x = 0.75 + Math.sin(pk.t * 2.4 + i * 0.8) * 0.16;
      }
      d.light.intensity = 0.62 + live * 0.22;
    }

    /* ---------------- [v3] 완성 장난감 ---------------- */
    syncToy(G, dt, t) {
      const mk = G.make;
      if (!this.toyObj) {
        this.toyObj = PT.Models.prop('toy', {});
        this.setShadow(this.toyObj.obj, true, false);
        this.scene.add(this.toyObj.obj);
      }
      const toy = mk && mk.toy;
      const vis = !!(toy && toy.state !== 'idle');
      this.toyObj.obj.visible = vis;
      if (!vis) return;
      const prev = this._toyPrev;
      if (prev && Math.hypot(toy.x - prev.x, toy.z - prev.z) > 0.002) {
        this._toyA = Math.atan2(toy.x - prev.x, toy.z - prev.z);
      }
      this._toyPrev = { x: toy.x, z: toy.z };
      if (toy.state !== 'roll') this._toyA = 0.4;
      this.toyObj.obj.position.set(toy.x, toy.y || 0, toy.z);
      this.toyObj.obj.rotation.y = this._toyA == null ? 0 : this._toyA;
      if (this.toyObj.update) this.toyObj.update(dt, t);
    }

    syncWorkers(G, dt, t) {
      const seen = new Set();
      const addWorker = (id, x, z, a, colorIdx, moving, speed, carry) => {
        seen.add(id);
        let w = this.allies.get(id);
        if (!w) {
          const g = PT.Models.worker(colorIdx);
          this.scene.add(g);
          w = { g, colorIdx };
          this.allies.set(id, w);
        }
        w.g.position.set(x, 0, z);
        w.g.rotation.y = -a;
        PT.Models.animWorker(w.g, { dt, t, moving, speed, carry });
        if (carry && !w.g.userData.carryMesh) {
          const api = PT.Models.prop('battery', {});
          api.obj.scale.setScalar(0.7);
          api.obj.position.set(0, 0.62, 0.34);
          w.g.add(api.obj);
          w.g.userData.carryMesh = api.obj;
        } else if (!carry && w.g.userData.carryMesh) {
          w.g.remove(w.g.userData.carryMesh);
          w.g.userData.carryMesh = null;
        }
      };
      if (G.allies) {
        for (const a of G.allies) {
          if (!a.alive) continue;
          const moving = !!(a.goal && a.moveT > 0 && a.stepX != null);
          addWorker('ally:' + a.id, a.x, a.z, a.a || 0, a.colorIdx || 0, moving, 1.6, !!a.carry);
        }
      }
      const selfId = G.isGuest ? (PT.Net && PT.Net.clientId) : 'host';
      if (G.players) {
        for (const pl of G.players) {
          if (pl.id === selfId) continue;
          addWorker('pl:' + pl.id, pl.x, pl.z, pl.a || 0, 3, false, 0, false);
        }
      }
      for (const [id, w] of this.allies) {
        if (seen.has(id)) continue;
        this.scene.remove(w.g);
        this.allies.delete(id);
      }
    }

    syncMonster(G, dt, t) {
      const m = G.monster;
      if (!this.monster) {
        this.monster = PT.Models.monster();
        this.setShadow(this.monster, true, false);
        this.scene.add(this.monster);
      }
      if (!m || m.state === 'dormant') {
        this.monster.visible = false;
        return;
      }
      this.monster.visible = true;
      this.monster.position.set(m.x, 0, m.z);
      this.monster.rotation.y = -(m.a || 0);
      const moving = m.state === 'hunt' || m.state === 'vent' ? 1 : 0.55;
      // [v3] 플레이어를 바라보며 고개 갤기
      const p = G.player;
      let lookYaw = 0, lookPitch = 0;
      if (p) {
        const dx = p.x - m.x, dz = p.z - m.z;
        let rel = U.angTo(m.x, m.z, p.x, p.z) - (m.a || 0);
        while (rel > Math.PI) rel -= Math.PI * 2;
        while (rel < -Math.PI) rel += Math.PI * 2;
        lookYaw = U.clamp(rel, -1.0, 1.0);
        const dist = Math.hypot(dx, dz);
        lookPitch = -U.clamp(Math.atan2(2.1 - 1.65, Math.max(0.7, dist)), -0.45, 0.45);
      }
      const tilt = m.state === 'hunt' ? 0.15 + Math.sin(t * 1.1) * 0.06 : (m.state === 'roam' ? Math.sin(t * 0.5) * 0.05 : 0);
      PT.Models.animMonster(this.monster, { dt, t, state: m.state, moving, lookYaw, lookPitch, tilt });
    }

    updateParticles(G, dt, t, sc) {
      // 먼지 표류
      const d = this.dust;
      if (d) {
        d.rotation.y += dt * 0.006;
        d.material.opacity = 0.16 + (sc.flash || 0) * 0.3 + (G.ventChase ? 0.12 : 0);
      }
      // 스파크
      const sp = this.sparks;
      if (!sp) return;
      const pos = sp.geometry.attributes.position.array;
      const vel = sp.userData.vel;
      const life = sp.userData.life;
      this.sparkT -= dt;
      const spawn = () => {
        if (this.sparkT > 0) return;
        this.sparkT = 0.12 + Math.random() * 0.5;
        const src = this.sparkPts[(Math.random() * this.sparkPts.length) | 0];
        for (let tries = 0; tries < 4; tries++) {
          const i = (Math.random() * life.length) | 0;
          if (life[i] > 0) continue;
          pos[i * 3] = src[0] + (Math.random() - 0.5) * 0.16;
          pos[i * 3 + 1] = src[1] + (Math.random() - 0.5) * 0.16;
          pos[i * 3 + 2] = src[2] + (Math.random() - 0.5) * 0.16;
          const a = Math.random() * 6.28, up = 0.4 + Math.random() * 1.4;
          const s = 0.7 + Math.random() * 1.1;
          vel[i * 3] = Math.cos(a) * s * 0.5;
          vel[i * 3 + 1] = up;
          vel[i * 3 + 2] = Math.sin(a) * s * 0.5;
          life[i] = 0.4 + Math.random() * 0.6;
          break;
        }
      };
      const count = G.ventChase ? 2 : ((G.currentFlow > 0 || (G.make && G.make.leverPulled && G.make.toy.state === 'roll')) ? 2 : 1);
      for (let k = 0; k < count; k++) spawn();
      for (let i = 0; i < life.length; i++) {
        if (life[i] <= 0) continue;
        life[i] -= dt;
        if (life[i] <= 0) { pos[i * 3 + 1] = -999; continue; }
        vel[i * 3 + 1] -= dt * 5.5;
        pos[i * 3] += vel[i * 3] * dt;
        pos[i * 3 + 1] += vel[i * 3 + 1] * dt;
        pos[i * 3 + 2] += vel[i * 3 + 2] * dt;
      }
      sp.geometry.attributes.position.needsUpdate = true;
    }

    updateLamps(G, t) {
      const lampFactor = G.powered ? 1.28 : 1.0;
      for (const it of this.lampSprites) {
        const l = it.l;
        let inten = l.i * (l.emergency ? 0.82 : lampFactor);
        if (!G.powered && !l.emergency) inten *= 0.52;
        if (l.flick) {
          const ph = l.x * 3.1 + l.z * 1.7;
          inten *= 0.62 + 0.38 * Math.abs(Math.sin(t * 11 + ph)) * (Math.sin(t * 2.3 + ph) > -0.86 ? 1 : 0.15);
        }
        inten *= G.flicker || 1;
        const k = Math.max(0.05, Math.min(1, inten));
        it.spr.material.opacity = k * 0.78;
        it.spr.scale.set(2.6 * (0.7 + k * 0.5), 1.5 * (0.7 + k * 0.4), 1);
      }
    }

    /* ---------------- 그랩팩 뷰모델 갱신 ---------------- */
    updateHands(G, sc, dt, t) {
      const hands = G.hands || [];
      const cam = this.camera;
      cam.updateMatrixWorld();
      const tmp = new THREE.Vector3();
      for (let i = 0; i < this.hands.length; i++) {
        const hd = this.hands[i];
        const hs = hands[i];
        const grp = hd.group;
        const blue = hd.side === 0;
        const s = blue ? -1 : 1;
        const pl = G.player || {};
        const bob = Math.sin(pl.bob || 0);
        const sway = Math.sin(t * 1.5 + i * 1.9) * 0.005 + bob * 0.012 * (pl.moving || 0);
        let targetCurl = 0.34;
        let thrust = 0;
        let targetLocal = null;
        let aiming = false;
        const prevState = hd.prevState;
        if (hs && hs.state !== 'idle' && hs.target) {
          tmp.set(hs.target.x, hs.target.y == null ? 1 : hs.target.y, hs.target.z);
          targetLocal = cam.worldToLocal(tmp.clone());
          aiming = true;
          if (hs.state === 'shoot') {
            const k = U.clamp(hs.t / Math.max(0.02, hs.dur), 0, 1);
            thrust = Math.sin(k * Math.PI * 0.85) * 0.1;
            // 날아가는 동안 손가락이 벌어졌다가 서서히 물체를 감싸 쥔다
            targetCurl = 0.02 + Math.pow(k, 2.2) * 1.05;
          } else if (hs.state === 'hold') {
            thrust = 0.06;
            targetCurl = 1.16;
          } else if (hs.state === 'retract') {
            thrust = (1 - U.clamp(hs.t / 0.14, 0, 1)) * 0.08;
            targetCurl = 0.22;
          }
        }
        if (hs) hd.prevState = hs.state;
        if (hd.curl == null) hd.curl = 0.34;
        // 잡는 순간 빠르게 오므라들어 감싸 쥐는 모습
        const snap = hs && hs.state === 'hold' && prevState !== 'hold';
        hd.curl += (targetCurl - hd.curl) * Math.min(1, dt * (snap ? 30 : 15));
        if (snap) hd.curl = Math.min(1.25, hd.curl + 0.12);
        const curl = U.clamp(hd.curl, 0, 1.28);
        const rest = hd.rest.clone();
        rest.x += s * sway * 0.5;
        rest.y += sway;
        if (aiming) {
          const dir = targetLocal.clone().sub(rest);
          const len = dir.length();
          if (len > 0.001) dir.multiplyScalar(1 / len);
          grp.position.copy(rest).addScaledVector(dir, thrust);
          const qAim = new THREE.Quaternion().setFromUnitVectors(new THREE.Vector3(0, 0, -1), dir);
          const qTarget = hd.idleQ.clone().slerp(qAim, 0.9);
          grp.quaternion.slerp(qTarget, 0.45);
        } else {
          grp.position.copy(rest);
          grp.quaternion.slerp(hd.idleQ, 0.2);
        }
        PT.Models.animGrabpack(grp, { t, curl });
        this.updateWire(hd, hs, blue, cam, dt, t);
      }
      // 전원 기둥을 잡고 있을 때 손 주변 전류 펄스
      if (this.handKey) {
        const conducting = hands.some((h) => h && h.state === 'hold' && h.target && h.target.kind === 'pole');
        this.handKey.intensity = conducting ? 0.55 + Math.abs(Math.sin(t * 22)) * 0.45 : 0.5;
      }
    }

    updateWire(hd, hs, blue, cam, dt, t) {
      const wire = hd.wire;
      const active = hs && (hs.state === 'shoot' || hs.state === 'hold' || hs.state === 'retract') && hs.target;
      if (!active) {
        if (hd.wireMesh) { hd.wireMesh.visible = false; }
        if (hd.tip) hd.tip.visible = false;
        return;
      }
      const tg = hs.target;
      const targetLocal = cam.worldToLocal(new THREE.Vector3(tg.x, tg.y == null ? 1 : tg.y, tg.z));
      const start = hd.group.position.clone().add(new THREE.Vector3(0, 0, -0.19).applyQuaternion(hd.group.quaternion).multiplyScalar(hd.group.scale.x));
      let end = targetLocal;
      if (hs.state === 'shoot') {
        const k = Math.pow(U.clamp(hs.t / Math.max(0.02, hs.dur), 0, 1), 0.7);
        end = start.clone().lerp(targetLocal, k);
      } else if (hs.state === 'retract') {
        const k = 1 - U.clamp(hs.t / 0.14, 0, 1);
        end = start.clone().lerp(targetLocal, k);
      }
      const dist = start.distanceTo(end);
      if (dist < 0.02) return;
      const mid = start.clone().lerp(end, 0.5);
      mid.y -= Math.min(0.16, dist * 0.09);
      mid.z -= 0.02;
      const curve = new THREE.CatmullRomCurve3([start.clone(), start.clone().lerp(mid, 0.5), mid, mid.clone().lerp(end, 0.5), end.clone()]);
      const geo = new THREE.TubeGeometry(curve, 14, 0.011, 5, false);
      const geoCore = new THREE.TubeGeometry(curve, 14, 0.004, 4, false);
      if (hd.wireMesh) { wire.remove(hd.wireMesh); hd.wireMesh.geometry.dispose(); }
      if (hd.wireCore) { wire.remove(hd.wireCore); hd.wireCore.geometry.dispose(); }
      const m1 = new THREE.Mesh(geo, blue ? this.wireMatBlue : this.wireMatRed);
      const m2 = new THREE.Mesh(geoCore, this.wireCoreMat);
      m1.renderOrder = 3; m2.renderOrder = 4;
      wire.add(m1); wire.add(m2);
      hd.wireMesh = m1;
      hd.wireCore = m2;
      // 끝단 스파크
      if (!hd.tip) {
        const spr = new THREE.Sprite(new THREE.SpriteMaterial({
          map: PT.Models.glowTex(blue ? 'rgba(120,190,255,0.95)' : 'rgba(255,140,150,0.95)'),
          transparent: true, blending: THREE.AdditiveBlending, depthWrite: false,
        }));
        hd.tip = spr;
        wire.add(spr);
      }
      hd.tip.visible = true;
      hd.tip.position.copy(end);
      const pl = 0.3 + Math.abs(Math.sin(t * 18)) * 0.22;
      hd.tip.scale.set(pl, pl, 1);
    }
  }

  PT.GL3D = GL3D;
})();
