"use client";

import { useActionState, useTransition } from "react";
import { requestPmfLink, type PmfState } from "./actions";

export function PmfLinkForm() {
  const [state, action, pending] = useActionState<PmfState, FormData>(requestPmfLink, {});
  const [, start] = useTransition();
  return (
    <form
      className="mt-3 grid gap-2"
      onSubmit={(e) => {
        e.preventDefault();
        const data = new FormData(e.currentTarget);
        start(() => action(data));
      }}
    >
      {/* 자동 입력 방지 */}
      <input name="website" tabIndex={-1} autoComplete="off" aria-hidden="true" className="hidden" />
      <div className="flex flex-wrap gap-2">
        <input name="email" type="email" required maxLength={120} autoComplete="email" placeholder="name@company.com" aria-label="이메일" className="min-h-11 min-w-0 flex-1 rounded-xl border border-ink/15 bg-white px-3.5 text-sm outline-none focus:border-planet-ink" />
        <button type="submit" disabled={pending} className="min-h-11 rounded-xl bg-ink px-5 text-sm font-bold text-white hover:bg-planet-ink disabled:opacity-60">{pending ? "보내는 중…" : "링크 받기"}</button>
      </div>
      {state.error && <p role="alert" className="text-xs font-semibold text-[#9a3030]">{state.error}</p>}
      {state.message && <p role="status" className="rounded-xl bg-[#e7f6ee] px-3 py-2 text-xs font-semibold text-[#1d6a45]">{state.message}</p>}
    </form>
  );
}
