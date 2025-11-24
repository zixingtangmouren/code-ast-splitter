import { SimpleMemoryVectorStore } from './memory-vector-store';
import { IndexStatus } from './types';
/**
 * 代码索引器
 */
export declare class CodeIndexer {
    private embeddings;
    private vectorStore;
    private status;
    private projectsPath;
    private dbPath;
    constructor();
    /**
     * 获取当前索引状态
     */
    getStatus(): IndexStatus;
    /**
     * 开始索引项目
     */
    startIndexing(): Promise<void>;
    /**
     * 获取向量存储实例
     */
    getVectorStore(): Promise<SimpleMemoryVectorStore | null>;
}
//# sourceMappingURL=indexer.d.ts.map