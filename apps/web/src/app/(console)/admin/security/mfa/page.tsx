import { Card, PageHeader } from '@/components/ui';
import { api } from '@/lib/api';

export const metadata = { title: 'Two-factor policy' };

export default async function MfaPolicyPage() {
  const response = await api('/api/v1/admin/security');
  const required = response.ok
    ? ((await response.json()) as { requireAdminMfa: boolean }).requireAdminMfa
    : false;
  return (
    <>
      <PageHeader
        eyebrow="Security"
        title="Two-factor policy"
        description="When this is on, an operator who has not enrolled an authenticator cannot sign in on /admin/login. It is off in the demo so the seeded owner can still enter."
      />
      <Card className="p-4 text-sm">
        Enforcement is {required ? 'on' : 'off'}. Change it with PUT /api/v1/admin/security/mfa and{' '}
        {`{ "enabled": true }`}.
      </Card>
    </>
  );
}
