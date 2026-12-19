/* 크라운 로얄 : 아레나 — 친구 멀티 (PeerJS WebRTC, 방 코드 / 링크)
   호스트가 전투를 계산하고 12Hz 스냅샷을 보냄. 게스트는 카드 배치·이모트 입력을 보냄.
   웹(GitHub Pages)에서만 동작. 피클 미니앱(네트워크 차단)에서는 안내 메시지를 표시. */
(function () {
  const RY = (window.RY = window.RY || {});
  const Net = (RY.Net = {});
  const NS = 'cr-arena-v1-';
  const CODE_CHARS = 'ABCDEFGHJKLMNPQRSTUVWXYZ23456789';

  let peer = null;
  let hostConn = null;        // 게스트: 호스트 연결
  let conns = [];             // 호스트: [{conn, playerId, name}]
  let isHost = false;
  let running = false;
  let code = '';
  let mode = '1v1';
  let myId = 0;
  let snapAcc = 0;
  let hostState = null;
  let lastSnap = 0;

  Net.role = 'none';
  Net.connected = false;
  Net.lobby = [];             // 호스트: 접속한 게스트 목록
  Net.handlers = {};          // onStatus, onLobby, onStart, onSnapshot, onEvent, onClosed, onError

  function emit(name, data) { try { if (Net.handlers[name]) Net.handlers[name](data); } catch (e) {} }

  Net.available = function () {
    if (typeof window.Peer === 'undefined') return false;
    const proto = location.protocol;
    return proto === 'http:' || proto === 'https:';
  };

  function randCode() {
    let s = '';
    for (let i = 0; i < 4; i++) s += CODE_CHARS[Math.floor(Math.random() * CODE_CHARS.length)];
    return s;
  }
  function peerIdFor(c, suffix) { return NS + c + '-' + suffix; }
  Net.normCode = (c) => String(c || '').toUpperCase().replace(/[^A-Z0-9]/g, '').slice(0, 4);

  Net.stop = function () {
    try { if (hostConn) hostConn.close(); } catch (e) {}
    for (const c of conns) { try { c.conn.close(); } catch (e) {} }
    try { if (peer) peer.destroy(); } catch (e) {}
    peer = null; hostConn = null; conns = []; running = false; hostState = null;
    Net.role = 'none'; Net.connected = false; Net.lobby = [];
  };

  /* ---------------- 방 만들기 (호스트) ---------------- */
  Net.createRoom = function (m, customCode) {
    Net.stop();
    if (!Net.available()) {
      emit('onError', '이 환경에서는 친구 멀티를 쓸 수 없습니다. 사파리·크롬에서 웹 주소로 열어 주세요.');
      return;
    }
    mode = m === '2v2' ? '2v2' : '1v1';
    isHost = true; Net.role = 'host';
    code = customCode ? Net.normCode(customCode) : randCode();
    Net.code = code; Net.mode = mode;
    emit('onStatus', '방을 여는 중…');
    try {
      peer = new Peer(peerIdFor(code, 'host'), { debug: 0 });
    } catch (e) { emit('onError', '방을 만들 수 없습니다: ' + e.message); return; }
    peer.on('open', () => {
      Net.role = 'host';
      emit('onStatus', '방 코드 ' + code + ' — 친구를 기다리는 중');
      emit('onLobby', Net.lobby);
    });
    peer.on('connection', (c) => {
      if (!isHost) return;
      const maxGuests = mode === '2v2' ? 3 : 1;
      if (conns.length >= maxGuests) { try { c.close(); } catch (e) {} return; }
      const used = conns.map((x) => x.playerId);
      const slot = mode === '2v2' ? [1, 2, 3].find((s) => !used.includes(s)) : 1;
      const entry = { conn: c, playerId: slot, name: mode === '2v2' && slot === 1 ? '파트너' : '친구' };
      c.on('open', () => {
        conns.push(entry);
        Net.connected = true;
        Net.lobby = conns.map((x) => ({ playerId: x.playerId, name: x.name }));
        emit('onLobby', Net.lobby);
        emit('onStatus', '친구 ' + conns.length + '명 입장 — 시작을 누르세요');
        c.send({ t: 'lobby', mode, code, playerId: slot });
      });
      c.on('data', (d) => onData(d, entry));
      c.on('close', () => onClose(entry));
      c.on('error', () => {});
    });
    peer.on('error', (e) => onPeerError(e));
  };

  /* ---------------- 코드로 입장 (게스트) ---------------- */
  Net.joinRoom = function (c, m) {
    Net.stop();
    if (!Net.available()) {
      emit('onError', '이 환경에서는 친구 멀티를 쓸 수 없습니다. 사파리·크롬에서 웹 주소로 열어 주세요.');
      return;
    }
    code = Net.normCode(c);
    if (code.length < 4) { emit('onError', '4자리 방 코드를 입력해 주세요.'); return; }
    mode = m === '2v2' ? '2v2' : '1v1';
    isHost = false; Net.role = 'guest'; Net.code = code; Net.mode = mode;
    emit('onStatus', '방 ' + code + '에 접속하는 중…');
    try {
      peer = new Peer(peerIdFor(code, 'g' + Math.random().toString(36).slice(2, 8)), { debug: 0 });
    } catch (e) { emit('onError', '접속할 수 없습니다: ' + e.message); return; }
    peer.on('open', () => {
      hostConn = peer.connect(peerIdFor(code, 'host'), { reliable: true });
      hostConn.on('open', () => {
        Net.connected = true;
        hostConn.send({ t: 'join', deck: (Net.guestDeck && Net.guestDeck.length === 8) ? Net.guestDeck : null });
        emit('onStatus', '방에 연결됨 — 호스트의 시작을 기다리는 중');
      });
      hostConn.on('data', onData);
      hostConn.on('close', () => { Net.connected = false; emit('onClosed', '호스트와의 연결이 끊겼습니다.'); });
      hostConn.on('error', () => emit('onError', '접속에 실패했습니다.'));
    });
    peer.on('error', (e) => onPeerError(e));
  };

  function onPeerError(e) {
    const t = (e && e.type) || '';
    let msg;
    if (t === 'peer-unavailable') msg = '방을 찾을 수 없습니다. 코드를 확인해 주세요.';
    else if (t === 'unavailable-id') msg = '같은 코드의 방이 이미 있습니다. 다시 시도해 주세요.';
    else if (t === 'network' || t === 'server-error' || t === 'socket-error' || t === 'socket-closed') msg = '멀티 서버에 연결할 수 없습니다. 인터넷 연결을 확인해 주세요.';
    else if (t === 'browser-incompatible') msg = '이 브라우저에서는 WebRTC를 지원하지 않습니다.';
    else msg = '네트워크 오류: ' + t;
    emit('onError', msg);
  }

  function onClose(entry) {
    if (isHost) {
      conns = conns.filter((x) => x !== entry);
      Net.lobby = conns.map((x) => ({ playerId: x.playerId, name: x.name }));
      emit('onLobby', Net.lobby);
      emit('onStatus', conns.length ? '친구 ' + conns.length + '명 접속 중' : '친구 없음 — AI가 대신 플레이합니다');
      if (running && hostState) {
        const p = hostState.players[entry.playerId];
        if (p && p.human) { p.human = false; p.isAI = true; p.name = 'AI'; p.aiT = 1.5; p.aiLock = 0; }
        Net.connected = conns.length > 0;
      }
    } else {
      Net.connected = false;
      emit('onClosed', '호스트와의 연결이 끊겼습니다.');
    }
  }

  function onData(d, entry) {
    if (!d || typeof d !== 'object') return;
    if (isHost) {
      if (d.t === 'join') {
        if (Array.isArray(d.deck) && d.deck.length === 8) entry.deck = d.deck.slice();
        try { entry.conn.send({ t: 'lobby', mode, code, playerId: entry.playerId }); } catch (e) {}
      } else if (d.t === 'play') {
        if (hostState && running) {
          const res = RY.Engine.deploy(hostState, entry.playerId, d.slot | 0, +d.x, +d.y);
          if (!res.ok && res.reason === 'elixir') hostState.events.push({ t: 'elixirFail', playerId: entry.playerId });
        }
      } else if (d.t === 'emote') {
        if (hostState) RY.Engine.emote(hostState, entry.playerId, d.idx | 0);
      } else if (d.t === 'leave') {
        try { entry.conn.close(); } catch (e) {}
      }
    } else {
      if (d.t === 'lobby') {
        myId = d.playerId | 0;
        if (d.mode) mode = d.mode;
        emit('onStatus', '방에 연결됨 — 호스트의 시작을 기다리는 중');
      } else if (d.t === 'start') {
        mode = d.mode; myId = d.playerId | 0;
        running = true;
        emit('onStart', d);
      } else if (d.t === 'snap') {
        emit('onSnapshot', d.s);
      } else if (d.t === 'bye') {
        emit('onClosed', d.msg || '호스트가 방을 닫았습니다.');
      }
    }
  }

  /* ---------------- 호스트: 경기 시작 ---------------- */
  // playersDefs: [{id, team, name, human, deck}]
  Net.hostStart = function (playersDefs, seed) {
    if (!isHost || !peer) return null;
    const defs = playersDefs.map((p) => {
      const g = conns.find((c) => c.playerId === p.id);
      const deck = g && Array.isArray(g.deck) && g.deck.length === 8 ? g.deck.slice() : p.deck;
      return { id: p.id, team: p.team, name: p.name, human: !!p.human, deck };
    });
    const st = RY.Engine.create({ mode, players: defs, seed, online: true });
    hostState = st;
    running = true;
    // 접속한 게스트에게 시작 메시지
    for (const c of conns) {
      try {
        c.conn.send({ t: 'start', mode, seed, playerId: c.playerId, players: defs });
      } catch (e) {}
    }
    return st;
  };

  Net.sendPlay = function (slot, x, y) {
    if (isHost) return false;
    if (!hostConn || !Net.connected) return false;
    try { hostConn.send({ t: 'play', slot, x: Math.round(x * 100) / 100, y: Math.round(y * 100) / 100 }); return true; } catch (e) { return false; }
  };
  Net.sendEmote = function (idx) {
    if (isHost) return false;
    if (!hostConn || !Net.connected) return false;
    try { hostConn.send({ t: 'emote', idx }); return true; } catch (e) { return false; }
  };

  Net.myId = () => myId;
  Net.isHost = () => isHost;
  Net.isRunning = () => running;

  // 호스트 매 프레임 호출: 스냅샷 브로드캐스트 (evs = 이번 프레임 이벤트)
  Net.hostTick = function (st, dt, evs) {
    if (!isHost || !running || !st) return;
    hostState = st;
    snapAcc += dt;
    const now = performance.now();
    if (snapAcc >= 0.08 && now - lastSnap >= 60) {
      snapAcc = 0;
      lastSnap = now;
      if (conns.length) {
        let snap;
        try {
          const saveEv = st.events;
          st.events = evs || [];
          snap = RY.Engine.snapshot(st);
          st.events = saveEv;
        } catch (e) { return; }
        for (const c of conns) {
          try { c.conn.send({ t: 'snap', s: snap }); } catch (e) {}
        }
      }
    }
  };

  Net.broadcastBye = function (msg) {
    for (const c of conns) { try { c.conn.send({ t: 'bye', msg }); } catch (e) {} }
  };
})();
