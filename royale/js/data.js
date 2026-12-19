/* 크라운 로얄 : 아레나 — 게임 데이터 (카드 19종 · 아레나 · 덱) */
(function () {
  const RY = (window.RY = window.RY || {});

  RY.C = {
    W: 18, H: 32,
    RIVER_Y: 16, RIVER_HALF: 0.95, BRIDGE_W: 2.4, BRIDGES: [4.5, 13.5],
    REGULAR: 180, OVERTIME: 120,
    ELIXIR_BASE: 2.8, ELIXIR_DOUBLE: 1.4, ELIXIR_MAX: 10, ELIXIR_START: 5,
    DEPLOY_TIME: 1.0,
    teamColor: ['#3b82f6', '#ef4444'],
    teamDark: ['#1d4ed8', '#b91c1c'],
    teamLight: ['#93c5fd', '#fca5a5'],
    teamName: ['블루', '레드'],
  };

  /* ---------- 카드 정의 ----------
     kind: 'troop' | 'spell' | 'building'
     targets: 'ground' | 'both' | 'buildings'
     role: 대표 별칭, desc: 설명
     pal: 유닛 그리기 색상 팔레트
  */
  const CARDS = (RY.CARDS = {
    knight: {
      id: 'knight', name: '기사', cost: 3, kind: 'troop', role: '근접 탱커',
      desc: '튼튼한 갑옷의 근접 전사. 앞에서 적을 막아 준다.',
      hp: 700, dmg: 80, hs: 1.2, range: 0.8, speed: 1.05, targets: 'ground',
      r: 0.42, mass: 3, scale: 1.0, weapon: 'sword', shield: true,
      pal: { skin: '#f2c79b', cloth: '#9aa7b8', accent: '#3b82f6', metal: '#cfd8e6', hair: '#5b4636' },
    },
    archers: {
      id: 'archers', name: '궁수', cost: 3, kind: 'troop', role: '원거리 대공', count: 2, spread: 0.75,
      desc: '두 명의 궁수가 화살로 지상과 공중을 모두 노린다.',
      hp: 130, dmg: 44, hs: 1.15, range: 5.2, speed: 1.0, targets: 'both',
      r: 0.3, mass: 1, scale: 0.88, weapon: 'bow', proj: 'arrow',
      pal: { skin: '#f2c79b', cloth: '#3f8f5a', accent: '#3b82f6', metal: '#c9d2df', hair: '#e8c06a' },
    },
    giant: {
      id: 'giant', name: '자이언트', cost: 5, kind: 'troop', role: '건물 우선 탱커',
      desc: '거대한 몸집으로 건물만 노리는 탱커. 뒤에 지원이 필요하다.',
      hp: 2600, dmg: 150, hs: 1.5, range: 1.0, speed: 0.7, targets: 'buildings',
      r: 0.64, mass: 9, scale: 1.42, weapon: 'fist', sight: 5.5,
      pal: { skin: '#f0b78a', cloth: '#b0703c', accent: '#3b82f6', metal: '#c99a5b', hair: '#d2762c' },
    },
    skarmy: {
      id: 'skarmy', name: '해골 군대', cost: 3, kind: 'troop', role: '물량 지상', count: 12, spread: 1.35,
      desc: '열두 마리 해골이 한꺼번에 달려든다. 범위 공격에 약하다.',
      hp: 34, dmg: 34, hs: 1.0, range: 0.6, speed: 1.45, targets: 'ground',
      r: 0.26, mass: 0.7, scale: 0.78, weapon: 'bone',
      pal: { skin: '#f1f3f6', cloth: '#d7dce4', accent: '#3b82f6', metal: '#e8ecf2', hair: '#e8ecf2' },
    },
    minipekka: {
      id: 'minipekka', name: '미니 P.E.K.K.A', cost: 4, kind: 'troop', role: '고화력 단타',
      desc: '한 방이 무거운 강철 기사. 탱커를 순식간에 녹인다.',
      hp: 1100, dmg: 340, hs: 1.7, range: 0.9, speed: 1.1, targets: 'ground',
      r: 0.48, mass: 6, scale: 1.08, weapon: 'blade',
      pal: { skin: '#5a6478', cloth: '#2f3a4f', accent: '#7dd3fc', metal: '#7b8799', hair: '#1f2937' },
    },
    babydragon: {
      id: 'babydragon', name: '베이비 드래곤', cost: 4, kind: 'troop', role: '비행 범위 딜',
      desc: '하늘을 나는 아기 드래곤. 불꽃으로 범위 공격을 한다.',
      hp: 820, dmg: 120, hs: 1.6, range: 2.6, speed: 1.1, targets: 'both',
      fly: true, splash: 1.35, r: 0.5, mass: 2, scale: 1.05, weapon: 'flame', proj: 'fire',
      pal: { skin: '#4ade80', cloth: '#16a34a', accent: '#3b82f6', metal: '#bbf7d0', hair: '#f97316' },
    },
    hog: {
      id: 'hog', name: '호그 라이더', cost: 4, kind: 'troop', role: '강 도약 건물 우선',
      desc: '멧돼지를 타고 강을 뛰어넘어 타워만 노린다. 빠르고 강력하다.',
      hp: 850, dmg: 170, hs: 1.6, range: 0.85, speed: 1.75, targets: 'buildings', jumpRiver: true,
      r: 0.5, mass: 4, scale: 1.08, weapon: 'hammer', rider: true,
      pal: { skin: '#c98a5c', cloth: '#e7b06a', accent: '#3b82f6', metal: '#9b6b43', hair: '#3b2a1e' },
    },
    wizard: {
      id: 'wizard', name: '마법사', cost: 5, kind: 'troop', role: '광역 화염',
      desc: '불덩이를 던져 지상·공중 무리를 한 번에 쓸어 버린다.',
      hp: 520, dmg: 190, hs: 1.4, range: 5.0, speed: 1.0, targets: 'both',
      splash: 1.55, r: 0.4, mass: 2, scale: 1.0, weapon: 'staff', proj: 'fire',
      pal: { skin: '#f2c79b', cloth: '#7c3aed', accent: '#3b82f6', metal: '#c084fc', hair: '#f97316' },
    },
    valkyrie: {
      id: 'valkyrie', name: '발키리', cost: 4, kind: 'troop', role: '주변 360° 회전 베기',
      desc: '도끼를 휘둘러 주변의 모든 지상 적을 베어 낸다.',
      hp: 950, dmg: 150, hs: 1.5, range: 0.95, speed: 1.1, targets: 'ground',
      splash: 1.4, splashSelf: true, r: 0.5, mass: 4, scale: 1.05, weapon: 'axe', shield: false,
      pal: { skin: '#f2c79b', cloth: '#e07a3f', accent: '#3b82f6', metal: '#d6dde8', hair: '#f59e0b' },
    },
    musketeer: {
      id: 'musketeer', name: '머스킷병', cost: 4, kind: 'troop', role: '장거리 대공 단타',
      desc: '사거리가 긴 총으로 지상·공중을 정확히 저격한다.',
      hp: 560, dmg: 160, hs: 1.1, range: 6.0, speed: 1.0, targets: 'both',
      r: 0.36, mass: 2, scale: 0.98, weapon: 'musket', proj: 'bullet',
      pal: { skin: '#f2c79b', cloth: '#a855f7', accent: '#3b82f6', metal: '#d6dde8', hair: '#7c4a21' },
    },
    speargoblins: {
      id: 'speargoblins', name: '스피어 고블린', cost: 2, kind: 'troop', role: '저코 원거리', count: 3, spread: 0.75,
      desc: '창을 던지는 고블린 셋. 싸게 대공과 견제를 맡는다.',
      hp: 54, dmg: 34, hs: 1.2, range: 4.0, speed: 1.55, targets: 'both',
      r: 0.3, mass: 0.8, scale: 0.85, weapon: 'spear', proj: 'spear', goblin: true,
      pal: { skin: '#6ee7a0', cloth: '#2f7a4a', accent: '#3b82f6', metal: '#cbd5e1', hair: '#14532d' },
    },
    minions: {
      id: 'minions', name: '미니언', cost: 3, kind: 'troop', role: '비행 물량', count: 3, spread: 0.9,
      desc: '하늘을 나는 작은 악마 셋이 빠르게 달려든다.',
      hp: 95, dmg: 42, hs: 1.0, range: 1.4, speed: 1.4, targets: 'both',
      fly: true, r: 0.32, mass: 1, scale: 0.86, weapon: 'claw',
      pal: { skin: '#a78bfa', cloth: '#6d28d9', accent: '#3b82f6', metal: '#c4b5fd', hair: '#4c1d95' },
    },
    barbarians: {
      id: 'barbarians', name: '바바리안', cost: 5, kind: 'troop', role: '근접 다수 딜러', count: 4, spread: 1.2,
      desc: '네 명의 바바리안이 검을 들고 무리 지어 싸운다.',
      hp: 460, dmg: 125, hs: 1.4, range: 0.85, speed: 1.0, targets: 'ground',
      r: 0.42, mass: 2.5, scale: 1.0, weapon: 'sword', barb: true,
      pal: { skin: '#f2c79b', cloth: '#8d5b2f', accent: '#3b82f6', metal: '#d6dde8', hair: '#fbbf24' },
    },

    /* ---- 주문 ---- */
    fireball: {
      id: 'fireball', name: '파이어볼', cost: 4, kind: 'spell', role: '범위 주문',
      desc: '거대한 불덩이를 떨어뜨려 넓은 범위에 피해를 주고 밀쳐 낸다.',
      radius: 2.4, dmg: 330, towerFactor: 0.45, delay: 0.85, knock: 1.2, stun: 0,
    },
    arrows: {
      id: 'arrows', name: '화살', cost: 3, kind: 'spell', role: '저코 범위 주문',
      desc: '넓은 지역에 화살을 쏟아부어 물량을 정리한다.',
      radius: 3.8, dmg: 130, towerFactor: 0.35, delay: 0.7, knock: 0, stun: 0,
    },
    zap: {
      id: 'zap', name: '번개', cost: 2, kind: 'spell', role: '기절 주문',
      desc: '짧은 번개로 피해를 주고 잠시 기절시킨다.',
      radius: 2.5, dmg: 85, towerFactor: 0.35, delay: 0.22, knock: 0, stun: 0.55,
    },
    rocket: {
      id: 'rocket', name: '로켓', cost: 6, kind: 'spell', role: '초고화력 주문',
      desc: '거대한 로켓으로 좁은 범위에 엄청난 피해를 준다.',
      radius: 2.0, dmg: 720, towerFactor: 0.35, delay: 1.05, knock: 1.5, stun: 0,
    },

    /* ---- 건물 ---- */
    cannon: {
      id: 'cannon', name: '대포', cost: 3, kind: 'building', role: '방어 건물',
      desc: '지상 적만 노리는 방어 건물. 건물 우선 적을 끌어들인다.',
      hp: 750, dmg: 105, hs: 0.9, range: 5.5, speed: 0, targets: 'ground',
      r: 0.55, mass: 99, lifetime: 30, deployTime: 0.6, scale: 1.0, weapon: 'cannon', proj: 'cannon',
      pal: { skin: '#8b6b4a', cloth: '#6b4f35', accent: '#3b82f6', metal: '#94a3b8', hair: '#3f2d1d' },
    },
    inferno: {
      id: 'inferno', name: '인페르노 타워', cost: 5, kind: 'building', role: '방어 건물 (탱커 킬러)',
      desc: ' 같은 대상을 오래 쏘면 불빔이 점점 뜨거워져 탱커를 녹인다.',
      hp: 1150, dmg: 35, hs: 0.4, range: 6.0, speed: 0, targets: 'both',
      r: 0.62, mass: 99, lifetime: 40, deployTime: 0.6, scale: 1.05, weapon: 'inferno', proj: 'beam',
      rampMax: 380, rampTime: 5.0,
      pal: { skin: '#64748b', cloth: '#334155', accent: '#3b82f6', metal: '#94a3b8', hair: '#f97316' },
    },
  });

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

  /* ---------- 타워 능력치 ---------- */
  RY.towerStats = function (mode) {
    const two = mode === '2v2';
    return {
      princess: { hp: two ? 2100 : 2600, dmg: two ? 90 : 95, hs: 0.8, range: 7.2, r: 1.0, w: 2.0 },
      king: two
        ? { hp: 7200, dmg: 115, hs: 1.0, range: 7.5, r: 2.2, w: 4.9, cannons: 2 }
        : { hp: 3600, dmg: 115, hs: 1.0, range: 7.0, r: 1.35, w: 2.5, cannons: 1 },
    };
  };

  /* ---------- 아레나 타워 배치 ---------- */
  RY.towerLayout = function (mode) {
    const out = [];
    if (mode === '2v2') {
      const xs = [2.5, 6.5, 11.5, 15.5];
      xs.forEach((x, i) => {
        out.push({ team: 0, kind: 'princess', x, y: 23.5, owner: i < 2 ? 0 : 1 });
        out.push({ team: 1, kind: 'princess', x, y: 8.5, owner: i < 2 ? 2 : 3 });
      });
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

  /* ---------- 카드 아이콘/설명 헬퍼 ---------- */
  RY.cardById = (id) => CARDS[id];
})();
