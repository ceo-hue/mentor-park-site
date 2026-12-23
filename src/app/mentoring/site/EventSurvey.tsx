"use client";

import { Orb } from "@/components/ui/Orb";
import { Saturn } from "@/components/ui/toggles/Marks";
import { useId, useRef, useState, useTransition, type ChangeEvent } from "react";
import { HOLO_BAND, T, Tag } from "@/app/mentoring/ui";
import { readSurveyBytes, summarizeSurvey, type SurveyQuestion, type SurveySummary } from "@/lib/site/survey";
import { saveEventSurvey, type SiteActionResult } from "./actions";
import { kstDot, num } from "./format";
import { Attendance, PaperSurveys } from "./EventRecords";
import type { EventRow } from "./types";

/**
 * 행사 카드 아래 '설문 응답': 사이트 설문 답(바로 쌓인다) + 구글 · 네이버 폼 응답 파일 요약.
 */
export function EventSurvey({ row, settingsReady }: { row: EventRow; settingsReady: boolean }) {
  const headingId = useId();
  const live = row.live;
  return (
    <section aria-labelledby={headingId} className="min-w-0 border-t border-ink/10 p-4 sm:p-5">
      <h4 id={headingId} className={`flex flex-wrap items-baseline gap-x-2 ${HOLO_BAND}`}>
        <Tag>SURVEY</Tag>
        <span className={T.heading}>설문 응답</span>
        <span className={`${T.small} text-mute`}>행사 페이지 설문: {row.surveyMode === "site" ? "사이트 설문" : "구글 · 네이버 폼"}</span>
      </h4>

      <Attendance row={row} />

      <div className="mt-3 rounded-2xl border border-ink/10 p-3 sm:p-4">
        <div className="flex flex-wrap items-center justify-between gap-x-4 gap-y-2">
          <p className="flex flex-wrap items-baseline gap-x-2">
            <span className={T.strong}>사이트 설문</span>
            {live && (
              <span className={`${T.small} text-mute`}>
                응답 {num(live.responses)}개{row.paper?.length ? ` (현장 종이 ${num(row.paper.length)}장 포함)` : ""}
                {live.uploadedAt ? ` · 마지막 ${kstDot(live.uploadedAt)}` : ""}
              </span>
            )}
          </p>
          {row.surveyMode === "site" && (
            <a href={row.surveyPath} target="_blank" rel="noopener" className={`inline-flex min-h-10 items-center gap-1 rounded-full border border-ink/15 bg-white px-4 ${T.strong} text-ink hover:border-planet-ink hover:text-planet-ink`}>
              설문 페이지<Orb small />
              <span className="sr-only">(새 창)</span>
            </a>
          )}
        </div>
        {row.surveyMode !== "site" && <p className={`${T.small} mt-1 text-mute`}>지금은 구글 · 네이버 폼을 쓰고 있어 사이트 설문은 닫혀 있습니다. 공개 설정의 &lsquo;설문 방식&rsquo;에서 바꿀 수 있습니다.</p>}
        {!live ? (
          <p className={`${T.small} mt-2 text-mute`}>설문 답을 둘 표를 만든 뒤에 쓸 수 있습니다.</p>
        ) : live.responses === 0 ? (
          <p className={`${T.small} mt-2 text-mute`}>아직 응답이 없습니다. 행사 페이지의 설문 버튼과 QR이 이 설문으로 이어집니다.</p>
        ) : (
          <SurveyResults summary={live} />
        )}
        {live && <PaperSurveys row={row} />}
      </div>

      <FileSurvey slug={row.slug} eventName={row.name} survey={row.survey} settingsReady={settingsReady} />
    </section>
  );
}

function SurveyResults({ summary }: { summary: SurveySummary }) {
  return (
    <ol className="mt-4 grid gap-3 lg:grid-cols-2">
      {summary.questions.map((q, i) => (
        <Question key={`${i}-${q.title}`} q={q} n={i + 1} />
      ))}
    </ol>
  );
}

/**
 * 파일로 올린 응답.
 * 구글 폼 · 네이버 폼에서 내려받은 파일을 고르면 이 브라우저에서 읽어 요약을 보여 주고, 저장을 누르면 요약만 서버에 보낸다.
 * 이름 · 연락처 · 이메일 칸은 읽을 때 빼고, 주관식 답 안의 전화번호 · 이메일도 지운다.
 */

const MAX_FILE = 10 * 1024 * 1024;
const pct = (n: number, of: number) => (of > 0 ? Math.round((n / of) * 100) : 0);

function FileSurvey({ slug, eventName, survey, settingsReady }: { slug: string; eventName: string; survey: SurveySummary | null; settingsReady: boolean }) {
  const [draft, setDraft] = useState<SurveySummary | null>(null);
  const [msg, setMsg] = useState<SiteActionResult | null>(null);
  const [reading, setReading] = useState(false);
  const [pending, start] = useTransition();
  const inputRef = useRef<HTMLInputElement>(null);
  const inputId = useId();
  const headingId = useId();

  async function pick(e: ChangeEvent<HTMLInputElement>) {
    const file = e.target.files?.[0];
    e.target.value = "";
    if (!file) return;
    setMsg(null);
    if (file.size > MAX_FILE) {
      setMsg({ error: "파일이 너무 큽니다 (10MB까지)." });
      return;
    }
    setReading(true);
    try {
      const rows = readSurveyBytes(file.name, new Uint8Array(await file.arrayBuffer()));
      const s = summarizeSurvey(rows, file.name);
      if (!s.questions.length) setMsg({ error: "파일에서 질문을 찾지 못했습니다. 첫 줄에 질문 제목이 있는 파일인지 확인해 주세요." });
      else setDraft(s);
    } catch (err) {
      setMsg({ error: err instanceof Error && /[가-힣]/.test(err.message) ? err.message : "파일을 읽지 못했습니다. 구글 폼 CSV · 엑셀(.xlsx)이나 네이버 폼 엑셀 파일인지 확인해 주세요." });
    } finally {
      setReading(false);
    }
  }

  function save(summary: SurveySummary | null) {
    setMsg(null);
    start(async () => {
      try {
        const r = await saveEventSurvey(slug, summary);
        setMsg(r);
        if ("ok" in r) setDraft(null);
      } catch {
        setMsg({ error: "저장하지 못했습니다. 인터넷 연결을 확인하고, 안 되면 화면을 새로 고친 뒤 다시 해 주세요." });
      }
    });
  }

  const shown = draft ?? survey;
  const busy = pending || reading;

  return (
    <section aria-labelledby={headingId} className="mt-3 min-w-0 rounded-2xl border border-ink/10 p-3 sm:p-4">
      <div className="flex flex-wrap items-center justify-between gap-x-4 gap-y-2">
        <h5 id={headingId} className="flex flex-wrap items-baseline gap-x-2">
          <span className={T.strong}>파일로 올린 응답</span>
          <span className={`${T.small} text-mute`}>{shown ? `응답 ${num(shown.responses)}개 · 질문 ${num(shown.questions.length)}개` : "구글 · 네이버 폼"}</span>
        </h5>
        <div className="flex flex-wrap gap-2">
          <input ref={inputRef} id={inputId} type="file" accept=".csv,.xlsx,.zip,text/csv,application/vnd.openxmlformats-officedocument.spreadsheetml.sheet,application/zip" className="sr-only" onChange={pick} disabled={busy || !settingsReady} />
          {!draft && (
            <label
              htmlFor={inputId}
              aria-disabled={busy || !settingsReady}
              className={`inline-flex min-h-10 cursor-pointer items-center rounded-full px-4 ${T.strong} ${survey ? "border border-ink/15 bg-white text-ink hover:border-planet-ink hover:text-planet-ink" : "bg-planet-ink text-white hover:brightness-110"} ${busy || !settingsReady ? "pointer-events-none opacity-50" : ""}`}
              onKeyDown={(e) => {
                if (e.key === "Enter" || e.key === " ") {
                  e.preventDefault();
                  inputRef.current?.click();
                }
              }}
              tabIndex={0}
              role="button"
            >
              {reading ? "읽는 중…" : survey ? "새 파일로 바꾸기" : "응답 파일 올리기"}
            </label>
          )}
          {survey && !draft && (
            <button
              type="button"
              disabled={busy}
              onClick={() => {
                if (window.confirm(`${eventName} 설문 요약을 지울까요? 구글 폼 · 네이버 폼의 원래 응답은 그대로 있습니다.`)) save(null);
              }}
              className={`min-h-10 rounded-full px-3 ${T.small} text-mute hover:text-[#b33d3d] disabled:opacity-50`}
            >
              요약 지우기
            </button>
          )}
        </div>
      </div>

      {!settingsReady && <p className={`${T.small} mt-2 text-mute`}>설정 표를 만든 뒤에 올릴 수 있습니다.</p>}

      {draft && (
        <div className="mt-3 rounded-2xl border border-planet-ink/25 bg-sky-0 p-3 sm:p-4">
          <p className={T.strong}>
            {draft.fileName} · 응답 {num(draft.responses)}개를 읽었습니다
          </p>
          <p className={`${T.small} mt-1 text-mute`}>
            {draft.dropped.length ? `개인정보 칸 ${draft.dropped.length}개(${draft.dropped.join(", ")})는 빼고 ` : "개인정보 칸은 찾지 못했습니다. "}
            아래 요약만 저장합니다. 원본 파일은 서버로 보내지 않습니다.
          </p>
          <div className="mt-3 flex flex-wrap gap-2">
            <button type="button" disabled={pending} onClick={() => save(draft)} className={`min-h-10 rounded-full bg-planet-ink px-5 ${T.strong} text-white hover:brightness-110 disabled:opacity-50`}>
              {pending ? "저장 중…" : "이 요약 저장"}
            </button>
            <button type="button" disabled={pending} onClick={() => setDraft(null)} className={`min-h-10 rounded-full border border-ink/15 bg-white px-4 ${T.strong} text-ink hover:border-planet-ink`}>
              취소
            </button>
          </div>
        </div>
      )}

      <p role="status" className={msg && "ok" in msg ? `${T.small} mt-2 text-planet-ink` : "sr-only"}>
        {msg && "ok" in msg ? msg.message : ""}
      </p>
      {msg && "error" in msg && (
        <p role="alert" className={`${T.small} mt-2 text-[#b33d3d]`}>
          {msg.error}
        </p>
      )}

      {!shown && (
        <div className={`${T.small} mt-3 rounded-2xl bg-sky-0 px-4 py-3 text-mute`}>
          <p>설문 응답 파일을 올리면 질문마다 결과를 그림으로 보여 줍니다.</p>
          <ul className="mt-1.5 list-disc space-y-0.5 pl-5">
            <li>구글 폼: 응답 탭 → 점 세 개(⋮) → &lsquo;응답 다운로드(.csv)&rsquo; (zip 그대로 올려도 됩니다)</li>
            <li>네이버 폼: 결과 → &lsquo;엑셀 다운로드&rsquo;</li>
          </ul>
          <p className="mt-1.5">이름 · 연락처 · 이메일 칸은 자동으로 빼고 요약만 저장합니다.</p>
        </div>
      )}

      {shown && (
        <>
          {!draft && survey && (
            <p className={`${T.caption} mt-1 text-mute`}>
              {survey.fileName} · {kstDot(survey.uploadedAt)}에 올림
              {survey.dropped.length > 0 && ` · 개인정보 칸 ${survey.dropped.length}개는 빼고 저장함`}
            </p>
          )}
          <SurveyResults summary={shown} />
        </>
      )}
    </section>
  );
}

function Question({ q, n }: { q: SurveyQuestion; n: number }) {
  return (
    <li className={`min-w-0 rounded-2xl border border-ink/10 bg-white p-3 sm:p-4 ${q.kind === "text" ? "lg:col-span-2" : ""}`}>
      <p className={`${T.strong} wrap-anywhere`}>
        <span className="text-mute">{n}. </span>
        {q.title}
      </p>
      <p className={`${T.caption} mt-0.5 text-mute`}>
        {num(q.answered)}명 답함{q.kind === "choice" && q.multi ? " · 여러 개 고를 수 있음" : ""}
      </p>
      {q.kind === "scale" && <Scale q={q} />}
      {q.kind === "choice" && <Choice q={q} />}
      {q.kind === "text" && <Answers q={q} />}
    </li>
  );
}

/** 점수: 평균 + 점수별 사람 수 막대 (한 가지 색) */
function Scale({ q }: { q: Extract<SurveyQuestion, { kind: "scale" }> }) {
  const scores = q.counts.map((count, score) => ({ score, count })).filter((x) => x.score > 0 || x.count > 0);
  const max = Math.max(1, ...scores.map((x) => x.count));
  return (
    <div className="mt-2">
      <p className="flex items-baseline gap-1.5">
        <span className="text-3xl font-black text-ink">{q.average.toFixed(1)}</span>
        <span className={`${T.small} text-mute`}>/ {q.max}점 평균</span>
      </p>
      <div role="img" aria-label={scores.map((x) => `${x.score}점 ${x.count}명`).join(", ")} className="mt-2 flex h-24 items-end gap-1.5 border-b border-ink/15">
        {scores.map((x) => (
          <div key={x.score} title={`${x.score}점 · ${x.count}명 (${pct(x.count, q.answered)}%)`} className="flex h-full min-w-0 flex-1 flex-col items-center justify-end">
            {x.count > 0 && <span className={`${T.caption} text-mute`}>{x.count}</span>}
            <div className="w-full max-w-10 rounded-t-[4px] bg-planet-ink" style={{ height: x.count ? `${Math.max(4, (x.count / max) * 78)}%` : "0" }} />
          </div>
        ))}
      </div>
      <div aria-hidden="true" className="mt-1 flex gap-1.5">
        {scores.map((x) => (
          <span key={x.score} className={`${T.caption} flex-1 text-center text-mute`}>
            {x.score}점
          </span>
        ))}
      </div>
    </div>
  );
}

/** 고르기: 많이 고른 순 가로 막대 (한 가지 색) */
function Choice({ q }: { q: Extract<SurveyQuestion, { kind: "choice" }> }) {
  return (
    <ul className="mt-2 grid gap-2">
      {q.options.map((o) => (
        <li key={o.label} className="min-w-0">
          <div className="flex items-baseline justify-between gap-3">
            <span className={`${T.small} min-w-0 wrap-anywhere`}>{o.label}</span>
            <span className="shrink-0 whitespace-nowrap">
              <span className={T.strong}>{num(o.count)}</span>
              <span className={`${T.caption} text-mute`}> · {pct(o.count, q.answered)}%</span>
            </span>
          </div>
          <span aria-hidden="true" className="mt-1 block h-2 overflow-hidden rounded-full bg-sky-1">
            <span className="block h-full rounded-full bg-planet-ink" style={{ width: `${Math.max(o.count ? 2 : 0, pct(o.count, q.answered))}%` }} />
          </span>
        </li>
      ))}
    </ul>
  );
}

/** 주관식: 처음 5개, 더 보기 */
function Answers({ q }: { q: Extract<SurveyQuestion, { kind: "text" }> }) {
  const [all, setAll] = useState(false);
  const list = all ? q.answers : q.answers.slice(0, 5);
  return (
    <div className="mt-2">
      <ul className="grid gap-1.5">
        {list.map((a, i) => (
          <li key={i} className={`${T.small} wrap-anywhere whitespace-pre-line rounded-xl bg-sky-0 px-3 py-2`}>
            {a}
          </li>
        ))}
      </ul>
      {q.answers.length > 5 && (
        <button type="button" onClick={() => setAll((x) => !x)} aria-expanded={all} className={`mt-2 inline-flex min-h-10 items-center gap-2 rounded-full border border-ink/15 bg-white px-4 ${T.small} text-ink hover:border-planet-ink`}>
          {all ? "접기" : `${num(q.answers.length - 5)}개 더 보기`}
          <Saturn size={18} />
        </button>
      )}
    </div>
  );
}
