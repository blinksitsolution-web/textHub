import {
  BadRequestException,
  CanActivate,
  ExecutionContext,
  ForbiddenException,
  Injectable,
  UnauthorizedException,
} from '@nestjs/common';
import { Reflector } from '@nestjs/core';
import { JwtService } from '@nestjs/jwt';
import { createHash } from 'crypto';
import {
  permissionsForRole,
  type MembershipRole,
  type Permission,
  type TenantStatus,
  type TenantType,
} from '@texthub/shared';
import { Permissions } from '@texthub/shared';
import { PrismaService } from '../prisma/prisma.service';
import type { AuthedRequest } from './current-auth.decorator';
import { IS_PUBLIC } from './public.decorator';

@Injectable()
export class JwtAuthGuard implements CanActivate {
  constructor(
    private readonly reflector: Reflector,
    private readonly jwt: JwtService,
    private readonly prisma: PrismaService,
  ) {}

  async canActivate(context: ExecutionContext): Promise<boolean> {
    const isPublic = this.reflector.getAllAndOverride<boolean>(IS_PUBLIC, [
      context.getHandler(),
      context.getClass(),
    ]);
    if (isPublic) return true;

    const request = context.switchToHttp().getRequest<AuthedRequest>();
    const token = this.extractToken(request);
    if (!token) throw new UnauthorizedException('Authentication is required.');
    if (token.startsWith('thub_')) return this.activateApiKey(request, token);

    let payload: { sub?: string };
    try {
      payload = await this.jwt.verifyAsync(token, { issuer: 'texthub', audience: 'texthub-api' });
    } catch {
      throw new UnauthorizedException('Authentication is required.');
    }
    if (!payload.sub) throw new UnauthorizedException('Authentication is required.');

    const user = await this.prisma.user.findUnique({ where: { id: payload.sub } });
    if (!user || user.status !== 'active') {
      throw new UnauthorizedException('Authentication is required.');
    }

    const memberships = await this.prisma.membership.findMany({
      where: { userId: user.id, status: 'active' },
      include: { tenant: true },
    });
    const header = request.header('x-tenant-id')?.trim();
    const membership = header
      ? memberships.find((item) => item.tenantId === header)
      : memberships.length === 1
        ? memberships[0]
        : undefined;

    if (header && !membership) {
      throw new ForbiddenException('You do not have access to this organisation.');
    }
    if (!membership) {
      throw new BadRequestException('Select an organisation with the X-Tenant-Id header.');
    }

    const role = membership.role as MembershipRole;
    const tenantType = membership.tenant.type as TenantType;
    let permissions = permissionsForRole(role, tenantType);
    if (tenantType === 'platform' && role !== 'platform_owner') {
      const grant = await this.prisma.platformGrant.findUnique({
        where: { userId: user.id },
        include: { role: true },
      });
      if (grant) permissions = grant.role.permissions as Permission[];
    }
    request.auth = {
      user: { id: user.id, email: user.email, fullName: user.fullName, status: user.status },
      tenant: {
        id: membership.tenant.id,
        name: membership.tenant.name,
        slug: membership.tenant.slug,
        type: tenantType,
        status: membership.tenant.status as TenantStatus,
        parentId: membership.tenant.parentId,
        suspensionReason: membership.tenant.suspensionReason,
      },
      membership: { id: membership.id, role },
      permissions,
    };
    return true;
  }

  private async activateApiKey(request: AuthedRequest, token: string): Promise<boolean> {
    const key = await this.prisma.apiKey.findUnique({
      where: { keyHash: createHash('sha256').update(token).digest('hex') },
      include: { tenant: true, createdBy: true },
    });
    if (!key || key.revokedAt || (key.expiresAt && key.expiresAt.getTime() < Date.now())) {
      throw new UnauthorizedException('Authentication is required.');
    }
    if (key.createdBy.status !== 'active' || key.tenant.status !== 'active') {
      throw new ForbiddenException('This organisation is suspended.');
    }
    const ip = request.ip ?? '';
    if (key.ipAllowList.length > 0 && !key.ipAllowList.includes(ip)) {
      throw new ForbiddenException('This API key is not allowed from this address.');
    }
    const header = request.header('x-tenant-id')?.trim();
    if (header && header !== key.tenantId) {
      throw new ForbiddenException('You do not have access to this organisation.');
    }
    request.auth = {
      user: {
        id: key.createdBy.id,
        email: key.createdBy.email,
        fullName: key.createdBy.fullName,
        status: key.createdBy.status,
      },
      tenant: {
        id: key.tenant.id,
        name: key.tenant.name,
        slug: key.tenant.slug,
        type: key.tenant.type as TenantType,
        status: key.tenant.status as TenantStatus,
        parentId: key.tenant.parentId,
        suspensionReason: key.tenant.suspensionReason,
      },
      membership: { id: key.id, role: 'developer' },
      permissions: permissionsForApiKey(key.scopes),
    };
    await this.prisma.apiKey.update({ where: { id: key.id }, data: { lastUsedAt: new Date() } });
    return true;
  }

  private extractToken(request: AuthedRequest): string | undefined {
    const header = request.headers.authorization;
    if (typeof header === 'string' && header.startsWith('Bearer ')) {
      return header.slice('Bearer '.length).trim();
    }
    const cookie = request.cookies?.texthub_access;
    return typeof cookie === 'string' && cookie.length > 0 ? cookie : undefined;
  }
}

function permissionsForApiKey(scopes: string[]): Permission[] {
  const granted = new Set<Permission>();
  if (scopes.includes('send') || scopes.includes('otp')) granted.add(Permissions.MessagesSend);
  if (scopes.includes('balance')) granted.add(Permissions.WalletRead);
  if (scopes.includes('status')) {
    granted.add(Permissions.ReportsRead);
    granted.add(Permissions.CampaignsRead);
  }
  return [...granted];
}
