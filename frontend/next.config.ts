import type { NextConfig } from "next";

const nextConfig: NextConfig = {
  output: 'standalone',

  // Performance optimizations
  experimental: {
    optimizePackageImports: ['lucide-react'],
  },

  // Compression
  compress: true,

  // Image optimization
  images: {
    formats: ['image/avif', 'image/webp'],
  },

  // Bundle analyzer (disabled by default)
  // webpack: (config) => { config.plugins.push(new BundleAnalyzerPlugin()); return config; }

  // Cổng MCP (05/12/2026): trợ lý AI ngoài (Hermes, OpenMausBot…) gọi <tên miền công ty>/mcp,
  // Next chuyển tiếp sang backend — địa chỉ đưa ra ngoài không lộ/không phụ thuộc URL Railway.
  async rewrites() {
    const backend = (process.env.NEXT_PUBLIC_API_URL || 'http://localhost:8000/api/v1').replace(/\/api\/v1\/?$/, '');
    return [{ source: '/mcp', destination: `${backend}/mcp` }];
  },

  // Security headers (in addition to middleware)
  async headers() {
    return [
      {
        source: '/(.*)',
        headers: [
          { key: 'X-Content-Type-Options', value: 'nosniff' },
          { key: 'X-Frame-Options', value: 'DENY' },
          { key: 'Referrer-Policy', value: 'strict-origin-when-cross-origin' },
        ],
      },
      {
        source: '/api/(.*)',
        headers: [
          { key: 'Cache-Control', value: 'no-store' },
        ],
      },
    ];
  },
};

export default nextConfig;
