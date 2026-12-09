import { Card, DataTable, PageHeader } from '@/components/ui';
import { api } from '@/lib/api';

export const metadata = { title: 'Finance' };

export default async function FinancePage() {
  const response = await api('/api/v1/admin/finance');
  const body = response.ok
    ? ((await response.json()) as {
        vatPercent: number;
        payments: Array<{
          reference: string;
          tenant: string;
          provider: string;
          status: string;
          amount: string;
        }>;
        adjustments: Array<{ direction: string; status: string; amount: string; reason: string }>;
        promotions: Array<{ code: string; bonus: string; redeemed: number; active: boolean }>;
      })
    : { vatPercent: 0, payments: [], adjustments: [], promotions: [] };
  return (
    <>
      <PageHeader
        eyebrow="Finance"
        title="Payments, adjustments, promotions"
        description={`VAT setting is ${body.vatPercent}%. Export CSV, Excel XML, or a simple PDF from /api/v1/admin/finance/export.`}
      />
      <div className="space-y-4">
        <Card>
          <h2 className="border-b border-line px-4 py-3 text-sm font-semibold">Payments</h2>
          <DataTable
            columns={['Tenant', 'Provider', 'Status', 'Amount']}
            rows={body.payments.map((row) => [row.tenant, row.provider, row.status, row.amount])}
          />
        </Card>
        <Card>
          <h2 className="border-b border-line px-4 py-3 text-sm font-semibold">Adjustments</h2>
          <DataTable
            columns={['Direction', 'Status', 'Amount', 'Reason']}
            rows={body.adjustments.map((row) => [
              row.direction,
              row.status,
              row.amount,
              row.reason,
            ])}
          />
        </Card>
        <Card>
          <h2 className="border-b border-line px-4 py-3 text-sm font-semibold">Promotions</h2>
          <DataTable
            columns={['Code', 'Bonus', 'Redeemed']}
            rows={body.promotions.map((row) => [row.code, row.bonus, String(row.redeemed)])}
          />
        </Card>
      </div>
    </>
  );
}
