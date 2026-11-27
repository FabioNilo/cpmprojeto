import type { NextConfig } from "next";

const nextConfig: NextConfig = {
  output: "standalone",
  experimental: {
    serverActions: {
      // Anexos aceitam ate 10 MB cada; o aviso de falta/atraso leva ate 3.
      bodySizeLimit: "32mb",
    },
  },
  poweredByHeader: false,
};

export default nextConfig;
