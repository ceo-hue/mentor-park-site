"use client";

import Link from "next/link";
import { useEffect, useId, useMemo, useRef, useState, useSyncExternalStore, type ReactNode } from "react";
import { Num, SectionLabel, T, Tag } from "@/app/mentoring/ui";
import { Satellite } from "@/components/ui/toggles/Satellite";
import { Saturn } from "@/components/ui/toggles/Marks";
import type { TrafficUser, UserKind } from "@/lib/site/traffic";
import { ago, dotDate, KIND_LABEL, KIND_TONE, monthDay, num, pageLabel, shortTime, refName } from "./format";
import { FlowCard, HourHeatmap, RevisitCard, ShareCard, sourceParts, VisitCalendar } from "./TrafficCharts";
import { PERIODS, type DayCount, type Period, type PersonLabel, type TrafficData } from "./types";

/**
 * 사이트 관리 → 트래픽 탭.
 * 위: 기간(오늘 · 7일 · 30일) · 요약 숫자 · 날짜별 막대.
 * 가운데(가장 중요): 사용자 한 명 한 명의 트래픽. 사람을 누르면 그 사람의 방문 기록이 위에 열린다 (?user=).
 * 아래: 페이지별 · 유입 경로 · 기기.
 * 요약 숫자 아래의 네 묶음(분석 · 사용자 · 페이지 · 유입)은 접혀 있고 한 줄 요약만 보인다. 고른 사람이 있으면 사용자 묶음은 열린 채로 시작한다.
 * 방문 기록은 배포한 때부터 쌓이므로, 숫자가 0인 것이 처음에는 보통이다.
 */

/** 사용자 목록을 한 번에 그리는 수 */
/** 사용자 목록을 처음에 보이는 사람 수 (더 보기로 늘린다). 휴대폰에서 한 번에 그리는 양을 줄인다 */
const PAGE = 20;

/** 넓은 화면(표)인지: 서버에서는 모르니 null (그때는 카드와 표를 다 그리고 CSS로 하나만 보인다) */
const WIDE = "(min-width: 1024px)";
function useWide(): boolean | null {
  return useSyncExternalStore(
    (onChange) => {
      const m = window.matchMedia(WIDE);
      m.addEventListener("change", onChange);
      return () => m.removeEventListener("change", onChange);
    },
    () => window.matchMedia(WIDE).matches,
    () => null,
  );
}
/** 한 사람의 방문 기록을 한 번에 그리는 수 */
const VISIT_PAGE = 50;
/** data.ts가 한 사람의 방문 기록을 읽는 최대 수 (userVisits 기본값) */
const VISIT_LIMIT = 200;
/** 페이지별 목록을 접었을 때 보이는 수 */
const PAGES_FOLDED = 10;

const PERIOD_LABEL: Record<Period, string> = { 1: "오늘", 7: "7일", 30: "30일" };
const PERIOD_LONG: Record<Period, string> = { 1: "오늘", 7: "최근 7일", 30: "최근 30일" };

type Sort = "views" | "recent" | "days";
const SORTS: [Sort, string][] = [
  ["views", "페이지뷰 많은 순"],
  ["recent", "최근 접속 순"],
  ["days", "방문한 날 많은 순"],
];
type KindFilter = "all" | UserKind;
const KIND_FILTERS: [KindFilter, string][] = [
  ["all", "전체"],
  ["mentor", "멘토"],
  ["company", "기업"],
  ["admin", "관리자"],
  ["visitor", "방문자"],
];

/** 트래픽 탭 주소. 사람 key는 "mentor:slug" · "company:a@b.com" 같은 모양이라 꼭 인코딩한다 */
const trafficHref = (period: Period, user?: string | null) => `/mentoring/site?tab=traffic&period=${period}${user ? `&user=${encodeURIComponent(user)}` : ""}`;

const COUNTRY: Record<string, string> = {
  KR: "한국", US: "미국", JP: "일본", CN: "중국", TW: "대만", HK: "홍콩", VN: "베트남", SG: "싱가포르", TH: "태국", ID: "인도네시아",
  PH: "필리핀", MY: "말레이시아", IN: "인도", AU: "호주", CA: "캐나다", GB: "영국", DE: "독일", FR: "프랑스", NL: "네덜란드",
};
const countryName = (code: string) => (code ? (COUNTRY[code.toUpperCase()] ?? code.toUpperCase()) : "");

/** summary.users 한 줄의 보일 이름 (data.people에 없을 때를 대비) */
const labelOf = (people: Record<string, PersonLabel>, u: TrafficUser): PersonLabel =>
  people[u.key] ?? { key: u.key, kind: u.kind, name: u.kind === "visitor" ? `방문자 ${u.key.slice(2, 8)}` : u.key, sub: KIND_LABEL[u.kind] };

/** 사용자 구분 알약 (Pill과 같은 모양, 색은 KIND_TONE) */
function KindPill({ kind }: { kind: UserKind }) {
  return <span className={`inline-block shrink-0 whitespace-nowrap rounded-full px-2.5 py-0.5 text-xs font-bold leading-5 ${KIND_TONE[kind]}`}>{KIND_LABEL[kind]}</span>;
}

/** 카드 머리: 영문 꼬리표 + 한글 이름 (좁은 카드에서는 줄을 바꾼다) */
function CardHead({ en, ko, id, as: As = "h3" }: { en: string; ko: string; id?: string; as?: "h3" | "p" }) {
  return (
    <As id={id} className="flex flex-wrap items-baseline gap-x-2 gap-y-0.5">
      <Tag>{en}</Tag>
      <span className={`${T.small} text-mute`}>{ko}</span>
    </As>
  );
}

/** 가는 비율 막대 */
function Bar({ ratio }: { ratio: number }) {
  return (
    <span aria-hidden="true" className="mt-1.5 block h-1.5 overflow-hidden rounded-full bg-sky-1">
      <span className="block h-full rounded-full bg-planet" style={{ width: `${Math.max(2, Math.round(ratio * 100))}%` }} />
    </span>
  );
}

function Notice({ tone = "soft", children }: { tone?: "soft" | "warn"; children: ReactNode }) {
  const cls = tone === "warn" ? "border-[#f1d9a8] bg-[#fff4e0] text-[#865510]" : "border-ink/10 bg-sky-0 text-mute";
  return <p className={`${T.small} rounded-2xl border px-4 py-3 ${cls}`}>{children}</p>;
}

/** 접히는 묶음: 제목 줄에 한 줄 요약, 누르면 아래로 펼친다 */
function Fold({ id, en, ko, summary, startOpen = false, children }: { id: string; en: string; ko: string; summary?: string; startOpen?: boolean; children: ReactNode }) {
  const [open, setOpen] = useState(startOpen);
  return (
    <section aria-labelledby={id} className="min-w-0">
      <h2>
        <button type="button" onClick={() => setOpen((x) => !x)} aria-expanded={open} aria-controls={`${id}-body`} className="motion-surface flex w-full min-w-0 items-center gap-3 px-4 py-3 text-left [--surface-radius:1.25rem] hover:bg-sky-0 sm:px-5">
          <span className="min-w-0 flex-1 sm:flex sm:items-baseline sm:gap-x-3">
            <span id={id} className="flex flex-wrap items-baseline gap-x-2.5 sm:shrink-0">
              <span className="font-display text-2xl leading-none tracking-[0.02em] text-planet-ink">{en}</span>
              <span className={`${T.small} text-mute`}>{ko}</span>
            </span>
            {summary && <span className={`mt-1 block truncate ${T.small} text-ink sm:ml-auto sm:mt-0`}>{summary}</span>}
          </span>
          <Saturn size={26} />
        </button>
      </h2>
      <div id={`${id}-body`}>{open && <div className="pb-5 pt-3">{children}</div>}</div>
    </section>
  );
}

export function TrafficPanel({ data }: { data: TrafficData }) {
  const { period, today, trafficReady, summary, capped } = data;
  const selectedKey = data.selected?.person.key ?? null;
  // 목록을 줄이기 전에 센 숫자
  const loggedIn = summary.kinds.mentor + summary.kinds.company + summary.kinds.admin;
  const topSource = summary.referrers.reduce<(typeof summary.referrers)[number] | undefined>((a, r) => (!a || r.views > a.views ? r : a), undefined);
  const range = period === 1 ? `${dotDate(summary.to)} 하루` : `${dotDate(summary.from)} ~ ${dotDate(summary.to)}`;

  return (
    <div className="grid min-w-0 gap-6">
      <section aria-labelledby="traffic-heading" className="min-w-0">
        <SectionLabel id="traffic-heading" en="TRAFFIC" ko="누가 언제 어떤 페이지를 봤는지" aside={<PeriodSwitch period={period} user={selectedKey} />} />
        <p className={`${T.caption} mt-2 text-mute`}>
          기간 {range}
        </p>

        {(!trafficReady || capped) && (
          <div className="mt-4 grid gap-2">
            {!trafficReady && <Notice>방문 기록은 준비가 끝나면 그때부터 쌓입니다. 그전까지는 아래 숫자가 모두 0으로 보입니다.</Notice>}
            {capped && <Notice tone="warn">방문이 많아 최근 기록부터 셌습니다. 오래된 날의 숫자는 실제보다 조금 적을 수 있습니다.</Notice>}
          </div>
        )}

        <ul className="mt-4 grid grid-cols-2 gap-3 lg:grid-cols-4">
          <StatCard en="VISITORS" ko="방문자" value={summary.total.visitors} note="같은 사람은 한 번만 셉니다" />
          <StatCard en="VIEWS" ko="페이지뷰" value={summary.total.views} note="페이지를 연 횟수" />
          <StatCard en="MEMBERS" ko="로그인한 사람" value={loggedIn} note="멘토 · 기업 · 관리자" />
          <StatCard en="TODAY" ko="오늘 방문자" value={summary.today.visitors} note={`오늘 페이지뷰 ${num(summary.today.views)}`} />
        </ul>

        {period !== 1 && <DailyChart daily={summary.daily} today={today} />}
      </section>

      <div className="grid min-w-0 gap-2.5">
      <Fold id="traffic-insights" en="INSIGHTS" ko="한눈에 보는 방문 분석" summary="시간대 · 예약까지 · 다시 온 사람 · 기기">
        <div className="grid gap-3">
          <HourHeatmap heat={summary.heat} today={today} />
          <div className="grid gap-3 lg:grid-cols-2">
            <FlowCard flow={summary.flow} bookings={data.bookingsInPeriod} />
            <RevisitCard revisit={summary.revisit} />
          </div>
          <div className="grid gap-3 lg:grid-cols-2">
            <ShareCard
              en="FIRST VISIT"
              ko="처음 들어온 곳"
              parts={sourceParts(summary.sources)}
              unit="명"
              empty="이 기간에는 아직 방문이 없습니다."
              note="사람마다 이 기간에 처음 들어올 때 거쳐 온 곳입니다. 주소를 직접 치거나 카카오톡 앱 안에서 열면 '직접 · 알 수 없음'이 됩니다."
            />
            <ShareCard
              en="DEVICE"
              ko="쓰는 기기"
              parts={summary.deviceKinds.map((d) => ({ key: d.kind, label: d.kind, value: d.people }))}
              unit="명"
              empty="이 기간에는 아직 방문이 없습니다."
              note="사람마다 마지막으로 들어온 기기입니다."
            />
          </div>
        </div>
      </Fold>

      <UsersSection data={data} />

      <PagesSection pages={summary.pages} trafficReady={trafficReady} />

      <Fold id="traffic-sources" en="SOURCES" ko="어디에서, 어떤 기기로 들어왔는지" summary={topSource ? `가장 많은 곳: ${refName(topSource.host)}` : "다른 사이트에서 온 방문 없음"}>
        <div className="grid gap-3 lg:grid-cols-2">
          <RankCard
            en="REFERRERS"
            ko="유입 경로"
            items={summary.referrers.map((r) => {
              const label = refName(r.host);
              return { key: r.host, label, sub: label !== r.host ? r.host : undefined, value: r.views };
            })}
            empty="다른 사이트에서 들어온 방문이 아직 없습니다. 주소를 직접 입력하거나 즐겨찾기로 들어오면 여기에 보이지 않습니다."
          />
          <RankCard en="DEVICES" ko="기기" items={summary.devices.map((d) => ({ key: d.device, label: d.device, value: d.views }))} empty="아직 기기 기록이 없습니다. 방문이 생기면 휴대폰·PC와 브라우저별로 보입니다." />
        </div>
      </Fold>
      </div>
    </div>
  );
}

/** 기간 고르기: 오늘 · 7일 · 30일 (고른 사람이 있으면 그대로 둔다) */
function PeriodSwitch({ period, user }: { period: Period; user: string | null }) {
  return (
    <div role="group" aria-label="기간 고르기" className="relative inline-flex max-w-full rounded-full border border-ink/10 bg-white p-1">
      {PERIODS.map((p) => {
        const on = p === period;
        return (
          <Link
            key={p}
            href={trafficHref(p, user)}
            scroll={false}
            aria-current={on ? "true" : undefined}
            className={`${T.strong} inline-flex min-h-10 min-w-14 items-center justify-center whitespace-nowrap rounded-full px-4 transition-colors ${on ? "holo text-planet-ink" : "text-mute hover:bg-sky-1 hover:text-ink"}`}
          >
            {PERIOD_LABEL[p]}
          </Link>
        );
      })}
      <Satellite at={String(period)} track tone="var(--color-planet-ink)" />
    </div>
  );
}

function StatCard({ en, ko, value, note }: { en: string; ko: string; value: number; note: string }) {
  return (
    <li className="motion-surface min-w-0 p-4 [--surface-radius:1.25rem] sm:p-5">
      <CardHead as="p" en={en} ko={ko} />
      <Num className="mt-3 block text-ink">{num(value)}</Num>
      <p className={`${T.caption} mt-2 text-mute`}>{note}</p>
    </li>
  );
}

/** 날짜별 막대: 바깥 막대 = 페이지뷰, 안쪽 진한 막대 = 방문자 */
function DailyChart({ daily, today }: { daily: DayCount[]; today: string }) {
  const max = Math.max(0, ...daily.map((d) => d.views));
  const n = daily.length;
  const few = n <= 10;
  // 30일이면 오늘부터 5일마다 날짜를 적는다
  const showLabel = (i: number) => few || (n - 1 - i) % 5 === 0;
  return (
    <figure className="motion-surface mt-3 min-w-0 p-4 [--surface-radius:1.25rem] sm:p-5">
      <figcaption className="flex flex-wrap items-baseline justify-between gap-x-4 gap-y-1">
        <CardHead as="p" en="DAILY" ko="날짜별 방문" />
        <span aria-hidden="true" className={`${T.caption} flex items-center gap-3 text-mute`}>
          <span className="inline-flex items-center gap-1">
            <span className="size-2.5 rounded-sm bg-sky-2" />
            페이지뷰
          </span>
          <span className="inline-flex items-center gap-1">
            <span className="size-2.5 rounded-sm bg-planet-ink" />
            방문자
          </span>
          {max > 0 && <span>가장 많은 날 {num(max)}</span>}
        </span>
      </figcaption>

      <div aria-hidden="true" className="relative mt-4">
        {max === 0 && <p className={`${T.small} absolute inset-x-0 top-12 text-center text-mute`}>이 기간에는 아직 방문이 없습니다</p>}
        <div className="flex h-40 items-end gap-[3px] border-b border-ink/15 pt-5 sm:gap-1.5">
          {daily.map((d) => (
            <div key={d.date} title={`${monthDay(d.date)} · 페이지뷰 ${num(d.views)} · 방문자 ${num(d.visitors)}`} className="flex h-full min-w-0 flex-1 items-end">
              <div
                className={`relative w-full rounded-t-md ${d.date === today ? "bg-planet-soft" : "bg-sky-2"}`}
                style={{ height: d.views && max ? `${Math.max(3, (d.views / max) * 100)}%` : "2px" }}
              >
                {d.visitors > 0 && d.views > 0 && <div className="absolute inset-x-[22%] bottom-0 rounded-t-sm bg-planet-ink" style={{ height: `${(d.visitors / d.views) * 100}%` }} />}
                {few && d.views > 0 && <span className={`${T.caption} absolute inset-x-0 bottom-full mb-0.5 text-center text-mute`}>{num(d.views)}</span>}
              </div>
            </div>
          ))}
        </div>
        <div className="mt-1.5 flex gap-[3px] sm:gap-1.5">
          {daily.map((d, i) => (
            <span key={d.date} className={`${T.caption} flex min-w-0 flex-1 justify-center whitespace-nowrap ${d.date === today ? "text-planet-ink" : "text-mute"}`}>
              {showLabel(i) ? (d.date === today ? "오늘" : monthDay(d.date)) : ""}
            </span>
          ))}
        </div>
      </div>

      {/* 화면 읽기용: 막대 대신 표로 */}
      <table className="sr-only">
        <caption>날짜별 페이지뷰와 방문자</caption>
        <thead>
          <tr>
            <th scope="col">날짜</th>
            <th scope="col">페이지뷰</th>
            <th scope="col">방문자</th>
          </tr>
        </thead>
        <tbody>
          {daily.map((d) => (
            <tr key={d.date}>
              <th scope="row">{d.date === today ? "오늘" : monthDay(d.date)}</th>
              <td>{d.views}</td>
              <td>{d.visitors}</td>
            </tr>
          ))}
        </tbody>
      </table>
    </figure>
  );
}

/** 사용자별 트래픽: 구분 · 검색 · 정렬, 사람을 누르면 방문 기록 */
function UsersSection({ data }: { data: TrafficData }) {
  const { period, summary, people, selected, trafficReady } = data;
  const users = summary.users;
  const selectedKey = selected?.person.key ?? null;
  const [kind, setKind] = useState<KindFilter>("all");
  const [query, setQuery] = useState("");
  const [sort, setSort] = useState<Sort>("views");
  const [limit, setLimit] = useState(PAGE);
  const searchId = useId();
  const sortId = useId();
  const wide = useWide();

  // 목록을 줄이기 전에 센 숫자 (익명 방문자는 최근 것만 목록에 있다)
  const kinds = summary.kinds;
  const counts = useMemo<Record<KindFilter, number>>(
    () => ({ all: kinds.mentor + kinds.company + kinds.admin + kinds.visitor, ...kinds }),
    [kinds],
  );

  const rows = useMemo(() => {
    const q = query.trim().toLowerCase();
    const list = users.filter((u) => {
      if (kind !== "all" && u.kind !== kind) return false;
      if (!q) return true;
      const l = labelOf(people, u);
      return l.name.toLowerCase().includes(q) || l.sub.toLowerCase().includes(q);
    });
    const byLast = (a: TrafficUser, b: TrafficUser) => b.last.localeCompare(a.last);
    if (sort === "recent") return [...list].sort(byLast);
    if (sort === "days") return [...list].sort((a, b) => b.days - a.days || b.views - a.views || byLast(a, b));
    return [...list].sort((a, b) => b.views - a.views || byLast(a, b));
  }, [users, people, kind, query, sort]);
  const shown = rows.slice(0, limit);
  const stats = selectedKey ? users.find((u) => u.key === selectedKey) : undefined;

  function pickKind(k: KindFilter) {
    setKind(k);
    setLimit(PAGE);
  }
  function clearFilters() {
    setKind("all");
    setQuery("");
    setLimit(PAGE);
  }

  return (
    <Fold id="traffic-users" en="USERS" ko="사용자별 트래픽" summary={`${PERIOD_LONG[period]} ${num(users.length)}명`} startOpen={Boolean(selected)}>
      <p className={`${T.small} text-mute`}>
        한 사람씩 언제 들어와 어떤 페이지를 봤는지 보여 줍니다. 이름을 누르면 그 사람의 방문 기록이 열립니다. 로그인한 적이 있는 브라우저는 로그인하기 전 방문도 그 사람으로 셉니다.
      </p>

      {selected && <SelectedCard key={selected.person.key} selected={selected} period={period} stats={stats} today={data.today} />}

      <div className="motion-surface mt-4 min-w-0 overflow-hidden [--surface-radius:1.25rem]">
        {users.length > 0 && (
          <div className="grid gap-3 border-b border-ink/10 p-3 sm:p-4">
            <div role="group" aria-label="사람 구분으로 좁히기" className="relative flex flex-wrap gap-1.5">
              {KIND_FILTERS.map(([k, label]) => {
                const on = kind === k;
                return (
                  <button
                    key={k}
                    type="button"
                    aria-pressed={on}
                    onClick={() => pickKind(k)}
                    className={`${T.strong} inline-flex min-h-10 items-center gap-1.5 rounded-full border px-3.5 transition-colors ${on ? "holo border-transparent text-planet-ink" : "border-ink/15 bg-white text-ink hover:border-planet-ink"}`}
                  >
                    {label}
                    <span className={`${T.caption} ${on ? "text-planet-ink" : "text-mute"}`}>{num(counts[k])}</span>
                  </button>
                );
              })}
              <Satellite at={kind} track tone="var(--color-planet-ink)" />
            </div>
            <div className="flex flex-col gap-2 sm:flex-row">
              <div className="relative min-w-0 flex-1">
                <label htmlFor={searchId} className="sr-only">
                  이름이나 이메일로 사람 찾기
                </label>
                <svg aria-hidden="true" viewBox="0 0 24 24" className="pointer-events-none absolute left-3.5 top-1/2 size-4 -translate-y-1/2 text-mute" fill="none" stroke="currentColor" strokeWidth={2} strokeLinecap="round">
                  <circle cx="11" cy="11" r="6.5" />
                  <path d="M16 16l4 4" />
                </svg>
                <input
                  id={searchId}
                  type="search"
                  value={query}
                  onChange={(e) => {
                    setQuery(e.target.value);
                    setLimit(PAGE);
                  }}
                  placeholder="이름이나 이메일로 찾기"
                  className={`${T.body} min-h-10 w-full min-w-0 rounded-full border border-ink/15 bg-white pl-10 pr-4 outline-none focus:border-planet-ink`}
                />
              </div>
              <label htmlFor={sortId} className="sr-only">
                정렬
              </label>
              <select
                id={sortId}
                value={sort}
                onChange={(e) => {
                  setSort(e.target.value as Sort);
                  setLimit(PAGE);
                }}
                className={`${T.body} min-h-10 rounded-full border border-ink/15 bg-white px-4 outline-none focus:border-planet-ink`}
              >
                {SORTS.map(([s, label]) => (
                  <option key={s} value={s}>
                    {label}
                  </option>
                ))}
              </select>
            </div>
            {users.length < summary.total.visitors && (
              <p className={`${T.caption} text-mute`}>
                로그인한 사람은 모두, 로그인하지 않은 방문자는 최근에 들어온 {num(users.filter((u) => u.kind === "visitor").length)}명까지 보입니다 (이 기간 방문자 {num(summary.total.visitors)}명).
              </p>
            )}
          </div>
        )}

        {users.length === 0 ? (
          <div className="px-4 py-10 text-center">
            <p className={T.heading}>{trafficReady ? "이 기간에 들어온 사람이 아직 없습니다" : "방문 기록을 모을 준비 중입니다"}</p>
            <p className={`${T.small} mx-auto mt-1 max-w-md text-mute`}>
              {trafficReady
                ? "방문 기록은 사이트를 새로 올린 때부터 쌓입니다. 누군가 들어오면 이곳에 한 사람씩 보입니다."
                : "준비가 끝나면 그때부터 들어온 사람이 이곳에 한 사람씩 보입니다."}
            </p>
            {trafficReady && period === 1 && (
              <Link href={trafficHref(7)} scroll={false} className={`${T.strong} mt-4 inline-flex min-h-10 items-center rounded-full border border-ink/15 bg-white px-5 text-planet-ink hover:border-planet-ink`}>
                최근 7일 보기
              </Link>
            )}
          </div>
        ) : rows.length === 0 ? (
          <div className="px-4 py-10 text-center">
            <p className={T.heading}>조건에 맞는 사람이 없습니다</p>
            <p className={`${T.small} mt-1 text-mute`}>구분이나 찾는 글자를 바꿔 보세요.</p>
            <button type="button" onClick={clearFilters} className={`${T.strong} mt-4 inline-flex min-h-10 items-center rounded-full border border-ink/15 bg-white px-5 text-planet-ink hover:border-planet-ink`}>
              조건 지우기
            </button>
          </div>
        ) : (
          <>
            {/* 휴대폰·태블릿: 한 사람씩 카드 */}
            {/* 화면 폭을 알면 보이는 쪽만 그린다 (같은 목록을 두 번 그리지 않게) */}
            {wide !== true && (
            <ul className="divide-y divide-ink/[0.07] lg:hidden">
              {shown.map((u) => (
                <UserCard key={u.key} u={u} label={labelOf(people, u)} period={period} on={u.key === selectedKey} />
              ))}
            </ul>
            )}
            {/* 넓은 화면: 표 */}
            {wide !== false && (
            <div className="hidden overflow-x-auto lg:block">
              <table className="w-full min-w-[64rem] border-collapse text-left">
                <caption className="sr-only">사용자별 트래픽 ({SORTS.find(([s]) => s === sort)?.[1]}). 이름을 누르면 그 사람의 방문 기록이 열립니다.</caption>
                <thead className="bg-sky-0">
                  <tr>
                    <th scope="col" className={`${T.caption} py-2 pl-4 pr-3 text-mute`}>사람</th>
                    <th scope="col" className={`${T.caption} px-3 py-2 text-right text-mute`}>페이지뷰</th>
                    <th scope="col" className={`${T.caption} px-3 py-2 text-right text-mute`}>방문한 날</th>
                    <th scope="col" className={`${T.caption} px-3 py-2 text-mute`}>처음</th>
                    <th scope="col" className={`${T.caption} px-3 py-2 text-mute`}>마지막</th>
                    <th scope="col" className={`${T.caption} px-3 py-2 text-mute`}>기기</th>
                    <th scope="col" className={`${T.caption} px-3 py-2 text-mute`}>유입</th>
                    <th scope="col" className={`${T.caption} py-2 pl-3 pr-4 text-mute`}>많이 본 페이지</th>
                  </tr>
                </thead>
                <tbody>
                  {shown.map((u) => (
                    <UserRow key={u.key} u={u} label={labelOf(people, u)} period={period} on={u.key === selectedKey} />
                  ))}
                </tbody>
              </table>
            </div>
            )}
            {rows.length > limit && (
              <div className="flex flex-wrap items-center justify-center gap-3 border-t border-ink/10 p-3">
                <span className={`${T.caption} text-mute`}>
                  {num(rows.length)}명 중 {num(shown.length)}명
                </span>
                <button type="button" onClick={() => setLimit((l) => l + PAGE)} className={`${T.strong} inline-flex min-h-10 items-center rounded-full border border-ink/15 bg-white px-5 hover:border-planet-ink`}>
                  {num(Math.min(PAGE, rows.length - limit))}명 더 보기
                </button>
              </div>
            )}
          </>
        )}
      </div>
    </Fold>
  );
}

/** 휴대폰·태블릿의 사람 한 명 */
function UserCard({ u, label, period, on }: { u: TrafficUser; label: PersonLabel; period: Period; on: boolean }) {
  return (
    <li>
      <Link
        href={trafficHref(period, u.key)}
        scroll={false}
        aria-current={on ? "true" : undefined}
        className={`block min-h-10 px-3 py-3 transition-colors sm:px-4 ${on ? "bg-sky-1 shadow-[inset_3px_0_0_var(--color-planet-ink)]" : "hover:bg-sky-0"}`}
      >
        <span className="flex min-w-0 items-center gap-2">
          <KindPill kind={u.kind} />
          <span className={`${T.strong} min-w-0 truncate`}>{label.name}</span>
          <span className={`${T.caption} ml-auto shrink-0 text-mute`} suppressHydrationWarning title={shortTime(u.last)}>
            {ago(u.last)}
          </span>
        </span>
        <span className={`${T.caption} mt-0.5 block truncate text-mute`}>{label.sub}</span>
        <span className={`${T.small} mt-2 flex flex-wrap gap-x-3 gap-y-0.5`}>
          <span>페이지뷰 {num(u.views)}</span>
          <span>방문한 날 {num(u.days)}일</span>
          <span className="text-mute">처음 {shortTime(u.first)}</span>
        </span>
        <span className={`${T.caption} mt-1 block wrap-anywhere text-mute`}>
          {[u.device || "기기 모름", u.referrer ? `${refName(u.referrer)}에서 들어옴` : "직접 들어옴"].join(" · ")}
        </span>
        {u.topPaths.length > 0 && <span className={`${T.caption} mt-1 block wrap-anywhere text-mute`}>많이 본 페이지: {u.topPaths.map((p) => pageLabel(p.path)).join(", ")}</span>}
      </Link>
    </li>
  );
}

/** 넓은 화면 표의 사람 한 명 */
function UserRow({ u, label, period, on }: { u: TrafficUser; label: PersonLabel; period: Period; on: boolean }) {
  const td = `${T.small} px-3 py-2.5 align-top`;
  return (
    <tr className={`border-t border-ink/[0.07] transition-colors ${on ? "bg-sky-1 shadow-[inset_3px_0_0_var(--color-planet-ink)]" : "hover:bg-sky-0"}`}>
      <th scope="row" className="py-1.5 pl-4 pr-3 text-left align-top font-normal">
        <Link href={trafficHref(period, u.key)} scroll={false} aria-current={on ? "true" : undefined} className="flex min-h-10 w-72 min-w-0 flex-col justify-center rounded-lg hover:text-planet-ink">
          <span className="flex min-w-0 items-center gap-2">
            <KindPill kind={u.kind} />
            <span className={`${T.strong} min-w-0 truncate`}>{label.name}</span>
          </span>
          <span className={`${T.caption} mt-0.5 block truncate text-mute`}>{label.sub}</span>
        </Link>
      </th>
      <td className={`${T.body} px-3 py-2.5 text-right align-top tabular-nums`}>{num(u.views)}</td>
      <td className={`${T.body} px-3 py-2.5 text-right align-top tabular-nums`}>{num(u.days)}일</td>
      <td className={`${td} whitespace-nowrap tabular-nums text-mute`}>{shortTime(u.first)}</td>
      <td className={`${td} whitespace-nowrap`}>
        <span suppressHydrationWarning title={shortTime(u.last)}>
          {ago(u.last)}
        </span>
      </td>
      <td className={`${td} whitespace-nowrap`}>{u.device || "—"}</td>
      <td className={`${td} max-w-40`}>
        {u.referrer ? (
          <span className="block truncate" title={u.referrer}>
            {refName(u.referrer)}
          </span>
        ) : (
          <span className="text-mute">직접</span>
        )}
      </td>
      <td className="py-2.5 pl-3 pr-4 align-top">
        {u.topPaths.length ? (
          <ul className={`${T.caption} grid gap-0.5 text-mute`}>
            {u.topPaths.map((p) => (
              <li key={p.path} className="max-w-64 truncate" title={p.path}>
                {pageLabel(p.path)} <span className="tabular-nums">({num(p.views)})</span>
              </li>
            ))}
          </ul>
        ) : (
          <span className={`${T.caption} text-mute`}>—</span>
        )}
      </td>
    </tr>
  );
}

/** 고른 사람: 이름 · 바로 가기 · 이 기간 숫자 · 방문 기록(최근 것부터, 날짜별로 묶어서) */
function SelectedCard({ selected, period, stats, today }: { selected: NonNullable<TrafficData["selected"]>; period: Period; stats: TrafficUser | undefined; today: string }) {
  const { person, visits } = selected;
  const ref = useRef<HTMLElement>(null);
  const [limit, setLimit] = useState(VISIT_PAGE);
  const headingId = useId();

  // 목록에서 사람을 누르면 (주소만 바뀌고 화면은 그대로) 이 카드로 옮겨 보여 준다
  useEffect(() => {
    const el = ref.current;
    if (!el) return;
    const top = el.getBoundingClientRect().top;
    if (top < 0 || top > window.innerHeight * 0.4) {
      const reduce = window.matchMedia("(prefers-reduced-motion: reduce)").matches;
      el.scrollIntoView({ behavior: reduce ? "auto" : "smooth", block: "start" });
    }
    el.focus({ preventScroll: true });
  }, []);

  const perDay = useMemo(() => {
    const m = new Map<string, number>();
    for (const v of visits) {
      const day = shortTime(v.at).split(" ")[0];
      m.set(day, (m.get(day) ?? 0) + 1);
    }
    return m;
  }, [visits]);
  const days = useMemo(() => {
    const out: { day: string; items: typeof visits }[] = [];
    for (const v of visits.slice(0, limit)) {
      const day = shortTime(v.at).split(" ")[0];
      const last = out[out.length - 1];
      if (last && last.day === day) last.items.push(v);
      else out.push({ day, items: [v] });
    }
    return out;
  }, [visits, limit]);

  const linkLabel = person.kind === "mentor" ? "관리페이지 열기" : person.kind === "company" ? "기업 정보 보기" : "열기";

  return (
    <section ref={ref} tabIndex={-1} aria-labelledby={headingId} className="motion-surface mt-4 min-w-0 scroll-mt-24 overflow-hidden outline-none ring-2 ring-planet-ink/25 [--surface-radius:1.25rem]">
      <div className="holo relative flex h-14 items-end px-5 pb-1.5" aria-hidden="true">
        <span className="dots absolute inset-0 opacity-40" />
        <span className="relative font-display text-4xl leading-none text-white/90">VISITS</span>
      </div>
      <div className="p-4 sm:p-5">
        <div className="flex flex-wrap items-start justify-between gap-3">
          <div className="min-w-0 flex-1">
            <KindPill kind={person.kind} />
            <h3 id={headingId} className={`${T.heading} mt-1.5 wrap-anywhere`}>
              {person.name}
            </h3>
            <p className={`${T.small} break-all text-mute`}>{person.sub}</p>
          </div>
          <div className="flex flex-wrap gap-2">
            {person.href && (
              <Link href={person.href} className={`${T.strong} inline-flex min-h-10 items-center gap-1 rounded-full bg-planet-ink px-4 text-white hover:brightness-110`}>
                {linkLabel} <span aria-hidden="true">→</span>
              </Link>
            )}
            <Link href={trafficHref(period)} scroll={false} aria-label={`${person.name} 방문 기록 닫기`} className={`${T.strong} inline-flex min-h-10 items-center gap-1 rounded-full border border-ink/15 bg-white px-4 text-mute hover:border-planet-ink hover:text-ink`}>
              닫기 <span aria-hidden="true">×</span>
            </Link>
          </div>
        </div>

        {stats ? (
          <dl className="mt-4 grid grid-cols-2 gap-2 sm:grid-cols-4">
            <SmallStat label={`${PERIOD_LONG[period]} 페이지뷰`} value={num(stats.views)} />
            <SmallStat label="방문한 날" value={`${num(stats.days)}일`} />
            <SmallStat label="처음 들어온 때" value={shortTime(stats.first)} />
            <SmallStat
              label="마지막으로 들어온 때"
              value={
                <span suppressHydrationWarning title={shortTime(stats.last)}>
                  {ago(stats.last)}
                </span>
              }
            />
          </dl>
        ) : (
          <p className={`${T.small} mt-4 rounded-2xl bg-sky-0 px-4 py-3 text-mute`}>{visits.length ? `${PERIOD_LONG[period]}에는 방문이 없습니다. 아래는 최근 30일 기록입니다.` : "최근 30일 동안 로그인한 채 들어온 기록이 없습니다."}</p>
        )}

        {visits.length > 0 && <VisitCalendar daily={selected.daily} today={today} />}

        <div className="mt-5 border-t border-ink/10 pt-4">
          <h4 className={T.strong}>방문 기록</h4>
          <p className={`${T.caption} mt-0.5 text-mute`}>
            최근 30일 · 최근 것부터 · {num(visits.length)}번{visits.length >= VISIT_LIMIT ? ` (최근 ${VISIT_LIMIT}번까지 보입니다)` : ""}
          </p>
          {visits.length === 0 ? (
            <p className={`${T.small} mt-3 text-mute`}>아직 방문 기록이 없습니다.</p>
          ) : (
            <ol className="mt-3 grid gap-4">
              {days.map((d) => (
                <li key={d.day}>
                  <p className={`${T.caption} text-mute`}>
                    {d.day} · {num(perDay.get(d.day) ?? d.items.length)}번
                  </p>
                  <ol className="ml-1 mt-2 grid gap-3 border-l-2 border-sky-2 pl-4">
                    {d.items.map((v, i) => {
                      const label = pageLabel(v.path);
                      const meta = [v.referrer ? `← ${refName(v.referrer)}` : "", v.device, countryName(v.country)].filter(Boolean);
                      return (
                        <li key={`${v.at}-${i}`} className="relative min-w-0">
                          <span aria-hidden="true" className="absolute -left-[21px] top-1.5 size-2 rounded-full bg-planet-ink ring-2 ring-white" />
                          <p className="flex min-w-0 flex-wrap items-baseline gap-x-2">
                            <time dateTime={v.at} title={shortTime(v.at)} className={`${T.caption} text-mute`}>
                              {shortTime(v.at).split(" ")[1]}
                            </time>
                            <span className={`${T.body} min-w-0 wrap-anywhere`}>{label}</span>
                          </p>
                          {label !== v.path && <p className={`${T.caption} break-all text-mute`}>{v.path}</p>}
                          {meta.length > 0 && (
                            <p className={`${T.caption} mt-0.5 wrap-anywhere text-mute`} title={v.referrer || undefined}>
                              {meta.join(" · ")}
                            </p>
                          )}
                        </li>
                      );
                    })}
                  </ol>
                </li>
              ))}
            </ol>
          )}
          {visits.length > limit && (
            <div className="mt-4 flex flex-wrap items-center gap-3">
              <button type="button" onClick={() => setLimit((l) => l + VISIT_PAGE)} className={`${T.strong} inline-flex min-h-10 items-center rounded-full border border-ink/15 bg-white px-5 hover:border-planet-ink`}>
                이전 기록 {num(Math.min(VISIT_PAGE, visits.length - limit))}개 더 보기
              </button>
              <span className={`${T.caption} text-mute`}>
                {num(visits.length)}개 중 {num(limit)}개
              </span>
            </div>
          )}
        </div>
      </div>
    </section>
  );
}

function SmallStat({ label, value }: { label: string; value: ReactNode }) {
  return (
    <div className="min-w-0 rounded-2xl bg-sky-0 px-3 py-2">
      <dt className={`${T.caption} text-mute`}>{label}</dt>
      <dd className={`${T.strong} mt-0.5 tabular-nums`}>{value}</dd>
    </div>
  );
}

/** 페이지별: 많이 본 페이지부터, 처음에는 10개 */
function PagesSection({ pages, trafficReady }: { pages: TrafficData["summary"]["pages"]; trafficReady: boolean }) {
  const [all, setAll] = useState(false);
  const max = Math.max(1, ...pages.map((p) => p.views));
  const shown = all ? pages : pages.slice(0, PAGES_FOLDED);
  const listId = useId();
  return (
    <Fold id="traffic-pages" en="PAGES" ko="페이지별 방문" summary={pages.length > 0 ? `${num(pages.length)}곳 · 가장 많이 본 곳: ${pageLabel(pages[0].path)}` : "아직 없음"}>
      <div className="motion-surface min-w-0 overflow-hidden [--surface-radius:1.25rem]">
        {pages.length === 0 ? (
          <p className={`${T.small} px-4 py-8 text-center text-mute`}>
            {trafficReady ? "이 기간에 본 페이지가 아직 없습니다. 방문이 생기면 많이 본 페이지부터 보입니다." : "방문 기록 준비가 끝나면 많이 본 페이지부터 보입니다."}
          </p>
        ) : (
          <>
            <div className="overflow-x-auto">
              <table id={listId} className="w-full border-collapse text-left">
                <caption className="sr-only">페이지별 페이지뷰와 방문자 (많이 본 순)</caption>
                <thead className="bg-sky-0">
                  <tr>
                    <th scope="col" className={`${T.caption} py-2 pl-4 pr-3 text-mute`}>페이지</th>
                    <th scope="col" className={`${T.caption} px-3 py-2 text-right text-mute`}>페이지뷰</th>
                    <th scope="col" className={`${T.caption} py-2 pl-3 pr-4 text-right text-mute`}>방문자</th>
                  </tr>
                </thead>
                <tbody>
                  {shown.map((p) => {
                    const label = pageLabel(p.path);
                    return (
                      <tr key={p.path} className="border-t border-ink/[0.07]">
                        <th scope="row" className="w-full min-w-0 py-2.5 pl-4 pr-3 text-left align-top font-normal">
                          <span className={`${T.body} block wrap-anywhere`}>{label}</span>
                          {label !== p.path && <span className={`${T.caption} block break-all text-mute`}>{p.path}</span>}
                          <Bar ratio={p.views / max} />
                        </th>
                        <td className={`${T.body} px-3 py-2.5 text-right align-top tabular-nums`}>{num(p.views)}</td>
                        <td className={`${T.body} py-2.5 pl-3 pr-4 text-right align-top tabular-nums`}>{num(p.visitors)}</td>
                      </tr>
                    );
                  })}
                </tbody>
              </table>
            </div>
            {pages.length > PAGES_FOLDED && (
              <div className="flex justify-center border-t border-ink/10 p-3">
                <button type="button" aria-expanded={all} aria-controls={listId} onClick={() => setAll((x) => !x)} className={`${T.strong} inline-flex min-h-10 items-center gap-2 rounded-full border border-ink/15 bg-white px-5 hover:border-planet-ink`}>
                  {all ? "접기" : `${num(pages.length)}곳 모두 보기`}
                  <Saturn size={18} />
                </button>
              </div>
            )}
          </>
        )}
      </div>
    </Fold>
  );
}

/** 유입 경로 · 기기: 이름 · 페이지뷰 · 비율 막대 */
function RankCard({ en, ko, items, empty }: { en: string; ko: string; items: { key: string; label: string; sub?: string; value: number }[]; empty: string }) {
  const id = useId();
  const max = Math.max(1, ...items.map((i) => i.value));
  return (
    <section aria-labelledby={id} className="motion-surface min-w-0 p-4 [--surface-radius:1.25rem] sm:p-5">
      <div className="flex items-baseline justify-between gap-3">
        <CardHead id={id} en={en} ko={ko} />
        {items.length > 0 && (
          <span aria-hidden="true" className={`${T.caption} shrink-0 text-mute`}>
            페이지뷰
          </span>
        )}
      </div>
      {items.length === 0 ? (
        <p className={`${T.small} mt-3 text-mute`}>{empty}</p>
      ) : (
        <ol className="mt-3 grid gap-3">
          {items.map((it) => (
            <li key={it.key} className="min-w-0">
              <div className="flex items-baseline justify-between gap-3">
                <span className="min-w-0">
                  <span className={`${T.body} block wrap-anywhere`}>{it.label}</span>
                  {it.sub && <span className={`${T.caption} block break-all text-mute`}>{it.sub}</span>}
                </span>
                <span className={`${T.body} shrink-0 tabular-nums`}>
                  {num(it.value)}
                  <span className="sr-only"> 페이지뷰</span>
                </span>
              </div>
              <Bar ratio={it.value / max} />
            </li>
          ))}
        </ol>
      )}
    </section>
  );
}
