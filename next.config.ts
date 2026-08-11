import type { NextConfig } from "next";

const nextConfig: NextConfig = {
  // Build a self-contained server in .next/standalone, so the container ships
  // the traced files it actually needs instead of the whole node_modules tree.
  output: "standalone",
};

export default nextConfig;
