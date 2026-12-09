import {
  BadRequestException,
  Body,
  Controller,
  Get,
  Header,
  Headers,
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
import { createHash, randomBytes } from 'crypto';
import { inflateRawSync } from 'zlib';
import {
  IsArray,
  IsBoolean,
  IsEmail,
  IsIn,
  IsInt,
  IsOptional,
  IsString,
  IsUUID,
  Max,
  MaxLength,
  Min,
  MinLength,
} from 'class-validator';
import type { Request } from 'express';
import { formatPesewas, Permissions } from '@texthub/shared';
import type { AuthContext } from '../../common/auth-context';
import { CurrentAuth } from '../../common/current-auth.decorator';
import { Public } from '../../common/public.decorator';
import { RequirePermissions } from '../../common/require-permissions.decorator';
import { assertTenantOperational } from '../../common/tenant-state';
import { requestMeta } from '../../common/request-meta';
import { PrismaService } from '../../prisma/prisma.service';
import { AuditService } from '../audit/audit.service';
import {
  creditPayment,
  paystackSignature,
  postAdjustment,
  signaturesMatch,
  startTopUp,
  transferCredit,
} from '../../domain/billing';
import { LedgerError } from '../../domain/ledger';
import {
  applyDeliveryReceipt,
  createAndDispatch,
  prepareSend,
  PriceError,
  receiveInbound,
  releaseMessage,
  SendError,
} from '../../domain/messaging';
import { sha256 } from '../../domain/messaging';
import { signWebhook } from '../../domain/webhooks';

class TopUpDto {
  @IsInt()
  @Min(100)
  @Max(10_000_000)
  amountPesewas!: number;

  @IsIn(['mock', 'paystack', 'hubtel'])
  provider!: 'mock' | 'paystack' | 'hubtel';

  @IsEmail()
  email!: string;

  @IsOptional()
  @IsString()
  @MaxLength(40)
  promoCode?: string;
}

class SendDto {
  @IsString()
  @MinLength(1)
  @MaxLength(11)
  senderId!: string;

  @IsString()
  @MinLength(1)
  @MaxLength(1000)
  body!: string;

  @IsArray()
  @IsString({ each: true })
  recipients!: string[];

  @IsOptional()
  @IsArray()
  @IsUUID('4', { each: true })
  groupIds?: string[];

  @IsOptional()
  @IsString()
  @MaxLength(120)
  campaignName?: string;

  @IsOptional()
  @IsString()
  scheduleAt?: string;

  @IsOptional()
  @IsIn(['none', 'daily', 'weekly'])
  recurrence?: 'none' | 'daily' | 'weekly';

  @IsOptional()
  @IsIn(['transactional', 'marketing'])
  classification?: 'transactional' | 'marketing';
}

class ImportDto {
  @IsOptional()
  @IsString()
  csv?: string;

  @IsOptional()
  @IsString()
  xlsxBase64?: string;
}

class ContactDto {
  @IsString()
  phone!: string;

  @IsOptional()
  @IsString()
  @MaxLength(120)
  name?: string;
}

class GroupDto {
  @IsString()
  @MinLength(1)
  @MaxLength(80)
  name!: string;
}

class TemplateDto {
  @IsString()
  @MinLength(1)
  @MaxLength(80)
  name!: string;

  @IsString()
  @MinLength(1)
  @MaxLength(1000)
  body!: string;
}

class SenderDto {
  @IsString()
  @MinLength(3)
  @MaxLength(11)
  value!: string;

  @IsString()
  @MinLength(3)
  @MaxLength(500)
  purpose!: string;

  @IsOptional()
  @IsString()
  documentName?: string;

  @IsOptional()
  @IsString()
  documentBase64?: string;
}

class KeyDto {
  @IsString()
  @MinLength(2)
  @MaxLength(80)
  name!: string;

  @IsArray()
  @IsIn(['send', 'balance', 'status', 'otp'], { each: true })
  scopes!: string[];

  @IsOptional()
  @IsArray()
  @IsString({ each: true })
  ipAllowList?: string[];
}

class HookDto {
  @IsString()
  url!: string;

  @IsArray()
  @IsIn(['dlr', 'inbound', '*'], { each: true })
  events!: string[];
}

class OtpSendDto {
  @IsString()
  phone!: string;

  @IsOptional()
  @IsString()
  purpose?: string;
}

class OtpCheckDto {
  @IsString()
  phone!: string;

  @IsString()
  @MinLength(6)
  @MaxLength(6)
  code!: string;
}

class TransferDto {
  @IsUUID()
  childTenantId!: string;

  @IsInt()
  @Min(100)
  amountPesewas!: number;

  @IsString()
  @MinLength(3)
  @MaxLength(240)
  reason!: string;
}

class BrandingDto {
  @IsOptional()
  @IsString()
  @MaxLength(80)
  displayName?: string;

  @IsOptional()
  @IsString()
  logoUrl?: string;

  @IsOptional()
  @IsString()
  primaryColor?: string;

  @IsOptional()
  @IsString()
  customDomain?: string;
}

class AdjustDto {
  @IsUUID()
  tenantId!: string;

  @IsIn(['credit', 'debit'])
  direction!: 'credit' | 'debit';

  @IsInt()
  @Min(1)
  amountPesewas!: number;

  @IsString()
  @MinLength(3)
  @MaxLength(240)
  reason!: string;
}

class AlertDto {
  @IsInt()
  @Min(0)
  lowBalancePesewas!: number;
}

class PreferenceDto {
  @IsBoolean()
  lowBalance!: boolean;

  @IsBoolean()
  delivery!: boolean;

  @IsBoolean()
  security!: boolean;
}

function fail(error: unknown): never {
  if (error instanceof LedgerError || error instanceof PriceError || error instanceof SendError) {
    throw new BadRequestException(error.message);
  }
  if (error instanceof Error && /not yours|Paystack|Hubtel/.test(error.message)) {
    throw new BadRequestException(error.message);
  }
  throw error;
}

@ApiTags('messaging')
@ApiBearerAuth()
@Controller()
export class PlatformController {
  constructor(
    private readonly prisma: PrismaService,
    private readonly audit: AuditService,
  ) {}

  @Get('wallet')
  @RequirePermissions(Permissions.WalletRead)
  async wallet(@CurrentAuth() auth: AuthContext) {
    const wallet = await this.prisma.wallet.findUniqueOrThrow({
      where: { tenantId: auth.tenant.id },
    });
    return {
      id: wallet.id,
      tenantId: wallet.tenantId,
      currency: wallet.currency,
      status: wallet.status,
      availablePesewas: wallet.availableBalancePesewas.toString(),
      reservedPesewas: wallet.reservedBalancePesewas.toString(),
      availableFormatted: formatPesewas(wallet.availableBalancePesewas),
      reservedFormatted: formatPesewas(wallet.reservedBalancePesewas),
      lowBalancePesewas: wallet.lowBalancePesewas.toString(),
      lowBalanceFormatted: formatPesewas(wallet.lowBalancePesewas),
      ledgerNote: 'Available and reserved balances are caches of the append-only ledger.',
    };
  }

  @Get('balance')
  @RequirePermissions(Permissions.WalletRead)
  balance(@CurrentAuth() auth: AuthContext) {
    return this.wallet(auth);
  }

  @Get('wallet/transactions')
  @RequirePermissions(Permissions.WalletRead)
  async transactions(@CurrentAuth() auth: AuthContext) {
    const accounts = await this.prisma.ledgerAccount.findMany({
      where: { tenantId: auth.tenant.id },
    });
    const entries = await this.prisma.ledgerEntry.findMany({
      where: { accountId: { in: accounts.map((account) => account.id) } },
      include: { transaction: true, account: true },
      orderBy: { createdAt: 'desc' },
      take: 100,
    });
    return {
      items: entries.map((entry) => ({
        id: entry.id,
        at: entry.createdAt.toISOString(),
        kind: entry.transaction.kind,
        description: entry.transaction.description,
        direction: entry.direction,
        amountFormatted: formatPesewas(entry.amountPesewas),
        account: entry.account.name,
      })),
    };
  }

  @Get('wallet/invoices')
  @RequirePermissions(Permissions.WalletRead)
  async invoices(@CurrentAuth() auth: AuthContext) {
    const rows = await this.prisma.invoice.findMany({
      where: { tenantId: auth.tenant.id },
      orderBy: { issuedAt: 'desc' },
      take: 50,
    });
    return {
      items: rows.map((row) => ({
        id: row.id,
        number: row.number,
        kind: row.kind,
        description: row.description,
        amountFormatted: formatPesewas(row.amountPesewas),
        issuedAt: row.issuedAt.toISOString(),
      })),
    };
  }

  @Patch('wallet/alert')
  @RequirePermissions(Permissions.WalletTopUp)
  async alert(@CurrentAuth() auth: AuthContext, @Body() dto: AlertDto) {
    await this.prisma.wallet.update({
      where: { tenantId: auth.tenant.id },
      data: { lowBalancePesewas: BigInt(dto.lowBalancePesewas), alertArmed: true },
    });
    return { ok: true };
  }

  @Post('wallet/topups')
  @RequirePermissions(Permissions.WalletTopUp)
  async topup(
    @CurrentAuth() auth: AuthContext,
    @Body() dto: TopUpDto,
    @Headers('idempotency-key') key: string | undefined,
  ) {
    assertTenantOperational(auth.tenant.status);
    if (!key?.trim()) throw new BadRequestException('Send an Idempotency-Key header.');
    try {
      return await startTopUp(this.prisma, {
        tenantId: auth.tenant.id,
        amountPesewas: BigInt(dto.amountPesewas),
        provider: dto.provider,
        email: dto.email,
        idempotencyKey: key.trim(),
        promoCode: dto.promoCode,
      });
    } catch (error) {
      fail(error);
    }
  }

  @Post('wallet/topups/mock-complete')
  @RequirePermissions(Permissions.WalletTopUp)
  @HttpCode(200)
  async mockComplete(@CurrentAuth() auth: AuthContext, @Body() body: { reference: string }) {
    const payment = await this.prisma.payment.findFirst({
      where: { reference: body.reference, tenantId: auth.tenant.id },
    });
    if (!payment) throw new BadRequestException('Payment not found.');
    if (payment.provider !== 'mock') {
      throw new BadRequestException('This payment is waiting for the provider webhook.');
    }
    await creditPayment(this.prisma, payment.reference, { source: 'sandbox' });
    return { ok: true };
  }

  @Public()
  @Post('payments/paystack/webhook')
  @HttpCode(200)
  async paystack(@Req() req: Request & { rawBody?: Buffer }) {
    const secret = process.env.PAYSTACK_SECRET_KEY;
    const raw = req.rawBody?.toString('utf8') ?? JSON.stringify(req.body);
    const given = String(req.header('x-paystack-signature') ?? '');
    if (!secret || !signaturesMatch(paystackSignature(raw, secret), given)) {
      throw new BadRequestException('Invalid Paystack signature.');
    }
    const event = req.body as {
      event?: string;
      data?: { reference?: string; status?: string; amount?: number };
    };
    if (
      event.event === 'charge.success' &&
      event.data?.status === 'success' &&
      event.data.reference
    ) {
      const payment = await this.prisma.payment.findUnique({
        where: { reference: event.data.reference },
      });
      if (payment && Number(payment.amountPesewas) === event.data.amount) {
        await creditPayment(this.prisma, payment.reference, { source: 'paystack' });
      }
    }
    return { ok: true };
  }

  @Public()
  @Post('payments/hubtel/webhook')
  @HttpCode(200)
  async hubtelPay(@Req() req: Request, @Query('token') token?: string) {
    const expected = process.env.HUBTEL_CALLBACK_TOKEN;
    if (!expected || token !== expected) throw new BadRequestException('Invalid Hubtel callback.');
    const body = req.body as {
      ResponseCode?: string;
      Status?: string;
      Data?: { ClientReference?: string; Status?: string; Amount?: number };
    };
    const reference = body.Data?.ClientReference;
    const paid =
      body.ResponseCode === '0000' &&
      (body.Status === 'Success' || body.Data?.Status === 'Success');
    if (paid && reference) {
      const confirmed = await this.confirmHubtel(reference);
      if (confirmed) await creditPayment(this.prisma, reference, { source: 'hubtel' });
    }
    return { ok: true };
  }

  @Post('messages/preview')
  @RequirePermissions(Permissions.MessagesSend)
  async preview(@CurrentAuth() auth: AuthContext, @Body() dto: SendDto) {
    try {
      const prepared = await prepareSend(this.prisma, auth.tenant.id, dto);
      const wallet = await this.prisma.wallet.findUnique({ where: { tenantId: auth.tenant.id } });
      return {
        recipients: prepared.accepted.length,
        invalid: prepared.invalid.length,
        duplicates: prepared.duplicates.length,
        suppressed: prepared.suppressed.length,
        encoding: prepared.encoding,
        segments: prepared.segments,
        retailFormatted: formatPesewas(prepared.retailPesewas),
        retailPesewas: prepared.retailPesewas.toString(),
        availableFormatted: wallet ? formatPesewas(wallet.availableBalancePesewas) : 'GHS 0.00',
        enough: wallet ? wallet.availableBalancePesewas >= prepared.retailPesewas : false,
      };
    } catch (error) {
      fail(error);
    }
  }

  @Post('messages')
  @RequirePermissions(Permissions.MessagesSend)
  async send(
    @CurrentAuth() auth: AuthContext,
    @Body() dto: SendDto,
    @Headers('idempotency-key') key: string | undefined,
    @Req() req: Request,
  ) {
    assertTenantOperational(auth.tenant.status);
    if (!key?.trim()) throw new BadRequestException('Send an Idempotency-Key header.');
    const requestHash = createHash('sha256').update(JSON.stringify(dto)).digest('hex');
    const prior = await this.prisma.idempotencyKey.findUnique({
      where: {
        tenantId_scope_key: { tenantId: auth.tenant.id, scope: 'messages.send', key: key.trim() },
      },
    });
    if (prior?.responseBody) return prior.responseBody;
    if (prior && prior.requestHash !== requestHash) {
      throw new BadRequestException('This idempotency key was already used.');
    }
    try {
      const result = await createAndDispatch(this.prisma, {
        tenantId: auth.tenant.id,
        actorUserId: auth.user.id,
        senderId: dto.senderId.trim(),
        body: dto.body,
        recipients: dto.recipients,
        groupIds: dto.groupIds,
        campaignName: dto.campaignName,
        scheduleAt: dto.scheduleAt ? new Date(dto.scheduleAt) : null,
        recurrence: dto.recurrence,
        classification: dto.classification,
      });
      const body = {
        campaignId: result.campaignId,
        messageIds: result.messageIds,
        scheduled: result.scheduled,
        accepted: result.prepared.accepted.length,
        invalid: result.prepared.invalid,
        duplicates: result.prepared.duplicates,
        suppressed: result.prepared.suppressed,
        retailFormatted: formatPesewas(result.prepared.retailPesewas),
      };
      await this.prisma.idempotencyKey
        .create({
          data: {
            tenantId: auth.tenant.id,
            scope: 'messages.send',
            key: key.trim(),
            requestHash,
            responseStatus: 201,
            responseBody: body,
            expiresAt: new Date(Date.now() + 86_400_000),
          },
        })
        .catch(() => undefined);
      await this.audit.write({
        actorUserId: auth.user.id,
        actorTenantId: auth.tenant.id,
        targetTenantId: auth.tenant.id,
        action: 'sms.submitted',
        entityType: 'campaign',
        entityId: result.campaignId,
        metadata: { accepted: body.accepted, scheduled: body.scheduled },
        ...requestMeta(req),
      });
      return body;
    } catch (error) {
      fail(error);
    }
  }

  @Get('messages')
  @RequirePermissions(Permissions.CampaignsRead)
  async listMessages(
    @CurrentAuth() auth: AuthContext,
    @Query('status') status?: string,
    @Query('q') q?: string,
  ) {
    const rows = await this.prisma.message.findMany({
      where: {
        tenantId: auth.tenant.id,
        ...(status ? { status: status as 'queued' } : {}),
        ...(q
          ? { OR: [{ toE164: { contains: q } }, { body: { contains: q, mode: 'insensitive' } }] }
          : {}),
      },
      orderBy: { createdAt: 'desc' },
      take: 100,
      include: { attempts: { orderBy: { createdAt: 'desc' }, take: 1 } },
    });
    return {
      items: rows.map((row) => ({
        id: row.id,
        to: row.toE164,
        body: row.body,
        senderId: row.senderId,
        status: row.status,
        network: row.network,
        segments: row.segments,
        encoding: row.encoding,
        retailFormatted: formatPesewas(row.retailPesewas),
        ambiguous: row.ambiguous,
        provider: row.attempts[0]?.mode === 'mock' ? 'hubtel sandbox' : row.providerCode,
        createdAt: row.createdAt.toISOString(),
      })),
    };
  }

  @Get('messages/export')
  @RequirePermissions(Permissions.ReportsRead)
  @Header('content-type', 'text/csv; charset=utf-8')
  async exportMessages(@CurrentAuth() auth: AuthContext) {
    const rows = await this.prisma.message.findMany({
      where: { tenantId: auth.tenant.id },
      orderBy: { createdAt: 'desc' },
      take: 1000,
    });
    const lines = ['created_at,to,status,network,segments,pesewas,sender'];
    for (const row of rows) {
      lines.push(
        [
          row.createdAt.toISOString(),
          row.toE164,
          row.status,
          row.network,
          row.segments,
          row.retailPesewas.toString(),
          row.senderId,
        ].join(','),
      );
    }
    return lines.join('\n');
  }

  @Get('messages/:id')
  @RequirePermissions(Permissions.CampaignsRead)
  async oneMessage(@CurrentAuth() auth: AuthContext, @Param('id', ParseUUIDPipe) id: string) {
    const row = await this.prisma.message.findFirst({
      where: { id, tenantId: auth.tenant.id },
      include: { attempts: true },
    });
    if (!row) throw new BadRequestException('Message not found.');
    return row;
  }

  @Get('campaigns')
  @RequirePermissions(Permissions.CampaignsRead)
  async campaigns(@CurrentAuth() auth: AuthContext) {
    const rows = await this.prisma.campaign.findMany({
      where: { tenantId: auth.tenant.id },
      orderBy: { createdAt: 'desc' },
      take: 50,
    });
    return {
      items: rows.map((row) => ({
        id: row.id,
        name: row.name,
        status: row.status,
        senderId: row.senderId,
        recipients: row.recipientCount,
        scheduleAt: row.scheduleAt?.toISOString() ?? null,
        recurrence: row.recurrence,
        createdAt: row.createdAt.toISOString(),
      })),
    };
  }

  @Post('campaigns/:id/cancel')
  @RequirePermissions(Permissions.CampaignsManage)
  @HttpCode(200)
  async cancel(@CurrentAuth() auth: AuthContext, @Param('id', ParseUUIDPipe) id: string) {
    const updated = await this.prisma.campaign.updateMany({
      where: { id, tenantId: auth.tenant.id, status: 'scheduled' },
      data: { status: 'cancelled' },
    });
    if (updated.count !== 1)
      throw new BadRequestException('Only a scheduled campaign can be cancelled.');
    return { ok: true };
  }

  @Get('contacts')
  @RequirePermissions(Permissions.ContactsRead)
  async contacts(@CurrentAuth() auth: AuthContext) {
    const [contacts, groups] = await Promise.all([
      this.prisma.contact.findMany({
        where: { tenantId: auth.tenant.id },
        orderBy: { name: 'asc' },
        take: 200,
      }),
      this.prisma.contactGroup.findMany({
        where: { tenantId: auth.tenant.id },
        include: { _count: { select: { members: true } } },
      }),
    ]);
    return {
      contacts: contacts.map((contact) => ({
        id: contact.id,
        name: contact.name,
        phoneE164: contact.phoneE164,
      })),
      groups: groups.map((group) => ({
        id: group.id,
        name: group.name,
        count: group._count.members,
      })),
    };
  }

  @Post('contacts')
  @RequirePermissions(Permissions.ContactsManage)
  async addContact(@CurrentAuth() auth: AuthContext, @Body() dto: ContactDto) {
    const { normalizeGhanaPhone } = await import('@texthub/shared');
    const phone = normalizeGhanaPhone(dto.phone);
    if (!phone) throw new BadRequestException('Enter a valid Ghana phone number.');
    const contact = await this.prisma.contact.upsert({
      where: { tenantId_phoneE164: { tenantId: auth.tenant.id, phoneE164: phone } },
      update: { name: dto.name?.trim() ?? '' },
      create: { tenantId: auth.tenant.id, phoneE164: phone, name: dto.name?.trim() ?? '' },
    });
    return { id: contact.id, phoneE164: contact.phoneE164 };
  }

  @Post('contacts/import')
  @RequirePermissions(Permissions.ContactsManage)
  async importContacts(@CurrentAuth() auth: AuthContext, @Body() dto: ImportDto) {
    const rows = await readTable(dto.csv, dto.xlsxBase64);
    if (rows.length < 2)
      throw new BadRequestException('The file needs a header and at least one row.');
    const header = rows[0].map((cell) => cell.trim().toLowerCase());
    const phoneIndex = header.indexOf('phone');
    const nameIndex = header.indexOf('name');
    if (phoneIndex < 0) throw new BadRequestException('The file needs a phone column.');
    let saved = 0;
    const invalid: string[] = [];
    const { normalizeGhanaPhone } = await import('@texthub/shared');
    for (const row of rows.slice(1)) {
      const phone = normalizeGhanaPhone(row[phoneIndex] ?? '');
      if (!phone) {
        if ((row[phoneIndex] ?? '').trim()) invalid.push(row[phoneIndex]);
        continue;
      }
      const fields: Record<string, string> = {};
      header.forEach((column, index) => {
        if (column !== 'phone' && column !== 'name' && column) fields[column] = row[index] ?? '';
      });
      await this.prisma.contact.upsert({
        where: { tenantId_phoneE164: { tenantId: auth.tenant.id, phoneE164: phone } },
        update: { name: nameIndex >= 0 ? (row[nameIndex] ?? '') : '', fields },
        create: {
          tenantId: auth.tenant.id,
          phoneE164: phone,
          name: nameIndex >= 0 ? (row[nameIndex] ?? '') : '',
          fields,
        },
      });
      saved += 1;
    }
    return { saved, invalid };
  }

  @Post('groups')
  @RequirePermissions(Permissions.ContactsManage)
  async group(@CurrentAuth() auth: AuthContext, @Body() dto: GroupDto) {
    const group = await this.prisma.contactGroup.create({
      data: { tenantId: auth.tenant.id, name: dto.name.trim() },
    });
    return { id: group.id };
  }

  @Post('groups/:id/members')
  @RequirePermissions(Permissions.ContactsManage)
  async groupMembers(
    @CurrentAuth() auth: AuthContext,
    @Param('id', ParseUUIDPipe) id: string,
    @Body() body: { contactIds: string[] },
  ) {
    const group = await this.prisma.contactGroup.findFirst({
      where: { id, tenantId: auth.tenant.id },
    });
    if (!group) throw new BadRequestException('Group not found.');
    for (const contactId of body.contactIds) {
      const contact = await this.prisma.contact.findFirst({
        where: { id: contactId, tenantId: auth.tenant.id },
      });
      if (!contact) continue;
      await this.prisma.contactGroupMember.upsert({
        where: { groupId_contactId: { groupId: id, contactId } },
        update: {},
        create: { groupId: id, contactId },
      });
    }
    return { ok: true };
  }

  @Get('templates')
  @RequirePermissions(Permissions.CampaignsRead)
  async templates(@CurrentAuth() auth: AuthContext) {
    const rows = await this.prisma.messageTemplate.findMany({
      where: { tenantId: auth.tenant.id },
    });
    return { items: rows.map((row) => ({ id: row.id, name: row.name, body: row.body })) };
  }

  @Post('templates')
  @RequirePermissions(Permissions.CampaignsManage)
  async saveTemplate(@CurrentAuth() auth: AuthContext, @Body() dto: TemplateDto) {
    const row = await this.prisma.messageTemplate.upsert({
      where: { tenantId_name: { tenantId: auth.tenant.id, name: dto.name.trim() } },
      update: { body: dto.body },
      create: { tenantId: auth.tenant.id, name: dto.name.trim(), body: dto.body },
    });
    return { id: row.id };
  }

  @Get('sender-ids')
  @RequirePermissions(Permissions.SenderIdsRead)
  async senderIds(@CurrentAuth() auth: AuthContext) {
    const rows = await this.prisma.senderId.findMany({
      where: { tenantId: auth.tenant.id },
      orderBy: { createdAt: 'desc' },
    });
    return {
      items: rows.map((row) => ({
        id: row.id,
        value: row.value,
        status: row.status,
        purpose: row.purpose,
        documentName: row.documentName,
        reviewNote: row.reviewNote,
        createdAt: row.createdAt.toISOString(),
      })),
    };
  }

  @Post('sender-ids')
  @RequirePermissions(Permissions.SenderIdsManage)
  async requestSender(
    @CurrentAuth() auth: AuthContext,
    @Body() dto: SenderDto,
    @Req() req: Request,
  ) {
    assertTenantOperational(auth.tenant.status);
    const value = dto.value.trim().toUpperCase();
    if (!/^[A-Z0-9]{3,11}$/.test(value)) {
      throw new BadRequestException('Sender IDs are 3 to 11 letters or digits.');
    }
    let bytes: Buffer | null = null;
    if (dto.documentBase64) {
      bytes = Buffer.from(dto.documentBase64, 'base64');
      if (bytes.length > 1_500_000)
        throw new BadRequestException('The document must be under 1.5 MB.');
    }
    const row = await this.prisma.senderId.upsert({
      where: { tenantId_value: { tenantId: auth.tenant.id, value } },
      update: {
        purpose: dto.purpose,
        status: 'pending',
        documentName: dto.documentName ?? null,
        documentSha: bytes ? sha256(bytes.toString('base64')) : null,
        documentBytes: bytes ? new Uint8Array(bytes) : null,
      },
      create: {
        tenantId: auth.tenant.id,
        value,
        purpose: dto.purpose,
        documentName: dto.documentName ?? null,
        documentSha: bytes ? sha256(bytes.toString('base64')) : null,
        documentBytes: bytes ? new Uint8Array(bytes) : null,
      },
    });
    await this.audit.write({
      actorUserId: auth.user.id,
      actorTenantId: auth.tenant.id,
      targetTenantId: auth.tenant.id,
      action: 'sender_id.requested',
      entityType: 'sender_id',
      entityId: row.id,
      metadata: { value },
      ...requestMeta(req),
    });
    return { id: row.id, status: row.status };
  }

  @Get('inbox')
  @RequirePermissions(Permissions.InboxRead)
  async inbox(@CurrentAuth() auth: AuthContext) {
    const rows = await this.prisma.inboundMessage.findMany({
      where: { tenantId: auth.tenant.id },
      orderBy: { receivedAt: 'desc' },
      take: 100,
    });
    return {
      items: rows.map((row) => ({
        id: row.id,
        from: row.fromE164,
        to: row.toSender,
        body: row.body,
        optedOut: row.optedOut,
        receivedAt: row.receivedAt.toISOString(),
      })),
    };
  }

  @Post('inbox/simulate')
  @RequirePermissions(Permissions.MessagesSend)
  async simulateInbound(
    @CurrentAuth() auth: AuthContext,
    @Body() body: { from: string; to: string; body: string },
  ) {
    const sender = await this.prisma.senderId.findFirst({
      where: { tenantId: auth.tenant.id, value: body.to, status: 'approved' },
    });
    if (!sender)
      throw new BadRequestException('That sender ID is not approved on this organisation.');
    const saved = await receiveInbound(this.prisma, {
      from: body.from,
      toSender: body.to,
      body: body.body,
      provider: 'hubtel',
    });
    return saved ?? { id: null, optedOut: false };
  }

  @Public()
  @Post('providers/hubtel/dlr')
  @HttpCode(200)
  async hubtelDlr(@Req() req: Request, @Query('token') token?: string) {
    if (!process.env.HUBTEL_DLR_TOKEN || token !== process.env.HUBTEL_DLR_TOKEN) {
      throw new BadRequestException('Invalid delivery callback.');
    }
    const payload = req.body as { messageId?: string; status?: string };
    if (payload.messageId && payload.status) {
      await applyDeliveryReceipt(this.prisma, payload.messageId, payload.status);
    }
    return { ok: true };
  }

  @Public()
  @Post('providers/hubtel/inbound')
  @HttpCode(200)
  async hubtelInbound(@Req() req: Request, @Query('token') token?: string) {
    if (!process.env.HUBTEL_DLR_TOKEN || token !== process.env.HUBTEL_DLR_TOKEN) {
      throw new BadRequestException('Invalid inbound callback.');
    }
    const payload = req.body as Record<string, unknown>;
    const from = String(payload.From ?? payload.from ?? '');
    const to = String(payload.To ?? payload.to ?? '');
    const content = String(payload.Content ?? payload.content ?? payload.body ?? '');
    if (!from || !to || !content) return { ok: true, stored: false };
    await receiveInbound(this.prisma, { from, toSender: to, body: content, provider: 'hubtel' });
    return { ok: true, stored: true };
  }

  @Get('reports/summary')
  @RequirePermissions(Permissions.ReportsRead)
  async summary(@CurrentAuth() auth: AuthContext) {
    return summarise(this.prisma, { tenantId: auth.tenant.id });
  }

  @Get('notifications')
  @RequirePermissions(Permissions.TenantRead)
  async notifications(@CurrentAuth() auth: AuthContext) {
    const rows = await this.prisma.notification.findMany({
      where: { tenantId: auth.tenant.id },
      orderBy: { createdAt: 'desc' },
      take: 20,
    });
    return { items: rows };
  }

  @Get('notification-preferences')
  @RequirePermissions(Permissions.SettingsRead)
  async prefs(@CurrentAuth() auth: AuthContext) {
    const row = await this.prisma.notificationPreference.findUnique({
      where: { userId_tenantId: { userId: auth.user.id, tenantId: auth.tenant.id } },
    });
    return {
      lowBalance: row?.lowBalance ?? true,
      delivery: row?.delivery ?? true,
      security: row?.security ?? true,
    };
  }

  @Put('notification-preferences')
  @RequirePermissions(Permissions.SettingsUpdate)
  async savePrefs(@CurrentAuth() auth: AuthContext, @Body() dto: PreferenceDto) {
    await this.prisma.notificationPreference.upsert({
      where: { userId_tenantId: { userId: auth.user.id, tenantId: auth.tenant.id } },
      update: dto,
      create: { userId: auth.user.id, tenantId: auth.tenant.id, ...dto },
    });
    return { ok: true };
  }

  @Get('api-keys')
  @RequirePermissions(Permissions.DeveloperRead)
  async keys(@CurrentAuth() auth: AuthContext) {
    const rows = await this.prisma.apiKey.findMany({
      where: { tenantId: auth.tenant.id },
      orderBy: { createdAt: 'desc' },
    });
    return {
      items: rows.map((row) => ({
        id: row.id,
        name: row.name,
        prefix: row.prefix,
        scopes: row.scopes,
        ipAllowList: row.ipAllowList,
        revokedAt: row.revokedAt?.toISOString() ?? null,
        lastUsedAt: row.lastUsedAt?.toISOString() ?? null,
      })),
    };
  }

  @Post('api-keys')
  @RequirePermissions(Permissions.DeveloperManage)
  async createKey(@CurrentAuth() auth: AuthContext, @Body() dto: KeyDto) {
    const secret = `thub_${randomBytes(24).toString('base64url')}`;
    const row = await this.prisma.apiKey.create({
      data: {
        tenantId: auth.tenant.id,
        createdById: auth.user.id,
        name: dto.name,
        prefix: secret.slice(0, 12),
        keyHash: createHash('sha256').update(secret).digest('hex'),
        scopes: dto.scopes,
        ipAllowList: dto.ipAllowList ?? [],
      },
    });
    return { id: row.id, secret, prefix: row.prefix };
  }

  @Post('api-keys/:id/revoke')
  @RequirePermissions(Permissions.DeveloperManage)
  @HttpCode(200)
  async revoke(@CurrentAuth() auth: AuthContext, @Param('id', ParseUUIDPipe) id: string) {
    await this.prisma.apiKey.updateMany({
      where: { id, tenantId: auth.tenant.id, revokedAt: null },
      data: { revokedAt: new Date() },
    });
    return { ok: true };
  }

  @Post('api-keys/:id/rotate')
  @RequirePermissions(Permissions.DeveloperManage)
  async rotate(@CurrentAuth() auth: AuthContext, @Param('id', ParseUUIDPipe) id: string) {
    const current = await this.prisma.apiKey.findFirst({ where: { id, tenantId: auth.tenant.id } });
    if (!current) throw new BadRequestException('API key not found.');
    await this.prisma.apiKey.update({ where: { id }, data: { revokedAt: new Date() } });
    const secret = `thub_${randomBytes(24).toString('base64url')}`;
    const row = await this.prisma.apiKey.create({
      data: {
        tenantId: auth.tenant.id,
        createdById: auth.user.id,
        name: current.name,
        prefix: secret.slice(0, 12),
        keyHash: createHash('sha256').update(secret).digest('hex'),
        scopes: current.scopes,
        ipAllowList: current.ipAllowList,
      },
    });
    return { id: row.id, secret };
  }

  @Get('webhooks')
  @RequirePermissions(Permissions.DeveloperRead)
  async hooks(@CurrentAuth() auth: AuthContext) {
    const rows = await this.prisma.webhookEndpoint.findMany({
      where: { tenantId: auth.tenant.id },
      include: { deliveries: { orderBy: { createdAt: 'desc' }, take: 5 } },
    });
    return {
      items: rows.map((row) => ({
        id: row.id,
        url: row.url,
        events: row.events,
        active: row.active,
        deliveries: row.deliveries.map((delivery) => ({
          id: delivery.id,
          eventType: delivery.eventType,
          status: delivery.status,
          attempts: delivery.attempts,
          lastError: delivery.lastError,
        })),
      })),
    };
  }

  @Post('webhooks')
  @RequirePermissions(Permissions.DeveloperManage)
  async createHook(@CurrentAuth() auth: AuthContext, @Body() dto: HookDto) {
    const secret = randomBytes(24).toString('base64url');
    const row = await this.prisma.webhookEndpoint.create({
      data: { tenantId: auth.tenant.id, url: dto.url, events: dto.events, secret },
    });
    return { id: row.id, secret, exampleSignature: signWebhook(secret, '1', '{}') };
  }

  @Post('otp/send')
  @RequirePermissions(Permissions.MessagesSend)
  async otpSend(@CurrentAuth() auth: AuthContext, @Body() dto: OtpSendDto) {
    const recent = await this.prisma.otpChallenge.count({
      where: { tenantId: auth.tenant.id, createdAt: { gte: new Date(Date.now() - 10 * 60_000) } },
    });
    if (recent >= 5) throw new BadRequestException('Too many OTP requests. Wait a few minutes.');
    const code = String(randomInt(100000, 999999));
    const { normalizeGhanaPhone } = await import('@texthub/shared');
    const phone = normalizeGhanaPhone(dto.phone);
    if (!phone) throw new BadRequestException('Enter a valid Ghana phone number.');
    await this.prisma.otpChallenge.create({
      data: {
        tenantId: auth.tenant.id,
        phoneE164: phone,
        codeHash: createHash('sha256').update(code).digest('hex'),
        purpose: dto.purpose ?? 'login',
        expiresAt: new Date(Date.now() + 5 * 60_000),
      },
    });
    const sender = await this.prisma.senderId.findFirst({
      where: { tenantId: auth.tenant.id, status: 'approved' },
    });
    if (!sender) throw new BadRequestException('Approve a sender ID before sending OTP.');
    try {
      await createAndDispatch(this.prisma, {
        tenantId: auth.tenant.id,
        actorUserId: auth.user.id,
        senderId: sender.value,
        body: `Your TextHub code is ${code}. It expires in 5 minutes.`,
        recipients: [phone],
        campaignName: 'OTP',
        classification: 'transactional',
      });
    } catch (error) {
      fail(error);
    }
    return { sent: true, expiresInSeconds: 300 };
  }

  @Post('otp/verify')
  @RequirePermissions(Permissions.MessagesSend)
  @HttpCode(200)
  async otpVerify(@CurrentAuth() auth: AuthContext, @Body() dto: OtpCheckDto) {
    const { normalizeGhanaPhone } = await import('@texthub/shared');
    const phone = normalizeGhanaPhone(dto.phone);
    if (!phone) throw new BadRequestException('Enter a valid Ghana phone number.');
    const challenge = await this.prisma.otpChallenge.findFirst({
      where: { tenantId: auth.tenant.id, phoneE164: phone, consumedAt: null },
      orderBy: { createdAt: 'desc' },
    });
    if (!challenge || challenge.expiresAt.getTime() < Date.now() || challenge.attempts >= 5) {
      throw new BadRequestException('The code is expired or no longer valid.');
    }
    const hash = createHash('sha256').update(dto.code).digest('hex');
    if (hash !== challenge.codeHash) {
      await this.prisma.otpChallenge.update({
        where: { id: challenge.id },
        data: { attempts: { increment: 1 } },
      });
      throw new BadRequestException('The code is not correct.');
    }
    await this.prisma.otpChallenge.update({
      where: { id: challenge.id },
      data: { consumedAt: new Date() },
    });
    return { verified: true };
  }

  @Get('developer/samples')
  @RequirePermissions(Permissions.DeveloperRead)
  samples() {
    const base = process.env.API_PUBLIC_URL ?? 'http://127.0.0.1:4000';
    return {
      send: `curl -X POST ${base}/api/v1/messages -H 'Authorization: Bearer thub_...' -H 'Idempotency-Key: 1' -H 'Content-Type: application/json' -d '{"senderId":"ACCRAPRO","body":"Hello","recipients":["0241234567"]}'`,
      balance: `curl ${base}/api/v1/balance -H 'Authorization: Bearer thub_...'`,
      status: `curl ${base}/api/v1/messages/MESSAGE_ID -H 'Authorization: Bearer thub_...'`,
    };
  }

  @Get('pricing/plans')
  @RequirePermissions(Permissions.ReportsRead)
  async plans(@CurrentAuth() auth: AuthContext) {
    const rows = await this.prisma.pricePlan.findMany({
      where: { OR: [{ ownerTenantId: null }, { ownerTenantId: auth.tenant.id }] },
      include: { rates: true },
    });
    return {
      items: rows.map((plan) => ({
        id: plan.id,
        name: plan.name,
        isDefault: plan.isDefault,
        ownerTenantId: plan.ownerTenantId,
        rates: plan.rates.map((rate) => ({
          network: rate.network,
          encoding: rate.encoding,
          pesewasPerSegment: rate.pesewasPerSegment.toString(),
          formatted: formatPesewas(rate.pesewasPerSegment),
        })),
      })),
    };
  }

  @Post('reseller/transfers')
  @RequirePermissions(Permissions.ChildrenFund)
  async transfer(
    @CurrentAuth() auth: AuthContext,
    @Body() dto: TransferDto,
    @Headers('idempotency-key') key: string | undefined,
    @Req() req: Request,
  ) {
    if (!key?.trim()) throw new BadRequestException('Send an Idempotency-Key header.');
    try {
      const result = await transferCredit(this.prisma, {
        resellerTenantId: auth.tenant.id,
        childTenantId: dto.childTenantId,
        amountPesewas: BigInt(dto.amountPesewas),
        reason: dto.reason,
        actorUserId: auth.user.id,
        idempotencyKey: key.trim(),
      });
      await this.audit.write({
        actorUserId: auth.user.id,
        actorTenantId: auth.tenant.id,
        targetTenantId: dto.childTenantId,
        action: 'wallet.transfer',
        entityType: 'credit_transfer',
        entityId: result.id,
        metadata: { amountPesewas: dto.amountPesewas },
        ...requestMeta(req),
      });
      return result;
    } catch (error) {
      fail(error);
    }
  }

  @Get('reseller/transfers')
  @RequirePermissions(Permissions.ChildrenRead)
  async transfers(@CurrentAuth() auth: AuthContext) {
    const rows = await this.prisma.creditTransfer.findMany({
      where: { resellerTenantId: auth.tenant.id },
      orderBy: { createdAt: 'desc' },
      take: 50,
    });
    return {
      items: rows.map((row) => ({
        id: row.id,
        childTenantId: row.childTenantId,
        amountFormatted: formatPesewas(row.amountPesewas),
        reason: row.reason,
        createdAt: row.createdAt.toISOString(),
      })),
    };
  }

  @Get('reseller/margins')
  @RequirePermissions(Permissions.ReportsRead)
  async margins(@CurrentAuth() auth: AuthContext) {
    const children = await this.prisma.tenant.findMany({
      where: { parentId: auth.tenant.id, type: 'child' },
      select: { id: true, name: true },
    });
    const messages = await this.prisma.message.findMany({
      where: { tenantId: { in: children.map((child) => child.id) }, status: 'delivered' },
    });
    const byChild = new Map<string, bigint>();
    for (const message of messages) {
      byChild.set(
        message.tenantId,
        (byChild.get(message.tenantId) ?? 0n) + message.resellerMarginPesewas,
      );
    }
    return {
      items: children.map((child) => ({
        name: child.name,
        marginFormatted: formatPesewas(byChild.get(child.id) ?? 0n),
      })),
    };
  }

  @Get('reseller/branding')
  @RequirePermissions(Permissions.ChildrenRead)
  async branding(@CurrentAuth() auth: AuthContext) {
    const row = await this.prisma.tenantBranding.findUnique({
      where: { tenantId: auth.tenant.id },
    });
    return (
      row ?? {
        displayName: auth.tenant.name,
        logoUrl: null,
        primaryColor: '#102033',
        customDomain: null,
      }
    );
  }

  @Put('reseller/branding')
  @RequirePermissions(Permissions.BrandingManage)
  async saveBranding(@CurrentAuth() auth: AuthContext, @Body() dto: BrandingDto) {
    if (dto.primaryColor && !/^#[0-9A-Fa-f]{6}$/.test(dto.primaryColor)) {
      throw new BadRequestException('Use a #RRGGBB colour.');
    }
    const row = await this.prisma.tenantBranding.upsert({
      where: { tenantId: auth.tenant.id },
      update: dto,
      create: { tenantId: auth.tenant.id, ...dto },
    });
    return row;
  }

  @Post('pricing/plans')
  @RequirePermissions(Permissions.PricingManage)
  async createPlan(
    @CurrentAuth() auth: AuthContext,
    @Body()
    body: {
      name: string;
      rates: Array<{
        network: 'mtn' | 'telecel' | 'airteltigo' | 'unknown';
        encoding: 'gsm7' | 'ucs2';
        pesewasPerSegment: number;
      }>;
    },
  ) {
    const plan = await this.prisma.pricePlan.create({
      data: {
        name: body.name,
        ownerTenantId: auth.tenant.id,
        rates: {
          create: body.rates.map((rate) => ({
            network: rate.network,
            encoding: rate.encoding,
            pesewasPerSegment: BigInt(rate.pesewasPerSegment),
          })),
        },
      },
    });
    return { id: plan.id };
  }

  @Post('pricing/assign')
  @RequirePermissions(Permissions.PricingManage)
  @HttpCode(200)
  async assign(
    @CurrentAuth() auth: AuthContext,
    @Body() body: { tenantId: string; planId: string },
  ) {
    const child = await this.prisma.tenant.findFirst({
      where: { id: body.tenantId, parentId: auth.tenant.id, type: 'child' },
    });
    const plan = await this.prisma.pricePlan.findFirst({
      where: { id: body.planId, ownerTenantId: auth.tenant.id },
    });
    if (!child || !plan)
      throw new BadRequestException('Choose your own child and your own price plan.');
    await this.prisma.tenant.update({ where: { id: child.id }, data: { pricePlanId: plan.id } });
    return { ok: true };
  }

  private async confirmHubtel(reference: string): Promise<boolean> {
    const account = process.env.HUBTEL_COLLECTION_ACCOUNT;
    const id = process.env.HUBTEL_API_ID;
    const key = process.env.HUBTEL_API_KEY;
    if (!account || !id || !key) return false;
    const response = await fetch(
      `https://api-txnstatus.hubtel.com/transactions/${account}/status?clientReference=${encodeURIComponent(reference)}`,
      { headers: { authorization: `Basic ${Buffer.from(`${id}:${key}`).toString('base64')}` } },
    );
    if (!response.ok) return false;
    const payload = (await response.json()) as { data?: { status?: string } };
    return payload.data?.status?.toLowerCase() === 'paid';
  }
}

@ApiTags('admin')
@ApiBearerAuth()
@Controller('admin')
export class AdminOpsController {
  constructor(
    private readonly prisma: PrismaService,
    private readonly audit: AuditService,
  ) {}

  @Get('analytics')
  @RequirePermissions(Permissions.AdminAnalytics)
  analytics() {
    return summarise(this.prisma, {});
  }

  @Get('sender-ids')
  @RequirePermissions(Permissions.SenderIdsReview)
  async senderIds() {
    const rows = await this.prisma.senderId.findMany({
      where: { status: 'pending' },
      include: { tenant: { select: { name: true } } },
      orderBy: { createdAt: 'asc' },
    });
    return {
      items: rows.map((row) => ({
        id: row.id,
        value: row.value,
        purpose: row.purpose,
        tenant: row.tenant.name,
        documentName: row.documentName,
        createdAt: row.createdAt.toISOString(),
      })),
    };
  }

  @Post('sender-ids/:id/approve')
  @RequirePermissions(Permissions.SenderIdsReview)
  @HttpCode(200)
  async approveSender(
    @CurrentAuth() auth: AuthContext,
    @Param('id', ParseUUIDPipe) id: string,
    @Req() req: Request,
  ) {
    await this.prisma.senderId.update({
      where: { id },
      data: { status: 'approved', reviewedById: auth.user.id, reviewNote: null },
    });
    await this.audit.write({
      actorUserId: auth.user.id,
      actorTenantId: auth.tenant.id,
      action: 'sender_id.approved',
      entityType: 'sender_id',
      entityId: id,
      ...requestMeta(req),
    });
    return { ok: true };
  }

  @Post('sender-ids/:id/reject')
  @RequirePermissions(Permissions.SenderIdsReview)
  @HttpCode(200)
  async rejectSender(
    @CurrentAuth() auth: AuthContext,
    @Param('id', ParseUUIDPipe) id: string,
    @Body() body: { note: string },
    @Req() req: Request,
  ) {
    await this.prisma.senderId.update({
      where: { id },
      data: { status: 'rejected', reviewedById: auth.user.id, reviewNote: body.note },
    });
    await this.audit.write({
      actorUserId: auth.user.id,
      actorTenantId: auth.tenant.id,
      action: 'sender_id.rejected',
      entityType: 'sender_id',
      entityId: id,
      metadata: { note: body.note },
      ...requestMeta(req),
    });
    return { ok: true };
  }

  @Post('adjustments')
  @RequirePermissions(Permissions.WalletAdjust)
  async adjust(@CurrentAuth() auth: AuthContext, @Body() dto: AdjustDto, @Req() req: Request) {
    const threshold = await dualApprovalThreshold(this.prisma);
    const needsSecond = BigInt(dto.amountPesewas) >= threshold;
    const row = await this.prisma.walletAdjustment.create({
      data: {
        tenantId: dto.tenantId,
        direction: dto.direction,
        amountPesewas: BigInt(dto.amountPesewas),
        reason: dto.reason,
        requestedById: auth.user.id,
        status: needsSecond ? 'pending' : 'pending',
      },
    });
    if (!needsSecond) {
      try {
        await postAdjustment(this.prisma, {
          tenantId: dto.tenantId,
          direction: dto.direction,
          amountPesewas: BigInt(dto.amountPesewas),
          reason: dto.reason,
          actorUserId: auth.user.id,
          adjustmentId: row.id,
        });
      } catch (error) {
        fail(error);
      }
    }
    await this.audit.write({
      actorUserId: auth.user.id,
      actorTenantId: auth.tenant.id,
      targetTenantId: dto.tenantId,
      action: needsSecond ? 'wallet.adjustment_requested' : 'wallet.adjustment_posted',
      entityType: 'wallet_adjustment',
      entityId: row.id,
      metadata: { direction: dto.direction, amountPesewas: dto.amountPesewas, reason: dto.reason },
      ...requestMeta(req),
    });
    return { id: row.id, pendingApproval: needsSecond };
  }

  @Post('adjustments/:id/approve')
  @RequirePermissions(Permissions.WalletAdjust)
  @HttpCode(200)
  async approveAdjustment(
    @CurrentAuth() auth: AuthContext,
    @Param('id', ParseUUIDPipe) id: string,
    @Req() req: Request,
  ) {
    const row = await this.prisma.walletAdjustment.findUnique({ where: { id } });
    if (!row || row.status !== 'pending')
      throw new BadRequestException('Nothing is waiting for approval.');
    if (row.requestedById === auth.user.id) {
      throw new BadRequestException('A different administrator must approve this adjustment.');
    }
    try {
      await postAdjustment(this.prisma, {
        tenantId: row.tenantId,
        direction: row.direction,
        amountPesewas: row.amountPesewas,
        reason: row.reason,
        actorUserId: auth.user.id,
        adjustmentId: row.id,
      });
    } catch (error) {
      fail(error);
    }
    await this.audit.write({
      actorUserId: auth.user.id,
      actorTenantId: auth.tenant.id,
      targetTenantId: row.tenantId,
      action: 'wallet.adjustment_approved',
      entityType: 'wallet_adjustment',
      entityId: row.id,
      ...requestMeta(req),
    });
    return { ok: true };
  }

  @Get('adjustments')
  @RequirePermissions(Permissions.WalletAdjust)
  async adjustments() {
    const rows = await this.prisma.walletAdjustment.findMany({
      orderBy: { createdAt: 'desc' },
      take: 50,
    });
    return {
      items: rows.map((row) => ({
        id: row.id,
        tenantId: row.tenantId,
        direction: row.direction,
        amountFormatted: formatPesewas(row.amountPesewas),
        reason: row.reason,
        status: row.status,
        createdAt: row.createdAt.toISOString(),
      })),
    };
  }

  @Get('emails')
  @RequirePermissions(Permissions.AdminSettings)
  async emails() {
    const rows = await this.prisma.emailMessage.findMany({
      orderBy: { createdAt: 'desc' },
      take: 30,
    });
    return {
      items: rows.map((row) => ({
        id: row.id,
        to: row.toEmail,
        subject: row.subject,
        body: row.body,
        createdAt: row.createdAt.toISOString(),
      })),
    };
  }

  @Get('settings')
  @RequirePermissions(Permissions.AdminSettings)
  async settings() {
    const rows = await this.prisma.systemSetting.findMany();
    return { items: rows.map((row) => ({ key: row.key, value: row.value })) };
  }

  @Put('settings')
  @RequirePermissions(Permissions.AdminSettings)
  async saveSettings(
    @Body() body: { key: string; value: unknown },
    @CurrentAuth() auth: AuthContext,
    @Req() req: Request,
  ) {
    await this.prisma.systemSetting.upsert({
      where: { key: body.key },
      update: { value: body.value as object },
      create: { key: body.key, value: body.value as object },
    });
    await this.audit.write({
      actorUserId: auth.user.id,
      actorTenantId: auth.tenant.id,
      action: 'settings.updated',
      entityType: 'system_setting',
      entityId: body.key,
      ...requestMeta(req),
    });
    return { ok: true };
  }

  @Patch('providers/:code')
  @RequirePermissions(Permissions.AdminProvidersManage)
  async provider(
    @Param('code') code: 'hubtel' | 'advest',
    @Body() body: { primary?: boolean; fallback?: 'hubtel' | 'advest' | null },
  ) {
    if (code !== 'hubtel' && code !== 'advest') throw new BadRequestException('Unknown provider.');
    const existing = await this.prisma.providerRoute.findFirst({ where: { tenantId: null } });
    if (!existing) {
      await this.prisma.providerRoute.create({
        data: { primaryProvider: code, fallbackProvider: body.fallback ?? null },
      });
    } else if (body.primary) {
      await this.prisma.providerRoute.update({
        where: { id: existing.id },
        data: {
          primaryProvider: code,
          fallbackProvider: body.fallback === undefined ? existing.fallbackProvider : body.fallback,
        },
      });
    }
    await this.prisma.providerAccount.update({
      where: { providerCode: code },
      data: {
        status:
          code === 'advest' ? 'not_configured' : process.env.HUBTEL_SMS_CLIENT_ID ? 'live' : 'mock',
      },
    });
    return { ok: true };
  }

  @Post('messages/:id/release')
  @RequirePermissions(Permissions.WalletAdjust)
  @HttpCode(200)
  async release(
    @Param('id', ParseUUIDPipe) id: string,
    @CurrentAuth() auth: AuthContext,
    @Req() req: Request,
  ) {
    const message = await this.prisma.message.findUnique({ where: { id } });
    if (!message?.ambiguous)
      throw new BadRequestException('Only an ambiguous hold can be released by an administrator.');
    await releaseMessage(this.prisma, id, 'rejected');
    await this.audit.write({
      actorUserId: auth.user.id,
      actorTenantId: auth.tenant.id,
      targetTenantId: message.tenantId,
      action: 'sms.ambiguous_released',
      entityType: 'message',
      entityId: id,
      ...requestMeta(req),
    });
    return { ok: true };
  }
}

async function dualApprovalThreshold(prisma: PrismaService): Promise<bigint> {
  const row = await prisma.systemSetting.findUnique({ where: { key: 'dual_approval_pesewas' } });
  const value = typeof row?.value === 'number' ? row.value : 50_000;
  return BigInt(value);
}

async function summarise(prisma: PrismaService, where: { tenantId?: string }) {
  const since = new Date(Date.now() - 14 * 86_400_000);
  const messages = await prisma.message.findMany({
    where: { ...where, createdAt: { gte: since } },
    select: {
      status: true,
      createdAt: true,
      network: true,
      retailPesewas: true,
      wholesalePesewas: true,
      resellerMarginPesewas: true,
    },
  });
  const byDay = new Map<string, { sent: number; delivered: number }>();
  const byNetwork = new Map<string, number>();
  let delivered = 0;
  let terminal = 0;
  let revenue = 0n;
  let cost = 0n;
  let margin = 0n;
  for (const message of messages) {
    const day = message.createdAt.toISOString().slice(0, 10);
    const bucket = byDay.get(day) ?? { sent: 0, delivered: 0 };
    bucket.sent += 1;
    if (message.status === 'delivered') {
      bucket.delivered += 1;
      delivered += 1;
      revenue += message.retailPesewas;
      cost += message.wholesalePesewas;
      margin += message.retailPesewas - message.wholesalePesewas - message.resellerMarginPesewas;
    }
    if (
      message.status === 'delivered' ||
      message.status === 'undelivered' ||
      message.status === 'rejected'
    ) {
      terminal += 1;
    }
    byDay.set(day, bucket);
    byNetwork.set(message.network, (byNetwork.get(message.network) ?? 0) + 1);
  }
  return {
    sent: messages.length,
    delivered,
    deliveryRate: terminal === 0 ? 0 : Math.round((delivered / terminal) * 1000) / 10,
    revenueFormatted: formatPesewas(revenue),
    costFormatted: formatPesewas(cost),
    marginFormatted: formatPesewas(margin),
    days: [...byDay.entries()]
      .sort(([a], [b]) => a.localeCompare(b))
      .map(([label, value]) => ({ label, ...value })),
    networks: [...byNetwork.entries()].map(([label, value]) => ({ label, value })),
  };
}

function randomInt(min: number, max: number): number {
  return min + (randomBytes(1)[0] % (max - min));
}

function parseCsv(text: string): string[][] {
  const rows: string[][] = [];
  let row: string[] = [];
  let cell = '';
  let quoted = false;
  for (let index = 0; index < text.length; index += 1) {
    const char = text[index];
    if (quoted) {
      if (char === '"') {
        if (text[index + 1] === '"') {
          cell += '"';
          index += 1;
        } else quoted = false;
      } else cell += char;
    } else if (char === '"') quoted = true;
    else if (char === ',') {
      row.push(cell);
      cell = '';
    } else if (char === '\n') {
      row.push(cell);
      rows.push(row);
      row = [];
      cell = '';
    } else if (char !== '\r') cell += char;
  }
  if (cell.length > 0 || row.length > 0) {
    row.push(cell);
    rows.push(row);
  }
  return rows.filter((item) => item.some((value) => value.trim()));
}

async function readTable(csv?: string, xlsxBase64?: string): Promise<string[][]> {
  if (xlsxBase64) return parseXlsx(Buffer.from(xlsxBase64, 'base64'));
  return parseCsv(csv ?? '');
}

function parseXlsx(file: Buffer): string[][] {
  const files = unzip(file);
  const shared = files.get('xl/sharedStrings.xml') ?? '';
  const strings = [...shared.matchAll(/<t[^>]*>([^<]*)<\/t>/g)].map((match) => decodeXml(match[1]));
  const sheet =
    [...files.entries()].find(([name]) => name.startsWith('xl/worksheets/sheet'))?.[1] ?? '';
  const rows: string[][] = [];
  for (const row of sheet.match(/<row[\s\S]*?<\/row>/g) ?? []) {
    const cells: string[] = [];
    for (const cell of row.match(/<c[\s\S]*?<\/c>/g) ?? []) {
      const ref = cell.match(/r="([A-Z]+)/)?.[1] ?? '';
      const index = columnIndex(ref);
      const type = cell.match(/t="([^"]+)"/)?.[1];
      const value = cell.match(/<v>([^<]*)<\/v>/)?.[1] ?? '';
      const text = type === 's' ? (strings[Number(value)] ?? '') : decodeXml(value);
      while (cells.length < index) cells.push('');
      cells[index] = text;
    }
    if (cells.some((value) => value.trim())) rows.push(cells);
  }
  return rows;
}

function columnIndex(letters: string): number {
  let index = 0;
  for (const letter of letters) index = index * 26 + (letter.charCodeAt(0) - 64);
  return Math.max(0, index - 1);
}

function decodeXml(value: string): string {
  return value
    .replaceAll('&amp;', '&')
    .replaceAll('&lt;', '<')
    .replaceAll('&gt;', '>')
    .replaceAll('&quot;', '"');
}

function unzip(file: Buffer): Map<string, string> {
  const files = new Map<string, string>();
  let offset = 0;
  while (offset + 30 < file.length && file.readUInt32LE(offset) === 0x04034b50) {
    const method = file.readUInt16LE(offset + 8);
    const compressed = file.readUInt32LE(offset + 18);
    const nameLength = file.readUInt16LE(offset + 26);
    const extraLength = file.readUInt16LE(offset + 28);
    const nameStart = offset + 30;
    const name = file.subarray(nameStart, nameStart + nameLength).toString('utf8');
    const dataStart = nameStart + nameLength + extraLength;
    const data = file.subarray(dataStart, dataStart + compressed);
    if (!name.endsWith('/')) {
      const inflated = method === 0 ? data : method === 8 ? inflate(data) : Buffer.alloc(0);
      files.set(name, inflated.toString('utf8'));
    }
    offset = dataStart + compressed;
  }
  return files;
}

function inflate(data: Buffer): Buffer {
  return inflateRawSync(data);
}
