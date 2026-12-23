"use client";

import { useActionState, useState, useTransition } from "react";
import { useOnChange } from "../useOnChange";
import { dateLabel } from "@/lib/mentoring/config";
import type { Contact } from "@/lib/mentoring/contacts";
import { doneFollowUp, saveFollowUp } from "./contact-actions";

/** 저장할 때 함께 보내는 고객 식별값 (처음 저장이면 자동으로 모인 이름·연락처도 함께 담는다) */
export function ContactHidden({ mentor, c }: { mentor: string; c: Contact }) {
  return (
    <>
      <input type="hidden" name="mentor" value={mentor} />
      <input type="hidden" name="kind" value={c.kind} />
      <input type="hidden" name="email" value={c.email} />
      <input type="hidden" name="org" value={c.org} />
      <input type="hidden" name="person" value={c.person} />
      <input type="hidden" name="title" value={c.title} />
      <input type="hidden" name="phone" value={c.phone} />
      <input type="hidden" name="item" value={c.item} />
    </>
  );
}

/** YYYY-MM-DD에 날짜를 더한다 */
export function addDays(day: string, n: number) {
  const [y, m, d] = day.split("-").map(Number);
  return new Date(Date.UTC(y, m - 1, d + n)).toISOString().slice(0, 10);
}
const daysBetween = (a: string, b: string) => Math.round((Date.parse(`${b}T00:00:00Z`) - Date.parse(`${a}T00:00:00Z`)) / 86_400_000);

/** 다음 연락까지 남은 날: 지남 · 오늘 · n일 뒤 */
export function followTone(at: string, today: string) {
  const n = daysBetween(today, at);
  if (n < 0) return { label: `${-n}일 지남`, tone: "bg-[#fdecec] text-[#9a3030]" };
  if (n === 0) return { label: "오늘", tone: "bg-[#fdf0e6] text-[#9a4b14]" };
  return { label: n <= 30 ? `${n}일 뒤` : dateLabel(at), tone: "bg-sky-1 text-planet-ink" };
}

const QUICK = [
  { label: "3일 뒤", days: 3 },
  { label: "1주 뒤", days: 7 },
  { label: "2주 뒤", days: 14 },
  { label: "1달 뒤", days: 30 },
];

/** 다음 연락: 날짜와 할 일을 잡아 두면 그날 일정 탭 '처리할 일'에 뜬다. 연락하면 '연락 완료'로 기록에 남긴다 */
export function FollowUpBox({ mentor, c, today }: { mentor: string; c: Contact; today: string }) {
  const [editing, setEditing] = useState(!c.nextAt);
  const [closing, setClosing] = useState(false);
  const [day, setDay] = useState(c.nextAt ?? "");
  const [saveState, saveAction, saving] = useActionState(saveFollowUp, {});
  const [doneState, doneAction, finishing] = useActionState(doneFollowUp, {});
  const [, start] = useTransition();
  useOnChange(saveState, (r) => { if (r.ok) setEditing(false); });
  useOnChange(doneState, (r) => {
    if (!r.ok) return;
    setClosing(false);
    setDay("");
    setEditing(true);
  });
  const submit = (action: (d: FormData) => void) => (e: React.FormEvent<HTMLFormElement>) => {
    e.preventDefault();
    const data = new FormData(e.currentTarget);
    // '다음 연락 지우기'는 날짜와 할 일을 비워서 저장한다
    if ((e.nativeEvent as SubmitEvent).submitter?.dataset.clear) {
      data.set("next_at", "");
      data.set("next_text", "");
    }
    start(() => action(data));
  };
  const error = saveState.error ?? doneState.error;

  if (c.nextAt && !editing) {
    const t = followTone(c.nextAt, today);
    return (
      <div className="rounded-xl border border-[#f1d9c4] bg-[#fffaf5] p-2.5">
        <p className="flex flex-wrap items-center gap-1.5 text-xs font-black text-[#9a4b14]">
          다음 연락 <span className={`rounded-full px-1.5 py-0.5 text-[10px] font-bold ${t.tone}`}>{t.label}</span>
        </p>
        <p className="mt-1 text-sm">
          <b className="tabular-nums">{dateLabel(c.nextAt)}</b>
          {c.nextText && <span> · {c.nextText}</span>}
        </p>
        {closing ? (
          <form onSubmit={submit(doneAction)} className="mt-2 flex flex-wrap gap-1.5">
            <ContactHidden mentor={mentor} c={c} />
            <input name="memo" maxLength={500} autoFocus placeholder="결과 메모 (선택) · 예: 1월 공고 예정, 견적 재요청" aria-label="연락 결과 메모" className="min-h-9 min-w-0 flex-1 rounded-lg border border-ink/15 bg-white px-3 text-sm outline-none focus:border-planet-ink" />
            <button type="submit" disabled={finishing} className="min-h-9 rounded-lg bg-planet-ink px-3 text-xs font-bold text-white hover:brightness-110 disabled:opacity-60">{finishing ? "저장 중…" : "기록하고 완료"}</button>
            <button type="button" onClick={() => setClosing(false)} className="min-h-9 px-2 text-xs font-bold text-mute hover:text-ink">취소</button>
          </form>
        ) : (
          <div className="mt-2 flex flex-wrap gap-1.5">
            <button type="button" onClick={() => setClosing(true)} className="min-h-8 rounded-full bg-planet-ink px-3 text-xs font-bold text-white hover:brightness-110">✓ 연락 완료</button>
            <button type="button" onClick={() => setEditing(true)} className="min-h-8 rounded-full border border-ink/15 bg-white px-3 text-xs font-bold hover:border-planet-ink">날짜·할 일 바꾸기</button>
          </div>
        )}
        {error && <p role="alert" className="mt-1.5 text-xs font-semibold text-[#9a3030]">{error}</p>}
      </div>
    );
  }

  return (
    <form onSubmit={submit(saveAction)} className="grid gap-1.5 rounded-xl border border-dashed border-ink/20 bg-sky-0 p-2.5">
      <ContactHidden mentor={mentor} c={c} />
      <p className="text-xs font-black text-mute">다음 연락 잡기 <span className="font-semibold">· 그날 일정 탭 &lsquo;처리할 일&rsquo;에 뜹니다</span></p>
      <div className="flex flex-wrap gap-1">
        {QUICK.map((q) => (
          <button key={q.days} type="button" data-fx="moon" onClick={() => setDay(addDays(today, q.days))} aria-pressed={day === addDays(today, q.days)} className={`min-h-8 rounded-full px-2.5 text-[11px] font-bold ${day === addDays(today, q.days) ? "bg-planet-ink text-white" : "border border-ink/15 bg-white text-mute hover:text-ink"}`}>
            {q.label}
          </button>
        ))}
      </div>
      <div className="flex flex-wrap gap-1.5">
        <input name="next_at" type="date" value={day} min={today} onChange={(e) => setDay(e.target.value)} aria-label="다음 연락 날짜" className="min-h-9 rounded-lg border border-ink/15 bg-white px-2 text-sm" />
        <input name="next_text" defaultValue={c.nextText} maxLength={200} placeholder="할 일 · 예: 내년 사업 계획 문의, 견적서 보내기" aria-label="다음 연락 할 일" className="min-h-10 min-w-0 flex-1 basis-full rounded-lg sm:min-h-9 sm:basis-0 border border-ink/15 bg-white px-3 text-sm outline-none focus:border-planet-ink" />
      </div>
      <div className="flex flex-wrap items-center gap-1.5">
        <button type="submit" disabled={saving || !day} className="min-h-9 rounded-lg bg-planet-ink px-3 text-xs font-bold text-white hover:brightness-110 disabled:opacity-50">{saving ? "저장 중…" : "다음 연락 저장"}</button>
        {c.nextAt && (
          <>
            <button type="button" onClick={() => { setDay(c.nextAt ?? ""); setEditing(false); }} className="min-h-9 px-2 text-xs font-bold text-mute hover:text-ink">취소</button>
            <button type="submit" data-clear="1" className="ml-auto min-h-9 px-2 text-xs font-bold text-mute hover:text-[#b33d3d]">다음 연락 지우기</button>
          </>
        )}
      </div>
      {error && <p role="alert" className="text-xs font-semibold text-[#9a3030]">{error}</p>}
    </form>
  );
}
