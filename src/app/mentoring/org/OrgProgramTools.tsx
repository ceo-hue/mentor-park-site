"use client";

import { useState } from "react";
import { useRouter } from "next/navigation";
import { T } from "@/app/mentoring/ui";
import { EventEditor, type EditorApi, type MentorOption } from "@/app/mentoring/site/EventEditor";
import { emptyDraft, type EventDraft } from "@/lib/site/custom-events";
import { removeOrgPoster, saveOrgProgram, uploadOrgPoster } from "./program-actions";

/** 기관 워크스페이스: 프로그램 만들기 · 고치기 (사이트 관리와 같은 편집 창, 저장은 기관 동작) */
const ORG_API: EditorApi = { save: saveOrgProgram, uploadPoster: uploadOrgPoster, removePoster: removeOrgPoster };

type Notice = { ok?: boolean; error?: string; message?: string } | null;

function useEditor() {
  const router = useRouter();
  const [open, setOpen] = useState(false);
  const [notice, setNotice] = useState<Notice>(null);
  const saved = (r: Notice) => {
    setOpen(false);
    setNotice(r);
    router.refresh();
  };
  return { open, setOpen, notice, setNotice, saved };
}

function Message({ n }: { n: Notice }) {
  if (!n) return null;
  return <p role={n.error ? "alert" : "status"} className={`${T.small} font-semibold ${n.error ? "text-[#9a3030]" : "text-[#1d6a45]"}`}>{n.error ?? n.message}</p>;
}

export function NewProgramButton({ today, mentors, trusted }: { today: string; mentors: MentorOption[]; trusted: boolean }) {
  const e = useEditor();
  return (
    <div className="flex flex-wrap items-center gap-3">
      <button type="button" onClick={() => { e.setNotice(null); e.setOpen(true); }} aria-haspopup="dialog"
        className={`inline-flex min-h-11 items-center gap-1.5 rounded-full bg-planet-ink px-5 ${T.strong} text-white hover:brightness-110`}>
        <span aria-hidden="true">＋</span> 새 프로그램 만들기
      </button>
      <span className={`${T.small} text-mute`}>{trusted ? "신뢰 기관이라 만들면 바로 게시됩니다." : "만들면 운영자 검토 뒤 게시됩니다."}</span>
      <Message n={e.notice} />
      {e.open && <EventEditor initial={emptyDraft(today)} isNew mentors={mentors} api={ORG_API} invites={{}} onClose={() => e.setOpen(false)} onSaved={e.saved} />}
    </div>
  );
}

export function EditProgramButton({ draft, poster, mentors, invites }: { draft: EventDraft; poster: string; mentors: MentorOption[]; invites: Record<string, string> }) {
  const e = useEditor();
  return (
    <div className="flex flex-wrap items-center gap-3">
      <button type="button" onClick={() => { e.setNotice(null); e.setOpen(true); }} aria-haspopup="dialog"
        className={`inline-flex min-h-10 items-center rounded-full border border-ink/15 bg-white px-4 ${T.small} font-bold hover:border-planet-ink`}>
        내용 고치기
      </button>
      <Message n={e.notice} />
      {e.open && <EventEditor initial={draft} isNew={false} poster={poster} mentors={mentors} api={ORG_API} invites={invites} onClose={() => e.setOpen(false)} onSaved={e.saved} />}
    </div>
  );
}
