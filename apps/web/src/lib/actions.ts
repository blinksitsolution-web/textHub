'use server';

import { cookies } from 'next/headers';
import { redirect } from 'next/navigation';
import { revalidatePath } from 'next/cache';
import { api, apiBase, cookieOptions } from './api';

export interface FormState {
  error: string;
  notice?: string;
  portalPath?: string;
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
  const portal = String(formData.get('portal') ?? 'customer');
  const response = await fetch(`${apiBase()}/api/v1/auth/login`, {
    method: 'POST',
    headers: { 'content-type': 'application/json' },
    body: JSON.stringify({
      email: String(formData.get('email') ?? ''),
      password: String(formData.get('password') ?? ''),
      portal,
    }),
  });
  if (response.status === 403) {
    const body = (await response.json()) as { message?: string; portalPath?: string };
    return {
      error: body.message ?? 'This account uses a different portal.',
      portalPath: body.portalPath,
    };
  }
  if (!response.ok) return { error: 'The email or password is not correct.' };
  const data = await response.json();
  const jar = await cookies();
  storeSession(jar, data);
  const membership = data.memberships?.find(
    (item: { tenantId: string; tenantType: string }) => item.tenantId === data.defaultTenantId,
  );
  redirect(membership?.tenantType === 'platform' ? '/admin' : '/dashboard');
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

export async function createRoleAction(_state: FormState, formData: FormData): Promise<FormState> {
  const response = await api('/api/v1/admin/roles', {
    method: 'POST',
    body: JSON.stringify({
      name: String(formData.get('name') ?? ''),
      permissions: formData.getAll('permissions').map(String),
    }),
  });
  if (!response.ok) return { error: await errorMessage(response, 'The role was not saved.') };
  revalidatePath('/admin/roles');
  redirect('/admin/roles');
}

export async function impersonateTenantAction(formData: FormData): Promise<void> {
  const id = String(formData.get('id') ?? '');
  const jar = await cookies();
  const previous = jar.get('texthub_refresh')?.value;
  const response = await api(`/api/v1/admin/tenants/${id}/impersonate`, { method: 'POST' });
  if (!response.ok) redirect('/admin/tenants?notice=impersonate-failed');
  const data = await response.json();
  if (previous) jar.set('texthub_restore', previous, cookieOptions(60 * 60 * 24 * 14));
  storeSession(jar, data);
  redirect('/dashboard');
}

export async function exitImpersonationAction(): Promise<void> {
  const jar = await cookies();
  const restore = jar.get('texthub_restore')?.value;
  if (!restore) redirect('/admin');
  const response = await fetch(`${apiBase()}/api/v1/auth/refresh`, {
    method: 'POST',
    headers: { 'content-type': 'application/json' },
    body: JSON.stringify({ refreshToken: restore }),
  });
  if (!response.ok) redirect('/admin/login');
  const data = await response.json();
  jar.set('texthub_access', data.accessToken, cookieOptions(data.expiresIn));
  jar.set('texthub_refresh', data.refreshToken, cookieOptions(60 * 60 * 24 * 14));
  jar.delete('texthub_restore');
  const me = await fetch(`${apiBase()}/api/v1/auth/me`, {
    headers: { authorization: `Bearer ${data.accessToken}` },
  });
  if (me.ok) {
    const session = (await me.json()) as { tenant: { id: string } };
    jar.set('texthub_tenant', session.tenant.id, cookieOptions(60 * 60 * 24 * 14));
  }
  redirect('/admin');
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

export async function sendSmsAction(_state: FormState, formData: FormData): Promise<FormState> {
  const recipients = String(formData.get('recipients') ?? '')
    .split(/[\s,;]+/)
    .map((item) => item.trim())
    .filter(Boolean);
  const scheduleAt = String(formData.get('scheduleAt') ?? '');
  const response = await api('/api/v1/messages', {
    method: 'POST',
    headers: { 'Idempotency-Key': crypto.randomUUID() },
    body: JSON.stringify({
      senderId: String(formData.get('senderId') ?? ''),
      body: String(formData.get('body') ?? ''),
      recipients,
      campaignName: String(formData.get('campaignName') ?? '') || undefined,
      scheduleAt: scheduleAt || undefined,
      recurrence: String(formData.get('recurrence') ?? 'none'),
      classification: String(formData.get('classification') ?? 'transactional'),
    }),
  });
  if (!response.ok) return { error: await errorMessage(response, 'The message was not accepted.') };
  revalidatePath('/campaigns');
  revalidatePath('/wallet');
  revalidatePath('/dashboard');
  redirect('/campaigns');
}

export async function topUpAction(_state: FormState, formData: FormData): Promise<FormState> {
  const ghs = String(formData.get('amount') ?? '').replace(/,/g, '');
  const pesewas = Math.round(Number(ghs) * 100);
  if (!Number.isFinite(pesewas) || pesewas < 100) return { error: 'Enter at least GHS 1.00.' };
  const response = await api('/api/v1/wallet/topups', {
    method: 'POST',
    headers: { 'Idempotency-Key': crypto.randomUUID() },
    body: JSON.stringify({
      amountPesewas: pesewas,
      provider: String(formData.get('provider') ?? 'mock'),
      email: String(formData.get('email') ?? ''),
      promoCode: String(formData.get('promoCode') ?? '') || undefined,
    }),
  });
  if (!response.ok) return { error: await errorMessage(response, 'The top-up did not start.') };
  const started = (await response.json()) as {
    reference: string;
    sandbox: boolean;
    checkoutUrl: string | null;
  };
  if (started.sandbox) {
    const done = await api('/api/v1/wallet/topups/mock-complete', {
      method: 'POST',
      body: JSON.stringify({ reference: started.reference }),
    });
    if (!done.ok)
      return { error: await errorMessage(done, 'The sandbox payment did not complete.') };
    revalidatePath('/wallet');
    redirect('/wallet');
  }
  if (started.checkoutUrl) redirect(started.checkoutUrl);
  return { error: 'The provider did not return a checkout page.' };
}

export async function requestSenderAction(
  _state: FormState,
  formData: FormData,
): Promise<FormState> {
  const file = formData.get('document');
  let documentBase64: string | undefined;
  let documentName: string | undefined;
  if (file instanceof File && file.size > 0) {
    documentName = file.name;
    documentBase64 = Buffer.from(await file.arrayBuffer()).toString('base64');
  }
  const response = await api('/api/v1/sender-ids', {
    method: 'POST',
    body: JSON.stringify({
      value: String(formData.get('value') ?? ''),
      purpose: String(formData.get('purpose') ?? ''),
      documentName,
      documentBase64,
    }),
  });
  if (!response.ok)
    return { error: await errorMessage(response, 'The sender ID was not submitted.') };
  revalidatePath('/sender-ids');
  redirect('/sender-ids');
}

export async function transferCreditAction(
  _state: FormState,
  formData: FormData,
): Promise<FormState> {
  const pesewas = Math.round(Number(String(formData.get('amount') ?? '')) * 100);
  const response = await api('/api/v1/reseller/transfers', {
    method: 'POST',
    headers: { 'Idempotency-Key': crypto.randomUUID() },
    body: JSON.stringify({
      childTenantId: String(formData.get('childTenantId') ?? ''),
      amountPesewas: pesewas,
      reason: String(formData.get('reason') ?? ''),
    }),
  });
  if (!response.ok) return { error: await errorMessage(response, 'The transfer did not post.') };
  revalidatePath('/reseller/transfers');
  revalidatePath('/wallet');
  redirect('/reseller/transfers');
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
