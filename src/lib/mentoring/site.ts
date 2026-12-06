import { headers } from "next/headers";
import { revalidatePath } from "next/cache";

/** 메일 링크에 쓸 사이트 주소. SITE_URL이 있으면 그것, 없으면 지금 요청의 주소 */
export async function siteUrl() {
  if (process.env.SITE_URL) return process.env.SITE_URL.replace(/\/$/, "");
  const h = await headers();
  const host = h.get("x-forwarded-host") ?? h.get("host") ?? "onairplanet.com";
  const proto = h.get("x-forwarded-proto") ?? (host.startsWith("localhost") ? "http" : "https");
  return `${proto}://${host}`;
}

/** 관리 화면과 멘토 시트를 새로 그리게 한다 */
export function revalidateMentoring() {
  revalidatePath("/mentoring/admin");
  revalidatePath("/mentoring/mentors/[slug]", "page");
}
