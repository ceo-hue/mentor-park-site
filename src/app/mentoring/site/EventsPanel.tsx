"use client";

import Link from "next/link";
import { useId, useState, useTransition, type FormEvent, type KeyboardEvent } from "react";
import { HOLO_BAND, Pill, SectionLabel, T, Tag } from "@/app/mentoring/ui";
import { setEventMentorPaused, setEventSettings, type SiteActionResult } from "./actions";
import { DeleteEventButton, EventEditor } from "./EventEditor";
import { EventRequests } from "./EventRequests";
import { PosterTile } from "@/app/mentoring/events/PosterTile";
import { emptyDraft, type EventDraft } from "@/lib/site/custom-events";
import { EventSurvey } from "./EventSurvey";
import { EventProgram, OrgReview } from "./EventProgram";
import { dotDate, num } from "./format";
import type { EventPerson, EventRow, EventsData } from "./types";

/**
 * 사이트 관리 → 행사 탭.
 * 행사마다 카드 한 장: 포스터 · 날짜 · 장소 · 연사와 멘토 · 방문 수, 그리고 공개 설정(행사 페이지 공개 · 멘토 목록 위 안내 마지막 날).
 * 공개 설정은 카드마다 따로 고치고 저장한다.
 */
export function EventsPanel({ data }: { data: EventsData }) {
  const { rows, settingsReady, trafficReady } = data;
  const upcoming = rows.filter((r) => r.status.kind !== "done").length;
  const hidden = rows.filter((r) => r.hidden).length;
  const reviewing = rows.filter((r) => r.org && (r.org.review?.status ?? "pending") === "pending").length;
  // 행사 만들기 · 고치기 창 (null이면 닫힘) · 저장하거나 지운 뒤 알림
  const [editing, setEditing] = useState<{ draft: EventDraft; isNew: boolean; poster?: string; requests?: Record<string, number> } | null>(null);
  const [notice, setNotice] = useState<SiteActionResult | null>(null);
  const done = (r: SiteActionResult) => {
    setEditing(null);
    setNotice(r);
  };

  return (
    <section aria-labelledby="site-events-heading">
      <SectionLabel
        id="site-events-heading"
        en="PROGRAMS"
        ko="프로그램 공개와 구성, 멘토 목록 위 안내 기간을 정합니다"
        aside={
          rows.length > 0 ? (
            <p className={`${T.caption} text-mute`}>
              전체 {num(rows.length)}개 · 진행 예정 {num(upcoming)}개{hidden > 0 ? ` · 숨김 ${num(hidden)}개` : ""}
            </p>
          ) : undefined
        }
      />

      <div className="mt-4 flex flex-wrap items-center gap-3">
        <button
          type="button"
          disabled={!settingsReady}
          onClick={() => { setNotice(null); setEditing({ draft: emptyDraft(data.today), isNew: true }); }}
          aria-haspopup="dialog"
          className={`inline-flex min-h-11 items-center gap-1.5 rounded-full bg-planet-ink px-5 ${T.strong} text-white hover:brightness-110 disabled:opacity-50`}
        >
          <span aria-hidden="true">＋</span> 새 행사 만들기
        </button>
        {notice && <p role={notice.error ? "alert" : "status"} className={`${T.small} font-semibold ${notice.error ? "text-[#9a3030]" : "text-[#1d6a45]"}`}>{notice.error ?? notice.message}</p>}
      </div>
      {editing && <EventEditor initial={editing.draft} isNew={editing.isNew} poster={editing.poster} mentors={data.mentorOptions} requests={editing.requests} onClose={() => setEditing(null)} onSaved={done} />}

      {reviewing > 0 && (
        <p role="status" className={`mt-4 rounded-2xl border border-[#f1d9a8] bg-[#fff8ea] px-4 py-3 ${T.small} font-semibold text-[#865510]`}>
          기관이 연 프로그램 {num(reviewing)}개가 검토를 기다립니다. 카드의 &lsquo;기관이 연 프로그램&rsquo;에서 승인하거나 반려해 주세요.
        </p>
      )}
      {(!settingsReady || !trafficReady) && (
        <div className="mt-4 rounded-2xl border border-[#f1d9a8] bg-[#fff8ea] px-4 py-3 text-[#865510]">
          {!settingsReady && <p className={T.small}>공개 설정 저장은 준비가 끝나면 쓸 수 있습니다. 그때까지는 처음 정해 둔 대로 행사가 보입니다.</p>}
          {!trafficReady && <p className={T.small}>방문 기록은 준비가 끝나면 이때부터 쌓입니다.</p>}
        </div>
      )}

      {rows.length === 0 ? (
        <div className="motion-surface mt-4 px-5 py-10 text-center">
          <p className={T.strong}>아직 등록된 행사가 없습니다</p>
          <p className={`mt-1 ${T.small} text-mute`}>행사가 생기면 여기에서 행사 페이지를 열고 닫거나, 멘토 목록 위 안내 기간을 정할 수 있습니다.</p>
        </div>
      ) : (
        <ul className="mt-4 grid gap-4">
          {rows.map((row) => (
            <li key={row.slug} className="min-w-0">
              <EventCard row={row} options={data.mentoringOptions} settingsReady={settingsReady} trafficReady={trafficReady} onEdit={(draft) => { setNotice(null); setEditing({ draft, isNew: false, poster: row.poster, requests: requestCounts(row) }); }} onDeleted={done} />
            </li>
          ))}
        </ul>
      )}
    </section>
  );
}

const STATUS_TONE = { soon: "blue", today: "ink", done: "soft" } as const;

type CardTab = "requests" | "crew" | "program" | "survey" | "settings";

function EventCard({ row, options, settingsReady, trafficReady, onEdit, onDeleted }: { row: EventRow; options: EventsData["mentoringOptions"]; settingsReady: boolean; trafficReady: boolean; onEdit: (draft: EventDraft) => void; onDeleted: (r: SiteActionResult) => void }) {
  const headingId = useId();
  const bodyId = useId();
  const tabsId = useId();
  // 처음에는 접어 둔다: 한 줄 요약만 보이고, 눌러서 펼친 프로그램만 작업한다
  const [open, setOpen] = useState(false);
  const [tab, setTab] = useState<CardTab>(row.requests ? "requests" : "crew");
  const requests = row.requests?.list ?? [];
  const live = row.requests?.list ? requests.filter((q) => !q.cancelled && !q.released).length : (row.requests?.total ?? 0);
  // 처리할 일: 아직 답하지 않은 새 문의 + 멘토 변경 대기
  const todo = requests.filter((q) => !q.released && (q.cancelled || q.status === "requested")).length;
  const reviewing = row.org && (row.org.review?.status ?? "pending") === "pending";
  const shownMentors = row.mentors.filter((m) => !m.paused).length;
  const responses = (row.live?.responses ?? 0) + (row.survey?.responses ?? 0);

  if (!open) {
    return (
      <article aria-labelledby={headingId} className="motion-surface overflow-hidden">
        <button type="button" onClick={() => setOpen(true)} aria-expanded={false} aria-controls={bodyId}
          className="flex w-full items-center gap-3 px-4 py-3.5 text-left hover:bg-sky-0/60 sm:gap-4 sm:px-5">
          <span className="min-w-0 flex-1">
            <span className="flex flex-wrap items-center gap-1.5">
              <Pill tone={STATUS_TONE[row.status.kind]}>{row.status.label}</Pill>
              {row.hidden && <Pill tone="violet">{row.custom ? "준비 중 · 닫힘" : "숨김"}</Pill>}
              {reviewing && <Pill tone="violet">승인 대기</Pill>}
              {row.custom && row.org && <Pill tone="violet">{row.org.org || row.org.name}</Pill>}
              {todo > 0 && <span className="inline-flex min-h-6 items-center rounded-full bg-[#e5394f] px-2.5 text-xs font-bold text-white">처리할 일 {num(todo)}건</span>}
            </span>
            <span id={headingId} className={`mt-1.5 block ${T.strong} wrap-anywhere text-ink sm:text-base`}>{row.name}</span>
            <span className={`mt-0.5 block ${T.caption} text-mute`}>
              {row.when}
              {row.mentors.length > 0 && ` · 멘토 ${num(shownMentors)}명`}
              {live > 0 && ` · 멘토 요청 ${num(live)}건`}
            </span>
          </span>
          <span className={`inline-flex min-h-10 shrink-0 items-center gap-1 rounded-full border border-ink/15 bg-white px-4 ${T.strong} text-planet-ink`}>
            펼치기 <span aria-hidden="true">▾</span>
          </span>
        </button>
      </article>
    );
  }

  const tabs: { id: CardTab; label: string; badge?: number }[] = [
    ...(row.requests ? [{ id: "requests" as const, label: "요청", badge: todo }] : []),
    { id: "crew", label: "멘토단" },
    { id: "program", label: "구성" },
    { id: "survey", label: "설문" },
    { id: "settings", label: "공개 설정" },
  ];
  const kpis: [string, string, boolean?][] = [
    ...(row.requests ? [["처리할 일", `${num(todo)}건`, todo > 0] as [string, string, boolean], ["멘토 요청", `${num(live)}건`] as [string, string]] : []),
    ["멘토단", row.mentors.length ? `${num(shownMentors)}/${num(row.mentors.length)}명` : "없음"],
    ["순서", `${num(row.sessions)}개`],
    ["30일 방문", trafficReady ? `${num(row.views.visitors)}명` : "준비 전"],
    ["설문 응답", `${num(responses)}개`],
  ];
  const panel = (id: CardTab) => ({ role: "tabpanel" as const, id: `${tabsId}-${id}-panel`, "aria-labelledby": `${tabsId}-${id}`, hidden: tab !== id, className: "[&>section]:border-t-0" });
  const moveTab = (e: KeyboardEvent<HTMLButtonElement>, i: number) => {
    const step = e.key === "ArrowRight" ? 1 : e.key === "ArrowLeft" ? -1 : 0;
    if (!step) return;
    e.preventDefault();
    const next = tabs[(i + step + tabs.length) % tabs.length];
    setTab(next.id);
    document.getElementById(`${tabsId}-${next.id}`)?.focus();
  };

  return (
    <article aria-labelledby={headingId} id={bodyId} className="motion-surface relative overflow-hidden">
      <button type="button" onClick={() => setOpen(false)} aria-expanded={true} aria-controls={bodyId}
        className={`absolute right-4 top-4 z-10 inline-flex min-h-9 items-center gap-1 rounded-full border border-ink/15 bg-white px-3.5 ${T.small} font-bold text-mute hover:border-planet-ink hover:text-planet-ink sm:right-5 sm:top-5`}>
        접기 <span aria-hidden="true">▴</span>
      </button>
      {/* 넓은 화면: 포스터 · 정보 · 숫자 칸 · 접기가 한 줄. 좁은 화면: 숫자 칸은 아래로 */}
      <div className="flex flex-col gap-4 p-4 sm:p-5 lg:flex-row lg:items-center lg:gap-6">
      <div className="flex min-w-0 flex-1 gap-4 sm:gap-5">
        <PosterTile poster={row.poster} title={row.name} date={row.date} className="max-sm:h-24 max-sm:w-[4.2rem]" />
        <div className="min-w-0 flex-1">
          <div className="flex items-start gap-2 pr-20 lg:pr-0">
            <p className="flex min-w-0 flex-1 flex-wrap items-center gap-1.5">
              <Pill tone={STATUS_TONE[row.status.kind]}>{row.status.label}</Pill>
              {row.hidden && <Pill tone="violet">{row.custom ? "준비 중 · 닫힘" : "숨김"}</Pill>}
              {row.custom && (row.org ? <Pill tone="violet">{row.org.org || row.org.name}이 만든 프로그램</Pill> : <Pill tone="blue">여기서 만든 행사</Pill>)}
              {row.featuredNow && (
                <Pill>
                  <span aria-hidden="true" className="mr-1.5 inline-block size-1.5 -translate-y-px rounded-full bg-planet align-middle" />
                  지금 멘토 목록 위에 보임
                </Pill>
              )}
            </p>
          </div>
          <h3 id={headingId} className={`mt-2 ${T.heading} wrap-anywhere`}>
            {row.name}
          </h3>
          {row.subtitle && <p className={`${T.small} wrap-anywhere text-planet-ink`}>{row.subtitle}</p>}
          <p className={`mt-1 ${T.caption} text-ink`}>
            {row.when}
            {row.venue && <span className="text-mute"> · {row.venue}</span>}
          </p>
          <div className="mt-3 flex flex-wrap items-center gap-x-2 gap-y-1.5">
            <Link
              href={`/events/${encodeURIComponent(row.slug)}`}
              target="_blank"
              rel="noopener"
              className={`inline-flex min-h-10 items-center gap-1 rounded-full border border-ink/15 bg-white px-4 ${T.strong} text-ink hover:border-planet-ink hover:text-planet-ink`}
            >
              행사 페이지 <span aria-hidden="true">↗</span>
              <span className="sr-only">(새 창)</span>
            </Link>
            {row.custom && (
              <button type="button" disabled={!settingsReady} onClick={() => onEdit(row.custom!)} aria-haspopup="dialog" className={`inline-flex min-h-10 items-center gap-1 rounded-full border border-planet-ink/30 bg-white px-4 ${T.strong} text-planet-ink hover:border-planet-ink disabled:opacity-50`}>
                <span aria-hidden="true">✎</span> 내용 고치기
              </button>
            )}
            {row.custom && row.hidden && <DeleteEventButton slug={row.slug} name={row.name} onDone={onDeleted} />}
            {row.hidden && <span className={`${T.caption} text-mute`}>지금은 닫혀 있어 열면 &lsquo;페이지 없음&rsquo;이 보입니다</span>}
          </div>
        </div>
      </div>

      {/* 숫자 칸: 펼치자마자 이 프로그램 상황이 한눈에 */}
      <dl className="grid shrink-0 grid-cols-3 gap-1.5 sm:gap-2 lg:mr-20 lg:w-[26rem]">
        {kpis.map(([label, value, warn]) => (
          <div key={label} className={`min-w-0 rounded-xl border px-2.5 py-2 sm:px-3 ${warn ? "border-[#f3b4bf] bg-[#fff1f3]" : "border-ink/10 bg-sky-0"}`}>
            <dt className="truncate text-xs font-semibold text-mute">{label}</dt>
            <dd className={`mt-0.5 text-base font-black tabular-nums ${warn ? "text-[#c8243f]" : "text-planet-ink"}`}>{value}</dd>
          </div>
        ))}
      </dl>
      </div>

      <OrgReview row={row} settingsReady={settingsReady} />

      {/* 탭: 한 번에 한 칸만 보여 화면이 짧고, 무엇을 보고 있는지 분명하다 */}
      <div role="tablist" aria-label={`${row.name} 관리`} className="flex gap-1 overflow-x-auto border-y border-ink/10 px-2 sm:px-3">
        {tabs.map((t, i) => {
          const on = tab === t.id;
          return (
            <button
              key={t.id}
              id={`${tabsId}-${t.id}`}
              type="button"
              role="tab"
              aria-selected={on}
              aria-controls={`${tabsId}-${t.id}-panel`}
              tabIndex={on ? 0 : -1}
              onClick={() => setTab(t.id)}
              onKeyDown={(e) => moveTab(e, i)}
              className={`relative inline-flex min-h-11 shrink-0 items-center gap-1.5 whitespace-nowrap px-3 text-sm font-bold ${on ? "text-ink" : "text-mute hover:text-ink"}`}
            >
              {t.label}
              {t.badge ? <span className="min-w-5 rounded-full bg-[#e5394f] px-1.5 text-center text-[11px] leading-5 tabular-nums text-white">{num(t.badge)}<span className="sr-only">건 처리할 일</span></span> : null}
              {on && <span aria-hidden="true" className="absolute inset-x-2 -bottom-px h-0.5 rounded-full bg-planet-ink" />}
            </button>
          );
        })}
      </div>

      {row.requests && (
        <div {...panel("requests")}>
          <EventRequests slug={row.slug} name={row.name} requests={row.requests} />
        </div>
      )}
      <div {...panel("crew")}>
        <section aria-labelledby={`${tabsId}-crew-h`} className="min-w-0 p-4 sm:p-5">
          <h4 id={`${tabsId}-crew-h`} className={`flex flex-wrap items-baseline gap-x-2 ${HOLO_BAND}`}>
            <Tag>CREW</Tag>
            <span className={T.heading}>연사 · 멘토단</span>
            <span className={`${T.small} text-mute`}>이 프로그램에 나오는 사람</span>
          </h4>
          <div className="mt-4 grid gap-5 lg:grid-cols-[14rem_minmax(0,1fr)]">
            <People label="연사" people={row.speakers} />
            <Crew event={row.slug} people={row.mentors} disabled={!settingsReady} />
          </div>
        </section>
      </div>
      <div {...panel("program")}>
        <EventProgram row={row} options={options} settingsReady={settingsReady} />
      </div>
      <div {...panel("survey")}>
        <EventSurvey row={row} settingsReady={settingsReady} />
      </div>
      <div {...panel("settings")}>
        <EventSettings row={row} settingsReady={settingsReady} />
      </div>
    </article>
  );
}

function People({ label, people }: { label: string; people: EventPerson[] }) {
  return (
    <div className="min-w-0">
      <p className="text-[13px] font-bold leading-relaxed text-mute">
        {label} {people.length > 0 && <span className="tabular-nums">{num(people.length)}명</span>}
      </p>
      {people.length > 0 ? (
        <ul className="mt-1.5 flex flex-wrap gap-1.5">
          {people.map((p) => (
            <li key={p.slug} className="inline-flex min-h-8 max-w-full items-center gap-1.5 rounded-full border border-ink/10 bg-sky-0 py-0.5 pl-0.5 pr-3">
              {p.photo ? (
                // eslint-disable-next-line @next/next/no-img-element
                <img src={p.photo} alt="" width={600} height={800} className="size-7 shrink-0 rounded-full object-cover object-top" />
              ) : (
                <span aria-hidden="true" className="grid size-7 shrink-0 place-items-center rounded-full bg-sky-1 text-xs font-bold text-planet-ink">
                  {p.name.slice(0, 1)}
                </span>
              )}
              <span className={`min-w-0 truncate ${T.small}`}>{p.name}</span>
            </li>
          ))}
        </ul>
      ) : (
        <p className={`mt-1 ${T.small} text-mute`}>아직 없습니다</p>
      )}
    </div>
  );
}

/**
 * 멘토단: 멘토마다 이 행사에서 잠깐 숨기기 스위치. 숨긴 동안은 행사 페이지 · 광장에 없고 요청을 받지 않는다.
 * 멘토단에서 빼는 것이 아니라 다시 켜면 그대로 요청을 받는다 (이미 받은 요청은 그대로).
 */
function Crew({ event, people, disabled }: { event: string; people: EventPerson[]; disabled: boolean }) {
  const [paused, setPaused] = useState<Record<string, boolean>>(() => Object.fromEntries(people.map((p) => [p.slug, Boolean(p.paused)])));
  const [result, setResult] = useState<SiteActionResult | null>(null);
  const [pending, start] = useTransition();
  const shown = people.filter((p) => !paused[p.slug]).length;
  const toggle = (p: EventPerson) => {
    const next = !paused[p.slug];
    setPaused((s) => ({ ...s, [p.slug]: next }));
    setResult(null);
    start(async () => {
      const r = await setEventMentorPaused(event, p.slug, next);
      setResult(r);
      if (r.error) setPaused((s) => ({ ...s, [p.slug]: !next }));
    });
  };
  return (
    <div className="min-w-0">
      <p className="text-[13px] font-bold leading-relaxed text-mute">
        멘토 {people.length > 0 && <span className="tabular-nums">{num(people.length)}명</span>}
        {people.length > 0 && shown < people.length && <span className="ml-1 font-semibold text-[#865510]">· 숨김 {num(people.length - shown)}명</span>}
      </p>
      {people.length > 0 ? (
        <>
          <ul className="mt-1.5 flex flex-wrap gap-1.5">
            {people.map((p) => {
              const off = paused[p.slug];
              return (
                <li key={p.slug}>
                  <button
                    type="button"
                    role="switch"
                    aria-checked={!off}
                    aria-label={`${p.name} 멘토 이 행사에 보이기`}
                    disabled={disabled || pending}
                    onClick={() => toggle(p)}
                    title={off ? "숨김 · 누르면 다시 보이고 요청을 받습니다" : "보임 · 누르면 이 행사에서 잠깐 숨깁니다"}
                    className={`inline-flex min-h-8 max-w-full items-center gap-1.5 rounded-full border py-0.5 pl-0.5 pr-2 disabled:cursor-not-allowed ${off ? "border-dashed border-ink/25 bg-white opacity-60" : "border-ink/10 bg-sky-0 hover:border-planet-ink"}`}
                  >
                    {p.photo ? (
                      // eslint-disable-next-line @next/next/no-img-element
                      <img src={p.photo} alt="" width={600} height={800} className={`size-7 shrink-0 rounded-full object-cover object-top ${off ? "grayscale" : ""}`} />
                    ) : (
                      <span aria-hidden="true" className="grid size-7 shrink-0 place-items-center rounded-full bg-sky-1 text-xs font-bold text-planet-ink">
                        {p.name.slice(0, 1)}
                      </span>
                    )}
                    <span className={`min-w-0 truncate ${T.small} ${off ? "line-through" : ""}`}>{p.name}</span>
                    <span aria-hidden="true" className={`relative inline-flex h-4 w-7 shrink-0 rounded-full transition-colors ${off ? "bg-ink/25" : "bg-planet-ink"}`}>
                      <span className={`absolute top-0.5 size-3 rounded-full bg-white transition-transform ${off ? "left-0.5" : "left-3.5"}`} />
                    </span>
                  </button>
                </li>
              );
            })}
          </ul>
          <p className={`mt-1.5 ${T.caption} text-mute`}>스위치를 끄면 이 행사에서 잠깐 숨겨져 요청을 받지 않아요. 다시 켜면 바로 요청을 받아요.</p>
          {result && (
            <p role="status" className={`mt-1 ${T.small} ${result.error ? "text-[#b33d3d]" : "text-planet-ink"}`}>
              {result.error ?? result.message}
            </p>
          )}
        </>
      ) : (
        <p className={`mt-1 ${T.small} text-mute`}>아직 없습니다</p>
      )}
    </div>
  );
}

/** 카드의 '공개 설정' 탭. 저장하면 화면이 새 값으로 다시 그려진다 */
function EventSettings({ row, settingsReady }: { row: EventRow; settingsReady: boolean }) {
  const [open, setOpen] = useState(!row.hidden);
  const [date, setDate] = useState(row.featuredUntil);
  const [mode, setMode] = useState(row.surveyMode);
  const [result, setResult] = useState<SiteActionResult | null>(null);
  const [pending, startTransition] = useTransition();
  const dateId = useId();
  const helpId = useId();
  const warnId = useId();

  const changed = open !== !row.hidden || date !== row.featuredUntil || mode !== row.surveyMode;
  const canSave = settingsReady && !pending && changed && Boolean(date);

  function save(e: FormEvent<HTMLFormElement>) {
    e.preventDefault();
    if (!canSave) return;
    const hidden = !open;
    const featuredUntil = date === row.featuredDefault ? null : date;
    setResult(null);
    startTransition(async () => {
      try {
        setResult(await setEventSettings(row.slug, { hidden, featuredUntil, surveyMode: mode }));
      } catch {
        setResult({ error: "저장하지 못했습니다. 잠시 뒤 다시 해 주세요." });
      }
    });
  }

  const statusText = result?.error ?? (result?.ok ? (result.message ?? "저장했습니다.") : "");

  return (
    <form onSubmit={save} aria-label={`${row.name} 공개 설정`} className="min-w-0 p-4 sm:p-5">
      <p className={`flex flex-wrap items-baseline gap-x-2 ${HOLO_BAND}`}>
        <Tag>SETTINGS</Tag>
        <span className={T.heading}>공개 설정</span>
        <span className={`${T.small} text-mute`}>행사 페이지 공개 · 멘토 목록 위 안내 · 설문 방식</span>
      </p>

      <fieldset disabled={!settingsReady || pending} className="mt-4 min-w-0 max-w-xl">
        <legend className="sr-only">{row.name} 공개 설정</legend>

        <label className="relative flex min-h-10 cursor-pointer items-center justify-between gap-3 has-[:disabled]:cursor-not-allowed">
          <span className="min-w-0">
            <span className={`block ${T.strong}`}>행사 페이지 공개</span>
            <span aria-hidden="true" className={`block ${T.caption} ${open ? "text-planet-ink" : "text-mute"}`}>
              {open ? "누구나 볼 수 있습니다" : "닫혀 있습니다"}
            </span>
          </span>
          <input
            type="checkbox"
            role="switch"
            checked={open}
            onChange={(e) => {
              setOpen(e.target.checked);
              setResult(null);
            }}
            aria-describedby={open ? undefined : warnId}
            className="peer sr-only"
          />
          <span
            aria-hidden="true"
            className="relative h-7 w-12 shrink-0 rounded-full bg-ink/20 transition-colors after:absolute after:left-1 after:top-1 after:size-5 after:rounded-full after:bg-white after:shadow after:transition-transform peer-checked:bg-planet-ink peer-checked:after:translate-x-5 peer-focus-visible:outline-2 peer-focus-visible:outline-offset-2 peer-focus-visible:outline-planet-ink peer-disabled:opacity-50"
          />
        </label>
        {!open && (
          <p id={warnId} className={`mt-2 rounded-xl border border-[#f1d9a8] bg-[#fff8ea] px-3 py-2 ${T.small} text-[#865510]`}>
            닫으면 행사 페이지 주소로 들어와도 &lsquo;페이지 없음&rsquo;이 보이고, 멘토 페이지의 행사 버튼도 사라집니다.
          </p>
        )}

        <div className="mt-4">
          <label htmlFor={dateId} className="block text-[13px] font-bold leading-relaxed">
            멘토 목록 위 안내 마지막 날
          </label>
          <div className="mt-1 flex flex-wrap items-center gap-2">
            <input
              id={dateId}
              type="date"
              value={date}
              onChange={(e) => {
                setDate(e.target.value);
                setResult(null);
              }}
              aria-describedby={helpId}
              className={`min-h-10 min-w-0 flex-1 basis-40 rounded-xl border border-ink/15 bg-white px-3 ${T.body} outline-none focus:border-planet-ink disabled:opacity-60`}
            />
            <button
              type="button"
              onClick={() => {
                setDate(row.featuredDefault);
                setResult(null);
              }}
              disabled={date === row.featuredDefault}
              className={`inline-flex min-h-10 shrink-0 items-center rounded-full border border-ink/15 bg-white px-4 ${T.strong} text-ink hover:border-planet-ink hover:text-planet-ink disabled:cursor-not-allowed disabled:opacity-50 disabled:hover:border-ink/15 disabled:hover:text-ink`}
            >
              원래대로
            </button>
          </div>
          <p id={helpId} className={`mt-1 ${T.caption} text-mute`}>
            이 날까지 멘토 목록 맨 위에 행사 안내가 보입니다. 원래 날짜 {dotDate(row.featuredDefault)}
          </p>
          {!date && <p className={`mt-1 ${T.caption} text-[#b33d3d]`}>안내 마지막 날을 골라 주세요.</p>}
        </div>

        <fieldset className="mt-4 min-w-0">
          <legend className="text-[13px] font-bold leading-relaxed">설문 방식</legend>
          <div className="mt-1 grid gap-1.5">
            {(
              [
                ["site", "사이트 설문", "행사 페이지에서 바로 답하고, 결과가 아래에 바로 쌓입니다"],
                ["link", "구글 · 네이버 폼", row.surveyLink ? "코드에 적힌 설문 링크로 보냅니다. 결과는 파일로 올려 봅니다" : "이 행사에는 설문 링크가 없습니다"],
              ] as const
            ).map(([value, label, help]) => (
              <label
                key={value}
                className={`flex min-h-10 cursor-pointer items-start gap-2.5 rounded-xl border bg-white px-3 py-2 has-[:checked]:border-planet-ink has-[:disabled]:cursor-not-allowed has-[:disabled]:opacity-50 ${mode === value ? "border-planet-ink" : "border-ink/15"}`}
              >
                <input
                  type="radio"
                  name={`survey-mode-${row.slug}`}
                  value={value}
                  aria-label={label}
                  checked={mode === value}
                  disabled={value === "link" && !row.surveyLink}
                  onChange={() => {
                    setMode(value);
                    setResult(null);
                  }}
                  className="mt-1 size-4 shrink-0 accent-[var(--color-planet-ink)]"
                />
                <span className="min-w-0">
                  <span className={`block ${T.strong}`}>
                    {label}
                    {value === row.surveyModeDefault && <span className={`ml-1 ${T.caption} font-normal text-mute`}>(기본)</span>}
                  </span>
                  <span className={`block ${T.caption} text-mute`}>{help}</span>
                </span>
              </label>
            ))}
          </div>
        </fieldset>
      </fieldset>

      <div className="mt-4 flex flex-wrap items-center gap-x-3 gap-y-2">
        <button
          type="submit"
          disabled={!canSave}
          className={`inline-flex min-h-10 items-center rounded-full bg-planet-ink px-6 ${T.strong} text-white hover:brightness-110 disabled:cursor-not-allowed disabled:opacity-50 disabled:hover:brightness-100`}
        >
          {pending ? "저장 중…" : "저장"}
        </button>
        <p role="status" className={`min-w-0 flex-1 ${T.small} ${result?.error ? "text-[#b33d3d]" : "text-[#2f7a4a]"}`}>
          {statusText}
        </p>
      </div>
    </form>
  );
}

/** 멘토별로 들어온 행사 요청 수 (멘토단에서 빼려는 멘토에게 요청이 남아 있는지 알리는 데 쓴다) */
function requestCounts(row: EventRow): Record<string, number> {
  const out: Record<string, number> = {};
  // 취소한 요청은 멘토에게서 이미 떨어졌으니 세지 않는다
  for (const q of row.requests?.list ?? []) if (!q.cancelled && !q.released) out[q.mentor] = (out[q.mentor] ?? 0) + 1;
  return out;
}
