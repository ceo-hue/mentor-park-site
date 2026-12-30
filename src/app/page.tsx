import type { Metadata } from "next";
import { brand, share } from "@/content/site";
import { ScrollUnlock } from "@/app/mentoring/ScrollUnlock";
import { plaza } from "@/lib/site/onair";
import Plaza from "./onair/Plaza";
import { examples } from "./onair/talk-examples";
import investors from "../../public/support/investors.json";

export const dynamic = "force-dynamic";

const title = `${brand.nameKo} | ${brand.creed}`;

export const metadata: Metadata = {
  title,
  description: "접수 중인 정부지원사업과 창업 프로그램, 창업자 커뮤니티, 분야별 멘토를 한곳에 모은 온에어플래닛 광장입니다.",
  alternates: { canonical: "/" },
  openGraph: { ...share, url: "/" },
  twitter: { card: "summary_large_image", ...share },
};

/** 첫 주소: ON AIR 광장. 기존 홈은 사이트 관리의 개발 페이지 */
export default async function Home() {
  return <><ScrollUnlock /><Plaza data={await plaza()} investorCount={investors.firms.length}
    samples={process.env.NODE_ENV === "production" ? undefined : examples} /></>;
}
