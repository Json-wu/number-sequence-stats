import type { NextConfig } from "next";

const nextConfig: NextConfig = {
  // Keep a running dev server from invalidating a production build (and vice versa).
  distDir: process.env.NODE_ENV === "development" ? ".next-dev" : ".next",
  output: "standalone",
  serverExternalPackages: ["mongodb", "ioredis"],
};

export default nextConfig;
