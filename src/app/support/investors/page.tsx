import type { Metadata } from "next";
import { ScrollUnlock } from "@/app/mentoring/ScrollUnlock";
import Investors from "./Investors";

const title = "투자자 찾기 | 온에어플래닛 Support Brain";
const description = "액셀러레이터, TIPS 운영사, 벤처캐피탈 900여 곳을 분야와 지역으로 찾아보세요. 창업진흥원과 한국벤처투자의 공개 자료를 기준으로 합니다.";

export const metadata: Metadata = {
  title, description,
  alternates: { canonical: "/support/investors" },
  openGraph: { title, description, url: "/support/investors" },
  twitter: { card: "summary_large_image", title, description },
};

export default function InvestorsPage() {
  return (
    <>
      <ScrollUnlock />
      <Investors />
    </>
  );
}
