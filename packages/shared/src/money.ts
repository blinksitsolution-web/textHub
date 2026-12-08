/** Format integer pesewas. 100 pesewas = 1 GHS. Never pass a float. */
export function formatPesewas(pesewas: bigint | number | string, currency = 'GHS'): string {
  const value = BigInt(pesewas);
  const sign = value < 0n ? '-' : '';
  const absolute = value < 0n ? -value : value;
  const whole = (absolute / 100n).toString().replace(/\B(?=(\d{3})+(?!\d))/g, ',');
  const fraction = (absolute % 100n).toString().padStart(2, '0');
  return `${sign}${currency} ${whole}.${fraction}`;
}
