import type { MetadataRoute } from "next";
import { mentors } from "@/content/mentors";
import { eventPath, todayKST } from "@/content/events";
import { site } from "@/lib/mentoring/mails/layout";
import { mentorsReady } from "@/lib/mentoring/store";
import { allEvents } from "@/lib/site/custom-events";
import { eventHidden, mentorHidden } from "@/lib/site/overrides";
import { siteSettings } from "@/lib/site/settings";
import { supportCatalog } from "@/lib/support/catalog-server";
import { publicPosts } from "@/lib/talk/listed";
import investors from "../../public/support/investors.json";
import { firmPath, noticePath, postPath } from "./onair/names";
import { foldSeries, getStatus, inPlaza, koreaMinute } from "./support/catalog";
import { agencyPrograms } from "./support/investors/agencyPrograms";

// 공고는 매일 열리고 닫힌다. 한 시간마다 새로 만든다
export const revalidate = 3600;

/** 검색 엔진에 알리는 공개 페이지 목록 (/sitemap.xml). 화면에서 숨긴 것과 접수가 끝난 공고는 넣지 않는다 */
export default async function sitemap(): Promise<MetadataRoute.Sitemap> {
  const [, settings, { programs }, posts] = await Promise.all([mentorsReady(), siteSettings(), supportCatalog(), publicPosts()]);
  const minute = koreaMinute(), today = todayKST();
  const day = (v?: string) => v && /^\d{8}/.test(v) ? `${v.slice(0, 4)}-${v.slice(4, 6)}-${v.slice(6, 8)}` : undefined;
  const page = (path: string, lastModified?: string | Date) => ({ url: site() + path.replaceAll("&", "&amp;"), ...(lastModified ? { lastModified } : {}) });
  const open = foldSeries(programs.filter(p => inPlaza(p, minute)).map(p => ({ ...p, status: getStatus(p, minute) })));
  const running = agencyPrograms(investors.firms, programs, minute);
  return [
    page("", today), page("/?tab=support", today),
    ...["/?tab=support&group=investors", "/?tab=support&group=spaces", "/?tab=event", "/?tab=talk", "/?tab=mentor"].map(path => page(path)),
    ...open.map(p => page(noticePath(p.id), day(p.start))),
    ...allEvents(settings).filter(e => !eventHidden(e.slug, settings)).map(e => page(eventPath(e.slug))),
    ...mentors.filter(m => !mentorHidden(m.slug, settings)).map(m => page("/mentoring/mentors/" + m.slug)),
    // 프로그램을 운영하는 투자사만. 나머지는 투자사 목록에서 찾는다
    ...investors.firms.filter(f => running[f.name]?.length).map(f => page(firmPath(f.id))),
    ...posts.map(p => page(postPath(p.id), new Date(p.edited ?? p.at))),
    page("/mentoring/inquiry"), page("/universe/project"), page("/terms"), page("/privacy"),
  ];
}
