import { findMentor } from "@/content/mentors";
import { getStore } from "@/lib/mentoring/store";
import { channelImageKey } from "@/lib/site/overrides";

/** 멘토 채널 배경 그림. 주소 끝의 ?v=가 올릴 때마다 바뀌니 오래 기억해도 된다 */
export async function GET(_request: Request, { params }: { params: Promise<{ slug: string }> }) {
  const { slug } = await params;
  if (!findMentor(slug)) return new Response("Not found", { status: 404 });
  const data = await getStore()?.getSiteOverride("mentor", channelImageKey(slug)).catch(() => null);
  const image = data?.image;
  if (!image?.data) return new Response("Not found", { status: 404 });
  return new Response(Buffer.from(image.data, "base64"), {
    headers: { "Content-Type": image.mime, "Cache-Control": "public, max-age=31536000, immutable", "X-Content-Type-Options": "nosniff" },
  });
}
