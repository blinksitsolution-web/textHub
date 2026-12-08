import { parsePhoneNumberFromString } from 'libphonenumber-js';

/** Returns E.164 for a valid Ghana number, or null when the input is not one. */
export function normalizeGhanaPhone(input: string): string | null {
  const trimmed = input.trim();
  if (!trimmed) return null;
  const parsed = parsePhoneNumberFromString(trimmed, 'GH');
  if (!parsed || parsed.country !== 'GH' || !parsed.isValid()) return null;
  return parsed.number;
}
