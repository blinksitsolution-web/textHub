import { ActionForm } from '@/components/action-form';
import { Card, PageHeader } from '@/components/ui';
import { api } from '@/lib/api';
import {
  createKeyAction,
  createWebhookAction,
  otpAction,
  revokeKeyAction,
} from '@/lib/work-actions';

export const metadata = { title: 'Developer' };

export default async function DeveloperPage() {
  const [keysResponse, samplesResponse, hooksResponse] = await Promise.all([
    api('/api/v1/api-keys'),
    api('/api/v1/developer/samples'),
    api('/api/v1/webhooks'),
  ]);
  const keys = keysResponse.ok
    ? (
        (await keysResponse.json()) as {
          items: Array<{
            id: string;
            name: string;
            prefix: string;
            scopes: string[];
            revokedAt: string | null;
          }>;
        }
      ).items
    : [];
  const samples = samplesResponse.ok
    ? ((await samplesResponse.json()) as Record<string, string>)
    : {};
  const hooks = hooksResponse.ok
    ? ((await hooksResponse.json()) as { items: Array<{ url: string; events: string[] }> }).items
    : [];
  return (
    <>
      <PageHeader
        eyebrow="Developer"
        title="API keys and webhooks"
        description="The secret is shown once when a key is created. Scopes are send, balance, status, and otp. Webhook signatures are HMAC-SHA256 of timestamp.body."
      />
      <Card className="mb-4 p-4">
        <h2 className="text-sm font-semibold">Keys</h2>
        <ul className="mt-2 space-y-2 text-sm">
          {keys.length === 0 ? <li>No keys yet. Create one below.</li> : null}
          {keys.map((key) => (
            <li key={key.id} className="flex flex-wrap items-center gap-3">
              <span>
                {key.name} · <span className="font-mono">{key.prefix}…</span> ·{' '}
                {key.scopes.join(', ')}
                {key.revokedAt ? ' · revoked' : ''}
              </span>
              {key.revokedAt ? null : (
                <form action={revokeKeyAction}>
                  <input type="hidden" name="id" value={key.id} />
                  <button type="submit" className="text-sm text-red-800 underline">
                    Revoke
                  </button>
                </form>
              )}
            </li>
          ))}
        </ul>
        <div className="mt-4 max-w-md">
          <ActionForm action={createKeyAction} submitLabel="Create key">
            <input
              name="name"
              required
              placeholder="Server key"
              className="h-10 w-full rounded-md border border-line px-3 text-sm"
            />
            <input
              name="scopes"
              defaultValue="send,balance,status,otp"
              className="h-10 w-full rounded-md border border-line px-3 text-sm"
            />
          </ActionForm>
        </div>
        <p className="mt-3 text-xs text-slate-500">
          Demo key for Accra Provisions: thub_demo_ama_send_7f3a9c1e4b8d
        </p>
      </Card>
      <Card className="p-4">
        <h2 className="text-sm font-semibold">Send sample</h2>
        <pre className="mt-2 overflow-x-auto whitespace-pre-wrap text-xs leading-5">
          {samples.send}
        </pre>
        <h2 className="mt-4 text-sm font-semibold">Webhook endpoints</h2>
        <div className="mt-3 max-w-md">
          <ActionForm action={createWebhookAction} submitLabel="Add webhook">
            <input
              name="url"
              required
              placeholder="https://example.com/hooks"
              className="h-10 w-full rounded-md border border-line px-3 text-sm"
            />
            <input
              name="events"
              defaultValue="dlr,inbound"
              className="h-10 w-full rounded-md border border-line px-3 text-sm"
            />
          </ActionForm>
        </div>
        <h2 className="mt-4 text-sm font-semibold">OTP console</h2>
        <div className="mt-3 max-w-md">
          <ActionForm action={otpAction} submitLabel="Send or verify">
            <input
              name="phone"
              required
              placeholder="0241234567"
              className="h-10 w-full rounded-md border border-line px-3 text-sm"
            />
            <input
              name="code"
              placeholder="Leave empty to send"
              className="h-10 w-full rounded-md border border-line px-3 text-sm"
            />
          </ActionForm>
        </div>
        <ul className="mt-2 text-sm">
          {hooks.length === 0 ? (
            <li>None yet.</li>
          ) : (
            hooks.map((hook) => <li key={hook.url}>{hook.url}</li>)
          )}
        </ul>
      </Card>
    </>
  );
}
