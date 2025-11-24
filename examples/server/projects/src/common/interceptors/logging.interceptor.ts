import {
  Injectable,
  NestInterceptor,
  ExecutionContext,
  CallHandler,
} from '@nestjs/common';
import { Observable } from 'rxjs';
import { tap } from 'rxjs/operators';
import { Request, Response } from 'express';
import { LoggerService } from '../logger/logger.service';

/**
 * 日志拦截器
 * 记录所有 HTTP 请求和响应的详细信息
 */
@Injectable()
export class LoggingInterceptor implements NestInterceptor {
  constructor(private readonly logger: LoggerService) {}

  intercept(context: ExecutionContext, next: CallHandler): Observable<any> {
    const ctx = context.switchToHttp();
    const request = ctx.getRequest<Request>();
    const response = ctx.getResponse<Response>();
    const { method, url, ip, body, query, params } = request;
    const userAgent = request.get('user-agent') || '';
    const startTime = Date.now();

    // 记录请求信息
    this.logger.log(`收到请求: ${method} ${url}`, 'HTTP');

    // 记录请求详情（调试级别）
    this.logger.debug(`请求详情 - IP: ${ip}, User-Agent: ${userAgent}`, 'HTTP');

    if (Object.keys(body || {}).length > 0) {
      this.logger.debug(`请求体: ${JSON.stringify(body)}`, 'HTTP');
    }

    if (Object.keys(query || {}).length > 0) {
      this.logger.debug(`查询参数: ${JSON.stringify(query)}`, 'HTTP');
    }

    if (Object.keys(params || {}).length > 0) {
      this.logger.debug(`路由参数: ${JSON.stringify(params)}`, 'HTTP');
    }

    return next.handle().pipe(
      tap({
        next: (data) => {
          const duration = Date.now() - startTime;
          const statusCode = response.statusCode;

          // 记录响应信息
          this.logger.logRequest(method, url, statusCode, duration);

          // 如果响应时间过长，记录警告
          if (duration > 1000) {
            this.logger.warn(
              `慢请求检测: ${method} ${url} - ${duration}ms`,
              'HTTP',
            );
          }
        },
        error: (error) => {
          const duration = Date.now() - startTime;
          const statusCode = response.statusCode || 500;

          // 记录错误响应
          this.logger.error(
            `请求错误: ${method} ${url} ${statusCode} - ${duration}ms`,
            error.stack,
            'HTTP',
          );
        },
      }),
    );
  }
}
