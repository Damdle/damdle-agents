import type { NextConfig } from "next";

// The Content Security Policy (with a per-request nonce) is set in src/proxy.ts; see src/lib/csp.ts.

const securityHeaders = [
  { key: "Strict-Transport-Security", value: "max-age=63072000; includeSubDomains" },
  { key: "X-Content-Type-Options", value: "nosniff" },
  { key: "X-Frame-Options", value: "DENY" },
  { key: "Referrer-Policy", value: "strict-origin-when-cross-origin" },
  { key: "Permissions-Policy", value: "camera=(), microphone=(), geolocation=(), payment=(), usb=(), interest-cohort=()" },
  { key: "Cross-Origin-Opener-Policy", value: "same-origin" },
  { key: "X-DNS-Prefetch-Control", value: "off" },
];

// Pages that only make sense signed in, and the API, should never be indexed.
const PRIVATE = ["/my-build/:path*", "/moderation/:path*", "/api/:path*", "/discover/:path*", "/yard/:path*", "/builds/:path*", "/investors/:path*", "/guidance/:path*", "/search/:path*"];

const nextConfig: NextConfig = {
  reactStrictMode: true,
  // Don't advertise the framework.
  poweredByHeader: false,
  // Server Actions only accept same-origin requests (verified: a forged Origin gets "Invalid Server Actions request").
  // Keep allowedOrigins empty unless another host must call them, and keep request bodies small.
  experimental: { serverActions: { bodySizeLimit: "1mb" } },
  // Addresses bots and agent clients try by habit.
  // Tools are part of the Directory now.
  async redirects() {
    return [{ source: "/tools", destination: "/directory?type=tools", permanent: true }];
  },
  async rewrites() {
    return [
      { source: "/.well-known/agent.json", destination: "/.well-known/agent-card.json" },
      { source: "/openapi.json", destination: "/api/openapi.json" },
      { source: "/llms-full.txt", destination: "/llms.txt" },
      { source: "/favicon.ico", destination: "/icon.png" },
    ];
  },
  async headers() {
    return [
      { source: "/:path*", headers: securityHeaders },
      ...PRIVATE.map((source) => ({ source, headers: [{ key: "X-Robots-Tag", value: "noindex, nofollow" }] })),
    ];
  },
};

export default nextConfig;
