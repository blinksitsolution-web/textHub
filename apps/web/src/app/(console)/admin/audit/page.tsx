import { api } from '@/lib/api';
import { requireSession } from '@/lib/session';
import type { AuditItem } from '@/lib/types';
import { Card, DataTable, PageHeader } from '@/components/ui';

export const metadata = { title: 'Audit' };

export default async function AdminAuditPage() {
  const session = await requireSession();
  if (session.tenant.type !== 'platform') {
    return (
      <PageHeader title="Audit" description="This area is for Blinks IT Solution administrators." />
    );
  }
  const response = await api('/api/v1/audit');
  const body = response.ok ? ((await response.json()) as { items: AuditItem[] }) : { items: [] };
  return (
    <>
      <PageHeader
        eyebrow="Platform"
        title="Audit"
        description="Security-relevant actions across organisations. Passwords and tokens are not written here."
      />
      <Card>
        <DataTable
          columns={['When', 'Action', 'Actor', 'Organisation']}
          rows={body.items.map((item) => [
            new Date(item.createdAt).toLocaleString('en-GB', { hour12: false }),
            item.action,
            item.actorEmail ?? '—',
            item.targetTenantName ?? '—',
          ])}
        />
      </Card>
    </>
  );
}
