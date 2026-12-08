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
  SettingsRead: 'settings:read',
  SettingsUpdate: 'settings:update',
  CampaignsRead: 'campaigns:read',
  ContactsRead: 'contacts:read',
  ReportsRead: 'reports:read',
  SenderIdsRead: 'sender-ids:read',
  DeveloperRead: 'developer:read',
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
    P.AuditReadPlatform,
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
  ],
  platform_support: [
    P.TenantRead,
    P.SettingsRead,
    P.MembersRead,
    P.AuditRead,
    P.AuditReadPlatform,
    P.AdminTenantsRead,
    P.AdminProvidersRead,
  ],
  owner: [
    ...workspaceRead,
    P.TenantUpdate,
    P.SettingsUpdate,
    P.MembersManage,
    P.ChildrenRead,
    P.ChildrenCreate,
  ],
  admin: [
    ...workspaceRead,
    P.TenantUpdate,
    P.SettingsUpdate,
    P.MembersManage,
    P.ChildrenRead,
    P.ChildrenCreate,
  ],
  finance: [P.TenantRead, P.WalletRead, P.ReportsRead, P.SettingsRead, P.AuditRead],
  developer: [
    P.TenantRead,
    P.DeveloperRead,
    P.SettingsRead,
    P.ReportsRead,
    P.SenderIdsRead,
    P.WalletRead,
  ],
  operator: [
    P.TenantRead,
    P.CampaignsRead,
    P.ContactsRead,
    P.ReportsRead,
    P.SenderIdsRead,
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

const resellerOnly = new Set<Permission>([P.ChildrenRead, P.ChildrenCreate]);
const platformOnly = new Set<Permission>([
  P.AdminTenantsRead,
  P.AdminTenantsApprove,
  P.AdminTenantsSuspend,
  P.AdminProvidersRead,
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
