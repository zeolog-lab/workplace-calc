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
    }
  };

  // 연금계좌 세액공제는 연말정산에서도 같은 한도·공제율을 쓴다 (한 곳에서만 정의)
  R.yearEnd.pension = R.pension;
  // 신용카드 소득공제 자녀 가산 한도(최대 2명분)
  R.yearEnd.creditCard.childAddMax = R.yearEnd.creditCard.childAddLow * 2;

  global.WORKPLACE_RATES_2026 = R;
})(typeof window !== 'undefined' ? window : this);
