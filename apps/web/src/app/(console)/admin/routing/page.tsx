import { Card, DataTable, PageHeader } from '@/components/ui';
import { api } from '@/lib/api';

export const metadata = { title: 'Routing' };

export default async function RoutingPage() {
  const response = await api('/api/v1/admin/routing');
  const body = response.ok
    ? ((await response.json()) as {
        rules: Array<{
          name: string;
          network: string | null;
          primaryProvider: string;
          priority: number;
        }>;
        prefixes: Array<{ prefix: string; network: string; mcc: string; mnc: string }>;
        balances: Array<{ name: string; status: string; balance: string }>;
      })
    : { rules: [], prefixes: [], balances: [] };
  return (
    <>
      <PageHeader
        eyebrow="Providers and routing"
        title="Routes, prefixes, balances"
        description="The first matching rule wins. Ambiguous timeouts never fail over. Advest remains a stub."
      />
      <div className="space-y-4">
        <Card>
          <h2 className="border-b border-line px-4 py-3 text-sm font-semibold">Balances</h2>
          <DataTable
            columns={['Provider', 'Status', 'Prepaid']}
            rows={body.balances.map((row) => [row.name, row.status, row.balance])}
          />
        </Card>
        <Card>
          <h2 className="border-b border-line px-4 py-3 text-sm font-semibold">Rules</h2>
          <DataTable
            columns={['Name', 'Network', 'Primary', 'Priority']}
            rows={body.rules.map((row) => [
              row.name,
              row.network ?? 'any',
              row.primaryProvider,
              String(row.priority),
            ])}
          />
        </Card>
        <Card>
          <h2 className="border-b border-line px-4 py-3 text-sm font-semibold">Prefixes</h2>
          <DataTable
            columns={['Prefix', 'Network', 'MCC', 'MNC']}
            rows={body.prefixes.map((row) => [row.prefix, row.network, row.mcc, row.mnc])}
          />
        </Card>
      </div>
    </>
  );
}
