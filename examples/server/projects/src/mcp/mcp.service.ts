import { Injectable } from '@nestjs/common';
import { McpServer } from '@modelcontextprotocol/sdk/server/mcp.js';
import { GitService } from '../git/git.service';
import { AppLoggerService } from '../common/logger/logger.service';

import readTextFileTool from './tools/read-text-file';
import directoryTreeTool from './tools/directory-tree';
import searchFilesTool from './tools/search-files';
import getFileInfoTool from './tools/get-file-info';
import grepTool from './tools/grep';
import checkRepoCacheTool from './tools/check-repo-cache';

@Injectable()
export class McpService {
  constructor(
    private readonly gitService: GitService,
    private readonly logger: AppLoggerService,
  ) {}

  getMcpServer() {
    const server = new McpServer(
      {
        name: 'code-search-mcp-server',
        version: '1.0.0',
        title: 'Code Search MCP Server (Microservice)',
      },
      { capabilities: { logging: {} } },
    );

    /** 检查仓库缓存 */
    const checkRepoCacheFunc = checkRepoCacheTool.createCheckRepoCacheFunc(
      this.gitService,
      this.logger,
    );

    server.registerTool(
      checkRepoCacheTool.toolName,
      {
        description: checkRepoCacheTool.toolDescription,
        inputSchema: checkRepoCacheTool.checkRepoCacheInputSchema.shape,
      },
      checkRepoCacheFunc,
    );

    /** 读取文件内容 */
    server.registerTool(
      readTextFileTool.toolName,
      {
        description: readTextFileTool.toolDescription,
        inputSchema: readTextFileTool.readFileInputSchema.shape,
      },
      readTextFileTool.func,
    );

    /** 读取目录树 */
    server.registerTool(
      directoryTreeTool.toolName,
      {
        description: directoryTreeTool.toolDescription,
        inputSchema: directoryTreeTool.directoryTreeInputSchema.shape,
      },
      directoryTreeTool.func,
    );

    /** 搜索文件 */
    server.registerTool(
      searchFilesTool.toolName,
      {
        description: searchFilesTool.toolDescription,
        inputSchema: searchFilesTool.searchFilesInputSchema.shape,
      },
      searchFilesTool.func,
    );

    /** 获取文件信息 */
    server.registerTool(
      getFileInfoTool.toolName,
      {
        description: getFileInfoTool.toolDescription,
        inputSchema: getFileInfoTool.getFileInfoInputSchema.shape,
      },
      getFileInfoTool.func,
    );

    /** Grep 搜索工具 */
    server.registerTool(
      grepTool.toolName,
      {
        description: grepTool.toolDescription,
        inputSchema: grepTool.grepInputSchema.shape,
      },
      grepTool.func,
    );

    return server;
  }
}
