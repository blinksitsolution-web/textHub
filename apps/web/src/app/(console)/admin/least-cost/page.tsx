import { RecordList } from '@/components/record-list';
import { api } from '@/lib/api';

export const metadata = { title: 'Least-cost routing' };

export default async function LeastCostPage() {
  const response = await api('/api/v1/admin/least-cost');
  const body = response.ok
    ? ((await response.json()) as {
        routes: Array<{ network: string; encoding: string; provider: string; price: string }>;
        alerts: string[];
      })
    : { routes: [], alerts: [] };
  return (
    <>
      {body.alerts.map((alert) => (
        <p
          key={alert}
          className="mb-3 rounded-md border border-amber-300 bg-amber-50 px-3 py-2 text-sm"
        >
          {alert}
        </p>
      ))}
      <RecordList
        eyebrow="Routing"
        title="Least-cost routes"
        description="Cheapest wholesale rate on file for each network and encoding. Advest has no rate card until its documentation exists, so Hubtel is the only priced route."
        columns={['Network', 'Encoding', 'Provider', 'Per segment']}
        rows={body.routes.map((row) => [row.network, row.encoding, row.provider, row.price])}
      />
    </>
  );
}
