import type { ReactNode } from "react";
import { addDays, periodStart, WEEK_ORDER, type TrafficSummary } from "@/lib/site/traffic";
import { Tag, T } from "../ui";
import { monthDay, num, refName } from "./format";

/**
 * 트래픽 탭의 그림 (인포그래픽): 시간대 히트맵 · 사람 흐름 · 다시 온 사람 · 처음 들어온 곳 · 기기 · 사람별 방문 달력.
 * 색은 dataviz 규칙대로: 크기는 파랑 한 가지 색의 밝기(연한 → 진한), 나뉜 몫은 정해진 순서의 색 5개 + 기타 회색.
 * 색만으로 구분하지 않게 모든 몫에 이름과 숫자를 함께 적고, 화면 읽기용 표를 둔다.
 */

/** 크기(많고 적음): 파랑 한 가지 색, 연한 것부터 (0은 따로 거의 흰색) */
const SEQ = ["#cce3fd", "#9dc8f7", "#6aabf1", "#338ced", "#2370cd", "#0f4a96"] as const;
const ZERO = "#eef2fb";
/** 나뉜 몫: 정해진 순서 (파랑 · 주황 · 청록 · 노랑 · 분홍), 6번째부터는 '기타' 회색 */
const CAT = ["#257de0", "#f47230", "#00b894", "#f2a600", "#ee7fac"] as const;
const OTHER = "#a3a9b6";
/** 몫 안 글자: 진한 파랑 위는 흰 글자, 나머지는 검은 글자 */
const CAT_TEXT = ["#ffffff", "#0a0f1c", "#0a0f1c", "#0a0f1c", "#0a0f1c"] as const;

const WEEKDAY = ["일", "월", "화", "수", "목", "금", "토"];
const pct = (n: number, of: number) => (of > 0 ? Math.round((n / of) * 100) : 0);
const seqColor = (n: number, max: number) => (n <= 0 || max <= 0 ? ZERO : SEQ[Math.min(SEQ.length - 1, Math.floor((n / max) * SEQ.length - 1e-9))]);

const CARD = "motion-surface min-w-0 p-4 [--surface-radius:1.25rem] sm:p-5";

function Head({ en, ko, aside }: { en: string; ko: string; aside?: ReactNode }) {
  return (
    <figcaption className="flex flex-wrap items-baseline justify-between gap-x-4 gap-y-1">
      <p className="flex flex-wrap items-baseline gap-x-2 gap-y-0.5">
        <Tag>{en}</Tag>
        <span className={`${T.small} text-mute`}>{ko}</span>
      </p>
      {aside}
    </figcaption>
  );
}

/** 연한 → 진한 색 안내 */
function SeqLegend() {
  return (
    <span aria-hidden="true" className={`${T.caption} inline-flex items-center gap-1 text-mute`}>
      적음
      {[ZERO, ...SEQ].map((c) => (
        <span key={c} className="size-2.5 rounded-[3px]" style={{ background: c }} />
      ))}
      많음
    </span>
  );
}

/* ───────────── 시간대 히트맵 ───────────── */

export function HourHeatmap({ heat, today }: { heat: TrafficSummary["heat"]; today: string }) {
  const max = Math.max(0, ...heat.rows.flatMap((r) => r.cells));
  const rowLabel = (key: string) => (heat.by === "date" ? (key === today ? "오늘" : `${monthDay(key)} ${WEEKDAY[new Date(`${key}T00:00:00Z`).getUTCDay()]}`) : `${WEEKDAY[Number(key)]}요일`);
  const byHour = Array.from({ length: 24 }, (_, h) => heat.rows.reduce((n, r) => n + r.cells[h], 0));
  let peak: { row: string; hour: number; n: number } | null = null;
  for (const r of heat.rows) r.cells.forEach((n, hour) => (n > (peak?.n ?? 0) ? (peak = { row: r.key, hour, n }) : null));
  const top = peak as { row: string; hour: number; n: number } | null;

  return (
    <figure className={CARD}>
      <Head en="HOURS" ko={heat.by === "date" ? "날짜·시간대별 페이지뷰" : "요일·시간대별 페이지뷰"} aside={<SeqLegend />} />
      <p className={`${T.small} mt-2`}>
        {top ? (
          <>
            가장 붐빈 때 <strong>{rowLabel(top.row)} {top.hour}시</strong> <span className="text-mute">· 페이지뷰 {num(top.n)}</span>
          </>
        ) : (
          <span className="text-mute">이 기간에는 아직 방문이 없습니다</span>
        )}
      </p>

      <div aria-hidden="true" className="mt-3">
        <div className="grid grid-cols-[3.5rem_repeat(24,minmax(0,1fr))] gap-px sm:grid-cols-[4.25rem_repeat(24,minmax(0,1fr))] sm:gap-[2px]">
          {heat.rows.map((r) => (
            <div key={r.key} className="contents">
              <span className={`${T.caption} flex items-center whitespace-nowrap pr-1 ${r.key === today ? "text-planet-ink" : "text-mute"}`}>{rowLabel(r.key)}</span>
              {r.cells.map((n, h) => (
                <span key={h} title={`${rowLabel(r.key)} ${h}시 · 페이지뷰 ${num(n)}`} className="block h-5 rounded-[2px] sm:h-6 sm:rounded-[3px]" style={{ background: seqColor(n, max) }} />
              ))}
            </div>
          ))}
          <span />
          {Array.from({ length: 24 }, (_, h) => (
            <span key={h} className={`${T.caption} whitespace-nowrap text-center text-mute`}>
              {h % 6 === 0 ? h : h % 3 === 0 ? <span className="hidden sm:inline">{h}</span> : ""}
            </span>
          ))}
        </div>
      </div>
      <p className={`${T.caption} mt-1 text-mute`}>가로는 한국 시간 0시~23시입니다. 칸에 마우스를 올리면 숫자가 보입니다.</p>

      <table className="sr-only">
        <caption>시간대별 페이지뷰 (기간 전체를 더한 값)</caption>
        <thead>
          <tr>
            <th scope="col">시간</th>
            <th scope="col">페이지뷰</th>
          </tr>
        </thead>
        <tbody>
          {byHour.map((n, h) => (
            <tr key={h}>
              <th scope="row">{h}시</th>
              <td>{n}</td>
            </tr>
          ))}
        </tbody>
      </table>
    </figure>
  );
}

/* ───────────── 사람 흐름 ───────────── */

const FLOW_STEPS = ["들어온 사람", "멘토 소개를 본 사람", "멘토 한 명의 페이지까지 본 사람"] as const;

function Funnel({ title, steps, empty }: { title: string; steps: readonly [number, number, number]; empty: string }) {
  const start = steps[0];
  return (
    <div className="min-w-0">
      <p className={T.strong}>{title}</p>
      {start === 0 ? (
        <p className={`${T.small} mt-2 text-mute`}>{empty}</p>
      ) : (
        <ol className="mt-2 grid gap-2.5">
          {steps.map((n, i) => (
            <li key={FLOW_STEPS[i]} className="min-w-0">
              <div className="flex items-baseline justify-between gap-3">
                <span className={`${T.small} min-w-0`}>{FLOW_STEPS[i]}</span>
                <span className="shrink-0 whitespace-nowrap">
                  <span className={T.strong}>{num(n)}명</span>
                  {i > 0 && <span className={`${T.caption} text-mute`}> · {pct(n, start)}%</span>}
                </span>
              </div>
              <span aria-hidden="true" className="mt-1 block h-3 overflow-hidden rounded-full bg-sky-1">
                <span className="block h-full rounded-full bg-planet-ink" style={{ width: n ? `${Math.max(2, (n / start) * 100)}%` : "0%" }} />
              </span>
            </li>
          ))}
        </ol>
      )}
    </div>
  );
}

export function FlowCard({ flow, bookings }: { flow: TrafficSummary["flow"]; bookings: number }) {
  return (
    <figure className={CARD}>
      <Head en="FLOW" ko="어디까지 둘러봤는지" />
      <div className="mt-3 grid gap-5">
        <Funnel title="전체 방문자" steps={flow.all} empty="이 기간에는 아직 방문이 없습니다." />
        <Funnel title="행사 페이지로 온 사람" steps={flow.event} empty="이 기간에는 행사 페이지를 본 사람이 없습니다." />
      </div>
      <p className={`${T.small} mt-4 rounded-2xl bg-sky-0 px-4 py-3`}>
        이 기간 예약 신청 <strong>{num(bookings)}건</strong>
        <span className={`${T.caption} block text-mute`}>예약은 멘토 페이지 안에서 하므로 위 사람 수와 따로 셉니다.</span>
      </p>
    </figure>
  );
}

/* ───────────── 다시 온 사람 ───────────── */

export function RevisitCard({ revisit }: { revisit: TrafficSummary["revisit"] }) {
  const all = revisit.once + revisit.again;
  const share = pct(revisit.again, all);
  return (
    <figure className={CARD}>
      <Head en="RETURN" ko="다시 온 사람" />
      {all === 0 ? (
        <p className={`${T.small} mt-3 text-mute`}>이 기간에는 아직 방문이 없습니다.</p>
      ) : (
        <>
          <p className="mt-3 flex flex-wrap items-baseline gap-x-2">
            <span className="text-3xl font-black text-ink">{share}%</span>
            <span className={`${T.small} text-mute`}>이틀 이상 들어온 사람</span>
          </p>
          <span
            role="meter"
            aria-valuemin={0}
            aria-valuemax={100}
            aria-valuenow={share}
            aria-label={`다시 온 사람 ${share}%`}
            className="mt-3 block h-3 overflow-hidden rounded-full bg-sky-2"
          >
            <span className="block h-full rounded-full bg-planet-ink" style={{ width: `${share}%` }} />
          </span>
          <dl className="mt-3 grid grid-cols-2 gap-3">
            <div className="rounded-2xl bg-sky-0 px-3 py-2.5">
              <dt className={`${T.caption} flex items-center gap-1.5 text-mute`}>
                <span aria-hidden="true" className="size-2.5 rounded-sm bg-planet-ink" />
                다시 온 사람
              </dt>
              <dd className={`${T.strong} mt-0.5`}>{num(revisit.again)}명</dd>
            </div>
            <div className="rounded-2xl bg-sky-0 px-3 py-2.5">
              <dt className={`${T.caption} flex items-center gap-1.5 text-mute`}>
                <span aria-hidden="true" className="size-2.5 rounded-sm bg-sky-2" />
                하루만 온 사람
              </dt>
              <dd className={`${T.strong} mt-0.5`}>{num(revisit.once)}명</dd>
            </div>
          </dl>
          <p className={`${T.caption} mt-2 text-mute`}>같은 브라우저로 서로 다른 날 들어왔으면 다시 온 사람입니다.</p>
        </>
      )}
    </figure>
  );
}

/* ───────────── 나뉜 몫 (처음 들어온 곳 · 기기) ───────────── */

type Part = { key: string; label: string; value: number };

/** 5개까지 색을 주고 나머지는 '기타'로 묶는다 */
function topParts(parts: Part[]): (Part & { color: string; text: string })[] {
  const sorted = [...parts].filter((p) => p.value > 0).sort((a, b) => b.value - a.value || a.label.localeCompare(b.label));
  const head = sorted.length > CAT.length ? sorted.slice(0, CAT.length - 1) : sorted;
  const rest = sorted.slice(head.length);
  const out: (Part & { color: string; text: string })[] = head.map((p, i) => ({ ...p, color: CAT[i], text: CAT_TEXT[i] }));
  if (rest.length) out.push({ key: "__other", label: `기타 ${rest.length}곳`, value: rest.reduce((n, p) => n + p.value, 0), color: OTHER, text: "#0a0f1c" });
  return out;
}

export function ShareCard({ en, ko, parts, unit, empty, note }: { en: string; ko: string; parts: Part[]; unit: string; empty: string; note?: string }) {
  const shown = topParts(parts);
  const total = shown.reduce((n, p) => n + p.value, 0);
  return (
    <figure className={CARD}>
      <Head en={en} ko={ko} aside={total > 0 ? <span className={`${T.caption} text-mute`}>모두 {num(total)}{unit}</span> : undefined} />
      {total === 0 ? (
        <p className={`${T.small} mt-3 text-mute`}>{empty}</p>
      ) : (
        <>
          <div role="img" aria-label={shown.map((p) => `${p.label} ${num(p.value)}${unit} (${pct(p.value, total)}%)`).join(", ")} className="mt-3 flex h-7 gap-[2px]">
            {shown.map((p) => {
              const share = pct(p.value, total);
              return (
                <span
                  key={p.key}
                  title={`${p.label} · ${num(p.value)}${unit} (${share}%)`}
                  className="flex min-w-[3px] items-center overflow-hidden rounded-[4px] px-1.5 text-xs font-bold"
                  style={{ flexGrow: p.value, flexBasis: 0, background: p.color, color: p.text }}
                >
                  {share >= 12 ? `${share}%` : ""}
                </span>
              );
            })}
          </div>
          <ul className="mt-3 grid gap-1.5">
            {shown.map((p) => (
              <li key={p.key} className="flex items-baseline justify-between gap-3">
                <span className={`${T.small} flex min-w-0 items-center gap-2`}>
                  <span aria-hidden="true" className="size-2.5 shrink-0 rounded-sm" style={{ background: p.color }} />
                  <span className="min-w-0 truncate">{p.label}</span>
                </span>
                <span className="shrink-0 whitespace-nowrap">
                  <span className={T.strong}>
                    {num(p.value)}
                    {unit}
                  </span>
                  <span className={`${T.caption} text-mute`}> · {pct(p.value, total)}%</span>
                </span>
              </li>
            ))}
          </ul>
          {note && <p className={`${T.caption} mt-2 text-mute`}>{note}</p>}
        </>
      )}
    </figure>
  );
}

/** 처음 들어온 곳: 같은 사이트(네이버 검색 m./www.)는 한 이름으로 묶는다 */
export function sourceParts(sources: TrafficSummary["sources"]): Part[] {
  const m = new Map<string, number>();
  for (const s of sources) {
    const label = s.host ? refName(s.host) : "직접 · 알 수 없음";
    m.set(label, (m.get(label) ?? 0) + s.people);
  }
  return [...m.entries()].map(([label, value]) => ({ key: label, label, value }));
}

/* ───────────── 사람별 방문 달력 ───────────── */

export function VisitCalendar({ daily, today }: { daily: Record<string, number>; today: string }) {
  const from = periodStart(today, 30);
  const dates: string[] = [];
  for (let d = from; d <= today; d = addDays(d, 1)) dates.push(d);
  // 월요일부터 시작하는 주 단위로 앞을 비운다
  const lead = WEEK_ORDER.indexOf(new Date(`${from}T00:00:00Z`).getUTCDay() as (typeof WEEK_ORDER)[number]);
  const max = Math.max(0, ...dates.map((d) => daily[d] ?? 0));
  const active = dates.filter((d) => (daily[d] ?? 0) > 0).length;

  return (
    <figure className="mt-4">
      <div className="flex flex-wrap items-baseline justify-between gap-x-4 gap-y-1">
        <p className={T.strong}>
          방문 달력 <span className={`${T.caption} font-normal text-mute`}>최근 30일 중 {active}일 들어옴</span>
        </p>
        <SeqLegend />
      </div>
      <div aria-hidden="true" className="mt-2 grid max-w-sm grid-cols-7 gap-[3px]">
        {["월", "화", "수", "목", "금", "토", "일"].map((w) => (
          <span key={w} className={`${T.caption} text-center text-mute`}>
            {w}
          </span>
        ))}
        {Array.from({ length: lead }, (_, i) => (
          <span key={`lead-${i}`} />
        ))}
        {dates.map((d) => {
          const n = daily[d] ?? 0;
          return (
            <span
              key={d}
              title={`${monthDay(d)} · 페이지뷰 ${num(n)}`}
              className={`flex aspect-square items-center justify-center rounded-[4px] text-[10px] font-bold ${d === today ? "ring-2 ring-planet-ink/60" : ""}`}
              style={{ background: seqColor(n, max), color: n > 0 && n / max > 0.5 ? "#ffffff" : "#56607a" }}
            >
              {Number(d.slice(8, 10))}
            </span>
          );
        })}
      </div>
      <figcaption className="sr-only">
        {dates
          .filter((d) => (daily[d] ?? 0) > 0)
          .map((d) => `${monthDay(d)} 페이지뷰 ${daily[d]}`)
          .join(", ") || "최근 30일 동안 방문이 없습니다"}
      </figcaption>
    </figure>
  );
}
