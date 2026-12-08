'use server';

import { cookies } from 'next/headers';
import { redirect } from 'next/navigation';
import { revalidatePath } from 'next/cache';
import { api, apiBase, cookieOptions } from './api';

export interface FormState {
  error: string;
}

async function errorMessage(response: Response, fallback: string): Promise<string> {
  try {
    const body = (await response.json()) as { message?: string | string[] };
    if (Array.isArray(body.message)) return body.message.join(' ');
    if (body.message) return body.message;
  } catch {
    /* ignore */
  }
  return fallback;
}

function storeSession(
  jar: Awaited<ReturnType<typeof cookies>>,
  data: {
    accessToken: string;
    refreshToken: string;
    expiresIn: number;
    defaultTenantId: string;
  },
) {
  jar.set('texthub_access', data.accessToken, cookieOptions(data.expiresIn));
  jar.set('texthub_refresh', data.refreshToken, cookieOptions(60 * 60 * 24 * 14));
  jar.set('texthub_tenant', data.defaultTenantId, cookieOptions(60 * 60 * 24 * 14));
}

export async function loginAction(_state: FormState, formData: FormData): Promise<FormState> {
  const response = await fetch(`${apiBase()}/api/v1/auth/login`, {
    method: 'POST',
    headers: { 'content-type': 'application/json' },
    body: JSON.stringify({
      email: String(formData.get('email') ?? ''),
      password: String(formData.get('password') ?? ''),
    }),
  });
  if (!response.ok) return { error: 'The email or password is not correct.' };
  const data = await response.json();
  const jar = await cookies();
  storeSession(jar, data);
  const membership = data.memberships?.find(
    (item: { tenantId: string; tenantType: string }) => item.tenantId === data.defaultTenantId,
  );
  redirect(membership?.tenantType === 'platform' ? '/admin/tenants' : '/dashboard');
}

export async function registerAction(_state: FormState, formData: FormData): Promise<FormState> {
  const response = await fetch(`${apiBase()}/api/v1/auth/register`, {
    method: 'POST',
    headers: { 'content-type': 'application/json' },
    body: JSON.stringify({
      accountType: String(formData.get('accountType') ?? 'direct'),
      organisationName: String(formData.get('organisationName') ?? ''),
      fullName: String(formData.get('fullName') ?? ''),
      email: String(formData.get('email') ?? ''),
      password: String(formData.get('password') ?? ''),
      phone: String(formData.get('phone') ?? ''),
    }),
  });
  if (!response.ok)
    return { error: await errorMessage(response, 'Registration could not be completed.') };
  const data = await response.json();
  const jar = await cookies();
  storeSession(jar, data);
  redirect('/dashboard');
}

export async function logoutAction(): Promise<void> {
  const jar = await cookies();
  const refresh = jar.get('texthub_refresh')?.value;
  if (refresh) {
    await fetch(`${apiBase()}/api/v1/auth/logout`, {
      method: 'POST',
      headers: { 'content-type': 'application/json' },
      body: JSON.stringify({ refreshToken: refresh }),
    }).catch(() => undefined);
  }
  jar.delete('texthub_access');
  jar.delete('texthub_refresh');
  jar.delete('texthub_tenant');
  redirect('/login');
}

export async function approveTenantAction(formData: FormData): Promise<void> {
  const id = String(formData.get('id') ?? '');
  const response = await api(`/api/v1/admin/tenants/${id}/approve`, { method: 'POST' });
  if (!response.ok) redirect('/admin/tenants?notice=approve-failed');
  revalidatePath('/admin/tenants');
}

export async function suspendTenantAction(formData: FormData): Promise<void> {
  const id = String(formData.get('id') ?? '');
  const response = await api(`/api/v1/admin/tenants/${id}/suspend`, {
    method: 'POST',
    body: JSON.stringify({ reason: String(formData.get('reason') ?? '') }),
  });
  if (!response.ok) redirect('/admin/tenants?notice=suspend-failed');
  revalidatePath('/admin/tenants');
}

export async function reactivateTenantAction(formData: FormData): Promise<void> {
  const id = String(formData.get('id') ?? '');
  const response = await api(`/api/v1/admin/tenants/${id}/reactivate`, { method: 'POST' });
  if (!response.ok) redirect('/admin/tenants?notice=reactivate-failed');
  revalidatePath('/admin/tenants');
}

export async function createChildAction(_state: FormState, formData: FormData): Promise<FormState> {
  const response = await api('/api/v1/reseller/children', {
    method: 'POST',
    headers: { 'Idempotency-Key': crypto.randomUUID() },
    body: JSON.stringify({
      organisationName: String(formData.get('organisationName') ?? ''),
      ownerFullName: String(formData.get('ownerFullName') ?? ''),
      ownerEmail: String(formData.get('ownerEmail') ?? ''),
      ownerPassword: String(formData.get('ownerPassword') ?? ''),
      ownerPhone: String(formData.get('ownerPhone') ?? ''),
    }),
  });
  if (!response.ok)
    return { error: await errorMessage(response, 'The child customer could not be created.') };
  revalidatePath('/reseller/children');
  redirect('/reseller/children');
}

export async function createMemberAction(
  _state: FormState,
  formData: FormData,
): Promise<FormState> {
  const response = await api('/api/v1/members', {
    method: 'POST',
    body: JSON.stringify({
      fullName: String(formData.get('fullName') ?? ''),
      email: String(formData.get('email') ?? ''),
      password: String(formData.get('password') ?? ''),
      role: String(formData.get('role') ?? 'viewer'),
    }),
  });
  if (!response.ok)
    return { error: await errorMessage(response, 'The member could not be added.') };
  revalidatePath('/settings');
  redirect('/settings');
}

export async function updateOrganisationAction(
  _state: FormState,
  formData: FormData,
): Promise<FormState> {
  const response = await api('/api/v1/tenants/current', {
    method: 'PATCH',
    body: JSON.stringify({ name: String(formData.get('name') ?? '') }),
  });
  if (!response.ok)
    return { error: await errorMessage(response, 'The organisation could not be updated.') };
  revalidatePath('/settings');
  redirect('/settings');
}
