import { mentorInbox } from "@/lib/mentoring/event-tickets";
import type { Metadata } from "next";
import type { ReactNode } from "react";
import { after } from "next/server";
import { siteUrl } from "@/lib/mentoring/site";
import { getStore, ifMissing } from "@/lib/mentoring/store";
import { adminEnabled, managementAccess } from "@/lib/mentoring/auth";
import { todayKST, type MeetingDefaults, hasGroups, meetingPlaces } from "@/lib/mentoring/config";
import { LoginForm } from "./LoginForm";
import { MeetingDefaultsForm } from "./MeetingDefaultsForm";
import { MentorLoginForm } from "../MentorLoginForm";
import { AvailabilityCalendar } from "./AvailabilityCalendar";
import type { PersonalEvent } from "@/lib/mentoring/personal";
import { ManagementNav, type ManagementView } from "./ManagementNav";
import { AdminBody, AdminNavProvider, AdminTabLink } from "./AdminNavigation";
import { AppShell } from "./AppShell";
import { AppSettings } from "./AppSettings";
import { MyCardButton } from "./MyCardButton";
import { cardPath } from "@/lib/mentoring/card";
import { calendarUrl } from "./calendar-actions";
import { pushPublicKey } from "@/lib/mentoring/push";
import { ProjectsPanel } from "./ProjectsPanel";
import { MentoringInquiries } from "./MentoringInquiries";
import { ContactsPanel } from "./ContactsPanel";
import { mailEnabled, mailSamples } from "@/lib/mentoring/mail";
import QRCode from "qrcode";
import { MailGallery } from "./MailGallery";
import { buildDirectory, dueFollowUps } from "@/lib/mentoring/contacts";
import { DEFAULT_MAIL_SETTINGS } from "@/lib/mentoring/mailQueue";
import { runMailTick } from "@/lib/mentoring/mailWorker";
import { MailQueuePanel } from "./MailQueuePanel";
import { projectParticipants } from "@/lib/mentoring/participants";
import { readSheetPassword } from "@/lib/mentoring/sheetPassword";
import { teamKey } from "@/lib/mentoring/config";
import { maskedSender, smsEnabled, smsLive } from "@/lib/mentoring/sms";
import { defaultMentor, findMentor, mentorLoginOptions, mentors } from "@/content/mentors";
import type { PoolMentor } from "./GroupEditor";
import type { ProjectMentor } from "@/lib/mentoring/config";
import { ChannelEditor } from "./ChannelEditor";
import { ProfileEditor } from "./ProfileEditor";
import { ProgramInvites, type PendingInvite } from "./ProgramInvites";
import { siteSettings } from "@/lib/site/settings";
import { mentorBlacklisted, mentorHidden } from "@/lib/site/overrides";
import { MentorChips, type MentorChip } from "./MentorChips";
import { CUSTOM_KEY } from "@/lib/site/custom-events";
import { eventWhen } from "../events/format";
import { profileOf } from "@/lib/mentoring/profileData";
import { defaultProfile } from "@/lib/mentoring/profiles";
import { listDocuments } from "@/lib/mentoring/document-storage";
import type { MentorDocument } from "@/lib/mentoring/documents";
import { DocumentLibrary } from "./DocumentLibrary";

export const dynamic = "force-dynamic";
// 고객 메일은 한 번에 여러 통을 보내므로 시간을 넉넉히 준다
export const maxDuration = 60;
export const metadata: Metadata = {
  title: "멘토링 관리 | 온에어플래닛",
  robots: { index: false, follow: false },
  // 스마트폰 '홈 화면에 추가'로 앱처럼 쓴다 (관리 화면에서만)
  manifest: "/mentoring/app/manifest.webmanifest",
  appleWebApp: { capable: true, title: "멘토링 관리", statusBarStyle: "default" },
  icons: { icon: "/icon.png", apple: "/mentoring/app/apple-touch-icon.png" },
};

function Shell({ children }: { children: React.ReactNode }) {
  return <main className="calm-motion mx-auto max-w-7xl px-4 pt-6 sm:px-6 md:px-8">{children}</main>;
}

export default async function AdminPage({ searchParams }: { searchParams: Promise<{ m?: string; mentor?: string; date?: string; proj?: string; tab?: string; booking?: string; proposal?: string; contact?: string; sub?: string; link?: string }> }) {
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
            {sp.link === "expired" && <p role="alert" className="mt-3 rounded-xl bg-[#fff4e5] px-3 py-2 text-sm font-semibold text-[#8a4b00]">로그인 링크가 만료되었거나 맞지 않습니다. 아래에서 링크를 다시 받아 주세요.</p>}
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

  // 사이트 관리자 멘토는 다른 멘토도 고를 수 있고, 처음에는 자기 화면
  const mentor = access.role === "mentor" ? access.mentor : (findMentor(sp.mentor) ?? access.self ?? defaultMentor);
  // 예전 '신청 관리' 탭(tab=requests, 이미 보낸 메일 링크)은 일정 탭으로 연다
  // 프로필은 설정 탭 안의 '프로필 관리'로 옮겼다 (예전 tab=profile 링크도 그리로 연다)
  const view: ManagementView = sp.tab === "inquiries" || sp.tab === "projects" || sp.tab === "contacts" || sp.tab === "settings" || sp.tab === "mail" ? sp.tab : sp.tab === "profile" ? "settings" : "schedule";
  // 보낼 서류는 기본 진행 정보 안으로 옮겼다 (예전 sub=documents 링크도 그리로)
  const settingsTab: SettingsTab | null = view !== "settings" ? null : sp.tab === "profile" ? "profile" : isSettingsTab(sp.sub) ? sp.sub : "channel";
  // 화면에 필요한 것을 한 번에 불러온다 (하나씩 기다리면 그만큼 느려진다)
  const tab = <T,>(on: boolean, load: () => Promise<T>, empty: T) => (on ? load() : Promise.resolve(empty));
  const [bookings, avail, defaults, proposals, projects, inquiries, stored, deals, allGroupSignups, mailQueue, mailSettings, offers, profiles, documents, personal] = await Promise.all([
    store.listBookings(mentor.slug),
    store.listAvailability(mentor.slug),
    store.getMeetingDefaults(mentor.slug),
    store.listProposals(mentor.slug),
    store.listProjects(mentor.slug),
    store.listMentoringInquiries(mentor.slug).then(rows => view === "inquiries"
      ? mentorInbox(store, rows) : rows.filter(q => !q.details?.cancelled && !q.details?.released)).catch(ifMissing(null)),
    // 고객 표가 아직 없으면 직접 적은 정보 없이 자동으로 모인 사람만
    store.listContacts(mentor.slug).catch(ifMissing([])),
    // 고객 탭을 열 때만: 영업 카드
    tab(view === "contacts", () => store.listDeals(mentor.slug), []),
    // 고객·멘토링 탭: 그룹 신청 (그룹이 없는 멘토는 빈 목록이 바로 온다)
    tab(view === "contacts" || view === "projects", () => store.listGroupSignups(mentor.slug), []),
    // 예약 메일: 탭 숫자(보낼 예정)와 예약 메일 탭. 표가 아직 없으면 null
    store.listMailQueue(mentor.slug).catch(ifMissing(null)),
    tab(view === "mail", () => store.getMailSettings(mentor.slug).catch(ifMissing(DEFAULT_MAIL_SETTINGS)), DEFAULT_MAIL_SETTINGS),
    // 고객 탭의 제안서 목록 (표가 아직 없으면 빈 목록)
    tab(view === "contacts", () => store.listOffers(mentor.slug).catch(ifMissing([])), []),
    // 프로필 탭: 저장한 프로필이 있는지 (표가 아직 없으면 null)
    tab(settingsTab === "profile" || settingsTab === "channel", () => store.listProfiles().catch(ifMissing(null)), null),
    // 설정 탭(올리기)과 고객 탭(서류 보내기): 보낼 서류 (표가 아직 없으면 null)
    // 멘토링·일정 탭(참가자 안내 메일에 자료 넣기)도
    tab<MentorDocument[] | null>(settingsTab === "meeting" || view === "contacts" || view === "projects" || view === "schedule", () => listDocuments(mentor.slug).catch(ifMissing(null)), []),
    // 일정 탭: 개인 일정 (표가 아직 없으면 null)
    tab<PersonalEvent[] | null>(view === "schedule", () => store.listPersonalEvents(mentor.slug).catch(ifMissing(null)), []),
  ]);
  const savedProfile = profiles?.find((x) => x.mentor === mentor.slug);
  // 일정 탭 회차 카드에서 바로 보낼 안내 메일 재료 (진행 중이고 명단이 있는 멘토링만)
  const inviteKits = view === "schedule"
    ? Object.fromEntries(projects.filter((p) => p.status === "active" && p.roster?.length).map((p) => {
        const rounds = new Map(projectParticipants(p, bookings).map((person) => [person.email, person.rounds.map((r) => r.session_no ?? 0).filter(Boolean)]));
        const pw = readSheetPassword(p);
        return [p.id, { documents, password: pw.inMail ? (pw.password ?? "") : "", people: p.roster!.map((r) => ({ name: r.name, email: r.email, rounds: rounds.get(teamKey(r.email)) ?? [] })) }];
      }))
    : {};
  const groupSignups = projects.some(hasGroups) ? allGroupSignups : [];
  // 사이트 관리자: 위 멘토 줄에 멘토마다 숨김 여부와 처리할 새 신청 수
  const chips: MentorChip[] = access.role === "admin" && mentors.length > 1 ? await mentorChips(store) : [];
  // 설정 탭: 메일 견본 (예시 값으로 그린다)
  const samples = settingsTab === "mail" ? await mailSamples(mentor.slug, await QRCode.toDataURL("https://onairplanet.com/mentoring", { width: 260, margin: 2 })) : [];
  // 관리 화면을 열 때도 때가 된 메일을 보낸다 (5분마다 도는 발송기가 멈췄을 때의 보조)
  if (mailQueue) {
    const origin = await siteUrl();
    after(() => runMailTick(origin).catch((e) => console.error("[mentoring mail tick]", e)));
  }
  const contacts = view === "contacts" ? buildDirectory({ projects, bookings, inquiries: inquiries ?? [], stored, groupSignups, deals }) : [];
  const openProposals = proposals.filter((x) => x.status === "requested");
  const newInquiries = inquiries?.filter((inquiry) => inquiry.status === "requested").length ?? 0;
  const today = todayKST();
  const pending = bookings.filter((b) => b.status === "requested");
  const toNotify = bookings.filter((b) => b.status === "confirmed" && b.date >= today && !b.final_notified_at).length;
  // 다음 연락일이 오늘이거나 지난 고객 (일정 탭 '처리할 일')
  const followUps = dueFollowUps(stored, today);

  return (
    <Shell>
      <div className="flex flex-wrap items-center gap-x-4 gap-y-3">
        <h1 className="motion-heading">
          <span className="title-gradient">관리페이지</span>
        </h1>
        <MyCardButton path={cardPath(mentor.slug)} name={mentor.name} />
      </div>

      {/* 멘토 선택: 멘토가 둘 이상일 때만 (한 명이면 제목에 이미 이름이 있다). 숨기기 · 현황은 MentorChips */}
      {chips.length > 0 && <MentorChips chips={chips} current={mentor.slug} tabQuery={view === "schedule" ? "" : `&tab=${view}`} />}

      <AdminNavProvider here={settingsTab ? `settings:${settingsTab}` : view}>
      <ManagementNav
        view={view}
        mentor={mentor.slug}
        pending={pending.length + openProposals.length + toNotify + followUps.length}
        inquiries={newInquiries}
        scheduledMail={mailQueue?.filter((q) => q.status === "scheduled").length ?? 0}
      />
      {/* 스마트폰: 알림 워커 등록, 홈 화면 아이콘 숫자, '홈 화면에 추가' 안내 */}
      <AppShell mentor={mentor.slug} badge={pending.length + openProposals.length + newInquiries} tip={settingsTab !== "app"} />
      <AdminBody className="mt-5 sm:mt-6">
        <ProgramInvites key={`invites-${mentor.slug}`} mentor={mentor.slug} invites={await pendingInvites(mentor.slug)} />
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
          proposals={proposals}
          defaults={defaults}
          requestedBooking={sp.booking}
          requestedProposal={sp.proposal}
          followUps={followUps}
          personal={personal}
          records={view === "schedule" ? profileOf(mentor).records : undefined}
          inviteKits={inviteKits}
          mentorEmail={mentor.email}
          mailReady={mailEnabled()}
        />
        {view === "inquiries" && <MentoringInquiries key={`inquiries-${mentor.slug}`} inquiries={inquiries} />}
        {view === "projects" && <ProjectsPanel key={`projects-${mentor.slug}`} mentor={mentor.slug} mentorName={mentor.name} mentorPool={mentorPool(mentor.slug, projects)} projects={projects} bookings={bookings} groupSignups={groupSignups} records={profileOf(mentor).records} openProject={sp.proj} places={meetingPlaces(defaults.place)} documents={documents} />}
        {view === "contacts" && <ContactsPanel
            key={`contacts-${mentor.slug}`}
            mentor={mentor.slug}
            contacts={contacts}
            mailReady={mailEnabled()}
            offers={offers}
            documents={documents}
            mentorOptions={mentorLoginOptions}
            deals={deals}
            projects={projects.map((p) => ({ id: p.id, name: p.name, status: p.status }))}
            today={today}
            initialContact={sp.contact}
            initialView={sp.sub === "deals" ? "deals" : "contacts"}
          />}
        {view === "mail" && <MailQueuePanel key={`mail-${mentor.slug}`} mentor={mentor.slug} rows={mailQueue ?? []} settings={mailSettings} mailReady={mailEnabled()} tableReady={mailQueue !== null} sms={{ live: smsLive(), dev: smsEnabled() && !smsLive(), sender: maskedSender() }} />}
        {settingsTab && (
          <SettingsPanel key={`settings-${mentor.slug}`} mentor={mentor.slug} active={settingsTab}>
            {settingsTab === "meeting" && <MeetingSettings mentor={mentor.slug} defaults={defaults} documents={documents} />}
            {settingsTab === "mail" && <MailGallery samples={samples} />}
            {settingsTab === "app" && <AppSettings mentor={mentor.slug} publicKey={pushPublicKey()} calendarUrl={await calendarUrl(mentor.slug)} />}
            {settingsTab === "channel" && <ChannelEditor key={`channel-${mentor.slug}`} mentor={mentor.slug} name={mentor.name} initial={mentor.channel} photo={mentor.photo} tableReady={profiles !== null} />}
            {settingsTab === "profile" && <ProfileEditor
                key={`profile-${mentor.slug}`}
                mentor={mentor.slug}
                initial={profileOf(mentor)}
                defaults={defaultProfile(mentor.slug) ?? profileOf(mentor)}
                custom={Boolean(savedProfile?.data)}
                photo={mentor.photo}
                customPhoto={Boolean(savedProfile?.photo_at)}
                tableReady={profiles !== null}
              />}
          </SettingsPanel>
        )}
      </AdminBody>
      </AdminNavProvider>
    </Shell>
  );
}

/** 위 멘토 줄: 사이트 관리의 공개 설정과, 멘토마다 처리할 새 신청 (예약 신청 · 시간 변경 요청 · 새 문의) */
async function mentorChips(store: NonNullable<ReturnType<typeof getStore>>): Promise<MentorChip[]> {
  const [settings, bookings, proposals, inquiries] = await Promise.all([
    siteSettings(),
    store.listBookings().catch(() => []),
    store.listProposals().catch(() => []),
    Promise.all(mentors.map((m) => store.listMentoringInquiries(m.slug).catch(() => []))),
  ]);
  return mentors.map((m, i) => ({
    slug: m.slug,
    name: m.name,
    photo: m.photo,
    hidden: mentorHidden(m.slug, settings),
    blacklist: mentorBlacklisted(m.slug, settings),
    waiting:
      bookings.filter((b) => b.mentor === m.slug && b.status === "requested").length +
      proposals.filter((x) => x.mentor === m.slug && x.status === "requested").length +
      inquiries[i].filter((x) => x.status === "requested" && !x.details?.cancelled && !x.details?.released).length,
  }));
}

/** 설정 탭 안의 작은 탭. 첫 탭(내 채널)이 설정의 처음 화면이다. */
const SETTINGS_TABS = [
  ["channel", "내 채널"],
  ["profile", "프로필 관리"],
  ["mail", "메일 견본"],
  ["meeting", "기본 진행 정보"],
  ["app", "앱·알림·캘린더"],
] as const;
type SettingsTab = (typeof SETTINGS_TABS)[number][0];
const isSettingsTab = (x: string | undefined): x is SettingsTab => SETTINGS_TABS.some(([id]) => id === x);

function SettingsPanel({ mentor, active, children }: { mentor: string; active: SettingsTab; children: ReactNode }) {
  return (
    <section aria-label="멘토링 설정">
      <nav aria-label="설정 메뉴" className="grid grid-cols-2 gap-1.5 sm:flex sm:flex-wrap">
        {SETTINGS_TABS.map(([id, label]) => (
            <AdminTabLink
              key={id}
              to={`settings:${id}`}
              href={`/mentoring/admin?mentor=${mentor}&tab=settings&sub=${id}`}
              on={id === active}
              className="inline-flex min-h-10 items-center justify-center whitespace-nowrap rounded-full px-2 text-xs font-bold transition-colors sm:px-4 sm:text-sm"
              look={{ on: "bg-planet-ink text-white", off: "border border-ink/15 bg-white text-mute hover:border-planet-ink hover:text-planet-ink" }}
            >
              {label}
            </AdminTabLink>
        ))}
      </nav>
      <div className="mt-4">{children}</div>
    </section>
  );
}

/** 기본 진행 정보: 대면 장소·비대면 링크와 보낼 서류를 나란히 */
function MeetingSettings({ mentor, defaults, documents }: { mentor: string; defaults: MeetingDefaults; documents: MentorDocument[] | null }) {
  return (
    <div className="grid items-start gap-4 min-[840px]:grid-cols-2">
      <div className="motion-surface min-w-0 p-4 sm:p-5">
        <h2 className="text-lg font-black">기본 진행 정보</h2>
        <p className="mt-1 text-sm text-mute">대면 장소와 비대면 접속 링크를 등록하면 새 신청에 자동으로 입력됩니다. 예약을 확정할 때 바꿀 수 있습니다.</p>
        <MeetingDefaultsForm mentor={mentor} defaults={defaults} />
      </div>
      <DocumentLibrary mentor={mentor} documents={documents} />
    </div>
  );
}

/** 멘토링 멘토단에 고를 수 있는 멘토단: 사이트에 등록한 멘토 전체 (지금 보는 멘토가 맨 앞) */
function mentorPool(self: string, projects: { crew?: ProjectMentor[] | null; updated_at?: string; created_at: string }[]): PoolMentor[] {
  // 운영 메일처럼 여러 멘토가 함께 쓰는 이메일·전화는 그 사람 것이 아니므로 처음 쓴 멘토에게만 남긴다
  const owner = (pick: (m: (typeof mentors)[number]) => string | undefined, m: (typeof mentors)[number]) => {
    const v = pick(m) ?? "";
    return v && mentors.find((x) => pick(x) === v) === m ? v : "";
  };
  // 연락처는 멘토의 '내 채널'에 적은 이메일 · 휴대폰이 먼저다 (비공개여도 관리 화면에서는 쓴다)
  // 등록 정보에 개인 연락처가 없는 멘토(행사 멘토)는 다른 멘토링의 멘토진에 적어 둔 개인 이메일·전화를 이어 쓴다 (최근 멘토링부터)
  const shared = new Set(mentors.map((m) => m.email.toLowerCase()).filter((e, i, all) => all.indexOf(e) !== i));
  const recent = [...projects].sort((a, b) => (b.updated_at ?? b.created_at).localeCompare(a.updated_at ?? a.created_at)).flatMap((p) => p.crew ?? []);
  const typed = (name: string, field: "email" | "phone") => recent.find((c) => c.name.trim() === name && c[field] && !(field === "email" && shared.has(String(c.email).toLowerCase())))?.[field] ?? "";
  const list = mentors.map((m) => ({ slug: m.slug, name: m.name, org: m.title, email: m.channel?.email?.trim() || owner((x) => x.email, m) || typed(m.name, "email"), phone: m.channel?.phone || owner((x) => x.phone, m) || typed(m.name, "phone"), photo: m.photo }));
  return [...list.filter((m) => m.slug === self), ...list.filter((m) => m.slug !== self)];
}

/** 이 멘토가 답하지 않은 기관 프로그램 초대 */
async function pendingInvites(mentor: string): Promise<PendingInvite[]> {
  const out: PendingInvite[] = [];
  for (const [key, data] of (await siteSettings()).events) {
    const r = key.startsWith(CUSTOM_KEY) ? data.custom : undefined;
    if (!r?.invites) continue;
    for (const x of r.invites) {
      if (x.mentor !== mentor || x.status !== "invited") continue;
      out.push({ slug: r.event.slug, role: x.role, title: [r.event.titleLead, r.event.title, r.event.subtitle].filter(Boolean).join(" "), org: r.owner?.org || r.owner?.name || "기관", when: eventWhen(r.event), at: x.at });
    }
  }
  return out.sort((a, b) => b.at.localeCompare(a.at));
}
