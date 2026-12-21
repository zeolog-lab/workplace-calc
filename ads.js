/* ============================================================
   제오의 머니맵 — Google AdSense 광고 슬롯 제어
   ------------------------------------------------------------
   ▶ 승인 후 켜는 방법: 이 파일의 아래 3곳만 바꾸고 배포합니다.
     1) window.ADS_ENABLED = true;
     2) window.AD_UNITS.result  = 'AdSense 광고 단위 ID(숫자)';  // (a) 계산기 결과 카드 하단
     3) window.AD_UNITS.article = 'AdSense 광고 단위 ID(숫자)';  // (b) /guide · /rates 본문 중간
   ▶ ADS_ENABLED가 false인 동안에는
     - 애드센스 스크립트(adsbygoogle.js)를 요청·로드하지 않고
     - 광고 영역을 표시하거나 만들지 않으며
     - 높이를 예약하지 않습니다(빈 박스·레이아웃 점유 없음).
   ▶ ADS_ENABLED가 true여도 광고 단위 ID가 비어 있는 슬롯은 표시하지 않습니다.
   ============================================================ */
window.ADS_ENABLED = false;
window.ADSENSE_CLIENT = 'ca-pub-3348563419974336';
window.AD_UNITS = {
  result: '',
  article: ''
};

(function () {
  'use strict';

  function isEnabled() {
    return window.ADS_ENABLED === true;
  }

  function clientId() {
    return String(window.ADSENSE_CLIENT || '');
  }

  function unitFor(name) {
    var units = window.AD_UNITS || {};
    var v = units[name];
    if (typeof v !== 'string' && typeof v !== 'number') return '';
    return String(v).replace(/[^0-9]/g, '');
  }

  function loadAdsense() {
    if (!clientId()) return;
    if (document.querySelector('script[data-adsense-loader]')) return;
    var s = document.createElement('script');
    s.async = true;
    s.setAttribute('data-adsense-loader', 'true');
    s.setAttribute('crossorigin', 'anonymous');
    s.src = 'https://pagead2.googlesyndication.com/pagead/js/adsbygoogle.js?client=' + encodeURIComponent(clientId());
    (document.head || document.documentElement).appendChild(s);
  }

  // 슬롯 요소(자리)에 AdSense <ins> 코드를 채우고 광고를 요청한다.
  function mount(slot) {
    var unit = unitFor(slot.getAttribute('data-ad-slot'));
    if (!unit) return false;
    slot.innerHTML = '';
    var label = document.createElement('span');
    label.className = 'ad-slot-label';
    label.textContent = '광고';
    var ins = document.createElement('ins');
    ins.className = 'adsbygoogle';
    ins.style.display = 'block';
    ins.setAttribute('data-ad-client', clientId());
    ins.setAttribute('data-ad-slot', unit);
    ins.setAttribute('data-ad-format', 'auto');
    ins.setAttribute('data-full-width-responsive', 'true');
    slot.appendChild(label);
    slot.appendChild(ins);
    slot.hidden = false;
    slot.removeAttribute('aria-hidden');
    slot.classList.add('is-active');
    (window.adsbygoogle = window.adsbygoogle || []).push({});
    return true;
  }

  // index.html: 탭으로 여러 계산기를 오가는 페이지이므로
  // 지금 보이는 탭(서브탭 포함)의 결과 카드를 찾는다. 숨겨진 패널의 카드는 제외.
  function visibleResultCard() {
    var cards = document.querySelectorAll('.result-card');
    var pick = null;
    for (var i = 0; i < cards.length; i++) {
      if (!cards[i].closest('[hidden]')) pick = cards[i];
    }
    return pick;
  }

  function placeActiveTabSlot(slot) {
    var card = visibleResultCard();
    if (!card) return false;
    if (slot.parentNode !== card) card.appendChild(slot);
    return mount(slot);
  }

  function init() {
    if (!isEnabled()) return;

    var slots = document.querySelectorAll('[data-ad-slot]');
    if (!slots.length) return;

    var activeTabSlot = null;
    var mountedCount = 0;

    for (var i = 0; i < slots.length; i++) {
      var slot = slots[i];
      if (slot.getAttribute('data-ad-placement') === 'active-tab') {
        activeTabSlot = slot;
        if (placeActiveTabSlot(slot)) mountedCount++;
      } else if (mount(slot)) {
        mountedCount++;
      }
    }

    if (!mountedCount) return;
    document.documentElement.classList.add('ads-enabled');
    loadAdsense();

    // 탭·서브탭 전환 시 보이는 결과 카드 하단으로 슬롯을 옮긴다.
    if (activeTabSlot) {
      var panels = document.querySelectorAll('.panel, .subpanel');
      if (panels.length && window.MutationObserver) {
        var timer = null;
        var observer = new MutationObserver(function () {
          if (timer) clearTimeout(timer);
          timer = setTimeout(function () {
            timer = null;
            var before = activeTabSlot.parentNode;
            var card = visibleResultCard();
            if (!card || card === before) return;
            card.appendChild(activeTabSlot);
            mount(activeTabSlot);
          }, 60);
        });
        Array.prototype.forEach.call(panels, function (p) {
          observer.observe(p, { attributes: true, attributeFilter: ['hidden'] });
        });
      }
    }
  }

  if (document.readyState === 'loading') {
    document.addEventListener('DOMContentLoaded', init);
  } else {
    init();
  }
})();
