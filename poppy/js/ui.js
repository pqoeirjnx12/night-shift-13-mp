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
    U.on($('opening-skip'), 'click', (e) => { e.stopPropagation(); UI.skipOpening(); });
    U.on($('opening'), 'click', () => advanceOpening());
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
  const OPENING = [
    {
      scene: 'door', w: 960, h: 540, dur: 6.5, tag: 'PROLOGUE · 2005',
      cap: 'PLAYTIME CO. 폐쇄 10년 후',
      line: '플레이타임 Co. 공장. 10년 전, 직원들이 모두 사라졌다.',
      src: '',
    },
    {
      scene: 'letter', w: 720, h: 920, dur: 6.5, tag: 'PLAYTIME CO. · 소포',
      cap: '문 앞에 놓인 소포',
      line: '택배 상자 하나. 로고가 찍혀 있었다. 안에는 편지 한 장과 오래된 VHS 테이프.',
      src: '',
    },
    {
      scene: 'letter', w: 720, h: 920, dur: 9.5, tag: 'THE LETTER',
      cap: '크레용으로 눌러쓴 편지',
      line: '“EVERYONE THINKS THE STAFF DISAPPEARED 10 YEARS AGO. WE’RE STILL HERE. FIND THE FLOWER.”',
      src: '— 맞춤법이 틀린, 아이의 필체로',
    },
    {
      scene: 'letter', w: 720, h: 920, dur: 6.0, tag: 'THE LETTER',
      cap: '',
      line: '편지 아래엔 붉은 양귀비꽃 그림. 그리고… 마른 붉은 얼룩.',
      src: '',
    },
    {
      scene: 'vhs', w: 960, h: 540, dur: 6.5, vhs: true, tag: 'VINTAGE POPPY COMMERCIAL · VHS',
      cap: '테이프를 돌리자, 30년도 더 된 광고가 흘러나온다',
      line: '“You are about to see the most incredible doll ever invented. Her name is Poppy.”',
      src: '— 그녀는 세계 최초의 진짜 지능을 가진 인형입니다.',
    },
    {
      scene: 'vhs', w: 960, h: 540, dur: 6.5, vhs: true, tag: 'VINTAGE POPPY COMMERCIAL · VHS',
      cap: '',
      line: '“She is the first truly intelligent doll in the world. A little girl can talk to her — and Poppy gives her answers.”',
      src: '— 아이가 말을 걸면, 포피가 대답합니다. 진짜 여자아이처럼.',
    },
    {
      scene: 'vhs', w: 960, h: 540, dur: 5.0, vhs: true, tag: 'VINTAGE POPPY COMMERCIAL · VHS',
      cap: '',
      line: '“Her hair is sturdy and won’t come out when you brush it. And it smells just like a poppy flower.”',
      src: '— 머리카락은 튼튼해서 빗어도 빠지지 않고, 양귀비꽃 냄새가 납니다.',
    },
    {
      scene: 'vhs', w: 960, h: 540, dur: 6.5, vhs: true, tag: 'VINTAGE POPPY COMMERCIAL · VHS',
      cap: '',
      line: '“And if you’ve ever wanted to see how the nation’s favorite toys were created — Playtime Co. is now offering factory tours at just $2.99 a person.”',
      src: '— 가장 마법 같은 장난감 공장에서, 한 시간 동안.',
    },
    {
      scene: 'glitch', w: 960, h: 540, dur: 3.5, vhs: true, tag: 'TRACKING ERROR',
      cap: '',
      line: '…광고가 끊긴다. 테이프 어딘가에 다른 화면이 덧대어져 있다.',
      src: '',
    },
    {
      scene: 'flower', w: 960, h: 540, dur: 6.5, vhs: true, tag: 'FIND THE FLOWER',
      cap: '벽에 그려진 거대한 양귀비꽃',
      line: '편지 속 그림과 똑같은 꽃. …그 꽃 안에 문이 있다.',
      src: 'RUN · GO BACK · STOP · DANGER · TURN AROUND',
    },
    {
      scene: 'black', w: 960, h: 540, dur: 5.0, tag: 'CHAPTER 1 · A TIGHT SQUEEZE',
      cap: '',
      line: '직원들은 아직 거기 있다고 했다. …가 봐야겠다.',
      src: 'PLAYTIME CO. FACTORY · MAIN ENTRANCE',
    },
  ];

  let openSteps = null, openIdx = 0, openTimer = null, openRaf = 0, openDone = null, openT = 0;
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
    $('open-tag').textContent = st.tag || '';
    $('open-caption').textContent = st.cap || '';
    $('open-line').textContent = st.line || '';
    $('open-src').textContent = st.src || '';
    openT = 0;
    cancelAnimationFrame(openRaf);
    const loop = () => {
      openT += 0.033;
      try { drawOpenFrame(cv.getContext('2d'), cv.width, cv.height, st.scene, openT); } catch (e) {}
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
  function endOpening() {
    clearTimeout(openTimer);
    cancelAnimationFrame(openRaf);
    openSteps = null;
    U.show($('opening'), false);
    const cb = openDone;
    openDone = null;
    if (cb) cb();
  }

  function drawOpenFrame(ctx, w, h, scene, t) {
    ctx.clearRect(0, 0, w, h);
    if (scene === 'letter') {
      const c = Art.letterNote();
      ctx.drawImage(c, 0, 0, w, h);
      // 손전등처럼 훑는 빛
      const g = ctx.createRadialGradient(w * (0.3 + Math.sin(t * 0.3) * 0.2), h * 0.3, 40, w * 0.5, h * 0.4, h * 0.9);
      g.addColorStop(0, 'rgba(255,240,200,0.10)');
      g.addColorStop(1, 'rgba(0,0,0,0.45)');
      ctx.fillStyle = g;
      ctx.fillRect(0, 0, w, h);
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
      ctx.fillStyle = '#08090c'; ctx.fillRect(0, 0, w, h);
      // TV 화면 영역
      const vx = w * 0.13, vy = h * 0.14, vw = w * 0.74, vh = h * 0.66;
      const g2 = ctx.createLinearGradient(vx, vy, vx, vy + vh);
      g2.addColorStop(0, '#2a2430'); g2.addColorStop(0.5, '#1a1620'); g2.addColorStop(1, '#100c14');
      ctx.fillStyle = g2; ctx.fillRect(vx, vy, vw, vh);
      // 커튼 · 조명
      ctx.fillStyle = 'rgba(200,160,120,0.10)';
      ctx.beginPath(); ctx.moveTo(vx + vw / 2, vy); ctx.lineTo(vx + vw * 0.24, vy + vh); ctx.lineTo(vx + vw * 0.76, vy + vh); ctx.closePath(); ctx.fill();
      // 포피 인형
      Art.drawPoppyDoll(ctx, vx + vw / 2, vy + vh * 0.66, Math.min(vw, vh) * 0.34, false, true);
      // 자막판
      ctx.fillStyle = 'rgba(240,230,210,0.92)';
      ctx.fillRect(vx + vw * 0.12, vy + vh * 0.06, vw * 0.4, vh * 0.09);
      ctx.fillStyle = '#1a1620';
      ctx.font = '900 ' + Math.round(vh * 0.06) + 'px "Black Han Sans","Jua",sans-serif';
      ctx.textAlign = 'left';
      ctx.fillText('POPPY PLAYTIME', vx + vw * 0.14, vy + vh * 0.125);
      // 스캔라인 · 트래킹
      ctx.fillStyle = 'rgba(0,0,0,0.22)';
      for (let y = vy; y < vy + vh; y += 3) ctx.fillRect(vx, y, vw, 1);
      const bandY = vy + ((t * 90) % vh);
      const tail = ctx.createLinearGradient(0, bandY - 14, 0, bandY + 14);
      tail.addColorStop(0, 'rgba(255,255,255,0)');
      tail.addColorStop(0.5, 'rgba(255,255,255,0.08)');
      tail.addColorStop(1, 'rgba(255,255,255,0)');
      ctx.fillStyle = tail; ctx.fillRect(vx, bandY - 14, vw, 28);
      // 테두리 · 타임코드
      ctx.strokeStyle = 'rgba(255,255,255,0.12)'; ctx.lineWidth = 2;
      ctx.strokeRect(vx, vy, vw, vh);
      ctx.fillStyle = 'rgba(230,240,255,0.6)';
      ctx.font = '600 14px "JetBrains Mono",monospace';
      ctx.fillText('▶ PLAY  SP', vx + 12, vy + vh - 14);
      ctx.textAlign = 'right';
      ctx.fillText('0' + (1 + Math.floor(t / 6)) + ':12', vx + vw - 12, vy + vh - 14);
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
  UI.playTape = function (color, lines, done) {
    tapeColor = color;
    tapeLines = lines || [];
    tapeIdx = 0;
    tapeDone = done;
    U.show($('tape'), true);
    $('tape-label').textContent = 'PLAYTIME VHS · ' + (TAPE_NAMES[color] || '');
    $('tape-who').textContent = '';
    $('tape-en').textContent = '';
    tapeTick();
  };

  function tapeTick() {
    clearTimeout(tapeTimer);
    const line = tapeLines[tapeIdx];
    if (!line) { endTape(); return; }
    $('tape-text').textContent = line.t || '';
    $('tape-who').textContent = line.who || '';
    $('tape-en').textContent = line.en || '';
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
        T('SECURITY ORIENTATION · INTERNAL TAPE 1989', 66, 232, 15, 'rgba(240,235,210,0.75)');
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
      T('1994 · 02:14 AM', 40, h - 26, 12, 'rgba(180,200,220,0.6)', 'monospace');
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
