import type { NextConfig } from "next";

const nextConfig: NextConfig = {
  /* config options here */
  experimental: {
    agentFeedback: true,
  },
  // The WordPress survey proxy (/wp-survey/...) must keep WordPress's own
  // trailing-slash URLs; otherwise Next and WordPress redirect each other.
  skipTrailingSlashRedirect: true,
  cacheComponents: false,
  partialPrefetching: false,
  turbopack: {
    rules: {
      "*.css": {
        loaders: ["@tailwindcss/turbopack"],
        as: "*.css",
      },
    },
  },
  images: {
    remotePatterns: [
        {
            protocol: "https",
            hostname: "pepsihomedelivery.com",
            pathname: "/wp-content/uploads/**",
        },
    ],
  },
};

export default nextConfig;
