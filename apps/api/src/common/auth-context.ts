import type { MembershipRole, Permission, TenantStatus, TenantType } from '@texthub/shared';

export interface AuthContext {
  user: { id: string; email: string; fullName: string; status: string };
  tenant: {
    id: string;
    name: string;
    slug: string;
    type: TenantType;
    status: TenantStatus;
    parentId: string | null;
    suspensionReason: string | null;
  };
  membership: { id: string; role: MembershipRole };
  permissions: Permission[];
}

export interface RequestMeta {
  ipAddress?: string;
  userAgent?: string;
}
