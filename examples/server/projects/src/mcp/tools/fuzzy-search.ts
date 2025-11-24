import { z } from 'zod';

export const toolName = 'fuzzy_search';

export const fuzzySearchInputSchema = z.object({
  query: z.string().describe('搜索词'),
});

export const toolDescription = '模糊搜索工具，用于根据关键词搜索相关内容。';

export const func = async (args: z.infer<typeof fuzzySearchInputSchema>) => {
  // const results = await fuzzySearch(args);
  return {
    content: [
      {
        type: 'text' as const,
        text: '模糊搜索工具，用于根据关键词搜索相关内容。',
      },
    ],
  };
};

export default {
  toolName,
  toolDescription,
  fuzzySearchInputSchema,
  func,
};
