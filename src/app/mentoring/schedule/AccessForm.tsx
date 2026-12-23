"use client";

import { Orb } from "@/components/ui/Orb";
import { useActionState } from "react";
import { SCHEDULE_PASSWORD_MAX_LENGTH } from "@/lib/mentoring/config";
import { unlockSchedule } from "../schedule-actions";
import type { FormState } from "@/lib/mentoring/form";
import { T, Tag } from "../ui";

export function AccessForm({ mentor, project = "" }: { mentor: string; project?: string }) {
  const [state, action, pending] = useActionState<FormState, FormData>(unlockSchedule, {});

  return (
    <form action={action} className="space-y-3">
      <input type="hidden" name="mentor" value={mentor} />
      <input type="hidden" name="project" value={project} />
      <div>
        <label htmlFor="mentoring-password" className="flex items-baseline gap-2">
          <Tag>PASSWORD</Tag>
          <span className="sr-only">일정 예약 비밀번호</span>
        </label>
        <input
          id="mentoring-password"
          name="password"
          type="password"
          required
          maxLength={SCHEDULE_PASSWORD_MAX_LENGTH}
          autoComplete="current-password"
          aria-invalid={Boolean(state.error)}
          aria-describedby={state.error ? "mentoring-password-error" : undefined}
          className="mt-2.5 w-full rounded-xl border border-ink/15 bg-sky-0/60 px-4 py-3 text-[15px] outline-none focus:border-planet-ink focus:ring-2 focus:ring-planet-ink/20"
        />
      </div>
      {state.error && (
        <p id="mentoring-password-error" role="alert" className={`${T.small} text-[#b33d3d]`}>
          {state.error}
        </p>
      )}
      <button type="submit" disabled={pending} className={`inline-flex min-h-12 w-full items-center justify-center gap-2 rounded-xl bg-[#3a74e0] bg-gradient-to-br from-[#3a74e0] to-[#5a63e6] px-6 py-3 ${T.strong} text-white shadow-[0_10px_22px_-12px_rgba(58,116,224,0.9)] transition-opacity hover:opacity-90 disabled:opacity-60 sm:w-auto`}>
        {pending ? "확인 중…" : <>일정 보기<Orb small /></>}
      </button>
    </form>
  );
}
