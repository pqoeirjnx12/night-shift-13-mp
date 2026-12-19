/* =========================================================================
   야간 당직 : 13번 문  —  game.js
   상태머신 · 플레이어 · 13개 문 진행 · 공포 패턴 4종 · HUD
   ========================================================================= */
(function (NS) {
  'use strict';
  const { LEVEL, Audio, Input, M4 } = NS;
  // WebGL 을 못 쓰는 환경(iOS WKWebView·인앱 브라우저)에서는 Canvas 2D 폴백으로 교체된다
  let Renderer = NS.Renderer;
  const { pathLength, pointOnPath, collide, lineOfSight } = LEVEL;

  const G = {
    mode: 'boot',
    stageN: 1, stage: null, stageTime: 0,
    player: { x: 0, z: 0, yaw: 0, pitch: 0, vx: 0, vz: 0, bob: 0, walk: 0, speed: 0 },
    cam: { pos: [0, 1.62, 0], dir: [0, 0, 1], yaw: 0, pitch: 0 },
    hp: 3, maxHp: 3, stamina: 100,
    flash: true, flashLevel: 1,
    hidden: false, hideLocker: null, hideYaw: 0, hidePitch: 0,
    events: [], evt: null, evtPhase: '', evtTimer: 0, evtData: null,
    creatures: [], glows: [], emitters: [], lights: [],
    shake: 0, damageFx: 0, glitch: 0, fade: 0, white: 0, flashFx: 0,
    gaze: 0, anomaly: null, anomalyState: 'idle',
    chase: false, chaseDelay: 0, monster: null,
    deaths: 0, startMs: 0, elapsed: 0,
    transition: 0, pendingStage: 0, doorNear: false,
    fps: 60, frameMs: 16, adaptAcc: 0, adaptN: 0, scale: 1,
    hintTimer: 0, subTimer: 0, danger: 0,
    lastPrompt: '', squadCount: 1, squadAlive: 1, squadDead: null, autoOn: false, hasFuse: false, needsFuse: false,
    fuseFound: false, botActT: 0,
    battery: 100, jsLock: 0, beats: null, beatIdx: 0, glimpse: null, blackoutT: 0, silence: 0,
    searchT: 0, searchObj: null, searchCool: 0, tagsT: 0, tagEls: [],
    netRole: 'offline', sessionHasFuse: false
  };
  NS.G = G;

  const el = id => document.getElementById(id);
  const clamp = (v, a, b) => v < a ? a : v > b ? b : v;
  const lerp = (a, b, t) => a + (b - a) * t;
  const angNorm = a => { while (a > Math.PI) a -= Math.PI * 2; while (a < -Math.PI) a += Math.PI * 2; return a; };

  /* 경로 위 거리(진행도) 계산 */
  function progressOf(stage, x, z) {
    let best = 0, bestD = 1e9, acc = 0;
    const p = stage.path;
    for (let i = 1; i < p.length; i++) {
      const a = p[i - 1], c = p[i];
      const vx = c.x - a.x, vz = c.z - a.z;
      const len = Math.hypot(vx, vz) || 1;
      let t = ((x - a.x) * vx + (z - a.z) * vz) / (len * len);
      t = clamp(t, 0, 1);
      const px = a.x + vx * t, pz = a.z + vz * t;
      const d = Math.hypot(x - px, z - pz);
      if (d < bestD) { bestD = d; best = acc + len * t; }
      acc += len;
    }
    return best;
  }
  function pointAt(stage, d) {
    const p = stage.path;
    const total = stage.totalLength;
    if (d < 0) {
      const a = p[0], c = p[1];
      const len = Math.hypot(c.x - a.x, c.z - a.z) || 1;
      const t = d / len;
      return { x: a.x + (c.x - a.x) * t, z: a.z + (c.z - a.z) * t };
    }
    if (d > total) {
      const a = p[p.length - 2], c = p[p.length - 1];
      const len = Math.hypot(c.x - a.x, c.z - a.z) || 1;
      const t = (d - total) / len;
      return { x: c.x + (c.x - a.x) * t, z: c.z + (c.z - a.z) * t };
    }
    return pointOnPath(p, d);
  }
  function dirAt(stage, d) {
    const a = pointAt(stage, d - 0.4), c = pointAt(stage, d + 0.4);
    return Math.atan2(c.x - a.x, c.z - a.z);
  }

  /* ---------------------------------------------------------------- 부팅 */
  /* ---------------------------------------------------------------- 렌더러 폴백 */
  function useFallbackRenderer(reason) {
    const R2 = NS.Renderer2D;
    if (!R2) return false;
    try {
      R2.init(el('view'));
      Renderer = R2;
      G.rendererName = 'canvas2d';
      el('loading').classList.add('lowfx');
      console.warn('[night-shift] WebGL 사용 불가 → Canvas 2D 폴백 (' + reason + ')');
      return true;
    } catch (e2) {
      console.warn('[night-shift] Canvas 2D 폴백 초기화 실패', e2);
      return false;
    }
  }

  function boot() {
    Audio.init();
    if (NS.MonsterArt) NS.MonsterArt.load();
    Input.init({
      interact: onInteract,
      flash: onFlash,
      pause: onPause,
      mute: onMute,
      radio: toggleRadio
    });
    let glOk = false;
    try {
      Renderer.init(el('view'));
      glOk = !!(Renderer && Renderer.gl);
      if (!glOk) throw new Error('WebGL context unavailable');
      G.rendererName = 'webgl';
      try {
        const cv = el('view');
        if (cv) cv.addEventListener('webglcontextlost', (ev) => {
          if (ev && ev.preventDefault) ev.preventDefault();
          if (G.rendererName === 'canvas2d') return;
          if (useFallbackRenderer('context lost')) { resize(); if (G.stage) Renderer.setStage(G.stage); }
        }, false);
      } catch (e) { /* noop */ }
    } catch (e) {
      glOk = false;
      const why = (e && e.message) ? e.message : String(e);
      if (!useFallbackRenderer(why)) {
        el('loading').innerHTML = '<div class="ld-text">화면을 그리지 못했어.<br><span style="font-size:11px;opacity:.6">' +
          why.replace(/[<>&]/g, '') + '</span></div>';
        console.error('[boot] ' + why, e);
        return;
      }
    }
    initQuality(glOk);
    loadStage(1, true);
    resize();
    window.addEventListener('resize', resize);
    if (window.visualViewport) window.visualViewport.addEventListener('resize', resize);
    setTimeout(() => {
      el('loading').classList.add('gone');
      showTitle();
    }, 260);
    G.lastT = performance.now();
    requestAnimationFrame(frame);
  }

  /* ---------------------------------------------------------------- 화질 자동 조절 */
  function gpuInfo() {
    const out = { gpu: '', maxTex: 0, renderer2d: G.rendererName === 'canvas2d' };
    try {
      const gl = Renderer && Renderer.gl;
      if (gl) {
        const dbg = gl.getExtension('WEBGL_debug_renderer_info');
        out.gpu = String(dbg ? (gl.getParameter(dbg.UNMASKED_RENDERER_WEBGL) || '') : (gl.getParameter(gl.RENDERER) || ''));
        out.maxTex = gl.getParameter(gl.MAX_TEXTURE_SIZE) || 0;
      }
    } catch (e) {}
    return out;
  }

  function initQuality() {
    if (!NS.Quality) return;
    const gi = gpuInfo();
    const coarse = !!(window.matchMedia && window.matchMedia('(pointer: coarse)').matches);
    NS.Quality.init({
      gpu: gi.gpu, maxTex: gi.maxTex, coarse: coarse, renderer2d: gi.renderer2d,
      onChange: () => { resize(); syncQualityUI(); }
    });
    syncQualityUI();
  }

  function syncQualityUI() {
    const Q = NS.Quality;
    const st = el('q-state');
    if (Q && st) {
      st.textContent = Q.modeLabel();
      for (const b of document.querySelectorAll('#q-opts .qbtn')) b.classList.toggle('on', b.dataset.q === Q.mode);
    }
    const ss = el('sens-state');
    if (ss) {
      ss.textContent = Input.sensLabel();
      for (const b of document.querySelectorAll('#sens-opts .qbtn')) b.classList.toggle('on', b.dataset.s === Input.sensLevel);
    }
  }

  let resizeRaf = 0;
  function resize() {
    if (resizeRaf) return;
    resizeRaf = requestAnimationFrame(() => {
      resizeRaf = 0;
      const w = window.innerWidth, h = window.innerHeight;
      // 화질 단계에 따라 렌더 해상도를 낮춘다 (고 1.0 · 중 0.78 · 저 0.6)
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

  /* ---------------------------------------------------------------- 스테이지 */
  function loadStage(n, initial) {
    G.stageN = clamp(n, 1, 13);
    if (G.netRole === 'guest') G.squadCount = 0;
    G.stage = LEVEL.buildStage(n);
    Renderer.setStage(G.stage);
    const sp = G.stage.spawn;
    G.player.x = sp.x; G.player.z = sp.z;
    G.player.yaw = sp.yaw; G.player.pitch = -0.02;
    if (G.stage.cfg.events.includes('chase')) {
      const p3 = NS.LEVEL.pointOnPath(G.stage.path, 8.2);
      const p4 = NS.LEVEL.pointOnPath(G.stage.path, 9.0);
      G.player.x = p3.x; G.player.z = p3.z;
      G.player.yaw = Math.atan2(p4.x - p3.x, p4.z - p3.z);
    }
    G.player.vx = 0; G.player.vz = 0; G.player.walk = 0;
    G.stageTime = 0;
    G.hidden = false; G.hideLocker = null;
    G.events = []; G.evt = null; G.evtPhase = ''; G.evtTimer = 0;
    G.creatures = [];
    G.gaze = 0; G.anomalyState = 'idle';
    G.chase = false; G.monster = null; G.chaseDelay = 0;
    const cfg = G.stage.cfg;
    G.pending = cfg.events.slice();
    if (cfg.events.includes('anomaly')) {
      const a = G.stage.anomaly;
      G.anomaly = { x: a.x, z: a.z, yaw: a.yaw, active: false, gaze: 0, alpha: 0, prog: progressOf(G.stage, a.x, a.z) };
    } else G.anomaly = null;
    if (cfg.events.includes('chase')) { G.chase = true; G.chaseDelay = 2.0; }
    G.doorOpenT = 0;
    G.battery = 100;
    G.glimpse = null;
    G.blackoutT = 0;
    G.beatIdx = 0;
    G.beats = directorBeats(G.stageN);
    // 층이 바뀌면 지난 층의 안내·자막이 남지 않게
    if (el('hint')) el('hint').classList.remove('show');
    if (el('sub')) el('sub').classList.remove('show');
    if (el('prompt')) el('prompt').classList.remove('show');
    G.hintTimer = 0; G.subTimer = 0; G.lastPrompt = '';
    // 퓨즈 여부를 먼저 확정한 뒤 HUD 를 갱신해야 배지가 바로 맞게 나온다
    G.needsFuse = [4, 8, 12].includes(G.stage.n) && !cfg.noFuse;
    G.hasFuse = false; G.fuseFound = false;
    updateHUD(true);
    G.sessionHasFuse = false;
    NS.Squad.onSay = (line) => {
      pushRadio(line); showSub(line, 3200);
      if (G.netRole === 'host' && NS.MP && NS.MP.started && NS.NET) NS.NET.broadcast({ t: 'ai', x: line });
    };
    NS.Squad.onDeath = () => { if (G.netRole !== 'guest') updSquadHud(true); };
    if (G.netRole !== 'guest') NS.Squad.reset(G.squadCount, G.stage, G.player);
    updSquadHud();
    if (!initial) showStageCard(n);
  }

  function sendRadio() {
    const inp = el('radio-input');
    const text = (inp.value || '').trim();
    if (!text) return;
    sendRadioText(text);
    inp.value = '';
  }

  function sendRadioText(text) {
    if (!text) return;
    if (NS.MP && NS.MP.started) {
      // 무전은 방 전체에 뿌리고, 명령·대화는 방장이 AI에게 전달한다
      const nm = (NS.NET && NS.NET.myName) || '나';
      pushRadio(nm + ': ' + text);
      if (NS.NET) NS.NET.send({ t: 'chat', from: nm, x: text });
      if (G.netRole === 'host') NS.Squad.handle(text);
      else if (G.squadCount === 0) pushRadio('…무전기 너머로 웅성거림만 들린다.');
      return;
    }
    pushRadio('나: ' + text);
    if (G.squadCount > 0) NS.Squad.handle(text);
    else pushRadio('…무전에 응답하는 사람이 없다.');
  }

  function readSquadCount() {
    const elx = document.querySelector('#opt-count .cnt.on');
    return elx ? parseInt(elx.dataset.n, 10) : 1;
  }

  function updSquadHud(keepLog) {
    const n = G.squadCount;
    const mp = NS.MP && NS.MP.started;
    const members = NS.Squad ? NS.Squad.members : [];
    const aiAlive = n > 0 ? (members.length ? members.filter(m => m.alive !== false).length : n) : 0;
    const aiDead = Math.max(0, n - aiAlive);
    const total = mp ? Math.max(1, NS.MP.total() - aiDead) : (aiAlive + 1);
    G.squadAlive = aiAlive;
    el('squad-n').textContent = (total > 1 ? (total + '인') : '혼자') + (aiDead > 0 ? ' · 사망 ' + aiDead : '');
    el('radio-title').textContent = total > 1 ? ('무전 · ' + total + '인 연결') : '무전 (아무도 없음)';
    el('btn-radio').classList.toggle('dim', total <= 1);
    el('btn-auto').classList.toggle('on', G.autoOn);
    if (keepLog) return;
    el('radio-log').innerHTML = '';
    if (total <= 1) pushRadio('혼자 남았다. 무전에 응답하는 사람이 없다.');
    else pushRadio((mp && G.netRole === 'guest' ? '방 전체 ' + total + '인 연결됨.' : '동료 ' + Math.max(0, total - 1) + '명 연결됨.') + ' 무전으로 지시할 수 있어.');
  }

  function pushRadio(line) {
    const log = el('radio-log');
    if (!log) return;
    const d = document.createElement('div');
    d.className = 'rl';
    d.textContent = line;
    log.appendChild(d);
    while (log.children.length > 18) log.removeChild(log.firstChild);
    log.scrollTop = log.scrollHeight;
  }

  function showStageCard(n) {
    const c = el('stagecard');
    c.innerHTML = `<span class="sc-num">${String(n).padStart(2, '0')}</span><span class="sc-lab">번 문</span>`;
    c.classList.remove('show');
    void c.offsetWidth;
    c.classList.add('show');
    setTimeout(() => c.classList.remove('show'), 2200);
  }

  /* ---------------------------------------------------------------- 흐름 */
  function showTitle() {
    G.mode = 'title';
    G.titleT = 0;
    el('title').classList.add('show');
    el('hud').classList.remove('show');
    el('stage').classList.remove('playing');
    document.body.classList.remove('playing');
    const p = G.stage.spawn;
    G.player.x = p.x; G.player.z = p.z; G.player.yaw = p.yaw;
    Audio.loopTo('ambient', 0.42);
    Audio.loopTo('bgm', 0.30);
    syncTitleButtons();
  }

  /* 타이틀 버튼 — 방(친구) 없이 혼자 할 때는 '당직 시작', 방에 있을 때는 '로비로'만 */
  function syncTitleButtons() {
    const netted = (G.netRole === 'host' || G.netRole === 'guest');
    const bs = el('btn-start');
    if (bs) bs.hidden = netted;
    const tl = el('btn-title-lobby');
    if (tl) tl.hidden = !netted;
    // 방 접속 정보는 방에 있을 때만 (혼자 하기에서 '방 ABC1 · 1명 접속' 이 남지 않게)
    const nl = el('net-line');
    if (nl) nl.style.display = netted ? '' : 'none';
  }

  /* 방에서 나와 로비로 — 페이지를 새로 고치지 않고 바로 돌아간다 */
  function toLobby() {
    try { NS.NET.leave(); } catch (e) {}
    if (NS.MP) { NS.MP.started = false; NS.MP.role = 'none'; NS.MP.reset(); }
    G.netRole = 'offline';
    G.squadCount = 0;
    Audio.stopAllLoops();
    Input.setEnabled(false);
    el('pause').classList.remove('show');
    el('dead').classList.remove('show');
    el('win').classList.remove('show');
    el('locker-view').classList.remove('show');
    el('radio').classList.remove('show');
    el('btn-radio').classList.remove('on');
    el('hud').classList.remove('show');
    el('title').classList.remove('show');
    G.mode = 'title';
    G.titleT = 0;
    if (el('net-line')) el('net-line').style.display = 'none';
    if (NS.LB) { NS.LB.show(); NS.LB.leaveRoom(); }
  }

  function startGame(aiOverride) {
    Audio.unlock();               // 사용자 탭 → 아이폰에서도 소리 허용
    Audio.loopTo('ambient', 0.30);
    Audio.loopTo('bgm', 0.58);     // 공포 BGM (루프)
    el('title').classList.remove('show');
    el('loading').classList.add('gone');
    el('hud').classList.add('show');
    el('stage').classList.add('playing');
    document.body.classList.add('playing');
    G.mode = 'play';
    G.hp = 3; G.stamina = 100; G.deaths = 0;
    G.battery = 100; G.jsLock = 0;
    G.startMs = performance.now();
    G.netRole = (NS.NET && NS.NET.role === 'guest') ? 'guest' : ((NS.MP && NS.MP.role === 'host') ? 'host' : ((NS.NET && NS.NET.role === 'host') ? 'host' : 'offline'));
    G.squadCount = G.netRole === 'guest' ? 0 : (aiOverride != null ? (aiOverride | 0) : readSquadCount());
    G.squadDead = new Set();          // 새 당직 — 동료는 다시 합류한다
    G.autoOn = el('opt-auto').classList.contains('on');
    loadStage(1);
    if (NS.MP && (G.netRole === 'host' || G.netRole === 'guest')) updSquadHud();
    syncTitleButtons();
    G.fade = 1;
    Input.setEnabled(true);
    showHint('어두운 복도 끝, 13번 문을 찾아라', 4200);
    syncTutorial();
    setTimeout(() => { if (G.mode === 'play' && G.stageN === 1) el('tutorial').classList.add('show'); }, 900);
    setTimeout(() => el('tutorial').classList.remove('show'), 9000);
  }

  function onPause() {
    if (G.mode === 'play') {
      G.mode = 'pause';
      Input.setEnabled(false);
      el('pause').classList.add('show');
      Audio.loopTo('heartbeat', 0);
    } else if (G.mode === 'pause') {
      resume();
    }
  }
  function resume() {
    G.mode = 'play';
    Input.setEnabled(true);
    el('pause').classList.remove('show');
    if (G.chase) Audio.loopTo('siren', 0.55);
  }

  function toggleRadio() {
    if (!el('radio')) return;
    const open = el('radio').classList.toggle('show');
    el('btn-radio').classList.toggle('on', open);
    // PC 포인터 락 중이면 창을 조작할 수 있도록 풀어 준다
    if (open && G.mode === 'play') Input.exitLock();
    if (open) { const inp = el('radio-input'); if (inp && !Input.touchMode) { try { inp.focus(); } catch (err) {} } }
  }

  function onMute() {
    Audio.setMuted(!Audio.muted);
    document.body.classList.toggle('muted', Audio.muted);
    el('btn-mute').innerHTML = Audio.muted ? '🔇' : '🔊';
    if (!Audio.muted && G.mode === 'title') { Audio.loopTo('ambient', 0.42); Audio.loopTo('bgm', 0.30); }
  }

  /* ---------------------------------------------------------------- 전체화면 */
  function fsElement() {
    return document.fullscreenElement || document.webkitFullscreenElement || null;
  }
  function showToast(t, ms) {
    const box = el('toast');
    if (!box) return;
    box.textContent = t;
    box.classList.add('show');
    clearTimeout(G.toastTimer);
    G.toastTimer = setTimeout(() => box.classList.remove('show'), ms || 3200);
  }
  function fsTip() {
    const ua = navigator.userAgent || '';
    const ios = /iPad|iPhone|iPod/.test(ua) || (navigator.platform === 'MacIntel' && (navigator.maxTouchPoints || 0) > 1);
    showToast(ios
      ? '아이폰은 사파리 공유 → ‘홈 화면에 추가’로 열면 주소창 없는 완전 전체화면으로 할 수 있어'
      : '이 화면에서는 전체화면을 막았어 — 브라우저에서 열면 전체화면 버튼이 동작해', 4600);
  }
  function syncFullBtn() {
    const b = el('btn-full');
    if (!b) return;
    const on = !!fsElement();
    b.classList.toggle('on', on);
    b.setAttribute('aria-pressed', on ? 'true' : 'false');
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
    } catch (err) { fsTip(); }
  }

  function onFlash() {
    if (G.mode !== 'play') return;
    G.flash = !G.flash;
    el('btn-flash').classList.toggle('off', !G.flash);
    Audio.play('flicker', { vol: 0.18, rate: 1.3 });
  }

  /* 조작 안내 — 터치 기기에서는 키보드/마우스 문구 대신 손가락 조작으로 */
  function syncTutorial() {
    const rows = document.querySelectorAll('#tutorial .tut');
    if (!rows.length) return;
    const touch = !!Input.touchMode;
    const T = touch
      ? [['이동', '왼쪽 아래 조이스틱'], ['시점', '오른쪽 화면 드래그'], ['손전등', '🔦 버튼'], ['상호작용', '✋ 버튼']]
      : [['이동', 'WASD · 방향키'], ['시점', '화면 클릭 후 마우스'], ['손전등', 'F'], ['상호작용', 'E · Space']];
    for (let i = 0; i < rows.length && i < T.length; i++) {
      const b = rows[i].querySelector('b'), s = rows[i].querySelector('span');
      if (b) b.textContent = T[i][0];
      if (s) s.textContent = T[i][1];
    }
  }

  function onInteract() {
    if (G.mode !== 'play') return;
    if (G.hidden) { exitLocker(); return; }
    // 문턱에 서 있으면 사물함/캐비닛보다 문이 먼저
    if (G.doorClose && !G.stage.door.open) { openDoor(); return; }
    if (G.searchObj) return;
    const lk = nearestLocker();
    const sp = nearestSearchable();
    if (sp && sp.d < 1.6 && (!lk || sp.d <= lk.d)) { startSearch(sp.o); return; }
    if (lk && lk.d < 1.9) { enterLocker(lk.l); return; }
    if (G.doorNear) { openDoor(); }
  }

  function nearestSearchable() {
    if (!G.stage || !G.stage.searchables) return null;
    let best = null, bd = 1e9;
    for (const s of G.stage.searchables) {
      if (s.searched) continue;
      const d = Math.hypot(s.x - G.player.x, s.z - G.player.z);
      if (d < bd) { bd = d; best = s; }
    }
    return best ? { o: best, d: bd } : null;
  }

  function startSearch(o) {
    if (!o || o.searched) return;
    G.searchObj = o; G.searchT = 0;
    Audio.play('knock', { vol: 0.28, rate: 1.35 });
    showSub('사물함 문을 당긴다…', 1100);
  }

  function updateSearch(dt) {
    if (!G.searchObj) return;
    const o = G.searchObj;
    if (Math.hypot(o.x - G.player.x, o.z - G.player.z) > 1.8) { G.searchObj = null; return; }
    G.searchT += dt;
    if (G.searchT < 0.8) return;
    G.searchObj = null; G.searchT = 0;
    o.searched = true;
    if (NS.Squad && NS.Squad.markSearched) NS.Squad.markSearched(o);
    // 방 안의 모두에게 "이 캐비닛은 비었다"를 알린다
    if (NS.MP && NS.MP.started && NS.NET) NS.NET.send({ t: 'cab', id: o.id });
    if (o.loot === 'battery') {
      G.battery = Math.min(100, G.battery + 34);
      Audio.play('locked', { vol: 0.3, rate: 1.7 });
      showSub('손전등 배터리 발견 — +34%', 2600);
      pushRadio('배터리 하나 챙겼다.');
    } else if (o.loot === 'note') {
      Audio.play('knock', { vol: 0.18, rate: 0.8 });
      showSub('쪽지: ' + (o.note || '…읽을 수 없는 글씨다.'), 5200);
      pushRadio('쪽지 — ' + (o.note || ''));
      G.glitch = Math.max(G.glitch, 0.12);
    } else {
      showSub('먼지는 잔뜩인데… 쓸 만한 게 없다.', 2400);
    }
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

  function enterLocker(l) {
    G.hidden = true;
    G.hideLocker = l;
    G.saved = { x: G.player.x, z: G.player.z };
    G.player.x = l.fx; G.player.z = l.fz;
    G.hideYaw = l.yaw; G.hidePitch = -0.03;
    G.player.yaw = l.yaw; G.player.pitch = -0.03;
    G.player.vx = 0; G.player.vz = 0;
    el('locker-view').classList.add('show');
    Audio.play('locked', { vol: 0.35, rate: 0.8 });
    G.shake = Math.max(G.shake, 0.15);
  }
  function exitLocker() {
    G.hidden = false;
    el('locker-view').classList.remove('show');
    if (G.saved) { G.player.x = G.saved.x; G.player.z = G.saved.z; }
    Audio.play('locked', { vol: 0.3, rate: 1.1 });
  }

  function openDoor() {
    const d = G.stage.door;
    if (d.open) return;
    if (G.needsFuse && !G.hasFuse && !G.sessionHasFuse) {
      Audio.play('locked', { vol: 0.55 });
      showSub('전원이 없다 — 퓨즈를 찾아야 한다', 2400);
      if (G.netRole !== 'guest') NS.Squad.event('fuseNeed');
      G.shake = Math.max(G.shake, 0.1);
      return;
    }
    if (G.netRole === 'guest') {
      // 문은 방장이 연다 (모두에게 동기화)
      if (NS.NET) NS.NET.send({ t: 'door' });
      showSub('문을 여는 중…', 1100);
      return;
    }
    d.open = true;
    if (G.squadCount > 0) NS.Squad.event('door');
    // 문고리를 돌리는 덜컹임 → 경첩이 끼익 도는 소리
    Audio.play('locked', { vol: 0.34, rate: 1.15 });
    Audio.play('door', { vol: 0.9 });
    setTimeout(() => Audio.play('door', { vol: 0.4, rate: 1.24 }), 260);
    G.shake = Math.max(G.shake, 0.22);
    if (d.final) {
      // 마지막 문: 탈출
      setTimeout(() => win(), 900);
    } else if (Math.random() < 0.16) {
      // 문 너머에 무언가 서 있었다 — 짧고 강한 얼굴
      setTimeout(() => jumpScare(Math.random() < 0.5 ? 'whisper' : 'anomaly', 900), 480);
    }
  }

  /* ---------------------------------------------------------------- 프레임 */
  let last = 0;
  function frame(now) {
    let dt = (now - last) / 1000;
    last = now;
    if (!isFinite(dt) || dt <= 0) dt = 0.016;
    const rawDt = dt;
    dt = Math.min(dt, 0.1);
    if (NS.Quality && G.mode !== 'pause') NS.Quality.tick(rawDt);
    G.time = (G.time || 0) + dt;

    if (G.mode === 'play') update(dt);
    else if (G.mode === 'title') updateTitle(dt);
    else if (G.mode === 'pause') { /* 정지 */ }
    else if (G.mode === 'transition') updateTransition(dt);

    // 화면 효과 감쇠
    G.shake = Math.max(0, G.shake - dt * 1.9);
    G.damageFx = Math.max(0, G.damageFx - dt * 0.8);
    G.glitch = Math.max(0, G.glitch - dt * 1.2);
    G.flashFx = Math.max(0, G.flashFx - dt * 2.2);
    G.white = Math.max(0, G.white - dt * 0.9);
    if (G.hintTimer > 0) { G.hintTimer -= dt; if (G.hintTimer <= 0) el('hint').classList.remove('show'); }
    if (G.subTimer > 0) { G.subTimer -= dt; if (G.subTimer <= 0) el('sub').classList.remove('show'); }

    // 플레이 중이 아니면 이름표(동료/친구)를 즉시 감춘다 (타이틀·사망·클리어 화면에 남지 않게)
    if (G.mode !== 'play') {
      const ta = el('tags-ai');
      if (ta && ta.style.display !== 'none') ta.style.display = 'none';
      if (NS.MP) { const t = el('tags'); if (t && t.style.display !== 'none') t.style.display = 'none'; }
    }
    Audio.tick(dt);
    renderScene(dt);
    requestAnimationFrame(frame);
  }

  function updateTitle(dt) {
    G.titleT += dt;
    const s = G.stage;
    const d = 2.6 + (Math.sin(G.titleT * 0.045) * 0.5 + 0.5) * 3.2;
    const p = pointAt(s, d);
    const yaw = dirAt(s, d + 0.6);
    const sway = Math.sin(G.titleT * 0.22) * 0.035;
    G.player.x = p.x; G.player.z = p.z;
    G.player.yaw = yaw + sway;
    G.player.pitch = -0.03 + Math.sin(G.titleT * 0.17) * 0.02;
    G.player.walk = 0; G.player.speed = 0;
    G.player.pitch = -0.03 + Math.sin(G.titleT * 0.17) * 0.02;
    updateLights(dt);
  }

  /* ---------------------------------------------------------------- 업데이트 */
  function update(dt) {
    const P = G.player, S = G.stage;
    G.stageTime += dt;
    if (G.fade > 0) G.fade = Math.max(0, G.fade - dt * 1.6);
    G.elapsed = (performance.now() - G.startMs) / 1000;

    // 시점
    const look = Input.consumeLook();
    if (G.hidden) {
      G.player.yaw = clamp(G.player.yaw - look.x, G.hideYaw - 0.55, G.hideYaw + 0.55);
      G.player.pitch = clamp(G.player.pitch - look.y, -0.55, 0.45);
    } else {
      // 오른쪽으로 드래그/마우스 이동하면 오른쪽으로 돈다 (yaw 는 +z→+x 방향이라 부호 반전)
      G.player.yaw = angNorm(G.player.yaw - look.x);
      G.player.pitch = clamp(G.player.pitch - look.y, -1.35, 1.35);
    }

    // 자동 플레이 / 입력
    const bot = (G.autoOn) ? NS.Squad.autoPlay(dt, G) : null;
    const kb = Input.keyboardVector();
    let mx = Input.move.x + kb.x, my = Input.move.y + kb.y;
    let wantSprint = (Input.sprint || Input.sprintKey()) && !G.hidden;
    if (bot) {
      if (bot.yaw != null) {
        P.yaw += angNorm(bot.yaw - P.yaw) * Math.min(1, dt * 5.5);
      }
      if (bot.pitch != null) P.pitch = lerp(P.pitch, bot.pitch, Math.min(1, dt * 5));
      mx = bot.mx; my = bot.my; wantSprint = bot.sprint;
      if (bot.interact) {
        G.botActT -= dt;
        if (G.botActT <= 0) { onInteract(); G.botActT = 0.55; }
      }
    }
    if (G.hidden) { mx = 0; my = 0; }
    const mm = Math.hypot(mx, my);
    if (mm > 1) { mx /= mm; my /= mm; }
    let speed = wantSprint && G.stamina > 1 ? 4.55 : 2.55;
    if (G.hidden) speed = 0;
    const fwdX = Math.sin(P.yaw), fwdZ = Math.cos(P.yaw);
    // 화면 기준 오른쪽 (3D 카메라 기저벡터와 일치: yaw 0 일 때 -x)
    const rgtX = -Math.cos(P.yaw), rgtZ = Math.sin(P.yaw);
    let tx = (fwdX * my + rgtX * mx) * speed;
    let tz = (fwdZ * my + rgtZ * mx) * speed;
    const accel = G.hidden ? 20 : 9;
    P.vx = lerp(P.vx, tx, Math.min(1, dt * accel));
    P.vz = lerp(P.vz, tz, Math.min(1, dt * accel));
    const moving = Math.hypot(P.vx, P.vz) > 0.25;

    if (moving) {
      const r = collide(S, P.x + P.vx * dt, P.z + P.vz * dt, 0.33);
      // 밀려나면 속도도 줄임
      const moved = Math.hypot(r.x - P.x, r.z - P.z) / Math.max(dt, 1e-4);
      P.x = r.x; P.z = r.z;
      P.speed = moved;
      if (moved < 0.4) { P.vx *= 0.5; P.vz *= 0.5; }
    } else {
      P.speed = 0;
      P.vx *= 0.8; P.vz *= 0.8;
    }

    // 스태미나
    const sprinting = wantSprint && moving && Math.hypot(P.vx, P.vz) > 2.7;
    if (sprinting) G.stamina = Math.max(0, G.stamina - dt * (G.chase ? 7 : 21));
    else G.stamina = Math.min(100, G.stamina + dt * 15);
    el('sta').classList.toggle('show', G.stamina < 99.5);
    el('sta-fill').style.width = G.stamina + '%';

    // 걸음
    const dist = P.speed * dt;
    P.walk += dist;
    const stepLen = sprinting ? 1.25 : 1.75;
    if (moving && P.walk > stepLen) {
      P.walk = 0;
      Audio.play('step', { vol: clamp(0.16 + P.speed * 0.06, 0.2, 0.5), rate: 0.9 + Math.random() * 0.18 });
    }
    P.bob += dist * 1.9;

    // 숨소리
    Audio.loopTo('breath', sprinting ? 0.32 : (G.chase ? 0.16 : 0.05));

    // 동료 (방장/싱글만 시뮬레이션 · 참가는 방장 위치를 받아 그림)
    if (G.squadCount > 0 && G.netRole !== 'guest') NS.Squad.update(dt, G);

    // 손전등 배터리 · 연출 비트
    updateBattery(dt);
    updateDirector(dt);
    updateSearch(dt);
    updateAiTags();

    // 문/상호작용
    updateDoor(dt);
    updatePrompt();
    updateEvents(dt);
    updateCreatures(dt);
    updateChase(dt);
    updateDanger(dt);
    updateHUD(false);
    if (NS.MP && NS.MP.started) NS.MP.tick(dt);
    updateNetHud();

    // 발소리 위험 표시
  }

  function updateDoor(dt) {
    const d = G.stage.door;
    if (d.open && d.angle < 1.72) {
      d.angle = Math.min(1.72, d.angle + dt * 2.6);
    }
    if (!d.open) {
      // 문 근처인지 (doorClose: 바로 문턱 — 사물함보다 문이 우선)
      const dist = Math.hypot(G.player.x - d.x, G.player.z - d.z);
      G.doorNear = dist < 2.6;
      G.doorClose = dist < 1.45;
    } else {
      const dist = Math.hypot(G.player.x - d.x, G.player.z - d.z);
      G.doorNear = dist < 1.9;
      G.doorClose = false;
      if (dist < 1.45 && !d.final && G.mode === 'play' && !G.hidden) {
        startTransition();
      }
    }
  }

  function startTransition() {
    if (G.mode !== 'play') return;
    if (G.netRole === 'guest') { if (NS.NET) NS.NET.send({ t: 'adv' }); return; }
    if (G.netRole === 'host' && NS.MP) NS.MP.advance(G.stageN + 1);
    G.mode = 'transition';
    G.transition = 0;
    G.pendingStage = G.stageN + 1;
    Input.setEnabled(false);
    Audio.loopTo('breath', 0);
    Audio.loopTo('heartbeat', 0);
  }

  function updateTransition(dt) {
    G.transition += dt;
    G.fade = Math.min(1, G.transition / 0.45);
    if (G.transition > 0.55 && G.pendingStage) {
      const n = G.pendingStage;
      G.pendingStage = 0;
      loadStage(n);
      G.fade = 1;
    }
    if (!G.pendingStage && G.transition > 0.9) {
      G.fade = Math.max(0, 1 - (G.transition - 0.9) / 0.5);
      if (G.transition > 1.45) {
        G.fade = 0;
        G.mode = 'play';
        Input.setEnabled(true);
        G.player.pitch = -0.02;
        if (G.stage.cfg.theme === 'emergency') {
          Audio.loopTo('siren', 0.55);
          showHint('뛰어. 13번 비상구까지.', 3000);
        }
      }
    }
  }

  /* ---------------------------------------------------------------- 프롬프트 */
  function updatePrompt() {
    // 터치 기기에서는 키보드 키 대신 손가락 아이콘
    let text = '', key = Input.touchMode ? '✋' : 'E';
    if (G.hidden) {
      text = '사물함에서 나오기';
    } else {
      const lk = nearestLocker();
      const sp = nearestSearchable();
      if (G.searchObj) text = '뒤지는 중…';
      else if (!G.doorClose && sp && sp.d < 1.6 && (!lk || sp.d <= lk.d)) text = '캐비닛 뒤지기';
      else if (!G.doorClose && lk && lk.d < 1.9) text = '사물함에 숨기';
      else if (G.doorNear) text = G.stage.door.open ? '문으로 들어가기' : ((G.needsFuse && !G.hasFuse && !G.sessionHasFuse) ? '퓨즈가 필요하다' : (G.stage.door.final ? '비상구 열기' : G.stage.door.number + '번 문 열기'));
    }
    const p = el('prompt');
    if (text !== G.lastPrompt) {
      G.lastPrompt = text;
      if (text) {
        p.innerHTML = `<span class="pk">${key}</span><span class="pt">${text}</span>`;
        p.classList.add('show');
        el('btn-act').classList.add('hot');
      } else {
        p.classList.remove('show');
        el('btn-act').classList.remove('hot');
      }
    }
  }

  /* ---------------------------------------------------------------- 이벤트 */
  function startNextEvent() {
    if (!G.pending || !G.pending.length) return;
    if (G.evt) return;
    const type = G.pending[0];
    const prog = progressOf(G.stage, G.player.x, G.player.z) / Math.max(1, G.stage.totalLength);
    let ready = false;
    if (type === 'rush') ready = prog > 0.3 || G.stageTime > 7.0;
    else if (type === 'whisper') ready = prog > 0.46 || G.stageTime > 11.5;
    else if (type === 'anomaly') ready = G.anomaly && Math.hypot(G.player.x - G.anomaly.x, G.player.z - G.anomaly.z) < 14;
    else if (type === 'chase') ready = G.stageTime > 1.4;
    if (!ready) return;
    G.pending.shift();
    G.evt = type;
    G.evtPhase = 'warn';
    G.evtTimer = 0;
    startEvent(type);
  }

  function startEvent(type) {
    if (type === 'rush') {
      G.evtTimer = Math.max(3.1, 4.8 - G.squadCount * 0.05);
      Audio.play('rush', { vol: 0.85 });
      Audio.play('flicker', { vol: 0.5 });
      Audio.loopTo('heartbeat', 0.45);
      showHint('숨을 곳을 찾아 — 사물함에 숨어', 2600);
      showSub('…천장이 죽는다', 2200);
      G.flickerEvent = 1;
      if (G.squadCount > 0) NS.Squad.event('rush');
    } else if (type === 'whisper') {
      G.evtTimer = 2.6;
      const rel = Math.random() > 0.5 ? 'psst_left' : 'psst_right';
      const srcYaw = angNorm(G.player.yaw + Math.PI + (Math.random() - 0.5) * 0.5);
      G.evtData = { srcYaw };
      Audio.play(rel, { vol: 0.85 });
      Audio.loopTo('heartbeat', 0.3);
      showSub('…쉬잇…', 2000);
      showHint('뒤를 돌아봐 — 손전등을 켜고', 2000);
      if (G.squadCount > 0) NS.Squad.event('whisper');
    } else if (type === 'anomaly') {
      G.evtTimer = 0;
      if (!G.anomaly || G.anomalyState === 'dead') { G.evt = null; G.evtPhase = ''; return; }
      G.anomaly.active = true;
      G.anomalyState = 'active';
      showSub('…복도 끝에 누가 서 있다', 2600);
      Audio.play('psst_left', { vol: 0.35 });
      Audio.loopTo('heartbeat', 0.22);
      if (G.squadCount > 0) NS.Squad.event('anomaly');
    } else if (type === 'chase') {
      G.evtTimer = 0;
      Audio.loopTo('siren', 0.55);
      Audio.loopTo('heartbeat', 0.55);
      showHint('뛰어! 뒤를 돌아보지 마', 2600);
      G.glitch = 0.35;
      if (G.squadCount > 0) NS.Squad.event('chase');
    }
  }

  function endEvent() {
    G.evt = null; G.evtPhase = '';
    G.evtData = null;
    G.flickerEvent = 0;
    Audio.loopTo('heartbeat', G.chase ? 0.55 : 0);
  }

  function updateEvents(dt) {
    if (G.netRole === 'guest') { updateEventsGuest(dt); return; }
    startNextEvent();
    const ev = G.evt;
    if (!ev) return;
    if (ev === 'rush') {
      if (G.evtPhase === 'warn') {
        G.evtTimer -= dt;
        G.flickerEvent = 0.7 + 0.3 * Math.sin(G.time * 21);
        if (G.evtTimer <= 0) {
          const ok = G.hidden;
          G.evtPhase = 'pass';
          G.evtTimer = 3.6;
          const prog = progressOf(G.stage, G.player.x, G.player.z);
          G.creatures.push({
            kind: 'rush', prog: prog - 24, speed: 12.5, time: 0, scale: 1.4,
            x: 0, z: 0, yaw: 0, lean: 0.35, arms: 1, alpha: 1
          });
          Audio.play('scare', { vol: ok ? 0.5 : 0.9 });
          Audio.play('flicker', { vol: 0.6, rate: 0.8 });
          if (NS.MP && NS.MP.started) NS.MP.hostRushResolve(G, ok);
          if (!ok) {
            jumpScare('rush', 980);
            damage(1, '러시에게 붙잡혔다');
            G.glitch = 1;
            G.shake = 0.7;
          } else {
            showSub('…지나간다', 2400);
            G.shake = 0.4;
            if (Math.random() < 0.34) setTimeout(() => jumpScare('rush', 820), 880);
          }
          G.flashLevel = 0.25;
        }
      } else if (G.evtPhase === 'pass') {
        G.evtTimer -= dt;
        if (G.evtTimer <= 0) {
          G.flashLevel = 1;
          endEvent();
          showSub('…숨을 내쉰다', 1800);
        }
      }
    } else if (ev === 'whisper') {
      if (G.evtPhase === 'warn') {
        G.evtTimer -= dt;
        const src = G.evtData ? G.evtData.srcYaw : G.player.yaw + Math.PI;
        const diff = Math.abs(angNorm(G.player.yaw - src));
        const facing = diff < 1.0 && G.flash;
        if (facing) {
          G.evtPhase = 'pass';
          G.evtTimer = 1.2;
          Audio.play('psst_right', { vol: 0.5, rate: 0.85 });
          showSub('…물러난다', 1800);
          G.glitch = 0.15;
          G.lightBoost = 1;
        } else if (G.evtTimer <= 0) {
          damage(1, '뒤에서 덮쳤다');
          G.glitch = 1.2;
          G.shake = 0.8;
          Audio.play('scare', { vol: 0.9 });
          G.evtPhase = 'pass';
          G.evtTimer = 1.0;
        }
      } else {
        G.evtTimer -= dt;
        if (G.evtTimer <= 0) endEvent();
      }
    } else if (ev === 'anomaly') {
      if (G.evtPhase === 'warn') {
        if (G.anomalyState === 'active') {
          G.evtPhase = 'watch';
        }
      }
    }
  }

  function updateAnomaly(dt) {
    const A = G.anomaly;
    el('anom').classList.toggle('show', !!(A && A.active));
    if (!A || !A.active) return;
    const dx = A.x - G.player.x, dz = A.z - G.player.z;
    const d = Math.hypot(dx, dz);
    const dirTo = Math.atan2(dx, dz);
    const diff = Math.abs(angNorm(dirTo - G.player.yaw));
    const lookingDown = G.player.pitch < -0.6;
    const los = d < 16 && lineOfSight(G.stage, G.player.x, G.player.z, A.x, A.z);
    const gazing = los && diff < 0.24 && !lookingDown;
    if (gazing) A.gaze += dt;
    else A.gaze = Math.max(0, A.gaze - dt * 1.4);
    G.gaze = A.gaze;
    if (gazing && A.gaze > 0.35) {
      G.glitch = Math.max(G.glitch, Math.min(0.55, A.gaze * 0.5));
      if (A.gaze > 0.5 && !G._hinted2) { showSub('고개를 돌려…', 1600); G._hinted2 = true; }
    }
    if (A.gaze > 1.15) {
      jumpScare('anomaly', 980);
      damage(1, '쳐다봤다');
      G.glitch = 1.3;
      G.shake = 0.8;
      Audio.play('scare', { vol: 0.85 });
      A.active = false;
      A.dissolve = 1;
      G.anomalyState = 'dead';
      if (G.evt === 'anomaly') endEvent();
      return;
    }
    const prog = progressOf(G.stage, G.player.x, G.player.z);
    if (prog > A.prog + 2.2) {
      A.active = false;
      A.dissolve = 1;
      G.anomalyState = 'passed';
      showSub('…지나왔다', 1800);
      if (G.evt === 'anomaly') endEvent();
    }
  }

  /* ---------------------------------------------------------------- 괴물 */
  function updateCreatures(dt) {
    // 참가는 괴물 위치를 방장에게서 받아 보간만 한다 (여기서 다시 계산하면 prog 가 없어 NaN)
    if (G.netRole === 'guest') return;
    for (const c of G.creatures) {
      c.time += dt;
      if (c.kind === 'rush') {
        c.prog += c.speed * dt;
        const p = pointAt(G.stage, c.prog);
        c.x = p.x; c.z = p.z;
        c.yaw = dirAt(G.stage, c.prog);
        const pp = progressOf(G.stage, G.player.x, G.player.z);
        if (c.prog > pp + 26) c.dead = true;
      }
    }
    G.creatures = G.creatures.filter(c => !c.dead);
  }

  function updateChase(dt) {
    if (G.netRole === 'guest') return;
    if (!G.chase || G.mode !== 'play') return;
    if (G.chaseDelay > 0) {
      G.chaseDelay -= dt;
      if (G.chaseDelay <= 0) {
        const pp = progressOf(G.stage, G.player.x, G.player.z);
        G.monster = {
          kind: 'chase', prog: Math.max(0.9, pp - 10), time: 0, speed: 3.5 + Math.min(0.95, (G.squadCount + 1) * 0.032), scale: 1.55,
          x: 0, z: 0, yaw: 0, lean: 0.12, arms: 1, alpha: 1
        };
        G.creatures.push(G.monster);
        Audio.play('rush', { vol: 0.7, rate: 0.85 });
      }
      return;
    }
    const M = G.monster;
    if (!M) return;
    const pp = progressOf(G.stage, G.player.x, G.player.z);
    if (M.prog < pp - 0.2) M.prog += M.speed * dt;
    else if (M.prog > pp + 0.6) M.prog -= dt * 1.2;
    const p = pointAt(G.stage, M.prog);
    M.x = p.x; M.z = p.z;
    M.yaw = dirAt(G.stage, M.prog + 0.5);
    const d = Math.hypot(M.x - G.player.x, M.z - G.player.z);
    G.danger = clamp(1 - d / 9, 0, 1);
    // 가까울수록 화면이 계속 미세하게 떨린다 (달아나는 손맛)
    if (G.danger > 0.15) G.shake = Math.max(G.shake, G.danger * 0.16);
    Audio.loopTo('heartbeat', 0.3 + G.danger * 0.6);
    if (d < 1.15) {
      damage(3, '그림자에게 잡혔다');
    }
    if (NS.MP && NS.MP.started) NS.MP.hostChaseCheck(G);
    // 가까울 때 화면
    if (d < 5) G.glitch = Math.max(G.glitch, (1 - d / 5) * 0.35);
  }

  function updateDanger(dt) {
    if (!G.chase) G.danger = Math.max(0, G.danger - dt);
    updateAnomaly(dt);
    // 손전등
    G.flashLevel = lerp(G.flashLevel, G.flash ? 1 : 0, Math.min(1, dt * 8));
    // 조명
    updateLights(dt);
  }

  function updateLights(dt) {
    const S = G.stage;
    const px = G.player.x, pz = G.player.z;
    const arr = [];
    for (const l of S.lights) {
      const d2 = (l.x - px) * (l.x - px) + (l.z - pz) * (l.z - pz);
      if (d2 > 26 * 26) continue;
      let fl = 1;
      if (l.flicker > 0.01) {
        const t = G.time * l.spd + l.phase;
        const n = Math.sin(t * 2.1) * Math.sin(t * 7.3 + 1.7) * Math.sin(t * 13.7 + 0.3);
        const spike = Math.sin(t * 31.0 + l.phase) > 0.86 ? 0 : 1;
        fl = 1 - l.flicker * (0.5 + 0.5 * n) * spike;
      }
      if (G.flickerEvent) {
        const t = G.time * 24 + l.phase * 3;
        const on = Math.sin(t) * Math.sin(t * 2.7 + 1.3) > -0.1 ? 1 : 0.12;
        fl *= lerp(1, on, G.flickerEvent);
      }
      if (G.flashLevel < 0.5) fl *= 0.3;
      l.flick = clamp(fl, 0.04, 1.4);
      arr.push({ l, d2 });
    }
    arr.sort((a, b) => a.d2 - b.d2);
    G.lights = arr.slice(0, 6).map(o => o.l);
  }

  /* ---------------------------------------------------------------- 손전등 배터리 */
  function updateBattery(dt) {
    const on = G.flash && !G.hidden && G.mode === 'play';
    G.battery = clamp(G.battery + (on ? -dt * 1.05 : dt * 11), 0, 100);
    if (G.flash && G.battery <= 0) {
      G.flash = false;
      el('btn-flash').classList.add('off');
      Audio.play('flicker', { vol: 0.5, rate: 0.7 });
      Audio.play('locked', { vol: 0.18, rate: 0.6 });
      G.glitch = Math.max(G.glitch, 0.6);
      showSub('손전등이 죽었다 — 어둠에 눈을 맞춰', 2800);
      if (G.squadCount > 0 && G.netRole !== 'guest') NS.Squad.say('불 꺼졌어?! 손전등 아껴야 해!', true);
    }
    const fill = el('bat-fill'), wrap = el('bat');
    if (fill) fill.style.width = G.battery.toFixed(1) + '%';
    if (wrap) {
      wrap.classList.toggle('low', G.battery < 22);
      wrap.classList.toggle('dead', G.battery <= 0);
    }
  }

  /* ---------------------------------------------------------------- 연출 비트 */
  function directorBeats(n) {
    const beats = [
      { t: 1.6, run: 'knock' },
      { t: 4.8, run: 'pass' },
      { t: 9.4, run: n % 3 === 0 ? 'blackout' : 'whisper' },
      { t: 13.8, run: 'face' }
    ];
    if (n >= 3) beats.push({ t: 21.0, run: 'pass' });
    if (n >= 6) beats.push({ t: 26.0, run: 'blackout' });
    if (n >= 9) beats.push({ t: 31.0, run: 'face' });
    return beats;
  }

  function updateDirector(dt) {
    if (G.glimpse) {
      const g = G.glimpse;
      g.t += dt;
      const up = Math.min(1, g.t / 0.45);
      const down = g.t > g.dur - 0.8 ? Math.max(0, (g.dur - g.t) / 0.8) : 1;
      g.alpha = up * down;
      g.forceAlpha = g.alpha;
      if (g.t > g.dur) G.glimpse = null;
    }
    if (G.blackoutT > 0) {
      G.blackoutT -= dt;
      G.flickerEvent = Math.max(G.flickerEvent || 0, Math.min(1, G.blackoutT / 1.6));
    }
    if (!G.beats || G.beatIdx >= G.beats.length) return;
    if (G.mode !== 'play') return;
    const b = G.beats[G.beatIdx];
    if (G.stageTime < b.t) return;
    G.beatIdx++;
    runBeat(b.run);
  }

  function runBeat(kind) {
    if (G.mode !== 'play') return;
    if (kind === 'knock') {
      Audio.play('knock', { vol: 0.85 });
      showSub('…어디선가 문을 두드린다', 2600);
      if (G.squadCount > 0) NS.Squad.say('방금 그 소리 들었어?', true);
      G.glitch = Math.max(G.glitch, 0.12);
    } else if (kind === 'pass') {
      const d = progressOf(G.stage, G.player.x, G.player.z) + 11.5;
      const p = pointAt(G.stage, d);
      G.glimpse = { kind: 'anomaly', x: p.x, z: p.z, yaw: dirAt(G.stage, d), t: 0, dur: 2.7, scale: 1.02, alpha: 0, glitchy: true };
      Audio.play(Math.random() > 0.5 ? 'psst_left' : 'psst_right', { vol: 0.55 });
      showSub('…복도 끝을 무언가 지나갔다', 2400);
      G.glitch = Math.max(G.glitch, 0.25);
      if (G.squadCount > 0) NS.Squad.say('저기… 방금 봤어?', true);
    } else if (kind === 'blackout') {
      G.flickerEvent = 1;
      G.blackoutT = 1.6;
      Audio.play('flicker', { vol: 0.7 });
      Audio.loopTo('heartbeat', 0.3);
      showHint('불이 죽었다 — 숨을 죽여', 2200);
      G.glitch = Math.max(G.glitch, 0.4);
      G.shake = Math.max(G.shake, 0.2);
    } else if (kind === 'whisper') {
      Audio.play(Math.random() > 0.5 ? 'psst_left' : 'psst_right', { vol: 0.7 });
      showSub('…쉬잇…', 2000);
      G.glitch = Math.max(G.glitch, 0.2);
    } else if (kind === 'face') {
      jumpScare('face', 940);
      showSub('…무언가 얼굴을 들이댔다', 2200);
      if (G.squadCount > 0) NS.Squad.say('꺄아악! …지금 뭐였어.', true);
    }
  }

  /* 괴물별 전용 얼굴 — 러시/추격/속삭임/이상현상 */
  const JS_FACES = {
    jumpscare: ['assets/monsters/jumpscare.webp', 'k-face'],
    face: ['assets/monsters/jumpscare.webp', 'k-face'],
    rush: ['assets/monsters/rusher.webp', 'k-rush'],
    rusher: ['assets/monsters/rusher.webp', 'k-rush'],
    chase: ['assets/monsters/pursuer-face.webp', 'k-chase'],
    pursuer: ['assets/monsters/pursuer-face.webp', 'k-chase'],
    stalker: ['assets/monsters/pursuer-face.webp', 'k-stalker'],
    whisper: ['assets/monsters/wraith.webp', 'k-whisper'],
    anomaly: ['assets/monsters/wraith.webp', 'k-anomaly']
  };

  /* 전체 화면 점프스케어: 찰나의 정적(암전) → 비명 + 저음 임팩트 + 강한 흔들림 →
     괴물 얼굴이 카메라로 돌진(0.45배 → 1.28배) → 붉은 잔상과 함께 사라짐 */
  function jumpScare(kind, ms) {
    const ov = el('jumpscare');
    if (!ov) return;
    const now = (typeof performance !== 'undefined' && performance.now) ? performance.now() : Date.now();
    if (G.jsLock && now - G.jsLock < 2200) return;
    G.jsLock = now;
    const dur = ms || 1000;
    const face = JS_FACES[kind] || JS_FACES.jumpscare;
    const img = el('js-face'), ghost = el('js-ghost');
    try { if (img) img.src = face[0]; if (ghost) ghost.src = face[0]; } catch (e) {}

    // 1) 찰나의 정적 — 소리를 죽이고 화면을 검게
    Audio.duck(0, 90);
    G.silence = 0.14;
    ov.className = '';
    void ov.offsetWidth;

    // 2) 0.12초 뒤 폭발: 비명 + 저음 임팩트 + 돌진
    setTimeout(() => {
      Audio.duck(1, 36);
      Audio.play('scream', { vol: 1 });
      Audio.play('impact', { vol: 1 });
      ov.className = 'on ' + face[1];
      const st = el('stage');
      if (st) {
        st.classList.remove('shake-hard');
        void st.offsetWidth;
        st.classList.add('shake-hard');
      }
      G.shake = Math.max(G.shake, 2.0);
      G.glitch = Math.max(G.glitch, 1.4);
      G.white = Math.max(G.white, 0.6);
      G.damageFx = Math.max(G.damageFx, 0.95);
      G.flashFx = Math.max(G.flashFx, 0.7);
      setTimeout(() => {
        ov.className = '';
        if (st) st.classList.remove('shake-hard');
      }, dur);
    }, 120);
  }

  /* ---------------------------------------------------------------- 괴물 스프라이트 */
  function drawSpriteLayer(state, proj, view) {
    const cv = el('sp');
    if (!cv || !NS.MonsterArt || !NS.MonsterArt.ready()) return;
    const ctx = cv.getContext('2d');
    if (!ctx) return;
    const dpr = G.spDpr || 1;
    const W = cv.width, H = cv.height;
    ctx.setTransform(1, 0, 0, 1, 0, 0);
    ctx.clearRect(0, 0, W, H);
    ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
    const mat = NS.MonsterArt.mul(proj, view);
    const extra = [];
    if (G.glimpse) extra.push(G.glimpse);
    state.fade = clamp(G.fade, 0, 1);
    NS.MonsterArt.drawAll(ctx, state, mat, W / dpr, H / dpr, extra);
  }

  /* ---------------------------------------------------------------- 피해 */
  function damage(n, why) {
    if (G.mode !== 'play' && G.mode !== 'transition') return;
    G.hp -= n;
    G.damageFx = 1;
    G.flashFx = 0.55;
    G.shake = Math.max(G.shake, 0.9);
    Audio.play('scare', { vol: 0.75 });
    if (why) showSub(why, 2200);
    if (G.hp <= 0) {
      G.hp = 0;
      die();
    }
    updateHUD(true);
  }

  function die() {
    if (G.mode === 'dead') return;
    G.mode = 'dead';
    G.deaths++;
    Input.setEnabled(false);
    Audio.stopAllLoops();
    jumpScare('jumpscare', 1400);
    G.glitch = 2; G.shake = 1.4;
    setTimeout(() => {
      el('dead').classList.add('show');
      el('dead-sub').textContent = G.stageN + '번 문 · ' + Math.floor(G.elapsed) + '초';
    }, 700);
  }

  function win() {
    if (G.mode === 'win') return;
    G.mode = 'win';
    Input.setEnabled(false);
    Audio.stopAllLoops();
    Audio.play('door', { vol: 0.9, rate: 0.8 });
    G.white = 1;
    setTimeout(() => {
      el('win').classList.add('show');
      el('win-time').textContent = Math.floor(G.elapsed);
      el('win-deaths').textContent = G.deaths;
    }, 900);
  }

  function restartGame() {
    el('dead').classList.remove('show');
    el('win').classList.remove('show');
    el('pause').classList.remove('show');
    el('locker-view').classList.remove('show');
    G.mode = 'play';
    G.hp = 3; G.stamina = 100;
    G.fade = 1;
    G.startMs = performance.now();
    G.deaths = 0;
    G.squadDead = new Set();          // 처음부터 다시 — 새 동료
    Audio.stopAllLoops();
    Audio.loopTo('ambient', 0.30);
    Audio.loopTo('bgm', 0.58);
    loadStage(1);
    Input.setEnabled(true);
    updateHUD(true);
    setTimeout(() => { G.fade = 0; }, 400);
  }

  function retryStage() {
    el('dead').classList.remove('show');
    G.mode = 'play';
    G.hp = 3; G.stamina = 100;
    G.fade = 1;
    loadStage(G.stageN);
    Input.setEnabled(true);
    Audio.loopTo('ambient', 0.30);
    Audio.loopTo('bgm', 0.58);
    setTimeout(() => { G.fade = 0; }, 400);
  }

  /* ---------------------------------------------------------------- HUD */
  let hudTick = 0;
  function updateHUD(force) {
    const d = el('door-count');
    if (d && (force || hudTick++ % 6 === 0)) {
      d.textContent = String(G.stageN).padStart(2, '0');
      el('obj-text').textContent = G.chase ? '비상구까지 도달하라' :
        (G.stageN >= 13 ? '마지막 문을 열어라' : '다음 문을 찾아라');
      for (let i = 0; i < 3; i++) el('pip' + i).classList.toggle('off', i >= G.hp);
      const fb = el('fuse-badge');
      if (fb) {
        const got = !!(G.hasFuse || G.sessionHasFuse);
        const need = !!G.needsFuse;
        fb.classList.toggle('hide', !need);
        fb.classList.toggle('got', got);
        const txt = got ? '퓨즈 확보' : '퓨즈 필요';
        if (fb.textContent !== txt) fb.textContent = txt;
      }
    }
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

  /* ---------------------------------------------------------------- 동료 이름표 */
  function updateAiTags() {
    const box = el('tags-ai');
    if (!box || !G.stage) return;
    if (G.mode !== 'play') { if (box.style.display !== 'none') box.style.display = 'none'; return; }
    box.style.display = '';
    const list = [];
    const P = G.player;
    if (NS.Squad && NS.Squad.members.length && G.squadCount > 0) {
      for (const m of NS.Squad.members) {
        if (!m.alive) continue;
        const d = Math.hypot(m.x - P.x, m.z - P.z);
        if (d > 15) continue;
        if (m.hidden && d > 3.2) continue;
        if (!m.hidden && d > 4 && !LEVEL.lineOfSight(G.stage, P.x, P.z, m.x, m.z)) continue;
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
      const clip = projectPoint(m.x, m.hidden ? 1.0 : 1.92, m.z);
      if (!clip) { e.style.display = 'none'; continue; }
      e.style.display = '';
      const role = { scout: '◈', sweep: '⌕', flank: '·', rear: '↺', doorcheck: '▤' }[m.role] || '·';
      const st = m.status || '수색 중';
      const stCls = st === '도망 중' ? ' flee' : st === '은신 중' ? ' hide' : st === '사망' ? ' dead' : '';
      e.innerHTML = '<i>' + role + '</i>' + m.name + ' <em class="st' + stCls + '">' + st + '</em>' +
        (m.carry ? ' <b>' + (m.carry === 'fuse' ? '퓨즈' : '배터리') + '</b>' : '') +
        (m.sayT > 0 && m.say ? '<span class="bub">' + m.say + '</span>' : '');
      e.style.transform = 'translate(-50%,-50%) translate(' + clip[0].toFixed(1) + 'px,' + clip[1].toFixed(1) + 'px)';
      e.style.opacity = String(Math.max(0.16, Math.min(0.85, 1 - list[i].d / 15)));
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
    const bobAmp = P.speed > 3 ? 0.05 : 0.028;
    const bob = Math.sin(P.bob * 2.0) * bobAmp * (P.speed > 0.2 ? 1 : 0.25);
    const breathe = Math.sin(G.time * 1.35) * 0.006;
    const shakeX = (Math.random() - 0.5) * G.shake * 0.22;
    const shakeY = (Math.random() - 0.5) * G.shake * 0.18;
    const shakeZ = (Math.random() - 0.5) * G.shake * 0.22;
    let yaw = P.yaw, pitch = P.pitch;

    if (G.hidden) {
      yaw = clamp(P.yaw, G.hideYaw - 0.55, G.hideYaw + 0.55);
    }
    let cx = P.x + shakeX, cz = P.z + shakeZ;
    let cy = eye + bob + breathe + shakeY;
    if (G.mode === 'dead') { cy = Math.max(0.35, eye - (G.deathDrop = (G.deathDrop || 0) + dt * 0.6) * 1.6); pitch = -0.35; }

    const dir = [Math.sin(yaw) * Math.cos(pitch), Math.sin(pitch), Math.cos(yaw) * Math.cos(pitch)];
    const up = [0, 1, 0];
    G.cam.pos = [cx, cy, cz];
    G.cam.dir = dir;

    const aspect = Renderer.canvas.width / Math.max(1, Renderer.canvas.height);
    const baseFov = aspect < 0.8 ? 78 : (aspect > 1.6 ? 62 : 68);
    const fov = (baseFov + (P.speed > 3.4 ? 4 : 0) + G.shake * 8) * Math.PI / 180;
    const proj = M4.perspective(fov, aspect, 0.06, 48);
    const view = M4.lookAt([cx, cy, cz], dir, up);
    G._proj = proj; G._view = view;

    /* 조명 목록 */
    const lights = (G.lights.length ? G.lights : []).slice(0, 6);
    /* 발광체 */
    const emit = [];
    for (const l of lights) {
      if (l.fixture) {
        const fl = l.flick;
        emit.push({
          x: l.x, y: 2.918, z: l.z, yaw: l.fixture.yaw,
          sx: l.fixture.len - 0.14, sy: 0.012, sz: 0.2,
          color: [1.0, 0.96, 0.86], level: clamp(fl, 0, 1.4) * 2.3
        });
      }
    }
    /* 글로우 */
    const glows = [];
    const NOGLOW = !!NS.G.noGlow;
    for (const l of lights) {
      if (l.kind === 'ceil') {
        glows.push({ x: l.x, y: 2.9, z: l.z, color: [1.0, 0.95, 0.82], a: 0.16 * clamp(l.flick, 0, 1.5), size: 1.1 });
        glows.push({ x: l.x, y: 2.6, z: l.z, color: [1.0, 0.9, 0.72], a: 0.07 * clamp(l.flick, 0, 1.5), size: 2.2 });
      } else if (l.kind === 'red') {
        glows.push({ x: l.x, y: l.y, z: l.z, color: [1.0, 0.1, 0.06], a: 0.22 * clamp(l.flick, 0, 1.4), size: 0.55 });
      } else if (l.kind === 'sign') {
        glows.push({ x: l.x, y: l.y, z: l.z, color: [0.2, 1.0, 0.4], a: 0.09, size: 0.4 });
      }
    }
    // 문 표시
    const d = S.door;
    const dd = Math.hypot(P.x - d.x, P.z - d.z);
    if (dd < 9) {
      glows.push({ x: d.x, y: 2.55, z: d.z, color: d.final ? [0.25, 1, 0.4] : [1.0, 0.75, 0.4], a: 0.10 * (1 - dd / 9), size: 0.9 });
    }
    // 사물함 유도 (러시 경고)
    if (G.evt === 'rush' && G.evtPhase === 'warn') {
      for (const l of S.lockers) {
        const dl = Math.hypot(l.x - P.x, l.z - P.z);
        if (dl < 16) glows.push({ x: l.x, y: 1.2, z: l.z, color: [0.8, 0.95, 1.0], a: (0.18 + 0.16 * Math.sin(G.time * 7)) * (1 - dl / 16), size: 0.7 });
      }
    }
    // 괴물
    const creatures = [];
    for (const c of G.creatures) {
      creatures.push({
        kind: c.kind, x: c.x, z: c.z, yaw: c.yaw, scale: c.scale, lean: c.lean, arms: c.arms,
        time: c.time, speed: c.kind === 'rush' ? 1.4 : 0.55, headTilt: c.kind === 'chase' ? -0.12 : 0.05
      });
      const eyeY = (c.kind === 'chase' ? 2.06 : 2.06) * c.scale;
      glows.push({ x: c.x + Math.sin(c.yaw) * 0.16 * c.scale, y: eyeY, z: c.z + Math.cos(c.yaw) * 0.16 * c.scale, color: [1.0, 0.13, 0.07], a: 0.55, size: 0.2 });
    }
    // 친구(다른 화면 사람들)
    if (NS.MP) {
      NS.MP.setCamMatrices(proj, view);
    }
    // 동료
    const companions = [];
    if (G.squadCount > 0 && NS.Squad.members.length) {
      const qp = NS.qualityParams ? NS.qualityParams() : { lod: 1, cull: 26, detail: 1 };
      for (const m of NS.Squad.members) {
        if (!m.alive || m.hidden) continue;
        const dm = Math.hypot(m.x - P.x, m.z - P.z);
        if (dm > qp.cull) continue;
        const lod = dm < 7 * qp.lod ? 0 : (dm < 13 * qp.lod ? 1 : 2);
        companions.push({
          x: m.x, z: m.z, yaw: m.yaw, phase: m.phase, lod, d: dm,
          moving: Math.hypot(m.vx || 0, m.vz || 0) > 0.35,
          crouch: m.crouch ? 1 : 0, variant: m.variant || 0,
          flashlight: m.flashlight !== false
        });
        if (dm < 9 && m.flashlight !== false) {
          const hx = m.x + Math.sin(m.yaw) * 0.45, hz = m.z + Math.cos(m.yaw) * 0.45;
          glows.push({ x: hx, y: 1.28, z: hz, color: [1.0, 0.92, 0.72], a: 0.75, size: 0.26 });
          glows.push({ x: m.x + Math.sin(m.yaw) * 2.4, y: 0.10, z: m.z + Math.cos(m.yaw) * 2.4, color: [1.0, 0.86, 0.62], a: 0.05, size: 1.5 });
        }
      }
      companions.sort((a, b) => a.d - b.d);
      if (companions.length > 16) companions.length = 16;
    }
    // 동료 손전등 (가까운 2명만 실제 조명)
    if (G.squadCount > 0) {
      const near = NS.Squad.members.filter(m => m.alive && !m.hidden && m.flashlight !== false)
        .map(m => ({ m, d: Math.hypot(m.x - P.x, m.z - P.z) }))
        .filter(o => o.d < 8).sort((a, b) => a.d - b.d).slice(0, 2);
      for (const o of near) {
        lights.push({ x: o.m.x + Math.sin(o.m.yaw) * 1.7, y: 1.05, z: o.m.z + Math.cos(o.m.yaw) * 1.7,
          color: [1.0, 0.88, 0.70], power: 0.95, radius: 4.0, flick: 1, kind: 'comp' });
      }
      lights.sort((a, b) => {
        const da = (a.x - P.x) ** 2 + (a.z - P.z) ** 2, db = (b.x - P.x) ** 2 + (b.z - P.z) ** 2;
        return da - db;
      });
      lights.length = Math.min(lights.length, 6);
    }
    // 친구 실루엣 + 손전등
    if (NS.MP && NS.MP.started) {
      NS.MP.pushCompanions(companions, glows, lights, P, G);
      if (lights.length > 6) {
        lights.sort((a, b) => ((a.x - P.x) ** 2 + (a.z - P.z) ** 2) - ((b.x - P.x) ** 2 + (b.z - P.z) ** 2));
        lights.length = 6;
      }
    }

    // 퓨즈
    if (G.needsFuse && !G.hasFuse && NS.Squad.fuse && !NS.Squad.fuse.taken) {
      const f = NS.Squad.fuse;
      glows.push({ x: f.x, y: 0.55, z: f.z, color: [1.0, 0.72, 0.22], a: 0.5 + 0.2 * Math.sin(G.time * 4), size: 0.45 });
      emit.push({ x: f.x, y: 0.55, z: f.z, yaw: 0, sx: 0.16, sy: 0.26, sz: 0.16, color: [1.0, 0.72, 0.25], level: 1.5 });
    }

    // 이상현상
    if (G.anomaly && G.anomaly.active) {
      const A = G.anomaly;
      creatures.push({ kind: 'anomaly', x: A.x, z: A.z, yaw: A.yaw, scale: 1.02, lean: 0, arms: 0, time: G.time * 0.5, speed: 0.05, headTilt: 0.1 });
      glows.push({ x: A.x + Math.sin(A.yaw) * 0.12, y: 2.1, z: A.z + Math.cos(A.yaw) * 0.12, color: [1.0, 0.12, 0.5], a: 0.6, size: 0.22 });
    }

    G.anomalyLevel = lerp(G.anomalyLevel || 0, G.anomaly && G.anomaly.active ? 1 : 0, Math.min(1, dt * 1.5));
    const dg = el('danger');
    if (dg) dg.style.opacity = (clamp(G.danger, 0, 1) * 0.45 + (G.hp <= 1 ? 0.12 : 0)).toFixed(2);

    const state = {
      time: G.time,
      cam: G.cam, proj, view,
      lights, glows, emit: null, emitters: emit, creatures, companions,
      flashOn: G.flashLevel,
      flashColor: [1.0, 0.94, 0.82],
      flashInner: 0.78, flashOuter: 0.945, dbg: NS.G.dbg || 0,
      flashDist: 1.0,
      fogMul: 1,
      emitMul: 1,
      anomaly: G.anomalyLevel,
      vignette: G.hidden ? 1.5 : 1.0,
      grain: 0.032,
      damage: clamp(G.damageFx, 0, 1),
      glitch: clamp(G.glitch, 0, 1.6),
      fade: clamp(G.fade, 0, 1),
      flash: clamp(G.flashFx + G.white, 0, 1),
      tint: [1, 1, 1],
      exposure: G.mode === 'title' ? 2.7 : 1.52,
      flashPower: (G.mode === 'title' ? 2.7 : (NS.G.flashPower || 2.45))
    };
    if (NOGLOW) state.glows = [];
    try {
      Renderer.render(state);
    } catch (e) {
      // 한 프레임 오류로 게임 루프가 멈추지 않게 (같은 오류는 한 번만 기록)
      if (!G.renderErr) { G.renderErr = 1; console.warn('[night-shift] render error', e); }
    }
    drawSpriteLayer(state, proj, view);
  }

  /* ---------------------------------------------------------------- 네트워크 */
  function updateEventsGuest(dt) {
    // 방장이 정한 이벤트를 화면·소리로만 따라간다 (판정은 방장 또는 로컬 규칙)
    const ev = G.evt;
    if (!ev) { G.flickerEvent = 0; return; }
    if (ev === 'rush') {
      if (G.evtPhase === 'warn') {
        G.flickerEvent = 0.7 + 0.3 * Math.sin(G.time * 21);
        G.flashLevel = 0.6;
      } else {
        G.flickerEvent = 0;
        G.flashLevel = 0.3;
      }
    } else if (ev === 'whisper') {
      if (G.evtPhase === 'warn') {
        if (G.whisperDone) return;
        const src = G.evtData ? G.evtData.srcYaw : G.player.yaw + Math.PI;
        const diff = Math.abs(angNorm(G.player.yaw - src));
        const facing = diff < 1.0 && G.flash;
        if (facing) {
          G.evtPhase = 'pass';
          G.whisperDone = true;
          Audio.play('psst_right', { vol: 0.5, rate: 0.85 });
          showSub('…물러난다', 1800);
          G.glitch = 0.15;
          G.lightBoost = 1;
        } else {
          G.whisperT = (G.whisperT || 0) + dt;
          if (G.whisperT > 3.6) {
            G.whisperT = 0;
            G.whisperDone = true;
            damage(1, '뒤에서 덮쳤다');
            G.glitch = 1.2; G.shake = 0.8;
            Audio.play('scare', { vol: 0.9 });
          }
        }
      }
    }
  }

  function netEvent(ev, ep) {
    const prev = G.evt;
    if (ev && ev !== prev) {
      G.evtData = null;
      if (ev === 'rush') {
        Audio.play('rush', { vol: 0.85 });
        Audio.play('flicker', { vol: 0.5 });
        Audio.loopTo('heartbeat', 0.45);
        showHint('숨을 곳을 찾아 — 사물함에 숨어', 2600);
        showSub('…천장이 죽는다', 2200);
      } else if (ev === 'whisper') {
        const src = angNorm(G.player.yaw + Math.PI + (Math.random() - 0.5) * 0.5);
        G.evtData = { srcYaw: src };
        G.whisperT = 0;
        G.whisperDone = false;
        Audio.play(Math.random() > 0.5 ? 'psst_left' : 'psst_right', { vol: 0.85 });
        Audio.loopTo('heartbeat', 0.3);
        showSub('…쉬잇…', 2000);
        showHint('뒤를 돌아봐 — 손전등을 켜고', 2000);
      } else if (ev === 'anomaly') {
        G.anomalyState = 'active';
        if (G.anomaly) { G.anomaly.active = true; G.anomaly.gaze = 0; }
        showSub('…복도 끝에 누가 서 있다', 2600);
        Audio.loopTo('heartbeat', 0.22);
      } else if (ev === 'chase') {
        Audio.loopTo('siren', 0.36);
        Audio.loopTo('heartbeat', 0.55);
        showHint('뛰어! 뒤를 돌아보지 마', 2600);
        G.glitch = 0.35;
      }
    } else if (!ev && prev) {
      G.flickerEvent = 0;
      G.flashLevel = 1;
      Audio.loopTo('heartbeat', G.chase ? 0.55 : 0);
    }
    G.evt = ev || null;
    G.evtPhase = ep || '';
    if (G.evt === 'rush' && G.evtPhase === 'pass' && G.hidden) showSub('…지나간다', 2000);
  }

  function netStage(n) {
    if (!n || n === G.stageN) return;
    if (G.mode === 'transition') { G.pendingStage = n; return; }
    if (G.mode === 'dead' || G.mode === 'win') {
      // 방장이 다음 층(또는 처음)으로 넘어갔으니 함께 복귀한다
      el('dead').classList.remove('show');
      el('win').classList.remove('show');
      G.hp = 3; G.stamina = 100; G.deathDrop = 0;
      G.mode = 'play';
      Input.setEnabled(true);
    }
    if (G.mode !== 'play') { loadStage(n); return; }
    NS.Squad.fuse = null; NS.Squad.fuseTaken = false;
    G.mode = 'transition';
    G.transition = 0;
    G.pendingStage = n;
    Input.setEnabled(false);
    Audio.loopTo('breath', 0);
    Audio.loopTo('heartbeat', 0);
  }

  function netOpenDoor() {
    if (G.netRole !== 'host') return;
    openDoor();
  }

  function netStageAdvance() {
    if (G.netRole !== 'host') return;
    if (G.mode === 'play' && G.stage.door.open) startTransition();
  }

  function netFusePick() {
    if (G.netRole !== 'host') return;
    const f = NS.Squad.fuse;
    if (f && !f.taken) {
      f.taken = true; NS.Squad.fuseTaken = true; G.hasFuse = true; G.sessionHasFuse = true;
      NS.Squad.say('퓨즈 챙겼어. 문 열 수 있어.', true);
    }
  }

  function netChat(name, text, local) {
    if (!text) return;
    if (name === (NS.NET && NS.NET.myName) && !local) return;  // 내가 보낸 건 이미 표시됨
    pushRadio(name + ': ' + text);
    if (G.netRole === 'host') {
      const cmd = NS.Squad.parse(text);
      if (cmd) NS.Squad.command(cmd);
    }
  }

  function netAiLine(line) {
    if (!line) return;
    pushRadio(line);
    showSub(line, 3000);
  }

  function netToast(text) {
    if (!text) return;
    showSub(text, 2600);
  }

  function netWin() {
    if (G.mode === 'play' || G.mode === 'transition') win();
  }

  function netHostLeft() {
    showSub('방장과 연결이 끊겼다', 6000);
    showHint('방장이 나갔어. 타이틀로 나가서 다시 들어와 줘.', 6000);
    if (G.mode === 'play') {
      G.mode = 'pause';
      Input.setEnabled(false);
      el('pause').classList.add('show');
    }
  }

  let netHudTick = 0;
  function updateNetHud() {
    if (!NS.MP || !NS.MP.started) return;
    if (netHudTick++ % 12 !== 0) return;
    const chip = el('net-chip'), ppl = el('net-people');
    if (!chip) return;
    chip.textContent = G.netRole === 'guest' ? ('참가 · ' + NS.NET.code) : ('방 ' + NS.NET.code);
    chip.className = G.netRole === 'guest' ? 'guest' : 'host';
    const humans = 1 + Object.keys(NS.MP.remote).length;
    const ai = G.netRole === 'host' ? (NS.Squad.count || 0) : (NS.MP.aiM ? NS.MP.aiM.length : 0);
    ppl.textContent = humans + '명' + (ai ? ' · AI ' + ai : '');
  }

  /* ---------------------------------------------------------------- 외부 API */
  NS.Game = {
    boot, startGame, restartGame, retryStage, resume, onPause, onMute,
    loadStage, damage, G,
    netStage, netOpenDoor, netStageAdvance, netFusePick, netChat, netAiLine, netToast, netHostLeft, netEvent,
    netWin, toLobby,
    showSub, showHint, pushRadio,
    debug: {
      stage(n) { loadStage(n); G.mode = 'play'; Input.setEnabled(true); },
      teleport(x, z, yaw) { G.player.x = x; G.player.z = z; if (yaw != null) G.player.yaw = yaw; },
      progress() { return progressOf(G.stage, G.player.x, G.player.z); },
      pointAt(d) { return pointAt(G.stage, d); },
      trigger(type) { G.evt = null; G.evtPhase = 'warn'; startEvent(type); G.evt = type; G.evtPhase = 'warn'; },
      hide(on) { if (on) { const lk = nearestLocker(); if (lk) enterLocker(lk.l); } else exitLocker(); },
      door() { return G.stage.door; },
      creatures() { return G.creatures; },
      hp() { return G.hp; },
      setLook(yaw, pitch) { G.player.yaw = yaw; if (pitch != null) G.player.pitch = pitch; },
      anomaly() { return G.anomaly; },
      openDoor() { openDoor(); },
      monster() { return G.monster; },
      squad() { return NS.Squad.members; },
      squadInfo() { return { count: NS.Squad.count, mode: NS.Squad.mode, fuse: NS.Squad.fuse, taken: NS.Squad.fuseTaken }; },
      auto(v) { G.autoOn = v; el('btn-auto').classList.toggle('on', v); },
      quality() {
        const Q = NS.Quality;
        return Q ? { mode: Q.mode, level: Q.level, autoStart: Q.autoStart, fps: +Q.fps.toFixed(1),
                     params: Q.params, W: Renderer.W, H: Renderer.H, renderer: G.rendererName } : null;
      },
      force2d() {
        if (useFallbackRenderer('debug')) {
          resize();
          if (G.stage) Renderer.setStage(G.stage);
          return G.rendererName;
        }
        return G.rendererName;
      },
      scare(kind) { jumpScare(kind || 'jumpscare', 900); },
      glimpse() { runBeat('pass'); return G.glimpse; },
      beats() { return { beats: G.beats, idx: G.beatIdx }; }
    }
  };

  document.addEventListener('DOMContentLoaded', () => {
    boot();
    if (NS.LB) NS.LB.init();
    const leave = el('btn-leave');
    if (leave) leave.addEventListener('click', (e) => { e.preventDefault(); toLobby(); });
    const tl = el('btn-title-lobby');
    if (tl) tl.addEventListener('click', (e) => { e.preventDefault(); toLobby(); });
    const wl = el('btn-win-lobby');
    if (wl) wl.addEventListener('click', (e) => { e.preventDefault(); toLobby(); });
    el('btn-start').addEventListener('click', (e) => { e.preventDefault(); startGame(); });
    el('btn-retry').addEventListener('click', (e) => { e.preventDefault(); restartGame(); });
    el('btn-again').addEventListener('click', (e) => { e.preventDefault(); restartGame(); });
    el('btn-stage-retry').addEventListener('click', (e) => { e.preventDefault(); retryStage(); });
    el('btn-resume').addEventListener('click', (e) => { e.preventDefault(); resume(); });
    el('btn-pause-restart').addEventListener('click', (e) => { e.preventDefault(); restartGame(); });
    el('btn-pause-title').addEventListener('click', (e) => { e.preventDefault(); el('pause').classList.remove('show'); showTitle(); });
    el('btn-mute2').addEventListener('click', (e) => { e.preventDefault(); onMute(); });

    // 화질 선택 (자동 / 고 / 중 / 저)
    for (const b of document.querySelectorAll('#q-opts .qbtn')) {
      b.addEventListener('pointerdown', (e) => {
        e.stopPropagation(); e.preventDefault();
        if (NS.Quality) { NS.Quality.set(b.dataset.q); syncQualityUI(); }
      });
    }
    // 시점 감도 (느림 / 보통 / 빠름)
    for (const b of document.querySelectorAll('#sens-opts .qbtn')) {
      b.addEventListener('pointerdown', (e) => {
        e.stopPropagation(); e.preventDefault();
        Input.setSens(b.dataset.s); syncQualityUI();
      });
    }
    el('pause').addEventListener('click', (e) => { if (e.target === el('pause')) resume(); });

    // 전체화면
    const fullBtn = el('btn-full');
    if (fullBtn) {
      fullBtn.addEventListener('pointerdown', (e) => { e.stopPropagation(); e.preventDefault(); toggleFull(); });
    }
    document.addEventListener('fullscreenchange', syncFullBtn);
    document.addEventListener('webkitfullscreenchange', syncFullBtn);
    document.addEventListener('fullscreenerror', fsTip);
    document.addEventListener('webkitfullscreenerror', fsTip);

    // 무전
    el('btn-radio').addEventListener('pointerdown', (e) => {
      e.stopPropagation(); e.preventDefault();
      toggleRadio();
    });
    el('radio-close').addEventListener('pointerdown', (e) => {
      e.stopPropagation(); e.preventDefault();
      el('radio').classList.remove('show');
      el('btn-radio').classList.remove('on');
    });
    for (const b of document.querySelectorAll('#radio .qc')) {
      b.addEventListener('pointerdown', (e) => {
        e.stopPropagation(); e.preventDefault();
        if (NS.MP && NS.MP.started) sendRadioText((b.textContent || '').trim());
        else NS.Squad.command(b.dataset.cmd);
      });
    }
    el('radio-send').addEventListener('pointerdown', (e) => {
      e.stopPropagation(); e.preventDefault();
      sendRadio();
    });
    el('radio-input').addEventListener('keydown', (e) => {
      if (e.key === 'Enter') { e.preventDefault(); sendRadio(); }
      e.stopPropagation();
    });

    // AI 자동
    el('btn-auto').addEventListener('pointerdown', (e) => {
      e.stopPropagation(); e.preventDefault();
      G.autoOn = !G.autoOn;
      el('btn-auto').classList.toggle('on', G.autoOn);
      showSub(G.autoOn ? 'AI 자동 플레이 — 조작을 맡겼다' : '수동 조작', 2200);
      if (G.autoOn) { el('radio').classList.remove('show'); }
    });

    // 타이틀 인원 선택
    for (const c of document.querySelectorAll('#opt-count .cnt')) {
      c.addEventListener('pointerdown', (e) => {
        e.stopPropagation(); e.preventDefault();
        for (const o of document.querySelectorAll('#opt-count .cnt')) o.classList.remove('on');
        c.classList.add('on');
      });
    }
    el('opt-auto').addEventListener('pointerdown', (e) => {
      e.stopPropagation(); e.preventDefault();
      const on = el('opt-auto').classList.toggle('on');
      G.autoOn = on;
    });
  });
})(window.NS);
