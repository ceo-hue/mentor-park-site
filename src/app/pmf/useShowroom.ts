"use client";

import { useEffect, useState } from "react";
import type { ShowPost } from "@/lib/pmf/showroom";

export type MinePost = Omit<ShowPost, "owner">;
export const showroomApi = "/mentoring/me/showroom";

/** 로그인한 회원이 올린 상세페이지 (로그인 안 했으면 null) */
export function useMyPosts() {
  const [state, setState] = useState<{ role: string; posts: MinePost[] } | null | undefined>(undefined);
  useEffect(() => {
    let live = true;
    fetch(showroomApi, { credentials: "same-origin", cache: "no-store" })
      .then(r => (r.ok ? r.json() : null))
      .then(d => { if (live) setState(d?.member ? { role: d.member.role, posts: d.posts ?? [] } : null); })
      .catch(() => { if (live) setState(null); });
    return () => { live = false; };
  }, []);
  return state;
}

/** 쇼룸에 쓰기 (같은 사이트에서만, JSON) */
export async function postShowroom(body: Record<string, unknown>) {
  const r = await fetch(showroomApi, { method: "POST", credentials: "same-origin", headers: { "Content-Type": "application/json" }, body: JSON.stringify(body) });
  const data = await r.json().catch(() => ({}));
  return { ok: r.ok, status: r.status, ...data } as { ok: boolean; status: number; id?: string; error?: string; field?: string };
}

export const ERRORS: Record<string, string> = {
  login: "로그인이 필요해요.",
  role: "아이디어는 기업 회원(예비창업 포함)이 올릴 수 있어요.",
  full: "아이디어는 한 계정에 10개까지 올릴 수 있어요.",
  busy: "잠시 뒤에 다시 시도해 주세요.",
  table: "쇼룸 저장 공간이 아직 준비되지 않았어요.",
  own: "내가 올린 아이디어에는 응답할 수 없어요.",
  missing: "찾을 수 없어요. 새로고침해 주세요.",
};
