"use server";

import { revalidatePath } from "next/cache";
import { siteAdminAccess } from "@/lib/mentoring/auth";
import { talkStore } from "@/lib/talk/store";
import { idOk } from "@/lib/talk/talk";
import type { SiteActionResult } from "./actions";

/** 커뮤니티의 글이나 댓글을 숨기거나 다시 공개한다. 공개로 두면 그동안의 신고를 지운다 */
export async function setTalkStatus(target: "post" | "reply", id: string, status: "public" | "hidden"): Promise<SiteActionResult> {
  if (!(await siteAdminAccess())) return { error: "권한이 없습니다. 다시 로그인해 주세요." };
  const store = talkStore();
  if (!store) return { error: "저장소가 연결되지 않았습니다." };
  if ((target !== "post" && target !== "reply") || (status !== "public" && status !== "hidden") || !idOk(id)) return { error: "알 수 없는 요청입니다." };
  try {
    if (target === "post") await store.setPostStatus(id, status);
    else {
      const row = await store.reply(id);
      if (!row || row.status === "gone") return { error: "지운 댓글입니다." };
      await store.setReplyStatus(id, status);
    }
    if (status === "public") await store.clearReports(target, id);
  } catch { return { error: "저장하지 못했습니다. 잠시 뒤 다시 해 주세요." }; }
  revalidatePath("/mentoring/site");
  return { ok: true, message: status === "public" ? "공개했습니다." : "숨겼습니다." };
}
