'use client';

import Link from 'next/link';
import { useActionState, type ReactNode } from 'react';
import type { FormState } from '@/lib/actions';
import { Button } from './ui';

export function ActionForm({
  action,
  submitLabel,
  pendingLabel = 'Working…',
  children,
  variant = 'primary',
}: {
  action: (state: FormState, formData: FormData) => Promise<FormState>;
  submitLabel: string;
  pendingLabel?: string;
  children: ReactNode;
  variant?: 'primary' | 'secondary' | 'danger';
}) {
  const [state, formAction, pending] = useActionState(action, { error: '' });
  return (
    <form action={formAction} className="space-y-4">
      {state.notice ? (
        <p
          role="status"
          className="rounded-md border border-emerald-200 bg-emerald-50 px-3 py-2 text-sm text-emerald-900"
        >
          {state.notice}
        </p>
      ) : null}
      {state.error ? (
        <p
          role="alert"
          className="rounded-md border border-red-200 bg-red-50 px-3 py-2 text-sm text-red-800"
        >
          {state.error}{' '}
          {state.portalPath ? (
            <Link href={state.portalPath} className="font-medium underline">
              Open that portal
            </Link>
          ) : null}
        </p>
      ) : null}
      {children}
      <Button type="submit" variant={variant} disabled={pending}>
        {pending ? pendingLabel : submitLabel}
      </Button>
    </form>
  );
}
