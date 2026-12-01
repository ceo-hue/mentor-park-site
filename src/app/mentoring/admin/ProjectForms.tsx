"use client";

import { useActionState, useState, useTransition } from "react";
import { MAX_PROJECT_SESSIONS, SCHEDULE_PASSWORD_MIN_LENGTH } from "@/lib/mentoring/config";
import { clearMailPassword, createProject, resetProjectPassword, type FormState } from "../actions";

const INPUT = "mt-1 w-full rounded-xl border border-ink/15 bg-white px-3 py-2.5 text-base outline-none focus:border-planet-ink";

/** 폼 초기화 없이 보내서 실패해도 입력이 남게 한다 */
function useKeepForm(fn: (prev: FormState, form: FormData) => Promise<FormState>) {
  const [state, action, pending] = useActionState<FormState, FormData>(fn, {});
  const [, start] = useTransition();
  const onSubmit = (e: React.FormEvent<HTMLFormElement>) => {
    e.preventDefault();
    const data = new FormData(e.currentTarget);
    start(() => action(data));
  };
  return { state, pending, onSubmit };
}

export function CreateProjectForm({ mentor }: { mentor: string }) {
  const { state, pending, onSubmit } = useKeepForm(createProject);
  const [open, setOpen] = useState(false);
  if (!open) {
    return (
      <button type="button" onClick={() => setOpen(true)} className="rounded-full bg-ink px-5 py-2.5 text-sm font-bold text-white hover:bg-planet-ink">
        + 새 프로젝트
      </button>
    );
  }
  return (
    <form onSubmit={onSubmit} className="rounded-2xl border border-ink/10 bg-white p-4">
      <input type="hidden" name="mentor" value={mentor} />
      <div className="grid gap-3 md:grid-cols-[1.4fr_0.6fr_1fr]">
        <label className="block text-sm font-bold">
          프로젝트 이름
          <input name="name" required maxLength={60} placeholder="예: IR DECK 멘토링 (○○센터)" className={INPUT} />
        </label>
        <label className="block text-sm font-bold">
          팀당 회차
          <input name="sessions" type="number" required min={1} max={MAX_PROJECT_SESSIONS} defaultValue={3} className={INPUT} />
        </label>
        <label className="block text-sm font-bold">
          시트 비밀번호
          <input name="password" type="password" required minLength={SCHEDULE_PASSWORD_MIN_LENGTH} autoComplete="new-password" className={INPUT} />
          <span className="mt-1 block text-xs font-normal text-mute">이 프로젝트 멘티에게만 알려 주세요.</span>
        </label>
      </div>
      <div className="mt-3 flex flex-wrap items-center gap-2">
        <button type="submit" disabled={pending} className="rounded-full bg-ink px-5 py-2.5 text-sm font-bold text-white hover:bg-planet-ink disabled:opacity-60">
          {pending ? "만드는 중…" : "프로젝트 만들기"}
        </button>
        <button type="button" onClick={() => setOpen(false)} className="rounded-full px-4 py-2.5 text-sm font-bold text-mute hover:text-ink">
          닫기
        </button>
        {state.error && <p role="alert" className="text-sm font-semibold text-[#b33d3d]">{state.error}</p>}
        {state.ok && <p role="status" className="text-sm font-semibold text-planet-ink">만들었습니다. 멘토 페이지에 새 시트가 생겼습니다.</p>}
      </div>
    </form>
  );
}

export function ProjectPasswordForm({ id, inMail }: { id: string; inMail: boolean }) {
  const { state, pending, onSubmit } = useKeepForm(resetProjectPassword);
  return (
    <div className="space-y-3">
      <p className={`rounded-xl px-3 py-2 text-xs font-semibold ${inMail ? "bg-[#edf8f1] text-[#1d6a45]" : "bg-sky-0 text-mute"}`}>
        {inMail ? "안내 메일에 지금 시트 비밀번호가 함께 들어갑니다." : "안내 메일에는 비밀번호가 들어가지 않습니다. 아래에서 비밀번호를 입력하고 '안내 메일에 넣기'를 체크해 저장하세요."}
      </p>
      <form onSubmit={onSubmit} className="space-y-2">
        <input type="hidden" name="id" value={id} />
        <div className="flex flex-wrap items-center gap-2">
          <input
            name="password"
            type="text"
            required
            minLength={SCHEDULE_PASSWORD_MIN_LENGTH}
            autoComplete="off"
            placeholder="시트 비밀번호 (지금 비밀번호를 다시 넣어도 됩니다)"
            aria-label="시트 비밀번호"
            className="min-w-0 flex-1 basis-56 rounded-xl border border-ink/15 bg-white px-3 py-2 text-sm outline-none focus:border-planet-ink"
          />
          <button type="submit" disabled={pending} className="rounded-full bg-ink px-4 py-2 text-xs font-bold text-white hover:bg-planet-ink disabled:opacity-60">
            {pending ? "저장 중…" : "비밀번호 저장"}
          </button>
        </div>
        <label className="flex items-center gap-2 text-sm">
          <input type="checkbox" name="in_mail" defaultChecked className="size-4 accent-planet-ink" />
          안내 메일에 이 비밀번호 넣기
        </label>
        {state.error && <p role="alert" className="text-xs font-semibold text-[#b33d3d]">{state.error}</p>}
        {state.ok && <p role="status" className="text-xs font-semibold text-planet-ink">저장했습니다. 비밀번호를 바꿨다면 참가자에게 새 비밀번호를 알려 주세요.</p>}
      </form>
      {inMail && (
        <form action={clearMailPassword}>
          <input type="hidden" name="id" value={id} />
          <button type="submit" className="text-xs font-bold text-mute underline underline-offset-4 hover:text-ink">안내 메일에서 비밀번호 빼기</button>
        </form>
      )}
    </div>
  );
}
