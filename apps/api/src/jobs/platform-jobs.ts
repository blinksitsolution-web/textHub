import type { PrismaClient } from '../generated/prisma/client';
import { runDueCampaigns } from '../domain/messaging';
import { sendDueReports } from '../domain/reports';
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
  await sendDueReports(prisma);
  await applyRetention(prisma);
}

async function applyRetention(prisma: PrismaClient): Promise<void> {
  const setting = await prisma.systemSetting.findUnique({ where: { key: 'retention_days' } });
  const days = typeof setting?.value === 'number' ? setting.value : 365;
  if (days < 1) return;
  const cutoff = new Date(Date.now() - days * 86_400_000);
  await prisma.loginEvent.deleteMany({ where: { createdAt: { lt: cutoff } } });
  await prisma.webhookDelivery.deleteMany({
    where: { createdAt: { lt: cutoff }, status: { not: 'pending' } },
  });
  await prisma.emailMessage.deleteMany({ where: { createdAt: { lt: cutoff } } });
}
