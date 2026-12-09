import { createPrismaClient } from './prisma/create-client';
import { loadEnvFile } from './config/load-env';
import { startOutboxPublisher } from './outbox-publisher';
import { startPlatformJobs } from './jobs/platform-jobs';

loadEnvFile();

async function main(): Promise<void> {
  const prisma = createPrismaClient();
  const publisher = startOutboxPublisher(prisma);
  const jobs = startPlatformJobs(prisma);

  const shutdown = async () => {
    jobs.stop();
    await publisher.stop();
    await prisma.$disconnect();
    process.exit(0);
  };
  process.on('SIGINT', () => void shutdown());
  process.on('SIGTERM', () => void shutdown());
}

void main();
