import {
  Body,
  Controller,
  Get,
  Headers,
  Param,
  ParseUUIDPipe,
  Post,
  Req,
  Res,
} from '@nestjs/common';
import { ApiBearerAuth, ApiHeader, ApiOperation, ApiSecurity, ApiTags } from '@nestjs/swagger';
import { createHash } from 'crypto';
import type { Request, Response } from 'express';
import { Permissions } from '@texthub/shared';
import type { AuthContext } from '../../common/auth-context';
import { CurrentAuth } from '../../common/current-auth.decorator';
import { requestMeta } from '../../common/request-meta';
import { RequirePermissions } from '../../common/require-permissions.decorator';
import { CreateChildDto } from './dto';
import { IdempotencyService } from './idempotency.service';
import { ResellerService } from './reseller.service';

@ApiTags('reseller')
@ApiBearerAuth()
@ApiSecurity('tenant')
@Controller('reseller/children')
export class ResellerController {
  constructor(
    private readonly reseller: ResellerService,
    private readonly idempotency: IdempotencyService,
  ) {}

  @Get()
  @RequirePermissions(Permissions.ChildrenRead)
  @ApiOperation({ summary: 'List child customers of the current reseller' })
  list(@CurrentAuth() auth: AuthContext) {
    return this.reseller.listChildren(auth);
  }

  @Get(':id')
  @RequirePermissions(Permissions.ChildrenRead)
  @ApiOperation({ summary: 'Read one child customer owned by the current reseller' })
  get(@CurrentAuth() auth: AuthContext, @Param('id', ParseUUIDPipe) id: string) {
    return this.reseller.getChild(auth, id);
  }

  @Post()
  @RequirePermissions(Permissions.ChildrenCreate)
  @ApiOperation({ summary: 'Create a child customer under the current reseller' })
  @ApiHeader({ name: 'Idempotency-Key', required: false })
  async create(
    @CurrentAuth() auth: AuthContext,
    @Body() dto: CreateChildDto,
    @Headers('idempotency-key') idempotencyKey: string | undefined,
    @Req() req: Request,
    @Res({ passthrough: true }) res: Response,
  ) {
    const requestHash = createHash('sha256').update(JSON.stringify(dto)).digest('hex');
    const gate = await this.idempotency.begin(
      auth.tenant.id,
      'reseller.child.create',
      idempotencyKey?.trim() || undefined,
      requestHash,
    );
    if (gate.kind === 'replay') {
      res.status(gate.status);
      return gate.body;
    }
    try {
      const body = await this.reseller.createChild(auth, dto, requestMeta(req));
      if (gate.kind === 'new') {
        await this.idempotency.complete(gate.id, 201, JSON.parse(JSON.stringify(body)) as never);
      }
      res.status(201);
      return body;
    } catch (error) {
      if (gate.kind === 'new') await this.idempotency.abandon(gate.id);
      throw error;
    }
  }
}
