/* 창세록 : 은하의 신 — 세계 데이터 */
(function (g) {
  'use strict';
  var D = {};

  /* ================= 은하 ================= */
  D.GALAXY_TYPES = [
    { id: 'spiral', name: '나선은하', arms: 2, hue: 205, core: 'warm', desc: '두 개의 푸른 팔이 감겨 도는 은하' },
    { id: 'grand', name: '대설계 나선', arms: 4, hue: 220, core: 'warm', desc: '네 개의 뚜렷한 팔을 지닌 은하' },
    { id: 'barred', name: '막대나선은하', arms: 2, hue: 185, core: 'gold', desc: '중심에 빛의 막대가 가로지르는 은하' },
    { id: 'elliptical', name: '타원은하', arms: 0, hue: 30, core: 'gold', desc: '늙은 별들로 가득한 둥근 은하' },
    { id: 'ring', name: '고리은하', arms: 0, hue: 280, core: 'blue', desc: '고리 모양으로 별이 도는 신비한 은하' },
    { id: 'irregular', name: '불규칙은하', arms: 0, hue: 330, core: 'blue', desc: '정해진 모양 없이 흩어진 젊은 은하' },
    { id: 'nebula', name: '성운은하', arms: 3, hue: 300, core: 'blue', desc: '별이 태어나는 성운이 가득한 은하' },
    { id: 'quasar', name: '퀘이사 은하', arms: 2, hue: 15, core: 'white', desc: '거대 블랙홀이 제트를 뿜는 은하' },
    { id: 'dwarf', name: '왜소은하', arms: 0, hue: 160, core: 'blue', desc: '작고 조용한 별들의 무리' }
  ];

  D.GALAXY_NAMES = [
    '안드로메다', '카리나', '오리온', '타란툴라', '세이퍼트', '헬릭스', '아르케', '미라',
    '루멘', '페르세우스', '솜브레로', '스카이', '아쿠아리우스', '노바', '크레이터', '젠',
    '바이올렛', '에코', '프록시마', '실피드', '오벨리스크', '라크리마', '베일', '솔라리스',
    '네뷸라', '킨드레드', '아르고', '테스라', '이클립스', '발퀴레', '세레스', '온도'
  ];

  D.STAR_NAMES = ['알파', '베타', '감마', '델타', '엡실론', '제타', '에타', '세타', '이오타', '카파', '람다', '시그마', '오메가', '타우', '프시', '키'];
  D.STAR_COLORS = [
    { c: '#a8c8ff', name: '청색 항성', temp: 1 }, { c: '#dce8ff', name: '백색 항성', temp: 0.85 },
    { c: '#fff6d6', name: '황색 항성', temp: 0.7 }, { c: '#ffcf8a', name: '주황 항성', temp: 0.55 },
    { c: '#ff8f6a', name: '적색 항성', temp: 0.42 }, { c: '#ff6ad5', name: '중성자별', temp: 1.2 }
  ];

  /* ================= 행성 =================
     layers: 해발 낮은곳 -> 높은곳 순서 색
     sea: 해수면(0..1), atmo: 대기광 색, cloud: 구름 밀도 */
  D.PLANET_TYPES = [
    {
      id: 'earth', name: '대륙 행성', icon: '🌍', weight: 12, sea: 0.52, atmo: '#6fb4ff', cloud: 0.55,
      wet: 0.62, veg: 0.85, hab: 1.0,
      layers: ['#0b2a52', '#14538f', '#2a86b8', '#d8c48e', '#4f9a42', '#35752f', '#6d6252', '#9a9186', '#d9d4c8', '#ffffff']
    },
    {
      id: 'ocean', name: '해양 행성', icon: '🌊', weight: 10, sea: 0.78, atmo: '#59c6ff', cloud: 0.7,
      wet: 1.0, veg: 0.6, hab: 0.9,
      layers: ['#061d3d', '#0a3566', '#105d96', '#1d8fc0', '#4fc4d8', '#cfe7cd', '#2f7a4a', '#6d6252', '#a9a196', '#f4f9ff']
    },
    {
      id: 'desert', name: '사막 행성', icon: '🏜️', weight: 10, sea: 0.16, atmo: '#ffb066', cloud: 0.22,
      wet: 0.08, veg: 0.15, hab: 0.6,
      layers: ['#4a2410', '#6e3d1c', '#a06a34', '#c9964f', '#e8c584', '#d9a95e', '#a86a3a', '#8a6a4a', '#c0a081', '#fdf0d8']
    },
    {
      id: 'ice', name: '빙하 행성', icon: '❄️', weight: 9, sea: 0.44, atmo: '#bcdcff', cloud: 0.6,
      wet: 0.35, veg: 0.15, hab: 0.55,
      layers: ['#123a63', '#215b8c', '#4b86b4', '#8fc3e0', '#dcf2ff', '#cfe6f7', '#a9c9de', '#7c93a8', '#dcecf8', '#ffffff']
    },
    {
      id: 'lava', name: '용암 행성', icon: '🌋', weight: 8, sea: 0.3, atmo: '#ff7040', cloud: 0.3,
      wet: 0.02, veg: 0.02, hab: 0.25,
      layers: ['#1a0503', '#3a0d05', '#7a1c08', '#c93a10', '#ff6a1e', '#ffb347', '#4a2018', '#6b4034', '#2c1a16', '#ffd88a']
    },
    {
      id: 'alien', name: '외계 행성', icon: '🪻', weight: 9, sea: 0.5, atmo: '#c07dff', cloud: 0.5,
      wet: 0.55, veg: 1.0, hab: 0.8,
      layers: ['#241043', '#3d1a6b', '#5c2a94', '#8b46c9', '#b47ae0', '#59d6a8', '#2f9c7c', '#6b4f8a', '#9a86b5', '#e8dcff']
    },
    {
      id: 'crystal', name: '수정 행성', icon: '💎', weight: 7, sea: 0.4, atmo: '#7af5ff', cloud: 0.18,
      wet: 0.2, veg: 0.3, hab: 0.5,
      layers: ['#140f2e', '#241c4a', '#3a2d6e', '#5548a0', '#7f74d6', '#4fd8ff', '#8ef2ff', '#c9b6ff', '#e0d4ff', '#ffffff']
    },
    {
      id: 'toxic', name: '독성 행성', icon: '☣️', weight: 7, sea: 0.42, atmo: '#b8ff5a', cloud: 0.55,
      wet: 0.4, veg: 1.0, hab: 0.45,
      layers: ['#14210a', '#24380f', '#3d5a14', '#5c7d1e', '#8fb02e', '#c9e04a', '#3a4a1c', '#5a4a2a', '#7a6a44', '#e8ffb0']
    },
    {
      id: 'gas', name: '가스 거대행성', icon: '🪐', weight: 6, sea: 2.0, atmo: '#ffe0a0', cloud: 1.0,
      wet: 0, veg: 0, hab: 0.08, gas: true,
      layers: ['#6b4a2a', '#8a6238', '#b08a52', '#d6b57a', '#f0dcae', '#c9a878', '#a8885e', '#e8d4a8', '#f8eed0', '#ffffff']
    },
    {
      id: 'barren', name: '황량한 암석 행성', icon: '🌑', weight: 8, sea: 0.0, atmo: '#8a95a8', cloud: 0.05,
      wet: 0.0, veg: 0.0, hab: 0.12,
      layers: ['#1c1e24', '#2a2d36', '#3d414c', '#555a68', '#71767f', '#8e939c', '#a8adb6', '#c2c7d0', '#dde2ea', '#fafcff']
    },
    /* ---- 태양계 행성 전용 유형 (무작위 생성에는 안 쓰임: weight 0) ---- */
    {
      id: 'mercury', name: '수성형 암석 행성', icon: '🌑', weight: 0, sea: 0.0, atmo: '#8a8f99', cloud: 0.0,
      wet: 0.0, veg: 0.0, hab: 0.05,
      layers: ['#23252b', '#34373f', '#4a4e58', '#636873', '#7d828c', '#959aa4', '#aaaeb7', '#c2c6ce', '#dbdde2', '#fdfdff']
    },
    {
      id: 'venus', name: '금성형 온실 행성', icon: '🟡', weight: 0, sea: 0.3, atmo: '#ffd98a', cloud: 0.95,
      wet: 0.02, veg: 0.0, hab: 0.12,
      layers: ['#5a3a18', '#7d5526', '#a67736', '#c79846', '#e0b45c', '#efc978', '#f6d898', '#fae6b8', '#fdf2d8', '#fffaf0']
    },
    {
      id: 'mars', name: '화성형 붉은 행성', icon: '🔴', weight: 0, sea: 0.02, atmo: '#ff9a6a', cloud: 0.05,
      wet: 0.02, veg: 0.0, hab: 0.35,
      layers: ['#3a140c', '#5a2214', '#7d3320', '#a3482a', '#c25f38', '#d47a4a', '#b08a6a', '#c9a88a', '#e0c8b0', '#fff4e8']
    },
    {
      id: 'jupiter', name: '목성형 가스 거대행성', icon: '🟠', weight: 0, sea: 2.0, atmo: '#ffd9a8', cloud: 1.0,
      wet: 0, veg: 0, hab: 0.05, gas: true,
      layers: ['#6a4428', '#8a5c36', '#b07a4a', '#d6a878', '#eed0a8', '#c99868', '#a07050', '#e8c8a0', '#f8e8cc', '#ffffff']
    },
    {
      id: 'saturn', name: '토성형 고리 가스행성', icon: '🪐', weight: 0, sea: 2.0, atmo: '#ffe8b8', cloud: 1.0,
      wet: 0, veg: 0, hab: 0.04, gas: true,
      layers: ['#7a5c38', '#9c7a4c', '#c2a06a', '#e0c48e', '#f2ddb2', '#d8bc8c', '#b89a6c', '#ecd8b0', '#faf0d8', '#ffffff']
    },
    {
      id: 'uranus', name: '천왕성형 얼음 거대행성', icon: '🔵', weight: 0, sea: 2.0, atmo: '#9fe8f0', cloud: 1.0,
      wet: 0, veg: 0, hab: 0.03, gas: true,
      layers: ['#1e5a68', '#2a7a8a', '#3f9fb0', '#62c2d0', '#8fdfe8', '#b8f0f4', '#7fd0da', '#c8f6f8', '#e8fcff', '#ffffff']
    },
    {
      id: 'neptune', name: '해왕성형 푸른 거대행성', icon: '🔷', weight: 0, sea: 2.0, atmo: '#6f8cff', cloud: 1.0,
      wet: 0, veg: 0, hab: 0.03, gas: true,
      layers: ['#0e1f66', '#17338f', '#234cc0', '#3a68e0', '#5a88f2', '#84a8ff', '#3a60d0', '#a8c0ff', '#d8e4ff', '#ffffff']
    }
  ];
  D.TYPE_BY_ID = {};
  D.PLANET_TYPES.forEach(function (t) { D.TYPE_BY_ID[t.id] = t; });

  D.PLANET_NAMES = ['아르테미스', '케플러', '베가', '타이탄', '리브라', '오시리스', '세드나', '아발론', '이오', '칼리스토',
    '가니메데', '프로메테우스', '아틀라스', '네메시스', '헬리오스', '에레보스', '타르타로스', '루나', '엘리시움', '오리엔스',
    '베로나', '코르보', '드라코', '실바리스', '아우로라', '제피르', '니케', '테티스', '모이라', '아르곤'];

  /* ================= 종족 ================= */
  D.SPECIES = [
    {
      id: 'human', name: '인류', icon: '🧑‍🚀', hue: 205, color: '#6fc3ff', aggression: 0.35, growth: 1.0, tech: 1.0,
      desc: '어디서든 적응하고 빨리 번지는 종족. 도시는 창백한 불빛으로 빛난다.',
      names: ['아르카디아', '솔', '테라', '노바', '헬리오스', '아우렐리아', '그랜드', '오리엔스'],
      gov: ['원시 부락', '왕국', '왕국', '제국', '연방', '성간연합']
    },
    {
      id: 'orc', name: '오크족', icon: '👹', hue: 95, color: '#7fd04a', aggression: 0.85, growth: 1.35, tech: 0.8,
      desc: '싸움을 숭배하는 강인한 종족. 인구가 빠르게 늘고 전쟁을 일으킨다.',
      names: ['그로모시', '우르그', '카르그', '모크타르', '드라고', '슬래그', '브루탈'],
      gov: ['부족', '부족', '클랜', '호드', '전쟁제국', '성간 호드']
    },
    {
      id: 'elf', name: '엘프', icon: '🧝', hue: 155, color: '#8ff0c8', aggression: 0.2, growth: 0.8, tech: 1.15,
      desc: '숲과 별을 읽는 종족. 기술이 빠르고 평화를 좋아한다.',
      names: ['실바나', '엘도라', '아엘린', '아르벤', '루미엘', '텔페린', '미스라'],
      gov: ['숲의 부락', '숲의 왕국', '은빛 회랑', '별의 회랑', '성좌', '성간 성좌']
    },
    {
      id: 'dwarf', name: '드워프', icon: '⛏️', hue: 32, color: '#ffb055', aggression: 0.45, growth: 0.9, tech: 1.1,
      desc: '산맥을 뚫고 대장간을 세우는 종족. 자원과 산업에 능하다.',
      names: ['카즈둠', '모르딘', '아이언포지', '그림니르', '둔가르', '바르둔'],
      gov: ['광산 부락', '산맥 왕국', '대장간 왕국', '강철 제국', '철의 연방', '성간 대장간']
    },
    {
      id: 'crystal', name: '크리스탈 생명체', icon: '💠', hue: 285, color: '#c78aff', aggression: 0.15, growth: 0.6, tech: 1.3,
      desc: '수정 결정으로 이루어진 존재들. 빛을 먹고 자라며 기술이 매우 빠르다.',
      names: ['크리셀', '루미나', '프리즘', '베릴', '오닉스', '셀레스타'],
      gov: ['결정 무리', '결정 의회', '수정 성좌', '빛의 의회', '프리즘 연합', '성간 프리즘']
    },
    {
      id: 'hive', name: '곤충형 하이브', icon: '🐜', hue: 55, color: '#e8d24a', aggression: 0.75, growth: 1.5, tech: 0.85,
      desc: '하나의 의지로 움직이는 군체. 인구가 폭발적으로 늘어난다.',
      names: ['제르가', '크틴', '니들', '브루드', '자르그', '스웜'],
      gov: ['군체', '군체', '거대 군체', '하이브', '군단', '성간 군체']
    },
    {
      id: 'machine', name: '사이보그 기계문명', icon: '🤖', hue: 195, color: '#7ef0ff', aggression: 0.5, growth: 0.7, tech: 1.45,
      desc: '스스로를 개조한 기계 지성체. 기술 발전이 가장 빠르다.',
      names: ['오메가', '노드', '아크', '벡터', '시그널', '코어'],
      gov: ['연산 무리', '기계 신전', '프로토콜', '연산체', '코어 네트워크', '성간 코어']
    },
    {
      id: 'plasma', name: '플라즈마 에너지체', icon: '⚡', hue: 22, color: '#ffd27a', aggression: 0.3, growth: 0.55, tech: 1.35,
      desc: '에너지로 된 생명체. 행성 표면에 빛의 고리를 그리며 산다.',
      names: ['이오', '플레어', '솔라', '코로나', '아크', '샤인'],
      gov: ['빛의 무리', '광휘단', '에너지 의회', '광휘체', '플라즈마 연합', '성간 광휘']
    },
    {
      id: 'abyss', name: '심연 수인', icon: '🐟', hue: 180, color: '#5fd8e0', aggression: 0.25, growth: 1.1, tech: 1.05,
      desc: '깊은 바다에 도시를 세우는 종족. 바다 행성을 가장 좋아한다.',
      names: ['아쿠아', '마레', '네레이', '트리톤', '카이만', '딥'],
      gov: ['해초 부락', '심해 왕국', '산호 왕국', '조류 제국', '심해 연방', '성간 조류']
    },
    {
      id: 'ancient', name: '고대 존재', icon: '👁️', hue: 48, color: '#ffe9a8', aggression: 0.4, growth: 0.4, tech: 1.6,
      desc: '은하가 태어날 때부터 있던 존재. 적지만 압도적인 기술을 지녔다.',
      names: ['아르케', '엘더', '프라이멀', '오리진', '이젠', '세인트'],
      gov: ['고대 유적', '고대 신전', '고대 왕국', '고대 제국', '영원의 의회', '성간 고대']
    }
  ];
  D.SPECIES_BY_ID = {};
  D.SPECIES.forEach(function (s) { D.SPECIES_BY_ID[s.id] = s; });

  /* ================= 시대 ================= */
  D.STAGES = [
    { name: '원시', at: 0.00, houses: 1, icon: '🪨' },
    { name: '고대', at: 0.12, houses: 2, icon: '🏛️' },
    { name: '중세', at: 0.28, houses: 3, icon: '🏰' },
    { name: '산업', at: 0.48, houses: 4, icon: '🏭' },
    { name: '현대', at: 0.68, houses: 5, icon: '🏙️' },
    { name: '우주', at: 0.88, houses: 6, icon: '🚀' }
  ];
  D.stageOf = function (tech) {
    var s = 0;
    for (var i = 0; i < D.STAGES.length; i++) if (tech >= D.STAGES[i].at) s = i;
    return s;
  };

  /* ================= 신의 권능 ================= */
  D.POWERS = [
    { id: 'observe', name: '관찰', icon: '👁️', cost: 0, kind: 'mode', tip: '행성과 문명을 살펴봅니다' },
    { id: 'civ', name: '문명 창조', icon: '✨', cost: 25, kind: 'tap', tip: '대륙을 골라 새 종족을 창조합니다' },
    { id: 'bless', name: '축복', icon: '🌟', cost: 15, kind: 'tap', tip: '문명의 인구와 기술을 크게 키웁니다' },
    { id: 'beast', name: '괴수 소환', icon: '🐉', cost: 12, kind: 'tap', tip: '땅을 뒤흔드는 괴수를 소환합니다' },
    { id: 'meteor', name: '운석 낙하', icon: '☄️', cost: 20, kind: 'tap', tip: '운석을 떨어뜨려 분화구를 만듭니다' },
    { id: 'volcano', name: '화산 폭발', icon: '🌋', cost: 16, kind: 'tap', tip: '산을 솟구치게 하고 용암을 뿜습니다' },
    { id: 'lightning', name: '번개', icon: '⚡', cost: 6, kind: 'tap', tip: '하늘을 갈라 번개를 내립니다' },
    { id: 'heal', name: '치유', icon: '💫', cost: 4, kind: 'tap', tip: '주변 주민을 치유하고 문명을 회복시킵니다' },
    { id: 'quake', name: '지진', icon: '🌐', cost: 14, kind: 'tap', tip: '대지를 갈라 도시를 무너뜨립니다' },
    { id: 'plague', name: '전염병', icon: '🦠', cost: 18, kind: 'tap', tip: '문명의 인구를 절반으로 줄입니다' },
    { id: 'blackhole', name: '블랙홀', icon: '🕳️', cost: 40, kind: 'tap', tip: '작은 블랙홀로 땅을 집어삼킵니다' },
    { id: 'raise', name: '대지 융기', icon: '⛰️', cost: 3, kind: 'brush', tip: '끌어서 대륙을 들어올립니다' },
    { id: 'lower', name: '대지 침강', icon: '🕳', cost: 3, kind: 'brush', tip: '끌어서 땅을 가라앉힙니다' },
    { id: 'ocean', name: '바다', icon: '🌊', cost: 3, kind: 'brush', tip: '끌어서 바다를 채웁니다' },
    { id: 'forest', name: '숲', icon: '🌲', cost: 2, kind: 'brush', tip: '끌어서 숲을 키웁니다' },
    { id: 'mountain', name: '산맥', icon: '🏔️', cost: 4, kind: 'brush', tip: '끌어서 산맥을 세웁니다' },
    { id: 'conquer', name: '정복', icon: '⚔️', cost: 22, kind: 'tap', tip: '누른 나라가 이웃 나라를 정복하도록 전쟁을 일으킵니다' }
  ];
  D.POWER_BY_ID = {};
  D.POWERS.forEach(function (p) { D.POWER_BY_ID[p.id] = p; });

  /* ================= 은하 유형별 궤도 분포 ================= */
  D.systemLayout = function (type, n, rng) {
    var pts = [], i, r, a, spread, arm;
    switch (type) {
      case 'spiral': case 'grand': case 'barred':
        var arms = type === 'grand' ? 4 : 2;
        for (i = 0; i < n; i++) {
          arm = i % arms;
          r = 0.22 + 0.72 * Math.pow(rng(), 0.65);
          a = (arm / arms) * U.TAU + r * 2.6 + U.rnd(rng, -0.22, 0.22);
          spread = 0.06 + r * 0.05;
          pts.push({ x: Math.cos(a) * r + U.rnd(rng, -spread, spread) * 2, y: U.rnd(rng, -0.05, 0.05) * (0.4 + r), z: Math.sin(a) * r + U.rnd(rng, -spread, spread) * 2 });
        }
        break;
      case 'elliptical':
        for (i = 0; i < n; i++) {
          var g1 = (rng() + rng() + rng() - 1.5) * 0.8;
          var g2 = (rng() + rng() + rng() - 1.5) * 0.8;
          var g3 = (rng() + rng() + rng() - 1.5) * 0.5;
          pts.push({ x: g1, y: g3 * 0.8, z: g2 });
        }
        break;
      case 'ring':
        for (i = 0; i < n; i++) {
          a = (i / n) * U.TAU + U.rnd(rng, -0.2, 0.2);
          r = U.rnd(rng, 0.62, 0.86);
          pts.push({ x: Math.cos(a) * r, y: U.rnd(rng, -0.06, 0.06), z: Math.sin(a) * r });
        }
        break;
      case 'irregular':
        for (i = 0; i < n; i++) {
          r = Math.pow(rng(), 0.6) * 0.9;
          a = rng() * U.TAU;
          pts.push({ x: Math.cos(a) * r * 1.1, y: U.rnd(rng, -0.35, 0.35) * (1 - r * 0.4), z: Math.sin(a) * r * 0.9 });
        }
        break;
      case 'nebula':
        for (i = 0; i < n; i++) {
          r = Math.pow(rng(), 0.8) * 0.85;
          a = rng() * U.TAU + r * 1.4;
          pts.push({ x: Math.cos(a) * r + U.rnd(rng, -0.16, 0.16), y: U.rnd(rng, -0.16, 0.16), z: Math.sin(a) * r + U.rnd(rng, -0.16, 0.16) });
        }
        break;
      case 'dwarf':
        for (i = 0; i < n; i++) {
          r = Math.pow(rng(), 0.5) * 0.55;
          a = rng() * U.TAU;
          pts.push({ x: Math.cos(a) * r, y: U.rnd(rng, -0.12, 0.12), z: Math.sin(a) * r });
        }
        break;
      case 'quasar': default:
        for (i = 0; i < n; i++) {
          arm = i % 2;
          r = 0.18 + 0.75 * Math.pow(rng(), 0.7);
          a = (arm / 2) * U.TAU + r * 3.1 + U.rnd(rng, -0.16, 0.16);
          pts.push({ x: Math.cos(a) * r, y: U.rnd(rng, -0.03, 0.03), z: Math.sin(a) * r });
        }
    }
    return pts;
  };

  /* ================= 우리 태양계 ================= */
  /* 가시성 고려 비율: 실제 반지름(지구=1)을 압축해 목성·토성은 크게, 수성·화성은 작게 */
  D.SOLAR_PLANETS = [
    { name: '수성', typeId: 'mercury', radius: 0.40, orbitR: 0.46, orbitA: 0.8, orbitSpeed: 2.07, incl: 0.12, hab: 0.05, temp: '극한', moons: [] },
    { name: '금성', typeId: 'venus', radius: 0.72, orbitR: 0.68, orbitA: 2.6, orbitSpeed: 0.813, incl: 0.06, hab: 0.15, temp: '작열', moons: [] },
    { name: '지구', typeId: 'earth', radius: 0.78, orbitR: 0.94, orbitA: 4.1, orbitSpeed: 0.5, incl: 0.0, hab: 1.0, temp: '온화', earth: 1,
      moons: [{ dist: 2.35, r: 0.085, speed: 0.55, phase: 0.4, color: '#cfd6e0' }] },
    { name: '화성', typeId: 'mars', radius: 0.52, orbitR: 1.20, orbitA: 5.4, orbitSpeed: 0.266, incl: 0.05, hab: 0.35, temp: '건조',
      moons: [{ dist: 1.7, r: 0.06, speed: 0.9, phase: 1.1, color: '#b7a99c' }, { dist: 2.15, r: 0.05, speed: 0.65, phase: 2.9, color: '#a3968c' }] },
    { name: '목성', typeId: 'jupiter', radius: 1.85, orbitR: 1.85, orbitA: 1.2, orbitSpeed: 0.042, incl: 0.04, hab: 0.05, temp: '극한', gas: 1, spot: 1,
      moons: [{ dist: 2.3, r: 0.09, speed: 1.1, phase: 0.2, color: '#e8dcb8' }, { dist: 2.7, r: 0.08, speed: 0.8, phase: 1.7, color: '#c8b89a' }, { dist: 3.15, r: 0.11, speed: 0.6, phase: 3.0, color: '#b0a48c' }, { dist: 3.7, r: 0.10, speed: 0.45, phase: 4.4, color: '#9c9484' }] },
    { name: '토성', typeId: 'saturn', radius: 1.58, orbitR: 2.55, orbitA: 2.8, orbitSpeed: 0.017, incl: 0.05, hab: 0.04, temp: '극한', gas: 1, ring: 1,
      ringInner: 1.32, ringOuter: 2.35, ringTilt: 0.42,
      moons: [{ dist: 3.0, r: 0.09, speed: 0.7, phase: 0.5, color: '#dcd4c0' }] },
    { name: '천왕성', typeId: 'uranus', radius: 0.98, orbitR: 3.25, orbitA: 4.7, orbitSpeed: 0.006, incl: 0.14, hab: 0.03, temp: '극한', gas: 1, ring: 1,
      ringInner: 1.45, ringOuter: 1.95, ringTilt: 1.35, ringFaint: 1 },
    { name: '해왕성', typeId: 'neptune', radius: 0.95, orbitR: 3.90, orbitA: 0.3, orbitSpeed: 0.003, incl: 0.10, hab: 0.03, temp: '극한', gas: 1, moons: [] }
  ];
  D.SOLAR_SUN = { name: '태양', color: '#ffcf6a' };
  /* 지구 전용 색 팔레트: 깊은바다·바다·얕은바다·해변·초지·삼림·삼림2·산악·설선·만년설 */
  D.EARTH_PALETTE = ['#0a2450', '#104a8a', '#2a86c0', '#dccb92', '#4f9a42', '#2f7a35', '#3f7f45', '#8a7a5a', '#c9c2b2', '#ffffff'];

  /* ================= 지구 실제 대륙 형태 (경도, 위도 도 단위 윤곽) ================= */
  D.EARTH_LAND = [
    /* 북아메리카 */
    [-168,65,-165,60,-158,58,-152,59,-140,60,-130,55,-125,49,-124,40,-117,32,-110,23,-105,20,-97,16,-92,15,-87,13,-83,8,-78,8,-83,10,-85,16,-88,21,-90,21,-97,22,-97,26,-93,29,-89,29,-82,25,-80,32,-75,35,-70,42,-67,45,-60,47,-56,52,-60,55,-65,60,-78,62,-80,55,-92,57,-95,62,-85,67,-95,73,-105,72,-115,72,-125,70,-135,69,-140,70,-155,71,-160,70],
    /* 그린란드 */
    [-45,60,-52,64,-55,70,-60,76,-50,82,-30,83,-20,76,-25,69,-35,65,-43,60],
    /* 남아메리카 */
    [-81,8,-77,8,-72,11,-62,10,-55,5,-50,0,-44,-2,-35,-5,-38,-12,-40,-20,-48,-25,-53,-33,-58,-38,-62,-40,-65,-45,-68,-52,-71,-55,-75,-50,-74,-42,-72,-35,-71,-25,-70,-18,-77,-12,-81,-5,-80,2],
    /* 아프리카 */
    [-17,15,-16,22,-10,30,-5,35,10,37,20,32,32,31,35,28,43,12,51,11,48,0,40,-8,40,-15,35,-22,32,-27,28,-33,20,-35,18,-30,14,-20,12,-10,9,-2,5,5,-5,5,-10,6],
    /* 마다가스카르 */
    [44,-16,50,-16,50,-25,45,-25],
    /* 유럽 */
    [-9,37,-9,43,-2,44,-4,48,2,51,6,53,8,54,8,57,12,55,14,56,18,59,21,64,24,66,30,70,40,67,48,64,56,60,56,54,50,48,44,46,38,44,36,45,30,46,28,45,28,42,26,40,23,38,20,40,19,42,16,41,13,45,12,44,15,40,16,38,12,41,10,44,5,43,3,42,0,40,-2,37,-6,36],
    /* 아시아 */
    [30,70,45,68,60,71,75,73,100,76,115,73,130,71,145,72,160,70,175,67,179,64,170,61,162,58,158,52,152,50,143,45,140,48,135,44,131,43,129,38,126,35,129,37,128,40,122,39,119,37,121,31,119,25,112,22,108,18,105,11,103,4,100,4,99,9,96,16,92,21,88,22,87,25,82,28,78,34,74,32,70,28,68,25,62,25,58,25,56,26,52,24,50,30,48,30,44,35,40,40,36,41,30,42,28,46,38,52,46,52,48,48,50,42,54,46,58,56,55,64,40,68],
    /* 아라비아 */
    [35,29,38,30,40,32,44,33,48,30,51,26,56,24,59,22,57,18,52,16,45,13,43,13,40,18,36,26],
    /* 인도 */
    [68,24,70,28,74,32,78,34,80,28,87,25,92,23,90,21,88,22,82,17,79,9,77,8,75,12,73,19,70,22],
    /* 영국·아일랜드 */
    [-5,50,-6,55,-3,58,0,53,1,51], [-10,52,-10,55,-6,54,-6,52],
    /* 일본 */
    [129,32,132,32,136,35,140,36,143,42,145,44,141,45,139,40,136,36,132,34,128,33],
    /* 동남아·인도네시아·필리핀·뉴기니 */
    [95,5,104,-6,106,-6,98,4], [105,-6,114,-8,115,-7,106,-5], [109,-3,117,-3,119,1,117,4,113,6,109,2],
    [119,-5,125,-2,125,1,120,2,119,-2], [131,-1,141,-3,150,-10,140,-8,132,-5], [120,18,124,14,126,7,122,6,120,13],
    /* 오스트레일리아·태즈메이니아·뉴질랜드 */
    [114,-22,115,-33,118,-35,130,-32,138,-35,145,-39,150,-37,153,-28,146,-19,142,-11,135,-12,130,-11,126,-14,122,-17],
    [145,-41,148,-41,148,-43,145,-43], [173,-35,178,-38,174,-42,168,-46,166,-45,171,-40],
    /* 작은 섬들 */
    [-24,64,-14,65,-15,67,-23,66], [80,6,82,7,81,9,80,8], [120,22,122,25,121,25,120,23],
    [-85,22,-77,20,-74,20,-78,22,-83,23], [-74,18,-68,18,-69,20,-73,20]
  ];
  /* 사막 지대(초목 낮음): 위도·경도(도)·반경(도) */
  D.EARTH_DESERT = [
    [23,8,16,30], [23,45,14,22], [26,55,10,16], [40,100,9,22], [-24,130,11,20], [-20,-70,8,6],
    [30,-108,9,12], [-20,25,9,12], [18,0,8,14], [33,62,9,14], [-28,-62,7,8]
  ];
  /* 큰 산맥 지대: 위도·경도·반경(도)·높이 */
  D.EARTH_MOUNTAIN = [
    [32,86,10,0.30], [36,70,8,0.22], [-20,-68,14,0.26], [44,-112,14,0.20], [46,10,6,0.24],
    [-10,-75,12,0.20], [60,-135,10,0.16], [10,40,8,0.14], [62,100,12,0.12], [-35,148,7,0.10]
  ];

  /* ================= 지구의 나라들 (기본 국가) ================= */
  D.EARTH_NATIONS = [
    { name: '대한민국', color: '#ff5f8f', lat: 37.55, lon: 127.0, pop: 5.2e7, tech: 0.84, rel: { '미국': 55, '일본': -14, '중국': -20, '러시아': -6 } },
    { name: '중국', color: '#ff9a3d', lat: 39.9, lon: 116.4, pop: 1.4e9, tech: 0.81, cores: [[34.3, 108.9], [23.1, 113.3], [30.6, 104.1], [45.8, 126.6], [25.0, 102.7], [36.06, 103.8]], rel: { '미국': -42, '인도': -46, '러시아': 42, '일본': -26, '대한민국': -20 } },
    { name: '일본', color: '#ff3d4f', lat: 35.68, lon: 139.69, pop: 1.25e8, tech: 0.84, rel: { '미국': 46, '중국': -26, '대한민국': -14 } },
    { name: '인도', color: '#ffd84a', lat: 28.61, lon: 77.21, pop: 1.4e9, tech: 0.73, cores: [[19.07, 72.87], [22.57, 88.36]], rel: { '중국': -46, '러시아': 30, '미국': 18 } },
    { name: '러시아', color: '#7c8cff', lat: 55.75, lon: 37.62, pop: 1.44e8, tech: 0.78, cores: [[55.0, 82.9], [62.0, 129.7], [56.8, 60.6], [43.1, 131.9], [48.5, 135.1]], rel: { '중국': 42, '미국': -34, '인도': 30, '대한민국': -6 } },
    { name: '미국', color: '#3fb6ff', lat: 38.9, lon: -77.0, pop: 3.3e8, tech: 0.86, cores: [[34.05, -118.24], [41.85, -87.65]], rel: { '중국': -42, '러시아': -34, '대한민국': 55, '일본': 46, '프랑스': 36, '호주': 46, '브라질': 18, '인도': 18 } },
    { name: '브라질', color: '#45d67a', lat: -15.79, lon: -47.88, pop: 2.1e8, tech: 0.71, cores: [[-23.55, -46.63], [-3.1, -60.0]], rel: { '미국': 18, '이집트': 6 } },
    { name: '이집트', color: '#d9b45a', lat: 30.04, lon: 31.24, pop: 1.1e8, tech: 0.69, rel: { '프랑스': 8, '브라질': 6 } },
    { name: '프랑스', color: '#9b7bff', lat: 48.86, lon: 2.35, pop: 6.8e7, tech: 0.82, rel: { '미국': 36, '러시아': -16, '이집트': 8 } },
    { name: '호주', color: '#3fd6c8', lat: -35.28, lon: 149.13, pop: 2.6e7, tech: 0.80, cores: [[-31.95, 115.86], [-27.47, 153.03]], rel: { '미국': 46, '중국': -20 } }
  ];

  g.DATA = D;
})(window);
