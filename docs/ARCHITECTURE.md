# 설계서

**코코 비서실 본부** (`kyuperduper/OFFICE`)의 구조와 동작을 실제 구현 코드 기준으로 정리한 설계 문서입니다.
대상 버전은 `data.js`의 `meta.version` = **0.1.0** 입니다.

---

## 1. 설계 원칙

| 원칙 | 구현 방식 |
| --- | --- |
| **데이터와 화면의 분리** | 모든 콘텐츠는 `data.js` 한 곳. `app.js`는 구조만 알고 값은 모른다 |
| **단방향 흐름** | `data.js` → `app.js` → DOM. 화면에서 데이터를 고치지 않는다 |
| **의존성 0 · 빌드 0** | 정적 5파일. 서버·번들러·CDN 없이 GitHub Pages에 그대로 배포 |
| **개인정보 미탑재** | 공개 저장소 전제. 코드·데이터·문구 어디에도 개인 식별 정보 없음 |
| **점진적 확장** | `COCO_OFFICE.emit()` 한 번으로 정적 데이터에서 실시간 연동으로 넘어갈 수 있게 설계 |
| **조용한 UI** | 움직임은 느리고 적게, 끌 수 있게. 소리·자동 재생·강한 색 없음 |
| **실패에 둔감** | 저장소·암호화·URL 조작이 막혀도 앱이 죽지 않도록 모든 경계에 `try/catch`와 폴백 |

---

## 2. 디렉터리 구조

```
OFFICE/
├── index.html          화면 뼈대 (잠금 / 본부 / 설정 시트)
├── styles.css          디자인 토큰 · 레이아웃 · 반응형 · 애니메이션
├── app.js              렌더링 · 상호작용 · 시간 계산 · PIN 잠금
├── data.js             모든 콘텐츠 (meta · statuses · parts · routines)
├── assets/
│   ├── office-map.webp 1200×1200, 약 144KB (1순위 배경)
│   ├── office-map.jpg  1200×1200, 약 236KB (폴백 + OG 이미지)
│   └── favicon.svg     벡터 파비콘
├── docs/
│   ├── TECH_STACK.md   기술 스택
│   ├── ARCHITECTURE.md 이 문서
│   └── PRD.md          기획서
├── .nojekyll           GitHub Pages Jekyll 처리 생략
├── .gitignore          .DS_Store, Thumbs.db
└── README.md           안내
```

빌드 산출물 디렉터리(`dist/`)가 없습니다. **저장소 루트가 곧 배포본**입니다.

---

## 3. 실행 흐름 (부트 시퀀스)

```
HTML 파싱
  └─ <script src="data.js" defer>   → IIFE 실행 → window.COCO_OFFICE 생성
  └─ <script src="app.js" defer>    → IIFE 실행 → 이벤트 등록 준비
       └─ DOMContentLoaded(또는 즉시) → boot()
```

`boot()`의 순서는 다음과 같습니다.

| 순서 | 호출 | 하는 일 |
| --- | --- | --- |
| 1 | `meta` 반영 | `#hqTitle`, `document.title`, `#hqEyebrow`, `#hqGreeting`(숫자만 `<b>` 강조), `#footVersion`, `#footSync`, `#mapNote` |
| 2 | `renderSpots()` | 지도 위 핫스팟 5개 + 범례 5개 생성 |
| 3 | `renderPanel(null)` | 상세 패널을 빈 상태("방을 골라 주세요")로 |
| 4 | `renderRoutines()` | 루틴 카드 7개를 다음 실행 순으로 생성 후 `updateRoutines()` |
| 5 | `initTabs()` | 탭 클릭 연결, URL 해시로 초기 탭 결정 |
| 6 | `initMotion()` | 움직임 상태 적용, 토글 연결 |
| 7 | `initClock()` | KST 시계 1회 표시 + 30초 인터벌 시작 |
| 8 | `initLockForm()` | 잠금 폼 submit·스킵·입력 필터 연결 |
| 9 | `initSettings()` | ⚙️·🔒·PIN 변경·잠금 끄기 연결 |
| 10 | `initMisc()` | `Esc` 닫기, 940px 미디어 쿼리 변화 감지 |
| 11 | `showLock()` | **항상 잠금 화면부터** 시작 |
| 12 | `OFFICE.on(...)` | 데이터 갱신 시 재렌더 구독 |

### 잠금 화면이 먼저 뜨는 이유

`showLock()`은 저장된 PIN 레코드를 읽어 두 모드 중 하나로 들어갑니다.

| 저장된 레코드 | 모드 | 화면 문구 | 버튼 |
| --- | --- | --- | --- |
| 없음 | `setup` | "처음 오셨네요. 이 브라우저에서 쓸 PIN을 정해 주세요." | `PIN 만들기` + **"PIN은 나중에 정하고 그냥 열기"** |
| 있음 | `unlock` | "4자리 PIN을 입력해 주세요." | `들어가기` |

PIN을 푼 상태는 저장하지 않으므로 **새로고침·재방문마다 다시 묻습니다.** 이것이 이 페이지의 유일한 "세션" 개념입니다.

---

## 4. 데이터 모델

### 4.1 `meta`

| 필드 | 값(초기 데이터) | 쓰임 |
| --- | --- | --- |
| `name` | 코코 비서실 본부 | 헤더 제목, 문서 타이틀 |
| `eyebrow` | COCO OFFICE HQ | 영문 아이브로 |
| `greeting` | 대표님, 5개 파트가 대기 중이에요 | 인사말 (`(\d+개 파트)`만 굵게) |
| `note` | 방을 눌러 파트의 역할과 지금 상태를 확인하세요. | 지도 아래 안내 |
| `timezone` / `timezoneLabel` | Asia/Seoul / KST | 표기용 |
| `version` | 0.1.0 | 푸터 `v0.1.0` |
| `updatedLabel` | 방금 전 동기화 | 푸터 동기화 문구(정적 문자열) |

### 4.2 `statuses`

| 키 | 라벨 | tone | CSS 클래스 |
| --- | --- | --- | --- |
| `working` | 작업 중 | `sky` | `.tone-sky` |
| `waiting` | 대기 중 | `sand` | `.tone-sand` |
| `idle` | 쉬는 중 | `lav` | `.tone-lav` |
| `pending` | 연동 대기 | `gray` | `.tone-gray` |
| `ok` | 정상 | `green` | `.tone-green` |
| `soon` | 곧 실행 | `sky` | `.tone-sky` |

`styles.css`에는 `.tone-peach`도 정의되어 있으나 현재 데이터에서는 쓰지 않습니다. `statuses`에 없는 키는 `{ label: 키, tone: "gray" }`로 폴백합니다.

### 4.3 `parts[]` — 5개 파트

| 코드 | 방 | 파트 | 캐릭터(색) | 초기 상태 | 핫스팟 (x%, y%) | 칩 방향 |
| --- | --- | --- | --- | --- | --- | --- |
| P1 | 지휘실 | 총괄 | 코코 `#7FC5DE` | 작업 중 | 49, 42 | above |
| P2 | 대회의실 | 회의 | 보리 `#E8D2B0` | 대기 중 | 28, 41 | below |
| P3 | 일정·캘린더 | 일정 | 하루 `#A9D6BE` | 연동 대기 | 69, 37 | right |
| P4 | 작업실 | 실행 | 모모 `#F2B49B` | 작업 중 | 79, 49 | right |
| P5 | 라운지 | 휴식·아이디어 | 라라 `#C3B6E6` | 쉬는 중 | 50, 69 | below |

필드 정의:

| 필드 | 타입 | 설명 |
| --- | --- | --- |
| `id` | string | DOM `data-part` 키, 패널 선택 키 |
| `code` | string | `P1`~`P5` 표시용 |
| `room` / `part` | string | 방 이름 / 파트 이름 |
| `character` | `{name, color, initial}` | 칩 점 색, 아바타 배경·글자, 아바타 이니셜 |
| `status` | `statuses` 키 | 배지 라벨·색 |
| `role` | string | 파트의 역할 설명(2~3문장) |
| `now` | string | "지금" 하고 있는 일 |
| `nextUp` | string | 다음 작업 |
| `lastActive` | string | 최근 활동(날짜·시각 포함 서술) |
| `queue` | string[] | 대기 중인 일 목록 |
| `spot` | `{x, y, side}` | 지도 위 좌표(%)와 칩 방향(`above`/`below`/`left`/`right`) |

### 4.4 `routines[]` — 7개 루틴

| id | 아이콘 | 제목 | `schedule` | 표시 라벨 | 초기 `status` |
| --- | --- | --- | --- | --- | --- |
| `morning` | 🌅 | 아침 종합 브리핑 | `{type:"daily", at:"04:44"}` | 매일 04:44 | `ok` |
| `heartbeat` | 💓 | 하트비트 점검 | `{type:"every", hours:6}` | 6시간마다 | `ok` |
| `calendar-sync` | 📅 | 캘린더 연결 점검 | `{type:"manual"}` | 연결 대기 | `pending` |
| `mail-digest` | ✉️ | 메일 요약 | `{type:"manual"}` | 연결 대기 | `pending` |
| `evening` | 🌙 | 저녁 일정 리마인드 | `{type:"daily", at:"21:30"}` | 매일 21:30 | `ok` |
| `weekly` | 🧾 | 주간 회고 | `{type:"weekly", day:0, at:"20:00"}` | 일요일 20:00 | `ok` |
| `tidy` | 🗂️ | 기록 정리 | `{type:"daily", at:"03:30"}` | 매일 03:30 | `ok` |

`schedule` 타입은 세 가지 + 미연결 하나를 지원합니다.

```js
{ type: "daily", at: "04:44" }          // 매일 그 시각
{ type: "every", hours: 6 }             // N시간마다 (자정 기준 격자)
{ type: "weekly", day: 0, at: "20:00" } // 요일 (0=일)
{ type: "manual" }                      // 아직 연결 전 → 다음 실행 없음
```

---

## 5. 데이터–렌더 파이프라인

```
data.js (window.COCO_OFFICE)
        │
        ├─ textContent / innerHTML ──► index.html 의 지정된 노드
        └─ ON(data) ──► renderSpots · renderRoutines · renderPanel(선택)
```

### 5.1 렌더 함수와 읽는 필드

| 함수 | 만드는 것 | 읽는 필드 |
| --- | --- | --- |
| `spotEl(part, i)` | 지도 위 핫스팟 `<button>` | `spot`, `character.color`, `room`, `part`, `status`, `now` |
| `renderSpots()` | `#spots` 5개 + `#legend` 5개 | `parts[]` 전체 |
| `renderPanel(part)` | `#panel` 내용 | `code, part, character.*, room, status, role, now, queue, nextUp, lastActive` |
| `routineCard(r)` | 루틴 `<article>` | `icon, status, schedule, title, description, tags, scheduleLabel` + 계산값 |
| `renderRoutines()` | `#routineGrid` | `routines[]` (다음 실행 오름차순, `manual`은 뒤) |
| `updateRoutines()` | 기존 카드 7개의 배지·문구 | 계산값만 |
| `renderStats()` | `#routineStats` | `routines[].status` + 가장 이른 다음 실행 |
| `tickClock()` | `#clockPill` | 현재 시각 |

### 5.2 갱신 전략

- **전체 재렌더**는 `renderSpots()` / `renderRoutines()` — `innerHTML = ""` 후 카드 재생성. 데이터가 바뀔 때만 호출됩니다.
- **부분 갱신**은 `updateRoutines()` — 카드 DOM은 그대로 두고 `.js-badge`, `.js-next`, `.js-when`, `.js-last`의 `textContent`만 교체하고 `data-status` 속성을 갱신합니다. 30초 타이머는 이 경로만 탑니다(애니메이션 재시작·포커스 손실 없음).
- 두 경로 모두 `esc()`를 거친 문자열만 `innerHTML`에 넣습니다. 예외는 루틴 `icon` 하나로, `data.js`의 이모지 문자열을 그대로 삽입합니다(외부 입력 금지 자리).

### 5.3 `esc()` — 출력 이스케이프

`&`, `<`, `>`, `"`, `'` 다섯 글자를 엔티티로 바꿉니다. 데이터가 `data.js`에서 오든 실시간 DB에서 오든 **모든 문자열이 이 함수를 통과**하도록 렌더 코드가 짜여 있습니다. 인사말만 예외적으로 `esc()` 후 `(\d+개 파트)` 패턴에 `<b>`를 씌웁니다.

### 5.4 이벤트 배선

| 대상 | 이벤트 | 동작 |
| --- | --- | --- |
| 각 `.hotspot` | `click` | `selectPart(id, 버튼)` |
| 각 `.legend__btn` | `click` | `selectPart(id, 해당 핫스팟 또는 자기 자신)` |
| `.panel__close` | `click` | 시트 닫기 + 선택 해제 + 빈 패널 |
| `document` | `keydown` `Escape` | 열린 시트 닫기 + 직전 트리거로 포커스 복원 |
| `matchMedia("(max-width: 940px)")` | `change` | 데스크톱 복귀 시 `is-open` 제거, 모바일 진입 시 선택 유지 |
| `#motionToggle` | `click` | 클래스 반전 + 저장 |
| `#lockForm` | `submit` | 등록(`setup`) 또는 검증(`unlock`) |
| `#lockSkip` | `click` | PIN 없이 `showApp()` |
| `#pinInput`, `#pinConfirm` | `input` | 숫자만, 최대 6자 |
| `#openSettings` | `click` | 설정 시트 열기 |
| `#lockNow` | `click` | PIN 있으면 `showLock()`, 없으면 설정 시트 열고 안내 |
| `#changeForm` | `submit` | PIN 변경(또는 최초 생성) |
| `#offForm` | `submit` | 현재 PIN 검증 후 잠금 끄기 |
| `.tab` | `click` | `showView(view)` |
| `window` | 30초 `setInterval` | `tickClock()` + `updateRoutines()` |

---

## 6. 오피스 맵 — 핫스팟 좌표 오버레이

### 6.1 구조

```html
<div class="map-frame">           position: relative
  <picture> … office-map … </picture>
  <div class="spots" id="spots"></div>   position: absolute; inset: 0
</div>
```

```css
.hotspot {
  position: absolute;
  left: var(--x);  top: var(--y);
  transform: translate(-50%, -50%);
  width: 34px; height: 34px;
}
```

- 좌표는 **원본 이미지 기준 백분율**입니다. 이미지가 `width: 100%`로 줄어도 핫스팟은 같은 지점에 남습니다. 뷰포트·해상도·기기 픽셀비와 무관합니다.
- `translate(-50%, -50%)`로 버튼의 **중심**이 좌표에 오게 합니다.
- 클릭 영역은 34px(700px 이하 30px). 지도 위 작은 표적이므로 손가락 기준 최소한을 확보한 값입니다.

### 6.2 시각 표현

| 요소 | 역할 |
| --- | --- |
| `.hs__halo` | 파트 색의 방사형 후광. `3.6s` 주기, 파트별 `--delay`(`i * 0.65s`)로 물결이 순차적으로 퍼짐 |
| `.hs__ring::before` | 흰 테두리 원(26px) — 어떤 배경 위에서도 보이도록 |
| `.hs__ring::after` | 파트 색 점(11px) |
| `.chip` | 방 이름 + 상태 문구를 담은 알약 라벨. `bob` 애니메이션으로 천천히 떠 있음 |
| `.hotspot.is-active` | 선택된 방: 테두리 강조(우드색 링), 칩 테두리 강조 |

칩 위치는 `data-side` 속성으로 정해집니다.

| `side` | CSS |
| --- | --- |
| `above` | `bottom: calc(100% + 5px)`, 가로 가운데 |
| `below` | `top: calc(100% + 5px)`, 가로 가운데 |
| `right` | `left: calc(100% + 6px)`, 세로 가운데 |
| `left` | `right: calc(100% + 6px)`, 세로 가운데 |

700px 이하에서는 칩의 상태 문구(`.chip__state`)를 숨겨 지도 위 밀도를 낮춥니다.

### 6.3 범례

지도 아래 `.legend`는 파트별 색 점 + 방 이름 버튼입니다. 핫스팟이 작고 겹쳐 보이는 상황에서 **키보드·정확한 클릭용 대체 경로** 역할을 합니다. 400px 이하에서는 숨고 핫스팟만 남습니다.

---

## 7. 파트 상세 패널 / 모바일 시트

### 7.1 하나의 DOM, 두 가지 표현

패널은 `aside#panel` **하나**이고, 같은 마크업이 화면 폭에 따라 두 모습을 갖습니다.

| | 데스크톱 (941px 이상) | 모바일 (940px 이하) |
| --- | --- | --- |
| 위치 | 지도 오른쪽 336px 열, `position: sticky; top: 18px` | `position: fixed`, 좌우 10px, 하단 `10px + safe-area` |
| 표시 | 항상 표시(빈 상태 포함) | 기본은 화면 아래로 `translateY(100% + 24px)`, `.is-open`일 때 올라옴 |
| 높이 | 내용만큼 | `max-height: 66vh`, 내부 스크롤 |
| 닫기 | ✕ 없음(빈 상태로 되돌아감) | ✕ 버튼 + 그랩바, `Esc` |
| 빈 상태 | "방을 골라 주세요" 카드 | `display: none` (빈 시트가 떠 있지 않도록) |

### 7.2 패널 내용 순서

1. `P1 · 총괄` — 코드와 파트명
2. 아바타(이니셜, 파트 색) + 방 이름 + "캐릭터 · 파트 파트" + 상태 배지
3. 역할 설명
4. **지금** — 점멸 점 + 현재 하는 일
5. **대기 중인 일** — `queue[]` 목록(없으면 "대기 중인 일은 없어요")
6. **다음** — 다음 작업 / 최근 활동 / 담당
7. 안내문 — "실시간 연동을 붙이면 이 방에서 바로 일을 맡기고 결과를 받을 수 있어요."

### 7.3 상태 변수

| 변수 | 의미 |
| --- | --- |
| `selectedId` | 현재 선택된 파트 id (없으면 `null`) |
| `lastTrigger` | 시트를 연 버튼. `Esc` 닫을 때 포커스를 되돌릴 대상 |
| `lockMode` | `"setup"` / `"unlock"` |
| `lockFailures` | 연속 실패 횟수(메모리 변수) |
| `lockCooldownUntil` | 대기 종료 시각(epoch ms) |

`selectPart()`는 핫스팟과 범례 버튼의 `is-active`를 함께 맞추고, 모바일이면 시트를 열고 `scrollTop = 0`으로 올립니다.

### 7.4 뷰 전환

`showView(name)`는 `"routines"`만 특별 취급하고 나머지는 오피스 맵으로 봅니다.

- 탭의 `aria-selected`/`is-active` 갱신, `#view-office`/`#view-routines`의 `hidden` 토글
- 오피스로 돌아올 때 데스크톱에서는 시트를 닫고, 루틴으로 갈 때는 항상 시트를 닫음
- `history.replaceState`로 `#routines` 해시를 남겨 새로고침·링크 공유 시 같은 탭으로 진입
- 초기 탭은 `location.hash`로 결정

---

## 8. 시간 계산 — KST 고정

### 8.1 왜 시프트 계산인가

브라우저의 로컬 타임존은 사용자마다 다릅니다. 이 화면의 시간은 **"비서실 시간(KST)"** 이어야 하므로, `Date` 로컬 게터를 쓰지 않고 다음 방식을 씁니다.

```js
var KST_OFFSET = 9 * 60 * 60 * 1000;          // Asia/Seoul, DST 없음
function kstNowMs() { return Date.now() + KST_OFFSET; }
```

- `Date.now()`에 9시간을 더한 값을 **"KST 벽시계를 UTC로 읽는 값"** 으로 취급합니다.
- 이후 모든 연산은 `getUTCHours()`, `getUTCDay()`, `Date.UTC(...)` 같은 UTC 게터만 사용합니다.
- 결과: 사용자의 기기 시간대·서머타임·로캘 설정과 무관하게 항상 같은 값. KST는 서머타임이 없어 오프셋 고정이 안전합니다.

### 8.2 `dayStart(ms)`

시프트된 ms에서 **그날 00:00(KST)** 을 epoch로 반환합니다(`Date.UTC(y, m, d)`). 하루 경계가 곧 KST 자정입니다.

### 8.3 `nextOccurrence(schedule, base)`

| 타입 | 계산 |
| --- | --- |
| `daily` | `cand = dayStart + h*H + m*M`, `cand <= base`이면 `+24h` 반복 |
| `every` | `n = floor((base - dayStart) / step) + 1`, `cand = dayStart + n*step` |
| `weekly` | `add = ((day - curDay + 7) % 7)`, `cand = dayStart + add일 + 시각`, `cand <= base`이면 `+7일` |
| `manual` | `null` (다음 실행 없음) |

`lastOccurrence()`는 같은 구조로 **직전** 실행 시각을 구합니다(지나갔으면 하루/한 주 뒤로 되돌림).

**경계 규칙**: `cand <= base`이면 이미 지난 것으로 보고 다음 주기로 넘깁니다. 즉 정각과 정확히 같은 순간에는 "다음"이 아니라 "지난" 쪽입니다.

**`every`의 제약**: 격자가 **KST 자정에 리셋**됩니다. `hours`가 24의 약수(1·2·3·4·6·8·12·24)일 때만 하루 안에서 균등합니다. 예를 들어 5시간이면 00·05·10·15·20시 다음 00시가 되어 밤 사이 간격이 4시간으로 줄어듭니다. 현재 데이터는 6시간(24의 약수)만 사용합니다.

### 8.4 표시 변환

| 함수 | 출력 |
| --- | --- |
| `clockText(ms)` | `04:44`, `21:30` (KST, 24시간제) |
| `dayWord(ms, now)` | `오늘` / `어제` / `내일` / `지난 수요일` / `일요일` |
| `untilText(ms, now)` | `곧` / `잠시 후` / `37분 후` / `3시간 12분 후` / `2일 4시간 후` |

### 8.5 배지와 정렬 규칙

`routineView(r)`가 카드마다 계산합니다.

| 조건 | 배지 | 카드 `data-status` |
| --- | --- | --- |
| `r.status === "pending"` | 연동 대기 (회색) | `pending` |
| 다음 실행까지 **30분 이내** | 곧 실행 (하늘색) | `soon` |
| 그 외 | 정상 (초록) | `ok` |

- `manual` 루틴의 다음 실행 문구는 **"연결되면 자동 실행"**, 최근 실행은 `—` 입니다.
- 카드 순서는 다음 실행이 **빠른 순**, `manual`은 맨 뒤. 정렬은 `renderRoutines()`에서 한 번만 하고, 30초 갱신은 순서를 바꾸지 않습니다(카드가 갑자기 움직이지 않도록).
- 통계(`#routineStats`)는 원본 `status` 기준으로 `N 정상`, `M 연결 대기`, `다음 실행 …`을 보여 줍니다. 현재 데이터 기준 **5 정상 / 2 연결 대기** 입니다.

### 8.6 갱신 주기

`setInterval(30 * 1000)` 하나가 시계와 루틴 문구·통계를 함께 갱신합니다. 1분 미만 단위 표시("37분 후")를 유지하면서 타이머는 하나만 쓰는 절충입니다.

---

## 9. PIN 잠금 보안 아키텍처

### 9.1 위협 모델

| 지키려는 것 | 지키지 않는 것 |
| --- | --- |
| 같은 기기를 잠깐 쓰는 사람이 화면 내용을 훑어보는 것 | 소스를 읽고 잠금을 우회하는 것 |
| PIN이 평문으로 남는 것 | 강한 사용자 인증, 다중 사용자 권한 |
| 실수로 연속 입력하는 것 | 서버 측 데이터 보호(서버가 없음) |

정적 페이지이므로 **"소스를 보면 구조는 알 수 있다"** 를 전제로 설계했고, 그래서 콘텐츠 자체에 개인정보를 두지 않습니다.

### 9.2 저장 형식

`cocoOffice.lock.v1`

```json
{ "v": 1, "salt": "<24 hex>", "hash": "<64 hex>", "at": 1732700000000 }
```

`readLock()`은 파싱 실패나 `hash` 누락 시 `null`을 돌려주고, 그 경우 "PIN 없음"으로 취급합니다(깨진 값이 잠금 화면을 영구히 막지 않음).

### 9.3 등록(최초 설정)

1. 입력값 검증: `/^\d{4,6}$/` (숫자 4~6자리)
2. 확인 입력과 일치 여부
3. `randSalt()` → 12바이트 → 24자 hex
4. `hashPin(pin, salt)` → SHA-256(`salt:pin`)
5. `store.set(...)` 성공 시 `showApp()`, 실패 시 경고 문구

### 9.4 검증(해제)

1. 저장된 `cfg.salt`로 `hashPin(입력, salt)` 재계산
2. `hash === cfg.hash` 이면 실패 카운터 초기화 후 `showApp()`
3. 아니면 `lockFailures += 1`

| 실패 횟수 | 동작 |
| --- | --- |
| 1~4 | "PIN이 맞지 않아요. (n/5)" + 카드 흔들림 + 입력 초기화 |
| 5 | **20초 대기** — `lockCooldownUntil = now + 20s`, "다섯 번 틀렸어요. 20초 뒤에 다시 시도할 수 있어요." (21초 뒤 경고 숨김) |
| 대기 중 제출 | 남은 초를 안내하고 즉시 반환(해시 계산도 하지 않음) |

### 9.5 변경 / 끄기 / 재잠금

| 동작 | 절차 |
| --- | --- |
| PIN 변경 | 새 PIN 형식·확인 검증 → (기존 PIN이 있으면) 현재 PIN 검증 → **새 salt 발급** → 새 해시 저장 |
| 잠금 끄기 | 현재 PIN 검증 → `localStorage`에서 키 삭제 → "이제 페이지가 바로 열립니다" 안내 |
| 즉시 재잠금(🔒) | PIN이 있으면 `showLock()`; 없으면 설정 시트를 열고 "먼저 PIN을 정해 주세요." |
| PIN 잊음 | 브라우저 저장소 삭제가 공식 경로(README에 명시). 잃을 개인정보가 없음 |

### 9.6 방어 계층 요약

| # | 계층 | 구현 |
| --- | --- | --- |
| 1 | 콘텐츠 설계 | 개인정보를 페이지·데이터에 넣지 않음 |
| 2 | 저장 | 평문 PIN 없음, salt + SHA-256 |
| 3 | 시도 제한 | 5회 실패 → 20초 쿨다운 |
| 4 | 재사용 방지 | PIN 변경 시 salt 재발급 |
| 5 | 출력 | `esc()`로 렌더 문자열 이스케이프 |
| 6 | 입력 | 숫자만·최대 6자, `type="password"` |

### 9.7 한계 (의도적으로 남긴 것)

- **클라이언트 검증**입니다. 개발자 도구로 잠금 화면을 숨기면 내용이 보입니다. 화면 가림이지 암호화가 아닙니다.
- 해시는 **단일 SHA-256**(반복 해시 아님)이고 PIN 공간이 10⁴~10⁶이라, 저장값이 유출되면 대입에 오래 버티지 못합니다.
- 실패 카운터는 **메모리 변수**입니다. 새로고침하면 0으로 돌아갑니다(`localStorage`에 남기지 않음).
- **자동 잠금(무입력 시간 초과)은 없습니다.** 재잠금은 🔒 버튼 또는 새로고침 시점입니다.
- `file://`·`http://`에서는 `crypto.subtle`이 없어 보조 해시로 약해집니다. HTTPS 배포(GitHub Pages)에서는 해당 없음.
- `data.js`의 내용(파트 이름·문구)은 소스에 그대로 보입니다. 민감도가 낮은 콘텐츠만 담는 전제입니다.

---

## 10. 외부 데이터 연동 확장 포인트

### 10.1 실시간 상태 연동

`data.js`의 객체 모양을 유지한 채 값을 갱신하고 `emit()`을 호출하는 것이 유일한 계약입니다.

```js
window.COCO_OFFICE.parts = nextParts;      // 또는 meta / routines 개별 대입
window.COCO_OFFICE.emit();                 // → renderSpots + renderRoutines + 선택 패널
```

- 구독은 `OFFICE.on(fn)`이 반환하는 해제 함수로 정리할 수 있습니다(현재 앱은 해제하지 않음 — 페이지 수명과 같음).
- `emit()`은 리스너별 `try/catch`라서 한 리스너의 예외가 다른 렌더를 막지 않습니다.
- 주의: `on`/`emit`이 데이터 객체에 함께 붙어 있으므로 `Object.assign(window.COCO_OFFICE, payload)` 시 `on`/`emit` 키를 포함하지 마세요.

### 10.2 새 파트 / 새 루틴 추가

| 추가 대상 | 필요한 작업 |
| --- | --- |
| 파트 | `parts[]`에 항목 추가 + `spot` 좌표를 지도 이미지에서 실측(%) + 필요하면 `statuses` 키 추가 |
| 루틴 | `routines[]`에 항목 추가. `scheduleLabel`은 사람이 읽는 문구이므로 `schedule`과 함께 갱신 |
| 상태 라벨 | `statuses`에 키 추가 + `styles.css`의 `.tone-*` 중 하나를 `tone`으로 지정(없으면 회색 폴백) |

파트 수를 늘리면 `renderSpots()`가 범례까지 자동으로 늘려 그립니다. 코드 수정은 필요 없습니다.

### 10.3 새 스케줄 타입 (예: 매월 1일)

`nextOccurrence()`와 `lastOccurrence()`에 분기를 추가하고, `schedule` 객체·`scheduleLabel`·README 예시를 함께 갱신해야 합니다. 시간 계산이 두 함수에만 모여 있어 확장 지점이 좁습니다.

### 10.4 `manual` → 실제 연동

`calendar-sync`, `mail-digest` 두 루틴은 `schedule.type = "manual"`, `status = "pending"`입니다. 연동이 붙으면

1. `schedule`을 `daily`/`every`/`weekly` 중 하나로 교체
2. `scheduleLabel`과 `status`를 `ok`로
3. `description`에서 "연결되면" 조건 문구를 실제 동작 설명으로

으로 바꾸면 카드가 즉시 "정상" 계열로 바뀌고 다음 실행 시간이 계산되기 시작합니다.

### 10.5 새 탭/뷰

`showView(name)`는 `"routines"` 외의 값을 모두 오피스 맵으로 취급합니다. 탭을 추가하려면 `showView`의 분기, `index.html`의 탭·섹션, 해시 처리(`history.replaceState`), 초기 탭 판별을 함께 고쳐야 합니다. **현재 구조에서 가장 손이 많이 가는 확장**입니다.

### 10.6 개인 데이터를 다루게 될 때

이 저장소/페이지는 공개입니다. 실제 캘린더·메일 내용, 이름·연락처 같은 값이 필요해지면

- 공개 페이지에는 **집계·상태 요약만** 두고 원문은 비공개 저장소나 서버 측에 둡니다.
- 인증이 필요해지면 정적 잠금(PIN)이 아니라 **서버 측 세션/OAuth**로 옮깁니다. 현재 PIN은 그 역할을 할 수 없습니다.

---

## 11. 설계 결정 기록

| 결정 | 대안 | 채택 이유 |
| --- | --- | --- |
| `data.js` 단일 소스 | HTML에 직접 마크업 | 콘텐츠 수정 지점이 한 곳. 실시간 연동 시 같은 모양만 채우면 됨 |
| 단일 `#panel` DOM | 방마다 패널 마크업 | 중복 제거, 모바일 시트 전환이 CSS만으로 가능 |
| 좌표를 %로 | 픽셀 좌표 | 이미지 축소·확대·다른 뷰포트에서 자동 정렬 |
| KST 시프트 + UTC 게터 | `toLocaleString("ko-KR", {timeZone})` | 의존성 없이 결정적, 파싱 비용 없음, DST 없는 KST에 안전 |
| 30초 부분 갱신 | 1초 전체 재렌더 | 애니메이션 재시작·포커스 손실 없음, 배터리·CPU 부담 적음 |
| salt + SHA-256 | 평문 저장 | 평문 회피. 강한 인증이 아니라 "가벼운 잠금" 수준을 명시 |
| WebP + JPG | 단일 JPG | 최신 브라우저 144KB, 구형은 236KB로 자연 폴백 |
| `.nojekyll` | 기본 Jekyll 빌드 | 밑줄 파일 안전, 빌드 시간 절약, 처리 규칙에 의존하지 않음 |
| 해시 라우팅(`#routines`) | 별도 페이지 | 파일 1개 유지, 새로고침·공유 시 탭 유지 |

---

## 관련 문서

- [기술 스택](./TECH_STACK.md) — 무의존성 구조, Web Crypto, localStorage, 이미지, 배포
- [기획서](./PRD.md) — 목적·컨셉, 사용자 여정, 요구사항, 확장 방향
- [README](../README.md) — 미리보기, 데이터 수정, 배포
