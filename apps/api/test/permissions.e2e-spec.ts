import type { INestApplication } from '@nestjs/common';
import type { PrismaClient } from '../src/generated/prisma/client';
import request from 'supertest';
import { adminEmail, adminPassword, auth, createTestApp, login, resetDatabase } from './app';

describe('permissions', () => {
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

  it('lets a platform admin approve and suspend, and blocks a direct owner from both', async () => {
    const registered = await request(app.getHttpServer())
      .post('/api/v1/auth/register')
      .send({
        accountType: 'direct',
        organisationName: 'Pending Co',
        fullName: 'Yaw Owusu',
        email: 'yaw@pending.test',
        password: 'Pending-Pass-1',
      })
      .expect(201);

    const owner = await login(app, 'yaw@pending.test', 'Pending-Pass-1');
    await request(app.getHttpServer())
      .post(`/api/v1/admin/tenants/${registered.body.defaultTenantId}/approve`)
      .set(auth(owner.accessToken, owner.defaultTenantId))
      .expect(403);

    await request(app.getHttpServer())
      .post('/api/v1/members')
      .set(auth(owner.accessToken, owner.defaultTenantId))
      .send({
        fullName: 'Viewer One',
        email: 'viewer@pending.test',
        password: 'Viewer-Pass-1',
        role: 'viewer',
      })
      .expect(403);

    const admin = await login(app, adminEmail, adminPassword);
    await request(app.getHttpServer())
      .post(`/api/v1/admin/tenants/${registered.body.defaultTenantId}/approve`)
      .set(auth(admin.accessToken, admin.defaultTenantId))
      .expect(201);

    const approvedOwner = await login(app, 'yaw@pending.test', 'Pending-Pass-1');
    await request(app.getHttpServer())
      .post('/api/v1/members')
      .set(auth(approvedOwner.accessToken, approvedOwner.defaultTenantId))
      .send({
        fullName: 'Viewer One',
        email: 'viewer@pending.test',
        password: 'Viewer-Pass-1',
        role: 'viewer',
      })
      .expect(201);

    const viewer = await login(app, 'viewer@pending.test', 'Viewer-Pass-1');
    await request(app.getHttpServer())
      .post('/api/v1/members')
      .set(auth(viewer.accessToken, viewer.defaultTenantId))
      .send({
        fullName: 'Another',
        email: 'another@pending.test',
        password: 'Another-Pass-1',
        role: 'operator',
      })
      .expect(403);
    await request(app.getHttpServer())
      .get('/api/v1/admin/tenants')
      .set(auth(viewer.accessToken, viewer.defaultTenantId))
      .expect(403);
    await request(app.getHttpServer())
      .get('/api/v1/wallet')
      .set(auth(viewer.accessToken, viewer.defaultTenantId))
      .expect(200);

    await request(app.getHttpServer())
      .post(`/api/v1/admin/tenants/${registered.body.defaultTenantId}/suspend`)
      .set(auth(admin.accessToken, admin.defaultTenantId))
      .send({ reason: 'Review required before sending.' })
      .expect(201);

    await request(app.getHttpServer())
      .patch('/api/v1/tenants/current')
      .set(auth(approvedOwner.accessToken, approvedOwner.defaultTenantId))
      .send({ name: 'Renamed Co' })
      .expect(403);

    const platform = await prisma.tenant.findFirstOrThrow({ where: { type: 'platform' } });
    await request(app.getHttpServer())
      .post(`/api/v1/admin/tenants/${platform.id}/suspend`)
      .set(auth(admin.accessToken, admin.defaultTenantId))
      .send({ reason: 'Should not work.' })
      .expect(400);
  });

  it('blocks a pending reseller from creating a child and allows it after approval', async () => {
    const registered = await request(app.getHttpServer())
      .post('/api/v1/auth/register')
      .send({
        accountType: 'reseller',
        organisationName: 'Agency Co',
        fullName: 'Akua Darko',
        email: 'akua@agency.test',
        password: 'Agency-Pass-1',
      })
      .expect(201);

    const pending = await login(app, 'akua@agency.test', 'Agency-Pass-1', 'reseller');
    await request(app.getHttpServer())
      .post('/api/v1/reseller/children')
      .set(auth(pending.accessToken, pending.defaultTenantId))
      .send({
        organisationName: 'Too Soon',
        ownerFullName: 'Too Soon',
        ownerEmail: 'soon@agency.test',
        ownerPassword: 'Soon-Pass-1',
      })
      .expect(403);

    const direct = await request(app.getHttpServer())
      .post('/api/v1/auth/register')
      .send({
        accountType: 'direct',
        organisationName: 'Plain Co',
        fullName: 'Plain Owner',
        email: 'plain@plain.test',
        password: 'Plain-Pass-1',
      })
      .expect(201);
    const admin = await login(app, adminEmail, adminPassword);
    await request(app.getHttpServer())
      .post(`/api/v1/admin/tenants/${direct.body.defaultTenantId}/approve`)
      .set(auth(admin.accessToken, admin.defaultTenantId))
      .expect(201);
    const plain = await login(app, 'plain@plain.test', 'Plain-Pass-1');
    await request(app.getHttpServer())
      .post('/api/v1/reseller/children')
      .set(auth(plain.accessToken, plain.defaultTenantId))
      .send({
        organisationName: 'Not Allowed',
        ownerFullName: 'Not Allowed',
        ownerEmail: 'nope@plain.test',
        ownerPassword: 'Nope-Pass-1',
      })
      .expect(403);

    await request(app.getHttpServer())
      .post(`/api/v1/admin/tenants/${registered.body.defaultTenantId}/approve`)
      .set(auth(admin.accessToken, admin.defaultTenantId))
      .expect(201);
    const active = await login(app, 'akua@agency.test', 'Agency-Pass-1', 'reseller');
    await request(app.getHttpServer())
      .post('/api/v1/reseller/children')
      .set(auth(active.accessToken, active.defaultTenantId))
      .send({
        organisationName: 'Child After Approval',
        ownerFullName: 'Child Owner',
        ownerEmail: 'child@agency.test',
        ownerPassword: 'Child-Pass-1',
      })
      .expect(201);

    const audit = await prisma.auditLog.findFirst({ where: { action: 'reseller.child_created' } });
    expect(audit?.actorTenantId).toBe(active.defaultTenantId);
  });
});
