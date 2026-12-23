import type { Metadata } from "next";
import { plaza } from "@/lib/site/onair";
import Plaza from "./Plaza";
import investors from "../../../public/support/investors.json";

export const dynamic = "force-dynamic";

export const metadata: Metadata = {
  title: "ON AIR 광장 | 온에어플래닛",
  description: "창업 행사와 멘토링, 접수 중인 정부지원사업, PMF 진단을 한곳에 모은 온에어플래닛 광장입니다.",
  alternates: { canonical: "/onair" },
  openGraph: { title: "ON AIR 광장 | 온에어플래닛", url: "/onair" },
};

export default async function OnAirPage() {
  return <Plaza data={await plaza()} investorCount={investors.firms.length} />;
}
