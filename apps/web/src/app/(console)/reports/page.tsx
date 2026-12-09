import { BarChart } from '@/components/charts';
import { Card, PageHeader } from '@/components/ui';
import { api } from '@/lib/api';

export const metadata = { title: 'Reports' };

export default async function ReportsPage() {
  const response = await api('/api/v1/reports/summary');
  const summary = response.ok
    ? ((await response.json()) as {
        sent: number;
        deliveryRate: number;
        revenueFormatted: string;
        days: Array<{ label: string; sent: number; delivered: number }>;
        networks: Array<{ label: string; value: number }>;
      })
    : null;
  return (
    <>
      <PageHeader
        eyebrow="Reports"
        title="Delivery and spend"
        description="Export the message log as CSV from the API at /api/v1/messages/export."
      />
      <div className="mb-4 grid gap-4 sm:grid-cols-3">
        <Card className="p-4">
          <p className="text-xs uppercase text-slate-500">Sent</p>
          <p className="font-mono text-2xl">{summary?.sent ?? 0}</p>
        </Card>
        <Card className="p-4">
          <p className="text-xs uppercase text-slate-500">Delivery rate</p>
          <p className="font-mono text-2xl">{summary?.deliveryRate ?? 0}%</p>
        </Card>
        <Card className="p-4">
          <p className="text-xs uppercase text-slate-500">Billed</p>
          <p className="font-mono text-2xl">{summary?.revenueFormatted ?? 'GHS 0.00'}</p>
        </Card>
      </div>
      <Card className="p-4">
        <BarChart points={summary?.days ?? []} label="Daily volume" />
        <ul className="mt-2 text-sm text-slate-600">
          {(summary?.networks ?? []).map((network) => (
            <li key={network.label}>
              {network.label}: {network.value}
            </li>
          ))}
        </ul>
      </Card>
    </>
  );
}
