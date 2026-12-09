import { BarChart } from '@/components/charts';
import { Card, PageHeader } from '@/components/ui';
import { api } from '@/lib/api';

export const metadata = { title: 'Operations' };

export default async function AdminHomePage() {
  const response = await api('/api/v1/admin/analytics');
  const summary = response.ok
    ? ((await response.json()) as {
        sent: number;
        deliveryRate: number;
        revenueFormatted: string;
        costFormatted: string;
        marginFormatted: string;
        days: Array<{ label: string; sent: number; delivered: number }>;
      })
    : null;
  return (
    <>
      <PageHeader
        eyebrow="Blinks IT Solution"
        title="Platform operations"
        description="Volume, customer revenue, provider cost, and platform margin for the last 14 days. Margin is retail minus wholesale minus reseller margin."
      />
      <div className="mb-4 grid gap-4 sm:grid-cols-2 xl:grid-cols-4">
        <Card className="p-4">
          <p className="text-xs uppercase text-slate-500">Messages</p>
          <p className="font-mono text-2xl">{summary?.sent ?? 0}</p>
        </Card>
        <Card className="p-4">
          <p className="text-xs uppercase text-slate-500">Delivery</p>
          <p className="font-mono text-2xl">{summary?.deliveryRate ?? 0}%</p>
        </Card>
        <Card className="p-4">
          <p className="text-xs uppercase text-slate-500">Revenue</p>
          <p className="font-mono text-2xl">{summary?.revenueFormatted ?? '—'}</p>
        </Card>
        <Card className="p-4">
          <p className="text-xs uppercase text-slate-500">Margin</p>
          <p className="font-mono text-2xl">{summary?.marginFormatted ?? '—'}</p>
        </Card>
      </div>
      <Card className="p-4">
        <p className="mb-2 text-xs text-slate-500">Provider cost {summary?.costFormatted ?? '—'}</p>
        <BarChart points={summary?.days ?? []} label="Platform volume" />
      </Card>
    </>
  );
}
