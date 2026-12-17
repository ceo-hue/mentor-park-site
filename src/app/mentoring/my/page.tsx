import { redirect } from "next/navigation";
import { currentMember } from "@/lib/mentoring/member";

export const dynamic = "force-dynamic";

/** 내 워크스페이스: 로그인한 역할의 화면으로, 아니면 로그인으로 */
export default async function MyWorkspace() {
  const member = await currentMember();
  redirect(member?.home ?? "/mentoring/login");
}
