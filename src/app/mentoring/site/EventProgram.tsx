"use client";

import { Saturn } from "@/components/ui/toggles/Marks";
import { useId, useState, useTransition, type FormEvent } from "react";
import { HOLO_BAND, T, Tag } from "@/app/mentoring/ui";
import { inviteProgramReporter, removeProgramReporter, reviewOrgProgram, setProgramMentorings, type SiteActionResult } from "./actions";
import { INVITE_LABEL, REVIEW_LABEL } from "@/lib/site/org-programs";
import { dotDate } from "./format";
import type { EventRow, EventsData } from "./types";

/**
 * 사이트 관리 → 프로그램 카드의 '프로그램 구성' 칸.
 * - 멘토링 연결: 이 프로그램 안에 들어가는 멘토링을 고른다
 * - 보고 초대: 기관 담당자를 초대하면 기관 워크스페이스에서 이 프로그램 현황과 연결된 멘토링 보고서를 본다
 */
export function EventProgram({ row, options, settingsReady }: { row: EventRow; options: EventsData["mentoringOptions"]; settingsReady: boolean }) {
  const headingId = useId();
  return (
    <section aria-labelledby={headingId} className="min-w-0 border-t border-ink/10 p-4 sm:p-5">
      <h4 id={headingId} className={`flex flex-wrap items-baseline gap-x-2 ${HOLO_BAND}`}>
        <Tag>PROGRAM</Tag>
        <span className={T.heading}>프로그램 구성</span>
        <span className={`${T.small} text-mute`}>멘토링을 넣고, 기관 담당자를 보고 형태로 초대합니다</span>
      </h4>
      <div className="mt-3 grid gap-4 lg:grid-cols-2">
        <Mentorings row={row} options={options} disabled={!settingsReady} />
        <Reporters row={row} disabled={!settingsReady} />
      </div>
    </section>
  );
}

function Notice({ r }: { r: SiteActionResult | null }) {
  if (!r) return null;
  return <p role={r.error ? "alert" : "status"} className={`mt-2 ${T.small} font-semibold ${r.error ? "text-[#9a3030]" : "text-[#1d6a45]"}`}>{r.error ?? r.message}</p>;
}

function Mentorings({ row, options, disabled }: { row: EventRow; options: EventsData["mentoringOptions"]; disabled: boolean }) {
  const [picked, setPicked] = useState<string[]>(row.mentorings);
  const [open, setOpen] = useState(false);
  const [result, setResult] = useState<SiteActionResult | null>(null);
  const [pending, start] = useTransition();
  const byId = new Map(options.map((o) => [o.id, o]));
  const linked = row.mentorings.map((id) => byId.get(id)).filter((o): o is NonNullable<typeof o> => Boolean(o));
  const changed = [...picked].sort().join() !== [...row.mentorings].sort().join();
  const save = () => {
    setResult(null);
    start(async () => {
      const r = await setProgramMentorings(row.slug, picked);
      setResult(r);
      if (r.ok) setOpen(false);
    });
  };
  return (
    <div className="min-w-0 rounded-2xl border border-ink/10 p-3 sm:p-4">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <p className={T.strong}>멘토링 <span className="tabular-nums text-mute">{linked.length}개</span></p>
        <button type="button" disabled={disabled || options.length === 0} onClick={() => { setOpen((v) => !v); setPicked(row.mentorings); setResult(null); }} aria-expanded={open}
          className={`inline-flex min-h-9 items-center gap-1.5 rounded-full border border-ink/15 bg-white px-3.5 ${T.small} font-bold hover:border-planet-ink disabled:opacity-50`}>
          {open ? "닫기" : "멘토링 고르기"}
          <Saturn size={18} />
        </button>
      </div>
      {linked.length > 0 ? (
        <ul className="mt-2 flex flex-wrap gap-1.5">
          {linked.map((o) => (
            <li key={o.id} className={`inline-flex min-h-8 max-w-full items-center gap-1.5 rounded-full border border-ink/10 bg-sky-0 px-3 ${T.small}`}>
              <span className="min-w-0 truncate font-semibold">{o.name}</span>
              <span className="shrink-0 text-mute">· {o.mentorName}</span>
            </li>
          ))}
        </ul>
      ) : (
        <p className={`mt-1 ${T.small} text-mute`}>{options.length ? "아직 넣은 멘토링이 없습니다" : "멘토링 관리에서 만든 멘토링이 아직 없습니다"}</p>
      )}
      {open && (
        <div className="mt-3 border-t border-ink/10 pt-3">
          <ul className="grid max-h-64 gap-1 overflow-y-auto pr-1">
            {options.map((o) => {
              const on = picked.includes(o.id);
              return (
                <li key={o.id}>
                  <label className={`flex min-h-10 cursor-pointer items-center gap-2.5 rounded-xl px-2 ${on ? "bg-sky-0" : "hover:bg-sky-0/60"}`}>
                    <input type="checkbox" checked={on} onChange={() => setPicked((s) => (on ? s.filter((x) => x !== o.id) : [...s, o.id]))} className="size-4 shrink-0 accent-planet-ink" />
                    <span className={`min-w-0 flex-1 truncate ${T.small} font-semibold`}>{o.name}</span>
                    <span className={`shrink-0 ${T.caption} text-mute`}>{o.mentorName}{o.active ? "" : " · 끝남"}</span>
                  </label>
                </li>
              );
            })}
          </ul>
          <button type="button" disabled={disabled || pending || !changed} onClick={save}
            className={`mt-3 inline-flex min-h-10 items-center rounded-full bg-planet-ink px-4 ${T.small} font-bold text-white hover:brightness-110 disabled:opacity-50`}>
            {pending ? "저장 중…" : "저장"}
          </button>
        </div>
      )}
      <Notice r={result} />
    </div>
  );
}

function Reporters({ row, disabled }: { row: EventRow; disabled: boolean }) {
  const [open, setOpen] = useState(false);
  const [mail, setMail] = useState(true);
  const [result, setResult] = useState<SiteActionResult | null>(null);
  const [pending, start] = useTransition();
  const submit = (e: FormEvent<HTMLFormElement>) => {
    e.preventDefault();
    const f = new FormData(e.currentTarget);
    const form = e.currentTarget;
    setResult(null);
    start(async () => {
      const r = await inviteProgramReporter(row.slug, { name: f.get("name"), email: f.get("email"), org: f.get("org"), title: f.get("title") }, mail);
      setResult(r);
      if (r.ok) { form.reset(); setOpen(false); }
    });
  };
  const remove = (email: string, name: string) => {
    if (!window.confirm(`${name} 님을 이 프로그램 보고에서 뺄까요? 이 프로그램 현황을 더 보지 못합니다.`)) return;
    setResult(null);
    start(async () => setResult(await removeProgramReporter(row.slug, email)));
  };
  const field = `min-h-10 w-full rounded-xl border border-ink/15 bg-white px-3 ${T.small} focus:border-planet-ink focus:outline-none`;
  return (
    <div className="min-w-0 rounded-2xl border border-ink/10 p-3 sm:p-4">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <p className={T.strong}>기관 보고 <span className="tabular-nums text-mute">{row.reporters.length}명</span></p>
        <button type="button" disabled={disabled} onClick={() => { setOpen((v) => !v); setResult(null); }} aria-expanded={open}
          className={`inline-flex min-h-9 items-center gap-1.5 rounded-full border border-ink/15 bg-white px-3.5 ${T.small} font-bold hover:border-planet-ink disabled:opacity-50`}>
          {open ? "닫기" : "＋ 담당자 초대"}
          <Saturn size={18} />
        </button>
      </div>
      {row.reporters.length > 0 ? (
        <ul className="mt-2 grid gap-1.5">
          {row.reporters.map((p) => (
            <li key={p.email} className="flex min-w-0 flex-wrap items-center gap-x-2 gap-y-1 rounded-xl bg-sky-0 px-3 py-2">
              <span className={`${T.small} font-bold`}>{p.name}</span>
              <span className={`min-w-0 truncate ${T.caption} text-mute`}>{[p.org, p.title].filter(Boolean).join(" · ") || p.email}</span>
              <span className={`${T.caption} text-mute`}>{dotDate(p.at.slice(0, 10))} 초대</span>
              <button type="button" disabled={disabled || pending} onClick={() => remove(p.email, p.name)} className={`ml-auto ${T.caption} font-bold text-[#9a3030] underline-offset-2 hover:underline disabled:opacity-50`}>빼기</button>
            </li>
          ))}
        </ul>
      ) : (
        <p className={`mt-1 ${T.small} text-mute`}>초대한 기관 담당자가 없습니다</p>
      )}
      {open && (
        <form onSubmit={submit} className="mt-3 grid gap-2 border-t border-ink/10 pt-3 sm:grid-cols-2">
          <input name="name" required maxLength={40} placeholder="이름" aria-label="담당자 이름" className={field} />
          <input name="email" type="email" required maxLength={120} placeholder="이메일" aria-label="담당자 이메일" className={field} />
          <input name="org" maxLength={80} placeholder="기관 (선택)" aria-label="기관" className={field} />
          <input name="title" maxLength={40} placeholder="직함 (선택)" aria-label="직함" className={field} />
          <label className={`flex min-h-10 items-center gap-2 ${T.small} sm:col-span-2`}>
            <input type="checkbox" checked={mail} onChange={(e) => setMail(e.target.checked)} className="size-4 accent-planet-ink" />
            초대 메일 보내기 (로그인 링크 포함)
          </label>
          <button type="submit" disabled={disabled || pending}
            className={`inline-flex min-h-10 items-center justify-center rounded-full bg-planet-ink px-4 ${T.small} font-bold text-white hover:brightness-110 disabled:opacity-50 sm:col-span-2 sm:justify-self-start`}>
            {pending ? "초대 중…" : "초대하기"}
          </button>
        </form>
      )}
      <Notice r={result} />
    </div>
  );
}

/** 기관이 연 프로그램: 누가 열었는지 · 검토 (승인하고 게시 / 반려) · 멘토 초대 상태 */
export function OrgReview({ row, settingsReady }: { row: EventRow; settingsReady: boolean }) {
  const headingId = useId();
  const [note, setNote] = useState("");
  const [rejecting, setRejecting] = useState(false);
  const [result, setResult] = useState<SiteActionResult | null>(null);
  const [pending, start] = useTransition();
  const o = row.org;
  if (!o) return null;
  const status = o.review?.status ?? "pending";
  const act = (approve: boolean) => {
    if (approve && !window.confirm(`'${row.name}'을 승인하고 게시할까요? 프로그램 페이지가 열리고 광장에 보입니다.`)) return;
    setResult(null);
    start(async () => {
      const r = await reviewOrgProgram(row.slug, approve, note);
      setResult(r);
      if (r.ok) { setRejecting(false); setNote(""); }
    });
  };
  const tone = status === "approved" ? "bg-[#e5efff] text-[#204b83] border-[#a5c6f2]" : status === "rejected" ? "bg-[#f6f0ff] text-[#59368f] border-[#c9b8ec]" : "bg-[#fff8ea] text-[#865510] border-[#f1d9a8]";
  return (
    <section aria-labelledby={headingId} className={`min-w-0 border-t p-4 sm:p-5 ${status === "pending" ? "border-[#f1d9a8] bg-[#fffbf2]" : "border-ink/10"}`}>
      <h4 id={headingId} className={`flex flex-wrap items-baseline gap-x-2 gap-y-1 ${HOLO_BAND}`}>
        <Tag>AGENCY</Tag>
        <span className={T.heading}>기관이 연 프로그램</span>
        <span className={`${T.small} text-mute`}>{o.org} · {o.name}{o.trusted ? " · 신뢰 기관" : ""}</span>
      </h4>
      <div className="mt-3 flex flex-wrap items-center gap-2">
        <span className={`inline-flex min-h-7 items-center rounded-full border px-3 ${T.small} font-bold ${tone}`}>{REVIEW_LABEL[status]}</span>
        {o.review && <span className={`${T.caption} text-mute`}>{dotDate(o.review.at.slice(0, 10))}{o.review.by ? ` · ${o.review.by}` : ""}</span>}
        {o.review?.editedAt && <span className={`${T.caption} font-semibold text-[#865510]`}>승인 뒤 기관이 고침 · {dotDate(o.review.editedAt.slice(0, 10))}</span>}
      </div>
      {status === "rejected" && o.review?.note && <p className={`mt-2 ${T.small} text-mute`}>반려 사유: {o.review.note}</p>}
      {o.invites.length > 0 && (
        <ul className="mt-3 flex flex-wrap gap-1.5">
          {o.invites.map((x) => (
            <li key={`${x.role}:${x.mentor}`} className={`inline-flex min-h-8 items-center gap-1.5 rounded-full border px-3 ${T.small} ${x.status === "accepted" ? "border-[#a5c6f2] bg-[#e5efff]" : x.status === "declined" ? "border-dashed border-ink/20 text-mute" : "border-ink/10 bg-sky-0"}`}>
              <span className="font-semibold">{x.name}</span>
              <span className="text-mute">{x.role === "speaker" ? "연사" : "멘토"} · {INVITE_LABEL[x.status]}</span>
            </li>
          ))}
        </ul>
      )}
      {status !== "approved" && (
        <div className="mt-3 flex flex-wrap items-start gap-2">
          <button type="button" disabled={!settingsReady || pending} onClick={() => act(true)} className={`inline-flex min-h-10 items-center rounded-full bg-planet-ink px-4 ${T.small} font-bold text-white hover:brightness-110 disabled:opacity-50`}>
            {pending ? "처리 중…" : "승인하고 게시"}
          </button>
          {status === "pending" && !rejecting && (
            <button type="button" disabled={!settingsReady || pending} onClick={() => setRejecting(true)} className={`inline-flex min-h-10 items-center rounded-full border border-ink/15 bg-white px-4 ${T.small} font-bold text-mute hover:text-ink disabled:opacity-50`}>반려</button>
          )}
        </div>
      )}
      {rejecting && (
        <div className="mt-3 grid gap-2">
          <textarea value={note} onChange={(e) => setNote(e.target.value)} maxLength={300} rows={2} placeholder="기관 담당자에게 보낼 보완 의견" aria-label="반려 사유"
            className={`w-full rounded-xl border border-ink/15 bg-white px-3 py-2 ${T.small} focus:border-planet-ink focus:outline-none`} />
          <div className="flex gap-2">
            <button type="button" disabled={pending || !note.trim()} onClick={() => act(false)} className={`inline-flex min-h-10 items-center rounded-full bg-[#59368f] px-4 ${T.small} font-bold text-white disabled:opacity-50`}>반려 보내기</button>
            <button type="button" onClick={() => setRejecting(false)} className={`inline-flex min-h-10 items-center rounded-full border border-ink/15 bg-white px-4 ${T.small} font-bold text-mute`}>취소</button>
          </div>
        </div>
      )}
      <Notice r={result} />
    </section>
  );
}
