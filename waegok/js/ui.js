/* 왜곡 — UI · 입력 · 화면 전환 · 메인 루프 */
(function () {
  const WG = (window.WG = window.WG || {});
  const U = WG.U;
  const UI = (WG.UI = {});
  const G = WG.G;
  let glOK = false;
  let touchMode = false;
  let cvs3d, cvs2d, ctx2d;
  let lastT = 0, fpsEma = 60, quality = 1, fpsLowT = 0, fpsHighT = 0;
  let sens = 1.0, brightness = 1.0, volume = 0.82, guideOn = true;
  UI.inGame = false;
  UI.renderer = { name: '—' };
  UI.glFailed = false;

  const $ = U.$;
  const $$ = U.$$;

  // ════════════════ 부트 ════════════════
  UI.boot = function () {
    cvs3d = $('#view3d'); cvs2d = $('#view2d');
    touchMode = ('ontouchstart' in window) || (navigator.maxTouchPoints > 0);
    if (touchMode) document.body.classList.add('touch');
    G.loadSave();
    WG.Audio.load();
    // 설정 복원
    sens = U.store.get('sens', 1.0); brightness = U.store.get('bright', 1.0); volume = U.store.get('vol', 0.82);
    guideOn = U.store.get('guide', true) !== false;
    document.getElementById('app').style.setProperty('--bright', brightness);
    WG.Audio.setMaster(volume);
    // 렌더러
    let ok = false;
    try { ok = WG.GL.init(cvs3d); } catch (e) { ok = false; }
    if (ok) {
      glOK = true; UI.renderer.name = 'WebGL 3D'; UI.glFailed = false;
      document.body.classList.remove('fallback');
    } else {
      glOK = false; UI.renderer.name = '2D 레이캐스트 (폴백)'; UI.glFailed = true;
      document.body.classList.add('fallback');
      try { WG.RC2D.init(cvs2d); ctx2d = cvs2d.getContext('2d'); } catch (e) {}
    }
    $('#lobby-status').textContent = UI.renderer.name + ' 준비 완료';
    $('#boot-line').textContent = glOK ? '3D 봉인 해제 중…' : '2D 폴백으로 봉인 해제 중…';
    setTimeout(function () { $('#boot').classList.add('done'); }, 520);
    setTimeout(function () { $('#boot').classList.add('hidden'); }, 1300);
    UI.resize();
    window.addEventListener('resize', UI.resize);
    window.addEventListener('orientationchange', function () { setTimeout(UI.resize, 220); });
    bindLobby();
    bindGame();
    bindTouch();
    bindInput();
    refreshLobby();
    startLoop();
    setTimeout(preloadScareImgs, 2600);
    // 컨텍스트 손실 대비 (2D 폴백 후 잠시 뒤 3D 복구를 시도한다)
    cvs3d.addEventListener('webglcontextlost', function (e) {
      e.preventDefault();
      glOK = false; UI.glFailed = true;
      document.body.classList.add('fallback');
      if (!ctx2d) { WG.RC2D.init(cvs2d); ctx2d = cvs2d.getContext('2d'); }
      UI.renderer.name = '2D 레이캐스트 (폴백)';
      UI.toast('그래픽 장치가 끊겨 2D 모드로 전환했다.', 'warn');
      UI.glEvents.push('lost@' + Math.round(performance.now() / 1000));
      clearTimeout(UI._glRetry);
      UI._glRetry = setTimeout(function () { tryRestoreGL(0); }, 1500);
    });
    // 링크에 방 코드가 있으면 안내
    const pend = WG.Net.readLink();
    if (pend) {
      $('#room-note').textContent = '초대 코드 ' + pend + ' 감지 — "방 들어가기"를 눌러 입장하세요.';
      const mt = $$('.mtab').find(function (b) { return b.dataset.mode === 'join'; });
      if (mt) setMode('join');
      $('#room-code').value = pend;
    }
  };

  UI.resize = function () {
    const w = window.innerWidth, h = window.innerHeight;
    if (glOK) WG.GL.resize(w, h);
    else { WG.RC2D.resize(w, h); }
  };

  UI.glEvents = [];
  // 3D 복구: 손실된 캔버스에 WebGL을 다시 붙이고 현재 챕터를 재구성한다
  function tryRestoreGL(tries) {
    if (glOK) return;
    let ok = false;
    try { ok = WG.GL.init(cvs3d); } catch (e) { ok = false; }
    if (!ok) {
      if ((tries || 0) < 4) UI._glRetry = setTimeout(function () { tryRestoreGL((tries || 0) + 1); }, 2600);
      return;
    }
    glOK = true; UI.glFailed = false;
    UI.renderer.name = 'WebGL 3D';
    document.body.classList.remove('fallback');
    try { WG.GL.build(G.ch || 1); } catch (e) {}
    UI.resize();
    UI.glEvents.push('restored@' + Math.round(performance.now() / 1000));
    UI.toast('3D 렌더러를 다시 연결했다.', 'note');
  }

  // ════════════════ 메인 루프 ════════════════
  function startLoop() {
    lastT = performance.now();
    requestAnimationFrame(frame);
  }
  // 검증용 시간 가속 (?fast=2) — 실제 프레임을 여러 번 돌려 같은 물리로 더 빨리 진행
  let SIM = 1;
  (function () {
    const m = /[?&]fast=([0-9.]+)/.exec(location.search || '');
    if (m) SIM = Math.max(1, Math.min(4, Math.floor(parseFloat(m[1]) || 1)));
  })();
  function frame(now) {
    let dt = (now - lastT) / 1000;
    lastT = now;
    if (dt > 0.12) dt = 0.12;
    if (dt <= 0) dt = 0.016;
    const fps = 1 / dt;
    fpsEma = fpsEma * 0.94 + fps * 0.06;
    autoQuality(dt);
    const n = SIM > 1 ? SIM : 1;
    for (let i = 0; i < n; i++) {
      try { if (WG.Auto && WG.Auto.tick) WG.Auto.tick(dt); } catch (e) { console.warn('auto', e); }
      try { G.update(dt, G.input); } catch (e) { console.warn('update', e); }
    }
    try {
      if (glOK) {
        WG.GL.sync(dt);
        WG.GL.render();
      } else if (ctx2d) {
        WG.RC2D.draw(dt);
        if (UI.inGame && (G.phase === 'play' || G.phase === 'intro' || G.phase === 'outro')) WG.RC2D.draw = WG.RC2D.draw;
      }
    } catch (e) { console.warn('draw', e); }
    if (UI.inGame) { drawMinimap(); updateHearts(); updateStamina(); updateTalismanChip(); updateAllyList(); drawAllyTags(); }
    updateGuide();
    requestAnimationFrame(frame);
  }

  function autoQuality() {
    if (!glOK) return;
    if (quality > 1.05) quality = 1.05;
    if (fpsEma < 42) { fpsLowT += 1 / 60; fpsHighT = 0; } else if (fpsEma > 56) { fpsHighT += 1 / 60; fpsLowT = 0; } else { fpsLowT = 0; fpsHighT = 0; }
    if (fpsLowT > 1.8 && quality > 0.5) { quality = Math.max(0.5, quality - 0.12); WG.GL.setQuality(quality); fpsLowT = 0; }
    if (fpsHighT > 5 && quality < 1.25) { quality = Math.min(1.25, quality + 0.08); WG.GL.setQuality(quality); fpsHighT = 0; }
  }
  UI.setQuality = function (q) { quality = q; if (glOK) WG.GL.setQuality(q); };
  UI.getQuality = function () { return quality; };
  UI.fps = function () { return fpsEma; };

  // ════════════════ HUD ════════════════
  UI.enterGame = function (ch, skipIntro) {
    UI.inGame = true;
    clearScare();
    UI.setFear(0);
    $('#lobby').classList.add('hidden');
    $('#hud').classList.remove('hidden');
    $('#death').classList.add('hidden');
    $('#ending').classList.add('hidden');
    $('#journal').classList.add('hidden');
    $('#confirm-modal').classList.add('hidden');
    const fbEl = $('#feedback'); if (fbEl) fbEl.classList.add('hidden');
    hideCut();
    $('#toasts').innerHTML = '';
    const meta = WG.ChapterMeta[ch];
    $('#chip-ch').textContent = ch + '장';
    $('#chip-chap').textContent = meta.title;
    $('#mm-ch').textContent = ch;
    $('#obj-tip').textContent = G.chTip();
    UI.updateHud();
    updateHearts();
    WG.Audio.unlock();
    WG.Audio.bgm(true, ch);
    UI.resize();
    if (document.body.classList.contains('touch')) {
      $('#hint-touch').classList.remove('off');
      setTimeout(function () { $('#hint-touch').classList.add('off'); }, 8000);
    } else {
      $('#hint-pc').classList.remove('off');
      setTimeout(function () { $('#hint-pc').classList.add('off'); }, 9000);
    }
    $('#crosshair').style.opacity = touchMode ? '0' : '0.6';
    G.input.ax = 0; G.input.ay = 0;
    G.input.fwd = G.input.back = G.input.left = G.input.right = false;
    G.input.run = false;
    const jg = $('#joy-guide');
    if (jg) jg.classList.remove('off');
    const jb = $('#joy');
    if (jb) jb.classList.add('hidden');
    UI._lastObj = null;
    objShow();
  };
  UI.toLobby = function () {
    UI.inGame = false;
    G.phase = 'lobby';
    if (WG.Auto) WG.Auto.release();
    hideCut();
    clearScare();
    UI.setFear(0);
    document.body.classList.remove('boss-on');
    const gd = $('#guide'); if (gd) gd.classList.add('hidden');
    $('#confirm-modal').classList.add('hidden');
    $('#hud').classList.add('hidden');
    $('#lobby').classList.remove('hidden');
    $('#pause').classList.add('hidden');
    $('#death').classList.add('hidden');
    $('#ending').classList.add('hidden');
    $('#chselect').classList.add('hidden');
    $('#journal').classList.add('hidden');
    const fbEl = $('#feedback'); if (fbEl) fbEl.classList.add('hidden');
    if (UI._clearAllyOverlay) UI._clearAllyOverlay();
    WG.Audio.bgm(false);
    if (WG.Net.connected) WG.Net.close();
    refreshLobby();
  };

  function objShow() {
    const el = $('#obj');
    if (!el) return;
    el.classList.remove('dim');
    el.classList.remove('flash');
    void el.offsetWidth;
    el.classList.add('flash');
    clearTimeout(UI._objTimer);
    UI._objTimer = setTimeout(function () { el.classList.add('dim'); }, 7000);
  }

  UI.updateHud = function () {
    if (!UI.inGame) return;
    $('#obj-text').textContent = G.objective();
    $('#obj-tip').textContent = G.chTip();
    $('#chip-tails').textContent = G.ammo;
    const ct = $('.chip.tails');
    if (ct) ct.classList.toggle('low', G.ammo <= 1);
    updateTalismanChip();
    const tb = $('#btn-tails');
    if (tb) tb.classList.toggle('empty', G.ammo <= 0);
    const ub = $('#btn-use');
    if (ub) ub.classList.toggle('ready', !!G.nearestInteract());
  };
  UI.updateHudLight = function () {
    if (!UI.inGame) return;
    if (G.ammo !== UI._lastAmmo) { UI._lastAmmo = G.ammo; $('#chip-tails').textContent = G.ammo; }
    if (G.hp !== UI._lastHp) { UI._lastHp = G.hp; updateHearts(); }
    const ink = $('#vfx-ink');
    if (ink) ink.style.opacity = String(Math.min(0.9, (G.ink || 0) * 0.9 + (G.fx.danger || 0) * 0.18));
    const gz = $('#vfx-gaze');
    if (gz) gz.style.opacity = String(Math.min(0.55, (G.gaze || 0) * 0.5));
    const fl = $('#btn-flash');
    if (fl) fl.classList.toggle('off', !G.flashOn);
    const rn = $('#btn-run');
    if (rn) rn.classList.toggle('on', !!G.input.run);
    const dg = $('#vfx-danger');
    if (dg) dg.style.opacity = String(Math.min(0.42, Math.max(0, G.fx.danger - 0.25) * 0.85));
    const fr = $('#vfx-frost');
    if (fr) fr.style.opacity = String(Math.min(0.5, (G.slowT || 0) * 0.55));
    const bl = $('#vfx-black');
    if (bl) bl.style.opacity = String(Math.min(1, G.fx.blackout));
    if (WG.HX && WG.HX.hudLight) { try { WG.HX.hudLight(); } catch (e) {} }
    if (G.phase === 'play') {
      const o = G.objective();
      if (o !== UI._lastObj) { UI._lastObj = o; $('#obj-text').textContent = o; objShow(); }
    }
  };
  function updateHearts() {
    const row = $('#hp-row');
    if (!row) return;
    let html = '';
    for (let i = 0; i < G.maxHp; i++) html += '<i class="heart' + (i < G.hp ? '' : ' empty') + '"></i>';
    if (row.innerHTML !== html) row.innerHTML = html;
  }
  function updateStamina() {
    const f = $('#stam-fill');
    if (!f) return;
    f.style.width = (G.stamina * 100).toFixed(0) + '%';
    f.classList.toggle('low', G.stamina < 0.3);
  }
  function updateTalismanChip() {}

  UI.updatePrompt = function (o) {
    const el = $('#prompt');
    if (!o) { el.classList.add('hidden'); const ub = $('#btn-use'); if (ub) ub.classList.remove('ready'); return; }
    el.classList.remove('hidden');
    $('#prompt-key').textContent = touchMode ? '조사' : 'F';
    let label = o.label || '조사';
    if (o.kind === 'door') {
      const d = G.doors[o.id];
      if (d && d.need && !G.keys[d.need]) label = d.name + ' (잠김)';
      else if (d && d.needPower && !G.chState.power) label = d.name + ' (전원 필요)';
      else if (d && d.locked) label = d.name;
      else label = d ? d.name + ' 열기' : '문 열기';
    }
    $('#prompt-text').textContent = label;
    const ub = $('#btn-use');
    if (ub) ub.classList.toggle('ready', true);
  };

  UI.toast = function (text, kind) {
    const box = $('#toasts');
    if (!box) return;
    const d = document.createElement('div');
    d.className = 'toast ' + (kind || '');
    d.textContent = text;
    box.appendChild(d);
    setTimeout(function () { if (d.parentNode) d.parentNode.removeChild(d); }, 6400);
    while (box.children.length > 3) box.removeChild(box.firstChild);
  };

  // ── 페이지 내 확인 모달 (alert/confirm 미지원 환경에도 안전) ──
  let confirmCb = null;
  UI.confirm = function (title, msg, onYes, okLabel, noLabel) {
    const box = $('#confirm-modal');
    if (!box) { if (onYes) onYes(); return; }
    confirmCb = onYes || null;
    UI._confirmPaused = !!(UI.inGame && G.phase === 'play' && !G.paused);
    if (UI._confirmPaused) G.paused = true;
    if (UI._resetLook) UI._resetLook();
    $('#confirm-title').textContent = title || '확인';
    $('#confirm-msg').textContent = msg || '';
    $('#confirm-yes').textContent = okLabel || '확인';
    $('#confirm-no').textContent = noLabel || '취소';
    box.classList.remove('hidden');
    WG.Audio.play('click', 0.5);
  };
  UI.closeConfirm = function () {
    const box = $('#confirm-modal');
    if (box) box.classList.add('hidden');
    confirmCb = null;
    if (UI._confirmPaused) { UI._confirmPaused = false; if (G.phase === 'play') G.paused = false; }
    if (UI._resetLook) UI._resetLook();
  };
  UI.confirmOpen = function () {
    const box = $('#confirm-modal');
    return !!(box && !box.classList.contains('hidden'));
  };

  // ── 목표 길잡이 (방향 · 거리 힌트) ──
  function guideTarget() { return minimapTarget(); }
  function updateGuide() {
    const el = $('#guide');
    if (!el) return;
    const on = guideOn && UI.inGame && G.phase === 'play' && !G.paused && !(UI._cutActive && UI._cutActive());
    if (!on) { if (!el.classList.contains('hidden')) el.classList.add('hidden'); return; }
    const tgt = guideTarget();
    if (!tgt || !G.player) { if (!el.classList.contains('hidden')) el.classList.add('hidden'); return; }
    const p = G.player;
    const dx = tgt.x - p.x, dz = tgt.z - p.z;
    const m = WG.U.CELL || 1.6;
    const dist = Math.hypot(dx, dz) * m;
    const rel = Math.atan2(dx, -dz) - p.a;
    const arrow = $('#guide-arrow');
    if (arrow) arrow.style.transform = 'rotate(' + rel.toFixed(3) + 'rad)';
    const dEl = $('#guide-dist');
    const dt = dist < 1.7 ? '도착' : Math.round(dist) + 'm';
    if (dEl && dEl.textContent !== dt) dEl.textContent = dt;
    const lEl = $('#guide-label');
    const lt = tgt.label || '현재 목표';
    if (lEl && lEl.textContent !== lt) lEl.textContent = lt;
    el.classList.toggle('near', dist < 3.4);
    if (el.classList.contains('hidden')) el.classList.remove('hidden');
  }

  UI.bossBar = function (name, hp, max, icon) {
    $('#bossbar').classList.remove('hidden');
    document.body.classList.add('boss-on');
    $('#bb-name').textContent = (icon ? icon + ' ' : '') + name;
    $('#bb-hp').textContent = Math.max(0, hp) + ' / ' + max;
    $('#bb-fill').style.width = Math.max(0, (hp / max) * 100) + '%';
  };
  UI.hideBossBar = function () { $('#bossbar').classList.add('hidden'); document.body.classList.remove('boss-on'); };

  UI.flashScreen = function (color, dur) {
    const el = $('#vfx-flash');
    el.style.background = color || '#fff';
    el.style.transition = 'none';
    el.style.opacity = '0.85';
    requestAnimationFrame(function () {
      el.style.transition = 'opacity ' + (dur || 0.3) + 's ease-out';
      el.style.opacity = '0';
    });
  };
  UI.shakeDom = function () {
    document.body.classList.add('dom-shake');
    setTimeout(function () { document.body.classList.remove('dom-shake'); }, 340);
  };

  // ════════════════ 점프스케어 클로즈업 · 실루엣 · 공포 비네트 ════════════════
  const FACE = {
    hand: '<svg viewBox="0 0 600 760" xmlns="http://www.w3.org/2000/svg"><defs><radialGradient id="hsk" cx="50%" cy="38%" r="62%"><stop offset="0%" stop-color="#d2cbb6"/><stop offset="45%" stop-color="#8f8a78"/><stop offset="100%" stop-color="#120f0c"/></radialGradient><linearGradient id="hcl" x1="0" y1="0" x2="0" y2="1"><stop offset="0%" stop-color="#c9c2ad"/><stop offset="100%" stop-color="#4c483f"/></linearGradient><radialGradient id="hey" cx="50%" cy="50%" r="50%"><stop offset="0%" stop-color="#ff4040"/><stop offset="40%" stop-color="#9a0c12"/><stop offset="100%" stop-color="#0a0000"/></radialGradient></defs><rect width="600" height="760" fill="#050404"/><g stroke="#0b0908" stroke-width="8" fill="url(#hcl)" stroke-linejoin="round"><path d="M-30 760 C20 600 60 470 96 330 C108 286 170 292 178 340 C190 420 160 560 120 760 Z"/><path d="M630 760 C590 590 548 460 512 320 C500 278 440 284 432 332 C420 420 448 560 486 760 Z"/><path d="M60 560 C40 470 70 380 116 300 C140 260 196 282 186 330 C176 400 150 480 128 560 Z"/><path d="M540 560 C560 470 530 380 484 300 C460 260 404 282 414 330 C424 400 450 480 472 560 Z"/></g><path d="M300 54 C404 54 470 140 470 272 C470 398 424 520 300 656 C176 520 130 398 130 272 C130 140 196 54 300 54 Z" fill="url(#hsk)" stroke="#0a0806" stroke-width="10"/><path d="M232 200 C256 168 300 158 330 168" stroke="#2a251e" stroke-width="5" fill="none" opacity="0.6"/><path d="M262 120 C270 180 258 220 262 250 M352 100 C342 170 356 210 350 246 M300 84 C302 120 296 150 300 176" stroke="#3a332a" stroke-width="4" fill="none" opacity="0.55"/><ellipse cx="222" cy="286" rx="62" ry="46" fill="#070404"/><ellipse cx="378" cy="286" rx="62" ry="46" fill="#070404"/><circle cx="228" cy="292" r="26" fill="url(#hey)"/><circle cx="372" cy="292" r="26" fill="url(#hey)"/><circle cx="228" cy="292" r="9" fill="#ffd2c8"/><circle cx="372" cy="292" r="9" fill="#ffd2c8"/><path d="M222 330 C226 370 220 392 214 410 M378 330 C374 370 380 392 386 410" stroke="#6a0a10" stroke-width="7" fill="none" opacity="0.85" stroke-linecap="round"/><path d="M286 362 C292 384 294 396 296 410 M314 362 C308 384 306 396 304 410" stroke="#14100c" stroke-width="7" stroke-linecap="round"/><path d="M196 436 C232 470 268 484 300 486 C332 484 368 470 404 436 C398 520 360 596 300 636 C240 596 202 520 196 436 Z" fill="#080304"/><g fill="#e9e0c6" stroke="#1a1510" stroke-width="2"><path d="M204 446 L226 430 L226 478 Z"/><path d="M234 466 L252 438 L258 486 Z"/><path d="M262 480 L276 444 L286 490 Z"/><path d="M292 486 L302 446 L314 490 Z"/><path d="M320 484 L334 444 L344 478 Z"/><path d="M350 472 L366 436 L372 462 Z"/><path d="M378 452 L398 428 L400 446 Z"/><path d="M222 540 L236 580 L252 520 Z"/><path d="M256 580 L272 628 L286 566 Z"/><path d="M292 600 L304 648 L316 600 Z"/><path d="M330 586 L346 632 L360 572 Z"/><path d="M364 540 L386 570 L396 520 Z"/></g></svg>',
    cinaonna: '<svg viewBox="0 0 600 760" xmlns="http://www.w3.org/2000/svg"><defs><radialGradient id="cskin" cx="50%" cy="40%" r="62%"><stop offset="0%" stop-color="#f3efe6"/><stop offset="55%" stop-color="#b9b2a8"/><stop offset="100%" stop-color="#16110f"/></radialGradient><radialGradient id="ceye" cx="50%" cy="50%" r="50%"><stop offset="0%" stop-color="#fff"/><stop offset="30%" stop-color="#ff1c2e"/><stop offset="100%" stop-color="#1a0000"/></radialGradient></defs><rect width="600" height="760" fill="#070406"/><path d="M300 26 C170 26 96 140 96 300 C96 430 60 620 30 760 L570 760 C540 620 504 430 504 300 C504 140 430 26 300 26 Z" fill="#060305"/><path d="M300 92 C392 92 450 170 448 300 C446 420 404 528 300 640 C196 528 154 420 152 300 C150 170 208 92 300 92 Z" fill="url(#cskin)"/><g fill="#060305"><path d="M300 88 C232 92 176 140 160 240 C196 190 240 160 300 150 C360 160 404 190 440 240 C424 140 368 92 300 88 Z"/><path d="M186 180 C140 300 150 470 110 660 C150 560 178 440 180 300 Z"/><path d="M414 180 C460 300 450 470 490 660 C450 560 422 440 420 300 Z"/><path d="M230 150 C214 250 228 340 216 420 C240 330 244 240 252 160 Z" opacity="0.9"/><path d="M370 150 C386 250 372 340 384 420 C360 330 356 240 348 160 Z" opacity="0.9"/><path d="M276 120 C270 210 276 270 272 330 C286 270 288 200 292 130 Z" opacity="0.7"/><path d="M326 120 C332 210 328 270 332 330 C318 270 316 200 312 130 Z" opacity="0.7"/></g><ellipse cx="228" cy="300" rx="44" ry="34" fill="#070203"/><ellipse cx="372" cy="300" rx="44" ry="34" fill="#070203"/><circle cx="230" cy="304" r="17" fill="url(#ceye)"/><circle cx="370" cy="304" r="17" fill="url(#ceye)"/><path d="M226 336 C222 370 216 392 208 414 M374 336 C378 370 384 392 392 414 M244 342 C240 366 236 380 232 392 M356 342 C360 366 364 380 368 392" stroke="#8a0a16" stroke-width="6" fill="none" stroke-linecap="round"/><path d="M286 372 C290 388 294 398 296 408 M314 372 C310 388 306 398 304 408" stroke="#241a16" stroke-width="5" stroke-linecap="round"/><path d="M242 470 C262 440 284 456 300 462 C316 456 338 440 358 470 C350 546 326 592 300 616 C274 592 250 546 242 470 Z" fill="#0a0304"/><path d="M250 470 C270 448 286 460 300 464 C314 460 330 448 350 470 C344 500 320 500 300 494 C280 500 256 500 250 470 Z" fill="#f4ede0"/><g fill="#efe6cc"><path d="M262 478 L272 512 L282 480 Z"/><path d="M290 482 L300 526 L310 482 Z"/><path d="M318 480 L328 512 L338 478 Z"/><path d="M276 540 L286 588 L296 544 Z"/><path d="M304 544 L314 588 L324 540 Z"/></g><path d="M300 626 C288 680 270 716 244 744 M300 626 C312 680 330 716 356 744" stroke="#5a0812" stroke-width="8" fill="none" opacity="0.8"/></svg>',
    otter: '<svg viewBox="0 0 600 760" xmlns="http://www.w3.org/2000/svg"><defs><radialGradient id="ofur" cx="50%" cy="36%" r="65%"><stop offset="0%" stop-color="#3c5a60"/><stop offset="55%" stop-color="#16292d"/><stop offset="100%" stop-color="#040a0c"/></radialGradient><radialGradient id="oeye" cx="50%" cy="50%" r="50%"><stop offset="0%" stop-color="#fffbe0"/><stop offset="35%" stop-color="#c8ff4a"/><stop offset="100%" stop-color="#0a2a10"/></radialGradient><radialGradient id="oseal" cx="50%" cy="50%" r="50%"><stop offset="0%" stop-color="#fff2b0"/><stop offset="45%" stop-color="#ff3a1a"/><stop offset="100%" stop-color="#5a0a00" stop-opacity="0"/></radialGradient></defs><rect width="600" height="760" fill="#020608"/><path d="M190 90 C160 20 110 10 78 60 C60 96 84 150 120 176 Z" fill="url(#ofur)"/><path d="M410 90 C440 20 490 10 522 60 C540 96 516 150 480 176 Z" fill="url(#ofur)"/><path d="M300 50 C420 50 500 150 500 290 C500 400 450 470 396 520 C420 560 430 620 418 680 C392 640 360 600 344 548 C330 570 314 580 300 580 C286 580 270 570 256 548 C240 600 208 640 182 680 C170 620 180 560 204 520 C150 470 100 400 100 290 C100 150 180 50 300 50 Z" fill="url(#ofur)" stroke="#061013" stroke-width="10"/><path d="M170 190 C196 236 200 300 178 356 M430 190 C404 236 400 300 422 356 M300 70 C306 110 300 140 304 170" stroke="#6fb6c4" stroke-width="4" fill="none" opacity="0.35"/><ellipse cx="206" cy="268" rx="52" ry="40" fill="#03090a"/><ellipse cx="394" cy="268" rx="52" ry="40" fill="#03090a"/><circle cx="212" cy="272" r="26" fill="url(#oeye)"/><circle cx="388" cy="272" r="26" fill="url(#oeye)"/><circle cx="212" cy="272" r="7" fill="#0a1a06"/><circle cx="388" cy="272" r="7" fill="#0a1a06"/><circle cx="300" cy="150" r="64" fill="url(#oseal)" opacity="0.9"/><path d="M282 118 h36 v10 h-26 v14 h22 v10 h-22 v18 h26 v10 h-36 z" fill="#ffd884" stroke="#ff3a1a" stroke-width="3"/><path d="M150 430 C200 400 260 420 300 420 C340 420 400 400 450 430 C460 520 420 640 300 700 C180 640 140 520 150 430 Z" fill="#050101"/><path d="M160 432 C220 458 260 466 300 466 C340 466 380 458 440 432 C428 480 380 500 300 500 C220 500 172 480 160 432 Z" fill="#7a0808"/><g fill="#efe7c8" stroke="#1a1410" stroke-width="2"><path d="M164 432 L178 500 L190 442 Z"/><path d="M196 446 L206 528 L220 450 Z"/><path d="M228 452 L238 540 L252 456 Z"/><path d="M262 456 L270 544 L284 458 Z"/><path d="M294 458 L302 548 L312 458 Z"/><path d="M324 456 L334 544 L346 456 Z"/><path d="M356 452 L368 540 L380 450 Z"/><path d="M390 444 L404 524 L414 442 Z"/><path d="M424 432 L438 500 L446 430 Z"/><path d="M176 610 L190 540 L206 606 Z"/><path d="M212 640 L224 560 L240 634 Z"/><path d="M250 664 L262 580 L278 656 Z"/><path d="M290 678 L300 596 L312 678 Z"/><path d="M326 660 L342 582 L356 654 Z"/><path d="M366 636 L380 562 L394 626 Z"/><path d="M402 604 L416 540 L428 590 Z"/></g><path d="M200 690 C240 726 270 738 300 738 C330 738 360 726 400 690" stroke="#4fd8f0" stroke-width="4" fill="none" opacity="0.45"/></svg>',
    ghost: '<svg viewBox="0 0 600 760" xmlns="http://www.w3.org/2000/svg"><defs><radialGradient id="gsk" cx="50%" cy="40%" r="62%"><stop offset="0%" stop-color="#f2efe8"/><stop offset="55%" stop-color="#a8a49c"/><stop offset="100%" stop-color="#0f0c0b"/></radialGradient></defs><rect width="600" height="760" fill="#040304"/><path d="M300 40 C420 40 488 140 486 292 C484 420 440 548 300 706 C160 548 116 420 114 292 C112 140 180 40 300 40 Z" fill="url(#gsk)"/><path d="M200 120 C240 90 270 82 300 82 C330 82 360 90 400 120" stroke="#3a352f" stroke-width="5" fill="none" opacity="0.5"/><ellipse cx="216" cy="280" rx="56" ry="70" fill="#050202"/><ellipse cx="384" cy="280" rx="56" ry="70" fill="#050202"/><circle cx="216" cy="286" r="9" fill="#ffffff"/><circle cx="384" cy="286" r="9" fill="#ffffff"/><path d="M300 300 C292 340 290 370 296 400 M284 300 C272 330 268 356 270 386" stroke="#221c18" stroke-width="6" stroke-linecap="round"/><path d="M210 470 C240 420 280 430 300 440 C320 430 360 420 390 470 C382 580 350 640 300 668 C250 640 218 580 210 470 Z" fill="#050102"/><g fill="#e6dcc2"><path d="M228 476 L240 540 L254 482 Z"/><path d="M262 484 L276 560 L290 486 Z"/><path d="M300 488 L312 566 L324 488 Z"/><path d="M334 484 L350 558 L362 480 Z"/><path d="M250 600 L264 548 L280 606 Z"/><path d="M292 626 L304 566 L318 626 Z"/><path d="M334 606 L352 552 L366 596 Z"/></g><path d="M190 340 C176 420 170 520 186 610 M410 340 C424 420 430 520 414 610" stroke="#5a1218" stroke-width="6" fill="none" opacity="0.7"/></svg>',
  };

  const SIL = {
    hand: '<svg viewBox="0 0 400 560" xmlns="http://www.w3.org/2000/svg"><g fill="#040305"><path d="M78 560 C70 420 54 320 36 220 C30 186 64 176 76 208 C90 246 98 300 104 350 C100 260 96 170 100 96 C102 62 140 60 144 96 C148 170 152 250 158 320 C162 220 166 130 176 66 C182 30 220 34 220 70 C220 140 220 230 222 310 C232 220 244 140 260 84 C270 52 306 62 302 96 C294 170 280 270 280 360 C300 300 322 240 348 196 C366 166 398 184 384 214 C350 286 320 400 322 560 Z"/></g><circle cx="146" cy="360" r="9" fill="#ff1c2a"/><circle cx="242" cy="360" r="9" fill="#ff1c2a"/></svg>',
    cinaonna: '<svg viewBox="0 0 400 620" xmlns="http://www.w3.org/2000/svg"><g fill="#040305"><path d="M200 24 C150 24 120 66 122 118 C124 154 138 180 146 200 C120 230 96 300 88 400 C82 480 70 560 40 620 L360 620 C330 560 318 480 312 400 C304 300 280 230 254 200 C262 180 276 154 278 118 C280 66 250 24 200 24 Z"/><path d="M122 90 C96 180 104 320 78 470 C112 380 128 260 140 140 Z"/><path d="M278 90 C304 180 296 320 322 470 C288 380 272 260 260 140 Z"/></g><circle cx="172" cy="132" r="6" fill="#ff1c2a"/><circle cx="228" cy="132" r="6" fill="#ff1c2a"/></svg>',
    otter: '<svg viewBox="0 0 460 560" xmlns="http://www.w3.org/2000/svg"><g fill="#030507"><path d="M120 120 C96 60 54 44 34 84 C22 112 48 156 84 178 Z"/><path d="M340 120 C364 60 406 44 426 84 C438 112 412 156 376 178 Z"/><path d="M230 44 C320 44 386 120 386 230 C386 320 346 380 300 420 C320 460 330 520 310 560 L270 480 L230 500 L190 480 L150 560 C130 520 140 460 160 420 C114 380 74 320 74 230 C74 120 140 44 230 44 Z"/></g><circle cx="164" cy="218" r="13" fill="#c8ff4a"/><circle cx="296" cy="218" r="13" fill="#c8ff4a"/><path d="M150 348 L168 400 L186 360 L204 420 L222 370 L240 420 L258 360 L276 400 L290 348 Z" fill="#e6dcc2"/></svg>',
    ghost: '<svg viewBox="0 0 400 620" xmlns="http://www.w3.org/2000/svg"><g fill="#040305"><path d="M200 30 C134 30 96 92 100 170 C102 220 122 256 150 280 C112 330 100 420 96 520 L92 620 L308 620 L304 520 C300 420 288 330 250 280 C278 256 298 220 300 170 C304 92 266 30 200 30 Z"/></g><circle cx="168" cy="188" r="7" fill="#fff"/><circle cx="232" cy="188" r="7" fill="#fff"/></svg>',
  };

  let lastScareAt = 0;

  // ── 점프스케어 얼굴: 실사풍 호러 이미지 (없거나 실패하면 SVG로 폴백) ──
  const SCARE_IMG = {
    hand: 'assets/img/scare_hand.webp',
    cinaonna: 'assets/img/scare_cinaonna.webp',
    otter: 'assets/img/scare_otter.webp',
    ghost: 'assets/img/scare_ghost.webp',
  };
  const scareImgState = {};
  function paintScareFace(face, k) {
    const src = SCARE_IMG[k];
    if (!src || scareImgState[k] === 'fail') { face.innerHTML = FACE[k] || FACE.ghost; return; }
    face.innerHTML = '<img class="js-img" alt="" draggable="false" src="' + src + '">';
    const img = face.querySelector('img');
    if (!img) { face.innerHTML = FACE[k] || FACE.ghost; return; }
    img.addEventListener('load', function () { scareImgState[k] = 'ok'; });
    img.addEventListener('error', function () {
      scareImgState[k] = 'fail';
      face.innerHTML = FACE[k] || FACE.ghost;
    });
    if (img.complete && img.naturalWidth > 0) scareImgState[k] = 'ok';
  }
  // 첫 공포 장면에서 깜빡이지 않게 미리 받아 둔다
  function preloadScareImgs() {
    Object.keys(SCARE_IMG).forEach(function (k) {
      try {
        const im = new Image();
        im.onload = function () { scareImgState[k] = 'ok'; };
        im.onerror = function () { scareImgState[k] = 'fail'; };
        im.src = SCARE_IMG[k];
      } catch (e) {}
    });
  }
  UI.preloadScareImgs = preloadScareImgs;
  function clearScare() {
    const js = $('#jumpscare'), sil = $('#silhouette');
    if (js) { js.className = 'hidden'; const f = $('#js-face'); if (f) f.innerHTML = ''; }
    if (sil) { sil.className = 'hidden'; const a = $('#sil-art'); if (a) a.innerHTML = ''; }
  }
  UI.clearScare = clearScare;

  UI.jumpscare = function (kind, opts) {
    opts = opts || {};
    const now = performance.now();
    if (now - lastScareAt < (opts.short ? 420 : 800)) return;
    lastScareAt = now;
    const el = $('#jumpscare'), face = $('#js-face');
    if (!el || !face) return;
    const k = FACE[kind] ? kind : 'ghost';
    paintScareFace(face, k);
    el.className = '';
    void el.offsetWidth;
    el.classList.add('k-' + k);
    if (opts.short) el.classList.add('short');
    clearTimeout(UI._jsTimer);
    UI._jsTimer = setTimeout(function () {
      if (el) el.className = 'hidden';
      if (face) face.innerHTML = '';
    }, opts.short ? 520 : 1000);
    if (WG.Audio && opts.sound !== false) {
      WG.Audio.play(opts.sound || 'jumpscare', opts.vol != null ? opts.vol : 1.0, opts.rate || 1);
      if (opts.stinger) WG.Audio.play('stinger', 0.85, 0.96);
    }
    if (opts.flash !== false) UI.flashScreen(opts.flashColor || '#ff1828', opts.short ? 0.24 : 0.34);
    if (WG.GL && WG.GL.ok) WG.GL.shake(opts.shake != null ? opts.shake : (opts.short ? 0.75 : 1.15));
    UI.shakeDom();
  };

  UI.silhouette = function (kind, opts) {
    opts = opts || {};
    const el = $('#silhouette'), art = $('#sil-art');
    if (!el || !art) return;
    const k = SIL[kind] ? kind : 'ghost';
    art.innerHTML = SIL[k];
    el.className = '';
    void el.offsetWidth;
    el.classList.add('k-' + k, opts.mode || 'sweep');
    if (opts.flip) art.style.transform = 'translate(-50%, -50%) scaleX(-1)'; else art.style.transform = '';
    clearTimeout(UI._silTimer);
    UI._silTimer = setTimeout(function () {
      if (el) el.className = 'hidden';
      if (art) { art.innerHTML = ''; art.style.transform = ''; }
    }, opts.ms || 1150);
    if (WG.Audio && opts.sound !== false) WG.Audio.play(opts.sound || 'whoosh', opts.vol != null ? opts.vol : 0.72, opts.rate || 1);
  };

  UI.setFear = function (v) {
    const el = $('#vfx-fear');
    if (el) el.style.opacity = String(Math.max(0, Math.min(0.9, v || 0)));
  };

  // ════════════════ 채널(게이지) ════════════════
  let chTimer = null;
  UI.startChannel = function (dur, label, cb) {
    if (G.phase !== 'play' || G.channeling) return;
    G.channeling = true;
    const box = $('#channel');
    box.classList.remove('hidden');
    $('#ch-label').textContent = label;
    const fill = $('#ch-fill');
    const ring = $('.ch-ring');
    let t0 = performance.now();
    const step = function () {
      const k = Math.min(1, (performance.now() - t0) / (dur * 1000));
      ring.style.background = 'conic-gradient(#d8b054 ' + (k * 360) + 'deg, rgba(255,255,255,.08) 0deg)';
      if (k < 1) chTimer = requestAnimationFrame(step);
      else {
        box.classList.add('hidden'); G.channeling = false;
        if (cb) cb();
      }
    };
    chTimer = requestAnimationFrame(step);
    WG.Audio.play('click', 0.5);
  };

  // ════════════════ 컷신 ════════════════
  // 인물 실루엣 초상 (외부 이미지 없이 SVG)
  const PORTRAIT = {
    na: '<svg viewBox="0 0 100 130" fill="currentColor"><path d="M23 130c0-24 6-38 15-45 4-3 6-4 6-9V66c-3-3-4-7-4-11 0-9 6-16 14-16s14 7 14 16c0 4-1 8-4 11v10c0 5 2 6 6 9 9 7 15 21 15 45z" opacity=".92"/><path d="M36 52c0-11 6-19 14-19s14 8 14 19c0 3-1 6-2 8-3-8-7-11-12-11s-9 3-12 11c-1-2-2-5-2-8z" fill="#0b0908" opacity=".55"/><path d="M42 84l8 7 8-7v10l-8 6-8-6z" fill="#0b0908" opacity=".35"/></svg>',
    hand: '<svg viewBox="0 0 100 130" fill="currentColor"><path d="M11 92c-3-10 2-18 11-19 3-14 5-30 6-42 0-5 3-8 7-8 5 0 7 3 7 8l1 26 3-32c0-5 3-8 7-8s7 3 7 8l-1 33 4-29c1-5 4-7 8-7s6 3 6 8l-3 31 4-20c1-5 4-6 7-6 4 0 6 3 5 8l-7 39c-3 17-11 28-25 30l-23 3c-11 1-19-6-23-16z" opacity=".94"/><ellipse cx="50" cy="98" rx="12" ry="7" fill="#120608" opacity=".8"/><circle cx="50" cy="96" r="4" fill="#ff2a3a"/></svg>',
    cinaonna: '<svg viewBox="0 0 100 130" fill="currentColor"><path d="M50 10c-12 0-19 9-19 20 0 4 1 7 3 10-2 4-3 9-3 14 0 4 1 7 2 10l-3 8c-1 4 0 7 2 9-3 12-6 29-6 49h48c0-20-3-37-6-49 2-2 3-5 2-9l-3-8c1-3 2-6 2-10 0-5-1-10-3-14 2-3 3-6 3-10 0-11-7-20-19-20z" opacity=".95"/><path d="M50 20c-9 0-15 7-15 16 0 7 4 12 8 14v10l7 5 7-5V50c4-2 8-7 8-14 0-9-6-16-15-16z" fill="#0d0812" opacity=".5"/><circle cx="43" cy="44" r="2.4" fill="#ff1830"/><circle cx="57" cy="44" r="2.4" fill="#ff1830"/><path d="M44 55h12l-6 5z" fill="#3a0610"/></svg>',
    otter: '<svg viewBox="0 0 100 130" fill="currentColor"><path d="M18 60c0-24 14-38 32-38s32 14 32 38c0 22-14 38-32 38S18 82 18 60z" opacity=".95"/><path d="M14 42c-6-10-4-18 4-20 6-1 11 4 12 12zM86 42c6-10 4-18-4-20-6-1-11 4-12 12z" opacity=".95"/><path d="M50 66c-12 0-20 8-20 18 0 12 9 21 20 21s20-9 20-21c0-10-8-18-20-18z" fill="#0b1418" opacity=".55"/><path d="M34 40c4-4 10-4 13 0M66 40c-4-4-10-4-13 0" stroke="currentColor" stroke-width="3" fill="none" opacity=".8"/><circle cx="38" cy="52" r="4" fill="#ff2030"/><circle cx="62" cy="52" r="4" fill="#ff2030"/><path d="M40 92l4 8 4-8 4 8 4-8 4 8 4-8" stroke="#f0e8d0" stroke-width="2.4" fill="none"/></svg>',
    unknown: '<svg viewBox="0 0 100 130" fill="currentColor"><path d="M50 12c-16 0-26 11-26 26 0 7 2 12 5 16-9 7-14 19-16 32-1 8 0 24 3 44h68c3-20 4-36 3-44-2-13-7-25-16-32 3-4 5-9 5-16 0-15-10-26-26-26z" opacity=".9"/><ellipse cx="40" cy="52" rx="4" ry="5" fill="#ff2a3a" opacity=".9"/><ellipse cx="60" cy="52" rx="4" ry="5" fill="#ff2a3a" opacity=".9"/><path d="M40 66c6 5 14 5 20 0" stroke="#1a0a0e" stroke-width="3" fill="none"/></svg>',
  };
  function portraitKind(who) {
    if (!who) return null;
    if (who === '해설') return null;
    if (who === '나') return 'na';
    if (/손박령/.test(who)) return 'hand';
    if (/시네온나/.test(who)) return 'cinaonna';
    if (/수달귀/.test(who)) return 'otter';
    return 'unknown';
  }
  function setPortrait(who) {
    const el = $('#cs-portrait');
    if (!el) return;
    const kind = portraitKind(who);
    if (!kind) { el.classList.add('hidden'); return; }
    el.classList.remove('hidden');
    el.className = (kind === 'na' ? 'na' : kind === 'unknown' || kind === 'hand' || kind === 'cinaonna' || kind === 'otter' ? 'villain' : 'narr');
    el.innerHTML = PORTRAIT[kind] || PORTRAIT.unknown;
  }

  let cut = null;
  function hideCut() {
    $('#cutscene').classList.add('hidden');
    $('#cs-box').classList.remove('hidden');
    const pf = $('#cs-portrait');
    if (pf) { pf.classList.add('hidden'); pf.innerHTML = ''; }
    $('#hud').classList.remove('cut');
    cut = null;
  }
  UI.showCutsceneLines = function (lines, done) {
    const wasPhase = G.phase;
    G.phase = 'cine';
    const box = $('#cutscene');
    box.classList.remove('hidden');
    $('#hud').classList.add('cut');
    $('#cs-box').classList.remove('hidden');
    $('#cs-skip').classList.remove('hidden');
    cut = { lines: lines.slice(), i: 0, done: done, phase: wasPhase, t: 0, shown: 0, typing: true, cur: null };
    showLine();
    function showLine() {
      const l = cut.lines[cut.i];
      if (!l) { endCut(); return; }
      cut.cur = l;
      cut.shown = 0;
      cut.typing = true;
      const who = $('#cs-who');
      who.textContent = l.who;
      who.className = l.who === '해설' ? 'narr' : (/손박령|시네온나|수달귀|악귀|[?]{2,}/.test(l.who) ? 'villain' : '');
      setPortrait(l.who);
      $('#cs-text').textContent = '';
      WG.Audio.play('whisper', 0.18);
      typeChar();
    }
    function typeChar() {
      if (!cut) return;
      const l = cut.cur;
      if (!l) return;
      cut.shown += 1;
      $('#cs-text').textContent = l.text.slice(0, cut.shown);
      if (cut.shown % 2 === 1) WG.Audio.play('cineType', 0.5);
      if (cut.shown < l.text.length) {
        const ch = l.text[cut.shown - 1];
        setTimeout(typeChar, ch === '…' || ch === '.' || ch === '!' ? 110 : (matchPunct(ch) ? 240 : 26));
      } else cut.typing = false;
    }
    function matchPunct(ch) { return /[,.·—]/.test(ch); }
    UI._cutAdvance = function () {
      if (!cut) return;
      if (cut.typing) { cut.typing = false; $('#cs-text').textContent = cut.cur.text; return; }
      cut.i++;
      if (cut.i >= cut.lines.length) endCut();
      else showLine();
    };
    function endCut() {
      const ph = cut ? cut.phase : 'play';
      const cb = cut ? cut.done : null;
      hideCut();
      if (UI.inGame) {
        G.phase = ph === 'cine' ? 'play' : ph;
        if (ph === 'intro' || ph === 'outro') G.phase = 'play';
      } else G.phase = 'lobby';
      if (cb) cb();
    }
    UI._cutEnd = function () {
      if (!cut) return;
      const ph = cut.phase, cb = cut.done, all = cut;
      hideCut();
      if (UI.inGame) G.phase = (ph === 'intro' || ph === 'outro' || ph === 'cine') ? 'play' : ph;
      if (cb) cb();
    };
    UI._cutActive = function () { return !!cut && !$('#cutscene').classList.contains('hidden'); };
  };

  UI.showChapterCard = function (ch, done) {
    const meta = WG.ChapterMeta[ch] || {};
    const card = $('#chaptercard');
    if (!card) { if (done) done(); return; }
    const num = $('#cc-num'), title = $('#cc-title'), sub = $('#cc-sub');
    if (num) num.textContent = (ch < 10 ? '0' : '') + ch;
    if (title) title.textContent = meta.title || (ch + '장');
    if (sub) sub.textContent = meta.sub || meta.full || '';
    const idx = $('#cc-idx');
    if (idx) idx.textContent = 'CHAPTER ' + (ch < 10 ? '0' : '') + ch + ' / 06';
    const tip = $('#cc-tip');
    if (tip) tip.textContent = WG.Tips[ch] || '';
    card.classList.remove('hidden', 'out', 'on');
    void card.offsetWidth;
    card.classList.add('on');
    G.fx.blackout = 1;
    try { WG.Audio.play('bell', 0.32, 0.92); } catch (e) {}
    setTimeout(function () {
      card.classList.add('out');
      G.fx.blackout = 0.85;
    }, 1900);
    setTimeout(function () {
      card.classList.add('hidden');
      card.classList.remove('on', 'out');
      G.fx.blackout = 0;
      if (done) done();
    }, 2700);
  };

  UI.onChapterBegin = function (ch) {
    // 챕터별 안내는 인트로 대사와 수첩에 있고, 화면에는 띄우지 않는다 (HUD 최소화)
    void ch;
  };

  UI.playChapterIntro = function (ch) {
    const st = WG.Story[ch];
    // 검증용 빠른 시작 (?skipintro=1) — 카드/컷신을 건너뛴다
    if (/[?&]skipintro/.test(location.search)) {
      G.phase = 'play';
      setTimeout(function () { if (glOK) WG.GL.build(ch); }, 30);
      return;
    }
    G.phase = 'intro';
    UI.showChapterCard(ch, function () {
      if (!st || !st.intro) { G.phase = 'play'; UI.onChapterBegin(ch); return; }
      UI.showCutsceneLines(st.intro, function () {
        G.phase = 'play';
        UI.onChapterBegin(ch);
      });
    });
    // 컷신 동안 스폰 시점의 시네마틱 카메라가 보이도록
    setTimeout(function () { if (glOK) WG.GL.build(ch); }, 40);
  };

  UI.playChapterOutro = function (ch) {
    const st = WG.Story[ch];
    G.phase = 'outro';
    UI.toast('— ' + (WG.ChapterMeta[ch] || {}).title + ' 클리어 —', 'good');
    const lines = (st && st.outro) ? st.outro : [{ who: '해설', text: '…' }];
    UI.showCutsceneLines(lines, function () {
      if (ch >= 6) { G.ending(); return; }
      G.unlocked = Math.max(G.unlocked, ch + 1);
      G.save();
      if (ch === 2) UI.flashScreen('#000', 0.5);
      G.startChapter(ch + 1);
    });
  };

  UI.showNote = function (id, already) {
    const n = WG.Notes[id];
    if (!n) return;
    $('#nv-tag').textContent = (n.ch ? n.ch + '장 단서 · ' : '') + '괴담 기록';
    $('#nv-title').textContent = n.title;
    $('#nv-text').textContent = n.text;
    const idx = G.notes.indexOf(id);
    $('#nv-count').textContent = '수첩 ' + (idx + 1) + ' / ' + WG.TOTAL_NOTES;
    UI._notePaused = (G.phase === 'play' && !G.paused);
    if (UI._notePaused) G.paused = true;
    if (UI._resetLook) UI._resetLook();
    $('#noteview').classList.remove('hidden');
    WG.Audio.play('pickup', 0.5);
  };

  // ════════════════ 사망 · 엔딩 ════════════════
  UI.showDeath = function (why) {
    $('#death-why').textContent = why + ' — 챕터를 다시 시작하거나 체크포인트로 돌아갈 수 있다.';
    const cp = (WG.G && WG.G.peekCheckpoint) ? WG.G.peekCheckpoint() : null;
    const b = $('#btn-cp-retry');
    if (b) b.classList.toggle('hidden', !(cp && cp.ch === G.ch));
    $('#death').classList.remove('hidden');
  };
  UI.hideDeath = function () { $('#death').classList.add('hidden'); };

  UI.showEnding = function () {
    $('#hud').classList.add('hidden');
    hideCut();
    UI.hideBossBar();
    const elapsed = Math.max(1, Math.round((Date.now() - (G.stats.start || Date.now())) / 1000));
    let chs = '';
    for (let i = 1; i <= 6; i++) chs += '<div>' + i + '장<b>' + (G.stats.chapters[i] != null ? U.clock(G.stats.chapters[i]) : '-') + '</b></div>';
    $('#end-stats').innerHTML =
      '<div>총 플레이<b>' + U.clock(elapsed) + '</b></div>' +
      '<div>수집 단서<b>' + G.notes.length + ' / ' + WG.TOTAL_NOTES + '</b></div>' + chs;
    const pct = Math.round((G.notes.length / WG.TOTAL_NOTES) * 100);
    $('#end-notes').innerHTML = pct >= 100
      ? '모든 괴담 기록을 수집했다. 손박령은 이제 이 손으로 아무것도 지키지 않아도 된다.'
      : '수첩 ' + pct + '% 수집 — 아직 읽지 못한 괴담이 있다. 다시 왜곡 속으로 들어가 보자.';
    $('#ending').classList.remove('hidden');
    WG.Audio.bgm(false);
    WG.Audio.play('win', 1.0);
    G.save();
  };

  // ════════════════ AI 동료 상태 목록 · 머리 위 말풍선 ════════════════
  function updateAllyList() {
    const el = $('#ally-list');
    if (!el) return;
    if (!UI.inGame || !G.player || G.phase === 'ending') {
      el.classList.add('hidden');
      if (UI._allyHtml) { UI._allyHtml = ''; el.innerHTML = ''; }
      return;
    }
    const list = (WG.G && WG.G.allyStatus) ? WG.G.allyStatus() : [];
    if (!list.length) {
      el.classList.add('hidden');
      if (UI._allyHtml) { UI._allyHtml = ''; el.innerHTML = ''; }
      return;
    }
    el.classList.remove('hidden');
    let alive = 0;
    for (let i = 0; i < list.length; i++) if (list[i].alive) alive++;
    let html = '<div class="ally-head">동료 <b>' + alive + '</b>/' + list.length + ' 생존</div>';
    for (let i = 0; i < list.length; i++) {
      const a = list[i];
      const cls = a.alive ? (a.fleeing ? 'flee' : a.status === '이동 중' ? 'move' : 'search') : 'dead';
      html += '<span class="ally-chip ' + cls + '" data-slot="' + a.slot + '"><i class="adot"></i><b>' + U.esc(a.name || ('동료 ' + (a.slot + 1))) + '</b><em>' + U.esc(a.status) + '</em></span>';
    }
    if (html !== UI._allyHtml) { UI._allyHtml = html; el.innerHTML = html; }
  }

  function drawAllyTags() {
    const wrap = $('#ally-tags');
    if (!wrap) return;
    const show = UI.inGame && G.phase === 'play' && G.allies && G.allies.length;
    if (!show) {
      if (UI._allyTagN) { wrap.innerHTML = ''; UI._allyTagMap = {}; UI._allyTagN = 0; }
      return;
    }
    const proj = (WG.GL && WG.GL.ok && WG.GL.project) ? WG.GL.project : ((WG.RC2D && WG.RC2D.project) ? WG.RC2D.project : null);
    if (!proj) return;
    const map = UI._allyTagMap || (UI._allyTagMap = {});
    const seen = {};
    for (let i = 0; i < G.allies.length; i++) {
      const a = G.allies[i];
      const key = 'a' + (a.slot != null ? a.slot : i);
      seen[key] = true;
      if (!(a.sayT > 0 && a.say)) { if (map[key]) map[key].style.display = 'none'; continue; }
      let el = map[key];
      if (!el) { el = document.createElement('div'); el.className = 'ally-bubble'; el.setAttribute('data-slot', a.slot != null ? a.slot : i); wrap.appendChild(el); map[key] = el; }
      if (el.textContent !== a.say) el.textContent = a.say;
      el.classList.toggle('flee', !!a.fleeing);
      const pr = proj(a.x, a.z, 2.02);
      if (!pr || pr.sx < -40 || pr.sx > window.innerWidth + 40) { el.style.display = 'none'; continue; }
      el.style.display = 'block';
      // 화면 밖으로 말풍선이 잘리지 않게 좌우를 안쪽으로 클램프
      const halfW = Math.min(120, Math.max(52, (el.offsetWidth || 120) * 0.5));
      const lx = Math.max(halfW + 4, Math.min(window.innerWidth - halfW - 4, Math.round(pr.sx)));
      el.style.left = lx + 'px';
      el.style.top = Math.max(4, Math.min(window.innerHeight - 8, Math.round(pr.sy))) + 'px';
    }
    Object.keys(map).forEach(function (k) {
      if (!seen[k]) { if (map[k].parentNode) map[k].parentNode.removeChild(map[k]); delete map[k]; }
    });
    UI._allyTagN = Object.keys(map).length;
  }
  UI._clearAllyOverlay = function () {
    const w = $('#ally-tags'); if (w) w.innerHTML = '';
    UI._allyTagMap = {}; UI._allyTagN = 0;
    const l = $('#ally-list'); if (l) { l.classList.add('hidden'); l.innerHTML = ''; }
    UI._allyHtml = '';
  };

  // ════════════════ 미니맵 ════════════════
  function drawMinimap() {
    const cv = $('#minimap');
    if (!cv) return;
    const d = cv.getContext('2d');
    const w = cv.width, h = cv.height;
    d.clearRect(0, 0, w, h);
    d.fillStyle = 'rgba(6,4,6,0.86)';
    d.fillRect(0, 0, w, h);
    const map = G.mapArr;
    if (!map || !G.player) return;
    const S = 7.0;
    const cx = w / 2, cy = h / 2;
    const pa = G.player.a;
    d.save();
    d.beginPath(); d.arc(cx, cy, Math.min(w, h) / 2 - 1, 0, 7); d.clip();
    d.translate(cx, cy);
    d.rotate(-pa);   // 캔버스 회전은 시계 방향(+)이라 시점 회전(반시계+)과 부호를 맞춘다
    const px = G.player.x, pz = G.player.z;
    const R = Math.ceil((Math.min(w, h) / 2) / S) + 2;
    const c0 = Math.floor(px), r0 = Math.floor(pz);
    for (let r = r0 - R; r <= r0 + R; r++) {
      if (r < 0 || r >= map.length) continue;
      for (let c = c0 - R; c <= c0 + R; c++) {
        if (c < 0 || c >= map[r].length) continue;
        const ch = map[r][c];
        let col = null;
        if (ch === '#') col = 'rgba(196,180,150,0.36)';
        else if (ch >= 'A' && ch <= 'Z') {
          const dr = G.doors[ch];
          col = (dr && dr.open) ? 'rgba(120,220,150,0.5)' : 'rgba(220,90,80,0.8)';
        } else if (ch === '~') col = 'rgba(70,160,190,0.5)';
        else col = 'rgba(120,110,120,0.13)';
        d.fillStyle = col;
        d.fillRect((c - px) * S, (r - pz) * S, S - 0.6, S - 0.6);
      }
    }
    // 아이템
    G.items.forEach(function (it) {
      if (it.collected || it.hidden) return;
      d.fillStyle = it.type === 'key' ? '#ffd24a' : it.type === 'talisman' ? '#ff7a5a' : it.type === 'battery' ? '#9fe870' : '#f0e0b0';
      d.beginPath(); d.arc((it.x - px) * S, (it.z - pz) * S, 2.1, 0, 7); d.fill();
    });
    // 적
    G.enemies.forEach(function (e) {
      if (e.dead || e.type === 'soul') return;
      d.fillStyle = e.type === 'hand' ? '#c040a0' : e.type === 'otter' ? '#4fd8f0' : e.type === 'cinaonna' ? '#b060ff' : '#ff4a3a';
      d.beginPath(); d.arc((e.x - px) * S, (e.z - pz) * S, e.type === 'otter' ? 5 : 3.4, 0, 7); d.fill();
      d.strokeStyle = 'rgba(255,60,60,0.4)'; d.lineWidth = 1;
      d.beginPath(); d.arc((e.x - px) * S, (e.z - pz) * S, 6.5, 0, 7); d.stroke();
    });
    // 동료
    G.allies.forEach(function (a) {
      d.fillStyle = 'rgba(110,200,255,0.85)';
      d.beginPath(); d.arc((a.x - px) * S, (a.z - pz) * S, 2.4, 0, 7); d.fill();
    });
    d.restore();
    // 플레이어
    d.fillStyle = '#fff0d0';
    d.beginPath(); d.moveTo(cx, cy - 5); d.lineTo(cx - 3.6, cy + 4); d.lineTo(cx + 3.6, cy + 4); d.closePath(); d.fill();
    d.strokeStyle = 'rgba(255,255,255,.5)'; d.stroke();
    // 목표 방향 표시
    var tgt = minimapTarget();
    if (tgt) {
      const ang = Math.atan2(tgt.x - px, -(tgt.z - pz));
      const rel = ang - pa;
      const rr = Math.min(w, h) / 2 - 9;
      const tx = cx + Math.sin(rel) * rr, ty = cy - Math.cos(rel) * rr;
      d.fillStyle = 'rgba(255,210,90,0.9)';
      d.beginPath(); d.moveTo(tx, ty - 4); d.lineTo(tx - 3.2, ty + 3); d.lineTo(tx + 3.2, ty + 3); d.closePath(); d.fill();
    }
  }
  function minimapTarget() {
    if (G.ch === 3 && G.talismans >= 3) return { x: 13.5, z: 11.5, label: '차원문' };
    if (G.ch === 4 && G.chState.altars >= 3) return { x: 13.5, z: 1.95, label: '귀환 문' };
    if (G.ch === 6 && G.chState.stations >= 3) return { x: 15.5, z: 11.5, label: '수달귀' };
    var it = G.items.find(function (i) { return !i.collected && !i.hidden && i.type !== 'battery'; });
    if (it) {
      var il = it.type === 'key' ? '열쇠' : it.type === 'talisman' ? '봉인 부적' : it.type === 'battery' ? '예비 배터리' : '단서';
      return { x: it.x, z: it.z, label: il };
    }
    if (G.interactList) {
      for (var i = 0; i < G.interactList.length; i++) {
        var o = G.interactList[i];
        if (o.kind === 'prop') { var st = G.propState(o.id); if (!st || !st.done) return { x: o.x, z: o.z, label: o.label || '조사 지점' }; }
        if (o.kind === 'door' && G.doors[o.id] && !G.doors[o.id].open) return { x: o.x, z: o.z, label: G.doors[o.id].name || '문' };
      }
    }
    return null;
  }

  // ════════════════ 입력 ════════════════
  const keyMap = {};
  function facing(x, z, cosTol) {
    const p = G.player;
    if (!p) return false;
    const dx = x - p.x, dz = z - p.z;
    const d = Math.hypot(dx, dz) || 1;
    const fx = Math.sin(p.a), fz = -Math.cos(p.a);
    return (dx / d) * fx + (dz / d) * fz > (cosTol == null ? 0.5 : cosTol);
  }
  function bindInput() {
    window.addEventListener('keydown', function (e) {
      // 피드백 입력창·방 코드 입력 중에는 게임 키로 해석하지 않는다 (WASD·T·F·Q·R·J·Space 등)
      const tEl = e.target;
      if (tEl && (tEl.tagName === 'TEXTAREA' || tEl.tagName === 'INPUT' || tEl.isContentEditable)) {
        if (e.code === 'Escape') { try { tEl.blur(); } catch (er) {} }
        return;
      }
      // 피드백 창이 열려 있으면 Esc 로만 닫는다
      if (UI.feedbackOpen && UI.feedbackOpen()) {
        if (e.code === 'Escape') {
          if (UI.confirmOpen && UI.confirmOpen()) UI.closeConfirm();
          else UI.closeFeedback();
        }
        return;
      }
      if (e.repeat) {
        if (e.code === 'KeyW' || e.code === 'KeyA' || e.code === 'KeyS' || e.code === 'KeyD' ||
          e.code === 'ArrowUp' || e.code === 'ArrowDown' || e.code === 'ArrowLeft' || e.code === 'ArrowRight') e.preventDefault();
        return;
      }
      const k = e.code;
      if (UI._cutActive && UI._cutActive()) {
        if (k === 'Space' || k === 'Enter' || k === 'KeyF') { UI._cutAdvance(); e.preventDefault(); return; }
        if (k === 'Escape') { UI._cutEnd(); return; }
      }
      if (k === 'Escape') {
        if (UI._exOpen && UI._exOpen()) { if (UI._exClose) UI._exClose(); return; }
        if (UI.confirmOpen && UI.confirmOpen()) { UI.closeConfirm(); return; }
        if (!$('#noteview').classList.contains('hidden')) { if (UI._closeNote) UI._closeNote(); return; }
        if (!$('#journal').classList.contains('hidden')) { $('#journal').classList.add('hidden'); if (UI.inGame) G.paused = false; if (UI._resetLook) UI._resetLook(); return; }
        if (!$('#chselect').classList.contains('hidden')) { $('#chselect').classList.add('hidden'); return; }
        if (UI.inGame) togglePause();
        return;
      }
      if (!UI.inGame) return;
      if (k === 'KeyT') { if (WG.Auto) WG.Auto.toggle(); return; }
      if (k === 'KeyW' || k === 'ArrowUp') { G.input.fwd = true; e.preventDefault(); }
      if (k === 'KeyS' || k === 'ArrowDown') { G.input.back = true; e.preventDefault(); }
      if (k === 'KeyA' || k === 'ArrowLeft') { G.input.left = true; e.preventDefault(); }
      if (k === 'KeyD' || k === 'ArrowRight') { G.input.right = true; e.preventDefault(); }
      if (k === 'ShiftLeft' || k === 'ShiftRight') G.input.run = true;
      if (k === 'KeyF' || k === 'KeyE') { if (G.phase === 'play') G.interact(); }
      if (k === 'KeyQ') { if (G.phase === 'play') G.throwTalisman(); }
      if (k === 'KeyR') {
        if (WG.HX && WG.HX.toggleFlash) { WG.HX.toggleFlash(); } else { G.flashOn = !G.flashOn; WG.Audio.unlock(); WG.Audio.play('click', 0.5); UI.updateHudLight(); }
        $('#set-flash') && ($('#set-flash').textContent = G.flashOn ? '켜짐' : '꺼짐');
      }
      if (k === 'KeyJ') openJournal();
      if (k === 'Space') { e.preventDefault(); if (G.phase === 'play') G.interact(); }
    });
    window.addEventListener('keyup', function (e) {
      const k = e.code;
      if (k === 'KeyW' || k === 'ArrowUp') G.input.fwd = false;
      if (k === 'KeyS' || k === 'ArrowDown') G.input.back = false;
      if (k === 'KeyA' || k === 'ArrowLeft') G.input.left = false;
      if (k === 'KeyD' || k === 'ArrowRight') G.input.right = false;
      if (k === 'ShiftLeft' || k === 'ShiftRight') G.input.run = false;
    });
    window.addEventListener('blur', function () {
      G.input.fwd = G.input.back = G.input.left = G.input.right = false; G.input.run = false;
      G.input.ax = 0; G.input.ay = 0;
    });

    // ── 마우스: 포인터락 1인칭 + 클릭 공격/상호작용 ──
    let dragging = false, lastX = 0, lastY = 0, moved = 0, lockSkip = 0;
    const isLocked = function () { return document.pointerLockElement === cvs3d; };
    cvs3d.addEventListener('contextmenu', function (e) { e.preventDefault(); });
    cvs3d.addEventListener('mousedown', function (e) {
      if (!UI.inGame || G.phase !== 'play' || G.paused || e.button !== 0) return;
      WG.Audio.unlock();
      const near = G.nearestInteract ? G.nearestInteract() : null;
      if (near && facing(near.x, near.z, 0.35)) { G.interact(); return; }
      if (isLocked()) { G.throwTalisman(); return; }
      try { if (cvs3d.requestPointerLock) cvs3d.requestPointerLock(); } catch (er) {}
      dragging = true; lastX = e.clientX; lastY = e.clientY; moved = 0;
      lockSkip = 2;   // 락 진입 직후 발생하는 비정상 movement 폭주를 건너뛴다
    });
    window.addEventListener('mouseup', function () { dragging = false; });
    document.addEventListener('pointerlockchange', function () {
      const on = isLocked();
      document.body.classList.toggle('locked', on);
      dragging = false;
      lockSkip = on ? 2 : 0;
      if (on && UI.inGame) UI.toast('마우스 고정 시점 — WASD 이동 · 클릭 부적 · Esc 해제', 'note');
    });
    cvs3d.addEventListener('mousemove', function (e) {
      if (!UI.inGame || G.phase !== 'play' || G.paused) return;
      const s = 0.0030 * sens;
      if (isLocked()) {
        if (lockSkip > 0) { lockSkip--; return; }
        const rawX = e.movementX || 0, rawY = e.movementY || 0;
        // 락 전환·브라우저 글리치에서 오는 비정상 스파이크(한 이벤트에 400px 초과)는 버리고, 나머지는 140px로 제한
        if (Math.abs(rawX) > 400 || Math.abs(rawY) > 400) return;
        const mx = U.clamp(rawX, -140, 140), my = U.clamp(rawY, -140, 140);
        G.player.a += mx * s;
        G.player.pitch = U.clamp(G.player.pitch - my * s * 0.82, -0.85, 0.85);
      } else if (dragging) {
        moved += Math.abs(e.clientX - lastX) + Math.abs(e.clientY - lastY);
        G.player.a += (e.clientX - lastX) * s * 1.25;
        G.player.pitch = U.clamp(G.player.pitch - (e.clientY - lastY) * s * 0.95, -0.85, 0.85);
        lastX = e.clientX; lastY = e.clientY;
      }
    });
    // 휠: 부적 선택 대신 시점을 조금씩 (보조)
    cvs3d.addEventListener('wheel', function (e) {
      if (UI.inGame && G.phase === 'play') { e.preventDefault(); }
    }, { passive: false });

    // ── 오른쪽 화면 드래그 시점 (멀티터치 분리) ──
    let lookId = null, lx = 0, ly = 0, lookMoved = 0, lookT0 = 0;
    // 일시정지·쪽지·조사·수첩 등 모달을 열고 닫을 때 진행 중인 시점 드래그를 끊는다(재개 직후 튐 방지)
    UI._resetLook = function () { lookId = null; dragging = false; lockSkip = 0; };
    const lookStart = function (e) {
      if (!UI.inGame || G.phase !== 'play' || G.paused) return;
      const list = e.changedTouches || [];
      const target = e.target;
      for (let i = 0; i < list.length; i++) {
        const t = list[i];
        if (UI._joyId != null && t.identifier === UI._joyId) continue;
        if (target && target.closest && (target.closest('.tbtn') || target.closest('button'))) continue;
        if (target && target.closest && target.closest('#joyzone')) continue;
        if (t.clientX < window.innerWidth * 0.46) continue;
        if (lookId != null) continue;
        lookId = t.identifier; lx = t.clientX; ly = t.clientY; lookMoved = 0; lookT0 = performance.now();
      }
    };
    const lookMove = function (e) {
      if (lookId == null || !UI.inGame || G.phase !== 'play') return;
      const list = e.changedTouches || [];
      const paused = !!G.paused;
      for (let i = 0; i < list.length; i++) {
        const t = list[i];
        if (t.identifier !== lookId) continue;
        // 일시정지 중에도 매 이벤트마다 기준점을 갱신해 두어야 재개 후 첫 이동에서 밀린 거리가 한꺼번에 튀지 않는다
        if (paused) { lx = t.clientX; ly = t.clientY; continue; }
        const dx = t.clientX - lx, dy = t.clientY - ly;
        lx = t.clientX; ly = t.clientY;
        lookMoved += Math.abs(dx) + Math.abs(dy);
        G.player.a += dx * 0.0044 * sens;
        G.player.pitch = U.clamp(G.player.pitch - dy * 0.0032 * sens, -0.85, 0.85);
      }
      if (e.cancelable) e.preventDefault();
    };
    const lookEnd = function (e) {
      const list = e.changedTouches || [];
      for (let i = 0; i < list.length; i++) {
        const t = list[i];
        if (t.identifier !== lookId) continue;
        const quick = (performance.now() - lookT0) < 280 && lookMoved < 16;
        lookId = null;
        // 살짝 탭 = 앞에 있는 것과 상호작용 (한 손 조작)
        if (quick && G.phase === 'play') {
          const near = G.nearestInteract ? G.nearestInteract() : null;
          if (near && facing(near.x, near.z, 0.3)) { G.interact(); }
        }
      }
    };
    window.addEventListener('touchstart', lookStart, { passive: true });
    window.addEventListener('touchmove', lookMove, { passive: false });
    window.addEventListener('touchend', lookEnd);
    window.addEventListener('touchcancel', lookEnd);
  }

  // ── 플로팅 조이스틱 + 액션 버튼 ──
  function bindTouch() {
    const zone = $('#joyzone'), joy = $('#joy'), knob = $('#joy-knob'), guide = $('#joy-guide');
    let jid = null, cx = 0, cy = 0;
    const R = 62, DEAD = 0.13;
    const place = function (x, y) {
      const m = 86; // 화면 가장자리 여백 (safe-area 포함)
      const hw = 76, hh = 76;
      cx = Math.min(window.innerWidth - hw - 8, Math.max(hw + 6, x));
      cy = Math.min(window.innerHeight - hh - 10, Math.max(hh + 10, y));
      if (joy) { joy.style.left = cx + 'px'; joy.style.top = cy + 'px'; }
    };
    const setStick = function (dx, dy) {
      const d = Math.hypot(dx, dy);
      let nx = 0, ny = 0, a = 0;
      if (d > 0.001) {
        nx = dx / d; ny = dy / d;
        const n = Math.min(1, d / R);
        a = n <= DEAD ? 0 : (n - DEAD) / (1 - DEAD);
        a = Math.pow(a, 1.12); // 세밀한 조작은 부드럽게, 끝은 빠르게
      }
      const kx = nx * Math.min(d, R) * 1.0, ky = ny * Math.min(d, R) * 1.0;
      if (knob) knob.style.transform = 'translate(' + kx.toFixed(1) + 'px,' + ky.toFixed(1) + 'px)';
      G.input.ax = nx * a; G.input.ay = ny * a;
      G.input.fwd = a > 0 && ny < -DEAD; G.input.back = a > 0 && ny > DEAD;
      G.input.left = a > 0 && nx < -DEAD; G.input.right = a > 0 && nx > DEAD;
    };
    const start = function (e) {
      if (!UI.inGame || G.phase !== 'play') return;
      const t = e.changedTouches ? e.changedTouches[0] : e;
      if (jid != null) return;
      jid = t.identifier; UI._joyId = jid;
      place(t.clientX, t.clientY);
      if (joy) joy.classList.remove('hidden');
      if (guide) guide.classList.add('off');
      setStick(0, 0);
      move(e);
      if (e.cancelable) e.preventDefault();
    };
    const move = function (e) {
      if (jid == null) return;
      const list = e.changedTouches || [e];
      for (let i = 0; i < list.length; i++) {
        const t = list[i];
        if (t.identifier !== jid) continue;
        setStick(t.clientX - cx, t.clientY - cy);
      }
      if (e.cancelable) e.preventDefault();
    };
    const end = function (e) {
      if (jid == null) return;
      const list = e.changedTouches || [e];
      for (let i = 0; i < list.length; i++) {
        if (list[i].identifier !== jid) continue;
        jid = null; UI._joyId = null;
        if (knob) knob.style.transform = 'translate(0,0)';
        if (joy) joy.classList.add('hidden');
        G.input.ax = 0; G.input.ay = 0;
        G.input.fwd = G.input.back = G.input.left = G.input.right = false;
      }
    };
    if (zone) {
      zone.addEventListener('touchstart', start, { passive: false });
      zone.addEventListener('touchmove', move, { passive: false });
      zone.addEventListener('touchend', end);
      zone.addEventListener('touchcancel', end);
      // 데스크톱에서도 좌클릭 드래그로 조이스틱 사용 (테스트/노트북)
      zone.addEventListener('mousedown', function (e) { if (touchMode) return; e.preventDefault(); start(e); });
      window.addEventListener('mousemove', function (e) { if (!touchMode && jid != null) move(e); });
      window.addEventListener('mouseup', function (e) { if (!touchMode && jid != null) end(e); });
    }
    const buzz = function (ms) { try { if (navigator.vibrate) navigator.vibrate(ms || 8); } catch (e) {} };
    const tapBtn = function (id, fn) {
      const b = $(id);
      if (!b) return;
      let last = 0;
      const h = function (e) {
        if (e.cancelable) e.preventDefault();
        e.stopPropagation();
        const now = performance.now();
        if (now - last < 120) return;
        last = now;
        WG.Audio.unlock();
        buzz(8);
        fn();
      };
      b.addEventListener('touchstart', h, { passive: false });
      b.addEventListener('mousedown', function (e) { if (!touchMode) h(e); });
    };
    tapBtn('#btn-use', function () { if (G.phase === 'play') G.interact(); });
    tapBtn('#btn-tails', function () { if (G.phase === 'play') G.throwTalisman(); });
    tapBtn('#btn-run', function () {
      G.input.run = !G.input.run;
      $('#btn-run').classList.toggle('on', G.input.run);
    });
    tapBtn('#btn-flash', function () {
      if (WG.HX && WG.HX.toggleFlash) { WG.HX.toggleFlash(); } else { G.flashOn = !G.flashOn; }
      $('#btn-flash').classList.toggle('off', !G.flashOn);
    });
  }


  // ════════════════ 로비 바인딩 ════════════════
  let mode = 'solo', startOpt = 'resume', aiCount = 0;
  function setMode(m) {
    mode = m;
    $$('.mtab').forEach(function (b) { b.classList.toggle('active', b.dataset.mode === m); });
    $('#row-room').classList.toggle('hidden', m === 'solo');
    $('#row-ai').classList.toggle('hidden', m === 'join');
    const st = $('#btn-start');
    if (m === 'solo') st.innerHTML = '밤의 학교로 들어가기 <span>▶</span>';
    else if (m === 'host') st.innerHTML = '방 만들고 시작 <span>▶</span>';
    else st.innerHTML = '방 들어가기 <span>▶</span>';
    if (m === 'host') { if (!$('#room-code').value) $('#room-code').value = randomCode(); $('#room-note').textContent = '이 코드를 친구에게 알려주세요.'; }
    if (m === 'join') { if (!$('#room-code').value) $('#room-code').value = ''; $('#room-note').textContent = '방 코드 4자리를 입력하세요.'; }
    WG.Audio.play('click', 0.5);
  }
  function randomCode() {
    const A = 'ABCDEFGHJKLMNPQRSTUVWXYZ23456789';
    let s = '';
    for (let i = 0; i < 4; i++) s += A[Math.floor(Math.random() * A.length)];
    return s;
  }

  function setGuideOn(v) {
    guideOn = !!v;
    U.store.set('guide', guideOn);
    const lb = $('#lobby-guide');
    if (lb) { lb.textContent = guideOn ? '켜짐' : '꺼짐'; lb.classList.toggle('on', guideOn); lb.setAttribute('aria-pressed', guideOn ? 'true' : 'false'); }
    const sg = $('#set-guide');
    if (sg) { sg.textContent = guideOn ? '켜짐' : '꺼짐'; sg.classList.toggle('on', guideOn); }
    if (!guideOn) { const gd = $('#guide'); if (gd) gd.classList.add('hidden'); }
  }
  UI.setGuideOn = setGuideOn;

  function syncLobbySettings() {
    const lv = $('#lobby-vol'), ls = $('#lobby-sens');
    if (lv) lv.value = String(Math.round(volume * 100));
    const lvv = $('#lobby-vol-val'); if (lvv) lvv.textContent = String(Math.round(volume * 100));
    if (ls) ls.value = String(sens);
    const lsv = $('#lobby-sens-val'); if (lsv) lsv.textContent = sens.toFixed(2);
    const sg = $('#set-sens'), bv = $('#set-bright'), sv = $('#set-vol');
    if (sg) sg.value = sens; const vs = $('#val-sens'); if (vs) vs.textContent = sens.toFixed(2);
    if (bv) bv.value = brightness; const vb = $('#val-bright'); if (vb) vb.textContent = brightness.toFixed(2);
    if (sv) sv.value = String(Math.round(volume * 100)); const vv = $('#val-vol'); if (vv) vv.textContent = String(Math.round(volume * 100));
    setGuideOn(guideOn);
  }

  function refreshLobby() {
    $('.lobby-ver').textContent = UI.renderer.name + ' · 6 CHAPTERS · UP TO 30 PLAYERS';
    $('#lobby-status').textContent = UI.renderer.name;
    $('#lobby-notes').textContent = G.notes.length;
    const unlocked = G.unlocked || 1;
    const rs = $('#seg-resume');
    if (rs) rs.textContent = unlocked > 1 ? ('이어하기 (' + unlocked + '장)') : '이어하기';
    // 진행 현황 스트립
    const lp = $('#lp-chapters');
    if (lp) {
      let h = '';
      for (let ch = 1; ch <= 6; ch++) {
        const m = WG.ChapterMeta[ch] || { title: ch + '장' };
        const cls = ch < unlocked ? 'done' : (ch === unlocked ? 'cur' : 'lock');
        h += '<div class="lp-ch ' + cls + '"><i>' + ('0' + ch) + '</i><b>' + U.esc(m.title) + '</b></div>';
      }
      lp.innerHTML = h;
    }
    const ln = $('#lp-notes'); if (ln) ln.textContent = '수첩 ' + G.notes.length + '/' + WG.TOTAL_NOTES;
    const la = $('#lp-ai');
    if (la) {
      let st = null;
      try { st = (WG.Auto && WG.Auto.stats) ? WG.Auto.stats() : null; } catch (e) { st = null; }
      la.textContent = st ? ('AI Lv.' + st.lv + ' · 클리어 ' + st.clears) : 'AI —';
    }
    const cp = (G.peekCheckpoint ? G.peekCheckpoint() : null);
    const lcp = $('#lp-cp');
    if (lcp) lcp.textContent = cp ? (cp.ch + '장 체크포인트 저장됨') : '체크포인트 없음';
    // 이어하기 카드
    const bc = $('#btn-continue');
    if (bc) {
      const cch = cp ? cp.ch : (unlocked > 1 ? unlocked : 0);
      if (cch > 0) {
        bc.classList.remove('hidden');
        const meta = WG.ChapterMeta[cch] || {};
        const ct = $('#continue-title'); if (ct) ct.textContent = (meta.full || (cch + '장'));
        const cs = $('#continue-sub');
        if (cs) cs.textContent = cp ? ('체크포인트에서 이어서 · ' + (meta.title || '')) : ((meta.sub || '') + ' — 저장된 진행부터');
        const tag = bc.querySelector('.cc-tag'); if (tag) tag.textContent = cp ? '체크포인트 이어하기' : '이어하기';
      } else bc.classList.add('hidden');
    }
    syncLobbySettings();
    // 첫 방문에는 1장 조작 카드를 펼쳐 둔다
    const helpEl = $('#help');
    if (helpEl && unlocked === 1 && G.notes.length === 0 && !cp && !U.store.get('helpSeen', false)) helpEl.classList.remove('hidden');
  }

  function bindLobby() {
    $('#row-room').classList.add('hidden');
    $$('.mtab').forEach(function (b) { b.addEventListener('click', function () { setMode(b.dataset.mode); }); });
    $$('#seg-ai button').forEach(function (b) {
      b.addEventListener('click', function () {
        aiCount = +b.dataset.n;
        $$('#seg-ai button').forEach(function (x) { x.classList.toggle('on', x === b); });
        WG.Audio.play('click', 0.5);
      });
    });
    $$('#seg-start button').forEach(function (b) {
      b.addEventListener('click', function () {
        if (b.dataset.start === 'select') { openChapterSelect(function (ch) { startGame(ch); }); return; }
        startOpt = b.dataset.start;
        $$('#seg-start button').forEach(function (x) { x.classList.toggle('on', x === b); });
        WG.Audio.play('click', 0.5);
      });
    });
    $('#btn-room-go').addEventListener('click', function () {
      const c = ($('#room-code').value || '').trim().toUpperCase();
      if (c.length < 3) { $('#room-note').textContent = '방 코드를 3자리 이상 입력하세요.'; return; }
      $('#room-note').textContent = '코드 ' + c + ' 로 접속합니다…';
      if (mode === 'host') { WG.Net.host(c, function (m) { $('#room-note').textContent = '방 ' + c + ' 열림 (' + (m === 'p2p' ? 'P2P' : '같은 기기') + ')'; }, function (err) { $('#room-note').textContent = err; }); }
      else { WG.Net.join(c, function (ok, err) { $('#room-note').textContent = ok ? '방 ' + c + ' 접속 완료' : (err || '접속 실패'); }); }
    });
    $('#btn-start').addEventListener('click', function () { WG.Audio.unlock(); startFlow(); });
    const bc = $('#btn-continue');
    if (bc) bc.addEventListener('click', function () { WG.Audio.unlock(); startOpt = 'resume'; $$('#seg-start button').forEach(function (x) { x.classList.toggle('on', x.dataset.start === 'resume'); }); startFlow(); });
    $('#btn-help').addEventListener('click', function () { $('#help').classList.toggle('hidden'); U.store.set('helpSeen', true); WG.Audio.play('click', 0.5); });
    const lv = $('#lobby-vol'), ls = $('#lobby-sens'), lg = $('#lobby-guide');
    if (lv) lv.addEventListener('input', function () {
      volume = (+lv.value) / 100; U.store.set('vol', volume); WG.Audio.setMaster(volume);
      const lvv = $('#lobby-vol-val'); if (lvv) lvv.textContent = lv.value;
      const sv = $('#set-vol'); if (sv) sv.value = lv.value; const vv = $('#val-vol'); if (vv) vv.textContent = lv.value;
    });
    if (ls) ls.addEventListener('input', function () {
      sens = +ls.value; U.store.set('sens', sens);
      const lsv = $('#lobby-sens-val'); if (lsv) lsv.textContent = sens.toFixed(2);
      const sg = $('#set-sens'); if (sg) sg.value = sens; const vs = $('#val-sens'); if (vs) vs.textContent = sens.toFixed(2);
    });
    if (lg) lg.addEventListener('click', function () { setGuideOn(!guideOn); WG.Audio.play('click', 0.5); });
    $('#btn-lobby-journal').addEventListener('click', function () { openJournal(); });
    $('#btn-lobby-chapters').addEventListener('click', function () { openChapterSelect(function (ch) { startGame(ch); }); });
    // 클릭 시 오디오 잠금 해제
    ['pointerdown', 'touchstart', 'keydown'].forEach(function (ev) {
      window.addEventListener(ev, function once() { WG.Audio.unlock(); }, { once: true });
    });
  }

  function startFlow() {
    if (mode === 'join') {
      const c = ($('#room-code').value || '').trim().toUpperCase();
      if (c.length < 3) { $('#room-note').textContent = '방 코드를 입력하세요.'; return; }
      $('#room-note').textContent = '접속 중…';
      WG.Net.join(c, function (ok, err) {
        if (ok) { $('#room-note').textContent = '접속 완료'; startGame(currentStartChapter()); }
        else $('#room-note').textContent = err || '접속 실패';
      });
      return;
    }
    if (mode === 'host') {
      const c = ($('#room-code').value || randomCode()).trim().toUpperCase();
      $('#room-code').value = c;
      WG.Net.localName = '나';
      WG.Net.host(c, function (m) {
        $('#room-note').textContent = '방 ' + c + ' (' + (m === 'p2p' ? 'P2P' : '같은 기기') + ')';
        showInvite(c, m);
        startGame(currentStartChapter());
      }, function (err) { $('#room-note').textContent = err; });
      return;
    }
    // 이어하기: 해당 챕터 체크포인트가 있으면 그 지점부터 복귀한다
    const cp = (startOpt === 'resume' && G.peekCheckpoint) ? G.peekCheckpoint() : null;
    if (cp && G.restoreCheckpoint) {
      U.store.set('helpSeen', true);
      G.cfg = { mode: mode, aiCount: aiCount, diff: 'normal' };
      G.allyDown = {};
      if (!UI._runStarted) { G.stats = { start: Date.now(), notes: 0, chapters: {} }; UI._runStarted = true; }
      $('#noteview').classList.add('hidden');
      $('#journal').classList.add('hidden');
      $('#chselect').classList.add('hidden');
      $('#invite-modal').classList.add('hidden');
      G.restoreCheckpoint();
      return;
    }
    startGame(currentStartChapter());
  }
  function currentStartChapter() {
    if (startOpt === 'resume') return G.unlocked > 1 ? G.unlocked : 1;
    const n = parseInt(startOpt, 10);
    return isNaN(n) ? 1 : U.clamp(n, 1, 6);
  }
  function showInvite(code, m) {
    $('#invite-modal').classList.remove('hidden');
    const link = location.origin + location.pathname + '?room=' + code;
    $('#invite-link').value = link;
    $('#invite-mode').textContent = m === 'p2p' ? 'P2P 방이 열렸어요. 링크를 친구에게 보내면 같은 방으로 들어옵니다.' : '같은 기기/브라우저 탭끼리 연결됩니다 (시그널 서버 미연결).';
  }

  function startGame(ch) {
    G.cfg = { mode: mode, aiCount: aiCount, diff: 'normal' };
    G.allyDown = {};   // 로비에서 새로 출발하면 AI 동료도 다시 합류한다
    U.store.set('helpSeen', true);
    if (!UI._runStarted || ch === 1) { G.stats = { start: Date.now(), notes: 0, chapters: {} }; UI._runStarted = true; }
    G.phase = 'play';
    UI.inGame = true;
    $('#noteview').classList.add('hidden');
    $('#journal').classList.add('hidden');
    $('#chselect').classList.add('hidden');
    $('#invite-modal').classList.add('hidden');
    if (mode === 'host') WG.Net.localName = '나';
    G.startChapter(ch, false);
  }

  // ════════════════ 게임 내 버튼 ════════════════
  function bindGame() {
    $('#btn-pause').addEventListener('click', function () { if (UI.inGame) togglePause(); });
    const autoBtn = $('#btn-auto');
    if (autoBtn) autoBtn.addEventListener('click', function () { if (WG.Auto) WG.Auto.toggle(); });
    $('#btn-journal').addEventListener('click', function () { openJournal(); });
    $('#btn-full').addEventListener('click', function () { toggleFull(); });
    $('#btn-sound').addEventListener('click', function () {
      const m = WG.Audio.toggleMute();
      $('#btn-sound').classList.toggle('off', m);
      UI.toast(m ? '🔇 소리 끔' : '🔊 소리 켬');
    });
    $('#btn-resume').addEventListener('click', function () { togglePause(false); });
    $('#btn-restart').addEventListener('click', function () {
      UI.confirm('챕터 다시 시작', '이 장을 처음부터 다시 시작할까? 지금까지의 진행과 체크포인트는 지워진다.', function () {
        $('#pause').classList.add('hidden');
        G.paused = false;
        G.retryChapter();
        UI.toast('챕터를 다시 시작했다.', 'note');
      }, '다시 시작', '취소');
    });
    const btnCp = $('#btn-cp');
    if (btnCp) btnCp.addEventListener('click', function () {
      UI.confirm('체크포인트로 돌아가기', '마지막으로 저장된 체크포인트 지점으로 돌아갈까? 이번에 더 진행한 내용은 되돌아간다.', function () {
        $('#pause').classList.add('hidden');
        G.paused = false;
        UI.hideDeath();
        if (G.restoreCheckpoint) G.restoreCheckpoint();
      }, '돌아가기', '취소');
    });
    $('#btn-to-lobby').addEventListener('click', function () { G.paused = false; UI.toLobby(); });
    $('#btn-chapter-select').addEventListener('click', function () {
      G.paused = true;
      if (UI._resetLook) UI._resetLook();
      openChapterSelect(function (ch) {
        $('#pause').classList.add('hidden');
        G.paused = false;
        G.startChapter(ch, true);
      }, true);
    });
    $('#btn-retry').addEventListener('click', function () { G.retryChapter(); });
    const btnCpRetry = $('#btn-cp-retry');
    if (btnCpRetry) btnCpRetry.addEventListener('click', function () { UI.hideDeath(); if (G.restoreCheckpoint) G.restoreCheckpoint(); });
    $('#btn-death-lobby').addEventListener('click', function () { UI.toLobby(); });
    $('#btn-end-lobby').addEventListener('click', function () { UI.toLobby(); });
    $('#btn-end-journal').addEventListener('click', function () { openJournal(); });
    const closeNote = function () {
      $('#noteview').classList.add('hidden');
      if (UI._notePaused) { UI._notePaused = false; G.paused = false; }
      if (UI._resetLook) UI._resetLook();
    };
    $('#nv-close').addEventListener('click', closeNote);
    $('#noteview').addEventListener('click', function (e) { if (e.target.id === 'noteview') closeNote(); });
    UI._closeNote = closeNote;
    $('#journal-close').addEventListener('click', function () { $('#journal').classList.add('hidden'); if (UI.inGame) G.paused = false; if (UI._resetLook) UI._resetLook(); });
    $$('.jtab').forEach(function (b) { b.addEventListener('click', function () { $$('.jtab').forEach(function (x) { x.classList.toggle('on', x === b); }); renderJournal(b.dataset.jtab); }); });
    $('#chselect-close').addEventListener('click', function () { $('#chselect').classList.add('hidden'); if (UI.inGame) { G.paused = false; $('#pause').classList.remove('hidden'); } if (UI._resetLook) UI._resetLook(); });
    $('#ch-free-toggle').addEventListener('change', function () { renderChList(); });
    $('#cs-skip').addEventListener('click', function (e) { e.stopPropagation(); if (UI._cutEnd) UI._cutEnd(); });
    $('#cutscene').addEventListener('click', function (e) {
      if (e.target.id === 'cs-skip') return;
      if (UI._cutAdvance) UI._cutAdvance();
    });
    $('#btn-invite-close').addEventListener('click', function () { $('#invite-modal').classList.add('hidden'); });
    $('#btn-copy-link').addEventListener('click', function () {
      const el = $('#invite-link');
      el.select();
      try { document.execCommand('copy'); UI.toast('링크를 복사했다.', 'good'); } catch (e) { UI.toast('길게 눌러 복사해 주세요.', 'warn'); }
    });
    // 설정
    const sSens = $('#set-sens'), sBright = $('#set-bright'), sVol = $('#set-vol');
    sSens.value = sens; $('#val-sens').textContent = sens.toFixed(2);
    sBright.value = brightness; $('#val-bright').textContent = brightness.toFixed(2);
    sVol.value = Math.round(volume * 100); $('#val-vol').textContent = Math.round(volume * 100);
    sSens.addEventListener('input', function () { sens = +sSens.value; $('#val-sens').textContent = sens.toFixed(2); U.store.set('sens', sens); });
    sBright.addEventListener('input', function () { brightness = +sBright.value; $('#val-bright').textContent = brightness.toFixed(2); document.getElementById('app').style.setProperty('--bright', brightness); U.store.set('bright', brightness); });
    sVol.addEventListener('input', function () { volume = (+sVol.value) / 100; $('#val-vol').textContent = sVol.value; WG.Audio.setMaster(volume); U.store.set('vol', volume); });
    $('#set-quality').addEventListener('click', function () {
      const q = UI.getQuality();
      const next = q < 0.7 ? 1.2 : (q < 1.05 ? 0.65 : 0.45);
      UI.setQuality(next);
      $('#set-quality').textContent = next > 1.1 ? '높음' : (next > 0.6 ? '보통' : '낮음');
    });
    $('#set-flash').addEventListener('click', function () {
      if (G.flashOn) { G.flashOn = false; }
      else if (WG.HX && WG.HX.toggleFlash) { WG.HX.toggleFlash(); }
      else { G.flashOn = true; }
      $('#set-flash').textContent = G.flashOn ? '켜짐' : '꺼짐';
      $('#set-flash').classList.toggle('on', G.flashOn);
    });
    const sGuide = $('#set-guide');
    if (sGuide) sGuide.addEventListener('click', function () { setGuideOn(!guideOn); WG.Audio.play('click', 0.5); });
    const paiR = $('#pause-ai-reset');
    if (paiR) paiR.addEventListener('click', function () {
      UI.confirm('AI 학습 초기화', 'AI가 버린 기록(위험 지형·성공 경로·클리어 기록)을 모두 지우고 Lv.1부터 다시 배우게 할까?', function () {
        if (WG.Auto && WG.Auto.resetLearn) WG.Auto.resetLearn();
        renderAiStats();
      }, '초기화', '취소');
    });
    // 확인 모달 버튼
    $('#confirm-yes').addEventListener('click', function () {
      const cb = confirmCb;
      const wasPaused = UI._confirmPaused;
      UI._confirmPaused = false;
      $('#confirm-modal').classList.add('hidden');
      confirmCb = null;
      WG.Audio.play('click', 0.55);
      if (wasPaused && G.phase === 'play') G.paused = false;
      if (cb) cb();
    });
    $('#confirm-no').addEventListener('click', function () { UI.closeConfirm(); WG.Audio.play('click', 0.45); });
    $('#confirm-modal').addEventListener('click', function (e) { if (e.target.id === 'confirm-modal') UI.closeConfirm(); });
    $('#pause-help').innerHTML = '<b>PC</b> WASD · Shift 달리기 · 드래그 시점 · F 조사 · Q 부적 · R 라이트 · J 수첩 · T 자동<br><b>모바일</b> 왼쪽 스틱 · 오른쪽 드래그 · 원형 버튼 · 오른쪽 위 자동<br><b>렌더러</b> ' + UI.renderer.name;
  }

  function renderAiStats() {
    const box = $('#pause-ai-stats');
    if (!box) return;
    let s = null;
    try { s = (WG.Auto && WG.Auto.stats) ? WG.Auto.stats() : null; } catch (e) { s = null; }
    if (!s) { box.innerHTML = '<div class="wide"><b>AI 자동 플레이 기록을 불러올 수 없다.</b></div>'; return; }
    const ev = s.evadeRate == null ? '—' : s.evadeRate + '%';
    box.innerHTML =
      '<div>레벨<b>Lv.' + s.lv + '</b></div>' +
      '<div>회차<b>' + s.episodes + '</b></div>' +
      '<div>클리어<b>' + s.clears + '</b></div>' +
      '<div>평균 시간<b>' + (s.clears ? U.clock(s.avgTime) : '—') + '</b></div>' +
      '<div>위험 칸<b>' + s.riskCells + '</b></div>' +
      '<div>성공 경로<b>' + s.routeCells + '</b></div>' +
      '<div>보스 킬<b>' + s.bossKills + '</b></div>' +
      '<div>약점 명중<b>' + s.weakHits + '</b></div>' +
      '<div>보스 회피<b>' + ev + '</b></div>' +
      '<div class="wide"><b>자동 플레이를 켜면 위험 지형(피격·끼임·동료 피해)과 성공 경로를 학습해 길찾기와 보스전에 반영한다. ↺로 기록을 지울 수 있다.</b></div>';
  }
  UI._refreshPauseAi = renderAiStats;

  function togglePause(force) {
    if (G.phase === 'dead' || G.phase === 'ending') return;
    const on = force == null ? !G.paused : force;
    G.paused = on;
    if (UI._resetLook) UI._resetLook();
    $('#pause').classList.toggle('hidden', !on);
    if (on) {
      $('#set-quality').textContent = quality > 1.1 ? '높음' : (quality > 0.6 ? '보통' : '낮음');
      $('#set-flash').textContent = G.flashOn ? '켜짐' : '꺼짐';
      $('#set-flash').classList.toggle('on', G.flashOn);
      setGuideOn(guideOn);
      const cp = (G.peekCheckpoint ? G.peekCheckpoint() : null);
      const bcp = $('#btn-cp');
      if (bcp) bcp.classList.toggle('hidden', !(cp && cp.ch === G.ch));
      renderAiStats();
      $('#pause-help').innerHTML = '<b>PC</b> WASD · Shift 달리기 · 드래그 시점 · F 조사 · Q 부적 · R 라이트 · J 수첩 · T 자동<br><b>모바일</b> 왼쪽 스틱 · 오른쪽 드래그 · 원형 버튼 · 오른쪽 위 자동<br><b>렌더러</b> ' + UI.renderer.name + ' · FPS ' + Math.round(fpsEma);
    }
    WG.Audio.play('click', 0.5);
  }

  function toggleFull() {
    const de = document.documentElement;
    if (!document.fullscreenElement && !document.webkitFullscreenElement) {
      const f = de.requestFullscreen || de.webkitRequestFullscreen;
      if (f) { try { f.call(de); } catch (e) {} }
      if (screen.orientation && screen.orientation.lock) { try { screen.orientation.lock('landscape').catch(function () {}); } catch (e) {} }
    } else {
      const ex = document.exitFullscreen || document.webkitExitFullscreen;
      if (ex) { try { ex.call(document); } catch (e) {} }
    }
    setTimeout(UI.resize, 400);
  }

  // ════════════════ 수첩 ════════════════
  function openJournal() {
    if (UI.inGame && G.phase === 'play') { G.paused = true; }
    if (UI._resetLook) UI._resetLook();
    $('#journal').classList.remove('hidden');
    $$('.jtab').forEach(function (x, i) { x.classList.toggle('on', i === 0); });
    renderJournal('notes');
    WG.Audio.play('click', 0.5);
  }
  function renderJournal(tab) {
    const body = $('#j-body');
    const ids = Object.keys(WG.Notes);
    $('#j-count').textContent = G.notes.length + '/' + ids.length;
    if (tab === 'notes') {
      // 챕터 순 정렬
      ids.sort(function (a, b) { return (WG.Notes[a].ch - WG.Notes[b].ch) || a.localeCompare(b); });
      body.innerHTML = ids.map(function (id) {
        const n = WG.Notes[id];
        const got = G.notes.indexOf(id) >= 0;
        return '<button class="j-note ' + (got ? '' : 'lock') + '" data-note="' + id + '">' +
          '<b>' + (got ? U.esc(n.title) : '??? — 미발견 단서') + '</b>' +
          '<small>' + n.ch + '장 · ' + (got ? U.esc(n.text.slice(0, 26)) + '…' : '아직 읽지 못했다') + '</small></button>';
      }).join('');
      $$('.j-note', body).forEach(function (b) {
        b.addEventListener('click', function () {
          if (G.notes.indexOf(b.dataset.note) < 0) { UI.toast('아직 발견하지 못한 단서다.', 'warn'); return; }
          UI.showNote(b.dataset.note);
        });
      });
    } else if (tab === 'chapters') {
      let html = '';
      for (let ch = 1; ch <= 6; ch++) {
        const m = WG.ChapterMeta[ch];
        const unlocked = ch <= G.unlocked;
        const done = G.stats.chapters[ch] != null || (U.store.get('save', {}) || {}).unlocked > ch;
        html += '<div class="j-ch ' + (ch < G.unlocked ? 'done' : '') + '"><div class="ic">' + m.icon + '</div><div class="tx"><b>' + U.esc(m.full) + '</b><small>' + U.esc(m.sub) + '</small></div><div class="st">' + (unlocked ? (ch < G.unlocked ? 'CLEAR' : 'OPEN') : 'LOCK') + '</div></div>';
      }
      body.innerHTML = html + '<div class="j-empty">챕터를 깨면 자동 저장되고, 다음 장이 열린다.<br>로비·일시정지에서 챕터 선택으로 다시 도전할 수 있다.</div>';
    } else {
      body.innerHTML = '<div class="jhow">' +
        '<div><b>PC</b> WASD 이동 · Shift 달리기 · 마우스 드래그(클릭하면 고정) 시점 · F/E 조사·줍기 · Q 부적 퇴마 · R 손전등 · J 수첩 · Esc 일시정지</div>' +
        '<div><b>모바일</b> 왼쪽 반투명 조이스틱 · 오른쪽 화면 드래그 시점 · 원형 버튼: 달리기 / 라이트 / 조사 / 부적 · 오른쪽 위 전체화면</div>' +
        '<div><b>1장 학교</b> 사물함에서 교실 열쇠 → 2학년 1반에서 복도 열쇠 → 복도 철문 → 뒷문.</div>' +
        '<div><b>2장 봉인지</b> 기록비 조사 → 봉인석 3곳 확인 → 저주 발동.</div>' +
        '<div><b>3장 미로</b> 봉인 부적 3장 → 차원문. 손박령은 천장을 기어오며 손톱을 긁는다. 빛을 비추면 잠깐 움찔하지만, 계속 비추면 역으로 덮친다. 부적을 맞히면 물러난다.</div>' +
        '<div><b>4장 영혼계</b> 혼불 3곳 점화 → 시네온나. 영혼에 가까우면 느려진다. 시선 고정 중 마주 보면 붉은 잔상을 남기고 돌진하고, 눈을 피하면 순간이동한다.</div>' +
        '<div><b>5장 왜곡된 학교</b> 수영장 열쇠(사물함실) → 전기실 차단기 → 수영장 문.</div>' +
        '<div><b>6장 수영장</b> 배전반·제단 3곳 → 수달귀. 잠수해 거품만 보이면 곧 솟구친다. 물결 공격 직후 이마의 봉인 인장이 드러나며, 그때 부적은 2배 피해.</div>' +
        '<div><b>부적</b> 빗나간 부적은 바닥에 떨어져 다시 주울 수 있다. 제단/스테이션 작동 시 부적이 보충된다.</div>' +
        '<div><b>길잡이</b> 화면 위 길잡이가 현재 목표의 방향과 거리를 알려준다. 일시정지나 로비 설정에서 켜고 끌 수 있다.</div>' +
        '<div><b>체크포인트</b> 문을 열거나 열쇠·부적을 얻거나 장치를 작동하면 자동 저장된다. 사망하면 체크포인트로 돌아가거나 챕터를 처음부터 다시 시작할 수 있다.</div>' +
        '<div><b>AI 학습</b> 일시정지 화면에서 AI 자동 플레이의 레벨·클리어·위험 칸·회피율을 확인하고 ↺로 초기화할 수 있다.</div>' +
        '</div>';
    }
  }
  UI.renderJournal = renderJournal;

  // ════════════════ 챕터 선택 ════════════════
  let chCb = null, chInGame = false;
  function openChapterSelect(cb, inGame) {
    chCb = cb; chInGame = !!inGame;
    $('#chselect').classList.remove('hidden');
    $('#ch-note').textContent = inGame ? '챕터를 선택하면 즉시 그 장으로 이동한다.' : '진행한 챕터는 언제든 다시 플레이할 수 있다.';
    renderChList();
    WG.Audio.play('click', 0.5);
  }
  function renderChList() {
    const free = $('#ch-free-toggle').checked;
    const list = $('#ch-list');
    let html = '';
    for (let ch = 1; ch <= 6; ch++) {
      const m = WG.ChapterMeta[ch];
      const unlocked = free || ch <= G.unlocked;
      html += '<button class="ch-item ' + (ch === G.ch && UI.inGame ? 'cur' : '') + '" data-ch="' + ch + '" ' + (unlocked ? '' : 'disabled') + '>' +
        '<div class="ic">' + m.icon + '</div><div class="tx"><b>' + U.esc(m.full) + '</b><small>' + U.esc(m.sub) + '</small></div>' +
        '<div class="lk">' + (unlocked ? '▶' : '🔒') + '</div></button>';
    }
    list.innerHTML = html;
    $$('.ch-item', list).forEach(function (b) {
      b.addEventListener('click', function () {
        if (b.disabled) return;
        const ch = +b.dataset.ch;
        $('#chselect').classList.add('hidden');
        if (chCb) chCb(ch);
      });
    });
  }

  // ════════════════ 시작 ════════════════
  window.addEventListener('DOMContentLoaded', function () {
    try { UI.boot(); } catch (e) { console.error(e); $('#boot-line').textContent = '오류: ' + e.message; }
  });
})();
