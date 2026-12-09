import { RecordList } from '@/components/record-list';
import { api } from '@/lib/api';

export const metadata = { title: 'Admin roles' };

export default async function RolesPage() {
  const response = await api('/api/v1/admin/roles');
  const body = response.ok
    ? ((await response.json()) as {
        roles: Array<{ name: string; permissions: string[]; users: string[] }>;
        permissions: string[];
      })
    : { roles: [], permissions: [] };
  return (
    <RecordList
      eyebrow="Security"
      title="Roles and permissions"
      description={`Checkbox permissions available to a role: ${body.permissions.join(', ')}. A grant replaces the built-in platform-admin list. The platform owner is never narrowed. Create a role with POST /api/v1/admin/roles and assign it with POST /api/v1/admin/staff.`}
      columns={['Role', 'People', 'Permissions']}
      rows={body.roles.map((role) => [
        role.name,
        role.users.join(', ') || '—',
        role.permissions.join(', '),
      ])}
    />
  );
}
