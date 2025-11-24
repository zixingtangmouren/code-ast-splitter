import { Module } from '@nestjs/common';
import { AppController } from './app.controller';
import { AppService } from './app.service';
import { AgentModule } from './agent/agent.module';
import { DocsModule } from './docs/docs.module';
import { ConfigModule } from '@nestjs/config';
import { GitService } from './git/git.service';
import { GitModule } from './git/git.module';
import { LoggerModule } from './common/logger/logger.module';
import { AnalysisModule } from './analysis/analysis.module';
import { TaskCenterModule } from './task-center/task-center.module';

@Module({
  controllers: [AppController],
  providers: [AppService, GitService],
  imports: [
    // 日志模块（放在最前面，确保最先初始化）
    LoggerModule,
    AgentModule,
    DocsModule,
    ConfigModule.forRoot({
      envFilePath: '.env',
    }),
    GitModule,
    AnalysisModule,
    TaskCenterModule,
  ],
})
export class AppModule {}
