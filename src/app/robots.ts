import type { MetadataRoute } from "next";
import { site } from "@/lib/mentoring/mails/layout";

/**
 * 검색 로봇 안내 (/robots.txt). 공개 페이지는 열어 두고,
 * 관리 화면과 링크로만 여는 비공개 페이지(보고서·자료·신청·수신거부 등)는 막는다.
 */
export default function robots(): MetadataRoute.Robots {
  return {
    rules: [
      {
      userAgent: "*",
      allow: "/",
      disallow: [
        "/api/",
        "/mentoring/admin",
        "/mentoring/site",
        "/mentoring/login",
        "/mentoring/company",
        "/mentoring/documents",
        "/mentoring/materials/",
        "/mentoring/report/",
        "/mentoring/request/",
        "/mentoring/unsubscribe/",
        "/mentoring/offer/",
        "/mentoring/pmf/",
      ],
      },
      // 학습용 수집 로봇은 막는다
      { userAgent: "GPTBot", disallow: "/" },
    ],
    sitemap: `${site()}/sitemap.xml`,
    host: site(),
  };
}
