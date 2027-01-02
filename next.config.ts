import type { NextConfig } from "next";

const documentRuntime = [
  "./scripts/grant-pages.mjs", "./assets/fonts/Pretendard-Regular.ttf",
  "./node_modules/@rhwp/core/**", "./node_modules/pdfjs-dist/legacy/build/*.mjs",
  "./node_modules/pdfjs-dist/package.json", "./node_modules/pdfjs-dist/cmaps/**",
  "./node_modules/pdfjs-dist/standard_fonts/**", "./node_modules/pdfjs-dist/wasm/**",
  "./node_modules/@napi-rs/canvas/**", "./node_modules/@napi-rs/canvas-linux-x64-gnu/**",
];

/** 멘토 프로필 PDF에 쓰는 글꼴 · 로고 · 멘토 사진 */
const profilePdfFiles = ["./assets/fonts/**", "./public/brand/wordmark-en.svg", "./public/mentoring/photo.jpg", "./public/mentoring/mentors/*.jpg"];

const nextConfig: NextConfig = {
  reactStrictMode: true,
  // 자바스크립트를 실행하지 않는 AI 검색 로봇도 제목과 설명을 읽게, 늘 머리말에 담아 보낸다
  htmlLimitedBots: /.*/,
  serverExternalPackages: ["@rhwp/core", "pdfjs-dist", "@napi-rs/canvas"],
  experimental: {
    // 관리 화면 탭은 마우스를 올리면 미리 받아 둔다. 미리 받은 화면은 30초(최소값)만 써서 오래된 내용이 보이지 않게
    staleTimes: { static: 30 },
    // 위 '마우스를 올리면 미리 받기'(Link의 unstable_dynamicOnHover)를 켜는 스위치. 그 표시를 단 링크에만 적용된다
    dynamicOnHover: true,
  },
  // 프로필 PDF는 서버에서 글꼴·로고·기본 사진 파일을 읽는다
  outputFileTracingIncludes: {
    "/api/cron/support": documentRuntime,
    "/support/evidence/image": documentRuntime,
    "/mentoring/mentors/[slug]/pdf": profilePdfFiles,
    // 멘토 오피스에서 소개 메일을 보낼 때도 같은 프로필 PDF를 첨부한다
    "/mentoring/admin": profilePdfFiles,
    // 사이트 관리자만 보는 새 디자인 시안
    "/mentoring/site/design": ["./assets/design-preview/index.html"],
    "/mentoring/site/dive/*": ["./assets/dive-preview/**/*"],
  },
  // 응답에 'Next.js로 만듦' 표시를 붙이지 않는다
  poweredByHeader: false,
  async headers() {
    // 모든 화면의 기본 보안 머리말
    const security = [
      // 파일 종류를 속여 스크립트로 실행하지 못하게
      { key: "X-Content-Type-Options", value: "nosniff" },
      // 다른 사이트가 우리 화면을 몰래 띄워 클릭을 훔치지 못하게 (우리 사이트 안의 미리보기 틀은 된다)
      { key: "X-Frame-Options", value: "SAMEORIGIN" },
      { key: "Content-Security-Policy", value: "frame-ancestors 'self'; base-uri 'self'; object-src 'none'" },
      // 다른 사이트로 넘어갈 때 주소 전체(예: 예약 링크의 열쇠)를 넘기지 않는다
      { key: "Referrer-Policy", value: "strict-origin-when-cross-origin" },
      // 쓰지 않는 기기 기능은 막는다 (마이크는 나중 음성 기록을 위해 우리 사이트만 허용)
      { key: "Permissions-Policy", value: "camera=(), microphone=(self), geolocation=(), payment=(), usb=(), interest-cohort=()" },    ];
    const privatePage = [
      { key: "Referrer-Policy", value: "no-referrer" },
      { key: "X-Robots-Tag", value: "noindex, nofollow" },
      { key: "Cache-Control", value: "private, no-store" },
    ];
    return [
      { source: "/:path*", headers: security },
      // 아래 비공개 화면은 Referrer-Policy를 더 엄격하게 덮어쓴다 (뒤에 오는 값이 이긴다)
      { source: "/mentoring/materials/:path*", headers: privatePage },
      { source: "/mentoring/report/:path*", headers: privatePage },
      { source: "/mentoring/site", headers: privatePage },
      { source: "/mentoring/site/:path*", headers: privatePage },
      // 새 디자인 시안의 모형과 그림: 이름에 내용 표시가 붙어 있어 오래 두고 쓴다. 검색에는 나오지 않게
      { source: "/design-preview/:path*", headers: [{ key: "X-Robots-Tag", value: "noindex, nofollow" }, { key: "Cache-Control", value: "public, max-age=31536000, immutable" }] },
    ];
  },
  // 옮기거나 공개를 닫은 주소. 예전 링크도 광장으로 간다
  async redirects() {
    return [
      // 광장은 첫 주소로 옮겼다. 붙어 있던 탭과 글 번호는 그대로 따라간다
      { source: "/onair", destination: "/", permanent: false },
      { source: "/support/events", destination: "/events", permanent: true },
      { source: "/guides", destination: "/", permanent: true },
      { source: "/events/learn", destination: "/?tab=event", permanent: true },
      // 공개를 닫은 페이지. 화면은 사이트 관리의 '개발 페이지'에 남아 있다 (mentoring/site/old-pages.ts)
      ...["/about", "/classic", "/universe", "/universe/support", "/universe/pmf", "/guides/pmf", "/pmf/:path*", "/mentoring/pmf/:path*"]
        .map((source) => ({ source, destination: "/", permanent: false })),
      // 투자자 찾기는 광장의 투자사로 옮겼다. 투자사 번호와 유형, 지역은 그대로 따라간다
      { source: "/support/investors", destination: "/?tab=support&group=investors", permanent: true },
      // 예전 지원사업 찾기와 기관별 전체 공고. 공고 번호는 그대로 따라가 그 공고가 열린다
      ...["/support", "/support/semas", "/support/fanfandaero", "/support/kocca", "/support/msit"]
        .map((source) => ({ source, destination: "/?tab=support", permanent: true })),
      { source: "/support/spaces", destination: "/?tab=support&group=spaces", permanent: true },
      { source: "/universe/project", destination: "/mentoring/inquiry", permanent: true },
      { source: "/universe/mentor", destination: "/?tab=mentor", permanent: false },
      { source: "/universe/event", destination: "/?tab=event", permanent: false },
    ];
  },
};

export default nextConfig;
