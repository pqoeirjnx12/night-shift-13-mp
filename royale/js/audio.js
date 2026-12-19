/* 크라운 로얄 : 아레나 — 소리 (mp3 효과음 풀 + BGM <audio>, 음소거 저장) */
(function () {
  const RY = (window.RY = window.RY || {});
  const A = (RY.Audio = {});
  let inited = false, muted = false, vol = 0.85;
  const pool = [];
  let idx = 0;
  const bgm = { home: null, battle: null };
  const bgmWanted = { home: 0, battle: 0 };
  let curBgm = null;
  let fadeTimer = null;
  let unlocked = false;

  try { muted = localStorage.getItem('royale_mute_v1') === '1'; } catch (e) {}

  function init() {
    if (inited) return;
    inited = true;
    for (let i = 0; i < 5; i++) {
      try {
        const a = new Audio();
        a.preload = 'auto';
        a.setAttribute('playsinline', '');
        pool.push(a);
      } catch (e) {}
    }
    try {
      bgm.home = new Audio('assets/audio/bgm_home.mp3');
      bgm.home.loop = true; bgm.home.preload = 'auto'; bgm.home.setAttribute('playsinline', '');
      bgm.home.volume = 0;
      bgm.battle = new Audio('assets/audio/bgm_battle.mp3');
      bgm.battle.loop = true; bgm.battle.preload = 'auto'; bgm.battle.setAttribute('playsinline', '');
      bgm.battle.volume = 0;
    } catch (e) {}
    if (!fadeTimer) fadeTimer = setInterval(fadeTick, 100);
  }
  A.init = init;

  A.unlock = function () {
    init();
    if (unlocked) return;
    unlocked = true;
    // iOS 첫 제스처에서 오디오 잠금 해제 (무음 재생 후 정지)
    try {
      const a = pool[0];
      if (a) {
        a.src = 'assets/sfx/click.mp3';
        a.muted = true;
        const p = a.play();
        const done = () => { try { a.pause(); a.currentTime = 0; } catch (e) {} a.muted = false; };
        if (p && p.then) p.then(done).catch(() => { a.muted = false; });
        else done();
      }
      for (const k of ['home', 'battle']) {
        const el = bgm[k];
        if (el && bgmWanted[k] > 0) {
          const p = el.play();
          if (p && p.catch) p.catch(() => {});
        }
      }
    } catch (e) {}
  };

  A.play = function (name, v) {
    if (muted) return;
    init();
    if (!pool.length) return;
    try {
      idx = (idx + 1) % pool.length;
      const el = pool[idx];
      try { el.pause(); } catch (e) {}
      el.src = 'assets/sfx/' + name + '.mp3';
      el.volume = Math.max(0, Math.min(1, (v == null ? 1 : v) * vol));
      try { el.currentTime = 0; } catch (e) {}
      const p = el.play();
      if (p && p.catch) p.catch(() => {});
    } catch (e) {}
  };

  A.bgm = function (which) {
    init();
    for (const k of ['home', 'battle']) {
      bgmWanted[k] = k === which ? 1 : 0;
      const el = bgm[k];
      if (!el) continue;
      if (k === which) {
        try {
          if (el.paused) { const p = el.play(); if (p && p.catch) p.catch(() => {}); }
        } catch (e) {}
      }
    }
    curBgm = which;
  };

  function fadeTick() {
    for (const k of ['home', 'battle']) {
      const el = bgm[k];
      if (!el) continue;
      const target = bgmWanted[k] > 0 && !muted ? (k === 'battle' ? 0.42 : 0.35) * vol : 0;
      const d = target - el.volume;
      if (Math.abs(d) > 0.01) el.volume = Math.max(0, Math.min(1, el.volume + d * 0.16));
      else el.volume = target;
      if (bgmWanted[k] === 0 && el.volume <= 0.01 && !el.paused) { try { el.pause(); } catch (e) {} }
    }
  }

  A.isMuted = () => muted;
  A.setMuted = function (m) {
    muted = !!m;
    try { localStorage.setItem('royale_mute_v1', muted ? '1' : '0'); } catch (e) {}
    if (!muted && curBgm) {
      const el = bgm[curBgm];
      if (el && el.paused) { const p = el.play(); if (p && p.catch) p.catch(() => {}); }
    }
  };
  A.toggleMute = function () { A.setMuted(!muted); return muted; };
})();
