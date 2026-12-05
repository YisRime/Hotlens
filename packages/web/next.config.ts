import type { NextConfig } from 'next'

const nextConfig: NextConfig = {
  transpilePackages: ['@hotlens/database', '@hotlens/util', '@hotlens/core', '@hotlens/source'],
  output: 'export',

  generateBuildId: async () => 'hotlens',

  basePath: process.env.HOTLENS_BASE_PATH ?? '',
  images: { unoptimized: true },
}

export default nextConfig
