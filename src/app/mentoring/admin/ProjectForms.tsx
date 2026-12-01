"use client";

import { useActionState, useState, useTransition } from "react";
import { MAX_PROJECT_SESSIONS, SCHEDULE_PASSWORD_MIN_LENGTH } from "@/lib/mentoring/config";
import { createProject, resetProjectPassword, type FormState } from "../actions";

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

export function ProjectPasswordForm({ id }: { id: string }) {
  const { state, pending, onSubmit } = useKeepForm(resetProjectPassword);
  return (
    <form onSubmit={onSubmit} className="flex flex-wrap items-center gap-2">
      <input type="hidden" name="id" value={id} />
      <input
        name="password"
        type="password"
        required
        minLength={SCHEDULE_PASSWORD_MIN_LENGTH}
        autoComplete="new-password"
        placeholder="새 시트 비밀번호"
        aria-label="새 시트 비밀번호"
        className="min-w-0 flex-1 basis-40 rounded-xl border border-ink/15 bg-white px-3 py-2 text-sm outline-none focus:border-planet-ink"
      />
      <button type="submit" disabled={pending} className="rounded-full border border-ink/15 bg-white px-4 py-2 text-xs font-bold hover:border-planet-ink disabled:opacity-60">
        {pending ? "저장 중…" : "비밀번호 변경"}
      </button>
      {state.error && <span role="alert" className="text-xs font-semibold text-[#b33d3d]">{state.error}</span>}
      {state.ok && <span role="status" className="text-xs font-semibold text-planet-ink">변경했습니다</span>}
    </form>
  );
}
