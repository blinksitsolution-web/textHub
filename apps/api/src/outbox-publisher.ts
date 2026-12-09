import type { PrismaClient } from './generated/prisma/client';
import { Queue } from 'bullmq';
import Redis from 'ioredis';

const QUEUE_NAME = 'texthub.outbox';

export interface OutboxPublisher {
  stop: () => Promise<void>;
}

/**
 * Publishes pending outbox rows to BullMQ. Does not send SMS.
 * The standalone worker process and the optional in-API loop both use this.
 */
export function startOutboxPublisher(prisma: PrismaClient): OutboxPublisher {
  const connection = new Redis(process.env.REDIS_URL ?? 'redis://127.0.0.1:6379', {
    maxRetriesPerRequest: null,
  });
  const queue = new Queue(QUEUE_NAME, { connection });
  console.log(JSON.stringify({ msg: 'outbox_worker_started', queue: QUEUE_NAME }));

  const timer = setInterval(() => {
    void publishPending(prisma, queue).catch((error: unknown) => {
      console.error(
        JSON.stringify({
          msg: 'outbox_publish_failed',
          error: error instanceof Error ? error.message : 'unknown',
        }),
      );
    });
  }, 5000);

  return {
    stop: async () => {
      clearInterval(timer);
      await queue.close();
      await connection.quit();
    },
  };
}

async function publishPending(prisma: PrismaClient, queue: Queue): Promise<void> {
  const events = await prisma.outboxEvent.findMany({
    where: { status: 'pending', availableAt: { lte: new Date() } },
    orderBy: { createdAt: 'asc' },
    take: 20,
  });

  for (const event of events) {
    try {
      await queue.add(
        event.eventType,
        {
          id: event.id,
          aggregateType: event.aggregateType,
          aggregateId: event.aggregateId,
          payload: event.payload,
        },
        { jobId: event.id, removeOnComplete: 1000, removeOnFail: 1000 },
      );
      await prisma.outboxEvent.update({
        where: { id: event.id },
        data: {
          status: 'published',
          publishedAt: new Date(),
          attempts: { increment: 1 },
          lastError: null,
        },
      });
    } catch (error) {
      const attempts = event.attempts + 1;
      await prisma.outboxEvent.update({
        where: { id: event.id },
        data: {
          attempts,
          status: attempts >= 8 ? 'failed' : 'pending',
          lastError: error instanceof Error ? error.message.slice(0, 500) : 'publish failed',
        },
      });
    }
  }
}
