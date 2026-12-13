/* 심야 관제실 : 404 — 방 만들기 / 들어가기 (PeerJS P2P) */
(function () {
  const NX = (window.NX = window.NX || {});
  const U = NX.U;
  const Net = (NX.Net = {});
  Net.isHost = false;
  Net.room = '';
  Net.players = [];
  Net.connected = false;
  Net.localName = '나';
  Net.maxPlayers = 30;

  const PREFIX = 'nx404-v1-';
  let peer = null;
  let hostConn = null;
  let conns = [];
  let sendT = 0, posT = 0;
  let onReady = null, onFail = null;
  let bc = null;
  Net.mode = 'p2p';
  Net.clientId = 'c' + Math.random().toString(36).slice(2, 9);
  const bcName = (code) => 'nx404-room-' + code;

  // 같은 기기(탭/창) 간 폴백: BroadcastChannel
  function bcOpen(code, host) {
    try {
      if (bc) { try { bc.close(); } catch (e) {} }
      bc = new BroadcastChannel(bcName(code));
      bc.onmessage = (ev) => {
        const m = ev.data;
        if (!m || !m.k || m.__id === Net.clientId) return;
        if (host) {
          if (m.__host) return;
          onHostData({ peer: m.__id, __bc: true, open: true, send: null }, m);
        } else {
          if (!m.__host && m.__to !== Net.clientId) return;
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

  function available() {
    return typeof Peer !== 'undefined';
  }
  Net.available = available;

  Net.readLink = function () {
    const m = location.search.match(/room=([A-Za-z0-9]{3,8})/i);
    if (m) Net.pending = m[1].toUpperCase();
  };

  Net.host = function (code, cfg, ready, fail) {
    if (!available()) { fail && fail('PeerJS 없음'); return; }
    Net.isHost = true;
    Net.room = code;
    onReady = ready; onFail = fail;
    try {
      peer = new Peer(PREFIX + code, { debug: 0 });
    } catch (e) { fail && fail('Peer 초기화 실패'); return; }
    const timer = setTimeout(() => { if (!Net.connected) { try { peer.destroy(); } catch (e) {} fail && fail('신호 서버 응답 없음'); } }, 8000);
    peer.on('open', () => {
      clearTimeout(timer);
      Net.connected = true;
      Net.players = [{ id: 'host', name: '나', x: NX.World.spawn.x, z: NX.World.spawn.z }];
      NX.G.players = Net.players;
      bcOpen(code, true);
      ready && ready();
    });
    peer.on('error', (e) => {
      clearTimeout(timer);
      if (!Net.connected) { bcOpen(code, true); Net.mode = 'local'; Net.connected = true; ready && ready(); }
    });
    if (!peer) { bcOpen(code, true); Net.mode = 'local'; Net.connected = true; ready && ready(); return; }
    peer.on('connection', (conn) => {
      if (Net.players.length >= Net.maxPlayers) { try { conn.close(); } catch (e) {} return; }
      conns.push(conn);
      conn.on('open', () => {
        conn.send({ k: 'welcome', room: code });
      });
      conn.on('data', (msg) => onHostData(conn, msg));
      conn.on('close', () => {
        conns = conns.filter((c) => c !== conn);
        Net.players = Net.players.filter((p) => p.id !== conn.peer);
        NX.G.players = Net.players;
      });
    });
  };

  Net.join = function (code, cfg, cb) {
    Net.isHost = false;
    Net.room = code;
    let done = false;
    const fallback = () => {
      if (done) return;
      done = true;
      if (!bcOpen(code, false)) { cb(false, '연결 실패 — 방 코드/네트워크 확인'); return; }
      Net.mode = 'local';
      Net.connected = true;
      bcPost({ k: 'hello', name: Net.localName });
      setTimeout(() => { if (Net.connected) cb(true); }, 700);
      // 응답 없으면 실패 처리
      setTimeout(() => { if (!Net.remoteSeen) { Net.connected = false; cb(false, '방을 찾을 수 없음 (같은 기기 모드)'); } }, 2600);
    };
    if (!available()) { fallback(); return; }
    try { peer = new Peer(null, { debug: 0 }); } catch (e) { fallback(); return; }
    const timer = setTimeout(() => { if (!done) { try { peer.destroy(); } catch (e) {} fallback(); } }, 8000);
    peer.on('open', () => {
      const conn = peer.connect(PREFIX + code, { reliable: true });
      conn.on('open', () => {
        done = true; clearTimeout(timer);
        hostConn = conn; Net.connected = true; Net.mode = 'p2p';
        conn.send({ k: 'hello', name: Net.localName });
        cb(true);
      });
      conn.on('data', onGuestData);
      conn.on('close', () => { Net.connected = false; });
      conn.on('error', () => {});
    });
    peer.on('error', (e) => {
      if (!done) {
        done = true; clearTimeout(timer);
        const t = e && e.type;
        cb(false, t === 'peer-unavailable' ? '방을 찾을 수 없음' : (t || '연결 오류'));
      }
    });
  };

  function onHostData(conn, msg) {
    if (!msg || !msg.k) return;
    const G = NX.G;
    if (msg.k === 'hello') {
      const pl = { id: conn.peer, name: msg.name || '요원', x: NX.World.spawn.x + U.rand(-1, 1), z: NX.World.spawn.z + U.rand(0, 1), a: 0, guest: true };
      Net.players = Net.players.filter((p) => p.id !== conn.peer).concat([pl]);
      G.players = Net.players;
      NX.Game.radio('관제', (msg.name || '요원') + ' 접속. 함께 근무한다.', 'good');
      if (conn.send) conn.send({ k: 'init', room: Net.room, at: G.t });
      if (conn.__bc) bcPost({ k: 'welcome', __to: conn.peer, __host: true, room: Net.room });
    } else if (msg.k === 'pos') {
      const pl = Net.players.find((p) => p.id === conn.peer);
      if (pl) { pl.x = msg.x; pl.z = msg.z; pl.a = msg.a; }
    } else if (msg.k === 'act') {
      NX.Game.guestAction(conn.peer, msg);
    } else if (msg.k === 'genhit') {
      NX.Game.guestGenHit(msg.id, msg.ok);
    } else if (msg.k === 'chat') {
      NX.Game.radio(msg.name || '요원', String(msg.text || '').slice(0, 80), 'normal');
    }
  }

  function onGuestData(msg) {
    if (!msg || !msg.k) return;
    if (msg.k === 'welcome' || msg.k === 'snap') { Net.remoteSeen = true; Net.connected = true; }
    if (msg.k === 'snap') Net.applySnapshot(msg.s);
    else if (msg.k === 'down') {
      const G = NX.G;
      if (G && G.player) { G.player.x = NX.World.spawn.x; G.player.z = NX.World.spawn.z; }
      NX.Game.say('붙잡혔다 — 관제실로 후송됐다.', 3);
      NX.UI.showResult(false, { type: msg.type, t: NX.G.t });
    } else if (msg.k === 'end') { Net.applySnapshot(msg.s); }
  }

  Net.sendTo = function (id, msg) {
    const c = conns.find((x) => x.peer === id);
    if (c && c.open) { try { c.send(msg); } catch (e) {} }
    if (bc) bcPost(Object.assign({}, msg, { __to: id, __host: true }));
  };

  Net.invite = function () {
    if (!Net.room) return '';
    return location.origin + location.pathname + '?room=' + Net.room;
  };

  Net.applySnapshot = function (s) {
    const G = NX.G;
    if (!G || !G.gens) return;
    G.t = s.t;
    G.power = s.power;
    G.blackout = s.bo;
    G.doors.l = s.dl; G.doors.r = s.dr;
    G.phase = s.ph;
    G.shutterOpen = s.sh;
    if (s.sh && !NX.World.shutterOpen) { NX.World.setShutter(true); NX.World.clearFields(); }
    for (let i = 0; i < G.gens.length; i++) {
      const g = s.g[i]; if (!g) continue;
      G.gens[i].done = g.d; G.gens[i].fuse = g.f; G.gens[i].prog = g.p;
    }
    G.anomalies = (s.a || []).map((a, i) => ({ id: i, zone: a.z, type: a.t, t: a.e, life: a.l, done: false, p: a.p, q: 0.5 }));
    G.tokens = (s.tk || []).map((t) => ({ kind: t[0], text: t[1] }));
    G.identified = s.id || false;
    G.sealed = s.sl;
    G.ghostType = s.gt || G.ghostType;
    G.monsters = (s.m || []).map((m) => {
      const old = (G.monsters || []).find((x) => x.type === m[0]);
      const o = old || { type: m[0], img: null };
      o.x = m[1]; o.z = m[2]; o.state = m[3]; o.revealed = m[4] || 0;
      o.zone = NX.World.zoneAt(o.x, o.z);
      o.stun = 0; o.a = 0;
      return o;
    });
    if (G.allies && s.al) {
      for (let i = 0; i < G.allies.length && i < s.al.length; i++) {
        const a = s.al[i]; G.allies[i].x = a[0]; G.allies[i].z = a[1]; G.allies[i].alive = a[2];
      }
    }
    Net.players = s.pl || [];
    G.players = Net.players;
    // 원격 플레이어는 동료 스프라이트로 표시
    G.remotePlayers = Net.players.filter((p) => p.id !== (peer && peer.id));
  };

  Net.tickHost = function (dt) {
    if (!Net.isHost || !Net.connected) return;
    sendT += dt;
    if (sendT < 0.12) return;
    sendT = 0;
    const G = NX.G;
    if (!G || !G.gens) return;
    const s = {
      t: Math.round(G.t * 10) / 10,
      power: Math.round(G.power), bo: G.blackout,
      dl: G.doors.l, dr: G.doors.r, ph: G.phase, sh: G.shutterOpen,
      g: G.gens.map((g) => ({ d: g.done, f: g.fuse, p: Math.round((g.aiWork || 0) * 25) })),
      a: G.anomalies.filter((a) => !a.done).map((a) => ({ z: a.zone, t: a.type, e: Math.round(a.t), l: a.life, p: a.p })),
      m: G.monsters.map((m) => [m.type, Math.round(m.x * 10) / 10, Math.round(m.z * 10) / 10, m.state, m.revealed > 0 ? 1 : 0]),
      al: G.allies.map((a) => [Math.round(a.x * 10) / 10, Math.round(a.z * 10) / 10, a.alive ? 1 : 0]),
      tk: G.tokens.map((t) => [t.kind, t.text]),
      id: G.identified, sl: G.sealed, gt: G.ghostType,
      pl: Net.players,
    };
    for (const c of conns) { try { if (c.open) c.send({ k: 'snap', s }); } catch (e) {} }
    if (bc) bcPost({ k: 'snap', s, __host: true });
  };

  Net.tickGuest = function (dt) {
    if (Net.isHost || !Net.connected) return;
    if (!hostConn && Net.mode !== 'local') return;
    posT += dt;
    if (posT < 0.09) return;
    posT = 0;
    const p = NX.G.player;
    const m = { k: 'pos', x: Math.round(p.x * 100) / 100, z: Math.round(p.z * 100) / 100, a: Math.round(p.a * 100) / 100 };
    if (hostConn && hostConn.open) { try { hostConn.send(m); } catch (e) {} }
    if (Net.mode === 'local') bcPost(m);
  };

  Net.send = function (msg) {
    if (Net.isHost) return;
    if (hostConn && hostConn.open) { try { hostConn.send(msg); } catch (e) {} }
    if (Net.mode === 'local') bcPost(msg);
  };

  Net.inviteLink = function () {
    const base = location.origin + location.pathname;
    return base + '?room=' + Net.room;
  };
})();
