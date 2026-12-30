import type { Metadata } from "next";
import { redirect } from "next/navigation";
import { ScrollUnlock } from "@/app/mentoring/ScrollUnlock";
import { shareImage } from "@/content/site";
import { noticePath } from "@/app/onair/names";
import SupportBrain from "./SupportBrain";

const title = "정부지원사업 찾기 | 온에어플래닛 Support Brain";
const description = "창업 단계와 지역을 선택하고 시제품 제작, 입주 공간, 사업화 자금 등 필요한 지원사업을 전국 지도에서 찾아보세요.";

type Props = { searchParams: Promise<{ view?: string | string[]; notice?: string | string[] }> };

// 같은 공고를 광장의 지원사업에서도 보인다. 검색에는 광장의 주소 하나로 싣는다
export async function generateMetadata({ searchParams }: Props): Promise<Metadata> {
  const { notice } = await searchParams;
  return {
    title, description,
    alternates: { canonical: typeof notice === "string" && /^\d+$/.test(notice) ? noticePath(notice) : "/?tab=support" },
    openGraph: { title, description, url: "/support", images: [shareImage] },
    twitter: { card: "summary_large_image", title, description },
  };
}

// Keep bookmarks made before the map had its own route.
export default async function SupportPage({ searchParams }: Props) {
  if ((await searchParams).view === "universe") redirect("/");
  return (
    <>
      <ScrollUnlock />
      <SupportBrain />
    </>
  );
}
