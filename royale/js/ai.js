/* 크라운 로얄 : 아레나 — AI 상대 / 2v2 협동 파트너
   - 엘릭서가 차는 대로 적극 수비(상성 카운터) · 아군 탱커 뒤 원거리 지원 · 빈 라인 푸시 · 주문 활용
   - 2v2 파트너는 같은 팀 사람에게 배치 예고(고스트)와 짧은 사인 말풍선(mateCall)을 보냄 */
(function () {
  const RY = (window.RY = window.RY || {});
  const C = RY.C;
  const AI = (RY.AI = {});
  const clamp = (v, a, b) => (v < a ? a : v > b ? b : v);

  const CALLS = {
    push: [['밀어보자!', '🔥'], ['이쪽으로 간다!', '⚔️'], ['함께 밀자!', '👍']],
    support: [['지원 갈게!', '🏹'], ['뒤에서 쏠게!', '🎯'], ['내가 엄호해!', '🛡️']],
    def: [['막을게!', '🛡️'], ['이쪽은 내가!', '💪'], ['들어간다!', '⚔️']],
    spell: [['주문 간다!', '✨'], ['맞혀볼게!', '🔥']],
    crown: [['좋아! 하나 가자!', '👑'], ['이 기세다!', '🎉']],
    cheer: [['잘하고 있어!', '👍'], ['집중하자!', '😤'], ['할 수 있어!', '🔥']],
  };

  function hasHumanMate(st, p) {
    return st.players.some((q) => q.team === p.team && q.id !== p.id && q.human);
  }

  // 같은 팀 사람에게만 보이는 짧은 사인/감정표현 (쿨다운 있음)
  function mateSay(st, p, kind, force) {
    if (!p || p.human) return;
    if (!hasHumanMate(st, p)) return;
    if (!force && st.time - (p.sayT == null ? -99 : p.sayT) < 5.0) return;
    const arr = CALLS[kind] || CALLS.cheer;
    const pick = arr[Math.floor(RY.Engine.rand(st) * arr.length) % arr.length];
    p.sayT = st.time;
    st.events.push({ t: 'mateCall', playerId: p.id, text: pick[0], emoji: pick[1], kind });
  }
  AI.mateSay = mateSay;

  function ensureValid(st, p, card, x, y) {
    if (card.kind === 'spell') return [clamp(x, 0.6, C.W - 0.6), clamp(y, 0.6, C.H - 0.6)];
    x = clamp(x, 1.1, C.W - 1.1);
    const ownY = p.team === 0 ? Math.max(y, 17.6) : Math.min(y, 14.4);
    const cands = [[x, y], [x, ownY], [clamp(x, 2.2, 7.2), ownY], [clamp(x, 10.8, 15.8), ownY], [4.5, ownY], [13.5, ownY], [9, ownY]];
    for (const c of cands) {
      if (RY.Engine.validPos(st, p, card, c[0], c[1])) return [c[0], c[1]];
    }
    return null;
  }

  function play(st, p, handIdx, x, y, announce) {
    const card = RY.CARDS[p.hand[handIdx]];
    if (!card) return false;
    const pos = ensureValid(st, p, card, x, y);
    if (!pos) return false;
    if (p.elixir < card.cost - 0.05) return false;
    p.aiLock = 0.35 + RY.Engine.rand(st) * 0.4;
    p.aiT = 0.2 + RY.Engine.rand(st) * 0.16;
    if (announce) {
      // 배치 예고(고스트) 후 실제 배치 — 파트너가 어디에 무엇을 놓는지 미리 보여 줌
      RY.Engine.schedule(st, p, handIdx, pos[0], pos[1], 1.0, true);
    } else {
      RY.Engine.deploy(st, p.id, handIdx, pos[0], pos[1]);
      p.aiT = 0.4 + RY.Engine.rand(st) * 0.3;
    }
    return true;
  }

  function spellSpot(st, p, card, foes, allowTower) {
    const enemy = 1 - p.team;
    let best = null, bs = 0;
    const cand = [];
    for (const u of foes) if (u.deploy <= 0) cand.push([u.x, u.y]);
    if (allowTower) for (const t of st.towers) if (t.team === enemy && t.alive) cand.push([t.x, t.y]);
    for (const c of cand) {
      let val = 0, cnt = 0;
      for (const e of foes) {
        if (e.deploy > 0) continue;
        if (Math.hypot(e.x - c[0], e.y - c[1]) <= card.radius + e.r * 0.4) {
          cnt++;
          // Lv.11 체력 분포 기준: 탱커(≥1100) · 중체력(≥600) · 일반(≥250) · 물량(<250)
          val += e.maxHp >= 1100 ? 2.4 : e.maxHp >= 600 ? 1.5 : e.maxHp >= 250 ? 1.05 : 0.75;
          if (e.maxHp < 250 && (card.id === 'arrows' || card.id === 'zap' || card.id === 'fireball')) val += 0.15;
        }
      }
      for (const t of st.towers) {
        if (t.team !== enemy || !t.alive) continue;
        if (Math.hypot(t.x - c[0], t.y - c[1]) <= card.radius + 0.4) val += (card.towerFactor || 0) * 4.6;
      }
      if (val > bs) { bs = val; best = { x: c[0], y: c[1], val, cnt }; }
    }
    return best ? Object.assign(best, { score: bs }) : null;
  }

  AI.think = function (st, p, dt) {
    // 팀 크라운이 늘면 파트너가 바로 반응(사인)
    const crownsNow = st.crowns[p.team] || 0;
    if (p.lastCrowns == null) p.lastCrowns = crownsNow;
    if (crownsNow > p.lastCrowns) { p.lastCrowns = crownsNow; mateSay(st, p, 'crown', true); }

    // 가끔(16초 안팎) 파트너가 응원 사인
    if (p.nextCheerT == null) p.nextCheerT = 12 + RY.Engine.rand(st) * 8;
    if (st.time > p.nextCheerT) {
      p.nextCheerT = st.time + 17 + RY.Engine.rand(st) * 12;
      if (st.phase !== 'ended') mateSay(st, p, 'cheer');
    }

    if (p.pendingPlay || p.aiLock > 0) return;
    p.aiT -= dt;
    if (p.aiT > 0) return;
    p.aiT = 0.18 + RY.Engine.rand(st) * 0.14;

    const enemy = 1 - p.team;
    const team0 = p.team === 0;
    const foes = st.units.filter((u) => !u.dead && u.team === enemy);
    const teamUnits = st.units.filter((u) => !u.dead && u.team === p.team && u.deploy <= 0);
    const hand = p.hand.map((id, i) => ({ id, card: RY.CARDS[id], i })).filter((h) => h.card && h.card.cost <= p.elixir + 0.02);
    if (!hand.length) return;

    const hasMate = hasHumanMate(st, p);
    const announce = hasMate; // 배치 예고는 같은 팀 사람이 있을 때만

    /* ---------- 1) 위협 평가 ---------- */
    const threats = foes.filter((u) => (team0 ? u.y >= 12.8 : u.y <= 19.2));
    let urgent = null, urgentD = 1e9;
    for (const u of threats) {
      if (u.deploy > 0) continue;
      let nd = 1e9;
      for (const t of st.towers) {
        if (t.team !== p.team || !t.alive) continue;
        const d = Math.hypot(t.x - u.x, t.y - u.y) - t.r - u.r;
        if (d < nd) nd = d;
      }
      if (nd < urgentD) { urgentD = nd; urgent = u; }
    }
    let threatHp = 0, airCount = 0, swarmCount = 0, tank = null, bTargeters = 0;
    for (const u of threats) {
      threatHp += u.hp;
      if (u.fly) airCount++;
      if (u.maxHp <= 240) swarmCount++;
      if (u.maxHp >= 1100) tank = u;
      if (u.targets === 'buildings') bTargeters++;
    }
    const needDefense = urgent && urgentD < 9.5 && threatHp > 0;

    if (needDefense) {
      // 주문으로 정리
      let bestSpell = null, bestSpellScore = 0;
      for (const h of hand) {
        if (h.card.kind !== 'spell') continue;
        const sp = spellSpot(st, p, h.card, threats, false);
        if (!sp) continue;
        const need = h.card.id === 'zap' ? 1.7 : h.card.id === 'arrows' ? 1.7 : 2.9;
        const sc = sp.val / Math.max(1, h.card.cost * 0.75);
        if (sp.val >= need && sc > bestSpellScore) { bestSpellScore = sc; bestSpell = { h, sp }; }
      }
      // 유닛/건물 방어 카드 점수
      let best = null, bestScore = 0;
      for (const h of hand) {
        const c = h.card;
        if (c.kind === 'spell') continue;
        if (c.targets === 'buildings') continue;
        if (c.kind === 'building' && bTargeters === 0 && threatHp < 900) continue;
        let score = (c.hp / 330 + (c.dmg / c.hs) / 95);
        if (c.count) score += Math.min(c.count, 6) * 0.35;
        if (c.targets === 'ground' && airCount > 0 && airCount === threats.length) score = 0;
        if (c.targets === 'ground' && airCount > 0) score *= 0.5;
        if (c.splash && swarmCount >= 3) score *= 1.7;
        if (c.splash && swarmCount >= 5) score *= 1.4;
        if (c.id === 'skarmy' && tank) score *= 1.5;
        if (tank && (c.dmg / c.hs) >= 150) score *= 1.7;
        if (tank && c.id === 'minipekka') score *= 1.5;
        if (c.kind === 'building') score *= (bTargeters > 0 ? 1.9 : 1.0);
        const worth = threatHp / 280;
        if (c.cost > worth + 1.9) score *= 0.4;
        if (c.cost > worth + 3.2) score *= 0.25;
        const defenders = teamUnits.filter((u) => Math.hypot(u.x - urgent.x, u.y - urgent.y) < 3.2).length;
        if (defenders >= 2 && c.cost >= 4) score *= 0.35;
        if (score > bestScore) { bestScore = score; best = h; }
      }

      if (bestSpell && (!best || bestSpellScore * 1.1 > bestScore / 2.2)) {
        if (play(st, p, bestSpell.h.i, bestSpell.sp.x, bestSpell.sp.y, announce)) mateSay(st, p, 'spell');
        return;
      }
      if (best && bestScore > 0.55) {
        const c = best.card;
        const tx = urgent.x, ty = urgent.y;
        let px, py;
        if (c.kind === 'building') {
          const lane = tx < 9 ? 0 : 1;
          px = lane === 0 ? 6.6 : 11.4;
          py = team0 ? 20.6 : 11.4;
        } else if ((c.range || 0) > 1.5) {
          px = tx;
          py = team0 ? 20.4 : 11.6;
        } else {
          px = tx;
          py = ty + (team0 ? 1.2 : -1.2);
        }
        if (play(st, p, best.i, px, py, announce)) mateSay(st, p, 'def');
        return;
      }
      // 수비할 카드가 없으면 엘릭서가 넘치기 직전에만 다른 카드로 넘어감
      if (p.elixir < 9.0) return;
    }

    /* ---------- 2) 공격 로직 ---------- */
    const laneScore = (lane) => {
      let s = 0;
      const myT = st.towers.filter((t) => t.team === p.team && t.kind === 'princess' && (t.x < 9 ? 0 : 1) === lane);
      const enT = st.towers.filter((t) => t.team === enemy && t.kind === 'princess' && (t.x < 9 ? 0 : 1) === lane);
      if (!myT.some((t) => t.alive) && myT.length) s -= 1.6; // 우리 타워가 밀린 라인은 피하고 반대 라인으로
      const enAlive = enT.filter((t) => t.alive);
      if (enT.length && enAlive.length === 0) s += 0.5;
      for (const t of enAlive) s += (1 - t.hp / t.maxHp) * 1.3;
      return s + (RY.Engine.rand(st) - 0.5) * 0.15;
    };
    let lane = laneScore(0) >= laneScore(1) ? 0 : 1;
    let laneX = lane === 0 ? C.BRIDGES[0] : C.BRIDGES[1];
    let laneMidX = lane === 0 ? 5.2 : 12.8;
    const frontY = team0 ? 17.9 : 14.1;
    const midY = team0 ? 22.2 : 9.8;
    const backY = team0 ? 25.4 : 6.6;
    const supY = team0 ? 21.0 : 11.0;

    // 진행 중인 아군 푸시 (아군 전체: 2v2에선 파트너/사람 포함)
    const pushing = teamUnits.filter((u) => (team0 ? u.y < 17.2 : u.y > 14.8) && !u.isBuilding);
    if (pushing.length) {
      const px = pushing.reduce((a, u) => a + u.x, 0) / pushing.length;
      lane = px < 9 ? 0 : 1;
      laneX = lane === 0 ? C.BRIDGES[0] : C.BRIDGES[1];
      laneMidX = lane === 0 ? 5.2 : 12.8;
      const pusher = pushing.reduce((a, u) => (u.y < a.y ? (team0 ? u : a) : (team0 ? a : u)), pushing[0]);
      // 1) 지원 카드(원거리/광역)로 뒤에서 엄호
      const sup = hand.find((h) => h.card.kind === 'troop' && (h.card.range || 0) > 1.5 && h.card.targets !== 'buildings');
      if (sup && p.elixir >= sup.card.cost) {
        const sx = clamp(pusher.x + (team0 ? 0.5 : -0.5), 2, 16), sy = pusher.y + (team0 ? 3.0 : -3.0);
        const hasSup = pushing.some((u) => u.owner === p.id && (u.card.range || 0) > 1.5);
        if (!hasSup && play(st, p, sup.i, sx, sy, announce)) { mateSay(st, p, 'support'); return; }
      }
      // 2) 탱커/근접 보강
      const tankCard = hand.find((h) => h.card.targets === 'buildings' && h.card.kind === 'troop')
        || hand.filter((h) => h.card.kind === 'troop' && h.card.targets !== 'buildings' && h.card.hp >= 600 && (h.card.range || 0) < 2).sort((a, b) => b.card.hp - a.card.hp)[0];
      if (tankCard && p.elixir >= tankCard.card.cost + 0.3) {
        if (play(st, p, tankCard.i, laneX, tankCard.card.targets === 'buildings' ? frontY : frontY + (team0 ? 0.6 : -0.6), announce)) { mateSay(st, p, 'support'); return; }
      }
      // 3) 주문으로 적 수비 지원 정리
      const spCard = hand.find((h) => h.card.kind === 'spell' && h.card.id !== 'rocket');
      if (spCard && p.elixir >= spCard.card.cost) {
        const sp = spellSpot(st, p, spCard.card, foes.filter((u) => u.y < 19 && u.y > 1), false);
        if (sp && sp.val >= 1.9 && play(st, p, spCard.i, sp.x, sp.y, announce)) { mateSay(st, p, 'spell'); return; }
      }
      return;
    }

    // 푸시 시작
    const win = hand.find((h) => h.card.targets === 'buildings' && h.card.kind === 'troop');
    const elix = p.elixir;
    if (win) {
      const need = win.card.cost + (win.id === 'hog' ? 0.9 : 1.8);
      if (elix >= need || elix >= 8.4) {
        const x = win.id === 'hog' ? laneX : laneMidX;
        const y = win.id === 'hog' ? frontY : backY;
        if (play(st, p, win.i, x, y, announce)) { mateSay(st, p, 'push'); return; }
      }
      if (elix < 8.2) return; // 승리 조건을 아낀 채 대기
    }

    // 승리 조건 카드가 없을 때: 주력 병력으로 직접 밀기 (탱커는 뒤에서, 원거리는 뒤에서 엄호)
    const brutes = hand.filter((h) => h.card.kind === 'troop').sort((a, b) => (b.card.hp * (b.card.count || 1)) - (a.card.hp * (a.card.count || 1)));
    const brute = brutes[0];
    if (brute) {
      const isMelee = (brute.card.range || 0) < 1.6;
      const need = brute.card.cost + (isMelee ? 1.4 : 0.6);
      if (elix >= need || elix >= 8.4) {
        if (play(st, p, brute.i, isMelee ? laneMidX : laneX, isMelee ? midY : supY, announce)) { mateSay(st, p, 'push'); return; }
      }
    }

    // 주문 활용: 적 밀집이나 타워 견제
    const spCard = hand.find((h) => h.card.kind === 'spell' && h.card.cost <= elix);
    if (spCard) {
      const sp = spellSpot(st, p, spCard.card, foes.filter((u) => u.y < 21 && u.y > 0), true);
      if (sp && sp.val >= 1.7) {
        if (play(st, p, spCard.i, sp.x, sp.y, announce)) { mateSay(st, p, 'spell'); return; }
      }
    }
    // 방어 건물 설치
    const bld = hand.find((h) => h.card.kind === 'building');
    if (bld && elix >= bld.card.cost + 1.5) {
      if (play(st, p, bld.i, lane === 0 ? 6.6 : 11.4, team0 ? 20.6 : 11.4, announce)) return;
    }

    // 엘릭서 넘침 방지: 7.5 이상이면 싼 카드로 사이클
    if (elix >= 7.5) {
      const sorted = hand.filter((h) => h.card.id !== 'rocket' && h.card.kind !== 'spell').sort((a, b) => a.card.cost - b.card.cost);
      const pick = sorted[0] || hand[0];
      if (pick) {
        if (pick.card.kind === 'spell') {
          const sp = spellSpot(st, p, pick.card, foes, true);
          if (sp && sp.val >= 1.4) play(st, p, pick.i, sp.x, sp.y, announce);
          else play(st, p, pick.i, laneX, team0 ? 8.4 : 23.6, announce);
        } else if (pick.card.kind === 'building') {
          play(st, p, pick.i, lane === 0 ? 6.6 : 11.4, team0 ? 20.6 : 11.4, announce);
        } else {
          play(st, p, pick.i, laneMidX, team0 ? 21.6 : 10.4, announce);
        }
      }
    }
  };
})();
