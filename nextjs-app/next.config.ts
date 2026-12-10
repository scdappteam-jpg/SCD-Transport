import type { NextConfig } from "next";

const nextConfig: NextConfig = {
  allowedDevOrigins: ["10.31.7.29"],
  outputFileTracingIncludes: {
    "/api/*": ["./src/server/legacy-api.cjs", "./data/**/*", "./public/legacy/fonts/*.ttf", "./node_modules/zxing-wasm/dist/reader/zxing_reader.wasm"]
  },
  // In-app barcode reader: load from node_modules at run time (it reads its .wasm file from disk).
  serverExternalPackages: ["zxing-wasm"],
  poweredByHeader: false,
  reactStrictMode: true,
  experimental: {
    optimizePackageImports: ["lucide-react"]
  }
};

export default nextConfig;
