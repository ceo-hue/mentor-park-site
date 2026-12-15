import type { Metadata } from "next";
import MotionSite from "@/motion/MotionSite";
import OrbitSite from "@/motion/orbit/OrbitSite";

export const metadata: Metadata = { alternates: { canonical: "/" } };

// Set to false to restore the previous home, including its original intro.
const useOrbitHome = true;

export default function Home() {
  return useOrbitHome ? <OrbitSite /> : <MotionSite />;
}
