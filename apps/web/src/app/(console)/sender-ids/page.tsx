import { EmptyState, PageHeader } from '@/components/ui';

export const metadata = { title: 'Sender IDs' };

export default function SenderIdsPage() {
  return (
    <>
      <PageHeader
        eyebrow="Sender IDs"
        title="Sender IDs"
        description="Alphanumeric sender IDs need approval before they can be used on a campaign."
      />
      <EmptyState
        title="No sender IDs yet"
        body="The approval queue is part of the messaging phase. Until then, nothing on this page is registered with a network, and no sender ID can be selected for a live send."
      />
    </>
  );
}
