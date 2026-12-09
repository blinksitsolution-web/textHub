import { createPrismaClient } from './prisma/create-client';
import { loadEnvFile } from './config/load-env';
import { startOutboxPublisher } from './outbox-publisher';

loadEnvFile();

async function main(): Promise<void> {
  const prisma = createPrismaClient();
  const publisher = startOutboxPublisher(prisma);

  const shutdown = async () => {
    await publisher.stop();
    await prisma.$disconnect();
    process.exit(0);
  };
  process.on('SIGINT', () => void shutdown());
  process.on('SIGTERM', () => void shutdown());
}

void main();
