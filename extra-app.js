/*
 * 직장인·투자자 실무 계산기 — 추가 계산기 3종 (extra-app.js)
 *   1) 건강보험료 계산기  (health-insurance.html)
 *   2) 실업급여 계산기    (unemployment.html)
 *   3) 배당소득세 계산기  (dividend-tax.html)
 *
 * 2026년 대한민국 기준. 요율·상한·하한은 app.js의 RATES_2026과 같은 공식 수치를 쓰며,
 * tests/test-calculations.py에서 두 스크립트의 4대보험 계산 결과가 같은지 대조한다.
 *
 * 구조
 *   1) RATES_2026 : 2026년 적용 요율·한도 상수
 *   2) 계산 코어   : DOM과 무관한 순수 함수 (window.WorkplaceCalcExtra 로 노출 → 테스트 가능)
 *   3) UI 코드     : 페이지별 입력 이벤트, 결과 렌더링 (브라우저에서만 실행)
 */
(function (global) {
  'use strict';

  /* ============================================================
     1. 2026년 기준값
     ============================================================ */
  var RATES_2026 = {
    year: 2026,

    // 국민연금 — 2026년 9.5% (근로자·사용자 각 4.75%). 기준소득월액 2026.7.1~2027.6.30: 하한 41만·상한 659만원
    // (보건복지부고시 제2026-31호, 국민연금공단)
    nps: { total: 0.095, employee: 0.0475, cap: 6590000, floor: 410000 },

    // 건강보험 — 2026년 7.19% (근로자 3.595%). 보수월액 하한 280,667원·상한 127,725,731원
    // (국민건강보험공단 2026년도 보험료율 안내, 보건복지부고시 제2025-222호: 월 보험료 상한 9,183,480원·하한 20,160원)
    health: { total: 0.0719, employee: 0.03595, floorBase: 280667, capBase: 127725731 },

    // 장기요양보험 — 2026년 0.9448% = 건강보험료 × 13.14% (근로자·사용자 각 50%)
    ltc: { rate: 0.009448, toHealth: 0.1314 },

    // 고용보험 — 실업급여 1.8% (근로자 0.9%). 65세 이상 부과 제외. 사업주는 고용안정·직업능력개발분 별도
    employment: { total: 0.018, employee: 0.009, exemptAge: 65 },

    // 비과세 식대 — 월 20만원 (소득세법 제12조 제3호 러목)
    mealNonTaxMonthly: 200000,

    // 2026년 최저임금 — 고용노동부 고시 제2025-47호
    minimumWage: { hourly: 10320, monthly: 2156880, monthlyHours: 209 },

    // 구직급여(실업급여) — 2026.1.1. 이후 이직자 기준
    // 고용보험법 제46조(기초일액의 60%, 최저구직급여일액은 80%),
    // 고용보험법 시행령 제68조(기초일액 상한 113,500원 → 1일 상한 68,100원),
    // 하한 10,320원 × 1일 소정근로시간 × 80% (8시간 66,048원, 시간당 8,256원),
    // 지급일수는 고용보험법 별표 1(연령·피보험기간별 120~270일)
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

    // 배당소득세 — 소득세법 제129조 제1항 제2호 나목(14%), 지방세법 제103조의13(소득세의 10% = 1.4%)
    // 금융소득 종합과세 기준 2,000만원(소득세법 제14조 제3항 제6호)
    // ISA — 조세특례제한법 제91조의18(비과세 200만/서민형 400만, 초과분 9% + 지방세 0.9%)
    // 연금저축·IRP 연금소득세 — 소득세법 제129조 제1항 제5호의2(나이·수령기간별 3.3~5.5%, 지방세 포함)
    dividend: {
      incomeRate: 0.14,
      localOnIncome: 0.1,
      totalRate: 0.154,
      threshold: 20000000,
      isa: { exemptGeneral: 2000000, exemptLow: 4000000, excessRate: 0.099, annualLimit: 20000000, totalLimit: 100000000, lockYears: 3 },
      pension: { withdrawRate: 0.055, withdrawRateMid: 0.044, withdrawRateOld: 0.033 }
    }
  };

  /* ============================================================
     2. 공통 도우미
     ============================================================ */
  function floorTo(value, unit) {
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
    return Math.round(safeNumber(man, 0) * 10000);
  }

  /* ============================================================
     3. 계산 코어 (순수 함수)
     ============================================================ */

  /* ---------- 3-1. 건강보험료·4대보험 (직장가입자 본인 부담, 월 기준) ---------- */
  function calcHealthInsurance(input) {
    var R = RATES_2026;
    var inp = input || {};
    var mode = inp.mode === 'monthly' ? 'monthly' : 'annual';
    var amountWon = Math.max(0, safeNumber(inp.amountWon, 0));
    var mealWon = Math.max(0, safeNumber(inp.mealWon, 0));
    var age = Math.max(0, safeNumber(inp.age, 0));

    // 연간 총급여 → 월 보수월액: 12개월로 나누어 원 단위 반올림 (연봉 실수령액 계산기와 같은 환산)
    var monthlyGross = mode === 'monthly' ? Math.round(amountWon) : Math.round(amountWon / 12);
    var mealNonTax = Math.min(mealWon, R.mealNonTaxMonthly, monthlyGross);
    var taxable = Math.max(0, monthlyGross - mealNonTax);   // 보수월액

    if (monthlyGross <= 0) {
      return {
        mode: mode, age: age, monthlyGross: 0, mealNonTax: 0, mealExcess: 0, taxable: 0,
        npsBase: 0, nps: 0, healthBase: 0, health: 0, ltc: 0, employment: 0, employmentExempt: age >= R.employment.exemptAge,
        employeeTotal: 0, employerTotal: 0, billTotal: 0, employeeShare: 0,
        annualEmployee: 0, annualEmployer: 0, annualBill: 0,
        npsCapped: false, npsFloored: false, healthCapped: false, healthFloored: false
      };
    }

    // 국민연금: 기준소득월액(천원 미만 절사, 41만~659만원) × 4.75%, 10원 미만 절사
    var npsBase = clamp(floorTo(taxable, 1000), R.nps.floor, R.nps.cap);
    var nps = floorTo(npsBase * R.nps.employee, 10);

    // 건강보험: 보수월액(280,667~127,725,731원) × 3.595%, 10원 미만 절사
    var healthBase = clamp(taxable, R.health.floorBase, R.health.capBase);
    var health = floorTo(healthBase * R.health.employee, 10);

    // 장기요양보험: 건강보험료 × 13.14%, 10원 미만 절사
    var ltc = floorTo(health * R.ltc.toHealth, 10);

    // 고용보험(실업급여분): 보수월액 × 0.9%, 10원 미만 절사. 만 65세 이상은 부과 제외
    var employmentExempt = age >= R.employment.exemptAge;
    var employment = employmentExempt ? 0 : floorTo(taxable * R.employment.employee, 10);

    var employeeTotal = nps + health + ltc + employment;
    // 사용자(회사) 부담: 2026년에는 국민연금·건강보험·장기요양·고용보험(실업급여분) 모두 근로자와 같은 요율.
    // 사업주의 고용안정·직업능력개발사업분(규모별 0.25% 등)은 별도라 이 금액에 포함하지 않는다.
    var employerTotal = nps + health + ltc + employment;
    var billTotal = employeeTotal + employerTotal;

    return {
      mode: mode,
      age: age,
      monthlyGross: monthlyGross,
      mealNonTax: mealNonTax,
      mealExcess: Math.max(0, mealWon - mealNonTax),
      taxable: taxable,
      npsBase: npsBase,
      nps: nps,
      healthBase: healthBase,
      health: health,
      ltc: ltc,
      employment: employment,
      employmentExempt: employmentExempt,
      employeeTotal: employeeTotal,
      employerTotal: employerTotal,
      billTotal: billTotal,
      employeeShare: billTotal > 0 ? employeeTotal / billTotal : 0,
      annualEmployee: employeeTotal * 12,
      annualEmployer: employerTotal * 12,
      annualBill: billTotal * 12,
      npsCapped: taxable > R.nps.cap,
      npsFloored: taxable < R.nps.floor,
      healthCapped: taxable > R.health.capBase,
      healthFloored: taxable < R.health.floorBase
    };
  }

  /* ---------- 3-2. 실업급여(구직급여) ---------- */
  function calcUnemployment(input) {
    var J = RATES_2026.jobseeker;
    var inp = input || {};
    var age = Math.max(0, Math.floor(safeNumber(inp.age, 0)));
    var insuredMonths = Math.max(0, Math.floor(safeNumber(inp.insuredMonths, 0)));
    var wageWon = Math.max(0, safeNumber(inp.monthlyAvgWageWon, 0));
    var hours = safeNumber(inp.dailyHours, J.maxDailyHours);
    if (!(hours > 0)) hours = J.maxDailyHours;
    hours = clamp(hours, 0.5, J.maxDailyHours);

    var over50 = age >= 50;

    // 소정급여일수: 이직일 현재 연령(50세 이상 여부)과 고용보험 피보험기간
    var bracket = insuredMonths < 12 ? 0 : insuredMonths < 36 ? 1 : insuredMonths < 60 ? 2 : insuredMonths < 120 ? 3 : 4;
    var table = over50 ? J.daysOver50 : J.daysUnder50;
    var payableDays = table[bracket];

    // 1일 기초일액(평균임금) = 월 평균임금 ÷ 30 (3개월 임금이 매월 같다고 보고 30일로 환산)
    var baseDaily = wageWon > 0 ? Math.floor(wageWon / 30) : 0;
    var rawDaily = Math.floor(baseDaily * J.rate);                       // 기초일액 × 60%
    var floorDaily = wageWon > 0 ? Math.floor(RATES_2026.minimumWage.hourly * hours * J.floorRate) : 0; // 최저임금 × 시간 × 80%
    var capDaily = J.dailyCap;

    var dailyBenefit = 0;
    var applied = 'none';
    if (wageWon > 0) {
      if (rawDaily > capDaily) { dailyBenefit = capDaily; applied = 'cap'; }
      else if (rawDaily < floorDaily) { dailyBenefit = floorDaily; applied = 'floor'; }
      else { dailyBenefit = rawDaily; applied = 'rate'; }
    }

    return {
      age: age,
      over50: over50,
      insuredMonths: insuredMonths,
      wageWon: wageWon,
      hours: hours,
      bracketIndex: bracket,
      bracketLabel: J.bracketLabels[bracket],
      payableDays: payableDays,
      baseDaily: baseDaily,
      rawDaily: rawDaily,
      floorDaily: floorDaily,
      capDaily: capDaily,
      dailyBenefit: dailyBenefit,
      applied: applied,
      total: dailyBenefit * payableDays,
      monthly30: dailyBenefit * 30,
      shortInsured: insuredMonths > 0 && insuredMonths < J.minInsuredMonthsForEligibility,
      waitingDays: J.waitingDays
    };
  }

  /* ---------- 3-3. 배당소득세 ---------- */
  function calcDividendTax(input) {
    var D = RATES_2026.dividend;
    var inp = input || {};
    var div = Math.max(0, Math.round(safeNumber(inp.annualDividendWon, 0)));
    var other = Math.max(0, Math.round(safeNumber(inp.otherFinancialIncomeWon, 0)));
    var isaLow = inp.isaType === 'low';

    var totalFin = div + other;

    // 국내 상장주식 배당금 원천징수: 소득세 14% + 지방소득세(소득세의 10% = 1.4%)
    var incomeTax = Math.floor(div * D.incomeRate);
    var localTax = Math.floor(incomeTax * D.localOnIncome);
    var totalTax = incomeTax + localTax;
    var net = div - totalTax;

    // 금융소득 종합과세: 이자 + 배당 합계가 연 2,000만원을 "초과"하면 대상
    var comprehensive = totalFin > D.threshold;
    var excess = Math.max(0, totalFin - D.threshold);
    var remain = Math.max(0, D.threshold - totalFin);

    // ISA: 계좌 내 이자·배당 합계 중 비과세 한도(일반형 200만·서민형 400만) 초과분에 9% + 지방소득세 0.9% = 9.9%
    var isaExempt = isaLow ? D.isa.exemptLow : D.isa.exemptGeneral;
    var isaTaxable = Math.max(0, div - isaExempt);
    var isaTax = Math.floor(isaTaxable * D.isa.excessRate);
    var isaNet = div - isaTax;

    // 연금저축·IRP: 운용 중 과세이연, 55세 이후 연금 수령 시 연금소득세(10년 이하 수령 5.5% 가정, 지방세 포함)
    var pensionTax = Math.floor(div * D.pension.withdrawRate);
    var pensionNet = div - pensionTax;

    return {
      div: div,
      other: other,
      totalFin: totalFin,
      incomeTax: incomeTax,
      localTax: localTax,
      totalTax: totalTax,
      net: net,
      effectiveRate: div > 0 ? totalTax / div : 0,
      comprehensive: comprehensive,
      excess: excess,
      remain: remain,
      thresholdRatio: D.threshold > 0 ? Math.min(1, totalFin / D.threshold) : 0,
      isaLow: isaLow,
      isaExempt: isaExempt,
      isaTaxable: isaTaxable,
      isaTax: isaTax,
      isaNet: isaNet,
      isaSave: totalTax - isaTax,
      pensionTax: pensionTax,
      pensionNet: pensionNet,
      pensionSave: totalTax - pensionTax
    };
  }

  /* ---------- 3-4. 시각화 데이터 (순수 함수) ---------- */
  function buildHealthViz(res) {
    var r = res || {};
    var emp = Math.max(0, safeNumber(r.employeeTotal, 0));
    var er = Math.max(0, safeNumber(r.employerTotal, 0));
    var total = emp + er;
    function ratio(v) { return emp > 0 ? Math.min(1, Math.max(0, v / emp)) : 0; }
    return {
      employeeTotal: emp,
      employerTotal: er,
      billTotal: total,
      employeeShare: total > 0 ? emp / total : 0,
      employerShare: total > 0 ? er / total : 0,
      segments: [
        { key: 'health', label: '건강보험', value: Math.max(0, safeNumber(r.health, 0)), ratio: ratio(r.health) },
        { key: 'ltc', label: '장기요양', value: Math.max(0, safeNumber(r.ltc, 0)), ratio: ratio(r.ltc) },
        { key: 'nps', label: '국민연금', value: Math.max(0, safeNumber(r.nps, 0)), ratio: ratio(r.nps) },
        { key: 'employment', label: '고용보험', value: Math.max(0, safeNumber(r.employment, 0)), ratio: ratio(r.employment) }
      ]
    };
  }

  function buildUnemploymentViz(res) {
    var J = RATES_2026.jobseeker;
    var r = res || {};
    var days = Math.max(0, safeNumber(r.payableDays, 0));
    var min = 120, max = 270;
    var bracket = clamp(Math.round(safeNumber(r.bracketIndex, 0)), 0, 4);
    var over50 = !!r.over50;
    return {
      payableDays: days,
      minDays: min,
      maxDays: max,
      daysRatio: Math.min(1, Math.max(0, (days - min) / (max - min))),
      bracketIndex: bracket,
      over50: over50,
      rows: J.bracketLabels.map(function (label, i) {
        return {
          label: label,
          under50: J.daysUnder50[i],
          over50: J.daysOver50[i],
          active: i === bracket,
          pickedUnder50: i === bracket && !over50,
          pickedOver50: i === bracket && over50
        };
      })
    };
  }

  function buildDividendViz(res) {
    var D = RATES_2026.dividend;
    var r = res || {};
    var div = Math.max(0, safeNumber(r.div, 0));
    var normalTax = Math.max(0, safeNumber(r.totalTax, 0));
    var isaLow = !!r.isaLow;
    function row(key, label, tax, net, note) {
      var t = Math.max(0, safeNumber(tax, 0));
      var n = Math.max(0, safeNumber(net, 0));
      return {
        key: key,
        label: label,
        note: note,
        tax: t,
        net: n,
        netRatio: div > 0 ? Math.min(1, Math.max(0, n / div)) : 0,
        saving: normalTax - t
      };
    }
    return {
      threshold: D.threshold,
      thresholdRatio: Math.max(0, Math.min(1, safeNumber(r.thresholdRatio, 0))),
      comprehensive: !!r.comprehensive,
      comparison: [
        row('normal', '일반 위탁계좌', normalTax, r.net, '배당 지급 시 15.4% 원천징수'),
        row('isa', isaLow ? 'ISA · 서민형' : 'ISA · 일반형', r.isaTax, r.isaNet, '비과세 ' + (isaLow ? '400만원' : '200만원') + ' · 초과분 9.9%'),
        row('pension', '연금저축 · IRP', r.pensionTax, r.pensionNet, '과세이연 후 수령 시 5.5% 가정')
      ]
    };
  }

  var Core = {
    RATES_2026: RATES_2026,
    calcHealthInsurance: calcHealthInsurance,
    calcUnemployment: calcUnemployment,
    calcDividendTax: calcDividendTax,
    buildHealthViz: buildHealthViz,
    buildUnemploymentViz: buildUnemploymentViz,
    buildDividendViz: buildDividendViz
  };
  global.WorkplaceCalcExtra = Core;

  /* UI가 없는 환경(테스트)에서는 계산 코어만 노출하고 종료 */
  if (typeof document === 'undefined') return;

  /* ============================================================
     4. 공통 UI 도우미
     ============================================================ */
  function $(id) { return document.getElementById(id); }
  function setText(id, text) { var el = $(id); if (el) el.textContent = text; }
  function formatInt(n) {
    var neg = n < 0;
    var s = String(Math.round(Math.abs(n))).replace(/\B(?=(\d{3})+(?!\d))/g, ',');
    return (neg ? '-' : '') + s;
  }
  function won(n) { return formatInt(n) + '원'; }
  function signedWon(n) { return (n > 0 ? '+' : n < 0 ? '−' : '') + formatInt(Math.abs(n)) + '원'; }
  function manLabel(wonValue) {
    var m = Math.round(wonValue / 10000 * 10) / 10;
    return (Math.abs(m % 1) < 1e-9 ? String(m) : m.toFixed(1)) + '만원';
  }
  function pct(ratio, digits) { return (ratio * 100).toFixed(digits === undefined ? 1 : digits) + '%'; }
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
  function setWarning(id, lines) {
    var el = $(id);
    if (!el) return;
    if (lines && lines.length) {
      el.hidden = false;
      el.innerHTML = lines.map(function (w) { return '• ' + w; }).join('<br>');
    } else {
      el.hidden = true;
      el.innerHTML = '';
    }
  }
  function bind(containerId, handler) {
    var el = $(containerId);
    if (!el) return;
    el.addEventListener('input', handler);
    el.addEventListener('change', handler);
  }

  /* ---------- 4-0. 빠른 금액 프리셋 칩 ---------- */
  function presetChipValue(chip, targetId) {
    if (targetId === 'hi-amount' && $('hi-mode') && $('hi-mode').value === 'monthly') {
      var mv = chip.getAttribute('data-preset-monthly');
      if (mv !== null) return mv;
    }
    return chip.getAttribute('data-preset-value');
  }
  function syncPresetChips(targetId) {
    var el = $(targetId);
    var chips = document.querySelectorAll('.preset-chip[data-preset-target="' + targetId + '"]');
    Array.prototype.slice.call(chips).forEach(function (chip) {
      var v = presetChipValue(chip, targetId);
      var raw = (el && el.value !== null && el.value !== undefined) ? String(el.value).replace(/,/g, '').trim() : '';
      var on = !!el && v !== null && raw !== '' && String(Number(raw)) === String(Number(v));
      chip.classList.toggle('is-active', on);
      chip.setAttribute('aria-pressed', on ? 'true' : 'false');
      if (targetId === 'hi-amount' && $('hi-mode')) {
        var monthly = $('hi-mode').value === 'monthly';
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
      var v = presetChipValue(chip, targetId);
      if (v === null) return;
      el.value = v;
      if (targetId === 'hi-amount') updateHealth();
      else if (targetId === 'ue-wage') updateUnemployment();
      else if (targetId === 'dt-dividend') updateDividend();
      else syncPresetChips(targetId);
    });
  });

  /* ============================================================
     5. 건강보험료 계산기 UI
     ============================================================ */
  function updateHealth() {
    var mode = $('hi-mode').value;
    var res = calcHealthInsurance({
      mode: mode,
      amountWon: toWon(readNum('hi-amount', 0)),
      mealWon: toWon(readNum('hi-meal', 0)),
      age: readNum('hi-age', 0)
    });

    setText('hi-amount-label', mode === 'monthly' ? '월 보수월액 (세전)' : '연간 총급여 (세전)');
    setText('hi-amount-hint', mode === 'monthly'
      ? '매월 지급받는 세전 급여(수당·상여 포함). 건강보험·국민연금은 이 금액을 기준으로 보험료를 매깁니다.'
      : '연간 총급여 ÷ 12개월로 월 보수월액을 환산합니다(원 단위 반올림). 실제 보수월액은 공단이 보수총액을 근무월수로 나누어 정합니다.');

    setText('hi-total', won(res.employeeTotal));
    setText('hi-total-sub', res.monthlyGross > 0
      ? '월 급여 ' + won(res.monthlyGross) + '의 ' + pct(res.employeeTotal / res.monthlyGross) +
        ' · 연간 ' + won(res.annualEmployee) + ' 공제'
      : '급여를 입력하면 이번 달 4대보험료 공제액이 계산됩니다.');
    setText('hi-bill-total', won(res.billTotal));
    setText('hi-bill-sub', res.monthlyGross > 0
      ? '본인 ' + won(res.employeeTotal) + ' + 회사 ' + won(res.employerTotal) + ' (월 기준)'
      : '본인·회사 부담을 합친 월 보험료 총액');

    // 본인·회사 부담 비율 막대
    setText('hi-emp-val', won(res.employeeTotal));
    setText('hi-er-val', won(res.employerTotal));
    setText('hi-emp-pct', pct(res.employeeShare));
    setText('hi-er-pct', pct(1 - res.employeeShare));
    var empBar = $('hi-seg-emp');
    if (empBar) empBar.style.width = (res.employeeShare * 100).toFixed(1) + '%';
    var erBar = $('hi-seg-er');
    if (erBar) erBar.style.width = ((1 - res.employeeShare) * 100).toFixed(1) + '%';

    // 본인 부담 구성 막대
    var viz = buildHealthViz(res);
    var segEls = ['health', 'ltc', 'nps', 'employment'].map(function (k) {
      return viz.segments.filter(function (s) { return s.key === k; })[0];
    });
    segEls.forEach(function (s) {
      var bar = $('hi-part-' + s.key);
      if (bar) bar.style.width = (s.ratio * 100).toFixed(1) + '%';
    });
    var byKey = {};
    segEls.forEach(function (s) { byKey[s.key] = s; });
    setText('hi-leg-health', won(byKey.health.value) + ' (' + pct(byKey.health.ratio) + ')');
    setText('hi-leg-ltc', won(byKey.ltc.value) + ' (' + pct(byKey.ltc.ratio) + ')');
    setText('hi-leg-nps', won(byKey.nps.value) + ' (' + pct(byKey.nps.ratio) + ')');
    setText('hi-leg-employment', won(byKey.employment.value) + ' (' + pct(byKey.employment.ratio) + ')');

    function npsSub() {
      if (res.npsCapped) return '기준소득월액 상한 659만원 적용 × 4.75%';
      if (res.npsFloored) return '기준소득월액 하한 41만원 적용 × 4.75%';
      return '기준소득월액 ' + won(res.npsBase) + ' × 4.75%';
    }
    function healthSub() {
      if (res.healthCapped) return '보수월액 상한 127,725,731원 적용 × 3.595%';
      if (res.healthFloored) return '보수월액 하한 280,667원 적용 × 3.595%';
      return '보수월액 ' + won(res.healthBase) + ' × 3.595%';
    }
    var rows = [
      { k: '건강보험료', sub: healthSub(), v: '−' + won(res.health), cls: 'is-minus' },
      { k: '장기요양보험료', sub: '건강보험료 ' + won(res.health) + ' × 13.14%', v: '−' + won(res.ltc), cls: 'is-minus' },
      { k: '국민연금', sub: npsSub(), v: '−' + won(res.nps), cls: 'is-minus' },
      { k: '고용보험', sub: res.employmentExempt ? '만 65세 이상 — 부과 대상 제외' : '보수월액 ' + won(res.taxable) + ' × 0.9% (실업급여분)', v: '−' + won(res.employment), cls: 'is-minus' },
      { k: '급여 공제 합계', sub: '월 기준 · 4대보험 본인 부담', v: '−' + won(res.employeeTotal), cls: 'is-total' }
    ];
    $('hi-payslip').innerHTML = kvHtml(rows);

    var notes = [];
    if (res.employmentExempt) {
      notes.push('만 65세 이상은 고용보험(실업급여분 0.9%)이 부과되지 않습니다.');
    }
    if (res.mealExcess > 0) {
      notes.push('비과세 식대는 월 20만원까지입니다. 초과분 ' + won(res.mealExcess) + '은 보수월액에 포함해 계산했습니다.');
    }
    if (res.monthlyGross > 0 && res.taxable <= 0) {
      notes.push('비과세 식대가 급여를 모두 덮어 과세 보수월액이 0원입니다.');
    }
    $('hi-note').innerHTML = notes.length ? notes.map(function (n) { return '• ' + n; }).join('<br>') : '';

    var warns = [];
    if (res.npsCapped) warns.push('국민연금은 기준소득월액 상한(659만원)에 걸려 본인 부담이 ' + won(res.nps) + '으로 고정됩니다.');
    if (res.npsFloored) warns.push('국민연금은 기준소득월액 하한(41만원)이 적용되었습니다.');
    if (res.healthCapped) warns.push('건강보험은 보수월액 상한(127,725,731원)이 적용되었습니다.');
    if (res.healthFloored) warns.push('건강보험은 보수월액 하한(280,667원)이 적용되어 본인 부담이 ' + won(res.health) + '입니다.');
    setWarning('hi-warning', warns);

    // 상세 표 (미리보기 금액과 같은 숫자)
    var detail =
      '<tr><td>건강보험</td><td>' + esc(healthSub().replace(' × 3.595%', '')) + '</td><td>3.595%</td><td>' + won(res.health) + '</td><td>' + won(res.health) + '</td></tr>' +
      '<tr><td>장기요양</td><td>건강보험료의 13.14%</td><td>0.9448%</td><td>' + won(res.ltc) + '</td><td>' + won(res.ltc) + '</td></tr>' +
      '<tr><td>국민연금</td><td>' + esc(npsSub().replace(' × 4.75%', '')) + '</td><td>4.75%</td><td>' + won(res.nps) + '</td><td>' + won(res.nps) + '</td></tr>' +
      '<tr><td>고용보험(실업급여분)</td><td>' + (res.employmentExempt ? '65세 이상 제외' : won(res.taxable)) + '</td><td>0.9%</td><td>' + won(res.employment) + '</td><td>' + won(res.employment) + '</td></tr>' +
      '<tr class="is-total"><td>합계</td><td>월 기준</td><td>—</td><td>' + won(res.employeeTotal) + '</td><td>' + won(res.employerTotal) + '</td></tr>';
    $('hi-detail-body').innerHTML = detail;

    syncPresetChips('hi-amount');
  }

  /* ============================================================
     6. 실업급여 계산기 UI
     ============================================================ */
  function appliedText(res) {
    if (res.wageWon <= 0) return '월 평균임금 입력 대기';
    if (res.applied === 'cap') return '상한 적용';
    if (res.applied === 'floor') return '하한 적용';
    return '60% 그대로 적용';
  }
  function updateUnemployment() {
    var years = Math.max(0, Math.round(readNum('ue-years', 0)));
    var months = Math.max(0, Math.round(readNum('ue-months', 0)));
    var res = calcUnemployment({
      age: readNum('ue-age', 0),
      insuredMonths: years * 12 + months,
      monthlyAvgWageWon: toWon(readNum('ue-wage', 0)),
      dailyHours: readNum('ue-hours', 8)
    });

    setText('ue-total', won(res.total));
    setText('ue-total-sub', res.dailyBenefit > 0
      ? '1일 ' + won(res.dailyBenefit) + ' × ' + res.payableDays + '일 · 이직 다음 날부터 12개월 안에 지급'
      : '월 평균임금을 입력하면 예상 수령액이 계산됩니다.');
    setText('ue-daily', won(res.dailyBenefit));
    setText('ue-daily-badge', appliedText(res));
    setText('ue-days', res.payableDays + '일');
    setText('ue-days-detail', res.over50
      ? '만 ' + res.age + '세(50세 이상) · ' + res.bracketLabel
      : '만 ' + res.age + '세(50세 미만) · ' + res.bracketLabel);
    setText('ue-month30', res.dailyBenefit > 0 ? won(res.monthly30) + ' (30일 환산)' : '—');

    // 1일액 산정 경로
    var steps = [
      '<li><span class="st-no">1</span><div class="st-body"><b>기초일액</b><span>월 평균임금 ' + won(res.wageWon) + ' ÷ 30일</span></div><em>' + won(res.baseDaily) + '</em></li>',
      '<li><span class="st-no">2</span><div class="st-body"><b>기초일액의 60%</b><span>' + won(res.baseDaily) + ' × 60%</span></div><em>' + won(res.rawDaily) + '</em></li>',
      '<li class="is-applied"><span class="st-no">3</span><div class="st-body"><b>상·하한 적용</b><span>상한 ' + won(res.capDaily) + ' · 하한 ' + won(res.floorDaily) + ' (' + res.hours + '시간 기준)</span></div><em>' + won(res.dailyBenefit) + ' <small>' + appliedText(res) + '</small></em></li>',
      '<li><span class="st-no">4</span><div class="st-body"><b>소정급여일수</b><span>' + (res.over50 ? '50세 이상' : '50세 미만') + ' · ' + res.bracketLabel + '</span></div><em>' + res.payableDays + '일</em></li>',
      '<li class="is-total"><span class="st-no">=</span><div class="st-body"><b>총 예상 수령액</b><span>' + won(res.dailyBenefit) + ' × ' + res.payableDays + '일 (세전)</span></div><em>' + won(res.total) + '</em></li>'
    ];
    $('ue-steps').innerHTML = steps.join('');

    var viz = buildUnemploymentViz(res);
    var fill = $('ue-days-fill');
    if (fill) fill.style.width = (viz.daysRatio * 100).toFixed(1) + '%';
    setText('ue-days-badge', res.payableDays + '일');
    setText('ue-days-note', res.payableDays >= 270
      ? '120~270일 범위의 최대치입니다.'
      : '120~270일 범위 중 ' + res.payableDays + '일 · 최대(' + (res.over50 ? 270 : 240) + '일)까지 ' + ((res.over50 ? 270 : 240) - res.payableDays) + '일 차이');

    $('ue-days-table').innerHTML = viz.rows.map(function (r) {
      return '<tr' + (r.active ? ' class="is-active-row"' : '') + '>' +
        '<th scope="row">' + r.label + '</th>' +
        '<td' + (r.pickedUnder50 ? ' class="is-picked"' : '') + '>' + r.under50 + '일</td>' +
        '<td' + (r.pickedOver50 ? ' class="is-picked"' : '') + '>' + r.over50 + '일</td></tr>';
    }).join('');

    var notes = [];
    if (res.wageWon > 0) {
      if (res.applied === 'cap') notes.push('기초일액의 60%(' + won(res.rawDaily) + ')가 1일 상한 ' + won(res.capDaily) + '을 넘어 상한이 적용되었습니다.');
      else if (res.applied === 'floor') notes.push('기초일액의 60%(' + won(res.rawDaily) + ')가 1일 하한 ' + won(res.floorDaily) + '보다 낮아 하한이 적용되었습니다.');
      else notes.push('기초일액의 60%(' + won(res.rawDaily) + ')가 상·하한 사이에 있어 그대로 적용됩니다.');
      if (res.hours < 8) notes.push('1일 소정근로시간이 8시간 미만이면 하한액도 시간에 비례해 줄어듭니다(시간당 8,256원). 상한액 68,100원은 그대로입니다.');
      notes.push('2026년에는 상한(68,100원)과 하한(66,048원)의 차이가 하루 2,052원뿐이라, 대부분의 경우 둘 중 하나가 적용됩니다.');
      notes.push('실업 신고일부터 7일은 대기기간으로 지급되지 않으며, 총 수령액은 세전 기준입니다.');
    }
    $('ue-note').innerHTML = notes.length ? notes.map(function (n) { return '• ' + n; }).join('<br>') : '월 평균임금을 입력하면 상·하한 적용 결과를 여기에 표시합니다.';

    syncPresetChips('ue-wage');

    var warns = [];
    if (res.shortInsured) warns.push('고용보험 가입기간이 ' + res.insuredMonths + '개월입니다. 구직급여 수급자격은 이직 전 18개월간 피보험 단위기간 180일 이상이어야 하므로 가입기간을 확인하세요.');
    if (res.insuredMonths === 0 && res.wageWon > 0) warns.push('가입기간이 0개월이면 실제로는 수급자격이 없습니다. 위 금액은 제도 확인용입니다.');
    setWarning('ue-warning', warns);
  }

  /* ============================================================
     7. 배당소득세 계산기 UI
     ============================================================ */
  function updateDividend() {
    var res = calcDividendTax({
      annualDividendWon: toWon(readNum('dt-dividend', 0)),
      otherFinancialIncomeWon: toWon(readNum('dt-other', 0)),
      isaType: $('dt-isa').value
    });

    setText('dt-net', won(res.net));
    setText('dt-net-sub', res.div > 0
      ? '세전 배당금 ' + won(res.div) + ' − 원천징수 ' + won(res.totalTax) + ' · 실효세율 ' + pct(res.effectiveRate, 2)
      : '배당금을 입력하면 세후 입금액이 계산됩니다.');

    var rows = [
      { k: '배당소득세', sub: '배당금 × 14% (소득세법 제129조)', v: '−' + won(res.incomeTax), cls: 'is-minus' },
      { k: '지방소득세', sub: '소득세의 10% = 배당금 × 1.4%', v: '−' + won(res.localTax), cls: 'is-minus' },
      { k: '원천징수 합계', sub: '배당금 × 15.4%', v: '−' + won(res.totalTax), cls: 'is-total' },
      { k: '세후 입금액', sub: '증권사 계좌에 실제 입금되는 금액', v: won(res.net), cls: 'is-em' }
    ];
    $('dt-breakdown').innerHTML = kvHtml(rows);

    // 금융소득 2,000만원 문턱 게이지
    var fill = $('dt-threshold-fill');
    if (fill) fill.style.width = (res.thresholdRatio * 100).toFixed(1) + '%';
    var gauge = $('dt-threshold-gauge');
    if (gauge) gauge.classList.toggle('is-over', res.comprehensive);
    setText('dt-threshold-badge', res.comprehensive ? '종합과세 대상' : '2,000만원 이하');
    setText('dt-threshold-amount', won(res.totalFin));
    setText('dt-threshold-note', res.comprehensive
      ? '금융소득 합계(이자+배당) ' + won(res.totalFin) + ' → 기준 2,000만원을 ' + won(res.excess) + ' 초과했습니다.'
      : '금융소득 합계(이자+배당) ' + won(res.totalFin) + ' → 기준 2,000만원까지 ' + won(res.remain) + ' 남았습니다.');

    // 절세 계좌 비교
    var v = buildDividendViz(res);
    $('dt-compare').innerHTML = v.comparison.map(function (c) {
      return '<div class="cmp-row cmp-' + c.key + '">' +
        '<div class="cmp-head"><span class="cmp-name">' + c.label + '</span><span class="cmp-note">' + c.note + '</span></div>' +
        '<div class="cmp-track"><span class="cmp-fill" style="width:' + (c.netRatio * 100).toFixed(1) + '%"></span></div>' +
        '<div class="cmp-vals">' +
          '<span>세금 <b>' + (c.tax > 0 ? '−' + won(c.tax) : '0원') + '</b></span>' +
          '<span>세후 <b>' + won(c.net) + '</b></span>' +
          '<span class="cmp-save">' + (c.key === 'normal' ? '기준' : (c.saving > 0 ? '일반계좌 대비 ' + signedWon(c.saving) + ' 절세' : '차이 없음')) + '</span>' +
        '</div>' +
      '</div>';
    }).join('');
    setText('dt-compare-badge', res.comprehensive ? '종합과세 대상이면 ISA 가입 제한 가능' : '배당만 기준 비교');
    setText('dt-isa-limit', 'ISA 비과세 한도: ' + manLabel(res.isaExempt) + ' (' + (res.isaLow ? '서민형·농어민형' : '일반형') + ')');

    var warns = [];
    if (res.comprehensive) {
      warns.push('이자·배당 합계가 연 2,000만원을 넘어 금융소득 종합과세 대상입니다. 2,000만원 초과분은 다른 소득과 합산해 기본세율(6~45%)로 다음 해 5월 종합소득세 신고 때 정산합니다. 위 15.4% 원천징수는 그대로 납부하고 차액을 추가 납부(또는 환급)받습니다.');
    }
    if (res.other > 0 && res.div > 0) {
      warns.push('2,000만원 문턱은 배당금만이 아니라 예금 이자·채권 이자·펀드 분배금 등 금융소득을 모두 합쳐 판단합니다.');
    }
    setWarning('dt-warning', warns);

    syncPresetChips('dt-dividend');

    var notes = [
      '2,000만원을 넘겨도 금융소득 전체에 누진세율이 매겨지는 것은 아닙니다. 2,000만원까지는 원천징수 14%로 계산되고, 초과분만 다른 소득과 합산됩니다.',
      '연말 결산배당은 보통 다음 해 3~4월에 입금되므로, 지급일이 속한 연도의 금융소득으로 잡힙니다.',
      '2026.1.1. 이후 지급된 고배당기업 배당은 요건을 갖추면 14~30% 분리과세를 선택할 수 있습니다(국세청 2026.3.9. 안내). 이 계산기에는 반영하지 않았습니다.',
      '해외주식 배당금은 현지 원천징수·환율·외국납부세액공제가 달라 이 계산기 범위에서 제외했습니다.'
    ];
    $('dt-note').innerHTML = notes.map(function (n) { return '• ' + n; }).join('<br>');
  }

  /* ============================================================
     8. 초기화 · 이벤트 연결
     ============================================================ */
  var DEFAULTS = {
    health: { 'hi-mode': 'annual', 'hi-amount': '6000', 'hi-meal': '20', 'hi-age': '40' },
    unemployment: { 'ue-age': '48', 'ue-years': '3', 'ue-months': '0', 'ue-wage': '400', 'ue-hours': '8' },
    dividend: { 'dt-dividend': '500', 'dt-other': '0', 'dt-isa': 'general' }
  };
  Array.prototype.slice.call(document.querySelectorAll('[data-reset]')).forEach(function (btn) {
    btn.addEventListener('click', function () {
      var key = btn.getAttribute('data-reset');
      var defs = DEFAULTS[key] || {};
      Object.keys(defs).forEach(function (id) { var el = $(id); if (el) el.value = defs[id]; });
      if (key === 'health') updateHealth();
      if (key === 'unemployment') updateUnemployment();
      if (key === 'dividend') updateDividend();
    });
  });

  if ($('hi-mode')) {
    bind('hi-app', updateHealth);
    if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', updateHealth);
    else updateHealth();
  }
  if ($('ue-age')) {
    bind('ue-app', updateUnemployment);
    if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', updateUnemployment);
    else updateUnemployment();
  }
  if ($('dt-dividend')) {
    bind('dt-app', updateDividend);
    if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', updateDividend);
    else updateDividend();
  }

})(typeof window !== 'undefined' ? window : this);
