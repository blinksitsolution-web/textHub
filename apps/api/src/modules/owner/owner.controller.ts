import {
  BadRequestException,
  Body,
  Controller,
  Get,
  Header,
  HttpCode,
  Param,
  ParseUUIDPipe,
  Patch,
  Post,
  Put,
  Query,
  Req,
} from '@nestjs/common';
import { ApiBearerAuth, ApiTags } from '@nestjs/swagger';
import {
  IsBoolean,
  IsIn,
  IsInt,
  IsOptional,
  IsString,
  MaxLength,
  Min,
  MinLength,
} from 'class-validator';
import type { Request } from 'express';
import { formatPesewas, normalizeGhanaPhone, Permissions } from '@texthub/shared';
import type { AuthContext } from '../../common/auth-context';
import { CurrentAuth } from '../../common/current-auth.decorator';
import { requestMeta } from '../../common/request-meta';
import { RequirePermissions } from '../../common/require-permissions.decorator';
import { dispatchMessage } from '../../domain/messaging';
import { PrismaService } from '../../prisma/prisma.service';
import { AuditService } from '../audit/audit.service';
import { TokenService } from '../auth/token.service';

class ProfileDto {
  @IsOptional() @IsIn(['pending', 'submitted', 'verified', 'rejected']) kycStatus?: string;
  @IsOptional() @IsString() registrationNumber?: string;
  @IsOptional() @IsString() accountManager?: string;
  @IsOptional() @IsString() notes?: string;
  @IsOptional() @IsInt() @Min(1) tpsLimit?: number;
  @IsOptional() @IsInt() @Min(1) dailyCap?: number;
  @IsOptional() @IsInt() @Min(0) creditLimitPesewas?: number;
  @IsOptional() @IsBoolean() postpaid?: boolean;
}

class RuleDto {
  @IsString() @MinLength(2) @MaxLength(40) pattern!: string;
  @IsIn(['block', 'hold', 'flag']) action!: string;
  @IsOptional() @IsString() note?: string;
}

class PhoneDto {
  @IsString() phone!: string;
  @IsString() @MinLength(3) reason!: string;
}

class RouteDto {
  @IsString() name!: string;
  @IsOptional() @IsIn(['mtn', 'telecel', 'airteltigo', 'unknown']) network?: string;
  @IsIn(['hubtel', 'advest']) primaryProvider!: 'hubtel' | 'advest';
  @IsOptional() @IsIn(['hubtel', 'advest']) fallbackProvider?: 'hubtel' | 'advest';
  @IsOptional() @IsInt() priority?: number;
}

class PromotionDto {
  @IsString() @MinLength(3) code!: string;
  @IsInt() @Min(1) bonusPesewas!: number;
  @IsOptional() @IsString() note?: string;
}

class TicketReplyDto {
  @IsString() @MinLength(1) body!: string;
}

class AnnouncementDto {
  @IsString() title!: string;
  @IsString() body!: string;
  @IsOptional() @IsIn(['all', 'direct', 'reseller']) audience?: string;
}

class FlagDto {
  @IsBoolean() enabled!: boolean;
}

@ApiTags('owner')
@ApiBearerAuth()
@Controller('admin')
export class OwnerController {
  constructor(
    private readonly prisma: PrismaService,
    private readonly audit: AuditService,
    private readonly tokens: TokenService,
  ) {}

  @Get('overview')
  @RequirePermissions(Permissions.AdminOps)
  async overview() {
    const since = new Date(Date.now() - 24 * 60 * 60 * 1000);
    const [messages, attempts, queued, held, unknown, outbox, feed, prepaid] = await Promise.all([
      this.prisma.message.findMany({
        where: { createdAt: { gte: since } },
        select: {
          status: true,
          network: true,
          providerCode: true,
          retailPesewas: true,
          wholesalePesewas: true,
          resellerMarginPesewas: true,
        },
      }),
      this.prisma.providerAttempt.findMany({
        where: { createdAt: { gte: since } },
        select: { providerCode: true, durationMs: true, outcome: true },
      }),
      this.prisma.message.count({ where: { status: 'queued' } }),
      this.prisma.message.count({ where: { status: 'held' } }),
      this.prisma.message.count({ where: { status: 'unknown' } }),
      this.prisma.outboxEvent.count({ where: { status: 'pending' } }),
      this.prisma.message.findMany({
        orderBy: { createdAt: 'desc' },
        take: 12,
        select: {
          id: true,
          toE164: true,
          status: true,
          senderId: true,
          createdAt: true,
          tenant: { select: { name: true } },
        },
      }),
      this.prisma.providerAccount.findMany(),
    ]);
    let delivered = 0;
    let terminal = 0;
    let revenue = 0n;
    let cost = 0n;
    const byNetwork = new Map<string, { sent: number; delivered: number }>();
    for (const message of messages) {
      const bucket = byNetwork.get(message.network) ?? { sent: 0, delivered: 0 };
      bucket.sent += 1;
      if (message.status === 'delivered') {
        delivered += 1;
        bucket.delivered += 1;
        revenue += message.retailPesewas;
        cost += message.wholesalePesewas;
      }
      if (['delivered', 'undelivered', 'rejected'].includes(message.status)) terminal += 1;
      byNetwork.set(message.network, bucket);
    }
    const byProvider = new Map<string, { attempts: number; accepted: number; latency: number }>();
    for (const attempt of attempts) {
      const bucket = byProvider.get(attempt.providerCode) ?? {
        attempts: 0,
        accepted: 0,
        latency: 0,
      };
      bucket.attempts += 1;
      if (attempt.outcome === 'accepted') bucket.accepted += 1;
      bucket.latency += attempt.durationMs ?? 0;
      byProvider.set(attempt.providerCode, bucket);
    }
    const alerts: string[] = [];
    if (held > 0) alerts.push(`${held} message(s) are held for review.`);
    if (unknown > 0)
      alerts.push(
        `${unknown} message(s) are ambiguous and must not be retried on another provider.`,
      );
    for (const account of prepaid) {
      if (account.prepaidBalancePesewas < 50_000n) {
        alerts.push(
          `${account.displayName} prepaid balance is ${formatPesewas(account.prepaidBalancePesewas)}.`,
        );
      }
    }
    const maintenance = await this.prisma.systemSetting.findUnique({
      where: { key: 'maintenance_mode' },
    });
    if (maintenance?.value === true) alerts.push('Maintenance mode is on. New sends are paused.');
    return {
      sent: messages.length,
      delivered,
      deliveryRate: terminal === 0 ? 0 : Math.round((delivered / terminal) * 1000) / 10,
      revenueFormatted: formatPesewas(revenue),
      marginFormatted: formatPesewas(revenue - cost),
      queueDepth: queued + outbox,
      held,
      unknown,
      networks: [...byNetwork.entries()].map(([label, value]) => ({ label, ...value })),
      providers: [...byProvider.entries()].map(([label, value]) => ({
        label,
        attempts: value.attempts,
        acceptRate:
          value.attempts === 0 ? 0 : Math.round((value.accepted / value.attempts) * 1000) / 10,
        averageLatencyMs: value.attempts === 0 ? 0 : Math.round(value.latency / value.attempts),
      })),
      feed: feed.map((row) => ({
        id: row.id,
        tenant: row.tenant.name,
        to: row.toE164,
        senderId: row.senderId,
        status: row.status,
        at: row.createdAt.toISOString(),
      })),
      alerts,
    };
  }

  @Get('tenants/:id/profile')
  @RequirePermissions(Permissions.AdminTenantsRead)
  async profile(@Param('id', ParseUUIDPipe) id: string) {
    const tenant = await this.prisma.tenant.findUnique({
      where: { id },
      include: { profile: true, wallet: true, pricePlan: true },
    });
    if (!tenant) throw new BadRequestException('Organisation not found.');
    return {
      id: tenant.id,
      name: tenant.name,
      type: tenant.type,
      status: tenant.status,
      plan: tenant.pricePlan?.name ?? 'Default',
      wallet: tenant.wallet ? formatPesewas(tenant.wallet.availableBalancePesewas) : '—',
      profile: tenant.profile,
    };
  }

  @Patch('tenants/:id/profile')
  @RequirePermissions(Permissions.AdminOpsManage)
  async saveProfile(
    @CurrentAuth() auth: AuthContext,
    @Param('id', ParseUUIDPipe) id: string,
    @Body() dto: ProfileDto,
    @Req() req: Request,
  ) {
    const data = {
      kycStatus: dto.kycStatus,
      registrationNumber: dto.registrationNumber,
      accountManager: dto.accountManager,
      notes: dto.notes,
      tpsLimit: dto.tpsLimit,
      dailyCap: dto.dailyCap,
      creditLimitPesewas:
        dto.creditLimitPesewas == null ? undefined : BigInt(dto.creditLimitPesewas),
      postpaid: dto.postpaid,
    };
    const profile = await this.prisma.tenantProfile.upsert({
      where: { tenantId: id },
      update: data,
      create: { tenantId: id, ...data, notes: dto.notes ?? '' },
    });
    await this.audit.write({
      actorUserId: auth.user.id,
      actorTenantId: auth.tenant.id,
      targetTenantId: id,
      action: 'tenant.profile_updated',
      entityType: 'tenant_profile',
      entityId: id,
      ...requestMeta(req),
    });
    return profile;
  }

  @Post('tenants/:id/impersonate')
  @RequirePermissions(Permissions.AdminImpersonate)
  async impersonate(
    @CurrentAuth() auth: AuthContext,
    @Param('id', ParseUUIDPipe) id: string,
    @Req() req: Request,
  ) {
    const owner = await this.prisma.membership.findFirst({
      where: { tenantId: id, role: 'owner', status: 'active' },
      include: { user: true, tenant: true },
    });
    if (!owner || owner.user.status !== 'active') {
      throw new BadRequestException('This organisation has no active owner to open.');
    }
    const issued = await this.tokens.issue(owner.userId, requestMeta(req));
    await this.audit.write({
      actorUserId: auth.user.id,
      actorTenantId: auth.tenant.id,
      targetTenantId: id,
      action: 'admin.impersonate',
      entityType: 'user',
      entityId: owner.userId,
      metadata: { email: owner.user.email, tenant: owner.tenant.name },
      ...requestMeta(req),
    });
    return {
      accessToken: issued.accessToken,
      refreshToken: issued.refreshToken,
      expiresIn: issued.expiresIn,
      tenantId: id,
      email: owner.user.email,
    };
  }

  @Get('messages')
  @RequirePermissions(Permissions.AdminOps)
  async messages(@Query('q') q?: string, @Query('status') status?: string) {
    const rows = await this.prisma.message.findMany({
      where: {
        ...(status ? { status: status as 'held' } : {}),
        ...(q
          ? {
              OR: [
                { toE164: { contains: q } },
                { body: { contains: q, mode: 'insensitive' } },
                { senderId: { contains: q, mode: 'insensitive' } },
              ],
            }
          : {}),
      },
      include: { tenant: { select: { name: true } } },
      orderBy: { createdAt: 'desc' },
      take: 80,
    });
    return {
      items: rows.map((row) => ({
        id: row.id,
        tenant: row.tenant.name,
        to: row.toE164,
        body: row.body,
        status: row.status,
        network: row.network,
        senderId: row.senderId,
        ambiguous: row.ambiguous,
        at: row.createdAt.toISOString(),
      })),
    };
  }

  @Post('messages/:id/resend')
  @RequirePermissions(Permissions.AdminOpsManage)
  @HttpCode(200)
  async resend(
    @CurrentAuth() auth: AuthContext,
    @Param('id', ParseUUIDPipe) id: string,
    @Req() req: Request,
  ) {
    const message = await this.prisma.message.findUnique({ where: { id } });
    if (!message) throw new BadRequestException('Message not found.');
    if (message.ambiguous || message.status === 'unknown') {
      throw new BadRequestException(
        'An ambiguous message cannot be resent. Release the hold or wait for the provider status.',
      );
    }
    if (message.status === 'held') {
      await this.prisma.message.update({ where: { id }, data: { status: 'queued' } });
      await dispatchMessage(this.prisma, id);
    } else if (message.status === 'rejected' || message.status === 'undelivered') {
      throw new BadRequestException(
        'Rejected messages were refunded. The customer should send a new message.',
      );
    } else {
      throw new BadRequestException('This message is not waiting to be sent.');
    }
    await this.audit.write({
      actorUserId: auth.user.id,
      actorTenantId: auth.tenant.id,
      targetTenantId: message.tenantId,
      action: 'sms.resent',
      entityType: 'message',
      entityId: id,
      ...requestMeta(req),
    });
    return { ok: true };
  }

  @Get('moderation')
  @RequirePermissions(Permissions.AdminOps)
  async moderation() {
    const rows = await this.prisma.campaign.findMany({
      where: { moderation: 'pending' },
      include: { tenant: { select: { name: true } } },
      orderBy: { createdAt: 'asc' },
    });
    return {
      items: rows.map((row) => ({
        id: row.id,
        tenant: row.tenant.name,
        name: row.name,
        body: row.body,
        senderId: row.senderId,
        recipients: row.recipientCount,
      })),
    };
  }

  @Post('campaigns/:id/moderate')
  @RequirePermissions(Permissions.AdminOpsManage)
  @HttpCode(200)
  async moderate(
    @CurrentAuth() auth: AuthContext,
    @Param('id', ParseUUIDPipe) id: string,
    @Body() body: { decision: 'approved' | 'rejected' },
    @Req() req: Request,
  ) {
    const campaign = await this.prisma.campaign.update({
      where: { id },
      data: {
        moderation: body.decision,
        status: body.decision === 'approved' ? 'scheduled' : 'cancelled',
        scheduleAt: body.decision === 'approved' ? new Date() : undefined,
      },
    });
    await this.audit.write({
      actorUserId: auth.user.id,
      actorTenantId: auth.tenant.id,
      targetTenantId: campaign.tenantId,
      action: `campaign.${body.decision}`,
      entityType: 'campaign',
      entityId: id,
      ...requestMeta(req),
    });
    return { ok: true };
  }

  @Get('content-rules')
  @RequirePermissions(Permissions.AdminOps)
  rules() {
    return this.prisma.contentRule.findMany({ orderBy: { createdAt: 'desc' } });
  }

  @Post('content-rules')
  @RequirePermissions(Permissions.AdminOpsManage)
  createRule(@Body() dto: RuleDto) {
    return this.prisma.contentRule.create({
      data: { pattern: dto.pattern, action: dto.action, note: dto.note ?? '' },
    });
  }

  @Get('blacklist')
  @RequirePermissions(Permissions.AdminOps)
  blacklist() {
    return this.prisma.platformBlacklist.findMany({ orderBy: { createdAt: 'desc' } });
  }

  @Post('blacklist')
  @RequirePermissions(Permissions.AdminOpsManage)
  addBlacklist(@Body() dto: PhoneDto) {
    const phone = normalizeGhanaPhone(dto.phone);
    if (!phone) throw new BadRequestException('Enter a valid Ghana number.');
    return this.prisma.platformBlacklist.upsert({
      where: { phoneE164: phone },
      update: { reason: dto.reason },
      create: { phoneE164: phone, reason: dto.reason },
    });
  }

  @Get('sender-registry')
  @RequirePermissions(Permissions.SenderIdsReview)
  async registry() {
    const rows = await this.prisma.senderId.findMany({
      include: { tenant: { select: { name: true } }, networks: true },
      orderBy: { createdAt: 'desc' },
      take: 100,
    });
    return {
      items: rows.map((row) => ({
        id: row.id,
        value: row.value,
        tenant: row.tenant.name,
        status: row.status,
        documentName: row.documentName,
        networks: row.networks.map((network) => `${network.network}:${network.status}`),
      })),
    };
  }

  @Get('routing')
  @RequirePermissions(Permissions.AdminProvidersRead)
  async routing() {
    const [rules, prefixes, accounts] = await Promise.all([
      this.prisma.routingRule.findMany({ orderBy: { priority: 'asc' } }),
      this.prisma.networkPrefix.findMany({ orderBy: { prefix: 'asc' } }),
      this.prisma.providerAccount.findMany(),
    ]);
    return {
      rules,
      prefixes,
      balances: accounts.map((account) => ({
        code: account.providerCode,
        name: account.displayName,
        status: account.status,
        balance: formatPesewas(account.prepaidBalancePesewas),
      })),
    };
  }

  @Post('routing')
  @RequirePermissions(Permissions.AdminProvidersManage)
  createRoute(@Body() dto: RouteDto) {
    return this.prisma.routingRule.create({
      data: {
        name: dto.name,
        network: dto.network as 'mtn' | 'telecel' | 'airteltigo' | 'unknown' | undefined,
        primaryProvider: dto.primaryProvider,
        fallbackProvider: dto.fallbackProvider ?? null,
        priority: dto.priority ?? 100,
      },
    });
  }

  @Get('finance')
  @RequirePermissions(Permissions.AdminFinance)
  async finance() {
    const [payments, invoices, adjustments, promotions, vat] = await Promise.all([
      this.prisma.payment.findMany({
        orderBy: { createdAt: 'desc' },
        take: 30,
        include: { tenant: { select: { name: true } } },
      }),
      this.prisma.invoice.findMany({ orderBy: { issuedAt: 'desc' }, take: 30 }),
      this.prisma.walletAdjustment.findMany({ orderBy: { createdAt: 'desc' }, take: 30 }),
      this.prisma.promotion.findMany({ orderBy: { createdAt: 'desc' } }),
      this.prisma.systemSetting.findUnique({ where: { key: 'vat_percent' } }),
    ]);
    return {
      vatPercent: typeof vat?.value === 'number' ? vat.value : 0,
      payments: payments.map((row) => ({
        reference: row.reference,
        tenant: row.tenant.name,
        provider: row.provider,
        status: row.status,
        amount: formatPesewas(row.amountPesewas),
      })),
      invoices: invoices.map((row) => ({
        number: row.number,
        kind: row.kind,
        amount: formatPesewas(row.amountPesewas),
        description: row.description,
      })),
      adjustments: adjustments.map((row) => ({
        id: row.id,
        direction: row.direction,
        status: row.status,
        amount: formatPesewas(row.amountPesewas),
        reason: row.reason,
      })),
      promotions: promotions.map((row) => ({
        code: row.code,
        bonus: formatPesewas(row.bonusPesewas),
        redeemed: row.redeemedCount,
        active: row.active,
        note: row.note,
      })),
    };
  }

  @Get('finance/export')
  @RequirePermissions(Permissions.AdminFinance)
  @Header('content-type', 'text/csv; charset=utf-8')
  async exportFinance(@Query('format') format?: string) {
    const rows = await this.prisma.payment.findMany({ orderBy: { createdAt: 'desc' }, take: 500 });
    const lines = [
      'created_at,reference,provider,status,pesewas',
      ...rows.map((row) =>
        [
          row.createdAt.toISOString(),
          row.reference,
          row.provider,
          row.status,
          row.amountPesewas.toString(),
        ].join(','),
      ),
    ];
    if (format === 'pdf') return simplePdf(lines);
    if (format === 'xls') return spreadsheet(lines);
    return lines.join('\n');
  }

  @Post('promotions')
  @RequirePermissions(Permissions.AdminFinance)
  createPromotion(@Body() dto: PromotionDto) {
    return this.prisma.promotion.create({
      data: {
        code: dto.code.trim().toUpperCase(),
        bonusPesewas: BigInt(dto.bonusPesewas),
        note: dto.note ?? '',
      },
    });
  }

  @Put('settings/vat')
  @RequirePermissions(Permissions.AdminSettings)
  vat(@Body() body: { percent: number }) {
    return this.prisma.systemSetting.upsert({
      where: { key: 'vat_percent' },
      update: { value: body.percent },
      create: { key: 'vat_percent', value: body.percent },
    });
  }

  @Get('reports')
  @RequirePermissions(Permissions.AdminAnalytics)
  async reports() {
    const schedules = await this.prisma.reportSchedule.findMany();
    const tenants = await this.prisma.tenant.findMany({
      where: { type: { not: 'platform' } },
      include: { _count: { select: { messages: true } }, wallet: true },
      orderBy: { name: 'asc' },
    });
    return {
      schedules,
      tenants: tenants.map((tenant) => ({
        name: tenant.name,
        type: tenant.type,
        messages: tenant._count.messages,
        balance: tenant.wallet ? formatPesewas(tenant.wallet.availableBalancePesewas) : '—',
      })),
    };
  }

  @Get('tickets')
  @RequirePermissions(Permissions.AdminSupport)
  async tickets() {
    const rows = await this.prisma.supportTicket.findMany({
      include: { tenant: { select: { name: true } }, replies: { orderBy: { createdAt: 'asc' } } },
      orderBy: { updatedAt: 'desc' },
    });
    return {
      items: rows.map((row) => ({
        id: row.id,
        tenant: row.tenant.name,
        subject: row.subject,
        status: row.status,
        replies: row.replies.map((reply) => ({
          author: reply.authorName,
          body: reply.body,
          staff: reply.staff,
        })),
      })),
    };
  }

  @Post('tickets/:id/reply')
  @RequirePermissions(Permissions.AdminSupport)
  async reply(
    @CurrentAuth() auth: AuthContext,
    @Param('id', ParseUUIDPipe) id: string,
    @Body() dto: TicketReplyDto,
  ) {
    await this.prisma.ticketReply.create({
      data: { ticketId: id, authorName: auth.user.fullName, body: dto.body, staff: true },
    });
    await this.prisma.supportTicket.update({ where: { id }, data: { status: 'pending' } });
    return { ok: true };
  }

  @Get('announcements')
  @RequirePermissions(Permissions.AdminSupport)
  announcements() {
    return this.prisma.announcement.findMany({ orderBy: { publishedAt: 'desc' } });
  }

  @Post('announcements')
  @RequirePermissions(Permissions.AdminOpsManage)
  announce(@Body() dto: AnnouncementDto) {
    return this.prisma.announcement.create({
      data: { title: dto.title, body: dto.body, audience: dto.audience ?? 'all' },
    });
  }

  @Get('templates')
  @RequirePermissions(Permissions.AdminSettings)
  templates() {
    return this.prisma.noticeTemplate.findMany({ orderBy: { key: 'asc' } });
  }

  @Put('templates/:key')
  @RequirePermissions(Permissions.AdminSettings)
  saveTemplate(
    @Param('key') key: string,
    @Body() body: { subject: string; body: string; channel: string },
  ) {
    return this.prisma.noticeTemplate.upsert({
      where: { key },
      update: { subject: body.subject, body: body.body, channel: body.channel },
      create: { key, subject: body.subject, body: body.body, channel: body.channel },
    });
  }

  @Get('security')
  @RequirePermissions(Permissions.AuditReadPlatform)
  async security() {
    const [events, sessions, keys, ips, mfa] = await Promise.all([
      this.prisma.loginEvent.findMany({ orderBy: { createdAt: 'desc' }, take: 30 }),
      this.prisma.refreshToken.findMany({
        where: { revokedAt: null, expiresAt: { gt: new Date() } },
        include: { user: { select: { email: true } } },
        orderBy: { createdAt: 'desc' },
        take: 20,
      }),
      this.prisma.apiKey.findMany({
        where: { revokedAt: null },
        include: { tenant: { select: { name: true } } },
        take: 30,
      }),
      this.prisma.adminIpRule.findMany(),
      this.prisma.systemSetting.findUnique({ where: { key: 'require_admin_mfa' } }),
    ]);
    return {
      requireAdminMfa: mfa?.value === true,
      events: events.map((row) => ({
        email: row.email,
        success: row.success,
        ip: row.ipAddress,
        at: row.createdAt.toISOString(),
      })),
      sessions: sessions.map((row) => ({
        email: row.user.email,
        ip: row.ipAddress,
        at: row.createdAt.toISOString(),
      })),
      keys: keys.map((row) => ({
        name: row.name,
        tenant: row.tenant.name,
        prefix: row.prefix,
        scopes: row.scopes,
      })),
      ips,
    };
  }

  @Put('security/mfa')
  @RequirePermissions(Permissions.AdminSettings)
  mfa(@Body() dto: FlagDto) {
    return this.prisma.systemSetting.upsert({
      where: { key: 'require_admin_mfa' },
      update: { value: dto.enabled },
      create: { key: 'require_admin_mfa', value: dto.enabled },
    });
  }

  @Post('security/ips')
  @RequirePermissions(Permissions.AdminSettings)
  addIp(@Body() body: { cidr: string; note?: string }) {
    return this.prisma.adminIpRule.create({ data: { cidr: body.cidr, note: body.note ?? '' } });
  }

  @Get('system')
  @RequirePermissions(Permissions.AdminSettings)
  async system() {
    const [settings, flags] = await Promise.all([
      this.prisma.systemSetting.findMany(),
      this.prisma.featureFlag.findMany({ orderBy: { key: 'asc' } }),
    ]);
    return {
      smtp: process.env.SMTP_HOST ? 'smtp' : 'mock',
      smtpHost: process.env.SMTP_HOST ?? null,
      settings,
      flags,
      backups:
        'Database backups follow the host. Render free Postgres has no backups. Take a snapshot before go-live.',
    };
  }

  @Put('system/maintenance')
  @RequirePermissions(Permissions.AdminSettings)
  maintenance(@Body() dto: FlagDto) {
    return this.prisma.systemSetting.upsert({
      where: { key: 'maintenance_mode' },
      update: { value: dto.enabled },
      create: { key: 'maintenance_mode', value: dto.enabled },
    });
  }

  @Put('system/flags/:key')
  @RequirePermissions(Permissions.AdminSettings)
  flag(@Param('key') key: string, @Body() dto: FlagDto) {
    return this.prisma.featureFlag.upsert({
      where: { key },
      update: { enabled: dto.enabled },
      create: { key, enabled: dto.enabled },
    });
  }

  @Get('jobs')
  @RequirePermissions(Permissions.AdminOps)
  async jobs() {
    const [outbox, webhooks, schedules, held] = await Promise.all([
      this.prisma.outboxEvent.groupBy({ by: ['status'], _count: true }),
      this.prisma.webhookDelivery.groupBy({ by: ['status'], _count: true }),
      this.prisma.reportSchedule.findMany(),
      this.prisma.message.count({ where: { status: { in: ['queued', 'held', 'unknown'] } } }),
    ]);
    return { outbox, webhooks, schedules, openMessages: held };
  }
}

function simplePdf(lines: string[]): string {
  const text = lines.join('\n').replace(/[()\\]/g, '');
  const stream = `BT /F1 10 Tf 40 800 Td (${text.split('\n').join(') Tj T* (')}) Tj ET`;
  const objects = [
    '1 0 obj << /Type /Catalog /Pages 2 0 R >> endobj',
    '2 0 obj << /Type /Pages /Count 1 /Kids [3 0 R] >> endobj',
    '3 0 obj << /Type /Page /Parent 2 0 R /MediaBox [0 0 595 842] /Contents 4 0 R /Resources << /Font << /F1 5 0 R >> >> >> endobj',
    `4 0 obj << /Length ${stream.length} >> stream\n${stream}\nendstream endobj`,
    '5 0 obj << /Type /Font /Subtype /Type1 /BaseFont /Helvetica >> endobj',
  ];
  let body = '%PDF-1.4\n';
  const offsets = [0];
  for (const object of objects) {
    offsets.push(body.length);
    body += object + '\n';
  }
  const xref = body.length;
  body += `xref\n0 ${objects.length + 1}\n0000000000 65535 f \n`;
  for (const offset of offsets.slice(1)) body += `${String(offset).padStart(10, '0')} 00000 n \n`;
  body += `trailer << /Size ${objects.length + 1} /Root 1 0 R >>\nstartxref\n${xref}\n%%EOF`;
  return body;
}

function spreadsheet(lines: string[]): string {
  const rows = lines
    .map(
      (line) =>
        `<Row>${line
          .split(',')
          .map((cell) => `<Cell><Data ss:Type="String">${cell}</Data></Cell>`)
          .join('')}</Row>`,
    )
    .join('');
  return `<?xml version="1.0"?><Workbook xmlns="urn:schemas-microsoft-com:office:spreadsheet" xmlns:ss="urn:schemas-microsoft-com:office:spreadsheet"><Worksheet ss:Name="Payments"><Table>${rows}</Table></Worksheet></Workbook>`;
}
