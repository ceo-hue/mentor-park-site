import { Viewed } from "@/components/Views";
import { Orb } from "@/components/ui/Orb";
import { Dawn } from "@/components/ui/toggles/Marks";
import { PolicyLinks } from "@/components/PolicyLinks";
import { eventTickets, redoKey } from "@/lib/mentoring/event-tickets";
import Link from "next/link";
import type { Metadata } from "next";
import type { ReactNode } from "react";
import { notFound } from "next/navigation";
import { randomUUID } from "node:crypto";
import { branded, Ld, trail } from "@/lib/site/ld";
import { backdropOf, eventName, eventPath, todayKST, type EventSession, type MentorEvent } from "@/content/events";
import { EventBackdrop } from "./EventBackdrop";
import { findEventIn } from "@/lib/site/custom-events";
import { findMentor, type Mentor } from "@/content/mentors";
import { getStore, mentorsReady } from "@/lib/mentoring/store";
import { siteSettings } from "@/lib/site/settings";
import QRCode from "qrcode";
import { site } from "@/lib/mentoring/mails/layout";
import { mentorHidden, eventHidden, openCrew, siteSurveyPath, surveyModeOf } from "@/lib/site/overrides";
import { eventDate, eventDates, eventStatus, eventWhen, lastDay, liveSession } from "../../mentoring/events/format";
import { EventRequest } from "./EventRequest";
import { InPlaza } from "./InPlaza";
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
  const description = [eventWhen(e), e.venue?.name ?? (e.online ? "비대면 온라인" : "")].filter(Boolean).join(" · ") + `. ${e.tagline}`;
  // 공유 그림: 올린 포스터, 없으면 제목 그림 (그림이 없으면 카톡이 화면의 첫 사진 = 멘토 얼굴을 가져간다)
  const image = e.poster || `/events/${e.slug}/share?v=${shareVersion([title, eventWhen(e), e.venue?.name, e.online, e.hosts.join(), e.mentors.length, e.tickets?.total])}`;
  const images = [{ url: `${site()}${image.startsWith("/") ? image : `/${image}`}`, ...(e.poster ? {} : { width: 1200, height: 630 }), alt: title }];
  return { title, description, alternates: { canonical: eventPath(e.slug) }, openGraph: { title, description, images, siteName: eventName(e) }, twitter: { card: "summary_large_image", title, description, images } };
}

/** 검색엔진이 읽는 행사 요약. 장소가 정해지기 전에는 넣지 않는다 */
function eventSummary(e: MentorEvent) {
  const url = site() + eventPath(e.slug), many = lastDay(e) !== e.date;
  const brand = branded(eventName(e), e.tagline || e.subtitle || eventName(e), eventPath(e.slug));
  if (!e.venue && !e.online) return brand;
  return [{
    "@type": "Event", name: [eventName(e), e.subtitle].filter(Boolean).join(" · "), description: e.tagline || e.subtitle, url, inLanguage: "ko",
    // 여러 날에 걸친 행사는 화면에도 시간을 보이지 않는다
    startDate: many || !e.start ? e.date : `${e.date}T${e.start}:00+09:00`, endDate: many || !e.end ? lastDay(e) : `${e.date}T${e.end}:00+09:00`,
    eventStatus: "https://schema.org/EventScheduled",
    eventAttendanceMode: "https://schema.org/" + (e.online ? "OnlineEventAttendanceMode" : "OfflineEventAttendanceMode"),
    location: e.online || !e.venue ? { "@type": "VirtualLocation", url } : { "@type": "Place", name: e.venue.name, address: e.venue.address },
    ...(e.poster ? { image: new URL(e.poster, site()).href } : {}),
    ...(e.hosts.length ? { organizer: e.hosts.map((name) => ({ "@type": "Organization", name })) } : {}),
  }, trail(site() + "/", [["프로그램", site() + "/?tab=event"], [eventName(e), url]]), ...brand];
}

/** 공유 그림 주소에 붙이는 짧은 표시: 행사 내용이 바뀌면 카톡이 새 그림을 받아 가게 한다 */
function shareVersion(parts: unknown[]) {
  let h = 5381;
  for (const ch of parts.map(String).join("|")) h = ((h * 33) ^ ch.charCodeAt(0)) >>> 0;
  return h.toString(36);
}

/** 포스터 색: 남색 바탕 · 하늘색 강조 */
const CYAN = "text-[#3fc8f4]";
/** 포스터의 점 무늬 */
const anchor = (slug: string) => `person-${slug}`;

export default async function EventPage({ params, searchParams }: { params: Promise<{ slug: string }>; searchParams: Promise<{ redo?: string | string[]; in?: string | string[] }> }) {
  const [, settings] = await Promise.all([mentorsReady(), siteSettings()]);
  const e = findEventIn((await params).slug, settings);
  if (!e || eventHidden(e.slug, settings)) notFound();
  const status = eventStatus(e);
  const live = liveSession(e);
  const people = (slugs: string[]) => slugs.filter(s => !mentorHidden(s, settings)).map((s) => findMentor(s)).filter((m): m is Mentor => Boolean(m));
  const speakers = people(e.speakers);
  // 행사에서 잠깐 숨긴 멘토는 화면에서 뺀다 (다시 켜면 보인다)
  const crew = people(openCrew(e, settings));
  // 여러 날 행사는 기간 안이면 오늘을 '행사 날'로 (실시간 시계가 켜진다)
  const today = todayKST();
  const liveDate = today >= e.date && today <= lastDay(e) ? today : e.date;
  const multiDay = lastDay(e) !== e.date;
  // 멘토 요청 티켓: 지금까지 들어온 요청 수 (못 읽으면 null)
  const t = e.tickets;
  const requests = t ? ((await getStore()?.listEventRequests(e.slug).catch(() => null)) ?? null) : null;
  const tickets = t && requests ? eventTickets(requests, t.total) : null;
  const used = tickets?.used ?? null;
  const { redo: redoId, in: seenIn } = await searchParams;
  // 광장의 오른쪽 칸 안에서 보는가
  const inPlaza = seenIn === "plaza";
  const held = typeof redoId === "string" && t && today <= t.until ? tickets?.list.find(r => redoKey(r) === redoId) : null;
  const redo = held
    ? { id: redoKey(held)!, ticket: held.ticket, position: held.position, from: findMentor(held.q.mentor)?.name ?? "",
        name: held.q.name, organization: held.q.organization, email: held.q.email, phone: held.q.phone, message: held.q.message }
    : null;
  const ticketsLeft = tickets?.left ?? null;
  const requestOpen = Boolean(t && today <= t.until && (redoId !== undefined ? redo : ticketsLeft));
  // 사이트 관리에서 올린 포스터 (코드 행사의 포스터는 지금처럼 목록에서만 쓴다)
  const uploadedPoster = e.poster.startsWith(`/events/${e.slug}/poster`) ? e.poster : "";
  // 설문: 사이트 관리에서 고른 방식 (사이트 설문이면 QR도 여기서 만든다)
  const wrap = e.wrapUp ?? {};
  // 멘토 요청을 받는 동안은 설문을 보이지 않는다 (지금은 신청 기간)
  const showSurvey = !(t && today <= t.until);
  const survey: SurveyLink | null = !showSurvey
    ? null
    : surveyModeOf(e, settings) === "link" && wrap.survey && wrap.surveyQr
      ? { href: wrap.survey, qr: wrap.surveyQr, external: true }
      : { href: siteSurveyPath(e.slug), qr: await QRCode.toDataURL(`${site()}${siteSurveyPath(e.slug)}`, { width: 600, margin: 1 }), external: false };

  const jumps = [
    t && { href: "#request", label: "멘토링 신청하기" },
    e.sessions.length > 0 && { href: "#timetable", label: "시간표" },
    speakers.length > 0 && { href: "#speakers", label: "연사" },
    // 티켓 행사는 멘토단이 '멘토 요청' 안에 들어 있다
    !t && crew.length > 0 && { href: "#mentors", label: "멘토단" },
    e.venue && { href: "#venue", label: "오시는 길" },
    survey && { href: "#submit", label: wrap.email ? "제출·설문" : "설문" },
  ].filter((x): x is { href: string; label: string } => Boolean(x));

  return (
    <div className="event-page relative overflow-x-clip">
      <Ld data={eventSummary(e)}/>
      {/* 바탕: 행사마다 고른 배경 (기본은 온에어플래닛 우주). 화면에 고정되어 글이 그 위로 지나간다 */}
      <EventBackdrop kind={backdropOf(e)} />
      {/* 광장 안에서 볼 때는 광장이 조회를 센다 */}
      {inPlaza ? <InPlaza /> : <Viewed item={"event:" + e.slug} />}

      {/* 첫 화면: 위 띠부터 아래 띠까지가 휴대폰·PC 모두 화면 하나에 딱 맞는다 (크기는 화면 높이에 맞춰 줄어든다) */}
      <div className="relative flex min-h-svh flex-col">
        {/* 맨 꼭대기 띠: 아래 실시간 띠와 반대 방향으로 흐른다 */}
        <EventTicker
          top
          date={liveDate}
          sessions={[]}
          items={[e.tagline, e.program.map((p) => p.label).join(" · "), `${eventName(e)} ${e.subtitle}`].filter(Boolean)}
        />

        {/* 맨 위 작은 줄: 주최 · 행사 상태 (사이트 머리글 대신) */}
        <header className={`relative mx-auto flex w-full max-w-5xl items-center justify-between gap-2 px-5 pt-[2.2svh] md:px-8 ${uploadedPoster ? "xl:max-w-6xl" : ""}`}>
          {!inPlaza && <Link href="/?tab=event" className="shrink-0 rounded-full bg-white/10 px-3.5 py-2.5 text-sm font-bold text-white hover:bg-white/20">← 온에어광장</Link>}
          <p className="truncate whitespace-nowrap text-xs font-bold tracking-tight text-white/70 sm:text-[13px]">{e.hosts.join(" × ")}</p>
          <LiveStatus date={liveDate} label={status.label} />
        </header>

        {/* 포스터처럼 큰 제목 + 일시 · 장소 · 프로그램 */}
        <section className={`relative mx-auto flex w-full max-w-5xl flex-1 flex-col justify-center px-5 pb-[3svh] pt-[2.5svh] md:px-8 ${uploadedPoster ? "xl:max-w-6xl xl:pr-[19rem]" : ""}`}>
          {uploadedPoster && (
            <a href={uploadedPoster} target="_blank" rel="noopener" className="absolute inset-y-0 right-8 my-auto hidden h-[318px] w-56 rotate-2 transition-transform hover:rotate-0 xl:block">
              {/* eslint-disable-next-line @next/next/no-img-element */}
              <img src={uploadedPoster} alt={`${eventName(e)} ${e.subtitle} 포스터`} width={874} height={1240} className="h-full w-full rounded-2xl shadow-[0_30px_60px_-20px_rgba(0,0,0,0.7)] ring-1 ring-white/15" />
            </a>
          )}
          <Chevrons />
          {e.titleLead && <p className="mt-[1.6svh] text-[length:clamp(1.2rem,min(5.4vw,3.6svh),2.1rem)] font-black tracking-tight text-white/85">{e.titleLead}</p>}
          <h1 className={`mt-[1.8svh] whitespace-nowrap text-[length:clamp(1.6rem,min(9.6vw,11.5svh),7.25rem)] font-black leading-[0.95] tracking-[-0.03em] ${uploadedPoster ? "xl:whitespace-normal xl:text-balance xl:text-[length:min(11.5svh,6.25rem)]" : ""}`}>
            <TitleWithColon text={e.title} />
          </h1>
          <p className={`mt-[1.6svh] text-[length:clamp(1.35rem,min(6vw,4.2svh),2.4rem)] font-black tracking-tight ${CYAN}`}>{e.subtitle}</p>
          <p className="mt-[1svh] text-sm font-medium text-white/70 sm:text-[15px]">{e.tagline}</p>
          {e.highlight && (
            <p className="mt-[2.2svh] max-w-3xl rounded-2xl xl:max-w-2xl border-l-4 border-[#3fc8f4] bg-white/[0.08] px-4 py-3 text-[15px] font-bold leading-relaxed text-white ring-1 ring-white/10 sm:px-5 sm:text-lg">
              {e.highlight}
            </p>
          )}

          <dl className="mt-[3.5svh] grid gap-x-8 gap-y-[2svh] sm:grid-cols-2">
            <PosterInfo label="일시">
              <span className="text-base font-bold sm:text-lg">{eventDates(e)}</span>
              {!multiDay && (
                <span className={`block text-sm font-bold sm:text-[15px] ${CYAN}`}>
                  {e.start} – {e.end}
                </span>
              )}
            </PosterInfo>
            {!e.venue && e.online && (
              <PosterInfo label="장소">
                <span className="text-base font-bold leading-snug sm:text-lg">비대면 온라인</span>
              </PosterInfo>
            )}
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
          {t && (
            <a href="#request" className={`mt-[3svh] inline-flex min-h-13 items-center gap-3 self-start rounded-2xl px-5 text-base font-black sm:text-lg ${requestOpen ? "bg-[#3fc8f4] text-[#16134d] shadow-[0_10px_30px_-10px_rgba(63,200,244,0.8)] hover:brightness-110" : "bg-white/10 text-white/70"}`}>
              {redo ? "멘토 변경하기" : requestOpen ? "멘토 고르고 요청하기" : "멘토 요청 안내"}
              {ticketsLeft !== null && <span className={`rounded-full px-2.5 py-0.5 text-sm ${requestOpen ? "bg-[#16134d] text-[#3fc8f4]" : "bg-white/10"}`}>남은 티켓 {ticketsLeft}장</span>}
              <Orb small />
            </a>
          )}
          {uploadedPoster && (
            <a href={uploadedPoster} target="_blank" rel="noopener" className="mt-3 inline-flex min-h-10 items-center gap-1.5 self-start text-sm font-bold text-white/70 underline-offset-4 hover:text-white hover:underline xl:hidden">
              포스터 보기 <span aria-hidden="true">↗</span>
            </a>
          )}
        </section>

        {/* 실시간 띠: 초 단위 시계 + 지금 순서 + 흐르는 행사 정보 */}
        <EventTicker
          date={liveDate}
          sessions={e.sessions.map(({ start, end, title }) => ({ start, end, title }))}
          items={[`${eventName(e)} ${e.subtitle}`, eventWhen(e), e.online && !e.venue ? "비대면 온라인" : "", e.venue ? `${e.venue.name.replace(/\s*\(.*\)$/, "")} ${e.venue.room ?? ""}`.trim() : ""].filter(Boolean)}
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

        {/* 멘토 고르기 · 요청 (티켓이 있는 행사만) */}
        {t && (
          <Section id="request" en="REQUEST" ko="멘토단에게 멘토링 신청하기">
            {/* 예전 '멘토단' 링크(시간표 등)도 이 자리로 온다 */}
            <span id="mentors" aria-hidden="true" className="block scroll-mt-24" />
            {e.mentorsNote && <p className="mb-3 text-[13px] text-white/60">{e.mentorsNote}</p>}
            <EventRequest
              slug={e.slug}
              title={eventName(e)}
              subtitle={e.subtitle}
              total={t.total}
              used={used}
              until={t.until}
              untilLabel={eventDate(t.until)}
              closed={today > t.until}
              invalidRedo={redoId !== undefined && !redo}
              mentors={crew.filter(m => m.slug !== held?.q.mentor).map((m) => ({
                slug: m.slug,
                name: m.name,
                title: m.title,
                photo: m.photo,
                summary: m.summary,
                tags: m.tags,
                career: (m.profile?.career ?? []).slice(0, 10).map((c) => ({ org: c.org, pos: c.pos, period: c.period })),
                education: (m.profile?.education ?? []).slice(0, 4).map((x) => ({ name: x.name, note: x.note })),
              }))}
              submissionId={randomUUID()}
              redo={redo}
            />
          </Section>
        )}

        {/* 시간표: 포스터의 표처럼 단계 · 시각 · 순서 */}
        {e.sessions.length > 0 && (
        <Section id="timetable" en="TIMETABLE" ko="시간표">
          {/* 인쇄용 시간표처럼: 가로 포스터를 머리로 두고 바로 아래에 순서를 잇는다 */}
          <PosterPanel e={e}>
            <ol>
              {e.sessions.map((s, i) => (
                <SessionRow key={s.start} s={s} card={speakers.some((m) => m.slug === s.speaker)} live={live?.start === s.start} first={i === 0} form={e.wrapUp?.form} wrapLabel={e.wrapUp?.email ? "제출 메일 · 설문 QR" : "설문 QR"} />
              ))}
            </ol>
          </PosterPanel>
        </Section>
        )}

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

        {!t && crew.length > 0 && (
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

        {survey && (
          <Section id="submit" en={wrap.email ? "SUBMIT" : "SURVEY"} ko={wrap.email ? "사업계획서 제출 & 만족도 조사" : "만족도 조사"}>
            <WrapUp w={wrap} survey={survey} />
          </Section>
        )}

        <footer className="mt-16 flex flex-col items-center gap-3 text-center">
          <Chevrons small />
          <p className="text-[13px] font-bold text-white/55">{e.hosts.join(" · ")}</p>
          <PolicyLinks />
        </footer>
      </main>
    </div>
  );
}

/** "Re:Start Up 한성" → 쌍점만 하늘색, "Up" 앞에서 줄 바꿈 */
function TitleWithColon({ text }: { text: string }) {
  const [head, ...rest] = text.split(":");
  const tail = rest.join(":");
  // 풀네임이라 한 줄로 (쌍점만 하늘색)
  return (
    <>
      {head}
      {rest.length > 0 && <span className={CYAN}>:</span>}
      {tail}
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
function SessionRow({ s, card, live, first, form, wrapLabel }: { s: EventSession; card: boolean; live: boolean; first: boolean; form?: FormFile; wrapLabel?: string }) {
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
          {s.stage && <span className={`rounded-md bg-[#3fc8f4]/12 px-1.5 py-0.5 text-xs font-black sm:hidden ${CYAN}`}>{s.stage}</span>}
          {live && <span className="rounded-full bg-[#3fc8f4] px-2.5 py-0.5 text-xs font-black text-[#16134d]">진행 중</span>}
        </p>
        {s.detail && <p className="mt-0.5 text-[13px] leading-relaxed text-white/65">{s.detail}</p>}
        {speaker && (() => {
          const chip = "mt-2 inline-flex items-center gap-2 rounded-full bg-white/10 py-1 pl-1 pr-3 text-[13px] font-bold ring-1 ring-white/15";
          const who = <>
              {/* eslint-disable-next-line @next/next/no-img-element */}
              <img src={speaker.photo} alt="" width={600} height={800} className="h-7 w-7 rounded-full object-cover object-top" />
              {speaker.name} <span className="font-normal text-white/60">{speaker.title}</span>
          </>;
          // 숨긴 멘토는 아래에 카드가 없으므로 이름만 남긴다
          return card ? <a href={`#${anchor(speaker.slug)}`} className={`${chip} hover:ring-[#3fc8f4]/60`}>{who}</a> : <span className={chip}>{who}</span>;
        })()}
        {s.crew && (
          <a href="#mentors" className={`mt-2 inline-flex min-h-10 sm:min-h-8 items-center rounded-full bg-white/10 px-3 text-[13px] font-bold ring-1 ring-white/15 hover:ring-[#3fc8f4]/60 ${CYAN}`}>
            멘토단 보기 ↓
          </a>
        )}
        {s.form && form && (
          <a href={form.href} download={form.name} className={`mt-2 inline-flex min-h-10 sm:min-h-8 items-center gap-1 rounded-full bg-white/10 px-3 text-[13px] font-bold ring-1 ring-white/15 hover:ring-[#3fc8f4]/60 ${CYAN}`}>
            사업계획서 양식 받기 <span aria-hidden="true">↓</span>
          </a>
        )}
        {s.link && (
          <a href={s.link.href} target="_blank" rel="noopener" className="mt-2 inline-flex min-h-10 sm:min-h-8 items-center gap-1 rounded-full bg-[#f6d98c]/10 px-3 text-[13px] font-bold text-[#f6d98c] ring-1 ring-[#f6d98c]/45 hover:ring-[#f6d98c]/80">
            {s.link.label}<Orb small />
          </a>
        )}
        {s.wrap && (
          <a href="#submit" className={`mt-2 inline-flex min-h-10 sm:min-h-8 items-center rounded-full bg-white/10 px-3 text-[13px] font-bold ring-1 ring-white/15 hover:ring-[#3fc8f4]/60 ${CYAN}`}>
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
                  <a href={`tel:${s.place.tel.replace(/[^0-9]/g, "")}`} className="inline-flex min-h-10 sm:min-h-8 items-center rounded-full bg-white/10 px-3 font-bold ring-1 ring-white/15 hover:ring-[#3fc8f4]/60">
                    📞 {s.place.tel}
                  </a>
                )}
                {s.place.map && (
                  <a href={s.place.map} target="_blank" rel="noopener" className={`inline-flex min-h-10 sm:min-h-8 items-center rounded-full bg-white/10 px-3 font-bold ring-1 ring-white/15 hover:ring-[#3fc8f4]/60 ${CYAN}`}>
                    지도 보기<Orb small />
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
            이력 보기 <span className="ml-1.5"><Dawn size={22} /></span>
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
                    🚗 {v.parkingLink.label}<Orb small />
                  </a>
                )}
              </dd>
            </>
          )}
        </dl>
        {v.map && (
          <a href={v.map} target="_blank" rel="noopener" className="mt-5 inline-flex min-h-11 items-center gap-1 rounded-full bg-[#3fc8f4] px-5 text-sm font-black text-[#16134d] hover:brightness-110">
            {v.mapLabel ?? "지도 보기"}<Orb small />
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
                <span aria-hidden="true" className="flex h-11 w-11 shrink-0 items-center justify-center rounded-lg bg-[#3fc8f4]/15 text-xs font-black text-[#3fc8f4] ring-1 ring-[#3fc8f4]/40">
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
            {w.minutes && <span className={CYAN}>약 {w.minutes}분</span>}
          </p>
          <a
            href={survey.href}
            {...(survey.external ? { target: "_blank", rel: "noopener" } : {})}
            className={`${chip} mt-4 bg-[#3fc8f4] text-[#16134d] hover:brightness-110`}
          >
            설문 응답하기<Orb small />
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
