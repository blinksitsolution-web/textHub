import {
  BadRequestException,
  Body,
  Controller,
  Get,
  Header,
  HttpCode,
  Post,
  Put,
  Query,
} from '@nestjs/common';
import { ApiBearerAuth, ApiTags } from '@nestjs/swagger';
import * as argon2 from 'argon2';
import { IsArray, IsInt, IsString, Min, MinLength } from 'class-validator';
import { formatPesewas, Permissions } from '@texthub/shared';
import type { AuthContext } from '../../common/auth-context';
import { CurrentAuth } from '../../common/current-auth.decorator';
import { RequirePermissions } from '../../common/require-permissions.decorator';
import { refundPayment } from '../../domain/billing';
import { reportCsv, reportTable, sendDueReports } from '../../domain/reports';
import { PrismaService } from '../../prisma/prisma.service';

class RefundDto {
  @IsString() paymentId!: string;
  @IsInt() @Min(1) amountPesewas!: number;
  @IsString() @MinLength(3) reason!: string;
}

class RoleDto {
  @IsString() @MinLength(2) name!: string;
  @IsArray() @IsString({ each: true }) permissions!: string[];
}

class StaffDto {
  @IsString() fullName!: string;
  @IsString() email!: string;
  @IsString() @MinLength(10) password!: string;
  @IsString() roleId!: string;
}

class RetentionDto {
  @IsInt() @Min(1) days!: number;
}

@ApiTags('owner')
@ApiBearerAuth()
@Controller('admin')
export class OwnerDeskController {
  constructor(private readonly prisma: PrismaService) {}

  @Get('reports/table')
  @RequirePermissions(Permissions.AdminAnalytics)
  table(@Query('dimension') dimension = 'tenant') {
    return reportTable(this.prisma, dimension);
  }

  @Get('reports/export')
  @RequirePermissions(Permissions.AdminAnalytics)
  @Header('content-type', 'text/plain; charset=utf-8')
  async export(@Query('dimension') dimension = 'tenant', @Query('format') format = 'csv') {
    const rows = await reportTable(this.prisma, dimension);
    const csv = reportCsv(rows);
    if (format === 'pdf') return pdf(csv);
    if (format === 'xls') return xls(csv);
    return csv;
  }

  @Post('reports/run')
  @RequirePermissions(Permissions.AdminAnalytics)
  @HttpCode(200)
  async runReports() {
    const sent = await sendDueReports(this.prisma);
    return { sent };
  }

  @Get('accounts')
  @RequirePermissions(Permissions.AdminTenantsRead)
  async accounts() {
    const rows = await this.prisma.tenant.findMany({
      where: { type: { not: 'platform' } },
      include: { profile: true },
      orderBy: { name: 'asc' },
    });
    return {
      items: rows.map((row) => ({
        id: row.id,
        name: row.name,
        type: row.type,
        status: row.status,
        kyc: row.profile?.kycStatus ?? 'pending',
        manager: row.profile?.accountManager ?? '—',
        notes: row.profile?.notes ?? '',
        tps: row.profile?.tpsLimit ?? 10,
        dailyCap: row.profile?.dailyCap ?? 10000,
        postpaid: row.profile?.postpaid ?? false,
      })),
    };
  }

  @Get('invoices')
  @RequirePermissions(Permissions.AdminFinance)
  async invoices() {
    const rows = await this.prisma.invoice.findMany({
      include: { tenant: { select: { name: true } } },
      orderBy: { issuedAt: 'desc' },
      take: 80,
    });
    return {
      items: rows.map((row) => ({
        number: row.number,
        tenant: row.tenant.name,
        kind: row.kind,
        amount: formatPesewas(row.amountPesewas),
        description: row.description,
      })),
    };
  }

  @Get('refunds')
  @RequirePermissions(Permissions.AdminFinance)
  async refunds() {
    const [refunds, payments] = await Promise.all([
      this.prisma.refund.findMany({ orderBy: { createdAt: 'desc' }, take: 40 }),
      this.prisma.payment.findMany({
        where: { status: 'succeeded' },
        include: { tenant: { select: { name: true } }, refunds: true },
        orderBy: { paidAt: 'desc' },
        take: 30,
      }),
    ]);
    return {
      refunds: refunds.map((row) => ({
        id: row.id,
        amount: formatPesewas(row.amountPesewas),
        reason: row.reason,
      })),
      payments: payments.map((row) => ({
        id: row.id,
        tenant: row.tenant.name,
        reference: row.reference,
        amount: formatPesewas(row.amountPesewas),
        refunded: formatPesewas(row.refunds.reduce((sum, item) => sum + item.amountPesewas, 0n)),
      })),
    };
  }

  @Post('refunds')
  @RequirePermissions(Permissions.WalletAdjust)
  async createRefund(@CurrentAuth() auth: AuthContext, @Body() dto: RefundDto) {
    try {
      return await refundPayment(this.prisma, {
        paymentId: dto.paymentId,
        amountPesewas: BigInt(dto.amountPesewas),
        reason: dto.reason,
        actorUserId: auth.user.id,
      });
    } catch (error) {
      throw new BadRequestException(error instanceof Error ? error.message : 'Refund failed.');
    }
  }

  @Get('reconciliation')
  @RequirePermissions(Permissions.AdminFinance)
  async reconciliation() {
    const payments = await this.prisma.payment.findMany({
      where: { status: 'succeeded' },
      include: { tenant: { select: { name: true } } },
    });
    const ledger = await this.prisma.ledgerTransaction.findMany({
      where: { kind: 'wallet_topup' },
      select: { referenceId: true, idempotencyKey: true },
    });
    const posted = new Set(ledger.map((row) => row.referenceId).filter(Boolean));
    return {
      items: payments.map((row) => ({
        reference: row.reference,
        tenant: row.tenant.name,
        provider: row.provider,
        amount: formatPesewas(row.amountPesewas),
        ledger: posted.has(row.id) ? 'matched' : 'missing',
      })),
    };
  }

  @Get('least-cost')
  @RequirePermissions(Permissions.AdminProvidersRead)
  async leastCost() {
    const rates = await this.prisma.providerRate.findMany({
      orderBy: { pesewasPerSegment: 'asc' },
    });
    const best = new Map<
      string,
      { provider: string; pesewas: bigint; encoding: string; network: string }
    >();
    for (const rate of rates) {
      const key = `${rate.network}:${rate.encoding}`;
      if (!best.has(key)) {
        best.set(key, {
          provider: rate.providerCode,
          pesewas: rate.pesewasPerSegment,
          encoding: rate.encoding,
          network: rate.network,
        });
      }
    }
    const threshold = await this.prisma.systemSetting.findUnique({
      where: { key: 'provider_low_balance_pesewas' },
    });
    const floor = typeof threshold?.value === 'number' ? BigInt(threshold.value) : 50_000n;
    const accounts = await this.prisma.providerAccount.findMany();
    return {
      routes: [...best.values()].map((row) => ({
        network: row.network,
        encoding: row.encoding,
        provider: row.provider,
        price: formatPesewas(row.pesewas),
      })),
      alerts: accounts
        .filter((account) => account.prepaidBalancePesewas < floor)
        .map(
          (account) =>
            `${account.displayName} is below ${formatPesewas(floor)} (${formatPesewas(account.prepaidBalancePesewas)}).`,
        ),
    };
  }

  @Get('rate-cards')
  @RequirePermissions(Permissions.AdminFinance)
  async rateCards() {
    const [plans, wholesale] = await Promise.all([
      this.prisma.pricePlan.findMany({
        include: { rates: true, owner: { select: { name: true } } },
      }),
      this.prisma.providerRate.findMany({ orderBy: [{ providerCode: 'asc' }, { network: 'asc' }] }),
    ]);
    return {
      plans: plans.map((plan) => ({
        name: plan.name,
        owner: plan.owner?.name ?? 'Platform',
        isDefault: plan.isDefault,
        rates: plan.rates.map(
          (rate) => `${rate.network} ${rate.encoding} ${formatPesewas(rate.pesewasPerSegment)}`,
        ),
      })),
      wholesale: wholesale.map((rate) => ({
        provider: rate.providerCode,
        network: rate.network,
        encoding: rate.encoding,
        price: formatPesewas(rate.pesewasPerSegment),
      })),
    };
  }

  @Get('dnd')
  @RequirePermissions(Permissions.AdminOps)
  async dnd() {
    const [blacklist, suppressed] = await Promise.all([
      this.prisma.platformBlacklist.findMany({ orderBy: { createdAt: 'desc' } }),
      this.prisma.suppression.findMany({
        include: { tenant: { select: { name: true } } },
        orderBy: { createdAt: 'desc' },
        take: 50,
      }),
    ]);
    return {
      blacklist,
      suppressed: suppressed.map((row) => ({
        phone: row.phoneE164,
        tenant: row.tenant.name,
        reason: row.reason,
        source: row.source,
      })),
    };
  }

  @Get('webhooks')
  @RequirePermissions(Permissions.AdminOps)
  async webhooks() {
    const rows = await this.prisma.webhookDelivery.findMany({
      include: { endpoint: { select: { url: true, tenantId: true } } },
      orderBy: { createdAt: 'desc' },
      take: 40,
    });
    return {
      items: rows.map((row) => ({
        url: row.endpoint.url,
        event: row.eventType,
        status: row.status,
        attempts: row.attempts,
        error: row.lastError,
      })),
    };
  }

  @Get('roles')
  @RequirePermissions(Permissions.AdminSettings)
  async roles() {
    const [roles, grants, permissions] = await Promise.all([
      this.prisma.platformRole.findMany({
        include: { grants: { include: { user: { select: { email: true } } } } },
      }),
      this.prisma.platformGrant.findMany({
        include: { user: { select: { email: true } }, role: true },
      }),
      Promise.resolve(Object.values(Permissions)),
    ]);
    return {
      permissions,
      roles: roles.map((role) => ({
        id: role.id,
        name: role.name,
        permissions: role.permissions,
        users: role.grants.map((grant) => grant.user.email),
      })),
      grants: grants.map((grant) => ({ email: grant.user.email, role: grant.role.name })),
    };
  }

  @Post('roles')
  @RequirePermissions(Permissions.AdminSettings)
  createRole(@Body() dto: RoleDto) {
    return this.prisma.platformRole.create({
      data: { name: dto.name, permissions: dto.permissions },
    });
  }

  @Post('staff')
  @RequirePermissions(Permissions.AdminSettings)
  async staff(@Body() dto: StaffDto) {
    const platform = await this.prisma.tenant.findFirstOrThrow({ where: { type: 'platform' } });
    const passwordHash = await argon2.hash(dto.password, { type: argon2.argon2id });
    const user = await this.prisma.user.upsert({
      where: { email: dto.email.toLowerCase() },
      update: {
        fullName: dto.fullName,
        passwordHash,
        status: 'active',
        emailVerifiedAt: new Date(),
      },
      create: {
        email: dto.email.toLowerCase(),
        fullName: dto.fullName,
        passwordHash,
        status: 'active',
        emailVerifiedAt: new Date(),
      },
    });
    await this.prisma.membership.upsert({
      where: { tenantId_userId: { tenantId: platform.id, userId: user.id } },
      update: { role: 'platform_admin', status: 'active' },
      create: { tenantId: platform.id, userId: user.id, role: 'platform_admin', status: 'active' },
    });
    await this.prisma.platformGrant.upsert({
      where: { userId: user.id },
      update: { roleId: dto.roleId },
      create: { userId: user.id, roleId: dto.roleId },
    });
    return { id: user.id };
  }

  @Get('retention')
  @RequirePermissions(Permissions.AdminSettings)
  async retention() {
    const row = await this.prisma.systemSetting.findUnique({ where: { key: 'retention_days' } });
    return { days: typeof row?.value === 'number' ? row.value : 365 };
  }

  @Put('retention')
  @RequirePermissions(Permissions.AdminSettings)
  saveRetention(@Body() dto: RetentionDto) {
    return this.prisma.systemSetting.upsert({
      where: { key: 'retention_days' },
      update: { value: dto.days },
      create: { key: 'retention_days', value: dto.days },
    });
  }

  @Get('flags')
  @RequirePermissions(Permissions.AdminSettings)
  flags() {
    return this.prisma.featureFlag.findMany({ orderBy: { key: 'asc' } });
  }
}

function pdf(text: string): string {
  const safe = text.replace(/[()\\]/g, ' ').slice(0, 1500);
  const stream = `BT /F1 9 Tf 40 800 Td (${safe.split('\n').join(') Tj T* (')}) Tj ET`;
  return `%PDF-1.4\n1 0 obj << /Type /Catalog /Pages 2 0 R >> endobj\n2 0 obj << /Type /Pages /Count 1 /Kids [3 0 R] >> endobj\n3 0 obj << /Type /Page /Parent 2 0 R /MediaBox [0 0 595 842] /Contents 4 0 R /Resources << /Font << /F1 5 0 R >> >> >> endobj\n4 0 obj << /Length ${stream.length} >> stream\n${stream}\nendstream endobj\n5 0 obj << /Type /Font /Subtype /Type1 /BaseFont /Helvetica >> endobj\ntrailer << /Root 1 0 R >>\n%%EOF`;
}

function xls(csv: string): string {
  const rows = csv
    .split('\n')
    .map(
      (line) =>
        `<Row>${line
          .split(',')
          .map((cell) => `<Cell><Data ss:Type="String">${cell}</Data></Cell>`)
          .join('')}</Row>`,
    )
    .join('');
  return `<?xml version="1.0"?><Workbook xmlns="urn:schemas-microsoft-com:office:spreadsheet" xmlns:ss="urn:schemas-microsoft-com:office:spreadsheet"><Worksheet ss:Name="Report"><Table>${rows}</Table></Worksheet></Workbook>`;
}
