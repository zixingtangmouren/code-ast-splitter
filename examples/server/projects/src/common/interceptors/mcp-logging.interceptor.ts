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
 * MCP 日志拦截器
 * 专门用于记录 MCP Controller 的请求和响应信息
 */
@Injectable()
export class McpLoggingInterceptor implements NestInterceptor {
  constructor(private readonly logger: LoggerService) {}

  intercept(context: ExecutionContext, next: CallHandler): Observable<any> {
    const ctx = context.switchToHttp();
    const request = ctx.getRequest<Request>();
    const response = ctx.getResponse<Response>();
    const { method, url, body } = request;
    const sessionId = request.headers['mcp-session-id'] as string | undefined;
    const startTime = Date.now();

    // 记录 MCP 请求信息
    this.logger.log(
      `MCP 请求: ${method} ${url} ${sessionId ? `[Session: ${sessionId}]` : '[新会话]'}`,
      'MCP',
    );

    // 记录请求体详情
    if (body) {
      const { jsonrpc, method: rpcMethod, id } = body;
      this.logger.debug(
        `MCP 请求详情 - JSON-RPC: ${jsonrpc}, Method: ${rpcMethod}, ID: ${id}`,
        'MCP',
      );

      // 记录完整请求体（用于调试）
      this.logger.verbose(`MCP 请求体: ${JSON.stringify(body)}`, 'MCP');
    }

    // 拦截响应
    const originalJson = response.json.bind(response);
    const originalSend = response.send.bind(response);

    // 包装 response.json 方法
    response.json = function (data: any) {
      const duration = Date.now() - startTime;
      const statusCode = response.statusCode;

      // 记录响应信息
      this.logger.logRequest(method, url, statusCode, duration);
      this.logger.debug(
        `MCP 响应数据: ${JSON.stringify(data).substring(0, 500)}...`,
        'MCP',
      );

      return originalJson(data);
    }.bind(this);

    // 包装 response.send 方法
    response.send = function (data: any) {
      const duration = Date.now() - startTime;
      const statusCode = response.statusCode;

      // 记录响应信息
      this.logger.logRequest(method, url, statusCode, duration);

      // 尝试解析响应数据
      try {
        const responseData = typeof data === 'string' ? JSON.parse(data) : data;
        this.logger.debug(
          `MCP 响应数据: ${JSON.stringify(responseData).substring(0, 500)}...`,
          'MCP',
        );
      } catch (e) {
        this.logger.debug(
          `MCP 响应数据: ${String(data).substring(0, 500)}...`,
          'MCP',
        );
      }

      return originalSend(data);
    }.bind(this);

    return next.handle().pipe(
      tap({
        next: () => {
          // 如果响应已经通过 json() 或 send() 发送，这里就不需要再记录了
          const duration = Date.now() - startTime;
          if (duration > 1000) {
            this.logger.warn(
              `MCP 慢请求检测: ${method} ${url} - ${duration}ms`,
              'MCP',
            );
          }
        },
        error: (error) => {
          const duration = Date.now() - startTime;
          const statusCode = response.statusCode || 500;

          // 记录错误响应
          this.logger.error(
            `MCP 请求错误: ${method} ${url} ${statusCode} - ${duration}ms`,
            error.stack,
            'MCP',
          );
        },
      }),
    );
  }
}
