import {
  BadRequestException,
  ConflictException,
  ForbiddenException,
  Injectable,
  NotFoundException,
} from '@nestjs/common';
import * as argon2 from 'argon2';
import { normalizeGhanaPhone } from '@texthub/shared';
import type { AuthContext, RequestMeta } from '../../common/auth-context';
import { isUniqueViolation } from '../../common/prisma-errors';
import { slugifyOrganisation } from '../../common/slug';
import { assertTenantOperational } from '../../common/tenant-state';
import { provisionTenantFinancials } from '../../database/financials';
import { PrismaService } from '../../prisma/prisma.service';
import { AuditService } from '../audit/audit.service';
import { toPublicUser } from '../auth/auth.presenter';
import type { CreateChildDto } from './dto';

@Injectable()
export class ResellerService {
  constructor(
    private readonly prisma: PrismaService,
    private readonly audit: AuditService,
  ) {}

  async listChildren(auth: AuthContext) {
    this.assertReseller(auth);
    const children = await this.prisma.tenant.findMany({
      where: { parentId: auth.tenant.id, type: 'child' },
      orderBy: { createdAt: 'desc' },
      include: {
        memberships: {
          where: { role: 'owner', status: 'active' },
          include: {
            user: {
              select: { id: true, email: true, fullName: true, phoneE164: true, status: true },
            },
          },
          take: 1,
        },
      },
    });
    return { items: children.map((child) => this.present(child)) };
  }

  async getChild(auth: AuthContext, childId: string) {
    this.assertReseller(auth);
    const child = await this.prisma.tenant.findFirst({
      where: { id: childId, parentId: auth.tenant.id, type: 'child' },
      include: {
        memberships: {
          where: { role: 'owner', status: 'active' },
          include: {
            user: {
              select: { id: true, email: true, fullName: true, phoneE164: true, status: true },
            },
          },
          take: 1,
        },
      },
    });
    if (!child) throw new NotFoundException('Child customer not found.');
    return this.present(child);
  }

  async createChild(auth: AuthContext, dto: CreateChildDto, meta: RequestMeta) {
    this.assertReseller(auth);
    assertTenantOperational(auth.tenant.status);
    const phoneE164 = dto.ownerPhone ? normalizeGhanaPhone(dto.ownerPhone) : null;
    if (dto.ownerPhone && !phoneE164) {
      throw new BadRequestException('Enter a valid Ghana phone number.');
    }

    try {
      const created = await this.prisma.$transaction(async (tx) => {
        const user = await tx.user.create({
          data: {
            email: dto.ownerEmail,
            fullName: dto.ownerFullName.trim(),
            passwordHash: await argon2.hash(dto.ownerPassword, { type: argon2.argon2id }),
            phoneE164,
            status: 'active',
          },
        });
        const tenant = await tx.tenant.create({
          data: {
            parentId: auth.tenant.id,
            type: 'child',
            name: dto.organisationName.trim(),
            slug: slugifyOrganisation(dto.organisationName),
            status: 'active',
            countryCode: 'GH',
            timezone: 'Africa/Accra',
            createdByUserId: auth.user.id,
            approvedAt: new Date(),
            approvedByUserId: auth.user.id,
          },
        });
        await tx.membership.create({
          data: { tenantId: tenant.id, userId: user.id, role: 'owner', status: 'active' },
        });
        await provisionTenantFinancials(tx, tenant.id, tenant.name);
        await tx.outboxEvent.create({
          data: {
            aggregateType: 'tenant',
            aggregateId: tenant.id,
            eventType: 'tenant.registered',
            payload: { tenantId: tenant.id, type: 'child', parentId: auth.tenant.id },
          },
        });
        await this.audit.write(
          {
            actorUserId: auth.user.id,
            actorTenantId: auth.tenant.id,
            targetTenantId: tenant.id,
            action: 'reseller.child_created',
            entityType: 'tenant',
            entityId: tenant.id,
            metadata: { organisationName: tenant.name, ownerEmail: user.email },
            ...meta,
          },
          tx,
        );
        return { tenant, user };
      });

      return {
        id: created.tenant.id,
        name: created.tenant.name,
        slug: created.tenant.slug,
        type: created.tenant.type,
        status: created.tenant.status,
        parentId: created.tenant.parentId,
        createdAt: created.tenant.createdAt.toISOString(),
        owner: toPublicUser(created.user),
      };
    } catch (error) {
      if (isUniqueViolation(error)) {
        throw new ConflictException('An account with this email already exists.');
      }
      throw error;
    }
  }

  private assertReseller(auth: AuthContext): void {
    if (auth.tenant.type !== 'reseller') {
      throw new ForbiddenException('Child accounts belong to reseller organisations.');
    }
  }

  private present(child: {
    id: string;
    name: string;
    slug: string;
    type: string;
    status: string;
    parentId: string | null;
    suspensionReason: string | null;
    createdAt: Date;
    memberships: Array<{
      user: {
        id: string;
        email: string;
        fullName: string;
        phoneE164: string | null;
        status: string;
      };
    }>;
  }) {
    const owner = child.memberships[0]?.user;
    return {
      id: child.id,
      name: child.name,
      slug: child.slug,
      type: child.type,
      status: child.status,
      parentId: child.parentId,
      suspensionReason: child.suspensionReason,
      createdAt: child.createdAt.toISOString(),
      owner: owner ? toPublicUser(owner) : null,
    };
  }
}
