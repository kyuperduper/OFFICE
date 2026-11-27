/*!
 * 코코 비서실 — 데이터 레이어
 * ---------------------------------------------------------------
 * 화면에 그려지는 모든 내용은 이 파일 하나에서 나옵니다.
 *  - 개인정보(전화번호·생년월일·주소 등)는 넣지 않습니다. 이 파일은 공개 저장소에 올라갑니다.
 *  - 화면 코드(app.js)는 이 구조만 알고 있으므로, 나중에 실시간 DB로 바꿀 때는
 *    이 객체를 같은 모양으로 채워 주기만 하면 됩니다.
 *
 *  실시간 연동으로 넘어갈 때 (예시)
 *    Firebase : onSnapshot(doc(db,'office','state'), s => COCO_OFFICE.parts = s.data().parts)
 *    Supabase : supabase.from('parts').select().then(({data}) => ...)
 *    Google   : Calendar/Sheets API 응답을 parts/routines 모양으로 변환
 *  → 어느 쪽이든 window.COCO_OFFICE 를 갱신한 뒤 COCO_OFFICE.emit() 을 부르면 화면이 다시 그려집니다.
 * ---------------------------------------------------------------
 */
window.COCO_OFFICE = (function () {
  "use strict";

  var listeners = [];

  var data = {
    /* 본부 기본 정보 */
    meta: {
      name: "코코 비서실 본부",
      eyebrow: "COCO OFFICE HQ",
      greeting: "대표님, 5개 파트가 대기 중이에요",
      note: "방을 눌러 파트의 역할과 지금 상태를 확인하세요.",
      timezone: "Asia/Seoul",
      timezoneLabel: "KST",
      version: "0.1.0",
      updatedLabel: "방금 전 동기화"
    },

    /* 상태 배지 사전 — 파트와 루틴이 함께 씁니다 */
    statuses: {
      working: { label: "작업 중", tone: "sky" },
      waiting: { label: "대기 중", tone: "sand" },
      idle: { label: "쉬는 중", tone: "lav" },
      pending: { label: "연동 대기", tone: "gray" },
      ok: { label: "정상", tone: "green" },
      soon: { label: "곧 실행", tone: "sky" }
    },

    /* 5개 파트 — 각 방의 주인 */
    parts: [
      {
        id: "hq",
        code: "P1",
        room: "지휘실",
        part: "총괄",
        character: { name: "코코", color: "#7FC5DE", initial: "코" },
        status: "working",
        role: "대표님의 하루를 먼저 그리고, 지시를 파트별 일로 나눠 배분합니다. 결정이 필요한 일은 여기서 멈춰 서 대표님께 올립니다.",
        now: "오늘의 우선순위 3건을 정리하고 있어요",
        nextUp: "아침 브리핑 초안 검토",
        lastActive: "04:44 · 아침 브리핑 발행",
        queue: ["아침 브리핑 초안 검토", "이번 주 회고 안건 모으기"],
        spot: { x: 49, y: 42, side: "above" }
      },
      {
        id: "board",
        code: "P2",
        room: "대회의실",
        part: "회의",
        character: { name: "보리", color: "#E8D2B0", initial: "보" },
        status: "waiting",
        role: "여러 파트의 의견을 한 자리에 모아 결론을 냅니다. 안건이 정해지면 각 파트에 역할을 나눠 회의록으로 남깁니다.",
        now: "다음 안건을 기다리는 중이에요",
        nextUp: "주간 회의 안건 확정",
        lastActive: "어제 20:00 · 주간 회의 마감",
        queue: ["주간 회의 안건 1건"],
        spot: { x: 28, y: 41, side: "below" }
      },
      {
        id: "calendar",
        code: "P3",
        room: "일정·캘린더",
        part: "일정",
        character: { name: "하루", color: "#A9D6BE", initial: "하" },
        status: "pending",
        role: "캘린더를 읽어 오늘·내일 일정과 겹치는 시간을 확인하고, 준비물과 이동 시간까지 미리 챙깁니다.",
        now: "구글 캘린더 연결을 기다리고 있어요",
        nextUp: "연결되면 오늘 일정부터 정리",
        lastActive: "연결 전 · 샘플 일정만 표시",
        queue: ["캘린더 연결", "이동 시간 계산 규칙 정하기"],
        spot: { x: 69, y: 37, side: "right" }
      },
      {
        id: "studio",
        code: "P4",
        room: "작업실",
        part: "실행",
        character: { name: "모모", color: "#F2B49B", initial: "모" },
        status: "working",
        role: "문서·리서치·코드처럼 손이 필요한 일을 실제로 끝냅니다. 결과물과 함께 무엇을 했는지 짧게 남깁니다.",
        now: "비서실 페이지 마무리 작업 중이에요",
        nextUp: "첫 배포 점검",
        lastActive: "01:52 · 오피스 맵 적용",
        queue: ["첫 배포 점검", "잠금 화면 문구 다듬기"],
        spot: { x: 77, y: 47, side: "right" }
      },
      {
        id: "lounge",
        code: "P5",
        room: "라운지",
        part: "휴식·아이디어",
        character: { name: "라라", color: "#C3B6E6", initial: "라" },
        status: "idle",
        role: "대표님의 취향과 최근 관심사를 조용히 모아 둡니다. 딱딱한 보고보다 가벼운 제안이 필요할 때 여기서 꺼내 옵니다.",
        now: "차 한 잔 두고 쉬는 중이에요",
        nextUp: "주말 아이디어 카드 1장",
        lastActive: "어제 22:10 · 아이디어 메모",
        queue: ["주말 아이디어 카드"],
        spot: { x: 50, y: 69, side: "below" }
      }
    ],

    /* 매일 돌아가는 자동 루틴 */
    routines: [
      {
        id: "morning",
        icon: "🌅",
        title: "아침 종합 브리핑",
        schedule: { type: "daily", at: "04:44" },
        scheduleLabel: "매일 04:44",
        status: "ok",
        description: "일정·메일·할 일을 한 장으로 정리해, 대표님이 하루를 시작할 때 바로 읽을 수 있게 둡니다.",
        tags: ["브리핑", "매일"]
      },
      {
        id: "heartbeat",
        icon: "💓",
        title: "하트비트 점검",
        schedule: { type: "every", hours: 6 },
        scheduleLabel: "6시간마다",
        status: "ok",
        description: "5개 파트가 살아 있는지 확인하고, 응답이 없는 파트는 다시 깨워 상태를 맞춥니다.",
        tags: ["점검", "자동복구"]
      },
      {
        id: "calendar-sync",
        icon: "📅",
        title: "캘린더 연결 점검",
        schedule: { type: "manual" },
        scheduleLabel: "연결 대기",
        status: "pending",
        description: "구글 캘린더가 연결되면 오늘·내일 일정과 겹치는 시간을 브리핑에 자동으로 넣습니다.",
        tags: ["구글", "일정"]
      },
      {
        id: "mail-digest",
        icon: "✉️",
        title: "메일 요약",
        schedule: { type: "manual" },
        scheduleLabel: "연결 대기",
        status: "pending",
        description: "받은편지함에서 답장이 필요한 메일만 골라 한 줄씩 정리합니다. 광고·알림은 빼고요.",
        tags: ["구글", "메일"]
      },
      {
        id: "evening",
        icon: "🌙",
        title: "저녁 일정 리마인드",
        schedule: { type: "daily", at: "21:30" },
        scheduleLabel: "매일 21:30",
        status: "ok",
        description: "내일 일정과 준비물을 미리 확인해, 아침에 허둥대지 않도록 밤에 정리해 둡니다.",
        tags: ["일정", "매일"]
      },
      {
        id: "weekly",
        icon: "🧾",
        title: "주간 회고",
        schedule: { type: "weekly", day: 0, at: "20:00" },
        scheduleLabel: "일요일 20:00",
        status: "ok",
        description: "이번 주 파트 활동과 남은 일을 모아 회고 카드로 만듭니다. 다음 주에 뭘 할지 한 줄로 정리합니다.",
        tags: ["회고", "주간"]
      },
      {
        id: "tidy",
        icon: "🗂️",
        title: "기록 정리",
        schedule: { type: "daily", at: "03:30" },
        scheduleLabel: "매일 03:30",
        status: "ok",
        description: "지난 로그를 요약해 저장 공간을 가볍게 유지합니다. 원본은 지우지 않고 요약본만 남깁니다.",
        tags: ["정리", "보관"]
      }
    ]
  };

  /* 데이터가 갱신되면 화면을 다시 그리게 하는 아주 작은 신호 */
  data.on = function (fn) {
    listeners.push(fn);
    return function () {
      listeners = listeners.filter(function (f) { return f !== fn; });
    };
  };

  data.emit = function () {
    listeners.forEach(function (fn) {
      try { fn(data); } catch (e) { /* 한 곳이 실패해도 나머지는 그대로 */ }
    });
  };

  return data;
})();
