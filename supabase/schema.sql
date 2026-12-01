-- =========================================================
-- 청소년부 주보 DB 스키마
-- Supabase 대시보드 → SQL Editor 에 통째로 붙여넣고 Run
-- (여러 번 실행해도 안전하도록 작성됨)
-- =========================================================

-- ---------------------------------------------------------
-- 1. 주보 테이블
-- ---------------------------------------------------------
create table if not exists public.weeks (
  date          date primary key,                 -- 예배 날짜 (주보 1개 = 날짜 1개)
  title         text not null default '',         -- 설교 제목
  preacher      text not null default '',         -- 설교자
  verse         text not null default '',         -- 말씀 본문 (줄바꿈 포함)
  bible         text not null default '',         -- 성경 구절 (예: 말라기 4장 1-2절)
  worship_order jsonb not null default '{}',      -- 예배 순서 {pray, social, sermon, offer, praise, commit, send}
  notice        text[] not null default '{}',     -- 청소년부 소식 (순서대로)
  next_date     date,                             -- 다음주 날짜
  next_members  jsonb not null default '{}',      -- 다음주 예배 위원 {social, pray, offer}
  created_at    timestamptz not null default now(),
  updated_at    timestamptz not null default now()
);

-- 수정할 때마다 updated_at 자동 갱신
create or replace function public.touch_updated_at()
returns trigger language plpgsql as $$
begin
  new.updated_at := now();
  return new;
end;
$$;

drop trigger if exists weeks_touch_updated_at on public.weeks;
create trigger weeks_touch_updated_at
  before update on public.weeks
  for each row execute function public.touch_updated_at();

-- ---------------------------------------------------------
-- 2. 관리자 목록
--    로그인한 사람 중 이 테이블에 있는 사람만 주보를 쓸 수 있음
-- ---------------------------------------------------------
create table if not exists public.admins (
  user_id    uuid primary key references auth.users (id) on delete cascade,
  created_at timestamptz not null default now()
);

-- 브라우저에서는 admins 테이블을 직접 읽거나 쓸 수 없음 (정책 없음 = 전부 차단)
alter table public.admins enable row level security;

-- 지금 로그인한 사람이 관리자인지 (RLS 정책과 관리 페이지에서 사용)
create or replace function public.is_admin()
returns boolean
language sql
stable
security definer
set search_path = ''
as $$
  select exists (select 1 from public.admins where user_id = auth.uid());
$$;

revoke all on function public.is_admin() from public;
grant execute on function public.is_admin() to anon, authenticated;

-- ---------------------------------------------------------
-- 3. 주보 권한 (RLS)
--    읽기: 누구나 / 쓰기·수정·삭제: 관리자만
-- ---------------------------------------------------------
alter table public.weeks enable row level security;

-- 테이블 접근 권한 (실제로 어떤 행을 쓸 수 있는지는 아래 RLS 정책이 결정)
grant select on public.weeks to anon, authenticated;
grant insert, update, delete on public.weeks to authenticated;
revoke all on public.admins from anon, authenticated;

drop policy if exists "주보는 누구나 읽기" on public.weeks;
create policy "주보는 누구나 읽기"
  on public.weeks for select
  to anon, authenticated
  using (true);

drop policy if exists "관리자만 등록" on public.weeks;
create policy "관리자만 등록"
  on public.weeks for insert
  to authenticated
  with check ((select public.is_admin()));

drop policy if exists "관리자만 수정" on public.weeks;
create policy "관리자만 수정"
  on public.weeks for update
  to authenticated
  using ((select public.is_admin()))
  with check ((select public.is_admin()));

drop policy if exists "관리자만 삭제" on public.weeks;
create policy "관리자만 삭제"
  on public.weeks for delete
  to authenticated
  using ((select public.is_admin()));
