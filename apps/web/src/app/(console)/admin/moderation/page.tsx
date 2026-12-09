import { Card, DataTable, EmptyState, PageHeader } from '@/components/ui';
import { api } from '@/lib/api';
import { moderateAction } from '@/lib/work-actions';

export const metadata = { title: 'Moderation' };

export default async function ModerationPage() {
  const response = await api('/api/v1/admin/moderation');
  const items = response.ok
    ? ((await response.json()) as { items: Array<Record<string, string | number>> }).items
    : [];
  return (
    <>
      <PageHeader
        eyebrow="Messaging operations"
        title="Campaign approval"
        description="Marketing campaigns wait here when the moderate_marketing flag is on."
      />
      {items.length === 0 ? (
        <EmptyState title="Queue is clear" body="No campaign is waiting for a decision." />
      ) : (
        <Card>
          <DataTable
            columns={['Tenant', 'Campaign', 'Sender', 'Decision']}
            rows={items.map((row) => [
              String(row.tenant),
              String(row.name),
              String(row.senderId),
              <form key={String(row.id)} action={moderateAction} className="flex gap-2">
                <input type="hidden" name="id" value={String(row.id)} />
                <button name="decision" value="approved" className="text-sm underline">
                  Approve
                </button>
                <button name="decision" value="rejected" className="text-sm text-red-800 underline">
                  Reject
                </button>
              </form>,
            ])}
          />
        </Card>
      )}
    </>
  );
}
