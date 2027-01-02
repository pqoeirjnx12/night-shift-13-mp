/* 왜곡 — 공포 메커니즘 확장 (이상현상 관찰 · 은신/숨참기 · 손전등 배터리 · 왜곡 연출 · 교내 방송)
   레퍼런스: The Exit 8(이상현상 관찰) · NIGHTLIGHT(보지 않을 때 바뀌는 집) · The Hum(빛/소리 감지 · 배터리 · 호흡)
              · Alien: Isolation(사물함 은신 · 숨참기 · 소음) · Amnesia(어둠 속 은신 · 등불) · FNAF(자원 관리) */
(function () {
  const WG = (window.WG = window.WG || {});
  const U = WG.U;
  const HX = (WG.HX = {});
  const $ = function (sel) { return document.querySelector(sel); };

  HX.version = 'hx-1';

  // ── 챕터별 데이터 (모두 맵의 열린 칸 좌표로 검증됨) ─────────────────
  const CH_DATA = {
    1: {
      anomalies: [
        { kind: 'text', x: 4.5, z: 1.40, y: 1.66, w: 2.9, h: 1.08, drawText: '야간자율학습', title: '뒤집힌 칠판',
          text: '칠판에는 분명 "2학년 3반 · 야간자율학습"이라고 적혀 있었다.\n지금은 글자가 위아래로 뒤집혀 있다. 거울에 비친 것처럼.\n분필 가루가 아직 아래로 떨어지고 있다.' },
        { kind: 'shadow', x: 14.5, z: 7.75, y: 1.08, big: 2.25, title: '복도 끝의 그림자',
          text: '복도 한가운데 누군가 서 있다.\n손전등을 비춰 보면 흰 교복 윗도리에… 얼굴이 없다.\n눈을 깜빡이는 순간, 거기 있던 것이 한 발짝 다가와 있다.' },
        { kind: 'flip', x: 21.5, z: 12.5, y: 1.55, big: 1.9, title: '천장에 매달린 책상',
          text: '과학실 책상 하나가 천장에 거꾸로 매달려 있다.\n다리 네 개가 위를 향한 채, 흔들리지도 않는다.\n바닥에는 책상 그림자 대신 사람 그림자가 드리워져 있다.' }
      ],
      batteries: [[2.5, 4.5], [22.0, 3.5], [24.5, 13.0]],
      pa: [
        '…월야고등학교 야간 방송입니다. 2학년 3반, 아직 교실에 남은 학생은 즉시 귀가하십시오.',
        '…오늘 밤 뒷문은… 열리지 않습니다. 다시 한 번 말씀드립니다. 뒷문은…',
        '…수영부 윤하 학생을 찾습니다. 보신 분은 방송실로 와 주십시오.'
      ],
      whisper: ['…거기, 뭔가 바뀌었는데…', '…보지 않을 때… 바뀐다…']
    },
    2: {
      anomalies: [
        { kind: 'ring', x: 12.5, z: 6.0, y: 1.3, big: 1.0, title: '공중에 뜬 은반지',
          text: '아무것도 없던 공중에 은반지가 떠 있다.\n천천히 돌 때마다 안쪽의 이름이 달빛에 번쩍인다. — 윤하.\n땅을 파지도 않았는데, 반지는 "나를 찾아왔다"고 말하고 있다.' },
        { kind: 'shadow', x: 8.0, z: 9.0, y: 1.08, big: 2.25, title: '금줄 안쪽의 것',
          text: '금줄 안쪽 숲에서 사람 키만 한 그림자가 고개를 갸웃한다.\n손이 아주 크다. 다섯 손가락이 전부 달렸다.\n비추지 않으면 그 자리에서 움직이지 않는다.' },
        { kind: 'eye', x: 12.5, z: 13.5, y: 1.9, big: 1.5, title: '달 위의 눈',
          text: '하늘에 떠 있던 달의 한가운데가 갈라져 있다.\n그 안에서 붉은 눈동자가 이쪽을 내려다본다.\n눈을 피하면, 시야 구석에서 그것이 따라 움직인다.' }
      ],
      batteries: [[10.5, 7.5], [14.5, 9.0], [11.5, 12.5]],
      pa: [
        '…봉인지에 접근한 자는 봉인석을 만지지 마십시오…',
        '…세 개의 돌을 모두 확인하는 순간… 봉인은 풀립니다…',
        '…반지를… 반지를 가져가지 마라…'
      ],
      whisper: ['…돌이… 하나씩… 보인다…', '…그게 원래 거기 있었느냐…']
    },
    3: {
      anomalies: [
        { kind: 'text', x: 3.5, z: 5.5, y: 1.7, w: 2.2, h: 0.86, drawText: '7교시 저편', title: '거꾸로 붙은 시간표',
          text: '벽에 붙은 시간표가 거꾸로다.\n7교시 "저편", 8교시 "손박령의 시간".\n어제까지 8교시는 "창체"였는데, 여기 있는 시간표는 처음부터 이랬던 척하고 있다.' },
        { kind: 'shadow', x: 21.5, z: 9.5, y: 1.08, big: 2.3, title: '같은 자리의 복제',
          text: '복도 끝에 선박령과 똑같은 그림자가 하나 더 서 있다.\n수업 끝난 아이가 한 명 더 늘어난 것처럼,\n그것은 아주 자연스럽게 이 미로의 일부인 척하고 있다.' },
        { kind: 'eye', x: 15.5, z: 4.5, y: 2.0, big: 1.4, title: '벽에서 내려오는 눈',
          text: '벽지 무늬 사이로 눈동자 하나가 박혀 있다.\n손전등을 옮기면 그 눈도 천천히 이쪽으로 굴러온다.\n"보고 있다"는 것은 서로다.' }
      ],
      batteries: [[13.5, 9.5], [9.5, 13.5], [13.5, 17.5]],
      pa: [
        '…7교시… 저편… 수업 시작합니다…',
        '…손박령의 시간… 손박령의 시간…',
        '…교실 번호가… 거꾸로 읽힌다…'
      ],
      whisper: ['…미로가… 너를 보고 있다…', '…눈을 떼지 마라…']
    },
    4: {
      anomalies: [
        { kind: 'ring', x: 13.5, z: 12.0, y: 1.5, big: 1.05, title: '혼불 속의 얼굴',
          text: '혼불 하나가 사람 얼굴 모양으로 타오르고 있다.\n입 모양이 천천히 "왜곡"이라고 말한다.\n시네온나의 웃음이다.' },
        { kind: 'eye', x: 7.5, z: 8.5, y: 1.9, big: 1.6, title: '영혼들의 시선',
          text: '기둥 사이로 시선이 여럿 박혀 있다.\n떠도는 영혼들이 모두 이쪽을 향해 고개를 돌렸다.\n이곳에서는 사람이 아니라 "혼불"이 먼저 본다.' },
        { kind: 'flip', x: 19.5, z: 14.5, y: 1.6, big: 1.9, title: '거꾸로 선 제단',
          text: '제단 하나가 위아래가 뒤바뀐 채 떠 있다.\n촛농이 아래에서 위로 흐르고, 불꽃이 거꾸로 타오른다.\n영혼계에서는 위도 아래도 정해져 있지 않다.' }
      ],
      batteries: [[3.5, 5.5], [23.5, 6.5], [13.5, 18.5]],
      pa: [
        '…또 하나의 손님이… 오셨습니다…',
        '…혼불을 밝히면… 내가 데려가 주지…',
        '…여기서는… 모두가… 고개를 돌린다…'
      ],
      whisper: ['…고개를… 돌리지 마라…', '…불꽃이… 너를 부른다…']
    },
    5: {
      anomalies: [
        { kind: 'flip', x: 4.5, z: 1.75, y: 1.6, big: 2.0, title: '거꾸로 매달린 의자',
          text: '책상 하나가 천장에, 의자 하나가 그 위에 매달려 있다.\n낮에 본 교실과 같은 배치다. 단지 위아래만 다르다.\n바닥에는 그 그림자가 정상적으로 서 있다.' },
        { kind: 'text', x: 14.5, z: 7.75, y: 1.66, w: 2.6, h: 0.98, drawText: '수영장 → 뒷문', title: '바뀐 화살표',
          text: '게시판의 화살표가 반대를 가리키고 있다.\n"뒷문 → 수영장"이던 글씨가 "수영장 → 뒷문"이 되어 있다.\n어느 쪽으로 가도 결국 물이다.' },
        { kind: 'shadow', x: 21.5, z: 12.5, y: 1.08, big: 2.3, title: '웃는 그림자',
          text: '붉은 비상등 아래 서 있는 그림자가 웃고 있다.\n이 학교에서 웃는 얼굴은 교실에 없는 것들뿐이다.\n비상등이 꺼지는 순간, 거기 서 있던 것은 사라진다.' }
      ],
      batteries: [[4.5, 4.5], [20.5, 13.5], [13.0, 13.5]],
      pa: [
        '…물속에서… 기다리고 있다…',
        '…수영장 문을… 열지 마시오… 열지… 마시오…',
        '…은반지의 주인은… 돌아오고 싶지 않았다…'
      ],
      whisper: ['…천장과 바닥이… 바뀌었다…', '…어느 쪽이 위였지…']
    },
    6: {
      anomalies: [
        { kind: 'ring', x: 15.5, z: 3.5, y: 1.5, big: 1.1, title: '수면 위의 은반지',
          text: '수영장 가장자리 공중에 은반지가 떠 있다.\n안쪽 이름이 천천히 물에 비친다. — 윤하.\n"아직 나를 여기 두지 마."' },
        { kind: 'eye', x: 5.5, z: 17.0, y: 1.8, big: 1.5, title: '거품 속의 눈',
          text: '샤워실 바닥 거품 사이로 눈동자가 올려다본다.\n물을 등지면 힘을 잃는다고 했지만, 물밖에서도 그것은 본다.' },
        { kind: 'shadow', x: 25.5, z: 20.5, y: 1.1, big: 2.35, title: '수영복 차림의 그림자',
          text: '어린 수영부 학생의 그림자가 벽에 붙어 있다.\n물에 들어가려 하지도 않고, 그저 이쪽을 본다.\n발밑에는 물웅덩이가 천천히 커지고 있다.' }
      ],
      batteries: [[4.5, 3.5], [27.5, 19.0], [10.5, 20.5]],
      pa: [
        '…월야고등학교 수영장… 야간 운영 시간입니다…',
        '…입수 전 준비운동을… 잊지 마십시오…',
        '…윤하야… 오늘도… 물결 소리를 들으러 왔어…'
      ],
      whisper: ['…물이… 너를 부른다…', '…거품 안에… 누가 있다…']
    }
  };

  // ── 소용 상태 ───────────────────────────────────────────
  HX.holdTouch = false;
  HX.shift = false;
  HX.anomalyTex = {};
  HX.lastScan = null;

  function cfg() { return U.store.get('hxcfg', null) || { stinger: true, hint: true }; }
  HX.cfg = function () { return cfg(); };
  HX.setCfg = function (patch) {
    const c = Object.assign(cfg(), patch || {});
    U.store.set('hxcfg', c);
    if (WG.Audio) WG.Audio.stingerOn = c.stinger !== false;
    return c;
  };

  function fx(dt) { return Math.max(0, Math.min(1, dt || 0)); }

  function freeCell(x, z) {
    const map = WG.G.mapArr;
    if (!map) return false;
    const mx = Math.floor(x), mz = Math.floor(z);
    if (!map[mz] || map[mz][mx] == null) return false;
    const ch = map[mz][mx];
    if (ch === '#' || ch === '~') return false;
    if (ch >= 'A' && ch <= 'Z') { const d = WG.G.doors && WG.G.doors[ch]; return !!(d && d.open); }
    return true;
  }
  function standable(x, z, r) {
    r = r == null ? 0.24 : r;
    if (!freeCell(x - r, z - r) || !freeCell(x + r, z - r) || !freeCell(x - r, z + r) || !freeCell(x + r, z + r)) return false;
    return freeCell(x, z);
  }

  // ── 사물함 은신처 스캔 ─────────────────────────────────
  function scanHideSpots(def) {
    const out = [];
    const raw = [];
    (def.props || []).forEach(function (p) {
      if (p.type !== 'locker' || p.label) return;   // 조사 대상 사물함(열쇠 등)은 은신처에서 제외
      const dirs = [];
      const rot = p.rot || 0;
      dirs.push([Math.sin(rot), Math.cos(rot)]);
      dirs.push([-Math.sin(rot), -Math.cos(rot)]);
      dirs.push([0, 1], [0, -1], [1, 0], [-1, 0]);
      for (let i = 0; i < dirs.length; i++) {
        const sx = p.x + dirs[i][0] * 0.82, sz = p.z + dirs[i][1] * 0.82;
        if (standable(sx, sz, 0.23)) { raw.push({ x: sx, z: sz, lx: p.x, lz: p.z, rot: rot }); break; }
      }
    });
    // 가까운 중복 제거 · 최대 12개
    raw.forEach(function (s) {
      for (let i = 0; i < out.length; i++) if (U.dist(out[i].x, out[i].z, s.x, s.z) < 0.8) return;
      if (out.length < 12) out.push(s);
    });
    return out;
  }

  // ── 이상현상 캔버스 아트 (2D·3D 공용) ───────────────────
  HX.texCanvas = function (a) {
    if (HX.anomalyTex[a.id] && HX.anomalyTex[a.id]._k === a.kind) return HX.anomalyTex[a.id];
    const isText = a.kind === 'text';
    const W = isText ? 512 : 384, H = isText ? 192 : 384;
    const c = document.createElement('canvas'); c.width = W; c.height = H;
    const g = c.getContext('2d');
    const t = WG.G && WG.G.t || 0;
    if (isText) {
      // 칠판/게시판 전체를 덮는 뒤틀린 판
      g.fillStyle = 'rgba(9,22,18,0.975)'; g.fillRect(0, 0, W, H);
      g.strokeStyle = 'rgba(190,170,120,0.6)'; g.lineWidth = 10; g.strokeRect(8, 8, W - 16, H - 16);
      g.save();
      g.translate(W / 2, H / 2); g.scale(1, -1);
      g.fillStyle = 'rgba(238,228,202,0.95)';
      g.textAlign = 'center'; g.textBaseline = 'middle';
      const txt = (a.drawText || '왜곡').slice(0, 9);
      let fs = 86;
      g.font = '900 ' + fs + 'px "Nanum Brush Script","Black Han Sans",serif';
      const tw = g.measureText(txt).width || 1;
      if (tw > W - 70) { fs = Math.max(34, Math.floor(fs * (W - 70) / tw)); g.font = '900 ' + fs + 'px "Nanum Brush Script","Black Han Sans",serif'; }
      g.fillText(txt, 0, -14);
      g.strokeStyle = 'rgba(200,32,42,0.88)'; g.lineWidth = 6;
      g.beginPath(); g.moveTo(-(W * 0.34), 48); g.lineTo(W * 0.34, 48); g.stroke();
      g.restore();
    } else if (a.kind === 'shadow') {
      // 복도에 서 있는 것: 사람 같지만 사람이 아닌 실루엣 (긴 팔 · 기운 목 · 흰 윗도리)
      g.save();
      const cx = W / 2;
      g.fillStyle = '#04060a';
      g.beginPath(); g.ellipse(cx + 4, 74, 28, 34, 0.12, 0, 7); g.fill();
      g.fillRect(cx - 10, 100, 20, 18);
      g.beginPath();
      g.moveTo(cx - 62, 132); g.quadraticCurveTo(cx - 70, 116, cx - 26, 110);
      g.lineTo(cx + 26, 110); g.quadraticCurveTo(cx + 70, 116, cx + 62, 132);
      g.lineTo(cx + 54, 336); g.lineTo(cx + 26, 300); g.lineTo(cx + 8, 344); g.lineTo(cx - 8, 300);
      g.lineTo(cx - 30, 338); g.lineTo(cx - 54, 336);
      g.closePath(); g.fill();
      g.lineWidth = 16; g.strokeStyle = '#04060a'; g.lineCap = 'round';
      g.beginPath(); g.moveTo(cx - 56, 128); g.quadraticCurveTo(cx - 86, 210, cx - 70, 300); g.stroke();
      g.beginPath(); g.moveTo(cx + 56, 128); g.quadraticCurveTo(cx + 86, 210, cx + 70, 300); g.stroke();
      g.lineWidth = 5;
      for (let k = -1; k <= 1; k++) { g.beginPath(); g.moveTo(cx - 70, 302); g.lineTo(cx - 76 + k * 7, 334); g.stroke(); }
      for (let k = -1; k <= 1; k++) { g.beginPath(); g.moveTo(cx + 70, 302); g.lineTo(cx + 76 + k * 7, 334); g.stroke(); }
      g.fillStyle = 'rgba(220,222,214,0.22)';
      g.beginPath(); g.moveTo(cx - 34, 116); g.lineTo(cx + 34, 116); g.lineTo(cx + 28, 176); g.lineTo(cx - 28, 176); g.closePath(); g.fill();
      g.fillStyle = 'rgba(240,236,220,0.92)';
      g.beginPath(); g.arc(cx - 8, 72, 3.6, 0, 7); g.fill();
      g.beginPath(); g.arc(cx + 13, 73, 3.6, 0, 7); g.fill();
      g.restore();
    } else if (a.kind === 'eye') {
      g.save();
      g.translate(W / 2, H / 2);
      const open = 0.62 + 0.08 * Math.sin(t * 1.3);
      g.fillStyle = 'rgba(6,8,12,0.0)';
      // 눈 흰자
      g.beginPath(); g.moveTo(-150, 0); g.quadraticCurveTo(0, -H * open * 0.62, 150, 0); g.quadraticCurveTo(0, H * open * 0.42, -150, 0); g.closePath();
      const eg = g.createRadialGradient(0, 0, 10, 0, 0, 150);
      eg.addColorStop(0, 'rgba(240,232,214,0.98)'); eg.addColorStop(1, 'rgba(170,160,140,0.85)');
      g.fillStyle = eg; g.fill();
      g.strokeStyle = 'rgba(20,10,12,0.9)'; g.lineWidth = 8; g.stroke();
      // 홍채
      const ig = g.createRadialGradient(0, 0, 6, 0, 0, 56);
      ig.addColorStop(0, '#ff3322'); ig.addColorStop(0.6, '#8a0a14'); ig.addColorStop(1, '#150204');
      g.fillStyle = ig; g.beginPath(); g.arc(0, 0, 54, 0, 7); g.fill();
      g.fillStyle = '#050304'; g.beginPath(); g.arc(0, 0, 22, 0, 7); g.fill();
      g.fillStyle = 'rgba(255,255,255,0.9)'; g.beginPath(); g.arc(-16, -18, 8, 0, 7); g.fill();
      // 핏줄
      g.strokeStyle = 'rgba(150,20,26,0.7)'; g.lineWidth = 2.2;
      for (let i = 0; i < 6; i++) {
        const yy = -34 + i * 13, dir = i % 2 ? 1 : -1;
        g.beginPath(); g.moveTo(dir * 140, yy * 0.3); g.quadraticCurveTo(dir * 100, yy * 0.9, dir * 62, yy * 0.5); g.stroke();
      }
      g.restore();
    } else if (a.kind === 'flip') {
      g.save();
      g.translate(W / 2, H / 2); g.scale(1, -1);
      g.fillStyle = '#070b10'; g.strokeStyle = 'rgba(120,150,170,0.35)'; g.lineWidth = 4;
      // 천장에 매달린 책상 (뒤집힘)
      g.fillStyle = 'rgba(46,58,66,0.95)';
      g.fillRect(-110, -20, 220, 26);
      g.fillStyle = 'rgba(30,40,48,0.95)';
      g.fillRect(-98, 6, 18, 118); g.fillRect(80, 6, 18, 118);
      g.fillRect(-30, 6, 14, 84); g.fillRect(16, 6, 14, 84);
      g.fillStyle = 'rgba(10,14,18,0.95)';
      g.fillRect(-116, -34, 232, 14);
      // 바닥에 드리운 사람 그림자
      g.scale(1, -1);
      g.fillStyle = 'rgba(2,3,6,0.75)';
      g.beginPath(); g.ellipse(0, 150, 34, 12, 0, 0, 7); g.fill();
      g.beginPath(); g.ellipse(0, 108, 24, 44, 0, 0, 7); g.fill();
      g.beginPath(); g.arc(0, 56, 17, 0, 7); g.fill();
      g.restore();
    } else if (a.kind === 'ring') {
      g.save();
      g.translate(W / 2, H / 2);
      const rg = g.createRadialGradient(0, 0, 10, 0, 0, 170);
      rg.addColorStop(0, 'rgba(210,235,255,0.34)'); rg.addColorStop(1, 'rgba(210,235,255,0)');
      g.fillStyle = rg; g.beginPath(); g.arc(0, 0, 170, 0, 7); g.fill();
      g.strokeStyle = '#dbe8f4'; g.lineWidth = 26;
      g.beginPath(); g.ellipse(0, 0, 86, 86 * (0.62 + 0.1 * Math.sin(t * 1.6)), 0, 0, 7); g.stroke();
      g.strokeStyle = 'rgba(255,255,255,0.9)'; g.lineWidth = 6;
      g.beginPath(); g.ellipse(-8, -10, 78, 78 * (0.62 + 0.1 * Math.sin(t * 1.6)), 0, Math.PI * 0.9, Math.PI * 1.5); g.stroke();
      g.fillStyle = 'rgba(255,90,80,0.9)';
      g.font = '700 30px serif'; g.textAlign = 'center';
      g.fillText('윤하', 0, 66);
      g.restore();
    }
    c._k = a.kind;
    HX.anomalyTex[a.id] = c;
    return c;
  };

  // ── 셋업 (G.setupChapter 끝에서 호출) ───────────────────
  HX.setup = function () {
    const G = WG.G;
    const ch = G.ch;
    const data = CH_DATA[ch] || CH_DATA[1];
    if (!G._restoringCp) G.battery = 1;
    if (G.battery == null) G.battery = 1;
    G.hide = null;
    HX.holdTouch = false; HX.shift = false;
    G.warp = 0;
    HX.anomalyTex = {};
    HX.paIdx = 0; HX.paT = 14 + Math.random() * 8;
    HX.whispT = 0; HX.glitchT = 0;
    HX.exam = null;
    // 이상현상
    G.anomalies = (data.anomalies || []).map(function (a, i) {
      return Object.assign({ id: 'an' + i, state: 'dormant', cd: 5 + i * 4 + Math.random() * 3, t: 0, seenT: 0, hot: 0 }, a);
    });
    // 배터리 아이템 추가
    (data.batteries || []).forEach(function (b, i) {
      G.items.push({ id: 'batt_' + i, type: 'battery', x: b[0], z: b[1], y: 0.88, name: '예비 배터리', label: '배터리 줍기', collected: false });
    });
    // 은신처
    G.hideSpots = scanHideSpots(WG.Worlds[ch] || {});
    // 3D 마커
    try { if (WG.GL && WG.GL.ok && WG.GL.setAnomalies) WG.GL.setAnomalies(G.anomalies); } catch (e) {}
    // UI 정리
    if ($('#hideview')) $('#hideview').classList.remove('on');
    if ($('#breath-wrap')) $('#breath-wrap').classList.add('hidden');
    if ($('#examine')) $('#examine').classList.add('hidden');
    if ($('#subtitle')) $('#subtitle').classList.remove('on');
    if ($('#btn-breath')) $('#btn-breath').classList.add('hidden');
    HX.closeExamine(true);
  };

  HX.setBattery = function (v) { WG.G.battery = U.clamp(v == null ? 1 : v, 0, 1); };
  HX.pickupBattery = function (it) {
    const G = WG.G;
    G.battery = Math.min(1, (G.battery == null ? 1 : G.battery) + 0.5);
    WG.UI.toast('🔋 예비 배터리 획득 — 손전등 +50%', 'key');
    WG.Audio.play('battPick', 0.8);
    if (WG.GL && WG.GL.ok) WG.GL.burst('pickup', it.x, it.z, 0x9fe870, 1.0);
    WG.UI.updateHud();
    if (!G._restoringCp) G.scheduleCheckpoint();
    void it;
  };

  HX.toggleFlash = function () {
    const G = WG.G;
    if (!G.flashOn && G.battery != null && G.battery <= 0.001) {
      WG.UI.toast('손전등에 불이 들어오지 않는다. 배터리가 다 됐다.', 'warn');
      WG.Audio.play('wrong', 0.5);
      return false;
    }
    G.flashOn = !G.flashOn;
    WG.Audio.unlock();
    WG.Audio.play('click', 0.5);
    WG.UI.updateHudLight();
    return true;
  };

  // ── 시야/소리 감지 배율 (3장 손박령 추격에 사용) ─────────
  HX.sightMul = function (e) {
    const G = WG.G;
    if (G.hide && G.hide.on) return 0;
    let m = 1;
    if (G.flashOn) m *= 1.22; else m *= 0.66;
    if (G.sprinting) m *= 1.16;
    if (G.battery != null && G.battery < 0.18) m *= 0.9;
    if (e && e.type === 'hand' && (e.crawl > 0)) m *= 1.12;
    return m;
  };
  HX.blockHurt = function () {
    const G = WG.G;
    return !!(G.hide && G.hide.on && G.hide.detected < 1);
  };

  // ── 프롬프트(가까운 은신처 · 이상현상 · 숨에서 나오기) ──
  function nearestHideSpot() {
    const G = WG.G;
    if (!G.hideSpots || !G.player) return null;
    let best = null, bd = 1.5;
    for (let i = 0; i < G.hideSpots.length; i++) {
      const s = G.hideSpots[i];
      const d = U.dist(G.player.x, G.player.z, s.x, s.z);
      if (d < bd) { bd = d; best = s; }
    }
    return best;
  }
  function nearestAnomaly() {
    const G = WG.G;
    if (!G.anomalies || !G.player) return null;
    let best = null, bd = 2.6;
    for (let i = 0; i < G.anomalies.length; i++) {
      const a = G.anomalies[i];
      if (a.state !== 'warped' && a.state !== 'found') continue;
      const d = U.dist(G.player.x, G.player.z, a.x, a.z);
      if (d < bd) { bd = d; best = a; }
    }
    return best;
  }
  HX.autoOn = function () { return !!(WG.Auto && WG.Auto.on); };

  HX.hxPrompt = function () {
    const G = WG.G;
    if (!G || G.phase !== 'play') return null;
    if (G.hide && G.hide.on) return { kind: 'unhide', label: '사물함에서 나온다', x: G.player.x, z: G.player.z };
    if (HX.autoOn()) return null;
    const gi = G.nearestInteract ? G.nearestInteract() : null;
    const dG = gi ? U.dist(G.player.x, G.player.z, gi.x, gi.z) : 1e9;
    const a = nearestAnomaly();
    if (a) {
      const dA = U.dist(G.player.x, G.player.z, a.x, a.z);
      const prio = a.state === 'found' ? 2.2 : 1.8;
      if (dA <= prio || dG >= dA - 0.12) return { kind: 'anomaly', label: '이상현상 조사 — ' + a.title, x: a.x, z: a.z, anomaly: a };
    }
    const s = nearestHideSpot();
    if (s) {
      const dS = U.dist(G.player.x, G.player.z, s.x, s.z);
      // 게임의 조사 대상(열쇠·쪽지·문 등)이 1.05m 안에 있으면 그쪽이 우선이다
      if (dS < dG - 0.15 && dG > 1.05) return { kind: 'hide', label: '사물함에 숨는다', x: s.x, z: s.z, spot: s };
    }
    return null;
  };

  HX.tryInteract = function () {
    const G = WG.G;
    if (!G || G.phase !== 'play') return false;
    if (G.hide && G.hide.on) { exitHide(); return true; }
    if (HX.autoOn()) return false;
    const hp = HX.hxPrompt();
    if (!hp) return false;
    if (hp.kind === 'anomaly') { openExamine(hp.anomaly); return true; }
    if (hp.kind === 'hide') { enterHide(hp.spot); return true; }
    return false;
  };

  // ── 조사 확대 모달 (이상현상 정화) ──────────────────────
  function openExamine(a) {
    const G = WG.G;
    HX.exam = a;
    a.state = 'found'; a.seenT = 0;
    $('#ex-tag').textContent = '이상현상 · 歪曲';
    $('#ex-title').textContent = a.title;
    $('#ex-text').textContent = a.text || '';
    $('#ex-fix').textContent = a.state === 'cleared' ? '이미 바로잡았다' : '바로잡기';
    $('#ex-fix').disabled = a.state === 'cleared';
    const art = $('#ex-art');
    try {
      const c = HX.texCanvas(a);
      art.innerHTML = '';
      const img = document.createElement('canvas');
      img.width = 220; img.height = 220;
      const ig = img.getContext('2d');
      const ar = c.width / c.height;
      const dw = ar > 1 ? 220 : 220 * ar, dh = ar > 1 ? 220 / ar : 220;
      ig.drawImage(c, (220 - dw) / 2, (220 - dh) / 2, dw, dh);
      img.className = 'ex-img';
      art.appendChild(img);
    } catch (e) { art.innerHTML = ''; }
    $('#examine').classList.remove('hidden');
    G.paused = true;
    if (WG.UI && WG.UI._resetLook) WG.UI._resetLook();
    WG.Audio.play(a.state === 'found' ? 'static' : 'gaze', 0.5);
  }
  HX.closeExamine = function (silent) {
    const el = $('#examine');
    if (el) el.classList.add('hidden');
    HX.exam = null;
    const G = WG.G;
    if (G && G.phase === 'play') G.paused = false;
    if (WG.UI && WG.UI._resetLook) WG.UI._resetLook();
    void silent;
  };
  function fixAnomaly(a) {
    const G = WG.G;
    if (!a || a.state === 'cleared') return;
    a.state = 'cleared'; a.t = 0;
    G.ammo = Math.min(9, G.ammo + 1);
    G.fear = Math.max(0, (G.fear || 0) - 0.5);
    G.ink = 0;
    G.flashOn = true;
    HX.closeExamine();
    WG.Audio.play('exorcise', 0.85);
    WG.Audio.play('seal', 0.6);
    if (WG.GL && WG.GL.ok) { WG.GL.burst('seal', a.x, a.z, 0xff6a6a, 1.4); WG.GL.setAnomaly(a.id, false, 0); }
    WG.UI.flashScreen('#ffd9c8', 0.22);
    const left = G.anomalies.filter(function (x) { return x.state === 'warped' || x.state === 'found'; }).length;
    if (left === 0) {
      G.battery = Math.min(1, (G.battery || 0) + 0.35);
      WG.UI.toast('✦ 왜곡을 바로잡았다. 주변의 일그러짐이 잦아든다. (부적 +1 · 전지 +35%)', 'good');
    } else {
      WG.UI.toast('✦ 왜곡을 바로잡았다. (부적 +1) — 남은 이상현상 ' + left, 'good');
    }
    WG.UI.updateHud();
    if (!G._restoringCp) G.scheduleCheckpoint();
  }

  // ── 은신 · 숨참기 ─────────────────────────────────────
  function enterHide(s) {
    const G = WG.G;
    if (!s) return;
    G.hide = { on: true, spot: s, t: 0, breath: 1, detected: 0, holding: false, lockT: 0, yaw0: G.player.a, threat: 0 };
    G.flashOn = false;
    G.fear = Math.max(G.fear || 0, 0.18);
    WG.Audio.play('lockerIn', 0.85);
    WG.Audio.play('heartbeat', 0.5);
    $('#hideview').classList.add('on');
    $('#breath-wrap').classList.remove('hidden');
    if ($('#btn-breath')) $('#btn-breath').classList.remove('hidden');
    if ($('#btn-hide')) $('#btn-hide').classList.add('on');
    WG.UI.toast('사물함 안. 숨을 죽여라 — Shift(버튼) 길게 = 숨참기, F(조사) = 나오기', 'note');
    WG.UI.updateHudLight();
  }
  function exitHide(forced) {
    const G = WG.G;
    if (!G.hide) return;
    G.hide = null;
    HX.holdTouch = false;
    $('#hideview').classList.remove('on');
    $('#breath-wrap').classList.add('hidden');
    if ($('#btn-breath')) $('#btn-breath').classList.add('hidden');
    if ($('#btn-hide')) $('#btn-hide').classList.remove('on');
    if (!forced) WG.Audio.play('door', 0.55, 1.3);
    WG.UI.updateHudLight();
    void forced;
  }
  HX.toggleHide = function () {
    const G = WG.G;
    if (!G || G.phase !== 'play') return;
    if (G.hide && G.hide.on) { exitHide(); return; }
    const s = nearestHideSpot();
    if (s) enterHide(s);
    else WG.UI.toast('가까이에 숨을 사물함이 없다.', 'warn');
  };
  HX.exitHide = exitHide;

  // ── 교내 방송 · 자막 ──────────────────────────────────
  HX.say = function (text, dur, kind) {
    const el = $('#subtitle');
    if (!el) return;
    el.textContent = text;
    el.classList.toggle('whisper', kind === 'whisper');
    el.classList.add('on');
    clearTimeout(HX._sayT);
    HX._sayT = setTimeout(function () { el.classList.remove('on'); }, Math.max(600, (dur || 3.2) * 1000));
  };
  function broadcast(dt) {
    const G = WG.G;
    const data = CH_DATA[G.ch] || CH_DATA[1];
    if (!data || !data.pa || !data.pa.length) return;
    HX.paT -= dt;
    if (HX.paT <= 0) {
      HX.paT = 34 + Math.random() * 18;
      if (HX.paIdx >= data.pa.length) return;
      const line = data.pa[HX.paIdx++];
      WG.Audio.play('paChime', 0.75);
      HX._paSayT = setTimeout(function () {
        if (WG.G.phase !== 'play' || (WG.G.hide && WG.G.hide.on)) return;
        WG.Audio.play('static', 0.28);
        HX.say(line, 5.2);
      }, 900);
    }
  }

  // ── 업데이트 (G.update의 play 루프에서 호출) ─────────────
  HX.update = function (dt) {
    const G = WG.G;
    if (!G || !G.player) return;
    const p = G.player;
    // ── 손전등 배터리 ──
    if (G.battery == null) G.battery = 1;
    if (G.flashOn && !(G.hide && G.hide.on)) {
      G.battery -= dt * 0.0042;
      if (G.battery <= 0) {
        G.battery = 0; G.flashOn = false;
        WG.Audio.play('wrong', 0.6); WG.Audio.play('static', 0.35);
        WG.UI.toast('배터리가 방전됐다. 손전등이 꺼졌다.', 'warn');
        G.flicker(1.2);
      } else if (G.battery < 0.2) {
        if (Math.random() < dt * 0.9) G.fx.flashFlicker *= 0.35;
        if (Math.random() < dt * 0.08) WG.Audio.play('buzz', 0.25);
      }
    }
    // ── 이상현상 ──
    for (let i = 0; i < G.anomalies.length; i++) {
      const a = G.anomalies[i];
      if (a.state === 'cleared') continue;
      const d = U.dist(p.x, p.z, a.x, a.z);
      const ang = Math.abs(U.angDiff(Math.atan2(a.x - p.x, -(a.z - p.z)), p.a));
      const inView = d < 13 && ang < 0.62 && G.losClear(p.x, p.z, a.x, a.z);
      const near = d < 7.5 && ang < 0.9 && G.losClear(p.x, p.z, a.x, a.z);
      if (a.state === 'dormant') {
        a.cd -= dt;
        if (a.cd <= 0 && !inView && d > 3.0 && !(G.hide && G.hide.on)) {
          a.state = 'warped'; a.t = 0; a.hot = 0;
          WG.Audio.play('warpSwell', 0.5);
          G.fear = Math.max(G.fear || 0, 0.35);
          try { if (WG.GL && WG.GL.ok && WG.GL.setAnomaly) WG.GL.setAnomaly(a.id, true, 1); } catch (e) {}
        }
      } else {
        a.t += dt;
        if (near && d < 6.0) a.hot = Math.min(1, a.hot + dt * 2.2); else a.hot = Math.max(0, a.hot - dt * 1.4);
        if (a.state === 'warped' && near && d < 4.2 && a.hot > 0.5) {
          a.state = 'found';
          WG.Audio.play('gaze', 0.7);
          WG.UI.toast('👁 무엇인가 뒤틀려 있다 — 가까이에서 조사하자.', 'warn');
        }
        if (WG.GL && WG.GL.ok && WG.GL.showAnomaly) WG.GL.showAnomaly(a.id, true, 0.72 + 0.28 * Math.sin(a.t * 3.1));
      }
    }
    // ── 교내 방송 · 속삭임 ──
    broadcast(dt);
    if (G.anomalies.some(function (a) { return a.state === 'warped' || a.state === 'found'; })) {
      HX.whispT -= dt;
      if (HX.whispT <= 0) {
        HX.whispT = 7 + Math.random() * 6;
        const data = CH_DATA[G.ch];
        if (data && data.whisper && data.whisper.length && !(G.hide && G.hide.on)) {
          WG.Audio.play('whisper', 0.4);
          HX.say(data.whisper[Math.floor(Math.random() * data.whisper.length)], 2.4, 'whisper');
          G.fear = Math.min(1, (G.fear || 0) + 0.08);
        }
      }
    }
    // ── 은신 상태 ──
    if (G.hide && G.hide.on) updateHidden(dt);
    // ── 왜곡도 (위험·멘탈·이상현상 연동) ──
    const unresolved = G.anomalies.filter(function (a) { return a.state === 'warped' || a.state === 'found'; }).length;
    const dark = !G.flashOn;
    let target = unresolved * 0.22 + (G.fx.danger || 0) * 0.4 + (G.fear || 0) * 0.22;
    if (dark) target += 0.1;
    if (G.battery < 0.15) target += 0.12;
    if (G.ch === 3 || G.ch === 5) target += 0.08;
    target = Math.min(1, target);
    G.warp = (G.warp || 0) + (target - (G.warp || 0)) * Math.min(1, dt * 2.2);
    if (G.warp > 0.42) {
      HX.glitchT -= dt;
      if (HX.glitchT <= 0) {
        HX.glitchT = 3.2 + Math.random() * 4;
        WG.Audio.play('static', 0.16 + G.warp * 0.24);
        WG.UI.flashScreen('#ff2a4a', 0.08);
        G.fear = Math.min(1, (G.fear || 0) + 0.06);
        if (G.warp > 0.72 && Math.random() < 0.5 && WG.UI.silhouette) WG.UI.silhouette('ghost', { mode: 'flick', vol: 0.4 });
      }
    }
    // 어둠 공포: 손전등을 끄고 있으면 시야가 닫히고 기척이 가까워진다
    if (dark && !(G.hide && G.hide.on)) {
      HX.darkT = (HX.darkT || 0) + dt;
      if (HX.darkT > 5) {
        HX.darkT = 0;
        G.fear = Math.min(1, (G.fear || 0) + 0.12);
        WG.Audio.play('whisper', 0.34);
        if (Math.random() < 0.4) HX.say('…어둠 속에서… 무언가가 숨을 쉰다…', 2.2, 'whisper');
      }
    } else HX.darkT = 0;
    if (G.hide && G.hide.on) updateHideCamera(dt);
  };

  function updateHidden(dt) {
    const G = WG.G;
    const h = G.hide;
    h.t += dt;
    // 이동 입력 차단 (시야 회전은 허용)
    G.input.ax = 0; G.input.ay = 0;
    G.input.fwd = G.input.back = G.input.left = G.input.right = false;
    G.moving = false; G.sprinting = false;
    if (G.player.vx) { G.player.vx *= 0.6; G.player.vz *= 0.6; }
    if (h.lockT > 0) h.lockT -= dt;
    // 숨참기
    const holding = (HX.shift || HX.holdTouch) && h.lockT <= 0;
    h.holding = holding;
    if (holding) {
      h.breath -= dt / 4.4;
      if (h.breath <= 0) {
        h.breath = 0.22; h.lockT = 1.15;
        h.detected = Math.min(1, h.detected + 0.55);
        G.fear = Math.min(1, (G.fear || 0) + 0.35);
        WG.Audio.play('gasp', 0.9);
        WG.UI.flashScreen('#ff4a4a', 0.2);
        WG.UI.toast('숨이 터졌다! 사물함 밖으로 숨소리가 샌다.', 'warn');
      }
    } else {
      h.breath = Math.min(1, h.breath + dt / 3.1);
    }
    // 위협도: 가장 가까운 괴물
    let best = 1e9, who = null;
    for (let i = 0; i < G.enemies.length; i++) {
      const e = G.enemies[i];
      if (e.dead || e.type === 'soul') continue;
      if (e.type === 'otter' && e.state === 'dormant') continue;
      const d = U.dist(G.player.x, G.player.z, e.x, e.z);
      if (d < best) { best = d; who = e; }
    }
    const threat = best < 7.5 ? Math.max(0, 1 - best / 7.5) : 0;
    h.threat = threat;
    if (threat > 0.02) {
      let noise = threat * (holding ? 0.10 : 1.0);
      if (h.breath < 0.3) noise *= 1.4;
      h.detected = U.clamp(h.detected + (noise * 1.35 - 0.24) * dt, 0, 1.2);
      G.fear = Math.max(G.fear || 0, threat * 0.85);
      if (threat > 0.35 && Math.random() < dt * 1.5) WG.Audio.play('stepFar', 0.32, 0.8 + Math.random() * 0.3);
    } else {
      h.detected = Math.max(0, h.detected - dt * 0.9);
    }
    if (h.detected >= 1) {
      // 발각 — 사물함이 열리고 끌려 나온다
      const ex = who ? who.x : G.player.x, ez = who ? who.z : G.player.z;
      h.detected = 0;
      G.hide = null;
      $('#hideview').classList.remove('on');
      $('#breath-wrap').classList.add('hidden');
      if ($('#btn-breath')) $('#btn-breath').classList.add('hidden');
      if ($('#btn-hide')) $('#btn-hide').classList.remove('on');
      WG.Audio.play('doorSlam', 0.95);
      G.scare('ghost', { short: true, sound: 'jumpscare', vol: 0.9, flash: false, fear: 1 });
      WG.UI.toast('❗ 발각되었다 — 사물함이 뜯겨 나온다!', 'warn');
      G.invuln = 0;
      G.hurt(1, ex, ez);
      if (who) { who.lastSeen = 3.2; who.target = { x: G.player.x, z: G.player.z }; who.stun = Math.max(0, (who.stun || 0)); }
      WG.UI.updateHudLight();
    }
  }

  function updateHideCamera() {
    const G = WG.G;
    const h = G.hide;
    if (!h) return;
    const p = G.player;
    // 사물함 틈으로 이쪽만 본다 (±0.65rad)
    const rel = U.angDiff(p.a, h.yaw0);
    p.a = h.yaw0 + U.clamp(rel, -0.65, 0.65);
    p.pitch = U.clamp(p.pitch || 0, -0.45, 0.38);
  }

  // ── 2D 폴백 그리기 (rc2d.js R.draw에서 호출) ─────────────
  HX.draw2d = function (ctx, W, H, t) {
    const G = WG.G;
    if (!G || !G.anomalies || !G.player || G.phase !== 'play') return;
    const R = WG.RC2D;
    if (!R || !R.project) return;
    for (let i = 0; i < G.anomalies.length; i++) {
      const a = G.anomalies[i];
      if (a.state === 'dormant' || a.state === 'cleared') continue;
      if (!G.losClear(G.player.x, G.player.z, a.x, a.z)) continue;
      const pr = R.project(a.x, a.z, a.y);
      if (!pr) continue;
      if (pr.depth > 16) continue;
      const d = U.dist(G.player.x, G.player.z, a.x, a.z);
      const ang = Math.abs(U.angDiff(Math.atan2(a.x - G.player.x, -(a.z - G.player.z)), G.player.a));
      if (ang > 1.05) continue;
      const c = HX.texCanvas(a);
      const scale = (H * 0.5) / Math.tan(36 * Math.PI / 180);   // rc2d와 같은 세로 72° 초점
      const szW = Math.max(8, (a.w || a.big || 2) * scale / pr.depth);
      const szH = Math.max(6, (a.h || a.big || 2) * scale / pr.depth);
      const sz = Math.max(szW, szH);
      const alpha = U.clamp(1.15 - d * 0.045, 0.35, 1) * (0.82 + 0.18 * Math.sin(t * 3 + i));
      ctx.save();
      ctx.globalAlpha = alpha;
      // 붉은 험광
      ctx.globalCompositeOperation = 'lighter';
      const gr = ctx.createRadialGradient(pr.sx, pr.sy, sz * 0.05, pr.sx, pr.sy, sz * 0.8);
      gr.addColorStop(0, 'rgba(255,40,70,' + (0.22 * (0.6 + 0.4 * Math.sin(t * 4 + i))).toFixed(3) + ')');
      gr.addColorStop(1, 'rgba(255,40,70,0)');
      ctx.fillStyle = gr; ctx.beginPath(); ctx.arc(pr.sx, pr.sy, sz * 0.8, 0, 7); ctx.fill();
      ctx.globalCompositeOperation = 'source-over';
      // 가로 찢김(글리치)
      const slices = 5;
      const cw0 = c.width, ch0 = c.height;
      for (let s = 0; s < slices; s++) {
        const sy0 = s / slices * ch0, sh0 = ch0 / slices;
        const off = (a.hot > 0.5 || Math.sin(t * 9 + s + i * 2) > 0.86) ? Math.sin(t * 40 + s * 3) * szW * 0.05 : 0;
        ctx.drawImage(c, 0, sy0, cw0, sh0, pr.sx - szW / 2 + off, pr.sy - szH / 2 + (s / slices) * szH, szW, szH / slices + 0.6);
      }
      ctx.restore();
      // 발견 표시 링
      if (a.state === 'found' && d < 5.5) {
        ctx.save();
        ctx.strokeStyle = 'rgba(255,80,80,' + (0.35 + 0.3 * Math.abs(Math.sin(t * 5))).toFixed(3) + ')';
        ctx.lineWidth = 2;
        ctx.beginPath(); ctx.arc(pr.sx, pr.sy, sz * 0.56, 0, 7); ctx.stroke();
        ctx.restore();
      }
    }
  };

  // ── HUD ────────────────────────────────────────────────
  HX.hudLight = function () {
    const G = WG.G;
    if (!G) return;
    const bf = $('#batt-fill');
    if (bf) {
      const b = G.battery == null ? 1 : G.battery;
      bf.style.width = (Math.max(0, b) * 100).toFixed(0) + '%';
      bf.classList.toggle('low', b < 0.2);
    }
    const br = $('#breath-wrap');
    if (br) {
      const h = G.hide && G.hide.on ? G.hide : null;
      br.classList.toggle('hidden', !h);
      if (h) {
        const fill = $('#breath-fill');
        if (fill) {
          fill.style.width = (h.breath * 100).toFixed(0) + '%';
          fill.classList.toggle('low', h.breath < 0.3);
          fill.classList.toggle('hold', !!h.holding);
        }
        const det = $('#hide-detect');
        if (det) det.style.width = (Math.min(1, h.detected) * 100).toFixed(0) + '%';
        br.classList.toggle('danger', h.threat > 0.35);
        br.classList.toggle('hold', !!h.holding);
      }
    }
    // 왜곡도 → CSS
    const app = document.getElementById('app');
    const wv = Math.max(0, Math.min(1, (G.warp || 0)));
    if (app) {
      app.style.setProperty('--warp', wv.toFixed(3));
      app.classList.toggle('warping', wv > 0.3);
      app.classList.toggle('warp-hi', wv > 0.62);
    }
    const wl = $('#vfx-warp');
    if (wl) wl.style.opacity = String(U.clamp((wv - 0.06) * 1.0, 0, 0.9));
  };

  // ── 버튼 · 키 연결 ─────────────────────────────────────
  HX.attach = function () {
    const doc = document;
    // 설정 저장값 반영
    try { WG.Audio.stingerOn = cfg().stinger !== false; } catch (e) {}
    // 터치: 숨기 버튼
    const bh = $('#btn-hide');
    if (bh) {
      let last = 0;
      const h = function (e) {
        if (e.cancelable) e.preventDefault();
        e.stopPropagation();
        const now = performance.now();
        if (now - last < 140) return;
        last = now;
        WG.Audio.unlock();
        HX.toggleHide();
      };
      bh.addEventListener('touchstart', h, { passive: false });
      bh.addEventListener('mousedown', function (e) { if (doc.body.classList.contains('touch')) return; h(e); });
    }
    // 터치: 숨참기 (길게 누르는 동안)
    const bb = $('#btn-breath');
    if (bb) {
      const down = function (e) { if (e.cancelable) e.preventDefault(); e.stopPropagation(); HX.holdTouch = true; bb.classList.add('on'); WG.Audio.unlock(); };
      const up = function (e) { if (e.cancelable) e.preventDefault(); HX.holdTouch = false; bb.classList.remove('on'); };
      bb.addEventListener('touchstart', down, { passive: false });
      bb.addEventListener('touchend', up);
      bb.addEventListener('touchcancel', up);
      bb.addEventListener('mousedown', function (e) { e.preventDefault(); down(e); });
      window.addEventListener('mouseup', function () { if (HX.holdTouch) { HX.holdTouch = false; bb.classList.remove('on'); } });
    }
    // 키보드: C = 숨기/나오기, Shift = (숨었을 때) 숨참기
    window.addEventListener('keydown', function (e) {
      if (e.repeat) return;
      if (e.code === 'ShiftLeft' || e.code === 'ShiftRight') HX.shift = true;
      if (!WG.UI || !WG.UI.inGame) return;
      if (e.code === 'KeyC') { if (WG.G.phase === 'play') HX.toggleHide(); }
    });
    window.addEventListener('keyup', function (e) {
      if (e.code === 'ShiftLeft' || e.code === 'ShiftRight') HX.shift = false;
    });
    window.addEventListener('blur', function () { HX.shift = false; HX.holdTouch = false; });

    // 조사 모달 버튼
    const exFix = $('#ex-fix'), exClose = $('#ex-close');
    if (exFix) exFix.addEventListener('click', function () { fixAnomaly(HX.exam); });
    if (exClose) exClose.addEventListener('click', function () { if (HX.exam) { WG.Audio.play('click', 0.4); } HX.closeExamine(); });
    UIHook();

    // 일시정지: 연출 설정 토글
    const stg = $('#set-stinger'), stgHint = $('#set-anomaly-hint');
    if (stg) {
      const sync = function () { stg.textContent = cfg().stinger !== false ? '켜짐' : '꺼짐'; stg.classList.toggle('on', cfg().stinger !== false); };
      sync();
      stg.addEventListener('click', function () { HX.setCfg({ stinger: cfg().stinger === false }); sync(); });
    }
    if (stgHint) {
      const sync = function () { stgHint.textContent = cfg().hint !== false ? '켜짐' : '꺼짐'; stgHint.classList.toggle('on', cfg().hint !== false); };
      sync();
      stgHint.addEventListener('click', function () { HX.setCfg({ hint: cfg().hint === false }); sync(); });
    }
  };

  // UI 훅: 프롬프트 우선순위 · Esc로 조사 모달 닫기
  function UIHook() {
    const UI = WG.UI;
    if (UI._hxHooked) return;
    UI._hxHooked = true;
    UI._exOpen = function () { const el = $('#examine'); return el && !el.classList.contains('hidden'); };
    UI._exClose = function () { HX.closeExamine(); };
    const basePrompt = UI.updatePrompt;
    UI.updatePrompt = function (o) {
      const hx = HX.hxPrompt();
      if (hx) {
        const el = $('#prompt');
        el.classList.remove('hidden');
        $('#prompt-key').textContent = (document.body.classList.contains('touch') ? '조사' : (hx.kind === 'hide' ? 'C' : 'F'));
        $('#prompt-text').textContent = hx.label;
        const ub = $('#btn-use');
        if (ub) ub.classList.toggle('ready', true);
        return;
      }
      basePrompt(o);
    };
  }

  // DOMContentLoaded에서 UI.boot 뒤에 실행된다
  window.addEventListener('DOMContentLoaded', function () {
    setTimeout(function () { try { HX.attach(); } catch (e) { console.warn('HX attach', e); } }, 60);
  });
})();
