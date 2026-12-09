export const TenantTypes = ['platform', 'direct', 'reseller', 'child'] as const;
export type TenantType = (typeof TenantTypes)[number];

export const TenantStatuses = ['pending', 'active', 'suspended', 'rejected'] as const;
export type TenantStatus = (typeof TenantStatuses)[number];

export const MembershipRoles = [
  'platform_owner',
  'platform_admin',
  'platform_support',
  'owner',
  'admin',
  'finance',
  'developer',
  'operator',
  'viewer',
] as const;
export type MembershipRole = (typeof MembershipRoles)[number];

export const Permissions = {
  TenantRead: 'tenant:read',
  TenantUpdate: 'tenant:update',
  MembersRead: 'members:read',
  MembersManage: 'members:manage',
  ChildrenRead: 'children:read',
  ChildrenCreate: 'children:create',
  WalletRead: 'wallet:read',
  AuditRead: 'audit:read',
  AuditReadPlatform: 'audit:read:platform',
  AdminTenantsRead: 'admin:tenants:read',
  AdminTenantsApprove: 'admin:tenants:approve',
  AdminTenantsSuspend: 'admin:tenants:suspend',
  AdminProvidersRead: 'admin:providers:read',
  AdminProvidersManage: 'admin:providers:manage',
  AdminAnalytics: 'admin:analytics',
  AdminSettings: 'admin:settings',
  WalletAdjust: 'wallet:adjust',
  SenderIdsReview: 'sender-ids:review',
  AdminImpersonate: 'admin:impersonate',
  AdminOps: 'admin:ops',
  AdminOpsManage: 'admin:ops:manage',
  AdminFinance: 'admin:finance',
  AdminSupport: 'admin:support',
  SettingsRead: 'settings:read',
  SettingsUpdate: 'settings:update',
  CampaignsRead: 'campaigns:read',
  CampaignsManage: 'campaigns:manage',
  ContactsRead: 'contacts:read',
  ContactsManage: 'contacts:manage',
  MessagesSend: 'messages:send',
  InboxRead: 'inbox:read',
  ReportsRead: 'reports:read',
  SenderIdsRead: 'sender-ids:read',
  SenderIdsManage: 'sender-ids:manage',
  DeveloperRead: 'developer:read',
  DeveloperManage: 'developer:manage',
  WalletTopUp: 'wallet:topup',
  PricingManage: 'pricing:manage',
  ChildrenFund: 'children:fund',
  BrandingManage: 'branding:manage',
} as const;

export type Permission = (typeof Permissions)[keyof typeof Permissions];

const P = Permissions;

const workspaceRead: Permission[] = [
  P.TenantRead,
  P.WalletRead,
  P.SettingsRead,
  P.CampaignsRead,
  P.ContactsRead,
  P.ReportsRead,
  P.SenderIdsRead,
  P.DeveloperRead,
  P.AuditRead,
  P.MembersRead,
  P.InboxRead,
];

const workspaceOperate: Permission[] = [
  ...workspaceRead,
  P.MessagesSend,
  P.CampaignsManage,
  P.ContactsManage,
  P.SenderIdsManage,
  P.WalletTopUp,
];

const rolePermissions: Record<MembershipRole, Permission[]> = {
  platform_owner: [
    ...workspaceRead,
    P.TenantUpdate,
    P.SettingsUpdate,
    P.MembersManage,
    P.AdminTenantsRead,
    P.AdminTenantsApprove,
    P.AdminTenantsSuspend,
    P.AdminProvidersRead,
    P.AdminProvidersManage,
    P.AdminAnalytics,
    P.AdminSettings,
    P.WalletAdjust,
    P.SenderIdsReview,
    P.AdminImpersonate,
    P.AdminOps,
    P.AdminOpsManage,
    P.AdminFinance,
    P.AdminSupport,
    P.AuditReadPlatform,
    P.ReportsRead,
  ],
  platform_admin: [
    P.TenantRead,
    P.SettingsRead,
    P.MembersRead,
    P.AuditRead,
    P.AuditReadPlatform,
    P.AdminTenantsRead,
    P.AdminTenantsApprove,
    P.AdminTenantsSuspend,
    P.AdminProvidersRead,
    P.AdminProvidersManage,
    P.AdminAnalytics,
    P.AdminSettings,
    P.WalletAdjust,
    P.SenderIdsReview,
    P.AdminOps,
    P.AdminFinance,
    P.AdminSupport,
    P.ReportsRead,
  ],
  platform_support: [
    P.TenantRead,
    P.SettingsRead,
    P.MembersRead,
    P.AuditRead,
    P.AuditReadPlatform,
    P.AdminTenantsRead,
    P.AdminProvidersRead,
    P.AdminAnalytics,
    P.AdminOps,
    P.AdminSupport,
    P.ReportsRead,
    P.SenderIdsRead,
  ],
  owner: [
    ...workspaceOperate,
    P.TenantUpdate,
    P.SettingsUpdate,
    P.MembersManage,
    P.DeveloperManage,
    P.ChildrenRead,
    P.ChildrenCreate,
    P.ChildrenFund,
    P.PricingManage,
    P.BrandingManage,
  ],
  admin: [
    ...workspaceOperate,
    P.TenantUpdate,
    P.SettingsUpdate,
    P.MembersManage,
    P.DeveloperManage,
    P.ChildrenRead,
    P.ChildrenCreate,
    P.ChildrenFund,
    P.PricingManage,
    P.BrandingManage,
  ],
  finance: [
    P.TenantRead,
    P.WalletRead,
    P.WalletTopUp,
    P.ReportsRead,
    P.SettingsRead,
    P.AuditRead,
    P.CampaignsRead,
  ],
  developer: [
    P.TenantRead,
    P.DeveloperRead,
    P.DeveloperManage,
    P.SettingsRead,
    P.ReportsRead,
    P.SenderIdsRead,
    P.WalletRead,
    P.MessagesSend,
    P.InboxRead,
  ],
  operator: [
    P.TenantRead,
    P.CampaignsRead,
    P.CampaignsManage,
    P.ContactsRead,
    P.ContactsManage,
    P.MessagesSend,
    P.InboxRead,
    P.ReportsRead,
    P.SenderIdsRead,
    P.SenderIdsManage,
    P.SettingsRead,
    P.WalletRead,
  ],
  viewer: [
    P.TenantRead,
    P.CampaignsRead,
    P.ContactsRead,
    P.ReportsRead,
    P.WalletRead,
    P.SenderIdsRead,
    P.SettingsRead,
  ],
};

const resellerOnly = new Set<Permission>([
  P.ChildrenRead,
  P.ChildrenCreate,
  P.ChildrenFund,
  P.PricingManage,
  P.BrandingManage,
]);
const platformOnly = new Set<Permission>([
  P.AdminTenantsRead,
  P.AdminTenantsApprove,
  P.AdminTenantsSuspend,
  P.AdminProvidersRead,
  P.AdminProvidersManage,
  P.AdminAnalytics,
  P.AdminSettings,
  P.WalletAdjust,
  P.SenderIdsReview,
  P.AdminImpersonate,
  P.AdminOps,
  P.AdminOpsManage,
  P.AdminFinance,
  P.AdminSupport,
  P.AuditReadPlatform,
]);

export function permissionsForRole(role: MembershipRole, tenantType: TenantType): Permission[] {
  return (rolePermissions[role] ?? []).filter((permission) => {
    if (resellerOnly.has(permission) && tenantType !== 'reseller') return false;
    if (platformOnly.has(permission) && tenantType !== 'platform') return false;
    return true;
  });
}

const assignableByOwner: MembershipRole[] = ['admin', 'finance', 'developer', 'operator', 'viewer'];
const assignableByAdmin: MembershipRole[] = ['finance', 'developer', 'operator', 'viewer'];

export function assignableRoles(actorRole: MembershipRole): MembershipRole[] {
  if (actorRole === 'owner') return assignableByOwner;
  if (actorRole === 'admin') return assignableByAdmin;
  return [];
}
