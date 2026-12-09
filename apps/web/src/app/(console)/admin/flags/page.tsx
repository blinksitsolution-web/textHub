import { RecordList } from '@/components/record-list';
import { api } from '@/lib/api';

export const metadata = { title: 'Feature flags' };

export default async function FlagsPage() {
  const response = await api('/api/v1/admin/flags');
  const flags = response.ok
    ? ((await response.json()) as Array<{ key: string; enabled: boolean; note: string }>)
    : [];
  return (
    <RecordList
      eyebrow="System"
      title="Feature flags"
      description="moderate_marketing holds marketing campaigns for approval. Toggle with PUT /api/v1/admin/system/flags/:key."
      columns={['Flag', 'State', 'Note']}
      rows={flags.map((flag) => [flag.key, flag.enabled ? 'on' : 'off', flag.note])}
    />
  );
}
