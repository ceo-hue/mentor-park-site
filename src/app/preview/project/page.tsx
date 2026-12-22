import type { Metadata } from "next";
import { notFound } from "next/navigation";
import Project from "@/app/universe/project-design/Project";

export const metadata: Metadata = {
  title: "온에어플래닛 · 사업개발 프로젝트 미리보기",
  robots: { index: false, follow: false },
};

export default function Page() {
  if (process.env.NODE_ENV !== "development") notFound();
  return <Project />;
}
