const STEP = 5;
const LIST_CACHE_KEY = 'hgnn:weekList';
let archiveList, btnMore;
let visibleCount = STEP; // 다시 그려도 '더보기'로 펼친 개수 유지

/* =====================
   주보 목록 표시 (db.js)
   1) 스크립트가 읽히자마자 요청 시작 (화면 준비를 기다리지 않음)
   2) 전에 받아 둔 목록이 있으면 화면 준비 즉시 먼저 표시
   3) 새 목록이 오면 다시 그리고 저장
===================== */
const weekListRequest = fetchWeekList(); // 날짜 내림차순

function onDomReady(fn) {
  if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', fn);
  else fn();
}

onDomReady(() => {
  archiveList = document.getElementById('archiveList');
  btnMore = document.getElementById('btnMore');
  if (!archiveList) return;

  try {
    const cached = JSON.parse(localStorage.getItem(LIST_CACHE_KEY));
    if (Array.isArray(cached)) renderList(cached);
  } catch (e) { /* 저장된 값이 깨졌으면 무시 */ }

  weekListRequest
    .then(weeks => {
      renderList(weeks);
      try { localStorage.setItem(LIST_CACHE_KEY, JSON.stringify(weeks)); } catch (e) {}
    })
    .catch(err => {
      console.error('주보 목록 불러오기 실패:', err);
    });
});

function renderList(weeks) {
  archiveList.innerHTML = '';

  weeks.forEach(w => {
    const li = document.createElement('li');

    li.innerHTML = `
      <a href="../sub/view.html?date=${w.date}">
        <div class="date">${format(w.date)}</div>
        <div class="title">${w.title || ''}</div>
      </a>
    `;

    archiveList.appendChild(li);
  });

  // 렌더링 끝난 뒤 더보기 초기화
  initMore();
}

function initMore() {
  const items = Array.from(document.querySelectorAll('#archiveList > li'));
  if (!btnMore) return;

  // 5개 이하면 버튼 숨김
  if (items.length <= STEP) {
    btnMore.style.display = 'none';
    return;
  }

  // 처음엔 5개만 (이미 '더보기'를 눌렀으면 그만큼)
  items.forEach((li, i) => {
    li.style.display = i < visibleCount ? '' : 'none';
  });

  // 남은 게 있을 때만 버튼 표시
  btnMore.style.display = visibleCount < items.length ? '' : 'none';

  btnMore.onclick = () => {
    visibleCount += STEP;

    items.forEach((li, i) => {
      if (i < visibleCount) li.style.display = '';
    });

    // 전부 보이면 버튼 숨김
    if (visibleCount >= items.length) {
      btnMore.style.display = 'none';
    }
  };
}

function format(d) {
  const date = new Date(d);
  return `${date.getFullYear()}.${String(date.getMonth() + 1).padStart(2, '0')}.${String(date.getDate()).padStart(2, '0')}`;
}
