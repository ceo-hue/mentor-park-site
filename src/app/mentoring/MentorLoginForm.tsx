"use client";

import { myHref } from "@/lib/mentoring/return-path";
import { useActionState, useState } from "react";
import { mentorLogin, requestMentorLoginLink } from "./mentorLoginActions";

const field = "mt-2 w-full rounded-xl border border-ink/15 bg-white px-3 py-2.5 text-base outline-none focus:border-planet-ink";

/** 멘토 로그인: 이메일로 받은 링크(비밀번호 없이) 또는 비밀번호 */
/** space: 로그인 화면에서 쓰면 로그인한 뒤 창업자 공간으로 (관리 화면에서 쓰면 관리페이지로) */
export function MentorLoginForm({ mentors, selectedMentor, space = false, next }: { mentors: { slug: string; name: string }[]; selectedMentor?: string; space?: boolean; next?:string }) {
  const [state, action, pending] = useActionState(mentorLogin, {});
  const [linkState, linkAction, linkPending] = useActionState(requestMentorLoginLink, {});
  const [mentor, setMentor] = useState((mentors.find((m) => m.slug === selectedMentor) ?? mentors[0])?.slug ?? "");

  return (
    <div className="space-y-5">
      {mentors.length > 1 && (
        <label className="block text-sm font-bold">
          멘토
          <select value={mentor} onChange={(e) => setMentor(e.target.value)} className={field}>
            {mentors.map((m) => <option value={m.slug} key={m.slug}>{m.name}</option>)}
          </select>
        </label>
      )}

      {/* 비밀번호 없이: 등록한 이메일로 받은 링크를 누르면 들어온다 */}
      <form action={linkAction} className="rounded-2xl bg-sky-0 p-4 ring-1 ring-ink/10">
        <input type="hidden" name="mentor" value={mentor} />
        {space && <input type="hidden" name="next" value={next ?? myHref} />}
        <p className="text-sm font-black">이메일로 로그인</p>
        <p className="mt-1 text-[13px] leading-relaxed text-mute">메일로 받은 링크로 로그인합니다.</p>
        {linkState.error && <p role="alert" className="mt-2 text-sm font-semibold text-[#b33d3d]">{linkState.error}</p>}
        {linkState.message && <p role="status" className="mt-2 text-sm font-semibold text-planet-ink">{linkState.message}</p>}
        <button type="submit" disabled={linkPending || !mentor} className="mt-3 w-full rounded-full bg-[#112249] px-4 py-2.5 text-sm font-bold text-white hover:bg-[#1d3a7c] disabled:opacity-60">
          {linkPending ? "보내는 중…" : "이메일로 로그인 링크 받기"}
        </button>
      </form>

      <form action={action} className="space-y-3">
        <input type="hidden" name="mentor" value={mentor} />
        {space && <input type="hidden" name="next" value={next ?? myHref} />}
        <label className="block text-sm font-bold">
          또는 멘토 로그인 비밀번호
          <input name="password" type="password" required autoComplete="current-password" maxLength={128} aria-invalid={Boolean(state.error)} className={field} />
        </label>
        {state.error && <p role="alert" className="text-sm font-semibold text-[#b33d3d]">{state.error}</p>}
        <button type="submit" disabled={pending} className="w-full rounded-full bg-[#112249] px-4 py-2.5 text-sm font-bold text-white hover:bg-[#1d3a7c] disabled:opacity-60">
          {pending ? "로그인 중…" : "비밀번호로 로그인"}
        </button>
      </form>
    </div>
  );
}
