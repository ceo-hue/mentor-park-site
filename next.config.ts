import type { NextConfig } from "next";

const nextConfig: NextConfig = {
  reactStrictMode: true,
  experimental: {
    // 관리 화면 탭은 마우스를 올리면 미리 받아 둔다. 미리 받은 화면은 30초(최소값)만 써서 오래된 내용이 보이지 않게
    staleTimes: { static: 30 },
    // 위 '마우스를 올리면 미리 받기'(Link의 unstable_dynamicOnHover)를 켜는 스위치. 그 표시를 단 링크에만 적용된다
    dynamicOnHover: true,
  },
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
      { source: "/mentoring/site", headers: privatePage },
      { source: "/mentoring/site/:path*", headers: privatePage },
    ];
  },
};

export default nextConfig;
