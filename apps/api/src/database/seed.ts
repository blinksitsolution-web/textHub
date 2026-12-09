import { createHash } from 'crypto';
import { PrismaClient } from '../generated/prisma/client';
import * as argon2 from 'argon2';
import { postLedger } from '../domain/ledger';
import { createAndDispatch, receiveInbound } from '../domain/messaging';
import { provisionPlatformFinancials, provisionTenantFinancials } from './financials';

export async function seedFoundation(prisma: PrismaClient): Promise<void> {
  const email = (process.env.SEED_ADMIN_EMAIL ?? 'admin@blinksit.local').toLowerCase();
  const password = process.env.SEED_ADMIN_PASSWORD ?? 'ChangeMe-Admin-1';
  const fullName = process.env.SEED_ADMIN_NAME ?? 'Platform Admin';
  const passwordHash = await argon2.hash(password, { type: argon2.argon2id });

  const tenant = await prisma.tenant.upsert({
    where: { slug: 'blinks-it-solution' },
    update: {
      name: 'Blinks IT Solution',
      legalName: 'Blinks IT Solution',
      type: 'platform',
      status: 'active',
    },
    create: {
      slug: 'blinks-it-solution',
      name: 'Blinks IT Solution',
      legalName: 'Blinks IT Solution',
      type: 'platform',
      status: 'active',
      countryCode: 'GH',
      timezone: 'Africa/Accra',
    },
  });

  const user = await prisma.user.upsert({
    where: { email },
    update: { fullName, passwordHash, status: 'active', emailVerifiedAt: new Date() },
    create: { email, fullName, passwordHash, status: 'active', emailVerifiedAt: new Date() },
  });

  await prisma.membership.upsert({
    where: { tenantId_userId: { tenantId: tenant.id, userId: user.id } },
    update: { role: 'platform_owner', status: 'active' },
    create: { tenantId: tenant.id, userId: user.id, role: 'platform_owner', status: 'active' },
  });

  await provisionTenantFinancials(prisma, tenant.id, tenant.name);
  await provisionPlatformFinancials(prisma);

  await ensureDemoAccount(prisma, {
    email: 'ama@accra-provisions.test',
    password: 'Market-Pass-1',
    fullName: 'Ama Mensah',
    slug: 'accra-provisions',
    organisationName: 'Accra Provisions',
    type: 'direct',
    parentId: tenant.id,
    approvedByUserId: user.id,
  });

  const reseller = await ensureDemoAccount(prisma, {
    email: 'kojo@northstar-agency.test',
    password: 'Agency-Pass-1',
    fullName: 'Kojo Mensah',
    slug: 'northstar-agency',
    organisationName: 'Northstar Agency',
    type: 'reseller',
    parentId: tenant.id,
    approvedByUserId: user.id,
  });

  await seedCommerce(prisma, user.id, reseller.tenantId, reseller.userId);
}

async function ensureDemoAccount(
  prisma: PrismaClient,
  input: {
    email: string;
    password: string;
    fullName: string;
    slug: string;
    organisationName: string;
    type: 'direct' | 'reseller' | 'child';
    parentId: string;
    approvedByUserId: string;
  },
): Promise<{ tenantId: string; userId: string }> {
  const passwordHash = await argon2.hash(input.password, { type: argon2.argon2id });
  const owner = await prisma.user.upsert({
    where: { email: input.email },
    update: {
      fullName: input.fullName,
      passwordHash,
      status: 'active',
      emailVerifiedAt: new Date(),
    },
    create: {
      email: input.email,
      fullName: input.fullName,
      passwordHash,
      status: 'active',
      emailVerifiedAt: new Date(),
    },
  });
  const organisation = await prisma.tenant.upsert({
    where: { slug: input.slug },
    update: {
      name: input.organisationName,
      legalName: input.organisationName,
      type: input.type,
      status: 'active',
      parentId: input.parentId,
      approvedAt: new Date(),
      approvedByUserId: input.approvedByUserId,
    },
    create: {
      slug: input.slug,
      name: input.organisationName,
      legalName: input.organisationName,
      type: input.type,
      status: 'active',
      parentId: input.parentId,
      countryCode: 'GH',
      timezone: 'Africa/Accra',
      createdByUserId: owner.id,
      approvedAt: new Date(),
      approvedByUserId: input.approvedByUserId,
    },
  });
  await prisma.membership.upsert({
    where: { tenantId_userId: { tenantId: organisation.id, userId: owner.id } },
    update: { role: 'owner', status: 'active' },
    create: { tenantId: organisation.id, userId: owner.id, role: 'owner', status: 'active' },
  });
  await provisionTenantFinancials(prisma, organisation.id, organisation.name);
  return { tenantId: organisation.id, userId: owner.id };
}

const NETWORKS = ['mtn', 'telecel', 'airteltigo', 'unknown'] as const;

async function seedCommerce(
  prisma: PrismaClient,
  adminId: string,
  resellerId: string,
  resellerUserId: string,
): Promise<void> {
  const wholesale = await prisma.providerRate.count();
  if (wholesale === 0) {
    for (const network of NETWORKS) {
      const gsm = network === 'airteltigo' ? 5n : network === 'unknown' ? 6n : 4n;
      await prisma.providerRate.create({
        data: { providerCode: 'hubtel', network, encoding: 'gsm7', pesewasPerSegment: gsm },
      });
      await prisma.providerRate.create({
        data: { providerCode: 'hubtel', network, encoding: 'ucs2', pesewasPerSegment: gsm * 2n },
      });
    }
  }

  const retail = await prisma.pricePlan.upsert({
    where: { id: await defaultPlanId(prisma) },
    update: { name: 'Ghana retail', isDefault: true },
    create: { name: 'Ghana retail', isDefault: true, currency: 'GHS' },
  });
  await ensureRates(prisma, retail.id, 2n);
  const childPlan = await prisma.pricePlan.upsert({
    where: { id: await namedPlanId(prisma, 'Northstar child retail', resellerId) },
    update: {},
    create: { name: 'Northstar child retail', ownerTenantId: resellerId, currency: 'GHS' },
  });
  await ensureRates(prisma, childPlan.id, 3n);

  const ama = await prisma.tenant.findUniqueOrThrow({ where: { slug: 'accra-provisions' } });
  const amaUser = await prisma.user.findUniqueOrThrow({
    where: { email: 'ama@accra-provisions.test' },
  });
  await prisma.tenant.update({ where: { id: ama.id }, data: { pricePlanId: retail.id } });
  await prisma.tenant.update({ where: { id: resellerId }, data: { pricePlanId: retail.id } });

  const child = await ensureDemoAccount(prisma, {
    email: 'efua@kejetia-shop.test',
    password: 'Shop-Pass-1',
    fullName: 'Efua Boateng',
    slug: 'kejetia-shop',
    organisationName: 'Kejetia Shop',
    type: 'child',
    parentId: resellerId,
    approvedByUserId: adminId,
  });
  await prisma.tenant.update({
    where: { id: child.tenantId },
    data: { pricePlanId: childPlan.id },
  });

  await prisma.providerRoute.upsert({
    where: { id: await globalRouteId(prisma) },
    update: { primaryProvider: 'hubtel', fallbackProvider: null },
    create: { primaryProvider: 'hubtel', fallbackProvider: null },
  });
  await prisma.providerAccount.update({
    where: { providerCode: 'hubtel' },
    data: {
      status: 'mock',
      notes:
        'Sandbox adapter is active until HUBTEL_SMS_CLIENT_ID and HUBTEL_SMS_CLIENT_SECRET are set.',
    },
  });
  await prisma.systemSetting.upsert({
    where: { key: 'dual_approval_pesewas' },
    update: { value: 50000 },
    create: { key: 'dual_approval_pesewas', value: 50000 },
  });

  await postLedger(prisma, {
    idempotencyKey: 'seed:provider-float',
    kind: 'provider_float',
    description: 'Demo Hubtel prepaid float',
    lines: [
      { accountCode: 'provider:hubtel:prepaid:GHS', direction: 'debit', amountPesewas: 1_000_000n },
      { accountCode: 'platform:suspense:GHS', direction: 'credit', amountPesewas: 1_000_000n },
    ],
  });
  await creditTenant(prisma, ama.id, 25_000n, 'seed:ama-topup', 'Demo opening balance');
  await creditTenant(prisma, resellerId, 80_000n, 'seed:kojo-topup', 'Demo reseller balance');

  await prisma.tenantBranding.upsert({
    where: { tenantId: resellerId },
    update: {
      displayName: 'Northstar SMS',
      primaryColor: '#0f6e56',
      customDomain: 'sms.northstar.test',
    },
    create: {
      tenantId: resellerId,
      displayName: 'Northstar SMS',
      primaryColor: '#0f6e56',
      customDomain: 'sms.northstar.test',
    },
  });

  await prisma.senderId.upsert({
    where: { tenantId_value: { tenantId: ama.id, value: 'ACCRAPRO' } },
    update: { status: 'approved' },
    create: {
      tenantId: ama.id,
      value: 'ACCRAPRO',
      purpose: 'Customer notices',
      status: 'approved',
    },
  });
  await prisma.senderId.upsert({
    where: { tenantId_value: { tenantId: resellerId, value: 'NORTHSTAR' } },
    update: { status: 'approved' },
    create: {
      tenantId: resellerId,
      value: 'NORTHSTAR',
      purpose: 'Agency alerts',
      status: 'approved',
    },
  });
  await prisma.senderId.upsert({
    where: { tenantId_value: { tenantId: child.tenantId, value: 'KEJETIA' } },
    update: { status: 'pending' },
    create: {
      tenantId: child.tenantId,
      value: 'KEJETIA',
      purpose: 'Shop promotions',
      status: 'pending',
    },
  });

  const contact = await prisma.contact.upsert({
    where: { tenantId_phoneE164: { tenantId: ama.id, phoneE164: '+233241234567' } },
    update: { name: 'Kwame' },
    create: {
      tenantId: ama.id,
      phoneE164: '+233241234567',
      name: 'Kwame',
      fields: { city: 'Accra' },
    },
  });
  await prisma.contact.upsert({
    where: { tenantId_phoneE164: { tenantId: ama.id, phoneE164: '+233201112233' } },
    update: {},
    create: { tenantId: ama.id, phoneE164: '+233201112233', name: 'Abena' },
  });
  await prisma.suppression.upsert({
    where: { tenantId_phoneE164: { tenantId: ama.id, phoneE164: '+233271234567' } },
    update: {},
    create: { tenantId: ama.id, phoneE164: '+233271234567', reason: 'STOP', source: 'inbound' },
  });
  const group = await prisma.contactGroup.upsert({
    where: { tenantId_name: { tenantId: ama.id, name: 'Market day' } },
    update: {},
    create: { tenantId: ama.id, name: 'Market day' },
  });
  await prisma.contactGroupMember.upsert({
    where: { groupId_contactId: { groupId: group.id, contactId: contact.id } },
    update: {},
    create: { groupId: group.id, contactId: contact.id },
  });
  await prisma.messageTemplate.upsert({
    where: { tenantId_name: { tenantId: ama.id, name: 'Greeting' } },
    update: {},
    create: { tenantId: ama.id, name: 'Greeting', body: 'Hello {{name}}, your order is ready.' },
  });

  const demoKey = 'thub_demo_ama_send_7f3a9c1e4b8d';
  await prisma.apiKey.upsert({
    where: { keyHash: createHash('sha256').update(demoKey).digest('hex') },
    update: { revokedAt: null },
    create: {
      tenantId: ama.id,
      createdById: amaUser.id,
      name: 'Demo send key',
      prefix: demoKey.slice(0, 12),
      keyHash: createHash('sha256').update(demoKey).digest('hex'),
      scopes: ['send', 'balance', 'status', 'otp'],
    },
  });

  const alreadySent = await prisma.message.count({ where: { tenantId: ama.id } });
  if (alreadySent === 0) {
    await createAndDispatch(prisma, {
      tenantId: ama.id,
      actorUserId: amaUser.id,
      senderId: 'ACCRAPRO',
      body: 'Hello {{name}}, the market delivery leaves at 4pm.',
      recipients: ['0241234567', '0201112233'],
      campaignName: 'Market reminder',
    });
    await prisma.creditTransfer.deleteMany({ where: { idempotencyKey: 'seed:kojo-to-kejetia' } });
    await postLedger(prisma, {
      idempotencyKey: 'seed:kojo-to-kejetia',
      kind: 'reseller_transfer',
      description: 'Opening credit for Kejetia Shop',
      actorUserId: resellerUserId,
      lines: [
        {
          accountCode: `wallet:${resellerId}:available`,
          direction: 'debit',
          amountPesewas: 4_000n,
        },
        {
          accountCode: `wallet:${child.tenantId}:available`,
          direction: 'credit',
          amountPesewas: 4_000n,
        },
      ],
      wallets: [
        { tenantId: resellerId, availableDelta: -4_000n, reservedDelta: 0n },
        { tenantId: child.tenantId, availableDelta: 4_000n, reservedDelta: 0n },
      ],
    });
    await prisma.creditTransfer.upsert({
      where: { idempotencyKey: 'seed:kojo-to-kejetia' },
      update: {},
      create: {
        resellerTenantId: resellerId,
        childTenantId: child.tenantId,
        amountPesewas: 4_000n,
        reason: 'Opening credit for Kejetia Shop',
        actorUserId: resellerUserId,
        idempotencyKey: 'seed:kojo-to-kejetia',
      },
    });
  }

  const inbound = await prisma.inboundMessage.count({ where: { tenantId: ama.id } });
  if (inbound === 0) {
    await receiveInbound(prisma, {
      from: '0241234567',
      toSender: 'ACCRAPRO',
      body: 'Thanks',
      provider: 'hubtel',
    });
  }

  const pending = await prisma.walletAdjustment.findFirst({
    where: { tenantId: ama.id, reason: 'Demo high-value debit awaiting a second admin' },
  });
  if (!pending) {
    await prisma.walletAdjustment.create({
      data: {
        tenantId: ama.id,
        direction: 'debit',
        amountPesewas: 60_000n,
        reason: 'Demo high-value debit awaiting a second admin',
        requestedById: adminId,
        status: 'pending',
      },
    });
  }

  const tomorrow = new Date(Date.now() + 86_400_000);
  const scheduled = await prisma.campaign.findFirst({
    where: { tenantId: ama.id, name: 'Saturday opening' },
  });
  if (!scheduled) {
    await prisma.campaign.create({
      data: {
        tenantId: ama.id,
        name: 'Saturday opening',
        body: 'We open at 7am on Saturday.',
        senderId: 'ACCRAPRO',
        status: 'scheduled',
        scheduleAt: tomorrow,
        recurrence: 'weekly',
        recipientCount: 1,
        audience: ['+233241234567'],
        createdByUserId: amaUser.id,
      },
    });
  }

  await seedOwnerDesk(prisma, ama.id, resellerId);
}

async function creditTenant(
  prisma: PrismaClient,
  tenantId: string,
  amount: bigint,
  key: string,
  description: string,
) {
  const posted = await postLedger(prisma, {
    idempotencyKey: key,
    kind: 'wallet_topup',
    description,
    lines: [
      { accountCode: 'platform:suspense:GHS', direction: 'debit', amountPesewas: amount },
      { accountCode: `wallet:${tenantId}:available`, direction: 'credit', amountPesewas: amount },
    ],
    wallets: [{ tenantId, availableDelta: amount, reservedDelta: 0n }],
  });
  const existing = await prisma.invoice.findFirst({
    where: { ledgerTransactionId: posted.transactionId },
  });
  if (!existing) {
    const count = await prisma.invoice.count();
    await prisma.invoice.create({
      data: {
        tenantId,
        number: `TH-DEMO-${String(count + 1).padStart(4, '0')}`,
        kind: 'topup',
        amountPesewas: amount,
        description,
        ledgerTransactionId: posted.transactionId,
      },
    });
  }
}

async function ensureRates(prisma: PrismaClient, planId: string, multiplier: bigint) {
  const existing = await prisma.priceRate.count({ where: { planId } });
  if (existing > 0) return;
  for (const network of NETWORKS) {
    const gsm = (network === 'airteltigo' ? 5n : network === 'unknown' ? 6n : 4n) * multiplier;
    await prisma.priceRate.create({
      data: { planId, network, encoding: 'gsm7', pesewasPerSegment: gsm },
    });
    await prisma.priceRate.create({
      data: { planId, network, encoding: 'ucs2', pesewasPerSegment: gsm * 2n },
    });
  }
}

async function defaultPlanId(prisma: PrismaClient): Promise<string> {
  const row = await prisma.pricePlan.findFirst({ where: { isDefault: true, ownerTenantId: null } });
  return row?.id ?? '00000000-0000-0000-0000-000000000001';
}

async function namedPlanId(prisma: PrismaClient, name: string, ownerId: string): Promise<string> {
  const row = await prisma.pricePlan.findFirst({ where: { name, ownerTenantId: ownerId } });
  return row?.id ?? '00000000-0000-0000-0000-000000000002';
}

async function seedOwnerDesk(prisma: PrismaClient, amaId: string, resellerId: string) {
  await prisma.tenantProfile.upsert({
    where: { tenantId: amaId },
    update: {},
    create: {
      tenantId: amaId,
      kycStatus: 'verified',
      registrationNumber: 'CS123456789',
      accountManager: 'Ama Serwaa',
      notes: 'Market trader. Verified registration on file.',
      tpsLimit: 5,
      dailyCap: 2000,
    },
  });
  await prisma.tenantProfile.upsert({
    where: { tenantId: resellerId },
    update: {},
    create: {
      tenantId: resellerId,
      kycStatus: 'submitted',
      accountManager: 'Kojo Owusu',
      notes: 'Reseller application includes a tax pin.',
      postpaid: true,
      creditLimitPesewas: 20_000n,
    },
  });
  if ((await prisma.contentRule.count()) === 0) {
    await prisma.contentRule.create({
      data: { pattern: 'casino', action: 'block', note: 'Gambling copy is refused.' },
    });
  }
  await prisma.platformBlacklist.upsert({
    where: { phoneE164: '+233551110000' },
    update: {},
    create: { phoneE164: '+233551110000', reason: 'National DND sample' },
  });
  const prefixes = [
    { prefix: '23324', network: 'mtn' as const, mcc: '620', mnc: '01' },
    { prefix: '23320', network: 'telecel' as const, mcc: '620', mnc: '02' },
    { prefix: '23327', network: 'airteltigo' as const, mcc: '620', mnc: '03' },
  ];
  for (const prefix of prefixes) {
    await prisma.networkPrefix.upsert({
      where: { prefix: prefix.prefix },
      update: {},
      create: prefix,
    });
  }
  if ((await prisma.routingRule.count()) === 0) {
    await prisma.routingRule.create({
      data: {
        name: 'Ghana MTN via Hubtel',
        network: 'mtn',
        primaryProvider: 'hubtel',
        priority: 10,
      },
    });
  }
  await prisma.creditBundle.upsert({
    where: { id: '00000000-0000-4000-8000-000000000010' },
    update: {},
    create: {
      id: '00000000-0000-4000-8000-000000000010',
      name: '200 non-expiry SMS',
      kind: 'non_expiry',
      smsCredits: 200,
      pricePesewas: 1_600n,
    },
  });
  await prisma.creditBundle.upsert({
    where: { id: '00000000-0000-4000-8000-000000000011' },
    update: {},
    create: {
      id: '00000000-0000-4000-8000-000000000011',
      name: '100 expiry SMS',
      kind: 'expiry',
      smsCredits: 100,
      pricePesewas: 600n,
      validDays: 30,
    },
  });
  await prisma.promotion.upsert({
    where: { code: 'WELCOME100' },
    update: {},
    create: {
      code: 'WELCOME100',
      bonusPesewas: 1_000n,
      note: 'Adds GHS 10.00 once a top-up is confirmed.',
    },
  });
  if ((await prisma.supportTicket.count()) === 0) {
    const ticket = await prisma.supportTicket.create({
      data: { tenantId: amaId, subject: 'Sender ID still pending on Telecel', status: 'open' },
    });
    await prisma.ticketReply.create({
      data: {
        ticketId: ticket.id,
        authorName: 'Ama Mensah',
        body: 'ACCRAPRO is approved, but Telecel still shows pending.',
        staff: false,
      },
    });
  }
  if ((await prisma.announcement.count()) === 0) {
    await prisma.announcement.create({
      data: {
        title: 'Sandbox mode',
        body: 'Hubtel sends stay in sandbox until SMS credentials are set.',
        audience: 'all',
      },
    });
  }
  await prisma.noticeTemplate.upsert({
    where: { key: 'verify-email' },
    update: {},
    create: {
      key: 'verify-email',
      channel: 'email',
      subject: 'Verify your TextHub email',
      body: 'Open {{link}}',
    },
  });
  await prisma.featureFlag.upsert({
    where: { key: 'moderate_marketing' },
    update: {},
    create: {
      key: 'moderate_marketing',
      enabled: true,
      note: 'Marketing campaigns wait for an operator.',
    },
  });
  await prisma.systemSetting.upsert({
    where: { key: 'vat_percent' },
    update: { value: 15 },
    create: { key: 'vat_percent', value: 15 },
  });
  await prisma.systemSetting.upsert({
    where: { key: 'retention_days' },
    update: { value: 365 },
    create: { key: 'retention_days', value: 365 },
  });
  await prisma.systemSetting.upsert({
    where: { key: 'provider_low_balance_pesewas' },
    update: { value: 50000 },
    create: { key: 'provider_low_balance_pesewas', value: 50000 },
  });
  const financeRole = await prisma.platformRole.upsert({
    where: { name: 'Finance' },
    update: {},
    create: {
      name: 'Finance',
      permissions: [
        'admin:finance',
        'admin:analytics',
        'admin:tenants:read',
        'audit:read:platform',
        'wallet:adjust',
      ],
    },
  });
  const financeHash = await argon2.hash('Finance-Pass-1', { type: argon2.argon2id });
  const financeUser = await prisma.user.upsert({
    where: { email: 'finance@blinksit.local' },
    update: { passwordHash: financeHash, status: 'active', emailVerifiedAt: new Date() },
    create: {
      email: 'finance@blinksit.local',
      fullName: 'Efia Owusu',
      passwordHash: financeHash,
      status: 'active',
      emailVerifiedAt: new Date(),
    },
  });
  const platform = await prisma.tenant.findUniqueOrThrow({ where: { slug: 'blinks-it-solution' } });
  await prisma.membership.upsert({
    where: { tenantId_userId: { tenantId: platform.id, userId: financeUser.id } },
    update: { role: 'platform_admin', status: 'active' },
    create: {
      tenantId: platform.id,
      userId: financeUser.id,
      role: 'platform_admin',
      status: 'active',
    },
  });
  const opening = await prisma.payment.upsert({
    where: { reference: 'th_seed_opening' },
    update: { status: 'succeeded' },
    create: {
      tenantId: amaId,
      provider: 'mock',
      status: 'succeeded',
      amountPesewas: 25_000n,
      email: 'ama@accra-provisions.test',
      reference: 'th_seed_opening',
      idempotencyKey: 'seed:payment-row',
      paidAt: new Date(),
    },
  });
  await prisma.ledgerTransaction.updateMany({
    where: { idempotencyKey: 'seed:ama-topup' },
    data: { referenceType: 'payment', referenceId: opening.id },
  });
  await prisma.platformGrant.upsert({
    where: { userId: financeUser.id },
    update: { roleId: financeRole.id },
    create: { userId: financeUser.id, roleId: financeRole.id },
  });
  if ((await prisma.reportSchedule.count()) === 0) {
    await prisma.reportSchedule.create({
      data: {
        name: 'Daily traffic',
        cadence: 'daily',
        recipient: 'admin@blinksit.local',
        nextRunAt: new Date(Date.now() - 60_000),
      },
    });
  }
  const sender = await prisma.senderId.findFirst({ where: { tenantId: amaId, value: 'ACCRAPRO' } });
  if (
    sender &&
    (await prisma.senderNetworkStatus.count({ where: { senderId: sender.id } })) === 0
  ) {
    await prisma.senderNetworkStatus.createMany({
      data: [
        { senderId: sender.id, network: 'mtn', status: 'registered' },
        { senderId: sender.id, network: 'telecel', status: 'submitted' },
        { senderId: sender.id, network: 'airteltigo', status: 'pending' },
      ],
    });
  }
  if ((await prisma.campaign.count({ where: { name: 'Easter promo review' } })) === 0) {
    await prisma.campaign.create({
      data: {
        tenantId: amaId,
        name: 'Easter promo review',
        body: 'Easter prices start Saturday.',
        senderId: 'ACCRAPRO',
        status: 'draft',
        moderation: 'pending',
        classification: 'marketing',
        recipientCount: 2,
        audience: ['+233241234567', '+233201112233'],
      },
    });
  }
}

async function globalRouteId(prisma: PrismaClient): Promise<string> {
  const row = await prisma.providerRoute.findFirst({ where: { tenantId: null } });
  return row?.id ?? '00000000-0000-0000-0000-000000000003';
}
