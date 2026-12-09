import type { Prisma, PrismaClient } from '../generated/prisma/client';
import { SendError } from './messaging-errors';

type Db = PrismaClient | Prisma.TransactionClient;

export async function assertCanSend(
  db: Db,
  tenantId: string,
  body: string,
  recipientCount: number,
): Promise<{ hold: boolean; availableFloor: bigint; moderation: 'approved' | 'pending' }> {
  const maintenance = await db.systemSetting.findUnique({ where: { key: 'maintenance_mode' } });
  if (maintenance?.value === true) {
    throw new SendError('TextHub is in maintenance. Sending is paused.');
  }
  const rules = await db.contentRule.findMany({ where: { active: true } });
  let hold = false;
  for (const rule of rules) {
    if (!body.toLowerCase().includes(rule.pattern.toLowerCase())) continue;
    if (rule.action === 'block') {
      throw new SendError(`This message matches a blocked keyword (${rule.pattern}).`);
    }
    if (rule.action === 'hold') hold = true;
  }
  const profile = await db.tenantProfile.findUnique({ where: { tenantId } });
  const start = new Date();
  start.setUTCHours(0, 0, 0, 0);
  if (profile) {
    const sentToday = await db.message.count({
      where: { tenantId, createdAt: { gte: start } },
    });
    if (sentToday + recipientCount > profile.dailyCap) {
      throw new SendError('This organisation has reached its daily message cap.');
    }
    const recent = await db.message.count({
      where: { tenantId, createdAt: { gte: new Date(Date.now() - 1000) } },
    });
    if (recent + recipientCount > profile.tpsLimit) {
      throw new SendError('This organisation has reached its sending rate.');
    }
  }
  const flag = await db.featureFlag.findUnique({ where: { key: 'moderate_marketing' } });
  return {
    hold,
    availableFloor: profile?.postpaid ? -profile.creditLimitPesewas : 0n,
    moderation: flag?.enabled ? 'pending' : 'approved',
  };
}

export async function filterPlatformBlacklist(db: Db, phones: string[]): Promise<string[]> {
  if (phones.length === 0) return phones;
  const rows = await db.platformBlacklist.findMany({
    where: { phoneE164: { in: phones } },
    select: { phoneE164: true },
  });
  const blocked = new Set(rows.map((row) => row.phoneE164));
  return phones.filter((phone) => !blocked.has(phone));
}
