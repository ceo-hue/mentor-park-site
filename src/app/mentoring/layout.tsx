import type { Metadata } from "next";
import { brand } from "@/content/site";
import { MentoringShell } from "./MentoringShell";

export const metadata: Metadata = {
  title: `멘토링 예약 | ${brand.nameKo}`,
  description: "온에어플래닛 멘토 소개와 프로그램별 멘토링 일정 신청.",
};

export default function MentoringLayout({ children }: { children: React.ReactNode }) {
  return <MentoringShell>{children}</MentoringShell>;
}
