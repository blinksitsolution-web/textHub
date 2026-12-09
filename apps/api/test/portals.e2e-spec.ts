import request from 'supertest';
import { auth, createTestApp, login, resetDatabase, type TestContext } from './app';

describe('role portals', () => {
  let ctx: TestContext;

  beforeAll(async () => {
    ctx = await createTestApp();
  });

  beforeEach(async () => {
    await resetDatabase(ctx.prisma);
  });

  afterAll(async () => {
    await ctx.app.close();
  });

  it('accepts each account only on its own portal', async () => {
    const adminOnCustomer = await request(ctx.app.getHttpServer())
      .post('/api/v1/auth/login')
      .send({ email: 'admin@blinksit.local', password: 'ChangeMe-Admin-1', portal: 'customer' });
    expect(adminOnCustomer.status).toBe(403);
    expect(adminOnCustomer.body.portalPath).toBe('/admin/login');

    const amaOnReseller = await request(ctx.app.getHttpServer())
      .post('/api/v1/auth/login')
      .send({ email: 'ama@accra-provisions.test', password: 'Market-Pass-1', portal: 'reseller' });
    expect(amaOnReseller.status).toBe(403);
    expect(amaOnReseller.body.portalPath).toBe('/login');

    const kojoOnCustomer = await request(ctx.app.getHttpServer())
      .post('/api/v1/auth/login')
      .send({ email: 'kojo@northstar-agency.test', password: 'Agency-Pass-1', portal: 'customer' });
    expect(kojoOnCustomer.status).toBe(403);
    expect(kojoOnCustomer.body.portalPath).toBe('/reseller/login');

    const child = await request(ctx.app.getHttpServer())
      .post('/api/v1/auth/login')
      .send({ email: 'efua@kejetia-shop.test', password: 'Shop-Pass-1', portal: 'customer' });
    expect(child.status).toBe(200);
    expect(child.body.memberships[0].tenantType).toBe('child');

    const childOnReseller = await request(ctx.app.getHttpServer())
      .post('/api/v1/auth/login')
      .send({ email: 'efua@kejetia-shop.test', password: 'Shop-Pass-1', portal: 'reseller' });
    expect(childOnReseller.status).toBe(403);
    expect(childOnReseller.body.portalPath).toBe('/login');

    const operator = await request(ctx.app.getHttpServer())
      .post('/api/v1/auth/login')
      .send({ email: 'admin@blinksit.local', password: 'ChangeMe-Admin-1', portal: 'platform' });
    expect(operator.status).toBe(200);
    expect(
      operator.body.memberships.every(
        (item: { tenantType: string }) => item.tenantType === 'platform',
      ),
    ).toBe(true);
  });

  it('returns Northstar branding for the customer portal link', async () => {
    const response = await request(ctx.app.getHttpServer())
      .get('/api/v1/auth/portal-branding')
      .query({ slug: 'northstar-agency' });
    expect(response.status).toBe(200);
    expect(response.body.branded).toBe(true);
    expect(response.body.displayName).toBe('Northstar SMS');
  });

  it('records an audited impersonation for the platform owner', async () => {
    const operator = await login(ctx.app, 'admin@blinksit.local', 'ChangeMe-Admin-1', 'platform');
    const tenant = await ctx.prisma.tenant.findUniqueOrThrow({
      where: { slug: 'accra-provisions' },
    });
    const opened = await request(ctx.app.getHttpServer())
      .post(`/api/v1/admin/tenants/${tenant.id}/impersonate`)
      .set(auth(operator.accessToken, operator.defaultTenantId));
    expect(opened.status).toBe(201);
    expect(opened.body.email).toBe('ama@accra-provisions.test');
    const audit = await ctx.prisma.auditLog.findFirst({ where: { action: 'admin.impersonate' } });
    expect(audit?.actorUserId).toBe(operator.user.id);
    expect(audit?.targetTenantId).toBe(tenant.id);
  });
});
