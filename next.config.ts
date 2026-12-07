import type { NextConfig } from "next";

const nextConfig: NextConfig = {
  // Every page is per-user and per-workspace, so pages render dynamically.
  output: "standalone",
  serverExternalPackages: ["pdf-parse", "@napi-rs/canvas", "exceljs", "mammoth", "pg-boss", "pg"],
  experimental: { serverActions: { bodySizeLimit: "4mb" } },
  turbopack: {
    rules: {
      "*.css": { loaders: ["@tailwindcss/turbopack"], as: "*.css" },
    },
  },
};

export default nextConfig;
