import { Card, DataTable, PageHeader } from '@/components/ui';
import { api } from '@/lib/api';

export const metadata = { title: 'Campaign' };

export default async function CampaignDetailPage({ params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  const response = await api(`/api/v1/campaigns/${id}`);
  if (!response.ok) {
    return <PageHeader title="Campaign" description="This campaign is not in your organisation." />;
  }
  const campaign = (await response.json()) as {
    name: string;
    status: string;
    body: string;
    senderId: string;
    messages: Array<{ id: string; to: string; status: string; network: string }>;
  };
  return (
    <>
      <PageHeader
        eyebrow={campaign.senderId}
        title={campaign.name}
        description={`${campaign.status}. ${campaign.body}`}
      />
      {campaign.messages.length === 0 ? (
        <p className="text-sm text-slate-600">
          No recipients have been expanded yet. A scheduled or held campaign fills this list when it
          runs.
        </p>
      ) : (
        <Card>
          <DataTable
            columns={['Number', 'Network', 'Delivery']}
            rows={campaign.messages.map((message) => [message.to, message.network, message.status])}
          />
        </Card>
      )}
    </>
  );
}
