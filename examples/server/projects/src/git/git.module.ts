import { Module } from '@nestjs/common';
import { GitService } from './git.service';
import { LoggerModule } from '../common/logger/logger.module';
import { AppLoggerService } from '../common/logger/logger.service';

@Module({
  imports: [LoggerModule],
  providers: [GitService, AppLoggerService],
  exports: [GitService],
})
export class GitModule {}
