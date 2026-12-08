import { createChildAction } from '@/lib/actions';
import { api } from '@/lib/api';
import { requireSession } from '@/lib/session';
import type { ChildAccount } from '@/lib/types';
import { ActionForm } from '@/components/action-form';
import { Card, DataTable, Field, PageHeader, StatusBadge } from '@/components/ui';

export const metadata = { title: 'Child accounts' };

export default async function ChildrenPage() {
  const session = await requireSession();
  if (session.tenant.type !== 'reseller') {
    return (
      <PageHeader
        title="Child accounts"
        description="Child customers are created by reseller organisations. This workspace is not a reseller."
      />
    );
  }
  const response = await api('/api/v1/reseller/children');
  const body = response.ok ? ((await response.json()) as { items: ChildAccount[] }) : { items: [] };
  const canCreate =
    session.tenant.status === 'active' && session.permissions.includes('children:create');

  return (
    <>
      <PageHeader
        eyebrow="Reseller"
        title="Child accounts"
        description="Each child has its own organisation, owner, and GHS wallet. Credit transfers and retail price plans come later."
      />
      <div className="grid gap-4 lg:grid-cols-[minmax(0,1fr)_320px]">
        <Card>
          {body.items.length === 0 ? (
            <p className="px-5 py-8 text-sm text-slate-600">No child customers yet.</p>
          ) : (
            <DataTable
              columns={['Customer', 'Owner', 'Status', 'Created']}
              rows={body.items.map((child) => [
                <span key={child.id}>
                  <span className="block font-medium text-ink-950">{child.name}</span>
                  <span className="font-mono text-xs text-slate-500">{child.slug}</span>
                </span>,
                child.owner ? (
                  <span key={`${child.id}-owner`}>
                    <span className="block">{child.owner.fullName}</span>
                    <span className="text-slate-500">{child.owner.email}</span>
                  </span>
                ) : (
                  '—'
                ),
                <StatusBadge key={`${child.id}-status`} status={child.status} />,
                new Date(child.createdAt).toLocaleDateString('en-GB'),
              ])}
            />
          )}
        </Card>
        <Card className="h-fit p-5">
          <h2 className="text-sm font-semibold text-ink-950">New child customer</h2>
          {canCreate ? (
            <div className="mt-4">
              <ActionForm action={createChildAction} submitLabel="Create child">
                <Field label="Organisation name" name="organisationName" required />
                <Field label="Owner name" name="ownerFullName" required />
                <Field label="Owner email" name="ownerEmail" type="email" required />
                <Field label="Owner phone" name="ownerPhone" type="tel" />
                <Field
                  label="Temporary password"
                  name="ownerPassword"
                  type="password"
                  autoComplete="new-password"
                  required
                />
              </ActionForm>
            </div>
          ) : (
            <p className="mt-3 text-sm leading-6 text-slate-600">
              Child accounts can be created after Blinks IT Solution approves this reseller.
            </p>
          )}
        </Card>
      </div>
    </>
  );
}
