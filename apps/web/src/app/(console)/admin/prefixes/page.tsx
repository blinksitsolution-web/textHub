import { RecordList } from '@/components/record-list';
import { api } from '@/lib/api';

export const metadata = { title: 'Prefixes' };

export default async function PrefixesPage() {
  const response = await api('/api/v1/admin/routing');
  const prefixes = response.ok
    ? (
        (await response.json()) as {
          prefixes: Array<{ prefix: string; network: string; mcc: string; mnc: string }>;
        }
      ).prefixes
    : [];
  return (
    <RecordList
      eyebrow="Routing"
      title="Number prefixes"
      description="Ghana prefixes with MCC and MNC. This is the operator table, not a live HLR lookup."
      columns={['Prefix', 'Network', 'MCC', 'MNC']}
      rows={prefixes.map((row) => [row.prefix, row.network, row.mcc, row.mnc])}
    />
  );
}
