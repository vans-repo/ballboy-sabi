import type { NextConfig } from "next";

const nextConfig: NextConfig = {
  /* config options here */
  cacheComponents: true,
  partialPrefetching: true,
  // News images (1.5 MB at most) are uploaded through a server action.
  experimental: { serverActions: { bodySizeLimit: "2mb" } },
  // Match cards read the tinted logos from disk: ship them with the route.
  outputFileTracingIncludes: { "/api/cards/[type]/[id]": ["./public/cards/logos/*.png"] },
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
