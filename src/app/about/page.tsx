import type { Metadata } from "next";
import MotionSite from "@/motion/MotionSite";
import OrbitSite from "@/motion/orbit/OrbitSite";

export const metadata: Metadata = {
  title: "온에어플래닛 소개",
  alternates: { canonical: "/about" },
  openGraph: { title: "온에어플래닛 소개", url: "/about" },
};

// Set to false to restore the previous home, including its original intro.
const useOrbitHome = true;

/** 브랜드 소개. 첫 주소는 광장(app/page.tsx)이다 */
export default function About() {
  return useOrbitHome ? <OrbitSite /> : <MotionSite />;
}
