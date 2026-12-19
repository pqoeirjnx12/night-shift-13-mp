/* 크라운 로얄 : 아레나 — AI 상대 / 2v2 협동 파트너 (수비 대응 · 조합 푸시 · 라인 선택) */
(function () {
  const RY = (window.RY = window.RY || {});
  const C = RY.C;
  const AI = (RY.AI = {});
  const clamp = (v, a, b) => (v < a ? a : v > b ? b : v);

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
    p.aiLock = 0.45 + RY.Engine.rand(st) * 0.5;
    p.aiT = 0.25 + RY.Engine.rand(st) * 0.2;
    if (announce) {
      RY.Engine.schedule(st, p, handIdx, pos[0], pos[1], 1.0, true);
    } else {
      RY.Engine.deploy(st, p.id, handIdx, pos[0], pos[1]);
      p.aiT = 0.5 + RY.Engine.rand(st) * 0.4;
    }
    return true;
  }

  function spellSpot(st, p, card, foes, allowTower) {
    // 가장 가치 있는 적 밀집 지점 탐색
    const enemy = 1 - p.team;
    let best = null, bs = 0;
    const cand = [];
    for (const u of foes) if (u.deploy <= 0) cand.push([u.x, u.y]);
    if (allowTower) for (const t of st.towers) if (t.team === enemy && t.alive) cand.push([t.x, t.y]);
    for (const c of cand) {
      let val = 0, cnt = 0, hpSum = 0;
      for (const e of foes) {
        if (e.deploy > 0) continue;
        if (Math.hypot(e.x - c[0], e.y - c[1]) <= card.radius + e.r * 0.4) {
          cnt++; hpSum += e.hp;
          val += e.maxHp > 600 ? 2.4 : e.maxHp > 250 ? 1.5 : e.maxHp < 120 ? 0.75 : 1.05;
          if (e.maxHp < 120 && (card.id === 'arrows' || card.id === 'zap' || card.id === 'fireball')) val += 0.15;
        }
      }
      for (const t of st.towers) {
        if (t.team !== enemy || !t.alive) continue;
        if (Math.hypot(t.x - c[0], t.y - c[1]) <= card.radius + 0.4) val += card.towerFactor * 2.2;
      }
      if (val > bs) { bs = val; best = { x: c[0], y: c[1], val, cnt, hpSum }; }
    }
    return best ? Object.assign(best, { score: bs }) : null;
  }

  AI.think = function (st, p, dt) {
    if (p.pendingPlay || p.aiLock > 0) return;
    p.aiT -= dt;
    if (p.aiT > 0) return;
    p.aiT = 0.22 + RY.Engine.rand(st) * 0.16;

    const enemy = 1 - p.team;
    const team0 = p.team === 0;
    const foes = st.units.filter((u) => !u.dead && u.team === enemy);
    const teamUnits = st.units.filter((u) => !u.dead && u.team === p.team && u.deploy <= 0);
    const hand = p.hand.map((id, i) => ({ id, card: RY.CARDS[id], i })).filter((h) => h.card && h.card.cost <= p.elixir + 0.02);

    // 같은 팀에 사람이 있으면 그를 위한 예고(고스트) 표시
    const hasHumanMate = st.players.some((q) => q.team === p.team && q.human);
    const announce = hasHumanMate && !p.human;

    if (!hand.length) return;

    /* ---------- 1) 위협 평가 ---------- */
    const threats = foes.filter((u) => (team0 ? u.y >= 13.6 : u.y <= 18.4));
    let urgent = null; // 가장 급한 위협
    let urgentD = 1e9;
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
      if (u.maxHp <= 140) swarmCount++;
      if (u.maxHp >= 700) tank = u;
      if (u.targets === 'buildings') bTargeters++;
    }

    // 방어가 필요한가?
    const needDefense = urgent && urgentD < 8.0 && threatHp > 0;

    if (needDefense) {
      // 주문으로 정리 가능한가?
      let bestSpell = null, bestSpellScore = 0;
      for (const h of hand) {
        if (h.card.kind !== 'spell') continue;
        const sp = spellSpot(st, p, h.card, threats, false);
        if (!sp) continue;
        let need = h.card.id === 'zap' ? 2.0 : h.card.id === 'arrows' ? 1.9 + 0.35 : 3.2;
        // 마법사/물량 등 밀집 위협에 대비
        let sc = sp.val / Math.max(1, h.card.cost * 0.75);
        if (sp.val >= need && sc > bestSpellScore) { bestSpellScore = sc; bestSpell = { h, sp }; }
      }

      // 유닛/건물 방어 카드 점수
      let best = null, bestScore = 0;
      for (const h of hand) {
        const c = h.card;
        if (c.kind === 'spell') continue;
        if (c.targets === 'buildings') continue; // 자이언트/호그는 수비용 아님
        if (c.kind === 'building' && bTargeters === 0 && threatHp < 600) continue;
        let score = (c.hp / 130 + (c.dmg / c.hs) / 38);
        if (c.count) score += c.count * 0.35;
        if (c.targets === 'ground' && airCount > 0 && airCount === threats.length) score = 0; // 공중 위협에 지상 전용 불가
        if (c.targets === 'ground' && airCount > 0) score *= 0.5;
        if (c.splash && swarmCount >= 3) score *= 1.7;
        if (c.splash && swarmCount >= 5) score *= 1.4;
        if (tank && (c.dmg / c.hs) >= 150) score *= 1.7;
        if (tank && c.id === 'minipekka') score *= 1.5;
        if (c.kind === 'building') score *= (bTargeters > 0 ? 1.9 : 1.0);
        // 과소비 방지: 위협이 작은데 비싼 카드를 쓰지 않음
        const worth = threatHp / 110;
        if (c.cost > worth + 1.6) score *= 0.35;
        if (c.cost > worth + 3) score *= 0.2;
        // 이미 충분한 수비 유닛이 근처에 있으면 추가 투입 자제
        const defenders = teamUnits.filter((u) => Math.hypot(u.x - urgent.x, u.y - urgent.y) < 3.2).length;
        if (defenders >= 2 && c.cost >= 4) score *= 0.35;
        if (score > bestScore) { bestScore = score; best = h; }
      }

      if (bestSpell && (!best || bestSpellScore * 1.1 > bestScore / 2.2)) {
        // 주문 우선(밀집 정리)
        play(st, p, bestSpell.h.i, bestSpell.sp.x, bestSpell.sp.y, announce);
        return;
      }
      if (best && bestScore > 0.85) {
        const c = best.card;
        const tx = urgent.x, ty = urgent.y;
        let px, py;
        if (c.kind === 'building') {
          // 건물은 타워 앞 중앙 부근에 끌어들이도록
          const lane = tx < 9 ? 0 : 1;
          px = lane === 0 ? 6.6 : 11.4;
          py = team0 ? 20.6 : 11.4;
        } else if ((c.range || 0) > 1.5) {
          // 원거리: 타워 앞쪽, 위협 라인에 맞춰
          px = tx;
          py = team0 ? 20.6 : 11.4;
        } else {
          // 근접: 위협 바로 앞(우리 쪽으로 약간 물러난 위치)
          px = tx;
          py = ty + (team0 ? 1.3 : -1.3);
        }
        play(st, p, best.i, px, py, announce);
        return;
      }
      // 수비할 카드가 없으면 계속 대기(엘릭서 모으기)
      if (bestScore <= 0.85 && !bestSpell) { /* 아래 공격 로직으로 넘어가지 않고 대기 */ 
        if (p.elixir < 9.5) return;
      }
      return;
    }

    /* ---------- 2) 공격 로직 ---------- */
    // 라인 점수: 우리 타워가 밀린 라인은 피하고, 적 타워가 약한 라인/밀린 라인을 공략
    const laneScore = (lane) => {
      let s = 0;
      const myT = st.towers.filter((t) => t.team === p.team && t.kind === 'princess' && (t.x < 9 ? 0 : 1) === lane);
      const enT = st.towers.filter((t) => t.team === enemy && t.kind === 'princess' && (t.x < 9 ? 0 : 1) === lane);
      if (lane === 0 || lane === 1) {
        const myAlive = myT.some((t) => t.alive);
        if (!myAlive && myT.length) s -= 1.6; // 우리 타워 밀린 라인 → 반대 라인으로
        const enAlive = enT.filter((t) => t.alive);
        if (enT.length && enAlive.length === 0) s += 0.5; // 적 타워 밀린 라인
        for (const t of enAlive) s += (1 - t.hp / t.maxHp) * 1.3;
      }
      return s + (RY.Engine.rand(st) - 0.5) * 0.15;
    };
    let lane = laneScore(0) >= laneScore(1) ? 0 : 1;
    const laneX = lane === 0 ? C.BRIDGES[0] : C.BRIDGES[1];
    const laneMidX = lane === 0 ? 5.2 : 12.8;
    const frontY = team0 ? 17.9 : 14.1; // 다리 앞 우리 측
    const backY = team0 ? 25.6 : 6.4;
    const supportY = team0 ? 21.0 : 11.0;

    // 진행 중인 아군 푸시(아군 전체: 2v2에선 파트너/사람 포함)
    const pushing = teamUnits.filter((u) => (team0 ? u.y < 16.5 : u.y > 15.5) && !u.isBuilding);
    if (pushing.length) {
      // 푸시 라인에 맞춤
      const px = pushing.reduce((a, u) => a + u.x, 0) / pushing.length;
      lane = px < 9 ? 0 : 1;
      const pusher = pushing.reduce((a, u) => (u.hp > a.hp ? u : a), pushing[0]);
      // 지원 카드(원거리/광역/스펠)を持っていれば後方支援
      const sup = hand.find((h) => h.card.kind === 'troop' && (h.card.range || 0) > 1.5 && h.card.targets !== 'buildings');
      if (sup && p.elixir >= sup.card.cost) {
        const sx = pusher.x, sy = pusher.y + (team0 ? 3.3 : -3.3);
        if (play(st, p, sup.i, sx, sy, announce)) return;
      }
      // 탱커 보강
      const tankCard = hand.find((h) => h.card.targets === 'buildings' && h.card.kind === 'troop');
      if (tankCard && p.elixir >= tankCard.card.cost + 0.5) {
        if (play(st, p, tankCard.i, laneX, frontY, announce)) return;
      }
      // 주문으로 적 수비 지원
      const spCard = hand.find((h) => h.card.kind === 'spell' && h.card.id !== 'rocket');
      if (spCard && p.elixir >= spCard.card.cost) {
        const sp = spellSpot(st, p, spCard.card, foes.filter((u) => u.y < 19 && u.y > 1), false);
        if (sp && sp.val >= 2.2 && play(st, p, spCard.i, sp.x, sp.y, announce)) return;
      }
      return;
    }

    // 푸시 시작: 승리 조건 카드(건물 우선) 또는 고코스트 조합
    const win = hand.find((h) => h.card.targets === 'buildings' && h.card.kind === 'troop');
    const elix = p.elixir;
    if (win) {
      const need = win.card.cost + (win.id === 'hog' ? 1.2 : 3.0);
      if (elix >= need || elix >= 9.3) {
        const x = win.id === 'hog' ? laneX : laneMidX;
        const y = win.id === 'hog' ? frontY : backY;
        if (play(st, p, win.i, x, y, announce)) return;
      }
      return; // 승리 조건을 아낀 채 대기
    }

    // 승리 조건 카드가 손에 없음: 엘릭서가 넘치려 하면 사이클
    if (elix >= 9.2) {
      // 가장 싼 카드부터 (주문 제외 우선)
      const sorted = hand.filter((h) => h.card.id !== 'rocket').sort((a, b) => a.card.cost - b.card.cost);
      const pick = sorted[0] || hand[0];
      if (pick.card.kind === 'spell') {
        const sp = spellSpot(st, p, pick.card, foes, true);
        if (sp && sp.val >= 1.6) play(st, p, pick.i, sp.x, sp.y, announce);
        else play(st, p, pick.i, laneX, team0 ? 8.6 : 23.4, announce); // 타워 견제
      } else if (pick.card.kind === 'building') {
        play(st, p, pick.i, lane === 0 ? 6.6 : 11.4, team0 ? 20.6 : 11.4, announce);
      } else {
        play(st, p, pick.i, laneMidX, team0 ? 22.0 : 10.0, announce);
      }
      return;
    }
  };
})();
