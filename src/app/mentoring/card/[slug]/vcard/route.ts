import { findMentor } from "@/content/mentors";
import { mentorPageClosed } from "@/lib/site/mentor-closed";
import { cardOf, vcardOf } from "@/lib/mentoring/card";
import { siteUrl } from "@/lib/mentoring/site";
import { mentorsReady } from "@/lib/mentoring/store";

/** 디지털 명함 → 휴대폰 '연락처에 저장' (vCard). 아이폰은 받으면 바로 '연락처 추가' 창이 뜬다 */
export async function GET(_request: Request, { params }: { params: Promise<{ slug: string }> }) {
  await mentorsReady();
  const m = findMentor((await params).slug);
  if (!m || (await mentorPageClosed(m.slug))) return new Response("Not found", { status: 404 });
  const card = cardOf(m);
  return new Response(vcardOf(card, await siteUrl()), {
    headers: {
      "Content-Type": "text/vcard; charset=utf-8",
      "Content-Disposition": `attachment; filename="contact.vcf"; filename*=UTF-8''${encodeURIComponent(`${card.name}.vcf`)}`,
      "Cache-Control": "public, max-age=300",
    },
  });
}
