"use client";

import { useActionState } from "react";
import { SCHEDULE_PASSWORD_MAX_LENGTH } from "@/lib/mentoring/config";
import { unlockSchedule } from "../schedule-actions";
import type { FormState } from "@/lib/mentoring/form";

export function AccessForm({ mentor, project = "" }: { mentor: string; project?: string }) {
  const [state, action, pending] = useActionState<FormState, FormData>(unlockSchedule, {});

  return (
    <form action={action} className="space-y-3">
      <input type="hidden" name="mentor" value={mentor} />
      <input type="hidden" name="project" value={project} />
      <div>
        <label htmlFor="mentoring-password" className="block text-sm font-bold">일정 예약 비밀번호</label>
        <input
          id="mentoring-password"
          name="password"
          type="password"
          required
          maxLength={SCHEDULE_PASSWORD_MAX_LENGTH}
          autoComplete="current-password"
          aria-invalid={Boolean(state.error)}
          aria-describedby={state.error ? "mentoring-password-error" : undefined}
          className="mt-2 w-full rounded-xl border border-ink/15 bg-sky-0/60 px-3.5 py-3 text-base outline-none focus:border-planet-ink focus:ring-2 focus:ring-planet-ink/20"
        />
      </div>
      {state.error && (
        <p id="mentoring-password-error" role="alert" className="text-sm font-semibold text-[#b33d3d]">
          {state.error}
        </p>
      )}
      <button type="submit" disabled={pending} className="inline-flex min-h-11 w-full items-center justify-center gap-2 rounded-xl bg-planet-ink px-5 py-3 text-sm font-bold text-white transition-colors hover:bg-ink disabled:opacity-60 sm:w-auto">
        {pending ? "확인 중…" : <>일정 보기 <span aria-hidden="true">→</span></>}
      </button>
    </form>
  );
}
