import { redirect } from "next/navigation";
import { findMentor } from "@/content/mentors";
import { mentorSheetPath } from "@/lib/mentoring/access";

/** 예전 일정 예약 주소. 일반 일정은 멘토 전용이 되었으므로 멘토 프로필로 보낸다 (옛 링크 호환) */
export default async function OldSchedulePage({ searchParams }: { searchParams: Promise<{ mentor?: string | string[] }> }) {
  const { mentor } = await searchParams;
  const m = findMentor(typeof mentor === "string" ? mentor : undefined);
  redirect(m ? mentorSheetPath(m.slug) : "/mentoring/mentors");
}
