import type { NextConfig } from "next";

const nextConfig: NextConfig = {
  transpilePackages: ["@quantify/contracts"],
  output: "standalone",
  poweredByHeader: false,
  // scripts/build.sh builds into .next-staging and swaps it in, so the running
  // server never sees a half-written build.
  distDir: process.env.NEXT_DIST_DIR || ".next",
  experimental: {
    esmExternals: true,
  },
  async headers() {
    return [
      {
        source: "/(.*)",
        headers: [
          { key: "X-Content-Type-Options", value: "nosniff" },
          { key: "X-Frame-Options", value: "DENY" },
          { key: "Referrer-Policy", value: "strict-origin-when-cross-origin" },
          {
            key: "Permissions-Policy",
            value: "camera=(), microphone=(), geolocation=()",
          },
          {
            key: "Content-Security-Policy",
            value:
              "default-src 'self'; script-src 'self' 'unsafe-inline'; style-src 'self' 'unsafe-inline'; img-src 'self' data:; font-src 'self'; connect-src 'self' http://localhost:3001 https:; frame-ancestors 'none'; base-uri 'self'; form-action 'self'",
          },
        ],
      },
    ];
  },
};

export default nextConfig;
