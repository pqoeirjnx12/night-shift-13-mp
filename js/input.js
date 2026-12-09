/* =========================================================================
   야간 당직 : 13번 문  —  input.js
   PointerEvent 기반 멀티터치 (왼손 조이스틱 / 오른손 시점) + 키보드
   ========================================================================= */
(function (NS) {
  'use strict';

  const Input = {
    move: { x: 0, y: 0 },
    sprint: false,
    lookDX: 0, lookDY: 0,
    keys: {},
    enabled: false,
    touchMode: false,
    stick: null,
    look: null,
    handlers: {},

    init(cb) {
      this.handlers = cb || {};
      const zone = document.getElementById('lookzone');
      const stickBase = document.getElementById('stick');
      const stage = document.getElementById('stage');
      const coarse = window.matchMedia && window.matchMedia('(pointer: coarse)').matches;
      this.touchMode = coarse;

      /* ---------- 조이스틱 ---------- */
      const stickRadius = () => {
        const r = stickBase.getBoundingClientRect();
        return Math.min(r.width, r.height) * 0.5 - 8;
      };
      const setKnob = (dx, dy) => {
        const k = document.getElementById('stick-knob');
        if (k) k.style.transform = `translate(${dx}px, ${dy}px)`;
      };
      const startStick = (e) => {
        if (!this.enabled) return;
        if (this.stick) return;
        const r = stickBase.getBoundingClientRect();
        this.stick = { id: e.pointerId, cx: r.left + r.width / 2, cy: r.top + r.height / 2 };
        try { stickBase.setPointerCapture(e.pointerId); } catch (err) {}
        document.getElementById('stick').classList.add('on');
        this.updateStick(e.clientX, e.clientY);
        e.preventDefault();
      };
      const moveStick = (e) => {
        if (!this.stick || e.pointerId !== this.stick.id) return;
        this.updateStick(e.clientX, e.clientY);
        e.preventDefault();
      };
      const endStick = (e) => {
        if (!this.stick || e.pointerId !== this.stick.id) return;
        this.stick = null;
        this.move.x = 0; this.move.y = 0; this.sprint = false;
        setKnob(0, 0);
        document.getElementById('stick').classList.remove('on');
        e.preventDefault();
      };
      const stickZone = document.getElementById('movezone');
      stickZone.addEventListener('pointerdown', startStick, { passive: false });
      stickBase.addEventListener('pointermove', moveStick, { passive: false });
      stickBase.addEventListener('pointerup', endStick, { passive: false });
      stickBase.addEventListener('pointercancel', endStick, { passive: false });
      window.addEventListener('pointerup', (e) => { if (this.stick && e.pointerId === this.stick.id) endStick(e); }, { passive: false });
      window.addEventListener('pointercancel', (e) => { if (this.stick && e.pointerId === this.stick.id) endStick(e); }, { passive: false });

      /* ---------- 시점 ---------- */
      const startLook = (e) => {
        if (!this.enabled) return;
        if (this.look) return;
        this.look = { id: e.pointerId, x: e.clientX, y: e.clientY, moved: 0 };
        try { zone.setPointerCapture(e.pointerId); } catch (err) {}
        e.preventDefault();
      };
      const moveLook = (e) => {
        if (!this.look || e.pointerId !== this.look.id) return;
        const dx = e.clientX - this.look.x, dy = e.clientY - this.look.y;
        this.look.x = e.clientX; this.look.y = e.clientY;
        this.look.moved += Math.abs(dx) + Math.abs(dy);
        const sens = this.touchMode ? 0.0042 : 0.0032;
        this.lookDX += dx * sens;
        this.lookDY += dy * sens;
        e.preventDefault();
      };
      const endLook = (e) => {
        if (!this.look || e.pointerId !== this.look.id) return;
        this.look = null;
        e.preventDefault();
      };
      zone.addEventListener('pointerdown', startLook, { passive: false });
      zone.addEventListener('pointermove', moveLook, { passive: false });
      zone.addEventListener('pointerup', endLook, { passive: false });
      zone.addEventListener('pointercancel', endLook, { passive: false });
      window.addEventListener('pointermove', (e) => { if (this.look && e.pointerId === this.look.id) moveLook(e); }, { passive: false });
      window.addEventListener('pointerup', (e) => { if (this.look && e.pointerId === this.look.id) endLook(e); }, { passive: false });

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

      /* ---------- 키보드 ---------- */
      window.addEventListener('keydown', (e) => {
        this.keys[e.code] = true;
        if (e.code === 'KeyF' && this.handlers.flash) this.handlers.flash();
        if ((e.code === 'KeyE' || e.code === 'Space') && this.handlers.interact) { this.handlers.interact(); e.preventDefault(); }
        if (e.code === 'Escape' && this.handlers.pause) this.handlers.pause();
        if (e.code === 'KeyM' && this.handlers.mute) this.handlers.mute();
        if (['Space', 'ArrowUp', 'ArrowDown', 'ArrowLeft', 'ArrowRight'].includes(e.code)) e.preventDefault();
      });
      window.addEventListener('keyup', (e) => { this.keys[e.code] = false; });
      window.addEventListener('blur', () => { this.keys = {}; this.move.x = 0; this.move.y = 0; this.sprint = false; });

      // 모바일에서 스크롤/줌/선택 차단
      document.addEventListener('gesturestart', (e) => e.preventDefault());
      document.addEventListener('dblclick', (e) => e.preventDefault());
      document.addEventListener('contextmenu', (e) => e.preventDefault());
    },

    updateStick(px, py) {
      const base = document.getElementById('stick');
      const r = base.getBoundingClientRect();
      const cx = r.left + r.width / 2, cy = r.top + r.height / 2;
      const max = Math.min(r.width, r.height) * 0.5 - 6;
      let dx = px - cx, dy = py - cy;
      const d = Math.hypot(dx, dy);
      if (d > max) { dx *= max / d; dy *= max / d; }
      const nx = dx / max, ny = dy / max;
      const dead = 0.16;
      const mag = Math.hypot(nx, ny);
      if (mag < dead) { this.move.x = 0; this.move.y = 0; this.sprint = false; }
      else {
        const k = (mag - dead) / (1 - dead) / mag;
        this.move.x = nx * k;
        this.move.y = -ny * k;
        this.sprint = mag > 0.88;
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

    consumeLook() {
      const d = { x: this.lookDX, y: this.lookDY };
      this.lookDX = 0; this.lookDY = 0;
      return d;
    },

    setEnabled(v) {
      this.enabled = v;
      if (!v) {
        this.move.x = 0; this.move.y = 0; this.sprint = false;
        this.lookDX = 0; this.lookDY = 0;
        if (this.stick) { this.stick = null; const k = document.getElementById('stick-knob'); if (k) k.style.transform = 'translate(0,0)'; document.getElementById('stick').classList.remove('on'); }
        this.look = null;
      }
    },

    reset() {
      this.move.x = 0; this.move.y = 0; this.sprint = false;
      this.lookDX = 0; this.lookDY = 0;
      this.keys = {};
    }
  };

  NS.Input = Input;
})(window.NS);
