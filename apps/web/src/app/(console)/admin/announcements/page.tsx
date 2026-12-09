import { RecordList } from '@/components/record-list';
import { api } from '@/lib/api';

export const metadata = { title: 'Announcements' };

export default async function AnnouncementsPage() {
  const response = await api('/api/v1/admin/announcements');
  const items = response.ok
    ? ((await response.json()) as Array<{ title: string; audience: string; body: string }>)
    : [];
  return (
    <RecordList
      eyebrow="Support"
      title="Announcements"
      description="Broadcast notices stored for every tenant, a reseller audience, or direct customers. Create another with POST /api/v1/admin/announcements."
      columns={['Title', 'Audience', 'Body']}
      rows={items.map((row) => [row.title, row.audience, row.body])}
    />
  );
}
