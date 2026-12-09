import { jwtVerify } from 'jose';
import { NextResponse, type NextRequest } from 'next/server';

const PUBLIC_PATHS = new Set([
  '/',
  '/login',
  '/admin/login',
  '/reseller/login',
  '/register',
  '/forgot-password',
  '/reset-password',
  '/verify-email',
]);

export async function proxy(request: NextRequest) {
  const { pathname } = request.nextUrl;
  if (PUBLIC_PATHS.has(pathname)) return NextResponse.next();

  const access = request.cookies.get('texthub_access')?.value;
  const secret = process.env.JWT_ACCESS_SECRET;
  if (access && secret) {
    try {
      await jwtVerify(access, new TextEncoder().encode(secret), {
        issuer: 'texthub',
        audience: 'texthub-api',
      });
      return NextResponse.next();
    } catch {
      /* fall through to refresh */
    }
  }

  const refresh = request.cookies.get('texthub_refresh')?.value;
  if (!refresh) {
    const url = request.nextUrl.clone();
    url.pathname = pathname.startsWith('/admin')
      ? '/admin/login'
      : pathname.startsWith('/reseller')
        ? '/reseller/login'
        : '/login';
    url.searchParams.set('next', pathname);
    return NextResponse.redirect(url);
  }

  const api = process.env.API_INTERNAL_URL ?? 'http://127.0.0.1:4000';
  const refreshed = await fetch(`${api}/api/v1/auth/refresh`, {
    method: 'POST',
    headers: { 'content-type': 'application/json' },
    body: JSON.stringify({ refreshToken: refresh }),
  });
  if (!refreshed.ok) {
    const url = request.nextUrl.clone();
    url.pathname = pathname.startsWith('/admin')
      ? '/admin/login'
      : pathname.startsWith('/reseller')
        ? '/reseller/login'
        : '/login';
    const response = NextResponse.redirect(url);
    response.cookies.delete('texthub_access');
    response.cookies.delete('texthub_refresh');
    response.cookies.delete('texthub_tenant');
    return response;
  }

  const data = (await refreshed.json()) as {
    accessToken: string;
    refreshToken: string;
    expiresIn: number;
  };
  const response = NextResponse.redirect(request.url);
  const secure = process.env.COOKIE_SECURE === 'true';
  const sameSite =
    process.env.COOKIE_SAMESITE === 'strict' || process.env.COOKIE_SAMESITE === 'none'
      ? process.env.COOKIE_SAMESITE
      : 'lax';
  response.cookies.set('texthub_access', data.accessToken, {
    httpOnly: true,
    sameSite,
    secure,
    path: '/',
    maxAge: data.expiresIn,
  });
  response.cookies.set('texthub_refresh', data.refreshToken, {
    httpOnly: true,
    sameSite,
    secure,
    path: '/',
    maxAge: 60 * 60 * 24 * 14,
  });
  return response;
}

export const config = {
  matcher: ['/((?!_next/static|_next/image|favicon.ico|icon.svg).*)'],
};
