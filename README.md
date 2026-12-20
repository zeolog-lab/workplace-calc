# 직장인·투자자 실무 계산기 6종 (2026년 기준)

빌드 도구 없이 바로 열리고 무료 정적 호스팅(GitHub Pages, Cloudflare Pages, Netlify, Vercel 등)에 그대로 올릴 수 있는
순수 HTML/CSS/JavaScript 계산기 사이트입니다.

- **1. 연금 세액공제 계산기** — 연금저축(600만원)·IRP/DC 합산(900만원) 한도, 공제율 16.5% / 13.2%, 한도까지 남은 금액 안내, 900만원 한도 채움 비율 프로그레스 바
- **2. 연봉 실수령액 계산기** — 2026년 4대보험 요율(국민연금 9.5% 등), 비과세 식대(월 20만원), 2026.2.27. 개정 근로소득 간이세액표(표 전체 내장), 자녀세액공제, 지방소득세
- **3. 연차수당·퇴직금 계산기** — 통상임금 기반 연차 미사용수당, 평균임금·통상임금 비교 기반 퇴직금(세전), 퇴직소득세 안내
- **4. 건강보험료 계산기 (`/health-insurance`)** — 2026년 직장가입자 요율(건강보험 7.19%, 장기요양 0.9448%, 국민연금 9.5%, 고용보험 1.8%)로 본인·회사 부담과 월 공제액 계산, 보수월액 상·하한·65세 이상 고용보험 제외 반영
- **5. 실업급여(구직급여) 계산기 (`/unemployment`)** — 2026.1.1. 이후 이직자 기준 상한 68,100원·하한 66,048원(8시간), 만 나이·가입기간별 지급일수 120~270일, 총 예상 수령액
- **6. 배당소득세 계산기 (`/dividend-tax`)** — 국내 상장주식 배당금 원천징수 14% + 지방소득세 1.4% = 15.4%, 금융소득 종합과세 2,000만원 문턱, ISA·연금저축 세후 비교
- **정보 구조(IA)** — 계산기를 `급여·수령액`(연봉 실수령액·건강보험료) / `세금·공제`(연금 세액공제·배당소득세) / `일·퇴직`(연차수당·퇴직금·실업급여) 3개 그룹으로 묶어 메인 카드 목록·상단 그룹 드롭다운·모바일 가로 스크롤 칩·하단 탭바·관련 계산기 링크를 `tools-index.js` 메타데이터에서 자동 렌더
- **편의 기능** — 연금 세액공제·연봉 실수령액 입력란의 **빠른 금액 프리셋 칩**(총급여 4,000만·5,500만·8,000만·1억, 연금저축 400만·600만, IRP 300만·600만·900만 등)으로 터치 한 번에 입력·재계산
- **시각화 · 앱형 UI** — 3D 일러스트 히어로(좌우 2단)·가이드 썸네일 카드(`assets/`), 연봉 실수령액 **실시간 SVG 도넛 차트**(실수령률 중앙 표시), 연금 납입액 vs 세액공제 환급액 **비교 게이지**, 연차 사용 비율·퇴직금 근속/임금 구성 바 차트, 모바일 전용 **앱형 바텀 내비게이션**(연금 · 실수령 · 퇴직금)
- **디자인** — Pretendard Variable 폰트(CDN, 실패 시 system-ui 폴백), 네이비/블루 핀테크 스타일 히어로·탭 아이콘(인라인 SVG)·결과 카드

## 파일 구성

| 파일 | 역할 |
| --- | --- |
| `index.html` | 사이트 본문, SEO·OpenGraph 메타, JSON-LD, 광고 슬롯(연결 전 숨김) |
| `styles.css` | 모바일·PC 반응형 스타일 (Pretendard CDN 폰트, 시스템 폰트 폴백) |
| `app.js` | 계산 코어(순수 함수, `window.WorkplaceCalc`로 노출) + UI(탭 전환·즉시 계산·프리셋 칩·SVG 도넛 차트·비교 게이지·비율 바·바텀 내비게이션·렌더링) |
| `extra-app.js` | 추가 계산기 3종 코어(`window.WorkplaceCalcExtra`) + 페이지별 UI (건강보험료·실업급여·배당소득세) |
| `tools-index.js` | 사이트 IA 메타데이터(`window.WorkplaceTools`: 그룹·도구 목록)와 그룹 메뉴·모바일 칩·하단 탭바·메인 카드·관련 링크 렌더러 |
| `health-insurance.html` · `unemployment.html` · `dividend-tax.html` | 추가 계산기 3종 정적 페이지 (공통 헤더·푸터·개인정보처리방침 링크, 페이지별 색 주제) |
| `assets/` | 3D 일러스트 이미지 7장 — `hero-finance.png`(840×472), `guide-pension.png`·`guide-salary.png`·`guide-severance.png`·`guide-health.png`·`guide-unemployment.png`·`guide-dividend.png`(640×400, 256색 최적화 PNG) |
| `payroll-table-2026.js` | 2026년 근로소득 간이세액표 원문 데이터(646개 급여 구간 × 공제대상가족 1~11명 = 7,106개 값 + 10,000천원 초과 산식용 기준값) |
| `privacy.html` | 개인정보처리방침 (로컬 계산·입력값 미수집, Google AdSense 광고 쿠키 안내, 문의처) — Cloudflare Pages의 Clean URLs로 `/privacy` 주소로도 열림 |
| `robots.txt` | 검색 로봇 크롤링 허용 및 sitemap.xml 위치 안내 |
| `sitemap.xml` | 메인(`/`)·추가 계산기 3종(`/health-insurance`, `/unemployment`, `/dividend-tax`)·개인정보처리방침(`/privacy`) 사이트맵 |
| `tests/test-calculations.py` | 계산 코어 검증 테스트 80여 항목 (quickjs로 app.js 실행) |
| `tests/test-dom-smoke.py` | index.html의 id·기본값을 재현한 가짜 DOM으로 UI 렌더·이벤트·초기화·탭 전환 스모크 테스트 |
| `tests/test-visual-charts.py` | 도넛 차트·게이지·연차/퇴직금 비율 바 데이터(순수 함수) 검증 테스트 |

## 로컬에서 보기

`index.html`을 브라우저로 열면 바로 동작합니다. 폰트는 `cdn.jsdelivr.net`의 Pretendard Variable을 불러오며, 오프라인이거나 CDN이 막혀도 `system-ui` 계열 시스템 폰트로 자동 대체됩니다. 로컬 서버로 확인하려면:

```bash
cd web-tools/workplace-calc
python3 -m http.server 8000
# 브라우저에서 http://localhost:8000
```

## 무료 호스팅 배포

**Cloudflare Pages 주소(`https://workplace-calc.pages.dev/`)** 로 `index.html`의 `canonical`·`og:url`·`og:image`와 `robots.txt`·`sitemap.xml`·`privacy.html`의 주소가 설정되어 있습니다.
다른 주소로 배포한다면 아래 파일들의 주소를 그 주소로 바꾸세요.

- `index.html`: `<link rel="canonical" href="https://workplace-calc.pages.dev/">`, `og:url`, `og:image`
- `privacy.html`: `canonical`, `og:url` (`https://workplace-calc.pages.dev/privacy`), `og:image`
- `robots.txt`: `Sitemap: https://workplace-calc.pages.dev/sitemap.xml`
- `sitemap.xml`: `<loc>` 주소 2건

### GitHub Pages
1. GitHub에 새 저장소(Public)를 만들고 이 폴더의 파일(`index.html`, `styles.css`, `app.js`, `payroll-table-2026.js`, `assets/` 폴더)을 저장소 루트에 올립니다.
2. 저장소 **Settings → Pages → Build and deployment → Source: Deploy from a branch → Branch: main / (root)** 저장.
3. 잠시 후 `https://<아이디>.github.io/<저장소>/` 주소로 열립니다. (저장소 이름을 `<아이디>.github.io`로 하면 루트 주소)

### Cloudflare Pages (현재 운영)
1. Cloudflare 대시보드 → **Compute → Workers & Pages → Create → Pages → Direct Upload** 에서 이 폴더(또는 `index.html`·`styles.css`·`app.js`·`payroll-table-2026.js`·`privacy.html`·`robots.txt`·`sitemap.xml`·`assets/` 가 루트에 오는 zip)를 업로드합니다.
2. 프로젝트 이름 `workplace-calc` → `https://workplace-calc.pages.dev/` 주소가 발급되며, 재배포할 때마다 같은 주소에 반영됩니다.
3. Git 저장소를 연결하려면 **Build command: (비움) / Build output directory: `web-tools/workplace-calc`** 로 지정합니다.

### 애드센스 광고 슬롯
`index.html`에 준비된 위치 (CSS 여백 포함):

1. 헤더 아래 상단 배너 — `<div class="ad-slot ad-top" data-ad-slot="top">`
2. 계산기 아래 배너 — `<div class="ad-slot ad-bottom" data-ad-slot="bottom">`
3. (주석 처리됨) 푸터 위 — `ad-footer`

**애드센스 연결 전에는 숨김 상태입니다.** `.ad-slot`은 기본 `display: none`이고 슬롯 요소에 `hidden` 속성이 붙어 있어 방문자 화면에는 빈 점선 박스가 보이지 않습니다.
AdSense 승인 후 슬롯을 켜려면: ① 해당 슬롯에서 `hidden` 속성을 지우고 ② class에 `is-active`를 추가한 뒤(`class="ad-slot ad-top is-active"`) ③ `<span>광고 영역</span>`을 지우고 AdSense 코드를 넣으세요. `aria-hidden="true"`는 광고 코드로 교체할 때 함께 지우세요.

## 테스트 실행

```bash
python3 -m pip install quickjs
python3 web-tools/workplace-calc/tests/test-calculations.py
python3 web-tools/workplace-calc/tests/test-dom-smoke.py
python3 web-tools/workplace-calc/tests/test-visual-charts.py
```

## 2026년 적용 기준 · 출처 (최종 확인 2026-12-20)

### 1. 연금저축·IRP 세액공제
- 한도: 연금저축 연 600만원, 연금저축 + IRP·DC 본인 추가 납입분 합산 연 900만원 (IRP만으로도 900만원 가능)
- 공제율(지방소득세 포함): 총급여 5,500만원 이하(근로소득만 있는 경우) / 종합소득금액 4,500만원 이하 → **16.5%** (소득세 15% + 지방세 1.5%), 초과 → **13.2%** (12% + 1.2%)
- 최대 세액공제액: 148만 5,000원 / 118만 8,000원
- 2026년 개정세법 기준 한도·공제율 변동 없음
- 출처: 국가법령정보센터 [소득세법 제59조의3](https://www.law.go.kr/LSW/lsLinkProc.do?joNo=005903&lsNm=%EC%86%8C%EB%93%9D%EC%84%B8%EB%B2%95&mode=11) (시행 2026.1.1., 법률 제21221호)

### 2. 2026년 4대보험 요율 (직장가입자, 근로자 부담)
| 보험 | 전체 | 근로자 |
| --- | --- | --- |
| 국민연금 | 9.5% | 4.75% |
| 건강보험 | 7.19% | 3.595% |
| 장기요양보험 | 0.9448% (건강보험료의 13.14%) | 절반 |
| 고용보험(실업급여) | 1.8% | 0.9% |

- 국민연금: 2025년 연금개혁에 따라 2026년 9.5% 시작, 2033년 13%까지 매년 0.5%p 인상. 기준소득월액 2026.7.1.~2027.6.30. 하한 41만원·상한 659만원
- 건강보험: 보수월액 하한 280,667원·상한 127,725,731원, 10원 미만 절사. 2026년 7.19% (전년 7.09%)
- 장기요양: 0.9448% (2026.7.1. 시행령 기준), 건강보험료의 13.14%
- 고용보험: 2026년 0.9% 유지 (2027년 1.0% 인상 시행령 개정안은 2026-09-22 입법예고, 2026년 미적용). 65세 이상 부과 제외
- 출처: [국민연금공단 4대보험료 안내](https://www.nps.or.kr/pnsinfo/ntpsklg/getOHAF0097M0.do?menuId=MN24001131), [4대사회보험 정보연계센터](https://www.4insure.or.kr/pbiz/ntcn/inscSmlCalcView.do), [국민건강보험공단 2026년도 보험료율 인상 안내](https://www.nhis.or.kr/nhis/etc/20251204_banner_pop01.do), [보건복지부 2026년 건강보험료율 7.19% 결정](https://www.mohw.go.kr/board.es?act=view&bid=0027&list_no=1487279&mid=a10503000000)

### 3. 근로소득 간이세액표 (소득세법 시행령 별표 2)
- 개정 2026.2.27. (시행 2026.3.1. 이후 지급분) 원문 PDF(별표 2, 27쪽)를 국가법령정보센터에서 내려받아 표 전체(646개 구간, 월 770천원~10,000천원)를 `payroll-table-2026.js`에 그대로 옮겼습니다.
- 8~20세 자녀 세액공제(월액): 1명 20,830원, 2명 45,830원, 3명 이상 45,830원 + 2명 초과 1명당 33,330원
- 10,000천원 초과 구간은 별표 2 비고의 산식(98%·35~45% 등)을 그대로 구현
- 지방소득세: 소득세의 10%, 10원 미만 절사
- 비과세 식대: 월 20만원 (소득세법 제12조 제3호 러목)
- 출처: [국가법령정보센터 소득세법 시행령 별표 2](https://www.law.go.kr/LSW/lsBylInfoPLinkR.do?bylBrNo=00&bylCls=BE&bylEfYd=20261001&bylEfYdYn=Y&bylNo=0002&lsiSeq=290841), [국세청 근로소득 원천징수방법](https://www.nts.go.kr/nts/cm/cntnts/cntntsView.do?cntntsId=7862)

### 4. 연차수당·퇴직금
- 2026년 최저임금: 시간급 10,320원, 월 환산 2,156,880원(209시간) — 고용노동부 고시 제2025-47호
- 연차수당 = 미사용 일수 × (월 통상임금 ÷ 209시간 → 원 단위 절사) × 1일 소정근로시간(8시간) — 근로기준법 제60조·시행령 제6조
- 퇴직금 = (1일 평균임금 또는 1일 통상임금 중 큰 값) × 30일 × 재직일수 ÷ 365, 3개월 임금총액에 상여금·연차수당은 각 3/12 가산 — 근로기준법 제2조·시행령 제2조, 근로자퇴직급여 보장법 제8조
- 출처: [고용노동부 퇴직금 계산](https://moel.go.kr/retirementpayCal.do)

## 해마다 갱신할 곳

`app.js` 상단의 `RATES_2026` 객체 (요율·한도·기준소득월액 상하한·최저임금·자녀세액공제 월액)와
`payroll-table-2026.js`(간이세액표)만 바꾸면 됩니다. 간이세액표는 다음 해 시행령 별표 2가 게시되면
국가법령정보센터에서 PDF를 받아 표 값을 다시 추출하고, `tests/`의 테스트 숫자(표 발췌값)를 새 표에 맞게 고친 뒤 실행하세요.

## 주의

- 모든 계산 결과는 참고용 추정치이며, 실제 급여명세서·연말정산·퇴직 정산 금액과 다를 수 있습니다.
- 입력값은 브라우저 안에서만 계산되며 서버로 전송·저장되지 않습니다.
