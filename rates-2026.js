/*
 * 직장인·투자자 실무 계산기 — 2026년 공통 기준값 (rates-2026.js)
 *
 * 모든 계산기(app.js · extra-app.js · extra-app2.js, 앞으로 추가되는 계산기 포함)가
 * 이 파일 하나의 2026년 요율·한도·상수를 함께 사용합니다.
 * 숫자를 바꿀 때는 이 파일만 고치고, tests/test-calculations.py의 '공통 기준 일치' 테스트를 돌리세요.
 *
 * 근거(2026년 12월 20일 최종 확인)
 *  - 4대보험: 국민연금 9.5%(본인 4.75%, 2026.7.1.~2027.6.30. 기준소득월액 41만~659만원),
 *    건강보험 7.19%(본인 3.595%, 보수월액 280,667~127,725,731원), 장기요양 0.9448%(건강보험료의 13.14%),
 *    고용보험 실업급여분 1.8%(본인 0.9%, 65세 이상 제외)
 *  - 2026년 최저임금: 시간급 10,320원, 월 환산 2,156,880원(209시간) — 고용노동부 고시 제2025-47호
 *  - 비과세 식대: 월 20만원 — 소득세법 제12조 제3호 러목
 *  - 연금계좌 세액공제: 소득세법 제59조의3 (연금저축 600만·합산 900만원, 16.5% / 13.2%)
 *  - 근로소득 간이세액표: 소득세법 시행령 별표 2 (2026.2.27. 개정) — payroll-table-2026.js
 */
(function (global) {
  'use strict';

  var R = {
    year: 2026,

    /* ---------- 4대보험 (2026년, 직장가입자) ---------- */
    nps: { total: 0.095, employee: 0.0475, cap: 6590000, floor: 410000 },
    health: { total: 0.0719, employee: 0.03595, floorBase: 280667, capBase: 127725731 },
    ltc: { rate: 0.009448, toHealth: 0.1314 },
    employment: { total: 0.018, employee: 0.009, exemptAge: 65 },

    /* ---------- 공통 ---------- */
    localRate: 0.1,
    mealNonTaxMonthly: 200000,
    minimumWage: { hourly: 10320, monthly: 2156880, monthlyHours: 209 },

    /* ---------- 연금계좌 세액공제 (소득세법 제59조의3) ---------- */
    pension: {
      savingsCap: 6000000,
      totalCap: 9000000,
      rateLow: 0.165,
      rateHigh: 0.132,
      salaryThreshold: 55000000,
      otherThreshold: 45000000
    },

    /* ---------- 근로소득 간이세액표 자녀 세액공제 월액 (2026.2.27. 개정) ---------- */
    childCreditMonthly: { one: 20830, two: 45830, extraEach: 33330 },

    /* ---------- 연차·퇴직금 (근로기준법) ---------- */
    labor: { monthlyHours: 209, dailyHours: 8, severanceDays: 30, daysPerYear: 365 },

    /* ---------- 구직급여(실업급여), 2026.1.1. 이후 이직자 ---------- */
    jobseeker: {
      rate: 0.6,
      baseCap: 113500,
      dailyCap: 68100,
      floorRate: 0.8,
      dailyFloor8h: 66048,
      waitingDays: 7,
      maxDailyHours: 8,
      minInsuredMonthsForEligibility: 6,
      bracketLabels: ['1년 미만', '1년 이상 ~ 3년 미만', '3년 이상 ~ 5년 미만', '5년 이상 ~ 10년 미만', '10년 이상'],
      daysUnder50: [120, 150, 180, 210, 240],
      daysOver50: [120, 180, 210, 240, 270]
    },

    /* ---------- 배당소득세 · ISA · 연금계좌 수령 ---------- */
    dividend: {
      incomeRate: 0.14,
      localOnIncome: 0.1,
      totalRate: 0.154,
      threshold: 20000000,
      isa: { exemptGeneral: 2000000, exemptLow: 4000000, excessRate: 0.099, annualLimit: 20000000, totalLimit: 100000000, lockYears: 3 },
      pension: { withdrawRate: 0.055, withdrawRateMid: 0.044, withdrawRateOld: 0.033 }
    },

    /* ---------- 해외주식 양도소득세 (14번째 계산기, 2026년 귀속 기준) ----------
     *  소득세법 제94조①2호의2(국외주식 등 양도), 제97조(필요경비), 제103조(양도소득 기본공제 연 250만원),
     *  제104조①(세율 20%), 제110조(확정신고 다음 해 5월 1일~31일), 지방세법 제103조의13(지방소득세 10%)
     *  손실은 같은 해(1.1.~12.31. 결제분) 해외주식·과세대상 국내주식 양도소득과 통산하며 다음 해로 이월되지 않음 */
    overseasStock: {
      basicDeduction: 2500000,
      incomeTaxRate: 0.20,
      localRate: 0.10,
      taxRate: 0.22,
      filingStartMonth: 5,
      filingStartDay: 1,
      filingEndMonth: 5,
      filingEndDay: 31,
      noReportPenaltyRate: 0.20,
      latePayDailyRate: 0.00022     // 납부지연가산세 연 10.95% ÷ 365 (안내용)
    },

    /* ---------- 중개형 ISA 절세 비교 (15번째 계산기, 2026년 기준) ----------
     *  조세특례제한법 제91조의18(개인종합자산관리계좌 과세특례), 시행령 제93조의4(손익통산)
     *  소득세법 제129조①2호·지방세법 제103조의13 → 일반계좌 배당·이자·국내상장 해외ETF 차익 15.4%
     *  ISA: 순이익 일반형 200만원 / 서민·농어민형 400만원 비과세 + 초과분 9.9% 분리과세
     *  만기일부터 60일 이내 연금계좌 전환: 전환금액의 10%(최대 300만원) 추가 세액공제
     *   — 소득세법 제59조의3①·④, 시행령 제118조의2③ */
    isa: {
      generalTaxRate: 0.14,
      localOnIncome: 0.1,
      generalTotalRate: 0.154,
      financialThreshold: 20000000,
      exemptGeneral: 2000000,
      exemptLow: 4000000,
      excessRate: 0.099,
      annualLimit: 20000000,
      totalLimit: 100000000,
      lockYears: 3,
      conversionDays: 60,
      conversionDeductionRate: 0.10,
      conversionCap: 3000000,
      pensionRateLow: 0.165,
      pensionRateHigh: 0.132
    },

    /* ---------- 연말정산 (2026년 귀속) ---------- */
    yearEnd: {
      earnedDeductionCap: 20000000,
      basicPerPerson: 1500000,
      additional: { elderly: 1000000, disabled: 2000000, female: 500000, singleParent: 1000000, incomeLimit: 30000000 },

      // 소득세법 제59조의2 — 2026년 귀속은 9세 이상(2017년생 제외)
      child: { one: 250000, two: 550000, extraEach: 400000 },
      birth: { first: 300000, second: 500000, third: 700000 },
      // 조세특례제한법 제92조 — 2024.1.1.~2026.12.31. 혼인신고, 생애 1회
      marriage: 500000,

      // 소득세법 제59조
      earnedCredit: { baseTax: 1300000, rateLow: 0.55, baseCredit: 715000, rateHigh: 0.30 },

      // 소득세법 제55조 기본세율
      brackets: [
        { upTo: 14000000, rate: 0.06, deduction: 0 },
        { upTo: 50000000, rate: 0.15, deduction: 1260000 },
        { upTo: 88000000, rate: 0.24, deduction: 5760000 },
        { upTo: 150000000, rate: 0.35, deduction: 15440000 },
        { upTo: 300000000, rate: 0.38, deduction: 19940000 },
        { upTo: 500000000, rate: 0.40, deduction: 25940000 },
        { upTo: 1000000000, rate: 0.42, deduction: 35940000 },
        { upTo: Infinity, rate: 0.45, deduction: 65940000 }
      ],

      // 조세특례제한법 제126조의2 (2026년 사용분)
      creditCard: {
        thresholdRate: 0.25,
        rateCredit: 0.15, rateCheck: 0.30, rateCulture: 0.30, rateTraditional: 0.40, rateTransit: 0.40,
        cultureGrossLimit: 70000000,
        baseLimitLow: 3000000, baseLimitHigh: 2500000,
        childAddLow: 500000, childAddHigh: 250000,
        addLimitLow: 3000000, addLimitHigh: 2000000
      },

      // 소득세법 제59조의4 특별세액공제 · 조세특례제한법 제95조의2 월세
      special: {
        lifeInsuranceRate: 0.12, lifeInsuranceCap: 1000000,
        disabledInsuranceRate: 0.15, disabledInsuranceCap: 1000000,
        medicalThresholdRate: 0.03, medicalGeneralCap: 7000000,
        medicalRate: 0.15, medicalPrematureRate: 0.20, medicalInfertilityRate: 0.30,
        educationRate: 0.15, eduSchoolCap: 3000000, eduUniCap: 9000000,
        donationRateLow: 0.15, donationRateHigh: 0.30, donationHighThreshold: 10000000, donationIncomeCapRate: 0.30,
        rentRateLow: 0.17, rentRateHigh: 0.15, rentCap: 10000000, rentSalaryThresholdLow: 55000000, rentSalaryLimit: 80000000,
        standardCredit: 130000
      }
    },

    /* ---------- 주휴·연장수당 (근로기준법 제55조·제56조) ---------- */
    overtime: {
      weeklyHolidayMinHours: 15,
      weeklyHolidayMaxHours: 8,
      fullTimeWeeklyHours: 40,
      weeksPerMonth: 4.345,
      weeksPerYear: 365 / 7,
      overtimePremiumRate: 0.5,
      nightPremiumRate: 0.5,
      holidayPremiumRate: 0.5,
      holidayOver8PremiumRate: 1.0,
      holidayOver8ExtensionRate: 0.5,
      weeklyOvertimeLimitHours: 12,
      smallWorkplaceLimit: 5
    },

    /* ---------- 육아휴직급여 (고용보험법 시행령 제95조·제95조의3, 2026.9.18. 시행) ---------- */
    parental: {
      floor: 700000,
      general: [
        { upToMonth: 3, rate: 1.0, cap: 2500000 },
        { upToMonth: 6, rate: 1.0, cap: 2000000 },
        { upToMonth: 99, rate: 0.8, cap: 1600000 }
      ],
      togetherCaps: [2500000, 2500000, 3000000, 3500000, 4000000, 4500000],
      single: [
        { upToMonth: 3, rate: 1.0, cap: 3000000 },
        { upToMonth: 6, rate: 1.0, cap: 2000000 },
        { upToMonth: 99, rate: 0.8, cap: 1600000 }
      ],
      childAgeLimitMonths: 18,
      minLeaveDays: 30,
      insuredDaysMin: 180,
      maxMonths: 18
    },

    /* ---------- 중도퇴사 급여 ---------- */
    midResignation: {
      standardMonthlyHours: 209
    },

    /* ---------- 노후 연금 수령·절세 설계 (11번째 계산기, 2026년 기준) ----------
     *  소득세법 제14조③9호·제20조의3·제47조·제47조의2·제50조·제64조의4·제115조·제129조
     *  국민연금법 제63조의2(2026.6.17. 시행 개정) 및 보건복지부 2026년 A값 고시(3,193,511원)
     *  국민건강보험법 제69조·제110조, 시행령 제41조·제42조·제44조·별표 4, 시행규칙 제44조
     *  보건복지부 고시 제2025-221호(경감고시)·제2025-222호(상·하한) */
    pensionPlan: {
      // 사적연금(연금계좌 세액공제분·운용수익) 연 1,500만원 기준 — 소득세법 제14조③9호
      privateThreshold: 15000000,
      // 1,500만원 초과 시 선택 가능한 16.5% 분리과세 (소득세 15% + 지방세 1.5%) — 제64조의4
      flatSeparateRate: 0.165,
      // 연령별 사적연금 원천징수세율(지방소득세 포함) — 제129조①5호의2
      ageRates: [
        { upToAge: 69, rate: 0.055 },
        { upToAge: 79, rate: 0.044 },
        { upToAge: 999, rate: 0.033 }
      ],
      // 종신계약 연금 3% + 지방세 0.3% (2026.1.1. 연금수령분부터, 종전 4%) — 제129조①5호의2다목
      lifetimeRate: 0.033,
      // 연금소득공제(소득세법 제47조의2, 한도 900만원)
      deduction: { first: 3500000, second: 7000000, third: 14000000, cap: 9000000 },
      // 근로소득공제(소득세법 제47조) — 종합과세·국민연금 감액의 근로소득금액 계산용
      earnedDeduction: {
        brackets: [
          { upTo: 5000000, base: 0, rate: 0.7 },
          { upTo: 15000000, base: 3500000, rate: 0.4 },
          { upTo: 45000000, base: 7500000, rate: 0.15 },
          { upTo: 100000000, base: 12000000, rate: 0.05 },
          { upTo: Infinity, base: 14750000, rate: 0.02 }
        ],
        cap: 20000000
      },
      // 금융소득 종합과세 문턱(2,000만원)과 분리과세 원천징수(15.4%)
      financialThreshold: 20000000,
      financialSeparateRate: 0.154,
      basicDeductionPerPerson: 1500000,
      standardTaxCredit: 130000,
      localRate: 0.1,

      // 국민연금 소득활동 감액 (국민연금법 제63조의2, 2026.6.17. 시행: 1·2구간 폐지)
      publicPension: {
        aValue: 3193511,          // 2026년 A값(전체 가입자 평균소득월액)
        exemptExcess: 2000000,    // A값+200만원 미만 초과는 감액 없음
        brackets: [
          { minExcess: 2000000, maxExcess: 3000000, base: 150000, rate: 0.15 },
          { minExcess: 3000000, maxExcess: 4000000, base: 300000, rate: 0.20 },
          { minExcess: 4000000, maxExcess: Infinity, base: 500000, rate: 0.25 }
        ],
        maxYears: 5,
        capRatio: 0.5             // 노령연금액의 1/2 한도
      },

      // 조기수령 감액(연 6%)·연기 가산(연 7.2%), 최대 5년 — 국민연금법 제62조·제63조의2
      timing: { earlyRatePerYear: 0.06, lateRatePerYear: 0.072, maxYears: 5, normalAgeFrom1969: 65 },

      // 연금계좌 연금수령한도 = 평가액 ÷ (11 − 연차) × 120%, 11년차부터 한도 없음 — 시행령 제40조의2③
      withdrawalLimit: { baseYears: 11, multiplier: 1.2, noLimitFromYear: 11 },

      // 이연퇴직소득 연금수령: 퇴직소득세의 70%(10년 이하)·60%(20년 이하)·50%(20년 초과) — 제129조①5호의3
      deferredRetirement: {
        rates: [
          { maxYear: 10, factor: 0.7 },
          { maxYear: 20, factor: 0.6 },
          { maxYear: 999, factor: 0.5 }
        ]
      },

      // 건강보험 지역가입자 (2026년: 보험료율 7.19%, 장기요양 0.9448%, 부과점수당 211.5원)
      health: {
        rate: 0.0719,
        ltcRate: 0.009448,
        ltcToHealth: 0.1314,
        pointValue: 211.5,
        incomeEval: { publicPension: 0.5, earned: 0.5, business: 1, rental: 1, other: 1, financial: 1 },
        financialThreshold: 10000000,   // 이자·배당 연 1,000만원 초과 시 전액 반영
        propertyDeduction: 100000000,   // 재산세 과세표준 1억원 기본공제
        rentEval: { monthlyRentTimes: 40, rate: 0.3 }, // 전월세 평가 = (보증금 + 월세×40) × 30%
        monthlyFloor: 20160,
        monthlyCap: 4591740,
        // 2026년 재산보험료부과점수 (시행령 별표 4, 60등급) — 1억원 공제 후 금액(만원) 기준
        propertyGrades: [
          { upTo: 450, points: 22 }, { upTo: 900, points: 44 }, { upTo: 1350, points: 66 }, { upTo: 1800, points: 97 },
          { upTo: 2250, points: 122 }, { upTo: 2700, points: 146 }, { upTo: 3150, points: 171 }, { upTo: 3600, points: 195 },
          { upTo: 4050, points: 219 }, { upTo: 4500, points: 244 }, { upTo: 5020, points: 268 }, { upTo: 5590, points: 294 },
          { upTo: 6220, points: 320 }, { upTo: 6930, points: 344 }, { upTo: 7710, points: 365 }, { upTo: 8590, points: 386 },
          { upTo: 9570, points: 412 }, { upTo: 10700, points: 439 }, { upTo: 11900, points: 465 }, { upTo: 13300, points: 490 },
          { upTo: 14800, points: 516 }, { upTo: 16400, points: 535 }, { upTo: 18300, points: 559 }, { upTo: 20400, points: 586 },
          { upTo: 22700, points: 611 }, { upTo: 25300, points: 637 }, { upTo: 28100, points: 659 }, { upTo: 31300, points: 681 },
          { upTo: 34900, points: 706 }, { upTo: 38800, points: 731 }, { upTo: 43200, points: 757 }, { upTo: 48100, points: 785 },
          { upTo: 53600, points: 812 }, { upTo: 59700, points: 841 }, { upTo: 66500, points: 881 }, { upTo: 74000, points: 921 },
          { upTo: 82400, points: 961 }, { upTo: 91800, points: 1001 }, { upTo: 103000, points: 1041 }, { upTo: 114000, points: 1091 },
          { upTo: 127000, points: 1141 }, { upTo: 142000, points: 1191 }, { upTo: 158000, points: 1241 }, { upTo: 176000, points: 1291 },
          { upTo: 196000, points: 1341 }, { upTo: 218000, points: 1391 }, { upTo: 242000, points: 1451 }, { upTo: 270000, points: 1511 },
          { upTo: 300000, points: 1571 }, { upTo: 330000, points: 1641 }, { upTo: 363000, points: 1711 }, { upTo: 399300, points: 1781 },
          { upTo: 439230, points: 1851 }, { upTo: 483153, points: 1921 }, { upTo: 531468, points: 1991 }, { upTo: 584615, points: 2061 },
          { upTo: 643077, points: 2131 }, { upTo: 707385, points: 2201 }, { upTo: 778124, points: 2271 }, { upTo: Infinity, points: 2341 }
        ],
        dependent: {
          incomeLimit: 20000000,
          incomeLimitHighProperty: 10000000,
          propertyLimit: 540000000,
          propertyHighLimit: 900000000,
          businessIncomeLimit: 5000000
        }
      },

      // 임의계속가입 (국민건강보험법 제110조, 시행령 제77조, 경감고시 제9조)
      voluntary: {
        discountRate: 0.5,
        maxMonths: 36,
        lookbackMonths: 18,
        minInsuredMonths: 12,
        otherIncomeThreshold: 20000000,
        monthlyCap: 9183480
      }
    },

    /* ---------- 투자 복리 (12번째 계산기, 2026년 기준) ----------
     *  이자·배당소득세 14% + 지방소득세 1.4% = 15.4% (소득세법 제129조①1호·2호, 제85조의2)
     *  ISA: 일반형 비과세 200만원(서민형 400만원), 초과분 9.9% 분리과세 — 조세특례제한법 제91조의18
     *  연금계좌: 과세이연 → 연금 수령 시 연금소득세 5.5%(70세 미만, 지방세 포함) — 소득세법 제129조①5호의2
     *  물가상승률 2.5%는 한국은행 물가안정목표(2%)를 참고한 예시값(사용자 입력) */
    compound: {
      taxRateGeneral: 0.154,
      isa: {
        exemptGeneral: 2000000,
        exemptLow: 4000000,
        excessRate: 0.099,
        annualLimit: 20000000,
        totalLimit: 100000000,
        lockYears: 3
      },
      pensionAccount: {
        taxRate: 0.055
      },
      defaultInflation: 0.025,
      presets: [
        { key: 'deposit', name: '예·적금형', rate: 0.035, desc: '원금 보장 · 낮은 변동성' },
        { key: 'dividend', name: '배당·인컴형', rate: 0.055, desc: '배당·이자 중심' },
        { key: 'balanced', name: '균형 성장형', rate: 0.075, desc: '주식·채권 혼합' },
        { key: 'growth', name: '적극 성장형', rate: 0.10, desc: '주식 위주 · 변동성 큼' }
      ],
      withdrawalRate: 0.04,
      maxYears: 60
    },

    /* ---------- 대출 이자·월 상환액 (13번째 계산기, 2026년 기준) ----------
     *  원리금균등·원금균등·만기일시상환은 은행권 대출 상환 방식의 표준이다.
     *  대출이자율은 시장 상황에 따라 달라 사용자 입력값을 쓰고, 여기에는 상환 구조 상수만 둔다. */
    loan: {
      methods: ['annuity', 'equalPrincipal', 'bullet'],
      maxGraceYears: 3,
      maxYears: 50,
      incomeRatioWarn: 0.30,
      summaryRows: 6
    }
  };

  // 연금계좌 세액공제는 연말정산에서도 같은 한도·공제율을 쓴다 (한 곳에서만 정의)
  R.yearEnd.pension = R.pension;
  // 신용카드 소득공제 자녀 가산 한도(최대 2명분)
  R.yearEnd.creditCard.childAddMax = R.yearEnd.creditCard.childAddLow * 2;

  global.WORKPLACE_RATES_2026 = R;
})(typeof window !== 'undefined' ? window : this);
