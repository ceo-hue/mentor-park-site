import { findMentor } from "@/content/mentors";
import { calendarFeed, sameCalendarKey } from "@/lib/mentoring/calendar";
import { siteUrl } from "@/lib/mentoring/site";
import { getStore } from "@/lib/mentoring/store";

/**
 * 캘린더 구독 주소: /mentoring/calendar/{멘토}/{비밀 열쇠}.ics
 * 아이폰·구글 캘린더가 주기적으로 받아 간다. 열쇠가 맞지 않으면 (끄거나 새로 만들었으면) 404
 */
export const dynamic = "force-dynamic";

const notFound = () => new Response("Not found", { status: 404, headers: { "Cache-Control": "no-store", "X-Robots-Tag": "noindex" } });

export async function GET(_request: Request, { params }: { params: Promise<{ mentor: string; file: string }> }) {
  const { mentor: slug, file } = await params;
  const mentor = findMentor(slug);
  const store = getStore();
  if (!mentor || !store || !file.endsWith(".ics")) return notFound();
  const stored = await store.getCalendarKey(mentor.slug).catch(() => null);
  if (!sameCalendarKey(file.slice(0, -4), stored)) return notFound();

  const [bookings, projects, groupSignups, personal, site] = await Promise.all([
    store.listBookings(mentor.slug),
    store.listProjects(mentor.slug),
    store.listGroupSignups(mentor.slug).catch(() => []),
    store.listPersonalEvents(mentor.slug).catch(() => []),
    siteUrl(),
  ]);
  const body = calendarFeed({ mentor: mentor.slug, mentorName: mentor.name, site, bookings, projects, groupSignups, personal, now: new Date() });
  return new Response(body, {
    headers: {
      "Content-Type": "text/calendar; charset=utf-8",
      "Content-Disposition": `inline; filename="onairplanet-mentoring.ics"`,
      "Cache-Control": "private, no-store",
      "X-Robots-Tag": "noindex",
    },
  });
}
