import { Viewed, Views } from "@/components/Views";
import { Orb } from "@/components/ui/Orb";
import planet from "@/components/ui/planet.module.css";
import { mentorPageClosed } from "@/lib/site/mentor-closed";
import type { Metadata } from "next";
import Link from "next/link";
import { notFound } from "next/navigation";
import { eventName, eventPath } from "@/content/events";
import { eventsOfIn } from "@/lib/site/custom-events";
import { findMentor, type Mentor } from "@/content/mentors";
import { company, Ld, trail } from "@/lib/site/ld";
import { siteUrl } from "@/lib/site-url";
import { shareImage, specialties } from "@/content/site";
import { FoldList } from "../FoldList";
import { InstitutionActivity } from "../InstitutionActivity";
import { ProfileLinks } from "../ProfileLinks";
import { SheetTabs, type SheetInfo } from "../SheetTabs";
import { ScheduleSheet } from "../../ScheduleSheet";
import { getStore, mentorsReady } from "@/lib/mentoring/store";
import { videoImage } from "@/lib/mentoring/profileData";
import { brandFont, channelCover } from "@/lib/mentoring/channel";
import { PROFILE_TONE, projectTone } from "@/lib/mentoring/palette";
import { hasGroups, hasOneOnOne, type Project } from "@/lib/mentoring/config";
import { CardLabel, Num, Pill, SectionLabel, T, Tag } from "../../ui";
import { siteSettings } from "@/lib/site/settings";
import { eventHidden, openCrew } from "@/lib/site/overrides";
import SpaceLink from "@/app/universe/SpaceLink";

/** 프로필 정보 줄 이름 → 영문 꼬리표 */
const INFO_EN: Record<string, string> = { "회사·직책": "COMPANY", 전화: "PHONE", 이메일: "EMAIL", 웹사이트: "WEB" };

/** 시트 탭·머리띠에 쓰는 진행 방식: "팀당 3회차", "그룹 멘토링", "팀당 3회차 · 그룹" */
const formatLabel = (p: Project) => [hasOneOnOne(p) ? `팀당 ${p.sessions}회차` : "", hasGroups(p) ? (hasOneOnOne(p) ? "그룹" : "그룹 멘토링") : ""].filter(Boolean).join(" · ") || `팀당 ${p.sessions}회차`;

// 멘토링 시트는 예약 상태가 바로 보여야 하므로 매번 새로 그린다.
// 일반 '멘토링 일정' 시트는 멘토 전용 전체 보기로 바뀌어 멘티 화면에는 없다.
export const dynamic = "force-dynamic";

type MentorProfilePageProps = {
  params: Promise<{ slug: string }>;
  searchParams: Promise<{ sheet?: string | string[]; me?: string | string[] }>;
};

export async function generateMetadata({ params, searchParams }: MentorProfilePageProps): Promise<Metadata> {
  await mentorsReady();
  const mentor = findMentor((await params).slug);
  // 숨긴 멘토는 닫힌 페이지의 제목 · 설명에도 이름을 내보내지 않는다
  if (!mentor || (await mentorPageClosed(mentor.slug))) return { title: "멘토 | 온에어플래닛 멘토링", robots: { index: false, follow: false } };

  // 멘토링 일정표(?sheet=p-…)는 링크로만 여는 화면이라 검색에 올리지 않는다
  const { sheet } = await searchParams;
  if (typeof sheet === "string" && sheet.startsWith("p-")) {
    return { title: `${mentor.name} 멘토링 일정 | 온에어플래닛`, robots: { index: false, follow: false } };
  }

  return {
    title: `${mentor.name} 멘토 | 온에어플래닛 멘토링`,
    description: mentor.summary,
    alternates: { canonical: `/mentoring/mentors/${mentor.slug}` },
    openGraph: { title: `${mentor.name} 멘토`, description: mentor.summary, url: `/mentoring/mentors/${mentor.slug}`, images: [shareImage] },
    twitter: { card: "summary_large_image", title: `${mentor.name} 멘토`, description: mentor.summary },
  };
}

function mentorSummary(m: Mentor) {
  const url = new URL("/mentoring/mentors/" + m.slug, siteUrl).href;
  return [{
    "@type": "ProfilePage", url, inLanguage: "ko", publisher: { "@id": company["@id"] },
    mainEntity: { "@type": "Person", name: m.name, jobTitle: m.title, description: m.summary, image: new URL(m.photo, siteUrl).href, knowsAbout: m.tags, url, memberOf: { "@id": company["@id"] } },
  }, trail(new URL("/", siteUrl).href, [["분야별 멘토", new URL("/?tab=mentor", siteUrl).href], [m.name, url]]), company];
}

export default async function MentorProfilePage({ params, searchParams }: MentorProfilePageProps) {
  const [, settings] = await Promise.all([mentorsReady(), siteSettings()]);
  const m = findMentor((await params).slug);
  // 사이트 관리에서 숨긴 멘토는 그 멘토와 관리자만 본다
  if (!m || (await mentorPageClosed(m.slug))) notFound();
  const p = m.profile;
  const store = getStore();
  const projects = store ? await store.listProjects(m.slug) : [];
  const sheets: SheetInfo[] = [
    { id: "profile", label: "멘토 프로필", tone: PROFILE_TONE },
    ...projects.map((x) => ({ id: `p-${x.id}`, label: x.name, tone: projectTone(x.color), done: x.status === "completed" })),
  ];
  const query = await searchParams;
  const requested = query.sheet;
  // 참가 등록 직후 본인 순번 (명단에서 이름이 골라진 채로 보인다)
  const me = typeof query.me === "string" && /^\d{1,3}$/.test(query.me) ? Number(query.me) : null;
  const sheet = sheets.find((s) => s.id === requested && s.id !== "profile")?.id ?? "profile";
  const project = projects.find((x) => `p-${x.id}` === sheet) ?? null;
  const tone = sheets.find((s) => s.id === sheet)!.tone;
  // 멘토 채널: 이름 · 배경을 정했으면 커버로, '보이기'를 켠 연락처는 프로필 정보에
  const ch = m.channel;
  const cover = channelCover(ch);
  const branded = Boolean(ch && (ch.brand || ch.tagline || ch.background !== "holo"));
  const hasInfo = (label: string) => Boolean(p?.info.some((i) => i.label === label));
  const shownEmail = ch?.showEmail && ch.email && !hasInfo("이메일") ? ch.email : "";
  const shownPhone = ch?.showPhone && ch.phone && !hasInfo("전화") && !hasInfo("휴대폰") ? ch.phone : "";

  return (
    <main className="mx-auto max-w-6xl px-5 pt-6 md:px-8">
      <Ld data={mentorSummary(m)}/>
      <Link
        href="/?tab=mentor"
        className="inline-flex items-baseline gap-2 rounded-full border border-ink/10 bg-white px-5 py-2.5 text-[15px] font-bold text-mute shadow-sm transition-colors hover:border-ink hover:bg-ink hover:text-white"
      >
        <span aria-hidden="true">←</span>
        멘토 목록
      </Link>

      <div className="mt-3">
        <SheetTabs mentor={m.slug} mentorName={m.name} sheets={sheets} active={sheet} />
      </div>

      {project ? (
        <section aria-label={`${m.name} ${project ? project.name : "멘토링 일정"}`} className={`rounded-b-3xl rounded-tr-3xl border border-t-4 border-ink/15 ${tone.line} bg-white/60 p-3 sm:p-5`}>
          {/* 머리 띠: 큰 영문 단어 하나. 멘토는 옆 프로필 탭에 있어 카드를 따로 두지 않는다. 멘토링 이름·진행 방식은 띠 아래 제목 줄에 한 번만 */}
          <div className="night-head flex min-h-24 items-end rounded-2xl px-5 pb-3 pt-4 md:min-h-28 md:px-7">
            <span aria-hidden="true" className="night-word font-display text-[clamp(2.75rem,7vw,5rem)] leading-none">PROJECT</span>
          </div>
          <div className="mb-4 mt-5 flex flex-wrap items-center gap-x-3 gap-y-2 px-1">
            <h1 className="text-[28px] font-bold leading-tight tracking-tight">{project.name}</h1>
            <Pill tone="blue">{formatLabel(project)}</Pill>
          </div>
          <ScheduleSheet mentor={m} project={project} me={me} />
        </section>
      ) : (
      <div className={`rounded-b-3xl rounded-tr-3xl border border-t-4 border-ink/15 ${PROFILE_TONE.line} bg-white/60 p-3 pb-6 sm:p-5 sm:pb-8`}>

      {/* 멘토 프로필: 맨 위 커버는 멘토 채널(이름 · 색 · 배경)대로 */}
      <section className="motion-surface overflow-hidden">
        {branded ? (
          <div className={`relative flex min-h-40 flex-col justify-end overflow-hidden px-6 pb-5 pt-8 md:min-h-52 md:px-8 ${cover.holo ? "holo" : ""}`} style={cover.style}>
            {cover.holo && <span aria-hidden="true" className="dots absolute inset-0 opacity-40" />}
            <p className={`relative ${brandFont(ch?.brand ?? "")} text-[clamp(2.5rem,7vw,4.75rem)] leading-none ${cover.light ? "" : "text-white/95 drop-shadow-[0_8px_22px_rgba(10,20,50,0.35)]"}`}>{ch?.brand || "PROFILE"}</p>
            {ch?.tagline && <p className={`relative mt-2 text-base font-bold md:text-lg ${cover.light ? "" : "text-white/90"}`}>{ch.tagline}</p>}
          </div>
        ) : (
          <div className="night-head flex h-24 items-end px-6 pb-3 md:h-32 md:px-8">
            <span aria-hidden="true" className="night-word font-display text-[clamp(3.25rem,8vw,5.5rem)] leading-none">PROFILE</span>
          </div>
        )}
        <div className="grid gap-6 p-6 md:grid-cols-[9rem_1.1fr_1fr] md:items-center md:p-8">
          {/* eslint-disable-next-line @next/next/no-img-element */}
          <img src={m.photo} alt={`${m.name} 멘토 사진`} width={600} height={800} className="h-44 w-32 rounded-2xl object-cover shadow-lg md:h-48 md:w-36" />
          <div>
            <h1 className={`flex flex-wrap items-baseline gap-x-3 ${T.title}`}>
              {m.name}
              {(m.hanja || m.en) && <span className={`${T.small} tracking-normal text-mute`}>{[m.hanja, m.en].filter(Boolean).join(" · ")}</span>}
            </h1>
            <p className={`mt-2 ${T.heading}`}>{m.title}</p>
            <Views item={"mentor:" + m.slug} className={`mt-1 block ${T.small} text-mute`} />
            <Viewed item={"mentor:" + m.slug} />
            {/* 프로필을 보고 가장 많이 할 일: 스크롤 없이 보이는 자리에 둔다 */}
            <Link prefetch={false} href={`/mentoring/mentors/${m.slug}/inquiry`} className={`my-4 ${planet.light}`}>상담 신청<Orb /></Link>
            {/* 함께하는 행사: 누르면 행사 페이지로 */}
            {eventsOfIn(m.slug, settings).filter((ev) => !eventHidden(ev.slug, settings) && (ev.speakers.includes(m.slug) || openCrew(ev, settings).includes(m.slug))).map((ev) => (
              <Link key={ev.slug} href={eventPath(ev.slug)} className="mr-2 mt-3 inline-flex min-h-10 items-center gap-1.5 rounded-xl bg-[#edf3ff] px-3.5 text-[13px] font-bold text-planet-ink underline-offset-4 hover:underline">
                {eventName(ev)} {[ev.speakers.includes(m.slug) && "연사", openCrew(ev, settings).includes(m.slug) && "멘토"].filter(Boolean).join("·")}
              </Link>
            ))}
            <p className={`mt-3 ${T.body} text-mute`}>{m.summary}</p>
            {p?.research && <p className={`mt-3 ${T.body} text-mute`}>{p.research}</p>}
          </div>
          {p && (
            <div>
            <dl className="grid grid-cols-[5.5rem_1fr] items-baseline gap-x-3 gap-y-2.5">
              {p.info.map((i) => (
                <div key={i.label} className="contents">
                  <dt>{INFO_EN[i.label] ? <Tag>{INFO_EN[i.label]}</Tag> : <span className={`${T.small} text-mute`}>{i.label}</span>}</dt>
                  <dd className={`${T.body} break-all`}>{i.value}</dd>
                </div>
              ))}
              {/* 채널에서 '보이기'를 켠 연락처 (프로필 정보에 같은 줄이 없을 때만) */}
              {shownEmail && (
                <div className="contents">
                  <dt><Tag>EMAIL</Tag></dt>
                  <dd className={`${T.body} break-all`}><a href={`mailto:${shownEmail}`} className="font-semibold text-planet-ink underline-offset-2 hover:underline">{shownEmail}</a></dd>
                </div>
              )}
              {shownPhone && (
                <div className="contents">
                  <dt><Tag>PHONE</Tag></dt>
                  <dd className={T.body}><a href={`tel:${shownPhone.replace(/[^\d+]/g, "")}`} className="font-semibold text-planet-ink underline-offset-2 hover:underline">{shownPhone}</a></dd>
                </div>
              )}
            </dl>
            {/* 프로필 PDF(기관 기안용) · SNS 채널 */}
            <ProfileLinks slug={m.slug} sns={p.sns ?? []} />
            </div>
          )}
        </div>
      </section>

      {p && p.videos.length > 0 && (
        <section className="mt-14">
          <SectionLabel en="VIDEOS" ko="사업계획서 강의 영상" enOnly inset />
          <div className="mt-5 grid gap-4 md:grid-cols-3">
            {p.videos.map((v) => (
              <a key={v.url} href={v.url} target="_blank" rel="noopener noreferrer" className="motion-surface group block overflow-hidden">
                <div className="relative aspect-video overflow-hidden">
                  {/* eslint-disable-next-line @next/next/no-img-element */}
                  <img src={videoImage(v)} alt={`${v.channel} 강의 화면`} className="h-full w-full object-cover transition-transform duration-500 group-hover:scale-105" />
                  <span className="absolute inset-0 bg-gradient-to-b from-transparent via-transparent to-ink/50" />
                  <span className="absolute left-1/2 top-1/2 grid h-12 w-12 -translate-x-1/2 -translate-y-1/2 place-items-center rounded-full bg-white/90 text-planet shadow-lg">▶</span>
                  <Pill tone="ink" className="absolute bottom-2.5 left-3">{v.channel}</Pill>
                </div>
                <div className="border-t-[3px] border-planet/70 p-4">
                  <p className={`${T.caption} text-mute`}>{v.note}</p>
                  <p className={`mt-1 ${T.heading}`}>{v.topic}</p>
                </div>
              </a>
            ))}
          </div>
        </section>
      )}

      {p?.specialties && (
        <section className="mt-14">
          <SectionLabel en="EXPERTISE" ko="전문 분야" enOnly inset />
          <div className="mt-5 grid gap-4 md:grid-cols-3">
            {specialties.map((s, i) => (
              <div key={s.id} className="motion-surface">
                <div className="p-5">
                  <Num className="holo-ink">0{i + 1}</Num>
                  <p className={`mt-2 ${T.heading}`}>{s.title}</p>
                  <p className={`mt-1 ${T.small} text-mute`}>{s.outcome}</p>
                  <ul className="mt-3 flex flex-wrap gap-1.5">
                    {s.features.map((f) => (
                      <li key={f}>
                        <Pill>{f}</Pill>
                      </li>
                    ))}
                  </ul>
                </div>
              </div>
            ))}
          </div>
        </section>
      )}

      {/* 대표 멘토의 일: 멘토단 서비스와 따로 맡는 프로젝트 의뢰 */}
      {p?.specialties && (
        <section id="project" aria-labelledby="project-heading" className="mt-14 scroll-mt-24">
          <SectionLabel id="project-heading" en="PROJECT" ko="프로젝트 의뢰" enOnly inset />
          <div className="motion-surface mt-5 flex flex-col gap-5 p-5 sm:p-7 md:flex-row md:items-center md:justify-between">
            <div>
              <p className={T.heading}>PMF 검증 · MVP 제작 · IR 자료 준비</p>
            </div>
            <div className="flex shrink-0 flex-wrap items-center gap-3">
              <SpaceLink to="project" label="3D로 범위 설계하기" />
              <Link href="/mentoring/inquiry" className={planet.light}>
                프로젝트 의뢰하기<Orb />
              </Link>
            </div>
          </div>
        </section>
      )}

      {p && (
        <section id="mentor-history" aria-labelledby="mentor-history-heading" className="mt-14 scroll-mt-24">
          <SectionLabel id="mentor-history-heading" en="CAREER" ko="멘토 이력" enOnly inset />
          <div className="mt-5 grid gap-4 lg:grid-cols-2">
            <div className="space-y-4">
              {p.startups && (
                <div className="motion-surface p-5">
                  <CardLabel en="STARTUPS" ko="창업 이력" enOnly />
                  <FoldList name="창업 이력" count={p.startups.length}>
                  <ul className="mt-3 space-y-2">
                    {p.startups.map((s, i) => (
                      <li key={s.org} className="relative overflow-hidden rounded-xl bg-sky-0 py-2.5 pl-5 pr-3">
                        <span className={`absolute inset-y-0 left-0 w-1.5 ${i === 0 ? "bg-gradient-to-b from-[#3a74e0] via-[#7454f0] to-[#1595ad]" : "bg-ink/10"}`} />
                        <p className={`${T.caption} text-mute`}>
                          {s.period} · {s.field}
                        </p>
                        <p className="mt-1 flex flex-wrap items-center gap-2">
                          <span className={T.strong}>{s.org}</span>
                          <Pill tone="blue">{s.role}</Pill>
                        </p>
                      </li>
                    ))}
                  </ul>
                  </FoldList>
                </div>
              )}
              {(p.education.length > 0 || p.pools.length > 0) && (
              <div className="motion-surface p-5">
                {p.education.length > 0 && <>
                <CardLabel en="EDUCATION" ko="학력 · 자격" enOnly />
                <FoldList name="학력 · 자격" count={p.education.length}>
                <ul className="mt-2 divide-y divide-ink/10">
                  {p.education.map((e) => (
                    <li key={e.name + e.period} className={`grid ${e.period ? "grid-cols-[7.5rem_1fr]" : "grid-cols-1"} items-baseline gap-x-3 py-2.5 max-sm:grid-cols-1`}>
                      {e.period && <span className={`${T.caption} text-mute`}>{e.period}</span>}
                      <span className="flex flex-wrap items-center gap-2">
                        <span className={T.body}>{e.name}</span>
                        <Pill>{e.note}</Pill>
                      </span>
                    </li>
                  ))}
                </ul>
                </FoldList>
                </>}
                {p.pools.length > 0 && <>
                <div className={p.education.length > 0 ? "mt-5" : undefined}>
                  <CardLabel en="POOLS" ko="스타트업 멘토 풀 등록" enOnly />
                </div>
                <FoldList name="멘토 풀" count={p.pools.length}>
                <ul className="mt-2 divide-y divide-ink/10">
                  {p.pools.map((x) => (
                    <li key={x.org + x.role} className="grid grid-cols-[7.5rem_1fr] items-baseline gap-x-3 py-2.5 max-sm:grid-cols-1">
                      <span className={`${T.caption} text-mute`}>{x.period}</span>
                      <span className={T.body}>
                        <b className="font-bold">{x.org}</b> <span className="text-mute">· {x.role}</span>
                      </span>
                    </li>
                  ))}
                </ul>
                </FoldList>
                </>}
              </div>
              )}
            </div>
            <div className="motion-surface p-5">
              <CardLabel en="EXPERIENCE" ko="주요 경력" enOnly />
              <FoldList name="경력" count={p.career.length}>
              <ul className="mt-2 divide-y divide-ink/10">
                {p.career.map((c, i) => (
                  <li key={i} className="grid grid-cols-[1fr_auto] items-end gap-x-3 py-2.5">
                    <span>
                      <span className={`block ${T.caption} text-mute`}>{c.period}</span>
                      <span className={T.body}>
                        <b className="font-bold">{c.org}</b> <span className="text-mute">· {c.duty}</span>
                      </span>
                    </span>
                    <Pill tone="blue">{c.pos}</Pill>
                  </li>
                ))}
              </ul>
              </FoldList>
              {p.records && (
                <a href="#institution-activity" className={`mt-5 flex items-center justify-between rounded-2xl bg-sky-0 px-4 py-3 ${T.strong} text-planet-ink hover:bg-sky-1`}>
                  기관 멘토링·강의 이력 보기 <span aria-hidden="true">↓</span>
                </a>
              )}
            </div>
          </div>
          {p.records && <InstitutionActivity records={p.records} />}
        </section>
      )}
      </div>
      )}
    </main>
  );
}
