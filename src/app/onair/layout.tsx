import { MentoringShell } from "@/app/mentoring/MentoringShell";

/** ON AIR 광장: 예전 멘토 보기 화면과 같은 밝은 틀 */
export default function OnAirLayout({ children }: { children: React.ReactNode }) {
  return <MentoringShell>{children}</MentoringShell>;
}
