import type { Metadata } from "next";
import { notFound } from "next/navigation";
import OrbitSite from "@/motion/orbit/OrbitSite";

export const metadata: Metadata = {
  title: "온에어플래닛 · 프로젝트로 이어지는 홈 여정 미리보기",
  robots: { index: false, follow: false },
};

export default function Page() {
  if (process.env.NODE_ENV !== "development") notFound();
  return <OrbitSite />;
}
