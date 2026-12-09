import { Module } from '@nestjs/common';
import { APP_GUARD } from '@nestjs/core';
import { JwtModule } from '@nestjs/jwt';
import { ThrottlerGuard, ThrottlerModule } from '@nestjs/throttler';
import { AppConfigModule } from './config/app-config.module';
import { readEnv } from './config/env';
import { JwtAuthGuard } from './common/jwt-auth.guard';
import { PermissionsGuard } from './common/permissions.guard';
import { PrismaModule } from './prisma/prisma.module';
import { ProvidersModule } from './providers/providers.module';
import { AdminModule } from './modules/admin/admin.module';
import { AuditModule } from './modules/audit/audit.module';
import { AuthModule } from './modules/auth/auth.module';
import { HealthModule } from './modules/health/health.module';
import { ResellerModule } from './modules/reseller/reseller.module';
import { TenantsModule } from './modules/tenants/tenants.module';
import { WalletModule } from './modules/wallet/wallet.module';
import { PlatformModule } from './modules/platform/platform.module';
import { OwnerModule } from './modules/owner/owner.module';

const guards = [
  { provide: APP_GUARD, useClass: JwtAuthGuard },
  { provide: APP_GUARD, useClass: PermissionsGuard },
  ...(process.env.NODE_ENV === 'test' ? [] : [{ provide: APP_GUARD, useClass: ThrottlerGuard }]),
];

@Module({
  imports: [
    ThrottlerModule.forRoot({ throttlers: [{ ttl: 60000, limit: 300 }] }),
    JwtModule.registerAsync({
      global: true,
      useFactory: () => {
        const env = readEnv();
        return {
          secret: env.JWT_ACCESS_SECRET,
          signOptions: {
            expiresIn: env.JWT_ACCESS_TTL_SECONDS,
            issuer: 'texthub',
            audience: 'texthub-api',
          },
        };
      },
    }),
    AppConfigModule,
    PrismaModule,
    AuditModule,
    AuthModule,
    TenantsModule,
    AdminModule,
    ResellerModule,
    WalletModule,
    PlatformModule,
    OwnerModule,
    HealthModule,
    ProvidersModule,
  ],
  providers: guards,
})
export class AppModule {}
