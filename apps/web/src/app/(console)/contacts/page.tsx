import { Card, DataTable, PageHeader } from '@/components/ui';
import { api } from '@/lib/api';

export const metadata = { title: 'Contacts' };

export default async function ContactsPage() {
  const response = await api('/api/v1/contacts');
  const data = response.ok
    ? ((await response.json()) as {
        contacts: Array<{ name: string; phoneE164: string }>;
        groups: Array<{ name: string; count: number }>;
      })
    : { contacts: [], groups: [] };
  return (
    <>
      <PageHeader
        eyebrow="Audience"
        title="Contacts"
        description="Import CSV or Excel from the API with columns phone and name. Extra columns become merge fields. STOP numbers are kept on the suppression list and are not shown here."
      />
      <div className="grid gap-4 lg:grid-cols-2">
        <Card>
          <h2 className="border-b border-line px-4 py-3 text-sm font-semibold">People</h2>
          <DataTable
            columns={['Name', 'Number']}
            rows={data.contacts.map((contact) => [contact.name || '—', contact.phoneE164])}
          />
        </Card>
        <Card>
          <h2 className="border-b border-line px-4 py-3 text-sm font-semibold">Groups</h2>
          <DataTable
            columns={['Group', 'Members']}
            rows={data.groups.map((group) => [group.name, String(group.count)])}
          />
        </Card>
      </div>
    </>
  );
}
