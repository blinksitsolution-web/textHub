import { ActionForm } from '@/components/action-form';
import { Card, PageHeader } from '@/components/ui';
import { api } from '@/lib/api';
import { openTicketAction, requestServiceAction } from '@/lib/work-actions';

export const metadata = { title: 'Request a service' };

export default async function ServicesPage() {
  const response = await api('/api/v1/services');
  const items = response.ok
    ? (
        (await response.json()) as {
          items: Array<{ kind: string; details: string; status: string }>;
        }
      ).items
    : [];
  return (
    <>
      <PageHeader
        eyebrow="Support"
        title="Request a service"
        description="Ask Blinks for a sender ID registration, a short code, or voice. You can also open a support ticket."
      />
      <div className="grid gap-4 lg:grid-cols-2">
        <Card className="p-4">
          <h2 className="text-sm font-semibold">New request</h2>
          <div className="mt-3">
            <ActionForm action={requestServiceAction} submitLabel="Send request">
              <select
                name="kind"
                className="h-10 w-full rounded-md border border-line bg-white px-3 text-sm"
              >
                <option value="sender-id">Sender ID registration</option>
                <option value="short-code">Short code</option>
                <option value="voice">Voice calls</option>
              </select>
              <textarea
                name="details"
                required
                rows={4}
                className="w-full rounded-md border border-line px-3 py-2 text-sm"
              />
            </ActionForm>
          </div>
        </Card>
        <Card className="p-4">
          <h2 className="text-sm font-semibold">Open a ticket</h2>
          <div className="mt-3">
            <ActionForm action={openTicketAction} submitLabel="Open ticket">
              <input
                name="subject"
                required
                className="h-10 w-full rounded-md border border-line px-3 text-sm"
              />
              <textarea
                name="body"
                required
                rows={4}
                className="w-full rounded-md border border-line px-3 py-2 text-sm"
              />
            </ActionForm>
          </div>
        </Card>
      </div>
      <ul className="mt-4 space-y-2 text-sm">
        {items.length === 0 ? (
          <li>No requests yet.</li>
        ) : (
          items.map((item) => (
            <li key={item.details}>
              {item.kind} · {item.status} · {item.details}
            </li>
          ))
        )}
      </ul>
    </>
  );
}
