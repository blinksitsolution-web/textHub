import { RecordList } from '@/components/record-list';
import { api } from '@/lib/api';

export const metadata = { title: 'Reconciliation' };

export default async function ReconciliationPage() {
  const response = await api('/api/v1/admin/reconciliation');
  const items = response.ok
    ? ((await response.json()) as { items: Array<Record<string, string>> }).items
    : [];
  return (
    <RecordList
      eyebrow="Finance"
      title="Payment reconciliation"
      description="Each succeeded gateway payment should have a wallet_topup ledger transaction. Missing means the credit did not post."
      columns={['Reference', 'Tenant', 'Provider', 'Amount', 'Ledger']}
      rows={items.map((row) => [row.reference, row.tenant, row.provider, row.amount, row.ledger])}
    />
  );
}
