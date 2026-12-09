import { api } from '@/lib/api';

export async function GET(request: Request) {
  const url = new URL(request.url);
  const response = await api(`/api/v1/admin/reports/export?${url.searchParams.toString()}`);
  const body = await response.text();
  return new Response(body, {
    status: response.status,
    headers: {
      'content-type': response.headers.get('content-type') ?? 'text/plain; charset=utf-8',
    },
  });
}
