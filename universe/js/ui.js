/* 창세록 : 은하의 신 — UI · 입력 · 게임 루프 */
(function (g) {
  'use strict';

  var st = null, R = null, useGL = false;
  var STOP = { speed: 2, paused: false, power: 'observe', species: 'human' };
  var VIEW = { level: 'universe', gid: 0, sid: 0, pid: 0, yaw: 0.62, pitch: 0.60, dist: 66, spin: 0 };
  var CAM = { yaw: 0.62, pitch: 0.60, dist: 66, spin: 0 };
  var TG = { yaw: 0.62, pitch: 0.60, dist: 66, spin: 0 };
  var FOV = 52 * Math.PI / 180;
  var selectedCiv = 0;
  var selectedPerson = 0;
  var keys = {};
  var JOY = { id: null, bx: 0, by: 0, kx: 0, ky: 0 };
  var LOOK = { until: 0 };
  var SHK = { t: 0, total: 0.3, amp: 0 };
  var msgTimer = 0;
  function escHtml(s) { return String(s).replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;'); }
  function isAvatarOn() { return !!(st && st.avatar && st.avatar.on); }
  function isPossessOn() { return !!(st && st.possess && st.possess.on); }
  function isLifeMode() { return isAvatarOn() || isPossessOn(); }
  function currentPlanet() {
    if (!st || VIEW.level !== 'planet' || !VIEW.pid) return null;
    var ref = SIM.planetRef(st, VIEW.pid);
    return ref ? ref.p : null;
  }
  function shake(amp, dur) { SHK.amp = amp; SHK.t = dur; SHK.total = dur; }
  function fitDist(Rw) {
    var tanh = Math.tan(FOV / 2), aspect = (R.w || window.innerWidth) / (R.h || window.innerHeight);
    return Rw / (tanh * Math.min(1, aspect));
  }
  function planetDist() {
    var f = ((R.h || window.innerHeight) / 2) / Math.tan(FOV / 2);
    var Rt = Math.min(R.w || window.innerWidth, R.h || window.innerHeight) * 0.345;
    return Math.sqrt(1 + (f / Rt) * (f / Rt));
  }
  function sysFitRadius(sys) {
    var r = 1.6;
    if (sys) sys.planets.forEach(function (p) {
      var extra = p.ring ? p.radius * 0.20 * (p.ringOuter || 2.1) : p.radius * 0.20;
      if (p.orbitR + extra + 0.45 > r) r = p.orbitR + extra + 0.45;
    });
    return r * 1.06;
  }
  function curSysR() {
    var ref = SIM.systemRef(st, VIEW.sid);
    return ref ? sysFitRadius(ref.sys) : 3.4;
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
  var SKEY = 'universe-god-save-v5';
  var OLDKEY = 'universe-god-save-v4';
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
      var raw = localStorage.getItem(SKEY) || localStorage.getItem('universe-god-save-v4');
      if (!raw) return null;
      var o = JSON.parse(raw);
      if (o && o.v === 4) o.v = 5;   // 예전 저장을 새 형식으로 그대로 이어받기
      return o;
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
    else if (VIEW.level === 'system') { TG.dist = fitDist(curSysR()); CAM.dist = TG.dist; }
    else if (VIEW.level === 'planet') { TG.dist = Math.min(TG.dist, maxDist()); TG.dist = Math.max(minDist(), TG.dist); CAM.dist = TG.dist; RC2D.invalidateSurface && RC2D.invalidateSurface(); }
  }

  /* ================= 이동 ================= */
  function enterUniverse(instant, far) {
    endLifeModes();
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
    endLifeModes();
    VIEW.level = 'galaxy'; VIEW.gid = gid; VIEW.pid = 0; VIEW.sid = 0;
    VIEW.dist = far ? maxDistFor('galaxy') * 0.82 : fitDist(3.4);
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
  function enterSystem(sid, instant, far) {
    var ref = SIM.systemRef(st, sid);
    if (!ref) return;
    endLifeModes();
    VIEW.level = 'system'; VIEW.sid = sid; VIEW.gid = ref.gal.id; VIEW.pid = 0;
    VIEW.dist = far ? maxDistFor('system') * 0.82 : fitDist(sysFitRadius(ref.sys));
    TG.dist = VIEW.dist; TG.pitch = 0.42; TG.yaw = 0.35;
    if (instant) { CAM.dist = TG.dist; CAM.pitch = TG.pitch; CAM.yaw = TG.yaw; }
    ZOOM.push = 0; ZOOM.lock = U.now() + 900;
    st.visited[ref.gal.id] = true;
    SIM.checkObjectives(st);
    if (useGL) GL3D.buildSystem(st, ref.sys, ref.gal); else RC2D.buildSystem(st, ref.sys, ref.gal);
    R.invalidateSurface && R.invalidateSurface();
    U.audio.play('warp');
    flash();
    updateCrumbs(); updatePaletteState(); updatePlabel();
    refreshSheet();
  }
  function enterPlanet(pid, instant) {
    var ref = SIM.planetRef(st, pid);
    if (!ref) return;
    endLifeModes();
    VIEW.level = 'planet'; VIEW.pid = pid; VIEW.gid = ref.gal.id; VIEW.sid = ref.sys.id;
    VIEW.dist = planetDist(); VIEW.spin = VIEW.spin || 0;
    TG.dist = VIEW.dist; TG.pitch = 0.18; TG.yaw = 0;
    var startSpin = ref.p.earth ? 2.50 : (ref.p.spot ? -2.45 : 0);
    TG.spin = startSpin; // 지구는 아시아(대한민국), 목성은 대적점이 먼저 보이게
    if (instant) { CAM.dist = TG.dist; CAM.pitch = 0.18; CAM.yaw = 0; CAM.spin = startSpin; }
    ref.p.explored = true;
    var civHere = ref.p.civs.some(function (cid) { var cc = SIM.civ(st, cid); return cc && cc.alive; });
    if (civHere) st.observedCiv = true;
    SIM.ensureSurface(ref.p);
    SIM.ensureTerritory(st, ref.p);
    SIM.rebuildLights(st, ref.p);
    LIFE.ensurePlanet(st, ref.p);
    selectedCiv = 0; selectedPerson = 0;
    hidePersonCard();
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
    $('#objCard').classList.toggle('hide', VIEW.level === 'planet' || VIEW.level === 'system');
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
    // 축소 전환 힌트
    var zh = $('#zhint');
    if (zh) {
      if (VIEW.level !== 'universe' && TG.dist >= maxDist() * 0.996) {
        var names = { planet: '항성계로', system: '은하로', galaxy: '우주로' };
        var pct = Math.min(100, ZOOM.push / ZOOM.need * 100);
        zh.innerHTML = '<div class="zt"><i style="width:' + pct.toFixed(0) + '%"></i></div><span>' + (pct >= 99 ? '다시 축소하면 ' : '계속 축소하면 ') + names[VIEW.level] + ' 물러납니다</span>';
        zh.classList.add('on');
      } else zh.classList.remove('on');
    }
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
      if (VIEW.level === 'system') {
        var sref = SIM.systemRef(st, VIEW.sid);
        parts.push('<span class="sep">›</span>');
        parts.push('<b>' + (sref ? sref.sys.name : '') + '</b>');
      } else if (VIEW.level === 'planet') {
        var sref2 = SIM.systemRef(st, VIEW.sid);
        parts.push('<span class="sep">›</span>');
        parts.push('<span class="crumb" data-lv="system">' + (sref2 ? sref2.sys.name : '항성계') + '</span>');
        parts.push('<span class="sep">›</span>');
        var ref = SIM.planetRef(st, VIEW.pid);
        parts.push('<b>' + (ref ? ref.p.name : '') + '</b>');
      }
    }
    c.innerHTML = parts.join(' ');
    $$('.crumb', c).forEach(function (el) {
      el.addEventListener('click', function () {
        var lv = el.getAttribute('data-lv');
        if (lv === 'universe') enterUniverse();
        else if (lv === 'galaxy') enterGalaxy(VIEW.gid);
        else if (lv === 'system') enterSystem(VIEW.sid);
      });
    });
  }

  function updatePlabel() {
    var el = $('#plabel');
    var nav = $('#pnbtn');
    if (VIEW.level === 'system') {
      var sref = SIM.systemRef(st, VIEW.sid);
      if (!sref) { el.classList.add('hide'); return; }
      el.classList.remove('hide');
      $('#pname').textContent = sref.sys.name;
      $('#psub').textContent = (sref.sys.sol ? '우리 태양계 · ' : '항성계 · ') + '행성 ' + sref.sys.planets.length + '개';
      $('#pgoal').textContent = '행성을 누르면 착륙 · 더 축소하면 은하로';
      if (nav) nav.classList.add('hide');
      var vbS = $('#pviewbtn'), gbS = $('#pgodbtn');
      if (vbS) vbS.classList.add('hide');
      if (gbS) gbS.classList.add('hide');
      return;
    }
    if (VIEW.level !== 'planet' || !VIEW.pid) { el.classList.add('hide'); return; }
    var ref = SIM.planetRef(st, VIEW.pid);
    if (!ref) { el.classList.add('hide'); return; }
    var p = ref.p;
    if (VIEW.dist < 1.65) { el.classList.add('hide'); return; }
    el.classList.remove('hide');
    $('#pname').textContent = p.name;
    var t = DATA.TYPE_BY_ID[p.typeId];
    $('#psub').textContent = (p.earth ? '지구 · ' : '') + (t ? t.name : '') + ' · ' + p.temp + ' · 지형 ' + Math.round(p.hab * 100) + '%';
    var cur = st._curObj;
    $('#pgoal').textContent = cur ? '목표 · ' + cur.text : '';
    if (nav) {
      var alive = 0;
      p.civs.forEach(function (cid) { var cc = SIM.civ(st, cid); if (cc && cc.alive) alive++; });
      if (alive) {
        nav.textContent = '🏳️ 국가 ' + alive + '개 · 영토 보기';
        nav.classList.remove('hide');
      } else nav.classList.add('hide');
      var vb = $('#pviewbtn'), gb = $('#pgodbtn');
      if (vb) vb.classList.toggle('hide', !alive);
      if (gb) gb.classList.toggle('hide', !alive);
    }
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
    if (isPossessOn()) { warn('빙의 중에는 신의 권능을 쓸 수 없습니다 — 신으로 돌아가세요'); return; }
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

    window.addEventListener('keyup', function (e) {
      var k = (e.key || '').toLowerCase();
      keys[k] = false;
    });
    window.addEventListener('blur', function () { keys = {}; });
    window.addEventListener('resize', function () { if (isLifeMode() && st && st.avatar) updateGodHud(); });

    var gb = $('#pgodbtn'); if (gb) gb.addEventListener('click', function () { enterGodMode(); });
    var vb = $('#pviewbtn'); if (vb) vb.addEventListener('click', function () { lookAtPeople(); });
    var gback = $('#ghBack'); if (gback) gback.addEventListener('click', function () { exitGodMode(); });
    var gfly = $('#ghFly'); if (gfly) gfly.addEventListener('click', function () { toggleFly(); });
    var gshock = $('#ghShock'); if (gshock) gshock.addEventListener('click', function () { doShockwave(); });
    $$('.gsz').forEach(function (b) {
      b.addEventListener('click', function () { setAvatarSize(parseInt(b.getAttribute('data-size'), 10) || 1); });
    });
    $$('.gb[data-p]').forEach(function (b) {
      b.addEventListener('click', function () { quickPower(b.getAttribute('data-p')); });
    });
    var pret = $('#phReturn'); if (pret) pret.addEventListener('click', function () { exitPossess(); });
    $$('.pb[data-act]').forEach(function (b) {
      b.addEventListener('click', function () { doPossAct(b.getAttribute('data-act')); });
    });
    var pcx = $('#pcX'); if (pcx) pcx.addEventListener('click', function () { selectedPerson = 0; hidePersonCard(); });
    var pclive = $('#pcLive'); if (pclive) pclive.onclick = function () { var p = currentPlanet(); var per = p ? LIFE.personById(p, selectedPerson) : null; if (per) enterPossess(per); };

    $$('.sp').forEach(function (b) {
      b.addEventListener('click', function () { setSpeed(parseInt(b.getAttribute('data-sp'), 10)); });
    });
    $('#zIn').addEventListener('click', function () { applyZoom(0.926); });
    $('#zOut').addEventListener('click', function () { applyZoom(1.08); });
    var pn = $('#pnbtn');
    if (pn) pn.addEventListener('click', function () { openSheet('nation'); });
    $('#tCiv').addEventListener('click', function () { openSheet('civ'); });
    $('#tNation').addEventListener('click', function () { openSheet('nation'); });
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
      var ek = (e.key || '').toLowerCase();
      if (isLifeMode() && (ek === 'w' || ek === 'a' || ek === 's' || ek === 'd' || ek === 'arrowup' || ek === 'arrowdown' || ek === 'arrowleft' || ek === 'arrowright')) {
        keys[ek] = true;
        e.preventDefault();
        return;
      }
      if (ek === 'f' && isAvatarOn()) { toggleFly(); return; }
      if (ek === 'j' && isAvatarOn()) { doShockwave(); return; }
      if (e.key === 'Escape') {
        if (isPossessOn()) { exitPossess(); return; }
        if (isAvatarOn()) { exitGodMode(); return; }
        if ($('#sheet').classList.contains('open')) closeSheet();
        else if (VIEW.level === 'planet') enterSystem(VIEW.sid);
        else if (VIEW.level === 'system') enterGalaxy(VIEW.gid);
        else if (VIEW.level === 'galaxy') enterUniverse();
        return;
      }
      if (e.key === ' ') { e.preventDefault(); setSpeed(st.paused ? st.speed || 2 : 0); return; }
      if (e.key === '+' || e.key === '=') { applyZoom(0.926); return; }
      if (e.key === '-' || e.key === '_') { applyZoom(1.08); return; }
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

  /* ---------- 줌: 감도를 낮추고, 한계를 넘겨 계속 축소하면 상위 단계로 부드럽게 ---------- */
  var ZOOM = { push: 0, lock: 0, need: 0.55, decay: 0.12 };
  function applyZoom(f) {
    if (!(f > 0)) return;
    var mx = maxDist(), mn = minDist();
    var raw = TG.dist * f;
    if (f > 1) {
      if (raw > mx) {
        if (isLifeMode()) { TG.dist = mx; return; }
        var over = Math.log(raw / mx);
        TG.dist = mx;
        ZOOM.push += over;
        if (ZOOM.push >= ZOOM.need && U.now() > ZOOM.lock) zoomOutLevel();
      } else {
        TG.dist = U.clamp(raw, mn, mx);
      }
    } else {
      TG.dist = U.clamp(raw, mn, mx);
      ZOOM.push = 0;
    }
  }
  function zoom(f) { applyZoom(f); }
  function zoomOutLevel() {
    var now = U.now();
    if (now < ZOOM.lock) return;
    if (isLifeMode()) return;
    ZOOM.lock = now + 1200;
    ZOOM.push = 0;
    if (VIEW.level === 'planet') {
      toast('항성계로 물러닑니다');
      U.audio.play('warp');
      enterSystem(VIEW.sid, false, true);
    } else if (VIEW.level === 'system') {
      toast('은하로 물러닑니다');
      U.audio.play('warp');
      enterGalaxy(VIEW.gid, false, true);
    } else if (VIEW.level === 'galaxy') {
      toast('은하 바깥 · 우주로 물러닑니다');
      U.audio.play('warp');
      enterUniverse(false, true);
    }
  }
  function minDistFor(level) {
    if (level === 'planet') return isLifeMode() ? 1.05 : Math.max(1.30, planetDist() * 0.26);
    if (level === 'system') return fitDist(curSysR()) * 0.14;
    if (level === 'galaxy') return fitDist(3.4) * 0.20;
    return fitDist(13.0) * 0.42;
  }
  function maxDistFor(level) {
    if (level === 'planet') return isLifeMode() ? planetDist() * 1.05 : planetDist() * 2.45;
    if (level === 'system') return fitDist(curSysR()) * 2.3;
    if (level === 'galaxy') return fitDist(3.4) * 2.3;
    return fitDist(13.0) * 1.9;
  }
  function minDist() { return minDistFor(VIEW.level); }
  function maxDist() { return maxDistFor(VIEW.level); }

  function pos(e) {
    var r = canvas().getBoundingClientRect();
    return { x: e.clientX - r.left, y: e.clientY - r.top };
  }

  function onDown(e) {
    try { canvas().setPointerCapture(e.pointerId); } catch (err) { }
    if (isLifeMode() && e.pointerType === 'touch' && e.clientX < window.innerWidth * 0.5 && JOY.id === null) {
      JOY.id = e.pointerId; JOY.bx = e.clientX; JOY.by = e.clientY; JOY.kx = 0; JOY.ky = 0;
      var je = $('#joy');
      if (je) {
        je.style.left = (JOY.bx - 56) + 'px'; je.style.top = (JOY.by - 56) + 'px';
        je.classList.remove('hide');
        var jk = $('#joyK'); if (jk) jk.style.transform = 'translate(0px,0px)';
      }
      return;
    }
    ptrs[e.pointerId] = pos(e);
    var n = Object.keys(ptrs).length;
    if (n === 1) {
      dragging = true; moved = 0; downX = e.clientX; downY = e.clientY; downT = U.now();
      if (VIEW.level === 'planet' && isBrush(STOP.power) && !isPossessOn()) paintAt(pos(e));
    } else if (n === 2) {
      dragging = false;
      var k = Object.keys(ptrs);
      pinchD = dist2(ptrs[k[0]], ptrs[k[1]]);
    }
  }

  function dist2(a, b) { return Math.hypot(a.x - b.x, a.y - b.y); }

  function onMove(e) {
    if (JOY.id === e.pointerId) {
      var jdx = e.clientX - JOY.bx, jdy = e.clientY - JOY.by;
      var jm = Math.hypot(jdx, jdy), jr = 44;
      if (jm > jr) { jdx = jdx / jm * jr; jdy = jdy / jm * jr; }
      JOY.kx = jdx / jr; JOY.ky = -jdy / jr;
      var jk = $('#joyK'); if (jk) jk.style.transform = 'translate(' + jdx.toFixed(1) + 'px,' + jdy.toFixed(1) + 'px)';
      return;
    }
    if (!ptrs[e.pointerId]) return;
    var prev = ptrs[e.pointerId];
    var p = pos(e);
    ptrs[e.pointerId] = p;
    var n = Object.keys(ptrs).length;
    if (n >= 2) {
      var k = Object.keys(ptrs);
      var d = dist2(ptrs[k[0]], ptrs[k[1]]);
      if (pinchD > 0) {
        var ratio = pinchD / Math.max(1, d);
        // 핀치 비율을 완만하게(0.45제곱) 반영해 살짝 벌려도 축소가 서서히
        applyZoom(Math.pow(ratio, 0.45));
      }
      pinchD = d;
      return;
    }
    if (!dragging) return;
    var dx = p.x - prev.x, dy = p.y - prev.y;
    moved += Math.abs(dx) + Math.abs(dy);
    if (VIEW.level === 'planet') {
      if (isLifeMode()) {
        TG.spin += dx * 0.0038;
        TG.pitch = U.clamp(TG.pitch + dy * 0.0026, -1.18, 1.18);
        if (moved > 3) LOOK.until = U.now() + 3500;
      } else {
        // 표면이 손가락을 그대로 따라오도록: 확대 배율에 맞춰 회전량을 조절
        var fpx = ((R.h || window.innerHeight) / 2) / Math.tan(FOV / 2);
        var zk = U.clamp((TG.dist - 1) / fpx, 0.0004, 0.012);
        TG.spin += dx * zk;
        TG.pitch = U.clamp(TG.pitch + dy * zk * 0.92, -1.15, 1.15);
      }
      if (isBrush(STOP.power) && moved > 2 && !isPossessOn()) paintAt(p);
    } else {
      TG.yaw -= dx * 0.0055;
      TG.pitch = U.clamp(TG.pitch + dy * 0.0042, -1.25, 1.25);
    }
  }

  function onUp(e) {
    if (JOY.id === e.pointerId) {
      JOY.id = null; JOY.kx = 0; JOY.ky = 0;
      var je = $('#joy'); if (je) je.classList.add('hide');
      return;
    }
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
    var f = Math.exp(U.clamp(e.deltaY, -120, 120) * 0.00060);
    applyZoom(f);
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
      else if (t && t.kind === 'civ') { focusCiv(t.id); }
      return;
    }
    if (VIEW.level === 'galaxy') {
      var t2 = pickAt(x, y);
      if (!t2) return;
      if (t2.kind === 'planet') { enterPlanet(t2.id); }
      else if (t2.kind === 'system') { enterSystem(t2.id); }
      else if (t2.kind === 'civ') { focusCiv(t2.id); }
      return;
    }
    if (VIEW.level === 'system') {
      var t3 = pickAt(x, y);
      if (!t3) return;
      if (t3.kind === 'planet') { enterPlanet(t3.id); }
      else if (t3.kind === 'civ') { focusCiv(t3.id); }
      return;
    }
    if (VIEW.level === 'planet') {
      var pk0 = pickAt(x, y);
      if (isPossessOn()) {
        if (pk0 && pk0.kind === 'person') selectPerson(pk0.id);
        return;
      }
      if (STOP.power === 'observe' && pk0 && pk0.kind === 'person') {
        selectPerson(pk0.id);
        return;
      }
      var ll = pickLL(x, y);
      if (!ll) return;
      if (STOP.power === 'observe') {
        var ref2 = SIM.planetRef(st, VIEW.pid);
        var c = SIM.nearestCiv(st, ref2.p, ll.lat, ll.lon);
        if (c) {
          selectedCiv = c.id;
          if (g.GL3D) g.GL3D.selCiv = c.id;
          toast(SPEC_ICON(c.species) + ' ' + c.name + ' · ' + DATA.STAGES[c.stage].name + ' · ' + U.fmtPop(c.pop));
          openSheet('nation');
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
    if (g.LIFE) LIFE.onPower(st, ref.p, id, lat, lon, res);
    if (isAvatarOn() && (id === 'meteor' || id === 'lightning' || id === 'quake' || id === 'volcano' || id === 'blackhole')) shake(9, 0.4);
    SIM.markPower(st, id);
    if (res.msg && !brush && !res.silent) toast(res.msg, true);
    if (!brush) {
      if (id === 'civ') { U.audio.play('create'); refreshSheet(); }
      else if (id === 'meteor' || id === 'blackhole') U.audio.play('meteor');
      else if (id === 'volcano' || id === 'quake') U.audio.play('boom');
      else if (id === 'lightning') U.audio.play('lightning');
      else if (id === 'bless') U.audio.play('bless');
      else if (id === 'plague' || id === 'beast') U.audio.play('dark');
      else if (id === 'conquer') U.audio.play('war');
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
      { id: 'civ', name: '문명' }, { id: 'nation', name: '국가' }, { id: 'gal', name: '은하' }, { id: 'plan', name: '행성' },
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
    else if (sheetTab === 'nation') { title.textContent = '국가 · 영토'; renderNations(body); }
    else if (sheetTab === 'gal') { title.textContent = '은하 지도'; renderGals(body); }
    else if (sheetTab === 'plan') { title.textContent = '행성 정보'; renderPlanet(body); }
    else if (sheetTab === 'log') { title.textContent = st.godName ? st.godName + '의 연대기' : '연대기'; renderLog(body); }
    else { title.textContent = '신의 안내'; renderHelp(body); }
  }

  /* ---------- 문명·사람으로 바로 이동 (포커스) ---------- */
  function followLatLon(lat, lon) {
    TG.yaw = 0;
    TG.pitch = U.clamp(lat, -1.18, 1.18);
    var target = -Math.PI / 2 - lon;
    while (target - CAM.spin > Math.PI) target -= U.TAU;
    while (target - CAM.spin < -Math.PI) target += U.TAU;
    TG.spin = target;
  }

  function focusCiv(id, opt) {
    var c = SIM.civ(st, id);
    if (!c || !c.alive) { warn('사라진 문명입니다'); return; }
    var ref = SIM.planetRef(st, c.planetId);
    if (!ref) return;
    opt = opt || {};
    var same = VIEW.level === 'planet' && VIEW.pid === c.planetId;
    if (!same) {
      enterPlanet(c.planetId, opt.instant);
    } else if (isLifeMode()) {
      endLifeModes();
      TG.dist = planetDist();
    }
    selectedCiv = id; selectedPerson = 0;
    if (g.GL3D) g.GL3D.selCiv = id;
    hidePersonCard();
    followLatLon(c.homeLat, c.homeLon);
    var targetDist = planetDist() * 0.56;
    TG.dist = U.clamp(Math.min(same && !isLifeMode() ? TG.dist : targetDist, targetDist), minDist(), maxDist());
    if (opt.instant) CAM.dist = TG.dist;
    LOOK.until = 0;
    toast((c.earthNation ? '🏳️ ' : '🪐 ') + c.name + ' · ' + ref.p.name + (ref.gal.id !== galOrSelf(ref.gal) ? ' (' + ref.gal.name + ')' : '') + '으로 이동');
    U.audio.play('tap');
    if (opt.openPanel !== false) openSheet('nation');
    refreshSheet();
  }
  function galOrSelf(gal) {
    // 지금 보고 있는 가장 가까운 하위 계층의 은하 (토스트에 다른 은하 이름을 붙이기 위함)
    if (VIEW.level === 'planet' || VIEW.level === 'system' || VIEW.level === 'galaxy') return SIM.galaxy(st, VIEW.gid) || gal;
    return gal;
  }

  function selectCiv(id) { focusCiv(id); }

  function focusPerson(personId, planetId, opt) {
    opt = opt || {};
    var ref = SIM.planetRef(st, planetId);
    if (!ref) return;
    if (!(VIEW.level === 'planet' && VIEW.pid === planetId)) {
      enterPlanet(planetId, opt.instant !== false);
    } else if (isLifeMode()) {
      endLifeModes();
      TG.dist = planetDist();
    }
    var p = ref.p;
    LIFE.ensurePlanet(st, p);
    var per = LIFE.personById(p, personId);
    if (!per) return;
    selectedCiv = per.civId; selectedPerson = personId;
    if (g.GL3D) g.GL3D.selCiv = per.civId;
    followLatLon(per.lat, per.lon);
    TG.dist = U.clamp(1.34, minDist(), maxDist());
    CAM.dist = Math.min(CAM.dist, TG.dist);
    LOOK.until = 0;
    showPersonCard(per);
    refreshSheet();
  }

  function selectPerson(id) {
    var p = currentPlanet(); if (!p) return;
    var per = LIFE.personById(p, id);
    if (!per) return;
    selectedPerson = id;
    showPersonCard(per);
    U.audio.play('tap');
  }
  function hidePersonCard() { var c = $('#personCard'); if (c) c.classList.add('hide'); }

  function showPersonCard(per) {
    var p = currentPlanet(); if (!p) return;
    var card = $('#personCard'); if (!card) return;
    var civ = SIM.civ(st, per.civId);
    var sp = DATA.SPECIES_BY_ID[per.species] || DATA.SPECIES[0];
    var jb = LIFE.JOBS[per.job] || { name: per.job, icon: '🧑' };
    $('#pcDot').style.background = (civ && civ.color) || '#8fd8ff';
    $('#pcDot').style.color = (civ && civ.color) || '#8fd8ff';
    $('#pcName').textContent = per.name;
    $('#pcTitle').textContent = per.isLeader ? ('👑 ' + per.title) : (jb.icon + ' ' + jb.name);
    $('#pcSub').textContent = sp.icon + ' ' + sp.name + ' · ' + ((civ && civ.name) || '무소속') + ' · ' + per.age + '세';
    $('#pcStats').innerHTML =
      '<div class="pc-bar"><span>체력</span><i><b style="width:' + Math.round(per.hp / per.hpMax * 100) + '%"></b></i></div>' +
      '<div class="pc-bar"><span>기분</span><i><b class="blue" style="width:' + Math.round(per.mood) + '%"></b></i></div>' +
      '<div class="pc-bar"><span>신앙</span><i><b class="g2" style="width:' + Math.round(per.faith) + '%"></b></i></div>' +
      '<div class="pc-bar"><span>공포</span><i><b class="red" style="width:' + Math.round(per.fear) + '%"></b></i></div>' +
      '<div class="pc-bar"><span>분노</span><i><b class="orange" style="width:' + Math.round(per.anger) + '%"></b></i></div>' +
      '<div class="pc-line">' + LIFE.traitText(per) + ' · 💰 ' + Math.round(per.money).toLocaleString() + '닢</div>' +
      (per.mem.length ? '<div class="pc-line dim">기억: ' + escHtml(LIFE.memTexts(per).join(' / ')) + '</div>' : '') +
      (per.sawGod ? '<div class="pc-tag">✨ 신을 직접 목격함</div>' : '');
    card.classList.remove('hide');
  }

  /* ---------- 신 강림 · 빙의 ---------- */
  function hideJoy() {
    JOY.id = null; JOY.kx = 0; JOY.ky = 0;
    var je = $('#joy'); if (je) je.classList.add('hide');
  }
  function endLifeModes() {
    var p = currentPlanet();
    if (st.possess && st.possess.on) { try { LIFE.stopPossess(st, p); } catch (e) { } st.possess = null; }
    if (st.avatar && st.avatar.on) { try { LIFE.stopAvatar(st); } catch (e) { } }
    st.avatar = null;
    document.body.classList.remove('mode-god', 'mode-possess');
    var gh = $('#godHud'), ph = $('#possHud');
    if (gh) gh.classList.add('hide');
    if (ph) ph.classList.add('hide');
    hideJoy();
    keys = {};
  }

  function baseDistForSize(n) { return 1 + 0.24 * Math.pow(Math.max(1, n), 0.62); }

  function enterGodMode() {
    var p = currentPlanet();
    if (!p) { warn('행성에 착륙한 뒤 신 강림을 쓰세요'); return; }
    var anyCiv = p.civs.some(function (cid) { var c = SIM.civ(st, cid); return c && c.alive; });
    if (!anyCiv) { warn('이 행성에는 아직 주민이 없습니다 — 문명을 먼저 만들어 보세요'); return; }
    if (isPossessOn()) exitPossess();
    LIFE.ensurePlanet(st, p);
    var lat = null, lon = null;
    if (selectedPerson) { var sp0 = LIFE.personById(p, selectedPerson); if (sp0) { lat = sp0.lat; lon = sp0.lon; } }
    if (lat === null && selectedCiv) { var sc = SIM.civ(st, selectedCiv); if (sc && sc.alive && sc.planetId === p.id) { lat = sc.homeLat; lon = sc.homeLon; } }
    if (lat === null) {
      var top = null;
      for (var i = 0; i < p.civs.length; i++) { var c = SIM.civ(st, p.civs[i]); if (c && c.alive && (!top || c.pop > top.pop)) top = c; }
      lat = top ? top.homeLat : 0; lon = top ? top.homeLon : 0;
    }
    if (LIFE.countNear(p, lat, lon, 0.08) < 7) LIFE.spawnNear(st, p, lat, lon, 9);
    LIFE.startAvatar(st, p, lat, lon);
    SIM.addEffect(st, { type: 'descend', planetId: p.id, lat: lat, lon: lon, dur: 3.6, color: '#ffe6a0' });
    flash(); U.audio.play('bless');
    selectedPerson = 0; hidePersonCard(); closeSheet();
    setPower('observe');
    document.body.classList.remove('mode-possess');
    document.body.classList.add('mode-god');
    var gh = $('#godHud'); if (gh) gh.classList.remove('hide');
    updateGodHud();
    followLatLon(lat, lon);
    TG.dist = 1.24;
    LOOK.until = 0;
    toast('✨ 신의 모습이 드러났습니다 — 모두가 당신이 신임을 알아봅니다');
  }

  function exitGodMode() {
    if (!isAvatarOn()) return;
    var p = currentPlanet();
    var av = st.avatar;
    if (p) SIM.addEffect(st, { type: 'ring', planetId: p.id, lat: av.lat, lon: av.lon, dur: 1.6, color: '#ffe6a0' });
    LIFE.stopAvatar(st);
    st.avatar = null;
    document.body.classList.remove('mode-god');
    var gh = $('#godHud'); if (gh) gh.classList.add('hide');
    hideJoy(); keys = {};
    TG.dist = planetDist();
    TG.pitch = U.clamp(av.lat, -0.6, 0.6);
    LOOK.until = 0;
    toast('🌌 우주로 복귀 — 신의 시점으로 돌아왔습니다');
    U.audio.play('warp');
  }

  function toggleFly() {
    var av = st.avatar; if (!av || !av.on) return;
    av.flying = !av.flying;
    TG.dist = av.flying ? Math.max(TG.dist, baseDistForSize(av.size || 1) + 0.14) : U.clamp(baseDistForSize(av.size || 1), minDist(), maxDist());
    updateGodHud();
    toast(av.flying ? '✈ 비행 — 하늘로 떠올라 빠르게 납니다 (F)' : '🛬 착지 — 땅에 내려섰습니다 (F)');
    U.audio.play('tap');
  }

  function setAvatarSize(n) {
    var av = st.avatar; if (!av || !av.on) return;
    var p = currentPlanet();
    av.size = n;
    TG.dist = U.clamp(baseDistForSize(n), minDist(), maxDist());
    if (n >= 3 && p) {
      SIM.addEffect(st, { type: 'ring', planetId: p.id, lat: av.lat, lon: av.lon, dur: 1.4, color: '#ffe6a0' });
      shake(5 + Math.min(16, n), 0.35);
      U.audio.play('boom');
    }
    updateGodHud();
    toast(n === 1 ? '✨ 신 · ×1 — 사람 크기' : (n <= 4 ? '🗿 거인 ×' + n + ' — 걸을 때마다 대지가 흔들립니다' : '🌋 초거대 ×' + n + ' — 발밑의 도시가 짓밟힙니다'));
  }

  function quickPower(id) {
    var p = currentPlanet(); var av = st.avatar;
    if (!p || !av || !av.on) return;
    applyPower(id, av.lat, av.lon, false);
    updateGodHud();
  }

  function doShockwave() {
    var p = currentPlanet(); if (!p || !isAvatarOn()) return;
    var res = LIFE.shockwave(st, p);
    if (res.ok) {
      toast(res.msg, true);
      U.audio.play('meteor');
      shake(10 + Math.min(18, (st.avatar.size || 1) * 1.6), 0.55);
      refreshSheet(); updateGodHud();
    } else if (res.msg) warn(res.msg);
  }

  function lookAtPeople() {
    var p = currentPlanet(); if (!p) return;
    var c = selectedCiv ? SIM.civ(st, selectedCiv) : null;
    if (!c || !c.alive || c.planetId !== p.id) {
      c = null;
      for (var i = 0; i < p.civs.length; i++) { var cc = SIM.civ(st, p.civs[i]); if (cc && cc.alive && (!c || cc.pop > c.pop)) c = cc; }
    }
    if (!c) { warn('이 행성에는 주민이 없습니다'); return; }
    LIFE.ensurePlanet(st, p);
    if (LIFE.countNear(p, c.homeLat, c.homeLon, 0.07) < 7) LIFE.spawnNear(st, p, c.homeLat, c.homeLon, 8);
    selectedCiv = c.id; selectedPerson = 0;
    if (g.GL3D) g.GL3D.selCiv = c.id;
    hidePersonCard();
    followLatLon(c.homeLat, c.homeLon);
    TG.dist = U.clamp(1.46, minDist(), maxDist());
    LOOK.until = 0;
    closeSheet();
    toast('🔍 ' + c.name + ' 수도 — 주민을 눌러 보세요 · ✨ 신 강림도 가능');
    U.audio.play('tap');
  }

  function enterPossess(per) {
    var p = currentPlanet(); if (!p || !per) return;
    LIFE.startPossess(st, p, per);
    selectedPerson = per.id;
    hidePersonCard(); closeSheet();
    setPower('observe');
    document.body.classList.remove('mode-god');
    document.body.classList.add('mode-possess');
    var gh = $('#godHud'); if (gh) gh.classList.add('hide');
    var ph = $('#possHud'); if (ph) ph.classList.remove('hide');
    updatePossHud(true);
    followLatLon(per.lat, per.lon);
    TG.dist = 1.2;
    LOOK.until = 0;
    U.audio.play('tap');
    toast('✨ ' + LIFE.personLabel(per) + ' — 이제 ' + per.name + '(으)로 살아갑니다');
    if (msgTimer) clearTimeout(msgTimer);
    setMsg('💬 WASD/방향키·왼쪽 터치로 걷고, 오른쪽 드래그로 둘러보세요. 아래 버튼으로 행동하세요.');
  }

  function exitPossess() {
    if (!st.possess || !st.possess.on) return;
    var p = currentPlanet();
    var info = LIFE.stopPossess(st, p);
    selectedPerson = 0;
    document.body.classList.remove('mode-possess');
    var ph = $('#possHud'); if (ph) ph.classList.add('hide');
    hideJoy(); keys = {};
    var per = p && info ? LIFE.personById(p, info.personId) : null;
    if (info && info.fromGod && p && per) {
      var lat = per.lat, lon = per.lon;
      LIFE.startAvatar(st, p, lat, lon);
      SIM.addEffect(st, { type: 'descend', planetId: p.id, lat: lat, lon: lon, dur: 3.2, color: '#ffe6a0' });
      flash(); U.audio.play('bless');
      document.body.classList.add('mode-god');
      var gh = $('#godHud'); if (gh) gh.classList.remove('hide');
      selectedCiv = per.civId;
      updateGodHud();
      followLatLon(lat, lon);
      TG.dist = 1.24;
      LOOK.until = 0;
      toast('✨ 신의 모습으로 돌아왔습니다');
    } else {
      TG.dist = planetDist();
      TG.pitch = U.clamp(TG.pitch, -0.6, 0.6);
      LOOK.until = 0;
      toast('🌌 신으로 돌아왔습니다');
    }
    hidePersonCard();
    refreshSheet();
  }

  function setMsg(text) {
    var el = $('#phMsg'); if (!el) return;
    el.textContent = text || '';
    el.classList.toggle('on', !!text);
    if (msgTimer) clearTimeout(msgTimer);
    if (text) msgTimer = setTimeout(function () { el.classList.remove('on'); }, 7000);
  }

  function updateGodHud() {
    if (!st || !st.avatar || !st.avatar.on) return;
    var av = st.avatar, p = currentPlanet();
    var sub = $('#ghSub');
    if (sub) {
      var civ = p ? LIFE.nearestCivByPlace(st, p, av.lat, av.lon) : null;
      sub.textContent = (p ? p.name : '') + (civ ? ' · ' + civ.name : '') + ' · 크기 ×' + (av.size || 1) + (av.flying ? ' · 비행' : '');
    }
    var fb = $('#ghFly'); if (fb) fb.classList.toggle('on', !!av.flying);
    $$('.gsz').forEach(function (b) { b.classList.toggle('on', parseInt(b.getAttribute('data-size'), 10) === (av.size || 1)); });
  }

  function updatePossHud(force) {
    if (!st || !st.possess || !st.possess.on) return;
    var p = currentPlanet(); if (!p) return;
    var per = LIFE.personById(p, st.possess.personId); if (!per) return;
    var civ = SIM.civ(st, per.civId);
    var set = function (sel, val) { var e = $(sel); if (e) e.textContent = val; };
    set('#phAva', per.isLeader ? '👑' : ((LIFE.JOBS[per.job] || {}).icon || '🧑'));
    set('#phName', per.name + (per.isLeader ? ' ' + per.title : ''));
    set('#phJob', per.isLeader ? '지도자' : ((LIFE.JOBS[per.job] || {}).name || '주민'));
    var dot = $('#phCivDot'); if (dot) { dot.style.background = (civ && civ.color) || '#8fd8ff'; }
    set('#phCiv', (civ && civ.name) || '무소속');
    set('#phAct', per.mode === 'possess' && per.moveT !== undefined && per.moveT < 0.25 ? (per.isLeader ? '이동 중' : '걷는 중') : (per.isLeader ? '결단 대기' : '쉬는 중'));
    var hp = $('#phHp'); if (hp) hp.style.width = Math.max(0, Math.round(per.hp / per.hpMax * 100)) + '%';
    var md = $('#phMood'); if (md) md.style.width = Math.round(per.mood) + '%';
    set('#phMoney', Math.round(per.money).toLocaleString());
    $$('.ph-leader').forEach(function (b) { b.classList.toggle('hide', !per.isLeader); });
    $$('.ph-civ').forEach(function (b) { b.classList.toggle('hide', !!per.isLeader); });
  }

  function doPossAct(act) {
    var p = currentPlanet(); if (!p || !isPossessOn()) return;
    var per = LIFE.personById(p, st.possess.personId); if (!per) return;
    if (per.actUntil && U.now() < per.actUntil) { setMsg('아직 숨을 고르는 중입니다…'); return; }
    var res;
    if (act === 'talk') res = LIFE.talk(st, p, per);
    else if (act === 'work') res = LIFE.work(st, p, per);
    else if (act === 'rest') res = LIFE.rest(st, p, per);
    else if (act === 'fight') res = LIFE.fight(st, p, per);
    else res = LIFE.leaderAction(st, p, per, act);
    per.actCd = 0.65; per.actUntil = U.now() + 480;
    if (res.msg) setMsg(res.msg);
    if (res.ok) U.audio.play(act === 'war' || act === 'fight' ? 'war' : (act === 'speech' ? 'bless' : (act === 'rest' ? 'ok' : 'tap')));
    updatePossHud(true);
    refreshSheet();
  }

  /* ---------- 생명체 프레임 갱신 ---------- */
  function normLon(lon) { while (lon > Math.PI) lon -= U.TAU; while (lon < -Math.PI) lon += U.TAU; return lon; }
  function moveOnSphere(obj, inp, d) {
    obj.lat = U.clamp(obj.lat + inp.y * d, -1.42, 1.42);
    obj.lon = normLon(obj.lon + inp.x * d / Math.max(0.22, Math.cos(obj.lat)));
  }
  function readInput() {
    var ix = 0, iy = 0;
    if (keys.a || keys.arrowleft) ix -= 1;
    if (keys.d || keys.arrowright) ix += 1;
    if (keys.w || keys.arrowup) iy += 1;
    if (keys.s || keys.arrowdown) iy -= 1;
    if (JOY.id !== null) { ix += JOY.kx; iy += JOY.ky; }
    var m = Math.sqrt(ix * ix + iy * iy);
    if (m > 1) { ix /= m; iy /= m; m = 1; }
    return { x: ix, y: iy, m: m };
  }
  function updateLifeFrame(dts, now) {
    if (VIEW.level !== 'planet' || !VIEW.pid) return;
    var ref = SIM.planetRef(st, VIEW.pid);
    if (!ref) return;
    var p = ref.p;
    if (p._people && p._people.length) LIFE.update(st, p, dts, now);
    var av = isAvatarOn() && st.avatar.planetId === p.id ? st.avatar : null;
    var pos = isPossessOn() && st.possess.planetId === p.id ? LIFE.personById(p, st.possess.personId) : null;
    var inp = readInput();
    if (av) {
      av.t = (av.t || 0) + dts;
      if (inp.m > 0.05) {
        LOOK.until = 0;
        var sp = 0.105 * (av.flying ? 2.2 : 1) * (1 + Math.min(1.0, ((av.size || 1) - 1) * 0.07));
        moveOnSphere(av, inp, sp * dts);
        if ((av.size || 1) >= 3) {
          av.stepT = (av.stepT || 0) + dts;
          var stepInt = Math.max(0.30, 0.62 - ((av.size || 1) - 3) * 0.02);
          if (av.stepT >= stepInt) {
            av.stepT = 0;
            LIFE.stompStep(st, p);
            shake(4 + Math.min(16, (av.size || 1) * 1.3), 0.3);
            U.audio.play('boom');
          }
        }
      }
      if (LOOK.until < now) followLatLon(av.lat, av.lon);
    } else if (pos) {
      if (inp.m > 0.05) {
        LOOK.until = 0;
        moveOnSphere(pos, inp, 0.075 * dts);
        pos.moveT = 0;
      } else pos.moveT = (pos.moveT || 0) + dts;
      if (LOOK.until < now) followLatLon(pos.lat, pos.lon);
    }
  }
  function applyViewFx(dts) {
    // 시트(패널)가 열려 터치 화면을 가리면 행성 중심을 보이는 영역으로 옮긴다
    var off = 0;
    var sheetEl = $('#sheet');
    var pcEl = $('#personCard');
    if (VIEW.level === 'planet' && pcEl && !pcEl.classList.contains('hide') && window.innerWidth < 900) {
      var pr0 = pcEl.getBoundingClientRect();
      var t0 = isLifeMode() ? 64 : 74, b0 = Math.max(t0 + 140, pr0.top);
      off = Math.round((t0 + b0) / 2 - window.innerHeight / 2);
    } else if (VIEW.level === 'planet' && sheetEl && sheetEl.classList.contains('open') && window.innerWidth < 900) {
      var r = sheetEl.getBoundingClientRect();
      var top = 74, bot = Math.max(top + 150, r.top);
      off = Math.round((top + bot) / 2 - window.innerHeight / 2);
    }
    if (R && R.setOffsetY) R.setOffsetY(off);
    var cvs = canvas();
    if (!cvs) return;
    if (SHK.t > 0) {
      SHK.t -= (dts || 0.016);
      var k = Math.max(0, SHK.t / Math.max(0.01, SHK.total));
      var a = SHK.amp * k * k;
      cvs.style.transform = 'translate(' + ((Math.random() - 0.5) * 2 * a).toFixed(1) + 'px,' + ((Math.random() - 0.5) * 2 * a).toFixed(1) + 'px) scale(1.035)';
    } else if (cvs.style.transform) {
      cvs.style.transform = '';
    }
  }

  function barRow(label, val, cls) {
    return '<div class="pc-bar"><span>' + label + '</span><i><b class="' + (cls || '') + '" style="width:' + U.clamp(Math.round(val || 0), 0, 100) + '%"></b></i></div>';
  }
  function civDetailCard(st, p, c) {
    LIFE.syncCiv(c);
    var sp = DATA.SPECIES_BY_ID[c.species] || DATA.SPECIES[0];
    var ref = SIM.planetRef(st, c.planetId);
    var leader = LIFE.leaderOf(st, p, c);
    var d = document.createElement('div');
    d.className = 'civcard';
    var di = SIM.civDiplomacy(st, c);
    var stats = SIM.territoryStats(st, p);
    var mine = null;
    for (var i = 0; i < stats.length; i++) if (stats[i].civ.id === c.id) mine = stats[i];
    d.innerHTML =
      '<div class="cv-hd"><span class="dot" style="background:' + c.color + ';color:' + c.color + '"></span>' +
      '<b>' + c.name + '</b><span class="cv-sub">' + sp.icon + ' ' + sp.name + ' · ' + DATA.STAGES[c.stage].name + '</span>' +
      '<span class="dip ' + di.code + '">' + di.icon + ' ' + di.label + '</span></div>' +
      '<div class="cv-loc">' + (ref ? ref.gal.name + ' › ' + ref.sys.name + ' › ' + ref.p.name : '') + ' · ' + (c.earthNation ? '국가' : '문명') + '</div>' +
      '<div class="cv-grid">인구 <b>' + U.fmt(c.pop) + '</b> · 발전도 <b>' + Math.round(c.tech * 100) + '%</b> · 영토 <b>' + (mine ? mine.share.toFixed(1) : '0') + '%</b> · 번영도 <b>' + Math.round(c.prosperity) + '</b></div>' +
      barRow('신앙심', c.faith, 'g2') + barRow('공포도', c.fear, 'red') + barRow('분노', c.anger || 0, 'orange') +
      '<div class="cv-policy">정책: ' + ({ tax: '💰 세금', welfare: '💝 복지', balance: '⚖ 균형' }[c.policy] || '균형') + (leader ? ' · 👑 ' + leader.name + ' ' + leader.title : '') + '</div>' +
      (leader ? '<button class="cv-leader">👑 ' + leader.name + ' ' + leader.title + ' — 지도자 빙의</button>' : '');
    if (leader) {
      var btn = d.querySelector('.cv-leader');
      btn.addEventListener('click', function (e) { e.stopPropagation(); focusPerson(leader.id, p.id); });
    }
    return d;
  }

  function renderNations(box) {
    if (VIEW.level !== 'planet') {
      box.innerHTML = '<div class="empty">행성에 착륙하면 그 행성의 국가 목록과<br>영토 점유율이 나타납니다.</div>';
      if (st.earthId) {
        var b = document.createElement('button');
        b.className = 'go';
        b.textContent = '🌍 지구 국가들 보기';
        b.addEventListener('click', function () { goPlanet(st.earthId); sheetTab = 'nation'; refreshSheet(); });
        box.appendChild(b);
      }
      return;
    }
    var ref = SIM.planetRef(st, VIEW.pid);
    if (!ref) return;
    var p = ref.p;
    SIM.ensureTerritory(st, p);
    var stats = SIM.territoryStats(st, p);
    var claimed = SIM.territoryClaimed(p);
    var head = document.createElement('div');
    head.className = 'kv';
    head.innerHTML = '<span>' + (p.earth ? '🌍 ' : '') + p.name + ' · 국가 ' + stats.length + '개</span><b>육지 점유 ' + claimed.toFixed(1) + '%</b>';
    box.appendChild(head);
    if (!stats.length) {
      var emp = document.createElement('div');
      emp.className = 'empty';
      emp.innerHTML = '이 행성에는 아직 나라가 없습니다.<br>✨ 문명 창조로 첫 국가를 세워보세요.';
      box.appendChild(emp);
      return;
    }
    var maxCells = 1;
    stats.forEach(function (s) { if (s.cells > maxCells) maxCells = s.cells; });
    var selC = selectedCiv ? SIM.civ(st, selectedCiv) : null;
    if (selC && selC.alive && selC.planetId === p.id) box.appendChild(civDetailCard(st, p, selC));
    stats.forEach(function (s) {
      var c = s.civ;
      var dip = SIM.civDiplomacy(st, c);
      var leader = LIFE.leaderOf(st, p, c);
      var row = document.createElement('div');
      row.className = 'nrow' + (selectedCiv === c.id ? ' sel' : '');
      var wnames = dip.wars.map(function (x) { return x.name; }).join(', ');
      var anames = dip.allies.map(function (x) { return x.name; }).join(', ');
      row.innerHTML =
        '<div class="n1"><span class="dot" style="background:' + c.color + ';color:' + c.color + '"></span>' +
        '<span class="nm">' + c.name + '</span>' +
        '<span class="dip ' + dip.code + '">' + dip.icon + ' ' + dip.label + '</span>' +
        '<span class="pct">' + s.share.toFixed(1) + '%</span></div>' +
        '<div class="nbar"><i style="width:' + Math.max(2, s.cells / maxCells * 100) + '%;background:' + c.color + '"></i></div>' +
        '<div class="n2">' + SPEC_ICON(c.species) + ' ' + DATA.STAGES[c.stage].name + ' · ' + U.fmt(c.pop) + '명 · 영토 ' + s.cells + '칸' +
        (wnames ? ' · <b style="color:#ff9a7a">⚔ ' + wnames + '</b>' : '') +
        (anames ? ' · <b style="color:#8ef2c8">🤝 ' + anames + '</b>' : '') + '</div>';
      row.addEventListener('click', function () { selectCiv(c.id); });
      if (leader) {
        var lbt = document.createElement('button');
        lbt.className = 'leadbtn';
        lbt.textContent = '👑 ' + leader.name + ' ' + leader.title + ' · 지도자 빙의';
        lbt.addEventListener('click', function (e) { e.stopPropagation(); focusPerson(leader.id, p.id); });
        row.appendChild(lbt);
      }
      box.appendChild(row);
    });
    var tip = document.createElement('div');
    tip.className = 'ntip';
    tip.textContent = '국가를 누르면 그 나라 수도로 행성이 돌아갑니다. 시간이 흐르면 전쟁·개척으로 국경이 변합니다.';
    box.appendChild(tip);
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
        focusCiv(c.id);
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
      var topCiv = null;
      gal.systems.forEach(function (sy) { sy.planets.forEach(function (pp) { pp.civs.forEach(function (cid) { var cc = SIM.civ(st, cid); if (cc && cc.alive && (!topCiv || cc.pop > topCiv.pop)) topCiv = cc; }); }); });
      d.innerHTML = '<div class="l1"><span class="gname">' + gal.name + '</span><span class="gtype">' + gal.typeName + '</span></div>' +
        '<div class="gdesc">' + gal.desc + '</div>' +
        '<div class="gdesc" style="color:#8fa0c0">항성계 ' + gal.systems.length + ' · 행성 ' + planetCount + ' · 문명 ' + civCount + (st.visited[gal.id] ? ' · 탐험함' : '') + '</div>' +
        (topCiv ? '<div class="gdesc" style="color:#ffe6a8">👑 대표 문명: <span class="logciv" data-civ="' + topCiv.id + '">' + topCiv.name + '</span> — 클릭해 바로 이동</div>' : '');
      d.addEventListener('click', function () { enterGalaxy(gal.id); closeSheet(); });
      var lk = d.querySelector('.logciv');
      if (lk) lk.addEventListener('click', function (e) { e.stopPropagation(); focusCiv(parseInt(lk.getAttribute('data-civ'), 10)); });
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
    if (alive.length) {
      var claimed = SIM.territoryClaimed(p);
      var th = document.createElement('div');
      th.className = 'kv';
      th.innerHTML = '<span>국가</span><b>' + alive.length + '개 · 육지 점유 ' + claimed.toFixed(1) + '%</b>';
      box.appendChild(th);
    }
    if (!alive.length) {
      box.innerHTML += '<div class="empty">이 행성에는 아직 생명이 없다.<br>✨ 문명 창조로 첫 종족을 불러보세요.</div>';
    } else {
      var stats = SIM.territoryStats(st, p);
      stats.forEach(function (stt) {
        var c = stt.civ;
        var row = document.createElement('div');
        row.className = 'row tap';
        row.innerHTML = '<span class="dot" style="background:' + c.color + ';color:' + c.color + '"></span>' +
          '<span class="nm">' + SPEC_ICON(c.species) + ' ' + c.name + '</span>' +
          '<span class="st">' + DATA.STAGES[c.stage].name + '</span><span class="sub">' + U.fmt(c.pop) + '명 · 영토 ' + stt.share.toFixed(1) + '%</span>';
        row.addEventListener('click', function () { focusCiv(c.id); });
        box.appendChild(row);
        var bar = document.createElement('div');
        bar.style.cssText = 'height:3px;border-radius:2px;background:rgba(255,255,255,.08);margin:2px 0 6px 16px';
        var fill = document.createElement('div');
        fill.style.cssText = 'height:100%;border-radius:2px;background:' + c.color + ';width:' + Math.min(100, stt.share * 2) + '%';
        bar.appendChild(fill);
        box.appendChild(bar);
      });
    }
  }

  function linkifyCivs(text) {
    var list = st.civs.filter(function (c) { return c.alive; }).slice().sort(function (a, b) { return b.name.length - a.name.length; });
    var res = '', rest = text, guard = 0;
    while (rest.length && guard++ < 8) {
      var bestI = -1, bestC = null;
      for (var i = 0; i < list.length; i++) {
        var idx = rest.indexOf(list[i].name);
        if (idx >= 0 && (bestI < 0 || idx < bestI || (idx === bestI && list[i].name.length > bestC.name.length))) { bestI = idx; bestC = list[i]; }
      }
      if (bestI < 0) break;
      res += escHtml(rest.slice(0, bestI)) + '<span class="logciv" data-civ="' + bestC.id + '">' + escHtml(bestC.name) + '</span>';
      rest = rest.slice(bestI + bestC.name.length);
    }
    res += escHtml(rest);
    return res;
  }

  function renderLog(box) {
    var log = st.log.slice().reverse();
    if (!log.length) { box.innerHTML = '<div class="empty">연대기가 아직 비어 있습니다.</div>'; return; }
    log.slice(0, 70).forEach(function (l) {
      var d = document.createElement('div');
      d.className = 'logline ' + (l.kind || '');
      d.innerHTML = '<span class="yr">' + Math.floor(l.t / 10) + '년</span><span>' + linkifyCivs(l.text) + '</span>';
      $$('.logciv', d).forEach(function (sp2) {
        sp2.addEventListener('click', function () { focusCiv(parseInt(sp2.getAttribute('data-civ'), 10)); });
      });
      box.appendChild(d);
    });
  }

  function renderHelp(box) {
    box.innerHTML =
      '<div class="kv" style="display:block;line-height:1.7;color:#b9c8e0;font-size:10.5px">' +
      '<b style="color:#ffe6a8">우주 → 은하 → 항성계 → 행성</b><br>은하를 누르면 항성계들이 펼쳐지고, 항성계를 누르면 태양과 행성들이 도는 모습이 보입니다. 행성을 누르면 3D 구체 표면에 착륙합니다.<br><br>' +
      '<b style="color:#ffe6a8">☀ 우리 태양계</b> : 은하수 안에 수성·금성·지구(달)·화성·목성(대적점)·토성(고리)·천왕성·해왕성이 실제처럼 돕니다.<br><br>' +
      '<b style="color:#ffe6a8">드래그</b> : 행성 회전 (표면이 손끝을 따라옵니다) / 우주 시점 회전<br>' +
      '<b style="color:#ffe6a8">핀치 · 휠 · +/−</b> : 확대·축소 — 천천히, 최대까지 줄인 뒤 계속 줄이면 항성계 → 은하 → 우주로 물러납니다<br>' +
      '<b style="color:#ffe6a8">🏳️ 국가와 영토</b> : 행성 표면에 나라별 색 영토·국경선·수도 별표·국명이 보입니다. 시간이 지나면 개척과 전쟁으로 국경이 변하고, 나라가 합병되기도 합니다. 지구에는 대한민국을 비롯한 10개 나라가 살고 있습니다.<br>' +
      '<b style="color:#ffe6a8">노란/빨간 테두리</b> : 동맹(🤝)·전쟁(⚔) 상태 — 국가 탭에서 확인<br>' +
      '<b style="color:#ffe6a8">권능</b> : 아래 팔레트에서 고르고 땅을 누르기 (브러시 권능은 드래그). ⚔️ 정복은 누른 나라가 이웃을 침략하게 합니다.<br>' +
      '<b style="color:#ffe6a8">배속</b> : 상단 ❚❚ / 1× / 2× / 5×, 스페이스로 정지<br><br>' +
      '<b style="color:#ffe6a8">키보드</b> : Space 정지 · +/− 확대 · 1~9 권능 · Esc 위로<br><br>' +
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
    if (!(dt > 0)) dt = 0.016;
    last = now;
    var dts = Math.min(0.1, dt);
    SIM.step(st, dts);
    if (ZOOM.push > 0) ZOOM.push = Math.max(0, ZOOM.push - dts * ZOOM.decay);
    updateLifeFrame(dts, now);

    // 카메라 부드럽게
    var k = Math.min(1, dts * 7.5);
    CAM.yaw += (TG.yaw - CAM.yaw) * k;
    CAM.pitch += (TG.pitch - CAM.pitch) * k;
    CAM.dist += (TG.dist - CAM.dist) * k;
    CAM.spin += (TG.spin - CAM.spin) * Math.min(1, dts * 8.5);
    VIEW.yaw = CAM.yaw; VIEW.pitch = CAM.pitch; VIEW.dist = CAM.dist;
    VIEW.spin = CAM.spin;
    VIEW.selCiv = selectedCiv; VIEW.selPerson = selectedPerson;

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
    applyViewFx(dts);

    if (now - hudT > 140) {
      hudT = now; updateHUD(); updatePlabel();
      if (isAvatarOn()) updateGodHud();
      if (isPossessOn()) updatePossHud();
      if (sheetTab === 'log' && $('#sheet').classList.contains('open') && st.logDirty) { st.logDirty = false; if (sheetTab === 'log') renderLog($('#sheetBody')); }
    }
    saveT += dts;
    if (saveT > 12) { saveT = 0; save(); }

    U.raf(frame);
  }

  /* ================= 시작 ================= */
  if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', boot);
  else boot();

  g.APP = {
    st: function () { return st; }, view: VIEW, tg: TG, zoomState: ZOOM,
    enterGalaxy: enterGalaxy, enterSystem: enterSystem, enterPlanet: enterPlanet, enterUniverse: enterUniverse,
    onPowerTap: onPowerTap, setSpeed: setSpeed, applyPower: applyPower, applyZoom: applyZoom,
    openSheet: openSheet, selectCiv: selectCiv, useGL: function () { return useGL; }, refreshSheet: refreshSheet,
    focusCiv: focusCiv, focusPerson: focusPerson, selectPerson: selectPerson,
    enterGodMode: enterGodMode, exitGodMode: exitGodMode, enterPossess: enterPossess, exitPossess: exitPossess,
    setAvatarSize: setAvatarSize, toggleFly: toggleFly, quickPower: quickPower, doShockwave: doShockwave,
    doPossAct: doPossAct, lookAtPeople: lookAtPeople, selectPersonCard: showPersonCard,
    state: function () { return { selectedCiv: selectedCiv, selectedPerson: selectedPerson, keys: keys, joy: JOY, lookUntil: LOOK.until }; },
    picks: function () { return (useGL ? GL3D.screenPicks : RC2D.screenPicks) || []; }
  };
})(window);
