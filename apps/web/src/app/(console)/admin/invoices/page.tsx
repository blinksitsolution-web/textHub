import { RecordList } from '@/components/record-list';
import { api } from '@/lib/api';

export const metadata = { title: 'Invoices' };

export default async function InvoicesPage() {
  const response = await api('/api/v1/admin/invoices');
  const items = response.ok
    ? ((await response.json()) as { items: Array<Record<string, string>> }).items
    : [];
  return (
    <RecordList
      eyebrow="Finance"
      title="Invoices"
      description="Top-ups, bonuses, adjustments, and refunds each get a receipt number."
      columns={['Number', 'Tenant', 'Kind', 'Amount', 'Description']}
      rows={items.map((row) => [row.number, row.tenant, row.kind, row.amount, row.description])}
    />
  );
}
