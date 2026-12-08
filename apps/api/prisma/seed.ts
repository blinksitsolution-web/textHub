import { PrismaClient } from '@prisma/client';
import { loadEnvFile } from '../src/config/load-env';
import { seedFoundation } from '../src/database/seed';

loadEnvFile();

async function main(): Promise<void> {
  const prisma = new PrismaClient();
  try {
    await seedFoundation(prisma);
    const email = (process.env.SEED_ADMIN_EMAIL ?? 'admin@blinksit.local').toLowerCase();
    console.log(`Seeded platform owner ${email} for Blinks IT Solution.`);
  } finally {
    await prisma.$disconnect();
  }
}

void main();
