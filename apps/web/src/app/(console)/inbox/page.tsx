import { Card, DataTable, PageHeader } from '@/components/ui';
import { api } from '@/lib/api';

export const metadata = { title: 'Inbox' };

export default async function InboxPage() {
  const response = await api('/api/v1/inbox');
  const items = response.ok
    ? (
        (await response.json()) as {
          items: Array<{ from: string; to: string; body: string; optedOut: boolean }>;
        }
      ).items
    : [];
  return (
    <>
      <PageHeader
        eyebrow="Messages"
        title="Inbox"
        description="Inbound replies. A body of STOP, STOPALL, UNSUBSCRIBE, CANCEL, or QUIT adds the number to the suppression list."
      />
      <Card>
        <DataTable
          columns={['From', 'To', 'Message', 'Opt-out']}
          rows={items.map((item) => [item.from, item.to, item.body, item.optedOut ? 'Yes' : 'No'])}
        />
      </Card>
    </>
  );
}
