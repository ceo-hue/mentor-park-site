"use client";

import Link from "next/link";
import { STATUS } from "@/lib/pmf/showroom";
import { useMyPosts } from "./useShowroom";

/** 로그인한 창업자: 내가 올린 아이디어와 공개 상태 */
export function MyPosts() {
  const mine = useMyPosts();
  if (!mine?.posts.length) return null;
  return (
    <section aria-labelledby="pmf-mine" className="mb-10 rounded-3xl border border-white/15 bg-white/[.04] p-5 md:p-6">
      <h2 id="pmf-mine" className="text-sm font-bold text-[#e1b4ff]">내가 올린 아이디어</h2>
      <ul className="mt-3 divide-y divide-white/10">
        {mine.posts.map(p => (
          <li key={p.id} className="flex flex-wrap items-center gap-x-4 gap-y-1 py-3">
            <span className={`rounded-full px-2.5 py-0.5 text-xs font-bold ${p.status === "public" ? "bg-[#94f4e3] text-[#052b25]" : p.status === "pending" ? "bg-white/15 text-white" : "bg-white/5 text-[#a9b2cf]"}`}>
              {STATUS[p.status]}
            </span>
            <span className="min-w-0 flex-1 truncate font-semibold">{p.title}</span>
            <span className="text-xs text-[#a9b2cf]">v{p.version}</span>
            {p.status === "public" && <Link href={`/pmf/${p.id}`} className="text-sm font-bold hover:underline">응답 보기</Link>}
            <Link href={`/pmf/new?edit=${p.id}`} className="text-sm font-bold text-[#c9cfe6] hover:underline">고치기</Link>
          </li>
        ))}
      </ul>
      {mine.posts.some(p => p.status === "pending") && <p className="mt-2 text-xs text-[#a9b2cf]">확인 중인 아이디어는 운영자가 확인하면 공개돼요.</p>}
    </section>
  );
}
