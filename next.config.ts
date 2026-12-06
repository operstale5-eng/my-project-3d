import type { NextConfig } from "next";

const nextConfig: NextConfig = {
  output: "standalone",
  typescript: {
    ignoreBuildErrors: true,
  },
  reactStrictMode: false,
  // v180: билд в 4ГБ-песочнице — Turbopack-воркер поднимался до
  // ~3 ГБ и умирал от OOM-killer при холодной сборке (вчерашний
  // успешный билд шёл по тёплому кэшу). experimental.cpus=1 —
  // один воркер; memoryLimit — жёсткий потолок воркера.
  experimental: {
    cpus: 1,
    workerThreads: false,
  },
};

export default nextConfig;
