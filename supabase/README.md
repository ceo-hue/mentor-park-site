# 멘토링 예약 설정 안내

`/mentoring/mentors`(멘토 소개), `/mentoring/schedule`(일정 예약), `/mentoring/admin`(멘토 관리), `/mentoring/request/[링크]`(신청 상태)를 운영할 때 필요한 설정입니다.
키가 없으면 개발 중(`npm run dev`)에는 `.data/mentoring.json` 임시 저장소로 동작하고, 운영에서는 "준비 중" 안내가 나옵니다.

## 1. Supabase (예약 저장)

1. https://supabase.com 에서 프로젝트를 만듭니다. (지역: Northeast Asia (Seoul) 권장)
2. 새 프로젝트의 **SQL Editor**에서 `supabase/schema.sql`, `supabase/mentor_schedule_passwords.sql`, `supabase/mentor_login.sql`, `supabase/mentor_meeting_modes.sql`, `supabase/mentor_meeting_details.sql`, `supabase/mentor_proposals.sql`, `supabase/mentor_projects.sql`, `supabase/mentor_project_roster.sql`, `supabase/mentor_project_mail.sql`, `supabase/mentor_availability_save.sql`, `supabase/mentor_participant_materials.sql`, `supabase/mentor_project_managers.sql`, `supabase/mentor_project_mail_password.sql`, `supabase/mentor_booking_final_notice.sql`, `supabase/mentor_booking_mail_log.sql`, `supabase/mentor_group_mentoring.sql`, `supabase/mentor_group_round_limit.sql`, `supabase/mentor_contacts.sql`, `supabase/mentor_contacts_card.sql`, `supabase/mentor_offers.sql`, `supabase/mentor_crm_sales.sql`, `supabase/mentor_pmf_network.sql`, `supabase/mentor_mail_queue.sql`, `supabase/mentor_profiles.sql`, `supabase/mentor_companies.sql`, `supabase/mentor_project_join.sql`, `supabase/mentor_documents.sql`, `supabase/site_admin.sql`을 차례대로 실행합니다.
   - `schema.sql`은 가능 시간과 신청을 저장할 표를 만들고 초기 시간대를 엽니다.
   - 기존 예약 시스템에는 필요한 비밀번호 및 로그인 마이그레이션을 적용합니다. 이전 이메일 로그인용 SQL을 실행했다면 현재 `mentor_login.sql`도 실행합니다.
   - 기존 예약 시스템에도 `supabase/mentor_meeting_modes.sql`을 적용하면 시간대별 대면·비대면 선택과 신청 방식 저장을 사용할 수 있습니다.
   - `supabase/mentor_meeting_details.sql`은 멘토 관리에서 등록하는 대면 장소·비대면 접속 링크 표와 신청별 장소·링크 열을 추가합니다.
   - `supabase/mentor_proposals.sql`은 멘티가 원하는 시간을 제안하는 역제안 표를 만듭니다.
   - `supabase/mentor_projects.sql`은 프로젝트(시트·비밀번호·팀당 회차)와 시간·예약의 프로젝트/회차 열을 추가합니다.
   - `supabase/mentor_project_roster.sql`은 프로젝트에 참가자 명단·회차 계획·즉시 확정 설정 열을 추가합니다.
   - `supabase/mentor_project_mail.sql`은 프로젝트별로 고친 메일 문구를 저장하는 열을 추가합니다.
   - 기존 운영 환경에서는 새 앱 버전을 배포하기 전에 `supabase/mentor_availability_save.sql`을 실행합니다. 시간 편성 변경을 한 번에 저장하는 함수를 추가합니다.
   - 프로젝트의 참가자 메모와 자료를 사용하려면 `supabase/mentor_participant_materials.sql`도 실행합니다. 회사명은 기존 참가자 명단에 선택 항목으로 저장됩니다.
   - 회차마다 참가자와 공유하는 멘토링 일지를 쓰려면 `supabase/mentor_session_logs.sql`도 실행합니다. 멘토만 보는 멘토 메모와는 표가 따로입니다.
     회원의 일지는 탈퇴할 때까지 보관합니다. 탈퇴나 일지 삭제 요청을 확인하면 가입 이메일로 그 사람의 일지만 지웁니다:
     `delete from mentor_session_logs where participant_key = encode(sha256(convert_to(lower('가입 이메일'), 'UTF8')), 'hex');`
   - 기관 담당자에게 진행 현황 보고서를 보내려면 `supabase/mentor_project_managers.sql`도 실행합니다.
   - 멘토링 관리의 고객 탭(거래처·멘티 기업)에 만난 곳·주요 특징·기록·태그를 저장하려면 `supabase/mentor_contacts.sql`도 실행합니다.
   - 고객 탭의 제안서(일정 제안 + 멘토 프로필 탭)를 저장하려면 `supabase/mentor_offers.sql`도 실행합니다.
   - 일정 탭에서 일정 최종 확인 안내를 보냈는지 기록하려면 `supabase/mentor_booking_final_notice.sql`도 실행합니다.
   - 예약마다 멘티에게 보낸 메일(신청 접수·확정·최종 확인·추가 안내·취소 등)을 기록하려면 `supabase/mentor_booking_mail_log.sql`도 실행합니다. 실행 전에는 메일은 그대로 나가고 기록만 남지 않습니다.
   - 프로젝트에서 그룹 멘토링(그룹 A·B… 정원별 신청, 그룹별 담당 멘토, 세션형·팀형)을 쓰려면 `supabase/mentor_group_mentoring.sql`도 실행합니다. 실행 전에는 1:1 회차 예약만 쓸 수 있습니다. 회차별 그룹(팀 + 회차 시간대 그룹)을 쓰려면 이어서 `supabase/mentor_group_round_limit.sql`도 실행합니다.
   - 고객 탭의 영업 보드(기관 영업 카드)와 고객별 다음 연락일을 쓰려면 `supabase/mentor_crm_sales.sql`도 실행합니다. 실행 전에는 영업 보드가 비어 있고 다음 연락일을 저장할 수 없습니다.
   - 멘토·멘티끼리 PMF 인터뷰를 요청하는 PMF 네트워크(/mentoring/pmf)를 쓰려면 `supabase/mentor_pmf_network.sql`도 실행합니다.
   - 메일 예약 발송과 멘토링 전날 알림을 쓰려면 `supabase/mentor_mail_queue.sql`도 실행합니다. 이 SQL이 5분마다 사이트의 `/api/mentoring/mail-tick`을 부르는 예약 작업(pg_cron)도 함께 만듭니다. 사이트 주소가 onairplanet.com이 아니면 SQL 끝의 주소를 바꿔 주세요.
   - 시트 비밀번호를 안내 메일에 자동으로 넣으려면 `supabase/mentor_project_mail_password.sql`도 실행합니다. 비밀번호는 서버 비밀값으로 암호화해 저장합니다.
   - 멘토링 관리의 **프로필** 탭에서 멘토 프로필(이름·사진·경력·활동 이력)을 고치려면 `supabase/mentor_profiles.sql`을 실행합니다. 실행 전에는 사이트 코드에 적힌 프로필이 그대로 보입니다.
   - 기업 화면(/mentoring/company)에서 기업이 기업 정보를 직접 고치려면 `supabase/mentor_companies.sql`을 실행합니다. 로그인 링크 발송 간격은 `mentor_pmf_network.sql`의 표를 함께 씁니다.
   - 설정 탭에 보낼 서류를 올려 두고 고객 탭에서 서류 메일로 보내려면 `supabase/mentor_documents.sql`을 실행합니다.
   - 자료함을 개인자료·멘토 콘텐츠로 나누려면 그다음에 `supabase/mentor_documents_kind.sql`을 실행합니다.
   - 프로젝트마다 참가 방식(명단 전용·공개 참가)을 정하려면 `supabase/mentor_project_join.sql`을 실행합니다. 공개 참가 프로젝트는 신청한 사람을 참가자 명단에 자동으로 넣습니다.
   - 고객 탭에서 고객 이메일을 바꾸려면 `supabase/mentor_contacts_old_emails.sql`을 실행합니다. 예전 주소로 모인 명단·예약·문의 기록도 같은 고객으로 이어집니다.
   - 일정 탭 달력에 강의·중요한 일정을 적어 두는 '개인 일정' 시트를 쓰려면 `supabase/mentor_personal_events.sql`을 실행합니다. 멘토만 보고, 고객 예약 화면에는 보이지 않습니다.
   - 개인 일정에 '멘토링' 구분을 쓰고 구분을 여러 개(예: 강의 + 멘토링) 고르려면 `supabase/mentor_personal_events_kinds.sql`을 이어서 실행합니다.
   - 스마트폰 알림(새 신청·문의)을 받으려면 `supabase/mentor_push_subscriptions.sql`을 실행하고, 환경 변수 `VAPID_PUBLIC_KEY`·`VAPID_PRIVATE_KEY`를 등록합니다. 멘토는 **설정 → 앱·알림·캘린더**에서 알림을 켭니다.
   - 멘토 일정을 아이폰·구글 캘린더에 자동으로 띄우려면 `supabase/mentor_calendar_feeds.sql`을 실행합니다. 멘토는 **설정 → 앱·알림·캘린더 → 캘린더 연동**에서 켭니다.
   - 한 시간에 여러 명(최대 10명)이 함께 신청하는 **동시 신청**을 쓰려면 새 앱 버전을 배포하기 전에 `supabase/mentor_slot_capacity.sql`을 실행합니다. 멘토는 일정 탭에서 시간 칸마다 '동시 신청'을 체크하고 인원을 고릅니다. 실행 전에는 모든 칸이 예전처럼 1:1입니다.
   - 한 시간을 30분×2 · 20분×3 · 15분×4로 나눠 한 사람씩 받는 **1:1 시간 나누기**를 쓰려면 새 앱 버전을 배포하기 전에 `supabase/mentor_slot_split.sql`을 실행합니다 (`mentor_slot_capacity.sql` 다음). 멘토는 일정 탭에서 시간 칸마다 '진행'을 1:1 · 1:1 나누기 · 그룹(동시 진행) 중에서 고릅니다.
   - 일정 탭에서 시간마다 **대면 장소**를 고르려면 새 앱 버전을 배포하기 전에 `supabase/mentor_slot_place.sql`을 실행합니다 (`mentor_slot_split.sql` 다음). 장소를 정한 시간은 참가자가 고르지 않고 그 장소로 안내받습니다.
   - 정부지원사업 자동 갱신을 운영하려면 `supabase/support_feed.sql`을 실행하고 Vercel에 저장소 설정과 예약 호출용 `CRON_SECRET`을 등록합니다. 기업마당은 `BIZINFO_API_KEY`, K-Startup은 `KSTARTUP_API_KEY`를 설정한 경우에 각각 수집합니다.
   - 사회적기업 통합사업관리시스템, 여성기업종합정보포털, 한국여성벤처협회, 장애인기업종합지원센터의 공개 목록은 별도 API 키 없이 확인할 수 있으며, `SUPPORT_PUBLIC_FEEDS=on`일 때만 수집합니다. 기관별로 목록에서 최대 8건의 상세 본문을 확인하며 기간이 불분명하거나 이미지·첨부파일에만 표시된 공고는 건너뜁니다. 사이트 관리자에서 기관별 건수와 오류를 확인할 수 있습니다.
   - Claude 공고 요약을 쓰려면 Vercel의 서버 환경 변수에 `ANTHROPIC_API_KEY`와 예약 호출 인증용 `CRON_SECRET`을 설정합니다. 공고 자동 분석은 비용 계산을 위해 `claude-haiku-5-5`를 고정 사용합니다. Claude 키를 설정하고 예약 인증값을 빠뜨리면 무단 과금을 막기 위해 자동 수집 요청을 거부합니다.
   - 매일 한국 시간 오전 6시에 `/api/cron/support`가 실행됩니다. 수집 API의 공고명, 본문(최대 5,000자), 대상(최대 1,200자)을 사용합니다. 기업마당 공식 공고에서 모집 공고문과 지침을 우선해 PDF·HWP·HWPX를 최대 3개, 파일당 10MB까지 읽습니다. 문서별 첫 60쪽 중 공고당 주요 12쪽, 12,500자를 선별합니다. 텍스트가 적은 페이지는 최대 3쪽까지 이미지 판독을 요청합니다. 암호화된 파일, ZIP 묶음, 서식, 동의서는 분석 대상에서 빠질 수 있습니다. 첨부 내용이 바뀌면 다시 분석하며 근거 보기는 파일 해시와 쪽수를 확인해 이미지를 표시합니다. 한글 쪽수는 미리보기 기준입니다. 원문은 기존 `support_feed`에 먼저 저장하고 신규·변경 공고와 미완료 건만 Claude에 전송합니다. 별도 테이블은 필요 없습니다.
   - 사이트 관리 → 지원사업 AI (`/mentoring/site?tab=support-ai`)에서 일별·월별 사용량과 남은 예산을 확인합니다. 기존 `support_feed.data.usage`에 한국 시간 기준 날짜별로 저장합니다. 월 한도 30,000원은 공고 분석과 스캔 판독에 적용하며 일반 검색, 세금, 서버 비용은 제외합니다. 환산 기준은 1달러당 1,500원, 입력·출력 100만 토큰당 각각 0.10·0.50달러입니다. 요금이 바뀌면 `src/lib/support/grant-budget.ts`와 화면 설명을 같이 갱신합니다.
   - 실행 전 최대 예상액을 예약하고 응답의 usage에 따라 정산합니다. 요청 시간 초과나 비정상 종료 시 미확인 금액은 재사용하지 않습니다. 예산이 부족하면 대기 후 다음 달에 재시도합니다. API 계정 전체 청구액과는 다를 수 있습니다.
   - 실행 결과는 `support_feed.data.report.claude`에서 확인합니다. `count`는 처리 건수, `pending`은 다음 수집 때 재시도할 건수, `rejected`는 근거가 부족한 항목 또는 응답 오류가 있는 공고 수입니다. 검증되지 않은 문구는 카드에서 제외합니다. `missing key`는 Claude 키 미설정, `HTTP 429`는 호출 한도 초과를 뜻합니다.
   - 커뮤니티 글과 댓글, 사진과 영상을 저장하려면 `supabase/talk.sql`을 실행합니다. 표와 비공개 저장 상자 `talk`를 함께 만듭니다. 실행 전에는 글을 올릴 수 없습니다.
   - PMF 쇼룸(아이디어 상세페이지·경험 응답)을 쓰려면 `supabase/pmf_showroom.sql`을 실행합니다.
   - 지원사업 검색창에 어떤 말이 적혔고 몇 건이 나왔는지 보려면 `supabase/support_searches.sql`을 실행합니다. 검색어, 결과 수, 횟수만 날짜별로 90일 동안 두고 누가 찾았는지는 남기지 않습니다. 사이트 관리 → 지원사업 AI 아래의 "못 찾은 말"에 나온 줄임말은 `scripts/support-names.json`에 적습니다. 실행 전에는 기록만 남지 않고 검색은 그대로 됩니다.
   - 지원사업, 투자사, 프로그램, 커뮤니티, 멘토의 조회수를 보이려면 `supabase/content_views.sql`을 실행합니다. 같은 브라우저가 같은 날 다시 연 것은 세지 않고, 누가 열었는지는 남기지 않습니다. 실행 전에는 조회수만 보이지 않습니다.
   - 사이트 관리(/mentoring/site: 현황판·트래픽·멘토·행사·기업)의 방문 기록과 멘토·행사 공개 설정을 쓰려면 `supabase/site_admin.sql`을 실행합니다. 실행 전에는 트래픽이 비어 있고 공개 설정을 저장할 수 없습니다. 사이트 관리에는 관리자 비밀번호 또는 사이트 관리자 멘토(기본 박용근 · 이경선 멘토, 환경 변수 `SITE_ADMIN_MENTORS`로 더함)로 들어갑니다.
   - 멘토 카드의 멘토링 요청과 사이트의 프로젝트 문의를 저장하려면 `supabase/mentor_inquiries.sql`을 실행합니다 (예전에 실행했어도 다시 실행하면 새 열이 더해집니다). 멘토는 **멘토링 관리 → 문의**에서 확인하고 상태와 메모를 관리합니다.
3. **Project Settings → API**에서 두 값을 복사합니다.
   - Project URL → `SUPABASE_URL`
   - `service_role` 키 → `SUPABASE_SERVICE_ROLE_KEY` (서버 전용 비밀 키. 브라우저나 코드에 넣지 마세요)

## 2. Resend (이메일 알림)

1. https://resend.com 에서 계정을 만들고 **Domains**에 `onairplanet.com`을 추가한 뒤, 안내하는 DNS 레코드를 도메인 관리 화면에 등록해 인증합니다.
2. **API Keys**에서 키를 만듭니다 → `RESEND_API_KEY`
3. 보내는 주소를 정합니다 → `MAIL_FROM` 예: `온에어플래닛 멘토링 <mentoring@onairplanet.com>`
4. (선택) 기본 멘토가 새 신청 알림을 받을 주소 → `MENTOR_EMAIL` (기본값 ceo@onairplanet.com)

`RESEND_API_KEY`와 `MAIL_FROM`은 예약 알림 발송에 사용합니다.

## 3. 멘토 로그인과 관리자 로그인

- `MENTOR_LOGIN_PASSWORD_PARK_YONGGEUN`에는 박용근 멘토가 관리 화면에 로그인할 비밀번호를 설정합니다. 다른 멘토는 `MENTOR_LOGIN_PASSWORD_` 뒤에 slug를 대문자로 적고 하이픈을 밑줄로 바꿉니다.
- `MENTOR_LOGIN_SECRET`에는 멘토 로그인 쿠키에 서명할 임의의 긴 문자열을 등록합니다. 이 값이 없으면 `ADMIN_SECRET`을 사용합니다.
- `SITE_URL`에는 예약 알림 이메일에 넣을 사이트 주소를 등록합니다.
- `ADMIN_PASSWORD`를 등록하면 `/mentoring/admin`의 **관리자 로그인**에서 모든 멘토를 관리할 수 있습니다.
- 로그인에 15분 이내에 5회 실패하면 해당 멘토의 추가 시도를 잠시 제한합니다. 로그인한 멘토는 자신의 신청, 가능 시간, 일정 예약 비밀번호를 관리할 수 있습니다.

## 4. 멘토별 일정 예약 비밀번호

- 로그인한 멘토가 관리 화면에서 멘티에게 안내할 **일정 예약 비밀번호**를 설정합니다. 멘토 소개와 프로필은 누구나 볼 수 있습니다.
- 일정 페이지에서 해당 멘토의 비밀번호를 확인하면 같은 브라우저에서 24시간 동안 이용할 수 있습니다. 비밀번호를 변경하면 새 비밀번호를 입력해야 합니다.
- 멘토가 비밀번호를 설정하면 해당 멘토의 일정 예약을 시작할 수 있습니다.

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
MENTOR_LOGIN_SECRET=...
MENTOR_LOGIN_PASSWORD_PARK_YONGGEUN=...
SITE_URL=https://onairplanet.com
```

## 멘토 추가

`src/content/mentors.ts`의 `mentors` 배열에 항목을 하나 더 넣습니다. `slug`(영문 소문자, 숫자, 하이픈으로 된 고유 이름), 이름, 직함, 사진(`public/mentoring/`), 알림 이메일, 소개를 적습니다. 해당 slug에 맞는 로그인 비밀번호를 환경 변수에 등록합니다.

## 운영 흐름

1. 멘토가 로그인한 뒤 시간대를 편성하고 **대면**, **비대면**을 체크합니다. 여러 날짜를 편성한 다음 **변경사항 저장**을 누르면 멘티에게 반영됩니다. 체크하지 않은 시간은 **방식 협의**로 표시됩니다.
2. 멘티가 안내받은 비밀번호를 입력하고 시간대를 고릅니다. 두 방식이 가능하면 한 가지를 선택해 신청합니다. 멘토에게 알림 메일을 보내고 멘티에게는 접수 메일과 확인 링크를 보냅니다.
3. 멘토가 관리 화면에서 **확정** 또는 **거절** → 멘티에게 메일
4. 확정된 칸은 일정 예약 달력에 "예약 완료"로 표시되고, 거절되면 다시 열립니다.

프로젝트의 참가자 카드에서 개인 안내 메일을 작성하고, **메모·자료**에서 멘토 전용 메모와 파일을 관리합니다. 첨부 자료는 개당 4MB까지 올릴 수 있습니다. PDF와 이미지는 미리 볼 수 있고 한글과 오피스 파일은 내려받아 엽니다. 공유 자료는 참가자별 링크로 열며, 링크 유효기간은 약 30일입니다. 파일을 **멘토만 보기**로 바꾸면 기존 링크에서도 숨겨집니다. 메일 발송에는 SMTP 또는 Resend 설정이 필요합니다.
