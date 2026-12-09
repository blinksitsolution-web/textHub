import {
  cleanRecipients,
  estimateSegments,
  formatPesewas,
  ghanaNetwork,
  normalizeGhanaPhone,
  permissionsForRole,
} from '@texthub/shared';
import { mayFailover } from './domain/sms-gateway';
import { totpCode, verifyTotp } from './domain/totp';
import { assertBalanced, LedgerError } from './domain/ledger';
import type { SmsProvider } from './providers/sms-provider.interface';
import type { SendSmsResult } from './providers/sms-provider.types';

describe('permissions', () => {
  it('keeps platform powers on the platform tenant and child powers on resellers', () => {
    expect(permissionsForRole('platform_admin', 'platform')).toEqual(
      expect.arrayContaining(['admin:tenants:approve', 'admin:tenants:suspend']),
    );
    expect(permissionsForRole('platform_support', 'platform')).not.toContain(
      'admin:tenants:approve',
    );
    expect(permissionsForRole('owner', 'direct')).not.toContain('admin:tenants:approve');
    expect(permissionsForRole('owner', 'direct')).not.toContain('children:create');
    expect(permissionsForRole('owner', 'child')).not.toContain('children:create');
    expect(permissionsForRole('owner', 'reseller')).toContain('children:create');
    expect(permissionsForRole('viewer', 'reseller')).not.toContain('children:create');
    expect(permissionsForRole('viewer', 'direct')).toContain('wallet:read');
    expect(permissionsForRole('viewer', 'direct')).not.toContain('members:manage');
  });
});

describe('money', () => {
  it('formats pesewas without floating point', () => {
    expect(formatPesewas(0n)).toBe('GHS 0.00');
    expect(formatPesewas(1050n)).toBe('GHS 10.50');
    expect(formatPesewas(123456n)).toBe('GHS 1,234.56');
    expect(formatPesewas(-5n)).toBe('-GHS 0.05');
  });
});

describe('ghana numbers', () => {
  it('normalises local and international forms to E.164', () => {
    expect(normalizeGhanaPhone('0241234567')).toBe('+233241234567');
    expect(normalizeGhanaPhone('+233 24 123 4567')).toBe('+233241234567');
    expect(normalizeGhanaPhone('024')).toBeNull();
    expect(normalizeGhanaPhone('+14155552671')).toBeNull();
  });
});

describe('segments', () => {
  it('counts GSM-7 and UCS-2 segments', () => {
    expect(estimateSegments('')).toMatchObject({ encoding: 'gsm7', segments: 0, units: 0 });
    expect(estimateSegments('hello')).toMatchObject({ encoding: 'gsm7', segments: 1, units: 5 });
    expect(estimateSegments('a'.repeat(160))).toMatchObject({
      encoding: 'gsm7',
      segments: 1,
      units: 160,
    });
    expect(estimateSegments('a'.repeat(161))).toMatchObject({
      encoding: 'gsm7',
      segments: 2,
      units: 161,
    });
    expect(estimateSegments('€'.repeat(80))).toMatchObject({
      encoding: 'gsm7',
      segments: 1,
      units: 160,
    });
    expect(estimateSegments('€'.repeat(81))).toMatchObject({ encoding: 'gsm7', segments: 2 });
    expect(estimateSegments('Hello 😊')).toMatchObject({ encoding: 'ucs2', segments: 1 });
    expect(estimateSegments('你'.repeat(71)).segments).toBe(2);
  });
});

describe('routing and cleaning', () => {
  it('does not fail over an ambiguous timeout', () => {
    expect(mayFailover({ outcome: 'unknown', ambiguous: true })).toBe(false);
    expect(mayFailover({ outcome: 'rejected', ambiguous: true })).toBe(false);
    expect(mayFailover({ outcome: 'rejected', ambiguous: false })).toBe(true);
  });

  it('drops duplicates, invalid numbers, and opt-outs', () => {
    const cleaned = cleanRecipients(
      ['0241234567', '233241234567', 'nope', '+233271234567'],
      new Set(['+233271234567']),
    );
    expect(cleaned.accepted).toEqual(['+233241234567']);
    expect(cleaned.duplicates).toEqual(['+233241234567']);
    expect(cleaned.invalid).toEqual(['nope']);
    expect(cleaned.suppressed).toEqual(['+233271234567']);
    expect(ghanaNetwork('+233241234567')).toBe('mtn');
    expect(ghanaNetwork('+233201112233')).toBe('telecel');
    expect(ghanaNetwork('+233271234567')).toBe('airteltigo');
  });

  it('verifies a TOTP code and rejects an unbalanced ledger', () => {
    const secret = 'JBSWY3DPEHPK3PXP';
    const code = totpCode(secret, 1_700_000_000_000);
    expect(verifyTotp(secret, code, 1_700_000_000_000)).toBe(true);
    expect(verifyTotp(secret, '000000', 1_700_000_000_000)).toBe(false);
    expect(() =>
      assertBalanced([
        { accountCode: 'a', direction: 'debit', amountPesewas: 10n },
        { accountCode: 'b', direction: 'credit', amountPesewas: 9n },
      ]),
    ).toThrow(LedgerError);
  });
});

describe('sms provider contract', () => {
  it('can represent an ambiguous timeout without accepting the message', async () => {
    const provider: SmsProvider = {
      code: 'hubtel',
      async send(): Promise<SendSmsResult> {
        return { outcome: 'unknown', providerCode: 'hubtel', ambiguous: true };
      },
      async getMessageStatus(providerMessageId: string) {
        return {
          providerCode: 'hubtel',
          providerMessageId,
          canonicalStatus: 'unknown',
        };
      },
    };

    const result = await provider.send({
      idempotencyKey: 'key-1',
      senderId: 'TextHub',
      toE164: '+233241234567',
      body: 'hello',
      clientReference: 'ref-1',
    });

    expect(result.outcome).toBe('unknown');
    expect(result.ambiguous).toBe(true);
    expect(result.outcome).not.toBe('accepted');
  });
});
