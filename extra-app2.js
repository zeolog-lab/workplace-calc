/*
 * 직장인·투자자 실무 계산기 — 추가 계산기 4종 (extra-app2.js)
 *   1) 연말정산 환급금 계산기  (year-end-tax.html)
 *   2) 주휴·연장수당 계산기    (overtime-pay.html)
 *   3) 육아휴직급여 계산기     (parental-leave.html)
 *   4) 중도퇴사 급여 계산기    (mid-resignation.html)
 *
 * 2026년 귀속·2026년 시행 기준. 공식 출처는 각 페이지의 '계산 기준 · 출처 보기' 참고.
 *
 * 구조
 *   1) RATES_2026 : 2026년 적용 요율·한도 상수
 *   2) 계산 코어   : DOM과 무관한 순수 함수 (window.WorkplaceCalcExtra2 로 노출 → 테스트 가능)
 *   3) UI 코드     : 페이지별 입력 이벤트, 결과 렌더링 (브라우저에서만 실행)
 */
(function (global) {
  'use strict';

  /* ============================================================
     1. 2026년 기준값 — rates-2026.js의 공통 기준을 그대로 쓴다 (계산기 간 수치 일치)
     ============================================================ */
  if (!global.WORKPLACE_RATES_2026) {
    throw new Error('rates-2026.js를 먼저 불러와 주세요. (2026년 공통 기준값)');
  }
  var RATES_2026 = global.WORKPLACE_RATES_2026;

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
  function roundWon(v) { return Math.round(safeNumber(v, 0)); }

  /* ============================================================
     3. 계산 코어 (순수 함수)
     ============================================================ */

  /* ---------- 3-1. 연말정산 공통 계산 조각 ---------- */
  function earnedIncomeDeduction(gross) {
    if (!(gross > 0)) return 0;
    var d;
    if (gross <= 5000000) d = gross * 0.7;
    else if (gross <= 15000000) d = 3500000 + (gross - 5000000) * 0.4;
    else if (gross <= 45000000) d = 7500000 + (gross - 15000000) * 0.15;
    else if (gross <= 100000000) d = 12000000 + (gross - 45000000) * 0.05;
    else d = 14750000 + (gross - 100000000) * 0.02;
    return Math.floor(Math.min(d, RATES_2026.yearEnd.earnedDeductionCap, gross));
  }

  function bracketTax(taxBase) {
    var base = Math.max(0, taxBase);
    var brackets = RATES_2026.yearEnd.brackets;
    for (var i = 0; i < brackets.length; i++) {
      if (base <= brackets[i].upTo) {
        return Math.max(0, Math.floor(base * brackets[i].rate - brackets[i].deduction));
      }
    }
    return 0;
  }

  function calcEarnedIncomeTaxCredit(computedTax, gross) {
    var E = RATES_2026.yearEnd.earnedCredit;
    var tax = Math.max(0, computedTax);
    var raw;
    if (tax <= E.baseTax) raw = Math.floor(tax * E.rateLow);
    else raw = Math.floor(E.baseCredit + (tax - E.baseTax) * E.rateHigh);
    var limit;
    if (gross <= 33000000) limit = 740000;
    else if (gross <= 70000000) limit = Math.max(660000, 740000 - (gross - 33000000) * 0.008);
    else if (gross <= 120000000) limit = Math.max(500000, 660000 - (gross - 70000000) * 0.5);
    else limit = Math.max(200000, 500000 - (gross - 120000000) * 0.5);
    limit = Math.floor(limit);
    return { raw: raw, limit: limit, credit: Math.min(raw, limit) };
  }

  function calcChildTaxCredit(childCount) {
    var C = RATES_2026.yearEnd.child;
    var n = Math.max(0, Math.round(safeNumber(childCount, 0)));
    if (n <= 0) return 0;
    if (n === 1) return C.one;
    if (n === 2) return C.two;
    return C.two + (n - 2) * C.extraEach;
  }

  function calcBirthTaxCredit(birthType) {
    var B = RATES_2026.yearEnd.birth;
    if (birthType === 'first') return B.first;
    if (birthType === 'second') return B.second;
    if (birthType === 'third') return B.third;
    return 0;
  }

  // 신용카드 등 사용금액 소득공제 (조세특례제한법 제126조의2, 2026년 사용분)
  function calcCreditCardDeduction(gross, cardInput) {
    var C = RATES_2026.yearEnd.creditCard;
    var c = cardInput || {};
    var grossWon = Math.max(0, Math.round(safeNumber(gross, 0)));
    var credit = Math.max(0, safeNumber(c.credit, 0));
    var check = Math.max(0, safeNumber(c.check, 0));
    var traditional = Math.max(0, safeNumber(c.traditional, 0));
    var transit = Math.max(0, safeNumber(c.transit, 0));
    var culture = Math.max(0, safeNumber(c.culture, 0));
    var childCount = clamp(Math.round(safeNumber(c.childCount, 0)), 0, 2);

    // 총급여 7,000만원 초과자는 문화체육 사용분을 결제수단별 공제금액에 포함 (신용카드로 본다)
    var cultureEligible = grossWon <= C.cultureGrossLimit ? culture : 0;
    var creditPlus = credit + (grossWon <= C.cultureGrossLimit ? 0 : culture);

    var totalUsage = creditPlus + check + cultureEligible + traditional + transit;
    var threshold = grossWon * C.thresholdRate;
    var baseLimit = (grossWon <= C.cultureGrossLimit ? C.baseLimitLow : C.baseLimitHigh) +
      (grossWon <= C.cultureGrossLimit ? Math.min(childCount, 2) * C.childAddLow : Math.min(childCount, 2) * C.childAddHigh);
    var addLimit = grossWon <= C.cultureGrossLimit ? C.addLimitLow : C.addLimitHigh;

    var out = {
      gross: grossWon, totalUsage: totalUsage, threshold: threshold,
      baseLimit: baseLimit, addLimit: addLimit, childAdd: baseLimit - (grossWon <= C.cultureGrossLimit ? C.baseLimitLow : C.baseLimitHigh),
      deduction: 0, basicDeduction: 0, addDeduction: 0, specialCredit: 0, totalCredit: 0,
      usage: { credit: creditPlus, check: check, culture: cultureEligible, traditional: traditional, transit: transit },
      credits: { credit: 0, check: 0, culture: 0, traditional: 0, transit: 0 },
      thresholdApplied: 0
    };
    if (grossWon <= 0 || totalUsage <= threshold) return out;

    // 최저사용금액(총급여 25%)은 공제율이 낮은 순서(신용 → 체크·현금·문화 → 전통시장·대중교통)로 차감
    var remainingThreshold = threshold;
    function take(amount, rate) {
      var used = Math.min(amount, remainingThreshold);
      remainingThreshold -= used;
      return Math.max(0, amount - used) * rate;
    }
    var creditNet = take(creditPlus, C.rateCredit);
    var checkNet = take(check, C.rateCheck);
    var cultureNet = take(cultureEligible, C.rateCulture);
    var tradNet = take(traditional, C.rateTraditional);
    var transitNet = take(transit, C.rateTransit);
    out.thresholdApplied = threshold - remainingThreshold;
    out.credits = { credit: creditNet, check: checkNet, culture: cultureNet, traditional: tradNet, transit: transitNet };
    out.specialCredit = cultureNet + tradNet + transitNet;
    out.totalCredit = creditNet + checkNet + cultureNet + tradNet + transitNet;

    out.basicDeduction = Math.min(out.totalCredit, baseLimit);
    var over = Math.max(0, out.totalCredit - baseLimit);
    out.addDeduction = Math.min(over, out.specialCredit, addLimit);
    out.deduction = out.basicDeduction + out.addDeduction;
    return out;
  }

  // 근로소득 간이세액표 조회 (app.js와 같은 2026.2.27 개정 표)
  function tableBaseTax(monthlyWon, family) {
    var TABLE = global.PAYROLL_TABLE_2026 || null;
    if (!TABLE) return 0;
    var pay = Math.max(0, Math.round(safeNumber(monthlyWon, 0)));
    var fam = clamp(Math.round(safeNumber(family, 1)), 1, 11);
    var col = fam - 1;
    if (pay < 770000) return 0;
    if (pay < 10000000) {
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
    var base = TABLE.top10[col] || 0;
    var tax;
    if (pay <= 14000000) tax = base + ((pay - 10000000) * 0.98) * 0.35 + 25000;
    else if (pay <= 28000000) tax = base + 1397000 + ((pay - 14000000) * 0.98) * 0.38;
    else if (pay <= 30000000) tax = base + 6610600 + ((pay - 28000000) * 0.98) * 0.40;
    else if (pay <= 45000000) tax = base + 7394600 + (pay - 30000000) * 0.40;
    else if (pay <= 87000000) tax = base + 13394600 + (pay - 45000000) * 0.42;
    else tax = base + 31034600 + (pay - 87000000) * 0.45;
    return floorTo(Math.max(0, tax), 10);
  }

  function calcWithholding(monthlyTaxableWon, family, children) {
    var pay = Math.max(0, Math.round(safeNumber(monthlyTaxableWon, 0)));
    var fam = clamp(Math.round(safeNumber(family, 1)), 1, 11);
    var kids = Math.max(0, Math.round(safeNumber(children, 0)));
    var baseTax = tableBaseTax(pay, fam);
    var childCredit = 0;
    if (kids === 1) childCredit = 20830;
    else if (kids === 2) childCredit = 45830;
    else if (kids >= 3) childCredit = 45830 + (kids - 2) * 33330;
    var appliedChild = Math.min(childCredit, baseTax);
    var incomeTax = Math.max(0, baseTax - childCredit);
    var localTax = floorTo(incomeTax * RATES_2026.localRate, 10);
    return { baseTax: baseTax, childCredit: appliedChild, incomeTax: incomeTax, localTax: localTax, total: incomeTax + localTax };
  }

  /* ---------- 3-2. 연말정산 환급금 ---------- */
  function calcYearEndTax(input) {
    var R = RATES_2026, Y = R.yearEnd, S = Y.special;
    var inp = input || {};

    var gross = Math.max(0, Math.round(safeNumber(inp.grossWon, 0)));
    var family = clamp(Math.round(safeNumber(inp.familyCount, 1)), 1, 11);
    var elderly = Math.max(0, Math.round(safeNumber(inp.elderlyCount, 0)));
    var disabled = Math.max(0, Math.round(safeNumber(inp.disabledCount, 0)));
    var extraType = (inp.extraType === 'female' || inp.extraType === 'single') ? inp.extraType : 'none';
    var childCount = Math.max(0, Math.round(safeNumber(inp.childCreditCount, 0)));
    var birthType = inp.birthType || 'none';
    var married = !!inp.married;
    var savings = Math.max(0, Math.round(safeNumber(inp.savingsWon, 0)));
    var irp = Math.max(0, Math.round(safeNumber(inp.irpWon, 0)));
    var monthlyPay = Math.round(gross / 12);

    // 4대보험 본인 부담 연간 추정 (급여 기준. 국민연금은 연금보험료공제, 건강·장기요양·고용보험은 특별소득공제)
    var npsBaseM = clamp(floorTo(monthlyPay, 1000), R.nps.floor, R.nps.cap);
    var npsM = floorTo(npsBaseM * R.nps.employee, 10);
    var healthBaseM = clamp(monthlyPay, R.health.floorBase, R.health.capBase);
    var healthM = floorTo(healthBaseM * R.health.employee, 10);
    var ltcM = floorTo(healthM * R.ltc.toHealth, 10);
    var empM = floorTo(monthlyPay * R.employment.employee, 10);
    var pensionInsuranceDeduction = npsM * 12;
    var healthDeduction = healthM * 12;
    var ltcDeduction = ltcM * 12;
    var employmentDeduction = empM * 12;
    var insuranceDeduction = pensionInsuranceDeduction + healthDeduction + ltcDeduction + employmentDeduction;
    var mortgageWon = Math.max(0, Math.round(safeNumber(inp.mortgageInterestWon, 0)));
    var otherDeductionWon = Math.max(0, Math.round(safeNumber(inp.otherDeductionWon, 0)));
    var housingSavingsDeductionWon = Math.max(0, Math.round(safeNumber(inp.housingSavingsDeductionWon, 0)));

    // 1) 근로소득공제
    var earnedDeduction = earnedIncomeDeduction(gross);
    var earnedIncome = gross - earnedDeduction;

    // 2) 인적공제 (기본 + 추가)
    var basicDeduction = family * Y.basicPerPerson;
    var elderlyDeduction = elderly * Y.additional.elderly;
    var disabledDeduction = disabled * Y.additional.disabled;
    var extraEligible = earnedIncome <= Y.additional.incomeLimit;
    var extraDeduction = 0;
    if (extraEligible && extraType === 'female') extraDeduction = Y.additional.female;
    if (extraEligible && extraType === 'single') extraDeduction = Y.additional.singleParent;
    var personalDeduction = basicDeduction + elderlyDeduction + disabledDeduction + extraDeduction;

    // 3) 특별소득공제 (건강·장기요양·고용보험 + 주택자금)
    var specialIncomeDeduction = healthDeduction + ltcDeduction + employmentDeduction + mortgageWon;

    // 4) 그 밖의 소득공제 (신용카드 등 + 기타 + 주택마련저축)
    var card = calcCreditCardDeduction(gross, inp.card || {});
    var otherIncomeDeduction = card.deduction + otherDeductionWon + housingSavingsDeductionWon;

    var totalIncomeDeduction = earnedDeduction + personalDeduction + pensionInsuranceDeduction + specialIncomeDeduction + otherIncomeDeduction;
    var taxBase = Math.max(0, Math.floor(gross - totalIncomeDeduction));
    var computedTax = bracketTax(taxBase);

    // 5) 세액공제
    var earnedCreditInfo = calcEarnedIncomeTaxCredit(computedTax, gross);
    var earnedCredit = earnedCreditInfo.credit;

    var childCredit = calcChildTaxCredit(childCount);
    var birthCredit = calcBirthTaxCredit(birthType);
    var marriageCredit = married ? Y.marriage : 0;

    // 연금계좌 세액공제
    var eligibleSavings = Math.min(savings, Y.pension.savingsCap);
    var eligiblePension = Math.min(eligibleSavings + irp, Y.pension.totalCap);
    var pensionRate = gross <= Y.pension.salaryThreshold ? Y.pension.rateLow : Y.pension.rateHigh;
    var pensionCredit = Math.round(eligiblePension * pensionRate);
    var pensionExcess = Math.max(0, savings + irp - eligiblePension);

    // 특별세액공제 — 보험료
    var lifeIns = Math.max(0, Math.round(safeNumber(inp.lifeInsuranceWon, 0)));
    var disIns = Math.max(0, Math.round(safeNumber(inp.disabledInsuranceWon, 0)));
    var lifeCredit = Math.floor(Math.min(lifeIns, S.lifeInsuranceCap) * S.lifeInsuranceRate);
    var disInsCredit = Math.floor(Math.min(disIns, S.disabledInsuranceCap) * S.disabledInsuranceRate);

    // 특별세액공제 — 의료비 (총급여 3% 문턱을 일반 → 본인 등 → 난임 순으로 차감)
    var medGeneral = Math.max(0, Math.round(safeNumber(inp.medicalGeneralWon, 0)));
    var medSelf = Math.max(0, Math.round(safeNumber(inp.medicalSelfWon, 0)));
    var medInfertility = Math.max(0, Math.round(safeNumber(inp.medicalInfertilityWon, 0)));
    var medThreshold = gross * S.medicalThresholdRate;
    var remThreshold = medThreshold;
    var gUsed = Math.min(medGeneral, remThreshold); remThreshold -= gUsed;
    var gTaxable = Math.min(Math.max(0, medGeneral - gUsed), S.medicalGeneralCap);
    var sUsed = Math.min(medSelf, remThreshold); remThreshold -= sUsed;
    var sTaxable = Math.max(0, medSelf - sUsed);
    var iUsed = Math.min(medInfertility, remThreshold); remThreshold -= iUsed;
    var iTaxable = Math.max(0, medInfertility - iUsed);
    var medicalCredit = Math.floor(gTaxable * S.medicalRate + sTaxable * S.medicalRate + iTaxable * S.medicalInfertilityRate);
    var medGeneralCapped = medGeneral > 0 && (medGeneral - gUsed) > S.medicalGeneralCap;

    // 특별세액공제 — 교육비
    var eduPreAmount = Math.max(0, Math.round(safeNumber(inp.eduPreAmountWon, 0)));
    var eduPreCount = Math.max(0, Math.round(safeNumber(inp.eduPreCount, 0)));
    var eduUniAmount = Math.max(0, Math.round(safeNumber(inp.eduUniAmountWon, 0)));
    var eduUniCount = Math.max(0, Math.round(safeNumber(inp.eduUniCount, 0)));
    var eduSelf = Math.max(0, Math.round(safeNumber(inp.eduSelfWon, 0)));
    var eduPreTaxable = Math.min(eduPreAmount, eduPreCount * S.eduSchoolCap);
    var eduUniTaxable = Math.min(eduUniAmount, eduUniCount * S.eduUniCap);
    var educationCredit = Math.floor((eduPreTaxable + eduUniTaxable + eduSelf) * S.educationRate);

    // 특별세액공제 — 기부금 (한도: 종합소득금액의 30%, 1,000만원 초과분 30%)
    var donationInput = Math.max(0, Math.round(safeNumber(inp.donationWon, 0)));
    var donationCap = Math.floor(earnedIncome * S.donationIncomeCapRate);
    var donationEligible = Math.min(donationInput, donationCap);
    var donationCredit = Math.floor(Math.min(donationEligible, S.donationHighThreshold) * S.donationRateLow +
      Math.max(0, donationEligible - S.donationHighThreshold) * S.donationRateHigh);

    var specialTaxCredit = lifeCredit + disInsCredit + medicalCredit + educationCredit + donationCredit;

    // 월세액 세액공제 (총급여 8,000만원 이하, 연 1,000만원 한도, 17% / 15%)
    var rentInput = Math.max(0, Math.round(safeNumber(inp.monthlyRentWon, 0)));
    var rentRate = gross <= S.rentSalaryThresholdLow ? S.rentRateLow : S.rentRateHigh;
    var rentEligible = gross <= S.rentSalaryLimit ? Math.min(rentInput, S.rentCap) : 0;
    var rentCredit = Math.floor(rentEligible * rentRate);

    // 표준세액공제 13만원: 특별세액공제·월세·주택마련저축 공제를 신청하지 않았을 때 (유리한 쪽 선택)
    var standardCredit = 0;
    var specialTaxCreditUsed = specialTaxCredit;
    var rentCreditUsed = rentCredit;
    if (housingSavingsDeductionWon <= 0) {
      if (specialTaxCredit + rentCredit < S.standardCredit) {
        standardCredit = S.standardCredit;
        specialTaxCreditUsed = 0;
        rentCreditUsed = 0;
      }
    }

    var totalCredit = earnedCredit + childCredit + birthCredit + marriageCredit + pensionCredit +
      specialTaxCreditUsed + rentCreditUsed + standardCredit;
    var appliedCredit = Math.min(computedTax, totalCredit);
    var decisionTax = computedTax - appliedCredit;
    var localTax = floorTo(decisionTax * R.localRate, 10);
    var totalDecision = decisionTax + localTax;

    // 기납부세액: 실제 입력값이 없으면 2026년 간이세액표로 월 원천징수액을 추정
    var estimate = calcWithholding(monthlyPay, family, childCount);
    var estPaidIncome = estimate.incomeTax * 12;
    var estPaidLocal = estimate.localTax * 12;
    var actualPaid = Math.max(0, Math.round(safeNumber(inp.paidIncomeTaxWon, 0)));
    var paidByUser = actualPaid > 0;
    var paidIncome = paidByUser ? actualPaid : estPaidIncome;
    var paidLocal = paidByUser ? floorTo(paidIncome * R.localRate, 10) : estPaidLocal;
    var paidTotal = paidIncome + paidLocal;

    var refund = paidTotal - totalDecision;
    var refundIncome = paidIncome - decisionTax;
    var refundLocal = paidLocal - localTax;

    var marginalRate = 0.06;
    for (var i = 0; i < Y.brackets.length; i++) {
      if (taxBase <= Y.brackets[i].upTo) { marginalRate = Y.brackets[i].rate; break; }
    }

    return {
      gross: gross,
      familyCount: family,
      monthlyPay: monthlyPay,

      // 소득공제
      earnedDeduction: earnedDeduction,
      earnedIncome: earnedIncome,
      basicDeduction: basicDeduction,
      elderlyDeduction: elderlyDeduction,
      disabledDeduction: disabledDeduction,
      extraDeduction: extraDeduction,
      extraType: extraType,
      extraEligible: extraEligible,
      personalDeduction: personalDeduction,
      pensionInsuranceDeduction: pensionInsuranceDeduction,
      healthDeduction: healthDeduction,
      ltcDeduction: ltcDeduction,
      employmentDeduction: employmentDeduction,
      insuranceDeduction: insuranceDeduction,
      mortgageInterestWon: mortgageWon,
      specialIncomeDeduction: specialIncomeDeduction,
      creditCard: card,
      otherDeductionWon: otherDeductionWon,
      housingSavingsDeductionWon: housingSavingsDeductionWon,
      otherIncomeDeduction: otherIncomeDeduction,
      totalIncomeDeduction: totalIncomeDeduction,

      // 과세표준·산출세액
      taxBase: taxBase,
      computedTax: computedTax,
      marginalRate: marginalRate,

      // 세액공제
      earnedCredit: earnedCredit,
      earnedCreditRaw: earnedCreditInfo.raw,
      earnedCreditLimit: earnedCreditInfo.limit,
      childCredit: childCredit,
      birthCredit: birthCredit,
      marriageCredit: marriageCredit,
      pensionCredit: pensionCredit,
      pensionEligible: eligiblePension,
      pensionRate: pensionRate,
      pensionExcess: pensionExcess,
      lifeCredit: lifeCredit,
      disInsCredit: disInsCredit,
      medicalCredit: medicalCredit,
      medThreshold: medThreshold,
      medGeneralCapped: medGeneralCapped,
      medicalTaxable: { general: gTaxable, self: sTaxable, infertility: iTaxable },
      educationCredit: educationCredit,
      educationTaxable: { pre: eduPreTaxable, uni: eduUniTaxable, self: eduSelf },
      donationCredit: donationCredit,
      donationEligible: donationEligible,
      donationCap: donationCap,
      specialTaxCredit: specialTaxCredit,
      specialTaxCreditUsed: specialTaxCreditUsed,
      rentRate: rentRate,
      rentEligible: rentEligible,
      rentCredit: rentCredit,
      rentCreditUsed: rentCreditUsed,
      standardCredit: standardCredit,
      totalCredit: totalCredit,
      appliedCredit: appliedCredit,
      decisionTax: decisionTax,
      localTax: localTax,
      totalDecision: totalDecision,

      // 기납부·환급
      estPaidIncome: estPaidIncome,
      estPaidLocal: estPaidLocal,
      paidByUser: paidByUser,
      paidIncome: paidIncome,
      paidLocal: paidLocal,
      paidTotal: paidTotal,
      refund: refund,
      refundIncome: refundIncome,
      refundLocal: refundLocal,
      refundRate: paidTotal > 0 ? refund / paidTotal : 0,
      effectiveRate: gross > 0 ? totalDecision / gross : 0
    };
  }

  /* ---------- 3-3. 주휴·연장수당 ---------- */
  function calcOvertimePay(input) {
    var R = RATES_2026, O = R.overtime;
    var inp = input || {};
    var mode = inp.mode === 'monthly' ? 'monthly' : 'hourly';
    var hourlyInput = Math.max(0, safeNumber(inp.hourlyWon, 0));
    var monthlyOrdinary = Math.max(0, safeNumber(inp.monthlyOrdinaryWon, 0));
    var hourly = mode === 'monthly'
      ? Math.floor(monthlyOrdinary / R.minimumWage.monthlyHours)
      : Math.round(hourlyInput);
    var weeklyHours = clamp(safeNumber(inp.weeklyHours, 40), 0, 168);
    var overtimeHours = Math.max(0, safeNumber(inp.overtimeHours, 0));
    var nightHours = Math.max(0, safeNumber(inp.nightHours, 0));
    var holidayHours = Math.max(0, safeNumber(inp.holidayHours, 0));
    var over5 = inp.workplaceSize !== 'under5';
    var attendedAll = inp.attendedAll !== false;

    // 주휴수당: 4주 평균 1주 소정근로 15시간 이상 + 소정근로일 개근 + 1주 근로관계 유지
    var meetsMinHours = weeklyHours >= O.weeklyHolidayMinHours;
    var holidayEligible = meetsMinHours && attendedAll;
    var weeklyHolidayHours = holidayEligible ? Math.min(weeklyHours, O.fullTimeWeeklyHours) / O.fullTimeWeeklyHours * O.weeklyHolidayMaxHours : 0;
    var weeklyHolidayPay = Math.round(weeklyHolidayHours * hourly);

    var weeklyBase = Math.round(weeklyHours * hourly);

    // 연장근로: 5인 이상은 통상시급의 50% 이상 가산
    var overtimeMultiplier = over5 ? 1 + O.overtimePremiumRate : 1;
    var overtimePay = Math.round(overtimeHours * hourly * overtimeMultiplier);
    var overtimePremium = overtimePay - Math.round(overtimeHours * hourly);

    // 야간근로(22시~06시): 50% 가산 (연장·휴일과 겹치면 각각 더함)
    var nightPremium = over5 ? Math.round(nightHours * hourly * O.nightPremiumRate) : 0;

    // 휴일근로: 8시간 이내 50% 가산, 8시간 초과분은 100% 가산(+연장 50% = 통상 2.5배)
    var holidayIn8 = Math.min(holidayHours, 8);
    var holidayOver8 = Math.max(0, holidayHours - 8);
    var holidayMult8 = over5 ? 1 + O.holidayPremiumRate : 1;
    var holidayMultOver8 = over5 ? 1 + O.holidayOver8PremiumRate + O.holidayOver8ExtensionRate : 1;
    var holidayPay = Math.round(holidayIn8 * hourly * holidayMult8 + holidayOver8 * hourly * holidayMultOver8);
    var holidayPremium = holidayPay - Math.round(holidayHours * hourly);

    var weeklyTotal = weeklyBase + weeklyHolidayPay + overtimePay + nightPremium + holidayPay;
    var weeklyTotalHours = weeklyHours + overtimeHours + holidayHours;
    var overtimeForLimit = Math.max(overtimeHours, Math.max(0, weeklyTotalHours - 40));
    var effectiveHourly = weeklyTotalHours > 0 ? weeklyTotal / weeklyTotalHours : 0;

    return {
      mode: mode,
      hourly: hourly,
      monthlyOrdinary: monthlyOrdinary,
      weeklyHours: weeklyHours,
      overtimeHours: overtimeHours,
      nightHours: nightHours,
      holidayHours: holidayHours,
      workplaceSize: over5 ? 'over5' : 'under5',
      over5: over5,
      attendedAll: attendedAll,
      meetsMinHours: meetsMinHours,
      weeklyHolidayHours: weeklyHolidayHours,
      weeklyHolidayPay: weeklyHolidayPay,
      holidayEligible: holidayEligible,
      weeklyBase: weeklyBase,
      overtimeMultiplier: overtimeMultiplier,
      overtimePay: overtimePay,
      overtimePremium: overtimePremium,
      nightPremium: nightPremium,
      holidayIn8: holidayIn8,
      holidayOver8: holidayOver8,
      holidayPay: holidayPay,
      holidayPremium: holidayPremium,
      weeklyTotal: weeklyTotal,
      weeklyTotalHours: weeklyTotalHours,
      monthlyTotal: Math.round(weeklyTotal * O.weeksPerMonth),
      monthlyHolidayPay: Math.round(weeklyHolidayPay * O.weeksPerMonth),
      annualTotal: Math.round(weeklyTotal * O.weeksPerYear),
      effectiveHourly: effectiveHourly,
      belowMinimumWage: hourly > 0 && hourly < R.minimumWage.hourly,
      overtimeForLimit: overtimeForLimit,
      overtimeLimitExceeded: over5 && overtimeForLimit > O.weeklyOvertimeLimitHours
    };
  }

  /* ---------- 3-4. 육아휴직급여 ---------- */
  function calcParentalLeaveBenefit(input) {
    var R = RATES_2026, P = R.parental;
    var inp = input || {};
    var wage = Math.max(0, Math.round(safeNumber(inp.monthlyOrdinaryWon, 0)));
    var months = clamp(Math.round(safeNumber(inp.leaveMonths, 12)), 1, P.maxMonths);
    var caseType = (inp.caseType === 'together' || inp.caseType === 'single') ? inp.caseType : 'normal';
    var spouseMonths = clamp(Math.round(safeNumber(inp.spouseLeaveMonths, 0)), 0, P.maxMonths);
    var childUnder18m = inp.childUnder18m !== false;
    var insured180 = inp.insured180 !== false;

    function capRow(month, myMonths, otherMonths, caseT) {
      if (caseT === 'single') {
        var sr = P.single;
        for (var s = 0; s < sr.length; s++) if (month <= sr[s].upToMonth) return { rate: sr[s].rate, cap: sr[s].cap, special: false };
      }
      var together = caseT === 'together' && childUnder18m && otherMonths >= 1;
      var shared = together ? Math.min(myMonths, otherMonths, 6) : 0;
      if (together && month <= shared) {
        return { rate: 1.0, cap: P.togetherCaps[month - 1], special: true };
      }
      for (var i = 0; i < P.general.length; i++) if (month <= P.general[i].upToMonth) return { rate: P.general[i].rate, cap: P.general[i].cap, special: false };
      return { rate: 0.8, cap: P.general[P.general.length - 1].cap, special: false };
    }

    function buildRows(myMonths, otherMonths, caseT) {
      var rows = [];
      for (var m = 1; m <= myMonths; m++) {
        var cfg = capRow(m, myMonths, otherMonths, caseT);
        var raw = wage * cfg.rate;
        var amount = wage > 0 ? Math.round(Math.min(Math.max(raw, P.floor), cfg.cap)) : 0;
        rows.push({
          month: m, rate: cfg.rate, cap: cfg.cap, special: cfg.special,
          raw: Math.round(raw), amount: amount,
          capApplied: wage > 0 && raw > cfg.cap,
          floorApplied: wage > 0 && raw < P.floor
        });
      }
      return rows;
    }
    function sumRows(rows) { var t = 0; for (var i = 0; i < rows.length; i++) t += rows[i].amount; return t; }

    var togetherApplied = caseType === 'together' && childUnder18m && spouseMonths >= 1;
    var sharedMonths = togetherApplied ? Math.min(months, spouseMonths, 6) : 0;
    var rows = buildRows(months, spouseMonths, caseType);
    var normalRows = buildRows(months, 0, 'normal');
    var spouseRows = togetherApplied ? buildRows(spouseMonths, months, 'together') : [];
    var total = sumRows(rows);
    var normalTotal = sumRows(normalRows);
    var spouseTotal = sumRows(spouseRows);
    var peak = 0;
    for (var k = 0; k < rows.length; k++) if (rows[k].amount > peak) peak = rows[k].amount;

    return {
      monthlyWage: wage,
      months: months,
      caseType: caseType,
      appliedType: caseType === 'single' ? 'single' : (togetherApplied ? 'together' : 'normal'),
      togetherApplied: togetherApplied,
      sharedMonths: sharedMonths,
      spouseMonths: spouseMonths,
      childUnder18m: childUnder18m,
      insured180: insured180,
      rows: rows,
      total: total,
      monthlyAverage: months > 0 ? Math.round(total / months) : 0,
      firstMonth: rows.length ? rows[0].amount : 0,
      peakMonth: peak,
      normalTotal: normalTotal,
      gain: total - normalTotal,
      gainByShared: togetherApplied ? (total - normalTotal) : 0,
      spouseRows: spouseRows,
      spouseTotal: spouseTotal,
      coupleTotal: total + (togetherApplied ? spouseTotal : 0),
      below30Days: months * 30 < P.minLeaveDays
    };
  }

  /* ---------- 3-5. 중도퇴사 급여 ---------- */
  function daysInMonthOf(year, month) {
    return new Date(Date.UTC(year, month, 0)).getUTCDate();
  }

  function calcMidResignationPay(input) {
    var R = RATES_2026;
    var inp = input || {};
    var monthlySalary = Math.max(0, Math.round(safeNumber(inp.monthlySalaryWon, 0)));
    var mealWon = Math.max(0, Math.round(safeNumber(inp.mealWon, 0)));
    var year = Math.round(safeNumber(inp.year, 2026));
    var month = clamp(Math.round(safeNumber(inp.month, 12)), 1, 12);
    var dim = daysInMonthOf(year, month);
    var lastWorkDay = clamp(Math.round(safeNumber(inp.lastWorkDay, 15)), 1, dim);
    var workDays = lastWorkDay; // 1일부터 마지막 근무일까지(양일 포함)
    var scheduledTotal = Math.max(1, Math.round(safeNumber(inp.scheduledWorkDays, 22)));
    var defaultScheduledWorked = Math.round(scheduledTotal * workDays / dim);
    var scheduledWorked = clamp(Math.round(safeNumber(inp.workedScheduledDays, defaultScheduledWorked)), 0, scheduledTotal);
    var method = inp.method === 'scheduled' ? 'scheduled' : 'calendar';
    var age = Math.max(0, safeNumber(inp.age, 40));
    var family = clamp(Math.round(safeNumber(inp.familyCount, 1)), 1, 11);
    var childCount = Math.max(0, Math.round(safeNumber(inp.childCreditCount, 0)));
    var workedFromFirstDay = inp.workedFromFirstDay !== false;

    var calendarPay = Math.round(monthlySalary * workDays / dim);
    var scheduledPay = Math.round(monthlySalary * scheduledWorked / scheduledTotal);
    var grossPay = method === 'scheduled' ? scheduledPay : calendarPay;
    var workRatio = method === 'scheduled'
      ? (scheduledTotal > 0 ? scheduledWorked / scheduledTotal : 0)
      : (workDays / dim);

    var mealCap = Math.min(mealWon, R.mealNonTaxMonthly);
    var mealNonTax = Math.round(mealCap * workRatio);
    var taxablePay = Math.max(0, grossPay - mealNonTax);
    var fullMonthTaxable = Math.max(0, monthlySalary - mealCap);

    // 퇴사월 4대보험:
    //  - 국민연금·건강보험(장기요양 포함): 상실일 전날이 속한 달까지 한 달치 전액 부과 (일할계산 없음)
    //  - 고용보험: 실제 지급한 보수 기준으로 원천공제 (일할 급여 × 0.9%), 만 65세 이상 제외
    //  - 이 달 중간에 입사해 같은 달에 퇴사한 경우(1일 입사 제외): 국민연금·건강보험은 이 달 미부과
    var npsBase = clamp(floorTo(fullMonthTaxable, 1000), R.nps.floor, R.nps.cap);
    var npsFull = floorTo(npsBase * R.nps.employee, 10);
    var healthBase = clamp(fullMonthTaxable, R.health.floorBase, R.health.capBase);
    var healthFull = floorTo(healthBase * R.health.employee, 10);
    var ltcFull = floorTo(healthFull * R.ltc.toHealth, 10);
    if (monthlySalary <= 0) { npsFull = 0; healthFull = 0; ltcFull = 0; }
    var employmentExempt = age >= R.employment.exemptAge;
    var employment = employmentExempt ? 0 : floorTo(taxablePay * R.employment.employee, 10);

    var nps = workedFromFirstDay ? npsFull : 0;
    var health = workedFromFirstDay ? healthFull : 0;
    var ltc = workedFromFirstDay ? ltcFull : 0;
    var insTotal = nps + health + ltc + employment;

    var tax = calcWithholding(taxablePay, family, childCount);
    var taxTotal = tax.total;
    var netPay = grossPay - insTotal - taxTotal;

    return {
      year: year, month: month, daysInMonth: dim,
      workDays: workDays, lastWorkDay: lastWorkDay,
      workRatio: workRatio,
      method: method,
      calendarPay: calendarPay, scheduledPay: scheduledPay,
      scheduledTotal: scheduledTotal, scheduledWorked: scheduledWorked,
      monthlySalary: monthlySalary,
      mealWon: mealWon, mealCap: mealCap, mealNonTax: mealNonTax,
      grossPay: grossPay, taxablePay: taxablePay,
      fullMonthTaxable: fullMonthTaxable,
      workedFromFirstDay: workedFromFirstDay,
      npsBase: npsBase, nps: nps, npsFull: npsFull,
      healthBase: healthBase, health: health, healthFull: healthFull,
      ltc: ltc, ltcFull: ltcFull,
      employment: employment, employmentExempt: employmentExempt,
      insTotal: insTotal,
      taxBase: tax.baseTax, childCreditMonthly: tax.childCredit,
      incomeTax: tax.incomeTax, localTax: tax.localTax, taxTotal: taxTotal,
      netPay: netPay,
      takeHomeRatio: grossPay > 0 ? netPay / grossPay : 0,
      age: age, familyCount: family, childCreditCount: childCount
    };
  }

  /* ---------- 3-6. 시각화 데이터 (순수 함수) ---------- */
  function buildYearEndViz(res) {
    var r = res || {};
    var gross = Math.max(0, safeNumber(r.gross, 0));
    function ratio(v) { return gross > 0 ? Math.max(0, Math.min(1, v / gross)) : 0; }
    var insurance = Math.max(0, safeNumber(r.insuranceDeduction, 0));
    var segs = [
      { key: 'earned', label: '근로소득공제', value: Math.max(0, safeNumber(r.earnedDeduction, 0)) },
      { key: 'personal', label: '인적공제', value: Math.max(0, safeNumber(r.personalDeduction, 0)) },
      { key: 'insurance', label: '연금·건강·고용보험료', value: insurance },
      { key: 'housing', label: '주택자금 이자', value: Math.max(0, safeNumber(r.mortgageInterestWon, 0)) },
      { key: 'otherded', label: '신용카드 등 소득공제', value: Math.max(0, safeNumber(r.otherIncomeDeduction, 0)) },
      { key: 'taxbase', label: '과세표준(세금 기준)', value: Math.max(0, safeNumber(r.taxBase, 0)) }
    ];
    segs.forEach(function (s) { s.ratio = ratio(s.value); });
    var computed = Math.max(0, safeNumber(r.computedTax, 0));
    function cRow(key, label, value) {
      var v = Math.max(0, safeNumber(value, 0));
      return { key: key, label: label, value: v, ratio: computed > 0 ? Math.min(1, v / computed) : 0 };
    }
    var creditRows = [
      cRow('earned', '근로소득세액공제', r.earnedCredit),
      cRow('child', '자녀·출산·결혼', (r.childCredit || 0) + (r.birthCredit || 0) + (r.marriageCredit || 0)),
      cRow('pension', '연금계좌 세액공제', r.pensionCredit),
      cRow('special', '보험료·의료비·교육비·기부금', r.specialTaxCreditUsed),
      cRow('rent', '월세 세액공제', r.rentCreditUsed),
      cRow('standard', '표준세액공제', r.standardCredit)
    ].filter(function (x) { return x.value > 0 && computed > 0; });
    var paid = Math.max(0, safeNumber(r.paidTotal, 0));
    var decision = Math.max(0, safeNumber(r.totalDecision, 0));
    var scale = Math.max(paid, decision, 1);
    return {
      gross: gross,
      deductionSegments: segs,
      taxBaseRatio: ratio(r.taxBase),
      computedTax: computed,
      creditRows: creditRows,
      appliedCredit: Math.max(0, safeNumber(r.appliedCredit, 0)),
      payments: [
        { key: 'paid', label: '이미 낸 세금 (기납부)', value: paid, ratio: paid / scale },
        { key: 'decision', label: '최종 낼 세금 (결정세액)', value: decision, ratio: decision / scale }
      ],
      paidTotal: paid,
      decisionTotal: decision,
      refund: safeNumber(r.refund, 0),
      refundRatio: Math.max(-1, Math.min(1, safeNumber(r.refundRate, 0))),
      isRefund: safeNumber(r.refund, 0) > 0
    };
  }

  function buildOvertimeViz(res) {
    var r = res || {};
    var total = Math.max(0, safeNumber(r.weeklyTotal, 0));
    function ratio(v) { return total > 0 ? Math.max(0, Math.min(1, v / total)) : 0; }
    var comps = [
      { key: 'base', label: '소정근로 급여', value: Math.max(0, safeNumber(r.weeklyBase, 0)) },
      { key: 'weekholiday', label: '주휴수당', value: Math.max(0, safeNumber(r.weeklyHolidayPay, 0)) },
      { key: 'overtime', label: '연장근로수당', value: Math.max(0, safeNumber(r.overtimePay, 0)) },
      { key: 'night', label: '야간가산', value: Math.max(0, safeNumber(r.nightPremium, 0)) },
      { key: 'holidaywork', label: '휴일근로수당', value: Math.max(0, safeNumber(r.holidayPay, 0)) }
    ];
    comps.forEach(function (c) { c.ratio = ratio(c.value); });
    var over5 = r.over5 !== false;
    var overtime = safeNumber(r.overtimeHours, 0) > 0;
    var night = safeNumber(r.nightHours, 0) > 0;
    var holiday = safeNumber(r.holidayHours, 0) > 0;
    var holidayOver8 = safeNumber(r.holidayOver8, 0) > 0;
    var rateRows = [
      { key: 'base', label: '소정근로', mult: 1.0, active: true, note: '약속한 근로시간' },
      { key: 'overtime', label: '주간 연장', mult: over5 ? 1.5 : 1.0, active: overtime, note: '연장 50% 가산' },
      { key: 'night', label: '야간 단독', mult: over5 ? 1.5 : 1.0, active: night, note: '야간 50% 가산' },
      { key: 'nightOvertime', label: '야간 연장', mult: over5 ? 2.0 : 1.0, active: overtime && night, note: '기본 + 연장 50% + 야간 50%' },
      { key: 'holiday8', label: '휴일 8시간 이내', mult: over5 ? 1.5 : 1.0, active: holiday, note: '휴일 50% 가산' },
      { key: 'holidayOver', label: '휴일 8시간 초과', mult: over5 ? 2.5 : 1.0, active: holidayOver8, note: '휴일 100% + 연장 50% 가산' }
    ];
    rateRows.forEach(function (row) { row.barRatio = row.mult / 2.5; row.wage = Math.round(row.mult * safeNumber(r.hourly, 0)); });
    return {
      total: total,
      components: comps,
      rateRows: rateRows,
      scale: 2.5,
      effectiveHourly: safeNumber(r.effectiveHourly, 0),
      monthlyTotal: safeNumber(r.monthlyTotal, 0)
    };
  }

  function buildParentalViz(res) {
    var r = res || {};
    var rows = r.rows || [];
    var scale = 4500000;
    var maxAmount = 0;
    rows.forEach(function (row) { if (row.amount > maxAmount) maxAmount = row.amount; });
    var chartScale = Math.max(scale, maxAmount, 1);
    var chartRows = rows.map(function (row) {
      return {
        month: row.month, amount: row.amount,
        ratio: Math.max(0, Math.min(1, row.amount / chartScale)),
        special: !!row.special, capApplied: !!row.capApplied, floorApplied: !!row.floorApplied,
        isNormalCap: !row.special && row.month <= 6
      };
    });
    var normalTotal = Math.max(0, safeNumber(r.normalTotal, 0));
    var total = Math.max(0, safeNumber(r.total, 0));
    var compareScale = Math.max(normalTotal, total, 1);
    return {
      rows: chartRows,
      chartScale: chartScale,
      capScale: scale,
      total: total,
      normalTotal: normalTotal,
      gain: safeNumber(r.gain, 0),
      togetherApplied: !!r.togetherApplied,
      compare: [
        { key: 'normal', label: '일반 육아휴직급여 (혼자 사용)', value: normalTotal, ratio: normalTotal / compareScale },
        { key: 'plan', label: r.appliedType === 'single' ? '한부모 특례 적용' : (r.togetherApplied ? '부모함께육아휴직제 적용' : '현재 선택 (일반)'), value: total, ratio: total / compareScale }
      ],
      coupleTotal: Math.max(0, safeNumber(r.coupleTotal, 0)),
      spouseTotal: Math.max(0, safeNumber(r.spouseTotal, 0))
    };
  }

  function buildMidResignationViz(res) {
    var r = res || {};
    var gross = Math.max(0, safeNumber(r.grossPay, 0));
    function ratio(v) { return gross > 0 ? Math.max(0, Math.min(1, v / gross)) : 0; }
    var cal = Math.max(0, safeNumber(r.calendarPay, 0));
    var sch = Math.max(0, safeNumber(r.scheduledPay, 0));
    var mScale = Math.max(cal, sch, 1);
    var comps = [
      { key: 'netpay', label: '실수령액', value: Math.max(0, safeNumber(r.netPay, 0)) },
      { key: '4ins', label: '4대보험', value: Math.max(0, safeNumber(r.insTotal, 0)) },
      { key: 'taxy', label: '세금', value: Math.max(0, safeNumber(r.taxTotal, 0)) }
    ];
    comps.forEach(function (c) { c.ratio = ratio(c.value); });
    var insScale = Math.max(r.insTotal || 0, 1);
    var insRows = [
      { key: 'nps', label: '국민연금', value: r.nps || 0, ratio: r.insTotal > 0 ? r.nps / insScale : 0 },
      { key: 'health', label: '건강보험', value: r.health || 0, ratio: r.insTotal > 0 ? r.health / insScale : 0 },
      { key: 'ltc', label: '장기요양', value: r.ltc || 0, ratio: r.insTotal > 0 ? r.ltc / insScale : 0 },
      { key: 'employment', label: '고용보험', value: r.employment || 0, ratio: r.insTotal > 0 ? r.employment / insScale : 0 }
    ];
    return {
      grossPay: gross,
      methods: [
        { key: 'calendar', label: '달력 날짜 기준', value: cal, ratio: cal / mScale, picked: r.method !== 'scheduled', sub: '1일~' + (r.lastWorkDay || 0) + '일 / ' + (r.daysInMonth || 0) + '일' },
        { key: 'scheduled', label: '일하기로 정한 날 기준', value: sch, ratio: sch / mScale, picked: r.method === 'scheduled', sub: (r.scheduledWorked || 0) + '일 / ' + (r.scheduledTotal || 0) + '일' }
      ],
      components: comps,
      insRows: insRows,
      takeHomeRatio: safeNumber(r.takeHomeRatio, 0)
    };
  }

  var Core = {
    RATES_2026: RATES_2026,
    floorTo: floorTo,
    toWon: toWon,
    earnedIncomeDeduction: earnedIncomeDeduction,
    bracketTax: bracketTax,
    calcEarnedIncomeTaxCredit: calcEarnedIncomeTaxCredit,
    calcChildTaxCredit: calcChildTaxCredit,
    calcBirthTaxCredit: calcBirthTaxCredit,
    calcCreditCardDeduction: calcCreditCardDeduction,
    tableBaseTax: tableBaseTax,
    calcWithholding: calcWithholding,
    calcYearEndTax: calcYearEndTax,
    calcOvertimePay: calcOvertimePay,
    calcParentalLeaveBenefit: calcParentalLeaveBenefit,
    calcMidResignationPay: calcMidResignationPay,
    buildYearEndViz: buildYearEndViz,
    buildOvertimeViz: buildOvertimeViz,
    buildParentalViz: buildParentalViz,
    buildMidResignationViz: buildMidResignationViz
  };
  global.WorkplaceCalcExtra2 = Core;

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
  function legendHtml(items, dotMap) {
    return items.map(function (it) {
      return '<li><i class="dot ' + (dotMap[it.key] || 'dot-net') + '"></i>' + esc(it.label) +
        ' <b>' + won(it.value) + '</b>' + (it.ratio !== undefined ? ' <em>' + pct(it.ratio, 1) + '</em>' : '') + '</li>';
    }).join('');
  }

  /* ---------- 4-0. 빠른 선택 칩 (누구나 쉽게) ---------- */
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
  function updateByTarget(targetId) {
    if (targetId.indexOf('ye-') === 0) updateYearEnd();
    else if (targetId.indexOf('ot-') === 0) updateOvertime();
    else if (targetId.indexOf('pl-') === 0) updateParental();
    else if (targetId.indexOf('mr-') === 0) updateMidResignation();
  }
  Array.prototype.slice.call(document.querySelectorAll('.preset-chip')).forEach(function (chip) {
    chip.addEventListener('click', function () {
      var targetId = chip.getAttribute('data-preset-target');
      var el = $(targetId);
      if (!el) return;
      var v = chip.getAttribute('data-preset-value');
      if (v === null) return;
      el.value = v;
      updateByTarget(targetId);
      syncPresetChips(targetId);
    });
  });

  /* ============================================================
     5. 연말정산 환급금 계산기 UI
     ============================================================ */
  /* ‘공제 항목 모두 0으로 비우기’ — 처음 채워진 예시 공제값을 0으로 되돌립니다(총급여·가족·자녀 유지) */
  var YE_CLEAR_ZERO_IDS = [
    'ye-elderly', 'ye-disabled', 'ye-savings', 'ye-irp',
    'ye-card-credit', 'ye-card-check', 'ye-card-traditional', 'ye-card-transit', 'ye-card-culture',
    'ye-life-insurance', 'ye-disabled-insurance',
    'ye-medical-general', 'ye-medical-self', 'ye-medical-infertility',
    'ye-edu-pre-amount', 'ye-edu-uni-amount', 'ye-edu-self',
    'ye-donation', 'ye-rent', 'ye-mortgage', 'ye-other-deduction', 'ye-housing-savings'
  ];
  var YE_CLEAR_SELECT_IDS = [['ye-extra', 'none'], ['ye-birth', 'none'], ['ye-card-kids', '0'], ['ye-edu-pre-count', '0'], ['ye-edu-uni-count', '0']];

  function clearYearEndDeductions() {
    function apply(el, v) {
      if (!el) return;
      el.value = v;
      try {
        if (typeof el.dispatchEvent === 'function' && typeof Event === 'function') el.dispatchEvent(new Event('input', { bubbles: true }));
      } catch (err) {}
    }
    YE_CLEAR_ZERO_IDS.forEach(function (id) { apply($(id), '0'); });
    YE_CLEAR_SELECT_IDS.forEach(function (pair) { apply($(pair[0]), pair[1]); });
    updateYearEnd();
  }

  function updateYearEnd() {
    var res = calcYearEndTax({
      grossWon: toWon(readNum('ye-gross', 0)),
      familyCount: parseInt($('ye-family').value, 10) || 1,
      elderlyCount: readNum('ye-elderly', 0),
      disabledCount: readNum('ye-disabled', 0),
      extraType: $('ye-extra').value,
      childCreditCount: parseInt($('ye-children').value, 10) || 0,
      birthType: $('ye-birth').value,
      married: !!($('ye-married') && $('ye-married').checked),
      savingsWon: toWon(readNum('ye-savings', 0)),
      irpWon: toWon(readNum('ye-irp', 0)),
      card: {
        credit: toWon(readNum('ye-card-credit', 0)),
        check: toWon(readNum('ye-card-check', 0)),
        traditional: toWon(readNum('ye-card-traditional', 0)),
        transit: toWon(readNum('ye-card-transit', 0)),
        culture: toWon(readNum('ye-card-culture', 0)),
        childCount: parseInt($('ye-card-kids').value, 10) || 0
      },
      mortgageInterestWon: toWon(readNum('ye-mortgage', 0)),
      otherDeductionWon: toWon(readNum('ye-other-deduction', 0)),
      housingSavingsDeductionWon: toWon(readNum('ye-housing-savings', 0)),
      lifeInsuranceWon: toWon(readNum('ye-life-insurance', 0)),
      disabledInsuranceWon: toWon(readNum('ye-disabled-insurance', 0)),
      medicalGeneralWon: toWon(readNum('ye-medical-general', 0)),
      medicalSelfWon: toWon(readNum('ye-medical-self', 0)),
      medicalInfertilityWon: toWon(readNum('ye-medical-infertility', 0)),
      eduPreAmountWon: toWon(readNum('ye-edu-pre-amount', 0)),
      eduPreCount: parseInt($('ye-edu-pre-count').value, 10) || 0,
      eduUniAmountWon: toWon(readNum('ye-edu-uni-amount', 0)),
      eduUniCount: parseInt($('ye-edu-uni-count').value, 10) || 0,
      eduSelfWon: toWon(readNum('ye-edu-self', 0)),
      donationWon: toWon(readNum('ye-donation', 0)),
      monthlyRentWon: toWon(readNum('ye-rent', 0)),
      paidIncomeTaxWon: toWon(readNum('ye-paid', 0))
    });

    // 결과 대표 숫자
    var refund = res.refund;
    setText('ye-refund', refund > 0 ? '환급 ' + won(refund) : (refund < 0 ? '추가 납부 ' + won(-refund) : '환급·납부 없음'));
    setText('ye-refund-sub', res.gross > 0
      ? '결정세액 ' + won(res.totalDecision) + ' · 기납부 ' + won(res.paidTotal) + ' (' + (res.paidByUser ? '원천징수영수증 입력' : '간이세액표 추정') + ')'
      : '총급여를 입력하면 예상 환급액이 계산됩니다.');
    var badge = $('ye-badge');
    if (badge) {
      badge.textContent = refund > 0 ? '환급 예상' : (refund < 0 ? '추가 납부 예상' : '정산 없음');
      badge.className = 'viz-badge' + (refund > 0 ? ' is-refund' : (refund < 0 ? ' is-due' : ''));
    }

    $('ye-snapshot').innerHTML =
      '<span>총급여 <b>' + won(res.gross) + '</b></span>' +
      '<span>과세표준 <b>' + won(res.taxBase) + '</b></span>' +
      '<span>산출세액 <b>' + won(res.computedTax) + '</b></span>' +
      '<span>세액공제 <b>' + won(res.appliedCredit) + '</b></span>' +
      '<span>결정세액 <b>' + won(res.decisionTax) + ' + 지방세 ' + won(res.localTax) + '</b></span>';

    // 시각화
    var viz = buildYearEndViz(res);
    var segMap = {};
    viz.deductionSegments.forEach(function (s) { segMap[s.key] = s; });
    ['earned', 'personal', 'insurance', 'housing', 'otherded', 'taxbase'].forEach(function (k) {
      var el = $('ye-seg-' + k);
      if (el) el.style.width = (segMap[k].ratio * 100).toFixed(1) + '%';
    });
    var dotMap = { earned: 'dot-net', personal: 'dot-nps', insurance: 'dot-health', housing: 'dot-leave', otherded: 'dot-ltc', taxbase: 'dot-er' };
    $('ye-ded-legend').innerHTML = viz.deductionSegments.map(function (s) {
      return '<li><i class="dot ' + dotMap[s.key] + '"></i>' + esc(s.label) + ' <b>' + won(s.value) + '</b> <em>' + pct(s.ratio, 1) + '</em></li>';
    }).join('');

    if (viz.creditRows.length) {
      $('ye-credit-rows').innerHTML = viz.creditRows.map(function (c) {
        return '<div class="ye-credit-row">' +
          '<b>' + esc(c.label) + '</b>' +
          '<div class="viz-track"><span class="viz-fill" style="width:' + (c.ratio * 100).toFixed(1) + '%"></span></div>' +
          '<span class="ye-val">−' + won(c.value) + '</span></div>';
      }).join('');
    } else {
      $('ye-credit-rows').innerHTML = '<div class="viz-note">산출세액이 없어 적용되는 세액공제가 없습니다.</div>';
    }

    $('ye-compare').innerHTML =
      '<div class="compare-head"><h3>이미 낸 세금과 최종 낼 세금</h3>' +
      '<span class="compare-badge">' + (refund > 0 ? '돌려받을 돈 ' + won(refund) : (refund < 0 ? '더 낼 돈 ' + won(-refund) : '정산 없음')) + '</span></div>' +
      '<p class="compare-sub">매달 회사가 미리 뗀 세금(기납부)보다 1년 동안의 실제 세금(결정세액)이 적으면 차액을 돌려받습니다.</p>' +
      viz.payments.map(function (p) {
        return '<div class="cmp-row"><div class="cmp-head"><span class="cmp-name">' + esc(p.label) + '</span>' +
          '<span class="cmp-note">' + won(p.value) + '</span></div>' +
          '<div class="cmp-track"><span class="cmp-fill" style="width:' + (p.ratio * 100).toFixed(1) + '%;background:' + (p.key === 'paid' ? 'linear-gradient(90deg,#64748b,#cbd5e1)' : 'linear-gradient(90deg,#3730a3,#818cf8)') + '"></span></div></div>';
      }).join('') +
      '<p class="compare-foot">' + (refund > 0
        ? '예상 환급액 ' + won(refund) + ' (소득세 ' + won(res.refundIncome) + ' + 지방소득세 ' + won(res.refundLocal) + '). 결정세액은 0원 아래로 내려가지 않습니다.'
        : (refund < 0
          ? '예상 추가 납부액 ' + won(-refund) + ' (소득세 ' + won(-res.refundIncome) + ' + 지방소득세 ' + won(-res.refundLocal) + '). 회사가 2월 급여에서 정산하거나 분납(10만원 초과 시 2~4월)합니다.'
          : '기납부 세액과 결정세액이 같습니다.')) + '</p>';

    // 계산 내역
    var cardSub = '신용카드 ' + won(res.creditCard.usage.credit) + ' 등 사용 → 공제 ' + won(res.creditCard.deduction);
    if (res.creditCard.totalUsage > 0 && res.creditCard.totalUsage <= res.creditCard.threshold) {
      cardSub = '사용액 ' + won(res.creditCard.totalUsage) + '이 총급여 25%(' + won(res.creditCard.threshold) + ') 이하여서 공제 0원';
    }
    var rows = [
      { k: '총급여', sub: '1년 동안 받은 급여에서 비과세를 뺀 금액', v: won(res.gross), cls: 'is-em' },
      { k: '근로소득공제', sub: '직장인 기본 공제 (한도 2,000만원)', v: '−' + won(res.earnedDeduction) },
      { k: '근로소득금액', sub: '총급여 − 근로소득공제', v: won(res.earnedIncome) },
      { k: '인적공제', sub: '기본 ' + res.familyCount + '명 × 150만원' + (res.elderlyDeduction ? ' + 경로우대 ' + won(res.elderlyDeduction) : '') + (res.disabledDeduction ? ' + 장애인 ' + won(res.disabledDeduction) : '') + (res.extraDeduction ? ' + ' + (res.extraType === 'single' ? '한부모' : '부녀자') + ' ' + won(res.extraDeduction) : ''), v: '−' + won(res.personalDeduction) },
      { k: '연금보험료 공제', sub: '국민연금 본인 부담 4.75% × 12개월 추정', v: '−' + won(res.pensionInsuranceDeduction) },
      { k: '특별소득공제', sub: '건강보험·장기요양·고용보험 본인 부담 추정' + (res.mortgageInterestWon ? ' + 주택자금 ' + won(res.mortgageInterestWon) : ''), v: '−' + won(res.specialIncomeDeduction) },
      { k: '신용카드 등 소득공제', sub: cardSub, v: '−' + won(res.creditCard.deduction) },
      ...(res.otherDeductionWon ? [{ k: '기타 소득공제', sub: '노란우산·우리사주 등 입력값', v: '−' + won(res.otherDeductionWon) }] : []),
      ...(res.housingSavingsDeductionWon ? [{ k: '주택마련저축 소득공제', sub: '입력값 (표준세액공제와 중복 불가)', v: '−' + won(res.housingSavingsDeductionWon) }] : []),
      { k: '과세표준', sub: '세금을 매기는 기준 금액 (총급여 − 모든 소득공제)', v: won(res.taxBase), cls: 'is-total' },
      { k: '산출세액', sub: '과세표준 × 기본세율(' + (res.marginalRate * 100).toFixed(0) + '% 구간)', v: won(res.computedTax) },
      { k: '근로소득세액공제', sub: '산출세액의 55%·30% 중 작은 금액, 총급여 한도 ' + won(res.earnedCreditLimit), v: '−' + won(res.earnedCredit) },
      ...(res.childCredit + res.birthCredit > 0 ? [{ k: '자녀·출산·입양 세액공제', sub: '자녀 ' + won(res.childCredit) + (res.birthCredit ? ' + 출산·입양 ' + won(res.birthCredit) : ''), v: '−' + won(res.childCredit + res.birthCredit) }] : []),
      ...(res.marriageCredit ? [{ k: '혼인세액공제', sub: '2026년 중 혼인신고 (생애 1회, 50만원)', v: '−' + won(res.marriageCredit) }] : []),
      ...(res.pensionCredit ? [{ k: '연금계좌 세액공제', sub: '연금저축·IRP 공제대상 ' + won(res.pensionEligible) + ' × ' + pct(res.pensionRate, 1), v: '−' + won(res.pensionCredit) }] : []),
      ...(res.specialTaxCreditUsed ? [{ k: '특별세액공제', sub: '보장성보험 ' + won(res.lifeCredit + res.disInsCredit) + ' + 의료비 ' + won(res.medicalCredit) + ' + 교육비 ' + won(res.educationCredit) + ' + 기부금 ' + won(res.donationCredit), v: '−' + won(res.specialTaxCreditUsed) }] : []),
      ...(res.rentCreditUsed ? [{ k: '월세 세액공제', sub: '공제대상 월세 ' + won(res.rentEligible) + ' × ' + pct(res.rentRate, 0), v: '−' + won(res.rentCreditUsed) }] : []),
      ...(res.standardCredit ? [{ k: '표준세액공제', sub: '특별세액공제 대신 받는 13만원', v: '−' + won(res.standardCredit) }] : []),
      { k: '세액공제 합계 (적용분)', sub: '산출세액 한도 안에서 적용', v: '−' + won(res.appliedCredit), cls: 'is-total' },
      { k: '결정세액 (소득세)', sub: '산출세액 − 세액공제 = 최종 소득세', v: won(res.decisionTax), cls: 'is-total' },
      { k: '지방소득세', sub: '결정세액의 10%', v: won(res.localTax) },
      { k: '기납부 세액', sub: '소득세 ' + won(res.paidIncome) + ' + 지방소득세 ' + won(res.paidLocal) + (res.paidByUser ? ' (입력값)' : ' (간이세액표 추정)'), v: won(res.paidTotal) },
      { k: refund >= 0 ? '돌려받을 세금 (환급)' : '더 낼 세금 (추가 납부)', sub: '기납부 − 결정세액(소득세+지방소득세)', v: refund >= 0 ? won(refund) : won(-refund), cls: 'is-plus' }
    ];
    $('ye-breakdown').innerHTML = kvHtml(rows);

    // 안내·경고
    var notes = [];
    if (!res.paidByUser && res.gross > 0) {
      notes.push('기납부 세액은 2026년 간이세액표로 <strong>매달 똑같이 뗀 경우</strong>를 추정한 값입니다. 상여·중도입사 등으로 실제와 다르면 원천징수영수증의 소득세 총액을 <strong>기납부 세액</strong> 칸에 넣어 보세요.');
    }
    if (res.standardCredit > 0) {
      notes.push('특별세액공제·월세 세액공제 합계가 13만원보다 적어 유리한 <strong>표준세액공제 13만원</strong>을 적용했습니다.');
    }
    if (res.creditCard.totalUsage > 0 && res.creditCard.deduction > 0) {
      notes.push('신용카드 등 소득공제는 기본한도 ' + won(res.creditCard.baseLimit) + '(자녀 가산 포함)을 넘으면 전통시장·대중교통·문화체육 사용분을 추가로 최대 ' + won(res.creditCard.addLimit) + '까지 공제했습니다.');
    }
    if (res.pensionExcess > 0) {
      notes.push('연금계좌 한도(연금저축 600만 + IRP 합산 900만원)를 넘은 ' + won(res.pensionExcess) + '은 세액공제되지 않았습니다.');
    }
    if (res.donationEligible < res.donationCap && res.donationEligible >= 0) { /* noop */ }
    if (res.medicalTaxable && res.medGeneralCapped) {
      notes.push('그 외 부양가족 의료비는 연 700만원까지만 공제됩니다.');
    }
    $('ye-note').innerHTML = notes.length ? notes.map(function (n) { return '• ' + n; }).join('<br>') : '';

    var warns = [];
    if (res.gross > 0 && res.gross < 25000000) {
      warns.push('총급여가 2,500만원 이하이면 면세점 이하여서 내야 할 세금이 0원일 수 있고, 이미 뗀 세금은 전액 환급됩니다.');
    }
    if (res.extraType !== 'none' && !res.extraEligible) {
      warns.push('부녀자(50만원)·한부모(100만원) 추가공제는 종합소득금액 3,000만원 이하일 때만 받을 수 있어 반영하지 않았습니다.');
    }
    var rentInputWon = toWon(readNum('ye-rent', 0));
    if (rentInputWon > 0 && res.gross > 80000000) {
      warns.push('월세 세액공제는 총급여 8,000만원 이하 근로자만 받을 수 있어 반영하지 않았습니다.');
    }
    if (res.gross > 0 && res.paidByUser && Math.abs(res.paidIncome - res.estPaidIncome) > res.estPaidIncome * 0.3 && res.estPaidIncome > 0) {
      warns.push('입력한 기납부 소득세(' + won(res.paidIncome) + ')가 간이세액표 추정치(' + won(res.estPaidIncome) + ')와 차이가 큽니다. 원천징수영수증의 총급여·기납부세액을 확인해 주세요.');
    }
    setWarning('ye-warning', warns);

    ['ye-gross', 'ye-family', 'ye-savings', 'ye-irp', 'ye-card-credit', 'ye-card-check'].forEach(syncPresetChips);
  }

  /* ============================================================
     6. 주휴·연장수당 계산기 UI
     ============================================================ */
  function updateOvertime() {
    var mode = $('ot-mode').value;
    var hourlyField = $('ot-hourly-field');
    var monthlyField = $('ot-monthly-field');
    if (hourlyField) hourlyField.hidden = mode !== 'hourly';
    if (monthlyField) monthlyField.hidden = mode !== 'monthly';

    var res = calcOvertimePay({
      mode: mode,
      hourlyWon: readNum('ot-hourly', 0),
      monthlyOrdinaryWon: toWon(readNum('ot-monthly', 350)),
      weeklyHours: readNum('ot-weekly-hours', 40),
      attendedAll: !!($('ot-attend') && $('ot-attend').checked),
      workplaceSize: $('ot-size').value,
      overtimeHours: readNum('ot-overtime', 0),
      nightHours: readNum('ot-night', 0),
      holidayHours: readNum('ot-holiday', 0)
    });

    setText('ot-total', won(res.weeklyTotal));
    setText('ot-total-sub', res.hourly > 0
      ? '시급 ' + won(res.hourly) + ' 기준 · 주 ' + (res.weeklyHours + res.overtimeHours + res.holidayHours) + '시간 근무 · 월 약 ' + won(res.monthlyTotal) + ' (월 환산 4.345주)'
      : '시급(또는 월 통상임금)을 입력하면 주휴·가산수당이 계산됩니다.');
    var badge = $('ot-badge');
    if (badge) badge.textContent = res.over5 ? '5인 이상 사업장' : '5인 미만 사업장';
    var snap = $('ot-snapshot');
    if (snap) {
      snap.innerHTML =
        '<span>' + (mode === 'monthly' ? '통상시급 ' : '시급 ') + '<b>' + won(res.hourly) + '</b></span>' +
        '<span>주휴시간 <b>' + res.weeklyHolidayHours.toFixed(1) + '시간</b></span>' +
        '<span>주휴수당 <b>' + won(res.weeklyHolidayPay) + '</b></span>' +
        '<span>월 주휴수당 <b>' + won(res.monthlyHolidayPay) + '</b></span>' +
        '<span>시간당 평균 <b>' + won(Math.round(res.effectiveHourly)) + '</b></span>';
    }

    var viz = buildOvertimeViz(res);
    var compMap = {};
    viz.components.forEach(function (c) { compMap[c.key] = c; });
    ['base', 'weekholiday', 'overtime', 'night', 'holidaywork'].forEach(function (k) {
      var el = $('ot-seg-' + k);
      if (el) el.style.width = (compMap[k].ratio * 100).toFixed(1) + '%';
    });
    var dotMap = { base: 'dot-net', weekholiday: 'dot-used', overtime: 'dot-bonus', night: 'dot-ins', holidaywork: 'dot-unused' };
    $('ot-legend').innerHTML = viz.components.map(function (c) {
      return '<li><i class="dot ' + dotMap[c.key] + '"></i>' + esc(c.label) + ' <b>' + won(c.value) + '</b> <em>' + pct(c.ratio, 1) + '</em></li>';
    }).join('');
    $('ot-rate-rows').innerHTML = viz.rateRows.map(function (row) {
      return '<div class="mini-bar-row" style="' + (row.active ? '' : 'opacity:.45') + '">' +
        '<span class="mini-bar-label">' + esc(row.label) + '</span>' +
        '<div class="viz-track mini-track"><span class="viz-fill viz-fill-credit" style="width:' + (row.barRatio * 100).toFixed(1) + '%"></span></div>' +
        '<b class="mini-bar-val">' + (Math.round(row.mult * 100) / 100) + '배 · ' + won(row.wage) + '</b></div>';
    }).join('');

    var rows = [
      { k: mode === 'monthly' ? '통상시급' : '시급', sub: mode === 'monthly' ? '월 통상임금 ' + won(res.monthlyOrdinary) + ' ÷ 209시간 (원 단위 절사)' : '입력한 시급', v: won(res.hourly), cls: 'is-em' },
      { k: '주 소정근로 급여', sub: '1주 ' + res.weeklyHours + '시간 × 시급', v: won(res.weeklyBase) },
      { k: '주휴수당', sub: res.holidayEligible ? '주휴 ' + res.weeklyHolidayHours.toFixed(1) + '시간 × 시급 (' + res.weeklyHours + '시간 ÷ 40 × 8)' : (res.meetsMinHours ? '소정근로일 결근으로 주휴수당 없음' : '1주 소정근로 15시간 미만으로 주휴수당 없음'), v: won(res.weeklyHolidayPay) },
      { k: '연장근로수당', sub: res.overtimeHours + '시간 × 시급 × ' + (res.overtimeMultiplier * 100).toFixed(0) + '%' + (res.over5 ? ' (가산 50%)' : ' (5인 미만 가산 없음)'), v: won(res.overtimePay) },
      { k: '야간근로 가산', sub: res.over5 ? res.nightHours + '시간 × 시급 × 50% (기본급은 위 급여에 포함)' : '5인 미만 사업장은 야간 가산 없음', v: won(res.nightPremium) },
      { k: '휴일근로수당', sub: res.over5 ? '8시간 이내 ' + res.holidayIn8 + '시간 × 150%' + (res.holidayOver8 > 0 ? ' + 초과 ' + res.holidayOver8 + '시간 × 250%' : '') : '5인 미만 사업장은 휴일 가산 없음', v: won(res.holidayPay) },
      { k: '이번 주 예상 급여 합계', sub: '소정근로 + 주휴 + 연장 + 야간 + 휴일', v: won(res.weeklyTotal), cls: 'is-total' },
      { k: '월 환산', sub: '주 급여 × 4.345주', v: won(res.monthlyTotal) },
      { k: '연 환산', sub: '주 급여 × 52.14주', v: won(res.annualTotal) }
    ];
    $('ot-breakdown').innerHTML = kvHtml(rows);

    var notes = [];
    if (res.weeklyHolidayHours > 0) {
      notes.push('주휴수당은 <strong>1주 소정근로시간 ÷ 40 × 8시간</strong>(최대 8시간) × 시급입니다. 40시간을 넘겨 일해도 주휴시간은 최대 8시간까지만 인정됩니다.');
    }
    if (res.holidayOver8 > 0 && res.over5) {
      notes.push('휴일근로가 8시간을 넘으면 8시간 이내는 <strong>150%</strong>, 8시간 초과분은 휴일 가산 100%에 연장 가산 50%를 더해 <strong>250%</strong>입니다(고용노동부 행정해석).');
    }
    if (res.overtimeHours > 0 && res.over5) {
      notes.push('야간(밤 10시~아침 6시) 연장근로는 기본 100% + 연장 50% + 야간 50% = <strong>200%</strong>입니다. 야간근로시간은 연장·휴일근로와 겹쳐도 모두 적어 주세요.');
    }
    $('ot-note').innerHTML = notes.length ? notes.map(function (n) { return '• ' + n; }).join('<br>') : '';

    var warns = [];
    if (res.belowMinimumWage) warns.push('시급 ' + won(res.hourly) + '은 2026년 최저임금 ' + won(RATES_2026.minimumWage.hourly) + '보다 낮습니다. 2026년 최저임금 이상으로 지급해야 합니다.');
    if (!res.over5) warns.push('상시 5명 미만 사업장에는 연장·야간·휴일 가산수당(근로기준법 제56조)과 주 12시간 연장 한도가 법으로 적용되지 않습니다. 근로계약에 가산 약정이 있으면 그 약정을 따릅니다. (주휴수당은 5인 미만도 지급)');
    if (!res.meetsMinHours && res.weeklyHours > 0) warns.push('1주 소정근로시간이 15시간 미만이면 주휴수당이 발생하지 않습니다.');
    if (res.meetsMinHours && !res.attendedAll) warns.push('소정근로일에 결근이 있으면 그 주의 주휴수당은 전액 발생하지 않습니다. (지각·조퇴·휴가는 결근으로 보지 않음)');
    if (res.overtimeLimitExceeded) warns.push('1주 연장근로가 12시간(휴일근로 포함 주 52시간 기준)을 넘습니다. 5인 이상 사업장은 근로자와 합의해도 1주 12시간을 넘길 수 없습니다.');
    setWarning('ot-warning', warns);

    ['ot-hourly', 'ot-monthly', 'ot-weekly-hours', 'ot-overtime', 'ot-night', 'ot-holiday'].forEach(syncPresetChips);
  }

  /* ============================================================
     7. 육아휴직급여 계산기 UI
     ============================================================ */
  function updateParental() {
    var res = calcParentalLeaveBenefit({
      monthlyOrdinaryWon: toWon(readNum('pl-wage', 0)),
      leaveMonths: parseInt($('pl-months').value, 10) || 12,
      caseType: $('pl-case').value,
      spouseLeaveMonths: parseInt($('pl-spouse-months').value, 10) || 0,
      childUnder18m: !!($('pl-child-under18') && $('pl-child-under18').checked),
      insured180: !!($('pl-insured') && $('pl-insured').checked)
    });

    var plUnmet = !res.insured180;
    setText('pl-total', won(res.total));
    setText('pl-total-sub', plUnmet
      ? '수급 요건 미충족(180일 미만) · 육아휴직 시작일 이전 고용보험 피보험 단위기간이 180일 이상이어야 급여를 받을 수 있습니다.'
      : (res.monthlyWage > 0
        ? '월 통상임금 ' + won(res.monthlyWage) + ' 기준 · ' + res.months + '개월 · 사후지급금 없이 매월 전액 지급 (세전)'
        : '월 통상임금을 입력하면 월별 예상 급여가 계산됩니다.'));
    var badge = $('pl-badge');
    if (badge) {
      badge.textContent = plUnmet ? '수급 요건 미충족(180일 미만)' : (res.appliedType === 'single' ? '한부모 특례' : (res.togetherApplied ? '부모함께육아휴직제' : '일반 육아휴직급여'));
      if (badge.className !== undefined) badge.className = 'viz-badge' + (plUnmet ? ' is-due' : '');
    }

    setText('pl-first-month', res.firstMonth > 0 ? won(res.firstMonth) : '—');
    setText('pl-peak-month', res.peakMonth > 0 ? won(res.peakMonth) : '—');
    setText('pl-couple-total', res.togetherApplied ? won(res.coupleTotal) : '—');
    setText('pl-avg-month', res.monthlyAverage > 0 ? won(res.monthlyAverage) : '—');
    setText('pl-gain', res.gain > 0 ? signedWon(res.gain) : '0원');

    var viz = buildParentalViz(res);
    $('pl-chart').innerHTML = viz.rows.map(function (row) {
      var cls = row.special ? '' : (row.capApplied ? ' is-cap' : ' is-normal');
      return '<div class="month-col' + cls + '" title="' + row.month + '개월째 ' + won(row.amount) + '">' +
        '<span class="month-bar" style="height:' + Math.max(3, row.ratio * 100).toFixed(1) + '%"></span>' +
        '<span class="month-label">' + row.month + '</span></div>';
    }).join('');
    setText('pl-chart-note', res.rows.length
      ? res.months + '개월 중 최대 ' + won(res.peakMonth) + ' · 월 평균 ' + won(res.monthlyAverage) + ' · 막대 높이는 450만원 기준'
      : '');

    $('pl-compare').innerHTML =
      '<div class="compare-head"><h3>일반 기준과 비교</h3>' +
      '<span class="compare-badge">' + (res.gain > 0 ? '부모함께 등으로 +' + won(res.gain) : '차이 없음') + '</span></div>' +
      '<p class="compare-sub">' + (res.togetherApplied
        ? '부모가 모두 ' + res.sharedMonths + '개월 이상 사용해 첫 ' + res.sharedMonths + '개월 상한이 올라간 경우입니다.'
        : '부모함께육아휴직제를 쓰면 부모가 각각 1개월 이상 쓸 때 첫 6개월 상한이 최대 450만원까지 올라갑니다.') + '</p>' +
      viz.compare.map(function (c) {
        return '<div class="cmp-row cmp-' + (c.key === 'plan' ? 'isa' : 'normal') + '"><div class="cmp-head">' +
          '<span class="cmp-name">' + esc(c.label) + '</span><span class="cmp-note">' + won(c.value) + '</span></div>' +
          '<div class="cmp-track"><span class="cmp-fill" style="width:' + (c.ratio * 100).toFixed(1) + '%"></span></div></div>';
      }).join('') +
      '<p class="compare-foot">' + (res.togetherApplied ? '부부 합산(각자 육아휴직 사용 시): ' + won(res.coupleTotal) + ' (배우자 ' + won(res.spouseTotal) + ' 포함)' : '배우자도 육아휴직을 1개월 이상 쓰면 부모함께육아휴직제를 받을 수 있습니다.') + '</p>';

    $('pl-table-body').innerHTML = res.rows.map(function (row) {
      var note = row.capApplied ? '상한 적용' : (row.floorApplied ? '하한 70만원 적용' : (row.special ? '함께육아 상향' : '통상임금 기준'));
      return '<tr' + (row.capApplied ? ' class="is-active-row"' : '') + '>' +
        '<th scope="row">' + row.month + '개월째</th>' +
        '<td>' + (row.rate * 100).toFixed(0) + '%</td>' +
        '<td>' + manLabel(row.cap) + '</td>' +
        '<td class="' + (row.capApplied ? 'is-picked' : '') + '">' + won(row.amount) + '</td>' +
        '<td>' + note + '</td></tr>';
    }).join('');

    var rows = [
      { k: '1개월 ~ 3개월', sub: '통상임금 100% · 월 상한 ' + manLabel(res.appliedType === 'single' ? 3000000 : 2500000) + ' · 하한 70만원', v: '최대 ' + won(Math.max(Math.min(res.monthlyWage, res.appliedType === 'single' ? 3000000 : 2500000), 700000)) },
      { k: '4개월 ~ 6개월', sub: '통상임금 100% · 월 상한 200만원 · 하한 70만원', v: '최대 ' + won(Math.max(Math.min(res.monthlyWage, 2000000), 700000)) },
      { k: '7개월 ~ 종료', sub: '통상임금 80% · 월 상한 160만원 · 하한 70만원', v: '최대 ' + won(Math.max(Math.min(Math.round(res.monthlyWage * 0.8), 1600000), 700000)) },
      { k: '내 휴직 총 예상 급여', sub: res.months + '개월 · 세전 · 사후지급금 없음', v: won(res.total), cls: 'is-em is-total' },
      { k: '일반 기준(혼자 사용) 대비', sub: '부모함께육아휴직제 등 적용 차이', v: res.gain > 0 ? signedWon(res.gain) : '0원' },
      { k: '부부 합산 예상 급여', sub: res.togetherApplied ? '내 ' + won(res.total) + ' + 배우자 ' + won(res.spouseTotal) : '배우자도 함께 쓸 때 계산', v: res.togetherApplied ? won(res.coupleTotal) : '—' }
    ];
    $('pl-breakdown').innerHTML = kvHtml(rows);

    var notes = [];
    notes.push('상한은 <strong>천장</strong>일 뿐입니다. 통상임금이 낮으면 통상임금까지만 받고(최소 70만원), 7개월째부터는 통상임금의 80%를 받습니다.');
    if (res.togetherApplied) {
      notes.push('부모함께육아휴직제는 자녀가 생후 18개월이 될 때까지 부모가 <strong>모두</strong> 육아휴직을 쓸 때 적용됩니다. 먼저 쓴 부모의 올라간 금액은 두 번째 부모가 신청할 때 차액을 소급해 받습니다.');
    }
    notes.push('한 달을 채우지 못하면 그 달은 휴직일수 비례로 계산하고, 2025년 1월 1일 이후 휴직기간부터는 복직 후에 주던 사후지급금(25%)이 없어졌습니다.');
    $('pl-note').innerHTML = notes.map(function (n) { return '• ' + n; }).join('<br>');

    var warns = [];
    if (res.monthlyWage <= 0) warns.push('월 통상임금(휴직 시작일 기준 기본급 + 매월 고정 수당)을 입력해 주세요.');
    if (!res.insured180) warns.push('육아휴직을 시작한 날 이전 고용보험 피보험 단위기간(보수를 받은 날)이 합산 180일 이상이어야 급여를 받을 수 있습니다.');
    if (res.caseType === 'together' && !res.childUnder18m) warns.push('자녀가 생후 18개월을 넘으면 부모함께육아휴직제가 적용되지 않아 일반 기준으로 계산했습니다.');
    if (res.caseType === 'together' && res.spouseMonths < 1) warns.push('배우자도 육아휴직을 1개월 이상 써야 부모함께육아휴직제가 적용됩니다. 지금은 일반 기준으로 계산했습니다.');
    if (res.below30Days) warns.push('육아휴직을 30일 이상 써야 육아휴직급여를 받을 수 있습니다. ' + res.months + '개월은 30일 이상이라 해당됩니다.');
    setWarning('pl-warning', warns);

    ['pl-wage', 'pl-months', 'pl-spouse-months'].forEach(syncPresetChips);
  }

  /* ============================================================
     8. 중도퇴사 급여 계산기 UI
     ============================================================ */
  var mrSchedManual = false;

  function updateMidResignation(autoSched) {
    var monthEl = $('mr-month');
    var ym = String(monthEl && monthEl.value ? monthEl.value : '2026-12');
    var m = /^(\d{4})-(\d{1,2})$/.exec(ym);
    var year = m ? Number(m[1]) : 2026;
    var month = m ? Number(m[2]) : 12;
    var dim = daysInMonthOf(year, month);
    var lastDayEl = $('mr-last-day');
    var lastWorkDay = Math.round(readNum('mr-last-day', 15));
    if (lastWorkDay > dim) { lastWorkDay = dim; if (lastDayEl) lastDayEl.value = dim; }
    if (lastWorkDay < 1) lastWorkDay = 1;

    var schedTotal = Math.round(readNum('mr-sched-total', 22)) || 22;
    if (autoSched && !mrSchedManual) {
      var autoWorked = Math.round(schedTotal * lastWorkDay / dim);
      var schedWorkedEl = $('mr-sched-worked');
      if (schedWorkedEl) schedWorkedEl.value = autoWorked;
    }

    var res = calcMidResignationPay({
      monthlySalaryWon: toWon(readNum('mr-salary', 350)),
      mealWon: toWon(readNum('mr-meal', 20)),
      year: year, month: month,
      lastWorkDay: lastWorkDay,
      method: $('mr-method').value,
      scheduledWorkDays: schedTotal,
      workedScheduledDays: Math.round(readNum('mr-sched-worked', 0)),
      age: readNum('mr-age', 40),
      familyCount: parseInt($('mr-family').value, 10) || 1,
      childCreditCount: parseInt($('mr-children').value, 10) || 0,
      workedFromFirstDay: $('mr-from-first').value === 'first'
    });

    setText('mr-net', won(res.netPay));
    setText('mr-net-sub', res.grossPay > 0
      ? '세전 ' + won(res.grossPay) + ' − 4대보험 ' + won(res.insTotal) + ' − 세금 ' + won(res.taxTotal) + ' · 실수령률 ' + pct(res.takeHomeRatio, 1)
      : '월 급여와 근무일을 입력하면 이번 달 실수령액이 계산됩니다.');
    var badge = $('mr-badge');
    if (badge) badge.textContent = res.month + '월 ' + res.workDays + '일 근무 (한 달 ' + res.daysInMonth + '일)';

    $('mr-snapshot').innerHTML =
      '<span>근무 <b>' + res.month + '월 1일~' + res.workDays + '일 (' + res.daysInMonth + '일 중)</b></span>' +
      '<span>일할 급여 <b>' + won(res.grossPay) + '</b></span>' +
      '<span>4대보험 <b>' + won(res.insTotal) + '</b></span>' +
      '<span>세금 <b>' + won(res.taxTotal) + '</b></span>' +
      '<span>실수령률 <b>' + pct(res.takeHomeRatio, 1) + '</b></span>';

    var viz = buildMidResignationViz(res);
    $('mr-method-compare').innerHTML = viz.methods.map(function (mm) {
      return '<div class="method-card' + (mm.picked ? ' is-picked' : '') + '">' +
        '<span class="mc-k">' + esc(mm.label) + '</span>' +
        '<b class="mc-v">' + won(mm.value) + '</b>' +
        '<span class="mc-sub">' + esc(mm.sub) + '</span>' +
        (mm.picked ? '<span class="mc-badge">지금 적용</span>' : '<span class="mc-badge" style="opacity:.55">참고</span>') +
        '</div>';
    }).join('');

    var compMap = {};
    viz.components.forEach(function (c) { compMap[c.key] = c; });
    ['netpay', '4ins', 'taxy'].forEach(function (k) {
      var el = $('mr-seg-' + k);
      if (el) el.style.width = (compMap[k].ratio * 100).toFixed(1) + '%';
    });
    var dotMap = { netpay: 'dot-er', '4ins': 'dot-health', taxy: 'dot-ltc' };
    $('mr-legend').innerHTML = viz.components.map(function (c) {
      return '<li><i class="dot ' + dotMap[c.key] + '"></i>' + esc(c.label) + ' <b>' + won(c.value) + '</b> <em>' + pct(c.ratio, 1) + '</em></li>';
    }).join('');

    var fillCls = { nps: 'viz-fill-nps', health: 'viz-fill-health', ltc: 'viz-fill-ltc', employment: 'viz-fill-emp' };
    $('mr-ins-rows').innerHTML = viz.insRows.map(function (row) {
      return '<div class="mini-bar-row">' +
        '<span class="mini-bar-label">' + esc(row.label) + '</span>' +
        '<div class="viz-track mini-track"><span class="viz-fill ' + fillCls[row.key] + '" style="width:' + (row.ratio * 100).toFixed(1) + '%"></span></div>' +
        '<b class="mini-bar-val">' + won(row.value) + '</b></div>';
    }).join('');

    var npsSub, healthSub;
    if (res.workedFromFirstDay) {
      npsSub = '퇴직한 달까지 한 달치 전액 (기준소득월액 ' + won(res.npsBase) + ' × 4.75%)';
      healthSub = '퇴직한 달까지 한 달치 전액 (보수월액 ' + won(res.healthBase) + ' × 3.595%)';
    } else {
      npsSub = '이 달 중간 입사 후 같은 달 퇴사 → 이번 달 미부과 (1일 입사·납부 희망은 부과)';
      healthSub = '이 달 중간 입사 → 다음 달부터 부과라 이번 달 미부과';
    }
    var rows = [
      { k: '근무기간', sub: res.year + '년 ' + res.month + '월 1일 ~ ' + res.workDays + '일 (' + res.daysInMonth + '일 중)', v: res.workDays + '일' },
      { k: '월 급여 (세전)', sub: '계약 월급', v: won(res.monthlySalary) },
      { k: '일할 급여', sub: res.method === 'scheduled' ? '일하기로 정한 날 기준: ' + res.scheduledWorked + '/' + res.scheduledTotal + '일' : '달력 날짜 기준: ' + res.workDays + '/' + res.daysInMonth + '일', v: won(res.grossPay), cls: 'is-em' },
      { k: '비과세 식대 (일할)', sub: '월 20만원 한도 안에서 근무 비율만큼', v: '−' + won(res.mealNonTax) },
      { k: '과세 급여', sub: '일할 급여 − 비과세 식대', v: won(res.taxablePay) },
      { k: '국민연금', sub: npsSub, v: '−' + won(res.nps) },
      { k: '건강보험', sub: healthSub, v: '−' + won(res.health) },
      { k: '장기요양보험', sub: '건강보험료의 13.14% (한 달치)', v: '−' + won(res.ltc) },
      { k: '고용보험', sub: res.employmentExempt ? '만 65세 이상 — 부과 제외' : '실제 받는 과세 급여 × 0.9% (일할)', v: '−' + won(res.employment) },
      { k: '4대보험 합계', sub: '본인 부담', v: '−' + won(res.insTotal), cls: 'is-total' },
      { k: '소득세', sub: '간이세액표 (가족 ' + res.familyCount + '명' + (res.childCreditCount ? ' · 자녀 ' + res.childCreditCount + '명' : '') + ' 기준)', v: '−' + won(res.incomeTax) },
      { k: '지방소득세', sub: '소득세의 10%', v: '−' + won(res.localTax) },
      { k: '이번 달 실수령액', sub: '세전 일할 급여 − 4대보험 − 세금', v: won(res.netPay), cls: 'is-total is-em' }
    ];
    $('mr-breakdown').innerHTML = kvHtml(rows);

    var notes = [];
    notes.push('<strong>4대보험 월 중 공제 원칙</strong> — 국민연금·건강보험(장기요양 포함)은 퇴직한 달까지 <strong>한 달치 전액</strong>이 빠지고 날짜로 나누지 않습니다(상실일은 마지막 근무일 다음 날). 고용보험은 실제 받는 급여에 0.9%를 적용합니다.');
    if (res.workedFromFirstDay) {
      notes.push('이 달 중간에 입사한 사람은 입사한 달(1일 입사 제외)에 국민연금·건강보험이 부과되지 않고 다음 달부터 부과됩니다. 국민연금은 원하면 입사한 달부터 낼 수 있습니다.');
    }
    $('mr-note').innerHTML = notes.map(function (n) { return '• ' + n; }).join('<br>');

    var warns = [];
    if (res.netPay < 0 && res.monthlySalary > 0) warns.push('이번 달 4대보험·세금 공제가 일할 급여보다 커서 실수령액이 마이너스로 표시됩니다. 국민연금·건강보험은 한 달치 전액이 빠지므로, 회사가 다음 급여나 퇴직금에서 정산하거나 별도로 고지할 수 있습니다.');
    if (res.age >= 65) warns.push('만 65세 이상은 고용보험(실업급여분 0.9%)이 부과되지 않습니다.');
    if (res.monthlySalary <= 0) warns.push('월 급여를 입력하면 실수령액이 계산됩니다.');
    if (res.taxablePay > 0 && res.taxablePay < 770000) warns.push('이번 달 과세 급여가 77만원 미만이라 간이세액표 소득세는 0원으로 계산됩니다.');
    if (res.mealWon > 200000) warns.push('비과세 식대는 월 20만원까지만 비과세입니다. 초과분은 과세 급여에 포함됩니다.');
    setWarning('mr-warning', warns);

    ['mr-salary', 'mr-last-day', 'mr-sched-total'].forEach(syncPresetChips);
  }

  /* ============================================================
     9. 초기화 · 이벤트 연결
     ============================================================ */
  var DEFAULTS = {
    yearend: {
      'ye-gross': '5000', 'ye-family': '3', 'ye-elderly': '0', 'ye-disabled': '0', 'ye-extra': 'none',
      'ye-children': '1', 'ye-birth': 'none', 'ye-married': false,
      'ye-savings': '300', 'ye-irp': '200',
      'ye-card-credit': '1500', 'ye-card-check': '500', 'ye-card-traditional': '100', 'ye-card-transit': '60', 'ye-card-culture': '50', 'ye-card-kids': '1',
      'ye-mortgage': '0', 'ye-other-deduction': '0', 'ye-housing-savings': '0',
      'ye-life-insurance': '50', 'ye-disabled-insurance': '0',
      'ye-medical-general': '0', 'ye-medical-self': '0', 'ye-medical-infertility': '0',
      'ye-edu-pre-amount': '0', 'ye-edu-pre-count': '0', 'ye-edu-uni-amount': '0', 'ye-edu-uni-count': '0', 'ye-edu-self': '0',
      'ye-donation': '0', 'ye-rent': '0', 'ye-paid': ''
    },
    overtime: {
      'ot-mode': 'hourly', 'ot-hourly': '10320', 'ot-monthly': '350', 'ot-weekly-hours': '40',
      'ot-attend': true, 'ot-size': 'over5', 'ot-overtime': '6', 'ot-night': '0', 'ot-holiday': '0'
    },
    parental: {
      'pl-wage': '350', 'pl-months': '12', 'pl-case': 'normal', 'pl-spouse-months': '6',
      'pl-child-under18': true, 'pl-insured': true
    },
    midresign: {
      'mr-month': '2026-12', 'mr-last-day': '15', 'mr-method': 'calendar', 'mr-salary': '350', 'mr-meal': '20',
      'mr-sched-total': '22', 'mr-sched-worked': '11', 'mr-age': '40', 'mr-family': '1', 'mr-children': '0', 'mr-from-first': 'first'
    }
  };
  Array.prototype.slice.call(document.querySelectorAll('[data-reset]')).forEach(function (btn) {
    btn.addEventListener('click', function () {
      var key = btn.getAttribute('data-reset');
      var defs = DEFAULTS[key] || {};
      Object.keys(defs).forEach(function (id) {
        var el = $(id);
        if (!el) return;
        var v = defs[id];
        if (el.type === 'checkbox') el.checked = (v === true || v === 'true');
        else el.value = v;
      });
      if (key === 'yearend') updateYearEnd();
      if (key === 'overtime') updateOvertime();
      if (key === 'parental') updateParental();
      if (key === 'midresign') { mrSchedManual = false; updateMidResignation(true); }
    });
  });

  if ($('ye-gross')) {
    bind('ye-app', updateYearEnd);
    var yeClearAllBtn = $('ye-clear-all');
    if (yeClearAllBtn) yeClearAllBtn.addEventListener('click', clearYearEndDeductions);
    if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', updateYearEnd);
    else updateYearEnd();
  }
  if ($('ot-hourly')) {
    bind('ot-app', function () { updateOvertime(); });
    /* 시급 ↔ 월 통상임금 모드 전환 시 ×209 / ÷209 자동 환산 */
    if ($('ot-mode')) {
      var otModePrev = $('ot-mode').value;
      $('ot-mode').addEventListener('change', function () {
        var next = $('ot-mode').value;
        if (next === otModePrev) return;
        var fmtConv = function (n) { return (window.WorkplaceTools && WorkplaceTools.formatNumberText) ? WorkplaceTools.formatNumberText(String(n), false) : String(n); };
        if (next === 'monthly') {
          var hourlyWon = Math.round(readNum('ot-hourly', 0));
          var m = $('ot-monthly');
          if (m && hourlyWon > 0) m.value = fmtConv(Math.round(hourlyWon * 209 / 10000));
        } else {
          var monthlyMan = readNum('ot-monthly', 0);
          var h = $('ot-hourly');
          if (h && monthlyMan > 0) h.value = fmtConv(Math.round(monthlyMan * 10000 / 209));
        }
        otModePrev = next;
        updateOvertime();
      });
    }
    if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', updateOvertime);
    else updateOvertime();
  }
  if ($('pl-wage')) {
    bind('pl-app', updateParental);
    if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', updateParental);
    else updateParental();
  }
  if ($('mr-salary')) {
    var schedWorkedEl = $('mr-sched-worked');
    if (schedWorkedEl) schedWorkedEl.addEventListener('input', function () { mrSchedManual = true; });
    bind('mr-app', function (e) { updateMidResignation(true); });
    if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', function () { updateMidResignation(true); });
    else updateMidResignation(true);
  }

})(typeof window !== 'undefined' ? window : this);
