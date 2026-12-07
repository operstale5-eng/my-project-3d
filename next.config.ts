import type { NextConfig } from "next";

const nextConfig: NextConfig = {
  output: "standalone",
  /* config options here */
  typescript: {
    ignoreBuildErrors: true,
  },
  reactStrictMode: false,
  // v183r: сборка в отдельном воркере падает OOM (worker 3ГБ RSS,
  // лимит кучи до него не доходит); in-process сборка уважает
  // NODE_OPTIONS --max-old-space-size
  experimental: {
    webpackBuildWorker: false,
  },
};

export default nextConfig;
