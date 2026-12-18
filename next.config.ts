import type { NextConfig } from "next";

const nextConfig: NextConfig = {
  // Keep the dev-mode badge out of demo recordings.
  devIndicators: false,
  // The sandbox spawns tsx by absolute path at runtime, so Next's tracer cannot see it.
  // Ship it (and its esbuild binary) with the routes that run tests.
  outputFileTracingIncludes: {
    "/api/race": ["./node_modules/tsx/**/*", "./node_modules/esbuild/**/*", "./node_modules/@esbuild/**/*"],
    "/api/verify": ["./node_modules/tsx/**/*", "./node_modules/esbuild/**/*", "./node_modules/@esbuild/**/*"],
  },
};

export default nextConfig;
