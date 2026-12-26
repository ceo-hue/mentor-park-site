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
    "/mentoring/site/design/map": ["./assets/design-preview/map.html"],
    "/mentoring/site/design/home": ["./assets/design-preview/home.html"],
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
      // 새 디자인 시안의 사진과 영상: 이름에 내용 표시가 붙어 있어 오래 두고 쓴다. 검색에는 나오지 않게
      { source: "/design-preview/:path*", headers: [{ key: "X-Robots-Tag", value: "noindex, nofollow" }, { key: "Cache-Control", value: "public, max-age=31536000, immutable" }] },
    ];
  },
  // 메뉴 4개(지원사업 · 멘토링 · 행사·교육 · PMF 참여)에 맞춰 옮긴 주소. 예전 링크도 새 주소로 간다
  async redirects() {
    return [
      { source: "/support/events", destination: "/events", permanent: true },
      { source: "/guides", destination: "/onair", permanent: true },
      { source: "/events/learn", destination: "/onair?tab=event", permanent: true },
      { source: "/guides/pmf", destination: "/onair?tab=pmf", permanent: true },
      { source: "/pmf", destination: "/onair?tab=pmf", permanent: false },
      { source: "/pmf/magazine", destination: "/onair?tab=pmf", permanent: true },
      { source: "/mentoring/pmf/:path*", destination: "/onair?tab=pmf", permanent: false },
      { source: "/mentoring/pmf", destination: "/onair?tab=pmf", permanent: false },
    ];
  },
};

export default nextConfig;
