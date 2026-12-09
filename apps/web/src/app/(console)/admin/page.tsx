import { BarChart } from '@/components/charts';
import { Card, DataTable, PageHeader } from '@/components/ui';
import { api } from '@/lib/api';

export const metadata = { title: 'Operations' };

export default async function AdminHomePage() {
  const response = await api('/api/v1/admin/overview');
  const summary = response.ok
    ? ((await response.json()) as {
        sent: number;
        deliveryRate: number;
        revenueFormatted: string;
        marginFormatted: string;
        queueDepth: number;
        held: number;
        unknown: number;
        networks: Array<{ label: string; sent: number; delivered: number }>;
        providers: Array<{ label: string; acceptRate: number; averageLatencyMs: number }>;
        feed: Array<{ id: string; tenant: string; to: string; status: string }>;
        alerts: string[];
      })
    : null;
  return (
    <>
      <PageHeader
        eyebrow="Owner console"
        title="Operations"
        description="Last 24 hours of traffic, margin, queue depth, and the latest messages across every organisation."
      />
      <div className="mb-4 grid gap-4 sm:grid-cols-2 xl:grid-cols-4">
        <Card className="p-4">
          <p className="text-xs uppercase text-slate-500">Sent</p>
          <p className="font-mono text-2xl">{summary?.sent ?? 0}</p>
        </Card>
        <Card className="p-4">
          <p className="text-xs uppercase text-slate-500">Delivery</p>
          <p className="font-mono text-2xl">{summary?.deliveryRate ?? 0}%</p>
        </Card>
        <Card className="p-4">
          <p className="text-xs uppercase text-slate-500">Margin</p>
          <p className="font-mono text-2xl">{summary?.marginFormatted ?? '—'}</p>
        </Card>
        <Card className="p-4">
          <p className="text-xs uppercase text-slate-500">Queue</p>
          <p className="font-mono text-2xl">{summary?.queueDepth ?? 0}</p>
        </Card>
      </div>
      {(summary?.alerts ?? []).map((alert) => (
        <p
          key={alert}
          className="mb-3 rounded-md border border-amber-300 bg-amber-50 px-3 py-2 text-sm text-amber-950"
        >
          {alert}
        </p>
      ))}
      <Card className="mb-4 p-4">
        <h2 className="text-sm font-semibold">By network</h2>
        <BarChart
          points={(summary?.networks ?? []).map((row) => ({
            label: row.label,
            sent: row.sent,
            delivered: row.delivered,
          }))}
          label="Volume by network"
        />
        <ul className="mt-2 text-sm text-slate-600">
          {(summary?.providers ?? []).map((row) => (
            <li key={row.label}>
              {row.label}: {row.acceptRate}% accepted, {row.averageLatencyMs} ms average
            </li>
          ))}
        </ul>
      </Card>
      <Card>
        <h2 className="border-b border-line px-4 py-3 text-sm font-semibold">Live feed</h2>
        <DataTable
          columns={['Tenant', 'To', 'Status']}
          rows={(summary?.feed ?? []).map((row) => [row.tenant, row.to, row.status])}
        />
      </Card>
      <p className="mt-3 text-xs text-slate-500">
        Held {summary?.held ?? 0}. Ambiguous {summary?.unknown ?? 0}. Revenue{' '}
        {summary?.revenueFormatted ?? '—'}.
      </p>
    </>
  );
}
