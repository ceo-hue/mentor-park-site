"use client";

import { Saturn } from "@/components/ui/toggles/Marks";
import { useId, useState, useTransition, type FormEvent } from "react";
import { T } from "@/app/mentoring/ui";
import { SCALE_MAX, type FormAnswer } from "@/lib/site/survey-form";
import type { SiteActionResult } from "./actions";
import { addPaperSurvey, deletePaperSurvey, setEventAttendance } from "./event-records-actions";
import { kst, num } from "./format";
import type { EventRow } from "./types";

const btn = `inline-flex min-h-10 items-center justify-center rounded-full px-4 ${T.strong} disabled:cursor-not-allowed disabled:opacity-50`;
const primary = `${btn} bg-planet-ink px-5 text-white hover:brightness-110`;
const outline = `${btn} border border-ink/15 bg-white text-ink hover:border-planet-ink`;
const when = (iso: string) => kst(iso).slice(0, 16).replace(/-/g, ".").replace("T", " ");

function Message({ msg }: { msg: SiteActionResult | null }) {
  return (
    <>
      <p role="status" className={msg?.ok ? `${T.small} mt-2 text-planet-ink` : "sr-only"}>
        {msg?.ok ? msg.message : ""}
      </p>
      {msg?.error && (
        <p role="alert" className={`${T.small} mt-2 text-[#b33d3d]`}>
          {msg.error}
        </p>
      )}
    </>
  );
}

/** 실제 참석 인원. 설문 응답 수와 나란히 보여 주고, 고칠 때마다 누가 언제 바꿨는지 남긴다 */
export function Attendance({ row }: { row: EventRow }) {
  const a = row.attendance;
  const [editing, setEditing] = useState(false);
  const [value, setValue] = useState("");
  const [msg, setMsg] = useState<SiteActionResult | null>(null);
  const [pending, start] = useTransition();
  const inputId = useId();
  const count = a?.count ?? null;
  const responses = row.live?.responses ?? 0;
  const fileResponses = row.survey?.responses ?? 0;

  function save(next: number | null) {
    setMsg(null);
    start(async () => {
      try {
        const r = await setEventAttendance(row.slug, next);
        setMsg(r);
        if (r.ok) setEditing(false);
      } catch {
        setMsg({ error: "저장하지 못했습니다. 잠시 뒤 다시 해 주세요." });
      }
    });
  }

  function submit(e: FormEvent<HTMLFormElement>) {
    e.preventDefault();
    const n = Number(value);
    if (!value.trim() || !Number.isInteger(n) || n < 0) {
      setMsg({ error: "참석 인원은 0 이상의 숫자로 적어 주세요." });
      return;
    }
    save(n);
  }

  return (
    <div className="mt-3 rounded-2xl border border-ink/10 p-3 sm:p-4">
      <div className="flex flex-wrap items-center justify-between gap-x-4 gap-y-2">
        <div className="min-w-0">
          <p className="flex flex-wrap items-baseline gap-x-2">
            <span className={T.strong}>실제 참석 인원</span>
            <span className={`${T.heading} tabular-nums`}>{count === null ? "—" : `${num(count)}명`}</span>
          </p>
          {count !== null && count > 0 && (
            <p className={`${T.small} mt-0.5 text-mute`}>
              {row.live && `설문 응답 ${num(responses)}개 · 응답률 ${Math.round((responses / count) * 100)}%`}
              {row.live && fileResponses > 0 && " · "}
              {fileResponses > 0 && `파일 응답 ${num(fileResponses)}개 · 응답률 ${Math.round((fileResponses / count) * 100)}%`}
            </p>
          )}
          {a && (
            <p className={`${T.caption} mt-0.5 text-mute`}>
              {a.count === null ? "지움" : "적음"} · {a.by} · {when(a.at)}
            </p>
          )}
        </div>
        {!editing && (
          <div className="flex flex-wrap gap-1.5">
            <button
              type="button"
              disabled={pending}
              onClick={() => {
                setValue(count === null ? "" : String(count));
                setMsg(null);
                setEditing(true);
              }}
              className={`${btn} border border-planet-ink/25 bg-sky-1 text-planet-ink hover:border-planet-ink`}
            >
              {count === null ? "적기" : "고치기"}
            </button>
          </div>
        )}
      </div>

      {editing && (
        <form onSubmit={submit} className="mt-3 flex flex-wrap items-end gap-2">
          <label htmlFor={inputId} className="grid gap-1">
            <span className="text-[13px] font-bold">참석 인원 (등록 명단 · 출석부 기준)</span>
            <span className="flex items-center gap-1.5">
              <input
                id={inputId}
                type="number"
                inputMode="numeric"
                min={0}
                step={1}
                value={value}
                onChange={(e) => {
                  setValue(e.target.value);
                  setMsg(null);
                }}
                className={`min-h-10 w-28 rounded-xl border border-ink/15 bg-white px-3 tabular-nums ${T.body} outline-none focus:border-planet-ink`}
              />
              <span className={T.body}>명</span>
            </span>
          </label>
          <button type="submit" disabled={pending} className={primary}>
            {pending ? "저장 중…" : "저장"}
          </button>
          <button type="button" disabled={pending} onClick={() => setEditing(false)} className={outline}>
            취소
          </button>
          {count !== null && (
            <button
              type="button"
              disabled={pending}
              onClick={() => {
                if (window.confirm("참석 인원을 지울까요? 바꾼 기록은 남습니다.")) save(null);
              }}
              className={`${btn} px-3 text-mute hover:text-[#b33d3d]`}
            >
              지우기
            </button>
          )}
        </form>
      )}

      {a && a.history.length > 0 && (
        <details className="mt-2">
          <summary className={`${T.small} flex w-fit list-none items-center gap-1.5 [&::-webkit-details-marker]:hidden cursor-pointer text-mute hover:text-ink`}>바꾼 기록 {a.history.length}건<Saturn size={18} /></summary>
          <ul className={`${T.small} mt-1 grid gap-0.5 text-mute`}>
            {a.history.map((h, i) => (
              <li key={`${h.at}-${i}`}>
                {when(h.at)} · {h.by} · {h.count === null ? "지움" : `${num(h.count)}명`}
              </li>
            ))}
          </ul>
        </details>
      )}
      <Message msg={msg} />
    </div>
  );
}

/** 현장 종이 설문 옮겨 적기. 사이트 설문과 같은 질문, 넣은 장마다 누가 언제 넣었는지 보인다 */
export function PaperSurveys({ row }: { row: EventRow }) {
  const [open, setOpen] = useState(false);
  const [answers, setAnswers] = useState<Record<string, FormAnswer>>({});
  const [formKey, setFormKey] = useState(0);
  const [msg, setMsg] = useState<SiteActionResult | null>(null);
  const [pending, start] = useTransition();
  const headingId = useId();
  const paper = row.paper ?? [];

  const set = (id: string, v: FormAnswer | undefined) => {
    setMsg(null);
    setAnswers((cur) => {
      const next = { ...cur };
      if (v === undefined || v === "" || (Array.isArray(v) && !v.length)) delete next[id];
      else next[id] = v;
      return next;
    });
  };

  function submit(e: FormEvent<HTMLFormElement>) {
    e.preventDefault();
    const missing = row.questions.find((q) => q.required && answers[q.id] === undefined);
    if (missing) {
      setMsg({ error: `'${missing.title}'에 답을 넣어 주세요.` });
      return;
    }
    setMsg(null);
    start(async () => {
      try {
        const r = await addPaperSurvey(row.slug, answers);
        setMsg(r);
        if (r.ok) {
          // 다음 장을 바로 넣을 수 있게 비운다
          setAnswers({});
          setFormKey((k) => k + 1);
        }
      } catch {
        setMsg({ error: "저장하지 못했습니다. 잠시 뒤 다시 해 주세요." });
      }
    });
  }

  function remove(id: string) {
    if (!window.confirm("이 종이 설문 한 장을 지울까요?")) return;
    setMsg(null);
    start(async () => {
      try {
        setMsg(await deletePaperSurvey(row.slug, id));
      } catch {
        setMsg({ error: "지우지 못했습니다. 잠시 뒤 다시 해 주세요." });
      }
    });
  }

  return (
    <section aria-labelledby={headingId} className="mt-4 border-t border-ink/10 pt-3">
      <div className="flex flex-wrap items-center justify-between gap-x-4 gap-y-2">
        <p className="min-w-0">
          <span id={headingId} className={`block ${T.strong}`}>
            현장 종이 설문 {paper.length > 0 && <span className="text-mute">· {num(paper.length)}장</span>}
          </span>
          <span className={`block ${T.caption} text-mute`}>현장에서 종이로 받은 설문을 한 장씩 옮겨 적으면 위 결과에 함께 들어갑니다.</span>
        </p>
        {!open && (
          <button type="button" onClick={() => setOpen(true)} className={`${btn} border border-planet-ink/25 bg-sky-1 text-planet-ink hover:border-planet-ink`}>
            종이 설문 넣기
          </button>
        )}
      </div>

      {open && (
        <form key={formKey} onSubmit={submit} className="mt-3 grid gap-3 rounded-2xl bg-sky-0 p-3 sm:p-4">
          {row.questions.map((q) => (
            <fieldset key={q.id} className="min-w-0">
              <legend className="text-[13px] font-bold">
                {q.title}
                {q.required && <span className="text-[#b33d3d]"> *</span>}
              </legend>
              {q.kind === "scale" ? (
                <div className="mt-1.5 flex flex-wrap gap-1.5">
                  {Array.from({ length: SCALE_MAX }, (_, i) => i + 1).map((n) => (
                    <label key={n} className="flex min-h-10 min-w-10 cursor-pointer items-center justify-center rounded-xl bg-white px-3 font-bold ring-1 ring-ink/15 has-[:checked]:bg-planet-ink has-[:checked]:text-white has-[:focus-visible]:outline-2 has-[:focus-visible]:outline-planet-ink">
                      <input type="radio" name={q.id} value={n} className="sr-only" onChange={() => set(q.id, n)} />
                      {n}
                    </label>
                  ))}
                </div>
              ) : q.kind === "choice" ? (
                <div className="mt-1.5 flex flex-wrap gap-1.5">
                  {q.options.map((o) => (
                    <label key={o} className={`flex min-h-10 cursor-pointer items-center gap-2 rounded-xl bg-white px-3 ${T.small} ring-1 ring-ink/15 has-[:checked]:ring-2 has-[:checked]:ring-planet-ink`}>
                      <input
                        type={q.multi ? "checkbox" : "radio"}
                        name={q.id}
                        value={o}
                        onChange={(e) => {
                          if (!q.multi) return set(q.id, o);
                          const cur = Array.isArray(answers[q.id]) ? (answers[q.id] as string[]) : [];
                          set(q.id, e.target.checked ? [...cur, o] : cur.filter((x) => x !== o));
                        }}
                      />
                      {o}
                    </label>
                  ))}
                </div>
              ) : (
                <textarea
                  name={q.id}
                  rows={2}
                  maxLength={1000}
                  aria-label={q.title}
                  onChange={(e) => set(q.id, e.target.value.trim() ? e.target.value : undefined)}
                  className={`mt-1.5 w-full rounded-xl border border-ink/15 bg-white px-3 py-2 ${T.body} outline-none focus:border-planet-ink`}
                />
              )}
            </fieldset>
          ))}
          <p className={`${T.caption} text-mute`}>종이에 적힌 대로만 넣어 주세요. 넣은 장마다 &lsquo;종이&rsquo; 표시와 넣은 사람 · 시간이 남습니다.</p>
          <div className="flex flex-wrap gap-2">
            <button type="submit" disabled={pending} className={primary}>
              {pending ? "넣는 중…" : "이 장 넣기"}
            </button>
            <button
              type="button"
              disabled={pending}
              onClick={() => {
                setOpen(false);
                setAnswers({});
                setMsg(null);
              }}
              className={outline}
            >
              닫기
            </button>
          </div>
        </form>
      )}

      {paper.length > 0 && (
        <details className="mt-2">
          <summary className={`${T.small} flex w-fit list-none items-center gap-1.5 [&::-webkit-details-marker]:hidden cursor-pointer text-mute hover:text-ink`}>넣은 종이 설문 {num(paper.length)}장 보기<Saturn size={18} /></summary>
          <ul className="mt-1 grid gap-1">
            {paper.map((p, i) => (
              <li key={p.id} className={`flex flex-wrap items-center justify-between gap-2 ${T.small} text-mute`}>
                <span>
                  {paper.length - i}번째 · {p.by} · {when(p.at)}
                </span>
                <button type="button" disabled={pending} onClick={() => remove(p.id)} className={`${btn} min-h-9 px-3 text-mute hover:text-[#b33d3d]`}>
                  지우기<span className="sr-only"> ({paper.length - i}번째 종이 설문)</span>
                </button>
              </li>
            ))}
          </ul>
        </details>
      )}
      <Message msg={msg} />
    </section>
  );
}
