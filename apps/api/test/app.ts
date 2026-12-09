import { INestApplication } from '@nestjs/common';
import { Test } from '@nestjs/testing';
import { PrismaClient } from '../src/generated/prisma/client';
import request from 'supertest';
import { AppModule } from '../src/app.module';
import { configureApp } from '../src/configure-app';
import { seedFoundation } from '../src/database/seed';
import { PrismaService } from '../src/prisma/prisma.service';

export interface TestContext {
  app: INestApplication;
  prisma: PrismaClient;
}

export async function createTestApp(): Promise<TestContext> {
  const moduleRef = await Test.createTestingModule({ imports: [AppModule] }).compile();
  const app = moduleRef.createNestApplication({ logger: false });
  configureApp(app);
  await app.init();
  return { app, prisma: app.get(PrismaService) };
}

export async function resetDatabase(prisma: PrismaClient): Promise<void> {
  await prisma.$executeRawUnsafe(`
    DO $$ DECLARE tables text;
    BEGIN
      SELECT string_agg(format('%I.%I', schemaname, tablename), ', ')
        INTO tables
      FROM pg_tables
      WHERE schemaname = 'public' AND tablename <> '_prisma_migrations';
      IF tables IS NOT NULL THEN
        EXECUTE 'TRUNCATE TABLE ' || tables || ' RESTART IDENTITY CASCADE';
      END IF;
    END $$;
  `);
  await seedFoundation(prisma);
}

export const adminEmail = 'admin@blinksit.local';
export const adminPassword = 'ChangeMe-Admin-1';

export async function login(
  app: INestApplication,
  email: string,
  password: string,
  portal: 'platform' | 'customer' | 'reseller' = email === adminEmail ? 'platform' : 'customer',
) {
  const response = await request(app.getHttpServer())
    .post('/api/v1/auth/login')
    .send({ email, password, portal });
  expect(response.status).toBe(200);
  return response.body as {
    accessToken: string;
    refreshToken: string;
    expiresIn: number;
    defaultTenantId: string;
    user: { id: string; email: string };
    memberships: Array<{ tenantId: string; tenantType: string; role: string }>;
  };
}

export function auth(token: string, tenantId?: string) {
  const agent = { Authorization: `Bearer ${token}` } as Record<string, string>;
  if (tenantId) agent['X-Tenant-Id'] = tenantId;
  return agent;
}
