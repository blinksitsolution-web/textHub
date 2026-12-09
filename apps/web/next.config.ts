import type { NextConfig } from 'next';
import { config } from 'dotenv';
import { existsSync } from 'fs';
import { resolve } from 'path';

const envFile = resolve(__dirname, '../../.env');
if (existsSync(envFile)) {
  config({ path: envFile, override: false });
}

function splitList(value: string | undefined): string[] {
  return (value ?? '')
    .split(',')
    .map((item) => item.trim())
    .filter((item) => item.length > 0);
}

const allowedOrigins = splitList(process.env.NEXT_ALLOWED_ORIGINS);
const renderHost = process.env.RENDER_EXTERNAL_HOSTNAME?.trim();
if (renderHost && !allowedOrigins.includes(renderHost)) {
  allowedOrigins.push(renderHost);
}

const nextConfig: NextConfig = {
  poweredByHeader: false,
  reactStrictMode: true,
  transpilePackages: ['@texthub/shared'],
  ...(allowedOrigins.length > 0
    ? {
        allowedDevOrigins: allowedOrigins,
        experimental: {
          serverActions: {
            allowedOrigins,
          },
        },
      }
    : {}),
};

export default nextConfig;
