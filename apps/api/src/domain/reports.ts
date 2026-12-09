import { formatPesewas } from '@texthub/shared';
import type { PrismaClient } from '../generated/prisma/client';
import { sendPlatformEmail } from './mailer';

export async function reportTable(db: PrismaClient, dimension: string) {
  const since = new Date(Date.now() - 14 * 86_400_000);
  const messages = await db.message.findMany({
    where: { createdAt: { gte: since } },
    include: { tenant: { select: { name: true } } },
  });
  const buckets = new Map<
    string,
    { sent: number; delivered: number; revenue: bigint; cost: bigint }
  >();
  for (const message of messages) {
    const key =
      dimension === 'provider'
        ? (message.providerCode ?? 'unrouted')
        : dimension === 'network'
          ? message.network
          : dimension === 'financial'
            ? 'platform'
            : message.tenant.name;
    const bucket = buckets.get(key) ?? { sent: 0, delivered: 0, revenue: 0n, cost: 0n };
    bucket.sent += 1;
    if (message.status === 'delivered') {
      bucket.delivered += 1;
      bucket.revenue += message.retailPesewas;
      bucket.cost += message.wholesalePesewas;
    }
    buckets.set(key, bucket);
  }
  return [...buckets.entries()].map(([label, value]) => ({
    label,
    sent: value.sent,
    delivered: value.delivered,
    revenue: formatPesewas(value.revenue),
    cost: formatPesewas(value.cost),
    margin: formatPesewas(value.revenue - value.cost),
  }));
}

export function reportCsv(rows: Array<Record<string, string | number>>): string {
  if (rows.length === 0) return 'label,sent,delivered,revenue,cost,margin\n';
  const header = Object.keys(rows[0]).join(',');
  return [header, ...rows.map((row) => Object.values(row).join(','))].join('\n');
}

export async function sendDueReports(db: PrismaClient): Promise<number> {
  const due = await db.reportSchedule.findMany({
    where: { enabled: true, nextRunAt: { lte: new Date() } },
  });
  for (const schedule of due) {
    const rows = await reportTable(db, 'tenant');
    await sendPlatformEmail(db, {
      to: schedule.recipient,
      subject: `TextHub ${schedule.name}`,
      body: reportCsv(rows),
    });
    const next = new Date(schedule.nextRunAt);
    next.setUTCDate(next.getUTCDate() + (schedule.cadence === 'weekly' ? 7 : 1));
    if (next.getTime() < Date.now()) next.setTime(Date.now() + 86_400_000);
    await db.reportSchedule.update({ where: { id: schedule.id }, data: { nextRunAt: next } });
  }
  return due.length;
}
