import { Document } from '@langchain/core/documents';
import { Embeddings } from '@langchain/core/embeddings';
/**
 * 简单的内存向量存储实现
 */
export declare class SimpleMemoryVectorStore {
    private embeddings;
    private vectors;
    private documents;
    constructor(embeddings: Embeddings);
    /**
     * 添加文档
     */
    addDocuments(docs: Document[]): Promise<void>;
    /**
     * 相似度搜索（带分数）
     */
    similaritySearchWithScore(query: string, k: number): Promise<[Document, number][]>;
    /**
     * 计算余弦相似度
     */
    private cosineSimilarity;
    /**
     * 获取存储的数据（用于序列化）
     */
    getData(): {
        vectors: number[][];
        documents: Document<Record<string, any>>[];
    };
    /**
     * 从数据加载（用于反序列化）
     */
    loadData(data: {
        vectors: number[][];
        documents: Document[];
    }): void;
}
//# sourceMappingURL=memory-vector-store.d.ts.map