import { Orb } from "@/components/ui/Orb";
import { Dawn } from "@/components/ui/toggles/Marks";
import fx from "@/components/ui/toggles/toggles.module.css";
import { ProjectRequests } from "./ProjectRequests";
import { allEvents } from "@/lib/site/custom-events";
import type { Metadata } from "next";
import Link from "next/link";
import { managementAccess, adminEnabled } from "@/lib/mentoring/auth";
import { MEMBER_LABEL, memberSession } from "@/lib/mentoring/member";
import { getStore, ifMissing } from "@/lib/mentoring/store";
import { mentorLoginOptions } from "@/content/mentors";
import { MentorLoginForm } from "../MentorLoginForm";
import { LoginForm } from "../admin/LoginForm";
import { companiesData, eventsData, loadBase, mentorsData, orgsData, overviewData, trafficData } from "./data";
import { isSiteTab, PERIODS, PLAZA_OF, type Period, type SiteTab } from "./types";
import { WorkFrame } from "../WorkFrame";
import plaza from "@/app/onair/plaza.module.css";
import work from "../work.module.css";
import { SupportUsage } from "./SupportUsage";
import { OverviewPanel } from "./OverviewPanel";
import { TrafficPanel } from "./TrafficPanel";
import { MentorsPanel } from "./MentorsPanel";
import { EventsPanel } from "./EventsPanel";
import { OrgsPanel } from "./OrgsPanel";
import { CompaniesPanel } from "./CompaniesPanel";
import { NetworkPanel } from "./NetworkPanel";
import { ShowroomPanel } from "./ShowroomPanel";
import { OldPanel } from "./OldPanel";
import { TalkPanel } from "./TalkPanel";
import { allPosts } from "@/lib/pmf/showroom-server";
import { loadNetwork } from "@/lib/mentoring/network-data";

/**
 * 사이트 관리: 프로그램(처음 화면) · 멘토 · 기관 · 기업 · 연결 · 지원사업 AI · 현황판 · 트래픽 · 개발 페이지.
 * 관리자 비밀번호 또는 사이트 관리자 멘토(기본 박용근 · 이경선 멘토, SITE_ADMIN_MENTORS로 더함)만 들어온다.
 * 로그인 쿠키가 /mentoring 아래에서만 읽히므로 주소도 /mentoring/site.
 */
export const dynamic = "force-dynamic";
export const maxDuration = 60;
export const metadata: Metadata = { title: "사이트 관리 | 온에어플래닛", robots: { index: false, follow: false } };

function Shell({ children }: { children: React.ReactNode }) {
  return <main data-quiet="" className={`${plaza.width} ${fx.quiet} calm-motion`}>{children}</main>;
}

/** 주소에 같은 이름이 두 번 붙어 와도(?q=a&q=b) 첫 값 하나만 쓴다 */
const one = (x: string | string[] | undefined) => (typeof x === "string" ? x : Array.isArray(x) && typeof x[0] === "string" ? x[0] : undefined);

export default async function SiteAdminPage({ searchParams }: { searchParams: Promise<Record<string, string | string[] | undefined>> }) {
  const raw = await searchParams;
  const sp = { tab: one(raw.tab), period: one(raw.period), user: one(raw.user), q: one(raw.q), person: one(raw.person) };
  const access = await managementAccess();

  if (!access) {
    return (
      <Shell>
        <div className={`motion-surface ${work.narrow} overflow-hidden`}>
          <div className="night-head flex h-20 items-end overflow-hidden px-6 pb-2" aria-hidden="true">
            <span className="night-word font-display text-5xl leading-none">ADMIN</span>
          </div>
          <div className="p-6">
            <h1 className="text-xl font-black">사이트 관리 로그인</h1>
            <p className="mt-1 text-sm text-mute">사이트 관리자 멘토로 로그인해 주세요.</p>
            <div className="mt-5"><MentorLoginForm mentors={mentorLoginOptions} selectedMentor="park-yonggeun" /></div>
            {adminEnabled() && (
              <details className="mt-6 border-t border-ink/10 pt-4">
                <summary className="flex w-fit cursor-pointer list-none items-center gap-2 text-sm font-bold text-mute [&::-webkit-details-marker]:hidden">관리자 로그인<Dawn size={20} /></summary>
                <LoginForm />
              </details>
            )}
          </div>
        </div>
      </Shell>
    );
  }

  if (access.role !== "admin") {
    return (
      <Shell>
        <div className={`motion-surface ${work.narrow} p-8 text-center`}>
          <p className="text-lg font-black">사이트 관리자만 볼 수 있습니다</p>
          <p className="mt-2 text-sm text-mute">{access.mentor.name} 멘토는 멘토링 관리를 쓸 수 있습니다.</p>
          <Link href="/mentoring/admin" className="mt-5 inline-flex rounded-full bg-planet-ink px-5 py-2.5 text-sm font-bold text-white hover:brightness-110">멘토링 관리로</Link>
        </div>
      </Shell>
    );
  }

  const store = getStore();
  if (!store) {
    return (
      <Shell>
        <div className="motion-surface p-8 text-center">
          <p className="text-lg font-black">저장소(Supabase)가 연결되지 않았습니다</p>
          <p className="mt-2 text-sm text-mute">SUPABASE_URL과 SUPABASE_SERVICE_ROLE_KEY를 환경 변수에 등록해 주세요.</p>
        </div>
      </Shell>
    );
  }

  const tab: SiteTab = isSiteTab(sp.tab) ? sp.tab : "events";
  const session = await memberSession();
  const me = { ...(session?.member ?? { role: access.role, name: access.self?.name ?? "관리자", home: "/mentoring/admin" }), label: MEMBER_LABEL.admin, email: session?.email ?? undefined };

  return (
    <Shell>
      <WorkFrame here={{ group: "admin", id: tab === "pmf" ? "old" : tab }} me={me} tools={PLAZA_OF[tab] && <Link href={"/?tab=" + PLAZA_OF[tab]} prefetch={false} className={`${work.hide} inline-flex min-h-11 items-center gap-1.5 whitespace-nowrap rounded-full border border-planet-ink/25 bg-white px-4 text-sm font-bold text-planet-ink hover:border-planet-ink`}>광장에서 보기<Orb small /></Link>}>
        {tab === "projects" ? <ProjectRequests store={store} /> : tab === "talk" ? <TalkPanel /> : tab === "old" ? <OldPanel /> :
          <SiteContent store={store} tab={tab} sp={sp} month={one(raw.month)}/>}
      </WorkFrame>
    </Shell>
  );
}

async function SiteContent({store,tab,sp,month}:{
  store: NonNullable<ReturnType<typeof getStore>>; tab:SiteTab;
  sp:Record<string,string|undefined>; month?:string;
}) {
  const period: Period = PERIODS.find((p) => String(p) === sp.period) ?? 7;
  const [base, profiles, surveys, responses, network, showroom] = await Promise.all([
    loadBase(store, { groups: tab === "companies" || tab === "overview" }),
    tab === "mentors" ? store.listProfiles().catch(ifMissing(null)) : Promise.resolve(null),
    tab === "events" ? store.listSurveys().catch(ifMissing([])) : Promise.resolve([]),
    tab === "events" ? store.listSurveyResponses().catch(ifMissing(null)) : Promise.resolve(null),
    tab === "network" ? loadNetwork(store) : Promise.resolve(null),
    tab === "pmf" ? allPosts().catch(() => ({ posts: [], ready: false })) : Promise.resolve(null),
  ]);
  // 멘토 요청 티켓을 받는 행사의 요청 (문의함에 들어간 것). 못 읽으면 그 행사만 null
  const requests = new Map(
    tab === "events"
      ? await Promise.all(allEvents(base.settings).filter((e) => e.tickets).map(async (e) => [e.slug, await store.listEventRequests(e.slug).catch(() => null)] as const))
      : [],
  );
  return <>
        {tab === "support-ai" && <SupportUsage store={store} month={month} />}
        {tab === "overview" && <OverviewPanel data={overviewData(base)} />}
        {tab === "traffic" && <TrafficPanel data={trafficData(base, period, sp.user ?? null)} />}
        {tab === "mentors" && <MentorsPanel data={mentorsData(base, profiles)} />}
        {tab === "events" && <EventsPanel data={eventsData(base, surveys, responses, requests)} />}
        {tab === "companies" && <CompaniesPanel data={companiesData(base)} query={(sp.q ?? "").slice(0, 120)} />}
        {tab === "orgs" && <OrgsPanel data={orgsData(base)} />}
        {tab === "network" && network && <NetworkPanel net={network} query={(sp.q ?? "").slice(0, 120)} selected={sp.person} />}
        {tab === "pmf" && showroom && <ShowroomPanel posts={showroom.posts} ready={showroom.ready} />}
  </>;
}
