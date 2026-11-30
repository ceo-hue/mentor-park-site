import { redirect } from "next/navigation";

/** 멘토링 메뉴의 첫 화면은 멘토 소개 */
export default function MentoringIndex() {
  redirect("/mentoring/mentors");
}
