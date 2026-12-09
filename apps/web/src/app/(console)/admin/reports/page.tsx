import Link from 'next/link';
import { RecordList } from '@/components/record-list';
import { api } from '@/lib/api';

export const metadata = { title: 'Analytics' };

export default async function AdminReportsPage({
  searchParams,
}: {
  searchParams: Promise<{ dimension?: string }>;
}) {
  const dimension = (await searchParams).dimension ?? 'tenant';
  const response = await api(`/api/v1/admin/reports/table?dimension=${dimension}`);
  const rows = response.ok
    ? ((await response.json()) as Array<Record<string, string | number>>)
    : [];
  return (
    <>
      <p className="mb-4 flex flex-wrap gap-3 text-sm">
        {['tenant', 'provider', 'network', 'financial'].map((item) => (
          <Link
            key={item}
            href={`/admin/reports?dimension=${item}`}
            className="underline capitalize"
          >
            {item}
          </Link>
        ))}
        <a className="underline" href={`/admin/reports/export?dimension=${dimension}&format=csv`}>
          CSV
        </a>
        <a className="underline" href={`/admin/reports/export?dimension=${dimension}&format=xls`}>
          Excel
        </a>
        <a className="underline" href={`/admin/reports/export?dimension=${dimension}&format=pdf`}>
          PDF
        </a>
      </p>
      <RecordList
        eyebrow="Reports"
        title={`Analytics by ${dimension}`}
        description="The worker emails due schedules. A daily traffic report is seeded and is sent the next time the worker runs, then waits a day."
        columns={['Label', 'Sent', 'Delivered', 'Revenue', 'Margin']}
        rows={rows.map((row) => [
          String(row.label),
          String(row.sent),
          String(row.delivered),
          String(row.revenue),
          String(row.margin),
        ])}
      />
    </>
  );
}
