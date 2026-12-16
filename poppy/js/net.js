/* 플레이타임 : 블루 핸드 — 방 만들기 / 들어가기 (PeerJS WebRTC P2P + BroadcastChannel 로컬 폴백) */
(function () {
  const PT = (window.PT = window.PT || {});
  const U = PT.U;
  const Net = (PT.Net = {});

  Net.isHost = false;
  Net.room = '';
  Net.players = [];
  Net.connected = false;
  Net.remoteSeen = false;
  Net.mode = 'p2p';
  Net.localName = '나';
  Net.maxPlayers = 30;
  Net.pending = '';
  Net.clientId = 'c' + Math.random().toString(36).slice(2, 9);
  Net.lastError = '';

  const PREFIX = 'ptbh-v1-';
  let peer = null;
  let hostConn = null;
  let conns = [];
  let bc = null;
  let snapT = 0, posT = 0;
  let readyCb = null, failCb = null;

  function available() { return typeof Peer !== 'undefined'; }
  Net.available = available;

  function reset() {
    try { if (peer) peer.destroy(); } catch (e) {}
    try { if (hostConn) hostConn.close(); } catch (e) {}
    for (const c of conns) { try { c.close(); } catch (e) {} }
    try { if (bc) bc.close(); } catch (e) {}
    peer = null; hostConn = null; conns = []; bc = null;
    Net.connected = false; Net.remoteSeen = false; Net.isHost = false; Net.room = ''; Net.mode = 'p2p'; Net.lastError = '';
  }
  Net.reset = reset;

  Net.readLink = function () {
    const m = (location.search || '').match(/[?&]room=([A-Za-z0-9]{3,8})/i);
    if (m) Net.pending = m[1].toUpperCase();
    return Net.pending;
  };

  const bcName = (code) => 'ptbh-room-' + code;
  function bcOpen(code, host) {
    try {
      if (bc) { try { bc.close(); } catch (e) {} }
      bc = new BroadcastChannel(bcName(code));
      bc.onmessage = (ev) => {
        const m = ev.data;
        if (!m || !m.k || m.__id === Net.clientId) return;
        if (host) {
          if (m.__host) return;
          const conn = { peer: m.__id || 'bc', __bc: true, open: true, send: null, close: () => {} };
          onHostData(conn, m);
        } else {
          if (!m.__host) return;
          if (m.__to && m.__to !== Net.clientId) return;
          onGuestData(m);
        }
      };
      return true;
    } catch (e) { return false; }
  }
  function bcPost(msg) {
    if (!bc) return;
    try { bc.postMessage(Object.assign({}, msg, { __id: msg.__id || Net.clientId, __host: msg.__host != null ? msg.__host : Net.isHost })); } catch (e) {}
  }

  Net.host = function (code, cfg, ready, fail) {
    reset();
    Net.isHost = true;
    Net.room = code;
    Net.localName = (cfg && cfg.playerName) || '나';
    readyCb = ready; failCb = fail;
    let opened = false;
    const localFallback = (why) => {
      if (opened) return;
      opened = true;
      Net.mode = 'local';
      Net.connected = true;
      bcOpen(code, true);
      if (cfg) cfg.room = code;
      ready && ready(Net.mode);
    };
    if (!available()) { localFallback('peerjs-missing'); return; }
    try {
      peer = new Peer(PREFIX + code, { debug: 0 });
    } catch (e) { localFallback('peer-init'); return; }
    const timer = setTimeout(() => {
      if (!Net.connected) { try { peer.destroy(); } catch (e) {} localFallback('signal-timeout'); }
    }, 4500);
    peer.on('open', () => {
      if (opened) return;
      clearTimeout(timer); opened = true;
      Net.connected = true; Net.mode = 'p2p';
      Net.players = [{ id: 'host', name: Net.localName, x: PT.World.spawn.x, z: PT.World.spawn.z, a: PT.World.spawn.a, guest: false }];
      if (PT.G) PT.G.players = Net.players;
      bcOpen(code, true);
      if (cfg) cfg.room = code;
      ready && ready(Net.mode);
    });
    peer.on('error', (e) => {
      const t = e && e.type;
      if (!opened) {
        clearTimeout(timer);
        if (t === 'unavailable-id') { opened = true; Net.lastError = '이미 사용 중인 방 코드'; fail && fail(Net.lastError, t); }
        else localFallback(t || 'peer-error');
      }
    });
    peer.on('connection', (conn) => {
      conns.push(conn);
      conn.on('open', () => { /* welcome after hello */ });
      conn.on('data', (msg) => onHostData(conn, msg));
      conn.on('close', () => {
        conns = conns.filter((c) => c !== conn);
        removeGuest(conn.peer);
      });
      conn.on('error', () => {});
    });
    if (!peer) localFallback('peer-null');
  };

  function removeGuest(id) {
    if (!PT.G || !PT.G.players) return;
    const pl = PT.G.players.find((p) => p.id === id);
    if (pl) PT.Game.radio('안내 방송', (pl.name || '요원') + ' 통신 두절.', 'warn');
    PT.G.players = PT.G.players.filter((p) => p.id !== id);
    Net.players = PT.G.players;
  }

  Net.join = function (code, cfg, cb) {
    reset();
    Net.isHost = false;
    Net.room = code;
    Net.localName = (cfg && cfg.playerName) || '요원';
    let done = false;
    const bcFallback = () => {
      if (done) return;
      done = true;
      if (!bcOpen(code, false)) { cb(false, '연결 실패 — 방 코드와 네트워크를 확인하세요'); return; }
      Net.mode = 'local';
      Net.remoteSeen = false;
      bcPost({ k: 'hello', name: Net.localName });
      const t1 = setInterval(() => { if (Net.remoteSeen) { clearInterval(t1); } }, 60);
      setTimeout(() => {
        clearInterval(t1);
        if (Net.remoteSeen) { Net.connected = true; cb(true); }
        else { Net.connected = false; cb(false, '방을 찾을 수 없음 (같은 기기에서는 방 코드가 열려 있어야 함)'); }
      }, 2400);
    };
    if (!available()) { bcFallback(); return; }
    try { peer = new Peer(null, { debug: 0 }); } catch (e) { bcFallback(); return; }
    const timer = setTimeout(() => { if (!done) { try { peer.destroy(); } catch (e) {} bcFallback(); } }, 4500);
    peer.on('open', () => {
      let conn;
      try { conn = peer.connect(PREFIX + code, { reliable: true }); } catch (e) { clearTimeout(timer); bcFallback(); return; }
      hostConn = conn;
      conn.on('open', () => {
        if (done) return;
        done = true; clearTimeout(timer);
        Net.connected = true; Net.mode = 'p2p';
        conn.send({ k: 'hello', name: Net.localName });
        setTimeout(() => { if (!Net.remoteSeen) { Net.connected = false; cb(false, Net.lastError || '방 응답 없음 — 코드 확인'); Net.lastError = ''; } else cb(true); }, 1800);
      });
      conn.on('data', onGuestData);
      conn.on('close', () => { Net.connected = false; if (PT.UI && PT.UI.onDisconnect) PT.UI.onDisconnect(); });
      conn.on('error', () => {});
    });
    peer.on('error', (e) => {
      if (!done) {
        clearTimeout(timer); done = true;
        const t = e && e.type;
        if (t === 'peer-unavailable') cb(false, '방을 찾을 수 없음');
        else bcFallback();
      }
    });
  };

  function onHostData(conn, msg) {
    if (!msg || !msg.k) return;
    const G = PT.G;
    if (!G) return;
    if (msg.k === 'hello') {
      const total = G.players.length + G.allies.length;
      if (total >= 30) {
        if (conn.send) conn.send({ k: 'full' });
        if (conn.__bc) bcPost({ k: 'full', __to: conn.peer, __host: true });
        return;
      }
      const name = String(msg.name || '요원').slice(0, 12) || '요원';
      const sp = PT.World.allySpawns[G.players.length % PT.World.allySpawns.length] || [23, 31];
      const old = G.players.find((p) => p.id === conn.peer);
      if (!old) {
        G.players.push({ id: conn.peer, name, x: sp[0], z: sp[1], a: 0, guest: true });
        PT.Game.radio('안내 방송', `${name} 접속. 현재 ${G.players.length + G.allies.length}/30명.`, 'good');
      }
      Net.players = G.players;
      if (conn.send) conn.send({ k: 'init', room: Net.room, snap: PT.Game.makeSnapshot(), you: conn.peer });
      if (conn.__bc) bcPost({ k: 'init', room: Net.room, snap: PT.Game.makeSnapshot(), you: conn.peer, __to: conn.peer, __host: true });
      Net.broadcastSnapshot(true);
    } else if (msg.k === 'pos') {
      const pl = G.players.find((p) => p.id === conn.peer);
      if (pl) { pl.x = +msg.x || pl.x; pl.z = +msg.z || pl.z; pl.a = +msg.a || 0; }
    } else if (msg.k === 'act') {
      PT.Game.guestAction(conn.peer, msg);
    } else if (msg.k === 'chat') {
      const pl = G.players.find((p) => p.id === conn.peer);
      PT.Game.handleChatFrom(conn.peer, (pl && pl.name) || msg.name || '요원', msg.text, msg.target);
    } else if (msg.k === 'bye') {
      removeGuest(conn.peer);
    }
  }

  function onGuestData(msg) {
    if (!msg || !msg.k) return;
    const G = PT.G;
    if (msg.k === 'full') { Net.lastError = '방 인원이 가득 찼습니다 (최대 30인)'; if (PT.UI && PT.UI.onRoomFull) PT.UI.onRoomFull(); return; }
    if (msg.k === 'welcome' || msg.k === 'init' || msg.k === 'snap') { Net.remoteSeen = true; Net.connected = true; }
    if (msg.k === 'init') {
      Net.you = msg.you || Net.clientId;
      if (msg.snap && PT.Game && G && G.isGuest) PT.Game.applySnapshot(msg.snap);
      if (Net.onInit) Net.onInit(msg);
    } else if (msg.k === 'snap') {
      if (G && G.isGuest) PT.Game.applySnapshot(msg.s);
    } else if (msg.k === 'radio') {
      // 즉시 반영용 (스냅샷과 중복 방지) — 게임 시작 전에는 무시
      if (G && G.running && Array.isArray(G.radio) && msg.item) {
        const last = G.radio[G.radio.length - 1];
        if (!last || last.t !== msg.item.t || last.text !== msg.item.text || last.who !== msg.item.who) {
          G.radio.push(msg.item); if (G.radio.length > 8) G.radio.shift();
          if (PT.UI && PT.UI.renderRadio) PT.UI.renderRadio(G.radio);
        }
      }
    } else if (msg.k === 'dm') {
      if (G && G.running && PT.UI && PT.UI.pushRadio) PT.UI.pushRadio((msg.from || '친구') + ' → 나 (귓속말)', msg.text || '', 'me', true);
      if (msg.sound !== false) PT.Audio.play('radio', 0.3);
    } else if (msg.k === 'end') {
      if (G && G.isGuest && msg.s && !G.over) PT.Game.applySnapshot(msg.s);
    }
  }

  function onGuestDataWithCaller(msg) { onGuestData(msg); }

  // 호스트 스냅샷 전송
  Net.snapshotTick = function (dt) {
    if (!Net.isHost || !PT.Game) return;
    if (!PT.G || !PT.G.running) return;
    snapT -= dt;
    if (snapT <= 0) {
      snapT = Net.mode === 'local' ? 0.15 : 0.18;
      Net.broadcastSnapshot(false);
    }
  };
  Net.posTick = function (dt) {
    if (Net.isHost) return;
    posT -= dt;
    if (posT <= 0) {
      posT = 0.11;
      const p = PT.G && PT.G.player;
      if (p) sendToHost({ k: 'pos', x: +p.x.toFixed(2), z: +p.z.toFixed(2), a: +p.a.toFixed(2) });
    }
  };

  function sendToHost(msg) {
    if (hostConn && hostConn.open) { try { hostConn.send(msg); } catch (e) {} }
    if (Net.mode === 'local' || !hostConn) bcPost(msg);
  }

  Net.broadcastSnapshot = function (force) {
    if (!Net.isHost || !PT.Game) return;
    const snap = PT.Game.makeSnapshot();
    Net.lastSnap = snap;
    if (Net.mode === 'local' || conns.length === 0) {
      bcPost(Object.assign({ k: 'snap', s: snap, __host: true, __id: 'host' }));
    } else {
      for (const c of conns) if (c.open) { try { c.send({ k: 'snap', s: snap }); } catch (e) {} }
      // 같은 기기 탭도 함께
      bcPost(Object.assign({ k: 'snap', s: snap, __host: true, __id: 'host' }));
    }
  };

  Net.sendEvent = function (msg) {
    if (!msg) return;
    if (Net.isHost) {
      for (const c of conns) if (c.open) { try { c.send(Object.assign({ k: 'chatrelay' }, msg)); } catch (e) {} }
      // 호스트 메시지를 게스트 전체로 보내는 경우
      if (msg.k === 'radio') {
        for (const c of conns) if (c.open) { try { c.send({ k: 'radio', item: msg.item }); } catch (e) {} }
        bcPost({ k: 'radio', item: msg.item, __host: true, __id: 'host' });
      }
    } else {
      sendToHost(Object.assign({}, msg));
    }
  };

  Net.sendAct = function (msg) {
    if (Net.isHost) { PT.Game.guestAction('host', msg); return; }
    sendToHost(Object.assign({ k: 'act' }, msg, { name: Net.localName }));
  };

  Net.sendTo = function (id, msg) {
    const c = conns.find((x) => x.peer === id);
    if (c && c.open) { try { c.send(msg); } catch (e) {} }
    if (Net.mode === 'local' || !c) {
      if (bc) bcPost(Object.assign({}, msg, { __to: id, __host: true }));
      else if (bc) bcPost(Object.assign({}, msg, { __to: id }));
      // 게스트가 보낸 경우 __to 로 라우팅되도록
      if (!Net.isHost && bc) bcPost(Object.assign({}, msg, { __to: id, __host: true, __id: 'host' }));
    }
  };

  // 채팅 1:1 전달 (호스트가 다른 접속자에게)
  Net.sendChatRelay = function (whoId, whoName, text, targetName) {
    if (!Net.isHost) return;
    if (!targetName || targetName === '전체' || targetName === '모두') return;
    const pl = (PT.G && PT.G.players || []).find((p) => p.guest && p.name === targetName);
    if (!pl) return;
    const msg = { k: 'dm', from: whoName, text };
    const c = conns.find((x) => x.peer === pl.id);
    if (c && c.open) { try { c.send(msg); } catch (e) {} }
    if (Net.mode === 'local') {
      try { bc && bc.postMessage(Object.assign({}, msg, { __to: pl.id, __host: true, __id: 'host' })); } catch (e) {}
      // 같은 기기 BroadcastChannel은 브로드캐스트라 모든 탭에 가므로, 받는 쪽에서 __to 확인
    }
  };

  // 1:1 귓속말: 대상 게스트에게 dm 전송, 보낸 사람이 다른 게스트면 확인 echo
  Net.sendDirect = function (whoId, whoName, text, target) {
    if (!Net.isHost || !target) return;
    const msg = { k: 'dm', from: whoName, text };
    const c = conns.find((x) => x.peer === target.id);
    if (c && c.open) { try { c.send(msg); } catch (e) {} }
    bcPost(Object.assign({}, msg, { __to: target.id, __host: true, __id: 'host' }));
    if (whoId !== 'host' && whoId !== target.id) {
      const sender = G_players().find((p) => p.id === whoId);
      const echo = { k: 'dm', from: `${whoName} → ${target.name} (나)`, text };
      const cs = conns.find((x) => x.peer === whoId);
      if (cs && cs.open) { try { cs.send(echo); } catch (e) {} }
      bcPost(Object.assign({}, echo, { __to: whoId, __host: true, __id: 'host' }));
      void sender;
    }
  };
  function G_players() { return (PT.G && PT.G.players) || []; }

  Net.findPlayerByName = function (name) {
    if (!PT.G || !PT.G.players) return null;
    return PT.G.players.find((p) => p.guest && p.name === name) || null;
  };

  Net.invite = function () {
    if (!Net.room) return '';
    const base = location.origin + location.pathname;
    return base + '?room=' + Net.room;
  };

  Net.close = function () {
    if (Net.isHost) Net.broadcastSnapshot(true);
    if (!Net.isHost && hostConn && hostConn.open) { try { hostConn.send({ k: 'bye' }); } catch (e) {} }
    setTimeout(() => reset(), 120);
  };

  // UI가 호출: 게임 시작 시점
  Net.onGameStart = function (cfg) {
    if (cfg && cfg.mode === 'host' && Net.isHost) {
      if (!PT.G.players || !PT.G.players.length) PT.G.players = [{ id: 'host', name: PT.G.player.name, x: PT.G.player.x, z: PT.G.player.z, a: PT.G.player.a, guest: false }];
      Net.players = PT.G.players;
      Net.broadcastSnapshot(true);
    }
    if (cfg && cfg.mode === 'join' && !Net.isHost) {
      Net.posTick(1);
    }
  };
})();
