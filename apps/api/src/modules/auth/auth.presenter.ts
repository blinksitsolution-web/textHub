import type { Membership, Tenant } from '../../generated/prisma/client';
import type { MembershipRole, TenantStatus, TenantType } from '@texthub/shared';

export interface PublicUser {
  id: string;
  email: string;
  fullName: string;
  phoneE164: string | null;
  status: string;
  emailVerifiedAt: string | null;
  mfaEnabled: boolean;
}

export interface PublicMembership {
  tenantId: string;
  tenantName: string;
  tenantSlug: string;
  tenantType: TenantType;
  tenantStatus: TenantStatus;
  role: MembershipRole;
  suspensionReason: string | null;
}

type MembershipWithTenant = Membership & { tenant: Tenant };

export function toPublicUser(user: {
  id: string;
  email: string;
  fullName: string;
  phoneE164: string | null;
  status: string;
  emailVerifiedAt?: Date | null;
  mfaEnabled?: boolean;
}): PublicUser {
  return {
    id: user.id,
    email: user.email,
    fullName: user.fullName,
    phoneE164: user.phoneE164,
    status: user.status,
    emailVerifiedAt: user.emailVerifiedAt ? user.emailVerifiedAt.toISOString() : null,
    mfaEnabled: user.mfaEnabled ?? false,
  };
}

export function toPublicMembership(membership: MembershipWithTenant): PublicMembership {
  return {
    tenantId: membership.tenant.id,
    tenantName: membership.tenant.name,
    tenantSlug: membership.tenant.slug,
    tenantType: membership.tenant.type,
    tenantStatus: membership.tenant.status,
    role: membership.role,
    suspensionReason: membership.tenant.suspensionReason,
  };
}

export function pickDefaultTenantId(memberships: PublicMembership[]): string | null {
  const platform = memberships.find((membership) => membership.tenantType === 'platform');
  return platform?.tenantId ?? memberships[0]?.tenantId ?? null;
}
