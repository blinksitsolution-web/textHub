import request from 'supertest';
import { auth, createTestApp, login, resetDatabase, type TestContext } from './app';

describe('owner desk', () => {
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

  it('applies a promotion bonus once a sandbox top-up is confirmed', async () => {
    const ama = await login(ctx.app, 'ama@accra-provisions.test', 'Market-Pass-1', 'customer');
    const headers = auth(ama.accessToken, ama.defaultTenantId);
    const before = await request(ctx.app.getHttpServer()).get('/api/v1/wallet').set(headers);
    const started = await request(ctx.app.getHttpServer())
      .post('/api/v1/wallet/topups')
      .set(headers)
      .set('Idempotency-Key', 'promo-topup')
      .send({
        amountPesewas: 1000,
        provider: 'mock',
        email: 'ama@accra-provisions.test',
        promoCode: 'WELCOME100',
      });
    expect(started.status).toBe(201);
    await request(ctx.app.getHttpServer())
      .post('/api/v1/wallet/topups/mock-complete')
      .set(headers)
      .send({ reference: started.body.reference })
      .expect(200);
    const after = await request(ctx.app.getHttpServer()).get('/api/v1/wallet').set(headers);
    expect(BigInt(after.body.availablePesewas) - BigInt(before.body.availablePesewas)).toBe(2000n);
  });

  it('limits a finance operator to the granted permissions', async () => {
    const finance = await login(ctx.app, 'finance@blinksit.local', 'Finance-Pass-1', 'platform');
    const headers = auth(finance.accessToken, finance.defaultTenantId);
    await request(ctx.app.getHttpServer()).get('/api/v1/admin/finance').set(headers).expect(200);
    await request(ctx.app.getHttpServer()).get('/api/v1/admin/overview').set(headers).expect(403);
    await request(ctx.app.getHttpServer())
      .post('/api/v1/admin/tenants/' + finance.defaultTenantId + '/impersonate')
      .set(headers)
      .expect(403);
  });

  it('emails a due traffic report and keeps the ledger out of retention', async () => {
    const operator = await login(ctx.app, 'admin@blinksit.local', 'ChangeMe-Admin-1', 'platform');
    const headers = auth(operator.accessToken, operator.defaultTenantId);
    const ran = await request(ctx.app.getHttpServer())
      .post('/api/v1/admin/reports/run')
      .set(headers);
    expect(ran.status).toBe(200);
    expect(ran.body.sent).toBeGreaterThan(0);
    const mail = await ctx.prisma.emailMessage.findFirst({
      where: { toEmail: 'admin@blinksit.local' },
    });
    expect(mail?.subject).toContain('Daily traffic');
    const rows = await request(ctx.app.getHttpServer())
      .get('/api/v1/admin/reports/table')
      .query({ dimension: 'network' })
      .set(headers);
    expect(rows.status).toBe(200);
    expect(Array.isArray(rows.body)).toBe(true);
    const recon = await request(ctx.app.getHttpServer())
      .get('/api/v1/admin/reconciliation')
      .set(headers);
    expect(recon.status).toBe(200);
    expect(recon.body.items.some((row: { ledger: string }) => row.ledger === 'matched')).toBe(true);
  });
});
