import { createHash, randomUUID } from 'crypto';
import {
  applyMerge,
  cleanRecipients,
  ghanaNetwork,
  isOptOutKeyword,
  normalizeGhanaPhone,
} from '@texthub/shared';
import type { Prisma, PrismaClient, ProviderCode } from '../generated/prisma/client';
import { assertCanSend, filterPlatformBlacklist } from './controls';
import { LedgerError, postLedger } from './ledger';
import { SendError } from './messaging-errors';
import { PriceError, rateRecipients, type RatedRecipient } from './pricing';
import { canonicalFromHubtelStatus, mayFailover, sendViaProvider } from './sms-gateway';

type Db = PrismaClient;

export { SendError };

export interface PreparedSend {
  accepted: RatedRecipient[];
  invalid: string[];
  duplicates: string[];
  suppressed: string[];
  retailPesewas: bigint;
  wholesalePesewas: bigint;
  encoding: string;
  segments: number;
}

export async function prepareSend(
  db: Db,
  tenantId: string,
  input: { body: string; recipients: string[]; groupIds?: string[] },
): Promise<PreparedSend> {
  const phones = [...input.recipients];
  if (input.groupIds?.length) {
    const members = await db.contactGroupMember.findMany({
      where: { groupId: { in: input.groupIds }, group: { tenantId } },
      include: { contact: true },
    });
    phones.push(...members.map((member) => member.contact.phoneE164));
  }
  const blocked = await db.suppression.findMany({
    where: { tenantId },
    select: { phoneE164: true },
  });
  const cleaned = cleanRecipients(phones, new Set(blocked.map((row) => row.phoneE164)));
  const contacts = await db.contact.findMany({
    where: { tenantId, phoneE164: { in: cleaned.accepted } },
  });
  const byPhone = new Map(contacts.map((contact) => [contact.phoneE164, contact]));
  const rendered = cleaned.accepted.map((phone) => {
    const contact = byPhone.get(phone);
    const fields = {
      name: contact?.name ?? '',
      phone,
      ...(typeof contact?.fields === 'object' && contact.fields
        ? (contact.fields as Record<string, string>)
        : {}),
    };
    return { phoneE164: phone, body: applyMerge(input.body, fields), network: ghanaNetwork(phone) };
  });
  const rated = rendered.length ? await rateRecipients(db, tenantId, rendered) : [];
  const retailPesewas = rated.reduce((sum, row) => sum + row.retailPesewas, 0n);
  const wholesalePesewas = rated.reduce((sum, row) => sum + row.wholesalePesewas, 0n);
  return {
    accepted: rated,
    invalid: cleaned.invalid,
    duplicates: cleaned.duplicates,
    suppressed: cleaned.suppressed,
    retailPesewas,
    wholesalePesewas,
    encoding: rated[0]?.encoding ?? 'gsm7',
    segments: rated[0]?.segments ?? 0,
  };
}

export async function assertApprovedSender(
  db: Db,
  tenantId: string,
  senderId: string,
): Promise<void> {
  const row = await db.senderId.findFirst({
    where: { tenantId, value: senderId, status: 'approved' },
  });
  if (!row) throw new SendError('Choose an approved sender ID.');
}

export async function createAndDispatch(
  db: Db,
  input: {
    tenantId: string;
    actorUserId: string;
    senderId: string;
    body: string;
    recipients: string[];
    groupIds?: string[];
    campaignName?: string;
    scheduleAt?: Date | null;
    recurrence?: 'none' | 'daily' | 'weekly';
    classification?: 'transactional' | 'marketing';
    clientReference?: string;
  },
): Promise<{
  campaignId: string;
  messageIds: string[];
  prepared: PreparedSend;
  scheduled: boolean;
}> {
  await assertApprovedSender(db, input.tenantId, input.senderId);
  const user = await db.user.findUnique({ where: { id: input.actorUserId } });
  if (!user?.emailVerifiedAt) {
    throw new SendError('Verify your email before sending SMS.');
  }
  const prepared = await prepareSend(db, input.tenantId, input);
  const allowedPhones = new Set(
    await filterPlatformBlacklist(
      db,
      prepared.accepted.map((row) => row.phoneE164),
    ),
  );
  const blocked = prepared.accepted
    .map((row) => row.phoneE164)
    .filter((phone) => !allowedPhones.has(phone));
  prepared.suppressed.push(...blocked);
  prepared.accepted = prepared.accepted.filter((row) => allowedPhones.has(row.phoneE164));
  if (prepared.accepted.length === 0) {
    throw new SendError('No valid Ghana recipients remain after cleaning and opt-out checks.');
  }
  const screen = await assertCanSend(db, input.tenantId, input.body, prepared.accepted.length);
  const classification = input.classification ?? 'transactional';
  const needsReview = classification === 'marketing' && screen.moderation === 'pending';
  const recurrence = input.recurrence ?? 'none';
  const scheduled = Boolean(input.scheduleAt && input.scheduleAt.getTime() > Date.now() + 5_000);
  const campaign = await db.campaign.create({
    data: {
      tenantId: input.tenantId,
      name: input.campaignName?.trim() || 'Quick send',
      body: input.body,
      senderId: input.senderId,
      status: needsReview ? 'draft' : scheduled ? 'scheduled' : 'running',
      moderation: needsReview ? 'pending' : 'approved',
      classification,
      scheduleAt: input.scheduleAt ?? null,
      recurrence,
      recipientCount: prepared.accepted.length,
      audience: prepared.accepted.map((row) => row.phoneE164),
      createdByUserId: input.actorUserId,
    },
  });
  if (scheduled || needsReview) {
    return {
      campaignId: campaign.id,
      messageIds: [],
      prepared,
      scheduled: scheduled || needsReview,
    };
  }
  const messageIds = await reserveAndCreate(
    db,
    campaign.id,
    input,
    prepared.accepted,
    screen.hold ? 'held' : 'queued',
    screen.availableFloor,
  );
  if (!screen.hold) {
    for (const messageId of messageIds) {
      await dispatchMessage(db, messageId);
    }
  }
  await refreshCampaign(db, campaign.id);
  return { campaignId: campaign.id, messageIds, prepared, scheduled: false };
}

async function reserveAndCreate(
  db: Db,
  campaignId: string,
  input: { tenantId: string; actorUserId: string; senderId: string; clientReference?: string },
  rows: RatedRecipient[],
  status: 'queued' | 'held' = 'queued',
  availableFloor = 0n,
): Promise<string[]> {
  const batchId = randomUUID();
  const total = rows.reduce((sum, row) => sum + row.retailPesewas, 0n);
  return db.$transaction(async (tx) => {
    await postLedger(tx, {
      idempotencyKey: `reserve:${batchId}`,
      kind: 'sms_reserve',
      description: `Reserve SMS for ${rows.length} recipient(s)`,
      actorUserId: input.actorUserId,
      referenceType: 'campaign',
      referenceId: campaignId,
      lines: [
        {
          accountCode: `wallet:${input.tenantId}:available`,
          direction: 'debit',
          amountPesewas: total,
        },
        {
          accountCode: `wallet:${input.tenantId}:reserved`,
          direction: 'credit',
          amountPesewas: total,
        },
      ],
      wallets: [
        {
          tenantId: input.tenantId,
          availableDelta: -total,
          reservedDelta: total,
          availableFloor,
        },
      ],
    });
    const ids: string[] = [];
    for (const row of rows) {
      const message = await tx.message.create({
        data: {
          tenantId: input.tenantId,
          campaignId,
          toE164: row.phoneE164,
          body: row.body,
          senderId: input.senderId,
          encoding: row.encoding,
          segments: row.segments,
          network: row.network,
          status,
          retailPesewas: row.retailPesewas,
          wholesalePesewas: row.wholesalePesewas,
          resellerMarginPesewas: row.resellerMarginPesewas,
          clientReference: input.clientReference ?? null,
        },
      });
      ids.push(message.id);
    }
    return ids;
  });
}

export async function dispatchMessage(db: Db, messageId: string): Promise<void> {
  const message = await db.message.findUnique({ where: { id: messageId } });
  if (!message || message.status !== 'queued') return;
  const route = await resolveRoute(db, message.tenantId, message.network);
  const first = await attempt(db, message, route.primary, route.reason);
  if (first.ambiguous || first.outcome === 'unknown') {
    await db.message.update({
      where: { id: message.id },
      data: {
        status: 'unknown',
        ambiguous: true,
        providerCode: route.primary,
        routeReason: 'ambiguous_hold',
      },
    });
    return;
  }
  if (first.outcome === 'rejected' && route.fallback && mayFailover(first)) {
    const second = await attempt(db, message, route.fallback, 'fallback_after_clean_rejection');
    if (second.ambiguous || second.outcome === 'unknown') {
      await db.message.update({
        where: { id: message.id },
        data: {
          status: 'unknown',
          ambiguous: true,
          providerCode: route.fallback,
          routeReason: 'ambiguous_hold',
        },
      });
      return;
    }
    if (second.outcome === 'accepted') {
      await finishAccepted(db, message.id, route.fallback, second.mode === 'mock');
      return;
    }
    await releaseMessage(db, message.id, 'rejected');
    return;
  }
  if (first.outcome === 'accepted') {
    await finishAccepted(db, message.id, route.primary, first.mode === 'mock');
    return;
  }
  await releaseMessage(db, message.id, 'rejected');
}

async function attempt(
  db: Db,
  message: { id: string; senderId: string; toE164: string; body: string },
  provider: ProviderCode,
  reason: string,
) {
  const started = Date.now();
  const result = await sendViaProvider(provider, {
    senderId: message.senderId,
    toE164: message.toE164,
    body: message.body,
    clientReference: message.id,
  });
  await db.providerAttempt.create({
    data: {
      messageId: message.id,
      providerCode: provider,
      outcome: result.outcome,
      providerMessageId: result.providerMessageId ?? null,
      rawStatus: result.rawStatus ?? null,
      errorCode: result.errorCode ?? null,
      ambiguous: result.ambiguous,
      mode: result.mode,
      durationMs: Date.now() - started,
    },
  });
  await db.message.update({
    where: { id: message.id },
    data: { providerCode: provider, routeReason: reason },
  });
  return result;
}

async function finishAccepted(
  db: Db,
  messageId: string,
  provider: ProviderCode,
  deliverNow: boolean,
) {
  if (!deliverNow) {
    await db.message.update({
      where: { id: messageId },
      data: { status: 'accepted', providerCode: provider, ambiguous: false },
    });
    return;
  }
  await settleMessage(db, messageId, 'delivered');
}

export async function settleMessage(
  db: Db,
  messageId: string,
  status: 'delivered' | 'accepted',
): Promise<void> {
  const message = await db.message.findUnique({ where: { id: messageId } });
  if (!message) return;
  if (
    message.status === 'delivered' ||
    message.status === 'undelivered' ||
    message.status === 'rejected'
  ) {
    return;
  }
  await db.$transaction(async (tx) => {
    const current = await tx.message.findUnique({ where: { id: messageId } });
    if (!current || current.status === 'delivered') return;
    const tenant = await tx.tenant.findUnique({
      where: { id: current.tenantId },
      include: { parent: true },
    });
    const resellerId =
      tenant?.type === 'child' && tenant.parent?.type === 'reseller' ? tenant.parent.id : null;
    const lines = settlementLines(current, resellerId);
    await postLedger(tx, {
      idempotencyKey: `settle:${current.id}`,
      kind: 'sms_settle',
      description: `Settle SMS to ${current.toE164}`,
      referenceType: 'message',
      referenceId: current.id,
      lines,
      wallets: walletSettlement(current, resellerId),
    });
    await tx.message.update({
      where: { id: current.id },
      data: { status, ambiguous: false },
    });
  });
  const fresh = await db.message.findUnique({ where: { id: messageId } });
  if (fresh && status === 'delivered') await enqueueWebhook(db, fresh.tenantId, 'dlr', fresh);
}

export async function releaseMessage(
  db: Db,
  messageId: string,
  status: 'rejected' | 'undelivered',
): Promise<void> {
  const message = await db.message.findUnique({ where: { id: messageId } });
  if (!message) return;
  if (
    message.status === 'delivered' ||
    message.status === 'rejected' ||
    message.status === 'undelivered'
  ) {
    return;
  }
  if (message.ambiguous && status !== 'rejected') return;
  await db.$transaction(async (tx) => {
    const current = await tx.message.findUnique({ where: { id: messageId } });
    if (!current || current.status === 'delivered' || current.status === 'rejected') return;
    await postLedger(tx, {
      idempotencyKey: `release:${current.id}`,
      kind: 'sms_release',
      description: `Release SMS hold for ${current.toE164}`,
      referenceType: 'message',
      referenceId: current.id,
      lines: [
        {
          accountCode: `wallet:${current.tenantId}:reserved`,
          direction: 'debit',
          amountPesewas: current.retailPesewas,
        },
        {
          accountCode: `wallet:${current.tenantId}:available`,
          direction: 'credit',
          amountPesewas: current.retailPesewas,
        },
      ],
      wallets: [
        {
          tenantId: current.tenantId,
          availableDelta: current.retailPesewas,
          reservedDelta: -current.retailPesewas,
        },
      ],
    });
    await tx.message.update({
      where: { id: current.id },
      data: { status, ambiguous: false },
    });
  });
  await enqueueWebhook(db, message.tenantId, 'dlr', message);
}

function settlementLines(
  message: {
    tenantId: string;
    retailPesewas: bigint;
    wholesalePesewas: bigint;
    resellerMarginPesewas: bigint;
    providerCode: ProviderCode | null;
  },
  resellerId: string | null,
): Array<{ accountCode: string; direction: 'debit' | 'credit'; amountPesewas: bigint }> {
  const provider = message.providerCode === 'advest' ? 'advest' : 'hubtel';
  const margin = resellerId ? message.resellerMarginPesewas : 0n;
  const platformShare = message.retailPesewas - margin;
  const lines: Array<{
    accountCode: string;
    direction: 'debit' | 'credit';
    amountPesewas: bigint;
  }> = [
    {
      accountCode: `wallet:${message.tenantId}:reserved`,
      direction: 'debit',
      amountPesewas: message.retailPesewas,
    },
  ];
  if (platformShare > 0n) {
    lines.push({
      accountCode: 'platform:revenue:GHS',
      direction: 'credit',
      amountPesewas: platformShare,
    });
  }
  if (margin > 0n && resellerId) {
    lines.push({
      accountCode: `wallet:${resellerId}:available`,
      direction: 'credit',
      amountPesewas: margin,
    });
  }
  if (message.wholesalePesewas > 0n) {
    lines.push({
      accountCode: 'platform:cogs:GHS',
      direction: 'debit',
      amountPesewas: message.wholesalePesewas,
    });
    lines.push({
      accountCode: `provider:${provider}:prepaid:GHS`,
      direction: 'credit',
      amountPesewas: message.wholesalePesewas,
    });
  }
  return lines;
}

function walletSettlement(
  message: { tenantId: string; retailPesewas: bigint; resellerMarginPesewas: bigint },
  resellerId: string | null,
): Array<{ tenantId: string; availableDelta: bigint; reservedDelta: bigint }> {
  const effects = [
    { tenantId: message.tenantId, availableDelta: 0n, reservedDelta: -message.retailPesewas },
  ];
  if (resellerId && message.resellerMarginPesewas > 0n) {
    effects.push({
      tenantId: resellerId,
      availableDelta: message.resellerMarginPesewas,
      reservedDelta: 0n,
    });
  }
  return effects;
}

async function resolveRoute(
  db: Db,
  tenantId: string,
  network: string,
): Promise<{ primary: ProviderCode; fallback: ProviderCode | null; reason: string }> {
  const rules = await db.routingRule.findMany({
    where: { active: true },
    orderBy: { priority: 'asc' },
  });
  const match = rules.find((rule) => {
    if (rule.tenantId && rule.tenantId !== tenantId) return false;
    if (rule.network && rule.network !== network) return false;
    return true;
  });
  if (match) {
    return {
      primary: match.primaryProvider,
      fallback: match.fallbackProvider,
      reason: `rule:${match.name}`,
    };
  }
  const route =
    (await db.providerRoute.findUnique({ where: { tenantId } })) ??
    (await db.providerRoute.findFirst({ where: { tenantId: null } }));
  return {
    primary: route?.primaryProvider ?? 'hubtel',
    fallback: route?.fallbackProvider ?? null,
    reason: 'primary',
  };
}

export async function applyDeliveryReceipt(
  db: Db,
  providerMessageId: string,
  rawStatus: string,
): Promise<void> {
  const attempt = await db.providerAttempt.findFirst({
    where: { providerMessageId },
    orderBy: { createdAt: 'desc' },
  });
  if (!attempt) return;
  const canonical = canonicalFromHubtelStatus(rawStatus);
  if (canonical === 'delivered') await settleMessage(db, attempt.messageId, 'delivered');
  else if (canonical === 'undelivered') await releaseMessage(db, attempt.messageId, 'undelivered');
  else if (canonical === 'rejected') await releaseMessage(db, attempt.messageId, 'rejected');
  else if (canonical === 'accepted') {
    await db.message.updateMany({
      where: { id: attempt.messageId, status: 'queued' },
      data: { status: 'accepted' },
    });
  }
}

export async function receiveInbound(
  db: Db,
  input: { from: string; toSender: string; body: string; provider: ProviderCode },
): Promise<{ id: string; optedOut: boolean } | null> {
  const from = normalizeGhanaPhone(input.from);
  if (!from || !input.toSender.trim() || !input.body.trim()) return null;
  const sender = await db.senderId.findFirst({
    where: { value: input.toSender.trim(), status: 'approved' },
    orderBy: { createdAt: 'asc' },
  });
  if (!sender) return null;
  const optedOut = isOptOutKeyword(input.body);
  if (optedOut) {
    await db.suppression.upsert({
      where: { tenantId_phoneE164: { tenantId: sender.tenantId, phoneE164: from } },
      update: { reason: 'Recipient sent STOP', source: 'inbound' },
      create: {
        tenantId: sender.tenantId,
        phoneE164: from,
        reason: 'Recipient sent STOP',
        source: 'inbound',
      },
    });
  }
  const row = await db.inboundMessage.create({
    data: {
      tenantId: sender.tenantId,
      fromE164: from,
      toSender: sender.value,
      body: input.body.slice(0, 1000),
      providerCode: input.provider,
      optedOut,
    },
  });
  await enqueueWebhook(db, sender.tenantId, 'inbound', row);
  return { id: row.id, optedOut };
}

function jsonSafe(value: unknown): Prisma.InputJsonValue {
  return JSON.parse(
    JSON.stringify(value, (_key, item: unknown) =>
      typeof item === 'bigint' ? item.toString() : item,
    ),
  ) as Prisma.InputJsonValue;
}

async function enqueueWebhook(
  db: Db,
  tenantId: string,
  eventType: string,
  payload: unknown,
): Promise<void> {
  const hooks = await db.webhookEndpoint.findMany({ where: { tenantId, active: true } });
  const body = jsonSafe(payload);
  for (const hook of hooks) {
    if (!hook.events.includes(eventType) && !hook.events.includes('*')) continue;
    await db.webhookDelivery.create({
      data: { endpointId: hook.id, eventType, payload: body, status: 'pending' },
    });
  }
}

export async function refreshCampaign(db: Db, campaignId: string): Promise<void> {
  const messages = await db.message.findMany({ where: { campaignId } });
  if (messages.length === 0) return;
  const open = messages.some(
    (message) =>
      message.status === 'queued' || message.status === 'accepted' || message.status === 'unknown',
  );
  if (open) return;
  const campaign = await db.campaign.update({
    where: { id: campaignId },
    data: { status: 'completed' },
  });
  if (campaign.recurrence === 'none' || !campaign.scheduleAt) return;
  const next = new Date(campaign.scheduleAt);
  if (campaign.recurrence === 'daily') next.setUTCDate(next.getUTCDate() + 1);
  if (campaign.recurrence === 'weekly') next.setUTCDate(next.getUTCDate() + 7);
  if (next.getTime() < Date.now()) next.setTime(Date.now() + 60_000);
  await db.campaign.create({
    data: {
      tenantId: campaign.tenantId,
      name: campaign.name,
      body: campaign.body,
      senderId: campaign.senderId,
      status: 'scheduled',
      classification: campaign.classification,
      scheduleAt: next,
      recurrence: campaign.recurrence,
      createdByUserId: campaign.createdByUserId,
    },
  });
  await db.campaign.update({ where: { id: campaign.id }, data: { recurrence: 'none' } });
}

export async function runDueCampaigns(db: Db): Promise<void> {
  const due = await db.campaign.findMany({
    where: { status: 'scheduled', scheduleAt: { lte: new Date() } },
    take: 10,
  });
  for (const campaign of due) {
    const claimed = await db.campaign.updateMany({
      where: { id: campaign.id, status: 'scheduled' },
      data: { status: 'running' },
    });
    if (claimed.count !== 1 || !campaign.createdByUserId) continue;
    const recipients = Array.isArray(campaign.audience)
      ? campaign.audience.filter((item): item is string => typeof item === 'string')
      : [];
    try {
      const prepared = await prepareSend(db, campaign.tenantId, {
        body: campaign.body,
        recipients,
      });
      if (prepared.accepted.length === 0) {
        await db.campaign.update({ where: { id: campaign.id }, data: { status: 'failed' } });
        continue;
      }
      const messageIds = await reserveAndCreate(
        db,
        campaign.id,
        {
          tenantId: campaign.tenantId,
          actorUserId: campaign.createdByUserId,
          senderId: campaign.senderId,
        },
        prepared.accepted,
      );
      for (const messageId of messageIds) await dispatchMessage(db, messageId);
      await refreshCampaign(db, campaign.id);
    } catch {
      await db.campaign.update({ where: { id: campaign.id }, data: { status: 'failed' } });
    }
  }
}

export function sha256(value: string): string {
  return createHash('sha256').update(value).digest('hex');
}

export { LedgerError, PriceError };
