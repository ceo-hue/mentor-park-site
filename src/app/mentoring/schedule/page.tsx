import { redirect } from "next/navigation";
import { findMentor } from "@/content/mentors";
import { mentorSheetPath } from "@/lib/mentoring/access";

/** 예전 일정 예약 주소. 멘토 창의 멘토링 일정 시트로 보낸다 (옛 링크·메일 호환) */
export default async function OldSchedulePage({ searchParams }: { searchParams: Promise<{ mentor?: string | string[] }> }) {
  const { mentor } = await searchParams;
  const m = findMentor(typeof mentor === "string" ? mentor : undefined);
  redirect(m ? mentorSheetPath(m.slug, "schedule") : "/mentoring/mentors");
}
