import { Module } from '@nestjs/common';
import { AppController } from './app.controller';
import { AppService } from './app.service';
import { McpModule } from './mcp/mcp.module';
import { GitModule } from './git/git.module';
import { LoggerModule } from './common/logger/logger.module';

@Module({
  imports: [LoggerModule, McpModule, GitModule],
  controllers: [AppController],
  providers: [AppService],
})
export class AppModule {}
