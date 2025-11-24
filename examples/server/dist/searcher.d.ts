import { SimpleMemoryVectorStore } from './memory-vector-store';
import { SearchResult } from './types';
/**
 * 代码搜索器
 */
export declare class CodeSearcher {
    private vectorStore;
    constructor(vectorStore: SimpleMemoryVectorStore | null);
    /**
     * 设置向量存储
     */
    setVectorStore(vectorStore: SimpleMemoryVectorStore): void;
    /**
     * 搜索代码片段
     */
    search(query: string, topK?: number): Promise<SearchResult[]>;
    /**
     * 检查是否已初始化
     */
    isInitialized(): boolean;
}
//# sourceMappingURL=searcher.d.ts.map