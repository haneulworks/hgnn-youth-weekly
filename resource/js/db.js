/* =========================================================
   Supabase 연결 설정 + 주보 불러오기 (모든 페이지 공통)
   - 아래 두 값은 Supabase 대시보드 → Project Settings → API 에서 복사
   - anon(publishable) 키는 공개되어도 괜찮은 키입니다.
     쓰기 권한은 DB 의 RLS 정책(관리자만)으로 막혀 있습니다.
   - service_role(secret) 키는 절대 여기에 넣지 마세요.
========================================================= */
const SUPABASE_URL = 'https://bzdlyfjumnalkxruvgvl.supabase.co';
const SUPABASE_ANON_KEY = 'sb_publishable_wA-eJ6iD1qz97xVnwvt3Ww_tNmhKK1o';

const WEEK_COLUMNS = 'date,title,preacher,verse,bible,worship_order,notice,next_date,next_members';

/* =====================
   DB 행 <-> 화면용 주보 객체
   (화면 코드는 예전 weekly.json 과 같은 모양을 그대로 사용)
===================== */
function rowToWeek(r) {
  return {
    date: r.date,
    title: r.title || '',
    preacher: r.preacher || '',
    verse: r.verse || '',
    bible: r.bible || '',
    order: r.worship_order || {},
    notice: r.notice || [],
    next: { date: r.next_date || '', members: r.next_members || {} },
  };
}

function weekToRow(w) {
  return {
    date: w.date,
    title: w.title || '',
    preacher: w.preacher || '',
    verse: w.verse || '',
    bible: w.bible || '',
    worship_order: w.order || {},
    notice: w.notice || [],
    next_date: (w.next && w.next.date) || null,
    next_members: (w.next && w.next.members) || {},
  };
}

/* =====================
   읽기 전용 조회 (공개 페이지용, 라이브러리 없이 REST 호출)
===================== */
async function dbSelectWeeks(query) {
  const res = await fetch(`${SUPABASE_URL}/rest/v1/weeks?${query}`, {
    headers: { apikey: SUPABASE_ANON_KEY },
    cache: 'no-store',
  });
  if (!res.ok) throw new Error(`주보를 불러오지 못했습니다 (${res.status})`);
  return (await res.json()).map(rowToWeek);
}

// 가장 최근 주보 1개
function fetchLatestWeek() {
  return dbSelectWeeks(`select=${WEEK_COLUMNS}&order=date.desc&limit=1`).then((r) => r[0] || null);
}

// 특정 날짜 주보 1개
function fetchWeek(date) {
  return dbSelectWeeks(`select=${WEEK_COLUMNS}&date=eq.${encodeURIComponent(date)}`).then((r) => r[0] || null);
}

// 지난 주보 목록 (날짜, 제목만)
function fetchWeekList() {
  return dbSelectWeeks('select=date,title&order=date.desc');
}
