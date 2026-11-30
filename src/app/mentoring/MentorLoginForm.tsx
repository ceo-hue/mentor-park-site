"use client";

import { useActionState } from "react";
import { mentorLogin } from "./mentorLoginActions";

export function MentorLoginForm({ mentors, selectedMentor }: { mentors: { slug: string; name: string }[]; selectedMentor?: string }) {
  const [state, action, pending] = useActionState(mentorLogin, {});
  const initialMentor = mentors.find((mentor) => mentor.slug === selectedMentor) ?? mentors[0];

  return (
    <form action={action} className="space-y-3">
      {mentors.length > 1 ? (
        <label className="block text-sm font-bold">
          멘토
          <select name="mentor" defaultValue={initialMentor?.slug} className="mt-2 w-full rounded-xl border border-ink/15 bg-white px-3 py-2.5 text-base outline-none focus:border-planet-ink">
            {mentors.map((mentor) => <option value={mentor.slug} key={mentor.slug}>{mentor.name}</option>)}
          </select>
        </label>
      ) : (
        <input type="hidden" name="mentor" value={initialMentor?.slug ?? ""} />
      )}
      <label className="block text-sm font-bold">
        멘토 로그인 비밀번호
        <input
          name="password"
          type="password"
          required
          autoComplete="current-password"
          maxLength={128}
          aria-invalid={Boolean(state.error)}
          className="mt-2 w-full rounded-xl border border-ink/15 bg-white px-3 py-2.5 text-base outline-none focus:border-planet-ink"
        />
      </label>
      {state.error && <p role="alert" className="text-sm font-semibold text-[#b33d3d]">{state.error}</p>}
      <button type="submit" disabled={pending} className="w-full rounded-full bg-ink px-4 py-2.5 text-sm font-bold text-white hover:bg-planet-ink disabled:opacity-60">
        {pending ? "로그인 중…" : "로그인"}
      </button>
    </form>
  );
}
