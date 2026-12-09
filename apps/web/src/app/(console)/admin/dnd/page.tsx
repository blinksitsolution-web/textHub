import { RecordList } from '@/components/record-list';
import { api } from '@/lib/api';

export const metadata = { title: 'DND and opt-out' };

export default async function DndPage() {
  const response = await api('/api/v1/admin/dnd');
  const body = response.ok
    ? ((await response.json()) as {
        blacklist: Array<{ phoneE164: string; reason: string }>;
        suppressed: Array<{ phone: string; tenant: string; reason: string; source: string }>;
      })
    : { blacklist: [], suppressed: [] };
  return (
    <RecordList
      eyebrow="Messaging operations"
      title="DND and opt-out"
      description="The platform blacklist blocks a number for every tenant. Tenant STOP lists are shown underneath."
      columns={['Number', 'Scope', 'Reason']}
      rows={[
        ...body.blacklist.map((row) => [row.phoneE164, 'Platform', row.reason]),
        ...body.suppressed.map((row) => [row.phone, row.tenant, `${row.reason} (${row.source})`]),
      ]}
    />
  );
}
