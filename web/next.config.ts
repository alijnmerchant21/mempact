import type { NextConfig } from "next";

// MEMPACT_STATIC=1 builds the landing page as plain files for GitHub Pages.
const STATIC = process.env.MEMPACT_STATIC === "1";

const nextConfig: NextConfig = {
  ...(STATIC && {
    output: "export",
    basePath: process.env.NEXT_PUBLIC_BASE_PATH || undefined,
    trailingSlash: true,
    images: { unoptimized: true },
  }),
  /* config options here */
  cacheComponents: !STATIC, // not allowed in static export
  devIndicators: false, // errors still show; hides the badge so demos look clean
  partialPrefetching: !STATIC,
  // The console reads the signed-in person in the browser, so its pages render
  // only after that. Validate instant navigation only where a segment opts in.
  experimental: {
    instantInsights: { validationLevel: "manual-warning" },
  },
  turbopack: {
    rules: {
      "*.css": {
        loaders: ["@tailwindcss/turbopack"],
        as: "*.css",
      },
    },
  },
};

export default nextConfig;
