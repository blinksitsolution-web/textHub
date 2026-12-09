import { Card, PageHeader } from '@/components/ui';
import { api } from '@/lib/api';

export const metadata = { title: 'System' };

export default async function SystemPage() {
  const [systemResponse, jobsResponse] = await Promise.all([
    api('/api/v1/admin/system'),
    api('/api/v1/admin/jobs'),
  ]);
  const system = systemResponse.ok
    ? ((await systemResponse.json()) as {
        smtp: string;
        backups: string;
        flags: Array<{ key: string; enabled: boolean; note: string }>;
      })
    : { smtp: 'mock', backups: '', flags: [] };
  const jobs = jobsResponse.ok
    ? ((await jobsResponse.json()) as { openMessages: number })
    : { openMessages: 0 };
  return (
    <>
      <PageHeader
        eyebrow="System"
        title="Platform settings"
        description="SMTP sends when SMTP_HOST is set. Otherwise verification mail stays in the mock mailbox."
      />
      <Card className="space-y-2 p-4 text-sm">
        <p>Email delivery: {system.smtp}</p>
        <p>Open queued, held, or ambiguous messages: {jobs.openMessages}</p>
        <p>{system.backups}</p>
        <ul className="mt-3">
          {system.flags.map((flag) => (
            <li key={flag.key}>
              {flag.key}: {flag.enabled ? 'on' : 'off'} {flag.note}
            </li>
          ))}
        </ul>
      </Card>
    </>
  );
}
