/*
 * 직장인·투자자 실무 계산기 — 12·13번째 계산기 (extra-app4.js)
 *   12) 투자 복리 계산기            → compound-interest.html  (window.WorkplaceCalcExtra4.calcCompoundInterest)
 *   13) 대출 이자·월 상환액 계산기   → loan-repayment.html       (window.WorkplaceCalcExtra4.calcLoanRepayment)
 *
 * 2026년 기준. 공식 출처는 각 페이지의 '계산 기준 · 출처 보기' 참고.
 *   - 투자 복리: 거치식·적립식·거치+적립 혼합, 연 수익률 프리셋(예·적금형 3.5% ~ 적극 성장형 10%),
 *     물가상승률 실질가치, 일반과세(15.4%) · ISA(비과세 200만 + 초과 9.9%) · 연금계좌(과세이연 → 5.5%) 비교,
 *     단리 기준선 대비 복리 효과. 메인 시각화는 연도별 세로 누적 막대 + 단리 기준선(SVG).
 *   - 대출 상환: 원리금균등 · 원금균등 · 만기일시 3가지 방식 비교, 거치기간(0~3년),
 *     월 실수령액 대비 상환 비중. 메인 시각화는 원금 vs 이자 SVG 도넛 + 연도별 월 상환액·잔액 추이 SVG.
 *
 * 구조
 *   1) RATES_2026 : rates-2026.js의 공통 기준(compound·loan 상수)
 *   2) 계산 코어   : DOM과 무관한 순수 함수 (window.WorkplaceCalcExtra4 로 노출 → 테스트 가능)
 *   3) UI 코드     : 페이지(body[data-tool])별 입력 이벤트·결과 렌더링 (브라우저에서만 실행)
 */
(function (global) {
  'use strict';

  /* ============================================================
     1. 2026년 기준값 — rates-2026.js의 공통 기준을 그대로 쓴다
     ============================================================ */
  if (!global.WORKPLACE_RATES_2026) {
    throw new Error('rates-2026.js를 먼저 불러와 주세요. (2026년 공통 기준값)');
  }
  var RATES_2026 = global.WORKPLACE_RATES_2026;
  var C = RATES_2026.compound;
  var L = RATES_2026.loan;

  /* ============================================================
     2. 공통 도우미
     ============================================================ */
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
  function formatInt(n) {
    var neg = n < 0;
    var s = String(Math.round(Math.abs(safeNumber(n, 0)))).replace(/\B(?=(\d{3})+(?!\d))/g, ',');
    return (neg ? '-' : '') + s;
  }
  function won(n) { return formatInt(n) + '원'; }
  function pct(ratio, digits) { return (ratio * 100).toFixed(digits === undefined ? 1 : digits) + '%'; }
  function sumBy(rows, key) {
    var s = 0;
    for (var i = 0; i < rows.length; i++) s += rows[i][key];
    return s;
  }
  // 차트 세로축 눈금: 4칸 기준으로 딱 떨어지는 최댓값(1·2·2.5·5·10 × 10^k)
  function niceAxisMax(value, divisions) {
    var d = divisions || 4;
    var v = safeNumber(value, 0);
    if (!(v > 0)) return d;
    var raw = v / d;
    var exp = Math.pow(10, Math.floor(Math.log(raw) / Math.LN10));
    var f = raw / exp;
    var nice = f <= 1 ? 1 : (f <= 2 ? 2 : (f <= 2.5 ? 2.5 : (f <= 5 ? 5 : 10)));
    return nice * exp * d;
  }
  // 축 눈금 라벨: 1억 이상은 '1.5억', 1만 이상은 '2,500만', 그 아래는 원 단위
  function axisLabel(value) {
    var v = safeNumber(value, 0);
    if (v === 0) return '0';
    if (Math.abs(v) >= 100000000) {
      var eok = Math.round(v / 10000000) / 10;
      return (Math.abs(eok % 1) < 1e-9 ? String(Math.round(eok)) : eok.toFixed(1)) + '억';
    }
    if (Math.abs(v) >= 10000) return formatInt(Math.round(v / 10000)) + '만';
    return formatInt(Math.round(v));
  }

  /* ============================================================
     3. 계산 코어 (순수 함수) — 투자 복리
     ============================================================ */

  // 연 수익률 r → 월 환산 수익률 (1+r)^(1/12) − 1 : 거치식은 정확히 (1+r)^년, 적립식은 같은 연 실효수익률로 월 복리
  function monthlyEquivalent(annualRate) {
    return annualRate > 0 ? Math.pow(1 + annualRate, 1 / 12) - 1 : 0;
  }

  // 매월 복리 시뮬레이션. annualTaxRate > 0 이면 해마다 그 해 수익에 세금을 떼어 낸다(일반과세 15.4%).
  function compoundSim(principal, monthly, years, rate, annualTaxRate) {
    var i = monthlyEquivalent(rate);
    var balance = principal;
    var contrib = principal;
    var totalTax = 0;
    var yearly = [];
    var y, m;
    for (y = 1; y <= years; y++) {
      var startBalance = balance;
      var yearContrib = 0;
      for (m = 0; m < 12; m++) {
        balance = balance * (1 + i);
        if (monthly > 0) { balance += monthly; contrib += monthly; yearContrib += monthly; }
      }
      var yearGain = balance - startBalance - yearContrib;
      if (annualTaxRate > 0 && yearGain > 0) {
        var tax = yearGain * annualTaxRate;
        balance -= tax;
        totalTax += tax;
      }
      yearly.push({ year: y, principal: contrib, value: balance });
    }
    return { yearly: yearly, final: balance, totalTax: totalTax, totalContrib: contrib };
  }

  // 복리 효과 없이 단리로만 불렸을 때의 비교 기준선(세전)
  //   거치식: P × (1 + r×y) / 적립식(매월 말 납입): M × (12y + r×y×(12y−1)/2)
  function simpleValue(principal, monthly, year, rate) {
    var months = year * 12;
    return principal * (1 + rate * year) + monthly * (months + rate * year * (months - 1) / 2);
  }

  function calcCompoundInterest(input) {
    input = input || {};
    var mode = input.mode === 'lump' || input.mode === 'monthly' || input.mode === 'both' ? input.mode : 'both';
    var principal = Math.max(0, safeNumber(input.principalWon, 0));
    var monthly = Math.max(0, safeNumber(input.monthlyWon, 0));
    var years = clamp(Math.round(safeNumber(input.years, 20)), 1, C.maxYears);
    var rate = clamp(safeNumber(input.rate, 0.075), 0, 0.5);
    var inflation = clamp(safeNumber(input.inflation, C.defaultInflation), 0, 0.2);
    var account = input.account === 'isa' || input.account === 'pension' ? input.account : 'general';

    var lump = (mode === 'lump' || mode === 'both') ? principal : 0;
    var monthlyApplied = (mode === 'monthly' || mode === 'both') ? monthly : 0;

    var gross = compoundSim(lump, monthlyApplied, years, rate, 0);          // 세전
    var general = compoundSim(lump, monthlyApplied, years, rate, C.taxRateGeneral); // 일반과세: 해마다 15.4% 원천징수

    var totalContrib = lump + monthlyApplied * 12 * years;
    var grossFinal = gross.final;
    var grossGain = Math.max(0, grossFinal - totalContrib);

    // ISA: 수익 중 비과세 한도(200만원) 초과분만 9.9% 분리과세
    var isaTaxable = Math.max(0, grossGain - C.isa.exemptGeneral);
    var isaTax = Math.round(isaTaxable * C.isa.excessRate);
    var isaNet = grossFinal - isaTax;

    // 연금계좌: 운용 중 과세 없음(과세이연) → 수령 시 운용수익에 연금소득세 5.5%(70세 미만 기준)
    var pensionTax = Math.round(grossGain * C.pensionAccount.taxRate);
    var pensionNet = grossFinal - pensionTax;

    var generalNet = general.final;
    var generalTax = Math.round(general.totalTax);

    var accounts = {
      general: { key: 'general', label: '일반과세', tax: generalTax, net: generalNet, saving: 0 },
      isa: { key: 'isa', label: 'ISA', tax: isaTax, net: isaNet, saving: Math.round(isaNet - generalNet) },
      pension: { key: 'pension', label: '연금계좌', tax: pensionTax, net: pensionNet, saving: Math.round(pensionNet - generalNet) }
    };
    var chosen = accounts[account];
    var netFinal = chosen.net;
    var totalTax = chosen.tax;

    var realValue = netFinal / Math.pow(1 + inflation, years);
    var multiple = totalContrib > 0 ? netFinal / totalContrib : 0;
    var gainRate = totalContrib > 0 ? (netFinal - totalContrib) / totalContrib : 0;
    var grossMultiple = totalContrib > 0 ? grossFinal / totalContrib : 0;
    var annualWithdraw = netFinal * C.withdrawalRate;
    var monthlyWithdraw = annualWithdraw / 12;

    var yearly = [];
    for (var idx = 0; idx < years; idx++) {
      var y = idx + 1;
      var contribY = gross.yearly[idx].principal;
      var grossY = gross.yearly[idx].value;
      var simpleY = simpleValue(lump, monthlyApplied, y, rate);
      var generalY = general.yearly[idx].value;
      var gainY = Math.max(0, grossY - contribY);
      var isaY = grossY - Math.round(Math.max(0, gainY - C.isa.exemptGeneral) * C.isa.excessRate);
      var pensionY = grossY - Math.round(gainY * C.pensionAccount.taxRate);
      yearly.push({
        year: y, principal: contribY, gross: grossY, simple: simpleY,
        general: generalY, isa: isaY, pension: pensionY, gain: grossY - contribY
      });
    }

    return {
      mode: mode, years: years, rate: rate, inflation: inflation, account: account,
      lump: lump, monthly: monthlyApplied, totalContrib: totalContrib,
      grossFinal: grossFinal, grossGain: grossGain, grossMultiple: grossMultiple,
      generalNet: generalNet, generalTax: generalTax,
      isaNet: isaNet, isaTax: isaTax, pensionNet: pensionNet, pensionTax: pensionTax,
      accounts: accounts, chosen: chosen, netFinal: netFinal, totalTax: totalTax,
      netGain: netFinal - totalContrib, multiple: multiple, gainRate: gainRate,
      realValue: realValue, inflationLoss: netFinal - realValue,
      annualWithdraw: annualWithdraw, monthlyWithdraw: monthlyWithdraw,
      yearly: yearly
    };
  }

  function buildCompoundViz(res) {
    var maxValue = 0;
    res.yearly.forEach(function (y) { maxValue = Math.max(maxValue, y.gross, y.simple); });
    var axisMax = niceAxisMax(maxValue, 4);
    var bars = res.yearly.map(function (y) {
      var total = y.gross;
      var change = Math.max(0, total - y.principal);
      return {
        year: y.year, label: y.year + '년',
        principal: y.principal, gain: change, total: total,
        ratio: maxValue > 0 ? total / maxValue : 0,
        axisRatio: axisMax > 0 ? total / axisMax : 0,
        principalShare: total > 0 ? y.principal / total : 0,
        gainShare: total > 0 ? change / total : 0
      };
    });
    var simpleLine = res.yearly.map(function (y) {
      return {
        year: y.year, value: y.simple,
        ratio: maxValue > 0 ? y.simple / maxValue : 0,
        axisRatio: axisMax > 0 ? y.simple / axisMax : 0
      };
    });
    // 단리 기준선과 복리 금액의 차이(최종 연도)
    var lastY = res.yearly[res.yearly.length - 1];
    var compoundAdvantage = lastY ? lastY.gross - lastY.simple : 0;

    var maxNet = Math.max(res.generalNet, res.isaNet, res.pensionNet, 1);
    var accounts = ['general', 'isa', 'pension'].map(function (k) {
      var a = res.accounts[k];
      return {
        key: k, label: a.label, tax: a.tax, net: a.net, saving: a.saving,
        picked: res.account === k,
        ratio: a.net / maxNet,
        savingRate: res.generalNet > 0 ? a.saving / res.generalNet : 0
      };
    });
    var bestSaving = 0;
    accounts.forEach(function (a) { bestSaving = Math.max(bestSaving, a.saving); });

    return {
      axisMax: axisMax, maxValue: maxValue, bars: bars, simpleLine: simpleLine,
      compoundAdvantage: compoundAdvantage,
      accounts: accounts, bestSaving: Math.round(bestSaving),
      inflation: {
        nominal: res.netFinal, real: res.realValue,
        ratio: res.netFinal > 0 ? res.realValue / res.netFinal : 0,
        loss: res.inflationLoss, rate: res.inflation
      },
      retirement: { annual: res.annualWithdraw, monthly: res.monthlyWithdraw, rate: C.withdrawalRate }
    };
  }

  /* ============================================================
     4. 계산 코어 (순수 함수) — 대출 이자·월 상환액
     ============================================================ */

  function amortize(principal, annualRate, years, graceYears, method) {
    var n = Math.max(1, Math.round(years * 12));
    var g = clamp(Math.round(graceYears * 12), 0, n - 1);   // 원금 상환 개월이 최소 1개월 남도록
    var m = n - g;
    var i = Math.max(0, annualRate) / 12;
    var A = 0;
    if (method === 'annuity') {
      A = m > 0 ? (i > 0 ? principal * i * Math.pow(1 + i, m) / (Math.pow(1 + i, m) - 1) : principal / m) : 0;
    }
    var eqPrincipal = method === 'equalPrincipal' ? principal / m : 0;
    var rows = [];
    var balance = principal;
    for (var k = 1; k <= n; k++) {
      var interest = balance * i;
      var principalPaid = 0;
      if (k <= g) {
        principalPaid = 0;                       // 거치기간: 이자만
      } else if (method === 'annuity') {
        principalPaid = A - interest;
        if (k === n) principalPaid = balance;    // 마지막 회차: 남은 원금 정리
      } else if (method === 'equalPrincipal') {
        principalPaid = k === n ? balance : Math.min(eqPrincipal, balance);
      } else {                                   // bullet (만기일시)
        principalPaid = k === n ? balance : 0;
      }
      var payment = principalPaid + interest;
      balance = Math.max(0, balance - principalPaid);
      rows.push({ month: k, payment: payment, principal: principalPaid, interest: interest, balance: balance });
    }
    var totalInterest = sumBy(rows, 'interest');
    var totalPrincipal = sumBy(rows, 'principal');
    var totalPayment = totalInterest + totalPrincipal;
    var yearly = [];
    var yCount = Math.ceil(n / 12);
    for (var y = 1; y <= yCount; y++) {
      var slice = rows.slice((y - 1) * 12, Math.min(y * 12, n));
      yearly.push({
        year: y,
        payment: sumBy(slice, 'payment'),
        principal: sumBy(slice, 'principal'),
        interest: sumBy(slice, 'interest'),
        balance: slice[slice.length - 1].balance
      });
    }
    return {
      key: method, n: n, graceMonths: g, repayMonths: m, monthlyRate: i,
      scheduledPayment: A,
      rows: rows, yearly: yearly,
      totalInterest: totalInterest, totalPrincipal: totalPrincipal, totalPayment: totalPayment,
      firstPayment: rows[0].payment, lastPayment: rows[n - 1].payment,
      graceMonthlyPayment: g > 0 ? rows[0].payment : 0
    };
  }

  var LOAN_LABELS = { annuity: '원리금균등상환', equalPrincipal: '원금균등상환', bullet: '만기일시상환' };
  var LOAN_SHORT = { annuity: '원리금균등', equalPrincipal: '원금균등', bullet: '만기일시' };

  function calcLoanRepayment(input) {
    input = input || {};
    var principal = Math.max(0, safeNumber(input.principalWon, 0));
    var rate = clamp(safeNumber(input.annualRate, 0.045), 0, 0.3);
    var years = clamp(Math.round(safeNumber(input.years, 30)), 1, L.maxYears);
    var graceYears = clamp(Math.round(safeNumber(input.graceYears, 0)), 0, Math.min(L.maxGraceYears, years - 1));
    var method = input.method === 'equalPrincipal' || input.method === 'bullet' ? input.method : 'annuity';
    var income = Math.max(0, safeNumber(input.monthlyIncomeWon, 0));

    var methods = {};
    L.methods.forEach(function (k) {
      methods[k] = amortize(principal, rate, years, graceYears, k);
      methods[k].label = LOAN_LABELS[k];
    });
    var selected = methods[method];

    var interests = L.methods.map(function (k) { return methods[k].totalInterest; });
    var maxInt = Math.max.apply(null, interests);
    var minInt = Math.min.apply(null, interests);
    L.methods.forEach(function (k) { methods[k].interestDiffFromMax = maxInt - methods[k].totalInterest; });
    var minKey = L.methods[0];
    L.methods.forEach(function (k) { if (methods[k].totalInterest < methods[minKey].totalInterest) minKey = k; });

    // 거치기간 때문에 늘어난 이자 (같은 방식·거치 0년과 비교)
    var noGrace = graceYears > 0 ? amortize(principal, rate, years, 0, method) : selected;
    var graceExtraInterest = selected.totalInterest - noGrace.totalInterest;

    var incomeRatio = income > 0 ? selected.firstPayment / income : 0;

    return {
      principal: principal, annualRate: rate, years: years, graceYears: graceYears, method: method,
      graceMonths: selected.graceMonths, repayMonths: selected.repayMonths, monthlyRate: selected.monthlyRate,
      methods: methods, selected: selected, labels: LOAN_LABELS, shortLabels: LOAN_SHORT,
      totalInterest: selected.totalInterest, totalPayment: selected.totalPayment,
      firstPayment: selected.firstPayment, lastPayment: selected.lastPayment,
      graceMonthlyPayment: selected.graceMonthlyPayment,
      graceExtraInterest: graceExtraInterest,
      interestDiffMax: maxInt - selected.totalInterest,
      bestMethod: minKey, bestInterest: minInt, worstMethod: L.methods[0],
      income: income, incomeRatio: incomeRatio,
      incomeWarn: income > 0 && incomeRatio > L.incomeRatioWarn,
      summaryRows: selected.rows.slice(0, L.summaryRows),
      yearly: selected.yearly
    };
  }

  function buildLoanViz(res) {
    var principal = res.principal;
    var interest = res.totalInterest;
    var total = principal + interest;
    var donut = {
      principal: principal, interest: interest, total: total,
      principalRatio: total > 0 ? principal / total : 0,
      interestRatio: total > 0 ? interest / total : 0
    };

    // 연도별 '월평균 상환액' 추이 — 만기일시는 매월 이자만(마지막 달 원금 전액은 표·안내로)
    function lineOf(key) {
      return res.methods[key].yearly.map(function (yr) {
        var monthly = key === 'bullet' ? yr.interest / 12 : yr.payment / 12;
        return Math.round(monthly);
      });
    }
    var lines = { annuity: lineOf('annuity'), equalPrincipal: lineOf('equalPrincipal'), bullet: lineOf('bullet') };
    var lineMax = 0;
    Object.keys(lines).forEach(function (k) {
      lines[k].forEach(function (v) { lineMax = Math.max(lineMax, v); });
    });

    // 선택한 방식의 연말 잔여 원금 (0년차 = 대출금)
    var balance = [Math.round(principal)];
    res.yearly.forEach(function (yr) { balance.push(Math.round(yr.balance)); });
    var balanceMax = Math.max.apply(null, balance.concat([1]));

    var maxFirst = 0, maxInterest = 0;
    L.methods.forEach(function (k) {
      maxFirst = Math.max(maxFirst, res.methods[k].firstPayment);
      maxInterest = Math.max(maxInterest, res.methods[k].totalInterest);
    });
    var methods = L.methods.map(function (k) {
      var m = res.methods[k];
      return {
        key: k, label: m.label, short: LOAN_SHORT[k], picked: res.method === k,
        firstPayment: Math.round(m.firstPayment), lastPayment: Math.round(m.lastPayment),
        totalInterest: Math.round(m.totalInterest), totalPayment: Math.round(m.totalPayment),
        interestDiffFromMax: Math.round(m.interestDiffFromMax),
        firstRatio: maxFirst > 0 ? m.firstPayment / maxFirst : 0,
        interestRatio: maxInterest > 0 ? m.totalInterest / maxInterest : 0
      };
    });

    var incomeRows = L.methods.map(function (k) {
      var m = res.methods[k];
      return {
        key: k, label: LOAN_SHORT[k], firstPayment: Math.round(m.firstPayment),
        ratio: res.income > 0 ? m.firstPayment / res.income : 0
      };
    });

    return {
      donut: donut,
      lines: lines, lineMax: lineMax,
      balance: balance, balanceMax: balanceMax,
      methods: methods,
      income: { income: res.income, ratio: res.incomeRatio, warn: res.incomeWarn, rows: incomeRows, warnLine: L.incomeRatioWarn }
    };
  }

  /* ============================================================
     5. 코어 노출 (UI가 없는 테스트 환경에서는 여기서 종료)
     ============================================================ */
  var Core = {
    RATES_2026: RATES_2026,
    toWon: toWon, formatInt: formatInt, won: won, pct: pct, axisLabel: axisLabel, niceAxisMax: niceAxisMax,
    monthlyEquivalent: monthlyEquivalent,
    compoundSim: compoundSim, simpleValue: simpleValue,
    calcCompoundInterest: calcCompoundInterest, buildCompoundViz: buildCompoundViz,
    amortize: amortize, calcLoanRepayment: calcLoanRepayment, buildLoanViz: buildLoanViz
  };
  global.WorkplaceCalcExtra4 = Core;

  if (typeof document === 'undefined') return;

  /* ============================================================
     6. 공통 UI 도우미
     ============================================================ */
  function $(id) { return document.getElementById(id); }
  function setText(id, text) { var el = $(id); if (el) el.textContent = text; }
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
  function syncPresetChips(targetId) {
    var el = $(targetId);
    var chips = document.querySelectorAll('.preset-chip[data-preset-target="' + targetId + '"]');
    Array.prototype.slice.call(chips).forEach(function (chip) {
      var v = chip.getAttribute('data-preset-value');
      var raw = (el && el.value !== null && el.value !== undefined) ? String(el.value).replace(/,/g, '').trim() : '';
      var on = !!el && v !== null && raw !== '' && String(Number(raw)) === String(Number(v));
      chip.classList.toggle('is-active', on);
      chip.setAttribute('aria-pressed', on ? 'true' : 'false');
    });
  }
  function xLabelIndices(n, maxLabels) {
    var out = [];
    if (n <= 0) return out;
    if (n <= maxLabels) { for (var i = 0; i < n; i++) out.push(i); return out; }
    out.push(0);
    var step = Math.ceil((n - 1) / (maxLabels - 1));
    for (var k = step; k < n - 1; k += step) out.push(k);
    out.push(n - 1);
    return out;
  }

  /* ============================================================
     7. SVG 차트 (데이터 → 문자열)
     ============================================================ */

  // 7-1. 투자 복리: 연도별 세로 누적 막대(원금 아래 + 복리수익 위) + 단리 기준선(점선)
  function renderCompoundChart(viz) {
    var W = 480, H = 250, Lp = 48, Rp = 12, Tp = 14, Bp = 30;
    var pw = W - Lp - Rp, ph = H - Tp - Bp;
    var max = viz.axisMax > 0 ? viz.axisMax : 1;
    var n = viz.bars.length;
    var slot = pw / n;
    var bw = Math.max(4, Math.min(22, slot * 0.62));
    var parts = [];
    var t, y, val;
    for (t = 0; t <= 4; t++) {
      val = max * t / 4;
      y = Tp + ph - ph * t / 4;
      parts.push('<line x1="' + Lp + '" y1="' + y.toFixed(1) + '" x2="' + (W - Rp) + '" y2="' + y.toFixed(1) + '" class="svg-grid' + (t === 0 ? ' svg-grid-base' : '') + '"/>');
      parts.push('<text x="' + (Lp - 6) + '" y="' + (y + 4).toFixed(1) + '" text-anchor="end" class="svg-axis-label">' + esc(axisLabel(val)) + '</text>');
    }
    viz.bars.forEach(function (b, i) {
      if (!(b.total > 0)) return;
      var cx = Lp + slot * (i + 0.5);
      var totalH = ph * (b.total / max);
      var pH = totalH * b.principalShare;
      var gH = totalH - pH;
      var x = cx - bw / 2;
      if (pH > 0) {
        parts.push('<rect x="' + x.toFixed(1) + '" y="' + (Tp + ph - pH).toFixed(1) + '" width="' + bw.toFixed(1) + '" height="' + pH.toFixed(1) + '" rx="2" class="svg-bar-principal"><title>' + b.year + '년 원금 ' + esc(won(Math.round(b.principal))) + '</title></rect>');
      }
      if (gH > 0.4) {
        parts.push('<rect x="' + x.toFixed(1) + '" y="' + (Tp + ph - totalH).toFixed(1) + '" width="' + bw.toFixed(1) + '" height="' + Math.min(gH, pH > 0 ? gH : totalH).toFixed(1) + '" rx="2" class="svg-bar-gain"><title>' + b.year + '년 복리 수익 ' + esc(won(Math.round(b.gain))) + '</title></rect>');
      }
    });
    // 단리 기준선 (점선)
    var simplePts = viz.simpleLine.map(function (p, i) {
      var cx = Lp + slot * (i + 0.5);
      var cy = Tp + ph - ph * (p.value / max);
      return cx.toFixed(1) + ',' + cy.toFixed(1);
    }).join(' ');
    if (viz.bars.length > 0) {
      parts.push('<polyline points="' + simplePts + '" class="svg-line-simple"/>');
    }
    // x축 라벨 (최대 6개)
    var labelIdx = xLabelIndices(n, 6);
    labelIdx.forEach(function (i) {
      var cx = Lp + slot * (i + 0.5);
      parts.push('<text x="' + cx.toFixed(1) + '" y="' + (H - 10) + '" text-anchor="middle" class="svg-axis-label">' + viz.bars[i].year + '년</text>');
    });
    return '<svg class="svg-chart svg-chart-compound" viewBox="0 0 ' + W + ' ' + H + '" role="img" aria-label="연도별 원금과 복리 수익 누적 막대, 단리 기준선 비교">' + parts.join('') + '</svg>';
  }

  // 7-2. 대출: 월평균 상환액 3가지 방식 비교 꺾은선(SVG)
  function renderLoanPaymentChart(viz) {
    var W = 480, H = 250, Lp = 48, Rp = 12, Tp = 14, Bp = 30;
    var pw = W - Lp - Rp, ph = H - Tp - Bp;
    var max = niceAxisMax(viz.lineMax, 4);
    var n = viz.lines.annuity.length;
    var parts = [];
    var t, y, val;
    for (t = 0; t <= 4; t++) {
      val = max * t / 4;
      y = Tp + ph - ph * t / 4;
      parts.push('<line x1="' + Lp + '" y1="' + y.toFixed(1) + '" x2="' + (W - Rp) + '" y2="' + y.toFixed(1) + '" class="svg-grid' + (t === 0 ? ' svg-grid-base' : '') + '"/>');
      parts.push('<text x="' + (Lp - 6) + '" y="' + (y + 4).toFixed(1) + '" text-anchor="end" class="svg-axis-label">' + esc(axisLabel(val)) + '</text>');
    }
    function xOf(i) { return n > 1 ? Lp + pw * (i / (n - 1)) : Lp + pw / 2; }
    function yOf(v) { return Tp + ph - ph * (max > 0 ? v / max : 0); }
    function polyline(arr, cls) {
      if (!arr.length) return '';
      var pts = arr.map(function (v, i) { return xOf(i).toFixed(1) + ',' + yOf(v).toFixed(1); }).join(' ');
      return '<polyline points="' + pts + '" class="' + cls + '"/>';
    }
    parts.push(polyline(viz.lines.bullet, 'svg-line svg-line-bullet'));
    parts.push(polyline(viz.lines.equalPrincipal, 'svg-line svg-line-equal'));
    parts.push(polyline(viz.lines.annuity, 'svg-line svg-line-annuity'));
    // 시작·끝 점 표시
    ['annuity', 'equalPrincipal'].forEach(function (k) {
      var arr = viz.lines[k];
      if (!arr.length) return;
      var cls = k === 'annuity' ? 'svg-dot-annuity' : 'svg-dot-equal';
      parts.push('<circle cx="' + xOf(0).toFixed(1) + '" cy="' + yOf(arr[0]).toFixed(1) + '" r="3.2" class="' + cls + '"/>');
      parts.push('<circle cx="' + xOf(arr.length - 1).toFixed(1) + '" cy="' + yOf(arr[arr.length - 1]).toFixed(1) + '" r="3.2" class="' + cls + '"/>');
    });
    var labelIdx = xLabelIndices(n, 6);
    labelIdx.forEach(function (i) {
      parts.push('<text x="' + xOf(i).toFixed(1) + '" y="' + (H - 10) + '" text-anchor="middle" class="svg-axis-label">' + (i + 1) + '년</text>');
    });
    return '<svg class="svg-chart svg-chart-loan" viewBox="0 0 ' + W + ' ' + H + '" role="img" aria-label="연도별 월 평균 상환액: 원리금균등 수평선, 원금균등 우하향선, 만기일시 이자선 비교">' + parts.join('') + '</svg>';
  }

  // 7-3. 대출: 선택한 방식의 연말 잔여 원금 영역 차트(SVG)
  function renderLoanBalanceChart(viz) {
    var W = 480, H = 220, Lp = 48, Rp = 12, Tp = 14, Bp = 30;
    var pw = W - Lp - Rp, ph = H - Tp - Bp;
    var max = niceAxisMax(viz.balanceMax, 4);
    var arr = viz.balance;
    var n = arr.length; // 0년차 포함 → n = years + 1
    var parts = [];
    var t, y, val;
    for (t = 0; t <= 4; t++) {
      val = max * t / 4;
      y = Tp + ph - ph * t / 4;
      parts.push('<line x1="' + Lp + '" y1="' + y.toFixed(1) + '" x2="' + (W - Rp) + '" y2="' + y.toFixed(1) + '" class="svg-grid' + (t === 0 ? ' svg-grid-base' : '') + '"/>');
      parts.push('<text x="' + (Lp - 6) + '" y="' + (y + 4).toFixed(1) + '" text-anchor="end" class="svg-axis-label">' + esc(axisLabel(val)) + '</text>');
    }
    function xOf(i) { return n > 1 ? Lp + pw * (i / (n - 1)) : Lp + pw / 2; }
    function yOf(v) { return Tp + ph - ph * (max > 0 ? v / max : 0); }
    if (n > 0) {
      var linePts = arr.map(function (v, i) { return xOf(i).toFixed(1) + ',' + yOf(v).toFixed(1); }).join(' ');
      var areaPath = 'M ' + xOf(0).toFixed(1) + ' ' + (Tp + ph).toFixed(1) +
        ' L ' + arr.map(function (v, i) { return xOf(i).toFixed(1) + ' ' + yOf(v).toFixed(1); }).join(' L ') +
        ' L ' + xOf(n - 1).toFixed(1) + ' ' + (Tp + ph).toFixed(1) + ' Z';
      parts.push('<path d="' + areaPath + '" class="svg-area-balance"/>');
      parts.push('<polyline points="' + linePts + '" class="svg-line svg-line-balance"/>');
      parts.push('<circle cx="' + xOf(0).toFixed(1) + '" cy="' + yOf(arr[0]).toFixed(1) + '" r="3.2" class="svg-dot-balance"/>');
      parts.push('<circle cx="' + xOf(n - 1).toFixed(1) + '" cy="' + yOf(arr[n - 1]).toFixed(1) + '" r="3.2" class="svg-dot-balance"/>');
    }
    var idxs = xLabelIndices(n, 6);
    idxs.forEach(function (i) {
      parts.push('<text x="' + xOf(i).toFixed(1) + '" y="' + (H - 10) + '" text-anchor="middle" class="svg-axis-label">' + i + '년</text>');
    });
    return '<svg class="svg-chart svg-chart-balance" viewBox="0 0 ' + W + ' ' + H + '" role="img" aria-label="연말 잔여 원금 추이 영역 차트">' + parts.join('') + '</svg>';
  }

  /* ============================================================
     8. 12번째 계산기 — 투자 복리 UI (compound-interest.html)
     ============================================================ */
  var CI_DEFAULTS = {
    'ci-mode': 'both', 'ci-principal': '1000', 'ci-monthly': '100', 'ci-years': '20',
    'ci-rate': '7.5', 'ci-inflation': '2.5', 'ci-account': 'general'
  };

  function buildCompoundGuide(res, viz) {
    var g = [];
    if (res.totalContrib <= 0) {
      return [{ cls: 'guide-info', title: '투자금액을 입력해 주세요', text: '거치식은 목돈을, 적립식은 매월 납입액을 넣으면 복리로 얼마나 불어나는지 바로 계산됩니다.' }];
    }
    if (res.mode === 'lump') {
      g.push({ cls: 'guide-good', title: res.years + '년 뒤 세전 ' + won(Math.round(res.grossFinal)) + ' — 원금의 ' + res.grossMultiple.toFixed(1) + '배', text: '원금 ' + won(res.totalContrib) + '에 복리 수익 ' + won(Math.round(res.grossGain)) + '이 붙습니다. 복리 효과만큼 단리 기준선(' + won(Math.round(res.yearly[res.yearly.length - 1].simple)) + ')보다 ' + won(Math.round(viz.compoundAdvantage)) + ' 더 많습니다.' });
    } else {
      g.push({ cls: 'guide-good', title: res.years + '년 뒤 세전 ' + won(Math.round(res.grossFinal)) + ' — 원금의 ' + res.grossMultiple.toFixed(1) + '배', text: '낸 돈 ' + won(res.totalContrib) + '이 복리 수익 ' + won(Math.round(res.grossGain)) + '으로 불어납니다. 같은 기간 단리 기준선보다 ' + won(Math.round(viz.compoundAdvantage)) + ' 더 많습니다.' });
    }
    var isaSaving = res.accounts.isa.saving;
    var penSaving = res.accounts.pension.saving;
    if (res.account === 'general') {
      if (isaSaving > 0) {
        g.push({ cls: 'guide-info', title: 'ISA로 굴리면 일반과세보다 ' + won(isaSaving) + ' 더 받습니다', text: 'ISA는 수익 200만원까지 비과세, 초과분만 9.9%로 떼 어 세후 ' + won(Math.round(res.isaNet)) + '이 됩니다. 연금계좌(과세이연)로 굴리면 세후 ' + won(Math.round(res.pensionNet)) + '입니다.' });
      } else {
        g.push({ cls: 'guide-info', title: '이 조건에서는 절세계좌와 일반과세 차이가 거의 없습니다', text: 'ISA 비과세 한도(200만원) 안이라면 ISA가 유리하고, 수익이 커질수록 절세계좌 효과가 커집니다.' });
      }
    } else if (res.account === 'isa') {
      g.push({ cls: 'guide-info', title: 'ISA 세후 ' + won(Math.round(res.isaNet)) + ' — 일반과세보다 ' + won(Math.max(0, isaSaving)) + ' 절약', text: 'ISA는 수익 200만원까지 비과세, 초과분만 9.9% 분리과세입니다(연 납입 2,000만원·총 1억원 한도, 3년 만기).' });
    } else {
      g.push({ cls: 'guide-info', title: '연금계좌 세후 ' + won(Math.round(res.pensionNet)) + ' — 일반과세보다 ' + won(Math.max(0, penSaving)) + ' 절약', text: '운용 중 세금을 미뤄 복리로 키우고 연금으로 받을 때 운용수익에 연금소득세 5.5%(70세 미만)를 냅니다. 세액공제 받은 납입액은 원금도 과세 대상입니다.' });
    }
    if (res.inflation > 0) {
      g.push({ cls: 'guide-info', title: '물가 ' + pct(res.inflation, 1) + '를 빼면 오늘 돈 가치로는 ' + won(Math.round(res.realValue)), text: '세후 ' + won(Math.round(res.netFinal)) + '원에서 물가 상승분 ' + won(Math.round(res.inflationLoss)) + '을(를) 빼면 오늘 기준 구매력은 약 ' + won(Math.round(res.realValue)) + '입니다.' });
    } else {
      g.push({ cls: 'guide-info', title: '물가상승률 0% — 오늘 돈 가치와 같은 ' + won(Math.round(res.netFinal)), text: '물가상승률을 2.5% 등으로 넣으면 세후 금액이 오늘 돈 가치로 얼마인지 함께 보여 줍니다.' });
    }
    g.push({ cls: 'guide-info', title: '노후에 연 ' + pct(C.withdrawalRate, 0) + '씩 나눠 받으면 월 ' + won(Math.round(res.monthlyWithdraw)) + '꼴', text: '연 4% 인출 가정(연 ' + won(Math.round(res.annualWithdraw)) + ')입니다. 국민연금·퇴직연금과 함께 ' + '노후 연금 수령·절세 설계 계산기에서 확인해 보세요.' });
    if (res.rate >= 0.08) {
      g.push({ cls: 'guide-warn', title: '연 ' + pct(res.rate, 1) + ' 수익률은 가정값입니다', text: '수익률이 높을수록 변동성과 원금 손실 가능성도 커집니다. 세금·수수료를 반영한 실제 수익률은 더 낮을 수 있습니다.' });
    }
    return g;
  }

  function renderCompoundAccounts(viz) {
    var cards = viz.accounts.map(function (a) {
      var rateNote = a.key === 'general' ? '이자·배당세 15.4%' : (a.key === 'isa' ? '비과세 200만 + 초과 9.9%' : '과세이연 → 수령 시 5.5%');
      var badge = a.key === 'general' ? '기준' : (a.saving > 0 ? '+' + won(a.saving) : (a.saving < 0 ? won(a.saving) : '차이 없음'));
      return '<div class="kpi-card' + (a.picked ? ' is-picked' : '') + '" data-kpi="' + a.key + '">' +
        '<span class="kpi-k">' + esc(a.label) + '<small>' + esc(rateNote) + '</small></span>' +
        '<strong class="kpi-v">' + won(Math.round(a.net)) + '</strong>' +
        '<span class="kpi-sub">세금 ' + won(a.tax) + '</span>' +
        '<span class="kpi-badge">' + badge + '</span>' +
        '</div>';
    }).join('');
    var best = viz.accounts.slice().sort(function (x, y) { return y.net - x.net; })[0];
    var summary;
    if (viz.bestSaving > 0) {
      summary = '<p class="kpi-summary">가장 유리한 계좌는 <b>' + esc(best.label) + '</b> — 일반과세보다 <b>' + won(viz.bestSaving) + '</b> 더 받습니다.</p>';
    } else {
      summary = '<p class="kpi-summary">세금을 떼기 전 금액이 0원이거나 차이가 없습니다.</p>';
    }
    return '<div class="kpi-grid kpi-grid--3">' + cards + '</div>' + summary;
  }

  function updateCompound() {
    var res = calcCompoundInterest({
      mode: ($('ci-mode') && $('ci-mode').value) || 'both',
      principalWon: toWon(readNum('ci-principal', 0)),
      monthlyWon: toWon(readNum('ci-monthly', 0)),
      years: readNum('ci-years', 20),
      rate: readNum('ci-rate', 7.5) / 100,
      inflation: readNum('ci-inflation', 2.5) / 100,
      account: ($('ci-account') && $('ci-account').value) || 'general'
    });

    var pf = $('ci-principal-field'); if (pf) pf.hidden = (res.mode === 'monthly');
    var mf = $('ci-monthly-field'); if (mf) mf.hidden = (res.mode === 'lump');

    setText('ci-final', won(Math.round(res.netFinal)));
    setText('ci-final-sub', res.totalContrib > 0
      ? '세전 ' + won(Math.round(res.grossFinal)) + ' − 세금 ' + won(res.totalTax) + ' · 원금 ' + won(res.totalContrib) + ' · 세후 수익 ' + won(Math.round(res.netGain))
      : '투자금액을 입력하면 복리로 불어난 세후 금액이 표시됩니다.');
    var badge = $('ci-badge');
    if (badge) badge.textContent = res.totalContrib > 0 ? '원금의 ' + res.multiple.toFixed(1) + '배' : '입력 대기';

    $('ci-snapshot').innerHTML =
      '<span>원금 <b>' + won(res.totalContrib) + '</b></span>' +
      '<span>세전 평가액 <b>' + won(Math.round(res.grossFinal)) + '</b></span>' +
      '<span>세금 <b>' + won(res.totalTax) + '</b></span>' +
      '<span>세후 <b>' + won(Math.round(res.netFinal)) + '</b></span>' +
      '<span>실질가치 <b>' + won(Math.round(res.realValue)) + '</b></span>';

    var viz = buildCompoundViz(res);
    $('ci-chart').innerHTML = renderCompoundChart(viz);
    setText('ci-chart-note', res.years + '년 동안 원금(아래)과 복리 수익(위)이 쌓이는 모습입니다. 점선은 같은 조건의 단리 기준선(' + won(Math.round(res.yearly[res.yearly.length - 1].simple)) + ')이고, ' + res.years + '년 차 복리는 단리보다 ' + won(Math.round(viz.compoundAdvantage)) + ' 많습니다. 차트는 세금 공제 전 기준입니다.');

    $('ci-accounts').innerHTML = renderCompoundAccounts(viz);
    setText('ci-account-note', '선택한 계좌: ' + res.chosen.label + ' · 세후 ' + won(Math.round(res.netFinal)) + ' (세금 ' + won(res.totalTax) + '). 일반과세는 해마다 15.4% 원천징수, ISA는 수익 200만원까지 비과세 후 초과분 9.9%, 연금계좌는 과세이연 후 수령 시 5.5% 가정입니다.');

    $('ci-inflation-card').innerHTML =
      '<div class="kpi-grid kpi-grid--2">' +
        '<div class="kpi-card"><span class="kpi-k">명목 가치<small>' + res.years + '년 뒤 세후</small></span><strong class="kpi-v">' + won(Math.round(res.netFinal)) + '</strong><span class="kpi-sub">표에 보이는 금액</span></div>' +
        '<div class="kpi-card"><span class="kpi-k">실질 가치<small>오늘 돈 기준 · 물가 ' + pct(res.inflation, 1) + '</small></span><strong class="kpi-v">' + won(Math.round(res.realValue)) + '</strong><span class="kpi-sub">물가에 깎인 금액 ' + won(Math.round(res.inflationLoss)) + '</span></div>' +
      '</div>' +
      '<p class="kpi-summary">물가가 해마다 ' + pct(res.inflation, 1) + ' 오른다고 보면, ' + res.years + '년 뒤 ' + won(Math.round(res.netFinal)) + '은 오늘의 ' + won(Math.round(res.realValue)) + '과 비슷한 구매력입니다.</p>';

    $('ci-retire').innerHTML =
      '<div class="kpi-grid kpi-grid--2">' +
        '<div class="kpi-card"><span class="kpi-k">노후 월 인출 참고액<small>연 ' + pct(C.withdrawalRate, 0) + ' 인출 가정</small></span><strong class="kpi-v">' + won(Math.round(res.monthlyWithdraw)) + '</strong><span class="kpi-sub">연 ' + won(Math.round(res.annualWithdraw)) + ' · 원금은 남겨 두는 계산</span></div>' +
        '<div class="kpi-card kpi-card--links"><span class="kpi-k">이어서 확인하세요</span>' +
          '<a class="kpi-link" href="pension-plan">노후 연금 수령·절세 설계 →</a>' +
          '<a class="kpi-link" href="./#pension">연금저축·IRP 세액공제 →</a>' +
          '<a class="kpi-link" href="dividend-tax">배당소득세 계산기 →</a>' +
        '</div>' +
      '</div>';

    $('ci-guide').innerHTML = buildCompoundGuide(res, viz).map(function (item) {
      return '<div class="guide-item ' + item.cls + '"><span class="guide-title">' + esc(item.title) + '</span><span class="guide-text">' + esc(item.text) + '</span></div>';
    }).join('');

    $('ci-breakdown').innerHTML = kvHtml([
      { k: '투자 유형', v: res.mode === 'lump' ? '거치식' : (res.mode === 'monthly' ? '적립식' : '거치+적립 혼합') },
      { k: '거치 원금', v: won(res.lump) },
      { k: '월 적립액 × ' + (res.years * 12) + '개월', v: won(res.monthly * 12 * res.years) },
      { k: '총 납입 원금', v: won(res.totalContrib), cls: 'is-total' },
      { k: '연 수익률', v: pct(res.rate, 1) + ' (월 환산 ' + pct(monthlyEquivalent(res.rate), 3) + ')' },
      { k: '세전 최종 금액', v: won(Math.round(res.grossFinal)) },
      { k: '세전 복리 수익', v: won(Math.round(res.grossGain)) },
      { k: '단리 기준선 (세전)', v: won(Math.round(res.yearly[res.yearly.length - 1].simple)) },
      { k: '일반과세 세후 (15.4%)', v: won(Math.round(res.generalNet)), sub: '세금 ' + won(res.generalTax) },
      { k: 'ISA 세후', v: won(Math.round(res.isaNet)), sub: '세금 ' + won(res.isaTax) },
      { k: '연금계좌 세후', v: won(Math.round(res.pensionNet)), sub: '세금 ' + won(res.pensionTax) },
      { k: '적용 계좌 세후', v: won(Math.round(res.netFinal)), sub: res.chosen.label + ' · 세금 ' + won(res.totalTax), cls: 'is-total' },
      { k: '실질 가치 (물가 ' + pct(res.inflation, 1) + ')', v: won(Math.round(res.realValue)) },
      { k: '노후 월 인출 참고 (연 ' + pct(C.withdrawalRate, 0) + ')', v: won(Math.round(res.monthlyWithdraw)) }
    ]);

    var warns = [];
    if (res.rate >= 0.08) warns.push('연 ' + pct(res.rate, 1) + '는 높은 수익률 가정입니다. 실제 수익률은 시장 상황에 따라 크게 달라지고 원금 손실이 날 수 있습니다.');
    if (res.mode !== 'lump' && res.monthly * 12 * res.years > C.isa.totalLimit && res.account === 'isa') warns.push('ISA 납입 한도(총 1억원)를 넘습니다. 이 계산은 한도를 넘는 납입도 ISA 과세로 단순화했으니 한도 안에서만 ISA를 쓰세요.');
    if (res.mode !== 'lump' && res.monthly * 12 > C.isa.annualLimit && res.account === 'isa') warns.push('ISA 연 납입 한도는 2,000만원입니다(월 약 166만원).');
    setWarning('ci-warning', warns);

    $('ci-note').innerHTML =
      '• <strong>복리</strong> = 번 이자·수익을 다시 굴려 원금과 함께 불어나는 것. <strong>단리</strong> = 원금에만 이자가 붙는 것(점선 기준).<br>' +
      '• 적립식은 매월 말 납입, 연 수익률을 월 수익률 (1+r)^(1/12)−1로 환산한 월 복리입니다. 세금·수수료 전 수익률을 그대로 넣었으니 실제 수익률은 더 낮을 수 있습니다.<br>' +
      '• <strong>ISA</strong>는 연 납입 2,000만원·총 1억원·3년 만기이고, 비과세 한도(일반형 200만원)는 여기서 한 번만 적용했습니다. <strong>연금계좌</strong>는 세액공제 받은 납입액이면 원금도 과세 대상입니다.<br>' +
      '• 일반과세는 해마다 이자·배당소득세 15.4%(소득세 14% + 지방소득세 1.4%)를 떼고 다시 굴린다고 가정했습니다. 국내 상장주식 매매차익 등 과세 방식이 다른 상품은 다릅니다.';

    ['ci-mode', 'ci-principal', 'ci-monthly', 'ci-years', 'ci-rate', 'ci-inflation', 'ci-account'].forEach(syncPresetChips);
  }

  function initCompound() {
    var app = $('ci-app');
    if (!app) return;
    bind('ci-app', updateCompound);
    Array.prototype.slice.call(document.querySelectorAll('[data-reset]')).forEach(function (btn) {
      btn.addEventListener('click', function () {
        Object.keys(CI_DEFAULTS).forEach(function (id) {
          var el = $(id);
          if (el) el.value = CI_DEFAULTS[id];
        });
        updateCompound();
      });
    });
    Array.prototype.slice.call(document.querySelectorAll('.preset-chip')).forEach(function (chip) {
      chip.addEventListener('click', function () {
        var targetId = chip.getAttribute('data-preset-target');
        var value = chip.getAttribute('data-preset-value');
        var el = targetId ? $(targetId) : null;
        if (el && value !== null) {
          el.value = value;
          updateCompound();
        }
      });
    });
    updateCompound();
  }

  /* ============================================================
     9. 13번째 계산기 — 대출 이자·월 상환액 UI (loan-repayment.html)
     ============================================================ */
  var LR_DEFAULTS = {
    'lr-principal': '30000', 'lr-rate': '4.5', 'lr-years': '30',
    'lr-grace': '0', 'lr-method': 'annuity', 'lr-income': '600'
  };

  function buildLoanGuide(res, viz) {
    var g = [];
    if (res.principal <= 0) {
      return [{ cls: 'guide-info', title: '대출 금액을 입력해 주세요', text: '대출 금액·이자율·기간을 넣으면 3가지 상환 방식의 월 납부액과 총 이자를 한눈에 비교해 드립니다.' }];
    }
    g.push({
      cls: 'guide-good',
      title: res.labels[res.method] + ': 첫 달 ' + won(Math.round(res.firstPayment)) + ' · 마지막 달 ' + won(Math.round(res.lastPayment)),
      text: '총 이자 ' + won(Math.round(res.totalInterest)) + ', 총 상환액 ' + won(Math.round(res.totalPayment)) + '입니다. (대출금 ' + won(res.principal) + ')' + (res.graceYears > 0 ? ' 거치기간 ' + res.graceYears + '년 동안은 이자만 ' + won(Math.round(res.graceMonthlyPayment)) + '씩 냅니다.' : '')
    });
    var best = res.methods[res.bestMethod];
    var worst = res.methods[res.worstMethod];
    if (res.method !== res.bestMethod) {
      g.push({
        cls: 'guide-info',
        title: res.shortLabels[res.bestMethod] + '으로 바꾸면 총 이자가 ' + won(Math.round(res.selected.totalInterest - best.totalInterest)) + ' 줄어듭니다',
        text: '같은 조건에서 ' + res.labels[res.bestMethod] + ' 총 이자 ' + won(Math.round(best.totalInterest)) + ' · ' + res.labels[res.method] + ' ' + won(Math.round(res.totalInterest)) + '입니다. 대신 첫 달 납부액은 ' + res.labels[res.bestMethod] + '이 ' + won(Math.round(best.firstPayment)) + '으로 더 큽니다.'
      });
    } else {
      g.push({
        cls: 'guide-info',
        title: res.labels[res.method] + '이 3가지 방식 중 총 이자가 가장 적습니다',
        text: '총 이자 ' + won(Math.round(best.totalInterest)) + '으로, 만기일시상환(' + won(Math.round(worst.totalInterest)) + ')보다 ' + won(Math.round(worst.totalInterest - best.totalInterest)) + ' 적습니다. 대신 첫 달 납부액이 ' + won(Math.round(best.firstPayment)) + '으로 가장 부담이 큽니다.'
      });
    }
    if (res.graceYears > 0) {
      g.push({
        cls: 'guide-warn',
        title: '거치기간 ' + res.graceYears + '년이라 총 이자가 ' + won(Math.round(res.graceExtraInterest)) + ' 늘어납니다',
        text: '거치기간에는 원금이 줄지 않아 같은 기간 이자를 더 냅니다. 거치기간을 줄이거나 없앨 수 있다면 총 이자를 아낄 수 있습니다.'
      });
    }
    if (res.income > 0) {
      g.push({
        cls: res.incomeWarn ? 'guide-warn' : 'guide-info',
        title: '월 실수령 ' + won(res.income) + ' 중 첫 달 상환액이 ' + pct(res.incomeRatio, 1) + (res.incomeWarn ? ' — 부담이 큰 편입니다' : ' — 무리 없는 범위입니다'),
        text: (res.incomeWarn ? '월 실수령액의 30%를 넘으면 생활비·비상금 여유가 줄어듭니다. 기간을 늘리거나 금액을 줄이는 방법을 함께 따져 보세요.' : '참고 기준(월 실수령액의 30%) 이하입니다.') + ' 실제 심사 기준은 금융회사·규제에 따라 다릅니다.'
      });
    }
    g.push({
      cls: 'guide-info',
      title: '이자율이 1%p 오르면 총 이자가 약 ' + won(Math.round(calcLoanRepayment({
        principalWon: res.principal, annualRate: res.annualRate + 0.01, years: res.years,
        graceYears: res.graceYears, method: res.method, monthlyIncomeWon: 0
      }).totalInterest - res.totalInterest)) + ' 늘어납니다',
      text: '변동금리 대출이라면 금리가 오를 때를 대비해 미리 계산해 보세요. 중도상환수수료·인지세·근저당 설정비는 포함하지 않았습니다.'
    });
    return g;
  }

  function renderLoanMethodTable(viz) {
    var rows = viz.methods;
    var head = '<tr><th scope="col">구분</th>' + rows.map(function (m) {
      return '<th scope="col"' + (m.picked ? ' class="is-picked"' : '') + '>' + esc(m.label) + (m.picked ? ' <span class="pick-tag">선택</span>' : '') + '</th>';
    }).join('') + '</tr>';
    function row(label, fn, cls) {
      return '<tr' + (cls ? ' class="' + cls + '"' : '') + '><th scope="row">' + label + '</th>' + rows.map(function (m) {
        return '<td' + (m.picked ? ' class="is-picked"' : '') + '>' + fn(m) + '</td>';
      }).join('') + '</tr>';
    }
    var body =
      row('첫 달 납부액', function (m) { return '<b>' + won(m.firstPayment) + '</b>'; }) +
      row('마지막 달 납부액', function (m) { return won(m.lastPayment); }) +
      row('총 이자', function (m) { return '<b>' + won(m.totalInterest) + '</b>'; }) +
      row('총 상환액', function (m) { return won(m.totalPayment); }) +
      row('총 이자 차이 (가장 비싼 방식 대비)', function (m) { return m.interestDiffFromMax > 0 ? '−' + won(m.interestDiffFromMax) : '기준'; }, 'row-diff');
    return '<div class="table-scroll"><table class="cmp-table"><caption>3가지 상환 방식 한눈에 비교</caption><thead>' + head + '</thead><tbody>' + body + '</tbody></table></div>';
  }

  function renderLoanSchedule(res) {
    var rows = res.summaryRows.map(function (r) {
      return '<tr><td>' + r.month + '회차</td><td>' + won(Math.round(r.payment)) + '</td><td>' + won(Math.round(r.principal)) + '</td><td>' + won(Math.round(r.interest)) + '</td><td>' + won(Math.round(r.balance)) + '</td></tr>';
    }).join('');
    return '<div class="table-scroll"><table class="sched-table"><caption>초기 ' + res.summaryRows.length + '회차 상환 내역 (' + res.labels[res.method] + ')</caption>' +
      '<thead><tr><th scope="col">회차</th><th scope="col">납부액</th><th scope="col">원금</th><th scope="col">이자</th><th scope="col">남은 원금</th></tr></thead>' +
      '<tbody>' + rows + '</tbody></table></div>';
  }

  function updateLoan() {
    var res = calcLoanRepayment({
      principalWon: toWon(readNum('lr-principal', 0)),
      annualRate: readNum('lr-rate', 4.5) / 100,
      years: readNum('lr-years', 30),
      graceYears: readNum('lr-grace', 0),
      method: ($('lr-method') && $('lr-method').value) || 'annuity',
      monthlyIncomeWon: toWon(readNum('lr-income', 600))
    });
    var viz = buildLoanViz(res);

    setText('lr-payment', won(Math.round(res.firstPayment)));
    setText('lr-payment-sub', res.principal > 0
      ? res.labels[res.method] + ' · 첫 달 원금 ' + won(Math.round(res.selected.rows[0].principal)) + ' + 이자 ' + won(Math.round(res.selected.rows[0].interest)) +
        ' · ' + res.years + '년(' + res.selected.n + '개월)' + (res.graceYears > 0 ? ' · 거치 ' + res.graceYears + '년' : '')
      : '대출 금액을 입력하면 월 상환액과 총 이자가 표시됩니다.');
    var badge = $('lr-badge');
    if (badge) badge.textContent = res.labels[res.method];

    $('lr-snapshot').innerHTML =
      '<span>대출금 <b>' + won(res.principal) + '</b></span>' +
      '<span>총 이자 <b>' + won(Math.round(res.totalInterest)) + '</b></span>' +
      '<span>총 상환액 <b>' + won(Math.round(res.totalPayment)) + '</b></span>' +
      '<span>첫 달 <b>' + won(Math.round(res.firstPayment)) + '</b></span>' +
      '<span>마지막 달 <b>' + won(Math.round(res.lastPayment)) + '</b></span>';

    /* --- 도넛 차트: 원금 vs 총 이자 --- */
    var d = viz.donut;
    var CIRC = 2 * Math.PI * 72;
    var pLen = CIRC * d.principalRatio;
    var iLen = CIRC * d.interestRatio;
    var arcP = $('lr-arc-principal');
    var arcI = $('lr-arc-interest');
    if (arcP) {
      arcP.setAttribute('stroke-dasharray', pLen.toFixed(2) + ' ' + CIRC.toFixed(2));
      arcP.setAttribute('stroke-dashoffset', '0');
    }
    if (arcI) {
      arcI.setAttribute('stroke-dasharray', iLen.toFixed(2) + ' ' + CIRC.toFixed(2));
      arcI.setAttribute('stroke-dashoffset', (-pLen).toFixed(2));
    }
    setText('lr-donut-pct', res.principal > 0 ? pct(d.interestRatio, 1) : '0%');
    setText('lr-donut-badge', res.principal > 0 ? '이자 비중 ' + pct(d.interestRatio, 1) : '이자 비중');
    $('lr-donut-legend').innerHTML =
      '<li><i class="dot dot-principal"></i><span class="dl-name">대출 원금</span> <b>' + won(Math.round(d.principal)) + '</b> <em>' + pct(d.principalRatio, 1) + '</em></li>' +
      '<li><i class="dot dot-interest"></i><span class="dl-name">총 이자</span> <b>' + won(Math.round(d.interest)) + '</b> <em>' + pct(d.interestRatio, 1) + '</em></li>';
    setText('lr-donut-note', res.principal > 0
      ? '갚는 돈 ' + won(Math.round(d.total)) + ' 중 이자가 ' + won(Math.round(d.interest)) + '(' + pct(d.interestRatio, 1) + ')입니다. 원금의 ' + (d.principal > 0 ? (d.interest / d.principal).toFixed(2) : '0') + '배에 해당합니다.'
      : '대출 금액을 입력하면 원금과 이자의 비중이 표시됩니다.');

    /* --- 연도별 월 상환액 추이 (3방식) --- */
    $('lr-payment-chart').innerHTML = renderLoanPaymentChart(viz);
    setText('lr-payment-note', '연도별 월평균 납부액입니다. 원리금균등(파랑)은 매달 같은 금액, 원금균등(주황)은 원금을 똑같이 나눠 갚아 점점 줄어들고, 만기일시(회색 점선)는 매달 이자만 내다 마지막 달에 원금을 전액 갚습니다.');

    /* --- 연말 잔여 원금 영역 차트 --- */
    $('lr-balance-chart').innerHTML = renderLoanBalanceChart(viz);
    setText('lr-balance-note', res.labels[res.method] + ' 기준 연말에 남은 원금입니다. 0년차 ' + won(res.principal) + '에서 시작해 ' + res.years + '년차에 0원이 됩니다.');

    /* --- 3방식 비교 표 --- */
    $('lr-method-table').innerHTML = renderLoanMethodTable(viz);

    /* --- 초기 회차 요약표 --- */
    $('lr-schedule').innerHTML = renderLoanSchedule(res);

    /* --- 월 실수령액 대비 상환 비중 --- */
    var inc = viz.income;
    var ratioRows = inc.rows.map(function (r) {
      return '<li' + (r.key === res.method ? ' class="is-picked"' : '') + '><span>' + esc(r.label) + '</span><b>' + won(r.firstPayment) + '</b><em>' + (res.income > 0 ? pct(r.ratio, 1) : '—') + '</em></li>';
    }).join('');
    $('lr-income-card').innerHTML =
      '<div class="income-kpi">' +
        '<div><span class="kpi-k">월 실수령액 대비 첫 달 상환액</span><strong class="kpi-v" id="lr-income-pct">' + (res.income > 0 ? pct(res.incomeRatio, 1) : '—') + '</strong>' +
        '<span class="kpi-sub">월 실수령 ' + won(res.income) + ' · 첫 달 ' + won(Math.round(res.firstPayment)) + (res.incomeWarn ? ' · 참고 기준 30% 초과' : ' · 참고 기준 30% 이하') + '</span></div>' +
      '</div>' +
      '<ul class="ratio-list">' + ratioRows + '</ul>' +
      '<p class="viz-note">연봉 실수령액 계산기에서 실제 월 실수령액을 확인해 넣어 보세요. <a href="./#salary">연봉 실수령액 계산기 →</a> (참고 기준 30%는 일반적인 가계 판단 예시이며, 금융회사 심사 기준은 다릅니다.)</p>';

    $('lr-guide').innerHTML = buildLoanGuide(res, viz).map(function (item) {
      return '<div class="guide-item ' + item.cls + '"><span class="guide-title">' + esc(item.title) + '</span><span class="guide-text">' + esc(item.text) + '</span></div>';
    }).join('');

    $('lr-breakdown').innerHTML = kvHtml([
      { k: '대출 금액', v: won(res.principal) },
      { k: '연 이자율', v: pct(res.annualRate, 2) + ' (월 ' + pct(res.monthlyRate, 3) + ')' },
      { k: '대출 기간', v: res.years + '년 (' + (res.years * 12) + '개월)' },
      { k: '거치기간', v: res.graceYears > 0 ? res.graceYears + '년 (' + res.graceMonths + '개월) · 원금 상환 ' + res.repayMonths + '개월' : '없음' },
      { k: '상환 방식', v: res.labels[res.method] },
      { k: '첫 달 납부액', v: won(Math.round(res.firstPayment)) },
      { k: '마지막 달 납부액', v: won(Math.round(res.lastPayment)) },
      { k: '총 이자', v: won(Math.round(res.totalInterest)), cls: 'is-total' },
      { k: '총 상환액', v: won(Math.round(res.totalPayment)), cls: 'is-total' },
      { k: '원리금균등 총 이자', v: won(Math.round(res.methods.annuity.totalInterest)) },
      { k: '원금균등 총 이자', v: won(Math.round(res.methods.equalPrincipal.totalInterest)) },
      { k: '만기일시 총 이자', v: won(Math.round(res.methods.bullet.totalInterest)) },
      { k: '거치기간 때문에 늘어난 이자', v: res.graceYears > 0 ? won(Math.round(res.graceExtraInterest)) : '0원' }
    ]);

    var warns = [];
    if (res.incomeWarn) warns.push('첫 달 상환액이 월 실수령액의 ' + pct(res.incomeRatio, 1) + '로 참고 기준(30%)을 넘습니다.');
    if (res.graceYears > 0) warns.push('거치기간 ' + res.graceYears + '년 동안은 원금이 줄지 않아 총 이자가 ' + won(Math.round(res.graceExtraInterest)) + ' 늘어납니다.');
    if (res.annualRate >= 0.07) warns.push('연 ' + pct(res.annualRate, 1) + '은 높은 금리입니다. 변동금리라면 금리가 더 오를 때의 부담도 따져 보세요.');
    setWarning('lr-warning', warns);

    $('lr-note').innerHTML =
      '• <strong>원리금균등상환</strong> = 매달 원금+이자를 같은 금액으로 내는 방식(초기엔 이자 비중이 큼). <strong>원금균등상환</strong> = 원금을 똑같이 나눠 갚아 월 납부액이 점점 줄어드는 방식(총 이자 적음). <strong>만기일시상환</strong> = 만기까지 이자만 내고 원금은 마지막에 한 번에 갚는 방식(총 이자 가장 많음).<br>' +
      '• <strong>거치기간</strong> = 원금은 갚지 않고 이자만 내는 기간입니다. 이 기간엔 원금이 줄지 않아 이자가 더 붙습니다.<br>' +
      '• 이자율은 시장 금리에 따라 달라지는 입력값이고, 계산은 매월 복리(연 이자율 ÷ 12) 기준입니다. 변동금리 인상, 중도상환수수료, 인지세·근저당 설정비·보험료 등은 포함하지 않았습니다.<br>' +
      '• 원 단위 반올림은 표시할 때만 적용했으므로 실제 금융회사 상환 스케줄과 1원 단위로 다를 수 있습니다.';
  }

  function initLoan() {
    var app = $('lr-app');
    if (!app) return;
    bind('lr-app', updateLoan);
    Array.prototype.slice.call(document.querySelectorAll('[data-reset]')).forEach(function (btn) {
      btn.addEventListener('click', function () {
        Object.keys(LR_DEFAULTS).forEach(function (id) {
          var el = $(id);
          if (el) el.value = LR_DEFAULTS[id];
        });
        updateLoan();
      });
    });
    Array.prototype.slice.call(document.querySelectorAll('.preset-chip')).forEach(function (chip) {
      chip.addEventListener('click', function () {
        var targetId = chip.getAttribute('data-preset-target');
        var value = chip.getAttribute('data-preset-value');
        var el = targetId ? $(targetId) : null;
        if (el && value !== null) {
          el.value = value;
          updateLoan();
        }
      });
    });
    updateLoan();
  }

  /* ============================================================
     10. 페이지 판별 후 초기화
     ============================================================ */
  var TOOL_ID = (document.body && document.body.getAttribute) ? document.body.getAttribute('data-tool') : null;
  if (TOOL_ID === 'compound-interest') initCompound();
  else if (TOOL_ID === 'loan-repayment') initLoan();

})(typeof window !== 'undefined' ? window : this);
