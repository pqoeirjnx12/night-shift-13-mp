/* 창세록 : 은하의 신 — UI · 입력 · 게임 루프 */
(function (g) {
  'use strict';

  var st = null, R = null, useGL = false;
  var STOP = { speed: 2, paused: false, power: 'observe', species: 'human' };
  var VIEW = { level: 'universe', gid: 0, sid: 0, pid: 0, yaw: 0.62, pitch: 0.60, dist: 66, spin: 0 };
  var CAM = { yaw: 0.62, pitch: 0.60, dist: 66, spin: 0 };
  var TG = { yaw: 0.62, pitch: 0.60, dist: 66, spin: 0 };
  var FOV = 52 * Math.PI / 180;
  function fitDist(Rw) {
    var tanh = Math.tan(FOV / 2), aspect = (R.w || window.innerWidth) / (R.h || window.innerHeight);
    return Rw / (tanh * Math.min(1, aspect));
  }
  function planetDist() {
    var f = ((R.h || window.innerHeight) / 2) / Math.tan(FOV / 2);
    var Rt = Math.min(R.w || window.innerWidth, R.h || window.innerHeight) * 0.345;
    return Math.sqrt(1 + (f / Rt) * (f / Rt));
  }
  var DEF = { universe: 0, galaxy: 0, planet: 0 };
  var last = 0, t0 = 0, hudT = 0, saveT = 0, started = false;
  var ptrs = {}, dragging = false, moved = 0, downX = 0, downY = 0, downT = 0, pinchD = 0;
  var $ = U.$, $$ = U.$$;

  /* ================= 부팅 ================= */
  function boot() {
    var q = (location.search || '');
    var force2d = /(\?|&)r=2d/.test(q);
    var glOk = false;
    if (!force2d && g.THREE) {
      try {
        var test = document.createElement('canvas');
        var c = test.getContext('webgl2') || test.getContext('webgl') || test.getContext('experimental-webgl');
        glOk = !!c;
      } catch (e) { glOk = false; }
    }
    if (glOk) {
      try {
        var cv = $('#cvGL');
        cv.classList.remove('hide');
        if (GL3D.init(cv)) { useGL = true; R = GL3D; }
        else cv.classList.add('hide');
      } catch (e) { useGL = false; }
    }
    if (!useGL) {
      var cv2 = $('#cv2D');
      cv2.classList.remove('hide');
      if (!RC2D.init(cv2)) { document.getElementById('load').textContent = '화면을 열 수 없습니다'; return; }
      R = RC2D;
    }
    $('#badge').textContent = useGL ? 'WEBGL 3D' : 'CANVAS 2D · 피클 앱 모드';

    var sm = /(?:\?|&)seed=(\d+)/.exec(q);
    var seed = sm ? (parseInt(sm[1], 10) | 0) : (Math.random() * 1e9) | 0;
    st = SIM.createUniverse(seed);
    st._c = {};
    st.civs.forEach(function (c) { st._c[c.id] = c; });
    SIM.reindexCivs(st);

    var sv = loadSave();
    if (sv) {
      SIM.applySave(st, sv);
      if (sv.god) { st.godName = sv.god; started = true; }
    } else {
      var og = oldGodName();
      if (og) st.godName = og;
    }
    resize();
    buildPalette();
    bindUI();
    enterUniverse(true);
    if (!started) showModal(); else hideLoad();

    t0 = U.now(); last = t0;
    U.raf(frame);
  }

  function hideLoad() { var l = document.getElementById('load'); if (l) l.style.display = 'none'; }

  function showModal() {
    $('#modal').classList.remove('hide');
    hideLoad();
    setTimeout(function () { try { $('#godName').focus(); } catch (e) { } }, 200);
  }

  /* ================= 저장 ================= */
  var SKEY = 'universe-god-save-v4';
  var OLDKEY = 'universe-god-save-v3';
  function oldGodName() {
    try {
      var raw = localStorage.getItem(OLDKEY);
      if (!raw) return '';
      var o = JSON.parse(raw);
      return (o && o.god) || '';
    } catch (e) { return ''; }
  }
  function save() {
    try {
      var sv = SIM.serialize(st);
      localStorage.setItem(SKEY, JSON.stringify(sv));
    } catch (e) { }
  }
  function loadSave() {
    try {
      var raw = localStorage.getItem(SKEY);
      if (!raw) return null;
      return JSON.parse(raw);
    } catch (e) { return null; }
  }

  /* ================= 화면 ================= */
  function resize() {
    var w = window.innerWidth, h = window.innerHeight;
    var dpr = Math.min(2, window.devicePixelRatio || 1);
    if (R) R.resize(w, h, dpr);
    document.documentElement.setAttribute('data-wide', w > 900 ? '' : '');
  }
  function refit() {
    if (VIEW.level === 'universe') { TG.dist = fitDist(12.6); CAM.dist = TG.dist; }
    else if (VIEW.level === 'galaxy') { TG.dist = fitDist(3.4); CAM.dist = TG.dist; }
    else if (VIEW.level === 'planet') { TG.dist = planetDist(); CAM.dist = TG.dist; RC2D.invalidateSurface && RC2D.invalidateSurface(); }
  }

  /* ================= 이동 ================= */
  function enterUniverse(instant, far) {
    VIEW.level = 'universe'; VIEW.gid = 0; VIEW.pid = 0; VIEW.sid = 0;
    VIEW.dist = far ? maxDistFor('universe') * 0.94 : fitDist(13.0);
    TG.dist = VIEW.dist; TG.pitch = 0.58;
    if (instant) { CAM.dist = TG.dist; CAM.pitch = 0.58; }
    ZOOM.push = 0; ZOOM.lock = U.now() + 900;
    if (useGL) GL3D.buildUniverse(st); else RC2D.buildUniverse(st);
    R.invalidateSurface && R.invalidateSurface();
    updateCrumbs(); updatePaletteState(); updatePlabel();
    refreshSheet();
  }
  function enterGalaxy(gid, instant, far) {
    var gal = SIM.galaxy(st, gid);
    if (!gal) return;
    VIEW.level = 'galaxy'; VIEW.gid = gid; VIEW.pid = 0;
    VIEW.dist = far ? maxDistFor('galaxy') * 0.94 : fitDist(3.4);
    TG.dist = VIEW.dist; TG.pitch = 0.55; TG.yaw = 0.4;
    if (instant) { CAM.dist = TG.dist; CAM.pitch = TG.pitch; }
    ZOOM.push = 0; ZOOM.lock = U.now() + 900;
    st.visited[gid] = true;
    SIM.checkObjectives(st);
    if (useGL) GL3D.buildGalaxy(st, gal); else RC2D.buildGalaxy(st, gal);
    R.invalidateSurface && R.invalidateSurface();
    U.audio.play('warp');
    flash();
    updateCrumbs(); updatePaletteState(); updatePlabel();
    refreshSheet();
  }
  function enterPlanet(pid, instant) {
    var ref = SIM.planetRef(st, pid);
    if (!ref) return;
    VIEW.level = 'planet'; VIEW.pid = pid; VIEW.gid = ref.gal.id; VIEW.sid = ref.sys.id;
    VIEW.dist = planetDist(); VIEW.spin = VIEW.spin || 0;
    TG.dist = VIEW.dist; TG.pitch = 0.18; TG.yaw = 0;
    if (instant) { CAM.dist = TG.dist; CAM.pitch = 0.18; CAM.yaw = 0; }
    ref.p.explored = true;
    var civHere = ref.p.civs.some(function (cid) { var cc = SIM.civ(st, cid); return cc && cc.alive; });
    if (civHere) st.observedCiv = true;
    SIM.rebuildLights(st, ref.p);
    if (useGL) GL3D.buildPlanet(st, ref.p); else RC2D.buildPlanet(st, ref.p);
    R.setView && R.setView(VIEW);
    U.audio.play('warp');
    flash();
    updateCrumbs(); updatePaletteState(); updatePlabel();
    refreshSheet();
    setPower('observe');
  }
  function goPlanet(pid) {
    var ref = SIM.planetRef(st, pid);
    if (!ref) return;
    enterPlanet(pid);
  }

  function flash() {
    var d = document.createElement('div');
    d.style.cssText = 'position:fixed;inset:0;z-index:8;pointer-events:none;background:radial-gradient(circle at 50% 50%,rgba(190,225,255,.75),rgba(120,160,255,.12) 60%,transparent 75%);opacity:0;transition:opacity .5s';
    document.body.appendChild(d);
    requestAnimationFrame(function () { d.style.opacity = '1'; });
    setTimeout(function () { d.style.opacity = '0'; }, 90);
    setTimeout(function () { d.remove(); }, 900);
  }

  /* ================= HUD ================= */
  function fmtYear(t) { return '창세 ' + Math.floor(t / 10) + '년'; }

  function updateHUD() {
    $('#yr').textContent = fmtYear(st.time);
    var p = Math.round(st.power);
    $('#powFill').style.width = Math.min(100, (st.power / st.powerMax) * 100) + '%';
    $('#powTxt').textContent = p;
    var top = 0;
    st.civs.forEach(function (c) { if (c.alive && c.stage > top) top = c.stage; });
    var nAlive = 0, nSpace = 0;
    st.civs.forEach(function (c) { if (c.alive) { nAlive++; if (c.stage >= 5) nSpace++; } });
    $('#eraTxt').textContent = DATA.STAGES[top].icon + ' ' + DATA.STAGES[top].name + ' · 문명 ' + nAlive;
    // 목표
    var cur = null;
    if (st.objectives) {
      for (var i = 0; i < st.objectives.length; i++) {
        if (!st.objDone[st.objectives[i].id]) { cur = st.objectives[i]; break; }
      }
    }
    st._curObj = cur;
    $('#objCard').classList.toggle('hide', VIEW.level === 'planet');
    if (cur) {
      $('#objTxt').textContent = cur.text;
      $('#objHint').textContent = cur.hint || '';
      $('#objCard').classList.remove('done');
    } else {
      $('#objTxt').textContent = '모든 목표를 이루었다. 이제 우주는 그대의 것이다.';
      $('#objHint').textContent = '문명 ' + nAlive + ' · 우주문명 ' + nSpace;
      $('#objCard').classList.add('done');
    }
    $$('.pw').forEach(function (el) {
      var id = el.getAttribute('data-p');
      var def = DATA.POWER_BY_ID[id];
      var no = def.cost > st.power;
      if (no) el.classList.add('no'); else el.classList.remove('no');
    });
    if (st.goalToast) { toast('🏆 ' + st.goalToast, true); st.goalToast = null; }
    if (st.sfxWar) { st.sfxWar = false; U.audio.play('war'); }
  }

  var toastTimer = null;
  function toast(msg, good) {
    var el = $('#toast');
    el.textContent = msg;
    el.className = 'toast on' + (good ? '' : '');
    clearTimeout(toastTimer);
    toastTimer = setTimeout(function () { el.className = 'toast'; }, 2100);
  }
  function warn(msg) {
    var el = $('#toast');
    el.textContent = msg;
    el.className = 'toast on warn';
    clearTimeout(toastTimer);
    toastTimer = setTimeout(function () { el.className = 'toast'; }, 1900);
  }

  function updateCrumbs() {
    var c = $('#crumbs');
    var parts = [];
    if (VIEW.level === 'universe') {
      parts.push('<b>우주</b>');
      parts.push('<span class="sep">·</span><span>' + st.galaxies.length + '개 은하</span>');
    } else {
      var gal = SIM.galaxy(st, VIEW.gid);
      parts.push('<span class="crumb" data-lv="universe">우주</span>');
      parts.push('<span class="sep">›</span>');
      if (VIEW.level === 'galaxy') parts.push('<b>' + gal.name + '</b>');
      else parts.push('<span class="crumb" data-lv="galaxy">' + gal.name + '</span>');
      if (VIEW.level === 'planet') {
        var ref = SIM.planetRef(st, VIEW.pid);
        parts.push('<span class="sep">›</span>');
        parts.push('<b>' + (ref ? ref.p.name : '') + '</b>');
      }
    }
    c.innerHTML = parts.join(' ');
    $$('.crumb', c).forEach(function (el) {
      el.addEventListener('click', function () {
        var lv = el.getAttribute('data-lv');
        if (lv === 'universe') enterUniverse();
        else if (lv === 'galaxy') enterGalaxy(VIEW.gid);
      });
    });
  }

  function updatePlabel() {
    var el = $('#plabel');
    if (VIEW.level !== 'planet' || !VIEW.pid) { el.classList.add('hide'); return; }
    var ref = SIM.planetRef(st, VIEW.pid);
    if (!ref) { el.classList.add('hide'); return; }
    var p = ref.p;
    el.classList.remove('hide');
    $('#pname').textContent = p.name;
    var t = DATA.TYPE_BY_ID[p.typeId];
    $('#psub').textContent = (t ? t.name : '') + ' · ' + p.temp + ' · 지형 ' + Math.round(p.hab * 100) + '%';
    var cur = st._curObj;
    $('#pgoal').textContent = cur ? '목표 · ' + cur.text : '';
  }

  /* ================= 권능 팔레트 ================= */
  function buildPalette() {
    var pal = $('#pal');
    pal.innerHTML = '';
    DATA.POWERS.forEach(function (pw) {
      var d = document.createElement('div');
      d.className = 'pw';
      d.setAttribute('data-p', pw.id);
      d.innerHTML = '<div class="ic">' + pw.icon + '</div><div class="nm">' + pw.name + '</div><div class="cost">' + (pw.cost ? pw.cost : '') + '</div>';
      d.addEventListener('click', function () { onPowerTap(pw.id); });
      pal.appendChild(d);
    });
    var sr = $('#speciesRow');
    sr.innerHTML = '';
    DATA.SPECIES.forEach(function (sp) {
      var d = document.createElement('div');
      d.className = 'spc' + (sp.id === STOP.species ? ' on' : '');
      d.setAttribute('data-s', sp.id);
      d.innerHTML = '<i>' + sp.icon + '</i>' + sp.name;
      d.addEventListener('click', function () {
        STOP.species = sp.id;
        $$('.spc').forEach(function (e) { e.classList.remove('on'); });
        d.classList.add('on');
        U.audio.play('tap');
      });
      sr.appendChild(d);
    });
    updatePaletteState();
  }

  function setPower(id) {
    STOP.power = id;
    updatePaletteState();
  }

  function onPowerTap(id) {
    if (id === 'observe') { setPower('observe'); U.audio.play('tap'); return; }
    if (VIEW.level !== 'planet') {
      warn('먼저 행성을 골라 착륙하세요');
      return;
    }
    var def = DATA.POWER_BY_ID[id];
    if (st.power < def.cost) { warn('신성력이 부족합니다 (' + def.cost + ' 필요)'); return; }
    setPower(id);
    U.audio.play('tap');
    if (id === 'civ') toast('종족을 고른 뒤 대륙을 누르세요');
    else if (def.kind === 'brush') toast('땅을 드래그해 지형을 바꾸세요');
    else toast(def.name + ' — 땅을 누르세요');
  }

  function updatePaletteState() {
    $$('.pw').forEach(function (el) {
      var id = el.getAttribute('data-p');
      if (id === STOP.power) el.classList.add('on'); else el.classList.remove('on');
    });
    $('#speciesRow').classList.toggle('hide', STOP.power !== 'civ' || VIEW.level !== 'planet');
    var hint = $('#palHint');
    if (VIEW.level === 'planet') {
      var ref = SIM.planetRef(st, VIEW.pid);
      var def = DATA.POWER_BY_ID[STOP.power];
      hint.textContent = def ? def.tip : '';
    } else if (VIEW.level === 'galaxy') {
      var gal = SIM.galaxy(st, VIEW.gid);
      hint.textContent = '행성을 눌러 착륙';
    } else {
      hint.textContent = '은하를 눌러 들어가기';
    }
    $('#palTitle').textContent = VIEW.level === 'planet' ? '신의 권능' : (VIEW.level === 'galaxy' ? '항성계' : '우주');
  }

  /* ================= 입력 ================= */
  function canvas() { return useGL ? $('#cvGL') : $('#cv2D'); }

  function bindUI() {
    window.addEventListener('resize', function () { resize(); });
    window.addEventListener('orientationchange', function () { setTimeout(function () { resize(); refit(); }, 260); });
    document.addEventListener('visibilitychange', function () { if (document.hidden) save(); });
    window.addEventListener('pagehide', save);

    var cv = canvas();
    cv.addEventListener('pointerdown', onDown, { passive: false });
    cv.addEventListener('pointermove', onMove, { passive: false });
    cv.addEventListener('pointerup', onUp, { passive: false });
    cv.addEventListener('pointercancel', onUp, { passive: false });
    cv.addEventListener('wheel', onWheel, { passive: false });
    cv.addEventListener('contextmenu', function (e) { e.preventDefault(); });

    $$('.sp').forEach(function (b) {
      b.addEventListener('click', function () { setSpeed(parseInt(b.getAttribute('data-sp'), 10)); });
    });
    $('#zIn').addEventListener('click', function () { zoom(0.72); });
    $('#zOut').addEventListener('click', function () { zoom(1.38); });
    $('#tCiv').addEventListener('click', function () { openSheet('civ'); });
    $('#tGal').addEventListener('click', function () { openSheet('gal'); });
    $('#tLog').addEventListener('click', function () { openSheet('log'); });
    $('#tHelp').addEventListener('click', function () { openSheet('help'); });
    $('#sheetX').addEventListener('click', closeSheet);
    $('#startBtn').addEventListener('click', function () {
      var n = ($('#godName').value || '').trim().slice(0, 12);
      st.godName = n || '无名神';
      started = true;
      $('#modal').classList.add('hide');
      save();
      U.audio.init(); U.audio.resume();
      U.audio.play('create');
      toast('빛나는 은하를 눌러 들어가 보세요');
      updateCrumbs();
    });
    $('#objCard').addEventListener('click', function () {
      var cur = st._curObj;
      if (!cur) return;
      if (cur.go === 'earth' && st.earthId) {
        var ref = SIM.planetRef(st, st.earthId);
        if (ref) { enterPlanet(st.earthId); return; }
      }
      if (cur.go === 'near') {
        var best = null, bd = 1e9;
        st.civs.forEach(function (c) {
          if (!c.alive) return;
          var r2 = SIM.planetRef(st, c.planetId);
          if (!r2) return;
          var d2 = r2.gal.id === VIEW.gid ? Math.abs(r2.p.orbitR) : 99 + Math.abs(r2.p.orbitR);
          if (r2.gal.id !== st.galaxies[0].id) d2 += 50;
          if (d2 < bd) { bd = d2; best = c; }
        });
        if (best) { enterPlanet(best.planetId); return; }
      }
      openSheet('log');
    });
    $('#godName').addEventListener('keydown', function (e) {
      if (e.key === 'Enter') $('#startBtn').click();
    });

    window.addEventListener('keydown', function (e) {
      if (e.key === 'Escape') {
        if ($('#sheet').classList.contains('open')) closeSheet();
        else if (VIEW.level === 'planet') enterGalaxy(VIEW.gid);
        else if (VIEW.level === 'galaxy') enterUniverse();
        return;
      }
      if (e.key === ' ') { e.preventDefault(); setSpeed(st.paused ? st.speed || 2 : 0); return; }
      if (e.key === '+' || e.key === '=') { zoom(0.82); return; }
      if (e.key === '-' || e.key === '_') { zoom(1.22); return; }
      var n = parseInt(e.key, 10);
      if (!isNaN(n)) {
        if (e.shiftKey || VIEW.level !== 'planet') { setSpeed(n === 1 ? 1 : (n === 2 ? 2 : 5)); return; }
        var pw = DATA.POWERS[n - 1];
        if (pw) onPowerTap(pw.id);
      }
    });
    window.addEventListener('pointerdown', function () { U.audio.init(); U.audio.resume(); }, { once: true });
  }

  function setSpeed(v) {
    st.speed = v || 2;
    st.paused = v === 0;
    STOP.paused = st.paused;
    $$('.sp').forEach(function (b) {
      var s = parseInt(b.getAttribute('data-sp'), 10);
      b.classList.toggle('on', s === (st.paused ? 0 : st.speed));
    });
    if (v === 0) toast('시간이 멈췄습니다');
    U.audio.play('tap');
  }

  /* ---------- 줌: 한계를 넘겨 계속 축소하면 상위 단계로 ---------- */
  var ZOOM = { push: 0, lock: 0 };
  function zoom(f) {
    var mx = maxDist(), mn = minDist();
    var atMax = TG.dist >= mx * 0.9994;
    TG.dist = U.clamp(TG.dist * f, mn, mx);
    if (f > 1) {
      if (atMax) {
        ZOOM.push += Math.log(f);
        if (ZOOM.push >= 0.40) zoomOutLevel();
      }
    } else if (f < 1) {
      ZOOM.push = 0;
    }
  }
  function zoomOutLevel() {
    var now = U.now();
    if (now < ZOOM.lock) return;
    ZOOM.lock = now + 1200;
    ZOOM.push = 0;
    if (VIEW.level === 'planet') {
      var galId = VIEW.gid;
      toast('행성계로 물러납니다');
      U.audio.play('warp');
      enterGalaxy(galId, false, true);
    } else if (VIEW.level === 'galaxy') {
      toast('은하 바깥 · 우주로 물러납니다');
      U.audio.play('warp');
      enterUniverse(false, true);
    }
  }
  function minDistFor(level) {
    if (level === 'planet') return Math.max(1.45, planetDist() * 0.30);
    if (level === 'galaxy') return fitDist(3.4) * 0.20;
    return fitDist(13.0) * 0.42;
  }
  function maxDistFor(level) {
    if (level === 'planet') return planetDist() * 1.62;
    if (level === 'galaxy') return fitDist(3.4) * 2.6;
    return fitDist(13.0) * 2.0;
  }
  function minDist() { return minDistFor(VIEW.level); }
  function maxDist() { return maxDistFor(VIEW.level); }

  function pos(e) {
    var r = canvas().getBoundingClientRect();
    return { x: e.clientX - r.left, y: e.clientY - r.top };
  }

  function onDown(e) {
    try { canvas().setPointerCapture(e.pointerId); } catch (err) { }
    ptrs[e.pointerId] = pos(e);
    var n = Object.keys(ptrs).length;
    if (n === 1) {
      dragging = true; moved = 0; downX = e.clientX; downY = e.clientY; downT = U.now();
      if (VIEW.level === 'planet' && isBrush(STOP.power)) paintAt(pos(e));
    } else if (n === 2) {
      dragging = false;
      var k = Object.keys(ptrs);
      pinchD = dist2(ptrs[k[0]], ptrs[k[1]]);
    }
  }

  function dist2(a, b) { return Math.hypot(a.x - b.x, a.y - b.y); }

  function onMove(e) {
    if (!ptrs[e.pointerId]) return;
    var prev = ptrs[e.pointerId];
    var p = pos(e);
    ptrs[e.pointerId] = p;
    var n = Object.keys(ptrs).length;
    if (n >= 2) {
      var k = Object.keys(ptrs);
      var d = dist2(ptrs[k[0]], ptrs[k[1]]);
      if (pinchD > 0) {
        var f = pinchD / Math.max(1, d);
        TG.dist = U.clamp(TG.dist * f, minDist(), maxDist());
        if (f > 1) {
          ZOOM.push += Math.log(f);
          if (ZOOM.push >= 0.40) zoomOutLevel();
        } else if (f < 1) ZOOM.push = 0;
      }
      pinchD = d;
      return;
    }
    if (!dragging) return;
    var dx = p.x - prev.x, dy = p.y - prev.y;
    moved += Math.abs(dx) + Math.abs(dy);
    if (VIEW.level === 'planet') {
      // 표면이 손가락을 그대로 따라오도록: 확대 배율에 맞춰 회전량을 조절
      var fpx = ((R.h || window.innerHeight) / 2) / Math.tan(FOV / 2);
      var zk = U.clamp((TG.dist - 1) / fpx, 0.0004, 0.012);
      TG.spin += dx * zk;
      TG.pitch = U.clamp(TG.pitch + dy * zk * 0.92, -0.62, 0.62);
      if (isBrush(STOP.power) && moved > 2) paintAt(p);
    } else {
      TG.yaw -= dx * 0.0055;
      TG.pitch = U.clamp(TG.pitch + dy * 0.0042, -1.25, 1.25);
    }
  }

  function onUp(e) {
    var wasDown = !!ptrs[e.pointerId];
    delete ptrs[e.pointerId];
    var n = Object.keys(ptrs).length;
    if (n === 0) pinchD = 0;
    if (!wasDown) return;
    if (n >= 1) return;
    var el = U.now() - downT;
    if (el < 460 && moved < 12) {
      var p = pos(e);
      onTap(p.x, p.y);
    }
    dragging = false;
  }

  function onWheel(e) {
    e.preventDefault();
    var f = Math.exp(U.clamp(e.deltaY, -140, 140) * 0.0013);
    zoom(f);
  }

  function isBrush(id) { var d = DATA.POWER_BY_ID[id]; return d && d.kind === 'brush'; }

  function paintAt(p) {
    if (!VIEW.pid) return;
    var ll = pickLL(p.x, p.y);
    if (!ll) return;
    applyPower(STOP.power, ll.lat, ll.lon, true);
  }

  function pickLL(x, y) {
    return useGL ? GL3D.pickPlanet(x, y) : RC2D.pickPlanet(x, y);
  }
  function pickAt(x, y) {
    return useGL ? GL3D.pick(x, y) : RC2D.pick(x, y);
  }

  function onTap(x, y) {
    U.audio.init();
    if (VIEW.level === 'universe') {
      var t = pickAt(x, y);
      if (t && t.kind === 'galaxy') { enterGalaxy(t.id); }
      return;
    }
    if (VIEW.level === 'galaxy') {
      var t2 = pickAt(x, y);
      if (!t2) return;
      if (t2.kind === 'planet') { enterPlanet(t2.id); }
      else if (t2.kind === 'system') {
        var ref = SIM.systemRef(st, t2.id);
        if (ref) { TG.dist = U.clamp(TG.dist * 0.62, minDist(), maxDist()); toast(ref.sys.name + ' · 행성 ' + ref.sys.planets.length + '개'); }
      }
      return;
    }
    if (VIEW.level === 'planet') {
      var ll = pickLL(x, y);
      if (!ll) return;
      if (STOP.power === 'observe') {
        var ref2 = SIM.planetRef(st, VIEW.pid);
        var c = SIM.nearestCiv(st, ref2.p, ll.lat, ll.lon);
        if (c) {
          toast(SPEC_ICON(c.species) + ' ' + c.name + ' · ' + DATA.STAGES[c.stage].name + ' · ' + U.fmtPop(c.pop));
          openSheet('civ');
        } else {
          var s = SIM.sample(SIM.ensureSurface(ref2.p), ll.lat, ll.lon);
          toast(s.h < ref2.p.sea ? '바다 · 깊이 ' + Math.round((ref2.p.sea - s.h) * 100) : '대지 · 고도 ' + Math.round((s.h - ref2.p.sea) * 100));
        }
        return;
      }
      applyPower(STOP.power, ll.lat, ll.lon, false);
    }
  }

  function SPEC_ICON(id) { return (DATA.SPECIES_BY_ID[id] || {}).icon || '·'; }

  function applyPower(id, lat, lon, brush) {
    if (!VIEW.pid) return;
    var ref = SIM.planetRef(st, VIEW.pid);
    if (!ref) return;
    var res = SIM.applyPower(st, id, ref.p, lat, lon, STOP.species);
    if (!res.ok) { if (res.msg) warn(res.msg); return; }
    SIM.markPower(st, id);
    if (res.msg && !brush && !res.silent) toast(res.msg, true);
    if (!brush) {
      if (id === 'civ') { U.audio.play('create'); refreshSheet(); }
      else if (id === 'meteor' || id === 'blackhole') U.audio.play('meteor');
      else if (id === 'volcano' || id === 'quake') U.audio.play('boom');
      else if (id === 'lightning') U.audio.play('lightning');
      else if (id === 'bless') U.audio.play('bless');
      else if (id === 'plague' || id === 'beast') U.audio.play('dark');
      if (id !== 'raise' && id !== 'lower' && id !== 'ocean' && id !== 'forest' && id !== 'mountain') {
        setTimeout(function () { setPower('observe'); }, 420);
      }
    }
    R.invalidateSurface && R.invalidateSurface();
    refreshSheet();
  }

  /* ================= 시트 ================= */
  var sheetTab = 'civ';
  function openSheet(tab) {
    sheetTab = tab || 'civ';
    $('#sheet').classList.add('open');
    $$('.tool').forEach(function (b) { b.classList.remove('on'); });
    if (tab === 'civ') $('#tCiv').classList.add('on');
    if (tab === 'gal') $('#tGal').classList.add('on');
    if (tab === 'log') $('#tLog').classList.add('on');
    refreshSheet();
    U.audio.play('tap');
  }
  function closeSheet() {
    $('#sheet').classList.remove('open');
    $$('.tool').forEach(function (b) { b.classList.remove('on'); });
  }

  function refreshSheet() {
    if (!$('#sheet').classList.contains('open')) return;
    var tabs = [
      { id: 'civ', name: '문명' }, { id: 'gal', name: '은하' }, { id: 'plan', name: '행성' },
      { id: 'log', name: '연대기' }, { id: 'help', name: '도움말' }
    ];
    var tb = $('#tabs');
    tb.innerHTML = '';
    tabs.forEach(function (t) {
      var b = document.createElement('div');
      b.className = 'tab' + (sheetTab === t.id ? ' on' : '');
      b.textContent = t.name;
      b.addEventListener('click', function () { sheetTab = t.id; refreshSheet(); });
      tb.appendChild(b);
    });
    var body = $('#sheetBody');
    body.innerHTML = '';
    var title = $('#sheetTitle');
    if (sheetTab === 'civ') { title.textContent = '문명 현황'; renderCivs(body); }
    else if (sheetTab === 'gal') { title.textContent = '은하 지도'; renderGals(body); }
    else if (sheetTab === 'plan') { title.textContent = '행성 정보'; renderPlanet(body); }
    else if (sheetTab === 'log') { title.textContent = st.godName ? st.godName + '의 연대기' : '연대기'; renderLog(body); }
    else { title.textContent = '신의 안내'; renderHelp(body); }
  }

  function renderCivs(box) {
    var list = st.civs.filter(function (c) { return c.alive; }).sort(function (a, b) { return b.pop - a.pop; });
    var head = document.createElement('div');
    head.className = 'kv';
    var nSpace = list.filter(function (c) { return c.stage >= 5; }).length;
    head.innerHTML = '<span>' + (st.godName || '신') + '의 세계</span><b>' + list.length + '개 문명 · 우주시대 ' + nSpace + '</b>';
    box.appendChild(head);
    if (!list.length) {
      box.innerHTML += '<div class="empty">아직 문명이 없습니다.<br>지구로 가서 ✨ 문명 창조로 인류를 불러보세요.</div>';
      return;
    }
    list.slice(0, 90).forEach(function (c) {
      var ref = SIM.planetRef(st, c.planetId);
      var row = document.createElement('div');
      row.className = 'row tap';
      row.innerHTML = '<span class="dot" style="background:' + c.color + ';color:' + c.color + '"></span>' +
        '<span class="nm">' + SPEC_ICON(c.species) + ' ' + c.name + '</span>' +
        '<span class="st">' + DATA.STAGES[c.stage].name + '</span>' +
        '<span class="sub">' + U.fmt(c.pop) + '</span>';
      row.addEventListener('click', function () {
        goPlanet(c.planetId);
        closeSheet();
      });
      box.appendChild(row);
      var sub = document.createElement('div');
      sub.style.cssText = 'font-size:9px;color:#7d8cab;padding:0 0 5px 16px;margin-top:-3px';
      sub.textContent = (ref ? ref.gal.name + ' › ' + ref.sys.name + ' › ' + ref.p.name : '') + ' · 도시 ' + c.cities.length + ' · 기술 ' + Math.round(c.tech * 100) + '%';
      box.appendChild(sub);
    });
  }

  function renderGals(box) {
    st.galaxies.forEach(function (gal) {
      var civCount = 0;
      var planetCount = 0;
      gal.systems.forEach(function (sy) {
        planetCount += sy.planets.length;
        sy.planets.forEach(function (p) {
          p.civs.forEach(function (id) { var c = SIM.civ(st, id); if (c && c.alive) civCount++; });
        });
      });
      var d = document.createElement('div');
      d.className = 'galcard';
      d.innerHTML = '<div class="l1"><span class="gname">' + gal.name + '</span><span class="gtype">' + gal.typeName + '</span></div>' +
        '<div class="gdesc">' + gal.desc + '</div>' +
        '<div class="gdesc" style="color:#8fa0c0">항성계 ' + gal.systems.length + ' · 행성 ' + planetCount + ' · 문명 ' + civCount + (st.visited[gal.id] ? ' · 탐험함' : '') + '</div>';
      d.addEventListener('click', function () { enterGalaxy(gal.id); closeSheet(); });
      box.appendChild(d);
    });
  }

  function renderPlanet(box) {
    if (VIEW.level !== 'planet') {
      box.innerHTML = '<div class="empty">행성을 선택하면 이곳에 지형과 문명이 나타납니다.<br>은하를 눌러 항성계로 들어가 보세요.</div>';
      return;
    }
    var ref = SIM.planetRef(st, VIEW.pid);
    if (!ref) return;
    var p = ref.p, t = DATA.TYPE_BY_ID[p.typeId];
    var kv = document.createElement('div');
    kv.innerHTML =
      '<div class="kv"><span>행성</span><b>' + p.name + '</b></div>' +
      '<div class="kv"><span>유형</span><b>' + (t ? t.name : '') + '</b></div>' +
      '<div class="kv"><span>항성계</span><b>' + ref.sys.name + ' (' + ref.gal.name + ')</b></div>' +
      '<div class="kv"><span>기후</span><b>' + p.temp + '</b></div>' +
      '<div class="kv"><span>거주 가능성</span><b>' + Math.round(p.hab * 100) + '%</b></div>' +
      '<div class="kv"><span>대기</span><b>' + (t ? t.atmo : '') + '</b></div>' +
      '<div class="kv"><span>위성</span><b>' + (p.moons ? p.moons.length : 0) + '개' + (p.ring ? ' · 고리' : '') + '</b></div>';
    box.appendChild(kv);
    var alive = p.civs.map(function (id) { return SIM.civ(st, id); }).filter(function (c) { return c && c.alive; });
    if (!alive.length) {
      box.innerHTML += '<div class="empty">이 행성에는 아직 생명이 없다.<br>✨ 문명 창조로 첫 종족을 불러보세요.</div>';
    } else {
      alive.forEach(function (c) {
        var row = document.createElement('div');
        row.className = 'row';
        row.innerHTML = '<span class="dot" style="background:' + c.color + ';color:' + c.color + '"></span>' +
          '<span class="nm">' + SPEC_ICON(c.species) + ' ' + c.name + '</span>' +
          '<span class="st">' + DATA.STAGES[c.stage].name + '</span><span class="sub">' + U.fmt(c.pop) + '명</span>';
        box.appendChild(row);
        var bar = document.createElement('div');
        bar.style.cssText = 'height:3px;border-radius:2px;background:rgba(255,255,255,.08);margin:2px 0 6px 16px';
        var fill = document.createElement('div');
        fill.style.cssText = 'height:100%;border-radius:2px;background:' + c.color + ';width:' + Math.min(100, c.tech / 1.1 * 100) + '%';
        bar.appendChild(fill);
        box.appendChild(bar);
      });
    }
  }

  function renderLog(box) {
    var log = st.log.slice().reverse();
    if (!log.length) { box.innerHTML = '<div class="empty">연대기가 아직 비어 있습니다.</div>'; return; }
    log.slice(0, 70).forEach(function (l) {
      var d = document.createElement('div');
      d.className = 'logline ' + (l.kind || '');
      d.innerHTML = '<span class="yr">' + Math.floor(l.t / 10) + '년</span><span>' + l.text + '</span>';
      box.appendChild(d);
    });
  }

  function renderHelp(box) {
    box.innerHTML =
      '<div class="kv" style="display:block;line-height:1.7;color:#b9c8e0;font-size:10.5px">' +
      '<b style="color:#ffe6a8">은하 → 항성계 → 행성</b><br>은하를 누르면 그 은하의 항성계가 펼쳐지고, 행성을 누르면 3D 구체 표면에 착륙합니다.<br><br>' +
      '<b style="color:#ffe6a8">드래그</b> : 행성 회전 (표면이 손끝을 따라옵니다) / 우주 시점 회전<br>' +
      '<b style="color:#ffe6a8">핀치 · 휠 · +/−</b> : 확대·축소 — 행성에서 끝까지 줄이면 행성계로, 행성계에서 더 줄이면 우주로 물러납니다<br>' +
      '<b style="color:#ffe6a8">이미 있는 문명</b> : 은하 곳곳에 고대·중세·산업·현대·우주 시대의 문명이 먼저 살고 있습니다. 지구만 비어 있습니다.<br>' +
      '<b style="color:#ffe6a8">권능</b> : 아래 팔레트에서 고르고 땅을 누르기 (브러시 권능은 드래그)<br>' +
      '<b style="color:#ffe6a8">배속</b> : 상단 ❚❚ / 1× / 2× / 5×, 스페이스로 정지<br><br>' +
      '<b style="color:#ffe6a8">키보드</b> : Space 정지 · [ ] 배속 · +/− 확대 · 1~9 권능 · Esc 위로<br><br>' +
      '<b style="color:#ffe6a8">신성력</b> : 시간이 지나면 스스로 회복됩니다. 목표를 이루면 보너스.<br><br>' +
      '진행 상황은 자동으로 저장됩니다.' +
      '</div>';
    var b = document.createElement('button');
    b.className = 'go';
    b.style.marginTop = '12px';
    b.textContent = '신의 이름 바꾸기';
    b.addEventListener('click', function () { showModal(); $('#godName').value = st.godName || ''; });
    box.appendChild(b);
    var b2 = document.createElement('button');
    b2.className = 'go';
    b2.style.cssText = 'margin-top:8px;background:rgba(255,255,255,.08);color:#c9d6ec;box-shadow:none;border:1px solid rgba(255,255,255,.12)';
    b2.textContent = '새 우주 창조 (처음부터)';
    var armed = false;
    b2.addEventListener('click', function () {
      if (!armed) {
        armed = true;
        b2.textContent = '정말 지우고 새로 시작할까요? 한 번 더 누르세요';
        b2.style.borderColor = 'rgba(255,140,110,.7)';
        b2.style.color = '#ffc9b8';
        setTimeout(function () {
          if (!armed) return;
          armed = false;
          b2.textContent = '새 우주 창조 (처음부터)';
          b2.style.borderColor = '';
          b2.style.color = '#c9d6ec';
        }, 4000);
        return;
      }
      try { localStorage.removeItem(SKEY); } catch (e) { }
      location.reload();
    });
    box.appendChild(b2);
  }

  /* ================= 루프 ================= */
  function frame(now) {
    var dt = (now - last) / 1000;
    if (!(dt > 0) || dt > 1) dt = 0.016;
    last = now;
    var dts = Math.min(0.1, dt);
    SIM.step(st, dts);
    if (ZOOM.push > 0) ZOOM.push = Math.max(0, ZOOM.push - dts * 0.22);

    // 카메라 부드럽게
    var k = Math.min(1, dts * 7.5);
    CAM.yaw += (TG.yaw - CAM.yaw) * k;
    CAM.pitch += (TG.pitch - CAM.pitch) * k;
    CAM.dist += (TG.dist - CAM.dist) * k;
    VIEW.yaw = CAM.yaw; VIEW.pitch = CAM.pitch; VIEW.dist = CAM.dist;
    VIEW.spin = TG.spin;

    // 표면/불빛 갱신
    if (VIEW.level === 'planet' && VIEW.pid) {
      var ref = SIM.planetRef(st, VIEW.pid);
      if (ref) {
        var nc = 0;
        for (var ci2 = 0; ci2 < ref.p.civs.length; ci2++) {
          var cv2 = SIM.civ(st, ref.p.civs[ci2]);
          if (cv2 && cv2.alive) nc += cv2.cities.length;
        }
        if (nc !== ref.p._cityN) {
          ref.p._cityN = nc;
          SIM.rebuildLights(st, ref.p);
          R.invalidateSurface && R.invalidateSurface();
        }
      }
    }

    if (R.setView) R.setView(VIEW);
    try { R.render(st, VIEW, now / 1000, dts); } catch (e) { if (!frame._err) { frame._err = 1; console.error('render', e); } }

    if (now - hudT > 140) { hudT = now; updateHUD(); updatePlabel(); if (sheetTab === 'log' && $('#sheet').classList.contains('open') && st.logDirty) { st.logDirty = false; if (sheetTab === 'log') renderLog($('#sheetBody')); } }
    saveT += dts;
    if (saveT > 12) { saveT = 0; save(); }

    U.raf(frame);
  }

  /* ================= 시작 ================= */
  if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', boot);
  else boot();

  g.APP = { st: function () { return st; }, view: VIEW, enterGalaxy: enterGalaxy, enterPlanet: enterPlanet, enterUniverse: enterUniverse, onPowerTap: onPowerTap, setSpeed: setSpeed, applyPower: applyPower, useGL: function () { return useGL; } };
})(window);
