/*
 * 직장인·투자자 실무 계산기 — 사이트 정보 구조(IA)와 계산기 목록 (tools-index.js)
 *
 * 계산기를 새로 추가할 때 고치는 곳은 두 군데뿐입니다.
 *   1) 이 파일의 GROUPS(필요하면)와 TOOLS 배열에 항목 한 개 추가
 *   2) 계산기 HTML 파일(+ 계산 스크립트) 추가
 * 메인 카드 목록, 상단 그룹 메뉴, 모바일 가로 스크롤 칩, 하단 탭바,
 * 페이지 하단의 함께 보기 링크가 모두 이 메타데이터에서 자동으로 만들어집니다.
 *
 * 각 항목 필드
 *   id      : 고유 id (페이지 <body data-tool="..."> 값과 같게)
 *   group   : GROUPS의 id
 *   name    : 카드·메뉴에 쓰는 이름
 *   nav     : 모바일 하단 탭바용 짧은 이름
 *   line    : 한 줄 설명
 *   href    : ./#pension (메인 탭) 또는 health-insurance (별도 페이지, Cloudflare Clean URL)
 *   tab     : 메인 페이지의 탭 계산기면 탭 이름(pension·salary·work). 있으면 별도 페이지가 아니라 메인 탭으로 연결
 *   bnav    : 메인 페이지 하단 탭바 버튼의 data-bnav 값 (tab 계산기만)
 *   icon    : 아이콘 키 (ICONS 참고)
 *   image   : 카드 썸네일 (assets/)
 *   accent  : 색 강조 키 (blue·teal·indigo·mint·amber·gold 등)
 *   sample  : 카드에 미리 보여 주는 기본 계산 예시
 *   keywords: 검색·메뉴 보조용 낱말 (상세 검색이 아니라 전체 지도·탭 설명에 쓰임)
 *   related : 함께 보기 링크에 추가할 다른 그룹 도구 id (같은 그룹 도구는 자동으로 먼저 붙음)
 *
 * 상단 네비게이션(2026-12-20 개편):
 *   1줄 — [data-ia="quick-nav"] : 4단계 생애 탭 + '전체 보기 ☰' 버튼 + 전체 지도 패널(4단계 × 전체 도구 카드)
 *   2줄 — [data-ia="stage-nav"] : 현재 페이지가 속한(또는 선택한) 단계의 계산기 알약(아이콘 + 이름)
 *   탭을 고르면 2줄 알약이 그 단계의 계산기로 즉시 바뀐다(타이핑 없이 1번 클릭/터치로 이동).
 */
(function (global) {
  'use strict';

  var ICONS = {
    card: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.9" stroke-linecap="round" stroke-linejoin="round"><rect x="2.5" y="5" width="19" height="14" rx="3"/><path d="M2.5 10h19"/><path d="M6.5 14.5h4"/></svg>',
    percent: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.9" stroke-linecap="round" stroke-linejoin="round"><line x1="19" y1="5" x2="5" y2="19"/><circle cx="6.5" cy="6.5" r="2.5"/><circle cx="17.5" cy="17.5" r="2.5"/></svg>',
    calendar: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.9" stroke-linecap="round" stroke-linejoin="round"><rect x="3" y="5" width="18" height="16" rx="3"/><path d="M8 3v4M16 3v4M3 10h18"/><path d="m9 15 2 2 4-4"/></svg>',
    heart: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.9" stroke-linecap="round" stroke-linejoin="round"><path d="M20.8 4.6a5.5 5.5 0 0 0-7.8 0L12 5.6l-1-1a5.5 5.5 0 0 0-7.8 7.8l1 1L12 21l7.8-7.6 1-1a5.5 5.5 0 0 0 0-7.8z"/><path d="M3.5 12h4l1.5-3 2.5 6 1.8-3h4"/></svg>',
    briefcase: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.9" stroke-linecap="round" stroke-linejoin="round"><rect x="3" y="7" width="18" height="13" rx="2.5"/><path d="M8.5 7V5.2A2.2 2.2 0 0 1 10.7 3h2.6a2.2 2.2 0 0 1 2.2 2.2V7"/><path d="M3 12.5h18"/><path d="M10.5 12.5v2h3v-2"/></svg>',
    coins: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.9" stroke-linecap="round" stroke-linejoin="round"><ellipse cx="12" cy="6" rx="7" ry="3"/><path d="M5 6v6c0 1.7 3.1 3 7 3s7-1.3 7-3V6"/><path d="M5 12v6c0 1.7 3.1 3 7 3s7-1.3 7-3v-6"/></svg>',
    wallet: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.9" stroke-linecap="round" stroke-linejoin="round"><rect x="2.5" y="5.5" width="19" height="14" rx="3"/><path d="M2.5 10h19"/><circle cx="17" cy="14.5" r="1.2" fill="currentColor" stroke="none"/></svg>',
    receipt: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.9" stroke-linecap="round" stroke-linejoin="round"><path d="M6 3h12v18l-3-2-3 2-3-2-3 2z"/><path d="M9 8h6M9 12h4"/></svg>',
    workbag: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.9" stroke-linecap="round" stroke-linejoin="round"><rect x="3" y="7" width="18" height="13" rx="2.5"/><path d="M8.5 7V5.2A2.2 2.2 0 0 1 10.7 3h2.6a2.2 2.2 0 0 1 2.2 2.2V7"/><path d="M3 12.5h18"/></svg>',
    refund: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.9" stroke-linecap="round" stroke-linejoin="round"><path d="M5 3h14v18l-2.5-1.6L14 21l-2-1.5L10 21l-2.5-1.6L5 21z"/><path d="M9 8h6M9 12h3"/><path d="M15.5 14.5v4m0 0-1.7-1.7m1.7 1.7 1.7-1.7"/></svg>',
    clock: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.9" stroke-linecap="round" stroke-linejoin="round"><circle cx="12" cy="12" r="9"/><path d="M12 7v5l3.2 1.9"/><path d="M12 2.5v1.5M12 20v1.5"/></svg>',
    baby: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.9" stroke-linecap="round" stroke-linejoin="round"><path d="M9 4.5a2.5 2.5 0 0 1 5 0"/><path d="M7 10h10l1.5 3.5V19a2 2 0 0 1-2 2H8.5a2 2 0 0 1-2-2v-5.5z"/><path d="M6.5 13h11"/><path d="M9.5 8.5V10M14.5 8.5V10"/><circle cx="12" cy="16" r="1.1" fill="currentColor" stroke="none"/></svg>',
    box: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.9" stroke-linecap="round" stroke-linejoin="round"><path d="M3.5 8.5 12 4l8.5 4.5v9L12 20l-8.5-2.5z"/><path d="M3.5 8.5 12 11l8.5-2.5M12 11v9"/><path d="M8 6.2 16.5 10"/></svg>',
    bank: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.9" stroke-linecap="round" stroke-linejoin="round"><path d="M3 9.5 12 4l9 5.5"/><path d="M4.5 10v8M9.5 10v8M14.5 10v8M19.5 10v8"/><path d="M3 20.5h18"/><path d="M12 7.5v1.5"/></svg>',
    growth: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.9" stroke-linecap="round" stroke-linejoin="round"><path d="M4 19.5h16"/><rect x="6.5" y="13" width="3" height="6.5" rx="1"/><rect x="11.5" y="9.5" width="3" height="10" rx="1"/><path d="M4.5 11 9.5 6.5l4 2.5L19 4"/><path d="M15.5 4H19v3.5"/></svg>',
    loan: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.9" stroke-linecap="round" stroke-linejoin="round"><path d="M3.5 11 12 4l8.5 7"/><path d="M5.5 10v9.5h13V10"/><path d="M9.5 19.5v-5h5v5"/><circle cx="17.5" cy="7" r="2.2"/><path d="M17.5 5.7v1.3l.8.6"/></svg>'
  };

  var GROUPS = [
    { id: 'workplace', name: '직장 근무 중', desc: '직장에 다니는 동안 받는 급여·4대보험·수당·연말정산·육아휴직', icon: 'briefcase', accent: 'blue' },
    { id: 'resignation', name: '퇴직·이직할 때', desc: '퇴직·이직할 때 정산하는 중도퇴사 급여·연차수당·퇴직금·실업급여', icon: 'box', accent: 'indigo' },
    { id: 'pre-retire', name: '노후 준비', desc: '은퇴 전에 준비하는 연금계좌 절세와 배당소득세', icon: 'coins', accent: 'teal' },
    { id: 'retirement', name: '노후 수령', desc: '은퇴 후 연금 수령·국민연금 감액·건강보험료·절세 설계', icon: 'bank', accent: 'violet' }
  ];

  var TOOLS = [
    {
      id: 'salary', group: 'workplace', name: '연봉 실수령액', nav: '실수령',
      line: '세전 연봉에서 4대보험료와 소득세를 뺀 월 실수령액',
      href: './#salary', tab: 'salary', bnav: 'salary',
      icon: 'card', image: 'assets/guide-salary.png', accent: 'teal',
      sample: '연봉 5,000만 → 월 3,571,577원',
      keywords: ['연봉', '월급', '실수령', '세후'],
      related: ['health-insurance', 'year-end-tax', 'pension']
    },
    {
      id: 'health-insurance', group: 'workplace', name: '건강보험료', nav: '건강보험',
      line: '월급에서 빠지는 건강보험·장기요양·국민연금·고용보험 몫',
      href: 'health-insurance',
      icon: 'heart', image: 'assets/guide-health.png', accent: 'mint',
      sample: '연봉 6,000만 → 월 466,430원',
      keywords: ['건강보험', '건보', '4대보험', '장기요양'],
      related: ['salary', 'mid-resignation', 'year-end-tax']
    },
    {
      id: 'overtime-pay', group: 'workplace', name: '주휴·연장수당', nav: '주휴·연장',
      line: '주휴수당과 연장·야간·휴일 가산수당을 시급·근로시간으로 계산',
      href: 'overtime-pay',
      icon: 'clock', image: 'assets/guide-overtime.png', accent: 'green',
      sample: '시급 10,320원·주 40시간+연장 6시간 → 주 588,240원',
      keywords: ['주휴', '연장', '야간', '휴일', '수당', '알바'],
      related: ['salary', 'mid-resignation', 'leave-severance']
    },
    {
      id: 'year-end-tax', group: 'workplace', name: '연말정산 환급금', nav: '연말정산',
      line: '총급여와 공제 항목을 넣어 예상 환급액·추가 납부액 계산',
      href: 'year-end-tax',
      icon: 'refund', image: 'assets/guide-year-end.png', accent: 'royal',
      sample: '총급여 5,000만·가족 3명 → 약 622,380원 환급',
      keywords: ['연말정산', '환급', '세금', '13월의 월급'],
      related: ['pension', 'salary', 'mid-resignation']
    },
    {
      id: 'parental-leave', group: 'workplace', name: '육아휴직급여', nav: '육아휴직',
      line: '2026년 월별 상한(250만→200만→160만)과 부모함께육아휴직제 계산',
      href: 'parental-leave',
      icon: 'baby', image: 'assets/guide-parental.png', accent: 'rose',
      sample: '월 통상임금 350만·12개월 → 2,310만원',
      keywords: ['육아휴직', '출산', '부모'],
      related: ['leave-severance', 'mid-resignation', 'unemployment']
    },
    {
      id: 'loan-repayment', group: 'workplace', name: '대출 이자·월 상환액', nav: '대출상환',
      line: '원리금균등·원금균등·만기일시 3가지 상환 방식의 월 납부액과 총 이자 비교',
      href: 'loan-repayment',
      icon: 'loan', image: 'assets/guide-loan.png', accent: 'blue',
      sample: '3억·4.5%·30년 원리금균등 → 월 1,520,056원 · 총 이자 2억 4,722만원',
      keywords: ['대출', '이자', '상환', '원리금균등', '원금균등', '만기일시', '거치기간', '주택담보'],
      related: ['salary', 'health-insurance', 'year-end-tax']
    },
    {
      id: 'mid-resignation', group: 'resignation', name: '중도퇴사 급여', nav: '중도퇴사',
      line: '월 중 입·퇴사 일할 급여와 4대보험 공제, 실수령액 계산',
      href: 'mid-resignation',
      icon: 'box', image: 'assets/guide-mid-resignation.png', accent: 'slate',
      sample: '월 350만·12월 15일 퇴사 → 세전 1,693,548원',
      keywords: ['중도퇴사', '일할', '퇴사'],
      related: ['leave-severance', 'unemployment', 'year-end-tax']
    },
    {
      id: 'leave-severance', group: 'resignation', name: '연차수당·퇴직금', nav: '퇴직금',
      line: '미사용 연차수당과 퇴직금을 통상임금·평균임금으로 계산',
      href: './#work', tab: 'work', bnav: 'severance',
      icon: 'calendar', image: 'assets/guide-severance.png', accent: 'indigo',
      sample: '월 350만·7년 근속 → 퇴직금 23,986,152원',
      keywords: ['연차', '퇴직금', '연차수당'],
      related: ['mid-resignation', 'unemployment', 'salary']
    },
    {
      id: 'unemployment', group: 'resignation', name: '실업급여 (구직급여)', nav: '실업급여',
      line: '2026년 상한 68,100원·하한 66,048원, 지급일수 120~270일',
      href: 'unemployment',
      icon: 'briefcase', image: 'assets/guide-unemployment.png', accent: 'amber',
      sample: '만 48세·3년 가입 → 180일 · 12,258,000원',
      keywords: ['실업급여', '구직급여', '실직'],
      related: ['leave-severance', 'mid-resignation', 'health-insurance']
    },
    {
      id: 'pension', group: 'pre-retire', name: '연금저축·IRP 세액공제', nav: '연금',
      line: '연금저축·IRP 납입액으로 돌려받는 세액공제 (16.5% / 13.2%)',
      href: './#pension', tab: 'pension', bnav: 'pension',
      icon: 'percent', image: 'assets/guide-pension.png', accent: 'blue',
      sample: '납입 700만 → 환급 1,155,000원',
      keywords: ['연금저축', 'IRP', '세액공제', '연금'],
      related: ['year-end-tax', 'salary', 'dividend-tax']
    },
    {
      id: 'dividend-tax', group: 'pre-retire', name: '배당소득세', nav: '배당세금',
      line: '국내 배당금 원천징수 15.4%, ISA·연금저축 세후 비교',
      href: 'dividend-tax',
      icon: 'coins', image: 'assets/guide-dividend.png', accent: 'gold',
      sample: '배당 500만 → 세후 4,230,000원',
      keywords: ['배당', '배당소득세', '배당세금', 'ISA'],
      related: ['pension', 'year-end-tax', 'salary']
    },
    {
      id: 'compound-interest', group: 'pre-retire', name: '투자 복리 계산기', nav: '복리',
      line: '거치식·적립식 복리 수익과 ISA·연금계좌 세후 금액, 물가 뺀 실질가치',
      href: 'compound-interest',
      icon: 'growth', image: 'assets/guide-compound.png', accent: 'mint',
      sample: '거치 1,000만+월 100만·7.5%·20년 → 세전 5억 7,976만원',
      keywords: ['복리', '투자', '적립식', '거치식', 'ISA', '연금계좌', '과세이연', '물가'],
      related: ['pension-plan', 'pension', 'dividend-tax']
    },
    {
      id: 'pension-plan', group: 'retirement', name: '노후 연금 수령·절세 설계', nav: '연금설계',
      line: '국민연금·퇴직연금·개인연금과 은퇴 소득을 합쳐 연금세금·건보료·감액을 설계',
      href: 'pension-plan',
      icon: 'bank', image: 'assets/guide-pension-plan.png', accent: 'violet',
      sample: '국민연금 2,100만·개인연금 1,800만 → 종합과세가 594,000원 유리',
      keywords: ['노후', '연금', '수령', '절세', '건강보험료', '감액'],
      related: ['pension', 'health-insurance', 'dividend-tax']
    }
  ];

  function getTool(id) {
    for (var i = 0; i < TOOLS.length; i++) if (TOOLS[i].id === id) return TOOLS[i];
    return null;
  }
  function getGroup(id) {
    for (var i = 0; i < GROUPS.length; i++) if (GROUPS[i].id === id) return GROUPS[i];
    return null;
  }
  function toolsInGroup(groupId) {
    return TOOLS.filter(function (t) { return t.group === groupId; });
  }
  function esc(s) {
    return String(s).replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;');
  }
  function icon(key) { return ICONS[key] || ''; }

  var API = {
    GROUPS: GROUPS, TOOLS: TOOLS, ICONS: ICONS,
    getTool: getTool, getGroup: getGroup, toolsInGroup: toolsInGroup, relatedTools: relatedTools
  };
  global.WorkplaceTools = API;

  if (typeof document === 'undefined') return;

  /* ---------- 렌더 ---------- */
  function linkAttrs(t) {
    return ' href="' + esc(t.href) + '" data-tool-link="' + esc(t.id) + '"' +
      (t.tab ? ' data-tab-target="' + esc(t.tab) + '"' : '');
  }

  /* ---------- 상단 2단 네비게이션 상태 ---------- */
  var navState = { currentId: null, selectedGroup: null };

  // 1줄: 4단계 생애 탭 + '전체 보기 ☰' 버튼 + 전체 지도 패널(4단계 × 전체 도구 카드)
  function stageTabsHtml(selectedGroup) {
    return '<div class="stage-tabs" role="tablist" aria-label="생애 단계">' + GROUPS.map(function (g) {
      var on = g.id === selectedGroup;
      return '<button type="button" class="stage-tab accent-' + esc(g.accent) + (on ? ' is-current' : '') + '" role="tab" aria-selected="' + (on ? 'true' : 'false') + '" data-stage="' + esc(g.id) + '">' +
        icon(g.icon) + '<span>' + esc(g.name) + '</span></button>';
    }).join('') + '</div>';
  }

  function toolMapHtml(currentId) {
    return '<div class="tool-map" id="tool-map-panel" role="dialog" aria-label="계산기 전체 지도" hidden>' +
      '<div class="tool-map-head">' +
        '<div><strong>계산기 전체 지도</strong> <span>' + TOOLS.length + '종 · ' + GROUPS.length + '단계</span></div>' +
        '<button type="button" class="tool-map-close" id="nav-map-close" aria-label="전체 지도 닫기">×</button>' +
      '</div>' +
      '<div class="tool-map-grid">' + GROUPS.map(function (g) {
        var tools = toolsInGroup(g.id);
        return '<section class="tool-map-group accent-' + esc(g.accent) + '">' +
          '<h3>' + icon(g.icon) + '<span>' + esc(g.name) + '</span><small>' + tools.length + '개</small></h3>' +
          '<div class="tool-map-list">' + tools.map(function (t) {
            return '<a class="map-item accent-' + esc(t.accent) + (t.id === currentId ? ' is-current' : '') + '"' + linkAttrs(t) +
              (t.id === currentId ? ' aria-current="page"' : '') + '>' +
              '<span class="map-ico" aria-hidden="true">' + icon(t.icon) + '</span>' +
              '<span class="map-txt"><b>' + esc(t.name) + '</b><small>' + esc(t.line) + '</small></span></a>';
          }).join('') + '</div></section>';
      }).join('') + '</div></div>';
  }

  function renderQuickNav(root) {
    root.innerHTML = stageTabsHtml(navState.selectedGroup) +
      '<button type="button" class="nav-map-btn" id="nav-map-btn" aria-expanded="false" aria-controls="tool-map-panel">' +
        '<svg class="map-burger" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" aria-hidden="true"><path d="M4 7h16M4 12h16M4 17h16"/></svg>' +
        '<span>전체 보기</span></button>' +
      toolMapHtml(navState.currentId);
  }

  // 2줄: 선택한(또는 현재 페이지가 속한) 단계의 계산기 알약(아이콘 + 이름) — 클릭/터치 1번에 이동
  function renderStageNav(root, currentId, selectedGroup) {
    var g = getGroup(selectedGroup) || GROUPS[0];
    var tools = toolsInGroup(g.id);
    root.innerHTML = '<div class="container"><div class="stage-pills accent-' + esc(g.accent) + '" role="tabpanel" aria-label="' + esc(g.name) + ' 계산기">' +
      tools.map(function (t) {
        var on = t.id === currentId;
        return '<a class="stage-pill accent-' + esc(t.accent) + (on ? ' is-current' : '') + '"' + linkAttrs(t) +
          (on ? ' aria-current="page"' : '') + '>' + icon(t.icon) + '<span>' + esc(t.name) + '</span></a>';
      }).join('') +
    '</div></div>';
  }

  function setToolMapOpen(open) {
    var panel = document.getElementById('tool-map-panel');
    var btn = document.getElementById('nav-map-btn');
    if (!panel) return;
    panel.hidden = !open;
    if (btn) btn.setAttribute('aria-expanded', open ? 'true' : 'false');
  }

  // 3) 모바일 하단 탭바 (메인 페이지는 탭 버튼, 별도 페이지에서는 링크)
  function renderBottomNav(root, currentId, interactive) {
    root.innerHTML = TOOLS.map(function (t) {
      var active = t.id === currentId;
      var cls = 'bnav-item' + (active ? ' is-active' : '');
      var inner = '<span class="bnav-icon" aria-hidden="true">' + icon(t.icon) + '</span><span class="bnav-txt">' + esc(t.nav) + '</span>';
      if (interactive && t.bnav) {
        return '<button type="button" class="' + cls + '" data-bnav="' + esc(t.bnav) + '">' + inner + '</button>';
      }
      return '<a class="' + cls + '"' + linkAttrs(t) + (active ? ' aria-current="page"' : '') + '>' + inner + '</a>';
    }).join('');
  }

  // 4) 메인 페이지: 그룹 헤더 + 카드
  function renderToolGroups(root) {
    root.innerHTML = GROUPS.map(function (g) {
      var tools = toolsInGroup(g.id);
      return '<section class="tool-group accent-' + esc(g.accent) + '" aria-labelledby="tg-' + esc(g.id) + '">' +
        '<header class="tool-group-head">' +
          '<span class="tg-icon" aria-hidden="true">' + icon(g.icon) + '</span>' +
          '<div class="tg-title"><h2 id="tg-' + esc(g.id) + '">' + esc(g.name) + ' <small>' + tools.length + '개</small></h2>' +
          '<p>' + esc(g.desc) + '</p></div>' +
        '</header>' +
        '<div class="tool-cards">' +
          tools.map(function (t) {
            return '<article class="tool-card accent-' + esc(t.accent) + '" data-tool="' + esc(t.id) + '">' +
              '<a class="tool-card-link"' + linkAttrs(t) + '>' +
                '<figure class="tool-thumb"><img src="' + esc(t.image) + '" alt="" width="640" height="400" loading="lazy" decoding="async"></figure>' +
                '<div class="tool-body">' +
                  '<span class="tool-icon" aria-hidden="true">' + icon(t.icon) + '</span>' +
                  '<h3>' + esc(t.name) + '</h3>' +
                  '<p class="tool-line">' + esc(t.line) + '</p>' +
                  '<p class="tool-sample"><span>예시</span>' + esc(t.sample) + '</p>' +
                  '<span class="tool-cta">' + (t.tab ? '계산기 열기' : '계산기 페이지로') + ' →</span>' +
                '</div>' +
              '</a></article>';
          }).join('') +
        '</div>' +
      '</section>';
    }).join('');
  }

  // 5) 계산기 페이지 하단: '다음에 이어서 보면 좋은 계산기' 3개
  //    각 도구의 related(추천 흐름)를 먼저 놓고, 같은 그룹 도구와 나머지 도구로 채운다.
  //    예) 연봉 실수령액 → 건강보험료 → 연말정산 환급금 → 연금저축·IRP / 중도퇴사 → 연차·퇴직금 → 실업급여
  function relatedTools(currentId) {
    var cur = getTool(currentId);
    if (!cur) return [];
    var out = [];
    function push(t) { if (t && t.id !== cur.id && out.indexOf(t) < 0) out.push(t); }
    (cur.related || []).map(getTool).forEach(push);
    toolsInGroup(cur.group).forEach(push);
    TOOLS.forEach(push);
    return out.slice(0, 3);
  }
  function renderRelated(root, currentId) {
    var cur = getTool(currentId);
    if (!cur) return;
    var list = relatedTools(currentId);
    var sameGroup = toolsInGroup(cur.group).filter(function (t) { return t.id !== currentId; });
    root.innerHTML = '<div class="related-head"><strong>' + esc(cur.name) + '</strong> 계산 후 이어서 보면 좋은 계산기</div>' +
      '<div class="related-grid">' +
      list.map(function (t) {
        var g = getGroup(t.group);
        var same = sameGroup.indexOf(t) >= 0;
        return '<a class="rel-item accent-' + esc(t.accent) + '"' + linkAttrs(t) + '>' +
          '<span class="rel-icon" aria-hidden="true">' + icon(t.icon) + '</span>' +
          '<span class="rel-body"><small>' + (same ? '같은 그룹 · ' : '') + esc(g.name) + '</small>' +
          '<b>' + esc(t.name) + '</b><span>' + esc(t.line) + '</span></span>' +
          '<span class="rel-arrow" aria-hidden="true">→</span></a>';
      }).join('') +
      '</div>';
  }

  /* ---------- 탭 계산기 연결 (메인 페이지) ---------- */
  function handleTabLink(e) {
    var target = e.target && e.target.closest ? e.target.closest('a[data-tab-target]') : null;
    if (!target) return;
    var tabName = target.getAttribute('data-tab-target');
    var tabBtn = document.querySelector('.tabs .tab[data-tab="' + tabName + '"]');
    if (!tabBtn) return;             // 별도 페이지에는 탭이 없으므로 일반 링크로 이동
    e.preventDefault();
    tabBtn.click();
    var panel = document.getElementById('panel-' + tabName);
    if (panel && panel.scrollIntoView) panel.scrollIntoView({ behavior: 'smooth', block: 'start' });
    if (global.history && history.replaceState) history.replaceState(null, '', '#' + tabName);
  }

  function rerenderStageNav() {
    var qn = document.querySelector('[data-ia="quick-nav"]');
    if (qn) renderQuickNav(qn);
    var sn = document.querySelector('[data-ia="stage-nav"]');
    if (sn) renderStageNav(sn, navState.currentId, navState.selectedGroup);
  }

  function handleNavClick(e) {
    var t = e.target;
    if (!t || !t.closest) return;
    if (t.closest('#nav-map-btn')) {
      var panel = document.getElementById('tool-map-panel');
      setToolMapOpen(!!(panel && panel.hidden));
      return;
    }
    if (t.closest('#nav-map-close')) { setToolMapOpen(false); return; }
    var stageBtn = t.closest('[data-stage]');
    if (stageBtn) {
      var gid = stageBtn.getAttribute('data-stage');
      if (gid && getGroup(gid)) {
        navState.selectedGroup = gid;
        rerenderStageNav();
      }
      return;
    }
    if (t.closest('#tool-map-panel a')) { setToolMapOpen(false); return; }
    if (!t.closest('#tool-map-panel')) setToolMapOpen(false);
  }

  function handleNavKeydown(e) {
    if (e.key === 'Escape' || e.keyCode === 27) setToolMapOpen(false);
  }

  function init() {
    var currentId = document.body && document.body.getAttribute ? document.body.getAttribute('data-tool') : null;
    var currentTool = currentId ? getTool(currentId) : null;
    navState.currentId = currentId;
    navState.selectedGroup = currentTool ? currentTool.group : GROUPS[0].id;
    var isHome = !!document.getElementById('panel-pension');
    var qn = document.querySelector('[data-ia="quick-nav"]');
    if (qn) renderQuickNav(qn);
    var sn = document.querySelector('[data-ia="stage-nav"]');
    if (sn) renderStageNav(sn, currentId, navState.selectedGroup);
    var bn = document.querySelector('[data-ia="bottom-nav"]');
    if (bn) renderBottomNav(bn, isHome ? null : currentId, isHome);
    var tg = document.querySelector('[data-ia="tool-groups"]');
    if (tg) renderToolGroups(tg);
    var rel = document.querySelector('[data-ia="related"]');
    if (rel && currentId) renderRelated(rel, currentId);
    var cnt = document.querySelector('[data-ia="tool-count"]');
    if (cnt) cnt.textContent = TOOLS.length + '개 · ' + GROUPS.length + '개 단계';
    if (document.addEventListener) {
      document.addEventListener('click', handleTabLink);
      document.addEventListener('click', handleNavClick);
      document.addEventListener('keydown', handleNavKeydown);
    }
  }

  // 이 스크립트는 각 페이지 본문 맨 끝(</body> 직전)에서 불러오므로 DOM이 이미 준비되어 있다.
  // app.js가 하단 탭바 버튼에 이벤트를 걸 수 있도록 tools-index.js → app.js 순서로 동기 실행한다.
  init();

})(typeof window !== 'undefined' ? window : this);
