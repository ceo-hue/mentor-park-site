import { findMentor } from "@/content/mentors";
import { getStore } from "@/lib/mentoring/store";

/** 관리 화면에서 올린 멘토 사진. 없으면 기본 사진으로 보낸다. 주소의 ?v= 가 바뀌면 새 사진이므로 오래 저장해도 된다 */
export async function GET(request: Request, { params }: { params: Promise<{ slug: string }> }) {
  const { slug } = await params;
  const m = findMentor(slug);
  if (!m) return new Response("Not found", { status: 404 });
  const store = getStore();
  const photo = store ? await store.getProfilePhoto(slug).catch(() => null) : null;
  const match = photo?.match(/^data:(image\/(?:jpeg|png|webp));base64,(.+)$/);
  if (!match) return Response.redirect(new URL("/mentoring/photo.jpg", request.url), 302);
  return new Response(Buffer.from(match[2], "base64"), {
    headers: { "Content-Type": match[1], "Cache-Control": "public, max-age=31536000, immutable" },
  });
}
