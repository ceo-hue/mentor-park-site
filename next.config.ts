import type { NextConfig } from "next";

const nextConfig: NextConfig = {
  reactStrictMode: true,
  // 프로필 PDF는 서버에서 글꼴·로고·기본 사진 파일을 읽는다
  outputFileTracingIncludes: {
    "/mentoring/mentors/[slug]/pdf": ["./assets/fonts/**", "./public/brand/wordmark-en.svg", "./public/mentoring/photo.jpg"],
  },
  async headers() {
    const privatePage = [
      { key: "Referrer-Policy", value: "no-referrer" },
      { key: "X-Robots-Tag", value: "noindex, nofollow" },
      { key: "Cache-Control", value: "private, no-store" },
    ];
    return [
      { source: "/mentoring/materials/:path*", headers: privatePage },
      { source: "/mentoring/report/:path*", headers: privatePage },
    ];
  },
};

export default nextConfig;
