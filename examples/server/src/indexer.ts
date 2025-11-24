import { AlibabaTongyiEmbeddings } from '@langchain/community/embeddings/alibaba_tongyi';
import { SimpleMemoryVectorStore } from './memory-vector-store';
import { Document } from '@langchain/core/documents';
import { AstCodeSplitter } from '../../../lib/ast';
import * as path from 'path';
import * as fs from 'fs/promises';
import { IndexStatus } from './types';

/**
 * 代码索引器
 */
export class CodeIndexer {
  private embeddings: AlibabaTongyiEmbeddings;
  private vectorStore: SimpleMemoryVectorStore | null = null;
  private status: IndexStatus;
  private projectsPath: string;
  private dbPath: string;

  constructor() {
    const apiKey = process.env.DASHSCOPE_API_KEY || 'sk-e8a5ddd3827d47439eda8a02877ab8fb';

    this.embeddings = new AlibabaTongyiEmbeddings({
      apiKey: apiKey,
      modelName: 'text-embedding-v2' as any,
    });

    this.projectsPath = path.join(__dirname, '../projects');
    this.dbPath = path.join(__dirname, '../vector_store');

    this.status = {
      isIndexing: false,
      totalFiles: 0,
      processedFiles: 0,
      totalChunks: 0,
      progress: 0,
      isCompleted: false,
    };
  }

  /**
   * 获取当前索引状态
   */
  getStatus(): IndexStatus {
    return { ...this.status };
  }

  /**
   * 开始索引项目
   */
  async startIndexing(): Promise<void> {
    if (this.status.isIndexing) {
      throw new Error('索引正在进行中');
    }

    // 重置状态
    this.status = {
      isIndexing: true,
      totalFiles: 0,
      processedFiles: 0,
      totalChunks: 0,
      progress: 0,
      isCompleted: false,
    };

    try {
      // 检查 projects 目录是否存在
      try {
        await fs.access(this.projectsPath);
      } catch {
        throw new Error(`项目目录不存在: ${this.projectsPath}`);
      }

      // 创建 AST 代码分割器
      const astCodeSplitter = new AstCodeSplitter();

      // 遍历项目并分割代码
      console.log('开始遍历项目目录...');
      const allChunks = await astCodeSplitter.traverseProject(this.projectsPath);

      // 统计文件数和代码块数
      const filePaths = Object.keys(allChunks);
      this.status.totalFiles = filePaths.length;

      if (this.status.totalFiles === 0) {
        throw new Error('未找到任何可处理的代码文件');
      }

      console.log(`找到 ${this.status.totalFiles} 个文件`);

      // 初始化向量存储
      this.vectorStore = new SimpleMemoryVectorStore(this.embeddings);

      // 处理每个文件的代码块
      for (const filePath of filePaths) {
        const chunks = allChunks[filePath];
        this.status.totalChunks += chunks.length;

        // 将代码块转换为 Document 对象
        const documents = chunks.map(
          (chunk) =>
            new Document({
              pageContent: chunk.content,
              metadata: {
                fileName: chunk.fileName,
                filePath: chunk.filePath,
                startLine: chunk.startLine,
                endLine: chunk.endLine,
                chunkIndex: chunk.chunkIndex,
                charCount: chunk.charCount,
                tokenCount: chunk.tokenCount,
              },
            }),
        );

        // 添加到向量存储
        await this.vectorStore.addDocuments(documents);

        // 更新进度
        this.status.processedFiles++;
        this.status.progress = Math.floor((this.status.processedFiles / this.status.totalFiles) * 100);

        console.log(`已处理 ${this.status.processedFiles}/${this.status.totalFiles} 个文件`);
      }

      // 确保目录存在
      await fs.mkdir(this.dbPath, { recursive: true });

      // 保存向量存储到 JSON 文件（简单持久化）
      console.log('保存向量数据库...');
      const storePath = path.join(this.dbPath, 'vectors.json');
      const storeData = {
        ...this.vectorStore.getData(),
        metadata: {
          totalFiles: this.status.totalFiles,
          totalChunks: this.status.totalChunks,
          timestamp: new Date().toISOString(),
        },
      };
      await fs.writeFile(storePath, JSON.stringify(storeData, null, 2), 'utf-8');

      // 标记完成
      this.status.isIndexing = false;
      this.status.isCompleted = true;
      this.status.progress = 100;

      console.log(`索引完成！共处理 ${this.status.totalChunks} 个代码块`);
    } catch (error: any) {
      console.error('索引过程中出错:', error);
      this.status.isIndexing = false;
      this.status.error = error.message || '索引过程出错';
      throw error;
    }
  }

  /**
   * 获取向量存储实例
   */
  async getVectorStore(): Promise<SimpleMemoryVectorStore | null> {
    if (this.vectorStore) {
      return this.vectorStore;
    }

    // 尝试从磁盘加载
    try {
      const storePath = path.join(this.dbPath, 'vectors.json');
      const data = await fs.readFile(storePath, 'utf-8');
      const storeData = JSON.parse(data);

      // 重新创建向量存储
      this.vectorStore = new SimpleMemoryVectorStore(this.embeddings);
      this.vectorStore.loadData({
        vectors: storeData.vectors,
        documents: storeData.documents,
      });

      console.log(`从磁盘加载向量数据库成功，共 ${storeData.metadata.totalChunks} 个代码块`);
      return this.vectorStore;
    } catch (error) {
      console.log('未找到已保存的向量数据库');
      return null;
    }
  }
}
