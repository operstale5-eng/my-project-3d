import type { NextConfig } from "next";

const nextConfig: NextConfig = {
  output: "standalone",
  typescript: {
    ignoreBuildErrors: true,
  },
  reactStrictMode: false,
  // v185: in-process сборка (воркер OOM не переживает в песочнице)
  experimental: {
    webpackBuildWorker: false,
  },
};

export default nextConfig;
