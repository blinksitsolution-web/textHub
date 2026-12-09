import { ActionForm } from '@/components/action-form';
import { Card } from '@/components/ui';
import { RecordList } from '@/components/record-list';
import { createRoleAction } from '@/lib/actions';
import { createStaffAction } from '@/lib/work-actions';
import { api } from '@/lib/api';

export const metadata = { title: 'Admin roles' };

export default async function RolesPage() {
  const response = await api('/api/v1/admin/roles');
  const body = response.ok
    ? ((await response.json()) as {
        roles: Array<{ id: string; name: string; permissions: string[]; users: string[] }>;
        permissions: string[];
      })
    : { roles: [], permissions: [] };
  return (
    <>
      <Card className="mb-4 p-4">
        <h2 className="text-sm font-semibold">New role</h2>
        <div className="mt-3">
          <ActionForm action={createRoleAction} submitLabel="Save role">
            <label className="block text-sm">
              <span className="mb-1.5 block font-medium">Name</span>
              <input
                name="name"
                required
                className="h-10 w-full max-w-sm rounded-md border border-line px-3 text-sm"
              />
            </label>
            <fieldset className="grid gap-2 sm:grid-cols-2">
              <legend className="mb-2 text-sm font-medium">Permissions</legend>
              {body.permissions.map((permission) => (
                <label key={permission} className="flex items-center gap-2 text-sm">
                  <input type="checkbox" name="permissions" value={permission} />
                  <span className="font-mono text-xs">{permission}</span>
                </label>
              ))}
            </fieldset>
          </ActionForm>
        </div>
      </Card>
      <Card className="mb-4 max-w-lg p-4">
        <h2 className="text-sm font-semibold">Add staff</h2>
        <div className="mt-3">
          <ActionForm action={createStaffAction} submitLabel="Create staff login">
            <input
              name="fullName"
              required
              placeholder="Full name"
              className="h-10 w-full rounded-md border border-line px-3 text-sm"
            />
            <input
              name="email"
              type="email"
              required
              placeholder="Email"
              className="h-10 w-full rounded-md border border-line px-3 text-sm"
            />
            <input
              name="password"
              type="password"
              required
              minLength={10}
              placeholder="Password"
              className="h-10 w-full rounded-md border border-line px-3 text-sm"
            />
            <select
              name="roleId"
              className="h-10 w-full rounded-md border border-line bg-white px-3 text-sm"
            >
              {body.roles.map((role) => (
                <option key={role.id} value={role.id}>
                  {role.name}
                </option>
              ))}
            </select>
          </ActionForm>
        </div>
      </Card>
      <RecordList
        eyebrow="Security"
        title="Roles and permissions"
        description="A saved role replaces the built-in platform-admin permission list for the people assigned to it. The platform owner is never narrowed. Assign a role with POST /api/v1/admin/staff."
        columns={['Role', 'People', 'Permissions']}
        rows={body.roles.map((role) => [
          role.name,
          role.users.join(', ') || '—',
          role.permissions.join(', '),
        ])}
      />
    </>
  );
}
