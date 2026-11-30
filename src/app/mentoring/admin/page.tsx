import type { Metadata } from "next";
import { getStore } from "@/lib/mentoring/store";
import { adminEnabled, managementAccess } from "@/lib/mentoring/auth";
import { STATUS_LABEL, dateLabel, slotLabel, todayKST, type Booking } from "@/lib/mentoring/config";
import { cancelBooking, confirmBooking, declineBooking, managementLogout, saveMeetingDetails } from "../actions";
import { LoginForm } from "./LoginForm";
import { SchedulePasswordForm } from "./SchedulePasswordForm";
import { MentorLoginForm } from "../MentorLoginForm";
import { AvailabilityCalendar } from "./AvailabilityCalendar";
import { MeetingModeBadge } from "../MeetingModeBadge";
import { defaultMentor, findMentor, mentorLoginOptions, mentors } from "@/content/mentors";

export const dynamic = "force-dynamic";
export const metadata: Metadata = { title: "멘토링 관리 | 온에어플래닛", robots: { index: false, follow: false } };

function Shell({ children }: { children: React.ReactNode }) {
  return <main className="mx-auto max-w-6xl px-5 pt-8 md:px-8">{children}</main>;
}

export default async function AdminPage({ searchParams }: { searchParams: Promise<{ m?: string; mentor?: string; date?: string }> }) {
  const sp = await searchParams;
  const access = await managementAccess();
  if (!access) {
    return (
      <Shell>
        <div className="motion-surface mx-auto max-w-md overflow-hidden">
          <div className="holo relative flex h-20 items-end overflow-hidden px-6 pb-2" aria-hidden="true">
            <span className="font-display text-5xl leading-none text-white/90">MENTOR</span>
            <span className="dots absolute inset-0 opacity-40" />
          </div>
          <div className="p-6">
            <h1 className="text-xl font-black">멘토 로그인</h1>
            <div className="mt-5"><MentorLoginForm mentors={mentorLoginOptions} selectedMentor={sp.mentor} /></div>
            {adminEnabled() && (
              <details className="mt-6 border-t border-ink/10 pt-4">
                <summary className="w-fit cursor-pointer text-sm font-bold text-mute">관리자 로그인</summary>
                <LoginForm />
              </details>
            )}
          </div>
        </div>
      </Shell>
    );
  }

  const store = getStore();
  if (!store) {
    return (
      <Shell>
        <div className="motion-surface p-8 text-center">
          <p className="text-lg font-black">예약 저장소(Supabase)가 연결되지 않았습니다</p>
          <p className="mt-2 text-sm text-mute">SUPABASE_URL과 SUPABASE_SERVICE_ROLE_KEY를 환경 변수에 등록해 주세요.</p>
        </div>
      </Shell>
    );
  }

  const mentor = access.role === "mentor" ? access.mentor : (findMentor(sp.mentor) ?? defaultMentor);
  const [bookings, avail, passwordHash] = await Promise.all([
    store.listBookings(mentor.slug),
    store.listAvailability(mentor.slug),
    store.getSchedulePasswordHash(mentor.slug),
  ]);
  const today = todayKST();
  const pending = bookings.filter((b) => b.status === "requested");
  const upcoming = bookings.filter((b) => b.status === "confirmed" && b.date >= today);
  const past = bookings.filter((b) => !(b.status === "requested") && !(b.status === "confirmed" && b.date >= today));

  return (
    <Shell>
      <div className="flex flex-wrap items-end justify-between gap-4">
        <div>
          <p className="motion-kicker">{access.role === "mentor" ? `${mentor.name} 멘토` : "관리자"}</p>
          <h1 className="motion-heading mt-1">
            <span className="title-gradient">멘토링 관리</span>
          </h1>
        </div>
        <form action={managementLogout}>
          <button className="rounded-full border border-ink/15 bg-white px-4 py-2 text-sm font-bold text-mute hover:text-ink">로그아웃</button>
        </form>
      </div>

      {/* 멘토 선택 */}
      {access.role === "admin" && <nav className="mt-5 flex flex-wrap gap-2" aria-label="관리할 멘토">
        {mentors.map((x) => {
          const on = x.slug === mentor.slug;
          return (
            <a
              key={x.slug}
              href={`?mentor=${x.slug}`}
              className={`flex items-center gap-2.5 rounded-2xl border py-1.5 pl-1.5 pr-4 text-sm font-bold ${on ? "border-ink bg-ink text-white" : "border-ink/10 bg-white text-mute hover:text-ink"}`}
            >
              {/* eslint-disable-next-line @next/next/no-img-element */}
              <img src={x.photo} alt="" width={600} height={800} className="h-9 w-7 rounded-md object-cover" />
              {x.name} 멘토
            </a>
          );
        })}
      </nav>}

      <section className="motion-surface mt-6 p-5 sm:p-6">
        <h2 className="text-lg font-black">{mentor.name} 멘토 일정 예약 비밀번호</h2>
        <p className="mt-1 text-sm text-mute">
          {passwordHash
            ? "비밀번호를 변경하면 멘티는 새 비밀번호를 입력해야 일정을 볼 수 있습니다."
            : "멘티에게 안내할 비밀번호를 설정하면 일정 예약을 시작할 수 있습니다."}
        </p>
        <SchedulePasswordForm key={mentor.slug} mentor={mentor.slug} configured={Boolean(passwordHash)} />
      </section>

      {/* 확인 대기 */}
      <section className="mt-8">
        <h2 className="flex items-center gap-2 text-lg font-black">
          확인 대기 <span className="rounded-full bg-planet px-2.5 py-0.5 text-sm text-white">{pending.length}</span>
        </h2>
        {pending.length === 0 ? (
          <p className="mt-3 rounded-2xl bg-white px-4 py-6 text-center text-sm text-mute">새 신청이 없습니다.</p>
        ) : (
          <div className="mt-3 grid gap-3 md:grid-cols-2">
            {pending.map((b) => (
              <BookingCard key={b.id} b={b} actionable />
            ))}
          </div>
        )}
      </section>

      {/* 확정된 일정 */}
      <section className="mt-10">
        <h2 className="text-lg font-black">확정된 일정 ({upcoming.length})</h2>
        {upcoming.length === 0 ? (
          <p className="mt-3 rounded-2xl bg-white px-4 py-6 text-center text-sm text-mute">확정된 일정이 없습니다.</p>
        ) : (
          <div className="mt-3 grid gap-3 md:grid-cols-2">
            {upcoming.map((b) => (
              <BookingCard key={b.id} b={b} cancellable />
            ))}
          </div>
        )}
      </section>

      <AvailabilityCalendar
        mentor={mentor.slug}
        name={mentor.name}
        today={today}
        requestedMonth={sp.m}
        requestedDate={sp.date}
        availability={avail}
        bookings={bookings}
      />

      {/* 지난 기록 */}
      {past.length > 0 && (
        <section className="mt-10">
          <h2 className="text-lg font-black">지난 기록 · 거절 · 취소 ({past.length})</h2>
          <ul className="mt-3 divide-y divide-ink/10 rounded-2xl bg-white text-sm">
            {past.map((b) => (
              <li key={b.id} className="flex flex-wrap items-center gap-x-3 px-4 py-2.5">
                <span className="font-mono text-xs text-mute">
                  {dateLabel(b.date)} {b.hour}시
                </span>
                <b>{b.org}</b>
                <span className="text-mute">{b.name}</span>
                <MeetingModeBadge mode={b.meeting_mode} />
                <span className="ml-auto text-xs font-bold text-mute">{STATUS_LABEL[b.status]}</span>
              </li>
            ))}
          </ul>
        </section>
      )}
    </Shell>
  );
}

function BookingCard({ b, actionable, cancellable }: { b: Booking; actionable?: boolean; cancellable?: boolean }) {
  return (
    <div className="motion-surface p-4">
      <div className="flex items-start justify-between gap-3">
        <div>
          <div className="flex flex-wrap items-center gap-2">
            <p className="font-mono text-xs text-planet-ink">{dateLabel(b.date)} · {slotLabel(b.hour)}</p>
            <MeetingModeBadge mode={b.meeting_mode} />
          </div>
          <p className="mt-0.5 text-lg font-black">
            {b.org} <span className="text-sm font-bold text-mute">{b.name}</span>
          </p>
          <p className="text-xs text-mute">
            {b.phone} · {b.email}
          </p>
        </div>
        <span className="shrink-0 rounded-full bg-sky-1 px-2.5 py-0.5 text-[11px] font-bold text-planet-ink">{STATUS_LABEL[b.status]}</span>
      </div>
      {b.message && <p className="mt-3 whitespace-pre-wrap rounded-xl bg-sky-0 p-3 text-sm">{b.message}</p>}
      {(actionable || cancellable) && (
        <form className="mt-3 space-y-2">
          <input type="hidden" name="id" value={b.id} />
          <MeetingDetailFields b={b} />
          <textarea
            name="note"
            rows={2}
            defaultValue={b.mentor_note}
            placeholder="멘티에게 보낼 메모 (준비물, 주차 안내 등 · 선택)"
            className="w-full rounded-xl border border-ink/15 bg-white px-3 py-2 text-sm outline-none focus:border-planet-ink"
          />
          <div className="flex gap-2">
            {actionable && (
              <>
                <button formAction={confirmBooking} className="flex-1 rounded-full bg-ink py-2 text-sm font-bold text-white hover:bg-planet-ink">
                  확정
                </button>
                <button formAction={declineBooking} formNoValidate className="flex-1 rounded-full border border-ink/15 bg-white py-2 text-sm font-bold text-mute hover:text-ink">
                  거절 (다른 시간 요청)
                </button>
              </>
            )}
            {cancellable && (
              <>
                <button formAction={saveMeetingDetails} className="flex-1 rounded-full bg-ink py-2 text-sm font-bold text-white hover:bg-planet-ink">
                  진행 정보 저장 · 멘티에게 알림
                </button>
                <button formAction={cancelBooking} formNoValidate className="rounded-full border border-ink/15 bg-white px-4 py-2 text-sm font-bold text-mute hover:text-[#b33d3d]">
                  예약 취소
                </button>
              </>
            )}
          </div>
        </form>
      )}
    </div>
  );
}

const DETAIL_INPUT = "mt-1 w-full rounded-xl border border-ink/15 bg-white px-3 py-2 text-sm outline-none focus:border-planet-ink";

/** 대면이면 장소, 비대면이면 접속 링크. 방식 협의면 둘 다 선택 입력 */
function MeetingDetailFields({ b }: { b: Booking }) {
  const place = b.meeting_mode !== "remote";
  const link = b.meeting_mode !== "in_person";
  const required = b.meeting_mode !== null;
  return (
    <div className="grid gap-2 rounded-xl border border-planet/25 bg-sky-0 p-3">
      <p className="text-xs font-bold text-planet-ink">
        멘티에게 보낼 진행 정보 {required ? <span className="font-semibold text-mute">· 확정하려면 필수</span> : <span className="font-semibold text-mute">· 방식 협의 (선택)</span>}
      </p>
      {place && (
        <label className="block text-xs font-bold">
          대면 장소
          <input name="place" required={b.meeting_mode === "in_person"} maxLength={300} defaultValue={b.meeting_place} placeholder="예: 서울 강남구 테헤란로 ○○ 3층 회의실" className={DETAIL_INPUT} />
        </label>
      )}
      {link && (
        <label className="block text-xs font-bold">
          비대면 접속 링크
          <input name="link" type="url" required={b.meeting_mode === "remote"} maxLength={500} defaultValue={b.meeting_link} placeholder="https://zoom.us/j/… 또는 https://meet.google.com/…" className={DETAIL_INPUT} />
        </label>
      )}
    </div>
  );
}
