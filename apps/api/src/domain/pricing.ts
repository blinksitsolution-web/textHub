import type { GhanaNetwork } from '@texthub/shared';
import { estimateSegments } from '@texthub/shared';
import type { Prisma, PrismaClient, SmsEncoding } from '../generated/prisma/client';

type Db = Prisma.TransactionClient | PrismaClient;

export class PriceError extends Error {
  constructor(message: string) {
    super(message);
    this.name = 'PriceError';
  }
}

export interface RatedRecipient {
  phoneE164: string;
  body: string;
  network: GhanaNetwork;
  encoding: SmsEncoding;
  segments: number;
  retailPesewas: bigint;
  wholesalePesewas: bigint;
  platformSharePesewas: bigint;
  resellerMarginPesewas: bigint;
  resellerTenantId: string | null;
}

export async function rateRecipients(
  db: Db,
  tenantId: string,
  rows: Array<{ phoneE164: string; body: string; network: GhanaNetwork }>,
): Promise<RatedRecipient[]> {
  const tenant = await db.tenant.findUnique({
    where: { id: tenantId },
    include: { parent: true },
  });
  if (!tenant) throw new PriceError('Organisation not found.');

  const fallback = await db.pricePlan.findFirst({
    where: { isDefault: true, ownerTenantId: null },
  });
  const planId = tenant.pricePlanId ?? fallback?.id;
  if (!planId) throw new PriceError('No retail price plan is assigned.');

  const retail = await loadRates(db, planId);
  const provider = await loadProviderRates(db, 'hubtel');
  let parentRates: Map<string, bigint> | null = null;
  let resellerTenantId: string | null = null;
  if (tenant.type === 'child' && tenant.parent?.type === 'reseller') {
    resellerTenantId = tenant.parent.id;
    const parentPlanId = tenant.parent.pricePlanId ?? fallback?.id;
    if (!parentPlanId) throw new PriceError('The reseller has no buy rate.');
    parentRates = await loadRates(db, parentPlanId);
  }

  return rows.map((row) => {
    const estimate = estimateSegments(row.body);
    if (estimate.segments < 1) throw new PriceError('The message is empty.');
    const encoding = estimate.encoding;
    const retailRate = pick(retail, row.network, encoding);
    const wholesaleRate = pick(provider, row.network, encoding);
    if (retailRate == null || wholesaleRate == null) {
      throw new PriceError(`No ${encoding} rate for ${row.network}.`);
    }
    const segments = BigInt(estimate.segments);
    const retailPesewas = retailRate * segments;
    const wholesalePesewas = wholesaleRate * segments;
    let platformSharePesewas = retailPesewas;
    let resellerMarginPesewas = 0n;
    if (parentRates && resellerTenantId) {
      const buyRate = pick(parentRates, row.network, encoding);
      if (buyRate == null) throw new PriceError('The reseller buy rate is incomplete.');
      const buy = buyRate * segments;
      if (retailPesewas < buy) {
        throw new PriceError('The child price is below the reseller buy rate.');
      }
      platformSharePesewas = buy;
      resellerMarginPesewas = retailPesewas - buy;
    }
    return {
      phoneE164: row.phoneE164,
      body: row.body,
      network: row.network,
      encoding,
      segments: estimate.segments,
      retailPesewas,
      wholesalePesewas,
      platformSharePesewas,
      resellerMarginPesewas,
      resellerTenantId,
    };
  });
}

async function loadRates(db: Db, planId: string): Promise<Map<string, bigint>> {
  const rates = await db.priceRate.findMany({ where: { planId } });
  return new Map(rates.map((rate) => [`${rate.network}:${rate.encoding}`, rate.pesewasPerSegment]));
}

async function loadProviderRates(
  db: Db,
  provider: 'hubtel' | 'advest',
): Promise<Map<string, bigint>> {
  const rates = await db.providerRate.findMany({ where: { providerCode: provider } });
  return new Map(rates.map((rate) => [`${rate.network}:${rate.encoding}`, rate.pesewasPerSegment]));
}

function pick(map: Map<string, bigint>, network: string, encoding: string): bigint | null {
  return map.get(`${network}:${encoding}`) ?? map.get(`unknown:${encoding}`) ?? null;
}
