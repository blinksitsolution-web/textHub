import { randomUUID } from 'crypto';
import type { ProviderCode } from '../generated/prisma/client';

export interface GatewaySendRequest {
  senderId: string;
  toE164: string;
  body: string;
  clientReference: string;
}

export interface GatewaySendResult {
  outcome: 'accepted' | 'rejected' | 'unknown';
  ambiguous: boolean;
  providerMessageId?: string;
  rawStatus?: string;
  errorCode?: string;
  mode: 'mock' | 'live' | 'stub';
}

/** A clean rejection may fail over. An ambiguous timeout must not. */
export function mayFailover(result: Pick<GatewaySendResult, 'outcome' | 'ambiguous'>): boolean {
  return result.outcome === 'rejected' && result.ambiguous === false;
}

export function hubtelCredentials(): { id: string; secret: string } | null {
  const id = process.env.HUBTEL_SMS_CLIENT_ID?.trim();
  const secret = process.env.HUBTEL_SMS_CLIENT_SECRET?.trim();
  if (!id || !secret) return null;
  return { id, secret };
}

export async function sendViaProvider(
  provider: ProviderCode,
  request: GatewaySendRequest,
): Promise<GatewaySendResult> {
  if (provider === 'advest') {
    return {
      outcome: 'rejected',
      ambiguous: false,
      errorCode: 'not_configured',
      rawStatus: 'Advest is not configured. Official documentation has not been supplied.',
      mode: 'stub',
    };
  }
  const credentials = hubtelCredentials();
  if (!credentials) return sendMock(request);
  return sendHubtel(credentials, request);
}

function sendMock(request: GatewaySendRequest): GatewaySendResult {
  if (request.body.includes('[[AMBIGUOUS]]')) {
    return {
      outcome: 'unknown',
      ambiguous: true,
      rawStatus: 'timeout_after_send',
      errorCode: 'ambiguous_timeout',
      mode: 'mock',
    };
  }
  if (request.body.includes('[[REJECT]]')) {
    return {
      outcome: 'rejected',
      ambiguous: false,
      rawStatus: 'rejected',
      errorCode: 'rejected',
      mode: 'mock',
    };
  }
  return {
    outcome: 'accepted',
    ambiguous: false,
    providerMessageId: `mock-${randomUUID()}`,
    rawStatus: '0',
    mode: 'mock',
  };
}

async function sendHubtel(
  credentials: { id: string; secret: string },
  request: GatewaySendRequest,
): Promise<GatewaySendResult> {
  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), 15_000);
  try {
    const response = await fetch('https://sms.hubtel.com/v1/messages/send', {
      method: 'POST',
      signal: controller.signal,
      headers: {
        authorization: `Basic ${Buffer.from(`${credentials.id}:${credentials.secret}`).toString('base64')}`,
        'content-type': 'application/json',
      },
      body: JSON.stringify({
        From: request.senderId,
        To: request.toE164.replace(/^\+/, ''),
        Content: request.body,
        ClientReference: request.clientReference.slice(0, 50),
      }),
    });
    const payload = (await response.json().catch(() => ({}))) as {
      messageId?: string;
      status?: number;
      statusDescription?: string;
    };
    if (response.status === 401 || response.status === 402 || response.status === 403) {
      return {
        outcome: 'rejected',
        ambiguous: false,
        errorCode: `http_${response.status}`,
        rawStatus: payload.statusDescription ?? String(response.status),
        mode: 'live',
      };
    }
    if (!response.ok) {
      return {
        outcome: 'rejected',
        ambiguous: false,
        errorCode: `http_${response.status}`,
        rawStatus: payload.statusDescription,
        mode: 'live',
      };
    }
    if (payload.status === 0 && payload.messageId) {
      return {
        outcome: 'accepted',
        ambiguous: false,
        providerMessageId: payload.messageId,
        rawStatus: String(payload.status),
        mode: 'live',
      };
    }
    return {
      outcome: 'rejected',
      ambiguous: false,
      providerMessageId: payload.messageId,
      rawStatus: payload.statusDescription ?? String(payload.status ?? ''),
      errorCode: `hubtel_${payload.status ?? 'unknown'}`,
      mode: 'live',
    };
  } catch (error) {
    const aborted = error instanceof Error && error.name === 'AbortError';
    return {
      outcome: 'unknown',
      ambiguous: true,
      rawStatus: aborted ? 'timeout' : 'network',
      errorCode: 'ambiguous_timeout',
      mode: 'live',
    };
  } finally {
    clearTimeout(timer);
  }
}

export function canonicalFromHubtelStatus(
  status: string,
): 'delivered' | 'undelivered' | 'rejected' | 'accepted' | 'unknown' {
  const value = status.trim().toLowerCase();
  if (value === 'delivered') return 'delivered';
  if (value === 'undelivered' || value === 'failed') return 'undelivered';
  if (value === 'rejected' || value === 'rejected_sender') return 'rejected';
  if (value === 'pending' || value === 'sent' || value === 'accepted' || value === '0')
    return 'accepted';
  return 'unknown';
}

export async function lookupHubtelStatus(providerMessageId: string): Promise<string | null> {
  const credentials = hubtelCredentials();
  if (!credentials || providerMessageId.startsWith('mock-')) return null;
  const response = await fetch(
    `https://sms.hubtel.com/v1/messages/${encodeURIComponent(providerMessageId)}`,
    {
      headers: {
        authorization: `Basic ${Buffer.from(`${credentials.id}:${credentials.secret}`).toString('base64')}`,
      },
      signal: AbortSignal.timeout(15_000),
    },
  );
  if (!response.ok) return null;
  const payload = (await response.json().catch(() => ({}))) as { status?: string };
  return typeof payload.status === 'string' ? payload.status : null;
}
