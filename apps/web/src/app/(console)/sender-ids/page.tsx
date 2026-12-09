import { ActionForm } from '@/components/action-form';
import { Card, DataTable, PageHeader, StatusBadge } from '@/components/ui';
import { requestSenderAction } from '@/lib/actions';
import { api } from '@/lib/api';

export const metadata = { title: 'Sender IDs' };

export default async function SenderIdsPage() {
  const response = await api('/api/v1/sender-ids');
  const items = response.ok
    ? (
        (await response.json()) as {
          items: Array<{ id: string; value: string; status: string; purpose: string }>;
        }
      ).items
    : [];
  return (
    <>
      <PageHeader
        eyebrow="Compliance"
        title="Sender IDs"
        description="Request a sender. A platform administrator approves it before it can be used."
      />
      <div className="grid gap-6 lg:grid-cols-[320px_minmax(0,1fr)]">
        <Card className="p-4">
          <ActionForm action={requestSenderAction} submitLabel="Submit request">
            <label className="block text-sm">
              <span className="mb-1.5 block font-medium">Sender ID</span>
              <input
                name="value"
                required
                maxLength={11}
                className="h-10 w-full rounded-md border border-line px-3 text-sm"
              />
            </label>
            <label className="block text-sm">
              <span className="mb-1.5 block font-medium">Purpose</span>
              <textarea
                name="purpose"
                required
                rows={3}
                className="w-full rounded-md border border-line px-3 py-2 text-sm"
              />
            </label>
            <label className="block text-sm">
              <span className="mb-1.5 block font-medium">Supporting document</span>
              <input type="file" name="document" className="text-sm" />
            </label>
          </ActionForm>
        </Card>
        <Card>
          <DataTable
            columns={['Sender', 'Status', 'Purpose']}
            rows={items.map((item) => [
              item.value,
              <StatusBadge key={item.id} status={item.status} />,
              item.purpose,
            ])}
          />
        </Card>
      </div>
    </>
  );
}
