import { config } from 'dotenv';
import { resolve } from 'path';

config({ path: resolve(__dirname, '../../../.env') });

process.env.NODE_ENV = 'test';
process.env.DATABASE_URL =
  process.env.TEST_DATABASE_URL ??
  'postgresql://texthub:texthub@127.0.0.1:5432/texthub_test?schema=public';
process.env.JWT_ACCESS_SECRET = 'test-access-secret-should-be-32chars-min';
process.env.JWT_ACCESS_TTL_SECONDS = '900';
process.env.REFRESH_TTL_DAYS = '14';
process.env.WEB_ORIGIN = 'http://127.0.0.1:3000';
process.env.COOKIE_SECURE = 'false';
process.env.SEED_ADMIN_EMAIL = 'admin@blinksit.local';
process.env.SEED_ADMIN_PASSWORD = 'ChangeMe-Admin-1';
process.env.SEED_ADMIN_NAME = 'Platform Admin';
process.env.REDIS_URL = process.env.REDIS_URL ?? 'redis://127.0.0.1:6379';
