"use server";

import { revalidatePath } from "next/cache";
import { siteAdminAccess } from "@/lib/mentoring/auth";
import { getStore, missingTable } from "@/lib/mentoring/store";
import { STATUS, type Status } from "@/lib/pmf/showroom";
import type { SiteActionResult } from "./actions";

/** PMF 쇼룸 상세페이지를 공개 · 숨김으로 바꾼다 (지우지 않는다) */
export async function setShowStatus(id: string, status: Status): Promise<SiteActionResult> {
  if (!(await siteAdminAccess())) return { error: "권한이 없습니다. 다시 로그인해 주세요." };
  if (!(status in STATUS)) return { error: "알 수 없는 상태입니다." };
  const store = getStore();
  if (!store) return { error: "저장소가 연결되지 않았습니다." };
  try {
    const post = await store.getShowPost(String(id).slice(0, 20));
    if (!post) return { error: "없는 아이디어입니다." };
    await store.saveShowPost({ ...post, status, updated_at: new Date().toISOString() });
  } catch (e) {
    if (missingTable(e)) return { error: "PMF 쇼룸 표가 아직 없습니다. Supabase에서 표를 먼저 만들어 주세요." };
    return { error: "저장하지 못했습니다. 잠시 뒤 다시 해 주세요." };
  }
  revalidatePath("/mentoring/site");
  revalidatePath("/onair");
  return { ok: true, message: status === "public" ? "공개했습니다." : status === "hidden" ? "숨겼습니다." : "확인 중으로 돌렸습니다." };
}
