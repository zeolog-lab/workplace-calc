/*
 * 제오의 머니맵 — 내 입력값 자동 이어쓰기 (profile-sync.js)
 *
 * 계산기에서 입력한 핵심 공통값(연봉·월급·부양가족·자녀·연금저축·IRP)과 각 계산기의 입력값을
 * 브라우저 localStorage(`zeo_moneymap_profile_v1`)에만 저장하고, 다른 계산기를 열면 자동으로 채워 줍니다.
 * 서버 전송은 전혀 없고, 사이트 어디서든 '저장값 초기화'로 바로 지울 수 있습니다.
 *
 * - localStorage가 비어 있으면 아무것도 바꾸지 않습니다(HTML 기본 예시값 그대로).
 * - 공통값 저장 위치(만원 단위):
 *     salary  (연봉 세전)   monthly (월 세전 급여 = 연봉÷12, 직접 수정한 월급이 최신)
 *     family  (부양가족 수) children (자녀 수)
 *     savings (연금저축 납입) irp (IRP·DC 추가 납입)
 * - fields  : 입력 칸 id별 마지막 값(문자열, 예: '1,250') — 같은 계산기를 다시 열 때 그대로 복원하고
 *             /summary 통합 요약이 읽습니다.
 */
(function (global) {
  'use strict';

  var STORAGE_KEY = 'zeo_moneymap_profile_v1';
  var VERSION = 1;

  /* 입력 칸 id 접두어 — 이 접두어로 시작하는 입력만 프로필에 저장합니다. */
  var INPUT_ID_RE = /^(pen|sal|lv|sv|hi|ye|ot|pl|mr|pp|lr|ci|dt|os|isa|ue)-/;

  /*
   * 계산기 페이지별 공통값 연결표.
   * kind:
   *   salary        연봉(세전)          → salary, monthly=round(salary/12)
   *   monthly       월급(세전)          → monthly, salary=monthly×12
   *   threeMonth    최근 3개월 임금총액 → salary=×4, monthly=round(÷3)
   *   salaryMode    연봉/월급 선택 모드에 따라 해석(sal-mode: annual | monthly)
   *   salaryModeHi  건강보험료 입력 기준(hi-mode: annual | monthly)
   *   family / children / savings / irp
   */
  var PAGE_SHARED = {
    'index': [
      { id: 'sal-amount', kind: 'salaryMode' },
      { id: 'pen-income', kind: 'salary' },
      { id: 'sal-family', kind: 'family' },
      { id: 'sal-children', kind: 'children' },
      { id: 'pen-savings', kind: 'savings' },
      { id: 'pen-irp', kind: 'irp' },
      { id: 'lv-wage', kind: 'monthly' },
      { id: 'sv-3m', kind: 'threeMonth' }
    ],
    'health-insurance': [
      { id: 'hi-amount', kind: 'salaryModeHi' }
    ],
    'year-end-tax': [
      { id: 'ye-gross', kind: 'salary' },
      { id: 'ye-family', kind: 'family' },
      { id: 'ye-children', kind: 'children' },
      { id: 'ye-savings', kind: 'savings' },
      { id: 'ye-irp', kind: 'irp' }
    ],
    'mid-resignation': [
      { id: 'mr-salary', kind: 'monthly' },
      { id: 'mr-family', kind: 'family' },
      { id: 'mr-children', kind: 'children' }
    ],
    'unemployment': [
      { id: 'ue-wage', kind: 'monthly' }
    ],
    'parental-leave': [
      { id: 'pl-wage', kind: 'monthly' }
    ]
  };

  var memoryStore = null;          // localStorage를 쓸 수 없을 때의 임시 저장소
  var propagating = false;         // 다른 칸으로 값 옮겨 적는 중 재진입 방지
  var state = { tool: null, specs: [], ready: false };

  /* ---------- 저장소 ---------- */
  function ls() {
    try {
      if (typeof global.localStorage !== 'undefined' && global.localStorage) {
        var probe = '__zeo_probe__';
        global.localStorage.setItem(probe, '1');
        global.localStorage.removeItem(probe);
        return global.localStorage;
      }
    } catch (e) {}
    return null;
  }

  function rawGet() {
    var store = ls();
    try {
      if (store) return store.getItem(STORAGE_KEY);
      return memoryStore;
    } catch (e) { return memoryStore; }
  }

  function rawSet(text) {
    var store = ls();
    try {
      if (store) { store.setItem(STORAGE_KEY, text); return true; }
    } catch (e) {}
    memoryStore = text;
    return false;
  }

  function rawRemove() {
    memoryStore = null;
    var store = ls();
    try { if (store) store.removeItem(STORAGE_KEY); } catch (e) {}
  }

  function emptyProfile() {
    return { v: VERSION, salary: null, monthly: null, family: null, children: null, savings: null, irp: null, fields: {} };
  }

  function read() {
    var raw = rawGet();
    if (!raw) return emptyProfile();
    try {
      var obj = JSON.parse(raw);
      if (!obj || typeof obj !== 'object') return emptyProfile();
      var p = emptyProfile();
      ['salary', 'monthly', 'family', 'children', 'savings', 'irp'].forEach(function (k) {
        if (typeof obj[k] === 'number' && isFinite(obj[k])) p[k] = obj[k];
      });
      if (obj.fields && typeof obj.fields === 'object') {
        Object.keys(obj.fields).forEach(function (id) {
          if (obj.fields[id] !== null && obj.fields[id] !== undefined) p.fields[id] = String(obj.fields[id]);
        });
      }
      return p;
    } catch (e) {
      return emptyProfile();
    }
  }

  function write(p) {
    rawSet(JSON.stringify(p));
    return p;
  }

  function clear() {
    rawRemove();
    return emptyProfile();
  }

  function hasData(p) {
    p = p || read();
    var keys = ['salary', 'monthly', 'family', 'children', 'savings', 'irp'];
    for (var i = 0; i < keys.length; i++) if (p[keys[i]] !== null && p[keys[i]] !== undefined) return true;
    return Object.keys(p.fields || {}).length > 0;
  }

  /* ---------- 숫자·표시 형식 ---------- */
  function parseMan(raw) {
    if (raw === null || raw === undefined) return null;
    var s = String(raw).replace(/,/g, '').replace(/\s+/g, '').trim();
    if (s === '') return null;
    var n = Number(s);
    if (!isFinite(n)) return null;
    if (n < 0) n = 0;
    return n;
  }

  function formatMan(n) {
    if (n === null || n === undefined || !isFinite(Number(n))) return '';
    var s = String(Math.round(Number(n) * 100) / 100);
    var parts = s.split('.');
    parts[0] = parts[0].replace(/\B(?=(\d{3})+(?!\d))/g, ',');
    return parts.join('.');
  }

  function modeOf(p, id) {
    if (p.fields && p.fields[id] !== undefined && p.fields[id] !== null) return String(p.fields[id]);
    var el = byId(id);
    if (el && el.value !== undefined && el.value !== null) return String(el.value);
    return id === 'hi-mode' ? 'annual' : 'annual';
  }

  /* ---------- 공통값 갱신 (순수 함수) ---------- */
  function applyEdit(p, id, raw, specOverride) {
    if (!p.fields) p.fields = {};
    p.fields[id] = raw === null || raw === undefined ? '' : String(raw);
    var spec = specOverride;
    if (!spec && state.specs) {
      for (var i = 0; i < state.specs.length; i++) if (state.specs[i].id === id) { spec = state.specs[i]; break; }
    }
    if (!spec) return p;
    var v = parseMan(raw);
    if (v === null) return p;
    switch (spec.kind) {
      case 'salary':
        p.salary = v; p.monthly = Math.round(v / 12); break;
      case 'monthly':
        p.monthly = v; p.salary = Math.round(v * 12); break;
      case 'threeMonth':
        p.monthly = Math.round(v / 3); p.salary = Math.round(v * 4); break;
      case 'salaryMode':
        if (modeOf(p, 'sal-mode') === 'monthly') { p.monthly = v; p.salary = Math.round(v * 12); }
        else { p.salary = v; p.monthly = Math.round(v / 12); }
        break;
      case 'salaryModeHi':
        if (modeOf(p, 'hi-mode') === 'monthly') { p.monthly = v; p.salary = Math.round(v * 12); }
        else { p.salary = v; p.monthly = Math.round(v / 12); }
        break;
      case 'family': p.family = Math.round(v); break;
      case 'children': p.children = Math.round(v); break;
      case 'savings': p.savings = v; break;
      case 'irp': p.irp = v; break;
      default: break;
    }
    return p;
  }

  /* 공통값 → 이 칸에 표시할 문자열 (없으면 null → HTML 기본값 유지) */
  function valueForSpec(p, spec) {
    if (!p) return null;
    switch (spec.kind) {
      case 'salary':
        return p.salary === null || p.salary === undefined ? null : formatMan(p.salary);
      case 'monthly':
        return p.monthly === null || p.monthly === undefined ? null : formatMan(p.monthly);
      case 'threeMonth':
        if (p.salary !== null && p.salary !== undefined) return formatMan(Math.round(p.salary / 4));
        if (p.monthly !== null && p.monthly !== undefined) return formatMan(p.monthly * 3);
        return null;
      case 'salaryMode': {
        var monthlyMode = modeOf(p, 'sal-mode') === 'monthly';
        if (monthlyMode) return p.monthly === null || p.monthly === undefined ? null : formatMan(p.monthly);
        return p.salary === null || p.salary === undefined ? null : formatMan(p.salary);
      }
      case 'salaryModeHi': {
        var hiMonthly = modeOf(p, 'hi-mode') === 'monthly';
        if (hiMonthly) return p.monthly === null || p.monthly === undefined ? null : formatMan(p.monthly);
        return p.salary === null || p.salary === undefined ? null : formatMan(p.salary);
      }
      case 'family':
        return p.family === null || p.family === undefined ? null : String(p.family);
      case 'children':
        return p.children === null || p.children === undefined ? null : String(p.children);
      case 'savings':
        return p.savings === null || p.savings === undefined ? null : formatMan(p.savings);
      case 'irp':
        return p.irp === null || p.irp === undefined ? null : formatMan(p.irp);
      default:
        return null;
    }
  }

  /* ---------- DOM ---------- */
  function byId(id) {
    if (typeof document === 'undefined' || !document.getElementById) return null;
    try { return document.getElementById(id); } catch (e) { return null; }
  }

  function detectTool() {
    if (typeof document === 'undefined') return null;
    var t = document.body && document.body.getAttribute ? document.body.getAttribute('data-tool') : null;
    if (t) return t;
    if (byId('panel-pension') || byId('sal-amount')) return 'index';
    return null;
  }

  function setControlValue(el, value) {
    if (!el || value === null || value === undefined) return;
    if (el.type === 'checkbox') { el.checked = (value === '1' || value === 'true' || value === true); return; }
    el.value = value;
  }

  function getControlValue(el) {
    if (!el) return '';
    if (el.type === 'checkbox') return el.checked ? '1' : '0';
    return el.value === null || el.value === undefined ? '' : String(el.value);
  }

  function isTrackedControl(el) {
    if (!el || !el.id) return false;
    if (el.type === 'date' || el.type === 'month') return false;
    return INPUT_ID_RE.test(el.id) || el.id === 'sal-mode' || el.id === 'hi-mode';
  }

  function notifyChanged(el) {
    if (!el || typeof el.dispatchEvent !== 'function' || typeof Event !== 'function') return;
    try { el.dispatchEvent(new Event('input', { bubbles: true })); } catch (e) {}
  }

  /* 페이지에 저장된 입력값 복원 + 공통값 채우기 */
  function applyToPage() {
    var p = read();
    if (!hasData(p)) return p;
    var specs = state.specs || [];
    var specById = {};
    specs.forEach(function (s) { specById[s.id] = s; });

    /* 1) 마지막으로 입력한 칸 값 복원 */
    Object.keys(p.fields).forEach(function (id) {
      if (!INPUT_ID_RE.test(id) && id !== 'sal-mode' && id !== 'hi-mode') return;
      var el = byId(id);
      if (!el) return;
      setControlValue(el, p.fields[id]);
    });

    /* 2) 공통값(연봉·월급·가족·자녀·연금납입)은 최신 공통값으로 덮어쓰기 */
    specs.forEach(function (spec) {
      var el = byId(spec.id);
      if (!el) return;
      var v = valueForSpec(p, spec);
      if (v === null) return;
      setControlValue(el, v);
      p.fields[spec.id] = v;
    });
    return p;
  }

  function propagateFrom(p, originId) {
    var specs = state.specs || [];
    if (!specs.length) return;
    propagating = true;
    try {
      specs.forEach(function (spec) {
        if (spec.id === originId) return;
        var el = byId(spec.id);
        if (!el) return;
        var v = valueForSpec(p, spec);
        if (v === null) return;
        if (getControlValue(el) !== v) {
          setControlValue(el, v);
          p.fields[spec.id] = v;
          notifyChanged(el);
        }
      });
    } finally {
      propagating = false;
    }
  }

  function handleFieldEvent(e) {
    if (propagating) return;
    var t = e && e.target;
    if (!t || !t.id) return;
    if (!isTrackedControl(t)) return;
    var p = read();
    var raw = getControlValue(t);

    /* 모드 선택(sal-mode·hi-mode)이 바뀌면 그 칸의 값 해석이 달라지므로 공통값을 다시 계산 */
    if (t.id === 'sal-mode' || t.id === 'hi-mode') {
      p.fields[t.id] = raw;
      var amountId = t.id === 'sal-mode' ? 'sal-amount' : 'hi-amount';
      var amtEl = byId(amountId);
      var spec = null;
      (state.specs || []).forEach(function (s) { if (s.id === amountId) spec = s; });
      if (amtEl && spec) applyEdit(p, amountId, getControlValue(amtEl), spec);
      write(p);
      propagateFrom(p, amountId);
      return;
    }

    applyEdit(p, t.id, raw);
    write(p);
    propagateFrom(p, t.id);
  }

  function bindEvents() {
    if (typeof document === 'undefined' || !document.addEventListener) return;
    document.addEventListener('input', handleFieldEvent);
    document.addEventListener('change', handleFieldEvent);
    /* /summary 페이지의 초기화 버튼은 summary.js가 직접 처리(저장값 삭제 후 요약 다시 그리기) */
    var bodyTool = document.body && document.body.getAttribute ? document.body.getAttribute('data-tool') : null;
    if (bodyTool === 'summary') return;
    var btn = byId('sync-reset');
    if (btn && btn.addEventListener) {
      btn.addEventListener('click', function () {
        clear();
        if (global.location && typeof global.location.reload === 'function') {
          try { global.location.reload(); return; } catch (e) {}
        }
        /* 새로고침이 불가능한 환경(테스트)에서는 각 칸을 HTML 기본값으로 되돌림 */
        var p = read();
        state.specs.forEach(function (spec) {
          var el = byId(spec.id);
          if (!el) return;
          var def = el.defaultValue !== undefined ? el.defaultValue : null;
          if (def !== null) el.value = def;
        });
        propagateFrom(p, null);
      });
    }
  }

  function init() {
    if (typeof document === 'undefined') return;
    state.tool = detectTool();
    state.specs = PAGE_SHARED[state.tool] || [];
    var p = applyToPage();
    state.ready = true;
    bindEvents();
    return p;
  }

  function specFor(tool, id) {
    var specs = PAGE_SHARED[tool] || [];
    for (var i = 0; i < specs.length; i++) if (specs[i].id === id) return specs[i];
    return null;
  }

  /* 테스트·요약용: 지정한 페이지(tool) 기준으로 입력값 하나를 프로필에 반영 */
  function applyForTool(p, tool, id, raw) {
    return applyEdit(p, id, raw, specFor(tool, id));
  }

  var API = {
    KEY: STORAGE_KEY,
    VERSION: VERSION,
    PAGE_SHARED: PAGE_SHARED,
    specFor: specFor,
    applyForTool: applyForTool,
    emptyProfile: emptyProfile,
    read: read,
    write: write,
    clear: clear,
    hasData: hasData,
    parseMan: parseMan,
    formatMan: formatMan,
    applyEdit: applyEdit,
    valueForSpec: valueForSpec,
    applyToPage: applyToPage,
    init: init
  };
  global.ZeoProfileSync = API;

  if (typeof document === 'undefined') return;
  init();

})(typeof window !== 'undefined' ? window : this);
