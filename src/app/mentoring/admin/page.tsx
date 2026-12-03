import type { Metadata } from "next";
import { getStore } from "@/lib/mentoring/store";
import { adminEnabled, managementAccess } from "@/lib/mentoring/auth";
import { STATUS_LABEL, dateLabel, slotLabel, todayKST, type Booking, type MeetingDefaults, type Project, type Proposal } from "@/lib/mentoring/config";
import { acceptProposal, confirmBooking, declineBooking, declineProposal, managementLogout, markFinalNotified } from "../actions";
import { CancelButton, NotifyButton } from "./NotifyButton";
import { LoginForm } from "./LoginForm";
import { MeetingDefaultsForm } from "./MeetingDefaultsForm";
import { MentorLoginForm } from "../MentorLoginForm";
import { AvailabilityCalendar } from "./AvailabilityCalendar";
import { ManagementNav, type ManagementView } from "./ManagementNav";
import { ProjectsPanel } from "./ProjectsPanel";
import { MentoringInquiries } from "./MentoringInquiries";
import { ContactsPanel } from "./ContactsPanel";
import { mailEnabled } from "@/lib/mentoring/mail";
import { buildDirectory } from "@/lib/mentoring/contacts";
import { projectTone } from "@/lib/mentoring/palette";
import { MeetingModeBadge } from "../MeetingModeBadge";
import { defaultMentor, findMentor, mentorLoginOptions, mentors } from "@/content/mentors";

export const dynamic = "force-dynamic";
// 고객 메일은 한 번에 여러 통을 보내므로 시간을 넉넉히 준다
export const maxDuration = 60;
export const metadata: Metadata = { title: "멘토링 관리 | 온에어플래닛", robots: { index: false, follow: false } };

function Shell({ children }: { children: React.ReactNode }) {
  return <main className="mx-auto max-w-7xl px-4 pt-6 sm:px-6 md:px-8">{children}</main>;
}

export default async function AdminPage({ searchParams }: { searchParams: Promise<{ m?: string; mentor?: string; date?: string; proj?: string; tab?: string }> }) {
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
  const view: ManagementView = sp.tab === "requests" || sp.tab === "inquiries" || sp.tab === "projects" || sp.tab === "contacts" || sp.tab === "settings" ? sp.tab : "schedule";
  const [bookings, avail, defaults, proposals, projects, inquiries] = await Promise.all([
    store.listBookings(mentor.slug),
    store.listAvailability(mentor.slug),
    store.getMeetingDefaults(mentor.slug),
    store.listProposals(mentor.slug),
    store.listProjects(mentor.slug),
    store.listMentoringInquiries(mentor.slug).catch(() => null),
  ]);
  // 고객 탭을 열 때만 모은다 (표가 아직 없으면 직접 적은 정보 없이 자동으로 모인 사람만)
  const contacts = view === "contacts"
    ? buildDirectory({ projects, bookings, inquiries: inquiries ?? [], stored: await store.listContacts(mentor.slug).catch(() => []) })
    : [];
  // 고객 탭의 제안서 목록 (표가 아직 없으면 빈 목록)
  const offers = view === "contacts" ? await store.listOffers(mentor.slug).catch(() => []) : [];
  const openProposals = proposals.filter((x) => x.status === "requested");
  const newInquiries = inquiries?.filter((inquiry) => inquiry.status === "requested").length ?? 0;
  const today = todayKST();
  const pending = bookings.filter((b) => b.status === "requested");
  const toNotify = bookings.filter((b) => b.status === "confirmed" && b.date >= today && !b.final_notified_at).length;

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
              href={`?mentor=${x.slug}${view === "schedule" ? "" : `&tab=${view}`}`}
              className={`flex items-center gap-2.5 rounded-2xl border py-1.5 pl-1.5 pr-4 text-sm font-bold ${on ? "border-ink bg-ink text-white" : "border-ink/10 bg-white text-mute hover:text-ink"}`}
            >
              {/* eslint-disable-next-line @next/next/no-img-element */}
              <img src={x.photo} alt="" width={600} height={800} className="h-9 w-7 rounded-md object-cover" />
              {x.name} 멘토
            </a>
          );
        })}
      </nav>}

      <ManagementNav view={view} mentor={mentor.slug} pending={pending.length + openProposals.length + toNotify} inquiries={newInquiries} />
      <div className="mt-5 sm:mt-6">
        <AvailabilityCalendar
          key={`availability-${mentor.slug}`}
          visible={view === "schedule"}
          projects={projects}
          activeProject={sp.proj}
          mentor={mentor.slug}
          name={mentor.name}
          today={today}
          requestedMonth={sp.m}
          requestedDate={sp.date}
          availability={avail}
          bookings={bookings}
        />
        {view === "requests" && <RequestsPanel bookings={bookings} pending={pending} proposals={openProposals} projects={projects} defaults={defaults} today={today} />}
        {view === "inquiries" && <MentoringInquiries key={`inquiries-${mentor.slug}`} inquiries={inquiries} />}
        {view === "projects" && <ProjectsPanel key={`projects-${mentor.slug}`} mentor={mentor.slug} mentorName={mentor.name} projects={projects} bookings={bookings} />}
        {view === "contacts" && <ContactsPanel key={`contacts-${mentor.slug}`} mentor={mentor.slug} contacts={contacts} mailReady={mailEnabled()} offers={offers} mentorOptions={mentorLoginOptions} />}
        {view === "settings" && <SettingsPanel key={`settings-${mentor.slug}`} mentor={mentor.slug} defaults={defaults} />}
      </div>
    </Shell>
  );
}

function SettingsPanel({ mentor, defaults }: { mentor: string; defaults: MeetingDefaults }) {
  return (
    <section aria-label="멘토링 설정" className="grid items-start gap-4 min-[840px]:grid-cols-2">
      <div className="motion-surface min-w-0 p-4 sm:p-5">
        <h2 className="text-lg font-black">기본 진행 정보</h2>
        <p className="mt-1 text-sm text-mute">대면 장소와 비대면 접속 링크를 등록하면 새 신청에 자동으로 입력됩니다. 예약을 확정할 때 바꿀 수 있습니다.</p>
        <MeetingDefaultsForm mentor={mentor} defaults={defaults} />
      </div>
      <div className="motion-surface min-w-0 p-4 sm:p-5">
        <h2 className="text-lg font-black">멘티 공개 범위</h2>
        <p className="mt-1 text-sm leading-relaxed text-mute">
          멘티는 프로젝트 시트만 봅니다. 신청 링크·QR·비밀번호·안내 메일은 &lsquo;프로젝트&rsquo; 탭에서 프로젝트별로 관리하세요.
          &lsquo;일정&rsquo; 탭의 전체 보기는 멘토만 볼 수 있습니다.
        </p>
      </div>
    </section>
  );
}

function RequestsPanel({ bookings, pending, proposals, projects, defaults, today }: { bookings: Booking[]; pending: Booking[]; proposals: Proposal[]; projects: Project[]; defaults: MeetingDefaults; today: string }) {
  const projectById = new Map(projects.map((x) => [x.id, x]));
  const busyTimes = new Set(bookings.filter((b) => b.status === "requested" || b.status === "confirmed").map((b) => `${b.date}-${b.hour}`));
  const upcoming = bookings.filter((b) => b.status === "confirmed" && b.date >= today);
  // 최종 안내 전: 새로 들어온 것부터 / 안내 완료: 일정 순서대로
  const notYet = upcoming.filter((b) => !b.final_notified_at).sort((a, b) => b.created_at.localeCompare(a.created_at));
  const notified = upcoming.filter((b) => b.final_notified_at);
  const past = bookings.filter((b) => b.status !== "requested" && (b.status !== "confirmed" || b.date < today));

  return (
    <div className="grid items-start gap-4 min-[840px]:grid-cols-2">
      <section className="min-w-0 rounded-3xl border border-ink/10 bg-white/80 p-4 sm:p-5">
        <h2 className="flex items-center gap-2 text-lg font-black">
          확인 대기 <span className="rounded-full bg-planet px-2.5 py-0.5 text-sm text-white">{pending.length}</span>
        </h2>
        {pending.length === 0 ? (
          <p className="mt-2 text-sm text-mute">새 신청이 없습니다.</p>
        ) : (
          <div className="mt-3 grid gap-3">
            {pending.map((b) => (
              <BookingCard key={b.id} b={b} defaults={defaults} project={b.project ? projectById.get(b.project) : undefined} actionable />
            ))}
          </div>
        )}
      </section>

      <section className="min-w-0 rounded-3xl border border-ink/10 bg-white/80 p-4 sm:p-5">
        <h2 className="flex items-center gap-2 text-lg font-black">
          멘티 역제안 <span className="rounded-full bg-[#7454f0] px-2.5 py-0.5 text-sm text-white">{proposals.length}</span>
        </h2>
        {proposals.length === 0 ? (
          <p className="mt-2 text-sm text-mute">새 역제안이 없습니다.</p>
        ) : (
          <div className="mt-3 grid gap-3">
            <p className="text-sm text-mute">제안된 시간 중 하나를 고르면 예약이 확정됩니다.</p>
            {proposals.map((x) => (
              <ProposalCard key={x.id} x={x} busyTimes={busyTimes} today={today} project={x.project ? projectById.get(x.project) : undefined} />
            ))}
          </div>
        )}
      </section>

      <section className="col-span-full min-w-0 rounded-3xl border border-ink/10 bg-white/80 p-4 sm:p-5">
        <div className="flex flex-wrap items-center gap-2">
          <h2 className="text-lg font-black">확정된 일정 <span className="text-mute">{upcoming.length}</span></h2>
          <span className={`rounded-full px-2.5 py-0.5 text-xs font-black ${notYet.length ? "bg-[#fff5e4] text-[#865510]" : "bg-sky-0 text-mute"}`}>최종 안내 전 {notYet.length}</span>
          <span className="rounded-full bg-[#e7f6ee] px-2.5 py-0.5 text-xs font-black text-[#1d6a45]">안내 완료 {notified.length}</span>
        </div>
        <p className="mt-1 text-sm text-mute">새로 확정된 일정은 &lsquo;최종 안내 전&rsquo;에 쌓입니다. &lsquo;일정 최종 확인 · 멘티에게 안내&rsquo;를 보내면 &lsquo;안내 완료&rsquo;로 옮겨집니다.</p>
        {upcoming.length === 0 ? (
          <p className="mt-3 text-sm text-mute">확정된 일정이 없습니다.</p>
        ) : (
          <>
            {notYet.length > 0 ? (
              <div className="mt-3 grid gap-3 md:grid-cols-2">
                {notYet.map((b) => (
                  <BookingCard key={b.id} b={b} defaults={defaults} project={b.project ? projectById.get(b.project) : undefined} cancellable />
                ))}
              </div>
            ) : (
              <p className="mt-3 rounded-xl bg-[#e7f6ee] px-3 py-2 text-sm font-semibold text-[#1d6a45]">✓ 모든 확정 일정에 최종 안내를 보냈습니다.</p>
            )}
            {notified.length > 0 && (
              <details className="mt-4 border-t border-ink/10 pt-3">
                <summary className="cursor-pointer py-1 text-base font-bold">안내 완료 ({notified.length})</summary>
                <div className="mt-3 grid gap-3 md:grid-cols-2">
                  {notified.map((b) => (
                    <BookingCard key={b.id} b={b} defaults={defaults} project={b.project ? projectById.get(b.project) : undefined} cancellable />
                  ))}
                </div>
              </details>
            )}
          </>
        )}
      </section>

      <details className="motion-surface col-span-full min-w-0 px-4 py-3 sm:px-5">
        <summary className="cursor-pointer py-1 text-base font-bold">지난 기록 ({past.length})</summary>
        {past.length === 0 ? <p className="mt-2 text-sm text-mute">지난 기록이 없습니다.</p> : (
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
        )}
      </details>
    </div>
  );
}

function ProjectChip({ project, session }: { project?: Project; session?: number | null }) {
  if (!project) return null;
  const tone = projectTone(project.color);
  return (
    <span className={`inline-flex items-center gap-1 rounded-full ${tone.soft} ${tone.text} px-2 py-0.5 text-[11px] font-bold`}>
      <span aria-hidden="true" className={`size-2 rounded-full ${tone.solid}`} />
      {project.name}
      {session ? ` · ${session}/${project.sessions}회차` : ""}
    </span>
  );
}

const stampFormat = new Intl.DateTimeFormat("ko-KR", { timeZone: "Asia/Seoul", month: "numeric", day: "numeric", hour: "2-digit", minute: "2-digit", hour12: false });
const stamp = (iso: string) => stampFormat.format(new Date(iso));

function BookingCard({ b, defaults, project, actionable, cancellable }: { b: Booking; defaults: MeetingDefaults; project?: Project; actionable?: boolean; cancellable?: boolean }) {
  return (
    <div className="motion-surface p-4">
      <div className="flex items-start justify-between gap-3">
        <div>
          <div className="flex flex-wrap items-center gap-2">
            <p className="font-mono text-xs text-planet-ink">{dateLabel(b.date)} · {slotLabel(b.hour)}</p>
            <MeetingModeBadge mode={b.meeting_mode} />
            <ProjectChip project={project} session={b.session_no} />
          </div>
          <p className="mt-0.5 text-lg font-black">
            {b.org} <span className="text-sm font-bold text-mute">{b.name}</span>
          </p>
          <p className="text-xs text-mute">
            {b.phone} · {b.email}
          </p>
          <p className="mt-0.5 text-[11px] text-mute">신청 {stamp(b.created_at)}</p>
        </div>
        <span className="shrink-0 rounded-full bg-sky-1 px-2.5 py-0.5 text-[11px] font-bold text-planet-ink">{STATUS_LABEL[b.status]}</span>
      </div>
      {cancellable && (
        <form action={markFinalNotified} className={`mt-3 flex flex-wrap items-center justify-between gap-2 rounded-xl px-3 py-2 text-xs font-semibold ${b.final_notified_at ? "bg-[#e7f6ee] text-[#1d6a45]" : "bg-[#fff5e4] text-[#865510]"}`}>
          <input type="hidden" name="id" value={b.id} />
          <input type="hidden" name="done" value={b.final_notified_at ? "0" : "1"} />
          <span>{b.final_notified_at ? `✓ 최종 안내 완료 · ${stamp(b.final_notified_at)}` : "● 최종 안내 전 · 아직 일정 최종 확인 메일을 보내지 않았습니다"}</span>
          <button type="submit" className="rounded-full border border-current/30 bg-white/70 px-2.5 py-1 text-[11px] font-bold hover:bg-white">
            {b.final_notified_at ? "안내 전으로 되돌리기" : "메일 없이 완료 표시"}
          </button>
        </form>
      )}
      {b.message && <p className="mt-3 whitespace-pre-wrap rounded-xl bg-sky-0 p-3 text-sm">{b.message}</p>}
      {(actionable || cancellable) && (
        <form className="mt-3 space-y-2">
          <input type="hidden" name="id" value={b.id} />
          <MeetingDetailFields b={b} defaults={defaults} />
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
                <NotifyButton name={b.name} />
                <CancelButton name={b.name} />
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
function MeetingDetailFields({ b, defaults }: { b: Booking; defaults: MeetingDefaults }) {
  const place = b.meeting_mode !== "remote";
  const link = b.meeting_mode !== "in_person";
  const required = b.meeting_mode !== null;
  return (
    <div className="grid gap-2 rounded-xl border border-planet/25 bg-sky-0 p-3">
      <p className="text-xs font-bold text-planet-ink">
        이 예약의 진행 정보 {required ? <span className="font-semibold text-mute">· 확정하려면 필수</span> : <span className="font-semibold text-mute">· 방식 협의 (선택)</span>}
      </p>
      {place && (
        <label className="block text-xs font-bold">
          대면 장소
          <input name="place" required={b.meeting_mode === "in_person"} maxLength={300} defaultValue={b.meeting_place || (b.meeting_mode === "in_person" ? defaults.place : "")} placeholder="예: 서울 강남구 테헤란로 ○○ 3층 회의실" className={DETAIL_INPUT} />
        </label>
      )}
      {link && (
        <label className="block text-xs font-bold">
          비대면 접속 링크
          <input name="link" type="url" required={b.meeting_mode === "remote"} maxLength={500} defaultValue={b.meeting_link || (b.meeting_mode === "remote" ? defaults.link : "")} placeholder="https://zoom.us/j/… 또는 https://meet.google.com/…" className={DETAIL_INPUT} />
        </label>
      )}
    </div>
  );
}

/** 역제안 카드: 후보 중 하나를 골라 확정하거나 거절 */
function ProposalCard({ x, busyTimes, today, project }: { x: Proposal; busyTimes: Set<string>; today: string; project?: Project }) {
  const usable = x.options.map((o) => o.date >= today && !busyTimes.has(`${o.date}-${o.hour}`));
  return (
    <div className="motion-surface border-t-4 border-t-[#7454f0] p-4">
      <div className="flex items-start justify-between gap-3">
        <div>
          <div className="flex flex-wrap items-center gap-2">
            <span className="rounded-full bg-[#f0e8ff] px-2 py-0.5 text-[11px] font-bold text-[#4f30b8]">역제안</span>
            <MeetingModeBadge mode={x.meeting_mode} />
            <ProjectChip project={project} />
          </div>
          <p className="mt-1 text-lg font-black">
            {x.org} <span className="text-sm font-bold text-mute">{x.name}</span>
          </p>
          <p className="text-xs text-mute">
            {x.phone} · {x.email}
          </p>
        </div>
      </div>
      {x.message && <p className="mt-3 whitespace-pre-wrap rounded-xl bg-sky-0 p-3 text-sm">{x.message}</p>}
      <form className="mt-3 space-y-2">
        <input type="hidden" name="id" value={x.id} />
        <fieldset>
          <legend className="text-xs font-bold text-mute">제안된 시간 (하나를 고르세요)</legend>
          <div className="mt-1.5 grid gap-1.5">
            {x.options.map((o, i) => (
              <label
                key={`${o.date}-${o.hour}`}
                className={`flex items-center gap-2.5 rounded-xl border px-3 py-2 text-sm ${usable[i] ? "cursor-pointer border-ink/10 bg-white has-[:checked]:border-[#7454f0] has-[:checked]:bg-[#f0e8ff]" : "border-ink/5 bg-sky-0 text-mute line-through"}`}
              >
                <input type="radio" name="choice" value={i} required disabled={!usable[i]} className="size-4 accent-[#7454f0]" />
                <span className="font-mono text-xs font-semibold text-[#4f30b8]">{i + 1}안</span>
                <b>{dateLabel(o.date)}</b> {slotLabel(o.hour)}
                {!usable[i] && <span className="ml-auto text-[11px] font-bold no-underline">이미 예약됨</span>}
              </label>
            ))}
          </div>
        </fieldset>
        <textarea name="note" rows={2} placeholder="멘티에게 보낼 메모 (선택)" className="w-full rounded-xl border border-ink/15 bg-white px-3 py-2 text-sm outline-none focus:border-planet-ink" />
        <div className="flex gap-2">
          <button formAction={acceptProposal} disabled={!usable.some(Boolean)} className="flex-1 rounded-full bg-[#7454f0] py-2 text-sm font-bold text-white hover:bg-[#5b3fd0] disabled:opacity-50">
            고른 시간으로 확정
          </button>
          <button formAction={declineProposal} formNoValidate className="flex-1 rounded-full border border-ink/15 bg-white py-2 text-sm font-bold text-mute hover:text-ink">
            거절 (다시 제안 요청)
          </button>
        </div>
      </form>
    </div>
  );
}
