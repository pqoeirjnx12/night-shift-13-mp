/* 플레이타임 : 블루 핸드 — 멀티플레이 (PeerJS P2P, 최대 30인) */
(function () {
  const PT = (window.PT = window.PT || {});
  const U = PT.U;
  const Net = (PT.Net = {});
  Net.isHost = true;
  Net.connected = false;
  Net.players = {};
  Net.room = '';

  let peer = null, conns = [], myId = '', hostConn = null;
  let sendAcc = 0, mode = 'solo';

  function code2digits(code) {
    let h = 0;
    for (let i = 0; i < code.length; i++) h = (h * 31 + code.charCodeAt(i)) >>> 0;
    return 'p' + h.toString(36);
  }

  Net.start = function (cfg) {
    Net.stop();
    mode = (cfg && cfg.mode) || 'solo';
    if (mode === 'solo') { Net.isHost = true; return; }
    if (!window.Peer) { Net.status('멀티플레이 라이브러리를 불러오지 못했습니다.'); return; }
    const room = (cfg.room || '').toUpperCase();
    Net.room = room;
    Net.isHost = mode !== 'join';
    const ns = 'poppyplaytime-c1-';
    try {
      if (Net.isHost) {
        myId = ns + code2digits(room) + '-host';
        peer = new Peer(myId, { debug: 0 });
      } else {
        myId = ns + code2digits(room) + '-g' + Math.random().toString(36).slice(2, 7);
        peer = new Peer(myId, { debug: 0 });
      }
    } catch (e) { Net.status('멀티플레이를 시작할 수 없습니다.'); return; }

    peer.on('open', () => {
      Net.status(Net.isHost ? '방 ' + room + ' 개설 — 친구를 초대하세요' : '방 ' + room + ' 접속 중…');
      if (!Net.isHost) {
        hostConn = peer.connect(ns + code2digits(room) + '-host', { reliable: true });
        hostConn.on('open', () => {
          Net.connected = true;
          Net.status('방 ' + room + ' 접속됨');
          send({ type: 'hello', name: '게스트' });
        });
        hostConn.on('data', onData);
        hostConn.on('close', () => { Net.connected = false; Net.status('호스트와 연결이 끊겼습니다.'); });
        hostConn.on('error', () => Net.status('접속 실패 — 코드를 확인하세요.'));
      }
    });
    peer.on('connection', (c) => {
      if (!Net.isHost) return;
      conns.push(c);
      c.on('open', () => {
        Net.connected = true;
        Net.status('친구 ' + conns.length + '명 접속');
        c.send({ type: 'welcome', host: true });
        Net.pushState();
      });
      c.on('data', onData);
      c.on('close', () => {
        conns = conns.filter((x) => x !== c);
        Net.status(conns.length ? '친구 ' + conns.length + '명 접속' : '혼자 플레이 중');
      });
    });
    peer.on('error', (e) => {
      const t = (e && e.type) || '';
      if (t === 'peer-unavailable') Net.status('방을 찾을 수 없습니다. 코드를 확인하세요.');
      else if (t === 'unavailable-id') Net.status('같은 코드의 방이 이미 있습니다. 다시 시도하세요.');
      else Net.status('네트워크 오류: ' + t);
    });
  };

  Net.status = function (text) {
    const el = document.getElementById('room-note');
    if (el) el.textContent = text;
  };

  Net.stop = function () {
    try { if (peer) peer.destroy(); } catch (e) {}
    peer = null; conns = []; hostConn = null;
    Net.connected = false; Net.players = {};
  };

  function send(obj) {
    if (Net.isHost) conns.forEach((c) => { try { if (c.open) c.send(obj); } catch (e) {} });
    else if (hostConn && hostConn.open) { try { hostConn.send(obj); } catch (e) {} }
  }
  Net.broadcast = send;

  function onData(data) {
    if (!data || !data.type) return;
    const G = PT.G;
    if (data.type === 'pos') {
      Net.players[data.id] = Net.players[data.id] || { remote: true, color: '#6a9aff', name: '친구' };
      const p = Net.players[data.id];
      p.x = data.x; p.z = data.z; p.yaw = data.yaw; p.y = data.y || 0; p.state = data.state || 'follow';
      if (Net.isHost) { data.id = data.id; send(data); }
    } else if (data.type === 'state') {
      if (!Net.isHost && PT.Game.applyNetState) PT.Game.applyNetState(data.state);
    } else if (data.type === 'act') {
      if (Net.isHost && PT.Game.applyNetAct) PT.Game.applyNetAct(data);
      send(data);
    } else if (data.type === 'chat') {
      if (PT.UI) PT.UI.allyChat(data.name || '친구', data.text);
      if (Net.isHost) send(data);
    } else if (data.type === 'hello') {
      if (PT.UI) PT.UI.allyChat('시스템', '친구가 방에 들어왔습니다.');
      Net.pushState();
    }
  }

  Net.pushState = function () {
    if (!Net.isHost) return;
    const G = PT.G;
    if (!G || !G.running) return;
    send({ type: 'state', state: {
      step: G.step, doors: PT.World.doors.map((d) => ({ id: d.id, open: d.open })),
      hasBlue: G.hasBlue, hasRed: G.hasRed, powered: G.powered, powerOut: G.powerOut, statueGone: G.statueGone,
      yellowKey: G.yellowKey, panelFill: G.panelFill, redHandReady: G.redHandReady, convCircuit: G.convCircuit,
      mafPower: G.mafPower, toyMade: G.toyMade, levers: G.levers, crateState: G.crateState,
      tapesWatched: G.tapesWatched, codeSolved: G.codeSolved, chase: G.chase.active, caseOpen: G.caseOpen,
    } });
  };

  Net.chat = function (text) {
    send({ type: 'chat', name: '나', text: text });
  };

  Net.onStart = function () {
    Net.pushState();
  };

  Net.setPaused = function () {};

  Net.tick = function (dt) {
    if (mode === 'solo') return;
    sendAcc += dt;
    if (sendAcc < 0.14) return;
    sendAcc = 0;
    const G = PT.G;
    if (!G || !G.running || !G.player) return;
    send({ type: 'pos', id: myId, x: G.player.x, z: G.player.z, yaw: G.player.yaw, y: G.player.py || 0, state: 'follow' });
    // 원격 플레이어를 동료 슬롯에 반영
    const remotes = Object.keys(Net.players).map((k) => Object.assign({ id: k, name: '친구' }, Net.players[k]));
    G.remotes = remotes;
  };

  Net.makeInviteLink = function () {
    return location.origin + location.pathname + '?room=' + (Net.room || '');
  };
})();
