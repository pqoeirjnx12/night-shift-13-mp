/* 크라운 로얄 : 아레나 — UI (홈·덱 편성·멀티·전투 HUD·카드 조작·결과) */
(function () {
  const RY = window.RY, C = RY.C, E = RY.Engine, Rn = RY.Render, A = RY.Audio, Net = RY.Net;
  const $ = (id) => document.getElementById(id);
  const EMOJIS = ['😂', '👍', '😱', '😡'];
  const EMI = { knight: '🗡️', archers: '🏹', giant: '🗿', skarmy: '💀', minipekka: '🤖', babydragon: '🐲', hog: '🐗', wizard: '🧙', valkyrie: '🪓', musketeer: '🔫', speargoblins: '👺', minions: '😈', barbarians: '🪖', fireball: '🔥', arrows: '🏹', zap: '⚡', rocket: '🚀', cannon: '💣', inferno: '🔥' };
  const REASON_TXT = {
    king: '킹 타워 파괴! 완벽한 승리',
    sudden: '연장전 서든 데스 — 먼저 타워를 무너뜨렸다!',
    time: '시간 종료 — 크라운 우세',
    tiebreak: '타이브레이커 — 남은 타워 체력 우세',
    draw: '무승부',
    surrender: '항복했습니다',
  };

  const S = {
    screen: 'home', st: null, cfg: null, myId: 0, isGuest: false, online: false,
    deck: [], stats: { wins: 0, losses: 0, draws: 0, crowns: 0, games: 0 },
    sel: null, drag: null, hover: null,
    countdown: 0, cdShown: '', paused: false, resultShown: false, resultDelay: 0,
    handKey: '', nextKey: '', emoteOpen: false,
    guestGhosts: [], emoteTimers: {}, bannerTimer: null, toastTimer: null,
    multiMode: '1v1', lobby: [], netReady: false,
  };

  /* ---------------- 저장 ---------------- */
  function loadDeck() {
    try {
      const a = JSON.parse(localStorage.getItem('royale_deck_v1'));
      if (Array.isArray(a) && a.length === 8 && a.every((id) => RY.CARDS[id])) return a;
    } catch (e) {}
    return RY.DEFAULT_DECK.slice();
  }
  function saveDeckLocal(a) { try { localStorage.setItem('royale_deck_v1', JSON.stringify(a)); } catch (e) {} }
  function loadStats() {
    try {
      const s = JSON.parse(localStorage.getItem('royale_stats_v1'));
      if (s && typeof s === 'object') return Object.assign({ wins: 0, losses: 0, draws: 0, crowns: 0, games: 0 }, s);
    } catch (e) {}
    return { wins: 0, losses: 0, draws: 0, crowns: 0, games: 0 };
  }
  function saveStats() { try { localStorage.setItem('royale_stats_v1', JSON.stringify(S.stats)); } catch (e) {} }

  function myPlayer() {
    const st = S.st; if (!st) return null;
    return st.players.find((p) => p.id === S.myId) || st.players[0];
  }

  /* ---------------- 화면 전환 ---------------- */
  function showScreen(name) {
    S.screen = name;
    for (const id of ['home', 'deck', 'multi', 'battle']) {
      const el = $('scr-' + id);
      if (el) el.classList.toggle('active', id === name);
    }
    if (name === 'battle') setTimeout(() => Rn.resize(), 40);
  }

  /* ---------------- 홈 ---------------- */
  function updateSoundButtons() {
    const m = A.isMuted();
    const bh = $('btnSoundHome'); if (bh) bh.textContent = m ? '🔇' : '🔊';
    const bp = $('btnSoundPause'); if (bp) bp.textContent = m ? '🔇 소리 꺼짐' : '🔊 소리 켜짐';
  }
  function renderHome() {
    const st = S.stats;
    $('homeStats').textContent = '승리 ' + st.wins + ' · 패배 ' + st.losses + ' · 크라운 ' + st.crowns;
    const prev = $('homeDeckPreview'); prev.innerHTML = '';
    for (const id of S.deck) { const c = document.createElement('canvas'); prev.appendChild(c); Rn.drawCardIcon(c, id, 0, 38); }
    const avg = (S.deck.reduce((a, id) => a + RY.CARDS[id].cost, 0) / 8).toFixed(1);
    $('deckSummary').textContent = '현재 덱 8장 · 평균 엘릭서 ' + avg;
    updateSoundButtons();
  }

  /* ---------------- 덱 편성 ---------------- */
  let deckSel = [];
  function openDeck() {
    deckSel = S.deck.slice();
    renderDeck();
    showScreen('deck');
    A.bgm('home');
  }
  function renderDeck() {
    const slots = $('deckSlots'); slots.innerHTML = '';
    for (let i = 0; i < 8; i++) {
      const id = deckSel[i];
      const b = document.createElement('button');
      b.className = 'dslot' + (id ? ' filled rar-' + (RY.CARDS[id].rarity || 'common') : '');
      if (id) {
        const card = RY.CARDS[id];
        const dc = document.createElement('span'); dc.className = 'dc'; dc.textContent = card.cost; b.appendChild(dc);
        const c = document.createElement('canvas'); b.appendChild(c); Rn.drawCardIcon(c, id, 0, 54);
        const n = document.createElement('span'); n.className = 'dn'; n.textContent = card.name; b.appendChild(n);
        b.onclick = () => { deckSel.splice(i, 1); A.play('click', 0.7); renderDeck(); };
      }
      slots.appendChild(b);
    }
    const total = deckSel.reduce((a, id) => a + RY.CARDS[id].cost, 0);
    $('deckMeta').textContent = deckSel.length + '/8 · 평균 엘릭서 ' + (deckSel.length ? (total / deckSel.length).toFixed(1) : '-');
    const presets = $('deckPresets'); presets.innerHTML = '';
    for (const name of Object.keys(RY.PRESET_DECKS)) {
      const b = document.createElement('button'); b.className = 'preset'; b.textContent = name;
      b.onclick = () => { deckSel = RY.PRESET_DECKS[name].slice(); A.play('select', 0.6); renderDeck(); };
      presets.appendChild(b);
    }
    const pool = $('cardPool'); pool.innerHTML = '';
    for (const id of RY.CARD_LIST) {
      const card = RY.CARDS[id]; const inDeck = deckSel.includes(id);
      const b = document.createElement('button'); b.className = 'pcard rar-' + (card.rarity || 'common') + (inDeck ? ' ins' : '');
      const pc = document.createElement('span'); pc.className = 'pc-cost'; pc.textContent = card.cost; b.appendChild(pc);
      if (inDeck) { const chk = document.createElement('span'); chk.className = 'pc-check'; chk.textContent = '✓'; b.appendChild(chk); }
      const c = document.createElement('canvas'); b.appendChild(c); Rn.drawCardIcon(c, id, 0, 56);
      const nm = document.createElement('div'); nm.className = 'pc-name'; nm.textContent = card.name; b.appendChild(nm);
      const rl = document.createElement('div'); rl.className = 'pc-role'; rl.textContent = card.role; b.appendChild(rl);
      const inf = document.createElement('span'); inf.className = 'pc-info'; inf.textContent = 'ⓘ'; inf.title = card.name + ' 상세 수치';
      inf.onclick = (e) => { e.stopPropagation(); A.unlock(); A.play('click', 0.6); openCardInfo(id); };
      b.appendChild(inf);
      b.onclick = () => {
        A.unlock();
        if (deckSel.includes(id)) { deckSel = deckSel.filter((x) => x !== id); A.play('click', 0.7); }
        else if (deckSel.length >= 8) { showToast('덱은 8장까지입니다. 먼저 한 장을 빼 주세요.'); A.play('elixir_fail', 0.6); return; }
        else { deckSel.push(id); A.play('select', 0.6); }
        renderDeck();
      };
      pool.appendChild(b);
    }
  }
  function saveDeckFromScreen() {
    if (deckSel.length !== 8) { showToast('카드 8장을 모두 채워 주세요. (' + deckSel.length + '/8)'); A.play('elixir_fail', 0.6); return false; }
    S.deck = deckSel.slice(); saveDeckLocal(S.deck); A.play('crown', 0.7); showToast('덱을 저장했습니다!'); renderHome();
    return true;
  }

  /* ---------------- 카드 정보 (Lv.11 공식 수치) ---------------- */
  function openCardInfo(id) {
    const card = RY.CARDS[id]; if (!card) return;
    $('ciCost').textContent = card.cost;
    $('ciName').textContent = card.name;
    $('ciRole').textContent = card.role + ' · Lv.11';
    $('ciDesc').textContent = card.desc || '';
    Rn.drawCardIcon($('ciIcon'), id, 0, 76);
    const rows = RY.cardStatRows ? RY.cardStatRows(card) : [];
    $('ciStats').innerHTML = rows.map((r) => '<div class="ci-row"><span>' + r[0] + '</span><b>' + r[1] + '</b></div>').join('');
    $('cardInfoOverlay').classList.remove('hide');
  }
  function closeCardInfo() { $('cardInfoOverlay').classList.add('hide'); }

  /* ---------------- 친구 멀티 ---------------- */
  function setMultiMode(m) {
    S.multiMode = m === '2v2' ? '2v2' : '1v1';
    document.querySelectorAll('#multiMode button').forEach((b) => b.classList.toggle('on', b.dataset.mode === S.multiMode));
    updateMultiUI();
  }
  function updateMultiUI() {
    const joined = Net.role === 'host';
    $('roomCodeBox').classList.toggle('hide', !joined || !Net.code);
    if (joined && Net.code) $('roomCode').textContent = Net.code;
    $('btnStartMulti').classList.toggle('hide', !joined || S.lobby.length < 1);
    $('btnCreateRoom').textContent = joined ? '새 방 만들기' : '방 만들기';
    const need = S.multiMode === '2v2' ? '최대 3명 입장 (빈 자리는 AI)' : '친구 1명 입장';
    if (!Net.connected && joined) $('roomStatus').textContent = $('roomStatus').textContent || ('방 코드 ' + Net.code + ' — ' + need);
  }
  function renderLobby() {
    const el = $('lobbyList'); el.innerHTML = '';
    for (const g of S.lobby) {
      const d = document.createElement('div');
      d.textContent = '✅ ' + (S.multiMode === '2v2' && g.playerId === 1 ? '파트너' : '친구') + ' 입장 (슬롯 ' + g.playerId + ')';
      el.appendChild(d);
    }
    updateMultiUI();
  }
  function openMulti() {
    showScreen('multi'); A.bgm('home'); updateMultiUI();
  }
  function createRoomFlow() {
    A.unlock();
    if (!Net.available()) {
      $('roomStatus').textContent = '이 환경에서는 친구 멀티를 쓸 수 없습니다. 사파리·크롬에서 웹 주소로 열어 주세요.';
      showToast('피클 앱(미니앱)에서는 친구 멀티가 열리지 않습니다.');
      return;
    }
    $('roomStatus').textContent = '방을 여는 중…';
    S.lobby = [];
    Net.createRoom(S.multiMode);
  }
  function joinRoomFlow() {
    A.unlock();
    A.play('click', 0.8);
    if (!Net.available()) {
      $('roomStatus').textContent = '이 환경에서는 친구 멀티를 쓸 수 없습니다. 사파리·크롬에서 웹 주소로 열어 주세요.';
      showToast('피클 앱(미니앱)에서는 친구 멀티가 열리지 않습니다.');
      return;
    }
    const code = Net.normCode($('joinCodeInput').value);
    if (code.length < 4) { showToast('4자리 방 코드를 입력해 주세요.'); return; }
    Net.guestDeck = S.deck.slice();
    Net.joinRoom(code, S.multiMode);
  }
  function copyInvite() {
    const code = Net.code;
    const link = location.protocol.startsWith('http') ? location.origin + location.pathname + '?room=' + code + (S.multiMode === '2v2' ? '&mode=2v2' : '') : '';
    const txt = link ? code + ' — ' + link : code;
    // 클릭보드가 막힌 화면에서도 그대로 복사할 수 있게 링크를 항상 글자로 보여 준다
    if (link) $('roomStatus').textContent = '초대 링크: ' + link;
    let ok = false;
    try {
      if (navigator.clipboard && navigator.clipboard.writeText) {
        navigator.clipboard.writeText(txt).then(() => showToast('초대 링크를 복사했습니다: ' + code), () => showToast('방 코드: ' + code + (link ? ' · 링크를 길게 눌러 복사하세요' : '')));
        ok = true;
      }
    } catch (e) {}
    if (!ok) showToast('방 코드: ' + code + (link ? ' · 링크를 길게 눌러 복사하세요' : ''));
  }
  function hostStartGame() {
    const mode = S.multiMode;
    const base = mode === '2v2' ? [
      { id: 0, team: 0, name: '호스트', human: true, deck: S.deck.slice() },
      { id: 1, team: 0, name: '파트너 AI', human: false, deck: RY.AI_DECKS.ally.slice() },
      { id: 2, team: 1, name: '적 AI A', human: false, deck: RY.AI_DECKS.red1.slice() },
      { id: 3, team: 1, name: '적 AI B', human: false, deck: RY.AI_DECKS.red2.slice() },
    ] : [
      { id: 0, team: 0, name: '호스트', human: true, deck: S.deck.slice() },
      { id: 1, team: 1, name: '상대 AI', human: false, deck: RY.AI_DECKS.red1.slice() },
    ];
    for (const g of S.lobby) {
      const p = base.find((x) => x.id === g.playerId); if (!p) continue;
      p.human = true;
      p.name = mode === '2v2' && g.playerId === 1 ? '파트너' : '친구';
      if (g.deck && g.deck.length === 8) p.deck = g.deck;
    }
    const seed = (Date.now() & 0x7fffffff) >>> 0;
    const st = Net.hostStart(base, seed);
    if (!st) { showToast('방을 먼저 만들어 주세요.'); return; }
    S.st = st; S.myId = 0; S.isGuest = false; S.online = true; S.mode = mode;
    S.cfg = { mode, online: true, playerDefs: base, seed };
    enterBattleScreen();
  }

  function setupNet() {
    Net.handlers.onStatus = (msg) => { const el = $('roomStatus'); if (el) el.textContent = msg; };
    Net.handlers.onError = (msg) => { const el = $('roomStatus'); if (el) el.textContent = msg; showToast(msg); };
    Net.handlers.onLobby = (lobby) => { S.lobby = Array.isArray(lobby) ? lobby : []; renderLobby(); if (S.st && S.online) S.lobby = S.lobby.slice(); };
    Net.handlers.onClosed = (msg) => {
      showToast(msg || '연결이 끊겼습니다.');
      if (S.screen === 'battle' || S.isGuest || Net.role === 'guest') {
        const wasBattle = S.screen === 'battle';
        Net.stop(); S.st = null; S.isGuest = false; S.online = false; S.paused = false;
        $('pauseOverlay').classList.add('hide'); $('resultOverlay').classList.add('hide');
        showScreen(wasBattle ? 'home' : 'multi'); if (wasBattle) { renderHome(); A.bgm('home'); }
      }
    };
    Net.handlers.onStart = (d) => {
      // 게스트: 같은 설정으로 로컬 뷰 상태를 만들고 스냅샷을 받는다
      const st = E.create({ mode: d.mode, players: d.players, seed: d.seed, online: true });
      S.st = st; S.myId = d.playerId | 0; S.isGuest = true; S.online = true; S.mode = d.mode;
      S.cfg = { mode: d.mode, online: true, guest: true };
      enterBattleScreen();
    };
    Net.handlers.onSnapshot = (s) => {
      if (!S.st || !S.isGuest) return;
      E.applySnapshot(S.st, s);
    };
  }

  /* ---------------- 전투 시작 ---------------- */
  function startLocal(mode) {
    const base = mode === '2v2' ? [
      { id: 0, team: 0, name: '나', human: true, deck: S.deck.slice() },
      { id: 1, team: 0, name: '파트너', human: false, deck: RY.AI_DECKS.ally.slice() },
      { id: 2, team: 1, name: '적 A', human: false, deck: RY.AI_DECKS.red1.slice() },
      { id: 3, team: 1, name: '적 B', human: false, deck: RY.AI_DECKS.red2.slice() },
    ] : [
      { id: 0, team: 0, name: '나', human: true, deck: S.deck.slice() },
      { id: 1, team: 1, name: '상대 AI', human: false, deck: RY.AI_DECKS.red1.slice() },
    ];
    const st = E.create({ mode, players: base, seed: (Date.now() & 0x7fffffff) >>> 0 });
    S.st = st; S.myId = 0; S.isGuest = false; S.online = false; S.mode = mode;
    S.cfg = { mode, local: true };
    enterBattleScreen();
  }

  function enterBattleScreen() {
    S.sel = null; S.drag = null; S.hover = null;
    S.handKey = ''; S.nextKey = ''; S.countdown = 2.7; S.cdShown = '';
    S.paused = false; S.resultShown = false; S.resultDelay = 1.5; S.emoteOpen = false; S.statsCounted = false;
    S.guestGhosts = [];
    $('resultOverlay').classList.add('hide'); $('pauseOverlay').classList.add('hide');
    $('emotePanel').classList.add('hide');
    $('banner').classList.add('hide');
    const cd = $('countdown'); cd.classList.remove('hide'); cd.innerHTML = '';
    clearBubble($('bubbleMe')); clearBubble($('bubbleOpp'));
    $('toast').classList.add('hide');
    showScreen('battle');
    A.bgm('battle');
    updatePlayerLabels();
    updateHud(true);
  }
  function clearBubble(el) { if (el) { el.classList.remove('show'); el.classList.remove('txt'); el.innerHTML = ''; } }

  function updatePlayerLabels() {
    const st = S.st; if (!st) return;
    const p = myPlayer(); if (!p) return;
    const myTeam = p.team, oppTeam = 1 - myTeam;
    const opps = st.players.filter((q) => q.team === oppTeam).map((q) => q.name);
    $('oppName').textContent = opps.join(' & ');
    $('myName').textContent = '나';
    const myTeamNames = st.players.filter((q) => q.team === myTeam && q.id !== S.myId && q.human).map((q) => q.name);
    if (myTeamNames.length) $('myName').textContent = '나 + ' + myTeamNames.join(',');
  }

  /* ---------------- 메인 루프 ---------------- */
  let lastT = 0;
  function loop(now) {
    requestAnimationFrame(loop);
    if (S.screen !== 'battle' || !S.st) { lastT = now; return; }
    const dt = Math.min(0.05, Math.max(0.001, (now - lastT) / 1000)); lastT = now;
    const st = S.st; const t = now / 1000;
    if (S.paused) { Rn.tickShake(dt); Rn.draw(st, t, buildRenderUi()); return; }
    if (S.countdown > 0) {
      S.countdown -= dt;
      updateCountdown();
      Rn.draw(st, t, buildRenderUi());
      updateHud();
      return;
    }
    if (!S.isGuest) {
      E.step(st, dt);
      const evs = E.drainEvents(st);
      handleEvents(evs);
      if (S.online) Net.hostTick(st, dt, evs);
    } else {
      E.interpolate(st, dt);
      const evs = E.drainEvents(st);
      handleEvents(evs);
      for (const g of S.guestGhosts) g.t -= dt;
      if (S.guestGhosts.length) S.guestGhosts = S.guestGhosts.filter((g) => g.t > 0);
      st.ghosts = (st.netGhosts || []).concat(S.guestGhosts);
    }
    if (st.phase === 'ended') {
      S.resultDelay -= dt;
      if (S.resultDelay <= 0 && !S.resultShown) showResult();
    }
    Rn.tickShake(dt);
    Rn.draw(st, t, buildRenderUi());
    updateHud();
  }

  function updateCountdown() {
    let txt;
    if (S.countdown > 1.9) txt = '3';
    else if (S.countdown > 1.25) txt = '2';
    else if (S.countdown > 0.6) txt = '1';
    else txt = '시작!';
    if (txt !== S.cdShown) {
      S.cdShown = txt;
      const el = $('countdown');
      el.innerHTML = '<span class="cdp">' + txt + '</span>';
      if (txt === '시작!') A.play('crown', 0.8); else A.play('click', 0.9);
    }
    if (S.countdown <= 0) $('countdown').classList.add('hide');
  }

  function buildRenderUi() {
    const p = myPlayer(); const ui = {};
    if (S.drag && S.drag.moved && S.drag.overBoard) {
      ui.drag = { card: S.drag.card, team: p ? p.team : 0, x: S.drag.wx, y: S.drag.wy, overBoard: true, valid: S.drag.valid };
    } else if (S.drag && S.drag.moved) {
      ui.drag = { card: S.drag.card, team: p ? p.team : 0, x: S.drag.wx, y: S.drag.wy, overBoard: false, valid: false };
    } else if (S.sel != null && p && p.hand[S.sel] && S.hover) {
      const card = RY.CARDS[p.hand[S.sel]];
      if (card) ui.pointer = { card, team: p.team, x: S.hover.wx, y: S.hover.wy, valid: S.hover.valid };
    }
    return ui;
  }

  /* ---------------- HUD ---------------- */
  function setCrowns(el, n) {
    const kids = el.children;
    for (let i = 0; i < kids.length; i++) kids[i].classList.toggle('on', i < n);
  }
  function buildHand(p) {
    const wrap = $('handCards'); wrap.innerHTML = '';
    for (let i = 0; i < 4; i++) {
      const id = p.hand[i]; const card = RY.CARDS[id]; if (!card) continue;
      const b = document.createElement('button'); b.className = 'hcard rar-' + (card.rarity || 'common'); b.dataset.slot = i;
      const cost = document.createElement('span'); cost.className = 'hcost'; cost.textContent = card.cost; b.appendChild(cost);
      const c = document.createElement('canvas'); b.appendChild(c);
      const n = document.createElement('div'); n.className = 'hname'; n.textContent = card.name; b.appendChild(n);
      wrap.appendChild(b);
      Rn.drawCardIcon(c, id, p.team, 62);
      b.addEventListener('pointerdown', (e) => onCardDown(e, i));
    }
  }
  function updateHud(force) {
    const st = S.st; if (!st) return;
    const p = myPlayer(); if (!p) return;
    const myTeam = p.team, oppTeam = 1 - myTeam;
    const left = E.left(st);
    const mm = Math.floor(left / 60), ss = Math.floor(left % 60);
    const tEl = $('timer');
    tEl.textContent = mm + ':' + (ss < 10 ? '0' : '') + ss;
    tEl.classList.toggle('hot', st.phase === 'overtime' || left <= 60);
    const ph = $('phaseTag');
    const mult = st.elixirMult || 1;
    if (st.phase === 'ended') { ph.textContent = '경기 종료'; ph.className = 'phase'; }
    else if (st.phase === 'overtime') {
      ph.textContent = mult >= 3 ? '🔥 연장전 · ⚡3배 엘릭서' : '🔥 연장전 서든 데스';
      ph.className = mult >= 3 ? 'phase tri' : 'phase ot';
    }
    else if (mult >= 2) { ph.textContent = '⚡ 2배 엘릭서'; ph.className = 'phase dbl'; }
    else { ph.textContent = st.mode === '2v2' ? '2v2 · 정규 시간' : '정규 시간'; ph.className = 'phase'; }
    setCrowns($('crownsMe'), st.crowns[myTeam] || 0);
    setCrowns($('crownsOpp'), st.crowns[oppTeam] || 0);
    const ex = p.elixir;
    $('elixirFill').style.width = Math.max(0, Math.min(100, ex * 10)) + '%';
    $('elixirNum').textContent = Math.floor(ex + 1e-6);
    const dtag = $('doubleTag');
    dtag.classList.toggle('hide', mult < 2);
    if (mult >= 2) {
      dtag.textContent = mult >= 3 ? '3배!' : '2배!';
      dtag.classList.toggle('triple', mult >= 3);
    }
    const key = p.hand.join(',');
    if (key !== S.handKey || force) { S.handKey = key; buildHand(p); }
    const cards = $('handCards').children;
    for (let i = 0; i < cards.length; i++) {
      const card = RY.CARDS[p.hand[i]];
      cards[i].classList.toggle('poor', !!card && ex < card.cost - 1e-6);
      cards[i].classList.toggle('sel', S.sel === i || (S.drag && S.drag.slot === i));
    }
    const nk = (p.queue[0] || '') + '|' + p.team;
    if (nk !== S.nextKey || force) { S.nextKey = nk; Rn.drawCardIcon($('nextIcon'), p.queue[0] || 'knight', p.team, 40); }
    const pb = $('partnerBar');
    if (st.mode === '2v2') {
      const mate = st.players.find((q) => q.team === myTeam && q.id !== S.myId);
      pb.classList.remove('hide');
      if (mate) {
        const icons = mate.hand.map((id) => EMI[id] || '?').join('');
        pb.innerHTML = '🤝 ' + mate.name + ' <b>⚡' + Math.floor(mate.elixir) + '</b> <span style="letter-spacing:-1px">' + icons + '</span>';
      }
    } else pb.classList.add('hide');
  }
  function flashElixir() {
    const row = document.querySelector('.elixir-row');
    row.classList.remove('flash'); void row.offsetWidth; row.classList.add('flash');
  }

  /* ---------------- 이벤트 처리 ---------------- */
  function handleEvents(evs) {
    if (!evs || !evs.length) return;
    const p = myPlayer(); const myTeam = p ? p.team : 0;
    for (const ev of evs) {
      switch (ev.t) {
        case 'sfx': A.play(ev.name, ev.vol); break;
        case 'deploy':
          A.play('place', 0.7);
          if (S.isGuest && ev.team === myTeam && ev.playerId !== S.myId) {
            S.guestGhosts.push({ playerId: ev.playerId, team: ev.team, cardId: ev.cardId, x: ev.x, y: ev.y, t: 1.0, total: 1.0 });
          }
          break;
        case 'elixirFail':
          if (ev.playerId === S.myId) { A.play('elixir_fail', 0.8); flashElixir(); }
          break;
        case 'towerDown':
          A.play('tower_down', 1); Rn.shake(ev.kind === 'king' ? 17 : 9, 0.5);
          break;
        case 'crown': A.play('crown', 0.9); Rn.shake(4, 0.22); break;
        case 'kingActivate': A.play('king_activate', 0.85); showToast((ev.team === myTeam ? '우리' : '상대') + ' 킹 타워 각성!'); break;
        case 'oneMinute': A.play('one_minute', 0.85); showBanner('⏰ 1분 남았습니다!'); break;
        case 'doubleElixir': A.play('double_elixir', 0.9); showBanner('⚡ 2배 엘릭서 시작!'); break;
        case 'tripleElixir': A.play('double_elixir', 1); showBanner('⚡ 3배 엘릭서 시작!'); break;
        case 'overtime': A.play('one_minute', 0.8); showBanner('🔥 연장전 서든 데스!'); break;
        case 'emote': showEmote(ev.playerId, ev.idx); break;
        case 'mateCall': showMateCall(ev); break;
        case 'end': onEnd(ev); break;
      }
    }
  }

  function onEnd(ev) {
    const st = S.st; const p = myPlayer(); if (!st || !p) return;
    const myTeam = p.team; const draw = ev.winner === -1;
    const myWin = ev.winner === myTeam;
    S.resultDelay = 1.5; S.resultShown = false;
    if (!S.isGuest && ev.reason !== 'surrender' && !S.statsCounted) {
      S.statsCounted = true;
      S.stats.games = (S.stats.games || 0) + 1;
      if (draw) S.stats.draws++; else if (myWin) S.stats.wins++; else S.stats.losses++;
      S.stats.crowns = (S.stats.crowns || 0) + (st.crowns[myTeam] || 0);
      saveStats();
    }
    const snd = draw ? 'lose' : myWin ? 'win' : 'lose';
    setTimeout(() => { if (S.screen === 'battle') A.play(snd, 0.95); }, 500);
  }

  function showResult() {
    S.resultShown = true;
    const st = S.st; const p = myPlayer(); const myTeam = p.team; const oppTeam = 1 - myTeam;
    const draw = st.winner === -1; const win = st.winner === myTeam;
    const tEl = $('resTitle');
    tEl.textContent = draw ? '무승부' : win ? '승리!' : '패배…';
    tEl.className = draw ? 'draw' : win ? 'win' : 'lose';
    $('resReason').textContent = REASON_TXT[st.endReason] || '';
    $('resScore').textContent = '크라운 ' + (st.crowns[myTeam] || 0) + ' : ' + (st.crowns[oppTeam] || 0);
    const n = Math.max(0, Math.min(3, st.crowns[myTeam] || 0));
    $('resCrowns').innerHTML = [0, 1, 2].map((i) => '<span style="opacity:' + (i < n ? 1 : 0.2) + '">👑</span>').join('');
    $('resultOverlay').classList.remove('hide');
    try { $('btnAgain').textContent = S.cfg && S.cfg.local ? '다시 하기' : (S.isGuest ? '홈으로' : '한 판 더'); } catch (e) {}
  }

  function againFlow() {
    A.play('click', 0.8);
    if (S.cfg && S.cfg.local) { startLocal(S.cfg.mode); return; }
    if (S.isGuest) { leaveToHome(); return; }
    // 호스트
    if (Net.role === 'host' && S.lobby.length > 0) {
      restoreLobbyFromState();
      hostStartGame();
    } else {
      leaveToHome();
      openMulti();
    }
  }
  function restoreLobbyFromState() {
    // 경기 중 접속이 끊긴 게스트는 lobby에서 빠져 있으므로 상태 기준으로 유지
    if (!S.st) return;
    const list = [];
    for (const q of S.st.players) if (q.human && q.id !== 0) list.push({ playerId: q.id, name: q.name });
    S.lobby = list;
  }
  function leaveToHome() {
    if (Net.role === 'host' && Net.isRunning()) Net.broadcastBye('호스트가 방을 닫았습니다.');
    Net.stop();
    S.st = null; S.paused = false; S.resultShown = false; S.sel = null; S.drag = null; S.statsCounted = false;
    $('pauseOverlay').classList.add('hide'); $('resultOverlay').classList.add('hide');
    showScreen('home'); renderHome(); A.bgm('home');
  }
  function openPause() {
    if (S.countdown > 0 || S.st.phase === 'ended') return;
    S.paused = true; S.sel = null; S.drag = null; toggleEmote(false);
    updateSoundButtons();
    $('pauseOverlay').classList.remove('hide');
    A.play('click', 0.7);
  }
  function closePause() { S.paused = false; $('pauseOverlay').classList.add('hide'); A.play('click', 0.7); }
  function surrender() {
    const st = S.st; const p = myPlayer(); if (!st || !p) return;
    closePause();
    if (S.isGuest) { Net.stop(); S.st = null; S.isGuest = false; S.online = false; showScreen('home'); renderHome(); A.bgm('home'); showToast('항복하고 나왔습니다.'); return; }
    st.phase = 'ended'; st.winner = 1 - p.team; st.endReason = 'surrender'; st.endedAt = st.time;
    st.events.push({ t: 'end', winner: st.winner, reason: 'surrender' });
    if (S.online) { try { Net.hostTick(st, 0.2, st.events); } catch (e) {} }
    A.play('lose', 0.9);
  }

  /* ---------------- 카드 조작 ---------------- */
  function validForMe(card, wx, wy) {
    const p = myPlayer(); const st = S.st;
    if (!p || !st || !card) return false;
    return E.validPos(st, p, card, wx, wy);
  }
  function onCardDown(e, slot) {
    if (S.screen !== 'battle' || !S.st || S.paused || S.countdown > 0 || S.st.phase === 'ended') return;
    A.unlock();
    const p = myPlayer(); if (!p) return;
    const cardId = p.hand[slot]; const card = RY.CARDS[cardId];
    if (!card) return;
    if (p.elixir < card.cost - 1e-6) { A.play('elixir_fail', 0.8); flashElixir(); return; }
    if (e.preventDefault) e.preventDefault();
    A.play('select', 0.6);
    toggleEmote(false);
    S.sel = slot;
    S.hover = null;
    S.drag = { slot, cardId, card, pointerId: e.pointerId, moved: false, startX: e.clientX, startY: e.clientY, wx: 0, wy: 0, overBoard: false, valid: false };
    window.addEventListener('pointermove', onPointerMove);
    window.addEventListener('pointerup', onPointerUp);
    window.addEventListener('pointercancel', onPointerCancel);
  }
  function updateDragPos(e) {
    const d = S.drag; if (!d || !S.st) return;
    const r = cv().getBoundingClientRect();
    const px = e.clientX - r.left, py = e.clientY - r.top;
    d.overBoard = px >= 0 && py >= 0 && px <= r.width && py <= r.height;
    const w = Rn.screenToWorld(px, py);
    d.wx = w[0]; d.wy = w[1];
    d.valid = d.overBoard && validForMe(d.card, d.wx, d.wy);
  }
  function onPointerMove(e) {
    const d = S.drag; if (!d) return;
    if (!d.moved && Math.hypot(e.clientX - d.startX, e.clientY - d.startY) > 9) d.moved = true;
    if (d.moved) updateDragPos(e);
  }
  function removeDragListeners() {
    window.removeEventListener('pointermove', onPointerMove);
    window.removeEventListener('pointerup', onPointerUp);
    window.removeEventListener('pointercancel', onPointerCancel);
  }
  function onPointerUp(e) {
    const d = S.drag; if (!d) return;
    removeDragListeners();
    if (d.moved) {
      updateDragPos(e);
      S.drag = null;
      if (d.overBoard && d.valid) tryDeploy(d.slot, d.wx, d.wy);
      else {
        S.sel = null;
        if (d.overBoard) { A.play('elixir_fail', 0.7); flashElixir(); }
        else A.play('click', 0.5);
      }
    } else {
      S.drag = null; // 탭 → 선택 상태 유지
    }
  }
  function onPointerCancel() {
    removeDragListeners();
    S.drag = null; S.sel = null;
  }
  function tryDeploy(slot, x, y) {
    const st = S.st; const p = myPlayer(); if (!st || !p) return false;
    const cardId = p.hand[slot]; const card = RY.CARDS[cardId];
    if (!card) return false;
    if (p.elixir < card.cost - 1e-6) { A.play('elixir_fail', 0.8); flashElixir(); return false; }
    if (!E.validPos(st, p, card, x, y)) { A.play('elixir_fail', 0.7); flashElixir(); return false; }
    if (S.isGuest) {
      if (!Net.sendPlay(slot, x, y)) { showToast('연결이 끊겨 배치할 수 없습니다.'); return false; }
      A.play('place', 0.7);
    } else {
      const res = E.deploy(st, S.myId, slot, x, y);
      if (!res.ok) { A.play('elixir_fail', 0.8); flashElixir(); return false; }
    }
    S.sel = null; S.drag = null; S.hover = null;
    return true;
  }
  function selectSlotFromKey(slot) {
    if (!S.st || S.paused || S.countdown > 0 || S.st.phase === 'ended') return;
    const p = myPlayer(); if (!p) return;
    const card = RY.CARDS[p.hand[slot]]; if (!card) return;
    if (S.sel === slot) { S.sel = null; return; }
    if (p.elixir < card.cost - 1e-6) { A.play('elixir_fail', 0.8); flashElixir(); return; }
    S.sel = slot; A.play('select', 0.6); toggleEmote(false);
  }

  function cv() { return $('cv'); }

  /* ---------------- 이모트 ---------------- */
  function toggleEmote(force) {
    const open = force == null ? !S.emoteOpen : !!force;
    S.emoteOpen = open;
    $('emotePanel').classList.toggle('hide', !open);
  }
  function sendEmote(idx) {
    toggleEmote(false);
    const st = S.st; if (!st) return;
    if (S.isGuest) { Net.sendEmote(idx); }
    else { E.emote(st, S.myId, idx); handleEvents(E.drainEvents(st)); }
  }
  function showEmote(playerId, idx) {
    const st = S.st; if (!st) return;
    const p = st.players[playerId]; const me = myPlayer(); if (!p || !me) return;
    const mine = p.id === S.myId;
    const el = mine || p.team === me.team ? $('bubbleMe') : $('bubbleOpp');
    const name = p.id === S.myId ? '' : '<small>' + p.name + '</small>';
    el.classList.remove('txt');
    el.innerHTML = name + (EMOJIS[idx] || '😀');
    el.classList.add('show');
    const key = el.id;
    clearTimeout(S.emoteTimers[key]);
    S.emoteTimers[key] = setTimeout(() => el.classList.remove('show'), 1900);
  }
  // 2v2 파트너(AI 동료) 사인 말풍선: "파트너 · 🔥 밀어보자!"
  function showMateCall(ev) {
    const st = S.st; if (!st) return;
    const p = st.players[ev.playerId]; const me = myPlayer(); if (!p || !me) return;
    const mineTeam = p.team === me.team;
    const el = mineTeam ? $('bubbleMe') : $('bubbleOpp');
    el.classList.add('txt');
    el.innerHTML = '<small>' + (p.id === S.myId ? '나' : p.name) + '</small>' + (ev.emoji || '💬') + ' ' + (ev.text || '');
    el.classList.add('show');
    const key = el.id;
    clearTimeout(S.emoteTimers[key]);
    S.emoteTimers[key] = setTimeout(() => el.classList.remove('show'), 2400);
    A.play('emote', 0.45);
  }
  function showBanner(text) {
    const el = $('banner'); el.textContent = text; el.classList.remove('hide');
    el.style.animation = 'none'; void el.offsetWidth; el.style.animation = '';
    clearTimeout(S.bannerTimer);
    S.bannerTimer = setTimeout(() => el.classList.add('hide'), 2300);
  }
  function showToast(text) {
    const el = $('toast'); el.textContent = text; el.classList.remove('hide');
    clearTimeout(S.toastTimer);
    S.toastTimer = setTimeout(() => el.classList.add('hide'), 2200);
  }

  /* ---------------- 초기화 ---------------- */
  function init() {
    S.deck = loadDeck(); S.stats = loadStats();
    Rn.init($('cv'));
    setupNet();
    window.addEventListener('resize', () => { if (S.screen === 'battle') Rn.resize(); });

    $('btnSoundHome').onclick = () => { A.unlock(); A.toggleMute(); updateSoundButtons(); A.play('click', 0.6); };
    $('btn1v1').onclick = () => { A.unlock(); A.play('click', 0.8); startLocal('1v1'); };
    $('btn2v2').onclick = () => { A.unlock(); A.play('click', 0.8); startLocal('2v2'); };
    $('btnDeck').onclick = () => { A.unlock(); A.play('click', 0.8); openDeck(); };
    $('btnMulti').onclick = () => { A.unlock(); A.play('click', 0.8); openMulti(); };

    $('deckBack').onclick = () => { A.play('click', 0.7); saveDeckFromScreen(); showScreen('home'); renderHome(); };
    $('deckSave').onclick = () => saveDeckFromScreen();
    const ciClose = $('ciClose'); if (ciClose) ciClose.onclick = () => { A.play('click', 0.6); closeCardInfo(); };
    const ciOv = $('cardInfoOverlay');
    if (ciOv) ciOv.addEventListener('pointerdown', (e) => { if (e.target === ciOv) closeCardInfo(); });

    $('multiBack').onclick = () => { A.play('click', 0.7); Net.stop(); S.lobby = []; showScreen('home'); renderHome(); };
    document.querySelectorAll('#multiMode button').forEach((b) => { b.onclick = () => { A.play('click', 0.7); setMultiMode(b.dataset.mode); }; });
    $('btnCreateRoom').onclick = () => { A.play('click', 0.8); createRoomFlow(); };
    $('btnJoinRoom').onclick = joinRoomFlow;
    $('btnCopyCode').onclick = copyInvite;
    $('btnStartMulti').onclick = () => { A.play('click', 0.8); hostStartGame(); };
    $('joinCodeInput').addEventListener('input', (e) => { e.target.value = Net.normCode(e.target.value); });

    $('btnEmote').onclick = () => { A.unlock(); A.play('click', 0.6); toggleEmote(); };
    document.querySelectorAll('#emotePanel button').forEach((b) => { b.onclick = () => sendEmote(+b.dataset.emote); });
    $('btnPause').onclick = openPause;
    $('btnResume').onclick = closePause;
    $('btnSoundPause').onclick = () => { A.unlock(); A.toggleMute(); updateSoundButtons(); A.play('click', 0.6); };
    $('btnSurrender').onclick = surrender;
    $('btnLeaveHome').onclick = () => { closePause(); leaveToHome(); };
    $('btnAgain').onclick = againFlow;
    $('btnResultHome').onclick = () => { A.play('click', 0.7); leaveToHome(); };

    const canvas = $('cv');
    canvas.addEventListener('pointerdown', (e) => {
      if (S.screen !== 'battle' || !S.st || S.paused || S.countdown > 0 || S.st.phase === 'ended') return;
      A.unlock();
      if (S.drag && S.drag.moved) return;
      if (S.sel == null) return;
      const r = canvas.getBoundingClientRect();
      const px = e.clientX - r.left, py = e.clientY - r.top;
      if (px < 0 || py < 0 || px > r.width || py > r.height) return;
      const w = Rn.screenToWorld(px, py);
      tryDeploy(S.sel, w[0], w[1]);
    });
    canvas.addEventListener('pointermove', (e) => {
      if (S.screen !== 'battle' || !S.st || S.sel == null || (S.drag && S.drag.moved)) { S.hover = null; return; }
      const p = myPlayer(); if (!p) return;
      const card = RY.CARDS[p.hand[S.sel]]; if (!card) return;
      const r = canvas.getBoundingClientRect();
      const px = e.clientX - r.left, py = e.clientY - r.top;
      const w = Rn.screenToWorld(px, py);
      S.hover = { wx: w[0], wy: w[1], valid: validForMe(card, w[0], w[1]) };
    });
    canvas.addEventListener('pointerleave', () => { S.hover = null; });
    canvas.addEventListener('contextmenu', (e) => { e.preventDefault(); S.sel = null; S.hover = null; });

    window.addEventListener('keydown', (e) => {
      if (S.screen !== 'battle') return;
      if (e.key >= '1' && e.key <= '4') { selectSlotFromKey(+e.key - 1); }
      else if (e.key === 'Escape') { if (S.emoteOpen) toggleEmote(false); else if (S.paused) closePause(); else { S.sel = null; S.hover = null; S.drag = null; removeDragListeners(); } }
      else if (e.key === 'e' || e.key === 'E') toggleEmote();
    });

    renderHome();
    showScreen('home');
    requestAnimationFrame(loop);

    // 초대 링크(?room=CODE)로 들어온 경우
    try {
      const q = new URLSearchParams(location.search);
      const room = Net.normCode(q.get('room'));
      if (room && room.length === 4) {
        openMulti();
        setMultiMode(q.get('mode') === '2v2' ? '2v2' : '1v1');
        $('joinCodeInput').value = room;
        setTimeout(() => { joinRoomFlow(); }, 350);
      }
    } catch (e) {}
  }

  if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', init);
  else init();

  // 테스트/디버그용 핸들
  window.RY_UI = { S, startLocal, enterBattleScreen, tryDeploy, myPlayer };
})();
