import type { PrismaClient } from '../generated/prisma/client';
import { runDueCampaigns } from '../domain/messaging';
import { deliverDueWebhooks } from '../domain/webhooks';

export interface PlatformJobs {
  stop: () => void;
}

export function startPlatformJobs(prisma: PrismaClient): PlatformJobs {
  const timer = setInterval(() => {
    void runPlatformJobs(prisma).catch((error: unknown) => {
      console.error(
        JSON.stringify({
          msg: 'platform_jobs_failed',
          error: error instanceof Error ? error.message : 'unknown',
        }),
      );
    });
  }, 4_000);
  console.log(JSON.stringify({ msg: 'platform_jobs_started' }));
  return { stop: () => clearInterval(timer) };
}

export async function runPlatformJobs(prisma: PrismaClient): Promise<void> {
  await runDueCampaigns(prisma);
  await deliverDueWebhooks(prisma);
}
