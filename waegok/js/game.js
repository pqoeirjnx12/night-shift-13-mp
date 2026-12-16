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
  G.doors = {};
  G.fx = { flicker: 1, flashFlicker: 1, danger: 0, blackout: 0, talismanT: 0, powerDip: 1 };
  G.warn = null;
  G.portalOpen = false;
  G.paused = false;
  G.cfg = { mode: 'solo', aiCount: 0, diff: 'normal' };
  G.unlocked = 1;
  G.stats = { start: 0, notes: 0, chapters: {} };
  G.rcProps = [];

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
    G.enemies = [];
    G.allies = [];
    G.rcProps = [];
    G.portalOpen = false;
    G.warn = null;
    G.fx = { flicker: 1, flashFlicker: 1, danger: 0, blackout: 0, talismanT: 0, powerDip: 1 };
    G.player = { x: def.spawn.x, z: def.spawn.z, a: def.spawn.a, pitch: 0, eye: U.EYE_H };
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
    if (aiN > 0 && ch !== 4 && ch !== 6) {
      const spots = [[1.8, 1.8], [2.6, 1.8], [1.8, 2.6], [3.4, 1.8], [1.8, 3.4], [4.2, 1.8]];
      for (let i = 0; i < Math.min(aiN, 6); i++) {
        const sp = spots[i % spots.length];
        G.allies.push({ x: sp[0], z: sp[1], a: 0, idx: i, moving: false, tx: sp[0], tz: sp[1], wait: 1 + i * 0.4, role: ['탐색', '수색', '경계'][i % 3] });
      }
    }
    if (WG.GLBoss) WG.GLBoss.reset();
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
    } else if (it.type === 'talisman') {
      G.talismans++;
      G.ammo = Math.min(9, G.ammo + 2);
      WG.UI.toast('📜 ' + (it.name || '봉인 부적') + ' 획득 (' + G.talismans + '/3)', 'talisman');
      WG.Audio.play('seal', 0.9);
      if (WG.GL && WG.GL.ok) WG.GL.burst('seal', it.x, it.z, 0xff8a5a, 1.2);
      WG.UI.updateHud();
      if (G.talismans >= 3) G.openPortal();
    }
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
    if (WG.GL && WG.GL.ok) { WG.GL.shake(1.2); }
    WG.UI.flashScreen('#ffffff', 0.5);
    G.phase = 'outro';
    G.recordChapter();
    setTimeout(function () { WG.UI.playChapterOutro(G.ch); }, 700);
  };

  G.recordChapter = function () {
    if (G.stats.chapters[G.ch] == null || G.stats.chapters[G.ch] < 1) G.stats.chapters[G.ch] = Math.max(1, Math.round(G.t));
    G.unlocked = Math.max(G.unlocked, Math.min(LAST_CH, G.ch + 1));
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
    G.setupChapter(ch);
    G.t = 0;
    G.phase = skipIntro ? 'play' : 'intro';
    WG.UI.enterGame(ch, skipIntro);
    if (WG.GL && WG.GL.ok) WG.GL.build(ch);
    WG.Audio.bgm(true, ch);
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
    };
    G.invuln = Math.max(G.invuln || 0, 1.8);
    G.enemies.push(b); G.boss4 = b;
    WG.UI.bossBar('중간보스 · 시네온나', 10, 10, '👤');
    WG.UI.toast('시네온나가 나타났다!', 'warn');
    WG.Audio.play('boss', 1.0);
    if (WG.GL && WG.GL.ok) { WG.GL.burst('tele', b.x, b.z, 0xb060ff, 1.6); WG.GL.shake(0.5); }
  };

  G.spawnBoss6 = function () {
    if (G.boss6) return;
    const b = G.enemies.find(function (e) { return e.eid === 'otter'; });
    b.state = 'active'; b.y = -0.4; b.hp = b.maxHp; b.atkTimer = 3.4; b.hitCd = 1.4; b.grace = 1.2;
    G.invuln = Math.max(G.invuln || 0, 1.6);
    const pp = G.player; b.x = 15.5; b.z = pp.z < 12 ? 15.5 : 7.5;
    G.boss6 = b;
    WG.UI.bossBar('최종보스 · 수달귀', b.hp, b.maxHp, '🌊');
    WG.UI.toast('수면이 갈라진다. 수달귀가 깨어났다!', 'warn');
    WG.Audio.play('boss', 1.0);
    if (WG.GL && WG.GL.ok) { WG.GL.burst('splash', 15.5, 11.5, 0x7fe0ff, 0.6); WG.GL.shake(1.0); }
  };

  // ── 투척 부적 ───────────────────────────────────────────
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
    // 악귀 우선 퇴마 (가까운 것)
    if (hit) {
      hit.hp -= hit.type === 'imp' ? 3 : 1;
      hit.stun = hit.type === 'hand' ? 2.2 : 0.5;
      if (WG.GL && WG.GL.ok) WG.GL.burst(hit.type === 'imp' ? 'imp' : 'hit', hit.x, hit.z, 0xffd870, 1.2);
      WG.Audio.play('sealHit', 0.85);
      if (hit.type === 'imp') { hit.dead = true; WG.Audio.play('exorcise', 0.9); WG.UI.toast('👹 악귀를 퇴마했다.', 'good'); }
      if (hit.type === 'cinaonna') {
        if (hit.hp <= 0) { hit.dead = true; G.onBoss4Dead(); }
        else { WG.UI.bossBar('중간보스 · 시네온나', hit.hp, hit.maxHp, '👤'); }
        WS_addDamageFlash();
      }
      if (hit.type === 'otter') {
        if (hit.hp <= 0) { hit.dead = true; G.onBoss6Dead(); }
        else { WG.UI.bossBar('최종보스 · 수달귀', hit.hp, hit.maxHp, '🌊'); }
        WS_addDamageFlash();
      }
      if (hit.type === 'hand') {
        WG.UI.toast('손박령이 움찔, 잠시 물러난다!', 'good');
        G.ammo = Math.min(9, G.ammo + 1);
      }
      WG.UI.updateHud();
      return;
    }
    // 빗나감: 바닥에 부적이 떨어짐 → 다시 주울 수 있게
    const tx = p.x + dx * 2.6, tz = p.z + dz * 2.6;
    if (!solidAt(tx, tz)) {
      G.items.push({ id: 'recovered' + Date.now(), type: 'talisman', x: tx, z: tz, y: 0.5, name: '부적', label: '부적 줍기', collected: false, small: true });
      WG.UI.updateHud();
    } else {
      G.ammo++;
    }
  };

  function WS_addDamageFlash() {
    WG.UI.flashScreen('#ff2030', 0.32);
    if (WG.GL && WG.GL.ok) WG.GL.shake(0.35);
  }

  G.onBoss4Dead = function () {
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
    G.hp -= (amount || 1);
    G.invuln = 1.25;
    G.fx.danger = 1;
    WG.Audio.play('hurt', 1.0);
    WG.UI.flashScreen('#ff1020', 0.55);
    WG.UI.shakeDom();
    if (WG.GL && WG.GL.ok) WG.GL.shake(0.8);
    WG.UI.updateHud();
    if (G.hp <= 0) G.die('붙잡혔다');
  };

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
    G.t += dt;
    const p = G.player;
    if (G.invuln > 0) G.invuln -= dt;
    // FX 감쇠
    G.fx.danger = Math.max(0, G.fx.danger - dt * 1.7);
    G.fx.blackout = Math.max(0, G.fx.blackout - dt * 2.2);
    G.fx.talismanT = Math.max(0, G.fx.talismanT - dt);
    const feelFlicker = 0.85 + 0.15 * Math.sin(G.t * 17) * Math.sin(G.t * 5.3);
    G.fx.flicker = feelFlicker * (1 - G.fx.blackout);
    G.fx.flashFlicker = (G.ch === 5 || G.ch === 3) && Math.random() < 0.012 ? 0.15 : (1 - G.fx.blackout * 0.9);
    // 이동
    let mx = 0, mz = 0;
    if (input.fwd) mz -= 1;
    if (input.back) mz += 1;
    if (input.left) mx -= 1;
    if (input.right) mx += 1;
    const mag = Math.hypot(mx, mz);
    const moving = mag > 0.01;
    if (moving) { mx /= mag; mz /= mag; }
    const sprint = input.run && !G.exhausted && moving;
    let speed = sprint ? 3.5 : 2.0;
    if (G.exhausted) speed *= 0.66;
    if (waterAt(p.x, p.z)) speed *= 0.55;
    if (sprint) {
      G.stamina -= dt * 0.30;
      if (G.stamina <= 0) { G.stamina = 0; G.exhausted = true; }
    } else {
      G.stamina = Math.min(1, G.stamina + dt * 0.24);
      if (G.exhausted && G.stamina > 0.28) G.exhausted = false;
    }
    if (moving) {
      const sa = Math.sin(p.a), ca = Math.cos(p.a);
      const dx = (mx * ca - mz * sa) * speed * dt;
      const dz = (mx * sa + mz * ca) * speed * dt;
      G.tryMove(dx, dz);
      // 발소리
      G.stepT = (G.stepT || 0) + dt * (sprint ? 3.4 : 2.1);
      if (G.stepT > 1) { G.stepT = 0; WG.Audio.play('step', sprint ? 0.42 : 0.26); }
    }
    G.moving = moving;
    // 시점 (터치/마우스 드래그는 UI에서 p.a, p.pitch 갱신)
    p.eye = U.EYE_H + (moving && sprint ? Math.sin(G.t * 11) * 0.035 : Math.sin(G.t * 1.6) * 0.008);
    G.flashOn = input.flash != null ? input.flash : G.flashOn;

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
    }
    G.fx.danger = Math.max(G.fx.danger, danger * 0.85);
    if (danger > 0.55) {
      G.hbT = (G.hbT || 0) + dt;
      if (G.hbT > 0.62) { G.hbT = 0; WG.Audio.play('heartbeat', 0.4 + danger * 0.4); }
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

  // ── 3장: 손박령 추격 ────────────────────────────────────
  function updateCh3(dt) {
    const p = G.player;
    const e = G.enemies.find(function (x) { return x.type === 'hand'; });
    if (!e || e.dead) return;
    if (e.stun > 0) {
      e.stun -= dt;
      e.state = 'stun';
      if (WG.GL && WG.GL.ok) { WG.GL.shake(0.05); }
      return;
    }
    const d = U.dist(p.x, p.z, e.x, e.z);
    const canSee = d < e.sight && losClear(e.x, e.z, p.x, p.z);
    if (canSee && d < e.sight) { e.lastSeen = 3.5; e.target = { x: p.x, z: p.z }; }
    else e.lastSeen -= dt;
    if (e.lastSeen > 0) {
      e.state = 'chase';
      if (d < 1.35) { G.hurt(1); e.lastSeen = 1.2; e.stun = 1.1; }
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
    if (b.stun > 0) { b.stun -= dt; b.state = 'stun'; return; }
    b.grace = Math.max(0, (b.grace || 0) - dt);
    b.state = 'chase';
    b.hitCd = Math.max(0, b.hitCd - dt);
    if (b.grace > 0) { b.dashT = Math.max(b.dashT, 0.4); return; }
    b.dashT -= dt; b.teleT -= dt;
    if (b.teleT <= 0) {
      b.teleT = 5.0 + Math.random() * 2.5;
      // 순간이동: 플레이어 근처 빈 칸
      for (let i = 0; i < 20; i++) {
        const a = Math.random() * Math.PI * 2, r = 1.6 + Math.random() * 2.4;
        const nx = p.x + Math.cos(a) * r, nz = p.z + Math.sin(a) * r;
        if (canStand(nx, nz, 0.4)) {
          if (WG.GL && WG.GL.ok) WG.GL.burst('tele', b.x, b.z, 0xb060ff, 1.4);
          WG.Audio.play('teleport', 0.85);
          b.x = nx; b.z = nz;
          if (WG.GL && WG.GL.ok) WG.GL.burst('tele', b.x, b.z, 0xff3050, 1.4);
          G.warn = { x: p.x, z: p.z, r: 1.5, t: 0.5, color: 0xff3a5a };
          break;
        }
      }
    }
    if (b.dashT <= 0) {
      b.dashT = 3.4 + Math.random() * 1.6;
      // 돌진: 플레이어 방향으로 짧게
      const dir = Math.atan2(p.x - b.x, -(p.z - b.z));
      b.dashDir = dir; b.state = 'dash'; b.dashRun = 0.62;
      WG.Audio.play('dash', 0.8);
      G.warn = { x: p.x, z: p.z, r: 1.7, t: 0.42, color: 0xff2040 };
    }
    if (b.state === 'dash' && b.dashRun > 0) {
      b.dashRun -= dt;
      moveMonster(b, b.x + Math.sin(b.dashDir) * 3, b.z - Math.cos(b.dashDir) * 3, 5.6, dt);
      if (U.dist(p.x, p.z, b.x, b.z) < 1.3 && b.hitCd <= 0) { G.hurt(1); b.hitCd = 1.4; }
    } else {
      if (d > 1.25) moveMonster(b, p.x, p.z, 1.5, dt);
      if (d < 1.15 && b.hitCd <= 0) { G.hurt(1); b.hitCd = 1.6; WG.Audio.play('claw', 1.0); }
    }
    if (b.hp <= 0 && !b.dead) { b.dead = true; G.onBoss4Dead(); }
  }

  // ── 6장: 수달귀 ─────────────────────────────────────────
  function updateCh6(dt) {
    const b = G.boss6;
    if (!b || b.dead) return;
    const p = G.player;
    if (b.state === 'dormant') {
      // 잠복: 물 밑에서 원을 그리며 움직임
      b.ph = (b.ph || 0) + dt * 0.6;
      b.x = 15.5 + Math.cos(b.ph) * 3.2;
      b.z = 11.5 + Math.sin(b.ph * 0.8) * 2.6;
      return;
    }
    b.hitCd = Math.max(0, (b.hitCd || 0) - dt);
    b.grace = Math.max(0, (b.grace || 0) - dt);
    if (b.grace > 0) { b.jaw = 0.3; return; }
    if (b.stun > 0) { b.stun -= dt; b.jaw = 0.2; return; }
    b.atkTimer -= dt;
    const d = U.dist(p.x, p.z, b.x, b.z);
    // 상태: 물 위 / 잠수 / 돌진
    if (b.state === 'dive') {
      b.diveT -= dt;
      b.y = 0;
      if (b.diveT <= 0) {
        // 잠수 기습: 플레이어 근처 물가에서 솟구침
        const dir = Math.atan2(p.x - 15.5, -(p.z - 11.5));
        const nx = U.clamp(15.5 + Math.sin(dir) * 4.2, 9.6, 21.4);
        const nz = U.clamp(11.5 - Math.cos(dir) * 3.2, 5.6, 17.4);
        b.x = nx; b.z = nz; b.y = -0.2; b.state = 'emerge'; b.emergeT = 0.75;
        G.warn = { x: nx, z: nz, r: 2.2, t: 0.6, color: 0x4fe0f0 };
        WG.Audio.play('splash', 1.0);
        if (WG.GL && WG.GL.ok) WG.GL.burst('splash', nx, nz, 0x7fe0ff, 0.5);
      }
      return;
    }
    if (b.state === 'emerge') {
      b.emergeT -= dt;
      b.y = Math.min(0, b.y) + dt * 1.6;
      b.jaw = 0.8;
      if (U.dist(p.x, p.z, b.x, b.z) < 1.9 && b.hitCd <= 0) { G.hurt(1); b.hitCd = 1.3; }
      if (b.emergeT <= 0) { b.state = 'active'; b.atkTimer = 2.2; }
      return;
    }
    // active: 물결 공격 + 돌진 + 잠수
    b.jaw = 0.25 + 0.35 * Math.max(0, Math.sin(G.t * 2.2));
    if (b.atkTimer <= 0) {
      const roll = Math.random();
      if (roll < 0.42) {
        // 물 파동 3연타: 경고 링이 플레이어 위치로
        b.state = 'wave'; b.waveT = 0.9; b.waveHits = 0;
        G.warn = { x: p.x, z: p.z, r: 2.5, t: 0.9, color: 0x4fe0f0 };
        WG.Audio.play('wave', 1.0);
      } else if (roll < 0.75) {
        b.state = 'dash'; b.dashT = 0.85; b.dashDir = Math.atan2(p.x - b.x, -(p.z - b.z));
        WG.Audio.play('roar', 1.0);
        G.warn = { x: p.x, z: p.z, r: 2.0, t: 0.5, color: 0xff3a4a };
      } else {
        b.state = 'dive'; b.diveT = 1.1; b.y = -1.2;
        WG.Audio.play('dive', 0.9);
      }
      b.atkTimer = 3.4 + Math.random() * 1.4;
      return;
    }
    if (b.state === 'wave') {
      b.waveT -= dt;
      b.jaw = 1.0;
      if (b.waveT <= 0) {
        // 파동 판정
        const w = G.warn;
        if (w && U.dist(p.x, p.z, w.x, w.z) < 2.4) G.hurt(1);
        if (WG.GL && WG.GL.ok) WG.GL.burst('splash', w ? w.x : b.x, w ? w.z : b.z, 0x7fe0ff, 0.4);
        WG.UI.flashScreen('#4fe0f0', 0.22);
        b.state = 'active';
        G.warn = null;
      }
      return;
    }
    if (b.state === 'dash') {
      b.dashT -= dt;
      moveMonster(b, b.x + Math.sin(b.dashDir) * 3, b.z - Math.cos(b.dashDir) * 3, 3.4, dt);
      b.x = U.clamp(b.x, 9.6, 21.4); b.z = U.clamp(b.z, 5.6, 17.4);
      if (U.dist(p.x, p.z, b.x, b.z) < 1.7 && b.hitCd <= 0) { G.hurt(1); b.hitCd = 1.5; }
      if (b.dashT <= 0) b.state = 'active';
      return;
    }
    // 플레이어 쪽으로 느리게 이동 (물속)
    const pdx = p.x - b.x, pdz = p.z - b.z;
    const pd = Math.hypot(pdx, pdz) || 1;
    const sp = 1.1;
    const nx = U.clamp(b.x + (pdx / pd) * sp * dt, 9.6, 21.4);
    const nz = U.clamp(b.z + (pdz / pd) * sp * dt, 5.6, 17.4);
    b.x = nx; b.z = nz;
    b.dir = Math.atan2(pdx, pdz);
    if (U.dist(p.x, p.z, b.x, b.z) < 1.5 && b.hitCd <= 0) { G.hurt(1); b.hitCd = 1.4; }
  }

  // ── 동료 AI ─────────────────────────────────────────────
  function updateAllies(dt) {
    const p = G.player;
    for (let i = 0; i < G.allies.length; i++) {
      const a = G.allies[i];
      a.wait = (a.wait || 0) - dt;
      const d = U.dist(a.x, a.z, a.tx, a.tz);
      if (d < 0.35) {
        a.moving = false;
        if (a.wait <= 0) {
          a.wait = 1.6 + Math.random() * 2.6;
          // 플레이어 주변 무작위 지점
          const ang = Math.random() * Math.PI * 2, rad = 1.4 + Math.random() * 3.4;
          const tx = p.x + Math.cos(ang) * rad, tz = p.z + Math.sin(ang) * rad;
          if (canStand(tx, tz, 0.25)) { a.tx = tx; a.tz = tz; }
        }
      } else {
        a.moving = true;
        const dx = a.tx - a.x, dz = a.tz - a.z;
        const dd = Math.hypot(dx, dz) || 1;
        const sp = 2.35;
        const nx = a.x + (dx / dd) * sp * dt, nz = a.z + (dz / dd) * sp * dt;
        if (canStand(nx, nz, 0.24)) { a.x = nx; a.z = nz; a.a = Math.atan2(dx, dz); }
        else { a.tx = p.x + (Math.random() - 0.5) * 2; a.tz = p.z + (Math.random() - 0.5) * 2; }
      }
    }
  }

  // ── 입력 초기화 ─────────────────────────────────────────
  G.input = { fwd: false, back: false, left: false, right: false, run: false, flash: true };
})();
