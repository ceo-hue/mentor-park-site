import { redirect } from "next/navigation";
import { eventPath } from "@/content/events";

/** 예전 행사 주소 → 행사 전용 주소 (/events/...) */
export default async function OldEventLink({ params }: { params: Promise<{ slug: string }> }) {
  redirect(eventPath((await params).slug));
}
