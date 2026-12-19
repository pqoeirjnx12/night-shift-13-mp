/* 바이스 6 : 레오니다 — 스토리 미션 체인 · 투사체 · 경찰 에스컬레이션 · 도로 디테일
   GTA 고증 강화 모듈: 미션 체인/GPS 경로, 무기 투사체(수류탄·화염병), 수배 단계별 로드블록·헬기,
   타이어 스키드마크, 피격 차량 연기/화염, 탄약·방탄복·체력 픽업, 암무네이션 상점. */
(function () {
  const VC6 = window.VC6;
  const U = VC6.U, City = VC6.City, Audio = VC6.Audio;
  const G = VC6.G, Game = VC6.Game;
  const S = (VC6.Story = {});

  // 새 런타임 상태
  G.projectiles = G.projectiles || [];
  G.fires = G.fires || [];
  G.skids = G.skids || [];
  G.route = G.route || [];
  G.supplies = G.supplies || [];

  const CH = [
    {
      n: 1, name: '현금 수송차 탈취', place: '오션 드라이브',
      brief: '해변에 세워진 장갑 수송차. 경비병 3명을 처리하고 차를 빼앗아라.', reward: 1500
    },
    {
      n: 2, name: '★3 추격 따돌리기', place: '오션 드라이브 ~ 다운타운',
      brief: '경찰이 몰려온다. 별 3개 추격을 따돌려 수배를 풀어라.', reward: 1200
    },
    {
      n: 3, name: '바이스 피어 은신처', place: '바이스 피어',
      brief: '훔친 차를 몰고 바이스 피어 차고까지 흔적을 남기지 말고 이동하라.', reward: 2600
    },
    {
      n: 4, name: '갱단 구역 제압', place: '포트 레오니다',
      brief: '포트 컨테이너 야드의 갱단 두목과 조직원 6명을 모두 소탕하라.', reward: 4200
    }
  ];
  S.CH = CH;

  const START = { x: 104, z: 28.5, r: 3.4 };
  const SHOP = { x: -90, z: 73, r: 3.2, price: 250 };
  const GARAGE = { x: 158, z: 100, r: 6.5 };
  const YARD = { x: -4, z: 152, r: 26 };

  const st = (S.s = {
    state: 'idle',      // idle | active | cleared
    ch: 0,              // 진행 중 챕터 인덱스
    t: 0, timer: 0, prog: 0,
    clearT: 0, cd: 0, failT: 0,
    van: null, guards: [], gang: [], blockT: 0,
    lastStar: 0, chatter: 0, done: 0, best: 0,
    heli: null, heliT: 0, banner: '', bannerT: 0,
    obj: '', sub: '', target: null, routeT: 0, routeDirty: true, route: []
  });

  S.banner = function (text, sub) {
    st.banner = text; st.bannerSub = sub || ''; st.bannerT = 4.6;
  };
  S.state = function () { return st.state; };

  function say(text, kind) { if (Game.toast) Game.toast(text, kind || 'info'); }
  function money(n) { Game.addMoney(n); }
  function px() { const p = G.player; return p.inCar ? p.inCar.x : p.x; }
  function pz() { const p = G.player; return p.inCar ? p.inCar.z : p.z; }
  function aliveCount(list) { let n = 0; for (const q of list) if (q && q.alive) n++; return n; }

  // ============================================================
  //  타이어 스키드마크
  // ============================================================
  S.addSkid = function (x, z, h, width, alpha) {
    const sk = G.skids;
    sk.push({ x, z, h, w: width || 0.26, a: alpha == null ? 0.55 : alpha, life: 15 });
    if (sk.length > 240) sk.splice(0, sk.length - 240);
  };
  // 차량 한 대의 뒤바퀴 두 개에 스키드 자국
  S.addSkidPair = function (car, alpha) {
    const T = VC6.VTYPE[car.type];
    const fx = Math.cos(car.h), fz = Math.sin(car.h), rx = -fz, rz = fx;
    const bx = car.x - fx * T.l * 0.3, bz = car.z - fz * T.l * 0.3;
    const w = 0.2 + T.w * 0.06;
    S.addSkid(bx + rx * T.w * 0.42, bz + rz * T.w * 0.42, car.h, w, alpha);
    S.addSkid(bx - rx * T.w * 0.42, bz - rz * T.w * 0.42, car.h, w, alpha);
  };

  // ============================================================
  //  투사체 (수류탄 / 화염병)
  // ============================================================
  S.throwProjectile = function (kind, from, ang) {
    const list = G.projectiles;
    if (list.length > 16) list.shift();
    const speed = kind === 'molotov' ? 15 : kind === 'rocket' ? 38 : kind === 'ugrenade' ? 26 : 17;
    const vy0 = kind === 'rocket' ? 0.15 : kind === 'ugrenade' ? 3.4 : kind === 'molotov' ? 5.4 : 6.2;
    const p = {
      kind, x: from.x + Math.cos(ang) * 0.7, y: from.y, z: from.z + Math.sin(ang) * 0.7,
      vx: Math.cos(ang) * speed, vy: vy0, vz: Math.sin(ang) * speed,
      fuse: kind === 'rocket' ? 0 : kind === 'ugrenade' ? 3 : kind === 'molotov' ? 0 : 2.3, spin: U.rand(0, 6), ground: false, trail: 0, by: 'player'
    };
    list.push(p);
    if (kind !== 'rocket' && kind !== 'ugrenade') Audio.play('throw', { vol: 0.35 });
    return p;
  };

  function fireRocketExplosion(x, y, z, by) {
    if (VC6.Destruct && VC6.Destruct.explosion) VC6.Destruct.explosion(x, Math.max(0.8, y), z, { radius: 12, dmg: 190, structDmg: 620, by, big: true, fire: true });
    else blast(x, z, 9, 150, by, true);
  }
  function fireGrenadeExplosion(x, y, z, by) {
    if (VC6.Destruct && VC6.Destruct.explosion) VC6.Destruct.explosion(x, Math.max(0.6, y), z, { radius: 7.5, dmg: 120, structDmg: 280, by, fire: false });
    else blast(x, z, 6.5, 100, by, false);
  }

  function blast(x, z, radius, dmg, by, fire) {
    const p = G.player;
    const d0 = Math.hypot(p.x - x, p.z - z);
    Game.shakeCam(U.clamp(1 - d0 / 55, 0, 0.9));
    Audio.play('grenade', { vol: U.clamp(1 - d0 / 90, 0.15, 1) });
    for (let i = 0; i < 16; i++) {
      const a = (i / 16) * Math.PI * 2;
      const sp = 9 * (0.5 + Math.random() * 0.8);
      G.fx.push({ x, y: 0.5, z, vx: Math.cos(a) * sp, vy: U.rand(1, 5), vz: Math.sin(a) * sp, life: 0.5, max: 0.5, size: 0.45, color: [1, 0.62, 0.22], kind: 'glow', grav: 5 });
      G.fx.push({ x, y: 0.8, z, vx: Math.cos(a) * 2.2, vy: U.rand(1.5, 3.5), vz: Math.sin(a) * 2.2, life: 1.5, max: 1.5, size: 1.9, color: [0.22, 0.2, 0.22], kind: 'smoke', grav: -1 });
    }
    G.fx.push({ x, y: 1.0, z, vx: 0, vy: 0, vz: 0, life: 0.18, max: 0.18, size: 4.6, color: [1, 0.86, 0.5], kind: 'glow', grav: 0 });
    G.fx.push({ x, z, y: 0.1, ring: true, r0: 0.6, r1: radius * 1.8, life: 0.45, max: 0.45, color: [1, 0.7, 0.3], size: 1, kind: 'ring' });
    for (const q of G.people) {
      if (!q.alive || q.kind === 'driver') continue;
      const d = U.dist(q.x, q.z, x, z);
      if (d < radius) {
        Game.applyDamagePerson(q, dmg * (1 - d / (radius + 1.5)) + 12, by);
        q.panicT = Math.max(q.panicT || 0, 4);
      }
    }
    for (const v of G.vehicles) {
      if (v.dead) continue;
      const d = U.dist(v.x, v.z, x, z);
      if (d < radius + 1.5) Game.damageVehicle(v, dmg * (1 - d / (radius + 3)) + 15, by);
    }
    if (d0 < radius && !p.inCar) Game.applyPlayerDamage(dmg * (1 - d0 / (radius + 2)) * 0.75, x, z);
    else if (p.inCar && d0 < radius + 2.5) Game.applyPlayerDamage(dmg * 0.22 * (1 - d0 / (radius + 6)), x, z);
    if (by === 'player') Game.addWanted(1, '폭발물');
    // 건물 피해 (전면 파괴 시스템)
    if (VC6.Destruct && VC6.Destruct.blastDamage) VC6.Destruct.blastDamage(x, z, radius + 1.4, dmg * 3.4, by);
    // 잔해 파편
    for (let i = 0; i < 10; i++) {
      const a = Math.random() * Math.PI * 2, sp = U.rand(4, 11);
      G.fx.push({ x, y: 0.5, z, vx: Math.cos(a) * sp, vy: U.rand(3, 8), vz: Math.sin(a) * sp, life: U.rand(0.9, 1.5), max: 1.5, size: U.rand(0.12, 0.3), color: [0.58, 0.56, 0.55], kind: 'debris', grav: 16, rx: Math.random() * 6, ry: Math.random() * 6, rz: Math.random() * 6, spin: U.rand(4, 12) });
    }
    if (fire) addFire(x, z, radius * 0.62, 11);
  }

  function addFire(x, z, r, life) {
    const fires = G.fires;
    if (fires.length > 14) fires.shift();
    fires.push({ x, z, r: r || 3.6, life: life || 10, max: life || 10, seed: Math.random() * 9 });
    // 주변 차량에도 불 옮김
    for (const v of G.vehicles) {
      if (v.dead) continue;
      if (U.dist(v.x, v.z, x, z) < (r || 3.6) * 0.7) Game.damageVehicle(v, 26, 'fire');
    }
  }
  S.addFire = addFire;

  function updateProjectiles(dt) {
    const list = G.projectiles;
    for (let i = list.length - 1; i >= 0; i--) {
      const pr = list[i];
      pr.spin += dt * 9;
      // ---- 로켓(바주카포) · 유탄(유탄발사기): 직진/포물선 비행 + 충돌 시 폭발 ----
      if (pr.kind === 'rocket' || pr.kind === 'ugrenade') {
        const grav = pr.kind === 'rocket' ? 1.1 : 13;
        pr.vy -= grav * dt;
        const px0 = pr.x, pz0 = pr.z;
        pr.x += pr.vx * dt; pr.y += pr.vy * dt; pr.z += pr.vz * dt;
        // 흰 연기 꼬리
        pr.trail -= dt;
        if (pr.trail <= 0 && G.fx.length < 520) {
          pr.trail = pr.kind === 'rocket' ? 0.015 : 0.05;
          const nSm = pr.kind === 'rocket' ? 2 : 1;
          for (let k = 0; k < nSm; k++) {
            G.fx.push({ x: pr.x + U.rand(-0.12, 0.12), y: pr.y + U.rand(-0.1, 0.12), z: pr.z + U.rand(-0.12, 0.12), vx: U.rand(-0.5, 0.5), vy: U.rand(0.2, 0.9), vz: U.rand(-0.5, 0.5), life: U.rand(0.5, 0.95), max: 0.95, size: pr.kind === 'rocket' ? U.rand(0.45, 0.9) : 0.32, color: pr.kind === 'rocket' ? [0.93, 0.93, 0.96] : [0.72, 0.74, 0.76], kind: 'smoke', grav: -0.9 });
          }
        }
        let boom = false, bx = pr.x, bz = pr.z;
        const rc = Game.rayColliders ? Game.rayColliders(px0, pz0, pr.x, pr.z) : null;
        if (rc && rc.rc && (rc.rc.h == null || rc.rc.h >= 0.35)) {
          boom = true; bx = px0 + (pr.x - px0) * rc.t; bz = pz0 + (pr.z - pz0) * rc.t;
        }
        if (!boom && pr.y <= 0.18) { boom = true; pr.y = 0.18; }
        if (!boom && City.isWater(pr.x, pr.z)) boom = true;
        if (!boom) {
          for (const q of G.people) {
            if (!q.alive || q.kind === 'driver') continue;
            if (U.dist(q.x, q.z, pr.x, pr.z) < 0.95) { boom = true; bx = pr.x; bz = pr.z; break; }
          }
        }
        if (!boom) {
          for (const v of G.vehicles) {
            if (v.dead) continue;
            const T = VC6.VTYPE[v.type];
            if (U.dist(v.x, v.z, pr.x, pr.z) < T.l * 0.42 + 0.5) { boom = true; bx = pr.x; bz = pr.z; break; }
          }
        }
        if (boom) {
          const by = pr.by || 'player';
          const x = bx, z = bz, y = Math.max(0.5, pr.y);
          list.splice(i, 1);
          if (pr.kind === 'rocket') fireRocketExplosion(x, y, z, by);
          else fireGrenadeExplosion(x, y, z, by);
          continue;
        }
        if (Math.abs(pr.x) > 220 || Math.abs(pr.z) > 220 || pr.y > 95) list.splice(i, 1);
        continue;
      }
      pr.vy -= 13 * dt;
      pr.x += pr.vx * dt; pr.y += pr.vy * dt; pr.z += pr.vz * dt;
      // 벽/물
      const hit = Game.rayColliders ? Game.rayColliders(pr.x - pr.vx * dt, pr.z - pr.vz * dt, pr.x, pr.z) : null;
      if (hit) { pr.vx *= -0.4; pr.vz *= -0.4; pr.x += pr.vx * dt; pr.z += pr.vz * dt; }
      if (City.isWater(pr.x, pr.z)) {
        G.fx.push({ x: pr.x, y: 0.1, z: pr.z, vx: 0, vy: 2.2, vz: 0, life: 0.6, max: 0.6, size: 0.7, color: [0.7, 0.9, 1], kind: 'smoke', grav: -1 });
        list.splice(i, 1);
        continue;
      }
      if (pr.y <= 0.16) {
        pr.y = 0.16;
        if (pr.kind === 'molotov') {
          blast(pr.x, pr.z, 4.2, 18, 'player', true);
          list.splice(i, 1);
          continue;
        }
        if (pr.vy < -4) { pr.vy *= -0.34; pr.vx *= 0.62; pr.vz *= 0.62; Audio.play('bounce', { vol: 0.2 }); }
        else { pr.vy = 0; pr.vx *= 0.86; pr.vz *= 0.86; }
      }
      if (pr.kind === 'grenade') {
        pr.fuse -= dt;
        if (pr.fuse <= 0) {
          blast(pr.x, pr.z, 7.5, 95, 'player', false);
          list.splice(i, 1);
          continue;
        }
      }
      // 연기 잔상
      pr.trail -= dt;
      if (pr.trail <= 0 && G.fx.length < 560) {
        pr.trail = 0.03;
        G.fx.push({ x: pr.x, y: pr.y, z: pr.z, vx: 0, vy: 0.4, vz: 0, life: 0.32, max: 0.32, size: 0.26, color: pr.kind === 'molotov' ? [1, 0.6, 0.25] : [0.7, 0.7, 0.72], kind: pr.kind === 'molotov' ? 'glow' : 'smoke', grav: -0.6 });
      }
      if (Math.abs(pr.x) > 190 || Math.abs(pr.z) > 190) list.splice(i, 1);
    }
  }

  function updateFires(dt) {
    const p = G.player;
    for (let i = G.fires.length - 1; i >= 0; i--) {
      const f = G.fires[i];
      f.life -= dt;
      if (f.life <= 0) { G.fires.splice(i, 1); continue; }
      f.hitT = (f.hitT || 0) - dt;
      if (f.hitT <= 0) {
        f.hitT = 0.4;
        for (const q of G.people) {
          if (!q.alive || q.kind === 'driver') continue;
          if (U.dist(q.x, q.z, f.x, f.z) < f.r * 0.9) {
            Game.applyDamagePerson(q, 9, 'fire');
            q.panicT = Math.max(q.panicT || 0, 3);
          }
        }
        if (!p.dead && !p.inCar && U.dist(p.x, p.z, f.x, f.z) < f.r * 0.85) Game.applyPlayerDamage(7, f.x, f.z);
        if (p.inCar && U.dist(p.inCar.x, p.inCar.z, f.x, f.z) < f.r * 0.8) Game.damageVehicle(p.inCar, 12, 'fire');
      }
      // 불꽃 파티클
      if (Math.random() < dt * 16 && G.fx.length < 580) {
        const a = Math.random() * Math.PI * 2, rr = Math.random() * f.r * 0.8;
        G.fx.push({
          x: f.x + Math.cos(a) * rr, y: 0.15, z: f.z + Math.sin(a) * rr,
          vx: U.rand(-0.4, 0.4), vy: U.rand(1.6, 3.6), vz: U.rand(-0.4, 0.4),
          life: 0.5, max: 0.5, size: 0.5, color: [1, 0.52, 0.16], kind: 'glow', grav: -0.3
        });
      }
    }
  }

  function updateSkids(dt) {
    for (let i = G.skids.length - 1; i >= 0; i--) {
      G.skids[i].life -= dt;
      if (G.skids[i].life <= 0) G.skids.splice(i, 1);
    }
  }

  // ============================================================
  //  피격 차량 연기 / 화염
  // ============================================================
  let dmgFxT = 0;
  function updateVehicleDamageFx(dt) {
    dmgFxT -= dt;
    if (dmgFxT > 0) return;
    dmgFxT = 0.1;
    for (const v of G.vehicles) {
      if (v.dead) continue;
      const k = v.hp / v.maxHp;
      if (k > 0.42 || G.fx.length > 540) continue;
      const T = VC6.VTYPE[v.type];
      const hoodX = v.x + Math.cos(v.h) * T.l * 0.34, hoodZ = v.z + Math.sin(v.h) * T.l * 0.34;
      if (Math.random() < 0.55) {
        G.fx.push({
          x: hoodX + U.rand(-0.25, 0.25), y: T.h + 0.1, z: hoodZ + U.rand(-0.25, 0.25),
          vx: U.rand(-0.3, 0.3), vy: U.rand(1.1, 2.4), vz: U.rand(-0.3, 0.3),
          life: 1.3, max: 1.3, size: 0.7 + (0.42 - k) * 1.4,
          color: k < 0.22 ? [0.16, 0.14, 0.15] : [0.3, 0.3, 0.33], kind: 'smoke', grav: -0.7
        });
      }
      if (k < 0.2 && Math.random() < 0.7) {
        G.fx.push({
          x: hoodX, y: T.h * 0.55, z: hoodZ, vx: U.rand(-0.5, 0.5), vy: U.rand(2.2, 4.6), vz: U.rand(-0.5, 0.5),
          life: 0.4, max: 0.4, size: 0.7, color: [1, 0.48, 0.14], kind: 'glow', grav: -0.4
        });
      }
      // 엔진 화재 → 일정 시간 뒤 자연 폭발
      if (k < 0.1) {
        v.fireT = (v.fireT || 0) + 0.1;
        if (v.fireT > 3.2) { v.fireT = 0; Game.damageVehicle(v, 999, 'fire'); }
      }
    }
  }

  // ============================================================
  //  보급품 픽업 (탄약/체력/방탄복) — 거리 상자
  // ============================================================
  const SUPPLY_SPOTS = [
    { x: 100.5, z: 12.5, kind: 'health', r: 2.0 },
    { x: 42.5, z: 44.5, kind: 'armor', r: 2.0 },
    { x: -88.5, z: 44.5, kind: 'ammo', r: 2.0 },
    { x: -10.5, z: 104.5, kind: 'ammo', r: 2.0 },
    { x: 61.5, z: -34.5, kind: 'health', r: 2.0 },
    { x: -130.5, z: 44.5, kind: 'armor', r: 2.0 },
    { x: 150, z: 100, kind: 'ammo', r: 2.4 },
    { x: -30, z: 150, kind: 'health', r: 2.4 }
  ];
  function resetSupplies() {
    G.supplies = SUPPLY_SPOTS.map((s) => ({ x: s.x, z: s.z, kind: s.kind, r: s.r, cd: 0, phase: Math.random() * 6 }));
  }
  function updateSupplies(dt) {
    const p = G.player;
    for (const s of G.supplies) {
      s.phase += dt;
      if (s.cd > 0) { s.cd -= dt; continue; }
      if (p.dead) continue;
      const d = U.dist(px(), pz(), s.x, s.z);
      if (d > (p.inCar ? 3.2 : 2.0)) continue;
      if (s.kind === 'health') {
        if (p.hp >= p.maxHp) continue;
        p.hp = Math.min(p.maxHp, p.hp + 55);
        say('💊 체력 회복 +55', 'good');
      } else if (s.kind === 'armor') {
        if ((p.armor || 0) >= 100) continue;
        p.armor = Math.min(100, (p.armor || 0) + 100);
        say('🛡 방탄복 장착 (100)', 'good');
      } else {
        giveAmmo(1);
        say('🔫 탄약 보충', 'good');
      }
      Audio.play('pickup');
      for (let i = 0; i < 6; i++) G.fx.push({ x: s.x, y: 0.8, z: s.z, vx: U.rand(-1.6, 1.6), vy: U.rand(1, 3), vz: U.rand(-1.6, 1.6), life: 0.4, max: 0.4, size: 0.3, color: s.kind === 'health' ? [0.4, 1, 0.55] : s.kind === 'armor' ? [0.45, 0.72, 1] : [1, 0.86, 0.35], kind: 'glow', grav: 3 });
      s.cd = 45;
    }
  }
  function giveAmmo(mult) {
    const p = G.player, W = VC6.WEAPONS;
    for (let i = 1; i < W.length; i++) {
      const w = W[i];
      if (!w.mag) continue;
      if (w.id === 'grenade' || w.id === 'molotov') p.mag[i] = Math.min(9, p.mag[i] + 2 * mult);
      else p.mag[i] = w.mag;
    }
    p.reloading = false;
  }
  S.giveAmmo = giveAmmo;

  // ============================================================
  //  수배 단계별 경찰 에스컬레이션 (로드블록 · 헬기 · 무전)
  // ============================================================
  const CHATTER = {
    1: ['경찰 무전: 용의 차량 목격. 순찰차 투입한다.', '경찰 무전: 차량 절도 신고 접수.'],
    2: ['경찰 무전: 추격대 2대 추가 배치!', '경찰 무전: 도주 중. 지원 요청한다.'],
    3: ['경찰 무전: 코드 3. 전 출입구 봉쇄 준비.', '경찰 무전: 헬기 출동 대기 중.'],
    4: ['경찰 무전: 코드 4! 로드블록 설치한다.', '경찰 무전: 모든 유닛, 용의자 추적!'],
    5: ['경찰 무전: 코드 5. 헬기 투입, 사격 허가.', '경찰 무전: 도시 전체 비상. 최고 등급 수배.']
  };

  function spawnRoadblock() {
    const p = G.player;
    const cx = px(), cz = pz();
    const speed = p.inCar ? Math.hypot(p.inCar.vx, p.inCar.vz) : 0;
    let bx, bz, bh;
    // 진행 방향 60~95m 앞 교차로에 설치
    if (p.inCar && speed > 4) {
      const ang = Math.atan2(p.inCar.vz, p.inCar.vx);
      bx = cx + Math.cos(ang) * 72; bz = cz + Math.sin(ang) * 72;
    } else {
      bx = cx + U.rand(-70, 70); bz = cz + U.rand(-70, 70);
    }
    // 가장 가까운 도로 교차로로 스냅 (멀면 도로 위 임의 지점으로 대체)
    let bd = 1e9, best = null;
    for (const rx of City.RX) for (const rz of City.RZ) {
      const d = Math.hypot(rx - bx, rz - bz);
      if (d < bd) { bd = d; best = { x: rx, z: rz }; }
    }
    if (!best || bd > 95) return false;
    if (bd > 26) {
      // 교차로가 멀면 가장 가까운 도로 선 위로 스냅
      let roadBest = 1e9, snapped = null;
      for (const rx of City.RX) {
        const d = Math.abs(rx - bx);
        if (d < roadBest) { roadBest = d; snapped = { x: rx, z: bz }; }
      }
      for (const rz of City.RZ) {
        const d = Math.abs(rz - bz);
        if (d < roadBest) { roadBest = d; snapped = { x: bx, z: rz }; }
      }
      if (snapped && Math.abs(snapped.x) < 100 && Math.abs(snapped.z) < 130) best = snapped;
    }
    const n = 2;
    const cars = [];
    for (let i = 0; i < n; i++) {
      const ox = best.x + (i - 0.5) * 6.5;
      const v = Game.makeVehicle('police', [0.9, 0.92, 0.98], ox, best.z + 2, Math.PI / 2, { tag: 'block' });
      v.h = Math.PI / 2; v.ai = null; v.siren = true; v.hp = v.maxHp = 240; v.blockT = 70;
      cars.push(v);
      for (let k = 0; k < 2; k++) {
        const o = Game.addPerson('cop', ox + U.rand(-1.4, 1.4), best.z + 3.6 + k * 1.4, {
          hp: 80, state: 'chase', hasGun: true, dmg: 7, aggroT: 90, shirt: -3
        });
        o.shirt = -3;
        o.shootT = 0.6 + Math.random();
      }
    }
    st.blockT = 26;
    say('🚧 경찰 로드블록! 다른 길을 찾아라', 'warn');
    Audio.play('star', { vol: 0.4 });
    return true;
  }

  function updatePoliceExtras(dt) {
    const p = G.player;
    st.blockT = Math.max(0, st.blockT - dt);
    // 무전
    st.chatter -= dt;
    if (p.stars !== st.lastStar) {
      if (p.stars > st.lastStar) {
        const lines = CHATTER[Math.min(5, p.stars)] || [];
        if (lines.length) say('📻 ' + lines[Math.floor(Math.random() * lines.length)], 'warn');
        st.chatter = 6;
      }
      st.lastStar = p.stars;
    }
    if (p.stars >= 3 && st.blockT <= 0 && Math.random() < dt * 0.08) spawnRoadblock();
    // 로드블록 정리
    for (const v of G.vehicles) {
      if (v.blockT == null) continue;
      v.blockT -= dt;
      if (v.blockT <= 0 && !v.controlled) v.remove = true;
    }
    // 헬기: 별 5
    if (p.stars >= 5) {
      if (!st.heli) {
        st.heli = { x: px() + 44, y: 22, z: pz() - 30, ang: 0, rotor: 0, beam: 1 };
        G.heli = st.heli;
        say('🚁 경찰 헬기 투입! 탐조등을 피해라', 'warn');
      }
    } else if (st.heli && p.stars < 3) {
      st.heli = null;
      G.heli = null;
    }
    if (st.heli) {
      const h = st.heli;
      const tx = px(), tz = pz();
      const ang = Math.atan2(tz - h.z, tx - h.x);
      const dist = Math.hypot(tx - h.x, tz - h.z);
      const want = 34 + Math.sin(G.t * 0.4) * 6;
      const spd = dist > want + 6 ? 26 : dist < want - 6 ? -6 : 12;
      h.x += Math.cos(ang) * spd * dt;
      h.z += Math.sin(ang) * spd * dt;
      h.y = 19 + Math.sin(G.t * 0.6) * 1.2;
      h.ang += dt * 0.5;
      h.rotor += dt * 32;
      // 탐조등 아래에 있으면 계속 노출 → 별 감소 방지
      if (!p.dead) {
        const lit = dist < 14;
        h.beam = lit ? 1 : 0.55;
        if (lit) p.evadeT = Math.max(0, p.evadeT * 0.5);
      }
      if (Audio.heliUpdate) Audio.heliUpdate(U.clamp(1 - dist / 130, 0, 1), p.stars >= 5);
    } else if (Audio.heliUpdate) Audio.heliUpdate(0, false);
  }

  // ============================================================
  //  미션 체인
  // ============================================================
  function cleanStoryActors() {
    for (const v of G.vehicles) if (v.tag === 'story' && !v.controlled) v.remove = true;
    for (const q of st.guards.concat(st.gang)) {
      if (q && q.alive) { q.alive = false; q.deadT = 0.1; q.despawn = true; }
    }
    st.guards = []; st.gang = []; st.van = null;
  }

  function startChapter(i) {
    st.ch = i; st.state = 'active'; st.timer = 0; st.prog = 0;
    const c = CH[i];
    if (i === 0) {
      // 1장: 현금 수송차 + 경비병
      cleanStoryActors();
      const van = Game.makeVehicle('van', [0.58, 0.6, 0.62], 106.5, 40, -Math.PI / 2, { tag: 'story' });
      van.hp = van.maxHp = 320;
      st.van = van;
      const spots = [[102.2, 37.4], [110.2, 42.6], [103.2, 43.2]];
      st.guards = spots.map(([gx, gz]) => {
        const g = Game.addPerson('gang', gx, gz, { hp: 90, role: 'guard', hasGun: true, dmg: 7, home: { x: gx, z: gz } });
        g.shirt = -4; g.aggroT = 0; g.state = 'idle'; g.guardHome = { x: gx, z: gz };
        return g;
      });
      S.banner('미션 1 — ' + c.name, '경비병 3명을 처리하고 수송차를 탈취하라');
    } else if (i === 1) {
      const p = G.player;
      p.stars = Math.max(3, p.stars); p.evadeT = 0;
      G.chaserSpawnT = 0.3;
      S.banner('미션 2 — ' + c.name, '8초 이상 추격을 따돌리면 별이 하나씩 줄어든다');
    } else if (i === 2) {
      S.banner('미션 3 — ' + c.name, '바이스 피어 차고로 차를 몰고 가라');
    } else if (i === 3) {
      spawnYard();
      S.banner('미션 4 — ' + c.name, '갱단 6명을 소탕하라');
    }
    Audio.play('star', { vol: 0.5 });
  }

  function spawnYard() {
    const spots = [[-14, 146], [-4, 150], [6, 147], [-18, 158], [8, 158], [0, 143], [14, 152]];
    st.gang = [];
    for (let i = 0; i < spots.length; i++) {
      const boss = i === 6;
      const [gx, gz] = spots[i];
      const g = Game.addPerson('gang', gx, gz, {
        hp: boss ? 240 : 95, role: boss ? 'boss' : 'thug', hasGun: true,
        dmg: boss ? 11 : 7, home: { x: gx, z: gz }, state: 'idle'
      });
      g.shirt = boss ? -2 : -1;
      g.aggroT = 0;
      st.gang.push(g);
    }
  }

  function completeChapter() {
    const c = CH[st.ch];
    money(c.reward);
    st.done++;
    say('✅ 미션 ' + c.n + ' 완료 — ' + c.name + ' +' + U.money(c.reward), 'mission');
    burstPlayer([1, 0.92, 0.35]);
    if (st.ch >= CH.length - 1) {
      st.state = 'cleared'; st.ch = 0; st.clearT = 0;
      st.van = null;
      S.banner('🏆 스토리 클리어! 「레오니다의 사나이」', '모든 챕터 완료 — 금색 마커에서 다시 도전할 수 있다');
      money(3000);
      if (VC6.Net && VC6.Net.sendToast) VC6.Net.sendToast('🏆 ' + G.player.name + ' 님이 GTA 스토리를 클리어했다!');
      cleanStoryActors();
    } else {
      startChapter(st.ch + 1);
    }
  }

  function failChapter(why) {
    if (st.state !== 'active') return;
    const c = CH[st.ch];
    st.state = 'idle'; st.ch = 0; st.failT = 5;
    say('❌ 미션 실패: ' + why + ' — 금색 마커에서 다시 시작', 'warn');
    cleanStoryActors();
  }

  function burstPlayer(col) {
    const p = G.player;
    const x = px(), z = pz();
    for (let i = 0; i < 26; i++) {
      const a = Math.random() * Math.PI * 2, sp = U.rand(2, 8);
      G.fx.push({ x, y: 1.2, z, vx: Math.cos(a) * sp, vy: U.rand(2, 7), vz: Math.sin(a) * sp, life: 0.9, max: 0.9, size: 0.4, color: col || [1, 0.9, 0.4], kind: 'glow', grav: 4 });
    }
    G.fx.push({ x, y: 0.1, z, ring: true, r0: 0.8, r1: 12, life: 0.6, max: 0.6, color: col || [1, 0.9, 0.4], size: 1, kind: 'ring' });
    Audio.play('cash');
  }

  function storyUpdate(dt) {
    const p = G.player;
    st.timer += dt;
    if (st.bannerT > 0) st.bannerT -= dt;
    if (st.cd > 0) st.cd -= dt;
    if (st.failT > 0) st.failT -= dt;

    if (p.dead && st.state === 'active') { failChapter('사망'); }

    if (st.state === 'active') {
      const c = CH[st.ch];
      if (st.ch === 0) {
        const guardsLeft = aliveCount(st.guards);
        const van = st.van;
        if (van && van.dead) { failChapter('수송차가 파괴됐다'); }
        else if (guardsLeft > 0) {
          st.obj = '경비병 처리'; st.sub = guardsLeft + ' / 3 남음'; st.prog = (3 - guardsLeft) / 6;
          st.target = st.guards.find((g) => g && g.alive) || null;
        } else if (p.inCar === van) {
          st.prog = 0.5;
          completeChapter();
        } else {
          st.obj = '수송차 탈취'; st.sub = van ? Math.round(U.dist(px(), pz(), van.x, van.z)) + 'm — 탑승하세요' : '';
          st.prog = 0.5; st.target = van;
        }
      } else if (st.ch === 1) {
        st.obj = '추격 따돌리기';
        st.prog = p.stars > 0 ? U.clamp(1 - p.stars / 3, 0, 1) : 1;
        st.sub = p.stars > 0 ? ('수배 ' + '★'.repeat(p.stars) + ' — ' + (p.evadeT > 0.5 ? Math.max(0, Math.ceil(9 - p.evadeT)) + '초 후 별 감소' : '경찰 시야에서 벗어나라')) : '수배 해제!';
        st.target = null;
        if (p.stars === 0) { st.prog = 1; completeChapter(); }
        if (st.timer > 240) failChapter('경찰에게 검거될 뻔했다');
      } else if (st.ch === 2) {
        const d = U.dist(px(), pz(), GARAGE.x, GARAGE.z);
        st.obj = '바이스 피어 차고로 이동';
        st.sub = Math.round(d) + 'm' + (p.inCar ? '' : ' — 차에 타세요');
        st.prog = U.clamp(1 - d / 260, 0, 0.98);
        st.target = { x: GARAGE.x, z: GARAGE.z };
        if (d < GARAGE.r && p.inCar && Math.hypot(p.inCar.vx, p.inCar.vz) < 12) {
          st.prog = 1; completeChapter();
        }
      } else if (st.ch === 3) {
        const left = aliveCount(st.gang);
        st.obj = '갱단 소탕';
        st.sub = (st.gang.length - left) + ' / ' + st.gang.length + ' 처치';
        st.prog = st.gang.length ? (st.gang.length - left) / st.gang.length : 0;
        st.target = st.gang.find((g) => g && g.alive) || null;
        if (st.gang.length && left === 0) { st.prog = 1; completeChapter(); }
        if (st.timer > 420) failChapter('갱단이 도망갔다');
      }
    } else {
      // 유휴: 마커 안내
      const c = CH[0];
      st.obj = st.state === 'cleared' ? '스토리 다시 하기' : '스토리 시작';
      st.sub = Math.round(U.dist(px(), pz(), START.x, START.z)) + 'm — 금색 마커에서 E';
      st.prog = 0;
      st.target = { x: START.x, z: START.z };
    }
  }

  // 상호작용 (E): 스토리 마커 / 상점
  S.tryInteract = function () {
    const p = G.player;
    if (!p || p.dead || !G.started || G.paused) return false;
    if (p.inCar) return false;
    if (U.dist(p.x, p.z, START.x, START.z) < START.r + 1.4) {
      if (st.state === 'idle' && st.failT <= 0) {
        startChapter(0);
        return true;
      }
    }
    if (U.dist(p.x, p.z, SHOP.x, SHOP.z) < SHOP.r + 1.2) {
      if (p.money < SHOP.price) { say('💵 암무네이션: $' + SHOP.price + ' 필요 (보유 ' + U.money(p.money) + ')', 'warn'); return true; }
      Game.addMoney(-SHOP.price, true);
      p.armor = 100;
      giveAmmo(2);
      p.hp = Math.min(p.maxHp, p.hp + 25);
      say('🛒 암무네이션 구매 — 방탄복 + 만탄 + 체력 25', 'good');
      Audio.play('cash');
      return true;
    }
    return false;
  };

  // 프롬프트 우선순위
  S.promptFor = function () {
    const p = G.player;
    if (!p || p.dead || p.inCar || !G.started) return null;
    if (U.dist(p.x, p.z, START.x, START.z) < START.r + 1.4 && st.state === 'idle' && st.failT <= 0) {
      return { kind: 'story', label: '스토리 시작 — ' + CH[0].name, key: 'E' };
    }
    if (U.dist(p.x, p.z, SHOP.x, SHOP.z) < SHOP.r + 1.2) {
      return { kind: 'shop', label: '암무네이션 — 장비 구매 $' + SHOP.price, key: 'E' };
    }
    return null;
  };

  // ============================================================
  //  GPS 경로 (도로 그리드 A*)
  // ============================================================
  function nodeIndex(i, j) { return i * City.RZ.length + j; }
  function nearestNode(x, z) {
    let bi = 0, bj = 0, bd = 1e9;
    for (let i = 0; i < City.RX.length; i++) {
      for (let j = 0; j < City.RZ.length; j++) {
        const d = Math.abs(City.RX[i] - x) + Math.abs(City.RZ[j] - z);
        if (d < bd) { bd = d; bi = i; bj = j; }
      }
    }
    return { i: bi, j: bj };
  }
  function pathNodes(a, b) {
    const NX = City.RX.length, NZ = City.RZ.length;
    const key = (i, j) => i * NZ + j;
    const open = [{ i: a.i, j: a.j, g: 0, f: 0, p: null }];
    const seen = {};
    seen[key(a.i, a.j)] = 0;
    let guard = 0;
    while (open.length && guard++ < 500) {
      let bi = 0;
      for (let k = 1; k < open.length; k++) if (open[k].f < open[bi].f) bi = k;
      const cur = open.splice(bi, 1)[0];
      if (cur.i === b.i && cur.j === b.j) {
        const out = [];
        let n = cur;
        while (n) { out.push({ x: City.RX[n.i], z: City.RZ[n.j] }); n = n.p; }
        return out.reverse();
      }
      const nb = [[1, 0], [-1, 0], [0, 1], [0, -1]];
      for (const [di, dj] of nb) {
        const ni = cur.i + di, nj = cur.j + dj;
        if (ni < 0 || nj < 0 || ni >= NX || nj >= NZ) continue;
        const step = Math.abs(City.RX[ni] - City.RX[cur.i]) + Math.abs(City.RZ[nj] - City.RZ[cur.j]);
        const g = cur.g + step;
        const kk = key(ni, nj);
        if (seen[kk] != null && seen[kk] <= g) continue;
        seen[kk] = g;
        const h = Math.abs(City.RX[ni] - City.RX[b.i]) + Math.abs(City.RZ[nj] - City.RZ[b.j]);
        open.push({ i: ni, j: nj, g, f: g + h * 1.05, p: cur });
      }
    }
    return null;
  }
  S.gpsPath = function (fromX, fromZ, toX, toZ) {
    const a = nearestNode(fromX, fromZ), b = nearestNode(toX, toZ);
    const nodes = pathNodes(a, b);
    const pts = [];
    if (!nodes) return [{ x: toX, z: toZ }];
    pts.push({ x: nodes[0].x, z: nodes[0].z });
    for (let i = 1; i < nodes.length; i++) pts.push({ x: nodes[i].x, z: nodes[i].z });
    // 마지막으로 목표 지점에 붙임
    const last = pts[pts.length - 1];
    if (Math.hypot(last.x - toX, last.z - toZ) > 4) pts.push({ x: toX, z: toZ });
    return pts;
  };

  function updateRoute(dt) {
    st.routeT -= dt;
    if (st.routeT > 0 && st.route.length) return;
    st.routeT = 0.55;
    const p = G.player;
    if (!p || p.dead || !st.target) { st.route.length = 0; G.route.length = 0; return; }
    const pts = S.gpsPath(px(), pz(), st.target.x, st.target.z);
    st.route = pts;
    G.route = pts;
  }

  // ============================================================
  //  마커/라우트 갱신
  // ============================================================
  function pushMarkers() {
    const mk = G.markers;
    if (st.state === 'idle' && st.failT <= 0) {
      const col = st.state === 'cleared' ? [1, 0.82, 0.2] : [1, 0.78, 0.18];
      mk.push({ x: START.x, z: START.z, r: 2.6, color: col, kind: 'story', id: 'story', label: 'STORY', y: 0 });
    }
    if (st.state === 'active') {
      if (st.ch === 0 && st.guards.length) {
        for (const g of st.guards) {
          if (g && g.alive) mk.push({ x: g.x, z: g.z, r: 1.3, color: [1, 0.32, 0.36], kind: 'enemy', id: 's1', y: 0, follow: g });
        }
      }
      if (st.ch === 0 && st.van && !st.van.dead && aliveCount(st.guards) === 0) {
        mk.push({ x: st.van.x, z: st.van.z, r: 3.0, color: [1, 0.9, 0.3], kind: 'target', id: 'svan', label: '수송차', y: 0, follow: st.van });
      }
      if (st.ch === 2) mk.push({ x: GARAGE.x, z: GARAGE.z, r: GARAGE.r, color: [0.4, 1, 0.9], kind: 'target', id: 'sgar', label: '피어 차고', y: 0 });
      if (st.ch === 3) {
        for (const g of st.gang) if (g && g.alive) mk.push({ x: g.x, z: g.z, r: 1.3, color: [1, 0.32, 0.36], kind: 'enemy', id: 's4', y: 0, follow: g });
      }
    }
    // 상점 마커
    mk.push({ x: SHOP.x, z: SHOP.z, r: 2.0, color: [0.45, 0.8, 1], kind: 'shop', id: 'shop', label: 'AMMU-NATION', y: 0 });
    // 보급품 마커(가까울 때만)
    for (const s of G.supplies) {
      if (s.cd > 0) continue;
      if (U.dist(px(), pz(), s.x, s.z) > 34) continue;
      mk.push({ x: s.x, z: s.z, r: 1.1, color: s.kind === 'health' ? [0.4, 1, 0.55] : s.kind === 'armor' ? [0.45, 0.72, 1] : [1, 0.85, 0.35], kind: 'supply', id: 'sup', y: 0 });
    }
  }

  // ============================================================
  //  HUD 트래커 정보
  // ============================================================
  S.tracker = function () {
    const c = CH[st.ch] || CH[0];
    if (st.state === 'active') {
      return { title: 'CH ' + c.n + ' · ' + c.name, desc: st.obj + (st.sub ? ' — ' + st.sub : ''), prog: U.clamp(st.prog, 0, 1), active: true };
    }
    if (st.state === 'cleared') {
      return { title: '스토리 클리어 ✓', desc: '금색 마커에서 다시 도전 · 자유 모드로 도시를 즐겨도 좋아', prog: 1, active: false };
    }
    return { title: '자유 모드 · 스토리 대기', desc: st.sub || '금색 마커에서 스토리를 시작하세요', prog: 0, active: false };
  };
  S.bannerInfo = function () {
    if (st.bannerT <= 0) return null;
    return { text: st.banner, sub: st.bannerSub || '', t: st.bannerT };
  };
  S.chapterInfo = function () {
    return { state: st.state, ch: st.ch, done: st.done, clear: st.state === 'cleared' };
  };

  // ============================================================
  //  차량 루프/연출 보조 (게임 코어에서 호출)
  // ============================================================
  S.onPlayerCar = function (car, dt, drifting, braking) {
    // 스키드마크
    const sp = Math.hypot(car.vx, car.vz);
    if ((drifting && sp > 5) || (braking && sp > 11)) {
      car._skT = (car._skT || 0) - dt;
      if (car._skT <= 0) {
        car._skT = 0.035;
        S.addSkidPair(car, drifting ? 0.55 : 0.4);
      }
    }
    // 배기 백파이어
    if (car.boosting && Math.random() < dt * 6 && G.fx.length < 540) {
      const bxp = car.x - Math.cos(car.h) * (VC6.VTYPE[car.type].l / 2 + 0.2);
      const bzp = car.z - Math.sin(car.h) * (VC6.VTYPE[car.type].l / 2 + 0.2);
      G.fx.push({ x: bxp, y: 0.3, z: bzp, vx: 0, vy: 0, vz: 0, life: 0.12, max: 0.12, size: 1.1, color: [1, 0.7, 0.35], kind: 'glow', grav: 0 });
      Audio.play('backfire', { vol: 0.25 });
    }
  };

  // ============================================================
  //  훅 & 루프
  // ============================================================
  S.reset = function () {
    st.state = 'idle'; st.ch = 0; st.timer = 0; st.prog = 0; st.done = 0;
    st.failT = 0; st.cd = 0; st.heli = null; G.heli = null; st.lastStar = 0; st.bannerT = 0;
    st.obj = ''; st.sub = ''; st.target = { x: START.x, z: START.z };
    G.projectiles.length = 0; G.fires.length = 0; G.skids.length = 0; G.route.length = 0;
    cleanStoryActors();
    resetSupplies();
    if (Audio.heliUpdate) Audio.heliUpdate(0, false);
  };

  S.update = function (dt) {
    if (!G.player) return;
    storyUpdate(dt);
    updateProjectiles(dt);
    updateFires(dt);
    updateSkids(dt);
    updateVehicleDamageFx(dt);
    updateSupplies(dt);
    updatePoliceExtras(dt);
    updateRoute(dt);
    pushMarkers();
    // 차량 잔해/연기 연출: 플레이어가 탄 차가 심하게 망가지면 흔들림
    const p = G.player;
    if (p.inCar && !p.inCar.dead) {
      const k = p.inCar.hp / p.inCar.maxHp;
      if (k < 0.3 && Math.random() < dt * 3) Game.shakeCam(0.04);
    }
  };

  // Game.initWorld / update / tryContext / getPrompt 래핑
  const origInit = Game.initWorld;
  Game.initWorld = function () {
    origInit.apply(Game, arguments);
    S.reset();
  };
  const origUpdate = Game.update;
  Game.update = function (dt) {
    origUpdate.apply(Game, arguments);
    if (!G.started || G.paused) return;
    S.update(Math.min(dt, 0.05));
  };
  const origContext = Game.tryContext;
  Game.tryContext = function () {
    if (S.tryInteract()) return;
    return origContext.apply(Game, arguments);
  };
  const origPrompt = Game.getPrompt;
  Game.getPrompt = function () {
    const sp = S.promptFor();
    if (sp) return sp;
    return origPrompt.apply(Game, arguments);
  };

  // 디버그 훅
  S.debug = {
    startChapter: (i) => startChapter(i || 0),
    chapter: () => ({ state: st.state, ch: st.ch, done: st.done, prog: st.prog, obj: st.obj, sub: st.sub }),
    route: () => st.route.map((q) => [Math.round(q.x), Math.round(q.z)]),
    block: () => spawnRoadblock(),
    heli: (on) => { if (on) { G.player.stars = 5; if (!st.heli) { st.heli = { x: px() + 26, y: 21, z: pz() + 20, ang: 0, rotor: 0, beam: 1 }; G.heli = st.heli; } } else { st.heli = null; G.heli = null; } return !!st.heli; },
    heliFront: () => { st.heli = { x: px() + 60, y: 17, z: pz() + 4, ang: 0, rotor: 0, beam: 1 }; G.heli = st.heli; return true; },
    fires: () => G.fires.length,
    killGuards: () => { for (const g of st.guards) if (g && g.alive) Game.applyDamagePerson(g, 9999, 'player'); return aliveCount(st.guards); },
    killGang: () => { for (const g of st.gang) if (g && g.alive) Game.applyDamagePerson(g, 9999, 'player'); return aliveCount(st.gang); },
    enterVan: () => { const v = st.van; if (v) { Game.debug && Game.debug.tp ? 0 : 0; G.player.x = v.x + 1.6; G.player.z = v.z; Game.tryContext(); return !!G.player.inCar; } return false; },
    ground: () => { const p = G.player; G.player.weapon = 6; S.throwProjectile('molotov', { x: p.x + Math.cos(p.h) * 4, y: 0.6, z: p.z + Math.sin(p.h) * 4 }, p.h); },
    where: () => ({ x: px(), z: pz(), car: G.player.inCar ? G.player.inCar.type : null }),
    st: () => st,
    skids: () => G.skids.length,
    projectiles: () => G.projectiles.length,
    shop: SHOP, start: START, garage: GARAGE, yard: YARD,
    grenade: () => { const p = G.player; S.throwProjectile('grenade', { x: p.x, y: 1.2, z: p.z }, p.h); },
    molotov: () => { const p = G.player; S.throwProjectile('molotov', { x: p.x, y: 1.2, z: p.z }, p.h); }
  };
})();
