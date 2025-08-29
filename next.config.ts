import type { NextConfig } from "next";

const nextConfig: NextConfig = {
  experimental: {
    // opt into experimental react for Activity
    taint: true,
  },
};

export default nextConfig;
