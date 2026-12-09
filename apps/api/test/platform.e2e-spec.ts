import request from 'supertest';
import { auth, createTestApp, login, resetDatabase, type TestContext } from './app';

describe('platform messaging and wallet', () => {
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

  it('previews, sends, settles, and refuses a second provider after an ambiguous timeout', async () => {
    const ama = await login(ctx.app, 'ama@accra-provisions.test', 'Market-Pass-1');
    const headers = auth(ama.accessToken, ama.defaultTenantId);
    const before = await request(ctx.app.getHttpServer()).get('/api/v1/wallet').set(headers);
    const preview = await request(ctx.app.getHttpServer())
      .post('/api/v1/messages/preview')
      .set(headers)
      .send({
        senderId: 'ACCRAPRO',
        body: 'Hello {{name}}',
        recipients: ['0241234567', '0241234567', 'not-a-number'],
      });
    expect(preview.status).toBe(201);
    expect(preview.body.recipients).toBe(1);
    expect(preview.body.duplicates).toBe(1);
    expect(preview.body.invalid).toBe(1);

    const sent = await request(ctx.app.getHttpServer())
      .post('/api/v1/messages')
      .set(headers)
      .set('Idempotency-Key', 'send-1')
      .send({ senderId: 'ACCRAPRO', body: 'Hello {{name}}', recipients: ['0241234567'] });
    expect(sent.status).toBe(201);
    expect(sent.body.accepted).toBe(1);
    const message = await ctx.prisma.message.findFirstOrThrow({
      where: { id: sent.body.messageIds[0] },
      include: { attempts: true },
    });
    expect(message.status).toBe('delivered');
    expect(message.attempts).toHaveLength(1);
    expect(message.attempts[0]?.mode).toBe('mock');

    const after = await request(ctx.app.getHttpServer()).get('/api/v1/wallet').set(headers);
    expect(BigInt(after.body.availablePesewas)).toBeLessThan(BigInt(before.body.availablePesewas));

    const ambiguous = await request(ctx.app.getHttpServer())
      .post('/api/v1/messages')
      .set(headers)
      .set('Idempotency-Key', 'send-ambiguous')
      .send({ senderId: 'ACCRAPRO', body: 'Wait [[AMBIGUOUS]]', recipients: ['0201112233'] });
    expect(ambiguous.status).toBe(201);
    const held = await ctx.prisma.message.findFirstOrThrow({
      where: { id: ambiguous.body.messageIds[0] },
      include: { attempts: true },
    });
    expect(held.status).toBe('unknown');
    expect(held.ambiguous).toBe(true);
    expect(held.attempts).toHaveLength(1);

    const replay = await request(ctx.app.getHttpServer())
      .post('/api/v1/messages')
      .set(headers)
      .set('Idempotency-Key', 'send-1')
      .send({ senderId: 'ACCRAPRO', body: 'Hello {{name}}', recipients: ['0241234567'] });
    expect(replay.status).toBe(201);
    expect(replay.body.campaignId).toBe(sent.body.campaignId);
  });

  it('credits a sandbox top-up once and moves reseller credit to a child', async () => {
    const ama = await login(ctx.app, 'ama@accra-provisions.test', 'Market-Pass-1');
    const headers = auth(ama.accessToken, ama.defaultTenantId);
    const started = await request(ctx.app.getHttpServer())
      .post('/api/v1/wallet/topups')
      .set(headers)
      .set('Idempotency-Key', 'topup-1')
      .send({ amountPesewas: 1500, provider: 'paystack', email: 'ama@accra-provisions.test' });
    expect(started.status).toBe(201);
    expect(started.body.sandbox).toBe(true);
    const done = await request(ctx.app.getHttpServer())
      .post('/api/v1/wallet/topups/mock-complete')
      .set(headers)
      .send({ reference: started.body.reference });
    expect(done.status).toBe(200);
    await request(ctx.app.getHttpServer())
      .post('/api/v1/wallet/topups/mock-complete')
      .set(headers)
      .send({ reference: started.body.reference });
    const payments = await ctx.prisma.payment.count({
      where: { reference: started.body.reference, status: 'succeeded' },
    });
    expect(payments).toBe(1);

    const kojo = await login(ctx.app, 'kojo@northstar-agency.test', 'Agency-Pass-1', 'reseller');
    const child = await ctx.prisma.tenant.findUniqueOrThrow({ where: { slug: 'kejetia-shop' } });
    const transfer = await request(ctx.app.getHttpServer())
      .post('/api/v1/reseller/transfers')
      .set(auth(kojo.accessToken, kojo.defaultTenantId))
      .set('Idempotency-Key', 'move-1')
      .send({ childTenantId: child.id, amountPesewas: 500, reason: 'Float for the shop' });
    expect(transfer.status).toBe(201);
    const wallet = await ctx.prisma.wallet.findUniqueOrThrow({ where: { tenantId: child.id } });
    expect(wallet.availableBalancePesewas).toBe(4_500n);
  });

  it('accepts the demo API key and blocks a suppressed number', async () => {
    const key = 'thub_demo_ama_send_7f3a9c1e4b8d';
    const balance = await request(ctx.app.getHttpServer())
      .get('/api/v1/balance')
      .set('Authorization', `Bearer ${key}`);
    expect(balance.status).toBe(200);
    expect(balance.body.currency).toBe('GHS');

    const ama = await login(ctx.app, 'ama@accra-provisions.test', 'Market-Pass-1');
    const stopped = await request(ctx.app.getHttpServer())
      .post('/api/v1/messages')
      .set(auth(ama.accessToken, ama.defaultTenantId))
      .set('Idempotency-Key', 'stopped')
      .send({ senderId: 'ACCRAPRO', body: 'Promo', recipients: ['0271234567'] });
    expect(stopped.status).toBe(400);
  });
});
