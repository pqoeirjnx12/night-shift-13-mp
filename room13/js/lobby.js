/* =========================================================================
   야간 당직 : 13번 문  —  lobby.js
   비공개 잠금 화면 : 방 만들기(호스트) / 방 들어가기(참가) / 혼자 하기
   ========================================================================= */
(function (NS) {
  'use strict';

  const el = (id) => document.getElementById(id);
  const CODES = 'ABCDEFGHJKLMNPQRSTUVWXYZ23456789';

  function randCode(n) {
    let s = '';
    for (let i = 0; i < (n || 4); i++) s += CODES[Math.floor(Math.random() * CODES.length)];
    return s;
  }

  const LB = {
    mode: 'host',
    squad: 4,
    inRoom: false,
    role: 'none',
    bound: false,

    init() {
      if (this.bound) return;
      this.bound = true;
      // 탭
      for (const b of document.querySelectorAll('#lobby .lb-tab')) {
        b.addEventListener('click', () => this.setMode(b.dataset.mode));
      }
      // AI 인원
      for (const b of document.querySelectorAll('#lb-count .cnt')) {
        b.addEventListener('click', () => {
          for (const o of document.querySelectorAll('#lb-count .cnt')) o.classList.remove('on');
          b.classList.add('on');
          this.squad = parseInt(b.dataset.n, 10);
          this.refreshSquad();
        });
      }
      el('lb-name').addEventListener('input', () => this.saveName());
      // 난이도
      for (const b of document.querySelectorAll('#lb-diff .dbtn')) {
        b.addEventListener('click', () => {
          if (NS.Game && NS.Game.setDiff) NS.Game.setDiff(b.dataset.d);
          else {
            for (const o of document.querySelectorAll('#lb-diff .dbtn')) o.classList.remove('on');
            b.classList.add('on');
          }
          const n = el('lb-diff-n');
          if (n) n.textContent = b.dataset.d === 'nightmare' ? '악몽' : '보통';
        });
      }
      el('lb-code').addEventListener('input', () => {
        el('lb-code').value = NS.NET.normCode(el('lb-code').value);
      });
      el('lb-go').addEventListener('click', () => this.go());
      el('lb-start').addEventListener('click', () => this.startHost());
      el('lb-back').addEventListener('click', () => this.leaveRoom());
      el('lb-copy').addEventListener('click', () => this.copyLink());
      el('lb-pass-eye').addEventListener('click', () => {
        const p = el('lb-pass');
        p.type = p.type === 'password' ? 'text' : 'password';
        el('lb-pass-eye').textContent = p.type === 'password' ? '👁' : '🙈';
      });
      window.addEventListener('beforeunload', () => { try { NS.NET.leave(); } catch (e) {} });
      // iOS: 첫 터치에서 오디오를 미리 열어 둔다 (게스트는 시작이 방장 손에 있어서)
      const unlockOnce = () => { try { NS.Audio.unlock(); } catch (e) {} };
      document.addEventListener('pointerdown', function once(e) {
        unlockOnce();
        document.removeEventListener('pointerdown', once, true);
      }, true);

      // URL ?room=CODE 이면 참가 탭으로
      const q = new URLSearchParams(location.search);
      const code = NS.NET.normCode(q.get('room') || '');
      if (code) { this.setMode('join'); el('lb-code').value = code; }

      // 저장된 닉네임
      try {
        const n = localStorage.getItem('r13.name');
        if (n) el('lb-name').value = n;
      } catch (e) {}
      // 초대 링크(?room=)로 들어왔으면 그 코드를 그대로 두고, 아니면 무작위 코드를 채운다
      if (code) el('lb-code').value = code;
      else el('lb-code').value = randCode(4);
      this.refreshSquad();
      this.setMode(code ? 'join' : 'host');

      NS.NET.onMessage = (msg, fromId, name) => {
        if (msg && msg.t === 'start' && this.role === 'guest') {
          this.hide();
        }
        if (msg && msg.t === 'welcome' && this.role === 'guest') {
          this.showRoom('guest', msg.players || []);
        }
        if (msg && msg.t === 'roster') this.renderRoster(msg.players || msg.list || []);
        NS.MP.onMessage(msg, fromId, name);
      };
      NS.NET.onRoster = (list) => this.renderRoster(list);
      NS.NET.onStatus = (text, kind) => this.status(text, kind);
      NS.NET.onHostGone = () => {
        NS.Game.netHostLeft();
      };
    },

    saveName() {
      try { localStorage.setItem('r13.name', el('lb-name').value.slice(0, 10)); } catch (e) {}
    },

    name() {
      const v = (el('lb-name').value || '').trim();
      return v ? v.slice(0, 10) : (this.mode === 'host' ? '방장' : '친구');
    },

    setMode(m) {
      if (this.inRoom) return;
      this.mode = m;
      for (const b of document.querySelectorAll('#lobby .lb-tab')) b.classList.toggle('on', b.dataset.mode === m);
      document.body.classList.toggle('lb-solo', m === 'solo');
      el('lb-room-row').style.display = m === 'solo' ? 'none' : '';
      el('lb-squad-row').style.display = m === 'join' ? 'none' : '';   // 방장도 AI 인원을 정한다
      const dRow = el('lb-diff-row');
      if (dRow) dRow.style.display = m === 'join' ? 'none' : '';
      el('lb-go').textContent = m === 'host' ? '방 만들기' : (m === 'join' ? '방 들어가기' : '혼자 시작하기');
      el('lb-tip').textContent = m === 'host'
        ? '방 코드와 비밀번호를 정하면 그 조합으로만 들어올 수 있는 방이 열려.'
        : (m === 'join'
          ? '방장에게 받은 방 코드와 비밀번호를 넣어줘. 비밀번호가 다르면 들어갈 수 없어.'
          : '친구 없이 AI 동료와 바로 시작해. 네트워크는 쓰지 않아.');
      this.err('');
    },

    refreshSquad() {
      const label = this.squad === 0 ? '혼자' : this.squad + '명';
      el('lb-count-n').textContent = label;
      el('lb-squad-hint').textContent = this.squad === 0
        ? 'AI 없이 혼자'
        : 'AI 동료 ' + this.squad + '명 (친구 자리는 따로)';
    },

    err(msg, kind) {
      const e = el('lb-err');
      e.textContent = msg || '';
      e.className = 'lb-err' + (msg ? ' show ' + (kind || 'err') : '');
    },

    status(msg, kind) {
      const t = el('lb-hint');
      if (!t) return;
      t.textContent = msg;
      t.className = 'lb-hint ' + (kind || '');
    },

    busy(on, text) {
      const b = el('lb-go');
      b.disabled = !!on;
      b.classList.toggle('busy', !!on);
      if (on) b.dataset.old = b.textContent;
      b.textContent = on ? (text || '연결 중…') : (b.dataset.old || b.textContent);
    },

    /* ------------------------------------------------------------ 실행 */
    async go() {
      const mode = this.mode;
      try { NS.Audio.unlock(); } catch (e) {}   // 사용자 탭 = 오디오 잠금 해제
      const name = this.name();
      this.saveName();
      if (mode === 'solo') {
        NS.NET.role = 'solo';
        NS.MP.role = 'none';
        NS.Game.G.netRole = 'offline';
        this.hide();
        NS.Game.startGame(this.squad);
        return;
      }
      const code = NS.NET.normCode(el('lb-code').value);
      const pass = el('lb-pass').value || '';
      if (code.length < 4) { this.err('방 코드는 4자리 이상이야. (영문·숫자)'); return; }
      if (pass.length < 4) { this.err('비밀번호는 4자리 이상으로 해줘.'); return; }
      this.err('');
      try {
        if (mode === 'host') {
          this.busy(true, '방 여는 중…');
          await NS.NET.hostRoom({ code: code, pass: pass, name: name });
          this.role = 'host';
          this.busy(false);
          this.showRoom('host', NS.NET.playerList());
        } else {
          this.busy(true, '들어가는 중…');
          await NS.NET.joinRoom({ code: code, pass: pass, name: name });
          this.role = 'guest';
          this.busy(false);
          this.showRoom('guest', []);
        }
      } catch (e) {
        this.busy(false);
        this.err(e && e.message ? e.message : '연결에 실패했어.');
      }
    },

    showRoom(role, players) {
      this.inRoom = true;
      this.role = role;
      el('lb-form').classList.add('hide');
      el('lobby').classList.add('in-room');
      el('lb-room').classList.remove('hide');
      el('lb-room-code').textContent = NS.NET.code;
      el('lb-room-role').textContent = role === 'host' ? '방장' : '참가';
      el('lb-room-pass').textContent = role === 'host' ? el('lb-pass').value : '••••';
      el('lb-start').style.display = role === 'host' ? '' : 'none';
      el('lb-copy').style.display = role === 'host' ? '' : 'none';
      el('lb-wait').style.display = role === 'host' ? 'none' : '';
      el('lb-hint').textContent = role === 'host'
        ? '친구에게 방 코드와 비밀번호를 알려줘.'
        : '방장이 시작하기를 기다리는 중… (소리는 화면을 한 번 탭하면 켜져)';
      el('lb-count-row').style.display = role === 'host' ? '' : 'none';
      this.renderRoster(players && players.length ? players : [{ id: 'host', name: NS.NET.myName, host: true }]);
    },

    renderRoster(list) {
      const box = el('lb-roster');
      if (!box) return;
      const row = box.querySelector('.lb-roster-list') || document.createElement('div');
      const names = [];
      let i = 0;
      box.innerHTML = '';
      const head = document.createElement('div');
      head.className = 'lb-roster-head';
      head.innerHTML = '<span>접속 ' + (list.length) + '명</span><span>최대 ' + NS.NET.MAX_PLAYERS + '명</span>';
      box.appendChild(head);
      const wrap = document.createElement('div');
      wrap.className = 'lb-roster-list';
      for (const p of list) {
        const d = document.createElement('div');
        d.className = 'lb-p';
        d.innerHTML = '<i>' + (p.host ? '★' : (++i)) + '</i><b>' + this.esc(p.name || '친구') + '</b>' +
          (p.host ? '<em>방장</em>' : '');
        wrap.appendChild(d);
      }
      box.appendChild(wrap);
      if (this.role === 'host') this.refreshAiCap(list.length);
    },

    refreshAiCap(players) {
      const cap = Math.max(0, 30 - (players || 1));
      el('lb-ai-cap').textContent = this.squad > cap
        ? 'AI ' + cap + '명으로 줄여서 시작해 (총 30인 한도)'
        : '총 ' + (players + this.squad) + '인으로 시작 (최대 30인)';
      this.aiCap = cap;
    },

    esc(s) {
      return String(s).replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
    },

    startHost() {
      const players = NS.NET.playerList().length;
      const ai = Math.min(this.squad, Math.max(0, 30 - players));
      const seed = (NS.Game && NS.Game.G && NS.Game.G.seed) || 1;
      NS.NET.broadcast({ t: 'start', ai: ai, seed: seed, diff: NS.Game.G.diff });
      NS.MP.begin('host', ai, seed);
      this.hide();
      NS.Game.startGame(ai);
    },

    copyLink() {
      const url = location.origin + location.pathname + '?room=' + NS.NET.code;
      const done = () => { el('lb-copy').textContent = '링크 복사됨'; setTimeout(() => { el('lb-copy').textContent = '링크 복사'; }, 1400); };
      if (navigator.clipboard && navigator.clipboard.writeText) {
        navigator.clipboard.writeText(url).then(done, () => this.fallbackCopy(url, done));
      } else this.fallbackCopy(url, done);
    },
    fallbackCopy(url, done) {
      const t = document.createElement('textarea');
      t.value = url; document.body.appendChild(t); t.select();
      try { document.execCommand('copy'); done(); } catch (e) {}
      document.body.removeChild(t);
    },

    leaveRoom() {
      NS.NET.leave();
      this.inRoom = false;
      this.role = 'none';
      el('lobby').classList.remove('in-room');
      el('lb-room').classList.add('hide');
      el('lb-form').classList.remove('hide');
      el('lb-code').value = randCode(4);
      this.setMode('host');
    },

    hide() {
      el('lobby').classList.add('gone');
      setTimeout(() => { el('lobby').style.display = 'none'; }, 420);
    },

    show() {
      el('lobby').style.display = '';
      el('lobby').classList.remove('gone');
    }
  };

  NS.LB = LB;
})(window.NS);
