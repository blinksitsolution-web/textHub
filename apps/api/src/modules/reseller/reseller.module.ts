import { Module } from '@nestjs/common';
import { IdempotencyService } from './idempotency.service';
import { ResellerController } from './reseller.controller';
import { ResellerService } from './reseller.service';

@Module({
  controllers: [ResellerController],
  providers: [ResellerService, IdempotencyService],
})
export class ResellerModule {}
