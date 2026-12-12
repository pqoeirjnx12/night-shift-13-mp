/* =========================================================================
   야간 당직 : 13번 문  —  audio.js
   <audio> 요소 기반 (iOS WKWebView 에서도 소리) — AudioContext 미사용
   ========================================================================= */
(function (NS) {
  'use strict';

  const FILES = {
    ambient: 'assets/audio/ambient.m4a',
    bgm: 'assets/audio/bgm.m4a',
    step: 'assets/audio/step.m4a',
    door: 'assets/audio/door.m4a',
    flicker: 'assets/audio/flicker.m4a',
    rush: 'assets/audio/rush.m4a',
    psst_left: 'assets/audio/psst_left.m4a',
    psst_right: 'assets/audio/psst_right.m4a',
    heartbeat: 'assets/audio/heartbeat.m4a',
    scare: 'assets/audio/scare.m4a',
    siren: 'assets/audio/siren.m4a',
    locked: 'assets/audio/locked.m4a',
    breath: 'assets/audio/breath.m4a',
    scream: 'assets/audio/scream.m4a',
    knock: 'assets/audio/knock.m4a',
    impact: 'assets/audio/impact.m4a'
  };
  const LOOPS = { ambient: 0.55, bgm: 0.0, heartbeat: 0.0, siren: 0.0, breath: 0.0 };
  const POOL = { step: 4, door: 2, flicker: 2, rush: 1, psst_left: 1, psst_right: 1, scare: 1, locked: 2, heartbeat: 1, siren: 1, ambient: 1, bgm: 1, breath: 1, scream: 1, knock: 1, impact: 2 };
  const clampRate = (r) => (r < 0.6 ? 0.6 : (r > 2 ? 2 : r));

  const A = {
    els: {}, loops: {}, pools: {}, unlocked: false, muted: false, master: 0.9,
    duckCur: 1, duckTarget: 1, duckRate: 60,
    loaded: false, baseVolume: {},

    init() {
      if (this.loaded) return;
      this.loaded = true;
      for (const k in FILES) {
        const pool = [];
        for (let i = 0; i < (POOL[k] || 1); i++) {
          const el = document.createElement('audio');
          el.src = FILES[k];
          el.preload = 'auto';
          el.playsInline = true;
          el.setAttribute('playsinline', '');
          el.setAttribute('webkit-playsinline', '');
          el.volume = 0;
          el.style.display = 'none';
          document.body.appendChild(el);
          pool.push(el);
        }
        this.pools[k] = pool;
        this.els[k] = pool[0];
        this.loops[k] = { el: pool[0], target: 0, cur: 0, playing: false, loop: k in LOOPS };
      }
      document.addEventListener('visibilitychange', () => {
        if (document.hidden) {
          // 백그라운드에서 소리 멈춤
          for (const k in this.loops) {
            const L = this.loops[k];
            if (L.playing) { try { L.el.pause(); } catch (e) {} L.playing = false; }
          }
        }
      });
    },

    /* 첫 사용자 탭에서 모든 요소를 재생 허가 상태로 (iOS WKWebView 포함) */
    unlock() {
      this.init();
      if (this.unlocked) return;
      this.unlocked = true;
      for (const k in this.pools) {
        for (const el of this.pools[k]) {
          try {
            el.muted = true;
            el.volume = 0;
            const p = el.play();
            if (p && p.catch) p.catch(() => {});
          } catch (e) {}
        }
      }
      // 잠금 해제용 재생은 곧 멈춘다 (루프로 쓰는 요소는 유지)
      setTimeout(() => {
        for (const k in this.pools) {
          const L = this.loops[k];
          for (const el of this.pools[k]) {
            el.muted = false;
            if (!L || !L.playing || L.el !== el) {
              try { el.pause(); el.currentTime = 0; } catch (e) {}
            }
          }
        }
      }, 260);
    },

    /* 점프스케어 직전 '찰나의 정적' — 전체 볼륨을 부드럽게 덮는다 */
    duck(v, rate) {
      this.duckTarget = v;
      this.duckRate = rate || 60;
    },

    setMuted(m) {
      this.muted = m;
      if (m) {
        for (const k in this.loops) {
          const L = this.loops[k];
          if (L.playing) { try { L.el.pause(); } catch (e) {} L.playing = false; L.cur = 0; }
        }
      } else {
        // 다시 켜면 앰비언트 복귀
        if (this.loops.ambient) this.loopTo('ambient', this.loops.ambient.target || 0.5);
        if (this.loops.bgm) this.loopTo('bgm', this.loops.bgm.target || 0.5);
      }
    },

    play(name, opts) {
      if (this.muted) return;
      const pool = this.pools[name];
      if (!pool) return;
      opts = opts || {};
      const el = pool[this._rr = ((this._rr || 0) + 1) % pool.length];
      try {
        el.pause();
        el.currentTime = 0;
        el.loop = !!opts.loop;
        el.volume = Math.min(1, (opts.vol == null ? 0.8 : opts.vol) * this.master * this.duckCur);
        if (opts.rate) el.playbackRate = opts.rate;
        else el.playbackRate = 1;
        const p = el.play();
        if (p && p.catch) p.catch(() => {});
      } catch (e) {}
    },

    /* 루프 재생 속도 — 심장박동이 빨라지는 데 쓴다 */
    loopRate(name, rate) {
      const L = this.loops[name];
      if (!L) return;
      L.rate = rate == null ? 1 : clampRate(rate);
    },

    /* 루프 볼륨을 부드럽게 */
    loopTo(name, vol) {
      const L = this.loops[name];
      if (!L) return;
      L.target = vol;
      if (vol <= 0.001) {
        setTimeout(() => {
          if (L.target <= 0.001 && L.playing) { try { L.el.pause(); } catch (e) {} L.playing = false; L.el.currentTime = 0; }
        }, 900);
      } else {
        if (this.muted) return;
        if (!L.playing) {
          try {
            L.el.loop = true;
            L.el.volume = 0;
            L.el.currentTime = 0;
            const p = L.el.play();
            if (p && p.catch) p.catch(() => {});
            L.playing = true;
          } catch (e) {}
        }
      }
    },

    tick(dt) {
      this._revive = (this._revive || 0) + dt;
      const dk = Math.min(1, dt * (this.duckRate || 60));
      this.duckCur += ((this.duckTarget == null ? 1 : this.duckTarget) - this.duckCur) * dk;
      for (const k in this.loops) {
        const L = this.loops[k];
        if (!L.playing && L.target > 0.01 && !this.muted && this.unlocked && this._revive > 1.2) {
          // 잠금 해제 직후 멈춘 루프를 되살린다
          try { L.el.loop = true; L.el.currentTime = 0; const pr = L.el.play(); if (pr && pr.catch) pr.catch(() => {}); L.playing = true; } catch (e) {}
        }
        if (!L.playing) continue;
        const tgt = this.muted ? 0 : L.target;
        if (Math.abs(L.cur - tgt) > 0.001) {
          L.cur += (tgt - L.cur) * Math.min(1, dt * 3.5);
        }
        const vol = Math.max(0, Math.min(1, L.cur * this.master * this.duckCur));
        if (Math.abs((L._v == null ? -1 : L._v) - vol) > 0.0015) {
          L._v = vol;
          try { L.el.volume = vol; } catch (e) {}
        }
        // 재생 속도 (심장박동 가속)
        const tr = L.rate == null ? 1 : L.rate;
        if (L._r == null) L._r = 1;
        if (Math.abs(L._r - tr) > 0.01) {
          L._r += (tr - L._r) * Math.min(1, dt * 2.6);
          try { L.el.playbackRate = clampRate(L._r); } catch (e) {}
        }
      }
    },

    _reviveT: 0,

    stopAllLoops() {
      for (const k in this.loops) {
        const L = this.loops[k];
        L.target = 0;
        if (L.playing) { try { L.el.pause(); } catch (e) {} L.playing = false; L.cur = 0; }
      }
    }
  };

  NS.Audio = A;
})(window.NS);
