"use strict";
var __createBinding = (this && this.__createBinding) || (Object.create ? (function(o, m, k, k2) {
    if (k2 === undefined) k2 = k;
    var desc = Object.getOwnPropertyDescriptor(m, k);
    if (!desc || ("get" in desc ? !m.__esModule : desc.writable || desc.configurable)) {
      desc = { enumerable: true, get: function() { return m[k]; } };
    }
    Object.defineProperty(o, k2, desc);
}) : (function(o, m, k, k2) {
    if (k2 === undefined) k2 = k;
    o[k2] = m[k];
}));
var __setModuleDefault = (this && this.__setModuleDefault) || (Object.create ? (function(o, v) {
    Object.defineProperty(o, "default", { enumerable: true, value: v });
}) : function(o, v) {
    o["default"] = v;
});
var __importStar = (this && this.__importStar) || (function () {
    var ownKeys = function(o) {
        ownKeys = Object.getOwnPropertyNames || function (o) {
            var ar = [];
            for (var k in o) if (Object.prototype.hasOwnProperty.call(o, k)) ar[ar.length] = k;
            return ar;
        };
        return ownKeys(o);
    };
    return function (mod) {
        if (mod && mod.__esModule) return mod;
        var result = {};
        if (mod != null) for (var k = ownKeys(mod), i = 0; i < k.length; i++) if (k[i] !== "default") __createBinding(result, mod, k[i]);
        __setModuleDefault(result, mod);
        return result;
    };
})();
Object.defineProperty(exports, "__esModule", { value: true });
exports.CodeIndexer = void 0;
const alibaba_tongyi_1 = require("@langchain/community/embeddings/alibaba_tongyi");
const memory_vector_store_1 = require("./memory-vector-store");
const documents_1 = require("@langchain/core/documents");
const ast_1 = require("../../../lib/ast");
const path = __importStar(require("path"));
const fs = __importStar(require("fs/promises"));
/**
 * 代码索引器
 */
class CodeIndexer {
    constructor() {
        this.vectorStore = null;
        const apiKey = process.env.DASHSCOPE_API_KEY || 'sk-e8a5ddd3827d47439eda8a02877ab8fb';
        this.embeddings = new alibaba_tongyi_1.AlibabaTongyiEmbeddings({
            apiKey: apiKey,
            modelName: 'text-embedding-v2',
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
    getStatus() {
        return { ...this.status };
    }
    /**
     * 开始索引项目
     */
    async startIndexing() {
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
            }
            catch {
                throw new Error(`项目目录不存在: ${this.projectsPath}`);
            }
            // 创建 AST 代码分割器
            const astCodeSplitter = new ast_1.AstCodeSplitter();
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
            this.vectorStore = new memory_vector_store_1.SimpleMemoryVectorStore(this.embeddings);
            // 处理每个文件的代码块
            for (const filePath of filePaths) {
                const chunks = allChunks[filePath];
                this.status.totalChunks += chunks.length;
                // 将代码块转换为 Document 对象
                const documents = chunks.map((chunk) => new documents_1.Document({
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
                }));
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
        }
        catch (error) {
            console.error('索引过程中出错:', error);
            this.status.isIndexing = false;
            this.status.error = error.message || '索引过程出错';
            throw error;
        }
    }
    /**
     * 获取向量存储实例
     */
    async getVectorStore() {
        if (this.vectorStore) {
            return this.vectorStore;
        }
        // 尝试从磁盘加载
        try {
            const storePath = path.join(this.dbPath, 'vectors.json');
            const data = await fs.readFile(storePath, 'utf-8');
            const storeData = JSON.parse(data);
            // 重新创建向量存储
            this.vectorStore = new memory_vector_store_1.SimpleMemoryVectorStore(this.embeddings);
            this.vectorStore.loadData({
                vectors: storeData.vectors,
                documents: storeData.documents,
            });
            console.log(`从磁盘加载向量数据库成功，共 ${storeData.metadata.totalChunks} 个代码块`);
            return this.vectorStore;
        }
        catch (error) {
            console.log('未找到已保存的向量数据库');
            return null;
        }
    }
}
exports.CodeIndexer = CodeIndexer;
//# sourceMappingURL=indexer.js.map