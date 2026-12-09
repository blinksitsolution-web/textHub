import { RecordList } from '@/components/record-list';
import { api } from '@/lib/api';

export const metadata = { title: 'Refunds' };

export default async function RefundsPage() {
  const response = await api('/api/v1/admin/refunds');
  const body = response.ok
    ? ((await response.json()) as {
        refunds: Array<{ amount: string; reason: string }>;
        payments: Array<{ tenant: string; reference: string; amount: string; refunded: string }>;
      })
    : { refunds: [], payments: [] };
  return (
    <RecordList
      eyebrow="Finance"
      title="Refunds"
      description="A refund debits the customer wallet and credits platform suspense, up to the original payment. Post one with POST /api/v1/admin/refunds."
      columns={['Tenant', 'Payment', 'Paid', 'Refunded']}
      rows={body.payments.map((row) => [row.tenant, row.reference, row.amount, row.refunded])}
    />
  );
}
