export const GhanaNetworks = ['mtn', 'telecel', 'airteltigo', 'unknown'] as const;
export type GhanaNetwork = (typeof GhanaNetworks)[number];

/** Prefixes after 233. This is a numbering-plan hint, not an HLR lookup. */
const PREFIXES: Record<Exclude<GhanaNetwork, 'unknown'>, readonly string[]> = {
  mtn: ['24', '25', '53', '54', '55', '59'],
  telecel: ['20', '50'],
  airteltigo: ['26', '27', '56', '57'],
};

export function ghanaNetwork(e164: string): GhanaNetwork {
  const digits = e164.replace(/\D/g, '');
  if (!digits.startsWith('233') || digits.length < 12) return 'unknown';
  const prefix = digits.slice(3, 5);
  for (const network of ['mtn', 'telecel', 'airteltigo'] as const) {
    if (PREFIXES[network].includes(prefix)) return network;
  }
  return 'unknown';
}
