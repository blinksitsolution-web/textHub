import { Card, DataTable, PageHeader } from '@/components/ui';
import { api } from '@/lib/api';

export const metadata = { title: 'Security' };

export default async function SecurityPage() {
  const response = await api('/api/v1/admin/security');
  const body = response.ok
    ? ((await response.json()) as {
        requireAdminMfa: boolean;
        events: Array<{ email: string; success: boolean; ip: string | null; at: string }>;
        keys: Array<{ name: string; tenant: string; prefix: string }>;
      })
    : { requireAdminMfa: false, events: [], keys: [] };
  return (
    <>
      <PageHeader
        eyebrow="Security"
        title="Logins, sessions, API keys"
        description={`Admin MFA enforcement is ${body.requireAdminMfa ? 'on' : 'off'}. Turn it on from the API after operators enrol an authenticator.`}
      />
      <div className="space-y-4">
        <Card>
          <h2 className="border-b border-line px-4 py-3 text-sm font-semibold">Recent sign-ins</h2>
          <DataTable
            columns={['Email', 'Result', 'IP']}
            rows={body.events.map((row) => [
              row.email,
              row.success ? 'Success' : 'Failed',
              row.ip ?? '—',
            ])}
          />
        </Card>
        <Card>
          <h2 className="border-b border-line px-4 py-3 text-sm font-semibold">Live API keys</h2>
          <DataTable
            columns={['Name', 'Tenant', 'Prefix']}
            rows={body.keys.map((row) => [row.name, row.tenant, row.prefix])}
          />
        </Card>
      </div>
    </>
  );
}
