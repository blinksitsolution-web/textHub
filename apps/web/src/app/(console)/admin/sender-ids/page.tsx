import { Card, DataTable, PageHeader } from '@/components/ui';
import { api } from '@/lib/api';

export const metadata = { title: 'Sender registry' };

export default async function SenderRegistryPage() {
  const response = await api('/api/v1/admin/sender-registry');
  const items = response.ok
    ? (
        (await response.json()) as {
          items: Array<{ value: string; tenant: string; status: string; networks: string[] }>;
        }
      ).items
    : [];
  return (
    <>
      <PageHeader
        eyebrow="Sender IDs"
        title="Global registry"
        description="Approval state plus per-network registration. This is not a claim that a network has registered the sender."
      />
      <Card>
        <DataTable
          columns={['Sender', 'Tenant', 'Status', 'Networks']}
          rows={items.map((row) => [
            row.value,
            row.tenant,
            row.status,
            row.networks.join(', ') || '—',
          ])}
        />
      </Card>
    </>
  );
}
