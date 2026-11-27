/*!
 * 코코 비서실 본부 — app.js
 * 화면 그리기 · 방 선택 · 자동 루틴 시간 계산 · 움직임 토글 · PIN 잠금
 * 데이터는 data.js 하나에서만 옵니다.
 */
(function () {
  "use strict";

  var OFFICE = window.COCO_OFFICE;
  if (!OFFICE) { return; }

  var $ = function (sel, root) { return (root || document).querySelector(sel); };
  var $$ = function (sel, root) { return Array.prototype.slice.call((root || document).querySelectorAll(sel)); };

  var KST_OFFSET = 9 * 60 * 60 * 1000;      // Asia/Seoul, DST 없음
  var MINUTE = 60 * 1000;
  var HOUR = 60 * MINUTE;
  var DAY = 24 * HOUR;
  var WEEKDAY = ["일", "월", "화", "수", "목", "금", "토"];

  /* 로컬 저장소 — 사파리 프라이빗 모드 등에서 막혀도 앱이 죽지 않게 */
  var store = {
    get: function (k) { try { return window.localStorage.getItem(k); } catch (e) { return null; } },
    set: function (k, v) { try { window.localStorage.setItem(k, v); return true; } catch (e) { return false; } },
    del: function (k) { try { window.localStorage.removeItem(k); return true; } catch (e) { return false; } }
  };

  function esc(s) {
    return String(s == null ? "" : s)
      .replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;")
      .replace(/"/g, "&quot;").replace(/'/g, "&#39;");
  }

  var statusOf = function (key) {
    return OFFICE.statuses[key] || { label: key, tone: "gray" };
  };

  /* =======================================================
     시간 계산 (모두 KST 벽시계 기준)
     ======================================================= */
  function kstNowMs() { return Date.now() + KST_OFFSET; }

  function parseAt(at) {
    var p = String(at || "00:00").split(":");
    return { h: parseInt(p[0], 10) || 0, m: parseInt(p[1], 10) || 0 };
  }

  /* shifted(ms) → 그 날의 0시(shifted) */
  function dayStart(ms) {
    var d = new Date(ms);
    return Date.UTC(d.getUTCFullYear(), d.getUTCMonth(), d.getUTCDate());
  }

  function nextOccurrence(schedule, fromMs) {
    if (!schedule || schedule.type === "manual") { return null; }
    var base = fromMs == null ? kstNowMs() : fromMs;
    var d = new Date(base);
    var ds = dayStart(base);

    if (schedule.type === "daily") {
      var t = parseAt(schedule.at);
      var cand = ds + t.h * HOUR + t.m * MINUTE;
      while (cand <= base) { cand += DAY; }
      return cand;
    }
    if (schedule.type === "every") {
      var step = Math.max(1, schedule.hours || 1) * HOUR;
      return ds + (Math.floor((base - ds) / step) + 1) * step;
    }
    if (schedule.type === "weekly") {
      var tw = parseAt(schedule.at);
      var cur = d.getUTCDay();
      var add = ((schedule.day || 0) - cur + 7) % 7;
      var cw = ds + add * DAY + tw.h * HOUR + tw.m * MINUTE;
      while (cw <= base) { cw += 7 * DAY; }
      return cw;
    }
    return null;
  }

  function lastOccurrence(schedule, fromMs) {
    if (!schedule || schedule.type === "manual") { return null; }
    var base = fromMs == null ? kstNowMs() : fromMs;
    var ds = dayStart(base);

    if (schedule.type === "daily") {
      var t = parseAt(schedule.at);
      var cand = ds + t.h * HOUR + t.m * MINUTE;
      if (cand > base) { cand -= DAY; }
      return cand;
    }
    if (schedule.type === "every") {
      var step = Math.max(1, schedule.hours || 1) * HOUR;
      return ds + Math.floor((base - ds) / step) * step;
    }
    if (schedule.type === "weekly") {
      var tw = parseAt(schedule.at);
      var d = new Date(base);
      var add = ((d.getUTCDay() - (schedule.day || 0)) + 7) % 7;
      var cw = ds - add * DAY + tw.h * HOUR + tw.m * MINUTE;
      if (cw > base) { cw -= 7 * DAY; }
      return cw;
    }
    return null;
  }

  function pad2(n) { return (n < 10 ? "0" : "") + n; }

  function clockText(msKst) {
    var d = new Date(msKst);
    return pad2(d.getUTCHours()) + ":" + pad2(d.getUTCMinutes());
  }

  function dayWord(msKst, nowKst) {
    var diff = Math.floor(msKst / DAY) - Math.floor(nowKst / DAY);
    var wd = WEEKDAY[new Date(msKst).getUTCDay()] + "요일";
    if (diff === 0) { return "오늘"; }
    if (diff === -1) { return "어제"; }
    if (diff <= -2) { return "지난 " + wd; }
    if (diff === 1) { return "내일"; }
    return wd;
  }

  function untilText(msKst, nowKst) {
    var diff = msKst - nowKst;
    if (diff <= 0) { return "곧"; }
    if (diff < MINUTE) { return "잠시 후"; }
    if (diff < HOUR) { return Math.round(diff / MINUTE) + "분 후"; }
    if (diff < DAY) {
      var h = Math.floor(diff / HOUR);
      var m = Math.round((diff - h * HOUR) / MINUTE);
      if (m >= 60) { h += 1; m = 0; }
      return m === 0 ? h + "시간 후" : h + "시간 " + m + "분 후";
    }
    var days = Math.floor(diff / DAY);
    var hh = Math.round((diff - days * DAY) / HOUR);
    if (hh >= 24) { days += 1; hh -= 24; }
    return hh === 0 ? days + "일 후" : days + "일 " + hh + "시간 후";
  }

  /* =======================================================
     움직임 토글
     ======================================================= */
  var MOTION_KEY = "cocoOffice.motion";

  function applyMotion(on) {
    document.body.classList.toggle("reduce-motion", !on);
    var btn = $("#motionToggle");
    if (btn) {
      btn.setAttribute("aria-pressed", on ? "true" : "false");
      $("#motionState").textContent = on ? "ON" : "OFF";
    }
  }

  function initMotion() {
    var saved = store.get(MOTION_KEY);
    var prefersReduced = window.matchMedia && window.matchMedia("(prefers-reduced-motion: reduce)").matches;
    var on = saved === null ? !prefersReduced : saved === "on";
    applyMotion(on);

    $("#motionToggle").addEventListener("click", function () {
      var nowOn = document.body.classList.contains("reduce-motion");
      applyMotion(nowOn);
      store.set(MOTION_KEY, nowOn ? "on" : "off");
    });
  }

  /* =======================================================
     오피스 맵
     ======================================================= */
  var selectedId = null;
  var lastTrigger = null;

  function spotEl(part, i) {
    var b = document.createElement("button");
    b.type = "button";
    b.className = "hotspot";
    b.dataset.part = part.id;
    b.dataset.side = part.spot.side || "above";
    b.style.setProperty("--x", part.spot.x + "%");
    b.style.setProperty("--y", part.spot.y + "%");
    b.style.setProperty("--c", part.character.color);
    b.style.setProperty("--delay", (i * 0.65).toFixed(2) + "s");
    b.setAttribute("aria-label",
      part.room + " · " + part.part + " · " + statusOf(part.status).label + " · " +
      part.now + " (상세 보기)");
    b.innerHTML =
      '<span class="hs__halo" aria-hidden="true"></span>' +
      '<span class="hs__ring" aria-hidden="true"></span>' +
      '<span class="chip" aria-hidden="true">' +
        '<span class="chip__dot"></span>' + esc(part.room) +
        '<span class="chip__state">' + esc(statusOf(part.status).label) + '</span>' +
      '</span>';
    b.addEventListener("click", function () { selectPart(part.id, b); });
    return b;
  }

  function renderSpots() {
    var spots = $("#spots");
    spots.innerHTML = "";
    OFFICE.parts.forEach(function (part, i) { spots.appendChild(spotEl(part, i)); });

    var legend = $("#legend");
    legend.innerHTML = "";
    OFFICE.parts.forEach(function (part) {
      var b = document.createElement("button");
      b.type = "button";
      b.className = "legend__btn";
      b.dataset.part = part.id;
      b.style.setProperty("--c", part.character.color);
      b.innerHTML = "<i></i>" + esc(part.room);
      b.addEventListener("click", function () {
        var spot = $('.hotspot[data-part="' + part.id + '"]');
        selectPart(part.id, spot || b);
      });
      legend.appendChild(b);
    });
  }

  function partById(id) {
    return OFFICE.parts.filter(function (p) { return p.id === id; })[0] || null;
  }

  function isSheetMode() {
    return window.matchMedia("(max-width: 940px)").matches;
  }

  function renderPanel(part) {
    var panel = $("#panel");

    if (!part) {
      panel.className = "panel panel--empty";
      panel.innerHTML =
        '<div class="avatar-big" aria-hidden="true">🗺️</div>' +
        '<h2>방을 골라 주세요</h2>' +
        '<p>지도 위의 방 이름을 누르면<br>그 파트가 무슨 일을 하고 있는지 보여요.</p>';
      return;
    }

    var st = statusOf(part.status);
    var queue = (part.queue || []).map(function (q) { return "<li>" + esc(q) + "</li>"; }).join("");
    if (!queue) { queue = '<li>대기 중인 일은 없어요</li>'; }

    panel.className = "panel" + (isSheetMode() ? " is-open" : "");
    panel.innerHTML =
      '<span class="panel__grabber" aria-hidden="true"></span>' +
      '<button class="panel__close" type="button" aria-label="닫기">✕</button>' +
      '<p class="panel__code">' + esc(part.code) + ' · ' + esc(part.part) + '</p>' +
      '<div class="panel__head">' +
        '<span class="avatar" style="--c:' + esc(part.character.color) + '" aria-hidden="true">' + esc(part.character.initial) + '</span>' +
        '<div class="panel__title"><h2>' + esc(part.room) + '</h2>' +
          '<p>' + esc(part.character.name) + ' · ' + esc(part.part) + ' 파트</p></div>' +
        '<span class="badge tone-' + esc(st.tone) + '">' + esc(st.label) + '</span>' +
      '</div>' +
      '<p class="panel__role">' + esc(part.role) + '</p>' +
      '<div class="panel__now"><span class="pulse" aria-hidden="true"></span><span>지금 · ' + esc(part.now) + '</span></div>' +
      '<div class="panel__block"><p class="panel__label">대기 중인 일</p><ul class="queue">' + queue + '</ul></div>' +
      '<div class="panel__block"><p class="panel__label">다음</p><dl class="meta">' +
        '<div><dt>다음 작업</dt><dd>' + esc(part.nextUp) + '</dd></div>' +
        '<div><dt>최근 활동</dt><dd>' + esc(part.lastActive) + '</dd></div>' +
        '<div><dt>담당</dt><dd>' + esc(part.character.name) + '</dd></div>' +
      '</dl></div>' +
      '<p class="panel__hint">실시간 연동을 붙이면 이 방에서 바로 일을 맡기고 결과를 받을 수 있어요.</p>';

    var closeBtn = $(".panel__close", panel);
    if (closeBtn) {
      closeBtn.addEventListener("click", function () {
        panel.classList.remove("is-open");
        clearSelection();
        renderPanel(null);
      });
    }
  }

  function clearSelection() {
    selectedId = null;
    $$(".hotspot").forEach(function (b) { b.classList.remove("is-active"); });
    $$(".legend__btn").forEach(function (b) { b.classList.remove("is-active"); });
  }

  function selectPart(id, trigger) {
    var part = partById(id);
    if (!part) { return; }
    selectedId = id;
    lastTrigger = trigger || null;

    $$(".hotspot").forEach(function (b) { b.classList.toggle("is-active", b.dataset.part === id); });
    $$(".legend__btn").forEach(function (b) { b.classList.toggle("is-active", b.dataset.part === id); });

    renderPanel(part);

    if (isSheetMode()) {
      var panel = $("#panel");
      panel.classList.add("is-open");
      panel.scrollTop = 0;
    }
  }

  /* =======================================================
     자동 루틴
     ======================================================= */
  function routineView(r) {
    var nowKst = kstNowMs();
    var next = nextOccurrence(r.schedule, nowKst);
    var last = lastOccurrence(r.schedule, nowKst);
    var status = r.status;
    var badge;

    if (status === "pending") {
      badge = { label: "연동 대기", tone: "gray" };
    } else {
      var soon = next !== null && (next - nowKst) <= 30 * MINUTE;
      badge = soon ? { label: "곧 실행", tone: "sky" } : { label: "정상", tone: "green" };
      status = soon ? "soon" : "ok";
    }

    var nextText = next === null ? "연결되면 자동 실행" : untilText(next, nowKst);
    var nextWhen = next === null ? "" : " · " + dayWord(next, nowKst) + " " + clockText(next);
    var lastText = last === null ? "—" : dayWord(last, nowKst) + " " + clockText(last);

    return { next: next, last: last, badge: badge, status: status, nextText: nextText, nextWhen: nextWhen, lastText: lastText };
  }

  function routineCard(r) {
    var v = routineView(r);
    var card = document.createElement("article");
    card.className = "routine";
    card.dataset.routine = r.id;
    card.dataset.status = v.status;

    var tags = (r.tags || []).map(function (t) { return '<span class="routine__tag">' + esc(t) + '</span>'; }).join("");

    card.innerHTML =
      '<div class="routine__top">' +
        '<span class="routine__icon" aria-hidden="true">' + r.icon + '</span>' +
        '<span class="badge tone-' + esc(v.badge.tone) + ' js-badge">' + esc(v.badge.label) + '</span>' +
      '</div>' +
      '<h3>' + esc(r.title) + '</h3>' +
      '<p class="routine__desc">' + esc(r.description) + '</p>' +
      '<div class="routine__tags">' + tags + '</div>' +
      '<span class="routine__sched">🕘 ' + esc(r.scheduleLabel) + '</span>' +
      '<div class="routine__foot">' +
        '<span>다음 <b class="js-next">' + esc(v.nextText) + '</b><span class="js-when">' + esc(v.nextWhen) + '</span></span>' +
        '<span>최근 <b class="js-last">' + esc(v.lastText) + '</b></span>' +
      '</div>';
    return card;
  }

  function renderRoutines() {
    var grid = $("#routineGrid");
    grid.innerHTML = "";

    var ordered = OFFICE.routines.slice().sort(function (a, b) {
      var na = nextOccurrence(a.schedule), nb = nextOccurrence(b.schedule);
      if (na === null && nb === null) { return 0; }
      if (na === null) { return 1; }
      if (nb === null) { return -1; }
      return na - nb;
    }).map(function (r) { return routineCard(r); });

    ordered.forEach(function (card) { grid.appendChild(card); });
    updateRoutines();
  }

  function updateRoutines() {
    OFFICE.routines.forEach(function (r) {
      var card = $('.routine[data-routine="' + r.id + '"]');
      if (!card) { return; }
      var v = routineView(r);
      card.dataset.status = v.status;
      var badge = $(".js-badge", card);
      if (badge) {
        badge.textContent = v.badge.label;
        badge.className = "badge tone-" + v.badge.tone + " js-badge";
      }
      $(".js-next", card).textContent = v.nextText;
      $(".js-when", card).textContent = v.nextWhen;
      $(".js-last", card).textContent = v.lastText;
    });
    renderStats();
  }

  function renderStats() {
    var ok = 0, pending = 0, soonest = null;
    OFFICE.routines.forEach(function (r) {
      if (r.status === "pending") { pending += 1; return; }
      ok += 1;
      var n = nextOccurrence(r.schedule);
      if (n !== null && (soonest === null || n < soonest)) { soonest = n; }
    });

    var html =
      '<span class="stat"><b>' + ok + '</b> 정상</span>' +
      (pending ? '<span class="stat stat--warn"><b>' + pending + '</b> 연결 대기</span>' : "") +
      (soonest !== null
        ? '<span class="stat">다음 실행 <b>' + esc(untilText(soonest, kstNowMs())) + '</b></span>'
        : "");
    $("#routineStats").innerHTML = html;
  }

  /* =======================================================
     탭
     ======================================================= */
  function showView(name, opts) {
    var isOffice = name !== "routines";
    $$(".tab").forEach(function (t) {
      var active = t.dataset.view === (isOffice ? "office" : "routines");
      t.classList.toggle("is-active", active);
      t.setAttribute("aria-selected", active ? "true" : "false");
    });
    $("#view-office").hidden = !isOffice;
    $("#view-routines").hidden = isOffice;

    if (isOffice) {
      var panel = $("#panel");
      if (!isSheetMode()) { panel.classList.remove("is-open"); }
    } else {
      $("#panel").classList.remove("is-open");
      updateRoutines();
    }

    if (!opts || opts.hash !== false) {
      try {
        history.replaceState(null, "", isOffice ? location.pathname + location.search : "#routines");
      } catch (e) { /* 파일로 열 때는 무시 */ }
    }
  }

  function initTabs() {
    $$(".tab").forEach(function (tab) {
      tab.addEventListener("click", function () { showView(tab.dataset.view); });
    });

    var initial = (location.hash || "").replace("#", "");
    showView(initial === "routines" ? "routines" : "office", { hash: false });
  }

  /* =======================================================
     시계
     ======================================================= */
  function tickClock() {
    var nowKst = kstNowMs();
    var pill = $("#clockPill");
    if (pill) { pill.textContent = "KST " + clockText(nowKst); }
  }

  function initClock() {
    tickClock();
    window.setInterval(function () {
      tickClock();
      updateRoutines();
    }, 30 * 1000);
  }

  /* =======================================================
     PIN 잠금
     구성: { v, salt, hash, digits, at }  — 평문 PIN은 저장하지 않습니다.
     ======================================================= */
  var LOCK_KEY = "cocoOffice.lock.v1";
  var lockFailures = 0;
  var lockCooldownUntil = 0;
  var lockMode = "unlock"; // "unlock" | "setup"

  function readLock() {
    var raw = store.get(LOCK_KEY);
    if (!raw) { return null; }
    try {
      var cfg = JSON.parse(raw);
      return cfg && cfg.hash ? cfg : null;
    } catch (e) { return null; }
  }

  function randSalt() {
    var bytes = new Uint8Array(12);
    if (window.crypto && window.crypto.getRandomValues) {
      window.crypto.getRandomValues(bytes);
    } else {
      for (var i = 0; i < bytes.length; i++) { bytes[i] = Math.floor(Math.random() * 256); }
    }
    return Array.prototype.map.call(bytes, function (b) { return ("0" + b.toString(16)).slice(-2); }).join("");
  }

  function fallbackHash(text) {
    /* crypto.subtle 이 없는 환경(http 등)을 위한 보조 해시 — PIN은 원래 가벼운 잠금입니다. */
    var h1 = 0x811c9dc5, h2 = 0x01000193;
    for (var i = 0; i < text.length; i++) {
      h1 = (h1 ^ text.charCodeAt(i)) * 16777619 >>> 0;
      h2 = (h2 + text.charCodeAt(i) * (i + 7)) >>> 0;
    }
    return "f" + h1.toString(16) + h2.toString(16);
  }

  function hashPin(pin, salt) {
    var text = salt + ":" + pin;
    if (window.crypto && window.crypto.subtle && window.TextEncoder) {
      var buf = new TextEncoder().encode(text);
      return window.crypto.subtle.digest("SHA-256", buf).then(function (digest) {
        return Array.prototype.map.call(new Uint8Array(digest), function (b) {
          return ("0" + b.toString(16)).slice(-2);
        }).join("");
      }).catch(function () { return fallbackHash(text); });
    }
    return Promise.resolve(fallbackHash(text));
  }

  function showLock() {
    var cfg = readLock();
    lockMode = cfg ? "unlock" : "setup";
    lockFailures = 0;
    lockCooldownUntil = 0;

    var lock = $("#lock");
    var app = $("#app");

    lock.hidden = false;
    app.hidden = true;

    $("#lockDesc").textContent = cfg
      ? "4자리 PIN을 입력해 주세요."
      : "처음 오셨네요. 이 브라우저에서 쓸 PIN을 정해 주세요.";

    $("#lockSubmit").textContent = cfg ? "들어가기" : "PIN 만들기";
    $("#pinInput").value = "";
    $("#pinConfirm").value = "";
    $("#pinConfirm").hidden = !!cfg;
    $("#pinConfirmLabel").hidden = !!cfg;
    $("#lockSkip").hidden = !!cfg;
    $("#lockMsg").textContent = "";
    $("#lockHint").hidden = false;
    $("#lockWarn").hidden = true;

    window.setTimeout(function () { $("#pinInput").focus(); }, 60);
  }

  function showApp() {
    $("#lock").hidden = true;
    $("#app").hidden = false;
    tickClock();
    var tab = $(".tab.is-active");
    if (tab) { tab.focus({ preventScroll: true }); }
  }

  function lockError(msg) {
    var lock = $("#lock");
    $("#lockMsg").textContent = msg;
    lock.classList.remove("is-error");
    void lock.offsetWidth;
    lock.classList.add("is-error");
    $("#pinInput").value = "";
    $("#pinConfirm").value = "";
    $("#pinInput").focus();
  }

  function validPin(pin) {
    return (/^\d{4,6}$/).test(pin);
  }

  function initLockForm() {
    $("#lockForm").addEventListener("submit", function (ev) {
      ev.preventDefault();
      if (Date.now() < lockCooldownUntil) {
        var left = Math.ceil((lockCooldownUntil - Date.now()) / 1000);
        $("#lockMsg").textContent = "잠시 후 다시 시도해 주세요 · " + left + "초";
        return;
      }

      var pin = ($("#pinInput").value || "").trim();
      var confirmPin = ($("#pinConfirm").value || "").trim();
      var cfg = readLock();

      if (lockMode === "setup") {
        if (!validPin(pin)) { lockError("숫자 4~6자리로 정해 주세요."); return; }
        if (pin !== confirmPin) { lockError("두 번 입력한 PIN이 달라요."); return; }

        var salt = randSalt();
        hashPin(pin, salt).then(function (hash) {
          var saved = store.set(LOCK_KEY, JSON.stringify({ v: 1, salt: salt, hash: hash, at: Date.now() }));
          if (!saved) {
            $("#lockWarn").hidden = false;
            $("#lockWarn").textContent = "이 브라우저에서는 PIN을 저장할 수 없어요. 저장 공간(시크릿 모드) 설정을 확인해 주세요.";
            return;
          }
          showApp();
          updateSettingsState();
        });
        return;
      }

      if (!cfg) { showLock(); return; }
      if (!validPin(pin)) { lockError("PIN을 입력해 주세요."); return; }

      hashPin(pin, cfg.salt).then(function (hash) {
        if (hash === cfg.hash) {
          lockFailures = 0;
          showApp();
          return;
        }
        lockFailures += 1;
        if (lockFailures >= 5) {
          lockCooldownUntil = Date.now() + 20 * 1000;
          $("#lockWarn").hidden = false;
          $("#lockWarn").textContent = "다섯 번 틀렸어요. 20초 뒤에 다시 시도할 수 있어요.";
          window.setTimeout(function () { $("#lockWarn").hidden = true; }, 21 * 1000);
        }
        lockError("PIN이 맞지 않아요." + (lockFailures >= 5 ? "" : " (" + lockFailures + "/5)"));
      });
    });

    $("#lockSkip").addEventListener("click", function () {
      showApp();
    });

    $("#pinInput").addEventListener("input", function (ev) {
      ev.target.value = ev.target.value.replace(/[^0-9]/g, "").slice(0, 6);
    });
    $("#pinConfirm").addEventListener("input", function (ev) {
      ev.target.value = ev.target.value.replace(/[^0-9]/g, "").slice(0, 6);
    });
  }

  /* ---------- 잠금 설정 시트 ---------- */
  function updateSettingsState() {
    var cfg = readLock();
    var el = $("#settingsState");
    if (!el) { return; }
    el.textContent = cfg
      ? "지금은 PIN 잠금이 켜져 있어요. 페이지를 열 때마다 PIN을 물어봅니다."
      : "지금은 PIN이 없어 페이지가 바로 열립니다. 아래에서 PIN을 새로 정할 수 있어요.";
  }

  function openSettings(focusNew) {
    var dlg = $("#settings");
    updateSettingsState();
    $("#settingsMsg").textContent = "";
    $("#curPin").value = ""; $("#newPin").value = ""; $("#newPin2").value = "";
    $("#offPin").value = "";

    if (typeof dlg.showModal === "function") {
      if (!dlg.open) { dlg.showModal(); }
    } else {
      dlg.setAttribute("open", "");
    }
    if (focusNew) { $("#newPin").focus(); }
  }

  function settingsMsg(text, isError) {
    var el = $("#settingsMsg");
    el.textContent = text;
    el.classList.toggle("is-error", !!isError);
  }

  function initSettings() {
    $("#openSettings").addEventListener("click", function () { openSettings(false); });

    $("#lockNow").addEventListener("click", function () {
      if (!readLock()) {
        openSettings(true);
        settingsMsg("먼저 PIN을 정해 주세요.", true);
        return;
      }
      showLock();
    });

    $("#settings").addEventListener("close", function () {
      $("#settingsMsg").textContent = "";
    });

    $("#changeForm").addEventListener("submit", function (ev) {
      ev.preventDefault();
      var cur = $("#curPin").value.trim();
      var a = $("#newPin").value.trim();
      var b = $("#newPin2").value.trim();
      var cfg = readLock();

      if (!validPin(a)) { settingsMsg("새 PIN은 숫자 4~6자리예요.", true); return; }
      if (a !== b) { settingsMsg("새 PIN 두 개가 서로 달라요.", true); return; }

      if (!cfg) {
        var salt = randSalt();
        hashPin(a, salt).then(function (hash) {
          store.set(LOCK_KEY, JSON.stringify({ v: 1, salt: salt, hash: hash, at: Date.now() }));
          updateSettingsState();
          settingsMsg("PIN을 새로 정했어요. 다음부터 이 PIN을 물어봅니다.");
          $("#curPin").value = ""; $("#newPin").value = ""; $("#newPin2").value = "";
        });
        return;
      }

      if (!validPin(cur)) { settingsMsg("현재 PIN을 입력해 주세요.", true); return; }
      hashPin(cur, cfg.salt).then(function (hashCur) {
        if (hashCur !== cfg.hash) { settingsMsg("현재 PIN이 맞지 않아요.", true); return; }
        var salt = randSalt();
        hashPin(a, salt).then(function (hashNew) {
          store.set(LOCK_KEY, JSON.stringify({ v: 1, salt: salt, hash: hashNew, at: Date.now() }));
          updateSettingsState();
          settingsMsg("PIN을 바꿨어요.");
          $("#curPin").value = ""; $("#newPin").value = ""; $("#newPin2").value = "";
        });
      });
    });

    $("#offForm").addEventListener("submit", function (ev) {
      ev.preventDefault();
      var cfg = readLock();
      if (!cfg) { settingsMsg("이미 잠금이 꺼져 있어요.", true); return; }
      var cur = $("#offPin").value.trim();
      if (!validPin(cur)) { settingsMsg("현재 PIN을 입력해 주세요.", true); return; }
      hashPin(cur, cfg.salt).then(function (hash) {
        if (hash !== cfg.hash) { settingsMsg("현재 PIN이 맞지 않아요.", true); return; }
        store.del(LOCK_KEY);
        updateSettingsState();
        settingsMsg("잠금을 껐어요. 이제 페이지가 바로 열립니다.");
        $("#offPin").value = "";
      });
    });
  }

  /* =======================================================
     그 밖의 상호작용
     ======================================================= */
  function initMisc() {
    document.addEventListener("keydown", function (ev) {
      if (ev.key !== "Escape") { return; }
      var panel = $("#panel");
      if (panel && panel.classList.contains("is-open")) {
        panel.classList.remove("is-open");
        clearSelection();
        renderPanel(null);
        if (lastTrigger && lastTrigger.focus) { lastTrigger.focus(); }
      }
    });

    var mq = window.matchMedia("(max-width: 940px)");
    var onChange = function () {
      var panel = $("#panel");
      if (!panel) { return; }
      if (!mq.matches) { panel.classList.remove("is-open"); }
      else if (selectedId) { panel.classList.add("is-open"); }
    };
    if (mq.addEventListener) { mq.addEventListener("change", onChange); }
    else if (mq.addListener) { mq.addListener(onChange); }
  }

  /* =======================================================
     시작
     ======================================================= */
  function boot() {
    var m = OFFICE.meta || {};
    if (m.name) { $("#hqTitle").textContent = m.name; document.title = m.name; }
    if (m.eyebrow) { $("#hqEyebrow").textContent = m.eyebrow; }
    if (m.greeting) {
      /* "대표님, 5개 파트가 대기 중이에요" 에서 숫자만 굵게 */
      $("#hqGreeting").innerHTML = esc(m.greeting).replace(/(\d+개 파트)/, "<b>$1</b>");
    }
    if (m.version) { $("#footVersion").textContent = "v" + m.version; }
    if (m.updatedLabel) { $("#footSync").textContent = m.updatedLabel; }
    if (m.note) { $("#mapNote").textContent = m.note; }

    renderSpots();
    renderPanel(null);
    renderRoutines();
    initTabs();
    initMotion();
    initClock();
    initLockForm();
    initSettings();
    initMisc();

    /* PIN이 있으면 입력 화면, 없으면 'PIN 만들기' 화면으로 시작합니다. */
    showLock();

    /* 데이터가 나중에 갱신되면 (실시간 DB 등) 화면을 다시 그립니다 */
    OFFICE.on(function () {
      renderSpots();
      renderRoutines();
      if (selectedId) { renderPanel(partById(selectedId)); }
    });
  }

  if (document.readyState === "loading") {
    document.addEventListener("DOMContentLoaded", boot);
  } else {
    boot();
  }
})();
