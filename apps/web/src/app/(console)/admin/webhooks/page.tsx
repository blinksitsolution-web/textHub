import { RecordList } from '@/components/record-list';
import { api } from '@/lib/api';

export const metadata = { title: 'Webhook monitor' };

export default async function WebhooksPage() {
  const response = await api('/api/v1/admin/webhooks');
  const items = response.ok
    ? (
        (await response.json()) as {
          items: Array<{
            url: string;
            event: string;
            status: string;
            attempts: number;
            error: string | null;
          }>;
        }
      ).items
    : [];
  return (
    <RecordList
      eyebrow="System"
      title="Webhook deliveries"
      description="Each customer endpoint retry is listed with the last error. The worker keeps trying pending rows."
      columns={['URL', 'Event', 'Status', 'Attempts', 'Error']}
      rows={items.map((row) => [
        row.url,
        row.event,
        row.status,
        String(row.attempts),
        row.error ?? '—',
      ])}
    />
  );
}
