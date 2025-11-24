import { z } from 'zod';
import { directoryTree } from '../utils/filesystem';

export const toolName = 'directory_tree';

export const directoryTreeInputSchema = z.object({
  path: z.string().describe('目录的绝对路径'),
  excludePatterns: z.array(z.string()).optional().default([]),
  maxDepth: z
    .union([
      z.number(),
      z.literal('all'),
      z.string(), // 接受字符串（包括数字字符串）
    ])
    .optional()
    .default(5)
    .describe('最大递归深度，默认为 5，传 "all" 表示不限制深度'),
});

export const toolDescription =
  'Get a recursive tree view of files and directories as a JSON structure. ' +
  "Each entry includes 'name', 'type' (file/directory), and 'children' for directories. " +
  'Files have no children array, while directories always have a children array (which may be empty). ' +
  'The output is formatted with 2-space indentation for readability. Only works within allowed directories. ' +
  'By default, the maximum depth is 3 levels. Use maxDepth parameter to customize or set to "all" for unlimited depth.';

export const func = async (args: z.infer<typeof directoryTreeInputSchema>) => {
  // 预处理参数：将字符串数字转换为数字（MCP SDK 可能将数字作为字符串传递）
  let processedMaxDepth: number | 'all' | undefined;
  if (args.maxDepth === undefined) {
    processedMaxDepth = undefined;
  } else if (args.maxDepth === 'all') {
    processedMaxDepth = 'all';
  } else if (typeof args.maxDepth === 'number') {
    processedMaxDepth = args.maxDepth;
  } else if (typeof args.maxDepth === 'string') {
    // 字符串数字转换为数字
    const num = Number(args.maxDepth);
    processedMaxDepth = !isNaN(num) ? num : 3; // 如果转换失败，使用默认值
  } else {
    processedMaxDepth = 3; // 其他情况使用默认值
  }
  const processedArgs = {
    ...args,
    maxDepth: processedMaxDepth ?? 3, // 如果为 undefined，使用默认值 3
  };
  const content = await directoryTree(processedArgs);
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
  directoryTreeInputSchema,
  func,
};
