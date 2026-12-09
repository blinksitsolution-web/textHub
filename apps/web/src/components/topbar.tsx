import { exitImpersonationAction, logoutAction } from '@/lib/actions';
import { roleLabel } from '@/lib/labels';
import type { Session } from '@/lib/types';
import { StatusBadge } from './ui';

export function Topbar({ session }: { session: Session }) {
  return (
    <header className="flex flex-wrap items-center justify-between gap-3 border-b border-line bg-white px-4 py-3 sm:px-6">
      <div className="min-w-0">
        <p className="truncate text-sm font-semibold text-ink-950">{session.tenant.name}</p>
        <p className="text-xs text-slate-500">
          <span className="capitalize">{session.tenant.type}</span>
          <span aria-hidden="true"> · </span>
          <span className="capitalize">{roleLabel(session.role)}</span>
        </p>
      </div>
      <div className="flex items-center gap-3">
        <StatusBadge status={session.tenant.status} />
        <div className="hidden text-right sm:block">
          <p className="text-sm font-medium text-ink-950">{session.user.fullName}</p>
          <p className="text-xs text-slate-500">{session.user.email}</p>
        </div>
        <form action={logoutAction}>
          <button
            type="submit"
            className="h-9 rounded-md border border-line px-3 text-sm font-medium text-ink-900 hover:bg-slate-50"
          >
            Log out
          </button>
        </form>
      </div>
    </header>
  );
}

export function StatusBanner({
  session,
  impersonating = false,
}: {
  session: Session;
  impersonating?: boolean;
}) {
  if (impersonating) {
    return (
      <form action={exitImpersonationAction} className="mb-6">
        <p className="flex flex-wrap items-center justify-between gap-3 rounded-md border border-amber-300 bg-amber-50 px-3 py-2 text-sm text-amber-950">
          <span>
            You are viewing {session.tenant.name} as its owner. This visit is in the audit log.
          </span>
          <button
            type="submit"
            className="h-9 rounded-md bg-ink-900 px-3 text-sm font-medium text-white"
          >
            Return to the operator console
          </button>
        </p>
      </form>
    );
  }
  if (session.tenant.status === 'pending') {
    return (
      <p
        className="mb-6 rounded-md border border-amber-300 bg-amber-50 px-3 py-2 text-sm text-amber-950"
        role="status"
      >
        This organisation is awaiting approval from Blinks IT Solution. You can look around.
        Sending, member changes, and child accounts stay locked until the account is active.
      </p>
    );
  }
  if (session.tenant.status === 'suspended') {
    return (
      <p
        className="mb-6 rounded-md border border-red-200 bg-red-50 px-3 py-2 text-sm text-red-900"
        role="status"
      >
        This organisation is suspended
        {session.tenant.suspensionReason ? `: ${session.tenant.suspensionReason}` : ''}. Write
        actions are blocked.
      </p>
    );
  }
  return null;
}
