// Security headers applied to every response.
// Note: Next.js 14 injects inline <script> for hydration and inline styles
// (next/font, styled components of libraries like recharts), so
// 'unsafe-inline' is required for script-src and style-src unless you adopt
// a nonce-based CSP. Everything else is locked to 'self'.
const csp = [
  "default-src 'self'",
  "script-src 'self' 'unsafe-inline'",
  "style-src 'self' 'unsafe-inline'",
  "img-src 'self' data:",
  // Call recordings play from short-lived presigned URLs (S3 / Telnyx storage).
  "media-src 'self' https://*.amazonaws.com https://*.telnyx.com",
  "font-src 'self' data:",
  "connect-src 'self'",
  "object-src 'none'",
  "base-uri 'self'",
  "form-action 'self'",
  "frame-ancestors 'none'",
].join("; ");

const securityHeaders = [
  { key: "Content-Security-Policy", value: csp },
  { key: "X-Content-Type-Options", value: "nosniff" },
  { key: "Referrer-Policy", value: "no-referrer" },
  { key: "X-Frame-Options", value: "DENY" },
  {
    key: "Permissions-Policy",
    value: "camera=(), microphone=(), geolocation=(), payment=(), usb=()",
  },
];

/** @type {import('next').NextConfig} */
const nextConfig = {
  // Optional subpath deployment, e.g. BASE_PATH=/monitor behind a reverse proxy.
  basePath: process.env.BASE_PATH || "",
  env: { NEXT_PUBLIC_BASE_PATH: process.env.BASE_PATH || "" },
  output: "standalone",
  eslint: { ignoreDuringBuilds: true },
  async headers() {
    return [
      {
        source: "/:path*",
        headers: securityHeaders,
      },
      {
        // HTML documents must never be cached: stale HTML pins stale JS.
        // Static assets under /_next/static are content-addressed and stay cacheable.
        source: "/((?!_next/).*)",
        headers: [{ key: "Cache-Control", value: "no-store, must-revalidate" }],
      },
    ];
  },
};

export default nextConfig;
