import { RecordList } from '@/components/record-list';
import { api } from '@/lib/api';

export const metadata = { title: 'Account managers' };

export default async function AccountsPage() {
  const response = await api('/api/v1/admin/accounts');
  const items = response.ok
    ? ((await response.json()) as { items: Array<Record<string, string | number | boolean>> }).items
    : [];
  return (
    <RecordList
      eyebrow="Customers"
      title="Managers and notes"
      description="KYC state, the Blinks account manager, sending caps, and postpaid credit."
      columns={['Organisation', 'KYC', 'Manager', 'TPS', 'Daily cap', 'Notes']}
      rows={items.map((row) => [
        String(row.name),
        String(row.kyc),
        String(row.manager),
        String(row.tps),
        String(row.dailyCap),
        String(row.notes),
      ])}
    />
  );
}
