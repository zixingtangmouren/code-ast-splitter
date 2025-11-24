import { Global, Module } from '@nestjs/common';
import { WinstonModule } from 'nest-winston';
import { createLoggerConfig } from './logger.config';
import { LoggerService } from './logger.service';
import { LoggingInterceptor } from '../interceptors/logging.interceptor';

/**
 * 日志模块
 * 提供全局日志功能
 * @Global 装饰器使得该模块在整个应用中全局可用
 */
@Global()
@Module({
  imports: [WinstonModule.forRoot(createLoggerConfig())],
  providers: [LoggerService, LoggingInterceptor],
  exports: [LoggerService, LoggingInterceptor, WinstonModule],
})
export class LoggerModule {}
