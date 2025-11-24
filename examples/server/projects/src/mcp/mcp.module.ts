import { Module } from '@nestjs/common';
import { McpController } from './mcp.controller';
import { McpService } from './mcp.service';
import { GitModule } from '../git/git.module';
import { LoggerModule } from '../common/logger/logger.module';
import { AppLoggerService } from '../common/logger/logger.service';

@Module({
  imports: [LoggerModule, GitModule],
  controllers: [McpController],
  providers: [McpService, AppLoggerService],
})
export class McpModule {}
