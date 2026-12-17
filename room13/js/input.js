/* =========================================================================
   야간 당직 : 13번 문  —  input.js
   PointerEvent 기반 멀티터치 (왼손 조이스틱 / 오른손 시점) + 키보드
   PC: 화면 클릭 → 포인터 락(마우스 이동만으로 시점) · 락이 없으면 클릭+드래그
   ========================================================================= */
(function (NS) {
  'use strict';

  const clampNum = (v, a, b) => (v < a ? a : (v > b ? b : v));

  const Input = {
    move: { x: 0, y: 0 },
    sprint: false,
    lookDX: 0, lookDY: 0,
    keys: {},
    enabled: false,
    touchMode: false,
    stick: null,
    look: null,
    locked: false,
    handlers: {},
    /* 터치 드래그 / 마우스 드래그 / 포인터 락 마우스 (rad / px) */
    sens: { touch: 0.0065, drag: 0.0032, mouse: 0.0024 },
    sensLevel: 'normal',
    sensMul: 1,

    init(cb) {
      this.handlers = cb || {};
      const stage = document.getElementById('stage');
      const moveZone = document.getElementById('movezone');
      const stickEl = document.getElementById('stick');
      const knobEl = document.getElementById('stick-knob');

      this.setSens(this.loadSens());

      const mq = (window.matchMedia) ? window.matchMedia('(pointer: coarse)') : null;
      const mf = (window.matchMedia) ? window.matchMedia('(pointer: fine)') : null;
      const syncPointer = () => {
        // 손가락 기기 판정 — coarse 포인터, 또는 fine 포인터가 없으면서 터치 지원
        const coarse = !!(mq && mq.matches);
        const fine = !!(mf && mf.matches);
        this.touchMode = coarse || (!fine && (navigator.maxTouchPoints || 0) > 0);
      };
      syncPointer();
      if (mq) {
        if (mq.addEventListener) mq.addEventListener('change', syncPointer);
        else if (mq.addListener) mq.addListener(syncPointer);
      }

      /* ---------- 조이스틱 (터치 전용 · 손가락 위치로 따라오는 동적 스틱) ---------- */
      const placeStick = (px, py) => {
        if (!stickEl) return;
        const sr = stage.getBoundingClientRect();
        const half = (stickEl.offsetWidth || 96) / 2;
        const cx = clampNum(px, sr.left + half, Math.max(sr.left + half, sr.right - half));
        const cy = clampNum(py, sr.top + half, Math.max(sr.top + half, sr.bottom - half));
        const mz = moveZone ? moveZone.getBoundingClientRect() : sr;
        stickEl.style.left = (cx - mz.left - half) + 'px';
        stickEl.style.top = (cy - mz.top - half) + 'px';
        stickEl.style.bottom = 'auto';
      };
      const resetStickVisual = () => {
        if (!stickEl) return;
        stickEl.style.left = '';
        stickEl.style.top = '';
        stickEl.style.bottom = '';
        stickEl.classList.remove('on');
      };
      const setKnob = (dx, dy) => { if (knobEl) knobEl.style.transform = `translate(${dx}px, ${dy}px)`; };

      this.startStick = (e) => {
        if (!this.enabled || this.stick) return false;
        placeStick(e.clientX, e.clientY);
        const r = stickEl.getBoundingClientRect();
        this.stick = {
          id: e.pointerId,
          cx: r.left + r.width / 2,
          cy: r.top + r.height / 2,
          max: Math.min(r.width, r.height) * 0.5 - 6,
          moved: 0
        };
        stickEl.classList.add('on');
        this.updateStick(e.clientX, e.clientY);
        return true;
      };

      this.endStick = (e) => {
        if (!this.stick) return;
        if (e && e.pointerId != null && e.pointerId !== this.stick.id) return;
        this.stick = null;
        this.move.x = 0; this.move.y = 0; this.sprint = false;
        setKnob(0, 0);
        resetStickVisual();
      };

      const inMoveZone = (x, y) => {
        if (!moveZone) return false;
        if (!moveZone.getClientRects().length) return false; // display:none (PC 넓은 화면)
        const r = moveZone.getBoundingClientRect();
        return x >= r.left && x <= r.right && y >= r.top && y <= r.bottom;
      };

      /* ---------- 시점 (터치/펜 드래그, 마우스 드래그 폴백) ---------- */
      this.startLook = (e) => {
        if (!this.enabled || this.look) return;
        this.look = {
          id: e.pointerId,
          x: e.clientX, y: e.clientY,
          moved: 0,
          touch: e.pointerType !== 'mouse'
        };
      };
      this.endLook = (e) => {
        if (!this.look) return;
        if (e && e.pointerId != null && e.pointerId !== this.look.id) return;
        this.look = null;
      };

      /* ---------- 포인터 락 (PC) ---------- */
      this.requestLock = () => {
        if (this.touchMode) return;
        if (document.pointerLockElement) return;
        const target = stage;
        const fn = target && (target.requestPointerLock || target.webkitRequestPointerLock);
        if (!fn) return;
        try {
          const p = fn.call(target);
          if (p && typeof p.catch === 'function') p.catch(() => {});
        } catch (err) { /* 락 실패 → 드래그 폴백 */ }
      };

      this.exitLock = () => {
        this.locked = false;
        document.documentElement.classList.remove('locked');
        try {
          if (document.pointerLockElement || document.webkitPointerLockElement) document.exitPointerLock();
        } catch (err) {}
      };

      document.addEventListener('pointerlockchange', () => {
        this.locked = !!document.pointerLockElement;
        document.documentElement.classList.toggle('locked', this.locked);
        // 락이 잡히면 그 전에 시작된 드래그 상태는 버린다(중복 입력 방지)
        if (this.locked) { this.look = null; this.lockSkip = true; }
      });
      document.addEventListener('pointerlockerror', () => {
        this.locked = false;
        document.documentElement.classList.remove('locked');
      });

      /* 락 중에는 마우스 이동량만으로 시점 (pointermove 와 중복되지 않게 여기서만) */
      document.addEventListener('mousemove', (e) => {
        if (!this.locked || !this.enabled) return;
        // 락이 막 잡힌 직후의 커서 재배치 이동량은 버린다(시점이 확 돌지 않게)
        if (this.lockSkip) { this.lockSkip = false; return; }
        const mx = clampNum(e.movementX || 0, -200, 200);
        const my = clampNum(e.movementY || 0, -200, 200);
        if (!mx && !my) return;
        const sm = this.sens.mouse * this.sensMul;
        this.lookDX += mx * sm;
        this.lookDY += my * sm;
      });

      /* ---------- 입력 시작 (한 곳에서만 판정) ---------- */
      const onDown = (e) => {
        if (!this.enabled) return;
        if (e.button != null && e.button > 0) return; // 좌클릭/터치만
        const t = e.target;
        if (t && t.closest && t.closest('#hud-tr, #buttons, #radio, #pause, #dead, #win, #title, #lobby, #loading, #locker-view')) return;

        if (e.pointerType === 'mouse') {
          if (!this.locked) this.requestLock();
          if (!this.locked) this.startLook(e); // 락 미지원·해제 상태 → 클릭+드래그 폴백
          if (e.cancelable) e.preventDefault();
          return;
        }
        // 터치 / 펜: 왼쪽 아래 이동 존이면 조이스틱, 그 밖은 시점
        if (!this.stick && inMoveZone(e.clientX, e.clientY) && this.startStick(e)) {
          if (e.cancelable) e.preventDefault();
          return;
        }
        this.startLook(e);
        if (e.cancelable) e.preventDefault();
      };

      const onMove = (e) => {
        if (this.stick && e.pointerId === this.stick.id) {
          this.updateStick(e.clientX, e.clientY);
          if (e.cancelable) e.preventDefault();
          return;
        }
        const L = this.look;
        if (!L || e.pointerId !== L.id) return;
        if (this.locked) return; // 락 중 시점은 mousemove 담당
        const dx = e.clientX - L.x, dy = e.clientY - L.y;
        L.x = e.clientX; L.y = e.clientY;
        L.moved += Math.abs(dx) + Math.abs(dy);
        const sens = (L.touch ? this.sens.touch : this.sens.drag) * this.sensMul;
        this.lookDX += dx * sens;
        this.lookDY += dy * sens;
        if (e.cancelable) e.preventDefault();
      };

      const onUp = (e) => {
        this.endStick(e);
        this.endLook(e);
      };

      /* 터치스크린 PC: 화면을 손으로 만지면 터치 조작키 표시, 마우스를 쓰면 PC 모드로 자동 복귀 */
      window.addEventListener('pointerdown', (e) => {
        const root = document.documentElement;
        if (e.pointerType === 'touch' || e.pointerType === 'pen') root.classList.add('touch-active');
        else if (e.pointerType === 'mouse' && window.matchMedia && window.matchMedia('(pointer: fine)').matches) root.classList.remove('touch-active');
      }, true);

      if (stage) stage.addEventListener('pointerdown', onDown, { passive: false });
      window.addEventListener('pointermove', onMove, { passive: false });
      window.addEventListener('pointerup', onUp, { passive: false });
      window.addEventListener('pointercancel', onUp, { passive: false });
      window.addEventListener('blur', () => {
        this.keys = {};
        this.move.x = 0; this.move.y = 0; this.sprint = false; this.runBtn = false;
        if (this.stick) { setKnob(0, 0); resetStickVisual(); this.stick = null; }
        this.look = null;
      });

      /* ---------- 버튼 ---------- */
      for (const id of ['btn-act', 'btn-flash', 'btn-pause', 'btn-mute']) {
        const el = document.getElementById(id);
        if (!el) continue;
        el.addEventListener('pointerdown', (e) => {
          e.stopPropagation(); e.preventDefault();
          if (!this.enabled && id !== 'btn-pause' && id !== 'btn-mute') return;
          if (id === 'btn-act' && this.handlers.interact) this.handlers.interact();
          if (id === 'btn-flash' && this.handlers.flash) this.handlers.flash();
          if (id === 'btn-pause' && this.handlers.pause) this.handlers.pause();
          if (id === 'btn-mute' && this.handlers.mute) this.handlers.mute();
        }, { passive: false });
      }

      /* ---------- 달리기 버튼 (모바일 · 누르고 있는 동안 질주) ----------
         누른 손가락(pointerId)을 기억해 그 손가락이 떨어질 때만 풀어 준다.
         다른 손가락으로 시점을 조작하다 떼도 달리기가 끊기지 않는다. */
      const runEl = document.getElementById('btn-run');
      if (runEl) {
        let runId = null;
        const runOn = (e) => {
          e.stopPropagation(); e.preventDefault();
          runId = e.pointerId;
          this.runBtn = true;
          runEl.classList.add('press');
          try { runEl.setPointerCapture(e.pointerId); } catch (er) {}
        };
        const runOff = (e) => {
          if (runId !== null && e && e.pointerId !== undefined && e.pointerId !== runId) return;
          runId = null;
          this.runBtn = false;
          runEl.classList.remove('press');
        };
        runEl.addEventListener('pointerdown', runOn, { passive: false });
        runEl.addEventListener('pointerup', runOff);
        runEl.addEventListener('pointercancel', runOff);
        runEl.addEventListener('lostpointercapture', runOff);
        window.addEventListener('blur', () => { runId = null; this.runBtn = false; runEl.classList.remove('press'); });
      }

      /* ---------- 키보드 ---------- */
      window.addEventListener('keydown', (e) => {
        this.keys[e.code] = true;
        if (e.code === 'KeyF' && this.handlers.flash) this.handlers.flash();
        if (e.code === 'KeyR' && this.handlers.radio) { this.handlers.radio(); e.preventDefault(); }
        if ((e.code === 'KeyE' || e.code === 'Space') && this.handlers.interact) { this.handlers.interact(); e.preventDefault(); }
        if (e.code === 'Escape' && this.handlers.pause) this.handlers.pause();
        if (e.code === 'KeyM' && this.handlers.mute) this.handlers.mute();
        if (['Space', 'ArrowUp', 'ArrowDown', 'ArrowLeft', 'ArrowRight'].includes(e.code)) e.preventDefault();
      });
      window.addEventListener('keyup', (e) => { this.keys[e.code] = false; });

      // 모바일에서 스크롤/줌/선택 차단
      document.addEventListener('gesturestart', (e) => e.preventDefault());
      document.addEventListener('dblclick', (e) => e.preventDefault());
      document.addEventListener('contextmenu', (e) => e.preventDefault());
    },

    updateStick(px, py) {
      const s = this.stick;
      if (!s) return;
      const max = s.max || 1;
      let dx = px - s.cx, dy = py - s.cy;
      const d = Math.hypot(dx, dy);
      if (d > max) { dx *= max / d; dy *= max / d; }
      const nx = dx / max, ny = dy / max;
      const dead = 0.14;
      const mag = Math.hypot(nx, ny);
      if (mag < dead) {
        this.move.x = 0; this.move.y = 0; this.sprint = false;
      } else {
        const k = (mag - dead) / (1 - dead) / mag;
        this.move.x = nx * k;
        this.move.y = -ny * k;
        this.sprint = mag > 0.9;
      }
      const knob = document.getElementById('stick-knob');
      if (knob) knob.style.transform = `translate(${dx}px, ${dy}px)`;
    },

    /* 키보드 이동을 조이스틱과 합치기 */
    keyboardVector() {
      let x = 0, y = 0;
      if (this.keys.KeyW || this.keys.ArrowUp) y += 1;
      if (this.keys.KeyS || this.keys.ArrowDown) y -= 1;
      if (this.keys.KeyA || this.keys.ArrowLeft) x -= 1;
      if (this.keys.KeyD || this.keys.ArrowRight) x += 1;
      const m = Math.hypot(x, y);
      if (m > 1) { x /= m; y /= m; }
      return { x, y };
    },

    sprintKey() {
      return !!(this.keys.ShiftLeft || this.keys.ShiftRight);
    },

    /* 시점 감도: 느림 / 보통 / 빠름 */
    setSens(level) {
      const MAP = { slow: 0.72, normal: 1, fast: 1.34 };
      if (!(level in MAP)) level = 'normal';
      this.sensLevel = level;
      this.sensMul = MAP[level];
      try { if (window.localStorage) window.localStorage.setItem('ns13.sens', level); } catch (e) {}
    },
    loadSens() {
      try {
        const v = window.localStorage && window.localStorage.getItem('ns13.sens');
        if (v === 'slow' || v === 'normal' || v === 'fast') return v;
      } catch (e) {}
      return 'normal';
    },
    sensLabel() {
      return this.sensLevel === 'slow' ? '느림' : (this.sensLevel === 'fast' ? '빠름' : '보통');
    },

    consumeLook() {
      const d = { x: this.lookDX, y: this.lookDY };
      this.lookDX = 0; this.lookDY = 0;
      return d;
    },

    setEnabled(v) {
      this.enabled = v;
      if (!v) {
        this.move.x = 0; this.move.y = 0; this.sprint = false; this.runBtn = false;
        this.lookDX = 0; this.lookDY = 0;
        if (this.stick) {
          this.stick = null;
          const k = document.getElementById('stick-knob');
          if (k) k.style.transform = 'translate(0px, 0px)';
          const st = document.getElementById('stick');
          if (st) { st.classList.remove('on'); st.style.left = ''; st.style.top = ''; st.style.bottom = ''; }
        }
        this.look = null;
        this.exitLock();
      }
    },

    reset() {
      this.move.x = 0; this.move.y = 0; this.sprint = false; this.runBtn = false;
      this.lookDX = 0; this.lookDY = 0;
      this.keys = {};
    }
  };

  NS.Input = Input;
})(window.NS);
