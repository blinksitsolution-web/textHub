import { RecordList } from '@/components/record-list';
import { api } from '@/lib/api';

export const metadata = { title: 'Promotions' };

export default async function PromotionsPage() {
  const response = await api('/api/v1/admin/finance');
  const items = response.ok
    ? (
        (await response.json()) as {
          promotions: Array<{
            code: string;
            bonus: string;
            redeemed: number;
            active: boolean;
            note: string;
          }>;
        }
      ).promotions
    : [];
  return (
    <RecordList
      eyebrow="Finance"
      title="Promotions and bonus credit"
      description="Customers enter a code on the wallet top-up. A valid code adds the bonus once the payment is confirmed, once per organisation."
      columns={['Code', 'Bonus', 'Redeemed', 'Note']}
      rows={items.map((row) => [row.code, row.bonus, String(row.redeemed), row.note])}
    />
  );
}
