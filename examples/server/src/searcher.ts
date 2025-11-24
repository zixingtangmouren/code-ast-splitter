import { SimpleMemoryVectorStore } from './memory-vector-store';
import { SearchResult } from './types';
import { Document } from '@langchain/core/documents';

/**
 * 代码搜索器
 */
export class CodeSearcher {
  private vectorStore: SimpleMemoryVectorStore | null = null;

  constructor(vectorStore: SimpleMemoryVectorStore | null) {
    this.vectorStore = vectorStore;
  }

  /**
   * 设置向量存储
   */
  setVectorStore(vectorStore: SimpleMemoryVectorStore): void {
    this.vectorStore = vectorStore;
  }

  /**
   * 搜索代码片段
   */
  async search(query: string, topK: number = 10): Promise<SearchResult[]> {
    if (!this.vectorStore) {
      throw new Error('向量数据库未初始化，请先执行索引操作');
    }

    if (!query || query.trim() === '') {
      throw new Error('搜索查询不能为空');
    }

    try {
      // 使用相似度搜索并获取分数
      const results = await this.vectorStore.similaritySearchWithScore(query, topK);

      // 转换为 SearchResult 格式
      const searchResults: SearchResult[] = results.map(([doc, score]: [Document, number]) => ({
        content: doc.pageContent,
        fileName: doc.metadata.fileName || '',
        filePath: doc.metadata.filePath || '',
        startLine: doc.metadata.startLine || 0,
        endLine: doc.metadata.endLine || 0,
        chunkIndex: doc.metadata.chunkIndex || 0,
        charCount: doc.metadata.charCount || 0,
        tokenCount: doc.metadata.tokenCount || 0,
        score: score,
      }));

      return searchResults;
    } catch (error: any) {
      console.error('搜索过程中出错:', error);
      throw new Error(`搜索失败: ${error.message}`);
    }
  }

  /**
   * 检查是否已初始化
   */
  isInitialized(): boolean {
    return this.vectorStore !== null;
  }
}
