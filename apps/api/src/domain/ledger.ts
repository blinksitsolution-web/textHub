import type { Prisma, PrismaClient } from '../generated/prisma/client';

type Db = Prisma.TransactionClient | PrismaClient;

export class LedgerError extends Error {
  constructor(message: string) {
    super(message);
    this.name = 'LedgerError';
  }
}

export interface LedgerLine {
  accountCode: string;
  direction: 'debit' | 'credit';
  amountPesewas: bigint;
}

export interface WalletEffect {
  tenantId: string;
  availableDelta: bigint;
  reservedDelta: bigint;
  /** Lowest allowed available balance after this posting. Zero for prepaid wallets. */
  availableFloor?: bigint;
}

export interface PostLedgerInput {
  idempotencyKey: string;
  kind: string;
  description: string;
  actorUserId?: string | null;
  referenceType?: string | null;
  referenceId?: string | null;
  metadata?: Prisma.InputJsonValue;
  lines: LedgerLine[];
  wallets?: WalletEffect[];
}

export function assertBalanced(lines: LedgerLine[]): void {
  if (lines.length < 2) throw new LedgerError('A ledger transaction needs at least two lines.');
  let debit = 0n;
  let credit = 0n;
  for (const line of lines) {
    if (line.amountPesewas <= 0n) throw new LedgerError('Ledger amounts must be positive.');
    if (line.direction === 'debit') debit += line.amountPesewas;
    else credit += line.amountPesewas;
  }
  if (debit !== credit) throw new LedgerError('Ledger transaction is not balanced.');
}

function isPrismaClient(db: Db): db is PrismaClient {
  return '$transaction' in db;
}

export async function postLedger(
  db: Db,
  input: PostLedgerInput,
): Promise<{ transactionId: string; replayed: boolean }> {
  assertBalanced(input.lines);
  const existing = await db.ledgerTransaction.findUnique({
    where: { idempotencyKey: input.idempotencyKey },
  });
  if (existing) return { transactionId: existing.id, replayed: true };

  const apply = (tx: Prisma.TransactionClient) => applyLedger(tx, input);
  try {
    const transactionId = isPrismaClient(db) ? await db.$transaction(apply) : await apply(db);
    return { transactionId, replayed: false };
  } catch (error) {
    if (isUnique(error)) {
      const raced = await db.ledgerTransaction.findUnique({
        where: { idempotencyKey: input.idempotencyKey },
      });
      if (raced) return { transactionId: raced.id, replayed: true };
    }
    throw error;
  }
}

async function applyLedger(tx: Prisma.TransactionClient, input: PostLedgerInput): Promise<string> {
  const codes = input.lines.map((line) => line.accountCode);
  const accounts = await tx.ledgerAccount.findMany({ where: { code: { in: codes } } });
  const byCode = new Map(accounts.map((account) => [account.code, account]));
  for (const code of codes) {
    if (!byCode.has(code)) throw new LedgerError(`Missing ledger account ${code}.`);
  }

  const transaction = await tx.ledgerTransaction.create({
    data: {
      idempotencyKey: input.idempotencyKey,
      kind: input.kind,
      description: input.description,
      actorUserId: input.actorUserId ?? null,
      referenceType: input.referenceType ?? null,
      referenceId: input.referenceId ?? null,
      metadata: input.metadata ?? {},
    },
  });

  await tx.ledgerEntry.createMany({
    data: input.lines.map((line) => ({
      transactionId: transaction.id,
      accountId: byCode.get(line.accountCode)!.id,
      direction: line.direction,
      amountPesewas: line.amountPesewas,
      currency: 'GHS',
    })),
  });

  for (const effect of input.wallets ?? []) {
    const floor = effect.availableFloor ?? 0n;
    const updated = await tx.wallet.updateMany({
      where: {
        tenantId: effect.tenantId,
        availableBalancePesewas: {
          gte: effect.availableDelta < 0n ? floor - effect.availableDelta : 0n,
        },
        reservedBalancePesewas: { gte: effect.reservedDelta < 0n ? -effect.reservedDelta : 0n },
      },
      data: {
        availableBalancePesewas: { increment: effect.availableDelta },
        reservedBalancePesewas: { increment: effect.reservedDelta },
      },
    });
    if (updated.count !== 1) {
      throw new LedgerError('The wallet does not have enough available or reserved balance.');
    }
    await syncLowBalance(tx, effect.tenantId);
  }

  for (const line of input.lines) {
    const account = byCode.get(line.accountCode)!;
    if (account.type !== 'provider_prepaid') continue;
    const provider = account.code.split(':')[1];
    if (provider !== 'hubtel' && provider !== 'advest') continue;
    const delta = line.direction === 'credit' ? -line.amountPesewas : line.amountPesewas;
    if (delta < 0n) {
      const updated = await tx.providerAccount.updateMany({
        where: { providerCode: provider, prepaidBalancePesewas: { gte: -delta } },
        data: { prepaidBalancePesewas: { increment: delta } },
      });
      if (updated.count !== 1) {
        throw new LedgerError('The provider prepaid balance is too low to send.');
      }
    } else {
      await tx.providerAccount.update({
        where: { providerCode: provider },
        data: { prepaidBalancePesewas: { increment: delta } },
      });
    }
  }

  return transaction.id;
}

async function syncLowBalance(tx: Prisma.TransactionClient, tenantId: string): Promise<void> {
  const wallet = await tx.wallet.findUnique({ where: { tenantId } });
  if (!wallet) return;
  if (wallet.availableBalancePesewas < wallet.lowBalancePesewas) {
    if (!wallet.alertArmed) return;
    await tx.wallet.update({ where: { tenantId }, data: { alertArmed: false } });
    await tx.notification.create({
      data: {
        tenantId,
        kind: 'low_balance',
        title: 'Wallet balance is low',
        body: `Available balance is below the alert of ${wallet.lowBalancePesewas.toString()} pesewas.`,
      },
    });
    return;
  }
  if (!wallet.alertArmed) {
    await tx.wallet.update({ where: { tenantId }, data: { alertArmed: true } });
  }
}

function isUnique(error: unknown): boolean {
  return (
    typeof error === 'object' &&
    error !== null &&
    'code' in error &&
    (error as { code?: string }).code === 'P2002'
  );
}

export function ghsDecimal(pesewas: bigint): string {
  const negative = pesewas < 0n;
  const absolute = negative ? -pesewas : pesewas;
  return `${negative ? '-' : ''}${absolute / 100n}.${(absolute % 100n).toString().padStart(2, '0')}`;
}
