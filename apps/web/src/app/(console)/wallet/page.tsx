import { ActionForm } from '@/components/action-form';
import { Card, DataTable, PageHeader } from '@/components/ui';
import { topUpAction } from '@/lib/actions';
import { api } from '@/lib/api';
import { buyBundleAction } from '@/lib/work-actions';
import { requireSession } from '@/lib/session';
import type { WalletView } from '@/lib/types';

export const metadata = { title: 'Wallet and billing' };

export default async function WalletPage() {
  const session = await requireSession();
  const [walletResponse, txResponse, invoiceResponse] = await Promise.all([
    api('/api/v1/wallet'),
    api('/api/v1/wallet/transactions'),
    api('/api/v1/wallet/invoices'),
  ]);
  const wallet = walletResponse.ok
    ? ((await walletResponse.json()) as WalletView & { lowBalanceFormatted?: string })
    : null;
  const transactions = txResponse.ok
    ? ((await txResponse.json()) as { items: Array<Record<string, string>> }).items
    : [];
  const invoices = invoiceResponse.ok
    ? ((await invoiceResponse.json()) as { items: Array<Record<string, string>> }).items
    : [];
  const creditsResponse = await api('/api/v1/credits');
  const credits = creditsResponse.ok
    ? ((await creditsResponse.json()) as {
        nonExpiry: number;
        expiry: number;
        bundles: Array<{
          id: string;
          name: string;
          price: string;
          smsCredits: number;
          kind: string;
        }>;
      })
    : { nonExpiry: 0, expiry: 0, bundles: [] };

  return (
    <>
      <PageHeader
        eyebrow="Billing"
        title="Wallet"
        description={`${wallet?.availableFormatted ?? '—'} available. ${wallet?.reservedFormatted ?? '—'} reserved. Low-balance alert at ${wallet?.lowBalanceFormatted ?? '—'}.`}
      />
      <Card className="mb-4 p-4">
        <h2 className="text-sm font-semibold">SMS credits</h2>
        <p className="mt-1 text-sm text-slate-600">
          Non-expiry {credits.nonExpiry}. Expiry {credits.expiry}. Buying a bundle takes the price
          from the GHS wallet.
        </p>
        <ul className="mt-3 space-y-2">
          {credits.bundles.map((bundle) => (
            <li
              key={bundle.id}
              className="flex flex-wrap items-center justify-between gap-2 text-sm"
            >
              <span>
                {bundle.name} · {bundle.price}
              </span>
              <form action={buyBundleAction}>
                <input type="hidden" name="bundleId" value={bundle.id} />
                <button
                  type="submit"
                  className="h-9 rounded-md bg-ink-900 px-3 text-sm font-medium text-white"
                >
                  Buy
                </button>
              </form>
            </li>
          ))}
        </ul>
      </Card>
      <div className="grid gap-6 lg:grid-cols-[320px_minmax(0,1fr)]">
        <Card className="p-4">
          <h2 className="text-sm font-semibold">Top up</h2>
          <p className="mt-1 text-xs leading-5 text-slate-500">
            Paystack and Hubtel open a hosted checkout when credentials are set. Otherwise this
            completes a sandbox payment. Returning to this page does not credit the wallet.
          </p>
          <div className="mt-4">
            <ActionForm action={topUpAction} submitLabel="Add credit">
              <label className="block text-sm">
                <span className="mb-1.5 block font-medium">Amount (GHS)</span>
                <input
                  name="amount"
                  required
                  defaultValue="20.00"
                  className="h-10 w-full rounded-md border border-line px-3 text-sm"
                />
              </label>
              <label className="block text-sm">
                <span className="mb-1.5 block font-medium">Provider</span>
                <select
                  name="provider"
                  className="h-10 w-full rounded-md border border-line bg-white px-3 text-sm"
                  defaultValue="paystack"
                >
                  <option value="paystack">Paystack</option>
                  <option value="hubtel">Hubtel checkout</option>
                  <option value="mock">Sandbox only</option>
                </select>
              </label>
              <label className="block text-sm">
                <span className="mb-1.5 block font-medium">Promotion code</span>
                <input
                  name="promoCode"
                  placeholder="WELCOME100"
                  className="h-10 w-full rounded-md border border-line px-3 text-sm"
                />
              </label>
              <input type="hidden" name="email" value={session.user.email} />
            </ActionForm>
          </div>
        </Card>
        <div className="space-y-4">
          <Card>
            <h2 className="border-b border-line px-4 py-3 text-sm font-semibold">Ledger</h2>
            <DataTable
              columns={['When', 'Kind', 'Direction', 'Amount']}
              rows={transactions.map((row) => [
                when(row.at),
                row.kind,
                row.direction,
                row.amountFormatted,
              ])}
            />
          </Card>
          <Card>
            <h2 className="border-b border-line px-4 py-3 text-sm font-semibold">Receipts</h2>
            <DataTable
              columns={['Number', 'Description', 'Amount']}
              rows={invoices.map((row) => [row.number, row.description, row.amountFormatted])}
            />
          </Card>
        </div>
      </div>
    </>
  );
}

function when(value: string): string {
  const date = new Date(value);
  if (Number.isNaN(date.getTime())) return value;
  return date.toLocaleString('en-GB', { hour12: false });
}
