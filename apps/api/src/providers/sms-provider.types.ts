export type ProviderCode = 'hubtel' | 'advest';

/** Canonical statuses. Provider acceptance is not handset delivery. */
export type CanonicalMessageStatus =
  'queued' | 'accepted' | 'delivered' | 'undelivered' | 'rejected' | 'unknown';

export interface SendSmsRequest {
  idempotencyKey: string;
  senderId: string;
  toE164: string;
  body: string;
  clientReference: string;
}

/**
 * `ambiguous` is true when the request may have reached the provider
 * (timeout after transmission). Callers must reconcile before any retry,
 * and must not send the same message through another provider.
 */
export interface SendSmsResult {
  outcome: 'accepted' | 'rejected' | 'unknown';
  providerCode: ProviderCode;
  providerMessageId?: string;
  providerBatchId?: string;
  rawStatus?: string;
  errorCode?: string;
  ambiguous: boolean;
}

export interface ProviderStatusResult {
  providerCode: ProviderCode;
  providerMessageId: string;
  canonicalStatus: CanonicalMessageStatus;
  rawStatus?: string;
  errorCode?: string;
}

export interface ProviderBatchStatusResult {
  providerCode: ProviderCode;
  providerBatchId: string;
  messages: ProviderStatusResult[];
}

export interface NormalizedDeliveryReceipt {
  providerCode: ProviderCode;
  providerEventId: string;
  providerMessageId?: string;
  canonicalStatus: CanonicalMessageStatus;
  rawStatus?: string;
  errorCode?: string;
  occurredAt?: string;
}

export interface ProviderBalance {
  providerCode: ProviderCode;
  currency: 'GHS';
  /** Minor units as a decimal string. Absent when the provider does not expose a balance. */
  availableMinorUnits?: string;
}
