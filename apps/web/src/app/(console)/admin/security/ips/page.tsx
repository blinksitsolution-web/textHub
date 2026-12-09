import { RecordList } from '@/components/record-list';
import { api } from '@/lib/api';

export const metadata = { title: 'Operator IP allowlist' };

export default async function IpAllowPage() {
  const response = await api('/api/v1/admin/security');
  const ips = response.ok
    ? ((await response.json()) as { ips: Array<{ cidr: string; note: string }> }).ips
    : [];
  return (
    <RecordList
      eyebrow="Security"
      title="IP allowlist"
      description="An empty list does not restrict operator sign-in. After the first address is saved, only matching addresses can use /admin/login. Add one with POST /api/v1/admin/security/ips."
      columns={['Address', 'Note']}
      rows={ips.map((row) => [row.cidr, row.note])}
    />
  );
}
