import type { Metadata } from "next";
import Link from "next/link";
import { notFound } from "next/navigation";
import { findEvent, type EventSession } from "@/content/events";
import { findMentor, type Mentor } from "@/content/mentors";
import { mentorsReady } from "@/lib/mentoring/store";
import { MentorCard } from "../../MentorCard";
import { Pill, SectionLabel, T } from "../../ui";
import { eventDate, eventStatus, liveSession } from "../format";

// 행사 당일에는 '지금 진행 중' 순서가 바뀌므로 매번 새로 그린다
export const dynamic = "force-dynamic";

export async function generateMetadata({ params }: { params: Promise<{ slug: string }> }): Promise<Metadata> {
  const e = findEvent((await params).slug);
  if (!e) return { title: "행사 | 온에어플래닛" };
  const title = `${e.title} · ${e.subtitle}`;
  const description = `${eventDate(e.date)} ${e.start}–${e.end} · ${e.venue.name}. ${e.tagline}`;
  return { title: `${title} | 온에어플래닛`, description, openGraph: { title, description, images: [e.poster] } };
}

const anchor = (slug: string) => `person-${slug}`;

export default async function EventPage({ params }: { params: Promise<{ slug: string }> }) {
  await mentorsReady();
  const e = findEvent((await params).slug);
  if (!e) notFound();
  const status = eventStatus(e);
  const live = liveSession(e);
  const people = (slugs: string[]) => slugs.map((s) => findMentor(s)).filter((m): m is Mentor => Boolean(m));
  const speakers = people(e.speakers);
  const crew = people(e.mentors);
  const talkOf = (slug: string) => e.sessions.find((s) => s.speaker === slug);

  const jumps = [
    { href: "#timetable", label: "시간표" },
    speakers.length > 0 && { href: "#speakers", label: "연사" },
    crew.length > 0 && { href: "#mentors", label: "멘토단" },
    { href: "#venue", label: "오시는 길" },
  ].filter((x): x is { href: string; label: string } => Boolean(x));

  return (
    <main className="mx-auto max-w-6xl px-5 pt-6 md:px-8 md:pt-10">
      {/* 첫 화면: 행사 이름 · 일시 · 장소 · 포스터 */}
      <section className="holo holo-dots relative overflow-hidden rounded-[1.75rem] p-5 text-ink ring-1 ring-ink/10 sm:p-7 md:p-9">
        <div className="relative grid gap-6 md:grid-cols-[1fr_15rem] md:items-center lg:grid-cols-[1fr_17rem]">
          <div className="min-w-0">
            <p className="flex flex-wrap items-center gap-2">
              <span className={`inline-flex min-h-7 items-center rounded-full px-3 text-xs font-black ${status.kind === "done" ? "bg-ink/10 text-ink/70" : "bg-planet-ink text-white"}`}>
                {status.kind === "today" && <span aria-hidden="true" className="mr-1.5 h-1.5 w-1.5 animate-pulse rounded-full bg-white" />}
                {status.label}
              </span>
              <span className="font-display text-sm tracking-[0.08em] text-planet-ink">EVENT</span>
            </p>
            <h1 className="mt-3 text-[clamp(2.5rem,7vw,4.25rem)] font-black leading-[1.02] tracking-tight">{e.title}</h1>
            <p className="mt-1 text-lg font-black text-planet-ink sm:text-xl">{e.subtitle}</p>
            <p className={`mt-3 ${T.body} text-ink/75`}>{e.tagline}</p>

            <dl className="mt-5 grid grid-cols-[3rem_1fr] gap-x-3 gap-y-2 rounded-2xl bg-white/65 p-4 text-[15px]">
              <dt className="font-display tracking-[0.06em] text-planet-ink">일시</dt>
              <dd className="font-bold">
                {eventDate(e.date)} <span className="whitespace-nowrap">{e.start} – {e.end}</span>
              </dd>
              <dt className="font-display tracking-[0.06em] text-planet-ink">장소</dt>
              <dd>
                <span className="font-bold">{e.venue.name}</span>
                <span className={`block ${T.small} text-mute`}>{e.venue.room}</span>
              </dd>
              <dt className="font-display tracking-[0.06em] text-planet-ink">순서</dt>
              <dd className="flex flex-wrap gap-1.5">
                {e.program.map((p) => (
                  <span key={p.label} className="inline-flex items-center gap-1 rounded-full bg-white px-2.5 py-0.5 text-[13px] font-bold ring-1 ring-ink/10">
                    <span aria-hidden="true">{p.icon}</span>
                    {p.label}
                  </span>
                ))}
              </dd>
            </dl>

            {live && (
              <a href="#timetable" className="mt-3 flex items-center gap-2 rounded-2xl bg-planet-ink px-4 py-3 text-sm font-bold text-white hover:brightness-110">
                <span aria-hidden="true" className="h-2 w-2 animate-pulse rounded-full bg-white" />
                지금 진행 중 · {live.start} {live.title}
              </a>
            )}

            <nav aria-label="행사 안내 바로 가기" className="mt-4 flex flex-wrap gap-2">
              {jumps.map((j) => (
                <a key={j.href} href={j.href} className="inline-flex min-h-10 items-center rounded-xl bg-white/80 px-3.5 text-sm font-bold text-planet-ink ring-1 ring-ink/10 hover:bg-white">
                  {j.label}
                </a>
              ))}
            </nav>
          </div>

          <a href={e.poster} target="_blank" rel="noopener" className="group mx-auto block w-48 max-w-full md:w-full" aria-label="행사 포스터 크게 보기 (새 창)">
            {/* eslint-disable-next-line @next/next/no-img-element */}
            <img src={e.poster} alt={`${e.title} 행사 포스터`} width={874} height={1240} className="w-full rounded-2xl shadow-[0_22px_44px_-22px_rgba(20,30,80,0.8)] transition-transform group-hover:-translate-y-0.5" />
            <span className={`mt-2 block text-center ${T.small} font-bold text-planet-ink`}>포스터 크게 보기 ↗</span>
          </a>
        </div>
      </section>

      {/* 시간표 */}
      <section id="timetable" aria-labelledby="timetable-heading" className="mt-14 scroll-mt-24">
        <SectionLabel
          id="timetable-heading"
          en="TIMETABLE"
          ko="시간표"
          inset
          aside={
            e.timetable && (
              <a href={e.timetable} target="_blank" rel="noopener" className={`${T.small} font-bold text-planet-ink hover:underline`}>
                시간표 원본 ↗
              </a>
            )
          }
        />
        <ol className="motion-surface mt-5 divide-y divide-ink/10 overflow-hidden">
          {e.sessions.map((s) => (
            <SessionRow key={s.start} s={s} live={live?.start === s.start} />
          ))}
        </ol>
      </section>

      {/* 연사 */}
      {speakers.length > 0 && (
        <section id="speakers" aria-labelledby="speakers-heading" className="mt-14 scroll-mt-24">
          <SectionLabel id="speakers-heading" en="SPEAKERS" ko="연사" inset />
          <div className="mt-5 grid gap-5 md:grid-cols-2">
            {speakers.map((m) => {
              const talk = talkOf(m.slug);
              return (
                <div key={m.slug} id={anchor(m.slug)} className="flex scroll-mt-24 flex-col [&>article]:flex-1">
                  <MentorCard
                    m={m}
                    label="SPEAKER"
                    note={
                      talk && (
                        <p className="flex flex-wrap items-center gap-2 rounded-xl bg-sky-0 px-3 py-2">
                          <span className={`${T.caption} font-bold text-planet-ink`}>
                            {talk.start} – {talk.end}
                          </span>
                          <span className={T.strong}>{talk.title}</span>
                          {talk.detail && <span className={`${T.small} text-mute`}>· {talk.detail}</span>}
                        </p>
                      )
                    }
                  />
                </div>
              );
            })}
          </div>
        </section>
      )}

      {/* 멘토단 */}
      {crew.length > 0 && (
        <section id="mentors" aria-labelledby="mentors-heading" className="mt-14 scroll-mt-24">
          <SectionLabel id="mentors-heading" en="MENTORS" ko="멘토단" inset aside={<span className={`${T.small} text-mute`}>오후 소그룹 멘토링을 함께합니다</span>} />
          <div className="mt-5 grid gap-5 md:grid-cols-2 lg:grid-cols-3">
            {crew.map((m) => (
              <div key={m.slug} id={anchor(m.slug)} className="flex scroll-mt-24 flex-col [&>article]:flex-1">
                <MentorCard m={m} />
              </div>
            ))}
          </div>
        </section>
      )}

      {/* 오시는 길 */}
      <section id="venue" aria-labelledby="venue-heading" className="mt-14 scroll-mt-24">
        <SectionLabel id="venue-heading" en="VENUE" ko="오시는 길" inset />
        <div className="motion-surface mt-5 grid gap-5 p-5 sm:grid-cols-[auto_1fr] sm:items-start md:p-6">
          <span aria-hidden="true" className="holo flex h-16 w-16 items-center justify-center rounded-2xl font-display text-2xl text-planet-ink">
            B1
          </span>
          <div>
            <p className={T.heading}>{e.venue.room}</p>
            <p className={`mt-0.5 ${T.body} text-mute`}>{e.venue.name}</p>
            <dl className="mt-4 grid grid-cols-[4.5rem_1fr] gap-x-3 gap-y-2 text-[15px]">
              <dt className={`${T.small} font-bold text-mute`}>주소</dt>
              <dd>{e.venue.address}</dd>
              <dt className={`${T.small} font-bold text-mute`}>지하철</dt>
              <dd>{e.venue.transit}</dd>
              <dt className={`${T.small} font-bold text-mute`}>현장 등록</dt>
              <dd>{e.venue.checkin}</dd>
            </dl>
            {e.venue.map && (
              <a
                href={e.venue.map}
                target="_blank"
                rel="noopener"
                className="mt-5 inline-flex min-h-11 items-center gap-1 rounded-full border border-planet-ink/25 bg-sky-1 px-4 text-sm font-bold text-planet-ink hover:border-planet-ink hover:bg-sky-2"
              >
                캠퍼스 약도 보기 <span aria-hidden="true">↗</span>
              </a>
            )}
          </div>
        </div>
      </section>

      <p className={`mt-12 text-center ${T.small} text-mute`}>
        {e.hosts.join(" · ")}
        <span className="mx-2 text-ink/20">|</span>
        <Link href="/mentoring/mentors" className="font-bold text-planet-ink hover:underline">
          전체 멘토 보기
        </Link>
      </p>
    </main>
  );
}

/** 시간표 한 줄: 시각 · 단계 · 순서 이름 · 내용, 연사가 있으면 연사 카드로 가는 작은 칩 */
function SessionRow({ s, live }: { s: EventSession; live: boolean }) {
  const speaker = s.speaker ? findMentor(s.speaker) : null;
  return (
    <li aria-current={live ? "step" : undefined} className={`grid grid-cols-[4.75rem_1fr] gap-x-3 px-4 py-4 sm:grid-cols-[7.5rem_1fr] sm:px-5 ${live ? "holo" : ""}`}>
      <div className="pt-0.5">
        <p className="text-[15px] font-black tabular-nums leading-tight">{s.start}</p>
        <p className={`${T.caption} text-mute`}>– {s.end}</p>
      </div>
      <div className="min-w-0">
        <p className="flex flex-wrap items-center gap-2">
          <span className={T.heading}>{s.title}</span>
          {s.stage && <Pill tone="blue">{s.stage}</Pill>}
          {live && <span className="inline-flex min-h-6 items-center rounded-full bg-planet-ink px-2.5 text-xs font-black text-white">진행 중</span>}
        </p>
        {s.detail && <p className={`mt-0.5 ${T.small} text-mute`}>{s.detail}</p>}
        {speaker && (
          <a href={`#${anchor(speaker.slug)}`} className="mt-2 inline-flex items-center gap-2 rounded-full bg-white py-1 pl-1 pr-3 text-[13px] font-bold ring-1 ring-ink/10 hover:ring-planet-ink/40">
            {/* eslint-disable-next-line @next/next/no-img-element */}
            <img src={speaker.photo} alt="" width={600} height={800} className="h-7 w-7 rounded-full object-cover object-top" />
            {speaker.name} <span className="font-normal text-mute">{speaker.title}</span>
          </a>
        )}
        {s.crew && (
          <a href="#mentors" className="mt-2 inline-flex min-h-8 items-center rounded-full bg-white px-3 text-[13px] font-bold text-planet-ink ring-1 ring-ink/10 hover:ring-planet-ink/40">
            멘토단 보기 ↓
          </a>
        )}
        {s.place && (
          <p className={`mt-2 ${T.small}`}>
            <span className="font-bold">{s.place.name}</span>
            {s.place.address && <span className="text-mute"> · {s.place.address}</span>}
            {s.place.map && (
              <>
                {" "}
                <a href={s.place.map} target="_blank" rel="noopener" className="font-bold text-planet-ink hover:underline">
                  지도 ↗
                </a>
              </>
            )}
          </p>
        )}
      </div>
    </li>
  );
}
