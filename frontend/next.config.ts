import type { NextConfig } from "next";

const nextConfig: NextConfig = {
  // Standalone output for production Docker builds
  output: "standalone",
  // Turbopack is default in Next.js 16
  turbopack: {},
  // Enable file polling for Docker volume mounts on Windows (dev only)
  webpack: (config) => {
    config.watchOptions = {
      poll: 1000,
      aggregateTimeout: 300,
    };
    return config;
  },
};

export default nextConfig;
