import { z } from 'zod';
import { grep } from '../utils/filesystem';

export const toolName = 'grep';

export const grepInputSchema = z.object({
  path: z.string().describe('搜索路径（目录或文件的绝对路径）'),
  pattern: z
    .string()
    .describe(
      '要搜索的文本模式（支持正则表达式，例如："function\\s+\\w+" 或简单的文本 "export"）',
    ),
  excludePatterns: z
    .array(z.string())
    .optional()
    .default([])
    .describe(
      '排除的文件/目录模式（glob 模式，例如：["node_modules/**", "*.log"]）',
    ),
  filePatterns: z
    .array(z.string())
    .optional()
    .describe(
      '只搜索匹配这些模式的文件（glob 模式，例如：["*.ts", "*.js", "*.tsx"]）',
    ),
  caseSensitive: z
    .boolean()
    .optional()
    .default(false)
    .describe('是否区分大小写（默认 false）'),
  maxResults: z
    .number()
    .optional()
    .describe('最大返回结果数（可选，用于限制结果数量）'),
});

export const toolDescription =
  'Search for text patterns in files recursively. Returns file paths, line numbers, ' +
  'and matching line content. Supports regular expressions and simple text search. ' +
  'Useful for finding where specific code patterns, functions, or text appear in the codebase. ' +
  'Returns results in JSON format with file path, line number, and content. ' +
  'Only searches within allowed directories.';

export const func = async (args: z.infer<typeof grepInputSchema>) => {
  const content = await grep(args);
  return {
    content: [
      {
        type: 'text' as const,
        text: content,
      },
    ],
  };
};

export default {
  toolName,
  toolDescription,
  grepInputSchema,
  func,
};
