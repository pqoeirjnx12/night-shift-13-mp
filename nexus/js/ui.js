/* 심야 관제실 : 404 — UI · 부트스트랩 */
(function () {
  const NX = (window.NX = window.NX || {});
  const U = NX.U, A = NX.Audio, Wd = NX.World, Game = NX.Game;

  const UI = (NX.UI = {});
  UI.camGlitch = {};
  UI.inGame = false;
  UI.quality = U.storage.get('quality', 'auto');
  UI.sensitivity = U.storage.get('sens', 1);
  UI.scale = 1;
  UI.fpsEma = 60;
  UI.autoT = 0;
  UI.tabletCams = [];
  UI.raf = null;

  const $ = (s) => document.querySelector(s);
  let renderer = null;

  /* ---------------- 부트 ---------------- */
  UI.boot = function () {
    Wd.build();
    A.load('');
    try {
      renderer = new NX.GL3D($('#view'));
    } catch (e) {
      renderer = null;
    }
    if (!renderer || !renderer.ok) {
      renderer = new NX.RC2D($('#view'));
      UI.glFailed = true;
    }
    UI.renderer = renderer;
    const st = $('#lobby-status');
    if (st) st.textContent = (renderer.name || '2D') + ' 렌더러 · ' + (UI.glFailed ? 'WebGL 차단됨, 폴백 모드' : '3D 가동');
    buildTablet();
    wireLobby();
    wireHud();
    wireInput();
    applyQuality(true);
    window.addEventListener('resize', () => applyQuality(true));
    const boot = $('#boot');
    setTimeout(() => { boot.classList.add('done'); setTimeout(() => boot.classList.add('hidden'), 550); }, 700);
    if (location.search.indexOf('room=') >= 0 && NX.Net) NX.Net.readLink();
    UI.raf = requestAnimationFrame(loop);
  };

  function baseScale() {
    if (UI.quality === 'high') return 1;
    if (UI.quality === 'mid') return 0.74;
    if (UI.quality === 'low') return 0.52;
    return UI.autoScale || 0.82;
  }
  function applyQuality(recalc) {
    const rect = $('#app').getBoundingClientRect();
    const dpr = Math.min(window.devicePixelRatio || 1, 2);
    let scale = baseScale() * Math.min(dpr, 1.7);
    if (UI.renderer && UI.renderer.name === '2D RAYCAST') scale = Math.min(scale, 0.9);
    UI.scale = scale;
    UI.renderer.resize(rect.width, rect.height, scale);
  }
  UI.applyQuality = applyQuality;

  function setQuality(q) {
    UI.quality = q;
    U.storage.set('quality', q);
    const names = { auto: '자동', high: '고', mid: '중', low: '저' };
    const b = $('#btn-quality');
    if (b) b.textContent = names[q] || '자동';
    applyQuality(true);
  }
  UI.setQuality = setQuality;

  /* ---------------- 루프 ---------------- */
  let lastNow = performance.now();
  function loop(now) {
    UI.raf = requestAnimationFrame(loop);
    const dt = Math.min(0.06, (now - lastNow) / 1000);
    lastNow = now;
    if (!UI.inGame) return;
    if (dt > 0) UI.fpsEma = UI.fpsEma * 0.94 + (1 / dt) * 0.06;
    Game.update(dt);
    let scene;
    try {
      scene = Game.buildScene();
    } catch (e) {
      console.error('scene', e);
      return;
    }
    try {
      UI.renderer.render(scene, UI.quality);
    } catch (e) {
      console.error('render', e);
    }
    if (G_tabletOpen()) drawCams(dt);
    drawSkill();
    autoQuality(dt);
    UI.updateDangerUi();
  }

  function autoQuality(dt) {
    if (UI.quality !== 'auto') return;
    UI.autoT += dt;
    if (UI.autoT < 1.6) return;
    UI.autoT = 0;
    if (UI.fpsEma < 27 && (UI.autoScale || 0.82) > 0.5) {
      UI.autoScale = Math.max(0.48, (UI.autoScale || 0.82) - 0.12);
      applyQuality(true);
    } else if (UI.fpsEma > 52 && (UI.autoScale || 0.82) < 1.0) {
      UI.autoScale = Math.min(1.0, (UI.autoScale || 0.82) + 0.08);
      applyQuality(true);
    }
  }

  UI.updateDangerUi = function () {
    const G = NX.G;
    const d = G.danger || 0;
    const el = $('#fx-danger');
    el.style.opacity = (d * 0.85).toFixed(2);
    $('#fx-blood').style.opacity = Math.max(0, d - 0.55).toFixed(2);
    const hud = $('#hud');
    if (d > 0.55) hud.classList.add('danger'); else hud.classList.remove('danger');
  };

  /* ---------------- HUD ---------------- */
  function wireHud() {
    $('#btn-light').onclick = () => Game.toggleLight();
    $('#btn-uv').onclick = () => Game.selectEquip((NX.G.equip + 1) % 3);
    $('#btn-use').onclick = () => Game.doInteract();
    $('#btn-tablet').onclick = () => Game.toggleTablet();
    $('#btn-door-l').onclick = () => Game.toggleDoor('l');
    $('#btn-door-r').onclick = () => Game.toggleDoor('r');
    const run = $('#btn-run');
    const setRun = (v) => { Game.sprintTouch = v; U.cls(run, 'on', v); };
    run.addEventListener('pointerdown', (e) => { e.preventDefault(); setRun(true); });
    run.addEventListener('pointerup', () => setRun(false));
    run.addEventListener('pointercancel', () => setRun(false));
    run.addEventListener('pointerleave', () => setRun(false));
    $('#btn-full').onclick = toggleFullscreen;
    $('#btn-sound').onclick = () => {
      const m = A.toggleMute();
      $('#btn-sound').textContent = m ? '🔇' : '🔊';
    };
    $('#btn-quality').onclick = () => {
      const order = ['auto', 'high', 'mid', 'low'];
      setQuality(order[(order.indexOf(UI.quality) + 1) % order.length]);
    };
    $('#btn-quality').textContent = ({ auto: '자동', high: '고', mid: '중', low: '저' })[UI.quality] || '자동';
    $('#btn-retry').onclick = () => {
      hideResult();
      startGame(Object.assign({}, NX.G.cfg || {}, { keepDead: true }));
    };
    $('#btn-lobby').onclick = () => { hideResult(); toLobby(); };
    $('#tab-close').onclick = () => Game.toggleTablet(false);
    $('#btn-report').onclick = reportSelected;
    $('#skill-cancel').onclick = () => cancelSkill();
    const sc = $('#skill-canvas');
    sc.addEventListener('pointerdown', (e) => { e.preventDefault(); Game.skillHit(); });
    $('#radio-send').onclick = sendRadio;
    $('#radio-input').addEventListener('keydown', (e) => { if (e.key === 'Enter') { e.preventDefault(); sendRadio(); } });
  }

  UI.tick = function (dt) {};

  /* 동료 머리 위 상태/말풍선 (3D·2D 공통 DOM 오버레이) */
  UI.tickAllyTags = function (G) {
    const box = $('#tags-ai');
    if (!box) return;
    if (!G || G.over || G.hidden || !G.running || !G.allies || !G.allies.length) {
      if (box.childElementCount) box.innerHTML = '';
      return;
    }
    const W = window.innerWidth, H = window.innerHeight;
    const p = G.player;
    const fov = 77 * Math.PI / 180, planeLen = Math.tan(fov / 2);
    const dirX = Math.sin(p.a), dirZ = -Math.cos(p.a);
    const planeX = Math.cos(p.a) * planeLen, planeZ = Math.sin(p.a) * planeLen;
    const invDet = 1 / (planeX * dirZ - dirX * planeZ);
    const proj = (H * 0.5) / Math.tan(fov / 2);
    const horizon = H * 0.5 + (p.pitch || 0) * H * 1.15;
    const list = [];
    for (const a of G.allies) {
      if (!a.alive) continue;
      const dx = a.x - p.x, dz = a.z - p.z;
      const ty = invDet * (-planeZ * dx + planeX * dz);
      if (ty <= 0.35 || ty > 16) continue;
      const tx = invDet * (dirZ * dx - dirX * dz);
      const sx = (W / 2) * (1 + tx / ty);
      if (sx < -80 || sx > W + 80) continue;
      const h = (proj * 1.52) / ty;
      const bottom = horizon + (proj * 1.62) / ty;
      const sy = bottom - h - 6;
      list.push({ a, sx, sy, ty });
    }
    list.sort((u, v) => v.ty - u.ty);
    if (list.length > 10) list.length = 10;
    const kids = box.children;
    for (let i = 0; i < list.length; i++) {
      let e = kids[i];
      if (!e) { e = document.createElement('div'); e.className = 'atag'; box.appendChild(e); }
      const a = list[i].a;
      const st = a.status || '수색 중';
      const cls = st === '도망 중' ? 'flee' : st === '은신 중' ? 'hide' : (st === '작업 중' || st === '감시 중') ? 'work' : '';
      e.style.display = '';
      e.style.transform = 'translate(-50%,-100%) translate(' + list[i].sx.toFixed(1) + 'px,' + list[i].sy.toFixed(1) + 'px)';
      e.style.opacity = String(Math.max(0.25, Math.min(0.95, 1 - list[i].ty / 18)));
      const html = '<span class="nm"><i class="role">' + (a.role || '').toUpperCase() + '</i>' + U.escape(a.name) + ' <em class="st ' + cls + '">' + st + '</em></span>' +
        (a.sayT > 0 && a.say ? '<span class="bub">' + U.escape(a.say) + '</span>' : '');
      if (e._h !== html) { e._h = html; e.innerHTML = html; }
    }
    for (let i = list.length; i < kids.length; i++) kids[i].style.display = 'none';
  };

  UI.tickHud = function (G, dt) {
    const t = G.t;
    const tm = $('#hud-time');
    if (tm) {
      const base = 22 * 3600 + t;
      const h = Math.floor(base / 3600) % 24, m = Math.floor(base / 60) % 60, s = Math.floor(base) % 60;
      tm.textContent = U.fmt(h) + ':' + U.fmt(m) + ':' + U.fmt(s);
    }
    const done = G.gens.filter((g) => g.done).length;
    setChip('#obj-gens', done + '/3', done >= 3);
    setChip('#obj-clues', G.tokens.length + '/3', G.tokens.length >= 3);
    setChip('#obj-seal', G.sealed ? '완료' : (G.identified ? '준비' : '—'), G.sealed);
    const pv = $('#power-val');
    pv.textContent = Math.round(G.power) + '%';
    const fill = $('#power-fill');
    fill.style.width = U.clamp(G.power, 0, 100) + '%';
    fill.parentElement.classList.toggle('low', G.power < 30);
    $('#lamp-l').classList.toggle('on', G.doors.l);
    $('#lamp-r').classList.toggle('on', G.doors.r);
    $('#blackout-tag').classList.toggle('hidden', !G.blackout);
    $('#bat-fill').style.width = U.clamp(G.battery, 0, 100) + '%';
    $('#stam-fill').style.width = U.clamp(G.stamina, 0, 100) + '%';
    U.els('.eq').forEach((e, i) => e.classList.toggle('on', i === G.equip));
    $('#btn-light').classList.toggle('on', G.player.light);
    updateScanner(G, dt);
    U.cls($('#fx-locker'), 'on', !!G.hidden);
    UI.tickAllyTags(G);
    if (G.t < 22 && !UI.hintOff) { /* keep */ } else { $('#hint').classList.add('off'); UI.hintOff = true; }
    // 텔레메트리
    UI.fpsEl = UI.fpsEl || $('#hud-fps');
  };

  function updateScanner(G, dt) {
    const sc = $('#scanner');
    if (!sc) return;
    sc.classList.remove('hidden');
    const name = $('#scan-name').valueOf();
    const leds = U.els('#scan-leds i');
    const note = $('#scan-note');
    if (G.equip === 0) {
      // EMF: 가장 가까운 신호
      let best = 99, label = '신호 없음';
      for (const c of G.clues) { if (c.found) continue; const d = U.dist2(G.player.x, G.player.z, c.x, c.z); if (d < best) { best = d; label = '단서 신호'; } }
      for (const m of G.monsters) { const d = U.dist2(G.player.x, G.player.z, m.x, m.z) * 1.4; if (d < best) { best = d; label = '개체 반응'; } }
      for (const a of G.anomalies) { if (a.done) continue; const z = Wd.zoneCenter(a.zone); const d = U.dist2(G.player.x, G.player.z, z.x, z.z) * 1.7; if (d < best) { best = d; label = '이상 신호'; } }
      const lv = best > 16 ? 0 : U.clamp(Math.round(5 - best / 3.4), 0, 5);
      name.textContent = 'EMF';
      $('#scan-val').textContent = (lv ? (lv * 1.0).toFixed(1) : 0.0) + ' mG';
      leds.forEach((l, i) => { l.classList.toggle('on', i < lv && lv < 5); l.classList.toggle('hot', i < lv && lv >= 5); });
      note.textContent = lv >= 5 ? '경고 — 매우 강한 반응' : lv >= 3 ? label + ' 근접' : lv > 0 ? '약한 ' + label : '주변 조용함';
      if (lv >= 3) {
        UI._emfT = (UI._emfT || 0) + dt;
        if (UI._emfT > (lv >= 5 ? 0.24 : 0.5)) { UI._emfT = 0; A.play('emf', 0.18 + lv * 0.06); }
      }
    } else if (G.equip === 1) {
      name.textContent = 'UV·열화상';
      let best = 99, temp = 18;
      for (const c of G.clues) { if (c.found) continue; const d = U.dist2(G.player.x, G.player.z, c.x, c.z); if (d < best) { best = d; } }
      temp = best > 16 ? 18 : U.clamp(-10 + best * 1.7, -10, 18);
      $('#scan-val').textContent = temp.toFixed(1) + '°C';
      const lv = best > 16 ? 0 : U.clamp(Math.round(5 - best / 3.4), 0, 5);
      leds.forEach((l, i) => { l.classList.toggle('on', i < lv && lv < 5); l.classList.toggle('hot', i < lv && lv >= 5); });
      note.textContent = best < 4 ? '형광 흔적 확인 — 단서 조사' : best < 12 ? '냉기 구역 근접' : '온도 안정';
    } else {
      name.textContent = '영혼 무전';
      $('#scan-val').textContent = (G.tokens.length) + '/3';
      const lv = G.sealed ? 5 : G.identified ? 4 : G.tokens.length >= 3 ? 3 : G.tokens.length + 1;
      leds.forEach((l, i) => { l.classList.toggle('on', i < lv && lv < 5); l.classList.toggle('hot', i < lv && lv >= 5); });
      note.textContent = G.sealed ? '봉인 완료' : G.tokens.length >= 3 ? '유형 판별 가능' : '속삭임 탐지 중';
    }
    U.cls($('#fx-uv'), 'on', G.equip === 1);
  }

  function setChip(sel, val, ok) {
    const el = $(sel);
    if (!el) return;
    el.querySelector('b').textContent = val;
    el.classList.toggle('ok', !!ok);
  }

  UI.setMsg = function (text) {
    const el = $('#msg');
    if (!el) return;
    if (text) { el.textContent = text; el.classList.add('on'); }
    else el.classList.remove('on');
  };
  UI.setPrompt = function (text) {
    const el = $('#prompt');
    if (!el) return;
    if (text) { $('#prompt-text').textContent = text; el.classList.remove('hidden'); }
    else el.classList.add('hidden');
  };
  UI.setEquip = function (i) {
    U.els('.eq').forEach((e, k) => e.classList.toggle('on', k === i));
  };
  UI.pushRadio = function (who, text, tone) {
    const panel = $('#radio-panel');
    if (!panel) return;
    if (UI.inGame === false) return;
    const d = document.createElement('div');
    d.className = 'radio-line ' + (tone || '');
    d.innerHTML = '<b>' + U.escape(who) + '</b>' + U.escape(text);
    panel.appendChild(d);
    while (panel.children.length > 5) panel.removeChild(panel.firstChild);
    setTimeout(() => { if (d.parentElement) { d.style.opacity = '0'; d.style.transition = 'opacity .6s'; setTimeout(() => d.remove(), 600); } }, 9000);
  };

  /* ---------------- 태블릿 ---------------- */
  function buildTablet() {
    const grid = $('#cam-grid');
    grid.innerHTML = '';
    UI.tabletCams = Wd.zones.map((z, i) => {
      const d = document.createElement('div');
      d.className = 'cam';
      d.dataset.zone = z.id;
      const c = document.createElement('canvas');
      c.width = 300; c.height = 178;
      d.appendChild(c);
      const name = document.createElement('div');
      name.className = 'cam-name';
      name.textContent = z.cam + ' · ' + z.name;
      d.appendChild(name);
      const flag = document.createElement('div');
      flag.className = 'cam-flag';
      flag.textContent = 'SIGNAL';
      d.appendChild(flag);
      d.onclick = () => selectCam(i);
      grid.appendChild(d);
      return { el: d, canvas: c, ctx: c.getContext('2d'), zone: z, glitch: 0, last: 0 };
    });
    const gb = $('#ghost-btns');
    gb.innerHTML = '';
    for (const key of ['sleepwalker', 'watcher', 'mimic']) {
      const b = document.createElement('button');
      b.dataset.type = key;
      b.textContent = NX.GHOSTS[key].name;
      b.onclick = () => { Game.identify(key); };
      gb.appendChild(b);
    }
    selectCam(0);
  }

  function selectCam(i) {
    NX.G.camSel = i;
    UI.tabletCams.forEach((c, k) => c.el.classList.toggle('sel', k === i));
    const z = Wd.zones[i];
    $('#tab-selected').textContent = z.cam + ' · ' + z.name + ' — 신고할 구역';
    const fb = $('#report-feedback');
    if (fb) fb.textContent = '';
    drawOneCam(UI.tabletCams[i], true);
    if (NX.G.tablet) A.play('radio', 0.18);
  }
  UI.selectCam = selectCam;

  function G_tabletOpen() { return NX.G.tablet && UI.inGame; }

  function drawCams() {
    const now = performance.now();
    const an = NX.G.anomalies || [];
    for (const cam of UI.tabletCams) {
      const active = an.some((a) => !a.done && a.zone === cam.zone.id);
      cam.el.classList.toggle('alert', active && NX.G.t > 0);
      if (now - cam.last < 85) continue;
      cam.last = now;
      drawOneCam(cam);
    }
    updateTabletSide();
  }

  function drawOneCam(cam, force) {
    const st = Game.camState(cam.zone.id);
    const r = cam.el.getBoundingClientRect();
    const w = Math.max(160, Math.min(560, Math.round(r.width)));
    const h = Math.max(90, Math.min(400, Math.round(r.height)));
    if (Math.abs(cam.canvas.width - w) > 2 || Math.abs(cam.canvas.height - h) > 2) {
      cam.canvas.width = w;
      cam.canvas.height = h;
    }
    NX.Art.drawCamFeed(cam.ctx, w, h, st);
  }

  function updateTabletSide() {
    const G = NX.G;
    if (!G.gens) return;
    // 단서
    const list = $('#tok-list');
    if (list) {
      if (G.tokens.length === 0) list.innerHTML = '<li class="empty">단서를 모으면 표시된다</li>';
      else list.innerHTML = G.tokens.map((t) => '<li>' + U.escape(t.text) + '</li>').join('');
    }
    const tc = $('#tok-count');
    if (tc) tc.textContent = G.tokens.length + '/3';
    U.els('#ghost-btns button').forEach((b) => {
      b.disabled = G.tokens.length < 3 || G.identified;
      b.classList.toggle('on', G.identified === b.dataset.type);
    });
    const note = $('#ghost-note');
    if (note) {
      if (G.sealed) note.textContent = '봉인 완료. 괴물이 약화되었다.';
      else if (G.identified) note.textContent = '판별: ' + NX.GHOSTS[G.identified].name + ' — 영안실 제단에 부적을 꽂아라.';
      else if (G.tokens.length >= 3) note.textContent = '단서 3개 확보. 유형을 판별하라.';
    }
    // 동료 — 생존/상태/말풍선까지
    const al = $('#ally-list');
    if (al) {
      const sig = G.allies.map(a => (a.alive ? '1' : '0') + (a.status || '') + (a.sayT > 0 ? a.say : '')).join('|');
      if (UI.allySig !== sig) {
        UI.allySig = sig;
        if (G.allies.length === 0) al.innerHTML = '<div class="ally-row"><span class="role">SOLO</span>혼자 근무 중</div>';
        else al.innerHTML = G.allies.map((a) => {
          const st = a.alive ? (a.status || '수색 중') : '사망';
          const cls = !a.alive ? 'dead' : st === '도망 중' ? 'flee' : st === '은신 중' ? 'hide' : (st === '작업 중' || st === '감시 중') ? 'work' : '';
          return '<div class="ally-row' + (a.alive ? '' : ' dead-row') + '"><span class="role">' + a.role.toUpperCase() + '</span><span class="' + (a.alive ? '' : 'dead') + '">' + U.escape(a.name) + (a.alive ? '' : ' (사망)') + '</span><span class="al-st ' + cls + '">' + U.escape(st) + '</span>' + (a.alive && a.sayT > 0 && a.say ? '<span class="al-say">' + U.escape(a.say) + '</span>' : '') + '</div>';
        }).join('');
      }
    }
    const rep = $('#btn-report');
    if (rep) rep.disabled = false;
  }

  UI.refreshTablet = function () { if (UI.tabletCams.length) updateTabletSide(); };
  UI.refresh = function () { UI.refreshTablet(); };

  UI.reset = function () {
    $('#radio-panel').innerHTML = '';
    $('#tablet').classList.add('hidden');
    $('#skill').classList.add('hidden');
    $('#jumpscare').classList.add('hidden');
    $('#jumpscare').classList.remove('play');
    $('#result').classList.add('hidden');
    $('#fx-locker').classList.remove('on');
    $('#msg').classList.remove('on');
    const fl = $('#fx-flash'); if (fl) { fl.style.transition = 'none'; fl.style.opacity = '0'; }
    UI.hintOff = false;
    UI.allySig = '';
    if (UI.tabletCams.length) {
      UI.tabletCams.forEach((c) => c.el.classList.remove('alert', 'sel'));
      selectCam(0);
    }
  };

  function reportSelected() {
    const z = Wd.zones[NX.G.camSel] || Wd.zones[0];
    const res = Game.reportAnomaly(z.id);
    const fb = $('#report-feedback');
    if (fb) {
      fb.textContent = res.ok ? '신고 접수 — 이상현상 제거 확인' : '오탐 — 해당 구역에 이상현상 없음';
      fb.style.color = res.ok ? '#8fe6c6' : '#e0533f';
    }
    drawOneCam(UI.tabletCams[NX.G.camSel], true);
  }

  UI.setTablet = function (on) {
    $('#tablet').classList.toggle('hidden', !on);
    if (on) {
      if (document.exitPointerLock) document.exitPointerLock();
      updateTabletSide();
      UI.tabletCams.forEach((c) => drawOneCam(c, true));
      UI.allySig = '';
    }
  };

  UI.glitchCam = function (zoneId) {
    UI.camGlitch[zoneId] = 1;
    setTimeout(() => { UI.camGlitch[zoneId] = 0; }, 900);
  };

  /* ---------------- 스킬체크 ---------------- */
  let skillCtx = null;
  UI.showSkill = function (on) {
    $('#skill').classList.toggle('hidden', !on);
    if (on) {
      if (!skillCtx) skillCtx = $('#skill-canvas').getContext('2d');
      UI.hintOff = true;
      $('#hint').classList.add('off');
    }
  };

  function cancelSkill() {
    if (!NX.G.skill) return;
    NX.G.skill = null;
    NX.G.repairing = null;
    A.loop('generator', 0, false);
    UI.showSkill(false);
    Game.say('수리 중단');
  }
  UI.cancelSkill = cancelSkill;

  function drawSkill() {
    const G = NX.G;
    const s = G.skill;
    if (!s || !skillCtx) return;
    const c = skillCtx, W = 280, H = 280;
    c.clearRect(0, 0, W, H);
    const cx = W / 2, cy = H / 2, R = 108;
    // 배경 링
    c.fillStyle = 'rgba(4,12,11,0.9)';
    c.beginPath(); c.arc(cx, cy, R + 14, 0, 7); c.fill();
    c.strokeStyle = '#1d3a35'; c.lineWidth = 14;
    c.beginPath(); c.arc(cx, cy, R, 0, 7); c.stroke();
    // 성공 구간
    const start = Math.PI * 1.5 - s.arc, end = Math.PI * 1.5 + s.arc;
    c.strokeStyle = s.result === 1 ? '#b9ffd9' : (s.result === -1 ? '#e0533f' : '#4fc99f');
    c.lineWidth = 14;
    c.beginPath(); c.arc(cx, cy, R, start, end); c.stroke();
    // 눈금
    c.strokeStyle = 'rgba(140,200,180,0.18)'; c.lineWidth = 2;
    for (let i = 0; i < 36; i++) {
      const a = (i / 36) * Math.PI * 2;
      c.beginPath();
      c.moveTo(cx + Math.cos(a) * (R + 8), cy + Math.sin(a) * (R + 8));
      c.lineTo(cx + Math.cos(a) * (R + 14), cy + Math.sin(a) * (R + 14));
      c.stroke();
    }
    // 포인터
    const a = s.ang;
    c.strokeStyle = '#eaf7f0'; c.lineWidth = 3;
    c.beginPath(); c.moveTo(cx, cy); c.lineTo(cx + Math.cos(a) * (R - 4), cy + Math.sin(a) * (R - 4)); c.stroke();
    c.fillStyle = '#eaf7f0';
    c.beginPath(); c.arc(cx + Math.cos(a) * R, cy + Math.sin(a) * R, 5, 0, 7); c.fill();
    // 중심
    c.fillStyle = '#12221f'; c.beginPath(); c.arc(cx, cy, 16, 0, 7); c.fill();
    c.strokeStyle = '#2f6b56'; c.beginPath(); c.arc(cx, cy, 16, 0, 7); c.stroke();
    $('#skill-hits').textContent = s.hits;
  }

  /* ---------------- 점프스케어 / 결과 ---------------- */
  UI.playJumpscare = function (type) {
    const el = $('#jumpscare');
    const img = $('#js-img');
    img.src = 'assets/monsters/jumpscare.webp';
    el.classList.remove('hidden');
    el.classList.add('play');
    A.play('sting', 1.0);
    A.play('scream', 0.9);
    if (A.muted) {}
    UI.hintOff = true;
    if (navigator.vibrate) { try { navigator.vibrate([90, 60, 240]); } catch (e) {} }
    setTimeout(() => {
      el.classList.remove('play');
      el.classList.add('hidden');
      UI.showResult(false, { type: type, t: NX.G.t });
    }, 1750);
  };
  UI.tickJumpscare = function (dt) {};
  UI.sealFlash = function () {
    const f = $('#fx-flash');
    f.style.transition = 'none';
    f.style.opacity = '0.8';
    void f.offsetWidth;
    f.style.transition = 'opacity 1.1s ease-out';
    f.style.opacity = '0';
  };

  function showResult(win, info) {
    const G = NX.G;
    UI.inGame = true;
    const r = $('#result');
    r.classList.remove('hidden');
    $('#res-tag').textContent = win ? 'SHIFT COMPLETE — 06:00' : 'MISSION FAILED — LOST SIGNAL';
    $('#res-tag').style.color = win ? '#8fe6c6' : '#e0533f';
    $('#res-title').textContent = win ? '탈출 성공' : (G.playerDead ? '사망' : '근무 종료');
    $('#res-time').textContent = U.clock(G.t);
    const done = G.gens.filter((g) => g.done).length;
    $('#res-gens').textContent = done + '/3';
    $('#res-clues').textContent = G.tokens.length + '/3';
    $('#res-reports').textContent = G.reports;
    if ($('#res-allies')) $('#res-allies').textContent = G.allies.filter((a) => a.alive).length + '/' + G.allies.length;
    const total = Math.round(G.score + (win ? 600 : 0) + G.tokens.length * 40 + done * 60);
    $('#res-score').textContent = total;
    let desc = '';
    if (win) desc = '정문 셔터를 통과했다. 관제 기록은 06:00에 종료된다.';
    else if (info && info.type) desc = NX.MONSTER_INFO[info.type] ? (NX.MONSTER_INFO[info.type].name + '에게 붙잡혔다. 무전이 끊겼다.') : '무전이 끊겼다.';
    $('#res-desc').textContent = desc;
    $('#res-share').textContent = 'REC 404 · ' + (win ? '생환' : '실종') + ' · ' + U.clock(G.t) + ' · ' + total + '점';
    A.bgm(false);
    A.loop('siren', 0, false);
    A.loop('heartbeat', 0, false);
    A.loop('whisper', 0, false);
    A.loop('klaxon', 0, false);
    A.loop('generator', 0, false);
    A.loop('static', 0, false);
  }
  UI.showResult = showResult;
  function hideResult() { $('#result').classList.add('hidden'); }

  /* ---------------- 로비 ---------------- */
  const cfg = { mode: 'solo', aiCount: 3, difficulty: 'normal', room: '' };
  function wireLobby() {
    U.els('.mtab').forEach((b) => {
      b.onclick = () => {
        U.els('.mtab').forEach((x) => x.classList.toggle('active', x === b));
        cfg.mode = b.dataset.mode;
        $('#row-room').classList.toggle('hidden', cfg.mode !== 'join');
        $('#row-ai').classList.toggle('hidden', cfg.mode === 'join');
        $('#btn-start').querySelector('span').textContent = cfg.mode === 'join' ? '↗' : '▶';
        $('#btn-start').firstChild.textContent = cfg.mode === 'host' ? '방 만들고 시작 ' : cfg.mode === 'join' ? '방 들어가기 ' : '야간 근무 시작 ';
        if (cfg.mode === 'join') $('#btn-room-go').textContent = '입장';
        if (cfg.mode !== 'join') $('#room-note').textContent = '';
      };
    });
    U.els('#seg-ai button').forEach((b) => {
      b.onclick = () => {
        U.els('#seg-ai button').forEach((x) => x.classList.toggle('on', x === b));
        cfg.aiCount = parseInt(b.dataset.n, 10);
      };
    });
    U.els('#seg-diff button').forEach((b) => {
      b.onclick = () => {
        U.els('#seg-diff button').forEach((x) => x.classList.toggle('on', x === b));
        cfg.difficulty = b.dataset.d;
      };
    });
    $('#btn-start').onclick = () => {
      if (cfg.mode === 'join') { doJoin(); return; }
      if (cfg.mode === 'host' && NX.Net) { doHost(); return; }
      startGame(cfg);
    };
    $('#btn-room-go').onclick = doJoin;
    $('#room-code').addEventListener('keydown', (e) => { if (e.key === 'Enter') doJoin(); });
    $('#btn-help').onclick = () => $('#help').classList.toggle('hidden');
    // 링크의 방 코드
    const m = location.search.match(/room=([A-Za-z0-9]{3,8})/);
    if (m) {
      $('#room-code').value = m[1].toUpperCase();
      U.els('.mtab').forEach((x) => x.classList.toggle('active', x.dataset.mode === 'join'));
      cfg.mode = 'join';
      $('#row-room').classList.remove('hidden');
      $('#row-ai').classList.add('hidden');
      $('#btn-start').firstChild.textContent = '방 들어가기 ';
    }
    A_unlockSetup();
  }

  function A_unlockSetup() {
    const unlock = () => { A.unlock(); };
    window.addEventListener('pointerdown', unlock, { once: true });
    window.addEventListener('keydown', unlock, { once: true });
    window.addEventListener('touchstart', unlock, { once: true, passive: true });
  }

  function doHost() {
    const code = String(Math.floor(1000 + Math.random() * 9000));
    cfg.room = code;
    NX.Net.host(code, cfg, () => {
      NX.Net.localName = '나';
      startGame({ mode: 'host', aiCount: cfg.aiCount, difficulty: cfg.difficulty, playerName: '나', room: code, host: true });
    }, (err) => {
      $('#room-note').textContent = '방 생성 실패: ' + (err || '네트워크 사용 불가') + ' — 혼자 하기로 전환합니다.';
      startGame({ mode: 'solo', aiCount: cfg.aiCount, difficulty: cfg.difficulty });
    });
    $('#btn-start').firstChild.textContent = '방 여는 중… ';
  }

  function doJoin() {
    const code = ($('#room-code').value || '').trim().toUpperCase();
    if (!/^[A-Z0-9]{3,8}$/.test(code)) { $('#room-note').textContent = '방 코드를 3~8자로 입력해.'; return; }
    if (!NX.Net) { $('#room-note').textContent = '웹 버전에서만 멀티플레이가 됩니다.'; return; }
    $('#room-note').textContent = '방 ' + code + '에 접속 중…';
    NX.Net.join(code, cfg, (ok, err) => {
      if (!ok) { $('#room-note').textContent = '접속 실패: ' + (err || '방을 찾을 수 없음'); return; }
      startGame({ mode: 'guest', aiCount: 0, difficulty: cfg.difficulty, playerName: '나', room: code });
    });
  }
  UI.doHost = doHost; UI.doJoin = doJoin;

  function startGame(c) {
    cfg.mode = c.mode || 'solo';
    A.unlock();
    Game.start(c);
    if (document.activeElement && document.activeElement.blur) document.activeElement.blur();
    UI.inGame = true;
    UI.hintOff = false;
    $('#lobby').classList.add('hidden');
    $('#hud').classList.remove('hidden');
    $('#hint').classList.remove('off');
    $('#result').classList.add('hidden');
    applyQuality(true);
    if (c.room) {
      const rc = $('#room-chip');
      rc.classList.remove('hidden');
      rc.querySelector('b').textContent = c.room;
      rc.onclick = () => {
        const link = NX.Net && NX.Net.inviteLink ? NX.Net.inviteLink() : location.href;
        UI.showInvite(link);
      };
    } else {
      $('#room-chip').classList.add('hidden');
    }
    NX.G.player.a = 0;
    NX.G.player.pitch = -0.04;
    A.bgm(true, 0.5);
    UI.fpsEma = 60;
  }
  UI.startGame = startGame;

  function toLobby() {
    UI.inGame = false;
    $('#hud').classList.add('hidden');
    $('#tablet').classList.add('hidden');
    $('#skill').classList.add('hidden');
    $('#jumpscare').classList.add('hidden');
    $('#lobby').classList.remove('hidden');
    $('#result').classList.add('hidden');
    $('#fx-locker').classList.remove('on');
    $('#fx-danger').style.opacity = 0;
    $('#fx-blood').style.opacity = 0;
    A.bgm(false);
    A.loop('siren', 0, false); A.loop('heartbeat', 0, false); A.loop('whisper', 0, false);
    A.loop('klaxon', 0, false); A.loop('generator', 0, false); A.loop('static', 0, false);
    NX.G.over = true; NX.G.running = false;
    if (document.exitPointerLock) document.exitPointerLock();
  }
  UI.showInvite = function (link) {
    let box = $('#invite-box');
    if (!box) {
      box = document.createElement('div');
      box.id = 'invite-box';
      box.innerHTML = '<div class="inv-title">초대 링크 — 길게 눌러 복사</div><div class="inv-link"></div><button class="mini" id="inv-close">닫기</button>';
      document.getElementById('app').appendChild(box);
      box.querySelector('#inv-close').onclick = () => box.classList.remove('on');
    }
    box.querySelector('.inv-link').textContent = link;
    box.classList.add('on');
  };

  UI.toLobby = toLobby;

  /* ---------------- 입력 모드 (PC 마우스 ↔ 터치 자동 전환) ---------------- */
  const HINT_TEXT = {
    mouse: 'WASD 이동 · Shift 달리기 · 화면 클릭으로 마우스 고정 · E 상호작용 · Tab 태블릿 · 1/2/3 장비 · Q/R 문 · F 손전등',
    touch: '왼쪽 화면 드래그 = 이동 · 오른쪽 화면 드래그 = 시점 · 버튼으로 손전등/장비/사용 · 📺 태블릿'
  };
  function setInputMode(mode) {
    UI.inputMode = mode;
    const root = document.documentElement;
    root.classList.toggle('input-mouse', mode === 'mouse');
    root.classList.toggle('input-touch', mode !== 'mouse');
    const h = $('#hint');
    if (h) h.textContent = HINT_TEXT[mode === 'mouse' ? 'mouse' : 'touch'];
  }
  UI.setInputMode = setInputMode;
  function detectInputMode() {
    const mq = (q) => !!(window.matchMedia && window.matchMedia(q).matches);
    const coarse = mq('(pointer: coarse)');
    const fine = mq('(pointer: fine)');
    setInputMode((coarse || (!fine && (navigator.maxTouchPoints || 0) > 0)) ? 'touch' : 'mouse');
  }

  /* ---------------- 입력 ---------------- */
  function wireInput() {
    const view = $('#view');
    detectInputMode();
    window.addEventListener('resize', detectInputMode);
    // 터치스크린 노트북: 손으로 터치하면 터치 버튼, 마우스를 쓰면 PC 키 안내로 자동 전환
    window.addEventListener('pointerdown', (e) => {
      if (e.pointerType === 'touch' || e.pointerType === 'pen') {
        if (UI.inputMode !== 'touch') setInputMode('touch');
      } else if (e.pointerType === 'mouse' && UI.inputMode !== 'mouse') {
        if (window.matchMedia && window.matchMedia('(pointer: fine)').matches) setInputMode('mouse');
      }
    }, true);

    window.addEventListener('keydown', (e) => {
      if (e.key === 'Tab') e.preventDefault();
      Game.onKey(e, true);
      if (e.key === 'Escape' && $('#tablet').classList.contains('hidden') === false) Game.toggleTablet(false);
    });
    window.addEventListener('keyup', (e) => Game.onKey(e, false));
    window.addEventListener('blur', () => { Object.keys(Game.keys).forEach((k) => (Game.keys[k] = false)); });

    // 마우스 시점 (포인터 락 시 movementX/Y · 락이 안 되면 클릭+드래그 폴백)
    let dragging = false, dragId = null, lx = 0, ly = 0, lockSkip = false;
    view.addEventListener('pointerdown', (e) => {
      if (!UI.inGame) return;
      if (e.pointerType === 'mouse') {
        if (!dragging) { dragging = true; dragId = e.pointerId; lx = e.clientX; ly = e.clientY; }
        if (!document.pointerLockElement && view.requestPointerLock) {
          try {
            const pr = view.requestPointerLock();
            if (pr && pr.catch) pr.catch(() => {});
          } catch (err) {}
        }
      } else if (dragId === null && !dragging) {
        dragging = true; dragId = e.pointerId; lx = e.clientX; ly = e.clientY;
      }
    });
    window.addEventListener('pointerup', (e) => {
      if (dragId === null || e.pointerId === undefined || e.pointerId === dragId) { dragging = false; dragId = null; }
    });
    window.addEventListener('pointercancel', (e) => {
      if (dragId === null || e.pointerId === undefined || e.pointerId === dragId) { dragging = false; dragId = null; }
    });
    document.addEventListener('pointerlockchange', () => {
      if (document.pointerLockElement === view) { lockSkip = true; dragging = false; dragId = null; }
    });
    window.addEventListener('pointermove', (e) => {
      if (!UI.inGame) return;
      if (document.pointerLockElement === view) {
        // 락이 막 잡힌 직후 커서 재배치로 들어오는 큰 이동량은 버린다(시점이 확 돌지 않게)
        if (lockSkip) { lockSkip = false; return; }
        Game.look(e.movementX || 0, e.movementY || 0);
      } else if (dragging && (dragId === null || e.pointerId === dragId)) {
        const dx = e.clientX - lx, dy = e.clientY - ly;
        lx = e.clientX; ly = e.clientY;
        Game.look(dx, dy);
      }
    });
    view.addEventListener('touchmove', (e) => { if (e.cancelable) e.preventDefault(); }, { passive: false });

    // 조이스틱 — 왼쪽 화면 영역(.move-pad) 아무 곳이나 누르면 그 자리에서 시작하는 동적 스틱
    const pad = $('.move-pad'), joy = $('#joy'), knob = $('#joy-knob');
    let jid = null, jx = 0, jy = 0;
    if (pad && joy && knob) {
      const clampN = (v, a, b) => (v < a ? a : (v > b ? b : v));
      pad.addEventListener('pointerdown', (e) => {
        if (!UI.inGame || jid !== null) return;
        if (e.pointerType === 'mouse') return;
        const pr = pad.getBoundingClientRect();
        const half = (joy.offsetWidth || 112) / 2;
        const cx = clampN(e.clientX - pr.left, half, Math.max(half, pr.width - half));
        const cy = clampN(e.clientY - pr.top, half, Math.max(half, pr.height - half));
        jid = e.pointerId; jx = e.clientX; jy = e.clientY;
        joy.classList.add('drag');
        joy.style.left = cx + 'px'; joy.style.top = cy + 'px';
        knob.style.transform = 'translate(0,0)';
        try { pad.setPointerCapture(e.pointerId); } catch (err) {}
        Game.setMove(0, 0, true);
        e.preventDefault();
      });
      pad.addEventListener('pointermove', (e) => {
        if (jid === null || e.pointerId !== jid) return;
        const dx = e.clientX - jx, dy = e.clientY - jy;
        const max = Math.max(24, (joy.offsetWidth || 112) * 0.36);
        const len = Math.hypot(dx, dy);
        const k = Math.min(1, len / max);
        const nx = len ? dx / len : 0, ny = len ? dy / len : 0;
        knob.style.transform = `translate(${(nx * k * max).toFixed(1)}px,${(ny * k * max).toFixed(1)}px)`;
        if (len / max < 0.12) Game.setMove(0, 0, true);
        else Game.setMove(nx * k, -ny * k, true);
        e.preventDefault();
      });
      const endJoy = (e) => {
        if (jid === null) return;
        if (e && e.pointerId != null && e.pointerId !== jid) return;
        jid = null; knob.style.transform = 'translate(0,0)';
        joy.classList.remove('drag');
        joy.style.left = ''; joy.style.top = '';
        Game.setMove(0, 0, false);
      };
      pad.addEventListener('pointerup', endJoy);
      pad.addEventListener('pointercancel', endJoy);
      pad.addEventListener('lostpointercapture', endJoy);
      window.addEventListener('blur', () => endJoy());
    }

    document.addEventListener('visibilitychange', () => {
      if (document.hidden) Object.keys(Game.keys).forEach((k) => (Game.keys[k] = false));
    });
  }

  function toggleFullscreen() {
    const el = document.documentElement;
    if (!document.fullscreenElement) {
      const req = el.requestFullscreen || el.webkitRequestFullscreen;
      if (req) req.call(el).catch(() => {});
      else Game.say('이 브라우저는 전체화면을 지원하지 않아. 홈 화면에 추가해 봐.');
    } else {
      (document.exitFullscreen || document.webkitExitFullscreen).call(document);
    }
  }
  UI.toggleFullscreen = toggleFullscreen;

  /* ---------------- 무전 명령 ---------------- */
  function sendRadio() {
    const inp = $('#radio-input');
    const txt = (inp.value || '').trim();
    if (!txt) return;
    inp.value = '';
    Game.radioCommand(txt);
  }

  Game.radioCommand = function (txt) {
    const G = NX.G;
    Game.radio('나', txt, 'normal');
    A.play('radio', 0.35);
    const allies = G.allies.filter((a) => a.alive);
    if (allies.length === 0) {
      radioReply('관제', '응답 가능한 동료가 없습니다.');
      return;
    }
    let target = allies[0];
    for (const a of allies) if (txt.indexOf(a.name) >= 0 || txt.indexOf(a.name.slice(1)) >= 0) target = a;
    let reply = '';
    if (/수리|발전|고쳐/.test(txt)) {
      target.role = 'mechanic';
      reply = '알겠어, 퓨즈 있는 발전기부터 수리할게. 엄호 부탁해.';
      const g = G.gens.find((x) => !x.done && x.fuse);
      if (g) { target.forceGen = g.id; }
    } else if (/단서|조사|찾아/.test(txt)) {
      target.role = 'scout';
      reply = '단서 쪽으로 이동 중. 무전 계속 열어 둘게.';
    } else if (/퓨즈|가져|운반/.test(txt)) {
      target.role = 'runner';
      reply = '코어 퓨즈 챙겨서 갈게. 길 조심해.';
    } else if (/문|지켜|관제/.test(txt)) {
      target.role = 'monitor';
      reply = '관제실에서 CCTV 보고 있을게. 이상하면 바로 알려.';
    } else if (/숨|도망|살려/.test(txt)) {
      reply = '숨을 죽여! 내가 소리로 유인할게.';
      Game.noise(-1);
    } else if (/어디|상태|괜찮/.test(txt)) {
      reply = U.choice(['아직 멀쩡해. 네 쪽은?', '복도가 조용해… 너무 조용해.', '발전기 쪽에 뭔가 있어. 조심해.']);
    } else if (/안녕|고마워|미안/.test(txt)) {
      reply = U.choice(['…지금 그런 말 할 때야?', '살아서 나가자. 그때 하자.', '무전기 끊지 마.']);
    } else {
      reply = U.choice(['들려. 계속.', '확인했어. 진행할게.', '…방금 뭐라고? 잡음이 심해.']);
    }
    radioReply(target.name, reply);
    if (NX.G.tablet) UI.refreshTablet();
  };
  function radioReply(who, text) {
    setTimeout(() => { Game.radio(who, text, 'normal'); A.play('radio', 0.25); }, 500 + Math.random() * 500);
  }

  if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', UI.boot);
  else UI.boot();
})();
