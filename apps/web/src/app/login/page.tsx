import { headers } from 'next/headers';
import { PortalLogin } from '@/components/portal-login';
import { apiBase } from '@/lib/api';

export const metadata = { title: 'Customer sign in' };

export default async function CustomerLoginPage({
  searchParams,
}: {
  searchParams: Promise<{ reseller?: string }>;
}) {
  const slug = (await searchParams).reseller;
  const host = (await headers()).get('host') ?? '';
  const brand = await loadBrand(slug, host);
  return (
    <PortalLogin
      portal="customer"
      eyebrow={brand?.displayName ?? 'Customer workspace'}
      title={
        brand?.displayName
          ? `Sign in to ${brand.displayName}`
          : 'Send SMS across Ghana from one wallet.'
      }
      lede={
        brand?.organisation
          ? `Customer sign-in for ${brand.organisation}. Reseller staff use their own portal.`
          : 'For direct customers and reseller child accounts. Operators and resellers have their own portals.'
      }
      points={[
        'Direct businesses sign in here.',
        'A reseller’s customers sign in here too, including from the reseller’s link.',
        'Wallet, sender IDs, and delivery stay with your organisation.',
      ]}
      accent={brand?.primaryColor ?? '#c9841a'}
      panel={brand?.primaryColor ?? '#102033'}
      showRegister={!brand}
      alternate={[
        { href: '/reseller/login', label: 'Reseller portal' },
        { href: '/admin/login', label: 'Operator portal' },
        { href: '/', label: 'All portals' },
      ]}
    />
  );
}

async function loadBrand(slug?: string, host?: string) {
  if (!slug && !host) return null;
  const query = new URLSearchParams();
  if (slug) query.set('slug', slug);
  if (host) query.set('host', host);
  try {
    const response = await fetch(`${apiBase()}/api/v1/auth/portal-branding?${query}`, {
      cache: 'no-store',
    });
    if (!response.ok) return null;
    const body = (await response.json()) as {
      branded?: boolean;
      displayName?: string;
      primaryColor?: string;
      organisation?: string;
    };
    return body.branded ? body : null;
  } catch {
    return null;
  }
}
