import { findMentor } from "@/content/mentors";
import { getStore, mentorsReady } from "@/lib/mentoring/store";
import { site } from "@/lib/mentoring/mails/layout";
import { profilePdfName, renderProfilePdf } from "@/lib/mentoring/profilePdf";

/**
 * 멘토 프로필 PDF. 프로필 페이지와 같은 내용이라 누구나 받을 수 있다.
 * ?download=1 이면 바로 내려받고, 아니면 브라우저에서 연다.
 */
export const dynamic = "force-dynamic";
export const runtime = "nodejs";

export async function GET(request: Request, { params }: { params: Promise<{ slug: string }> }) {
  await mentorsReady();
  const m = findMentor((await params).slug);
  if (!m) return new Response("Not found", { status: 404 });
  const store = getStore();
  const storedPhoto = store ? await store.getProfilePhoto(m.slug).catch(() => null) : null;
  const pdf = await renderProfilePdf(m, { storedPhoto, site: site() });
  const name = profilePdfName(m);
  const mode = new URL(request.url).searchParams.get("download") ? "attachment" : "inline";
  return new Response(new Uint8Array(pdf), {
    headers: {
      "Content-Type": "application/pdf",
      "Content-Disposition": `${mode}; filename="mentor-profile.pdf"; filename*=UTF-8''${encodeURIComponent(name)}`,
      "Cache-Control": "no-store",
    },
  });
}
