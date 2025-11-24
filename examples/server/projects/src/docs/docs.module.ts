import { Module } from '@nestjs/common';
import { DocsService } from './docs.service';
import { DocsController } from './docs.controller';
import { GitModule } from 'src/git/git.module';
import { TaskCenterModule } from 'src/task-center/task-center.module';

@Module({
  controllers: [DocsController],
  providers: [DocsService],
  imports: [GitModule, TaskCenterModule],
})
export class DocsModule {}
