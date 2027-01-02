
/* =====================
   최신 주보 표시 (db.js)
   1) 스크립트가 읽히자마자 요청 시작 (화면 준비를 기다리지 않음)
   2) 지난 방문 때 저장해 둔 주보가 있으면 화면 준비 즉시 먼저 표시
   3) 새 데이터가 오면 다시 그리고 저장
===================== */
const LATEST_CACHE_KEY = 'hgnn:latestWeek';
const latestWeekRequest = fetchLatestWeek();

function onDomReady(fn) {
  if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', fn);
  else fn();
}

onDomReady(() => {
  try {
    const cached = JSON.parse(localStorage.getItem(LATEST_CACHE_KEY));
    if (cached) renderMain(cached);
  } catch (e) { /* 저장된 값이 깨졌으면 무시 */ }

  latestWeekRequest
    .then(current => {
      if (!current) return;
      renderMain(current);
      try { localStorage.setItem(LATEST_CACHE_KEY, JSON.stringify(current)); } catch (e) {}
    })
    .catch(err => {
      console.error('주보 불러오기 실패:', err);
    });
});

function format(dateStr) {
  const d = new Date(dateStr);
  const y = d.getFullYear();
  const m = String(d.getMonth() + 1).padStart(2, '0');
  const day = String(d.getDate()).padStart(2, '0');
  return `${y}.${m}.${day}`;
}

function renderMain(w) {
  // 상단
  document.getElementById('weekDate').textContent = format(w.date);
  document.getElementById('sermonTitle').textContent = w.title;
  document.getElementById('preacher').textContent = w.preacher;

  // 말씀
  document.getElementById('verseText').innerHTML =
    w.verse.replace(/\n/g, '<br>');
  document.getElementById('verseRef').textContent = w.bible;

  // 예배 순서
  renderOrder(w.order);

  // 공지
  renderNotice(w.notice);

  // 다음주
  renderNext(w.next);
}

function renderOrder(order) {
  document.querySelectorAll('#orderList .who').forEach(el => {
    const key = el.dataset.key;
    const value = order[key];

    el.textContent = value && value.trim() ? value : '다같이';
  });
}


function renderNotice(notice) {
  const ul = document.getElementById('noticeList');
  ul.innerHTML = '';

  notice.forEach(text => {
    const li = document.createElement('li');
    li.innerHTML = text.replace(/\n/g, '<br>');
    ul.appendChild(li);
  });
}

function renderNext(next) {
  document.getElementById('nextDate').textContent = format(next.date);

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

document.addEventListener('click', function(e){

  // li 클릭 → 팝업 열기
  const trigger = e.target.closest('.pop-trigger');
  if(trigger && trigger.querySelector('.pop-content')){
    const pop = trigger.querySelector('.pop-content');
    pop.classList.add('active');
    document.body.style.overflow = 'hidden';
  }

  // 닫기 버튼
  if(e.target.classList.contains('pop-close')){
    closePop(e.target.closest('.pop-content'));
  }

  // 바깥 영역 클릭
  if(e.target.classList.contains('pop-content')){
    closePop(e.target);
  }

});

function closePop(pop){
  pop.classList.remove('active');
  document.body.style.overflow = '';
}



document.addEventListener('DOMContentLoaded', function () {

  /* =====================
     링크 복사 버튼
  ===================== */
  const copyBtn = document.querySelector('.copyText');

  if (copyBtn) {
    copyBtn.addEventListener('click', function () {
      const text = this.dataset.copy || window.location.href;

      navigator.clipboard.writeText(text).then(() => {
        if (this.classList.contains('copied')) return; // 연속으로 눌러도 원래 문구를 잃지 않게
        const original = this.innerHTML;
        this.classList.add('copied');
        this.lastChild.textContent = '주소가 복사되었습니다';

        setTimeout(() => {
          this.innerHTML = original;
          this.classList.remove('copied');
        }, 1500);
      });
    });
  }

  /* =====================
     상단바 (2027 디자인) : 내리면 표시
  ===================== */
  const topbar = document.querySelector('.topbar');

  if (topbar) {
    window.addEventListener('scroll', function () {
      topbar.classList.toggle('show', window.scrollY > 60);
    }, { passive: true });
  }

  /* =====================
     맨 위로 버튼
  ===================== */
  const toTop = document.getElementById('toTop');

  if (toTop) {
    // 처음엔 숨김
    toTop.style.display = 'none';

    window.addEventListener('scroll', function () {
      if (window.scrollY > 200) {
        toTop.style.display = 'flex';
      } else {
        toTop.style.display = 'none';
      }
    });

    toTop.addEventListener('click', function () {
      window.scrollTo({ top: 0, behavior: 'smooth' });
    });
  }

});
