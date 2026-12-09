import {
  BadRequestException,
  Body,
  Controller,
  Delete,
  Get,
  HttpCode,
  Param,
  ParseUUIDPipe,
  Post,
} from '@nestjs/common';
import { ApiBearerAuth, ApiTags } from '@nestjs/swagger';
import { IsOptional, IsString, IsUUID, MinLength } from 'class-validator';
import { formatPesewas, Permissions } from '@texthub/shared';
import type { AuthContext } from '../../common/auth-context';
import { CurrentAuth } from '../../common/current-auth.decorator';
import { RequirePermissions } from '../../common/require-permissions.decorator';
import { postLedger } from '../../domain/ledger';
import { PrismaService } from '../../prisma/prisma.service';

class BundleBuyDto {
  @IsUUID()
  bundleId!: string;
}

class ServiceDto {
  @IsString()
  @MinLength(2)
  kind!: string;

  @IsString()
  @MinLength(3)
  details!: string;
}

class TicketDto {
  @IsString()
  @MinLength(3)
  subject!: string;

  @IsString()
  @MinLength(3)
  body!: string;
}

class ContactEditDto {
  @IsOptional()
  @IsString()
  name?: string;

  @IsOptional()
  @IsString()
  birthday?: string;
}

@ApiTags('workspace')
@ApiBearerAuth()
@Controller()
export class WorkspaceController {
  constructor(private readonly prisma: PrismaService) {}

  @Get('credits')
  @RequirePermissions(Permissions.WalletRead)
  async credits(@CurrentAuth() auth: AuthContext) {
    const [balance, bundles] = await Promise.all([
      this.prisma.smsBalance.findUnique({ where: { tenantId: auth.tenant.id } }),
      this.prisma.creditBundle.findMany({
        where: { active: true },
        orderBy: { pricePesewas: 'asc' },
      }),
    ]);
    return {
      nonExpiry: balance?.nonExpiry ?? 0,
      expiry: balance?.expiry ?? 0,
      expiryAt: balance?.expiryAt?.toISOString() ?? null,
      used: balance?.used ?? 0,
      bundles: bundles.map((bundle) => ({
        id: bundle.id,
        name: bundle.name,
        kind: bundle.kind,
        smsCredits: bundle.smsCredits,
        price: formatPesewas(bundle.pricePesewas),
        validDays: bundle.validDays,
      })),
    };
  }

  @Post('credits/buy')
  @RequirePermissions(Permissions.WalletTopUp)
  async buy(@CurrentAuth() auth: AuthContext, @Body() dto: BundleBuyDto) {
    const bundle = await this.prisma.creditBundle.findFirst({
      where: { id: dto.bundleId, active: true },
    });
    if (!bundle) throw new BadRequestException('That bundle is not for sale.');
    try {
      await postLedger(this.prisma, {
        idempotencyKey: `bundle:${auth.tenant.id}:${bundle.id}:${Date.now()}`,
        kind: 'bundle_purchase',
        description: bundle.name,
        actorUserId: auth.user.id,
        lines: [
          {
            accountCode: `wallet:${auth.tenant.id}:available`,
            direction: 'debit',
            amountPesewas: bundle.pricePesewas,
          },
          {
            accountCode: 'platform:revenue:GHS',
            direction: 'credit',
            amountPesewas: bundle.pricePesewas,
          },
        ],
        wallets: [
          { tenantId: auth.tenant.id, availableDelta: -bundle.pricePesewas, reservedDelta: 0n },
        ],
      });
    } catch (error) {
      throw new BadRequestException(
        error instanceof Error ? error.message : 'The wallet could not pay for this bundle.',
      );
    }
    const expiryAt =
      bundle.kind === 'expiry' && bundle.validDays
        ? new Date(Date.now() + bundle.validDays * 86_400_000)
        : undefined;
    const current = await this.prisma.smsBalance.findUnique({
      where: { tenantId: auth.tenant.id },
    });
    await this.prisma.smsBalance.upsert({
      where: { tenantId: auth.tenant.id },
      update: {
        nonExpiry:
          (current?.nonExpiry ?? 0) + (bundle.kind === 'non_expiry' ? bundle.smsCredits : 0),
        expiry: (current?.expiry ?? 0) + (bundle.kind === 'expiry' ? bundle.smsCredits : 0),
        expiryAt: expiryAt ?? current?.expiryAt ?? null,
      },
      create: {
        tenantId: auth.tenant.id,
        nonExpiry: bundle.kind === 'non_expiry' ? bundle.smsCredits : 0,
        expiry: bundle.kind === 'expiry' ? bundle.smsCredits : 0,
        expiryAt: expiryAt ?? null,
      },
    });
    return { ok: true };
  }

  @Delete('contacts/:id')
  @RequirePermissions(Permissions.ContactsManage)
  @HttpCode(200)
  async removeContact(@CurrentAuth() auth: AuthContext, @Param('id', ParseUUIDPipe) id: string) {
    await this.prisma.contact.deleteMany({ where: { id, tenantId: auth.tenant.id } });
    return { ok: true };
  }

  @Post('contacts/:id')
  @RequirePermissions(Permissions.ContactsManage)
  @HttpCode(200)
  async editContact(
    @CurrentAuth() auth: AuthContext,
    @Param('id', ParseUUIDPipe) id: string,
    @Body() dto: ContactEditDto,
  ) {
    const birthday = dto.birthday ? new Date(dto.birthday) : undefined;
    await this.prisma.contact.updateMany({
      where: { id, tenantId: auth.tenant.id },
      data: {
        name: dto.name,
        birthday: birthday && !Number.isNaN(birthday.getTime()) ? birthday : undefined,
      },
    });
    return { ok: true };
  }

  @Delete('groups/:id')
  @RequirePermissions(Permissions.ContactsManage)
  @HttpCode(200)
  async removeGroup(@CurrentAuth() auth: AuthContext, @Param('id', ParseUUIDPipe) id: string) {
    await this.prisma.contactGroup.deleteMany({ where: { id, tenantId: auth.tenant.id } });
    return { ok: true };
  }

  @Get('campaigns/:id')
  @RequirePermissions(Permissions.CampaignsRead)
  async campaign(@CurrentAuth() auth: AuthContext, @Param('id', ParseUUIDPipe) id: string) {
    const campaign = await this.prisma.campaign.findFirst({
      where: { id, tenantId: auth.tenant.id },
      include: { messages: { orderBy: { createdAt: 'asc' }, take: 200 } },
    });
    if (!campaign) throw new BadRequestException('Campaign not found.');
    return {
      id: campaign.id,
      name: campaign.name,
      status: campaign.status,
      body: campaign.body,
      senderId: campaign.senderId,
      messages: campaign.messages.map((message) => ({
        id: message.id,
        to: message.toE164,
        status: message.status,
        segments: message.segments,
        network: message.network,
      })),
    };
  }

  @Get('onboarding')
  @RequirePermissions(Permissions.TenantRead)
  async onboarding(@CurrentAuth() auth: AuthContext) {
    const [sender, campaign, profile] = await Promise.all([
      this.prisma.senderId.count({ where: { tenantId: auth.tenant.id, status: 'approved' } }),
      this.prisma.campaign.count({ where: { tenantId: auth.tenant.id } }),
      this.prisma.tenant.findUnique({ where: { id: auth.tenant.id } }),
    ]);
    return {
      items: [
        {
          key: 'profile',
          label: 'Complete your organisation profile',
          done: Boolean(profile?.legalName),
        },
        { key: 'sender', label: 'Create your first sender ID', done: sender > 0 },
        { key: 'campaign', label: 'Send your first SMS campaign', done: campaign > 0 },
      ],
    };
  }

  @Post('services')
  @RequirePermissions(Permissions.TenantRead)
  request(@CurrentAuth() auth: AuthContext, @Body() dto: ServiceDto) {
    return this.prisma.serviceRequest.create({
      data: { tenantId: auth.tenant.id, kind: dto.kind, details: dto.details },
    });
  }

  @Get('services')
  @RequirePermissions(Permissions.TenantRead)
  async services(@CurrentAuth() auth: AuthContext) {
    const rows = await this.prisma.serviceRequest.findMany({
      where: { tenantId: auth.tenant.id },
      orderBy: { createdAt: 'desc' },
    });
    return { items: rows };
  }

  @Post('tickets')
  @RequirePermissions(Permissions.TenantRead)
  async openTicket(@CurrentAuth() auth: AuthContext, @Body() dto: TicketDto) {
    const ticket = await this.prisma.supportTicket.create({
      data: { tenantId: auth.tenant.id, subject: dto.subject, status: 'open' },
    });
    await this.prisma.ticketReply.create({
      data: { ticketId: ticket.id, authorName: auth.user.fullName, body: dto.body, staff: false },
    });
    return { id: ticket.id };
  }
}
