import { Document } from '@langchain/core/documents';
import { Embeddings } from '@langchain/core/embeddings';

/**
 * 简单的内存向量存储实现
 */
export class SimpleMemoryVectorStore {
  private embeddings: Embeddings;
  private vectors: number[][] = [];
  private documents: Document[] = [];

  constructor(embeddings: Embeddings) {
    this.embeddings = embeddings;
  }

  /**
   * 添加文档
   */
  async addDocuments(docs: Document[]): Promise<void> {
    const texts = docs.map((doc) => doc.pageContent);
    const newVectors = await this.embeddings.embedDocuments(texts);

    this.vectors.push(...newVectors);
    this.documents.push(...docs);
  }

  /**
   * 相似度搜索（带分数）
   */
  async similaritySearchWithScore(query: string, k: number): Promise<[Document, number][]> {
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
  private cosineSimilarity(a: number[], b: number[]): number {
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
  loadData(data: { vectors: number[][]; documents: Document[] }) {
    this.vectors = data.vectors;
    this.documents = data.documents;
  }
}

