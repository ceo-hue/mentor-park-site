"use client";

import { Orb } from "@/components/ui/Orb";
import fx from "@/components/ui/toggles/toggles.module.css";
import Link from "next/link";
import { useId, useState, useSyncExternalStore, useTransition, type FormEvent } from "react";
import { FORM_LIMITS, SCALE_MAX, type FormAnswer, type FormQuestion } from "@/lib/site/survey-form";
import { submitSurvey } from "./actions";

const doneKey = (slug: string) => `op-survey:${slug}`;
const noSubscribe = () => () => {};
/** 이 브라우저에서 전에 응답했는지 (저장소를 못 쓰는 브라우저는 false) */
const answeredBefore = (slug: string) => {
  try {
    return localStorage.getItem(doneKey(slug)) === "1";
  } catch {
    return false;
  }
};
const card = "rounded-2xl bg-[#1d1a5c]/70 p-4 ring-1 ring-[#3fc8f4]/30 sm:p-5";
/** 고른 칸: 하늘색 테두리 + 진한 글자 */
const option =
  "flex min-h-12 cursor-pointer items-center gap-3 rounded-xl bg-white/[0.06] px-4 py-2.5 text-[15px] font-bold ring-1 ring-white/15 hover:ring-[#3fc8f4]/60 has-[:checked]:bg-[#3fc8f4]/15 has-[:checked]:ring-2 has-[:checked]:ring-[#3fc8f4] has-[:focus-visible]:outline-2 has-[:focus-visible]:outline-offset-2 has-[:focus-visible]:outline-[#3fc8f4]";

export function SurveyForm({ slug, eventName, questions }: { slug: string; eventName: string; questions: FormQuestion[] }) {
  const [answers, setAnswers] = useState<Record<string, FormAnswer>>({});
  const [trap, setTrap] = useState("");
  const [error, setError] = useState("");
  const [sent, setSent] = useState(false);
  const before = useSyncExternalStore(noSubscribe, () => answeredBefore(slug), () => false);
  const [pending, start] = useTransition();
  const trapId = useId();

  const set = (id: string, v: FormAnswer | undefined) => {
    setError("");
    setAnswers((a) => {
      const next = { ...a };
      if (v === undefined || (Array.isArray(v) && !v.length) || v === "") delete next[id];
      else next[id] = v;
      return next;
    });
  };

  function send(e: FormEvent<HTMLFormElement>) {
    e.preventDefault();
    const missing = questions.find((q) => q.required && answers[q.id] === undefined);
    if (missing) {
      setError(`'${missing.title}'에 답해 주세요.`);
      document.getElementById(`q-${missing.id}`)?.scrollIntoView({ behavior: "smooth", block: "center" });
      return;
    }
    setError("");
    start(async () => {
      try {
        const r = await submitSurvey(slug, answers, trap);
        if ("error" in r) setError(r.error);
        else {
          setSent(true);
          try {
            localStorage.setItem(doneKey(slug), "1");
          } catch {
            /* 저장소를 못 쓰는 브라우저 */
          }
          window.scrollTo({ top: 0, behavior: "smooth" });
        }
      } catch {
        setError("보내지 못했습니다. 인터넷 연결을 확인하고 다시 눌러 주세요.");
      }
    });
  }

  if (sent) {
    return (
      <section aria-live="polite" className={`${card} mt-6 text-center`}>
        <p aria-hidden="true" className="text-4xl">🙌</p>
        <h2 className="mt-2 text-xl font-black">응답해 주셔서 감사합니다</h2>
        <p className="mt-2 text-[15px] text-white/75">{eventName}을 더 좋게 만드는 데 쓰겠습니다.</p>
        <div className="mt-5 flex flex-wrap justify-center gap-2">
          <Link href={`/events/${encodeURIComponent(slug)}`} className="inline-flex min-h-11 items-center rounded-full px-5 text-sm font-black ring-1 ring-white/25 hover:bg-white/10">
            행사 안내로
          </Link>
          <Link href="/onair#crew" className="inline-flex min-h-11 items-center rounded-full bg-[#3fc8f4] px-5 text-sm font-black text-[#16134d] hover:brightness-110">
            멘토 둘러보기<Orb small />
          </Link>
        </div>
        <button type="button" onClick={() => setSent(false)} className="mt-4 min-h-10 text-sm font-bold text-white/60 underline-offset-2 hover:text-white hover:underline">
          답 고치기
        </button>
      </section>
    );
  }

  return (
    <form onSubmit={send} noValidate className="mt-6 grid gap-4">
      {before && <p className="rounded-xl bg-[#3fc8f4]/10 px-4 py-3 text-sm font-bold text-[#9fe3fa] ring-1 ring-[#3fc8f4]/40">이미 응답하셨어요. 다시 보내면 이전 답이 새 답으로 바뀝니다.</p>}

      {questions.map((q, i) => (
        <fieldset key={q.id} id={`q-${q.id}`} className={`${card} min-w-0 scroll-mt-6`}>
          <legend className="float-left w-full text-[17px] font-black leading-snug">
            <span className="text-[#3fc8f4]">{i + 1}. </span>
            {q.title}
            {q.required ? <span className="ml-1.5 align-middle text-xs font-bold text-[#ffb4b4]">필수</span> : q.kind === "choice" && q.multi ? <span className="ml-1.5 align-middle text-xs font-bold text-white/55">여러 개 고를 수 있어요</span> : null}
          </legend>
          <div className="clear-both pt-3">
            {q.kind === "scale" && (
              <>
                <div className="grid grid-cols-5 gap-2">
                  {Array.from({ length: SCALE_MAX }, (_, k) => k + 1).map((n) => (
                    <label key={n} data-fx="wave" className={`${option} justify-center px-0 text-lg`}>
                      <input type="radio" name={q.id} value={n} checked={answers[q.id] === n} onChange={() => set(q.id, n)} className="sr-only" />
                      {n}
                      <span className="sr-only">점{n === 1 ? ` (${q.low})` : n === SCALE_MAX ? ` (${q.high})` : ""}</span>
                    </label>
                  ))}
                </div>
                <div aria-hidden="true" className="mt-1.5 flex justify-between text-xs font-bold text-white/55">
                  <span>1 {q.low}</span>
                  <span>{q.high} {SCALE_MAX}</span>
                </div>
              </>
            )}
            {q.kind === "choice" && (
              <div className="grid gap-2">
                {q.options.map((o) => {
                  const cur = answers[q.id];
                  const on = q.multi ? Array.isArray(cur) && cur.includes(o) : cur === o;
                  return (
                    <label key={o} data-fx="wave" className={option}>
                      <input
                        type={q.multi ? "checkbox" : "radio"}
                        name={q.id}
                        value={o}
                        checked={on}
                        onChange={(ev) => {
                          if (!q.multi) return set(q.id, o);
                          const list = Array.isArray(cur) ? cur : [];
                          set(q.id, ev.target.checked ? [...list, o] : list.filter((x) => x !== o));
                        }}
                        className={`size-5 text-[#3fc8f4] [--check:#1787b4] [--well:#ffffff14] ${q.multi ? fx.check : fx.landing}`}
                      />
                      <span className="min-w-0 wrap-anywhere">{o}</span>
                    </label>
                  );
                })}
              </div>
            )}
            {q.kind === "text" && (
              <textarea
                aria-label={q.title}
                rows={4}
                maxLength={FORM_LIMITS.text}
                placeholder={q.hint}
                value={typeof answers[q.id] === "string" ? (answers[q.id] as string) : ""}
                onChange={(ev) => set(q.id, ev.target.value)}
                className="w-full rounded-xl bg-white/[0.06] px-4 py-3 text-[15px] text-white ring-1 ring-white/15 outline-none placeholder:text-white/40 focus:ring-2 focus:ring-[#3fc8f4]"
              />
            )}
          </div>
        </fieldset>
      ))}

      {/* 사람에게는 보이지 않는 칸 (자동 프로그램 거르기) */}
      <div aria-hidden="true" className="absolute -left-[9999px] h-px w-px overflow-hidden">
        <label htmlFor={trapId}>비워 두세요</label>
        <input id={trapId} tabIndex={-1} autoComplete="off" value={trap} onChange={(e) => setTrap(e.target.value)} />
      </div>

      {error && (
        <p role="alert" className="rounded-xl bg-[#ff6b6b]/15 px-4 py-3 text-[15px] font-bold text-[#ffd0d0] ring-1 ring-[#ff6b6b]/40">
          {error}
        </p>
      )}
      <button type="submit" disabled={pending} className="min-h-13 rounded-full bg-[#3fc8f4] px-6 text-base font-black text-[#16134d] shadow-[0_0_24px_rgba(63,200,244,0.45)] hover:brightness-110 disabled:opacity-60">
        {pending ? "보내는 중…" : "응답 보내기"}
      </button>
      <p className="text-center text-xs text-white/50">답은 행사를 만든 운영진만 봅니다.</p>
    </form>
  );
}
