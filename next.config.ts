import type { NextConfig } from "next";

const nextConfig: NextConfig = {
  images: {
    remotePatterns: [
      {
        protocol: "https",
        hostname: "i.scdn.co",
        pathname: "/image/**",
      },
    ],
    // Cache optimized images for 30 days (Spotify images rarely change)
    // Album art is immutable, artist images change infrequently
    minimumCacheTTL: 2592000, // 30 days in seconds
  },
  // Without it Next looks for the top of a new page at its stylesheet, finds nothing there, and leaves the page scrolled as far down as the last one
  experimental: { appNewScrollHandler: true },
};

export default nextConfig;
