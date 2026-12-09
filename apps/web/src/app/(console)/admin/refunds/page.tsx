import { ActionForm } from '@/components/action-form';
import { Card } from '@/components/ui';
import { RecordList } from '@/components/record-list';
import { api } from '@/lib/api';
import { refundAction } from '@/lib/work-actions';

export const metadata = { title: 'Refunds' };

export default async function RefundsPage() {
  const response = await api('/api/v1/admin/refunds');
  const body = response.ok
    ? ((await response.json()) as {
        refunds: Array<{ amount: string; reason: string }>;
        payments: Array<{
          id: string;
          tenant: string;
          reference: string;
          amount: string;
          refunded: string;
        }>;
      })
    : { refunds: [], payments: [] };
  return (
    <>
      <Card className="mb-4 max-w-lg p-4">
        <ActionForm action={refundAction} submitLabel="Post refund">
          <select
            name="paymentId"
            className="h-10 w-full rounded-md border border-line bg-white px-3 text-sm"
          >
            {body.payments.map((row) => (
              <option key={row.id} value={row.id}>
                {row.tenant} · {row.reference}
              </option>
            ))}
          </select>
          <input
            name="amount"
            required
            placeholder="Amount in GHS"
            className="h-10 w-full rounded-md border border-line px-3 text-sm"
          />
          <input
            name="reason"
            required
            placeholder="Reason"
            className="h-10 w-full rounded-md border border-line px-3 text-sm"
          />
        </ActionForm>
      </Card>
      <RecordList
        eyebrow="Finance"
        title="Refunds"
        description="A refund debits the customer wallet and credits platform suspense, up to the amount still left on the payment."
        columns={['Tenant', 'Payment', 'Paid', 'Refunded']}
        rows={body.payments.map((row) => [row.tenant, row.reference, row.amount, row.refunded])}
      />
    </>
  );
}
