import { PortalLogin } from '@/components/portal-login';

export const metadata = { title: 'Operator sign in' };

export default function OperatorLoginPage() {
  return (
    <PortalLogin
      portal="platform"
      eyebrow="Blinks IT Solution · Operator"
      title="Run TextHub from the owner console."
      lede="For the platform owner and Blinks administrators. Customer and reseller passwords are refused here."
      points={[
        'Tenants, sender IDs, routing, and finance.',
        'Every impersonation is written to the audit log.',
        'This portal is not the customer or reseller sign-in.',
      ]}
      accent="#f4f7fb"
      panel="#08111c"
      alternate={[
        { href: '/login', label: 'Customer portal' },
        { href: '/reseller/login', label: 'Reseller portal' },
        { href: '/', label: 'All portals' },
      ]}
    />
  );
}
