"use client";

import { useActionState, useState, useTransition, type ReactNode } from "react";
import { previewProjectFiles, sendProjectFiles, type InviteState } from "../invite-actions";
import { ScheduleFields, ScheduleToggle, sendButtonLabel, scheduleLabel } from "./SendTiming";
import { DocChoice, greetingFor } from "./InvitePanel";
import { filesMailDefaults } from "@/lib/mentoring/filesMailText";
import type { MentorDocument } from "@/lib/mentoring/documents";

const pill = "rounded-full border border-ink/15 bg-white px-4 py-2 text-xs font-bold hover:border-planet-ink disabled:opacity-50";

/** 프로젝트: 명단에서 체크한 참가자(전체 선택 가능)에게 자료함 자료를 메일로 보낸다 (다운로드 버튼) */
/** active: 진행 중 (일정 페이지 버튼을 넣을 수 있다) */
export type FilesMailProps = { mentor: string; projectId: string; projectName: string; people: { name: string; email: string; org?: string }[]; documents: MentorDocument[] | null; mailReady: boolean; active?: boolean };

/** 한 참가자에게 보낼 때: 메모·자료에 올린 그 사람 자료 칸과 공유된 자료 수 */
/** 한 참가자에게 보낼 때: 멘티 자료 칸, 자료함에서 가져온 멘토 자료 줄, 공유한 자료 수 */
export type ParticipantFilesSlot = { ownFiles?: ReactNode; mentorFiles?: ReactNode; sharedCount?: number };

/** 일반 안내: 문구 · 자료함 자료(선택) · 일정 페이지 · 각자 공유 자료 화면 버튼 */
export function FilesMailPanel({ mentor, projectId, projectName, people, documents, mailReady, active = false, initialEmails, emails, initialShare = false, ownFiles, mentorFiles, sharedCount }: FilesMailProps & { /** 받는 사람을 참가자 보드의 체크로 정한다 (이 칸의 명단 체크는 숨김) */ emails?: string[]; /** 참가자 보드에서 체크한 사람만 처음에 골라 둔다 (없으면 전원) */ initialEmails?: string[]; /** 공유 자료 링크를 처음부터 켠다 */ initialShare?: boolean } & ParticipantFilesSlot) {
  const [withSchedule, setWithSchedule] = useState(active);
  // 한 사람에게 보낼 때(sharedCount가 있을 때): 직접 끄지 않았다면 공유된 자료가 생기는 대로 버튼을 넣는다
  const [shareChoice, setWithShare] = useState<boolean | null>(sharedCount === undefined ? initialShare : null);
  const withShare = shareChoice ?? (sharedCount ?? 0) > 0;
  const shareReady = withShare && (sharedCount === undefined || sharedCount > 0);
  const [ownPicked, setPicked] = useState<number[]>(() => people.flatMap((p, i) => (!initialEmails || initialEmails.includes(p.email.trim().toLowerCase()) ? [i] : [])));
  const picked = emails ? people.flatMap((p, i) => (emails.includes(p.email.trim().toLowerCase()) ? [i] : [])) : ownPicked;
  const [docIds, setDocIds] = useState<string[]>([]);
  // 제목·본문 칸에 기본 문구를 채워 둔다. 직접 고치기 전에는 자료를 고르면 '자료 안내' 문구로 바뀐다
  const [subjectEdit, setSubject] = useState<string | null>(null);
  const [messageEdit, setMessage] = useState<string | null>(null);
  const defaults = filesMailDefaults(projectName, docIds.length > 0);
  const subject = subjectEdit ?? defaults.subject;
  const message = messageEdit ?? defaults.message;
  const [sendAt, setSendAt] = useState("");
  const [state, action, pending] = useActionState<InviteState, FormData>(sendProjectFiles, {});
  const [preview, previewAction, previewing] = useActionState<{ html?: string; subject?: string; error?: string }, FormData>(previewProjectFiles, {});
  const [showPreview, setShowPreview] = useState(false);
  const [, start] = useTransition();
  const all = picked.length === people.length;
  // 문구를 쓰거나 자료를 골라야 보낸다
  const ready = docIds.length > 0 || message.trim().length > 0 || (sharedCount !== undefined && shareReady);
  const some = picked.length > 0 && !all;

  const form = (extra?: (d: FormData) => void) => {
    const data = new FormData();
    data.set("project", projectId);
    data.set("subject", subject);
    data.set("message", message);
    if (withSchedule) data.set("schedule", "1");
    if (shareReady) data.set("share", "1");
    picked.forEach((i) => data.append("to", String(i)));
    docIds.forEach((id) => data.append("doc", id));
    extra?.(data);
    return data;
  };
  const changed = <T,>(set: (v: T) => void) => (v: T) => {
    set(v);
    setShowPreview(false);
  };

  return (
    <div>

      {emails ? (
        /* 받는 사람은 창 제목에 이름으로 나온다. 아무도 없을 때만 알린다 */
        picked.length === 0 && <p className="mb-3 rounded-xl bg-[#fdecec] px-3 py-2 text-sm font-semibold text-[#9a3030]">받는 사람이 없습니다. 참가자 카드에서 체크해 주세요.</p>
      ) : (
      <div className="mt-3 rounded-xl border border-ink/10 p-3">
        <label className="flex cursor-pointer items-center gap-2 text-sm font-black">
          <input
            type="checkbox"
            checked={all}
            ref={(el) => {
              if (el) el.indeterminate = some;
            }}
            onChange={() => setPicked(all ? [] : people.map((_, i) => i))}
            className="size-4 accent-planet-ink"
          />
          전체 선택 <span className="text-xs font-semibold text-mute">받는 사람 {picked.length}/{people.length}</span>
        </label>
        <ul className="mt-2 grid gap-1.5 sm:grid-cols-2">
          {people.map((p, i) => (
            <li key={p.email}>
              <label className="flex cursor-pointer items-center gap-2 rounded-xl border border-ink/10 px-3 py-2 text-sm has-[:checked]:border-planet-ink has-[:checked]:bg-sky-0">
                <input
                  type="checkbox"
                  checked={picked.includes(i)}
                  onChange={(e) => setPicked((x) => (e.target.checked ? [...x, i].sort((a, b) => a - b) : x.filter((y) => y !== i)))}
                  className="size-4 accent-planet-ink"
                />
                <b>{p.name}</b>
                <span className="min-w-0 truncate text-xs text-mute">{p.org || p.email}</span>
              </label>
            </li>
          ))}
        </ul>
      </div>
      )}

      <div className={`${emails ? "" : "mt-3 "}rounded-xl border border-ink/10 bg-sky-0 p-3`}>
        <label className="block text-xs font-bold text-mute">
          메일 제목
          <input value={subject} maxLength={150} onChange={(e) => changed(setSubject)(e.target.value)} className="mt-1 w-full rounded-lg border border-ink/15 bg-white px-2.5 py-2 text-sm font-normal text-ink" />
        </label>
        <div className="mt-2 flex flex-wrap items-center justify-between gap-x-4 gap-y-1">
          <label htmlFor={`${projectId}-files-body`} className="text-xs font-bold text-mute">
            본문
          </label>
          {active && (
            <label className="flex cursor-pointer items-center gap-1.5 text-xs font-bold">
              <input type="checkbox" checked={withSchedule} onChange={(e) => changed(setWithSchedule)(e.target.checked)} className="size-4 accent-planet-ink" />
              멘토링 일정 링크 넣기
            </label>
          )}
        </div>
        <div className="mt-1 overflow-hidden rounded-lg border border-ink/15 bg-white focus-within:border-planet-ink">
          <p className="flex items-center justify-between gap-2 border-b border-dashed border-ink/10 bg-sky-0 px-2.5 py-2 text-sm font-normal text-ink/70"><span className="min-w-0 truncate">{greetingFor(picked.map((i) => people[i].name))}</span><span className="shrink-0 text-[10px] font-bold text-mute">🔒 고정 인사</span></p>
          <textarea id={`${projectId}-files-body`} value={message} rows={4} maxLength={2000} onChange={(e) => changed(setMessage)(e.target.value)} className="block w-full resize-y border-0 bg-white px-2.5 py-2 text-sm font-normal leading-relaxed text-ink focus:outline-none" />
        </div>
      </div>

      {/* 자료는 맨 아래: 멘티 자료 → 멘토 자료(자료함에서 가져온 것 + 자료함에서 고르기) */}
      <div className="mt-4 border-t border-ink/10">
        {ownFiles}
        <DocChoice
          mentor={mentor}
          documents={documents}
          ids={docIds}
          onChange={changed(setDocIds)}
          gmailNote={false}
          title={ownFiles ? "멘토 자료" : "자료 선택"}
          before={mentorFiles}
          extra={
            <label className="flex cursor-pointer items-center gap-1.5 text-xs font-bold">
              <input type="checkbox" checked={withShare} onChange={(e) => changed(setWithShare)(e.target.checked)} className="size-4 accent-planet-ink" />
              공유한 자료 링크 넣기
              <span className="font-semibold text-mute">{sharedCount === undefined ? "(자료를 공유한 사람만)" : sharedCount > 0 ? `(${sharedCount}개)` : "(위에서 자료를 공유하면 들어갑니다)"}</span>
            </label>
          }
        />
      </div>

      <div className="mt-3 flex flex-wrap gap-2">
        <button
          type="button"
          disabled={previewing || !ready}
          onClick={() => {
            setShowPreview(true);
            start(() => previewAction(form()));
          }}
          className={pill}
        >
          {previewing ? "불러오는 중…" : "미리보기"}
        </button>
        <button type="button" disabled={!mailReady || pending || !picked.length || !ready} onClick={() => start(() => action(form((d) => d.set("test", "1"))))} className={pill}>
          나에게 보내기
        </button>
        <button
          type="button"
          disabled={!mailReady || pending || !picked.length || !ready}
          onClick={() => {
            const what = `${docIds.length ? `자료 ${docIds.length}개와 ` : ""}안내를 ${picked.length}명에게`;
            if (window.confirm(sendAt ? `${what} ${scheduleLabel(sendAt)}에 보내도록 예약할까요?` : `${what} 보냅니다. 보낼까요?`)) start(() => action(form((d) => sendAt && d.set("send_at", sendAt))));
          }}
          className="rounded-full bg-planet-ink px-4 py-2 text-xs font-bold text-white hover:brightness-110 disabled:opacity-50"
        >
          {pending ? (sendAt ? "예약하는 중…" : "보내는 중…") : sendButtonLabel(sendAt, "메일 발송")}
        </button>
        {mailReady && <ScheduleToggle value={sendAt} onChange={setSendAt} disabled={pending} shape="rounded-full px-4 py-2 text-xs font-bold" />}
      </div>
      {mailReady && (
        <div className="mt-2">
          <ScheduleFields value={sendAt} onChange={setSendAt} disabled={pending} />
        </div>
      )}
      {!mailReady && <p className="mt-2 text-xs text-mute">메일 발송 설정(Gmail 앱 비밀번호)이 있어야 보낼 수 있습니다.</p>}

      {showPreview && (preview.html || preview.error) && (
        <div className="mt-3 overflow-hidden rounded-2xl border border-ink/10">
          <div className="flex items-center justify-between gap-2 bg-sky-0 px-3 py-2">
            <p className="min-w-0 truncate text-xs font-bold">{preview.subject ?? "미리보기"}</p>
            <button type="button" onClick={() => setShowPreview(false)} className="shrink-0 text-xs font-bold text-mute hover:text-ink">
              닫기
            </button>
          </div>
          {preview.error ? <p className="p-3 text-xs font-semibold text-[#b33d3d]">{preview.error}</p> : <iframe title="자료 메일 미리보기" srcDoc={preview.html} sandbox="" className="h-[720px] w-full bg-[#eef3ff]" />}
        </div>
      )}
      {state.error && (
        <p role="alert" className="mt-2 rounded-xl bg-[#fdecec] px-3 py-2 text-xs font-semibold text-[#b33d3d]">
          {state.error}
        </p>
      )}
      {state.sent && (
        <p role="status" className="mt-2 rounded-xl bg-[#edf8f1] px-3 py-2 text-xs font-semibold text-[#1d6a45]">
          {state.test ? "나에게 보냈습니다: " : state.scheduled ? `${state.sent.length}명에게 ${state.scheduled}에 보내도록 예약했습니다: ` : `${state.sent.length}명에게 보냈습니다: `}
          {state.sent.join(", ")}
          {state.failed?.length ? ` · 실패: ${state.failed.join(", ")}` : ""}
        </p>
      )}
    </div>
  );
}
