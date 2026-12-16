/* 왜곡 — 방 만들기 / 들어가기 (PeerJS WebRTC P2P + BroadcastChannel 로컬 폴백) */
(function () {
  const WG = (window.WG = window.WG || {});
  const U = WG.U;
  const N = (WG.Net = {});
  const PREFIX = 'waegok-v1-';

  N.isHost = false;
  N.room = '';
  N.connected = false;
  N.mode = 'p2p';
  N.remoteSeen = false;
  N.localName = '나';
  N.maxPlayers = 30;
  N.lastError = '';
  N.ghosts = {};       // 다른 플레이어 위치 (3D 표시용)
  N.pending = '';
  N.clientId = 'w' + Math.random().toString(36).slice(2, 9);

  let peer = null, hostConn = null, conns = [], bc = null;
  let snapT = 0, posT = 0;

  function available() { return typeof Peer !== 'undefined'; }
  N.available = available;

  N.readLink = function () {
    const m = (location.search || '').match(/[?&]room=([A-Za-z0-9]{3,8})/i);
    if (m) { N.pending = m[1].toUpperCase(); }
    return N.pending;
  };

  function reset() {
    try { if (peer) peer.destroy(); } catch (e) {}
    try { if (hostConn) hostConn.close(); } catch (e) {}
    conns.forEach(function (c) { try { c.close(); } catch (e) {} });
    try { if (bc) bc.close(); } catch (e) {}
    peer = null; hostConn = null; conns = []; bc = null;
    N.connected = false; N.remoteSeen = false; N.isHost = false; N.mode = 'p2p'; N.lastError = '';
    N.ghosts = {};
  }
  N.reset = reset;

  function bcName(code) { return 'waegok-' + code; }
  function bcOpen(code, host) {
    try {
      if (bc) { try { bc.close(); } catch (e) {} }
      bc = new BroadcastChannel(bcName(code));
      bc.onmessage = function (ev) {
        const m = ev.data;
        if (!m || !m.k || m.__id === N.clientId) return;
        if (host) { if (m.__host) return; onHostData({ peer: m.__id || 'bc', __bc: true, open: true, send: null }, m); }
        else { if (!m.__host) return; if (m.__to && m.__to !== N.clientId) return; onGuestData(m); }
      };
      return true;
    } catch (e) { return false; }
  }
  function bcPost(msg) {
    if (!bc) return;
    try { bc.postMessage(Object.assign({}, msg, { __id: msg.__id || N.clientId, __host: msg.__host != null ? msg.__host : N.isHost })); } catch (e) {}
  }

  N.host = function (code, ready, fail) {
    reset();
    N.isHost = true; N.room = code;
    let opened = false;
    const local = function () {
      if (opened) return;
      opened = true; N.mode = 'local'; N.connected = true;
      bcOpen(code, true);
      ready && ready('local');
    };
    if (!available()) { local(); return; }
    try { peer = new Peer(PREFIX + code, { debug: 0 }); } catch (e) { local(); return; }
    const timer = setTimeout(function () { if (!N.connected) { try { peer.destroy(); } catch (e) {} local(); } }, 4500);
    peer.on('open', function () {
      if (opened) return;
      clearTimeout(timer); opened = true; N.connected = true; N.mode = 'p2p';
      bcOpen(code, true);
      ready && ready('p2p');
    });
    peer.on('error', function (e) {
      const t = e && e.type;
      if (!opened) {
        clearTimeout(timer);
        if (t === 'unavailable-id') { opened = true; N.lastError = '이미 사용 중인 방 코드'; fail && fail(N.lastError); }
        else local();
      }
    });
    peer.on('connection', function (conn) {
      conns.push(conn);
      conn.on('data', function (msg) { onHostData(conn, msg); });
      conn.on('close', function () { conns = conns.filter(function (c) { return c !== conn; }); delete N.ghosts[conn.peer]; });
      conn.on('error', function () {});
    });
  };

  N.join = function (code, cb) {
    reset();
    N.isHost = false; N.room = code;
    let done = false;
    const bcFall = function () {
      if (done) return;
      done = true;
      if (!bcOpen(code, false)) { cb(false, '연결 실패 — 방 코드를 확인하세요'); return; }
      N.mode = 'local'; N.remoteSeen = false;
      bcPost({ k: 'hello', name: N.localName });
      setTimeout(function () {
        if (N.remoteSeen) { N.connected = true; cb(true); }
        else { N.connected = false; cb(false, '방을 찾을 수 없음 (같은 기기에서 방이 열려 있어야 함)'); }
      }, 2200);
    };
    if (!available()) { bcFall(); return; }
    try { peer = new Peer(null, { debug: 0 }); } catch (e) { bcFall(); return; }
    const timer = setTimeout(function () { if (!done) { try { peer.destroy(); } catch (e) {} bcFall(); } }, 4500);
    peer.on('open', function () {
      let conn;
      try { conn = peer.connect(PREFIX + code, { reliable: true }); } catch (e) { clearTimeout(timer); bcFall(); return; }
      hostConn = conn;
      conn.on('open', function () {
        if (done) return;
        done = true; clearTimeout(timer);
        N.connected = true; N.mode = 'p2p';
        conn.send({ k: 'hello', name: N.localName });
        setTimeout(function () { cb(N.remoteSeen, N.remoteSeen ? '' : (N.lastError || '방 응답 없음 — 코드 확인')); }, 1700);
      });
      conn.on('data', onGuestData);
      conn.on('close', function () { N.connected = false; });
      conn.on('error', function () {});
    });
    peer.on('error', function (e) {
      if (done) return;
      clearTimeout(timer); done = true;
      if (e && e.type === 'peer-unavailable') cb(false, '방을 찾을 수 없음');
      else bcFall();
    });
  };

  function onHostData(conn, msg) {
    if (!msg || !msg.k) return;
    if (msg.k === 'hello') {
      if (conn.send) conn.send({ k: 'init', room: N.room, you: conn.peer });
      if (conn.__bc) bcPost({ k: 'init', room: N.room, you: conn.peer, __to: conn.peer, __host: true });
      N.ghosts[conn.peer] = { x: 1.5, z: 1.5, a: 0, name: String(msg.name || '동료').slice(0, 12) };
      WG.UI.toast('👥 ' + N.ghosts[conn.peer].name + ' 님이 접속했다.', 'good');
    } else if (msg.k === 'pos') {
      if (N.ghosts[conn.peer]) { N.ghosts[conn.peer].x = +msg.x || 0; N.ghosts[conn.peer].z = +msg.z || 0; N.ghosts[conn.peer].a = +msg.a || 0; }
    } else if (msg.k === 'chat') {
      WG.UI.toast('💬 ' + (msg.name || '동료') + ': ' + String(msg.text || '').slice(0, 80), 'note');
    } else if (msg.k === 'bye') {
      delete N.ghosts[conn.peer];
    }
  }

  function onGuestData(msg) {
    if (!msg || !msg.k) return;
    if (msg.k === 'init' || msg.k === 'welcome') { N.remoteSeen = true; N.connected = true; }
  }

  function sendToHost(msg) {
    if (hostConn && hostConn.open) { try { hostConn.send(msg); } catch (e) {} }
    if (N.mode === 'local' || !hostConn) bcPost(msg);
  }

  N.tick = function (dt) {
    if (!N.connected) return;
    posT -= dt;
    if (posT <= 0) {
      posT = 0.16;
      const p = WG.G && WG.G.player;
      if (p) {
        if (N.isHost) {
          conns.forEach(function (c) { if (c.open) { try { c.send({ k: 'pos', id: 'host', x: +p.x.toFixed(2), z: +p.z.toFixed(2), a: +p.a.toFixed(2) }); } catch (e) {} } });
        } else sendToHost({ k: 'pos', x: +p.x.toFixed(2), z: +p.z.toFixed(2), a: +p.a.toFixed(2), name: N.localName });
      }
    }
  };

  N.invite = function () {
    if (!N.room) return '';
    const base = location.origin + location.pathname;
    return base + '?room=' + N.room;
  };

  N.close = function () {
    if (!N.isHost && hostConn && hostConn.open) { try { hostConn.send({ k: 'bye' }); } catch (e) {} }
    setTimeout(reset, 120);
  };
})();
