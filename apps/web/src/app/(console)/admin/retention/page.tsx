import { Card, PageHeader } from '@/components/ui';
import { api } from '@/lib/api';

export const metadata = { title: 'Data retention' };

export default async function RetentionPage() {
  const response = await api('/api/v1/admin/retention');
  const days = response.ok ? ((await response.json()) as { days: number }).days : 365;
  return (
    <>
      <PageHeader
        eyebrow="System"
        title="Data retention"
        description="The worker deletes login history, delivered webhook logs, and mock mailbox rows older than this many days. Ledger entries, invoices, and messages are kept."
      />
      <Card className="p-4 text-sm">
        Current retention is {days} days. Change it with PUT /api/v1/admin/retention.
      </Card>
    </>
  );
}
