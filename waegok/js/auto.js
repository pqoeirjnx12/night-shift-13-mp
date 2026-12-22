/* 왜곡 — AI 자동 플레이 (자동 토글 · 1~6장 목표 수행 · 격투/회피 · 스턱 복구) */
(function () {
  const WG = (window.WG = window.WG || {});
  const U = WG.U;
  const G = WG.G;
  const A = (WG.Auto = {});
  const PI = Math.PI;

  A.on = false;
  A.enabled = true;
  A.state = 'idle';
  A.t = 0;
  A._dt = 0.016;
  A.manualT = 0;      // 사용자가 직접 조작하면 잠시 비켜준다
  A.deadT = 0; A.cutT = 0; A.noteT = 0; A.actT = 0; A.throwT = 0;
  A.path = null; A.pathI = 0; A.pathT = 0;
  A.goal = null;
  A.sideT = 0; A.sideDir = 1; A.stuckT = 0; A.lastPos = null;
  A.runGate = true;
  A.strafeDir = 1; A.strafeT = 0;
  A.log = [];
  A.clears = {};

  // ── 학습(경험) 시스템 — localStorage 영속 ──────────────────────────────
  // 챕터·격자별 위험도 히트맵(d 피격·사망, s 끼임, a 동료 피격) + 성공 경로(g)
  // 챕터별 클리어/최고 시간/단서/약점 명중, 보스 회피 성공률, 이동·투척 가중치
  const LKEY = 'waegok-auto-learn-v1';
  function freshL() {
    return {
      v: 1, ep: 0, clears: 0, best: 0, sumT: 0, deaths: 0, hits: 0, stucks: 0, allyGrabs: 0, weakHits: 0, talismanHits: 0,
      cell: {}, chap: {},
      boss: { fights: 0, kills: 0, attacks: 0, hitsTaken: 0, weakHits: 0, talismanHits: 0 },
      opts: { bossDist: 1.0, throwGap: 0.5, runBias: 1.0 },
      at: 0,
    };
  }
  function r1(v) { return Math.round(v * 10) / 10; }
  function r2(v) { return Math.round(v * 100) / 100; }
  A.loadLearn = function () {
    let d = null;
    try { const s = window.localStorage && localStorage.getItem(LKEY); if (s) d = JSON.parse(s); } catch (e) { d = null; }
    A.L = (d && d.v === 1) ? d : freshL();
    if (!A.L.cell) A.L.cell = {};
    if (!A.L.chap) A.L.chap = {};
    const def = freshL();
    if (!A.L.boss) A.L.boss = def.boss;
    if (!A.L.opts) A.L.opts = def.opts;
    ['bossDist', 'throwGap', 'runBias'].forEach(function (k) { if (typeof A.L.opts[k] !== 'number') A.L.opts[k] = def.opts[k]; });
    ['fights', 'kills', 'attacks', 'hitsTaken', 'weakHits', 'talismanHits'].forEach(function (k) { if (typeof A.L.boss[k] !== 'number') A.L.boss[k] = 0; });
  };
  A.saveLearn = function () {
    try { if (window.localStorage) { A.L.at = Date.now(); localStorage.setItem(LKEY, JSON.stringify(A.L)); } } catch (e) {}
  };
  function cellKey(cx, cz, ch) { return (ch == null ? (G.ch || 1) : ch) + ':' + cx + ',' + cz; }
  function cellAt(cx, cz, ch) { return A.L && A.L.cell ? A.L.cell[cellKey(cx, cz, ch)] : null; }
  function riskPoints(c) {
    if (!c) return 0;
    return Math.min(30, (c.d || 0) * 5 + (c.s || 0) * 2.5 + (c.a || 0) * 4);
  }
  function riskAtCell(cx, cz, ch) { return riskPoints(cellAt(cx, cz, ch)); }
  A.riskAt = function (cx, cz, ch) { return riskAtCell(cx, cz, ch); };
  function routeBonusAt(cx, cz, ch) {
    const c = cellAt(cx, cz, ch);
    if (!c || !c.g) return 0;
    return Math.min(5, c.g * 0.5);
  }
  function addRisk(cx, cz, kind, amt, ch) {
    if (!A.L) return null;
    const k = cellKey(cx, cz, ch);
    const c = A.L.cell[k] || (A.L.cell[k] = { d: 0, s: 0, a: 0, g: 0 });
    c[kind] = (c[kind] || 0) + amt;
    const caps = { d: 24, s: 8, a: 16, g: 12 };
    if (c[kind] > caps[kind]) c[kind] = caps[kind];
    A._badgeDirty = true;
    return c;
  }
  function addNeighborRisk(cx, cz, kind, amt, ch) {
    addRisk(cx + 1, cz, kind, amt, ch); addRisk(cx - 1, cz, kind, amt, ch);
    addRisk(cx, cz + 1, kind, amt, ch); addRisk(cx, cz - 1, kind, amt, ch);
  }
  function addRoute(cx, cz, amt, ch) {
    if (!A.L) return false;
    const k = cellKey(cx, cz, ch);
    const c = A.L.cell[k] || (A.L.cell[k] = { d: 0, s: 0, a: 0, g: 0 });
    const prev = c.g || 0;
    c.g = Math.min(12, prev + amt);
    return c.g !== prev;
  }
  function chapRec(ch) {
    if (!A.L.chap) A.L.chap = {};
    const k = String(ch || G.ch || 1);
    const c = A.L.chap[k] || (A.L.chap[k] = {
      runs: 0, clears: 0, best: 0, sumT: 0, deaths: 0, hits: 0, stucks: 0, allyGrabs: 0, notes: 0,
      weakHits: 0, talismanHits: 0, kills: 0, bossFights: 0, bossAttacks: 0, bossHitsTaken: 0, route: [],
    });
    return c;
  }
  function riskCellCount(chOnly) {
    if (!A.L || !A.L.cell) return 0;
    let n = 0;
    Object.keys(A.L.cell).forEach(function (k) {
      if (chOnly != null && k.indexOf(chOnly + ':') !== 0) return;
      const c = A.L.cell[k];
      if (c && ((c.d || 0) > 0 || (c.s || 0) > 0 || (c.a || 0) > 0)) n++;
    });
    return n;
  }
  function routeCellCount(chOnly) {
    if (!A.L || !A.L.cell) return 0;
    let n = 0;
    Object.keys(A.L.cell).forEach(function (k) {
      if (chOnly != null && k.indexOf(chOnly + ':') !== 0) return;
      const c = A.L.cell[k];
      if (c && (c.g || 0) > 0) n++;
    });
    return n;
  }
  function nodeCount() { return riskCellCount() + routeCellCount(); }
  function lvOf() {
    const L = A.L || freshL();
    const xp = (L.clears || 0) * 3 + (L.ep || 0) * 0.5 + riskCellCount() * 0.3 + routeCellCount() * 0.01 + (L.weakHits || 0) * 0.3 + ((L.boss && L.boss.kills) || 0) * 2 + (L.talismanHits || 0) * 0.05;
    return 1 + Math.min(19, Math.floor(Math.log2(1 + xp)));
  }
  function evadeRate() {
    const b = (A.L && A.L.boss) || {};
    if (!b.attacks) return null;
    return Math.round(100 * Math.max(0, Math.min(1, 1 - (b.hitsTaken || 0) / b.attacks)));
  }
  function learnText() {
    const L = A.L || {};
    let s = 'Lv.' + lvOf() + ' · ' + (L.ep || 1) + '회차';
    if (L.clears > 0) s += ' · 클리어 ' + L.clears + (L.best ? ' (' + Math.round(L.best) + '초)' : '');
    const rc = riskCellCount();
    if (rc > 0) s += ' · 위험 ' + rc + '칸';
    else s += ' · 학습 중';
    const rt = routeCellCount();
    if (rt > 0) s += ' · 경로 ' + rt + '칸';
    return s;
  }
  A.stats = function () {
    const L = A.L || freshL();
    return {
      lv: lvOf(), episodes: L.ep, clears: L.clears, bestTime: L.best,
      avgTime: L.clears ? Math.round((L.sumT / L.clears) * 10) / 10 : 0,
      deaths: L.deaths, hits: L.hits, stucks: L.stucks, allyGrabs: L.allyGrabs,
      riskCells: riskCellCount(), routeCells: routeCellCount(), nodes: nodeCount(), learnedNodes: nodeCount(),
      chapters: L.chap, bossFights: L.boss.fights, bossKills: L.boss.kills, bossAttacks: L.boss.attacks,
      bossHits: L.boss.hitsTaken, weakHits: L.weakHits, talismanHits: L.talismanHits,
      evadeRate: evadeRate(), bossEvadeRate: evadeRate(),
      opts: { bossDist: r2(L.opts.bossDist), throwGap: r2(L.opts.throwGap), runBias: r2(L.opts.runBias) },
    };
  };
  function prettyState(s) {
    s = String(s || '');
    if (s.indexOf('목표 → ') === 0) return '목표로 이동 중';
    if (s.indexOf('목표 건너뜀') === 0) return '다음 목표로 전환';
    if (s.indexOf('우회 → ') === 0) return '우회 경로 탐색';
    if (s.indexOf('피격 학습') === 0) return '피격 지점 위험 학습';
    if (s.indexOf('사망 학습') === 0) return '사망 지점 위험 학습';
    if (s.indexOf('보스전 학습 시작') === 0) return '보스전 학습 중';
    if (s.indexOf('보스 정화 보상') === 0) return '보스 정화 완료';
    if (s.indexOf('약점 명중 보상') === 0) return '약점 명중 — 학습 보상';
    if (s.indexOf('동료 피격 학습') === 0) return '동료 피해 지점 학습';
    if (s.indexOf('엔딩 클리어') === 0) return '전체 엔딩 클리어';
    return s || '대기';
  }
  function refreshBadge() {
    const btn = document.getElementById('btn-auto');
    if (btn) { btn.classList.toggle('on', A.on); btn.setAttribute('aria-pressed', A.on ? 'true' : 'false'); }
    const st = document.getElementById('auto-state');
    if (st) st.textContent = A.on ? 'AI 자동 플레이' : '수동 조작';
    const b = document.getElementById('auto-badge');
    if (!b) return;
    if (!A.on) { b.classList.add('hidden'); return; }
    b.classList.remove('hidden');
    const manual = A.manualT > 0;
    b.classList.toggle('manual', manual);
    const txt = manual ? '직접 조작 우선' : prettyState(A.state);
    if (txt !== A._uiText) { A._uiText = txt; const el = document.getElementById('auto-badge-text'); if (el) el.textContent = txt; }
    const lvEl = document.getElementById('auto-lv');
    if (lvEl) { const lt = learnText(); if (lt !== A._lvText) { A._lvText = lt; lvEl.textContent = lt; } }
  }
  A.refreshBadge = refreshBadge;
  A.resetLearn = function () {
    A.L = freshL(); A.saveLearn();
    A.visit = {}; A._uiText = ''; A._lvText = '';
    refreshBadge();
    if (WG.UI && WG.UI.toast && WG.UI.inGame) WG.UI.toast('AI 학습 데이터를 초기화했다 — Lv.1부터 다시 배운다.', 'note');
    if (WG.Audio) WG.Audio.play('click', 0.5);
  };
  A.loadLearn();

  function remember(msg) {
    A.state = msg;
    A.log.push({ t: Math.round((G.t || 0) * 10) / 10, ch: G.ch, s: msg });
    if (A.log.length > 160) A.log.shift();
    if (A.log.length > 0) A.lastState = msg;
  }
  A.remember = remember;

  // ── 입력 ────────────────────────────────────────────────
  A.stop = function () {
    if (!G.input) return;
    G.input.ax = 0; G.input.ay = 0;
    G.input.fwd = G.input.back = G.input.left = G.input.right = false;
    G.input.run = false;
  };

  A.applyMove = function (wx, wz, lookYaw, run, snap) {
    const p = G.player;
    if (!p) return;
    const dt = A._dt;
    if (lookYaw != null) {
      if (snap) p.a = lookYaw;
      else {
        const d = U.angDiff(lookYaw, p.a);
        p.a += d * Math.min(1, dt * 6.5);
      }
    }
    // 시선은 서서히 수평으로 (계단·제단을 볼 때만 살짝 아래)
    p.pitch += (0 - (p.pitch || 0)) * Math.min(1, dt * 2.2);
    const mag = Math.hypot(wx, wz);
    if (mag < 1e-4) { A.stop(); return; }
    wx /= mag; wz /= mag;
    const sa = Math.sin(p.a), ca = Math.cos(p.a);
    G.input.ax = wx * ca + wz * sa;
    G.input.ay = -wx * sa + wz * ca;
    G.input.fwd = G.input.back = G.input.left = G.input.right = false;
    G.input.run = !!run && !G.exhausted && G.stamina > 0.02;
  };

  function heading(vx, vz) { return Math.atan2(vx, -vz); }

  // ── 격자 BFS ────────────────────────────────────────────
  function cellOpen(c, r) {
    const map = G.mapArr;
    if (!map || !map[r]) return false;
    if (c < 0 || c >= map[r].length) return false;
    const ch = map[r][c];
    if (ch === '#') return false;
    if (ch === '~') return G.ch !== 6;              // 6장 물은 못 들어간다
    if (ch >= 'A' && ch <= 'Z') {
      const d = G.doors[ch];
      return !!(d && d.open);
    }
    return true;
  }
  function nearestOpenCell(c, r) {
    if (cellOpen(c, r)) return [c, r];
    for (let rad = 1; rad <= 4; rad++) {
      let best = null, bd = 1e9;
      for (let rr = r - rad; rr <= r + rad; rr++) {
        for (let cc = c - rad; cc <= c + rad; cc++) {
          if (!cellOpen(cc, rr)) continue;
          const d = Math.abs(cc - c) + Math.abs(rr - r);
          if (d < bd) { bd = d; best = [cc, rr]; }
        }
      }
      if (best) return best;
    }
    return null;
  }
  // 학습 가중치 다익스트라: 기본 이동비용 10 + 위험 페널티 − 성공 경로 보너스
  function routeDijkstra(sx, sz, gx, gz) {
    const map = G.mapArr;
    if (!map) return null;
    const W = map[0].length, H = map.length;
    const ch = G.ch;
    let sc = [Math.floor(sx), Math.floor(sz)];
    if (!cellOpen(sc[0], sc[1])) sc = nearestOpenCell(sc[0], sc[1]) || sc;
    const gc = nearestOpenCell(Math.floor(gx), Math.floor(gz));
    if (!gc) return null;
    const start = sc[1] * W + sc[0];
    const target = gc[1] * W + gc[0];
    if (start === target) return { pts: [{ x: gc[0] + 0.5, z: gc[1] + 0.5 }], cost: 0 };
    const N = W * H;
    const dist = new Float32Array(N); dist.fill(1e9);
    const prev = new Int32Array(N); prev.fill(-1);
    const done = new Uint8Array(N);
    const hi = [], hd = [];
    function push(i, d) {
      let k = hi.length; hi.push(i); hd.push(d);
      while (k > 0) {
        const p = (k - 1) >> 1;
        if (hd[p] <= d) break;
        hi[k] = hi[p]; hd[k] = hd[p]; k = p;
      }
      hi[k] = i; hd[k] = d;
    }
    function pop() {
      const top = hi[0], td = hd[0];
      const li = hi.pop(), ld = hd.pop();
      const n = hi.length;
      if (n > 0) {
        let k = 0;
        while (true) {
          let c = k * 2 + 1; if (c >= n) break;
          if (c + 1 < n && hd[c + 1] < hd[c]) c++;
          if (hd[c] >= ld) break;
          hi[k] = hi[c]; hd[k] = hd[c]; k = c;
        }
        hi[k] = li; hd[k] = ld;
      }
      return [top, td];
    }
    dist[start] = 0; push(start, 0);
    let found = -1;
    while (hi.length) {
      const top = pop();
      const cur = top[0];
      if (done[cur]) continue;
      done[cur] = 1;
      if (cur === target) { found = cur; break; }
      const cx = cur % W, cy = (cur - cx) / W;
      for (let k = 0; k < 4; k++) {
        const nx = cx + (k === 0 ? 1 : k === 1 ? -1 : 0);
        const ny = cy + (k === 2 ? 1 : k === 3 ? -1 : 0);
        if (!cellOpen(nx, ny)) continue;
        const ni = ny * W + nx;
        if (done[ni]) continue;
        const w = Math.max(1, 10 + riskAtCell(nx, ny, ch) - routeBonusAt(nx, ny, ch));
        const nd = top[1] + w;
        if (nd < dist[ni]) { dist[ni] = nd; prev[ni] = cur; push(ni, nd); }
      }
    }
    if (found < 0) return null;
    const out = [];
    let cur = found, guard = 0;
    while (cur !== start && guard++ < N) {
      const cx = cur % W;
      out.push({ x: cx + 0.5, z: (cur - cx) / W + 0.5 });
      cur = prev[cur];
      if (cur < 0) break;
    }
    out.reverse();
    return { pts: out, cost: dist[found] };
  }
  function findPath(sx, sz, gx, gz) {
    const r = routeDijkstra(sx, sz, gx, gz);
    return r ? r.pts : null;
  }
  A.findPath = findPath;
  A.pathCost = function (sx, sz, gx, gz) {
    const r = routeDijkstra(sx, sz, gx, gz);
    return r ? Math.round(r.cost * 10) / 10 : null;
  };
  function lineRisk(x1, z1, x2, z2) {
    const d = U.dist(x1, z1, x2, z2), steps = Math.max(1, Math.ceil(d / 0.45));
    let sum = 0, last = '';
    const ch = G.ch;
    for (let i = 0; i <= steps; i++) {
      const x = x1 + (x2 - x1) * i / steps, z = z1 + (z2 - z1) * i / steps;
      const cx = Math.floor(x), cz = Math.floor(z), k = cellKey(cx, cz, ch);
      if (k === last) continue;
      last = k; sum += riskAtCell(cx, cz, ch);
    }
    return sum;
  }

  // ── 목표 정의 ───────────────────────────────────────────
  function propDef(id) {
    const def = WG.Worlds && WG.Worlds[G.ch];
    if (!def || !def.props) return null;
    for (let i = 0; i < def.props.length; i++) if (def.props[i].id === id) return def.props[i];
    return null;
  }
  function pDone(id) { const st = G.propState ? G.propState(id) : null; return !!(st && st.done); }
  function itemOf(id) {
    const a = G.items || [];
    for (let i = 0; i < a.length; i++) if (a[i].id === id && !a[i].collected && !a[i].hidden) return a[i];
    return null;
  }
  function firstTalisman(rad, x, z) {
    const a = G.items || [];
    let best = null, bd = rad || 1e9;
    for (let i = 0; i < a.length; i++) {
      const it = a[i];
      if (it.type !== 'talisman' || it.collected || it.hidden) continue;
      const d = U.dist(x != null ? x : G.player.x, z != null ? z : G.player.z, it.x, it.z);
      if (d < bd) { bd = d; best = it; }
    }
    return best;
  }
  // 같은 목표에 오래 붙잡혀 있으면 잠시 제외하고 다른 것을 노린다
  function skipped(id) {
    if (!A.skipMap) A.skipMap = {};
    const until = A.skipMap[id];
    if (until == null) return false;
    if ((G.t || 0) > until) { delete A.skipMap[id]; return false; }
    return true;
  }
  function firstTalismanSkip(x, z) {
    const a = G.items || [];
    let best = null, bd = 1e9, any = null, ad = 1e9;
    for (let i = 0; i < a.length; i++) {
      const it = a[i];
      if (it.type !== 'talisman' || it.collected || it.hidden) continue;
      const d = U.dist(x, z, it.x, it.z);
      if (d < ad) { ad = d; any = it; }
      if (skipped('i:' + it.id)) continue;
      if (d < bd) { bd = d; best = it; }
    }
    return best || any;
  }
  // 상호작용 지점은 게임이 실제로 판정하는 interactList 좌표를 쓴다
  function opPoint(kind, id) {
    const list = G.interactList || [];
    for (let i = 0; i < list.length; i++) {
      const o = list[i];
      if (o.kind === kind && o.id === id) return { x: o.x, z: o.z };
    }
    return null;
  }
  function propGoal(id) {
    const o = opPoint('prop', id);
    if (o) return { id: 'p:' + id, x: o.x, z: o.z, act: true, label: id };
    const p = propDef(id);
    if (!p) return null;
    return { id: 'p:' + id, x: p.x, z: p.z, act: true, label: p.label || id };
  }
  A.doorStand = function (k) { return opPoint('door', k); };
  function doorStand(k) {
    const o = opPoint('door', k);
    if (o) return o;
    const map = G.mapArr;
    if (!map) return null;
    for (let r = 0; r < map.length; r++) {
      for (let c = 0; c < map[r].length; c++) {
        if (map[r][c] !== k) continue;
        const dirs = [[0, -1], [0, 1], [-1, 0], [1, 0]];
        for (let i = 0; i < 4; i++) {
          const rr = r + dirs[i][1], cc = c + dirs[i][0];
          if (!map[rr]) continue;
          const t = map[rr][cc];
          if (t == null || t === '#' || t === '~') continue;
          if (t >= 'A' && t <= 'Z') continue;
          return { x: cc + 0.5, z: rr + 0.5 };
        }
      }
    }
    return null;
  }
  function doorGoal(k) {
    const s = doorGoalPoint(k);
    if (!s) return null;
    return { id: 'd:' + k, x: s.x, z: s.z, act: true, label: '문 ' + k };
  }
  // 문 앞에서 실제로 갈 수 있는 셀(플레이어 쪽)을 골라 목표로
  function adjacentOpen(k) {
    const map = G.mapArr, out = [];
    if (!map) return out;
    for (let r = 0; r < map.length; r++) {
      for (let c = 0; c < map[r].length; c++) {
        if (map[r][c] !== k) continue;
        const dirs = [[0, -1], [0, 1], [-1, 0], [1, 0]];
        for (let i = 0; i < 4; i++) {
          const rr = r + dirs[i][1], cc = c + dirs[i][0];
          if (!G.mapArr[rr]) continue;
          const t = G.mapArr[rr][cc];
          if (t == null || t === '#' || t === '~') continue;
          if (t >= 'A' && t <= 'Z') continue;
          out.push({ x: cc + 0.5, z: rr + 0.5 });
        }
      }
    }
    return out;
  }
  function doorGoalPoint(k) {
    const p = G.player;
    if (!p) return doorStand(k);
    const cells = adjacentOpen(k);
    if (!cells.length) return doorStand(k);
    const ck = k + '|' + Math.floor(p.x) + ',' + Math.floor(p.z);
    if (A._dg && A._dg[ck]) return A._dg[ck];
    let best = null, bd = 1e9;
    for (let i = 0; i < cells.length; i++) {
      const c = cells[i];
      if (!findPath(p.x, p.z, c.x, c.z)) continue;
      const d = U.dist(p.x, p.z, c.x, c.z);
      if (d < bd) { bd = d; best = c; }
    }
    if (!best) best = cells[0];
    A._dg = A._dg || {};
    A._dg[ck] = best;
    return best;
  }
  // 목표로 가는 길이 막혔을 때: 지금 갈 수 있는 가장 가까운 잠긴 문을 연다
  function unlockDetour() {
    const p = G.player;
    if (!p) return null;
    const keys = Object.keys(G.doors || {});
    let best = null, bd = 1e9;
    for (let i = 0; i < keys.length; i++) {
      const k = keys[i], d = G.doors[k];
      if (!d || d.open || d.locked) continue;
      const cells = adjacentOpen(k);
      let pick = null, pd = 1e9;
      for (let j = 0; j < cells.length; j++) {
        const c = cells[j];
        if (!findPath(p.x, p.z, c.x, c.z)) continue;
        const dd = U.dist(p.x, p.z, c.x, c.z);
        if (dd < pd) { pd = dd; pick = c; }
      }
      if (pick && pd < bd) { bd = pd; best = { id: 'd:' + k, x: pick.x, z: pick.z, act: true, label: '문 ' + k }; }
    }
    return best;
  }
  A.detour = unlockDetour;

  // 챕터별 다음 목표 (스토리 진행 순서 그대로)
  A.pickGoal = function () {
    const ch = G.ch, s = G.chState || {};
    if (ch === 1) {
      if (!G.keys.key_class) {
        const it = itemOf('key_class');
        if (it) return { id: 'i:key_class', x: it.x, z: it.z, act: true };
      }
      if (G.doors.B && !G.doors.B.open) return doorGoal('B');
      if (!pDone('locker_key')) return propGoal('locker_key');
      if (!G.keys.key_corridor) {
        const it = itemOf('key_corridor');
        if (it) return { id: 'i:key_corridor', x: it.x, z: it.z, act: true };
      }
      if (G.doors.C && !G.doors.C.open) return doorGoal('C');
      if (G.doors.D && !G.doors.D.open) return doorGoal('D');
      return null;
    }
    if (ch === 2) {
      if (!s.inspected) return propGoal('stele');
      const order = ['seal0', 'seal1', 'seal2'];
      for (let i = 0; i < order.length; i++) if (!pDone(order[i])) return propGoal(order[i]);
      return null;
    }
    if (ch === 3) {
      if (G.talismans < 3) {
        const it = firstTalismanSkip(G.player.x, G.player.z);
        if (it) return { id: 'i:' + it.id, x: it.x, z: it.z, act: true };
      }
      return propGoal('portal');
    }
    if (ch === 4) {
      if (s.altars < 3) {
        const order = ['altar0', 'altar1', 'altar2'];
        for (let i = 0; i < order.length; i++) if (!pDone(order[i])) return propGoal(order[i]);
      }
      return propGoal('portal');
    }
    if (ch === 5) {
      if (!G.keys.key_pool) {
        const it = itemOf('key_pool');
        if (it) return { id: 'i:key_pool', x: it.x, z: it.z, act: true };
      }
      if (!s.power) return propGoal('breaker');
      if (G.doors.P && !G.doors.P.open) return doorGoal('P');
      return null;
    }
    if (ch === 6) {
      if (s.stations < 3) {
        const order = ['st0', 'st1', 'st2'];
        let best = null, bd = 1e9;
        for (let i = 0; i < order.length; i++) {
          if (pDone(order[i])) continue;
          const pr = propDef(order[i]);
          if (!pr) continue;
          const d = U.dist(G.player.x, G.player.z, pr.x, pr.z);
          if (d < bd) { bd = d; best = pr; }
        }
        if (best) return { id: 'p:' + best.id, x: best.x, z: best.z, act: true };
      }
      return null;
    }
    return null;
  };

  // ── 위협 인식 ───────────────────────────────────────────
  A.threat = function (maxRange) {
    const p = G.player;
    if (!p) return null;
    let best = null, bd = maxRange || 1e9;
    for (let i = 0; i < (G.enemies || []).length; i++) {
      const e = G.enemies[i];
      if (e.dead || e.type === 'soul') continue;
      const d = U.dist(p.x, p.z, e.x, e.z);
      if (d > bd) continue;
      if (!G.losClear(p.x, p.z, e.x, e.z)) continue;
      bd = d; best = e;
    }
    return best ? { e: best, d: bd } : null;
  };

  A.throwAt = function (e, d, minGap) {
    if (A.throwT > 0) return false;
    if (G.ammo <= 0) return false;
    if (d > 8.0) return false;
    if (!G.losClear(G.player.x, G.player.z, e.x, e.z)) return false;
    G.throwTalisman();
    A.throwT = minGap || 0.42;
    return true;
  };

  A.interactNow = function () {
    if (A.actT > 0) return;
    A.actT = 0.4;
    if (G.phase === 'play' && G.interact) G.interact();
  };

  // ── 이동: 목표 → 경로 → 스턱 복구 ──────────────────────
  A.travel = function (goal, dt) {
    const p = G.player;
    const dGoal = U.dist(p.x, p.z, goal.x, goal.z);
    // 게임이 실제로 판정하는 대상이 목표면 바로 조사
    const near = G.nearestInteract ? G.nearestInteract() : null;
    const nearKey = near ? (near.kind === 'door' ? 'd:' + near.id
      : near.kind === 'prop' ? 'p:' + near.id
        : near.kind === 'item' && near.item ? 'i:' + near.item.id : null) : null;
    const isTarget = goal.act && nearKey && nearKey === goal.id;
    if (isTarget) {
      A.interactNow();
      if (dGoal < 1.1) {
        const ang0 = Math.atan2(goal.x - p.x, -(goal.z - p.z));
        A.applyMove(0, 0, ang0, false, false);
        return { done: false };
      }
    }
    if (goal.act && !isTarget && dGoal < 1.35) {
      // 목표 지점에 섰는데 판정이 다른 것 → 그래도 한 번 눌러 본다
      A.interactNow();
    }
    A.pathT -= dt;
    if (!A.path || A.pathT <= 0) {
      A.pathT = 0.4;
      const np = findPath(p.x, p.z, goal.x, goal.z);
      if (np) { A.path = np; A.pathI = 0; }
    }
    let tx = goal.x, tz = goal.z;
    if (A.path && A.path.length) {
      while (A.pathI < A.path.length - 1 && U.dist(p.x, p.z, A.path[A.pathI].x, A.path[A.pathI].z) < 0.5) A.pathI++;
      const wp = A.path[A.pathI];
      tx = wp.x; tz = wp.z;
      // 학습된 위험 칸이 직선 경로에 있으면 지름길 대신 가중치 경로(우회로)를 따른다
      if (dGoal < 6.5 && G.losClear(p.x, p.z, goal.x, goal.z) && (dGoal < 1.4 || lineRisk(p.x, p.z, goal.x, goal.z) < 7)) { tx = goal.x; tz = goal.z; }
    }
    let vx = tx - p.x, vz = tz - p.z;
    const vm = Math.hypot(vx, vz);
    if (vm < 0.02) { A.applyMove(0, 0, null, false, false); return { done: true }; }
    vx /= vm; vz /= vm;
    // 스턱 감지: 실제로 나아가지 못하면 옆으로 돌아 나간다
    A.stuckT += dt;
    if (!A.lastPos) A.lastPos = { x: p.x, z: p.z, t: 0 };
    A.lastPos.t += dt;
    if (A.lastPos.t > 0.55) {
      const moved = U.dist(p.x, p.z, A.lastPos.x, A.lastPos.z);
      if (moved < 0.22) {
        A.sideT = 0.55;
        A.sideDir = -A.sideDir;
        A.path = null; A.pathT = 0.6;
        // 학습: 오래 끼인 벽·코너 칸에 페널티 누적 → 다음 경로는 이 칸을 피해 간다
        if ((A._stuckCool || 0) <= 0) {
          A._stuckCool = 1.2;
          const scx = Math.floor(p.x), scz = Math.floor(p.z);
          addRisk(scx, scz, 's', 1);
          if (A.L) {
            A.L.stucks = (A.L.stucks || 0) + 1;
            const cr = chapRec(G.ch); cr.stucks = (cr.stucks || 0) + 1;
            A.saveLearn(); A._badgeDirty = true;
          }
        }
      }
      A.lastPos = { x: p.x, z: p.z, t: 0 };
    }
    if (A.sideT > 0) {
      A.sideT -= dt;
      const px = -vz * A.sideDir, pz = vx * A.sideDir;
      vx = vx * 0.35 + px * 0.9;
      vz = vz * 0.35 + pz * 0.9;
      const m2 = Math.hypot(vx, vz) || 1;
      vx /= m2; vz /= m2;
    }
    // 달리기 게이트 (기력 관리)
    if (G.exhausted) A.runGate = false;
    if (!A.runGate && G.stamina > 0.62) A.runGate = true;
    else if (A.runGate && G.stamina < 0.3) A.runGate = false;
    const run = A.runGate && (dGoal > 4.0 || A.sideT > 0);
    A.applyMove(vx, vz, heading(vx, vz), run, false);
    return { done: false };
  };

  // ── 일반 행동 ───────────────────────────────────────────
  // 목표가 아직 유효한가 (아이템 안 주움 / 소품 안 끝남 / 문 안 열림)
  function goalValid(g) {
    if (!g || !g.id) return false;
    if (g.id.indexOf('i:') === 0) {
      const id = g.id.slice(2);
      const a = G.items || [];
      for (let i = 0; i < a.length; i++) if (a[i].id === id) return !a[i].collected && !a[i].hidden;
      return false;
    }
    if (g.id.indexOf('p:') === 0) return !pDone(g.id.slice(2));
    if (g.id.indexOf('d:') === 0) {
      const d = G.doors ? G.doors[g.id.slice(2)] : null;
      return !!(d && !d.open);
    }
    return true;
  }
  A.doObjective = function (dt) {
    const p = G.player;
    // 목표는 한 번 잡으면 유지한다 (두 목표 사이에서 흔들리지 않게)
    let goal = (A.goal && goalValid(A.goal) && !skipped(A.goal.id)) ? A.goal : A.pickGoal();
    if (!goal) { A.stop(); remember('대기'); return; }
    if (!A.goal || A.goal.id !== goal.id) {
      A.goal = goal; A.path = null; A.pathI = 0; A.pathT = 0; A.goalT = 0;
      remember('목표 → ' + (goal.label || goal.id));
    } else {
      A.goalT = (A.goalT || 0) + dt;
      if (A.goalT > 42) {
        // 오래 붙잡혀 있으면 이 목표를 잠시 건너뛴다
        if (!A.skipMap) A.skipMap = {};
        A.skipMap[goal.id] = (G.t || 0) + 45;
        A.goalT = 0; A.path = null;
        remember('목표 건너뜀 → ' + (goal.label || goal.id));
      }
    }
    const dGoal = U.dist(p.x, p.z, goal.x, goal.z);
    // 목표까지 길이 없으면 지금 갈 수 있는 잠긴 문을 열러 간다
    if (!findPath(p.x, p.z, goal.x, goal.z)) {
      const det = unlockDetour();
      if (det) { goal = det; if (!A.goal || A.goal.id !== det.id) remember('우회 → ' + det.label); }
    }
    const th = A.threat(8.0);
    // 접근
    if (th && th.d < 2.4) {
      // 정면으로 빛을 비춰 움찔하게 만들고, 움찔한 틈에는 목표로 계속 간다
      const look = Math.atan2(th.e.x - p.x, -(th.e.z - p.z));
      A.throwAt(th.e, th.d, 0.5);
      if ((th.e.stun || 0) <= 0.05) {
        const ax = p.x - th.e.x, az = p.z - th.e.z, m = Math.hypot(ax, az) || 1;
        A.applyMove((ax / m) * 0.6, (az / m) * 0.6, look, false, true);
        return;
      }
      A.travel(goal, dt);
      reaim(look);
      return;
    }
    A.travel(goal, dt);
    // 이동하며 위협을 정면에 두고 부적 (손박령·악귀 저지)
    if (th && th.d < 7.2) {
      const look = Math.atan2(th.e.x - p.x, -(th.e.z - p.z));
      const tgap = (A.L && A.L.opts && A.L.opts.throwGap) || 0.5;
      A.throwAt(th.e, th.d, th.e.type === 'hand' ? tgap * 1.24 : tgap * 0.92);
      reaim(look);
    }
  };
  function reaim(look) {
    const p = G.player;
    const sa0 = Math.sin(p.a), ca0 = Math.cos(p.a);
    const wx = G.input.ax * ca0 - G.input.ay * sa0;
    const wz = G.input.ax * sa0 + G.input.ay * ca0;
    const mag = Math.hypot(wx, wz);
    p.a = look;
    if (mag > 0.001) {
      const sa = Math.sin(p.a), ca = Math.cos(p.a);
      G.input.ax = (wx / mag) * ca + (wz / mag) * sa;
      G.input.ay = -(wx / mag) * sa + (wz / mag) * ca;
    }
  }

  // ── 보스전 ──────────────────────────────────────────────
  // 방향 후보를 돌려 가며 물/벽이 아닌 가장 가까운 방향을 고른다
  function dirOK(p, dx, dz, dist) {
    const nx = p.x + dx * dist, nz = p.z + dz * dist;
    const map = G.mapArr;
    const r = Math.floor(nz), c = Math.floor(nx);
    const cell = (map[r] ? map[r][c] : '#') || '#';
    if (cell === '#' || cell === '~') return false;
    if (cell >= 'A' && cell <= 'Z' && !(G.doors[cell] && G.doors[cell].open)) return false;
    return G.losClear(p.x, p.z, nx, nz);
  }
  function bestStep(p, dx, dz, dist) {
    const m = Math.hypot(dx, dz) || 1;
    dx /= m; dz /= m;
    const base = Math.atan2(dx, dz);
    const offs = [0, 0.5, -0.5, 1.0, -1.0, 1.55, -1.55, 2.1, -2.1, 2.7, -2.7, Math.PI];
    for (let i = 0; i < offs.length; i++) {
      const a = base + offs[i];
      const nx = Math.sin(a), nz = Math.cos(a);
      if (dirOK(p, nx, nz, dist)) return { x: nx, z: nz };
    }
    return { x: dx, z: dz };
  }

  A.fightBoss = function (b, dt) {
    const p = G.player;
    const d = U.dist(p.x, p.z, b.x, b.z);
    A.strafeT -= dt;
    if (A.strafeT <= 0) { A.strafeT = 2.4 + Math.random() * 1.6; if (Math.random() < 0.5) A.strafeDir = -A.strafeDir; }
    const ax = p.x - b.x, az = p.z - b.z;
    const m = Math.hypot(ax, az) || 1;
    const ux = ax / m, uz = az / m;                       // 보스 → 나 (도망 방향)
    const otter = b.type === 'otter';
    const low = G.hp <= 1;
    let wx = 0, wz = 0, run = false;
    let look = Math.atan2(b.x - p.x, -(b.z - p.z));
    const w = G.warn;
    const inWarn = w && w.t > 0 && U.dist(p.x, p.z, w.x, w.z) < (w.r || 1.6) + 0.9;

    if (inWarn) {
      // 물결·돌진 예고: 링 밖으로 최대한 빠르게
      const st = bestStep(p, p.x - w.x, p.z - w.z, 1.1);
      wx = st.x; wz = st.z; run = true;
    } else if (b.state === 'dash') {
      // 돌진: 진행 방향의 옆으로 비켜서며 거리를 벌린다
      const st = bestStep(p, -uz * A.strafeDir, ux * A.strafeDir, 1.0);
      wx = st.x * 0.75 + ux * 0.55;
      wz = st.z * 0.75 + uz * 0.55;
      run = true;
    } else if (b.type === 'cinaonna' && b.state === 'gaze') {
      // 시선 고정: 마주 보면 돌진한다 → 등을 돌리고 물러난다
      look = Math.atan2(-(b.x - p.x), b.z - p.z);
      const st = bestStep(p, ux, uz, 1.0);
      wx = st.x; wz = st.z; run = true;
    } else if (otter && b.submerged) {
      // 잠수: 거품 자리에서 곧 솟구친다 → 그 자리에서 멀어진다
      const st = bestStep(p, p.x - b.x, p.z - b.z, 1.1);
      wx = st.x; wz = st.z; run = true;
    } else if (G.ammo <= 0) {
      const it = firstTalisman(14, p.x, p.z);
      if (it) {
        const dx = it.x - p.x, dz = it.z - p.z, dm = Math.hypot(dx, dz) || 1;
        const st = bestStep(p, dx / dm, dz / dm, 0.9);
        wx = st.x; wz = st.z; run = d > 4;
        if (dm < 1.7) A.interactNow();
      } else {
        const st = bestStep(p, ux, uz, 1.0);
        wx = st.x; wz = st.z; run = d < 5;
      }
    } else {
      // 거리 유지: 수달귀는 물 밖으로 나오지 못하니 넉넉히 벌리고 견제
      // 학습된 보스 거리 가중치(피격 시 벌리고, 약점 명중 시 파고든다)
      const distMul = Math.min(1.18, (A.L && A.L.opts && A.L.opts.bossDist) || 1);
      const baseIdeal = otter ? (low ? 7.4 : 6.0) : (low ? 5.8 : 4.4);
      // 사거리(7.8) 안에서만 투척하므로 이상 거리가 사거리를 넘지 않도록 상한
      const ideal = Math.min(otter ? 7.2 : 5.6, baseIdeal * distMul);
      if (d < ideal - 1.2) {
        const st = bestStep(p, ux, uz, 1.2);
        wx = st.x; wz = st.z; run = true;
      } else if (d > ideal + 1.4) {
        const st = bestStep(p, -ux, -uz, 1.0);
        wx = st.x; wz = st.z; run = d > ideal + 3;
      } else {
        const st = bestStep(p, -uz * A.strafeDir, ux * A.strafeDir, 0.9);
        wx = st.x * 0.85 + ux * 0.35;
        wz = st.z * 0.85 + uz * 0.35;
      }
    }
    const snap = (b.type === 'cinaonna' && b.state === 'gaze') ? true : (d < 7.5);
    A.applyMove(wx, wz, look, run, snap);
    // 조준 후 투척 (시선 고정·잠수·물결 중에는 아낀다)
    const skip = (b.type === 'cinaonna' && b.state === 'gaze') ||
      (b.state === 'wave') ||
      (otter && (b.submerged || b.state === 'dive' || (b.y || 0) < -0.3));
    if (!skip && G.ammo > 0 && A.throwT <= 0 && d < 7.8) {
      // 학습된 투척 간격: 약점 명중 보상으로 짧아지고, 피격·사망 시 길어진다
      const gap = (A.L && A.L.opts && A.L.opts.throwGap) || 0.5;
      A.throwAt(b, d, otter ? Math.max(0.34, gap * 1.1) : Math.max(0.32, gap * 0.9));
    }
  };

  // ── 오버레이/페이즈 처리 ────────────────────────────────
  A.tick = function (dt) {
    if (!A.on) return;
    A._dt = Math.min(0.06, dt || 0.016);
    if (A.manualT > 0) A.manualT -= dt;
    A.throwT -= dt;
    A._stuckCool = Math.max(0, (A._stuckCool || 0) - dt);
    const UI = WG.UI || {};
    if (!G.player || !G.mapArr) return;
    if (A.actT > 0) A.actT -= dt;
    A._uiT = (A._uiT || 0) - dt;
    const uiDue = A._uiT <= 0;
    if (uiDue) A._uiT = 0.2;

    // 사망 → 1.2초 뒤 자동 재도전
    if (G.phase === 'dead') {
      A.deadT += dt;
      if (uiDue) refreshBadge();
      if (A.deadT > 1.2) {
        A.deadT = 0; A.path = null; A.goal = null;
        remember('사망 — 챕터 재시작');
        if (G.retryChapter) G.retryChapter();
      }
      return;
    }
    A.deadT = 0;
    // 엔딩 도달: 전체 클리어 학습 기록
    if (G.phase === 'ending') {
      A.stop();
      if (!A._endingLogged) {
        A._endingLogged = true;
        if ((G.ch || 6) >= 6 || A.chSeen >= 6) A.markClear(6, true);
        remember('엔딩 클리어 — 학습 저장');
        refreshBadge();
      }
      return;
    }
    // 컷신 넘기기
    if (UI._cutActive && UI._cutActive()) {
      A.cutT += dt;
      if (A.cutT > 0.24) { A.cutT = 0; if (UI._cutAdvance) UI._cutAdvance(); }
      return;
    }
    A.cutT = 0;
    // 쪽지/단서 창 닫기
    const nv = document.getElementById('noteview');
    if (nv && !nv.classList.contains('hidden')) {
      A.noteT += dt;
      if (A.noteT > 0.5) { A.noteT = 0; if (UI._closeNote) UI._closeNote(); else nv.classList.add('hidden'); }
      return;
    }
    A.noteT = 0;
    if (G.phase !== 'play') return;
    if (G.paused) { A.stop(); return; }
    if (A.manualT > 0) { A.stop(); remember('직접 조작 우선'); if (uiDue) refreshBadge(); return; }
    A.t += dt;

    // 챕터 전환 / 같은 챕터 재시작(사망 후) 감지 → 챕터별 학습 경계
    if (A.chSeen !== G.ch || (A._prevT != null && G.t + 0.75 < A._prevT)) {
      const prevCh = A.chSeen;
      if (prevCh && prevCh !== G.ch && prevCh < G.ch && A._lastPlayT != null) A.markClear(prevCh, false);
      A.chSeen = G.ch;
      A.goal = null; A.path = null; A.pathI = 0; A.pathT = 0; A.goalT = 0;
      A.skipMap = {}; A._dg = {};
      beginChapter(G.ch);
    }
    A._prevT = G.t;
    A._lastPlayT = G.t;

    // 학습: 성공 경로 후보로 지나간 칸 기록
    A.visitT = (A.visitT || 0) - dt;
    if (A.visitT <= 0) {
      A.visitT = 0.2;
      const vis = A.visit && A.visit[G.ch];
      if (vis) {
        const k = Math.floor(G.player.x) + ',' + Math.floor(G.player.z);
        vis[k] = (vis[k] || 0) + 1;
      }
    }

    if (A.channeling !== G.channeling) {
      A.channeling = G.channeling;
      if (G.channeling) { A.stop(); remember('채널링 대기'); if (uiDue) refreshBadge(); return; }
    }
    if (G.channeling) { A.stop(); if (uiDue) refreshBadge(); return; }

    // 보스가 살아 있으면 보스전
    const boss = (G.ch === 4 && G.boss4 && !G.boss4.dead) ? G.boss4
      : (G.ch === 6 && G.boss6 && !G.boss6.dead) ? G.boss6 : null;
    if (boss) {
      // 보스 공격 예고(경고 링)마다 회피 시도로 집계 → 보스 회피 성공률의 분모
      if (G.warn && G.warn.t > 0) {
        if (A._warnRef !== G.warn) {
          A._warnRef = G.warn;
          if (A.L) {
            A.L.boss.attacks = (A.L.boss.attacks || 0) + 1;
            const cr = chapRec(G.ch); cr.bossAttacks = (cr.bossAttacks || 0) + 1;
            A.saveLearn();
          }
        }
      } else if (!G.warn) A._warnRef = null;
      A.fightBoss(boss, dt);
      if (uiDue) refreshBadge();
      return;
    }
    A._warnRef = null;
    A.doObjective(dt);
    if (uiDue) refreshBadge();
  };

  // 챕터 시작 경계: 클리어 시간·단서·성공 경로·약점 명중을 챕터별로 초기화
  function beginChapter(ch) {
    A.chStartSec = G.t || 0;
    A._lastPlayT = G.t || 0;
    if (!A._clearLogged) A._clearLogged = {};
    A._clearLogged[ch] = false;
    if (!A.visit) A.visit = {};
    A.visit[ch] = {};
    if (!A.notesStart) A.notesStart = {};
    A.notesStart[ch] = (G.notes || []).length;
    if (!A.weakRun) A.weakRun = {};
    A.weakRun[ch] = 0;
    if (!A.hitRun) A.hitRun = {};
    A.hitRun[ch] = 0;
    const c = chapRec(ch);
    c.runs = (c.runs || 0) + 1;
    A.saveLearn();
    refreshBadge();
  }

  // ── 토글 ────────────────────────────────────────────────
  A.toggle = function (force) {
    const was = A.on;
    A.on = force == null ? !A.on : !!force;
    A.path = null; A.goal = null; A.log = [];
    if (A.on && !was) {
      if (!A.L) A.loadLearn();
      // 새 시행(에피소드/세대) 기록
      A.L.ep = (A.L.ep || 0) + 1;
      A.clears = {}; A._clearLogged = {}; A._fullLogged = false; A._endingLogged = false;
      A.chSeen = 0; A._prevT = null; A._lastPlayT = null; A.chStartSec = 0;
      A.visit = {}; A.notesStart = {}; A.weakRun = {}; A.hitRun = {};
      A._warnRef = null; A.visitT = 0; A._stuckCool = 0; A.manualT = 0; A.deadT = 0;
      A.saveLearn();
    }
    if (!A.on) A.stop();
    refreshBadge();
    if (WG.Audio) WG.Audio.play('click', 0.6);
    if (WG.UI && WG.UI.toast && WG.UI.inGame) {
      WG.UI.toast(A.on ? '🤖 자동 플레이 켜짐 — AI가 배우며 조작을 맡는다 (T)' : '자동 플레이 꺼짐 — 직접 조작', A.on ? 'note' : '');
    }
    return A.on;
  };
  A.release = function () { A.stop(); A.path = null; A.goal = null; };

  // ── 사용자 입력 감지 (자동 중에도 직접 조작하면 양보) ────
  const MANUAL_KEYS = {
    KeyW: 1, KeyA: 1, KeyS: 1, KeyD: 1, ArrowUp: 1, ArrowDown: 1, ArrowLeft: 1, ArrowRight: 1,
    ShiftLeft: 1, ShiftRight: 1, KeyF: 1, KeyE: 1, KeyQ: 1, Space: 1,
  };
  window.addEventListener('keydown', function (e) {
    if (!A.on || !MANUAL_KEYS[e.code]) return;
    A.manualT = 2.2;
  }, true);
  window.addEventListener('touchstart', function (e) {
    if (!A.on) return;
    const t = e.target;
    if (!t || !t.closest) return;
    if (t.closest('#joyzone') || t.closest('.tbtn') || t.closest('#view3d') || t.closest('#view2d')) A.manualT = 2.2;
  }, true);
  window.addEventListener('mousedown', function (e) {
    if (!A.on) return;
    const t = e.target;
    if (t && t.id === 'view3d') A.manualT = 2.2;
  }, true);

  // ── 챕터 클리어 · 학습 기록 ─────────────────────────────
  A.markClear = function (ch, full) {
    if (!ch) return;
    if (!A._clearLogged) A._clearLogged = {};
    if (A._clearLogged[ch]) return;
    A._clearLogged[ch] = true;
    const lastT = (A._lastPlayT != null) ? A._lastPlayT : (G.t || 0);
    const dur = Math.max(0.1, r1(lastT - (A.chStartSec || 0)));
    A.clears[ch] = dur;
    if (!A.L) return;
    const c = chapRec(ch);
    const isBest = !c.best || dur < c.best;
    c.clears = (c.clears || 0) + 1;
    c.sumT = r1((c.sumT || 0) + dur);
    if (isBest) c.best = dur;
    const notesNow = (G.notes || []).length;
    const n0 = (A.notesStart && A.notesStart[ch] != null) ? A.notesStart[ch] : notesNow;
    c.notes = (c.notes || 0) + Math.max(0, notesNow - n0);
    c.weakHits = (c.weakHits || 0) + ((A.weakRun && A.weakRun[ch]) || 0);
    c.talismanHits = (c.talismanHits || 0) + ((A.hitRun && A.hitRun[ch]) || 0);
    if (A.weakRun) A.weakRun[ch] = 0;
    if (A.hitRun) A.hitRun[ch] = 0;
    // 성공 경로 기억: 이번 클리어에서 지나간 칸에 이동 가중치(+g) 보상
    const vis = A.visit && A.visit[ch];
    if (vis) {
      Object.keys(vis).forEach(function (k) {
        if (!vis[k]) return;
        const xy = k.split(',');
        addRoute(+xy[0], +xy[1], 1, ch);
      });
      if (isBest) c.route = Object.keys(vis).filter(function (k) { return vis[k] > 0; });
    }
    // 클리어 보상: 이동·투척 가중치를 조금 더 공격적으로
    A.L.opts.runBias = Math.min(1.35, r2((A.L.opts.runBias || 1) + 0.02));
    A.L.opts.throwGap = Math.max(0.38, r2((A.L.opts.throwGap || 0.5) - 0.005));
    if (full && ch >= 6 && !A._fullLogged) {
      A._fullLogged = true;
      A.L.clears = (A.L.clears || 0) + 1;
      let total = 0;
      for (let i = 1; i <= 6; i++) if (A.clears[i] != null) total += A.clears[i];
      total = Math.max(1, Math.round(total || G.t || 0));
      if (!A.L.best || total < A.L.best) A.L.best = total;
      A.L.sumT = (A.L.sumT || 0) + total;
    }
    A._badgeDirty = true;
    A.saveLearn();
    refreshBadge();
  };

  // ── 게임 이벤트 → 학습 훅 (game.js 호출) ──────────────
  // 피격: 그 자리와 주변 칸을 위험 히트맵에 기록, 보스전이면 보스 거리·투척 간격 가중치 조정
  A.onHurt = function (amount, srcKind, srcX, srcZ) {
    if (!A.L) return;
    const p = G.player; if (!p) return;
    const ch = G.ch, cx = Math.floor(p.x), cz = Math.floor(p.z);
    addRisk(cx, cz, 'd', 2, ch); addNeighborRisk(cx, cz, 'd', 1, ch);
    A.L.hits = (A.L.hits || 0) + 1;
    const cr = chapRec(ch); cr.hits = (cr.hits || 0) + 1;
    const boss = (ch === 4 && G.boss4 && !G.boss4.dead) ? G.boss4 : (ch === 6 && G.boss6 && !G.boss6.dead) ? G.boss6 : null;
    if (boss) {
      A.L.boss.hitsTaken = (A.L.boss.hitsTaken || 0) + 1;
      cr.bossHitsTaken = (cr.bossHitsTaken || 0) + 1;
      if (!G.warn) A.L.boss.attacks = (A.L.boss.attacks || 0) + 1;
      A.L.opts.bossDist = Math.min(1.18, r2((A.L.opts.bossDist || 1) + 0.03));
      A.L.opts.throwGap = Math.min(0.62, r2((A.L.opts.throwGap || 0.5) + 0.025));
    }
    A.saveLearn(); A._badgeDirty = true;
    remember('피격 학습: (' + cx + ',' + cz + ') ' + (srcKind || '위협') + ' 위험 +');
  };
  // 사망: 쓰러진 자리 위험도 누적 + 사망 횟수
  A.onDie = function (why) {
    if (!A.L) return;
    const p = G.player; if (!p) return;
    const ch = G.ch, cx = Math.floor(p.x), cz = Math.floor(p.z);
    addRisk(cx, cz, 'd', 3, ch); addNeighborRisk(cx, cz, 'd', 1, ch);
    A.L.deaths = (A.L.deaths || 0) + 1;
    const cr = chapRec(ch); cr.deaths = (cr.deaths || 0) + 1;
    const boss = (ch === 4 && G.boss4 && !G.boss4.dead) ? G.boss4 : (ch === 6 && G.boss6 && !G.boss6.dead) ? G.boss6 : null;
    if (boss) {
      A.L.opts.bossDist = Math.min(1.2, r2((A.L.opts.bossDist || 1) + 0.03));
      A.L.opts.throwGap = Math.min(0.68, r2((A.L.opts.throwGap || 0.5) + 0.025));
    }
    A.saveLearn(); A._badgeDirty = true;
    remember('사망 학습: (' + cx + ',' + cz + ') — ' + (why || '사망'));
  };
  // 보스 등장/정화: 전투·회피 통계와 보상 가중치
  A.onBossSpawn = function (type) {
    if (!A.L) return;
    A.L.boss.fights = (A.L.boss.fights || 0) + 1;
    const cr = chapRec(G.ch); cr.bossFights = (cr.bossFights || 0) + 1;
    A.saveLearn(); A._badgeDirty = true;
    if (A.on) remember('보스전 학습 시작: ' + type);
  };
  A.onBossKill = function (type) {
    if (!A.L) return;
    A.L.boss.kills = (A.L.boss.kills || 0) + 1;
    const cr = chapRec(G.ch); cr.kills = (cr.kills || 0) + 1;
    A.L.opts.throwGap = Math.max(0.36, r2((A.L.opts.throwGap || 0.5) - 0.02));
    A.L.opts.runBias = Math.min(1.35, r2((A.L.opts.runBias || 1) + 0.02));
    A.saveLearn(); A._badgeDirty = true;
    if (A.on) remember('보스 정화 보상: ' + type);
  };
  // 부적 명중: 약점(드러난 봉인) 명중이면 큰 보상(투척 간격 단축·거리 축소)
  A.onBossHit = function (type, vul) {
    if (!A.L) return;
    const ch = G.ch, cr = chapRec(ch);
    if (type === 'hand' || type === 'imp') {
      A.L.talismanHits = (A.L.talismanHits || 0) + 1;
      cr.talismanHits = (cr.talismanHits || 0) + 1;
      if (A.hitRun) A.hitRun[ch] = (A.hitRun[ch] || 0) + 1;
      A.saveLearn(); A._badgeDirty = true;
      return;
    }
    if (type !== 'cinaonna' && type !== 'otter') return;
    A.L.boss.talismanHits = (A.L.boss.talismanHits || 0) + 1;
    A.L.talismanHits = (A.L.talismanHits || 0) + 1;
    cr.talismanHits = (cr.talismanHits || 0) + 1;
    if (A.hitRun) A.hitRun[ch] = (A.hitRun[ch] || 0) + 1;
    if (vul) {
      A.L.weakHits = (A.L.weakHits || 0) + 1;
      A.L.boss.weakHits = (A.L.boss.weakHits || 0) + 1;
      cr.weakHits = (cr.weakHits || 0) + 1;
      if (A.weakRun) A.weakRun[ch] = (A.weakRun[ch] || 0) + 1;
      A.L.opts.throwGap = Math.max(0.36, r2((A.L.opts.throwGap || 0.5) - 0.015));
      A.L.opts.bossDist = Math.max(0.94, r2((A.L.opts.bossDist || 1) - 0.015));
      if (A.on) remember('약점 명중 보상: 투척 간격 단축');
    } else {
      A.L.opts.throwGap = Math.max(0.36, r2((A.L.opts.throwGap || 0.5) - 0.008));
    }
    A.saveLearn(); A._badgeDirty = true;
  };
  // 동료가 귀신·보스에게 잡혔을 때 그 위치를 위험 히트맵에 기록
  A.onAllyDown = function (a, kind) {
    if (!A.L || !a) return;
    const ch = G.ch, cx = Math.floor(a.x), cz = Math.floor(a.z);
    A.L.allyGrabs = (A.L.allyGrabs || 0) + 1;
    const cr = chapRec(ch); cr.allyGrabs = (cr.allyGrabs || 0) + 1;
    addRisk(cx, cz, 'a', 2, ch); addNeighborRisk(cx, cz, 'a', 1, ch);
    A.saveLearn(); A._badgeDirty = true;
    remember('동료 피격 학습: ' + (a.name || '동료') + ' (' + cx + ',' + cz + ')');
    refreshBadge();
  };

  // 학습 초기화 버튼 (배지 안의 작은 ↺) — 실수 방지로 확인 모달을 거친다
  function requestReset() {
    if (WG.UI && WG.UI.confirm) {
      WG.UI.confirm('AI 학습 초기화', 'AI가 버린 기록(위험 지형·성공 경로·클리어 기록)을 모두 지우고 Lv.1부터 다시 배우게 할까?', function () {
        A.resetLearn();
        if (WG.UI && WG.UI._refreshPauseAi) WG.UI._refreshPauseAi();
      }, '초기화', '취소');
    } else A.resetLearn();
  }
  window.addEventListener('click', function (e) {
    const t = e.target && e.target.closest ? e.target.closest('#auto-reset') : e.target;
    if (t && t.id === 'auto-reset') {
      e.preventDefault(); e.stopPropagation();
      requestReset();
    }
  }, true);

  let lastCh = 0;
  setInterval(function () {
    if (!A.on) return;
    if (G.phase === 'play' && G.ch && lastCh && G.ch !== lastCh) A.markClear(lastCh);
    if (G.ch) lastCh = G.ch;
    if (G.phase === 'ending') { if (lastCh === 6 || G.ch === 6) A.markClear(6, true); A.enabled = false; refreshBadge(); }
  }, 400);
})();
