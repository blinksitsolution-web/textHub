import type { INestApplication } from '@nestjs/common';
import type { PrismaClient } from '../src/generated/prisma/client';
import request from 'supertest';
import { adminEmail, adminPassword, auth, createTestApp, login, resetDatabase } from './app';

describe('tenant isolation', () => {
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

  async function registerAndApprove(input: {
    accountType: 'direct' | 'reseller';
    organisationName: string;
    email: string;
  }) {
    const registered = await request(app.getHttpServer())
      .post('/api/v1/auth/register')
      .send({
        accountType: input.accountType,
        organisationName: input.organisationName,
        fullName: input.organisationName,
        email: input.email,
        password: 'Tenant-Pass-1',
      })
      .expect(201);
    const admin = await login(app, adminEmail, adminPassword);
    await request(app.getHttpServer())
      .post(`/api/v1/admin/tenants/${registered.body.defaultTenantId}/approve`)
      .set(auth(admin.accessToken, admin.defaultTenantId))
      .expect(201);
    const session = await login(
      app,
      input.email,
      'Tenant-Pass-1',
      input.accountType === 'reseller' ? 'reseller' : 'customer',
    );
    return session;
  }

  it('blocks cross-tenant access and scopes reseller children to their parent', async () => {
    const direct = await registerAndApprove({
      accountType: 'direct',
      organisationName: 'Direct Co',
      email: 'owner@direct.test',
    });
    const reseller = await registerAndApprove({
      accountType: 'reseller',
      organisationName: 'Reseller Co',
      email: 'owner@reseller.test',
    });
    const otherReseller = await registerAndApprove({
      accountType: 'reseller',
      organisationName: 'Other Reseller',
      email: 'owner@other-reseller.test',
    });

    const child = await request(app.getHttpServer())
      .post('/api/v1/reseller/children')
      .set(auth(reseller.accessToken, reseller.defaultTenantId))
      .send({
        organisationName: 'Child Shop',
        ownerFullName: 'Kojo Boateng',
        ownerEmail: 'kojo@child.test',
        ownerPassword: 'Child-Pass-1',
      })
      .expect(201);

    await request(app.getHttpServer())
      .get('/api/v1/reseller/children')
      .set(auth(direct.accessToken, reseller.defaultTenantId))
      .expect(403);

    await request(app.getHttpServer())
      .get('/api/v1/wallet')
      .set(auth(direct.accessToken, child.body.id))
      .expect(403);

    await request(app.getHttpServer())
      .get('/api/v1/members')
      .set(auth(direct.accessToken, reseller.defaultTenantId))
      .expect(403);

    const ownWallet = await request(app.getHttpServer())
      .get('/api/v1/wallet')
      .set(auth(direct.accessToken, direct.defaultTenantId))
      .expect(200);
    expect(ownWallet.body.tenantId).toBe(direct.defaultTenantId);

    const ownChildren = await request(app.getHttpServer())
      .get('/api/v1/reseller/children')
      .set(auth(reseller.accessToken, reseller.defaultTenantId))
      .expect(200);
    expect(ownChildren.body.items).toHaveLength(1);
    expect(ownChildren.body.items[0].id).toBe(child.body.id);

    const foreignChildren = await request(app.getHttpServer())
      .get('/api/v1/reseller/children')
      .set(auth(otherReseller.accessToken, otherReseller.defaultTenantId))
      .expect(200);
    expect(foreignChildren.body.items).toHaveLength(0);

    await request(app.getHttpServer())
      .get(`/api/v1/reseller/children/${child.body.id}`)
      .set(auth(otherReseller.accessToken, otherReseller.defaultTenantId))
      .expect(404);

    const childSession = await login(app, 'kojo@child.test', 'Child-Pass-1');
    expect(childSession.memberships[0]?.tenantType).toBe('child');
    await request(app.getHttpServer())
      .get('/api/v1/reseller/children')
      .set(auth(childSession.accessToken, childSession.defaultTenantId))
      .expect(403);
    await request(app.getHttpServer())
      .get('/api/v1/admin/tenants')
      .set(auth(childSession.accessToken, childSession.defaultTenantId))
      .expect(403);
    await request(app.getHttpServer())
      .get('/api/v1/admin/finance')
      .set(auth(reseller.accessToken, reseller.defaultTenantId))
      .expect(403);

    const childWallet = await request(app.getHttpServer())
      .get('/api/v1/wallet')
      .set(auth(childSession.accessToken, childSession.defaultTenantId))
      .expect(200);
    expect(childWallet.body.tenantId).toBe(child.body.id);
    expect(childWallet.body.tenantId).not.toBe(reseller.defaultTenantId);
  });

  it('replays child creation for the same idempotency key and rejects a different body', async () => {
    const reseller = await registerAndApprove({
      accountType: 'reseller',
      organisationName: 'Idempotent Reseller',
      email: 'owner@idempotent.test',
    });
    const payload = {
      organisationName: 'Once Only',
      ownerFullName: 'Efua Sarpong',
      ownerEmail: 'efua@once.test',
      ownerPassword: 'Once-Pass-1',
    };
    const headers = {
      ...auth(reseller.accessToken, reseller.defaultTenantId),
      'Idempotency-Key': 'child-create-1',
    };
    const first = await request(app.getHttpServer())
      .post('/api/v1/reseller/children')
      .set(headers)
      .send(payload)
      .expect(201);
    const second = await request(app.getHttpServer())
      .post('/api/v1/reseller/children')
      .set(headers)
      .send(payload)
      .expect(201);
    expect(second.body.id).toBe(first.body.id);
    const count = await prisma.tenant.count({
      where: { parentId: reseller.defaultTenantId, type: 'child' },
    });
    expect(count).toBe(1);

    await request(app.getHttpServer())
      .post('/api/v1/reseller/children')
      .set(headers)
      .send({ ...payload, organisationName: 'Different' })
      .expect(409);
  });
});
