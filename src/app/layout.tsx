import type { Metadata, Viewport } from "next";
import { Anton, IBM_Plex_Mono } from "next/font/google";
import { brand } from "@/content/site";
import { siteUrl } from "@/lib/site-url";
import "./globals.css";
import { SiteBeacon } from "./SiteBeacon";
import { Stardust } from "@/components/ui/Stardust";
import RouteMotion from "./RouteMotion";

// 거대 디스플레이 타이포 (OFL)
const anton = Anton({ subsets: ["latin"], weight: "400", variable: "--font-anton", display: "swap" });
// UI 라벨용 모노 (OFL)
const plexMono = IBM_Plex_Mono({
  subsets: ["latin"],
  weight: ["400", "500"],
  variable: "--font-plex-mono",
  display: "swap",
});

const title = `${brand.nameKo} | 지원사업 · 멘토링 · 프로그램 · PMF 참여`;
const description =
  "온에어플래닛(ONAIR PLANET)은 스타트업의 시작을 돕는 파트너입니다. 정부지원사업과 투자자 찾기, 멘토단 멘토링, 행사·교육·멘토링이 담긴 창업 프로그램, PMF 참여를 한곳에서 제공합니다.";

export const metadata: Metadata = {
  metadataBase: siteUrl,
  title,
  description,
  openGraph: { title, description, siteName: brand.nameKo, locale: "ko_KR", type: "website" },
  twitter: { card: "summary_large_image", title, description },
  // 네이버 서치어드바이저 사이트 소유 확인
  verification: { other: { "naver-site-verification": "63ff29c76cb80770487ae83ff103b0e83e1a2ee2" } },
};

export const viewport: Viewport = {
  themeColor: "#eef3ff",
};

export default function RootLayout({ children }: { children: React.ReactNode }) {
  return (
    <html lang="ko" className={`${anton.variable} ${plexMono.variable} is-gated`}>
      <head>
        <link
          rel="stylesheet"
          crossOrigin="anonymous"
          href="https://cdn.jsdelivr.net/gh/orioncactus/pretendard@v1.3.9/dist/web/variable/pretendardvariable-dynamic-subset.min.css"
        />
      </head>
      <body className="antialiased">
        <RouteMotion>{children}</RouteMotion>
        <SiteBeacon />
        <Stardust />
      </body>
    </html>
  );
}
