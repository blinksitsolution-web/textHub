import { Body, Controller, Get, Param, ParseUUIDPipe, Post, Query, Req } from '@nestjs/common';
import { ApiBearerAuth, ApiOperation, ApiSecurity, ApiTags } from '@nestjs/swagger';
import type { Request } from 'express';
import { Permissions } from '@texthub/shared';
import type { AuthContext } from '../../common/auth-context';
import { CurrentAuth } from '../../common/current-auth.decorator';
import { requestMeta } from '../../common/request-meta';
import { RequirePermissions } from '../../common/require-permissions.decorator';
import { AdminService } from './admin.service';
import { ListTenantsQuery, SuspendTenantDto } from './dto';

@ApiTags('admin')
@ApiBearerAuth()
@ApiSecurity('tenant')
@Controller('admin')
export class AdminController {
  constructor(private readonly admin: AdminService) {}

  @Get('tenants')
  @RequirePermissions(Permissions.AdminTenantsRead)
  @ApiOperation({ summary: 'List organisations for platform administrators' })
  list(@Query() query: ListTenantsQuery) {
    return this.admin.listTenants(query);
  }

  @Post('tenants/:id/approve')
  @RequirePermissions(Permissions.AdminTenantsApprove)
  @ApiOperation({ summary: 'Approve a pending organisation' })
  approve(
    @CurrentAuth() auth: AuthContext,
    @Param('id', ParseUUIDPipe) id: string,
    @Req() req: Request,
  ) {
    return this.admin.approve(auth, id, requestMeta(req));
  }

  @Post('tenants/:id/suspend')
  @RequirePermissions(Permissions.AdminTenantsSuspend)
  @ApiOperation({ summary: 'Suspend an organisation' })
  suspend(
    @CurrentAuth() auth: AuthContext,
    @Param('id', ParseUUIDPipe) id: string,
    @Body() dto: SuspendTenantDto,
    @Req() req: Request,
  ) {
    return this.admin.suspend(auth, id, dto, requestMeta(req));
  }

  @Post('tenants/:id/reactivate')
  @RequirePermissions(Permissions.AdminTenantsSuspend)
  @ApiOperation({ summary: 'Reactivate a suspended organisation' })
  reactivate(
    @CurrentAuth() auth: AuthContext,
    @Param('id', ParseUUIDPipe) id: string,
    @Req() req: Request,
  ) {
    return this.admin.reactivate(auth, id, requestMeta(req));
  }

  @Get('finance')
  @RequirePermissions(Permissions.AdminProvidersRead)
  @ApiOperation({ summary: 'Provider accounts and platform ledger accounts (schema view)' })
  finance() {
    return this.admin.finance();
  }
}
