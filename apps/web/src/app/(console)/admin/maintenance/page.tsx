import { Card, PageHeader } from '@/components/ui';
import { api } from '@/lib/api';
import { toggleMaintenanceAction } from '@/lib/work-actions';

export const metadata = { title: 'Maintenance' };

export default async function MaintenancePage() {
  const response = await api('/api/v1/admin/system');
  const settings = response.ok
    ? ((await response.json()) as { settings: Array<{ key: string; value: unknown }> }).settings
    : [];
  const on = settings.find((row) => row.key === 'maintenance_mode')?.value === true;
  return (
    <>
      <PageHeader
        eyebrow="System"
        title="Maintenance mode"
        description="While this is on, new sends are refused. Operator pages stay available. Toggle with PUT /api/v1/admin/system/maintenance."
      />
      <Card className="p-4 text-sm">
        <p>Maintenance is {on ? 'on' : 'off'}.</p>
        <form action={toggleMaintenanceAction} className="mt-3">
          <input type="hidden" name="enabled" value={on ? 'false' : 'true'} />
          <button
            type="submit"
            className="h-9 rounded-md bg-ink-900 px-3 text-sm font-medium text-white"
          >
            {on ? 'Turn off' : 'Turn on'}
          </button>
        </form>
      </Card>
    </>
  );
}
