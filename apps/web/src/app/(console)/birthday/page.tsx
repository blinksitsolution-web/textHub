import { Card, PageHeader } from '@/components/ui';
import { api } from '@/lib/api';

export const metadata = { title: 'Birthday SMS' };

export default async function BirthdayPage() {
  const response = await api('/api/v1/contacts');
  const contacts = response.ok
    ? ((await response.json()) as { contacts: Array<{ name: string; phoneE164: string }> }).contacts
    : [];
  return (
    <>
      <PageHeader
        eyebrow="Birthday app"
        title="Anniversary and birthday SMS"
        description="Add a birthday on the Contacts page. The worker sends one message on that date from your approved sender, once a year, and bills it like any other SMS."
      />
      <Card className="p-4 text-sm">
        <p>
          {contacts.length} contacts are on file. Birthdays are stored with the contact and are not
          listed as a separate field in this view until the next send.
        </p>
        <a href="/contacts" className="mt-3 inline-block underline">
          Add a contact with a birthday
        </a>
      </Card>
    </>
  );
}
