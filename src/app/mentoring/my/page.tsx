import { myHref } from "@/lib/mentoring/return-path";
import { redirect } from "next/navigation";
import { currentMember } from "@/lib/mentoring/member";

export const dynamic = "force-dynamic";

/** MY: 로그인했으면 광장의 MY로, 아니면 로그인으로 */
export default async function MyWorkspace() {
  const member = await currentMember();
  redirect(member ? myHref : "/mentoring/login");
}
