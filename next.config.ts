import type { NextConfig } from "next";

const nextConfig: NextConfig = {
  // Windows/Turbopack ne parvient pas à créer de jonction vers `pg`
  // (os error 1). On le laisse en module Node externe.
  serverExternalPackages: ["pg"],
  allowedDevOrigins: ["192.168.137.1"],
};

export default nextConfig;
