import { notFound } from 'next/navigation';
import { requireSession } from '@/lib/session';
import { EmptyState, PageHeader } from '@/components/ui';

const topics: Record<string, { title: string; body: string }> = {
  transfers: {
    title: 'Credit transfers',
    body: 'Moving GHS from a reseller wallet to a child wallet will be a ledger transfer with an idempotency key, a reason, and an audit record. It is not available in this phase, and no balance can be moved from this screen.',
  },
  prices: {
    title: 'Price plans',
    body: 'Resellers will set retail prices for their child customers. Wholesale cost stays on the platform side. No rate card is stored here yet, and none should be inferred.',
  },
  margins: {
    title: 'Usage and margins',
    body: 'Margin is retail minus wholesale, recognised as platform or reseller revenue only after a send is billed. There is no usage to report yet.',
  },
  branding: {
    title: 'Branding',
    body: 'White-label branding is intentionally out of this phase. Child customers currently see TextHub, operated by Blinks IT Solution.',
  },
};

export function generateStaticParams() {
  return Object.keys(topics).map((topic) => ({ topic }));
}

export async function generateMetadata({ params }: { params: Promise<{ topic: string }> }) {
  const topic = topics[(await params).topic];
  return { title: topic?.title ?? 'Reseller' };
}

export default async function ResellerLaterPage({
  params,
}: {
  params: Promise<{ topic: string }>;
}) {
  const session = await requireSession();
  const topic = topics[(await params).topic];
  if (!topic) notFound();
  if (session.tenant.type !== 'reseller') {
    return (
      <PageHeader title={topic.title} description="This area is for reseller organisations." />
    );
  }
  return (
    <>
      <PageHeader
        eyebrow="Reseller · later phase"
        title={topic.title}
        description="Planned, not live."
      />
      <EmptyState title="Not in this phase" body={topic.body} />
    </>
  );
}
