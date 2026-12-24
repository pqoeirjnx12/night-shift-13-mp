/* 왜곡 — 게임 코어 (스토리 진행 · 6챕터 로직 · 추격/전투 · 멀티 동기화) */
(function () {
  const WG = (window.WG = window.WG || {});
  const U = WG.U, T = WG.T;
  const C = U.CELL;
  const G = (WG.G = {});

  const KEY_NAMES = { key_class: '교실 열쇠', key_corridor: '복도 열쇠', key_pool: '수영장 열쇠' };
  const LAST_CH = 6;

  G.phase = 'boot';
  G.ch = 1;
  G.t = 0;
  G.notes = [];
  G.keys = {};
  G.talismans = 0;
  G.ammo = 5;
  G.hp = 3;
  G.maxHp = 3;
  G.stamina = 1;
  G.exhausted = false;
  G.flashOn = true;
  G.items = [];
  G.enemies = [];
  G.allies = [];
  G.allyDown = {};        // 이번 런에서 끌려간 AI 동료 슬롯 — 리스폰·재시작해도 되살아나지 않는다
  G.doors = {};
  G.fx = { flicker: 1, flashFlicker: 1, danger: 0, blackout: 0, talismanT: 0, powerDip: 1 };
  G.warn = null;
  G.portalOpen = false;
  G.paused = false;
  G.projectiles = [];
  G.projN = 0;
  G.sealFx = [];
  G.hitstop = 0;
  G.ink = 0;
  G.gaze = 0;
  G.bossTipT = 0; 
  G.cfg = { mode: 'solo', aiCount: 0, diff: 'normal' };
  G.unlocked = 1;
  G.stats = { start: 0, notes: 0, chapters: {} };
  G.rcProps = [];
  G.fear = 0;
  G.flickT = 0;
  G.powerOutT = 0;
  G.eventT = 6;
  G.hbT = 0;

  // ── 챕터 정의 ────────────────────────────────────────────
  G.chapters = WG.Worlds;

  G.chapterTitle = function (ch) { return (WG.ChapterMeta[ch] || { full: ch + '장' }).full; };

  // ── 세이브 ───────────────────────────────────────────────
  G.loadSave = function () {
    const s = U.store.get('save', null);
    if (s && s.unlocked) G.unlocked = U.clamp(s.unlocked, 1, LAST_CH);
    const n = U.store.get('notes', []);
    if (Array.isArray(n)) G.notes = n.filter(function (id) { return WG.Notes[id]; });
  };
  G.save = function () {
    U.store.set('save', { unlocked: G.unlocked, at: Date.now(), ch: G.ch });
    U.store.set('notes', G.notes);
  };
  G.addNote = function (id) {
    if (!WG.Notes[id] || G.notes.indexOf(id) >= 0) return false;
    G.notes.push(id); G.save();
    WG.UI.toast('📓 수첩에 기록: ' + WG.Notes[id].title, 'note');
    WG.Audio.play('pickup', 0.6);
    return true;
  };

  // ── 체크포인트 (챕터 중간 진행 저장 · 사망/이어하기 복귀) ──
  const CPKEY = 'wg.checkpoint';
  G._restoringCp = false;
  G.clearCheckpoint = function (ch) {
    clearTimeout(G._cpTimer);
    let cp = null;
    try { const raw = localStorage.getItem(CPKEY); if (raw) cp = JSON.parse(raw); } catch (e) { cp = null; }
    if (ch != null && cp && cp.ch !== ch) return;
    try { localStorage.removeItem(CPKEY); } catch (e) {}
  };
  G.peekCheckpoint = function () {
    try {
      const raw = localStorage.getItem(CPKEY); if (!raw) return null;
      const d = JSON.parse(raw);
      return (d && d.ch && WG.Worlds[d.ch]) ? d : null;
    } catch (e) { return null; }
  };
  G.hasCheckpoint = function (ch) { const cp = G.peekCheckpoint(); return !!cp && (ch == null || cp.ch === ch); };
  G.saveCheckpoint = function () {
    if (G._restoringCp || !G.player || !G.chState) return;
    if (G.phase !== 'play' && G.phase !== 'intro') return;
    // 보스 등장 직후(제단·스테이션 완료)는 보스 상태를 함께 복원할 수 없으므로 저장하지 않는다
    if (G.ch === 4 && G.chState.altars >= 3 && !(G.boss4 && G.boss4.dead)) return;
    if (G.ch === 6 && G.chState.stations >= 3 && !(G.boss6 && G.boss6.dead)) return;
    const doors = {};
    Object.keys(G.doors || {}).forEach(function (k) { if (G.doors[k] && G.doors[k].open) doors[k] = true; });
    const props = {};
    const ps = (G.chState && G.chState.props) || {};
    Object.keys(ps).forEach(function (id) { if (ps[id] && ps[id].done) props[id] = Object.assign({}, ps[id]); });
    const collected = [];
    (G.items || []).forEach(function (it) { if (it.collected && it.id) collected.push(it.id); });
    const cp = {
      v: 1, ch: G.ch, t: Math.round((G.t || 0) * 10) / 10, at: Date.now(),
      player: { x: +G.player.x.toFixed(2), z: +G.player.z.toFixed(2), a: +G.player.a.toFixed(3), pitch: +(G.player.pitch || 0).toFixed(3) },
      hp: G.hp, ammo: G.ammo, talismans: G.talismans, battery: G.battery != null ? +G.battery.toFixed(3) : 1,
      keys: Object.assign({}, G.keys),
      doors: doors, props: props, collected: collected,
      chState: {
        seals: G.chState.seals || 0, altars: G.chState.altars || 0, stations: G.chState.stations || 0,
        power: !!G.chState.power, keyPool: !!G.chState.keyPool, breaker: !!G.chState.breaker,
        inspected: !!G.chState.inspected, gotKey: !!G.chState.gotKey, propLocker: !!G.chState.propLocker,
        props: props,
      },
      portalOpen: !!G.portalOpen,
    };
    try { localStorage.setItem(CPKEY, JSON.stringify(cp)); } catch (e) {}
  };
  G.scheduleCheckpoint = function () {
    if (G._restoringCp || G.phase !== 'play') return;
    clearTimeout(G._cpTimer);
    G._cpTimer = setTimeout(function () { try { G.saveCheckpoint(); } catch (e) {} }, 60);
  };
  G.restoreCheckpoint = function () {
    const cp = G.peekCheckpoint();
    if (!cp) return false;
    const ch = cp.ch;
    G._restoringCp = true;
    try {
      G.startChapter(ch, true);
      G.keys = Object.assign({}, cp.keys || {});
      G.chState = Object.assign({}, cp.chState || {});
      G.chState.props = Object.assign({}, cp.props || {});
      G.doors = G.doors || {};
      Object.keys(G.doors).forEach(function (k) { G.doors[k].open = !!(cp.doors && cp.doors[k]); });
      const col = {};
      (cp.collected || []).forEach(function (id) { col[id] = true; });
      (G.items || []).forEach(function (it) {
        if (it.id && col[it.id]) it.collected = true;
        if (it.id === 'key_class' && cp.chState && cp.chState.propLocker) it.hidden = false;
      });
      G.hp = U.clamp(cp.hp != null ? cp.hp : G.maxHp, 1, G.maxHp);
      G.ammo = cp.ammo != null ? cp.ammo : G.ammo;
      G.talismans = cp.talismans || 0;
      if (cp.battery != null && WG.HX && WG.HX.setBattery) WG.HX.setBattery(cp.battery);
      if (cp.player && G.player) {
        if (canStand(cp.player.x, cp.player.z, 0.28)) { G.player.x = cp.player.x; G.player.z = cp.player.z; }
        G.player.a = cp.player.a || 0; G.player.pitch = cp.player.pitch || 0;
      }
      G.portalOpen = !!cp.portalOpen;
      if (G.chState.props) {
        Object.keys(G.chState.props).forEach(function (id) {
          if (WG.GL && WG.GL.ok && WG.GL.setProp) WG.GL.setProp(id, G.chState.props[id], true);
        });
      }
      G.t = cp.t || 0;
      G.phase = 'play';
      WG.UI.updateHud();
      WG.UI.hideDeath();
      WG.UI.toast('체크포인트에서 다시 시작한다.', 'note');
    } finally { G._restoringCp = false; }
    return true;
  };

  // ── 월드 로드 ────────────────────────────────────────────
  function cloneDoors(ch) {
    const def = G.chapters[ch];
    const out = {};
    Object.keys(def.doors || {}).forEach(function (k) {
      out[k] = Object.assign({}, def.doors[k], { open: !!def.doors[k].open });
    });
    return out;
  }

  G.setupChapter = function (ch, keepStats) {
    G.ch = ch;
    const def = G.chapters[ch];
    G.mapArr = def.map.slice();
    G.doors = cloneDoors(ch);
    G.items = (def.items || []).map(function (it, i) { return Object.assign({}, it, { collected: false, eid: 'it' + i }); });
    G.keys = {};
    G.talismans = 0;
    G.enemies = [];
    G.allies = [];
    G.rcProps = [];
    G.portalOpen = false;
    G.warn = null;
    G.boss4 = null; G.boss6 = null; G.poolWarn = 0;
    if (WG.UI && WG.UI.hideBossBar) WG.UI.hideBossBar();
    G.fx = { flicker: 1, flashFlicker: 1, danger: 0, blackout: 0, talismanT: 0, powerDip: 1 };
    G.fear = 0; G.flickT = 0; G.powerOutT = 0; G.hbT = 0; G.eventT = 5.5 + Math.random() * 4; G._ch3Intro = false;
    if (WG.UI && WG.UI.clearScare) WG.UI.clearScare();
    if (WG.UI && WG.UI.setFear) WG.UI.setFear(0);
    if (WG.Audio && WG.Audio.setTension) WG.Audio.setTension(0);
    G.projectiles = []; G.projN = 0; G.sealFx = []; G.hitstop = 0; G.ink = 0; G.gaze = 0; G.breathT = 0;
    G.lightT = 4 + Math.random() * 6; G.buzzT = 2 + Math.random() * 4; G.crowT = 3 + Math.random() * 6; G.ropeT = 5 + Math.random() * 5;
    G.player = { x: def.spawn.x, z: def.spawn.z, a: def.spawn.a, pitch: 0, eye: U.EYE_H };
    G.rcProps = [];
    (def.props || []).forEach(function (p) {
      if (['portal', 'altar', 'station', 'breaker', 'stele', 'sealStone', 'motto', 'bulletin', 'shoeCabinet', 'shower', 'waterCooler', 'umbrellaStand', 'lamp', 'window',
        'locker', 'desk', 'teacherDesk', 'blackboard', 'bench', 'bucket', 'chairStack', 'bookshelf', 'labTable', 'startBlock', 'wetSign', 'incense', 'lifeRing', 'bleacher'].indexOf(p.type) < 0) return;
      let hgt = 1.2, yy = 0;
      if (p.type === 'stele') hgt = 2.4;
      else if (p.type === 'sealStone') hgt = 1.5;
      else if (p.type === 'shower') hgt = 2.1;
      else if (p.type === 'shoeCabinet') hgt = 1.9;
      else if (p.type === 'portal') hgt = 2.0;
      else if (p.type === 'lamp') { hgt = 0.3; yy = p.y != null ? p.y : 1.98; }
      else if (p.type === 'window') { hgt = p.h || 1.35; yy = (p.y != null ? p.y : 1.7) - hgt / 2; }
      else if (p.type === 'motto') { hgt = p.h || 0.42; yy = (p.y != null ? p.y : 2.3) - hgt / 2; }
      else if (p.type === 'bulletin') { hgt = p.h || 1.0; yy = (p.y != null ? p.y : 1.6) - hgt / 2; }
      else if (p.type === 'umbrellaStand') hgt = 1.0;
      else if (p.type === 'waterCooler') hgt = 1.0;
      else if (p.type === 'locker') hgt = 1.92;
      else if (p.type === 'desk') { hgt = 0.78; yy = 0; }
      else if (p.type === 'labTable') { hgt = 0.88; yy = 0; }
      else if (p.type === 'teacherDesk') { hgt = 0.86; yy = 0; }
      else if (p.type === 'blackboard') { hgt = p.h || 1.05; yy = (p.y != null ? p.y : 1.65) - hgt / 2; }
      else if (p.type === 'bench') { hgt = 0.5; yy = 0; }
      else if (p.type === 'bucket') { hgt = 0.4; yy = 0; }
      else if (p.type === 'chairStack') { hgt = 1.0; yy = 0; }
      else if (p.type === 'bookshelf') { hgt = 1.8; yy = 0; }
      else if (p.type === 'startBlock') { hgt = 0.42; yy = 0; }
      else if (p.type === 'wetSign') { hgt = 0.62; yy = 0; }
      else if (p.type === 'incense') { hgt = 0.8; yy = 0; }
      else if (p.type === 'lifeRing') { hgt = 0.5; yy = 1.0; }
      else if (p.type === 'bleacher') { hgt = 1.2; yy = 0; }
      G.rcProps.push({
        x: p.x, z: p.z, y: yy, h: hgt, w: p.w, ptype: p.type, ref: p, lit: false,
        color: p.color || p.tint || (p.type === 'portal' ? 0x8f5bff : 0x5ce8e0),
      });
    });
    G.stamina = 1; G.exhausted = false;
    G.hp = G.maxHp;
    G.chState = { seals: 0, altars: 0, stations: 0, power: false, keyPool: false, breaker: false, inspected: false, gotKey: false };
    G.objIndex = 0;
    G.cine = null;
    G.flashOn = true;
    G.ammo = Math.max(G.ammo, 4);
    buildInteractables();
    // 챕터별 적 배치
    if (ch === 3) {
      G.enemies.push({
        eid: 'hand', type: 'hand', x: 13.5, z: 3.5, dir: 0, hp: 9999, state: 'patrol',
        speed: 1.55, path: null, pathT: 0, stun: 0, target: null, cruise: [[13.5, 3.5], [3.5, 11.5], [13.5, 19.5], [23.5, 11.5]],
        cruiseI: 0, lastSeen: 0, sight: 9.5, patrol: [[13.5, 3.5], [3.5, 11.5], [13.5, 19.5], [23.5, 11.5]],
        y: 0, lit: 0, crawlT: 7, crawl: 0, winceT: 0, lungeT: 0, enraged: 0, scratchT: 0,
      });
    }
    if (ch === 4) {
      G.enemies.push({ eid: 'soul0', type: 'soul', x: 6.5, z: 8.5, hp: 9999, ph: 0, state: 'drift', orbit: [6.5, 8.5], r: 2.6, fearT: 0 });
      G.enemies.push({ eid: 'soul1', type: 'soul', x: 20.5, z: 8.5, hp: 9999, ph: 2, state: 'drift', orbit: [20.5, 8.5], r: 2.6, fearT: 0 });
      G.enemies.push({ eid: 'soul2', type: 'soul', x: 13.5, z: 15.5, hp: 9999, ph: 4, state: 'drift', orbit: [13.5, 15.5], r: 2.4, fearT: 0 });
      G.impTimer = 2.5;
    }
    if (ch === 6) {
      G.enemies.push({
        eid: 'otter', type: 'otter', x: 15.5, z: 11.5, y: -1.6, hp: 13, maxHp: 13, state: 'dormant',
        jaw: 0, atkTimer: 3.5, diveT: 0, dashT: 0, stun: 0, phase: 0, target: null,
      });
      G.poolWarn = 0;
    }
    // 동료
    const aiN = (G.cfg.mode === 'solo' ? G.cfg.aiCount : G.cfg.aiCount) || 0;
    if (aiN > 0) {
      // 챕터별로 플레이어 스폰 주변의 실제 설 수 있는 바닥을 찾아 배치한다 (벽 안에 끼는 동료 방지)
      const spots = [];
      const used = [];
      const okSpot = function (x, z) {
        if (!canStand(x, z, 0.3)) return false;
        if (G.ch === 6 && waterAt(x, z)) return false;
        for (let u = 0; u < used.length; u++) if (U.dist(used[u][0], used[u][1], x, z) < 0.95) return false;
        return true;
      };
      const base = def.spawn || { x: 2, z: 2 };
      const offs = [[1.3, 0], [-1.3, 0], [0, 1.3], [0, -1.3], [1.3, 1.3], [-1.3, 1.3], [1.3, -1.3], [-1.3, -1.3],
        [2.3, 0], [-2.3, 0], [0, 2.3], [0, -2.3], [2.3, 2.3], [-2.3, 2.3], [2.3, -2.3], [-2.3, -2.3], [3.2, 0], [-3.2, 0], [0, 3.2], [0, -3.2]];
      for (let oi = 0; oi < offs.length && spots.length < 6; oi++) {
        const x = base.x + offs[oi][0], z = base.z + offs[oi][1];
        if (!okSpot(x, z)) continue;
        spots.push([x, z]); used.push([x, z]);
      }
      for (let rr = 1; rr < G.mapArr.length - 1 && spots.length < 6; rr++) {
        for (let cc = 1; cc < G.mapArr[rr].length - 1 && spots.length < 6; cc++) {
          if (G.mapArr[rr][cc] !== '.') continue;
          const x = cc + 0.5, z = rr + 0.5;
          if (U.dist(x, z, base.x, base.z) > 7) continue;
          if (!okSpot(x, z)) continue;
          spots.push([x, z]); used.push([x, z]);
        }
      }
      for (let i = 0; i < Math.min(aiN, 6); i++) {
        if (G.allyDown && G.allyDown[i]) continue;   // 끌려간 동료는 챕터를 다시 시작해도 돌아오지 않는다
        if (!spots.length) break;
        const sp = spots[i % spots.length];
        G.allies.push({
          x: sp[0], z: sp[1], a: def.spawn ? (def.spawn.a || 0) : 0, idx: i, slot: i, name: '동료 ' + (i + 1), moving: false, tx: sp[0], tz: sp[1], wait: 1 + i * 0.4,
          role: ['탐색', '수색', '경계'][i % 3], state: 'search', status: '수색 중', fleeing: false, flashOn: true,
          say: '', sayT: 0, throwCd: 1.2 + i * 0.7, screamCd: 0, scanT: 0, path: null, pathI: 0, pathT: 0, target: null, targetKey: '', done: {},
        });
      }
    }
    if (WG.GLBoss) WG.GLBoss.reset();
    if (WG.HX && WG.HX.setup) { try { WG.HX.setup(); } catch (e) { console.warn('hx setup', e); } }
  };

  // ── 상호작용 대상 ────────────────────────────────────────
  function buildInteractables() {
    const def = G.chapters[G.ch];
    G.interactList = [];
    (def.props || []).forEach(function (p) {
      if (!p.label) return;
      G.interactList.push({ kind: 'prop', id: p.id, label: p.label, x: p.x, z: p.z, prop: p });
    });
    // 문 앞 상호작용 지점
    Object.keys(G.doors).forEach(function (k) {
      const pts = doorPoints(k);
      if (!pts || !pts.length) return;
      const pt = pts[0];
      G.interactList.push({ kind: 'door', id: k, label: G.doors[k].name || '문', x: pt.x, z: pt.z, door: G.doors[k], key: k });
    });
  }

  function doorPoints(k) {
    const map = G.mapArr;
    const pts = [];
    for (let r = 0; r < map.length; r++) for (let c = 0; c < map[r].length; c++) {
      if (map[r][c] === k) {
        // 인접한 열린 칸에 서는 지점
        [[0, -1], [0, 1], [-1, 0], [1, 0]].forEach(function (d) {
          const rr = r + d[1], cc = c + d[0];
          if (map[rr] && map[rr][cc] && map[rr][cc] !== '#' && (map[rr][cc] < 'A' || map[rr][cc] > 'Z')) {
            pts.push({ x: cc + 0.5, z: rr + 0.5 });
          }
        });
      }
    }
    return pts;
  }

  function nearestInteract() {
    const p = G.player;
    let best = null, bestD = 2.15;
    // 아이템
    for (let i = 0; i < G.items.length; i++) {
      const it = G.items[i];
      if (it.collected || it.hidden) continue;
      const d = U.dist(p.x, p.z, it.x, it.z);
      if (d < bestD) { bestD = d; best = { kind: 'item', item: it, label: it.label || '줍기', x: it.x, z: it.z }; }
    }
    for (let i = 0; i < G.interactList.length; i++) {
      const o = G.interactList[i];
      if (o.kind === 'prop') {
        const st = G.propState(o.id);
        if (st && st.done) continue;
      }
      if (o.kind === 'door' && G.doors[o.id] && G.doors[o.id].open) continue;
      const d = U.dist(p.x, p.z, o.x, o.z);
      if (d < bestD) { bestD = d; best = o; }
    }
    return best;
  }
  G.nearestInteract = nearestInteract;

  G.propState = function (id) {
    if (!G.chState.props) G.chState.props = {};
    return G.chState.props[id];
  };
  function setProp(id, st) {
    if (!G.chState.props) G.chState.props = {};
    G.chState.props[id] = Object.assign({}, G.chState.props[id] || {}, st);
    if (WG.GL && WG.GL.ok && WG.GL.setProp) WG.GL.setProp(id, G.chState.props[id], true);
    if (!G._restoringCp) G.scheduleCheckpoint();
  }

  // ── 목표 ────────────────────────────────────────────────
  G.objective = function () {
    const ch = G.ch, s = G.chState;
    switch (ch) {
      case 1:
        if (!s.propLocker) return '사물함을 조사해 교실 열쇠를 찾아라';
        if (!G.keys.key_class) return '바닥의 교실 열쇠를 주워라';
        if (!G.doors.B.open) return '2학년 1반 교실 문을 열어라';
        if (!G.keys.key_corridor) return '2학년 1반에서 복도 열쇠를 찾아라';
        if (!G.doors.C.open) return '복도 철문을 열어 뒷문 쪽으로 가라';
        return '학교 뒷문을 열어라';
      case 2:
        if (s.seals >= 3) return '봉인이 풀린다…';
        if (!s.inspected) return '봉인 기록비를 조사하라';
        return '봉인석을 확인하라 (' + s.seals + '/3)';
      case 3:
        return '봉인 부적을 모아라 (' + G.talismans + '/3)' + (G.talismans >= 3 ? ' — 차원문으로!' : '');
      case 4:
        if (s.altars < 3) return '혼불을 점화하라 (' + s.altars + '/3)';
        if (G.boss4 && !G.boss4.dead) return '시네온나를 부적으로 정화하라 (' + Math.max(0, G.boss4.hp) + '/' + G.boss4.maxHp + ')';
        return '귀환 문으로 돌아가라';
      case 5:
        if (!G.keys.key_pool) return '수영장 열쇠를 찾아라';
        if (!s.power) return '전기실 차단기를 올려라';
        return '수영장 문을 열어라';
      case 6:
        if (s.stations < 3) return '배전반·제단을 작동시켜라 (' + s.stations + '/3)';
        if (G.boss6 && !G.boss6.dead) return '수달귀를 부적으로 정화하라 (' + Math.max(0, G.boss6.hp) + '/' + G.boss6.maxHp + ')';
        return '—';
    }
    return '';
  };
  G.chTip = function () { return WG.Tips[G.ch] || ''; };

  // ── 충돌 ────────────────────────────────────────────────
  function solidAt(x, z) {
    const map = G.mapArr;
    const mx = Math.floor(x), mz = Math.floor(z);
    if (mz < 0 || mx < 0 || mz >= map.length || mx >= map[0].length) return true;
    const ch = map[mz][mx];
    if (ch === '#') return true;
    if (ch >= 'A' && ch <= 'Z') {
      const d = G.doors[ch];
      return !(d && d.open);
    }
    return false;
  }
  G.solidAt = solidAt;
  function waterAt(x, z) {
    const map = G.mapArr;
    const mx = Math.floor(x), mz = Math.floor(z);
    if (!map[mz] || !map[mz][mx]) return false;
    return map[mz][mx] === '~';
  }
  function canStand(x, z, rad) {
    rad = rad == null ? 0.29 : rad;
    if (solidAt(x - rad, z - rad) || solidAt(x + rad, z - rad) || solidAt(x - rad, z + rad) || solidAt(x + rad, z + rad)) return false;
    if (G.ch === 6) {
      // 수영장 물에는 들어갈 수 없음 (수달귀 영역)
      if (waterAt(x, z)) return false;
    }
    return true;
  }

  // 시야(벽) 차단 검사
  function losClear(x1, z1, x2, z2) {
    const d = U.dist(x1, z1, x2, z2);
    const steps = Math.ceil(d / 0.35);
    for (let i = 1; i < steps; i++) {
      const t = i / steps;
      if (solidAt(x1 + (x2 - x1) * t, z1 + (z2 - z1) * t)) return false;
    }
    return true;
  }
  G.losClear = losClear;

  // ── 플레이어 이동 ───────────────────────────────────────
  G.tryMove = function (dx, dz) {
    const p = G.player;
    const rad = 0.29;
    const steps = Math.max(1, Math.ceil(Math.hypot(dx, dz) / 0.16));
    for (let i = 0; i < steps; i++) {
      const sx = dx / steps, sz = dz / steps;
      if (canStand(p.x + sx, p.z, rad)) p.x += sx;
      if (canStand(p.x, p.z + sz, rad)) p.z += sz;
    }
  };

  // ── 아이템 획득 ─────────────────────────────────────────
  function collect(it) {
    if (it.collected) return;
    it.collected = true;
    if (it.type === 'note') {
      const added = G.addNote(it.noteId);
      WG.UI.showNote(it.noteId, !added);
    } else if (it.type === 'key') {
      G.keys[it.id] = true;
      if (it.id === 'key_pool') G.chState.keyPool = true;
      WG.UI.toast('🔑 ' + (it.name || KEY_NAMES[it.id] || '열쇠') + ' 획득', 'key');
      WG.Audio.play('pickup', 0.85);
      if (WG.GL && WG.GL.ok) WG.GL.burst('pickup', it.x, it.z, 0xffd24a, 1.0);
    } else if (it.type === 'battery') {
      if (WG.HX && WG.HX.pickupBattery) WG.HX.pickupBattery(it);
    } else if (it.type === 'talisman') {
      G.talismans++;
      G.ammo = Math.min(9, G.ammo + 2);
      WG.UI.toast('📜 ' + (it.name || '봉인 부적') + ' 획득 (' + G.talismans + '/3)', 'talisman');
      WG.Audio.play('seal', 0.9);
      if (WG.GL && WG.GL.ok) WG.GL.burst('seal', it.x, it.z, 0xff8a5a, 1.2);
      WG.UI.updateHud();
      if (G.talismans >= 3) G.openPortal();
    }
    if (!G._restoringCp) G.scheduleCheckpoint();
  }
  G.collect = collect;

  G.openPortal = function () {
    if (G.portalOpen) return;
    G.portalOpen = true;
    setProp('portal', { ready: true });
    WG.UI.toast('🌀 영혼계의 차원문이 열렸다.', 'portal');
    WG.Audio.play('portal', 1.0);
    WG.UI.updateHud();
  };

  // ── 상호작용 실행 ───────────────────────────────────────
  G.interact = function () {
    // 이상현상 조사 · 사물함 은신(나오기)이 더 가까우면 그쪽이 먼저다
    if (WG.HX && WG.HX.tryInteract) { try { if (WG.HX.tryInteract()) return; } catch (e) { console.warn('hx interact', e); } }
    const o = nearestInteract();
    if (!o) return;
    if (o.kind === 'item') {
      collect(o.item);
      return;
    }
    if (o.kind === 'door') { G.useDoor(o.id); return; }
    if (o.kind === 'prop') { G.useProp(o.prop); return; }
  };

  G.useDoor = function (k) {
    const d = G.doors[k];
    if (!d || d.open) return;
    if (d.locked) { WG.UI.toast(d.needMsg || '열리지 않는다.', 'warn'); WG.Audio.play('wrong', 0.7); return; }
    if (d.need && !G.keys[d.need]) { WG.UI.toast(d.needMsg || '열쇠가 필요하다.', 'warn'); WG.Audio.play('wrong', 0.7); return; }
    if (d.needPower && !G.chState.power) { WG.UI.toast(d.needPowerMsg || '전원이 필요하다.', 'warn'); WG.Audio.play('wrong', 0.7); return; }
    d.open = true;
    WG.Audio.play(d.sfx || 'door', 0.9);
    WG.UI.toast('문이 열렸다.', 'good');
    if (WG.GL && WG.GL.ok) WG.GL.burst('seal', (G.player.x + (d.spawnX || 0)), G.player.z, 0xbfd8ff, 1.2);
    G.save();
    if (!G._restoringCp) G.scheduleCheckpoint();
    if (d.exit) { setTimeout(function () { G.finishChapter(); }, 260); }
  };

  G.useProp = function (p) {
    const st = G.propState(p.id) || {};
    switch (p.type) {
      case 'locker':
        if (p.id === 'locker_key') {
          if (st.done) return;
          setProp(p.id, { done: true });
          const it = G.items.find(function (i) { return i.id === 'key_class'; });
          if (it) { it.hidden = false; WG.UI.toast('사물함 안쪽에서 낡은 교실 열쇠가 떨어졌다.', 'note'); }
          G.addNote('n1_3');
          WG.Audio.play('door', 0.7);
          G.chState.propLocker = true;
          WG.UI.updateHud();
        }
        break;
      case 'stele':
        if (st.done) return;
        setProp(p.id, { done: true, inspected: true });
        G.chState.inspected = true;
        G.addNote('n2_3');
        WG.UI.showCutsceneLines([{ who: '나', text: '…은반지. 그리고 손 하나를 바쳤다고? 이 봉인석 세 개가… 결계를 지탱하고 있어.' }], function () {});
        WG.Audio.play('seal', 0.6);
        WG.UI.updateHud();
        break;
      case 'sealStone': {
        if (st.done) return;
        if (!G.chState.inspected) { WG.UI.toast('먼저 기록비를 조사해야 한다.', 'warn'); return; }
        setProp(p.id, { done: true, checked: true });
        G.chState.seals++;
        WG.Audio.play('seal', 0.95);
        if (WG.GL && WG.GL.ok) WG.GL.burst('seal', p.x, p.z, 0x5ce8ff, 1.1);
        WG.UI.updateHud();
        if (G.chState.seals >= 3) {
          WG.UI.toast('봉인이… 풀린다!', 'warn');
          setTimeout(function () { G.curse(); }, 500);
        }
        break;
      }
      case 'altar': {
        if (st.done) return;
        WG.UI.startChannel(1.1, '혼불에 불을 붙이는 중…', function () {
          setProp(p.id, { done: true, lit: true });
          G.chState.altars++;
          G.ammo = Math.min(9, G.ammo + 3);
          WG.Audio.play('fire', 1.0);
          if (WG.GL && WG.GL.ok) WG.GL.burst('seal', p.x, p.z, 0x6fe8ff, 1.3);
          WG.UI.updateHud();
          if (G.chState.altars >= 3) G.spawnBoss4();
        });
        break;
      }
      case 'breaker':
        if (st.done) return;
        WG.UI.startChannel(1.0, '차단기를 올리는 중…', function () {
          setProp(p.id, { done: true, power: true });
          G.chState.power = true;
          WG.Audio.play('power', 1.0);
          G.fx.powerDip = 1;
          WG.UI.toast('⚡ 전원이 들어왔다. 수영장 문의 잠금장치에 불이 켜졌다.', 'good');
          WG.UI.updateHud();
        });
        break;
      case 'station':
        if (st.done) return;
        WG.UI.startChannel(1.2, p.label + ' 중…', function () {
          setProp(p.id, { done: true, active: true });
          G.chState.stations++;
          G.ammo = Math.min(9, G.ammo + 3);
          WG.Audio.play('power', 0.95);
          if (WG.GL && WG.GL.ok) WG.GL.burst('seal', p.x, p.z, 0x5ce8e0, 1.3);
          WG.UI.toast('봉인 장치 ' + G.chState.stations + '/3 작동', 'good');
          WG.UI.updateHud();
          if (G.chState.stations >= 3) G.spawnBoss6();
        });
        break;
      case 'portal':
        if (G.ch === 3 && G.talismans < 3) { WG.UI.toast('부적이 모자란다. (' + G.talismans + '/3)', 'warn'); return; }
        if (G.ch === 4) {
          if (G.boss4 && !G.boss4.dead) { WG.UI.toast('시네온나가 문을 막고 있다.', 'warn'); return; }
          G.finishChapter();
          return;
        }
        G.finishChapter();
        break;
      default:
        break;
    }
  };

  // ── 챕터 전환 ───────────────────────────────────────────
  G.curse = function () {
    // 2장: 봉인 해제 → 왜곡 공간으로
    G.fx.blackout = 1;
    WG.Audio.play('curse', 1.0);
    G.scare('ghost', { short: true, sound: 'jumpscare', stinger: true, fear: 1, flash: false });
    if (WG.GL && WG.GL.ok) { WG.GL.shake(1.2); }
    WG.UI.flashScreen('#ffffff', 0.5);
    G.phase = 'outro';
    G.recordChapter();
    setTimeout(function () { WG.UI.playChapterOutro(G.ch); }, 700);
  };

  G.recordChapter = function () {
    if (G.stats.chapters[G.ch] == null || G.stats.chapters[G.ch] < 1) G.stats.chapters[G.ch] = Math.max(1, Math.round(G.t));
    G.unlocked = Math.max(G.unlocked, Math.min(LAST_CH, G.ch + 1));
    G.clearCheckpoint();
    G.save();
  };

  G.finishChapter = function () {
    if (G.phase === 'outro') return;
    G.recordChapter();
    G.unlocked = Math.max(G.unlocked, Math.min(LAST_CH, G.ch + 1));
    G.save();
    G.phase = 'outro';
    WG.UI.playChapterOutro(G.ch);
  };

  G.startChapter = function (ch, skipIntro) {
    if (!G._restoringCp) G.clearCheckpoint();
    G.setupChapter(ch);
    G.t = 0;
    G.phase = skipIntro ? 'play' : 'intro';
    WG.UI.enterGame(ch, skipIntro);
    if (WG.GL && WG.GL.ok) { WG.GL.build(ch); if (WG.GL.rebuildAnomalies) WG.GL.rebuildAnomalies(); }
    WG.Audio.bgm(true, ch);
    if (WG.Audio.setTension) WG.Audio.setTension(0);
    WG.UI.updateHud();
    if (!skipIntro) WG.UI.playChapterIntro(ch);
  };

  G.nextChapter = function () {
    if (G.ch >= LAST_CH) { G.ending(); return; }
    G.startChapter(G.ch + 1);
  };

  G.ending = function () {
    G.phase = 'ending';
    WG.UI.showEnding();
    G.unlocked = LAST_CH;
    G.save();
  };

  G.die = function (why) {
    if (G.phase === 'dead') return;
    G.phase = 'dead';
    if (WG.Auto && WG.Auto.onDie) WG.Auto.onDie(why || '의식이 끊겼다');   // AI 학습: 사망 위치 위험도
    WG.UI.showDeath(why || '의식이 끊겼다');
    WG.Audio.play('death', 1.0);
    if (WG.GL && WG.GL.ok) WG.GL.shake(1.0);
  };

  G.retryChapter = function () {
    const ch = G.ch;
    G.startChapter(ch, true);
    WG.UI.hideDeath();
  };

  // ── 보스 ────────────────────────────────────────────────
  G.spawnBoss4 = function () {
    if (G.boss4) return;
    const p = G.player;
    let spot = { x: 13.5, z: 4.6 }, best = -1;
    [[13.5, 4.6], [5.5, 9.5], [21.5, 9.5], [13.5, 16.4], [6.5, 15.5], [20.5, 15.5]].forEach(function (c) {
      if (!canStand(c[0], c[1], 0.4)) return;
      const d = U.dist(p.x, p.z, c[0], c[1]);
      if (d > best) { best = d; spot = { x: c[0], z: c[1] }; }
    });
    const b = {
      eid: 'cinaonna', type: 'cinaonna', x: spot.x, z: spot.z, hp: 10, maxHp: 10, state: 'chase',
      dashT: 3.8, teleT: 6.2, hitCd: 1.2, stun: 0, phase: 1, dir: Math.PI, grace: 1.4,
      actT: 2.4, gazeT: 0, dashRun: 0, y: 0.05,
    };
    G.invuln = Math.max(G.invuln || 0, 1.8);
    G.enemies.push(b); G.boss4 = b;
    if (WG.Auto && WG.Auto.onBossSpawn) WG.Auto.onBossSpawn('cinaonna');
    WG.UI.bossBar('중간보스 · 시네온나', 10, 10, '👤');
    WG.UI.toast('시네온나가 나타났다! 시선을 고정하면 마주 보지 마라 — 피하면 순간이동한다.', 'warn');
    WG.Audio.play('boss', 1.0);
    if (WG.GL && WG.GL.ok) { WG.GL.burst('tele', b.x, b.z, 0xb060ff, 1.6); WG.GL.shake(0.5); }
    G.scare('cinaonna', { sound: 'jumpscare', stinger: true, flashColor: '#c030ff', fear: 1, flicker: 0.6 });
  };

  G.spawnBoss6 = function () {
    if (G.boss6) return;
    const b = G.enemies.find(function (e) { return e.eid === 'otter'; });
    b.state = 'active'; b.y = -0.4; b.hp = b.maxHp; b.atkTimer = 3.4; b.hitCd = 1.4; b.grace = 1.2;
    b.submerged = false; b.vulnerable = 2.4; b.bubT = 0;
    G.invuln = Math.max(G.invuln || 0, 1.6);
    const pp = G.player; b.x = 15.5; b.z = pp.z < 12 ? 15.5 : 7.5;
    G.boss6 = b;
    if (WG.Auto && WG.Auto.onBossSpawn) WG.Auto.onBossSpawn('otter');
    WG.UI.bossBar('최종보스 · 수달귀', b.hp, b.maxHp, '🌊');
    WG.UI.toast('수면이 갈라진다. 수달귀가 깨어났다! 봉인 3곳이 풀려 이마의 약점이 드러났다.', 'warn');
    WG.Audio.play('boss', 1.0);
    if (WG.GL && WG.GL.ok) { WG.GL.burst('splash', 15.5, 11.5, 0x7fe0ff, 0.6); WG.GL.shake(1.0); }
    G.scare('otter', { sound: 'jumpscare', stinger: true, flashColor: '#5fe4ff', fear: 1, flicker: 0.6 });
  };

  // ── 투척 부적 (1인칭 손이 실제로 부적을 날린다) ─────────
  G.throwTalisman = function () {
    if (G.phase !== 'play') return;
    if (G.ammo <= 0) { WG.UI.toast('부적이 없다. 부적을 주워라.', 'warn'); WG.Audio.play('wrong', 0.5); return; }
    G.ammo--;
    G.fx.talismanT = 0.34;
    WG.Audio.play('throw', 0.8);
    const p = G.player;
    const dx = Math.sin(p.a), dz = -Math.cos(p.a);
    let hit = null, bestT = 9;
    const reach = 8.5;
    // 적 판정 (조준 콘)
    for (let i = 0; i < G.enemies.length; i++) {
      const e = G.enemies[i];
      if (e.dead) continue;
      if (e.type === 'soul') continue;
      const vx = e.x - p.x, vz = e.z - p.z;
      const d = Math.hypot(vx, vz);
      if (d > reach) continue;
      const dot = (vx / d) * dx + (vz / d) * dz;
      const size = e.type === 'hand' ? 0.85 : e.type === 'cinaonna' ? 0.8 : e.type === 'otter' ? 1.25 : 0.5;
      const cosNeed = Math.cos(Math.atan2(size, Math.max(0.4, d)));
      if (dot < cosNeed) continue;
      if (!losClear(p.x, p.z, e.x, e.z)) continue;
      if (d < bestT) { bestT = d; hit = e; }
    }
    const id = 'f' + (G.projN++);
    if (hit) {
      const ty = hit.type === 'otter' ? 1.5 : hit.type === 'hand' ? 1.2 : hit.type === 'cinaonna' ? 1.7 : 0.95;
      G.projectiles.push({ id: id, kind: 'hit', sx: p.x, sz: p.z, tx: hit.x, tz: hit.z, sy: p.eye - 0.2, ty: ty, x: p.x, z: p.z, y: p.eye - 0.2, t: 0, dur: 0.09 + Math.min(0.26, bestT * 0.032), target: hit });
    } else {
      const tx = p.x + dx * 2.6, tz = p.z + dz * 2.6;
      G.projectiles.push({ id: id, kind: 'ground', sx: p.x, sz: p.z, tx: tx, tz: tz, sy: p.eye - 0.2, ty: 0.35, x: p.x, z: p.z, y: p.eye - 0.2, t: 0, dur: 0.2, target: null });
    }
  };

  // ── 날아가는 부적 업데이트 ────────────────────────────
  function updateProjectiles(dt) {
    if (!G.projectiles.length) return;
    for (let i = G.projectiles.length - 1; i >= 0; i--) {
      const pr = G.projectiles[i];
      pr.t += dt;
      const k = Math.min(1, pr.t / pr.dur);
      pr.x = pr.sx + (pr.tx - pr.sx) * k;
      pr.z = pr.sz + (pr.tz - pr.sz) * k;
      pr.y = pr.sy + (pr.ty - pr.sy) * k + Math.sin(k * Math.PI) * 0.12;
      pr.spin = (pr.spin || 0) + dt * 26;
      if (k >= 1) {
        G.projectiles.splice(i, 1);
        if (pr.kind === 'hit' && pr.target && !pr.target.dead) resolveTalismanHit(pr.target);
        else if (pr.kind === 'ground') resolveGroundTalisman(pr.tx, pr.tz);
      }
    }
  }

  function resolveGroundTalisman(tx, tz) {
    if (!solidAt(tx, tz)) {
      G.items.push({ id: 'recovered' + Date.now(), type: 'talisman', x: tx, z: tz, y: 0.5, name: '부적', label: '부적 줍기', collected: false, small: true });
      WG.UI.updateHud();
    } else {
      G.ammo++;
      WG.UI.updateHud();
    }
  }

  function resolveTalismanHit(hit) {
    const vul = hit.type === 'otter' && hit.vulnerable > 0;
    hit.hp -= hit.type === 'imp' ? 3 : (vul ? 2 : 1);
    hit.stun = hit.type === 'hand' ? 2.2 : (vul ? 1.2 : 0.5);
    if (WG.Auto && WG.Auto.onBossHit) WG.Auto.onBossHit(hit.type, vul);   // AI 학습: 부적 명중·약점 보상
    // 붉은 한자 인장 폭발 + 슬로우 히트스톱 + 화면 진동 + 정화음
    const hy = hit.type === 'otter' ? 2.2 : hit.type === 'cinaonna' ? 1.9 : hit.type === 'hand' ? 1.2 : 0.9;
    if (WG.GL && WG.GL.ok) {
      WG.GL.sealHit(hit.x, hit.z, hy);
      WG.GL.shake(hit.type === 'hand' ? 0.4 : 0.55);
    }
    G.sealFx.push({ x: hit.x, z: hit.z, y: hy, t: 0 });
    WG.Audio.play('sealBoom', 1.0);
    WG.Audio.play('sealHit', 0.7);
    G.hitstop = 0.11;
    G.ink = Math.min(1, G.ink + 0.25);
    if (vul) { WG.Audio.play('exorcise', 0.9); WG.UI.toast('✦ 약점에 명중 — 원념이 갈라진다!', 'good'); }
    if (hit.type === 'imp') {
      hit.dead = true; WG.Audio.play('exorcise', 0.9);
      WG.UI.toast('👹 악귀를 퇴마했다.', 'good');
    }
    if (hit.type === 'cinaonna') {
      if (hit.hp <= 0) { hit.dead = true; G.onBoss4Dead(); }
      else { WG.UI.bossBar('중간보스 · 시네온나', hit.hp, hit.maxHp, '👤'); }
      WS_addDamageFlash();
    }
    if (hit.type === 'otter') {
      if (hit.hp <= 0) { hit.dead = true; G.onBoss6Dead(); }
      else {
        WG.UI.bossBar('최종보스 · 수달귀', hit.hp, hit.maxHp, '🌊');
        if (vul) { hit.vulnerable = 0; hit.stun = 1.35; WG.UI.toast('수달귀가 움츠러든다!', 'good'); }
      }
      WS_addDamageFlash();
    }
    if (hit.type === 'hand') {
      WG.UI.toast('손박령이 움찔, 잠시 물러난다!', 'good');
      G.ammo = Math.min(9, G.ammo + 1);
    }
    WG.UI.updateHud();
  }

  function WS_addDamageFlash() {
    WG.UI.flashScreen('#ff2030', 0.32);
    if (WG.GL && WG.GL.ok) WG.GL.shake(0.35);
  }

  G.onBoss4Dead = function () {
    if (WG.Auto && WG.Auto.onBossKill) WG.Auto.onBossKill('cinaonna');
    WG.UI.hideBossBar();
    WG.UI.toast('시네온나의 형체가 실처럼 풀려 사라진다…', 'good');
    WG.Audio.play('bossDie', 1.0);
    if (WG.GL && WG.GL.ok) { WG.GL.burst('tele', G.boss4.x, G.boss4.z, 0xb060ff, 1.8); WG.GL.shake(0.6); }
    G.portalOpen = true;
    setProp('portal', { ready: true });
    setTimeout(function () { WG.UI.toast('귀환 문이 열렸다. 차원문으로 돌아가라.', 'portal'); }, 1400);
    WG.UI.updateHud();
  };

  G.onBoss6Dead = function () {
    if (WG.Auto && WG.Auto.onBossKill) WG.Auto.onBossKill('otter');
    WG.UI.hideBossBar();
    WG.UI.toast('수달귀의 거대한 그림자가 물밑으로 가라앉는다…', 'good');
    WG.Audio.play('bossDie', 1.0);
    if (WG.GL && WG.GL.ok) { WG.GL.burst('splash', 15.5, 11.5, 0x9ae8ff, 0.8); WG.GL.shake(1.2); }
    G.phase = 'outro';
    G.recordChapter();
    setTimeout(function () { WG.UI.playChapterOutro(6); }, 2200);
  };

  // ── 피해 ────────────────────────────────────────────────
  G.hurt = function (amount, srcX, srcZ) {
    if (G.phase !== 'play' || G.invuln > 0) return;
    if (WG.HX && WG.HX.blockHurt && WG.HX.blockHurt()) return;
    G.hp -= (amount || 1);
    G.invuln = 1.25;
    G.fx.danger = 1;
    // 피격 순간: 가해 괴물의 얼굴 클로즈업 컷 + 날카로운 스팅어
    let srcKind = null, sd = 4.4;
    for (let i = 0; i < G.enemies.length; i++) {
      const e = G.enemies[i];
      if (e.dead || e.type === 'soul') continue;
      const dd = U.dist(G.player.x, G.player.z, e.x, e.z);
      if (dd < sd) { sd = dd; srcKind = e.type; }
    }
    G.scare(srcKind || 'ghost', { short: true, sound: 'jumpscare', vol: 0.85, flash: false, fear: 1 });
    WG.Audio.play('hurt', 1.0);
    WG.UI.flashScreen('#ff1020', 0.55);
    WG.UI.shakeDom();
    if (WG.GL && WG.GL.ok) WG.GL.shake(0.8);
    if (WG.Auto && WG.Auto.onHurt) WG.Auto.onHurt(amount || 1, srcKind, srcX, srcZ);   // AI 학습: 피격 위치 위험도
    WG.UI.updateHud();
    if (G.hp <= 0) G.die('붙잡혔다');
  };

  // ── 바닥 재질별 발소리 ──────────────────────────
  function stepSurface(x, z) {
    const ch = G.ch;
    if (ch === 2) return 'stepGrass';
    if (ch === 6) return 'stepWet';
    if (ch === 3 || ch === 5) return 'stepTile';
    return 'step';
  }
  G.stepSurface = stepSurface;

  // ── 점프스케어 · 스크립트 공포 연출 ──────────────────────
  G.scare = function (kind, opts) {
    opts = opts || {};
    G.fear = Math.max(G.fear || 0, opts.fear != null ? opts.fear : 1);
    G.hbT = 99;
    if (opts.flicker) G.flicker(opts.flicker);
    if (WG.UI && WG.UI.jumpscare) WG.UI.jumpscare(kind, opts);
  };
  G.flicker = function (dur) { G.flickT = Math.max(G.flickT || 0, dur || 0.8); };

  function triggerScriptEvent(force) {
    if (G.phase !== 'play') return;
    const pools = {
      1: ['flicker', 'doorSlam', 'whisper', 'silGhost', 'lockerBang', 'lightsOut', 'creak', 'silHand'],
      2: ['whisper', 'bell', 'silGhost', 'crow', 'flicker', 'creak', 'doorSlam'],
      3: ['flicker', 'silHand', 'doorSlam', 'lightsOut', 'whisper', 'creak', 'lockerBang'],
      4: ['whisper', 'cinaGaze', 'silCinaonna', 'flicker', 'creak', 'bell'],
      5: ['flicker', 'doorSlam', 'silCinaonna', 'silHand', 'whisper', 'lightsOut', 'lockerBang', 'creak'],
      6: ['whisper', 'doorSlam', 'flicker', 'silOtter', 'lightsOut', 'creak', 'splashFar', 'silHand'],
    };
    const pool = pools[G.ch] || pools[1];
    const ev = force && pool.indexOf(force) >= 0 ? force : pool[Math.floor(Math.random() * pool.length)];
    const sh = WG.GL && WG.GL.ok;
    switch (ev) {
      case 'flicker':
        G.flicker(0.9 + Math.random() * 0.7);
        WG.Audio.play('buzz', 0.55);
        G.fear = Math.max(G.fear, 0.35);
        break;
      case 'doorSlam':
        WG.Audio.play('doorSlam', 0.95);
        G.flicker(0.28);
        G.fear = Math.max(G.fear, 0.62);
        if (sh) WG.GL.shake(0.32);
        if (Math.random() < 0.5) WG.UI.toast('어딘가에서 문이 쾅 닫히는 소리가 났다.', 'warn');
        break;
      case 'lockerBang':
        WG.Audio.play('bang', 0.9);
        G.flicker(0.25);
        G.fear = Math.max(G.fear, 0.5);
        if (sh) WG.GL.shake(0.22);
        break;
      case 'whisper':
        WG.Audio.play('whisper', 0.85);
        G.flicker(0.35);
        G.fear = Math.max(G.fear, 0.45);
        break;
      case 'silGhost':
        WG.UI.silhouette('ghost', { mode: 'sweep', flip: Math.random() < 0.5, vol: 0.8 });
        WG.Audio.play('whisper', 0.5);
        G.flicker(0.5); G.fear = Math.max(G.fear, 0.7);
        break;
      case 'silHand':
        WG.UI.silhouette('hand', { mode: Math.random() < 0.5 ? 'sweep' : 'flick', flip: Math.random() < 0.5, vol: 0.8 });
        WG.Audio.play('creak', 0.5);
        G.flicker(0.45); G.fear = Math.max(G.fear, 0.65);
        break;
      case 'silCinaonna':
        WG.UI.silhouette('cinaonna', { mode: Math.random() < 0.5 ? 'stand' : 'sweep', flip: Math.random() < 0.5, vol: 0.8 });
        WG.Audio.play('whisper', 0.55);
        G.flicker(0.5); G.fear = Math.max(G.fear, 0.75);
        break;
      case 'silOtter':
        WG.UI.silhouette('otter', { mode: 'stand', sound: false });
        WG.Audio.play('creak', 0.6); WG.Audio.play('splash', 0.4);
        G.flicker(0.4); G.fear = Math.max(G.fear, 0.7);
        break;
      case 'cinaGaze':
        G.gaze = 1; G.fear = Math.max(G.fear, 0.8);
        WG.Audio.play('gaze', 1.0);
        WG.UI.silhouette('cinaonna', { mode: 'stand', sound: false });
        break;
      case 'lightsOut':
        G.powerOutT = 1.5 + Math.random() * 0.8;
        WG.Audio.play('buzz', 0.7);
        setTimeout(function () { if (G.phase === 'play') WG.Audio.play('whisper', 0.7); }, 420);
        G.fear = Math.max(G.fear, 0.85);
        if (sh) WG.GL.shake(0.25);
        break;
      case 'creak':
        WG.Audio.play('creak', 0.8);
        G.fear = Math.max(G.fear, 0.3);
        break;
      case 'bell':
        WG.Audio.play('bell', 0.8);
        G.flicker(0.4); G.fear = Math.max(G.fear, 0.5);
        break;
      case 'crow':
        WG.Audio.play('crow', 0.6);
        break;
      case 'splashFar':
        WG.Audio.play('splash', 0.4, 0.72);
        G.fear = Math.max(G.fear, 0.4);
        break;
      default: break;
    }
  }
  G.triggerScriptEvent = triggerScriptEvent;

  // ── 매 프레임 업데이트 ──────────────────────────────────
  G.update = function (dt, input) {
    if (G.phase !== 'play') {
      G.t += dt * 0.6;
      if (G.phase === 'dead' || G.phase === 'paused') return;
      // 컷신 중에도 환경 애니메이션은 진행
      if (G.phase !== 'intro' && G.phase !== 'outro' && G.phase !== 'ending') G.t += 0;
      return;
    }
    if (G.paused) return;
    const realDt = dt;
    // 히트스톱: 명중 순간 시간이 늘어지며 타격감을 만든다
    if (G.hitstop > 0) { G.hitstop -= realDt; dt = dt * 0.2; }
    G.t += dt;
    // v2 공포 확장: 배터리 · 이상현상 · 은신/숨참기 · 왜곡도
    if (WG.HX && WG.HX.update) { try { WG.HX.update(realDt); } catch (e) { console.warn('hx update', e); } }
    const p = G.player;
    if (G.invuln > 0) G.invuln -= realDt;
    // FX 감쇠
    G.fx.danger = Math.max(0, G.fx.danger - realDt * 1.7);
    G.fx.blackout = Math.max(0, G.fx.blackout - realDt * 2.2);
    G.fx.talismanT = Math.max(0, G.fx.talismanT - realDt);
    if (G.warn) { G.warn.t -= realDt; if (G.warn.t <= 0) G.warn = null; }
    G.gaze = Math.max(0, G.gaze - realDt * 1.3);
    G.ink = Math.max(0, G.ink - realDt * 1.1);
    G.fear = Math.max(0, (G.fear || 0) - realDt * 0.3);
    if (G.sealFx.length) {
      for (let i = G.sealFx.length - 1; i >= 0; i--) {
        G.sealFx[i].t += realDt;
        if (G.sealFx[i].t > 0.5) G.sealFx.splice(i, 1);
      }
    }
    updateProjectiles(dt);
    // ── 환경 앰비언스 (지직거리는 형광등 · 번개 · 까마귀 · 금줄 바람) ──
    if (G.ch === 1 || G.ch === 3 || G.ch === 5 || G.ch === 6) {
      G.buzzT -= realDt;
      if (G.buzzT <= 0) { G.buzzT = 3.5 + Math.random() * 6.5; WG.Audio.play('buzz', 0.34); }
    }
    if (G.ch === 1 || G.ch === 5) {
      G.lightT -= realDt;
      if (G.lightT <= 0) {
        G.lightT = 7 + Math.random() * 9;
        if (WG.GL && WG.GL.ok) WG.GL.lightning(G.ch === 5 ? 1.4 : 1.1);
        WG.UI.flashScreen('#d6e6ff', 0.34);
        WG.Audio.play('thunder', 0.85);
        G.fx.flashFlicker = 0.25;
      }
    }
    if (G.ch === 2) {
      G.crowT -= realDt;
      if (G.crowT <= 0) { G.crowT = 5 + Math.random() * 9; WG.Audio.play('crow', 0.5); }
      G.ropeT -= realDt;
      if (G.ropeT <= 0) { G.ropeT = 6 + Math.random() * 8; WG.Audio.play('ropeWind', 0.4); }
    }
    // ── 스크립트 공포: 조명 깜빡임 · 정전 ──
    if (G.flickT > 0) G.flickT = Math.max(0, G.flickT - realDt);
    // 더 미믹식: 손전등을 끄고 어둠 속에 서 있으면 기척이 가까워진다 (밤의 학교)
    if ((G.ch === 1 || G.ch === 5) && !G.flashOn && G.t > 6) {
      G.darkT = (G.darkT || 0) + realDt;
      if (G.darkT > 6.5) {
        G.darkT = 0;
        if (Math.random() < 0.6) {
          WG.Audio.play('whisper', 0.7);
          WG.UI.silhouette('ghost', { mode: 'flick', flip: Math.random() < 0.5, vol: 0.55 });
          G.fear = Math.max(G.fear, 0.6);
        }
      }
    } else G.darkT = 0;
    if (G.powerOutT > 0) {
      G.powerOutT -= realDt;
      G.fx.powerDip = G.powerOutT > 0.35 ? (Math.random() < 0.2 ? 0.85 : 0.04) : (Math.random() < 0.5 ? 1.15 : 0.15);
      if (G.powerOutT <= 0) G.fx.powerDip = 1;
    } else if (G.fx.powerDip != null && Math.abs(G.fx.powerDip - 1) > 0.01) {
      G.fx.powerDip = U.lerp(G.fx.powerDip, 1, Math.min(1, realDt * 5));
    }
    const feelFlicker = 0.85 + 0.15 * Math.sin(G.t * 17) * Math.sin(G.t * 5.3);
    const evFlick = G.flickT > 0 ? (Math.random() < 0.42 ? 0.06 : (Math.random() < 0.5 ? 0.4 : 1.15)) : (G.powerOutT > 0 ? (Math.random() < 0.3 ? 0.5 : 0.12) : 1);
    G.fx.flicker = feelFlicker * (1 - G.fx.blackout) * evFlick;
    G.fx.flashFlicker = (G.flickT > 0 || G.powerOutT > 0)
      ? (Math.random() < 0.4 ? 0.08 : (Math.random() < 0.5 ? 0.55 : 1.2))
      : ((G.ch === 5 || G.ch === 3) && Math.random() < 0.012 ? 0.15 : (1 - G.fx.blackout * 0.9));
    // 이동 — 부드러운 가감속(관성) + 벽에 막힐 때 자연스러운 감쇠
    let mx = 0, mz = 0, analogMag = 1;
    if (input.ax != null && (Math.abs(input.ax) > 0.001 || Math.abs(input.ay) > 0.001)) {
      // 아날로그 조이스틱: 기울인 만큼만 걷는다
      mx = input.ax; mz = input.ay;
      analogMag = Math.min(1, Math.hypot(mx, mz));
    } else {
      if (input.fwd) mz -= 1;
      if (input.back) mz += 1;
      if (input.left) mx -= 1;
      if (input.right) mx += 1;
    }
    const mag = Math.hypot(mx, mz);
    const moving = mag > 0.08;
    if (moving) { mx /= mag; mz /= mag; }
    const sprint = input.run && !G.exhausted && moving && analogMag > 0.6;
    let speed = (sprint ? 3.55 : 2.05) * (input.run && !G.exhausted ? Math.max(0.62, analogMag) : Math.max(0.45, analogMag));
    if (G.exhausted) speed *= 0.66;
    const inWater = waterAt(p.x, p.z);
    if (inWater) speed *= 0.55;
    if (sprint) {
      G.stamina -= dt * 0.30;
      if (G.stamina <= 0) { G.stamina = 0; G.exhausted = true; }
    } else {
      G.stamina = Math.min(1, G.stamina + dt * 0.24);
      if (G.exhausted && G.stamina > 0.28) G.exhausted = false;
    }
    let wx = 0, wz = 0;
    if (moving) {
      const sa = Math.sin(p.a), ca = Math.cos(p.a);
      wx = (mx * ca - mz * sa) * speed;
      wz = (mx * sa + mz * ca) * speed;
    }
    // 목표 속도로 지수 보간 (출발은 살짝 무겁게, 정지는 빠르게)
    const accel = moving ? (G.exhausted ? 6.5 : (sprint ? 9.5 : 11.5)) : 15.0;
    const ak = 1 - Math.exp(-dt * accel);
    p.vx = (p.vx || 0) + (wx - (p.vx || 0)) * ak;
    p.vz = (p.vz || 0) + (wz - (p.vz || 0)) * ak;
    let wishSpd = Math.hypot(p.vx, p.vz);
    if (wishSpd > 0.015) {
      const bx = p.x, bz = p.z;
      G.tryMove(p.vx * dt, p.vz * dt);
      const realSpd = Math.hypot(p.x - bx, p.z - bz) / Math.max(dt, 1e-4);
      if (realSpd < wishSpd * 0.45) { p.vx *= 0.35; p.vz *= 0.35; }
      G.moveSpeed = realSpd;
    } else {
      G.moveSpeed = 0;
    }
    const actuallyMoving = G.moveSpeed > 0.25;
    // 바닥 재질별 발소리 — 실제로 이동한 거리에 맞춰 한 걸음씩
    if (actuallyMoving) {
      const surf = stepSurface(p.x, p.z);
      G.stepDist = (G.stepDist || 0) + G.moveSpeed * dt;
      const stride = sprint ? 1.25 : 0.92;
      if (G.stepDist > stride) {
        G.stepDist = 0;
        WG.Audio.play(surf, sprint ? 0.42 : 0.26, 0.92 + Math.random() * 0.18);
        if (surf === 'stepWet' && Math.random() < 0.45) WG.Audio.play('drop', 0.16, 1.1);
        if (G.flashOn && Math.random() < 0.12 && WG.GL && WG.GL.ok) WG.GL.burst('hit', p.x, p.z, 0x6a5a40, 0.12);
      }
      // 호흡 (달리면 거칠게)
      G.breathT = (G.breathT || 0) + dt * (sprint ? 1.35 : 0.55);
      if (G.breathT > 1) { G.breathT = 0; WG.Audio.play(sprint ? 'breathFast' : 'breath', sprint ? 0.28 : 0.16); }
    } else {
      G.stepDist = 0;
      // 서 있을 때도 천천히 숨을 쉰다
      G.breathT = (G.breathT || 0) + dt * 0.32;
      if (G.breathT > 1) { G.breathT = 0; WG.Audio.play('breath', 0.13); }
    }
    G.moving = actuallyMoving;
    G.sprinting = sprint && actuallyMoving;
    // 시점 바운스 — 걷기/달리기/물속을 구분한 헤드 바브 + 좌우 흔들림
    const breath = Math.sin(G.t * 1.35) * 0.012;
    G.bobPhase = (G.bobPhase || 0) + dt * (2.6 + G.moveSpeed * (inWater ? 1.4 : 2.35));
    const bobAmp = inWater ? 0.026 : (sprint ? 0.037 : 0.017);
    const bob = actuallyMoving ? Math.sin(G.bobPhase) * bobAmp : 0;
    const bobSide = actuallyMoving ? Math.cos(G.bobPhase * 0.5) * (inWater ? 0.006 : 0.004) : 0;
    p.eye = U.EYE_H + breath + bob;
    p.bobSide = bobSide;
    p.swayX = (p.swayX || 0) + ((actuallyMoving ? Math.sin(G.bobPhase * 0.5) * 0.012 + (p.vx || 0) * 0.004 : 0) - (p.swayX || 0)) * Math.min(1, dt * 6);
    // 손전등 상태는 UI/키 입력이 소유한다 (매 프레임 덮어쓰지 않는다)
    if (G.input.flash !== G.flashOn) G.input.flash = G.flashOn;
    if (G.phase === 'play' && G.input.flash === false && !G.flashOffNoted) { G.flashOffNoted = true; }

    // 부적 천천히 회복
    G.ammoT = (G.ammoT || 0) + dt;
    if (G.ammoT > 7 && G.ammo < 4) { G.ammoT = 0; G.ammo++; WG.UI.updateHud(); }
    // 챕터 로직
    if (G.ch === 3) updateCh3(dt);
    else if (G.ch === 4) updateCh4(dt);
    else if (G.ch === 6) updateCh6(dt);
    else if (G.ch === 1 || G.ch === 5) updateItemsReveal();
    // 동료
    updateAllies(dt);
    // 근접 위험도
    let danger = 0;
    for (let i = 0; i < G.enemies.length; i++) {
      const e = G.enemies[i];
      if (e.dead || (e.type === 'soul')) continue;
      const d = U.dist(p.x, p.z, e.x, e.z);
      const fear = e.type === 'hand' ? 7.5 : 6.5;
      if (d < fear) danger = Math.max(danger, 1 - d / fear);
      // 더 미믹식 연출: 어둠 속에서 눈빛만 먼저 보인다
      const seen = d < 13 && losClear(p.x, p.z, e.x, e.z);
      e.dread = seen ? Math.max(0, 1 - d / 13) : 0;
    }
    G.fx.danger = Math.max(G.fx.danger, danger * 0.85);
    // 피가 적을 때는 화면 가장자리에 먹물/핏빛이 스민다
    if (!G.invuln && G.hp <= 1) G.ink = Math.max(G.ink, 0.34);
    // 보스·괴물 근접도 + 점프스케어 공포 → 심장박동 가속 · BGM 긴장 고조 · 붉은 비네트
    let bossNear = 0;
    if (G.ch === 3) { const h = G.enemies.find(function (x) { return x.type === 'hand' && !x.dead; }); if (h) bossNear = Math.max(0, 1 - U.dist(p.x, p.z, h.x, h.z) / 11) * 0.85; }
    if (G.ch === 4 && G.boss4 && !G.boss4.dead) bossNear = Math.max(0.25, (1 - U.dist(p.x, p.z, G.boss4.x, G.boss4.z) / 13) * 0.9);
    if (G.ch === 6 && G.boss6 && !G.boss6.dead) bossNear = Math.max(0.25, (1 - U.dist(p.x, p.z, G.boss6.x, G.boss6.z) / 13) * 0.9);
    const fearLv = Math.min(1, Math.max(danger, G.fear || 0, bossNear));
    if (fearLv > 0.28) {
      G.hbT = (G.hbT || 0) + dt;
      const hbInt = 0.74 - 0.46 * fearLv;
      if (G.hbT > hbInt) { G.hbT = 0; WG.Audio.play('heartbeat', 0.34 + fearLv * 0.52, 1 + fearLv * 0.05); }
    } else G.hbT = 0;
    G._tenT = (G._tenT || 0) - realDt;
    if (G._tenT <= 0) {
      G._tenT = 0.22;
      if (WG.Audio.setTension) WG.Audio.setTension(fearLv);
      if (WG.UI.setFear) WG.UI.setFear((G.fear || 0) * 0.55 + danger * 0.4 + (bossNear > 0.4 ? 0.12 : 0));
    }
    // 스크립트 공포 이벤트 — 아무 일 없는 복도가 없도록
    if (G.ch === 3 && !G._ch3Intro && G.t > 2.6) {
      G._ch3Intro = true;
      G.scare('hand', { short: true, sound: 'stinger', vol: 0.9, flash: false, fear: 0.8 });
      if (WG.UI.silhouette) WG.UI.silhouette('hand', { mode: 'flick', sound: false });
    }
    G.eventT = (G.eventT == null ? 5 : G.eventT) - dt;
    if (G.eventT <= 0) {
      const intense = (G.boss4 && !G.boss4.dead) || (G.boss6 && !G.boss6.dead) || G.ch === 3;
      G.eventT = (intense ? 8.5 : 5.2) + Math.random() * (intense ? 5.5 : 5.2);
      if (G.t > 2.2 && !G.cine) triggerScriptEvent();
    }
    // 터치 프롬프트 갱신
    if (G.propT) G.propT -= dt;
    if (!G.propT || G.propT <= 0) { G.propT = 0.12; WG.UI.updatePrompt(nearestInteract()); }
    WG.UI.updateHudLight();
    // 멀티
    if (WG.Net && WG.Net.tick) WG.Net.tick(dt);
  };

  function updateItemsReveal() {
    // 5장: 은반지 단서는 교실에 이미 존재. 추가 없음.
  }

  // ── 3장: 손박령 추격 (천장·벽을 긁으며 기어오기 · 빛에 움찔·역습) ──
  function updateCh3(dt) {
    const p = G.player;
    const e = G.enemies.find(function (x) { return x.type === 'hand'; });
    if (!e || e.dead) return;
    if (e.stun > 0) {
      e.stun -= dt;
      if (e.winceT > 0) { e.winceT -= dt; e.state = 'wince'; }
      else e.state = 'stun';
      e.y = U.lerp(e.y || 0, 0, Math.min(1, dt * 5));
      if (WG.GL && WG.GL.ok) { WG.GL.shake(0.05); }
      return;
    }
    if (e.winceT > 0) e.winceT = 0;
    const d = U.dist(p.x, p.z, e.x, e.z);
    // 빛(손전등)·소리(달리기)·은신 여부로 손박령의 시야 반경이 달라진다
    const sightR = e.sight * (WG.HX && WG.HX.sightMul ? WG.HX.sightMul(e) : 1);
    const canSee = d < sightR && losClear(e.x, e.z, p.x, p.z);
    if (canSee && d < sightR) { e.lastSeen = 3.5; e.target = { x: p.x, z: p.z }; }
    else e.lastSeen -= dt;
    if (e.lastSeen <= 0) e._scared = false;
    if (canSee && d < 6.5 && !e._scared && e.stun <= 0 && (e.lungeT || 0) <= 0 && !e.winceT) {
      // 시야에 들어온 순간의 기습 컷
      e._scared = true;
      G.scare('hand', { short: true, sound: 'stinger', vol: 0.95, flash: false, fear: 0.85 });
    }

    // ── 손전등을 비추면 잠깐 멈칫, 오래 비추면 역으로 덮친다 ──
    const facing = Math.atan2(e.x - p.x, -(e.z - p.z));
    const aimed = Math.abs(U.angDiff(facing, p.a)) < 0.42 && canSee && d < 6.5;
    const lit = G.flashOn && aimed;
    e.lit = lit ? (e.lit || 0) + dt : Math.max(0, (e.lit || 0) - dt * 1.6);
    // 빛을 받은 직후: 어둠 속에서 눈빛만 번뜩인다 (미믹식 기습 예고)
    if (lit && e.lit > 0.06 && !e._eyeFlash) {
      e._eyeFlash = 1;
      WG.Audio.play('whisper', 0.5, 1.35);
      if (WG.GL && WG.GL.ok) WG.GL.burst('hit', e.x, e.z, 0xff2a3a, 1.3);
      e.eyeT = 0.55;
    }
    if (!lit || e.stun > 0) e._eyeFlash = 0;
    if (e.eyeT > 0) e.eyeT -= dt;
    if (lit && e.lit > 0.42 && (e.winceT || 0) <= 0 && (e.lungeT || 0) <= 0 && e.stun <= 0) {
      if (!e.enraged && e.lit < 2.1) {
        // 움찔: 빛을 피해 몸을 접는다
        e.winceT = 1.15; e.stun = 1.15; e.lit = 0; e.y = 0;
        e.state = 'wince';
        WG.Audio.play('wince', 1.0);
        if (WG.GL && WG.GL.ok) { WG.GL.burst('hit', e.x, e.z, 0xdfe8ff, 1.1); WG.GL.shake(0.16); }
        WG.UI.toast('👁 빛을 맞은 손박령이 움찔 물러난다.', 'good');
        G.ammo = Math.min(9, G.ammo + 1);
        return;
      }
      if (!e.enraged && e.lit >= 2.1) {
        // 역습: 빛에 익숙해져 덮쳐 온다
        e.enraged = 1; e.lungeT = 0.62; e.state = 'lunge';
        e.lungeDir = Math.atan2(p.x - e.x, -(p.z - e.z));
        e.lit = 0; e.y = 0.3;
        WG.Audio.play('scratch', 1.0); WG.Audio.play('roar', 0.7);
        G.scare('hand', { sound: 'jumpscare', stinger: true, flashColor: '#ff1828', fear: 1 });
        WG.UI.toast('❗ 손박령이 빛에 익숙해졌다 — 덮쳐 온다!', 'warn');
        if (WG.GL && WG.GL.ok) { WG.GL.shake(0.5); WG.GL.burst('scratch', e.x, e.z, 0xff4060, 1.0); }
        return;
      }
    }
    if (e.winceT > 0) { e.winceT -= dt; return; }
    if (e.lungeT > 0) {
      e.lungeT -= dt;
      e.state = 'lunge';
      moveMonster(e, p.x, p.z, 5.4, dt);
      if (e.scratchT <= 0) {
        e.scratchT = 0.12;
        WG.Audio.play('scratch', 0.6, 1.1);
        if (WG.GL && WG.GL.ok) WG.GL.burst('scratch', e.x, e.z, 0xff4060, 1.2);
      } else e.scratchT -= dt;
      if (d < 1.5 && !(G.hide && G.hide.on)) { G.hurt(1); e.lungeT = 0; e.lungeDir = null; e.enraged = 1.2; }
      return;
    }
    if (e.enraged > 0) e.enraged -= dt * 0.35;

    // ── 천장·벽을 긁으며 기어가기 ──
    e.crawlT = (e.crawlT || 6) - dt;
    if (e.crawl > 0) {
      e.crawl -= dt;
      e.state = 'crawl';
      e.y = U.lerp(e.y || 0, 1.5, Math.min(1, dt * 4));
      e.scratchT = (e.scratchT || 0) - dt;
      if (e.scratchT <= 0) {
        e.scratchT = 0.34;
        WG.Audio.play('scratch', 0.55, 0.85 + Math.random() * 0.4);
        if (WG.GL && WG.GL.ok) WG.GL.burst('scratch', e.x, e.z, 0xff3a5a, 2.0);
      }
      moveMonster(e, e.target ? e.target.x : p.x, e.target ? e.target.z : p.z, 2.35, dt);
      if (e.crawl <= 0) e.crawlT = 7 + Math.random() * 4;
      return;
    }
    if (e.crawlT <= 0 && e.lastSeen > 0) {
      e.crawl = 2.2 + Math.random() * 1.4;
      WG.Audio.play('scratch', 0.9, 0.8);
      WG.UI.toast('❗ 천장에서 손톱 긁는 소리가 들린다.', 'warn');
      if (WG.GL && WG.GL.ok) { WG.GL.shake(0.22); WG.GL.burst('scratch', e.x, e.z, 0xff3a5a, 2.2); }
      return;
    }
    e.y = U.lerp(e.y || 0, 0, Math.min(1, dt * 5));

    if (e.lastSeen > 0) {
      e.state = 'chase';
      if (d < 1.35 && !(G.hide && G.hide.on)) { G.hurt(1); e.lastSeen = 1.2; e.stun = 1.1; }
    } else {
      e.state = 'patrol';
    }
    let tx, tz;
    if (e.state === 'chase' && e.target) { tx = e.target.x; tz = e.target.z; }
    else {
      const cr = e.cruise[e.cruiseI];
      tx = cr[0]; tz = cr[1];
      if (U.dist(e.x, e.z, tx, tz) < 0.6) e.cruiseI = (e.cruiseI + 1) % e.cruise.length;
    }
    const sp = e.state === 'chase' ? e.speed * 1.28 : e.speed * 0.75;
    moveMonster(e, tx, tz, sp, dt);
    if (Math.random() < dt * 0.5) WG.Audio.play('handCrawl', 0.3, 0.9 + Math.random() * 0.3);
  }

  function moveMonster(e, tx, tz, sp, dt) {
    const dx = tx - e.x, dz = tz - e.z;
    const d = Math.hypot(dx, dz);
    if (d < 0.05) return;
    e.dir = Math.atan2(dx, dz);
    const nx = e.x + (dx / d) * sp * dt;
    const nz = e.z + (dz / d) * sp * dt;
    // 벽 통과 방지 (축 분리)
    if (canStand(nx, e.z, 0.34)) e.x = nx;
    else {
      const alt = e.z + (dz / d) * sp * dt;
      if (canStand(e.x, alt, 0.34)) e.z = alt;
      else { e.cruiseI = ((e.cruiseI || 0) + 1) % (e.cruise ? e.cruise.length : 1); }
    }
    if (canStand(e.x, nz, 0.34)) e.z = nz;
  }

  // ── 4장: 영혼 · 악귀 · 시네온나 ──────────────────────────
  function updateCh4(dt) {
    const p = G.player;
    // 영혼: 궤도 + 감속/시야 방해
    G.slowT = 0;
    for (let i = 0; i < G.enemies.length; i++) {
      const e = G.enemies[i];
      if (e.type !== 'soul' || e.dead) continue;
      e.ph += dt * 0.55;
      e.x = e.orbit[0] + Math.cos(e.ph) * e.r;
      e.z = e.orbit[1] + Math.sin(e.ph * 0.85) * e.r;
      let d = U.dist(p.x, p.z, e.x, e.z);
      if (d < 3.0) {
        // 플레이어 바로 앞을 막지 않도록 밀어낸다
        const ang = Math.atan2(e.x - p.x, e.z - p.z) || 0;
        e.x = p.x + Math.sin(ang) * 3.0;
        e.z = p.z + Math.cos(ang) * 3.0;
        d = 3.0;
      }
      if (d < 4.2) { G.slowT = Math.max(G.slowT, 1 - d / 4.2); e.fearT = 0.5; }
      else e.fearT = Math.max(0, (e.fearT || 0) - dt);
    }
    // 악귀 스폰
    G.impTimer -= dt;
    const impCount = G.enemies.filter(function (x) { return x.type === 'imp' && !x.dead; }).length;
    if (G.impTimer <= 0 && impCount < 4 && G.chState.altars >= 1) {
      G.impTimer = 4.5 + Math.random() * 3;
      const spots = [[3.5, 3.5], [23.5, 3.5], [3.5, 19.5], [23.5, 19.5], [9.5, 3.5], [17.5, 19.5], [3.5, 11.5], [23.5, 11.5]];
      const far = spots.filter(function (s) { return U.dist(s[0], s[1], p.x, p.z) > 5; });
      const sp = U.choice(far.length ? far : spots);
      G.enemies.push({ eid: 'imp' + Math.random().toString(36).slice(2, 7), type: 'imp', x: sp[0], z: sp[1], hp: 3, ph: Math.random() * 6, state: 'attack', stun: 0 });
      WG.Audio.play('imp', 0.55);
    }
    // 악귀 추격
    for (let i = 0; i < G.enemies.length; i++) {
      const e = G.enemies[i];
      if (e.type !== 'imp' || e.dead) continue;
      if (e.stun > 0) { e.stun -= dt; continue; }
      const d = U.dist(p.x, p.z, e.x, e.z);
      if (d < 1.0) { e.dead = true; G.hurt(1); WG.Audio.play('impHit', 1.0); if (WG.GL && WG.GL.ok) WG.GL.burst('imp', e.x, e.z, 0xff5a3a, 0.9); }
      else moveMonster(e, p.x, p.z, 1.85, dt);
    }
    // 보스
    const b = G.boss4;
    if (b && !b.dead) updateBoss4(b, dt);
    if (G.boss4 && !G.boss4.dead) G.portalOpen = false;
  }

  function updateBoss4(b, dt) {
    const p = G.player;
    const d = U.dist(p.x, p.z, b.x, b.z);
    b.age = (b.age || 0) + dt;
    b.dir = Math.atan2(p.x - b.x, -(p.z - b.z));
    if (b.stun > 0) {
      b.stun -= dt; b.state = 'stun';
      if (WG.GL && WG.GL.ok && Math.random() < dt * 12) WG.GL.burst('tele', b.x, b.z, 0x9a6aff, 1.5);
      return;
    }
    b.grace = Math.max(0, (b.grace || 0) - dt);
    b.hitCd = Math.max(0, b.hitCd - dt);
    if (b.grace > 0) { b.actT = Math.max(b.actT || 0, 0.4); return; }
    const aimed = Math.abs(U.angDiff(Math.atan2(b.x - p.x, -(b.z - p.z)), p.a)) < 0.5 && losClear(p.x, p.z, b.x, b.z);

    // ── 시선 고정 (gaze) ──
    if (b.state === 'gaze') {
      G.gaze = 1;
      b.gazeT -= dt;
      // 머리카락이 일제히 들리고 눈이 번쩍 — 붉은 잔상이 주위에 남는다
      if (WG.GL && WG.GL.ok && Math.random() < dt * 9) {
        const gx = b.x - Math.sin(b.dir) * 0.65, gz = b.z + Math.cos(b.dir) * 0.65;
        WG.GL.ghost('cinaonna', gx, gz, 0.05, b.dir);
      }
      if (Math.random() < dt * 2.2) WG.Audio.play('gaze', 0.55);
      if (b.gazeT <= 0) {
        G.gaze = 0;
        if (aimed) {
          // 마주봤다 → 그대로 덮친다
          b.state = 'dash'; b.dashDir = b.dir; b.dashRun = 0.78; b.dashGhost = 0.05;
          WG.Audio.play('dash', 1.0); WG.Audio.play('roar', 0.5);
          WG.UI.flashScreen('#ff2030', 0.25);
          G.scare('cinaonna', { short: true, sound: 'jumpscare', vol: 0.85, flash: false, fear: 0.9 });
          G.warn = { x: p.x, z: p.z, r: 1.6, t: 0.5, t0: 0.5, color: 0xff2040 };
        } else {
          // 시선을 피했다 → 불안하게 기어와 다시 자리를 잡는다
          b.state = 'chase';
          if (WG.GL && WG.GL.ok) WG.GL.shake(0.2);
        }
        b.actT = 1.6 + Math.random();
      }
      return;
    }
    b.actT = (b.actT == null ? 2.6 : b.actT) - dt;

    if (b.state === 'dash' && b.dashRun > 0) {
      b.dashRun -= dt;
      moveMonster(b, b.x + Math.sin(b.dashDir) * 3, b.z - Math.cos(b.dashDir) * 3, 6.0, dt);
      b.dashGhost = (b.dashGhost || 0) - dt;
      if (b.dashGhost <= 0) {
        b.dashGhost = 0.055;
        if (WG.GL && WG.GL.ok) WG.GL.ghost('cinaonna', b.x - Math.sin(b.dashDir) * 0.45, b.z + Math.cos(b.dashDir) * 0.45, 0.05, b.dir);
      }
      if (U.dist(p.x, p.z, b.x, b.z) < 1.35 && b.hitCd <= 0) { G.hurt(1); b.hitCd = 1.4; WG.Audio.play('claw', 0.9); }
      if (b.dashRun <= 0) { b.state = 'chase'; b.actT = 1.2 + Math.random(); }
      return;
    }

    if (b.actT <= 0) {
      const roll = Math.random();
      if (roll < 0.42) {
        // 시선 고정 예고
        b.state = 'gaze'; b.gazeT = 1.05;
        G.gaze = 1;
        WG.Audio.play('gaze', 1.0);
        WG.UI.toast('👁 시네온나가 시선을 고정했다 — 눈을 마주치지 마라.', 'warn');
        G.warn = { x: p.x, z: p.z, r: 2.0, t: 1.05, t0: 1.05, color: 0xb060ff };
        if (WG.GL && WG.GL.ok) WG.GL.ghost('cinaonna', b.x, b.z, 0.05, b.dir);
        return;
      } else if (roll < 0.72) {
        // 순간이동 — 잔상을 남기고 사라진다
        if (WG.GL && WG.GL.ok) { WG.GL.ghost('cinaonna', b.x, b.z, 0.05, b.dir); WG.GL.burst('tele', b.x, b.z, 0xb060ff, 1.4); }
        WG.Audio.play('teleport', 0.85);
        let done = false;
        for (let i = 0; i < 24 && !done; i++) {
          const a = Math.random() * Math.PI * 2, r = 1.8 + Math.random() * 2.6;
          const nx = p.x + Math.cos(a) * r, nz = p.z + Math.sin(a) * r;
          if (canStand(nx, nz, 0.4)) {
            b.x = nx; b.z = nz; done = true;
            if (WG.GL && WG.GL.ok) { WG.GL.burst('tele', b.x, b.z, 0xff3050, 1.4); WG.GL.ghost('cinaonna', b.x, b.z, 0.05, b.dir); }
            G.warn = { x: p.x, z: p.z, r: 1.5, t: 0.5, t0: 0.5, color: 0xff3a5a };
          }
        }
        b.actT = 0.9 + Math.random() * 0.8;
        return;
      } else {
        // 바로 돌진
        b.state = 'dash'; b.dashDir = b.dir; b.dashRun = 0.62; b.dashGhost = 0;
        WG.Audio.play('dash', 0.9);
        G.scare('cinaonna', { short: true, sound: 'stinger', vol: 0.8, flash: false, fear: 0.75 });
        G.warn = { x: p.x, z: p.z, r: 1.7, t: 0.45, t0: 0.45, color: 0xff2040 };
        return;
      }
    }
    // 추격 (부유하며 다가옴)
    b.state = 'chase';
    if (d > 1.25) moveMonster(b, p.x, p.z, 1.55, dt);
    if (Math.random() < dt * 1.4 && WG.GL && WG.GL.ok) WG.GL.ghost('cinaonna', b.x - Math.sin(b.dir) * 0.5, b.z + Math.cos(b.dir) * 0.5, 0.05, b.dir);
    if (d < 1.15 && b.hitCd <= 0) { G.hurt(1); b.hitCd = 1.6; WG.Audio.play('claw', 1.0); }
    if (b.hp <= 0 && !b.dead) { b.dead = true; G.onBoss4Dead(); }
  }

  // ── 6장: 수달귀 ─────────────────────────────────────────
  function updateCh6(dt) {
    const b = G.boss6;
    if (!b || b.dead) return;
    const p = G.player;
    const d = U.dist(p.x, p.z, b.x, b.z);
    if (b.state === 'dormant') {
      // 잠복: 물 밑에서 원을 그리며 움직임 (수면에 파문)
      b.ph = (b.ph || 0) + dt * 0.6;
      b.x = 15.5 + Math.cos(b.ph) * 3.2;
      b.z = 11.5 + Math.sin(b.ph * 0.8) * 2.6;
      if (Math.random() < dt * 1.2 && WG.GL && WG.GL.ok) WG.GL.ripple(b.x, b.z, 0x4fd8f0);
      return;
    }
    b.hitCd = Math.max(0, (b.hitCd || 0) - dt);
    b.grace = Math.max(0, (b.grace || 0) - dt);
    if (b.vulnerable > 0) b.vulnerable -= dt;
    if (b.grace > 0) { b.jaw = 0.3; b.submerged = false; return; }
    if (b.stun > 0) { b.stun -= dt; b.jaw = 0.15; return; }
    b.atkTimer -= dt;
    // 수면 파문 (이동 중)
    if (Math.random() < dt * (b.state === 'dive' ? 8 : 3) && WG.GL && WG.GL.ok) WG.GL.ripple(b.x, b.z, b.state === 'dive' ? 0x7fe0ff : 0x4fd8f0);

    // ── 잠수: 거품만 보임 ──
    if (b.state === 'dive') {
      b.submerged = true;
      b.diveT -= dt;
      b.y = -1.4;
      // 물속에서 플레이어 쪽으로 접근
      const pdx = p.x - b.x, pdz = p.z - b.z;
      const pd = Math.hypot(pdx, pdz) || 1;
      b.x = U.clamp(b.x + (pdx / pd) * 2.1 * dt, 9.6, 21.4);
      b.z = U.clamp(b.z + (pdz / pd) * 2.1 * dt, 5.6, 17.4);
      b.bubT = (b.bubT || 0) - dt;
      if (b.bubT <= 0) {
        b.bubT = 0.14;
        if (WG.GL && WG.GL.ok) {
          WG.GL.burst('bubble', b.x + (Math.random() - 0.5) * 0.5, b.z + (Math.random() - 0.5) * 0.5, 0xcaf6ff, 0.3);
          WG.GL.ripple(b.x, b.z, 0x9ae8ff);
          if (Math.random() < 0.45) WG.GL.burst('splash', b.x, b.z, 0x9ae8ff, 0.28);
        }
      }
      if (b.diveT <= 0) {
        // 잠수 기습: 플레이어 바로 앞 물가에서 솟구침
        const dir = Math.atan2(p.x - 15.5, -(p.z - 11.5));
        const nx = U.clamp(15.5 + Math.sin(dir) * 3.4, 9.7, 21.3);
        const nz = U.clamp(11.5 - Math.cos(dir) * 3.0, 5.7, 17.3);
        b.x = nx; b.z = nz; b.y = -0.6; b.state = 'emerge'; b.emergeT = 0.8;
        b.submerged = false;
        G.warn = { x: nx, z: nz, r: 2.3, t: 0.65, t0: 0.65, color: 0x4fe0f0 };
        WG.Audio.play('splash', 1.0); WG.Audio.play('roar', 0.7);
        G.scare('otter', { sound: 'jumpscare', stinger: true, flashColor: '#5fe4ff', fear: 1 });
        if (WG.GL && WG.GL.ok) {
          WG.GL.burst('splash', nx, nz, 0x9ae8ff, 0.4);
          WG.GL.burst('bubble', nx, nz, 0xa8f0ff, 0.3);
          WG.GL.ripple(nx, nz, 0x9ae8ff);
          WG.GL.shake(0.35);
        }
        WG.UI.toast('🌊 수달귀가 물속에서 튀어나온다!', 'warn');
      }
      return;
    }
    if (b.state === 'emerge') {
      b.emergeT -= dt;
      b.y = Math.min(0, b.y) + dt * 2.2;
      b.jaw = 0.85;
      b.emergeFx = (b.emergeFx || 0) - dt;
      if (b.emergeFx <= 0) {
        b.emergeFx = 0.16;
        WG.Audio.play('splash', 0.35);
        if (WG.GL && WG.GL.ok) { WG.GL.burst('splash', b.x, b.z, 0x9ae8ff, 0.3); WG.GL.ripple(b.x, b.z, 0x9ae8ff); }
      }
      if (U.dist(p.x, p.z, b.x, b.z) < 2.0 && b.hitCd <= 0) { G.hurt(1); b.hitCd = 1.3; }
      if (b.emergeT <= 0) {
        b.state = 'active'; b.atkTimer = 1.9;
        // 솟구친 직후 잠깐 약점 노출
        b.vulnerable = Math.max(b.vulnerable || 0, 1.1);
      }
      return;
    }
    // active: 물결 공격 + 돌진 + 잠수
    b.jaw = 0.25 + 0.35 * Math.max(0, Math.sin(G.t * 2.2));
    if (b.submerged) b.submerged = false;
    if (b.atkTimer <= 0) {
      const roll = Math.random();
      if (roll < 0.38) {
        // 물 파동 3연타: 경고 링이 플레이어 위치로
        b.state = 'wave'; b.waveT = 1.0; b.waveHits = 0; b.waveNext = 0;
        G.warn = { x: p.x, z: p.z, r: 2.5, t: 0.95, t0: 0.95, color: 0x4fe0f0 };
        WG.Audio.play('wave', 1.0);
        if (WG.GL && WG.GL.ok) WG.GL.ripple(p.x, p.z, 0x7fe0ff, 0.28);
      } else if (roll < 0.68) {
        b.state = 'dash'; b.dashT = 0.9; b.dashDir = Math.atan2(p.x - b.x, -(p.z - b.z));
        WG.Audio.play('roar', 1.0);
        G.scare('otter', { short: true, sound: 'stinger', vol: 0.85, flash: false, fear: 0.8 });
        G.warn = { x: p.x, z: p.z, r: 2.0, t: 0.5, t0: 0.5, color: 0xff3a4a };
      } else {
        b.state = 'dive'; b.diveT = 1.25; b.y = -1.2; b.bubT = 0;
        WG.Audio.play('dive', 0.9);
        if (WG.GL && WG.GL.ok) WG.GL.ripple(b.x, b.z, 0x7fe0ff);
      }
      b.atkTimer = 3.2 + Math.random() * 1.2;
      return;
    }
    if (b.state === 'wave') {
      b.waveT -= dt;
      b.jaw = 1.0;
      // 파동이 3번 퍼진다 — 링이 지나갈 때마다 판정
      b.waveNext = (b.waveNext == null ? 0 : b.waveNext) - dt;
      if (b.waveNext <= 0) {
        b.waveNext = 0.3;
        const w1 = G.warn;
        if (w1 && U.dist(p.x, p.z, w1.x, w1.z) < 2.4) { G.hurt(1); WG.Audio.play('splash', 0.5); }
        if (WG.GL && WG.GL.ok) { WG.GL.ripple(w1 ? w1.x : b.x, w1 ? w1.z : b.z, 0x9ae8ff, 0.26); WG.GL.burst('splash', w1 ? w1.x : b.x, w1 ? w1.z : b.z, 0x9ae8ff, 0.3); }
      }
      // 파동이 퍼지는 동안 경고 위치에 파문이 계속 생김
      if (Math.random() < dt * 14 && WG.GL && WG.GL.ok) WG.GL.ripple(p.x + (Math.random() - 0.5), p.z + (Math.random() - 0.5), 0x7fe0ff, 0.26);
      if (b.waveT <= 0) {
        const w = G.warn;
        if (w && U.dist(p.x, p.z, w.x, w.z) < 2.4) G.hurt(1);
        if (WG.GL && WG.GL.ok) { WG.GL.burst('splash', w ? w.x : b.x, w ? w.z : b.z, 0x9ae8ff, 0.35); WG.GL.ripple(w ? w.x : b.x, w ? w.z : b.z, 0x9ae8ff); }
        WG.UI.flashScreen('#4fe0f0', 0.22);
        b.state = 'active';
        G.warn = null;
        // 파동 직후 약점이 드러난다 (부적 2배)
        b.vulnerable = 1.5;
        WG.UI.toast('✦ 수달귀의 이마에 봉인 인장이 드러났다 — 지금 부적을 꽂아라!', 'good');
        if (WG.GL && WG.GL.ok) WG.GL.burst('seal', b.x, b.z, 0xffd24a, 1.4);
      }
      return;
    }
    if (b.state === 'dash') {
      b.dashT -= dt;
      moveMonster(b, b.x + Math.sin(b.dashDir) * 3, b.z - Math.cos(b.dashDir) * 3, 3.6, dt);
      b.x = U.clamp(b.x, 9.6, 21.4); b.z = U.clamp(b.z, 5.6, 17.4);
      if (Math.random() < dt * 12 && WG.GL && WG.GL.ok) { WG.GL.burst('splash', b.x, b.z, 0x9ae8ff, 0.25); WG.GL.ripple(b.x, b.z, 0x7fe0ff); }
      if (U.dist(p.x, p.z, b.x, b.z) < 1.7 && b.hitCd <= 0) { G.hurt(1); b.hitCd = 1.5; }
      if (b.dashT <= 0) b.state = 'active';
      return;
    }
    // 플레이어 쪽으로 느리게 이동 (물속)
    const pdx = p.x - b.x, pdz = p.z - b.z;
    const pd = Math.hypot(pdx, pdz) || 1;
    const sp = 1.1;
    b.x = U.clamp(b.x + (pdx / pd) * sp * dt, 9.6, 21.4);
    b.z = U.clamp(b.z + (pdz / pd) * sp * dt, 5.6, 17.4);
    b.dir = Math.atan2(pdx, pdz);
    if (U.dist(p.x, p.z, b.x, b.z) < 1.5 && b.hitCd <= 0) { G.hurt(1); b.hitCd = 1.4; }
    void d;
  }

  // ── 동료 AI ─────────────────────────────────────────────
  // 동료가 귀신·보스에게 닿으면 실제로 끌려가 탈락한다 (리스폰해도 G.allyDown 슬롯은 돌아오지 않음)
  function downAlly(a, kind) {
    if (!a || a.dead) return;
    a.dead = true;
    if (!G.allyDown) G.allyDown = {};
    if (a.slot != null) G.allyDown[a.slot] = true;
    const label = kind === 'cinaonna' ? '시네온나' : kind === 'otter' ? '수달귀' : kind === 'imp' ? '악귀' : '손박령';
    WG.Audio.play('hurt', 0.75); WG.Audio.play('impHit', 0.85);
    if (WG.GL && WG.GL.ok) { WG.GL.burst('scratch', a.x, a.z, 0xff4060, 1.2); WG.GL.burst('imp', a.x, a.z, 0x7fe0ff, 0.7); WG.GL.shake(0.18); }
    const rest = G.allies.filter(function (x) { return x !== a && !x.dead; }).length;
    if (WG.UI && WG.UI.toast) WG.UI.toast('💀 ' + (a.name || '동료') + '가 ' + label + '에게 끌려갔다! (' + rest + '명 남음)', 'warn');
    if (WG.Auto && WG.Auto.onAllyDown) WG.Auto.onAllyDown(a, kind);
  }
  // ── 능동 AI 동료: 목표(단서·수색·이동)를 향해 실제로 뛰놀고, 손전등을 비추며, 귀신이 오면 비명과 함께 도망친다 ──
  function allySay(a, text, dur, urgent) {
    if (!a || !text) return;
    const now = Date.now();
    if (!urgent && a._sayLock && now < a._sayLock) return;
    a.say = text; a.sayT = dur || 1.4;
    if (urgent) a._sayLock = now + 1100;
  }
  G.allySay = allySay;

  function allyThreat(a) {
    let best = null, bd = 1e9;
    for (let i = 0; i < G.enemies.length; i++) {
      const e = G.enemies[i];
      if (e.dead || e.type === 'soul') continue;
      const rad = e.type === 'hand' ? 5.4 : e.type === 'cinaonna' ? 6.2 : e.type === 'otter' ? 6.4 : e.type === 'imp' ? 3.2 : 0;
      if (!rad) continue;
      const d = U.dist(a.x, a.z, e.x, e.z);
      if (d < rad && d < bd) { bd = d; best = e; }
    }
    return best ? { e: best, d: bd } : null;
  }

  function allyScream(a, e) {
    let lines;
    if (!e) lines = ['으아악, 위험해!', '피해야 해!'];
    else if (e.type === 'hand') lines = ['꺄아악! 손박령이야!', '저기, 손이 온다!', '도망쳐!!'];
    else if (e.type === 'cinaonna') lines = ['시네온나다… 눈 보지 마!', '저 얼굴이 움직여!', '물러나!!'];
    else if (e.type === 'otter') lines = ['수달귀가 물에서 나온다!', '파도 온다, 피해!', '수면이 갈라진다!'];
    else lines = ['악귀다, 피해!', '저것이 따라온다!'];
    allySay(a, lines[Math.floor(Math.random() * lines.length)], 1.5, true);
    if (WG.Audio) WG.Audio.play('breath', 0.42);
  }

  // 벽·코너를 피해 괴물 반대 방향으로 실제로 달아난다
  function allyFleeStep(a, cx, cz, speed, dt) {
    let dx = a.x - cx, dz = a.z - cz;
    const m = Math.hypot(dx, dz) || 1;
    dx /= m; dz /= m;
    const base = Math.atan2(dx, dz);
    const offs = [0, 0.4, -0.4, 0.8, -0.8, 1.2, -1.2, 1.6, -1.6, 2.0, -2.0, 2.5, -2.5, 3.14];
    const look = 0.9;
    for (let i = 0; i < offs.length; i++) {
      const ang = base + offs[i];
      const sx = Math.sin(ang), sz = Math.cos(ang);
      const nx = a.x + sx * look, nz = a.z + sz * look;
      if (!canStand(nx, nz, 0.24)) continue;
      const mv = speed * dt;
      if (canStand(a.x + sx * mv, a.z, 0.24)) a.x += sx * mv;
      if (canStand(a.x, a.z + sz * mv, 0.24)) a.z += sz * mv;
      a.a += U.angDiff(ang, a.a) * Math.min(1, dt * 10);
      a.moving = true;
      return true;
    }
    a.moving = false;
    return false;
  }

  // 1인칭 카메라를 동료 몸이 가리지 않도록 플레이어와 최소 간격을 유지한다
  function allyAvoidPlayer(a) {
    const p = G.player; if (!p) return;
    let dx = a.x - p.x, dz = a.z - p.z;
    const d = Math.hypot(dx, dz);
    if (d >= 0.72) return;
    if (d < 1e-3) { dx = 0.02; dz = 0.02; }
    const m = Math.hypot(dx, dz) || 1;
    const rx = dx / m, rz = dz / m;
    // 좁은 복도를 막지 않도록 '옆으로 비켜서기'를 먼저 시도하고, 불가능하면 카메라 근접 시 렌더러가 숨긴다
    const cands = [
      [p.x - rz * 0.82, p.z + rx * 0.82],
      [p.x + rz * 0.82, p.z - rx * 0.82],
      [p.x + rx * 0.82, p.z + rz * 0.82],
      [p.x - rz * 0.6, p.z + rx * 0.6],
      [p.x + rz * 0.6, p.z - rx * 0.6],
    ];
    for (let i = 0; i < cands.length; i++) {
      const nx = cands[i][0], nz = cands[i][1];
      if (canStand(nx, nz, 0.22)) { a.x = nx; a.z = nz; return; }
    }
  }

  function allyCells() {
    if (G._allyCellsCh === G.ch && G._allyCells) return G._allyCells;
    const out = [], map = G.mapArr || [];
    for (let r = 1; r < map.length - 1; r++) {
      for (let c = 1; c < map[r].length - 1; c++) {
        if (map[r][c] === '.' && canStand(c + 0.5, r + 0.5, 0.25)) out.push([c, r]);
      }
    }
    G._allyCellsCh = G.ch; G._allyCells = out;
    return out;
  }

  function allyPOIs() {
    const out = [];
    // 단서·열쇠·부적 아이템
    for (let i = 0; i < G.items.length; i++) {
      const it = G.items[i];
      if (it.collected || it.hidden) continue;
      const pr = it.type === 'key' ? 5.0 : it.type === 'talisman' ? (G.ch === 3 ? 5.0 : 3.2) : it.type === 'note' ? 2.2 : 1.0;
      out.push({ key: 'i:' + it.id, id: it.id, kind: 'item', x: it.x, z: it.z, prio: pr });
    }
    // 조사 지점·문 (챕터 목표 순서와 무관하게 우선순위로 수색)
    const list = G.interactList || [];
    for (let i = 0; i < list.length; i++) {
      const o = list[i];
      if (o.kind === 'prop') {
        const st = G.propState(o.id);
        if (st && st.done) continue;
        const pt = (o.prop && o.prop.type) || '';
        if (pt === 'portal' && !G.portalOpen) continue;
        let pr = 1.4;
        if (pt === 'locker' || pt === 'stele' || pt === 'sealStone' || pt === 'altar' || pt === 'breaker' || pt === 'station') pr = 4.2;
        else if (pt === 'portal') pr = 5.0;
        else if (pt === 'blackboard' || pt === 'bulletin' || pt === 'motto' || pt === 'shower' || pt === 'shoeCabinet') pr = 1.8;
        out.push({ key: 'p:' + o.id, id: o.id, kind: 'prop', x: o.x, z: o.z, prio: pr });
      } else if (o.kind === 'door') {
        const d = G.doors ? G.doors[o.id] : null;
        if (!d || d.open || d.locked) continue;
        out.push({ key: 'd:' + o.id, id: o.id, kind: 'door', x: o.x, z: o.z, prio: 1.6 });
      }
    }
    return out;
  }

  function allyValidTarget(t) {
    if (!t) return false;
    if (t.kind === 'item') {
      for (let i = 0; i < G.items.length; i++) if (G.items[i].id === t.id) return !G.items[i].collected && !G.items[i].hidden;
      return false;
    }
    if (t.kind === 'prop') { const st = G.propState(t.id); return !(st && st.done); }
    if (t.kind === 'door') { const d = G.doors ? G.doors[t.id] : null; return !!(d && !d.open); }
    return true;
  }

  function allyRoamPoint(a) {
    const cells = allyCells();
    if (!cells.length) return { x: a.x, z: a.z };
    const p = G.player;
    let best = null, bs = -1e9;
    for (let k = 0; k < 26; k++) {
      const c = cells[Math.floor(Math.random() * cells.length)];
      const x = c[0] + 0.5, z = c[1] + 0.5;
      const da = U.dist(x, z, a.x, a.z), dp = U.dist(x, z, p.x, p.z);
      if (da < 3.0) continue;
      const sc = -Math.abs(da - 9) - Math.abs(dp - 7) * 0.25 + Math.random() * 1.5;
      if (sc > bs) { bs = sc; best = { x: x, z: z, cx: c[0], cz: c[1] }; }
    }
    return best || { x: a.x + 1, z: a.z };
  }

  function allyPickTask(a) {
    const claims = {};
    for (let i = 0; i < G.allies.length; i++) {
      const o = G.allies[i];
      if (o !== a && o.targetKey) claims[o.targetKey] = (claims[o.targetKey] || 0) + 1;
    }
    const pois = allyPOIs();
    const tnow = G.t || 0;
    let best = null, bs = -1e9;
    for (let i = 0; i < pois.length; i++) {
      const o = pois[i];
      if (claims[o.key]) continue;
      if (a.done && a.done[o.key] && a.done[o.key] > tnow) continue;
      const d = U.dist(a.x, a.z, o.x, o.z);
      const sc = o.prio * 10 - Math.min(32, d) * 0.45 - (a.lastId === o.id ? 2.5 : 0) + Math.random() * 0.8;
      if (sc > bs) { bs = sc; best = o; }
    }
    if (!best) {
      const rp = allyRoamPoint(a);
      best = { key: 'r:' + Math.floor(rp.x) + ',' + Math.floor(rp.z), x: rp.x, z: rp.z, kind: 'roam', prio: 0.4 };
    }
    a.target = best; a.targetKey = best.key; a.lastId = best.id || null;
    a.path = null; a.pathI = 0; a.pathT = 0; a.scanT = 0; a.stuckT = 0; a.pathFail = 0;
    a.lastPX = a.x; a.lastPZ = a.z;
  }

  function allyFollowPath(a, dt) {
    const A = WG.Auto;
    a.pathT -= dt;
    a.pathFail = a.pathFail || 0;
    if (!a.path || a.pathT <= 0) {
      a.pathT = 0.8;
      if (a.pathFail > 10) return false;
      const np = (A && A.findPath) ? A.findPath(a.x, a.z, a.target.x, a.target.z) : null;
      if (np && np.length) { a.path = np; a.pathI = 0; }
      else { a.path = null; a.pathFail++; }
    }
    let tx = a.target.x, tz = a.target.z;
    if (a.path && a.path.length) {
      while (a.pathI < a.path.length - 1 && U.dist(a.x, a.z, a.path[a.pathI].x, a.path[a.pathI].z) < 0.42) a.pathI++;
      const wp = a.path[a.pathI]; tx = wp.x; tz = wp.z;
    }
    let dx = tx - a.x, dz = tz - a.z;
    const m = Math.hypot(dx, dz);
    if (m < 0.03) { a.moving = false; return U.dist(a.x, a.z, a.target.x, a.target.z) < 1.0; }
    dx /= m; dz /= m;
    const far = U.dist(a.x, a.z, a.target.x, a.target.z);
    const sp = far > 12 ? 3.15 : 2.55;
    const mv = sp * dt;
    let moved = false;
    if (canStand(a.x + dx * mv, a.z, 0.24)) { a.x += dx * mv; moved = true; }
    if (canStand(a.x, a.z + dz * mv, 0.24)) { a.z += dz * mv; moved = true; }
    if (moved) {
      a.a += U.angDiff(Math.atan2(dx, dz), a.a) * Math.min(1, dt * 9);
      a.moving = true;
    } else { a.path = null; a.pathT = 0; a.moving = false; }
    return U.dist(a.x, a.z, a.target.x, a.target.z) < 0.95;
  }

  // 두려움에 빠진 동료가 사거리 안의 괴물에게 부적을 던져 보조한다 (손박령 움츠림 · 보스 경직 · 악귀 퇴마)
  function allySupportThrow(a) {
    if (a.throwCd > 0) return;
    let best = null, bd = 7.6;
    for (let i = 0; i < G.enemies.length; i++) {
      const e = G.enemies[i];
      if (e.dead || e.type === 'soul') continue;
      if (e.type === 'otter' && (e.submerged || e.state === 'dive')) continue;
      const d = U.dist(a.x, a.z, e.x, e.z);
      if (d > bd || !losClear(a.x, a.z, e.x, e.z)) continue;
      bd = d; best = e;
    }
    if (!best) return;
    a.throwCd = 4.0 + Math.random() * 1.8;
    const ty = best.type === 'hand' ? 1.2 : best.type === 'otter' ? 1.5 : best.type === 'cinaonna' ? 1.7 : 0.95;
    G.projectiles.push({ id: 'as' + (G.projN++), kind: 'support', sx: a.x, sz: a.z, sy: 1.25, ty: ty, tx: best.x, tz: best.z, x: a.x, z: a.z, y: 1.25, t: 0, dur: Math.max(0.18, Math.min(0.4, bd * 0.04)), target: null });
    if (WG.Audio) WG.Audio.play('whoosh', 0.55);
    if (best.type === 'imp') {
      best.dead = true;
      if (WG.GL && WG.GL.ok) WG.GL.burst('seal', best.x, best.z, 0xffd24a, 1.0);
      allySay(a, '악귀야, 물러나!', 1.2, false);
    } else {
      best.stun = Math.max(best.stun || 0, best.type === 'hand' ? 1.0 : (best.type === 'otter' && best.vulnerable > 0 ? 0.9 : 0.55));
      if (WG.GL && WG.GL.ok) WG.GL.burst('seal', best.x, best.z, 0xffb05a, 1.0);
      allySay(a, '받아라, 부적!', 1.1, false);
    }
    G._allyThrowT = (G._allyThrowT || 0) + 1;
  }

  function updateAllies(dt) {
    if (!G.allies || !G.allies.length) return;
    for (let i = G.allies.length - 1; i >= 0; i--) {
      const a = G.allies[i];
      if (a.dead) { G.allies.splice(i, 1); continue; }
      // 가해 괴물이 사거리 안에 있으면 동료는 실제로 끌려가 탈락한다 (악귀는 동료를 삼키고 사라진다)
      let killer = null;
      for (let j = 0; j < G.enemies.length; j++) {
        const e = G.enemies[j];
        if (e.dead || e.type === 'soul') continue;
        const r = e.type === 'hand' ? 1.25 : e.type === 'cinaonna' ? 1.2 : e.type === 'otter' ? 1.75 : e.type === 'imp' ? 0.85 : 0;
        if (r > 0 && !e.submerged && U.dist(a.x, a.z, e.x, e.z) < r) { killer = e; break; }
      }
      if (killer) {
        if (killer.type === 'imp') killer.dead = true;
        a.status = '사망'; a.state = 'dead';
        downAlly(a, killer.type);
        G.allies.splice(i, 1);
        continue;
      }
      // 상태 초기화 (구버전 세이브/직접 생성한 동료도 안전하게)
      if (!a.done) a.done = {};
      if (a.throwCd == null) a.throwCd = 1.0;
      if (a.sayT == null) a.sayT = 0;
      if (a.screamCd == null) a.screamCd = 0;
      a.sayT = Math.max(0, a.sayT - dt);
      a.screamCd = Math.max(0, a.screamCd - dt);
      a.throwCd = Math.max(0, a.throwCd - dt);
      a.flashOn = true;

      // ── 위협 감지: 괴물 접근·경고 링 안이면 비명/경고 말풍선과 함께 실제로 도망친다 ──
      const th = allyThreat(a);
      const w = (G.warn && G.warn.t > 0 && U.dist(a.x, a.z, G.warn.x, G.warn.z) < (G.warn.r || 1.6) + 1.0) ? G.warn : null;
      if (th || w) {
        const already = a.fleeing;
        a.fleeing = true; a.state = 'flee'; a.status = '도망 중';
        a.path = null; a.pathT = 0;
        if (!already || a.screamCd <= 0) { a.screamCd = 1.7; allyScream(a, th ? th.e : null); }
        const src = w || th.e;
        // 보스전에서는 부적 보조도 하면서 물러난다 (도망 방향 우선)
        if (th && !w && th.d > 2.6) allySupportThrow(a);
        allyFleeStep(a, src.x, src.z, 4.05, dt);
        allyAvoidPlayer(a);
        continue;
      }
      a.fleeing = false;

      // 목표가 없거나 사라졌으면 챕터 목표/단서/수색 지점을 고른다
      if (!a.target || !allyValidTarget(a.target)) allyPickTask(a);
      if (a.target && a.target.kind === 'roam' && a.scanT > 0) {
        // 수색 중
      }

      // 부적 보조: 사거리 안 괴물에게 던져 경직·퇴마
      allySupportThrow(a);

      if (a.target) {
        const reached = allyFollowPath(a, dt);
        if (reached) {
          if (a.scanT <= 0) {
            a.scanT = a.target.kind === 'roam' ? 1.5 + Math.random() * 1.3 : 2.7 + Math.random() * 1.7;
            a.scanDir = Math.random() < 0.5 ? -1 : 1;
            a.scanPhase = Math.random() * 6.28;
            if (a.target.kind === 'item' || a.target.kind === 'prop') allySay(a, a.target.kind === 'item' ? '단서 발견, 여기 쪽이야!' : '여기 뭔가 있어…', 1.3, false);
            else if (a.target.kind === 'door') allySay(a, '문은 여기 있네.', 1.1, false);
          }
          a.scanT -= dt;
          a.moving = false; a.state = 'search'; a.status = '수색 중';
          a.scanPhase = (a.scanPhase || 0) + dt * (a.scanDir || 1) * 1.5;
          a.a += Math.sin(a.scanPhase * 1.9) * dt * 1.6;
          if (a.scanT <= 0) {
            if (a.target.kind !== 'roam') a.done[a.targetKey] = (G.t || 0) + 16;
            a.scanT = 0; a.scanPhase = 0;
            allyPickTask(a);
          }
        } else if (a.pathFail > 10) {
          if (a.target.kind !== 'roam') a.done[a.targetKey] = (G.t || 0) + 18;
          allyPickTask(a);
        } else {
          a.scanT = 0;
          a.state = 'move'; a.status = '이동 중';
        }
      }
      allyAvoidPlayer(a);
      if (a.moving) { a.moving = true; } // renderer anim uses moving flag
    }
  }

  G.allyStatus = function () {
    const n = Math.min((G.cfg && G.cfg.aiCount) || 0, 6);
    const out = [];
    const p = G.player || { x: 0, z: 0 };
    for (let i = 0; i < n; i++) {
      const a = G.allies.find(function (x) { return x.slot === i; });
      if (a) out.push({ slot: i, name: a.name, status: a.status || '수색 중', alive: true, x: a.x, z: a.z, dist: Math.round(U.dist(a.x, a.z, p.x, p.z) * 10) / 10, fleeing: !!a.fleeing, say: a.sayT > 0 ? a.say : '' });
      else if (G.allyDown && G.allyDown[i]) out.push({ slot: i, name: '동료 ' + (i + 1), status: '사망', alive: false, fleeing: false, say: '' });
      else out.push({ slot: i, name: '동료 ' + (i + 1), status: '대기', alive: false, fleeing: false, say: '' });
    }
    return out;
  };

  // 3D·2D 동료 머리 위 말풍선/상태를 위한 월드→화면 투영
  if (WG.GL && !WG.GL.project) {
    WG.GL.project = function (x, z, y) {
      if (!WG.GL.ok || !WG.GL.camera || !WG.GL.renderer) return null;
      try {
        const cv = WG.GL.renderer.domElement;
        const v = new THREE.Vector3(x * U.CELL, y == null ? 1.9 : y, z * U.CELL).project(WG.GL.camera);
        if (v.z > 1 || v.z < -1) return null;
        return { sx: (v.x * 0.5 + 0.5) * (cv.clientWidth || window.innerWidth), sy: (-v.y * 0.5 + 0.5) * (cv.clientHeight || window.innerHeight), depth: v.z };
      } catch (e) { return null; }
    };
  }

  // ── 입력 초기화 ─────────────────────────────────────────
  G.input = { fwd: false, back: false, left: false, right: false, run: false, flash: true };
})();
