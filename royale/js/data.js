/* 크라운 로얄 : 아레나 — 게임 데이터 (Lv.11 토너먼트 스탠다드 공식 수치 · 카드 19종 · 아레나 · 덱)
   수치 출처: RoyaleTools Lv.11 카드 스탯(2026-12-16 기준) · ClashRoyale.wiki 크라운 타워 표 · Clash Royale Wiki(2v2 트윈 킹 타워)
   - 속도: 공식 내부값(Medium 60 기준) 비율 그대로 → Slow 45 = 0.75, Medium 60 = 1.0, Fast 90 = 1.5, Very Fast 120 = 2.0 타일/초
   - 범위·반경·체력·공격력·공격 속도·첫 공격(first hit)·배치 시간(1.0s) 모두 공식 Lv.11 값 */
(function () {
  const RY = (window.RY = window.RY || {});

  RY.C = {
    LEVEL: 11,
    W: 18, H: 32,
    RIVER_Y: 16, RIVER_HALF: 0.95, BRIDGE_W: 2.4, BRIDGES: [4.5, 13.5],
    REGULAR: 180, OVERTIME: 120,
    ELIXIR_MAX: 10, ELIXIR_START: 5,
    // 공식 엘릭서 생성 간격(초 / 1엘릭서)
    //   정규 0~2분 x1 (2.8s) · 2~3분 x2 (1.4s) / 연장 3~4분 x2 (1.4s) · 4~5분 x3 (0.9s)
    //   2v2는 더 느리게: x1 3.6s · x2 1.8s · x3 1.2s
    ELIXIR_PERIOD: {
      '1v1': { 1: 2.8, 2: 1.4, 3: 0.9 },
      '2v2': { 1: 3.6, 2: 1.8, 3: 1.2 },
    },
    ELIXIR_BASE: 2.8, ELIXIR_DOUBLE: 1.4, ELIXIR_TRIPLE: 0.9,
    DEPLOY_TIME: 1.0,
    KING_ACTIVATE: 0.7, // 각성 후 첫 포탄까지 대기(조준 3.3s + 발사 0.7s 중 발사 대기분)
    teamColor: ['#3b82f6', '#ef4444'],
    teamDark: ['#1d4ed8', '#b91c1c'],
    teamLight: ['#93c5fd', '#fca5a5'],
    teamName: ['블루', '레드'],
  };

  RY.elixirPeriod = function (mode, mult) {
    const t = RY.C.ELIXIR_PERIOD[mode === '2v2' ? '2v2' : '1v1'];
    return t[mult] || t[1];
  };

  /* 이동 속도 라벨 (공식 내부값 기준) */
  RY.SPEED_LABEL = function (v) {
    if (v <= 0.55) return '매우 느림 (30)';
    if (v <= 0.85) return '느림 (45)';
    if (v <= 1.25) return '보통 (60)';
    if (v <= 1.75) return '빠름 (90)';
    return '매우 빠름 (120)';
  };

  /* ---------- 카드 정의 ----------
     kind: 'troop' | 'spell' | 'building'
     targets: 'ground' | 'both' | 'buildings'
     role: 대표 별칭, desc: 설명
     pal: 유닛 그리기 색상 팔레트
     firstHit: 첫 공격 딜레이(초), sight: 시야(타일), projSpeed: 투사체 속도(타일/초)
     towerDmg: 주문의 크라운 타워 피해(공식 Lv.11), towerFactor = towerDmg / dmg
  */
  const CARDS = (RY.CARDS = {
    knight: {
      id: 'knight', name: '기사', cost: 3, kind: 'troop', role: '근접 탱커',
      desc: '튼튼한 갑옷의 근접 전사. 앞에서 적을 막아 준다.',
      hp: 1766, dmg: 202, hs: 1.2, range: 1.2, speed: 1.0, firstHit: 0.5, sight: 5.5, targets: 'ground',
      deployTime: 1.0, r: 0.45, mass: 6, scale: 1.0, weapon: 'sword', shield: true,
      pal: { skin: '#f2c79b', cloth: '#9aa7b8', accent: '#3b82f6', metal: '#cfd8e6', hair: '#5b4636' },
    },
    archers: {
      id: 'archers', name: '궁수', cost: 3, kind: 'troop', role: '원거리 대공', count: 2, spread: 0.75,
      desc: '두 명의 궁수가 화살로 지상과 공중을 모두 노린다.',
      hp: 304, dmg: 112, hs: 0.9, range: 5.0, speed: 1.0, firstHit: 0.5, sight: 5.5, targets: 'both',
      deployTime: 1.0, r: 0.36, mass: 3, scale: 0.88, weapon: 'bow', proj: 'arrow', projSpeed: 6,
      pal: { skin: '#f2c79b', cloth: '#3f8f5a', accent: '#3b82f6', metal: '#c9d2df', hair: '#e8c06a' },
    },
    giant: {
      id: 'giant', name: '자이언트', cost: 5, kind: 'troop', role: '건물 우선 탱커',
      desc: '거대한 몸집으로 건물만 노리는 탱커. 뒤에 지원이 필요하다.',
      hp: 3968, dmg: 253, hs: 1.5, range: 1.2, speed: 0.75, firstHit: 0.5, sight: 7.5, targets: 'buildings',
      deployTime: 1.0, r: 0.75, mass: 18, scale: 1.42, weapon: 'fist',
      pal: { skin: '#f0b78a', cloth: '#b0703c', accent: '#3b82f6', metal: '#c99a5b', hair: '#d2762c' },
    },
    skarmy: {
      id: 'skarmy', name: '해골 군대', cost: 3, kind: 'troop', role: '물량 지상', count: 15, spread: 1.35,
      desc: '열다섯 마리 해골이 한꺼번에 달려든다. 범위 공격에 약하다.',
      hp: 81, dmg: 81, hs: 1.1, range: 0.5, speed: 1.5, firstHit: 0.5, sight: 5.5, targets: 'ground',
      deployTime: 1.0, r: 0.26, mass: 1, scale: 0.78, weapon: 'bone',
      pal: { skin: '#f1f3f6', cloth: '#d7dce4', accent: '#3b82f6', metal: '#e8ecf2', hair: '#e8ecf2' },
    },
    minipekka: {
      id: 'minipekka', name: '미니 P.E.K.K.A', cost: 4, kind: 'troop', role: '고화력 단타',
      desc: '한 방이 무거운 강철 기사. 탱커를 순식간에 녹인다.',
      hp: 1390, dmg: 755, hs: 1.6, range: 0.8, speed: 1.5, firstHit: 0.5, sight: 5.5, targets: 'ground',
      deployTime: 1.0, r: 0.45, mass: 4, scale: 1.08, weapon: 'blade',
      pal: { skin: '#5a6478', cloth: '#2f3a4f', accent: '#7dd3fc', metal: '#7b8799', hair: '#1f2937' },
    },
    babydragon: {
      id: 'babydragon', name: '베이비 드래곤', cost: 4, kind: 'troop', role: '비행 범위 딜',
      desc: '하늘을 나는 아기 드래곤. 불꽃으로 범위 공격을 한다.',
      hp: 1152, dmg: 168, hs: 1.5, range: 3.5, speed: 1.5, firstHit: 0.3, sight: 5.5, targets: 'both',
      deployTime: 1.0, fly: true, splash: 1.5, r: 0.5, mass: 5, scale: 1.05, weapon: 'flame', proj: 'fire', projSpeed: 5,
      pal: { skin: '#4ade80', cloth: '#16a34a', accent: '#3b82f6', metal: '#bbf7d0', hair: '#f97316' },
    },
    hog: {
      id: 'hog', name: '호그 라이더', cost: 4, kind: 'troop', role: '강 도약 건물 우선',
      desc: '멧돼지를 타고 강을 뛰어넘어 타워만 노린다. 빠르고 강력하다.',
      hp: 1697, dmg: 317, hs: 1.6, range: 0.8, speed: 2.0, firstHit: 0.6, sight: 9.5, targets: 'buildings',
      deployTime: 1.0, jumpRiver: true, r: 0.58, mass: 4, scale: 1.08, weapon: 'hammer', rider: true,
      pal: { skin: '#c98a5c', cloth: '#e7b06a', accent: '#3b82f6', metal: '#9b6b43', hair: '#3b2a1e' },
    },
    wizard: {
      id: 'wizard', name: '마법사', cost: 5, kind: 'troop', role: '광역 화염',
      desc: '불덩이를 던져 지상·공중 무리를 한 번에 쓸어 버린다.',
      hp: 755, dmg: 304, hs: 1.4, range: 5.5, speed: 1.0, firstHit: 0.5, sight: 5.5, targets: 'both',
      deployTime: 1.0, splash: 1.5, r: 0.45, mass: 5, scale: 1.0, weapon: 'staff', proj: 'fire', projSpeed: 6,
      pal: { skin: '#f2c79b', cloth: '#7c3aed', accent: '#3b82f6', metal: '#c084fc', hair: '#f97316' },
    },
    valkyrie: {
      id: 'valkyrie', name: '발키리', cost: 4, kind: 'troop', role: '주변 360° 회전 베기',
      desc: '도끼를 휘둘러 주변의 모든 지상 적을 베어 낸다.',
      hp: 1907, dmg: 266, hs: 1.5, range: 1.2, speed: 1.0, firstHit: 0.1, sight: 5.5, targets: 'ground',
      deployTime: 1.0, splash: 2.0, splashSelf: true, r: 0.5, mass: 5, scale: 1.05, weapon: 'axe', shield: false,
      pal: { skin: '#f2c79b', cloth: '#e07a3f', accent: '#3b82f6', metal: '#d6dde8', hair: '#f59e0b' },
    },
    musketeer: {
      id: 'musketeer', name: '머스킷병', cost: 4, kind: 'troop', role: '장거리 대공 단타',
      desc: '사거리가 긴 총으로 지상·공중을 정확히 저격한다.',
      hp: 721, dmg: 217, hs: 1.0, range: 6.0, speed: 1.0, firstHit: 0.7, sight: 6.0, targets: 'both',
      deployTime: 1.0, r: 0.42, mass: 5, scale: 0.98, weapon: 'musket', proj: 'bullet', projSpeed: 10,
      pal: { skin: '#f2c79b', cloth: '#a855f7', accent: '#3b82f6', metal: '#d6dde8', hair: '#7c4a21' },
    },
    speargoblins: {
      id: 'speargoblins', name: '스피어 고블린', cost: 2, kind: 'troop', role: '저코 원거리', count: 3, spread: 0.75,
      desc: '창을 던지는 고블린 셋. 싸게 대공과 견제를 맡는다.',
      hp: 133, dmg: 81, hs: 1.6, range: 5.0, speed: 2.0, firstHit: 0.5, sight: 5.5, targets: 'both',
      deployTime: 1.0, r: 0.3, mass: 1, scale: 0.85, weapon: 'spear', proj: 'spear', projSpeed: 5, goblin: true,
      pal: { skin: '#6ee7a0', cloth: '#2f7a4a', accent: '#3b82f6', metal: '#cbd5e1', hair: '#14532d' },
    },
    minions: {
      id: 'minions', name: '미니언', cost: 3, kind: 'troop', role: '비행 물량', count: 3, spread: 0.9,
      desc: '하늘을 나는 작은 악마 셋이 빠르게 달려든다.',
      hp: 230, dmg: 107, hs: 1.2, range: 2.5, speed: 1.5, firstHit: 0.5, sight: 5.5, targets: 'both',
      deployTime: 1.0, fly: true, r: 0.32, mass: 2, scale: 0.86, weapon: 'claw', proj: 'bullet', projSpeed: 10,
      pal: { skin: '#a78bfa', cloth: '#6d28d9', accent: '#3b82f6', metal: '#c4b5fd', hair: '#4c1d95' },
    },
    barbarians: {
      id: 'barbarians', name: '바바리안', cost: 5, kind: 'troop', role: '근접 다수 딜러', count: 5, spread: 1.2,
      desc: '다섯 명의 바바리안이 검을 들고 무리 지어 싸운다.',
      hp: 716, dmg: 192, hs: 1.4, range: 0.7, speed: 1.0, firstHit: 0.4, sight: 5.5, targets: 'ground',
      deployTime: 1.0, r: 0.4, mass: 4, scale: 1.0, weapon: 'sword', barb: true,
      pal: { skin: '#f2c79b', cloth: '#8d5b2f', accent: '#3b82f6', metal: '#d6dde8', hair: '#fbbf24' },
    },

    /* ---- 주문 ---- */
    fireball: {
      id: 'fireball', name: '파이어볼', cost: 4, kind: 'spell', role: '범위 주문',
      desc: '거대한 불덩이를 떨어뜨려 넓은 범위에 피해를 주고 밀쳐 낸다.',
      radius: 2.5, dmg: 688, towerDmg: 159, towerFactor: 159 / 688, delay: 0.85, knockTiles: 1.0, stun: 0,
    },
    arrows: {
      id: 'arrows', name: '화살', cost: 3, kind: 'spell', role: '저코 범위 주문',
      desc: '넓은 지역에 화살 세 차례를 쏟아부어 물량을 정리한다.',
      radius: 3.5, dmg: 366, waves: 3, waveGap: 0.12, towerDmg: 75, towerFactor: 75 / 366, delay: 0.7, knockTiles: 0, stun: 0,
    },
    zap: {
      id: 'zap', name: '감전 마법', cost: 2, kind: 'spell', role: '기절 주문',
      desc: '짧은 전격으로 피해를 주고 0.5초 동안 기절시킨다.',
      radius: 2.5, dmg: 192, towerDmg: 48, towerFactor: 48 / 192, delay: 0.22, knockTiles: 0, stun: 0.5,
    },
    rocket: {
      id: 'rocket', name: '로켓', cost: 6, kind: 'spell', role: '초고화력 주문',
      desc: '거대한 로켓으로 좁은 범위에 엄청난 피해를 준다.',
      radius: 2.0, dmg: 1484, towerDmg: 342, towerFactor: 342 / 1484, delay: 1.05, knockTiles: 1.8, stun: 0,
    },

    /* ---- 건물 ---- */
    cannon: {
      id: 'cannon', name: '대포', cost: 3, kind: 'building', role: '방어 건물',
      desc: '지상 적만 노리는 방어 건물. 건물 우선 적을 끌어들인다. 30초 뒤 사라진다.',
      hp: 824, dmg: 202, hs: 1.0, range: 5.5, speed: 0, firstHit: 0.9, sight: 5.5, targets: 'ground',
      deployTime: 1.0, r: 0.55, mass: 99, lifetime: 30, scale: 1.0, weapon: 'cannon', proj: 'cannon', projSpeed: 10,
      pal: { skin: '#8b6b4a', cloth: '#6b4f35', accent: '#3b82f6', metal: '#94a3b8', hair: '#3f2d1d' },
    },
    inferno: {
      id: 'inferno', name: '인페르노 타워', cost: 5, kind: 'building', role: '방어 건물 (탱커 킬러)',
      desc: '같은 대상을 오래 쏘면 불빔이 뜨거워진다: 43 → 158 → 847 (2초마다 단계 상승). 30초 뒤 사라진다.',
      hp: 1748, dmg: 43, hs: 0.4, range: 6.0, speed: 0, sight: 6.0, targets: 'both',
      deployTime: 1.0, r: 0.6, mass: 99, lifetime: 30, scale: 1.05, weapon: 'inferno', proj: 'beam',
      stages: [43, 158, 847], stageTime: 2.0, rampMax: 847, rampTime: 4.0,
      pal: { skin: '#64748b', cloth: '#334155', accent: '#3b82f6', metal: '#94a3b8', hair: '#f97316' },
    },
  });

  /* ---------- 레어리티 (카드 테두리 색: 일반 은회색 / 희귀 주황·금색 / 영웅 보라색) ---------- */
  const RARITY_MAP = {
    knight: 'common', archers: 'common', giant: 'common', skarmy: 'common', minions: 'common',
    speargoblins: 'common', barbarians: 'common', fireball: 'common', arrows: 'common', zap: 'common', cannon: 'common',
    minipekka: 'rare', hog: 'rare', wizard: 'rare', valkyrie: 'rare', musketeer: 'rare', inferno: 'rare', rocket: 'rare',
    babydragon: 'epic',
  };
  for (const id of Object.keys(CARDS)) CARDS[id].rarity = RARITY_MAP[id] || 'common';

  RY.CARD_LIST = Object.keys(CARDS);
  RY.DEFAULT_DECK = ['knight', 'archers', 'giant', 'fireball', 'arrows', 'musketeer', 'cannon', 'babydragon'];
  RY.PRESET_DECKS = {
    '균형 덱': RY.DEFAULT_DECK,
    '호그 사이클': ['hog', 'valkyrie', 'wizard', 'zap', 'cannon', 'speargoblins', 'minions', 'fireball'],
    '자이언트 푸시': ['giant', 'musketeer', 'minipekka', 'archers', 'arrows', 'minions', 'zap', 'knight'],
    '해골 물량': ['skarmy', 'barbarians', 'babydragon', 'speargoblins', 'arrows', 'valkyrie', 'fireball', 'knight'],
  };
  RY.AI_DECKS = {
    red1: ['hog', 'valkyrie', 'wizard', 'zap', 'cannon', 'speargoblins', 'minions', 'fireball'],
    red2: ['giant', 'musketeer', 'minipekka', 'archers', 'arrows', 'minions', 'zap', 'knight'],
    ally: ['knight', 'archers', 'hog', 'babydragon', 'musketeer', 'arrows', 'cannon', 'barbarians'],
  };

  /* ---------- 타워 능력치 (공식 Lv.11) ----------
     1v1: 프린세스 HP 3052 · DMG 109 · 0.8초 · 사거리 7.5 / 킹 HP 4824 · DMG 109 · 1.0초 · 사거리 7.0
     2v2: 프린세스 타워는 팀당 2개(1v1과 동일 수치), 트윈 킹 타워 HP 5789 · 대포 2문(각 DMG 100 · 1.0초 · 사거리 7.0) */
  RY.towerStats = function (mode) {
    const two = mode === '2v2';
    return {
      princess: { hp: 3052, dmg: 109, hs: 0.8, range: 7.5, r: 1.0, w: 2.0 },
      king: two
        ? { hp: 5789, dmg: 100, hs: 1.0, range: 7.0, r: 2.2, w: 4.9, cannons: 2 }
        : { hp: 4824, dmg: 109, hs: 1.0, range: 7.0, r: 1.35, w: 2.5, cannons: 1 },
    };
  };

  /* ---------- 아레나 타워 배치 ---------- */
  RY.towerLayout = function (mode) {
    const out = [];
    if (mode === '2v2') {
      // 2v2 공식: 각 팀 프린세스 타워 2개(좌/우 공유) + 뒤쪽 트윈 킹 타워(대포 2문)
      out.push({ team: 0, kind: 'princess', x: 4.5, y: 23.5, owner: 0 });
      out.push({ team: 0, kind: 'princess', x: 13.5, y: 23.5, owner: 1 });
      out.push({ team: 1, kind: 'princess', x: 4.5, y: 8.5, owner: 2 });
      out.push({ team: 1, kind: 'princess', x: 13.5, y: 8.5, owner: 3 });
      out.push({ team: 0, kind: 'king', x: 9, y: 27.8, owner: 0 });
      out.push({ team: 1, kind: 'king', x: 9, y: 4.2, owner: 2 });
    } else {
      out.push({ team: 0, kind: 'princess', x: 4.5, y: 23.5, owner: 0 });
      out.push({ team: 0, kind: 'princess', x: 13.5, y: 23.5, owner: 0 });
      out.push({ team: 1, kind: 'princess', x: 4.5, y: 8.5, owner: 1 });
      out.push({ team: 1, kind: 'princess', x: 13.5, y: 8.5, owner: 1 });
      out.push({ team: 0, kind: 'king', x: 9, y: 27.8, owner: 0 });
      out.push({ team: 1, kind: 'king', x: 9, y: 4.2, owner: 1 });
    }
    return out;
  };

  /* ---------- 카드 정보 화면용 스탯 행 (Lv.11 공식 수치) ---------- */
  const TARGET_TXT = { ground: '지상', both: '지상 · 공중', buildings: '건물만' };
  RY.cardStatRows = function (card) {
    if (!card) return [];
    const rows = [];
    if (card.kind === 'spell') {
      if (card.waves > 1) {
        rows.push(['피해', (card.dmg / card.waves) + ' × ' + card.waves + ' = ' + card.dmg]);
        rows.push(['크라운 타워 피해', (card.towerDmg / card.waves) + ' × ' + card.waves + ' = ' + card.towerDmg]);
      } else {
        rows.push(['피해', String(card.dmg)]);
        rows.push(['크라운 타워 피해', String(card.towerDmg)]);
      }
      rows.push(['범위 반경', card.radius + ' 타일']);
      if (card.stun) rows.push(['기절 시간', card.stun + '초']);
      if (card.knockTiles) rows.push(['넉백', card.knockTiles + ' 타일']);
      rows.push(['대상', '지상 · 공중']);
      return rows;
    }
    rows.push(['체력 HP', String(card.hp)]);
    if (card.stages) {
      rows.push(['공격력 (3단계)', card.stages.join(' → ')]);
      rows.push(['초당 피해 DPS', Math.round(card.stages[0] / card.hs) + ' → ' + Math.round(card.stages[1] / card.hs) + ' → ' + Math.round(card.stages[2] / card.hs)]);
      rows.push(['공격 속도', card.hs + '초']);
    } else {
      rows.push(['공격력', String(card.dmg)]);
      rows.push(['초당 피해 DPS', Math.round(card.dmg / card.hs) + (card.count > 1 ? ' × ' + card.count + ' = ' + Math.round(card.dmg * card.count / card.hs) : '')]);
      rows.push(['공격 속도', card.hs + '초']);
    }
    if (card.count > 1) rows.push(['개수', card.count + '명']);
    if (card.range != null) rows.push(['사거리', (card.kind === 'troop' && card.range < 1.5 ? '근접 ' : '') + card.range + ' 타일']);
    if (card.splash) rows.push(['스플래시 반경', card.splash + ' 타일' + (card.splashSelf ? ' (360°)' : '')]);
    if (card.speed) rows.push(['이동 속도', RY.SPEED_LABEL(card.speed)]);
    rows.push(['대상', TARGET_TXT[card.targets] || card.targets]);
    if (card.fly) rows.push(['비행', '예']);
    if (card.jumpRiver) rows.push(['강 도약', '예']);
    if (card.lifetime) rows.push(['지속 시간', card.lifetime + '초']);
    if (card.firstHit != null) rows.push(['첫 공격', card.firstHit + '초']);
    rows.push(['배치 시간', (card.deployTime != null ? card.deployTime : 1.0) + '초']);
    return rows;
  };

  /* ---------- 카드 아이콘/설명 헬퍼 ---------- */
  RY.cardById = (id) => CARDS[id];
})();
