/*
 * 제오의 머니맵 — '내 머니맵 통합 요약' (/summary) 계산·렌더 (summary.js)
 *
 * profile-sync.js가 브라우저 localStorage(`zeo_moneymap_profile_v1`)에 저장한 내 입력값
 * (없으면 각 계산기의 기본 예시값)을 각 계산기 코어(WorkplaceCalc~Extra5)에 넣어
 * 생애 흐름 4단계를 한 화면에 요약합니다.
 * 계산은 모두 브라우저 안에서만 이루어지며 서버로 전송하지 않습니다.
 */
(function (global) {
  'use strict';

  /* ---------- 숫자·표시 도우미 ---------- */
  function fmtInt(n) {
    var v = Math.round(Number(n) || 0);
    var sign = v < 0 ? '-' : '';
    var s = String(Math.abs(v));
    return sign + s.replace(/\B(?=(\d{3})+(?!\d))/g, ',');
  }
  function won(n) { return fmtInt(n) + '원'; }
  function pct(ratio) { return (Math.round((Number(ratio) || 0) * 1000) / 10) + '%'; }

  /* ---------- 프로필 읽기 도우미 ---------- */
  function fieldsOf(p) { return (p && p.fields) || {}; }
  function rawOf(p, id) {
    var f = fieldsOf(p);
    var v = f[id];
    return (v === undefined || v === null || v === '') ? null : v;
  }
  function numOf(p, id, def) {
    var s = rawOf(p, id);
    if (s === null) return def;
    var v = Number(String(s).replace(/,/g, '').trim());
    return isFinite(v) ? v : def;
  }
  function strOf(p, id, def) {
    var s = rawOf(p, id);
    return s === null ? def : String(s);
  }
  function boolOf(p, id, def) {
    var s = rawOf(p, id);
    if (s === null) return def;
    return s === '1' || s === 'true' || s === true;
  }
  function canon(p, key, def) {
    return (p && typeof p[key] === 'number' && isFinite(p[key])) ? p[key] : def;
  }

  /* ---------- 계산기 코어 호출 ---------- */
  function buildSalary(p) {
    var C = global.WorkplaceCalc, E = global.WorkplaceCalcExtra;
    var wage = canon(p, 'salary', numOf(p, 'ye-gross', numOf(p, 'pen-income', numOf(p, 'sal-amount', 5000))));
    var monthlyWage = canon(p, 'monthly', Math.round(wage / 12));
    var sal = C.calcSalary({
      mode: 'annual',
      amountWon: wage * 10000,
      mealWon: numOf(p, 'sal-meal', 20) * 10000,
      family: canon(p, 'family', numOf(p, 'sal-family', 1)),
      children: canon(p, 'children', numOf(p, 'sal-children', 0))
    });
    var hiMode = strOf(p, 'hi-mode', 'annual') === 'monthly' ? 'monthly' : 'annual';
    var hi = E.calcHealthInsurance({
      mode: hiMode,
      amountWon: (hiMode === 'monthly' ? monthlyWage : wage) * 10000,
      mealWon: numOf(p, 'hi-meal', 20) * 10000,
      age: numOf(p, 'hi-age', 40)
    });
    return { wage: wage, monthlyWage: monthlyWage, sal: sal, hi: hi };
  }

  function buildYearEnd(p) {
    var C2 = global.WorkplaceCalcExtra2;
    var wage = canon(p, 'salary', numOf(p, 'ye-gross', 5000));
    var cardKids = numOf(p, 'ye-card-kids', 1);
    return C2.calcYearEndTax({
      grossWon: Math.round(wage * 10000),
      familyCount: canon(p, 'family', numOf(p, 'ye-family', 3)),
      elderlyCount: numOf(p, 'ye-elderly', 0),
      disabledCount: numOf(p, 'ye-disabled', 0),
      extraType: strOf(p, 'ye-extra', 'none'),
      childCreditCount: canon(p, 'children', numOf(p, 'ye-children', 1)),
      birthType: strOf(p, 'ye-birth', 'none'),
      married: boolOf(p, 'ye-married', false),
      savingsWon: Math.round(canon(p, 'savings', numOf(p, 'ye-savings', 300)) * 10000),
      irpWon: Math.round(canon(p, 'irp', numOf(p, 'ye-irp', 200)) * 10000),
      card: {
        credit: numOf(p, 'ye-card-credit', 1500) * 10000,
        check: numOf(p, 'ye-card-check', 500) * 10000,
        traditional: numOf(p, 'ye-card-traditional', 100) * 10000,
        transit: numOf(p, 'ye-card-transit', 60) * 10000,
        culture: numOf(p, 'ye-card-culture', 50) * 10000,
        childCount: cardKids
      },
      mortgageInterestWon: numOf(p, 'ye-mortgage', 0) * 10000,
      otherDeductionWon: numOf(p, 'ye-other-deduction', 0) * 10000,
      housingSavingsDeductionWon: numOf(p, 'ye-housing-savings', 0) * 10000,
      lifeInsuranceWon: numOf(p, 'ye-life-insurance', 50) * 10000,
      disabledInsuranceWon: numOf(p, 'ye-disabled-insurance', 0) * 10000,
      medicalGeneralWon: numOf(p, 'ye-medical-general', 0) * 10000,
      medicalSelfWon: numOf(p, 'ye-medical-self', 0) * 10000,
      medicalInfertilityWon: numOf(p, 'ye-medical-infertility', 0) * 10000,
      eduPreAmountWon: numOf(p, 'ye-edu-pre-amount', 0) * 10000,
      eduPreCount: numOf(p, 'ye-edu-pre-count', 0),
      eduUniAmountWon: numOf(p, 'ye-edu-uni-amount', 0) * 10000,
      eduUniCount: numOf(p, 'ye-edu-uni-count', 0),
      eduSelfWon: numOf(p, 'ye-edu-self', 0) * 10000,
      donationWon: numOf(p, 'ye-donation', 0) * 10000,
      monthlyRentWon: numOf(p, 'ye-rent', 0) * 10000,
      paidIncomeTaxWon: numOf(p, 'ye-paid', 0) * 10000
    });
  }

  function buildSeverance(p) {
    var C = global.WorkplaceCalc;
    var threeMonth;
    if (p && typeof p.salary === 'number') threeMonth = Math.round(p.salary / 4);
    else if (p && typeof p.monthly === 'number') threeMonth = p.monthly * 3;
    else threeMonth = numOf(p, 'sv-3m', 1050);
    var ordinaryRaw = rawOf(p, 'sv-ordinary');
    return C.calcSeverance({
      startMs: C.parseDateMs(strOf(p, 'sv-start', '2020-01-01')),
      endMs: C.parseDateMs(strOf(p, 'sv-end', '2026-12-31')),
      threeMonthPayWon: Math.round(threeMonth * 10000),
      threeMonthDays: numOf(p, 'sv-3m-days', 92),
      annualBonusWon: numOf(p, 'sv-bonus', 0) * 10000,
      annualLeavePayWon: numOf(p, 'sv-leavepay', 0) * 10000,
      monthlyOrdinaryWon: ordinaryRaw === null ? null : numOf(p, 'sv-ordinary', 0) * 10000
    });
  }

  function buildUnemployment(p, monthlyWage) {
    var E = global.WorkplaceCalcExtra;
    var insuredMonths = Math.round(numOf(p, 'ue-years', 3) * 12 + numOf(p, 'ue-months', 0));
    return E.calcUnemployment({
      age: numOf(p, 'ue-age', 48),
      insuredMonths: insuredMonths,
      monthlyAvgWageWon: Math.round(monthlyWage * 10000),
      dailyHours: numOf(p, 'ue-hours', 8)
    });
  }

  function buildInvestment(p) {
    var C4 = global.WorkplaceCalcExtra4, C5 = global.WorkplaceCalcExtra5;
    var ci = C4.calcCompoundInterest({
      mode: strOf(p, 'ci-mode', 'both'),
      principalWon: numOf(p, 'ci-principal', 1000) * 10000,
      monthlyWon: numOf(p, 'ci-monthly', 100) * 10000,
      years: numOf(p, 'ci-years', 20),
      rate: numOf(p, 'ci-rate', 7.5) / 100,
      inflation: numOf(p, 'ci-inflation', 2.5) / 100,
      account: strOf(p, 'ci-account', 'general')
    });
    var os = C5.calcOverseasStockTax({
      profitWon: numOf(p, 'os-profit', 1000) * 10000,
      lossWon: numOf(p, 'os-loss', 200) * 10000,
      feeWon: numOf(p, 'os-fee', 0) * 10000
    });
    var isa = C5.calcIsaTax({
      isaType: strOf(p, 'isa-type', 'general'),
      profitWon: numOf(p, 'isa-profit', 500) * 10000,
      lossWon: numOf(p, 'isa-loss', 0) * 10000,
      conversionWon: numOf(p, 'isa-conv', 1000) * 10000,
      pensionRate: strOf(p, 'isa-pension-rate', '16.5')
    });
    return { ci: ci, os: os, isa: isa, savingTotal: os.saving + isa.totalBenefit };
  }

  function buildPension(p) {
    var C3 = global.WorkplaceCalcExtra3;
    var yearsMap = { under10: 1, '10to20': 11, over20: 21 };
    var yearsSel = strOf(p, 'pp-retire-years', 'under10');
    return C3.calcPensionPlan({
      age: numOf(p, 'pp-age', 65),
      lifetime: boolOf(p, 'pp-lifetime', false),
      nationalPension: numOf(p, 'pp-national', 2100) * 10000,
      retirementPension: numOf(p, 'pp-retire', 1200) * 10000,
      retirementTaxRate: numOf(p, 'pp-retire-rate', 4) / 100,
      retirementYears: yearsMap[yearsSel] || 1,
      privatePension: numOf(p, 'pp-private', 1800) * 10000,
      accountBalance: numOf(p, 'pp-balance', 30000) * 10000,
      withdrawalYear: numOf(p, 'pp-year', 1),
      earnedIncome: numOf(p, 'pp-earned', 0) * 10000,
      businessIncome: numOf(p, 'pp-business', 0) * 10000,
      rentalIncome: numOf(p, 'pp-rental', 0) * 10000,
      financialIncome: numOf(p, 'pp-financial', 0) * 10000,
      otherIncome: numOf(p, 'pp-other', 0) * 10000,
      familyCount: numOf(p, 'pp-family', 1),
      propertyTaxBase: numOf(p, 'pp-property', 40000) * 10000,
      deposit: numOf(p, 'pp-deposit', 0) * 10000,
      monthlyRent: numOf(p, 'pp-rent', 0) * 10000,
      hasHousing: strOf(p, 'pp-house', 'owner') === 'owner',
      businessRegistered: boolOf(p, 'pp-biz-reg', false),
      avgMonthlyWage: numOf(p, 'pp-avgwage', 500) * 10000,
      insured12of18: boolOf(p, 'pp-insured12', true),
      inReductionPeriod: boolOf(p, 'pp-reduction-period', true),
      monthsWorked: numOf(p, 'pp-months', 12)
    });
  }

  /* ---------- 4단계 통합 요약 계산 ---------- */
  function compute(profile) {
    var p = profile || { fields: {} };
    var salary = buildSalary(p);
    var ye = buildYearEnd(p);
    var sev = buildSeverance(p);
    var ue = buildUnemployment(p, salary.monthlyWage);
    var inv = buildInvestment(p);
    var pen = buildPension(p);

    var workHealth = salary.hi.employeeTotal;
    var afterHealth = pen.appliedHealthMonthly;
    var healthText, healthSub;
    if (pen.appliedHealthKey === 'dependent') {
      healthText = '직장 월 ' + won(workHealth) + ' → 은퇴 후 피부양자 · 0원';
      healthSub = '건강보험료 변화: 월 ' + won(workHealth) + ' 부담 → 피부양자 자격 가능 · 0원';
    } else if (pen.appliedHealthKey === 'voluntary') {
      var volSaving = Math.max(0, pen.regional.monthlyTotal - afterHealth);
      healthText = '직장 월 ' + won(workHealth) + ' → 임의계속가입 월 ' + won(afterHealth);
      healthSub = '지역가입자 월 ' + won(pen.regional.monthlyTotal) + '보다 월 ' + won(volSaving) + ' 적음 · 최대 ' + pen.voluntary.months + '개월';
    } else {
      var diffH = afterHealth - workHealth;
      healthText = '직장 월 ' + won(workHealth) + ' → 지역가입자 월 ' + won(afterHealth);
      healthSub = '건강보험료 ' + (diffH >= 0 ? '월 ' + won(diffH) + ' 늘어남' : '월 ' + won(-diffH) + ' 줄어듦') + ' · 피부양자 자격 불가';
    }

    var refundText = ye.refund > 0 ? '환급 ' + won(ye.refund) : (ye.refund < 0 ? '추가 납부 ' + won(-ye.refund) : '환급·납부 없음');
    var refundSub = '연금저축·IRP 세액공제 ' + won(ye.pensionCredit) + ' 반영 · 결정세액 ' + won(ye.totalDecision) + ' · 기납부 ' + won(ye.paidTotal) +
      (ye.paidByUser ? '' : ' (간이세액표 추정)');

    var sevYears = sev.validDates ? (sev.days / 365) : 0;
    var sevSub = sev.validDates
      ? '세전 · 재직 ' + fmtInt(sev.days) + '일(' + sevYears.toFixed(1) + '년) · 최근 3개월 임금총액 ' + won(sev.threeMonthTotal) + ' 기준'
      : '입사일·퇴사일을 확인해 주세요';

    var ueSub = ue.dailyBenefit > 0
      ? '1일 ' + won(ue.dailyBenefit) + ' × ' + ue.payableDays + '일 · 만 ' + ue.age + '세 · 월 평균임금 ' + won(ue.wageWon) + ' 기준'
      : '월 평균임금을 확인해 주세요';

    var ciLabel = inv.ci.chosen && inv.ci.chosen.label ? inv.ci.chosen.label : '일반과세';
    var ciSub = '원금 ' + won(inv.ci.totalContrib) + ' → ' + inv.ci.years + '년 뒤 · 연 ' + pct(inv.ci.rate) + ' · ' + ciLabel + ' 세후';

    var savingSub = '해외주식 손익통산 ' + won(inv.os.saving) + ' · ISA 절세 ' + won(inv.isa.totalBenefit) +
      '(전환 세액공제 ' + won(inv.isa.conversionCredit) + ' 포함)';

    var penSub = '세전 월 ' + won(Math.round(pen.monthlyGross)) + ' − 세금 ' + won(Math.round(pen.monthlyTax)) +
      ' − 건보료 ' + won(Math.round(pen.monthlyHealth)) + ' · 연간 실수령 ' + won(pen.netAnnual);

    var fieldCount = Object.keys(fieldsOf(p)).length;
    var hasProfile = fieldCount > 0 || ['salary', 'monthly', 'family', 'children', 'savings', 'irp'].some(function (k) {
      return typeof p[k] === 'number';
    });
    var sourceText = hasProfile
      ? '내 입력값 ' + fieldCount + '개 기준 · 이 브라우저에만 저장된 값'
      : '저장된 내 입력값이 없어 기본 예시값 기준입니다';

    return {
      profile: p,
      raw: { wage: salary.wage, monthlyWage: salary.monthlyWage, sal: salary.sal, hi: salary.hi, ye: ye, sev: sev, ue: ue, ci: inv.ci, os: inv.os, isa: inv.isa, pen: pen, workHealth: workHealth, savingTotal: inv.savingTotal },
      text: {
        netMonthly: won(salary.sal.netMonthly),
        netSub: '월 급여 총액 ' + won(salary.sal.monthlyGross) + ' · 4대보험 ' + won(salary.sal.ins.total) + ' · 세금 ' + won(salary.sal.tax.total) + ' · 연간 실수령 ' + won(salary.sal.netAnnual),
        yeRefund: refundText,
        yeSub: refundSub,
        insMonthly: won(workHealth),
        insSub: '월 본인 부담(건강·장기요양·국민연금·고용) · 회사 포함 ' + won(salary.hi.billTotal) + ' · 연간 ' + won(salary.hi.annualEmployee),
        severance: sev.validDates ? won(sev.pay) : '—',
        severanceSub: sevSub,
        unemployment: won(ue.total),
        unemploymentSub: ueSub,
        compound: won(Math.round(inv.ci.netFinal)),
        compoundSub: ciSub,
        saving: won(inv.savingTotal),
        savingSub: savingSub,
        pension: won(Math.round(pen.monthlyNet)),
        pensionSub: penSub,
        health: healthText,
        healthSub: healthSub,
        source: sourceText
      }
    };
  }

  /* ---------- 복사용 요약문 ---------- */
  function buildText(res) {
    var t = res.text;
    return [
      '[제오의 머니맵 — 내 머니맵 통합 요약]',
      '',
      '1) 직장 근무 중',
      '· 월 실수령액: ' + t.netMonthly + ' (' + t.netSub + ')',
      '· 연말정산: ' + t.yeRefund + ' (' + t.yeSub + ')',
      '· 4대보험료(본인): ' + t.insMonthly,
      '',
      '2) 퇴직·이직 시',
      '· 예상 퇴직금: ' + t.severance + ' (' + t.severanceSub + ')',
      '· 실업급여 총액: ' + t.unemployment + ' (' + t.unemploymentSub + ')',
      '',
      '3) 투자·자산',
      '· 투자 복리 예상 자산: ' + t.compound + ' (' + t.compoundSub + ')',
      '· 해외주식·ISA 예상 절세액: ' + t.saving + ' (' + t.savingSub + ')',
      '',
      '4) 노후·연금',
      '· 예상 월 노후 연금(세후): ' + t.pension + ' (' + t.pensionSub + ')',
      '· 지역건보료 변화: ' + t.health + ' — ' + t.healthSub,
      '',
      '※ ' + t.source + ' · 참고용 추정치입니다.',
      'https://workplace-calc.pages.dev/summary'
    ].join('\n');
  }

  /* ---------- 화면 렌더 ---------- */
  function setText(id, value) {
    if (typeof document === 'undefined') return;
    var el;
    try { el = document.getElementById(id); } catch (e) { el = null; }
    if (el) el.textContent = value;
  }

  function readProfile() {
    if (global.ZeoProfileSync && typeof global.ZeoProfileSync.read === 'function') return global.ZeoProfileSync.read();
    return { fields: {} };
  }

  function render(profile) {
    var res = compute(profile || readProfile());
    var t = res.text;
    setText('sum-source', t.source);
    setText('sum-work-net', t.netMonthly);
    setText('sum-work-net-sub', t.netSub);
    setText('sum-work-ye', t.yeRefund);
    setText('sum-work-ye-sub', t.yeSub);
    setText('sum-work-ins', t.insMonthly);
    setText('sum-work-ins-sub', t.insSub);
    setText('sum-out-severance', t.severance);
    setText('sum-out-severance-sub', t.severanceSub);
    setText('sum-out-unemployment', t.unemployment);
    setText('sum-out-unemployment-sub', t.unemploymentSub);
    setText('sum-inv-compound', t.compound);
    setText('sum-inv-compound-sub', t.compoundSub);
    setText('sum-inv-saving', t.saving);
    setText('sum-inv-saving-sub', t.savingSub);
    setText('sum-ret-pension', t.pension);
    setText('sum-ret-pension-sub', t.pensionSub);
    setText('sum-ret-health', t.health);
    setText('sum-ret-health-sub', t.healthSub);
    return res;
  }

  function fallbackCopy(text) {
    try {
      var ta = document.createElement('textarea');
      ta.value = text;
      ta.setAttribute('readonly', '');
      ta.style.position = 'fixed';
      ta.style.top = '-1000px';
      document.body.appendChild(ta);
      ta.select();
      var ok = document.execCommand && document.execCommand('copy');
      document.body.removeChild(ta);
      return !!ok;
    } catch (e) { return false; }
  }

  function initSummary() {
    if (typeof document === 'undefined') return;
    var res = render(readProfile());
    var btn = null;
    try { btn = document.getElementById('summary-copy'); } catch (e) { btn = null; }
    if (btn && btn.addEventListener) {
      btn.addEventListener('click', function () {
        var now = compute(readProfile());
        var text = buildText(now);
        function done(ok) {
          btn.textContent = ok ? '복사됨 ✓' : '복사 실패 — 길게 눌러 복사';
          if (typeof setTimeout === 'function') setTimeout(function () { btn.textContent = '요약 텍스트 복사'; }, 1800);
        }
        try {
          if (global.navigator && navigator.clipboard && navigator.clipboard.writeText) {
            navigator.clipboard.writeText(text).then(function () { done(true); }, function () { done(fallbackCopy(text)); });
            return;
          }
        } catch (e) {}
        done(fallbackCopy(text));
      });
    }
    var resetBtn = null;
    try { resetBtn = document.getElementById('sync-reset'); } catch (e) { resetBtn = null; }
    if (resetBtn && resetBtn.addEventListener) {
      resetBtn.addEventListener('click', function () {
        if (global.ZeoProfileSync) global.ZeoProfileSync.clear();
        if (global.location && typeof global.location.reload === 'function') {
          try { global.location.reload(); return; } catch (e) {}
        }
        render(readProfile());
      });
    }
    return res;
  }

  var API = {
    compute: compute,
    buildText: buildText,
    render: render,
    readProfile: readProfile,
    init: initSummary
  };
  global.ZeoSummary = API;

  if (typeof document === 'undefined') return;
  initSummary();

})(typeof window !== 'undefined' ? window : this);
