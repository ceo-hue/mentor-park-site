import { notFound, redirect } from "next/navigation";
import { eventPath, findEvent } from "@/content/events";

/** 짧은 행사 주소 (포스터 QR용): /events/restartup-hansung → 행사 페이지 */
export default async function ShortEventLink({ params }: { params: Promise<{ slug: string }> }) {
  const e = findEvent((await params).slug);
  if (!e) notFound();
  redirect(eventPath(e.slug));
}
