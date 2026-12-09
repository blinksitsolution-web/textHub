import {
  approveTenantAction,
  impersonateTenantAction,
  reactivateTenantAction,
  suspendTenantAction,
} from '@/lib/actions';
import { api } from '@/lib/api';
import { requireSession } from '@/lib/session';
import type { TenantListItem } from '@/lib/types';
import { Card, DataTable, PageHeader, StatusBadge } from '@/components/ui';

export const metadata = { title: 'Tenants' };

export default async function AdminTenantsPage({
  searchParams,
}: {
  searchParams: Promise<{ notice?: string }>;
}) {
  const session = await requireSession();
  if (session.tenant.type !== 'platform') {
    return (
      <PageHeader
        title="Tenants"
        description="This area is for Blinks IT Solution administrators."
      />
    );
  }
  const notice = (await searchParams).notice;
  const response = await api('/api/v1/admin/tenants');
  const body = response.ok
    ? ((await response.json()) as { items: TenantListItem[]; total: number })
    : { items: [], total: 0 };

  return (
    <>
      <PageHeader
        eyebrow="Platform"
        title="Tenants"
        description="Approve new direct businesses and resellers, or suspend an organisation. The platform tenant itself cannot be suspended."
      />
      {notice ? (
        <p
          role="alert"
          className="mb-4 rounded-md border border-red-200 bg-red-50 px-3 py-2 text-sm text-red-800"
        >
          That action did not complete. Check the reason and try again.
        </p>
      ) : null}
      <Card>
        <DataTable
          columns={['Organisation', 'Type', 'Parent', 'Status', 'Created', 'Action']}
          rows={body.items.map((tenant) => [
            <span key={tenant.id}>
              <span className="block font-medium text-ink-950">{tenant.name}</span>
              <span className="font-mono text-xs text-slate-500">{tenant.slug}</span>
            </span>,
            <span key={`${tenant.id}-type`} className="capitalize">
              {tenant.type}
            </span>,
            tenant.parent?.name ?? '—',
            <StatusBadge key={`${tenant.id}-status`} status={tenant.status} />,
            new Date(tenant.createdAt).toLocaleDateString('en-GB'),
            <TenantActions key={`${tenant.id}-actions`} tenant={tenant} />,
          ])}
        />
      </Card>
      <p className="mt-3 text-xs text-slate-500">{body.total} organisations</p>
    </>
  );
}

function TenantActions({ tenant }: { tenant: TenantListItem }) {
  if (tenant.type === 'platform')
    return <span className="text-xs text-slate-500">Platform owner</span>;
  if (tenant.status === 'pending') {
    return (
      <form action={approveTenantAction}>
        <input type="hidden" name="id" value={tenant.id} />
        <button
          type="submit"
          className="h-9 rounded-md bg-ink-900 px-3 text-sm font-medium text-white"
        >
          Approve
        </button>
      </form>
    );
  }
  if (tenant.status === 'suspended') {
    return (
      <form action={reactivateTenantAction}>
        <input type="hidden" name="id" value={tenant.id} />
        <button
          type="submit"
          className="h-9 rounded-md border border-line px-3 text-sm font-medium"
        >
          Reactivate
        </button>
      </form>
    );
  }
  return (
    <div className="flex flex-wrap items-center gap-2">
      <form action={suspendTenantAction} className="flex flex-wrap items-center gap-2">
        <input type="hidden" name="id" value={tenant.id} />
        <label className="sr-only" htmlFor={`reason-${tenant.id}`}>
          Suspension reason for {tenant.name}
        </label>
        <input
          id={`reason-${tenant.id}`}
          name="reason"
          required
          minLength={3}
          placeholder="Reason"
          className="h-9 w-36 rounded-md border border-line px-2 text-sm"
        />
        <button
          type="submit"
          className="h-9 rounded-md border border-red-200 px-3 text-sm font-medium text-red-800"
        >
          Suspend
        </button>
      </form>
      <form action={impersonateTenantAction}>
        <input type="hidden" name="id" value={tenant.id} />
        <button
          type="submit"
          className="h-9 rounded-md border border-line px-3 text-sm font-medium"
        >
          Open as owner
        </button>
      </form>
    </div>
  );
}
