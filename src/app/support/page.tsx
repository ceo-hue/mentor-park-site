import type { Metadata } from "next";
import { ScrollUnlock } from "@/app/mentoring/ScrollUnlock";
import SupportBrain from "./SupportBrain";

const title = "정부지원사업 찾기 | 온에어플래닛 Support Brain";
const description = "창업 단계와 지역을 선택하고 시제품 제작, 입주 공간, 사업화 자금 등 필요한 지원사업을 연결망에서 찾아보세요.";

export const metadata: Metadata = {
  title, description,
  alternates: { canonical: "/support" },
  openGraph: { title, description, url: "/support" },
  twitter: { card: "summary_large_image", title, description },
};

export default function SupportPage() {
  return (
    <>
      <ScrollUnlock />
      <SupportBrain />
    </>
  );
}
