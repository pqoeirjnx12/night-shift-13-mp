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
    { id: 'quake', name: '지진', icon: '🌐', cost: 14, kind: 'tap', tip: '대지를 갈라 도시를 무너뜨립니다' },
    { id: 'plague', name: '전염병', icon: '🦠', cost: 18, kind: 'tap', tip: '문명의 인구를 절반으로 줄입니다' },
    { id: 'blackhole', name: '블랙홀', icon: '🕳️', cost: 40, kind: 'tap', tip: '작은 블랙홀로 땅을 집어삼킵니다' },
    { id: 'raise', name: '대지 융기', icon: '⛰️', cost: 3, kind: 'brush', tip: '끌어서 대륙을 들어올립니다' },
    { id: 'lower', name: '대지 침강', icon: '🕳', cost: 3, kind: 'brush', tip: '끌어서 땅을 가라앉힙니다' },
    { id: 'ocean', name: '바다', icon: '🌊', cost: 3, kind: 'brush', tip: '끌어서 바다를 채웁니다' },
    { id: 'forest', name: '숲', icon: '🌲', cost: 2, kind: 'brush', tip: '끌어서 숲을 키웁니다' },
    { id: 'mountain', name: '산맥', icon: '🏔️', cost: 4, kind: 'brush', tip: '끌어서 산맥을 세웁니다' }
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

  g.DATA = D;
})(window);
