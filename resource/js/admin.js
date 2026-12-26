/* =========================================================
   주보 관리 (admin/index.html)
   - 목록 보기: 누구나 (Supabase weeks 테이블)
   - 등록 / 수정 / 삭제: 관리자 계정으로 로그인한 경우만
     (권한은 DB 의 RLS 정책이 최종적으로 막음 → supabase/schema.sql)
   - 접속 정보와 DB 행 변환 함수는 db.js 에 있음
========================================================= */

const sb = supabase.createClient(SUPABASE_URL, SUPABASE_ANON_KEY);

// 예배 순서 입력칸
const ORDER_FIELDS = ['pray', 'social', 'sermon', 'offer', 'praise', 'commit', 'send'];
// 값이 비어 있어도 항상 기록하는 키 (기존 주보 형식과 동일)
const ORDER_REQUIRED = ['social', 'pray', 'offer', 'sermon'];
const NEXT_FIELDS = ['social', 'pray', 'offer'];

const state = {
  mode: 'loading',   // 'loading' | 'admin' | 'guest' | 'error'
  user: null,        // 로그인한 사용자 (없으면 null)
  weeks: [],         // 날짜 내림차순
  editingDate: null, // 수정 중인 주보의 원래 날짜 (새 등록이면 null)
  busy: false,
};

const $ = (id) => document.getElementById(id);
const form = $('weekForm');
const canEdit = () => state.mode === 'admin';

/* =====================
   DB
===================== */
// Supabase 응답에서 오류가 있으면 한국어 메시지로 바꿔 throw
function check({ data, error }) {
  if (error) {
    const err = new Error(dbErrorText(error));
    err.code = error.code;
    throw err;
  }
  return data;
}

function dbErrorText(error) {
  if (error.code === '23505') return '같은 날짜의 주보가 이미 있습니다. 목록에서 수정해 주세요.';
  if (error.code === '42501') return '관리자 권한이 없습니다.';
  if (error.code === 'PGRST301' || /jwt/i.test(error.message || '')) return '로그인이 만료되었습니다. 다시 로그인해 주세요.';
  return error.message || '알 수 없는 오류가 발생했습니다.';
}

async function fetchAllWeeks() {
  const rows = check(await sb.from('weeks').select(WEEK_COLUMNS).order('date', { ascending: false }));
  return rows.map(rowToWeek);
}

async function refresh() {
  setWeeks(await fetchAllWeeks());
  renderList();
}

// 목록 저장 + 날짜·제목만 브라우저에 저장 (지난 주보 목록 페이지와 같은 저장본을 함께 씀)
const LIST_CACHE_KEY = 'hgnn:weekList';
function setWeeks(weeks) {
  state.weeks = weeks;
  try {
    localStorage.setItem(LIST_CACHE_KEY, JSON.stringify(weeks.map((w) => ({ date: w.date, title: w.title }))));
  } catch (e) {}
}

/* =====================
   로그인 상태
===================== */
async function load() {
  setMode('loading');
  // 저장해 둔 목록이 있으면 먼저 보여줌 (수정·삭제 버튼은 최신 목록과 권한 확인이 끝난 뒤에 나옴)
  try {
    const cached = JSON.parse(localStorage.getItem(LIST_CACHE_KEY));
    if (Array.isArray(cached)) state.weeks = cached;
  } catch (e) {}
  renderList();
  try {
    // admin/index.html <head> 에서 미리 시작한 목록 요청을 그대로 사용
    const weeksRequest = typeof adminWeeksPrefetch !== 'undefined' ? adminWeeksPrefetch : fetchAllWeeks();
    const { data: { session } } = await sb.auth.getSession();
    // 목록 받기와 관리자 확인을 동시에 진행
    const [weeks] = await Promise.all([weeksRequest, applySession(session)]);
    setWeeks(weeks);
  } catch (err) {
    console.error(err);
    setMode('error', err.message);
  }
  renderList();
}

async function applySession(session) {
  state.user = session ? session.user : null;
  if (!state.user) {
    setMode('guest');
    return;
  }
  const isAdmin = check(await sb.rpc('is_admin'));
  if (isAdmin) setMode('admin');
  else setMode('guest', `${state.user.email} 계정에는 관리자 권한이 없습니다. 관리자에게 등록을 요청해 주세요.`);
}

function setMode(mode, msg) {
  state.mode = mode;
  const badge = $('modeBadge');
  const desc = $('modeDesc');
  badge.className = 'adm-badge';
  $('btnLogout').hidden = !state.user;
  $('loginBox').hidden = !!state.user || mode === 'loading';

  if (mode === 'loading') {
    badge.textContent = '불러오는 중…';
    desc.textContent = '';
  } else if (mode === 'admin') {
    badge.classList.add('is-ok');
    badge.textContent = '관리자 로그인됨';
    desc.textContent = msg || `${state.user.email} · 저장하면 주보 사이트에 바로 반영됩니다.`;
  } else if (mode === 'guest') {
    badge.classList.add('is-warn');
    badge.textContent = state.user ? '권한 없음' : '보기 전용';
    desc.textContent = msg || '주보를 등록하거나 수정하려면 관리자 계정으로 로그인해 주세요.';
  } else {
    badge.classList.add('is-error');
    badge.textContent = '연결 오류';
    desc.textContent = msg || '';
  }
}

async function login(e) {
  e.preventDefault();
  const f = $('loginBox').elements;
  const btn = $('btnLogin');
  btn.disabled = true;
  try {
    const { data, error } = await sb.auth.signInWithPassword({
      email: f.email.value.trim(),
      password: f.password.value,
    });
    if (error) {
      throw new Error(/invalid login/i.test(error.message)
        ? '이메일 또는 비밀번호가 올바르지 않습니다.'
        : error.message);
    }
    f.password.value = '';
    await applySession(data.session);
    renderList();
    if (canEdit()) toast('로그인했습니다.');
  } catch (err) {
    console.error(err);
    toast(err.message, true);
  } finally {
    btn.disabled = false;
  }
}

async function logout() {
  if (!$('formView').hidden && !confirm('작성 중인 내용이 사라집니다. 로그아웃할까요?')) return;
  await sb.auth.signOut();
  closeForm();
  await applySession(null);
  renderList();
  toast('로그아웃했습니다.');
}

/* =====================
   목록
===================== */
function findWeek(date) {
  return state.weeks.find((w) => w.date === date);
}

function renderList() {
  const ul = $('weekList');
  ul.innerHTML = '';
  const weeks = state.weeks;
  $('listCount').textContent = weeks.length ? `${weeks.length}개` : '';
  $('btnNew').disabled = !canEdit();

  if (!weeks.length) {
    const li = document.createElement('li');
    li.className = 'adm-empty';
    li.textContent = state.mode === 'loading' ? '불러오는 중…' : '등록된 주보가 없습니다.';
    ul.appendChild(li);
    return;
  }

  weeks.forEach((w, i) => {
    const li = document.createElement('li');
    li.className = 'adm-item' + (i === 0 ? ' is-latest' : '');

    const main = document.createElement('a');
    main.className = 'adm-item-main';
    main.href = `../sub/view.html?date=${encodeURIComponent(w.date)}`;
    main.target = '_blank';
    main.rel = 'noopener';
    main.title = '주보 미리보기 (새 창)';
    const d = document.createElement('div');
    d.className = 'adm-item-date';
    d.textContent = fmtDate(w.date);
    const t = document.createElement('div');
    t.className = 'adm-item-title';
    t.textContent = w.title || '(제목 없음)';
    main.append(d, t);

    li.appendChild(main);
    if (canEdit()) {
      const btns = document.createElement('div');
      btns.className = 'adm-item-btns';
      btns.append(
        mkBtn('수정', 'adm-btn adm-btn-sm', () => openForm(w.date)),
        mkBtn('삭제', 'adm-btn adm-btn-sm adm-btn-danger', () => removeWeek(w.date)),
      );
      li.appendChild(btns);
    }
    ul.appendChild(li);
  });
}

function mkBtn(text, cls, onClick) {
  const b = document.createElement('button');
  b.type = 'button';
  b.className = cls;
  b.textContent = text;
  b.addEventListener('click', onClick);
  return b;
}

/* =====================
   폼
===================== */
function openForm(date) {
  if (!canEdit()) return;
  state.editingDate = date || null;
  form.reset();
  form.querySelectorAll('.is-invalid').forEach((el) => el.classList.remove('is-invalid'));

  let w;
  if (date) {
    w = findWeek(date);
    $('formTitle').textContent = `주보 수정 · ${fmtDate(date)}`;
  } else {
    w = newWeekDefaults();
    $('formTitle').textContent = '새 주보 등록';
  }
  fillForm(w);
  form.dataset.nextTouched = date ? '1' : '';

  $('listView').hidden = true;
  $('formView').hidden = false;
  // 숨겨진 상태에선 높이를 잴 수 없으므로 화면에 보인 뒤 다시 맞춤
  $('noticeEdit').querySelectorAll('textarea').forEach(autoGrow);
  window.scrollTo(0, 0);
  form.elements.namedItem(date ? 'title' : 'date').focus();
}

function closeForm() {
  $('formView').hidden = true;
  $('listView').hidden = false;
  state.editingDate = null;
}

// 새 주보: 가장 최근 주보를 바탕으로 미리 채움
function newWeekDefaults() {
  const last = state.weeks[0];
  if (!last) {
    const today = toISO(new Date());
    return { date: today, notice: [], order: {}, next: { date: addDays(today, 7), members: {} } };
  }
  const date = (last.next && last.next.date) || addDays(last.date, 7);
  const members = (last.next && last.next.members) || {};
  const sermon = (last.order && last.order.sermon) || last.preacher || '';
  return {
    date,
    title: '',
    preacher: last.preacher || '',
    verse: '',
    bible: '',
    order: { pray: members.pray || '', social: members.social || '', offer: members.offer || '', sermon },
    notice: [...(last.notice || [])],
    next: { date: addDays(date, 7), members: {} },
  };
}

function fillForm(w) {
  const f = form.elements;
  f.date.value = w.date || '';
  f.title.value = w.title || '';
  f.preacher.value = w.preacher || '';
  f.bible.value = w.bible || '';
  f.verse.value = w.verse || '';
  verseHelper.sync(); // 저장된 성경 구절에 맞춰 선택칸 표시
  ORDER_FIELDS.forEach((k) => { f[`order.${k}`].value = (w.order && w.order[k]) || ''; });
  f['next.date'].value = (w.next && w.next.date) || '';
  NEXT_FIELDS.forEach((k) => { f[`next.${k}`].value = (w.next && w.next.members && w.next.members[k]) || ''; });

  $('noticeEdit').innerHTML = '';
  (w.notice && w.notice.length ? w.notice : ['']).forEach((t) => addNotice(t));
}

function addNotice(text = '', focus = false) {
  const li = document.createElement('li');
  li.className = 'adm-notice';
  const ta = document.createElement('textarea');
  ta.className = 'adm-input';
  ta.rows = 1;
  ta.value = text;
  ta.setAttribute('aria-label', '소식 내용');
  ta.addEventListener('input', () => autoGrow(ta));

  const btns = document.createElement('div');
  btns.className = 'adm-notice-btns';
  btns.append(
    mkIconBtn('▲', '위로', () => li.previousElementSibling && li.parentNode.insertBefore(li, li.previousElementSibling)),
    mkIconBtn('▼', '아래로', () => li.nextElementSibling && li.parentNode.insertBefore(li.nextElementSibling, li)),
    mkIconBtn('✕', '삭제', () => li.remove(), 'is-del'),
  );
  li.append(ta, btns);
  $('noticeEdit').appendChild(li);
  autoGrow(ta);
  if (focus) ta.focus();
}

function mkIconBtn(text, label, onClick, extra = '') {
  const b = document.createElement('button');
  b.type = 'button';
  b.className = `adm-icon-btn ${extra}`.trim();
  b.textContent = text;
  b.title = label;
  b.setAttribute('aria-label', label);
  b.addEventListener('click', onClick);
  return b;
}

function autoGrow(ta) {
  ta.style.height = 'auto';
  ta.style.height = `${ta.scrollHeight + 2}px`;
}

// 폼 값 → 주보 객체 (기존 주보의 다른 예배 순서 키는 그대로 보존)
function readForm(original) {
  const f = form.elements;
  const v = (name) => f[name].value.trim();

  const order = { ...((original && original.order) || {}) };
  ORDER_FIELDS.forEach((k) => {
    const val = v(`order.${k}`);
    if (val || k in order || ORDER_REQUIRED.includes(k)) order[k] = val;
  });

  const members = { ...((original && original.next && original.next.members) || {}) };
  NEXT_FIELDS.forEach((k) => { members[k] = v(`next.${k}`); });

  const notice = [...$('noticeEdit').querySelectorAll('textarea')]
    .map((ta) => ta.value.replace(/\r\n/g, '\n').trim())
    .filter(Boolean);

  return {
    date: v('date'),
    title: v('title'),
    preacher: v('preacher'),
    verse: f.verse.value.replace(/\r\n/g, '\n').trim(),
    bible: v('bible'),
    order,
    notice,
    next: { date: v('next.date'), members },
  };
}

function validate() {
  const f = form.elements;
  let firstBad = null;
  form.querySelectorAll('.is-invalid').forEach((el) => el.classList.remove('is-invalid'));
  const bad = (el, msg) => { el.classList.add('is-invalid'); if (!firstBad) { firstBad = el; toast(msg, true); } };

  const date = f.date.value;
  if (!/^\d{4}-\d{2}-\d{2}$/.test(date)) bad(f.date, '예배 날짜를 입력해 주세요.');
  else if (date !== state.editingDate && findWeek(date)) {
    bad(f.date, `${fmtDate(date)} 주보가 이미 있습니다. 목록에서 수정해 주세요.`);
  }
  if (!f.title.value.trim()) bad(f.title, '설교 제목을 입력해 주세요.');

  if (firstBad) firstBad.focus();
  return !firstBad;
}

/* =====================
   저장 / 삭제
===================== */
async function save(e) {
  e.preventDefault();
  if (state.busy || !canEdit() || !validate()) return;

  const editingDate = state.editingDate;
  const week = readForm(editingDate ? findWeek(editingDate) : null);
  const row = weekToRow(week);

  await run($('btnSave'), async () => {
    if (editingDate) {
      const updated = check(await sb.from('weeks').update(row).eq('date', editingDate).select('date'));
      if (!updated.length) throw new Error('수정하려는 주보가 그 사이 삭제되었습니다.');
    } else {
      check(await sb.from('weeks').insert(row));
    }
    closeForm();
    toast(`${fmtDate(week.date)} 주보를 ${editingDate ? '수정' : '등록'}했습니다. 사이트에 바로 반영됩니다.`);
    await refresh();
  });
}

async function removeWeek(date) {
  const w = findWeek(date);
  if (!w || state.busy || !canEdit()) return;
  if (!confirm(`${fmtDate(date)} "${w.title || ''}" 주보를 삭제할까요?\n삭제하면 주보 사이트에서도 사라집니다.`)) return;

  await run(null, async () => {
    const deleted = check(await sb.from('weeks').delete().eq('date', date).select('date'));
    if (!deleted.length) throw new Error('이미 삭제된 주보입니다.');
    toast(`${fmtDate(date)} 주보를 삭제했습니다.`);
    await refresh();
  });
}

async function run(btn, fn) {
  state.busy = true;
  const label = btn && btn.textContent;
  if (btn) { btn.disabled = true; btn.textContent = '저장 중…'; }
  document.querySelectorAll('.adm-item-btns .adm-btn').forEach((b) => { b.disabled = true; });
  try {
    await fn();
  } catch (err) {
    console.error(err);
    toast(err.message || '저장에 실패했습니다.', true);
  } finally {
    state.busy = false;
    if (btn) { btn.disabled = false; btn.textContent = label; }
    document.querySelectorAll('.adm-item-btns .adm-btn').forEach((b) => { b.disabled = false; });
  }
}

/* =====================
   날짜 유틸 (YYYY-MM-DD, 시간대 영향 없이 계산)
===================== */
function parseISO(s) {
  const [y, m, d] = s.split('-').map(Number);
  return new Date(Date.UTC(y, m - 1, d));
}
function toISO(d) {
  return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`;
}
function addDays(s, n) {
  if (!/^\d{4}-\d{2}-\d{2}$/.test(s || '')) return '';
  const d = parseISO(s);
  d.setUTCDate(d.getUTCDate() + n);
  return d.toISOString().slice(0, 10);
}
function fmtDate(s) {
  return (s || '').replace(/-/g, '.');
}

/* =====================
   토스트
===================== */
let toastTimer;
function toast(msg, isError = false) {
  const el = $('toast');
  el.textContent = msg;
  el.classList.toggle('is-error', isError);
  el.classList.add('show');
  clearTimeout(toastTimer);
  toastTimer = setTimeout(() => el.classList.remove('show'), isError ? 5000 : 3000);
}

/* =====================
   이벤트
===================== */
ORDER_FIELDS.forEach((k) => { form.elements[`order.${k}`].placeholder = '다같이'; });

$('btnNew').addEventListener('click', () => openForm(null));
$('btnCancel').addEventListener('click', closeForm);
$('btnAddNotice').addEventListener('click', () => addNotice('', true));
$('loginBox').addEventListener('submit', login);
$('btnLogout').addEventListener('click', logout);
form.addEventListener('submit', save);

// 예배 날짜를 바꾸면 (직접 고치지 않은 경우) 다음주 날짜도 +7일로 따라감
form.elements.date.addEventListener('change', () => {
  if (!form.dataset.nextTouched) form.elements['next.date'].value = addDays(form.elements.date.value, 7);
});
form.elements['next.date'].addEventListener('input', () => { form.dataset.nextTouched = '1'; });

// 다른 탭에서 로그아웃했거나 세션이 만료된 경우
sb.auth.onAuthStateChange((event) => {
  if (event === 'SIGNED_OUT' && state.user) {
    setTimeout(() => { applySession(null).then(renderList); }, 0);
  }
});

load();
