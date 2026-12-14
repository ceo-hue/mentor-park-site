"use client";

import { startTransition, useActionState, useEffect, useState } from "react";
import { useRouter } from "next/navigation";
import { INQUIRY_FIELDS, INQUIRY_MESSAGE_LIMIT } from "@/lib/mentoring/inquiries";
import { requestEventMentoring, type EventRequestState } from "./request-actions";

export type RequestMentor = { slug: string; name: string; title: string; photo: string };

const CYAN = "text-[#3fc8f4]";
const fieldClass = "mt-1.5 w-full rounded-xl border border-white/15 bg-white/[0.06] px-3 py-2.5 text-[15px] text-white placeholder:text-white/35 focus:border-[#3fc8f4] focus:outline-2 focus:outline-[#3fc8f4]/30";

/**
 * 행사 페이지의 멘토 고르기 · 요청. 남은 티켓을 보여 주고, 30초마다 새로 읽어 다른 사람이 누른 것도 반영한다.
 * 요청하는 순간 티켓이 한 장 줄어든다 (서버에서 센다).
 */
export function EventRequest({ slug, total, used, until, untilLabel, closed, mentors, submissionId }: { slug: string; total: number; used: number | null; until: string; untilLabel: string; closed: boolean; mentors: RequestMentor[]; submissionId: string }) {
  const router = useRouter();
  const [state, submit, pending] = useActionState<EventRequestState, FormData>(requestEventMentoring.bind(null, slug), {});
  const [picked, setPicked] = useState("");

  // 다른 신청자가 누른 티켓도 보이도록 30초마다 새로 (화면이 보일 때만)
  useEffect(() => {
    const id = setInterval(() => {
      if (document.visibilityState === "visible") router.refresh();
    }, 30_000);
    return () => clearInterval(id);
  }, [router]);

  const left = Math.max(0, Math.min(state.left ?? (used === null ? total : total - used), total));
  const soldOut = left <= 0;
  const open = !closed && !soldOut;
  const done = state.ok;
  const doneMentor = done ? mentors.find((m) => m.slug === done.mentor) : undefined;

  return (
    <div className="overflow-hidden rounded-3xl bg-white/[0.05] ring-1 ring-white/10">
      {/* 남은 티켓 */}
      <div className="border-b border-white/10 bg-[#3fc8f4]/[0.07] p-5 sm:p-6" aria-live="polite">
        <div className="flex flex-wrap items-end justify-between gap-3">
          <div>
            <p className={`text-sm font-black ${CYAN}`}>남은 티켓</p>
            <p className="mt-1 flex items-baseline gap-2">
              <span className="font-display text-6xl leading-none tracking-tight sm:text-7xl">{used === null ? "–" : left}</span>
              <span className="text-lg font-black text-white/60">/ {total}장</span>
            </p>
          </div>
          <div className="text-right">
            <span className={`inline-flex min-h-9 items-center rounded-full px-4 text-sm font-black ${open ? "bg-[#3fc8f4] text-[#16134d]" : "bg-white/10 text-white/70"}`}>
              {open ? "지금 요청 가능" : closed ? "요청 기간 끝" : "티켓 마감"}
            </span>
            <p className="mt-2 text-[13px] font-semibold text-white/60">요청 마감 {untilLabel}</p>
          </div>
        </div>
        <ul aria-hidden="true" className="mt-4 flex flex-wrap gap-1.5">
          {Array.from({ length: total }, (_, i) => (
            <li key={i} className={`h-6 w-4 rounded-[5px] sm:h-7 sm:w-5 ${i < left ? "bg-[#3fc8f4] shadow-[0_0_12px_rgba(63,200,244,0.45)]" : "bg-white/10"}`} />
          ))}
        </ul>
        <p className="mt-3 text-[13px] leading-relaxed text-white/60">&lsquo;요청하기&rsquo;를 누르는 순간 티켓이 한 장 줄어듭니다. 한 분(이메일)당 한 장입니다.</p>
      </div>

      {done ? (
        <div role="status" className="p-5 sm:p-8">
          <p className={`text-sm font-black ${done.waitlist ? "text-[#ffd36b]" : CYAN}`}>{done.waitlist ? "대기 접수" : done.again ? "이미 요청하셨습니다" : "요청 완료"}</p>
          <p className="mt-2 text-2xl font-black leading-snug sm:text-3xl">
            {done.waitlist ? "티켓이 모두 나가 대기로 접수했습니다." : <>티켓 <span className={CYAN}>{done.ticket}번</span>으로 요청했습니다.</>}
          </p>
          <p className="mt-3 text-[15px] leading-relaxed text-white/75">
            {doneMentor ? `${doneMentor.name} 멘토` : "고른 멘토"}가 요청을 확인한 뒤, 남겨 주신 연락처로 비대면 멘토링 일정을 안내드립니다.
            {done.waitlist && " 자리가 생기면 먼저 연락드립니다."}
          </p>
        </div>
      ) : (
        <form
          className="grid gap-6 p-5 sm:p-6"
          onSubmit={(event) => {
            event.preventDefault();
            if (pending || !open) return;
            const form = new FormData(event.currentTarget);
            startTransition(() => submit(form));
          }}
        >
          <input type="hidden" name="submission_id" value={submissionId} />
          <div aria-hidden="true" className="absolute -left-[9999px] h-0 overflow-hidden">
            <label>웹사이트<input name="website" tabIndex={-1} autoComplete="off" /></label>
          </div>

          <fieldset disabled={!open || pending}>
            <legend className="text-base font-black">
              <span className={CYAN}>1.</span> 멘토 고르기 <span className="text-[13px] font-semibold text-white/55">한 명을 골라 주세요</span>
            </legend>
            <div className="mt-3 grid gap-2.5 sm:grid-cols-2 lg:grid-cols-4">
              {mentors.map((m) => {
                const on = picked === m.slug;
                return (
                  <label key={m.slug} className={`flex cursor-pointer items-center gap-3 rounded-2xl p-2.5 ring-1 transition-colors ${on ? "bg-[#3fc8f4]/15 ring-2 ring-[#3fc8f4]" : "bg-white/[0.04] ring-white/10 hover:ring-white/30"}`}>
                    <input type="radio" name="mentor" value={m.slug} required checked={on} onChange={() => setPicked(m.slug)} className="sr-only" />
                    {/* eslint-disable-next-line @next/next/no-img-element */}
                    <img src={m.photo} alt="" width={600} height={800} className="h-14 w-11 shrink-0 rounded-lg object-cover object-top" />
                    <span className="min-w-0">
                      <span className="flex items-center gap-1.5 text-[15px] font-black">
                        {m.name}
                        {on && <span aria-hidden="true" className={CYAN}>✓</span>}
                      </span>
                      <span className="line-clamp-2 text-xs font-semibold leading-snug text-white/60">{m.title}</span>
                    </span>
                  </label>
                );
              })}
            </div>
          </fieldset>

          <fieldset disabled={!open || pending} className="grid gap-4">
            <legend className="text-base font-black">
              <span className={CYAN}>2.</span> 신청자 정보
            </legend>
            <div className="mt-3 grid gap-4 sm:grid-cols-2">
              {INQUIRY_FIELDS.map(({ name, label, type, autoComplete, maxLength, required }) => (
                <label key={name} className="text-sm font-bold">
                  {label} {!required && <span className="font-normal text-white/50">(선택)</span>}
                  <input className={fieldClass} name={name} type={type} autoComplete={autoComplete} maxLength={maxLength} required={required} />
                </label>
              ))}
            </div>
            <label className="text-sm font-bold">
              멘토링 받고 싶은 내용
              <textarea name="message" required maxLength={INQUIRY_MESSAGE_LIMIT} rows={4} placeholder="현재 상황과 이번 멘토링에서 함께 보고 싶은 것(사업계획서 보완, 재창업 준비 등)을 적어 주세요." className={`${fieldClass} min-h-28 resize-y`} />
            </label>
            <label className="flex items-start gap-2.5 text-[13px] leading-relaxed text-white/70">
              <input name="consent" type="checkbox" required className="mt-0.5 size-4 shrink-0 accent-[#3fc8f4]" />
              입력한 정보를 멘토링 요청 확인과 일정 안내 연락에 사용하는 데 동의합니다.
            </label>
          </fieldset>

          {state.error && <p role="alert" className="text-sm font-bold text-[#ff9b9b]">{state.error}</p>}
          <button
            type="submit"
            disabled={!open || pending}
            className="inline-flex min-h-13 items-center justify-center gap-2 rounded-2xl bg-[#3fc8f4] px-6 text-base font-black text-[#16134d] shadow-[0_10px_30px_-10px_rgba(63,200,244,0.8)] hover:brightness-110 disabled:cursor-not-allowed disabled:bg-white/15 disabled:text-white/50 disabled:shadow-none sm:justify-self-end"
          >
            {pending ? "요청하는 중…" : open ? <>요청하기 <span className="text-sm font-bold opacity-75">(티켓 1장)</span></> : closed ? "요청 기간이 끝났습니다" : "티켓이 모두 나갔습니다"}
          </button>
          <p className="sr-only">요청 마감일 {until}</p>
        </form>
      )}
    </div>
  );
}
