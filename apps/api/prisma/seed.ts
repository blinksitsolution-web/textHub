import { loadEnvFile } from '../src/config/load-env';
import { seedFoundation } from '../src/database/seed';
import { createPrismaClient } from '../src/prisma/create-client';

loadEnvFile();

async function main(): Promise<void> {
  const prisma = createPrismaClient();
  try {
    await seedFoundation(prisma);
    const email = (process.env.SEED_ADMIN_EMAIL ?? 'admin@blinksit.local').toLowerCase();
    console.log(`Seeded platform owner ${email} for Blinks IT Solution.`);
  } finally {
    await prisma.$disconnect();
  }
}

void main();
