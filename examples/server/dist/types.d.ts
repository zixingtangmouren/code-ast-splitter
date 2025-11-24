/**
 * 索引状态
 */
export interface IndexStatus {
    /** 是否正在索引 */
    isIndexing: boolean;
    /** 总文件数 */
    totalFiles: number;
    /** 已处理文件数 */
    processedFiles: number;
    /** 总代码块数 */
    totalChunks: number;
    /** 进度百分比 */
    progress: number;
    /** 错误信息 */
    error?: string;
    /** 索引是否完成 */
    isCompleted: boolean;
}
/**
 * 搜索结果
 */
export interface SearchResult {
    /** 代码内容 */
    content: string;
    /** 文件名 */
    fileName: string;
    /** 文件路径 */
    filePath: string;
    /** 起始行号 */
    startLine: number;
    /** 结束行号 */
    endLine: number;
    /** 代码块索引 */
    chunkIndex: number;
    /** 字符数 */
    charCount: number;
    /** Token 数 */
    tokenCount: number;
    /** 相似度分数 */
    score?: number;
}
/**
 * API 响应
 */
export interface ApiResponse<T = any> {
    success: boolean;
    data?: T;
    error?: string;
}
//# sourceMappingURL=types.d.ts.map