import type { NextConfig } from "next";

const nextConfig: NextConfig = {
  // Local dev runs on photos.localtest.me so the clang-auth cookie
  // (Domain=.localtest.me) reaches it; allow HMR from that host.
  allowedDevOrigins: ["photos.localtest.me"],

  async redirects() {
    return [
      {
        // The old production alias. Keeps bookmarks and already-shared album
        // links working (path and query string are preserved). Matches only
        // this host, so preview deployments are unaffected.
        source: "/:path*",
        has: [{ type: "host", value: "clang-photo-manager.vercel.app" }],
        destination: "https://photos.clintonlangosch.com/:path*",
        permanent: true,
      },
    ];
  },
};

export default nextConfig;
