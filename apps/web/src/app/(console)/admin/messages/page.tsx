import { Card, DataTable, PageHeader } from '@/components/ui';
import { api } from '@/lib/api';

export const metadata = { title: 'All messages' };

export default async function AdminMessagesPage() {
  const response = await api('/api/v1/admin/messages');
  const items = response.ok
    ? ((await response.json()) as { items: Array<Record<string, string>> }).items
    : [];
  return (
    <>
      <PageHeader
        eyebrow="Messaging operations"
        title="All messages"
        description="Search is on the API with ?q= and ?status=. Ambiguous rows must not be sent through a second provider."
      />
      <Card>
        <DataTable
          columns={['Tenant', 'To', 'Sender', 'Status', 'Network']}
          rows={items.map((row) => [row.tenant, row.to, row.senderId, row.status, row.network])}
        />
      </Card>
    </>
  );
}
