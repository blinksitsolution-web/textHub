import { PortalLogin } from '@/components/portal-login';

export const metadata = { title: 'Reseller sign in' };

export default function ResellerLoginPage() {
  return (
    <PortalLogin
      portal="reseller"
      eyebrow="Reseller portal"
      title="Fund customers. Keep the margin."
      lede="For reseller organisations. Your child customers sign in on the customer portal, not here."
      points={[
        'Create child accounts and move credit from your wallet.',
        'Set their price plan and your white-label mark.',
        'Operator credentials are not accepted on this page.',
      ]}
      accent="#9fe3cf"
      panel="#0f3d34"
      showRegister
      alternate={[
        { href: '/login', label: 'Customer portal' },
        { href: '/admin/login', label: 'Operator portal' },
        { href: '/', label: 'All portals' },
      ]}
    />
  );
}
