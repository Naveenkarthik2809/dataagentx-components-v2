import type { NextConfig } from "next";

const nextConfig: NextConfig = {
  // Enable file polling for Docker volume mounts on Windows
  webpack: (config) => {
    config.watchOptions = {
      poll: 1000,
      aggregateTimeout: 300,
    };
    return config;
  },
};

export default nextConfig;
