import { Card, PageHeader } from '@/components/ui';
import { api } from '@/lib/api';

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
          {keys.map((key) => (
            <li key={key.prefix}>
              {key.name} · <span className="font-mono">{key.prefix}…</span> ·{' '}
              {key.scopes.join(', ')}
              {key.revokedAt ? ' · revoked' : ''}
            </li>
          ))}
        </ul>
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
