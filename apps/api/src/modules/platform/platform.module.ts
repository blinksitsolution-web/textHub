import { Module } from '@nestjs/common';
import { AdminOpsController, PlatformController } from './platform.controller';
import { WorkspaceController } from './workspace.controller';

@Module({
  controllers: [PlatformController, AdminOpsController, WorkspaceController],
})
export class PlatformModule {}
