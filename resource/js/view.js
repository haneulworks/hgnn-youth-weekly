// URL에서 date 파라미터 가져오기
const params = new URLSearchParams(window.location.search);
const date = params.get("date");

// date가 없으면 목록으로 이동
if (!date) {
  location.href = "./list.html";
}

/* =====================
   해당 날짜 주보 표시 (db.js)
   1) 스크립트가 읽히자마자 요청 시작 (화면 준비를 기다리지 않음)
   2) 전에 본 적 있는 주보면 화면 준비 즉시 저장본을 먼저 표시
   3) 새 데이터가 오면 다시 그리고 저장
===================== */
const VIEW_CACHE_KEY = "hgnn:week:" + date;
const weekRequest = date ? fetchWeek(date) : null;

function onDomReady(fn) {
  if (document.readyState === "loading") document.addEventListener("DOMContentLoaded", fn);
  else fn();
}

onDomReady(() => {
  if (!weekRequest) return;
  if (date < '2027-01-01') useOldOrder();

  try {
    const cached = JSON.parse(localStorage.getItem(VIEW_CACHE_KEY));
    if (cached) renderWeek(cached);
  } catch (e) { /* 저장된 값이 깨졌으면 무시 */ }

  weekRequest
    .then(week => {
      if (!week) {
        try { localStorage.removeItem(VIEW_CACHE_KEY); } catch (e) {}
        alert("해당 날짜의 주보를 찾을 수 없습니다.");
        return;
      }
      renderWeek(week);
      try { localStorage.setItem(VIEW_CACHE_KEY, JSON.stringify(week)); } catch (e) {}
    })
    .catch(err => {
      console.error("주보 불러오기 실패:", err);
    });
});

function renderWeek(week) {
    /* ===== 상단 ===== */
    document.getElementById("weekDate").textContent = format(date);
    document.getElementById("sermonTitle").textContent = week.title;
    document.getElementById("preacher").textContent = week.preacher;

    /* ===== 말씀 ===== */
    document.getElementById("verseText").innerHTML =
      week.verse.replace(/\n/g, "<br>");
    document.getElementById("verseRef").textContent = week.bible;

    /* ===== 예배 순서 ===== */
    renderOrder(week.order);

    /* ===== 공지 ===== */
    renderNotice(week.notice);

    /* ===== 다음주 ===== */
    renderNext(week.next);
}


/* =====================
   예배 순서
===================== */
// 2026년까지의 예배 순서 : 봉헌 · 봉헌 기도가 결단의 찬양 뒤에 있고, 파송찬양이 있음
function useOldOrder() {
  document.getElementById('orderCommit').after(
    document.getElementById('orderOffer'),
    document.getElementById('orderOfferPray')
  );
  document.getElementById('orderSend').style.display = '';
}

function renderOrder(order) {
  document.querySelectorAll('#orderList .who').forEach(el => {
    const key = el.dataset.key;
    const value = order[key];
    el.textContent = value && value.trim() ? value : '다같이';
  });
}

/* =====================
   공지
===================== */
function renderNotice(notice) {
  const ul = document.getElementById("noticeList");
  ul.innerHTML = "";

  notice.forEach(text => {
    const li = document.createElement("li");
    li.innerHTML = text.replace(/\n/g, '<br>');
    ul.appendChild(li);
  });
}

/* =====================
   다음주
===================== */
function renderNext(next) {
  document.getElementById("nextDate").textContent = format(next.date);

  document.querySelectorAll('#nextList .who').forEach(el => {
    const key = el.dataset.key;
    const value = next.members[key];
    el.textContent = value && value.trim() ? value : '-';

    // "이름 직분" 이면 직분을 따로 감쌈 (2027 디자인에서 두 줄로 표시)
    const parts = el.textContent.trim().split(/\s+/);
    if (parts.length === 2) {
      const role = document.createElement('span');
      role.className = 'role';
      role.textContent = parts[1];
      el.replaceChildren(parts[0] + ' ', role);
    }
  });
}

/* =====================
   날짜 포맷
===================== */
function format(d) {
  const date = new Date(d);
  return `${date.getFullYear()}.${String(date.getMonth() + 1).padStart(2, "0")}.${String(date.getDate()).padStart(2, "0")}`;
}
