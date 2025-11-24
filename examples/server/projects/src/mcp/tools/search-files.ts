import { z } from 'zod';
import { searchFiles } from '../utils/filesystem';

export const toolName = 'search_files';

export const searchFilesInputSchema = z.object({
  path: z.string().describe('搜索路径'),
  pattern: z.string(),
  excludePatterns: z.array(z.string()).optional().default([]),
});

export const toolDescription =
  'Recursively search for files and directories matching a pattern. ' +
  'The patterns should be glob-style patterns that match paths relative to the working directory. ' +
  "Use pattern like '*.ext' to match files in current directory, and '**/*.ext' to match files in all subdirectories. " +
  "Returns full paths to all matching items. Great for finding files when you don't know their exact location. " +
  'Only searches within allowed directories.';

export const func = async (args: z.infer<typeof searchFilesInputSchema>) => {
  const content = await searchFiles(args);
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
  searchFilesInputSchema,
  func,
};
