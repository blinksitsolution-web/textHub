import { cookies } from 'next/headers';

export function apiBase(): string {
  return process.env.API_INTERNAL_URL ?? 'http://127.0.0.1:4000';
}

export async function api(path: string, init?: RequestInit): Promise<Response> {
  const jar = await cookies();
  const access = jar.get('texthub_access')?.value;
  const tenant = jar.get('texthub_tenant')?.value;
  const headers = new Headers(init?.headers);
  if (!headers.has('content-type') && init?.body) headers.set('content-type', 'application/json');
  if (access) headers.set('authorization', `Bearer ${access}`);
  if (tenant) headers.set('x-tenant-id', tenant);
  return fetch(`${apiBase()}${path}`, { ...init, headers, cache: 'no-store' });
}

export function cookieOptions(maxAge: number) {
  return {
    httpOnly: true,
    sameSite: 'lax' as const,
    secure: process.env.COOKIE_SECURE === 'true',
    path: '/',
    maxAge,
  };
}
