import { SetMetadata } from '@nestjs/common';
import type { Permission } from '@texthub/shared';

export const PERMISSIONS_KEY = 'texthub:permissions';
export const RequirePermissions = (...permissions: Permission[]) =>
  SetMetadata(PERMISSIONS_KEY, permissions);
