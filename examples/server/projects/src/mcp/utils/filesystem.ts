import fs from 'fs/promises';
import z from 'zod';
import path from 'path';
import { minimatch } from 'minimatch';
import {
  FileHelpers,
  getFileStats,
  PathHelpers,
  searchFilesWithValidation,
} from './filesystem-helpers';

// Schema definitions (publicly reused by tools)
const ReadTextFileArgsSchema = z.object({
  path: z.string(),
  tail: z
    .number()
    .optional()
    .describe('If provided, returns only the last N lines of the file'),
  head: z
    .number()
    .optional()
    .describe('If provided, returns only the first N lines of the file'),
});

const DirectoryTreeArgsSchema = z.object({
  path: z.string(),
  excludePatterns: z.array(z.string()).optional().default([]),
  maxDepth: z
    .union([
      z.number(),
      z.literal('all'),
      z.string(), // 接受字符串（包括数字字符串），会在函数内部转换
    ])
    .optional()
    .default(5)
    .describe('最大递归深度，默认为 5，传 "all" 表示不限制深度'),
});

const SearchFilesArgsSchema = z.object({
  path: z.string(),
  pattern: z.string(),
  excludePatterns: z.array(z.string()).optional().default([]),
});

const GetFileInfoArgsSchema = z.object({
  path: z.string(),
});

const GrepArgsSchema = z.object({
  path: z.string().describe('搜索路径（目录或文件）'),
  pattern: z.string().describe('要搜索的文本模式（支持正则表达式）'),
  excludePatterns: z
    .array(z.string())
    .optional()
    .default([])
    .describe('排除的文件/目录模式'),
  filePatterns: z
    .array(z.string())
    .optional()
    .describe('只搜索匹配这些模式的文件（例如：["*.ts", "*.js"]）'),
  caseSensitive: z
    .boolean()
    .optional()
    .default(false)
    .describe('是否区分大小写'),
  maxResults: z.number().optional().describe('最大返回结果数'),
});

/**
 * 规范化并解析路径
 */
function normalizeFilePath(filePath: string): string {
  const expandedPath = PathHelpers.expandHome(filePath);
  const absolute = path.isAbsolute(expandedPath)
    ? path.resolve(expandedPath)
    : path.resolve(process.cwd(), expandedPath);
  return PathHelpers.normalizePath(absolute);
}

/**
 * 读取文件内容
 * 支持 head 和 tail 参数来读取文件的前 N 行或后 N 行
 */
export async function readTextFile(
  args: z.infer<typeof ReadTextFileArgsSchema>,
): Promise<string> {
  const parsed = ReadTextFileArgsSchema.safeParse(args);
  if (!parsed.success) {
    return `Invalid arguments for readTextFile: ${parsed.error.message}`;
  }

  const validPath = normalizeFilePath(parsed.data.path);

  if (parsed.data.head && parsed.data.tail) {
    return 'Cannot specify both head and tail parameters simultaneously';
  }

  if (parsed.data.tail) {
    const tailContent = await FileHelpers.tailFile(validPath, parsed.data.tail);
    return tailContent;
  }

  if (parsed.data.head) {
    const headContent = await FileHelpers.headFile(validPath, parsed.data.head);
    return headContent;
  }

  const content = await FileHelpers.readFileContent(validPath);
  return content;
}

/**
 * 获取目录树结构
 * 返回 JSON 格式的目录树，支持排除模式
 */
export async function directoryTree(
  args: z.infer<typeof DirectoryTreeArgsSchema>,
): Promise<string> {
  const parsed = DirectoryTreeArgsSchema.safeParse(args);
  if (!parsed.success) {
    return `Invalid arguments for directoryTree: ${parsed.error.message}`;
  }

  interface TreeEntry {
    name: string;
    type: 'file' | 'directory';
    children?: TreeEntry[];
  }
  const rootPath = normalizeFilePath(parsed.data.path);
  // 处理 maxDepth：如果是字符串数字，转换为数字；如果是 'all'，转换为 Infinity
  let maxDepth: number;
  if (parsed.data.maxDepth === 'all') {
    maxDepth = Infinity;
  } else if (typeof parsed.data.maxDepth === 'string') {
    const num = Number(parsed.data.maxDepth);
    maxDepth = isNaN(num) ? 3 : num; // 如果转换失败，使用默认值 3
  } else {
    maxDepth = parsed.data.maxDepth ?? 3;
  }

  const buildTree = async (
    currentPath: string,
    excludePatterns: string[] = [],
    currentDepth: number = 0,
  ): Promise<TreeEntry[]> => {
    // 如果达到最大深度，停止递归
    if (currentDepth >= maxDepth) {
      return [];
    }

    const validPath = normalizeFilePath(currentPath);
    const entries = await fs.readdir(validPath, { withFileTypes: true });
    const result: TreeEntry[] = [];

    for (const entry of entries) {
      const relativePath = path.relative(
        rootPath,
        path.join(currentPath, entry.name),
      );
      /* eslint-disable @typescript-eslint/no-unsafe-call */
      const shouldExclude = excludePatterns.some((pattern) => {
        if (typeof pattern !== 'string') return false;
        if (pattern.includes('*')) {
          return (minimatch as any)(relativePath, pattern, { dot: true });
        }
        // For files: match exact name or as part of path
        // For directories: match as directory path
        return (
          (minimatch as any)(relativePath, pattern, { dot: true }) ||
          (minimatch as any)(relativePath, `**/${pattern}`, { dot: true }) ||
          (minimatch as any)(relativePath, `**/${pattern}/**`, { dot: true })
        );
      });
      /* eslint-enable @typescript-eslint/no-unsafe-call */
      if (shouldExclude) continue;

      const entryData: TreeEntry = {
        name: entry.name,
        type: entry.isDirectory() ? 'directory' : 'file',
      };

      if (entry.isDirectory()) {
        const subPath = path.join(currentPath, entry.name);
        entryData.children = await buildTree(
          subPath,
          excludePatterns,
          currentDepth + 1,
        );
      }

      result.push(entryData);
    }

    return result;
  };

  const treeData = await buildTree(rootPath, parsed.data.excludePatterns, 0);
  return JSON.stringify(treeData, null, 2);
}

export async function searchFiles(
  args: z.infer<typeof SearchFilesArgsSchema>,
): Promise<string> {
  const parsed = SearchFilesArgsSchema.safeParse(args);
  if (!parsed.success) {
    return `Invalid arguments for search_files`;
  }
  const validPath = normalizeFilePath(parsed.data.path);

  const results = await searchFilesWithValidation(
    validPath,
    parsed.data.pattern,
    [process.cwd()],
    { excludePatterns: parsed.data.excludePatterns },
  );

  return results.length > 0 ? results.join('\n') : 'No matches found';
}

export async function getFileInfo(
  args: z.infer<typeof GetFileInfoArgsSchema>,
): Promise<string> {
  const parsed = GetFileInfoArgsSchema.safeParse(args);
  if (!parsed.success) {
    return `Invalid arguments for get_file_info: ${parsed.error.message}`;
  }
  const validPath = normalizeFilePath(parsed.data.path);
  const info = await getFileStats(validPath);

  return JSON.stringify(info, null, 2);
}

/**
 * 在文件中搜索文本模式
 * 返回匹配的文件路径、行号和匹配的行内容
 */
export async function grep(
  args: z.infer<typeof GrepArgsSchema>,
): Promise<string> {
  const parsed = GrepArgsSchema.safeParse(args);
  if (!parsed.success) {
    return `Invalid arguments for grep: ${parsed.error.message}`;
  }

  const rootPath = normalizeFilePath(parsed.data.path);
  const {
    pattern,
    excludePatterns = [],
    filePatterns,
    caseSensitive = false,
    maxResults,
  } = parsed.data;

  interface MatchResult {
    file: string;
    line: number;
    content: string;
  }

  const results: MatchResult[] = [];

  // 创建正则表达式
  let regex: RegExp;
  try {
    // 尝试作为正则表达式解析
    const flags = caseSensitive ? 'g' : 'gi';
    regex = new RegExp(pattern, flags);
  } catch {
    // 如果不是有效的正则表达式，则作为普通文本搜索
    const escapedPattern = pattern.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
    const flags = caseSensitive ? 'g' : 'gi';
    regex = new RegExp(escapedPattern, flags);
  }

  async function searchInFile(filePath: string) {
    try {
      // 检查文件是否应该被排除
      const relativePath = path.relative(rootPath, filePath);
      /* eslint-disable @typescript-eslint/no-unsafe-call */
      const shouldExclude = excludePatterns.some((excludePattern) => {
        if (typeof excludePattern !== 'string') return false;
        return (minimatch as any)(relativePath, excludePattern, { dot: true });
      });
      if (shouldExclude) return;

      // 检查文件模式过滤
      if (filePatterns && filePatterns.length > 0) {
        const matchesPattern = filePatterns.some((filePattern) => {
          if (typeof filePattern !== 'string') return false;
          return (minimatch as any)(relativePath, filePattern, { dot: true });
        });
        if (!matchesPattern) return;
      }
      /* eslint-enable @typescript-eslint/no-unsafe-call */

      // 读取文件内容
      const content = await FileHelpers.readFileContent(filePath);
      const lines = FileHelpers.normalizeLineEndings(content).split('\n');

      // 搜索每一行
      for (let i = 0; i < lines.length; i++) {
        const lineNumber = i + 1;
        const line = lines[i];

        // 重置正则表达式的 lastIndex，确保每次匹配都从头开始
        regex.lastIndex = 0;
        if (regex.test(line)) {
          results.push({
            file: filePath,
            line: lineNumber,
            content: line.trim(),
          });

          // 如果达到最大结果数，停止搜索
          if (maxResults && results.length >= maxResults) {
            return;
          }
        }
      }
    } catch {
      // 忽略无法读取的文件（二进制文件、权限问题等）
      // 可以在这里添加日志记录错误
    }
  }

  async function searchInDirectory(dirPath: string) {
    if (maxResults && results.length >= maxResults) {
      return;
    }

    try {
      const entries = await fs.readdir(dirPath, { withFileTypes: true });

      for (const entry of entries) {
        if (maxResults && results.length >= maxResults) {
          break;
        }

        const fullPath = path.join(dirPath, entry.name);
        const relativePath = path.relative(rootPath, fullPath);

        // 检查是否应该排除
        /* eslint-disable @typescript-eslint/no-unsafe-call */
        const shouldExclude = excludePatterns.some((excludePattern) => {
          if (typeof excludePattern !== 'string') return false;
          return (minimatch as any)(relativePath, excludePattern, {
            dot: true,
          });
        });
        /* eslint-enable @typescript-eslint/no-unsafe-call */
        if (shouldExclude) continue;

        if (entry.isFile()) {
          await searchInFile(fullPath);
        } else if (entry.isDirectory()) {
          await searchInDirectory(fullPath);
        }
      }
    } catch {
      // 忽略无法访问的目录
    }
  }

  // 检查起始路径是文件还是目录
  try {
    const stats = await fs.stat(rootPath);
    if (stats.isFile()) {
      await searchInFile(rootPath);
    } else if (stats.isDirectory()) {
      await searchInDirectory(rootPath);
    }
  } catch (error) {
    return `Error accessing path: ${error instanceof Error ? error.message : String(error)}`;
  }

  // 格式化结果
  if (results.length === 0) {
    return 'No matches found';
  }

  // 返回 JSON 格式的结果
  return JSON.stringify(results, null, 2);
}
