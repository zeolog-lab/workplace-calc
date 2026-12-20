/*
 * 직장인·투자자 실무 계산기 3종 — app.js
 * 2026년 대한민국 기준 (소득세법·근로기준법·2026년 4대보험 요율·근로소득 간이세액표 2026.2.27 개정)
 *
 * 구조
 *   1) RATES_2026  : 2026년 적용 요율·한도 상수
 *   2) 계산 코어   : DOM과 무관한 순수 함수 (window.WorkplaceCalc 로 노출 → 테스트 가능)
 *   3) UI 코드     : 탭 전환, 입력 이벤트, 결과 렌더링 (브라우저에서만 실행)
 */
(function (global) {
  'use strict';

  var TABLE = global.PAYROLL_TABLE_2026 || null;

  /* ============================================================
     1. 2026년 기준값
     ============================================================ */
  var RATES_2026 = {
    year: 2026,

    // 국민연금 — 2025년 연금개혁(국민연금법 개정) 1단계: 2026년 총 9.5% (근로자·사용자 각 4.75%)
    // 이후 2033년 13%까지 매년 0.5%p 인상. 기준소득월액 2026.7.1~2027.6.30: 하한 41만·상한 659만원
    nps: { total: 0.095, employee: 0.0475, cap: 6590000, floor: 410000 },

    // 건강보험 — 2026년 7.19% (근로자 3.595%), 보수월액 하한 280,667원·상한 127,725,731원
    health: { total: 0.0719, employee: 0.03595, floorBase: 280667, capBase: 127725731 },

    // 장기요양보험 — 2026년 보수 대비 0.9448% = 건강보험료의 13.14% (근로자·사용자 각 50%)
    ltc: { rate: 0.009448, toHealth: 0.1314 },

    // 고용보험 — 실업급여 1.8% (근로자 0.9%). 고용안정·직업능력개발분은 사업주 전액 부담
    employment: { total: 0.018, employee: 0.009 },

    // 지방소득세 — 소득세의 10%
    localRate: 0.1,

    // 비과세 식대 — 월 20만원 (소득세법 제12조 제3호 러목)
    mealNonTaxMonthly: 200000,

    // 2026년 최저임금 — 고용노동부 고시 제2025-47호
    minimumWage: { hourly: 10320, monthly: 2156880, monthlyHours: 209 },

    // 연금계좌 세액공제 — 소득세법 제59조의3 (2026년 개정 없음)
    pension: {
      savingsCap: 6000000,
      totalCap: 9000000,
      rateLow: 0.165,          // 지방소득세 포함 (소득세 15% + 지방세 1.5%)
      rateHigh: 0.132,         // 지방소득세 포함 (소득세 12% + 지방세 1.2%)
      salaryThreshold: 55000000, // 근로소득만 있는 경우 총급여 기준
      otherThreshold: 45000000   // 종합소득금액 기준
    },

    // 근로소득 간이세액표(2026.2.27 개정) — 8~20세 자녀 세액공제 월액
    childCreditMonthly: { one: 20830, two: 45830, extraEach: 33330 },

    // 연차·퇴직금
    labor: { monthlyHours: 209, dailyHours: 8, severanceDays: 30, daysPerYear: 365 }
  };

  /* ============================================================
     2. 공통 도우미
     ============================================================ */
  function floorTo(value, unit) {
    // 10원·1000원 단위 절사. 부동소수점 오차(예: 3300000 × 0.009 = 29699.999…)로 10원이 모자라게 깎이지 않도록 아주 작은 보정값을 더한다.
    return Math.floor((value + 1e-6) / unit) * unit;
  }
  function clamp(value, min, max) {
    return Math.min(Math.max(value, min), max);
  }
  function safeNumber(value, fallback) {
    var n = Number(value);
    return isFinite(n) ? n : (fallback || 0);
  }
  function toWon(man) {
    // '만원' 단위 입력 → 원
    return Math.round(safeNumber(man, 0) * 10000);
  }
  function parseDateMs(text) {
    var m = /^(\d{4})-(\d{1,2})-(\d{1,2})$/.exec(String(text || '').trim());
    if (!m) return null;
    var y = Number(m[1]), mo = Number(m[2]), d = Number(m[3]);
    var ms = Date.UTC(y, mo - 1, d);
    var dt = new Date(ms);
    if (dt.getUTCFullYear() !== y || dt.getUTCMonth() !== mo - 1 || dt.getUTCDate() !== d) return null;
    return ms;
  }
  function daysBetweenMs(a, b) {
    return Math.round((b - a) / 86400000);
  }

  /* ============================================================
     3. 계산 코어 (순수 함수)
     ============================================================ */

  /* ---------- 3-1. 연금저축·IRP 세액공제 ---------- */
  function calcPensionCredit(input) {
    var P = RATES_2026.pension;
    var incomeType = input.incomeType === 'other' ? 'other' : 'salary';
    var incomeWon = Math.max(0, safeNumber(input.incomeWon, 0));
    var savingsWon = Math.max(0, safeNumber(input.savingsWon, 0));
    var irpWon = Math.max(0, safeNumber(input.irpWon, 0));

    var threshold = incomeType === 'other' ? P.otherThreshold : P.salaryThreshold;
    var lowBracket = incomeWon <= threshold;
    var rate = lowBracket ? P.rateLow : P.rateHigh;

    // 연금저축은 600만원까지만 인정, 연금저축(600만원 이내) + IRP 합산 900만원까지
    var eligibleSavings = Math.min(savingsWon, P.savingsCap);
    var eligibleTotal = Math.min(eligibleSavings + irpWon, P.totalCap);

    var credit = Math.round(eligibleTotal * rate);            // 소득세 + 지방소득세
    var creditIncome = Math.round(eligibleTotal * (rate - 0.015)); // 소득세분 (15% 또는 12%)
    var creditLocal = credit - creditIncome;                  // 지방소득세분

    var totalPaid = savingsWon + irpWon;
    var excess = Math.max(0, totalPaid - eligibleTotal);      // 한도 초과로 공제되지 않는 납입액
    var room = Math.max(0, P.totalCap - eligibleTotal);       // 한도까지 남은 금액
    var savingsRoom = Math.max(0, Math.min(P.savingsCap - eligibleSavings, room));
    var savingsExcess = Math.max(0, savingsWon - P.savingsCap);

    var maxCredit = Math.round(P.totalCap * rate);

    return {
      incomeType: incomeType,
      threshold: threshold,
      lowBracket: lowBracket,
      rate: rate,
      eligibleSavings: eligibleSavings,
      eligibleTotal: eligibleTotal,
      credit: credit,
      creditIncome: creditIncome,
      creditLocal: creditLocal,
      totalPaid: totalPaid,
      excess: excess,
      savingsExcess: savingsExcess,
      room: room,
      savingsRoom: savingsRoom,
      maxCredit: maxCredit
    };
  }

  /* ---------- 3-2. 4대보험 (근로자 부담분, 월 기준) ---------- */
  function calcInsurance(monthlyTaxableWon) {
    var R = RATES_2026;
    var pay = Math.max(0, Math.round(safeNumber(monthlyTaxableWon, 0)));

    // 국민연금: 기준소득월액(천원 미만 절사, 41만~659만원) × 4.75%, 10원 미만 절사
    var npsBase = clamp(floorTo(pay, 1000), R.nps.floor, R.nps.cap);
    var nps = floorTo(npsBase * R.nps.employee, 10);

    // 건강보험: 보수월액(280,667~127,725,731원) × 3.595%, 10원 미만 절사
    var healthBase = clamp(pay, R.health.floorBase, R.health.capBase);
    var health = floorTo(healthBase * R.health.employee, 10);

    // 장기요양보험: 건강보험료 × 13.14%, 10원 미만 절사
    var ltc = floorTo(health * R.ltc.toHealth, 10);

    // 고용보험(실업급여): 월 급여 × 0.9%, 10원 미만 절사
    var employment = floorTo(pay * R.employment.employee, 10);

    return {
      npsBase: npsBase,
      nps: nps,
      healthBase: healthBase,
      health: health,
      ltc: ltc,
      employment: employment,
      total: nps + health + ltc + employment,
      npsCapped: pay > R.nps.cap,
      npsFloored: pay < R.nps.floor,
      healthCapped: pay > R.health.capBase,
      healthFloored: pay < R.health.floorBase
    };
  }

  /* ---------- 3-3. 근로소득 간이세액표 (소득세법 시행령 별표 2, 2026.2.27 개정) ---------- */
  function tableBaseTax(monthlyWon, family) {
    // family: 1~11, 반환: 8~20세 자녀세액공제 차감 전 월 소득세(원)
    if (!TABLE) return 0;
    var pay = Math.max(0, Math.round(safeNumber(monthlyWon, 0)));
    var fam = clamp(Math.round(safeNumber(family, 1)), 1, 11);
    var col = fam - 1;

    if (pay < 770000) return 0;             // 770천원 미만: 세액 없음

    if (pay < 10000000) {                   // 770천원 ~ 10,000천원 미만: 표에서 직접 조회
      var k = pay / 1000;
      var starts = TABLE.starts;
      var lo = 0, hi = starts.length - 1, idx = -1;
      while (lo <= hi) {
        var mid = (lo + hi) >> 1;
        if (starts[mid] <= k) { idx = mid; lo = mid + 1; } else { hi = mid - 1; }
      }
      if (idx < 0) return 0;
      var end = (idx + 1 < starts.length) ? starts[idx + 1] : TABLE.lastEnd;
      if (k >= end) return 0;
      return TABLE.values[idx * 11 + col] || 0;
    }

    if (pay === 10000000) return TABLE.top10[col] || 0;

    // 10,000천원 초과 구간: 별표 2 비고의 산식
    var base = TABLE.top10[col] || 0;
    var tax;
    if (pay <= 14000000) {
      tax = base + ((pay - 10000000) * 0.98) * 0.35 + 25000;
    } else if (pay <= 28000000) {
      tax = base + 1397000 + ((pay - 14000000) * 0.98) * 0.38;
    } else if (pay <= 30000000) {
      tax = base + 6610600 + ((pay - 28000000) * 0.98) * 0.40;
    } else if (pay <= 45000000) {
      tax = base + 7394600 + (pay - 30000000) * 0.40;
    } else if (pay <= 87000000) {
      tax = base + 13394600 + (pay - 45000000) * 0.42;
    } else {
      tax = base + 31034600 + (pay - 87000000) * 0.45;
    }
    return floorTo(Math.max(0, tax), 10);
  }

  function calcWithholding(monthlyTaxableWon, family, children8120) {
    var pay = Math.max(0, Math.round(safeNumber(monthlyTaxableWon, 0)));
    var fam = clamp(Math.round(safeNumber(family, 1)), 1, 11);
    var kids = Math.max(0, Math.round(safeNumber(children8120, 0)));
    var C = RATES_2026.childCreditMonthly;

    var baseTax = tableBaseTax(pay, fam);

    var childCredit = 0;
    if (kids === 1) childCredit = C.one;
    else if (kids === 2) childCredit = C.two;
    else if (kids >= 3) childCredit = C.two + (kids - 2) * C.extraEach;

    var appliedChildCredit = Math.min(childCredit, baseTax);
    var incomeTax = Math.max(0, baseTax - childCredit);       // 음수면 0원
    var localTax = floorTo(incomeTax * RATES_2026.localRate, 10); // 10원 미만 절사

    return {
      baseTax: baseTax,
      childCredit: appliedChildCredit,
      incomeTax: incomeTax,
      localTax: localTax,
      total: incomeTax + localTax
    };
  }

  /* ---------- 3-4. 연봉 실수령액 ---------- */
  function calcSalary(input) {
    var mode = input.mode === 'monthly' ? 'monthly' : 'annual';
    var amountWon = Math.max(0, safeNumber(input.amountWon, 0));
    var mealWon = Math.max(0, safeNumber(input.mealWon, 0));
    var family = clamp(Math.round(safeNumber(input.family, 1)), 1, 11);
    var children = Math.max(0, Math.round(safeNumber(input.children, 0)));

    var monthlyGross = mode === 'monthly' ? Math.round(amountWon) : Math.round(amountWon / 12);

    if (monthlyGross <= 0) {
      // 급여가 없으면 보험료·세금도 없음
      var zeroIns = { npsBase: 0, nps: 0, healthBase: 0, health: 0, ltc: 0, employment: 0, total: 0, npsCapped: false, npsFloored: false, healthCapped: false, healthFloored: false };
      var zeroTax = { baseTax: 0, childCredit: 0, incomeTax: 0, localTax: 0, total: 0 };
      return {
        mode: mode, monthlyGross: 0, monthlyMealNonTax: 0, monthlyMealExcess: 0, monthlyTaxable: 0,
        annualGross: 0, annualTaxable: 0, ins: zeroIns, tax: zeroTax, deductionsTotal: 0,
        netMonthly: 0, netAnnual: 0, annualDeductions: 0, takeHomeRatio: 0
      };
    }

    var mealNonTax = Math.min(mealWon, RATES_2026.mealNonTaxMonthly, monthlyGross);
    var monthlyTaxable = Math.max(0, monthlyGross - mealNonTax);

    var ins = calcInsurance(monthlyTaxable);
    var tax = calcWithholding(monthlyTaxable, family, children);

    var deductions = ins.total + tax.total;
    var netMonthly = monthlyGross - deductions;

    return {
      mode: mode,
      monthlyGross: monthlyGross,
      monthlyMealNonTax: mealNonTax,
      monthlyMealExcess: Math.max(0, mealWon - mealNonTax),
      monthlyTaxable: monthlyTaxable,
      annualGross: monthlyGross * 12,
      annualTaxable: monthlyTaxable * 12,
      ins: ins,
      tax: tax,
      deductionsTotal: deductions,
      netMonthly: netMonthly,
      netAnnual: netMonthly * 12,
      annualDeductions: deductions * 12,
      takeHomeRatio: monthlyGross > 0 ? netMonthly / monthlyGross : 0
    };
  }

  /* ---------- 3-5. 연차 미사용수당 ---------- */
  function calcAnnualLeave(input) {
    var L = RATES_2026.labor;
    var monthlyOrdinary = Math.max(0, safeNumber(input.monthlyOrdinaryWon, 0));
    var monthlyHours = safeNumber(input.monthlyHours, L.monthlyHours);
    if (monthlyHours <= 0) monthlyHours = L.monthlyHours;
    var dailyHours = safeNumber(input.dailyHours, L.dailyHours);
    if (dailyHours <= 0) dailyHours = L.dailyHours;

    var totalDays = Math.max(0, safeNumber(input.totalDays, 0));
    var usedDays = Math.max(0, safeNumber(input.usedDays, 0));
    var unusedDays = Math.max(0, totalDays - usedDays);

    var hourly = Math.floor(monthlyOrdinary / monthlyHours);   // 통상시급 (원 단위 절사)
    var dailyOrdinary = Math.floor(hourly * dailyHours);       // 1일 통상임금
    var pay = Math.round(dailyOrdinary * unusedDays);

    return {
      monthlyOrdinary: monthlyOrdinary,
      monthlyHours: monthlyHours,
      dailyHours: dailyHours,
      totalDays: totalDays,
      usedDays: usedDays,
      unusedDays: unusedDays,
      hourly: hourly,
      dailyOrdinary: dailyOrdinary,
      pay: pay,
      belowMinimumWage: hourly > 0 && hourly < RATES_2026.minimumWage.hourly
    };
  }

  /* ---------- 3-6. 퇴직금 ---------- */
  function calcSeverance(input) {
    var L = RATES_2026.labor;
    var startMs = input.startMs;
    var endMs = input.endMs;
    var validDates = (typeof startMs === 'number' && typeof endMs === 'number' && endMs >= startMs);
    var days = validDates ? daysBetweenMs(startMs, endMs) + 1 : 0; // 양일 포함 재직일수

    var pay3m = Math.max(0, safeNumber(input.threeMonthPayWon, 0));
    var days3m = Math.round(safeNumber(input.threeMonthDays, 92));
    if (days3m <= 0) days3m = 92;
    var annualBonus = Math.max(0, safeNumber(input.annualBonusWon, 0));
    var annualLeavePay = Math.max(0, safeNumber(input.annualLeavePayWon, 0));

    // 상여금·연차수당은 최근 1년 지급액의 3/12만 평균임금에 산입 (근로기준법 시행령 제2조)
    var bonusAdded = annualBonus * 3 / 12;
    var leaveAdded = annualLeavePay * 3 / 12;
    var threeMonthTotal = pay3m + bonusAdded + leaveAdded;

    var dailyAvg = days3m > 0 ? threeMonthTotal / days3m : 0;

    // 월 통상임금이 입력된 경우 1일 통상임금(월 통상임금 ÷ 209시간 × 8시간, 시간급 원 미만 절사)과 비교
    var ordinaryWon = (input.monthlyOrdinaryWon === null || input.monthlyOrdinaryWon === undefined || input.monthlyOrdinaryWon === '')
      ? null : Math.max(0, safeNumber(input.monthlyOrdinaryWon, 0));
    var dailyOrdinary = null;
    if (ordinaryWon !== null && ordinaryWon > 0) {
      var hourly = Math.floor(ordinaryWon / L.monthlyHours);
      dailyOrdinary = Math.floor(hourly * L.dailyHours);
    }

    var applied = dailyAvg;
    var appliedBy = 'average';
    if (dailyOrdinary !== null && dailyOrdinary > dailyAvg) {
      applied = dailyOrdinary;
      appliedBy = 'ordinary';
    }

    var pay = validDates ? Math.floor(applied * L.severanceDays * days / L.daysPerYear) : 0;

    return {
      validDates: validDates,
      days: days,
      years: days / L.daysPerYear,
      pay3m: pay3m,
      days3m: days3m,
      bonusAdded: bonusAdded,
      leaveAdded: leaveAdded,
      threeMonthTotal: threeMonthTotal,
      dailyAvg: dailyAvg,
      dailyOrdinary: dailyOrdinary,
      applied: applied,
      appliedBy: appliedBy,
      pay: pay,
      eligibleOneYear: days >= 365,
      days3mSuspicious: days3m < 89 || days3m > 92
    };
  }

  /* ---------- 3-7. 시각화 데이터 (순수 함수) ---------- */
  function buildSalaryDonut(salaryResult) {
    var gross = Math.max(0, safeNumber(salaryResult && salaryResult.monthlyGross, 0));
    var net = Math.max(0, safeNumber(salaryResult && salaryResult.netMonthly, 0));
    var ins = Math.max(0, safeNumber(salaryResult && salaryResult.ins && salaryResult.ins.total, 0));
    var tax = Math.max(0, safeNumber(salaryResult && salaryResult.tax && salaryResult.tax.total, 0));
    function ratio(v) { return gross > 0 ? Math.max(0, Math.min(1, v / gross)) : 0; }
    return {
      gross: gross,
      takeHomeRatio: gross > 0 ? Math.max(0, Math.min(1, net / gross)) : 0,
      segments: [
        { key: 'net', label: '실수령', value: net, ratio: ratio(net) },
        { key: 'ins', label: '4대보험', value: ins, ratio: ratio(ins) },
        { key: 'tax', label: '세금', value: tax, ratio: ratio(tax) }
      ]
    };
  }

  function buildPensionGauge(pensionResult) {
    var cap = RATES_2026.pension.totalCap; // 900만원
    var contrib = Math.max(0, safeNumber(pensionResult && pensionResult.eligibleTotal, 0));
    var credit = Math.max(0, safeNumber(pensionResult && pensionResult.credit, 0));
    return {
      scale: cap,
      contrib: contrib,
      credit: credit,
      contribRatio: cap > 0 ? Math.min(contrib / cap, 1) : 0,
      creditRatio: cap > 0 ? Math.min(credit / cap, 1) : 0,
      refundRate: contrib > 0 ? credit / contrib : 0
    };
  }

  function buildLeaveViz(leaveResult) {
    var total = Math.max(0, safeNumber(leaveResult && leaveResult.totalDays, 0));
    var rawUsed = Math.max(0, safeNumber(leaveResult && leaveResult.usedDays, 0));
    var used = total > 0 ? Math.min(total, rawUsed) : rawUsed;
    var unused = Math.max(0, safeNumber(leaveResult && leaveResult.unusedDays, 0));
    var denom = total > 0 ? total : (used + unused);
    return {
      totalDays: total,
      usedDays: used,
      unusedDays: unused,
      usedRatio: denom > 0 ? Math.min(1, used / denom) : 0,
      unusedRatio: denom > 0 ? Math.min(1, unused / denom) : 0,
      unusedShare: total > 0 ? Math.min(1, unused / total) : 0
    };
  }

  function buildSeveranceViz(sevResult) {
    var r = sevResult || {};
    var pay3m = Math.max(0, safeNumber(r.pay3m, 0));
    var bonus = Math.max(0, safeNumber(r.bonusAdded, 0));
    var leave = Math.max(0, safeNumber(r.leaveAdded, 0));
    var total = Math.max(0, safeNumber(r.threeMonthTotal, 0));
    function ratio(v) { return total > 0 ? Math.max(0, Math.min(1, v / total)) : 0; }
    var years = Math.max(0, safeNumber(r.years, 0));
    var serviceScale = Math.max(10, Math.ceil(years / 5) * 5);
    var dailyAvg = Math.max(0, safeNumber(r.dailyAvg, 0));
    var dailyOrdinary = (r.dailyOrdinary === null || r.dailyOrdinary === undefined)
      ? null : Math.max(0, safeNumber(r.dailyOrdinary, 0));
    var wageScale = Math.max(dailyAvg, dailyOrdinary || 0, 1);
    return {
      years: years,
      serviceScale: serviceScale,
      serviceRatio: serviceScale > 0 ? Math.min(1, years / serviceScale) : 0,
      total: total,
      composition: [
        { key: 'pay', label: '급여', value: pay3m, ratio: ratio(pay3m) },
        { key: 'bonus', label: '상여금 가산', value: bonus, ratio: ratio(bonus) },
        { key: 'leave', label: '연차수당 가산', value: leave, ratio: ratio(leave) }
      ],
      dailyAvg: dailyAvg,
      dailyOrdinary: dailyOrdinary,
      avgRatio: wageScale > 0 ? dailyAvg / wageScale : 0,
      ordinaryRatio: dailyOrdinary !== null && wageScale > 0 ? dailyOrdinary / wageScale : 0,
      appliedBy: r.appliedBy === 'ordinary' ? 'ordinary' : 'average'
    };
  }

  var Core = {
    RATES_2026: RATES_2026,
    floorTo: floorTo,
    toWon: toWon,
    parseDateMs: parseDateMs,
    calcPensionCredit: calcPensionCredit,
    calcInsurance: calcInsurance,
    tableBaseTax: tableBaseTax,
    calcWithholding: calcWithholding,
    calcSalary: calcSalary,
    calcAnnualLeave: calcAnnualLeave,
    calcSeverance: calcSeverance,
    buildSalaryDonut: buildSalaryDonut,
    buildPensionGauge: buildPensionGauge,
    buildLeaveViz: buildLeaveViz,
    buildSeveranceViz: buildSeveranceViz
  };
  global.WorkplaceCalc = Core;

  /* UI가 없는 환경(테스트)에서는 계산 코어만 노출하고 종료 */
  if (typeof document === 'undefined') return;

  /* ============================================================
     4. UI
     ============================================================ */
  function $(id) { return document.getElementById(id); }
  function setText(id, text) { var el = $(id); if (el) el.textContent = text; }
  function formatInt(n) {
    var neg = n < 0;
    var s = String(Math.round(Math.abs(n))).replace(/\B(?=(\d{3})+(?!\d))/g, ',');
    return (neg ? '-' : '') + s;
  }
  function won(n) { return formatInt(n) + '원'; }
  function manLabel(wonValue) {
    var m = Math.round(wonValue / 10000 * 10) / 10;
    return (Math.abs(m % 1) < 1e-9 ? String(m) : m.toFixed(1)) + '만원';
  }
  function pct(ratio, digits) { return (ratio * 100).toFixed(digits === undefined ? 1 : digits) + '%'; }
  function formatDec(n) {
    var r = Math.round(n * 10) / 10;
    return (Math.abs(r % 1) < 1e-9 ? String(Math.round(r)) : r.toFixed(1));
  }
  function esc(s) {
    return String(s).replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;');
  }
  function kvHtml(rows) {
    return rows.map(function (r) {
      return '<div class="kv' + (r.cls ? ' ' + r.cls : '') + '">' +
        '<dt>' + r.k + (r.sub ? '<small>' + r.sub + '</small>' : '') + '</dt>' +
        '<dd>' + r.v + '</dd></div>';
    }).join('');
  }
  function readNum(id, fallback) {
    var el = $(id);
    if (!el) return fallback || 0;
    var raw = String(el.value == null ? '' : el.value).replace(/,/g, '').trim();
    if (raw === '') return (fallback === undefined ? 0 : fallback);
    var n = Number(raw);
    return isFinite(n) ? n : (fallback || 0);
  }
  function readOptionalNum(id) {
    var el = $(id);
    if (!el) return null;
    var raw = String(el.value == null ? '' : el.value).replace(/,/g, '').trim();
    if (raw === '') return null;
    var n = Number(raw);
    return isFinite(n) ? n : null;
  }

  /* ---------- 4-0. 차트 렌더 함수 ---------- */
  var DONUT_R = 72;
  function renderSalaryDonut(res) {
    var data = buildSalaryDonut(res);
    var C = 2 * Math.PI * DONUT_R;
    var byKey = {};
    data.segments.forEach(function (s) { byKey[s.key] = s; });
    var offset = 0;
    ['net', 'ins', 'tax'].forEach(function (key) {
      var seg = byKey[key];
      var len = Math.max(0, Math.min(1, seg.ratio)) * C;
      var arc = $('sal-arc-' + key);
      if (arc && arc.style) {
        arc.style.strokeDasharray = len.toFixed(2) + ' ' + Math.max(0, C - len).toFixed(2);
        arc.style.strokeDashoffset = (-offset).toFixed(2);
      }
      offset += len;
    });
    setText('sal-donut-pct', res.monthlyGross > 0 ? pct(data.takeHomeRatio, 1) : '0%');
    $('sal-donut-legend').innerHTML = data.segments.map(function (s) {
      return '<li><i class="dot dot-' + s.key + '"></i>' +
        '<span class="dl-name">' + s.label + '</span>' +
        '<b>' + won(s.value) + '</b>' +
        '<em>' + pct(s.ratio, 1) + '</em></li>';
    }).join('');
  }

  function renderPensionGauge(res) {
    var g = buildPensionGauge(res);
    var contribBar = $('pen-gauge-contrib-bar');
    if (contribBar) contribBar.style.width = (g.contribRatio * 100).toFixed(1) + '%';
    var creditBar = $('pen-gauge-credit-bar');
    if (creditBar) creditBar.style.width = (g.creditRatio * 100).toFixed(1) + '%';
    setText('pen-gauge-contrib-val', manLabel(g.contrib));
    setText('pen-gauge-credit-val', won(g.credit));
    setText('pen-gauge-rate', '환급률 ' + (res.lowBracket ? '16.5%' : '13.2%'));
    var gaugeEl = $('pen-gauge');
    if (gaugeEl) gaugeEl.classList.toggle('is-full', g.contribRatio >= 1);
  }

  function renderLeaveViz(res) {
    var v = buildLeaveViz(res);
    setText('lv-viz-badge', v.totalDays > 0 ? '미사용 ' + pct(v.unusedShare, 1) : '연차 없음');
    setText('lv-viz-total', '발생 ' + formatDec(res.totalDays) + '일');
    setText('lv-viz-used', '사용 ' + formatDec(v.usedDays) + '일');
    setText('lv-viz-unused', '미사용 ' + formatDec(v.unusedDays) + '일');
    var usedSeg = $('lv-seg-used');
    if (usedSeg) usedSeg.style.width = (v.usedRatio * 100).toFixed(1) + '%';
    var unusedSeg = $('lv-seg-unused');
    if (unusedSeg) unusedSeg.style.width = (v.unusedRatio * 100).toFixed(1) + '%';
    setText('lv-leg-used', formatDec(v.usedDays) + '일 (' + pct(v.usedRatio, 0) + ')');
    setText('lv-leg-unused', formatDec(v.unusedDays) + '일 (' + pct(v.unusedRatio, 0) + ')');
    setText('lv-viz-note', '1일 통상임금 ' + won(res.dailyOrdinary) + ' × 미사용 ' + formatDec(res.unusedDays) + '일 = ' + won(res.pay));
    var stackEl = $('lv-viz-stack');
    if (stackEl) stackEl.setAttribute('aria-label', '발생 연차 ' + formatDec(res.totalDays) + '일 중 사용 ' + formatDec(v.usedDays) + '일, 미사용 ' + formatDec(v.unusedDays) + '일');
  }

  function renderSeveranceViz(res) {
    var v = buildSeveranceViz(res);
    setText('sv-service-badge', '약 ' + res.years.toFixed(1) + '년');
    setText('sv-service-label', formatInt(res.days) + '일 · 약 ' + res.years.toFixed(1) + '년');
    var svcBar = $('sv-service-bar');
    if (svcBar) svcBar.style.width = (v.serviceRatio * 100).toFixed(1) + '%';
    var ticksHtml = '';
    var steps = Math.max(2, Math.round(v.serviceScale / 5));
    for (var i = 0; i <= steps; i++) {
      var yr = v.serviceScale * i / steps;
      ticksHtml += '<span>' + formatDec(yr) + (i === steps ? '년' : '') + '</span>';
    }
    $('sv-service-ticks').innerHTML = ticksHtml;

    setText('sv-wage-total-label', won(res.threeMonthTotal));
    var comp = {};
    v.composition.forEach(function (c) { comp[c.key] = c; });
    [['pay', 'sv-seg-pay', 'sv-comp-pay'], ['bonus', 'sv-seg-bonus', 'sv-comp-bonus'], ['leave', 'sv-seg-leave', 'sv-comp-leave']].forEach(function (t) {
      var segEl = $(t[1]);
      if (segEl) segEl.style.width = (comp[t[0]].ratio * 100).toFixed(1) + '%';
      setText(t[2], won(comp[t[0]].value));
    });
    var stackEl = $('sv-wage-stack');
    if (stackEl) stackEl.setAttribute('aria-label', '3개월 임금총액 ' + won(res.threeMonthTotal) + ' 중 급여 ' + won(res.pay3m) + ', 상여금 가산 ' + won(res.bonusAdded) + ', 연차수당 가산 ' + won(res.leaveAdded));

    var avgBar = $('sv-avg-bar');
    if (avgBar) avgBar.style.width = (v.avgRatio * 100).toFixed(1) + '%';
    setText('sv-avg-val', won(Math.round(v.dailyAvg)));
    var ordBar = $('sv-ord-bar');
    if (ordBar) ordBar.style.width = (v.dailyOrdinary !== null ? v.ordinaryRatio * 100 : 0).toFixed(1) + '%';
    setText('sv-ord-val', v.dailyOrdinary !== null ? won(v.dailyOrdinary) : '미입력');
    setText('sv-wage-applied-label', res.appliedBy === 'ordinary' ? '통상임금 적용' : '평균임금 적용');
    var vizEl = $('sv-viz');
    if (vizEl) vizEl.classList.toggle('is-ordinary', res.appliedBy === 'ordinary');
  }

  /* ---------- 4-1. 연금 세액공제 렌더 ---------- */
  function updatePension() {
    var type = $('pen-type').value;
    var incomeMan = readNum('pen-income', 0);
    var savingsMan = readNum('pen-savings', 0);
    var irpMan = readNum('pen-irp', 0);

    var res = calcPensionCredit({
      incomeType: type,
      incomeWon: toWon(incomeMan),
      savingsWon: toWon(savingsMan),
      irpWon: toWon(irpMan)
    });

    setText('pen-income-label', type === 'other' ? '연간 종합소득금액' : '연간 총급여');
    setText('pen-income-hint', type === 'other'
      ? '이자·배당·사업소득 등 근로소득 외 소득을 합산한 종합소득금액(4,500만원 기준)입니다.'
      : '비과세 소득을 뺀 총급여액(5,500만원 기준)입니다. 식대 등 비과세는 빠진 금액입니다.');

    setText('pen-credit', won(res.credit));
    if (res.eligibleTotal > 0) {
      setText('pen-credit-sub', '납입 공제대상 ' + manLabel(res.eligibleTotal) + ' 기준 · 소득세 ' + won(res.creditIncome) + ' + 지방소득세 ' + won(res.creditLocal) + ' 감소 (추정)');
    } else {
      setText('pen-credit-sub', '납입액을 입력하면 예상 세액공제액이 계산됩니다.');
    }

    var rateLabel = res.lowBracket ? '16.5%' : '13.2%';
    var rateSub = res.lowBracket
      ? (res.incomeType === 'other' ? '종합소득금액 4,500만원 이하' : '총급여 5,500만원 이하') + ' · 소득세 15% + 지방소득세 1.5%'
      : (res.incomeType === 'other' ? '종합소득금액 4,500만원 초과' : '총급여 5,500만원 초과') + ' · 소득세 12% + 지방소득세 1.2%';

    var rows = [
      { k: '공제대상 납입액', sub: '연금저축 최대 600만원 + IRP 합산 900만원', v: won(res.eligibleTotal), cls: 'is-em' },
      { k: '적용 공제율', sub: rateSub, v: rateLabel },
      { k: '소득세 감소', v: '−' + won(res.creditIncome), cls: 'is-minus' },
      { k: '지방소득세 감소', v: '−' + won(res.creditLocal), cls: 'is-minus' },
      { k: '한도까지 더 넣을 수 있는 금액', sub: '합산 한도 900만원 기준', v: res.room > 0 ? won(res.room) : '한도 충족' },
      { k: '한도 초과 납입액', sub: '세액공제 제외', v: res.excess > 0 ? won(res.excess) : '없음' },
      { k: '이 구간 최대 세액공제액', sub: '900만원 × ' + rateLabel, v: won(res.maxCredit), cls: 'is-total' }
    ];
    $('pen-breakdown').innerHTML = kvHtml(rows);

    var msg = '';
    if (res.eligibleTotal <= 0 && res.totalPaid <= 0) {
      msg = '연금저축 또는 IRP 납입액을 입력하면 <strong>한도까지 남은 금액</strong>과 <strong>예상 세액공제액</strong>을 보여 드립니다.';
    } else if (res.room > 0) {
      if (res.savingsRoom > 0) {
        msg = '한도까지 <strong>' + won(res.room) + '</strong> 남았습니다. 연금저축에 <strong>' + won(res.savingsRoom) + '</strong>까지, 또는 IRP에 <strong>' + won(res.room) + '</strong>까지 더 납입하면 900만원 한도를 채워 세액공제를 <strong>' + won(res.maxCredit) + '</strong>까지 받을 수 있습니다.';
      } else {
        msg = '연금저축 600만원 한도는 모두 채웠습니다. IRP에 <strong>' + won(res.room) + '</strong>을 더 납입하면 900만원 한도를 채워 세액공제를 <strong>' + won(res.maxCredit) + '</strong>까지 받을 수 있습니다.';
      }
      if (res.excess > 0) {
        msg += '<br>한도를 넘은 납입액 <strong>' + won(res.excess) + '</strong>은 올해 세액공제되지 않습니다.';
      }
    } else {
      msg = '합산 한도 900만원을 모두 채웠습니다. 이 소득 구간의 최대 세액공제액 <strong>' + won(res.maxCredit) + '</strong>을 받고 있습니다.';
      if (res.excess > 0) {
        msg += '<br>한도를 넘은 납입액 <strong>' + won(res.excess) + '</strong>은 올해 세액공제되지 않습니다. 납입연도 전환을 신청하면 이후 연도 공제에 활용할 수 있습니다.';
      }
    }
    $('pen-room-msg').innerHTML = msg;

    // 900만원 한도 기준 납입액 · 세액공제 비교 게이지
    renderPensionGauge(res);

    syncPresetChips('pen-income');
    syncPresetChips('pen-savings');
    syncPresetChips('pen-irp');
  }

  /* ---------- 4-2. 연봉 실수령액 렌더 ---------- */
  function updateSalary() {
    var mode = $('sal-mode').value;
    var amountMan = readNum('sal-amount', 0);
    var mealMan = readNum('sal-meal', 0);
    var family = parseInt($('sal-family').value, 10) || 1;
    var children = parseInt($('sal-children').value, 10) || 0;

    var res = calcSalary({
      mode: mode,
      amountWon: toWon(amountMan),
      mealWon: toWon(mealMan),
      family: family,
      children: children
    });

    setText('sal-amount-label', mode === 'monthly' ? '세전 월급' : '세전 연봉');
    setText('sal-amount-hint', mode === 'monthly'
      ? '매월 지급받는 세전 급여 총액(수당·상여 포함)을 입력하세요.'
      : '식대(비과세)를 포함한 계약 연봉을 입력하세요. 별도로 지급된다면 합산해서 입력합니다.');

    setText('sal-net', won(res.netMonthly));
    setText('sal-net-sub', '연간 실수령액 ' + won(res.netAnnual) + ' · 월 급여 총액 ' + won(res.monthlyGross));

    // SVG 도넛 차트 (실수령 · 4대보험 · 세금)
    renderSalaryDonut(res);

    $('sal-snapshot').innerHTML =
      '<span>월 급여 총액 <b>' + won(res.monthlyGross) + '</b></span>' +
      '<span>비과세 식대 <b>' + won(res.monthlyMealNonTax) + '</b></span>' +
      '<span>과세 급여 <b>' + won(res.monthlyTaxable) + '</b></span>' +
      '<span>월 공제 합계 <b>' + won(res.deductionsTotal) + '</b></span>' +
      '<span>실수령률 <b>' + pct(res.takeHomeRatio) + '</b></span>';

    function npsSub() {
      if (res.ins.npsCapped) return '기준소득월액 상한 659만원 적용';
      if (res.ins.npsFloored) return '기준소득월액 하한 41만원 적용';
      return '기준소득월액 ' + won(res.ins.npsBase) + ' × 4.75%';
    }

    var rows = [
      { k: '국민연금', sub: npsSub(), v: '−' + won(res.ins.nps), cls: 'is-minus' },
      { k: '건강보험', sub: '보수월액 ' + won(res.ins.healthBase > res.monthlyTaxable ? res.ins.healthBase : res.monthlyTaxable) + ' × 3.595%', v: '−' + won(res.ins.health), cls: 'is-minus' },
      { k: '장기요양보험', sub: '건강보험료의 13.14%', v: '−' + won(res.ins.ltc), cls: 'is-minus' },
      { k: '고용보험', sub: '실업급여분 0.9%', v: '−' + won(res.ins.employment), cls: 'is-minus' },
      {
        k: '소득세',
        sub: res.tax.childCredit > 0
          ? '간이세액표 ' + won(res.tax.baseTax) + ' − 8~20세 자녀세액공제 ' + won(res.tax.childCredit)
          : '2026년 근로소득 간이세액표',
        v: '−' + won(res.tax.incomeTax),
        cls: 'is-minus'
      },
      { k: '지방소득세', sub: '소득세의 10%', v: '−' + won(res.tax.localTax), cls: 'is-minus' },
      { k: '월 공제 합계', sub: '4대보험 ' + won(res.ins.total) + ' + 세금 ' + won(res.tax.total), v: '−' + won(res.deductionsTotal), cls: 'is-total' },
      { k: '연간 공제 합계', sub: '12개월 환산', v: '−' + won(res.annualDeductions) }
    ];
    $('sal-breakdown').innerHTML = kvHtml(rows);

    var warnings = [];
    if (res.monthlyGross > 0 && res.monthlyTaxable < 770000) {
      warnings.push('과세 급여가 770,000원 미만이어서 간이세액표상 소득세는 0원으로 계산됩니다.');
    }
    if (res.monthlyMealExcess > 0) {
      warnings.push('비과세 식대는 월 20만원까지만 비과세입니다. 초과분 ' + won(res.monthlyMealExcess) + '은 과세 급여에 포함해 계산했습니다.');
    }
    if (children > 0 && family < children + 1) {
      warnings.push('8~20세 자녀 수(' + children + '명)가 공제대상 가족 수(' + family + '명, 본인 포함)와 맞지 않습니다. 자녀세액공제는 그대로 적용했지만 가족 수를 확인해 보세요.');
    }
    if (res.ins.npsCapped) {
      warnings.push('국민연금은 기준소득월액 상한(659만원)까지만 부과되어, 실제 부담률이 4.75%보다 낮게 나타납니다.');
    }
    var warnEl = $('sal-warning');
    if (warnings.length) {
      warnEl.hidden = false;
      warnEl.innerHTML = warnings.map(function (w) { return '• ' + w; }).join('<br>');
    } else {
      warnEl.hidden = true;
      warnEl.innerHTML = '';
    }

    syncPresetChips('sal-amount');
  }

  /* ---------- 4-3. 연차수당 렌더 ---------- */
  function updateLeave() {
    var res = calcAnnualLeave({
      monthlyOrdinaryWon: toWon(readNum('lv-wage', 0)),
      monthlyHours: readNum('lv-month-hours', 209),
      dailyHours: readNum('lv-day-hours', 8),
      totalDays: readNum('lv-total-days', 0),
      usedDays: readNum('lv-used-days', 0)
    });

    setText('lv-pay', won(res.pay));
    setText('lv-pay-sub', '미사용 ' + formatDec(res.unusedDays) + '일 × 1일 통상임금 ' + won(res.dailyOrdinary));
    renderLeaveViz(res);

    var rows = [
      { k: '월 통상임금', sub: '기본급 + 매월 고정 수당', v: won(res.monthlyOrdinary) },
      { k: '통상시급', sub: '월 통상임금 ÷ ' + res.monthlyHours + '시간', v: won(res.hourly) },
      { k: '1일 통상임금', sub: '통상시급 × ' + res.dailyHours + '시간', v: won(res.dailyOrdinary) },
      { k: '발생 연차', v: formatDec(res.totalDays) + '일' },
      { k: '사용 연차', v: formatDec(res.usedDays) + '일' },
      { k: '미사용 연차', v: formatDec(res.unusedDays) + '일', cls: 'is-em' },
      { k: '연차수당 (세전)', sub: '미사용 연차 × 1일 통상임금', v: won(res.pay), cls: 'is-total' }
    ];
    $('lv-breakdown').innerHTML = kvHtml(rows);

    var warns = [];
    if (res.belowMinimumWage) {
      warns.push('통상시급(' + won(res.hourly) + ')이 2026년 최저임금 시간급 10,320원보다 낮습니다. 최저임금 적용 여부를 확인해 보세요.');
    }
    if (res.usedDays > res.totalDays) {
      warns.push('사용 연차일수가 발생 연차일수보다 많아 미사용 연차를 0일로 계산했습니다.');
    }
    var warnEl = $('lv-warning');
    if (warns.length) {
      warnEl.hidden = false;
      warnEl.innerHTML = warns.map(function (w) { return '• ' + w; }).join('<br>');
    } else {
      warnEl.hidden = true;
      warnEl.innerHTML = '';
    }

    $('lv-note').innerHTML = '연차수당은 <strong>근로소득</strong>으로 소득세·4대보험 산정에 포함됩니다. 위 금액은 세전 기준이며, 회사가 연차사용촉진제도를 적법하게 시행했다면 미사용 연차수당 지급 의무가 없을 수 있습니다.';
  }

  /* ---------- 4-4. 퇴직금 렌더 ---------- */
  function updateSeverance() {
    var startMs = parseDateMs($('sv-start').value);
    var endMs = parseDateMs($('sv-end').value);
    var ordinaryMan = readOptionalNum('sv-ordinary');

    var res = calcSeverance({
      startMs: startMs,
      endMs: endMs,
      threeMonthPayWon: toWon(readNum('sv-3m', 0)),
      threeMonthDays: readNum('sv-3m-days', 92),
      annualBonusWon: toWon(readNum('sv-bonus', 0)),
      annualLeavePayWon: toWon(readNum('sv-leavepay', 0)),
      monthlyOrdinaryWon: ordinaryMan === null ? null : toWon(ordinaryMan)
    });

    if (!res.validDates) {
      setText('sv-pay', '—');
      setText('sv-pay-sub', '입사일과 퇴사일을 올바르게 입력해 주세요. (퇴사일은 입사일 이후)');
      $('sv-breakdown').innerHTML = '';
      $('sv-viz').hidden = true;
      var wEl0 = $('sv-warning');
      wEl0.hidden = false;
      wEl0.className = 'callout is-danger';
      wEl0.innerHTML = '• 날짜를 확인해 주세요. 재직일수를 계산할 수 없습니다.';
      $('sv-tax-note').innerHTML = '';
      return;
    }

    setText('sv-pay', won(res.pay));
    setText('sv-pay-sub', '재직 ' + formatInt(res.days) + '일(약 ' + res.years.toFixed(1) + '년) · 1일 ' +
      (res.appliedBy === 'ordinary' ? '통상임금' : '평균임금') + ' ' + won(Math.round(res.applied)) + ' 기준');
    $('sv-viz').hidden = false;
    renderSeveranceViz(res);

    var rows = [
      { k: '재직일수', sub: '입사일 ~ 마지막 근무일 (양일 포함)', v: formatInt(res.days) + '일 (' + res.years.toFixed(2) + '년)' },
      { k: '최근 3개월 급여', sub: '기본급·수당 합계 (세전)', v: won(res.pay3m) },
      { k: '상여금 가산', sub: '최근 1년 상여금 × 3/12', v: '+' + won(res.bonusAdded) },
      { k: '연차수당 가산', sub: '최근 1년 지급 연차수당 × 3/12', v: '+' + won(res.leaveAdded) },
      { k: '3개월 임금총액', v: won(res.threeMonthTotal) },
      { k: '3개월 총 일수', v: formatInt(res.days3m) + '일' },
      { k: '1일 평균임금', sub: '3개월 임금총액 ÷ 3개월 총 일수', v: won(Math.round(res.dailyAvg)) }
    ];
    if (res.dailyOrdinary !== null) {
      rows.push({ k: '1일 통상임금', sub: '월 통상임금 ÷ 209시간 × 8시간', v: won(res.dailyOrdinary) });
    }
    rows.push({ k: '적용 1일 임금', sub: res.appliedBy === 'ordinary' ? '통상임금이 평균임금보다 커서 통상임금 적용' : '평균임금과 통상임금 중 큰 금액', v: won(Math.round(res.applied)) });
    rows.push({ k: '퇴직금 (세전)', sub: '적용 임금 × 30일 × 재직일수 ÷ 365', v: won(res.pay), cls: 'is-total' });
    $('sv-breakdown').innerHTML = kvHtml(rows);

    var warns = [];
    if (!res.eligibleOneYear) {
      warns.push('재직일수가 1년(365일) 미만입니다. 법정 퇴직금은 계속근로 1년 이상일 때 발생합니다(회사 규정에 따라 지급될 수 있음).');
    }
    if (res.days3mSuspicious) {
      warns.push('최근 3개월 총 일수는 보통 89~92일입니다. 입력한 ' + res.days3m + '일이 맞는지 확인해 보세요.');
    }
    if (res.appliedBy === 'ordinary') {
      warns.push('1일 통상임금(' + won(res.dailyOrdinary) + ')이 1일 평균임금(' + won(Math.round(res.dailyAvg)) + ')보다 커서 통상임금을 기준으로 계산했습니다.');
    }
    var warnEl = $('sv-warning');
    warnEl.className = 'callout is-warn';
    if (warns.length) {
      warnEl.hidden = false;
      warnEl.innerHTML = warns.map(function (w) { return '• ' + w; }).join('<br>');
    } else {
      warnEl.hidden = true;
      warnEl.innerHTML = '';
    }

    $('sv-tax-note').innerHTML =
      '<strong>퇴직소득세 안내</strong> — 위 금액은 <strong>세전</strong> 기준입니다. 실제 수령액은 퇴직소득세와 지방소득세를 뺀 금액이며, ' +
      '퇴직소득세는 근속연수공제 → 환산급여 → 환산급여공제 → 기본세율 순으로 산출되어 근속연수와 퇴직금 규모에 따라 달라집니다. ' +
      '퇴직금을 IRP 계좌로 이체하면 퇴직소득세 징수가 이연되고, 퇴직금은 원칙적으로 퇴직일부터 14일 이내에 지급해야 합니다.';
  }

  /* ---------- 4-5. 탭 · 초기화 · 이벤트 ---------- */
  var mainTabs = Array.prototype.slice.call(document.querySelectorAll('.tabs .tab'));
  function syncBottomNav(name) {
    // 바텀 내비게이션은 '퇴직금' 항목이 연차·퇴직금(work) 탭 전체를 대표한다.
    // 하단 탭바는 tools-index.js가 그리고, 이 화면의 탭 버튼에는 data-bnav가 붙는다.
    // 다른 계산기 페이지로 이동하는 <a> 항목에는 data-bnav가 없으므로 건드리지 않는다.
    var key = name === 'work' ? 'severance' : name;
    var items = document.querySelectorAll('.bnav-item[data-bnav]');
    Array.prototype.slice.call(items).forEach(function (btn) {
      var on = btn.getAttribute('data-bnav') === key;
      btn.classList.toggle('is-active', on);
      btn.setAttribute('aria-current', on ? 'page' : 'false');
    });
  }
  function activateTab(name) {
    mainTabs.forEach(function (btn) {
      var on = btn.getAttribute('data-tab') === name;
      btn.classList.toggle('is-active', on);
      btn.setAttribute('aria-selected', on ? 'true' : 'false');
      btn.tabIndex = on ? 0 : -1;
      var panel = $('panel-' + btn.getAttribute('data-tab'));
      if (panel) panel.hidden = !on;
    });
    syncBottomNav(name);
  }
  mainTabs.forEach(function (btn, i) {
    btn.addEventListener('click', function () { activateTab(btn.getAttribute('data-tab')); });
    btn.addEventListener('keydown', function (e) {
      var next = null;
      if (e.key === 'ArrowRight') next = mainTabs[(i + 1) % mainTabs.length];
      if (e.key === 'ArrowLeft') next = mainTabs[(i - 1 + mainTabs.length) % mainTabs.length];
      if (e.key === 'Home') next = mainTabs[0];
      if (e.key === 'End') next = mainTabs[mainTabs.length - 1];
      if (next) {
        e.preventDefault();
        activateTab(next.getAttribute('data-tab'));
        next.focus();
      }
    });
  });

  Array.prototype.slice.call(document.querySelectorAll('[data-tab-link]')).forEach(function (link) {
    link.addEventListener('click', function (e) {
      var name = link.getAttribute('data-tab-link');
      activateTab(name);
      var panel = $('panel-' + name);
      if (panel) {
        e.preventDefault();
        panel.scrollIntoView({ behavior: 'smooth', block: 'start' });
        if (history.replaceState) history.replaceState(null, '', '#' + name);
      }
    });
  });

  var subTabs = Array.prototype.slice.call(document.querySelectorAll('.subtabs .subtab'));
  function activateSubTab(name) {
    subTabs.forEach(function (btn) {
      var on = btn.getAttribute('data-subtab') === name;
      btn.classList.toggle('is-active', on);
      btn.setAttribute('aria-selected', on ? 'true' : 'false');
      btn.tabIndex = on ? 0 : -1;
      var panel = $('subpanel-' + btn.getAttribute('data-subtab'));
      if (panel) panel.hidden = !on;
    });
  }
  subTabs.forEach(function (btn, i) {
    btn.addEventListener('click', function () { activateSubTab(btn.getAttribute('data-subtab')); });
    btn.addEventListener('keydown', function (e) {
      var next = null;
      if (e.key === 'ArrowRight' || e.key === 'ArrowLeft') next = subTabs[(i + 1) % subTabs.length];
      if (next) { e.preventDefault(); activateSubTab(next.getAttribute('data-subtab')); next.focus(); }
    });
  });

  // 모바일 앱형 바텀 내비게이션 (이 화면의 탭 버튼만: 연금 · 실수령 · 퇴직금)
  Array.prototype.slice.call(document.querySelectorAll('.bnav-item[data-bnav]')).forEach(function (btn) {
    btn.addEventListener('click', function () {
      var target = btn.getAttribute('data-bnav');
      var panelId;
      if (target === 'salary') {
        activateTab('salary');
        panelId = 'panel-salary';
      } else if (target === 'severance') {
        activateTab('work');
        activateSubTab('severance');
        panelId = 'panel-work';
      } else {
        activateTab('pension');
        panelId = 'panel-pension';
      }
      var panel = $(panelId);
      if (panel && panel.scrollIntoView) panel.scrollIntoView({ behavior: 'smooth', block: 'start' });
    });
  });

  // 초기화 기본값 (HTML의 초기값과 동일하게 유지)
  var DEFAULTS = {
    pension: { 'pen-type': 'salary', 'pen-income': '5000', 'pen-savings': '400', 'pen-irp': '300' },
    salary: { 'sal-mode': 'annual', 'sal-amount': '5000', 'sal-meal': '20', 'sal-family': '1', 'sal-children': '0' },
    leave: { 'lv-wage': '350', 'lv-month-hours': '209', 'lv-day-hours': '8', 'lv-total-days': '15', 'lv-used-days': '5' },
    severance: { 'sv-start': '2020-01-01', 'sv-end': '2026-12-31', 'sv-3m': '1050', 'sv-3m-days': '92', 'sv-bonus': '0', 'sv-leavepay': '0', 'sv-ordinary': '' }
  };
  Array.prototype.slice.call(document.querySelectorAll('[data-reset]')).forEach(function (btn) {
    btn.addEventListener('click', function () {
      var key = btn.getAttribute('data-reset');
      var defs = DEFAULTS[key] || {};
      Object.keys(defs).forEach(function (id) { var el = $(id); if (el) el.value = defs[id]; });
      if (key === 'pension') updatePension();
      if (key === 'salary') updateSalary();
      if (key === 'leave') updateLeave();
      if (key === 'severance') updateSeverance();
    });
  });

  function bind(containerId, handler) {
    var el = $(containerId);
    if (!el) return;
    el.addEventListener('input', handler);
    el.addEventListener('change', handler);
  }
  bind('panel-pension', updatePension);
  bind('panel-salary', updateSalary);
  bind('subpanel-leave', updateLeave);
  bind('subpanel-severance', updateSeverance);

  /* ---------- 4-6. 빠른 금액 프리셋 칩 ---------- */
  function presetChipValue(chip) {
    var targetId = chip.getAttribute('data-preset-target');
    if (targetId === 'sal-amount' && $('sal-mode') && $('sal-mode').value === 'monthly') {
      var mv = chip.getAttribute('data-value-monthly');
      if (mv !== null) return mv;
    }
    return chip.getAttribute('data-preset-value');
  }
  function syncPresetChips(targetId) {
    var el = $(targetId);
    var chips = document.querySelectorAll('.preset-chip[data-preset-target="' + targetId + '"]');
    Array.prototype.slice.call(chips).forEach(function (chip) {
      var v = presetChipValue(chip);
      var raw = (el && el.value !== null && el.value !== undefined) ? String(el.value).replace(/,/g, '').trim() : '';
      var on = !!el && v !== null && raw !== '' && String(Number(raw)) === String(Number(v));
      chip.classList.toggle('is-active', on);
      chip.setAttribute('aria-pressed', on ? 'true' : 'false');
      if (targetId === 'sal-amount') {
        var monthly = $('sal-mode') && $('sal-mode').value === 'monthly';
        var label = chip.getAttribute(monthly ? 'data-label-monthly' : 'data-label-annual');
        if (label) chip.textContent = label;
      }
    });
  }
  Array.prototype.slice.call(document.querySelectorAll('.preset-chip')).forEach(function (chip) {
    chip.addEventListener('click', function () {
      var targetId = chip.getAttribute('data-preset-target');
      var el = $(targetId);
      if (!el) return;
      var v = presetChipValue(chip);
      if (v === null) return;
      el.value = v;
      if (targetId === 'sal-amount') updateSalary();
      else updatePension();
    });
  });

  function updateAll() {
    updatePension();
    updateSalary();
    updateLeave();
    updateSeverance();
  }

  if (document.readyState === 'loading') {
    document.addEventListener('DOMContentLoaded', updateAll);
  } else {
    updateAll();
  }

  // URL 해시(#salary 등)로 들어오면 해당 탭 열기
  function openFromHash() {
    var h = (global.location && global.location.hash ? global.location.hash.replace('#', '') : '');
    if (h === 'pension' || h === 'salary' || h === 'work') activateTab(h);
  }
  openFromHash();
  if (global.addEventListener) global.addEventListener('hashchange', openFromHash);

})(typeof window !== 'undefined' ? window : this);
