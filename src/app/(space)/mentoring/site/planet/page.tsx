import type { Metadata } from "next";
import { redirect } from "next/navigation";
import { ScrollUnlock } from "@/app/mentoring/ScrollUnlock";
import Planet from "@/app/onair/planet/Planet";
import { examples } from "@/app/onair/talk-examples";
import { siteAdminAccess } from "@/lib/mentoring/auth";
import { plaza } from "@/lib/site/onair";

/**
 * 행성 디자인 (/mentoring/site/planet): 대표의 샘플을 뼈대로 다시 지은 광장. 사이트 관리의 '개발 페이지'에서 열고, 사이트 관리자만 볼 수 있다.
 * 자료는 지금 사이트의 것을 그대로 읽는다. 커뮤니티에는 모양을 볼 수 있게 "예시" 글을 함께 놓는다.
 */
export const dynamic = "force-dynamic";
export const metadata: Metadata = { title: "행성 디자인 | 사이트 관리", robots: { index: false, follow: false } };

export default async function PlanetDraft() {
  if (!(await siteAdminAccess())) redirect("/mentoring/site");
  return <><ScrollUnlock /><Planet data={await plaza()} samples={examples} /></>;
}
