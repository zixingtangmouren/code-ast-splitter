import { Module } from '@nestjs/common';
import { AnalysisController } from './analysis.controller';
import { AnalysisService } from './analysis.service';
import { AgentModule } from 'src/agent/agent.module';
import { TaskCenterModule } from 'src/task-center/task-center.module';

@Module({
  controllers: [AnalysisController],
  providers: [AnalysisService],
  imports: [AgentModule, TaskCenterModule],
})
export class AnalysisModule {}
