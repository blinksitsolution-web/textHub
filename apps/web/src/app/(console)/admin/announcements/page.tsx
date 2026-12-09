import { ActionForm } from '@/components/action-form';
import { Card } from '@/components/ui';
import { RecordList } from '@/components/record-list';
import { api } from '@/lib/api';
import { announceAction } from '@/lib/work-actions';

export const metadata = { title: 'Announcements' };

export default async function AnnouncementsPage() {
  const response = await api('/api/v1/admin/announcements');
  const items = response.ok
    ? ((await response.json()) as Array<{ title: string; audience: string; body: string }>)
    : [];
  return (
    <>
      <Card className="mb-4 max-w-lg p-4">
        <ActionForm action={announceAction} submitLabel="Publish">
          <input
            name="title"
            required
            placeholder="Title"
            className="h-10 w-full rounded-md border border-line px-3 text-sm"
          />
          <textarea
            name="body"
            required
            rows={3}
            className="w-full rounded-md border border-line px-3 py-2 text-sm"
          />
          <select
            name="audience"
            className="h-10 w-full rounded-md border border-line bg-white px-3 text-sm"
          >
            <option value="all">All tenants</option>
            <option value="direct">Direct customers</option>
            <option value="reseller">Resellers</option>
          </select>
        </ActionForm>
      </Card>
      <RecordList
        eyebrow="Support"
        title="Announcements"
        description="Broadcast notices for every tenant, direct customers, or resellers."
        columns={['Title', 'Audience', 'Body']}
        rows={items.map((row) => [row.title, row.audience, row.body])}
      />
    </>
  );
}
