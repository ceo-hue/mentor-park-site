import type { MetadataRoute } from "next";
import { mentors } from "@/content/mentors";
import { site } from "@/lib/mentoring/mails/layout";

/** 검색 엔진에 알리는 공개 페이지 목록 (/sitemap.xml) */
export default function sitemap(): MetadataRoute.Sitemap {
  const base = site();
  const now = new Date();
  const page = (path: string, priority: number, changeFrequency: "weekly" | "monthly" = "weekly") => ({ url: `${base}${path}`, lastModified: now, changeFrequency, priority });
  return [
    page("", 1),
    page("/support", 0.9),
    page("/support/investors", 0.7),
    page("/events", 0.8),
    page("/events/learn", 0.7, "monthly"),
    page("/pmf", 0.8),
    page("/pmf/magazine", 0.6, "monthly"),
    ...["mentor", "pmf", "event", "project"].map((w) => page(`/universe/${w}`, 0.5, "monthly")),
    page("/mentoring/mentors", 0.9),
    ...mentors.flatMap((m) => [page(`/mentoring/mentors/${m.slug}`, 0.9), page(`/mentoring/mentors/${m.slug}/inquiry`, 0.6, "monthly")]),
    page("/mentoring/inquiry", 0.7, "monthly"),
    page("/mentoring/pmf", 0.6, "monthly"),
  ];
}
