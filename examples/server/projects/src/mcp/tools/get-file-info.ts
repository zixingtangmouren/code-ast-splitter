import { z } from 'zod';
import { getFileInfo } from '../utils/filesystem';

export const toolName = 'get_file_info';

export const getFileInfoInputSchema = z.object({
  path: z.string().describe('文件的绝对路径'),
});

export const toolDescription =
  'Retrieve detailed metadata about a file or directory. Returns comprehensive ' +
  'information including size, creation time, last modified time, permissions, ' +
  'and type. This tool is perfect for understanding file characteristics ' +
  'without reading the actual content. Only works within allowed directories.';

export const func = async (args: z.infer<typeof getFileInfoInputSchema>) => {
  const content = await getFileInfo(args);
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
  getFileInfoInputSchema,
  func,
};
