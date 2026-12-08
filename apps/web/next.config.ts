import type { NextConfig } from 'next';
import { config } from 'dotenv';
import { existsSync } from 'fs';
import { resolve } from 'path';

const envFile = resolve(__dirname, '../../.env');
if (existsSync(envFile)) {
  config({ path: envFile, override: false });
}

const nextConfig: NextConfig = {
  poweredByHeader: false,
  reactStrictMode: true,
  transpilePackages: ['@texthub/shared'],
};

export default nextConfig;
