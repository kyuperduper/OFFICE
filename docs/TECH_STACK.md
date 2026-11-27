# 기술 스택

**코코 비서실 본부** (`kyuperduper/OFFICE`)의 실제 구현 코드를 기준으로 정리한 기술 스택 문서입니다.
이 문서의 모든 내용은 저장소의 파일(`index.html`, `styles.css`, `app.js`, `data.js`, `README.md`)에서 확인되는 사실만 담았습니다.

---

## 1. 한눈에 보기

| 구분 | 선택 | 구현에서 확인되는 근거 |
| --- | --- | --- |
| 실행 환경 | 모던 브라우저 (클라이언트 전용, 서버 로직 없음) | 정적 파일 5개 + 이미지, API 호출 없음 |
| 마크업 | HTML5 단일 문서 `index.html` | `lang="ko"`, 시맨틱 태그, `<dialog>`, `<picture>` |
| 스타일 | CSS3 단일 파일 `styles.css` (전처리기 없음) | `:root` 커스텀 프로퍼티, Grid/Flex, `@media`, `@keyframes` |
| 스크립트 | Vanilla JavaScript (프레임워크 없음) | `app.js` · `data.js` 두 파일, IIFE + `"use strict"` |
| 문법 수준 | ES5 문법(`var`, `function`) + Promise | 화살표 함수·`let`·`const` 없음, 템플릿 리터럴 없음 |
| 의존성 | **0개** (npm·`package.json`·CDN 없음) | 외부 `<script>`/`<link>` 없음 |
| 빌드 | **없음** (파일을 그대로 배포) | 번들러·트랜스파일러·태스크 러너 없음 |
| 데이터 | `data.js`의 단일 전역 객체 `window.COCO_OFFICE` | `meta` · `statuses` · `parts` · `routines` |
| 상태 저장 | `localStorage` (키 2개) | `cocoOffice.lock.v1`, `cocoOffice.motion` |
| 암호화 | Web Crypto API — `getRandomValues` + `SubtleCrypto.digest("SHA-256")` | PIN salt 생성과 해시 계산 |
| 이미지 | `.webp` / `.jpg` / `.svg` | `<picture>` 폴백, SVG 파비콘·인라인 아이콘 |
| 폰트 | 시스템 폰트 스택 (Pretendard 우선) | 웹폰트 파일 다운로드 없음 |
| 배포 | GitHub Pages 정적 호스팅 (`main` / root) | `.nojekyll`, 상대 경로만 사용 |

---

## 2. 무의존성 Vanilla 구조

### 2.1 파일 구성

| 파일 | 성격 | 역할 |
| --- | --- | --- |
| `index.html` | 약 190줄 | 화면 뼈대. 잠금 화면, 본부 헤더, 두 개 탭, 파트 상세 패널, 설정 다이얼로그 |
| `styles.css` | 약 950줄 | 디자인 토큰, 레이아웃, 반응형, 애니메이션, 모션 차단 규칙 |
| `app.js` | 약 790줄 | 렌더링, 방 선택, 루틴 시간 계산, 움직임 토글, PIN 잠금 |
| `data.js` | 약 210줄 | 화면에 그려지는 모든 내용(파트 5 · 루틴 7 · 상태 사전 · 메타) |
| `assets/` | 이미지 3종 | `office-map.webp` · `office-map.jpg` · `favicon.svg` |
| `.nojekyll` | 빈 파일 | GitHub Pages의 Jekyll 처리 건너뛰기 |
| `README.md` | 안내 | 사용법, 구조, 데이터 수정법, 배포 방법 |

### 2.2 스크립트 로딩과 전역

```html
<script src="data.js" defer></script>
<script src="app.js" defer></script>
```

- 두 파일 모두 **즉시 실행 함수(IIFE)** 이고 `"use strict"`로 시작합니다. 전역에 남기는 이름은 `window.COCO_OFFICE` 하나뿐입니다.
- `defer`이므로 DOM 파싱이 끝난 뒤 **작성 순서대로** 실행됩니다. `data.js`가 먼저 `window.COCO_OFFICE`를 만들고, `app.js`가 그것을 읽습니다.
- `app.js`는 시작부에서 `var OFFICE = window.COCO_OFFICE; if (!OFFICE) { return; }`로 데이터 파일이 없을 때 조용히 중단합니다. 데이터 파일 하나가 실패해도 콘솔 에러를 흩뿌리지 않는 방어입니다.
- `app.js`는 `document.readyState`를 확인해 `DOMContentLoaded` 시점 또는 즉시 `boot()`을 실행합니다.

### 2.3 사용하는 브라우저 API

| API | 쓰이는 곳 | 미지원·차단 시 동작 |
| --- | --- | --- |
| `localStorage` | PIN 레코드, 움직임 설정 | `try/catch` 래퍼(`store.get/set/del`)가 예외를 삼키고 `null`/`false` 반환. 앱은 계속 동작하고, PIN 저장 실패 시 경고 문구 표시 |
| `crypto.getRandomValues` | salt 12바이트 생성 | `Math.random()`으로 대체해 12바이트 생성 |
| `crypto.subtle.digest("SHA-256")` | PIN 해시 | 보조 해시(`fallbackHash`)로 대체 (5.3 참고) |
| `TextEncoder` | 해시 입력 문자열 인코딩 | 없으면 보조 해시 경로 |
| `matchMedia` | `prefers-reduced-motion`, `(max-width: 940px)` | 모션은 "켜짐"으로, 패널은 데스크톱 레이아웃으로 동작 |
| `<dialog>.showModal()` | 잠금 설정 시트 | `setAttribute("open", "")` 폴백 |
| `history.replaceState` | 탭 상태를 URL에 반영 | `try/catch` — `file://`로 열 때 무시 |
| CSS 커스텀 프로퍼티 (`style.setProperty`) | 핫스팟 좌표·색·딜레이 | — |
| `classList`, `dataset`, `focus({preventScroll})` | 상태 클래스, 데이터 속성, 포커스 복원 | — |

---

## 3. HTML5 — 구조와 접근성

### 3.1 문서 메타

- `<html lang="ko">`, `<meta name="viewport" content="width=device-width, initial-scale=1, viewport-fit=cover">` — 아이폰 안전영역까지 고려한 뷰포트.
- `<meta name="color-scheme" content="light">` · `<meta name="theme-color" content="#FAF4E9">` — **라이트 테마 고정**(다크 모드는 구현되어 있지 않음).
- `description` + Open Graph(`og:type/site_name/title/description/url/image`) + `twitter:card=summary_large_image`.
- 파비콘은 SVG(`assets/favicon.svg`), 본문 로고는 HTML 안에 **인라인 SVG**로 그려 추가 요청이 없습니다.

### 3.2 시맨틱 구조

```
div.lock            잠금 화면 (role="dialog" aria-modal="true")
div.app
  header.hq         브랜드 · 움직임/잠금/설정 버튼 · 인사말 · 상태 pill
  nav.tabs          role="tablist" (오피스 맵 / 작업실 · 자동 루틴)
  main
    section#view-office    role="tabpanel"  → 지도 카드 + aside#panel
    section#view-routines  role="tabpanel"  → 루틴 헤더 + 카드 그리드
  footer.foot
dialog#settings     잠금 설정 시트
```

### 3.3 접근성 처리

| 항목 | 구현 |
| --- | --- |
| 탭 | `role="tablist" / tab / tabpanel`, `aria-selected`, `aria-controls`, `aria-labelledby` |
| 핫스팟 | `aria-label`에 "방 · 파트 · 상태 · 지금 하는 일 (상세 보기)"을 모두 담음 |
| 동적 영역 | `#panel`, `#lockMsg`, `#settingsMsg`에 `aria-live="polite"`(+ `role="status"`) |
| 토글 | 움직임 버튼에 `aria-pressed="true/false"` |
| 키보드 | 모든 조작 요소가 `<button>`/`<input>`/`<form>`; 전역 `:focus-visible` 2.5px 아웃라인; `Esc`로 시트를 닫고 직전 트리거로 포커스 복원 |
| 숨김 텍스트 | `.sr-only` 유틸리티로 입력 라벨 제공 |
| 이미지 | `<picture>` + 문장형 `alt`, `width="1200" height="1200"` 고정으로 레이아웃 시프트 방지 |

---

## 4. CSS3

### 4.1 디자인 토큰

`:root`에 색·반경·그림자·폰트를 변수로 모아 두었습니다(크림/우드톤 팔레트 + 파트별 포인트 색).

```css
:root {
  --cream: #FAF4E9;  --cream-deep: #F3E7D4;  --card: #FFFDF8;
  --wood: #6B4B32;   --ink: #33261C;         --line: rgba(107, 75, 50, 0.14);
  --sky: #7FC5DE;    --mint: #A9D6BE;        --peach: #F2B49B;
  --lav: #C3B6E6;    --green: #8FBF9F;       --sand: #E7CFA9;
  --r-lg: 26px; --r-md: 18px; --r-sm: 12px;
  --font: "Pretendard", "Pretendard Variable", -apple-system, BlinkMacSystemFont,
          "Apple SD Gothic Neo", "Malgun Gothic", "Noto Sans KR", system-ui, sans-serif;
}
```

폰트는 **다운로드하지 않습니다.** 기기에 Pretendard가 있으면 그것을, 없으면 OS 기본 한글 폰트를 씁니다.

### 4.2 JS가 넘기는 것은 값뿐

`app.js`는 핫스팟 버튼에 CSS 변수만 주입합니다. 표현(모양·애니메이션)은 전부 CSS가 담당합니다.

```js
b.style.setProperty("--x", part.spot.x + "%");
b.style.setProperty("--y", part.spot.y + "%");
b.style.setProperty("--c", part.character.color);
b.style.setProperty("--delay", (i * 0.65).toFixed(2) + "s");
```

### 4.3 레이아웃

| 화면 | 구현 |
| --- | --- |
| 앱 컨테이너 | `width: min(1140px, 100%)`, 좌우 여백 20px |
| 오피스 맵 탭 | `display: grid; grid-template-columns: minmax(0, 1fr) 336px` (지도 / 상세 패널) |
| 상세 패널(데스크톱) | `position: sticky; top: 18px` |
| 루틴 그리드 | `repeat(auto-fill, minmax(258px, 1fr))` |
| 탭 바 | `inline-flex` + `border-radius: 999px` + `backdrop-filter: blur(6px)` |

### 4.4 최신 CSS 기능

- `color-mix(in srgb, var(--c) 55%, transparent)` — 파트 색에서 핫스팟 후광색을 파생.
- `backdrop-filter: blur()` — 탭 바, 설정 시트 배경.
- `translate:` 독립 속성 — 카드 부유 애니메이션(`@keyframes bob`).
- `clamp()` — 제목·인사말 크기.
- `env(safe-area-inset-bottom)` — 모바일 하단 시트 위치.
- `minmax()`, `auto-fill`, `aspect` 없는 정사각 이미지 + `width:100%`.

이들 중 `color-mix`·`backdrop-filter`를 지원하지 않는 브라우저에서는 **장식 효과만 단순해지고**(후광이 보이지 않거나 블러가 사라짐) 레이아웃과 조작은 그대로입니다.

### 4.5 애니메이션

| 이름 | 쓰임 |
| --- | --- |
| `rise` | 잠금 카드·설정 시트 등장 |
| `bob` | 방 이름 칩의 느린 상하 움직임 (6.4s, 파트별 `--delay`로 시차) |
| `halo` | 핫스팟 후광 확산 (3.6s) |
| `livePulse` | "가동 중" 점, "지금" 점의 박동 |
| `shake` | PIN 오류 시 카드 흔들림 |

### 4.6 모션 차단은 두 겹

1. **OS 설정 존중** — `@media (prefers-reduced-motion: reduce)`에서 칩·후광·점의 애니메이션과 카드 등장 전환을 끕니다.
2. **사용자 토글** — `body.reduce-motion` 클래스가 붙으면 같은 요소의 애니메이션을 끄고 `transition-duration`을 0.01ms로 낮춥니다. 선택값은 `localStorage`에 남고, 저장값이 없을 때만 OS 설정을 따릅니다(`saved === null ? !prefersReduced : saved === "on"`).

### 4.7 반응형 브레이크포인트

| 조건 | 변화 |
| --- | --- |
| `max-width: 940px` | 한 열 레이아웃, 상세 패널이 **하단 고정 시트**로 전환(그랩바·닫기 버튼 노출, 빈 상태 숨김) |
| `max-width: 700px` | 여백 축소, 액션 버튼 한 줄 전체 폭, 탭 전체 폭, 칩 축소(상태 문구 숨김), 핫스팟 34→30px, 루틴 1열 |
| `max-width: 400px` | 범례 숨김 |
| `hover: none` | 터치 기기에서 호버 효과로 인한 깜박임 방지 |

---

## 5. PIN 해싱 — Web Crypto API

### 5.1 저장 레코드

`localStorage["cocoOffice.lock.v1"]`에 아래 JSON만 남깁니다. **평문 PIN은 어디에도 저장하지 않습니다.**

```json
{ "v": 1, "salt": "24자리 hex", "hash": "64자리 hex (SHA-256)", "at": 1732700000000 }
```

### 5.2 계산 순서

1. **salt** — `crypto.getRandomValues(new Uint8Array(12))` → 12바이트 → 2자리 hex × 12 = **24자 hex**.
2. **입력 문자열** — `salt + ":" + pin`.
3. **해시** — `new TextEncoder().encode(...)` → `crypto.subtle.digest("SHA-256", buf)` → 바이트 배열을 hex 문자열로 변환.
4. **비교** — 저장된 `hash`와 계산값을 문자열 동등 비교.
5. **변경 시** — 현재 PIN 검증에 성공하면 **salt를 새로 발급**하고 다시 해시합니다(같은 PIN이라도 저장값이 달라짐).

### 5.3 보조 해시 (fallback)

`crypto.subtle`은 **보안 컨텍스트(HTTPS 또는 localhost)** 에서만 제공됩니다. `file://`로 열거나 `http://`에서 접근하면 다음 보조 해시를 씁니다.

- 문자열을 두 개의 32비트 누산기(FNV 계열 변형)로 섞어 16진수로 이어 붙이고, 접두에 `f`를 붙여 SHA-256 결과와 구분합니다.
- 코드 주석에도 적혀 있듯 **PIN 잠금은 원래 "가벼운 잠금"** 이므로, 이 경로는 편의를 위한 최소 방어입니다. GitHub Pages(HTTPS) 배포에서는 항상 SHA-256 경로를 탑니다.

### 5.4 보안 수준의 명시

- 이 잠금은 **화면 가림**입니다. 소스를 열면 화면 구성과 문구는 모두 보입니다.
- 4~6자리 숫자 공간은 작아, 저장된 해시가 유출되면 오프라인 대입에 오래 버티지 못합니다.
- 따라서 1차 방어선은 암호가 아니라 **"이 페이지에 개인정보를 두지 않는다"** 는 콘텐츠 원칙입니다(`README.md`, 잠금 화면 문구, `data.js` 상단 주석에 동일하게 명시).
- PIN을 잊으면 브라우저 저장소를 지우면 되고, 페이지에는 잃을 개인정보가 없습니다.

---

## 6. localStorage

| 키 | 값 | 쓰는 곳 | 지워지는 때 |
| --- | --- | --- | --- |
| `cocoOffice.lock.v1` | PIN 레코드 JSON | 잠금 등록·검증·변경 | "잠금 끄기" 성공 시 `removeItem` |
| `cocoOffice.motion` | `"on"` / `"off"` | 움직임 토글 | 사용자가 직접 지우기 전까지 |

- 모든 접근은 `store.get/set/del` 래퍼를 거치며 `try/catch`로 감쌉니다. 사파리 프라이빗 모드처럼 저장소가 막힌 환경에서도 앱이 죽지 않습니다.
- 저장에 실패하면(`set`이 `false`) 잠금 화면에 "이 브라우저에서는 PIN을 저장할 수 없어요" 경고를 띄우고, 사용자는 "그냥 열기"로 계속 쓸 수 있습니다.

---

## 7. 이미지와 에셋

| 파일 | 포맷 | 크기 | 해상도 | 용도 |
| --- | --- | --- | --- | --- |
| `assets/office-map.webp` | WebP (VP8) | 약 144KB | 1200×1200 | 지도 배경(1순위) |
| `assets/office-map.jpg` | JPEG (progressive) | 약 236KB | 1200×1200 | WebP 미지원 브라우저 폴백 + OG 이미지 |
| `assets/favicon.svg` | SVG | 약 0.6KB | 벡터 | 파비콘 |

```html
<picture>
  <source srcset="assets/office-map.webp" type="image/webp" />
  <img class="map__img" src="assets/office-map.jpg" width="1200" height="1200" alt="…" />
</picture>
```

- 브라우저는 WebP를 지원하면 144KB 파일을, 아니면 JPG를 받습니다.
- Open Graph 이미지는 크롤러 호환을 위해 **JPG 고정**입니다.
- 헤더 로고와 잠금 화면 마크, 범례 점, 후광은 모두 CSS/인라인 SVG로 그려 이미지 요청이 없습니다.

---

## 8. 배포 — GitHub Pages

| 항목 | 값 |
| --- | --- |
| 저장소 | `kyuperduper/OFFICE` (Public) |
| 기본 브랜치 | `main` |
| Pages 소스 | 브랜치 `main` / 경로 `/` (legacy 빌드) |
| 배포 주소 | https://kyuperduper.github.io/OFFICE/ |
| HTTPS | 강제 사용 |
| 상태 | `built` |

- `.nojekyll` 빈 파일로 Jekyll 처리를 건너뜁니다(밑줄로 시작하는 파일·폴더가 있어도 그대로 배포).
- 모든 참조는 **상대 경로**(`assets/...`, `styles.css`, `data.js`, `app.js`)라서 `https://kyuperduper.github.io/OFFICE/` 같은 하위 경로 배포에서 그대로 동작합니다.
- 탭 상태는 `history.replaceState`로 `#routines` 해시만 바꾸며, 파일로 열 때의 예외는 `try/catch`로 무시합니다.
- 서버가 없으므로 빌드 단계·환경 변수·시크릿이 없습니다. `main`에 푸시하면 Pages가 다시 빌드합니다.
- 로컬 미리보기는 `python3 -m http.server 8000`. `file://`로 열면 `crypto.subtle`이 없어 보조 해시를 쓰고, OG 미리보기는 동작하지 않습니다.

---

## 9. `COCO_OFFICE` 연동 인터페이스

`app.js`가 아는 것은 오직 `window.COCO_OFFICE` 객체입니다. 실시간 DB·API 응답을 같은 모양으로 채우고 `emit()`을 부르면 화면이 다시 그려집니다.

### 9.1 공개 표면

| 멤버 | 설명 |
| --- | --- |
| `meta` | 이름·아이브로·인사말·안내문·타임존·버전·동기화 문구 |
| `statuses` | 상태 키 → `{ label, tone }` 사전 |
| `parts` | 파트 배열(방·역할·현재 상태·대기 목록·좌표) |
| `routines` | 루틴 배열(주기·상태·설명·태그) |
| `on(fn)` | 리스너 등록. **해제 함수를 반환** |
| `emit()` | 등록된 리스너를 순서대로 호출(리스너별 `try/catch`) |

### 9.2 재렌더 동작

`emit()`이 불리면 `app.js`의 구독 콜백이 `renderSpots()`, `renderRoutines()`를 다시 실행하고, 방이 선택돼 있으면 해당 패널도 다시 그립니다.

```js
OFFICE.on(function () {
  renderSpots();
  renderRoutines();
  if (selectedId) { renderPanel(partById(selectedId)); }
});
```

### 9.3 붙이는 예시

```js
// Firebase Realtime/Firestore
onSnapshot(doc(db, "office", "state"), (snap) => {
  Object.assign(window.COCO_OFFICE, snap.data());
  window.COCO_OFFICE.emit();
});

// Supabase
supabase.from("parts").select().then(({ data }) => {
  window.COCO_OFFICE.parts = data.map(toPartShape);
  window.COCO_OFFICE.emit();
});
```

### 9.4 연동할 때 지킬 것

1. **모양 유지** — `parts[i]`는 `id, code, room, part, character{name,color,initial}, status, role, now, nextUp, lastActive, queue[], spot{x,y,side}`, `routines[i]`는 `id, icon, title, schedule, scheduleLabel, status, description, tags[]`를 유지해야 합니다.
2. **`on`·`emit` 키를 덮지 말 것** — 두 메서드가 데이터 객체 자체에 붙어 있습니다. `Object.assign`으로 통째로 덮어쓸 때 `on`/`emit` 키가 섞이면 렌더 훅이 사라집니다. 안전하게는 `meta`/`statuses`/`parts`/`routines`만 개별 대입하세요.
3. **`icon`은 이스케이프 없이 삽입** — 루틴 아이콘만 `innerHTML`에 그대로 들어갑니다(이모지 전제). 외부 입력을 넣을 자리가 아니며, 나머지 문자열은 모두 `esc()`를 거칩니다.
4. **시간 문구는 자동** — "다음 3시간 후" 같은 값은 30초 타이머가 다시 계산합니다. 반면 `now`, `lastActive`, `nextUp`은 데이터가 담고 있는 서술 문자열이므로 갱신 주체가 데이터 쪽입니다.
5. **모르는 상태 키** — `statuses`에 없는 값은 `{ label: 키, tone: "gray" }`로 폴백합니다. 새 상태를 추가하면 `styles.css`의 `tone-*` 클래스도 함께 맞춰야 색이 나옵니다(`tone-peach`는 정의되어 있으나 현재 데이터에서 쓰이지 않습니다).

---

## 10. 의도적으로 두지 않은 것

| 두지 않은 것 | 이유 |
| --- | --- |
| 프레임워크(React·Vue 등) | 화면 2개, 카드 12개 규모. 의존성 없이 5파일로 충분하고, 10년 뒤에도 열린다 |
| 빌드 도구·npm | 파일을 그대로 푸시하면 배포가 끝난다. 의존성 취약점·버전 관리가 없다 |
| CDN | 외부 요청 0 → 오프라인·차단 환경에서도 동일하게 동작 |
| 웹폰트 다운로드 | 첫 로드 지연을 만들지 않는다. OS 폰트로 폴백 |
| 분석·추적 스크립트, 쿠키 | 프라이버시. 저장은 브라우저 로컬 2키뿐 |
| 서버 API | 공개 정적 페이지. 개인정보·인증을 다루지 않는다 |
| 다크 모드 | `color-scheme: light` 고정. 토큰 구조상 확장 여지는 있음 |
| 다국어(i18n) | 한국어 단일. 문자열이 `data.js`와 HTML에 흩어져 있어 도입 시 분리 작업 필요 |

---

## 11. 성능 요약 (v0.1.0 실측)

| 항목 | 값 |
| --- | --- |
| 텍스트 4파일 원본 | 약 72KB |
| 텍스트 4파일 gzip | 약 21KB (`index 3.2` + `css 6.4` + `app 8.1` + `data 3.2`) |
| 이미지 | WebP 144KB (JPG 폴백 236KB) |
| 외부 네트워크 요청 | 0건 (같은 출처 파일만) |
| 런타임 타이머 | 1개 — 30초 간격으로 시계·루틴 문구·통계 갱신 |
| 30초 갱신 비용 | 카드 DOM을 다시 만들지 않고 배지·텍스트 노드만 교체 |
| 전체 재렌더 시점 | `emit()` 수신 시(파트 5 + 범례 5 + 루틴 7) |

---

## 관련 문서

- [설계서](./ARCHITECTURE.md) — 파일 구조, 데이터 파이프라인, 좌표·시트 구조, 시간 계산, 잠금 아키텍처
- [기획서](./PRD.md) — 목적·컨셉, 사용자 여정, 기능·비기능 요구사항, 확장 방향
- [README](../README.md) — 미리보기, 데이터 수정, 배포
