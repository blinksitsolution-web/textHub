import { ActionForm } from '@/components/action-form';
import { Card, DataTable, EmptyState, PageHeader } from '@/components/ui';
import { api } from '@/lib/api';
import {
  addContactAction,
  addGroupAction,
  deleteContactAction,
  deleteGroupAction,
  importContactsAction,
} from '@/lib/work-actions';

export const metadata = { title: 'Contacts' };

export default async function ContactsPage({
  searchParams,
}: {
  searchParams: Promise<{ q?: string }>;
}) {
  const query = ((await searchParams).q ?? '').toLowerCase();
  const response = await api('/api/v1/contacts');
  const data = response.ok
    ? ((await response.json()) as {
        contacts: Array<{ id: string; name: string; phoneE164: string }>;
        groups: Array<{ id: string; name: string; count: number }>;
      })
    : { contacts: [], groups: [] };
  const contacts = data.contacts.filter(
    (contact) =>
      !query || contact.name.toLowerCase().includes(query) || contact.phoneE164.includes(query),
  );
  return (
    <>
      <PageHeader
        eyebrow="Audience"
        title="Contacts"
        description="Add a person, import a CSV with phone and name columns, or make a group."
      />
      <form className="mb-4" action="/contacts">
        <label className="text-sm">
          <span className="sr-only">Search contacts</span>
          <input
            name="q"
            defaultValue={query}
            placeholder="Search name or number"
            className="h-10 w-full max-w-sm rounded-md border border-line px-3 text-sm"
          />
        </label>
      </form>
      <div className="mb-4 grid gap-4 lg:grid-cols-3">
        <Card className="p-4">
          <h2 className="text-sm font-semibold">Add contact</h2>
          <div className="mt-3">
            <ActionForm action={addContactAction} submitLabel="Save contact">
              <label className="block text-sm">
                Name
                <input
                  name="name"
                  className="mt-1 h-10 w-full rounded-md border border-line px-3"
                />
              </label>
              <label className="block text-sm">
                Ghana number
                <input
                  name="phone"
                  required
                  className="mt-1 h-10 w-full rounded-md border border-line px-3"
                />
              </label>
              <label className="block text-sm">
                Birthday
                <input
                  type="date"
                  name="birthday"
                  className="mt-1 h-10 w-full rounded-md border border-line px-3"
                />
              </label>
            </ActionForm>
          </div>
        </Card>
        <Card className="p-4">
          <h2 className="text-sm font-semibold">Import CSV</h2>
          <div className="mt-3">
            <ActionForm action={importContactsAction} submitLabel="Import">
              <textarea
                name="csv"
                required
                rows={5}
                defaultValue={'phone,name\n0241234567,Kwame'}
                className="w-full rounded-md border border-line px-3 py-2 font-mono text-xs"
              />
            </ActionForm>
          </div>
        </Card>
        <Card className="p-4">
          <h2 className="text-sm font-semibold">New group</h2>
          <div className="mt-3">
            <ActionForm action={addGroupAction} submitLabel="Create group">
              <input
                name="name"
                required
                placeholder="Market day"
                className="h-10 w-full rounded-md border border-line px-3 text-sm"
              />
            </ActionForm>
          </div>
        </Card>
      </div>
      {contacts.length === 0 ? (
        <EmptyState
          title="No contacts match"
          body="Add a Ghana number or import a CSV to start a list."
        />
      ) : (
        <Card>
          <DataTable
            columns={['Name', 'Number', '']}
            rows={contacts.map((contact) => [
              contact.name || '—',
              contact.phoneE164,
              <form key={contact.id} action={deleteContactAction}>
                <input type="hidden" name="id" value={contact.id} />
                <button type="submit" className="text-sm text-red-800 underline">
                  Delete
                </button>
              </form>,
            ])}
          />
        </Card>
      )}
      <Card className="mt-4">
        <h2 className="border-b border-line px-4 py-3 text-sm font-semibold">Groups</h2>
        <DataTable
          columns={['Group', 'Members', '']}
          rows={data.groups.map((group) => [
            group.name,
            String(group.count),
            <form key={group.id} action={deleteGroupAction}>
              <input type="hidden" name="id" value={group.id} />
              <button type="submit" className="text-sm text-red-800 underline">
                Delete
              </button>
            </form>,
          ])}
        />
      </Card>
    </>
  );
}
