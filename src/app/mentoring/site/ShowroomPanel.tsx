"use client";

import Link from "next/link";
import { useState, useTransition } from "react";
import { STAGES, STATUS, type PublicPost, type Status } from "@/lib/pmf/showroom";
import { setShowStatus } from "./showroom-actions";

/** 사이트 관리 · PMF 쇼룸: 확인 중인 아이디어를 먼저 보여 주고 공개 · 숨김을 정한다 */
export function ShowroomPanel({ posts, ready }: { posts: PublicPost[]; ready: boolean }) {
  const [msg, setMsg] = useState<string>("");
  const [pending, start] = useTransition();
  if (!ready) return <p className="rounded-2xl bg-white p-5 text-sm text-mute">PMF 쇼룸 표가 아직 없습니다. Supabase에서 <code>supabase/pmf_showroom.sql</code>을 실행하면 시작돼요.</p>;
  const order: Status[] = ["pending", "public", "hidden"];
  const list = [...posts].sort((a, b) => order.indexOf(a.status) - order.indexOf(b.status) || b.created_at.localeCompare(a.created_at));
  const act = (id: string, status: Status) => start(async () => {
    const r = await setShowStatus(id, status);
    setMsg(r.error ?? r.message ?? "");
  });
  return (
    <section className="space-y-3">
      <p className="text-sm text-mute">처음 올린 아이디어는 확인 중으로 들어와요. 내용을 보고 공개하면 PMF 쇼룸에 보이고 응답을 받기 시작해요.</p>
      {msg && <p role="status" className="text-sm font-bold text-planet-ink">{msg}</p>}
      {!list.length && <p className="rounded-2xl bg-white p-5 text-sm text-mute">아직 올라온 아이디어가 없습니다.</p>}
      <ul className="space-y-3">
        {list.map(p => (
          <li key={p.id} className="rounded-2xl border border-ink/10 bg-white p-4">
            <div className="flex flex-wrap items-center gap-2">
              <span className={`rounded-full px-2.5 py-0.5 text-xs font-bold ${p.status === "pending" ? "bg-[#fff1d6] text-[#7a4b00]" : p.status === "public" ? "bg-[#ddf6ef] text-[#0b5e4b]" : "bg-ink/5 text-mute"}`}>{STATUS[p.status]}</span>
              <b className="text-[15px]">{p.title}</b>
              <span className="text-xs text-mute">{STAGES[p.stage]} · {p.author} · v{p.version} · {p.created_at.slice(0, 10)}</span>
              <span className="ml-auto text-xs text-mute">응답 {p.summary.responses} · 공명 {p.summary.resonance}%</span>
            </div>
            <p className="mt-2 text-sm">{p.tagline}</p>
            <p className="mt-1 text-sm text-mute">{p.who} · {p.when}</p>
            <p className="mt-1 whitespace-pre-line text-sm text-mute">{p.how}</p>
            <div className="mt-3 flex flex-wrap gap-2">
              {p.status !== "public" && <button disabled={pending} onClick={() => act(p.id, "public")} className="rounded-full bg-planet-ink px-4 py-1.5 text-sm font-bold text-white disabled:opacity-60">공개</button>}
              {p.status !== "hidden" && <button disabled={pending} onClick={() => act(p.id, "hidden")} className="rounded-full border border-ink/15 px-4 py-1.5 text-sm font-bold disabled:opacity-60">숨기기</button>}
              {p.status === "public" && <Link href={`/pmf/${p.id}`} className="rounded-full border border-ink/15 px-4 py-1.5 text-sm font-bold">상세페이지</Link>}
            </div>
          </li>
        ))}
      </ul>
    </section>
  );
}
