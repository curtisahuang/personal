import path from "node:path";
import { fileURLToPath } from "node:url";

const repoRoot = path.dirname(fileURLToPath(import.meta.url));

/** @type {import('next').NextConfig} */
const nextConfig = {
  turbopack: {
    root: repoRoot,
  },
  async redirects() {
    return [
      // Bookworm was renamed to Voxsmith; keep old links working
      {
        source: "/games-and-toys/projects/bookworm/:path*",
        destination: "/games-and-toys/projects/voxsmith/:path*",
        permanent: true,
      },
    ];
  },
  experimental: {
    agentUpgrade: "security",
  },
};

export default nextConfig;
