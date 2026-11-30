"use client";

import { useActionState } from "react";
import { SCHEDULE_PASSWORD_MAX_LENGTH, SCHEDULE_PASSWORD_MIN_LENGTH } from "@/lib/mentoring/config";
import { saveSchedulePassword, type FormState } from "../actions";

export function SchedulePasswordForm({ mentor, configured }: { mentor: string; configured: boolean }) {
  const [state, action, pending] = useActionState<FormState, FormData>(saveSchedulePassword, {});

  return (
    <form action={action} className="mt-4 space-y-2">
      <input type="hidden" name="mentor" value={mentor} />
      <label htmlFor="new-schedule-password" className="block text-sm font-bold">
        {configured || state.ok ? "새 일정 예약 비밀번호" : "일정 예약 비밀번호"}
      </label>
      <div className="flex flex-wrap gap-2">
        <input
          id="new-schedule-password"
          name="password"
          type="password"
          required
          minLength={SCHEDULE_PASSWORD_MIN_LENGTH}
          maxLength={SCHEDULE_PASSWORD_MAX_LENGTH}
          autoComplete="new-password"
          aria-invalid={Boolean(state.error)}
          aria-describedby="schedule-password-help"
          className="min-w-0 flex-1 basis-48 rounded-xl border border-ink/15 bg-white px-3 py-2.5 text-base outline-none focus:border-planet-ink md:max-w-xs"
        />
        <button type="submit" disabled={pending} className="rounded-full bg-ink px-5 py-2.5 text-sm font-bold text-white hover:bg-planet-ink disabled:opacity-60">
          {pending ? "저장 중…" : "저장"}
        </button>
      </div>
      <p id="schedule-password-help" className="text-xs text-mute">
        {SCHEDULE_PASSWORD_MIN_LENGTH}자 이상 {SCHEDULE_PASSWORD_MAX_LENGTH}자 이하로 입력해 주세요.
      </p>
      {state.error && <p role="alert" className="text-sm font-semibold text-[#b33d3d]">{state.error}</p>}
      {state.ok && <p role="status" className="text-sm font-semibold text-planet-ink">일정 예약 비밀번호를 저장했습니다.</p>}
    </form>
  );
}
