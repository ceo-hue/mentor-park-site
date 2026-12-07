"use client";

import { useActionState } from "react";
import { adminLogin } from "../auth-actions";
import type { FormState } from "@/lib/mentoring/form";

export function LoginForm() {
  const [state, action, pending] = useActionState<FormState, FormData>(adminLogin, {});
  return (
    <form action={action} className="mt-5 space-y-3">
      <label className="block">
        <span className="text-xs font-bold text-mute">관리 비밀번호</span>
        <input
          name="password"
          type="password"
          required
          autoComplete="current-password"
          className="mt-1 w-full rounded-xl border border-ink/15 bg-white px-3 py-2.5 text-sm outline-none focus:border-planet-ink"
        />
      </label>
      {state.error && <p className="rounded-xl bg-[#fdecec] px-3 py-2 text-sm font-semibold text-[#b33d3d]">{state.error}</p>}
      <button type="submit" disabled={pending} className="w-full rounded-full bg-planet-ink py-3 text-sm font-bold text-white hover:brightness-110 disabled:opacity-60">
        {pending ? "확인 중…" : "들어가기"}
      </button>
    </form>
  );
}
