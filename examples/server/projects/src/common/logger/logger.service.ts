import { Injectable, LoggerService as NestLoggerService } from '@nestjs/common';
import { WINSTON_MODULE_NEST_PROVIDER } from 'nest-winston';
import { Inject } from '@nestjs/common';
import type { Logger } from 'winston';

@Injectable()
export class AppLoggerService implements NestLoggerService {
  constructor(
    @Inject(WINSTON_MODULE_NEST_PROVIDER)
    private readonly winston: Logger,
  ) {}

  /**
   * 记录日志
   */
  log(message: string, context?: string) {
    this.winston.log(message, { context });
  }

  /**
   * 记录错误日志
   */
  error(message: string, trace?: string, context?: string) {
    this.winston.error(message, { trace, context });
  }

  /**
   * 记录警告日志
   */
  warn(message: string, context?: string) {
    this.winston.warn(message, { context });
  }

  /**
   * 记录调试日志
   */
  debug(message: string, context?: string) {
    this.winston.debug(message, { context });
  }

  /**
   * 记录详细日志
   */
  verbose(message: string, context?: string) {
    this.winston.verbose(message, { context });
  }

  /**
   * 记录 MCP 工具调用日志
   */
  logToolCall(toolName: string, args: unknown, context: string = 'MCP'): void {
    const sanitizedArgs = this.sanitizeArgs(args);
    this.log(
      `${toolName} - 入参: ${JSON.stringify(sanitizedArgs, null, 2)}`,
      context,
    );
  }

  /**
   * 记录 MCP 工具响应日志
   */
  logToolResponse(
    toolName: string,
    result: unknown,
    duration: number,
    context: string = 'MCP',
  ): void {
    const sanitizedResult = this.sanitizeResult(result);
    this.log(
      `${toolName} - 响应: ${JSON.stringify(sanitizedResult, null, 2)} (耗时: ${duration}ms)`,
      context,
    );
  }

  /**
   * 记录 MCP 工具错误日志
   */
  logToolError(
    toolName: string,
    error: string,
    duration: number,
    context: string = 'MCP',
  ): void {
    this.error(
      `${toolName} - 错误: ${error} (耗时: ${duration}ms)`,
      error,
      context,
    );
  }

  /**
   * 记录 HTTP 请求日志
   */
  logRequest(
    sessionId: string | undefined,
    method: string,
    requestId: string,
    params?: unknown,
    context: string = 'HTTP',
  ): void {
    const session = sessionId || 'new';
    this.log(
      `Request - Session: ${session}, Method: ${method}, ID: ${requestId}`,
      context,
    );
    if (params) {
      const sanitizedParams = this.sanitizeArgs(params);
      this.debug(
        `Request Params: ${JSON.stringify(sanitizedParams, null, 2)}`,
        context,
      );
    }
  }

  /**
   * 记录 HTTP 响应日志
   */
  logResponse(
    sessionId: string | undefined,
    method: string,
    requestId: string,
    response: unknown,
    context: string = 'HTTP',
  ): void {
    const session = sessionId || 'unknown';
    this.log(
      `Response - Session: ${session}, Method: ${method}, ID: ${requestId}`,
      context,
    );
    const sanitizedResponse = this.sanitizeResponse(response);
    this.debug(
      `Response Body: ${JSON.stringify(sanitizedResponse, null, 2)}`,
      context,
    );
  }

  /**
   * 脱敏处理入参，隐藏敏感信息如 accessToken
   */
  private sanitizeArgs(args: unknown): unknown {
    if (typeof args !== 'object' || args === null) {
      return args;
    }

    const sanitized = { ...args } as Record<string, unknown>;
    if (
      'accessToken' in sanitized &&
      typeof sanitized.accessToken === 'string'
    ) {
      const token = sanitized.accessToken;
      sanitized.accessToken =
        token.length > 8
          ? `${token.substring(0, 4)}****${token.substring(token.length - 4)}`
          : '****';
    }
    return sanitized;
  }

  /**
   * 处理返回值，如果内容太长则截断
   */
  private sanitizeResult(result: unknown): unknown {
    if (typeof result !== 'object' || result === null) {
      return result;
    }

    const resultObj = result as Record<string, unknown>;
    if ('content' in resultObj && Array.isArray(resultObj.content)) {
      const sanitizedContent = resultObj.content.map((item: unknown) => {
        if (
          typeof item === 'object' &&
          item !== null &&
          'text' in item &&
          typeof (item as { text: unknown }).text === 'string'
        ) {
          const text = (item as { text: string }).text;
          // 如果文本内容超过 1000 字符，则截断
          if (text.length > 1000) {
            return {
              ...item,
              text: `${text.substring(0, 1000)}... (已截断，总长度: ${text.length} 字符)`,
            };
          }
        }
        return item;
      });
      return {
        ...resultObj,
        content: sanitizedContent,
      };
    }
    return result;
  }

  /**
   * 处理响应内容，如果内容太长则截断
   */
  private sanitizeResponse(response: unknown): unknown {
    if (typeof response !== 'object' || response === null) {
      return response;
    }

    const responseObj = response as Record<string, unknown>;
    if (
      'result' in responseObj &&
      typeof responseObj.result === 'object' &&
      responseObj.result !== null
    ) {
      const result = responseObj.result as Record<string, unknown>;
      if ('content' in result && Array.isArray(result.content)) {
        const sanitizedContent = result.content.map((item: unknown) => {
          if (
            typeof item === 'object' &&
            item !== null &&
            'text' in item &&
            typeof (item as { text: unknown }).text === 'string'
          ) {
            const text = (item as { text: string }).text;
            // 如果文本内容超过 500 字符，则截断
            if (text.length > 500) {
              return {
                ...item,
                text: `${text.substring(0, 500)}... (已截断，总长度: ${text.length} 字符)`,
              };
            }
          }
          return item;
        });
        return {
          ...responseObj,
          result: {
            ...result,
            content: sanitizedContent,
          },
        };
      }
    }
    return response;
  }
}
