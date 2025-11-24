import { z } from 'zod';
import { readTextFile } from '../utils/filesystem';

export const toolName = 'read_text_file';

export const readFileInputSchema = z.object({
  path: z.string().describe('文件的绝对路径'),
  tail: z
    .number()
    .optional()
    .describe('If provided, returns only the last N lines of the file'),
  head: z
    .number()
    .optional()
    .describe('If provided, returns only the first N lines of the file'),
});

export const toolDescription =
  'Read the complete contents of a file from the file system as text. ' +
  'Handles various text encodings and provides detailed error messages ' +
  'if the file cannot be read. Use this tool when you need to examine ' +
  "the contents of a single file. Use the 'head' parameter to read only " +
  "the first N lines of a file, or the 'tail' parameter to read only " +
  'the last N lines of a file. Operates on the file as text regardless of extension. ' +
  'Only works within allowed directories.';

export const func = async (args: z.infer<typeof readFileInputSchema>) => {
  const content = await readTextFile(args);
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
  readFileInputSchema,
  func,
};
