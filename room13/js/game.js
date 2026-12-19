/* =========================================================================
   야간 당직 : 13호실  —  game.js
   세정고 구관 3층 · 퓨즈 5개 · 매점 열쇠 → 교무실 → 13호실 철문
   그림자 당직자(AI 순찰자) · 손전등 · 미니맵 · 사물함 은신 · 무전
   ========================================================================= */
(function (NS) {
  'use strict';
  const { LEVEL, Audio, Input, M4 } = NS;
  let Renderer = NS.Renderer;
  const { collide, lineOfSight, navPath } = LEVEL;

  const G = {
    mode: 'boot', netRole: 'offline',
    stage: null, seed: 0, levelT: 0, elapsed: 0, startMs: 0,
    player: { x: 0, z: 0, yaw: 0, pitch: 0, vx: 0, vz: 0, walk: 0, bob: 0, speed: 0 },
    cam: { pos: [0, 1.62, 0], dir: [0, 0, 1], yaw: 0, pitch: 0 },
    hp: 3, stamina: 100, battery: 100, flash: true, flashLevel: 1,
    diff: 'normal',
    hidden: false, hideLocker: null, hideYaw: 0, hidePitch: 0, saved: null,
    fuses: [], key: null, batteries: [], hasKey: false,
    gateOpen: false, doorOpen: false, fuseDone: 0,
    proctor: null, prowlers: [],
    squadCount: 1, squadAlive: 1, squadDead: null, autoOn: false, bot: null, botActT: 0,
    map: null, mapT: 0, mapDirty: true,
    lights: [], time: 0, fps: 60, deaths: 0,
    shake: 0, damageFx: 0, glitch: 0, fade: 1, white: 0, flashFx: 0,
    danger: 0, jsLock: 0, hintTimer: 0, subTimer: 0, promptTxt: '',
    searchObj: null, searchT: 0,
    lookBackT: 0, blackoutT: 0, sightT: 0, heartT: 0,
    netRate: 0, tagsT: 0, near: {},
    menu: 'title'
  };
  NS.G = G;

  const el = (id) => document.getElementById(id);
  const clamp = (v, a, b) => (v < a ? a : v > b ? b : v);
  const lerp = (a, b, t) => a + (b - a) * t;
  const angNorm = (a) => { while (a > Math.PI) a -= Math.PI * 2; while (a < -Math.PI) a += Math.PI * 2; return a; };
  const dist2 = (ax, az, bx, bz) => { const dx = ax - bx, dz = az - bz; return dx * dx + dz * dz; };

  function mulberry(seed) {
    let a = seed >>> 0;
    return function () {
      a |= 0; a = (a + 0x6D2B79F5) | 0;
      let t = Math.imul(a ^ (a >>> 15), 1 | a);
      t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
      return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
    };
  }
  const shuffle = (arr, rnd) => {
    const a = arr.slice();
    for (let i = a.length - 1; i > 0; i--) {
      const j = Math.floor(rnd() * (i + 1));
      const t = a[i]; a[i] = a[j]; a[j] = t;
    }
    return a;
  };

  /* ================================================================ 부팅 */
  function useFallbackRenderer(reason) {
    const R2 = NS.Renderer2D;
    if (!R2) return false;
    try {
      R2.init(el('view'));
      Renderer = R2;
      G.rendererName = 'canvas2d';
      console.warn('[room13] WebGL 사용 불가 → Canvas 2D 폴백 (' + reason + ')');
      return true;
    } catch (e) {
      console.warn('[room13] Canvas 2D 폴백 실패', e);
      return false;
    }
  }

  function boot() {
    Audio.init();
    if (NS.MonsterArt) NS.MonsterArt.load();
    Input.init({ interact: onInteract, flash: onFlash, pause: onPause, mute: onMute, radio: toggleRadio });
    let glOk = false;
    try {
      Renderer.init(el('view'));
      glOk = !!(Renderer && Renderer.gl);
      if (!glOk) throw new Error('WebGL context unavailable');
      G.rendererName = 'webgl';
    } catch (e) {
      glOk = false;
      const why = (e && e.message) ? e.message : String(e);
      if (!useFallbackRenderer(why)) {
        el('loading').innerHTML = '<div class="ld-text">화면을 그리지 못했어.<br><span style="font-size:11px;opacity:.6">' +
          why.replace(/[<>&]/g, '') + '</span></div>';
        return;
      }
    }
    initQuality();
    loadLevel(Date.now() & 0xfffffff);
    resize();
    window.addEventListener('resize', resize);
    if (window.visualViewport) window.visualViewport.addEventListener('resize', resize);
    bindUI();
    if (window.R13_WEB && NS.LB) {
      NS.LB.init();
      NS.LB.show();
      G.menu = 'lobby';
      G.mode = 'title';
      G.titleT = 0;
      setTimeout(() => el('loading').classList.add('gone'), 200);
      Audio.loopTo('ambient', 0.36);
      Audio.loopTo('bgm', 0.22);
      setDiff(readDiff());
    } else {
      const lb = el('lobby');
      if (lb) lb.style.display = 'none';
      setDiff(readDiff());
      setTimeout(() => { el('loading').classList.add('gone'); showTitle(); }, 240);
    }
    G.lastT = performance.now();
    requestAnimationFrame(frame);
  }

  /* ================================================================ 화질 */
  function initQuality() {
    if (!NS.Quality) return;
    let gpu = '', maxTex = 0;
    try {
      const gl = Renderer && Renderer.gl;
      if (gl) {
        const dbg = gl.getExtension('WEBGL_debug_renderer_info');
        gpu = String(dbg ? (gl.getParameter(dbg.UNMASKED_RENDERER_WEBGL) || '') : (gl.getParameter(gl.RENDERER) || ''));
        maxTex = gl.getParameter(gl.MAX_TEXTURE_SIZE) || 0;
      }
    } catch (e) {}
    const coarse = !!(window.matchMedia && window.matchMedia('(pointer: coarse)').matches);
    NS.Quality.init({ gpu, maxTex, coarse, renderer2d: G.rendererName === 'canvas2d', onChange: () => { resize(); syncQualityUI(); } });
    syncQualityUI();
  }

  function syncQualityUI() {
    const Q = NS.Quality;
    if (Q && el('q-state')) {
      el('q-state').textContent = Q.modeLabel();
      for (const b of document.querySelectorAll('#q-opts .qbtn')) b.classList.toggle('on', b.dataset.q === Q.mode);
    }
    if (el('sens-state')) {
      el('sens-state').textContent = Input.sensLabel();
      for (const b of document.querySelectorAll('#sens-opts .qbtn')) b.classList.toggle('on', b.dataset.s === Input.sensLevel);
    }
  }

  let resizeRaf = 0;
  function resize() {
    if (resizeRaf) return;
    resizeRaf = requestAnimationFrame(() => {
      resizeRaf = 0;
      const w = window.innerWidth, h = window.innerHeight;
      const base = Math.min(window.devicePixelRatio || 1, 2);
      const qs = (NS.Quality && NS.Quality.active) ? NS.Quality.params.dpr : 1;
      const dpr = Math.max(0.75, base * qs);
      Renderer.resize(w, h, dpr);
      const sp = el('sp');
      if (sp) {
        sp.width = Math.max(1, Math.round(w * dpr));
        sp.height = Math.max(1, Math.round(h * dpr));
        G.spW = w; G.spH = h; G.spDpr = dpr;
      }
    });
  }

  /* ================================================================ 레벨 */
  function loadLevel(seed) {
    G.seed = seed >>> 0;
    G.stage = LEVEL.buildStage(G.seed);
    Renderer.setStage(G.stage);
    const sp = G.stage.spawn;
    G.player.x = sp.x; G.player.z = sp.z; G.player.yaw = sp.yaw; G.player.pitch = -0.02;
    G.player.vx = G.player.vz = 0; G.player.walk = 0;
    G.hidden = false; G.hideLocker = null; G.saved = null;
    el('locker-view').classList.remove('show');

    // 아이템 배치 — 씨앗으로 정해진다 (멀티 참가자도 같은 위치)
    const rnd = mulberry(G.seed ^ 0x9e3779b9);
    const free = shuffle(G.stage.fuseSpots, rnd);
    // 구역이 겹치지 않게 3개
    const picked = [];
    const zs = {};
    for (const f of free) {
      if (zs[f.zone]) continue;
      zs[f.zone] = 1; picked.push(f);
      if (picked.length >= 3) break;
    }
    while (picked.length < 3 && free.length > picked.length) picked.push(free[picked.length]);
    const off = shuffle(G.stage.officeFuseSpots, rnd).slice(0, 2);
    G.fuses = picked.map(f => ({ x: f.x, z: f.z, taken: false, office: false, id: 0 }))
      .concat(off.map(f => ({ x: f.x, z: f.z, taken: false, office: true, id: 0 })));
    G.fuses.forEach((f, i) => { f.id = i; });

    const ks = shuffle(G.stage.keySpots, rnd)[0];
    G.key = { x: ks.x, z: ks.z, taken: false };
    G.batteries = shuffle(G.stage.batterySpots, rnd).slice(0, 4).map(b => ({ x: b.x, z: b.z, taken: false }));

    G.hasKey = false; G.gateOpen = false; G.doorOpen = false; G.fuseDone = 0;
    const gate = G.stage.gate, door = G.stage.door;
    gate.open = false; gate.t = 0; gate.col.off = false;
    door.open = false; door.angle = 0; door.col.off = false;
    G.proctor = null; G.prowlers = [];
    G.map = new Uint8Array(G.stage.GW * G.stage.GH);
    G.mapDirty = true;
    G.searchObj = null; G.searchT = 0;
    G.lights = G.stage.lights.map(l => Object.assign({}, l));
    G.elapsed = 0; G.startMs = performance.now();
    G.hintTimer = 0; G.subTimer = 0; G.promptTxt = '';
    G.danger = 0; G.sightT = 0; G.blackoutT = 0;
    revealNow(true);
    updateHUD(true);
  }

  /* ================================================================ 흐름 */
  function showTitle() {
    G.mode = 'title'; G.menu = 'title'; G.titleT = 0;
    el('title').classList.add('show');
    el('hud').classList.remove('show');
    el('mapbox').classList.remove('show');
    el('stage').classList.remove('playing');
    document.body.classList.remove('playing');
    const s = G.stage.spawn;
    G.player.x = s.x; G.player.z = s.z; G.player.yaw = s.yaw; G.player.pitch = -0.02;
    Audio.loopTo('ambient', 0.42);
    Audio.loopTo('bgm', 0.30);
    Audio.loopTo('heartbeat', 0);
    syncTitleButtons();
  }

  function syncTitleButtons() {
    const netted = (G.netRole === 'host' || G.netRole === 'guest');
    const bs = el('btn-start'); if (bs) bs.hidden = netted;
    const tl = el('btn-title-lobby'); if (tl) tl.hidden = !netted || !window.R13_WEB;
    const nl = el('net-line'); if (nl) nl.style.display = netted ? '' : 'none';
  }

  function readSquadCount() {
    const b = document.querySelector('#opt-count .cnt.on');
    return b ? parseInt(b.dataset.n, 10) : 1;
  }

  /* 난이도 — 타이틀/로비에서 고른 값(보통 · 악몽) */
  function readDiff() {
    const b = document.querySelector('#opt-diff .dbtn.on') || document.querySelector('#lb-diff .dbtn.on');
    let d = b ? b.dataset.d : null;
    if (d !== 'nightmare' && d !== 'normal') {
      try { d = window.localStorage && window.localStorage.getItem('r13.diff'); } catch (e) { d = null; }
    }
    return d === 'nightmare' ? 'nightmare' : 'normal';
  }
  function setDiff(d) {
    const v = d === 'nightmare' ? 'nightmare' : 'normal';
    G.diff = v;
    for (const s of ['#opt-diff', '#lb-diff']) {
      for (const b of document.querySelectorAll(s + ' .dbtn')) b.classList.toggle('on', b.dataset.d === v);
    }
    try { if (window.localStorage) window.localStorage.setItem('r13.diff', v); } catch (e) {}
    return v;
  }

  function startGame(aiOverride) {
    Audio.unlock();
    Audio.loopTo('ambient', 0.30);
    Audio.loopTo('bgm', 0.58);
    el('title').classList.remove('show');
    el('loading').classList.add('gone');
    el('hud').classList.add('show');
    el('mapbox').classList.add('show');
    el('stage').classList.add('playing');
    document.body.classList.add('playing');
    if (NS.LB) el('lobby').style.display = 'none';
    G.mode = 'play'; G.menu = 'play';
    G.hp = 3; G.stamina = 100; G.battery = 100; G.flash = true; G.deaths = 0;
    G.jsLock = 0; G.fade = 1;
    G.diff = G.netDiff || readDiff();
    G.netDiff = null;
    G.netRole = (NS.NET && NS.NET.role === 'guest') ? 'guest'
      : ((NS.MP && NS.MP.role === 'host') || (NS.NET && NS.NET.role === 'host')) ? 'host' : 'offline';
    G.squadCount = G.netRole === 'guest' ? 0 : (aiOverride != null ? (aiOverride | 0) : readSquadCount());
    G.autoOn = el('opt-auto').classList.contains('on');
    const seed = G.seed;
    loadLevel(seed);
    if (G.netRole === 'guest' && NS.MP && NS.MP.seed) loadLevel(NS.MP.seed);
    G.map = new Uint8Array(G.stage.GW * G.stage.GH);
    revealNow(true);
    setupDanger();
    G.squadDead = new Set();          // 새 당직 — 동료는 다시 합류한다
    if (NS.Squad && G.netRole !== 'guest') {
      NS.Squad.onSay = (line) => { pushRadio(line); showSub(line, 3200); if (G.netRole === 'host' && NS.NET) NS.NET.broadcast({ t: 'ai', x: line }); };
      NS.Squad.onDeath = () => { if (G.netRole !== 'guest') updSquadHud(true); };
      NS.Squad.onFuse = (f) => collectFuse(f, 'ai');
      NS.Squad.onKey = () => { G.hasKey = true; G.key.taken = true; if (G.netRole === 'host' && NS.NET) NS.NET.broadcast({ t: 'key' }); updateHUD(true); };
      NS.Squad.onBattery = (n) => { G.battery = Math.min(100, G.battery + n); };
      NS.Squad.reset(G.squadCount, G.stage, G.player);
    }
    updSquadHud();
    el('radio-target').innerHTML = '<option value="-1">전원</option>' +
      (NS.Squad ? NS.Squad.members.map((m, i) => '<option value="' + i + '">' + m.name + '</option>').join('') : '');
    updRadioTitle();
    Input.setEnabled(true);
    G.fade = 1;
    showHint('매점에서 교무실 열쇠를 찾아라', 4200);
    syncTutorial();
    setTimeout(() => { if (G.mode === 'play') el('tutorial').classList.add('show'); }, 800);
    setTimeout(() => el('tutorial').classList.remove('show'), 9000);
    if (G.netRole === 'host' && NS.MP) NS.MP.begin('host', G.squadCount);
    updateHUD(true);
  }

  function updSquadHud(keepLog) {
    const n = G.squadCount;
    const members = NS.Squad ? NS.Squad.members : [];
    const alive = n > 0 ? (members.length ? members.filter(m => m.alive !== false).length : n) : 0;
    const dead = Math.max(0, n - alive);
    G.squadAlive = alive;
    const eln = el('squad-n');
    if (eln) eln.textContent = n > 0 ? ((alive > 0 ? (alive + 1) + '인' : '혼자') + (dead > 0 ? ' · 사망 ' + dead : '')) : '혼자';
    if (keepLog) return;
    updRadioTitle();
  }

  function toLobby() {
    try { if (NS.NET) NS.NET.leave(); } catch (e) {}
    if (NS.MP) { NS.MP.started = false; NS.MP.role = 'none'; NS.MP.reset(); }
    G.netRole = 'offline'; G.squadCount = 0;
    Audio.stopAllLoops();
    Input.setEnabled(false);
    ['pause', 'dead', 'win', 'locker-view', 'radio', 'title'].forEach(id => el(id) && el(id).classList.remove('show'));
    el('hud').classList.remove('show');
    el('mapbox').classList.remove('show');
    el('btn-radio').classList.remove('on');
    G.mode = 'title';
    if (window.R13_WEB && NS.LB) { NS.LB.show(); NS.LB.leaveRoom(); }
    else showTitle();
  }

  function onPause() {
    if (G.mode === 'play') {
      G.mode = 'pause'; Input.setEnabled(false);
      el('pause').classList.add('show');
      Audio.loopTo('heartbeat', 0);
    } else if (G.mode === 'pause') resume();
  }
  function resume() {
    G.mode = 'play'; Input.setEnabled(true);
    el('pause').classList.remove('show');
  }

  function restartGame() {
    ['dead', 'win', 'pause', 'locker-view'].forEach(id => el(id).classList.remove('show'));
    G.mode = 'play'; G.hp = 3; G.stamina = 100; G.battery = 100; G.deaths = 0;
    G.fade = 1;
    Audio.stopAllLoops();
    Audio.loopTo('ambient', 0.30); Audio.loopTo('bgm', 0.58);
    loadLevel(G.seed ^ 0x51ed270b);
    setupDanger();
    if (NS.Squad && G.netRole !== 'guest') NS.Squad.reset(G.squadCount, G.stage, G.player);
    if (NS.Squad) NS.Squad.onDeath = () => { if (G.netRole !== 'guest') updSquadHud(true); };
    G.squadAlive = (NS.Squad ? NS.Squad.members.filter(m => m.alive !== false).length : G.squadCount);
    updSquadHud(true);
    Input.setEnabled(true);
    G.mode = 'play';
    setTimeout(() => { G.fade = 0; }, 300);
  }

  function retryFloor() { restartGame(); }

  /* ================================================================ 위험 개체 */
  function peopleN() {
    let n = 1 + (G.netRole === 'guest' ? 0 : G.squadCount);
    if (NS.MP && NS.MP.started) n += Object.keys(NS.MP.remote || {}).length;
    return clamp(n, 1, 30);
  }

  function setupDanger() {
    const S = G.stage;
    const N = peopleN();
    G.diffN = N;
    const nm = G.diff === 'nightmare';
    // 그림자 당직자 (The Proctor)
    const start = S.patrol[Math.floor(S.patrol.length * 0.75) % S.patrol.length];
    G.proctor = {
      x: start.x, z: start.z, yaw: Math.PI, state: 'patrol',
      path: null, target: null, pathT: 0, pauseT: 1.2 + Math.random() * 2,
      alert: 0, loseT: 0, lastX: start.x, lastZ: start.z, stuck: 0,
      baseSpeed: (1.72 + 0.045 * N) * (nm ? 1.18 : 1),
      chaseSpeed: Math.min(nm ? 5.3 : 4.95, (3.55 + 0.055 * N) * (nm ? 1.12 : 1)),
      sight: (1 + 0.022 * N) * (nm ? 1.14 : 1),
      stun: 0, zone: start.zone, phase: Math.random() * 6.28, scale: 1.2,
      farT: 0, reposCool: 0
    };
    // 추가 배회 개체
    const extra = N <= 4 ? 0 : N <= 12 ? 1 : N <= 22 ? 2 : 3;
    G.prowlers = [];
    for (let i = 0; i < extra; i++) {
      const p = S.patrol[(i * 4 + 2) % S.patrol.length];
      G.prowlers.push({
        x: p.x, z: p.z, yaw: 0, state: 'patrol', alert: 0, chaseT: 0,
        speed: (1.35 + 0.03 * N) * (nm ? 1.12 : 1), sight: (0.8 + 0.02 * N) * (nm ? 1.1 : 1),
        path: null, target: null, pathT: 0, pauseT: 1 + i, phase: Math.random() * 6,
        lastX: p.x, lastZ: p.z, stun: 0, respawnT: 0
      });
    }
  }

  /* 인원/난이도와 상관없이 "너무 오래 안 보이면" 근처 사각지대로 스며든다 */
  const FAR_REPOS = 22;   // 초
  function proctorRelocate(force) {
    const S = G.stage, P = G.player, pr = G.proctor;
    if (!S || !pr) return false;
    const spots = S.patrol.concat(S.officePatrol || []);
    let best = null, bestScore = -1e9;
    for (const p of spots) {
      const d = Math.hypot(p.x - P.x, p.z - P.z);
      if (d < (force ? 6.5 : 8) || d > 17) continue;
      if (lineOfSight(S, P.x, P.z, p.x, p.z)) continue;      // 지금 못 보는 자리
      const score = Math.random() * 2.2 + (d > 10 ? 1.2 : 0) + (p.zone && p.zone !== pr.zone ? 0.6 : 0);
      if (score > bestScore) { bestScore = score; best = p; }
    }
    if (!best) {
      // 사각지대가 없으면 가장 먼 순찰점으로
      for (const p of spots) {
        const d = Math.hypot(p.x - P.x, p.z - P.z);
        if (!best || d > Math.hypot(best.x - P.x, best.z - P.z)) best = p;
      }
    }
    if (!best) return false;
    const pd = Math.hypot(best.x - P.x, best.z - P.z);
    if (pd < 5.5) return false;
    pr.x = best.x; pr.z = best.z; pr.lastX = pr.x; pr.lastZ = pr.z;
    pr.path = null; pr.pathT = 0; pr.state = 'patrol'; pr.alert = 0;
    pr.pauseT = 0.4 + Math.random() * 0.8; pr.farT = 0; pr.reposCool = 6;
    pr.yaw = Math.atan2(P.x - pr.x, P.z - pr.z) + Math.PI;
    Audio.play(Math.random() < 0.5 ? 'psst_left' : 'psst_right', { vol: 0.34, rate: 0.78 });
    G.glitch = Math.max(G.glitch, 0.18);
    return true;
  }

  /* ================================================================ 조작 */
  function onFlash() {
    if (G.mode !== 'play' || G.hidden) return;
    if (G.battery <= 0) { showSub('배터리가 없다…', 1600); return; }
    G.flash = !G.flash;
    el('btn-flash').classList.toggle('off', !G.flash);
    Audio.play('flicker', { vol: 0.18, rate: 1.25 });
  }

  function nearestLocker() {
    if (!G.stage) return null;
    let best = null, bd = 1e9;
    for (const l of G.stage.lockers) {
      const d = Math.hypot(l.fx - G.player.x, l.fz - G.player.z);
      if (d < bd) { bd = d; best = l; }
    }
    return best ? { l: best, d: bd } : null;
  }

  function nearestCabinet() {
    let best = null, bd = 1e9;
    for (const s of G.stage.searchables) {
      if (s.searched) continue;
      const d = Math.hypot(s.x - G.player.x, s.z - G.player.z);
      if (d < bd) { bd = d; best = s; }
    }
    return best ? { o: best, d: bd } : null;
  }

  function nearestItem(list, r) {
    let best = null, bd = r || 1.4;
    for (const it of list) {
      if (it.taken) continue;
      if (it.office && !G.gateOpen) continue;
      const d = Math.hypot(it.x - G.player.x, it.z - G.player.z);
      if (d < bd) { bd = d; best = it; }
    }
    return best ? { o: best, d: bd } : null;
  }

  function onInteract() {
    if (G.mode !== 'play') return;
    if (G.hidden) { exitLocker(); return; }
    if (G.searchObj) return;
    const P = G.player, S = G.stage;
    // 13호실 철문
    const dd = Math.hypot(P.x - S.door.x, P.z - S.door.z);
    if (dd < 2.3) { tryDoor13(); return; }
    // 교무실 철창
    const gd = Math.hypot(P.x - S.gate.x, P.z - S.gate.z);
    if (gd < 2.2 && !G.gateOpen) { tryGate(); return; }
    // 퓨즈 / 열쇠 / 배터리
    const f = nearestItem(G.fuses, 1.5);
    if (f) { collectFuse(f.o); return; }
    const k = nearestItem([G.key], 1.5);
    if (k) { pickKey(); return; }
    const b = nearestItem(G.batteries, 1.4);
    if (b) { pickBattery(b.o); return; }
    // 수색 캐비닛
    const cab = nearestCabinet();
    if (cab && cab.d < 1.7) { startSearch(cab.o); return; }
    // 사물함
    const lk = nearestLocker();
    if (lk && lk.d < 1.9) { enterLocker(lk.l); return; }
  }

  function tryDoor13() {
    const S = G.stage;
    if (S.door.open) return;
    if (G.fuseDone < 5) {
      Audio.play('locked', { vol: 0.5 });
      showSub('전원이 없다 — 퓨즈 ' + G.fuseDone + '/5. 다섯 개를 모아야 한다.', 2600);
      if (G.netRole !== 'guest' && NS.Squad) NS.Squad.say('13호실은 아직 잠겨 있어. 퓨즈가 ' + G.fuseDone + '/5.', true);
      return;
    }
    if (G.netRole === 'guest') { if (NS.NET) NS.NET.send({ t: 'door' }); return; }
    S.door.open = true; S.door.col.off = true;
    Audio.play('locked', { vol: 0.5, rate: 0.9 });
    Audio.play('door', { vol: 1 });
    G.shake = Math.max(G.shake, 0.4);
    G.white = 0.4;
    showSub('철문이 열린다…', 2400);
    if (NS.Squad) NS.Squad.say('열렸어!! 나가자!', true);
    if (G.netRole === 'host' && NS.NET) NS.NET.broadcast({ t: 'door' });
    setTimeout(() => win(), 1500);
  }

  function tryGate() {
    if (G.gateOpen) return;
    if (!G.hasKey) {
      Audio.play('locked', { vol: 0.5, rate: 1.15 });
      showSub('잠겨 있다 — 매점에서 교무실 열쇠를 찾아야 한다.', 2600);
      return;
    }
    if (G.netRole === 'guest') { if (NS.NET) NS.NET.send({ t: 'gate' }); return; }
    openGate(true);
    if (G.netRole === 'host' && NS.NET) NS.NET.broadcast({ t: 'gate' });
  }

  function openGate(local) {
    const g = G.stage.gate;
    if (g.open) return;
    g.open = true;
    g.col.off = true;
    G.gateOpen = true;
    Audio.play('door', { vol: 0.8, rate: 1.1 });
    Audio.play('locked', { vol: 0.4, rate: 1.5 });
    G.shake = Math.max(G.shake, 0.2);
    showSub('교무실 철창이 옆으로 밀린다.', 2200);
    if (NS.Squad) NS.Squad.say('교무실 열렸어! 안에 퓨즈 두 개 있을 거야.', true);
    updateHUD(true);
  }

  function collectFuse(f, by) {
    if (!f || f.taken) return;
    if (f.office && !G.gateOpen) return;
    f.taken = true;
    G.fuseDone = G.fuses.filter(x => x.taken).length;
    Audio.play('locked', { vol: 0.35, rate: 1.6 });
    showSub('비상전원 퓨즈 — ' + G.fuseDone + '/5', 2200);
    G.glitch = Math.max(G.glitch, 0.18);
    updateHUD(true);
    if (G.fuseDone === 5) {
      showHint('다섯 개 다 모았다 — 13호실 철문으로!', 3400);
      if (NS.Squad) NS.Squad.say('퓨즈 5개 전부! 13호실로 가자!', true);
    }
    if (by !== 'ai' && G.netRole === 'guest' && NS.NET) NS.NET.send({ t: 'fuse', id: f.id });
    if (by !== 'ai' && G.netRole === 'host' && NS.NET) NS.NET.broadcast({ t: 'fuse', id: f.id });
  }

  function pickKey() {
    if (!G.key || G.key.taken) return;
    G.key.taken = true; G.hasKey = true;
    Audio.play('knock', { vol: 0.3, rate: 1.7 });
    showSub('교무실 열쇠를 챙겼다.', 2400);
    updateHUD(true);
    if (G.netRole === 'guest' && NS.NET) NS.NET.send({ t: 'key' });
    else if (G.netRole === 'host' && NS.NET) NS.NET.broadcast({ t: 'key' });
  }

  function pickBattery(b) {
    if (!b || b.taken) return;
    b.taken = true;
    G.battery = Math.min(100, G.battery + 34);
    Audio.play('locked', { vol: 0.3, rate: 1.8 });
    showSub('손전등 배터리 — +34%', 2000);
  }

  function startSearch(o) {
    G.searchObj = o; G.searchT = 0;
    Audio.play('knock', { vol: 0.28, rate: 1.3 });
    showSub('캐비닛을 연다…', 1100);
  }

  function updateSearch(dt) {
    if (!G.searchObj) return;
    const o = G.searchObj;
    if (Math.hypot(o.x - G.player.x, o.z - G.player.z) > 1.8) { G.searchObj = null; return; }
    G.searchT += dt;
    if (G.searchT < 0.85) return;
    G.searchObj = null; G.searchT = 0;
    o.searched = true;
    if (o.loot === 'battery') {
      G.battery = Math.min(100, G.battery + 30);
      Audio.play('locked', { vol: 0.3, rate: 1.7 });
      showSub('배터리 발견 — +30%', 2200);
    } else if (o.loot === 'note') {
      Audio.play('knock', { vol: 0.2, rate: 0.75 });
      showSub('쪽지: ' + o.note, 5600);
      pushRadio('쪽지 — ' + o.note);
      G.glitch = Math.max(G.glitch, 0.12);
    } else {
      showSub('먼지뿐이다.', 1800);
    }
  }

  function enterLocker(l) {
    G.hidden = true; G.hideLocker = l;
    G.saved = { x: G.player.x, z: G.player.z };
    G.player.x = l.fx; G.player.z = l.fz;
    G.hideYaw = l.yaw; G.hidePitch = -0.02;
    G.player.yaw = l.yaw; G.player.pitch = -0.02;
    G.player.vx = G.player.vz = 0;
    el('locker-view').classList.add('show');
    Audio.play('locked', { vol: 0.4, rate: 0.85 });
    G.shake = Math.max(G.shake, 0.12);
    // 바로 앞에서 지켜보는 당직자 — 숨는 걸 봄 → 2초 뒤 강제로 열린다
    const pr = G.proctor;
    let watched = false;
    if (pr && pr.stun <= 0 && pr.state !== 'patrol') {
      const dd = Math.hypot(pr.x - l.fx, pr.z - l.fz);
      const ang = Math.abs(angNorm(Math.atan2(l.fx - pr.x, l.fz - pr.z) - pr.yaw));
      if (dd < 4.6 && ang < 1.0 && lineOfSight(G.stage, pr.x, pr.z, l.fx, l.fz)) watched = true;
    }
    G.hideWatched = watched ? 2.0 : 0;
    if (watched) showSub('…봤다. 숨을 죽여.', 1400);
  }
  function exitLocker() {
    G.hidden = false;
    G.hideWatched = 0;
    el('locker-view').classList.remove('show');
    if (G.saved) { G.player.x = G.saved.x; G.player.z = G.saved.z; }
    Audio.play('locked', { vol: 0.3, rate: 1.1 });
  }

  /* 들킨 채 숨었을 때 — 2초 뒤 사물함 문이 강제로 열린다 */
  function lockerBusted() {
    G.hideWatched = 0;
    G.hidden = false;
    el('locker-view').classList.remove('show');
    Audio.play('door', { vol: 0.9, rate: 0.7 });
    Audio.play('scare', { vol: 0.7 });
    G.shake = Math.max(G.shake, 1.3);
    G.glitch = Math.max(G.glitch, 0.9);
    showSub('사물함 문이 열렸다…!', 1500);
    const pr = G.proctor;
    if (pr && pr.stun <= 0) { pr.alert = 1.5; pr.state = 'chase'; pr.loseT = 0; pr.path = null; }
    damage(1, '사물함 문이 열렸다');
    jumpScare('jumpscare', 900);
  }

  /* ================================================================ 프레임 */
  let last = 0;
  function frame(now) {
    let dt = (now - last) / 1000;
    last = now;
    if (!isFinite(dt) || dt <= 0) dt = 0.016;
    const raw = dt;
    dt = Math.min(dt, 0.1);
    if (NS.Quality && G.mode !== 'pause') NS.Quality.tick(raw);
    G.time += dt;

    if (G.mode === 'play') update(dt);
    else if (G.mode === 'title') updateTitle(dt);

    G.shake = Math.max(0, G.shake - dt * 1.9);
    G.damageFx = Math.max(0, G.damageFx - dt * 0.9);
    G.glitch = Math.max(0, G.glitch - dt * 1.3);
    G.flashFx = Math.max(0, G.flashFx - dt * 2.2);
    G.white = Math.max(0, G.white - dt * 1.1);
    if (G.hintTimer > 0) { G.hintTimer -= dt; if (G.hintTimer <= 0) el('hint').classList.remove('show'); }
    if (G.subTimer > 0) { G.subTimer -= dt; if (G.subTimer <= 0) el('sub').classList.remove('show'); }

    Audio.tick(dt);
    updateMap(dt);
    renderScene(dt);
    requestAnimationFrame(frame);
  }

  function updateTitle(dt) {
    G.titleT += dt;
    const S = G.stage, P = G.player;
    const t = G.titleT;
    P.x = 6.0 + Math.sin(t * 0.14) * 1.6;
    P.z = 19.4 + Math.cos(t * 0.11) * 0.5;
    P.yaw = Math.PI / 2 + Math.sin(t * 0.17) * 0.16;
    P.pitch = -0.02 + Math.sin(t * 0.21) * 0.02;
    P.speed = 0;
    updateLights(dt);
  }

  /* ---------------------------------------------------------------- 플레이 */
  function update(dt) {
    const P = G.player, S = G.stage;
    G.levelT += dt;
    if (G.fade > 0) G.fade = Math.max(0, G.fade - dt * 1.6);
    G.elapsed = (performance.now() - G.startMs) / 1000;

    // 시점
    const look = Input.consumeLook();
    // 사물함 발각 타이머 — 문이 열릴 때까지 2초
    if (G.hidden && G.hideWatched > 0) {
      G.hideWatched -= dt;
      if (G.hideWatched <= 0) { lockerBusted(); return; }
    } else if (!G.hidden) G.hideWatched = 0;
    if (G.hidden) {
      P.yaw = clamp(P.yaw - look.x, G.hideYaw - 0.4, G.hideYaw + 0.4);
      P.pitch = clamp(P.pitch - look.y, -0.5, 0.4);
    } else {
      P.yaw = angNorm(P.yaw - look.x);
      P.pitch = clamp(P.pitch - look.y, -1.3, 1.3);
    }

    // 자동 플레이
    const bot = G.autoOn ? botThink(dt) : null;
    const kb = Input.keyboardVector();
    let mx = Input.move.x + kb.x, my = Input.move.y + kb.y;
    let sprint = (Input.sprint || Input.runBtn || Input.sprintKey()) && !G.hidden;
    if (G.hidden) { mx = 0; my = 0; }
    if (bot) {
      if (bot.yaw != null) P.yaw += angNorm(bot.yaw - P.yaw) * Math.min(1, dt * 5.5);
      if (bot.pitch != null) P.pitch = lerp(P.pitch, bot.pitch, Math.min(1, dt * 4));
      mx = bot.mx; my = bot.my; sprint = bot.sprint;
      if (bot.interact) { G.botActT -= dt; if (G.botActT <= 0) { onInteract(); G.botActT = 0.5; } }
    }
    const mm = Math.hypot(mx, my);
    if (mm > 1) { mx /= mm; my /= mm; }
    // 초기 버전의 경쾌한 템포 — 걷기 3.4m/s · 달리기 5.6m/s
    const canSprint = G.stamina > 1 && !G.hidden;
    let speed = (sprint && canSprint) ? 5.6 : 3.4;
    if (G.diff === 'nightmare') speed *= 1.02;
    if (G.hidden) speed = 0;
    const fwdX = Math.sin(P.yaw), fwdZ = Math.cos(P.yaw);
    const rgtX = -Math.cos(P.yaw), rgtZ = Math.sin(P.yaw);
    P.vx = lerp(P.vx, (fwdX * my + rgtX * mx) * speed, Math.min(1, dt * 9));
    P.vz = lerp(P.vz, (fwdZ * my + rgtZ * mx) * speed, Math.min(1, dt * 9));
    const moving = Math.hypot(P.vx, P.vz) > 0.22;
    if (moving) {
      const r = collide(S, P.x + P.vx * dt, P.z + P.vz * dt, 0.33);
      const moved = Math.hypot(r.x - P.x, r.z - P.z) / Math.max(dt, 1e-4);
      P.x = r.x; P.z = r.z; P.speed = moved;
      if (moved < 0.4) { P.vx *= 0.5; P.vz *= 0.5; }
    } else { P.speed = 0; P.vx *= 0.82; P.vz *= 0.82; }

    const sprinting = sprint && canSprint && moving && Math.hypot(P.vx, P.vz) > 4.0;
    if (sprinting) G.stamina = Math.max(0, G.stamina - dt * (G.diff === 'nightmare' ? 23 : 20));
    else G.stamina = Math.min(100, G.stamina + dt * (G.hidden ? 9 : (G.diff === 'nightmare' ? 12.5 : 15)));
    el('sta').classList.toggle('show', G.stamina < 99.5);
    el('sta-fill').style.width = G.stamina + '%';
    const runBtn = el('btn-run');
    if (runBtn) {
      runBtn.classList.toggle('on', !!(sprint && canSprint && moving));
      runBtn.classList.toggle('tired', G.stamina < 18);
      if (runBtn.style) runBtn.style.setProperty('--sta', (G.stamina / 100).toFixed(3));
    }

    const dist = P.speed * dt;
    P.walk += dist;
    const stepLen = sprinting ? 1.2 : 1.7;
    if (moving && P.walk > stepLen) {
      P.walk = 0;
      Audio.play('step', { vol: clamp(0.16 + P.speed * 0.06, 0.2, 0.5), rate: 0.9 + Math.random() * 0.16 });
    }
    P.bob += dist * 1.9;
    Audio.loopTo('breath', sprinting ? 0.34 : (G.danger > 0.4 ? 0.18 : 0.05));

    updateBattery(dt);
    updateLights(dt);
    updateSearch(dt);
    updateSquad(dt);
    updateProctor(dt);
    updateProwlers(dt);
    updateGateAnim(dt);
    updateDanger(dt);
    updateTags();
    updateHUD(false);
    if (NS.MP && NS.MP.started) NS.MP.tick(dt);
  }

  function updateBattery(dt) {
    if (G.flash && !G.hidden) {
      G.battery = Math.max(0, G.battery - dt * 0.95);
      if (G.battery <= 0) {
        G.flash = false;
        el('btn-flash').classList.add('off');
        Audio.play('flicker', { vol: 0.4 });
        showSub('손전등이 꺼졌다.', 1800);
      }
    }
    G.flashLevel = G.flash ? (0.94 + Math.sin(G.time * 23) * 0.03 + (G.battery < 22 ? (Math.random() < 0.09 ? -0.55 : 0.04) : 0)) : 0;
    el('bat-fill').style.width = G.battery.toFixed(0) + '%';
    el('bat').classList.toggle('low', G.battery < 22);
  }

  function updateLights(dt) {
    const lights = G.lights;
    const dead = G.blackoutT > 0;
    if (G.blackoutT > 0) G.blackoutT -= dt;
    for (const l of lights) {
      if (l.flicker == null) continue;
      const base = l.flickerer = (l.flickerer == null ? 1 : l.flickerer);
      const ph = G.time * (l.spd || 1) + (l.phase || 0);
      const n = Math.sin(ph * 3.1) * 0.5 + Math.sin(ph * 7.7) * 0.3 + Math.sin(ph * 17.3) * 0.2;
      let f = 1 - l.flicker * (0.5 + 0.5 * n);
      if (dead) f *= 0.12;
      l.flick = clamp(f, 0.03, 1.25);
      l.power = l.power0 || (l.power0 = l.power);
      l.power = l.power0;
    }
  }

  /* ---------------------------------------------------------------- 손전등 감지 */
  function proctorSeesPoint(x, z, sightMul) {
    const P = G.player;
    const S = G.stage;
    if (G.hidden) return 0;
    if (dist2(x, z, P.x, P.z) > 22 * 22) return 0;
    if (!lineOfSight(S, x, z, P.x, P.z)) {
      // 아주 가까우면 벽 모서리 너머도 느낀다
      if (Math.hypot(x - P.x, z - P.z) > 2.2) return 0;
    }
    const d = Math.hypot(x - P.x, z - P.z);
    const flashOn = G.flash && G.battery > 0;
    const range = (flashOn ? 16.5 : 4.8) * (sightMul || 1);
    if (d > range) return 0;
    return clamp(1 - d / range, 0.18, 1) * (flashOn ? 1 : 0.5);
  }

  function updateProctor(dt) {
    const pr = G.proctor;
    if (!pr) return;
    const S = G.stage, P = G.player;
    if (pr.stun > 0) {
      pr.stun -= dt;
      pr.state = 'patrol';
      pr.alert = Math.max(0, pr.alert - dt * 2);
      if (pr.stun <= 0) { pr.path = null; pr.pauseT = 0.2; }
      return;
    }
    const d = Math.hypot(pr.x - P.x, pr.z - P.z);
    const see = proctorSeesPoint(pr.x, pr.z, pr.sight);
    const nm = G.diff === 'nightmare';
    // 발소리 (뛰는 소리)
    const hear = (!G.hidden && P.speed > 4.4 && d < (nm ? 14 : 11)) ? 0.6 : 0;
    const target = Math.max(see, hear);
    if (target > 0.02) pr.alert = clamp(pr.alert + target * dt * (nm ? 1.85 : 1.55), 0, 1.4);
    else pr.alert = Math.max(0, pr.alert - dt * 0.42);

    /* 22초 넘게 플레이어와 멀어져 있으면 근처 사각지대로 은밀히 재배치 */
    if (pr.reposCool > 0) pr.reposCool -= dt;
    if (pr.state !== 'chase' && d > 22) {
      pr.farT += dt;
      if (pr.farT >= FAR_REPOS && pr.reposCool <= 0) { proctorRelocate(false); pr.farT = 0; }
    } else if (d <= 22) {
      pr.farT = Math.max(0, pr.farT - dt * 2.2);
    }

    /* 사물함 은신 — 당직자가 바로 앞에서 지켜보고 있으면 2초 뒤 문이 열린다 */
    if (G.hidden && pr.state === 'chase' && d < 3.4 && (G.hideWatched || 0) <= 0) G.hideWatched = 2.0;

    if (pr.state !== 'chase' && pr.alert >= 1) {
      pr.state = 'chase';
      pr.loseT = 0;
      Audio.play('scare', { vol: 0.5 });
      Audio.loopTo('siren', 0.4);
      Audio.loopTo('heartbeat', 0.6);
      showSub('…들켰다. 뛰어!', 2000);
      G.glitch = Math.max(G.glitch, 0.8);
      G.shake = Math.max(G.shake, 0.5);
      if (NS.Squad) NS.Squad.say('쟤가 너 봤어!! 뛰어!!', true);
    }

    if (pr.state === 'chase') {
      pr.loseT = see > 0.01 ? 0 : pr.loseT + dt;
      pr.pathT -= dt;
      if (pr.pathT <= 0) {
        pr.pathT = 0.42;
        pr.path = navPath(S, pr.x, pr.z, P.x, P.z);
      }
      pr.speedNow = pr.chaseSpeed;
      if (pr.loseT > 4.2) {
        pr.state = 'search'; pr.searchT = 6; pr.path = null;
        Audio.loopTo('siren', 0);
        Audio.loopTo('heartbeat', 0.2);
      }
      if (!G.hidden && d < 1.15) {
        proctorHit();
        return;
      }
    } else if (pr.state === 'search') {
      pr.searchT -= dt;
      pr.speedNow = pr.baseSpeed * 1.5;
      if (!pr.path) pr.path = navPath(S, pr.x, pr.z, P.x, P.z);
      if (pr.searchT <= 0) { pr.state = 'patrol'; pr.path = null; pr.pauseT = 0.6; }
    } else {
      pr.speedNow = pr.baseSpeed;
    }

    // 순찰 목표
    pr.pauseT -= dt;
    if (pr.state === 'patrol' && (!pr.path || !pr.path.length)) {
      if (pr.pauseT > 0) {
        pr.yaw += Math.sin(G.time * 1.3 + pr.phase) * dt * 1.2;
      } else {
        const spots = (G.gateOpen ? S.patrol.concat(S.officePatrol) : S.patrol).filter(p => !pr.lastZone || p.zone !== pr.lastZone || Math.random() < 0.2);
        const t = spots[(Math.random() * spots.length) | 0] || S.patrol[0];
        pr.target = t; pr.path = navPath(S, pr.x, pr.z, t.x, t.z); pr.pathT = 0;
        pr.pauseT = 0;
      }
    }

    // 이동
    if (pr.path && pr.path.length) {
      const wp = pr.path[0];
      const dx = wp.x - pr.x, dz = wp.z - pr.z;
      const dd = Math.hypot(dx, dz);
      if (dd < 0.4) {
        pr.path.shift();
        if (!pr.path.length && pr.state === 'patrol') { pr.pauseT = 1.1 + Math.random() * 2.2; pr.lastZone = pr.target ? pr.target.zone : null; }
      } else {
        const want = Math.atan2(dx, dz);
        pr.yaw += angNorm(want - pr.yaw) * Math.min(1, dt * 4.4);
        const step = Math.min(dd, pr.speedNow * dt);
        const c = collide(S, pr.x + Math.sin(pr.yaw) * step, pr.z + Math.cos(pr.yaw) * step, 0.4);
        pr.x = c.x; pr.z = c.z;
        pr.phase += dt * 4.4;
      }
    }
    // 끼임
    if (Math.hypot(pr.x - pr.lastX, pr.z - pr.lastZ) < 0.03 && pr.state !== 'patrol') pr.stuck += dt;
    else pr.stuck = 0;
    pr.lastX = pr.x; pr.lastZ = pr.z;
    if (pr.stuck > 1.4) { pr.stuck = 0; pr.path = null; pr.pathT = 0.3; }

    // 접근 공포 연출
    if (d < 14) {
      G.danger = Math.max(G.danger, clamp(1 - d / 14, 0, 1) * (pr.state === 'chase' ? 1 : 0.75));
      if (d < 8) {
        const want = Math.max(0, 1 - d / 8);
        Audio.loopTo('heartbeat', clamp(0.18 + want * 0.8, 0, 1));
      }
    }
  }

  function proctorHit() {
    const pr = G.proctor;
    damage(1, '그림자 당직자에게 잡혔다');
    jumpScare('jumpscare', 1200);
    G.shake = 1.6;
    if (pr) {
      pr.stun = 7;
      // 멀리 떨어진 지점으로 물러난다
      const S = G.stage;
      let best = S.patrol[0], bd = -1;
      for (const p of S.patrol) {
        const d = Math.hypot(p.x - G.player.x, p.z - G.player.z);
        if (d > bd) { bd = d; best = p; }
      }
      pr.x = best.x; pr.z = best.z; pr.path = null; pr.alert = 0; pr.state = 'patrol';
      pr.pauseT = 2.4;
      Audio.loopTo('siren', 0);
    }
  }

  function updateProwlers(dt) {
    const S = G.stage, P = G.player;
    for (const w of G.prowlers) {
      if (w.stun > 0) { w.stun -= dt; continue; }
      const d = Math.hypot(w.x - P.x, w.z - P.z);
      const see = proctorSeesPoint(w.x, w.z, w.sight) * 0.9;
      w.alert = clamp(w.alert + (see > 0.02 ? see * dt * 1.2 : -dt * 0.5), 0, 1.2);
      if (w.state !== 'chase' && w.alert >= 1) {
        w.state = 'chase'; w.chaseT = 5.5;
        Audio.play('psst_right', { vol: 0.4, rate: 0.9 });
        G.glitch = Math.max(G.glitch, 0.35);
      }
      if (w.state === 'chase') {
        w.chaseT -= dt;
        w.pathT -= dt;
        if (w.pathT <= 0) { w.pathT = 0.5; w.path = navPath(S, w.x, w.z, P.x, P.z); }
        if (!G.hidden && d < 1.05) {
          damage(1, '어둠 속의 무언가에게 붙잡혔다');
          jumpScare('whisper', 900);
          w.stun = 8; w.state = 'patrol'; w.alert = 0; w.path = null;
          const t = S.patrol[(Math.random() * S.patrol.length) | 0];
          w.x = t.x; w.z = t.z;
          continue;
        }
        if (w.chaseT <= 0) { w.state = 'patrol'; w.alert = 0; w.path = null; }
      }
      w.pauseT -= dt;
      if (!w.path || !w.path.length) {
        if (w.pauseT > 0) { w.yaw += Math.sin(G.time + w.phase) * dt; }
        else {
          const t = S.patrol[(Math.random() * S.patrol.length) | 0];
          w.path = navPath(S, w.x, w.z, t.x, t.z); w.pathT = 0; w.pauseT = 0;
        }
      }
      if (w.path && w.path.length) {
        const wp = w.path[0];
        const dx = wp.x - w.x, dz = wp.z - w.z;
        const dd = Math.hypot(dx, dz);
        if (dd < 0.4) { w.path.shift(); if (!w.path.length) w.pauseT = 1.4 + Math.random() * 2; }
        else {
          const sp = (w.state === 'chase' ? 2.9 : w.speed) * (1 + 0.01 * (G.diffN || 1));
          const want = Math.atan2(dx, dz);
          w.yaw += angNorm(want - w.yaw) * Math.min(1, dt * 4);
          const c = collide(S, w.x + Math.sin(w.yaw) * Math.min(dd, sp * dt), w.z + Math.cos(w.yaw) * Math.min(dd, sp * dt), 0.36);
          w.x = c.x; w.z = c.z; w.phase += dt * 4;
        }
      }
    }
  }

  function updateGateAnim(dt) {
    const g = G.stage.gate;
    if (!g) return;
    const target = g.open ? 1 : 0;
    g.t = g.t == null ? target : g.t;
    g.t = lerp(g.t, target, Math.min(1, dt * 2.4));
    if (g.open && g.t > 0.96) g.t = 1;
    const d = G.stage.door;
    if (d.open && d.angle < 1.65) d.angle = Math.min(1.65, d.angle + dt * 2.2);
  }

  function updateDanger(dt) {
    const pr = G.proctor;
    const P = G.player;
    let base = 0, d = 99;
    if (pr) {
      d = Math.hypot(pr.x - P.x, pr.z - P.z);
      base = clamp(1 - d / 13, 0, 1);
      if (pr.state === 'chase') base = Math.max(base, 0.72);
    }
    G.danger = Math.max(G.danger * (1 - Math.min(1, dt * 1.6)), base);

    /* 근접 공포 — 심장박동 가속 · 붉은 비네트 · 화면 흔들림 · 형광등 깜빡임 */
    if (pr && pr.stun <= 0) {
      const near = clamp(1 - d / 13, 0, 1);
      if (near > 0.02) {
        G.heartT = near;
        Audio.loopTo('heartbeat', clamp(0.16 + near * 0.9, 0, 1));
        Audio.loopRate('heartbeat', 0.82 + near * 1.0 + (pr.state === 'chase' ? 0.16 : 0));
      } else if (G.heartT > 0 || G.danger < 0.16) {
        G.heartT = 0;
        if (d > 15 && pr.state !== 'chase') { Audio.loopTo('heartbeat', 0); Audio.loopRate('heartbeat', 1); }
      }
      // 가까울수록 전선이 불안하게 깜인다
      if (G.danger > 0.4 || d < 9) {
        const k = clamp(1 - d / 9, 0, 1);
        for (const l of G.lights) {
          if (l.kind !== 'ceil') continue;
          if (Math.hypot(l.x - P.x, l.z - P.z) > 11) continue;
          const dips = Math.random() < dt * (1.2 + k * 7.5);
          if (dips) l.flick = Math.min(l.flick, 0.18 + Math.random() * 0.42);
          else l.flick = Math.min(l.flick, 1.02 - k * 0.16);
        }
      }
    }

    if (G.danger > 0.5) {
      G.shake = Math.max(G.shake, (G.danger - 0.45) * 0.85);
      if (G.danger > 0.86 && Math.random() < dt * 0.8) G.glitch = Math.max(G.glitch, 0.3);
      if (G.danger > 0.94 && Math.random() < dt * 0.5) G.damageFx = Math.max(G.damageFx, 0.45);
    }
    const dg = el('danger');
    if (dg) dg.style.opacity = (clamp(G.danger, 0, 1) * 0.72 + (G.hp <= 1 ? 0.12 : 0)).toFixed(2);
    if (G.danger < 0.18 && pr && pr.state !== 'chase') { Audio.loopTo('heartbeat', 0); Audio.loopRate('heartbeat', 1); }
  }

  function updateSquad(dt) {
    if (!NS.Squad || G.netRole === 'guest' || !G.squadCount) return;
    NS.Squad.update(dt, G);
  }

  /* ---------------------------------------------------------------- 자동 플레이 */
  function botThink(dt) {
    const P = G.player, S = G.stage;
    const pr = G.proctor;
    const danger = pr && (pr.state === 'chase' || Math.hypot(pr.x - P.x, pr.z - P.z) < 6.5);
    if (!G.bot) G.bot = { path: null, t: 0, goal: null };
    const B = G.bot;
    B.t -= dt;

    if (danger && !G.gateOpenLock) {
      const lk = nearestLocker();
      if (lk && lk.d < 8) {
        if (lk.d < 1.5) { if (!G.hidden) enterLocker(lk.l); return { mx: 0, my: 0, sprint: false, yaw: P.yaw }; }
        const p = navPath(S, P.x, P.z, lk.l.fx, lk.l.fz);
        if (p && p.length) return steer(p, true);
      }
      if (G.hidden) return { mx: 0, my: 0, sprint: false };
    } else if (G.hidden && (!pr || pr.state !== 'chase')) {
      exitLocker();
    }

    if (!B.goal || B.t <= 0 || !B.path || !B.path.length) {
      B.t = 0.9;
      let goal = null;
      if (!G.hasKey && G.key && !G.key.taken) goal = G.key;
      else if (!G.gateOpen) goal = { x: S.gate.x, z: S.gate.z + 1.6 };
      else {
        const f = G.fuses.filter(f => !f.taken && (!f.office || G.gateOpen))[0];
        goal = f || { x: S.door.x, z: S.door.z + 1.8 };
      }
      B.goal = goal;
      if (goal) B.path = navPath(S, P.x, P.z, goal.x, goal.z);
    }
    if (B.path && B.path.length) return steer(B.path, danger);
    return { mx: 0, my: 0, sprint: false };
  }

  function steer(path, sprint) {
    const P = G.player;
    const wp = path[0];
    const dx = wp.x - P.x, dz = wp.z - P.z;
    const d = Math.hypot(dx, dz);
    if (d < 0.5) { path.shift(); return { mx: 0, my: 0, sprint: false, interact: true }; }
    const yaw = P.yaw;
    const want = Math.atan2(dx, dz);
    // 로컬 좌표로 변환해 전진/좌우
    const rel = angNorm(want - yaw);
    const forward = Math.cos(rel), side = Math.sin(rel);
    const web = Math.cos(rel), my = Math.cos(rel) > 0.3 ? 1 : 0.2;
    return { yaw: want, mx: Math.sin(rel), my: rel > 1.2 || rel < -1.2 ? 0.2 : 1, sprint: !!sprint, interact: d < 2.0 };
  }

  /* ---------------------------------------------------------------- 미니맵 */
  function revealAt(x, z, R) {
    const S = G.stage;
    if (!S || !G.map) return;
    const gx0 = Math.floor((x - R) / S.CS), gx1 = Math.floor((x + R) / S.CS);
    const gz0 = Math.floor((z - R) / S.CS), gz1 = Math.floor((z + R) / S.CS);
    for (let gy = gz0; gy <= gz1; gy++) for (let gx = gx0; gx <= gx1; gx++) {
      if (gx < 0 || gy < 0 || gx >= S.GW || gy >= S.GH) continue;
      if (S.g[gy * S.GW + gx] !== 1) continue;
      const cx = gx * S.CS + S.CS / 2, cz = gy * S.CS + S.CS / 2;
      if (Math.hypot(cx - x, cz - z) > R) continue;
      if (!lineOfSight(S, x, z, cx, cz)) continue;
      const i = gy * S.GW + gx;
      if (!G.map[i]) { G.map[i] = 1; G.mapDirty = true; }
    }
  }

  // 나 + 동료가 지나간 구역이 함께 밝혀진다
  function revealNow(big) {
    const P = G.player;
    revealAt(P.x, P.z, big ? 12 : 4.8);
    if (!big && NS.Squad && G.squadCount && G.netRole !== 'guest' && NS.Squad.members.length) {
      const list = NS.Squad.members;
      for (let i = 0; i < list.length && i < 14; i++) {
        const m = list[i];
        if (m.hidden || !m.alive) continue;
        revealAt(m.x, m.z, 3.8);
      }
    }
  }

  function updateMap(dt) {
    if (!G.stage || !G.map) return;
    G.mapT += dt;
    if (G.mapT < 0.12) return;
    G.mapT = 0;
    if (G.mode === 'play' || G.mode === 'title') revealNow();
    if (G.mapDirty && (G.mode === 'play' || G.mode === 'pause')) { drawMinimap(); G.mapDirty = false; }
  }

  const ZONE_COL = { hall: '#243134', class: '#26382c', store: '#43381f', office: '#43292a', music: '#2b2d42', room13: '#43301a' };
  function drawMinimap() {
    const cv = el('minimap');
    if (!cv || !G.stage) return;
    const S = G.stage;
    const ctx = cv.getContext('2d');
    const W = cv.width, H = cv.height;
    // 플레이어 주변 20 x 12 칸 창 (한 칸 9px)
    const PX = 9.2;
    const viewW = W / PX, viewH = H / PX;
    const pgx = G.player.x / S.CS, pgz = G.player.z / S.CS;
    let ox = pgx - viewW / 2, oz = pgz - viewH / 2;
    ox = Math.max(-2, Math.min(S.GW - viewW + 2, ox));
    oz = Math.max(-2, Math.min(S.GH - viewH + 2, oz));
    const sx = (gx) => (gx - ox) * PX, sz = (gz) => (gz - oz) * PX;
    ctx.clearRect(0, 0, W, H);
    ctx.fillStyle = 'rgba(3,5,6,0.82)';
    ctx.fillRect(0, 0, W, H);

    // 밝혀진 구역
    for (let gy = 0; gy < S.GH; gy++) for (let gx = 0; gx < S.GW; gx++) {
      if (!G.map[gy * S.GW + gx]) continue;
      const x = sx(gx), y = sz(gy);
      if (x < -PX || y < -PX || x > W + PX || y > H + PX) continue;
      const zo = S.zoneAt(gx * S.CS + 0.75, gy * S.CS + 0.75);
      ctx.fillStyle = ZONE_COL[zo.kind] || '#242c2c';
      ctx.fillRect(x, y, PX + 0.5, PX + 0.5);
    }
    // 벽 윤곽
    ctx.strokeStyle = 'rgba(168,180,168,0.20)';
    ctx.lineWidth = 1;
    for (let gy = 0; gy < S.GH; gy++) for (let gx = 0; gx < S.GW; gx++) {
      if (!G.map[gy * S.GW + gx]) continue;
      const x = sx(gx), y = sz(gy);
      if (x < -PX || y < -PX || x > W + PX || y > H + PX) continue;
      if (gy + 1 < S.GH && !S.g[(gy + 1) * S.GW + gx]) { ctx.beginPath(); ctx.moveTo(x, y + PX); ctx.lineTo(x + PX, y + PX); ctx.stroke(); }
      if (gx + 1 < S.GW && !S.g[gy * S.GW + gx + 1]) { ctx.beginPath(); ctx.moveTo(x + PX, y); ctx.lineTo(x + PX, y + PX); ctx.stroke(); }
      if (gy > 0 && !S.g[(gy - 1) * S.GW + gx]) { ctx.beginPath(); ctx.moveTo(x, y); ctx.lineTo(x + PX, y); ctx.stroke(); }
      if (gx > 0 && !S.g[gy * S.GW + gx - 1]) { ctx.beginPath(); ctx.moveTo(x, y); ctx.lineTo(x, y + PX); ctx.stroke(); }
    }
    const seenAt = (wx2, wz2) => {
      const gx = Math.floor(wx2 / S.CS), gy = Math.floor(wz2 / S.CS);
      return gx >= 0 && gy >= 0 && gx < S.GW && gy < S.GH && !!G.map[gy * S.GW + gx];
    };
    const mark = (wx2, wz2, col, r) => {
      if (!seenAt(wx2, wz2)) return;
      ctx.beginPath();
      ctx.arc(sx(wx2 / S.CS) + PX / 2, sz(wz2 / S.CS) + PX / 2, r, 0, Math.PI * 2);
      ctx.fillStyle = col;
      ctx.fill();
    };
    // 사물함 (밝혀진 곳)
    ctx.fillStyle = 'rgba(130,160,160,0.55)';
    for (const l of S.lockers) {
      if (!seenAt(l.fx, l.fz)) continue;
      ctx.fillRect(sx(l.fx / S.CS), sz(l.fz / S.CS), 2.4, 2.4);
    }
    // 아이템
    for (const f of G.fuses) if (!f.taken) mark(f.x, f.z, f.office ? '#ff9c3c' : '#ffd166', 3.2);
    if (G.key && !G.key.taken) mark(G.key.x, G.key.z, '#f0cf8a', 3.4);
    mark(S.door.x, S.door.z, S.door.open ? '#6cff9a' : (G.fuseDone >= 5 ? '#ffd166' : '#ff5040'), 4);
    mark(S.gate.x, S.gate.z, G.gateOpen ? '#8fd7ff' : '#ff7a6a', 3.4);
    // 당직자 (가까울 때)
    if (G.proctor) {
      const d = Math.hypot(G.proctor.x - G.player.x, G.proctor.z - G.player.z);
      if (d < 11) mark(G.proctor.x, G.proctor.z, 'rgba(255,70,48,0.9)', 3.6);
    }
    // 플레이어
    const px = sx(pgx) + PX / 2, pz = sz(pgz) + PX / 2;
    ctx.save();
    ctx.translate(px, pz);
    ctx.rotate(-G.player.yaw + Math.PI);
    ctx.fillStyle = '#eef3ea';
    ctx.beginPath();
    ctx.moveTo(0, -5.4); ctx.lineTo(3.6, 4.2); ctx.lineTo(0, 2.2); ctx.lineTo(-3.6, 4.2);
    ctx.closePath(); ctx.fill();
    ctx.restore();
    const zo = S.zoneAt(G.player.x, G.player.z);
    const lab = el('map-label');
    if (lab && lab.textContent !== zo.label) lab.textContent = zo.label;
  }

  /* ---------------------------------------------------------------- HUD */
  function updateHUD(force) {
    if (force || !G._hudT || G.time - G._hudT > 0.16) {
      G._hudT = G.time;
      el('fuse-count').textContent = String(G.fuseDone);
      const pips = el('fuse-pips').children;
      for (let i = 0; i < pips.length; i++) pips[i].classList.toggle('on', i < G.fuseDone);
      el('key-badge').classList.toggle('on', G.hasKey);
      const gb = el('gate-badge');
      gb.textContent = G.gateOpen ? '교무실 열림' : '교무실 잠김';
      gb.classList.toggle('dim', !G.gateOpen);
      el('obj-text').textContent = G.fuseDone >= 5
        ? '13호실 철문을 열어라'
        : (!G.hasKey ? '매점에서 교무실 열쇠를 찾아라'
          : (!G.gateOpen ? '교무실 철창을 열어라'
            : '비상전원 퓨즈를 모아라 (' + G.fuseDone + '/5)'));
      for (let i = 0; i < 3; i++) el('pip' + i).classList.toggle('off', i >= G.hp);
      el('bat-fill').style.width = G.battery.toFixed(0) + '%';
    }
    // 프롬프트
    const t = promptFor();
    if (t !== G.promptTxt) {
      G.promptTxt = t;
      const p = el('prompt');
      if (t) { p.innerHTML = t; p.classList.add('show'); }
      else p.classList.remove('show');
    }
  }

  function promptFor() {
    if (G.mode !== 'play' || G.hidden) return '';
    const P = G.player, S = G.stage;
    if (Math.hypot(P.x - S.door.x, P.z - S.door.z) < 2.3) {
      return S.door.open ? '' : '<span class="pk">13호실</span><span class="pt">철문 열기 · 퓨즈 ' + G.fuseDone + '/5</span>';
    }
    if (!G.gateOpen && Math.hypot(P.x - S.gate.x, P.z - S.gate.z) < 2.2) {
      return '<span class="pk">교무실</span><span class="pt">' + (G.hasKey ? '열쇠로 철창 열기' : '잠김 · 교무실 열쇠 필요') + '</span>';
    }
    const f = nearestItem(G.fuses, 1.5);
    if (f) return '<span class="pk">퓨즈</span><span class="pt">비상전원 퓨즈 줍기</span>';
    const k = nearestItem([G.key], 1.5);
    if (k) return '<span class="pk">열쇠</span><span class="pt">교무실 열쇠 줍기</span>';
    const b = nearestItem(G.batteries, 1.4);
    if (b) return '<span class="pk">배터리</span><span class="pt">손전등 배터리 줍기</span>';
    const cab = nearestCabinet();
    if (cab && cab.d < 1.7) return '<span class="pk">캐비닛</span><span class="pt">뒤지기</span>';
    const lk = nearestLocker();
    if (lk && lk.d < 1.9) return '<span class="pk">사물함</span><span class="pt">숨기</span>';
    return '';
  }

  function showHint(t, ms) {
    const e = el('hint');
    e.textContent = t;
    e.classList.add('show');
    G.hintTimer = ms / 1000;
  }
  function showSub(t, ms) {
    const e = el('sub');
    e.textContent = t;
    e.classList.add('show');
    G.subTimer = ms / 1000;
  }
  function showToast(t, ms) {
    const b = el('toast');
    if (!b) return;
    b.textContent = t;
    b.classList.add('show');
    clearTimeout(G.toastT);
    G.toastT = setTimeout(() => b.classList.remove('show'), ms || 3000);
  }

  /* ---------------------------------------------------------------- 이름표 */
  function updateTags() {
    const box = el('tags-ai');
    if (!box) return;
    if (G.mode !== 'play') { if (box.style.display !== 'none') box.style.display = 'none'; return; }
    box.style.display = '';
    const P = G.player;
    const list = [];
    if (NS.Squad && G.squadCount && NS.Squad.members.length) {
      for (const m of NS.Squad.members) {
        if (!m.alive) continue;
        const d = Math.hypot(m.x - P.x, m.z - P.z);
        if (d > 14) continue;
        if (m.hidden && d > 3) continue;
        if (!m.hidden && d > 4 && !lineOfSight(G.stage, P.x, P.z, m.x, m.z)) continue;
        list.push({ m, d });
      }
      list.sort((a, b) => a.d - b.d);
      if (list.length > 8) list.length = 8;
    }
    const kids = box.children;
    for (let i = 0; i < list.length; i++) {
      let e = kids[i];
      if (!e) { e = document.createElement('div'); e.className = 'tag ai'; box.appendChild(e); }
      const m = list[i].m;
      const clip = projectPoint(m.x, m.hidden ? 1.0 : 1.94, m.z);
      if (!clip) { e.style.display = 'none'; continue; }
      e.style.display = '';
      const st = m.status || '수색 중';
      const stCls = st === '도망 중' ? ' flee' : st === '은신 중' ? ' hide' : st === '사망' ? ' dead' : '';
      e.innerHTML = m.name + ' <em class="st' + stCls + '">' + st + '</em>' + (m.carryBattery ? ' <b>배터리</b>' : '') +
        (m.sayT > 0 && m.say ? '<span class="bub">' + m.say + '</span>' : '');
      e.style.transform = 'translate(-50%,-50%) translate(' + clip[0].toFixed(1) + 'px,' + clip[1].toFixed(1) + 'px)';
      e.style.opacity = String(Math.max(0.16, Math.min(0.85, 1 - list[i].d / 14)));
    }
    for (let i = list.length; i < kids.length; i++) kids[i].style.display = 'none';
  }

  function projectPoint(x, y, z) {
    const proj = G._proj, view = G._view;
    if (!proj || !view) return null;
    const cx = view[0] * x + view[4] * y + view[8] * z + view[12];
    const cy = view[1] * x + view[5] * y + view[9] * z + view[13];
    const cz = view[2] * x + view[6] * y + view[10] * z + view[14];
    const cw = view[3] * x + view[7] * y + view[11] * z + view[15];
    const px = proj[0] * cx + proj[4] * cy + proj[8] * cz + proj[12] * cw;
    const py = proj[1] * cx + proj[5] * cy + proj[9] * cz + proj[13] * cw;
    const pw = proj[3] * cx + proj[7] * cy + proj[11] * cz + proj[15] * cw;
    if (pw <= 0.05) return null;
    const W = window.innerWidth, H = window.innerHeight;
    return [(px / pw * 0.5 + 0.5) * W, (1 - (py / pw * 0.5 + 0.5)) * H, pw];
  }

  /* ---------------------------------------------------------------- 렌더 */
  function renderScene(dt) {
    const S = G.stage;
    if (!S) return;
    const P = G.player;
    const eye = 1.62;
    const bob = Math.sin(P.bob * 2) * (P.speed > 3 ? 0.05 : 0.026) * (P.speed > 0.2 ? 1 : 0.25);
    const breathe = Math.sin(G.time * 1.4) * 0.006;
    const sh = G.shake + G.danger * 0.12;
    let yaw = P.yaw, pitch = P.pitch;
    if (G.hidden) yaw = clamp(P.yaw, G.hideYaw - 0.4, G.hideYaw + 0.4);
    const cx = P.x + (Math.random() - 0.5) * sh * 0.2;
    const cz = P.z + (Math.random() - 0.5) * sh * 0.2;
    let cy = eye + bob + breathe + (Math.random() - 0.5) * sh * 0.14;
    if (G.mode === 'dead') { cy = Math.max(0.35, eye - (G.deathDrop = (G.deathDrop || 0) + dt * 0.6) * 1.6); pitch = -0.35; }
    else G.deathDrop = 0;
    const dir = [Math.sin(yaw) * Math.cos(pitch), Math.sin(pitch), Math.cos(yaw) * Math.cos(pitch)];
    G.cam.pos = [cx, cy, cz]; G.cam.dir = dir;

    const aspect = Renderer.canvas.width / Math.max(1, Renderer.canvas.height);
    const baseFov = aspect < 0.8 ? 78 : (aspect > 1.6 ? 62 : 68);
    const fov = (baseFov + (P.speed > 3.4 ? 4 : 0) + sh * 8 + (G.proctor && G.proctor.state === 'chase' ? 3 : 0)) * Math.PI / 180;
    const proj = M4.perspective(fov, aspect, 0.06, 60);
    const view = M4.lookAt([cx, cy, cz], dir, [0, 1, 0]);
    G._proj = proj; G._view = view;
    if (NS.MP) NS.MP.setCamMatrices(proj, view);

    /* 조명 — 가까운 순서로 (3D 렌더러는 앞 6개만 쓴다) */
    const lights = G.lights.slice();
    lights.sort((a, b) => ((a.x - P.x) ** 2 + (a.z - P.z) ** 2) - ((b.x - P.x) ** 2 + (b.z - P.z) ** 2));
    if (G.hidden) lights.length = Math.min(lights.length, 3);

    /* 발광체 · 글로우 */
    const emit = [], glows = [];
    for (const l of lights) {
      if (l.fixture) emit.push({
        x: l.x, y: 2.918, z: l.z, yaw: l.fixture.yaw,
        sx: l.fixture.len - 0.14, sy: 0.012, sz: 0.2,
        color: [1.0, 0.96, 0.86], level: clamp(l.flick || 1, 0, 1.4) * 2.2
      });
      if (l.kind === 'ceil') {
        glows.push({ x: l.x, y: 2.9, z: l.z, color: [1, 0.95, 0.82], a: 0.14 * clamp(l.flick || 1, 0, 1.4), size: 1.1 });
        glows.push({ x: l.x, y: 2.6, z: l.z, color: [1, 0.9, 0.72], a: 0.06 * clamp(l.flick || 1, 0, 1.4), size: 2.2 });
      } else if (l.kind === 'red') {
        glows.push({ x: l.x, y: l.y, z: l.z, color: [1, 0.1, 0.06], a: 0.2 * clamp(l.flick || 1, 0, 1.4), size: 0.55 });
      } else if (l.kind === 'sign') {
        glows.push({ x: l.x, y: l.y, z: l.z, color: [0.2, 1, 0.4], a: 0.08, size: 0.4 });
      }
    }
    // 13호실 문 / 전원함
    const dd = Math.hypot(P.x - S.door.x, P.z - S.door.z);
    if (dd < 12) {
      glows.push({ x: S.door.x, y: 2.55, z: S.door.z + 0.1, color: S.door.open ? [0.3, 1, 0.45] : (G.fuseDone >= 5 ? [1, 0.8, 0.3] : [1, 0.2, 0.12]), a: 0.14 * (1 - dd / 12), size: 1.0 });
    }
    // 퓨즈 · 열쇠 · 배터리
    for (const f of G.fuses) {
      if (f.taken) continue;
      if (f.office && !G.gateOpen) continue;
      glows.push({ x: f.x, y: 0.42, z: f.z, color: [1, 0.74, 0.22], a: 0.5 + 0.18 * Math.sin(G.time * 3 + f.id), size: 0.4 });
      emit.push({ x: f.x, y: 0.4, z: f.z, yaw: 0, sx: 0.11, sy: 0.24, sz: 0.11, color: [1, 0.72, 0.25], level: 1.6 });
    }
    if (G.key && !G.key.taken) {
      glows.push({ x: G.key.x, y: 1.0, z: G.key.z, color: [1, 0.85, 0.45], a: 0.5, size: 0.32 });
      emit.push({ x: G.key.x, y: 1.0, z: G.key.z, yaw: 0, sx: 0.05, sy: 0.18, sz: 0.05, color: [1, 0.84, 0.4], level: 1.4 });
    }
    for (const b of G.batteries) {
      if (b.taken) continue;
      glows.push({ x: b.x, y: 0.4, z: b.z, color: [0.55, 0.85, 1], a: 0.35, size: 0.3 });
    }

    /* 괴물 */
    const creatures = [];
    const pr = G.proctor;
    if (pr) {
      creatures.push({
        kind: 'chase', x: pr.x, z: pr.z, yaw: pr.yaw, scale: pr.scale, lean: 0.12,
        arms: 1, time: pr.phase, speed: pr.state === 'chase' ? 1.5 : 0.5,
        headTilt: pr.state === 'chase' ? -0.16 : 0.06,
        alpha: pr.stun > 0 ? 0.5 : 1
      });
      glows.push({ x: pr.x + Math.sin(pr.yaw) * 0.1, y: 2.28, z: pr.z + Math.cos(pr.yaw) * 0.1, color: [1, 0.10, 0.05], a: 0.26, size: 0.10 });
    }
    for (const w of G.prowlers) {
      creatures.push({ kind: 'anomaly', x: w.x, z: w.z, yaw: w.yaw, scale: 0.98, lean: 0.05, arms: 0, time: w.phase, speed: 0.4, headTilt: 0.1, alpha: 0.85 });
      glows.push({ x: w.x + Math.sin(w.yaw) * 0.12, y: 2.0, z: w.z + Math.cos(w.yaw) * 0.12, color: [1, 0.16, 0.21], a: 0.4, size: 0.16 });
    }

    /* 동료 */
    const companions = [];
    if (NS.Squad && G.squadCount && NS.Squad.members.length) {
      const qp = NS.qualityParams ? NS.qualityParams() : { lod: 1, cull: 26 };
      for (const m of NS.Squad.members) {
        if (!m.alive || m.hidden) continue;
        const dm = Math.hypot(m.x - P.x, m.z - P.z);
        if (dm > qp.cull) continue;
        const lod = dm < 7 * qp.lod ? 0 : (dm < 13 * qp.lod ? 1 : 2);
        companions.push({
          x: m.x, z: m.z, yaw: m.yaw, phase: m.phase, lod, d: dm,
          moving: Math.hypot(m.vx || 0, m.vz || 0) > 0.35,
          crouch: m.crouch ? 1 : 0, variant: m.variant || 0, flashlight: m.flashlight !== false
        });
        if (dm < 9 && m.flashlight !== false) {
          glows.push({ x: m.x + Math.sin(m.yaw) * 0.45, y: 1.28, z: m.z + Math.cos(m.yaw) * 0.45, color: [1, 0.92, 0.72], a: 0.7, size: 0.24 });
        }
      }
      // 동료 손전등 조명 (가까운 1명만)
      const nearC = companions.filter(c => c.flashlight).sort((a, b) => a.d - b.d)[0];
      if (nearC && nearC.d < 10) {
        lights.push({
          x: nearC.x + Math.sin(nearC.yaw) * 1.7, y: 1.05, z: nearC.z + Math.cos(nearC.yaw) * 1.7,
          color: [1, 0.88, 0.7], power: 0.95, radius: 4.2, flick: 1, kind: 'comp'
        });
      }
    }
    if (NS.MP && NS.MP.started) NS.MP.pushCompanions(companions, glows, lights, P, G);

    const state = {
      time: G.time,
      cam: G.cam, proj, view,
      lights, glows, emit: null, emitters: emit, creatures, companions,
      pickups: G.fuses.filter(f => !f.taken && (!f.office || G.gateOpen))
        .map(f => ({ x: f.x, z: f.z, kind: 'fuse' }))
        .concat(G.key && !G.key.taken ? [{ x: G.key.x, z: G.key.z, kind: 'key' }] : [])
        .concat(G.batteries.filter(b => !b.taken).map(b => ({ x: b.x, z: b.z, kind: 'battery' }))),
      flashOn: G.hidden ? 0 : G.flashLevel,
      flashColor: [0.97, 0.98, 1.0],
      flashInner: 0.855, flashOuter: 0.968,
      flashDist: 1.05,
      fogMul: G.hidden ? 1.35 : 1,
      emitMul: 1,
      anomaly: 0,
      vignette: G.hidden ? 1.6 : 0.95,
      grain: 0.020,
      damage: clamp(G.damageFx, 0, 1),
      glitch: clamp(G.glitch, 0, 1.6),
      fade: clamp(G.fade, 0, 1),
      flash: clamp(G.flashFx + G.white, 0, 1),
      tint: [1, 1, 1],
      exposure: G.mode === 'title' ? 2.05 : 1.35,
      flashPower: G.mode === 'title' ? 1.75 : 1.62
    };
    try {
      Renderer.render(state);
    } catch (e) {
      if (!G.renderErr) { G.renderErr = 1; console.warn('[room13] render error', e); }
    }
    drawSpriteLayer(state, proj, view);
  }

  /* ---------------------------------------------------------------- 괴물 스프라이트 (3D 위 오버레이) */
  function drawSpriteLayer(state, proj, view) {
    const cv = el('sp');
    if (!cv || !NS.MonsterArt || G.rendererName === 'canvas2d') return;
    if (!NS.MonsterArt.ready()) return;
    const ctx = cv.getContext('2d');
    if (!ctx) return;
    const dpr = G.spDpr || 1;
    const W = cv.width, H = cv.height;
    ctx.setTransform(1, 0, 0, 1, 0, 0);
    ctx.clearRect(0, 0, W, H);
    ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
    const mat = NS.MonsterArt.mul(proj, view);
    // 벽 뒤의 괴물은 그리지 않는다 (오버레이는 깊이 판정이 없다)
    const vis = (state.creatures || []).filter(c =>
      Math.hypot(c.x - G.cam.pos[0], c.z - G.cam.pos[2]) < 3.0 ||
      lineOfSight(G.stage, G.cam.pos[0], G.cam.pos[2], c.x, c.z));
    const st2 = Object.assign({}, state, { creatures: vis });
    NS.MonsterArt.drawAll(ctx, st2, mat, W / dpr, H / dpr, null);
  }

  /* ---------------------------------------------------------------- 점프스케어 */
  function jumpScare(kind, ms) {
    const ov = el('jumpscare');
    if (!ov) return;
    const now = performance.now();
    if (G.jsLock && now - G.jsLock < 2000) return;
    G.jsLock = now;
    const dur = ms || 1000;
    const img = el('js-face'), ghost = el('js-ghost');
    const src = kind === 'whisper' ? 'assets/monsters/wraith.webp' : 'assets/monsters/jumpscare.webp';
    try { if (img) img.src = src; if (ghost) ghost.src = src; } catch (e) {}
    Audio.duck(0, 90);
    ov.className = '';
    void ov.offsetWidth;
    setTimeout(() => {
      Audio.duck(1, 36);
      Audio.play('scream', { vol: 1 });
      Audio.play('impact', { vol: 1 });
      ov.className = 'on';
      const st = el('stage');
      if (st) { st.classList.remove('shake-hard'); void st.offsetWidth; st.classList.add('shake-hard'); }
      G.shake = Math.max(G.shake, 1.8);
      G.glitch = Math.max(G.glitch, 1.3);
      G.white = Math.max(G.white, 0.55);
      G.damageFx = Math.max(G.damageFx, 0.95);
      G.flashFx = Math.max(G.flashFx, 0.7);
      setTimeout(() => { ov.className = ''; if (st) st.classList.remove('shake-hard'); }, dur);
    }, 110);
  }

  function damage(n, why) {
    if (G.mode !== 'play') return;
    G.hp -= n;
    G.damageFx = 1; G.flashFx = 0.5;
    G.shake = Math.max(G.shake, 0.9);
    Audio.play('scare', { vol: 0.7 });
    if (why) showSub(why, 2200);
    if (G.hp <= 0) { G.hp = 0; die(); }
    updateHUD(true);
  }

  function die() {
    if (G.mode === 'dead') return;
    G.mode = 'dead';
    G.deaths++;
    Input.setEnabled(false);
    Audio.stopAllLoops();
    jumpScare('jumpscare', 1300);
    G.glitch = 2; G.shake = 1.2;
    setTimeout(() => {
      el('dead').classList.add('show');
      el('dead-sub').textContent = '구관 3층 · 퓨즈 ' + G.fuseDone + '/5 · ' + Math.floor(G.elapsed) + '초';
    }, 700);
  }

  function win() {
    if (G.mode === 'win') return;
    G.mode = 'win';
    Input.setEnabled(false);
    Audio.stopAllLoops();
    Audio.play('door', { vol: 0.9, rate: 0.8 });
    G.white = 1;
    if (G.netRole === 'host' && NS.NET) NS.NET.broadcast({ t: 'win' });
    setTimeout(() => {
      el('win').classList.add('show');
      el('win-time').textContent = Math.floor(G.elapsed);
      el('win-deaths').textContent = G.deaths;
    }, 900);
  }

  /* ---------------------------------------------------------------- 무전 */
  function updRadioTitle() {
    const total = (NS.Squad ? NS.Squad.members.filter(m => m.alive !== false).length : 0) + (G.squadCount ? 1 : 0) + (NS.MP && NS.MP.started ? Object.keys(NS.MP.remote || {}).length : 0);
    el('radio-title').textContent = total > 1 ? '무전 · ' + total + '인 연결' : '무전 (아무도 없음)';
    el('btn-radio').classList.toggle('dim', total <= 1);
  }

  function pushRadio(line) {
    const log = el('radio-log');
    if (!log) return;
    const d = document.createElement('div');
    d.className = 'rl';
    d.textContent = line;
    log.appendChild(d);
    while (log.children.length > 20) log.removeChild(log.firstChild);
    log.scrollTop = log.scrollHeight;
  }

  function toggleRadio() {
    const open = el('radio').classList.toggle('show');
    el('btn-radio').classList.toggle('on', open);
    if (open && G.mode === 'play') Input.exitLock();
    if (open) { const inp = el('radio-input'); if (inp && !Input.touchMode) { try { inp.focus(); } catch (e) {} } }
  }

  function sendRadioText(text) {
    text = (text || '').trim();
    if (!text) return;
    const sel = el('radio-target');
    const idx = sel ? parseInt(sel.value, 10) : -1;
    const who = (NS.Squad && idx >= 0) ? NS.Squad.members[idx] : null;
    const nm = (NS.NET && NS.NET.myName) || '나';
    pushRadio(nm + ': ' + text);
    if (G.netRole === 'guest') {
      if (NS.NET) NS.NET.send({ t: 'chat', from: nm, x: text });
      if (NS.Squad && NS.Squad.count) NS.Squad.handle(text, who);
      return;
    }
    if (NS.Squad && NS.Squad.count) NS.Squad.handle(text, who);
    else pushRadio('…무전에 응답하는 사람이 없다.');
    if (G.netRole === 'host' && NS.NET) NS.NET.broadcast({ t: 'chat', from: nm, x: text });
  }

  /* ---------------------------------------------------------------- UI 바인딩 */
  function bindUI() {
    for (const b of document.querySelectorAll('#opt-count .cnt')) {
      b.addEventListener('click', () => {
        for (const o of document.querySelectorAll('#opt-count .cnt')) o.classList.remove('on');
        b.classList.add('on');
      });
    }
    el('opt-auto').addEventListener('click', () => {
      el('opt-auto').classList.toggle('on');
      G.autoOn = el('opt-auto').classList.contains('on');
      el('btn-auto').classList.toggle('on', G.autoOn);
      showToast(G.autoOn ? 'AI 자동 플레이 켬' : 'AI 자동 플레이 끔', 1600);
    });
    for (const b of document.querySelectorAll('#opt-diff .dbtn')) {
      b.addEventListener('click', () => {
        setDiff(b.dataset.d);
        showToast(b.dataset.d === 'nightmare' ? '악몽 — 당직자가 더 빨리, 더 멀리서 본다' : '보통 — 기본 난이도', 2000);
      });
    }
    const runBtn2 = el('btn-run');
    if (runBtn2) runBtn2.addEventListener('contextmenu', (e) => e.preventDefault());
    el('btn-start').addEventListener('click', () => startGame());
    el('btn-title-lobby').addEventListener('click', () => { showToast('로비로 돌아간다', 1200); toLobby(); });
    el('btn-auto').addEventListener('click', () => {
      G.autoOn = !G.autoOn;
      el('btn-auto').classList.toggle('on', G.autoOn);
      el('opt-auto').classList.toggle('on', G.autoOn);
      showToast(G.autoOn ? 'AI 자동 플레이 켬' : 'AI 자동 플레이 끔', 1500);
    });
    el('btn-radio').addEventListener('click', toggleRadio);
    el('radio-close').addEventListener('click', toggleRadio);
    el('radio-send').addEventListener('click', () => { const i = el('radio-input'); sendRadioText(i.value); i.value = ''; });
    el('radio-input').addEventListener('keydown', (e) => {
      if (e.key === 'Enter') { e.preventDefault(); sendRadioText(el('radio-input').value); el('radio-input').value = ''; }
    });
    for (const b of document.querySelectorAll('#radio .qc')) {
      b.addEventListener('click', () => {
        const sel = el('radio-target');
        const idx = sel ? parseInt(sel.value, 10) : -1;
        const who = (NS.Squad && idx >= 0) ? NS.Squad.members[idx] : null;
        if (!NS.Squad || !NS.Squad.count) { pushRadio('…무전에 응답하는 사람이 없다.'); return; }
        NS.Squad.command(b.dataset.cmd, who);
      });
    }
    el('btn-mute').addEventListener('click', onMute);
    el('btn-mute2').addEventListener('click', onMute);
    el('btn-full').addEventListener('click', toggleFull);
    el('btn-pause').addEventListener('click', onPause);
    el('btn-resume').addEventListener('click', resume);
    el('btn-pause-restart').addEventListener('click', restartGame);
    el('btn-pause-title').addEventListener('click', () => { if (window.R13_WEB) toLobby(); else { G.mode = 'title'; el('pause').classList.remove('show'); Input.setEnabled(false); showTitle(); } });
    el('btn-leave').addEventListener('click', toLobby);
    el('btn-stage-retry').addEventListener('click', retryFloor);
    el('btn-retry').addEventListener('click', restartGame);
    el('btn-again').addEventListener('click', restartGame);
    el('btn-win-lobby').addEventListener('click', () => { if (window.R13_WEB) toLobby(); else { el('win').classList.remove('show'); showTitle(); } });
    for (const b of document.querySelectorAll('#q-opts .qbtn')) {
      b.addEventListener('click', () => { if (NS.Quality) { NS.Quality.setMode(b.dataset.q); syncQualityUI(); } });
    }
    for (const b of document.querySelectorAll('#sens-opts .qbtn')) {
      b.addEventListener('click', () => { Input.setSens(b.dataset.s); syncQualityUI(); });
    }
    document.addEventListener('fullscreenchange', syncFullBtn);
    document.addEventListener('webkitfullscreenchange', syncFullBtn);
    document.addEventListener('pointerdown', () => { try { Audio.unlock(); } catch (e) {} }, { once: true });
  }

  function syncTutorial() {
    const rows = document.querySelectorAll('#tutorial .tut');
    if (!rows.length) return;
    const touch = !!Input.touchMode;
    const T = touch
      ? [['이동', '왼쪽 아래 조이스틱'], ['시점', '오른쪽 화면 드래그'], ['손전등', '🔦 버튼'], ['사용', '✋ 버튼']]
      : [['이동', 'WASD · 방향키'], ['시점', '화면 클릭 후 마우스'], ['손전등', 'F'], ['사용', 'E · Space']];
    for (let i = 0; i < rows.length && i < T.length; i++) {
      const b = rows[i].querySelector('b'), s = rows[i].querySelector('span');
      if (b) b.textContent = T[i][0];
      if (s) s.textContent = T[i][1];
    }
  }

  function onMute() {
    Audio.setMuted(!Audio.muted);
    document.body.classList.toggle('muted', Audio.muted);
    el('btn-mute').innerHTML = Audio.muted ? '🔇' : '🔊';
    if (!Audio.muted && G.mode === 'title') { Audio.loopTo('ambient', 0.42); Audio.loopTo('bgm', 0.3); }
  }

  function fsElement() { return document.fullscreenElement || document.webkitFullscreenElement || null; }
  function syncFullBtn() {
    const b = el('btn-full');
    if (!b) return;
    const on = !!fsElement();
    b.classList.toggle('on', on);
    b.setAttribute('aria-pressed', on ? 'true' : 'false');
  }
  function fsTip() {
    const ua = navigator.userAgent || '';
    const ios = /iPad|iPhone|iPod/.test(ua) || (navigator.platform === 'MacIntel' && (navigator.maxTouchPoints || 0) > 1);
    showToast(ios ? '아이폰은 사파리 공유 → ‘홈 화면에 추가’로 주소창 없는 전체화면이 돼'
      : '이 화면에서는 전체화면이 막혔어 — 브라우저에서 열면 버튼이 동작해', 4600);
  }
  function toggleFull() {
    const root = document.documentElement;
    try {
      if (fsElement()) {
        const exit = document.exitFullscreen || document.webkitExitFullscreen;
        if (exit) { const p = exit.call(document); if (p && p.catch) p.catch(() => {}); }
        return;
      }
      const req = root.requestFullscreen || root.webkitRequestFullscreen;
      if (!req) { fsTip(); return; }
      const p = req.call(root, { navigationUI: 'hide' });
      if (p && typeof p.catch === 'function') p.catch(() => fsTip());
    } catch (e) { fsTip(); }
  }

  /* ================================================================ 네트워크 훅 */
  NS.Game = {
    G,
    startGame,
    setDiff,
    netHostLeft: () => { showToast('방장과 연결이 끊겼어', 3200); G.netRole = 'offline'; if (G.mode === 'play') showSub('…무전이 끊겼다.', 3000); },
    netChat: (name, text) => { pushRadio((name || '친구') + ': ' + text); if (NS.Squad && NS.Squad.count && G.netRole === 'host') NS.Squad.handle(text, null); },
    netAiLine: (line) => { pushRadio(line); showSub(line, 3000); },
    netToast: (t) => showToast(t, 2600),
    netWin: () => { if (G.mode === 'play') win(); },
    netStart: (ai, seed, diff) => { if (seed) G.seed = seed; G.netDiff = diff || null; startGame(ai); },
    netGate: () => openGate(false),
    hostTryDoor: () => { if (G.netRole === 'host' || G.netRole === 'offline') tryDoor13(); },
    netDoor: () => { if (G.stage) { G.stage.door.open = true; G.stage.door.col.off = true; } win(); },
    netKey: () => { G.hasKey = true; if (G.key) G.key.taken = true; updateHUD(true); },
    netFuse: (id) => {
      const f = G.fuses.find(f => f.id === id);
      if (f && !f.taken) { f.taken = true; G.fuseDone = G.fuses.filter(x => x.taken).length; updateHUD(true); }
    },
    damage,
    jumpScare,
    pushRadio,
    get fusesLeft() { return 5 - G.fuseDone; }
  };

  if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', boot);
  else boot();
})(window.NS);
