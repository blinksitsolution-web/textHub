import {
  BadRequestException,
  ConflictException,
  Injectable,
  InternalServerErrorException,
  UnauthorizedException,
} from '@nestjs/common';
import * as argon2 from 'argon2';
import { normalizeGhanaPhone, permissionsForRole, type TenantType } from '@texthub/shared';
import type { RequestMeta } from '../../common/auth-context';
import { isUniqueViolation } from '../../common/prisma-errors';
import { slugifyOrganisation } from '../../common/slug';
import { provisionTenantFinancials } from '../../database/financials';
import { PrismaService } from '../../prisma/prisma.service';
import { AuditService } from '../audit/audit.service';
import type { LoginDto, RegisterDto } from './dto';
import {
  beginMfa,
  checkTotp,
  consumeEmailToken,
  disableMfa,
  enableMfa,
  issueEmailToken,
} from '../../domain/identity';
import { pickDefaultTenantId, toPublicMembership, toPublicUser } from './auth.presenter';
import { TokenService } from './token.service';

@Injectable()
export class AuthService {
  constructor(
    private readonly prisma: PrismaService,
    private readonly tokens: TokenService,
    private readonly audit: AuditService,
  ) {}

  async register(dto: RegisterDto, meta: RequestMeta) {
    const phoneE164 = this.parsePhone(dto.phone);
    const platform = await this.prisma.tenant.findFirst({ where: { type: 'platform' } });
    if (!platform) {
      throw new InternalServerErrorException('Platform organisation is not seeded.');
    }

    try {
      const created = await this.prisma.$transaction(async (tx) => {
        const user = await tx.user.create({
          data: {
            email: dto.email,
            fullName: dto.fullName.trim(),
            passwordHash: await argon2.hash(dto.password, { type: argon2.argon2id }),
            phoneE164,
            status: 'active',
          },
        });
        const tenant = await tx.tenant.create({
          data: {
            parentId: platform.id,
            type: dto.accountType,
            name: dto.organisationName.trim(),
            slug: slugifyOrganisation(dto.organisationName),
            status: 'pending',
            countryCode: 'GH',
            timezone: 'Africa/Accra',
            createdByUserId: user.id,
          },
        });
        const membership = await tx.membership.create({
          data: { tenantId: tenant.id, userId: user.id, role: 'owner', status: 'active' },
          include: { tenant: true },
        });
        await provisionTenantFinancials(tx, tenant.id, tenant.name);
        await tx.outboxEvent.create({
          data: {
            aggregateType: 'tenant',
            aggregateId: tenant.id,
            eventType: 'tenant.registered',
            payload: { tenantId: tenant.id, type: tenant.type, parentId: tenant.parentId },
          },
        });
        await this.audit.write(
          {
            actorUserId: user.id,
            actorTenantId: tenant.id,
            targetTenantId: tenant.id,
            action: 'auth.register',
            entityType: 'tenant',
            entityId: tenant.id,
            metadata: { accountType: dto.accountType, email: user.email },
            ...meta,
          },
          tx,
        );
        return { user, membership };
      });

      await issueEmailToken(this.prisma, created.user.id, created.user.email, 'verify');
      const issued = await this.tokens.issue(created.user.id, meta);
      const memberships = [toPublicMembership(created.membership)];
      return {
        accessToken: issued.accessToken,
        refreshToken: issued.refreshToken,
        expiresIn: issued.expiresIn,
        user: toPublicUser(created.user),
        memberships,
        defaultTenantId: pickDefaultTenantId(memberships),
      };
    } catch (error) {
      if (isUniqueViolation(error)) {
        throw new ConflictException('An account with this email already exists.');
      }
      throw error;
    }
  }

  async login(dto: LoginDto, meta: RequestMeta) {
    const user = await this.prisma.user.findUnique({
      where: { email: dto.email },
      include: {
        memberships: {
          where: { status: 'active' },
          include: { tenant: true },
          orderBy: { createdAt: 'asc' },
        },
      },
    });
    const passwordOk = user ? await argon2.verify(user.passwordHash, dto.password) : false;
    if (!user || !passwordOk || user.status !== 'active') {
      await this.audit.write({
        actorUserId: user?.id ?? null,
        action: 'auth.login_failed',
        entityType: 'user',
        entityId: user?.id ?? null,
        metadata: { email: dto.email },
        ...meta,
      });
      throw new UnauthorizedException('Invalid email or password');
    }

    try {
      checkTotp(user.totpSecret, user.mfaEnabled, dto.totp);
    } catch {
      throw new UnauthorizedException('Authenticator code required.');
    }

    const issued = await this.tokens.issue(user.id, meta);
    await this.audit.write({
      actorUserId: user.id,
      action: 'auth.login',
      entityType: 'user',
      entityId: user.id,
      ...meta,
    });
    const memberships = user.memberships.map(toPublicMembership);
    return {
      accessToken: issued.accessToken,
      refreshToken: issued.refreshToken,
      expiresIn: issued.expiresIn,
      user: toPublicUser(user),
      memberships,
      defaultTenantId: pickDefaultTenantId(memberships),
    };
  }

  async me(userId: string, activeTenantId: string) {
    const user = await this.prisma.user.findUnique({
      where: { id: userId },
      include: {
        memberships: {
          where: { status: 'active' },
          include: { tenant: true },
          orderBy: { createdAt: 'asc' },
        },
      },
    });
    if (!user) throw new UnauthorizedException('Authentication is required.');
    const memberships = user.memberships.map(toPublicMembership);
    const active = memberships.find((membership) => membership.tenantId === activeTenantId);
    if (!active) throw new UnauthorizedException('Authentication is required.');
    return {
      user: toPublicUser(user),
      tenant: {
        id: active.tenantId,
        name: active.tenantName,
        slug: active.tenantSlug,
        type: active.tenantType satisfies TenantType,
        status: active.tenantStatus,
        suspensionReason: active.suspensionReason,
      },
      role: active.role,
      permissions: permissionsForRole(active.role, active.tenantType),
      memberships,
    };
  }

  async forgotPassword(email: string): Promise<{ ok: true }> {
    const user = await this.prisma.user.findUnique({ where: { email: email.toLowerCase() } });
    if (user && user.status === 'active') {
      await issueEmailToken(this.prisma, user.id, user.email, 'reset');
    }
    return { ok: true };
  }

  async resetPassword(token: string, password: string): Promise<{ ok: true }> {
    const consumed = await consumeEmailToken(this.prisma, token, 'reset');
    if (!consumed) throw new BadRequestException('This reset link is invalid or expired.');
    await this.prisma.user.update({
      where: { id: consumed.userId },
      data: { passwordHash: await argon2.hash(password, { type: argon2.argon2id }) },
    });
    await this.prisma.refreshToken.updateMany({
      where: { userId: consumed.userId, revokedAt: null },
      data: { revokedAt: new Date() },
    });
    return { ok: true };
  }

  async verifyEmail(token: string): Promise<{ ok: true }> {
    const consumed = await consumeEmailToken(this.prisma, token, 'verify');
    if (!consumed) throw new BadRequestException('This verification link is invalid or expired.');
    return { ok: true };
  }

  async resendVerification(userId: string): Promise<{ ok: true }> {
    const user = await this.prisma.user.findUniqueOrThrow({ where: { id: userId } });
    if (user.emailVerifiedAt) return { ok: true };
    await issueEmailToken(this.prisma, user.id, user.email, 'verify');
    return { ok: true };
  }

  async setupMfa(userId: string, email: string) {
    try {
      return await beginMfa(this.prisma, userId, email);
    } catch (error) {
      throw new BadRequestException(
        error instanceof Error ? error.message : 'Could not start two-factor setup.',
      );
    }
  }

  async enableMfa(userId: string, code: string) {
    try {
      await enableMfa(this.prisma, userId, code);
    } catch (error) {
      throw new BadRequestException(
        error instanceof Error ? error.message : 'Could not enable two-factor.',
      );
    }
    return { mfaEnabled: true };
  }

  async disableMfa(userId: string, code: string) {
    try {
      await disableMfa(this.prisma, userId, code);
    } catch (error) {
      throw new BadRequestException(
        error instanceof Error ? error.message : 'Could not disable two-factor.',
      );
    }
    return { mfaEnabled: false };
  }

  private parsePhone(phone?: string): string | null {
    if (!phone) return null;
    const normalized = normalizeGhanaPhone(phone);
    if (!normalized) {
      throw new BadRequestException('Enter a valid Ghana phone number.');
    }
    return normalized;
  }
}
