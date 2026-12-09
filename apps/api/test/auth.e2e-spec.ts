import type { INestApplication } from '@nestjs/common';
import type { PrismaClient } from '../src/generated/prisma/client';
import request from 'supertest';
import { adminEmail, adminPassword, createTestApp, login, resetDatabase } from './app';

describe('auth', () => {
  let app: INestApplication;
  let prisma: PrismaClient;

  beforeAll(async () => {
    const ctx = await createTestApp();
    app = ctx.app;
    prisma = ctx.prisma;
  });

  beforeEach(async () => {
    await resetDatabase(prisma);
  });

  afterAll(async () => {
    await app?.close();
  });

  const direct = {
    accountType: 'direct',
    organisationName: 'Accra Market Ltd',
    fullName: 'Ama Mensah',
    email: 'ama@accra-market.test',
    password: 'Market-Pass-1',
    phone: '0241234567',
  };

  it('seeds a platform admin who can log in and does not store the password', async () => {
    const session = await login(app, adminEmail, adminPassword);
    expect(session.defaultTenantId).toBeTruthy();
    expect(session.memberships[0]?.role).toBe('platform_owner');
    expect(JSON.stringify(session)).not.toContain(adminPassword);

    const stored = await prisma.user.findUniqueOrThrow({ where: { email: adminEmail } });
    expect(stored.passwordHash.startsWith('$argon2id$')).toBe(true);
    expect(stored.passwordHash).not.toContain(adminPassword);

    const wallet = await prisma.wallet.findUniqueOrThrow({
      where: { tenantId: session.defaultTenantId },
    });
    expect(wallet.availableBalancePesewas).toBe(0n);
    const accounts = await prisma.ledgerAccount.count({
      where: { tenantId: session.defaultTenantId },
    });
    expect(accounts).toBe(2);
    const providers = await prisma.providerAccount.findMany({ orderBy: { providerCode: 'asc' } });
    expect(providers.map((provider) => provider.providerCode)).toEqual(['hubtel', 'advest']);
    expect(providers.find((provider) => provider.providerCode === 'hubtel')?.status).toBe('mock');
    expect(providers.find((provider) => provider.providerCode === 'advest')?.status).toBe(
      'not_configured',
    );
  });

  it('registers a direct customer, hashes the password, and writes an outbox event', async () => {
    const response = await request(app.getHttpServer()).post('/api/v1/auth/register').send(direct);
    expect(response.status).toBe(201);
    expect(response.body.user.email).toBe(direct.email);
    expect(response.body.memberships[0].tenantType).toBe('direct');
    expect(response.body.memberships[0].tenantStatus).toBe('pending');
    expect(JSON.stringify(response.body)).not.toContain(direct.password);
    const setCookie = response.headers['set-cookie'];
    const cookieHeader = Array.isArray(setCookie) ? setCookie.join(';') : String(setCookie ?? '');
    expect(cookieHeader).toContain('texthub_refresh');

    const stored = await prisma.user.findUniqueOrThrow({ where: { email: direct.email } });
    expect(stored.passwordHash.startsWith('$argon2id$')).toBe(true);
    expect(stored.phoneE164).toBe('+233241234567');

    const tenant = await prisma.tenant.findFirstOrThrow({ where: { createdByUserId: stored.id } });
    expect(tenant.type).toBe('direct');
    expect(tenant.parentId).toBeTruthy();
    const outbox = await prisma.outboxEvent.findFirstOrThrow({ where: { aggregateId: tenant.id } });
    expect(outbox.eventType).toBe('tenant.registered');
    expect(outbox.status).toBe('pending');

    const audit = await prisma.auditLog.findFirstOrThrow({ where: { action: 'auth.register' } });
    expect(audit.targetTenantId).toBe(tenant.id);
    expect(JSON.stringify(audit.metadata)).not.toContain(direct.password);
  });

  it('rejects a duplicate email, a weak password, and a platform account type', async () => {
    await request(app.getHttpServer()).post('/api/v1/auth/register').send(direct).expect(201);
    await request(app.getHttpServer()).post('/api/v1/auth/register').send(direct).expect(409);
    await request(app.getHttpServer())
      .post('/api/v1/auth/register')
      .send({ ...direct, email: 'weak@accra-market.test', password: 'password' })
      .expect(400);
    await request(app.getHttpServer())
      .post('/api/v1/auth/register')
      .send({ ...direct, email: 'other@accra-market.test', accountType: 'platform' })
      .expect(400);
    await request(app.getHttpServer())
      .post('/api/v1/auth/register')
      .send({ ...direct, email: 'child@accra-market.test', type: 'platform' })
      .expect(400);
  });

  it('rejects a bad password without confirming whether the email exists', async () => {
    const unknown = await request(app.getHttpServer())
      .post('/api/v1/auth/login')
      .send({ email: 'missing@blinksit.local', password: 'Whatever-1', portal: 'customer' });
    const wrong = await request(app.getHttpServer())
      .post('/api/v1/auth/login')
      .send({ email: adminEmail, password: 'Wrong-Password-1', portal: 'platform' });
    expect(unknown.status).toBe(401);
    expect(wrong.status).toBe(401);
    expect(unknown.body.message).toBe(wrong.body.message);
  });

  it('rotates refresh tokens and revokes the family when a used token is presented again', async () => {
    const first = await login(app, adminEmail, adminPassword);
    const rotated = await request(app.getHttpServer())
      .post('/api/v1/auth/refresh')
      .send({ refreshToken: first.refreshToken })
      .expect(200);
    expect(rotated.body.refreshToken).not.toBe(first.refreshToken);
    expect(rotated.body.accessToken).not.toBe(first.accessToken);

    await request(app.getHttpServer())
      .post('/api/v1/auth/refresh')
      .send({ refreshToken: first.refreshToken })
      .expect(401);
    await request(app.getHttpServer())
      .post('/api/v1/auth/refresh')
      .send({ refreshToken: rotated.body.refreshToken })
      .expect(401);

    const reuse = await prisma.auditLog.findFirst({ where: { action: 'auth.refresh_reuse' } });
    expect(reuse).toBeTruthy();
  });

  it('logs out by revoking the refresh token', async () => {
    const session = await login(app, adminEmail, adminPassword);
    await request(app.getHttpServer())
      .post('/api/v1/auth/logout')
      .send({ refreshToken: session.refreshToken })
      .expect(204);
    await request(app.getHttpServer())
      .post('/api/v1/auth/refresh')
      .send({ refreshToken: session.refreshToken })
      .expect(401);
  });

  it('returns the current session from the access token', async () => {
    const session = await login(app, adminEmail, adminPassword);
    const me = await request(app.getHttpServer())
      .get('/api/v1/auth/me')
      .set('Authorization', `Bearer ${session.accessToken}`)
      .expect(200);
    expect(me.body.user.email).toBe(adminEmail);
    expect(me.body.tenant.type).toBe('platform');
    expect(me.body.permissions).toContain('admin:tenants:approve');
    expect(JSON.stringify(me.body)).not.toContain('passwordHash');
  });
});
