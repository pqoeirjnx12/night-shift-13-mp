/* 바이스 6 : 레오니다 — 전면 파괴(Destruction) 시스템
   모든 건물에 HP와 단계별 파손(정상 → 균열·유리 파손 → 외벽 붕괴 → 완전 붕괴 잔해)을 부여하고,
   중화기(미니건·바주카포·유탄·화염방사기·C4) 폭발 피해, 건물 붕괴 연출, NPC 대피·신고, 복구 명령을 담당한다.
   충돌 박스는 붕괴 단계에 맞춰 낮아져 잔해 위를 걸어 다닐 수 있다. */
(function () {
  const VC6 = window.VC6;
  const U = VC6.U, City = VC6.City, Audio = VC6.Audio, Game = VC6.Game, G = VC6.G;
  const D = (VC6.Destruct = { geoVersion: 0, list: [], c4s: [] });

  function addFx(f) { if (G.fx.length < 640) G.fx.push(f); }
  function ringFx(x, y, z, r0, r1, color, life) {
    addFx({ x, y, z, ring: true, r0, r1, life, max: life, color, size: 1, kind: 'ring' });
  }
  function glassBurst(b, n) {
    const cnt = n || 16;
    const cx = (b.x0 + b.x1) / 2, cz = (b.z0 + b.z1) / 2;
    const w = b.x1 - b.x0, d = b.z1 - b.z0;
    for (let i = 0; i < cnt; i++) {
      // 벽면 테두리에서 튀는 유리 조각
      const side = i % 4;
      let x, z;
      if (side === 0) { x = cx + U.rand(-w / 2, w / 2); z = b.z0; }
      else if (side === 1) { x = cx + U.rand(-w / 2, w / 2); z = b.z1; }
      else if (side === 2) { x = b.x0; z = cz + U.rand(-d / 2, d / 2); }
      else { x = b.x1; z = cz + U.rand(-d / 2, d / 2); }
      const a = Math.random() * Math.PI * 2, sp = U.rand(2, 7);
      addFx({
        x, y: U.rand(1.5, Math.min(b.h, 12)), z,
        vx: Math.cos(a) * sp + (x - cx) * 0.6, vy: U.rand(1, 4), vz: Math.sin(a) * sp + (z - cz) * 0.6,
        life: U.rand(0.6, 1.1), max: 1.1, size: U.rand(0.12, 0.26),
        color: [0.72, 0.92, 1.0], kind: 'glow', grav: 12
      });
    }
  }
  function concreteChunks(b, n, power) {
    const cx = (b.x0 + b.x1) / 2, cz = (b.z0 + b.z1) / 2;
    const w = b.x1 - b.x0, d = b.z1 - b.z0;
    const hh = Math.min(b.h, 14);
    for (let i = 0; i < n; i++) {
      const x = cx + U.rand(-w / 2, w / 2), z = cz + U.rand(-d / 2, d / 2);
      const a = Math.atan2(z - cz, x - cx) + U.rand(-0.5, 0.5);
      const sp = (power || 6) * U.rand(0.5, 1.4);
      addFx({
        x, y: U.rand(1.0, hh), z,
        vx: Math.cos(a) * sp, vy: U.rand(1.5, 6 + hh * 0.2), vz: Math.sin(a) * sp,
        life: U.rand(1.0, 1.9), max: 1.9, size: U.rand(0.16, 0.44) * (0.7 + Math.min(1, hh / 24) * 0.7),
        color: [0.6, 0.58, 0.56], kind: 'debris', grav: 16,
        rx: Math.random() * 6, ry: Math.random() * 6, rz: Math.random() * 6, spin: U.rand(4, 12)
      });
    }
  }
  function dustCloud(b, n, big) {
    const cx = (b.x0 + b.x1) / 2, cz = (b.z0 + b.z1) / 2;
    const w = b.x1 - b.x0, d = b.z1 - b.z0;
    const hh = Math.min(b.h, 26);
    for (let i = 0; i < n; i++) {
      const x = cx + U.rand(-w / 2 - 1, w / 2 + 1), z = cz + U.rand(-d / 2 - 1, d / 2 + 1);
      addFx({
        x, y: U.rand(0.5, hh * 0.8), z,
        vx: U.rand(-1.6, 1.6), vy: U.rand(0.6, 2.6 + (big ? 1.6 : 0)), vz: U.rand(-1.6, 1.6),
        life: U.rand(1.6, big ? 3.4 : 2.4), max: big ? 3.4 : 2.4,
        size: U.rand(1.5, 3.6) * (big ? 1.35 : 1), color: [0.62, 0.6, 0.58], kind: 'smoke', grav: -0.5
      });
    }
  }

  // ---------------------------------------------------------------- 건물 초기화
  function initBuilding(b) {
    const area = (b.x1 - b.x0) * (b.z1 - b.z0);
    const maxHp = Math.round(U.clamp(520 + area * 2.0 + b.h * 36, 900, 5200));
    b._d = { hp: maxHp, maxHp, stage: 0, ruinAge: 0, hits: 0, fxT: -9, lastSfx: -9 };
    b._roofY = null;
    if (b.col) b.col.h = b.h;
  }
  D.reset = function () {
    D.list = City.buildings;
    for (const b of City.buildings) initBuilding(b);
    D.c4s.length = 0;
    D.geoVersion++;
  };

  // ---------------------------------------------------------------- 피해/단계 전환
  function setStage(b, s, opts) {
    const d = b._d; if (!d || d.stage >= s) return;
    const cx = (b.x0 + b.x1) / 2, cz = (b.z0 + b.z1) / 2;
    const w = b.x1 - b.x0, dp = b.z1 - b.z0;
    const p = G.player;
    const dPlayer = p ? U.dist(p.inCar ? p.inCar.x : p.x, p.inCar ? p.inCar.z : p.z, cx, cz) : 999;
    d.stage = s;
    D.geoVersion++;
    if (s === 1) {
      if (G.t - d.lastSfx > 0.25) { d.lastSfx = G.t; Audio.play('shatter', { vol: U.clamp(1 - dPlayer / 70, 0.12, 0.75) }); Audio.play('crack', { vol: U.clamp(1 - dPlayer / 70, 0.1, 0.6) }); }
      glassBurst(b, 18);
      dustCloud(b, 4, false);
      if (b.name) Game.toast('🧱 ' + b.name + ' 외벽 파손 — 유리창이 깨지고 균열이 번진다', 'warn');
    } else if (s === 2) {
      d.ruinAge = 0;
      Audio.play('collapse', { vol: U.clamp(1 - dPlayer / 95, 0.15, 0.95) });
      Game.shakeCam(U.clamp(1 - dPlayer / 65, 0, 0.85));
      concreteChunks(b, 20, 6);
      dustCloud(b, 14, false);
      ringFx(cx, 0.4, cz, 1.5, Math.max(w, dp) * 1.5, [0.85, 0.82, 0.75], 0.6);
      // 충돌 박스: 무너진 높이만큼 낮춤
      const partH = Math.max(4, b.h * 0.4);
      if (b.col) b.col.h = partH;
      b._roofY = partH;
      Game.panicNear(cx, cz, 58, cx, cz);
      Game.addWanted(1, '건물 붕괴');
      if (VC6.Story && VC6.Story.addFire) {
        for (let k = 0; k < 2; k++) VC6.Story.addFire(cx + U.rand(-w * 0.24, w * 0.24), cz + U.rand(-dp * 0.24, dp * 0.24), Math.min(4.2, 1.8 + Math.min(w, dp) * 0.1), 13);
      }
      Game.toast('🏚️ ' + (b.name || '건물') + ' 외벽 붕괴! 불길과 연기가 치솟는다', 'warn');
    } else if (s === 3) {
      d.hp = 0; d.ruinAge = 0;
      Audio.play('collapse', { vol: U.clamp(1 - dPlayer / 110, 0.15, 1) });
      Audio.play('bigboom', { vol: U.clamp(1 - dPlayer / 90, 0.1, 0.85) });
      Game.shakeCam(U.clamp(1 - dPlayer / 70, 0, 1.05));
      concreteChunks(b, 34, 8);
      dustCloud(b, 26, true);
      ringFx(cx, 0.35, cz, 1.5, Math.max(w, dp) * 2.2, [0.9, 0.86, 0.78], 0.8);
      ringFx(cx, 0.3, cz, 0.8, Math.max(w, dp) * 1.3, [1, 0.85, 0.6], 0.42);
      // 잔해 위를 걸어 다닐 수 있게 충돌 박스·바닥 높이 변경
      if (b.col) b.col.h = 0.3;
      b._roofY = 0.56;
      // 건물 안/주변의 인물·차량 피해
      for (const q of G.people) {
        if (!q.alive || q.kind === 'driver') continue;
        if (q.x >= b.x0 - 0.6 && q.x <= b.x1 + 0.6 && q.z >= b.z0 - 0.6 && q.z <= b.z1 + 0.6) Game.applyDamagePerson(q, 140, opts && opts.by === 'player' ? 'player' : 'boom');
      }
      for (const v of G.vehicles) {
        if (v.dead) continue;
        if (v.x >= b.x0 - 1 && v.x <= b.x1 + 1 && v.z >= b.z0 - 1 && v.z <= b.z1 + 1) Game.damageVehicle(v, 170, 'boom');
      }
      if (p && !p.dead && !(VC6.Interior && VC6.Interior.isInside && VC6.Interior.isInside())) {
        const px = p.inCar ? p.inCar.x : p.x, pz = p.inCar ? p.inCar.z : p.z;
        if (px >= b.x0 - 1 && px <= b.x1 + 1 && pz >= b.z0 - 1 && pz <= b.z1 + 1) Game.applyPlayerDamage(72, cx, cz);
      }
      Game.panicNear(cx, cz, 72, cx, cz);
      Game.addWanted(2, '건물 붕괴', true);
      if (VC6.Story && VC6.Story.addFire) {
        VC6.Story.addFire(cx + U.rand(-w * 0.25, w * 0.25), cz + U.rand(-dp * 0.25, dp * 0.25), Math.min(4.4, 2 + Math.min(w, dp) * 0.1), 16);
      }
      Game.toast('💥 ' + (b.name || '건물') + ' 완전 붕괴! 잔해가 깔렸다', 'warn');
    }
  }
  D.setStage = setStage;

  D.hitBuilding = function (b, dmg, hx, hz, opts) {
    if (!b || !b._d) return;
    const d = b._d;
    if (d.stage >= 3) {
      // 이미 잔해: 가끔 먼지 퍼프만
      if (hx != null && G.t - d.fxT > 0.2 && G.fx.length < 600) { d.fxT = G.t; addFx({ x: hx, y: 0.5, z: hz, vx: U.rand(-1, 1), vy: U.rand(0.4, 1.2), vz: U.rand(-1, 1), life: 0.6, max: 0.6, size: 0.5, color: [0.62, 0.6, 0.58], kind: 'smoke', grav: -0.3 }); }
      return;
    }
    if (!(dmg > 0)) return;
    d.hp -= dmg; d.hits++;
    if (hx != null && G.t - d.fxT > 0.05 && G.fx.length < 600) {
      d.fxT = G.t;
      const yy = opts && opts.y != null ? Math.min(Math.max(0.4, opts.y), Math.max(1.5, b.h * 0.85)) : (1.0 + Math.random() * Math.min(6, b.h * 0.5));
      const fire = opts && opts.fire;
      for (let i = 0; i < 3; i++) {
        addFx({
          x: hx + U.rand(-0.4, 0.4), y: yy + U.rand(-0.3, 0.3), z: hz + U.rand(-0.4, 0.4),
          vx: U.rand(-1.6, 1.6), vy: U.rand(0.5, 2), vz: U.rand(-1.6, 1.6),
          life: U.rand(0.4, 0.8), max: 0.8, size: U.rand(0.18, 0.42),
          color: fire ? [1, 0.55, 0.2] : [0.74, 0.72, 0.68], kind: 'smoke', grav: -0.4
        });
      }
      if (Math.random() < 0.45) addFx({ x: hx, y: yy, z: hz, vx: U.rand(-3, 3), vy: U.rand(1, 3), vz: U.rand(-3, 3), life: 0.9, max: 0.9, size: U.rand(0.07, 0.16), color: [0.62, 0.6, 0.58], kind: 'debris', grav: 16, rx: Math.random() * 6, ry: Math.random() * 6, rz: Math.random() * 6, spin: U.rand(5, 12) });
    }
    const ratio = d.hp / d.maxHp;
    if (d.stage < 1 && ratio <= 0.68) setStage(b, 1, opts);
    if (d.stage < 2 && ratio <= 0.32) setStage(b, 2, opts);
    if (d.hp <= 0) setStage(b, 3, opts);
  };

  // 폭발 반경 안의 건물들에 피해 (거리 감쇠)
  D.blastDamage = function (x, z, radius, dmg, by) {
    if (!(dmg > 0)) return 0;
    let hit = 0;
    for (const b of City.buildings) {
      const d = b._d; if (!d || d.stage >= 3) continue;
      const dx = Math.max(b.x0 - x, 0, x - b.x1), dz = Math.max(b.z0 - z, 0, z - b.z1);
      const dist = Math.hypot(dx, dz);
      if (dist > radius) continue;
      const fall = 1 - dist / radius;
      D.hitBuilding(b, dmg * (0.22 + 0.78 * fall), x + Math.max(b.x0 - x, Math.min(0, x - b.x1)), z + Math.max(b.z0 - z, Math.min(0, z - b.z1)), { by, fire: false });
      hit++;
    }
    return hit;
  };

  // ---------------------------------------------------------------- 대형 폭발 (로켓·유탄·C4)
  D.explosion = function (x, y, z, o) {
    o = o || {};
    const radius = o.radius || 9, dmg = o.dmg || 150;
    const structDmg = o.structDmg != null ? o.structDmg : dmg * 4;
    const by = o.by || 'player', big = !!o.big;
    const p = G.player;
    const inInt = !!(VC6.Interior && VC6.Interior.isInside && VC6.Interior.isInside());
    const pxx = p ? (p.inCar ? p.inCar.x : p.x) : 0, pzz = p ? (p.inCar ? p.inCar.z : p.z) : 0;
    const d0 = inInt ? 999 : Math.hypot(pxx - x, pzz - z);
    // ---- 시각: 거대 폭발구 · 충격파 · 화염 · 파편 · 연기 ----
    addFx({ x, y: y + 0.5, z, vx: 0, vy: 0, vz: 0, life: 0.22, max: 0.22, size: big ? 8.2 : 5.0, color: [1, 0.95, 0.68], kind: 'glow', grav: 0 });
    addFx({ x, y: y + 0.9, z, vx: 0, vy: 0.8, vz: 0, life: 0.46, max: 0.46, size: big ? 6.0 : 3.5, color: [1, 0.56, 0.18], kind: 'glow', grav: -0.8 });
    if (big) addFx({ x, y: y + 1.4, z, vx: 0, vy: 1.4, vz: 0, life: 0.62, max: 0.62, size: 8.5, color: [1, 0.42, 0.12], kind: 'glow', grav: -1.1 });
    const nP = big ? 36 : 20;
    for (let i = 0; i < nP; i++) {
      const a = (i / nP) * Math.PI * 2 + Math.random() * 0.3, sp = (big ? 15 : 9) * U.rand(0.4, 1.1);
      addFx({ x, y: y + 0.4, z, vx: Math.cos(a) * sp, vy: U.rand(1, big ? 9 : 6), vz: Math.sin(a) * sp, life: U.rand(0.4, 0.8), max: 0.8, size: U.rand(0.35, 0.8), color: i % 3 === 0 ? [1, 0.85, 0.42] : [1, 0.5, 0.16], kind: 'glow', grav: 5 });
    }
    const nS = big ? 24 : 12;
    for (let i = 0; i < nS; i++) {
      const a = Math.random() * Math.PI * 2, sp = U.rand(0.8, big ? 5 : 3.4);
      addFx({ x: x + U.rand(-1, 1), y: y + U.rand(0.4, 1.6), z: z + U.rand(-1, 1), vx: Math.cos(a) * sp, vy: U.rand(1.2, big ? 4.2 : 3), vz: Math.sin(a) * sp, life: U.rand(1.4, big ? 2.8 : 2.2), max: 2.8, size: U.rand(1.4, big ? 3.4 : 2.4), color: big ? [0.22, 0.19, 0.19] : [0.3, 0.27, 0.26], kind: 'smoke', grav: -0.8 });
    }
    ringFx(x, 0.28, z, 1.0, radius * 2.1, [1, 0.78, 0.45], big ? 0.62 : 0.48);
    if (big) ringFx(x, 0.24, z, 0.8, radius * 1.25, [1, 0.95, 0.78], 0.34);
    // 파편
    const nD = big ? 26 : 12;
    for (let i = 0; i < nD; i++) {
      const a = Math.random() * Math.PI * 2, sp = (big ? 13 : 8) * U.rand(0.4, 1.15);
      addFx({ x, y: y + 0.3, z, vx: Math.cos(a) * sp, vy: U.rand(2, big ? 10 : 6.5), vz: Math.sin(a) * sp, life: U.rand(1.0, 1.9), max: 1.9, size: U.rand(0.14, big ? 0.42 : 0.3), color: [0.58, 0.56, 0.55], kind: 'debris', grav: 16, rx: Math.random() * 6, ry: Math.random() * 6, rz: Math.random() * 6, spin: U.rand(4, 12) });
    }
    // ---- 소리 · 화면 흔들림 ----
    Audio.play(big ? 'bigboom' : 'explosion', { vol: U.clamp(1 - d0 / 120, 0.15, 1) });
    Game.shakeCam(U.clamp(1 - d0 / (big ? 70 : 55), 0, big ? 1.1 : 0.85));
    // ---- 인물 · 차량 피해 ----
    for (const q of G.people) {
      if (!q.alive || q.kind === 'driver') continue;
      const d = U.dist(q.x, q.z, x, z);
      if (d < radius) {
        Game.applyDamagePerson(q, dmg * (1 - d / (radius + 1.5)) + 12, by === 'player' ? 'player' : 'boom');
        q.panicT = Math.max(q.panicT || 0, 5);
      }
    }
    for (const v of G.vehicles) {
      if (v.dead) continue;
      const d = U.dist(v.x, v.z, x, z);
      if (d < radius + 1.5) Game.damageVehicle(v, dmg * (1 - d / (radius + 3)) + 15, by === 'player' ? 'player' : 'boom');
    }
    // ---- 거리 소품 (가로등·신호등·소화전·주유기·야자수·전봇대·바리케이드 등) ----
    const SB = VC6.Sandbox;
    if (SB && SB.props) {
      for (const pr of SB.props) {
        if (pr.down) continue;
        const d = U.dist(pr.x, pr.z, x, z);
        if (d < radius) SB.hitProp(pr, dmg * (0.35 + 0.65 * (1 - d / radius)), by, pr.x, pr.z);
      }
    }
    // ---- 건물 피해 ----
    D.blastDamage(x, z, radius + 2, structDmg, by);
    // ---- 불길 ----
    if (o.fire && VC6.Story && VC6.Story.addFire) VC6.Story.addFire(x, z, Math.max(2.4, radius * 0.32), big ? 12 : 8);
    // ---- 플레이어 피해 ----
    if (!inInt && p && !p.dead) {
      if (d0 < radius) Game.applyPlayerDamage(dmg * (1 - d0 / (radius + 2)) * (big ? 0.6 : 0.45), x, z);
      else if (p.inCar && d0 < radius + 2.5) Game.applyPlayerDamage(dmg * 0.16 * (1 - d0 / (radius + 6)), x, z);
    }
    // ---- NPC 대피·신고 + 수배 ----
    Game.panicNear(x, z, Math.max(36, radius * 3), x, z);
    if (by === 'player') Game.addWanted(1, big ? '중화기 폭발' : '폭발물');
  };

  // ---------------------------------------------------------------- C4 원격 폭탄
  D.placeC4 = function (px2, pz2, dir) {
    const p = G.player;
    let x = px2 + Math.cos(dir) * 1.7, z = pz2 + Math.sin(dir) * 1.7, y = 0.35, bId = -1;
    if (Game.rayColliders) {
      const rc = Game.rayColliders(px2, pz2, px2 + Math.cos(dir) * 14, pz2 + Math.sin(dir) * 14);
      if (rc && rc.rc && (rc.rc.h == null || rc.rc.h >= 0.35)) {
        x = px2 + Math.cos(dir) * 14 * rc.t; z = pz2 + Math.sin(dir) * 14 * rc.t; y = 1.3; bId = rc.rc.b ? rc.rc.b.id : -1;
        // 벽에서 살짝 앞으로
        x -= Math.cos(dir) * 0.25; z -= Math.sin(dir) * 0.25;
      }
    }
    if (D.c4s.length > 7) D.c4s.shift();
    D.c4s.push({ x, z, y, bId, t: G.t });
    Game.toast('🧨 C4 설치 (' + D.c4s.length + '개) — R(재장전)로 폭파!', 'info');
    if (G.t - (D._c4PanicT || -9) > 4) { D._c4PanicT = G.t; Game.panicNear(p.x, p.z, 16, p.x, p.z); }
    return true;
  };
  D.detonateC4 = function () {
    if (!D.c4s.length) { Game.toast('🧨 설치된 C4가 없다 — C4를 먼저 설치하라', 'info'); return 0; }
    const list = D.c4s.splice(0, D.c4s.length);
    for (let i = 0; i < list.length; i++) {
      const c = list[i];
      setTimeout(() => {
        if (!G.started) return;
        D.explosion(c.x, c.y, c.z, { radius: 10, dmg: 240, structDmg: 760, by: 'player', big: true, fire: true });
      }, i * 140);
    }
    return list.length;
  };

  // ---------------------------------------------------------------- 복구 / 일괄 붕괴
  D.repairAll = function () {
    let n = 0;
    for (const b of City.buildings) {
      const d = b._d; if (!d) continue;
      if (d.stage > 0) n++;
      d.hp = d.maxHp; d.stage = 0; d.ruinAge = 0; d.hits = 0;
      if (b.col) b.col.h = b.h;
      b._roofY = null;
    }
    D.geoVersion++;
    D.c4s.length = 0;
    if (G.fires) G.fires.length = 0;
    if (G.projectiles) G.projectiles.length = 0;
    const SB = VC6.Sandbox;
    if (SB && SB.props) {
      for (const pr of SB.props) {
        pr.down = false; pr.tilt = 0; pr.tiltA = 0; pr.hp = pr.maxHp; pr.respawnT = 0;
        if (pr.kind === 'hydrant') pr.geyser = 0;
      }
    }
    if (SB && SB.state && SB.state.geysers) SB.state.geysers.length = 0;
    // 잔해 파티클 정리
    for (let i = G.fx.length - 1; i >= 0; i--) { if (G.fx[i].kind === 'debris') G.fx.splice(i, 1); }
    Game.toast('🏗 도시 복구 완료 — 건물 ' + n + '채 원상복구', 'good');
    return n;
  };
  D.collapseNear = function (x, z, r) {
    let n = 0;
    for (const b of City.buildings) {
      const d = b._d; if (!d || d.stage >= 3) continue;
      const cx = (b.x0 + b.x1) / 2, cz = (b.z0 + b.z1) / 2;
      if (U.dist(cx, cz, x, z) > (r || 55)) continue;
      d.hp = 0;
      if (d.stage < 1) setStage(b, 1, { by: 'player' });
      if (d.stage < 2) setStage(b, 2, { by: 'player' });
      setStage(b, 3, { by: 'player' });
      n++;
    }
    return n;
  };

  // ---------------------------------------------------------------- 매 프레임 갱신
  let smokeTick = 0;
  D.update = function (dt) {
    // 1) 무너진 건물의 연기·불티 (플레이어 근처만, 예산 제한)
    smokeTick += dt;
    if (smokeTick > 0.09) {
      smokeTick = 0;
      const p = G.player; if (!p || G.fx.length > 560) return;
      const px2 = p.inCar ? p.inCar.x : p.x, pz2 = p.inCar ? p.inCar.z : p.z;
      for (const b of City.buildings) {
        const d = b._d; if (!d || d.stage < 1) continue;
        d.ruinAge = (d.ruinAge || 0) + 0.09;
        const cx = (b.x0 + b.x1) / 2, cz = (b.z0 + b.z1) / 2;
        const dist = U.dist(px2, pz2, cx, cz);
        if (dist > 150) continue;
        const w = b.x1 - b.x0, dp = b.z1 - b.z0;
        const young = d.stage === 3 ? d.ruinAge < 40 : true;
        if (d.stage >= 2 && young) {
          // 기둥처럼 피어오르는 검은 연기
          if (Math.random() < 0.55) {
            addFx({
              x: cx + U.rand(-w * 0.36, w * 0.36), y: U.rand(1.5, Math.min(b.h, 18) * 0.75 + 2), z: cz + U.rand(-dp * 0.36, dp * 0.36),
              vx: U.rand(-0.5, 0.5), vy: U.rand(1.2, 2.6), vz: U.rand(-0.5, 0.5),
              life: U.rand(1.8, 3.2), max: 3.2, size: U.rand(1.6, 3.4), color: [0.2, 0.18, 0.18], kind: 'smoke', grav: -0.6
            });
          }
          // 이글거리는 불티
          if ((d.stage === 2 || d.ruinAge < 18) && Math.random() < 0.3) {
            addFx({ x: cx + U.rand(-w * 0.3, w * 0.3), y: U.rand(0.5, 4), z: cz + U.rand(-dp * 0.3, dp * 0.3), vx: U.rand(-0.6, 0.6), vy: U.rand(1.5, 3.5), vz: U.rand(-0.6, 0.6), life: U.rand(0.5, 0.9), max: 0.9, size: U.rand(0.35, 0.7), color: [1, 0.52, 0.16], kind: 'glow', grav: -0.4 });
          }
        }
        // 잔해에서 피어오르는 옅은 먼지 (최근 붕괴)
        if (d.stage === 3 && d.ruinAge < 14 && Math.random() < 0.25) {
          addFx({ x: cx + U.rand(-w * 0.45, w * 0.45), y: 0.6, z: cz + U.rand(-dp * 0.45, dp * 0.45), vx: U.rand(-0.6, 0.6), vy: U.rand(0.5, 1.3), vz: U.rand(-0.6, 0.6), life: U.rand(1.2, 2.2), max: 2.2, size: U.rand(1.0, 2.2), color: [0.66, 0.64, 0.62], kind: 'smoke', grav: -0.3 });
        }
      }
      // 2) 화염이 건물에 옮겨붙음
      for (const f of (G.fires || [])) {
        for (const b of City.buildings) {
          const d = b._d; if (!d || d.stage >= 3) continue;
          if (f.x < b.x0 - 2 || f.x > b.x1 + 2 || f.z < b.z0 - 2 || f.z > b.z1 + 2) continue;
          D.hitBuilding(b, 20 * 0.09 * Math.min(1, f.r / 3), f.x, f.z, { fire: true });
        }
      }
    }
  };

  // ---------------------------------------------------------------- 훅
  const origInit = Game.initWorld;
  Game.initWorld = function () {
    origInit.apply(Game, arguments);
    try { D.reset(); } catch (e) { console.warn('destruct reset', e); }
  };
  const origUpdate = Game.update;
  Game.update = function (dt) {
    origUpdate.apply(Game, arguments);
    if (!G.started || G.paused || G.uiLock) return;
    try { D.update(Math.min(dt || 0.016, 0.05)); } catch (e) { console.error('destruct update:', e); }
  };
  const origReload = Game.startReload;
  Game.startReload = function () {
    const p = G.player;
    if (p && VC6.WEAPONS && VC6.WEAPONS[p.weapon] && VC6.WEAPONS[p.weapon].id === 'c4') { D.detonateC4(); return; }
    return origReload.apply(Game, arguments);
  };

  // ---------------------------------------------------------------- 디버그 훅
  D.debug = {
    count: () => City.buildings.length,
    state: () => ({
      geoVersion: D.geoVersion,
      destroyed: City.buildings.filter((b) => b._d && b._d.stage >= 3).length,
      damaged: City.buildings.filter((b) => b._d && b._d.stage >= 1 && b._d.stage < 3).length,
      c4: D.c4s.length,
      list: City.buildings.filter((b) => b._d && b._d.stage > 0).map((b) => ({ id: b.id, name: b.name, stage: b._d.stage, hp: Math.round(b._d.hp), maxHp: b._d.maxHp }))
    }),
    find: (name) => City.buildings.findIndex((b) => (b.name || '').toLowerCase().indexOf(String(name).toLowerCase()) >= 0),
    info: (i) => { const b = City.buildings[i]; return b ? { id: b.id, name: b.name, x0: b.x0, x1: b.x1, z0: b.z0, z1: b.z1, h: b.h, hp: Math.round(b._d.hp), maxHp: b._d.maxHp, stage: b._d.stage, colH: b.col ? b.col.h : null, roofY: b._roofY } : null; },
    hit: (i, dmg) => { const b = City.buildings[i]; if (!b) return null; D.hitBuilding(b, dmg == null ? 100 : dmg, (b.x0 + b.x1) / 2, (b.z0 + b.z1) / 2, { by: 'debug', y: 2 }); return { hp: Math.round(b._d.hp), stage: b._d.stage }; },
    destroy: (i) => { const b = City.buildings[i]; if (!b) return null; D.hitBuilding(b, 999999, (b.x0 + b.x1) / 2, (b.z0 + b.z1) / 2, { by: 'debug' }); return { hp: Math.round(b._d.hp), stage: b._d.stage }; },
    collapseAt: (x, z, r) => D.collapseNear(x, z, r),
    repair: () => D.repairAll(),
    explode: (x, y, z, o) => { D.explosion(x, y || 1, z, o || {}); return true; },
    placeC4: () => { const p = G.player; return D.placeC4(p.x, p.z, p.aimDir); },
    detonateC4: () => D.detonateC4(),
    propInfo: (kind) => { const SB = VC6.Sandbox; if (!SB || !SB.props) return []; return SB.props.filter((x) => x.kind === kind).map((x) => ({ x: Math.round(x.x * 10) / 10, z: Math.round(x.z * 10) / 10, down: !!x.down, hp: Math.round(x.hp) })); }
  };
})();
