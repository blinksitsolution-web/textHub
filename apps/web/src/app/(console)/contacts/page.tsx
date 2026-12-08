import { sampleContacts } from '@/lib/sample';
import { Card, DataTable, PageHeader, SampleNotice } from '@/components/ui';

export const metadata = { title: 'Contacts' };

export default function ContactsPage() {
  return (
    <>
      <PageHeader
        eyebrow="Contacts"
        title="Contacts"
        description="Groups, CSV import, duplicates, and the suppression list will be managed here."
      />
      <SampleNotice>Contact groups below are examples. Import is not available yet.</SampleNotice>
      <Card>
        <DataTable
          columns={['Group', 'Numbers', 'Updated']}
          rows={sampleContacts.map((row) => [row.name, row.count, row.updated])}
        />
      </Card>
    </>
  );
}
