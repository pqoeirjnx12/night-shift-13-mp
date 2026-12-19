/* 크라운 로얄 : 아레나 — 전투 시뮬레이션 엔진 (엘릭서·타워·유닛 AI·주문·2v2·승패) */
(function () {
  const RY = (window.RY = window.RY || {});
  const C = RY.C;
  const E = (RY.Engine = {});

  const clamp = (v, a, b) => (v < a ? a : v > b ? b : v);
  const dist = (ax, ay, bx, by) => Math.hypot(ax - bx, ay - by);
  const r2 = (v) => Math.round(v * 100) / 100;

  function rand(st) {
    st.seed = (Math.imul(st.seed, 1664525) + 1013904223) >>> 0;
    return st.seed / 4294967296;
  }
  E.rand = rand;

  function shuffle(st, arr) {
    const a = arr.slice();
    for (let i = a.length - 1; i > 0; i--) {
      const j = Math.floor(rand(st) * (i + 1));
      const t = a[i]; a[i] = a[j]; a[j] = t;
    }
    return a;
  }

  function sfx(st, name, vol, gap) {
    const last = st.sfxCd[name] || -99;
    if (st.time - last < (gap == null ? 0.09 : gap)) return;
    st.sfxCd[name] = st.time;
    st.events.push({ t: 'sfx', name, vol: vol == null ? 1 : vol });
  }

  /* ============================================================
     생성
  ============================================================ */
  E.create = function (opts) {
    const mode = opts.mode === '2v2' ? '2v2' : '1v1';
    const st = {
      mode,
      seed: (opts.seed || (Date.now() & 0xffffffff)) >>> 0,
      time: 0,
      phase: 'regular', // regular | overtime | ended
      elixirMult: 1, // 1 | 2 | 3 (공식: 정규 0~2분 x1, 2~3분 x2 / 연장 3~4분 x2, 4~5분 x3)
      doubleElixir: false,
      tripleElixir: false,
      oneMinAlerted: false,
      players: [],
      towers: [],
      units: [],
      projs: [],
      spells: [],
      effects: [],
      pending: [],
      ghosts: [],
      nextId: 1,
      crowns: [0, 0],
      winner: null,
      endReason: '',
      endedAt: 0,
      events: [],
      sfxCd: {},
      stats: { deploys: 0, kills: 0, dmg: 0, towerDowns: 0, spawns: [0, 0, 0, 0], dmgBy: [0, 0, 0, 0], killsBy: [0, 0, 0, 0] },
      online: !!opts.online, // 멀티: 게스트는 시뮬을 돌리지 않음
    };

    // 플레이어
    const defs = opts.players || (mode === '2v2'
      ? [
          { id: 0, team: 0, name: '나', human: true, deck: opts.deck || RY.DEFAULT_DECK },
          { id: 1, team: 0, name: '파트너', human: false, deck: RY.AI_DECKS.ally },
          { id: 2, team: 1, name: '적 A', human: false, deck: RY.AI_DECKS.red1 },
          { id: 3, team: 1, name: '적 B', human: false, deck: RY.AI_DECKS.red2 },
        ]
      : [
          { id: 0, team: 0, name: '나', human: true, deck: opts.deck || RY.DEFAULT_DECK },
          { id: 1, team: 1, name: '상대 AI', human: false, deck: RY.AI_DECKS.red1 },
        ]);

    for (const d of defs) {
      const deck = (d.deck && d.deck.length === 8 ? d.deck : RY.DEFAULT_DECK).slice();
      const sh = shuffle(st, deck);
      st.players.push({
        id: d.id, team: d.team, name: d.name, human: !!d.human, isAI: !d.human,
        deck, hand: sh.slice(0, 4), queue: sh.slice(4, 8),
        elixir: C.ELIXIR_START,
        crowns: 0,
        aiT: 1.2 + rand(st) * 0.8,
        aiGap: 0,
        aiLock: 0,
        aiLastLane: -1,
        sayT: -99,
        nextCheerT: null,
        lastCrowns: null,
        emote: null, emoteT: 0,
        plays: 0,
        lastPlayX: 9, lastPlayT: -99,
        pendingPlay: false,
      });
    }
    st.players.sort((a, b) => a.id - b.id);

    // 타워
    const ts = RY.towerStats(mode);
    st.towers = RY.towerLayout(mode).map((t, i) => {
      const s = ts[t.kind];
      return {
        id: 't' + i, tower: true, team: t.team, kind: t.kind, owner: t.owner,
        x: t.x, y: t.y, hp: s.hp, maxHp: s.hp, dmg: s.dmg, hs: s.hs, range: s.range,
        r: s.r, w: s.w, cannons: s.cannons || 1,
        cd: 0.5, alive: true, active: t.kind !== 'king',
        hitFlash: 0, target: null, lastHitT: -99, shots: 0, aim: 0,
      };
    });

    if (opts.online) st.localOnly = true;
    return st;
  };

  /* ============================================================
     배치 규칙
  ============================================================ */
  E.laneOpen = function (st, team, lane) {
    const enemy = 1 - team;
    for (const t of st.towers) {
      if (t.kind !== 'princess' || t.team !== enemy) continue;
      const l = t.x < 9 ? 0 : 1;
      if (l === lane && !t.alive) return true;
    }
    return false;
  };

  E.validPos = function (st, p, card, x, y) {
    if (!(x >= 0.4 && x <= C.W - 0.4 && y >= 0.5 && y <= C.H - 0.5)) return false;
    if (card.kind === 'spell') return true;
    const team = p.team;
    const inHome = team === 0 ? y >= C.RIVER_Y + 1.25 : y <= C.RIVER_Y - 1.25;
    if (!inHome) {
      const lane = x < 9 ? 0 : 1;
      if (!E.laneOpen(st, team, lane)) return false;
      if (team === 0 ? y < 5.4 : y > C.H - 5.4) return false;
      // 적 킹 타워 뒤쪽은 불가
      const ek = st.towers.find((t) => t.kind === 'king' && t.team !== team);
      if (ek && (team === 0 ? y < ek.y - 1.0 : y > ek.y + 1.0)) return false;
    }
    for (const t of st.towers) {
      if (t.alive && t.team !== team && dist(t.x, t.y, x, y) < t.r + 0.7) return false;
    }
    return true;
  };

  E.deploy = function (st, playerId, handIdx, x, y) {
    const p = st.players[playerId];
    if (!p || st.phase === 'ended') return { ok: false, reason: 'ended' };
    const cardId = p.hand[handIdx];
    if (!cardId) return { ok: false, reason: 'card' };
    const card = RY.CARDS[cardId];
    if (p.elixir < card.cost - 1e-6) {
      if (p.human) st.events.push({ t: 'elixirFail', playerId });
      return { ok: false, reason: 'elixir' };
    }
    if (!E.validPos(st, p, card, x, y)) return { ok: false, reason: 'zone' };
    p.elixir -= card.cost;
    const played = p.hand[handIdx];
    p.queue.push(played);
    p.hand[handIdx] = p.queue.shift();
    p.plays++;
    p.lastPlayX = x; p.lastPlayT = st.time;
    st.stats.deploys++;
    castOrSpawn(st, p, card, x, y);
    st.events.push({ t: 'deploy', playerId: p.id, team: p.team, cardId, x, y });
    return { ok: true, cardId };
  };

  // 예고(고스트) 후 배치 예약 — AI 파트너/적 AI가 사용
  E.schedule = function (st, p, handIdx, x, y, delay, announce) {
    if (p.pendingPlay) return;
    p.pendingPlay = true;
    st.pending.push({
      playerId: p.id, handIdx, x, y, t: delay == null ? 1.0 : delay,
      total: delay == null ? 1.0 : delay, ghost: !!announce, cardId: p.hand[handIdx],
    });
  };

  function castOrSpawn(st, p, card, x, y) {
    if (card.kind === 'spell') {
      const waves = card.waves || 1;
      const markLife = card.delay + (waves > 1 ? (waves - 1) * (card.waveGap || 0.12) + 0.25 : 0.2);
      st.spells.push({
        id: st.nextId++, cardId: card.id, team: p.team, owner: p.id,
        x, y, t: card.delay, total: card.delay,
        radius: card.radius, dmg: card.dmg,
        towerDmg: card.towerDmg != null ? card.towerDmg : card.dmg * (card.towerFactor || 0),
        towerFactor: card.towerFactor,
        knockTiles: card.knockTiles || 0, stun: card.stun || 0,
        waves, waveGap: card.waveGap || 0.12, wave: 0, done: false,
      });
      st.effects.push({ t: 'spellmark', x, y, r: card.radius, life: markLife, max: markLife, team: p.team, kind: card.id });
      st.events.push({ t: 'spellstart', cardId: card.id, team: p.team, x, y });
      return;
    }
    if (card.kind === 'building') {
      spawnUnit(st, p, card, x, y, card.deployTime != null ? card.deployTime : 0.6);
      st.effects.push({ t: 'ring', x, y, r: card.r + 0.35, life: 0.45, max: 0.45, team: p.team });
      return;
    }
    const count = card.count || 1;
    const pts = formation(count, x, y);
    for (const pt of pts) {
      const sp = fixSpawn(st, pt[0], pt[1]);
      spawnUnit(st, p, card, sp[0], sp[1], card.deployTime != null ? card.deployTime : C.DEPLOY_TIME);
    }
    st.effects.push({ t: 'ring', x, y, r: Math.max(0.7, (card.spread || 0) + 0.5), life: 0.45, max: 0.45, team: p.team });
  }

  function formation(count, x, y) {
    if (count <= 1) return [[x, y]];
    const pts = [];
    if (count > 6) {
      const cols = 4, rows = Math.ceil(count / cols), sp = 0.62;
      for (let i = 0; i < count; i++) {
        const c = i % cols, r = Math.floor(i / cols);
        pts.push([x + (c - (cols - 1) / 2) * sp, y + (r - (rows - 1) / 2) * sp]);
      }
    } else {
      const rad = count === 2 ? 0.42 : count === 3 ? 0.52 : 0.58;
      for (let i = 0; i < count; i++) {
        const a = (i / count) * Math.PI * 2 + 0.6;
        pts.push([x + Math.cos(a) * rad, y + Math.sin(a) * rad]);
      }
    }
    return pts;
  }

  function fixSpawn(st, x, y) {
    x = clamp(x, 0.5, C.W - 0.5);
    y = clamp(y, 0.6, C.H - 0.6);
    const R = C.RIVER_Y, BH = C.RIVER_HALF + 0.15;
    if (y > R - BH && y < R + BH) {
      // 강 위라면 가까운 다리 또는 가장 가까운 기슭으로
      let onBridge = false;
      for (const bx of C.BRIDGES) if (Math.abs(x - bx) < C.BRIDGE_W / 2) onBridge = true;
      if (!onBridge) y = y < R ? R - BH : R + BH;
    }
    return [x, y];
  }

  function spawnUnit(st, p, card, x, y, deploy) {
    const u = {
      id: st.nextId++, unit: true, cardId: card.id, card, team: p.team, owner: p.id,
      x, y, hp: card.hp, maxHp: card.hp, r: card.r, mass: card.mass,
      fly: !!card.fly, jump: !!card.jumpRiver, speed: card.speed || 0,
      dmg: card.dmg, hs: card.hs, cd: 0, range: card.range || 0.8,
      firstHit: card.firstHit != null ? card.firstHit : 0, firstHitPending: true,
      targets: card.targets || 'ground', splash: card.splash || 0, splashSelf: !!card.splashSelf,
      sight: card.sight || 5.5, proj: card.proj || null,
      deploy: deploy == null ? 0 : deploy,
      isBuilding: card.kind === 'building',
      lifetime: card.lifetime || 0, age: 0,
      target: null, hitFlash: 0, attackT: 0.0, stun: 0,
      vx: 0, vy: 0, rampT: 0, rampTarget: null,
      face: p.team === 0 ? 1 : -1, moving: false, walkT: 0,
      bridgeX: 0, born: st.time, prevX: x, prevY: y,
      hop: 0, dead: false, lastHitT: -99, aim: 0,
    };
    st.units.push(u);
    if (st.stats && st.stats.spawns) st.stats.spawns[p.id] = (st.stats.spawns[p.id] || 0) + 1;
    return u;
  }

  /* ============================================================
     타겟·이동 도우미
  ============================================================ */
  function enemyKing(st, team) {
    let best = null;
    for (const t of st.towers) if (t.team !== team && t.kind === 'king' && t.alive) best = t;
    return best;
  }

  function nearestTower(st, u) {
    let best = null, bs = 1e9;
    const lane = u.x < 9 ? 0 : 1;
    for (const t of st.towers) {
      if (!t.alive || t.team === u.team) continue;
      let d = dist(t.x, t.y, u.x, u.y);
      const tl = t.x < 9 ? 0 : 1;
      if (t.kind === 'princess' && tl !== lane) d += 3.5;
      if (t.kind === 'king') d += 0.5;
      if (d < bs) { bs = d; best = t; }
    }
    return best;
  }

  // 유닛 u가 유닛/방어 건물 e를 노릴 수 있는가 (사거리·시야와 무관한 종류 판정)
  //  - 방어 건물(대포·인페르노): 적 유닛만 노린다 (공중은 'both'만)
  //  - 건물 우선 유닛(자이언트·호그): 적 방어 건물만 (타워는 acquire에서 따로)
  //  - 일반 유닛(기사·미니 페카 등): 지상 적 유닛 + 적 방어 건물(대포·인페르노도 공격 대상)
  //  - 배치 중(deploy > 0)인 적도 노릴 수 있다 (타워가 이미 그렇게 쏘고 있음)
  function canTargetUnit(u, e) {
    if (!e || e.dead || e.hp <= 0 || e.team === u.team) return false;
    if (e.fly) return u.targets === 'both';
    if (u.isBuilding) return !e.isBuilding;
    if (u.targets === 'buildings') return !!e.isBuilding;
    return true;
  }

  // 현재 타겟(타워 포함)과의 '가장자리 간 거리'
  function edgeDist(a, b) {
    return dist(a.x, a.y, b.x, b.y) - (b.r || 1.0) * (b.tower ? 0.8 : 1);
  }

  function acquire(st, u) {
    if (u.isBuilding) {
      // 방어 건물: 시야(사거리) 안의 적 유닛 중 가장 가까운 적 (타워·건물은 노리지 않음)
      let best = null, bd = 1e9;
      for (const e of st.units) {
        if (!canTargetUnit(u, e)) continue;
        const d = dist(e.x, e.y, u.x, u.y) - e.r;
        if (d <= u.sight && d < bd) { bd = d; best = e; }
      }
      return best;
    }
    if (u.targets === 'buildings') {
      // 건물 우선 유닛: 적 방어 건물이 하나라도 있으면 거리와 무관하게 가장 가까운 건물로 어그로
      let best = null, bd = 1e9;
      for (const e of st.units) {
        if (e.dead || e.team === u.team || !e.isBuilding) continue;
        const d = dist(e.x, e.y, u.x, u.y) - e.r;
        if (d < bd) { bd = d; best = e; }
      }
      if (best) return best;
      return nearestTower(st, u);
    }
    // 일반 유닛: 시야 안의 적 유닛·방어 건물 중 가장 가까운 것 → 없으면 가장 가까운 타워
    let best = null, bd = 1e9;
    for (const e of st.units) {
      if (!canTargetUnit(u, e)) continue;
      const d = dist(e.x, e.y, u.x, u.y) - e.r;
      if (d <= u.sight && d < bd) { bd = d; best = e; }
    }
    if (best) return best;
    return nearestTower(st, u);
  }

  function waypoint(u, tx, ty) {
    if (u.fly) return [tx, ty];
    const R = C.RIVER_Y;
    const uTop = u.y < R, tTop = ty < R;
    if (u.jump) {
      // 호그 라이더: 강은 그냥 뛰어넘는다(시각 효과만)
      return [tx, ty];
    }
    if (uTop === tTop) { u.bridgeX = 0; return [tx, ty]; }
    if (!u.bridgeX) {
      const b0 = C.BRIDGES[0], b1 = C.BRIDGES[1];
      const c0 = Math.abs(u.x - b0) + Math.abs(tx - b0);
      const c1 = Math.abs(u.x - b1) + Math.abs(tx - b1);
      u.bridgeX = c0 <= c1 ? b0 : b1;
    }
    const bx = u.bridgeX;
    const nearY = uTop ? R - 1.5 : R + 1.5;
    const farY = uTop ? R + 1.5 : R - 1.5;
    const inCorridor = Math.abs(u.x - bx) <= 0.32;
    if (uTop) {
      if (u.y < nearY) return inCorridor ? [bx, farY] : [bx, nearY];
      if (u.y < farY) return [bx, farY];
      return [tx, ty];
    } else {
      if (u.y > nearY) return inCorridor ? [bx, farY] : [bx, nearY];
      if (u.y > farY) return [bx, farY];
      return [tx, ty];
    }
  }

  function moveToward(st, u, tx, ty, dt, speedMul) {
    let dx = tx - u.x, dy = ty - u.y;
    const d = Math.hypot(dx, dy);
    if (d < 0.02) { u.moving = false; return; }
    const sp = u.speed * (speedMul == null ? 1 : speedMul) * dt;
    const step = Math.min(sp, d);
    let nx = u.x + (dx / d) * step;
    let ny = u.y + (dy / d) * step;
    // 다리/강 제약
    if (!u.fly && !u.jump) {
      const R = C.RIVER_Y, BH = C.RIVER_HALF + 0.05;
      if (ny > R - BH && ny < R + BH) {
        let bx = 0, okB = false;
        for (const b of C.BRIDGES) if (Math.abs(nx - b) <= C.BRIDGE_W / 2 - 0.12) { bx = b; okB = true; }
        if (okB) {
          const half = C.BRIDGE_W / 2 - 0.12;
          nx = clamp(nx, bx - half, bx + half);
        } else {
          // 강에 들어갈 수 없음 → 이전 쪽 기슭에 머무름
          if (u.y <= R - BH) ny = Math.min(ny, R - BH - 0.001);
          else ny = Math.max(ny, R + BH + 0.001);
        }
      }
    }
    nx = clamp(nx, 0.35 + u.r * 0.5, C.W - 0.35 - u.r * 0.5);
    ny = clamp(ny, 0.35 + u.r * 0.5, C.H - 0.35 - u.r * 0.5);
    if (Math.abs(nx - u.x) > 1e-5 || Math.abs(ny - u.y) > 1e-5) {
      u.prevX = u.x; u.prevY = u.y;
      u.x = nx; u.y = ny;
      u.walkT += dt * (5 + u.speed * 2.2);
      u.moving = true;
      if (Math.abs(dx) > 0.1) u.face = dx > 0 ? 1 : -1;
    }
    // 호그 도약 연출
    if (u.jump && Math.abs(u.y - C.RIVER_Y) < 1.3) u.hop = Math.min(1, u.hop + dt * 2.2);
    else if (u.hop > 0) u.hop = Math.max(0, u.hop - dt * 2.4);
  }

  /* ============================================================
     공격 / 피해
  ============================================================ */
  function dealDamage(st, srcTeam, tgt, dmg, srcUnit, ownerId) {
    if (!tgt) return;
    const oid = ownerId != null ? ownerId : (srcUnit && srcUnit.owner != null ? srcUnit.owner : -1);
    if (oid >= 0 && st.stats.dmgBy) st.stats.dmgBy[oid] = (st.stats.dmgBy[oid] || 0) + dmg;
    if (tgt.tower) { damageTower(st, tgt, dmg, srcTeam, oid); return; }
    if (tgt.dead) return;
    tgt.hp -= dmg;
    tgt.hitFlash = 0.16;
    tgt.lastHitT = st.time;
    st.stats.dmg += dmg;
    st.effects.push({
      t: 'dmg', x: tgt.x + (rand(st) - 0.5) * 0.5, y: tgt.y - 0.55, vy: -1.4,
      v: Math.max(1, Math.round(dmg)), life: 0.72, max: 0.72,
      big: dmg >= 150, team: srcTeam,
    });
    if (tgt.hp <= 0) killUnit(st, tgt, srcTeam, oid);
  }

  function killUnit(st, u, byTeam, byOwner) {
    if (u.dead) return;
    u.dead = true; u.hp = 0;
    st.stats.kills++;
    if (byOwner != null && byOwner >= 0 && st.stats.killsBy) st.stats.killsBy[byOwner] = (st.stats.killsBy[byOwner] || 0) + 1;
    st.effects.push({ t: 'poof', x: u.x, y: u.y, life: 0.42, max: 0.42, team: u.team, big: u.isBuilding || u.maxHp > 900, fly: u.fly });
    sfx(st, u.isBuilding ? 'tower_hit' : 'deploy_pop', 0.35, 0.12);
  }

  function damageTower(st, t, dmg, srcTeam, ownerId) {
    if (!t.alive) return;
    if (ownerId != null && ownerId >= 0 && st.stats.dmgBy) st.stats.dmgBy[ownerId] = (st.stats.dmgBy[ownerId] || 0) + dmg;
    t.hp -= dmg;
    t.hitFlash = 0.2;
    t.lastHitT = st.time;
    st.stats.dmg += dmg;
    st.effects.push({
      t: 'dmg', x: t.x + (rand(st) - 0.5) * 0.7, y: t.y - 1.6, vy: -1.4,
      v: Math.max(1, Math.round(dmg)), life: 0.7, max: 0.7, big: dmg >= 150, team: srcTeam,
    });
    if (dmg >= 25) sfx(st, 'tower_hit', 0.5, 0.16);
    if (!t.active && t.kind === 'king') activateKing(st, t);
    if (t.hp <= 0) {
      t.hp = 0; t.alive = false;
      const opp = 1 - t.team;
      st.events.push({ t: 'towerDown', team: t.team, kind: t.kind, x: t.x, y: t.y, by: srcTeam });
      st.effects.push({ t: 'towerCrash', x: t.x, y: t.y, life: 1.5, max: 1.5, team: t.team, king: t.kind === 'king', w: t.w });
      st.effects.push({ t: 'crown', x: t.x, y: t.y - 1.2, life: 1.4, max: 1.4, team: opp });
      st.stats.towerDowns++;
      // 같은 팀 킹 각성
      for (const o of st.towers) if (o.team === t.team && o.kind === 'king' && o.alive) activateKing(st, o);
      if (t.kind === 'king') {
        st.crowns[opp] = 3;
        endGame(st, opp, 'king');
      } else {
        st.crowns[opp] += 1;
        st.events.push({ t: 'crown', team: opp });
        if (st.phase === 'overtime') endGame(st, opp, 'sudden');
      }
    }
  }

  function activateKing(st, k) {
    if (k.active) return;
    k.active = true;
    k.cd = C.KING_ACTIVATE != null ? C.KING_ACTIVATE : 0.7;
    st.events.push({ t: 'kingActivate', team: k.team, x: k.x, y: k.y });
    st.effects.push({ t: 'ring', x: k.x, y: k.y, r: k.r + 0.8, life: 0.6, max: 0.6, team: k.team });
  }

  function applySplash(st, srcTeam, cx, cy, radius, dmg, skip, ownerId) {
    for (const e of st.units) {
      if (e.dead || e.team === srcTeam || e === skip) continue;
      if (dist(e.x, e.y, cx, cy) <= radius + e.r) dealDamage(st, srcTeam, e, dmg, null, ownerId);
    }
  }

  function spawnProj(st, opt) {
    const p = {
      id: st.nextId++, proj: true, type: opt.type || 'arrow', team: opt.team,
      x: opt.x, y: opt.y, tx: opt.x, ty: opt.y,
      owner: opt.owner != null ? opt.owner : (opt.src && opt.src.owner != null ? opt.src.owner : -1),
      target: opt.target || null, tx0: opt.tx != null ? opt.tx : (opt.target ? opt.target.x : opt.x),
      ty0: opt.ty != null ? opt.ty : (opt.target ? opt.target.y : opt.y),
      x0: opt.x, y0: opt.y,
      speed: opt.speed || 10, dmg: opt.dmg || 0, splash: opt.splash || 0, src: opt.src || null,
      life: 0, total: 1, done: false, arc: !!opt.arc, tower: opt.tower || null, fromTower: !!opt.tower,
    };
    const d0 = Math.hypot(p.tx0 - p.x0, p.ty0 - p.y0);
    p.total = Math.max(0.06, d0 / p.speed);
    st.projs.push(p);
    return p;
  }

  function doAttack(st, u, tgt) {
    u.cd = u.hs;
    u.attackT = 0.32;
    u.aim = Math.atan2(tgt.y - u.y, tgt.x - u.x);
    let dmg = u.dmg;
    // 인페르노 타워 3단계 램프 (공식: 0~2초 43 → 2~4초 158 → 4초+ 847 · 0.4초 간격)
    if (u.card && u.card.stages) {
      if (u.rampTarget === tgt) u.rampT = Math.min(u.rampT + u.hs, 999);
      else { u.rampT = u.hs; u.rampTarget = tgt; }
      const t1 = u.card.stageTime || 2, t2 = t1 * 2;
      const stg = u.rampT < t1 - 1e-6 ? 0 : u.rampT < t2 - 1e-6 ? 1 : 2;
      dmg = u.card.stages[stg];
    }
    if (u.range > 1.5 && u.proj) {
      // 원거리 투사체 (공식 투사체 속도: 타일/초 = 내부값 / 100)
      const speed = (u.card && u.card.projSpeed) || { arrow: 11, spear: 10.5, bullet: 10, fire: 8.5, cannon: 10, beam: 99 }[u.proj] || 10;
      if (u.proj === 'beam') {
        // 즉시 빔 피해
        dealDamage(st, u.team, tgt, dmg, u);
        u.beamT = 0.12;
        sfx(st, 'inferno', 0.3, 0.35);
        return;
      }
      spawnProj(st, {
        type: u.proj, team: u.team, x: u.x + (tgt.x > u.x ? 0.15 : -0.15), y: u.y - 0.25,
        target: tgt, speed, dmg, splash: u.splash, src: u,
        arc: u.proj === 'fire' || u.proj === 'cannon' || u.proj === 'spear',
      });
      if (u.proj === 'cannon') st.effects.push({ t: 'muzzle', x: u.x, y: u.y - 0.42, ang: u.aim, team: u.team, life: 0.22, max: 0.22 });
      if (u.proj === 'arrow') sfx(st, 'bow', 0.32, 0.1);
      else if (u.proj === 'fire') sfx(st, 'fire', 0.3, 0.16);
      else if (u.proj === 'cannon') sfx(st, 'cannon', 0.3, 0.15);
      else sfx(st, 'bow', 0.24, 0.1);
      return;
    }
    // 근접
    const isTower = !!tgt.tower;
    if (u.splashSelf) {
      // 발키리: 주변 360° 베기
      const cx = u.x + (tgt.x - u.x) * 0.35, cy = u.y + (tgt.y - u.y) * 0.35;
      dealDamage(st, u.team, tgt, dmg, u);
      applySplash(st, u.team, cx, cy, u.splash, dmg, tgt, u.owner);
      st.effects.push({ t: 'slash', x: cx, y: cy, r: u.splash + 0.15, life: 0.26, max: 0.26, team: u.team, spin: true });
      sfx(st, 'sword', 0.45, 0.1);
      return;
    }
    dealDamage(st, u.team, tgt, dmg, u);
    if (u.splash && !isTower) applySplash(st, u.team, tgt.x, tgt.y, u.splash, dmg, tgt, u.owner);
    st.effects.push({
      t: 'slash', x: (u.x + tgt.x) / 2, y: (u.y + tgt.y) / 2 - 0.1, r: 0.55,
      life: 0.2, max: 0.2, team: u.team, ang: u.aim, big: dmg >= 200,
    });
    if (u.cardId === 'hog') sfx(st, 'hog', 0.35, 0.2);
    else sfx(st, 'sword', dmg >= 200 ? 0.55 : 0.34, 0.09);
  }

  /* ============================================================
     업데이트: 타워
  ============================================================ */
  function towerTarget(st, t, exclude) {
    let best = null, bd = 1e9;
    for (const e of st.units) {
      if (e.dead || e.team === t.team || e === exclude) continue;
      const d = dist(e.x, e.y, t.x, t.y) - e.r;
      if (d <= t.range + t.r * 0.6 && d < bd) { bd = d; best = e; }
    }
    return best;
  }

  function updateTowers(st, dt) {
    for (const t of st.towers) {
      if (!t.alive) continue;
      if (t.hitFlash > 0) t.hitFlash = Math.max(0, t.hitFlash - dt);
      if (!t.active) continue;
      t.cd -= dt;
      const tgt = towerTarget(st, t);
      t.target = tgt;
      if (!tgt) continue;
      t.aim = Math.atan2(tgt.y - t.y, tgt.x - t.x);
      if (t.cd <= 0) {
        t.cd = t.hs;
        t.shots++;
        const offX = t.cannons === 2 ? (tgt.x < t.x ? -1.4 : 1.4) : 0;
        fireTowerShot(st, t, tgt, offX);
        if (t.cannons === 2) {
          const tgt2 = towerTarget(st, t, tgt);
          if (tgt2) fireTowerShot(st, t, tgt2, tgt2.x < t.x ? -1.4 : 1.4);
        }
      }
    }
  }

  function fireTowerShot(st, t, tgt, offX) {
    spawnProj(st, {
      type: t.kind === 'king' ? 'kingBolt' : 'towerBolt', team: t.team,
      x: t.x + (offX || 0), y: t.y - (t.kind === 'king' ? 1.5 : 1.1),
      target: tgt, speed: t.kind === 'king' ? 13 : 12, dmg: t.dmg, tower: t,
      arc: false,
    });
    sfx(st, t.kind === 'king' ? 'cannon' : 'bow', 0.28, 0.12);
  }

  /* ============================================================
     업데이트: 유닛
  ============================================================ */
  function updateUnits(st, dt) {
    for (const u of st.units) {
      if (u.dead) continue;
      if (u.hitFlash > 0) u.hitFlash = Math.max(0, u.hitFlash - dt);
      if (u.attackT > 0) u.attackT = Math.max(0, u.attackT - dt);
      if (u.beamT > 0) u.beamT = Math.max(0, u.beamT - dt);

      // 넉백 속도
      if (Math.abs(u.vx) > 0.01 || Math.abs(u.vy) > 0.01) {
        const nx = u.x + u.vx * dt, ny = u.y + u.vy * dt;
        if (!(u.fly || u.jump)) {
          // 넉백에도 강 제약
          if (!(ny > C.RIVER_Y - C.RIVER_HALF && ny < C.RIVER_Y + C.RIVER_HALF) || C.BRIDGES.some((b) => Math.abs(nx - b) < C.BRIDGE_W / 2)) {
            u.x = clamp(nx, 0.4, C.W - 0.4); u.y = clamp(ny, 0.4, C.H - 0.4);
          }
        } else {
          u.x = clamp(nx, 0.4, C.W - 0.4); u.y = clamp(ny, 0.4, C.H - 0.4);
        }
        u.vx *= Math.max(0, 1 - dt * 6); u.vy *= Math.max(0, 1 - dt * 6);
      }

      if (u.deploy > 0) { u.deploy -= dt; continue; }
      if (u.isBuilding && u.lifetime) {
        u.age += dt;
        if (u.age >= u.lifetime) {
          u.dead = true; u.hp = 0;
          st.effects.push({ t: 'poof', x: u.x, y: u.y, life: 0.5, max: 0.5, team: u.team, big: true });
          continue;
        }
      }
      if (u.stun > 0) { u.stun -= dt; u.moving = false; continue; }

      u.cd -= dt;
      // ---- 타겟 검증·재선정 ----
      //  · 이전 코드는 타워를 한 번 잡으면 타워가 부서질 때까지 절대 다시 안 찾았다.
      //    (적이 바로 앞에 서 있어도, 방어 건물이 새로 깔려도 그냥 지나침 — 규민 님 제보 버그)
      //  · 매 프레임 유효성과 우선순위를 다시 따져서 코앞의 적 유닛/건물을 100% 공격하게 한다.
      let tgt = u.target;
      if (tgt && (tgt.dead || tgt.alive === false || tgt.hp <= 0)) tgt = null;
      if (tgt && u.isBuilding && tgt.tower) tgt = null; // 방어 건물은 타워를 노리지 않는다
      if (tgt && !tgt.tower && u.unit) {
        // 유닛/방어 건물 타겟이 사거리·시야 밖으로 멀어졌으면 놓는다
        const ed = edgeDist(u, tgt);
        if (u.isBuilding) {
          if (ed > u.sight + 0.6) tgt = null;
        } else if (u.targets === 'buildings' && tgt.isBuilding) {
          // 건물 우선 유닛은 방어 건물을 계속 쫓는다 (거리 제한 없음)
        } else if (ed > u.sight + u.range + 2.6) tgt = null;
        // 공격 종류가 맞지 않는 타겟(예: 공중 유닛인데 지상 전용)은 놓는다
        if (tgt && !canTargetUnit(u, tgt)) tgt = null;
      }
      if (u.unit && u.targets === 'buildings' && tgt && tgt.unit && tgt.isBuilding) {
        // 건물 우선 유닛: 새로 깔린 더 가까운 방어 건물이 있으면 즉시 어그로 전환
        const cur = edgeDist(u, tgt);
        for (const e of st.units) {
          if (e === tgt || e.dead || e.team === u.team || !e.isBuilding) continue;
          if (edgeDist(u, e) < cur - 0.05) { tgt = e; break; }
        }
      }
      if (!tgt || tgt.tower) {
        // 타겟이 없거나 타워를 노리는 중이면: 시야 안의 적 유닛·방어 건물을 우선 잡는다
        // (적 유닛·건물이 없으면 acquire가 하던 타워를 그대로 돌려준다)
        const cand = acquire(st, u);
        if (cand) tgt = cand;
      }
      u.target = tgt;
      if (!tgt) {
        // 방어 건물은 이동하지 않는다
        if (u.isBuilding || !u.speed) { u.moving = false; continue; }
        const k = enemyKing(st, u.team);
        if (k) moveToward(st, u, k.x, k.y, dt);
        continue;
      }
      const tx = tgt.x, ty = tgt.y;
      const tr = (tgt.r || 1.0) * (tgt.tower ? 0.8 : 1);
      const d = dist(tx, ty, u.x, u.y);
      const reach = u.range + u.r + tr;
      // 방어 건물은 사거리 밖이어도 목표 방향으로 포신을 조준해 둔다
      if (u.isBuilding) u.aim = Math.atan2(ty - u.y, tx - u.x);
      if (d <= reach) {
        u.moving = false;
        if (Math.abs(tx - u.x) > 0.05) u.face = tx > u.x ? 1 : -1;
        u.aim = Math.atan2(ty - u.y, tx - u.x);
        if (u.cd <= 0) {
          if (u.firstHitPending) {
            // 공식 첫 공격 딜레이 (First hit speed)
            u.firstHitPending = false;
            u.cd = u.firstHit || 0;
            if (u.cd <= 0) doAttack(st, u, tgt);
          } else doAttack(st, u, tgt);
        }
      } else {
        if (u.isBuilding || !u.speed) { u.moving = false; continue; }
        const wp = waypoint(u, tx, ty);
        moveToward(st, u, wp[0], wp[1], dt, u.stun > 0 ? 0 : 1);
      }
    }
  }

  /* ============================================================
     충돌 분리 (밀어내기)
  ============================================================ */
  function separate(st) {
    const us = st.units;
    const n = us.length;
    for (let i = 0; i < n; i++) {
      const a = us[i];
      if (a.dead || a.deploy > 0) continue;
      for (let j = i + 1; j < n; j++) {
        const b = us[j];
        if (b.dead || b.deploy > 0) continue;
        if (a.fly !== b.fly) continue;
        if (a.isBuilding && b.isBuilding) continue;
        const dx = b.x - a.x, dy = b.y - a.y;
        const rr = (a.r + b.r) * 0.92;
        const d2 = dx * dx + dy * dy;
        if (d2 >= rr * rr || d2 < 1e-6) continue;
        const d = Math.sqrt(d2);
        const ov = rr - d;
        const nx = dx / d, ny = dy / d;
        // 반동량은 '자기 역질량'에 비례해야 한다 (가벼운 유닛이 더 밀려나고, 건물은 고정).
        // 이전 코드는 가중치가 뒤바뀌어 무거운 유닛이 더 밀리고 대포가 적에게 밀려다님.
        const ma = a.isBuilding ? 0 : 1 / a.mass;
        const mb = b.isBuilding ? 0 : 1 / b.mass;
        const tot = (ma + mb) || 1;
        const pa = (ma / tot) * ov * 0.9;
        const pb = (mb / tot) * ov * 0.9;
        if (pa > 0) nudge(st, a, -nx * pa, -ny * pa);
        if (pb > 0) nudge(st, b, nx * pb, ny * pb);
      }
    }
    // 타워와 유닛 분리
    for (const u of us) {
      if (u.dead || u.fly || u.deploy > 0) continue;
      for (const t of st.towers) {
        if (!t.alive) continue;
        const dx = u.x - t.x, dy = u.y - t.y;
        const rr = u.r + t.r * 0.72;
        const d = Math.hypot(dx, dy);
        if (d < rr && d > 1e-4) {
          const push = rr - d;
          nudge(st, u, (dx / d) * push, (dy / d) * push);
        }
      }
    }
  }

  function nudge(st, u, dx, dy) {
    let nx = u.x + dx, ny = u.y + dy;
    if (!u.fly && !u.jump) {
      const R = C.RIVER_Y, BH = C.RIVER_HALF + 0.05;
      if (ny > R - BH && ny < R + BH) {
        let okB = false;
        for (const b of C.BRIDGES) if (Math.abs(nx - b) <= C.BRIDGE_W / 2 - 0.1) okB = true;
        if (!okB) return;
      }
    }
    u.x = clamp(nx, 0.35, C.W - 0.35);
    u.y = clamp(ny, 0.35, C.H - 0.35);
  }

  /* ============================================================
     투사체 / 주문 / 이펙트
  ============================================================ */
  function updateProjs(st, dt) {
    for (const p of st.projs) {
      if (p.done) continue;
      if (p.target && !p.target.dead && p.target.alive !== false && p.target.hp > 0) {
        p.tx = p.target.x; p.ty = p.target.y;
      } else if (p.target) {
        // 타겟 소실 → 마지막 위치로
      }
      const dx = p.tx - p.x, dy = p.ty - p.y;
      const d = Math.hypot(dx, dy);
      const step = p.speed * dt;
      p.life += dt;
      if (d <= step + 0.05 || p.life > 3.5) {
        p.x = p.tx; p.y = p.ty; p.done = true;
        // 임팩트
        if (p.splash > 0) {
          // 스플래시 투사체(베이비 드래곤·마법사): 주 타겟에게도 반드시 피해를 준다.
          // (예전에는 applySplash의 skip으로 주 타겟이 빠져서 단독 표적에게 0 피해였음)
          const tgtU = p.target && !p.target.tower ? p.target : null;
          if (tgtU && !tgtU.dead && tgtU.hp > 0) dealDamage(st, p.team, tgtU, p.dmg, null, p.owner);
          applySplash(st, p.team, p.tx, p.ty, p.splash, p.dmg, tgtU, p.owner);
          if (p.target && p.target.tower) dealDamage(st, p.team, p.target, p.dmg, null, p.owner);
          st.effects.push({ t: 'explosion', x: p.tx, y: p.ty, r: p.splash, life: 0.36, max: 0.36, kind: p.type === 'fire' ? 'fire' : 'blast' });
          if (p.type === 'fire') sfx(st, 'fireball_hit', 0.35, 0.14);
        } else {
          if (p.target && !p.target.dead && p.target.alive !== false && p.target.hp > 0) {
            dealDamage(st, p.team, p.target, p.dmg, p.src, p.owner);
          }
          st.effects.push({ t: 'spark', x: p.tx, y: p.ty, life: 0.18, max: 0.18, team: p.team, kind: p.type });
          if (p.type === 'cannon') {
            // 대포 탄 명중: 불꽃·연기 폭발
            st.effects.push({ t: 'explosion', x: p.tx, y: p.ty, r: 0.8, life: 0.3, max: 0.3, kind: 'blast' });
            sfx(st, 'tower_hit', 0.3, 0.12);
          }
        }
      } else {
        p.x += (dx / d) * step; p.y += (dy / d) * step;
      }
    }
  }

  function updateSpells(st, dt) {
    for (const s of st.spells) {
      if (s.done) continue;
      s.t -= dt;
      if (s.t > 0) continue;
      const waves = s.waves || 1;
      s.wave = (s.wave || 0) + 1;
      const firstWave = s.wave === 1;
      const lastWave = s.wave >= waves;
      if (lastWave) s.done = true;
      else s.t += (s.waveGap || 0.12);
      const dU = s.dmg / waves;                                   // 웨이브당 유닛 피해 (화살 122 × 3)
      const dT = (s.towerDmg != null ? s.towerDmg : s.dmg * (s.towerFactor || 0)) / waves; // 웨이브당 크라운 타워 피해 (25 × 3)
      // 유닛 피해
      for (const e of st.units) {
        if (e.dead || e.team === s.team) continue;
        if (dist(e.x, e.y, s.x, s.y) <= s.radius + e.r * 0.5) {
          if (firstWave && s.knockTiles) {
            if (!e.isBuilding) {
              const dx = e.x - s.x, dy = e.y - s.y, d = Math.hypot(dx, dy) || 1;
              // 속도 감쇠(1/6초) 기준: 변위 ≈ 넉백 타일 수
              e.vx += (dx / d) * s.knockTiles * 6; e.vy += (dy / d) * s.knockTiles * 6;
            }
          }
          if (firstWave && s.stun) {
            e.stun = Math.max(e.stun, s.stun);
            // 기절하면 인페르노 램프가 초기화된다 (공식: 감전 마법으로 빔 리셋)
            if (e.card && e.card.stages) { e.rampT = 0; e.rampTarget = null; }
          }
          dealDamage(st, s.team, e, dU, null, s.owner);
        }
      }
      // 타워 피해 (공식 크라운 타워 피해값 직접 적용)
      for (const t of st.towers) {
        if (!t.alive || t.team === s.team) continue;
        if (dist(t.x, t.y, s.x, s.y) <= s.radius + t.r * 0.6) {
          damageTower(st, t, dT, s.team, s.owner);
        }
      }
      // 연출
      const kind = s.cardId === 'fireball' ? 'fire' : s.cardId === 'rocket' ? 'rocket' : s.cardId === 'zap' ? 'zap' : 'arrows';
      const life = kind === 'rocket' ? 0.7 : waves > 1 ? 0.24 : 0.45;
      st.effects.push({ t: 'explosion', x: s.x, y: s.y, r: s.radius, life, max: life, kind });
      if (firstWave) sfx(st, s.cardId === 'fireball' ? 'fireball_hit' : s.cardId === 'rocket' ? 'rocket_hit' : s.cardId === 'zap' ? 'zap' : 'arrows_rain', 0.8, 0.05);
    }
  }

  function updateFx(st, dt) {
    for (const e of st.effects) {
      e.life -= dt;
      if (e.t === 'dmg') e.y += (e.vy || -1) * dt;
    }
    st.effects = st.effects.filter((e) => e.life > 0);
  }

  /* ============================================================
     페이즈 / 승패
  ============================================================ */
  function endGame(st, winner, reason) {
    if (st.phase === 'ended') return;
    st.phase = 'ended';
    st.winner = winner;
    st.endReason = reason;
    st.endedAt = st.time;
    if (winner === 0 || winner === 1) {
      // 파괴된 타워 수로 크라운 확정(킹 타워 승리는 이미 3)
      st.events.push({ t: 'end', winner, reason });
    }
  }

  function towerHpScore(st, team) {
    let total = 0, min = 1e9;
    for (const t of st.towers) {
      if (t.team !== team) continue;
      if (t.alive) { total += t.hp; min = Math.min(min, t.hp); }
      else min = 0;
    }
    return { total, min };
  }

  E.left = function (st) {
    const limit = st.phase === 'overtime' ? C.REGULAR + C.OVERTIME : C.REGULAR;
    return Math.max(0, limit - st.time);
  };

  /* ============================================================
     메인 스텝
  ============================================================ */
  E.step = function (st, dt) {
    if (dt > 0.08) dt = 0.08;
    if (st.phase === 'ended') {
      updateFx(st, dt);
      return;
    }
    st.time += dt;
    const left = E.left(st);

    if (st.phase === 'regular') {
      if (!st.oneMinAlerted && left <= 60.5) {
        st.oneMinAlerted = true;
        st.events.push({ t: 'oneMinute' });
      }
      if (!st.doubleElixir && left <= 60) {
        st.doubleElixir = true;
        st.events.push({ t: 'doubleElixir' });
      }
      if (left <= 0) {
        if (st.crowns[0] !== st.crowns[1]) {
          endGame(st, st.crowns[0] > st.crowns[1] ? 0 : 1, 'time');
          updateFx(st, dt);
          return;
        }
        st.phase = 'overtime';
        st.doubleElixir = true;
        st.events.push({ t: 'overtime' });
      }
    } else if (st.phase === 'overtime') {
      if (!st.tripleElixir && left <= 60) {
        st.tripleElixir = true;
        st.events.push({ t: 'tripleElixir' });
      }
      if (left <= 0) {
        const a = towerHpScore(st, 0), b = towerHpScore(st, 1);
        if (a.total !== b.total) endGame(st, a.total > b.total ? 0 : 1, 'tiebreak');
        else if (a.min !== b.min) endGame(st, a.min > b.min ? 0 : 1, 'tiebreak');
        else { st.phase = 'ended'; st.winner = -1; st.endReason = 'draw'; st.endedAt = st.time; st.events.push({ t: 'end', winner: -1, reason: 'draw' }); }
        updateFx(st, dt);
        return;
      }
    }

    // 엘릭서 배수: 정규 0~2분 x1 · 2~3분 x2 / 연장 3~4분 x2 · 4~5분 x3 (2v2는 더 느린 간격)
    st.elixirMult = st.phase === 'overtime' ? (st.time >= C.REGULAR + 60 ? 3 : 2) : (st.time >= C.REGULAR - 60 ? 2 : 1);
    st.doubleElixir = st.elixirMult >= 2;
    const period = RY.elixirPeriod ? RY.elixirPeriod(st.mode, st.elixirMult) : (st.elixirMult === 3 ? C.ELIXIR_TRIPLE : st.elixirMult === 2 ? C.ELIXIR_DOUBLE : C.ELIXIR_BASE);
    for (const p of st.players) {
      p.elixir = Math.min(C.ELIXIR_MAX, p.elixir + dt / period);
      if (p.emoteT > 0) { p.emoteT -= dt; if (p.emoteT <= 0) p.emote = null; }
      if (p.aiLock > 0) p.aiLock -= dt;
    }

    // 예약 배치 (파트너/적 예고)
    if (st.pending.length) {
      const keep = [];
      for (const pd of st.pending) {
        pd.t -= dt;
        if (pd.t <= 0) {
          const p = st.players[pd.playerId];
          if (p) {
            p.pendingPlay = false;
            const res = E.deploy(st, pd.playerId, pd.handIdx, pd.x, pd.y);
            if (!res.ok) {
              // 실패하면(엘릭서 변동 등) 조용히 취소
            }
          }
        } else keep.push(pd);
      }
      st.pending = keep;
    }
    // 고스트(파트너 예고) 목록 구성
    st.ghosts = st.pending.filter((pd) => pd.ghost).map((pd) => ({
      playerId: pd.playerId, team: st.players[pd.playerId] ? st.players[pd.playerId].team : 0,
      cardId: pd.cardId, x: pd.x, y: pd.y, t: pd.t, total: pd.total,
    }));

    // AI
    if (RY.AI) for (const p of st.players) if (p.isAI) RY.AI.think(st, p, dt);

    updateTowers(st, dt);
    updateUnits(st, dt);
    separate(st);
    updateProjs(st, dt);
    updateSpells(st, dt);
    updateFx(st, dt);

    // 정리
    if (st.units.some((u) => u.dead)) st.units = st.units.filter((u) => !u.dead);
    if (st.projs.some((p) => p.done)) st.projs = st.projs.filter((p) => !p.done);
    if (st.spells.some((s) => s.done)) st.spells = st.spells.filter((s) => !s.done);
    for (const u of st.units) if (u.target && u.target.dead) u.target = null;
  };

  E.emote = function (st, playerId, idx) {
    const p = st.players[playerId];
    if (!p) return;
    p.emote = idx;
    p.emoteT = 2.2;
    st.events.push({ t: 'emote', playerId, idx });
  };

  E.drainEvents = function (st) {
    const ev = st.events;
    st.events = [];
    return ev;
  };

  /* ============================================================
     멀티 스냅샷 (호스트 → 게스트)
  ============================================================ */
  E.snapshot = function (st) {
    return {
      tm: r2(st.time), ph: st.phase, cr: st.crowns.slice(), em: st.elixirMult || 1, db: st.doubleElixir ? 1 : 0, tp: st.tripleElixir ? 1 : 0,
      wi: st.winner, er: st.endReason,
      tw: st.towers.map((t) => [Math.round(t.hp), t.alive ? 1 : 0, t.active ? 1 : 0, r2(t.hitFlash), r2(t.aim || 0)]),
      un: st.units.map((u) => [u.id, u.cardId, u.team, u.owner, r2(u.x), r2(u.y), Math.round(u.hp), u.deploy > 0 ? r2(u.deploy) : 0, u.hitFlash > 0 ? 1 : 0, u.face, u.attackT > 0 ? 1 : 0, u.rampT || 0, r2(u.aim || 0), u.beamT > 0 ? 1 : 0]),
      pr: st.projs.map((p) => [p.id, p.type, p.team, r2(p.x), r2(p.y), r2(p.tx), r2(p.ty)]),
      sp: st.spells.map((s) => [s.cardId, s.team, r2(s.x), r2(s.y), r2(s.t), r2(s.total)]),
      gh: st.ghosts.map((g) => [g.playerId, g.team, g.cardId, r2(g.x), r2(g.y), r2(g.t), r2(g.total)]),
      pl: st.players.map((p) => [r2(p.elixir), p.hand.slice(), p.queue.slice(), p.emote, r2(p.emoteT)]),
      ev: st.events,
    };
  };

  // 게스트: 스냅샷을 로컬 상태에 반영
  E.applySnapshot = function (st, s) {
    st.time = s.tm; st.phase = s.ph; st.crowns = s.cr;
    st.elixirMult = s.em || (s.db ? 2 : 1);
    st.doubleElixir = !!s.db || st.elixirMult === 2;
    st.tripleElixir = !!s.tp || st.elixirMult === 3;
    st.winner = s.wi; st.endReason = s.er;
    st.towers.forEach((t, i) => {
      const v = s.tw[i]; if (!v) return;
      t.hp = v[0]; t.alive = !!v[1]; t.active = !!v[2]; t.hitFlash = v[3]; t.aim = v[4];
    });
    // 유닛: id 매칭 유지 + 부드러운 보간
    const old = {};
    for (const u of st.units) old[u.id] = u;
    const list = [];
    for (const a of s.un) {
      const [id, cardId, team, owner, x, y, hp, dep, hf, face, atk, ramp, aim, beam] = a;
      const card = RY.CARDS[cardId];
      let u = old[id];
      if (!u) {
        u = {
          id, unit: true, cardId, card, team, owner, x, y, r: card.r, mass: card.mass,
          fly: !!card.fly, jump: !!card.jumpRiver, isBuilding: card.kind === 'building',
          maxHp: card.hp, range: card.range || 0.8, splash: card.splash || 0,
          walkT: 0, moving: false, attackT: 0, stun: 0, vx: 0, vy: 0, born: st.time, hop: 0,
          rampT: ramp || 0, visible: true, aim: 0,
        };
        st.effects.push({ t: 'ring', x, y, r: Math.max(0.5, card.r + 0.35), life: 0.35, max: 0.35, team });
      }
      u.tx = x; u.ty = y;
      if (Math.hypot(x - u.x, y - u.y) > 3.5) { u.x = x; u.y = y; } // 순간이동 보정
      u.hp = hp; u.maxHp = card.hp; u.deploy = dep; u.hitFlash = hf ? 0.16 : 0;
      u.face = face; u.attackT = atk ? 0.25 : 0; u.rampT = ramp || 0;
      u.aim = aim != null ? aim : (team === 0 ? -Math.PI / 2 : Math.PI / 2);
      u.beamT = beam ? 0.12 : 0;
      u.moving = Math.hypot(x - u.x, y - u.y) > 0.03;
      list.push(u);
    }
    // 사라진 유닛 → 연기
    for (const u of st.units) if (!s.un.some((a) => a[0] === u.id)) {
      st.effects.push({ t: 'poof', x: u.x, y: u.y, life: 0.4, max: 0.4, team: u.team, big: u.isBuilding || u.maxHp > 900, fly: u.fly });
    }
    st.units = list;
    // 투사체
    st.projs = s.pr.map((a) => ({ id: a[0], proj: true, type: a[1], team: a[2], x: a[3], y: a[4], tx: a[5], ty: a[6], prevX: a[3], prevY: a[4] }));
    // 주문
    st.spells = s.sp.map((a) => ({ cardId: a[0], team: a[1], x: a[2], y: a[3], t: a[4], total: a[5], radius: RY.CARDS[a[0]].radius }));
    st.ghosts = s.gh.map((a) => ({ playerId: a[0], team: a[1], cardId: a[2], x: a[3], y: a[4], t: a[5], total: a[6] }));
    st.netGhosts = st.ghosts;
    // 플레이어 정보
    s.pl.forEach((a, i) => {
      const p = st.players[i]; if (!p) return;
      p.elixir = a[0]; p.hand = a[1]; p.queue = a[2]; p.emote = a[3]; p.emoteT = a[4];
    });
    if (s.ev && s.ev.length) st.events.push.apply(st.events, s.ev);
  };

  // 게스트용 보간 업데이트(렌더 전용)
  E.interpolate = function (st, dt) {
    for (const u of st.units) {
      if (u.tx == null) continue;
      const dx = u.tx - u.x, dy = u.ty - u.y;
      const d = Math.hypot(dx, dy);
      if (d > 0.001) {
        const k = Math.min(1, dt * 12);
        const ox = u.x, oy = u.y;
        u.x += dx * k; u.y += dy * k;
        if (Math.abs(u.x - ox) > 0.0005 || Math.abs(u.y - oy) > 0.0005) {
          u.walkT += dt * 9; u.moving = true;
          if (Math.abs(dx) > 0.05) u.face = dx > 0 ? 1 : -1;
        }
      } else u.moving = false;
      if (u.hitFlash > 0) u.hitFlash = Math.max(0, u.hitFlash - dt);
      if (u.attackT > 0) u.attackT = Math.max(0, u.attackT - dt);
    }
    for (const p of st.projs) {
      const dx = p.tx - p.x, dy = p.ty - p.y, d = Math.hypot(dx, dy) || 1;
      const step = 16 * dt;
      if (d <= step) { p.done = true; } else { p.x += dx / d * step; p.y += dy / d * step; }
    }
    st.projs = st.projs.filter((p) => !p.done);
    for (const s of st.spells) s.t -= dt;
    st.spells = st.spells.filter((s) => s.t > -0.45);
    updateFx(st, dt);
    for (const t of st.towers) if (t.hitFlash > 0) t.hitFlash = Math.max(0, t.hitFlash - dt);
    for (const p of st.players) if (p.emoteT > 0) p.emoteT -= dt;
  };
})();
