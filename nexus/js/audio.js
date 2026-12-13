/* 심야 관제실 : 404 — 사운드 */
(function () {
  const NX = (window.NX = window.NX || {});
  const U = NX.U;
  const A = (NX.Audio = {});

  const FILES = {
    bgm: 'assets/audio/bgm.m4a',
    heartbeat: 'assets/audio/heartbeat.m4a',
    siren: 'assets/audio/siren.m4a',
    static: 'assets/audio/static.m4a',
    emf: 'assets/audio/emf.m4a',
    explosion: 'assets/audio/explosion.m4a',
    door: 'assets/audio/door.m4a',
    scream: 'assets/audio/scream.m4a',
    sting: 'assets/audio/sting.m4a',
    radio: 'assets/audio/radio.m4a',
    whisper: 'assets/audio/whisper.m4a',
    step: 'assets/audio/step.m4a',
    generator: 'assets/audio/generator.m4a',
    powerdown: 'assets/audio/powerdown.m4a',
    ok: 'assets/audio/ok.m4a',
    bad: 'assets/audio/bad.m4a',
    klaxon: 'assets/audio/klaxon.m4a',
    pickup: 'assets/audio/pickup.m4a',
    seal: 'assets/audio/seal.m4a',
    growl: 'assets/audio/growl.m4a',
    win: 'assets/audio/win.m4a',
  };

  A.ready = false;
  A.unlocked = false;
  A.muted = false;
  A.master = 0.85;
  const pools = {};
  const loops = {};
  let bgmEl = null;
  let ctx = null;

  A.load = function (base) {
    const prefix = base || '';
    for (const k in FILES) {
      const arr = [];
      const n = k === 'bgm' ? 1 : 3;
      for (let i = 0; i < n; i++) {
        const el = new Audio(prefix + FILES[k]);
        el.preload = 'auto';
        el.volume = 0;
        arr.push(el);
      }
      pools[k] = arr;
    }
    bgmEl = pools.bgm[0];
    bgmEl.loop = true;
    bgmEl.volume = 0;
    A.ready = true;
  };

  A.unlock = function () {
    if (A.unlocked) return;
    A.unlocked = true;
    try {
      const AC = window.AudioContext || window.webkitAudioContext;
      if (AC) {
        ctx = new AC();
        if (ctx.state === 'suspended') ctx.resume();
      }
    } catch (e) { ctx = null; }
    // iOS: 각 엘리먼트를 무음으로 한 번 재생해 잠금 해제
    for (const k in pools) {
      for (const el of pools[k]) {
        try {
          el.muted = true;
          const pr = el.play();
          if (pr && pr.then) pr.then(() => { el.pause(); el.currentTime = 0; el.muted = false; }).catch(() => { el.muted = false; });
          else { el.pause(); el.currentTime = 0; el.muted = false; }
        } catch (e) { el.muted = false; }
      }
    }
    if (A.pendingBgm) A.bgm(true);
  };

  A.setMaster = function (v) {
    A.master = U.clamp(v, 0, 1);
    if (bgmEl) bgmEl.volume = A.muted ? 0 : A.master * 0.5;
    for (const k in loops) if (loops[k]) loops[k].volume = A.muted ? 0 : A.master * (loops[k]._lv || 0.5);
  };

  A.toggleMute = function () {
    A.muted = !A.muted;
    A.setMaster(A.master);
    return A.muted;
  };

  A.play = function (name, vol, rate) {
    if (!A.ready) return;
    const arr = pools[name];
    if (!arr) return;
    if (A.muted) return;
    const el = arr.find((e) => e.paused || e.ended) || arr[0];
    try {
      el.currentTime = 0;
      el.volume = U.clamp((vol == null ? 0.7 : vol) * A.master, 0, 1);
      el.playbackRate = rate || 1;
      const p = el.play();
      if (p && p.catch) p.catch(() => {});
    } catch (e) {}
  };

  A.loop = function (name, vol, on) {
    if (!A.ready) return;
    let el = loops[name];
    if (!el) {
      el = new Audio(FILES[name] ? FILES[name] : name);
      el.loop = true;
      el.volume = 0;
      loops[name] = el;
    }
    el._lv = vol == null ? 0.4 : vol;
    if (on) {
      if (el.paused) {
        try { const p = el.play(); if (p && p.catch) p.catch(() => {}); } catch (e) {}
      }
      const target = A.muted ? 0 : A.master * el._lv;
      if (el._fade) clearInterval(el._fade);
      el._fade = setInterval(() => {
        const t = A.muted ? 0 : A.master * el._lv;
        el.volume = Math.min(1, el.volume + (t - el.volume) * 0.25);
        if (Math.abs(el.volume - t) < 0.01) { el.volume = t; clearInterval(el._fade); }
      }, 60);
    } else {
      const start = el.volume;
      const t0 = Date.now();
      if (el._fade) clearInterval(el._fade);
      el._fade = setInterval(() => {
        const k = Math.min(1, (Date.now() - t0) / 500);
        el.volume = start * (1 - k);
        if (k >= 1) { el.pause(); el.currentTime = 0; clearInterval(el._fade); }
      }, 60);
    }
  };

  A.stopAllLoops = function () {
    for (const k in loops) A.loop(k, 0, false);
  };

  A.bgm = function (on, vol) {
    if (!A.ready) return;
    if (!A.unlocked) { A.pendingBgm = on; return; }
    if (!bgmEl) return;
    const target = on && !A.muted ? A.master * (vol == null ? 0.5 : vol) : 0;
    if (on && bgmEl.paused) {
      try { const p = bgmEl.play(); if (p && p.catch) p.catch(() => {}); } catch (e) {}
    }
    if (bgmEl._fade) clearInterval(bgmEl._fade);
    bgmEl._fade = setInterval(() => {
      bgmEl.volume = Math.min(1, bgmEl.volume + (target - bgmEl.volume) * 0.2);
      if (Math.abs(bgmEl.volume - target) < 0.01) { bgmEl.volume = target; clearInterval(bgmEl._fade); if (!on) bgmEl.pause(); }
    }, 80);
  };

  // 위치 기반 효과음 (간단 감쇠)
  A.at = function (name, listener, src, baseVol) {
    if (!listener || !src) return A.play(name, baseVol || 0.6);
    const d = U.dist(listener, src);
    const v = U.clamp(1 - d / 16, 0, 1);
    if (v <= 0.02) return;
    A.play(name, (baseVol || 0.7) * v * v, 0.92 + Math.random() * 0.16);
  };
})();
