import type { Metadata } from "next";
import MotionSite from "@/motion/MotionSite";

export const metadata: Metadata = { alternates: { canonical: "/" } };

export default function Home() {
  return <MotionSite />;
}
