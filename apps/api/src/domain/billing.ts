import { createHmac, randomUUID, timingSafeEqual } from 'crypto';
import type { PaymentProvider, PrismaClient } from '../generated/prisma/client';
import { ghsDecimal, postLedger } from './ledger';

export async function startTopUp(
  db: PrismaClient,
  input: {
    tenantId: string;
    amountPesewas: bigint;
    provider: PaymentProvider;
    email: string;
    idempotencyKey: string;
    promoCode?: string;
  },
): Promise<{
  id: string;
  checkoutUrl: string | null;
  provider: PaymentProvider;
  reference: string;
  sandbox: boolean;
}> {
  const existing = await db.payment.findUnique({ where: { idempotencyKey: input.idempotencyKey } });
  if (existing) {
    return {
      id: existing.id,
      checkoutUrl: existing.checkoutUrl,
      provider: existing.provider,
      reference: existing.reference,
      sandbox:
        existing.provider === 'mock' || existing.checkoutUrl?.startsWith('sandbox:') === true,
    };
  }
  const promoCode = await assertPromo(db, input.tenantId, input.promoCode);
  const reference = `th_${randomUUID().replace(/-/g, '').slice(0, 24)}`;
  const live = await liveCheckout(input.provider, {
    amountPesewas: input.amountPesewas,
    email: input.email,
    reference,
  });
  const payment = await db.payment.create({
    data: {
      tenantId: input.tenantId,
      provider: live.sandbox ? 'mock' : input.provider,
      amountPesewas: input.amountPesewas,
      email: input.email,
      promoCode,
      reference,
      idempotencyKey: input.idempotencyKey,
      checkoutUrl: live.checkoutUrl,
      providerRef: live.providerRef,
      raw: live.raw,
    },
  });
  return {
    id: payment.id,
    checkoutUrl: payment.checkoutUrl,
    provider: payment.provider,
    reference: payment.reference,
    sandbox: live.sandbox,
  };
}

async function liveCheckout(
  provider: PaymentProvider,
  input: { amountPesewas: bigint; email: string; reference: string },
): Promise<{
  checkoutUrl: string | null;
  providerRef: string | null;
  sandbox: boolean;
  raw: object;
}> {
  if (provider === 'paystack' && process.env.PAYSTACK_SECRET_KEY) {
    const response = await fetch('https://api.paystack.co/transaction/initialize', {
      method: 'POST',
      headers: {
        authorization: `Bearer ${process.env.PAYSTACK_SECRET_KEY}`,
        'content-type': 'application/json',
      },
      body: JSON.stringify({
        email: input.email,
        amount: Number(input.amountPesewas),
        currency: 'GHS',
        reference: input.reference,
        callback_url: `${process.env.WEB_ORIGIN ?? 'http://127.0.0.1:3000'}/wallet`,
      }),
    });
    const payload = (await response.json()) as {
      status?: boolean;
      data?: { authorization_url?: string; reference?: string };
    };
    if (!response.ok || !payload.status || !payload.data?.authorization_url) {
      throw new Error('Paystack did not start a checkout.');
    }
    return {
      checkoutUrl: payload.data.authorization_url,
      providerRef: payload.data.reference ?? input.reference,
      sandbox: false,
      raw: payload,
    };
  }
  if (
    provider === 'hubtel' &&
    process.env.HUBTEL_API_ID &&
    process.env.HUBTEL_API_KEY &&
    process.env.HUBTEL_COLLECTION_ACCOUNT
  ) {
    const token = process.env.HUBTEL_CALLBACK_TOKEN ?? '';
    const api = process.env.API_PUBLIC_URL ?? 'http://127.0.0.1:4000';
    const body = JSON.stringify({
      totalAmount: Number(ghsDecimal(input.amountPesewas)),
      description: 'TextHub wallet top up',
      callbackUrl: `${api}/api/v1/payments/hubtel/webhook?token=${encodeURIComponent(token)}`,
      returnUrl: `${process.env.WEB_ORIGIN ?? 'http://127.0.0.1:3000'}/wallet`,
      cancellationUrl: `${process.env.WEB_ORIGIN ?? 'http://127.0.0.1:3000'}/wallet`,
      merchantAccountNumber: process.env.HUBTEL_COLLECTION_ACCOUNT,
      clientReference: input.reference.slice(0, 32),
      payeeEmail: input.email,
    });
    const response = await fetch('https://payproxyapi.hubtel.com/items/initiate', {
      method: 'POST',
      headers: {
        authorization: `Basic ${Buffer.from(`${process.env.HUBTEL_API_ID}:${process.env.HUBTEL_API_KEY}`).toString('base64')}`,
        'content-type': 'application/json',
      },
      body,
    });
    const payload = (await response.json()) as {
      responseCode?: string;
      data?: { checkoutUrl?: string; checkoutId?: string };
    };
    if (payload.responseCode !== '0000' || !payload.data?.checkoutUrl) {
      throw new Error('Hubtel did not start a checkout.');
    }
    return {
      checkoutUrl: payload.data.checkoutUrl,
      providerRef: payload.data.checkoutId ?? null,
      sandbox: false,
      raw: payload,
    };
  }
  return {
    checkoutUrl: `sandbox:${input.reference}`,
    providerRef: null,
    sandbox: true,
    raw: { mode: 'sandbox', requestedProvider: provider },
  };
}

export function paystackSignature(rawBody: string, secret: string): string {
  return createHmac('sha512', secret).update(rawBody).digest('hex');
}

export function signaturesMatch(expected: string, given: string): boolean {
  const a = Buffer.from(expected);
  const b = Buffer.from(given);
  return a.length === b.length && timingSafeEqual(a, b);
}

export async function creditPayment(
  db: PrismaClient,
  reference: string,
  evidence: object,
): Promise<boolean> {
  const payment = await db.payment.findUnique({ where: { reference } });
  if (!payment || payment.status === 'succeeded') return false;
  await db.$transaction(async (tx) => {
    const current = await tx.payment.findUnique({ where: { id: payment.id } });
    if (!current || current.status === 'succeeded') return;
    const posted = await postLedger(tx, {
      idempotencyKey: `payment:${current.id}`,
      kind: 'wallet_topup',
      description: `Wallet top-up ${current.reference}`,
      referenceType: 'payment',
      referenceId: current.id,
      metadata: { provider: current.provider },
      lines: [
        {
          accountCode: 'platform:suspense:GHS',
          direction: 'debit',
          amountPesewas: current.amountPesewas,
        },
        {
          accountCode: `wallet:${current.tenantId}:available`,
          direction: 'credit',
          amountPesewas: current.amountPesewas,
        },
      ],
      wallets: [
        { tenantId: current.tenantId, availableDelta: current.amountPesewas, reservedDelta: 0n },
      ],
    });
    await tx.payment.update({
      where: { id: current.id },
      data: { status: 'succeeded', paidAt: new Date(), raw: evidence },
    });
    const count = await tx.invoice.count();
    await tx.invoice.create({
      data: {
        tenantId: current.tenantId,
        number: `TH-${new Date().getUTCFullYear()}-${String(count + 1).padStart(5, '0')}`,
        kind: 'topup',
        amountPesewas: current.amountPesewas,
        description: `Wallet top-up ${current.reference}`,
        paymentId: current.id,
        ledgerTransactionId: posted.transactionId,
      },
    });
    if (current.promoCode) {
      const promo = await tx.promotion.findUnique({ where: { code: current.promoCode } });
      const used = promo
        ? await tx.promotionRedemption.findFirst({
            where: { promotionId: promo.id, tenantId: current.tenantId },
          })
        : null;
      if (promo?.active && !used) {
        await postLedger(tx, {
          idempotencyKey: `promo:${current.id}`,
          kind: 'promo_bonus',
          description: `Bonus ${promo.code}`,
          referenceType: 'payment',
          referenceId: current.id,
          lines: [
            {
              accountCode: 'platform:suspense:GHS',
              direction: 'debit',
              amountPesewas: promo.bonusPesewas,
            },
            {
              accountCode: `wallet:${current.tenantId}:available`,
              direction: 'credit',
              amountPesewas: promo.bonusPesewas,
            },
          ],
          wallets: [
            { tenantId: current.tenantId, availableDelta: promo.bonusPesewas, reservedDelta: 0n },
          ],
        });
        await tx.promotionRedemption.create({
          data: {
            promotionId: promo.id,
            tenantId: current.tenantId,
            paymentId: current.id,
            bonusPesewas: promo.bonusPesewas,
          },
        });
        await tx.promotion.update({
          where: { id: promo.id },
          data: { redeemedCount: { increment: 1 } },
        });
      }
    }
  });
  return true;
}

async function assertPromo(
  db: PrismaClient,
  tenantId: string,
  code?: string,
): Promise<string | null> {
  const trimmed = code?.trim();
  if (!trimmed) return null;
  const promo = await db.promotion.findUnique({ where: { code: trimmed.toUpperCase() } });
  if (!promo || !promo.active || (promo.expiresAt && promo.expiresAt.getTime() < Date.now())) {
    throw new Error('That promotion code is not active.');
  }
  const used = await db.promotionRedemption.findFirst({
    where: { promotionId: promo.id, tenantId },
  });
  if (used) throw new Error('This organisation has already used that code.');
  return promo.code;
}

export async function refundPayment(
  db: PrismaClient,
  input: { paymentId: string; amountPesewas: bigint; reason: string; actorUserId: string },
): Promise<{ id: string }> {
  const payment = await db.payment.findUnique({
    where: { id: input.paymentId },
    include: { refunds: true },
  });
  if (!payment || payment.status !== 'succeeded') {
    throw new Error('Only a completed payment can be refunded.');
  }
  const refunded = payment.refunds.reduce((sum, row) => sum + row.amountPesewas, 0n);
  if (refunded + input.amountPesewas > payment.amountPesewas) {
    throw new Error('The refund is larger than the amount still available on this payment.');
  }
  return db.$transaction(async (tx) => {
    await postLedger(tx, {
      idempotencyKey: `refund:${payment.id}:${refunded + input.amountPesewas}`,
      kind: 'refund',
      description: input.reason,
      actorUserId: input.actorUserId,
      referenceType: 'payment',
      referenceId: payment.id,
      lines: [
        {
          accountCode: `wallet:${payment.tenantId}:available`,
          direction: 'debit',
          amountPesewas: input.amountPesewas,
        },
        {
          accountCode: 'platform:suspense:GHS',
          direction: 'credit',
          amountPesewas: input.amountPesewas,
        },
      ],
      wallets: [
        { tenantId: payment.tenantId, availableDelta: -input.amountPesewas, reservedDelta: 0n },
      ],
    });
    const row = await tx.refund.create({
      data: {
        paymentId: payment.id,
        tenantId: payment.tenantId,
        amountPesewas: input.amountPesewas,
        reason: input.reason,
        actorUserId: input.actorUserId,
      },
    });
    const count = await tx.invoice.count();
    await tx.invoice.create({
      data: {
        tenantId: payment.tenantId,
        number: `TH-${new Date().getUTCFullYear()}-${String(count + 1).padStart(5, '0')}`,
        kind: 'refund',
        amountPesewas: input.amountPesewas,
        description: input.reason,
        paymentId: payment.id,
      },
    });
    return { id: row.id };
  });
}

export async function postAdjustment(
  db: PrismaClient,
  input: {
    tenantId: string;
    direction: 'credit' | 'debit';
    amountPesewas: bigint;
    reason: string;
    actorUserId: string;
    adjustmentId: string;
  },
): Promise<void> {
  const credit = input.direction === 'credit';
  await db.$transaction(async (tx) => {
    await postLedger(tx, {
      idempotencyKey: `adjustment:${input.adjustmentId}`,
      kind: credit ? 'manual_credit' : 'manual_debit',
      description: input.reason,
      actorUserId: input.actorUserId,
      referenceType: 'adjustment',
      referenceId: input.adjustmentId,
      lines: credit
        ? [
            {
              accountCode: 'platform:suspense:GHS',
              direction: 'debit',
              amountPesewas: input.amountPesewas,
            },
            {
              accountCode: `wallet:${input.tenantId}:available`,
              direction: 'credit',
              amountPesewas: input.amountPesewas,
            },
          ]
        : [
            {
              accountCode: `wallet:${input.tenantId}:available`,
              direction: 'debit',
              amountPesewas: input.amountPesewas,
            },
            {
              accountCode: 'platform:suspense:GHS',
              direction: 'credit',
              amountPesewas: input.amountPesewas,
            },
          ],
      wallets: [
        {
          tenantId: input.tenantId,
          availableDelta: credit ? input.amountPesewas : -input.amountPesewas,
          reservedDelta: 0n,
        },
      ],
    });
    await tx.walletAdjustment.update({
      where: { id: input.adjustmentId },
      data: { status: 'posted', postedAt: new Date(), approvedById: input.actorUserId },
    });
    const count = await tx.invoice.count();
    await tx.invoice.create({
      data: {
        tenantId: input.tenantId,
        number: `TH-${new Date().getUTCFullYear()}-${String(count + 1).padStart(5, '0')}`,
        kind: 'adjustment',
        amountPesewas: input.amountPesewas,
        description: input.reason,
      },
    });
  });
}

export async function transferCredit(
  db: PrismaClient,
  input: {
    resellerTenantId: string;
    childTenantId: string;
    amountPesewas: bigint;
    reason: string;
    actorUserId: string;
    idempotencyKey: string;
  },
): Promise<{ id: string }> {
  const existing = await db.creditTransfer.findUnique({
    where: { idempotencyKey: input.idempotencyKey },
  });
  if (existing) return { id: existing.id };
  const child = await db.tenant.findFirst({
    where: { id: input.childTenantId, parentId: input.resellerTenantId, type: 'child' },
  });
  if (!child) throw new Error('That child account is not yours.');
  return db.$transaction(async (tx) => {
    await postLedger(tx, {
      idempotencyKey: `transfer:${input.idempotencyKey}`,
      kind: 'reseller_transfer',
      description: input.reason,
      actorUserId: input.actorUserId,
      lines: [
        {
          accountCode: `wallet:${input.resellerTenantId}:available`,
          direction: 'debit',
          amountPesewas: input.amountPesewas,
        },
        {
          accountCode: `wallet:${input.childTenantId}:available`,
          direction: 'credit',
          amountPesewas: input.amountPesewas,
        },
      ],
      wallets: [
        {
          tenantId: input.resellerTenantId,
          availableDelta: -input.amountPesewas,
          reservedDelta: 0n,
        },
        { tenantId: input.childTenantId, availableDelta: input.amountPesewas, reservedDelta: 0n },
      ],
    });
    const row = await tx.creditTransfer.create({
      data: {
        resellerTenantId: input.resellerTenantId,
        childTenantId: input.childTenantId,
        amountPesewas: input.amountPesewas,
        reason: input.reason,
        actorUserId: input.actorUserId,
        idempotencyKey: input.idempotencyKey,
      },
    });
    return { id: row.id };
  });
}
