import { SendComposer } from '@/components/send-composer';
import { PageHeader, SampleNotice } from '@/components/ui';

export const metadata = { title: 'Send SMS' };

export default function SendPage() {
  return (
    <>
      <PageHeader
        eyebrow="Send SMS"
        title="Compose a message"
        description="Check encoding and segment count before a send. Dispatch, wallet reservation, and delivery receipts arrive with the messaging phase."
      />
      <SampleNotice>
        The composer does not submit. No SMS is sent and no wallet is charged.
      </SampleNotice>
      <SendComposer />
    </>
  );
}
