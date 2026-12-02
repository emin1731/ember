import path from 'node:path';
import type { NextConfig } from 'next';

const nextConfig: NextConfig = {
  output: 'standalone',
  // The workspace root, so the standalone build includes @ember/shared.
  outputFileTracingRoot: path.resolve(process.cwd(), '../..'),
  poweredByHeader: false,
  reactStrictMode: true,
  async rewrites() {
    // Development only: in production Caddy routes /api/* to the API container.
    if (process.env.NODE_ENV !== 'development') return [];
    const apiUrl = process.env.API_DEV_URL ?? 'http://localhost:8080';
    return [{ source: '/api/:path*', destination: `${apiUrl}/api/:path*` }];
  },
};

export default nextConfig;
