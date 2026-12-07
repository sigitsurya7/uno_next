import type { NextConfig } from 'next';

const nextConfig: NextConfig = {
  reactStrictMode: true,
  poweredByHeader: false,
  images: {
    // Avatars come from DiceBear (as in the original) and are rendered with <img>.
    remotePatterns: [{ protocol: 'https', hostname: 'api.dicebear.com' }]
  }
};

export default nextConfig;
