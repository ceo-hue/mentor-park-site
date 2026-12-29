"use client";

import Link from "next/link";
import { STATUS } from "@/lib/pmf/showroom";
import { useMyPosts } from "./useShowroom";

/** 로그인한 창업자: 내가 올린 아이디어와 공개 상태 */
export function MyPosts() {
  const mine = useMyPosts();
  if (!mine?.posts.length) return null;
  return (
    <section aria-labelledby="pmf-mine" className="mb-10 rounded-3xl border border-ink/15 bg-white p-5 md:p-6">
      <h2 id="pmf-mine" className="text-sm font-bold text-[#7b4fd6]">내가 올린 아이디어</h2>
      <ul className="mt-3 divide-y divide-ink/10">
        {mine.posts.map(p => (
          <li key={p.id} className="flex flex-wrap items-center gap-x-4 gap-y-1 py-3">
            <span className={`rounded-full px-2.5 py-0.5 text-xs font-bold ${p.status === "public" ? "bg-[#ddf6ef] text-[#0b5e4b]" : p.status === "pending" ? "bg-[#fff1d6] text-[#7a4b00]" : "bg-ink/5 text-mute"}`}>
              {STATUS[p.status]}
            </span>
            <span className="min-w-0 flex-1 truncate font-semibold">{p.title}</span>
            <span className="text-xs text-mute">v{p.version}</span>
            {p.status === "public" && <Link href={`/mentoring/site/old/idea/${p.id}`} className="text-sm font-bold hover:underline">응답 보기</Link>}
            <Link href={`/mentoring/site/old/idea?edit=${p.id}`} className="text-sm font-bold text-mute hover:underline">고치기</Link>
          </li>
        ))}
      </ul>
      {mine.posts.some(p => p.status === "pending") && <p className="mt-2 text-xs text-mute">운영자 확인 후 공개됩니다.</p>}
    </section>
  );
}
