import { Controller, Get, Post, Req, Res } from '@nestjs/common';
import { SSEServerTransport } from '@modelcontextprotocol/sdk/server/sse.js';
import { StreamableHTTPServerTransport } from '@modelcontextprotocol/sdk/server/streamableHttp.js';
import { type Response, type Request } from 'express';
import { McpService } from './mcp.service';
import { AppLoggerService } from '../common/logger/logger.service';
import { isInitializeRequest } from '@modelcontextprotocol/sdk/types.js';
import { randomUUID } from 'crypto';

@Controller('mcp')
export class McpController {
  private transports: Record<
    string,
    SSEServerTransport | StreamableHTTPServerTransport
  > = {};

  constructor(
    private readonly mcpService: McpService,
    private readonly logger: AppLoggerService,
  ) {}

  /**
   * 脱敏处理请求参数
   */
  private sanitizeRequestParams(params: unknown): unknown {
    if (typeof params !== 'object' || params === null) {
      return params;
    }

    const sanitized = { ...params } as Record<string, unknown>;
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

  /**
   * 兼容旧版，返回 SSE 流
   */
  @Get('sse')
  async sseHandle(@Res() res: Response) {
    try {
      // 显式设置 SSE 响应头，确保在生产环境中正常工作
      res.setHeader('Content-Type', 'text/event-stream');
      res.setHeader('Cache-Control', 'no-cache, no-transform');
      res.setHeader('Connection', 'keep-alive');
      res.setHeader('X-Accel-Buffering', 'no'); // 禁用 Nginx 缓冲
      res.setHeader('Access-Control-Allow-Origin', '*'); // CORS 支持
      res.setHeader('Access-Control-Allow-Credentials', 'true');

      // 确保响应不被压缩（SSE 需要流式传输）
      res.setHeader('Content-Encoding', 'identity');

      const transport = new SSEServerTransport('/mcp/sse', res);
      const sessionId = transport.sessionId;
      this.transports[sessionId] = transport;

      // Set up onclose handler to clean up transport when closed
      transport.onclose = () => {
        this.logger.log(`SSE transport closed for session ${sessionId}`, 'SSE');
        delete this.transports[sessionId];
      };

      // Connect the transport to the MCP server
      const server = this.mcpService.getMcpServer();
      await server.connect(transport);

      this.logger.log(
        `Established SSE stream with session ID: ${sessionId}`,
        'SSE',
      );
    } catch (error) {
      const errorMessage =
        error instanceof Error ? error.message : String(error);
      this.logger.error('Error establishing SSE stream', errorMessage, 'SSE');
      if (!res.headersSent) {
        res.status(500).send('Error establishing SSE stream');
      }
    }
  }

  /**
   * 处理 SSE 传输的 POST 消息请求
   */
  @Post('sse')
  async ssePostHandle(@Req() req: Request, @Res() res: Response) {
    this.logger.log('Received POST request to /mcp/sse', 'SSE');

    // Extract session ID from URL query parameter or request body
    let sessionId = req.query.sessionId as string | undefined;
    if (!sessionId && typeof req.body === 'object' && req.body !== null) {
      const body = req.body as Record<string, unknown>;
      if ('sessionId' in body && typeof body.sessionId === 'string') {
        sessionId = body.sessionId;
      }
    }

    if (!sessionId) {
      this.logger.error(
        'No session ID provided in request',
        'No session ID',
        'SSE',
      );
      res.status(400).send('Missing sessionId parameter');
      return;
    }

    const transport = this.transports[sessionId];
    if (!transport) {
      this.logger.error(
        `No active transport found for session ID: ${sessionId}`,
        'Transport not found',
        'SSE',
      );
      res.status(404).send('Session not found');
      return;
    }

    try {
      // Handle the POST message with the transport
      await (transport as SSEServerTransport).handlePostMessage(
        req,
        res,
        req.body,
      );
    } catch (error) {
      const errorMessage =
        error instanceof Error ? error.message : String(error);
      this.logger.error('Error handling SSE POST request', errorMessage, 'SSE');
      if (!res.headersSent) {
        res.status(500).send('Error handling request');
      }
    }
  }

  @Post('message')
  async messagePostHandle(@Req() req: Request, @Res() res: Response) {
    this.logger.log('Received POST request to /messages', 'Message');

    // Extract session ID from URL query parameter
    // In the SSE protocol, this is added by the client based on the endpoint event
    const sessionId = req.query.sessionId as string | undefined;

    if (!sessionId) {
      this.logger.error(
        'No session ID provided in request URL',
        'No session ID',
        'Message',
      );
      res.status(400).send('Missing sessionId parameter');
      return;
    }

    const transport = this.transports[sessionId];
    if (!transport) {
      this.logger.error(
        `No active transport found for session ID: ${sessionId}`,
        'Transport not found',
        'Message',
      );
      res.status(404).send('Session not found');
      return;
    }

    try {
      // Handle the POST message with the transport
      await (transport as SSEServerTransport).handlePostMessage(
        req,
        res,
        req.body,
      );
    } catch (error) {
      const errorMessage =
        error instanceof Error ? error.message : String(error);
      this.logger.error('Error handling request', errorMessage, 'Message');
      if (!res.headersSent) {
        res.status(500).send('Error handling request');
      }
    }
  }

  @Get('streamableHttp')
  httpGetHandle() {
    return 'ok';
  }

  @Post('streamableHttp')
  async httpPostHandle(@Req() req: Request, @Res() res: Response) {
    const sessionId = req.headers['mcp-session-id'] as string | undefined;
    const body = req.body as
      | { id?: unknown; method?: unknown; params?: unknown }
      | undefined;
    const requestId =
      typeof body?.id === 'string' || typeof body?.id === 'number'
        ? String(body.id)
        : 'unknown';
    const method = typeof body?.method === 'string' ? body.method : 'unknown';

    // 记录请求日志
    this.logger.logRequest(sessionId, method, requestId, body?.params, 'HTTP');

    // 创建一个响应拦截器来记录响应
    const originalJson = res.json.bind(res) as (body: unknown) => Response;
    res.json = (responseBody: unknown) => {
      // 记录响应日志
      this.logger.logResponse(
        sessionId,
        method,
        requestId,
        responseBody,
        'HTTP',
      );
      return originalJson(responseBody);
    };

    if (sessionId) {
      this.logger.log(`Received MCP request for session: ${sessionId}`, 'HTTP');
    } else {
      this.logger.debug('Request body:', 'HTTP');
    }

    try {
      let transport: StreamableHTTPServerTransport;
      if (sessionId && this.transports[sessionId]) {
        // Reuse existing transport
        transport = this.transports[sessionId] as StreamableHTTPServerTransport;
      } else if (!sessionId && isInitializeRequest(body)) {
        // New initialization request
        // const eventStore = new InMemoryEventStore();
        transport = new StreamableHTTPServerTransport({
          sessionIdGenerator: () => randomUUID(),
          // eventStore, // Enable resumability
          onsessioninitialized: (sessionId) => {
            // Store the transport by session ID when session is initialized
            // This avoids race conditions where requests might come in before the session is stored
            this.logger.log(
              `Session initialized with ID: ${sessionId}`,
              'HTTP',
            );
            this.transports[sessionId] = transport;
          },
        });

        // Set up onclose handler to clean up transport when closed
        transport.onclose = () => {
          const sid = transport.sessionId;
          if (sid && this.transports[sid]) {
            this.logger.log(
              `Transport closed for session ${sid}, removing from transports map`,
              'HTTP',
            );
            delete this.transports[sid];
          }
        };

        // Connect the transport to the MCP server BEFORE handling the request
        // so responses can flow back through the same transport
        const server = this.mcpService.getMcpServer();
        await server.connect(transport);

        await transport.handleRequest(req, res, body);
        return; // Already handled
      } else {
        // Invalid request - no session ID or not initialization request
        res.status(400).json({
          jsonrpc: '2.0',
          error: {
            code: -32000,
            message: 'Bad Request: No valid session ID provided',
          },
          id: null,
        });
        return;
      }

      // Handle the request with existing transport - no need to reconnect
      // The existing transport is already connected to the server
      await transport.handleRequest(req, res, body);
    } catch (error) {
      const errorMessage =
        error instanceof Error ? error.message : String(error);
      this.logger.error('Error handling MCP request', errorMessage, 'HTTP');
      if (!res.headersSent) {
        res.status(500).json({
          jsonrpc: '2.0',
          error: {
            code: -32603,
            message: 'Internal server error',
          },
          id: null,
        });
      }
    }
  }
}
