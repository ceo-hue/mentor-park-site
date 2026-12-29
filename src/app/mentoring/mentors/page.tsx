import { redirect } from "next/navigation";

/** 멘토 목록은 ON AIR 광장의 멘토단으로 옮겼다 (지금 열린 행사와 함께 보인다) */
export default function MentorsPage() {
  redirect("/?tab=mentor");
}
