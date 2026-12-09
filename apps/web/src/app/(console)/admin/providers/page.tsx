import { Card, DataTable, PageHeader } from '@/components/ui';
import { api } from '@/lib/api';

export const metadata = { title: 'Provider balances' };

export default async function AdminProvidersPage() {
  const response = await api('/api/v1/admin/least-cost');
  const routing = await api('/api/v1/admin/routing');
  const alerts = response.ok ? ((await response.json()) as { alerts: string[] }).alerts : [];
  const balances = routing.ok
    ? (
        (await routing.json()) as {
          balances: Array<{ name: string; status: string; balance: string }>;
        }
      ).balances
    : [];
  return (
    <>
      <PageHeader
        eyebrow="Routing"
        title="Provider balances"
        description="Prepaid balances are the ledger cache. A balance under the operator threshold is listed as an alert. Advest stays unconfigured."
      />
      {alerts.map((alert) => (
        <p
          key={alert}
          className="mb-3 rounded-md border border-amber-300 bg-amber-50 px-3 py-2 text-sm"
        >
          {alert}
        </p>
      ))}
      <Card>
        <DataTable
          columns={['Provider', 'Status', 'Prepaid']}
          rows={balances.map((row) => [row.name, row.status, row.balance])}
        />
      </Card>
    </>
  );
}
