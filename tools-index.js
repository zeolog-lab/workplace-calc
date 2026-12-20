/*
 * 제오의 머니맵(Zeo's MoneyMap) — 사이트 정보 구조(IA)와 계산기 목록 (tools-index.js)
 *
 * 계산기를 새로 추가할 때 고치는 곳은 두 군데뿐입니다.
 *   1) 이 파일의 TOOLS 배열에 항목 한 개 추가 (GROUPS는 그대로)
 *   2) 계산기 HTML 파일(+ 계산 스크립트) 추가
 * PC 좌측 사이드바, 모바일 상단 현재 단계 표시, 하단 5탭, 전체 서랍, 단계별 빠른 선택 시트,
 * 메인 카드 목록, 페이지 하단의 함께 보기 링크가 모두 이 메타데이터에서 자동으로 만들어집니다.
 *
 * 각 항목 필드
 *   id      : 고유 id (페이지 <body data-tool="..."> 값과 같게)
 *   group   : GROUPS의 id
 *   name    : 카드·메뉴에 쓰는 이름
 *   nav     : 짧은 이름
 *   line    : 한 줄 설명
 *   href    : ./#pension (메인 탭) 또는 health-insurance (별도 페이지, Cloudflare Clean URL)
 *   tab     : 메인 페이지의 탭 계산기면 탭 이름(pension·salary·work). 있으면 별도 페이지가 아니라 메인 탭으로 연결
 *   bnav    : (이전 바텀 내비게이션 호환용) 메인 페이지 탭 버튼의 data-bnav 값 (tab 계산기만)
 *   icon    : 아이콘 키 (ICONS 참고)
 *   image   : 카드 썸네일 (assets/)
 *   accent  : 색 강조 키 (blue·teal·indigo·mint·amber·gold 등)
 *   sample  : 카드에 미리 보여 주는 기본 계산 예시
 *   keywords: 검색·메뉴 보조용 낱말
 *   related : 함께 보기 링크에 추가할 다른 그룹 도구 id (같은 그룹 도구는 자동으로 먼저 붙음)
 *
 * 2026-12-20 프리미엄 리디자인 반영:
 *   PC(861px 이상)   — [data-ia="sidebar"] : 딥 네이비 고정 세로 사이드바(브랜드 + 홈 + 4대메뉴 × 15종)
 *   모바일(860px 이하) — 초슬림 상단 헤더(#nav-drawer-btn ☰ + 로고 + [data-ia="mobile-here"] 현재 단계)
 *                      + [data-ia="bottom-tabs"] : 하단 5개 고정 탭(홈·직장·퇴직·투자·노후) — 4대메뉴와 1:1
 *                      + #nav-drawer : 4대메뉴 × 15종 전체 세로 서랍(☰·전체 지도 칩)
 *                      + #nav-sheet  : 직장(6종)·퇴직(3종)·투자(4종)·노후(2종) 빠른 선택 시트
 */
(function (global) {
  'use strict';

  var BRAND_SVG = '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.1" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M4 19V6.5l4.6 5.2L12 7l3.4 4.7L20 6.5V19"/><circle cx="12" cy="18.5" r="1.5" fill="currentColor" stroke="none"/></svg>';

  var ICONS = {
    home: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.9" stroke-linecap="round" stroke-linejoin="round"><path d="M3.5 11.2 12 4l8.5 7.2"/><path d="M5.5 10v9.5h13V10"/><path d="M10 19.5v-5h4v5"/></svg>',
    grid: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.9" stroke-linecap="round" stroke-linejoin="round"><rect x="3.5" y="3.5" width="7" height="7" rx="2"/><rect x="13.5" y="3.5" width="7" height="7" rx="2"/><rect x="3.5" y="13.5" width="7" height="7" rx="2"/><rect x="13.5" y="13.5" width="7" height="7" rx="2"/></svg>',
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
    loan: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.9" stroke-linecap="round" stroke-linejoin="round"><path d="M3.5 11 12 4l8.5 7"/><path d="M5.5 10v9.5h13V10"/><path d="M9.5 19.5v-5h5v5"/><circle cx="17.5" cy="7" r="2.2"/><path d="M17.5 5.7v1.3l.8.6"/></svg>',
    globe: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.9" stroke-linecap="round" stroke-linejoin="round"><circle cx="12" cy="12" r="9"/><path d="M3.2 12h17.6"/><path d="M12 3c2.6 2.5 4 5.6 4 9s-1.4 6.5-4 9c-2.6-2.5-4-5.6-4-9s1.4-6.5 4-9z"/></svg>',
    shield: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.9" stroke-linecap="round" stroke-linejoin="round"><path d="M12 3.2 19.5 6v6.2c0 4.2-3 7.3-7.5 8.6-4.5-1.3-7.5-4.4-7.5-8.6V6z"/><path d="m8.8 12.2 2.3 2.3 4.3-4.4"/></svg>',
    book: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.9" stroke-linecap="round" stroke-linejoin="round"><path d="M4.5 19.5V5.8A2.3 2.3 0 0 1 6.8 3.5H20v14.2H6.8a2.3 2.3 0 0 0-2.3 2.3z"/><path d="M4.5 20a2.3 2.3 0 0 0 2.3 2.3H20v-4.6"/><path d="M8.6 7.6h7.2M8.6 11.2h5"/></svg>',
    table: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.9" stroke-linecap="round" stroke-linejoin="round"><rect x="3" y="4.5" width="18" height="15" rx="2.5"/><path d="M3 9.5h18M3 14.5h18M9 4.5v15"/></svg>',
    summary: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.9" stroke-linecap="round" stroke-linejoin="round"><circle cx="12" cy="12" r="9"/><path d="m15.6 8.4-2.1 5.1-5.1 2.1 2.1-5.1z"/><circle cx="12" cy="12" r="1.1" fill="currentColor" stroke="none"/></svg>'
  };

  /* 4대메뉴 아래 '가이드 · 기준' 섹션 — 내 입력값 통합 요약 + 실전 정보 허브 2종 */
  var GUIDE_PAGES = [
    { id: 'summary', name: '내 머니맵 통합 요약', nav: '통합 요약', line: '직장·퇴직·투자·노후 4단계를 내 숫자로 한 화면에 모아 보기', href: 'summary', icon: 'summary', accent: 'gold' },
    { id: 'guide', name: '실전 가이드 · 체크리스트', nav: '실전 가이드', line: '퇴사·연말정산·은퇴 5년 전 로드맵, 노무·세무 Q&A, 공식 기관 바로가기', href: 'guide', icon: 'book', accent: 'gold' },
    { id: 'rates', name: '2026~2027 공식 기준표', nav: '2026 기준표', line: '2025·2026·2027 3개년 요율·한도 비교표, 1차 공식 출처, 사이트 운영 원칙', href: 'rates', icon: 'table', accent: 'gold' }
  ];

  var GROUPS = [
    { id: 'workplace', name: '직장 근무 중', desc: '직장에 다니는 동안 받는 급여·4대보험·수당·연말정산·육아휴직·대출 상환', icon: 'briefcase', accent: 'blue' },
    { id: 'resignation', name: '퇴직·이직할 때', desc: '퇴직·이직할 때 정산하는 중도퇴사 급여·연차수당·퇴직금·실업급여', icon: 'box', accent: 'indigo' },
    { id: 'investment', name: '투자·자산', desc: '투자 복리·배당소득세·해외주식 양도소득세·중개형 ISA 절세 비교', icon: 'growth', accent: 'teal' },
    { id: 'retirement', name: '노후·연금', desc: '연금저축·IRP 세액공제와 은퇴 후 연금 수령·절세 설계', icon: 'bank', accent: 'violet' }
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
      id: 'compound-interest', group: 'investment', name: '투자 복리 계산기', nav: '복리',
      line: '거치식·적립식 복리 수익과 ISA·연금계좌 세후 금액, 물가 뺀 실질가치',
      href: 'compound-interest',
      icon: 'growth', image: 'assets/guide-compound.png', accent: 'mint',
      sample: '거치 1,000만+월 100만·7.5%·20년 → 세전 5억 7,976만원',
      keywords: ['복리', '투자', '적립식', '거치식', 'ISA', '연금계좌', '과세이연', '물가'],
      related: ['pension-plan', 'pension', 'dividend-tax']
    },
    {
      id: 'dividend-tax', group: 'investment', name: '배당소득세', nav: '배당세금',
      line: '국내 배당금 원천징수 15.4%, ISA·연금저축 세후 비교',
      href: 'dividend-tax',
      icon: 'coins', image: 'assets/guide-dividend.png', accent: 'gold',
      sample: '배당 500만 → 세후 4,230,000원',
      keywords: ['배당', '배당소득세', '배당세금', 'ISA'],
      related: ['pension', 'year-end-tax', 'salary']
    },
    {
      id: 'overseas-stock-tax', group: 'investment', name: '해외주식 양도소득세', nav: '해외양도세',
      line: '해외주식 양도차익·손실 통산, 기본공제 250만원과 22% 예상 세액·절세 효과',
      href: 'overseas-stock-tax',
      icon: 'globe', image: 'assets/guide-overseas-stock-tax.png', accent: 'amber',
      sample: '이익 1,000만·손실 200만 → 과세표준 550만 · 세금 1,210,000원 (440,000원 절세)',
      keywords: ['해외주식', '양도소득세', '양도세', '손익통산', '기본공제 250만원', '22%', '해외ETF', '5월 신고'],
      related: ['dividend-tax', 'isa-tax', 'compound-interest']
    },
    {
      id: 'isa-tax', group: 'investment', name: '중개형 ISA 절세 비교', nav: 'ISA 절세',
      line: '일반계좌 15.4% vs ISA 비과세·9.9% 비교, 손익통산과 연금계좌 전환 세액공제까지',
      href: 'isa-tax',
      icon: 'shield', image: 'assets/guide-isa-tax.png', accent: 'teal',
      sample: '수익 500만·일반형 → ISA 세금 297,000원 (473,000원 절세) + 전환 세액공제 165,000원',
      keywords: ['ISA', '중개형 ISA', '비과세', '분리과세', '절세', '손익통산', '연금계좌 전환', '서민형'],
      related: ['dividend-tax', 'compound-interest', 'pension']
    },
    {
      id: 'pension', group: 'retirement', name: '연금저축·IRP 세액공제', nav: '연금',
      line: '연금저축·IRP 납입액으로 돌려받는 세액공제 (16.5% / 13.2%)',
      href: './#pension', tab: 'pension', bnav: 'pension',
      icon: 'percent', image: 'assets/guide-pension.png', accent: 'blue',
      sample: '납입 700만 → 환급 1,155,000원',
      keywords: ['연금저축', 'IRP', '세액공제', '연금'],
      related: ['year-end-tax', 'salary', 'dividend-tax']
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

  /* 하단 5개 고정 탭 (모바일) — 홈 · 직장 · 퇴직 · 투자 · 노후 (4대메뉴와 1:1) */
  var BOTTOM_TABS = [
    { key: 'home', label: '홈', icon: 'home', href: './' },
    { key: 'workplace', label: '직장', icon: 'briefcase', sheet: 'workplace' },
    { key: 'resignation', label: '퇴직', icon: 'box', sheet: 'resignation' },
    { key: 'investment', label: '투자', icon: 'growth', sheet: 'investment' },
    { key: 'retirement', label: '노후', icon: 'bank', sheet: 'retirement' }
  ];

  var TAB_TOOL_MAP = { salary: 'salary', pension: 'pension', work: 'leave-severance' };

  function getTool(id) {
    for (var i = 0; i < TOOLS.length; i++) if (TOOLS[i].id === id) return TOOLS[i];
    return null;
  }
  function getGroup(id) {
    for (var i = 0; i < GROUPS.length; i++) if (GROUPS[i].id === id) return GROUPS[i];
    return null;
  }
  function getGuide(id) {
    for (var i = 0; i < GUIDE_PAGES.length; i++) if (GUIDE_PAGES[i].id === id) return GUIDE_PAGES[i];
    return null;
  }
  function toolsInGroup(groupId) {
    return TOOLS.filter(function (t) { return t.group === groupId; });
  }
  function esc(s) {
    return String(s).replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;');
  }
  function icon(key) { return ICONS[key] || ''; }

  // 5) 계산기 페이지 하단: '다음에 이어서 보면 좋은 계산기' 3개
  //    각 도구의 related(추천 흐름)를 먼저 놓고, 같은 그룹 도구와 나머지 도구로 채운다.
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

  /* ---------- 숫자 입력 천 단위 콤마 포맷 (금액·수량) ---------- */
  function formatNumberText(raw, decimal) {
    var s = String(raw == null ? '' : raw).replace(/,/g, '').replace(/\s+/g, '').trim();
    if (s === '') return '';
    if (decimal) {
      s = s.replace(/[^0-9.]/g, '');
      var dot = s.indexOf('.');
      if (dot >= 0) s = s.slice(0, dot + 1) + s.slice(dot + 1).replace(/\./g, '');
    } else {
      s = s.replace(/[^0-9]/g, '');
    }
    if (s === '') return '';
    if (s === '.') return '0.';
    var parts = s.split('.');
    var digits = parts[0].replace(/^0+(?=\d)/, '');
    if (digits === '') digits = '0';
    var out = digits.replace(/\B(?=(\d{3})+(?!\d))/g, ',');
    if (parts.length > 1) out += '.' + parts[1];
    return out;
  }

  function linkAttrs(t) {
    return ' href="' + esc(t.href) + '" data-tool-link="' + esc(t.id) + '"' +
      (t.tab ? ' data-tab-target="' + esc(t.tab) + '"' : '');
  }

  function activeToolOf(currentId, isHome, activeToolId) {
    if (activeToolId) return activeToolId;
    if (isHome) return null;
    return currentId;
  }

  /* ---------- PC 좌측 고정 사이드바 (861px 이상) ---------- */
  function sideNavHtml(currentId, isHome, activeToolId) {
    var activeId = activeToolOf(currentId, isHome, activeToolId);
    var homeCurrent = isHome && !activeId;
    return '<a class="side-brand" href="./" aria-label="제오의 머니맵 홈">' +
        '<span class="brand-mark brand-mark--map" aria-hidden="true">' + BRAND_SVG + '</span>' +
        '<span class="side-brand-text"><strong>제오의 머니맵</strong><em>Zeo\'s MoneyMap</em></span>' +
      '</a>' +
      '<nav class="side-nav" aria-label="계산기 전체 메뉴">' +
        '<a class="side-home' + (homeCurrent ? ' is-current' : '') + '" href="./"' + (homeCurrent ? ' aria-current="page"' : '') + '>' +
          '<span class="side-ico" aria-hidden="true">' + icon('home') + '</span><span>홈 · 전체 지도</span>' +
        '</a>' +
        GROUPS.map(function (g) {
          var tools = toolsInGroup(g.id);
          return '<section class="side-group accent-' + esc(g.accent) + '" aria-label="' + esc(g.name) + '">' +
            '<h2 class="side-group-title">' + icon(g.icon) + '<span>' + esc(g.name) + '</span><small>' + tools.length + '</small></h2>' +
            '<div class="side-list">' + tools.map(function (t) {
              var on = t.id === activeId;
              return '<a class="side-link accent-' + esc(t.accent) + (on ? ' is-current' : '') + '"' + linkAttrs(t) +
                (on ? ' aria-current="page"' : '') + '>' +
                '<span class="side-ico" aria-hidden="true">' + icon(t.icon) + '</span>' +
                '<span class="side-name">' + esc(t.name) + '</span></a>';
            }).join('') + '</div></section>';
        }).join('') +
      '</nav>' +
      '<section class="side-guide-group" aria-label="가이드 · 기준">' +
        '<h2 class="side-group-title side-guide-title">' + icon('book') + '<span>가이드 · 기준</span><small>' + GUIDE_PAGES.length + '</small></h2>' +
        '<div class="side-list">' + GUIDE_PAGES.map(function (g) {
          var on = !isHome && currentId === g.id;
          return '<a class="side-link side-guide-link accent-' + esc(g.accent) + (on ? ' is-current' : '') + '" href="' + esc(g.href) + '" data-guide-link="' + esc(g.id) + '"' +
            (on ? ' aria-current="page"' : '') + '>' +
            '<span class="side-ico" aria-hidden="true">' + icon(g.icon) + '</span>' +
            '<span class="side-name">' + esc(g.name) + '</span></a>';
        }).join('') + '</div></section>' +
      '<div class="side-foot"><span>2026년 공식 기준 · 무료 15종</span><a href="privacy">개인정보처리방침</a></div>';
  }

  /* ---------- 모바일 전체 서랍 (4대메뉴 × 15종 세로 리스트) ---------- */
  function drawerHtml(currentId, isHome, activeToolId) {
    var activeId = activeToolOf(currentId, isHome, activeToolId);
    var homeCurrent = isHome && !activeId;
    return '<div class="nav-backdrop" data-nav-close></div>' +
      '<aside class="nav-drawer-panel" role="dialog" aria-modal="true" aria-label="전체 메뉴">' +
        '<div class="drawer-head">' +
          '<span class="drawer-brand"><span class="brand-mark brand-mark--map" aria-hidden="true">' + BRAND_SVG + '</span>제오의 머니맵</span>' +
          '<button type="button" class="nav-close" data-nav-close aria-label="메뉴 닫기">×</button>' +
        '</div>' +
        '<div class="drawer-body">' +
          '<a class="drawer-item drawer-home' + (homeCurrent ? ' is-current' : '') + '" href="./"' + (homeCurrent ? ' aria-current="page"' : '') + '>' +
            '<span class="nav-ico" aria-hidden="true">' + icon('home') + '</span><span class="drawer-name">홈 · 전체 지도</span></a>' +
          GROUPS.map(function (g) {
            var tools = toolsInGroup(g.id);
            return '<section class="drawer-group accent-' + esc(g.accent) + '">' +
              '<h3>' + icon(g.icon) + '<span>' + esc(g.name) + '</span><small>' + tools.length + '</small></h3>' +
              '<div class="drawer-list">' + tools.map(function (t) {
                var on = t.id === activeId;
                return '<a class="drawer-item accent-' + esc(t.accent) + (on ? ' is-current' : '') + '"' + linkAttrs(t) +
                  (on ? ' aria-current="page"' : '') + '>' +
                  '<span class="nav-ico" aria-hidden="true">' + icon(t.icon) + '</span>' +
                  '<span class="drawer-name">' + esc(t.name) + '</span>' +
                  '<span class="drawer-arrow" aria-hidden="true">' + (on ? '●' : '›') + '</span></a>';
              }).join('') + '</div></section>';
          }).join('') +
          '<section class="drawer-guide-group" aria-label="가이드 · 기준">' +
            '<h3 class="drawer-guide-title">' + icon('book') + '<span>가이드 · 기준</span><small>' + GUIDE_PAGES.length + '</small></h3>' +
            '<div class="drawer-list">' + GUIDE_PAGES.map(function (g) {
              var on = !isHome && currentId === g.id;
              return '<a class="drawer-guide-item accent-' + esc(g.accent) + (on ? ' is-current' : '') + '" href="' + esc(g.href) + '" data-guide-link="' + esc(g.id) + '"' +
                (on ? ' aria-current="page"' : '') + '>' +
                '<span class="nav-ico" aria-hidden="true">' + icon(g.icon) + '</span>' +
                '<span class="drawer-name">' + esc(g.name) + '</span>' +
                '<span class="drawer-arrow" aria-hidden="true">' + (on ? '●' : '›') + '</span></a>';
            }).join('') + '</div></section>' +
        '</div>' +
      '</aside>';
  }

  /* ---------- 모바일 단계별 빠른 선택 시트 (직장 6종 · 퇴직 3종 · 투자 4종 · 노후 2종) ---------- */
  function sheetToolsHtml(tools, activeId) {
    return tools.map(function (t) {
      var on = t.id === activeId;
      return '<a class="sheet-item accent-' + esc(t.accent) + (on ? ' is-current' : '') + '"' + linkAttrs(t) +
        (on ? ' aria-current="page"' : '') + '>' +
        '<span class="nav-ico" aria-hidden="true">' + icon(t.icon) + '</span>' +
        '<span class="sheet-item-txt"><b>' + esc(t.name) + '</b><small>' + esc(t.line) + '</small></span>' +
        '<span class="sheet-arrow" aria-hidden="true">→</span></a>';
    }).join('');
  }

  function sheetHtml(key, currentId, isHome, activeToolId) {
    var activeId = activeToolOf(currentId, isHome, activeToolId);
    var g = getGroup(key) || GROUPS[0];
    var tools = toolsInGroup(g.id);
    var title = g.name;
    var desc = g.desc + ' · ' + tools.length + '종';
    var body = '<div class="sheet-list">' + sheetToolsHtml(tools, activeId) + '</div>';
    return '<div class="nav-backdrop" data-nav-close></div>' +
      '<div class="nav-sheet-panel" role="dialog" aria-modal="true" aria-labelledby="nav-sheet-title">' +
        '<div class="sheet-head">' +
          '<strong id="nav-sheet-title">' + esc(title) + '</strong>' +
          '<button type="button" class="nav-close" data-nav-close aria-label="닫기">×</button>' +
        '</div>' +
        '<p class="sheet-desc">' + esc(desc) + '</p>' +
        body +
      '</div>';
  }

  /* ---------- 모바일 상단 헤더 바로 아래 · 단계별 계산기 스트립 (항상 펼침) ---------- */
  function stripToolsHtml(tools, activeId) {
    return tools.map(function (t) {
      var on = t.id === activeId;
      return '<a class="mstrip-tool accent-' + esc(t.accent) + (on ? ' is-current' : '') + '"' + linkAttrs(t) +
        (on ? ' aria-current="page"' : '') + ' aria-label="' + esc(t.name) + '">' +
        '<span class="mstrip-tool-ico" aria-hidden="true">' + icon(t.icon) + '</span>' +
        '<span class="mstrip-tool-txt">' + esc(t.name) + '</span></a>';
    }).join('');
  }

  function stageStripHtml(currentId, isHome, activeToolId, stage) {
    if (isHome) {
      var activeId = activeToolOf(currentId, isHome, activeToolId);
      var g = getGroup(stage) || GROUPS[0];
      var tools = toolsInGroup(g.id);
      return '<div class="mstrip-row mstrip-stages" aria-label="단계 선택">' +
          GROUPS.map(function (gr) {
            var on = gr.id === g.id;
            return '<button type="button" class="mstrip-stage accent-' + esc(gr.accent) + (on ? ' is-active' : '') + '" data-stage-chip="' + esc(gr.id) + '" aria-pressed="' + (on ? 'true' : 'false') + '">' + esc(gr.name) + '</button>';
          }).join('') +
        '</div>' +
        '<div class="mstrip-row mstrip-tools" aria-label="' + esc(g.name) + ' 계산기 바로가기">' +
          stripToolsHtml(tools, activeId) +
        '</div>';
    }
    var cur = currentId ? getTool(currentId) : null;
    if (!cur) return '';
    var cg = getGroup(cur.group);
    return '<div class="mstrip-row mstrip-tools" aria-label="' + esc(cg ? cg.name : '') + ' 계산기 바로가기">' +
      stripToolsHtml(toolsInGroup(cur.group), cur.id) +
      '</div>';
  }

  /* ---------- 모바일 하단 5탭 (홈 · 직장 · 퇴직 · 투자 · 노후) ---------- */
  function bottomTabsHtml(currentId, isHome) {
    var cur = currentId ? getTool(currentId) : null;
    var activeKey = null;
    if (isHome) activeKey = 'home';
    else if (cur) activeKey = cur.group;
    return BOTTOM_TABS.map(function (b) {
      var on = b.key === activeKey;
      var cls = 'btab' + (on ? ' is-active' : '');
      var inner = '<span class="btab-ico" aria-hidden="true">' + icon(b.icon) + '</span><span class="btab-txt">' + esc(b.label) + '</span>';
      if (b.href) {
        return '<a class="' + cls + '" href="' + esc(b.href) + '"' + (on ? ' aria-current="page"' : '') + '>' + inner + '</a>';
      }
      if (b.drawer) {
        return '<button type="button" class="' + cls + '" data-open-drawer aria-haspopup="dialog" aria-controls="nav-drawer">' + inner + '</button>';
      }
      return '<button type="button" class="' + cls + '" data-sheet-group="' + esc(b.sheet) + '" aria-haspopup="dialog" aria-controls="nav-sheet">' + inner + '</button>';
    }).join('');
  }

  /* 대메뉴(group) → 빠른 선택 시트 키 (workplace · resignation · investment · retirement) */
  function sheetKeyForGroup(groupId) {
    return getGroup(groupId) ? groupId : null;
  }

  /* 모바일 상단 [현재 단계] 칩을 눌렀을 때: 홈이면 전체 지도 서랍, 계산기 페이지면 그 단계 빠른 선택 시트 */
  function activateHere() {
    if (!navState.isHome) {
      var t = navState.currentId ? getTool(navState.currentId) : null;
      var key = t ? sheetKeyForGroup(t.group) : null;
      if (key) { openSheet(key); return; }
    }
    openDrawer();
  }

  function hereAriaLabel(currentTool, isHome) {
    if (!isHome && currentTool) {
      var g = getGroup(currentTool.group);
      if (g) return g.name + ' · 빠른 선택 열기';
    }
    return '전체 지도 열기';
  }

  function mobileHereText(currentId, isHome) {
    if (isHome) return '전체 지도';
    var t = currentId ? getTool(currentId) : null;
    if (t) {
      var g = getGroup(t.group);
      return g ? g.name : t.name;
    }
    var gd = currentId ? getGuide(currentId) : null;
    if (gd) return gd.nav;
    return '개인정보처리방침';
  }

  /* ---------- 메인 페이지: 그룹 헤더 + 카드 ---------- */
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

  /* ---------- 계산기 페이지 하단: 함께 보면 좋은 계산기 3개 ---------- */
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

  var API = {
    GROUPS: GROUPS, TOOLS: TOOLS, ICONS: ICONS, BOTTOM_TABS: BOTTOM_TABS, GUIDE_PAGES: GUIDE_PAGES,
    getTool: getTool, getGroup: getGroup, getGuide: getGuide, toolsInGroup: toolsInGroup, relatedTools: relatedTools,
    sideNavHtml: sideNavHtml, drawerHtml: drawerHtml, sheetHtml: sheetHtml,
    bottomTabsHtml: bottomTabsHtml, mobileHereText: mobileHereText,
    stripToolsHtml: stripToolsHtml, stageStripHtml: stageStripHtml,
    formatNumberText: formatNumberText,
    reformatNumberInput: reformatNumberInput
  };
  global.WorkplaceTools = API;

  if (typeof document === 'undefined') return;

  /* ---------- overlay / drawer / sheet 상태 ---------- */
  var navState = { currentId: null, isHome: false, activeToolId: null, sheetKey: null, stripStage: 'workplace' };

  function qs(key) { return document.querySelector('[data-ia="' + key + '"]'); }

  function reformatNumberInput(el) {
    if (!el || !el.getAttribute) return;
    var decimal = el.getAttribute('data-numfmt') === 'dec';
    var raw = el.value == null ? '' : String(el.value);
    var caret = (typeof el.selectionStart === 'number') ? el.selectionStart : null;
    var sigBefore = 0;                    // 커서 앞의 숫자(소수 필드는 소수점 포함) 개수
    if (caret !== null) {
      var upto = Math.min(caret, raw.length);
      for (var i = 0; i < upto; i++) {
        var ch = raw.charAt(i);
        if (/[0-9]/.test(ch) || (decimal && ch === '.')) sigBefore++;
      }
    }
    var formatted = formatNumberText(raw, decimal);
    if (el.value !== formatted) el.value = formatted;
    if (caret !== null && typeof el.setSelectionRange === 'function' && document.activeElement === el) {
      var pos;
      if (caret >= raw.length) {
        /* 끝에서 입력 중이면 커서를 끝에 둡니다 — 소수점 뒤에 친 숫자가 소수점 앞으로 튀지 않게(예: 4. → 4.2) */
        pos = formatted.length;
      } else {
        pos = 0;
        var seen = 0;
        while (pos < formatted.length && seen < sigBefore) {
          var c = formatted.charAt(pos);
          if (/[0-9]/.test(c) || (decimal && c === '.')) seen++;
          pos++;
        }
      }
      try { el.setSelectionRange(pos, pos); } catch (err) {}
    }
  }

  function formatAllNumberInputs() {
    if (!document.querySelectorAll) return;
    var list = document.querySelectorAll('input[data-numfmt]');
    Array.prototype.slice.call(list).forEach(function (el) { reformatNumberInput(el); });
  }

  /* ---------- 모바일 표 가로 스크롤 안내 (넘칠 때만 표시 · 동적 렌더 후에도 재적용) ---------- */
  var __tsTimer = null;
  function enhanceTableScroll() {
    if (!document.querySelectorAll) return;
    var list = document.querySelectorAll('.table-scroll');
    Array.prototype.slice.call(list).forEach(function (box) {
      if (!box) return;
      var hint = (box.querySelector ? box.querySelector('.table-scroll-hint') : null);
      if (!hint) {
        if (!box.insertBefore || !document.createElement) return;
        hint = document.createElement('span');
        hint.className = 'table-scroll-hint';
        hint.setAttribute('aria-hidden', 'true');
        hint.textContent = '← 좌우로 밀어 전체 표 보기 →';
        try { box.insertBefore(hint, box.firstChild); } catch (e) { return; }
      }
      if (!box.__tsSync) {
        box.__tsSync = function () {
          var h = box.querySelector ? box.querySelector('.table-scroll-hint') : hint;
          var over = box.scrollWidth > box.clientWidth + 2;
          if (h) h.hidden = !over;
          if (box.classList) {
            box.classList.toggle('is-scrollable', over);
            box.classList.toggle('is-scroll-end', over && (box.scrollLeft + box.clientWidth) >= (box.scrollWidth - 2));
          }
        };
        if (box.addEventListener) box.addEventListener('scroll', box.__tsSync);
        if (global.addEventListener) global.addEventListener('resize', box.__tsSync);
      }
      box.setAttribute('data-scroll-hint', '1');
      box.__tsSync();
      if (typeof setTimeout === 'function') setTimeout(box.__tsSync, 120);
    });
  }
  function watchTableScrollRerender() {
    if (typeof MutationObserver !== 'function' || !document.body || document.body.nodeType !== 1) return;
    try {
      var obs = new MutationObserver(function () {
        if (__tsTimer) return;
        __tsTimer = setTimeout(function () { __tsTimer = null; enhanceTableScroll(); }, 80);
      });
      obs.observe(document.body, { childList: true, subtree: true });
    } catch (e) {}
  }

  function setBodyLock(lock) {
    if (document.body && document.body.classList) document.body.classList.toggle('nav-open', !!lock);
  }

  function closeOverlays() {
    var dr = document.getElementById('nav-drawer');
    if (dr) dr.hidden = true;
    var sh = document.getElementById('nav-sheet');
    if (sh) sh.hidden = true;
    var btn = document.getElementById('nav-drawer-btn');
    if (btn) btn.setAttribute('aria-expanded', 'false');
    navState.sheetKey = null;
    setBodyLock(false);
  }

  function openDrawer() {
    var dr = document.getElementById('nav-drawer');
    if (!dr) return;
    var sh = document.getElementById('nav-sheet');
    if (sh) sh.hidden = true;
    dr.hidden = false;
    var btn = document.getElementById('nav-drawer-btn');
    if (btn) btn.setAttribute('aria-expanded', 'true');
    navState.sheetKey = null;
    setBodyLock(true);
  }

  function openSheet(key) {
    var sh = document.getElementById('nav-sheet');
    if (!sh) return;
    var dr = document.getElementById('nav-drawer');
    if (dr) dr.hidden = true;
    sh.innerHTML = sheetHtml(key, navState.currentId, navState.isHome, navState.activeToolId);
    sh.hidden = false;
    navState.sheetKey = key;
    var btn = document.getElementById('nav-drawer-btn');
    if (btn) btn.setAttribute('aria-expanded', 'false');
    setBodyLock(true);
  }

  function renderStrip() {
    var el = qs('stage-strip');
    if (!el) return;
    var cur = navState.currentId ? getTool(navState.currentId) : null;
    if (!navState.isHome && !cur) { el.innerHTML = ''; el.hidden = true; return; }
    el.hidden = false;
    el.innerHTML = stageStripHtml(navState.currentId, navState.isHome, navState.activeToolId, navState.stripStage);
  }

  /* ---------- 탭 계산기 연결 (메인 페이지) ---------- */
  function markActive(toolId) {
    if (!navState.isHome) return;
    navState.activeToolId = toolId || null;
    if (toolId) {
      var at = getTool(toolId), ag = at ? getGroup(at.group) : null;
      if (ag) navState.stripStage = ag.id;
    }
    renderStrip();
    var sidebar = qs('sidebar');
    if (sidebar) sidebar.innerHTML = sideNavHtml(navState.currentId, navState.isHome, navState.activeToolId);
    var dr = document.getElementById('nav-drawer');
    if (dr) {
      var wasHidden = dr.hidden;
      dr.innerHTML = drawerHtml(navState.currentId, navState.isHome, navState.activeToolId);
      dr.hidden = wasHidden;
    }
  }

  function syncFromHash() {
    if (!navState.isHome) return;
    var h = (global.location && global.location.hash ? global.location.hash.replace('#', '') : '');
    markActive(TAB_TOOL_MAP[h] || null);
  }

  function handleTabLink(e) {
    var target = e.target && e.target.closest ? e.target.closest('a[data-tab-target]') : null;
    if (!target) return;
    var tabName = target.getAttribute('data-tab-target');
    var tabBtn = document.querySelector('.tabs .tab[data-tab="' + tabName + '"]');
    if (!tabBtn) return;             // 별도 페이지에는 탭이 없으므로 일반 링크로 이동
    e.preventDefault();
    tabBtn.click();
    markActive(target.getAttribute('data-tool-link') || TAB_TOOL_MAP[tabName] || null);
    var panel = document.getElementById('panel-' + tabName);
    if (panel && panel.scrollIntoView) panel.scrollIntoView({ behavior: 'smooth', block: 'start' });
    if (global.history && history.replaceState) history.replaceState(null, '', '#' + tabName);
  }

  function handleNavClick(e) {
    var t = e.target;
    if (!t || !t.closest) return;
    if (t.closest('[data-ia="mobile-here"]')) {
      e.preventDefault();
      activateHere();
      return;
    }
    if (t.closest('#nav-drawer-btn') || t.closest('[data-open-drawer]')) {
      e.preventDefault();
      openDrawer();
      return;
    }
    if (t.closest('[data-nav-close]')) {
      closeOverlays();
      return;
    }
    var sc = t.closest('[data-stage-chip]');
    if (sc) {
      e.preventDefault();
      var gid = sc.getAttribute('data-stage-chip');
      if (gid && getGroup(gid)) { navState.stripStage = gid; renderStrip(); }
      return;
    }
    var sg = t.closest('[data-sheet-group]');
    if (sg) {
      e.preventDefault();
      var key = sg.getAttribute('data-sheet-group');
      if (key) openSheet(key);
      return;
    }
    if (t.closest('#nav-drawer a') || t.closest('#nav-sheet a')) {
      closeOverlays();
      return;
    }
  }

  function handleNavKeydown(e) {
    if (e.key === 'Escape' || e.keyCode === 27) { closeOverlays(); return; }
    var activate = e.key === 'Enter' || e.key === ' ' || e.key === 'Spacebar' || e.keyCode === 13 || e.keyCode === 32;
    if (activate) {
      var t = e.target;
      if (t && t.closest && t.closest('[data-ia="mobile-here"]')) {
        e.preventDefault();
        activateHere();
      }
    }
  }

  function init() {
    var currentId = document.body && document.body.getAttribute ? document.body.getAttribute('data-tool') : null;
    var currentTool = currentId ? getTool(currentId) : null;
    var isHome = !!document.getElementById('panel-pension');
    var hash = (global.location && global.location.hash ? global.location.hash.replace('#', '') : '');
    navState.currentId = currentId;
    navState.isHome = isHome;
    navState.activeToolId = isHome && TAB_TOOL_MAP[hash] ? TAB_TOOL_MAP[hash] : null;
    var initialStage = null;
    if (isHome && navState.activeToolId) {
      var initTool = getTool(navState.activeToolId), initGroup = initTool ? getGroup(initTool.group) : null;
      if (initGroup) initialStage = initGroup.id;
    }
    navState.stripStage = initialStage || 'workplace';
    renderStrip();

    var sidebar = qs('sidebar');
    if (sidebar) sidebar.innerHTML = sideNavHtml(currentId, isHome, navState.activeToolId);
    var here = qs('mobile-here');
    if (here) {
      here.textContent = mobileHereText(currentId, isHome);
      here.setAttribute('role', 'button');
      here.setAttribute('tabindex', '0');
      here.setAttribute('aria-haspopup', 'dialog');
      here.setAttribute('aria-label', hereAriaLabel(currentTool, isHome));
    }
    var bt = qs('bottom-tabs');
    if (bt) bt.innerHTML = bottomTabsHtml(currentId, isHome);
    var dr = qs('drawer');
    if (dr) {
      dr.innerHTML = drawerHtml(currentId, isHome, navState.activeToolId);
      dr.hidden = true;
    }
    var sh = qs('sheet');
    if (sh) sh.hidden = true;
    var tg = qs('tool-groups');
    if (tg) renderToolGroups(tg);
    var rel = qs('related');
    if (rel && currentId && currentTool) renderRelated(rel, currentId);
    var cnt = qs('tool-count');
    if (cnt) cnt.textContent = TOOLS.length + '개 · ' + GROUPS.length + '개 단계';

    formatAllNumberInputs();
    enhanceTableScroll();
    watchTableScrollRerender();

    if (document.addEventListener) {
      document.addEventListener('click', handleNavClick);
      document.addEventListener('click', handleTabLink);
      document.addEventListener('keydown', handleNavKeydown);
      document.addEventListener('compositionstart', function (e) {
        var t = e.target;
        if (t && t.getAttribute && t.getAttribute('data-numfmt')) t.__numfmtComposing = true;
      });
      document.addEventListener('compositionend', function (e) {
        var t = e.target;
        if (t && t.getAttribute && t.getAttribute('data-numfmt')) {
          t.__numfmtComposing = false;
          reformatNumberInput(t);
        }
      });
      document.addEventListener('input', function (e) {
        var t = e.target;
        if (!t || !t.getAttribute || !t.getAttribute('data-numfmt')) return;
        if (e.isComposing || t.__numfmtComposing) return;   // 한글·영문 IME 조합 중에는 건드리지 않음
        reformatNumberInput(t);
      });
      document.addEventListener('change', function (e) {
        var t = e.target;
        if (t && t.getAttribute && t.getAttribute('data-numfmt') && !t.__numfmtComposing) reformatNumberInput(t);
      });
      document.addEventListener('keydown', function (e) {
        var t = e.target;
        if (!t || !t.getAttribute || !t.getAttribute('data-numfmt')) return;
        if (e.isComposing) return;
        /* 콤마 바로 앞에서 Backspace → 콤마를 지우지 않고 그 앞 숫자를 지웁니다 */
        if ((e.key === 'Backspace' || e.keyCode === 8) && typeof t.selectionStart === 'number' && t.selectionStart === t.selectionEnd && t.selectionStart > 0) {
          var val = String(t.value || '');
          var cpos = t.selectionStart;
          if (val.charAt(cpos - 1) === ',') {
            try {
              t.value = val.slice(0, cpos - 2) + val.slice(cpos);
              t.setSelectionRange(cpos - 2, cpos - 2);
              reformatNumberInput(t);
              if (typeof t.dispatchEvent === 'function' && typeof Event === 'function') {
                t.dispatchEvent(new Event('input', { bubbles: true }));
              }
            } catch (err) {}
            if (e.preventDefault) e.preventDefault();
            return;
          }
        }
        if (e.key === 'Enter') {
          e.preventDefault();
          if (t.blur) t.blur();   // enterkeyhint="done" — 키보드 내림
        }
      });
      document.addEventListener('click', function (e) {
        var t = e.target;
        if (!t || !t.closest) return;
        if (t.closest('.preset-chip') || t.closest('[data-reset]') || t.closest('[data-scenario]')) {
          if (typeof setTimeout === 'function') setTimeout(formatAllNumberInputs, 0);
          else formatAllNumberInputs();
        }
      });
      if (global.addEventListener) global.addEventListener('hashchange', syncFromHash);
    }
  }

  // 이 스크립트는 각 페이지 본문 맨 끝(</body> 직전)에서 불러오므로 DOM이 이미 준비되어 있다.
  init();

})(typeof window !== 'undefined' ? window : this);
