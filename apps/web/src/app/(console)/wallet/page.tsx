import { api } from '@/lib/api';
import type { WalletView } from '@/lib/types';
import { Card, PageHeader } from '@/components/ui';

export const metadata = { title: 'Wallet & billing' };

export default async function WalletPage() {
  const response = await api('/api/v1/wallet');
  if (!response.ok) {
    return (
      <>
        <PageHeader
          eyebrow="Wallet & billing"
          title="Wallet"
          description="You do not have access to the wallet for this role."
        />
      </>
    );
  }
  const wallet = (await response.json()) as WalletView;
  return (
    <>
      <PageHeader
        eyebrow="Wallet & billing"
        title="Wallet"
        description="Customer funds stay separate from what Blinks has prepaid upstream and from platform revenue. Deposits and charges are phase 2."
      />
      <div className="grid gap-4 md:grid-cols-3">
        <Card className="px-5 py-5 md:col-span-1">
          <p className="text-xs font-medium uppercase tracking-wide text-slate-500">Available</p>
          <p className="mt-2 font-mono text-3xl text-ink-950">{wallet.availableFormatted}</p>
          <p className="mt-2 text-sm text-slate-600">Status: {wallet.status}</p>
        </Card>
        <Card className="px-5 py-5">
          <p className="text-xs font-medium uppercase tracking-wide text-slate-500">Reserved</p>
          <p className="mt-2 font-mono text-3xl text-ink-950">{wallet.reservedFormatted}</p>
          <p className="mt-2 text-sm text-slate-600">
            Held for in-flight sends. Not a final charge.
          </p>
        </Card>
        <Card className="px-5 py-5">
          <p className="text-xs font-medium uppercase tracking-wide text-slate-500">Currency</p>
          <p className="mt-2 font-mono text-3xl text-ink-950">{wallet.currency.trim()}</p>
          <p className="mt-2 text-sm text-slate-600">Minor unit: pesewa. 100 pesewas = 1 GHS.</p>
        </Card>
      </div>
      <Card className="mt-4 px-5 py-5">
        <h2 className="text-sm font-semibold text-ink-950">Three financial records</h2>
        <ul className="mt-3 space-y-2 text-sm leading-6 text-slate-700">
          <li>Customer wallet — the balance on this page. This is yours.</li>
          <li>
            Provider account — what Blinks IT Solution has prepaid or owes Hubtel and, later,
            Advest. Hidden from tenants.
          </li>
          <li>
            Platform revenue — the margin between wholesale and retail. Posted to the platform
            ledger, not to this wallet.
          </li>
        </ul>
        <p className="mt-4 text-sm text-slate-600">{wallet.ledgerNote}</p>
        <p className="mt-2 text-sm text-slate-600">
          Mobile Money and card deposits are not connected. A browser return from a payment page
          will never credit this wallet.
        </p>
      </Card>
    </>
  );
}
