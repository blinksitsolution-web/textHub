import { BadRequestException, ConflictException, Injectable } from '@nestjs/common';
import * as argon2 from 'argon2';
import { assignableRoles, normalizeGhanaPhone, type MembershipRole } from '@texthub/shared';
import type { AuthContext, RequestMeta } from '../../common/auth-context';
import { isUniqueViolation } from '../../common/prisma-errors';
import { assertTenantOperational } from '../../common/tenant-state';
import { PrismaService } from '../../prisma/prisma.service';
import { AuditService } from '../audit/audit.service';
import { toPublicUser } from '../auth/auth.presenter';
import type { CreateMemberDto, UpdateTenantDto } from './dto';

@Injectable()
export class TenantsService {
  constructor(
    private readonly prisma: PrismaService,
    private readonly audit: AuditService,
  ) {}

  async current(auth: AuthContext) {
    const tenant = await this.prisma.tenant.findUniqueOrThrow({ where: { id: auth.tenant.id } });
    return {
      id: tenant.id,
      parentId: tenant.parentId,
      type: tenant.type,
      name: tenant.name,
      slug: tenant.slug,
      status: tenant.status,
      countryCode: tenant.countryCode,
      timezone: tenant.timezone,
      suspensionReason: tenant.suspensionReason,
      createdAt: tenant.createdAt.toISOString(),
    };
  }

  async update(auth: AuthContext, dto: UpdateTenantDto, meta: RequestMeta) {
    assertTenantOperational(auth.tenant.status);
    const name = dto.name.trim();
    const tenant = await this.prisma.tenant.update({
      where: { id: auth.tenant.id },
      data: { name },
    });
    await this.audit.write({
      actorUserId: auth.user.id,
      actorTenantId: auth.tenant.id,
      targetTenantId: auth.tenant.id,
      action: 'tenant.updated',
      entityType: 'tenant',
      entityId: tenant.id,
      metadata: { name },
      ...meta,
    });
    return this.current(auth);
  }

  async listMembers(auth: AuthContext) {
    const members = await this.prisma.membership.findMany({
      where: { tenantId: auth.tenant.id, status: 'active' },
      include: {
        user: { select: { id: true, email: true, fullName: true, phoneE164: true, status: true } },
      },
      orderBy: { createdAt: 'asc' },
    });
    return {
      items: members.map((member) => ({
        id: member.id,
        role: member.role,
        user: toPublicUser(member.user),
        createdAt: member.createdAt.toISOString(),
      })),
    };
  }

  async createMember(auth: AuthContext, dto: CreateMemberDto, meta: RequestMeta) {
    assertTenantOperational(auth.tenant.status);
    const allowed = assignableRoles(auth.membership.role);
    if (!allowed.includes(dto.role as MembershipRole)) {
      throw new BadRequestException('You cannot assign that role.');
    }
    const phoneE164 = dto.phone ? normalizeGhanaPhone(dto.phone) : null;
    if (dto.phone && !phoneE164) {
      throw new BadRequestException('Enter a valid Ghana phone number.');
    }

    try {
      const created = await this.prisma.$transaction(async (tx) => {
        const user = await tx.user.create({
          data: {
            email: dto.email.trim().toLowerCase(),
            fullName: dto.fullName.trim(),
            passwordHash: await argon2.hash(dto.password, { type: argon2.argon2id }),
            phoneE164,
            status: 'active',
          },
        });
        const membership = await tx.membership.create({
          data: { tenantId: auth.tenant.id, userId: user.id, role: dto.role, status: 'active' },
        });
        await this.audit.write(
          {
            actorUserId: auth.user.id,
            actorTenantId: auth.tenant.id,
            targetTenantId: auth.tenant.id,
            action: 'member.created',
            entityType: 'membership',
            entityId: membership.id,
            metadata: { email: user.email, role: dto.role },
            ...meta,
          },
          tx,
        );
        return { user, membership };
      });
      return {
        id: created.membership.id,
        role: created.membership.role,
        user: toPublicUser(created.user),
      };
    } catch (error) {
      if (isUniqueViolation(error)) {
        throw new ConflictException('An account with this email already exists.');
      }
      throw error;
    }
  }
}
