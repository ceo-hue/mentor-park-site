import type { Metadata } from "next";
import type { ReactNode } from "react";
import { notFound } from "next/navigation";
import { eventName, type EventSession, type MentorEvent } from "@/content/events";
import { findEventIn } from "@/lib/site/custom-events";
import { findMentor, type Mentor } from "@/content/mentors";
import { mentorsReady } from "@/lib/mentoring/store";
import { siteSettings } from "@/lib/site/settings";
import QRCode from "qrcode";
import { site } from "@/lib/mentoring/mails/layout";
import { eventHidden, siteSurveyPath, surveyModeOf } from "@/lib/site/overrides";
import { eventDate, eventStatus, liveSession } from "../../mentoring/events/format";
import { EventTicker, LiveStatus } from "../EventTicker";
import { CopyButton } from "../CopyButton";

// 행사 당일에는 '지금 진행 중' 순서가 바뀌므로 매번 새로 그린다
export const dynamic = "force-dynamic";

export async function generateMetadata({ params }: { params: Promise<{ slug: string }> }): Promise<Metadata> {
  const settings = await siteSettings();
  const e = findEventIn((await params).slug, settings);
  // 사이트 관리에서 닫은 행사는 제목도 알리지 않는다
  if (!e || eventHidden(e.slug, settings)) return { title: "행사" };
  const title = `${eventName(e)} · ${e.subtitle}`;
  const description = [`${eventDate(e.date)} ${e.start}–${e.end}`, e.venue?.name].filter(Boolean).join(" · ") + `. ${e.tagline}`;
  return { title, description, openGraph: { title, description, ...(e.poster ? { images: [e.poster] } : {}), siteName: eventName(e) } };
}

/** 포스터 색: 남색 바탕 · 하늘색 강조 */
const CYAN = "text-[#3fc8f4]";
/** 포스터의 점 무늬 */
const DOTS = { backgroundImage: "radial-gradient(rgba(120,170,255,0.18) 1px, transparent 1.4px)", backgroundSize: "14px 14px" };
const anchor = (slug: string) => `person-${slug}`;

export default async function EventPage({ params }: { params: Promise<{ slug: string }> }) {
  const [, settings] = await Promise.all([mentorsReady(), siteSettings()]);
  const e = findEventIn((await params).slug, settings);
  if (!e || eventHidden(e.slug, settings)) notFound();
  const status = eventStatus(e);
  const live = liveSession(e);
  const people = (slugs: string[]) => slugs.map((s) => findMentor(s)).filter((m): m is Mentor => Boolean(m));
  const speakers = people(e.speakers);
  const crew = people(e.mentors);
  // 설문: 사이트 관리에서 고른 방식 (사이트 설문이면 QR도 여기서 만든다)
  const wrap = e.wrapUp ?? {};
  const survey: SurveyLink =
    surveyModeOf(e, settings) === "link" && wrap.survey && wrap.surveyQr
      ? { href: wrap.survey, qr: wrap.surveyQr, external: true }
      : { href: siteSurveyPath(e.slug), qr: await QRCode.toDataURL(`${site()}${siteSurveyPath(e.slug)}`, { width: 600, margin: 1 }), external: false };

  const jumps = [
    { href: "#timetable", label: "시간표" },
    speakers.length > 0 && { href: "#speakers", label: "연사" },
    crew.length > 0 && { href: "#mentors", label: "멘토단" },
    e.venue && { href: "#venue", label: "오시는 길" },
    { href: "#submit", label: wrap.email ? "제출·설문" : "설문" },
  ].filter((x): x is { href: string; label: string } => Boolean(x));

  return (
    <div className="relative overflow-x-clip">
      {/* 바탕: 포스터처럼 남색 그라데이션 + 점 무늬 + 빛 번짐 */}
      <div aria-hidden="true" className="pointer-events-none absolute inset-0 bg-[radial-gradient(ellipse_at_50%_-10%,#2f2f9e_0%,#1b1863_42%,#16134d_75%)]" />
      <div aria-hidden="true" className="pointer-events-none absolute inset-x-0 top-0 h-[44rem] opacity-70" style={DOTS} />

      {/* 첫 화면: 위 띠부터 아래 띠까지가 휴대폰·PC 모두 화면 하나에 딱 맞는다 (크기는 화면 높이에 맞춰 줄어든다) */}
      <div className="relative flex min-h-svh flex-col">
        {/* 맨 꼭대기 띠: 아래 실시간 띠와 반대 방향으로 흐른다 */}
        <EventTicker
          top
          date={e.date}
          sessions={[]}
          items={[e.tagline, e.program.map((p) => p.label).join(" · "), `${eventName(e)} ${e.subtitle}`, e.hosts.join(" × ")].filter(Boolean)}
        />

        {/* 맨 위 작은 줄: 주최 · 행사 상태 (사이트 머리글 대신) */}
        <header className="relative mx-auto flex w-full max-w-5xl items-center justify-between gap-2 px-5 pt-[2.2svh] md:px-8">
          <p className="truncate whitespace-nowrap text-xs font-bold tracking-tight text-white/70 sm:text-[13px]">{e.hosts.join(" × ")}</p>
          <LiveStatus date={e.date} label={status.label} />
        </header>

        {/* 포스터처럼 큰 제목 + 일시 · 장소 · 프로그램 */}
        <section className="relative mx-auto flex w-full max-w-5xl flex-1 flex-col justify-center px-5 pb-[3svh] pt-[2.5svh] md:px-8">
          <Chevrons />
          {e.titleLead && <p className="mt-[1.6svh] text-[length:clamp(1.2rem,min(5.4vw,3.6svh),2.1rem)] font-black tracking-tight text-white/85">{e.titleLead}</p>}
          <h1 className="mt-[1.8svh] text-[length:clamp(2.75rem,min(15vw,11.5svh),7.25rem)] font-black leading-[0.95] tracking-[-0.03em]">
            <TitleWithColon text={e.title} />
          </h1>
          <p className={`mt-[1.6svh] text-[length:clamp(1.35rem,min(6vw,4.2svh),2.4rem)] font-black tracking-tight ${CYAN}`}>{e.subtitle}</p>
          <p className="mt-[1svh] text-sm font-medium text-white/70 sm:text-[15px]">{e.tagline}</p>

          <dl className="mt-[3.5svh] grid gap-x-8 gap-y-[2svh] sm:grid-cols-2">
            <PosterInfo label="일시">
              <span className="text-base font-bold sm:text-lg">{eventDate(e.date)}</span>
              <span className={`block text-sm font-bold sm:text-[15px] ${CYAN}`}>
                {e.start} – {e.end}
              </span>
            </PosterInfo>
            {e.venue && (
              <PosterInfo label="장소">
                <span className="text-base font-bold leading-snug sm:text-lg">{e.venue.name}</span>
                {e.venue.room && <span className={`block text-sm font-bold sm:text-[15px] ${CYAN}`}>{e.venue.room}</span>}
              </PosterInfo>
            )}
            <PosterInfo label="프로그램" wide>
              <span className="flex flex-wrap gap-1.5 sm:gap-2">
                {e.program.map((p) => (
                  <span key={p.label} className="inline-flex items-center gap-1 rounded-full bg-white/[0.08] px-2.5 py-0.5 text-[13px] font-bold ring-1 ring-white/15 sm:gap-1.5 sm:px-3 sm:py-1 sm:text-[15px]">
                    <span aria-hidden="true">{p.icon}</span>
                    {p.label}
                  </span>
                ))}
              </span>
            </PosterInfo>
          </dl>
        </section>

        {/* 실시간 띠: 초 단위 시계 + 지금 순서 + 흐르는 행사 정보 */}
        <EventTicker
          date={e.date}
          sessions={e.sessions.map(({ start, end, title }) => ({ start, end, title }))}
          items={[`${eventName(e)} ${e.subtitle}`, `${eventDate(e.date)} ${e.start}–${e.end}`, e.venue ? `${e.venue.name.replace(/\s*\(.*\)$/, "")} ${e.venue.room ?? ""}`.trim() : "", e.hosts.join(" × ")].filter(Boolean)}
        />
      </div>

      <main className="relative mx-auto max-w-5xl px-5 pb-16 md:px-8">
        {/* 바로 가기: 화면 위에 붙어 따라온다 */}
        <nav aria-label="행사 안내 바로 가기" className="sticky top-0 z-30 -mx-5 mt-2 px-5 py-3 md:-mx-8 md:px-8">
          <ul className="-my-1 flex gap-2 overflow-x-auto py-1 [scrollbar-width:none] [&::-webkit-scrollbar]:hidden">
            {jumps.map((j) => (
              <li key={j.href} className="shrink-0">
                <a href={j.href} className="inline-flex min-h-10 items-center rounded-xl bg-[#1d1a5c]/80 px-4 text-sm font-bold text-white ring-1 ring-white/10 backdrop-blur-sm hover:bg-white/10 hover:ring-[#3fc8f4]/60">
                  {j.label}
                </a>
              </li>
            ))}
          </ul>
        </nav>

        {/* 시간표: 포스터의 표처럼 단계 · 시각 · 순서 */}
        <Section id="timetable" en="TIMETABLE" ko="시간표">
          {/* 인쇄용 시간표처럼: 가로 포스터를 머리로 두고 바로 아래에 순서를 잇는다 */}
          <PosterPanel e={e}>
            <ol>
              {e.sessions.map((s, i) => (
                <SessionRow key={s.start} s={s} live={live?.start === s.start} first={i === 0} form={e.wrapUp?.form} wrapLabel={e.wrapUp?.email ? "제출 메일 · 설문 QR" : "설문 QR"} />
              ))}
            </ol>
          </PosterPanel>
        </Section>

        {speakers.length > 0 && (
          <Section id="speakers" en="SPEAKERS" ko="연사">
            <PosterPanel e={e}>
              <div className="grid gap-4 p-3 sm:p-5 md:grid-cols-2">
                {speakers.map((m) => (
                  <PersonCard key={m.slug} m={m} talk={e.sessions.find((s) => s.speaker === m.slug)} />
                ))}
              </div>
            </PosterPanel>
          </Section>
        )}

        {crew.length > 0 && (
          <Section id="mentors" en="MENTORS" ko="멘토단" aside={e.mentorsNote && <span className="text-[13px] text-white/60">{e.mentorsNote}</span>}>
            <PosterPanel e={e}>
              <div className="grid gap-4 p-3 sm:grid-cols-2 sm:p-5 lg:grid-cols-3">
                {crew.map((m) => (
                  <PersonCard key={m.slug} m={m} />
                ))}
              </div>
            </PosterPanel>
          </Section>
        )}

        {e.venue && (
          <Section id="venue" en="VENUE" ko="오시는 길">
            <Venue v={e.venue} />
          </Section>
        )}

        <Section id="submit" en={wrap.email ? "SUBMIT" : "SURVEY"} ko={wrap.email ? "사업계획서 제출 & 만족도 조사" : "만족도 조사"}>
          <WrapUp w={wrap} survey={survey} />
        </Section>

        <footer className="mt-16 flex flex-col items-center gap-3 text-center">
          <Chevrons small />
          <p className="text-[13px] font-bold text-white/55">{e.hosts.join(" · ")}</p>
        </footer>
      </main>
    </div>
  );
}

/** "Re:Start Up 한성" → 쌍점만 하늘색, "Up" 앞에서 줄 바꿈 */
function TitleWithColon({ text }: { text: string }) {
  const [head, ...rest] = text.split(":");
  const tail = rest.join(":");
  const [first, ...after] = tail.split(" ");
  return (
    <>
      {head}
      {rest.length > 0 && <span className={CYAN}>:</span>}
      {first}
      {after.length > 0 && (
        <>
          <br />
          {after.join(" ")}
        </>
      )}
    </>
  );
}

/** 포스터의 ▶▶▶ 장식 */
function Chevrons({ small = false }: { small?: boolean }) {
  return (
    <span aria-hidden="true" className={`flex gap-1 text-[#4d58d8] ${small ? "text-xs" : "text-base md:text-xl"}`}>
      {Array.from({ length: 6 }, (_, i) => (
        <span key={i}>▶</span>
      ))}
    </span>
  );
}

/** 포스터의 "• 일시  2026. 12. 09." 같은 한 칸 */
function PosterInfo({ label, wide = false, children }: { label: string; wide?: boolean; children: ReactNode }) {
  return (
    <div className={`grid grid-cols-[4.75rem_1fr] items-baseline gap-x-2.5 sm:grid-cols-[5.25rem_1fr] sm:gap-x-3 ${wide ? "sm:col-span-2" : ""}`}>
      <dt className={`text-sm font-black sm:text-[15px] ${CYAN}`}>
        <span aria-hidden="true">• </span>
        {label}
      </dt>
      <dd className="min-w-0">{children}</dd>
    </div>
  );
}

function Section({ id, en, ko, aside, children }: { id: string; en: string; ko: string; aside?: ReactNode; children: ReactNode }) {
  return (
    <section id={id} aria-labelledby={`${id}-heading`} className="mt-14 scroll-mt-20">
      <div className="mb-5 flex flex-wrap items-end justify-between gap-x-4 gap-y-1">
        <h2 id={`${id}-heading`} className="flex items-baseline gap-3">
          <span className={`font-display text-[32px] leading-none tracking-[0.03em] ${CYAN}`}>{en}</span>
          <span className="text-lg font-black">{ko}</span>
        </h2>
        {aside}
      </div>
      {children}
    </section>
  );
}

/** 가로 포스터를 머리로 둔 큰 판 (시간표 · 연사 · 멘토단이 같은 모양으로 보인다) */
function PosterPanel({ e, children }: { e: MentorEvent; children: ReactNode }) {
  return (
    <div className="overflow-hidden rounded-3xl bg-white/[0.05] ring-1 ring-white/10">
      {e.wide && (
        // eslint-disable-next-line @next/next/no-img-element
        <img src={e.wide} alt={[`${eventName(e)} ${e.subtitle}`, eventDate(e.date), e.venue?.name].filter(Boolean).join(" · ")} width={2000} height={400} className="block w-full border-b border-white/10" />
      )}
      {children}
    </div>
  );
}

/** 시간표 한 줄. 연사가 있으면 연사 카드로 가는 작은 칩 */
function SessionRow({ s, live, first, form, wrapLabel }: { s: EventSession; live: boolean; first: boolean; form?: FormFile; wrapLabel?: string }) {
  const speaker = s.speaker ? findMentor(s.speaker) : null;
  return (
    <li
      aria-current={live ? "step" : undefined}
      className={`grid grid-cols-[4.5rem_1fr] gap-x-3 px-4 py-4 sm:grid-cols-[5.5rem_7rem_1fr] sm:px-6 ${first ? "" : "border-t border-white/10"} ${live ? "bg-[#3fc8f4]/15 shadow-[inset_4px_0_0_#3fc8f4]" : ""}`}
    >
      <span className={`hidden pt-0.5 text-sm font-black sm:block ${CYAN}`}>{s.stage ?? ""}</span>
      <div className="pt-0.5">
        <p className="text-[15px] font-black tabular-nums leading-tight">{s.start}</p>
        <p className="text-xs tabular-nums text-white/50">– {s.end}</p>
      </div>
      <div className="min-w-0">
        <p className="flex flex-wrap items-center gap-2">
          <span className="text-lg font-bold leading-snug">{s.title}</span>
          {s.stage && <span className={`rounded-md bg-[#3fc8f4]/12 px-1.5 py-0.5 text-[11px] font-black sm:hidden ${CYAN}`}>{s.stage}</span>}
          {live && <span className="rounded-full bg-[#3fc8f4] px-2.5 py-0.5 text-xs font-black text-[#16134d]">진행 중</span>}
        </p>
        {s.detail && <p className="mt-0.5 text-[13px] leading-relaxed text-white/65">{s.detail}</p>}
        {speaker && (
          <a href={`#${anchor(speaker.slug)}`} className="mt-2 inline-flex items-center gap-2 rounded-full bg-white/10 py-1 pl-1 pr-3 text-[13px] font-bold ring-1 ring-white/15 hover:ring-[#3fc8f4]/60">
            {/* eslint-disable-next-line @next/next/no-img-element */}
            <img src={speaker.photo} alt="" width={600} height={800} className="h-7 w-7 rounded-full object-cover object-top" />
            {speaker.name} <span className="font-normal text-white/60">{speaker.title}</span>
          </a>
        )}
        {s.crew && (
          <a href="#mentors" className={`mt-2 inline-flex min-h-8 items-center rounded-full bg-white/10 px-3 text-[13px] font-bold ring-1 ring-white/15 hover:ring-[#3fc8f4]/60 ${CYAN}`}>
            멘토단 보기 ↓
          </a>
        )}
        {s.form && form && (
          <a href={form.href} download={form.name} className={`mt-2 inline-flex min-h-8 items-center gap-1 rounded-full bg-white/10 px-3 text-[13px] font-bold ring-1 ring-white/15 hover:ring-[#3fc8f4]/60 ${CYAN}`}>
            사업계획서 양식 받기 <span aria-hidden="true">↓</span>
          </a>
        )}
        {s.link && (
          <a href={s.link.href} target="_blank" rel="noopener" className="mt-2 inline-flex min-h-8 items-center gap-1 rounded-full bg-[#f6d98c]/10 px-3 text-[13px] font-bold text-[#f6d98c] ring-1 ring-[#f6d98c]/45 hover:ring-[#f6d98c]/80">
            {s.link.label} <span aria-hidden="true">↗</span>
          </a>
        )}
        {s.wrap && (
          <a href="#submit" className={`mt-2 inline-flex min-h-8 items-center rounded-full bg-white/10 px-3 text-[13px] font-bold ring-1 ring-white/15 hover:ring-[#3fc8f4]/60 ${CYAN}`}>
            {wrapLabel} ↓
          </a>
        )}
        {s.place && (
          <div className="mt-2 rounded-xl bg-white/[0.06] px-3 py-2.5 text-[13px] leading-relaxed ring-1 ring-white/10">
            <p>
              <span className="font-bold">{s.place.name}</span>
              {s.place.kind && <span className="text-white/60"> · {s.place.kind}</span>}
              {s.place.directions && <span className={`font-bold ${CYAN}`}> · {s.place.directions}</span>}
            </p>
            {s.place.address && <p className="text-white/65">{s.place.address}</p>}
            {(s.place.tel || s.place.map) && (
              <p className="mt-1.5 flex flex-wrap gap-2">
                {s.place.tel && (
                  <a href={`tel:${s.place.tel.replace(/[^0-9]/g, "")}`} className="inline-flex min-h-8 items-center rounded-full bg-white/10 px-3 font-bold ring-1 ring-white/15 hover:ring-[#3fc8f4]/60">
                    📞 {s.place.tel}
                  </a>
                )}
                {s.place.map && (
                  <a href={s.place.map} target="_blank" rel="noopener" className={`inline-flex min-h-8 items-center rounded-full bg-white/10 px-3 font-bold ring-1 ring-white/15 hover:ring-[#3fc8f4]/60 ${CYAN}`}>
                    지도 보기 ↗
                  </a>
                )}
              </p>
            )}
          </div>
        )}
      </div>
    </li>
  );
}

/** 연사·멘토 카드: 멘토 프로필에서 불러와 행사 화면 안에서 이력까지 펼쳐 본다 */
function PersonCard({ m, talk }: { m: Mentor; talk?: EventSession }) {
  const p = m.profile;
  const career = (p?.career ?? []).slice(0, 5);
  const education = (p?.education ?? []).slice(0, 3);
  return (
    <article id={anchor(m.slug)} className="flex scroll-mt-20 flex-col rounded-2xl bg-[#1f1c63]/80 p-5 ring-1 ring-white/10">
      <div className="flex items-center gap-4">
        {/* eslint-disable-next-line @next/next/no-img-element */}
        <img src={m.photo} alt={`${m.name} 사진`} width={600} height={800} className="h-24 w-[4.5rem] shrink-0 rounded-xl object-cover ring-1 ring-white/15" />
        <div className="min-w-0">
          <p className="text-2xl font-black tracking-tight">{m.name}</p>
          <p className={`mt-0.5 text-sm font-bold leading-snug ${CYAN}`}>{m.title}</p>
        </div>
      </div>
      {talk && (
        <p className="mt-4 rounded-xl bg-[#3fc8f4]/12 px-3 py-2 text-[13px] leading-relaxed ring-1 ring-[#3fc8f4]/25">
          <span className={`font-black tabular-nums ${CYAN}`}>
            {talk.start} – {talk.end}
          </span>{" "}
          <b>{talk.title}</b>
          {talk.detail && <span className="text-white/65"> · {talk.detail}</span>}
        </p>
      )}
      <p className="mt-4 text-sm leading-relaxed text-white/75">{m.summary}</p>
      <ul className="mt-3 flex flex-wrap gap-1.5">
        {m.tags.map((t) => (
          <li key={t} className="rounded-full bg-white/[0.08] px-2.5 py-0.5 text-xs font-bold text-white/85 ring-1 ring-white/10">
            {t}
          </li>
        ))}
      </ul>
      {(career.length > 0 || education.length > 0) && (
        <details className="group mt-auto pt-4">
          <summary className="flex min-h-11 cursor-pointer list-none items-center justify-center gap-1 rounded-xl text-sm font-bold ring-1 ring-white/20 hover:bg-white/10 [&::-webkit-details-marker]:hidden">
            이력 보기 <span aria-hidden="true" className="transition-transform group-open:rotate-180">▾</span>
          </summary>
          <ul className="mt-3 space-y-2 text-[13px] leading-snug">
            {career.map((c, i) => (
              <li key={i} className="flex gap-2">
                <span className={`mt-[0.45em] h-1 w-1 shrink-0 rounded-full bg-[#3fc8f4]`} />
                <span>
                  <b>{c.org}</b> <span className="text-white/70">{c.pos}</span>
                  {c.period && <span className="block text-xs text-white/45">{c.period}</span>}
                </span>
              </li>
            ))}
            {education.map((x, i) => (
              <li key={`e${i}`} className="flex gap-2 text-white/70">
                <span className="mt-[0.45em] h-1 w-1 shrink-0 rounded-full bg-white/40" />
                <span>
                  {x.name} {x.note && <span className="text-white/50">· {x.note}</span>}
                </span>
              </li>
            ))}
          </ul>
        </details>
      )}
    </article>
  );
}

function Venue({ v }: { v: NonNullable<MentorEvent["venue"]> }) {
  return (
    <div className="grid gap-5 rounded-3xl bg-white/[0.06] p-5 ring-1 ring-white/10 sm:grid-cols-[auto_1fr] sm:p-6">
      <span aria-hidden="true" className={`flex h-16 w-16 items-center justify-center rounded-2xl bg-[#3fc8f4]/12 font-display text-3xl ring-1 ring-[#3fc8f4]/30 ${CYAN}`}>
        {v.badge ?? "📍"}
      </span>
      <div>
        <p className="text-lg font-bold">{v.room ?? v.name}</p>
        {v.room && <p className="mt-0.5 text-[15px] text-white/70">{v.name}</p>}
        <dl className="mt-4 grid grid-cols-[4.5rem_1fr] gap-x-3 gap-y-2 text-[15px]">
          <dt className={`text-[13px] font-bold ${CYAN}`}>주소</dt>
          <dd>{v.address}</dd>
          <dt className={`text-[13px] font-bold ${CYAN}`}>교통</dt>
          <dd>{v.transit}</dd>
          <dt className={`text-[13px] font-bold ${CYAN}`}>현장 등록</dt>
          <dd>{v.checkin}</dd>
          {v.parking && (
            <>
              <dt className={`text-[13px] font-bold ${CYAN}`}>주차</dt>
              <dd>
                {v.parking}
                {v.parkingLink && (
                  <a href={v.parkingLink.href} target="_blank" rel="noopener" className={`mt-2 flex w-fit min-h-10 items-center gap-1 rounded-full bg-white/10 px-4 text-sm font-black ring-1 ring-[#3fc8f4]/50 hover:bg-white/15 ${CYAN}`}>
                    🚗 {v.parkingLink.label} <span aria-hidden="true">↗</span>
                  </a>
                )}
              </dd>
            </>
          )}
        </dl>
        {v.map && (
          <a href={v.map} target="_blank" rel="noopener" className="mt-5 inline-flex min-h-11 items-center gap-1 rounded-full bg-[#3fc8f4] px-5 text-sm font-black text-[#16134d] hover:brightness-110">
            {v.mapLabel ?? "지도 보기"} <span aria-hidden="true">↗</span>
          </a>
        )}
      </div>
    </div>
  );
}

type FormFile = NonNullable<NonNullable<MentorEvent["wrapUp"]>["form"]>;

type SurveyLink = { href: string; qr: string; external: boolean };

/** 행사 마무리: ① 사업계획서 제출 메일(있을 때) ② 만족도 조사 QR (발표 화면과 같은 구성) */
function WrapUp({ w, survey }: { w: NonNullable<MentorEvent["wrapUp"]>; survey: SurveyLink }) {
  const step = (n: number) => (
    <span aria-hidden="true" className="flex h-9 w-9 shrink-0 items-center justify-center rounded-full bg-[#3fc8f4] text-base font-black text-[#16134d] shadow-[0_0_16px_rgba(63,200,244,0.55)]">
      {n}
    </span>
  );
  const card = "rounded-2xl bg-[#1d1a5c]/70 p-5 ring-1 ring-[#3fc8f4]/45 sm:p-6";
  const chip = "inline-flex min-h-10 items-center gap-1 rounded-full px-4 text-sm font-black";
  return (
    <div className="grid gap-4 md:grid-cols-[1fr_17rem] md:gap-6">
      <div className="grid gap-4">
        {w.email && <div className={card}>
          <div className="flex items-center gap-3">
            {step(1)}
            <h3 className="text-lg font-black sm:text-xl">사업계획서 제출</h3>
          </div>
          <p className={`mt-4 break-all text-center text-[clamp(1.35rem,6.2vw,2.1rem)] font-black tracking-tight drop-shadow-[0_0_14px_rgba(63,200,244,0.55)] ${CYAN}`}>
            {w.email}
          </p>
          <div className="mt-4 flex flex-wrap justify-center gap-2">
            <a href={`mailto:${w.email}`} className={`${chip} bg-[#3fc8f4] text-[#16134d] hover:brightness-110`}>
              메일 보내기 <span aria-hidden="true">✉</span>
            </a>
            <CopyButton text={w.email} className={`${chip} text-white ring-1 ring-white/25 hover:bg-white/10`} />
          </div>
          {w.form && (
            <div className="mt-5 border-t border-white/10 pt-4">
              <a href={w.form.href} download={w.form.name} className="group flex items-center gap-3 rounded-xl bg-white/[0.06] p-3 ring-1 ring-white/15 hover:ring-[#3fc8f4]/60">
                <span aria-hidden="true" className="flex h-11 w-11 shrink-0 items-center justify-center rounded-lg bg-[#3fc8f4]/15 text-[11px] font-black text-[#3fc8f4] ring-1 ring-[#3fc8f4]/40">
                  HWP
                </span>
                <span className="min-w-0 flex-1">
                  <span className="block text-[15px] font-bold leading-snug">{w.form.name.replace(/\.hwp$/, "")}</span>
                  <span className="block text-xs text-white/60">{w.form.meta}</span>
                </span>
                <span className={`shrink-0 text-sm font-black ${CYAN}`}>
                  받기 <span aria-hidden="true">↓</span>
                </span>
              </a>
              <p className="mt-2 text-xs leading-relaxed text-white/60">
                {w.form.note}{" "}
                <a href={w.form.source} target="_blank" rel="noopener" className={`font-bold underline-offset-2 hover:underline ${CYAN}`}>
                  {w.form.sourceLabel} ↗
                </a>
              </p>
            </div>
          )}
        </div>}
        <div className={card}>
          <div className="flex items-center gap-3">
            {step(w.email ? 2 : 1)}
            <h3 className="text-lg font-black sm:text-xl">만족도 조사</h3>
          </div>
          <p className="mt-3 text-[15px] font-bold text-white/85">
            <span className="hidden md:inline">오른쪽 QR코드를 스캔하거나 버튼을 눌러 응답해 주세요</span>
            <span className="md:hidden">아래 버튼을 눌러 응답해 주세요</span>
            {w.minutes && <span className={CYAN}> (약 {w.minutes}분)</span>}
          </p>
          <a
            href={survey.href}
            {...(survey.external ? { target: "_blank", rel: "noopener" } : {})}
            className={`${chip} mt-4 bg-[#3fc8f4] text-[#16134d] hover:brightness-110`}
          >
            설문 응답하기 <span aria-hidden="true">{survey.external ? "↗" : "→"}</span>
          </a>
        </div>
      </div>

      <figure className="mx-auto flex w-full max-w-[17rem] flex-col items-center">
        <div className="w-full rounded-3xl bg-white p-4 ring-[6px] ring-[#3fc8f4] shadow-[0_0_36px_rgba(63,200,244,0.6)]">
          {/* eslint-disable-next-line @next/next/no-img-element */}
          <img src={survey.qr} alt="만족도 조사 QR코드" width={600} height={600} className="aspect-square w-full" />
        </div>
        <figcaption className={`mt-4 text-sm font-black ${CYAN}`}>{w.email ? "② " : ""}만족도 조사 QR</figcaption>
      </figure>
    </div>
  );
}
