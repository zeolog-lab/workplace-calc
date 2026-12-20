/*
 * 직장인·투자자 실무 계산기 — 11번째 계산기: 노후 연금 수령·절세 설계 (extra-app3.js)
 *   pension-plan.html
 *
 * 2026년 기준. 공식 출처는 페이지의 '계산 기준 · 출처 보기' 참고.
 *   - 국민연금(공적연금) + 퇴직연금(이연퇴직소득) + 개인연금(사적연금) + 은퇴 후 추가 소득
 *   - 사적연금 연 1,500만원 기준: 분리과세(5.5/4.4/3.3% 또는 종신 3.3%) vs 16.5% 분리과세 vs 종합과세
 *   - 국민연금 소득활동 감액(국민연금법 제63조의2, 2026.6.17. 시행)
 *   - 은퇴 후 건강보험: 피부양자 판정 · 지역가입자 예상액 · 임의계속가입 비교
 *   - 연금수령한도 · 절세 실천 가이드
 *
 * 구조
 *   1) RATES_2026 : rates-2026.js의 공통 기준
 *   2) 계산 코어   : DOM과 무관한 순수 함수 (window.WorkplaceCalcExtra3 로 노출 → 테스트 가능)
 *   3) UI 코드     : 페이지별 입력 이벤트, 결과 렌더링 (브라우저에서만 실행)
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
  var P = RATES_2026.pensionPlan;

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
  function formatInt(n) {
    var neg = n < 0;
    var s = String(Math.round(Math.abs(safeNumber(n, 0)))).replace(/\B(?=(\d{3})+(?!\d))/g, ',');
    return (neg ? '-' : '') + s;
  }
  function won(n) { return formatInt(n) + '원'; }
  function manLabel(wonValue) {
    var m = Math.round(wonValue / 10000 * 10) / 10;
    return (Math.abs(m % 1) < 1e-9 ? String(m) : m.toFixed(1)) + '만원';
  }
  function pct(ratio, digits) { return (ratio * 100).toFixed(digits === undefined ? 1 : digits) + '%'; }

  /* ============================================================
     3. 계산 코어 (순수 함수)
     ============================================================ */

  /* ---------- 3-1. 소득세 공통 조각 ---------- */

  // 근로소득공제 (소득세법 제47조) — 연금 감액의 근로소득금액·종합과세 계산에 사용
  function earnedIncomeDeduction(gross) {
    if (!(gross > 0)) return 0;
    var d;
    if (gross <= 5000000) d = gross * 0.7;
    else if (gross <= 15000000) d = 3500000 + (gross - 5000000) * 0.4;
    else if (gross <= 45000000) d = 7500000 + (gross - 15000000) * 0.15;
    else if (gross <= 100000000) d = 12000000 + (gross - 45000000) * 0.05;
    else d = 14750000 + (gross - 100000000) * 0.02;
    return Math.floor(Math.min(d, P.earnedDeduction.cap, gross));
  }

  // 연금소득공제 (소득세법 제47조의2) — 총연금액 기준, 한도 900만원
  function pensionIncomeDeduction(totalPension) {
    var t = Math.max(0, safeNumber(totalPension, 0));
    if (t <= 0) return 0;
    var D = P.deduction;
    var d;
    if (t <= D.first) d = t;
    else if (t <= D.second) d = D.first + (t - D.first) * 0.4;
    else if (t <= D.third) d = 4900000 + (t - D.second) * 0.2;
    else d = 6300000 + (t - D.third) * 0.1;
    return Math.floor(Math.min(d, D.cap, t));
  }

  // 기본세율(6~45%) 산출세액 — rates-2026 yearEnd.brackets 공유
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

  // 연령별 사적연금 원천징수세율 (지방세 포함 5.5% / 4.4% / 3.3%)
  function ageRateFor(age, lifetime) {
    if (lifetime) return P.lifetimeRate;
    var a = safeNumber(age, 65);
    for (var i = 0; i < P.ageRates.length; i++) {
      if (a <= P.ageRates[i].upToAge) return P.ageRates[i].rate;
    }
    return P.ageRates[P.ageRates.length - 1].rate;
  }

  // 이연퇴직소득 연금수령 시 퇴직소득세 감면 계수 (70% / 60% / 50%)
  function retirementFactor(years) {
    var y = Math.max(1, Math.round(safeNumber(years, 1)));
    for (var i = 0; i < P.deferredRetirement.rates.length; i++) {
      if (y <= P.deferredRetirement.rates[i].maxYear) return P.deferredRetirement.rates[i].factor;
    }
    return 0.5;
  }

  /* ---------- 3-2. 종합소득세 계산 (연금 + 추가소득) ---------- */
  function calcComprehensiveTax(opts) {
    var o = opts || {};
    var publicPension = Math.max(0, safeNumber(o.publicPension, 0));
    var privateIncluded = Math.max(0, safeNumber(o.privateIncluded, 0));
    var earnedGross = Math.max(0, safeNumber(o.earnedIncome, 0));
    var businessIncome = Math.max(0, safeNumber(o.businessIncome, 0));
    var rentalIncome = Math.max(0, safeNumber(o.rentalIncome, 0));
    var otherIncome = Math.max(0, safeNumber(o.otherIncome, 0));
    var financialIncome = Math.max(0, safeNumber(o.financialIncome, 0));
    var familyCount = clamp(Math.round(safeNumber(o.familyCount, 0)), 0, 12);

    var totalPension = publicPension + privateIncluded;
    var pensionDeduction = pensionIncomeDeduction(totalPension);
    var pensionIncome = Math.max(0, totalPension - pensionDeduction);

    var earnedNet = Math.max(0, earnedGross - earnedIncomeDeduction(earnedGross));
    var financialIncluded = financialIncome > P.financialThreshold ? financialIncome : 0;
    var otherNet = earnedNet + businessIncome + rentalIncome + otherIncome + financialIncluded;

    var basicDeduction = (1 + familyCount) * P.basicDeductionPerPerson;
    var taxBase = Math.max(0, Math.floor(pensionIncome + otherNet - basicDeduction));
    var computedTax = bracketTax(taxBase);
    var standardCredit = computedTax > 0 ? Math.min(computedTax, P.standardTaxCredit) : 0;
    var decidedTax = Math.max(0, computedTax - standardCredit);
    var localTax = Math.floor(decidedTax * P.localRate);
    var financialSeparate = (financialIncome > 0 && financialIncome <= P.financialThreshold)
      ? Math.round(financialIncome * P.financialSeparateRate) : 0;

    return {
      publicPension: publicPension, privateIncluded: privateIncluded,
      totalPension: totalPension, pensionDeduction: pensionDeduction, pensionIncome: pensionIncome,
      earnedNet: earnedNet, financialIncluded: financialIncluded, otherNet: otherNet,
      basicDeduction: basicDeduction, taxBase: taxBase,
      computedTax: computedTax, standardCredit: standardCredit,
      decidedTax: decidedTax, localTax: localTax,
      financialSeparate: financialSeparate,
      tax: decidedTax + localTax + financialSeparate
    };
  }

  /* ---------- 3-3. 국민연금 소득활동 감액 (국민연금법 제63조의2) ---------- */
  function calcPublicPensionReduction(inp) {
    var o = inp || {};
    var nationalPension = Math.max(0, safeNumber(o.nationalPension, 0));
    var earnedGross = Math.max(0, safeNumber(o.earnedIncome, 0));
    var businessIncome = Math.max(0, safeNumber(o.businessIncome, 0));
    var rentalIncome = Math.max(0, safeNumber(o.rentalIncome, 0));
    var monthsWorked = clamp(Math.round(safeNumber(o.monthsWorked, 12)), 1, 12);
    var inPeriod = o.inReductionPeriod !== false;

    var earnedNet = Math.max(0, earnedGross - earnedIncomeDeduction(earnedGross));
    // 사업소득금액에는 부동산임대소득 포함 (근로소득금액 + 사업소득금액) ÷ 종사 개월 수
    var workNetAnnual = earnedNet + businessIncome + rentalIncome;
    var monthlyWorkIncome = workNetAnnual / monthsWorked;
    var aValue = P.publicPension.aValue;
    var threshold = aValue + P.publicPension.exemptExcess; // 2026년 5,193,511원
    var monthlyPension = nationalPension / 12;
    var excess = Math.max(0, monthlyWorkIncome - aValue);
    var monthlyReduction = 0;
    var bracketIndex = -1;

    if (inPeriod && monthlyWorkIncome >= threshold) {
      for (var i = 0; i < P.publicPension.brackets.length; i++) {
        var b = P.publicPension.brackets[i];
        if (excess >= b.minExcess && excess < b.maxExcess) {
          monthlyReduction = b.base + (excess - b.minExcess) * b.rate;
          bracketIndex = i;
          break;
        }
      }
    }
    var capAmount = monthlyPension * P.publicPension.capRatio;
    var capApplied = monthlyReduction > capAmount && capAmount > 0;
    if (capApplied) monthlyReduction = capAmount;
    monthlyReduction = Math.floor(monthlyReduction);

    return {
      nationalPension: nationalPension, monthlyPension: monthlyPension,
      earnedNet: earnedNet, workNetAnnual: workNetAnnual, monthsWorked: monthsWorked,
      monthlyWorkIncome: monthlyWorkIncome, aValue: aValue, threshold: threshold,
      excess: excess, inReductionPeriod: inPeriod,
      bracketIndex: bracketIndex, isReduced: monthlyReduction > 0,
      monthlyReduction: monthlyReduction, annualReduction: monthlyReduction * 12,
      capApplied: capApplied,
      maxExcessFree: Math.max(0, threshold - monthlyWorkIncome),
      maxMonthlyWorkForZero: threshold
    };
  }

  /* ---------- 3-4. 건강보험: 피부양자 · 지역가입자 · 임의계속가입 ---------- */

  // 피부양자 소득요건에 들어가는 합산소득 (전액 기준).
  //  공적연금 전액 + 근로 총급여 + 사업·임대·기타 소득금액 + (이자·배당 1,000만원 초과 시 전액).
  //  사적연금(연금저축·퇴직연금)은 공단 안내상 포함하지 않는다.
  function dependentIncomeOf(o) {
    var financial = Math.max(0, safeNumber(o.financialIncome, 0));
    return Math.max(0, safeNumber(o.publicPension, 0)) +
      Math.max(0, safeNumber(o.earnedIncome, 0)) +
      Math.max(0, safeNumber(o.businessIncome, 0)) +
      Math.max(0, safeNumber(o.rentalIncome, 0)) +
      Math.max(0, safeNumber(o.otherIncome, 0)) +
      (financial > P.health.financialThreshold ? financial : 0);
  }

  function calcDependentStatus(inp) {
    var o = inp || {};
    var D = P.health.dependent;
    var income = dependentIncomeOf(o);
    var property = Math.max(0, safeNumber(o.propertyTaxBase, 0));
    var businessIncome = Math.max(0, safeNumber(o.businessIncome, 0));
    var rentalIncome = Math.max(0, safeNumber(o.rentalIncome, 0));
    var registered = !!o.businessRegistered;

    var incomeOk = income <= D.incomeLimit;
    var propertyLevel, propertyOk;
    if (property <= D.propertyLimit) { propertyLevel = 'normal'; propertyOk = true; }
    else if (property <= D.propertyHighLimit) { propertyLevel = 'high'; propertyOk = income <= D.incomeLimitHighProperty; }
    else { propertyLevel = 'over'; propertyOk = false; }

    var businessOk = registered ? (businessIncome === 0) : (businessIncome <= D.businessIncomeLimit);
    var rentalOk = rentalIncome === 0; // 주택임대소득은 사업자등록 여부와 무관하게 제외
    var eligible = incomeOk && propertyOk && businessOk && rentalOk;

    var reasons = [];
    if (!incomeOk) reasons.push('연간 합산소득 ' + won(income) + '이 기준 2,000만원을 넘습니다');
    if (!propertyOk) {
      if (propertyLevel === 'over') reasons.push('재산세 과세표준 ' + won(property) + '이 9억원을 넘습니다');
      else reasons.push('재산세 과세표준이 5억 4천만원을 넘는 구간(' + won(property) + ')이라 소득 1,000만원 이하일 때만 인정되는데 ' + won(income) + '입니다');
    }
    if (!businessOk) reasons.push(registered ? '사업자등록이 있는 사업소득이 ' + won(businessIncome) + ' 있습니다' : '사업소득 ' + won(businessIncome) + '이 연 500만원을 넘습니다');
    if (!rentalOk) reasons.push('주택임대소득 ' + won(rentalIncome) + '이 있어 피부양자에서 제외됩니다');

    return {
      income: income, property: property,
      incomeOk: incomeOk, propertyOk: propertyOk, propertyLevel: propertyLevel,
      businessOk: businessOk, rentalOk: rentalOk, eligible: eligible,
      reasons: reasons,
      incomeRoom: Math.max(0, D.incomeLimit - income),
      incomeLimit: propertyLevel === 'high' ? D.incomeLimitHighProperty : D.incomeLimit
    };
  }

  // 지역가입자 소득 반영액 (연간): 공적연금 50%, 근로 50%, 사업·임대·기타 100%, 이자·배당 1,000만원 초과 시 전액
  function regionalEvalIncome(inp) {
    var o = inp || {};
    var E = P.health.incomeEval;
    var financial = Math.max(0, safeNumber(o.financialIncome, 0));
    return Math.max(0, safeNumber(o.publicPension, 0)) * E.publicPension +
      Math.max(0, safeNumber(o.earnedIncome, 0)) * E.earned +
      Math.max(0, safeNumber(o.businessIncome, 0)) * E.business +
      Math.max(0, safeNumber(o.rentalIncome, 0)) * E.rental +
      Math.max(0, safeNumber(o.otherIncome, 0)) * E.other +
      (financial > P.health.financialThreshold ? financial * E.financial : 0);
  }

  // 재산보험료부과점수 (1억원 공제 후 금액 기준, 60등급)
  function propertyGrade(amountAfterDeductionWon) {
    var amt = Math.max(0, safeNumber(amountAfterDeductionWon, 0));
    if (amt <= 0) return { grade: 0, points: 0, upTo: 0 };
    var man = amt / 10000;
    var grades = P.health.propertyGrades;
    for (var i = 0; i < grades.length; i++) {
      if (man <= grades[i].upTo) return { grade: i + 1, points: grades[i].points, upTo: grades[i].upTo };
    }
    return { grade: grades.length, points: grades[grades.length - 1].points, upTo: Infinity };
  }

  function calcRegionalHealth(inp) {
    var o = inp || {};
    var H = P.health;
    var evalIncome = regionalEvalIncome(o);
    var monthlyIncomeBase = evalIncome / 12;
    var incomePremium = Math.floor(monthlyIncomeBase * H.rate);

    var propertyTaxBase = Math.max(0, safeNumber(o.propertyTaxBase, 0));
    var deposit = Math.max(0, safeNumber(o.deposit, 0));
    var monthlyRent = Math.max(0, safeNumber(o.monthlyRent, 0));
    var hasHousing = o.hasHousing !== false;
    var rentEval = hasHousing ? 0 : Math.round((deposit + monthlyRent * H.rentEval.monthlyRentTimes) * H.rentEval.rate);
    var propertyTotal = propertyTaxBase + rentEval;
    var propertyAfter = Math.max(0, propertyTotal - H.propertyDeduction);
    var grade = propertyGrade(propertyAfter);
    var propertyPremium = grade.points > 0 ? Math.round(grade.points * H.pointValue) : 0;

    var raw = incomePremium + propertyPremium;
    var health = Math.floor(raw / 10) * 10;
    if (health < H.monthlyFloor) health = H.monthlyFloor;
    if (health > H.monthlyCap) health = H.monthlyCap;
    var ltc = floorTo(health * H.ltcToHealth, 10);

    return {
      evalIncome: evalIncome, monthlyIncomeBase: monthlyIncomeBase, incomePremium: incomePremium,
      rentEval: rentEval, propertyTotal: propertyTotal, propertyAfter: propertyAfter,
      grade: grade.grade, points: grade.points, propertyPremium: propertyPremium,
      rawPremium: raw, health: health, ltc: ltc, monthlyTotal: health + ltc,
      annualTotal: (health + ltc) * 12,
      floorApplied: raw < H.monthlyFloor, capApplied: raw > H.monthlyCap
    };
  }

  function calcVoluntaryContinuation(inp) {
    var o = inp || {};
    var V = P.voluntary, H = P.health;
    var avgWage = Math.max(0, safeNumber(o.avgMonthlyWage, 0));
    var eligible = o.insured12of18 !== false && avgWage > 0;
    var baseFull = Math.floor(avgWage * H.rate);
    var baseDiscounted = Math.floor(baseFull * V.discountRate);

    // 보수 외 소득월액보험료: 공적연금 50% + 사업·임대·기타 100% + 이자·배당 1,000만원 초과 시 전액
    var otherGross = Math.max(0, safeNumber(o.publicPension, 0)) +
      Math.max(0, safeNumber(o.businessIncome, 0)) + Math.max(0, safeNumber(o.rentalIncome, 0)) +
      Math.max(0, safeNumber(o.otherIncome, 0)) + Math.max(0, safeNumber(o.financialIncome, 0));
    var otherEval = regionalEvalIncome({ publicPension: o.publicPension, businessIncome: o.businessIncome, rentalIncome: o.rentalIncome, otherIncome: o.otherIncome, financialIncome: o.financialIncome });
    var extraPremium = 0;
    if (otherGross > V.otherIncomeThreshold && otherEval > V.otherIncomeThreshold) {
      extraPremium = Math.floor((otherEval - V.otherIncomeThreshold) / 12 * H.rate);
    }

    var health = baseDiscounted + extraPremium;
    if (health > V.monthlyCap) health = V.monthlyCap;
    if (eligible && health < 2000) health = 2000;
    var ltc = eligible ? floorTo(health * H.ltcToHealth, 10) : 0;

    return {
      eligible: eligible, avgWage: avgWage,
      baseFull: baseFull, baseDiscounted: baseDiscounted,
      extraPremium: extraPremium, health: health, ltc: ltc,
      monthlyTotal: eligible ? health + ltc : 0,
      annualTotal: eligible ? (health + ltc) * 12 : 0,
      months: V.maxMonths
    };
  }

  /* ---------- 3-5. 연금수령한도 (시행령 제40조의2③) ---------- */
  function withdrawalLimitFor(balance, year) {
    var y = Math.max(1, Math.round(safeNumber(year, 1)));
    var bal = Math.max(0, safeNumber(balance, 0));
    if (y >= P.withdrawalLimit.noLimitFromYear) return null; // 11년차부터 한도 없음
    return Math.round(bal / (P.withdrawalLimit.baseYears - y) * P.withdrawalLimit.multiplier);
  }

  /* ---------- 3-6. 전체 계산 ---------- */
  function calcPensionPlan(input) {
    var inp = input || {};
    var age = clamp(Math.round(safeNumber(inp.age, 65)), 50, 100);
    var lifetime = !!inp.lifetime;
    var np = Math.max(0, Math.round(safeNumber(inp.nationalPension, 0)));
    var rp = Math.max(0, Math.round(safeNumber(inp.retirementPension, 0)));
    var pp = Math.max(0, Math.round(safeNumber(inp.privatePension, 0)));
    var retireRate = clamp(safeNumber(inp.retirementTaxRate, 0.04), 0, 0.4);
    var retireYears = Math.max(1, Math.round(safeNumber(inp.retirementYears, 1)));
    var earnedGross = Math.max(0, Math.round(safeNumber(inp.earnedIncome, 0)));
    var businessIncome = Math.max(0, Math.round(safeNumber(inp.businessIncome, 0)));
    var rentalIncome = Math.max(0, Math.round(safeNumber(inp.rentalIncome, 0)));
    var financialIncome = Math.max(0, Math.round(safeNumber(inp.financialIncome, 0)));
    var otherIncome = Math.max(0, Math.round(safeNumber(inp.otherIncome, 0)));
    var familyCount = clamp(Math.round(safeNumber(inp.familyCount, 0)), 0, 12);
    var propertyTaxBase = Math.max(0, Math.round(safeNumber(inp.propertyTaxBase, 0)));
    var deposit = Math.max(0, Math.round(safeNumber(inp.deposit, 0)));
    var monthlyRent = Math.max(0, Math.round(safeNumber(inp.monthlyRent, 0)));
    var hasHousing = inp.hasHousing !== false;
    var businessRegistered = !!inp.businessRegistered;
    var avgMonthlyWage = Math.max(0, Math.round(safeNumber(inp.avgMonthlyWage, 0)));
    var insured12of18 = inp.insured12of18 !== false;
    var inReductionPeriod = inp.inReductionPeriod !== false;
    var monthsWorked = clamp(Math.round(safeNumber(inp.monthsWorked, 12)), 1, 12);
    var accountBalance = Math.max(0, Math.round(safeNumber(inp.accountBalance, 0)));
    var withdrawalYear = clamp(Math.round(safeNumber(inp.withdrawalYear, 1)), 1, 30);

    var ageRate = ageRateFor(age, lifetime);
    var factor = retirementFactor(retireYears);
    var retirementTax = Math.round(rp * retireRate * factor);

    /* --- 사적연금 세금: 분리과세 vs 종합과세 --- */
    var overThreshold = pp > P.privateThreshold;
    var compWith = calcComprehensiveTax({
      publicPension: np, privateIncluded: pp, earnedIncome: earnedGross,
      businessIncome: businessIncome, rentalIncome: rentalIncome,
      otherIncome: otherIncome, financialIncome: financialIncome, familyCount: familyCount
    });
    var compWithout = calcComprehensiveTax({
      publicPension: np, privateIncluded: 0, earnedIncome: earnedGross,
      businessIncome: businessIncome, rentalIncome: rentalIncome,
      otherIncome: otherIncome, financialIncome: financialIncome, familyCount: familyCount
    });

    var separateRate = overThreshold ? P.flatSeparateRate : ageRate;
    var separatePrivateTax = Math.round(pp * separateRate);
    var separateBaseTax = compWithout.tax + separatePrivateTax;
    var comprehensiveBaseTax = compWith.tax;
    var totalWithComprehensive = comprehensiveBaseTax + retirementTax;
    var totalWithSeparate = separateBaseTax + retirementTax;
    var better = totalWithComprehensive <= totalWithSeparate ? 'comprehensive' : 'separate';
    var chosenTotalTax = Math.min(totalWithComprehensive, totalWithSeparate);
    var compareDiff = Math.abs(totalWithComprehensive - totalWithSeparate);

    // 1,500만원 이하로 낮췄을 때(초과분 이월) 예상 세금
    var thresholdAmount = P.privateThreshold;
    var atThresholdPrivateTax = Math.round(thresholdAmount * ageRate);
    var atThresholdSeparate = compWithout.tax + atThresholdPrivateTax + retirementTax;
    var atThresholdComp = calcComprehensiveTax({
      publicPension: np, privateIncluded: thresholdAmount, earnedIncome: earnedGross,
      businessIncome: businessIncome, rentalIncome: rentalIncome,
      otherIncome: otherIncome, financialIncome: financialIncome, familyCount: familyCount
    }).tax + retirementTax;
    var bestAtThreshold = Math.min(atThresholdSeparate, atThresholdComp);
    var savingToThreshold = overThreshold ? Math.max(0, chosenTotalTax - bestAtThreshold) : 0;
    var yearsToThreshold = (accountBalance > 0 && pp > thresholdAmount) ? Math.ceil(accountBalance / thresholdAmount) : 0;

    /* --- 국민연금 감액 --- */
    var reduction = calcPublicPensionReduction({
      nationalPension: np, earnedIncome: earnedGross, businessIncome: businessIncome,
      rentalIncome: rentalIncome, monthsWorked: monthsWorked, inReductionPeriod: inReductionPeriod
    });

    /* --- 건강보험 --- */
    var healthInput = {
      publicPension: np, earnedIncome: earnedGross, businessIncome: businessIncome,
      rentalIncome: rentalIncome, otherIncome: otherIncome, financialIncome: financialIncome,
      propertyTaxBase: propertyTaxBase, deposit: deposit, monthlyRent: monthlyRent, hasHousing: hasHousing,
      businessRegistered: businessRegistered
    };
    var dependent = calcDependentStatus(healthInput);
    var regional = calcRegionalHealth(healthInput);
    var voluntary = calcVoluntaryContinuation({
      avgMonthlyWage: avgMonthlyWage, insured12of18: insured12of18,
      publicPension: np, businessIncome: businessIncome, rentalIncome: rentalIncome,
      otherIncome: otherIncome, financialIncome: financialIncome
    });

    var appliedKey, appliedMonthly;
    if (dependent.eligible) { appliedKey = 'dependent'; appliedMonthly = 0; }
    else if (voluntary.eligible && voluntary.monthlyTotal < regional.monthlyTotal) { appliedKey = 'voluntary'; appliedMonthly = voluntary.monthlyTotal; }
    else { appliedKey = 'regional'; appliedMonthly = regional.monthlyTotal; }
    var healthDiff36 = voluntary.eligible ? (regional.monthlyTotal - voluntary.monthlyTotal) * voluntary.months : 0;

    /* --- 연금수령한도 --- */
    var limit = withdrawalLimitFor(accountBalance, withdrawalYear);
    var accountWithdrawal = pp + rp;
    var excessOverLimit = limit !== null ? Math.max(0, accountWithdrawal - limit) : 0;
    var excessTax = Math.round(excessOverLimit * 0.165);

    /* --- 월별 현금흐름 --- */
    var grossAnnual = np + rp + pp + earnedGross + businessIncome + rentalIncome + financialIncome + otherIncome;
    var taxAnnual = chosenTotalTax;
    var healthAnnual = appliedMonthly * 12;
    var netAnnual = grossAnnual - taxAnnual - healthAnnual;

    var res = {
      age: age, lifetime: lifetime, ageRate: ageRate,
      nationalPension: np, retirementPension: rp, privatePension: pp,
      retirementTaxRate: retireRate, retirementYears: retireYears, retirementFactor: factor, retirementTax: retirementTax,
      earnedIncome: earnedGross, businessIncome: businessIncome, rentalIncome: rentalIncome,
      financialIncome: financialIncome, otherIncome: otherIncome,
      familyCount: familyCount, propertyTaxBase: propertyTaxBase, deposit: deposit, monthlyRent: monthlyRent,
      hasHousing: hasHousing, businessRegistered: businessRegistered,
      avgMonthlyWage: avgMonthlyWage, insured12of18: insured12of18, inReductionPeriod: inReductionPeriod,
      monthsWorked: monthsWorked, accountBalance: accountBalance, withdrawalYear: withdrawalYear,

      totalPension: np + rp + pp,
      privateThreshold: P.privateThreshold,
      overThreshold: overThreshold,
      separateRate: separateRate,
      separatePrivateTax: separatePrivateTax,
      comprehensive: compWith,
      comprehensivePublicOnly: compWithout,
      taxCompare: {
        comprehensiveTotal: totalWithComprehensive,
        separateTotal: totalWithSeparate,
        comprehensiveTax: comprehensiveBaseTax,
        separateTax: separateBaseTax,
        better: better,
        diff: compareDiff
      },
      chosenTotalTax: chosenTotalTax,
      savingToThreshold: savingToThreshold,
      yearsToThreshold: yearsToThreshold,
      thresholdCut: {
        separateTax: atThresholdPrivateTax,
        bestTotalTax: bestAtThreshold,
        saving: savingToThreshold
      },

      reduction: reduction,

      dependent: dependent,
      regional: regional,
      voluntary: voluntary,
      appliedHealthKey: appliedKey,
      appliedHealthMonthly: appliedMonthly,
      appliedHealthAnnual: healthAnnual,
      healthDiff36: healthDiff36,

      limit: limit,
      accountWithdrawal: accountWithdrawal,
      excessOverLimit: excessOverLimit,
      excessTax: excessTax,

      grossAnnual: grossAnnual,
      taxAnnual: taxAnnual,
      netAnnual: netAnnual,
      monthlyGross: grossAnnual / 12,
      monthlyTax: taxAnnual / 12,
      monthlyHealth: appliedMonthly,
      monthlyNet: netAnnual / 12,
      effectiveTaxRate: grossAnnual > 0 ? taxAnnual / grossAnnual : 0,
      netRatio: grossAnnual > 0 ? netAnnual / grossAnnual : 0,
      basicDeduction: (1 + familyCount) * P.basicDeductionPerPerson,
      financialSeparateTax: compWith.financialSeparate
    };
    res.guide = buildGuide(res);
    return res;
  }

  /* ---------- 3-7. 절세 실천 가이드 (입력 결과에 맞춘 행동 제안) ---------- */
  function buildGuide(res) {
    var items = [];
    var r = res;

    // 1) 사적연금 1,500만원 기준
    if (r.privatePension > r.privateThreshold) {
      if (r.savingToThreshold > 0) {
        items.push({
          key: 'threshold', tone: 'good',
          title: '사적연금을 연 1,500만원 이하로 나눠 받으면 연 ' + won(r.savingToThreshold) + ' 절세',
          text: '지금 연 ' + won(r.privatePension) + '은 기준(1,500만원)보다 ' + won(r.privatePension - r.privateThreshold) +
            ' 많아 종합과세 또는 16.5% 분리과세 대상입니다. 초과분을 다음 해로 넘겨 받아 1,500만원 이하로 맞추면 연금소득세 ' +
            pct(r.ageRate) + '만 떼고 분리과세로 끝납니다.' +
            (r.yearsToThreshold ? ' 적립금 ' + won(r.accountBalance) + '을 연 1,500만원씩 받으면 약 ' + r.yearsToThreshold + '년이 걸립니다.' : '')
        });
      } else {
        items.push({
          key: 'threshold', tone: 'info',
          title: '사적연금이 연 1,500만원을 넘지만 지금은 종합과세가 더 유리합니다',
          text: '다른 소득이 적어 1,500만원 이하로 줄여도 세금이 크게 줄지 않습니다. 아래 종합과세·분리과세 비교를 기준으로 선택하세요.'
        });
      }
    } else if (r.privatePension > 0) {
      var compCheaper = r.taxCompare.better === 'comprehensive' && r.taxCompare.diff > 0;
      items.push({
        key: 'threshold', tone: 'good',
        title: '사적연금 ' + won(r.privatePension) + ' — 1,500만원 이하로 ' + pct(r.ageRate) + ' 분리과세',
        text: '연 1,500만원 이하라 연금소득세 ' + pct(r.ageRate) + (r.lifetime ? ' (종신형 3.3%)' : '') + '만 떼고 납세가 끝납니다.' +
          (compCheaper ? ' 다만 다른 소득이 적어 종합과세를 선택하면 연 ' + won(r.taxCompare.diff) + ' 더 유리합니다(5월 확정신고 때 선택).' : '')
      });
    }

    // 2) 종합과세 vs 분리과세
    if (r.privatePension > r.privateThreshold) {
      items.push({
        key: 'compare', tone: 'info',
        title: (r.taxCompare.better === 'comprehensive' ? '종합과세' : '16.5% 분리과세') + '가 연 ' + won(r.taxCompare.diff) + ' 유리',
        text: '종합과세 ' + won(r.taxCompare.comprehensiveTotal) + ' vs 16.5% 분리과세 ' + won(r.taxCompare.separateTotal) +
          ' (퇴직연금 세금 포함). 어느 쪽이든 다음 해 5월 종합소득세 확정신고 때 유리한 쪽을 고르면 됩니다. 받을 때 떼인 5.5%는 기납부세액으로 빠집니다.'
      });
    }

    // 3) 국민연금 감액
    if (r.reduction.isReduced) {
      items.push({
        key: 'reduction', tone: 'warn',
        title: '국민연금 감액 월 ' + won(r.reduction.monthlyReduction) + ' — 근로·사업소득을 줄이거나 5년이 지나면 전액 수령',
        text: '월평균 소득금액 ' + won(r.reduction.monthlyWorkIncome) + '이 기준선(' + won(r.reduction.threshold) +
          ')을 넘습니다. 감액은 노령연금을 받기 시작한 뒤 ' + P.publicPension.maxYears + '년 동안만 적용되고, 그 뒤에는 소득과 관계없이 전액 받습니다. ' +
          '월평균 소득금액을 ' + won(r.reduction.threshold) + ' 아래로 낮추면 지금은 감액이 없습니다(부양가족연금도 함께 지급).'
      });
    } else if (r.nationalPension > 0) {
      items.push({
        key: 'reduction', tone: 'good',
        title: '국민연금 감액 없음 — 재직자 감액 기준선 아래',
        text: (r.reduction.inReductionPeriod
          ? '월평균 소득금액 ' + won(r.reduction.monthlyWorkIncome) + '이 2026년 기준선 ' + won(r.reduction.threshold) + '(A값 ' + won(r.reduction.aValue) + ' + 200만원)보다 낮습니다. '
          : '국민연금 수령 개시 5년이 지나 소득과 관계없이 전액 받습니다. ') +
          '기준선은 매년 A값과 함께 바뀝니다.'
      });
    }

    // 4) 피부양자 · 지역 · 임의계속
    if (r.dependent.eligible) {
      items.push({
        key: 'health', tone: 'good',
        title: '피부양자 유지 가능 — 월 건보료 0원',
        text: '합산소득 ' + won(r.dependent.income) + '(기준 2,000만원 이하), 재산세 과세표준 ' + won(r.dependent.property) +
          '(5억 4천만원 이하)으로 요건을 충족합니다(부양요건 충족·기혼자 부부 모두 충족 전제). 피부양자가 되면 지역가입자 예상 월 ' +
          won(r.regional.monthlyTotal) + '(연 ' + won(r.regional.annualTotal) + ')을 아낍니다. 자격은 매년 11월 소득·재산 자료로 다시 확인합니다.'
      });
    } else {
      var reasons = r.dependent.reasons.length ? r.dependent.reasons.join(', ') + '. ' : '';
      items.push({
        key: 'health', tone: 'warn',
        title: '피부양자 자격 불가 — ' + reasons + '지역가입자 예상 월 ' + won(r.regional.monthlyTotal),
        text: '지역가입자 건강보험료 월 ' + won(r.regional.monthlyTotal) + '(건강 ' + won(r.regional.health) + ' + 장기요양 ' + won(r.regional.ltc) + '), 연 ' +
          won(r.regional.annualTotal) + '입니다. 소득 반영은 공적연금·근로 50%, 사업·기타 100%, 재산은 과세표준에서 1억원을 뺀 금액을 60등급 점수로 매깁니다.'
      });
    }

    if (r.voluntary.eligible) {
      if (r.voluntary.monthlyTotal < r.regional.monthlyTotal) {
        items.push({
          key: 'voluntary', tone: 'good',
          title: '임의계속가입 신청이 월 ' + won(r.regional.monthlyTotal - r.voluntary.monthlyTotal) + ' 유리 (36개월 ' + won(r.healthDiff36) + ')',
          text: '임의계속가입 월 ' + won(r.voluntary.monthlyTotal) + '(보수월액 ' + won(r.avgMonthlyWage) + ' × 7.19% × 50% 경감 = ' +
            won(r.voluntary.baseDiscounted) + ' + 장기요양 ' + won(r.voluntary.ltc) + (r.voluntary.extraPremium ? ' + 보수 외 소득 ' + won(r.voluntary.extraPremium) : '') +
            ') vs 지역가입자 월 ' + won(r.regional.monthlyTotal) + '. 퇴직 후 처음 고지받은 지역보험료 납부기한에서 2개월 이내에 공단에 신청하고, 최대 36개월 유지됩니다.'
        });
      } else {
        items.push({
          key: 'voluntary', tone: 'info',
          title: '지역가입자가 월 ' + won(r.voluntary.monthlyTotal - r.regional.monthlyTotal) + ' 유리 — 임의계속 신청 불필요',
          text: '임의계속가입 월 ' + won(r.voluntary.monthlyTotal) + ' vs 지역가입자 월 ' + won(r.regional.monthlyTotal) +
            '. 지역가입자에 남는 편이 쌉니다. 임의계속은 직접 신청해야 하고, 보수월액이 높을수록 불리해집니다.'
        });
      }
    } else if (!r.dependent.eligible) {
      items.push({
        key: 'voluntary', tone: 'info',
        title: '임의계속가입 요건 미충족',
        text: '퇴직 전 18개월 동안 직장가입자 자격이 통산 1년(365일) 이상이어야 임의계속가입을 신청할 수 있습니다. 요건을 채우지 못하면 지역가입자로 남습니다.'
      });
    }

    // 5) 연금수령한도
    if (r.excessOverLimit > 0) {
      items.push({
        key: 'limit', tone: 'warn',
        title: '연금수령한도 초과 ' + won(r.excessOverLimit) + ' — 기타소득세 ' + won(r.excessTax) + ' 부과',
        text: '올해 연금계좌 한도는 ' + won(r.limit) + '입니다. 한도를 넘긴 ' + won(r.excessOverLimit) +
          '은 연금외수령으로 보아 16.5%(소득세 15% + 지방세 1.5%) 기타소득세가 붙습니다. 한도 안에서 나눠 받으면 연금소득세(' + pct(r.ageRate) + ')로 낮아집니다.'
      });
    } else if (r.limit !== null && r.accountWithdrawal > 0) {
      items.push({
        key: 'limit', tone: 'good',
        title: '연금수령한도 ' + won(r.limit) + ' 이내 — 연금으로 인정',
        text: r.withdrawalYear + '년차 한도 = 평가액 ' + won(r.accountBalance) + ' ÷ (' + P.withdrawalLimit.baseYears + ' − ' + r.withdrawalYear +
          ') × 120% = ' + won(r.limit) + '. 연 ' + won(r.accountWithdrawal) + ' 수령은 한도 안이라 연금소득세로 과세됩니다. 11년차부터는 한도가 없습니다.'
      });
    } else if (r.limit === null) {
      items.push({
        key: 'limit', tone: 'info',
        title: r.withdrawalYear + '년차 — 연금수령한도 없음',
        text: '11년차부터는 연금수령한도 계산을 하지 않아 원하는 만큼 연금으로 받을 수 있습니다.'
      });
    }

    // 6) 국민연금 수령 시기 (조기·연기)
    if (r.nationalPension > 0) {
      items.push({
        key: 'timing', tone: 'info',
        title: '국민연금 1년 연기하면 7.2% 가산, 조기수령은 연 6% 감액',
        text: '1969년생 이후 출생자는 65세부터 정상 수령합니다. 연기연금은 최대 5년까지 연 7.2%(월 0.6%)가 평생 가산되고(5년이면 36%), 조기노령연금은 최대 5년까지 연 6%(월 0.5%)씩 감액됩니다. ' +
          '올해 국민연금이 연 ' + won(r.nationalPension) + '이라면 1년 연기 시 연 ' + won(Math.round(r.nationalPension * 0.072)) + '이 평생 늘어납니다.'
      });
    }

    return items;
  }

  /* ---------- 3-8. 시각화 데이터 (순수 함수) ---------- */
  function buildPensionPlanViz(res) {
    var r = res || {};
    var grossMonthly = Math.max(0, safeNumber(r.monthlyGross, 0));
    function ratio(v) { return grossMonthly > 0 ? Math.max(0, Math.min(1, v / grossMonthly)) : 0; }
    var net = Math.max(0, safeNumber(r.monthlyNet, 0));
    var tax = Math.max(0, safeNumber(r.monthlyTax, 0));
    var health = Math.max(0, safeNumber(r.monthlyHealth, 0));
    var cashflow = {
      grossMonthly: grossMonthly, netMonthly: net, taxMonthly: tax, healthMonthly: health,
      netRatio: ratio(net),
      segments: [
        { key: 'net', label: '세후 실수령', value: net, ratio: ratio(net) },
        { key: 'tax', label: '세금', value: tax, ratio: ratio(tax) },
        { key: 'health', label: '건강보험료', value: health, ratio: ratio(health) }
      ]
    };

    var threshold = P.privateThreshold;
    var pv = Math.max(0, safeNumber(r.privatePension, 0));
    var thresholdViz = {
      threshold: threshold, value: pv,
      ratio: threshold > 0 ? Math.min(1, pv / threshold) : 0,
      over: pv > threshold,
      overAmount: Math.max(0, pv - threshold)
    };

    var tc = r.taxCompare || {};
    var compTotal = Math.max(0, safeNumber(tc.comprehensiveTotal, 0));
    var sepTotal = Math.max(0, safeNumber(tc.separateTotal, 0));
    var scale = Math.max(compTotal, sepTotal, 1);
    var over = !!r.overThreshold;
    var compRow = { key: 'comprehensive', label: '종합과세', value: compTotal, ratio: compTotal / scale, picked: tc.better === 'comprehensive' };
    var sepRow = {
      key: 'separate',
      label: over ? '16.5% 분리과세' : '분리과세 ' + pct(safeNumber(r.ageRate, 0)),
      value: sepTotal, ratio: sepTotal / scale, picked: tc.better === 'separate'
    };
    var taxCompare = {
      rows: [compRow, sepRow],
      better: tc.better, diff: Math.max(0, safeNumber(tc.diff, 0))
    };

    var regTotal = Math.max(0, safeNumber(r.regional && r.regional.monthlyTotal, 0));
    var volTotal = Math.max(0, safeNumber(r.voluntary && r.voluntary.monthlyTotal, 0));
    var volEligible = !!(r.voluntary && r.voluntary.eligible);
    var hScale = Math.max(regTotal, volTotal, 1);
    var healthRows = [
      { key: 'dependent', label: '피부양자', value: 0, ratio: 0, picked: r.appliedHealthKey === 'dependent', note: r.dependent && r.dependent.eligible ? '자격 가능' : '자격 불가' },
      { key: 'regional', label: '지역가입자', value: regTotal, ratio: regTotal / hScale, picked: r.appliedHealthKey === 'regional' },
      { key: 'voluntary', label: '임의계속가입', value: volTotal, ratio: volTotal / hScale, picked: r.appliedHealthKey === 'voluntary', note: volEligible ? '신청 가능' : '요건 미충족' }
    ];
    var healthCompare = { rows: healthRows, scale: hScale };

    var reduction = r.reduction || {};
    var reductionViz = {
      monthlyWorkIncome: Math.max(0, safeNumber(reduction.monthlyWorkIncome, 0)),
      threshold: Math.max(1, safeNumber(reduction.threshold, 1)),
      ratio: Math.max(0, Math.min(1, safeNumber(reduction.monthlyWorkIncome, 0) / Math.max(1, safeNumber(reduction.threshold, 1) * 1.5))),
      thresholdRatio: Math.min(1, 1 / 1.5),
      reduced: !!reduction.isReduced,
      monthlyReduction: Math.max(0, safeNumber(reduction.monthlyReduction, 0))
    };

    return { cashflow: cashflow, threshold: thresholdViz, taxCompare: taxCompare, healthCompare: healthCompare, reduction: reductionViz };
  }

  var Core = {
    RATES_2026: RATES_2026,
    floorTo: floorTo, toWon: toWon, formatInt: formatInt, won: won, manLabel: manLabel, pct: pct,
    earnedIncomeDeduction: earnedIncomeDeduction,
    pensionIncomeDeduction: pensionIncomeDeduction,
    bracketTax: bracketTax,
    ageRateFor: ageRateFor,
    retirementFactor: retirementFactor,
    calcComprehensiveTax: calcComprehensiveTax,
    calcPublicPensionReduction: calcPublicPensionReduction,
    dependentIncomeOf: dependentIncomeOf,
    calcDependentStatus: calcDependentStatus,
    regionalEvalIncome: regionalEvalIncome,
    propertyGrade: propertyGrade,
    calcRegionalHealth: calcRegionalHealth,
    calcVoluntaryContinuation: calcVoluntaryContinuation,
    withdrawalLimitFor: withdrawalLimitFor,
    calcPensionPlan: calcPensionPlan,
    buildPensionPlanViz: buildPensionPlanViz
  };
  global.WorkplaceCalcExtra3 = Core;

  /* UI가 없는 환경(테스트)에서는 계산 코어만 노출하고 종료 */
  if (typeof document === 'undefined') return;

  /* ============================================================
     4. 공통 UI 도우미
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
  function readChecked(id, fallback) {
    var el = $(id);
    if (!el) return !!fallback;
    return !!el.checked;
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
     5. 노후 연금 수령·절세 설계 계산기 UI
     ============================================================ */
  function updatePensionPlan() {
    var yearsMap = { under10: 1, '10to20': 11, over20: 21 };
    var retireYearsSel = $('pp-retire-years') ? $('pp-retire-years').value : 'under10';
    var retireYears = yearsMap[retireYearsSel] || 1;

    var res = calcPensionPlan({
      age: readNum('pp-age', 65),
      lifetime: readChecked('pp-lifetime', false),
      nationalPension: toWon(readNum('pp-national', 0)),
      retirementPension: toWon(readNum('pp-retire', 0)),
      retirementTaxRate: readNum('pp-retire-rate', 4) / 100,
      retirementYears: retireYears,
      privatePension: toWon(readNum('pp-private', 0)),
      accountBalance: toWon(readNum('pp-balance', 0)),
      withdrawalYear: readNum('pp-year', 1),
      earnedIncome: toWon(readNum('pp-earned', 0)),
      businessIncome: toWon(readNum('pp-business', 0)),
      rentalIncome: toWon(readNum('pp-rental', 0)),
      financialIncome: toWon(readNum('pp-financial', 0)),
      otherIncome: toWon(readNum('pp-other', 0)),
      familyCount: parseInt(($('pp-family') && $('pp-family').value) || '1', 10) || 0,
      propertyTaxBase: toWon(readNum('pp-property', 0)),
      deposit: toWon(readNum('pp-deposit', 0)),
      monthlyRent: toWon(readNum('pp-rent', 0)),
      hasHousing: ($('pp-house') && $('pp-house').value === 'owner'),
      businessRegistered: readChecked('pp-biz-reg', false),
      avgMonthlyWage: toWon(readNum('pp-avgwage', 0)),
      insured12of18: readChecked('pp-insured12', true),
      inReductionPeriod: readChecked('pp-reduction-period', true),
      monthsWorked: readNum('pp-months', 12)
    });

    /* --- 대표 숫자 --- */
    setText('pp-net', won(Math.round(res.monthlyNet)));
    setText('pp-net-sub', res.grossAnnual > 0
      ? '세전 월 ' + won(Math.round(res.monthlyGross)) + ' − 세금 ' + won(Math.round(res.monthlyTax)) + ' − 건보료 ' + won(Math.round(res.monthlyHealth)) +
        ' · 연간 실수령 ' + won(res.netAnnual) + ' (실효세율 ' + pct(res.effectiveTaxRate) + ')'
      : '연금 수령액을 입력하면 월 실수령액과 절세 포인트가 계산됩니다.');

    var badge = $('pp-badge');
    if (badge) {
      var bText;
      if (res.grossAnnual <= 0) bText = '입력 대기';
      else if (res.overThreshold) bText = res.taxCompare.better === 'comprehensive' ? '종합과세 유리' : '16.5% 분리과세 유리';
      else bText = '1,500만원 이하 · 분리과세';
      badge.textContent = bText;
    }

    $('pp-snapshot').innerHTML =
      '<span>국민연금 <b>' + won(res.nationalPension) + '</b></span>' +
      '<span>퇴직연금 <b>' + won(res.retirementPension) + '</b></span>' +
      '<span>개인연금 <b>' + won(res.privatePension) + '</b></span>' +
      '<span>연간 세금 <b>' + won(res.taxAnnual) + '</b></span>' +
      '<span>월 건보료 <b>' + won(res.appliedHealthMonthly) + '</b></span>';

    /* --- 시각화 1: 월별 현금흐름 --- */
    var viz = buildPensionPlanViz(res);
    var cf = viz.cashflow;
    ['net', 'tax', 'health'].forEach(function (k) {
      var seg = cf.segments.filter(function (s) { return s.key === k; })[0];
      var el = $('pp-seg-' + k);
      if (el) el.style.width = (seg.ratio * 100).toFixed(1) + '%';
    });
    var dotMap = { net: 'dot-er', tax: 'dot-ltc', health: 'dot-health' };
    $('pp-cashflow-legend').innerHTML = cf.segments.map(function (s) {
      return '<li><i class="dot ' + dotMap[s.key] + '"></i>' + esc(s.label) + ' <b>' + won(Math.round(s.value)) + '</b> <em>' + pct(s.ratio, 1) + '</em></li>';
    }).join('');
    setText('pp-cashflow-note', '월 세전 ' + won(Math.round(cf.grossMonthly)) + ' → 세금 ' + won(Math.round(cf.taxMonthly)) +
      ' + 건보료 ' + won(Math.round(cf.healthMonthly)) + ' → 세후 ' + won(Math.round(cf.netMonthly)) + '.');
    setText('pp-cashflow-badge', '실수령 ' + pct(res.netRatio, 1));

    /* --- 시각화 2: 사적연금 1,500만원 문턱 --- */
    var th = viz.threshold;
    var thFill = $('pp-threshold-fill');
    if (thFill) thFill.style.width = (th.ratio * 100).toFixed(1) + '%';
    var thCard = $('pp-threshold-card');
    if (thCard) thCard.classList.toggle('is-over', th.over);
    var thBadge = $('pp-threshold-badge');
    if (thBadge) thBadge.textContent = th.over ? '1,500만원 초과' : '1,500만원 이하';
    setText('pp-threshold-amount', won(th.value) + ' / 기준 ' + won(th.threshold));
    setText('pp-threshold-note', th.over
      ? '기준보다 ' + won(th.overAmount) + ' 많습니다 → 종합과세 또는 16.5% 분리과세 대상(전액 기준). ' + pct(res.ageRate) + ' 분리과세는 1,500만원 이하일 때만 적용됩니다.'
      : (th.value > 0
        ? '기준까지 ' + won(th.threshold - th.value) + ' 여유. 연금소득세 ' + pct(res.ageRate) + '로 분리과세 종결됩니다.'
        : '연금저축·IRP(세액공제분·운용수익)에서 받는 연금이 판정 대상입니다. 퇴직금 재원(이연퇴직소득)은 제외됩니다.'));

    /* --- 시각화 3: 종합과세 vs 분리과세 --- */
    var tc = viz.taxCompare;
    $('pp-tax-compare').innerHTML =
      '<div class="compare-head"><h3>사적연금 세금 — 종합과세 vs ' + (res.overThreshold ? '16.5% 분리과세' : '분리과세 ' + pct(res.ageRate)) + '</h3>' +
      '<span class="compare-badge">' + (res.overThreshold
        ? (tc.better === 'comprehensive' ? '종합과세가 ' : '분리과세가 ') + won(tc.diff) + ' 유리'
        : '법정 분리과세 ' + pct(res.ageRate)) + '</span></div>' +
      '<p class="compare-sub">' + (res.overThreshold
        ? '1,500만원을 넘으면 사적연금 전액이 종합과세 대상입니다. 다음 해 5월 신고 때 종합과세와 16.5% 분리과세 중 유리한 쪽을 고릅니다.'
        : '1,500만원 이하라 ' + pct(res.ageRate) + ' 분리과세로 끝나지만, 5월 확정신고 때 종합과세를 선택할 수도 있습니다.') + '</p>' +
      tc.rows.map(function (row) {
        return '<div class="cmp-row' + (row.picked ? ' cmp-isa' : ' cmp-normal') + '"><div class="cmp-head">' +
          '<span class="cmp-name">' + esc(row.label) + (row.picked ? ' · 유리' : '') + '</span>' +
          '<span class="cmp-note">' + won(row.value) + '</span></div>' +
          '<div class="cmp-track"><span class="cmp-fill" style="width:' + (row.ratio * 100).toFixed(1) + '%;' +
          (row.picked ? '' : 'opacity:.55') + '"></span></div></div>';
      }).join('') +
      '<p class="compare-foot">금액은 퇴직연금(이연퇴직소득) 세금과 다른 소득의 세금까지 포함한 연간 총 세금입니다. ' +
      '종합과세 ' + won(res.taxCompare.comprehensiveTax) + ' + 퇴직연금 ' + won(res.retirementTax) + ' vs ' +
      (res.overThreshold ? '16.5%' : pct(res.ageRate)) + ' 분리과세 ' + won(res.taxCompare.separateTax) + ' + 퇴직연금 ' + won(res.retirementTax) +
      (res.overThreshold && res.savingToThreshold > 0
        ? '. 연 1,500만원 이하로 낮추면(초과분 이월) 연 ' + won(res.savingToThreshold) + '까지 줄어듭니다.'
        : '.') + '</p>';

    /* --- 시각화 4: 건강보험 비교 --- */
    var hc = viz.healthCompare;
    $('pp-health-compare').innerHTML =
      '<div class="compare-head"><h3>은퇴 후 건강보험료 — 어디에 속하나</h3>' +
      '<span class="compare-badge">' + (res.appliedHealthKey === 'dependent' ? '피부양자 · 0원'
        : res.appliedHealthKey === 'voluntary' ? '임의계속가입 권장' : '지역가입자 예상') + '</span></div>' +
      '<p class="compare-sub">피부양자 판정: 합산소득 ' + won(res.dependent.income) + ' (기준 2,000만원) · 재산세 과세표준 ' + won(res.propertyTaxBase) + ' (기준 5억 4천만원)</p>' +
      '<div class="method-compare method-compare--3">' +
      hc.rows.map(function (row) {
        var sub = row.key === 'dependent'
          ? (res.dependent.eligible ? '소득·재산 요건 충족' : (res.dependent.reasons[0] || '요건 미충족'))
          : (row.key === 'regional'
            ? '소득분 ' + won(res.regional.incomePremium) + ' + 재산 ' + res.regional.points + '점 ' + won(res.regional.propertyPremium)
            : (res.voluntary.eligible
              ? '보수월액 ' + won(res.voluntary.avgWage) + ' × 50% 경감 = ' + won(res.voluntary.baseDiscounted)
              : '퇴직 전 18개월 중 12개월 미만'));
        return '<div class="method-card' + (row.picked ? ' is-picked' : '') + '">' +
          '<span class="mc-k">' + esc(row.label) + '</span>' +
          '<b class="mc-v">' + (row.value > 0 ? won(row.value) : '0원') + '<small>/월</small></b>' +
          '<span class="mc-sub">' + esc(sub) + '</span>' +
          '<span class="mc-badge">' + (row.picked ? '지금 적용' : (row.key === 'voluntary' && !res.voluntary.eligible ? '요건 미충족' : '참고')) + '</span>' +
          '</div>';
      }).join('') + '</div>' +
      '<p class="compare-foot">지역가입자 월 ' + won(res.regional.monthlyTotal) + ' (건강 ' + won(res.regional.health) + ' + 장기요양 ' + won(res.regional.ltc) + ')' +
      (res.voluntary.eligible ? ' · 임의계속가입 월 ' + won(res.voluntary.monthlyTotal) + (res.healthDiff36 !== 0
        ? ' → 36개월 차이 ' + won(Math.abs(res.healthDiff36)) + (res.healthDiff36 > 0 ? ' (임의계속이 유리)' : ' (지역이 유리)') : '') : '') +
      '. 장기요양보험료 = 건강보험료 × 13.14%.</p>';

    /* --- 국민연금 감액 카드 --- */
    var rd = res.reduction;
    $('pp-reduction').innerHTML =
      '<div class="viz-head"><span class="viz-title">국민연금 소득활동 감액 <small>재직자 노령연금 · 2026년 기준</small></span>' +
      '<span class="viz-badge' + (rd.isReduced ? ' is-due' : ' is-refund') + '">' + (rd.isReduced ? '월 ' + won(rd.monthlyReduction) + ' 감액' : (rd.nationalPension > 0 ? '감액 없음' : '국민연금 미입력')) + '</span></div>' +
      '<div class="viz-block">' +
      '<div class="viz-row-head"><span>월평균 소득금액</span><b>' + won(Math.round(rd.monthlyWorkIncome)) + '</b></div>' +
      '<div class="viz-track viz-track--mark"><span class="viz-fill" style="width:' + (viz.reduction.ratio * 100).toFixed(1) + '%;background:linear-gradient(90deg,' + (rd.isReduced ? '#b91c1c,#f87171' : '#0f766e,#2dd4bf') + ')"></span>' +
      '<span class="viz-threshold-mark" style="left:' + (viz.reduction.thresholdRatio * 100).toFixed(1) + '%"></span></div>' +
      '<div class="viz-ticks"><span>0</span><span>기준선 ' + won(rd.threshold) + '</span></div>' +
      '<p class="viz-note">' + (rd.isReduced
        ? '월평균 소득금액(근로소득금액 + 사업·임대소득금액 ÷ 종사 개월 수) ' + won(Math.round(rd.monthlyWorkIncome)) + '이 A값 ' + won(rd.aValue) + ' + 200만원 = ' + won(rd.threshold) +
          '을 넘어 월 ' + won(rd.monthlyReduction) + '(연 ' + won(rd.annualReduction) + ')이 감액됩니다' + (rd.capApplied ? ' (노령연금의 1/2 한도 적용)' : '') + '. 최대 5년 동안만 적용되고, 감액 기간에는 부양가족연금이 지급되지 않습니다.'
        : (rd.nationalPension > 0
          ? '2026년 감액 기준선은 A값 ' + won(rd.aValue) + ' + 200만원 = ' + won(rd.threshold) + '입니다(2026.6.17. 시행, 5%·10% 구간 폐지). 기준선까지 월 ' + won(Math.round(rd.maxExcessFree)) + ' 여유. 감액은 노령연금 수령 개시 후 5년 동안만 적용됩니다.'
          : '국민연금 연 수령액을 입력하면 재직자 감액 여부를 계산합니다.')) + '</p></div>';

    /* --- 연금수령한도 카드 --- */
    var limitLine;
    if (res.limit === null) limitLine = '11년차부터는 연금수령한도가 없습니다.';
    else limitLine = '한도 = 평가액 ' + won(res.accountBalance) + ' ÷ (' + P.withdrawalLimit.baseYears + ' − ' + res.withdrawalYear + ') × 120% = ' + won(res.limit);
    $('pp-limit').innerHTML =
      '<div class="viz-head"><span class="viz-title">연금수령한도 <small>연금저축·IRP 연금으로 인정되는 한도</small></span>' +
      '<span class="viz-badge' + (res.excessOverLimit > 0 ? ' is-due' : '') + '">' + (res.excessOverLimit > 0 ? '한도 초과 ' + won(res.excessOverLimit) : (res.limit === null ? '한도 없음' : '한도 이내')) + '</span></div>' +
      '<p class="viz-note">' + limitLine + '<br>올해 연금계좌 수령(개인연금 ' + won(res.privatePension) + ' + 퇴직연금 ' + won(res.retirementPension) + ') ' + won(res.accountWithdrawal) +
      (res.excessOverLimit > 0 ? ' → 한도 초과 ' + won(res.excessOverLimit) + '은 연금외수령으로 보아 기타소득세 16.5%(' + won(res.excessTax) + ')가 붙습니다.' : ' → 한도 안이라 연금소득세로 과세됩니다.') + '</p>';

    /* --- 절세 실천 가이드 --- */
    $('pp-guide').innerHTML = res.guide.map(function (g) {
      return '<div class="guide-item guide-' + g.tone + '">' +
        '<b class="guide-title">' + esc(g.title) + '</b>' +
        '<span class="guide-text">' + esc(g.text) + '</span></div>';
    }).join('');

    /* --- 계산 내역 --- */
    var rows = [];
    rows.push({ k: '국민연금 (공적연금)', sub: '2026년 A값 ' + won(P.publicPension.aValue) + ' · 2002년 이후 납입분 과세', v: won(res.nationalPension), cls: 'is-em' });
    rows.push({ k: '퇴직연금 (DC·IRP 이연퇴직소득)', sub: '퇴직소득세율 ' + pct(res.retirementTaxRate, 1) + ' × ' + pct(res.retirementFactor, 0) + ' (실제 수령연차 기준) = ' + won(res.retirementTax), v: won(res.retirementPension) });
    rows.push({ k: '개인연금 (연금저축·IRP 세액공제분)', sub: res.overThreshold ? '1,500만원 초과 → 종합과세 또는 16.5% 분리과세' : '1,500만원 이하 → ' + pct(res.ageRate) + ' 분리과세', v: won(res.privatePension) });
    rows.push({ k: '연금 합계', sub: '국민연금 + 퇴직연금 + 개인연금', v: won(res.totalPension), cls: 'is-total' });
    rows.push({ k: '총연금액', sub: '연금소득공제를 계산하는 기준 금액', v: won(res.comprehensive.totalPension) });
    rows.push({ k: '연금소득공제', sub: '총연금액 350만·700만·1,400만 구간, 한도 900만원 (소득세법 제47조의2)', v: '−' + won(res.comprehensive.pensionDeduction) });
    rows.push({ k: '연금소득금액', sub: '총연금액 − 연금소득공제', v: won(res.comprehensive.pensionIncome) });
    if (res.earnedIncome > 0) rows.push({ k: '근로소득금액', sub: '총급여 ' + won(res.earnedIncome) + ' − 근로소득공제 ' + won(res.earnedIncome - res.comprehensive.earnedNet), v: won(res.comprehensive.earnedNet) });
    if (res.businessIncome + res.rentalIncome + res.otherIncome > 0) rows.push({ k: '사업·임대·기타소득', sub: '소득금액(필요경비 제외)', v: won(res.businessIncome + res.rentalIncome + res.otherIncome) });
    if (res.financialIncome > 0) rows.push({ k: '이자·배당소득', sub: res.financialIncome > P.financialThreshold ? '2,000만원 초과 → 전액 종합과세' : '2,000만원 이하 → 15.4% 분리과세 ' + won(res.financialSeparateTax), v: won(res.financialIncome) });
    rows.push({ k: '종합소득공제 (기본공제)', sub: '본인 + 기본공제 대상 ' + res.familyCount + '명 × 150만원', v: '−' + won(res.basicDeduction) });
    rows.push({ k: '과세표준', sub: '세금을 매기는 기준 금액 (연금소득금액 + 기타소득금액 − 종합소득공제)', v: won(res.comprehensive.taxBase), cls: 'is-total' });
    rows.push({ k: '산출세액', sub: '과세표준 × 기본세율(6~45%)', v: won(res.comprehensive.computedTax) });
    rows.push({ k: '표준세액공제', sub: '특별세액공제 등을 신청하지 않을 때 13만원', v: '−' + won(res.comprehensive.standardCredit) });
    rows.push({ k: '결정세액 (소득세)', sub: '산출세액 − 세액공제', v: won(res.comprehensive.decidedTax) });
    rows.push({ k: '지방소득세', sub: '결정세액의 10%', v: won(res.comprehensive.localTax) });
    if (!res.overThreshold) {
      if (res.taxCompare.better === 'comprehensive') rows.push({ k: '[적용] 종합과세 선택', sub: '1,500만원 이하여도 5월 확정신고 때 종합과세를 선택할 수 있습니다', v: won(res.taxCompare.comprehensiveTax), cls: 'is-total' });
      else rows.push({ k: '사적연금 분리과세 (' + pct(res.separateRate) + ')', sub: '개인연금 ' + won(res.privatePension) + ' × ' + pct(res.separateRate), v: won(res.separatePrivateTax) });
    } else rows.push({ k: (res.taxCompare.better === 'comprehensive' ? '[적용] 종합과세' : '[적용] 16.5% 분리과세'), sub: res.taxCompare.better === 'comprehensive' ? '연금소득금액에 합산한 종합소득세' : '개인연금 ' + won(res.privatePension) + ' × 16.5% (소득세 15% + 지방세 1.5%)', v: won(res.taxCompare.better === 'comprehensive' ? res.taxCompare.comprehensiveTax : res.taxCompare.separateTax), cls: 'is-total' });
    rows.push({ k: '퇴직연금(이연퇴직소득) 세금', sub: '퇴직소득세율 ' + pct(res.retirementTaxRate, 1) + ' × ' + pct(res.retirementFactor, 0) + ' (실제 수령연차 ' + res.retirementYears + '년 기준)', v: won(res.retirementTax) });
    rows.push({ k: '금융소득 분리과세 (15.4%)', sub: '이자·배당 2,000만원 이하', v: won(res.financialSeparateTax) });
    rows.push({ k: '연간 세금 합계', sub: '적용한 과세 방식 기준', v: won(res.taxAnnual), cls: 'is-total' });
    rows.push({ k: '은퇴 후 건강보험료 (월)', sub: res.appliedHealthKey === 'dependent' ? '피부양자 유지 가능 → 0원' : (res.appliedHealthKey === 'voluntary' ? '임의계속가입' : '지역가입자') + ' · 건강 ' + won(res.appliedHealthMonthly) + ' (장기요양 포함)', v: won(res.appliedHealthMonthly) });
    rows.push({ k: '연간 건강보험료', sub: '월 건보료 × 12', v: won(res.appliedHealthAnnual) });
    rows.push({ k: '월 세후 실수령액', sub: '(연금 + 추가소득 − 세금 − 건보료) ÷ 12', v: won(Math.round(res.monthlyNet)), cls: 'is-total is-em' });
    $('pp-breakdown').innerHTML = kvHtml(rows);

    /* --- 안내·경고 --- */
    var notes = [];
    notes.push('퇴직연금(DC·IRP)의 <strong>퇴직금 재원</strong>은 이연퇴직소득으로 분리과세(퇴직소득세의 70%·60%·50%)되어 사적연금 <strong>1,500만원 기준에 포함되지 않습니다</strong>. IRP에 직접 납입해 세액공제 받은 돈과 운용수익은 <strong>개인연금</strong> 칸에 합쳐 넣으세요.');
    notes.push('2026년 1월 1일 이후 연금수령분부터 <strong>종신형 연금보험은 3% + 지방세 0.3% = 3.3%</strong>로 낮아졌습니다(종전 4%). 70세 미만 5.5%, 70~79세 4.4%, 80세 이상 3.3%는 지방소득세 포함 세율입니다.');
    if (res.overThreshold) notes.push('1,500만원을 1원이라도 넘으면 <strong>초과분만이 아니라 그 해 사적연금 전액</strong>이 종합과세 또는 16.5% 분리과세 대상이 됩니다. 어느 쪽을 택할지는 다음 해 5월 확정신고 때 정합니다.');
    if (res.financialIncome > P.financialThreshold) notes.push('이자·배당이 2,000만원을 넘어 금융소득 전액이 종합과세에 합산됐습니다. 지급 때 떼인 15.4%는 기납부세액으로 빠집니다.');
    notes.push('건강보험료는 입력한 연 소득·재산을 그대로 반영한 <strong>예상액</strong>입니다. 실제 고지액은 전년도 확정소득과 6월 1일 기준 재산세 과세표준이 반영 시점(매년 11월 등)에 따라 달라집니다.');
    $('pp-note').innerHTML = notes.map(function (n) { return '• ' + n; }).join('<br>');

    var warns = [];
    if (res.grossAnnual <= 0) warns.push('국민연금·퇴직연금·개인연금 수령액(만원)을 입력하면 결과가 계산됩니다.');
    if (res.excessOverLimit > 0) warns.push('연금수령한도(' + won(res.limit) + ')를 넘겨 ' + won(res.excessOverLimit) + '을 받으면 연금외수령으로 보아 기타소득세 16.5%(' + won(res.excessTax) + ')가 붙습니다.');
    if (res.age < 55 && res.privatePension > 0) warns.push('사적연금(연금저축·IRP)은 55세 이후이고 가입 5년이 지나야 연금으로 받을 수 있습니다. 55세 전 인출은 연금외수령(기타소득세 16.5%)입니다.');
    if (res.privatePension > 0 && res.age > 0 && res.age < 55) { /* 위 경고로 안내 */ }
    if (res.dependent.eligible && res.dependent.propertyLevel === 'high') warns.push('재산세 과세표준이 5억 4천만원을 넘어 9억원 이하 구간이라, 연 소득 1,000만원 이하일 때만 피부양자가 유지됩니다. 지금은 충족하지만 소득이 늘면 탈락할 수 있습니다.');
    if (res.businessRegistered) warns.push('사업자등록이 있으면 사업소득이 1원이라도 있을 때 피부양자 자격이 없습니다(주택임대소득은 등록 여부와 무관하게 제외).');
    if (res.voluntary.eligible && res.appliedHealthKey === 'voluntary' && res.healthDiff36 > 0) warns.push('임의계속가입은 직접 신청해야 합니다. 퇴직 후 처음 고지받은 지역보험료 납부기한에서 2개월이 지나면 신청할 수 없습니다.');
    setWarning('pp-warning', warns);

    ['pp-age', 'pp-national', 'pp-retire', 'pp-private', 'pp-balance', 'pp-property', 'pp-avgwage'].forEach(syncPresetChips);
  }

  /* ============================================================
     6. 시나리오 프리셋 (누구나 쉽게 — 한 번에 채우기)
     ============================================================ */
  var SCENARIOS = {
    retire5060: {
      'pp-age': '65', 'pp-national': '2100', 'pp-retire': '1200', 'pp-private': '1800',
      'pp-retire-rate': '4', 'pp-retire-years': 'under10', 'pp-balance': '30000', 'pp-year': '1',
      'pp-earned': '0', 'pp-business': '0', 'pp-rental': '0', 'pp-financial': '0', 'pp-other': '0',
      'pp-family': '1', 'pp-property': '40000', 'pp-house': 'owner', 'pp-deposit': '0', 'pp-rent': '0',
      'pp-biz-reg': false, 'pp-avgwage': '500', 'pp-insured12': true, 'pp-reduction-period': true,
      'pp-months': '12', 'pp-lifetime': false
    },
    earlyLease: {
      'pp-age': '60', 'pp-national': '900', 'pp-retire': '2000', 'pp-private': '1200',
      'pp-retire-rate': '4', 'pp-retire-years': 'under10', 'pp-balance': '50000', 'pp-year': '1',
      'pp-earned': '0', 'pp-business': '0', 'pp-rental': '1200', 'pp-financial': '1500', 'pp-other': '0',
      'pp-family': '1', 'pp-property': '50000', 'pp-house': 'owner', 'pp-deposit': '0', 'pp-rent': '0',
      'pp-biz-reg': false, 'pp-avgwage': '600', 'pp-insured12': true, 'pp-reduction-period': true,
      'pp-months': '12', 'pp-lifetime': false
    },
    continueWork: {
      'pp-age': '65', 'pp-national': '1800', 'pp-retire': '600', 'pp-private': '600',
      'pp-retire-rate': '4', 'pp-retire-years': 'under10', 'pp-balance': '15000', 'pp-year': '1',
      'pp-earned': '8000', 'pp-business': '0', 'pp-rental': '0', 'pp-financial': '0', 'pp-other': '0',
      'pp-family': '1', 'pp-property': '30000', 'pp-house': 'owner', 'pp-deposit': '0', 'pp-rent': '0',
      'pp-biz-reg': false, 'pp-avgwage': '550', 'pp-insured12': true, 'pp-reduction-period': true,
      'pp-months': '12', 'pp-lifetime': false
    },
    splitTax: {
      'pp-age': '65', 'pp-national': '1200', 'pp-retire': '1200', 'pp-private': '1400',
      'pp-retire-rate': '4', 'pp-retire-years': 'under10', 'pp-balance': '24000', 'pp-year': '1',
      'pp-earned': '0', 'pp-business': '0', 'pp-rental': '0', 'pp-financial': '0', 'pp-other': '0',
      'pp-family': '1', 'pp-property': '30000', 'pp-house': 'owner', 'pp-deposit': '0', 'pp-rent': '0',
      'pp-biz-reg': false, 'pp-avgwage': '450', 'pp-insured12': true, 'pp-reduction-period': true,
      'pp-months': '12', 'pp-lifetime': true
    }
  };

  function applyScenario(key) {
    var defs = SCENARIOS[key];
    if (!defs) return;
    Object.keys(defs).forEach(function (id) {
      var el = $(id);
      if (!el) return;
      var v = defs[id];
      if (el.type === 'checkbox') el.checked = (v === true || v === 'true');
      else el.value = v;
    });
    updatePensionPlan();
  }

  /* ============================================================
     7. 초기화 · 이벤트 연결
     ============================================================ */
  var DEFAULTS = SCENARIOS.retire5060;

  Array.prototype.slice.call(document.querySelectorAll('[data-reset]')).forEach(function (btn) {
    btn.addEventListener('click', function () {
      if (btn.getAttribute('data-reset') !== 'pensionplan') return;
      Object.keys(DEFAULTS).forEach(function (id) {
        var el = $(id);
        if (!el) return;
        var v = DEFAULTS[id];
        if (el.type === 'checkbox') el.checked = (v === true || v === 'true');
        else el.value = v;
      });
      updatePensionPlan();
    });
  });

  Array.prototype.slice.call(document.querySelectorAll('.preset-chip')).forEach(function (chip) {
    chip.addEventListener('click', function () {
      var targetId = chip.getAttribute('data-preset-target');
      var el = $(targetId);
      if (!el) return;
      var v = chip.getAttribute('data-preset-value');
      if (v === null) return;
      el.value = v;
      updatePensionPlan();
      syncPresetChips(targetId);
    });
  });

  Array.prototype.slice.call(document.querySelectorAll('[data-scenario]')).forEach(function (btn) {
    btn.addEventListener('click', function () {
      var key = btn.getAttribute('data-scenario');
      applyScenario(key);
      Array.prototype.slice.call(document.querySelectorAll('[data-scenario]')).forEach(function (b) {
        var on = b === btn;
        b.classList.toggle('is-active', on);
        b.setAttribute('aria-pressed', on ? 'true' : 'false');
      });
    });
  });

  if ($('pp-age')) {
    bind('pp-app', updatePensionPlan);
    if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', updatePensionPlan);
    else updatePensionPlan();
  }

})(typeof window !== 'undefined' ? window : this);
