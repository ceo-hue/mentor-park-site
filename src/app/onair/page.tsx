import type { Metadata } from "next";
import { plaza } from "@/lib/site/onair";
import Plaza from "./Plaza";

export const dynamic = "force-dynamic";

export const metadata: Metadata = {
  title: "ON AIR 광장 | 온에어플래닛",
  description: "창업 행사와 멘토링, 접수 중인 정부지원사업을 찾고 PMF 진단과 실무 자료를 이용하세요.",
  alternates: { canonical: "/onair" },
  openGraph: { title: "ON AIR 광장 | 온에어플래닛", url: "/onair" },
};

export default async function OnAirPage() {
  return <Plaza data={await plaza()} />;
}
