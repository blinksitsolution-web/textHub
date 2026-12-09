import { notFound } from 'next/navigation';
import { ActionForm } from '@/components/action-form';
import { Card, DataTable, PageHeader } from '@/components/ui';
import { transferCreditAction } from '@/lib/actions';
import { api } from '@/lib/api';
import { requireSession } from '@/lib/session';

const titles: Record<string, string> = {
  transfers: 'Credit transfers',
  prices: 'Price plans',
  margins: 'Usage and margins',
  branding: 'Branding',
};

export function generateStaticParams() {
  return Object.keys(titles).map((topic) => ({ topic }));
}

export async function generateMetadata({ params }: { params: Promise<{ topic: string }> }) {
  const topic = titles[(await params).topic];
  return { title: topic ?? 'Reseller' };
}

export default async function ResellerTopicPage({
  params,
}: {
  params: Promise<{ topic: string }>;
}) {
  const session = await requireSession();
  const topic = (await params).topic;
  if (!titles[topic] || session.tenant.type !== 'reseller') notFound();

  if (topic === 'transfers') {
    const [childrenResponse, transferResponse] = await Promise.all([
      api('/api/v1/reseller/children'),
      api('/api/v1/reseller/transfers'),
    ]);
    const children = childrenResponse.ok
      ? ((await childrenResponse.json()) as { items: Array<{ id: string; name: string }> }).items
      : [];
    const transfers = transferResponse.ok
      ? (
          (await transferResponse.json()) as {
            items: Array<{ childTenantId: string; amountFormatted: string; reason: string }>;
          }
        ).items
      : [];
    return (
      <>
        <PageHeader
          eyebrow="Reseller"
          title="Credit transfers"
          description="Moves available balance from your wallet to a child wallet. Both sides are ledger entries."
        />
        <Card className="mb-4 max-w-lg p-4">
          <ActionForm action={transferCreditAction} submitLabel="Transfer">
            <label className="block text-sm">
              <span className="mb-1.5 block font-medium">Child</span>
              <select
                name="childTenantId"
                className="h-10 w-full rounded-md border border-line bg-white px-3 text-sm"
              >
                {children.map((child) => (
                  <option key={child.id} value={child.id}>
                    {child.name}
                  </option>
                ))}
              </select>
            </label>
            <label className="block text-sm">
              <span className="mb-1.5 block font-medium">Amount (GHS)</span>
              <input
                name="amount"
                required
                defaultValue="10.00"
                className="h-10 w-full rounded-md border border-line px-3 text-sm"
              />
            </label>
            <label className="block text-sm">
              <span className="mb-1.5 block font-medium">Reason</span>
              <input
                name="reason"
                required
                className="h-10 w-full rounded-md border border-line px-3 text-sm"
              />
            </label>
          </ActionForm>
        </Card>
        <Card>
          <DataTable
            columns={['Child', 'Amount', 'Reason']}
            rows={transfers.map((row) => [row.childTenantId, row.amountFormatted, row.reason])}
          />
        </Card>
      </>
    );
  }

  if (topic === 'prices') {
    const response = await api('/api/v1/pricing/plans');
    const plans = response.ok
      ? (
          (await response.json()) as {
            items: Array<{
              name: string;
              rates: Array<{ network: string; encoding: string; formatted: string }>;
            }>;
          }
        ).items
      : [];
    return (
      <>
        <PageHeader
          eyebrow="Reseller"
          title="Price plans"
          description="Your buy rate is the platform retail plan. Child plans you own must stay at or above that buy rate."
        />
        {plans.map((plan) => (
          <Card key={plan.name} className="mb-4">
            <h2 className="border-b border-line px-4 py-3 text-sm font-semibold">{plan.name}</h2>
            <DataTable
              columns={['Network', 'Encoding', 'Per segment']}
              rows={plan.rates.map((rate) => [rate.network, rate.encoding, rate.formatted])}
            />
          </Card>
        ))}
      </>
    );
  }

  if (topic === 'margins') {
    const response = await api('/api/v1/reseller/margins');
    const items = response.ok
      ? ((await response.json()) as { items: Array<{ name: string; marginFormatted: string }> })
          .items
      : [];
    return (
      <>
        <PageHeader
          eyebrow="Reseller"
          title="Usage and margins"
          description="Margin is the child retail price minus your buy rate, recognised when a message is delivered."
        />
        <Card>
          <DataTable
            columns={['Child', 'Margin']}
            rows={items.map((item) => [item.name, item.marginFormatted])}
          />
        </Card>
      </>
    );
  }

  const branding = await api('/api/v1/reseller/branding');
  const brand = branding.ok
    ? ((await branding.json()) as {
        displayName?: string;
        primaryColor?: string;
        customDomain?: string | null;
      })
    : {};
  return (
    <>
      <PageHeader
        eyebrow="Reseller"
        title="Branding"
        description="Logo URL, colour, and the custom domain you want pointed at TextHub. The domain itself is configured in DNS, not by this form."
      />
      <Card className="max-w-lg p-4 text-sm">
        <p>Display name: {brand.displayName ?? session.tenant.name}</p>
        <p className="mt-2">Colour: {brand.primaryColor ?? '#102033'}</p>
        <p className="mt-2">Custom domain: {brand.customDomain ?? 'Not set'}</p>
      </Card>
    </>
  );
}
