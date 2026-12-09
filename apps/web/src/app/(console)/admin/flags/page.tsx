import { RecordList } from '@/components/record-list';
import { api } from '@/lib/api';
import { toggleFlagAction } from '@/lib/work-actions';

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
      rows={flags.map((flag) => [
        flag.key,
        flag.enabled ? 'on' : 'off',
        <form key={flag.key} action={toggleFlagAction}>
          <input type="hidden" name="key" value={flag.key} />
          <input type="hidden" name="enabled" value={flag.enabled ? 'false' : 'true'} />
          <button type="submit" className="text-sm underline">
            {flag.enabled ? 'Turn off' : 'Turn on'}
          </button>
        </form>,
      ])}
    />
  );
}
