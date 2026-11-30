# 멘토링 예약 설정 안내

`/mentoring/mentors`(멘토 소개), `/mentoring/schedule`(일정 예약), `/mentoring/admin`(멘토 관리), `/mentoring/request/[링크]`(신청 상태)를 실제로 운영하려면 아래 세 가지를 연결합니다.
키가 없으면 개발 중(`npm run dev`)에는 `.data/mentoring.json` 임시 저장소로 동작하고, 운영에서는 "준비 중" 안내가 나옵니다.

## 1. Supabase (예약 저장)

1. https://supabase.com 에서 프로젝트를 만듭니다. (지역: Northeast Asia (Seoul) 권장)
2. **SQL Editor**에서 `supabase/schema.sql` 내용을 붙여 넣고 실행합니다.
   - 표 두 개(`availability` 멘토 가능 시간, `bookings` 신청)가 만들어지고, 12/4·8·15·16·18의 14~18시가 열립니다.
3. **Project Settings → API**에서 두 값을 복사합니다.
   - Project URL → `SUPABASE_URL`
   - `service_role` 키 → `SUPABASE_SERVICE_ROLE_KEY` (서버 전용 비밀 키. 브라우저나 코드에 넣지 마세요)

## 2. Resend (이메일 알림)

1. https://resend.com 에서 계정을 만들고 **Domains**에 `onairplanet.com`을 추가한 뒤, 안내하는 DNS 레코드를 도메인 관리 화면에 등록해 인증합니다.
2. **API Keys**에서 키를 만듭니다 → `RESEND_API_KEY`
3. 보내는 주소를 정합니다 → `MAIL_FROM` 예: `온에어플래닛 멘토링 <mentoring@onairplanet.com>`
4. (선택) 새 신청 알림을 받을 주소 → `MENTOR_EMAIL` (기본값 ceo@onairplanet.com)

키가 없으면 메일은 보내지 않고 서버 로그에만 남습니다. 예약 자체는 동작합니다.

## 3. 멘토 관리 비밀번호

- `ADMIN_PASSWORD`: `/mentoring/admin` 로그인 비밀번호 (길고 추측하기 어렵게)
- `ADMIN_SECRET`: 로그인 쿠키 서명용 임의의 긴 문자열 (예: 비밀번호 생성기로 만든 40자)

## 환경 변수 등록

- **운영**: Vercel → 프로젝트 `mentor-park-site` → Settings → Environment Variables에 위 값을 Production으로 등록한 뒤 다시 배포합니다.
- **개발**: 프로젝트 루트에 `.env.local` 파일을 만들어 같은 값을 넣습니다. (`.env*.local`은 git에 올라가지 않습니다)

```
SUPABASE_URL=https://xxxx.supabase.co
SUPABASE_SERVICE_ROLE_KEY=...
RESEND_API_KEY=re_...
MAIL_FROM=온에어플래닛 멘토링 <mentoring@onairplanet.com>
MENTOR_EMAIL=ceo@onairplanet.com
ADMIN_PASSWORD=...
ADMIN_SECRET=...
SITE_URL=https://onairplanet.com
```

## 멘토 추가

`src/content/mentors.ts`의 `mentors` 배열에 항목을 하나 더 넣습니다. `slug`(영문, 바꾸지 않는 고유 이름), 이름, 직함, 사진(`public/mentoring/`), 알림 받을 이메일, 소개를 적으면 멘토 소개와 일정 예약, 관리 화면에 함께 나타납니다. 예약 데이터는 멘토별로 따로 저장됩니다.

## 운영 흐름

1. 멘토가 `/mentoring/admin`에서 멘토를 고르고 가능한 날짜·시간 칸을 엽니다.
2. 멘티가 `/mentoring/schedule`에서 멘토와 칸을 골라 매칭 신청 → 멘토에게 메일, 멘티에게 접수 메일과 확인 링크
3. 멘토가 관리 화면에서 **확정** 또는 **거절** → 멘티에게 메일
4. 확정된 칸은 공개 달력에 "예약 완료"로 표시되고, 거절되면 다시 열립니다.
