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
  await sendBirthdays(prisma);
}

async function sendBirthdays(prisma: PrismaClient): Promise<void> {
  const now = new Date();
  const month = now.getUTCMonth();
  const day = now.getUTCDate();
  const year = String(now.getUTCFullYear());
  const contacts = await prisma.contact.findMany({
    where: { birthday: { not: null } },
    take: 20,
  });
  for (const contact of contacts) {
    if (!contact.birthday) continue;
    if (contact.birthday.getUTCMonth() !== month || contact.birthday.getUTCDate() !== day) continue;
    const fields = (contact.fields ?? {}) as { birthdayYear?: string };
    if (fields.birthdayYear === year) continue;
    const sender = await prisma.senderId.findFirst({
      where: { tenantId: contact.tenantId, status: 'approved' },
    });
    const owner = await prisma.membership.findFirst({
      where: { tenantId: contact.tenantId, role: 'owner', status: 'active' },
    });
    if (!sender || !owner) continue;
    const { createAndDispatch } = await import('../domain/messaging');
    try {
      await createAndDispatch(prisma, {
        tenantId: contact.tenantId,
        actorUserId: owner.userId,
        senderId: sender.value,
        body: `Happy birthday ${contact.name || 'there'}.`,
        recipients: [contact.phoneE164],
        campaignName: 'Birthday',
        classification: 'transactional',
      });
      await prisma.contact.update({
        where: { id: contact.id },
        data: { fields: { ...fields, birthdayYear: year } },
      });
    } catch {
      /* wallet or sender rules can skip a birthday */
    }
  }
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
