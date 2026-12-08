import { ConflictException, Injectable } from '@nestjs/common';
import type { Prisma } from '../../generated/prisma/client';
import { isUniqueViolation } from '../../common/prisma-errors';
import { PrismaService } from '../../prisma/prisma.service';

type BeginResult =
  | { kind: 'bypass' }
  | { kind: 'new'; id: string }
  | { kind: 'replay'; status: number; body: Prisma.JsonValue };

@Injectable()
export class IdempotencyService {
  constructor(private readonly prisma: PrismaService) {}

  async begin(
    tenantId: string,
    scope: string,
    key: string | undefined,
    requestHash: string,
  ): Promise<BeginResult> {
    if (!key) return { kind: 'bypass' };
    const expiresAt = new Date(Date.now() + 24 * 60 * 60 * 1000);
    try {
      const row = await this.prisma.idempotencyKey.create({
        data: { tenantId, scope, key, requestHash, expiresAt },
      });
      return { kind: 'new', id: row.id };
    } catch (error) {
      if (!isUniqueViolation(error)) throw error;
      const existing = await this.prisma.idempotencyKey.findUnique({
        where: { tenantId_scope_key: { tenantId, scope, key } },
      });
      if (!existing || existing.requestHash !== requestHash) {
        throw new ConflictException(
          'This idempotency key was already used for a different request.',
        );
      }
      if (existing.responseStatus == null || existing.responseBody == null) {
        throw new ConflictException('A request with this idempotency key is already in progress.');
      }
      return { kind: 'replay', status: existing.responseStatus, body: existing.responseBody };
    }
  }

  async complete(id: string, status: number, body: Prisma.InputJsonValue): Promise<void> {
    await this.prisma.idempotencyKey.update({
      where: { id },
      data: { responseStatus: status, responseBody: body },
    });
  }

  async abandon(id: string): Promise<void> {
    await this.prisma.idempotencyKey.delete({ where: { id } }).catch(() => undefined);
  }
}
