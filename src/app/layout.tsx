import type { Metadata, Viewport } from "next";
import { Anton, IBM_Plex_Mono } from "next/font/google";
import { brand, share } from "@/content/site";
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

const title = `${brand.nameKo} | ${brand.creed}`;
const description =
  "온에어플래닛(ONAIR PLANET)은 스타트업의 시작을 돕는 파트너입니다. 정부지원사업과 투자자 찾기, 멘토단 멘토링, 행사·교육·멘토링이 담긴 창업 프로그램, 창업자 커뮤니티를 한곳에서 제공합니다.";

export const metadata: Metadata = {
  metadataBase: siteUrl,
  title,
  description,
  openGraph: { ...share, siteName: brand.nameKo, locale: "ko_KR", type: "website" },
  twitter: { card: "summary_large_image", ...share },
  // 구글 서치콘솔과 네이버 서치어드바이저의 사이트 소유 확인
  verification: { google: "uqO634IBxFt_t8iAlmI1cJrnwjcN1GxoF2l8df-iIXg", other: { "naver-site-verification": "63ff29c76cb80770487ae83ff103b0e83e1a2ee2" } },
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
