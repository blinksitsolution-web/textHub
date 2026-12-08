import { api } from '@/lib/api';
import { requireSession } from '@/lib/session';
import { Card, PageHeader, StatusBadge } from '@/components/ui';

interface FinanceView {
  note: string;
  providerAccounts: Array<{
    providerCode: string;
    displayName: string;
    status: string;
    currency: string;
    prepaid: string;
    payable: string;
    notes: string | null;
  }>;
  ledgerAccounts: Array<{ code: string; type: string; name: string; currency: string }>;
}

export const metadata = { title: 'Providers and revenue' };

export default async function AdminProvidersPage() {
  const session = await requireSession();
  if (session.tenant.type !== 'platform') {
    return (
      <PageHeader
        title="Providers"
        description="This area is for Blinks IT Solution administrators."
      />
    );
  }
  const response = await api('/api/v1/admin/finance');
  const finance = response.ok ? ((await response.json()) as FinanceView) : null;
  return (
    <>
      <PageHeader
        eyebrow="Platform"
        title="Providers and revenue"
        description="Upstream accounts and the platform ledger. No adapter is connected, and no money has moved."
      />
      {finance ? <p className="mb-4 text-sm text-slate-600">{finance.note}</p> : null}
      <div className="grid gap-4 md:grid-cols-2">
        {finance?.providerAccounts.map((account) => (
          <Card key={account.providerCode} className="p-5">
            <div className="flex items-center justify-between gap-3">
              <h2 className="text-base font-semibold text-ink-950">{account.displayName}</h2>
              <StatusBadge status={account.status} />
            </div>
            <dl className="mt-4 space-y-2 text-sm">
              <div className="flex justify-between">
                <dt className="text-slate-500">Prepaid cache</dt>
                <dd className="font-mono">{account.prepaid}</dd>
              </div>
              <div className="flex justify-between">
                <dt className="text-slate-500">Payable cache</dt>
                <dd className="font-mono">{account.payable}</dd>
              </div>
            </dl>
            {account.notes ? (
              <p className="mt-3 text-sm leading-6 text-slate-600">{account.notes}</p>
            ) : null}
          </Card>
        ))}
      </div>
      <Card className="mt-4">
        <div className="border-b border-line px-5 py-3">
          <h2 className="text-sm font-semibold">Platform and provider ledger accounts</h2>
        </div>
        <ul className="divide-y divide-line">
          {finance?.ledgerAccounts.map((account) => (
            <li
              key={account.code}
              className="flex flex-wrap items-center justify-between gap-2 px-5 py-3 text-sm"
            >
              <span>
                <span className="block font-medium text-ink-950">{account.name}</span>
                <span className="font-mono text-xs text-slate-500">{account.code}</span>
              </span>
              <span className="text-slate-500">{account.type.replaceAll('_', ' ')}</span>
            </li>
          ))}
        </ul>
      </Card>
    </>
  );
}
