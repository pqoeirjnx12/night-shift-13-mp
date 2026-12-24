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
  var JOY = { id: null, bx: 0, by: 0, kx: 0, ky: 0, r: 48 };
  var ORB = { yaw: 0.32, pitch: 0.16, run: false };
  var PTRS = {};
  var PINCH = { a: null, b: null, d: 0 };
  var DRAG = { id: null, sx: 0, sy: 0, lx: 0, ly: 0, moved: 0, t: 0, type: 'mouse' };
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
  var ptrs = PTRS, dragging = false, moved = 0, downX = 0, downY = 0, downT = 0, pinchD = 0;
  var $ = U.$, $$ = U.$$;
  var GODCD = {};
  var GOD_POW_CD = { bless: 1500, heal: 900, lightning: 900, shock: 1400 };
  /* v11: 자유 시점 회전 · 시점 프리셋 · 원탭 진입 배지 · 사람 액션 바 */
  var LIFE_PITCH_MIN = -0.55, LIFE_PITCH_MAX = 1.38;
  var VIEW_CYCLE = 0, VIEW_TWEEN = null, ORBIT_CYCLE = 0, BAR_OPEN_T = 0;
  function cityRcNear(p, lat, lon) {
    var best = 0.045, bd = 9;
    if (p && p.civs) {
      for (var i = 0; i < p.civs.length; i++) {
        var cv = SIM.civ(st, p.civs[i]); if (!cv || !cv.alive) continue;
        var cs = cv.cities || [];
        for (var k = 0; k < cs.length; k++) {
          var d = Math.sin(lat) * Math.sin(cs[k].lat) + Math.cos(lat) * Math.cos(cs[k].lat) * Math.cos(lon - cs[k].lon);
          var ag = Math.acos(U.clamp(d, -1, 1));
          if (ag < bd) { bd = ag; best = (LIFE.cityRcOf ? LIFE.cityRcOf(cs[k].size) : (0.030 + cs[k].size * 0.030)); }
        }
      }
    }
    return best;
  }
  var ONBKEY = 'universe-god-onboard-v1';
  var BMKEY = 'universe-god-bm-v1';
  var logFilter = 'all';
  var jumpQ = '';
  var jumpEra = -1;
  var confirmCb = null;
  var RESETTING = false;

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
        if (GL3D.init(cv)) {
          useGL = true; R = GL3D;
          // v13: 아이폰 사파리는 메모리 압박으로 WebGL 컨텍스트를 잃을 수 있다 → 고정된 화면 대신 2D 폴백으로 자동 전환
          cv.addEventListener('webglcontextlost', function (ev) { try { ev.preventDefault(); } catch (e) { } toast('⚠️ 3D 그리기 장치가 끊겨 2D 화면으로 자동 전환합니다'); switchTo2D(); }, false);
        } else cv.classList.add('hide');
      } catch (e) { useGL = false; try { $('#cvGL').classList.add('hide'); } catch (e2) { } }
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
    st.ach = st.ach || {}; st.flags = st.flags || {};

    var sv = loadSave();
    if (sv) {
      SIM.applySave(st, sv);
      if (sv.god) { st.godName = sv.god; started = true; }
    } else {
      var og = oldGodName();
      if (og) st.godName = og;
    }
    initQuality();
    resize();
    buildPalette();
    bindUI();
    try {
      var pcN = 0, scN = 0;
      st.galaxies.forEach(function (gl) { scN += gl.systems.length; gl.systems.forEach(function (sy) { pcN += sy.planets.length; }); });
      var icN = document.getElementById('introCount');
      if (icN) icN.textContent = '은하 ' + st.galaxies.length + ', 항성계 ' + scN + '곳, 행성 ' + pcN + '곳, 그리고 잠든 문명들.';
    } catch (e) { }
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

  /* ---------- 온보딩 · 확인 모달 ---------- */
  function onboardSeen() { try { return localStorage.getItem(ONBKEY) === '1'; } catch (e) { return false; } }
  function showOnboard() {
    var el = $('#onboard'); if (!el) return;
    el.classList.remove('hide');
    U.audio.play('tap');
  }
  function hideOnboard(mark) {
    var el = $('#onboard'); if (el) el.classList.add('hide');
    if (mark !== false) { try { localStorage.setItem(ONBKEY, '1'); } catch (e) { } }
  }
  function openConfirm(title, msg, okLabel, cb) {
    var el = $('#confirm'); if (!el) return;
    var t = $('#cfmTitle'), m = $('#cfmMsg'), ok = $('#cfmOk');
    if (t) t.textContent = title || '확인';
    if (m) m.textContent = msg || '';
    if (ok) ok.textContent = okLabel || '확인';
    confirmCb = cb || null;
    el.classList.remove('hide');
    U.audio.play('tap');
  }
  function closeConfirm() { var el = $('#confirm'); if (el) el.classList.add('hide'); confirmCb = null; }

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
    if (RESETTING) return;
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
  /* v13: 기기 성능에 맞춰 캔버스 해상도를 자동 조절 — 느린 폰에서 해상도를 낮춰 회전·터치 반응을 지킨다 */
  var QUAL = { base: 2, dpr: 2, avg: 0, checkT: 0, level: 0, t0: 0 };
  function resize() {
    var w = window.innerWidth, h = window.innerHeight;
    var dpr = Math.max(1, Math.min(QUAL.base, QUAL.dpr));
    if (R) R.resize(w, h, dpr);
    document.documentElement.setAttribute('data-wide', w > 900 ? '' : '');
  }
  function initQuality() {
    var b = Math.min(2, window.devicePixelRatio || 1);
    QUAL.base = b > 1 ? b : 1; QUAL.dpr = QUAL.base; QUAL.avg = 0; QUAL.checkT = 0; QUAL.level = 0; QUAL.t0 = U.now();
  }
  function tuneQuality(now, dt) {
    if (!(dt > 0) || dt > 1.5) return;      // 탭 전환 등 큰 공백은 무시
    QUAL.avg = QUAL.avg ? (QUAL.avg * 0.88 + dt * 0.12) : dt;
    if (now - QUAL.checkT < 1200) return;
    QUAL.checkT = now;
    if (QUAL.avg > 0.075) {                  // 13fps 미만 → 해상도 한 단계 낮춤
      if (QUAL.dpr > 1.01) { QUAL.dpr = Math.max(1, QUAL.dpr - 0.5); resize(); }
      else if (QUAL.level < 2) { QUAL.level = 2; if (g.RC2D) g.RC2D.lowDetail = true; if (g.GL3D) g.GL3D.lowDetail = true; }
    } else if (QUAL.avg < 0.032 && QUAL.dpr < QUAL.base - 0.01 && QUAL.level === 0) {
      QUAL.dpr = Math.min(QUAL.base, QUAL.dpr + 0.25); resize();
    }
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
    hidePersonBar();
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
    if (document.body.classList.contains('paused') !== !!st.paused) document.body.classList.toggle('paused', !!st.paused);
    var pvEl = $('#pauseOv'); if (pvEl) pvEl.classList.toggle('hide', !st.paused);
    checkAch();
    var fbG = $('#fabGod');
    if (fbG) {
      var canG = false;
      if (VIEW.level === 'planet' && VIEW.pid && !isLifeMode()) {
        var rfG = SIM.planetRef(st, VIEW.pid);
        if (rfG) canG = rfG.p.civs.some(function (cid) { var cc = SIM.civ(st, cid); return cc && cc.alive; });
      }
      fbG.classList.toggle('hide', !canG);
    }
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
    $('#objCard').classList.toggle('hide', window.__objDismissed || VIEW.level === 'planet' || VIEW.level === 'system');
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
      if (VIEW.level !== 'universe' && !st.paused && TG.dist >= maxDist() * 0.996) {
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

  /* ---------- v12 슬림 HUD 토글 · HUD 숨김 ---------- */
  function isCompactUI() {
    try {
      return !!(window.matchMedia && window.matchMedia('(max-width:899px), (max-height:560px)').matches);
    } catch (e) { return false; }
  }
  function setFold(el, collapsed, btn, closedTxt, openTxt) {
    if (!el) return;
    el.classList.toggle('collapsed', !!collapsed);
    if (btn) {
      btn.textContent = collapsed ? closedTxt : openTxt;
      btn.setAttribute('aria-expanded', collapsed ? 'false' : 'true');
    }
  }
  function toggleGodTools() {
    var gh = $('#godHud'); if (!gh) return;
    var col = !gh.classList.contains('collapsed');
    setFold(gh, col, $('#ghToggle'), '▾ 도구', '▴ 접기');
    U.audio.play('tap');
  }
  function togglePossTools() {
    var ph = $('#possHud'); if (!ph) return;
    var col = !ph.classList.contains('collapsed');
    setFold(ph, col, $('#phToggle'), '▾ 도구', '▴ 접기');
    U.audio.play('tap');
  }
  function togglePalette() {
    var on = !document.body.classList.contains('pal-collapsed');
    document.body.classList.toggle('pal-collapsed', on);
    var b = $('#palToggle'); if (b) { b.textContent = on ? '▴' : '▾'; b.setAttribute('aria-expanded', on ? 'false' : 'true'); }
    U.audio.play('tap');
  }
  function setPaletteCollapsed(on) {
    document.body.classList.toggle('pal-collapsed', !!on);
    var b = $('#palToggle'); if (b) { b.textContent = on ? '▴' : '▾'; b.setAttribute('aria-expanded', on ? 'false' : 'true'); }
  }
  function toggleTopBar() {
    var on = !document.body.classList.contains('top-collapsed');
    document.body.classList.toggle('top-collapsed', on);
    var b = $('#topToggle'); if (b) b.textContent = on ? '▾' : '▴';
    resize();
  }
  function setHudOff(on) {
    document.body.classList.toggle('hud-off', !!on);
    var e = $('#hudEye');
    if (e) { e.textContent = on ? '🙈' : '👁'; e.setAttribute('aria-pressed', on ? 'true' : 'false'); }
    window.__hudOff = !!on;
    if (g.GL3D) g.GL3D.hudOff = !!on;
    if (g.RC2D) g.RC2D.hudOff = !!on;
  }
  function toggleHudOff() { setHudOff(!document.body.classList.contains('hud-off')); }

  /* ================= 입력 ================= */
  function canvas() { return useGL ? $('#cvGL') : $('#cv2D'); }

  function bindUI() {
    window.addEventListener('resize', function () { resize(); });
    window.addEventListener('orientationchange', function () { setTimeout(function () { resize(); refit(); }, 260); });
    document.addEventListener('visibilitychange', function () { if (document.hidden) save(); });
    window.addEventListener('pagehide', save);

    bindCanvasInput(canvas());
    // 창 밖에서 손을 뗀 경우 등 캔버스로 pointerup 이 오지 않아도 드래그 잠금이 풀리도록
    window.addEventListener('pointerup', function (e) { if (e.pointerType === 'touch' && TOUCH_EV) return; if (PTRS[e.pointerId]) endPointer(e, false); });
    window.addEventListener('pointercancel', function (e) { if (e.pointerType === 'touch' && TOUCH_EV) return; if (PTRS[e.pointerId]) endPointer(e, true); });
    window.addEventListener('blur', function () { keys = {}; resetPointers(); });
    document.addEventListener('visibilitychange', function () { if (document.hidden) resetPointers(); });

    window.addEventListener('keyup', function (e) {
      var k = (e.key || '').toLowerCase();
      keys[k] = false;
    });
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
    var phRun = $('#phRun'); if (phRun) phRun.addEventListener('click', function () { toggleRun(); });
    var pNear = $('#phNear'); if (pNear) pNear.addEventListener('click', function () { setLifeZoomPreset('near'); });
    var pFar = $('#phFar'); if (pFar) pFar.addEventListener('click', function () { setLifeZoomPreset('far'); });
    var gNear = $('#ghNear'); if (gNear) gNear.addEventListener('click', function () { setLifeZoomPreset('near'); });
    var gFar = $('#ghFar'); if (gFar) gFar.addEventListener('click', function () { setLifeZoomPreset('far'); });
    var phv = $('#phView'); if (phv) phv.addEventListener('click', function () { cycleView(); });
    var ghv = $('#ghView'); if (ghv) ghv.addEventListener('click', function () { cycleView(); });
    var cbv = $('#camBtn'); if (cbv) cbv.addEventListener('click', function () { cycleView(); });
    var ebi = $('#ebInfo'); if (ebi) ebi.addEventListener('click', function () { openSheet('nation'); });
    var ebb = $('#ebBack'); if (ebb) ebb.addEventListener('click', function () {
      if (VIEW.level === 'planet' && VIEW.sid) enterSystem(VIEW.sid);
      else if (VIEW.level === 'system') enterGalaxy(VIEW.gid);
    });
    var pbp = $('#pbPoss'); if (pbp) pbp.addEventListener('click', function () { var per = selectedPersonObj(); if (per) enterPossess(per); });
    var pbt = $('#pbTalk'); if (pbt) pbt.addEventListener('click', function () {
      var per = selectedPersonObj(); if (!per) return;
      if (!(st.possess && st.possess.on) || st.possess.personId !== per.id) enterPossess(per);
      hidePersonBar();
      doPossAct('talk');
    });
    var pbi = $('#pbInfo'); if (pbi) pbi.addEventListener('click', function () { var per = selectedPersonObj(); if (per) showPersonCard(per); });
    var pbx = $('#pbX'); if (pbx) pbx.addEventListener('click', function () { selectedPerson = 0; hidePersonBar(); });
    var prun2 = $('#pbtnRun'); if (prun2) prun2.addEventListener('click', function () { toggleRun(); });
    var pjmp = $('#pbtnJump'); if (pjmp) pjmp.addEventListener('click', function () { doJump(); });
    var pact = $('#pbtnAct'); if (pact) pact.addEventListener('click', function () { interactPoss(); });
    var patk = $('#pbtnAtk'); if (patk) patk.addEventListener('click', function () { doPossAct('fight'); });
    var pexit = $('#pbtnExit'); if (pexit) pexit.addEventListener('click', function () { exitPossess(); });
    ['possZoom', 'godZoom'].forEach(function (idz) {
      var zr = $('#' + idz);
      if (zr) zr.addEventListener('input', function () { setLifeZoomFromSlider(parseInt(zr.value, 10) / 100); });
    });
    var pcx = $('#pcX'); if (pcx) pcx.addEventListener('click', function () { selectedPerson = 0; hidePersonCard(); });
    var objx = $('#objX'); if (objx) objx.addEventListener('click', function (e) { e.stopPropagation(); $('#objCard').classList.add('hide'); window.__objDismissed = true; U.audio.play('tap'); });
    var ebx = $('#ebX'); if (ebx) ebx.addEventListener('click', function () { $('#enterBadge').classList.add('hide'); window.__ebHidden = selectedCiv; });
    var ghT = $('#ghToggle'); if (ghT) ghT.addEventListener('click', function (e) { e.stopPropagation(); toggleGodTools(); });
    var phT = $('#phToggle'); if (phT) phT.addEventListener('click', function (e) { e.stopPropagation(); togglePossTools(); });
    var palT = $('#palToggle'); if (palT) palT.addEventListener('click', function (e) { e.stopPropagation(); togglePalette(); });
    var topT = $('#topToggle'); if (topT) topT.addEventListener('click', function (e) { e.stopPropagation(); toggleTopBar(); });
    var topE = $('#topExpand'); if (topE) topE.addEventListener('click', function (e) { e.stopPropagation(); toggleTopBar(); });
    var eyeB = $('#hudEye'); if (eyeB) eyeB.addEventListener('click', function (e) { e.stopPropagation(); toggleHudOff(); });
    var pclive = $('#pcLive'); if (pclive) pclive.onclick = function () { if (U.now() - PERSON_CARD_OPEN_T < 320) return; var p = currentPlanet(); var per = p ? LIFE.personById(p, selectedPerson) : null; if (per) enterPossess(per); };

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
      st.godName = n || '이름 없는 신';
      started = true;
      $('#modal').classList.add('hide');
      save();
      U.audio.init(); U.audio.resume();
      U.audio.play('create');
      toast('빛나는 은하를 눌러 들어가 보세요');
      updateCrumbs();
      if (!onboardSeen()) setTimeout(function () { showOnboard(); }, 160);
      checkAch();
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
      if (ek === 'h' && !isLifeMode()) { toggleHudOff(); return; }
      if (ek === 'shift') keys.shift = true;
      if (isLifeMode() && (ek === 'w' || ek === 'a' || ek === 's' || ek === 'd' || ek === 'arrowup' || ek === 'arrowdown' || ek === 'arrowleft' || ek === 'arrowright')) {
        keys[ek] = true;
        e.preventDefault();
        return;
      }
      if (ek === 'q' || ek === 'z') { keys[ek] = true; e.preventDefault(); return; }
      if (ek === 'c' && VIEW.level === 'planet') { cycleView(); return; }
      if (isPossessOn() && ek === ' ') { e.preventDefault(); doJump(); return; }
      if (isPossessOn() && (ek === 'e' || ek === 'enter')) { e.preventDefault(); interactPoss(); return; }
      if (isAvatarOn() && ek === ' ' && isLifeMode()) { e.preventDefault(); toggleFly(); return; }
      if (ek === 'f' && isAvatarOn()) { toggleFly(); return; }
      if (ek === 'j' && isAvatarOn()) { doShockwave(); return; }
      if (e.key === 'Escape') {
        var cfmEl = $('#confirm'), onbEl = $('#onboard');
        if (cfmEl && !cfmEl.classList.contains('hide')) { closeConfirm(); return; }
        if (onbEl && !onbEl.classList.contains('hide')) { hideOnboard(true); return; }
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

    var tjb = $('#tJump'); if (tjb) tjb.addEventListener('click', function () { openSheet('jump'); });
    var fbg = $('#fabGod'); if (fbg) fbg.addEventListener('click', function () { enterGodMode(); });
    var pzb = $('#pauseOv'); if (pzb) pzb.addEventListener('click', function () { setSpeed(st.speed || 2); toast('▶ 시간이 다시 흐릅니다'); });
    var obg = $('#onbGo'); if (obg) obg.addEventListener('click', function () { hideOnboard(true); });
    var obl = $('#onbLater'); if (obl) obl.addEventListener('click', function () { hideOnboard(true); });
    var cfn = $('#cfmNo'); if (cfn) cfn.addEventListener('click', closeConfirm);
    var cfo = $('#cfmOk'); if (cfo) cfo.addEventListener('click', function () { var cb = confirmCb; closeConfirm(); if (cb) cb(); });
    $$('.gb[data-p]').forEach(function (b) {
      var pd = DATA.POWER_BY_ID[b.getAttribute('data-p')];
      if (pd && pd.cost) b.innerHTML += '<i class="gc">' + pd.cost + '</i>';
      if (!b.querySelector('.cdm')) b.insertAdjacentHTML('beforeend', '<span class="cdm"></span>');
    });
    var gsh0 = $('#ghShock'); if (gsh0 && !gsh0.querySelector('.cdm')) gsh0.insertAdjacentHTML('beforeend', '<span class="cdm"></span>');
  }

  function setSpeed(v) {
    st.speed = v || 2;
    st.paused = v === 0;
    STOP.paused = st.paused;
    $$('.sp').forEach(function (b) {
      var s = parseInt(b.getAttribute('data-sp'), 10);
      b.classList.toggle('on', s === (st.paused ? 0 : st.speed));
    });
    document.body.classList.toggle('paused', !!st.paused);
    var pv = $('#pauseOv'); if (pv) pv.classList.toggle('hide', !st.paused);
    if (v === 0) toast('❚❚ 시간이 멈췄습니다 — 눌러서 계속');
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
      toast('항성계로 물러납니다');
      U.audio.play('warp');
      enterSystem(VIEW.sid, false, true);
    } else if (VIEW.level === 'system') {
      toast('은하로 물러납니다');
      U.audio.play('warp');
      enterGalaxy(VIEW.gid, false, true);
    } else if (VIEW.level === 'galaxy') {
      toast('은하 바깥 · 우주로 물러납니다');
      U.audio.play('warp');
      enterUniverse(false, true);
    }
  }
  function minDistFor(level) {
    if (level === 'planet') return isLifeMode() ? 1.009 : Math.max(1.12, planetDist() * 0.16);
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

  /* ================= 입력 어댑터 (v13) =================
     iOS Safari/WKWebView 는 touch-action:none 만으로는 부족하고, 터치 이벤트의 기본 동작을
     직접 막지 않으면 손가락이 조금만 움직여도 브라우저가 제스처로 가로채 pointercancel 을 보낸다.
     그 순간 pointermove 가 끊기고(회전 멈춤) pointerup 이 오지 않아 탭도 성립하지 않는다.
     → 터치는 Touch Events 로 직접 구동하고(touchstart/touchmove 에서 preventDefault),
       마우스·펜만 Pointer Events 로 처리한다. 두 경로가 같은 onDown/onMove/endPointer 를 쓴다. */
  var TOUCH_EV = ('ontouchstart' in window) || ((navigator && navigator.maxTouchPoints) > 0);
  var INPUT_BOUND = {};
  function ptFromTouch(t, ts) {
    // ts = 터치 이벤트가 실제로 발생한 시각(핸들러가 늦게 돌아도 탭 시간 판정이 왜곡되지 않게)
    return { pointerId: 'T' + t.identifier, clientX: t.clientX, clientY: t.clientY, pointerType: 'touch', _touch: true, cancelable: false, ts: ts, preventDefault: function () { } };
  }
  function resetPointers() {
    PTRS = {}; ptrs = PTRS;
    JOY.id = null; JOY.kx = 0; JOY.ky = 0;
    var je = $('#joy'); if (je) je.classList.add('hide');
    DRAG.id = null; PINCH.a = null; PINCH.b = null; PINCH.d = 0; dragging = false; moved = 0;
  }
  function bindCanvasInput(cv) {
    if (!cv || INPUT_BOUND[cv.id || 'c']) return;
    INPUT_BOUND[cv.id || 'c'] = 1;
    cv.addEventListener('pointerdown', function (e) { if (TOUCH_EV && e.pointerType === 'touch') return; onDown(e); }, { passive: false });
    cv.addEventListener('pointermove', function (e) { if (TOUCH_EV && e.pointerType === 'touch') return; onMove(e); }, { passive: false });
    cv.addEventListener('pointerup', function (e) { if (TOUCH_EV && e.pointerType === 'touch') return; onUp(e); }, { passive: false });
    cv.addEventListener('pointercancel', function (e) { if (TOUCH_EV && e.pointerType === 'touch') return; onCancel(e); }, { passive: false });
    cv.addEventListener('wheel', onWheel, { passive: false });
    cv.addEventListener('contextmenu', function (e) { e.preventDefault(); });
    cv.addEventListener('touchstart', function (e) {
      if (e.cancelable) { try { e.preventDefault(); } catch (err) { } }
      var ts = e.changedTouches || [], ets = e.timeStamp;
      for (var i = 0; i < ts.length; i++) onDown(ptFromTouch(ts[i], ets));
    }, { passive: false });
    cv.addEventListener('touchmove', function (e) {
      if (e.cancelable) { try { e.preventDefault(); } catch (err) { } }
      var ts = e.changedTouches || [], ets = e.timeStamp;
      for (var i = 0; i < ts.length; i++) onMove(ptFromTouch(ts[i], ets));
    }, { passive: false });
    cv.addEventListener('touchend', function (e) {
      if (e.cancelable) { try { e.preventDefault(); } catch (err) { } }
      var ts = e.changedTouches || [], ets = e.timeStamp;
      for (var i = 0; i < ts.length; i++) onUp(ptFromTouch(ts[i], ets));
    }, { passive: false });
    cv.addEventListener('touchcancel', function (e) {
      var ts = e.changedTouches || [], ets = e.timeStamp;
      for (var i = 0; i < ts.length; i++) onCancel(ptFromTouch(ts[i], ets));
    }, { passive: false });
  }

  function lifePointerActive() { return VIEW.level === 'planet' && isLifeMode(); }
  function onDown(e) {
    U.audio.init(); U.audio.resume();
    if (!e._touch) { try { canvas().setPointerCapture(e.pointerId); } catch (err) { } }
    var p = pos(e);
    var isTouch = e.pointerType === 'touch';
    var evT = (typeof e.ts === 'number' && e.ts > 0) ? e.ts : U.now();
    var role = 'drag';
    if (isTouch && lifePointerActive() && JOY.id === null && e.clientX < window.innerWidth * 0.46 && e.clientY > window.innerHeight * 0.28) role = 'joy';
    PTRS[e.pointerId] = { x: p.x, y: p.y, sx: e.clientX, sy: e.clientY, t: evT, type: e.pointerType || 'mouse', role: role, moved: 0 };
    if (role === 'joy') {
      JOY.id = e.pointerId; JOY.bx = e.clientX; JOY.by = e.clientY; JOY.kx = 0; JOY.ky = 0;
      var je = $('#joy');
      if (je) {
        je.style.left = (JOY.bx - 56) + 'px'; je.style.top = (JOY.by - 56) + 'px';
        je.classList.remove('hide');
        var jk = $('#joyK'); if (jk) jk.style.transform = 'translate(0px,0px)';
      }
      return;
    }
    if (DRAG.id === null && !PINCH.a) {
      DRAG.id = e.pointerId; DRAG.sx = e.clientX; DRAG.sy = e.clientY; DRAG.lx = p.x; DRAG.ly = p.y;
      DRAG.moved = 0; DRAG.t = evT; DRAG.type = e.pointerType || 'mouse';
      dragging = true; moved = 0; downX = e.clientX; downY = e.clientY; downT = U.now();
      if (VIEW.level === 'planet' && isBrush(STOP.power) && !isPossessOn() && !isLifeMode()) paintAt(p);
    } else {
      var ids = Object.keys(PTRS).filter(function (id) { return PTRS[id].role === 'drag'; });
      if (ids.length >= 2) {
        var a = PTRS[ids[0]], b2 = PTRS[ids[1]];
        PINCH.a = ids[0]; PINCH.b = ids[1]; PINCH.d = Math.hypot(a.x - b2.x, a.y - b2.y);
        dragging = false; DRAG.id = null; moved = 0;
      }
    }
  }

  function dist2(a, b) { return Math.hypot(a.x - b.x, a.y - b.y); }

  function onMove(e) {
    if (JOY.id === e.pointerId) {
      var jdx = e.clientX - JOY.bx, jdy = e.clientY - JOY.by;
      var jm = Math.hypot(jdx, jdy), jr = JOY.r || 48;
      var raw = Math.min(1, jm / jr);
      var mag = raw < 0.06 ? 0 : (raw - 0.06) / (1 - 0.06);
      var knx = 0, kny = 0;
      if (jm > 0.001) {
        var ux = jdx / jm, uy = jdy / jm;
        var cl = Math.min(1, jm / jr);
        knx = ux * cl * (mag / Math.max(0.0001, raw));
        kny = -uy * cl * (mag / Math.max(0.0001, raw));
        if (jm > jr) { jdx = ux * jr; jdy = uy * jr; }
      }
      JOY.kx = knx; JOY.ky = kny;
      var jk = $('#joyK'); if (jk) jk.style.transform = 'translate(' + (jdx * 0.82).toFixed(1) + 'px,' + (jdy * 0.82).toFixed(1) + 'px)';
      var recj = PTRS[e.pointerId]; if (recj) recj.moved = Math.max(recj.moved, Math.min(1, jm / jr));
      return;
    }
    var rec = PTRS[e.pointerId]; if (!rec) return;
    var p = pos(e); rec.x = p.x; rec.y = p.y;
    var ids = Object.keys(PTRS).filter(function (id) { return PTRS[id].role === 'drag'; });
    if (ids.length >= 2) {
      if (!PINCH.a || !PINCH.b || !PTRS[PINCH.a] || !PTRS[PINCH.b]) { PINCH.a = ids[0]; PINCH.b = ids[1]; PINCH.d = 0; }
      var a = PTRS[PINCH.a], b2 = PTRS[PINCH.b];
      var dd = dist2(a, b2);
      if (PINCH.d > 0 && dd > 0) applyZoom(Math.pow(PINCH.d / Math.max(1, dd), 0.5));
      PINCH.d = dd;
      return;
    }
    if (DRAG.id !== e.pointerId) return;
    var dx = p.x - DRAG.lx, dy = p.y - DRAG.ly;
    DRAG.lx = p.x; DRAG.ly = p.y;
    DRAG.moved = Math.max(DRAG.moved, Math.hypot(e.clientX - DRAG.sx, e.clientY - DRAG.sy));
    moved = DRAG.moved;
    if (VIEW.level === 'planet') {
      if (isLifeMode() || TG.dist < 1.6) {
        if (DRAG.moved > 3) {
          ORB.yaw -= dx * 0.0060;
          ORB.pitch = U.clamp(ORB.pitch + dy * 0.0042, LIFE_PITCH_MIN, LIFE_PITCH_MAX);
          VIEW_TWEEN = null;
          LOOK.until = U.now() + 300;
        }
      } else {
        var fpx = ((R.h || window.innerHeight) / 2) / Math.tan(FOV / 2);
        var zk = U.clamp((TG.dist - 1) / fpx, 0.0004, 0.012);
        TG.spin += dx * zk;
        TG.pitch = U.clamp(TG.pitch + dy * zk * 0.92, -1.42, 1.42);
        if (isBrush(STOP.power) && DRAG.moved > 2 && !isPossessOn()) paintAt(p);
      }
    } else {
      TG.yaw -= dx * 0.0055;
      TG.pitch = U.clamp(TG.pitch + dy * 0.0042, -1.25, 1.25);
    }
  }

  function endPointer(e, canceled) {
    if (JOY.id === e.pointerId) {
      JOY.id = null; JOY.kx = 0; JOY.ky = 0;
      var je = $('#joy'); if (je) je.classList.add('hide');
      delete PTRS[e.pointerId];
      return;
    }
    var rec = PTRS[e.pointerId];
    if (!rec) return;
    var p = pos(e); rec.x = p.x; rec.y = p.y;
    delete PTRS[e.pointerId];
    if (DRAG.id === e.pointerId) {
      var evT2 = (typeof e.ts === 'number' && e.ts > 0) ? e.ts : U.now();
      var dur = evT2 - DRAG.t;
      var dist = Math.hypot(e.clientX - DRAG.sx, e.clientY - DRAG.sy);
      var touch = rec.type === 'touch' || e.pointerType === 'touch';
      // v13: 아이폰 손가락은 탭할 때도 8~15px 흔들린다 → 터치 판정을 넉넉히.
      //      렌더가 느려 터치 이벤트 핸들러가 늦게 돌아도(수 초) 손가락이 거의 안 움직였으면 탭으로 인정한다.
      var thr = touch ? 26 : 9;
      var maxDur = touch ? 2500 : 520;
      DRAG.id = null; dragging = false; moved = 0;
      if (!canceled && !(dur >= maxDur) && dist < thr && (DRAG.moved || 0) < thr) onTap(p.x, p.y);
    }
    var ids = Object.keys(PTRS).filter(function (id) { return PTRS[id].role === 'drag'; });
    if (ids.length < 2) { PINCH.a = null; PINCH.b = null; PINCH.d = 0; if (ids.length === 1 && DRAG.id === null) { var rem = PTRS[ids[0]]; DRAG.id = ids[0]; DRAG.sx = rem.sx; DRAG.sy = rem.sy; DRAG.lx = rem.x; DRAG.ly = rem.y; DRAG.moved = rem.moved || 0; DRAG.t = rem.t; DRAG.type = rem.type; dragging = true; } }
  }

  function onUp(e) { endPointer(e, false); }
  function onCancel(e) { endPointer(e, true); }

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

  /* v13: 3D 렌더러가 죽었을 때(컨텍스트 손실·렌더 예외 반복) 충돌 없이 2D 캔버스로 갈아탄다.
     입력·뷰 상태는 그대로라 플레이가 끊기지 않는다. */
  var SWITCHED_2D = false;
  function switchTo2D() {
    if (!useGL || SWITCHED_2D) return;
    SWITCHED_2D = true;
    try { if (g.GL3D && GL3D.dispose) GL3D.dispose(); } catch (e) { }
    var gl = $('#cvGL'), cv2 = $('#cv2D');
    if (gl) gl.classList.add('hide');
    if (!cv2) return;
    cv2.classList.remove('hide');
    try { if (!RC2D.init(cv2)) return; } catch (e2) { return; }
    useGL = false; R = RC2D;
    if (RC2D.hudOff !== undefined && window.__hudOff !== undefined) RC2D.hudOff = !!window.__hudOff;
    var b = $('#badge'); if (b) b.textContent = 'CANVAS 2D · 자동 전환';
    bindCanvasInput(cv2);
    resize();
    try {
      if (VIEW.level === 'universe') { RC2D.buildUniverse(st); }
      else if (VIEW.level === 'galaxy') { var gal = SIM.galaxy(st, VIEW.gid); if (gal) RC2D.buildGalaxy(st, gal); }
      else if (VIEW.level === 'system') { var sref = SIM.systemRef(st, VIEW.sid); if (sref) RC2D.buildSystem(st, sref.sys, sref.gal); }
      else if (VIEW.level === 'planet' && VIEW.pid) { var pref = SIM.planetRef(st, VIEW.pid); if (pref) RC2D.buildPlanet(st, pref.p); }
      RC2D.setView(VIEW);
      if (RC2D.invalidateSurface) RC2D.invalidateSurface();
    } catch (e3) { }
    resetPointers();
  }

  function onTap(x, y) {
    U.audio.init();
    if (VIEW.level === 'universe') {
      var t = pickAt(x, y);
      if (t && t.kind === 'galaxy') { enterGalaxy(t.id); }
      else if (t && t.kind === 'civ') { focusCiv(t.id, { openPanel: false }); } // 원탭 즉시 진입(카드 없이)
      return;
    }
    if (VIEW.level === 'galaxy') {
      var t2 = pickAt(x, y);
      if (!t2) return;
      if (t2.kind === 'planet') { enterPlanet(t2.id); }
      else if (t2.kind === 'system') { enterSystem(t2.id); }
      else if (t2.kind === 'civ') { focusCiv(t2.id, { openPanel: false }); }
      return;
    }
    if (VIEW.level === 'system') {
      var t3 = pickAt(x, y);
      if (!t3) return;
      if (t3.kind === 'planet') { enterPlanet(t3.id); }
      else if (t3.kind === 'civ') { focusCiv(t3.id, { openPanel: false }); }
      return;
    }
    if (VIEW.level === 'planet') {
      var pk0 = pickAt(x, y);
      if (isPossessOn()) {
        interactPoss();
        return;
      }
      if (STOP.power === 'observe' && pk0 && pk0.kind === 'person') {
        selectPerson(pk0.id);
        return;
      }
      if (!isLifeMode() && STOP.power === 'observe' && pk0 && pk0.kind === 'city') {
        focusCiv(pk0.id, { openPanel: false }); // 도시 원탭 즉시 줌인 진입 + 작은 배지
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
    st.flags = st.flags || {};
    if (id === 'conquer') st.flags.conquer = 1;
    if (brush && (id === 'raise' || id === 'lower' || id === 'ocean' || id === 'forest' || id === 'mountain')) st.flags.terrain = 1;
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
  var PERSON_CARD_OPEN_T = 0;
  var sheetTab = 'civ';
  function openSheet(tab) {
    sheetTab = tab || 'civ';
    $('#sheet').classList.add('open');
    document.body.classList.add('sheet-open');
    $$('.tool').forEach(function (b) { b.classList.remove('on'); });
    if (tab === 'jump') $('#tJump').classList.add('on');
    if (tab === 'civ') $('#tCiv').classList.add('on');
    if (tab === 'nation') $('#tNation').classList.add('on');
    if (tab === 'gal') $('#tGal').classList.add('on');
    if (tab === 'log') $('#tLog').classList.add('on');
    refreshSheet();
    U.audio.play('tap');
  }
  function closeSheet() {
    $('#sheet').classList.remove('open');
    document.body.classList.remove('sheet-open');
    $$('.tool').forEach(function (b) { b.classList.remove('on'); });
  }

  function refreshSheet() {
    if (!$('#sheet').classList.contains('open')) return;
    var tabs = [
      { id: 'jump', name: '🧭 빠른 이동' }, { id: 'civ', name: '문명' }, { id: 'nation', name: '국가' }, { id: 'gal', name: '은하' }, { id: 'plan', name: '행성' },
      { id: 'log', name: '연대기' }, { id: 'ach', name: '업적' }, { id: 'help', name: '도움말' }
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
    if (sheetTab === 'jump') { title.textContent = '빠른 이동'; renderJump(body); }
    else if (sheetTab === 'civ') { title.textContent = '문명 현황'; renderCivs(body); }
    else if (sheetTab === 'nation') { title.textContent = '국가 · 영토'; renderNations(body); }
    else if (sheetTab === 'gal') { title.textContent = '은하 지도'; renderGals(body); }
    else if (sheetTab === 'plan') { title.textContent = '행성 정보'; renderPlanet(body); }
    else if (sheetTab === 'log') { title.textContent = st.godName ? st.godName + '의 연대기' : '연대기'; renderLog(body); }
    else if (sheetTab === 'ach') { title.textContent = '업적 · 발자취'; renderAch(body); }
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
    window.__ebHidden = 0;
    if (g.GL3D) g.GL3D.selCiv = id;
    hidePersonCard();
    followLatLon(c.homeLat, c.homeLon);
    var targetDist = U.clamp(1.18, minDist(), maxDist());
    TG.dist = U.clamp(Math.min(same && !isLifeMode() && TG.dist < targetDist ? TG.dist : targetDist, targetDist), minDist(), maxDist());
    if (opt.instant) CAM.dist = TG.dist;
    LOOK.until = 0;
    hidePersonBar();
    toast((c.earthNation ? '🏳️ ' : '🪐 ') + c.name + ' · ' + ref.p.name + (ref.gal.id !== galOrSelf(ref.gal) ? ' (' + ref.gal.name + ')' : '') + ((opt.openPanel === false) ? ' 도시로 진입' : '으로 이동'));
    U.audio.play('tap');
    if (opt.openPanel !== false) openSheet('nation');
    else closeSheet();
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
    TG.dist = U.clamp(1.18, minDist(), maxDist());
    CAM.dist = Math.min(CAM.dist, TG.dist);
    LOOK.until = 0;
    hidePersonBar();
    showPersonCard(per);
    refreshSheet();
  }

  /* ---------- v11: 사람 컴팩트 액션 바 · 원탭 진입 배지 · 시점 전환 ---------- */
  function hidePersonBar() { var b = $('#personBar'); if (b) b.classList.add('hide'); }
  function showPersonBar(per) {
    var b = $('#personBar'); if (!b) return;
    $('#pbName').textContent = (per.isLeader ? '👑 ' : '') + per.name;
    b.classList.remove('hide');
    BAR_OPEN_T = U.now();
  }
  function selectedPersonObj() { var p = currentPlanet(); return (p && selectedPerson) ? LIFE.personById(p, selectedPerson) : null; }
  function updateEnterBadge() {
    var el = $('#enterBadge'); if (!el) return;
    var p = currentPlanet();
    var cb = $('#camBtn');
    if (cb) cb.classList.toggle('hide', !(VIEW.level === 'planet' && !isLifeMode() && VIEW.dist < 1.6));
    if (VIEW.level !== 'planet' || !p || isLifeMode() || VIEW.dist >= 1.65 || !selectedCiv) { el.classList.add('hide'); return; }
    var c = SIM.civ(st, selectedCiv);
    if (!c || !c.alive || window.__ebHidden === selectedCiv) { el.classList.add('hide'); return; }
    var ref = SIM.planetRef(st, c.planetId);
    $('#ebDot').style.background = c.color || '#8fd8ff'; $('#ebDot').style.color = c.color || '#8fd8ff';
    $('#ebName').textContent = (c.earthNation ? '🏳️ ' : '🪐 ') + c.name;
    var kd = U.kard(st, c), er = U.eraOf(c);
    $('#ebSub').textContent = '· ' + (ref ? ref.p.name : '') + ' · ' + er.icon + ' ' + er.name + ' · ' + (kd ? kd.badge + ' · ' : '') + U.fmtPop(c.pop);
    el.classList.remove('hide');
  }
  function cycleView() {
    if (VIEW.level === 'planet' && (isLifeMode() || TG.dist < 1.6)) {
      var presets = [
        { yaw: 0, pitch: 0.30, name: '3인칭 뒤 — 인물 등 뒤에서 빌딩 숲 올려다보기' },
        { yaw: Math.PI, pitch: 0.10, name: '앞모습 — 인물 얼굴과 옷을 정면에서' },
        { yaw: 0.62, pitch: -0.36, name: '거리 로우앵글 — 바닥에서 하늘로 솟은 빌딩들' },
        { yaw: -0.45, pitch: 1.12, name: '위에서 내려다보기 — 도시 전체 탑다운' }
      ];
      VIEW_CYCLE = (VIEW_CYCLE + 1) % presets.length;
      var pr = presets[VIEW_CYCLE];
      var dyw = pr.yaw - ORB.yaw; while (dyw > Math.PI) dyw -= U.TAU; while (dyw < -Math.PI) dyw += U.TAU;
      VIEW_TWEEN = { yaw: ORB.yaw + dyw, pitch: pr.pitch };
      ORB.yaw += dyw * 0.02; ORB.pitch += (pr.pitch - ORB.pitch) * 0.02;
      LOOK.until = U.now() + 400;
      toast('🔄 시점: ' + pr.name);
      U.audio.play('tap');
      return;
    }
    if (VIEW.level === 'planet') {
      ORBIT_CYCLE = (ORBIT_CYCLE + 1) % 4;
      var ob = [
        { pitch: 0.18, dspin: 0, name: '기본 시점' },
        { pitch: 0.95, dspin: 0.55, name: '위에서 내려다보기' },
        { pitch: -0.72, dspin: -0.40, name: '남반구 낮은 각도' },
        { pitch: 0.42, dspin: 1.05, name: '대각선 회전' }
      ][ORBIT_CYCLE];
      TG.pitch = ob.pitch; TG.spin += ob.dspin;
      LOOK.until = U.now() + 400;
      toast('🔄 시점: ' + ob.name);
      U.audio.play('tap');
      return;
    }
  }

  function selectPerson(id) {
    PERSON_CARD_OPEN_T = U.now();
    var p = currentPlanet(); if (!p) return;
    var per = LIFE.personById(p, id);
    if (!per) return;
    // 이미 선택된 사람을 한 번 더 탭하면 바로 빙의!
    if (selectedPerson === id && !isLifeMode() && U.now() - BAR_OPEN_T > 420) {
      var pe = per;
      U.audio.play('tap');
      enterPossess(pe);
      return;
    }
    selectedPerson = id;
    showPersonBar(per);
    U.audio.play('tap');
  }
  function hidePersonCard() { var c = $('#personCard'); if (c) c.classList.add('hide'); }

  function showPersonCard(per) {
    var p = currentPlanet(); if (!p) return;
    var card = $('#personCard'); if (!card) return;
    hidePersonBar();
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
    PTRS = {}; DRAG.id = null; PINCH.a = null; PINCH.b = null; PINCH.d = 0; dragging = false;
  }
  function showPossPad(on) {
    var pp = $('#possPad'); if (pp) pp.classList.toggle('hide', !on);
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
    showPossPad(false);
    VIEW.focus = null;
    hidePersonBar();
    hideJoy();
    keys = {};
  }

  function baseDistForSize(n) {
    var cd = 0.018 * Math.pow(Math.max(1, n), 0.85);
    return 1 + cd / 1.25;
  }
  function focusRcNow() {
    var p = currentPlanet(); if (!p) return 0.05;
    var f = VIEW.focus;
    if (f && f.lat !== undefined) return cityRcNear(p, f.lat, f.lon);
    return 0.05;
  }
  function lifeCamRange() {
    var mn = Math.max(0.007, (minDistFor('planet') - 1) * 1.25);
    var mx = Math.max(mn + 0.02, Math.min(0.9, (maxDistFor('planet') - 1) * 1.25));
    return { mn: mn, mx: mx };
  }
  function syncLifeZoomUI() {
    if (!isLifeMode()) return;
    var r = lifeCamRange(), cd = Math.max(r.mn, Math.min(r.mx, (TG.dist - 1) * 1.25));
    var val = Math.round(Math.log(cd / r.mn) / Math.log(r.mx / r.mn) * 100);
    ['possZoom', 'godZoom'].forEach(function (idz) {
      var zr = $('#' + idz);
      if (zr && document.activeElement !== zr) zr.value = U.clamp(val, 0, 100);
    });
    var runBtn = $('#phRun'), pRun = $('#pbtnRun');
    if (runBtn) runBtn.classList.toggle('on', !!ORB.run);
    if (pRun) pRun.classList.toggle('on', !!ORB.run);
  }
  function setLifeZoomPreset(mode) {
    if (!isLifeMode()) return;
    var mn = minDistFor('planet');
    var sz = isAvatarOn() ? (st.avatar.size || 1) : 1;
    var rcf = focusRcNow(); // 지금 보고 있는 도시의 반지름(rc) 기준으로 거리 산정
    if (mode === 'near') {
      // 사람 바로 뒤 낮은 어깨 높이(3인칭 TPS)까지 바짝 — 키의 약 2.4~3.7배 거리
      var cd = isPossessOn() ? rcf * 0.18 : rcf * 0.28 * Math.pow(sz, 0.85);
      TG.dist = Math.max(mn, 1 + cd / 1.25);
    } else {
      // 원경: 인물과 함께 도시 전체·하늘로 솟은 빌딩 숲이 보이는 거리 (거인일수록 비례해 물러난다)
      var cdF = isPossessOn() ? rcf * 0.80 : rcf * (1.15 + 0.16 * Math.pow(sz, 0.85));
      TG.dist = U.clamp(1 + cdF / 1.25, mn, maxDist());
    }
    CAM.dist = TG.dist;
    LOOK.until = U.now() + 300;
    syncLifeZoomUI();
    U.audio.play('tap');
  }
  function setLifeZoomFromSlider(f) {
    if (!isLifeMode() || !(f >= 0)) return;
    var r = lifeCamRange();
    var cd = r.mn * Math.pow(r.mx / r.mn, U.clamp(f, 0, 1));
    TG.dist = Math.min(maxDist(), 1 + cd / 1.25);
    LOOK.until = U.now() + 300;
    syncLifeZoomUI();
  }
  function toggleRun() {
    ORB.run = !ORB.run;
    syncLifeZoomUI();
    toast(ORB.run ? '🏃 달리기 — 빠르게 이동합니다 (Shift)' : '🚶 걷기 — 천천히 이동합니다');
    U.audio.play('tap');
  }
  function doJump() {
    if (isPossessOn()) {
      var p = currentPlanet(); if (!p) return;
      var per = LIFE.personById(p, st.possess.personId); if (!per) return;
      var jh = (per.rc || 0.045) * 0.075; // 인물 키
      if ((per.jumpH || 0) > jh * 0.05) return;
      per.jumpV = Math.sqrt(2 * 0.58 * jh * 0.42); per.jumpH = 0.00008;
      U.audio.play('tap');
      return;
    }
    if (isAvatarOn()) toggleFly();
  }
  function interactPoss() {
    if (!isPossessOn()) return;
    var p = currentPlanet(); if (!p) return;
    var per = LIFE.personById(p, st.possess.personId); if (!per) return;
    LIFE.ensurePlanet(st, p);
    var people = p._people || [], found = false;
    for (var i = 0; i < people.length; i++) {
      var o = people[i];
      if (o === per || o.down || o.mode === 'possess') continue;
      var dl = o.lat - per.lat, dn = (o.lon - per.lon) * Math.cos(per.lat);
      if (Math.sqrt(dl * dl + dn * dn) < 0.09) { found = true; break; }
    }
    doPossAct(found ? 'talk' : 'work');
  }

  function enterGodMode() {
    var p = currentPlanet();
    if (!p) { warn('행성에 착륙한 뒤 신 강림을 쓰세요'); return; }
    window.__objDismissed = window.__objDismissed || false;
    var anyCiv = p.civs.some(function (cid) { var c = SIM.civ(st, cid); return c && c.alive; });
    if (!anyCiv) { warn('이 행성에는 아직 주민이 없습니다 — 문명을 먼저 만들어 보세요'); return; }
    if (isPossessOn()) exitPossess();
    hidePersonBar();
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
    st.flags = st.flags || {}; st.flags.god = 1; checkAch();
    SIM.addEffect(st, { type: 'descend', planetId: p.id, lat: lat, lon: lon, dur: 3.6, color: '#ffe6a0' });
    flash(); U.audio.play('bless');
    selectedPerson = 0; hidePersonCard(); closeSheet();
    setPower('observe');
    document.body.classList.remove('mode-possess');
    document.body.classList.add('mode-god');
    var gh = $('#godHud'); if (gh) { gh.classList.remove('hide'); setFold(gh, true, $('#ghToggle'), '▾ 도구', '▴ 접기'); }
    setPaletteCollapsed(true);
    showPossPad(false);
    ORB.yaw = 0.28; ORB.pitch = 0.30; ORB.run = false;
    TG.dist = baseDistForSize(1); CAM.dist = TG.dist;
    updateGodHud(); syncLifeZoomUI();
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
    setPaletteCollapsed(isCompactUI());
    hideJoy(); keys = {};
    showPossPad(false); VIEW.focus = null;
    followLatLon(av.lat, av.lon);
    TG.dist = planetDist();
    TG.pitch = U.clamp(av.lat, -0.6, 0.6);
    LOOK.until = 0;
    toast('⏏ 신 강림 해제 — 신의 시점으로 돌아왔습니다');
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
    st.flags = st.flags || {};
    if (n >= 4) st.flags.giant = 1;
    if (n >= 12) st.flags.colossal = 1;
    checkAch();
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
    var now = U.now();
    var cd = GOD_POW_CD[id] || 0;
    if (cd && now < (GODCD[id] || 0)) { U.audio.play('tap'); return; }
    var def = DATA.POWER_BY_ID[id];
    if (def && st.power < def.cost) { warn('신성력이 부족합니다 (' + def.cost + ' 필요)'); return; }
    applyPower(id, av.lat, av.lon, false);
    if (cd) GODCD[id] = now + cd;
    var btn = document.querySelector('.gb.gp[data-p="' + id + '"]');
    if (btn) { btn.classList.remove('cast'); void btn.offsetWidth; btn.classList.add('cast'); }
    updateGodHud();
  }

  function doShockwave() {
    var p = currentPlanet(); if (!p || !isAvatarOn()) return;
    var now = U.now();
    if (now < (GODCD.shock || 0)) { U.audio.play('tap'); return; }
    var res = LIFE.shockwave(st, p);
    if (res.ok) {
      GODCD.shock = now + (GOD_POW_CD.shock || 0);
      st.flags = st.flags || {}; st.flags.shock = 1; checkAch();
      var sb = $('#ghShock'); if (sb) { sb.classList.remove('cast'); void sb.offsetWidth; sb.classList.add('cast'); }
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
    // 물속·건물 안·급경사에 서 있던 주민이면 가장 가까운 설 수 있는 땅으로 살짝 옮겨 준다
    if (!canStandAt(st, p, per.lat, per.lon, false)) {
      var snap = null;
      var rrList = [0.004, 0.008, 0.014, 0.022, 0.032, 0.045, 0.06, 0.08];
      for (var ri = 0; ri < rrList.length && !snap; ri++) {
        for (var di = 0; di < 16; di++) {
          var an = di / 16 * Math.PI * 2;
          var la = U.clamp(per.lat + Math.sin(an) * rrList[ri], -1.42, 1.42);
          var lo = normLon(per.lon + Math.cos(an) * rrList[ri] / Math.max(0.25, Math.cos(per.lat)));
          if (canStandAt(st, p, la, lo, false)) { snap = { lat: la, lon: lo }; break; }
        }
      }
      if (snap) { per.lat = snap.lat; per.lon = snap.lon; per.tLat = snap.lat; per.tLon = snap.lon; }
    }
    LIFE.startPossess(st, p, per);
    st.flags = st.flags || {}; st.flags.poss = 1; if (per.isLeader) st.flags.leaderPoss = 1; checkAch();
    selectedPerson = per.id;
    hidePersonBar(); hidePersonCard(); closeSheet();
    setPower('observe');
    document.body.classList.remove('mode-god');
    document.body.classList.add('mode-possess');
    var gh = $('#godHud'); if (gh) gh.classList.add('hide');
    var ph = $('#possHud'); if (ph) { ph.classList.remove('hide'); setFold(ph, true, $('#phToggle'), '▾ 도구', '▴ 접기'); }
    showPossPad(true);
    ORB.yaw = 0.34; ORB.pitch = 0.30; ORB.run = false;
    per.jumpH = 0; per.jumpV = 0; per.moving = 0;
    TG.dist = 1 + 0.024 / 1.25; CAM.dist = TG.dist;
    updatePossHud(true); syncLifeZoomUI();
    LOOK.until = 0;
    U.audio.play('tap');
    toast('✨ ' + LIFE.personLabel(per) + ' — 이제 ' + per.name + '(으)로 살아갑니다');
    if (msgTimer) clearTimeout(msgTimer);
    var touchDev = false;
    try { touchDev = window.matchMedia && window.matchMedia('(hover: none), (pointer: coarse)').matches; } catch (e) { touchDev = false; }
    setMsg(touchDev ? '👆 왼쪽 아래 드래그=이동 · 오른쪽 드래그=시점 · 버튼으로 행동하세요.' : '💬 WASD/방향키(카메라 기준)·Shift 달리기·Space 점프·E 상호작용 · 오른쪽 드래그로 시점 회전 · 버튼으로 행동하세요.');
  }

  function exitPossess() {
    if (!st.possess || !st.possess.on) return;
    var p = currentPlanet();
    var info = LIFE.stopPossess(st, p);
    selectedPerson = 0;
    document.body.classList.remove('mode-possess');
    var ph = $('#possHud'); if (ph) ph.classList.add('hide');
    showPossPad(false);
    hideJoy(); keys = {};
    var per = p && info ? LIFE.personById(p, info.personId) : null;
    if (per) { per.jumpH = 0; per.jumpV = 0; per.moving = 0; }
    if (info && info.fromGod && p && per) {
      var lat = per.lat, lon = per.lon;
      LIFE.startAvatar(st, p, lat, lon);
      SIM.addEffect(st, { type: 'descend', planetId: p.id, lat: lat, lon: lon, dur: 3.2, color: '#ffe6a0' });
      flash(); U.audio.play('bless');
      document.body.classList.add('mode-god');
      var gh = $('#godHud'); if (gh) { gh.classList.remove('hide'); setFold(gh, true, $('#ghToggle'), '▾ 도구', '▴ 접기'); }
      selectedCiv = per.civId;
      ORB.yaw = 0.28; ORB.pitch = 0.30; ORB.run = false;
      TG.dist = baseDistForSize(1); CAM.dist = TG.dist;
      updateGodHud(); syncLifeZoomUI();
      LOOK.until = 0;
      toast('✨ 신의 모습으로 돌아왔습니다');
    } else {
      VIEW.focus = null;
      if (per) followLatLon(per.lat, per.lon);
      TG.dist = planetDist();
      TG.pitch = U.clamp(per ? per.lat : TG.pitch, -0.6, 0.6);
      LOOK.until = 0;
      toast('🌌 신으로 돌아왔습니다');
    }
    hidePersonBar();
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
    var now = U.now();
    $$('.gb[data-p]').forEach(function (b) {
      var id = b.getAttribute('data-p');
      var def = DATA.POWER_BY_ID[id];
      var cd = GOD_POW_CD[id] || 0;
      var rem = cd ? Math.max(0, (GODCD[id] || 0) - now) : 0;
      b.classList.toggle('cool', rem > 0);
      b.classList.toggle('no', !!def && st.power < def.cost);
      var bar = b.querySelector('.cdm');
      if (bar) bar.style.width = cd ? Math.min(100, (rem / cd) * 100) + '%' : '0%';
    });
    var srem = Math.max(0, (GODCD.shock || 0) - now);
    var sb2 = $('#ghShock');
    if (sb2) {
      sb2.classList.toggle('cool', srem > 0);
      var sbar = sb2.querySelector('.cdm');
      if (sbar) sbar.style.width = Math.min(100, (srem / (GOD_POW_CD.shock || 1)) * 100) + '%';
    }
    syncLifeZoomUI();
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
    var moving = per.moving > 0.000001;
    var actTxt = (per.jumpH || 0) > 0.0002 ? '점프 중' : (moving ? (per._run ? '달리는 중' : '걷는 중') : (per.isLeader ? '결단 대기' : '쉬는 중'));
    set('#phAct', actTxt);
    var hp = $('#phHp'); if (hp) hp.style.width = Math.max(0, Math.round(per.hp / per.hpMax * 100)) + '%';
    var md = $('#phMood'); if (md) md.style.width = Math.round(per.mood) + '%';
    set('#phMoney', Math.round(per.money).toLocaleString());
    $$('.ph-leader').forEach(function (b) { b.classList.toggle('hide', !per.isLeader); });
    $$('.ph-civ').forEach(function (b) { b.classList.toggle('hide', !!per.isLeader); });
    syncLifeZoomUI();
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

  function canStandAt(st, p, lat, lon, fly, skipBuilding) {
    if (lat < -1.42 || lat > 1.42) return false;
    if (fly) return true;
    var surf = SIM.ensureSurface(p);
    var sea = p.sea || 0;
    var sd = SIM.sample(surf, lat, lon);
    if (sea > 0.008 && sd.h < sea + 0.006) return false;
    if (sd.h - sea > 0.80) return false;
    var d = 0.0032, ca = Math.max(0.25, Math.cos(lat));
    var hn = SIM.sample(surf, U.clamp(lat + d, -1.5, 1.5), lon).h;
    var hs = SIM.sample(surf, U.clamp(lat - d, -1.5, 1.5), lon).h;
    var he = SIM.sample(surf, lat, lon + d / ca).h;
    var hw = SIM.sample(surf, lat, lon - d / ca).h;
    var gN = (hn - hs) / (2 * d), gE = (he - hw) / (2 * d);
    if (Math.sqrt(gN * gN + gE * gE) > 44) return false;
    if (!skipBuilding && RC2D && RC2D.blockedAt && RC2D.blockedAt(st, p, lat, lon)) return false;
    return true;
  }

  function moveLife(ent, inp, dist, p, fly) {
    var sy = Math.sin(ORB.yaw), cy = Math.cos(ORB.yaw);
    var ce = -sy * inp.y + cy * inp.x;
    var cn = cy * inp.y + sy * inp.x;
    var lat0 = ent.lat, lon0 = ent.lon;
    var movedTot = 0, lastE = 0, lastN = 0;
    var steps = fly ? 1 : Math.max(1, Math.ceil(dist / 0.0022));
    var sd = dist / steps;
    for (var s = 0; s < steps; s++) {
      var cLat = ent.lat, cLon = ent.lon;
      var dLat = cn * sd;
      var dLon = ce * sd / Math.max(0.22, Math.cos(cLat));
      var latC = U.clamp(cLat + dLat, -1.42, 1.42), lonC = normLon(cLon + dLon);
      var ok = false, nLat = cLat, nLon = cLon;
      var inBld = (!fly && RC2D && RC2D.blockedAt) ? RC2D.blockedAt(st, p, cLat, cLon) : false;
      if (canStandAt(st, p, latC, lonC, fly, inBld)) { ok = true; nLat = latC; nLon = lonC; }
      else if (Math.abs(dLat) > 1e-7 && canStandAt(st, p, U.clamp(cLat + dLat, -1.42, 1.42), cLon, fly, inBld)) {
        ok = true; nLat = U.clamp(cLat + dLat, -1.42, 1.42);
      } else if (Math.abs(dLon) > 1e-7 && canStandAt(st, p, cLat, normLon(cLon + dLon), fly, inBld)) {
        ok = true; nLon = normLon(cLon + dLon);
      } else if (Math.abs(dLat) > 1e-7 && canStandAt(st, p, U.clamp(cLat + dLat * 0.45, -1.42, 1.42), cLon, fly, inBld)) {
        ok = true; nLat = U.clamp(cLat + dLat * 0.45, -1.42, 1.42);
      } else if (Math.abs(dLon) > 1e-7 && canStandAt(st, p, cLat, normLon(cLon + dLon * 0.45), fly, inBld)) {
        ok = true; nLon = normLon(cLon + dLon * 0.45);
      }
      if (!ok) break;
      var e = (nLon - cLon) * Math.cos(cLat), n = (nLat - cLat);
      movedTot += Math.hypot(e, n);
      lastE = e; lastN = n;
      ent.lat = nLat; ent.lon = nLon;
    }
    if (movedTot > 1e-7) {
      ent._faceYaw = Math.atan2(lastE, -lastN);
      return { moved: movedTot, yaw: ent._faceYaw };
    }
    return { moved: 0, yaw: ent._faceYaw || 0 };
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
    // 근접 3D 카메라에서는 주민이 화면을 너무 빠르게 지나가 클릭이 어렵지 않도록 보행 속도를 완만하게
    var lifeDt = dts;
    if (VIEW.dist < 1.16) lifeDt = dts * (isLifeMode() ? 0.62 : 0.42);
    if (p._people && p._people.length) LIFE.update(st, p, lifeDt, now);
    var av = isAvatarOn() && st.avatar.planetId === p.id ? st.avatar : null;
    var pos = isPossessOn() && st.possess.planetId === p.id ? LIFE.personById(p, st.possess.personId) : null;
    var inp = readInput();
    var run = !!keys.shift || !!ORB.run;
    if (av) {
      av.t = (av.t || 0) + dts;
      if (inp.m > 0.05) {
        LOOK.until = 0;
        var sp = (run ? 0.115 : 0.068) * (av.flying ? 2.2 : 1) * (1 + Math.min(1.0, ((av.size || 1) - 1) * 0.07));
        var resA = moveLife(av, inp, sp * inp.m * dts, p, !!av.flying);
        av.moving = resA.moved; av._run = run;
        if (resA.moved > 1e-7 && (av.size || 1) >= 3) {
          av.stepT = (av.stepT || 0) + dts;
          var stepInt = Math.max(0.30, 0.62 - ((av.size || 1) - 3) * 0.02);
          if (av.stepT >= stepInt) {
            av.stepT = 0;
            LIFE.stompStep(st, p);
            shake(4 + Math.min(16, (av.size || 1) * 1.3), 0.3);
            U.audio.play('boom');
          }
        }
      } else { av.moving = 0; }
    } else if (pos) {
      if (inp.m > 0.05) {
        LOOK.until = 0;
        var spP = run ? 0.072 : 0.038;
        var resP = moveLife(pos, inp, spP * inp.m * dts, p, false);
        pos.moving = resP.moved;
        pos._run = run;
        pos.moveT = resP.moved > 1e-7 ? 0 : (pos.moveT || 0) + dts;
      } else {
        pos.moving = 0;
        pos.moveT = (pos.moveT || 0) + dts;
      }
      if ((pos.jumpH || 0) > 0 || (pos.jumpV || 0) > 0) {
        pos.jumpV = (pos.jumpV || 0) - 0.58 * dts;
        pos.jumpH = (pos.jumpH || 0) + pos.jumpV * dts;
        if (pos.jumpH <= 0) { pos.jumpH = 0; pos.jumpV = 0; }
      }
    }
  }

  function syncFocus() {
    if (VIEW.level === 'planet' && VIEW.pid && isLifeMode()) {
      var ref = SIM.planetRef(st, VIEW.pid);
      if (!ref) { VIEW.focus = null; return; }
      var lat = 0, lon = 0, jumpH = 0, size = 1, fly = false;
      if (isPossessOn() && st.possess.planetId === VIEW.pid) {
        var per = LIFE.personById(ref.p, st.possess.personId);
        if (per) { lat = per.lat; lon = per.lon; jumpH = per.jumpH || 0; }
      } else if (isAvatarOn() && st.avatar.planetId === VIEW.pid) {
        lat = st.avatar.lat; lon = st.avatar.lon; size = st.avatar.size || 1; fly = !!st.avatar.flying;
        jumpH = fly ? cityRcNear(ref.p, lat, lon) * 0.10 * Math.min(5, size) : 0;
      }
      VIEW.focus = { lat: lat, lon: lon, yaw: ORB.yaw, pitch: ORB.pitch, dist: TG.dist, jumpH: jumpH, size: size, fly: fly, mode: isPossessOn() ? 'possess' : 'god' };
    } else if (VIEW.level === 'planet' && VIEW.pid && VIEW.dist < 1.6) {
      // 행성 근접 확대: 초점 지점 주위를 자유 카메라(요 360°·피치)로 도는 '근접 궤도' 시점
      VIEW.focus = { lat: U.clamp(VIEW.pitch, -1.32, 1.32), lon: normLon(-Math.PI / 2 - (VIEW.spin || 0)), yaw: ORB.yaw, pitch: ORB.pitch, dist: VIEW.dist, jumpH: 0, size: 1, fly: false, mode: 'orbit' };
    } else VIEW.focus = null;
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
      '<b>' + c.name + '</b><span class="cv-sub">' + sp.icon + ' ' + sp.name + '</span>' +
      '<span class="dip ' + di.code + '">' + di.icon + ' ' + di.label + '</span></div>' +
      '<div class="cv-era" style="margin-top:4px;display:flex;gap:4px;flex-wrap:wrap;align-items:center">' + U.eraBadgeHtml(st, c, { long: true }) +
      '<span class="erab ' + U.eraOf(c).cls + '">' + (U.kard(st, c) ? U.kard(st, c).tname : '') + '</span></div>' +
      '<div class="cv-kbar" style="height:6px;border-radius:3px;background:rgba(255,255,255,.1);overflow:hidden;margin:5px 0 2px"><i style="display:block;height:100%;border-radius:3px;background:linear-gradient(90deg,#7fe6ff,#a98bff 55%,#e9c583);width:' + Math.round((U.kard(st, c) ? Math.min(1, U.kard(st, c).k / 3.0) : 0) * 100) + '%"></i></div>' +
      '<div style="font-size:8.5px;color:#8fa0c0;margin-bottom:5px">카르다쉬프 척도 ' + (U.kard(st, c) ? 'K' + U.kard(st, c).k.toFixed(2) + '형 · ' + U.kard(st, c).tname : '-') + '</div>' +
      '<div class="cv-loc">' + (ref ? ref.gal.name + ' › ' + ref.sys.name + ' › ' + ref.p.name : '') + ' · ' + (c.earthNation ? '국가' : '문명') + '</div>' +
      '<div class="cv-grid">인구 <b>' + U.fmt(c.pop) + '</b> · 발전도 <b>' + Math.round(c.tech * 100) + '%</b> · 영토 <b>' + (mine ? mine.share.toFixed(1) : '0') + '%</b> · 번영도 <b>' + Math.round(c.prosperity) + '</b></div>' +
      barRow('신앙심', c.faith, 'g2') + barRow('공포도', c.fear, 'red') + barRow('분노', c.anger || 0, 'orange') +
      '<div class="cv-policy">정책: ' + ({ tax: '💰 세금', welfare: '💝 복지', balance: '⚖ 균형' }[c.policy] || '균형') + (leader ? ' · 👑 ' + leader.name + ' ' + leader.title : '') + '</div>' +
      (leader ? '<button class="cv-leader">👑 ' + leader.name + ' ' + leader.title + ' — 지도자 빙의</button>' : '');
    if (leader) {
      var btn = d.querySelector('.cv-leader');
      btn.addEventListener('click', function (e) { e.stopPropagation(); focusPerson(leader.id, p.id); });
    }
    var bmBtn = document.createElement('button');
    bmBtn.className = 'bstar' + (isBookmarked(c.id) ? ' on' : '');
    bmBtn.setAttribute('data-bm', c.id);
    bmBtn.title = '즐겨찾기';
    bmBtn.textContent = isBookmarked(c.id) ? '★' : '☆';
    bmBtn.style.marginLeft = '0';
    bmBtn.addEventListener('click', function (e) { e.stopPropagation(); toggleBookmark(c.id); refreshSheet(); });
    var hd = d.querySelector('.cv-hd'); if (hd) hd.appendChild(bmBtn);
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
        '<div class="n2">' + SPEC_ICON(c.species) + ' ' + DATA.STAGES[c.stage].name + ' · ' + (U.kard(st, c) ? U.kard(st, c).short + ' · ' : '') + U.fmt(c.pop) + '명 · 영토 ' + s.cells + '칸' +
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
    var eras = {}; list.forEach(function (c) { eras[c.stage] = (eras[c.stage] || 0) + 1; });
    var ehtml = ''; for (var ee = 0; ee < 6; ee++) if (eras[ee]) ehtml += '<span style="margin-left:4px">' + DATA.STAGES[ee].icon + ' ' + DATA.STAGES[ee].name + ' <b>' + eras[ee] + '</b></span>';
    head.innerHTML = '<span>' + (st.godName || '신') + '의 세계</span><b>' + list.length + '개 문명 · 우주시대 ' + nSpace + '</b>' + (ehtml ? '<div style="flex-basis:100%;font-size:8.5px;color:#8fa0c0;padding-top:3px">' + ehtml + '</div>' : '');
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
        '<span class="st">' + U.eraBadgeHtml(st, c) + '</span>' +
        '<span class="sub">' + U.fmt(c.pop) + '</span>';
      row.addEventListener('click', function () {
        focusCiv(c.id);
      });
      var bm = document.createElement('button');
      bm.className = 'bstar' + (isBookmarked(c.id) ? ' on' : '');
      bm.setAttribute('data-bm', c.id);
      bm.title = '즐겨찾기';
      bm.textContent = isBookmarked(c.id) ? '★' : '☆';
      bm.addEventListener('click', function (e) { e.stopPropagation(); toggleBookmark(c.id); refreshSheet(); });
      row.appendChild(bm);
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
          '<span class="st">' + U.eraBadgeHtml(st, c, { kShort: true }) + '</span><span class="sub">' + U.fmt(c.pop) + '명 · 영토 ' + stt.share.toFixed(1) + '%</span>';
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
    var filters = [
      { id: 'all', name: '전체' }, { id: 'goal', name: '🏆 목표' }, { id: 'create', name: '✨ 창조' }, { id: 'war', name: '⚔ 전쟁' },
      { id: 'disaster', name: '☄ 재앙' }, { id: 'space', name: '🚀 우주' }, { id: 'myth', name: '🌌 신화' }
    ];
    var bar = document.createElement('div');
    bar.className = 'logf';
    filters.forEach(function (f) {
      var b = document.createElement('button');
      b.className = 'lf' + (logFilter === f.id ? ' on' : '');
      b.textContent = f.name;
      b.addEventListener('click', function () { logFilter = f.id; var sb = $('#sheetBody'); if (sb) sb.innerHTML = ''; renderLog(sb); });
      bar.appendChild(b);
    });
    box.appendChild(bar);
    var all = st.log || [];
    var log = all.filter(function (l) { return logFilter === 'all' || (l.kind || '') === logFilter; }).slice().reverse();
    var sum = document.createElement('div');
    sum.className = 'logsum';
    sum.textContent = '기록 ' + log.length + '줄' + (logFilter !== 'all' ? ' / 전체 ' + all.length + '줄' : '') + ' · 문명 이름을 누르면 바로 이동합니다';
    box.appendChild(sum);
    if (!log.length) {
      var emp = document.createElement('div');
      emp.className = 'empty';
      emp.textContent = logFilter === 'all' ? '연대기가 아직 비어 있습니다.' : '이 분류의 기록이 아직 없습니다.';
      box.appendChild(emp);
      return;
    }
    log.slice(0, 80).forEach(function (l) {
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
      '<div class="kv" style="display:block;line-height:1.72;color:#b9c8e0;font-size:10.5px">' +
      '<b style="color:#ffe6a8">우주 → 은하 → 항성계 → 행성</b><br>은하를 누르면 항성계들이 펼쳐지고, 항성계를 누르면 태양과 행성들이 도는 모습이 보입니다. 행성을 누르면 3D 구체 표면에 착륙합니다.<br><br>' +
      '<b style="color:#ffe6a8">🧭 빠른 이동</b> : ☀ 태양계 · 🌍 지구 · 👑 대표 문명으로 한 번에. 이름으로 문명·국가·행성을 검색하고 ★ 즐겨찾기를 저장합니다.<br><br>' +
      '<b style="color:#ffe6a8">☀ 우리 태양계</b> : 은하수 안에 수성·금성·지구(달)·화성·목성(대적점)·토성(고리)·천왕성·해왕성이 실제처럼 돕니다.<br><br>' +
      '<b style="color:#ffe6a8">✨ 신 강림</b> : 행성의 ✨ 신 강림 버튼으로 신의 몸이 되어 내려옵니다. ×1/×4/×12 크기, 축복·치유·번개·충격파(쿨타임 표시), WASD·왼쪽 터치 이동, F 비행. ⏏ 버튼으로 해제.<br><br>' +
      '<b style="color:#ffe6a8">🧍 빙의</b> : 주민을 누르면 나오는 <b>이 사람으로 살아가기</b>로 그 사람의 하루를 살아갑니다. 지도자는 연설·세금/복지·외교·전쟁까지 직접 결단합니다. ⏏ 빙의 해제로 복귀.<br><br>' +
      '<b style="color:#ffe6a8">드래그</b> : 행성 회전 (표면이 손끝을 따라옵니다) / 우주 시점 회전<br>' +
      '<b style="color:#ffe6a8">핀치 · 휠 · +/−</b> : 확대·축소 — 천천히, 최대까지 줄인 뒤 계속 줄이면 항성계 → 은하 → 우주로 물러납니다<br>' +
      '<b style="color:#ffe6a8">🏳️ 국가와 영토</b> : 행성 표면에 나라별 색 영토·국경선·수도 별표·국명이 보입니다. 시간이 지나면 개척과 전쟁으로 국경이 변하고, 나라가 합병되기도 합니다. 지구에는 대한민국을 비롯한 10개 나라가 살고 있습니다.<br>' +
      '<b style="color:#ffe6a8">권능</b> : 아래 팔레트에서 고르고 땅을 누르기 (브러시 권능은 드래그). ⚔️ 정복은 누른 나라가 이웃을 침략하게 합니다.<br>' +
      '<b style="color:#ffe6a8">배속 · 일시정지</b> : 상단 ❚❚ / 1× / 2× / 5×, 스페이스로 정지 — 멈춘 동안 화면 아래 <b>일시정지</b> 배지를 눌러도 계속됩니다.<br>' +
      '<b style="color:#ffe6a8">업적 · 연대기</b> : 업적 탭에서 16가지 발자취를 모으고, 연대기 탭에서 분류별 기록을 따라갑니다. 이 세계에는 엔딩이 없습니다.<br><br>' +
      '<b style="color:#ffe6a8">키보드</b> : Space 정지 · +/− 확대 · 1~9 권능 · Esc 위로 / 해제<br><br>' +
      '<b style="color:#ffe6a8">신성력</b> : 시간이 지나면 스스로 회복됩니다. 목표를 이루면 보너스.<br><br>' +
      '진행 상황은 자동으로 저장됩니다.' +
      '</div>';
    var b = document.createElement('button');
    b.className = 'go';
    b.style.marginTop = '12px';
    b.textContent = '신의 이름 바꾸기';
    b.addEventListener('click', function () { showModal(); $('#godName').value = st.godName || ''; });
    box.appendChild(b);
    var bo = document.createElement('button');
    bo.className = 'go';
    bo.style.cssText = 'margin-top:8px;background:rgba(127,230,255,.12);color:#c8f2ff;box-shadow:none;border:1px solid rgba(127,230,255,.45)';
    bo.textContent = '🧭 조작 안내 다시 보기';
    bo.addEventListener('click', function () { closeSheet(); showOnboard(); });
    box.appendChild(bo);
    var b2 = document.createElement('button');
    b2.className = 'go';
    b2.style.cssText = 'margin-top:8px;background:rgba(255,255,255,.08);color:#c9d6ec;box-shadow:none;border:1px solid rgba(255,255,255,.12)';
    b2.textContent = '새 우주 창조 (처음부터)';
    b2.addEventListener('click', function () {
      openConfirm('새 우주를 창조할까요?', '지금까지 만든 문명·국가·연대기·업적과 저장된 진행이 모두 사라지고 처음부터 다시 시작합니다.', '🗑 새 우주 창조', function () {
        RESETTING = true;
        try { localStorage.removeItem(SKEY); localStorage.removeItem('universe-god-save-v4'); } catch (e) { }
        location.reload();
      });
    });
    box.appendChild(b2);
  }

  /* ================= 즐겨찾기 · 업적 · 빠른 이동 ================= */
  function loadBookmarks() {
    try { var a = JSON.parse(localStorage.getItem(BMKEY) || '[]'); return Array.isArray(a) ? a : []; } catch (e) { return []; }
  }
  var bookmarks = loadBookmarks();
  function isBookmarked(id) { return bookmarks.indexOf(id) >= 0; }
  function toggleBookmark(id) {
    var i = bookmarks.indexOf(id);
    var c = SIM.civ(st, id);
    if (i >= 0) { bookmarks.splice(i, 1); toast('☆ 즐겨찾기에서 뺐습니다'); }
    else { bookmarks.push(id); toast('★ ' + ((c && c.name) || '문명') + ' 을(를) 즐겨찾기에 저장'); }
    try { localStorage.setItem(BMKEY, JSON.stringify(bookmarks)); } catch (e) { }
    U.audio.play('tap');
  }

  function achList() {
    var f = st.flags || {};
    var visitedN = 0;
    for (var k in (st.visited || {})) if (st.visited[k]) visitedN++;
    var mineN = st.civs.filter(function (c) { return c.alive && c.mine; }).length;
    var anySpace = st.civs.some(function (c) { return c.alive && c.stage >= 5; });
    return [
      { id: 'first_civ', icon: '🌱', name: '첫 창조', desc: '새 문명을 창조했다', on: mineN >= 1 },
      { id: 'creator3', icon: '🧬', name: '세 종족의 아버지', desc: '서로 다른 문명을 3개 이상 창조했다', on: mineN >= 3 },
      { id: 'traveler', icon: '🚀', name: '성간 여행자', desc: '서로 다른 은하 3곳을 탐험했다', on: visitedN >= 3 },
      { id: 'descend', icon: '✨', name: '강림', desc: '신의 모습으로 행성에 내려섰다', on: !!f.god },
      { id: 'possess', icon: '🧍', name: '빙의', desc: '누군가의 인생으로 살아봤다', on: !!f.poss },
      { id: 'leader', icon: '👑', name: '왕좌에 앉다', desc: '지도자로 빙의해 결단을 내렸다', on: !!f.leaderPoss },
      { id: 'giant', icon: '🗿', name: '거인의 발걸음', desc: '신을 ×4 거인으로 키웠다', on: !!f.giant },
      { id: 'colossal', icon: '🌋', name: '초거대 신', desc: '×12 초거대 신이 되었다', on: !!f.colossal },
      { id: 'shock', icon: '💥', name: '천지개벽', desc: '신 강림 상태에서 충격파를 일으켰다', on: !!f.shock },
      { id: 'bless', icon: '🌟', name: '축복의 손길', desc: '문명에 축복을 내렸다', on: !!(st.objDone && st.objDone.bless) },
      { id: 'disaster', icon: '☄️', name: '하늘의 재앙', desc: '재앙 권능을 내렸다', on: !!(st.objDone && st.objDone.disaster) },
      { id: 'terrain', icon: '⛰️', name: '대지를 빚다', desc: '권능으로 대륙·바다·산맥을 바꿨다', on: !!f.terrain },
      { id: 'conquer', icon: '🏴', name: '정복자', desc: '⚔️ 정복으로 전쟁을 일으켰다', on: !!f.conquer },
      { id: 'space', icon: '🛰️', name: '우주 시대', desc: '문명을 우주 시대로 이끌었다', on: anySpace && !!(st.objDone && st.objDone.space) },
      { id: 'war', icon: '⚔️', name: '성간 전쟁', desc: '전쟁이나 식민지를 목격했다', on: !!(st.objDone && st.objDone.war) || st.wars >= 1 || st.colonies >= 1 },
      { id: 'sandbox', icon: '♾️', name: '샌드박스의 신', desc: '여기엔 엔딩이 없다 — 업적 12개를 달성했다', on: false }
    ];
  }

  function checkAch() {
    if (!st) return;
    st.ach = st.ach || {};
    var list = achList();
    var newly = [];
    var n = 0;
    for (var i = 0; i < list.length; i++) {
      var a = list[i];
      if (a.id === 'sandbox') continue;
      if (a.on && !st.ach[a.id]) { st.ach[a.id] = 1; newly.push(a); }
      if (st.ach[a.id]) n++;
    }
    if (n >= 12 && !st.ach.sandbox) { st.ach.sandbox = 1; newly.push(list[list.length - 1]); }
    if (newly.length) {
      st.achDirty = true;
      for (var j = 0; j < newly.length; j++) {
        SIM.log(st, '🏅 업적 달성 : ' + newly[j].name + ' — ' + newly[j].desc, 'goal');
        st.goalToast = '업적 · ' + newly[j].name;
      }
    }
  }

  function renderAch(box) {
    var list = achList();
    var unlocked = 0;
    list.forEach(function (a) { if (a.on || (st.ach && st.ach[a.id])) unlocked++; });
    var hd = document.createElement('div');
    hd.className = 'ach-hd';
    hd.innerHTML = '<span>' + escHtml(st.godName || '신') + '의 발자취</span><b>' + unlocked + ' / ' + list.length + ' 달성</b>';
    box.appendChild(hd);
    var bar = document.createElement('div');
    bar.className = 'ach-bar';
    bar.innerHTML = '<i style="width:' + Math.round(unlocked / Math.max(1, list.length) * 100) + '%"></i>';
    box.appendChild(bar);
    list.forEach(function (a) {
      var on = !!a.on || !!(st.ach && st.ach[a.id]);
      var row = document.createElement('div');
      row.className = 'ach-row' + (on ? ' on' : '');
      row.setAttribute('data-ach', a.id);
      row.innerHTML = '<div class="ai">' + a.icon + '</div><div class="at"><div class="an">' + a.name + '</div><div class="ad">' + a.desc + '</div></div>' + (on ? '<span class="stmp">달성</span>' : '');
      box.appendChild(row);
    });
    var tip = document.createElement('div');
    tip.className = 'ntip';
    tip.textContent = '이 세계에는 엔딩이 없습니다. 발자취는 진행 저장과 함께 자동으로 기록됩니다.';
    box.appendChild(tip);
  }

  function topCiv(st2) {
    var top = null;
    st2.civs.forEach(function (c) { if (c.alive && (!top || c.pop > top.pop)) top = c; });
    return top;
  }
  function highlightName(name, q) {
    var safe = escHtml(name);
    if (!q) return safe;
    var idx = name.toLowerCase().indexOf(q.toLowerCase());
    if (idx < 0) return safe;
    return escHtml(name.slice(0, idx)) + '<mark>' + escHtml(name.slice(idx, idx + q.length)) + '</mark>' + escHtml(name.slice(idx + q.length));
  }
  function jumpCivRow(c, q) {
    var ref = SIM.planetRef(st, c.planetId);
    var row = document.createElement('div');
    row.className = 'jump-row';
    row.setAttribute('data-civ', c.id);
    row.innerHTML = '<span class="ic">' + (c.earthNation ? '🏳️' : SPEC_ICON(c.species)) + '</span>' +
      '<span class="nm">' + highlightName(c.name, q) + '</span>' +
      '<span class="tag">' + U.eraBadgeHtml(st, c) + '</span>' +
      '<span class="sub">' + (ref ? escHtml(ref.p.name) + ' · ' : '') + U.fmt(c.pop) + '</span>';
    row.addEventListener('click', function () { focusCiv(c.id); });
    return row;
  }
  function fillJumpRes(box, q) {
    var resEl = box.querySelector('#jumpRes'); if (!resEl) return;
    resEl.innerHTML = '';
    q = (q || '').trim();
    if (!q) {
      if (jumpEra >= 0) {
        var etxt = '시대 문명 · ' + DATA.STAGES[jumpEra].icon + ' ' + DATA.STAGES[jumpEra].name;
        var elist = st.civs.filter(function (c) { return c.alive && (c.stage | 0) === jumpEra; }).sort(function (a, b) { return b.pop - a.pop; });
        var secE = document.createElement('div'); secE.className = 'jump-sec'; secE.textContent = etxt + ' (' + elist.length + ')'; resEl.appendChild(secE);
        if (!elist.length) { var em = document.createElement('div'); em.className = 'jump-empty'; em.textContent = '이 시대의 문명이 없습니다.'; resEl.appendChild(em); return; }
        elist.slice(0, 30).forEach(function (c) { resEl.appendChild(jumpCivRow(c, '')); });
        return;
      }
      var sec = document.createElement('div'); sec.className = 'jump-sec'; sec.textContent = '가장 큰 문명 8'; resEl.appendChild(sec);
      st.civs.filter(function (c) { return c.alive; }).sort(function (a, b) { return b.pop - a.pop; }).slice(0, 8).forEach(function (c) { resEl.appendChild(jumpCivRow(c, '')); });
      return;
    }
    var ql = q.toLowerCase();
    var out = [];
    st.civs.forEach(function (c) {
      if (c.alive && c.name.toLowerCase().indexOf(ql) >= 0) out.push({ k: 'civ', c: c, score: 1e13 + c.pop });
    });
    st.galaxies.forEach(function (gal) {
      if (gal.name.toLowerCase().indexOf(ql) >= 0) out.push({ k: 'gal', gal: gal, score: 1e16 });
      gal.systems.forEach(function (sy) {
        if (sy.name.toLowerCase().indexOf(ql) >= 0) out.push({ k: 'sys', sy: sy, gal: gal, score: 1e14 });
        sy.planets.forEach(function (pl) {
          if (pl.name.toLowerCase().indexOf(ql) >= 0) out.push({ k: 'pla', pl: pl, sy: sy, gal: gal, score: 1e12 + pl.civs.length * 1e9 + pl.radius });
        });
      });
    });
    out.sort(function (a, b) { return b.score - a.score; });
    if (!out.length) { var e = document.createElement('div'); e.className = 'jump-empty'; e.textContent = '「' + q + '」와 맞는 문명·국가·행성·항성계가 없습니다.'; resEl.appendChild(e); return; }
    var sec2 = document.createElement('div'); sec2.className = 'jump-sec'; sec2.textContent = '검색 결과 ' + out.length + '건'; resEl.appendChild(sec2);
    out.slice(0, 18).forEach(function (o) {
      if (o.k === 'civ') { resEl.appendChild(jumpCivRow(o.c, q)); return; }
      var row = document.createElement('div'); row.className = 'jump-row';
      if (o.k === 'gal') {
        row.innerHTML = '<span class="ic">🌌</span><span class="nm">' + highlightName(o.gal.name, q) + '</span><span class="tag">은하</span><span class="sub">' + o.gal.typeName + '</span>';
        row.addEventListener('click', function () { closeSheet(); enterGalaxy(o.gal.id); });
      } else if (o.k === 'sys') {
        row.innerHTML = '<span class="ic">☀</span><span class="nm">' + highlightName(o.sy.name, q) + '</span><span class="tag">항성계</span><span class="sub">' + o.gal.name + ' · 행성 ' + o.sy.planets.length + '</span>';
        row.addEventListener('click', function () { closeSheet(); enterSystem(o.sy.id); });
      } else {
        var aliveC = null;
        o.pl.civs.forEach(function (cid) { var cc = SIM.civ(st, cid); if (cc && cc.alive && (!aliveC || cc.pop > aliveC.pop)) aliveC = cc; });
        row.innerHTML = '<span class="ic">🪐</span><span class="nm">' + highlightName(o.pl.name, q) + '</span><span class="tag">행성</span><span class="sub">' + (aliveC ? '🏳️ ' + escHtml(aliveC.name) : escHtml(o.gal.name) + ' › ' + escHtml(o.sy.name)) + '</span>';
        row.addEventListener('click', function () { closeSheet(); enterPlanet(o.pl.id); });
      }
      resEl.appendChild(row);
    });
  }
  function renderJump(box) {
    var sol = st.galaxies[0] && st.galaxies[0].systems[0];
    var canGod = false;
    if (VIEW.level === 'planet' && VIEW.pid) {
      var rf = SIM.planetRef(st, VIEW.pid);
      if (rf) canGod = rf.p.civs.some(function (cid) { var cc = SIM.civ(st, cid); return cc && cc.alive; });
    }
    if (!canGod && st.earthId) {
      // 어느 화면에서든 한 번에 지구로 내려가 신 강림 (스토어 홍보 화면 4탭 경로용)
      var erf = SIM.planetRef(st, st.earthId);
      if (erf) canGod = erf.p.civs.some(function (cid) { var cc = SIM.civ(st, cid); return cc && cc.alive; });
    }
    var presets = document.createElement('div');
    presets.className = 'jump-chips';
    function chip(icon, label, cls, fn) {
      var b = document.createElement('button'); b.className = 'jchip ' + (cls || ''); b.textContent = icon + ' ' + label;
      b.addEventListener('click', fn); presets.appendChild(b); return b;
    }
    var c1 = chip('☀', '태양계', '', function () { if (sol) { closeSheet(); enterSystem(sol.id); } }); c1.setAttribute('data-jump', 'sol');
    var c2 = chip('🌍', '지구', '', function () { if (st.earthId) { closeSheet(); enterPlanet(st.earthId); } }); c2.setAttribute('data-jump', 'earth');
    var c3 = chip('👑', '대표 문명', '', function () { var t = topCiv(st); if (t) focusCiv(t.id); }); c3.setAttribute('data-jump', 'topciv');
    var onPlanetNow = VIEW.level === 'planet' && !!VIEW.pid;
    var c4 = chip('✨', canGod ? '신으로 내려가기' : '신으로 내려가기 · 행성에서', 'gold' + (canGod ? '' : ' no'), function () {
      if (!canGod) { warn('행성에 착륙하면 신으로 내려갈 수 있습니다'); return; }
      closeSheet();
      if (onPlanetNow) { enterGodMode(); return; }
      if (st.earthId) {
        enterPlanet(st.earthId);
        setTimeout(function () { if (VIEW.level === 'planet' && VIEW.pid && !isLifeMode()) enterGodMode(); }, 700);
      }
    });
    c4.id = 'jumpGod'; c4.setAttribute('data-jump', 'god');
    box.appendChild(presets);
    // v12: 시대별 문명 수 요약 · 클릭하면 해당 시대로 바로 찾아가기
    var cnt = [0, 0, 0, 0, 0, 0];
    st.civs.forEach(function (c) { if (c.alive) cnt[U.clamp(c.stage | 0, 0, 5)]++; });
    var erSec = document.createElement('div'); erSec.className = 'jump-sec'; erSec.textContent = '시대별 문명 (탭하면 그 시대로 이동)'; box.appendChild(erSec);
    var eChips = document.createElement('div'); eChips.className = 'jump-chips'; eChips.id = 'jumpEraChips';
    var allB = document.createElement('button'); allB.className = 'jchip' + (jumpEra < 0 ? ' gold' : ''); allB.textContent = '전체 ' + cnt.reduce(function (a, b) { return a + b; }, 0);
    allB.addEventListener('click', function () { jumpEra = -1; refreshSheet(); }); eChips.appendChild(allB);
    for (var ei = 0; ei < 6; ei++) {
      (function (e2) {
        var b = document.createElement('button'); b.className = 'jchip' + (jumpEra === e2 ? ' gold' : '') + (cnt[e2] ? '' : ' no'); b.setAttribute('data-era', e2);
        b.textContent = DATA.STAGES[e2].icon + ' ' + DATA.STAGES[e2].name + ' ' + cnt[e2];
        b.addEventListener('click', function () { jumpEra = (jumpEra === e2 ? -1 : e2); refreshSheet(); });
        eChips.appendChild(b);
      })(ei);
    }
    box.appendChild(eChips);
    var sh = document.createElement('div'); sh.className = 'jump-sec'; sh.textContent = '검색'; box.appendChild(sh);
    var inp = document.createElement('input');
    inp.className = 'jump-search'; inp.id = 'jumpSearch'; inp.type = 'search';
    inp.placeholder = '문명·국가·행성·항성계 이름 검색'; inp.maxLength = 24; inp.autocomplete = 'off';
    inp.value = jumpQ;
    inp.addEventListener('input', function () { jumpQ = inp.value; fillJumpRes(box, jumpQ); });
    box.appendChild(inp);
    var bmAlive = bookmarks.filter(function (id) { var c = SIM.civ(st, id); return c && c.alive; });
    var bh = document.createElement('div'); bh.className = 'jump-sec'; bh.textContent = '★ 즐겨찾기 ' + bmAlive.length; box.appendChild(bh);
    if (bmAlive.length) {
      bmAlive.forEach(function (id) {
        var c = SIM.civ(st, id);
        var row = jumpCivRow(c, '');
        var rm = document.createElement('button'); rm.className = 'bstar on'; rm.textContent = '★'; rm.title = '즐겨찾기 해제';
        rm.addEventListener('click', function (e) { e.stopPropagation(); toggleBookmark(id); refreshSheet(); });
        row.appendChild(rm);
        box.appendChild(row);
      });
    } else {
      var bme = document.createElement('div'); bme.className = 'jump-empty'; bme.style.padding = '6px 4px 8px'; bme.textContent = '문명 목록에서 ☆ 를 누르면 여기에 저장됩니다.'; box.appendChild(bme);
    }
    var resEl = document.createElement('div'); resEl.id = 'jumpRes'; box.appendChild(resEl);
    fillJumpRes(box, jumpQ);
  }

  /* ================= 루프 ================= */
  var RENDER_FAILS = 0;
  function loopErr(tag, e) {
    if (!frame['_' + tag]) { frame['_' + tag] = 1; try { console.error(tag, e); } catch (e2) { } }
  }
  function frame(now) {
    // v13: 다음 프레임을 가장 먼저 예약한다. 어느 구역에서 예외가 나도 그리기 루프가 죽지 않는다.
    U.raf(frame);
    try { frameBody(now); } catch (e) { loopErr('frame', e); }
  }
  function frameBody(now) {
    var dt = (now - last) / 1000;
    if (!(dt > 0)) dt = 0.016;
    last = now;
    try { tuneQuality(now, dt); } catch (eq) { }
    var dts = Math.min(0.1, dt);
    try { SIM.step(st, dts); } catch (eS) { loopErr('step', eS); }
    if (ZOOM.push > 0) ZOOM.push = Math.max(0, ZOOM.push - dts * ZOOM.decay);
    try { updateLifeFrame(dts, now); } catch (eL) { loopErr('life', eL); }
    // 시점 프리셋 부드러운 전환 + Q/Z 좌우 회전 (사용자가 돌린 각도를 되돌리지 않는다)
    if (VIEW_TWEEN && (isLifeMode() || (VIEW.level === 'planet' && TG.dist < 1.6))) {
      var tw = VIEW_TWEEN, ktw = Math.min(1, dts * 10);
      ORB.yaw += (tw.yaw - ORB.yaw) * ktw; ORB.pitch += (tw.pitch - ORB.pitch) * ktw;
      if (Math.abs(tw.yaw - ORB.yaw) < 0.003 && Math.abs(tw.pitch - ORB.pitch) < 0.003) { ORB.yaw = tw.yaw; ORB.pitch = tw.pitch; VIEW_TWEEN = null; }
    }
    if (keys.q || keys.z) {
      var rdir = (keys.z ? 1 : 0) - (keys.q ? 1 : 0);
      if (VIEW.level === 'planet' && (isLifeMode() || TG.dist < 1.6)) { ORB.yaw -= rdir * dts * 2.1; VIEW_TWEEN = null; LOOK.until = U.now() + 300; }
      else if (VIEW.level === 'planet') TG.spin -= rdir * dts * 0.45;
      else TG.yaw -= rdir * dts * 0.9;
    }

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

    try { syncFocus(); } catch (eF) { loopErr('focus', eF); }
    if (R.setView) R.setView(VIEW);
    try {
      R.render(st, VIEW, now / 1000, dts);
      RENDER_FAILS = 0;
    } catch (eR) {
      RENDER_FAILS++;
      if (RENDER_FAILS === 1) loopErr('render', eR);
      if (RENDER_FAILS >= 4) { if (useGL) switchTo2D(); RENDER_FAILS = 0; }
    }
    try { applyViewFx(dts); } catch (eV) { loopErr('fx', eV); }

    if (now - hudT > 140) {
      hudT = now;
      try {
        updateHUD(); updatePlabel(); updateEnterBadge();
        if (isAvatarOn()) updateGodHud();
        if (isPossessOn()) updatePossHud();
        if (sheetTab === 'log' && $('#sheet').classList.contains('open') && st.logDirty) {
          st.logDirty = false;
          var lb = $('#sheetBody'); if (lb) { lb.innerHTML = ''; renderLog(lb); }
        }
        if (sheetTab === 'ach' && $('#sheet').classList.contains('open') && st.achDirty) {
          st.achDirty = false;
          var ab = $('#sheetBody'); if (ab) { ab.innerHTML = ''; renderAch(ab); }
        }
        if (sheetTab === 'jump' && $('#sheet').classList.contains('open')) {
          var jg = $('#jumpGod');
          if (jg) {
            var cang = false;
            if (VIEW.level === 'planet' && VIEW.pid) { var rj = SIM.planetRef(st, VIEW.pid); if (rj) cang = rj.p.civs.some(function (cid) { var cc = SIM.civ(st, cid); return cc && cc.alive; }); }
            if (!cang && st.earthId) { var rej = SIM.planetRef(st, st.earthId); if (rej) cang = rej.p.civs.some(function (cid) { var cc = SIM.civ(st, cid); return cc && cc.alive; }); }
            jg.classList.toggle('no', !cang);
          }
        }
      } catch (eH) { loopErr('hud', eH); }
    }
    saveT += dts;
    if (saveT > 12) { saveT = 0; try { save(); } catch (eSv) { loopErr('save', eSv); } }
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
    showOnboard: showOnboard, hideOnboard: hideOnboard, openConfirm: openConfirm, closeConfirm: closeConfirm,
    toggleBookmark: toggleBookmark, isBookmarked: isBookmarked, bookmarks: function () { return bookmarks.slice(); },
    achList: achList, checkAch: checkAch, topCiv: topCiv, setLogFilter: function (f) { logFilter = f; },
    godCooldowns: function () { return { cd: GODCD, table: GOD_POW_CD }; },
    state: function () { return { selectedCiv: selectedCiv, selectedPerson: selectedPerson, keys: keys, joy: JOY, orb: ORB, focus: VIEW.focus, lookUntil: LOOK.until }; },
    picks: function () { return (useGL ? GL3D.screenPicks : RC2D.screenPicks) || []; },
    interactPoss: interactPoss, doJump: doJump, toggleRun: toggleRun, setLifeZoomPreset: setLifeZoomPreset, setLifeZoomFromSlider: setLifeZoomFromSlider, canStandAt: canStandAt
  };
})(window);
