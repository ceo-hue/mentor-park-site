import type { Metadata } from "next";
import { ScrollUnlock } from "@/app/mentoring/ScrollUnlock";
import { plaza } from "@/lib/site/onair";
import Plaza from "./onair/Plaza";
import { examples } from "./onair/talk-examples";
import investors from "../../public/support/investors.json";

export const dynamic = "force-dynamic";

const title = "온에어플래닛 | 지원사업 · 프로그램 · 커뮤니티 · 멘토";

export const metadata: Metadata = {
  title,
  description: "접수 중인 정부지원사업과 창업 프로그램, 창업자 커뮤니티, 분야별 멘토를 한곳에 모은 온에어플래닛 광장입니다.",
  alternates: { canonical: "/" },
  openGraph: { title, url: "/" },
};

/** 첫 주소: ON AIR 광장. 기존 홈은 사이트 관리의 개발 페이지 */
export default async function Home() {
  return <><ScrollUnlock /><Plaza data={await plaza()} investorCount={investors.firms.length}
    samples={process.env.NODE_ENV === "production" ? undefined : examples} /></>;
}
