import { z } from 'zod';

const schema = z.object({
  NODE_ENV: z.string().default('development'),
  PORT: z.coerce.number().default(4000),
  DATABASE_URL: z.string().min(1),
  REDIS_URL: z.string().default('redis://127.0.0.1:6379'),
  JWT_ACCESS_SECRET: z.string().min(32),
  JWT_ACCESS_TTL_SECONDS: z.coerce.number().int().positive().default(900),
  REFRESH_TTL_DAYS: z.coerce.number().int().positive().default(14),
  WEB_ORIGIN: z.string().default('http://127.0.0.1:3000'),
  COOKIE_SECURE: z.enum(['true', 'false']).default('false'),
  COOKIE_SAMESITE: z.enum(['lax', 'strict', 'none']).default('lax'),
  SEED_ADMIN_EMAIL: z.string().email().default('admin@blinksit.local'),
  SEED_ADMIN_PASSWORD: z.string().min(10).default('ChangeMe-Admin-1'),
  SEED_ADMIN_NAME: z.string().min(1).default('Platform Admin'),
});

export type AppEnv = z.infer<typeof schema>;

export function readEnv(source: NodeJS.ProcessEnv = process.env): AppEnv {
  return schema.parse(source);
}
