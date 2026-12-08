import { sampleReport } from '@/lib/sample';
import { Card, PageHeader, SampleNotice } from '@/components/ui';

export const metadata = { title: 'Reports' };

export default function ReportsPage() {
  return (
    <>
      <PageHeader
        eyebrow="Reports"
        title="Delivery report"
        description="Accepted is not delivered. The mix below is a labelled sample, not your traffic."
      />
      <SampleNotice>Percentages are fixed sample figures for layout only.</SampleNotice>
      <Card className="p-5">
        <h2 className="text-sm font-semibold text-ink-950">Sample delivery mix</h2>
        <ul className="mt-5 space-y-4">
          {sampleReport.map((row) => (
            <li key={row.label}>
              <div className="mb-1 flex justify-between text-sm">
                <span>{row.label}</span>
                <span className="font-mono">{row.value}</span>
              </div>
              <div className="h-2 rounded-full bg-slate-100" aria-hidden="true">
                <div className="h-2 rounded-full bg-ink-800" style={{ width: row.width }} />
              </div>
            </li>
          ))}
        </ul>
      </Card>
    </>
  );
}
