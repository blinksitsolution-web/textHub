import { BadRequestException, Injectable, NotFoundException } from '@nestjs/common';
import { formatPesewas } from '@texthub/shared';
import type { AuthContext, RequestMeta } from '../../common/auth-context';
import { PrismaService } from '../../prisma/prisma.service';
import { AuditService } from '../audit/audit.service';
import type { ListTenantsQuery, SuspendTenantDto } from './dto';

@Injectable()
export class AdminService {
  constructor(
    private readonly prisma: PrismaService,
    private readonly audit: AuditService,
  ) {}

  async listTenants(query: ListTenantsQuery) {
    const take = query.take ?? 50;
    const where = {
      ...(query.status ? { status: query.status } : {}),
      ...(query.type ? { type: query.type } : {}),
    };
    const [items, total] = await Promise.all([
      this.prisma.tenant.findMany({
        where,
        orderBy: { createdAt: 'desc' },
        take,
        include: { parent: { select: { id: true, name: true, type: true } } },
      }),
      this.prisma.tenant.count({ where }),
    ]);
    return {
      total,
      items: items.map((tenant) => ({
        id: tenant.id,
        name: tenant.name,
        slug: tenant.slug,
        type: tenant.type,
        status: tenant.status,
        countryCode: tenant.countryCode,
        parent: tenant.parent,
        suspensionReason: tenant.suspensionReason,
        createdAt: tenant.createdAt.toISOString(),
        approvedAt: tenant.approvedAt?.toISOString() ?? null,
      })),
    };
  }

  async approve(auth: AuthContext, tenantId: string, meta: RequestMeta) {
    const tenant = await this.requireTenant(tenantId);
    if (tenant.type === 'platform') {
      throw new BadRequestException('The platform organisation does not need approval.');
    }
    if (tenant.status !== 'pending') {
      throw new BadRequestException('Only a pending organisation can be approved.');
    }
    const updated = await this.prisma.tenant.update({
      where: { id: tenant.id },
      data: { status: 'active', approvedAt: new Date(), approvedByUserId: auth.user.id },
    });
    await this.audit.write({
      actorUserId: auth.user.id,
      actorTenantId: auth.tenant.id,
      targetTenantId: tenant.id,
      action: 'tenant.approved',
      entityType: 'tenant',
      entityId: tenant.id,
      metadata: { name: tenant.name },
      ...meta,
    });
    return { id: updated.id, status: updated.status };
  }

  async suspend(auth: AuthContext, tenantId: string, dto: SuspendTenantDto, meta: RequestMeta) {
    const tenant = await this.requireTenant(tenantId);
    if (tenant.type === 'platform') {
      throw new BadRequestException('The platform organisation cannot be suspended.');
    }
    if (tenant.status === 'suspended') {
      throw new BadRequestException('This organisation is already suspended.');
    }
    const reason = dto.reason.trim();
    const updated = await this.prisma.tenant.update({
      where: { id: tenant.id },
      data: { status: 'suspended', suspendedAt: new Date(), suspensionReason: reason },
    });
    await this.audit.write({
      actorUserId: auth.user.id,
      actorTenantId: auth.tenant.id,
      targetTenantId: tenant.id,
      action: 'tenant.suspended',
      entityType: 'tenant',
      entityId: tenant.id,
      metadata: { reason },
      ...meta,
    });
    return { id: updated.id, status: updated.status, suspensionReason: updated.suspensionReason };
  }

  async reactivate(auth: AuthContext, tenantId: string, meta: RequestMeta) {
    const tenant = await this.requireTenant(tenantId);
    if (tenant.type === 'platform') {
      throw new BadRequestException('The platform organisation cannot be reactivated this way.');
    }
    if (tenant.status !== 'suspended') {
      throw new BadRequestException('Only a suspended organisation can be reactivated.');
    }
    const updated = await this.prisma.tenant.update({
      where: { id: tenant.id },
      data: { status: 'active', suspendedAt: null, suspensionReason: null },
    });
    await this.audit.write({
      actorUserId: auth.user.id,
      actorTenantId: auth.tenant.id,
      targetTenantId: tenant.id,
      action: 'tenant.reactivated',
      entityType: 'tenant',
      entityId: tenant.id,
      ...meta,
    });
    return { id: updated.id, status: updated.status };
  }

  async finance() {
    const [providers, accounts] = await Promise.all([
      this.prisma.providerAccount.findMany({ orderBy: { providerCode: 'asc' } }),
      this.prisma.ledgerAccount.findMany({
        where: { tenantId: null },
        orderBy: { code: 'asc' },
      }),
    ]);
    return {
      note: 'Balances are opening caches. Phase 2 posts the ledger. No provider API is connected.',
      providerAccounts: providers.map((account) => ({
        providerCode: account.providerCode,
        displayName: account.displayName,
        status: account.status,
        currency: account.currency,
        prepaid: formatPesewas(account.prepaidBalancePesewas, account.currency),
        payable: formatPesewas(account.payableBalancePesewas, account.currency),
        notes: account.notes,
      })),
      ledgerAccounts: accounts.map((account) => ({
        code: account.code,
        type: account.type,
        name: account.name,
        currency: account.currency,
      })),
    };
  }

  private async requireTenant(id: string) {
    const tenant = await this.prisma.tenant.findUnique({ where: { id } });
    if (!tenant) throw new NotFoundException('Organisation not found.');
    return tenant;
  }
}
