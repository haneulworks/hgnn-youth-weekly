# Supabase 설정

주보 데이터는 Supabase(PostgreSQL)의 `weeks` 테이블에 저장됩니다.
사이트는 GitHub Pages 그대로이고, 브라우저가 Supabase에서 직접 데이터를 읽습니다.

## 처음 설정 (한 번만)

1. **프로젝트 만들기**: [supabase.com](https://supabase.com)에서 New project를 만듭니다. Region은 `Northeast Asia (Seoul)`을 권장합니다.
2. **테이블 만들기**: SQL Editor에 [schema.sql](schema.sql)을 붙여넣고 Run을 누릅니다.
3. **기존 주보 옮기기**: SQL Editor에 [seed.sql](seed.sql)을 붙여넣고 Run을 누릅니다. 마지막 줄에 주보 개수가 나오면 성공입니다.
4. **관리자 계정 만들기**
   - Authentication → Users → **Add user → Create new user**에서 이메일과 비밀번호를 입력하고, **Auto Confirm User**를 체크합니다.
   - SQL Editor에서 아래를 실행해 관리자로 등록합니다.
     ```sql
     insert into public.admins (user_id)
     select id from auth.users where email = '관리자이메일@example.com';
     ```
5. **회원가입 막기**: Authentication → Sign In / Providers에서 **Allow new users to sign up**을 끕니다.
   관리자 목록(`admins`)으로 이미 막혀 있지만, 불필요한 계정이 생기지 않게 끄는 것을 권장합니다.
6. **사이트에 키 넣기**: Project Settings → API(또는 API Keys)에서 아래 두 값을 복사해
   [resource/js/db.js](../resource/js/db.js) 위쪽에 붙여넣습니다.
   - Project URL → `SUPABASE_URL`
   - `anon` / `publishable` 키 → `SUPABASE_ANON_KEY`
   - ⚠️ `service_role` / `secret` 키는 **절대** 넣지 마세요. 이 키는 모든 권한을 우회합니다.

## 관리자 추가 / 삭제

- 추가: 4번과 같은 방법으로 계정을 만들고 `admins`에 넣습니다.
- 삭제: `delete from public.admins where user_id = (select id from auth.users where email = '...');`

## 무료 플랜 참고

무료 프로젝트는 **7일 동안 요청이 없으면 일시정지**됩니다. 주보는 매주 열람되므로 보통 문제없지만,
방학 등으로 오래 쉬면 대시보드에서 Restore를 눌러 다시 켜야 합니다.
