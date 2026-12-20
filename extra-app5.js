/*
 * 직장인·투자자 실무 계산기 — 14·15번째 계산기 (extra-app5.js)
 *   14) 해외주식 양도소득세·손익통산 계산기 → overseas-stock-tax.html (window.WorkplaceCalcExtra5.calcOverseasStockTax)
 *   15) 중개형 ISA 절세 비교 계산기          → isa-tax.html            (window.WorkplaceCalcExtra5.calcIsaTax)
 *
 * 2026년 기준. 공식 출처는 각 페이지의 '계산 기준 · 출처 보기' 참고.
 *   - 해외주식 양도소득세: 같은 해 이익·손실 통산, 매매 수수료(필요경비) 차감, 기본공제 250만원,
 *     세율 22%(양도소득세 20% + 지방소득세 2%), 손익통산 전/후 세액 비교와 절세 효과,
 *     공제 250만원·손실 통산 구간 시각화(SVG), 다음 해 5월 1~31일 확정신고·가산세 안내.
 *   - 중개형 ISA: 일반계좌 15.4%(소득세 14% + 지방소득세 1.4%) vs ISA(일반형 비과세 200만원 /
 *     서민·농어민형 400만원 + 초과분 9.9% 분리과세, 계좌 내 손익통산),
 *     만기 후 60일 이내 연금계좌 전환 시 전환금액의 10%(최대 300만원) 추가 세액공제(16.5% / 13.2%).
 *
 * 구조
 *   1) RATES_2026 : rates-2026.js의 공통 기준(overseasStock·isa 상수)
 *   2) 계산 코어   : DOM과 무관한 순수 함수 (window.WorkplaceCalcExtra5 로 노출 → 테스트 가능)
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
  var O = RATES_2026.overseasStock;
  var I = RATES_2026.isa;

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
     3. 계산 코어 (순수 함수) — 해외주식 양도소득세
     ============================================================ */
  function overseasTaxOf(base) {
    var incomeTax = Math.round(base * O.incomeTaxRate);
    var localTax = Math.round(incomeTax * O.localRate);
    return { base: base, incomeTax: incomeTax, localTax: localTax, tax: incomeTax + localTax };
  }

  function calcOverseasStockTax(input) {
    input = input || {};
    var profit = Math.max(0, safeNumber(input.profitWon, 0));
    var loss = Math.max(0, safeNumber(input.lossWon, 0));
    var fee = Math.max(0, safeNumber(input.feeWon, 0));

    // 수수료(필요경비)를 차감한 양도차익
    var gainAfterFee = Math.max(0, profit - fee);
    // 같은 해 손실 통산 (이익 − 수수료 − 손실, 0 미만은 0)
    var lossUsed = Math.min(loss, gainAfterFee);
    var unusedLoss = Math.max(0, loss - lossUsed);
    var netGain = Math.max(0, gainAfterFee - lossUsed);
    // 기본공제 250만원 (양도차익에서 차감, 남는 공제는 이월되지 않음)
    var deduction = Math.min(O.basicDeduction, netGain);
    var unusedDeduction = Math.max(0, O.basicDeduction - deduction);
    var taxBase = Math.max(0, netGain - O.basicDeduction);
    var taxBaseBefore = Math.max(0, gainAfterFee - O.basicDeduction);

    var after = overseasTaxOf(taxBase);
    var before = overseasTaxOf(taxBaseBefore);
    var saving = before.tax - after.tax;
    var savingRate = before.tax > 0 ? saving / before.tax : 0;
    var effectiveRate = gainAfterFee > 0 ? after.tax / gainAfterFee : 0;

    return {
      profit: profit, loss: loss, fee: fee,
      gainAfterFee: gainAfterFee, lossUsed: lossUsed, unusedLoss: unusedLoss,
      netGain: netGain, deduction: deduction, unusedDeduction: unusedDeduction,
      taxBase: taxBase, taxBaseBefore: taxBaseBefore,
      after: after, before: before,
      taxAfter: after.tax, taxBefore: before.tax,
      saving: saving, savingRate: savingRate, effectiveRate: effectiveRate,
      rate: O.taxRate, basicDeduction: O.basicDeduction
    };
  }

  function buildOverseasViz(res) {
    var chartMax = niceAxisMax(Math.max(res.taxBefore, res.taxAfter, 1), 4);
    var bars = [
      { key: 'before', label: '손익통산 전', tax: res.taxBefore, ratio: res.taxBefore / chartMax },
      { key: 'after', label: '손익통산 후', tax: res.taxAfter, ratio: res.taxAfter / chartMax }
    ];
    // 이익 실현 금액의 배분: 수수료 → 손실 통산 → 기본공제 250만원 → 과세표준
    var parts = [
      { key: 'fee', label: '수수료·제비용', value: res.fee, ratio: res.profit > 0 ? res.fee / res.profit : 0 },
      { key: 'loss', label: '손실 통산', value: res.lossUsed, ratio: res.profit > 0 ? res.lossUsed / res.profit : 0 },
      { key: 'deduction', label: '기본공제 250만원', value: res.deduction, ratio: res.profit > 0 ? res.deduction / res.profit : 0 },
      { key: 'taxbase', label: '과세표준 (22%)', value: res.taxBase, ratio: res.profit > 0 ? res.taxBase / res.profit : 0 }
    ];
    return {
      chartMax: chartMax, bars: bars, parts: parts,
      saving: res.saving, savingRate: res.savingRate,
      deduction: res.deduction, taxBase: res.taxBase,
      taxBefore: res.taxBefore, taxAfter: res.taxAfter
    };
  }

  /* ============================================================
     4. 계산 코어 (순수 함수) — 중개형 ISA 절세 비교
     ============================================================ */
  function generalAccountTaxOf(base) {
    var incomeTax = Math.round(base * I.generalTaxRate);
    var localTax = Math.round(incomeTax * I.localOnIncome);
    return { base: base, incomeTax: incomeTax, localTax: localTax, tax: incomeTax + localTax };
  }

  function normalizePensionRate(rate) {
    var r = Number(rate);
    if (!isFinite(r)) return I.pensionRateLow;
    if (r > 1) r = r / 100;
    return Math.abs(r - I.pensionRateHigh) < 1e-9 ? I.pensionRateHigh : I.pensionRateLow;
  }

  function calcIsaTax(input) {
    input = input || {};
    var isaType = input.isaType === 'low' ? 'low' : 'general';
    var profit = Math.max(0, safeNumber(input.profitWon, 0));
    var loss = Math.max(0, safeNumber(input.lossWon, 0));
    var conversionRaw = Math.max(0, safeNumber(input.conversionWon, 0));
    var conversionMax = I.conversionCap / I.conversionDeductionRate;   // 3,000만원
    var conversion = Math.min(conversionRaw, conversionMax);
    var conversionOver = conversionRaw > conversionMax;
    var pensionRate = normalizePensionRate(input.pensionRate);

    var exempt = isaType === 'low' ? I.exemptLow : I.exemptGeneral;
    var typeLabel = isaType === 'low' ? '서민·농어민형 (비과세 400만원)' : '일반형 (비과세 200만원)';

    // ISA: 계좌 내 손익통산 후 순이익에만 과세
    var lossUsed = Math.min(loss, profit);
    var unusedLoss = Math.max(0, loss - lossUsed);
    var netGain = Math.max(0, profit - lossUsed);
    var exemptApplied = Math.min(netGain, exempt);
    var taxableIsa = Math.max(0, netGain - exempt);
    var isaTax = Math.round(taxableIsa * I.excessRate);
    var isaEffectiveRate = netGain > 0 ? isaTax / netGain : 0;

    // 일반계좌: 배당·이자·국내상장 해외ETF 매매차익 15.4% (손익통산 없음, 원천징수로 종결)
    var general = generalAccountTaxOf(profit);
    var generalTax = general.tax;
    var generalEffectiveRate = profit > 0 ? generalTax / profit : 0;

    var isaSaving = generalTax - isaTax;
    var isaSavingRate = generalTax > 0 ? isaSaving / generalTax : 0;

    // 만기 후 60일 이내 연금계좌 전환: 전환금액의 10% (최대 300만원) 추가 세액공제
    var conversionBase = Math.min(conversion * I.conversionDeductionRate, I.conversionCap);
    var conversionCredit = Math.round(conversionBase * pensionRate);

    var totalBenefit = isaSaving + conversionCredit;
    var totalBenefitRate = generalTax > 0 ? totalBenefit / generalTax : 0;

    return {
      isaType: isaType, typeLabel: typeLabel, exempt: exempt,
      profit: profit, loss: loss, lossUsed: lossUsed, unusedLoss: unusedLoss,
      netGain: netGain, exemptApplied: exemptApplied, taxableIsa: taxableIsa,
      isaTax: isaTax, isaEffectiveRate: isaEffectiveRate,
      general: general, generalTax: generalTax, generalEffectiveRate: generalEffectiveRate,
      isaSaving: isaSaving, isaSavingRate: isaSavingRate,
      conversionRaw: conversionRaw, conversion: conversion, conversionOver: conversionOver,
      conversionBase: conversionBase, pensionRate: pensionRate, conversionCredit: conversionCredit,
      totalBenefit: totalBenefit, totalBenefitRate: totalBenefitRate,
      comprehensiveWarn: profit > I.financialThreshold
    };
  }

  function buildIsaViz(res) {
    var chartMax = niceAxisMax(Math.max(res.generalTax, res.isaTax, res.conversionCredit, 1), 4);
    var bars = [
      { key: 'general', label: '일반계좌 세금', short: '일반계좌', value: res.generalTax, ratio: res.generalTax / chartMax },
      { key: 'isa', label: 'ISA 세금', short: 'ISA', value: res.isaTax, ratio: res.isaTax / chartMax },
      { key: 'pension', label: '연금 전환 세액공제', short: '연금 전환', value: res.conversionCredit, ratio: res.conversionCredit / chartMax }
    ];
    // 계좌 안 수익 배분: 손실 통산 → 비과세 한도 → 9.9% 과세
    var parts = [
      { key: 'loss', label: '손실 통산', value: res.lossUsed, ratio: res.profit > 0 ? res.lossUsed / res.profit : 0 },
      { key: 'exempt', label: '비과세 한도', value: res.exemptApplied, ratio: res.profit > 0 ? res.exemptApplied / res.profit : 0 },
      { key: 'taxable', label: '9.9% 분리과세', value: res.taxableIsa, ratio: res.profit > 0 ? res.taxableIsa / res.profit : 0 }
    ];
    return {
      chartMax: chartMax, bars: bars, parts: parts,
      generalTax: res.generalTax, isaTax: res.isaTax,
      isaSaving: res.isaSaving, isaSavingRate: res.isaSavingRate,
      conversionCredit: res.conversionCredit, conversionBase: res.conversionBase,
      totalBenefit: res.totalBenefit, totalBenefitRate: res.totalBenefitRate
    };
  }

  /* ============================================================
     5. 코어 노출 (UI가 없는 테스트 환경에서는 여기서 종료)
     ============================================================ */
  var Core = {
    RATES_2026: RATES_2026,
    toWon: toWon, formatInt: formatInt, won: won, pct: pct, axisLabel: axisLabel, niceAxisMax: niceAxisMax,
    overseasTaxOf: overseasTaxOf, calcOverseasStockTax: calcOverseasStockTax, buildOverseasViz: buildOverseasViz,
    generalAccountTaxOf: generalAccountTaxOf, calcIsaTax: calcIsaTax, buildIsaViz: buildIsaViz
  };
  global.WorkplaceCalcExtra5 = Core;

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

  /* ============================================================
     7. SVG 차트 (데이터 → 문자열)
     ============================================================ */

  // 7-1. 해외주식: 손익통산 전·후 세액 세로 막대 비교
  function renderOverseasChart(viz) {
    var W = 480, H = 248, Lp = 58, Rp = 16, Tp = 30, Bp = 34;
    var pw = W - Lp - Rp, ph = H - Tp - Bp;
    var max = viz.chartMax > 0 ? viz.chartMax : 1;
    var parts = [];
    var t, y, val;
    for (t = 0; t <= 4; t++) {
      val = max * t / 4;
      y = Tp + ph - ph * t / 4;
      parts.push('<line x1="' + Lp + '" y1="' + y.toFixed(1) + '" x2="' + (W - Rp) + '" y2="' + y.toFixed(1) + '" class="svg-grid' + (t === 0 ? ' svg-grid-base' : '') + '"/>');
      parts.push('<text x="' + (Lp - 6) + '" y="' + (y + 4).toFixed(1) + '" text-anchor="end" class="svg-axis-label">' + esc(axisLabel(val)) + '</text>');
    }
    // 상단 주석: 기본공제 250만원 반영 · 절세 효과
    parts.push('<text x="' + Lp + '" y="14" text-anchor="start" class="svg-annot">기본공제 250만원 반영 · 22% 세율</text>');
    if (viz.saving > 0) {
      parts.push('<text x="' + (W - Rp) + '" y="14" text-anchor="end" class="svg-annot-save">손익통산 절세 −' + esc(won(viz.saving)) + '</text>');
    }
    var slot = pw / 2;
    var bw = Math.min(78, slot * 0.46);
    viz.bars.forEach(function (b, i) {
      var cx = Lp + slot * (i + 0.5);
      var h = ph * b.ratio;
      var x = cx - bw / 2;
      var cls = b.key === 'before' ? 'svg-bar-before' : 'svg-bar-after';
      if (h > 0.4) {
        parts.push('<rect x="' + x.toFixed(1) + '" y="' + (Tp + ph - h).toFixed(1) + '" width="' + bw.toFixed(1) + '" height="' + h.toFixed(1) + '" rx="4" class="' + cls + '"><title>' + esc(b.label) + ' ' + esc(won(b.tax)) + '</title></rect>');
      }
      parts.push('<text x="' + cx.toFixed(1) + '" y="' + (Tp + ph - h - 7).toFixed(1) + '" text-anchor="middle" class="svg-bar-value">' + esc(won(b.tax)) + '</text>');
      parts.push('<text x="' + cx.toFixed(1) + '" y="' + (H - 12) + '" text-anchor="middle" class="svg-axis-label">' + esc(b.label) + '</text>');
    });
    // 통산 전후 세액 사이에 절세 화살표(점선)
    if (viz.saving > 0) {
      var h0 = ph * viz.bars[0].ratio, h1 = ph * viz.bars[1].ratio;
      var x0 = Lp + slot * 0.5 + bw / 2 + 6, x1 = Lp + slot * 1.5 - bw / 2 - 6;
      parts.push('<line x1="' + x0.toFixed(1) + '" y1="' + (Tp + ph - h0).toFixed(1) + '" x2="' + x1.toFixed(1) + '" y2="' + (Tp + ph - h1).toFixed(1) + '" class="svg-link-save"/>');
    }
    return '<svg class="svg-chart svg-chart-overseas" viewBox="0 0 ' + W + ' ' + H + '" role="img" aria-label="손익통산 전과 후의 해외주식 양도소득세 비교 막대 차트">' + parts.join('') + '</svg>';
  }

  // 7-2. 해외주식: 이익 금액의 배분 막대 (수수료 → 손실 통산 → 기본공제 250만원 → 과세표준)
  function renderOverseasAllocation(viz) {
    var W = 480, H = 66, Lp = 4, Rp = 4, Tp = 10, bh = 26;
    var pw = W - Lp - Rp;
    var parts = [];
    parts.push('<rect x="' + Lp + '" y="' + Tp + '" width="' + pw + '" height="' + bh + '" rx="6" class="svg-alloc-track"/>');
    if (viz.parts.some(function (p) { return p.value > 0; })) {
      var x = Lp;
      viz.parts.forEach(function (p) {
        var w = pw * p.ratio;
        if (w > 0.3) {
          parts.push('<rect x="' + x.toFixed(1) + '" y="' + Tp + '" width="' + w.toFixed(1) + '" height="' + bh + '" rx="3" class="svg-alloc-' + p.key + '"><title>' + esc(p.label) + ' ' + esc(won(p.value)) + '</title></rect>');
          if (w > 46) {
            parts.push('<text x="' + (x + w / 2).toFixed(1) + '" y="' + (Tp + bh / 2 + 4.5).toFixed(1) + '" text-anchor="middle" class="svg-alloc-label">' + esc(pct(p.ratio, 0)) + '</text>');
          }
        }
        x += w;
      });
    }
    parts.push('<text x="' + Lp + '" y="' + (H - 12) + '" text-anchor="start" class="svg-annot">이익 실현 금액의 배분 — 수수료 · 손실 통산 · 기본공제 250만원 · 과세표준</text>');
    return '<svg class="svg-chart svg-chart-alloc" viewBox="0 0 ' + W + ' ' + H + '" role="img" aria-label="이익 실현 금액에서 수수료, 손실 통산, 기본공제 250만원, 과세표준으로 나뉘는 비율 막대">' + parts.join('') + '</svg>';
  }

  // 7-3. ISA: 일반계좌 세금 · ISA 세금 · 연금 전환 세액공제 가로 막대 비교
  function renderIsaChart(viz) {
    var W = 480, H = 206, Lp = 96, Rp = 82, Tp = 14, rowH = 48, bh = 24;
    var pw = W - Lp - Rp;
    var max = viz.chartMax > 0 ? viz.chartMax : 1;
    var parts = [];
    var t;
    for (t = 0; t <= 4; t++) {
      var x = Lp + pw * t / 4;
      parts.push('<line x1="' + x.toFixed(1) + '" y1="' + Tp + '" x2="' + x.toFixed(1) + '" y2="' + (Tp + rowH * 3 - 12) + '" class="svg-grid' + (t === 0 ? ' svg-grid-base' : '') + '"/>');
      parts.push('<text x="' + x.toFixed(1) + '" y="' + (H - 10) + '" text-anchor="middle" class="svg-axis-label">' + esc(axisLabel(max * t / 4)) + '</text>');
    }
    viz.bars.forEach(function (b, i) {
      var y = Tp + rowH * i;
      var w = pw * b.ratio;
      parts.push('<text x="' + (Lp - 8) + '" y="' + (y + bh / 2 + 4).toFixed(1) + '" text-anchor="end" class="svg-hlabel">' + esc(b.label) + '</text>');
      parts.push('<rect x="' + Lp + '" y="' + y + '" width="' + pw + '" height="' + bh + '" rx="5" class="svg-alloc-track"/>');
      if (w > 0.4) {
        parts.push('<rect x="' + Lp + '" y="' + y + '" width="' + w.toFixed(1) + '" height="' + bh + '" rx="5" class="svg-hbar-' + b.key + '"><title>' + esc(b.label) + ' ' + esc(won(b.value)) + '</title></rect>');
      }
      var vx = Math.min(Lp + w + 6, W - Rp + 4);
      parts.push('<text x="' + vx.toFixed(1) + '" y="' + (y + bh / 2 + 4).toFixed(1) + '" text-anchor="start" class="svg-bar-value">' + esc(won(b.value)) + '</text>');
    });
    return '<svg class="svg-chart svg-chart-isa" viewBox="0 0 ' + W + ' ' + H + '" role="img" aria-label="일반계좌 세금, ISA 세금, 연금계좌 전환 추가 세액공제 비교 가로 막대 차트">' + parts.join('') + '</svg>';
  }

  // 7-4. ISA: 계좌 안 수익의 배분 (손실 통산 → 비과세 한도 → 9.9% 분리과세)
  function renderIsaAllocation(viz) {
    var W = 480, H = 66, Lp = 4, Rp = 4, Tp = 10, bh = 26;
    var pw = W - Lp - Rp;
    var parts = [];
    parts.push('<rect x="' + Lp + '" y="' + Tp + '" width="' + pw + '" height="' + bh + '" rx="6" class="svg-alloc-track"/>');
    if (viz.parts.some(function (p) { return p.value > 0; })) {
      var x = Lp;
      viz.parts.forEach(function (p) {
        var w = pw * p.ratio;
        if (w > 0.3) {
          parts.push('<rect x="' + x.toFixed(1) + '" y="' + Tp + '" width="' + w.toFixed(1) + '" height="' + bh + '" rx="3" class="svg-alloc-isa-' + p.key + '"><title>' + esc(p.label) + ' ' + esc(won(p.value)) + '</title></rect>');
          if (w > 46) {
            parts.push('<text x="' + (x + w / 2).toFixed(1) + '" y="' + (Tp + bh / 2 + 4.5).toFixed(1) + '" text-anchor="middle" class="svg-alloc-label">' + esc(pct(p.ratio, 0)) + '</text>');
          }
        }
        x += w;
      });
    }
    parts.push('<text x="' + Lp + '" y="' + (H - 12) + '" text-anchor="start" class="svg-annot">계좌 안 수익의 배분 — 손익통산 · 비과세 한도 · 9.9% 분리과세</text>');
    return '<svg class="svg-chart svg-chart-alloc" viewBox="0 0 ' + W + ' ' + H + '" role="img" aria-label="ISA 계좌 안 수익에서 손실 통산, 비과세 한도, 9.9% 분리과세로 나뉘는 비율 막대">' + parts.join('') + '</svg>';
  }

  /* ============================================================
     8. 14번째 계산기 — 해외주식 양도소득세 UI (overseas-stock-tax.html)
     ============================================================ */
  var OS_DEFAULTS = { 'os-profit': '1,000', 'os-loss': '200', 'os-fee': '0' };

  function buildOverseasGuide(res) {
    var g = [];
    if (res.profit <= 0) {
      return [{ cls: 'guide-info', title: '이익 실현 금액을 입력해 주세요', text: '같은 해 해외주식 매도로 실현한 이익과 손실, 매매 수수료를 넣으면 손익통산 후 예상 세액과 절세 효과를 바로 계산해 드립니다.' }];
    }
    g.push({
      cls: 'guide-good',
      title: '손익통산 후 최종 세액 ' + won(res.taxAfter) + ' (양도차익의 ' + pct(res.effectiveRate, 1) + ')',
      text: '이익 ' + won(res.profit) + (res.fee > 0 ? ' − 수수료 ' + won(res.fee) : '') + (res.lossUsed > 0 ? ' − 손실 ' + won(res.lossUsed) : '') + ' − 기본공제 ' + won(res.deduction) + ' = 과세표준 ' + won(res.taxBase) + '. 여기에 양도소득세 20% + 지방소득세 2% = 22%를 적용했습니다.'
    });
    if (res.lossUsed > 0 && res.saving > 0) {
      g.push({
        cls: 'guide-good',
        title: '손실 ' + won(res.lossUsed) + '을 통산해 세금 ' + won(res.saving) + '을 아꼈습니다',
        text: '손실을 통산하지 않으면 과세표준 ' + won(res.taxBaseBefore) + ' · 세액 ' + won(res.taxBefore) + '입니다. 같은 해에 손실이 난 종목이 있다면 연내 매도해 이익과 통산하는 것이 유리합니다. 통산 전 세액의 ' + pct(res.savingRate, 1) + '를 줄였습니다.'
      });
    } else if (res.lossUsed === 0) {
      g.push({
        cls: 'guide-info',
        title: '연말 전에 손실 종목 매도를 검토해 보세요',
        text: '같은 해 해외주식 손실과 통산하면 과세표준이 줄어듭니다. 반대로 250만원 기본공제를 다 쓰지 못하면 남는 공제는 다음 해로 이월되지 않으므로, 공제 한도 안에서 이익을 실현하는 것도 방법입니다.'
      });
    }
    if (res.taxBase === 0) {
      g.push({
        cls: 'guide-info',
        title: '기본공제 250만원 한도 안이라 낼 세금이 0원입니다',
        text: '손익통산 후 양도차익 ' + won(res.netGain) + '이 기본공제 250만원 이하입니다. 쓰지 못한 공제 ' + won(res.unusedDeduction) + '은 다음 해로 넘어가지 않습니다.'
      });
    } else {
      g.push({
        cls: 'guide-info',
        title: '기본공제 250만원은 한 해에 한 번, 양도소득 구분별로 적용됩니다',
        text: '같은 해 과세대상 국내주식(대주주 등) 양도차익이 있으면 손익을 합산하고 기본공제도 한 번만 받습니다. 국내 상장주식을 대주주가 아닌 일반투자자로 사고판 차익은 과세 대상이 아니어서 해외주식 손익과 통산할 수 없습니다.'
      });
    }
    if (res.unusedLoss > 0) {
      g.push({
        cls: 'guide-warn',
        title: '쓰지 못한 손실 ' + won(res.unusedLoss) + '은 다음 해로 이월되지 않습니다',
        text: '해외주식 양도손실은 같은 해의 양도소득과만 통산됩니다. 이익보다 손실이 큰 해에 남은 손실은 사라지므로, 이익이 나는 해에 맞춰 매도 시기를 조절하는 것이 좋습니다.'
      });
    }
    g.push({
      cls: 'guide-info',
      title: '다음 해 5월 1일~31일, 홈택스에서 직접 확정신고·납부하세요',
      text: '2026년에 판 해외주식은 2027년 5월 1일~31일이 신고 기한입니다(예정신고 없음). 여러 증권사의 거래를 합쳐 한 번에 신고해야 하며, 기한을 넘기면 무신고가산세(일반 20%)와 납부지연가산세(연 10.95%)가 붙을 수 있습니다.'
    });
    g.push({
      cls: 'guide-info',
      title: '양도 시기는 체결일이 아니라 결제일 기준입니다',
      text: '미국 주식은 T+1 결제라 연말 마지막 거래일에 판 주식은 결제가 다음 해로 넘어가 그다음 해 소득이 될 수 있습니다. 해외주식은 매수·매도 시점 환율 차이도 양도차익에 포함되므로 증권사 해외주식 양도소득 내역을 함께 확인하세요.'
    });
    return g;
  }

  function renderOverseasCompare(res) {
    var beforeCls = res.taxBefore > 0 ? '' : ' is-empty';
    var summary = res.profit <= 0
      ? '<p class="kpi-summary">이익 실현 금액을 입력하면 손익통산 전·후 세액과 절세 효과가 표시됩니다.</p>'
      : (res.saving > 0
        ? '<p class="kpi-summary">손실 ' + won(res.lossUsed) + '을 통산해 <b>' + won(res.saving) + '</b>을 아꼈습니다. 통산 전 세액의 <b>' + pct(res.savingRate, 1) + '</b>입니다.</p>'
        : '<p class="kpi-summary">통산할 손실이 없으면 손익통산 전후 세액이 같습니다. 손실이 있는 종목이 있다면 연내 매도를 검토해 보세요.</p>');
    return '<div class="kpi-grid kpi-grid--3">' +
        '<div class="kpi-card' + beforeCls + '"><span class="kpi-k">손익통산 전 세액<small>손실 통산 없이 · 22%</small></span>' +
          '<strong class="kpi-v">' + won(res.taxBefore) + '</strong><span class="kpi-sub">과세표준 ' + won(res.taxBaseBefore) + '</span>' +
          '<span class="kpi-badge">비교 기준</span></div>' +
        '<div class="kpi-card is-picked"><span class="kpi-k">최종 예상 세액<small>손익통산 후 · 22%</small></span>' +
          '<strong class="kpi-v">' + won(res.taxAfter) + '</strong><span class="kpi-sub">과세표준 ' + won(res.taxBase) + '</span>' +
          '<span class="kpi-badge">최종</span></div>' +
        '<div class="kpi-card"><span class="kpi-k">절세 효과<small>아낀 세금</small></span>' +
          '<strong class="kpi-v">' + won(res.saving) + '</strong><span class="kpi-sub">' + (res.taxBefore > 0 ? '통산 전 세액의 ' + pct(res.savingRate, 1) : '절세 없음') + '</span>' +
          '<span class="kpi-badge">' + (res.saving > 0 ? '통산 효과' : '차이 없음') + '</span></div>' +
      '</div>' + summary;
  }

  function updateOverseas() {
    var res = calcOverseasStockTax({
      profitWon: toWon(readNum('os-profit', 0)),
      lossWon: toWon(readNum('os-loss', 0)),
      feeWon: toWon(readNum('os-fee', 0))
    });
    var viz = buildOverseasViz(res);

    setText('os-tax', won(res.taxAfter));
    setText('os-tax-sub', res.profit > 0
      ? '과세표준 ' + won(res.taxBase) + ' = 이익 ' + won(res.profit) + (res.fee > 0 ? ' − 수수료 ' + won(res.fee) : '') +
        (res.lossUsed > 0 ? ' − 손실 ' + won(res.lossUsed) : '') + ' − 기본공제 ' + won(res.deduction) + ' · 22%'
      : '이익 실현 금액을 입력하면 손익통산 후 예상 세액이 표시됩니다.');
    var badge = $('os-badge');
    if (badge) {
      badge.textContent = res.profit <= 0 ? '입력 대기'
        : (res.saving > 0 ? won(res.saving) + ' 절세'
          : (res.taxAfter === 0 ? '기본공제로 0원' : '통산 전후 동일'));
    }

    $('os-snapshot').innerHTML =
      '<span>이익 <b>' + won(res.profit) + '</b></span>' +
      '<span>손실 통산 <b>' + won(res.lossUsed) + '</b></span>' +
      '<span>기본공제 <b>' + won(res.deduction) + '</b></span>' +
      '<span>과세표준 <b>' + won(res.taxBase) + '</b></span>' +
      '<span>절세 <b>' + won(res.saving) + '</b></span>';

    $('os-compare').innerHTML = renderOverseasCompare(res);

    $('os-chart').innerHTML = renderOverseasChart(viz) + renderOverseasAllocation(viz);
    $('os-allocation-legend').innerHTML = viz.parts.map(function (p) {
      return '<li><i class="dot dot-os-' + p.key + '"></i>' + esc(p.label) + ' <b>' + won(p.value) + '</b> <em>' + pct(p.ratio, 1) + '</em></li>';
    }).join('');
    setText('os-chart-note', res.profit > 0
      ? '손익통산 전 세액 ' + won(res.taxBefore) + ' → 통산 후 세액 ' + won(res.taxAfter) + '입니다. 이익 ' + won(res.profit) + ' 가운데 수수료 ' + won(res.fee) +
        ', 손실 통산 ' + won(res.lossUsed) + ', 기본공제 ' + won(res.deduction) + '을 빼고 ' + won(res.taxBase) + '에 22%를 적용했습니다. 아낀 세금은 ' + won(res.saving) + '입니다.'
      : '이익 실현 금액을 입력하면 손익통산 전·후 세액 비교와 공제 250만원 구간이 표시됩니다.');

    $('os-guide').innerHTML = buildOverseasGuide(res).map(function (item) {
      return '<div class="guide-item ' + item.cls + '"><span class="guide-title">' + esc(item.title) + '</span><span class="guide-text">' + esc(item.text) + '</span></div>';
    }).join('');

    $('os-breakdown').innerHTML = kvHtml([
      { k: '이익 실현 금액', v: won(res.profit) },
      { k: '손실 실현 금액', v: won(res.loss) },
      { k: '매매 수수료·제비용', v: won(res.fee) },
      { k: '손익통산 후 양도차익', v: won(res.netGain), cls: 'is-total' },
      { k: '기본공제', v: won(res.deduction), sub: '연 250만원 한도 · 남는 공제 ' + won(res.unusedDeduction) },
      { k: '과세표준 (통산 후)', v: won(res.taxBase) },
      { k: '양도소득세 (20%)', v: won(res.after.incomeTax) },
      { k: '지방소득세 (2%)', v: won(res.after.localTax) },
      { k: '최종 예상 세액 (22%)', v: won(res.taxAfter), cls: 'is-total' },
      { k: '손익통산 전 과세표준', v: won(res.taxBaseBefore) },
      { k: '손익통산 전 세액', v: won(res.taxBefore) },
      { k: '손익통산으로 아낀 세금', v: won(res.saving), cls: 'is-em' },
      { k: '실제 통산된 손실', v: won(res.lossUsed) },
      { k: '쓰지 못한 손실 (이월 안 됨)', v: won(res.unusedLoss) }
    ]);

    var warns = [];
    if (res.unusedLoss > 0) warns.push('쓰지 못한 손실 ' + won(res.unusedLoss) + '은 다음 해로 이월되지 않습니다. 같은 해 이익과만 통산됩니다.');
    if (res.profit > 0 && res.taxBase === 0 && res.unusedDeduction > 0) warns.push('기본공제 250만원 중 쓰지 못한 ' + won(res.unusedDeduction) + '은 다음 해로 넘어가지 않습니다.');
    setWarning('os-warning', warns);

    $('os-note').innerHTML =
      '• <strong>신고·납부</strong>: 2026년에 판 해외주식은 다음 해 5월 1일~31일 홈택스에서 확정신고·납부합니다(예정신고 없음). 여러 증권사 거래를 합쳐 한 번에 신고해야 합니다.<br>' +
      '• <strong>가산세</strong>: 기한을 넘기면 무신고가산세(일반 20%)와 납부지연가산세(연 10.95%)가 붙을 수 있습니다.<br>' +
      '• <strong>손실 이월 불가</strong>: 해외주식 양도손실은 같은 해 양도소득과만 통산되고 다음 해로 이월되지 않습니다.<br>' +
      '• <strong>결제일 기준</strong>: 양도 시기는 결제일 기준입니다(미국 주식 T+1). 연말 마지막 거래일 매도는 결제가 다음 해로 넘어갈 수 있습니다.<br>' +
      '• <strong>환율</strong>: 매수·매도 시점의 환율을 각각 적용하므로 주가가 그대로여도 환율이 오르면 양도차익이 생깁니다. 국내 상장 해외 ETF는 양도세가 아니라 배당소득세 15.4% 대상입니다.';

    ['os-profit', 'os-loss', 'os-fee'].forEach(syncPresetChips);
  }

  function initOverseas() {
    var app = $('os-app');
    if (!app) return;
    bind('os-app', updateOverseas);
    Array.prototype.slice.call(document.querySelectorAll('[data-reset]')).forEach(function (btn) {
      btn.addEventListener('click', function () {
        Object.keys(OS_DEFAULTS).forEach(function (id) {
          var el = $(id);
          if (el) el.value = OS_DEFAULTS[id];
        });
        updateOverseas();
      });
    });
    Array.prototype.slice.call(document.querySelectorAll('.preset-chip')).forEach(function (chip) {
      chip.addEventListener('click', function () {
        var targetId = chip.getAttribute('data-preset-target');
        var value = chip.getAttribute('data-preset-value');
        var el = targetId ? $(targetId) : null;
        if (el && value !== null) {
          el.value = value;
          updateOverseas();
        }
      });
    });
    updateOverseas();
  }

  /* ============================================================
     9. 15번째 계산기 — 중개형 ISA 절세 비교 UI (isa-tax.html)
     ============================================================ */
  var ISA_DEFAULTS = {
    'isa-type': 'general', 'isa-profit': '500', 'isa-loss': '0',
    'isa-conv': '1,000', 'isa-pension-rate': '16.5'
  };

  function buildIsaGuide(res) {
    var g = [];
    if (res.profit <= 0) {
      return [{ cls: 'guide-info', title: '예상 총 수익을 입력해 주세요', text: '같은 계좌에서 얻을 배당·이자·국내상장 해외ETF 매매차익을 넣으면 일반계좌 15.4%와 ISA 세금을 나란히 비교해 드립니다.' }];
    }
    g.push({
      cls: 'guide-good',
      title: 'ISA를 쓰면 일반계좌보다 세금 ' + won(res.isaSaving) + '을 아낍니다',
      text: '일반계좌는 수익 ' + won(res.profit) + ' 전액에 15.4%를 내 ' + won(res.generalTax) + '입니다. ISA는 계좌 안 손익을 통산한 순이익 ' + won(res.netGain) + '에서 비과세 ' + won(res.exemptApplied) +
        '을 빼고 과세 ' + won(res.taxableIsa) + '에만 9.9%를 적용해 ' + won(res.isaTax) + '입니다. 일반계좌 세금의 ' + pct(res.isaSavingRate, 1) + '를 줄였습니다.'
    });
    if (res.lossUsed > 0) {
      var noLoss = calcIsaTax({ isaType: res.isaType, profitWon: res.profit, lossWon: 0, conversionWon: res.conversionRaw, pensionRate: res.pensionRate });
      var lossEffect = noLoss.isaTax - res.isaTax;
      g.push({
        cls: 'guide-good',
        title: '계좌 안 손실 ' + won(res.lossUsed) + '을 통산해 ISA 세금이 ' + won(lossEffect) + ' 줄었습니다',
        text: 'ISA는 계좌에서 발생한 과세대상 이익과 손실을 통산한 순이익에만 과세합니다. 일반계좌에서는 배당·이자와 국내상장 해외ETF 매매손실을 통산할 수 없습니다.'
      });
    }
    if (res.isaType === 'general') {
      g.push({
        cls: 'guide-info',
        title: '총급여 5,000만원 이하(종합소득 3,800만원 이하)라면 서민·농어민형을 확인하세요',
        text: '서민·농어민형은 비과세 한도가 400만원으로 200만원 더 많아 세금이 ' + won(res.generalTax - Math.round(Math.max(0, res.netGain - I.exemptLow) * I.excessRate)) + ' 줄어듭니다. 가입 시 소득확인증명서가 필요합니다.'
      });
    } else {
      g.push({
        cls: 'guide-info',
        title: '서민·농어민형 — 비과세 400만원 한도가 적용되었습니다',
        text: '직전 과세기간 총급여 5,000만원 이하 또는 종합소득금액 3,800만원 이하(농어민은 종합소득 3,800만원 이하) 요건을 충족해야 합니다. 부적격으로 확인되면 일반형으로 전환됩니다.'
      });
    }
    if (res.conversion > 0) {
      g.push({
        cls: res.conversionCredit > 0 ? 'guide-good' : 'guide-info',
        title: '만기 자금을 연금계좌로 옮기면 추가 세액공제 ' + won(res.conversionCredit),
        text: 'ISA 만기일부터 60일 이내에 연금저축·IRP로 옮기면 전환금액의 10%(최대 300만원)가 기본 세액공제 한도(연금저축 600만·합산 900만원)에 추가됩니다. 공제대상 ' + won(res.conversionBase) +
          '에 ' + pct(res.pensionRate, 1) + '(지방소득세 포함)를 적용했습니다. 실제 환급액은 그 해 결정세액과 다른 공제에 따라 달라지고, 받은 금액은 원금까지 과세대상으로 바뀝니다.'
      });
    } else {
      g.push({
        cls: 'guide-info',
        title: 'ISA 만기는 연금계좌로 이어 쓰는 것이 유리합니다',
        text: '만기 후 60일 이내 연금저축·IRP로 전환하면 전환금액의 10%(최대 300만원)가 추가 세액공제 대상에 더해집니다. 전환금액을 넣으면 환급액을 함께 계산해 드립니다.'
      });
    }
    if (res.comprehensiveWarn) {
      g.push({
        cls: 'guide-warn',
        title: '금융소득 2,000만원 초과 — 일반계좌라면 종합소득세 합산 대상입니다',
        text: '이자·배당 등 금융소득 합계가 연 2,000만원을 넘으면 일반계좌에서는 초과분이 다른 종합소득과 합산되어 기본세율(6~45%)로 과세됩니다. ISA의 분리과세(9.9%)는 종합소득에 합산하지 않는다는 장점이 있습니다.'
      });
    }
    g.push({
      cls: 'guide-info',
      title: 'ISA 기본 조건 — 의무가입 3년 · 연 납입 2,000만원 · 총 1억원',
      text: '중개형 ISA는 국내 상장주식·국내 상장 ETF·펀드 등을 직접 담을 수 있습니다. 국내 상장주식 매매차익은 ISA 안에서도 전액 비과세이고 매매손실은 다른 과세대상 이익과 통산됩니다. 직전 3개 과세기간 중 한 번이라도 금융소득종합과세 대상자였으면 가입할 수 없습니다.'
    });
    return g;
  }

  function renderIsaCompare(res) {
    var summary = res.profit <= 0
      ? '<p class="kpi-summary">예상 총 수익을 입력하면 일반계좌와 ISA의 세금 차이가 표시됩니다.</p>'
      : '<p class="kpi-summary">ISA가 일반계좌보다 <b>' + won(res.isaSaving) + '</b> 세금을 덜 냅니다. 일반계좌 세금의 <b>' + pct(res.isaSavingRate, 1) + '</b>입니다.</p>';
    return '<div class="kpi-grid kpi-grid--2">' +
        '<div class="kpi-card"><span class="kpi-k">일반계좌 예상 세금<small>배당·이자·국내상장 해외ETF 15.4%</small></span>' +
          '<strong class="kpi-v">' + won(res.generalTax) + '</strong><span class="kpi-sub">수익 ' + won(res.profit) + ' × 15.4% · 손익통산 없음</span>' +
          '<span class="kpi-badge">비교 기준</span></div>' +
        '<div class="kpi-card is-picked"><span class="kpi-k">ISA 예상 세금<small>비과세 ' + formatInt(res.exempt / 10000) + '만원 + 초과분 9.9%</small></span>' +
          '<strong class="kpi-v">' + won(res.isaTax) + '</strong><span class="kpi-sub">순이익 ' + won(res.netGain) + ' − 비과세 ' + won(res.exemptApplied) + ' = 과세 ' + won(res.taxableIsa) + '</span>' +
          '<span class="kpi-badge">' + (res.isaSaving > 0 ? '+' + won(res.isaSaving) + ' 절세' : '차이 없음') + '</span></div>' +
      '</div>' + summary;
  }

  function renderIsaConv(res) {
    var rateLabel = pct(res.pensionRate, 1);
    var card2 = res.conversion > 0
      ? '<div class="kpi-card is-picked"><span class="kpi-k">추가 세액공제 환급액<small>연말정산 절세 · ' + rateLabel + ' 구간</small></span>' +
          '<strong class="kpi-v">' + won(res.conversionCredit) + '</strong><span class="kpi-sub">공제대상 ' + won(res.conversionBase) + ' × ' + rateLabel + '</span>' +
          '<span class="kpi-badge">+' + won(res.conversionCredit) + ' 환급</span></div>'
      : '<div class="kpi-card"><span class="kpi-k">추가 세액공제 환급액<small>연말정산 절세</small></span>' +
          '<strong class="kpi-v">0원</strong><span class="kpi-sub">전환 예정 금액을 입력하면 계산됩니다</span>' +
          '<span class="kpi-badge">전환 없음</span></div>';
    return '<div class="kpi-grid kpi-grid--2">' +
        '<div class="kpi-card"><span class="kpi-k">연금계좌 전환 예정 금액<small>만기 후 60일 이내 · 연금저축·IRP</small></span>' +
          '<strong class="kpi-v">' + won(res.conversion) + '</strong><span class="kpi-sub">전환금액의 10% · 최대 300만원까지 공제대상</span>' +
          '<span class="kpi-badge">' + rateLabel + ' 구간</span></div>' +
        card2 +
      '</div>' +
      '<p class="kpi-summary">ISA 직접 절세 ' + won(res.isaSaving) + ' + 연금계좌 전환 세액공제 ' + won(res.conversionCredit) + ' = <b>총 절세 혜택 ' + won(res.totalBenefit) + '</b>' +
        (res.generalTax > 0 ? ' (일반계좌 세금의 ' + pct(res.totalBenefitRate, 1) + ')' : '') + '</p>';
  }

  function updateIsa() {
    var res = calcIsaTax({
      isaType: ($('isa-type') && $('isa-type').value) || 'general',
      profitWon: toWon(readNum('isa-profit', 0)),
      lossWon: toWon(readNum('isa-loss', 0)),
      conversionWon: toWon(readNum('isa-conv', 0)),
      pensionRate: ($('isa-pension-rate') && $('isa-pension-rate').value) || '16.5'
    });
    var viz = buildIsaViz(res);

    setText('isa-total', won(res.totalBenefit));
    setText('isa-total-sub', res.profit > 0
      ? '일반계좌 세금 ' + won(res.generalTax) + ' → ISA 세금 ' + won(res.isaTax) + ' (' + won(res.isaSaving) + ' 절세) · 연금계좌 전환 세액공제 ' + won(res.conversionCredit)
      : '예상 총 수익을 입력하면 일반계좌·ISA 세금 차이와 연금계좌 전환 세액공제가 표시됩니다.');
    var badge = $('isa-badge');
    if (badge) badge.textContent = res.profit <= 0 ? '입력 대기' : 'ISA 직접 절세 ' + won(res.isaSaving);

    $('isa-snapshot').innerHTML =
      '<span>일반계좌 세금 <b>' + won(res.generalTax) + '</b></span>' +
      '<span>ISA 세금 <b>' + won(res.isaTax) + '</b></span>' +
      '<span>ISA 직접 절세 <b>' + won(res.isaSaving) + '</b></span>' +
      '<span>전환 세액공제 <b>' + won(res.conversionCredit) + '</b></span>' +
      '<span>총 절세 <b>' + won(res.totalBenefit) + '</b></span>';

    $('isa-compare').innerHTML = renderIsaCompare(res);
    $('isa-conv-card').innerHTML = renderIsaConv(res);

    $('isa-chart').innerHTML = renderIsaChart(viz) + renderIsaAllocation(viz);
    $('isa-allocation-legend').innerHTML = viz.parts.map(function (p) {
      return '<li><i class="dot dot-isa-' + p.key + '"></i>' + esc(p.label) + ' <b>' + won(p.value) + '</b> <em>' + pct(p.ratio, 1) + '</em></li>';
    }).join('');
    setText('isa-chart-note', res.profit > 0
      ? '일반계좌는 수익 ' + won(res.profit) + ' 전액에 15.4%를 내 ' + won(res.generalTax) + '입니다. ISA는 손익통산 후 순이익 ' + won(res.netGain) + '에서 비과세 ' + won(res.exemptApplied) + '을 빼고 과세 ' + won(res.taxableIsa) +
        '에만 9.9%를 적용해 ' + won(res.isaTax) + '입니다. 연금계좌 전환 세액공제 ' + won(res.conversionCredit) + '까지 합치면 총 절세 혜택은 ' + won(res.totalBenefit) + '입니다.'
      : '예상 총 수익을 입력하면 일반계좌·ISA 세금 비교와 연금계좌 전환 세액공제가 표시됩니다.');

    $('isa-guide').innerHTML = buildIsaGuide(res).map(function (item) {
      return '<div class="guide-item ' + item.cls + '"><span class="guide-title">' + esc(item.title) + '</span><span class="guide-text">' + esc(item.text) + '</span></div>';
    }).join('');

    $('isa-breakdown').innerHTML = kvHtml([
      { k: 'ISA 계좌 유형', v: res.typeLabel },
      { k: '예상 총 수익 (배당·이자·ETF 차익)', v: won(res.profit) },
      { k: '계좌 내 손실', v: won(res.loss) },
      { k: '손익통산 후 순이익', v: won(res.netGain), cls: 'is-total' },
      { k: '비과세 한도', v: won(res.exempt), sub: '적용 ' + won(res.exemptApplied) },
      { k: '비과세 초과 과세대상', v: won(res.taxableIsa) },
      { k: 'ISA 분리과세 (9.9%)', v: won(res.isaTax) },
      { k: '일반계좌 세금 (15.4%)', v: won(res.generalTax), sub: '소득세 ' + won(res.general.incomeTax) + ' + 지방소득세 ' + won(res.general.localTax) },
      { k: 'ISA 직접 절세액', v: won(res.isaSaving), cls: 'is-em' },
      { k: '연금계좌 전환 예정 금액', v: won(res.conversion) },
      { k: '추가 세액공제 대상 (10% · 최대 300만원)', v: won(res.conversionBase) },
      { k: '추가 세액공제율', v: pct(res.pensionRate, 1) + ' (지방소득세 포함)' },
      { k: '연금계좌 전환 추가 세액공제', v: won(res.conversionCredit) },
      { k: '총 절세 혜택 (ISA 직접 + 전환 세액공제)', v: won(res.totalBenefit), cls: 'is-total' },
      { k: '쓰지 못한 손실 (이월 안 됨)', v: won(res.unusedLoss) }
    ]);

    var warns = [];
    if (res.comprehensiveWarn) warns.push('금융소득이 연 2,000만원을 넘습니다. 일반계좌라면 종합소득세 합산 대상이지만, ISA의 9.9% 분리과세 소득은 종합소득에 합산하지 않습니다.');
    if (res.unusedLoss > 0) warns.push('손실이 수익보다 큽니다. 남은 손실 ' + won(res.unusedLoss) + '은 다른 해로 이월되지 않습니다.');
    if (res.conversionOver) warns.push('전환금액이 3,000만원을 넘어 추가 세액공제 대상은 300만원(전환금액의 10%)에서 멈췄습니다.');
    setWarning('isa-warning', warns);

    $('isa-note').innerHTML =
      '• <strong>일반계좌 15.4%</strong> = 소득세 14% + 지방소득세 1.4%. 이자·배당·국내상장 해외ETF 매매차익에 원천징수되며, 금융소득 합계가 연 2,000만원을 넘으면 초과분이 다른 소득과 합산됩니다.<br>' +
      '• <strong>ISA 비과세</strong> = 계좌 안 손익을 통산한 순이익 기준 일반형 200만원, 서민·농어민형 400만원. 초과분은 9.9% 분리과세(소득세 9% + 지방소득세 0.9%)로 종합소득에 합산하지 않습니다. 연 납입 2,000만원·총 1억원·의무가입 3년.<br>' +
      '• <strong>손익통산</strong> = 계좌에서 발생한 과세대상 이익에서 손실을 차감한 순이익에만 과세합니다. 국내 상장주식 매매차익은 ISA 안에서도 전액 비과세이고 매매손실은 다른 과세대상 이익과 통산됩니다.<br>' +
      '• <strong>연금계좌 전환</strong> = 만기일부터 60일 이내 연금저축·IRP로 옮긴 금액의 10%(최대 300만원)가 그해 연금계좌 세액공제 한도에 추가됩니다. 실제 환급액은 산출세액·다른 공제에 따라 달라집니다.';

    ['isa-type', 'isa-profit', 'isa-loss', 'isa-conv', 'isa-pension-rate'].forEach(syncPresetChips);
  }

  function initIsa() {
    var app = $('isa-app');
    if (!app) return;
    bind('isa-app', updateIsa);
    Array.prototype.slice.call(document.querySelectorAll('[data-reset]')).forEach(function (btn) {
      btn.addEventListener('click', function () {
        Object.keys(ISA_DEFAULTS).forEach(function (id) {
          var el = $(id);
          if (el) el.value = ISA_DEFAULTS[id];
        });
        updateIsa();
      });
    });
    Array.prototype.slice.call(document.querySelectorAll('.preset-chip')).forEach(function (chip) {
      chip.addEventListener('click', function () {
        var targetId = chip.getAttribute('data-preset-target');
        var value = chip.getAttribute('data-preset-value');
        var el = targetId ? $(targetId) : null;
        if (el && value !== null) {
          el.value = value;
          updateIsa();
        }
      });
    });
    updateIsa();
  }

  /* ============================================================
     10. 페이지 판별 후 초기화
     ============================================================ */
  var TOOL_ID = (document.body && document.body.getAttribute) ? document.body.getAttribute('data-tool') : null;
  if (TOOL_ID === 'overseas-stock-tax') initOverseas();
  else if (TOOL_ID === 'isa-tax') initIsa();

})(typeof window !== 'undefined' ? window : this);
