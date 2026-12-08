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
    TRUNCATE TABLE
      ledger_entries,
      ledger_transactions,
      idempotency_keys,
      outbox_events,
      audit_logs,
      refresh_tokens,
      wallets,
      ledger_accounts,
      memberships,
      provider_accounts,
      tenants,
      users
    RESTART IDENTITY CASCADE
  `);
  await seedFoundation(prisma);
}

export const adminEmail = 'admin@blinksit.local';
export const adminPassword = 'ChangeMe-Admin-1';

export async function login(app: INestApplication, email: string, password: string) {
  const response = await request(app.getHttpServer())
    .post('/api/v1/auth/login')
    .send({ email, password });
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
