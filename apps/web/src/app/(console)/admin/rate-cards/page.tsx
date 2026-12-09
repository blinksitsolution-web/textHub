import { RecordList } from '@/components/record-list';
import { api } from '@/lib/api';

export const metadata = { title: 'Rate cards' };

export default async function RateCardsPage() {
  const response = await api('/api/v1/admin/rate-cards');
  const body = response.ok
    ? ((await response.json()) as {
        plans: Array<{ name: string; owner: string; rates: string[] }>;
        wholesale: Array<{ provider: string; network: string; encoding: string; price: string }>;
      })
    : { plans: [], wholesale: [] };
  return (
    <RecordList
      eyebrow="Finance"
      title="Rate cards and price plans"
      description="Wholesale is what Blinks pays the provider. Retail plans are what customers and reseller children pay."
      columns={['Plan or provider', 'Network', 'Detail']}
      rows={[
        ...body.plans.flatMap((plan) =>
          plan.rates.map((rate) => [`${plan.name} (${plan.owner})`, rate, 'retail']),
        ),
        ...body.wholesale.map((rate) => [
          rate.provider,
          rate.network,
          `${rate.encoding} ${rate.price}`,
        ]),
      ]}
    />
  );
}
