import type { NextConfig } from "next";

const nextConfig: NextConfig = {
  reactStrictMode: true,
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
