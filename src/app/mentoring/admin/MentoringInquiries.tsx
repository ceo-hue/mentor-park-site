"use client";

import { Satellite } from "@/components/ui/toggles/Satellite";
import { useActionState, useState, useTransition } from "react";
import { INQUIRY_KIND_LABEL, INQUIRY_NOTE_LIMIT, INQUIRY_STATUS_LABEL, type InquiryKind, type InquiryStatus, type MentoringInquiry } from "@/lib/mentoring/inquiries";
import { saveInquiryNote, setInquiryStatus } from "../inquiry-actions";
import { PendingButton } from "./PendingButton";

const receivedAt = new Intl.DateTimeFormat("ko-KR", { dateStyle: "medium", timeStyle: "short", timeZone: "Asia/Seoul" });
const KIND_TONE: Record<InquiryKind, string> = { project: "bg-[#efe9ff] text-[#4f30b8]", mentoring: "bg-sky-1 text-planet-ink" };
const STATUS_TONE: Record<InquiryStatus, string> = { requested: "bg-[#fff5e4] text-[#865510]", reviewed: "bg-sky-1 text-planet-ink", done: "bg-[#e7f6ee] text-[#1d6a45]" };
const btn = "inline-flex min-h-9 items-center rounded-full px-3.5 text-xs font-bold";

/** 멘토 관리 · 문의함: 멘토링 요청과 프로젝트 문의를 한곳에서 확인하고, 상태와 메모를 관리한다 */
export function MentoringInquiries({ inquiries }: { inquiries: MentoringInquiry[] | null }) {
  const [kind, setKind] = useState<"all" | InquiryKind>("all");
  const [status, setStatus] = useState<"open" | InquiryStatus>("open");
  if (inquiries === null) {
    return <p className="rounded-2xl bg-white px-4 py-6 text-sm text-mute">문의를 불러오지 못했습니다. 데이터베이스에 문의 표가 있는지 확인해 주세요.</p>;
  }
  const byKind = inquiries.filter((q) => kind === "all" || q.kind === kind);
  const shown = byKind.filter((q) => (status === "open" ? q.status !== "done" : q.status === status));
  const count = (k: "all" | InquiryKind) => inquiries.filter((q) => (k === "all" || q.kind === k) && q.status === "requested").length;
  const chip = (on: boolean) => `${btn} ${on ? "bg-planet-ink text-white" : "border border-ink/15 bg-white text-mute hover:text-ink"}`;

  return (
    <section aria-labelledby="inquiries-heading" className="grid gap-3">
      <div className="flex flex-wrap items-end justify-between gap-3">
        <div>
          <h2 id="inquiries-heading" className="text-lg font-black">문의함</h2>
          <p className="mt-1 text-sm text-mute">사이트의 프로젝트 문의와 멘토 카드의 멘토링 요청이 모입니다. 새 문의가 오면 메일로도 알려 드립니다.</p>
        </div>
      </div>
      <div data-fx="none" className="flex flex-wrap items-center gap-1.5">
        <div className="relative flex flex-wrap items-center gap-1.5">
        {(["all", "project", "mentoring"] as const).map((k) => (
          <button key={k} type="button" onClick={() => setKind(k)} aria-pressed={kind === k} className={chip(kind === k)}>
            {k === "all" ? "전체" : INQUIRY_KIND_LABEL[k]}
            {count(k) > 0 && <span className={`ml-1.5 rounded-full px-1.5 text-[10px] ${kind === k ? "bg-white/25" : "bg-[#fff5e4] text-[#865510]"}`}>새 {count(k)}</span>}
          </button>
        ))}
        <Satellite at={kind} track tone="#f5a524" />
        </div>
        <span className="mx-1 h-5 w-px bg-ink/10" aria-hidden="true" />
        <div className="relative flex flex-wrap items-center gap-1.5">
        {(["open", "requested", "reviewed", "done"] as const).map((s) => (
          <button key={s} type="button" onClick={() => setStatus(s)} aria-pressed={status === s} className={chip(status === s)}>
            {s === "open" ? "진행 중" : INQUIRY_STATUS_LABEL[s]} <span className="ml-1 tabular-nums opacity-70">{byKind.filter((q) => (s === "open" ? q.status !== "done" : q.status === s)).length}</span>
          </button>
        ))}
        <Satellite at={status} track tone="#f5a524" />
        </div>
      </div>
      {shown.length === 0 ? (
        <p className="rounded-2xl bg-white px-4 py-6 text-center text-sm text-mute">{status === "done" ? "완료한 문의가 없습니다." : "처리할 문의가 없습니다."}</p>
      ) : (
        <ul className="grid gap-3 lg:grid-cols-2">
          {shown.map((q) => <InquiryCard key={q.id} inquiry={q} />)}
        </ul>
      )}
    </section>
  );
}

function InquiryCard({ inquiry }: { inquiry: MentoringInquiry }) {
  const { id, mentor, kind, name, organization, created_at, email, phone, message, status, details } = inquiry;
  const [noteState, noteAction, saving] = useActionState(saveInquiryNote, {});
  const [, start] = useTransition();
  const [note, setNote] = useState(inquiry.note ?? "");
  const statusButton = (next: InquiryStatus, label: string, primary = false) => (
    <PendingButton action={setInquiryStatus} fields={{ mentor, id, status: next }} pendingText="처리 중…" className={`${btn} ${primary ? "bg-planet-ink text-white hover:brightness-110" : "border border-ink/15 bg-white hover:border-planet-ink"} disabled:opacity-60`}>{label}</PendingButton>
  );

  return (
    <li className={`min-w-0 rounded-2xl border bg-white p-4 ${status === "requested" ? "border-[#f0dfc1]" : "border-ink/10"}`}>
      <div className="flex flex-wrap items-center gap-1.5">
        <span className={`rounded-full px-2.5 py-0.5 text-[11px] font-black ${KIND_TONE[kind]}`}>{INQUIRY_KIND_LABEL[kind]}</span>
        <span className={`rounded-full px-2.5 py-0.5 text-[11px] font-black ${STATUS_TONE[status]}`}>{INQUIRY_STATUS_LABEL[status]}</span>
        <time dateTime={created_at} className="ml-auto text-xs text-mute">{receivedAt.format(new Date(created_at))}</time>
      </div>
      <h3 className="mt-2 text-base font-black wrap-anywhere">
        {name} {organization && <span className="text-sm font-semibold text-mute">· {organization}</span>}
      </h3>
      <p className="mt-1 flex flex-wrap gap-x-3 text-sm">
        <a href={`tel:${phone.replace(/[^+\d]/g, "")}`} className="font-bold text-planet-ink">{phone}</a>
        <a href={`mailto:${email}`} className="min-w-0 font-bold text-planet-ink wrap-anywhere">{email}</a>
      </p>
      {details?.event && (
        <p className="mt-2 inline-flex min-h-7 items-center gap-1.5 rounded-full bg-sky-1 px-3 text-xs font-bold text-planet-ink">
          <span aria-hidden="true">🎟️</span> {details.eventName ?? details.event} 멘토 요청
          {details.ticket && <b>신청 #{details.ticket}</b>}
          <span className="rounded-full bg-white px-2 py-0.5 text-[11px] text-planet-ink">{details.waitlist ? "티켓 대기" : "티켓 배정"}</span>
          {details.moved && <span className="rounded-full bg-white px-2 py-0.5 text-[11px] text-planet-ink">멘토 변경 완료</span>}
        </p>
      )}
      {(details?.stage || details?.topics?.length || details?.link) && (
        <dl className="mt-3 grid gap-1.5 rounded-xl bg-sky-0 p-3 text-sm">
          {details.mode && <div className="flex flex-wrap gap-x-2"><dt className="font-bold text-mute">협업 방식</dt><dd>{details.mode}</dd></div>}
          {details.stage && <div className="flex flex-wrap gap-x-2"><dt className="font-bold text-mute">현재 단계</dt><dd className="font-semibold">{details.stage}</dd></div>}
          {details.topics?.length ? (
            <div className="flex flex-wrap items-center gap-1.5"><dt className="font-bold text-mute">관심 분야</dt>{details.topics.map((t) => <dd key={t} className="rounded-full bg-white px-2 py-0.5 text-xs font-bold">{t}</dd>)}</div>
          ) : null}
          {details.link && <div className="flex flex-wrap gap-x-2"><dt className="font-bold text-mute">참고 링크</dt><dd className="min-w-0 wrap-anywhere"><a href={details.link} target="_blank" rel="noopener noreferrer nofollow" className="font-semibold text-planet-ink underline">{details.link}</a></dd></div>}
        </dl>
      )}
      <p className="mt-3 whitespace-pre-wrap border-t border-ink/10 pt-3 text-sm leading-relaxed wrap-anywhere">{message}</p>

      <form
        className="mt-3 grid gap-1.5"
        onSubmit={(e) => {
          e.preventDefault();
          const data = new FormData(e.currentTarget);
          start(() => noteAction(data));
        }}
      >
        <input type="hidden" name="mentor" value={mentor} />
        <input type="hidden" name="id" value={id} />
        <label className="text-xs font-bold text-mute" htmlFor={`note-${id}`}>멘토 메모 (나만 보기)</label>
        <textarea id={`note-${id}`} name="note" value={note} onChange={(e) => setNote(e.target.value)} maxLength={INQUIRY_NOTE_LIMIT} rows={2} placeholder="통화 내용, 다음 할 일 등을 적어 두세요." className="w-full rounded-xl border border-ink/15 bg-white px-3 py-2 text-sm outline-none focus:border-planet-ink" />
        <div className="flex flex-wrap items-center gap-2">
          <button type="submit" disabled={saving || note === (inquiry.note ?? "")} className={`${btn} border border-ink/15 bg-white hover:border-planet-ink disabled:opacity-50`}>{saving ? "저장 중…" : "메모 저장"}</button>
          {noteState.error && <span role="alert" className="text-xs font-semibold text-[#9a3030]">{noteState.error}</span>}
          {noteState.ok && <span role="status" className="text-xs font-semibold text-[#1d6a45]">저장했습니다</span>}
        </div>
      </form>

      <div className="mt-3 flex flex-wrap justify-end gap-1.5 border-t border-ink/10 pt-3">
        {status === "requested" && statusButton("reviewed", "확인함으로", true)}
        {status !== "done" && statusButton("done", "완료 처리", status === "reviewed")}
        {status === "done" && statusButton("reviewed", "다시 열기")}
      </div>
    </li>
  );
}
