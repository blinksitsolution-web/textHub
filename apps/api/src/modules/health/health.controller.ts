import { Controller, Get, ServiceUnavailableException } from '@nestjs/common';
import { ApiOperation, ApiTags } from '@nestjs/swagger';
import Redis from 'ioredis';
import { AppConfig } from '../../config/app-config.service';
import { Public } from '../../common/public.decorator';
import { PrismaService } from '../../prisma/prisma.service';

@ApiTags('health')
@Controller('health')
export class HealthController {
  constructor(
    private readonly prisma: PrismaService,
    private readonly config: AppConfig,
  ) {}

  @Public()
  @Get()
  @ApiOperation({ summary: 'Liveness of Postgres and Redis' })
  async health() {
    let postgres: 'ok' | 'error' = 'ok';
    try {
      await this.prisma.$queryRaw`SELECT 1`;
    } catch {
      postgres = 'error';
    }

    const redis = await this.pingRedis();
    if (postgres !== 'ok') {
      throw new ServiceUnavailableException({
        status: 'degraded',
        postgres,
        redis,
        service: 'texthub-api',
      });
    }
    return { status: 'ok', postgres, redis, service: 'texthub-api' };
  }

  private async pingRedis(): Promise<'ok' | 'unavailable'> {
    const redis = new Redis(this.config.env.REDIS_URL, {
      maxRetriesPerRequest: 1,
      connectTimeout: 1000,
      enableOfflineQueue: false,
      lazyConnect: true,
      retryStrategy: () => null,
    });
    redis.on('error', () => undefined);
    try {
      await redis.connect();
      const pong = await redis.ping();
      return pong === 'PONG' ? 'ok' : 'unavailable';
    } catch {
      return 'unavailable';
    } finally {
      redis.disconnect();
    }
  }
}
