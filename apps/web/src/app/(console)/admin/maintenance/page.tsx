import { Card, PageHeader } from '@/components/ui';
import { api } from '@/lib/api';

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
      <Card className="p-4 text-sm">Maintenance is {on ? 'on' : 'off'}.</Card>
    </>
  );
}
