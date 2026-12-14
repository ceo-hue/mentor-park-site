import { getStore } from "@/lib/mentoring/store";
import { SLUG_PATTERN } from "@/lib/site/custom-events";
import { posterKey } from "@/lib/site/overrides";

/** 사이트 관리에서 올린 행사 포스터. 주소 끝의 ?v=가 올릴 때마다 바뀌니 오래 기억해도 된다 */
export async function GET(_request: Request, { params }: { params: Promise<{ slug: string }> }) {
  const { slug } = await params;
  if (!SLUG_PATTERN.test(slug)) return new Response("Not found", { status: 404 });
  const data = await getStore()?.getSiteOverride("event", posterKey(slug)).catch(() => null);
  const image = data?.image;
  if (!image?.data) return new Response("Not found", { status: 404 });
  return new Response(Buffer.from(image.data, "base64"), {
    headers: { "Content-Type": image.mime, "Cache-Control": "public, max-age=31536000, immutable", "X-Content-Type-Options": "nosniff" },
  });
}
