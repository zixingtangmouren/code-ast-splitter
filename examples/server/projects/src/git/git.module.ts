import { Module } from '@nestjs/common';
import { GitService } from './git.service';
import { ConfigModule } from '@nestjs/config';

@Module({
  providers: [GitService],
  exports: [GitService],
  imports: [
    ConfigModule.forRoot({
      envFilePath: '.env',
    }),
  ],
})
export class GitModule {}
