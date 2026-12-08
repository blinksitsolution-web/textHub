import { redirect } from 'next/navigation';
import { api } from './api';
import type { Session } from './types';

export async function getSession(): Promise<Session | null> {
  const response = await api('/api/v1/auth/me');
  if (!response.ok) return null;
  return (await response.json()) as Session;
}

export async function requireSession(): Promise<Session> {
  const session = await getSession();
  if (!session) redirect('/login');
  return session;
}
