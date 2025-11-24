import Parser from 'tree-sitter';

/**
 * 分割器配置接口
 */
export interface SplitterConfig {
  /** 代码块最大字符数，默认 4096 */
  chunkSize: number;
  /** 排除的目录列表 */
  excludeDirs: string[];
  /** 支持的文件扩展名 */
  supportedExtensions: string[];
}

/**
 * 代码块接口
 */
export interface CodeChunk {
  /** 代码内容 */
  content: string;
  /** 起始行号（从 1 开始） */
  startLine: number;
  /** 结束行号（包含） */
  endLine: number;
  /** 当前 chunk 在文件中的索引（从 0 开始） */
  chunkIndex: number;
  /** 文件名称 */
  fileName: string;
  /** 文件绝对路径 */
  filePath: string;
  /** 字符数量 */
  charCount: number;
  /** token 数量（仅供参考） */
  tokenCount: number;
}

/**
 * 内部使用的 AST 节点信息
 */
export interface NodeInfo {
  node: Parser.SyntaxNode;
  content: string;
  startLine: number;
  endLine: number;
  charCount: number;
}