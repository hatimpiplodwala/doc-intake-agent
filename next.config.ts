import type { NextConfig } from "next";

const nextConfig: NextConfig = {
  // Build a self-contained server in .next/standalone, so the container ships
  // the traced files it actually needs instead of the whole node_modules tree.
  //
  // Except on Vercel, which does its own file tracing: standalone output
  // consumes the trace manifest Vercel's build step expects, and the build
  // fails on a missing next-server.js.nft.json.
  output: process.env.VERCEL ? undefined : "standalone",
};

export default nextConfig;
