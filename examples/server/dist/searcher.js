"use strict";
Object.defineProperty(exports, "__esModule", { value: true });
exports.CodeSearcher = void 0;
/**
 * 代码搜索器
 */
class CodeSearcher {
    constructor(vectorStore) {
        this.vectorStore = null;
        this.vectorStore = vectorStore;
    }
    /**
     * 设置向量存储
     */
    setVectorStore(vectorStore) {
        this.vectorStore = vectorStore;
    }
    /**
     * 搜索代码片段
     */
    async search(query, topK = 10) {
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
            const searchResults = results.map(([doc, score]) => ({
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
        }
        catch (error) {
            console.error('搜索过程中出错:', error);
            throw new Error(`搜索失败: ${error.message}`);
        }
    }
    /**
     * 检查是否已初始化
     */
    isInitialized() {
        return this.vectorStore !== null;
    }
}
exports.CodeSearcher = CodeSearcher;
//# sourceMappingURL=searcher.js.map