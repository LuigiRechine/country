import type { NextConfig } from "next";

const nextConfig: NextConfig = {
  images: {
    // 85 é usado pelos logos das marcas; o padrão do Next 16 é apenas 75.
    qualities: [75, 85],
  },
};

export default nextConfig;
