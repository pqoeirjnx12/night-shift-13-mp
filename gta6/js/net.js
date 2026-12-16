/* 바이스 6 : 레오니다 — 멀티플레이 (PeerJS WebRTC P2P + 같은 기기 BroadcastChannel 폴백) */
(function () {
  const VC6 = window.VC6;
  const Net = (VC6.Net = {});
  const PREFIX = 'vc6-v1-';
  Net.isHost = false;
  Net.room = '';
  Net.connected = false;
  Net.mode = 'p2p';
  Net.local = false;
  Net.hasTime = false;
  Net.localName = '나';
  Net.maxPlayers = 30;
  Net.clientId = 'c' + Math.random().toString(36).slice(2, 9);
  Net.forceLocal = /[?&]net=local/.test(location.search);

  let peer = null, hostConn = null, conns = [], bc = null, hostPlayers = new Map();
  let sendT = 0, localSeenCb = null, onLost = null;
  const bcName = (code) => 'vc6-room-' + code;

  Net.isGuest = function () { return Net.connected && !Net.isHost; };
  Net.available = function () { return typeof Peer !== 'undefined'; };
  Net.onLost = function (fn) { onLost = fn; };

  Net.readLink = function () {
    const m = location.search.match(/[?&]room=([A-Za-z0-9]{3,8})/i);
    if (m) Net.pending = m[1].toUpperCase();
    if (/[?&]net=local/.test(location.search)) Net.forceLocal = true;
  };

  Net.genCode = function () {
    const chars = 'ABCDEFGHJKLMNPQRSTUVWXYZ23456789';
    let s = '';
    for (let i = 0; i < 5; i++) s += chars[Math.floor(Math.random() * chars.length)];
    return s;
  };

  function openBC(code, host) {
    try {
      if (bc) { try { bc.close(); } catch (e) {} }
      bc = new BroadcastChannel(bcName(code));
      bc.onmessage = (ev) => {
        const m = ev.data;
        if (!m || !m.k || m.__id === Net.clientId) return;
        if (host) {
          if (m.__host) return;
          onHostData({ peer: m.__id, __bc: true }, m);
        } else {
          if (!m.__host) return;
          if (m.__to && m.__to !== Net.clientId) return;
          if (m.__not && m.__not === Net.clientId) return;
          onGuestData(m);
        }
      };
      return true;
    } catch (e) { return false; }
  }
  function bcPost(msg) {
    if (!bc) return;
    try { bc.postMessage(Object.assign({}, msg, { __id: Net.clientId, __host: Net.isHost })); } catch (e) {}
  }

  function startHostLocal(code, cb) {
    Net.local = true; Net.mode = 'local'; Net.connected = true;
    openBC(code, true);
    cb && cb(null);
  }

  Net.host = function (code, name, cb) {
    Net.leave(true);
    Net.isHost = true; Net.room = code; Net.localName = name || '나';
    VC6.G.playerId = 'host';
    hostPlayers = new Map();
    const st = VC6.Game.getNetState();
    hostPlayers.set('host', Object.assign({ id: 'host', name: Net.localName }, st));
    if (Net.forceLocal || !Net.available()) { startHostLocal(code, cb); return; }
    try { peer = new Peer(PREFIX + code, { debug: 0 }); } catch (e) { startHostLocal(code, cb); return; }
    let done = false;
    const timer = setTimeout(() => {
      if (done) return; done = true;
      try { peer.destroy(); } catch (e) {}
      peer = null;
      startHostLocal(code, cb);
    }, 5500);
    peer.on('open', () => {
      if (done) return; done = true; clearTimeout(timer);
      Net.connected = true; Net.mode = 'p2p'; Net.local = false;
      openBC(code, true);
      cb && cb(null);
    });
    peer.on('error', () => {
      if (done) return; done = true; clearTimeout(timer);
      try { peer.destroy(); } catch (e) {}
      peer = null;
      startHostLocal(code, cb);
    });
    peer.on('connection', (conn) => {
      if (hostPlayers.size >= Net.maxPlayers) { try { conn.close(); } catch (e) {} return; }
      conns.push(conn);
      conn.on('open', () => {});
      conn.on('data', (msg) => onHostData(conn, msg));
      conn.on('close', () => {
        conns = conns.filter((c) => c !== conn);
        const old = hostPlayers.get(conn.peer);
        hostPlayers.delete(conn.peer);
        if (old) broadcast({ k: 'chat', sys: true, text: old.name + ' 님이 떠났다' });
      });
      conn.on('error', () => {});
    });
  };

  function joinLocal(code, cb) {
    if (!openBC(code, false)) { cb && cb('연결 실패'); return; }
    Net.local = true; Net.mode = 'local';
    localSeenCb = () => { Net.connected = true; cb && cb(null); };
    bcPost({ k: 'hello', name: Net.localName, st: VC6.Game.getNetState() });
    setTimeout(() => {
      if (!Net.connected) { localSeenCb = null; bcPost({ k: 'hello', name: Net.localName, st: VC6.Game.getNetState() }); }
    }, 500);
    setTimeout(() => {
      if (!Net.connected) {
        localSeenCb = null;
        cb && cb('방을 찾을 수 없어요 — 초대 코드나 네트워크를 확인해 주세요');
      }
    }, 2600);
  }

  Net.join = function (code, name, cb) {
    Net.leave(true);
    Net.isHost = false; Net.room = code; Net.localName = name || '나';
    if (Net.forceLocal || !Net.available()) { joinLocal(code, cb); return; }
    try { peer = new Peer(null, { debug: 0 }); } catch (e) { joinLocal(code, cb); return; }
    let done = false;
    const timer = setTimeout(() => {
      if (done) return; done = true;
      try { peer.destroy(); } catch (e) {}
      peer = null;
      joinLocal(code, cb);
    }, 5500);
    peer.on('open', () => {
      let conn;
      try { conn = peer.connect(PREFIX + code, { reliable: true }); } catch (e) {
        if (!done) { done = true; clearTimeout(timer); joinLocal(code, cb); }
        return;
      }
      conn.on('open', () => {
        if (done) return; done = true; clearTimeout(timer);
        hostConn = conn; Net.connected = true; Net.mode = 'p2p'; Net.local = false;
        VC6.G.playerId = Net.clientId;
        conn.send({ k: 'hello', name: Net.localName, st: VC6.Game.getNetState() });
        cb && cb(null);
      });
      conn.on('data', (msg) => onGuestData(msg));
      conn.on('close', () => {
        if (Net.connected) { Net.connected = false; hostConn = null; if (onLost) onLost(); }
      });
      conn.on('error', () => {});
    });
    peer.on('error', (e) => {
      if (done) return; done = true; clearTimeout(timer);
      try { peer.destroy(); } catch (e2) {}
      peer = null;
      // P2P로 방을 못 찾으면 같은 기기(탭) 폴백 시도
      joinLocal(code, cb);
    });
  };

  // ---------- 호스트 측 ----------
  function onHostData(conn, msg) {
    if (!msg || !msg.k) return;
    const id = conn.peer;
    if (msg.k === 'hello') {
      const st = msg.st || {};
      const name = String(msg.name || st.name || '플레이어').slice(0, 14);
      hostPlayers.set(id, Object.assign({ id, name }, st, { id, name, seen: Date.now() }));
      replyTo(conn, { k: 'welcome', room: Net.room });
      broadcast({ k: 'chat', sys: true, text: name + ' 님이 도시에 접속!' });
      sendSnapTo(conn);
    } else if (msg.k === 'st') {
      const cur = hostPlayers.get(id) || { id, name: msg.name || '플레이어' };
      Object.assign(cur, msg.st || {}, { id, name: msg.name || cur.name, seen: Date.now() });
      hostPlayers.set(id, cur);
    } else if (msg.k === 'chat') {
      const nm = (hostPlayers.get(id) || {}).name || '플레이어';
      const txt = String(msg.text || '').slice(0, 120);
      if (!txt) return;
      broadcast({ k: 'chat', from: nm, text: txt, cid: id }, conn);
      if (VC6.UI && VC6.UI.addChat) VC6.UI.addChat(nm + ': ' + txt, 'other');
    } else if (msg.k === 'shot') {
      broadcast({ k: 'shot', cid: id, s: msg.s }, conn);
    } else if (msg.k === 'toast') {
      broadcast({ k: 'toast', text: String(msg.text || '').slice(0, 120) }, conn);
    }
  }

  function replyTo(conn, msg) {
    if (conn.__bc) { bcPost(Object.assign({}, msg, { __host: true, __to: conn.peer })); return; }
    try { if (conn.open) conn.send(msg); } catch (e) {}
  }
  function sendSnapTo(conn) {
    replyTo(conn, buildSnap());
  }
  function buildSnap() {
    const players = [];
    for (const p of hostPlayers.values()) {
      players.push({ id: p.id, name: p.name, x: p.x || 0, z: p.z || 0, y: p.y || 0, h: p.h || 0, car: p.car || '', carC: p.carC || null, stars: p.stars || 0, hp: p.hp || 100 });
    }
    return { k: 'snap', players, t: Math.round(VC6.G.t * 10) / 10, phase: Math.round(VC6.G.phase * 1000) / 1000 };
  }
  function broadcast(msg, except) {
    for (const c of conns) {
      if (c === except) continue;
      try { if (c.open) c.send(msg); } catch (e) {}
    }
    bcPost(Object.assign({}, msg, { __host: true, __not: except ? except.peer : undefined }));
  }

  // ---------- 게스트 측 ----------
  function onGuestData(msg) {
    if (!msg || !msg.k) return;
    if (msg.k === 'welcome' || msg.k === 'snap') {
      Net.connected = true;
      if (localSeenCb) { const cb = localSeenCb; localSeenCb = null; VC6.G.playerId = Net.clientId; cb(null); }
    }
    if (msg.k === 'snap') {
      Net.hasTime = true;
      if (msg.phase != null) VC6.G.phase = msg.phase;
      if (msg.t != null) VC6.G.netT = msg.t;
      VC6.Game.applyRemote(msg.players || []);
    } else if (msg.k === 'chat') {
      if (!VC6.UI || !VC6.UI.addChat) return;
      if (msg.cid === Net.clientId) return;
      if (msg.sys) VC6.UI.addChat('[알림] ' + msg.text, 'sys');
      else VC6.UI.addChat((msg.cid === Net.clientId ? Net.localName : msg.from) + ': ' + msg.text, 'other');
    } else if (msg.k === 'shot') {
      if (msg.cid !== Net.clientId) VC6.Game.onNetShot(msg.cid, msg.s);
    } else if (msg.k === 'toast') {
      if (VC6.UI && VC6.UI.toast) VC6.UI.toast(msg.text, 'mission');
    }
  }

  function sendToHost(msg) {
    if (hostConn && hostConn.open) { try { hostConn.send(msg); } catch (e) {} }
    if (Net.local) bcPost(msg);
  }

  Net.tick = function (dt) {
    if (!Net.connected) return;
    sendT += dt;
    if (sendT < 0.1) return;
    sendT = 0;
    const my = VC6.Game.getNetState();
    if (Net.isHost) {
      const hp = hostPlayers.get('host') || { id: 'host', name: Net.localName };
      Object.assign(hp, my, { id: 'host', name: Net.localName, seen: Date.now() });
      hostPlayers.set('host', hp);
      // 응답이 끊긴 게스트 정리 (탭 닫힘 등)
      const nowMs = Date.now();
      for (const [pid, pl] of Array.from(hostPlayers.entries())) {
        if (pid === 'host') continue;
        if (nowMs - (pl.seen || 0) > 3800) {
          hostPlayers.delete(pid);
          conns = conns.filter((c) => c.peer !== pid);
          broadcast({ k: 'chat', sys: true, text: pl.name + ' 님이 떠났다' });
          if (VC6.UI && VC6.UI.addChat) VC6.UI.addChat('[알림] ' + pl.name + ' 님이 떠났다', 'sys');
        }
      }
      broadcast(buildSnap());
      VC6.Game.applyRemote(buildSnap().players);
    } else {
      sendToHost({ k: 'st', name: Net.localName, st: my });
    }
  };

  Net.sendChat = function (text) {
    const txt = String(text || '').slice(0, 120);
    if (!txt || !Net.connected) return;
    if (Net.isHost) {
      broadcast({ k: 'chat', from: Net.localName, text: txt, cid: 'host' });
      if (VC6.UI && VC6.UI.addChat) VC6.UI.addChat(Net.localName + ': ' + txt, 'me');
    } else {
      sendToHost({ k: 'chat', text: txt });
      if (VC6.UI && VC6.UI.addChat) VC6.UI.addChat(Net.localName + ': ' + txt, 'me');
    }  };
  Net.sendShot = function (s) {
    if (!Net.connected) return;
    if (Net.isHost) broadcast({ k: 'shot', cid: 'host', s }, null);
    else sendToHost({ k: 'shot', s });
  };
  Net.sendToast = function (text) {
    if (!Net.connected) return;
    if (Net.isHost) broadcast({ k: 'toast', text }, null);
    else sendToHost({ k: 'toast', text });
  };

  Net.inviteLink = function () {
    if (!Net.room) return '';
    if (location.protocol !== 'http:' && location.protocol !== 'https:') return '';
    return location.origin + location.pathname + '?room=' + Net.room;
  };

  Net.leave = function (silent) {
    try { if (peer) peer.destroy(); } catch (e) {}
    peer = null; hostConn = null; conns = [];
    try { if (bc) bc.close(); } catch (e) {}
    bc = null;
    if (!silent) { Net.connected = false; Net.isHost = false; Net.room = ''; Net.hasTime = false; }
    hostPlayers = new Map();
    VC6.G.playerId = 'host';
    VC6.G.remote = [];
    if (VC6.G.player) VC6.G.humans = 1;
  };
})();
