"use client";

import { useState, useTransition } from "react";
import { answerProgramInvite } from "./program-invite-actions";

/** 멘토 오피스 맨 위: 기관이 보낸 프로그램 초대 (수락 · 거절) */
export type PendingInvite = { slug: string; role: "mentor" | "speaker"; title: string; org: string; when: string; at: string };

export function ProgramInvites({ mentor, invites }: { mentor: string; invites: PendingInvite[] }) {
  const [done, setDone] = useState<Record<string, string>>({});
  const [error, setError] = useState("");
  const [pending, start] = useTransition();
  if (!invites.length) return null;
  const answer = (x: PendingInvite, accept: boolean) => {
    setError("");
    start(async () => {
      const r = await answerProgramInvite(mentor, x.slug, x.role, accept);
      if (r.error) setError(r.error);
      else setDone((d) => ({ ...d, [`${x.role}:${x.slug}`]: accept ? "수락했어요" : "거절했어요" }));
    });
  };
  return (
    <section aria-labelledby="program-invites" className="mb-5 rounded-2xl border border-[#a5c6f2] bg-[#f1f6ff] p-4 sm:p-5">
      <h2 id="program-invites" className="text-base font-black text-ink">
        <span aria-hidden="true">✉️ </span>프로그램 초대 <span className="tabular-nums text-planet-ink">{invites.length}건</span>
      </h2>
      <p className="mt-1 text-xs text-mute">기관이 연 프로그램에 멘토님을 초대했어요. 수락하면 프로그램 페이지에 보이고 멘토 요청을 받을 수 있어요.</p>
      <ul className="mt-3 grid gap-2">
        {invites.map((x) => {
          const k = `${x.role}:${x.slug}`;
          return (
            <li key={k} className="flex flex-wrap items-center gap-x-3 gap-y-2 rounded-xl bg-white px-3 py-2.5">
              <div className="min-w-0 flex-1">
                <p className="truncate text-sm font-bold">{x.title}</p>
                <p className="text-xs text-mute">{x.org} · {x.role === "speaker" ? "연사" : "멘토단"} · {x.when}</p>
              </div>
              {done[k] ? (
                <span className="text-xs font-bold text-[#1d6a45]">{done[k]}</span>
              ) : (
                <div className="flex gap-2">
                  <button type="button" disabled={pending} onClick={() => answer(x, true)} className="min-h-9 rounded-full bg-planet-ink px-4 text-xs font-bold text-white hover:brightness-110 disabled:opacity-50">수락</button>
                  <button type="button" disabled={pending} onClick={() => answer(x, false)} className="min-h-9 rounded-full border border-ink/15 bg-white px-4 text-xs font-bold text-mute hover:text-ink disabled:opacity-50">거절</button>
                </div>
              )}
            </li>
          );
        })}
      </ul>
      {error && <p role="alert" className="mt-2 text-xs font-semibold text-[#9a3030]">{error}</p>}
    </section>
  );
}
