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
}
