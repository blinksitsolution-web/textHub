import { Module } from '@nestjs/common';
import { AdminOpsController, PlatformController } from './platform.controller';

@Module({
  controllers: [PlatformController, AdminOpsController],
})
export class PlatformModule {}
