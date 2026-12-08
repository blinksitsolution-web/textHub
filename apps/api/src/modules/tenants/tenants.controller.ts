import { Body, Controller, Get, Patch, Post, Req } from '@nestjs/common';
import { ApiBearerAuth, ApiOperation, ApiSecurity, ApiTags } from '@nestjs/swagger';
import type { Request } from 'express';
import { Permissions } from '@texthub/shared';
import type { AuthContext } from '../../common/auth-context';
import { CurrentAuth } from '../../common/current-auth.decorator';
import { requestMeta } from '../../common/request-meta';
import { RequirePermissions } from '../../common/require-permissions.decorator';
import { CreateMemberDto, UpdateTenantDto } from './dto';
import { TenantsService } from './tenants.service';

@ApiTags('tenants')
@ApiBearerAuth()
@ApiSecurity('tenant')
@Controller()
export class TenantsController {
  constructor(private readonly tenants: TenantsService) {}

  @Get('tenants/current')
  @RequirePermissions(Permissions.TenantRead)
  @ApiOperation({ summary: 'Organisation for the current membership' })
  current(@CurrentAuth() auth: AuthContext) {
    return this.tenants.current(auth);
  }

  @Patch('tenants/current')
  @RequirePermissions(Permissions.TenantUpdate)
  @ApiOperation({ summary: 'Rename the current organisation' })
  update(@CurrentAuth() auth: AuthContext, @Body() dto: UpdateTenantDto, @Req() req: Request) {
    return this.tenants.update(auth, dto, requestMeta(req));
  }

  @Get('members')
  @RequirePermissions(Permissions.MembersRead)
  @ApiOperation({ summary: 'Active members of the current organisation' })
  members(@CurrentAuth() auth: AuthContext) {
    return this.tenants.listMembers(auth);
  }

  @Post('members')
  @RequirePermissions(Permissions.MembersManage)
  @ApiOperation({ summary: 'Add a member to the current organisation' })
  createMember(
    @CurrentAuth() auth: AuthContext,
    @Body() dto: CreateMemberDto,
    @Req() req: Request,
  ) {
    return this.tenants.createMember(auth, dto, requestMeta(req));
  }
}
