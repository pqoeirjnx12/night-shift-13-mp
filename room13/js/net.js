/* =========================================================================
   야간 당직 : 13번 문  —  net.js
   비공개 방(코드+비밀번호) · PeerJS(WebRTC DataChannel) 실시간 연결
   방 ID 규칙 :  ns13-{방코드}-{sha256(방코드+비밀번호) 앞 8자리}
   → 비밀번호가 다르면 다른 Peer ID 가 나와서 애초에 방을 찾을 수 없고,
     방장은 핸드셰이크에서 방 키를 다시 확인해 한 번 더 거른다.
   ========================================================================= */
(function (NS) {
  'use strict';

  /* ---------------- SHA-256 (동기 구현, 보안 컨텍스트 불필요) ---------------- */
  const K = [
    0x428a2f98, 0x71374491, 0xb5c0fbcf, 0xe9b5dba5, 0x3956c25b, 0x59f111f1, 0x923f82a4, 0xab1c5ed5,
    0xd807aa98, 0x12835b01, 0x243185be, 0x550c7dc3, 0x72be5d74, 0x80deb1fe, 0x9bdc06a7, 0xc19bf174,
    0xe49b69c1, 0xefbe4786, 0x0fc19dc6, 0x240ca1cc, 0x2de92c6f, 0x4a7484aa, 0x5cb0a9dc, 0x76f988da,
    0x983e5152, 0xa831c66d, 0xb00327c8, 0xbf597fc7, 0xc6e00bf3, 0xd5a79147, 0x06ca6351, 0x14292967,
    0x27b70a85, 0x2e1b2138, 0x4d2c6dfc, 0x53380d13, 0x650a7354, 0x766a0abb, 0x81c2c92e, 0x92722c85,
    0xa2bfe8a1, 0xa81a664b, 0xc24b8b70, 0xc76c51a3, 0xd192e819, 0xd6990624, 0xf40e3585, 0x106aa070,
    0x19a4c116, 0x1e376c08, 0x2748774c, 0x34b0bcb5, 0x391c0cb3, 0x4ed8aa4a, 0x5b9cca4f, 0x682e6ff3,
    0x748f82ee, 0x78a5636f, 0x84c87814, 0x8cc70208, 0x90befffa, 0xa4506ceb, 0xbef9a3f7, 0xc67178f2
  ];
  function sha256hex(str) {
    const utf8 = unescape(encodeURIComponent(str));
    const l = utf8.length;
    const words = [];
    for (let i = 0; i < l; i++) words[i >> 2] = (words[i >> 2] || 0) | (utf8.charCodeAt(i) << (24 - (i % 4) * 8));
    words[l >> 2] = (words[l >> 2] || 0) | (0x80 << (24 - (l % 4) * 8));
    const total = (((l + 9) >> 6) + 1) << 4;
    const bitLen = l * 8;
    for (let i = 0; i < total; i++) words[i] = words[i] || 0;
    words[total - 2] = (bitLen / 4294967296) | 0;
    words[total - 1] = bitLen | 0;

    let H = [0x6a09e667, 0xbb67ae85, 0x3c6ef372, 0xa54ff53a, 0x510e527f, 0x9b05688c, 0x1f83d9ab, 0x5be0cd19];
    const w = new Array(64);
    const rr = (x, n) => (x >>> n) | (x << (32 - n));
    for (let blk = 0; blk < total; blk += 16) {
      for (let i = 0; i < 16; i++) w[i] = words[blk + i] | 0;
      for (let i = 16; i < 64; i++) {
        const s0 = rr(w[i - 15], 7) ^ rr(w[i - 15], 18) ^ (w[i - 15] >>> 3);
        const s1 = rr(w[i - 2], 17) ^ rr(w[i - 2], 19) ^ (w[i - 2] >>> 10);
        w[i] = (w[i - 16] + s0 + w[i - 7] + s1) | 0;
      }
      let a = H[0], b = H[1], c = H[2], d = H[3], e = H[4], f = H[5], g = H[6], h = H[7];
      for (let i = 0; i < 64; i++) {
        const S1 = rr(e, 6) ^ rr(e, 11) ^ rr(e, 25);
        const ch = (e & f) ^ (~e & g);
        const t1 = (h + S1 + ch + K[i] + w[i]) | 0;
        const S0 = rr(a, 2) ^ rr(a, 13) ^ rr(a, 22);
        const mj = (a & b) ^ (a & c) ^ (b & c);
        const t2 = (S0 + mj) | 0;
        h = g; g = f; f = e; e = (d + t1) | 0;
        d = c; c = b; b = a; a = (t1 + t2) | 0;
      }
      H[0] = (H[0] + a) | 0; H[1] = (H[1] + b) | 0; H[2] = (H[2] + c) | 0; H[3] = (H[3] + d) | 0;
      H[4] = (H[4] + e) | 0; H[5] = (H[5] + f) | 0; H[6] = (H[6] + g) | 0; H[7] = (H[7] + h) | 0;
    }
    let out = '';
    for (const x of H) out += ('00000000' + (x >>> 0).toString(16)).slice(-8);
    return out;
  }

  const MAX_PLAYERS = 30;

  function normCode(c) {
    return String(c || '').toUpperCase().replace(/[^A-Z0-9]/g, '').slice(0, 8);
  }
  function roomKey(code, pass) {
    return sha256hex(normCode(code) + String(pass || '')).slice(0, 12);
  }
  function peerIdOf(code, pass) {
    const k = sha256hex(normCode(code) + String(pass || ''));
    return 'r13-' + normCode(code) + '-' + k.slice(0, 8);
  }

  const NET = {
    role: 'none',            // 'none' | 'host' | 'guest' | 'solo'
    peer: null,
    conn: null,              // guest → host
    conns: {},               // host: id → DataConnection
    code: '', pass: '', key: '',
    myName: '',
    peers: {},               // id → { name, hp, stage }
    onMessage: null,         // (msg, fromId, name)
    onRoster: null,          // (list)
    onStatus: null,          // (text, kind)
    onHostGone: null,        // ()
    ready: false,
    MAX_PLAYERS,

    supported() {
      return !!(window.RTCPeerConnection && window.Peer);
    },

    /* ------------------------------ 방 만들기 ------------------------------ */
    hostRoom(opt) {
      return new Promise((resolve, reject) => {
        if (!this.supported()) { reject(new Error('이 브라우저에서는 실시간 연결(WebRTC)을 쓸 수 없어.')); return; }
        this.role = 'host';
        this.code = normCode(opt.code);
        this.pass = String(opt.pass || '');
        this.key = roomKey(this.code, this.pass);
        this.myName = opt.name || '방장';
        const id = peerIdOf(this.code, this.pass);
        const peer = new window.Peer(id, { debug: 1, config: NET.iceConfig() });
        this.peer = peer;
        let settled = false;
        peer.on('open', () => {
          this.ready = true;
          this.peers = {};
          if (!settled) { settled = true; resolve(id); }
        });
        peer.on('error', (e) => {
          const t = e && e.type;
          let msg = '연결 오류: ' + (t || e);
          if (t === 'unavailable-id') msg = '이미 같은 코드·비밀번호로 열린 방이 있어. 코드를 바꿔줘.';
          else if (t === 'network' || t === 'server-error') msg = '중계 서버에 연결하지 못했어. 인터넷을 확인해줘.';
          else if (t === 'browser-incompatible') msg = '이 브라우저에서는 실시간 연결을 쓸 수 없어.';
          if (!settled) { settled = true; reject(new Error(msg)); }
          else if (this.onStatus) this.onStatus(msg, 'err');
        });
        peer.on('disconnected', () => { try { peer.reconnect(); } catch (e) {} });
        peer.on('connection', (conn) => this._acceptHost(conn));
      });
    },

    iceConfig() {
      // 기본은 공용 STUN. 대칭 NAT 끼리도 붙도록 공용 TURN 도 함께 시도한다.
      return {
        iceServers: [
          { urls: ['stun:stun.l.google.com:19302', 'stun:global.stun.twilio.com:3478'] },
          {
            urls: ['turn:openrelay.metered.ca:80', 'turn:openrelay.metered.ca:443',
                   'turn:openrelay.metered.ca:443?transport=tcp'],
            username: 'openrelayproject', credential: 'openrelayproject'
          }
        ]
      };
    },

    _acceptHost(conn) {
      const peerId = conn.peer;
      let approved = false;
      const kill = (why) => {
        try { conn.send({ t: 'deny', why: why || 'rejected' }); } catch (e) {}
        setTimeout(() => { try { conn.close(); } catch (e) {} }, 120);
      };
      conn.on('data', (msg) => {
        if (!msg || typeof msg !== 'object') return;
        if (!approved) {
          if (msg.t !== 'hi') { kill('need-hello'); return; }
          if (msg.h !== this.key) { kill('bad-key'); return; }          // 비밀번호 불일치 → 거부
          if (Object.keys(this.conns).length >= this.MAX_PLAYERS) { kill('full'); return; }
          approved = true;
          this.conns[peerId] = conn;
          const name = String(msg.name || '친구').slice(0, 10);
          this.peers[peerId] = { name: name, hp: 3, stage: 1 };
          try { conn.send({ t: 'welcome', name: this.myName, key: this.key, players: this.playerList(), max: this.MAX_PLAYERS }); } catch (e) {}
          // 이미 게임이 시작된 방이면 새로 들어온 친구도 바로 합류시킨다
          try {
            if (NS.MP && NS.MP.role === 'host' && NS.MP.started && NS.Game && NS.Game.G.mode === 'play') {
              conn.send({ t: 'start', ai: NS.Game.G.squadCount | 0, diff: NS.Game.G.diff });
            }
          } catch (e) {}
          this._roster();
          if (this.onStatus) this.onStatus(name + ' 님이 들어왔어.', 'ok');
          if (this.onMessage) this.onMessage({ t: '_join', name: name, id: peerId }, peerId, name);
          return;
        }
        if (msg.t === 'hi') return;
        if (msg.t === 'st' && this.peers[peerId]) {
          this.peers[peerId].hp = msg.s ? msg.s[6] : 3;
          this.peers[peerId].stage = msg.s ? msg.s[7] : 1;
        }
        if (this.onMessage) this.onMessage(msg, peerId, (this.peers[peerId] || {}).name);
      });
      const bye = () => {
        if (this.conns[peerId]) {
          const nm = (this.peers[peerId] || {}).name || '친구';
          delete this.conns[peerId]; delete this.peers[peerId];
          this._roster();
          if (this.onStatus) this.onStatus(nm + ' 님이 나갔어.', 'warn');
          if (this.onMessage) this.onMessage({ t: '_leave', name: nm, id: peerId }, peerId, nm);
        }
      };
      conn.on('close', bye);
      conn.on('error', bye);
    },

    /* ------------------------------ 방 들어가기 ------------------------------ */
    joinRoom(opt) {
      return new Promise((resolve, reject) => {
        if (!this.supported()) { reject(new Error('이 브라우저에서는 실시간 연결(WebRTC)을 쓸 수 없어.')); return; }
        this.role = 'guest';
        this.code = normCode(opt.code);
        this.pass = String(opt.pass || '');
        this.key = roomKey(this.code, this.pass);
        this.myName = opt.name || '친구';
        const targetId = peerIdOf(this.code, this.pass);
        const peer = new window.Peer(null, { debug: 1, config: NET.iceConfig() });
        this.peer = peer;
        let settled = false;
        const fail = (msg) => { if (!settled) { settled = true; reject(new Error(msg)); } };

        peer.on('open', () => {
          const conn = peer.connect(targetId, { reliable: true, serialization: 'json' });
          this.conn = conn;
          conn.on('open', () => {
            try { conn.send({ t: 'hi', h: this.key, name: this.myName }); } catch (e) {}
          });
          conn.on('data', (msg) => {
            if (!msg || typeof msg !== 'object') return;
            if (!this.ready) {
              if (msg.t === 'welcome') {
                this.ready = true;
                if (!settled) { settled = true; resolve(true); }
                if (this.onMessage) this.onMessage(msg, targetId, msg.name);
                return;
              }
              if (msg.t === 'deny') {
                const why = msg.why === 'bad-key' ? '비밀번호가 맞지 않아.' :
                  msg.why === 'full' ? '방이 가득 찼어.' : '들어갈 수 없어.';
                fail(why);
                try { conn.close(); } catch (e) {}
                return;
              }
              return;
            }
            if (this.onMessage) this.onMessage(msg, targetId, '');
          });
          conn.on('close', () => {
            if (!this.ready) fail('방장과 연결되지 않았어. 코드·비밀번호를 확인해줘.');
            else if (this.onHostGone) this.onHostGone();
          });
          conn.on('error', () => { if (!this.ready) fail('방장과 연결되지 않았어. 코드·비밀번호를 확인해줘.'); });
        });
        peer.on('error', (e) => {
          const t = e && e.type;
          if (t === 'peer-unavailable') fail('그 코드·비밀번호의 방이 없어. 방장이 방을 열었는지 확인해줘.');
          else if (t === 'network' || t === 'server-error') fail('중계 서버에 연결하지 못했어. 인터넷을 확인해줘.');
          else if (t === 'unavailable-id') fail('연결 준비에 실패했어. 다시 시도해줘.');
          else if (!this.ready) fail('연결 오류: ' + (t || e));
        });
        // 응답 없이 시간이 흐르면 안내
        setTimeout(() => { if (!this.ready) fail('방장에게 닿지 않았어. 코드·비밀번호를 확인해줘.'); }, 20000);
      });
    },

    playerList() {
      const list = [{ id: 'host', name: this.myName, host: true }];
      for (const id in this.peers) list.push({ id: id, name: this.peers[id].name, host: false });
      return list;
    },
    _roster() {
      const list = this.playerList();
      if (this.onRoster) this.onRoster(list);
      if (this.role === 'host') this.broadcast({ t: 'roster', players: list });
    },

    /* ------------------------------ 송신 ------------------------------ */
    send(msg, toId) {
      if (this.role === 'guest') {
        if (this.conn && this.conn.open) { try { this.conn.send(msg); } catch (e) {} }
        return;
      }
      if (this.role === 'host') {
        if (toId && this.conns[toId]) { try { this.conns[toId].send(msg); } catch (e) {} return; }
        this.broadcast(msg);
      }
    },
    broadcast(msg) {
      if (this.role !== 'host') return;
      for (const id in this.conns) {
        const c = this.conns[id];
        if (c && c.open) { try { c.send(msg); } catch (e) {} }
      }
    },

    leave() {
      try { if (this.conn) this.conn.close(); } catch (e) {}
      for (const id in this.conns) { try { this.conns[id].close(); } catch (e) {} }
      try { if (this.peer) this.peer.destroy(); } catch (e) {}
      this.peer = null; this.conn = null; this.conns = {}; this.peers = {};
      this.ready = false; this.role = 'none';
    }
  };

  NS.NET = NET;
  NS.NET.sha256hex = sha256hex;
  NS.NET.peerIdOf = peerIdOf;
  NS.NET.roomKey = roomKey;
  NS.NET.normCode = normCode;
})(window.NS);
