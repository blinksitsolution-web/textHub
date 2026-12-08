import { sampleCampaigns } from '@/lib/sample';
import { Card, DataTable, PageHeader, SampleNotice, StatusBadge } from '@/components/ui';

export const metadata = { title: 'Campaigns' };

export default function CampaignsPage() {
  return (
    <>
      <PageHeader
        eyebrow="Campaigns"
        title="Campaigns"
        description="Bulk sends, schedules, and cancellation will live here. The rows below show the table you will use."
      />
      <SampleNotice>
        These campaigns are placeholders. They are not stored and were not submitted to a network.
      </SampleNotice>
      <Card>
        <DataTable
          columns={['Campaign', 'Status', 'Recipients', 'Sender ID', 'When']}
          rows={sampleCampaigns.map((row) => [
            row.name,
            <StatusBadge key={row.name} status={row.status} />,
            row.recipients,
            row.sender,
            row.when,
          ])}
        />
      </Card>
    </>
  );
}
