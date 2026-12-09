import { Card, DataTable, EmptyState, PageHeader, StatusBadge } from '@/components/ui';
import { api } from '@/lib/api';

export const metadata = { title: 'Campaigns' };

export default async function CampaignsPage() {
  const response = await api('/api/v1/campaigns');
  const items = response.ok
    ? ((await response.json()) as { items: Array<Record<string, string | number | null>> }).items
    : [];
  return (
    <>
      <PageHeader
        eyebrow="Messages"
        title="Campaigns"
        description="Scheduled rows wait for the worker. Completed rows have already been billed."
      />
      {items.length === 0 ? (
        <EmptyState title="No campaigns" body="Send a message to create the first one." />
      ) : (
        <Card>
          <DataTable
            columns={['Name', 'Status', 'Sender', 'Recipients', 'When']}
            rows={items.map((item) => [
              <a key={String(item.id)} className="underline" href={`/campaigns/${item.id}`}>
                {String(item.name)}
              </a>,
              <StatusBadge key={String(item.id)} status={String(item.status)} />,
              String(item.senderId),
              String(item.recipients),
              when(String(item.scheduleAt ?? item.createdAt)),
            ])}
          />
        </Card>
      )}
    </>
  );
}

function when(value: string): string {
  const date = new Date(value);
  if (Number.isNaN(date.getTime())) return value;
  return date.toLocaleString('en-GB', { hour12: false });
}
