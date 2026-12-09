import { createHmac } from 'crypto';
import type { PrismaClient } from '../generated/prisma/client';

export function signWebhook(secret: string, timestamp: string, body: string): string {
  return createHmac('sha256', secret).update(`${timestamp}.${body}`).digest('hex');
}

export async function deliverDueWebhooks(db: PrismaClient): Promise<void> {
  const due = await db.webhookDelivery.findMany({
    where: { status: 'pending', nextAttemptAt: { lte: new Date() } },
    include: { endpoint: true },
    take: 20,
  });
  for (const delivery of due) {
    const timestamp = String(Math.floor(Date.now() / 1000));
    const body = JSON.stringify({
      id: delivery.id,
      type: delivery.eventType,
      createdAt: delivery.createdAt.toISOString(),
      data: delivery.payload,
    });
    const signature = signWebhook(delivery.endpoint.secret, timestamp, body);
    let statusCode = 0;
    let errorText: string | null = null;
    try {
      const response = await fetch(delivery.endpoint.url, {
        method: 'POST',
        headers: {
          'content-type': 'application/json',
          'x-texthub-timestamp': timestamp,
          'x-texthub-signature': signature,
        },
        body,
        signal: AbortSignal.timeout(8_000),
      });
      statusCode = response.status;
      if (!response.ok) errorText = `HTTP ${response.status}`;
    } catch (error) {
      errorText = error instanceof Error ? error.message : 'delivery failed';
    }
    const attempts = delivery.attempts + 1;
    const ok = statusCode >= 200 && statusCode < 300;
    await db.webhookDelivery.update({
      where: { id: delivery.id },
      data: {
        attempts,
        lastStatusCode: statusCode || null,
        lastError: errorText,
        status: ok ? 'delivered' : attempts >= 6 ? 'failed' : 'pending',
        nextAttemptAt: ok ? delivery.nextAttemptAt : new Date(Date.now() + 30_000 * 2 ** attempts),
      },
    });
  }
}
