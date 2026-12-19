/* 플레이타임 : 블루 핸드 — UI · 조작 · 로비 · 연출 */
(function () {
  const PT = (window.PT = window.PT || {});
  const U = PT.U, A = PT.Audio, Art = PT.Art;
  const UI = (PT.UI = {});
  const $ = U.byId;

  let started = false, sens = 1, bright = 1, touch = false, introSeen = false;
  let last = 0, running = false;
  let tapeTimer = null, tapeLines = [], tapeIdx = 0, tapeDone = null, tapeColor = null;
  let jumpTimer = null;
  const state = { mode: 'solo', ai: 3, diff: 'normal', quality: 'auto', touchSize: 'auto', sound: true };

  /* ================= 부트 ================= */
  UI.boot = function () {
    touch = U.isTouch();
    if (touch) document.body.classList.add('touch');
    A.init();
    setupCrtNoise();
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
    const status = ok ? ('입체 3D · THREE.JS' + (touch ? ' · 터치 모드' : '')) : '2D 1인칭 레이캐스터 모드 (WebGL 미지원)';
    const st = $('lobby-status');
    if (st) st.textContent = status;
    const seg = $('seg-quality');
    if (!ok && seg) seg.parentElement.classList.add('hidden');
    setTimeout(() => { U.show($('boot'), false); }, 420);
    // 로비 미리보기 렌더
    loop(performance.now());
  };

  /* ================= 타이틀 CRT 노이즈 · 시계 ================= */
  function setupCrtNoise() {
    try {
      const n = document.getElementById('crt-noise');
      if (!n) return;
      const c = U.makeCanvas(96, 96), g = c.getContext('2d');
      const img = g.createImageData(96, 96), d = img.data;
      for (let i = 0; i < d.length; i += 4) {
        const v = Math.random() * 255;
        d[i] = v; d[i + 1] = v; d[i + 2] = v; d[i + 3] = 120 + Math.random() * 110;
      }
      g.putImageData(img, 0, 0);
      n.style.backgroundImage = 'url(' + c.toDataURL('image/png') + ')';
    } catch (e) {}
  }
  let crtT0 = performance.now();
  function tickCrtClock() {
    const el = document.getElementById('crt-time');
    if (!el) return;
    const s = Math.floor((performance.now() - crtT0) / 1000);
    const hh = String(Math.floor(s / 3600) + 1).padStart(2, '0');
    const mm = String(Math.floor((s % 3600) / 60)).padStart(2, '0');
    const ss = String(s % 60).padStart(2, '0');
    el.textContent = hh + ':' + mm + ':' + ss;
    const code = document.getElementById('crt-code');
    if (code && Math.random() < 0.08) code.textContent = Math.random() < 0.5 ? 'CH 01' : 'CH 01 · REC';
  }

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
    U.on($('opening-skip'), 'click', (e) => { e.stopPropagation(); UI.skipOpening(); });
    U.on($('opening'), 'click', () => advanceOpening());
    U.on($('room-code'), 'keydown', (e) => { if (e.key === 'Enter') startGame(); });
    U.on($('btn-room-go'), 'click', startGame);
    U.on($('btn-invite-close'), 'click', () => U.show($('invite-modal'), false));
    U.on($('btn-copy-link'), 'click', copyInvite);
    U.on($('btn-pause'), 'click', () => PT.Game.togglePause());
    U.on($('btn-auto'), 'click', () => { if (PT.Auto) PT.Auto.toggle(); });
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
    // 키보드 — 키보드를 쓰면 하이브리드 노트북에서도 PC 규칙(Shift 달리기 · Space 점프 · Ctrl 숙이기)으로 전환
    U.on(window, 'keydown', (e) => {
      if (e.target && /^(INPUT|TEXTAREA)$/.test(e.target.tagName)) return;
      // T — AI 자동 플레이 토글 (타이틀·로비에서는 동작하지 않음)
      if ((e.key || '').toLowerCase() === 't' && !e.ctrlKey && !e.metaKey && !e.altKey && started && PT.Auto) {
        e.preventDefault();
        PT.Auto.toggle();
        return;
      }
      PT.Game.setInputMode && PT.Game.setInputMode('pc');
      if (e.key === 'Escape') {
        if (PT.G && PT.G.keypadOpen) { PT.Game.closeKeypad(); return; }
        if (PT.G && PT.G.tapeOpen) { skipTape(); return; }
      }
      PT.Game.onKey(e, true);
      if (['tab', ' '].indexOf((e.key || '').toLowerCase()) >= 0) e.preventDefault();
      if ((e.key || '').toLowerCase() === 'control') e.preventDefault();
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
    let joyId = null, lookId = null, joyStart = { x: 0, y: 0 }, lookLast = { x: 0, y: 0 }, joyDownCap = 54;
    const joy = $('joy'), knob = $('joy-knob');

    function hideJoy() {
      joyId = null;
      U.show(joy, false);
      joy.classList.remove('run');
      PT.Game.setMove(0, 0);
      PT.Game.setRun(false);
    }

    U.on(app, 'pointerdown', (e) => {
      if (!started || PT.G.paused || PT.G.over) return;
      if (e.target.closest('button, input, .overlay, #chat-drawer, #objectives, #dialogue')) return;
      if (e.pointerType === 'mouse' && !touch) return;
      if (e.pointerType === 'touch') { PT.Game.setInputMode && PT.Game.setInputMode('touch'); touch = true; document.body.classList.add('touch'); }
      const w = window.innerWidth;
      if (e.clientX < w * 0.54 && joyId === null) {
        // 플로팅 조이스틱 중심을 화면 안쪽으로 클램프 — 가로 모드에서도 아래(후진)로 끝까지 당길 자리를 남긴다
        const R = 66, DRAG = 54;
        const cs = window.getComputedStyle(document.documentElement);
        const safeB = parseFloat(cs.getPropertyValue('--safe-b')) || 0;
        const safeT = parseFloat(cs.getPropertyValue('--safe-t')) || 0;
        const h = window.innerHeight;
        const marginBottom = Math.max(safeB + 14, 20);
        const minY = R + safeT + 8;
        const maxY = Math.max(minY, h - R - DRAG - marginBottom);
        const cx = Math.max(R + 6, Math.min(w - R - 6, e.clientX));
        const cy = Math.max(minY, Math.min(maxY, e.clientY));
        // 터치 지점이 화면 아래 끝에 너무 가까우면 후진(아래) 방향 만뒤기 기준을 가용 공간에 맞춰 준다
        joyDownCap = Math.max(22, Math.min(DRAG, h - e.clientY - 8 - safeB));
        joyId = e.pointerId;
        joyStart = { x: e.clientX, y: e.clientY };
        joy.style.left = cx + 'px';
        joy.style.top = cy + 'px';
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
        // 아래쪽은 화면 끝까지 남은 공간(joyDownCap)에 맞춰 기준을 줄인다 — 바짝 붙은 손가락으로도 후진 100%
        const nxRaw = dx / max, nyRaw = dy > 0 ? dy / joyDownCap : dy / max;
        const len0 = Math.hypot(nxRaw, nyRaw);
        let nx = nxRaw, ny = nyRaw;
        if (len0 > 1) { nx = nxRaw / len0; ny = nyRaw / len0; }
        knob.style.transform = 'translate(' + (nx * max).toFixed(1) + 'px,' + (ny * max).toFixed(1) + 'px)';
        // 위로 밀면 dy<0 → move.y<0 (W키와 같은 부호 = 전진). 예전에는 -ny 로 뒤집혀서 위로 밀면 뒷걸음질쳤다.
        const len = Math.min(1, len0);
        const dz = ny;
        PT.Game.setMove(len > 0.12 ? nx / Math.max(1, len) : 0, len > 0.12 ? dz / Math.max(1, len) : 0);
        // 달리기 버튼 없음 — 조이스틱을 75% 이상 끝까지 밀면 자동 달리기
        const running = len >= 0.75;
        joy.classList.toggle('run', running);
        PT.Game.setRun(running);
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
    U.show($('hud'), false);
    U.show($('result'), false);
    U.show($('ending'), false);
    U.show($('pause'), false);
    $('jumpscare').classList.add('hidden');
    started = true;
    if (PT.Renderer && PT.Renderer.setQuality) PT.Renderer.setQuality(state.quality);
    if (PT.Net) PT.Net.start(cfg);
    // 원작 오프닝: 편지 → 빈티지 VHS → 공장 입구 (한 번만)
    const begin = () => {
      U.show($('hud'), true);
      PT.Game.start(cfg);
      if (!touch) setTimeout(() => requestLock($('view')), 200);
      if (state.mode === 'host' && PT.Net && PT.Net.isHost) showInvite(cfg.room);
    };
    if (introSeen) begin();
    else {
      introSeen = true;
      UI.playOpening(begin);
    }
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

  /* ================= 오프닝 (편지 · 빈티지 VHS) ================= */
  // 영상 아래에는 해설·영문 없이 한국어 번역 자막(sub)만 깔린다
  const OPENING = [
    {
      scene: 'vhs', w: 960, h: 540, dur: 8.5, vhs: true, ad: 0,
      sub: '“지금부터 세상에서 가장 놀라운 인형, 포피를 보시게 됩니다. 아이와 대화를 나누는 세계 최초의 지능형 인형입니다.”',
    },
    {
      scene: 'vhs', w: 960, h: 540, dur: 8.0, vhs: true, ad: 1,
      sub: '“안녕! 내 이름은 포피야! 사랑해. 구두 닦는 것 좀 도와줄래?” — “머리카락이 튼튼해서 빗어도 빠지지 않고, 양귀비 꽃 향기가 난답니다! 하고 싶은 말 있니, 포피?”',
    },
    {
      scene: 'vhs', w: 960, h: 540, dur: 7.0, vhs: true, ad: 2,
      sub: '“지금 몇 시지?” — “플레이타임!” — “난 진짜 여자아이야, 너처럼.” — “영원히 당신의 친구가 되어 줄게.”',
    },
    {
      scene: 'vhs', w: 960, h: 540, dur: 7.0, vhs: true, ad: 3,
      sub: '“1인당 단돈 2.99달러에 플레이타임 공장 투어를! 전국의 인기 장난감이 어떻게 만들어지는지 보고 싶다면, 어서 방문하세요! 우린—”',
    },
    {
      scene: 'glitch', w: 960, h: 540, dur: 4.2, vhs: true, sub: '',
    },
    {
      scene: 'flower', w: 960, h: 540, dur: 6.0, vhs: true, sub: '“꽃을 찾아.”',
    },
    {
      scene: 'letter', w: 720, h: 920, dur: 8.0,
      sub: '모두들 직원들이 10년 전에 사라졌다고 생각해. 우린 아직 여기 있어. 꽃을 찾아.',
    },
    {
      scene: 'letter', w: 720, h: 920, dur: 5.5, sub: '',
    },
  ];

  let openSteps = null, openIdx = 0, openTimer = null, openRaf = 0, openDone = null, openT = 0, openingFilmOn = false;
  UI.playOpening = function (done) {
    openDone = done || null;
    openSteps = OPENING;
    openIdx = 0;
    U.show($('opening'), true);
    showOpenStep();
  };
  UI.skipOpening = function () { endOpening(); };
  function showOpenStep() {
    const st = openSteps && openSteps[openIdx];
    if (!st) { endOpening(); return; }
    const cv = $('open-canvas');
    cv.width = st.w; cv.height = st.h;
    $('opening').classList.toggle('vhs', !!st.vhs);
    $('opening').classList.toggle('paper', st.scene === 'letter');
    // 영상 하단에 한국어 번역 자막 한 줄만 (해설 · 영문 · 상황 묘사 없음)
    const subEl = $('open-line');
    if (subEl) {
      subEl.textContent = st.sub || '';
      subEl.classList.toggle('hidden', !st.sub);
    }
    openT = 0;
    // 오프닝 전용 사운드: 광고 VHS엔 오르골 자장가, 글리치 순간엔 테이프 끊김 + 공포음
    try {
      if (st.scene === 'vhs') {
        if (A.setBgm) A.setBgm('off');
        if (!openingFilmOn && A.sfxFile) { openingFilmOn = true; A.sfxFile('film_1940s', 0.95); }
      } else if (st.scene === 'glitch') {
        if (A.setBgm) A.setBgm('off');
        if (A.stopFilm && openingFilmOn) { A.stopFilm(); openingFilmOn = false; }
        A.sfxFile && A.sfxFile('static', 0.95); A.sfxFile && A.sfxFile('stinger', 0.9);
      } else if (st.scene === 'flower') {
        if (A.setBgm) A.setBgm('off');
        if (A.whisper) A.whisper();
        if (A.thud) A.thud();
      } else if (st.scene === 'letter') {
        if (A.setBgm) A.setBgm('off');
        if (A.stopFilm && openingFilmOn) { A.stopFilm(); openingFilmOn = false; }
        if (A.whisper) A.whisper();
      }
    } catch (e) {}
    cancelAnimationFrame(openRaf);
    const loop = () => {
      openT += 0.033;
      try { drawOpenFrame(cv.getContext('2d'), cv.width, cv.height, st, openT); } catch (e) {}
      openRaf = requestAnimationFrame(loop);
    };
    loop();
    clearTimeout(openTimer);
    openTimer = setTimeout(() => { openIdx++; showOpenStep(); }, (st.dur || 5) * 1000);
  }
  function advanceOpening() {
    if (!openSteps) return;
    clearTimeout(openTimer);
    openIdx++;
    showOpenStep();
  }
  function ad0(st) { return (st.ad || 0) === 0; }
  function endOpening() {
    clearTimeout(openTimer);
    cancelAnimationFrame(openRaf);
    openSteps = null;
    U.show($('opening'), false);
    try { if (openingFilmOn && A.stopFilm) A.stopFilm(); openingFilmOn = false; if (A.setBgm) A.setBgm('explore', false); } catch (e) {}
    const cb = openDone;
    openDone = null;
    if (cb) cb();
  }

  /* 빈티지 포피 인형 TV 광고 — 움직이는 시네마틱 VHS 필름 */
  function drawVhsAd(ctx, w, h, t, ad) {
    // TV 베젤 (어두운 방 안 브라운관)
    ctx.fillStyle = '#050608'; ctx.fillRect(0, 0, w, h);
    const bx = w * 0.045, by = h * 0.05, bw = w * 0.91, bh = h * 0.90;
    ctx.fillStyle = '#141519';
    U.roundRect(ctx, bx, by, bw, bh, 26); ctx.fill();
    ctx.strokeStyle = '#2a2c33'; ctx.lineWidth = 3; U.roundRect(ctx, bx, by, bw, bh, 26); ctx.stroke();
    const vx = bx + bw * 0.045, vy = by + bh * 0.055, vw = bw * 0.91, vh = bh * 0.79;
    ctx.save();
    ctx.beginPath(); U.roundRect(ctx, vx, vy, vw, vh, 22); ctx.clip();
    // 1940년대 필름 게이트 지터 — 화면이 미세하게 흔들리고 들썩인다
    const jx = Math.sin(t * 37.1) * 1.4 + Math.sin(t * 13.7) * 1.1 + (Math.sin(t * 7.3) > 0.94 ? 3.2 : 0);
    const jy = Math.cos(t * 29.3) * 1.3;
    ctx.translate(vx + vw / 2 + jx, vy + vh / 2 + jy);
    ctx.scale(1.025, 1.025);
    ctx.translate(-(vx + vw / 2), -(vy + vh / 2));
    // 필름 색감 (따뜻한 세피아·골드)
    const film = ctx.createLinearGradient(0, vy, 0, vy + vh);
    if (ad === 0) { film.addColorStop(0, '#f4dfa8'); film.addColorStop(0.55, '#e6b860'); film.addColorStop(1, '#8a5a22'); }
    else if (ad === 1) { film.addColorStop(0, '#3a2438'); film.addColorStop(0.5, '#5a3040'); film.addColorStop(1, '#1c0f18'); }
    else { film.addColorStop(0, '#f6e2c0'); film.addColorStop(0.6, '#e0a8a0'); film.addColorStop(1, '#6a2a30'); }
    ctx.fillStyle = film; ctx.fillRect(vx, vy, vw, vh);
    const cx = vx + vw / 2, cy = vy + vh / 2;
    if (ad === 0) {
      // 1) 선라이즈 버스트 + PLAYTIME CO. 빈티지 로고
      ctx.save(); ctx.translate(cx, cy);
      const rays = 18, rot = t * 0.18;
      for (let i = 0; i < rays; i++) {
        const a0 = rot + (i / rays) * 6.2832, a1 = a0 + 0.13;
        ctx.fillStyle = i % 2 ? 'rgba(255,246,214,0.30)' : 'rgba(255,214,120,0.20)';
        ctx.beginPath(); ctx.moveTo(0, 0); ctx.lineTo(Math.cos(a0) * vw, Math.sin(a0) * vw); ctx.lineTo(Math.cos(a1) * vw, Math.sin(a1) * vw); ctx.closePath(); ctx.fill();
      }
      // 별 반짝임
      for (let i = 0; i < 16; i++) {
        const a = i * 0.9 + t * 0.25, r = vh * (0.12 + (i % 5) * 0.09);
        const sx = Math.cos(a) * r * 1.25, sy = Math.sin(a * 1.3) * r * 0.8;
        Star4(ctx, sx, sy, 5 + 6 * Math.abs(Math.sin(t * 2.2 + i)), 'rgba(255,252,230,0.85)');
      }
      // 로고 판
      const pop = 1 + Math.min(0.08, t * 0.012);
      ctx.scale(pop, pop);
      ctx.fillStyle = 'rgba(24,44,92,0.92)';
      U.roundRect(ctx, -vw * 0.30, -vh * 0.16, vw * 0.60, vh * 0.32, 18); ctx.fill();
      ctx.strokeStyle = '#ffd94a'; ctx.lineWidth = 5; U.roundRect(ctx, -vw * 0.30, -vh * 0.16, vw * 0.60, vh * 0.32, 18); ctx.stroke();
      ctx.textAlign = 'center'; ctx.textBaseline = 'middle';
      // 아르데코 장식 프레임 (양쪽 계단형 라인)
      ctx.strokeStyle = 'rgba(255,244,214,0.9)'; ctx.lineWidth = 4;
      for (let k = 0; k < 3; k++) {
        const w2 = vw * (0.33 + k * 0.028), h2 = vh * (0.20 + k * 0.02);
        ctx.strokeRect(-w2, -h2, w2 * 2, h2 * 2);
      }
      ctx.fillStyle = '#0f1f42';
      ctx.fillRect(-vw * 0.30, -vh * 0.16, vw * 0.60, vh * 0.32);
      ctx.strokeStyle = '#f4e6c0'; ctx.lineWidth = 5; ctx.strokeRect(-vw * 0.30 + 4, -vh * 0.16 + 4, vw * 0.60 - 8, vh * 0.32 - 8);
      ctx.fillStyle = '#f4e6c0';
      ctx.font = '700 ' + Math.round(vh * 0.135) + 'px "Bodoni Moda","Playfair Display",Georgia,serif';
      ctx.fillText('P L A Y T I M E', 0, -vh * 0.035);
      ctx.fillStyle = '#e8d8b4'; ctx.font = '700 ' + Math.round(vh * 0.055) + 'px "Bodoni Moda","Playfair Display",Georgia,serif';
      ctx.fillText('C O M P A N Y', 0, vh * 0.075);
      ctx.fillStyle = 'rgba(244,230,192,0.95)'; ctx.font = '700 ' + Math.round(vh * 0.042) + 'px "Bodoni Moda",Georgia,serif';
      ctx.fillText('— 1 9 5 0 —', 0, vh * 0.125);
      ctx.restore();
    } else if (ad === 1) {
      // 2) 포피 인형 광고 컷 — 스포트라이트가 움직이고, 인형이 고개를 돌린다
      // 커튼
      ctx.fillStyle = 'rgba(120,24,36,0.85)';
      for (let i = 0; i < 12; i++) {
        const cwid = vw / 12;
        ctx.fillRect(vx + i * cwid, vy, cwid * 0.52, vh);
        ctx.fillStyle = i % 2 ? 'rgba(150,40,52,0.55)' : 'rgba(96,16,26,0.55)';
      }
      // 스포트라이트 콘 (좌우로 천천히 스윕)
      const spotX = cx + Math.sin(t * 0.5) * vw * 0.16;
      const sg = ctx.createRadialGradient(spotX, vy + vh * 0.30, 10, spotX, vy + vh * 0.55, vh * 0.72);
      sg.addColorStop(0, 'rgba(255,236,190,0.62)'); sg.addColorStop(0.55, 'rgba(255,220,160,0.18)'); sg.addColorStop(1, 'rgba(0,0,0,0)');
      ctx.fillStyle = sg; ctx.beginPath(); ctx.moveTo(cx, vy - 10); ctx.lineTo(vx + vw * (0.18 + 0.1 * Math.sin(t * 0.5)), vy + vh); ctx.lineTo(vx + vw * (0.82 + 0.1 * Math.sin(t * 0.5)), vy + vh); ctx.closePath(); ctx.fill();
      // 원형 무대
      ctx.fillStyle = 'rgba(60,30,28,0.9)';
      ctx.beginPath(); ctx.ellipse(cx, vy + vh * 0.86, vw * 0.22, vh * 0.07, 0, 0, 6.2832); ctx.fill();
      ctx.strokeStyle = 'rgba(232,195,58,0.8)'; ctx.lineWidth = 4;
      ctx.beginPath(); ctx.ellipse(cx, vy + vh * 0.86, vw * 0.22, vh * 0.07, 0, 0, 6.2832); ctx.stroke();
      // 포피 인형 (천천히 줌인 + 좌우 흔들림 + 고개 끄덕임)
      const zoom = 0.9 + Math.min(0.28, t * 0.035);
      const sway = Math.sin(t * 0.9) * 0.035;
      const dollH = vh * 0.62 * zoom;
      ctx.save();
      ctx.translate(cx + Math.sin(t * 0.6) * vw * 0.025, vy + vh * 0.84);
      ctx.rotate(sway);
      Art.drawPoppyDoll(ctx, 0, -dollH * 0.5, dollH / 2.15, Math.sin(t * 3) > 0.93, true);
      ctx.restore();
      // 반짝이는 먼지 · 보케
      for (let i = 0; i < 18; i++) {
        const px = vx + ((i * 137 + t * 18) % vw), py = vy + vh * 0.2 + ((i * 71 + Math.sin(t + i) * 24) % (vh * 0.65));
        const br = 0.25 + 0.25 * Math.sin(t * 2 + i * 1.7);
        ctx.fillStyle = 'rgba(255,240,200,' + br.toFixed(2) + ')';
        ctx.beginPath(); ctx.arc(px, py, 2 + (i % 4) * 1.4, 0, 6.2832); ctx.fill();
      }
    } else if (ad === 3) {
      // 4) 1950년대 공장 투어 광고 — 장난감 공장 입구로 카메라가 다가가고, '우린—'에서 끊긴다
      const zoom = 1 + Math.min(0.3, t * 0.05);
      ctx.save(); ctx.translate(cx, vy + vh * 0.62); ctx.scale(zoom, zoom); ctx.translate(-cx, -(vy + vh * 0.62));
      // 하늘
      const sk = ctx.createLinearGradient(0, vy, 0, vy + vh * 0.6);
      sk.addColorStop(0, '#d8c8b0'); sk.addColorStop(1, '#8a7a90');
      ctx.fillStyle = sk; ctx.fillRect(vx - 40, vy - 40, vw + 80, vh + 80);
      // 공장 건물 원근
      ctx.fillStyle = '#6a4a48';
      ctx.beginPath(); ctx.moveTo(vx + vw * 0.1, vy + vh * 0.66); ctx.lineTo(vx + vw * 0.28, vy + vh * 0.34); ctx.lineTo(vx + vw * 0.72, vy + vh * 0.34); ctx.lineTo(vx + vw * 0.9, vy + vh * 0.66); ctx.closePath(); ctx.fill();
      ctx.fillStyle = '#4a3230';
      ctx.fillRect(vx + vw * 0.2, vy + vh * 0.66, vw * 0.6, vh * 0.20);
      // 굴뚝 · 창문
      ctx.fillStyle = '#5a3f3d'; ctx.fillRect(vx + vw * 0.32, vy + vh * 0.1, vw * 0.05, vh * 0.26); ctx.fillRect(vx + vw * 0.62, vy + vh * 0.16, vw * 0.045, vh * 0.2);
      for (let r = 0; r < 2; r++) for (let c2 = 0; c2 < 6; c2++) {
        ctx.fillStyle = (r + c2) % 3 === 0 ? 'rgba(255,220,150,0.85)' : 'rgba(30,24,30,0.8)';
        ctx.fillRect(vx + vw * (0.26 + c2 * 0.085), vy + vh * (0.44 + r * 0.10), vw * 0.05, vh * 0.07);
      }
      // 정문 · 길
      ctx.fillStyle = '#2a2224'; ctx.fillRect(vx + vw * 0.44, vy + vh * 0.64, vw * 0.12, vh * 0.16);
      ctx.fillStyle = '#8a7a72';
      ctx.beginPath(); ctx.moveTo(cx - vw * 0.03, vy + vh * 0.8); ctx.lineTo(cx + vw * 0.03, vy + vh * 0.8); ctx.lineTo(cx + vw * 0.2, vy + vh); ctx.lineTo(cx - vw * 0.2, vy + vh); ctx.closePath(); ctx.fill();
      // 1950년대식 르네상스 인물 실루엣(관객) — 작게
      ctx.fillStyle = 'rgba(20,16,20,0.75)';
      for (let i = 0; i < 5; i++) { const px = vx + vw * (0.1 + i * 0.2); ctx.beginPath(); ctx.arc(px, vy + vh * 0.82, 12, 0, 6.2832); ctx.fill(); ctx.fillRect(px - 14, vy + vh * 0.84, 28, 40); }
      // 간판
      ctx.fillStyle = '#2a2038'; ctx.fillRect(cx - vw * 0.16, vy + vh * 0.26, vw * 0.32, vh * 0.075);
      ctx.fillStyle = '#f4e6c4'; ctx.font = '700 ' + Math.round(vh * 0.05) + 'px "Bodoni Moda",Georgia,serif'; ctx.textAlign = 'center'; ctx.textBaseline = 'middle';
      ctx.fillText('PLAYTIME CO. FACTORY TOURS', cx, vy + vh * 0.298);
      ctx.restore();
      // 가격표 팝업
      ctx.save(); ctx.translate(vx + vw * 0.80, vy + vh * 0.24); ctx.rotate(Math.sin(t * 1.4) * 0.05);
      ctx.fillStyle = '#f4e6c4'; U.roundRect(ctx, -vh * 0.11, -vh * 0.08, vh * 0.22, vh * 0.16, 10); ctx.fill();
      ctx.strokeStyle = '#2a2038'; ctx.lineWidth = 3; U.roundRect(ctx, -vh * 0.11, -vh * 0.08, vh * 0.22, vh * 0.16, 10); ctx.stroke();
      ctx.fillStyle = '#2a2038'; ctx.font = '700 ' + Math.round(vh * 0.065) + 'px "Bodoni Moda",Georgia,serif'; ctx.fillText('$2.99', 0, 2);
      ctx.restore();
    } else {
      // 3) 클로즈업 팬 — 포피 머리카락과 양귀비 꽃, 꽃잎이 흩날린다
      const panX = cx + Math.sin(t * 0.35) * vw * 0.10;
      ctx.save();
      ctx.translate(panX, vy + vh * 0.62);
      const s2 = 1.6 + Math.min(0.2, t * 0.02);
      Art.drawPoppyDoll(ctx, 0, -vh * 0.42, vh * 0.42 * s2, Math.sin(t * 4) > 0.9, true);
      ctx.restore();
      // 양귀비 꽃잎
      for (let i = 0; i < 22; i++) {
        const fx = vx + ((i * 151 + t * 42 + Math.sin(t + i) * 30) % vw);
        const fy = vy + ((i * 83 + t * 26) % vh);
        ctx.save(); ctx.translate(fx, fy); ctx.rotate(t * 0.8 + i);
        ctx.fillStyle = i % 3 ? 'rgba(210,40,50,0.75)' : 'rgba(255,120,130,0.6)';
        ctx.beginPath(); ctx.ellipse(0, 0, 9 + (i % 3) * 3, 4.5, 0, 0, 6.2832); ctx.fill();
        ctx.restore();
      }
    }

    // ===== VHS 아티팩트: 트래킹 노이즈 · 색수차 · 스캔라인 · 스크래치 · 글리치 =====
    for (let i = 0; i < 60; i++) {
      const ny = vy + Math.random() * vh;
      if (Math.random() < 0.6) { ctx.fillStyle = 'rgba(255,255,255,' + (Math.random() * 0.10).toFixed(2) + ')'; ctx.fillRect(vx, ny, vw, 1 + Math.random() * 2); }
    }
    // 트래킹 띠 (위에서 아래로 흐름)
    for (let k = 0; k < 2; k++) {
      const bandY = vy + ((t * (34 + k * 22) + k * vh * 0.5) % vh);
      const tg = ctx.createLinearGradient(0, bandY - 16, 0, bandY + 16);
      tg.addColorStop(0, 'rgba(255,255,255,0)'); tg.addColorStop(0.5, 'rgba(255,255,255,0.12)'); tg.addColorStop(1, 'rgba(255,255,255,0)');
      ctx.fillStyle = tg; ctx.fillRect(vx, bandY - 16, vw, 32);
      for (let j = 0; j < 10; j++) { ctx.fillStyle = 'rgba(255,255,255,' + (Math.random() * 0.25).toFixed(2) + ')'; ctx.fillRect(vx + Math.random() * vw, bandY - 8 + Math.random() * 16, 20 + Math.random() * 80, 1.5); }
    }
    // 색수차 고스팅 (좌우 붉/파 얇은 띠)
    ctx.save(); ctx.globalCompositeOperation = 'screen';
    ctx.fillStyle = 'rgba(255,40,60,0.05)'; ctx.fillRect(vx, vy, vw * 0.5, vh);
    ctx.fillStyle = 'rgba(40,120,255,0.05)'; ctx.fillRect(vx + vw * 0.5, vy, vw * 0.5, vh);
    ctx.restore();
    // 지지직 글리치 컷 (가끔 수평으로 어긋남)
    const gl = Math.sin(t * 17.3) * Math.sin(t * 5.1);
    if (gl > 0.86) {
      const gy = vy + Math.random() * vh * 0.9, gh = 6 + Math.random() * 30;
      try { const img = ctx.getImageData(vx, gy, vw, gh); ctx.putImageData(img, vx + (Math.random() - 0.5) * 26, gy + (Math.random() - 0.5) * 6); } catch (e) {}
      ctx.fillStyle = 'rgba(255,255,255,0.18)'; ctx.fillRect(vx, gy, vw, 2);
    }
    // ===== 1940년대 흑백·빛바랜 세피아 영사기 톤 =====
    try {
      ctx.save();
      ctx.globalCompositeOperation = 'saturation';
      ctx.fillStyle = 'hsl(0,0%,50%)';
      ctx.fillRect(vx, vy, vw, vh);
      ctx.globalCompositeOperation = 'soft-light';
      ctx.fillStyle = 'rgba(176,142,186,0.92)';
      ctx.fillRect(vx, vy, vw, vh);
      ctx.globalCompositeOperation = 'multiply';
      ctx.fillStyle = 'rgba(255,238,240,0.9)';
      ctx.fillRect(vx, vy, vw, vh);
      ctx.restore();
    } catch (e) {}
    // 세로 필름 스크래치 (매 프레임 위치가 바뀐다)
    for (let i = 0; i < 4; i++) {
      const sx = vx + ((Math.sin(t * 3.1 + i * 7) * 0.5 + 0.5) * vw);
      ctx.fillStyle = 'rgba(255,250,235,' + (0.10 + 0.2 * Math.abs(Math.sin(t * 11 + i))) + ')';
      ctx.fillRect(sx, vy, 1.2, vh);
    }
    // 필름 먼지 · 화이트 스펙 · 헤어
    for (let i = 0; i < 26; i++) {
      const dx = vx + Math.random() * vw, dy = vy + Math.random() * vh;
      if (i % 5 === 0) { ctx.strokeStyle = 'rgba(255,250,235,0.35)'; ctx.lineWidth = 1; ctx.beginPath(); ctx.moveTo(dx, dy); ctx.quadraticCurveTo(dx + 10, dy + 8, dx + 22, dy - 4); ctx.stroke(); }
      else { ctx.fillStyle = 'rgba(255,250,235,' + (0.15 + Math.random() * 0.35) + ')'; ctx.beginPath(); ctx.arc(dx, dy, Math.random() * 2.2, 0, 6.2832); ctx.fill(); }
    }
    // 노출 플리커
    const flk = Math.sin(t * 23) * Math.sin(t * 7.7);
    ctx.fillStyle = flk > 0 ? 'rgba(255,244,220,' + (0.05 * flk).toFixed(3) + ')' : 'rgba(0,0,0,' + (0.08 * -flk).toFixed(3) + ')';
    ctx.fillRect(vx, vy, vw, vh);
    // 스캔라인
    ctx.fillStyle = 'rgba(0,0,0,0.18)';
    for (let yy = vy; yy < vy + vh; yy += 3) ctx.fillRect(vx, yy, vw, 1);
    // 스크린 곡률 비네트
    const vig = ctx.createRadialGradient(cx, cy, vh * 0.30, cx, cy, vw * 0.62);
    vig.addColorStop(0, 'rgba(0,0,0,0)'); vig.addColorStop(1, 'rgba(0,0,0,0.62)');
    ctx.fillStyle = vig; ctx.fillRect(vx, vy, vw, vh);
    ctx.restore();

    // TV 아래쪽 — VCR 표시등 · 타임코드
    ctx.fillStyle = '#0e0f12'; ctx.fillRect(bx + bw * 0.06, by + bh * 0.865, bw * 0.88, bh * 0.10);
    ctx.fillStyle = 'rgba(230,240,255,0.65)';
    ctx.font = '600 ' + Math.round(bh * 0.045) + 'px "JetBrains Mono",monospace';
    ctx.textAlign = 'left'; ctx.textBaseline = 'middle';
    ctx.fillText('▶ PLAY', bx + bw * 0.09, by + bh * 0.915);
    ctx.fillStyle = '#ff5a4a';
    ctx.beginPath(); ctx.arc(bx + bw * 0.09 + 92, by + bh * 0.915, 4, 0, 6.2832); ctx.fill();
    ctx.fillStyle = 'rgba(230,240,255,0.65)';
    ctx.textAlign = 'right';
    const sec = Math.floor(t) % 60;
    ctx.fillText('SP  00:0' + Math.floor(t / 60) + ':' + String(sec).padStart(2, '0'), bx + bw * 0.91, by + bh * 0.915);
  }
  function Star4(ctx, x, y, r, col) {
    ctx.save(); ctx.translate(x, y); ctx.fillStyle = col; ctx.beginPath();
    for (let i = 0; i < 8; i++) { const a = i * Math.PI / 4, rr = i % 2 ? r * 0.32 : r; i ? ctx.lineTo(Math.cos(a) * rr, Math.sin(a) * rr) : ctx.moveTo(Math.cos(a) * rr, Math.sin(a) * rr); }
    ctx.closePath(); ctx.fill(); ctx.restore();
  }

  function drawOpenFrame(ctx, w, h, st, t) {
    const scene = typeof st === 'string' ? st : st.scene;
    ctx.clearRect(0, 0, w, h);
    if (scene === 'letter') {
      // 편지 클로즈업 — 천천히 줌인 + 흔들리는 손전등 빛 + 먼지
      const zoom = 1 + Math.min(0.14, t * 0.018);
      ctx.save();
      ctx.translate(w / 2, h / 2); ctx.scale(zoom, zoom); ctx.translate(-w / 2, -h / 2);
      const c = Art.letterNote();
      ctx.drawImage(c, 0, 0, w, h);
      ctx.restore();
      const lx = w * (0.5 + Math.sin(t * 0.5) * 0.18), ly = h * (0.38 + Math.cos(t * 0.37) * 0.12);
      const g = ctx.createRadialGradient(lx, ly, 30, lx, ly, h * 0.78);
      g.addColorStop(0, 'rgba(255,236,190,0.20)');
      g.addColorStop(0.45, 'rgba(255,225,170,0.05)');
      g.addColorStop(1, 'rgba(0,0,0,0.62)');
      ctx.fillStyle = g; ctx.fillRect(0, 0, w, h);
      // 종이 위를 스치는 먼지
      for (let i = 0; i < 14; i++) {
        const dx = (w * 0.1 + ((i * 97 + t * 12) % (w * 0.8)));
        const dy = h * 0.1 + ((i * 173 + Math.sin(t + i) * 20 + (h * 0.7))) % (h * 0.8);
        ctx.fillStyle = 'rgba(255,240,210,' + (0.08 + 0.08 * Math.sin(t * 2 + i)) + ')';
        ctx.beginPath(); ctx.arc(dx, dy, 1.5 + (i % 3), 0, 6.2832); ctx.fill();
      }
      // 비네트
      const vg = ctx.createRadialGradient(w / 2, h / 2, h * 0.28, w / 2, h / 2, h * 0.72);
      vg.addColorStop(0, 'rgba(0,0,0,0)'); vg.addColorStop(1, 'rgba(0,0,0,0.55)');
      ctx.fillStyle = vg; ctx.fillRect(0, 0, w, h);
      return;
    }
    if (scene === 'door') {
      const g = ctx.createLinearGradient(0, 0, 0, h);
      g.addColorStop(0, '#0a1220'); g.addColorStop(0.55, '#111a24'); g.addColorStop(1, '#05070a');
      ctx.fillStyle = g; ctx.fillRect(0, 0, w, h);
      // 공장 실루엣
      ctx.fillStyle = '#05070a';
      ctx.fillRect(0, h * 0.52, w, h * 0.48);
      ctx.fillRect(w * 0.08, h * 0.30, w * 0.2, h * 0.3);
      ctx.fillRect(w * 0.30, h * 0.22, w * 0.26, h * 0.38);
      ctx.fillRect(w * 0.62, h * 0.34, w * 0.3, h * 0.26);
      // 굴뚝
      ctx.fillRect(w * 0.20, h * 0.12, w * 0.035, h * 0.26);
      ctx.fillRect(w * 0.42, h * 0.05, w * 0.04, h * 0.24);
      // 불빛 창문
      for (let i = 0; i < 12; i++) {
        const x = w * 0.10 + (i % 4) * w * 0.06;
        const y = h * 0.44 + Math.floor(i / 4) * h * 0.08;
        ctx.fillStyle = 'rgba(255,200,110,' + (0.10 + (i % 3) * 0.10) + ')';
        ctx.fillRect(x, y, w * 0.03, h * 0.035);
      }
      // 간판
      ctx.fillStyle = 'rgba(232,195,58,0.55)';
      ctx.fillRect(w * 0.62, h * 0.30, w * 0.22, h * 0.05);
      ctx.fillStyle = 'rgba(10,16,26,0.9)';
      ctx.font = '900 ' + Math.round(w * 0.028) + 'px "Black Han Sans","Jua",sans-serif';
      ctx.textAlign = 'center';
      ctx.fillText('PLAYTIME CO.', w * 0.73, h * 0.337);
      // 안개
      for (let i = 0; i < 3; i++) {
        const y = h * (0.62 + i * 0.1) + Math.sin(t * 0.4 + i) * 6;
        const fg = ctx.createLinearGradient(0, y - 30, 0, y + 60);
        fg.addColorStop(0, 'rgba(150,170,190,0)');
        fg.addColorStop(0.5, 'rgba(150,170,190,' + (0.05 + i * 0.02) + ')');
        fg.addColorStop(1, 'rgba(150,170,190,0)');
        ctx.fillStyle = fg;
        ctx.fillRect(0, y - 30, w, 90);
      }
      return;
    }
    if (scene === 'vhs') {
      drawVhsAd(ctx, w, h, t, (typeof st === 'object' && st.ad) || 0);
      return;
    }
    if (scene === 'glitch') {
      ctx.fillStyle = '#05070a'; ctx.fillRect(0, 0, w, h);
      for (let i = 0; i < 40; i++) {
        const y = Math.random() * h, hh = 2 + Math.random() * 26;
        const c = ['#12324a', '#3a1020', '#2a2a34', '#6a7a8a'][i % 4];
        ctx.fillStyle = c;
        ctx.globalAlpha = 0.25 + Math.random() * 0.5;
        ctx.fillRect(0, y, w * (0.3 + Math.random() * 0.7), hh);
      }
      ctx.globalAlpha = 1;
      ctx.fillStyle = 'rgba(255,255,255,0.85)';
      ctx.font = '900 ' + Math.round(h * 0.1) + 'px "JetBrains Mono",monospace';
      ctx.textAlign = 'center';
      ctx.fillText('TRACKING', w / 2, h * 0.5);
      return;
    }
    if (scene === 'flower') {
      const g3 = ctx.createLinearGradient(0, 0, 0, h);
      g3.addColorStop(0, '#12100e'); g3.addColorStop(1, '#080606');
      ctx.fillStyle = g3; ctx.fillRect(0, 0, w, h);
      // 벽 낙서
      ctx.save();
      ctx.globalAlpha = 0.55;
      ctx.fillStyle = '#e8e0cc';
      ctx.font = '900 ' + Math.round(h * 0.09) + 'px "Black Han Sans","Jua",sans-serif';
      ctx.textAlign = 'center';
      ctx.fillText('RUN', w * 0.16, h * 0.24);
      ctx.fillText('GO BACK', w * 0.34, h * 0.82);
      ctx.fillText('STOP', w * 0.86, h * 0.2);
      ctx.restore();
      // 양귀비 꽃 + 문
      Art.poppyFlower(ctx, w * 0.52, h * 0.5, h * 0.3, ['#b8202a', '#5a0a10'], ['#1a0508', '#0a0203'], 0.2);
      ctx.fillStyle = 'rgba(10,8,10,0.92)';
      ctx.fillRect(w * 0.47, h * 0.38, w * 0.1, h * 0.42);
      ctx.strokeStyle = 'rgba(200,160,90,0.35)'; ctx.lineWidth = 3;
      ctx.strokeRect(w * 0.47, h * 0.38, w * 0.1, h * 0.42);
      return;
    }
    // black
    ctx.fillStyle = '#040507'; ctx.fillRect(0, 0, w, h);
    ctx.fillStyle = 'rgba(255,255,255,0.02)';
    for (let i = 0; i < 30; i++) ctx.fillRect(Math.random() * w, Math.random() * h, 2, 2);
  }

  /* ================= 엔딩 (포피의 케이스) ================= */
  UI.poppyEnding = function (onDone) {
    const G = PT.G;
    // 전등이 파도처럼 꺼진다
    const fb = $('fx-black');
    let n = 0;
    const flick = () => {
      n++;
      if (fb) { fb.style.opacity = String(0.15 + Math.random() * 0.65); fb.style.transition = 'opacity 0.09s'; }
      if (PT.Audio) { if (n % 2) PT.Audio.staticBurst(); else PT.Audio.stinger(); }
      if (n < 7) setTimeout(flick, 180 + Math.random() * 160);
      else {
        if (fb) { fb.style.opacity = '0.92'; fb.style.transition = 'opacity 0.5s'; }
        setTimeout(() => {
          if (fb) { fb.style.opacity = '0.35'; }
          if (onDone) onDone();
        }, 900);
      }
    };
    setTimeout(flick, 260);
  };
  UI.clearBlack = function () {
    const fb = $('fx-black');
    if (fb) { fb.style.opacity = '0'; fb.style.transition = 'opacity 0.6s'; }
  };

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
  UI.dialogue = function (line) {
    const el = $('dialogue');
    if (!el) return;
    if (!line) { U.show(el, false); return; }
    U.show(el, true);
    const isObj = typeof line === 'object';
    $('dlg-who').textContent = (isObj && line.who) ? line.who : '포피';
    $('dlg-text').textContent = isObj ? (line.t || '') : line;
    const en = $('dlg-en');
    if (en) en.textContent = (isObj && line.en) ? line.en : '';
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
  const TAPE_NAMES = {
    green: 'GREEN · LEITH PIERRE CLOSING',
    blue: 'BLUE · GRAB PACK TRAINING',
    yellow: 'YELLOW · SECURITY CAMERA',
    pink: 'PINK · STELLA GREYBER INTERVIEW',
    gray: 'GRAY · FINAL LOG',
  };
  // VHS 재생 — 영상 아래에는 언제나 한국어 번역 자막만 (화자명·영문 원문 없음)
  UI.playTape = function (color, lines, done) {
    tapeColor = color;
    tapeLines = lines || [];
    tapeIdx = 0;
    tapeDone = done;
    U.show($('tape'), true);
    const subEl = $('tape-text');
    if (subEl) { subEl.textContent = ''; subEl.classList.add('hidden'); }
    tapeTick();
  };

  function tapeTick() {
    clearTimeout(tapeTimer);
    const line = tapeLines[tapeIdx];
    if (!line) { endTape(); return; }
    const subEl = $('tape-text');
    if (subEl) {
      subEl.textContent = line.t || '';
      subEl.classList.toggle('hidden', !line.t);
    }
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
  UI.skipTape = skipTape;

  /* 테이프 화면 — 테이프별 실제 장면 */
  function drawTape(t) {
    const c = $('tape-screen');
    if (!c) return;
    const ctx = c.getContext('2d');
    const w = c.width, h = c.height;
    const line = tapeLines[tapeIdx] || {};
    const scene = line.scene == null ? 0 : line.scene;
    const bg = { green: '#101a16', blue: '#0d1c34', yellow: '#1a1a1c', pink: '#2a1020', gray: '#101216' };
    ctx.fillStyle = bg[tapeColor] || '#101216';
    ctx.fillRect(0, 0, w, h);
    const T = (txt, x, y, size, col, font) => {
      ctx.fillStyle = col || 'rgba(240,240,230,0.9)';
      ctx.font = '700 ' + size + 'px ' + (font || '"Pretendard","Apple SD Gothic Neo",sans-serif');
      ctx.textAlign = 'left';
      ctx.fillText(txt, x, y);
    };
    ctx.save();
    if (tapeColor === 'green') {
      if (scene === 0) {
        ctx.fillStyle = '#e8c33a'; ctx.fillRect(40, 90, w - 80, 110);
        T('PLAYTIME CO.', 66, 168, 58, '#101a3a', '"Black Han Sans","Jua",sans-serif');
        T('SECURITY ORIENTATION · CLOSING DAY 1995.08.08', 66, 232, 15, 'rgba(240,235,210,0.75)');
        Art.drawHuggyHead(ctx, w - 120, 300, 54, { body: false });
        T('PLAYTIME TOY FACTORY · LEVEL 1', 66, 340, 14, 'rgba(200,220,255,0.6)', 'monospace');
      } else if (scene === 1) {
        // 사무실 · 레이스 피에르
        ctx.fillStyle = '#0c1410'; ctx.fillRect(0, 0, w, h);
        ctx.fillStyle = 'rgba(120,160,180,0.14)';
        ctx.fillRect(60, 60, w - 120, 200);
        const g = ctx.createLinearGradient(0, 60, 0, 300);
        g.addColorStop(0, 'rgba(180,220,255,0.18)'); g.addColorStop(1, 'rgba(0,0,0,0)');
        ctx.fillStyle = g; ctx.fillRect(60, 60, w - 120, 240);
        // 책상과 인물 실루엣
        ctx.fillStyle = '#05080a';
        ctx.beginPath(); ctx.arc(w / 2, 210, 44, 0, 6.2832); ctx.fill();
        ctx.beginPath(); ctx.ellipse(w / 2, 330, 96, 76, 0, 0, 6.2832); ctx.fill();
        ctx.fillRect(110, 300, w - 220, 26);
        T('INTERVIEW ROOM · INNOVATION DEPT.', 66, 52, 14, 'rgba(160,200,220,0.65)', 'monospace');
      } else if (scene === 2) {
        // 보안 시스템 도해 · 모션 센서
        ctx.fillStyle = '#0a1220'; ctx.fillRect(0, 0, w, h);
        for (let gy = 0; gy < 4; gy++) for (let gx = 0; gx < 8; gx++) {
          const on = Math.sin(t * 2 + gx * 1.3 + gy) > 0.55;
          ctx.fillStyle = on ? 'rgba(255,70,60,0.8)' : 'rgba(90,130,160,0.35)';
          ctx.fillRect(70 + gx * 62, 70 + gy * 56, 46, 40);
        }
        T('MOTION TRIGGERS ACTIVE', 70, 330, 20, 'rgba(255,120,110,0.9)', 'monospace');
        T('EMERGENCY ALARM → AUTHORITIES', 70, 356, 13, 'rgba(200,220,240,0.6)', 'monospace');
      } else {
        ctx.fillStyle = '#05070a'; ctx.fillRect(0, 0, w, h);
        const s2 = 0.4 + Math.sin(t * 3) * 0.05;
        ctx.save(); ctx.globalAlpha = 0.7; ctx.translate(w / 2, 250); ctx.scale(s2, s2);
        Art.drawHuggyHead(ctx, 0, 0, 120); ctx.restore();
        T('NO SPOILERS.', 70, 350, 24, 'rgba(220,60,60,0.85)', 'monospace');
      }
    } else if (tapeColor === 'blue') {
      // 슬라이드: 그랩팩 도해
      ctx.fillStyle = '#0b1a30'; ctx.fillRect(0, 0, w, h);
      T('GRAB PACK · SAFETY TRAINING', 40, 44, 20, 'rgba(170,225,255,0.9)');
      const steps = ['INTRO', 'STRAPS', 'FIRE & RETRACT', 'GRIP / TARGETS', 'DO NOT FIRE AT COWORKERS'];
      const idx = Math.min(steps.length - 1, scene);
      for (let i = 0; i < 2; i++) {
        const hx = w / 2 + (i ? 120 : -120), hy = 220;
        ctx.save(); ctx.translate(hx, hy);
        ctx.fillStyle = i ? '#c8342f' : '#2f74d8';
        U.roundRect(ctx, -38, -24, 76, 80, 12); ctx.fill();
        for (let f = 0; f < 4; f++) {
          ctx.save(); ctx.rotate((f - 1.5) * 0.15);
          U.roundRect(ctx, -34 + f * 18, -80, 15, 62, 7); ctx.fill(); ctx.restore();
        }
        ctx.fillStyle = 'rgba(255,255,255,0.25)';
        U.roundRect(ctx, -24, 4, 48, 30, 6); ctx.fill();
        ctx.restore();
      }
      // 슬라이드 목록
      steps.forEach((st, i) => {
        T((i <= idx ? '▣ ' : '▢ ') + st, 40, 330 + i * 14, 11, i === idx ? 'rgba(255,225,120,0.95)' : 'rgba(160,200,230,0.5)', 'monospace');
      });
      if (scene === 3) {
        // 부상 주의 아이콘
        ctx.fillStyle = 'rgba(200,30,40,0.25)';
        ctx.fillRect(w - 210, 150, 160, 130);
        ctx.fillStyle = 'rgba(240,240,230,0.8)';
        ctx.beginPath(); ctx.ellipse(w - 130, 250, 46, 16, 0, 0, 6.2832); ctx.fill();
      }
    } else if (tapeColor === 'yellow') {
      // 보안 카메라 · 창고
      ctx.fillStyle = '#141618'; ctx.fillRect(0, 0, w, h);
      const g2 = ctx.createRadialGradient(w / 2, h / 2, 60, w / 2, h / 2, w * 0.7);
      g2.addColorStop(0, 'rgba(240,245,255,0.14)'); g2.addColorStop(1, 'rgba(0,0,0,0.5)');
      ctx.fillStyle = g2; ctx.fillRect(0, 0, w, h);
      // 선반과 상자
      for (let r2 = 0; r2 < 3; r2++) {
        ctx.fillStyle = 'rgba(140,150,160,0.28)';
        ctx.fillRect(50, 120 + r2 * 70, w - 100, 8);
        for (let b = 0; b < 7; b++) {
          ctx.fillStyle = ['#8a6a44', '#a08252', '#6a5238'][(r2 + b) % 3];
          ctx.fillRect(58 + b * 76, 88 + r2 * 70, 56, 32);
        }
      }
      // 두 작업자
      const wx = [w * 0.36, w * 0.6];
      wx.forEach((x, i) => {
        ctx.fillStyle = 'rgba(20,26,30,0.9)';
        ctx.beginPath(); ctx.arc(x, 236, 16, 0, 6.2832); ctx.fill();
        ctx.fillRect(x - 18, 250, 36, 54);
        if ((scene >= 1 && i === 0) || (scene >= 2 && i === 1)) {
          ctx.fillStyle = 'rgba(140,200,255,0.10)';
          ctx.fillRect(x - 30, 220, 60, 96);
        }
      });
      T('CAM 03 · WAREHOUSE', 40, 44, 16, 'rgba(180,240,210,0.8)', 'monospace');
      T('REC ●', w - 90, 44, 15, 'rgba(255,80,70,0.9)', 'monospace');
      T('1995.08.08 · 02:14 AM', 40, h - 26, 12, 'rgba(180,200,220,0.6)', 'monospace');
    } else if (tapeColor === 'pink') {
      // 인터뷰 룸
      ctx.fillStyle = '#25101c'; ctx.fillRect(0, 0, w, h);
      const g3 = ctx.createLinearGradient(0, 0, 0, h);
      g3.addColorStop(0, 'rgba(255,190,220,0.16)'); g3.addColorStop(1, 'rgba(0,0,0,0.4)');
      ctx.fillStyle = g3; ctx.fillRect(0, 0, w, h);
      // 스포트라이트
      ctx.fillStyle = 'rgba(255,220,200,0.10)';
      ctx.beginPath(); ctx.moveTo(w / 2, 0); ctx.lineTo(w / 2 - 150, h); ctx.lineTo(w / 2 + 150, h); ctx.closePath(); ctx.fill();
      // 의자 두 개
      [[w * 0.34, 'rgba(30,20,26,0.9)'], [w * 0.64, 'rgba(40,26,32,0.9)']].forEach((p2) => {
        ctx.fillStyle = p2[1];
        ctx.beginPath(); ctx.arc(p2[0], 200, 26, 0, 6.2832); ctx.fill();
        ctx.fillRect(p2[0] - 30, 220, 60, 84);
      });
      // 탁자 · 마이크
      ctx.fillStyle = 'rgba(90,60,50,0.9)'; ctx.fillRect(w / 2 - 60, 320, 120, 12);
      ctx.strokeStyle = 'rgba(220,220,230,0.7)'; ctx.lineWidth = 3;
      ctx.beginPath(); ctx.moveTo(w / 2, 320); ctx.lineTo(w / 2 + 14, 292); ctx.stroke();
      ctx.beginPath(); ctx.arc(w / 2 + 16, 288, 7, 0, 6.2832); ctx.stroke();
      // 배경 선반 위 포피 인형
      ctx.save(); ctx.globalAlpha = 0.55;
      Art.drawPoppyDoll(ctx, w - 90, 150, 42, false, false);
      ctx.restore();
      T('PLAYTIME CO. · HR INTERVIEW', 40, 44, 15, 'rgba(255,210,230,0.8)', 'monospace');
      T('STELLA GREYBER', 40, h - 26, 13, 'rgba(255,220,235,0.7)', 'monospace');
    } else {
      // 최종 기록 — 연구실 + 문 두드리는 소리
      ctx.fillStyle = '#0a0c10'; ctx.fillRect(0, 0, w, h);
      if (scene >= 3) {
        const shake = scene >= 4 ? Math.sin(t * 22) * 5 : Math.sin(t * 9) * 2;
        ctx.save(); ctx.translate(shake, 0);
        ctx.fillStyle = 'rgba(120,20,20,0.18)'; ctx.fillRect(0, 0, w, h);
        ctx.restore();
        ctx.fillStyle = 'rgba(255,60,50,0.14)';
        ctx.beginPath(); ctx.arc(w / 2, h / 2, 200 + Math.sin(t * 6) * 20, 0, 6.2832); ctx.fill();
      }
      // 문
      ctx.fillStyle = '#16181c'; ctx.fillRect(w / 2 - 90, 90, 180, 250);
      ctx.strokeStyle = 'rgba(120,130,140,0.5)'; ctx.lineWidth = 3;
      ctx.strokeRect(w / 2 - 90, 90, 180, 250);
      ctx.fillStyle = 'rgba(255,190,120,0.18)';
      ctx.fillRect(w / 2 - 90, 330, 180, 10);
      // 터미널 텍스트
      T('EXP:1006 // OBSERVED', 40, 60, 12, 'rgba(120,220,170,0.7)', 'monospace');
      T('COORDINATION: OK', 40, 78, 12, 'rgba(120,220,170,0.5)', 'monospace');
      T('CONTAINMENT: MISSING', 40, 96, 12, 'rgba(255,110,100,0.7)', 'monospace');
      T('REC ●', w - 90, 44, 13, 'rgba(255,80,70,0.85)', 'monospace');
      // 문 뒤 실루엣
      if (scene >= 4) {
        ctx.save(); ctx.globalAlpha = 0.85;
        Art.drawHuggyHead(ctx, w / 2, 200, 52, { body: false });
        ctx.restore();
      }
    }
    ctx.restore();
    // 정적 · 스캔라인
    const img = ctx.getImageData(0, 0, w, h);
    const d = img.data;
    const amt = 0.10 + (tapeColor === 'gray' ? 0.06 : 0);
    for (let i = 0; i < d.length; i += 4) {
      if (Math.random() < amt) {
        const n = (Math.random() - 0.5) * 70;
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
    ctx.font = '600 13px "JetBrains Mono",monospace';
    ctx.textAlign = 'left';
    ctx.fillText('▶ PLAY', 20, h - 16);
    ctx.fillText('SP  00:0' + Math.min(9, tapeIdx) + ':12', w - 130, h - 16);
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
  const ALLY_TAG_COL_UI = { '사망': '#9aa0aa', '도망 중': '#ff6a6a', '숨는 중': '#e08080', '지원 중': '#c4a0ff', '수색 중': '#ffd24a', '이동 중': '#78c0ff', '퓨즈 찾는 중': '#5fe6ff', '테이프 찾는 중': '#7af0aa', '퓨즈 장전 중': '#ffb95a', '점검 중': '#8ae896' };
  let rosterCache = '', rosterT = 0;
  function updateAllyRoster(G, dt) {
    rosterT -= dt;
    if (rosterT > 0) return;
    rosterT = 0.18;
    const box = $('ally-roster'), listEl = $('ar-list'), cnt = $('ar-count');
    if (!box || !listEl) return;
    const all = G.allies || [];
    if (!all.length || !G.running || G.paused || G.over) { box.classList.add('hidden'); rosterCache = ''; return; }
    box.classList.remove('hidden');
    const alive = all.filter((a) => a.state !== 'down').length;
    let html = '';
    const show = Math.min(all.length, 8);
    for (let i = 0; i < show; i++) {
      const a = all[i];
      const tag = PT.Game.allyTag ? PT.Game.allyTag(a) : (a.tag || '수색 중');
      const col = ALLY_TAG_COL_UI[tag] || '#ffd24a';
      html += '<div class="ar-row"><i class="ar-dot" style="background:' + (a.color || '#888') + '"></i><span class="ar-name">' + a.name + '</span><span class="ar-tag" style="color:' + col + '">' + tag + '</span></div>';
    }
    if (all.length > show) html += '<div class="ar-more">…외 ' + (all.length - show) + '명</div>';
    if (html !== rosterCache) { rosterCache = html; listEl.innerHTML = html; }
    if (cnt) cnt.textContent = alive + '/' + all.length + ' 생존';
  }
  UI.tick = function (G, dt) {
    updateAllyRoster(G, dt || 0.016);
    // 스태미나
    const sf = $('stam-fill');
    if (sf) { sf.style.width = (G.stamina * 100) + '%'; sf.style.filter = G.exhausted ? 'grayscale(0.6)' : ''; }
    document.body.classList.toggle('running', !!G.isRunning);
    document.body.classList.toggle('crouching', !!G.crouched);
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
    } else {
      if (PT.Renderer && PT.GL3D && PT.Renderer === PT.GL3D) {
        // 타이틀: 3D 공장 외관을 보안 카메라 시점으로 그린다 (CRT 창 너머로 보임)
        try { PT.Renderer.update(PT.G, dt); } catch (e) {}
      } else if (PT.Renderer && PT.Renderer === PT.RC2D && PT.Renderer.updateLobby) {
        // 2D 폴백: 캔버스에 직접 CCTV 공장 외관을 그린다
        try { PT.Renderer.updateLobby(PT.G, dt); } catch (e) {}
      }
      if (!document.getElementById('lobby').classList.contains('hidden')) tickCrtClock();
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
