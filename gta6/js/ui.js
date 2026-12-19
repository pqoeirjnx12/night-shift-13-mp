/* 바이스 6 : 레오니다 — UI/입력/HUD/미니맵 */
(function () {
  const VC6 = window.VC6;
  const U = VC6.U;
  const City = VC6.City;
  const Audio = VC6.Audio;
  const Game = VC6.Game;
  const Net = VC6.Net;
  const G = VC6.G;
  const $ = (id) => document.getElementById(id);
  const UI = (VC6.UI = {});

  const SET_KEY = 'vc6_settings_v1';
  let settings = { sens: 1, music: 0.5, sfx: 0.6, touch: 'auto', gfx: 'auto', name: '규민' };
  let mode = 'solo', roomCode = '';
  let renderer = null, canvasEl = null, qScale = 1, curFps = 60;
  let fpsAcc = 0, fpsN = 0, hudT = 0, rotateDismissed = false, chatOpen = false, chatUnread = 0, netWaitCancel = null;
  let lastHud = {};
  let ctxSig = '', ctxActions = [], dialogNpc = null;
  const bubPool = [];
  const HINT_PC = 'WASD 이동 · E 탑승/상호작용 · 마우스 조준+클릭 발사 · 1~0 · - = [ ] 무기 · Q 무기 휠 · R 재장전 · B 라디오 · M 스마트폰 · Shift 부스트 · Space 점프/드리프트 · Enter 채팅';
  const HINT_MOBILE = '왼쪽 드래그 이동 · 오른쪽 드래그 시점 · FIRE / JUMP / 상황 버튼 · 무기 버튼 길게 = 무기 휠 · 상황 칩을 탭하면 탑승·대화';
  const joy = { active: false, id: null, ox: 0, oy: 0, dx: 0, dy: 0 };
  const look = { active: false, id: null, x: 0, y: 0 };

  function isTouchDevice() {
    return ('ontouchstart' in window) || navigator.maxTouchPoints > 0 || (window.matchMedia && matchMedia('(pointer: coarse)').matches);
  }

  // ================= 설정 =================
  function loadSettings() {
    try {
      const s = JSON.parse(localStorage.getItem(SET_KEY) || '{}');
      Object.assign(settings, s);
    } catch (e) {}
    if (!['auto', '3d', '2d'].includes(settings.gfx)) settings.gfx = 'auto';
    if (!['auto', 'on', 'off'].includes(settings.touch)) settings.touch = 'auto';
  }
  function saveSettings() {
    try { localStorage.setItem(SET_KEY, JSON.stringify(settings)); } catch (e) {}
  }
  function applySettings() {
    Audio.setMusicVol(settings.music);
    Audio.setSfxVol(settings.sfx);
    Audio.setMusic(true);
    $('lobby-sens').value = settings.sens; $('lobby-sens-val').textContent = Number(settings.sens).toFixed(1);
    $('set-sens').value = settings.sens; $('sens-val').textContent = Number(settings.sens).toFixed(1);
    $('set-music').value = settings.music; $('set-sfx').value = settings.sfx;
    const touchOn = settings.touch === 'on' ? true : settings.touch === 'off' ? false : isTouchDevice();
    document.body.classList.toggle('touch-on', touchOn);
    const tb = $('set-touch');
    tb.textContent = settings.touch === 'auto' ? '자동' : settings.touch === 'on' ? '켜짐' : '꺼짐';
    tb.classList.toggle('on', touchOn);
    $('lobby-name').value = settings.name || '규민';
    document.querySelectorAll('#seg-gfx button').forEach((b) => b.classList.toggle('on', b.dataset.g === settings.gfx));
  }

  // ================= 렌더러 설정 =================
  function setupRenderer() {
    const stage = $('stage');
    if (canvasEl) canvasEl.remove();
    const makeCanvas = () => {
      canvasEl = document.createElement('canvas');
      canvasEl.id = 'view';
      stage.appendChild(canvasEl);
      bindCanvas(canvasEl);
    };
    const want3d = settings.gfx === '2d' ? false : settings.gfx === '3d' ? VC6.Renderer3D.available() : VC6.Renderer3D.available();
    let ok = false;
    if (want3d) {
      makeCanvas();
      try {
        VC6.Renderer3D.init(canvasEl);
        renderer = VC6.Renderer3D; G.renderMode = '3d'; ok = true;
      } catch (e) { console.warn('WebGL 초기화 실패 → 2D 폴백:', e && e.message); }
    }
    if (!ok) {
      if (canvasEl) canvasEl.remove();
      makeCanvas();
      try {
        VC6.Renderer2D.init(canvasEl);
        renderer = VC6.Renderer2D; G.renderMode = '2d'; ok = true;
      } catch (e) { console.error('2D 렌더러 초기화 실패', e); }
    }
    VC6.Renderer = renderer;
    qScale = 1;
    const st = $('gfx-status');
    if (G.renderMode === '3d') {
      st.textContent = '🖥 3D WebGL 렌더링'; st.className = 'gfx-status ok';
      $('set-gfx-info').textContent = '3D WebGL';
    } else {
      st.textContent = '🧭 2D 폴백 모드 (3D는 사파리·크롬 웹 링크에서)'; st.className = 'gfx-status fb';
      $('set-gfx-info').textContent = '2D 폴백 (탑다운)';
    }
  }

  // ================= 토스트 / 채팅 =================
  UI.toast = function (text, kind) {
    const box = $('toasts');
    if (!box) return;
    const el = document.createElement('div');
    el.className = 'toast ' + (kind || 'info');
    el.textContent = text;
    box.appendChild(el);
    while (box.children.length > 3) box.removeChild(box.firstChild);
    setTimeout(() => { el.classList.add('out'); setTimeout(() => el.remove(), 380); }, 2200);
  };
  function lobbyToast(text) { UI.toast(text, 'warn'); }

  UI.addChat = function (text, cls) {
    const log = $('chat-log');
    if (!log) return;
    const el = document.createElement('div');
    el.className = 'chat-msg ' + (cls || 'other');
    el.textContent = text;
    log.appendChild(el);
    while (log.children.length > 60) log.removeChild(log.firstChild);
    log.scrollTop = log.scrollHeight;
    if (!chatOpen && cls !== 'me' && cls !== 'sys') {
      $('chat-dot').classList.remove('hidden');
      chatUnread++;
    }
  };
  function toggleChat(force) {
    chatOpen = force != null ? force : !chatOpen;
    $('chat-panel').classList.toggle('hidden', !chatOpen);
    if (chatOpen) {
      $('chat-dot').classList.add('hidden');
      updateChatInvite();
      setTimeout(() => { if (!isTouchDevice()) $('chat-input').focus(); }, 30);
    } else {
      $('chat-input').blur();
    }
  }
  function updateChatInvite() {
    const box = $('chat-invite');
    if (!box) return;
    if (Net.connected && Net.room) {
      const link = Net.inviteLink();
      if (link) {
        box.innerHTML = '방 코드 <b>' + U.esc(Net.room) + '</b> · 이 링크를 보내면 같은 방에 입장!<br><button id="chat-copy-btn">🔗 초대 링크 복사</button><div class="invite-link">' + U.esc(link) + '</div>';
        $('chat-copy-btn').onclick = () => copyText(link, '초대 링크를 복사했어요!');
      } else {
        box.innerHTML = '방 코드 <b>' + U.esc(Net.room) + '</b> — 친구 초대 링크는 웹(GitHub Pages) 버전에서 동작해요.';
      }
    } else {
      box.innerHTML = '혼자 플레이 중 · 로비에서 <b>방 만들기</b>로 친구를 초대할 수 있어요.';
    }
  }
  function copyText(text, okMsg) {
    const done = () => UI.toast(okMsg || '복사했어요!', 'good');
    const showManual = () => {
      let el = document.getElementById('copyshow');
      if (!el) {
        el = document.createElement('div');
        el.id = 'copyshow'; el.className = 'copyshow';
        document.getElementById('app').appendChild(el);
      }
      el.innerHTML = '<b>이 링크를 길게 눌러 복사하세요</b><code></code><button class="xbtn" aria-label="닫기">✕</button><span>앱 화면에서는 자동 복사가 막혀 있어요 · 링크를 꾹 눌러 선택하세요</span>';
      el.querySelector('code').textContent = text;
      el.querySelector('button').addEventListener('click', () => el.classList.add('hidden'));
      el.classList.remove('hidden');
      try {
        const r = document.createRange();
        r.selectNodeContents(el.querySelector('code'));
        const sel = window.getSelection(); sel.removeAllRanges(); sel.addRange(r);
      } catch (e) {}
    };
    const fallback = () => {
      try {
        const ta = document.createElement('textarea');
        ta.value = text; ta.style.position = 'fixed'; ta.style.opacity = '0';
        document.body.appendChild(ta); ta.select();
        const ok = document.execCommand('copy');
        ta.remove();
        if (ok) done(); else showManual();
      } catch (e) { showManual(); }
    };
    if (navigator.clipboard && navigator.clipboard.writeText) {
      navigator.clipboard.writeText(text).then(done).catch(fallback);
    } else fallback();
  }

  // ================= 로비 =================
  function setMode(m) {
    mode = m;
    document.querySelectorAll('.mtab').forEach((b) => b.classList.toggle('active', b.dataset.mode === m));
    $('row-room').classList.toggle('hidden', m !== 'join');
    $('row-host-note').classList.toggle('hidden', m !== 'host');
    $('row-join-note').classList.toggle('hidden', m !== 'join');
    if (m === 'host' && !$('lobby-room').value) $('lobby-room').value = Net.genCode();
    if (m === 'join' && Net.pending && !$('lobby-room').value) $('lobby-room').value = Net.pending;
    $('btn-start').innerHTML = m === 'solo' ? '게임 시작 <span>▶</span>' : m === 'host' ? '방 만들고 시작 <span>▶</span>' : '방 입장하고 시작 <span>▶</span>';
  }

  function showNetWait(text) { $('net-wait-text').textContent = text; $('net-wait').classList.remove('hidden'); }
  function hideNetWait() { $('net-wait').classList.add('hidden'); netWaitCancel = null; }

  UI.startGame = function (opts) {
    opts = opts || {};
    const m = opts.mode || mode;
    const name = String(opts.name || $('lobby-name').value || '규민').trim().slice(0, 12) || '규민';
    settings.name = name; saveSettings();
    try { localStorage.setItem('vc6_name', name); } catch (e) {}
    Audio.unlock();
    Audio.play('click');
    Game.stop();
    Game.resetRun();
    G.player.name = name;
    Net.localName = name;
    const begin = () => {
      $('lobby').classList.add('hidden');
      $('hud').classList.remove('hidden');
      Game.start();
      updateChatInvite();
      checkRotateHint();
      UI.toast('🏝 금색 마커에서 스토리 시작 — 해변의 현금 수송차를 노려라', 'mission');
      showHint(7000);
      if (Net.connected && Net.room) {
        UI.toast('📡 방 코드 ' + Net.room + ' — 💬를 눌러 친구를 초대하세요!', 'mission');
        $('mm-room').textContent = '방 ' + Net.room;
        $('mm-room').classList.remove('hidden');
        $('set-room').textContent = Net.room;
        $('btn-copy-invite').classList.toggle('hidden', !Net.inviteLink());
      } else {
        $('mm-room').classList.add('hidden');
        $('btn-copy-invite').classList.add('hidden');
        $('set-room').textContent = '—';
      }
    };
    if (m === 'solo') {
      Net.leave();
      G.player.name = name; Net.localName = name;
      begin();
      return;
    }
    if (m === 'host') {
      const code = String(opts.room || $('lobby-room').value || '').trim().toUpperCase().slice(0, 6) || Net.genCode();
      $('lobby-room').value = code;
      showNetWait('방을 만드는 중… (' + code + ')');
      let cancelled = false;
      netWaitCancel = () => { cancelled = true; Net.leave(); hideNetWait(); UI.toast('방 만들기를 취소했어요', 'info'); };
      Net.host(code, name, (err) => {
        if (cancelled) return;
        hideNetWait();
        if (err) { lobbyToast(err); return; }
        G.player.name = name; Net.localName = name;
        begin();
        if (Net.local) UI.toast('같은 기기(탭) 모드로 방을 열었어요 — 웹에서 친구와 연결됩니다', 'info');
      });
      return;
    }
    // join
    const code = String(opts.room || $('lobby-room').value || Net.pending || '').trim().toUpperCase().slice(0, 6);
    if (!code) { lobbyToast('방 코드를 입력해 주세요'); return; }
    showNetWait('방 ' + code + '에 입장하는 중…');
    let cancelled = false;
    netWaitCancel = () => { cancelled = true; Net.leave(); hideNetWait(); UI.toast('입장을 취소했어요', 'info'); };
    Net.join(code, name, (err) => {
      if (cancelled) return;
      hideNetWait();
      if (err) { lobbyToast(err); return; }
      G.player.name = name; Net.localName = name;
      begin();
    });
  };

  function backToLobby() {
    Game.stop();
    Net.leave();
    Audio.stopLoops();
    if (wheelOpen) closeWheel();
    $('pause').classList.add('hidden');
    $('hud').classList.add('hidden');
    $('chat-panel').classList.add('hidden'); chatOpen = false;
    $('death-overlay').classList.add('hidden');
    $('lobby').classList.remove('hidden');
    document.body.classList.remove('in-car');
    closeNpcDialog();
    ctxSig = ''; const ctxEl = $('ctx'); if (ctxEl) ctxEl.innerHTML = '';
    hideBubbles();
    Game.resetRun();
    lastHud = {};
  }

  // ================= 일시정지 =================
  function setPaused(p) {
    if (!G.started) return;
    G.paused = p;
    $('pause').classList.toggle('hidden', !p);
    if (p) { updateChatInvite(); G.input.mx = G.input.mz = 0; G.keys = {}; }
  }

  function toggleFullscreen() {
    const el = $('app');
    const req = el.requestFullscreen || el.webkitRequestFullscreen;
    if (!req) {
      UI.toast('이 브라우저는 전체화면 버튼이 없어요. 아이폰은 공유 → "홈 화면에 추가"로 열면 꽉 찬 화면이 돼요', 'info');
      return;
    }
    if (document.fullscreenElement || document.webkitFullscreenElement) {
      (document.exitFullscreen || document.webkitExitFullscreen).call(document);
      return;
    }
    try {
      const p = req.call(el);
      if (p && p.then) {
        p.then(() => {
          try { if (screen.orientation && screen.orientation.lock) screen.orientation.lock('landscape').catch(() => {}); } catch (e) {}
        }).catch(() => UI.toast('전체화면이 허용되지 않았어요. 아이폰은 "홈 화면에 추가"로 꽉 찬 화면으로 열 수 있어요', 'info'));
      }
    } catch (e) { UI.toast('전체화면을 켤 수 없어요', 'info'); }
  }

  function checkRotateHint() {
    const rh = $('rotate-hint');
    const portrait = window.innerHeight > window.innerWidth;
    const show = G.started && (isTouchDevice() || document.body.classList.contains('touch-on')) && portrait && !rotateDismissed && !document.fullscreenElement;
    rh.classList.toggle('hidden', !show);
  }

  // ================= 키보드 =================
  function typing() {
    const a = document.activeElement;
    return a && (a.tagName === 'INPUT' || a.tagName === 'TEXTAREA');
  }
  function bindKeys() {
    window.addEventListener('keydown', (e) => {
      if (e.defaultPrevented) return;
      if (typing()) {
        if (e.code === 'Enter' && document.activeElement.id === 'chat-input') { sendChat(); }
        if (e.code === 'Escape') { document.activeElement.blur(); if (chatOpen) toggleChat(false); }
        return;
      }
      if (G.started && !G.paused) {
        if (G.uiLock) {
          if (e.code === 'Escape') { e.preventDefault(); if (VC6.Sandbox) VC6.Sandbox.closePanel(), VC6.Sandbox.closePhone(); return; }
          if (e.code === 'KeyM' && !e.repeat && VC6.Sandbox) { e.preventDefault(); VC6.Sandbox.togglePhone(); return; }
          return;
        }
        if (e.code === 'Escape') { e.preventDefault(); if (dialogNpc) { closeNpcDialog(); return; } setPaused(true); return; }
        if (e.code === 'Enter') { e.preventDefault(); toggleChat(true); return; }
        if (e.code === 'KeyV') { toggleSound(); return; }
        if (!e.repeat) {
          if (e.code === 'KeyE' || e.code === 'KeyX') Game.tryContext();
          else if (e.code === 'KeyR') Game.startReload();
          else if (e.code === 'KeyF') { G.input.fireTap = true; G.keys['KeyF'] = true; }
          else if (/^Digit[0-9]$/.test(e.code)) { const dg = parseInt(e.code.slice(5), 10); selectWeapon(dg === 0 ? 9 : dg - 1); }
          else if (e.code === 'Minus') selectWeapon(10);
          else if (e.code === 'Equal') selectWeapon(11);
          else if (e.code === 'BracketLeft') selectWeapon(12);
          else if (e.code === 'BracketRight') selectWeapon(13);
          else if (e.code === 'KeyQ' || e.code === 'Tab') { e.preventDefault(); openWheel(); }
          else if (e.code === 'KeyB') toggleRadio();
          else if (e.code === 'KeyN') { const n = Audio.nextStation(); if (Audio.radio.on) UI.toast('📻 스테이션 — ' + n, 'info'); }
          else if (e.code === 'KeyM') { if (VC6.Sandbox) VC6.Sandbox.togglePhone(); }
        }
        if (['Space', 'ArrowUp', 'ArrowDown', 'ArrowLeft', 'ArrowRight', 'Tab'].includes(e.code)) e.preventDefault();
        G.keys[e.code] = true;
      } else if (G.started && G.paused) {
        if (e.code === 'Escape') setPaused(false);
      }
    });
    window.addEventListener('keyup', (e) => {
      G.keys[e.code] = false;
      if ((e.code === 'KeyQ' || e.code === 'Tab') && wheelOpen) closeWheel();
    });
    window.addEventListener('blur', () => { G.keys = {}; G.input.mx = G.input.mz = 0; G.input.gas = G.input.brake = 0; });
  }
  function cycleWeapon(dir) {
    const p = G.player; if (!p) return;
    const n = VC6.WEAPONS.length;
    selectWeapon((p.weapon + (dir || 1) + n) % n);
  }
  function selectWeapon(i) {
    const p = G.player; if (!p) return;
    const W = VC6.WEAPONS;
    if (i < 0 || i >= W.length) return;
    if (p.weapon === i) return;
    p.weapon = i; p.reloading = false; p.reloadT = 0;
    p.emptyToastT = -9;
    Audio.play('click', { vol: 0.4 });
    if (wheelOpen) syncWheel();
  }

  // ================= 무기 휠 =================
  let wheelOpen = false;
  function wheelKeyLabel(i) {
    if (i < 9) return String(i + 1);
    if (i === 9) return '0';
    return ['-', '=', '[', ']'][i - 10] || '';
  }
  function buildWheel() {
    const wrap = $('ww-items');
    if (!wrap) return;
    wrap.innerHTML = '';
    const W = VC6.WEAPONS, n = W.length;
    const many = n > 10;
    const wheelEl = $('weapon-wheel');
    if (wheelEl) wheelEl.classList.toggle('many', many);
    W.forEach((w, i) => {
      const b = document.createElement('button');
      b.className = 'ww-item';
      b.dataset.i = String(i);
      const ang = (-Math.PI / 2) + (i / n) * Math.PI * 2;
      const small = Math.min(window.innerWidth, window.innerHeight) < 620 || window.innerWidth < 700;
      const R = many ? (small ? 120 : 164) : (small ? 98 : 116);
      b.style.left = (Math.cos(ang) * R).toFixed(1) + 'px';
      b.style.top = (Math.sin(ang) * R).toFixed(1) + 'px';
      b.innerHTML = '<span class="ww-key">' + wheelKeyLabel(i) + '</span><span class="ww-ico">' + (w.icon || '🔫') + '</span><span class="ww-nm">' + w.name + '</span>';
      b.addEventListener('pointerdown', (e) => {
        e.preventDefault(); e.stopPropagation();
        selectWeapon(i);
        if (G.input) G.input.fire = false;
        closeWheel();
      });
      wrap.appendChild(b);
    });
    syncWheel();
  }
  function syncWheel() {
    const p = G.player; if (!p) return;
    document.querySelectorAll('#ww-items .ww-item').forEach((b) => {
      b.classList.toggle('cur', parseInt(b.dataset.i, 10) === p.weapon);
    });
    const cur = $('ww-cur');
    if (cur) cur.textContent = VC6.WEAPONS[p.weapon].name;
  }
  function openWheel() {
    if (!G.started || G.paused || !G.player || G.player.dead) return;
    wheelOpen = true;
    buildWheel();
    $('weapon-wheel').classList.remove('hidden');
    Audio.play('click', { vol: 0.2 });
  }
  function closeWheel() {
    wheelOpen = false;
    const el = $('weapon-wheel');
    if (el) el.classList.add('hidden');
  }

  // ================= 라디오 =================
  function toggleRadio() {
    if (!Audio.ctx) Audio.unlock();
    const on = !Audio.radio.on;
    Audio.setRadio(on);
    document.querySelectorAll('#btn-radio, #btn-radio2').forEach((b) => b.classList.toggle('on', on));
    $('radio-dot').classList.toggle('hidden', !on);
    const st = Audio.STATIONS[Audio.radio.station % Audio.STATIONS.length];
    UI.toast(on ? '📻 라디오 ON — ' + st.name : '📻 라디오 OFF', 'info');
  }

  // ================= 캔버스 포인터 (터치 조이스틱/시점, 마우스 조준) =================
  function bindCanvas(cv) {
    cv.addEventListener('pointerdown', (e) => {
      if (!G.started || G.paused) return;
      if (e.pointerType === 'mouse') {
        if (e.button === 0) {
          G.pointer.active = true; G.pointer.x = e.clientX; G.pointer.y = e.clientY; G.pointer.movedT = G.t;
          G.input.fireTap = true;
          if (!G.player || !G.player.inCar) G.pointer.down = true;
        }
        return;
      }
      // 터치: 오른쪽 화면 = 시점 회전
      if (e.clientX > window.innerWidth * 0.42 && !look.active) {
        look.active = true; look.id = e.pointerId; look.x = e.clientX; look.y = e.clientY;
        try { cv.setPointerCapture(e.pointerId); } catch (err) {}
      }
    });
    cv.addEventListener('pointermove', (e) => {
      if (e.pointerType === 'mouse') {
        G.pointer.active = true; G.pointer.x = e.clientX; G.pointer.y = e.clientY; G.pointer.movedT = G.t;
        return;
      }
      if (look.active && e.pointerId === look.id) {
        const dx = e.clientX - look.x, dy = e.clientY - look.y;
        look.x = e.clientX; look.y = e.clientY;
        if (G.renderMode === '3d') {
          G.cam.yaw += dx * 0.0062 * settings.sens;
          G.cam.elev = U.clamp(G.cam.elev - dy * 0.0032 * settings.sens, 0.08, 0.9);
          G.cam.lastManual = G.t;
        }
      }
    });
    const up = (e) => {
      if (e.pointerType === 'mouse') { if (e.button === 0) G.pointer.down = false; return; }
      if (look.active && e.pointerId === look.id) look.active = false;
    };
    cv.addEventListener('pointerup', up);
    cv.addEventListener('pointercancel', up);
    cv.addEventListener('contextmenu', (e) => e.preventDefault());
  }

  // 상황 버튼: 프롬프트(차량·미션) → 없으면 근처 NPC 대화 → 그래도 없으면 기본
  function uiCtxAction() {
    const p = G.player; if (!p || p.dead) return;
    if (Game.getPrompt()) { Game.tryContext(); return; }
    if (!p.inCar && Game.nearestTalkableNPC) {
      const q = Game.nearestTalkableNPC(3.2);
      if (q) { openNpcDialog(q); return; }
    }
    Game.tryContext();
  }

  function bindTouch() {
    const zone = $('joyzone'), joyEl = $('joy'), knob = $('joy-knob');
    const R = 44;
    const setKnob = () => { knob.style.transform = 'translate(' + (joy.dx * R) + 'px,' + (joy.dy * R) + 'px)'; };
    zone.addEventListener('pointerdown', (e) => {
      if (!G.started || G.paused) return;
      e.preventDefault();
      joy.active = true; joy.id = e.pointerId; joy.ox = e.clientX; joy.oy = e.clientY; joy.dx = joy.dy = 0;
      joyEl.style.left = e.clientX + 'px'; joyEl.style.top = e.clientY + 'px';
      joyEl.classList.remove('hidden'); setKnob();
      try { zone.setPointerCapture(e.pointerId); } catch (err) {}
    });
    zone.addEventListener('pointermove', (e) => {
      if (!joy.active || e.pointerId !== joy.id) return;
      let dx = e.clientX - joy.ox, dy = e.clientY - joy.oy;
      const d = Math.hypot(dx, dy);
      const maxR = 44;
      if (d > maxR) { dx = (dx / d) * maxR; dy = (dy / d) * maxR; }
      joy.dx = dx / maxR; joy.dy = dy / maxR;
      setKnob();
      G.input.mx = joy.dx;
      G.input.mz = -joy.dy;
    });
    const end = (e) => {
      if (!joy.active || (e && e.pointerId !== joy.id)) return;
      joy.active = false; joyEl.classList.add('hidden');
      G.input.mx = 0; G.input.mz = 0;
    };
    zone.addEventListener('pointerup', end);
    zone.addEventListener('pointercancel', end);
    zone.addEventListener('lostpointercapture', end);

    // 홀드 버튼들
    const hold = (id, on, off) => {
      const el = $(id);
      if (!el) return;
      const down = (e) => { e.preventDefault(); e.stopPropagation(); el.classList.add('on'); on && on(e); try { el.setPointerCapture(e.pointerId); } catch (err) {} };
      const up = (e) => { el.classList.remove('on'); off && off(e); };
      el.addEventListener('pointerdown', down);
      el.addEventListener('pointerup', up);
      el.addEventListener('pointercancel', up);
      el.addEventListener('lostpointercapture', up);
    };
    hold('btn-gas', () => { G.input.gas = 1; }, () => { G.input.gas = 0; });
    hold('btn-brake', () => { G.input.brake = 1; }, () => { G.input.brake = 0; });
    hold('btn-left', () => { G.input.steer = -1; }, () => { if (G.input.steer < 0) G.input.steer = 0; });
    hold('btn-right', () => { G.input.steer = 1; }, () => { if (G.input.steer > 0) G.input.steer = 0; });
    hold('btn-boost', () => { G.input.boost = true; }, () => { G.input.boost = false; });
    hold('btn-drift', () => { G.input.drift = true; }, () => { G.input.drift = false; });
    hold('btn-fire', () => { G.input.fire = true; }, () => { G.input.fire = false; });
    hold('btn-fire2', () => { G.input.fire = true; }, () => { G.input.fire = false; });
    hold('btn-jump', () => { G.input.jump = true; }, null);
    hold('btn-roll', () => { G.input.roll = true; }, null);
    hold('btn-cover', () => { G.input.cover = true; }, () => { G.input.cover = false; });
    if ($('btn-hero')) $('btn-hero').addEventListener('click', (e) => { e.preventDefault(); Game.switchHero(); });
    hold('btn-ctx', () => { uiCtxAction(); }, null);
    hold('btn-exit', () => { Game.tryContext(); }, null);
    // 무기 버튼: 짧은 탭 = 다음 무기, 길게 누르면 무기 휠
    const wbtn = $('btn-weapon');
    if (wbtn) {
      let wTimer = 0, wLong = false;
      const wDown = (e) => {
        e.preventDefault(); e.stopPropagation();
        wbtn.classList.add('on');
        wLong = false;
        wTimer = setTimeout(() => { wLong = true; openWheel(); }, 300);
      };
      const wUp = () => {
        wbtn.classList.remove('on');
        if (wTimer) { clearTimeout(wTimer); wTimer = 0; }
        if (!wLong) cycleWeapon(1);
      };
      wbtn.addEventListener('pointerdown', wDown);
      wbtn.addEventListener('pointerup', wUp);
      wbtn.addEventListener('pointercancel', wUp);
      wbtn.addEventListener('lostpointercapture', wUp);
    }
    {
      const rb = $('btn-radio2');
      if (rb) {
        let rT = 0, rLong = false;
        rb.addEventListener('pointerdown', (e) => {
          e.preventDefault(); e.stopPropagation();
          rLong = false;
          rT = setTimeout(() => { rLong = true; const n = Audio.nextStation(); UI.toast('📻 스테이션 — ' + n, 'info'); }, 340);
        });
        const rUp = () => { if (rT) { clearTimeout(rT); rT = 0; } if (!rLong) toggleRadio(); };
        rb.addEventListener('pointerup', rUp);
        rb.addEventListener('pointercancel', rUp);
        rb.addEventListener('lostpointercapture', rUp);
      }
    }
  }

  // ================= HUD =================
  function updateHUD(dt) {
    const p = G.player;
    if (!p) return;
    hudT -= dt;
    if (hudT <= 0) {
      hudT = 0.12;
      const money = U.money(p.money);
      if (lastHud.money !== money) { $('hud-money').textContent = money; lastHud.money = money; }
      const tod = Game.todInfo(G.phase);
      const wx = (G.weather && G.weather.rain) || 0;
      const todTxt = tod.icon + ' ' + tod.name + (wx > 0.55 ? ' · 🌧 폭우' : wx > 0.2 ? ' · 🌧 비' : '');
      if (lastHud.tod !== todTxt) { $('hud-tod').textContent = todTxt; lastHud.tod = todTxt; }
      const heroName = (VC6.HEROES && VC6.HEROES[G.activeHero]) ? VC6.HEROES[G.activeHero].name : '';
      const zone = City.zoneAt(p.inCar ? p.inCar.x : p.x, p.inCar ? p.inCar.z : p.z) + (heroName ? ' · ' + heroName : '');
      if (lastHud.zone !== zone) { $('hud-zone').textContent = zone; lastHud.zone = zone; }
      const people = '👥 ' + Math.min(30, Game.countPeople()) + '명';
      if (lastHud.people !== people) { $('hud-people').textContent = people; lastHud.people = people; }
      // 시계 · 요일 · 날씨 (NeonBay2 글래스 시계)
      const hourV = (((G.phase % 1) + 1) % 1) * 24;
      const hh = Math.floor(hourV), mm = Math.floor((hourV - hh) * 60);
      const clockTxt = (hh < 10 ? '0' : '') + hh + ':' + (mm < 10 ? '0' : '') + mm;
      if (lastHud.clock !== clockTxt) { const ct = $('hud-time'); if (ct) ct.textContent = clockTxt; lastHud.clock = clockTxt; }
      const dow = ['일', '월', '화', '수', '목', '금', '토'][new Date().getDay()];
      const wName = wx > 0.55 ? '폭우' : wx > 0.2 ? '비' : '맑음';
      const dayTxt = dow + '요일 · ' + wName;
      if (lastHud.day !== dayTxt) { const cd = $('hud-day'); if (cd) cd.textContent = dayTxt; lastHud.day = dayTxt; }
      // 속도계 (차량 탑승 중 하단 중앙)
      const spdEl = $('speedo');
      if (spdEl) {
        const drv = !!p.inCar;
        spdEl.classList.toggle('hidden', !drv);
        if (drv) { const sv = Math.round(Math.hypot(p.inCar.vx || 0, p.inCar.vz || 0) * 3.6); $('spd-val').textContent = String(sv); }
      }
      // 수배 별
      const stars = p.stars;
      if (lastHud.stars !== stars) {
        document.querySelectorAll('#wanted .wstar').forEach((s, i) => s.classList.toggle('on', i < stars));
        lastHud.stars = stars;
      }
      const evading = stars > 0 && p.evadeT > 0.8;
      $('wanted').classList.toggle('blink', evading);
      const searching = stars > 0 && (G.searchT || 0) > 3 && G.people.some((q) => q.alive && q.kind === 'cop' && q.state === 'search');
      let wl = stars > 0 ? (searching ? '🚔 수색 중 — 시야를 벗어나라' : evading ? '추격 회피 중… ' + Math.max(0, Math.ceil(9 - p.evadeT)) + 's' : '수배 추격 중!') : '';
      if (VC6.G.heli) wl = (wl ? wl + ' · ' : '') + '🚁 헬기';
      if (G.witnessCalling > 0) wl = (wl ? wl + ' · ' : '') + '📞 신고 중 ' + G.witnessCalling;
      else if (G.witness > 0) wl = (wl ? wl + ' · ' : '') + '👁 목격자 ' + G.witness;
      if (lastHud.wl !== wl) { $('wanted-label').textContent = wl; lastHud.wl = wl; }
      // 미션 트래커
      updateMissionTracker(p);
      // 무기 표시
      const w = VC6.WEAPONS[p.weapon];
      const inCar = !!p.inCar;
      const wi = $('weapon-ind');
      wi.style.display = p.dead || inCar ? 'none' : 'flex';
      if (!p.dead && !inCar) {
        $('wi-name').textContent = w.name;
        $('wi-ammo').textContent = w.melee ? '∞' : (p.reloading ? '재장전…' : (w.proj ? p.mag[p.weapon] + '개' : p.mag[p.weapon] + ' / ∞'));
        $('t-weapon-name').textContent = w.name;
        if (wheelOpen) syncWheel();
      }
      // 체력 바
      const hpPct = Math.max(0, Math.min(1, p.hp / p.maxHp));
      const hpBar = $('hp-bar');
      if (hpBar) {
        hpBar.style.width = Math.round(hpPct * 100) + '%';
        $('hp-wrap').classList.toggle('low', hpPct < 0.34);
        $('hp-num').textContent = String(Math.max(0, Math.round(p.hp)));
      }
      // 기력(수영) 바
      const stW = $('st-wrap');
      if (stW) {
        const sk = p.stamina == null ? 1 : p.stamina / 100;
        const show = (p.swim || sk < 0.995) && !p.dead;
        stW.classList.toggle('hidden', !show);
        if (show) {
          $('st-bar').style.width = Math.round(Math.max(0, sk) * 100) + '%';
          $('st-num').textContent = String(Math.max(0, Math.round(p.stamina)));
          stW.classList.toggle('low', sk < 0.3);
        }
      }
      // 라디오 표시
      if (Audio.radio) {
        const rl = $('radio-label');
        rl.classList.toggle('hidden', !Audio.radio.on);
        if (Audio.radio.on) {
          const stn = Audio.STATIONS[Audio.radio.station % Audio.STATIONS.length];
          if (rl.textContent !== '📻 ' + stn.name) rl.textContent = '📻 ' + stn.name;
        }
      }
      // 방탄복
      const armor = Math.round(p.armor || 0);
      const ai = $('armor-ind');
      ai.classList.toggle('hidden', armor <= 0 || p.dead);
      if (armor > 0) $('armor-val').textContent = String(armor);
      // 픽업 자동 안내(체력 낮을 때)
      if (p.hp < 35 && !p.dead && !lastHud.lowHp) { lastHud.lowHp = true; UI.toast('💊 체력이 낮다 — 초록 상자에서 회복하세요', 'warn'); }
      else if (p.hp > 60) lastHud.lowHp = false;
    }
    // 프롬프트 & 모드 전환
    const pr = Game.getPrompt();
    const touchOn = document.body.classList.contains('touch-on');
    // 터치 기기에서는 차량 탑승 중 중앙 '하차' 알약을 숨기고 우측 EXIT 버튼만 사용
    const showPr = pr && !(touchOn && pr.kind === 'exit');
    const pk = showPr ? pr.kind + '|' + pr.label : '';
    if (lastHud.prompt !== pk) {
      lastHud.prompt = pk;
      const el = $('prompt');
      if (showPr) {
        el.classList.remove('hidden');
        $('prompt-key').textContent = pr.key;
        $('prompt-text').textContent = pr.label;
      } else {
        el.classList.add('hidden');
      }
    }
    if (pr) {
      const ck = pr.kind + '|' + pr.label;
      if (lastHud.ctx !== ck) {
        lastHud.ctx = ck;
        $('btn-ctx').dataset.kind = pr.kind === 'mission' ? 'mission' : pr.kind === 'exit' ? 'exit' : 'enter';
        $('t-ctx-label').textContent = pr.kind === 'mission' ? '수락' : pr.kind === 'exit' ? '하차' : pr.kind === 'enter' ? '탑승' : '사용';
      }
    } else if (!p.inCar && Game.nearestTalkableNPC) {
      const qTalk = Game.nearestTalkableNPC(3.2);
      const ck = qTalk ? 'talk|' + qTalk.id : '';
      if (lastHud.ctx !== ck) {
        lastHud.ctx = ck;
        $('btn-ctx').dataset.kind = qTalk ? 'talk' : 'enter';
        $('t-ctx-label').textContent = qTalk ? '대화' : '탑승';
      }
    }
    const inCar = !!p.inCar;
    if (lastHud.inCar !== inCar) {
      lastHud.inCar = inCar;
      document.body.classList.toggle('in-car', inCar);
      $('foot-btns').classList.toggle('hidden', inCar);
      $('car-btns').classList.toggle('hidden', !inCar);
      if (inCar && joy.active) {
        joy.active = false;
        $('joy').classList.add('hidden');
        G.input.mx = 0; G.input.mz = 0;
      }
    }
    // 사망 오버레이
    if (lastHud.dead !== p.dead) { lastHud.dead = p.dead; $('death-overlay').classList.toggle('hidden', !p.dead); }
    // 피격/저체력 비네트
    const low = p.hp < 32 && !p.dead ? (0.18 + 0.12 * Math.sin(G.t * 6)) : 0;
    $('hurt').style.opacity = String(Math.min(1, Math.max(G.hurtFlash * 0.8, low)));
    // 크로스헤어 (가벼운 4틱 + 점 · 조준 대상이 있으면 붉게)
    const ch = $('crosshair');
    const touchNow = document.body.classList.contains('touch-on');
    const mouseAim = !touchNow && G.pointer.active && G.t - G.pointer.movedT < 4;
    const touchFire = touchNow && (G.input.fire || !!G.autoTarget);
    const showCh = G.started && !p.dead && !inCar && (mouseAim || touchFire);
    ch.classList.toggle('hidden', !showCh);
    ch.classList.toggle('hot', !!(G.aimHot || G.autoTarget));
    ch.classList.toggle('hit', G.hitMark > 0);
    if (showCh) {
      const chx = mouseAim ? G.pointer.x : window.innerWidth / 2;
      const chy = mouseAim ? G.pointer.y : window.innerHeight / 2;
      ch.style.transform = 'translate(' + chx + 'px,' + chy + 'px)';
    }
    // 상황별 컨텍스트 칩 · NPC 말풍선 · 대화 시트 근접 판정
    updateCtx(p);
    updateBubbles();
    if (dialogNpc) {
      const pxD = p.inCar ? p.inCar.x : p.x, pzD = p.inCar ? p.inCar.z : p.z;
      if (!dialogNpc.alive || p.dead || Math.hypot(dialogNpc.x - pxD, dialogNpc.z - pzD) > 8.5) closeNpcDialog();
    }
    // 미니맵
    drawMinimap();
    // 스토리 배너
    if (VC6.Story) {
      const b = VC6.Story.bannerInfo();
      const el = $('story-banner');
      if (b) {
        el.classList.remove('hidden');
        const t1 = $('sb-title'), t2 = $('sb-sub');
        if (t1.textContent !== b.text) t1.textContent = b.text;
        if (t2.textContent !== b.sub) t2.textContent = b.sub;
        el.style.opacity = String(Math.min(1, b.t / 0.6));
      } else el.classList.add('hidden');
    }
  }

  function updateMissionTracker(p) {
    const el = $('mission-tracker');
    // 스토리 체인이 있으면 우선 표시
    if (VC6.Story) {
      const tr = VC6.Story.tracker();
      el.classList.toggle('active', !!tr.active);
      setTracker(tr.title, tr.desc, tr.prog);
      return;
    }
    const m = G.missions.find((x) => x.state === 'active');
    if (!m) {
      el.classList.remove('active');
      let title = '자유 모드', desc = '맵의 노란 마커로 가서 미션을 수락하세요', prog = 0;
      // 가장 가까운 대기 미션 안내
      let near = null, nd = 1e9;
      for (const x of G.missions) {
        if (x.state !== 'idle' || x.cd > 0) continue;
        const d = Math.hypot(x.x - p.x, x.z - p.z);
        if (d < nd) { nd = d; near = x; }
      }
      if (near && !p.inCar) desc = '가장 가까운 미션: ' + near.name + ' (' + Math.round(nd) + 'm)';
      else if (near) desc = '노란 마커 3곳: ' + City.missions.map((x) => x.name.replace(' ', '')).join(' · ') === desc ? desc : '하차 후 노란 마커에서 미션 수락 (' + Math.round(nd) + 'm)';
      desc = near ? (p.inCar ? '차에서 내려 노란 마커에서 미션 수락 · 가장 가까운 곳 ' + Math.round(nd) + 'm' : '가장 가까운 미션: ' + near.name + ' (' + Math.round(nd) + 'm)') : '미션 재정비 중…';
      setTracker(title, desc, prog);
      return;
    }
    el.classList.add('active');
    let title = '▶ ' + m.name, desc = m.desc, prog = 0.5;
    if (m.type === 'deliver') {
      const car = m.carId ? VC6.getVehicle(m.carId) : null;
      if (m.stage === 0) { desc = 'FLAMINGO 호텔 앞 핑크 스포츠카에 탑승하세요'; prog = 0.15; }
      else {
        const d = car ? Math.hypot(car.x - City.DELIVER.x, car.z - City.DELIVER.z) : 0;
        desc = '항구 입구로 배달 (' + Math.round(d) + 'm)'; prog = U.clamp(1 - d / 220, 0.2, 0.98);
      }
    } else if (m.type === 'club') {
      const alive = m.targets.map(VC6.getPerson).filter((t) => t && t.alive).length;
      prog = m.targets.length ? (m.targets.length - alive) / m.targets.length : 0;
      desc = 'NEON PALMS 갱단 소탕 ' + (m.targets.length - alive) + ' / ' + m.targets.length;
    } else if (m.type === 'van') {
      const van = m.vanId ? VC6.getVehicle(m.vanId) : null;
      const k = van ? 1 - van.hp / van.maxHp : 0;
      prog = U.clamp(k, 0, 0.97);
      desc = '현금 수송차 파괴 — ' + (van ? Math.round((1 - van.hp / van.maxHp) * 100) : 0) + '%';
    }
    setTracker(title, desc, prog);
  }
  function setTracker(title, desc, prog) {
    const key = title + '|' + desc;
    if (lastHud.mt !== key) {
      lastHud.mt = key;
      $('mt-title').textContent = title;
      $('mt-desc').textContent = desc;
    }
    $('mt-prog').style.width = Math.round(U.clamp(prog, 0, 1) * 100) + '%';
  }

  // ================= 상황별 컨텍스트 칩 =================
  function buildCtxList(p) {
    const L = [];
    if (!p || p.dead || !G.started) return L;
    const pr = Game.getPrompt();
    const touchNow = document.body.classList.contains('touch-on');
    if (pr && !(touchNow && pr.kind === 'exit')) {   // 터치 차량 모드에서는 전용 EXIT 버튼 사용
      L.push({
        id: pr.kind + (pr.id != null ? pr.id : ''), icon: pr.icon || (pr.kind === 'exit' ? '🚪' : pr.kind === 'mission' ? '📋' : '🚗'),
        label: pr.label, sub: pr.kind === 'exit' ? '탭 또는 E' : '탭 한 번 또는 E', key: 'E', pri: true,
        fn: () => Game.tryContext()
      });
    }
    if (!p.inCar && Game.nearestTalkableNPC) {
      const q = Game.nearestTalkableNPC(3.2);
      if (q) L.push({ id: 'talk' + q.id, icon: '💬', label: '대화: ' + q.name, sub: Game.npcStatusText(q), cls: 'talk', key: 'E', fn: () => openNpcDialog(q) });
    }
    return L;
  }
  function updateCtx(p) {
    const el = $('ctx'); if (!el) return;
    const L = buildCtxList(p);
    const sig = L.map((c) => c.id + '|' + c.label + '|' + (c.sub || '')).join('~');
    if (sig === ctxSig) return;
    ctxSig = sig; ctxActions = L;
    el.innerHTML = '';
    L.slice(0, 3).forEach((c) => {
      const b = document.createElement('button');
      b.type = 'button';
      b.className = 'cx' + (c.pri ? ' pri' : '') + (c.cls ? ' ' + c.cls : '');
      b.innerHTML = '<span class="cxi">' + (c.icon || '●') + '</span><span class="cxt">' + U.esc(c.label) + (c.sub ? '<small>' + U.esc(c.sub) + '</small>' : '') + '</span>' + (c.key ? '<kbd>' + c.key + '</kbd>' : '');
      b.addEventListener('pointerdown', (e) => { e.preventDefault(); e.stopPropagation(); Audio.play('click', { vol: 0.25 }); c.fn(); });
      b.addEventListener('click', (e) => { e.preventDefault(); });
      el.appendChild(b);
    });
  }

  // ================= NPC 대화 시트 =================
  function openNpcDialog(q) {
    if (!q || !q.alive) return;
    dialogNpc = q;
    renderNpcDialog();
    $('npc-dialog').classList.remove('hidden');
    Audio.play('click', { vol: 0.3 });
  }
  function closeNpcDialog() {
    dialogNpc = null;
    const el = $('npc-dialog'); if (el) el.classList.add('hidden');
  }
  function renderNpcDialog(sel) {
    const q = dialogNpc;
    if (!q || !q.alive) { closeNpcDialog(); return; }
    const el = $('npc-dialog'); if (!el) return;
    const rel = q.rel || 0;
    const hearts = rel >= 40 ? '♥♥♥♥♥' : rel >= 20 ? '♥♥♥♥' : rel >= 5 ? '♥♥♥' : rel >= -10 ? '♥♥' : '♥';
    const say = (q.say && q.sayT > 0) ? q.say : (sel && sel.line ? sel.line : '안녕하세요, ' + q.name + '입니다.');
    el.innerHTML =
      '<div class="nd-h"><b>' + U.esc(q.name) + '</b><span>' + U.esc(Game.npcStatusText(q)) + '</span></div>' +
      '<div class="nd-st"><span class="nd-hearts">' + hearts + '</span> 호감도 ' + rel + '</div>' +
      '<div class="nd-say">' + U.esc(say) + '</div>' +
      '<div class="nd-opts">' +
      '<button type="button" class="nd-opt" data-a="greet">👋 인사하기<small>호감 +2</small></button>' +
      '<button type="button" class="nd-opt" data-a="ask">💭 뭐 해요?<small>근황 묻기</small></button>' +
      '<button type="button" class="nd-opt" data-a="compliment">✨ 칭찬하기<small>호감 +7</small></button>' +
      '<button type="button" class="nd-opt" data-a="taunt">😠 도발하기<small>호감 -12 · 도망침</small></button>' +
      '<button type="button" class="nd-opt wide" data-a="report">📞 경찰에 신고하기<small>3.6초 뒤 수배 ★2</small></button>' +
      '<button type="button" class="nd-opt wide" data-a="close">✕ 닫기</button>' +
      '</div>';
    el.querySelectorAll('.nd-opt').forEach((b) => b.addEventListener('click', (e) => {
      e.preventDefault(); e.stopPropagation();
      const a = b.dataset.a;
      if (a === 'close') { closeNpcDialog(); return; }
      const res = Game.talkToNPC(dialogNpc, a);
      if (res) {
        Audio.play('click', { vol: 0.25 });
        renderNpcDialog(res);
        if (a === 'taunt') setTimeout(() => { if (dialogNpc && dialogNpc.panicT > 0) closeNpcDialog(); }, 1500);
      }
    }));
  }

  // ================= NPC 말풍선 · 이름표 (DOM 원근 투영) =================
  function bubEl(i) {
    let e = bubPool[i];
    if (!e) {
      e = document.createElement('div');
      e.className = 'bub';
      const box = $('bubbles');
      if (box) box.appendChild(e);
      bubPool[i] = e;
    }
    return e;
  }
  function hideBubbles() { for (const e of bubPool) if (e) e.style.display = 'none'; }
  function updateBubbles() {
    const box = $('bubbles');
    if (!box) return;
    const R = VC6.Renderer;
    if (!G.started || G.paused || G.uiLock || !R || !R.project) { hideBubbles(); return; }
    if (VC6.Interior && VC6.Interior.isInside && VC6.Interior.isInside()) { hideBubbles(); return; }
    const p = G.player;
    if (!p) return;
    const ppx = p.inCar ? p.inCar.x : p.x, ppz = p.inCar ? p.inCar.z : p.z;
    const items = [];
    for (const q of G.people) {
      if (!q.alive || q.kind === 'driver' || !q.say || q.sayT <= 0) continue;
      const dx = q.x - ppx, dz = q.z - ppz;
      if (dx * dx + dz * dz > 38 * 38) continue;
      const pr = R.project(q.x, (q.y || 0) + 2.12, q.z);
      if (!pr || !pr.on) continue;
      items.push({ pr, text: q.say, cls: q.sayKind || '' });
    }
    items.sort((a, b) => (b.pr.depth || 0) - (a.pr.depth || 0));
    let used = 0;
    const placed = [];
    for (const it of items) {
      if (used >= 12) break;
      const el = bubEl(used++);
      if (el.textContent !== it.text) el.textContent = it.text;
      el.className = 'bub' + (it.cls ? ' ' + it.cls : '');
      // 겹치는 말풍선은 위로 쌓아 올린다 (2D 탑다운·밀집 그룹에서도 읽히게)
      const bw = Math.min(190, Math.max(58, it.text.length * 12.5 + 20));
      let bx = it.pr.x, by = it.pr.y;
      for (let k = 0; k < 5; k++) {
        let hit = false;
        for (const q of placed) if (Math.abs(bx - q.x) < (bw + q.w) * 0.5 && Math.abs(by - q.y) < 27) { hit = true; break; }
        if (!hit) break;
        by -= 28;
      }
      placed.push({ x: bx, y: by, w: bw });
      const s = Math.max(0.72, Math.min(1.1, 1.7 / (1 + (it.pr.depth || 8) * 0.055)));
      el.style.display = 'block';
      el.style.transform = 'translate(' + Math.round(bx) + 'px,' + Math.round(by) + 'px) translate(-50%,-100%) scale(' + s.toFixed(2) + ')';
      el.style.zIndex = String(120 - Math.round(it.pr.depth || 0));
    }
    // 가까이 있는 NPC 이름표 (말풍선이 없을 때만)
    if (!dialogNpc && !p.inCar && Game.nearestTalkableNPC) {
      const q = Game.nearestTalkableNPC(3.4);
      if (q && !(q.say && q.sayT > 0) && used < 14) {
        const pr = R.project(q.x, (q.y || 0) + 2.02, q.z);
        if (pr && pr.on) {
          const el = bubEl(used++);
          if (el.textContent !== q.name) el.textContent = q.name;
          el.className = 'bub nm';
          el.style.display = 'block';
          el.style.transform = 'translate(' + Math.round(pr.x) + 'px,' + Math.round(pr.y) + 'px) translate(-50%,-100%)';
          el.style.zIndex = '119';
        }
      }
    }
    for (let i = used; i < bubPool.length; i++) if (bubPool[i]) bubPool[i].style.display = 'none';
  }

  // ================= 조작 안내 (처음 몇 초 / ? 버튼) =================
  function showHint(ms) {
    const el = $('hint-bar'); if (!el) return;
    el.textContent = document.body.classList.contains('touch-on') ? HINT_MOBILE : HINT_PC;
    el.classList.add('show');
    clearTimeout(showHint.t);
    showHint.t = setTimeout(() => el.classList.remove('show'), ms || 5000);
  }
  function toggleHint() {
    const el = $('hint-bar'); if (!el) return;
    el.textContent = document.body.classList.contains('touch-on') ? HINT_MOBILE : HINT_PC;
    el.classList.toggle('show');
  }
  UI.showHint = showHint;

  // ================= 미니맵 =================
  function drawMinimap() {
    const cv = $('minimap');
    if (!cv) return;
    const c = cv.getContext('2d');
    const S = 150, p = G.player;
    c.setTransform(1, 0, 0, 1, 0, 0);
    c.clearRect(0, 0, cv.width, cv.height);
    const mmsc = cv.width / S;
    c.setTransform(mmsc, 0, 0, mmsc, 0, 0);
    if (!p) return;
    const px = p.inCar ? p.inCar.x : p.x, pz = p.inCar ? p.inCar.z : p.z;
    const range = 95, sc = (S / 2 - 4) / range;
    const mx = (x) => S / 2 + (x - px) * sc, my = (z) => S / 2 + (z - pz) * sc;
    // ---- 건물 실내: 방 평면도 미니맵 ----
    if (VC6.Interior && VC6.Interior.isInside && VC6.Interior.isInside()) {
      const it = VC6.Interior.active();
      try {
        const a = it.aabb;
        const rng = Math.max(a.x1 - a.x0, a.z1 - a.z0) * 0.62;
        const sc2 = (S / 2 - 7) / rng;
        const cxr = (a.x0 + a.x1) / 2, czr = (a.z0 + a.z1) / 2;
        const IX = (x) => S / 2 + (x - cxr) * sc2, IY = (z) => S / 2 + (z - czr) * sc2;
        c.save();
        c.beginPath(); c.arc(S / 2, S / 2, S / 2, 0, Math.PI * 2); c.clip();
        c.fillStyle = '#12142a'; c.fillRect(0, 0, S, S);
        c.fillStyle = '#262a4c';
        c.fillRect(IX(a.x0), IY(a.z0), (a.x1 - a.x0) * sc2, (a.z1 - a.z0) * sc2);
        for (const pr of it.prims) {
          if (pr.t !== 'box' || pr.y0 > 2.3 || pr.y1 <= 0.15) continue;
          c.fillStyle = pr.e > 0.6 ? 'rgba(140,240,255,0.85)' : 'rgba(158,142,222,0.95)';
          c.fillRect(IX(pr.x0), IY(pr.z0), Math.max(1, (pr.x1 - pr.x0) * sc2), Math.max(1, (pr.z1 - pr.z0) * sc2));
        }
        for (const zn of it.zones) {
          c.strokeStyle = 'rgba(255,225,90,0.6)'; c.lineWidth = 1;
          c.beginPath(); c.arc(IX(zn.x), IY(zn.z), 3.2, 0, Math.PI * 2); c.stroke();
        }
        for (const q of it.npcs) {
          c.fillStyle = '#ffa6e0';
          c.beginPath(); c.arc(IX(q.x), IY(q.z), 1.9, 0, Math.PI * 2); c.fill();
        }
        if (it.doorIn) {
          c.fillStyle = '#5bff8a';
          c.beginPath(); c.arc(IX(it.doorIn[0]), IY(it.doorIn[1]), 3.4, 0, Math.PI * 2); c.fill();
        }
        c.save();
        c.translate(IX(px), IY(pz));
        c.rotate(p.h);
        c.fillStyle = '#ffffff'; c.strokeStyle = '#0b0320'; c.lineWidth = 2;
        c.beginPath(); c.moveTo(8, 0); c.lineTo(-5, -5); c.lineTo(-2, 0); c.lineTo(-5, 5); c.closePath();
        c.fill(); c.stroke();
        c.restore();
        c.restore();
        c.strokeStyle = 'rgba(25,227,255,0.55)'; c.lineWidth = 2;
        c.beginPath(); c.arc(S / 2, S / 2, S / 2 - 1, 0, Math.PI * 2); c.stroke();
        return;
      } catch (e) { /* 실내 미니맵 실패 시 기본 미니맵으로 */ }
    }
    c.save();
    c.beginPath(); c.arc(S / 2, S / 2, S / 2, 0, Math.PI * 2); c.clip();
    c.fillStyle = '#101528'; c.fillRect(0, 0, S, S);
    // 바다/모래
    c.fillStyle = '#143a72'; c.fillRect(mx(City.OCEAN_X), 0, S * 2, S);
    c.fillStyle = '#7d6a4c'; c.fillRect(mx(City.SAND_X0), 0, (City.OCEAN_X - City.SAND_X0) * sc, S);
    // 도로
    c.strokeStyle = '#424b7c'; c.lineWidth = Math.max(2, 12 * sc);
    c.beginPath();
    for (const rx of City.RX) { if (Math.abs(rx - px) > range + 8) continue; c.moveTo(mx(rx), 0); c.lineTo(mx(rx), S); }
    for (const rz of City.RZ) { if (Math.abs(rz - pz) > range + 8) continue; c.moveTo(0, my(rz)); c.lineTo(S, my(rz)); }
    c.stroke();
    // 블록
    c.fillStyle = '#232a4c';
    for (let i = 0; i < City.RX.length - 1; i++) for (let j = 0; j < City.RZ.length - 1; j++) {
      const cx = (City.RX[i] + City.RX[i + 1]) / 2, cz = (City.RZ[j] + City.RZ[j + 1]) / 2;
      if (Math.abs(cx - px) > range + 25 || Math.abs(cz - pz) > range + 25) continue;
      const o = City.outer(i, j);
      c.fillRect(mx(o.x0), my(o.z0), (o.x1 - o.x0) * sc, (o.z1 - o.z0) * sc);
    }
    // 공원
    if (City.parkRect) { const r = City.parkRect; c.fillStyle = '#2b6a4a'; c.fillRect(mx(r.x0), my(r.z0), (r.x1 - r.x0) * sc, (r.z1 - r.z0) * sc); }
    // 건물
    c.fillStyle = '#474c8e';
    for (const b of City.buildings) {
      if (b.x1 < px - range || b.x0 > px + range || b.z1 < pz - range || b.z0 > pz + range) continue;
      c.fillRect(mx(b.x0), my(b.z0), (b.x1 - b.x0) * sc, (b.z1 - b.z0) * sc);
    }
    // 부두
    const P = City.PIER;
    c.fillStyle = '#5a4630'; c.fillRect(mx(P.x0), my(P.z0), (P.x1 - P.x0) * sc, (P.z1 - P.z0) * sc);
    // 랜드마크 라벨
    c.font = '700 9px Pretendard, "Malgun Gothic", sans-serif'; c.textAlign = 'center';
    c.fillStyle = 'rgba(255,255,255,0.75)';
    const lab = [['VCPD', City.POLICE ? -10 : 0, 22, '#5fa8ff'], ['CLUB', City.CLUB.x, City.CLUB.z, '#ff6ec4'], ['PIER', 150, 100, '#8fe9ff'], ['PORT', -20, 145, '#ffb066']];
    for (const [t, x, z, col] of lab) {
      if (Math.abs(x - px) > range || Math.abs(z - pz) > range) continue;
      c.fillStyle = col; c.fillText(t, mx(x), my(z) + 3);
    }
    // 샌드박스 시설 아이콘 (편의점·도색샵·세이프하우스·ATM·주유소·헬리패드·보트)
    const SBm = VC6.Sandbox;
    if (SBm && SBm.pois) for (const q of SBm.pois) {
      if (Math.abs(q.x - px) > range || Math.abs(q.z - pz) > range) continue;
      c.font = '11px sans-serif'; c.textAlign = 'center';
      c.fillStyle = 'rgba(8,6,20,0.62)';
      c.beginPath(); c.arc(mx(q.x), my(q.z), 7.4, 0, Math.PI * 2); c.fill();
      c.fillStyle = '#fff'; c.fillText(q.icon, mx(q.x), my(q.z) + 4);
    }
    // 현재 목표 (스마트폰에서 고른 곳)
    const wp = SBm && SBm.waypointInfo ? SBm.waypointInfo() : null;
    if (wp) {
      const cx2 = Math.max(8, Math.min(S - 8, mx(wp.x))), cy2 = Math.max(8, Math.min(S - 8, my(wp.z)));
      c.font = '700 10px sans-serif';
      c.fillStyle = 'rgba(255,230,90,0.95)';
      c.beginPath(); c.arc(cx2, cy2, 6, 0, Math.PI * 2); c.fill();
      c.fillStyle = '#2a1a00'; c.fillText('🎯', cx2, cy2 + 3.5);
    }
    // GPS 경로 (도로를 따라 이어지는 시안색 라인)
    const gpsR = (VC6.G.route || []);
    if (gpsR.length > 1) {
      c.save();
      c.strokeStyle = 'rgba(45,225,255,0.85)'; c.lineWidth = 4; c.lineJoin = 'round'; c.lineCap = 'round';
      c.shadowColor = 'rgba(45,225,255,0.9)'; c.shadowBlur = 6;
      c.beginPath();
      c.moveTo(mx(gpsR[0].x), my(gpsR[0].z));
      for (let i = 1; i < gpsR.length; i++) c.lineTo(mx(gpsR[i].x), my(gpsR[i].z));
      c.stroke();
      c.restore();
    }
    // 수배 반경 표시
    if (p.stars > 0) {
      c.strokeStyle = 'rgba(255,70,90,' + (0.25 + 0.15 * Math.sin(G.t * 4)) + ')'; c.lineWidth = 2;
      c.beginPath(); c.arc(S / 2, S / 2, S / 2 * 0.62, 0, Math.PI * 2); c.stroke();
    }
    // 경찰 헬기
    if (VC6.G.heli) {
      const hx = mx(VC6.G.heli.x), hz = my(VC6.G.heli.z);
      c.save(); c.translate(hx, hz); c.rotate(G.t * 8);
      c.strokeStyle = '#dce8ff'; c.lineWidth = 1.6;
      c.beginPath(); c.moveTo(-6, 0); c.lineTo(6, 0); c.moveTo(0, -6); c.lineTo(0, 6); c.stroke();
      c.restore();
      c.fillStyle = '#ffffff'; c.beginPath(); c.arc(hx, hz, 2.2, 0, Math.PI * 2); c.fill();
    }
    // 보급품
    for (const s of G.supplies || []) {
      if (s.cd > 0) continue;
      if (Math.abs(s.x - px) > range || Math.abs(s.z - pz) > range) continue;
      c.fillStyle = s.kind === 'health' ? '#5bff8a' : s.kind === 'armor' ? '#78b4ff' : '#ffd54a';
      c.fillRect(mx(s.x) - 1.6, my(s.z) - 1.6, 3.2, 3.2);
    }
    // 픽업
    for (const k of G.pickups) {
      c.fillStyle = k.kind === 'health' ? '#5bff8a' : k.kind === 'armor' ? '#78b4ff' : k.kind === 'ammo' ? '#ffd54a' : '#5dff8a';
      c.fillRect(mx(k.x) - 1.5, my(k.z) - 1.5, 3, 3);
    }
    // 경찰/추격
    for (const v of G.vehicles) {
      if (v.dead || v.type !== 'police') continue;
      const chase = v.ai && v.ai.kind === 'chase';
      if (chase) {
        const blink = Math.floor(G.t * 7) % 2;
        c.fillStyle = blink ? '#ff3b55' : '#3b78ff';
        c.beginPath(); c.arc(mx(v.x), my(v.z), 3.4, 0, Math.PI * 2); c.fill();
      } else {
        c.fillStyle = '#8fa8ff'; c.fillRect(mx(v.x) - 1.5, my(v.z) - 1.5, 3, 3);
      }
    }
    // 차량
    c.fillStyle = 'rgba(220,220,240,0.5)';
    for (const v of G.vehicles) {
      if (v.dead || v.type === 'police' || v === p.inCar) continue;
      c.fillRect(mx(v.x) - 1, my(v.z) - 1, 2, 2);
    }
    // 위험 인물
    for (const q of G.people) {
      if (!q.alive || q.kind === 'driver') continue;
      if (q.kind === 'cop' && q.state === 'chase') { c.fillStyle = '#ff5a70'; c.beginPath(); c.arc(mx(q.x), my(q.z), 2.2, 0, Math.PI * 2); c.fill(); }
      else if (q.kind === 'gang' && q.aggroT > 0) { c.fillStyle = '#c46bff'; c.fillRect(mx(q.x) - 1.5, my(q.z) - 1.5, 3, 3); }
    }
    // 원격 플레이어
    for (const r of G.remote || []) {
      if (Math.abs(r.x - px) > range || Math.abs(r.z - pz) > range) continue;
      c.fillStyle = '#3df0ff'; c.beginPath(); c.arc(mx(r.x), my(r.z), 3.2, 0, Math.PI * 2); c.fill();
      c.strokeStyle = '#fff'; c.lineWidth = 1; c.stroke();
    }
    // 미션 마커
    for (const mk of G.markers) {
      const x = mk.follow ? mk.follow.x : mk.x, z = mk.follow ? mk.follow.z : mk.z;
      let dx = x - px, dz = z - pz;
      const inRange = Math.abs(dx) < range - 6 && Math.abs(dz) < range - 6;
      if (!inRange) {
        const d = Math.hypot(dx, dz) || 1; const rr = S / 2 - 8;
        dx = (dx / d) * rr; dz = (dz / d) * rr;
      }
      const cxm = S / 2 + dx * sc, cym = S / 2 + dz * sc;
      c.save();
      c.translate(cxm, cym);
      c.rotate(Math.PI / 4);
      c.fillStyle = mk.kind === 'enemy' ? '#ff3b55' : mk.kind === 'target' ? '#3df0ff' : mk.kind === 'story' ? '#ffd23f' : mk.kind === 'shop' ? '#7fbfff' : '#ffe14a';
      const sz = mk.kind === 'enemy' ? 4 : mk.kind === 'story' ? 7 : 5.5;
      c.fillRect(-sz / 2, -sz / 2, sz, sz);
      c.restore();
      if (mk.kind !== 'enemy') { c.strokeStyle = 'rgba(10,4,30,0.8)'; c.lineWidth = 1; c.strokeRect(cxm - 1, cym - 1, 2, 2); }
    }
    // 플레이어 화살표
    c.save();
    c.translate(S / 2, S / 2);
    c.rotate(p.h);
    c.fillStyle = '#ffffff';
    c.strokeStyle = '#0b0320'; c.lineWidth = 2;
    c.beginPath(); c.moveTo(8, 0); c.lineTo(-5, -5); c.lineTo(-2, 0); c.lineTo(-5, 5); c.closePath();
    c.fill(); c.stroke();
    c.restore();
    c.restore();
    // 플레이어 시야 콘 (NeonBay2 스타일)
    c.save();
    c.translate(S / 2, S / 2);
    c.rotate(p.h + Math.PI / 2);
    const fovG = c.createLinearGradient(0, 0, 0, -42);
    fovG.addColorStop(0, 'rgba(255,255,255,0.22)'); fovG.addColorStop(1, 'rgba(255,255,255,0)');
    c.fillStyle = fovG;
    c.beginPath(); c.moveTo(0, 0); c.lineTo(-24, -40); c.lineTo(24, -40); c.closePath(); c.fill();
    c.restore();
    c.setTransform(1, 0, 0, 1, 0, 0);
  }

  // ================= 사운드 토글 =================
  function toggleSound() {
    const on = !Audio.musicOn;
    Audio.setMusic(on);
    $('btn-sound').classList.toggle('muted', !on);
    if (!on) Audio.setSfxVol(0); else Audio.setSfxVol(settings.sfx);
  }

  // ================= 자동 화질 =================
  function autoQuality(fps) {
    if (renderer !== VC6.Renderer3D) return;
    if (fps < 20 && qScale > 0.55) {
      qScale = Math.max(0.55, qScale - 0.14);
      renderer.setScale(qScale);
    }
  }

  // ================= 메인 루프 =================
  let lastTs = 0;
  function frame(ts) {
    requestAnimationFrame(frame);
    const dt = Math.min(0.05, lastTs ? (ts - lastTs) / 1000 : 0.016);
    lastTs = ts;
    if (G.started && !G.paused) {
      if (G.uiLock) {
        if (renderer) renderer.render(0);
        return;
      }
      Game.update(dt);
      if (renderer) renderer.render(dt);
      updateHUD(dt);
      G.fps = curFps;
      fpsAcc += dt; fpsN++;
      if (fpsAcc >= 0.9) { curFps = Math.round(fpsN / fpsAcc); fpsAcc = 0; fpsN = 0; autoQuality(curFps); }
    } else if (G.started && G.paused && renderer) {
      renderer.render(0);
    }
  }

  // ================= 초기화 =================
  function bindLobby() {
    document.querySelectorAll('.mtab').forEach((b) => b.addEventListener('click', () => { Audio.unlock(); Audio.play('click'); setMode(b.dataset.mode); }));
    $('lobby-sens').addEventListener('input', (e) => { settings.sens = parseFloat(e.target.value); $('lobby-sens-val').textContent = settings.sens.toFixed(1); saveSettings(); });
    document.querySelectorAll('#seg-gfx button').forEach((b) => b.addEventListener('click', () => {
      settings.gfx = b.dataset.g; saveSettings(); applySettings(); setupRenderer(); Audio.play('click');
    }));
    $('lobby-room-gen').addEventListener('click', () => { $('lobby-room').value = Net.genCode(); });
    $('btn-start').addEventListener('click', () => UI.startGame());
    $('lobby-help-btn').addEventListener('click', () => $('lobby-help').classList.toggle('hidden'));
    $('lobby-name').addEventListener('change', (e) => { settings.name = e.target.value.trim().slice(0, 12) || '규민'; saveSettings(); });
    $('net-wait-cancel').addEventListener('click', () => { if (netWaitCancel) netWaitCancel(); });
  }
  function bindHUD() {
    $('btn-chat').addEventListener('click', () => { Audio.play('click'); toggleChat(); });
    $('chat-close').addEventListener('click', () => toggleChat(false));
    $('chat-send').addEventListener('click', sendChat);
    $('chat-input').addEventListener('keydown', (e) => { if (e.key === 'Enter') { e.preventDefault(); e.stopPropagation(); sendChat(); } else if (e.key === 'Escape') { e.stopPropagation(); e.target.blur(); toggleChat(false); } });
    $('btn-sound').addEventListener('click', toggleSound);
    $('btn-radio').addEventListener('click', toggleRadio);
    const bp = $('btn-phone');
    if (bp) bp.addEventListener('click', () => { Audio.play('click'); if (VC6.Sandbox) VC6.Sandbox.togglePhone(); });
    // 무기 휠 배경을 탭하면 닫기
    const wwRing = document.querySelector('#weapon-wheel .ww-ring');
    if (wwRing) wwRing.addEventListener('pointerdown', (e) => { e.preventDefault(); closeWheel(); });
    const wwCenter = document.querySelector('#weapon-wheel .ww-center');
    if (wwCenter) wwCenter.addEventListener('pointerdown', (e) => { e.preventDefault(); closeWheel(); });
    // 마우스 휠로 무기 교체
    const stageEl = $('stage');
    if (stageEl) stageEl.addEventListener('wheel', (e) => {
      if (!G.started || G.paused || wheelOpen) return;
      e.preventDefault();
      cycleWeapon(e.deltaY > 0 ? 1 : -1);
    }, { passive: false });
    $('btn-full').addEventListener('click', toggleFullscreen);
    $('rotate-full').addEventListener('click', toggleFullscreen);
    $('rotate-close').addEventListener('click', () => { rotateDismissed = true; checkRotateHint(); });
    $('btn-help').addEventListener('click', () => { Audio.play('click'); toggleHint(); });
    $('btn-pause').addEventListener('click', () => { Audio.play('click'); setPaused(true); });
    $('pause-close').addEventListener('click', () => setPaused(false));
    $('btn-resume').addEventListener('click', () => setPaused(false));
    $('btn-full2').addEventListener('click', toggleFullscreen);
    $('btn-help2').addEventListener('click', () => $('pause-help').classList.toggle('hidden'));
    $('btn-lobby').addEventListener('click', () => { Audio.play('click'); backToLobby(); });
    $('btn-copy-invite').addEventListener('click', () => { const l = Net.inviteLink(); if (l) copyText(l, '초대 링크를 복사했어요! 친구에게 보내세요'); });
    $('mm-room').addEventListener('click', () => { const l = Net.inviteLink(); if (l) copyText(l, '초대 링크를 복사했어요!'); else toggleChat(true); });
    $('set-sens').addEventListener('input', (e) => { settings.sens = parseFloat(e.target.value); $('sens-val').textContent = settings.sens.toFixed(1); $('lobby-sens').value = settings.sens; $('lobby-sens-val').textContent = settings.sens.toFixed(1); saveSettings(); });
    $('set-music').addEventListener('input', (e) => { settings.music = parseFloat(e.target.value); Audio.setMusicVol(settings.music); saveSettings(); });
    $('set-sfx').addEventListener('input', (e) => { settings.sfx = parseFloat(e.target.value); Audio.setSfxVol(settings.sfx); saveSettings(); });
    $('set-touch').addEventListener('click', () => {
      settings.touch = settings.touch === 'auto' ? 'on' : settings.touch === 'on' ? 'off' : 'auto';
      saveSettings(); applySettings(); checkRotateHint();
    });
    window.addEventListener('resize', checkRotateHint);
    window.addEventListener('orientationchange', () => setTimeout(checkRotateHint, 200));
    document.addEventListener('fullscreenchange', checkRotateHint);
    document.addEventListener('visibilitychange', () => { if (document.hidden && G.started && !G.paused) setPaused(true); });
  }
  function sendChat() {
    const inp = $('chat-input');
    const t = inp.value.trim();
    if (t) {
      if (VC6.Game && VC6.Game.command && t.length < 60 && Game.command(t)) { inp.value = ''; inp.blur(); return; }
      Net.sendChat(t); inp.value = '';
    }
    inp.blur();
  }

  UI.onNetLost = function () {
    UI.toast('📡 호스트와 연결이 끊어졌어요. 혼자 계속 플레이합니다.', 'warn');
    G.remote = []; G.humans = 1;
    $('mm-room').classList.add('hidden');
  };

  function boot() {
    loadSettings();
    Audio.init();
    Audio.setMusicVol(settings.music);
    Audio.setSfxVol(settings.sfx);
    Net.readLink();
    Game.initWorld();
    G.toastFn = (text, kind) => UI.toast(text, kind);
    Net.onLost(UI.onNetLost);
    bindLobby();
    bindHUD();
    bindKeys();
    bindTouch();
    buildWheel();
    applySettings();
    setupRenderer();
    setMode(Net.pending ? 'join' : 'solo');
    $('lobby-room').value = Net.pending || '';
    document.addEventListener('pointerdown', () => Audio.unlock(), { once: true });
    // 터치 입력이 한 번이라도 들어오면 터치 UI로 전환(기기 판별이 실패하는 웹뷰 대비)
    window.addEventListener('touchstart', () => {
      if (settings.touch !== 'off' && !document.body.classList.contains('touch-on')) {
        document.body.classList.add('touch-on');
        checkRotateHint();
      }
    }, { passive: true, capture: true });
    $('btn-sound').classList.remove('muted');
    requestAnimationFrame(frame);
    // 테스트/디버그 훅
    VC6.debug = {
      start(mode2, name, room) { UI.startGame({ mode: mode2 || 'solo', name: name || '테스터', room }); },
      state() { return Object.assign(Game.debug.summary(), { net: { connected: Net.connected, host: Net.isHost, room: Net.room, local: Net.local, remote: G.remote.length }, mode: G.renderMode, phase: G.phase }); }
    };
  }
  if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', boot); else boot();
})();
