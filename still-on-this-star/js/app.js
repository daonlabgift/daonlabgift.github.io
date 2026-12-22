/* ==========================================================================
   저도 이별했어요 · 아직 이 별에,  (정적 웹버전 · 서버리스)
   - 모든 기록은 localStorage(이 기기)에만 저장됩니다. 외부 전송 없음.
   - 오디오: audio/ 7곡 (잠드는 음악 4곡 + 목소리 편지 3종)
   ========================================================================== */
(function () {
  'use strict';

  var D = window.FAREWELL_DATA;
  var $ = function (id) { return document.getElementById(id); };
  var STORE_KEY = 'farewell_web_v1';
  var OFFICIAL_URL = 'https://daonlabgift.github.io/still-on-this-star/';
  var HOLD_TOTAL = 180; // 3분
  var HOLD_CIRC = 2 * Math.PI * 52; // hold-ring r=52

  // ---------- 작은 도구 ----------
  function pad2(n) { return n < 10 ? '0' + n : '' + n; }
  function clamp(n, lo, hi) { return Math.max(lo, Math.min(hi, n)); }
  function round1(n) { return Math.round(n * 10) / 10; }
  function todayStr() { var d = new Date(); return d.getFullYear() + '-' + pad2(d.getMonth() + 1) + '-' + pad2(d.getDate()); }
  function parseYMD(s) {
    var p = String(s || '').split('-');
    if (p.length !== 3) return NaN;
    var y = parseInt(p[0], 10), m = parseInt(p[1], 10), d = parseInt(p[2], 10);
    if (!y || !m || !d) return NaN;
    return Date.UTC(y, m - 1, d);
  }
  function dateMinusDays(days) {
    var d = new Date(); d.setHours(12, 0, 0, 0); d.setDate(d.getDate() - days);
    return d.getFullYear() + '-' + pad2(d.getMonth() + 1) + '-' + pad2(d.getDate());
  }
  function daysSince(dateStr) {
    var a = parseYMD(dateStr), b = parseYMD(todayStr());
    if (isNaN(a) || isNaN(b)) return 0;
    return Math.max(0, Math.round((b - a) / 86400000));
  }
  function computeDDay() { if (!S.onboarded || !S.breakupDate) return 1; return daysSince(S.breakupDate) + 1; }
  function dLabel(n) { n = Number(n) || 1; return n < 0 ? 'D' + n : 'D+' + Math.max(1, n); }
  function dayOfYear(d) {
    var start = Date.UTC(d.getFullYear(), 0, 1);
    var cur = Date.UTC(d.getFullYear(), d.getMonth(), d.getDate());
    return Math.floor((cur - start) / 86400000) + 1;
  }
  function fmtDateDot(s) {
    var p = String(s || '').split('-');
    return p.length === 3 ? p[0] + '.' + p[1] + '.' + p[2] : (s || '');
  }
  function fmtDateTime(iso) {
    var d = new Date(iso);
    if (isNaN(d.getTime())) return '';
    return pad2(d.getMonth() + 1) + '.' + pad2(d.getDate()) + ' ' + pad2(d.getHours()) + ':' + pad2(d.getMinutes());
  }
  function fmtClock(sec) {
    sec = Math.max(0, Math.ceil(sec));
    return pad2(Math.floor(sec / 60)) + ':' + pad2(sec % 60);
  }
  function shareUrl() {
    if (location.protocol === 'http:' || location.protocol === 'https:') {
      return location.origin + location.pathname + '#test';
    }
    return OFFICIAL_URL + '#test';
  }

  var TOAST_TIMER = null;
  function toast(msg) {
    var t = $('toast');
    if (!t) return;
    t.textContent = msg;
    t.classList.add('show');
    clearTimeout(TOAST_TIMER);
    TOAST_TIMER = setTimeout(function () { t.classList.remove('show'); }, 3000);
  }

  function writeClipboard(text) {
    return new Promise(function (resolve, reject) {
      if (navigator.clipboard && navigator.clipboard.writeText) {
        navigator.clipboard.writeText(text).then(resolve, function () {
          if (fallbackCopy(text)) resolve(); else reject(new Error('copy_failed'));
        });
      } else if (fallbackCopy(text)) resolve();
      else reject(new Error('copy_failed'));
    });
  }
  function fallbackCopy(text) {
    try {
      var ta = document.createElement('textarea');
      ta.value = text;
      ta.setAttribute('readonly', '');
      ta.style.position = 'fixed'; ta.style.top = '0'; ta.style.left = '0'; ta.style.opacity = '0';
      document.body.appendChild(ta);
      ta.focus(); ta.select();
      var ok = document.execCommand('copy');
      document.body.removeChild(ta);
      return ok;
    } catch (e) { return false; }
  }

  // ---------- 상태 ----------
  function defaultState() {
    return {
      v: 1,
      welcomed: false,
      onboarded: false,
      kind: 'love',
      breakupDate: '',
      quoteDate: '',
      quoteOffset: 0,
      poemIdx: -1,
      vault: [],
      vaultSavedCount: 0,
      mantra: '',
      breathDoneCount: 0,
      routinesDone: [],
      tonightKey: '',
      tonightDate: '',
      cheerViews: 0,
      typeResult: null,
      gradDate: '',
      bgmTrack: 0,
      bgmOff: false,
      voiceIdx: 0,
      sleepMin: 10,
      sleepMode: 'music',
      // ---- 라운지 (모두 이 기기 localStorage에만 저장) ----
      loungePosts: [],
      loungeReacts: {},
      loungeComments: {},
      loungeThanks: {},
      loungeThanksCounts: {},
      loungeCat: 'all',
      loungeNickPrefix: ''
    };
  }
  var S = defaultState();
  function loadState() {
    try {
      var raw = localStorage.getItem(STORE_KEY);
      if (!raw) return;
      var obj = JSON.parse(raw);
      if (!obj || typeof obj !== 'object') return;
      var base = defaultState();
      for (var k in base) {
        if (Object.prototype.hasOwnProperty.call(base, k) && Object.prototype.hasOwnProperty.call(obj, k)) {
          base[k] = obj[k];
        }
      }
      if (!Array.isArray(base.vault)) base.vault = [];
      if (!Array.isArray(base.routinesDone)) base.routinesDone = [];
      if (!Array.isArray(base.loungePosts)) base.loungePosts = [];
      if (!base.loungeReacts || typeof base.loungeReacts !== 'object') base.loungeReacts = {};
      if (!base.loungeComments || typeof base.loungeComments !== 'object') base.loungeComments = {};
      if (!base.loungeThanks || typeof base.loungeThanks !== 'object') base.loungeThanks = {};
      if (!base.loungeThanksCounts || typeof base.loungeThanksCounts !== 'object') base.loungeThanksCounts = {};
      if (['all', 'love', 'family', 'pet', 'other'].indexOf(base.loungeCat) < 0) base.loungeCat = 'all';
      S = base;
    } catch (e) { /* 저장소를 쓸 수 없으면 기본값으로 동작 */ }
  }
  function save() {
    try { localStorage.setItem(STORE_KEY, JSON.stringify(S)); } catch (e) {}
  }

  // ---------- 구간 · 온도 ----------
  function recoveryStage(d) {
    d = Number(d) || 1;
    if (d <= 7) return 'early';
    if (d <= 30) return 'mid';
    return 'healing';
  }
  var STAGE_LABEL = { early: '초기 · D+1~7', mid: '중기 · D+8~30', healing: '회복기 · D+31+' };
  var STAGE_SHORT = { early: '초기', mid: '중기', healing: '회복기' };

  function computeWarmth() {
    var d = computeDDay();
    var rawDays = S.onboarded ? daysSince(S.breakupDate) : 0;
    var dBonus = Math.min(50, Math.max(0, rawDays)) / 10; // 0.1℃/일, 최대 +5.0
    var routineCnt = S.routinesDone.length;
    var unsentCnt = Number(S.vaultSavedCount) || 0;
    var breathCnt = Number(S.breathDoneCount) || 0;
    var cheerCnt = Math.min(6, Number(S.cheerViews) || 0);
    var testBonus = S.typeResult ? 1 : 0;
    var routineT = routineCnt * 1.0;
    var unsentT = unsentCnt * 1.5;
    var breathT = breathCnt * 1.0;
    var cheerT = cheerCnt * 0.5;
    var loungeCnt = loungeWarmthCount();
    var loungeT = round1(Math.min(3.0, loungeCnt * 0.3)); // 라운지 반응·선배 편지 감사 — 소폭(+0.3씩, 최대 +3.0)
    var raw = 10 + dBonus + routineT + unsentT + breathT + cheerT + testBonus + loungeT;
    var temp = round1(Math.min(36.5, raw));
    var stage;
    if (temp >= 36.5) stage = { id: 'full', label: '36.5℃ 건강한 나', message: '드디어 36.5℃! 당신만의 속도로 여기까지 오셨어요.' };
    else if (temp >= 30) stage = { id: 'near', label: '36.5℃가 눈앞', message: '거의 다 왔어요. 오늘 작은 하나면 36.5℃에 닿아요.' };
    else if (temp >= 23) stage = { id: 'cozy', label: '포근한 일상', message: '마음에 여유가 생기고 있어요. 이 속도 그대로 가요.' };
    else if (temp >= 15) stage = { id: 'warm', label: '미지근한 온기', message: '천천히 온기가 돌고 있어요. 오늘 하루도 충분해요.' };
    else stage = { id: 'cold', label: '차가운 새벽', message: '방이 아직 차가워요. 작은 루틴 하나면 온기가 올라요.' };
    return {
      temp: temp,
      max: 36.5,
      pct: clamp(temp / 36.5 * 100, 0, 100),
      stage: stage,
      dDay: d,
      breakdown: [
        { label: '시작 온도', value: 10.0, zero: false },
        { label: 'D+ 보너스', value: round1(dBonus), zero: dBonus <= 0 },
        { label: '극복 루틴 ' + routineCnt + '개', value: round1(routineT), zero: routineCnt === 0 },
        { label: '전송막기 ' + unsentCnt + '회', value: round1(unsentT), zero: unsentCnt === 0 },
        { label: '3분 호흡 ' + breathCnt + '회', value: round1(breathT), zero: breathCnt === 0 },
        { label: '응원 한 줄 ' + cheerCnt + '회', value: round1(cheerT), zero: cheerCnt === 0 },
        { label: '라운지 온기 ' + loungeCnt + '회', value: loungeT, zero: loungeCnt === 0 },
        { label: '타입 테스트', value: testBonus, zero: !testBonus }
      ]
    };
  }

  // ==========================================================================
  // 탭 1 · 오늘
  // ==========================================================================
  function quotePool(kind) {
    var spec = D.quotesByKind[kind] || D.quotesByKind.other;
    var pool = [], si = 0;
    for (var i = 0; i < D.quotesCommon.length; i++) {
      pool.push(D.quotesCommon[i]);
      if ((i + 1) % 4 === 0 && si < spec.length) { pool.push(spec[si]); si++; }
    }
    while (si < spec.length) { pool.push(spec[si]); si++; }
    return pool;
  }
  function currentQuote() {
    var pool = quotePool(S.kind);
    var base = dayOfYear(new Date()) % pool.length;
    var idx = ((base + (S.quoteOffset || 0)) % pool.length + pool.length) % pool.length;
    return pool[idx];
  }
  function renderToday() {
    var today = todayStr();
    if (S.quoteDate !== today) { S.quoteDate = today; S.quoteOffset = 0; save(); }
    if (S.poemIdx < 0) { S.poemIdx = dayOfYear(new Date()) % D.poems.length; save(); }
    var d = computeDDay();
    var stage = recoveryStage(d);
    var kindLabel = D.kinds[S.kind] || '기타';
    var greet;
    if (!S.onboarded) greet = '오늘도 이 방에 불을 켜 두었어요.';
    else if (d <= 1) greet = '오늘이 그날이에요. 그냥 숨 쉬어도 괜찮아요.';
    else if (stage === 'early') greet = '새벽이 길어도, 오늘도 이 방에 불을 켜 두었어요.';
    else if (stage === 'mid') greet = '조금씩, 정말 조금씩 가벼워지고 있어요.';
    else greet = '어느덧 여기까지 왔어요. 오늘의 당신도 충분히 잘하고 있어요.';
    $('today-greeting').textContent = greet;
    $('today-sub').textContent = kindLabel + ' 이별 · ' + dLabel(d) + ' — 오늘의 응원 한 줄과 시 한 편을 준비해 두었어요.';
    $('quote-date').textContent = fmtDateDot(today);
    $('quote-text').textContent = currentQuote();
    $('quote-kind').textContent = kindLabel + ' 맞춤 응원';
    var poem = D.poems[S.poemIdx % D.poems.length];
    $('poem-quick-sub').textContent = '오늘의 시 · ' + poem.title;
    $('head-dchip').textContent = dLabel(d);
  }
  function nextQuote() {
    var el = $('quote-text');
    el.classList.add('is-swap');
    S.quoteOffset = (S.quoteOffset || 0) + 1;
    S.cheerViews = Math.min(6, (S.cheerViews || 0) + 1);
    save();
    setTimeout(function () {
      el.textContent = currentQuote();
      el.classList.remove('is-swap');
    }, 180);
    renderWarmth();
  }

  // ---- 오늘의 시 ----
  function renderPoem() {
    var idx = ((S.poemIdx % D.poems.length) + D.poems.length) % D.poems.length;
    var p = D.poems[idx];
    $('poem-no').textContent = (idx + 1) + ' / ' + D.poems.length;
    $('poem-title').textContent = p.title;
    $('poem-body').textContent = p.text;
    $('poem-theme').textContent = '주제 · ' + p.theme;
    $('poem-quick-sub').textContent = '오늘의 시 · ' + p.title;
  }
  function nextPoem() {
    S.poemIdx = (S.poemIdx + 1) % D.poems.length;
    save();
    renderPoem();
  }

  // ==========================================================================
  // 탭 2 · 전송막기 (3분 호흡 타이머 · 보관함 · 어제의 다짐)
  // ==========================================================================
  var H = { phase: 'idle', endAt: 0, remainMs: HOLD_TOTAL * 1000, int: null };
  var HOLD_IDLE_GUIDE = '보내고 싶은 마음이 올라올 때, 3분(180초)만 숨을 고르며 기다려 보세요. 파도처럼 들이마시고, 천천히 내쉬어요.';
  var HOLD_DONE_GUIDE = '3분을 조용히 건너왔어요. 정말 잘했어요 — 마음이 한 뼘 가벼워졌어요.';
  var HOLD_PAUSED_GUIDE = '숨을 고르던 시간을 잠깐 멈췄어요. 준비되면 다시 이어가요.';

  function holdBreathPhase(elapsedMs) {
    var t = (elapsedMs / 1000) % 19;
    if (t < 4) return '들이마시기 · ' + Math.ceil(4 - t);
    if (t < 11) return '멈추기 · ' + Math.ceil(11 - t);
    return '천천히 내쉬기 · ' + Math.ceil(19 - t);
  }
  function updateHoldRing(remainMs) {
    var fill = $('hold-ring-fill');
    if (!fill) return;
    var frac = clamp(remainMs / (HOLD_TOTAL * 1000), 0, 1);
    fill.style.strokeDasharray = String(HOLD_CIRC);
    fill.style.strokeDashoffset = String(HOLD_CIRC * (1 - frac));
  }
  function renderHoldUI() {
    var panel = $('hold-panel');
    var state = $('hold-state');
    var time = $('hold-time');
    var phaseEl = $('hold-phase');
    var guide = $('hold-guide');
    var toggle = $('hold-toggle');
    var resetBtn = $('hold-reset');
    panel.classList.remove('is-counting', 'is-done');
    if (H.phase === 'counting') {
      var remain = Math.max(0, H.endAt - Date.now());
      panel.classList.add('is-counting');
      state.textContent = '숨을 세는 중';
      time.textContent = fmtClock(remain / 1000);
      phaseEl.textContent = holdBreathPhase(HOLD_TOTAL * 1000 - remain);
      guide.textContent = HOLD_IDLE_GUIDE;
      toggle.textContent = '잠깐 멈추기';
      resetBtn.hidden = true;
      updateHoldRing(remain);
    } else if (H.phase === 'paused') {
      var rem2 = Math.max(0, H.remainMs);
      state.textContent = '잠깐 멈춤';
      time.textContent = fmtClock(rem2 / 1000);
      phaseEl.textContent = '숨 고르기 일시정지';
      guide.textContent = HOLD_PAUSED_GUIDE;
      toggle.textContent = '계속하기';
      resetBtn.hidden = false;
      updateHoldRing(rem2);
    } else if (H.phase === 'done') {
      panel.classList.add('is-done');
      state.textContent = '3분 완주';
      time.textContent = '00:00';
      phaseEl.textContent = '다 마쳤어요';
      guide.textContent = HOLD_DONE_GUIDE;
      toggle.textContent = '한 번 더 하기';
      resetBtn.hidden = true;
      updateHoldRing(0);
    } else {
      state.textContent = '숨을 세며 잠깐 멈춰요';
      time.textContent = fmtClock(HOLD_TOTAL);
      phaseEl.textContent = '준비됐어요';
      guide.textContent = HOLD_IDLE_GUIDE;
      toggle.textContent = '3분 호흡 시작';
      resetBtn.hidden = true;
      updateHoldRing(HOLD_TOTAL * 1000);
    }
  }
  function startHold() {
    if (H.int) { clearInterval(H.int); H.int = null; }
    if (H.phase === 'idle' || H.phase === 'done') H.remainMs = HOLD_TOTAL * 1000;
    H.endAt = Date.now() + H.remainMs;
    H.phase = 'counting';
    H.int = setInterval(holdTick, 200);
    renderHoldUI();
  }
  function holdTick() {
    if (H.phase !== 'counting') return;
    var remain = H.endAt - Date.now();
    if (remain <= 0) { finishHold(); return; }
    renderHoldUI();
  }
  function pauseHold() {
    if (H.phase !== 'counting') return;
    H.remainMs = Math.max(0, H.endAt - Date.now());
    if (H.int) { clearInterval(H.int); H.int = null; }
    H.phase = 'paused';
    renderHoldUI();
  }
  function finishHold() {
    if (H.int) { clearInterval(H.int); H.int = null; }
    H.phase = 'done';
    H.remainMs = 0;
    S.breathDoneCount = (Number(S.breathDoneCount) || 0) + 1;
    save();
    renderHoldUI();
    renderWarmth();
    toast('3분 호흡 완주! 마음이 한 뼘 가벼워졌어요.');
  }
  function resetHold() {
    if (H.int) { clearInterval(H.int); H.int = null; }
    H.phase = 'idle';
    H.remainMs = HOLD_TOTAL * 1000;
    renderHoldUI();
  }
  function toggleHold() {
    if (H.phase === 'counting') pauseHold();
    else if (H.phase === 'paused') startHold();
    else startHold();
  }

  function updateUnsentCount() {
    var ta = $('unsent-body');
    $('unsent-count').textContent = (ta.value ? ta.value.length : 0) + ' / 1000';
  }
  function renderVault() {
    var list = $('vault-list');
    list.innerHTML = '';
    $('vault-count').textContent = String(S.vault.length);
    if (!S.vault.length) {
      var empty = document.createElement('li');
      empty.className = 'vault-empty';
      empty.textContent = '아직 가둬 둔 말이 없어요. 보내고 싶은 말이 올라오면 여기에 잠시 맡겨 두세요.';
      list.appendChild(empty);
      return;
    }
    for (var i = 0; i < S.vault.length; i++) {
      var item = S.vault[i];
      var li = document.createElement('li');
      li.className = 'vault-item';
      var body = document.createElement('p');
      body.className = 'vault-body';
      body.textContent = item.text;
      var meta = document.createElement('div');
      meta.className = 'vault-meta';
      var when = document.createElement('span');
      when.textContent = fmtDateTime(item.at) + ' 저장';
      var del = document.createElement('button');
      del.type = 'button';
      del.className = 'vault-del';
      del.setAttribute('data-id', item.id);
      del.textContent = '지우기';
      meta.appendChild(when);
      meta.appendChild(del);
      li.appendChild(body);
      li.appendChild(meta);
      list.appendChild(li);
    }
  }
  function deleteVaultItem(id) {
    var next = [];
    for (var i = 0; i < S.vault.length; i++) if (S.vault[i].id !== id) next.push(S.vault[i]);
    S.vault = next;
    save();
    renderVault();
    toast('보관함에서 지웠어요.');
  }
  function renderMantra() {
    var text = (S.mantra || '').trim() || D.defaultMantra;
    $('hold-mantra-text').textContent = '「' + text + '」';
    var inp = $('mantra-input');
    if (document.activeElement !== inp) inp.value = S.mantra || '';
  }

  // ==========================================================================
  // 탭 3 · 타입 테스트
  // ==========================================================================
  var TYPE_ORDER = ['dawn', 'spicy', 'warm', 'steady'];
  var TEST_TYPES = {
    dawn: {
      name: '조용한 새벽 사색형', short: '새벽', emoji: '🌙',
      accent: '#C9BEF0', line: 'rgba(183, 169, 232, .45)', glow: 'rgba(183, 169, 232, .2)',
      one: '혼자만의 고요한 밤에 마음을 천천히 정리하며 회복해요.',
      desc: '감정을 깊이 느끼고 곱씹는 타입이에요. 시끌벅적한 위로보다는 조용한 음악 한 곡과 짧은 글 한 줄이 큰 힘이 돼요. 밤의 고요를 두려워하지 말고, 당신만의 속도로 마음을 적어 내려가 보세요.',
      traits: ['혼자 있는 시간에 마음을 정리해요', '음악·글·시에서 위로를 받아요', '겉으로는 조용해도 안으로는 누구보다 깊게 생각해요'],
      routines: ['잠들기 전 오늘의 마음을 일기로 세 줄 적어 보기', '불 끄고 「새벽 피아노」 한 곡 가만히 듣기', '잠 안 오는 밤, 오늘의 시 한 편 읽고 4-7-8 호흡하기'],
      shareLine: '혼자만의 고요한 밤에 마음을 천천히 정리하며 회복하는 타입'
    },
    spicy: {
      name: '엽떡 사이다 돌진형', short: '사이다', emoji: '🔥',
      accent: '#F3A28F', line: 'rgba(235, 161, 145, .45)', glow: 'rgba(235, 161, 145, .2)',
      one: '매운 떡볶이처럼 화끈하게, 웃고 떠들며 털어내고 앞으로 나아가요.',
      desc: '답답한 마음은 참지 못하고 시원하게 털어내야 직성이 풀리는 타입이에요. 친구와 수다, 웃긴 영상, 매콤한 야식이 최고의 처방이에요. \'사이다\' 같은 한마디가 당신을 다시 일으켜 세워요.',
      traits: ['마음에 안 풀리면 속 시원하게 말해야 해요', '웃고 떠드는 순간 마음이 금방 가벼워져요', '결정도 행동도 빠른 편이에요'],
      routines: ['엽떡·마라탕·치킨 중 제일 당기는 거 시키고 웃긴 영상 보며 배꼽 잡기', '친구한테 \'오늘 솔직히 좀 힘들었다\' 카톡 보내고 수다 떨기', '지금 화나는 일을 세 줄로 사이다처럼 적고 접어 던지기'],
      shareLine: '화끈하게 웃고 털어내며 앞으로 나아가는 타입'
    },
    warm: {
      name: '따뜻한 공감 위로형', short: '공감', emoji: '🫂',
      accent: '#F0D9A8', line: 'rgba(240, 217, 168, .45)', glow: 'rgba(240, 217, 168, .2)',
      one: '다정한 말 한마디와 곁을 지켜 주는 사람들에게서 온기를 얻어요.',
      desc: '누군가에게 기대고 싶고, 또 누군가를 챙기며 마음을 달래는 타입이에요. 따뜻한 목소리와 진심 어린 말이 가장 좋은 약이 돼요. 오늘은 다른 사람보다 당신 자신에게 그 다정함을 먼저 건네 보세요.',
      traits: ['위로의 말 한마디에 마음이 금방 녹아요', '고마운 마음을 오래 기억해요', '혼자보다 곁에 누군가 있을 때 힘이 나요'],
      routines: ['잠들기 전 「위로 편지」 목소리 한 편 듣기', '오늘 나를 지켜 준 사람 한 명에게 고마운 한 줄 보내기', '따뜻한 차 한 잔 끓여 두 손으로 감싸고 4-7-8 호흡하기'],
      shareLine: '다정한 말과 곁의 온기로 마음을 달래는 타입'
    },
    steady: {
      name: '묵묵한 일상 회복형', short: '일상', emoji: '🌱',
      accent: '#AAD0B4', line: 'rgba(156, 195, 166, .45)', glow: 'rgba(156, 195, 166, .18)',
      one: '정해진 하루를 한 걸음씩 완주하며, 조용히 마음의 균형을 되찾아요.',
      desc: '거창한 위로보다 평소의 일상을 지키는 것이 당신을 회복시켜요. 청소, 샤워, 산책, 정해진 시간에 잠들기. 작은 루틴 하나를 해낼 때마다 마음의 온도가 조금씩 올라가요.',
      traits: ['할 일 목록을 하나씩 지울 때 마음이 놓여요', '말보다 행동과 루틴으로 마음을 정리해요', '변화보다 한결같음이 좋아요'],
      routines: ['10분 타이머 켜고 책상·방 한 곳만 깔끔하게 정리하기', '따뜻한 샤워 후 이불 정리하고 정해진 시간에 눕기', '15분 동네 산책하기 — 나가서 돌아오면 오늘 한 루틴 완료'],
      shareLine: '작은 루틴을 하나씩 지키며 조용히 회복하는 타입'
    }
  };
  var TEST_QUESTIONS = [
    {
      q: '이별을 떠올리면, 가장 먼저 하고 싶어지는 건?',
      options: [
        { t: 'spicy', text: '매운 거 먹고 친구한테 다 털어놓는다' },
        { t: 'dawn', text: '밤에 혼자 음악을 틀고 생각을 정리한다' },
        { t: 'steady', text: '방을 정리하고 해야 할 일 목록을 적는다' },
        { t: 'warm', text: '따뜻한 위로가 담긴 글·영상을 찾아본다' }
      ]
    },
    {
      q: '마음이 울컥하는 순간, 나는?',
      options: [
        { t: 'dawn', text: '일기장이나 메모에 조용히 적는다' },
        { t: 'warm', text: '믿는 사람에게 전화를 걸어 이야기한다' },
        { t: 'spicy', text: '\'그 사람이 손해야!\' 하고 소리 내어 욕해 본다' },
        { t: 'steady', text: '일단 샤워하고 이불 갤 때까지 해 둔다' }
      ]
    },
    {
      q: '잠이 안 오는 밤, 내가 가장 많이 하는 행동은?',
      options: [
        { t: 'warm', text: '따뜻한 목소리의 라디오·영상에 귀를 기울인다' },
        { t: 'steady', text: '스트레칭을 하고 불을 꺼서 정해진 시간에 눕는다' },
        { t: 'dawn', text: '시 한 편이나 긴 글을 읽으며 밤을 보낸다' },
        { t: 'spicy', text: '웃긴 짤·예능을 보며 배꼽 잡고 웃는다' }
      ]
    },
    {
      q: '친구가 위로해 줄 때, 가장 힘이 되는 말은?',
      options: [
        { t: 'steady', text: '\'오늘은 푹 자고, 내일 따뜻한 밥 먹으러 가자.\'' },
        { t: 'dawn', text: '\'그 밤이 너 잘못은 아니야. 천천히 생각 정리해도 돼.\'' },
        { t: 'spicy', text: '\'야, 그 사람 잃은 게 더 손해야. 오늘 엽떡 먹자!\'' },
        { t: 'warm', text: '\'많이 힘들었겠다. 내가 옆에 있을게.\'' }
      ]
    },
    {
      q: '회복되고 있다는 걸 느끼는 순간은?',
      options: [
        { t: 'spicy', text: '그 사람 생각 없이 밥을 맛있게 다 먹었을 때' },
        { t: 'warm', text: '웃으며 사진을 찍고, 주변 사람을 챙기고 싶을 때' },
        { t: 'dawn', text: '예전 노래를 다시 들었는데 마음이 잔잔할 때' },
        { t: 'steady', text: '정해 둔 하루 루틴을 하나도 빠짐없이 완주했을 때' }
      ]
    },
    {
      q: '오늘 밤, 나에게 해 주고 싶은 한마디는?',
      options: [
        { t: 'dawn', text: '\'고요한 밤에도 넌 잘 지나가고 있어.\'' },
        { t: 'spicy', text: '\'그 사람 후회하게 살자. 오늘 맛있는 거 먹어!\'' },
        { t: 'warm', text: '\'수고했어. 천천히 괜찮아져도 돼.\'' },
        { t: 'steady', text: '\'오늘 할 건 다 했어. 이제 자자.\'' }
      ]
    }
  ];
  var quiz = { active: false, idx: 0, answers: [], busy: false };

  function buildResultShareText(key) {
    var t = TEST_TYPES[key];
    return [
      t.emoji + ' 나의 이별 회복 타입: ' + t.name,
      '',
      '\u201C' + t.one + '\u201D',
      '',
      '나에게 딱 맞는 극복 루틴',
      '1. ' + t.routines[0],
      '2. ' + t.routines[1],
      '3. ' + t.routines[2],
      '',
      '\'저도 이별했어요\'에서 나의 이별 회복 타입 테스트 해보기'
    ].join('\n');
  }
  function startQuiz() {
    quiz.active = true; quiz.idx = 0; quiz.answers = []; quiz.busy = false;
    $('test-intro').hidden = true;
    $('test-result').hidden = true;
    $('test-quiz').hidden = false;
    renderQuestion();
  }
  function renderQuestion() {
    var q = TEST_QUESTIONS[quiz.idx];
    var total = TEST_QUESTIONS.length;
    $('test-progress-text').textContent = (quiz.idx + 1) + ' / ' + total;
    $('test-progress-bar').setAttribute('aria-valuenow', String(quiz.idx + 1));
    $('test-progress-fill').style.width = ((quiz.idx + 1) / total * 100) + '%';
    $('test-q-no').textContent = 'Q' + (quiz.idx + 1);
    $('test-q').textContent = q.q;
    var box = $('test-options');
    box.innerHTML = '';
    var keys = ['A', 'B', 'C', 'D'];
    for (var i = 0; i < q.options.length; i++) {
      var opt = q.options[i];
      var btn = document.createElement('button');
      btn.type = 'button';
      btn.className = 'test-opt';
      btn.setAttribute('data-type', opt.t);
      btn.setAttribute('aria-pressed', quiz.answers[quiz.idx] === opt.t ? 'true' : 'false');
      var k = document.createElement('span');
      k.className = 'opt-key'; k.setAttribute('aria-hidden', 'true'); k.textContent = keys[i];
      var tx = document.createElement('span');
      tx.className = 'opt-text'; tx.textContent = opt.text;
      btn.appendChild(k); btn.appendChild(tx);
      (function (typeKey) {
        btn.addEventListener('click', function () { chooseOption(typeKey, btn); });
      })(opt.t);
      box.appendChild(btn);
    }
    $('test-prev').hidden = quiz.idx === 0;
    $('test-quit').hidden = !S.typeResult;
    quiz.busy = false;
  }
  function chooseOption(typeKey, btn) {
    if (quiz.busy) return;
    quiz.busy = true;
    quiz.answers[quiz.idx] = typeKey;
    var all = $('test-options').querySelectorAll('.test-opt');
    for (var i = 0; i < all.length; i++) all[i].setAttribute('aria-pressed', all[i] === btn ? 'true' : 'false');
    btn.classList.add('is-picked');
    setTimeout(function () {
      if (quiz.idx < TEST_QUESTIONS.length - 1) {
        quiz.idx++;
        renderQuestion();
      } else {
        finishQuiz();
      }
    }, 220);
  }
  function finishQuiz() {
    var counts = { dawn: 0, spicy: 0, warm: 0, steady: 0 };
    var firstSeen = {};
    for (var i = 0; i < quiz.answers.length; i++) {
      var t = quiz.answers[i];
      if (counts[t] === undefined) continue;
      counts[t]++;
      if (firstSeen[t] === undefined) firstSeen[t] = i;
    }
    var best = TYPE_ORDER[0];
    for (var j = 1; j < TYPE_ORDER.length; j++) {
      var k = TYPE_ORDER[j];
      if (counts[k] > counts[best]) best = k;
      else if (counts[k] === counts[best]) {
        var fsK = firstSeen[k] === undefined ? 99 : firstSeen[k];
        var fsB = firstSeen[best] === undefined ? 99 : firstSeen[best];
        if (fsK < fsB) best = k;
      }
    }
    quiz.active = false;
    S.typeResult = { key: best, date: todayStr(), scores: counts };
    save();
    renderTestResult();
    renderWarmth();
    toast('나의 이별 회복 타입을 찾았어요!');
  }
  function syncTestView() {
    if (quiz.active) {
      $('test-intro').hidden = true;
      $('test-result').hidden = true;
      $('test-quiz').hidden = false;
      return;
    }
    if (S.typeResult && TEST_TYPES[S.typeResult.key]) {
      $('test-intro').hidden = true;
      $('test-quiz').hidden = true;
      renderTestResult();
    } else {
      $('test-intro').hidden = false;
      $('test-quiz').hidden = true;
      $('test-result').hidden = true;
    }
  }
  function renderTestResult() {
    var box = $('test-result');
    if (!S.typeResult || !TEST_TYPES[S.typeResult.key]) {
      box.hidden = true;
      $('test-intro').hidden = false;
      return;
    }
    var key = S.typeResult.key;
    var t = TEST_TYPES[key];
    box.innerHTML = '';
    box.hidden = false;
    $('test-intro').hidden = true;
    $('test-quiz').hidden = true;

    var card = document.createElement('section');
    card.className = 'result-card';
    card.style.setProperty('--type-accent', t.accent);
    card.style.setProperty('--type-line', t.line);
    card.style.setProperty('--type-glow', t.glow);
    card.appendChild(el('p', 'result-kicker', '나의 이별 회복 타입'));
    card.appendChild(el('div', 'result-emoji', t.emoji));
    card.appendChild(el('h3', 'result-title', t.name));
    card.appendChild(el('p', 'result-one', '\u201C' + t.one + '\u201D'));
    card.appendChild(el('p', 'result-desc', t.desc));
    var scoreWrap = el('div', 'result-score', null);
    scoreWrap.setAttribute('aria-label', '타입별 점수');
    for (var i = 0; i < TYPE_ORDER.length; i++) {
      var tk = TYPE_ORDER[i];
      var sc = el('span', 'rs-chip' + (tk === key ? ' is-top' : ''), TEST_TYPES[tk].emoji + ' ' + TEST_TYPES[tk].short + ' ' + ((S.typeResult.scores && S.typeResult.scores[tk]) || 0));
      scoreWrap.appendChild(sc);
    }
    card.appendChild(scoreWrap);
    box.appendChild(card);

    var p1 = el('section', 'result-panel', null);
    p1.appendChild(el('h3', null, '나의 회복 특징'));
    var ul = el('ul', 'result-traits', null);
    for (var a = 0; a < t.traits.length; a++) ul.appendChild(el('li', null, t.traits[a]));
    p1.appendChild(ul);
    box.appendChild(p1);

    var p2 = el('section', 'result-panel', null);
    p2.appendChild(el('h3', null, '나에게 딱 맞는 극복 루틴 3가지'));
    var ol = el('ol', 'result-routines', null);
    for (var b = 0; b < t.routines.length; b++) ol.appendChild(el('li', null, t.routines[b]));
    p2.appendChild(ol);
    box.appendChild(p2);

    var actions = el('div', 'result-actions', null);
    var btnCopy = el('button', 'primary-btn', '결과 문구 복사');
    btnCopy.type = 'button';
    btnCopy.addEventListener('click', copyResult);
    var btnShare = el('button', 'ghost-btn', '공유하기');
    btnShare.type = 'button';
    btnShare.addEventListener('click', shareResult);
    var btnRetake = el('button', 'ghost-btn result-retake', '다시 테스트');
    btnRetake.type = 'button';
    btnRetake.addEventListener('click', function () { $('test-result').hidden = true; startQuiz(); });
    actions.appendChild(btnCopy);
    actions.appendChild(btnShare);
    actions.appendChild(btnRetake);
    box.appendChild(actions);
    var note = el('p', 'result-note', '결과는 이 기기에만 저장돼요. 마음에 드는 친구에게 공유해 보세요!');
    box.appendChild(note);
  }
  function el(tag, cls, text) {
    var n = document.createElement(tag);
    if (cls) n.className = cls;
    if (text !== null && text !== undefined) n.textContent = text;
    return n;
  }
  function copyResult() {
    if (!S.typeResult) return;
    var text = buildResultShareText(S.typeResult.key) + '\n' + shareUrl();
    writeClipboard(text).then(function () {
      toast('결과 문구를 복사했어요. 친구에게 붙여 보내 보세요.');
    }, function () {
      toast('복사가 잘 안 됐어요. 결과 화면을 길게 눌러 복사해 주세요.');
    });
  }
  function shareResult() {
    if (!S.typeResult) return;
    var t = TEST_TYPES[S.typeResult.key];
    var url = shareUrl();
    if (navigator.share) {
      try {
        navigator.share({ title: '나의 이별 회복 타입 · ' + t.emoji + ' ' + t.name, text: buildResultShareText(S.typeResult.key), url: url }).then(function () {}, function (err) {
          if (err && err.name === 'AbortError') return;
          copyResult();
        });
        return;
      } catch (e) { /* 아래 복사로 대체 */ }
    }
    copyResult();
  }

  // ==========================================================================
  // 탭 4 · 나의 D+ (D+ 카드 · 온도계 · 루틴 · 배지 · 졸업)
  // ==========================================================================
  function stageLabelOf(kind, stage) { return (D.kinds[kind] || '기타') + ' · ' + STAGE_LABEL[stage]; }
  function scopePool(kind, stage) {
    var lib = D.recoveryLibrary[kind] || D.recoveryLibrary.other;
    return lib[stage] || lib.early || [];
  }
  function pickTonight(shuffle) {
    var d = computeDDay();
    var stage = recoveryStage(d);
    var pool = scopePool(S.kind, stage);
    var scope = S.kind + ':' + stage + ':';
    var all = [];
    var fresh = [];
    for (var i = 0; i < pool.length; i++) {
      var key = scope + (i + 1);
      all.push(key);
      if (S.routinesDone.indexOf(key) < 0) fresh.push(key);
    }
    var cand = fresh.length ? fresh : all;
    if (shuffle) {
      var withoutCur = [];
      for (var j = 0; j < cand.length; j++) if (cand[j] !== S.tonightKey) withoutCur.push(cand[j]);
      if (withoutCur.length) cand = withoutCur;
    }
    var pick = cand[Math.floor(Math.random() * cand.length)] || all[0];
    S.tonightKey = pick;
    S.tonightDate = todayStr();
    save();
    return pick;
  }
  function tonightInScope(key) {
    if (!key) return false;
    var d = computeDDay();
    var stage = recoveryStage(d);
    var prefix = S.kind + ':' + stage + ':';
    if (key.indexOf(prefix) !== 0) return false;
    var n = parseInt(key.slice(prefix.length), 10);
    var pool = scopePool(S.kind, stage);
    return n >= 1 && n <= pool.length;
  }
  function renderTonight() {
    var d = computeDDay();
    var stage = recoveryStage(d);
    var kindLabel = D.kinds[S.kind] || '기타';
    var headline = (D.scopeHeadlines[S.kind] || D.scopeHeadlines.other)[stage] || '지금의 나에게 추천하는 극복 루틴이에요';
    if (S.tonightDate !== todayStr() || !tonightInScope(S.tonightKey)) pickTonight(false);
    var parts = S.tonightKey.split(':');
    var pool = scopePool(S.kind, stage);
    var idx = clamp(parseInt(parts[2], 10) - 1, 0, pool.length - 1);
    var text = pool[idx] || '';
    var done = S.routinesDone.indexOf(S.tonightKey) >= 0;
    var card = $('tonight-card');
    card.classList.toggle('is-done', done);
    $('tonight-desc').textContent = headline;
    $('tonight-kicker').textContent = '오늘 밤의 한 가지 · ' + stageLabelOf(S.kind, stage);
    $('tonight-text').textContent = text;
    var btnDone = $('tonight-done');
    btnDone.disabled = done;
    btnDone.textContent = done ? '오늘 이 루틴 완료 ✓' : '해냈어요 +1.0℃';
    $('tonight-note').textContent = done
      ? '오늘 밤의 한 가지를 해냈어요. 온기가 +1.0℃ 올랐어요. 내일 또 다른 루틴으로 만나요.'
      : '\'' + kindLabel + ' · ' + STAGE_SHORT[stage] + '\' 구간에 맞춰 고른 거예요. 딱 이 하나만 해도 오늘은 충분해요.';
  }
  function doneTonight() {
    if (!S.tonightKey) return;
    if (S.routinesDone.indexOf(S.tonightKey) >= 0) return;
    S.routinesDone.push(S.tonightKey);
    save();
    renderTonight();
    renderWarmth();
    toast('오늘 밤의 루틴 하나 완료! 온기가 +1.0℃ 올랐어요.');
  }

  var BADGE_META = { first: '👣', sprout: '🌱', warm: '🕯️', lighthouse: '🏮', flower: '🌸', starlight: '✨', moon: '🌕' };
  function badgeAsc() {
    return D.stageBadges.slice().sort(function (a, b) { return a.minDay - b.minDay; });
  }
  function currentBadge(d) {
    var best = null;
    for (var i = 0; i < D.stageBadges.length; i++) {
      if (d >= D.stageBadges[i].minDay) {
        if (!best || D.stageBadges[i].minDay > best.minDay) best = D.stageBadges[i];
      }
    }
    return best;
  }
  function nextBadge(d) {
    var next = null;
    for (var i = 0; i < D.stageBadges.length; i++) {
      if (d < D.stageBadges[i].minDay) {
        if (!next || D.stageBadges[i].minDay < next.minDay) next = D.stageBadges[i];
      }
    }
    return next;
  }
  function renderBadges() {
    var d = computeDDay();
    var cur = currentBadge(d);
    var nxt = nextBadge(d);
    $('bp-current').textContent = cur ? ('현재 배지 · ' + (BADGE_META[cur.id] || '🏅') + ' ' + cur.label) : '아직 첫 배지 전';
    $('bp-next').textContent = nxt ? (nxt.label + '까지 ' + (nxt.minDay - d) + '일 남았어요') : '7단계 배지를 모두 달성했어요';
    var pct;
    if (nxt) {
      var prevTh = cur ? cur.minDay : 0;
      pct = clamp((d - prevTh) / (nxt.minDay - prevTh) * 100, 0, 100);
    } else pct = 100;
    $('bp-bar').setAttribute('aria-valuenow', String(Math.round(pct)));
    $('bp-fill').style.width = pct + '%';
    var steps = $('bp-steps');
    steps.innerHTML = '';
    var asc = badgeAsc();
    for (var i = 0; i < asc.length; i++) {
      var b = asc[i];
      var on = d >= b.minDay;
      var isCur = !!(cur && cur.id === b.id);
      var li = el('li', 'bp-step' + (on ? ' is-on' : '') + (isCur ? ' is-current' : ''), null);
      li.appendChild(el('span', 'bp-emoji', BADGE_META[b.id] || '🏅'));
      li.appendChild(el('span', 'bp-name', b.label));
      li.appendChild(el('span', 'bp-day', 'D+' + b.minDay + (on ? ' 달성' : '')));
      steps.appendChild(li);
    }
  }
  function renderMe() {
    var d = computeDDay();
    var stage = recoveryStage(d);
    var kindLabel = D.kinds[S.kind] || '기타';
    $('head-dchip').textContent = dLabel(d);
    $('me-dnum').textContent = String(d);
    $('me-kind').textContent = kindLabel + ' 이별';
    $('me-date').textContent = (S.breakupDate ? fmtDateDot(S.breakupDate) : '오늘') + '부터';
    $('me-desc').textContent = '천천히 지나가는 날을 세어요. 오늘은 이별 후 ' + dLabel(d) + '이에요.';
    var line;
    if (d <= 1) line = '오늘이 그날이에요. 그냥 숨 쉬어도 괜찮아요.';
    else if (stage === 'early') line = '겨우 몇 걸음이지만, 숨 쉬고 밥 먹고 버텨 낸 것만으로 충분해요.';
    else if (stage === 'mid') line = '무너지는 날이 있어도 괜찮아요. 한 달은 그렇게 지나갑니다.';
    else line = '이만큼의 시간을 견뎌 낸 당신이 대견해요. 천천히, 당신 속도로.';
    $('me-dline').textContent = line;
  }
  function renderWarmth() {
    var w = computeWarmth();
    $('thermo-temp').textContent = w.temp.toFixed(1);
    $('thermo-stage').textContent = w.stage.label;
    $('thermo-msg').textContent = w.stage.message;
    $('thermo-bar').setAttribute('aria-valuenow', String(w.temp));
    $('thermo-fill').style.width = w.pct + '%';
    $('thermo-thumb').style.left = w.pct + '%';
    var box = $('thermo-breakdown');
    box.innerHTML = '';
    for (var i = 0; i < w.breakdown.length; i++) {
      var it = w.breakdown[i];
      var row = el('div', 'tb-item' + (it.zero ? ' is-zero' : ''), null);
      row.appendChild(el('span', null, it.label));
      row.appendChild(el('b', null, (it.value > 0 || it.label === '시작 온도' ? '+' : '') + it.value.toFixed(1) + '℃'));
      box.appendChild(row);
    }
  }

  // ---- 프로필(날짜·유형) 수정 ----
  var pfKind = 'love';
  function syncPfKinds() {
    var btns = document.querySelectorAll('#pf-kinds .ob-kind');
    for (var i = 0; i < btns.length; i++) btns[i].setAttribute('aria-checked', String(btns[i].getAttribute('data-ob-kind') === pfKind));
  }
  function openProfileForm() {
    pfKind = S.kind;
    var form = $('profile-form');
    form.hidden = false;
    $('profile-edit-btn').setAttribute('aria-expanded', 'true');
    syncPfKinds();
    $('pf-date').value = S.breakupDate || todayStr();
    $('pf-date').max = todayStr();
    var box = $('pf-rough-chips');
    box.hidden = true;
    $('pf-date').hidden = false;
    var rt = $('pf-rough-toggle');
    rt.setAttribute('aria-expanded', 'false');
    rt.textContent = '정확한 날짜가 기억 안 나요';
    var chips = box.querySelectorAll('.rough-chip');
    for (var i = 0; i < chips.length; i++) chips[i].setAttribute('aria-pressed', 'false');
    $('pf-date-hint').textContent = '오늘까지의 날짜만 고를 수 있어요.';
  }
  function closeProfileForm() {
    $('profile-form').hidden = true;
    $('profile-edit-btn').setAttribute('aria-expanded', 'false');
  }
  function saveProfileForm() {
    var val = $('pf-date').value;
    var today = todayStr();
    if (!val) { $('pf-date-hint').textContent = '날짜를 골라 주세요.'; return; }
    if (val > today) { val = today; }
    S.kind = pfKind;
    S.breakupDate = val;
    S.onboarded = true;
    S.quoteDate = today;
    S.quoteOffset = 0;
    if (!tonightInScope(S.tonightKey) || S.tonightDate !== today) { pickTonight(false); }
    save();
    closeProfileForm();
    renderAll();
    toast('날짜와 유형을 바꿨어요. 오늘의 ' + dLabel(computeDDay()) + '로 새로 맞춰 두었어요.');
  }

  // ---- 졸업장 (Canvas PNG) ----
  function drawGradCanvas(g) {
    var canvas = $('grad-canvas');
    if (!canvas || !canvas.getContext) return null;
    var ctx = canvas.getContext('2d');
    if (!ctx) return null;
    var W = canvas.width, H = canvas.height;
    var serif = "'Hahmlet', 'Noto Serif KR', 'Apple SD Gothic Neo', 'Nanum Myeongjo', serif";
    var sans = "'Pretendard', 'Apple SD Gothic Neo', 'Noto Sans KR', sans-serif";
    try {
      var bg = ctx.createLinearGradient(0, 0, 0, H);
      bg.addColorStop(0, '#141926'); bg.addColorStop(0.55, '#1A2134'); bg.addColorStop(1, '#1D2538');
      ctx.fillStyle = bg; ctx.fillRect(0, 0, W, H);
      var glow = ctx.createRadialGradient(W * 0.82, H * 0.08, 10, W * 0.82, H * 0.08, W * 0.6);
      glow.addColorStop(0, 'rgba(240, 217, 168, 0.22)'); glow.addColorStop(1, 'rgba(240, 217, 168, 0)');
      ctx.fillStyle = glow; ctx.fillRect(0, 0, W, H);
      var glow2 = ctx.createRadialGradient(W * 0.08, H * 0.95, 10, W * 0.08, H * 0.95, W * 0.55);
      glow2.addColorStop(0, 'rgba(235, 161, 145, 0.16)'); glow2.addColorStop(1, 'rgba(235, 161, 145, 0)');
      ctx.fillStyle = glow2; ctx.fillRect(0, 0, W, H);
      var stars = [[90, 120, 2.6], [190, 80, 1.8], [300, 150, 2.2], [820, 170, 2.4], [930, 90, 1.8], [990, 250, 2.2], [120, 320, 1.8], [980, 430, 1.6], [70, 520, 2.0], [1010, 620, 1.8]];
      ctx.fillStyle = 'rgba(244, 239, 230, 0.55)';
      stars.forEach(function (s) { ctx.beginPath(); ctx.arc(s[0], s[1], s[2], 0, Math.PI * 2); ctx.fill(); });

      // 초승달
      ctx.save();
      ctx.beginPath(); ctx.arc(W / 2, 156, 46, 0, Math.PI * 2); ctx.fillStyle = '#F4E6C8'; ctx.fill();
      ctx.globalCompositeOperation = 'destination-out';
      ctx.beginPath(); ctx.arc(W / 2 + 24, 138, 40, 0, Math.PI * 2); ctx.fill();
      ctx.restore();

      // 테두리
      ctx.strokeStyle = 'rgba(240, 217, 168, 0.45)'; ctx.lineWidth = 3;
      roundRect(ctx, 46, 46, W - 92, H - 92, 44); ctx.stroke();
      ctx.strokeStyle = 'rgba(240, 217, 168, 0.18)'; ctx.lineWidth = 2;
      roundRect(ctx, 66, 66, W - 132, H - 132, 34); ctx.stroke();

      ctx.textAlign = 'center'; ctx.textBaseline = 'middle';
      ctx.fillStyle = '#F0D9A8'; ctx.font = '700 30px ' + sans;
      ctx.fillText('저도 이별했어요', W / 2, 244);
      ctx.fillStyle = 'rgba(244, 239, 230, 0.62)'; ctx.font = '500 27px ' + serif;
      ctx.fillText('아직 이 별에,', W / 2, 290);
      ctx.fillStyle = '#F4EFE6'; ctx.font = '700 104px ' + serif;
      ctx.fillText('졸업장', W / 2, 382);
      var line = ctx.createLinearGradient(240, 0, W - 240, 0);
      line.addColorStop(0, 'rgba(240, 217, 168, 0)'); line.addColorStop(0.5, 'rgba(240, 217, 168, 0.8)'); line.addColorStop(1, 'rgba(240, 217, 168, 0)');
      ctx.fillStyle = line; ctx.fillRect(240, 460, W - 480, 3);
      ctx.fillStyle = '#F4EFE6'; ctx.font = '700 52px ' + serif;
      ctx.fillText('이 별을 건너온 당신에게', W / 2, 554);

      // 통계 박스
      var boxW = 360, boxH = 170, gap = 36, boxY = 640;
      var x1 = W / 2 - boxW - gap / 2, x2 = W / 2 + gap / 2;
      [x1, x2].forEach(function (bx) {
        ctx.fillStyle = 'rgba(20, 25, 38, 0.55)';
        roundRect(ctx, bx, boxY, boxW, boxH, 28); ctx.fill();
        ctx.strokeStyle = 'rgba(244, 239, 230, 0.14)'; ctx.lineWidth = 2;
        roundRect(ctx, bx, boxY, boxW, boxH, 28); ctx.stroke();
      });
      ctx.fillStyle = '#98A0B5'; ctx.font = '600 27px ' + sans;
      ctx.fillText('버텨낸 시간', x1 + boxW / 2, boxY + 52);
      ctx.fillText('최종 온도', x2 + boxW / 2, boxY + 52);
      ctx.fillStyle = '#EBA191'; ctx.font = '700 58px ' + serif;
      ctx.fillText(g.dDayLabel, x1 + boxW / 2, boxY + 116);
      ctx.fillText(g.temp + '℃', x2 + boxW / 2, boxY + 116);

      // 배지
      var badgeText = g.badgeOn ? ('달성 배지 · ' + g.badge) : g.badge;
      ctx.font = '700 32px ' + sans;
      var tw = ctx.measureText(badgeText).width;
      var pw = tw + 76, ph = 70, px = W / 2 - pw / 2, py = 860;
      ctx.fillStyle = 'rgba(240, 217, 168, 0.14)';
      roundRect(ctx, px, py, pw, ph, 35); ctx.fill();
      ctx.strokeStyle = 'rgba(240, 217, 168, 0.5)'; ctx.lineWidth = 2.5;
      roundRect(ctx, px, py, pw, ph, 35); ctx.stroke();
      ctx.fillStyle = '#F0D9A8';
      ctx.fillText(badgeText, W / 2, py + ph / 2 + 2);

      // 문장
      ctx.fillStyle = '#F4EFE6'; ctx.font = '600 38px ' + serif;
      ctx.fillText('정말 다 괜찮아지면, 후련히 이 방을 떠나세요.', W / 2, 1010);
      ctx.fillStyle = '#B5B9C8'; ctx.font = '500 30px ' + serif;
      ctx.fillText('혹시 다시 마음이 무거운 날이 온다면,', W / 2, 1086);
      ctx.fillText('이 방은 늘 불을 켜 두고 있을게요.', W / 2, 1134);
      ctx.fillStyle = '#98A0B5'; ctx.font = '600 26px ' + sans;
      ctx.fillText(fmtDateDot(g.date) + ' · 저도 이별했어요', W / 2, 1240);
      return canvas.toDataURL('image/png');
    } catch (e) { return null; }
  }
  function roundRect(ctx, x, y, w, h, r) {
    ctx.beginPath();
    ctx.moveTo(x + r, y);
    ctx.arcTo(x + w, y, x + w, y + h, r);
    ctx.arcTo(x + w, y + h, x, y + h, r);
    ctx.arcTo(x, y + h, x, y, r);
    ctx.arcTo(x, y, x + w, y, r);
    ctx.closePath();
  }
  function openGrad() {
    var w = computeWarmth();
    var cur = currentBadge(w.dDay);
    var g = {
      nickname: '이 별을 건너온 당신',
      dDay: w.dDay,
      dDayLabel: dLabel(w.dDay),
      temp: w.temp.toFixed(1),
      badge: cur ? cur.label : '아직 배지 전',
      badgeOn: !!cur,
      date: todayStr()
    };
    var url = drawGradCanvas(g);
    var img = $('grad-preview');
    var saveLink = $('grad-save');
    var shareBtn = $('grad-share');
    if (url) {
      img.src = url;
      img.hidden = false;
      saveLink.href = url;
      saveLink.hidden = false;
      saveLink.setAttribute('download', '저도이별했어요_졸업장.png');
      if (navigator.share && navigator.canShare) shareBtn.hidden = false;
    } else {
      img.hidden = true;
      saveLink.hidden = true;
    }
    S.gradDate = todayStr();
    save();
    openModal('grad-modal');
  }
  function shareGradImage() {
    var canvas = $('grad-canvas');
    if (!canvas || !canvas.toBlob) { toast('이 브라우저에서는 이미지 저장 버튼을 눌러 주세요.'); return; }
    canvas.toBlob(function (blob) {
      if (!blob) return;
      try {
        var file = new File([blob], '저도이별했어요_졸업장.png', { type: 'image/png' });
        if (navigator.canShare && navigator.canShare({ files: [file] })) {
          navigator.share({ files: [file], title: '저도 이별했어요 졸업장', text: '정말 다 괜찮아지면, 후련히 이 방을 떠나세요.' }).catch(function (err) {
            if (err && err.name === 'AbortError') return;
            toast('공유가 잘 안 됐어요. 이미지 저장 버튼을 눌러 주세요.');
          });
        } else {
          toast('이 브라우저에서는 ‘졸업장 이미지 저장하기’를 눌러 주세요.');
        }
      } catch (e) { toast('이 브라우저에서는 ‘졸업장 이미지 저장하기’를 눌러 주세요.'); }
    }, 'image/png');
  }

  // ==========================================================================
  // 탭 2 · 라운지 (미리 담은 마음 20편 · 선배 편지 10통 · 내 글 · 반응 · 댓글)
  //   - 모든 작성·반응·댓글은 localStorage(이 기기)에만 저장됩니다. 외부 전송 없음.
  // ==========================================================================
  var REACTION_KINDS = ['hug', 'empathy', 'pass'];
  var REACTION_META = {
    hug: { icon: '🫂', label: '안아드려요' },
    empathy: { icon: '💛', label: '공감해요' },
    pass: { icon: '🌙', label: '지나가세요' }
  };
  var MAX_POST_CHARS = 800;
  var MAX_COMMENT_CHARS = 300;
  var SEED_POST_MAP = {};
  var SEED_COMMENT_MAP = {};
  var PROF_RES = [];
  (function () {
    var sp = D.seedPosts || [];
    for (var i = 0; i < sp.length; i++) SEED_POST_MAP[sp[i].key] = sp[i];
    var sc = D.seedComments || [];
    for (var j = 0; j < sc.length; j++) {
      if (!SEED_COMMENT_MAP[sc[j].post_key]) SEED_COMMENT_MAP[sc[j].post_key] = [];
      SEED_COMMENT_MAP[sc[j].post_key].push(sc[j]);
    }
    var pp = D.profanityPatterns || [];
    for (var k = 0; k < pp.length; k++) {
      try { PROF_RES.push(new RegExp(pp[k], 'i')); } catch (e) {}
    }
  })();
  var PHONE_RE = /(^|[^\d])(0\d{1,2})[-. ]?(\d{3,4})[-. ]?(\d{4})(?!\d)/g;
  var EMAIL_RE = /([A-Za-z0-9._%+-]+)@([A-Za-z0-9-]+(?:\.[A-Za-z0-9-]+)+)/g;

  var loungeUi = { openComments: {}, confirmDelete: '', crisisNotes: {} };
  // 라운지 안전(신고·가리기·차단) — 모두 이 기기 localStorage에만 저장됩니다. 외부 전송 없음.
  var SAFETY_REPORTS_KEY = 'loungeReports';
  var SAFETY_HIDDEN_POSTS_KEY = 'loungeHiddenPosts';
  var SAFETY_HIDDEN_COMMENTS_KEY = 'loungeHiddenComments';
  var SAFETY_BLOCKED_NICKS_KEY = 'loungeBlockedNicks';
  var REPORT_REASONS = [
    { key: 'abuse', label: '비방·욕설' },
    { key: 'spam', label: '광고·홍보' },
    { key: 'privacy', label: '개인정보 노출' },
    { key: 'crisis', label: '위험·자해 우려' },
    { key: 'other', label: '기타' }
  ];
  var loungeSafety = { reports: [], hiddenPosts: [], hiddenComments: [], blockedNicks: [] };
  var reportUi = { kind: 'post', targetKey: '', postKey: '', reason: '' };
  var deferredInstallPrompt = null;
  var editingPostId = '';
  var postKind = 'love';
  var postEmotion = '';
  var postCrisisAcked = false;

  function loungeWarmthCount() {
    var n = 0, k, r, i;
    for (k in S.loungeReacts) {
      if (!Object.prototype.hasOwnProperty.call(S.loungeReacts, k)) continue;
      r = S.loungeReacts[k];
      if (!r) continue;
      for (i = 0; i < REACTION_KINDS.length; i++) if (r[REACTION_KINDS[i]]) n++;
    }
    for (k in S.loungeThanks) {
      if (Object.prototype.hasOwnProperty.call(S.loungeThanks, k) && S.loungeThanks[k]) n++;
    }
    return n;
  }

  function profanityHit(text) {
    var low = String(text || '').toLowerCase();
    for (var i = 0; i < PROF_RES.length; i++) {
      if (PROF_RES[i].test(low)) return true;
    }
    return false;
  }

  // 전화번호·이메일 마스킹 + 연락처/SNS 힌트 + 위기 키워드 감지 (app.py scan_text와 동일 규칙)
  function scanLoungeText(text) {
    var warnings = [];
    var masked = String(text || '');
    if (masked.match(EMAIL_RE)) {
      warnings.push('이메일처럼 보이는 주소는 안전하게 가렸어요.');
      masked = masked.replace(EMAIL_RE, function (m, local, domain) {
        var head = local.length > 2 ? local.slice(0, 2) : '';
        return head + '***@' + domain;
      });
    }
    if (masked.match(PHONE_RE)) {
      warnings.push('전화번호처럼 보이는 숫자는 가운데를 가렸어요.');
      masked = masked.replace(PHONE_RE, function (m, pre, a, b, c) { return pre + a + '-****-' + c; });
    }
    var low = masked.toLowerCase();
    var contacts = D.contactHintWords || [];
    for (var i = 0; i < contacts.length; i++) {
      if (low.indexOf(contacts[i]) >= 0) {
        warnings.push('연락처·SNS·계좌처럼 보이는 이야기는 밖으로 새어 나갈 수 있어요. 한 번만 더 살펴봐 주세요.');
        break;
      }
    }
    var crisisHit = false;
    var ck = D.crisisKeywords || [];
    for (var j = 0; j < ck.length; j++) {
      if (low.indexOf(ck[j]) >= 0) { crisisHit = true; break; }
    }
    return { masked: masked, warnings: warnings, crisis: crisisHit };
  }

  function loungeNickname() {
    if (!S.loungeNickPrefix) {
      var arr = D.nickPrefixes || [];
      S.loungeNickPrefix = arr.length ? arr[Math.floor(Math.random() * arr.length)] : '조용한달';
      save();
    }
    return S.loungeNickPrefix + computeDDay();
  }

  function seniorBadgeFor(dDay) {
    var list = D.stageBadges || [];
    var d = Number(dDay) || 0;
    for (var i = 0; i < list.length; i++) if (d >= list[i].minDay) return list[i];
    return null;
  }

  function emotionMeta(key) {
    var arr = D.emotions || [];
    for (var i = 0; i < arr.length; i++) if (arr[i].key === key) return arr[i];
    return null;
  }

  function ownPostById(id) {
    var arr = S.loungePosts || [];
    for (var i = 0; i < arr.length; i++) if (arr[i].id === id) return arr[i];
    return null;
  }

  // ---- 라운지 안전: 신고·가리기·닉네임 차단 (localStorage 4키) ----
  function readSafetyList(key) {
    try {
      var raw = localStorage.getItem(key);
      if (!raw) return [];
      var arr = JSON.parse(raw);
      return Array.isArray(arr) ? arr : [];
    } catch (e) { return []; }
  }
  function writeSafetyList(key, arr) {
    try { localStorage.setItem(key, JSON.stringify(arr)); } catch (e) {}
  }
  function commentIdOf(c) { return c ? String(c.user_id || c.id || '') : ''; }
  function findAnyPost(key) {
    var own = ownPostById(key);
    if (own) return { key: own.id, own: true, nickname: own.nickname, body: own.body, category: own.category, dDay: own.dDay };
    var seed = SEED_POST_MAP[key];
    if (seed) return { key: seed.key, own: false, nickname: seed.nickname, body: seed.body, category: seed.category, dDay: seed.d_day };
    return null;
  }
  function findSeedComment(cid) {
    var sc = D.seedComments || [];
    for (var i = 0; i < sc.length; i++) if (String(sc[i].user_id) === String(cid)) return sc[i];
    return null;
  }
  function loadLoungeSafety() {
    var posts = [], rawPosts = readSafetyList(SAFETY_HIDDEN_POSTS_KEY);
    for (var i = 0; i < rawPosts.length; i++) {
      if (typeof rawPosts[i] === 'string' && rawPosts[i] && findAnyPost(rawPosts[i]) && posts.indexOf(rawPosts[i]) < 0) posts.push(rawPosts[i]);
    }
    var comments = [], rawComments = readSafetyList(SAFETY_HIDDEN_COMMENTS_KEY);
    for (var j = 0; j < rawComments.length; j++) {
      if (typeof rawComments[j] === 'string' && rawComments[j] && findSeedComment(rawComments[j]) && comments.indexOf(rawComments[j]) < 0) comments.push(rawComments[j]);
    }
    var nicks = [], rawNicks = readSafetyList(SAFETY_BLOCKED_NICKS_KEY);
    for (var k = 0; k < rawNicks.length; k++) {
      if (typeof rawNicks[k] === 'string' && rawNicks[k] && nicks.indexOf(rawNicks[k]) < 0) nicks.push(rawNicks[k]);
    }
    var reports = [], rawReports = readSafetyList(SAFETY_REPORTS_KEY);
    for (var r = 0; r < rawReports.length; r++) {
      if (rawReports[r] && typeof rawReports[r] === 'object') reports.push(rawReports[r]);
    }
    loungeSafety = { reports: reports, hiddenPosts: posts, hiddenComments: comments, blockedNicks: nicks };
  }
  function isPostHidden(key) { return loungeSafety.hiddenPosts.indexOf(key) >= 0; }
  function isCommentHidden(c) { return loungeSafety.hiddenComments.indexOf(commentIdOf(c)) >= 0; }
  function isNickBlocked(nick) { return !!nick && loungeSafety.blockedNicks.indexOf(nick) >= 0; }
  function isSeedCommentVisible(c) { return !isCommentHidden(c) && !isNickBlocked(c.nickname); }
  function reportReasonMeta(key) {
    for (var i = 0; i < REPORT_REASONS.length; i++) if (REPORT_REASONS[i].key === key) return REPORT_REASONS[i];
    return null;
  }
  function hiddenReasonLabel(kind, id) {
    var arr = loungeSafety.reports || [];
    for (var i = arr.length - 1; i >= 0; i--) {
      if (arr[i] && arr[i].kind === kind && arr[i].targetKey === id) return arr[i].reasonLabel || arr[i].reason || '';
    }
    return '';
  }
  function getHiddenEntries() {
    var out = [], i;
    for (i = 0; i < loungeSafety.hiddenPosts.length; i++) {
      var key = loungeSafety.hiddenPosts[i];
      var p = findAnyPost(key);
      if (!p) continue;
      out.push({ kind: 'post', id: key, weight: 1, nickname: p.nickname, body: p.body, category: p.category, dDay: p.dDay });
    }
    for (i = 0; i < loungeSafety.hiddenComments.length; i++) {
      var cid = loungeSafety.hiddenComments[i];
      var c = findSeedComment(cid);
      if (!c) continue;
      out.push({ kind: 'comment', id: cid, weight: 1, nickname: c.nickname, body: c.body, postKey: c.post_key });
    }
    var sp = D.seedPosts || [], scm = D.seedComments || [];
    for (i = 0; i < loungeSafety.blockedNicks.length; i++) {
      var nick = loungeSafety.blockedNicks[i];
      var cntP = 0, cntC = 0, a, b;
      for (a = 0; a < sp.length; a++) if (sp[a].nickname === nick) cntP++;
      for (b = 0; b < scm.length; b++) if (scm[b].nickname === nick) cntC++;
      if (cntP + cntC <= 0) continue;
      out.push({ kind: 'nick', id: nick, weight: cntP + cntC, nickname: nick, postCount: cntP, commentCount: cntC });
    }
    return out;
  }
  function getHiddenCount() {
    var items = getHiddenEntries(), n = 0;
    for (var i = 0; i < items.length; i++) n += (items[i].weight || 1);
    return n;
  }
  function addHiddenPost(key) {
    if (loungeSafety.hiddenPosts.indexOf(key) < 0) loungeSafety.hiddenPosts.push(key);
    writeSafetyList(SAFETY_HIDDEN_POSTS_KEY, loungeSafety.hiddenPosts);
  }
  function addHiddenComment(cid) {
    if (loungeSafety.hiddenComments.indexOf(cid) < 0) loungeSafety.hiddenComments.push(cid);
    writeSafetyList(SAFETY_HIDDEN_COMMENTS_KEY, loungeSafety.hiddenComments);
  }
  function blockNickname(nick) {
    if (!nick) return;
    if (loungeSafety.blockedNicks.indexOf(nick) < 0) loungeSafety.blockedNicks.push(nick);
    // 같은 닉네임의 개별 가림 항목은 닉네임 차단 하나로 합칩니다.
    var i;
    for (i = loungeSafety.hiddenPosts.length - 1; i >= 0; i--) {
      var p = findAnyPost(loungeSafety.hiddenPosts[i]);
      if (p && p.nickname === nick) loungeSafety.hiddenPosts.splice(i, 1);
    }
    for (i = loungeSafety.hiddenComments.length - 1; i >= 0; i--) {
      var c = findSeedComment(loungeSafety.hiddenComments[i]);
      if (c && c.nickname === nick) loungeSafety.hiddenComments.splice(i, 1);
    }
    writeSafetyList(SAFETY_BLOCKED_NICKS_KEY, loungeSafety.blockedNicks);
    writeSafetyList(SAFETY_HIDDEN_POSTS_KEY, loungeSafety.hiddenPosts);
    writeSafetyList(SAFETY_HIDDEN_COMMENTS_KEY, loungeSafety.hiddenComments);
  }
  function renderHiddenChip() {
    var chip = $('lounge-hidden-chip');
    if (!chip) return;
    var n = getHiddenCount();
    chip.hidden = n <= 0;
    chip.textContent = '가린 글 ' + n + '건 보기 · 되돌리기';
  }
  function renderHiddenModal() {
    var list = $('hidden-list');
    if (!list) return;
    list.innerHTML = '';
    var items = getHiddenEntries();
    if (!items.length) {
      list.appendChild(el('li', 'hidden-empty', '지금 가려 둔 글·댓글·닉네임이 없어요. 라운지에서 신고하거나 가리면 여기에 모여요.'));
    }
    for (var i = 0; i < items.length; i++) {
      var it = items[i];
      var li = el('li', 'hidden-item');
      var top = el('div', 'hidden-item-top');
      var rb = el('button', 'hidden-restore', it.kind === 'nick' ? '차단 풀기 · 되돌리기' : '되돌리기');
      rb.type = 'button';
      rb.setAttribute('data-restore-kind', it.kind);
      rb.setAttribute('data-restore-key', it.id);
      if (it.kind === 'nick') {
        top.appendChild(el('span', 'hidden-kind hidden-kind-nick', '차단 닉네임'));
        top.appendChild(el('span', 'hidden-nick', it.nickname));
        top.appendChild(el('span', 'hidden-reason', '글 ' + it.postCount + ' · 댓글 ' + it.commentCount + ' 숨김'));
        li.appendChild(top);
        li.appendChild(el('p', 'hidden-snippet', '이 닉네임이 남긴 글과 댓글이 내 화면에서 모두 가려져 있어요.'));
        li.appendChild(rb);
      } else {
        top.appendChild(el('span', 'hidden-kind', it.kind === 'comment' ? '댓글' : '글'));
        top.appendChild(el('span', 'hidden-nick', it.nickname));
        var rl = hiddenReasonLabel(it.kind, it.id);
        top.appendChild(el('span', 'hidden-reason', rl ? ('신고: ' + rl) : '직접 가림'));
        li.appendChild(top);
        if (it.kind === 'comment' && it.postKey) {
          var op = findAnyPost(it.postKey);
          if (op) li.appendChild(el('p', 'hidden-ctx', '‘' + op.nickname + '’님의 글에 남긴 댓글'));
        }
        li.appendChild(el('p', 'hidden-snippet', it.body || ''));
        li.appendChild(rb);
      }
      list.appendChild(li);
    }
    var btnAll = $('hidden-restore-all');
    if (btnAll) btnAll.hidden = items.length === 0;
  }
  function restoreHidden(kind, key) {
    var i;
    if (kind === 'post') {
      i = loungeSafety.hiddenPosts.indexOf(key);
      if (i >= 0) loungeSafety.hiddenPosts.splice(i, 1);
      writeSafetyList(SAFETY_HIDDEN_POSTS_KEY, loungeSafety.hiddenPosts);
    } else if (kind === 'comment') {
      i = loungeSafety.hiddenComments.indexOf(key);
      if (i >= 0) loungeSafety.hiddenComments.splice(i, 1);
      writeSafetyList(SAFETY_HIDDEN_COMMENTS_KEY, loungeSafety.hiddenComments);
    } else if (kind === 'nick') {
      i = loungeSafety.blockedNicks.indexOf(key);
      if (i >= 0) loungeSafety.blockedNicks.splice(i, 1);
      writeSafetyList(SAFETY_BLOCKED_NICKS_KEY, loungeSafety.blockedNicks);
    }
    renderLounge();
    renderHiddenModal();
    if (!getHiddenEntries().length) closeModal('hidden-modal');
    if (kind === 'nick') toast('‘' + key + '’ 닉네임 차단을 풀었어요. 글과 댓글이 다시 보여요.');
    else toast(kind === 'comment' ? '댓글을 다시 보이게 했어요.' : '글을 다시 보이게 했어요.');
  }
  function restoreAllHidden() {
    loungeSafety.hiddenPosts = [];
    loungeSafety.hiddenComments = [];
    loungeSafety.blockedNicks = [];
    writeSafetyList(SAFETY_HIDDEN_POSTS_KEY, []);
    writeSafetyList(SAFETY_HIDDEN_COMMENTS_KEY, []);
    writeSafetyList(SAFETY_BLOCKED_NICKS_KEY, []);
    renderLounge();
    closeModal('hidden-modal');
    toast('가린 글·댓글·닉네임을 모두 되돌렸어요.');
  }
  function hidePostDirect(key) {
    var info = findAnyPost(key);
    if (!info || info.own) return;
    addHiddenPost(key);
    renderLounge();
    toast('글을 화면에서 가렸어요. 가린 글에서 언제든 되돌릴 수 있어요.');
  }
  function resolveReportTarget(kind, targetKey, postKey) {
    if (kind === 'comment') {
      var c = findSeedComment(targetKey);
      if (!c) return null;
      var pk = c.post_key || postKey || '';
      var p = findAnyPost(pk);
      return {
        kind: 'comment', key: targetKey, postKey: pk, nickname: c.nickname, body: c.body,
        ctx: p ? ('‘' + p.nickname + '’님의 글에 남긴 댓글') : '라운지 댓글'
      };
    }
    var post = findAnyPost(targetKey);
    if (!post || post.own) return null;
    return {
      kind: 'post', key: targetKey, postKey: targetKey, nickname: post.nickname, body: post.body,
      ctx: (D.kinds[post.category] || '기타') + ' · ' + dLabel(post.dDay)
    };
  }
  function syncReportReasons() {
    var btns = document.querySelectorAll('#report-reasons .pk-chip[data-report-reason]');
    for (var i = 0; i < btns.length; i++) {
      btns[i].setAttribute('aria-checked', String(btns[i].getAttribute('data-report-reason') === reportUi.reason));
    }
    var cb = $('report-crisis');
    if (cb) cb.hidden = reportUi.reason !== 'crisis';
  }
  function updateReportCount() {
    var ta = $('report-note'), c = $('report-count');
    if (ta && c) c.textContent = String(ta.value.length) + ' / 200';
  }
  function setReportWarn(msg) {
    var w = $('report-warn');
    if (!w) return;
    if (msg) { w.textContent = msg; w.hidden = false; }
    else { w.textContent = ''; w.hidden = true; }
  }
  function openReportModal(kind, targetKey, postKey) {
    var info = resolveReportTarget(kind, targetKey, postKey);
    if (!info) return;
    reportUi = { kind: kind, targetKey: targetKey, postKey: info.postKey, reason: '' };
    $('report-kicker').textContent = kind === 'comment' ? '라운지 · 댓글 신고' : '라운지 · 글 신고';
    $('report-modal-title').textContent = kind === 'comment' ? '이 댓글을 신고할까요?' : '이 글을 신고할까요?';
    $('report-notice').textContent = '신고 내용은 현재 이 기기에 기록되며, ' + (kind === 'comment' ? '이 댓글' : '이 글') + '은 내 화면에서 바로 가려져요. (실시간 운영자 검토는 공용 DB 연결 후 지원)';
    var box = $('report-target');
    box.innerHTML = '';
    box.appendChild(el('span', 'rt-kind', kind === 'comment' ? '댓글' : '글'));
    box.appendChild(el('span', 'rt-nick', info.nickname));
    box.appendChild(el('span', 'rt-ctx', info.ctx));
    box.appendChild(el('p', 'rt-body', info.body));
    if ($('report-block-nick')) $('report-block-nick').checked = false;
    $('report-note').value = '';
    updateReportCount();
    setReportWarn('');
    syncReportReasons();
    openModal('report-modal');
  }
  function closeReportModal() {
    closeModal('report-modal');
    reportUi = { kind: 'post', targetKey: '', postKey: '', reason: '' };
  }
  function applyLoungeReport(isReport) {
    var kind = reportUi.kind;
    var key = reportUi.targetKey;
    var info = resolveReportTarget(kind, key, reportUi.postKey);
    var blockNick = !!($('report-block-nick') && $('report-block-nick').checked);
    if (isReport) {
      var reason = reportUi.reason;
      if (!reason) { setReportWarn('신고 사유를 하나 골라 주세요.'); return; }
      var rmeta = reportReasonMeta(reason);
      var note = String(($('report-note') && $('report-note').value) || '').replace(/\r\n/g, '\n').trim();
      if (note.length > 200) note = note.slice(0, 200);
      loungeSafety.reports.push({
        id: 'r' + Date.now().toString(36) + Math.random().toString(36).slice(2, 6),
        kind: kind,
        targetKey: key,
        postKey: reportUi.postKey || '',
        nickname: info ? info.nickname : '',
        reason: reason,
        reasonLabel: rmeta ? rmeta.label : reason,
        note: note,
        at: new Date().toISOString()
      });
      writeSafetyList(SAFETY_REPORTS_KEY, loungeSafety.reports);
    }
    if (kind === 'comment') addHiddenComment(key);
    else addHiddenPost(key);
    if (blockNick && info && info.nickname) blockNickname(info.nickname);
    closeReportModal();
    renderLounge();
    if (isReport) toast('신고하고 화면에서 가렸어요.');
    else toast((kind === 'comment' ? '댓글' : '글') + '을 화면에서 가렸어요.');
  }

  function myReact(key, kind) {
    return !!(S.loungeReacts && S.loungeReacts[key] && S.loungeReacts[key][kind]);
  }
  function reactionCount(key, kind) {
    var base = 0;
    var seed = SEED_POST_MAP[key];
    if (seed && seed.reactions) base = Number(seed.reactions[kind]) || 0;
    else if (ownPostById(key)) base = (kind === 'hug') ? 1 : 0; // 새 글은 '저도 이별했어요'가 먼저 안아 드려요
    return base + (myReact(key, kind) ? 1 : 0);
  }
  function commentTotal(key) {
    var seed = SEED_COMMENT_MAP[key] || [];
    var n = 0;
    for (var i = 0; i < seed.length; i++) if (isSeedCommentVisible(seed[i])) n++;
    return n + ((S.loungeComments[key] || []).length);
  }

  function timeAgoFromHours(h) {
    h = Number(h) || 0;
    if (h < 1) return '방금 전';
    if (h < 24) return Math.max(1, Math.round(h)) + '시간 전';
    return Math.round(h / 24) + '일 전';
  }
  function timeAgoFromIso(iso) {
    var t = new Date(iso).getTime();
    if (!isFinite(t)) return '';
    var mins = Math.max(0, Math.round((Date.now() - t) / 60000));
    if (mins < 1) return '방금 전';
    if (mins < 60) return mins + '분 전';
    var hrs = Math.round(mins / 60);
    if (hrs < 24) return hrs + '시간 전';
    return Math.round(hrs / 24) + '일 전';
  }

  function buildLoungeList() {
    var cat = S.loungeCat || 'all';
    var out = [];
    var ups = (S.loungePosts || []).slice().sort(function (a, b) {
      return a.at < b.at ? 1 : (a.at > b.at ? -1 : 0);
    });
    for (var i = 0; i < ups.length; i++) {
      if (cat !== 'all' && ups[i].category !== cat) continue;
      out.push({ key: ups[i].id, own: true, data: ups[i] });
    }
    var seeds = (D.seedPosts || []).slice().sort(function (a, b) {
      return (a.hours_ago || 0) - (b.hours_ago || 0);
    });
    for (var j = 0; j < seeds.length; j++) {
      if (cat !== 'all' && seeds[j].category !== cat) continue;
      out.push({ key: seeds[j].key, own: false, data: seeds[j] });
    }
    return out;
  }

  function buildCrisisNode(extraCls) {
    var h = D.crisisHelp || {};
    var box = el('div', 'crisis-box' + (extraCls ? ' ' + extraCls : ''));
    box.appendChild(el('p', 'crisis-title', h.title || '많이 힘든 밤이구나 싶어요'));
    box.appendChild(el('p', 'crisis-msg', h.message || ''));
    var lines = el('div', 'crisis-lines');
    var arr = h.lines || [];
    for (var i = 0; i < arr.length; i++) {
      var a = el('a', 'crisis-line', null);
      a.href = arr[i].tel || ('tel:' + arr[i].number);
      a.appendChild(el('span', null, arr[i].number + ' · ' + arr[i].label));
      a.appendChild(el('b', null, '전화하기'));
      lines.appendChild(a);
    }
    box.appendChild(lines);
    return box;
  }

  function buildCommentItem(key, c, isOwn) {
    var li = el('li', 'cmt-item');
    var head = el('div', 'cmt-head');
    head.appendChild(el('span', 'cmt-nick', c.nickname));
    if (!isOwn) {
      var b = seniorBadgeFor(c.d_day);
      if (b) head.appendChild(el('span', 'lc-badge b-' + b.id, b.label));
      head.appendChild(el('span', 'cmt-day', dLabel(c.d_day)));
    }
    head.appendChild(el('span', 'cmt-time', isOwn ? timeAgoFromIso(c.at) : timeAgoFromHours(c.hours_ago || 0)));
    if (isOwn) {
      var del = el('button', 'cmt-del', '삭제');
      del.type = 'button';
      del.setAttribute('data-act', 'del-comment');
      del.setAttribute('data-id', c.id);
      head.appendChild(del);
    } else {
      var crep = el('button', 'lc-quiet cmt-quiet', '신고');
      crep.type = 'button';
      crep.setAttribute('data-act', 'report-comment');
      crep.setAttribute('data-cid', commentIdOf(c));
      crep.setAttribute('aria-label', c.nickname + '님의 댓글 신고');
      crep.setAttribute('title', '이 댓글 신고하기');
      head.appendChild(crep);
    }
    li.appendChild(head);
    li.appendChild(el('p', 'cmt-body', c.body));
    return li;
  }

  function buildCommentsInner(key) {
    var box = el('div', 'lc-comments-inner');
    var seedList = (SEED_COMMENT_MAP[key] || []).slice().sort(function (a, b) {
      return (a.hours_ago || 0) - (b.hours_ago || 0);
    }).filter(isSeedCommentVisible);
    var mine = S.loungeComments[key] || [];
    if (!seedList.length && !mine.length) {
      box.appendChild(el('p', 'cmt-empty', '아직 한마디가 없어요. 가장 먼저 따뜻한 말을 건네 보세요.'));
    }
    if (seedList.length || mine.length) {
      var list = el('ul', 'cmt-list');
      for (var i = 0; i < seedList.length; i++) list.appendChild(buildCommentItem(key, seedList[i], false));
      for (var j = 0; j < mine.length; j++) list.appendChild(buildCommentItem(key, mine[j], true));
      box.appendChild(list);
    }
    var form = el('form', 'cmt-form');
    form.setAttribute('novalidate', '');
    form.setAttribute('data-cmt-form', key);
    var inp = document.createElement('input');
    inp.type = 'text';
    inp.maxLength = MAX_COMMENT_CHARS;
    inp.setAttribute('autocomplete', 'off');
    inp.setAttribute('placeholder', '짧고 따뜻한 한마디를 남겨 주세요');
    inp.setAttribute('aria-label', '댓글 입력');
    var sb = el('button', null, '등록');
    sb.type = 'submit';
    form.appendChild(inp);
    form.appendChild(sb);
    box.appendChild(form);
    if (loungeUi.crisisNotes[key]) box.appendChild(buildCrisisNode('cmt-crisis'));
    return box;
  }

  function buildPostCard(entry) {
    var d = entry.data, key = entry.key;
    var card = el('article', 'lounge-card' + (entry.own ? ' is-own' : ''));
    card.setAttribute('data-key', key);

    var head = el('div', 'lc-head');
    var who = el('div', 'lc-who');
    who.appendChild(el('span', 'lc-nick', d.nickname));
    if (entry.own) {
      who.appendChild(el('span', 'lc-own-tag', '나'));
    } else {
      var b = seniorBadgeFor(d.d_day);
      if (b) who.appendChild(el('span', 'lc-badge b-' + b.id, b.label));
      if (d.is_seed) who.appendChild(el('span', 'lc-seed', '✦ 미리 담은 마음'));
    }
    head.appendChild(who);
    var tools = el('div', 'lc-tools');
    tools.appendChild(el('span', 'lc-time', entry.own ? timeAgoFromIso(d.at) : timeAgoFromHours(d.hours_ago || 0)));
    if (!entry.own) {
      var hideBtn = el('button', 'lc-quiet', '가리기');
      hideBtn.type = 'button';
      hideBtn.setAttribute('data-act', 'hide-post');
      hideBtn.setAttribute('aria-label', d.nickname + '님의 글 가리기');
      hideBtn.setAttribute('title', '이 글 가리기');
      tools.appendChild(hideBtn);
      var repBtn = el('button', 'lc-quiet', '신고');
      repBtn.type = 'button';
      repBtn.setAttribute('data-act', 'report-post');
      repBtn.setAttribute('aria-label', d.nickname + '님의 글 신고');
      repBtn.setAttribute('title', '이 글 신고하기');
      tools.appendChild(repBtn);
    }
    head.appendChild(tools);
    card.appendChild(head);

    var meta = el('div', 'lc-meta');
    meta.appendChild(el('span', 'lc-cat', D.kinds[d.category] || '기타'));
    meta.appendChild(el('span', 'lc-day', dLabel(d.d_day)));
    var em = d.emotion ? emotionMeta(d.emotion) : null;
    if (em) {
      var emEl = el('span', 'lc-emo', em.label);
      emEl.style.color = em.color;
      emEl.style.borderColor = em.color + '66';
      meta.appendChild(emEl);
    }
    card.appendChild(meta);

    var body = el('p', 'lc-body', d.body);
    if (entry.own && d.updatedAt) body.appendChild(el('span', 'lc-edited', '(수정됨)'));
    card.appendChild(body);

    var acts = el('div', 'lc-actions');
    for (var i = 0; i < REACTION_KINDS.length; i++) {
      var kind = REACTION_KINDS[i];
      var metaR = REACTION_META[kind];
      var cnt = reactionCount(key, kind);
      var btn = el('button', 'react-btn', null);
      btn.type = 'button';
      btn.setAttribute('data-react', kind);
      btn.setAttribute('aria-pressed', String(myReact(key, kind)));
      btn.setAttribute('aria-label', metaR.label + ' ' + cnt);
      btn.appendChild(el('span', 'rb-ic', metaR.icon));
      btn.appendChild(el('span', null, metaR.label));
      btn.appendChild(el('b', null, String(cnt)));
      acts.appendChild(btn);
    }
    var cbtn = el('button', 'lc-comment-toggle', null);
    cbtn.type = 'button';
    cbtn.setAttribute('data-act', 'comments');
    cbtn.setAttribute('aria-expanded', String(!!loungeUi.openComments[key]));
    cbtn.appendChild(el('span', null, '💬'));
    cbtn.appendChild(el('span', null, '댓글 ' + commentTotal(key)));
    acts.appendChild(cbtn);
    card.appendChild(acts);

    if (entry.own) {
      var own = el('div', 'lc-own');
      var eb = el('button', null, '수정');
      eb.type = 'button'; eb.setAttribute('data-act', 'edit');
      var db = el('button', null, '삭제');
      db.type = 'button'; db.setAttribute('data-act', 'delete');
      own.appendChild(eb); own.appendChild(db);
      card.appendChild(own);
      if (loungeUi.confirmDelete === key) {
        var cf = el('div', 'lc-confirm');
        cf.appendChild(el('p', null, '이 글을 지울까요? 지운 글은 되돌릴 수 없어요.'));
        var cb = el('div', 'lc-confirm-btns');
        var yes = el('button', null, '지우기');
        yes.type = 'button'; yes.setAttribute('data-act', 'delete-yes');
        var no = el('button', null, '취소');
        no.type = 'button'; no.setAttribute('data-act', 'delete-no');
        cb.appendChild(yes); cb.appendChild(no);
        cf.appendChild(cb);
        card.appendChild(cf);
      }
    }

    var cwrap = el('div', 'lc-comments');
    cwrap.hidden = !loungeUi.openComments[key];
    cwrap.appendChild(buildCommentsInner(key));
    card.appendChild(cwrap);
    return card;
  }

  function renderLounge() {
    var box = $('lounge-list');
    if (!box) return;
    var chips = document.querySelectorAll('.lf-chip[data-cat]');
    for (var i = 0; i < chips.length; i++) {
      chips[i].setAttribute('aria-pressed', String(chips[i].getAttribute('data-cat') === (S.loungeCat || 'all')));
    }
    box.innerHTML = '';
    renderHiddenChip();
    var allEntries = buildLoungeList();
    var entries = [];
    for (var k = 0; k < allEntries.length; k++) {
      var ent = allEntries[k];
      if (!ent.own && (isPostHidden(ent.key) || isNickBlocked(ent.data.nickname))) continue;
      entries.push(ent);
    }
    if (!entries.length) {
      box.appendChild(el('p', 'lounge-empty', allEntries.length
        ? '이 유형의 사연을 모두 가려 두었어요. 위의 ‘가린 글 보기 · 되돌리기’에서 언제든 다시 볼 수 있어요.'
        : '이 유형에는 아직 사연이 없어요. 첫 마음 한 조각을 남겨 볼까요?'));
      return;
    }
    for (var j = 0; j < entries.length; j++) box.appendChild(buildPostCard(entries[j]));
  }

  function toggleReaction(key, kind, btn) {
    if (REACTION_KINDS.indexOf(kind) < 0) return;
    if (!S.loungeReacts[key]) S.loungeReacts[key] = {};
    if (S.loungeReacts[key][kind]) delete S.loungeReacts[key][kind];
    else S.loungeReacts[key][kind] = true;
    if (!Object.keys(S.loungeReacts[key]).length) delete S.loungeReacts[key];
    save();
    var active = myReact(key, kind);
    var cnt = reactionCount(key, kind);
    btn.setAttribute('aria-pressed', String(active));
    btn.setAttribute('aria-label', REACTION_META[kind].label + ' ' + cnt);
    var bEl = btn.querySelector('b');
    if (bEl) bEl.textContent = String(cnt);
    renderWarmth();
    var w = computeWarmth();
    if (active) toast(REACTION_META[kind].icon + ' ' + REACTION_META[kind].label + ' 마음을 전했어요 · 회복 온도 ' + w.temp.toFixed(1) + '℃');
    else toast(REACTION_META[kind].label + ' 반응을 풀었어요.');
  }

  function submitComment(key, form) {
    var inp = form.querySelector('input');
    var raw = String((inp && inp.value) || '').replace(/\r\n/g, '\n').trim();
    if (!raw) { toast('한마디를 적어 주세요.'); if (inp) inp.focus(); return; }
    if (raw.length > MAX_COMMENT_CHARS) raw = raw.slice(0, MAX_COMMENT_CHARS);
    if (profanityHit(raw)) { toast(D.blockedMessage || '비방·욕설 표현은 자동 차단돼요.'); return; }
    var sc = scanLoungeText(raw);
    if (!S.loungeComments[key]) S.loungeComments[key] = [];
    S.loungeComments[key].push({
      id: 'c' + Date.now().toString(36) + Math.random().toString(36).slice(2, 6),
      nickname: loungeNickname(),
      dDay: computeDDay(),
      body: sc.masked,
      at: new Date().toISOString()
    });
    save();
    loungeUi.openComments[key] = true;
    if (sc.crisis) loungeUi.crisisNotes[key] = true;
    renderLounge();
    if (sc.crisis) toast('많이 힘든 밤이면 109로 꼭 전화해 주세요. 한마디는 남겨 두었어요.');
    else if (sc.warnings.length) toast(sc.warnings[0]);
    else toast('따뜻한 한마디를 남겼어요.');
  }

  function submitPost() {
    var ta = $('post-body');
    var warn = $('post-warn');
    warn.hidden = true; warn.textContent = '';
    var raw = String(ta.value || '').replace(/\r\n/g, '\n').trim();
    if (raw.length < 2) {
      warn.textContent = '마음을 한 줄만 더 적어 주세요. (2자 이상)';
      warn.hidden = false;
      ta.focus();
      return;
    }
    if (raw.length > MAX_POST_CHARS) raw = raw.slice(0, MAX_POST_CHARS);
    if (profanityHit(raw)) {
      var bm = D.blockedMessage || '비방·욕설 표현은 자동 차단돼요. 따뜻한 말로 다시 적어 주세요.';
      warn.textContent = bm; warn.hidden = false;
      toast(bm);
      return;
    }
    var sc = scanLoungeText(raw);
    if (sc.crisis && !postCrisisAcked) {
      $('post-crisis').hidden = false;
      postCrisisAcked = true;
      $('post-submit').textContent = editingPostId ? '이대로 수정 저장' : '이대로 남기기';
      try { $('post-crisis').scrollIntoView({ behavior: 'smooth', block: 'center' }); } catch (e) {}
      toast('잠깐, 많이 힘든 밤이구나 싶어요. 아래 번호도 꼭 기억해 주세요.');
      return;
    }
    var now = new Date().toISOString();
    var wasEdit = !!editingPostId;
    if (editingPostId) {
      var p = ownPostById(editingPostId);
      if (p) {
        p.category = postKind;
        p.emotion = postEmotion;
        p.body = sc.masked;
        p.updatedAt = now;
      }
    } else {
      S.loungePosts.unshift({
        id: 'p' + Date.now().toString(36) + Math.random().toString(36).slice(2, 6),
        nickname: loungeNickname(),
        category: postKind,
        emotion: postEmotion,
        body: sc.masked,
        dDay: computeDDay(),
        at: now,
        updatedAt: ''
      });
    }
    if (S.loungeCat !== 'all' && S.loungeCat !== postKind) S.loungeCat = 'all';
    save();
    closeModal('post-modal');
    editingPostId = '';
    renderLounge();
    renderWarmth();
    renderToday();
    if (sc.crisis) toast('마음은 잘 남겼어요. 힘들면 109로 꼭 전화해 주세요.');
    else if (sc.warnings.length) toast(sc.warnings[0]);
    else toast(wasEdit ? '글을 다듬었어요.' : '마음 한 조각을 남겼어요. 이 기기에만 저장돼요.');
  }

  function deleteOwnPost(id) {
    var arr = S.loungePosts || [];
    for (var i = arr.length - 1; i >= 0; i--) if (arr[i].id === id) arr.splice(i, 1);
    if (S.loungeReacts) delete S.loungeReacts[id];
    if (S.loungeComments) delete S.loungeComments[id];
    delete loungeUi.crisisNotes[id];
    loungeUi.confirmDelete = '';
    save();
    renderLounge();
    renderWarmth();
    toast('글을 지웠어요.');
  }

  function syncPostKinds() {
    var btns = document.querySelectorAll('#post-kinds .pk-chip[data-post-kind]');
    for (var i = 0; i < btns.length; i++) {
      btns[i].setAttribute('aria-checked', String(btns[i].getAttribute('data-post-kind') === postKind));
    }
  }
  function syncPostEmotions() {
    var btns = document.querySelectorAll('#post-emotions .pk-chip[data-post-emotion]');
    for (var i = 0; i < btns.length; i++) {
      btns[i].setAttribute('aria-checked', String(btns[i].getAttribute('data-post-emotion') === postEmotion));
    }
  }
  function updatePostCount() {
    var ta = $('post-body');
    var elC = $('post-count');
    if (ta && elC) elC.textContent = String(ta.value.length) + ' / ' + MAX_POST_CHARS;
  }
  function openPostModal(editId) {
    var post = editId ? ownPostById(editId) : null;
    editingPostId = post ? post.id : '';
    postKind = post ? post.category : (S.kind || 'love');
    postEmotion = post ? (post.emotion || '') : '';
    postCrisisAcked = false;
    $('post-kicker').textContent = post ? '라운지 · 내 글 고치기' : '라운지 · 글쓰기';
    $('post-modal-title').textContent = post ? '내가 남긴 마음을 다듬어요' : '오늘의 마음을 한 조각 남겨요';
    $('post-submit').textContent = post ? '수정 저장' : '마음 남기기';
    $('post-body').value = post ? post.body : '';
    $('post-warn').hidden = true; $('post-warn').textContent = '';
    $('post-crisis').hidden = true;
    syncPostKinds();
    syncPostEmotions();
    updatePostCount();
    openModal('post-modal');
    try { $('post-body').focus(); } catch (e) {}
  }
  function closePostModal() {
    closeModal('post-modal');
    editingPostId = '';
  }

  // ---- 선배 편지 10통 ----
  function myThanks(key) { return !!(S.loungeThanks && S.loungeThanks[key]); }
  function thanksCount(key) { return Number(S.loungeThanksCounts[key]) || 0; }
  function renderLetters() {
    var box = $('letters-list');
    if (!box) return;
    box.innerHTML = '';
    var arr = D.seedLetters || [];
    for (var i = 0; i < arr.length; i++) {
      var L = arr[i];
      var card = el('article', 'letter-card');
      card.setAttribute('data-letter', L.key);
      var head = el('div', 'lc-who');
      head.appendChild(el('span', 'lc-nick', L.nickname));
      var b = seniorBadgeFor(L.d_day);
      if (b) head.appendChild(el('span', 'lc-badge b-' + b.id, b.label));
      head.appendChild(el('span', 'letter-day', dLabel(L.d_day)));
      card.appendChild(head);
      card.appendChild(el('p', 'letter-body', L.body));
      var tb = el('button', 'thanks-btn', null);
      tb.type = 'button';
      tb.setAttribute('data-letter-thanks', L.key);
      tb.setAttribute('aria-pressed', String(myThanks(L.key)));
      tb.setAttribute('aria-label', L.nickname + ' 선배 편지에 이 말 덕분에 오늘 버텼어요 남기기');
      tb.appendChild(el('span', null, '🤍 이 말 덕분에 오늘 버텼어요'));
      tb.appendChild(el('b', null, String(thanksCount(L.key))));
      card.appendChild(tb);
      box.appendChild(card);
    }
  }
  function openLetters() {
    renderLetters();
    openModal('letters-modal');
  }
  function toggleLetterThanks(key, btn) {
    var on = !myThanks(key);
    if (on) {
      S.loungeThanks[key] = true;
      S.loungeThanksCounts[key] = thanksCount(key) + 1;
    } else {
      delete S.loungeThanks[key];
      S.loungeThanksCounts[key] = Math.max(0, thanksCount(key) - 1);
    }
    save();
    btn.setAttribute('aria-pressed', String(on));
    var bEl = btn.querySelector('b');
    if (bEl) bEl.textContent = String(thanksCount(key));
    renderWarmth();
    if (on) toast('이 말 덕분에 오늘 버텼어요 · 마음이 한 칸 따뜻해졌어요.');
    else toast('반응을 풀었어요.');
  }

  // ==========================================================================
  // 모달 · 배웅 화면
  // ==========================================================================
  function anyOverlayOpen() {
    var ids = ['welcome-modal', 'onboard-modal', 'poem-modal', 'letters-modal', 'post-modal', 'report-modal', 'hidden-modal', 'safety-modal', 'sleep-modal', 'grad-modal', 'farewell-overlay'];
    for (var i = 0; i < ids.length; i++) {
      var elm = $(ids[i]);
      if (elm && !elm.hidden) return true;
    }
    return false;
  }
  function updateBodyLock() {
    if (anyOverlayOpen()) document.body.classList.add('modal-open');
    else document.body.classList.remove('modal-open');
  }
  function openModal(id) {
    var m = $(id);
    if (!m) return;
    m.hidden = false;
    updateBodyLock();
  }
  function closeModal(id) {
    var m = $(id);
    if (!m) return;
    m.hidden = true;
    if (id === 'sleep-modal') { stopSleepBreath(); }
    if (id === 'poem-modal') { /* nothing */ }
    updateBodyLock();
  }

  var bgmWasPlayingBeforeFarewell = false;
  function openFarewell() {
    closeModal('grad-modal');
    bgmWasPlayingBeforeFarewell = !!(bgm && !bgm.paused);
    if (voice && !voice.paused) { try { voice.pause(); } catch (e) {} }
    fadeOutBgmForFarewell();
    $('farewell-confirm').hidden = true;
    $('farewell-wipe').hidden = false;
    $('farewell-hint').textContent = '오늘까지 ' + dLabel(computeDDay()) + ', 여기까지 걸어온 시간이 참 길고도 단단했어요. 이 링크는 마음이 무거운 친구에게도 건네 주세요.';
    $('farewell-overlay').hidden = false;
    updateBodyLock();
  }
  function closeFarewell() {
    $('farewell-overlay').hidden = true;
    updateBodyLock();
    if (bgmWasPlayingBeforeFarewell) {
      bgmWasPlayingBeforeFarewell = false;
      S.bgmOff = false; save();
      startBgm();
    }
  }
  function fadeOutBgmForFarewell() {
    if (!bgm) return;
    if (bgmFadeInt) { clearInterval(bgmFadeInt); bgmFadeInt = null; }
    if (bgm.paused) { updateAudioUI(); return; }
    var from = bgm.volume > 0 ? bgm.volume : BGM_VOL;
    var step = 0, steps = 12;
    bgmFadeInt = setInterval(function () {
      step++;
      try { bgm.volume = Math.max(0, from * (1 - step / steps)); } catch (e) {}
      if (step >= steps) {
        clearInterval(bgmFadeInt); bgmFadeInt = null;
        try { bgm.pause(); bgm.volume = BGM_VOL; } catch (e) {}
        updateAudioUI();
      }
    }, 60);
  }

  // ==========================================================================
  // 오디오 (BGM 4곡 · 목소리 3종 · 수면 타이머 · 4-7-8 호흡)
  // ==========================================================================
  var BGM_VOL = 0.22;
  var DUCK_VOL = 0.10;
  var BGM_TRACKS = [
    { file: 'audio/bgm.mp3', name: '새벽 피아노' },
    { file: 'audio/bgm_guitar.mp3', name: '따뜻한 기타' },
    { file: 'audio/bgm_rain.mp3', name: '빗소리와 오르골' },
    { file: 'audio/bgm_moon.mp3', name: '달빛 앰비언트' }
  ];
  var VOICE_TRACKS = [
    { file: 'audio/voice_letter.mp3', chip: '위로 편지', sub: '위로 편지 · 1분 10초 · 오늘 하루도 수고했어요', fallback: 70 },
    { file: 'audio/voice_poems.mp3', chip: '시 낭독', sub: '시 낭독 3편 · 1분 16초', fallback: 76 },
    { file: 'audio/voice_story.mp3', chip: '밤의 에세이', sub: '밤의 에세이 · 등불 하나 · 1분 13초', fallback: 73 }
  ];
  var bgm = null, voice = null;
  var bgmGestureArmed = false, gestureFired = false;
  var bgmFadeInt = null;
  var sleepTimer = { active: false, endAt: 0, int: null, fading: false, fadeInt: null };
  var sleepBreath = { on: false, startAt: 0, int: null };

  function bgmIsPlaying() { return !!(bgm && !bgm.paused); }
  function voiceIsPlaying() { return !!(voice && !voice.paused && !voice.ended); }

  function applyVolumes() {
    if (!bgm) return;
    if (sleepTimer.fading) return;
    try { bgm.volume = voiceIsPlaying() ? DUCK_VOL : BGM_VOL; } catch (e) {}
  }
  function updateAudioUI() {
    var btn = $('bgm-toggle');
    if (btn) {
      var playing = bgmIsPlaying();
      btn.setAttribute('aria-pressed', String(playing));
      btn.setAttribute('aria-label', playing ? '배경음악 잠시 끄기' : '배경음악 켜기');
      btn.setAttribute('title', playing ? '배경음악 끄기' : '배경음악 켜기');
    }
    var chips = document.querySelectorAll('.bgm-chip[data-bgm-track]');
    for (var i = 0; i < chips.length; i++) {
      chips[i].setAttribute('aria-pressed', String((parseInt(chips[i].getAttribute('data-bgm-track'), 10) || 0) === S.bgmTrack));
    }
  }
  function updateVoiceUI() {
    if (!voice) return;
    var vt = VOICE_TRACKS[S.voiceIdx] || VOICE_TRACKS[0];
    var dur = (isFinite(voice.duration) && voice.duration > 0) ? voice.duration : vt.fallback;
    var cur = voice.currentTime || 0;
    var pct = clamp(cur / dur * 100, 0, 100);
    $('voice-fill').style.width = pct + '%';
    $('voice-track').setAttribute('aria-valuenow', String(Math.round(pct)));
    var left = Math.max(0, Math.ceil(dur - cur));
    $('voice-time').textContent = '남은 ' + Math.floor(left / 60) + ':' + pad2(left % 60);
    var btn = $('voice-toggle');
    var playing = voiceIsPlaying();
    btn.setAttribute('aria-pressed', String(playing));
    btn.setAttribute('aria-label', (playing ? '목소리 편지 일시정지' : '목소리 편지 재생') + ' · ' + vt.chip);
    btn.innerHTML = '<span class="ic" aria-hidden="true">' + (playing
      ? '<svg viewBox="0 0 24 24" fill="currentColor"><path d="M7.5 5.5h3.2v13H7.5zM13.3 5.5h3.2v13h-3.2z"/></svg>'
      : '<svg viewBox="0 0 24 24" fill="currentColor"><path d="M8 5.5v13l10.5-6.5z"/></svg>') + '</span>';
    var chips = document.querySelectorAll('.voice-chip[data-voice-track]');
    for (var i = 0; i < chips.length; i++) {
      chips[i].setAttribute('aria-pressed', String((parseInt(chips[i].getAttribute('data-voice-track'), 10) || 0) === S.voiceIdx));
    }
    $('voice-sub').textContent = vt.sub;
  }
  function armGesture() {
    if (bgmGestureArmed) return;
    bgmGestureArmed = true;
    var events = ['pointerdown', 'touchstart', 'click'];
    function handler() {
      if (gestureFired) return;
      gestureFired = true;
      for (var i = 0; i < events.length; i++) document.removeEventListener(events[i], handler, false);
      if (S.bgmOff) return;
      if (sleepTimer.active && S.sleepMode === 'voice') return;
      if (bgm && bgm.paused && !sleepTimer.fading) startBgm();
    }
    for (var i = 0; i < events.length; i++) document.addEventListener(events[i], handler, { passive: true });
  }
  function startBgm() {
    if (!bgm) return;
    if (S.bgmOff) return;
    try { bgm.volume = voiceIsPlaying() ? DUCK_VOL : BGM_VOL; } catch (e) {}
    try {
      var p = bgm.play();
      if (p && typeof p.catch === 'function') {
        p.catch(function () { armGesture(); });
      }
      updateAudioUI();
    } catch (e) { armGesture(); }
  }
  function toggleBgm() {
    if (!bgm) return;
    if (bgm.paused) {
      S.bgmOff = false; save();
      startBgm();
      toast('배경음악을 켰어요 ♪');
    } else {
      try { bgm.pause(); } catch (e) {}
      S.bgmOff = true; save();
      updateAudioUI();
      toast('배경음악을 잠시 껐어요.');
    }
  }
  function loadBgmTrack(idx, play) {
    if (!bgm) return;
    idx = ((idx % BGM_TRACKS.length) + BGM_TRACKS.length) % BGM_TRACKS.length;
    S.bgmTrack = idx; save();
    var want = BGM_TRACKS[idx].file;
    if (bgm.getAttribute('src') !== want) {
      try { bgm.src = want; bgm.load(); } catch (e) {}
    }
    bgm.loop = false;
    if (play) { S.bgmOff = false; save(); startBgm(); }
    updateAudioUI();
  }
  function nextBgm() {
    loadBgmTrack((S.bgmTrack + 1) % BGM_TRACKS.length, true);
  }
  function loadVoiceTrack(idx, autoPlay) {
    if (!voice) return;
    idx = ((idx % VOICE_TRACKS.length) + VOICE_TRACKS.length) % VOICE_TRACKS.length;
    S.voiceIdx = idx; save();
    var want = VOICE_TRACKS[idx].file;
    if (voice.getAttribute('src') !== want) {
      try { voice.src = want; voice.load(); } catch (e) {}
    }
    if (autoPlay) startVoice();
    updateVoiceUI();
  }
  function startVoice() {
    if (!voice) return;
    try {
      if (voice.ended || voice.currentTime >= (voice.duration || Infinity)) voice.currentTime = 0;
      var p = voice.play();
      if (p && typeof p.catch === 'function') {
        p.catch(function () { toast('목소리를 재생하지 못했어요. 잠시 후 다시 눌러 주세요.'); });
      }
    } catch (e) { toast('목소리를 재생하지 못했어요. 잠시 후 다시 눌러 주세요.'); }
    applyVolumes();
    updateVoiceUI();
  }
  function toggleVoice() {
    if (!voice) return;
    if (voice.paused) startVoice();
    else { try { voice.pause(); } catch (e) {} updateVoiceUI(); applyVolumes(); }
  }
  function initAudio() {
    bgm = $('bgm');
    voice = $('voice');
    if (!bgm || !voice) return;
    bgm.volume = BGM_VOL; voice.volume = 1;
    loadBgmTrack(clamp(parseInt(S.bgmTrack, 10) || 0, 0, BGM_TRACKS.length - 1), false);
    S.voiceIdx = clamp(parseInt(S.voiceIdx, 10) || 0, 0, VOICE_TRACKS.length - 1);
    var wantV = VOICE_TRACKS[S.voiceIdx].file;
    if (voice.getAttribute('src') !== wantV) voice.src = wantV;
    updateVoiceUI();

    bgm.addEventListener('ended', function () {
      if (sleepTimer.fading) return;
      if (S.bgmOff) return;
      if (sleepTimer.active && S.sleepMode === 'voice') return;
      nextBgm();
    });
    bgm.addEventListener('play', updateAudioUI);
    bgm.addEventListener('pause', updateAudioUI);
    voice.addEventListener('timeupdate', updateVoiceUI);
    voice.addEventListener('loadedmetadata', updateVoiceUI);
    voice.addEventListener('play', function () { applyVolumes(); updateVoiceUI(); });
    voice.addEventListener('pause', function () { applyVolumes(); updateVoiceUI(); });
    voice.addEventListener('ended', function () { applyVolumes(); updateVoiceUI(); });

    // 자동 재생 시도 → 막히면 첫 터치에 재생
    if (!S.bgmOff) {
      setTimeout(function () {
        if (!bgm.paused) return;
        if (sleepTimer.active && S.sleepMode === 'voice') return;
        try {
          var p = bgm.play();
          if (p && typeof p.catch === 'function') p.catch(function () { armGesture(); });
          updateAudioUI();
        } catch (e) { armGesture(); }
      }, 250);
    }
  }

  // ---- 수면 타이머 ----
  function renderSleepChips() {
    var mins = document.querySelectorAll('.sleep-chip[data-sleep-min]');
    for (var i = 0; i < mins.length; i++) {
      var v = parseInt(mins[i].getAttribute('data-sleep-min'), 10);
      mins[i].setAttribute('aria-pressed', String(v === Number(S.sleepMin)));
      mins[i].disabled = sleepTimer.active;
    }
    var modes = document.querySelectorAll('.sleep-chip[data-sleep-mode]');
    for (var j = 0; j < modes.length; j++) {
      modes[j].setAttribute('aria-pressed', String(modes[j].getAttribute('data-sleep-mode') === S.sleepMode));
      modes[j].disabled = sleepTimer.active;
    }
  }
  function renderSleepTimer() {
    var timeEl = $('sleep-timer-time');
    var btn = $('sleep-timer-toggle');
    var box = document.querySelector('.sleep-timer');
    if (sleepTimer.active) {
      var remain = Math.max(0, sleepTimer.endAt - Date.now());
      timeEl.textContent = fmtClock(remain / 1000);
      btn.textContent = '수면 타이머 취소';
      box.classList.add('is-running');
    } else {
      timeEl.textContent = fmtClock(Number(S.sleepMin) * 60);
      btn.textContent = S.sleepMin + '분 수면 타이머 시작';
      box.classList.remove('is-running');
    }
    renderSleepChips();
  }
  function sleepTimerTick() {
    if (!sleepTimer.active) return;
    var remain = sleepTimer.endAt - Date.now();
    if (remain <= 0) { finishSleepTimer(); return; }
    $('sleep-timer-time').textContent = fmtClock(remain / 1000);
  }
  function startSleepTimer() {
    var mins = Number(S.sleepMin) || 10;
    var mode = S.sleepMode || 'music';
    if (sleepTimer.fadeInt) { clearInterval(sleepTimer.fadeInt); sleepTimer.fadeInt = null; }
    sleepTimer.active = true;
    sleepTimer.endAt = Date.now() + mins * 60000;
    sleepTimer.fading = false;
    try { voice.volume = 1; bgm.volume = BGM_VOL; } catch (e) {}
    if (sleepTimer.int) clearInterval(sleepTimer.int);
    sleepTimer.int = setInterval(sleepTimerTick, 250);
    if (mode === 'music') {
      try { voice.pause(); } catch (e) {}
      voice.loop = false;
      S.bgmOff = false; save();
      startBgm();
    } else if (mode === 'both') {
      S.bgmOff = false; save();
      startBgm();
      voice.loop = false;
      try { voice.currentTime = 0; } catch (e) {}
      startVoice();
    } else {
      try { bgm.pause(); } catch (e) {}
      voice.loop = true;
      try { voice.currentTime = 0; } catch (e) {}
      startVoice();
    }
    renderSleepTimer();
    toast(mins + '분 수면 타이머를 시작했어요. 편히 쉬세요 🌙');
  }
  function cancelSleepTimer() {
    if (sleepTimer.int) { clearInterval(sleepTimer.int); sleepTimer.int = null; }
    if (sleepTimer.fadeInt) { clearInterval(sleepTimer.fadeInt); sleepTimer.fadeInt = null; }
    sleepTimer.active = false;
    sleepTimer.fading = false;
    if (voice) { voice.loop = false; try { voice.volume = 1; } catch (e) {} }
    if (bgm) { try { bgm.volume = voiceIsPlaying() ? DUCK_VOL : BGM_VOL; } catch (e) {} }
    renderSleepTimer();
    toast('수면 타이머를 멈췄어요.');
  }
  function toggleSleepTimer() {
    if (sleepTimer.active) cancelSleepTimer();
    else startSleepTimer();
  }
  function finishSleepTimer() {
    if (sleepTimer.int) { clearInterval(sleepTimer.int); sleepTimer.int = null; }
    sleepTimer.active = false;
    sleepTimer.fading = true;
    var bgmFrom = bgm ? bgm.volume : 0;
    var voiceFrom = voice ? voice.volume : 1;
    var step = 0, steps = 30;
    if (sleepTimer.fadeInt) clearInterval(sleepTimer.fadeInt);
    sleepTimer.fadeInt = setInterval(function () {
      step++;
      var k = 1 - step / steps;
      try { bgm.volume = Math.max(0, bgmFrom * k); } catch (e) {}
      try { voice.volume = Math.max(0, voiceFrom * k); } catch (e) {}
      if (step >= steps) {
        clearInterval(sleepTimer.fadeInt); sleepTimer.fadeInt = null;
        try { bgm.pause(); bgm.volume = BGM_VOL; } catch (e) {}
        try { voice.pause(); voice.loop = false; voice.volume = 1; voice.currentTime = 0; } catch (e) {}
        sleepTimer.fading = false;
        renderSleepTimer();
        updateAudioUI();
        updateVoiceUI();
        toast('수면 타이머가 끝났어요. 편히 쉬세요 🌙');
      }
    }, 150);
    renderSleepTimer();
  }

  // ---- 잠 모달 4-7-8 호흡 ----
  function stopSleepBreath() {
    if (sleepBreath.int) { clearInterval(sleepBreath.int); sleepBreath.int = null; }
    sleepBreath.on = false;
    var btn = $('sleep-breath-toggle');
    if (btn) btn.textContent = '4-7-8 호흡 시작';
    var ball = $('sleep-ball');
    if (ball) { ball.style.transition = 'transform 1s ease-in-out'; ball.style.transform = 'scale(.86)'; }
    var ph = $('sleep-breath-phase'); if (ph) ph.textContent = '편히 쉬어요';
    var ct = $('sleep-breath-count'); if (ct) ct.textContent = '4 · 7 · 8';
  }
  function sleepBreathTick() {
    if (!sleepBreath.on) return;
    var elapsed = (Date.now() - sleepBreath.startAt) / 1000;
    var t = elapsed % 19;
    var ball = $('sleep-ball');
    var ph = $('sleep-breath-phase');
    var ct = $('sleep-breath-count');
    var scale, phaseText, remain;
    if (t < 4) {
      phaseText = '들이마시기'; remain = Math.ceil(4 - t);
      scale = 0.86 + (1.06 - 0.86) * (t / 4);
    } else if (t < 11) {
      phaseText = '멈추기'; remain = Math.ceil(11 - t);
      scale = 1.06;
    } else {
      phaseText = '천천히 내쉬기'; remain = Math.ceil(19 - t);
      scale = 1.06 - (1.06 - 0.86) * ((t - 11) / 8);
    }
    ball.style.transition = 'transform .18s linear';
    ball.style.transform = 'scale(' + scale.toFixed(3) + ')';
    ph.textContent = phaseText;
    ct.textContent = String(Math.max(1, remain));
  }
  function toggleSleepBreath() {
    if (sleepBreath.on) { stopSleepBreath(); return; }
    sleepBreath.on = true;
    sleepBreath.startAt = Date.now();
    sleepBreath.int = setInterval(sleepBreathTick, 100);
    $('sleep-breath-toggle').textContent = '4-7-8 호흡 멈추기';
    sleepBreathTick();
  }

  // ==========================================================================
  // 웰컴 · 온보딩
  // ==========================================================================
  var obKind = 'love';
  function syncObKinds() {
    var btns = document.querySelectorAll('#ob-kinds .ob-kind');
    for (var i = 0; i < btns.length; i++) btns[i].setAttribute('aria-checked', String(btns[i].getAttribute('data-ob-kind') === obKind));
  }
  function openOnboard() {
    obKind = 'love';
    syncObKinds();
    var dInp = $('ob-date');
    dInp.value = '';
    dInp.max = todayStr();
    dInp.hidden = false;
    $('ob-rough-chips').hidden = true;
    var rt = $('ob-rough-toggle');
    rt.setAttribute('aria-expanded', 'false');
    rt.textContent = '정확한 날짜가 기억 안 나요';
    var chips = document.querySelectorAll('#ob-rough-chips .rough-chip');
    for (var i = 0; i < chips.length; i++) chips[i].setAttribute('aria-pressed', 'false');
    $('ob-date-hint').textContent = '오늘까지의 날짜만 고를 수 있어요.';
    $('onboard-modal').hidden = false;
    updateBodyLock();
  }
  function roughLabelFor(days) {
    if (days === 3) return '일주일 안';
    if (days === 30) return '한 달쯤';
    if (days === 120) return '몇 달 전';
    if (days === 400) return '1년 넘게';
    return '대략';
  }
  function finishOnboard(kind, dateVal, silentMsg) {
    S.kind = kind;
    S.breakupDate = dateVal;
    S.onboarded = true;
    S.quoteDate = todayStr();
    S.quoteOffset = 0;
    S.tonightKey = '';
    S.tonightDate = '';
    save();
    $('onboard-modal').hidden = true;
    updateBodyLock();
    renderAll();
    if (silentMsg) toast(silentMsg);
    else toast(dLabel(computeDDay()) + ' — 당신의 밤에 맞춰 두었어요.');
    if (!S.bgmOff && bgm && bgm.paused) startBgm();
  }

  // ==========================================================================
  // 탭 · 라우팅 · 전체 렌더
  // ==========================================================================
  var TABS = ['today', 'lounge', 'block', 'test', 'me'];
  function switchTab(tab, skipHash) {
    if (TABS.indexOf(tab) < 0) tab = 'today';
    for (var i = 0; i < TABS.length; i++) {
      var v = $('view-' + TABS[i]);
      if (v) v.hidden = TABS[i] !== tab;
      var b = document.querySelector('.tab[data-tab="' + TABS[i] + '"]');
      if (b) b.setAttribute('aria-selected', String(TABS[i] === tab));
    }
    if (tab === 'today') renderToday();
    else if (tab === 'lounge') renderLounge();
    else if (tab === 'block') { renderVault(); renderMantra(); renderHoldUI(); updateUnsentCount(); }
    else if (tab === 'test') syncTestView();
    else if (tab === 'me') { renderMe(); renderWarmth(); renderTonight(); renderBadges(); }
    if (!skipHash) {
      try { history.replaceState(null, '', '#' + tab); } catch (e) {}
    }
    try { window.scrollTo(0, 0); } catch (e) {}
  }
  function renderAll() {
    renderToday();
    renderLounge();
    renderWarmth();
    renderMe();
    renderTonight();
    renderBadges();
    renderVault();
    renderMantra();
    renderHoldUI();
    updateUnsentCount();
    updateAudioUI();
    updateVoiceUI();
    renderSleepTimer();
    syncTestView();
  }

  // ==========================================================================
  // 이벤트 연결
  // ==========================================================================
  function bindEvents() {
    // 탭
    var tabs = document.querySelectorAll('.tab[data-tab]');
    for (var i = 0; i < tabs.length; i++) {
      (function (btn) {
        btn.addEventListener('click', function () { switchTab(btn.getAttribute('data-tab')); });
      })(tabs[i]);
    }
    var gotos = document.querySelectorAll('[data-goto]');
    for (var g = 0; g < gotos.length; g++) {
      (function (btn) {
        btn.addEventListener('click', function () { switchTab(btn.getAttribute('data-goto')); });
      })(gotos[g]);
    }

    // 헤더
    $('bgm-toggle').addEventListener('click', toggleBgm);
    $('sleep-open').addEventListener('click', function () { openSleep(); });
    $('sleep-open-2').addEventListener('click', function () { openSleep(); });

    // 라운지 (탭 2)
    $('letters-open').addEventListener('click', openLetters);
    $('post-open').addEventListener('click', function () { openPostModal(''); });
    var loungeChips = document.querySelectorAll('.lf-chip[data-cat]');
    for (var lc = 0; lc < loungeChips.length; lc++) {
      (function (chip) {
        chip.addEventListener('click', function () {
          S.loungeCat = chip.getAttribute('data-cat') || 'all';
          save();
          renderLounge();
        });
      })(loungeChips[lc]);
    }
    var closeLetters = document.querySelectorAll('[data-close-letters]');
    for (var cl = 0; cl < closeLetters.length; cl++) closeLetters[cl].addEventListener('click', function () { closeModal('letters-modal'); });
    var closePosts = document.querySelectorAll('[data-close-post]');
    for (var cp = 0; cp < closePosts.length; cp++) closePosts[cp].addEventListener('click', closePostModal);
    $('post-cancel').addEventListener('click', closePostModal);
    $('post-body').addEventListener('input', updatePostCount);
    $('post-form').addEventListener('submit', function (e) { e.preventDefault(); submitPost(); });
    $('letters-list').addEventListener('click', function (e) {
      var root = this;
      var t = e.target;
      while (t && t !== root && !(t.getAttribute && t.getAttribute('data-letter-thanks'))) t = t.parentNode;
      if (!t || t === root) return;
      toggleLetterThanks(t.getAttribute('data-letter-thanks'), t);
    });
    // 글쓰기 모달: 감정 칩 생성 · 유형 칩 · 위기 안내 채우기
    var emBox = $('post-emotions');
    if (emBox) {
      emBox.innerHTML = '';
      var ems = D.emotions || [];
      for (var e = 0; e < ems.length; e++) {
        (function (emo) {
          var b = el('button', 'pk-chip pk-emo', emo.label);
          b.type = 'button';
          b.setAttribute('role', 'radio');
          b.setAttribute('aria-checked', 'false');
          b.setAttribute('data-post-emotion', emo.key);
          b.addEventListener('click', function () {
            postEmotion = (postEmotion === emo.key) ? '' : emo.key;
            syncPostEmotions();
          });
          emBox.appendChild(b);
        })(ems[e]);
      }
    }
    var postKindChips = document.querySelectorAll('#post-kinds .pk-chip[data-post-kind]');
    for (var pk2 = 0; pk2 < postKindChips.length; pk2++) {
      (function (btn) {
        btn.addEventListener('click', function () {
          postKind = btn.getAttribute('data-post-kind') || 'love';
          syncPostKinds();
        });
      })(postKindChips[pk2]);
    }
    var ch = D.crisisHelp || {};
    if ($('post-crisis-title')) $('post-crisis-title').textContent = ch.title || '';
    if ($('post-crisis-msg')) $('post-crisis-msg').textContent = ch.message || '';
    var pcl = $('post-crisis-lines');
    if (pcl) {
      pcl.innerHTML = '';
      var chl = ch.lines || [];
      for (var ci2 = 0; ci2 < chl.length; ci2++) {
        var ca = el('a', 'crisis-line', null);
        ca.href = chl[ci2].tel || ('tel:' + chl[ci2].number);
        ca.appendChild(el('span', null, chl[ci2].number + ' · ' + chl[ci2].label));
        ca.appendChild(el('b', null, '전화하기'));
        pcl.appendChild(ca);
      }
    }
    // 라운지 목록 (반응 · 댓글 보기 · 수정 · 삭제) — 이벤트 위임
    $('lounge-list').addEventListener('click', function (e) {
      var listRoot = this;
      var t = e.target;
      while (t && t !== listRoot && !(t.getAttribute && (t.getAttribute('data-react') || t.getAttribute('data-act')))) t = t.parentNode;
      if (!t || t === listRoot) return;
      var card = t;
      while (card && card !== listRoot && !(card.classList && card.classList.contains('lounge-card'))) card = card.parentNode;
      if (!card || card === listRoot) return;
      var key = card.getAttribute('data-key');
      var reactKind = t.getAttribute('data-react');
      if (reactKind) { toggleReaction(key, reactKind, t); return; }
      var act = t.getAttribute('data-act');
      if (act === 'comments') {
        loungeUi.openComments[key] = !loungeUi.openComments[key];
        var cw = card.querySelector('.lc-comments');
        if (cw) cw.hidden = !loungeUi.openComments[key];
        t.setAttribute('aria-expanded', String(!!loungeUi.openComments[key]));
        if (loungeUi.openComments[key]) {
          var ci = card.querySelector('.lc-comments input');
          if (ci) { try { ci.focus(); } catch (err) {} }
        }
      } else if (act === 'edit') {
        openPostModal(key);
      } else if (act === 'delete') {
        loungeUi.confirmDelete = key;
        renderLounge();
      } else if (act === 'delete-no') {
        loungeUi.confirmDelete = '';
        renderLounge();
      } else if (act === 'delete-yes') {
        deleteOwnPost(key);
      } else if (act === 'del-comment') {
        var cid = t.getAttribute('data-id');
        var clist = S.loungeComments[key];
        if (!clist) return;
        for (var di = clist.length - 1; di >= 0; di--) if (clist[di].id === cid) clist.splice(di, 1);
        save();
        renderLounge();
        toast('댓글을 지웠어요.');
      } else if (act === 'hide-post') {
        hidePostDirect(key);
      } else if (act === 'report-post') {
        openReportModal('post', key, key);
      } else if (act === 'report-comment') {
        openReportModal('comment', t.getAttribute('data-cid'), key);
      }
    });
    $('lounge-list').addEventListener('submit', function (e) {
      var f = e.target;
      if (!f || !f.getAttribute || !f.getAttribute('data-cmt-form')) return;
      e.preventDefault();
      submitComment(f.getAttribute('data-cmt-form'), f);
    });

    // 라운지 안전: 신고 모달 · 가린 글 보기/되돌리기 · 커뮤니티 안전 원칙
    var reportReasons = document.querySelectorAll('#report-reasons .pk-chip[data-report-reason]');
    for (var rr = 0; rr < reportReasons.length; rr++) {
      (function (btn) {
        btn.addEventListener('click', function () {
          reportUi.reason = btn.getAttribute('data-report-reason') || '';
          setReportWarn('');
          syncReportReasons();
        });
      })(reportReasons[rr]);
    }
    var closeReports = document.querySelectorAll('[data-close-report]');
    for (var cr = 0; cr < closeReports.length; cr++) closeReports[cr].addEventListener('click', closeReportModal);
    $('report-submit').addEventListener('click', function () { applyLoungeReport(true); });
    $('report-hide-only').addEventListener('click', function () { applyLoungeReport(false); });
    $('report-note').addEventListener('input', updateReportCount);
    if ($('report-crisis-title')) $('report-crisis-title').textContent = '지금 바로 도움이 필요할 수 있어요';
    if ($('report-crisis-msg')) $('report-crisis-msg').textContent = '위험·자해가 걱정되는 글이 보인다면, 망설이지 말고 아래 번호로 연락해 주세요. 지금 바로 도움을 요청해도 괜찮아요.';
    var rcl = $('report-crisis-lines');
    if (rcl) {
      rcl.innerHTML = '';
      var rclines = (D.crisisHelp && D.crisisHelp.lines) || [
        { number: '109', label: '자살예방 상담전화 · 24시간', tel: 'tel:109' },
        { number: '119', label: '구급 · 구조', tel: 'tel:119' },
        { number: '112', label: '경찰', tel: 'tel:112' }
      ];
      for (var rli = 0; rli < rclines.length; rli++) {
        var rla = el('a', 'crisis-line', null);
        rla.href = rclines[rli].tel || ('tel:' + rclines[rli].number);
        rla.appendChild(el('span', null, rclines[rli].number + ' · ' + rclines[rli].label));
        rla.appendChild(el('b', null, '전화하기'));
        rcl.appendChild(rla);
      }
    }
    $('lounge-hidden-chip').addEventListener('click', function () { renderHiddenModal(); openModal('hidden-modal'); });
    var closeHiddens = document.querySelectorAll('[data-close-hidden]');
    for (var chd = 0; chd < closeHiddens.length; chd++) closeHiddens[chd].addEventListener('click', function () { closeModal('hidden-modal'); });
    $('hidden-close-btn').addEventListener('click', function () { closeModal('hidden-modal'); });
    $('hidden-restore-all').addEventListener('click', restoreAllHidden);
    $('hidden-list').addEventListener('click', function (e) {
      var root = this, t = e.target;
      while (t && t !== root && !(t.getAttribute && t.getAttribute('data-restore-kind'))) t = t.parentNode;
      if (!t || t === root) return;
      restoreHidden(t.getAttribute('data-restore-kind'), t.getAttribute('data-restore-key'));
    });
    $('safety-open').addEventListener('click', function () { openModal('safety-modal'); });
    var closeSafeties = document.querySelectorAll('[data-close-safety]');
    for (var csf = 0; csf < closeSafeties.length; csf++) closeSafeties[csf].addEventListener('click', function () { closeModal('safety-modal'); });

    // 앱처럼 홈 화면에 두기 (PWA) — Android Chrome 설치 배너가 가능할 때만 버튼 노출
    window.addEventListener('beforeinstallprompt', function (e) {
      e.preventDefault();
      deferredInstallPrompt = e;
      if ($('install-now')) $('install-now').hidden = false;
    });
    window.addEventListener('appinstalled', function () {
      deferredInstallPrompt = null;
      if ($('install-now')) $('install-now').hidden = true;
      toast('홈 화면에 추가했어요. 이제 앱처럼 열 수 있어요.');
    });
    $('install-now').addEventListener('click', function () {
      if (!deferredInstallPrompt) return;
      var p = deferredInstallPrompt;
      deferredInstallPrompt = null;
      $('install-now').hidden = true;
      try {
        p.prompt();
        if (p.userChoice && p.userChoice.then) {
          p.userChoice.then(function (res) {
            if (res && res.outcome === 'accepted') toast('홈 화면에 추가했어요. 이제 앱처럼 열 수 있어요.');
          });
        }
      } catch (e) {}
    });
    try {
      if (window.matchMedia && window.matchMedia('(display-mode: standalone)').matches) {
        if ($('install-now')) $('install-now').hidden = true;
        if ($('install-note')) $('install-note').textContent = '지금은 홈 화면 앱처럼 열고 있어요. 이 방은 늘 불을 켜 두고 있을게요.';
      }
    } catch (e) {}

    // 웰컴 · 온보딩
    $('welcome-ack').addEventListener('click', function () {
      S.welcomed = true; save();
      $('welcome-modal').hidden = true;
      if (!S.onboarded) openOnboard();
      else updateBodyLock();
      if (!S.bgmOff && bgm && bgm.paused) startBgm();
    });
    var obKinds = document.querySelectorAll('#ob-kinds .ob-kind');
    for (var k = 0; k < obKinds.length; k++) {
      (function (btn) {
        btn.addEventListener('click', function () { obKind = btn.getAttribute('data-ob-kind'); syncObKinds(); });
      })(obKinds[k]);
    }
    $('ob-rough-toggle').addEventListener('click', function () {
      var box = $('ob-rough-chips'), inp = $('ob-date'), btn = $('ob-rough-toggle');
      if (box.hidden) {
        box.hidden = false; inp.hidden = true;
        btn.setAttribute('aria-expanded', 'true');
        btn.textContent = '직접 날짜를 고를게요';
      } else {
        box.hidden = true; inp.hidden = false;
        btn.setAttribute('aria-expanded', 'false');
        btn.textContent = '정확한 날짜가 기억 안 나요';
        var chips = box.querySelectorAll('.rough-chip');
        for (var c = 0; c < chips.length; c++) chips[c].setAttribute('aria-pressed', 'false');
        $('ob-date-hint').textContent = '오늘까지의 날짜만 고를 수 있어요.';
      }
    });
    var obRoughs = document.querySelectorAll('#ob-rough-chips .rough-chip');
    for (var r = 0; r < obRoughs.length; r++) {
      (function (chip) {
        chip.addEventListener('click', function () {
          var days = parseInt(chip.getAttribute('data-rough-days'), 10) || 3;
          var val = dateMinusDays(days);
          $('ob-date').value = val;
          var all = document.querySelectorAll('#ob-rough-chips .rough-chip');
          for (var c = 0; c < all.length; c++) all[c].setAttribute('aria-pressed', String(all[c] === chip));
          $('ob-date-hint').textContent = roughLabelFor(days) + ' → ' + fmtDateDot(val) + ' 근처로 맞춰 둘게요. 언제든 바꿀 수 있어요.';
        });
      })(obRoughs[r]);
    }
    $('ob-date').addEventListener('change', function () {
      var all = document.querySelectorAll('#ob-rough-chips .rough-chip');
      for (var c = 0; c < all.length; c++) all[c].setAttribute('aria-pressed', 'false');
      $('ob-date-hint').textContent = '오늘까지의 날짜만 고를 수 있어요.';
    });
    $('ob-submit').addEventListener('click', function () {
      var val = $('ob-date').value;
      var today = todayStr();
      if (!val) {
        $('ob-date-hint').textContent = '날짜를 골라 주세요. 기억이 안 나면 위의 \'정확한 날짜가 기억 안 나요\'를 눌러 보세요.';
        return;
      }
      if (val > today) val = today;
      finishOnboard(obKind, val, null);
    });
    $('ob-later').addEventListener('click', function () {
      finishOnboard('love', todayStr(), '오늘부터 D+1로 시작해요. 날짜는 나의 D+에서 언제든 바꿀 수 있어요.');
    });

    // 오늘 탭
    $('quote-next').addEventListener('click', nextQuote);
    $('poem-open').addEventListener('click', function () { renderPoem(); openModal('poem-modal'); });
    $('poem-next').addEventListener('click', nextPoem);
    var closePoems = document.querySelectorAll('[data-close-poem]');
    for (var p = 0; p < closePoems.length; p++) closePoems[p].addEventListener('click', function () { closeModal('poem-modal'); });

    // 잠 모달
    var closeSleeps = document.querySelectorAll('[data-close-sleep]');
    for (var s = 0; s < closeSleeps.length; s++) closeSleeps[s].addEventListener('click', function () { closeModal('sleep-modal'); });
    $('bgm-next').addEventListener('click', nextBgm);
    var bgmChips = document.querySelectorAll('.bgm-chip[data-bgm-track]');
    for (var b = 0; b < bgmChips.length; b++) {
      (function (chip) {
        chip.addEventListener('click', function () {
          loadBgmTrack(parseInt(chip.getAttribute('data-bgm-track'), 10) || 0, true);
        });
      })(bgmChips[b]);
    }
    var voiceChips = document.querySelectorAll('.voice-chip[data-voice-track]');
    for (var v = 0; v < voiceChips.length; v++) {
      (function (chip) {
        chip.addEventListener('click', function () {
          var idx = parseInt(chip.getAttribute('data-voice-track'), 10) || 0;
          var wasPlaying = voiceIsPlaying();
          loadVoiceTrack(idx, wasPlaying);
        });
      })(voiceChips[v]);
    }
    $('voice-toggle').addEventListener('click', toggleVoice);
    $('sleep-breath-toggle').addEventListener('click', toggleSleepBreath);
    var minChips = document.querySelectorAll('.sleep-chip[data-sleep-min]');
    for (var m = 0; m < minChips.length; m++) {
      (function (chip) {
        chip.addEventListener('click', function () {
          if (sleepTimer.active) return;
          S.sleepMin = parseInt(chip.getAttribute('data-sleep-min'), 10) || 10; save();
          renderSleepTimer();
        });
      })(minChips[m]);
    }
    var modeChips = document.querySelectorAll('.sleep-chip[data-sleep-mode]');
    for (var md = 0; md < modeChips.length; md++) {
      (function (chip) {
        chip.addEventListener('click', function () {
          if (sleepTimer.active) return;
          S.sleepMode = chip.getAttribute('data-sleep-mode') || 'music'; save();
          renderSleepTimer();
        });
      })(modeChips[md]);
    }
    $('sleep-timer-toggle').addEventListener('click', toggleSleepTimer);

    // 전송막기
    $('unsent-body').addEventListener('input', updateUnsentCount);
    $('unsent-form').addEventListener('submit', function (e) {
      e.preventDefault();
      var ta = $('unsent-body');
      var text = ta.value.replace(/\r\n/g, '\n').trim();
      if (!text) { toast('가둬 둘 말을 먼저 적어 주세요.'); ta.focus(); return; }
      if (text.length > 1000) text = text.slice(0, 1000);
      S.vault.unshift({
        id: 'v' + Date.now().toString(36) + Math.random().toString(36).slice(2, 6),
        text: text,
        at: new Date().toISOString()
      });
      S.vaultSavedCount = (Number(S.vaultSavedCount) || 0) + 1;
      save();
      ta.value = '';
      updateUnsentCount();
      renderVault();
      renderWarmth();
      toast('여기에 잘 가둬 두었어요. 아무에게도 전송되지 않았어요.');
      if (H.phase === 'idle') {
        resetHold();
        startHold();
        try { $('hold-panel').scrollIntoView({ behavior: 'smooth', block: 'center' }); } catch (err) {}
      }
    });
    $('vault-list').addEventListener('click', function (e) {
      var t = e.target;
      if (t && t.classList && t.classList.contains('vault-del')) {
        var id = t.getAttribute('data-id');
        if (id) deleteVaultItem(id);
      }
    });
    $('hold-toggle').addEventListener('click', toggleHold);
    $('hold-reset').addEventListener('click', resetHold);
    $('mantra-form').addEventListener('submit', function (e) {
      e.preventDefault();
      var inp = $('mantra-input');
      var val = inp.value.trim();
      if (!val) { toast('다짐 한 줄을 적어 주세요.'); inp.focus(); return; }
      S.mantra = val.slice(0, 80);
      save();
      inp.value = S.mantra;
      inp.blur();
      renderMantra();
      toast('어제의 다짐을 저장했어요. 3분 타이머 옆에 함께 보여요.');
    });

    // 타입 테스트
    $('test-start').addEventListener('click', startQuiz);
    $('test-prev').addEventListener('click', function () {
      if (quiz.idx > 0) { quiz.idx--; quiz.busy = false; renderQuestion(); }
    });
    $('test-quit').addEventListener('click', function () {
      if (!S.typeResult) return;
      quiz.active = false;
      syncTestView();
    });

    // 나의 D+
    $('profile-edit-btn').addEventListener('click', function () {
      if ($('profile-form').hidden) openProfileForm();
      else closeProfileForm();
    });
    $('pf-cancel').addEventListener('click', closeProfileForm);
    var pfKinds = document.querySelectorAll('#pf-kinds .ob-kind');
    for (var pk = 0; pk < pfKinds.length; pk++) {
      (function (btn) {
        btn.addEventListener('click', function () { pfKind = btn.getAttribute('data-ob-kind'); syncPfKinds(); });
      })(pfKinds[pk]);
    }
    $('pf-rough-toggle').addEventListener('click', function () {
      var box = $('pf-rough-chips'), inp = $('pf-date'), btn = $('pf-rough-toggle');
      if (box.hidden) {
        box.hidden = false; inp.hidden = true;
        btn.setAttribute('aria-expanded', 'true');
        btn.textContent = '직접 날짜를 고를게요';
      } else {
        box.hidden = true; inp.hidden = false;
        btn.setAttribute('aria-expanded', 'false');
        btn.textContent = '정확한 날짜가 기억 안 나요';
        var chips = box.querySelectorAll('.rough-chip');
        for (var c = 0; c < chips.length; c++) chips[c].setAttribute('aria-pressed', 'false');
        $('pf-date-hint').textContent = '오늘까지의 날짜만 고를 수 있어요.';
      }
    });
    var pfRoughs = document.querySelectorAll('#pf-rough-chips .rough-chip');
    for (var pr = 0; pr < pfRoughs.length; pr++) {
      (function (chip) {
        chip.addEventListener('click', function () {
          var days = parseInt(chip.getAttribute('data-rough-days'), 10) || 3;
          var val = dateMinusDays(days);
          $('pf-date').value = val;
          var all = document.querySelectorAll('#pf-rough-chips .rough-chip');
          for (var c = 0; c < all.length; c++) all[c].setAttribute('aria-pressed', String(all[c] === chip));
          $('pf-date-hint').textContent = roughLabelFor(days) + ' → ' + fmtDateDot(val) + ' 근처로 맞춰 둘게요.';
        });
      })(pfRoughs[pr]);
    }
    $('pf-date').addEventListener('change', function () {
      var all = document.querySelectorAll('#pf-rough-chips .rough-chip');
      for (var c = 0; c < all.length; c++) all[c].setAttribute('aria-pressed', 'false');
      $('pf-date-hint').textContent = '오늘까지의 날짜만 고를 수 있어요.';
    });
    $('profile-form').addEventListener('submit', function (e) { e.preventDefault(); saveProfileForm(); });
    $('tonight-done').addEventListener('click', doneTonight);
    $('tonight-shuffle').addEventListener('click', function () {
      pickTonight(true);
      renderTonight();
      toast('다른 루틴을 골라 왔어요.');
    });
    $('grad-open-btn').addEventListener('click', openGrad);

    // 졸업 모달 · 배웅
    var closeGrads = document.querySelectorAll('[data-close-grad]');
    for (var cg = 0; cg < closeGrads.length; cg++) closeGrads[cg].addEventListener('click', function () { closeModal('grad-modal'); });
    $('grad-close').addEventListener('click', function () { closeModal('grad-modal'); });
    $('grad-share').addEventListener('click', shareGradImage);
    $('grad-leave').addEventListener('click', openFarewell);
    $('farewell-reenter').addEventListener('click', closeFarewell);
    $('farewell-wipe').addEventListener('click', function () {
      $('farewell-wipe').hidden = true;
      $('farewell-confirm').hidden = false;
    });
    $('farewell-wipe-no').addEventListener('click', function () {
      $('farewell-confirm').hidden = true;
      $('farewell-wipe').hidden = false;
    });
    $('farewell-wipe-yes').addEventListener('click', function () {
      try { localStorage.removeItem(STORE_KEY); } catch (e) {}
      try {
        localStorage.removeItem(SAFETY_REPORTS_KEY);
        localStorage.removeItem(SAFETY_HIDDEN_POSTS_KEY);
        localStorage.removeItem(SAFETY_HIDDEN_COMMENTS_KEY);
        localStorage.removeItem(SAFETY_BLOCKED_NICKS_KEY);
      } catch (e) {}
      try { location.href = location.pathname + location.search; }
      catch (e) { try { location.reload(); } catch (e2) { location.href = location.pathname; } }
    });

    // ESC로 닫기
    document.addEventListener('keydown', function (e) {
      if (e.key !== 'Escape' && e.keyCode !== 27) return;
      if (!$('report-modal').hidden) { closeReportModal(); return; }
      if (!$('hidden-modal').hidden) { closeModal('hidden-modal'); return; }
      if (!$('safety-modal').hidden) { closeModal('safety-modal'); return; }
      if (!$('sleep-modal').hidden) { closeModal('sleep-modal'); return; }
      if (!$('grad-modal').hidden) { closeModal('grad-modal'); return; }
      if (!$('letters-modal').hidden) { closeModal('letters-modal'); return; }
      if (!$('post-modal').hidden) { closePostModal(); return; }
      if (!$('poem-modal').hidden) { closeModal('poem-modal'); return; }
      if (!$('farewell-overlay').hidden) { closeFarewell(); return; }
    });

    // 해시 이동
    window.addEventListener('hashchange', function () {
      var h = (location.hash || '').replace('#', '');
      if (TABS.indexOf(h) >= 0) switchTab(h, true);
    });
  }

  function openSleep() {
    openModal('sleep-modal');
    renderSleepTimer();
    updateVoiceUI();
    updateAudioUI();
  }

  // ==========================================================================
  // 시작
  // ==========================================================================
  function init() {
    loadState();
    loadLoungeSafety();
    var today = todayStr();
    var obDate = $('ob-date'), pfDate = $('pf-date');
    if (obDate) { obDate.min = '1970-01-01'; obDate.max = today; }
    if (pfDate) { pfDate.min = '1970-01-01'; pfDate.max = today; }
    bindEvents();
    initAudio();
    if (S.onboarded && !S.breakupDate) S.breakupDate = today;
    renderAll();
    renderSleepTimer();

    var startTab = (location.hash || '').replace('#', '');
    if (TABS.indexOf(startTab) < 0) startTab = 'today';
    switchTab(startTab, true);

    if (!S.welcomed) {
      $('welcome-modal').hidden = false;
      updateBodyLock();
    } else if (!S.onboarded) {
      openOnboard();
    } else {
      updateBodyLock();
    }
    registerServiceWorker();
  }

  function registerServiceWorker() {
    if (!('serviceWorker' in navigator)) return;
    if (location.protocol !== 'https:' && location.hostname !== 'localhost' && location.hostname !== '127.0.0.1') return;
    try {
      navigator.serviceWorker.register('./sw.js', { scope: './' }).catch(function () {});
    } catch (e) {}
  }

  if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', init);
  else init();
})();
