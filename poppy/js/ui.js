/* 플레이타임 : 블루 핸드 — UI · 조작 · 로비 · 연출 */
(function () {
  const PT = (window.PT = window.PT || {});
  const U = PT.U, A = PT.Audio, Art = PT.Art;
  const UI = (PT.UI = {});
  const $ = U.byId;

  let started = false, sens = 1, bright = 1, touch = false;
  let last = 0, running = false;
  let tapeTimer = null, tapeLines = [], tapeIdx = 0, tapeDone = null, tapeColor = null;
  let jumpTimer = null;
  const state = { mode: 'solo', ai: 3, diff: 'normal', quality: 'auto', touchSize: 'auto', sound: true };

  /* ================= 부트 ================= */
  UI.boot = function () {
    touch = U.isTouch();
    if (touch) document.body.classList.add('touch');
    A.init();
    // 렌더러 선택
    const canvas = $('view');
    let ok = false;
    const force2d = /(\?|&)gfx=2d/.test(location.search);
    if (window.THREE && !force2d) {
      try { ok = PT.GL3D.init(canvas); } catch (e) { ok = false; }
    }
    if (!ok) {
      canvas.style.display = 'block';
      PT.RC2D.init(canvas);
      PT.Renderer = PT.RC2D;
      state.quality = '2d';
    } else {
      PT.Renderer = PT.GL3D;
      PT.GL3D.setQuality('auto');
    }
    PT.Renderer.resize();
    PT.Game.boot();
    PT.Renderer.build(PT.World);
    PT.Renderer.resize();
    bindAll();
    const status = ok ? ('입체 3D · THREE.JS' + (touch ? ' · 터치 모드' : '')) : '2D 탑다운 모드 (이 화면은 WebGL 미지원)';
    const st = $('lobby-status');
    if (st) st.textContent = status;
    const seg = $('seg-quality');
    if (!ok && seg) seg.parentElement.classList.add('hidden');
    setTimeout(() => { U.show($('boot'), false); }, 420);
    // 로비 미리보기 렌더
    loop(performance.now());
  };

  /* ================= 바인딩 ================= */
  function bindAll() {
    // 모드 탭
    U.$$('.mtab').forEach((b) => {
      U.on(b, 'click', () => {
        A.init(); A.uiClick();
        state.mode = b.getAttribute('data-mode');
        U.$$('.mtab').forEach((x) => x.classList.toggle('active', x === b));
        U.show($('row-room'), state.mode !== 'solo');
        if (state.mode === 'join') {
          const p = new URLSearchParams(location.search);
          if ($('room-code') && !$('room-code').value) $('room-code').value = (p.get('room') || '').toUpperCase();
        }
        $('btn-start').textContent = state.mode === 'solo' ? '시작하기 ▶' : state.mode === 'host' ? '방 만들고 시작 ▶' : '방 들어가기 ▶';
      });
    });
    U.$$('#seg-ai button').forEach((b) => U.on(b, 'click', () => {
      state.ai = +b.getAttribute('data-n');
      U.$$('#seg-ai button').forEach((x) => x.classList.toggle('on', x === b));
    }));
    U.$$('#seg-diff button').forEach((b) => U.on(b, 'click', () => {
      state.diff = b.getAttribute('data-d');
      U.$$('#seg-diff button').forEach((x) => x.classList.toggle('on', x === b));
    }));
    U.$$('#seg-quality button').forEach((b) => U.on(b, 'click', () => {
      state.quality = b.getAttribute('data-q');
      U.$$('#seg-quality button').forEach((x) => x.classList.toggle('on', x === b));
      if (PT.Renderer && PT.Renderer.setQuality) PT.Renderer.setQuality(state.quality);
    }));
    U.on($('btn-help'), 'click', () => { U.show($('help')); $('help').classList.toggle('hidden'); });
    U.on($('btn-start'), 'click', startGame);
    U.on($('room-code'), 'keydown', (e) => { if (e.key === 'Enter') startGame(); });
    U.on($('btn-room-go'), 'click', startGame);
    U.on($('btn-invite-close'), 'click', () => U.show($('invite-modal'), false));
    U.on($('btn-copy-link'), 'click', copyInvite);
    U.on($('btn-pause'), 'click', () => PT.Game.togglePause());
    U.on($('btn-resume'), 'click', () => PT.Game.togglePause(false));
    U.on($('btn-restart'), 'click', () => { PT.Game.togglePause(false); startGame(); });
    U.on($('btn-to-lobby'), 'click', toLobby);
    U.on($('btn-result-lobby'), 'click', toLobby);
    U.on($('btn-end-lobby'), 'click', toLobby);
    U.on($('btn-retry'), 'click', () => { PT.Game.respawn(); });
    U.on($('btn-end-again'), 'click', () => { U.show($('ending'), false); startGame(); });
    U.on($('btn-chat'), 'click', toggleChat);
    U.on($('chat-close'), 'click', toggleChat);
    U.on($('chat-send'), 'click', sendChat);
    U.on($('chat-input'), 'keydown', (e) => { if (e.key === 'Enter') sendChat(); });
    U.on($('btn-sound'), 'click', toggleSound);
    U.on($('btn-quality'), 'click', cycleQuality);
    U.on($('set-quality'), 'click', cycleQuality);
    U.on($('set-sound'), 'click', toggleSound);
    U.on($('btn-full'), 'click', goFullscreen);
    U.on($('obj-close'), 'click', () => U.show($('objectives'), false));
    U.on($('tape-skip'), 'click', skipTape);
    U.on($('keypad-close'), 'click', () => PT.Game.closeKeypad());
    U.$$('.kp-grid button').forEach((b) => U.on(b, 'click', () => PT.Game.inputCode(b.getAttribute('data-color'))));
    U.$$('#seg-touch button').forEach((b) => U.on(b, 'click', () => {
      state.touchSize = b.getAttribute('data-t');
      document.body.classList.remove('bigbtn', 'smallbtn');
      if (state.touchSize === 'big') document.body.classList.add('bigbtn');
      if (state.touchSize === 'small') document.body.classList.add('smallbtn');
      U.$$('#seg-touch button').forEach((x) => x.classList.toggle('on', x === b));
    }));
    // 설정 슬라이더
    const sSens = $('set-sens'), sB = $('set-bright');
    if (sSens) {
      sSens.value = sens;
      U.on(sSens, 'input', () => { sens = +sSens.value; $('val-sens').textContent = sens.toFixed(2); });
    }
    if (sB) {
      sB.value = 1;
      U.on(sB, 'input', () => {
        bright = +sB.value;
        $('val-bright').textContent = bright.toFixed(2);
        if (PT.Renderer && PT.Renderer.setBrightness) PT.Renderer.setBrightness(bright);
      });
    }
    // 키보드
    U.on(window, 'keydown', (e) => {
      if (e.target && /^(INPUT|TEXTAREA)$/.test(e.target.tagName)) return;
      if (e.key === 'Escape') {
        if (PT.G && PT.G.keypadOpen) { PT.Game.closeKeypad(); return; }
        if (PT.G && PT.G.tapeOpen) { skipTape(); return; }
      }
      PT.Game.onKey(e, true);
      if (['tab', ' '].indexOf((e.key || '').toLowerCase()) >= 0) e.preventDefault();
    });
    U.on(window, 'keyup', (e) => PT.Game.onKey(e, false));
    // 마우스 · 포인터락
    const cv = $('view');
    U.on(cv, 'mousedown', (e) => {
      if (!started) return;
      if (!document.pointerLockElement && !touch) { requestLock(cv); return; }
      PT.Game.onMouse(e.button, true);
    });
    U.on(window, 'mouseup', (e) => { if (started) PT.Game.onMouse(e.button, false); });
    U.on(window, 'mousemove', (e) => {
      if (document.pointerLockElement) PT.Game.onLook(e.movementX, e.movementY, sens);
    });
    U.on(cv, 'contextmenu', (e) => e.preventDefault());
    U.on(document, 'pointerlockchange', () => {
      if (!document.pointerLockElement && started && !PT.G.paused && !PT.G.over && !touch) {
        // 자동 일시정지하지 않고 안내만
      }
    });
    // 터치 조작
    bindTouch();
    // 창 크기
    U.on(window, 'resize', () => { if (PT.Renderer) PT.Renderer.resize(); });
    U.on(window, 'orientationchange', () => { setTimeout(() => { if (PT.Renderer) PT.Renderer.resize(); }, 260); });
    // 일시정지 상태에서 탭 복귀
    U.on(document, 'visibilitychange', () => {
      if (document.hidden && started && !PT.G.over) PT.Game.togglePause(true);
    });
  }

  function requestLock(cv) {
    if (touch) return;
    try { cv.requestPointerLock && cv.requestPointerLock(); } catch (e) {}
  }

  /* ================= 터치 조작 (플로팅 조이스틱 + 시점) ================= */
  function bindTouch() {
    const app = $('app');
    let joyId = null, lookId = null, joyStart = { x: 0, y: 0 }, lookLast = { x: 0, y: 0 };
    const joy = $('joy'), knob = $('joy-knob');
    let runToggle = false;

    function hideJoy() {
      joyId = null;
      U.show(joy, false);
      PT.Game.setMove(0, 0);
    }

    U.on(app, 'pointerdown', (e) => {
      if (!started || PT.G.paused || PT.G.over) return;
      if (e.target.closest('button, input, .overlay, #chat-drawer, #objectives, #dialogue')) return;
      if (e.pointerType === 'mouse' && !touch) return;
      const w = window.innerWidth;
      if (e.clientX < w * 0.54 && joyId === null) {
        joyId = e.pointerId;
        joyStart = { x: e.clientX, y: e.clientY };
        joy.style.left = e.clientX + 'px';
        joy.style.top = e.clientY + 'px';
        U.show(joy, true);
        knob.style.transform = 'translate(0,0)';
        if (!document.body.classList.contains('played')) document.body.classList.add('played');
        e.preventDefault();
      } else if (lookId === null && !e.target.closest('#joy-zone')) {
        lookId = e.pointerId;
        lookLast = { x: e.clientX, y: e.clientY };
      }
    }, { passive: false });

    U.on(app, 'pointermove', (e) => {
      if (e.pointerId === joyId) {
        let dx = e.clientX - joyStart.x, dy = e.clientY - joyStart.y;
        const max = 54;
        const d = Math.hypot(dx, dy);
        if (d > max) { dx = (dx / d) * max; dy = (dy / d) * max; }
        knob.style.transform = 'translate(' + dx + 'px,' + dy + 'px)';
        const nx = dx / max, ny = dy / max;
        const dz = -ny;
        const len = Math.hypot(nx, dz);
        PT.Game.setMove(len > 0.12 ? nx / Math.max(1, len) : 0, len > 0.12 ? dz / Math.max(1, len) : 0);
        if (len > 0.72 && !runToggle) { PT.Game.setRun(true); } else if (len < 0.72) PT.Game.setRun(runToggle);
      } else if (e.pointerId === lookId) {
        const dx = e.clientX - lookLast.x, dy = e.clientY - lookLast.y;
        lookLast = { x: e.clientX, y: e.clientY };
        PT.Game.onLook(dx * 1.15, dy * 1.15, sens);
      }
    });

    function up(e) {
      if (e.pointerId === joyId) hideJoy();
      if (e.pointerId === lookId) lookId = null;
    }
    U.on(app, 'pointerup', up);
    U.on(app, 'pointercancel', up);
    U.on(window, 'blur', () => { hideJoy(); lookId = null; });

    // 버튼
    const bindHold = (el, down, up) => {
      if (!el) return;
      U.on(el, 'pointerdown', (e) => { e.preventDefault(); e.stopPropagation(); el.classList.add('held'); down(); });
      const end = (e) => { el.classList.remove('held'); up && up(); };
      U.on(el, 'pointerup', end);
      U.on(el, 'pointercancel', end);
      U.on(el, 'pointerleave', end);
    };
    bindHold($('btn-hand-l'), () => PT.Game.shoot('L'), () => PT.Game.releaseSoft('L'));
    bindHold($('btn-hand-r'), () => PT.Game.shoot('R'), () => PT.Game.releaseSoft('R'));
    U.on($('btn-use'), 'pointerdown', (e) => { e.preventDefault(); e.stopPropagation(); PT.Game.interact(); });
    U.on($('btn-run'), 'pointerdown', (e) => {
      e.preventDefault(); e.stopPropagation();
      runToggle = !runToggle;
      $('btn-run').classList.toggle('on', runToggle);
      PT.Game.setRun(runToggle);
    });
    U.on($('btn-light'), 'pointerdown', (e) => { e.preventDefault(); e.stopPropagation(); PT.Game.toggleFlashlight(); });
  }

  /* ================= 시작 / 로비 ================= */
  function startGame() {
    A.init(); A.uiClick(); A.resume();
    const cfg = { aiCount: state.ai, difficulty: state.diff, mode: state.mode, quality: state.quality };
    if (state.mode === 'join') {
      const code = ($('room-code').value || '').trim().toUpperCase();
      if (code.length < 3) { $('room-note').textContent = '방 코드를 확인해 주세요.'; return; }
      cfg.room = code;
    }
    if (state.mode === 'host') { cfg.room = randomCode(); }
    U.show($('lobby'), false);
    U.show($('hud'), true);
    U.show($('result'), false);
    U.show($('ending'), false);
    U.show($('pause'), false);
    $('jumpscare').classList.add('hidden');
    started = true;
    if (PT.Renderer && PT.Renderer.setQuality) PT.Renderer.setQuality(state.quality);
    if (PT.Net) PT.Net.start(cfg);
    PT.Game.start(cfg);
    if (!touch) setTimeout(() => requestLock($('view')), 200);
    if (state.mode === 'host' && PT.Net && PT.Net.isHost) showInvite(cfg.room);
  }
  function randomCode() {
    const s = 'ABCDEFGHJKLMNPQRSTUVWXYZ23456789';
    let r = '';
    for (let i = 0; i < 4; i++) r += s[Math.floor(Math.random() * s.length)];
    return r;
  }
  function toLobby() {
    started = false;
    PT.Game.running = false;
    if (PT.Net) PT.Net.stop();
    U.show($('hud'), false);
    U.show($('pause'), false);
    U.show($('result'), false);
    U.show($('ending'), false);
    U.show($('lobby'), true);
    $('jumpscare').classList.add('hidden');
    if (document.exitPointerLock) document.exitPointerLock();
    if (PT.GL3D && PT.GL3D.ready) {
      // 재시작을 위해 상태만 초기화
    }
    PT.Game.boot();
    if (PT.Renderer) PT.Renderer.build(PT.World);
    A.init();
  }

  function showInvite(code) {
    const url = location.origin + location.pathname + '?room=' + code;
    $('invite-link').value = url;
    $('invite-note').textContent = '방 코드 ' + code + ' — 이 링크를 보내면 같은 방으로 들어옵니다.';
    U.show($('invite-modal'), true);
  }
  function copyInvite() {
    const el = $('invite-link');
    el.select();
    try { document.execCommand('copy'); $('invite-note').textContent = '복사했어요!'; } catch (e) {}
  }

  /* ================= HUD ================= */
  UI.onStart = function () {
    U.show($('hud'), true);
    U.show($('lobby'), false);
    U.show($('msg'), true);
    buildObjectiveList();
    UI.setRoom('리셉션');
    UI.tick(PT.G, 0);
  };

  UI.onStep = function (n, text) {
    const el = $('obj-text');
    if (el) el.textContent = text;
    const chip = $('chip-step');
    if (chip) chip.querySelector('b').textContent = Math.min(20, n) + '/20';
    A.objective();
    updateObjectiveList(n);
  };

  let msgTimer = null;
  UI.showMsg = function (text, dur) {
    const el = $('msg');
    if (!el) return;
    el.textContent = text;
    el.classList.add('on');
    clearTimeout(msgTimer);
    msgTimer = setTimeout(() => el.classList.remove('on'), Math.max(1200, (dur || 3) * 1000));
  };

  UI.prompt = function (label, node) {
    const el = $('prompt');
    if (!el) return;
    if (!label) { el.classList.add('hidden'); return; }
    el.classList.remove('hidden');
    $('prompt-text').textContent = label;
    $('prompt-key').textContent = touch ? 'F' : 'F';
  };

  UI.showProgress = function (p, label) {
    const el = $('progress');
    if (!el) return;
    if (!p || p <= 0.01) { el.classList.add('hidden'); return; }
    el.classList.remove('hidden');
    const c = 2 * Math.PI * 18;
    $('prog-circle').style.strokeDasharray = c;
    $('prog-circle').style.strokeDashoffset = c * (1 - p);
    $('prog-label').textContent = label || '당기는 중';
  };

  UI.flashWire = function () {
    const d = $('fx-flash');
    if (d) { d.style.opacity = '0.12'; setTimeout(() => { d.style.opacity = '0'; }, 90); }
  };

  UI.blackout = function () {
    const b = $('fx-black');
    if (b) {
      b.style.opacity = '1';
      setTimeout(() => { b.style.opacity = '0.0'; }, 260);
    }
    const f = $('fx-flash');
    if (f) { f.style.opacity = '0.9'; setTimeout(() => { f.style.opacity = '0'; }, 160); }
  };

  UI.powerRestored = function () {
    const f = $('fx-flash');
    if (f) { f.style.opacity = '0.5'; setTimeout(() => { f.style.opacity = '0'; }, 220); }
  };

  UI.setRoom = function (name) {
    const el = $('room-name');
    if (el) el.textContent = name;
  };

  UI.equipHand = function (side) {
    const el = side === 'L' ? $('hand-l') : $('hand-r');
    if (el) el.classList.add('on');
  };

  UI.leverPulled = function (i) {
    const f = $('fx-flash');
    if (f) { f.style.opacity = '0.08'; setTimeout(() => { f.style.opacity = '0'; }, 70); }
  };

  UI.shake = function (amt) {
    const el = $('app');
    if (!el || !el.animate) return;
    const s = amt || 0.5;
    el.animate([
      { transform: 'translate(' + (s * 6) + 'px,' + (-s * 4) + 'px)' },
      { transform: 'translate(' + (-s * 5) + 'px,' + (s * 5) + 'px)' },
      { transform: 'translate(' + (s * 4) + 'px,' + (s * 3) + 'px)' },
      { transform: 'translate(' + (-s * 3) + 'px,' + (-s * 2) + 'px)' },
      { transform: 'translate(0,0)' },
    ], { duration: 420, easing: 'ease-out' });
  };

  UI.peekScene = function () {
    const js = $('jumpscare');
    if (!js) return;
    js.classList.remove('hidden');
    js.classList.add('peek');
    $('js-img').style.opacity = '0.5';
    $('js-img').style.filter = 'brightness(0.35) contrast(1.3)';
    const txt = js.querySelector('.js-text');
    if (txt) txt.textContent = '';
    setTimeout(() => {
      js.classList.add('hidden');
      js.classList.remove('peek');
      $('js-img').style.opacity = '';
      $('js-img').style.filter = '';
      if (txt) txt.textContent = 'HUGGY FOUND YOU';
    }, 760);
  };

  UI.showJumpscare = function () {
    const js = $('jumpscare');
    if (!js) return;
    js.classList.remove('hidden');
    const txt = js.querySelector('.js-text');
    if (txt) txt.textContent = 'HUGGY FOUND YOU';
    clearTimeout(jumpTimer);
    jumpTimer = setTimeout(() => js.classList.add('hidden'), 1700);
  };

  /* ================= 결과 · 엔딩 ================= */
  UI.showResult = function (win, why) {
    setTimeout(() => {
      const G = PT.G;
      $('res-tag').textContent = win ? 'CHAPTER 1 CLEAR' : 'YOU DIED';
      $('res-title').textContent = win ? '챕터 1 클리어' : '허기에게 붙잡혔다';
      $('res-desc').textContent = win ? '포피의 케이스가 열렸다.' : '허기의 팔이 어깨를 감쌌다. …숨이 막힌다.';
      $('res-step').textContent = Math.min(20, G.step) + '/20';
      $('res-time').textContent = U.fmtTime(U.now() - G.startTime);
      $('res-caught').textContent = G.allies.filter((a) => a.state === 'down').length + '명';
      $('res-tries').textContent = (G.deaths + 1) + '회';
      U.show($('result'), true);
    }, 1600);
  };
  UI.hideResult = function () { U.show($('result'), false); U.show($('ending'), false); };
  UI.onRespawn = function () {
    U.show($('result'), false);
    U.show($('pause'), false);
    U.show($('hud'), true);
    PT.G.over = false;
    PT.G.paused = false;
    if (!touch) requestLock($('view'));
  };

  UI.showEnding = function () {
    const G = PT.G;
    setTimeout(() => {
      $('end-stats').innerHTML =
        '<span>총 시간 ' + U.fmtTime(U.now() - G.startTime) + '</span>' +
        '<span>재도전 ' + G.deaths + '회</span>' +
        '<span>동료 ' + (G.allies.length - G.allies.filter((a) => a.state === 'down').length) + '/' + G.allies.length + ' 생존</span>' +
        '<span>VHS ' + Object.keys(G.tapesWatched).length + '/5</span>';
      U.show($('ending'), true);
      U.show($('hud'), false);
    }, 1200);
  };
  UI.ending = function () {
    A.ending();
    const f = $('fx-black');
    if (f) { f.style.opacity = '0.55'; setTimeout(() => { f.style.opacity = '0'; }, 1400); }
  };

  /* ================= 대사 ================= */
  UI.dialogue = function (text) {
    const el = $('dialogue');
    if (!el) return;
    if (!text) { U.show(el, false); return; }
    U.show(el, true);
    $('dlg-who').textContent = '포피';
    $('dlg-text').textContent = text;
  };

  UI.allyChat = function (name, text) {
    const log = $('chat-log');
    if (!log) return;
    const div = document.createElement('div');
    div.innerHTML = '<span class="who">' + name + '</span> ' + text;
    log.appendChild(div);
    log.scrollTop = log.scrollHeight;
    while (log.children.length > 60) log.removeChild(log.firstChild);
  };

  /* ================= VHS 재생 ================= */
  UI.playTape = function (color, lines, done) {
    tapeColor = color;
    tapeLines = lines || [];
    tapeIdx = 0;
    tapeDone = done;
    U.show($('tape'), true);
    $('tape-label').textContent = 'PLAYTIME VHS · ' + (TAPE_NAMES[color] || '') + ' · SP';
    drawTape(0);
    tapeTick();
  };
  const TAPE_NAMES = { green: 'GREEN', blue: 'BLUE', yellow: 'YELLOW', pink: 'PINK', gray: 'GRAY' };

  function tapeTick() {
    clearTimeout(tapeTimer);
    const line = tapeLines[tapeIdx];
    if (!line) { endTape(); return; }
    $('tape-text').textContent = line.t;
    $('tape-sec').textContent = String(tapeIdx + 1);
    tapeTimer = setTimeout(() => {
      tapeIdx++;
      if (tapeIdx >= tapeLines.length) { endTape(); }
      else tapeTick();
    }, (line.d || 2.4) * 1000);
  }
  function endTape() {
    clearTimeout(tapeTimer);
    U.show($('tape'), false);
    tapeLines = []; tapeIdx = 0;
    const cb = tapeDone; tapeDone = null;
    if (cb) cb();
  }
  function skipTape() {
    if ($('tape').classList.contains('hidden')) return;
    endTape();
  }

  function drawTape(t) {
    const c = $('tape-screen');
    if (!c) return;
    const ctx = c.getContext('2d');
    const w = c.width, h = c.height;
    const bg = { green: '#0f2a1c', blue: '#0d1c34', yellow: '#2a230c', pink: '#2a1020', gray: '#16181c' };
    ctx.fillStyle = bg[tapeColor] || '#101216';
    ctx.fillRect(0, 0, w, h);
    // 장면
    ctx.save();
    if (tapeColor === 'green') {
      ctx.fillStyle = '#ffd94a'; ctx.font = '900 54px "Black Han Sans",sans-serif'; ctx.textAlign = 'center';
      ctx.fillText('PLAYTIME CO.', w / 2, 110);
      ctx.fillStyle = 'rgba(255,255,255,0.8)'; ctx.font = '700 20px Pretendard,sans-serif';
      ctx.fillText('A TOY FOR EVERY CHILD', w / 2, 148);
      Art.drawHuggyHead(ctx, w / 2, 265, 62);
    } else if (tapeColor === 'blue') {
      ctx.fillStyle = 'rgba(180,230,255,0.9)'; ctx.font = '700 26px Pretendard,sans-serif'; ctx.textAlign = 'center';
      ctx.fillText('GRAB PACK · SAFETY TRAINING', w / 2, 60);
      // 두 손 도해
      for (let i = 0; i < 2; i++) {
        const hx = w / 2 + (i ? 120 : -120), hy = 230;
        ctx.save(); ctx.translate(hx, hy);
        ctx.fillStyle = i ? '#d1333f' : '#2f74d8';
        U.roundRect(ctx, -40, -26, 80, 84, 14); ctx.fill();
        for (let f = 0; f < 4; f++) {
          ctx.save(); ctx.rotate((f - 1.5) * 0.16);
          U.roundRect(ctx, -36 + f * 19, -84, 16, 64, 8); ctx.fill(); ctx.restore();
        }
        ctx.restore();
        // 케이블
        ctx.strokeStyle = i ? 'rgba(255,120,140,0.7)' : 'rgba(120,170,255,0.7)';
        ctx.lineWidth = 3;
        ctx.beginPath();
        ctx.moveTo(hx, hy + 60);
        ctx.quadraticCurveTo(w / 2, 330, w / 2 + (i ? 30 : -30), 350);
        ctx.stroke();
      }
      ctx.fillStyle = 'rgba(200,240,255,0.8)'; ctx.font = '600 17px Pretendard,sans-serif'; ctx.textAlign = 'center';
      ctx.fillText('L = BLUE · R = RED · HOLD TO PULL', w / 2, 375);
    } else if (tapeColor === 'yellow') {
      ctx.fillStyle = 'rgba(255,220,150,0.85)'; ctx.font = '700 24px Pretendard,sans-serif'; ctx.textAlign = 'center';
      ctx.fillText('WAREHOUSE · CRANE PROCEDURE', w / 2, 56);
      ctx.strokeStyle = 'rgba(255,220,150,0.5)'; ctx.lineWidth = 3;
      for (let i = 0; i < 4; i++) {
        ctx.strokeRect(120 + (i % 2) * 200, 110 + Math.floor(i / 2) * 110, 160, 90);
        ctx.fillStyle = i < 3 ? 'rgba(120,200,255,0.35)' : 'rgba(255,90,90,0.35)';
        ctx.fillRect(140 + (i % 2) * 200, 130 + Math.floor(i / 2) * 110, 120, 50);
      }
      ctx.fillStyle = 'rgba(255,255,255,0.7)'; ctx.font = '600 16px Pretendard,sans-serif'; ctx.textAlign = 'center';
      ctx.fillText('4 FUSES REQUIRED', w / 2, 360);
    } else if (tapeColor === 'pink') {
      ctx.fillStyle = 'rgba(255,190,220,0.85)'; ctx.font = '700 24px Pretendard,sans-serif'; ctx.textAlign = 'center';
      ctx.fillText('MAKE-A-FRIEND · LINE 02', w / 2, 56);
      ctx.fillStyle = 'rgba(255,220,120,0.9)';
      for (let i = 0; i < 3; i++) {
        ctx.beginPath(); ctx.ellipse(w / 2, 200, 60 - i * 12, 50 - i * 10, 0, 0, 6.2832); ctx.fill();
        ctx.fillStyle = 'rgba(30,30,40,0.9)';
        ctx.fillRect(w / 2 - 45, 170 + i * 26, 90, 8);
        ctx.fillStyle = 'rgba(255,220,120,0.9)';
      }
      ctx.fillStyle = 'rgba(255,255,255,0.75)'; ctx.font = '600 16px Pretendard,sans-serif'; ctx.textAlign = 'center';
      ctx.fillText('PULL 3 LEVERS · PLACE ON SCANNER', w / 2, 360);
    } else {
      // gray — 연구 기록: 어두운 방 + 실루엣
      ctx.fillStyle = 'rgba(160,200,255,0.10)';
      ctx.fillRect(0, 0, w, h);
      ctx.fillStyle = 'rgba(0,0,0,0.55)';
      ctx.fillRect(120, 60, w - 240, h - 140);
      ctx.fillStyle = 'rgba(180,220,255,0.35)';
      ctx.font = '600 15px "JetBrains Mono",monospace'; ctx.textAlign = 'left';
      for (let i = 0; i < 8; i++) ctx.fillText('EXP:1006 // ' + (i * 7 + 11) + ' // OBSERVED', 140, 100 + i * 26);
      Art.drawHuggyHead(ctx, w - 190, 250, 46);
    }
    ctx.restore();
    // 정적 · 스캔라인
    const img = ctx.getImageData(0, 0, w, h);
    const d = img.data;
    for (let i = 0; i < d.length; i += 4) {
      if (Math.random() < 0.18) {
        const n = (Math.random() - 0.5) * 60;
        d[i] += n; d[i + 1] += n; d[i + 2] += n;
      }
    }
    ctx.putImageData(img, 0, 0);
    ctx.fillStyle = 'rgba(0,0,0,0.18)';
    for (let y = 0; y < h; y += 3) ctx.fillRect(0, y, w, 1);
    // 롤링 밴드
    const bandY = (t * 120) % (h + 80) - 40;
    const grad = ctx.createLinearGradient(0, bandY, 0, bandY + 40);
    grad.addColorStop(0, 'rgba(255,255,255,0)');
    grad.addColorStop(0.5, 'rgba(255,255,255,0.10)');
    grad.addColorStop(1, 'rgba(255,255,255,0)');
    ctx.fillStyle = grad;
    ctx.fillRect(0, bandY, w, 40);
    // 시간 표시
    ctx.fillStyle = 'rgba(230,240,255,0.75)';
    ctx.font = '600 14px "JetBrains Mono",monospace';
    ctx.fillText('▶ PLAY', 20, h - 18);
    ctx.fillText('SP  00:0' + Math.min(9, tapeIdx) + ':12', w - 130, h - 18);
  }

  // 테이프 애니메이션 루프
  let tapeAnimT = 0;
  function tapeAnim() {
    if ($('tape') && !$('tape').classList.contains('hidden')) {
      tapeAnimT += 0.05;
      drawTape(tapeAnimT);
    }
    requestAnimationFrame(tapeAnim);
  }

  /* ================= 키패드 ================= */
  UI.openKeypad = function () {
    U.show($('keypad'), true);
    $('kp-status').textContent = '대기 중';
    U.$$('#kp-dots i').forEach((d) => { d.className = ''; });
    U.$$('.kp-grid button').forEach((b) => b.classList.remove('done'));
    if (document.exitPointerLock) document.exitPointerLock();
  };
  UI.closeKeypad = function () { U.show($('keypad'), false); };
  UI.codeProgress = function (list) {
    const cls = { green: 'g', pink: 'p', yellow: 'y', red: 'r' };
    U.$$('#kp-dots i').forEach((d, i) => { d.className = list[i] ? cls[list[i]] : ''; });
    U.$$('.kp-grid button').forEach((b) => {
      if (list.indexOf(b.getAttribute('data-color')) >= 0) b.classList.add('done');
    });
    $('kp-status').textContent = list.length + '/4 입력';
  };

  /* ================= 무전 · 설정 ================= */
  function toggleChat() {
    const d = $('chat-drawer');
    U.show(d);
    d.classList.toggle('hidden');
    if (!d.classList.contains('hidden')) $('chat-input').focus();
  }
  function sendChat() {
    const inp = $('chat-input');
    const t = (inp.value || '').trim();
    if (!t) return;
    UI.allyChat('나', t);
    inp.value = '';
    if (PT.Net) PT.Net.chat(t);
    PT.Game.onPlayerChat(t);
  }
  function toggleSound() {
    state.sound = !state.sound;
    A.setMuted(!state.sound);
    const label = state.sound ? '🔊 켜짐' : '🔇 꺼짐';
    $('btn-sound').textContent = state.sound ? '🔊' : '🔇';
    if ($('set-sound')) $('set-sound').textContent = label;
  }
  function cycleQuality() {
    const order = ['auto', 'high', 'low'];
    const i = (order.indexOf(state.quality) + 1) % order.length;
    state.quality = order[i];
    if (PT.Renderer && PT.Renderer.setQuality) PT.Renderer.setQuality(state.quality);
    const label = { auto: '자동', high: '높음', low: '낮음' }[state.quality];
    if ($('btn-quality')) $('btn-quality').textContent = label;
    if ($('set-quality')) $('set-quality').textContent = label;
    U.$$('#seg-quality button').forEach((b) => b.classList.toggle('on', b.getAttribute('data-q') === state.quality));
  }
  function goFullscreen() {
    const el = document.documentElement;
    if (!document.fullscreenElement) {
      (el.requestFullscreen || el.webkitRequestFullscreen || function () {}).call(el);
      if (screen.orientation && screen.orientation.lock) { try { screen.orientation.lock('landscape'); } catch (e) {} }
    } else {
      (document.exitFullscreen || document.webkitExitFullscreen || function () {}).call(document);
    }
  }

  /* ================= 목표 목록 ================= */
  function buildObjectiveList() {
    const ol = $('obj-list');
    if (!ol) return;
    ol.innerHTML = '';
    PT.Game.STEPS.forEach((s, i) => {
      if (i === 0) return;
      const li = document.createElement('li');
      li.textContent = s.text;
      li.setAttribute('data-i', i);
      ol.appendChild(li);
    });
    updateObjectiveList(PT.G.step);
  }
  function updateObjectiveList(step) {
    const ol = $('obj-list');
    if (!ol) return;
    Array.prototype.forEach.call(ol.children, (li) => {
      const i = +li.getAttribute('data-i');
      li.classList.toggle('on', i === step);
      li.classList.toggle('done', i < step);
    });
  }
  UI.toggleMap = function () {
    if (!started) return;
    const el = $('objectives');
    U.show(el);
    el.classList.toggle('hidden');
  };

  /* ================= 프레임 틱 ================= */
  UI.tick = function (G, dt) {
    // 스태미나
    const sf = $('stam-fill');
    if (sf) { sf.style.width = (G.stamina * 100) + '%'; sf.style.filter = G.exhausted ? 'grayscale(0.6)' : ''; }
    // 손
    const hl = $('hand-l'), hr = $('hand-r');
    if (hl) hl.classList.toggle('on', G.hasBlue);
    if (hr) hr.classList.toggle('on', G.hasRed);
    // 동료
    const alive = (G.allies || []).filter((a) => a.state !== 'down').length;
    const chip = $('chip-survivors');
    if (chip) chip.querySelector('b').textContent = (alive + 1) + '/' + ((G.allies || []).length + 1);
    // 목표 거리 · 화살표
    const tgt = G.objectiveTarget && G.objectiveTarget();
    const distEl = $('obj-dist');
    const arrow = $('obj-arrow');
    if (tgt && G.player) {
      const d = U.dist2(G.player.x, G.player.z, tgt.x, tgt.z);
      if (distEl) distEl.textContent = d > 1.5 ? Math.round(d) + 'm' : '바로 앞';
      if (arrow) {
        const ang = Math.atan2(tgt.x - G.player.x, tgt.z - G.player.z);
        let rel = ang - (G.player.yaw + Math.PI);
        while (rel > Math.PI) rel -= Math.PI * 2;
        while (rel < -Math.PI) rel += Math.PI * 2;
        arrow.style.transform = 'rotate(' + (-rel * 180 / Math.PI).toFixed(0) + 'deg)';
      }
    } else if (distEl) distEl.textContent = '';
    // 위험 · 환기구 연출
    const dg = $('fx-danger');
    if (dg) dg.style.opacity = String(U.clamp(G.danger * 0.8, 0, 0.8));
    const vent = $('fx-vent');
    if (vent) vent.style.opacity = (G.zone && (G.zone.id === 'vent' || G.zone.id === 'catwalk')) ? '0.5' : '0';
    // 화면 플래시
    const fl = $('fx-flash');
    if (fl) fl.style.opacity = String(U.clamp((G.flash || 0) * 0.6, 0, 0.7));
  };

  UI.setPaused = function (p) {
    U.show($('pause'), p);
    if (p && document.exitPointerLock) document.exitPointerLock();
    if (!p && !touch) setTimeout(() => requestLock($('view')), 100);
  };

  /* ================= 루프 ================= */
  function loop(ts) {
    requestAnimationFrame(loop);
    const dt = Math.min(0.05, Math.max(0.001, (ts - last) / 1000));
    last = ts;
    if (!PT.G) return;
    if (started) {
      PT.Game.update(dt);
    } else if (PT.Renderer && PT.GL3D && PT.Renderer === PT.GL3D) {
      // 로비에서도 살짝 돌려 둔다 (배경)
      try { PT.Renderer.update(PT.G, dt); } catch (e) {}
    }
  }

  /* ================= 시작 ================= */
  U.on(window, 'load', function () {
    UI.boot();
    requestAnimationFrame(tapeAnim);
    // URL 방 코드 자동 입력
    const p = new URLSearchParams(location.search);
    if (p.get('room')) {
      const rc = $('room-code');
      if (rc) rc.value = p.get('room').toUpperCase();
      const j = document.querySelector('.mtab[data-mode="join"]');
      if (j) j.click();
    }
  });
})();
