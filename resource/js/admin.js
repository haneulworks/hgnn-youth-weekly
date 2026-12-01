/* =========================================================
   주보 관리 (sub/admin.html)
   - GitHub 모드: 토큰으로 GitHub API를 호출해 data/weekly.json 을 직접 커밋
   - 로컬 모드: 토큰이 없으면 화면에서 수정 후 weekly.json 다운로드
========================================================= */

const GH = {
  owner: 'haneulworks',
  repo: 'hgnn-youth-weekly',
  branch: 'main',
  path: 'data/weekly.json',
};
const TOKEN_KEY = 'hgnn-weekly-admin-token';

// 예배 순서 입력칸 (이 순서대로 JSON에 기록)
const ORDER_FIELDS = ['pray', 'social', 'sermon', 'offer', 'praise', 'commit', 'send'];
// 새 주보에 값이 비어 있어도 항상 기록하는 키 (기존 주보 형식과 동일)
const ORDER_REQUIRED = ['social', 'pray', 'offer', 'sermon'];
const NEXT_FIELDS = ['social', 'pray', 'offer'];

const state = {
  mode: 'loading', // 'github' | 'local' | 'error'
  data: null,      // { weeks: [...] }
  sha: null,       // GitHub 파일 sha
  editingDate: null, // 수정 중인 주보의 원래 날짜 (새 등록이면 null)
  dirty: false,    // 로컬 모드에서 다운로드 안 한 변경사항
  busy: false,
};

const $ = (id) => document.getElementById(id);
const form = $('weekForm');

/* =====================
   토큰
===================== */
function getToken() {
  try { return localStorage.getItem(TOKEN_KEY) || ''; } catch (e) { return ''; }
}
function setToken(v) {
  try { v ? localStorage.setItem(TOKEN_KEY, v) : localStorage.removeItem(TOKEN_KEY); } catch (e) {}
}

/* =====================
   UTF-8 <-> base64
===================== */
function b64ToText(b64) {
  const bin = atob(b64.replace(/\s/g, ''));
  const bytes = Uint8Array.from(bin, (c) => c.charCodeAt(0));
  return new TextDecoder('utf-8').decode(bytes);
}
function textToB64(text) {
  const bytes = new TextEncoder().encode(text);
  let bin = '';
  for (let i = 0; i < bytes.length; i += 0x8000) {
    bin += String.fromCharCode.apply(null, bytes.subarray(i, i + 0x8000));
  }
  return btoa(bin);
}

/* =====================
   GitHub API
===================== */
async function ghRequest(method, body) {
  const url = `https://api.github.com/repos/${GH.owner}/${GH.repo}/contents/${GH.path}` +
    (method === 'GET' ? `?ref=${GH.branch}&t=${Date.now()}` : '');
  const res = await fetch(url, {
    method,
    cache: 'no-store',
    headers: {
      Accept: 'application/vnd.github+json',
      Authorization: `Bearer ${getToken()}`,
      'X-GitHub-Api-Version': '2022-11-28',
      ...(body ? { 'Content-Type': 'application/json' } : {}),
    },
    body: body ? JSON.stringify(body) : undefined,
  });
  if (!res.ok) {
    let msg = '';
    try { msg = (await res.json()).message || ''; } catch (e) {}
    const err = new Error(ghErrorText(res.status, msg));
    err.status = res.status;
    throw err;
  }
  return res.json();
}

function ghErrorText(status, msg) {
  if (status === 401) return '토큰이 올바르지 않거나 만료되었습니다. 토큰을 다시 설정해 주세요.';
  if (status === 403) return `권한이 없습니다. 토큰에 Contents 쓰기 권한이 있는지 확인해 주세요. (${msg})`;
  if (status === 404) return '저장소나 파일을 찾을 수 없습니다. 토큰의 저장소 접근 범위를 확인해 주세요.';
  if (status === 409 || status === 422) return '다른 곳에서 먼저 수정되었습니다. 다시 시도해 주세요.';
  return `GitHub 오류 (${status}) ${msg}`;
}

async function ghLoad() {
  const file = await ghRequest('GET');
  const text = file.content ? b64ToText(file.content) : await (await fetch(file.download_url, { cache: 'no-store' })).text();
  return { data: JSON.parse(text), sha: file.sha };
}

/* =====================
   데이터 불러오기
===================== */
async function load() {
  setMode('loading');
  try {
    if (getToken()) {
      const { data, sha } = await ghLoad();
      state.data = data;
      state.sha = sha;
      setMode('github');
    } else {
      const res = await fetch('../data/weekly.json', { cache: 'no-store' });
      if (!res.ok) throw new Error(`weekly.json 을 불러오지 못했습니다 (${res.status})`);
      state.data = await res.json();
      setMode('local');
    }
  } catch (err) {
    console.error(err);
    state.data = state.data || { weeks: [] };
    setMode('error', err.message);
  }
  renderList();
}

function setMode(mode, errMsg) {
  state.mode = mode;
  const badge = $('modeBadge');
  const desc = $('modeDesc');
  badge.className = 'adm-badge';
  $('btnDownload').hidden = mode !== 'local';

  if (mode === 'loading') {
    badge.textContent = '불러오는 중…';
    desc.textContent = '';
  } else if (mode === 'github') {
    badge.classList.add('is-github');
    badge.textContent = 'GitHub 연결됨';
    desc.textContent = '저장하면 GitHub에 바로 반영되고, 1~2분 뒤 주보 사이트에 나타납니다.';
  } else if (mode === 'local') {
    badge.classList.add('is-local');
    badge.textContent = '로컬 모드';
    desc.textContent = 'GitHub에 연결되지 않았습니다. 화면에서 수정한 뒤 [weekly.json 다운로드]로 받은 파일을 data 폴더에 덮어써 주세요.';
  } else {
    badge.classList.add('is-error');
    badge.textContent = '연결 오류';
    desc.textContent = errMsg || '';
    $('tokenBox').hidden = false;
  }
}

/* =====================
   목록
===================== */
function sortedWeeks() {
  return [...state.data.weeks].sort((a, b) => (a.date < b.date ? 1 : a.date > b.date ? -1 : 0));
}

function renderList() {
  const ul = $('weekList');
  ul.innerHTML = '';
  const weeks = sortedWeeks();
  $('listCount').textContent = weeks.length ? `${weeks.length}개` : '';
  $('btnNew').disabled = state.mode === 'error' || state.mode === 'loading';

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
    main.href = `./view.html?date=${encodeURIComponent(w.date)}`;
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

    const btns = document.createElement('div');
    btns.className = 'adm-item-btns';
    btns.append(
      mkBtn('수정', 'adm-btn adm-btn-sm', () => openForm(w.date)),
      mkBtn('삭제', 'adm-btn adm-btn-sm adm-btn-danger', () => removeWeek(w.date)),
    );

    li.append(main, btns);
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
  state.editingDate = date || null;
  form.reset();
  form.querySelectorAll('.is-invalid').forEach((el) => el.classList.remove('is-invalid'));

  let w;
  if (date) {
    w = state.data.weeks.find((x) => x.date === date);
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
  const last = sortedWeeks()[0];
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

// 폼 값 → 주보 객체 (기존 주보의 다른 키는 그대로 보존)
function readForm(original) {
  const f = form.elements;
  const v = (name) => f[name].value.trim();
  const date = v('date');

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

  // 키 순서를 기존 JSON 형식과 맞춤
  return {
    ...(original || {}),
    _comment: original && original.date === date && original._comment
      ? original._comment
      : `${koDate(date, false)} 주보`,
    date,
    title: v('title'),
    preacher: v('preacher'),
    verse: f.verse.value.replace(/\r\n/g, '\n').trim(),
    bible: v('bible'),
    order,
    notice,
    next: { ...((original && original.next) || {}), date: v('next.date'), members },
  };
}

function validate() {
  const f = form.elements;
  let firstBad = null;
  form.querySelectorAll('.is-invalid').forEach((el) => el.classList.remove('is-invalid'));
  const bad = (el, msg) => { el.classList.add('is-invalid'); if (!firstBad) { firstBad = el; toast(msg, true); } };

  const date = f.date.value;
  if (!/^\d{4}-\d{2}-\d{2}$/.test(date)) bad(f.date, '예배 날짜를 입력해 주세요.');
  else if (date !== state.editingDate && state.data.weeks.some((w) => w.date === date)) {
    bad(f.date, `${fmtDate(date)} 주보가 이미 있습니다. 목록에서 수정해 주세요.`);
  }
  if (!f.title.value.trim()) bad(f.title, '설교 제목을 입력해 주세요.');

  if (firstBad) firstBad.focus();
  return !firstBad;
}

/* =====================
   저장 / 삭제
===================== */
// mutate(data) 는 data 를 바꾸고 커밋 메시지를 돌려줌
async function commit(mutate) {
  if (state.mode === 'github') {
    // 저장 직전에 최신 파일을 다시 받아서 그 위에 변경을 적용 (덮어쓰기 방지)
    const fresh = await ghLoad();
    const message = mutate(fresh.data);
    sortWeeks(fresh.data);
    const res = await ghRequest('PUT', {
      message,
      content: textToB64(serialize(fresh.data)),
      sha: fresh.sha,
      branch: GH.branch,
    });
    state.data = fresh.data;
    state.sha = res.content.sha;
    return 'GitHub에 저장했습니다. 1~2분 뒤 사이트에 반영됩니다.';
  }
  mutate(state.data);
  sortWeeks(state.data);
  state.dirty = true;
  $('btnDownload').classList.add('adm-btn-primary');
  return '변경했습니다. [weekly.json 다운로드]로 파일을 받아 반영해 주세요.';
}

async function save(e) {
  e.preventDefault();
  if (state.busy || !validate()) return;

  const original = state.editingDate ? state.data.weeks.find((w) => w.date === state.editingDate) : null;
  const week = readForm(original);
  const editingDate = state.editingDate;

  await run($('btnSave'), async () => {
    const msg = await commit((data) => {
      if (editingDate) {
        const idx = data.weeks.findIndex((w) => w.date === editingDate);
        if (idx < 0) throw new Error('수정하려는 주보가 그 사이 삭제되었습니다.');
        if (week.date !== editingDate && data.weeks.some((w) => w.date === week.date)) {
          throw new Error(`${fmtDate(week.date)} 주보가 이미 있습니다.`);
        }
        data.weeks[idx] = week;
        return `${koDate(week.date)} 주보 수정`;
      }
      if (data.weeks.some((w) => w.date === week.date)) {
        throw new Error(`${fmtDate(week.date)} 주보가 그 사이 먼저 등록되었습니다.`);
      }
      data.weeks.push(week);
      return `${koDate(week.date)} 주보 등록`;
    });
    closeForm();
    renderList();
    toast(msg);
  });
}

async function removeWeek(date) {
  const w = state.data.weeks.find((x) => x.date === date);
  if (!w || state.busy) return;
  if (!confirm(`${fmtDate(date)} "${w.title || ''}" 주보를 삭제할까요?\n삭제하면 주보 사이트에서도 사라집니다.`)) return;

  await run(null, async () => {
    const msg = await commit((data) => {
      const before = data.weeks.length;
      data.weeks = data.weeks.filter((x) => x.date !== date);
      if (data.weeks.length === before) throw new Error('이미 삭제된 주보입니다.');
      return `${koDate(date)} 주보 삭제`;
    });
    renderList();
    toast(msg.replace('저장했습니다', '삭제했습니다'));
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
    if (err.status === 401) setMode('error', err.message);
  } finally {
    state.busy = false;
    if (btn) { btn.disabled = false; btn.textContent = label; }
    document.querySelectorAll('.adm-item-btns .adm-btn').forEach((b) => { b.disabled = false; });
  }
}

function sortWeeks(data) {
  data.weeks.sort((a, b) => (a.date < b.date ? 1 : a.date > b.date ? -1 : 0));
}

function serialize(data) {
  return JSON.stringify(data, null, '\t') + '\n';
}

function download() {
  sortWeeks(state.data);
  const blob = new Blob([serialize(state.data)], { type: 'application/json' });
  const a = document.createElement('a');
  a.href = URL.createObjectURL(blob);
  a.download = 'weekly.json';
  a.click();
  setTimeout(() => URL.revokeObjectURL(a.href), 1000);
  state.dirty = false;
  $('btnDownload').classList.remove('adm-btn-primary');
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
// pad=false → "2026년 1월 11일" (weekly.json 의 _comment 형식)
function koDate(s, pad = true) {
  const [y, m, d] = (s || '').split('-');
  const p = (n) => (pad ? n : String(Number(n)));
  return `${y}년 ${p(m)}월 ${p(d)}일`;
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
$('btnDownload').addEventListener('click', download);
form.addEventListener('submit', save);

// 예배 날짜를 바꾸면 (직접 고치지 않은 경우) 다음주 날짜도 +7일로 따라감
form.elements.date.addEventListener('change', () => {
  if (!form.dataset.nextTouched) form.elements['next.date'].value = addDays(form.elements.date.value, 7);
});
form.elements['next.date'].addEventListener('input', () => { form.dataset.nextTouched = '1'; });

$('btnToken').addEventListener('click', () => {
  const box = $('tokenBox');
  box.hidden = !box.hidden;
  if (!box.hidden) $('tokenInput').focus();
});
$('btnTokenSave').addEventListener('click', () => {
  const v = $('tokenInput').value.trim();
  if (!v) { toast('토큰을 입력해 주세요.', true); return; }
  setToken(v);
  $('tokenInput').value = '';
  $('tokenBox').hidden = true;
  load();
});
$('btnTokenClear').addEventListener('click', () => {
  setToken('');
  $('tokenInput').value = '';
  $('tokenBox').hidden = true;
  toast('토큰을 삭제했습니다.');
  load();
});

window.addEventListener('beforeunload', (e) => {
  if (state.dirty) { e.preventDefault(); e.returnValue = ''; }
});

load();
