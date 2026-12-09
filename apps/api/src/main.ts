import { NestFactory } from '@nestjs/core';
import { AppModule } from './app.module';
import { loadEnvFile } from './config/load-env';
import { readEnv } from './config/env';
import { configureApp } from './configure-app';
import { PrismaService } from './prisma/prisma.service';

async function bootstrap(): Promise<void> {
  loadEnvFile();
  const env = readEnv();
  const app = await NestFactory.create(AppModule, { rawBody: true });
  configureApp(app);
  await app.listen(env.PORT);

  // Render's free plan has no background workers. The demo API process publishes
  // the outbox itself. Docker and local `pnpm dev` leave this unset and run apps/api/src/worker.ts.
  if (process.env.RUN_WORKER_IN_API === 'true') {
    const { startOutboxPublisher } = await import('./outbox-publisher');
    const { startPlatformJobs } = await import('./jobs/platform-jobs');
    const prisma = app.get(PrismaService);
    startOutboxPublisher(prisma);
    startPlatformJobs(prisma);
  }
}

void bootstrap();
