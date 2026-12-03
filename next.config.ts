import type { NextConfig } from "next";
import { NON_PAGE_CONTENT_SECURITY_POLICY } from "./src/lib/security/csp";

// The Content-Security-Policy for pages is set per request in middleware.ts,
// because it carries a fresh script nonce (see src/lib/security/csp.ts).
// API routes don't render pages, so they get a fixed, deny-by-default policy.

const nextConfig: NextConfig = {
  // Next.js 16 blocks /_next assets when the browser host differs from the
  // hostname the dev server bound (localhost vs 127.0.0.1). Without this the
  // login page never hydrates and stays on "Loading sign-in options...".
  allowedDevOrigins: ['127.0.0.1', 'localhost'],

  // Enable standalone mode for Docker deployment
  output: 'standalone',
  
  // Optimize for production
  poweredByHeader: false,
  
  // Enable compression
  compress: true,
  
  async headers() {
    return [
      {
        source: '/api/:path*',
        headers: [
          { key: 'Content-Security-Policy', value: NON_PAGE_CONTENT_SECURITY_POLICY },
        ],
      },
      {
        // Apply security headers to all routes
        source: '/:path*',
        headers: [
          {
            key: 'X-DNS-Prefetch-Control',
            value: 'on'
          },
          {
            key: 'Strict-Transport-Security',
            value: 'max-age=63072000; includeSubDomains; preload'
          },
          {
            key: 'X-Frame-Options',
            value: 'SAMEORIGIN'
          },
          {
            key: 'X-Content-Type-Options',
            value: 'nosniff'
          },
          {
            key: 'X-XSS-Protection',
            value: '1; mode=block'
          },
          {
            key: 'Referrer-Policy',
            value: 'strict-origin-when-cross-origin'
          },
          {
            key: 'Permissions-Policy',
            value: 'camera=(), microphone=(), geolocation=()'
          }
        ],
      },
      // A share URL carries its secret, so it must not leak through a
      // referrer, a search index, or a shared cache.
      ...['/share/:path*', '/api/share/:path*'].map((source) => ({
        source,
        headers: [
          { key: 'Referrer-Policy', value: 'no-referrer' },
          { key: 'X-Robots-Tag', value: 'noindex, nofollow' },
          { key: 'Cache-Control', value: 'no-store' },
        ],
      })),
    ];
  },
};

export default nextConfig;
