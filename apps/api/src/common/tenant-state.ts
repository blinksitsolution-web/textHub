import { ForbiddenException } from '@nestjs/common';
import type { TenantStatus } from '@texthub/shared';

export function assertTenantOperational(status: TenantStatus): void {
  if (status === 'pending') {
    throw new ForbiddenException('This organisation is awaiting approval.');
  }
  if (status === 'suspended') {
    throw new ForbiddenException('This organisation is suspended.');
  }
  if (status === 'rejected') {
    throw new ForbiddenException('This organisation was rejected.');
  }
}
