/* 왜곡 — 피드백 창 (버그·아이디어 저장 · 스토어 댓글용 복사 · 피클에게 보내기)
   · 저장: localStorage 개별 키(waegok_feedback_items_v1_<id>)에 한 건씩 보관 — 목록 전체를 덮어쓰지 않는다
   · 외부 fetch · 이메일 · 전화번호 수집 없음. 모든 처리는 기기 안에서만. */
(function () {
  const WG = (window.WG = window.WG || {});
  const UI = (WG.UI = WG.UI || {});
  const U = WG.U || {};
  const $ = U.$ || function (s) { return document.querySelector(s); };
  const $$ = U.$$ || function (s, r) { return Array.from((r || document).querySelectorAll(s)); };
  const esc = U.esc || function (s) { return String(s == null ? '' : s); };

  const FB_GAME_VER = 'v2';
  const FB_PREFIX = 'waegok_feedback_items_v1_';
  const FB_TYPES = ['버그', '아이디어', '난이도', '기타'];
  const FB_MAX = 400;

  let fbType = '버그';
  let fbStar = 5;
  let fbToastTimer = null;
  let fbBound = false;

  // ── 저장소: 한 건 = 한 키 ──────────────────────────────
  function fbAll() {
    const out = [];
    try {
      for (let i = 0; i < localStorage.length; i++) {
        const k = localStorage.key(i);
        if (!k || k.indexOf(FB_PREFIX) !== 0) continue;
        let o = null;
        try { o = JSON.parse(localStorage.getItem(k) || 'null'); } catch (e) { o = null; }
        if (!o || typeof o.text !== 'string' || !o.text) continue;
        o._key = k;
        out.push(o);
      }
    } catch (e) {}
    out.sort(function (a, b) { return (b.at || 0) - (a.at || 0); });
    return out;
  }
  function fbSaveItem(o) {
    try {
      localStorage.setItem(FB_PREFIX + o.id, JSON.stringify({
        id: o.id, type: o.type, star: o.star, text: o.text,
        ch: o.ch, chLabel: o.chLabel, ver: o.ver, at: o.at,
      }));
      return true;
    } catch (e) { return false; }
  }
  function fbRemoveItem(key) {
    try { if (key && key.indexOf(FB_PREFIX) === 0) localStorage.removeItem(key); } catch (e) {}
  }

  // ── 지금 위치(장) · 버전 태그 ──────────────────────────
  function fbTag() {
    const G = WG.G || {};
    if (UI.inGame && G && G.ch) {
      const ch = Math.max(1, Math.min(6, G.ch | 0));
      return { ch: ch, label: ch + '장' };
    }
    return { ch: 0, label: '타이틀' };
  }
  function fbLine(o) {
    const st = Math.max(1, Math.min(5, o.star | 0 || 1));
    return '[왜곡 피드백 · ' + (o.ver || FB_GAME_VER) + ' · ' + (o.type || '기타') + ' · ★' + st + '] ' + o.text;
  }

  // ── 피드백 창 안 토스트 (로비·일시정지·엔딩 위에서도 보인다) ──
  function fbToast(text, kind) {
    const el = $('#fb-toast');
    if (!el) return;
    el.textContent = text;
    el.className = 'fb-toast ' + (kind || '');
    el.classList.remove('hidden');
    clearTimeout(fbToastTimer);
    fbToastTimer = setTimeout(function () { el.classList.add('hidden'); }, 3000);
  }

  // ── UI 상태 갱신 ───────────────────────────────────────
  function fbSyncTag() {
    const t = fbTag();
    const el = $('#fb-tag');
    if (el) el.textContent = t.label + ' · ' + FB_GAME_VER;
  }
  function fbSyncCount() {
    const ta = $('#fb-text');
    const el = $('#fb-count');
    if (ta && el) el.textContent = (ta.value || '').length + ' / ' + FB_MAX;
  }
  function fbSyncType() {
    $$('#fb-types .fb-chip').forEach(function (b) {
      const on = b.dataset.type === fbType;
      b.classList.toggle('on', on);
      b.setAttribute('aria-pressed', on ? 'true' : 'false');
    });
  }
  function fbSyncStar() {
    $$('#fb-stars .fb-star').forEach(function (b) {
      const n = +b.dataset.star;
      b.classList.toggle('on', n <= fbStar);
      b.setAttribute('aria-checked', n === fbStar ? 'true' : 'false');
    });
    const v = $('#fb-stars-val');
    if (v) v.textContent = '★' + fbStar;
  }

  function fbTime(at) {
    const d = new Date(at || 0);
    if (isNaN(d.getTime())) return '';
    const p = function (n) { return (n < 10 ? '0' : '') + n; };
    return (d.getMonth() + 1) + '/' + d.getDate() + ' ' + p(d.getHours()) + ':' + p(d.getMinutes());
  }

  function fbRenderList() {
    const box = $('#fb-list');
    if (!box) return;
    const all = fbAll();
    const cnt = $('#fb-list-count');
    if (cnt) cnt.textContent = all.length + '개';
    if (!all.length) {
      box.innerHTML = '<div class="fb-empty">아직 남긴 피드백이 없다. 위에 내용을 적고 <b>저장하기</b>를 누르면 여기에 쌓인다.</div>';
      return;
    }
    box.innerHTML = all.map(function (o) {
      const st = Math.max(1, Math.min(5, o.star | 0 || 1));
      const stars = '★'.repeat(st) + '<span class="dim">' + '☆'.repeat(5 - st) + '</span>';
      return '<div class="fb-item">' +
        '<div class="fb-item-top"><span class="fb-type-tag">' + esc(o.type || '기타') + '</span>' +
        '<span class="fb-item-stars" aria-label="별점 5점 만점에 ' + st + '점">' + stars + '</span></div>' +
        '<div class="fb-item-text">' + esc(o.text) + '</div>' +
        '<div class="fb-item-meta">' + esc(o.chLabel || '타이틀') + ' · ' + esc(o.ver || FB_GAME_VER) + (o.at ? ' · ' + fbTime(o.at) : '') + '</div>' +
        '<button type="button" class="fb-del" data-key="' + esc(o._key) + '" aria-label="이 피드백 삭제" title="삭제">✕</button>' +
        '</div>';
    }).join('');
    $$('.fb-del', box).forEach(function (b) {
      b.addEventListener('click', function () { fbAskDelete(b.dataset.key); });
    });
  }

  // ── 저장하기 ───────────────────────────────────────────
  function fbSave() {
    const ta = $('#fb-text');
    if (!ta) return;
    const text = (ta.value || '').trim();
    if (!text) {
      fbToast('내용을 먼저 적어 줘.', 'warn');
      try { ta.focus(); } catch (e) {}
      return;
    }
    const t = fbTag();
    const now = Date.now();
    const id = now.toString(36) + '_' + Math.random().toString(36).slice(2, 7);
    const o = {
      id: id, type: fbType, star: fbStar, text: text.slice(0, FB_MAX),
      ch: t.ch, chLabel: t.label, ver: FB_GAME_VER, at: now,
    };
    if (!fbSaveItem(o)) { fbToast('저장하지 못했다. 저장 공간을 확인해 줘.', 'warn'); return; }
    ta.value = '';
    fbSyncCount();
    fbRenderList();
    fbToast('저장했다 · 이 기기에 남아 있어 (' + t.label + ' · ' + FB_GAME_VER + ')', 'good');
    try { if (WG.Audio && WG.Audio.play) WG.Audio.play('pickup', 0.4); } catch (e) {}
  }

  // ── 삭제 (페이지 안 확인 모달) ──────────────────────────
  function fbAskDelete(key) {
    const run = function () {
      fbRemoveItem(key);
      fbRenderList();
      fbToast('피드백을 지웠다.', 'note');
    };
    if (UI.confirm) UI.confirm('피드백 삭제', '이 피드백을 목록에서 지울까?', run, '삭제', '취소');
    else run();
  }

  // ── 복사 (클립보드 API + textarea 폴백) ──────────────────
  function fbCopyText(text) {
    // 1) textarea 선택 → execCommand (사용자 탭 안에서 동기 실행이라 웹뷰에서도 잘 먹는다)
    const ta = $('#fb-copy-fallback');
    if (ta) {
      const wasHidden = ta.classList.contains('hidden');
      let ok = false;
      try {
        ta.value = text;
        ta.classList.remove('hidden');
        ta.focus({ preventScroll: true });
        ta.select();
        try { ta.setSelectionRange(0, text.length); } catch (e) {}
        ok = !!(document.execCommand && document.execCommand('copy'));
      } catch (e) { ok = false; }
      if (ok) {
        if (wasHidden) { ta.classList.add('hidden'); try { ta.blur(); } catch (e) {} }
        return 'exec';
      }
      // 실패하면 상자를 그대로 열어 두고 길게 눌러 복사하게 한다
      ta.value = text;
      ta.classList.remove('hidden');
      try { ta.focus({ preventScroll: true }); ta.select(); } catch (e) {}
    }
    // 2) 비동기 클립보드 API
    if (navigator.clipboard && navigator.clipboard.writeText) {
      try {
        navigator.clipboard.writeText(text).then(function () {
          fbToast('복사 완료 — 스토어 댓글에 붙여넣어 줘.', 'good');
        }, function () {
          fbShowFallbackDone(text);
        });
        return 'clipboard';
      } catch (e) {}
    }
    fbShowFallbackDone(text);
    return 'fallback';
  }
  function fbShowFallbackDone(text) {
    const ta = $('#fb-copy-fallback');
    if (ta) {
      ta.value = text;
      ta.classList.remove('hidden');
      try { ta.focus({ preventScroll: true }); ta.select(); } catch (e) {}
    }
    fbToast('자동 복사가 안 돼. 아래 상자에서 길게 눌러 복사해 줘.', 'warn');
  }

  function fbCopyLatest() {
    const ta = $('#fb-text');
    const draft = ta ? (ta.value || '').trim() : '';
    let o = null;
    if (draft) {
      const t = fbTag();
      o = { type: fbType, star: fbStar, text: draft, ch: t.ch, chLabel: t.label, ver: FB_GAME_VER };
    } else {
      const all = fbAll();
      if (all.length) o = all[0];
    }
    if (!o) {
      fbToast('복사할 피드백이 없다. 내용을 적고 저장하기를 눌러 줘.', 'warn');
      if (ta) { try { ta.focus(); } catch (e) {} }
      return;
    }
    const text = fbLine(o);
    const how = fbCopyText(text);
    if (how === 'exec') {
      fbToast('복사 완료 — 스토어 댓글에 붙여넣어 줘.', 'good');
      try { if (WG.Audio && WG.Audio.play) WG.Audio.play('click', 0.5); } catch (e) {}
    }
  }

  // ── 열기 · 닫기 ────────────────────────────────────────
  UI.feedbackOpen = function () {
    const el = $('#feedback');
    return !!(el && !el.classList.contains('hidden'));
  };
  UI.openFeedback = function () {
    const el = $('#feedback');
    if (!el) return;
    const G = WG.G || {};
    // 플레이 중(일시정지 아님)에는 열지 않는다 — 중앙 시야를 가리지 않는다. 엔딩(클리어) 화면에서는 연다.
    if (UI.inGame && !G.paused && G.phase !== 'ending') return;
    fbSyncTag();
    fbSyncType();
    fbSyncStar();
    fbSyncCount();
    fbRenderList();
    const fb = $('#fb-copy-fallback');
    if (fb) fb.classList.add('hidden');
    el.classList.remove('hidden');
    try { if (WG.Audio && WG.Audio.play) WG.Audio.play('click', 0.5); } catch (e) {}
  };
  UI.closeFeedback = function () {
    const el = $('#feedback');
    if (!el) return;
    el.classList.add('hidden');
    const fb = $('#fb-copy-fallback');
    if (fb) fb.classList.add('hidden');
    const t = $('#fb-toast');
    if (t) t.classList.add('hidden');
    clearTimeout(fbToastTimer);
    try { if (WG.Audio && WG.Audio.play) WG.Audio.play('click', 0.45); } catch (e) {}
  };

  // ── 연결 ───────────────────────────────────────────────
  function fbBind() {
    if (fbBound) return;
    fbBound = true;

    const openIds = ['#btn-lobby-feedback', '#btn-lobby-feedback-top', '#btn-feedback-pause', '#btn-feedback-end'];
    openIds.forEach(function (sel) {
      const b = $(sel);
      if (b) b.addEventListener('click', function () { UI.openFeedback(); });
    });

    const close = $('#fb-close');
    if (close) close.addEventListener('click', function () { UI.closeFeedback(); });
    const modal = $('#feedback');
    if (modal) modal.addEventListener('click', function (e) { if (e.target === modal) UI.closeFeedback(); });

    $$('#fb-types .fb-chip').forEach(function (b) {
      b.addEventListener('click', function () {
        const t = b.dataset.type;
        if (FB_TYPES.indexOf(t) < 0) return;
        fbType = t;
        fbSyncType();
        try { if (WG.Audio && WG.Audio.play) WG.Audio.play('click', 0.45); } catch (e) {}
      });
    });

    $$('#fb-stars .fb-star').forEach(function (b) {
      b.addEventListener('click', function () {
        const n = Math.max(1, Math.min(5, +b.dataset.star || 5));
        fbStar = n;
        fbSyncStar();
        try { if (WG.Audio && WG.Audio.play) WG.Audio.play('click', 0.45); } catch (e) {}
      });
    });

    const ta = $('#fb-text');
    if (ta) {
      ta.addEventListener('input', fbSyncCount);
      ta.addEventListener('keydown', function (e) {
        // 한글 조합 중이 아닐 때 Ctrl/Cmd+Enter 로 저장
        if (e.key === 'Enter' && (e.ctrlKey || e.metaKey) && !e.isComposing) {
          e.preventDefault();
          fbSave();
        }
      });
    }

    const save = $('#fb-save');
    if (save) save.addEventListener('click', fbSave);
    const copy = $('#fb-copy');
    if (copy) copy.addEventListener('click', fbCopyLatest);

    fbSyncType();
    fbSyncStar();
    fbSyncCount();
    fbSyncTag();
    fbRenderList();
  }

  if (document.readyState === 'loading') {
    window.addEventListener('DOMContentLoaded', fbBind);
  } else {
    fbBind();
  }
})();
