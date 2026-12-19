import type { NextConfig } from 'next';

/**
 * Static export: `next build` writes plain HTML/JS/CSS to `out/`, which any static web server
 * can serve. No server features (rewrites, headers, image optimisation) are used.
 */
const nextConfig: NextConfig = {
  output: 'export',
  images: { unoptimized: true },
  reactStrictMode: true,
  poweredByHeader: false,
};

export default nextConfig;
