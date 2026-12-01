import type { NextConfig } from 'next';

const nextConfig: NextConfig = {
  // Claude が MCP で直した内容をすぐ見せたいので、キャッシュは使わず毎回 DB から読む
  turbopack: {
    rules: {
      '*.css': {
        loaders: ['@tailwindcss/turbopack'],
        as: '*.css',
      },
    },
  },
};

export default nextConfig;
