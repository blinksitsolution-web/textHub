import type {
  NormalizedDeliveryReceipt,
  ProviderBalance,
  ProviderBatchStatusResult,
  ProviderCode,
  ProviderStatusResult,
  SendSmsRequest,
  SendSmsResult,
} from './sms-provider.types';

/**
 * Common SMS provider contract.
 * Adapters live under ./hubtel and ./advest and must be written only from
 * current official documentation. Phase 1 registers no live adapter.
 */
export interface SmsProvider {
  readonly code: ProviderCode;
  send(request: SendSmsRequest): Promise<SendSmsResult>;
  getMessageStatus(providerMessageId: string): Promise<ProviderStatusResult>;
  getBatchStatus?(providerBatchId: string): Promise<ProviderBatchStatusResult>;
  verifyWebhook?(headers: Record<string, string | undefined>, rawBody: string): Promise<boolean>;
  parseWebhook?(
    headers: Record<string, string | undefined>,
    rawBody: string,
  ): Promise<NormalizedDeliveryReceipt[]>;
  getBalance?(): Promise<ProviderBalance | null>;
}

export const SMS_PROVIDERS = Symbol('SMS_PROVIDERS');
