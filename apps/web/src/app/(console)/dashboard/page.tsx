import { BarChart } from '@/components/charts';
import { Card, PageHeader } from '@/components/ui';
import { api } from '@/lib/api';
import { requireSession } from '@/lib/session';
import type { WalletView } from '@/lib/types';

export const metadata = { title: 'Overview' };

interface Summary {
  sent: number;
  delivered: number;
  deliveryRate: number;
  revenueFormatted: string;
  days: Array<{ label: string; sent: number; delivered: number }>;
}

export default async function DashboardPage() {
  const session = await requireSession();
  const [walletResponse, summaryResponse] = await Promise.all([
    api('/api/v1/wallet'),
    api('/api/v1/reports/summary'),
  ]);
  const wallet = walletResponse.ok ? ((await walletResponse.json()) as WalletView) : null;
  const summary = summaryResponse.ok
    ? ((await summaryResponse.json()) as Summary)
    : { sent: 0, delivered: 0, deliveryRate: 0, revenueFormatted: 'GHS 0.00', days: [] };

  return (
    <>
      <PageHeader
        eyebrow="Overview"
        title={`${session.tenant.name}`}
        description="Balances come from the ledger. Delivery counts are messages this organisation sent in the last 14 days."
      />
      <Onboarding />
      {!session.user.emailVerifiedAt ? (
        <p className="mb-4 rounded-md border border-amber-300 bg-amber-50 px-3 py-2 text-sm text-amber-950">
          Verify your email before sending SMS. Open Settings, or ask a platform admin to read the
          mailbox log.
        </p>
      ) : null}
      <div className="grid gap-4 sm:grid-cols-2 xl:grid-cols-4">
        <Kpi label="Available" value={wallet?.availableFormatted ?? '—'} detail="Customer wallet" />
        <Kpi
          label="Reserved"
          value={wallet?.reservedFormatted ?? '—'}
          detail="Holds, not final charges"
        />
        <Kpi
          label="Sent, 14 days"
          value={String(summary.sent)}
          detail={`${summary.delivered} delivered`}
        />
        <Kpi
          label="Delivery rate"
          value={`${summary.deliveryRate}%`}
          detail="Of terminal messages"
        />
      </div>
      <Card className="mt-4 p-4">
        <h2 className="text-sm font-semibold text-ink-950">Volume</h2>
        <p className="mb-2 text-xs text-slate-500">
          Ink bars are submitted. Gold bars are delivered.
        </p>
        {summary.days.length === 0 ? (
          <p className="py-8 text-sm text-slate-600">No messages in the last 14 days.</p>
        ) : (
          <BarChart points={summary.days} label="Messages by day" />
        )}
      </Card>
    </>
  );
}

async function Onboarding() {
  const response = await api('/api/v1/onboarding');
  const items = response.ok
    ? ((await response.json()) as { items: Array<{ key: string; label: string; done: boolean }> })
        .items
    : [];
  if (items.length === 0 || items.every((item) => item.done)) return null;
  return (
    <Card className="mb-4 p-4">
      <h2 className="text-sm font-semibold">Get started</h2>
      <ul className="mt-2 space-y-1 text-sm">
        {items.map((item) => (
          <li key={item.key}>
            {item.done ? 'Done' : 'To do'} · {item.label}
          </li>
        ))}
      </ul>
    </Card>
  );
}

function Kpi({ label, value, detail }: { label: string; value: string; detail: string }) {
  return (
    <Card className="px-4 py-4">
      <p className="text-xs font-medium uppercase tracking-wide text-slate-500">{label}</p>
      <p className="mt-2 font-mono text-2xl font-medium tracking-tight text-ink-950">{value}</p>
      <p className="mt-1 text-xs text-slate-500">{detail}</p>
    </Card>
  );
}
