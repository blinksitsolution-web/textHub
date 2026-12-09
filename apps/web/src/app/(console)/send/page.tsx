import { SendComposer } from '@/components/send-composer';
import { PageHeader } from '@/components/ui';
import { api } from '@/lib/api';

export const metadata = { title: 'Send SMS' };

export default async function SendPage() {
  const response = await api('/api/v1/sender-ids');
  const senders = response.ok
    ? ((await response.json()) as { items: Array<{ value: string; status: string }> }).items
    : [];
  return (
    <>
      <PageHeader
        eyebrow="Messages"
        title="Send SMS"
        description="Quick send, a scheduled campaign, or a recurring one. Cost is reserved from the wallet and settled when delivery is known."
      />
      <SendComposer senders={senders} />
    </>
  );
}
