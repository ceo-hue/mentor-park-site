import type { Metadata } from "next";
import Link from "next/link";
import { redirect } from "next/navigation";
import { bookingTimeLabel, dateLabel, meetingModeLabel, type MeetingMode } from "@/lib/mentoring/config";
import { companyOverview, companyProfile, companySession, type CompanyGroup, type CompanyProject, type CompanyRound } from "@/lib/mentoring/company-access";
import { canPreviewMaterial } from "@/lib/mentoring/participants";
import { getStore, mentorsReady } from "@/lib/mentoring/store";
import { companyLogout } from "./actions";
import { CompanyInfoForm, JoinProjectCard, RoleApply } from "./CompanyForms";
import { CardLabel, Pill, SectionLabel, T, Tag } from "../ui";

export const dynamic = "force-dynamic";
export const metadata: Metadata = { title: "기업 워크스페이스 | 온에어플래닛", robots: { index: false, follow: false }, referrer: "no-referrer" };

/** 머리 띠: 큰 영문 단어 하나 */
function Band({ word }: { word: string }) {
  return (
    <div className="holo relative flex min-h-24 items-end overflow-hidden rounded-2xl px-5 pb-3 pt-4 md:min-h-28 md:px-7">
      <span aria-hidden="true" className="dots absolute inset-0 opacity-40" />
      <span aria-hidden="true" className="relative font-display text-[clamp(2.75rem,7vw,5rem)] leading-none text-white/90 drop-shadow-[0_8px_20px_rgba(40,80,160,0.25)]">{word}</span>
    </div>
  );
}

/** 기업 워크스페이스에서 쓰는 서비스: 지원사업 브레인 · 투자자 DNA · 3D 멘토 연결망 */
const SERVICES = [
  { name: "정부지원사업 찾기", note: "조건에 맞는 지원사업을 찾고 관심사업으로 모아 두세요.", go: "지원사업 찾기", href: "/support", tone: "#9eeaff" },
  { name: "투자자 찾기", note: "투자 단계와 분야에 맞는 투자사를 찾아보세요.", go: "투자자 찾기", href: "/support/investors", tone: "#b8a8ff" },
  { name: "멘토 찾기", note: "고민을 고르면 맞는 멘토가 밝아지고, 바로 상담을 요청할 수 있어요.", go: "3D 멘토 연결망", href: "/universe/mentor", tone: "#6fffe1" },
];

const modePill = (mode: MeetingMode | null) => <Pill tone={mode === "remote" ? "violet" : mode === "in_person" ? "blue" : "soft"}>{meetingModeLabel(mode)}</Pill>;

/** 회차 한 줄: 번호 · 제목 · 방식 · 예약 상태 · 장소/접속 */
function Round({ r, sheet }: { r: CompanyRound; sheet?: string }) {
  const b = r.booking;
  const state = !b ? null : b.done ? <Pill>완료</Pill> : b.status === "confirmed" ? <Pill tone="ink">확정</Pill> : <Pill>신청 접수</Pill>;
  return (
    <li className="flex gap-4 py-4">
      <span className="w-10 shrink-0 font-display text-[28px] leading-none text-planet-ink">{r.no ? String(r.no).padStart(2, "0") : "1:1"}</span>
      <div className="min-w-0 flex-1">
        <div className="flex flex-wrap items-center gap-2">
          <span className={T.strong}>{r.title || (r.no ? `${r.no}회차` : "멘토링")}</span>
          {modePill(b?.mode ?? r.planMode)}
          {state}
        </div>
        {b ? (
          <div className={`mt-1.5 ${T.body}`}>
            <p>{dateLabel(b.date)} · {bookingTimeLabel(b)}</p>
            {b.place && <p className={`${T.small} text-mute`}>{b.place} <a href={`https://map.naver.com/p/search/${encodeURIComponent(b.place)}`} target="_blank" rel="noopener" className="text-planet-ink">지도 ↗</a></p>}
            <p className="mt-2 flex flex-wrap gap-2">
              {b.link && <a href={b.link} target="_blank" rel="noopener" className={`rounded-full bg-ink px-3.5 py-1.5 text-white ${T.small}`}>비대면 접속하기</a>}
              <Link href={`/mentoring/request/${b.token}`} className={`rounded-full border border-ink/15 bg-white px-3.5 py-1.5 text-mute hover:text-ink ${T.small}`}>신청 내용 보기</Link>
            </p>
          </div>
        ) : (
          <p className={`mt-1.5 ${T.small} text-mute`}>
            {r.period && <span className="mr-2">{r.period}</span>}
            아직 신청하지 않았습니다.{sheet && <> <Link href={sheet} className="text-planet-ink">일정 고르기 →</Link></>}
          </p>
        )}
      </div>
    </li>
  );
}

function Group({ g }: { g: CompanyGroup }) {
  const isLink = /^https?:\/\//.test(g.place);
  return (
    <li className="flex gap-4 py-4">
      <span className="w-10 shrink-0 pt-1"><Tag>GROUP</Tag></span>
      <div className="min-w-0 flex-1">
        <div className="flex flex-wrap items-center gap-2"><span className={T.strong}>{g.name}</span>{g.mode && modePill(g.mode)}</div>
        {g.date && <p className={`mt-1.5 ${T.body}`}>{dateLabel(g.date)}{g.start ? ` · ${g.start}${g.end ? ` ~ ${g.end}` : ""}` : ""}</p>}
        {g.place && (isLink ? <a href={g.place} target="_blank" rel="noopener" className={`mt-2 inline-block rounded-full bg-ink px-3.5 py-1.5 text-white ${T.small}`}>비대면 접속하기</a> : <p className={`${T.small} text-mute`}>{g.place}</p>)}
        {g.note && <p className={`mt-1 whitespace-pre-wrap ${T.small} text-mute`}>{g.note}</p>}
      </div>
    </li>
  );
}

function ProjectCard({ p }: { p: CompanyProject }) {
  const done = p.status === "completed";
  return (
    <article className="motion-surface min-w-0 p-4 sm:p-6">
      <div className="flex flex-wrap items-start justify-between gap-3 border-b border-ink/10 pb-4">
        <div className="min-w-0">
          <div className="flex flex-wrap items-center gap-2"><Tag>PROJECT</Tag><Pill tone={done ? "soft" : "blue"}>{done ? "종료" : "진행 중"}</Pill></div>
          <h3 className={`mt-2 ${T.heading}`}>{p.name}</h3>
        </div>
        <Link href={`/mentoring/mentors/${p.mentor.slug}`} className="flex items-center gap-2.5 rounded-2xl border border-ink/10 bg-white py-1.5 pl-1.5 pr-4 hover:border-ink/30">
          {/* eslint-disable-next-line @next/next/no-img-element */}
          {p.mentor.photo && <img src={p.mentor.photo} alt="" width={600} height={800} className="h-10 w-[30px] rounded-md object-cover" />}
          <span><Tag>MENTOR</Tag><b className={`block whitespace-nowrap ${T.strong}`}>{p.mentor.name} 멘토</b></span>
        </Link>
      </div>
      {(p.rounds.length > 0 || p.groups.length > 0) ? (
        <ul className="divide-y divide-ink/10">
          {p.rounds.map((r, i) => <Round key={i} r={r} sheet={done ? undefined : p.sheet} />)}
          {p.groups.map((g, i) => <Group key={`g${i}`} g={g} />)}
        </ul>
      ) : (
        <p className={`py-4 ${T.small} text-mute`}>아직 신청한 일정이 없습니다. {!done && <Link href={p.sheet} className="text-planet-ink">일정 고르기 →</Link>}</p>
      )}
      <div className="mt-2 rounded-2xl bg-sky-0 p-4">
        <CardLabel en="FILES" ko="공유받은 자료" />
        {p.files.length ? (
          <ul className="mt-2 divide-y divide-ink/10">
            {p.files.map((f) => (
              <li key={f.id} className="flex flex-wrap items-center justify-between gap-2 py-2.5">
                <span className={`min-w-0 wrap-anywhere ${T.body}`}>{f.name}</span>
                <span className={`flex gap-3 text-planet-ink ${T.small}`}>
                  {canPreviewMaterial(f.mime) && <a href={`/mentoring/company/files/${p.id}/${f.id}`} target="_blank" rel="noreferrer">미리 보기</a>}
                  <a href={`/mentoring/company/files/${p.id}/${f.id}?download=1`}>내려받기</a>
                </span>
              </li>
            ))}
          </ul>
        ) : (
          <p className={`mt-1 ${T.small} text-mute`}>멘토가 자료를 공유하면 여기에 보입니다.</p>
        )}
      </div>
    </article>
  );
}

export default async function CompanyPage({ searchParams }: { searchParams: Promise<{ expired?: string }> }) {
  const email = await companySession();
  const store = getStore();

  if (!email || !store) redirect((await searchParams).expired ? "/mentoring/login?expired=1" : "/mentoring/login");

  await mentorsReady();
  const [profile, overview] = await Promise.all([companyProfile(store, email), companyOverview(store, email)]);
  const fields = { company: profile.company, person: profile.person, title: profile.title, phone: profile.phone, item: profile.item, target: profile.target, website: profile.website, intro: profile.intro };
  const name = profile.company || profile.person || email;

  return (
    <main className="mx-auto max-w-5xl px-5 pt-6 md:px-8">
      <Band word="WORKSPACE" />
      <div className="mt-6 flex flex-wrap items-end justify-between gap-4 px-1">
        <div className="min-w-0">
          <div className="flex flex-wrap items-center gap-2"><Tag>COMPANY</Tag><Pill>{email}</Pill></div>
          <h1 className={`mt-2 ${T.title}`}>{name}</h1>
          {profile.company && profile.person && <p className={`mt-1 ${T.body} text-mute`}>{profile.person}{profile.title ? ` ${profile.title}` : ""}</p>}
        </div>
        <form action={companyLogout}>
          <button className={`rounded-full border border-ink/15 bg-white px-4 py-2 text-mute hover:text-ink ${T.strong}`}>로그아웃</button>
        </form>
      </div>

      <section aria-labelledby="company-services" className="mt-10">
        <SectionLabel id="company-services" en="SERVICES" ko="기업 서비스" />
        <div className="mt-4 grid gap-3 sm:grid-cols-3">
          {SERVICES.map((x) => (
            <Link key={x.href} href={x.href} className="motion-surface group block p-5 transition hover:-translate-y-0.5">
              <span aria-hidden="true" className="block size-2.5 rounded-full" style={{ background: x.tone, boxShadow: `0 0 12px ${x.tone}` }} />
              <span className={`mt-3 block ${T.heading}`}>{x.name}</span>
              <span className={`mt-1 block ${T.small} text-mute`}>{x.note}</span>
              <span className={`mt-4 block ${T.strong} text-planet-ink`}>{x.go} <span aria-hidden="true" className="inline-block transition group-hover:translate-x-1">→</span></span>
            </Link>
          ))}
        </div>
      </section>

      <section aria-labelledby="company-projects" className="mt-12">
        <SectionLabel id="company-projects" en="PROJECTS" ko="참여한 멘토링" aside={<Pill>{overview.projects.length + (overview.single.length ? 1 : 0)}건</Pill>} />
        <div className="mt-4 grid gap-4">
          {overview.projects.map((p) => <ProjectCard key={p.id} p={p} />)}
          {overview.single.length > 0 && (
            <article className="motion-surface p-4 sm:p-6">
              <div className="border-b border-ink/10 pb-4"><Tag>ONE-ON-ONE</Tag><h3 className={`mt-2 ${T.heading}`}>개별 멘토링</h3></div>
              <ul className="divide-y divide-ink/10">{overview.single.map((r, i) => <Round key={i} r={{ ...r, title: `${r.mentor.name} 멘토` }} />)}</ul>
            </article>
          )}
          {!overview.projects.length && !overview.single.length && <p className={`motion-surface p-5 ${T.body} text-mute`}>아직 참여한 멘토링이 없습니다.</p>}
          <JoinProjectCard />
        </div>
      </section>

      <section aria-labelledby="company-info" className="mt-12 scroll-mt-6">
        <SectionLabel id="company-info" en="COMPANY" ko="기업 정보" />
        <p className={`mt-1 ${T.small} text-mute`}>적어 주신 정보는 담당 멘토가 멘토링을 준비할 때 봅니다.</p>
        <div className="motion-surface mt-4 p-4 sm:p-6">
          <CompanyInfoForm initial={fields} />
        </div>
      </section>

      <section aria-labelledby="company-apply" className="mt-12">
        <SectionLabel id="company-apply" en="APPLY" ko="멘토 · 기관 신청" />
        <p className={`mt-1 ${T.small} text-mute`}>멘토나 기관 담당자로 함께하실 분은 여기서 신청해 주세요. 운영자가 승인하면 오피스가 열려요.</p>
        <div className="mt-4"><RoleApply /></div>
      </section>
    </main>
  );
}
