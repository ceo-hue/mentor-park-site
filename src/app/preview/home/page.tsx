import type { Metadata } from "next";
import { notFound } from "next/navigation";
import { ScrollUnlock } from "@/app/mentoring/ScrollUnlock";
import OrbitHero from "@/motion/orbit/OrbitHero";

export const metadata: Metadata = {
  title: "온에어플래닛 · 홈 디자인 미리보기",
  robots: { index: false, follow: false },
};

export default function PreviewPage() {
  if (process.env.NODE_ENV !== "development") notFound();
  return <main><ScrollUnlock /><OrbitHero preview /></main>;
}
