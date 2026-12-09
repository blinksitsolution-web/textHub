import { PrismaClient } from '../generated/prisma/client';
import * as argon2 from 'argon2';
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
    update: { fullName, passwordHash, status: 'active' },
    create: { email, fullName, passwordHash, status: 'active' },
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

  await ensureDemoAccount(prisma, {
    email: 'kojo@northstar-agency.test',
    password: 'Agency-Pass-1',
    fullName: 'Kojo Mensah',
    slug: 'northstar-agency',
    organisationName: 'Northstar Agency',
    type: 'reseller',
    parentId: tenant.id,
    approvedByUserId: user.id,
  });
}

async function ensureDemoAccount(
  prisma: PrismaClient,
  input: {
    email: string;
    password: string;
    fullName: string;
    slug: string;
    organisationName: string;
    type: 'direct' | 'reseller';
    parentId: string;
    approvedByUserId: string;
  },
): Promise<void> {
  const passwordHash = await argon2.hash(input.password, { type: argon2.argon2id });
  const owner = await prisma.user.upsert({
    where: { email: input.email },
    update: { fullName: input.fullName, passwordHash, status: 'active' },
    create: { email: input.email, fullName: input.fullName, passwordHash, status: 'active' },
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
}
