"use client";

import { useActionState, useState, useTransition } from "react";
import { MAX_PROPOSAL_OPTIONS, SLOT_HOURS, slotLabel } from "@/lib/mentoring/config";
import { requestProposal } from "./schedule-actions";
import type { FormState } from "@/lib/mentoring/form";

const INPUT = "mt-1 w-full rounded-xl border border-ink/15 bg-white px-3 py-2.5 text-base outline-none focus:border-[#7454f0] focus:ring-2 focus:ring-[#7454f0]/20";

/** 멘티 역제안: 열린 시간이 맞지 않으면 원하는 시간을 최대 3개 제안한다 */
export function ProposalForm({ mentor, mentorName, today, startOpen, project = "" }: { mentor: string; mentorName: string; today: string; startOpen: boolean; project?: string }) {
  const [open, setOpen] = useState(startOpen);
  const [state, action, pending] = useActionState<FormState, FormData>(requestProposal, {});
  const [, startTransition] = useTransition();

  return (
    <section className="overflow-hidden rounded-3xl border border-[#7454f0]/25 bg-white">
      <button
        type="button"
        aria-expanded={open}
        onClick={() => setOpen((v) => !v)}
        className="flex w-full items-center justify-between gap-3 bg-gradient-to-r from-[#f0e8ff] to-white px-4 py-4 text-left sm:px-6"
      >
        <span>
          <span className="block font-mono text-[11px] font-semibold tracking-[0.16em] text-[#4f30b8]">COUNTER OFFER · 역제안</span>
          <span className="mt-0.5 block text-lg font-black tracking-tight">원하는 시간이 없나요? 다른 시간을 제안하세요</span>
          <span className="mt-0.5 block text-xs text-mute">최대 {MAX_PROPOSAL_OPTIONS}개 후보를 보내면 {mentorName} 멘토가 하나를 골라 확정합니다.</span>
        </span>
        <span aria-hidden="true" className={`grid size-9 shrink-0 place-items-center rounded-full bg-[#7454f0] text-lg text-white transition-transform ${open ? "rotate-45" : ""}`}>+</span>
      </button>

      {open && (
        <form
          className="space-y-4 border-t border-[#7454f0]/15 p-4 sm:p-6"
          onSubmit={(e) => {
            // 실패해도 입력이 지워지지 않도록 폼 초기화 없이 보낸다
            e.preventDefault();
            const data = new FormData(e.currentTarget);
            startTransition(() => action(data));
          }}
        >
          <input type="hidden" name="mentor" value={mentor} />
          <input type="hidden" name="project" value={project} />
          <input type="text" name="website" tabIndex={-1} autoComplete="off" className="hidden" aria-hidden="true" />

          <fieldset>
            <legend className="text-sm font-semibold">희망 시간 <span className="text-xs font-normal text-mute">(1안은 필수, 2·3안은 선택)</span></legend>
            <div className="mt-2 grid gap-2">
              {Array.from({ length: MAX_PROPOSAL_OPTIONS }, (_, i) => (
                <div key={i} className="grid grid-cols-[2.5rem_1fr_1fr] items-center gap-2 rounded-xl bg-sky-0 p-2">
                  <span className="text-center font-mono text-xs font-semibold text-[#4f30b8]">{i + 1}안</span>
                  <input type="date" name={`date_${i}`} min={today} required={i === 0} aria-label={`${i + 1}안 날짜`} className={INPUT.replace("mt-1 ", "")} />
                  <select name={`hour_${i}`} required={i === 0} defaultValue="" aria-label={`${i + 1}안 시간`} className={INPUT.replace("mt-1 ", "")}>
                    <option value="">시간 선택</option>
                    {SLOT_HOURS.map((h) => (
                      <option key={h} value={h}>
                        {slotLabel(h)}
                      </option>
                    ))}
                  </select>
                </div>
              ))}
            </div>
          </fieldset>

          <fieldset>
            <legend className="text-sm font-semibold">멘토링 방식</legend>
            <div className="mt-2 flex flex-wrap gap-2">
              {[
                ["in_person", "대면", "border-[#a5c6f2] bg-[#e5efff] text-[#204b83]"],
                ["remote", "비대면", "border-[#c9b8ec] bg-[#f0e8ff] text-[#59368f]"],
                ["", "협의", "border-ink/10 bg-sky-0 text-mute"],
              ].map(([v, label, tone]) => (
                <label key={label} className={`inline-flex min-h-10 cursor-pointer items-center gap-2 rounded-xl border px-3 text-sm font-bold ${tone}`}>
                  <input type="radio" name="meeting_mode" value={v} defaultChecked={v === ""} className="size-4 accent-current" />
                  {label}
                </label>
              ))}
            </div>
          </fieldset>

          <div className="grid gap-3 sm:grid-cols-2">
            {[
              ["name", "이름", "name", "text"],
              ["org", "소속 (회사·팀)", "organization", "text"],
              ["email", "이메일", "email", "email"],
              ["phone", "연락처", "tel", "tel"],
            ].map(([name, label, auto, type]) => (
              <label key={name} className="block">
                <span className="text-sm font-semibold">
                  {label}
                  <span className="text-[#7454f0]"> *</span>
                </span>
                <input name={name} type={type} required autoComplete={auto} maxLength={120} placeholder={name === "phone" ? "010-0000-0000" : undefined} className={INPUT} />
              </label>
            ))}
          </div>
          <label className="block">
            <span className="text-sm font-semibold">
              제안 내용 <span className="text-xs font-normal text-mute">(선택)</span>
            </span>
            <textarea name="message" rows={3} maxLength={2000} placeholder="이 시간이 필요한 이유나 멘토링에서 다루고 싶은 내용을 적어 주세요." className={INPUT} />
          </label>
          <label className="flex items-start gap-2.5 text-xs leading-relaxed text-mute">
            <input type="checkbox" name="consent" required className="mt-0.5 h-4 w-4 shrink-0 accent-[#7454f0]" />
            <span>멘토링 일정 조율과 진행 안내를 위해 이름, 소속, 이메일, 연락처, 제안 내용을 수집·이용하는 데 동의합니다. 멘토링 종료 후 1년이 지나면 파기합니다.</span>
          </label>
          {state.error && (
            <p role="alert" className="rounded-xl bg-[#fdecec] px-3 py-2 text-sm font-semibold text-[#b33d3d]">
              {state.error}
            </p>
          )}
          <button type="submit" disabled={pending} className="w-full rounded-xl bg-[#7454f0] px-4 py-3 text-sm font-bold text-white transition-colors hover:bg-[#5b3fd0] disabled:opacity-60">
            {pending ? "보내는 중…" : "시간 제안 보내기"}
          </button>
        </form>
      )}
    </section>
  );
}
