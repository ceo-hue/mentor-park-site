import Link from "next/link";
import type { ReactNode } from "react";
import type { UserKind } from "@/lib/site/traffic";
import { CardLabel, Num, Pill, SectionLabel, T } from "../ui";
import { ago, dotDate, KIND_LABEL, KIND_TONE, monthDay, num, pageLabel, refName, shortTime } from "./format";
import type { DayCount, OverviewData } from "./types";

/**
 * 사이트 관리 · 현황판: 방문 숫자, 운영 숫자, 최근 30일 그래프, 많이 본 페이지·들어온 곳,
 * 최근 접속한 사람, 확인이 필요한 예약, 행사. 누르는 것은 모두 링크라 서버에서 그린다.
 */

const SITE = "/mentoring/site";
const tabHref = (tab: string, extra = "") => `${SITE}?tab=${tab}${extra}`;
const trafficHref = (period: 1 | 7 | 30) => tabHref("traffic", `&period=${period}`);
const userHref = (key: string) => tabHref("traffic", `&period=30&user=${encodeURIComponent(key)}`);

/** 흰 카드 (현황판에서는 모서리를 조금 덜 둥글게) */
const CARD = "motion-surface min-w-0 p-4 sm:p-5 [--surface-radius:1.25rem]";
/** 카드 머리 오른쪽의 '자세히 →' 링크 */
const MORE = `-mr-2 inline-flex min-h-10 shrink-0 items-center gap-1 rounded-full px-2 text-planet-ink hover:bg-sky-0 hover:underline ${T.small}`;
/** 목록 한 줄을 누르는 링크 */
const ROW_LINK = "-mx-2 flex min-h-11 items-center gap-2.5 rounded-xl px-2 py-1.5 transition-colors hover:bg-sky-0";

const EVENT_TONE = { soon: "blue", today: "ink", done: "soft" } as const;

export function OverviewPanel({ data }: { data: OverviewData }) {
  const { trafficReady, traffic, mentors, projects, bookings, companies, events } = data;
  const notYet = "방문 기록 준비 전";
  const nextEvent = events.next;

  return (
    <div className="grid gap-8 sm:gap-10">
      {!trafficReady && (
        <div className="rounded-[1.25rem] border border-[#a5c6f2] bg-[#f3f7ff] p-4 sm:p-5">
          <p className="flex flex-wrap items-center gap-2">
            <Pill tone="blue">준비 중</Pill>
            <span className={T.strong}>방문 기록을 준비하고 있습니다</span>
          </p>
          <p className={`mt-2 ${T.small} text-mute`}>
            방문 기록은 준비가 끝나면 그때부터 쌓입니다. 그 전까지 방문자 수와 많이 본 페이지는 0으로 보이고, 멘토·멘토링·예약·행사 숫자는 지금도 그대로 볼 수 있습니다.
          </p>
        </div>
      )}

      {/* 1. 숫자 카드 */}
      <section aria-labelledby="ov-glance">
        <SectionLabel id="ov-glance" en="AT A GLANCE" ko="한눈에 보기" aside={<span className={`${T.caption} text-mute`}>{dotDate(data.today)} 기준</span>} />
        <div className="mt-3 grid grid-cols-2 gap-3 lg:grid-cols-4">
          <Stat href={trafficHref(1)} label="오늘 방문자" value={traffic.today.visitors} unit="명" sub={trafficReady ? `페이지뷰 ${num(traffic.today.views)}` : notYet} />
          <Stat href={trafficHref(7)} label="최근 7일 방문자" value={traffic.week.visitors} unit="명" sub={trafficReady ? `페이지뷰 ${num(traffic.week.views)}` : notYet} />
          <Stat href={trafficHref(30)} label="최근 30일 방문자" value={traffic.month.visitors} unit="명" sub={trafficReady ? `페이지뷰 ${num(traffic.month.views)}` : notYet} />
          <Stat
            href={tabHref("mentors")}
            label="확인 대기 예약"
            value={bookings.pending}
            unit="건"
            flag={bookings.pending > 0 ? <Pill tone="ink">확인 필요</Pill> : undefined}
            sub={bookings.pending > 0 ? "멘토가 확인하면 확정됩니다" : "모두 확인했습니다"}
          />
        </div>
        <div className="mt-3 grid grid-cols-2 gap-3 lg:grid-cols-5">
          <Stat href={tabHref("mentors")} label="멘토" value={mentors.shown} total={mentors.total} unit="명" sub={`숨김 ${num(mentors.hidden)} · 로그인 설정 ${num(mentors.loginReady)}`} />
          <Stat href={tabHref("mentors")} label="진행 중 멘토링" value={projects.active} total={projects.total} unit="개" sub={`참가 ${num(projects.participants)}명`} />
          <Stat href={tabHref("mentors")} label="이번 달 확정 예약" value={bookings.thisMonth} unit="건" sub={`앞으로 확정 ${num(bookings.upcoming)} · 지금까지 완료 ${num(bookings.done)}`} />
          <Stat href={tabHref("companies")} label="기업" value={companies.total} unit="곳" sub={`정보 작성 ${num(companies.withProfile)}`} />
          <Stat
            href={tabHref("events")}
            label="다가오는 행사"
            value={events.upcoming}
            total={events.total}
            unit="개"
            sub={nextEvent ? `${nextEvent.status} · ${nextEvent.name}` : "예정된 행사가 없습니다"}
            className="col-span-2 lg:col-span-1"
          />
        </div>
      </section>

      {/* 2. 최근 30일 방문 */}
      <section aria-labelledby="ov-visits">
        <SectionLabel id="ov-visits" en="VISITS" ko="최근 30일 방문" />
        <div className={`mt-3 ${CARD}`}>
          <div className="flex flex-wrap items-baseline justify-between gap-x-4 gap-y-1">
            <CardLabel en="DAILY" ko="날마다 방문" />
            <p className={`${T.small} text-mute`}>
              방문자 {num(traffic.month.visitors)}명 · 페이지뷰 {num(traffic.month.views)}
            </p>
          </div>
          <DailyChart daily={traffic.daily} ready={trafficReady} />
        </div>

        <div className="mt-3 grid gap-3 lg:grid-cols-2">
          <TopPages pages={traffic.pages} ready={trafficReady} />
          <Referrers referrers={traffic.referrers} ready={trafficReady} />
        </div>
      </section>

      {/* 3. 사람 · 예약 · 행사 */}
      <section aria-labelledby="ov-activity">
        <SectionLabel id="ov-activity" en="ACTIVITY" ko="사람 · 예약 · 행사" />
        <div className="mt-3 grid gap-3 md:grid-cols-2 lg:grid-cols-3">
          <RecentPeople people={data.recentPeople} ready={trafficReady} className="md:col-span-2 lg:col-span-1" />
          <Attention attention={data.attention} />
          <Events list={events.list} />
        </div>
      </section>
    </div>
  );
}

/** 숫자 카드 하나 (누르면 그 탭으로) */
function Stat({ href, label, value, total, unit, sub, flag, className = "" }: { href: string; label: string; value: number; total?: number; unit: string; sub: ReactNode; flag?: ReactNode; className?: string }) {
  return (
    <Link href={href} className={`${CARD} flex flex-col gap-2 transition-colors hover:border-planet-ink/40 ${className}`}>
      <span className="flex flex-wrap items-center justify-between gap-x-2 gap-y-1">
        <span className={`${T.small} text-mute`}>{label}</span>
        {flag}
      </span>
      <span className="flex flex-wrap items-baseline gap-x-1">
        <Num className={flag ? "text-planet-ink" : "text-ink"}>{num(value)}</Num>
        <span className={`${T.small} text-mute`}>
          {total !== undefined && (
            <>
              <span aria-hidden="true">/ {num(total)}</span>
              <span className="sr-only">, 전체 {num(total)}</span>
            </>
          )}
          {unit}
        </span>
      </span>
      <span className={`mt-auto line-clamp-2 wrap-anywhere ${T.caption} text-mute`}>{sub}</span>
    </Link>
  );
}

/** 최근 30일 막대: 연한 막대 = 페이지뷰, 안쪽 진한 막대 = 방문자. 날짜는 오늘부터 5일마다 */
function DailyChart({ daily, ready }: { daily: DayCount[]; ready: boolean }) {
  const max = Math.max(0, ...daily.map((d) => d.views));
  const last = daily.length - 1;
  const tip = (d: DayCount) => `${monthDay(d.date)} · 방문자 ${num(d.visitors)} · 페이지뷰 ${num(d.views)}`;

  return (
    <div className="mt-4">
      {max > 0 && <p className={`mb-1.5 ${T.caption} text-mute`}>하루 최고 페이지뷰 {num(max)}</p>}
      <div aria-hidden="true">
        <div className="flex h-36 items-end gap-0.5 border-b border-ink/10 sm:h-44 sm:gap-1">
          {daily.map((d, i) => (
            <div key={d.date} title={tip(d)} className="flex h-full min-w-0 flex-1 items-end">
              {d.views > 0 ? (
                <div className={`relative w-full overflow-hidden rounded-t-[3px] ${i === last ? "bg-planet/45" : "bg-planet-soft/60"}`} style={{ height: `max(${(d.views / max) * 100}%, 4px)` }}>
                  <div className="absolute inset-x-0 bottom-0 bg-planet-ink" style={{ height: `${(d.visitors / d.views) * 100}%` }} />
                </div>
              ) : (
                <div className="h-[3px] w-full rounded-full bg-sky-1" />
              )}
            </div>
          ))}
        </div>
        <div className="mt-1.5 flex h-4 gap-0.5 sm:gap-1">
          {daily.map((d, i) => {
            const show = (last - i) % 5 === 0;
            const place = i === last ? "right-0" : i < 2 ? "left-0" : "left-1/2 -translate-x-1/2";
            return (
              <div key={d.date} className="relative min-w-0 flex-1">
                {show && <span className={`absolute top-0 whitespace-nowrap ${place} ${T.caption} text-mute`}>{i === last ? "오늘" : monthDay(d.date)}</span>}
              </div>
            );
          })}
        </div>
      </div>

      {/* 화면 읽기용: 날마다 숫자 */}
      <table className="sr-only">
        <caption>최근 30일 날마다 방문</caption>
        <thead>
          <tr>
            <th scope="col">날짜</th>
            <th scope="col">방문자</th>
            <th scope="col">페이지뷰</th>
          </tr>
        </thead>
        <tbody>
          {daily.map((d) => (
            <tr key={d.date}>
              <th scope="row">{monthDay(d.date)}</th>
              <td>{num(d.visitors)}</td>
              <td>{num(d.views)}</td>
            </tr>
          ))}
        </tbody>
      </table>

      <div className="mt-3 flex flex-wrap items-center justify-between gap-x-4 gap-y-2">
        <ul className={`flex flex-wrap gap-x-4 gap-y-1 ${T.caption} text-mute`}>
          <li className="flex items-center gap-1.5">
            <span aria-hidden="true" className="size-2.5 rounded-sm bg-planet-soft/60" />
            페이지뷰 (페이지를 연 횟수)
          </li>
          <li className="flex items-center gap-1.5">
            <span aria-hidden="true" className="size-2.5 rounded-sm bg-planet-ink" />
            방문자 (들어온 사람 수)
          </li>
        </ul>
        <span className={`hidden ${T.caption} text-mute [@media(hover:hover)]:inline`}>막대에 마우스를 올리면 그날 숫자가 보입니다</span>
      </div>

      {max === 0 && (
        <p className={`mt-3 rounded-xl bg-sky-0 px-3.5 py-2.5 ${T.small} text-mute`}>
          {ready ? "아직 쌓인 방문이 없습니다. 오늘부터 하루씩 막대가 채워집니다." : "방문 기록이 준비되면 그날부터 하루씩 막대가 채워집니다."}
        </p>
      )}
    </div>
  );
}

/** 많이 본 페이지 (최근 30일) */
function TopPages({ pages, ready }: { pages: OverviewData["traffic"]["pages"]; ready: boolean }) {
  const max = Math.max(1, ...pages.map((p) => p.views));
  return (
    <div className={CARD}>
      <div className="flex flex-wrap items-center justify-between gap-x-3">
        <CardLabel en="TOP PAGES" ko="많이 본 페이지" />
        <Link href={trafficHref(30)} className={MORE}>
          트래픽 자세히 <span aria-hidden="true">→</span>
        </Link>
      </div>
      {pages.length > 0 ? (
        <ol className="mt-1 divide-y divide-ink/10">
          {pages.map((p) => {
            const label = pageLabel(p.path);
            return (
              <li key={p.path} className="py-2.5">
                <div className="flex items-start justify-between gap-3">
                  <div className="min-w-0">
                    <p className={`wrap-anywhere ${T.strong}`}>{label}</p>
                    {label !== p.path && <p className={`break-all ${T.caption} text-mute`}>{p.path}</p>}
                  </div>
                  <div className="shrink-0 text-right">
                    <p>
                      <span className={T.strong}>{num(p.views)}</span> <span className={`${T.caption} text-mute`}>페이지뷰</span>
                    </p>
                    <p className={`${T.caption} text-mute`}>방문자 {num(p.visitors)}</p>
                  </div>
                </div>
                <div aria-hidden="true" className="mt-1.5 h-1 overflow-hidden rounded-full bg-sky-1">
                  <div className="h-full rounded-full bg-planet-soft" style={{ width: `${(p.views / max) * 100}%` }} />
                </div>
              </li>
            );
          })}
        </ol>
      ) : (
        <Empty>{ready ? "아직 본 페이지 기록이 없습니다. 방문이 생기면 많이 본 순서로 보입니다." : "방문 기록이 준비되면 많이 본 페이지가 여기에 보입니다."}</Empty>
      )}
    </div>
  );
}

/** 다른 사이트에서 들어온 곳 (최근 30일) */
function Referrers({ referrers, ready }: { referrers: OverviewData["traffic"]["referrers"]; ready: boolean }) {
  const max = Math.max(1, ...referrers.map((r) => r.views));
  return (
    <div className={CARD}>
      <div className="flex min-h-10 flex-wrap items-center justify-between gap-x-3">
        <CardLabel en="REFERRERS" ko="유입 경로" />
      </div>
      {referrers.length > 0 ? (
        <ol className="mt-1 divide-y divide-ink/10">
          {referrers.map((r) => (
            <li key={r.host} className="py-2.5">
              <div className="flex items-baseline justify-between gap-3">
                <p className="min-w-0">
                  <span className={`block break-all ${T.body}`}>{refName(r.host)}</span>
                  {refName(r.host) !== r.host && <span className={`block break-all ${T.caption} text-mute`}>{r.host}</span>}
                </p>
                <p className="shrink-0">
                  <span className={T.strong}>{num(r.views)}</span> <span className={`${T.caption} text-mute`}>페이지뷰</span>
                </p>
              </div>
              <div aria-hidden="true" className="mt-1.5 h-1 overflow-hidden rounded-full bg-sky-1">
                <div className="h-full rounded-full bg-planet-soft" style={{ width: `${(r.views / max) * 100}%` }} />
              </div>
            </li>
          ))}
        </ol>
      ) : (
        <Empty>{ready ? "아직 다른 사이트에서 들어온 방문이 없습니다." : "방문 기록이 준비되면 어느 사이트에서 들어왔는지 여기에 보입니다."}</Empty>
      )}
    </div>
  );
}

/** 사용자 구분 알약 (Pill과 같은 모양, 색만 구분별로) */
function KindPill({ kind }: { kind: UserKind }) {
  return <span className={`inline-block shrink-0 whitespace-nowrap rounded-full px-2.5 py-0.5 text-xs font-bold leading-5 ${KIND_TONE[kind]}`}>{KIND_LABEL[kind]}</span>;
}

/** 최근 접속한 사람 (로그인한 멘토·기업·관리자). 이메일 같은 설명 줄은 보이지 않는다 */
function RecentPeople({ people, ready, className = "" }: { people: OverviewData["recentPeople"]; ready: boolean; className?: string }) {
  return (
    <div className={`${CARD} ${className}`}>
      <div className="flex flex-wrap items-center justify-between gap-x-3">
        <CardLabel en="PEOPLE" ko="최근 접속한 사람" />
        <Link href={trafficHref(30)} className={MORE}>
          모두 보기 <span aria-hidden="true">→</span>
        </Link>
      </div>
      {people.length > 0 ? (
        <ul className="mt-1 grid gap-0.5">
          {people.map(({ person, last, views }) => (
            <li key={person.key}>
              <Link href={userHref(person.key)} className={ROW_LINK}>
                <KindPill kind={person.kind} />
                <span className={`min-w-0 flex-1 truncate ${T.strong}`}>{person.name}</span>
                <span className="shrink-0 text-right">
                  <time dateTime={last} title={shortTime(last)} suppressHydrationWarning className={`block ${T.caption} text-mute`}>
                    {ago(last)}
                  </time>
                  <span className={`block ${T.caption} text-mute`}>페이지뷰 {num(views)}</span>
                </span>
              </Link>
            </li>
          ))}
        </ul>
      ) : (
        <Empty>{ready ? "최근 30일 동안 로그인해서 들어온 사람이 없습니다." : "방문 기록이 준비되면 로그인해서 들어온 멘토·기업이 여기에 보입니다."}</Empty>
      )}
    </div>
  );
}

/** 확인 대기 예약이 있는 멘토 → 그 멘토의 관리페이지 */
function Attention({ attention }: { attention: OverviewData["attention"] }) {
  return (
    <div className={CARD}>
      <div className="flex min-h-10 flex-wrap items-center justify-between gap-x-3">
        <CardLabel en="BOOKINGS" ko="확인이 필요한 예약" />
      </div>
      {attention.length > 0 ? (
        <ul className="mt-1 grid gap-0.5">
          {attention.map((a) => (
            <li key={a.slug}>
              <Link href={a.href} className={`${ROW_LINK} justify-between`}>
                <span className="flex min-w-0 flex-wrap items-center gap-x-2 gap-y-1">
                  <span className={`wrap-anywhere ${T.strong}`}>{a.name} 멘토</span>
                  <span className="sr-only"> · </span>
                  <Pill tone="ink">대기 {num(a.pending)}건</Pill>
                </span>
                <span className={`shrink-0 text-planet-ink ${T.small}`}>
                  관리페이지 <span aria-hidden="true">→</span>
                </span>
              </Link>
            </li>
          ))}
        </ul>
      ) : (
        <Empty>확인을 기다리는 예약이 없습니다.</Empty>
      )}
    </div>
  );
}

/** 행사 (최근 날짜부터 몇 개) */
function Events({ list }: { list: OverviewData["events"]["list"] }) {
  return (
    <div className={CARD}>
      <div className="flex flex-wrap items-center justify-between gap-x-3">
        <CardLabel en="PROGRAMS" ko="프로그램" />
        <Link href={tabHref("events")} className={MORE}>
          행사 관리 <span aria-hidden="true">→</span>
        </Link>
      </div>
      {list.length > 0 ? (
        <ul className="mt-1 divide-y divide-ink/10">
          {list.map((e) => (
            <li key={e.slug} className="flex flex-wrap items-center justify-between gap-x-3 gap-y-1.5 py-2.5">
              <div className="min-w-0">
                <p className={`wrap-anywhere ${T.strong}`}>{e.name}</p>
                <p className={`${T.caption} text-mute`}>{dotDate(e.date)}</p>
              </div>
              <div className="flex shrink-0 flex-wrap gap-1.5">
                <Pill tone={EVENT_TONE[e.kind]}>{e.status}</Pill>
                {e.hidden && <Pill tone="violet">숨김</Pill>}
              </div>
            </li>
          ))}
        </ul>
      ) : (
        <Empty>아직 등록된 행사가 없습니다.</Empty>
      )}
    </div>
  );
}

function Empty({ children }: { children: ReactNode }) {
  return <p className={`mt-2 rounded-xl bg-sky-0 px-3.5 py-3 ${T.small} text-mute`}>{children}</p>;
}
