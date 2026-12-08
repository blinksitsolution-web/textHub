import { createMemberAction, updateOrganisationAction } from '@/lib/actions';
import { api } from '@/lib/api';
import { requireSession } from '@/lib/session';
import type { MemberItem } from '@/lib/types';
import { ActionForm } from '@/components/action-form';
import { Card, Field, PageHeader, SelectInput, StatusBadge } from '@/components/ui';

export const metadata = { title: 'Settings' };

export default async function SettingsPage() {
  const session = await requireSession();
  const canManage = session.permissions.includes('members:manage');
  const canUpdate = session.permissions.includes('tenant:update');
  const membersResponse = session.permissions.includes('members:read')
    ? await api('/api/v1/members')
    : null;
  const members = membersResponse?.ok
    ? ((await membersResponse.json()) as { items: MemberItem[] })
    : { items: [] };
  const operational = session.tenant.status === 'active';

  return (
    <>
      <PageHeader
        eyebrow="Settings"
        title="Settings"
        description="Organisation profile and the people who can sign in to it."
      />
      <div className="grid gap-4 lg:grid-cols-2">
        <Card className="p-5">
          <h2 className="text-sm font-semibold text-ink-950">Organisation</h2>
          <dl className="mt-4 space-y-2 text-sm">
            <div className="flex justify-between gap-4">
              <dt className="text-slate-500">Type</dt>
              <dd className="capitalize">{session.tenant.type}</dd>
            </div>
            <div className="flex justify-between gap-4">
              <dt className="text-slate-500">Status</dt>
              <dd>
                <StatusBadge status={session.tenant.status} />
              </dd>
            </div>
            <div className="flex justify-between gap-4">
              <dt className="text-slate-500">Slug</dt>
              <dd className="font-mono text-xs">{session.tenant.slug}</dd>
            </div>
          </dl>
          {canUpdate && operational ? (
            <div className="mt-6">
              <ActionForm action={updateOrganisationAction} submitLabel="Save name">
                <Field
                  label="Organisation name"
                  name="name"
                  defaultValue={session.tenant.name}
                  required
                />
              </ActionForm>
            </div>
          ) : null}
        </Card>
        <Card className="p-5">
          <h2 className="text-sm font-semibold text-ink-950">Your profile</h2>
          <dl className="mt-4 space-y-2 text-sm">
            <div className="flex justify-between gap-4">
              <dt className="text-slate-500">Name</dt>
              <dd>{session.user.fullName}</dd>
            </div>
            <div className="flex justify-between gap-4">
              <dt className="text-slate-500">Email</dt>
              <dd>{session.user.email}</dd>
            </div>
            <div className="flex justify-between gap-4">
              <dt className="text-slate-500">Role</dt>
              <dd className="capitalize">{session.role.replaceAll('_', ' ')}</dd>
            </div>
          </dl>
        </Card>
      </div>
      {members.items.length > 0 ? (
        <Card className="mt-4">
          <div className="border-b border-line px-5 py-3">
            <h2 className="text-sm font-semibold text-ink-950">Members</h2>
          </div>
          <ul className="divide-y divide-line">
            {members.items.map((member) => (
              <li
                key={member.id}
                className="flex items-center justify-between gap-3 px-5 py-3 text-sm"
              >
                <div>
                  <p className="font-medium text-ink-950">{member.user.fullName}</p>
                  <p className="text-slate-500">{member.user.email}</p>
                </div>
                <span className="capitalize text-slate-600">
                  {member.role.replaceAll('_', ' ')}
                </span>
              </li>
            ))}
          </ul>
        </Card>
      ) : null}
      {canManage && operational ? (
        <Card className="mt-4 p-5">
          <h2 className="text-sm font-semibold text-ink-950">Add a member</h2>
          <p className="mt-1 text-sm text-slate-600">
            Sets a password directly. Email invites are not connected yet. Platform roles cannot be
            assigned here.
          </p>
          <div className="mt-4 max-w-lg">
            <ActionForm action={createMemberAction} submitLabel="Add member">
              <Field label="Full name" name="fullName" required />
              <Field label="Email" name="email" type="email" required />
              <Field
                label="Temporary password"
                name="password"
                type="password"
                autoComplete="new-password"
                required
              />
              <label className="block text-sm">
                <span className="mb-1.5 block font-medium">Role</span>
                <SelectInput name="role" defaultValue="viewer">
                  {session.role === 'owner' ? <option value="admin">Admin</option> : null}
                  <option value="finance">Finance</option>
                  <option value="developer">Developer</option>
                  <option value="operator">Operator</option>
                  <option value="viewer">Viewer</option>
                </SelectInput>
              </label>
            </ActionForm>
          </div>
        </Card>
      ) : null}
    </>
  );
}
