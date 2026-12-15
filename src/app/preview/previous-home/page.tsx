import type { Metadata } from "next";
import { notFound } from "next/navigation";
import MotionSite from "@/motion/MotionSite";

export const metadata: Metadata = {
  title: "온에어플래닛 · 이전 홈",
  robots: { index: false, follow: false },
};

export default function PreviousHome() {
  if (process.env.NODE_ENV !== "development") notFound();
  return <MotionSite />;
}
