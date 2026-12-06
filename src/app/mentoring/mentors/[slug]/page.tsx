import type { Metadata } from "next";
import Link from "next/link";
import { notFound } from "next/navigation";
import { findMentor } from "@/content/mentors";
import { specialties } from "@/content/site";
import { InstitutionActivity } from "../InstitutionActivity";
import { SheetTabs, type SheetInfo } from "../SheetTabs";
import { ScheduleSheet } from "../../ScheduleSheet";
import { getStore } from "@/lib/mentoring/store";
import { PROFILE_TONE, projectTone } from "@/lib/mentoring/palette";
import { hasGroups, hasOneOnOne, type Project } from "@/lib/mentoring/config";

/** 시트 탭·머리띠에 쓰는 진행 방식: "팀당 3회차", "그룹 멘토링", "팀당 3회차 · 그룹" */
const formatLabel = (p: Project) => [hasOneOnOne(p) ? `팀당 ${p.sessions}회차` : "", hasGroups(p) ? (hasOneOnOne(p) ? "그룹" : "그룹 멘토링") : ""].filter(Boolean).join(" · ") || `팀당 ${p.sessions}회차`;

// 프로젝트 시트는 예약 상태가 바로 보여야 하므로 매번 새로 그린다.
// 일반 '멘토링 일정' 시트는 멘토 전용 전체 보기로 바뀌어 멘티 화면에는 없다.
export const dynamic = "force-dynamic";

export async function generateMetadata({ params }: { params: Promise<{ slug: string }> }): Promise<Metadata> {
  const m = findMentor((await params).slug);
  return { title: m ? `${m.name} 멘토 | 온에어플래닛 멘토링` : "멘토 | 온에어플래닛 멘토링" };
}

export default async function MentorProfilePage({
  params,
  searchParams,
}: {
  params: Promise<{ slug: string }>;
  searchParams: Promise<{ sheet?: string | string[] }>;
}) {
  const m = findMentor((await params).slug);
  if (!m) notFound();
  const p = m.profile;
  const store = getStore();
  const projects = store ? await store.listProjects(m.slug) : [];
  const sheets: SheetInfo[] = [
    { id: "profile", label: "프로필", en: "PROFILE", tone: PROFILE_TONE },
    ...projects.map((x) => ({ id: `p-${x.id}`, label: x.name, en: hasOneOnOne(x) ? `${x.sessions}회차` : "GROUP", tone: projectTone(x.color), done: x.status === "completed" })),
  ];
  const requested = (await searchParams).sheet;
  const sheet = sheets.find((s) => s.id === requested && s.id !== "profile")?.id ?? "profile";
  const project = projects.find((x) => `p-${x.id}` === sheet) ?? null;
  const tone = sheets.find((s) => s.id === sheet)!.tone;

  return (
    <main className="mx-auto max-w-6xl px-5 pt-6 md:px-8">
      <Link
        href="/mentoring/mentors"
        className="group inline-flex items-baseline gap-2 rounded-full border border-ink/10 bg-white px-5 py-2.5 text-sm font-black text-mute shadow-sm transition-colors hover:border-ink hover:bg-ink hover:text-white"
      >
        <span aria-hidden="true">←</span>
        멘토 목록
        <span className="font-mono text-[10px] tracking-[0.18em] text-mute/70 group-hover:text-planet-soft">MENTORS</span>
      </Link>

      <div className="mt-3">
        <SheetTabs mentor={m.slug} mentorName={m.name} sheets={sheets} active={sheet} />
      </div>

      {project ? (
        <section aria-label={`${m.name} ${project ? project.name : "멘토링 일정"}`} className={`rounded-b-3xl rounded-tr-3xl border border-t-4 border-ink/15 ${tone.line} bg-white/60 p-3 sm:p-5`}>
          <div className="holo relative mb-4 flex min-h-24 items-end justify-between gap-4 overflow-hidden rounded-2xl px-5 pb-3 pt-4 md:min-h-28 md:px-7">
            <span aria-hidden="true" className="dots absolute inset-0 opacity-40" />
            <span className="relative">
              {project && (
                <span className={`mb-1 inline-flex items-center gap-1.5 rounded-full ${tone.solid} px-3 py-1 text-xs font-black text-white`}>
                  PROJECT · {project.name} · {formatLabel(project)}
                </span>
              )}
              <span aria-hidden="true" className="block font-display text-[clamp(2.75rem,7vw,5rem)] leading-none text-white/90 drop-shadow-[0_8px_20px_rgba(40,80,160,0.25)]">{project ? "PROJECT" : "SCHEDULE"}</span>
            </span>
            <span className="relative flex items-center gap-3 rounded-2xl bg-white/85 py-1.5 pl-1.5 pr-4 shadow-sm backdrop-blur">
              {/* eslint-disable-next-line @next/next/no-img-element */}
              <img src={m.photo} alt="" width={600} height={800} className="h-12 w-9 rounded-lg object-cover" />
              <span>
                <b className="block text-sm">{m.name} 멘토</b>
                <span className="text-[11px] font-semibold text-mute">{project ? `${project.name} 일정` : "멘토링 일정"} · {project && !hasOneOnOne(project) ? "그룹 멘토링" : "1시간 단위"}</span>
              </span>
            </span>
          </div>
          <ScheduleSheet mentor={m} project={project} />
        </section>
      ) : (
      <div className={`rounded-b-3xl rounded-tr-3xl border border-t-4 border-ink/15 ${PROFILE_TONE.line} bg-white/60 p-3 pb-6 sm:p-5 sm:pb-8`}>

      {/* 멘토 프로필 */}
      <section className="motion-surface overflow-hidden">
        <div className="holo relative flex h-24 items-end overflow-hidden px-6 pb-3 md:h-28 md:px-8" aria-hidden="true">
          <span className="font-display text-[clamp(3.25rem,8vw,5.5rem)] leading-none text-white/90 drop-shadow-[0_8px_20px_rgba(40,80,160,0.25)]">PROFILE</span>
          <span className="dots absolute inset-0 opacity-40" />
        </div>
        <div className="grid gap-6 p-6 md:grid-cols-[9rem_1.1fr_1fr] md:items-center md:p-8">
          {/* eslint-disable-next-line @next/next/no-img-element */}
          <img src={m.photo} alt={`${m.name} 멘토 사진`} width={600} height={800} className="h-44 w-32 rounded-2xl object-cover shadow-lg md:h-48 md:w-36" />
          <div>
            <p className="motion-kicker">멘토 소개</p>
            <h1 className="mt-1 text-4xl font-black tracking-tight">
              {m.name}
              {(m.hanja || m.en) && (
                <span className="ml-3 font-mono text-sm font-medium tracking-wide text-mute">{[m.hanja, m.en].filter(Boolean).join(" · ")}</span>
              )}
            </h1>
            <p className="mt-2 text-lg font-extrabold text-planet-ink">{m.title}</p>
            <p className="mt-3 text-sm leading-relaxed text-mute">{m.summary}</p>
            {p?.research && <p className="mt-3 text-sm leading-relaxed text-mute">{p.research}</p>}
          </div>
          {p && (
            <dl className="grid grid-cols-[5.5rem_1fr] gap-x-3 gap-y-1.5 text-sm">
              {p.info.map((i) => (
                <div key={i.label} className="contents">
                  <dt className="pt-0.5 font-mono text-[11px] tracking-wider text-mute">{i.label}</dt>
                  <dd className="font-semibold">{i.value}</dd>
                </div>
              ))}
            </dl>
          )}
        </div>
      </section>

      {p && p.videos.length > 0 && (
        <section className="mt-14">
          <p className="motion-kicker">창업 교육 영상</p>
          <h2 className="motion-heading mt-1">
            <span className="title-gradient">사업계획서 강의, 영상으로 공개되어 있습니다</span>
          </h2>
          <div className="mt-5 grid gap-4 md:grid-cols-3">
            {p.videos.map((v) => (
              <a key={v.url} href={v.url} target="_blank" rel="noopener noreferrer" className="motion-surface group block overflow-hidden">
                <div className="relative aspect-video overflow-hidden">
                  {/* eslint-disable-next-line @next/next/no-img-element */}
                  <img src={v.image} alt={`${v.channel} 강의 화면`} className="h-full w-full object-cover transition-transform duration-500 group-hover:scale-105" />
                  <span className="absolute inset-0 bg-gradient-to-b from-transparent via-transparent to-ink/50" />
                  <span className="absolute left-1/2 top-1/2 grid h-12 w-12 -translate-x-1/2 -translate-y-1/2 place-items-center rounded-full bg-white/90 text-planet shadow-lg">▶</span>
                  <span className="absolute bottom-2.5 left-3 rounded-full bg-planet-ink/90 px-2.5 py-0.5 text-[11px] font-bold text-white">{v.channel}</span>
                </div>
                <div className="border-t-[3px] border-planet/70 p-4">
                  <p className="font-mono text-[11px] text-mute">{v.note}</p>
                  <p className="mt-1 font-black leading-snug">{v.topic}</p>
                </div>
              </a>
            ))}
          </div>
        </section>
      )}

      {p?.specialties && (
        <section className="mt-14">
          <p className="motion-kicker">전문 분야</p>
          <div className="mt-3 grid gap-4 md:grid-cols-3">
            {specialties.map((s, i) => (
              <div key={s.id} className="motion-surface overflow-hidden">
                <div className="holo relative flex h-14 items-end overflow-hidden px-4 pb-1.5" aria-hidden="true">
                  <span className="font-display text-3xl leading-none text-white/90">0{i + 1}</span>
                  <span className="dots absolute inset-0 opacity-40" />
                </div>
                <div className="p-4">
                  <p className="text-lg font-black text-planet-ink">{s.title}</p>
                  <p className="mt-1 text-sm font-bold">{s.outcome}</p>
                  <ul className="mt-3 flex flex-wrap gap-1.5">
                    {s.features.map((f) => (
                      <li key={f} className="rounded-full border border-ink/10 px-2.5 py-0.5 text-xs font-semibold">
                        {f}
                      </li>
                    ))}
                  </ul>
                </div>
              </div>
            ))}
          </div>
        </section>
      )}

      {p && (
        <section id="mentor-history" aria-labelledby="mentor-history-heading" className="mt-14 scroll-mt-24">
          <h2 id="mentor-history-heading" className="motion-heading"><span className="title-gradient">멘토 이력</span></h2>
          <div className="mt-5 grid gap-4 lg:grid-cols-2">
            <div className="space-y-4">
              {p.startups && (
                <div className="motion-surface p-5">
                  <h3 className="motion-kicker">창업 이력</h3>
                  <ul className="mt-2 space-y-2">
                    {p.startups.map((s, i) => (
                      <li key={s.org} className="relative overflow-hidden rounded-xl bg-sky-0 py-2.5 pl-5 pr-3">
                        <span className={`absolute inset-y-0 left-0 w-1.5 ${i === 0 ? "bg-gradient-to-b from-[#3a74e0] via-[#7454f0] to-[#1595ad]" : "bg-ink/10"}`} />
                        <p className="font-mono text-[11px] text-mute">
                          {s.period} · {s.field}
                        </p>
                        <p className="font-black">
                          {s.org} <span className="ml-1 text-sm font-bold text-planet-ink">{s.role}</span>
                        </p>
                      </li>
                    ))}
                  </ul>
                </div>
              )}
              <div className="motion-surface p-5">
                <h3 className="motion-kicker">학력 · 자격</h3>
                <ul className="mt-2 divide-y divide-ink/10 text-sm">
                  {p.education.map((e) => (
                    <li key={e.name} className="flex flex-wrap justify-between gap-x-3 py-2">
                      <span className="font-mono text-xs text-mute">{e.period}</span>
                      <span className="flex-1 font-bold">{e.name}</span>
                      <span className="text-xs font-bold text-planet-ink">{e.note}</span>
                    </li>
                  ))}
                </ul>
                <h3 className="motion-kicker mt-4">스타트업 멘토 풀 등록</h3>
                <ul className="mt-2 divide-y divide-ink/10 text-sm">
                  {p.pools.map((x) => (
                    <li key={x.org + x.role} className="flex flex-wrap gap-x-3 py-2">
                      <span className="w-24 font-mono text-xs text-mute">{x.period}</span>
                      <span>
                        <b>{x.org}</b> <span className="text-mute">· {x.role}</span>
                      </span>
                    </li>
                  ))}
                </ul>
              </div>
            </div>
            <div className="motion-surface p-5">
              <h3 className="motion-kicker">주요 경력</h3>
              <ul className="mt-2 divide-y divide-ink/10 text-sm">
                {p.career.map((c) => (
                  <li key={c.org + c.period} className="grid grid-cols-[1fr_auto] gap-x-3 py-2.5">
                    <span>
                      <span className="block font-mono text-[11px] text-mute">{c.period}</span>
                      <b>{c.org}</b> <span className="text-mute">· {c.duty}</span>
                    </span>
                    <span className="self-end text-xs font-bold text-planet-ink">{c.pos}</span>
                  </li>
                ))}
              </ul>
              {p.records && (
                <a href="#institution-activity" className="mt-5 flex items-center justify-between rounded-2xl bg-sky-0 px-4 py-3 text-sm font-bold text-planet-ink hover:bg-sky-1">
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
