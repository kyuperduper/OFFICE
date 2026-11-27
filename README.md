# 코코 비서실 본부 🏢

5개 파트가 일하는 모습을 한 장의 오피스 맵으로 보여 주는 정적 웹 대시보드입니다.
순수 HTML/CSS/JS라서 GitHub Pages, Netlify, 그냥 열어 보기 어디서든 바로 동작합니다.

## 화면

- **오피스 맵** — 지휘실 · 대회의실 · 일정·캘린더 · 작업실 · 라운지 다섯 방을 누르면
  파트의 역할, 지금 하는 일, 대기 중인 일, 다음 작업이 열립니다.
- **작업실 · 자동 루틴** — 매일 도는 루틴과 다음 실행까지 남은 시간을 보여 줍니다.
  시간은 모두 KST(Asia/Seoul) 기준으로 계산합니다.
- **움직임 ON/OFF** — 캐릭터 배지의 움직임을 끕니다. `prefers-reduced-motion`도 따릅니다.

## 문서

더 자세한 내용은 `docs/`에 정리해 두었습니다.

- [기술 스택](docs/TECH_STACK.md) — 무의존성 Vanilla HTML5/CSS3/JS, Web Crypto PIN 해싱, localStorage,
  이미지 포맷, GitHub Pages 배포, `COCO_OFFICE.emit()` 연동 인터페이스
- [설계서](docs/ARCHITECTURE.md) — 파일 구조, 데이터 → 화면 파이프라인, 지도 좌표 오버레이와 패널/시트,
  KST 시간 계산, PIN 잠금 보안 아키텍처, 외부 데이터 확장 포인트
- [기획서](docs/PRD.md) — 목적과 컨셉, 핵심 사용자 여정, 기능·비기능 요구사항, 개인정보 원칙, 확장 방향

## 구조

```
index.html      화면 뼈대
styles.css      따뜻한 우드톤 스타일
app.js          그리기 · 시간 계산 · 잠금
data.js         ← 모든 내용(파트·루틴·상태)은 여기 한 곳에
assets/         office-map.webp / .jpg · favicon.svg
docs/           기술 스택 · 설계서 · 기획서
```

### 내용 바꾸기

`data.js`의 `parts` / `routines` 배열만 고치면 됩니다.

```js
{
  id: "hq", code: "P1", room: "지휘실", part: "총괄",
  character: { name: "코코", color: "#7FC5DE", initial: "코" },
  status: "working",            // working | waiting | idle | pending
  role: "…", now: "…", nextUp: "…", lastActive: "…",
  queue: ["…"],
  spot: { x: 48, y: 43, side: "above" }   // 지도 위 좌표(%), 라벨 방향
}
```

루틴의 `schedule`은 세 가지 형태를 지원합니다.

```js
{ type: "daily", at: "04:44" }        // 매일
{ type: "every", hours: 6 }           // N시간마다 (자정 기준)
{ type: "weekly", day: 0, at: "20:00" } // 요일 (0=일)
{ type: "manual" }                    // 아직 연결 전
```

### 실시간 연동 붙이기

`app.js`는 `window.COCO_OFFICE` 객체만 읽습니다. Firebase·Supabase·Google API 응답을
`parts` / `routines` 모양으로 바꿔 넣고 `COCO_OFFICE.emit()`을 부르면 화면이 다시 그려집니다.

```js
onSnapshot(doc(db, "office", "state"), (snap) => {
  Object.assign(window.COCO_OFFICE, snap.data());
  window.COCO_OFFICE.emit();
});
```

## 잠금 (PIN)

- 처음 접속하면 이 브라우저에서 쓸 **4~6자리 PIN**을 정합니다(원하면 "그냥 열기"도 가능).
- PIN은 평문으로 저장하지 않고, 무작위 salt + SHA-256 해시만 `localStorage`에 남깁니다.
- ⚙️ 에서 PIN 변경 / 잠금 끄기가 됩니다. 🔒 로 바로 다시 잠글 수 있습니다.
- **가벼운 화면 잠금**입니다. 정적 페이지 특성상 소스를 보면 화면 구성은 알 수 있으니,
  이 저장소에는 개인정보(전화번호·생년월일·주소 등)를 넣지 않는 것을 전제로 합니다.
  PIN을 잊으면 브라우저 저장소를 지우면 되고, 페이지에는 잃을 개인정보가 없습니다.

## 미리보기

```bash
python3 -m http.server 8000
# http://localhost:8000
```

## 배포

GitHub Pages 기준: 저장소 Settings → Pages → Branch `main` / root.
`.nojekyll`이 있어 Jekyll 처리를 건너뜁니다.
