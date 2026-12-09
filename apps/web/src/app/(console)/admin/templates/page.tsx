import { RecordList } from '@/components/record-list';
import { api } from '@/lib/api';

export const metadata = { title: 'Notification templates' };

export default async function TemplatesPage() {
  const response = await api('/api/v1/admin/templates');
  const items = response.ok
    ? ((await response.json()) as Array<{
        key: string;
        channel: string;
        subject: string;
        body: string;
      }>)
    : [];
  return (
    <RecordList
      eyebrow="Support"
      title="Email and SMS templates"
      description="Edit a template with PUT /api/v1/admin/templates/:key. Verification mail uses the verify-email template text as the operator copy; the live link is still generated at send time."
      columns={['Key', 'Channel', 'Subject', 'Body']}
      rows={items.map((row) => [row.key, row.channel, row.subject, row.body])}
    />
  );
}
