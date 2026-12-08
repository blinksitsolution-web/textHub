import { Injectable, UnauthorizedException } from '@nestjs/common';
import { JwtService } from '@nestjs/jwt';
import type { Prisma } from '../../generated/prisma/client';
import { createHash, randomBytes, randomUUID } from 'crypto';
import { AppConfig } from '../../config/app-config.service';
import type { RequestMeta } from '../../common/auth-context';
import { PrismaService } from '../../prisma/prisma.service';
import { AuditService } from '../audit/audit.service';

export interface IssuedTokens {
  id: string;
  accessToken: string;
  refreshToken: string;
  expiresIn: number;
}

@Injectable()
export class TokenService {
  constructor(
    private readonly prisma: PrismaService,
    private readonly jwt: JwtService,
    private readonly config: AppConfig,
    private readonly audit: AuditService,
  ) {}

  async issue(
    userId: string,
    meta: RequestMeta,
    familyId: string = randomUUID(),
    tx?: Prisma.TransactionClient,
  ): Promise<IssuedTokens> {
    const db = tx ?? this.prisma;
    const accessToken = await this.jwt.signAsync(
      { sub: userId, jti: randomUUID() },
      {
        expiresIn: this.config.env.JWT_ACCESS_TTL_SECONDS,
        issuer: 'texthub',
        audience: 'texthub-api',
      },
    );
    const refreshToken = randomBytes(32).toString('base64url');
    const row = await db.refreshToken.create({
      data: {
        userId,
        familyId,
        tokenHash: hashToken(refreshToken),
        expiresAt: new Date(Date.now() + this.config.env.REFRESH_TTL_DAYS * 24 * 60 * 60 * 1000),
        userAgent: meta.userAgent,
        ipAddress: meta.ipAddress,
      },
    });
    return {
      id: row.id,
      accessToken,
      refreshToken,
      expiresIn: this.config.env.JWT_ACCESS_TTL_SECONDS,
    };
  }

  async rotate(presented: string, meta: RequestMeta): Promise<IssuedTokens> {
    const existing = await this.prisma.refreshToken.findUnique({
      where: { tokenHash: hashToken(presented) },
    });
    if (!existing || existing.expiresAt.getTime() <= Date.now()) {
      throw new UnauthorizedException('Invalid refresh token');
    }

    if (existing.revokedAt) {
      await this.revokeFamily(existing.familyId, existing.userId, existing.id, meta);
      throw new UnauthorizedException('Invalid refresh token');
    }

    const user = await this.prisma.user.findUnique({ where: { id: existing.userId } });
    if (!user || user.status !== 'active') {
      throw new UnauthorizedException('Invalid refresh token');
    }

    return this.prisma.$transaction(async (tx) => {
      const claimed = await tx.refreshToken.updateMany({
        where: { id: existing.id, revokedAt: null },
        data: { revokedAt: new Date() },
      });
      if (claimed.count !== 1) {
        await tx.refreshToken.updateMany({
          where: { familyId: existing.familyId, revokedAt: null },
          data: { revokedAt: new Date() },
        });
        throw new UnauthorizedException('Invalid refresh token');
      }
      const issued = await this.issue(user.id, meta, existing.familyId, tx);
      await tx.refreshToken.update({
        where: { id: existing.id },
        data: { replacedById: issued.id },
      });
      return issued;
    });
  }

  async revoke(presented: string, meta: RequestMeta): Promise<void> {
    const existing = await this.prisma.refreshToken.findUnique({
      where: { tokenHash: hashToken(presented) },
    });
    if (!existing) return;
    if (!existing.revokedAt) {
      await this.prisma.refreshToken.update({
        where: { id: existing.id },
        data: { revokedAt: new Date() },
      });
    }
    await this.audit.write({
      actorUserId: existing.userId,
      action: 'auth.logout',
      entityType: 'user',
      entityId: existing.userId,
      ...meta,
    });
  }

  private async revokeFamily(
    familyId: string,
    userId: string,
    tokenId: string,
    meta: RequestMeta,
  ): Promise<void> {
    await this.prisma.refreshToken.updateMany({
      where: { familyId, revokedAt: null },
      data: { revokedAt: new Date() },
    });
    await this.audit.write({
      actorUserId: userId,
      action: 'auth.refresh_reuse',
      entityType: 'refresh_token',
      entityId: tokenId,
      metadata: { familyId },
      ...meta,
    });
  }
}

function hashToken(token: string): string {
  return createHash('sha256').update(token).digest('hex');
}
