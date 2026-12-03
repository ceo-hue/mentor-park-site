import { findMentor, mentors } from "@/content/mentors";
import { offerDocument } from "@/lib/mentoring/offerDoc";
import { getStore } from "@/lib/mentoring/store";

export const dynamic = "force-dynamic";

/** 제안서 문서: 토큰을 아는 사람만 본다 (검색 제외). 탭 = 제안 내용 + 멘토 프로필들 */
export async function GET(_req: Request, { params }: { params: Promise<{ token: string }> }) {
  const { token } = await params;
  const store = getStore();
  const offer = /^[A-Za-z0-9_-]{16,64}$/.test(token) && store ? await store.getOfferByToken(token).catch(() => null) : null;
  const owner = offer ? findMentor(offer.mentor) : null;
  if (!offer || !owner) return new Response("제안서를 찾을 수 없습니다.", { status: 404, headers: { "Content-Type": "text/plain; charset=utf-8" } });
  const profiles = (offer.profiles ?? []).map((slug) => mentors.find((m) => m.slug === slug)).filter((m): m is NonNullable<typeof m> => Boolean(m));
  return new Response(offerDocument(offer, owner, profiles), {
    headers: {
      "Content-Type": "text/html; charset=utf-8",
      "Cache-Control": "private, no-store",
      "X-Robots-Tag": "noindex, nofollow",
      "Referrer-Policy": "no-referrer",
    },
  });
}
