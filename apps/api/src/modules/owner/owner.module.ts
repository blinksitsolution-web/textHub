import { Module } from '@nestjs/common';
import { AuthModule } from '../auth/auth.module';
import { OwnerController } from './owner.controller';
import { OwnerDeskController } from './owner-desk.controller';

@Module({
  imports: [AuthModule],
  controllers: [OwnerController, OwnerDeskController],
})
export class OwnerModule {}
