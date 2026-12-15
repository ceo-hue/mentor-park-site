import type { Metadata } from "next";
import { notFound } from "next/navigation";
import OrbitFlight from "@/motion/orbit/scene-02/OrbitFlight";
import { ScrollUnlock } from "@/app/mentoring/ScrollUnlock";

export const metadata: Metadata = {
  title: "온에어플래닛 · SCENE 02 미리보기",
  robots: { index: false, follow: false },
};

export default function Page() {
  if (process.env.NODE_ENV !== "development") notFound();
  return <main><ScrollUnlock /><OrbitFlight rehearsal /></main>;
}
