export interface MembershipSummary {
  tenantId: string;
  tenantName: string;
  tenantSlug: string;
  tenantType: 'platform' | 'direct' | 'reseller' | 'child';
  tenantStatus: 'pending' | 'active' | 'suspended' | 'rejected';
  role: string;
  suspensionReason: string | null;
}

export interface Session {
  user: {
    id: string;
    email: string;
    fullName: string;
    phoneE164: string | null;
    status: string;
    emailVerifiedAt?: string | null;
    mfaEnabled?: boolean;
  };
  tenant: {
    id: string;
    name: string;
    slug: string;
    type: MembershipSummary['tenantType'];
    status: MembershipSummary['tenantStatus'];
    suspensionReason: string | null;
  };
  role: string;
  permissions: string[];
  memberships: MembershipSummary[];
}

export interface WalletView {
  id: string;
  tenantId: string;
  currency: string;
  status: string;
  availablePesewas: string;
  reservedPesewas: string;
  availableFormatted: string;
  reservedFormatted: string;
  ledgerNote: string;
}

export interface AuditItem {
  id: string;
  action: string;
  entityType: string;
  actorEmail: string | null;
  actorName: string | null;
  targetTenantName: string | null;
  createdAt: string;
}

export interface TenantListItem {
  id: string;
  name: string;
  slug: string;
  type: string;
  status: string;
  parent: { id: string; name: string; type: string } | null;
  suspensionReason: string | null;
  createdAt: string;
}

export interface ChildAccount {
  id: string;
  name: string;
  slug: string;
  status: string;
  createdAt: string;
  owner: { fullName: string; email: string } | null;
}

export interface MemberItem {
  id: string;
  role: string;
  createdAt: string;
  user: { fullName: string; email: string };
}
