import { Controller, Get } from '@nestjs/common';
import { ApiBearerAuth, ApiOperation, ApiSecurity, ApiTags } from '@nestjs/swagger';
import { Permissions } from '@texthub/shared';
import { CurrentAuth } from '../../common/current-auth.decorator';
import type { AuthContext } from '../../common/auth-context';
import { RequirePermissions } from '../../common/require-permissions.decorator';
import { PrismaService } from '../../prisma/prisma.service';

@ApiTags('audit')
@ApiBearerAuth()
@ApiSecurity('tenant')
@Controller('audit')
export class AuditController {
  constructor(private readonly prisma: PrismaService) {}

  @Get()
  @RequirePermissions(Permissions.AuditRead)
  @ApiOperation({ summary: 'Recent security audit events visible to the current organisation' })
  async list(@CurrentAuth() auth: AuthContext) {
    const platformWide = auth.permissions.includes(Permissions.AuditReadPlatform);
    const logs = await this.prisma.auditLog.findMany({
      where: platformWide
        ? undefined
        : {
            OR: [{ targetTenantId: auth.tenant.id }, { actorTenantId: auth.tenant.id }],
          },
      orderBy: { createdAt: 'desc' },
      take: 50,
      include: {
        actor: { select: { email: true, fullName: true } },
        targetTenant: { select: { id: true, name: true } },
      },
    });

    return {
      items: logs.map((log) => ({
        id: log.id,
        action: log.action,
        entityType: log.entityType,
        entityId: log.entityId,
        metadata: log.metadata,
        actorUserId: log.actorUserId,
        actorEmail: log.actor?.email ?? null,
        actorName: log.actor?.fullName ?? null,
        actorTenantId: log.actorTenantId,
        targetTenantId: log.targetTenantId,
        targetTenantName: log.targetTenant?.name ?? null,
        ipAddress: log.ipAddress,
        createdAt: log.createdAt.toISOString(),
      })),
    };
  }
}
