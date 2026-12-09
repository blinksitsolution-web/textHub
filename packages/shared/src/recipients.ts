import { normalizeGhanaPhone } from './phone';

export interface CleanedRecipients {
  accepted: string[];
  invalid: string[];
  duplicates: string[];
  suppressed: string[];
}

export function cleanRecipients(
  inputs: string[],
  suppressed: ReadonlySet<string>,
): CleanedRecipients {
  const accepted: string[] = [];
  const invalid: string[] = [];
  const duplicates: string[] = [];
  const blocked: string[] = [];
  const seen = new Set<string>();

  for (const raw of inputs) {
    const phone = normalizeGhanaPhone(raw);
    if (!phone) {
      if (raw.trim()) invalid.push(raw.trim());
      continue;
    }
    if (seen.has(phone)) {
      duplicates.push(phone);
      continue;
    }
    seen.add(phone);
    if (suppressed.has(phone)) {
      blocked.push(phone);
      continue;
    }
    accepted.push(phone);
  }

  return { accepted, invalid, duplicates, suppressed: blocked };
}

const STOP_WORDS = new Set(['stop', 'stopall', 'unsubscribe', 'cancel', 'quit']);

export function isOptOutKeyword(body: string): boolean {
  const word = body
    .trim()
    .toLowerCase()
    .replace(/[.!]+$/g, '');
  return STOP_WORDS.has(word);
}
