/* 창세록 : 은하의 신 — 주민 AI · 신 강림 · 빙의 */
(function (g) {
  'use strict';
  var L = {};
  var TAU = U.TAU;
  var clamp = U.clamp;
  function SPEC(id) { return DATA.SPECIES_BY_ID[id] || DATA.SPECIES[0]; }
  function wrapPi(a) { while (a > Math.PI) a -= TAU; while (a < -Math.PI) a += TAU; return a; }
  function angDist(a, b) {
    return Math.acos(clamp(Math.sin(a.lat) * Math.sin(b.lat) + Math.cos(a.lat) * Math.cos(b.lat) * Math.cos(a.lon - b.lon), -1, 1));
  }
  function angDistLL(lat1, lon1, lat2, lon2) {
    return Math.acos(clamp(Math.sin(lat1) * Math.sin(lat2) + Math.cos(lat1) * Math.cos(lat2) * Math.cos(lon2 - lon1), -1, 1));
  }
  L.angDistLL = angDistLL;
  // v11 대도시 스케일: rc2d.js의 cityRcOf와 같은 식 (도시 반지름 = 0.024 + size*0.030)
  function cityRcOf(size) { return 0.024 + clamp(size === undefined ? 0.4 : size, 0.25, 1.25) * 0.030; }
  L.cityRcOf = cityRcOf;
  L.PERSON_H_RC = 0.11;

  /* ================= 직업 · 성격 ================= */
  L.JOBS = {
    farmer: { id: 'farmer', name: '농부', icon: '🌾', act: '농사일', lo: 6, hi: 15 },
    warrior: { id: 'warrior', name: '전사', icon: '⚔️', act: '순찰·훈련', lo: 8, hi: 18 },
    scholar: { id: 'scholar', name: '학자', icon: '📜', act: '학문 연구', lo: 5, hi: 12 },
    merchant: { id: 'merchant', name: '상인', icon: '💰', act: '장사', lo: 10, hi: 26 },
    priest: { id: 'priest', name: '사제', icon: '🙏', act: '기도·의식', lo: 4, hi: 9 },
    leader: { id: 'leader', name: '지도자', icon: '👑', act: '정무', lo: 15, hi: 30 }
  };
  L.TRAITS = [
    { id: 'devout', name: '독실함', icon: '🙏' },
    { id: 'coward', name: '겁쟁이', icon: '😱' },
    { id: 'brave', name: '용감함', icon: '🛡️' },
    { id: 'curious', name: '호기심', icon: '🔭' },
    { id: 'skeptic', name: '냉소적', icon: '🤨' },
    { id: 'aggressive', name: '호전적', icon: '⚔️' },
    { id: 'peaceful', name: '평화주의', icon: '🕊️' }
  ];
  L.TRAIT_BY_ID = {}; L.TRAITS.forEach(function (t) { L.TRAIT_BY_ID[t.id] = t; });
  var TRAIT_POOL = ['devout', 'coward', 'brave', 'curious', 'skeptic', 'aggressive', 'peaceful'];

  var EARTH_TITLE = { '대한민국': '대통령', '중국': '주석', '일본': '총리', '인도': '총리', '러시아': '대통령', '미국': '대통령', '브라질': '대통령', '이집트': '대통령', '프랑스': '대통령', '호주': '총리' };
  var SPECIES_TITLE = { human: '대통령', orc: '대족장', elf: '여왕', dwarf: '산왕', crystal: '수정 여왕', hive: '여왕', machine: '중앙 지휘자', plasma: '성좌', abyss: '심연 군주', ancient: '고대 현인' };
  L.titleFor = function (civ) {
    if (civ.earthNation && EARTH_TITLE[civ.name]) return EARTH_TITLE[civ.name];
    if (civ.species === 'human' && civ.earthNation) return '대통령';
    return SPECIES_TITLE[civ.species] || '지도자';
  };

  var SURNAMES = ['김', '이', '박', '최', '정', '강', '조', '윤', '장', '임', '한', '오', '서', '신', '권', '황', '안', '송', '전', '홍', '유', '고', '문', '양', '손', '배', '백', '허', '남', '심'];
  var GIVEN = ['민준', '서연', '지우', '서준', '하은', '도윤', '지유', '예준', '수아', '시우', '하준', '지아', '주원', '지호', '준우', '유나', '건우', '채원', '우진', '다은', '선우', '연우', '유준', '수빈', '은우', '소율', '이준', '예린', '시윤', '하린', '지훈', '나연', '도현', '세아', '현우', '지민', '태윤', '가은', '승우', '예은', '재윤', '채윤', '진우', '시아', '영훈', '유진', '성민', '혜원', '동현', '미소'];
  var ALIEN_SYL = ['아', '르', '젠', '타', '노', '바', '실', '루', '크', '메', '이', '온', '사', '피', '엔', '토', '라', '빈', '카', '드', '주', '울', '그', '란', '세', '크', '미', '아'];
  function pick(rng, arr) { return arr[Math.floor(rng() * arr.length) % arr.length]; }
  function personName(rng, species, civ, isLeader) {
    if (species === 'human') {
      var nm = pick(rng, SURNAMES) + pick(rng, GIVEN);
      return nm;
    }
    var s = '';
    var n = 2 + Math.floor(rng() * 2);
    for (var i = 0; i < n; i++) s += pick(rng, ALIEN_SYL);
    return s;
  }
  function pickJob(rng, species) {
    var pool = ['farmer', 'farmer', 'farmer', 'merchant', 'merchant', 'scholar', 'scholar', 'warrior', 'warrior', 'priest'];
    var sp = SPEC(species);
    if ((sp.aggression || 0.4) > 0.7) pool = ['warrior', 'warrior', 'warrior', 'farmer', 'merchant', 'priest', 'scholar'];
    if (species === 'machine') pool = ['scholar', 'scholar', 'warrior', 'merchant', 'farmer', 'priest'];
    return pick(rng, pool);
  }
  function traitForJob(rng, job) {
    if (job === 'warrior') return pick(rng, ['brave', 'brave', 'aggressive', 'aggressive', 'peaceful']);
    if (job === 'scholar') return pick(rng, ['curious', 'curious', 'skeptic', 'skeptic', 'peaceful']);
    if (job === 'priest') return pick(rng, ['devout', 'devout', 'peaceful', 'devout', 'curious']);
    if (job === 'merchant') return pick(rng, ['skeptic', 'curious', 'coward', 'coward', 'peaceful']);
    if (job === 'farmer') return pick(rng, ['peaceful', 'devout', 'devout', 'coward', 'coward', 'brave']);
    return pick(rng, TRAIT_POOL);
  }

  /* ================= 문명 지표 ================= */
  L.syncCiv = function (civ) {
    if (!civ) return null;
    if (civ.faith === undefined) civ.faith = Math.round(20 + U.hash3(civ.id, 3, 7) * 25);
    if (civ.fear === undefined) civ.fear = Math.round(8 + U.hash3(civ.id, 5, 11) * 12);
    if (civ.anger === undefined) civ.anger = 5;
    if (civ.prosperity === undefined) civ.prosperity = Math.round(40 + Math.min(1, civ.tech) * 40);
    if (!civ.policy) civ.policy = 'balance';
    return civ;
  };

  /* ================= 주민 생성 ================= */
  function makePerson(st, p, civ, lat0, lon0, rng, opt) {
    opt = opt || {};
    var idx = ++p._pseq;
    var species = civ.species || 'human';
    var isLeader = !!opt.leader;
    var job = isLeader ? 'leader' : (opt.job || pickJob(rng, species));
    var name = personName(rng, species, civ, isLeader);
    var trait = isLeader ? pick(rng, TRAIT_POOL) : traitForJob(rng, job);
    var trait2 = pick(rng, TRAIT_POOL);
    var rr = isLeader ? 0.002 : 0.010 + rng() * 0.055;
    var aa = rng() * TAU;
    var lat = clamp(lat0 + Math.cos(aa) * rr * 0.72, -1.42, 1.42);
    var lon = wrapPi(lon0 + Math.sin(aa) * rr / Math.max(0.25, Math.cos(lat0)));
    var s = SIM.ensureSurface(p);
    var sd = SIM.sample(s, lat, lon);
    for (var tryI = 0; tryI < 8 && sd.h <= p.sea + 0.004 && !isLeader; tryI++) {
      rr = 0.006 + rng() * 0.06;
      aa = rng() * TAU;
      lat = clamp(lat0 + Math.cos(aa) * rr * 0.72, -1.42, 1.42);
      lon = wrapPi(lon0 + Math.sin(aa) * rr / Math.max(0.25, Math.cos(lat0)));
      sd = SIM.sample(s, lat, lon);
    }
    if (sd.h <= p.sea + 0.004) { lat = lat0; lon = lon0; }
    var hmax = isLeader ? 150 : 100;
    var per = {
      id: p.id * 1000 + idx, seq: idx, name: name, species: species, civId: civ.id,
      job: job, title: isLeader ? L.titleFor(civ) : '', isLeader: isLeader,
      age: isLeader ? 42 + Math.round(rng() * 24) : 16 + Math.round(rng() * 55),
      hp: hmax, hpMax: hmax,
      mood: 50 + Math.round(rng() * 30), faith: 25 + Math.round(rng() * 30),
      fear: 8 + Math.round(rng() * 14), anger: 4 + Math.round(rng() * 8),
      money: isLeader ? 500 + Math.round(rng() * 500) : 20 + Math.round(rng() * 120),
      trait: trait, trait2: trait2,
      lat: lat, lon: lon, homeLat: lat0, homeLon: lon0,
      tLat: lat, tLon: lon, speed: 0.009 + rng() * 0.008,
      mode: 'wander', react: '', stateT: 0, reactT: 0, phase: rng() * TAU,
      bubble: '', bubbleT: 0, nextBubble: rng() * 2,
      talkT: 2 + rng() * 7, talkTo: 0, talkEnd: 0,
      mem: [], rel: {}, sawGod: false, down: false, downT: 0,
      atkT: 0, actCd: 0, traitSeed: rng()
    };
    if (trait === 'devout') per.faith = 60 + Math.round(rng() * 25);
    if (trait === 'coward') per.fear = 38 + Math.round(rng() * 22);
    if (trait === 'brave') { per.fear = 10; per.hp += 12; per.hpMax += 12; }
    if (trait === 'aggressive') { per.anger = 35 + Math.round(rng() * 25); per.hp += 8; per.hpMax += 8; }
    if (trait === 'skeptic') per.faith = Math.max(5, per.faith - 18);
    if (trait === 'peaceful') { per.anger = 2; per.mood = Math.min(100, per.mood + 8); }
    if (job === 'priest') per.faith = Math.max(per.faith, 70);
    per.hp = per.hpMax;
    // 이 주민이 서 있는 도시의 반지름(rc) — 인물 모델 키(0.11 rc)를 도시 스케일에 맞춘다
    var rcNear = 0.045, rcBest = 9;
    var rcCities = (civ.cities && civ.cities.length) ? civ.cities : [{ lat: lat0, lon: lon0, size: 0.4 }];
    for (var rci = 0; rci < rcCities.length; rci++) {
      var dqc = angDistLL(lat0, lon0, rcCities[rci].lat, rcCities[rci].lon);
      if (dqc < rcBest) { rcBest = dqc; rcNear = cityRcOf(rcCities[rci].size); }
    }
    per.rc = rcNear;
    p._people.push(per); p._pmap[per.id] = per;
    if (isLeader) civ._leaderId = per.id;
    return per;
  }

  L.ensurePlanet = function (st, p) {
    if (!p) return [];
    if (p._people) return p._people;
    var list = []; p._people = list; p._pmap = {}; p._pseq = 0; p._aiT = 0; p._statT = 0;
    var rng = U.mulberry32((((p.seed | 0) ^ (st.seed | 0) ^ 0x5a17) >>> 0) || 7);
    var civs = p.civs.map(function (id) { return SIM.civ(st, id); }).filter(function (c) { return c && c.alive; });
    civs.sort(function (a, b) { return b.pop - a.pop; });
    for (var i = 0; i < civs.length; i++) {
      var c = L.syncCiv(civs[i]);
      var anchor = (c.cities && c.cities.length) ? { lat: c.cities[0].lat, lon: c.cities[0].lon } : { lat: c.homeLat, lon: c.homeLon };
      makePerson(st, p, c, anchor.lat, anchor.lon, rng, { leader: true });
      for (var k = 0; k < 5; k++) makePerson(st, p, c, anchor.lat, anchor.lon, rng, {});
    }
    for (var pi = 0; pi < list.length; pi++) snapPersonToLand(p, list[pi], st);
    return list;
  };

  L.personById = function (p, id) {
    if (!p || !p._pmap) return null;
    return p._pmap[id] || null;
  };

  function nearestCivByPlace(st, p, lat, lon) {
    var best = null, bd = 1e9;
    for (var i = 0; i < p.civs.length; i++) {
      var c = SIM.civ(st, p.civs[i]);
      if (!c || !c.alive) continue;
      var cities = (c.cities && c.cities.length) ? c.cities : [{ lat: c.homeLat, lon: c.homeLon }];
      for (var k = 0; k < cities.length; k++) {
        var d = angDistLL(lat, lon, cities[k].lat, cities[k].lon);
        if (d < bd) { bd = d; best = c; }
      }
    }
    return best;
  }
  L.nearestCivByPlace = nearestCivByPlace;

  L.spawnNear = function (st, p, lat, lon, n) {
    L.ensurePlanet(st, p);
    var civ = nearestCivByPlace(st, p, lat, lon);
    if (!civ) return [];
    L.syncCiv(civ);
    var s = SIM.ensureSurface(p);
    var rng = U.mulberry32(((p._pseq + 1) * 2654435761 ^ ((Date.now() & 0xffff) << 3)) >>> 0);
    var out = [];
    for (var i = 0; i < n; i++) {
      var pr = makePerson(st, p, civ, lat, lon, rng, {});
      var la = lat, lo = lon, placed = false;
      for (var tr = 0; tr < 8 && !placed; tr++) {
        var a = rng() * TAU, d = 0.016 + Math.pow(rng(), 0.72) * 0.062;
        la = clamp(lat + Math.cos(a) * d * 0.72, -1.42, 1.42);
        lo = wrapPi(lon + Math.sin(a) * d / Math.max(0.25, Math.cos(lat)));
        var sd = SIM.sample(s, la, lo);
        if (sd.h > p.sea + 0.004 && !(g.RC2D && g.RC2D.blockedAt && g.RC2D.blockedAt(st, p, la, lo))) placed = true;
      }
      if (placed) { pr.lat = la; pr.lon = lo; pr.tLat = la; pr.tLon = lo; pr.homeLat = la; pr.homeLon = lo; }
      out.push(pr);
    }
    return out;
  };

  L.countNear = function (p, lat, lon, rad) {
    if (!p || !p._people) return 0;
    var n = 0;
    for (var i = 0; i < p._people.length; i++) {
      var q = p._people[i];
      if (!q.down && angDistLL(lat, lon, q.lat, q.lon) < rad) n++;
    }
    return n;
  };

  /* ================= 말풍선 대사 ================= */
  var PHRASES = {
    kneel: ['신이시여…! 경배하옵니다', '엎드려 절하옵나이다', '신의 은총이 내렸다!', '제물을 바치겠나이다', '전능하신 신이시여!', '온몸이 떨리는 신의 위엄…'],
    pray: ['신이시여, 평화를 주소서', '저희를 지켜주옵소서', '기도하옵나이다…', '신의 뜻에 따르겠나이다', '감사하옵나이다, 신이시여'],
    flee: ['꺄아악! 도망쳐!', '괴물이야! 피해!', '살려주세요!', '저건 사람이 아니야!', '도망쳐라! 너무 무서워!', '숨을 곳을 찾아야 해!'],
    guard: ['물러서라! 이 땅을 지킨다!', '무기를 들어라!', '정체를 밝혀라!', '신이라 해도 우리 땅은 못 밟는다!', '방어 태세! 물러서지 않는다!'],
    observe: ['놀랍군… 기록해야겠어', '저 존재는 무엇인가?', '빛의 구조를 관찰하자', '실로 흥미로운 존재다', '나는 저 신을 연구하겠다', '표본을 얻을 수 있을까?'],
    sneer: ['…진짜 신이다. 그래도 난 믿지 않는다', '진짜 신이라고? …흥, 비꼬는 건 내 자유지', '진짜 신이긴 한가 보군. 어디 두고 보자', '신이 맞긴 한데… 뭔 속셈인지 모르겠군', '진짜 신이다…! 라고 해도 난 의심한다'],
    hostile: ['여기서 꺼져라!', '우리 땅을 짓밟지 마라!', '신이든 뭐든 적이다!', '받아라, 이 존재여!', '덤벼라! 신이라니 웃기지도 않아!']
  };
  var LEADER_PHRASES = {
    devout: ['국민이여, 엎드려라! 신께 경의를 표하라!', '전 국민 기도에 들어가라! 신의 뜻이니!'],
    coward: ['전 국민 대피하라! 긴급 피난령이다!', '시민은 모두 안전한 곳으로! 신이 나타났다!'],
    brave: ['군대를 동원하라! 방어 태세!', '근위대, 시민을 지켜라! 신 앞에서도 굴하지 않는다!'],
    curious: ['사절단을 보내 조사하게 하라… 신이시여, 대화를 청합니다', '학자들을 불러 신을 연구하게 하라'],
    skeptic: ['…진짜 신이다. 그래도 협상은 필요하다. 대표를 내보내라', '신이라 해도 우리 주권을 넘길 순 없다. 협상하자'],
    aggressive: ['전군 준비! 신이라 해도 우리를 꺾을 순 없다!', '무기를 들어라! 신의 강림을 막아라!'],
    peaceful: ['국민이여, 평화의 기도를 올려라', '신이시여, 평화의 손길을 내려주소서']
  };
  var GREET_PLAIN = ['안녕하세요, {name}님!', '{name}님, 좋은 하루예요!', '오늘도 화이팅이에요, {name}님!', '{job} 일은 잘되세요, {name}님?', '요즘 {name}님 이야기가 자자하던데요'];
  var GREET_LEADER = ['{title}님, 안녕하십니까!', '{title}님! 국정을 잘 부탁드립니다!', '{title}님, 늘 감사합니다!', '{title}님! 좋은 소식이 있기를 바랍니다!'];
  var WORK_REPLY = ['수고했어요, {name}님!', '대단해요!', '우리 동네가 부유해지겠네요', '장사 좀 되시나요?'];
  var RUMOR_FEAR = ['무서워… 신이 사람을 해친대', '신의 재앙 이야기 들었어?', '저 신을 피해야 해!'];
  var RUMOR_FAITH = ['신의 은총이 내렸대!', '신을 봤다는 사람이 있어!', '신께 감사하자!'];
  var RUMOR_ANGER = ['우리 땅을 짓밟았대!', '신이라니, 화가 나!', '가만히 있을 순 없어!'];
  var RUMOR_SAW = ['내가 신을 직접 봤다고!', '신을 직접 목격한 사람이 있대!', '신의 모습은 정말 엄청났대!'];

  function fmt(s, per) {
    return s.replace(/\{name\}/g, per.name).replace(/\{job\}/g, (L.JOBS[per.job] || {}).name || '주민').replace(/\{title\}/g, per.title || '지도자');
  }
  function setBubble(per, text, dur) {
    per.bubble = text; per.bubbleT = dur === undefined ? 2.6 : dur;
  }
  L.setBubble = setBubble;
  function remember(per, txt, key) {
    per.mem.push({ t: Date.now(), txt: txt, key: key || '' });
    if (per.mem.length > 5) per.mem.shift();
  }
  L.remember = remember;

  /* ================= 신 강림 · 빙의 상태 ================= */
  L.startAvatar = function (st, p, lat, lon) {
    L.ensurePlanet(st, p);
    st.avatar = { on: true, planetId: p.id, lat: lat, lon: lon, flying: false, size: 1, t: 0, stepT: 0, moveT: 99 };
    L.event(st, p, 'descend');
    return st.avatar;
  };
  L.stopAvatar = function (st) {
    if (st.avatar) { st.avatar.on = false; }
    st.avatar = null;
  };
  L.startPossess = function (st, p, per) {
    if (!per) return null;
    var fromGod = !!(st.avatar && st.avatar.on);
    st.avatar = null;                    // 빙의 중에는 신의 모습이 보이지 않는다 — 사람들은 빙의한 그 사람으로 인식
    per.mode = 'possess'; per.react = ''; per.bubble = ''; per.bubbleT = 0;
    st.possess = { on: true, planetId: p.id, personId: per.id, fromGod: fromGod, actT: 0 };
    return st.possess;
  };
  L.stopPossess = function (st, p) {
    if (!st.possess) return null;
    var per = p && p._pmap ? p._pmap[st.possess.personId] : null;
    if (per) { per.mode = 'wander'; }
    var info = st.possess; st.possess = null;
    return info;
  };

  /* ================= 반응 상태 ================= */
  var REACT_OF = { devout: 'kneel', coward: 'flee', brave: 'guard', curious: 'observe', skeptic: 'sneer', aggressive: 'hostile', peaceful: 'pray' };

  function enterReact(per, st, p, av, silent) {
    var tr = per.isLeader ? 'command' : (REACT_OF[per.trait] || 'observe');
    per.mode = 'react'; per.react = tr; per.reactT = 6.5;
    per.talkTo = 0;
    if (!per.sawGod) {
      per.sawGod = true;
      remember(per, '신을 직접 목격함', 'sawGod');
    }
    var pool;
    if (per.isLeader) pool = LEADER_PHRASES[per.trait] || LEADER_PHRASES.devout;
    else pool = PHRASES[tr] || PHRASES.observe;
    var txt = pool[Math.floor((per.traitSeed + (per.seq || 0) * 0.137) * pool.length) % pool.length];
    if (!silent) setBubble(per, txt, 3.0);
    per.nextBubble = 1.6 + (per.traitSeed * 2.2) % 1.8;
    if (per.trait === 'devout') { per.faith = Math.min(100, per.faith + 10); per.fear = Math.max(0, per.fear - 4); }
    if (per.trait === 'coward') { per.fear = Math.min(100, per.fear + 14); }
    if (per.trait === 'brave') { per.anger = Math.min(100, per.anger + 6); }
    if (per.trait === 'curious') { per.faith = Math.min(100, per.faith + 5); }
    if (per.trait === 'skeptic') { per.anger = Math.min(100, per.anger + 6); per.faith = Math.max(0, per.faith - 3); }
    if (per.trait === 'aggressive') { per.anger = Math.min(100, per.anger + 12); }
    if (per.trait === 'peaceful') { per.faith = Math.min(100, per.faith + 8); per.mood = Math.min(100, per.mood + 4); }
  }

  /* ================= 사건 ================= */
  L.event = function (st, p, kind) {
    var people = p._people; if (!people) return;
    if (kind === 'descend') {
      for (var i = 0; i < people.length; i++) {
        var per = people[i];
        if (per.down) continue;
        if (per.mode === 'possess') continue;
        enterReact(per, st, p, st.avatar);
      }
      var av = st.avatar;
      if (av) {
        var c = nearestCivByPlace(st, p, av.lat, av.lon);
        if (c) { L.syncCiv(c); c.faith = Math.min(100, c.faith + 6); c.fear = Math.min(100, c.fear + 5); }
      }
    }
  };

  L.onPower = function (st, p, id, lat, lon, res) {
    var people = p._people; if (!people) return;
    for (var i = 0; i < people.length; i++) {
      var per = people[i];
      if (per.down || per.mode === 'possess') continue;
      var d = angDistLL(per.lat, per.lon, lat, lon);
      if (d > 0.30) continue;
      var near = d < 0.16;
      if (id === 'bless') {
        if (!near) continue;
        per.faith = Math.min(100, per.faith + 14); per.mood = Math.min(100, per.mood + 12); per.fear = Math.max(0, per.fear - 5);
        if (per.trait === 'skeptic') setBubble(per, '…축복이라니. 정말 효과가 있긴 한가?');
        else if (per.trait === 'devout') setBubble(per, '신의 은총이다! 감사하옵니다!');
        else if (per.trait === 'curious') setBubble(per, '빛이 몸을 감싸는구나… 신기하군');
        else setBubble(per, '몸이 가벼워졌다! 축복이다!');
      } else if (id === 'heal') {
        if (!near) continue;
        per.faith = Math.min(100, per.faith + 10); per.mood = Math.min(100, per.mood + 8);
        if (per.trait === 'coward') setBubble(per, '상처가 나았어… 신이 고쳐줬어!');
        else if (per.trait === 'skeptic') setBubble(per, '…치료라니. 우연일 리가 없군');
        else setBubble(per, '치유의 빛이다! 고맙습니다, 신이시여!');
      } else if (id === 'lightning' || id === 'meteor' || id === 'quake' || id === 'volcano' || id === 'blackhole') {
        per.fear = Math.min(100, per.fear + (id === 'lightning' ? 16 : 24));
        per.anger = Math.min(100, per.anger + (id === 'lightning' ? 4 : 10));
        per.mood = Math.max(0, per.mood - 10);
        remember(per, '신의 재앙을 목격함', 'disaster');
        if (per.trait === 'coward') { per.mode = 'react'; per.react = 'flee'; per.reactT = 7; setBubble(per, '꺄아악! 재앙이다! 도망쳐!'); }
        else if (per.trait === 'brave') { per.mode = 'react'; per.react = 'guard'; per.reactT = 6; setBubble(per, '하늘의 재앙이라니… 방어 태세!'); }
        else if (per.trait === 'devout' || per.trait === 'peaceful') { per.mode = 'react'; per.react = 'pray'; per.reactT = 6; setBubble(per, '신이시여, 진노를 거두소서!'); }
        else if (per.trait === 'skeptic') { per.mode = 'react'; per.react = 'sneer'; per.reactT = 6; setBubble(per, '역시 신은 위험한 존재다…'); }
        else if (per.trait === 'aggressive') { per.mode = 'react'; per.react = 'hostile'; per.reactT = 6; setBubble(per, '신이 우리를 공격한다! 맞서 싸워라!'); }
        else { per.mode = 'react'; per.react = 'observe'; per.reactT = 6; setBubble(per, '재앙의 규모를 측정해야겠어…'); }
      } else if (id === 'conquer') {
        per.anger = Math.min(100, per.anger + 8); per.fear = Math.min(100, per.fear + 6);
        if (near) setBubble(per, '전쟁이다! 무기를 들어라!');
      } else if (id === 'civ') {
        if (!near) continue;
        per.faith = Math.min(100, per.faith + 6);
        if (per.trait === 'curious') setBubble(per, '새 생명이 태어났다! 관찰하자');
        else setBubble(per, '생명이 탄생했다… 신의 기적이다');
      } else if (id === 'plague' || id === 'beast') {
        per.fear = Math.min(100, per.fear + 14);
        if (near) setBubble(per, per.trait === 'coward' ? '살려줘어어!' : '신이 우리를 버리셨나…');
      }
    }
  };

  /* ================= 이동 도우미 ================= */
  var _walkP = null;
  var _walkSt = null;
  function walkOK(lat, lon) {
    if (!_walkP) return true;
    if (lat < -1.42 || lat > 1.42) return false;
    try {
      var s = SIM.ensureSurface(_walkP);
      var sd = SIM.sample(s, lat, lon);
      if (_walkP.sea > 0.008 && sd.h < _walkP.sea + 0.006) return false;
      // v12: 건물 footprint 안으로는 걷지 않는다 (도시 도로·광장 위로 동선 제한)
      if (_walkSt && g.RC2D && g.RC2D.blockedAt && g.RC2D.blockedAt(_walkSt, _walkP, lat, lon)) return false;
      return true;
    } catch (e) { return true; }
  }
  function stepTo(per, tLat, tLon, amount) {
    var dLat = tLat - per.lat;
    var dLon = wrapPi(tLon - per.lon) * Math.max(0.25, Math.cos(per.lat));
    var dist = Math.sqrt(dLat * dLat + dLon * dLon);
    if (dist < 1e-6) return true;
    var nLat, nLon;
    if (dist <= amount) { nLat = tLat; nLon = tLon; }
    else {
      nLat = clamp(per.lat + dLat / dist * amount, -1.44, 1.44);
      nLon = wrapPi(per.lon + (dLon / Math.max(0.25, Math.cos(per.lat))) / dist * amount);
    }
    if (!walkOK(nLat, nLon) && walkOK(per.lat, per.lon)) return false;
    per.lat = nLat; per.lon = nLon;
    return dist <= amount;
  }
  function stepAway(per, fromLat, fromLon, amount) {
    var dLat = per.lat - fromLat;
    var dLon = wrapPi(per.lon - fromLon) * Math.max(0.25, Math.cos(per.lat));
    var dist = Math.sqrt(dLat * dLat + dLon * dLon);
    if (dist < 0.004) {
      dLat = Math.cos(per.phase); dLon = Math.sin(per.phase) * 0.7; dist = 1;
    }
    var nLat = clamp(per.lat + dLat / dist * amount, -1.44, 1.44);
    var nLon = wrapPi(per.lon + (dLon / Math.max(0.25, Math.cos(per.lat))) / dist * amount);
    if (!walkOK(nLat, nLon) && walkOK(per.lat, per.lon)) {
      // 막히면 옆 방향으로 미끄러진다
      var sxL = dLon / dist, syL = dLat / dist;
      nLat = clamp(per.lat + (-syL) * amount, -1.44, 1.44);
      nLon = wrapPi(per.lon + (sxL) / Math.max(0.25, Math.cos(per.lat)) * amount);
      if (!walkOK(nLat, nLon)) return;
    }
    per.lat = nLat; per.lon = nLon;
  }
  function snapPersonToLand(p, per, st) {
    if (!p || p.gas || !(p.sea > 0.008)) {
      if (st && g.RC2D && g.RC2D.blockedAt && g.RC2D.blockedAt(st, p, per.lat, per.lon)) {
        // 물이 없는 행성이어도 건물 안이면 가까운 빈 터로
      } else return;
    }
    var surf = SIM.ensureSurface(p), sea = p.sea || 0;
    function freeAt(la, lo) {
      if (sea > 0.008 && !(SIM.sample(surf, la, lo).h > sea + 0.008)) return false;
      if (st && g.RC2D && g.RC2D.blockedAt && g.RC2D.blockedAt(st, p, la, lo)) return false;
      return true;
    }
    if (freeAt(per.lat, per.lon)) return;
    var rr = [0.004, 0.009, 0.016, 0.026, 0.04, 0.06, 0.085, 0.12, 0.17];
    for (var k = 0; k < rr.length; k++) {
      for (var a = 0; a < 16; a++) {
        var an = a / 16 * Math.PI * 2;
        var la = clamp(per.lat + Math.sin(an) * rr[k], -1.42, 1.42);
        var lo = wrapPi(per.lon + Math.cos(an) * rr[k] / Math.max(0.25, Math.cos(per.lat)));
        if (freeAt(la, lo)) { per.lat = la; per.lon = lo; per.tLat = la; per.tLon = lo; per.homeLat = la; per.homeLon = lo; return; }
      }
    }
  }

  function nearestOther(p, per, maxD, filter) {
    var best = null, bd = maxD;
    var list = p._people;
    for (var i = 0; i < list.length; i++) {
      var o = list[i];
      if (o === per || o.down || o.mode === 'possess') continue;
      if (filter && !filter(o)) continue;
      var d = angDist(per, o);
      if (d < bd) { bd = d; best = o; }
    }
    return best ? { per: best, d: bd } : null;
  }

  /* ================= 한 프레임 AI ================= */
  L.update = function (st, p, dt, now) {
    if (!p || !p._people || !p._people.length) return;
    if (dt > 0.1) dt = 0.1;
    _walkP = p; _walkSt = st;
    var people = p._people;
    var av = (st.avatar && st.avatar.on && st.avatar.planetId === p.id) ? st.avatar : null;
    var me = (st.possess && st.possess.on && st.possess.planetId === p.id) ? p._pmap[st.possess.personId] : null;
    var avR = av ? (0.11 + (av.size || 1) * 0.018) : 0;
    var i;
    for (i = 0; i < people.length; i++) {
      var per = people[i];
      if (per.bubbleT > 0) per.bubbleT -= dt;
      if (per.actCd > 0) per.actCd -= dt;
      if (per === me) continue;
      if (per.hp <= 0) {
        if (!per.down) { per.down = true; per.downT = 6; per.mode = 'down'; per.bubble = ''; per.bubbleT = 0; }
        per.downT -= dt;
        if (per.downT <= 0) {
          per.down = false; per.hp = Math.round(per.hpMax * 0.45); per.mode = 'wander';
          per.lat = per.homeLat; per.lon = per.homeLon; setBubble(per, '…정신을 차렸다', 2);
        }
        continue;
      }
      if (per.down) { per.downT -= dt; if (per.downT <= 0) { per.down = false; per.hp = Math.round(per.hpMax * 0.45); per.mode = 'wander'; per.lat = per.homeLat; per.lon = per.homeLon; } continue; }

      var dAv = av ? angDistLL(per.lat, per.lon, av.lat, av.lon) : 9e9;
      var seen = av && dAv < avR;

      if (seen) {
        if (per.mode !== 'react' && per.mode !== 'talk' && per.mode !== 'fight' && per.mode !== 'social' && per.mode !== 'flee') {
          enterReact(per, st, p, av);
        }
        if (per.mode === 'react' || per.mode === 'flee') {
          per.reactT = Math.max(per.reactT, 4.5);
        }
      }

      if (per.mode === 'react' || per.mode === 'flee') {
        per.reactT -= dt;
        updateReact(per, st, p, av, dAv, dt, seen, people);
        if (!seen && per.reactT <= 0) { per.mode = 'wander'; per.react = ''; }
        continue;
      }

      if (per.mode === 'social') {
        var tgt = p._pmap[per.talkTo];
        if (!tgt || tgt.down || tgt.mode === 'possess' || tgt.mode === 'down') { per.mode = 'wander'; per.talkTo = 0; }
        else {
          var dd = angDist(per, tgt);
          if (dd < 0.012) {
            per.mode = 'talk'; per.talkEnd = 1.9; per.stateT = 1.9;
            var spk = per;
            if (spk.isLeader) setBubble(spk, fmt(LEADER_PHRASES[spk.trait] ? LEADER_PHRASES[spk.trait][0] : GREET_LEADER[0], spk));
            else if (spk.fear > 55) setBubble(spk, pick(Math.random, RUMOR_FEAR));
            else if (spk.faith > 55) setBubble(spk, pick(Math.random, RUMOR_FAITH));
            else if (spk.anger > 50) setBubble(spk, pick(Math.random, RUMOR_ANGER));
            else if (spk.sawGod && Math.random() < 0.5) setBubble(spk, pick(Math.random, RUMOR_SAW));
            else setBubble(spk, pick(Math.random, ['요즘 어떻게 지내세요?', '오늘 날씨가 좋네요', '소식 들으셨어요?', '함께 힘내요!']));
            exchange(st, p, spk, tgt);
            tgt.mode = 'talk'; tgt.talkEnd = 1.4; tgt.stateT = 1.4; tgt.talkTo = per.id;
          } else if (dd > 0.06) { per.mode = 'wander'; per.talkTo = 0; }
          else stepTo(per, tgt.lat, tgt.lon, per.speed * 1.3 * dt);
        }
        continue;
      }
      if (per.mode === 'talk') {
        per.stateT -= dt;
        if (per.stateT <= 0) { per.mode = 'wander'; per.talkT = 5 + Math.random() * 8; }
        continue;
      }
      if (per.mode === 'fight') {
        var foe = p._pmap[per.foe];
        if (!foe || foe.down || foe.mode === 'down') { per.mode = 'wander'; per.foe = 0; continue; }
        var df = angDist(per, foe);
        if (df > 0.05) { per.mode = 'wander'; per.foe = 0; continue; }
        per.atkT -= dt;
        if (df > 0.014) stepTo(per, foe.lat, foe.lon, per.speed * 1.6 * dt);
        else if (per.atkT <= 0) {
          per.atkT = 0.9;
          var dmg = 5 + Math.random() * 7 + (per.job === 'warrior' ? 5 : 0);
          foe.hp -= dmg; per.hp -= 2 + Math.random() * 3;
          per.mood = Math.max(0, per.mood - 1); per.anger = Math.min(100, per.anger + 2);
          if (Math.random() < 0.5) setBubble(per, pick(Math.random, ['받아라!', '이 땅은 우리 것이다!', '물러서라!', '전투다!']), 1.4);
          if (foe.hp <= 0) { per.mode = 'wander'; per.foe = 0; }
          if (per.hp <= 0) { per.hp = 0; per.mode = 'down'; }
        }
        continue;
      }

      /* --- 기본: 배회 + 사회 활동 --- */
      if (per.isLeader) {
        // 지도자는 수도에 머무르며 가끔 연설/정무
        per.talkT -= dt;
        if (per.talkT <= 0) { per.talkT = 10 + Math.random() * 12; per.talkTo = 1; }
        if (per.bubbleT <= 0 && per.actCd <= 0 && Math.random() < dt * 0.12) {
          per.actCd = 4;
          if (per.trait === 'devout') setBubble(per, '신의 은총이 이 나라에 함께하길!', 2.6);
          else if (per.trait === 'brave') setBubble(per, '국민이여, 굳건히 지켜라!', 2.4);
          else if (per.trait === 'coward') setBubble(per, '조용히… 모두 안전한 곳에 있어라…', 2.4);
          else if (per.trait === 'skeptic') setBubble(per, '소문은 소문일 뿐이다. 침착하라.', 2.4);
          else if (per.trait === 'peaceful') setBubble(per, '평화가 우리 땅을 지키리라.', 2.4);
          else if (per.trait === 'curious') setBubble(per, '학자들은 신의 정체를 연구하라.', 2.4);
          else setBubble(per, '국민이여, 우리 땅을 굳건히 지키자!', 2.4);
        }
        if (per.talkT > 7) { // 연설 중
          for (var k = 0; k < people.length; k++) {
            var pp2 = people[k];
            if (pp2 === per || pp2.down || pp2.mode === 'possess') continue;
            if (angDist(per, pp2) < 0.03) { pp2.mood = Math.min(100, pp2.mood + dt * 1.2); pp2.faith = Math.min(100, pp2.faith + dt * 0.5); }
          }
        }
        continue;
      }
      per.talkT -= dt;
      if (per.talkT <= 0) {
        per.talkT = 9 + Math.random() * 12;
        // 빙의 중인 플레이어가 근처라면 그 사람(신이 아닌 빙의한 사람)을 인식하고 인사
        if (me && angDist(per, me) < 0.045 && Math.random() < 0.7) {
          per.talkTo = me.id; per.mode = 'social'; continue;
        }
        var found = nearestOther(p, per, 0.05, function (o) { return o.mode === 'wander'; });
        if (found) {
          var a = SIM.civ(st, per.civId), b = SIM.civ(st, found.per.civId);
          if (a && b && a.id !== b.id && SIM.rel(a, b) <= -30) {
            per.mode = 'fight'; per.foe = found.per.id; found.per.mode = 'fight'; found.per.foe = per.id;
            setBubble(per, '적국 놈이다! 받아라!', 1.8); setBubble(found.per, '덤벼라!', 1.8);
            continue;
          }
          per.talkTo = found.per.id; per.mode = 'social'; continue;
        }
      }
      var arrived = stepTo(per, per.tLat, per.tLon, per.speed * dt);
      if (arrived || Math.random() < dt * 0.15) {
        var a2 = Math.random() * TAU, r2 = 0.004 + Math.random() * 0.042;
        per.tLat = clamp(per.homeLat + Math.cos(a2) * r2 * 0.72, -1.42, 1.42);
        per.tLon = wrapPi(per.homeLon + Math.sin(a2) * r2 / Math.max(0.25, Math.cos(per.homeLat)));
      }
    }
    // 문명 지표 집계 (0.5초마다)
    p._statT = (p._statT || 0) + dt;
    if (p._statT > 0.5) {
      p._statT = 0;
      var acc = {};
      for (i = 0; i < people.length; i++) {
        var q = people[i]; if (q.down) continue;
        var s = acc[q.civId] || (acc[q.civId] = { n: 0, faith: 0, fear: 0, anger: 0, mood: 0 });
        s.n++; s.faith += q.faith; s.fear += q.fear; s.anger += q.anger; s.mood += q.mood;
      }
      for (var cid in acc) {
        var c = SIM.civ(st, cid); if (!c) continue; L.syncCiv(c);
        var a3 = acc[cid];
        c.faith += (a3.faith / a3.n - c.faith) * 0.25;
        c.fear += (a3.fear / a3.n - c.fear) * 0.25;
        c.anger += (a3.anger / a3.n - c.anger) * 0.25;
        c.moodAvg = a3.mood / a3.n;
      }
    }
  };

  function updateReact(per, st, p, av, dAv, dt, seen, people) {
    var tr = per.react;
    if (per.isLeader) tr = 'command';
    if (per.nextBubble !== undefined) {
      per.nextBubble -= dt;
      if (per.nextBubble <= 0) {
        per.nextBubble = 2.4 + Math.random() * 2.4;
        var pool;
        if (per.isLeader) pool = LEADER_PHRASES[per.trait] || LEADER_PHRASES.devout;
        else pool = PHRASES[per.react] || PHRASES.observe;
        setBubble(per, pick(Math.random, pool), 3.0);
        if (per.isLeader && Math.random() < 0.6 && av) {
          // 지도자의 결단이 주변 주민의 공포/신앙을 바꾼다
          for (var i = 0; i < people.length; i++) {
            var q = people[i]; if (q === per || q.down) continue;
            if (angDist(per, q) > 0.05) continue;
            if (per.trait === 'coward') { q.fear = Math.min(100, q.fear + 8); }
            else if (per.trait === 'devout' || per.trait === 'peaceful') { q.faith = Math.min(100, q.faith + 6); q.fear = Math.max(0, q.fear - 3); }
            else if (per.trait === 'brave' || per.trait === 'aggressive') { q.anger = Math.min(100, q.anger + 5); q.fear = Math.max(0, q.fear - 2); }
            else if (per.trait === 'skeptic') { q.anger = Math.min(100, q.anger + 3); }
          }
        }
      }
    }
    // 특성별 상태 변화
    if (per.trait === 'devout') { per.faith = Math.min(100, per.faith + dt * 2.6); per.fear = Math.max(0, per.fear - dt * 0.3); }
    else if (per.trait === 'coward') { per.fear = Math.min(100, per.fear + dt * 2.2); }
    else if (per.trait === 'brave') { per.fear = Math.max(0, per.fear - dt * 0.4); per.anger = Math.min(100, per.anger + dt * 0.6); }
    else if (per.trait === 'curious') { per.faith = Math.min(100, per.faith + dt * 0.7); per.fear = Math.min(100, per.fear + dt * 0.25); }
    else if (per.trait === 'skeptic') { per.anger = Math.min(100, per.anger + dt * 0.7); per.faith = Math.max(0, per.faith - dt * 0.2); }
    else if (per.trait === 'aggressive') { per.anger = Math.min(100, per.anger + dt * 1.8); }
    else if (per.trait === 'peaceful') { per.faith = Math.min(100, per.faith + dt * 1.1); per.mood = Math.min(100, per.mood + dt * 0.6); }

    if (!av) {
      // 신이 떠난 뒤: 기억(sawGod)은 남고 감정은 서서히 가라앉는다
      if (per.mode === 'flee') stepAway(per, per.lat - Math.cos(per.phase) * 0.01, per.lon, per.speed * 1.2 * dt);
      return;
    }
    if (per.isLeader) {
      // 지도자는 제자리에서 결단
      return;
    }
    if (tr === 'flee') {
      per.mode = 'flee';
      stepAway(per, av.lat, av.lon, per.speed * 2.6 * dt);
      per.fear = Math.min(100, per.fear + dt * 1.4);
    } else if (tr === 'observe') {
      if (dAv > 0.045) stepTo(per, av.lat, av.lon, per.speed * 1.1 * dt);
    } else if (tr === 'hostile') {
      if (dAv > 0.035) stepTo(per, av.lat, av.lon, per.speed * 1.4 * dt);
      else {
        per.atkT = (per.atkT || 0) - dt;
        if (per.atkT <= 0) {
          per.atkT = 1.1 + Math.random() * 0.8;
          per.anger = Math.min(100, per.anger + 3);
          if (Math.random() < 0.5) setBubble(per, pick(Math.random, ['받아라!', '꺼져라, 신이여!', '우리 땅에서 나가라!']), 1.5);
          var avSize = av.size || 1;
          SIM.addEffect(st, { type: 'ring', planetId: p.id, lat: per.lat, lon: per.lon, dur: 0.8, color: '#ff9a6a', small: 1 });
          if (avSize <= 1 && Math.random() < 0.3) { /* 필멸자의 저항은 신에게 닿지 않는다 */ }
        }
      }
    } else if (tr === 'guard') {
      if (dAv > 0.07) stepTo(per, av.lat, av.lon, per.speed * 0.8 * dt);
    }
    // kneel / pray / sneer / command → 제자리
  }

  function exchange(st, p, a, b) {
    a.mood = Math.min(100, a.mood + 2); b.mood = Math.min(100, b.mood + 2);
    if (a.isLeader) {
      if (a.sawGod) { b.faith = Math.min(100, b.faith + 6); b.mem.push({ t: Date.now(), txt: '지도자의 말을 들음', key: '' }); }
      if (b.mem.length > 5) b.mem.shift();
      return;
    }
    if (a.fear > 55) {
      b.fear = Math.min(100, b.fear + 10);
      if (b.mode === 'talk' && !b.isLeader) setBubble(b, pick(Math.random, ['무서워… 정말?', '피해야겠어!', '어쩌지…']), 2.2);
      remember(b, '공포 소문을 들음', 'rumorFear');
    } else if (a.anger > 50) {
      b.anger = Math.min(100, b.anger + 8);
      if (b.mode === 'talk' && !b.isLeader) setBubble(b, pick(Math.random, ['화가 나는군!', '가만히 있을 수 없어!', '우리 땅인데!']), 2.2);
      remember(b, '분노 소문을 들음', 'rumorAnger');
    } else if (a.faith > 55 || (a.sawGod && a.trait === 'devout')) {
      b.faith = Math.min(100, b.faith + 8);
      if (b.mode === 'talk' && !b.isLeader) setBubble(b, pick(Math.random, ['정말 은총이야!', '신께 감사하자!', '신을 믿어야겠어']), 2.2);
      remember(b, '신앙 소문을 들음', 'rumorFaith');
    }
    if (a.sawGod && !b.sawGod && Math.random() < 0.45) {
      b.mem.push({ t: Date.now(), txt: '신 목격담을 들음', key: 'rumorSaw' });
      if (b.mem.length > 5) b.mem.shift();
      b.faith = Math.min(100, b.faith + 6); b.fear = Math.min(100, b.fear + 3);
      if (b.mode === 'talk' && !b.isLeader) setBubble(b, pick(Math.random, ['신을 봤다고? 정말인가!', '그게 사실이야?', '헉… 정말?']), 2.2);
    }
  }

  /* ================= 빙의 행동 ================= */
  function nearestOtherFiltered(p, me, maxD, filter) {
    var best = null, bd = maxD;
    for (var i = 0; i < p._people.length; i++) {
      var o = p._people[i];
      if (o === me || o.down || o.mode === 'possess') continue;
      if (filter && !filter(o)) continue;
      var d = angDist(me, o);
      if (d < bd) { bd = d; best = o; }
    }
    return best;
  }

  L.talk = function (st, p, me) {
    if (!me) return { ok: false, msg: '' };
    var other = nearestOtherFiltered(p, me, 0.085, null);
    if (!other) return { ok: false, msg: '💬 근처에 말을 걸 사람이 없습니다 — 조금 더 다가가 보세요.' };
    var myCiv = SIM.civ(st, me.civId), oCiv = SIM.civ(st, other.civId);
    var rel = myCiv && oCiv && myCiv.id !== oCiv.id ? SIM.rel(myCiv, oCiv) : 60;
    me.mood = Math.min(100, me.mood + 4); other.mood = Math.min(100, other.mood + 3);
    me.rel[other.id] = (me.rel[other.id] || 0) + 3;
    other.rel[me.id] = (other.rel[me.id] || 0) + 3;
    var reply;
    if (rel <= -30) { reply = ['…적국 사람이 말을 걸다니', '흥, 용기가 가상하군', '당장 꺼지지 않으면 군사에 알린다']; me.anger = Math.min(100, me.anger + 4); }
    else if (other.isLeader) reply = ['{title}님, 안녕하십니까!', '각하, 말씀 감사합니다', '아, {name} 씨군. 잘 지내는가?'];
    else if (other.fear > 55) reply = ['요즘 너무 무서워요…', '신이 언제 또 나타날까요?', '조심하세요, 뭔가 느낌이 좋지 않아요'];
    else if (other.faith > 55) reply = ['신의 은총이 함께하길!', '신을 믿으시나요?', '기도하면 마음이 평화로워져요'];
    else if (other.anger > 50) reply = ['정말 화나는 일이에요', '이대로 참을 순 없어요', '행동해야 합니다'];
    else reply = ['안녕하세요, {name}님!', '좋은 하루예요', '요즘 {job} 일은 어때요?', '함께 힘내요!'];
    other.bubble = fmt(pick(Math.random, reply), other).replace('{name}', me.name);
    other.bubbleT = 2.6; other.mode = 'talk'; other.stateT = 1.6; other.talkTo = me.id;
    me.bubble = pick(Math.random, ['안녕하세요, {name}님!', '{name}님, 잘 지내요?', '이야기 좀 나눌까요?']).replace('{name}', other.name);
    me.bubbleT = 2.0;
    exchange(st, p, me, other);
    other.rel[me.id] = (other.rel[me.id] || 0) + 3;
    return { ok: true, msg: '💬 ' + other.name + ' (' + ((L.JOBS[other.job] || {}).name || other.job) + ') — "' + other.bubble + '"' };
  };

  L.work = function (st, p, me) {
    if (!me) return { ok: false, msg: '' };
    var civ = SIM.civ(st, me.civId);
    var jb = L.JOBS[me.job] || L.JOBS.farmer;
    var gain = Math.round((jb.lo + Math.random() * (jb.hi - jb.lo)) * (0.7 + me.mood / 140));
    me.money += gain;
    me.mood = Math.min(100, me.mood + 3);
    me.hp = Math.max(1, me.hp - 2);
    me.bubble = jb.icon + ' ' + jb.act + ' 중…'; me.bubbleT = 1.6;
    if (civ) {
      L.syncCiv(civ);
      civ.tech = Math.min(1.35, civ.tech + 0.0006);
      civ.prosperity = Math.min(100, (civ.prosperity || 50) + 0.2);
    }
    remember(me, jb.act + '을 했다 (+' + gain + '닢)', 'work');
    return { ok: true, msg: jb.icon + ' ' + jb.act + ' — ' + gain + '닢을 벌었다' + (civ ? ' · ' + civ.name + ' 발전도 +0.06%' : '') };
  };

  L.rest = function (st, p, me) {
    if (!me) return { ok: false, msg: '' };
    me.hp = Math.min(me.hpMax, me.hp + Math.round(me.hpMax * 0.2));
    me.mood = Math.min(100, me.mood + 8);
    me.fear = Math.max(0, me.fear - 6);
    me.bubble = '🛏 잠시 쉬는 중…'; me.bubbleT = 1.6;
    return { ok: true, msg: '🛏 잠시 쉬었다 — 체력 ' + Math.round(me.hp) + '/' + me.hpMax + ' · 기분 +8' };
  };

  L.fight = function (st, p, me) {
    if (!me) return { ok: false, msg: '' };
    var myCiv = SIM.civ(st, me.civId);
    var target = nearestOtherFiltered(p, me, 0.16, function (o) {
      var oc = SIM.civ(st, o.civId);
      return myCiv && oc && oc.id !== myCiv.id && SIM.rel(myCiv, oc) <= -30;
    });
    var isHostile = !!target;
    if (!target) {
      target = nearestOtherFiltered(p, me, 0.06, function (o) {
        var oc = SIM.civ(st, o.civId);
        return !myCiv || !oc || oc.id !== myCiv.id;
      });
    }
    if (!target) {
      if (myCiv) {
        L.syncCiv(myCiv);
        myCiv.tech = Math.min(1.35, myCiv.tech + 0.002);
        myCiv.pop *= 1.003;
        me.bubble = '⚔ 훈련·기여 중…'; me.bubbleT = 1.6;
        return { ok: true, msg: '⚔ 교전할 적은 없지만 ' + myCiv.name + '을(를) 위해 훈련·기여했다 (기술 +0.2%, 인구 +0.3%)' };
      }
      return { ok: false, msg: '⚔ 교전할 상대가 없습니다.' };
    }
    var dmg = (me.job === 'warrior' || me.isLeader ? 20 : 12) + Math.round(Math.random() * 9);
    target.hp -= dmg; me.hp = Math.max(1, me.hp - (4 + Math.round(Math.random() * 5)));
    me.anger = Math.min(100, me.anger + 6); me.mood = Math.max(0, me.mood - 2);
    target.anger = Math.min(100, target.anger + 10); target.fear = Math.min(100, target.fear + 8);
    target.mode = 'fight'; target.foe = me.id; target.atkT = 0.9; target.talkTo = 0;
    target.bubble = isHostile ? '적이다! 받아라!' : '무슨 짓이야!'; target.bubbleT = 1.6;
    me.bubble = isHostile ? '받아라!' : '비켜!'; me.bubbleT = 1.4;
    remember(target, me.name + '의 공격을 받았다', 'attacked');
    if (target.hp <= 0) { target.hp = 0; target.down = true; target.downT = 7; target.mode = 'down'; target.bubble = ''; target.bubbleT = 0; }
    var oc2 = SIM.civ(st, target.civId);
    if (myCiv && oc2 && myCiv.id !== oc2.id) {
      // 교전은 외교에도 약간 반영
      if (isHostile) { myCiv.wars++; }
      var relv = SIM.rel(myCiv, oc2);
      if (relv > -20) { SIM.setRel(myCiv, oc2, -8); }
    }
    return {
      ok: true,
      msg: '⚔ ' + target.name + ' (' + ((L.JOBS[target.job] || {}).name || target.job) + ')과 교전 — 상대 체력 ' + Math.max(0, Math.round(target.hp)) + ' · 내 체력 ' + Math.round(me.hp) + (target.hp <= 0 ? ' · 제압!' : '')
    };
  };

  /* ---------- 지도자 전용 행동 ---------- */
  L.leaderAction = function (st, p, me, act) {
    if (!me || !me.isLeader) return { ok: false, msg: '지도자만 할 수 있습니다.' };
    var civ = SIM.civ(st, me.civId);
    if (!civ || !civ.alive) return { ok: false, msg: '문명이 사라졌습니다.' };
    L.syncCiv(civ);
    var people = p._people || [];
    var i, q;
    if (act === 'speech') {
      var cnt = 0, bubbled = 0;
      for (i = 0; i < people.length; i++) {
        q = people[i];
        if (q.civId !== civ.id || q === me || q.down) continue;
        cnt++;
        q.mood = Math.min(100, q.mood + 16); q.faith = Math.min(100, q.faith + 7); q.fear = Math.max(0, q.fear - 5); q.anger = Math.max(0, q.anger - 4);
        if (!q.bubbleT && bubbled < 4) { setBubble(q, pick(Math.random, ['연설에 가슴이 뜨겁다!', '우리 지도자를 믿는다!', '힘내자!', '만세!']), 2.2); bubbled++; }
      }
      civ.pop *= 1.02; civ.tech = Math.min(1.35, civ.tech + 0.003); civ.prosperity = Math.min(100, civ.prosperity + 2);
      me.bubble = '📣 ' + me.title + ' 연설 중…'; me.bubbleT = 2.2;
      remember(me, '국민 연설을 했다', 'speech');
      return { ok: true, msg: '📣 연설 — 주민 ' + Math.max(cnt, 1) + '명 사기 진작 · 인구 +2% · 발전도 +0.3% · 번영도 +2' };
    }
    if (act === 'tax') {
      if (civ.policy !== 'tax') {
        civ.policy = 'tax';
        var gain = 180 + Math.round(civ.pop * 0.0000004);
        me.money += gain;
        for (i = 0; i < people.length; i++) { q = people[i]; if (q.civId === civ.id && !q.down) { q.mood = Math.max(0, q.mood - 7); q.anger = Math.min(100, q.anger + 4); } }
        civ.pop *= 0.992;
        return { ok: true, msg: '💰 세금 징수 — 국고 +' + gain + '닢 · 국민 기분 -7 · 정책: 세금' };
      }
      if (me.money < 120) return { ok: false, msg: '💝 복지 확대에 필요한 국고(120닢)가 부족합니다.' };
      civ.policy = 'welfare';
      me.money -= 120;
      for (i = 0; i < people.length; i++) { q = people[i]; if (q.civId === civ.id && !q.down) { q.mood = Math.min(100, q.mood + 12); q.faith = Math.min(100, q.faith + 4); } }
      civ.pop *= 1.02; civ.tech = Math.min(1.35, civ.tech + 0.002); civ.prosperity = Math.min(100, civ.prosperity + 4);
      return { ok: true, msg: '💝 복지 확대 — 국고 -120닢 · 국민 기분 +12 · 인구 +2% · 정책: 복지' };
    }
    if (act === 'diplomacy') {
      var best = null, br = -999;
      for (i = 0; i < p.civs.length; i++) {
        var o = SIM.civ(st, p.civs[i]);
        if (!o || !o.alive || o.id === civ.id) continue;
        var r = SIM.rel(civ, o);
        if (r > br) { br = r; best = o; }
      }
      if (!best) return { ok: false, msg: '🤝 이 행성에는 외교할 다른 문명이 없습니다.' };
      var nv = SIM.setRel(civ, best, 22);
      SIM.log(st, '🤝 ' + civ.name + ' ' + me.title + '이(가) ' + best.name + '에 외교·동맹을 제안했다. (관계 ' + nv + ')', 'diplo');
      me.bubble = '🤝 ' + best.name + '와 외교 접촉'; me.bubbleT = 2.2;
      remember(me, best.name + '와 외교 접촉 (관계 ' + nv + ')', 'diplo');
      var di = SIM.diploClass(nv);
      return { ok: true, msg: '🤝 ' + best.name + '와 외교 — 관계 ' + nv + ' (' + di.icon + ' ' + di.label + ')' };
    }
    if (act === 'war') {
      var foe = null, lr = 999;
      for (i = 0; i < p.civs.length; i++) {
        var o2 = SIM.civ(st, p.civs[i]);
        if (!o2 || !o2.alive || o2.id === civ.id) continue;
        var r2 = SIM.rel(civ, o2);
        if (r2 < lr) { lr = r2; foe = o2; }
      }
      if (!foe) return { ok: false, msg: '⚔ 이 행성에는 전쟁을 선포할 상대가 없습니다.' };
      SIM.setRel(civ, foe, -200);
      civ.conquerT = 36;
      st.sfxWar = true;
      SIM.log(st, '⚔ ' + civ.name + ' ' + me.title + '이(가) ' + foe.name + '에 전쟁을 선포했다!', 'war');
      me.bubble = '⚔ ' + foe.name + '에 전쟁 선포!'; me.bubbleT = 2.4;
      remember(me, foe.name + '에 전쟁을 선포했다', 'war');
      for (i = 0; i < people.length; i++) { q = people[i]; if (q.civId === civ.id && !q.down) { q.anger = Math.min(100, q.anger + 8); q.fear = Math.min(100, q.fear + 5); } }
      return { ok: true, msg: '⚔ ' + foe.name + '에 전쟁 선포! — 국경 전투가 시작됩니다 (관계 -100)' };
    }
    return { ok: false, msg: '' };
  };

  /* ================= 거대 신 — 충격파·발걸음 ================= */
  L.shockwave = function (st, p) {
    var av = st.avatar;
    if (!av || !av.on) return { ok: false, msg: '신 강림 상태에서만 쓸 수 있습니다' };
    var size = av.size || 1;
    var rad = 0.042 + 0.006 * size;
    var power = 0.45 + size * 0.12;
    var res = SIM.impact(st, p, av.lat, av.lon, rad, power);
    var people = p._people || [];
    var hitN = 0;
    for (var i = 0; i < people.length; i++) {
      var q = people[i];
      if (q.down || q.mode === 'possess') continue;
      var d = angDistLL(q.lat, q.lon, av.lat, av.lon);
      if (d > rad) continue;
      var f = 1 - d / rad;
      q.hp -= (30 + 22 * power) * (0.4 + 0.6 * f);
      q.fear = Math.min(100, q.fear + 40);
      q.anger = Math.min(100, q.anger + 6);
      q.mode = 'react'; q.react = q.trait === 'coward' ? 'flee' : (q.trait === 'brave' || q.trait === 'aggressive' ? 'guard' : (q.trait === 'devout' || q.trait === 'peaceful' ? 'pray' : 'flee'));
      q.reactT = 7; q.sawGod = true;
      remember(q, '신의 충격파에 휩쓸렸다', 'shock');
      setBubble(q, q.trait === 'coward' ? '꺄아악! 살려줘!' : (q.trait === 'brave' ? '버텨라! 방어 태세!' : '신의 분노다…!'), 2.2);
      if (q.hp <= 0) { q.hp = 0; q.down = true; q.downT = 8; q.mode = 'down'; }
      hitN++;
    }
    return { ok: true, msg: '💥 충격파! 도시 ' + res.cities + '곳 파괴 · 주민 ' + hitN + '명 휩쓸림 · 인구 ' + U.fmt(res.popLoss) + '명 감소', res: res, hit: hitN };
  };

  L.stompStep = function (st, p) {
    var av = st.avatar; if (!av || !av.on) return null;
    var size = av.size || 1;
    SIM.addEffect(st, { type: 'quake', planetId: p.id, lat: av.lat, lon: av.lon, dur: 1.3 });
    SIM.addEffect(st, { type: 'ring', planetId: p.id, lat: av.lat, lon: av.lon, dur: 1.1, color: '#ffe6a8' });
    var people = p._people || [];
    var res = null;
    if (size >= 3) {
      if (size >= 8) res = SIM.impact(st, p, av.lat, av.lon, 0.03 + size * 0.0012, 0.3, true);
      for (var i = 0; i < people.length; i++) {
        var q = people[i];
        if (q.down || q.mode === 'possess') continue;
        var d = angDistLL(q.lat, q.lon, av.lat, av.lon);
        var r = 0.02 + size * 0.002;
        if (d < r) {
          q.hp -= 8 + size * 2; q.fear = Math.min(100, q.fear + 18); q.anger = Math.min(100, q.anger + 3);
          q.sawGod = true; q.mode = 'react'; q.react = 'flee'; q.reactT = 5;
          if (!q.bubbleT) setBubble(q, pick(Math.random, ['으악! 발밑이 흔들려!', '거인이 걷는다!', '도망쳐!', '땅이 갈라진다!']), 1.8);
          if (q.hp <= 0) { q.hp = 0; q.down = true; q.downT = 7; q.mode = 'down'; }
        }
      }
    }
    return res;
  };

  /* ================= UI 도우미 ================= */
  L.traitText = function (per) {
    var a = L.TRAIT_BY_ID[per.trait], b = L.TRAIT_BY_ID[per.trait2];
    return (a ? a.icon + ' ' + a.name : '') + (b && per.trait2 !== per.trait ? ' · ' + b.icon + ' ' + b.name : '');
  };
  L.jobName = function (per) {
    if (per.isLeader) return per.title + ' (지도자)';
    return (L.JOBS[per.job] || {}).name || '주민';
  };
  L.jobIcon = function (per) {
    if (per.isLeader) return '👑';
    return (L.JOBS[per.job] || {}).icon || '🧑';
  };
  L.personLabel = function (per) {
    return per.isLeader ? (per.name + ' ' + per.title) : per.name;
  };
  L.leaderOf = function (st, p, civ) {
    if (!p._people) return null;
    if (civ._leaderId && p._pmap[civ._leaderId]) return p._pmap[civ._leaderId];
    for (var i = 0; i < p._people.length; i++) if (p._people[i].civId === civ.id && p._people[i].isLeader) return p._people[i];
    return null;
  };
  L.memTexts = function (per) {
    var out = [];
    for (var i = per.mem.length - 1; i >= 0 && out.length < 3; i--) out.push(per.mem[i].txt);
    return out;
  };

  g.LIFE = L;
})(window);
