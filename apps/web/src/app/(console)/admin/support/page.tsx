import { Card, PageHeader } from '@/components/ui';
import { api } from '@/lib/api';

export const metadata = { title: 'Support' };

export default async function SupportPage() {
  const response = await api('/api/v1/admin/tickets');
  const items = response.ok
    ? (
        (await response.json()) as {
          items: Array<{
            subject: string;
            tenant: string;
            status: string;
            replies: Array<{ author: string; body: string }>;
          }>;
        }
      ).items
    : [];
  return (
    <>
      <PageHeader
        eyebrow="Support"
        title="Tickets"
        description="Customer questions land here. Replies are stored with the staff member’s name."
      />
      <div className="space-y-4">
        {items.map((ticket) => (
          <Card key={ticket.subject} className="p-4">
            <h2 className="text-sm font-semibold">{ticket.subject}</h2>
            <p className="text-xs text-slate-500">
              {ticket.tenant} · {ticket.status}
            </p>
            <ul className="mt-3 space-y-2 text-sm">
              {ticket.replies.map((reply) => (
                <li key={reply.body}>
                  <span className="font-medium">{reply.author}: </span>
                  {reply.body}
                </li>
              ))}
            </ul>
          </Card>
        ))}
      </div>
    </>
  );
}
