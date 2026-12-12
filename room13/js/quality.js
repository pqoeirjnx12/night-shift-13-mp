/* =========================================================================
   야간 당직 : 13번 문  —  quality.js
   기기 사양 자동 감지 + 실시간 FPS 기반 화질 자동 조절 (고 / 중 / 저)
   -------------------------------------------------------------------------
   · 시작 화질: 코어 수 · 메모리 · 화면 픽셀 · GPU 이름 · 최대 텍스처 크기
   · 실행 중: 1.8초 평균 FPS 가 26 이하로 떨어지면 한 단계 낮추고,
              52 이상이 두 번 이어지면 한 단계 올린다(히스테리시스 포함)
   · 적용: 렌더 해상도(dpr) · 2D 레이캐스터 열 간격 · 먼지/물웅덩이 수 ·
           동료 LOD 거리 · 화면 세부 묘사
   ========================================================================= */
(function (NS) {
  'use strict';

  const PRESET = {
    high: { name: 'high', dpr: 1.00, ray: 1, dust: 1.00, puddle: 1.00, lod: 1.00, cull: 26, detail: 1.00 },
    mid:  { name: 'mid',  dpr: 0.78, ray: 2, dust: 0.60, puddle: 0.70, lod: 0.78, cull: 22, detail: 0.65 },
    low:  { name: 'low',  dpr: 0.60, ray: 3, dust: 0.35, puddle: 0.45, lod: 0.58, cull: 17, detail: 0.30 }
  };
  const ORDER = ['low', 'mid', 'high'];
  const LABEL = { high: '고', mid: '중', low: '저' };
  const STORE_KEY = 'ns13.quality';

  const Q = {
    active: false,
    mode: 'auto',            // auto | high | mid | low
    level: 'high',
    autoStart: 'high',
    params: PRESET.high,
    fps: 60,
    info: {},
    onChange: null,

    _time: 0, _frames: 0,
    _good: 0, _upBlocked: 0, _downs: 0,

    /* ---------------------------------------------------------------- 시작 */
    init(opts) {
      opts = opts || {};
      this.onChange = opts.onChange || null;
      const d = this.detect(opts);
      this.info = d;
      this.autoStart = d.level;
      this.mode = this.loadMode();
      this.level = (this.mode === 'auto') ? this.autoStart : this.mode;
      if (!PRESET[this.level]) this.level = 'mid';
      this.params = PRESET[this.level];
      this.active = true;
      this._time = 0; this._frames = 0; this._good = 0; this._upBlocked = 0;
      return this;
    },

    /* 기기 사양으로 시작 화질을 정한다 */
    detect(opts) {
      opts = opts || {};
      const nav = (typeof navigator !== 'undefined') ? navigator : {};
      const cores = nav.hardwareConcurrency || 4;
      const mem = nav.deviceMemory || 0;                    // GB (안드로이드 크롬만 제공)
      const coarse = !!opts.coarse;
      const dpr = (typeof window !== 'undefined' && window.devicePixelRatio) || 1;
      const sw = (typeof screen !== 'undefined' && screen.width) || 390;
      const sh = (typeof screen !== 'undefined' && screen.height) || 844;
      const devPx = sw * sh * dpr * dpr;                    // 실제 그리는 픽셀 수
      const gpu = String(opts.gpu || '');
      const maxTex = opts.maxTex || 0;
      const software = /swiftshader|llvmpipe|softpipe|software|basic render|mesa offscreen/i.test(gpu);
      const info = { cores: cores, mem: mem, coarse: coarse, dpr: dpr, devPx: Math.round(devPx), gpu: gpu.slice(0, 80), maxTex: maxTex, renderer2d: !!opts.renderer2d };

      if (software) return { level: 'low', why: 'software-gl', info: info };

      if (!coarse) {
        // 데스크톱/노트북 — 기본 high, 코어가 아주 적으면 mid
        const lv = (cores >= 4) ? 'high' : 'mid';
        return { level: lv, why: 'desktop', info: info };
      }

      // 모바일 · 태블릿
      let s = 0;
      if (/apple\s*gpu|apple\s*m\d/i.test(gpu)) s += 2;
      else if (/adreno\s*(6[5-9]\d|7\d\d|8\d\d)/i.test(gpu)) s += 1;
      else if (/mali-g[5-9]\d/i.test(gpu)) s += 0;
      else if (/adreno\s*[2-5]\d\d|mali-[4t]\d|powervr\s*(sgx|rogue)|videocore|intel/i.test(gpu)) s -= 2;
      if (cores >= 8) s += 2;
      else if (cores >= 6) s += 1;
      else if (cores <= 4) s -= 1;
      if (mem >= 6) s += 1;
      else if (mem && mem <= 2) s -= 2;
      if (devPx > 4600000) s -= 1;              // 3~4K 급 모바일 화면
      if (maxTex && maxTex <= 4096) s -= 1;
      if (opts.renderer2d) s -= 1;              // WebGL 없이 2D 로 도는 기기
      const level = (s >= 3) ? 'high' : (s >= 0 ? 'mid' : 'low');
      return { level: level, why: 'mobile score ' + s, info: info };
    },

    /* ---------------------------------------------------------------- 실행 중 */
    tick(dt) {
      if (!this.active || !(dt > 0) || dt > 0.25) return;
      this._time += dt; this._frames += 1;
      if (this._time < 1.8) return;
      const fps = this._frames / this._time;      // 이번 1.8초 창의 평균
      this.fps = this.fps * 0.45 + fps * 0.55;    // 표시용(부드럽게)
      this._time = 0; this._frames = 0;
      if (this.mode !== 'auto') return;
      const idx = ORDER.indexOf(this.level);
      const now = (typeof performance !== 'undefined' && performance.now) ? performance.now() : Date.now();
      // 판단은 창 평균으로 — 한 창(1.8초)만 느려도 바로 내린다
      if (fps < 26 && idx > 0) {
        this.level = ORDER[idx - 1];
        this.params = PRESET[this.level];
        this._good = 0;
        this._upBlocked = now + 20000;          // 20초 동안은 올리지 않는다
        this._downs += 1;
        this._apply('auto-down');
      } else if (fps > 52) {
        this._good += 1;
        if (this._good >= 2 && idx < 2 && now > this._upBlocked) {
          this.level = ORDER[idx + 1];
          this.params = PRESET[this.level];
          this._good = 0;
          this._upBlocked = now + 12000;
          this._apply('auto-up');
        }
      } else {
        this._good = 0;
      }
    },

    /* ---------------------------------------------------------------- 선택 */
    set(mode) {
      if (mode !== 'auto' && !PRESET[mode]) return;
      this.mode = mode;
      this.level = (mode === 'auto') ? this.autoStart : mode;
      this.params = PRESET[this.level];
      this._good = 0;
      this.saveMode(mode);
      this._apply('manual');
    },

    _apply(reason) {
      this._reason = reason;
      try { if (this.onChange) this.onChange(this); } catch (e) {}
    },

    label(level) { return LABEL[level || this.level] || '중'; },

    /* 표시용: "자동 · 중" / "고정 · 고" */
    modeLabel() {
      if (this.mode === 'auto') return '자동 · ' + this.label(this.level);
      return '고정 · ' + this.label(this.mode);
    },

    loadMode() {
      try {
        const v = window.localStorage && window.localStorage.getItem(STORE_KEY);
        if (v === 'auto' || PRESET[v]) return v;
      } catch (e) {}
      return 'auto';
    },
    saveMode(mode) {
      try { if (window.localStorage) window.localStorage.setItem(STORE_KEY, mode); } catch (e) {}
    }
  };

  NS.Quality = Q;
  /* 렌더러들이 매 프레임 참조하는 파라미터 (없으면 안전한 기본값) */
  NS.qualityParams = () => (Q.active ? Q.params : PRESET.high);
})(window.NS);
