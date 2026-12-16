/* 플레이타임 : 블루 핸드 — UI · 입력 · 오버레이 · 부트스트랩 */
(function () {
  const PT = (window.PT = window.PT || {});
  const U = PT.U, A = PT.Audio, Wd = PT.World, Game = PT.Game;
  const UI = (PT.UI = {});

  const $ = (s, r) => (r || document).querySelector(s);
  const $$ = (s, r) => Array.from((r || document).querySelectorAll(s));

  UI.inGame = false;
  UI.paused = false;
  UI.resultOpen = false;
  UI.quality = 'auto';
  UI.sensitivity = 1;
  UI.brightness = 1;
  UI.autoScale = 0.82;
  UI.autoT = 0;
  UI.fpsEma = 60;
  UI.scale = 1;
  UI.joy = { x: 0, y: 0 };
  UI.keys = {};
  UI.runTouch = false;
  UI.hintT = 0;
  UI.mode = 'solo';
  UI.aiCount = 3;
  UI.difficulty = 'normal';
  UI.roomCode = '';
  UI.isTouch = ('ontouchstart' in window) || (navigator.maxTouchPoints > 0);
  UI.renderer = null;
  UI.glFailed = false;

  function opt(sel, id) {
    const el = $(sel);
    if (!el) return;
    if (id != null) el.id = id;
  }

  /* ================= 부트 ================= */
  UI.boot = function () {
    Wd.build();
    PT.Art.buildAtlas();
    A.load('');
    try {
      UI.renderer = new PT.GL3D($('#view'));
    } catch (e) {
      console.warn('GL3D init failed', e);
      UI.renderer = null;
    }
    if (!UI.renderer || !UI.renderer.ok) {
      try { UI.renderer = new PT.RC2D($('#view')); } catch (e) { console.error('2D fallback failed', e); }
      UI.glFailed = true;
    }
    if (UI.isTouch) document.body.classList.add('touch');
    const st = $('#lobby-status');
    if (st) st.textContent = (UI.renderer && UI.renderer.name ? UI.renderer.name : '2D') + ' 렌더러 · ' + (UI.glFailed ? 'WebGL 차단 → 2D 폴백' : 'WebGL 3D 가동');

    UI.quality = U.storage.get('quality', 'auto');
    UI.sensitivity = U.storage.get('sens', 1);
    UI.brightness = U.storage.get('bright', 1);
    UI.autoScale = UI.isTouch ? 0.78 : 0.88;
    const qn = { auto: '자동', high: '고', mid: '중', low: '저' };
    if ($('#btn-quality')) $('#btn-quality').textContent = qn[UI.quality] || '자동';
    syncSettingsUI();

    wireLobby();
    wireHud();
    wirePause();
    wireChat();
    wireInvite();
    wireInputs();

    // 초대 링크로 들어온 경우
    const pend = PT.Net && PT.Net.readLink ? PT.Net.readLink() : '';
    if (pend) {
      $('#room-code').value = pend;
      setMode('join');
      $('#room-note').textContent = '초대 링크로 들어왔어요! [방 입장하기]를 누르면 같은 방 화면으로 들어갑니다.';
      UI.roomCode = pend;
    } else {
      setMode('solo');
    }

    applyQuality(true);
    window.addEventListener('resize', () => applyQuality(true));
    window.addEventListener('orientationchange', () => setTimeout(() => applyQuality(true), 220));
    document.addEventListener('visibilitychange', () => {
      if (document.hidden && UI.inGame && !UI.paused && !UI.resultOpen && PT.G && !PT.G.over) togglePause(true);
    });

    const boot = $('#boot');
    if (boot) setTimeout(() => { boot.classList.add('done'); setTimeout(() => boot.classList.add('hidden'), 550); }, 650);
    UI.lastNow = performance.now();
    UI.raf = requestAnimationFrame(loop);
  };

  /* ================= 설정/화질 ================= */
  function syncSettingsUI() {
    if ($('#set-sens')) { $('#set-sens').value = UI.sensitivity; $('#val-sens').textContent = Number(UI.sensitivity).toFixed(2); }
    if ($('#set-bright')) { $('#set-bright').value = UI.brightness; $('#val-bright').textContent = Number(UI.brightness).toFixed(2); }
    if ($('#set-quality')) $('#set-quality').textContent = ({ auto: '자동', high: '고', mid: '중', low: '저' })[UI.quality] || '자동';
    if ($('#set-sound')) $('#set-sound').textContent = A.muted ? '🔇 꺼짐' : '🔊 켜짐';
    if (PT.G) PT.G.brightness = UI.brightness;
  }
  UI.syncSettingsUI = syncSettingsUI;

  function baseScale() {
    if (UI.quality === 'high') return 1;
    if (UI.quality === 'mid') return 0.74;
    if (UI.quality === 'low') return 0.52;
    return UI.autoScale || 0.8;
  }
  function applyQuality() {
    if (!UI.renderer) return;
    const rect = $('#app').getBoundingClientRect();
    const dpr = Math.min(window.devicePixelRatio || 1, 2);
    let scale = baseScale() * Math.min(dpr, 1.7);
    if (UI.renderer.name === '2D RAYCAST') scale = Math.min(scale, 0.92);
    UI.scale = scale;
    UI.renderer.resize(rect.width, rect.height, scale);
    const fx = $('#fx');
    if (fx) {
      const fs = Math.min(dpr, 2);
      const fw = Math.max(2, Math.round(rect.width * fs)), fh = Math.max(2, Math.round(rect.height * fs));
      if (fx.width !== fw || fx.height !== fh) { fx.width = fw; fx.height = fh; }
      UI.fxW = rect.width; UI.fxH = rect.height; UI.fxDpr = fs;
    }
  }
  UI.applyQuality = applyQuality;

  function setQuality(q) {
    UI.quality = q;
    U.storage.set('quality', q);
    const qn = { auto: '자동', high: '고', mid: '중', low: '저' };
    if ($('#btn-quality')) $('#btn-quality').textContent = qn[q] || '자동';
    if ($('#set-quality')) $('#set-quality').textContent = qn[q] || '자동';
    applyQuality();
  }
  UI.setQuality = setQuality;

  function autoQuality(dt) {
    if (UI.quality !== 'auto' || !UI.inGame) return;
    UI.autoT += dt;
    if (UI.autoT < 1.7) return;
    UI.autoT = 0;
    if (UI.fpsEma < 26 && UI.autoScale > 0.5) { UI.autoScale = Math.max(0.46, UI.autoScale - 0.1); applyQuality(); }
    else if (UI.fpsEma > 51 && UI.autoScale < 1) { UI.autoScale = Math.min(1, UI.autoScale + 0.06); applyQuality(); }
    // [v3] 프레임이 낮으면 그림자 → 끔, 충분히 빠르고 해상도가 회복되면 다시 켬
    if (UI.renderer && UI.renderer.setShadows) {
      if (UI.fpsEma < 20 && UI.renderer.shadowsOn) UI.renderer.setShadows(false);
      else if (UI.fpsEma > 54 && !UI.renderer.shadowsOn && UI.autoScale >= 0.86) UI.renderer.setShadows(true);
    }
  }

  /* ================= 루프 ================= */
  function loop(now) {
    UI.raf = requestAnimationFrame(loop);
    const dt = Math.min(0.06, (now - (UI.lastNow || now)) / 1000);
    UI.lastNow = now;
    if (!UI.inGame) return;
    if (dt > 0) UI.fpsEma = UI.fpsEma * 0.94 + (1 / dt) * 0.06;
    let scene;
    if (!UI.paused && !UI.resultOpen) {
      UI.hintT += dt;
      if (UI.hintT > 12 && !UI.hintOff) {
        UI.hintOff = true;
        $('#hint-pc').classList.add('off'); $('#hint-touch').classList.add('off');
      }
      const k = UI.keys;
      const mx = (k.right ? 1 : 0) - (k.left ? 1 : 0) + UI.joy.x;
      const my = (k.up ? 1 : 0) - (k.down ? 1 : 0) - UI.joy.y;
      try {
        Game.update(dt, { mx, my, sprint: !!(k.sprint || UI.runTouch) });
      } catch (e) { console.error('update', e); }
    }
    try {
      scene = Game.buildScene();
    } catch (e) { console.error('scene', e); return; }
    try {
      UI.renderer.render(scene, UI.quality);
    } catch (e) { console.error('render', e); }
    try { drawFx(dt, scene); } catch (e) { console.error('fx', e); }
    tickHud(dt);
    autoQuality(dt);
  }

  /* ================= 로비 ================= */
  function setMode(mode) {
    UI.mode = mode;
    $$('.mtab').forEach((b) => b.classList.toggle('active', b.dataset.mode === mode));
    const join = mode === 'join';
    $('#row-room').classList.toggle('hidden', !join);
    $('#row-ai').classList.toggle('hidden', join);
    $('#row-diff').classList.toggle('hidden', join);
    const b = $('#btn-start');
    if (b) {
      b.firstChild.textContent = mode === 'solo' ? '혼자 시작하기 ' : mode === 'host' ? '방 만들고 시작하기 ' : '방 입장하기 ';
      b.querySelector('span').textContent = join ? '↗' : '▶';
    }
    const go = $('#btn-room-go');
    if (go) go.textContent = join ? '지우기' : '새 코드';
    if (!join) $('#room-note').textContent = '';
    else if (PT.Net && PT.Net.pending) {
      $('#room-code').value = PT.Net.pending;
      $('#room-note').textContent = '초대 링크 코드가 입력됐어요 — [방 입장하기]를 누르세요!';
      UI.roomCode = PT.Net.pending;
    }
  }

  function wireLobby() {
    $$('.mtab').forEach((b) => b.addEventListener('click', () => { A.unlock(); setMode(b.dataset.mode); }));
    $$('#seg-ai button').forEach((b) => b.addEventListener('click', () => {
      $$('#seg-ai button').forEach((x) => x.classList.remove('on'));
      b.classList.add('on'); UI.aiCount = +b.dataset.n;
    }));
    $$('#seg-diff button').forEach((b) => b.addEventListener('click', () => {
      $$('#seg-diff button').forEach((x) => x.classList.remove('on'));
      b.classList.add('on'); UI.difficulty = b.dataset.d;
    }));
    $('#btn-room-go').addEventListener('click', () => {
      if (UI.mode === 'join') { $('#room-code').value = ''; $('#room-note').textContent = '방 코드를 입력하세요.'; }
    });
    $('#room-code').addEventListener('input', (e) => { e.target.value = e.target.value.toUpperCase().replace(/[^A-Z0-9]/g, ''); });
    $('#btn-help').addEventListener('click', () => $('#help').classList.toggle('hidden'));
    $('#btn-start').addEventListener('click', () => {
      A.unlock();
      if (UI.mode === 'solo') { tryFullscreen(); enterGame({ mode: 'solo', aiCount: UI.aiCount, difficulty: UI.difficulty, playerName: '나' }); }
      else if (UI.mode === 'host') startHost();
      else startJoin();
    });
  }

  function genCode() {
    const chars = 'ABCDEFGHJKLMNPQRSTUVWXYZ23456789';
    let s = '';
    for (let i = 0; i < 4; i++) s += chars[Math.floor(Math.random() * chars.length)];
    return s;
  }

  function startHost() {
    const btn = $('#btn-start');
    const note = $('#room-note');
    btn.disabled = true;
    btn.firstChild.textContent = '방 여는 중… ';
    let retried = false;
    const tryHost = () => {
      const code = genCode();
      const cfg = { mode: 'host', aiCount: UI.aiCount, difficulty: UI.difficulty, room: code, playerName: '방장' };
      PT.Net.host(code, cfg, (netMode) => {
        btn.disabled = false;
        btn.firstChild.textContent = '방 만들고 시작하기 ';
        UI.roomCode = code;
        enterGame(cfg);
        if (netMode === 'local') {
          if (PT.Game) Game.say('로컬 모드: 같은 기기의 다른 탭에서만 입장할 수 있어요 (방 코드 ' + code + ')', 4.2);
          note.textContent = '로컬 모드 — 신호 서버 연결 실패';
        } else {
          if (PT.Game) Game.say('방이 만들어졌어요! 코드 ' + code + ' — 초대 링크를 친구에게 보내세요.', 3.6);
        }
        showRoomChip();
        setTimeout(openInviteModal, 350);
      }, (err) => {
        if (!retried && err === '이미 사용 중인 방 코드') { retried = true; tryHost(); return; }
        btn.disabled = false;
        btn.firstChild.textContent = '방 만들고 시작하기 ';
        note.textContent = '방 생성 실패: ' + (err || '네트워크 오류');
      });
    };
    tryHost();
  }

  function startJoin() {
    const code = ($('#room-code').value || '').trim().toUpperCase();
    const note = $('#room-note');
    if (!/^[A-Z0-9]{3,8}$/.test(code)) { note.textContent = '방 코드를 4자리 입력하세요 (영문/숫자).'; return; }
    const btn = $('#btn-start');
    btn.disabled = true; btn.firstChild.textContent = '입장 중… ';
    tryFullscreen();
    const pname = '친구' + Math.floor(10 + Math.random() * 89);
    PT.Net.join(code, { mode: 'join', playerName: pname }, (ok, err) => {
      btn.disabled = false; btn.firstChild.textContent = '방 입장하기 ';
      if (ok) {
        UI.roomCode = code;
        const cfg = { mode: 'join', mode2: 'join', aiCount: 0, difficulty: 'normal', room: code, playerName: pname };
        enterGame(cfg);
        showRoomChip();
        if (PT.Game) Game.say('방 ' + code + '에 접속했어요! (' + (PT.Net.mode === 'local' ? '로컬 모드' : 'P2P 연결') + ')', 3.2);
      } else {
        note.textContent = '입장 실패: ' + (err || '방을 찾을 수 없음');
      }
    });
  }

  UI.restartHost = function () {
    if (!PT.G || !PT.G.cfg) return;
    const cfg = Object.assign({}, PT.G.cfg, { mode: 'host', room: UI.roomCode || PT.Net.room || PT.G.cfg.room });
    enterGame(cfg);
    if (PT.Game) Game.say('새 게임을 시작했습니다!', 2.4);
  };

  function showRoomChip() {
    const chip = $('#room-chip');
    if (!chip) return;
    const room = PT.Net.room || UI.roomCode || '';
    if (!room) { chip.classList.add('hidden'); return; }
    chip.classList.remove('hidden');
    chip.querySelector('b').textContent = room + (PT.Net.mode === 'local' ? ' · 로컬' : '');
  }

  function enterGame(cfg) {
    UI.inGame = true;
    UI.resultOpen = false;
    UI.paused = false;
    UI.hintT = 0;
    UI.hintOff = false;
    UI.joy = { x: 0, y: 0 };
    UI.keys = {};
    UI.runTouch = false;
    A.unlock();
    // 호스트 재시작 시 접속자 유지
    let guests = [];
    if (cfg.mode === 'host' && PT.Net && PT.Net.isHost && PT.G && PT.G.players) guests = PT.G.players.filter((p) => p.guest);
    $('#lobby').classList.add('hidden');
    $('#hud').classList.remove('hidden');
    $('#result').classList.add('hidden');
    $('#pause').classList.add('hidden');
    $('#jumpscare').classList.add('hidden');
    $('#invite-modal').classList.add('hidden');
    hideChat();
    Game.start(cfg);
    if (guests.length && PT.Net && PT.Net.isHost) {
      PT.G.players.push(...guests);
      PT.Net.players = PT.G.players;
      PT.Net.broadcastSnapshot(true);
    }
    PT.G.brightness = UI.brightness;
    UI.renderRadio(PT.G.radio);
    showRoomChip();
    const inviteBtn = $('#btn-invite');
    if (inviteBtn) inviteBtn.classList.toggle('hidden', !PT.Net.room);
    $('#hint-pc').classList.remove('off'); $('#hint-touch').classList.remove('off');
    syncSettingsUI();
    applyQuality();
  }
  UI.enterGame = enterGame;

  /* ================= HUD ================= */
  function wireHud() {
    $('#btn-quality').addEventListener('click', () => {
      const order = ['auto', 'high', 'mid', 'low'];
      setQuality(order[(order.indexOf(UI.quality) + 1) % order.length]);
    });
    $('#btn-sound').addEventListener('click', toggleSound);
    $('#btn-full').addEventListener('click', toggleFullscreen);
    $('#btn-pause').addEventListener('click', () => togglePause());
    $('#room-chip').addEventListener('click', openInviteModal);
    // 터치 버튼
    bindPress($('#btn-hand-l'), () => Game.fireHand(0));
    bindPress($('#btn-hand-r'), () => Game.fireHand(1));
    bindPress($('#btn-use'), () => Game.interact());
    bindPress($('#btn-light'), toggleLight);
    const run = $('#btn-run');
    const setRun = (v) => { UI.runTouch = v; run.classList.toggle('on', v); };
    run.addEventListener('pointerdown', (e) => { e.preventDefault(); setRun(true); try { run.setPointerCapture(e.pointerId); } catch (er) {} });
    run.addEventListener('pointerup', (e) => { e.preventDefault(); setRun(false); });
    run.addEventListener('pointercancel', () => setRun(false));
    run.addEventListener('pointerleave', () => setRun(false));
    wireJoystick();
  }

  function bindPress(el, fn) {
    if (!el) return;
    el.addEventListener('pointerdown', (e) => { e.preventDefault(); e.stopPropagation(); A.unlock(); fn(); });
    el.addEventListener('contextmenu', (e) => e.preventDefault());
  }

  function toggleSound() {
    const muted = A.toggleMute();
    if (PT.G) Game.say(muted ? '소리 끔 🔇' : '소리 켬 🔊', 1.5);
    syncSettingsUI();
  }

  function toggleLight() {
    if (!PT.G || !PT.G.player) return;
    PT.G.player.light = !PT.G.player.light;
    $('#btn-light').classList.toggle('off', !PT.G.player.light);
    A.play('retract', 0.28, 1.3);
  }

  function writeLineEl(item, cls) {
    const d = document.createElement('div');
    d.className = cls + ' ' + (item.tone || 'info');
    const b = document.createElement('b'); b.textContent = item.who || '무전';
    d.appendChild(b);
    d.appendChild(document.createTextNode(item.text || ''));
    return d;
  }

  UI.extraLog = [];
  UI.pushRadio = function (who, text, tone, extra) {
    const item = { who, text, tone: tone || 'info' };
    if (extra) { UI.extraLog.push(item); if (UI.extraLog.length > 12) UI.extraLog.shift(); }
    const rp = $('#radio-panel');
    if (rp) {
      rp.appendChild(writeLineEl(item, 'radio-line'));
      while (rp.children.length > 4) rp.removeChild(rp.firstChild);
    }
    const log = $('#chat-log');
    if (log) {
      log.appendChild(writeLineEl(item, 'cl'));
      while (log.children.length > 80) log.removeChild(log.firstChild);
      log.scrollTop = log.scrollHeight;
    }
  };

  UI.renderRadio = function (lines) {
    const rp = $('#radio-panel'), log = $('#chat-log');
    if (log) {
      log.innerHTML = '';
      for (const it of lines || []) log.appendChild(writeLineEl(it, 'cl'));
      for (const it of UI.extraLog || []) log.appendChild(writeLineEl(it, 'cl'));
      log.scrollTop = log.scrollHeight;
    }
    if (rp) {
      rp.innerHTML = '';
      const arr = (lines || []).slice(-3);
      for (const it of arr) rp.appendChild(writeLineEl(it, 'radio-line'));
    }
  };

  UI.setMsg = function (text) {
    const el = $('#msg');
    if (!el) return;
    if (text) { el.textContent = text; el.classList.add('on'); }
    else el.classList.remove('on');
  };

  UI.updateObjective = function (obj) {
    const t = $('#obj-text');
    if (t && obj) t.textContent = obj.text;
  };

  function tickHud(dt) {
    if (!PT.G || !PT.G.player) return;
    const G = PT.G, p = G.player;
    // 목표 화살표/거리
    if (G.obj && G.obj.target) {
      const tg = G.obj.target;
      const rel = U.angDiff(U.angTo(p.x, p.z, tg.x, tg.z), p.a);
      const ar = $('#obj-arrow');
      if (ar) ar.style.transform = `rotate(${(rel * 180 / Math.PI).toFixed(0)}deg)`;
      const d = U.dist2(p.x, p.z, tg.x, tg.z);
      const z = Wd.zoneAt(tg.x, tg.z);
      const od = $('#obj-dist');
      if (od) od.textContent = `${tg.label || ''} · ${z && z.name ? z.name + ' · ' : ''}${Math.round(d)}m`;
      const ot = $('#obj-text');
      if (ot && ot.textContent !== G.obj.text) ot.textContent = G.obj.text;
    }
    // 칩
    const sv = Game.survivorInfo ? Game.survivorInfo() : { alive: 1, total: 1 };
    setChip('#chip-survivors', sv.alive + '/' + sv.total, sv.lost > 0);
    setChip('#chip-power', (G.powerCount || 0) + '/3', !!G.powered);
    const etxt = G.caseOpened ? 'CLEAR' : G.abyssOpen ? '양귀비' : G.ventChase ? (G.crateDropped ? '추락' : '추격') : G.scannerDone ? '환기구' : G.redHand ? (G.make.leverPulled ? '검수' : G.make.done ? '레버' : '조립') : G.powered ? '빨간손' : G.keyTaken ? '전원' : G.securityOpen ? '열쇠' : G.blueHand ? '코드' : '입구';
    setChip('#chip-escape', etxt, !!G.caseOpened);
    // 그랩팩 버튼 잠금 표시
    const hl = $('#btn-hand-l'), hr = $('#btn-hand-r');
    if (hl) hl.classList.toggle('locked', !G.blueHand);
    if (hr) hr.classList.toggle('locked', !G.redHand);
    // 스태미나
    const sf = $('#stam-fill');
    if (sf) {
      sf.style.width = U.clamp(G.stamina, 0, 100) + '%';
      sf.classList.toggle('low', G.stamina < 30);
      sf.parentElement.classList.toggle('exhausted', !!G.exhausted);
    }
    // 프롬프트
    const pr = Game.getPrompt ? Game.getPrompt() : null;
    const pel = $('#prompt');
    if (pel) {
      if (pr) {
        pel.classList.remove('hidden');
        $('#prompt-key').textContent = pr.key || 'F';
        $('#prompt-text').textContent = pr.text;
      } else pel.classList.add('hidden');
    }
    const useBtn = $('#btn-use');
    if (useBtn) useBtn.classList.toggle('ready', !!(pr && (pr.act === 'blue' || pr.act === 'red' || pr.act === 'case' || pr.act === 'hand')));
    const lb = $('#btn-light');
    if (lb) lb.classList.toggle('off', !p.light);
    // 위험/환기구 오버레이
    const vd = $('#vfx-danger'); if (vd) vd.style.opacity = U.clamp(G.danger * 0.5 + (G.over && !G.won ? 0.45 : 0) + (G.blackout > 0 ? Math.min(0.82, G.blackout * 0.62) : 0), 0, 0.95).toFixed(2);
    const vv = $('#vfx-vent'); if (vv) vv.style.opacity = G.ventChase ? (0.28 + Math.sin(G.t * 15) * 0.1).toFixed(2) : '0';
    if (G.ventChase) $('#hud').classList.add('danger'); else $('#hud').classList.remove('danger');
  }

  function setChip(sel, txt, ok) {
    const el = $(sel);
    if (!el) return;
    const b = el.querySelector('b');
    if (b && b.textContent !== String(txt)) b.textContent = txt;
    el.classList.toggle('ok', !!ok);
  }

  /* ================= FX 오버레이 (팔 · 와이어 · 조준) ================= */
  function hash(n) {
    const s = Math.sin(n * 127.1 + 311.7) * 43758.5453;
    return s - Math.floor(s);
  }

  function drawSpark(ctx, x, y, blue, t) {
    const seed = Math.floor(t * 22);
    ctx.save();
    ctx.lineCap = 'round';
    for (let i = 0; i < 9; i++) {
      const a = hash(i + seed * 0.37) * Math.PI * 2;
      const r0 = 6 + hash(i * 3.1 + seed) * 16;
      const r1 = r0 + 8 + hash(i * 5.7 + seed * 2) * 18;
      ctx.strokeStyle = i % 3 === 0 ? '#ffffff' : (blue ? '#bfe0ff' : '#ffc5cc');
      ctx.lineWidth = 1.2 + hash(i + seed * 1.7) * 1.6;
      ctx.globalAlpha = 0.55 + hash(i * 2.2 + seed) * 0.45;
      ctx.beginPath();
      ctx.moveTo(x + Math.cos(a) * r0, y + Math.sin(a) * r0);
      ctx.lineTo(x + Math.cos(a + 0.35) * ((r0 + r1) / 2), y + Math.sin(a + 0.35) * ((r0 + r1) / 2));
      ctx.lineTo(x + Math.cos(a - 0.1) * r1, y + Math.sin(a - 0.1) * r1);
      ctx.stroke();
    }
    ctx.restore();
  }

  function drawFx(dt, scene) {
    const canvas = $('#fx');
    if (!canvas) return;
    const ctx = canvas.getContext('2d');
    const W = UI.fxW, H = UI.fxH, dpr = UI.fxDpr || 1;
    ctx.setTransform(1, 0, 0, 1, 0, 0);
    ctx.clearRect(0, 0, canvas.width, canvas.height);
    ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
    if (!PT.G || !PT.G.running) return;
    const G = PT.G, p = G.player, cam = scene.cam, fov = scene.fov || 78;
    const proj = (x, y, z) => U.project(cam, x, y, z, W, H, fov);

    // 동료/플레이어 이름표
    if (!UI.paused && !UI.resultOpen && Game.nearbyLabels) {
      const labels = Game.nearbyLabels();
      ctx.save();
      ctx.textAlign = 'center';
      for (const lb of labels) {
        const pr = proj(lb.x, lb.y, lb.z);
        if (pr.depth < 0.55 || pr.x < -70 || pr.x > W + 70 || pr.y < -30 || pr.y > H + 30) continue;
        const a = U.clamp(1.15 - lb.dist / 5.2, 0.25, 0.95);
        ctx.globalAlpha = a;
        ctx.font = '700 11px Pretendard, sans-serif';
        const tw = ctx.measureText(lb.text).width;
        ctx.fillStyle = 'rgba(5,10,18,.72)';
        roundRectCtx(ctx, pr.x - tw / 2 - 6, pr.y - 15, tw + 12, 17, 6); ctx.fill();
        ctx.fillStyle = lb.color || '#9fe6ff';
        ctx.fillText(lb.text, pr.x, pr.y - 3);
        if (lb.sub) { ctx.font = '9px Pretendard, sans-serif'; ctx.fillStyle = 'rgba(210,230,245,.8)'; ctx.fillText(lb.sub, pr.x, pr.y + 10); }
      }
      ctx.restore();
    }

    // 조준선
    const cx = W / 2, cy = H / 2;
    const aim = (!UI.paused && !UI.resultOpen && !G.over && Game.aimTarget) ? Game.aimTarget() : null;
    let aimScreen = null;
    if (aim) {
      const pr = proj(aim.x, aim.y, aim.z);
      aimScreen = pr;
    }
    if (!UI.resultOpen) {
      ctx.save();
      const aimCol = aim ? (aim.side === 0 ? '#8bc4ff' : aim.side === 2 ? '#ffd76a' : '#ff8d9b') : null;
      const col = aimCol || 'rgba(230,245,255,.62)';
      ctx.strokeStyle = col; ctx.fillStyle = col; ctx.lineWidth = 1.8; ctx.lineCap = 'round';
      ctx.beginPath(); ctx.arc(cx, cy, 1.7, 0, 7); ctx.fill();
      const g = aim ? 11 : 7;
      for (const [sx, sy] of [[-1, -1], [1, -1], [-1, 1], [1, 1]]) {
        ctx.beginPath();
        ctx.moveTo(cx + sx * g, cy + sy * (g - 5)); ctx.lineTo(cx + sx * g, cy + sy * g); ctx.lineTo(cx + sx * (g - 5), cy + sy * g);
        ctx.stroke();
      }
      if (aim) {
        ctx.globalAlpha = 0.8;
        ctx.font = '700 11px Pretendard, sans-serif'; ctx.textAlign = 'center';
        const lbl = p ? (aim.side === 0 ? 'L' : aim.side === 1 ? 'R' : 'L/R') : 'L/R';
        const label = lbl + ' · ' + aim.name;
        const tw = ctx.measureText(label).width;
        ctx.fillStyle = 'rgba(5,10,18,.72)';
        roundRectCtx(ctx, cx - tw / 2 - 7, cy + 23, tw + 14, 19, 7); ctx.fill();
        ctx.fillStyle = col; ctx.fillText(label, cx, cy + 36);
        if (aimScreen && aimScreen.depth > 0.4) {
          const tx = U.clamp(aimScreen.x, 16, W - 16), ty = U.clamp(aimScreen.y, 16, H - 16);
          const pulse = 20 + Math.sin(G.t * 8) * 2.5;
          ctx.globalAlpha = 0.75;
          ctx.strokeStyle = col; ctx.lineWidth = 2.2;
          ctx.beginPath(); ctx.arc(tx, ty, pulse, 0, 7); ctx.stroke();
          ctx.globalAlpha = 0.4;
          ctx.beginPath(); ctx.arc(tx, ty, pulse + 6, 0, 7); ctx.stroke();
        }
      }
      ctx.restore();
    }

    // [v4] 전원 기둥 전선에 전류가 흐를 때 — 기둥 사이 아크 (3D·2D 공통)
    if (p && G.pillars && !UI.paused && !UI.resultOpen && !G.over) {
      const lit = Wd.pillars.filter((q) => G.pillars[q.id]);
      const seed = Math.floor(G.t * 26);
      ctx.save();
      ctx.globalCompositeOperation = 'lighter';
      ctx.lineCap = 'round';
      for (let i = 0; i < lit.length; i++) {
        const A0 = lit[i], A1 = lit[(i + 1) % lit.length];
        const a0 = proj(A0.x, 1.55, A0.z);
        if (a0.depth < 0.2) continue;
        if (lit.length > 1 && A1 !== A0) {
          const a1 = proj(A1.x, 1.55, A1.z);
          const dm = U.dist2(p.x, p.z, (A0.x + A1.x) / 2, (A0.z + A1.z) / 2);
          if (a1.depth > 0.2 && dm < 18) {
            const alpha = U.clamp(1.1 - dm / 16, 0.15, 0.9);
            for (let k = 0; k < 3; k++) {
              ctx.strokeStyle = k === 0 ? '#eaf6ff' : (k === 1 ? '#7fc0ff' : '#b8e0ff');
              ctx.lineWidth = k === 0 ? 2.4 : 1.5;
              ctx.globalAlpha = alpha * (k === 0 ? 0.9 : 0.6) * (0.65 + 0.35 * Math.sin(G.t * 30 + k));
              ctx.beginPath();
              ctx.moveTo(a0.x, a0.y);
              const segs = 7;
              for (let j = 1; j < segs; j++) {
                const f = j / segs;
                const jx = (hash(seed * 0.31 + j * 7.7 + k * 3.3 + i) - 0.5) * 30;
                const jy = (hash(seed * 0.53 + j * 5.1 + k * 9.9) - 0.5) * 26 - Math.sin(f * Math.PI) * 6;
                ctx.lineTo(U.lerp(a0.x, a1.x, f) + jx, U.lerp(a0.y, a1.y, f) + jy);
              }
              ctx.lineTo(a1.x, a1.y);
              ctx.stroke();
            }
          }
        }
        // 기둥 끝 스파크 글로우
        ctx.globalAlpha = 0.8;
        const gr = ctx.createRadialGradient(a0.x, a0.y, 1, a0.x, a0.y, 24 + Math.sin(G.t * 22) * 5);
        gr.addColorStop(0, 'rgba(190,225,255,0.9)'); gr.addColorStop(1, 'rgba(80,150,255,0)');
        ctx.fillStyle = gr; ctx.beginPath(); ctx.arc(a0.x, a0.y, 25, 0, 7); ctx.fill();
      }
      ctx.restore();
      // 전원 기둥을 잡고 있는 동안 손끝 아크
      for (const hand of G.hands) {
        if (hand.state !== 'hold' || !hand.target || hand.target.kind !== 'pillar') continue;
        const a = proj(hand.target.x, hand.target.y, hand.target.z);
        if (a.depth < 0.2) continue;
        drawSpark(ctx, a.x, a.y, hand.side === 0, G.t * 1.7 + hand.side * 1.3);
      }
    }

    if (!G.hands || UI.resultOpen) return;
    // 3D 모드에서는 그랩팩 양손을 Three.js 입체 뷰모델로 그린다 (2D 캔버스 손 생략)
    if (UI.renderer && UI.renderer.hands3d) return;

    // 그랩팩 양손 + 와이어
    const hSize = U.clamp(Math.min(W, H) * 0.145, 56, 114);
    for (const hand of G.hands) {
      const blue = hand.side === 0;
      const color = blue ? '#3b8bff' : '#ff3b52';
      const baseX = blue ? -W * 0.02 : W * 1.02;
      const baseY = H * 1.04;
      const sway = Math.sin(G.t * 1.7 + hand.side * 1.9) * 4 + Math.sin(p.bob * 1.1) * 5 * p.moving;
      const restX = (blue ? (UI.isTouch ? W * 0.13 : W * 0.2) : (UI.isTouch ? W * 0.87 : W * 0.8)) + sway * 0.45;
      const restY = H * (UI.isTouch ? 0.72 : 0.83) + Math.abs(Math.sin(p.bob * 0.9)) * 5 * p.moving + Math.sin(G.t * 2.1 + hand.side) * 2.5;
      let ex = restX, ey = restY;
      let holding = hand.state === 'hold';
      if (hand.state === 'shoot' || hand.state === 'hold' || hand.state === 'retract') {
        let tx, ty;
        if (hand.target) {
          const pr = proj(hand.target.x, hand.target.y, hand.target.z);
          if (pr.depth > 0.18) { tx = pr.x; ty = pr.y; }
          else { tx = pr.side >= 0 ? W + 34 : -34; ty = H * 0.56; }
          tx = U.clamp(tx, -24, W + 24); ty = U.clamp(ty, -20, H + 24);
        } else {
          const cp = Math.cos(cam.pitch), sp = Math.sin(cam.pitch);
          const ax = cam.x + Math.sin(cam.a) * cp * 3.4, az = cam.z - Math.cos(cam.a) * cp * 3.4, ay = cam.y + sp * 3.4;
          const pr = proj(ax, ay, az);
          tx = U.clamp(pr.x + (blue ? -10 : 10), 12, W - 12);
          ty = U.clamp(pr.y + 26, 12, H - 12);
        }
        let k = 1;
        if (hand.state === 'shoot') k = 1 - Math.pow(1 - U.clamp(hand.t / hand.dur, 0, 1), 2);
        else if (hand.state === 'retract') k = 1 - U.clamp(hand.t / 0.14, 0, 1);
        else if (hand.state === 'hold') k = 1;
        ex = U.lerp(restX, tx, k);
        ey = U.lerp(restY, ty, k);
        ey += Math.sin(k * Math.PI) * (blue ? -18 : 18) * 0.4;
      }
      // 케이블
      const dx = ex - baseX, dy = ey - baseY, dist = Math.hypot(dx, dy) || 1;
      const nx = -dy / dist, ny = dx / dist;
      const ext = hand.state === 'idle' ? 0 : U.clamp(dist / (H * 0.8), 0, 1);
      const sag = (blue ? 1 : -1) * (8 + 24 * Math.sin(Math.min(1, ext) * Math.PI)) + Math.sin(G.t * 6 + hand.side) * 2;
      const mx = (baseX + ex) / 2 + nx * sag, my = (baseY + ey) / 2 + ny * sag;
      ctx.save();
      ctx.lineCap = 'round';
      ctx.strokeStyle = 'rgba(4,8,14,.92)';
      ctx.lineWidth = Math.max(7, hSize * 0.15);
      ctx.beginPath(); ctx.moveTo(baseX, baseY); ctx.quadraticCurveTo(mx, my, ex, ey); ctx.stroke();
      ctx.strokeStyle = color;
      ctx.lineWidth = Math.max(4, hSize * 0.09);
      ctx.shadowColor = blue ? 'rgba(70,150,255,.85)' : 'rgba(255,60,90,.85)';
      ctx.shadowBlur = 12;
      ctx.beginPath(); ctx.moveTo(baseX, baseY); ctx.quadraticCurveTo(mx, my, ex, ey); ctx.stroke();
      ctx.shadowBlur = 0;
      ctx.strokeStyle = 'rgba(255,255,255,.32)';
      ctx.lineWidth = Math.max(1, hSize * 0.026);
      ctx.beginPath(); ctx.moveTo(baseX, baseY); ctx.quadraticCurveTo(mx, my, ex, ey); ctx.stroke();
      if (hand.state === 'hold' || hand.state === 'shoot') {
        ctx.strokeStyle = 'rgba(255,255,255,.72)';
        ctx.lineWidth = Math.max(1.2, hSize * 0.028);
        ctx.setLineDash([5, 13]);
        ctx.lineDashOffset = -(G.t * 150) % 18;
        ctx.beginPath(); ctx.moveTo(baseX, baseY); ctx.quadraticCurveTo(mx, my, ex, ey); ctx.stroke();
        ctx.setLineDash([]);
      }
      // 장갑
      const ang = Math.atan2(ey - baseY, ex - baseX) + Math.PI / 2;
      const img = PT.Art.hand(blue ? 'blue' : 'red', holding || hand.state === 'shoot');
      const sc = hSize / 130;
      ctx.translate(ex, ey);
      ctx.rotate(ang + (hand.state === 'idle' ? (blue ? -0.35 : 0.35) : 0));
      ctx.drawImage(img, -65 * sc, -70 * sc, 130 * sc, 140 * sc);
      ctx.restore();
      // 스파크
      if (holding && hand.target) {
        drawSpark(ctx, ex, ey, blue, G.t + hand.side * 2.3);
        ctx.save();
        ctx.strokeStyle = color; ctx.lineWidth = 2; ctx.globalAlpha = 0.72 + Math.sin(G.t * 14) * 0.24;
        ctx.beginPath(); ctx.arc(ex, ey, 15 + Math.sin(G.t * 9) * 3, 0, 7); ctx.stroke();
        ctx.restore();
      }
    }
  }

  function roundRectCtx(ctx, x, y, w, h, r) {
    r = Math.min(r, w / 2, h / 2);
    ctx.beginPath();
    ctx.moveTo(x + r, y); ctx.lineTo(x + w - r, y); ctx.quadraticCurveTo(x + w, y, x + w, y + r);
    ctx.lineTo(x + w, y + h - r); ctx.quadraticCurveTo(x + w, y + h, x + w - r, y + h);
    ctx.lineTo(x + r, y + h); ctx.quadraticCurveTo(x, y + h, x, y + h - r);
    ctx.lineTo(x, y + r); ctx.quadraticCurveTo(x, y, x + r, y); ctx.closePath();
  }

  /* ================= 입력 ================= */
  function clearInputs() {
    UI.keys = {};
    UI.joy.x = 0; UI.joy.y = 0;
    UI.runTouch = false;
    const knob = $('#joy-knob'); if (knob) knob.style.transform = 'translate(0px,0px)';
    const run = $('#btn-run'); if (run) run.classList.remove('on');
    if (document.pointerLockElement) { try { document.exitPointerLock(); } catch (e) {} }
  }
  UI.clearInputs = clearInputs;

  function wireJoystick() {
    const joy = $('#joy'), knob = $('#joy-knob');
    if (!joy) return;
    let id = null, cx = 0, cy = 0;
    const R = 44;
    const update = (e) => {
      let dx = e.clientX - cx, dy = e.clientY - cy;
      const d = Math.hypot(dx, dy);
      if (d > R) { dx *= R / d; dy *= R / d; }
      UI.joy.x = dx / R; UI.joy.y = dy / R;
      if (knob) knob.style.transform = `translate(${dx.toFixed(1)}px,${dy.toFixed(1)}px)`;
    };
    joy.addEventListener('pointerdown', (e) => {
      e.preventDefault(); e.stopPropagation();
      if (!UI.inGame || UI.paused || UI.resultOpen) return;
      id = e.pointerId;
      const r = joy.getBoundingClientRect();
      cx = r.left + r.width / 2; cy = r.top + r.height / 2;
      try { joy.setPointerCapture(e.pointerId); } catch (er) {}
      update(e);
    });
    joy.addEventListener('pointermove', (e) => { if (e.pointerId !== id) return; e.preventDefault(); update(e); });
    const end = (e) => {
      if (e.pointerId !== id) return;
      id = null; UI.joy.x = 0; UI.joy.y = 0;
      if (knob) knob.style.transform = 'translate(0px,0px)';
    };
    joy.addEventListener('pointerup', end);
    joy.addEventListener('pointercancel', end);
  }

  function wireInputs() {
    const view = $('#view');
    // 키보드
    document.addEventListener('keydown', (e) => {
      if (!UI.inGame) return;
      const ae = document.activeElement;
      const typing = ae && (ae.tagName === 'INPUT' || ae.tagName === 'TEXTAREA' || ae.tagName === 'SELECT');
      if (e.key === 'Escape') {
        if (typing) { ae.blur(); return; }
        if (!$('#invite-modal').classList.contains('hidden')) { closeInviteModal(); return; }
        togglePause();
        return;
      }
      if (typing) return;
      if (UI.paused || UI.resultOpen) return;
      const k = e.key.toLowerCase();
      const blockKeys = ['w', 'a', 's', 'd', 'arrowup', 'arrowdown', 'arrowleft', 'arrowright', 'shift', ' ', 'tab'];
      if (blockKeys.includes(k)) e.preventDefault();
      if (k === 'w' || k === 'arrowup') UI.keys.up = true;
      else if (k === 's' || k === 'arrowdown') UI.keys.down = true;
      else if (k === 'a' || k === 'arrowleft') UI.keys.left = true;
      else if (k === 'd' || k === 'arrowright') UI.keys.right = true;
      else if (k === 'shift') UI.keys.sprint = true;
      if (e.repeat) return;
      if (k === 'q') Game.fireHand(0);
      else if (k === 'e') Game.fireHand(1);
      else if (k === 'f') Game.interact();
      else if (k === 'r') toggleLight();
      else if (k === 'p') togglePause();
      else if (k === 'tab') openChat();
    });
    document.addEventListener('keyup', (e) => {
      const k = e.key.toLowerCase();
      if (k === 'w' || k === 'arrowup') UI.keys.up = false;
      else if (k === 's' || k === 'arrowdown') UI.keys.down = false;
      else if (k === 'a' || k === 'arrowleft') UI.keys.left = false;
      else if (k === 'd' || k === 'arrowright') UI.keys.right = false;
      else if (k === 'shift') UI.keys.sprint = false;
    });
    window.addEventListener('blur', clearInputs);

    // PC 마우스 시점/발사
    let drag = null;
    view.addEventListener('mousedown', (e) => {
      if (UI.isTouch && e.pointerType === 'touch') return;
      if (!UI.inGame || UI.paused || UI.resultOpen) return;
      if (document.pointerLockElement === view) {
        e.preventDefault();
        if (e.button === 0) Game.fireHand(0);
        else if (e.button === 2) Game.fireHand(1);
      } else {
        drag = { x: e.clientX, y: e.clientY, moved: 0, button: e.button };
        if (view.requestPointerLock) {
          try {
            const pr = view.requestPointerLock();
            if (pr && pr.catch) pr.catch(() => {});
          } catch (er) {}
        }
      }
    });
    window.addEventListener('mousemove', (e) => {
      if (!UI.inGame || UI.paused || UI.resultOpen) return;
      if (document.pointerLockElement === view) {
        Game.look(e.movementX || 0, e.movementY || 0, UI.sensitivity);
      } else if (drag) {
        const dx = e.clientX - drag.x, dy = e.clientY - drag.y;
        drag.x = e.clientX; drag.y = e.clientY; drag.moved += Math.abs(dx) + Math.abs(dy);
        Game.look(dx, dy, UI.sensitivity);
      }
    });
    window.addEventListener('mouseup', (e) => {
      if (!drag) return;
      const d = drag; drag = null;
      if (document.pointerLockElement === view) return;
      if (d.moved < 5 && UI.inGame && !UI.paused && !UI.resultOpen) {
        if (d.button === 0) Game.fireHand(0);
        else if (d.button === 2) Game.fireHand(1);
      }
    });
    view.addEventListener('contextmenu', (e) => e.preventDefault());

    // 터치 시점 드래그 (#view 위)
    const lookPts = new Map();
    view.addEventListener('pointerdown', (e) => {
      if (e.pointerType !== 'touch') return;
      if (!UI.inGame || UI.paused || UI.resultOpen) return;
      lookPts.set(e.pointerId, { x: e.clientX, y: e.clientY });
      try { view.setPointerCapture(e.pointerId); } catch (er) {}
    });
    view.addEventListener('pointermove', (e) => {
      if (e.pointerType !== 'touch') return;
      const pt = lookPts.get(e.pointerId);
      if (!pt) return;
      const dx = e.clientX - pt.x, dy = e.clientY - pt.y;
      pt.x = e.clientX; pt.y = e.clientY;
      if (!UI.paused && !UI.resultOpen) Game.look(dx, dy, UI.sensitivity);
    });
    const endLook = (e) => { if (e.pointerType === 'touch') lookPts.delete(e.pointerId); };
    view.addEventListener('pointerup', endLook);
    view.addEventListener('pointercancel', endLook);
    view.addEventListener('pointerleave', endLook);
  }

  /* ================= 일시정지 ================= */
  function wirePause() {
    $('#set-sens').addEventListener('input', (e) => {
      UI.sensitivity = +e.target.value;
      $('#val-sens').textContent = UI.sensitivity.toFixed(2);
      U.storage.set('sens', UI.sensitivity);
    });
    $('#set-bright').addEventListener('input', (e) => {
      UI.brightness = +e.target.value;
      $('#val-bright').textContent = UI.brightness.toFixed(2);
      U.storage.set('bright', UI.brightness);
      if (PT.G) PT.G.brightness = UI.brightness;
    });
    $('#set-quality').addEventListener('click', () => {
      const order = ['auto', 'high', 'mid', 'low'];
      setQuality(order[(order.indexOf(UI.quality) + 1) % order.length]);
    });
    $('#set-sound').addEventListener('click', toggleSound);
    $('#btn-resume').addEventListener('click', () => togglePause(false));
    $('#btn-restart').addEventListener('click', () => { togglePause(false); UI.retry(); });
    $('#btn-invite').addEventListener('click', openInviteModal);
    $('#btn-to-lobby').addEventListener('click', UI.toLobby);
    $('#btn-retry').addEventListener('click', () => { if (UI.resultOpen) UI.retry(); });
    $('#btn-result-lobby').addEventListener('click', UI.toLobby);
  }

  function togglePause(force) {
    if (!UI.inGame || UI.resultOpen || !PT.G || PT.G.over) return;
    const next = force == null ? !UI.paused : !!force;
    if (UI.paused === next) return;
    UI.paused = next;
    PT.G.paused = next;
    $('#pause').classList.toggle('hidden', !next);
    clearInputs();
    hideChat();
    if (next) { A.bgm(false); if (document.pointerLockElement) { try { document.exitPointerLock(); } catch (e) {} } }
    else { A.bgm(true, !!PT.G._musicChase); syncSettingsUI(); }
  }
  UI.togglePause = togglePause;

  UI.retry = function () {
    if (!PT.G || !PT.G.cfg) return;
    const cfg = Object.assign({}, PT.G.cfg);
    if (cfg.mode === 'join' && PT.Net && !PT.Net.isHost) {
      PT.Net.sendAct({ kind: 'restart' });
      return;
    }
    enterGame(cfg);
  };

  UI.toLobby = function () {
    if (PT.Net) PT.Net.close();
    UI.inGame = false; UI.paused = false; UI.resultOpen = false;
    clearInputs();
    A.bgm(false);
    hideChat(); closeInviteModal();
    $('#pause').classList.add('hidden');
    $('#result').classList.add('hidden');
    $('#jumpscare').classList.add('hidden');
    $('#hud').classList.add('hidden');
    $('#lobby').classList.remove('hidden');
    if (PT.G) { PT.G.running = false; PT.G.paused = false; }
    UI.roomCode = '';
    $('#room-chip').classList.add('hidden');
    $('#room-note').textContent = '';
    setMode('solo');
  };

  /* ================= 채팅/무전 ================= */
  function wireChat() {
    $('#btn-chat').addEventListener('click', () => openChat());
    $('#chat-close').addEventListener('click', () => openChat(false));
    $('#chat-send').addEventListener('click', sendChat);
    $('#chat-input').addEventListener('keydown', (e) => {
      if (e.key === 'Enter') { e.preventDefault(); sendChat(); }
      e.stopPropagation();
    });
  }
  function openChat(force) {
    const d = $('#chat-drawer');
    if (!d) return;
    const on = force == null ? d.classList.contains('hidden') : !!force;
    d.classList.toggle('hidden', !on);
    if (on) {
      refreshChatTargets();
      if (PT.G) UI.renderRadio(PT.G.radio);
      if (!UI.isTouch) setTimeout(() => $('#chat-input').focus(), 30);
    } else {
      $('#chat-input').blur();
    }
  }
  function hideChat() { const d = $('#chat-drawer'); if (d) d.classList.add('hidden'); const i = $('#chat-input'); if (i) i.blur(); }
  UI.openChat = openChat;

  function refreshChatTargets() {
    const sel = $('#chat-target');
    if (!sel || !PT.G) return;
    const cur = sel.value || '전체';
    let html = '<option value="전체">전체 (모두)</option>';
    for (const a of PT.G.allies || []) html += `<option value="${U.escape(a.name)}">${U.escape(a.name)} · ${U.escape(a.roleName || '동료')}</option>`;
    for (const pl of PT.G.players || []) {
      if (pl.id === 'host') {
        if (!PT.G.isGuest) continue;
        html += `<option value="${U.escape(pl.name)}">${U.escape(pl.name)} · 방장</option>`;
      } else {
        if (PT.Net && pl.id === PT.Net.clientId) continue;
        html += `<option value="${U.escape(pl.name)}">${U.escape(pl.name)} · 플레이어</option>`;
      }
    }
    sel.innerHTML = html;
    if (Array.from(sel.options).some((o) => o.value === cur)) sel.value = cur;
  }

  function sendChat() {
    const inp = $('#chat-input');
    if (!inp) return;
    const text = inp.value.trim();
    if (!text) return;
    const target = $('#chat-target') ? $('#chat-target').value : '전체';
    inp.value = '';
    Game.chat(text, target);
    refreshChatTargets();
    if (UI.isTouch) inp.blur();
  }

  /* ================= 초대 링크 ================= */
  function wireInvite() {
    $('#btn-invite-close').addEventListener('click', closeInviteModal);
    $('#btn-copy-link').addEventListener('click', () => {
      const url = $('#invite-link').value;
      copyText(url).then((ok) => {
        const btn = $('#btn-copy-link');
        btn.textContent = ok ? '복사됨!' : '직접 복사';
        if (UI.inGame && PT.Game) Game.say(ok ? '초대 링크를 복사했어요!' : '링크가 선택되어 있어요 — 직접 복사해 주세요.', 2.4);
        setTimeout(() => { btn.textContent = '복사'; }, 1800);
      });
    });
    $('#invite-link').addEventListener('focus', (e) => e.target.select());
    $('#invite-modal').addEventListener('click', (e) => { if (e.target && e.target.id === 'invite-modal') closeInviteModal(); });
  }
  function openInviteModal() {
    if (!PT.Net || !PT.Net.room) return;
    const url = PT.Net.invite();
    $('#invite-link').value = url;
    const local = PT.Net.mode === 'local';
    $('#invite-note').textContent = '이 링크를 친구에게 보내면 같은 방 화면이 열려요. 방 코드: ' + PT.Net.room;
    $('#invite-mode').textContent = local
      ? '⚠ 신호 서버 연결 실패 — 같은 기기의 다른 탭/창에서만 입장됩니다 (로컬 모드).'
      : '🌐 WebRTC P2P 연결 · 최대 30인 (사람 + AI) · 현재 ' + ((PT.G && PT.G.players ? PT.G.players.length : 1) + (PT.G && PT.G.allies ? PT.G.allies.length : 0)) + '명';
    $('#invite-modal').classList.remove('hidden');
    setTimeout(() => { const el = $('#invite-link'); try { el.focus(); el.select(); } catch (e) {} }, 60);
  }
  function closeInviteModal() { $('#invite-modal').classList.add('hidden'); }
  UI.openInviteModal = openInviteModal;

  function copyText(text) {
    if (navigator.clipboard && navigator.clipboard.writeText) {
      return navigator.clipboard.writeText(text).then(() => true).catch(() => fallbackCopy(text));
    }
    return Promise.resolve(fallbackCopy(text));
  }
  function fallbackCopy(text) {
    try {
      const ta = document.createElement('textarea');
      ta.value = text; ta.style.position = 'fixed'; ta.style.opacity = '0';
      document.body.appendChild(ta); ta.focus(); ta.select();
      const ok = document.execCommand('copy');
      document.body.removeChild(ta);
      return ok;
    } catch (e) { return false; }
  }

  /* ================= 점프스케어 · 결과 ================= */
  UI.showJumpscare = function (reason) {
    const js = $('#jumpscare');
    if (!js) return;
    hideChat(); closeInviteModal();
    if (document.pointerLockElement) { try { document.exitPointerLock(); } catch (e) {} }
    js.classList.remove('hidden');
    const img = $('#js-img');
    if (img) { img.style.animation = 'none'; void img.offsetWidth; img.style.animation = ''; }
    try { if (navigator.vibrate) navigator.vibrate([150, 40, 260, 50, 340]); } catch (e) {}
  };

  UI.showResult = function (win, info) {
    info = info || {};
    UI.resultOpen = true;
    UI.paused = false;
    if (PT.G) PT.G.paused = false;
    $('#pause').classList.add('hidden');
    $('#jumpscare').classList.add('hidden');
    hideChat(); closeInviteModal();
    clearInputs();
    const G = PT.G || {};
    const res = $('#result');
    res.classList.remove('hidden', 'win', 'lose');
    res.classList.add(win ? 'win' : 'lose');
    $('#res-tag').textContent = win ? 'CHAPTER 1 CLEAR · 클리어' : 'CAUGHT · MISSION FAILED';
    $('#res-title').textContent = win ? '양귀비 꽃 복도 — 챕터 1 클리어' : '블루에게 붙잡혔다';
    const reason = info.reason || (G.jumpscareReason || 'caught');
    $('#res-desc').textContent = win
      ? '유리 케이스 속 인형이 천천히 눈을 떴다. 복도 가득 양귀비 꽃이 피어나고, 등 뒤에서 유리 깨지는 소리가 들렸다…'
      : reason === 'vent'
        ? '환기구 통로에서 블루의 길쭉한 팔에 붙잡혔다. 좁은 통로에 붉은 입술과 이빨이 가득 찼다…'
        : '공장을 헤매다 블루의 품에 잡혔다. “놀 시간이야!” — 마지막으로 들린 목소리였다.';
    const st = G.stats || {};
    $('#res-time').textContent = U.clock(G.t || info.t || 0);
    const rp = $('#res-power'); if (rp) rp.textContent = (G.powerCount || 0) + '/3';
    const rc = $('#res-caught'); if (rc) rc.textContent = String(st.caught || 0);
    $('#res-chases').textContent = String(st.chases || (G.ventChaseDone ? 1 : 0));
    const share = $('#res-share');
    if (share) {
      if (PT.Net && PT.Net.room) {
        share.innerHTML = '';
        const b = document.createElement('button');
        b.className = 'ghost-btn'; b.textContent = '초대 링크 보기 · 방 코드 ' + PT.Net.room;
        b.addEventListener('click', openInviteModal);
        share.appendChild(b);
      } else {
        share.textContent = '혼자 하기 완료 · 최대 30인 친구와 함께하려면 로비에서 [방 만들기]를 눌러 보세요.';
      }
    }
    if (navigator.vibrate) { try { navigator.vibrate(win ? [80, 40, 80] : 0); } catch (e) {} }
  };

  UI.reset = function () {
    const ids = ['#result', '#pause', '#jumpscare'];
    for (const s of ids) { const el = $(s); if (el) el.classList.add('hidden'); }
    const rp = $('#radio-panel'); if (rp) rp.innerHTML = '';
    const log = $('#chat-log'); if (log) log.innerHTML = '';
    UI.extraLog = [];
    UI.setMsg('');
    const pr = $('#prompt'); if (pr) pr.classList.add('hidden');
    UI.resultOpen = false; UI.paused = false;
    clearInputs();
    hideChat(); closeInviteModal();
    const vd = $('#vfx-danger'); if (vd) vd.style.opacity = '0';
    const vv = $('#vfx-vent'); if (vv) vv.style.opacity = '0';
  };

  /* ================= 유틸 ================= */
  function toggleFullscreen() {
    const d = document.documentElement;
    if (!document.fullscreenElement) {
      if (d.requestFullscreen) {
        try {
          const p = d.requestFullscreen({ navigationUI: 'hide' });
          if (p && p.catch) p.catch(() => {});
        } catch (e) {}
      }
      if (screen.orientation && screen.orientation.lock) {
        setTimeout(() => { try { const p = screen.orientation.lock('landscape'); if (p && p.catch) p.catch(() => {}); } catch (e) {} }, 260);
      }
    } else if (document.exitFullscreen) {
      try { const p = document.exitFullscreen(); if (p && p.catch) p.catch(() => {}); } catch (e) {}
    }
  }
  function tryFullscreen() {
    if (!UI.isTouch) return;
    try { toggleFullscreen(); } catch (e) {}
  }

  UI.onDisconnect = function () {
    if (UI.inGame && PT.G && PT.Game) Game.say('방 연결이 끊겼어요 — 혼자 계속 진행됩니다.', 3.2);
  };
  UI.onRoomFull = function () {
    const note = $('#room-note');
    if (note) note.textContent = '방 인원이 가득 찼어요 (최대 30인).';
    const b = $('#btn-start'); if (b) { b.disabled = false; b.firstChild.textContent = '방 입장하기 '; }
  };

  window.addEventListener('DOMContentLoaded', () => {
    try { UI.boot(); } catch (e) { console.error('boot', e); }
  });
})();
