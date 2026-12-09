'use server';

import { revalidatePath } from 'next/cache';
import { redirect } from 'next/navigation';
import { api } from './api';
import type { FormState } from './actions';

async function message(response: Response, fallback: string): Promise<string> {
  try {
    const body = (await response.json()) as { message?: string | string[] };
    if (Array.isArray(body.message)) return body.message.join(' ');
    if (body.message) return body.message;
  } catch {
    /* ignore */
  }
  return fallback;
}

export async function addContactAction(_state: FormState, formData: FormData): Promise<FormState> {
  const response = await api('/api/v1/contacts', {
    method: 'POST',
    body: JSON.stringify({
      phone: String(formData.get('phone') ?? ''),
      name: String(formData.get('name') ?? ''),
    }),
  });
  if (!response.ok) return { error: await message(response, 'The contact was not saved.') };
  const birthday = String(formData.get('birthday') ?? '');
  if (birthday) {
    const created = (await response.json()) as { id: string };
    await api(`/api/v1/contacts/${created.id}`, {
      method: 'POST',
      body: JSON.stringify({ birthday, name: String(formData.get('name') ?? '') }),
    });
  }
  revalidatePath('/contacts');
  revalidatePath('/birthday');
  redirect('/contacts');
}

export async function deleteContactAction(formData: FormData): Promise<void> {
  await api(`/api/v1/contacts/${String(formData.get('id') ?? '')}`, { method: 'DELETE' });
  revalidatePath('/contacts');
}

export async function importContactsAction(
  _state: FormState,
  formData: FormData,
): Promise<FormState> {
  const response = await api('/api/v1/contacts/import', {
    method: 'POST',
    body: JSON.stringify({ csv: String(formData.get('csv') ?? '') }),
  });
  if (!response.ok) return { error: await message(response, 'The file was not imported.') };
  revalidatePath('/contacts');
  redirect('/contacts');
}

export async function addGroupAction(_state: FormState, formData: FormData): Promise<FormState> {
  const response = await api('/api/v1/groups', {
    method: 'POST',
    body: JSON.stringify({ name: String(formData.get('name') ?? '') }),
  });
  if (!response.ok) return { error: await message(response, 'The group was not created.') };
  revalidatePath('/contacts');
  redirect('/contacts');
}

export async function deleteGroupAction(formData: FormData): Promise<void> {
  await api(`/api/v1/groups/${String(formData.get('id') ?? '')}`, { method: 'DELETE' });
  revalidatePath('/contacts');
}

export async function buyBundleAction(formData: FormData): Promise<void> {
  const response = await api('/api/v1/credits/buy', {
    method: 'POST',
    body: JSON.stringify({ bundleId: String(formData.get('bundleId') ?? '') }),
  });
  if (!response.ok) redirect('/wallet?notice=bundle-failed');
  revalidatePath('/wallet');
  revalidatePath('/dashboard');
  redirect('/wallet?notice=bundle-bought');
}

export async function createKeyAction(_state: FormState, formData: FormData): Promise<FormState> {
  const response = await api('/api/v1/api-keys', {
    method: 'POST',
    body: JSON.stringify({
      name: String(formData.get('name') ?? ''),
      scopes: String(formData.get('scopes') ?? 'send,balance')
        .split(',')
        .map((item) => item.trim())
        .filter(Boolean),
    }),
  });
  if (!response.ok) return { error: await message(response, 'The key was not created.') };
  const body = (await response.json()) as { secret: string };
  revalidatePath('/developer');
  return { error: '', notice: `Copy this key now. It will not be shown again: ${body.secret}` };
}

export async function revokeKeyAction(formData: FormData): Promise<void> {
  await api(`/api/v1/api-keys/${String(formData.get('id') ?? '')}/revoke`, { method: 'POST' });
  revalidatePath('/developer');
}

export async function createWebhookAction(
  _state: FormState,
  formData: FormData,
): Promise<FormState> {
  const response = await api('/api/v1/webhooks', {
    method: 'POST',
    body: JSON.stringify({
      url: String(formData.get('url') ?? ''),
      events: String(formData.get('events') ?? 'dlr')
        .split(',')
        .map((item) => item.trim()),
    }),
  });
  if (!response.ok) return { error: await message(response, 'The webhook was not saved.') };
  const body = (await response.json()) as { secret: string };
  revalidatePath('/developer');
  return { error: '', notice: `Signing secret: ${body.secret}` };
}

export async function otpAction(_state: FormState, formData: FormData): Promise<FormState> {
  const phone = String(formData.get('phone') ?? '');
  const code = String(formData.get('code') ?? '');
  if (!code) {
    const response = await api('/api/v1/otp/send', {
      method: 'POST',
      body: JSON.stringify({ phone }),
    });
    if (!response.ok) return { error: await message(response, 'The code was not sent.') };
    return { error: '', notice: 'A code was sent. Enter it below and submit again.' };
  }
  const response = await api('/api/v1/otp/verify', {
    method: 'POST',
    body: JSON.stringify({ phone, code }),
  });
  if (!response.ok) return { error: await message(response, 'That code was not accepted.') };
  return { error: '', notice: 'The code is valid.' };
}

export async function requestServiceAction(
  _state: FormState,
  formData: FormData,
): Promise<FormState> {
  const response = await api('/api/v1/services', {
    method: 'POST',
    body: JSON.stringify({
      kind: String(formData.get('kind') ?? ''),
      details: String(formData.get('details') ?? ''),
    }),
  });
  if (!response.ok) return { error: await message(response, 'The request was not sent.') };
  revalidatePath('/services');
  redirect('/services');
}

export async function openTicketAction(_state: FormState, formData: FormData): Promise<FormState> {
  const response = await api('/api/v1/tickets', {
    method: 'POST',
    body: JSON.stringify({
      subject: String(formData.get('subject') ?? ''),
      body: String(formData.get('body') ?? ''),
    }),
  });
  if (!response.ok) return { error: await message(response, 'The ticket was not opened.') };
  revalidatePath('/services');
  redirect('/services');
}

export async function moderateAction(formData: FormData): Promise<void> {
  await api(`/api/v1/admin/campaigns/${String(formData.get('id') ?? '')}/moderate`, {
    method: 'POST',
    body: JSON.stringify({ decision: String(formData.get('decision') ?? 'approved') }),
  });
  revalidatePath('/admin/moderation');
}

export async function reviewSenderAction(formData: FormData): Promise<void> {
  const id = String(formData.get('id') ?? '');
  const decision = String(formData.get('decision') ?? 'approve');
  await api(`/api/v1/admin/sender-ids/${id}/${decision}`, {
    method: 'POST',
    body: JSON.stringify({ note: String(formData.get('note') ?? 'Reviewed') }),
  });
  revalidatePath('/admin/sender-ids');
}

export async function replyTicketAction(_state: FormState, formData: FormData): Promise<FormState> {
  const response = await api(`/api/v1/admin/tickets/${String(formData.get('id') ?? '')}/reply`, {
    method: 'POST',
    body: JSON.stringify({ body: String(formData.get('body') ?? '') }),
  });
  if (!response.ok) return { error: await message(response, 'The reply was not saved.') };
  revalidatePath('/admin/support');
  redirect('/admin/support');
}

export async function announceAction(_state: FormState, formData: FormData): Promise<FormState> {
  const response = await api('/api/v1/admin/announcements', {
    method: 'POST',
    body: JSON.stringify({
      title: String(formData.get('title') ?? ''),
      body: String(formData.get('body') ?? ''),
      audience: String(formData.get('audience') ?? 'all'),
    }),
  });
  if (!response.ok)
    return { error: await message(response, 'The announcement was not published.') };
  revalidatePath('/admin/announcements');
  redirect('/admin/announcements');
}

export async function saveTemplateAction(
  _state: FormState,
  formData: FormData,
): Promise<FormState> {
  const key = String(formData.get('key') ?? '');
  const response = await api(`/api/v1/admin/templates/${key}`, {
    method: 'PUT',
    body: JSON.stringify({
      channel: String(formData.get('channel') ?? 'email'),
      subject: String(formData.get('subject') ?? ''),
      body: String(formData.get('body') ?? ''),
    }),
  });
  if (!response.ok) return { error: await message(response, 'The template was not saved.') };
  revalidatePath('/admin/templates');
  redirect('/admin/templates');
}

export async function toggleFlagAction(formData: FormData): Promise<void> {
  await api(`/api/v1/admin/system/flags/${String(formData.get('key') ?? '')}`, {
    method: 'PUT',
    body: JSON.stringify({ enabled: String(formData.get('enabled') ?? '') === 'true' }),
  });
  revalidatePath('/admin/flags');
}

export async function toggleMaintenanceAction(formData: FormData): Promise<void> {
  await api('/api/v1/admin/system/maintenance', {
    method: 'PUT',
    body: JSON.stringify({ enabled: String(formData.get('enabled') ?? '') === 'true' }),
  });
  revalidatePath('/admin/maintenance');
}

export async function saveRetentionAction(
  _state: FormState,
  formData: FormData,
): Promise<FormState> {
  const response = await api('/api/v1/admin/retention', {
    method: 'PUT',
    body: JSON.stringify({ days: Number(formData.get('days') ?? 365) }),
  });
  if (!response.ok) return { error: await message(response, 'Retention was not saved.') };
  revalidatePath('/admin/retention');
  redirect('/admin/retention');
}

export async function addIpAction(_state: FormState, formData: FormData): Promise<FormState> {
  const response = await api('/api/v1/admin/security/ips', {
    method: 'POST',
    body: JSON.stringify({
      cidr: String(formData.get('cidr') ?? ''),
      note: String(formData.get('note') ?? ''),
    }),
  });
  if (!response.ok) return { error: await message(response, 'The address was not saved.') };
  revalidatePath('/admin/security/ips');
  redirect('/admin/security/ips');
}

export async function setMfaPolicyAction(formData: FormData): Promise<void> {
  await api('/api/v1/admin/security/mfa', {
    method: 'PUT',
    body: JSON.stringify({ enabled: String(formData.get('enabled') ?? '') === 'true' }),
  });
  revalidatePath('/admin/security/mfa');
}

export async function addBlacklistAction(
  _state: FormState,
  formData: FormData,
): Promise<FormState> {
  const response = await api('/api/v1/admin/blacklist', {
    method: 'POST',
    body: JSON.stringify({
      phone: String(formData.get('phone') ?? ''),
      reason: String(formData.get('reason') ?? ''),
    }),
  });
  if (!response.ok) return { error: await message(response, 'The number was not added.') };
  revalidatePath('/admin/dnd');
  redirect('/admin/dnd');
}

export async function refundAction(_state: FormState, formData: FormData): Promise<FormState> {
  const response = await api('/api/v1/admin/refunds', {
    method: 'POST',
    body: JSON.stringify({
      paymentId: String(formData.get('paymentId') ?? ''),
      amountPesewas: Math.round(Number(formData.get('amount') ?? 0) * 100),
      reason: String(formData.get('reason') ?? ''),
    }),
  });
  if (!response.ok) return { error: await message(response, 'The refund was not posted.') };
  revalidatePath('/admin/refunds');
  redirect('/admin/refunds');
}

export async function createStaffAction(_state: FormState, formData: FormData): Promise<FormState> {
  const response = await api('/api/v1/admin/staff', {
    method: 'POST',
    body: JSON.stringify({
      fullName: String(formData.get('fullName') ?? ''),
      email: String(formData.get('email') ?? ''),
      password: String(formData.get('password') ?? ''),
      roleId: String(formData.get('roleId') ?? ''),
    }),
  });
  if (!response.ok) return { error: await message(response, 'The staff account was not created.') };
  revalidatePath('/admin/roles');
  redirect('/admin/roles');
}

export async function saveProfileAction(_state: FormState, formData: FormData): Promise<FormState> {
  const id = String(formData.get('id') ?? '');
  const response = await api(`/api/v1/admin/tenants/${id}/profile`, {
    method: 'PATCH',
    body: JSON.stringify({
      accountManager: String(formData.get('accountManager') ?? ''),
      notes: String(formData.get('notes') ?? ''),
      kycStatus: String(formData.get('kycStatus') ?? 'pending'),
    }),
  });
  if (!response.ok) return { error: await message(response, 'The profile was not saved.') };
  revalidatePath('/admin/accounts');
  redirect('/admin/accounts');
}
