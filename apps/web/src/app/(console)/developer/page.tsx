import { Card, EmptyState, PageHeader } from '@/components/ui';

export const metadata = { title: 'Developer' };

export default function DeveloperPage() {
  return (
    <>
      <PageHeader
        eyebrow="Developer"
        title="Developer portal"
        description="API keys, scopes, and signed webhooks are a later phase. Nothing here can authenticate a send."
      />
      <EmptyState
        title="No API keys yet"
        body="Key issuance is not enabled. When it is, the secret will be shown once and only a hash will be stored. This screen does not contain a sample key."
      />
      <Card className="mt-4 p-5">
        <h2 className="text-sm font-semibold text-ink-950">API reference</h2>
        <p className="mt-2 text-sm leading-6 text-slate-600">
          Interactive docs for the phase 1 API are served by the API process at{' '}
          <span className="font-mono text-ink-950">/api/docs</span> (local default{' '}
          <span className="font-mono">http://127.0.0.1:4000/api/docs</span>). Pass a bearer access
          token and the <span className="font-mono">X-Tenant-Id</span> header of an organisation you
          belong to.
        </p>
        <pre className="mt-4 overflow-x-auto rounded-md bg-ink-950 px-4 py-3 text-xs leading-6 text-slate-100">
          {`# Example only — this request is not implemented.
# Do not point it at a real provider.
POST /api/v1/messages
Authorization: Bearer <access token issued later>
X-Tenant-Id: <your organisation id>
Idempotency-Key: <unique key>`}
        </pre>
      </Card>
    </>
  );
}
