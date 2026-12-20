import type { NextConfig } from 'next';

/**
 * Static export: `next build` writes plain HTML/JS/CSS to `out/`, which any static web server
 * can serve. No server features (rewrites, headers, image optimisation) are used.
 */
const nextConfig: NextConfig = {
  output: 'export',
  // imprint/index.html instead of imprint.html: works on any static web server without rewrites.
  trailingSlash: true,
  images: { unoptimized: true },
  reactStrictMode: true,
  poweredByHeader: false,
};

export default nextConfig;
