import { api } from '@/lib/api';
import { requireSession } from '@/lib/session';
import type { AuditItem, WalletView } from '@/lib/types';
import { Card, PageHeader, SampleNotice, StatusBadge } from '@/components/ui';

export const metadata = { title: 'Overview' };

export default async function DashboardPage() {
  const session = await requireSession();
  const [walletResponse, auditResponse] = await Promise.all([
    api('/api/v1/wallet'),
    api('/api/v1/audit'),
  ]);
  const wallet = walletResponse.ok ? ((await walletResponse.json()) as WalletView) : null;
  const audit = auditResponse.ok
    ? ((await auditResponse.json()) as { items: AuditItem[] })
    : { items: [] };

  return (
    <>
      <PageHeader
        eyebrow="Overview"
        title={`Good to see you, ${session.user.fullName.split(' ')[0]}`}
        description="Wallet figures are live opening balances. Message volume is sample data until sending is switched on."
      />
      <div className="grid gap-4 sm:grid-cols-2 xl:grid-cols-4">
        <Kpi
          label="Available balance"
          value={wallet?.availableFormatted ?? '—'}
          detail="Customer wallet · GHS"
          live
        />
        <Kpi
          label="Reserved"
          value={wallet?.reservedFormatted ?? '—'}
          detail="Holds, not final charges"
          live
        />
        <Kpi label="Messages (30 days)" value="12,480" detail="Sample" />
        <Kpi label="Delivery mix" value="92% delivered" detail="Sample" />
      </div>
      <SampleNotice>
        The message counts and delivery mix are illustrations, not traffic from your organisation.
      </SampleNotice>
      <Card>
        <div className="border-b border-line px-4 py-3">
          <h2 className="text-sm font-semibold text-ink-950">Recent security activity</h2>
        </div>
        {audit.items.length === 0 ? (
          <p className="px-4 py-8 text-sm text-slate-600">
            No audit events for this organisation yet.
          </p>
        ) : (
          <ul className="divide-y divide-line">
            {audit.items.slice(0, 8).map((item) => (
              <li
                key={item.id}
                className="flex flex-wrap items-center justify-between gap-3 px-4 py-3 text-sm"
              >
                <div>
                  <p className="font-medium text-ink-950">{item.action}</p>
                  <p className="text-slate-500">
                    {item.actorName ?? item.actorEmail ?? 'System'}
                    {item.targetTenantName ? ` · ${item.targetTenantName}` : ''}
                  </p>
                </div>
                <time className="font-mono text-xs text-slate-500" dateTime={item.createdAt}>
                  {new Date(item.createdAt).toLocaleString('en-GB', { hour12: false })}
                </time>
              </li>
            ))}
          </ul>
        )}
      </Card>
      {wallet ? <p className="mt-4 text-xs leading-5 text-slate-500">{wallet.ledgerNote}</p> : null}
      <p className="sr-only">
        Organisation status <StatusBadge status={session.tenant.status} />
      </p>
    </>
  );
}

function Kpi({
  label,
  value,
  detail,
  live = false,
}: {
  label: string;
  value: string;
  detail: string;
  live?: boolean;
}) {
  return (
    <Card className="px-4 py-4">
      <p className="text-xs font-medium uppercase tracking-wide text-slate-500">{label}</p>
      <p className="mt-2 font-mono text-2xl font-medium tracking-tight text-ink-950">{value}</p>
      <p className="mt-1 text-xs text-slate-500">{live ? detail : `${detail} · not live`}</p>
    </Card>
  );
}
