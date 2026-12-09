import type { LedgerAccountType, Prisma, PrismaClient } from '../generated/prisma/client';

type Db = Prisma.TransactionClient | PrismaClient;

export async function provisionTenantFinancials(
  db: Db,
  tenantId: string,
  tenantName: string,
): Promise<void> {
  await db.wallet.upsert({
    where: { tenantId },
    update: {},
    create: {
      tenantId,
      currency: 'GHS',
      status: 'active',
      availableBalancePesewas: 0n,
      reservedBalancePesewas: 0n,
    },
  });

  const accounts: Array<{ code: string; type: LedgerAccountType; name: string }> = [
    {
      code: `wallet:${tenantId}:available`,
      type: 'customer_wallet_available',
      name: `${tenantName} available balance`,
    },
    {
      code: `wallet:${tenantId}:reserved`,
      type: 'customer_wallet_reserved',
      name: `${tenantName} reserved balance`,
    },
  ];

  for (const account of accounts) {
    await db.ledgerAccount.upsert({
      where: { code: account.code },
      update: { name: account.name },
      create: { ...account, tenantId, currency: 'GHS' },
    });
  }
}

export async function provisionPlatformFinancials(db: Db): Promise<void> {
  const accounts: Array<{ code: string; type: LedgerAccountType; name: string }> = [
    { code: 'platform:revenue:GHS', type: 'platform_revenue', name: 'TextHub platform revenue' },
    { code: 'platform:cogs:GHS', type: 'platform_cogs', name: 'TextHub provider cost' },
    { code: 'platform:suspense:GHS', type: 'platform_suspense', name: 'TextHub suspense' },
    { code: 'provider:hubtel:prepaid:GHS', type: 'provider_prepaid', name: 'Hubtel prepaid' },
    { code: 'provider:hubtel:payable:GHS', type: 'provider_payable', name: 'Hubtel payable' },
    { code: 'provider:advest:prepaid:GHS', type: 'provider_prepaid', name: 'Advest prepaid' },
    { code: 'provider:advest:payable:GHS', type: 'provider_payable', name: 'Advest payable' },
  ];

  for (const account of accounts) {
    await db.ledgerAccount.upsert({
      where: { code: account.code },
      update: {},
      create: { ...account, currency: 'GHS' },
    });
  }

  await db.providerAccount.upsert({
    where: { providerCode: 'hubtel' },
    update: {},
    create: {
      providerCode: 'hubtel',
      displayName: 'Hubtel',
      currency: 'GHS',
      status: 'not_configured',
      prepaidBalancePesewas: 0n,
      payableBalancePesewas: 0n,
      notes:
        'Account row only. The adapter waits for current official Hubtel documentation and sandbox credentials.',
    },
  });

  await db.providerAccount.upsert({
    where: { providerCode: 'advest' },
    update: {},
    create: {
      providerCode: 'advest',
      displayName: 'Advest',
      currency: 'GHS',
      status: 'not_configured',
      prepaidBalancePesewas: 0n,
      payableBalancePesewas: 0n,
      notes:
        'Not configured. Official Advest documentation has not been provided. No API details are stored.',
    },
  });
}
