"use strict";
Object.defineProperty(exports, "__esModule", { value: true });
exports.SimpleMemoryVectorStore = void 0;
/**
 * 简单的内存向量存储实现
 */
class SimpleMemoryVectorStore {
    constructor(embeddings) {
        this.vectors = [];
        this.documents = [];
        this.embeddings = embeddings;
    }
    /**
     * 添加文档
     */
    async addDocuments(docs) {
        const texts = docs.map((doc) => doc.pageContent);
        const newVectors = await this.embeddings.embedDocuments(texts);
        this.vectors.push(...newVectors);
        this.documents.push(...docs);
    }
    /**
     * 相似度搜索（带分数）
     */
    async similaritySearchWithScore(query, k) {
        if (this.vectors.length === 0) {
            return [];
        }
        // 向量化查询
        const queryVector = await this.embeddings.embedQuery(query);
        // 计算所有文档的相似度
        const similarities = this.vectors.map((vector, index) => ({
            index,
            score: this.cosineSimilarity(queryVector, vector),
        }));
        // 排序并取前 k 个
        similarities.sort((a, b) => b.score - a.score);
        const topK = similarities.slice(0, k);
        // 返回文档和分数
        return topK.map((item) => [this.documents[item.index], item.score]);
    }
    /**
     * 计算余弦相似度
     */
    cosineSimilarity(a, b) {
        let dotProduct = 0;
        let normA = 0;
        let normB = 0;
        for (let i = 0; i < a.length; i++) {
            dotProduct += a[i] * b[i];
            normA += a[i] * a[i];
            normB += b[i] * b[i];
        }
        return dotProduct / (Math.sqrt(normA) * Math.sqrt(normB));
    }
    /**
     * 获取存储的数据（用于序列化）
     */
    getData() {
        return {
            vectors: this.vectors,
            documents: this.documents,
        };
    }
    /**
     * 从数据加载（用于反序列化）
     */
    loadData(data) {
        this.vectors = data.vectors;
        this.documents = data.documents;
    }
}
exports.SimpleMemoryVectorStore = SimpleMemoryVectorStore;
//# sourceMappingURL=memory-vector-store.js.map