import Parser from 'tree-sitter';
import TypeScriptParser from 'tree-sitter-typescript';
import PythonParser from 'tree-sitter-python';
import JavaParser from 'tree-sitter-java';
import { Tiktoken } from 'js-tiktoken/lite';
import cl100k_base from 'js-tiktoken/ranks/cl100k_base';
import * as fs from 'fs/promises';
import * as path from 'path';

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
interface NodeInfo {
  node: Parser.SyntaxNode;
  content: string;
  startLine: number;
  endLine: number;
  charCount: number;
}

/**
 * 默认配置
 */
const DEFAULT_CONFIG: SplitterConfig = {
  chunkSize: 4096, // 约 4KB 文本
  excludeDirs: [
    'node_modules',
    'dist',
    'build',
    '.git',
    '.next',
    '.nuxt',
    'coverage',
    '__pycache__',
    '.pytest_cache',
    'target',
    'bin',
    'obj',
  ],
  supportedExtensions: ['.ts', '.tsx', '.js', '.jsx', '.py', '.java'],
};

/**
 * AST 代码分割器
 */
export class AstCodeSplitter {
  private config: SplitterConfig;
  private tiktoken: Tiktoken;
  private parsers: Map<string, Parser>;

  constructor(config?: Partial<SplitterConfig>) {
    this.config = { ...DEFAULT_CONFIG, ...config };
    this.tiktoken = new Tiktoken(cl100k_base);
    this.parsers = new Map();
    this.initializeParsers();
  }

  /**
   * 初始化各语言的 parser
   */
  private initializeParsers(): void {
    // TypeScript/TSX
    const tsParser = new Parser();
    tsParser.setLanguage(TypeScriptParser.typescript as any);
    this.parsers.set('.ts', tsParser);

    const tsxParser = new Parser();
    tsxParser.setLanguage(TypeScriptParser.tsx as any);
    this.parsers.set('.tsx', tsxParser);

    // JavaScript/JSX
    const jsParser = new Parser();
    jsParser.setLanguage(TypeScriptParser.typescript as any); // JS 使用 TS parser
    this.parsers.set('.js', jsParser);

    const jsxParser = new Parser();
    jsxParser.setLanguage(TypeScriptParser.tsx as any); // JSX 使用 TSX parser
    this.parsers.set('.jsx', jsxParser);

    // Python
    const pyParser = new Parser();
    pyParser.setLanguage(PythonParser as any);
    this.parsers.set('.py', pyParser);

    // Java
    const javaParser = new Parser();
    javaParser.setLanguage(JavaParser as any);
    this.parsers.set('.java', javaParser);
  }

  /**
   * 计算文本的 token 数量
   */
  private countTokens(text: string): number {
    try {
      return this.tiktoken.encode(text).length;
    } catch {
      // 降级方案：粗略估算（约 4 字符 = 1 token）
      return Math.ceil(text.length / 4);
    }
  }

  /**
   * 获取文件的 parser
   */
  private getParser(filePath: string): Parser | null {
    const ext = path.extname(filePath);
    return this.parsers.get(ext) || null;
  }

  /**
   * 获取节点的文本内容及位置信息
   */
  private getNodeInfo(node: Parser.SyntaxNode, fileContent: string): NodeInfo {
    const startLine = node.startPosition.row + 1;
    const endLine = node.endPosition.row + 1;
    const content = fileContent.slice(node.startIndex, node.endIndex);
    const charCount = content.length;

    return {
      node,
      content,
      startLine,
      endLine,
      charCount,
    };
  }

  /**
   * 遍历项目目录，处理所有支持的文件
   */
  async traverseProject(
    rootPath: string,
  ): Promise<{ [filePath: string]: CodeChunk[] }> {
    const result: { [filePath: string]: CodeChunk[] } = {};
    const files = await this.collectFiles(rootPath);

    for (const file of files) {
      try {
        const chunks = await this.parseAndSplitFile(file);
        if (chunks.length > 0) {
          result[file] = chunks;
        }
      } catch {
        console.warn(`Failed to process file ${file}`);
      }
    }

    return result;
  }

  /**
   * 收集项目中所有需要处理的文件
   */
  private async collectFiles(rootPath: string): Promise<string[]> {
    const files: string[] = [];

    const traverse = async (dir: string): Promise<void> => {
      try {
        const entries = await fs.readdir(dir, { withFileTypes: true });

        for (const entry of entries) {
          const fullPath = path.join(dir, entry.name);

          if (entry.isDirectory()) {
            // 检查是否在排除列表中
            const shouldExclude =
              this.config.excludeDirs.includes(entry.name) ||
              entry.name.startsWith('.');
            if (!shouldExclude) {
              await traverse(fullPath);
            }
          } else if (entry.isFile()) {
            // 检查文件扩展名
            const ext = path.extname(entry.name);
            if (this.config.supportedExtensions.includes(ext)) {
              files.push(fullPath);
            }
          }
        }
      } catch (error) {
        console.warn(`Failed to read directory ${dir}:`, error);
      }
    };

    await traverse(rootPath);
    return files;
  }

  /**
   * 解析并分割单个文件
   */
  async parseAndSplitFile(filePath: string): Promise<CodeChunk[]> {
    try {
      const fileContent = await fs.readFile(filePath, 'utf-8');
      const parser = this.getParser(filePath);

      if (!parser) {
        // 不支持的文件类型，使用简单行分割
        return this.fallbackLineSplit(fileContent, filePath);
      }

      const tree = parser.parse(fileContent);
      const chunks = this.splitAstByTokens(
        tree.rootNode,
        fileContent,
        filePath,
      );

      return chunks;
    } catch (error) {
      console.warn(`Failed to parse file ${filePath}:`, error);
      // 降级方案
      try {
        const fileContent = await fs.readFile(filePath, 'utf-8');
        return this.fallbackLineSplit(fileContent, filePath);
      } catch {
        return [];
      }
    }
  }

  /**
   * 基于 AST 和字符数限制分割代码
   */
  private splitAstByTokens(
    rootNode: Parser.SyntaxNode,
    fileContent: string,
    filePath: string,
  ): CodeChunk[] {
    const chunks: CodeChunk[] = [];
    let topLevelNodes = this.getTopLevelNodes(rootNode);

    // 合并相关的节点（如 decorator + class）
    topLevelNodes = this.mergeRelatedNodes(topLevelNodes);

    let currentChunkNodes: NodeInfo[] = [];
    let currentCharCount = 0;

    for (const node of topLevelNodes) {
      const nodeInfo = this.getNodeInfo(node, fileContent);

      // 如果单个节点就超过限制，需要特殊处理
      if (nodeInfo.charCount > this.config.chunkSize) {
        // 先保存当前积累的节点
        if (currentChunkNodes.length > 0) {
          chunks.push(
            this.createChunk(currentChunkNodes, chunks.length, filePath),
          );
          currentChunkNodes = [];
          currentCharCount = 0;
        }

        // 对于超大节点，尝试分割其子节点
        const subChunks = this.splitLargeNode(node, fileContent, filePath);
        chunks.push(...subChunks);
      } else {
        // 检查是否添加当前节点会超过限制
        if (
          currentCharCount + nodeInfo.charCount > this.config.chunkSize &&
          currentChunkNodes.length > 0
        ) {
          // 保存当前 chunk
          chunks.push(
            this.createChunk(currentChunkNodes, chunks.length, filePath),
          );
          currentChunkNodes = [];
          currentCharCount = 0;
        }

        // 添加到当前 chunk
        currentChunkNodes.push(nodeInfo);
        currentCharCount += nodeInfo.charCount;
      }
    }

    // 保存最后的 chunk
    if (currentChunkNodes.length > 0) {
      chunks.push(this.createChunk(currentChunkNodes, chunks.length, filePath));
    }

    return chunks;
  }

  /**
   * 合并相关的节点（如 decorator + class, decorator + function）
   * 注释节点会被保留为独立节点或与后续代码一起累积到 chunk 中
   */
  private mergeRelatedNodes(nodes: Parser.SyntaxNode[]): Parser.SyntaxNode[] {
    if (nodes.length <= 1) return nodes;

    const merged: Parser.SyntaxNode[] = [];
    let i = 0;

    while (i < nodes.length) {
      const current = nodes[i];

      // 如果当前是 decorator，检查下一个节点
      if (current.type === 'decorator' && i + 1 < nodes.length) {
        const next = nodes[i + 1];

        // 如果下一个是 class、function 等，跳过当前 decorator
        // 因为它会包含在下一个节点中
        if (
          next.type === 'class_declaration' ||
          next.type === 'export_statement' ||
          next.type === 'function_declaration' ||
          next.type === 'method_definition'
        ) {
          i++; // 跳过 decorator
          continue;
        }
      }

      // 如果当前是 class_heritage（extends XXX），跳过它
      // 因为它应该包含在 class 中
      if (current.type === 'class_heritage') {
        i++;
        continue;
      }

      // 其他节点（包括注释）正常添加
      merged.push(current);
      i++;
    }

    return merged;
  }

  /**
   * 获取顶层节点（优先选择完整的语法单元）
   */
  private getTopLevelNodes(rootNode: Parser.SyntaxNode): Parser.SyntaxNode[] {
    const nodes: Parser.SyntaxNode[] = [];

    // 有意义的顶层节点类型
    const meaningfulTypes = [
      // 声明类型
      'class_declaration',
      'function_declaration',
      'lexical_declaration', // const/let
      'variable_declaration',
      'interface_declaration',
      'type_alias_declaration',
      'enum_declaration',

      // 导入导出
      'import_statement',
      'import_from_statement',
      'export_statement',

      // 表达式语句
      'expression_statement',
      'statement_block',

      // 注释（保留用于 RAG）
      'comment',
      'line_comment',
      'block_comment',

      // Python 特定
      'function_definition',
      'class_definition',

      // Java 特定
      'method_declaration',
      'field_declaration',
      'import_declaration',
    ];

    // 对于 program 或 source_file 节点，获取其直接子节点
    for (let i = 0; i < rootNode.childCount; i++) {
      const child = rootNode.child(i);
      if (!child) continue;

      // 跳过明显无用的节点
      if (this.shouldSkipNode(child)) {
        continue;
      }

      // 优先选择有意义的节点类型
      if (meaningfulTypes.includes(child.type)) {
        nodes.push(child);
      } else {
        // 对于其他类型，检查其内容是否有意义
        const text = child.text.trim();
        if (text.length > 10) {
          // 内容足够长，可能是有意义的代码
          nodes.push(child);
        }
      }
    }

    return nodes;
  }

  /**
   * 判断是否应该跳过节点
   */
  private shouldSkipNode(node: Parser.SyntaxNode): boolean {
    // 跳过空白、语法关键字等（注意：注释不再跳过，因为对 RAG 有价值）
    const skipTypes = [
      // 注释已移除 - 保留用于 RAG
      // 'comment',
      // 'line_comment',
      // 'block_comment',
      'export', // export 关键字
      'default', // default 关键字
      'class', // class 关键字（单独的）
      'function', // function 关键字（单独的）
      'const', // const 关键字
      'let', // let 关键字
      'var', // var 关键字

      // 跳过标识符和类型（这些通常是其他节点的子节点）
      'identifier',
      'type_identifier',
      'property_identifier',

      // 跳过符号
      '{',
      '}',
      '(',
      ')',
      '[',
      ']',
      ';',
      ',',
      ':',
      '.',
    ];

    // 跳过纯关键字节点或空内容
    if (skipTypes.includes(node.type)) {
      return true;
    }

    // 跳过内容为空或只有空白的节点
    const text = node.text.trim();
    if (text === '') {
      return true;
    }

    // 跳过单个关键字（如 export、class 等）
    const keywords = [
      'export',
      'default',
      'class',
      'function',
      'const',
      'let',
      'var',
      'async',
      'await',
    ];
    if (keywords.includes(text)) {
      return true;
    }

    // 跳过太短的节点（可能是标识符或符号）
    if (text.length < 3) {
      return true;
    }

    return false;
  }

  /**
   * 分割超大节点
   */
  private splitLargeNode(
    node: Parser.SyntaxNode,
    fileContent: string,
    filePath: string,
  ): CodeChunk[] {
    const chunks: CodeChunk[] = [];

    // 特殊处理：对于 export_statement，直接查找 class_declaration 或 function_declaration
    if (node.type === 'export_statement') {
      // 检查是否有 decorator
      let decorator: Parser.SyntaxNode | null = null;
      let declaration: Parser.SyntaxNode | null = null;

      for (let i = 0; i < node.childCount; i++) {
        const child = node.child(i);
        if (!child) continue;

        if (child.type === 'decorator') {
          decorator = child;
        } else if (
          child.type === 'class_declaration' ||
          child.type === 'function_declaration' ||
          child.type === 'lexical_declaration'
        ) {
          declaration = child;
        }
      }

      if (declaration) {
        // 如果有 decorator 且是 class_declaration，特殊处理
        if (decorator && declaration.type === 'class_declaration') {
          return this.splitClassWithDecorator(
            declaration,
            decorator,
            fileContent,
            filePath,
          );
        }
        // 找到主要的声明节点，递归处理它
        return this.splitLargeNode(declaration, fileContent, filePath);
      }
    }

    // 特殊处理：对于 class_declaration，按方法分割
    if (node.type === 'class_declaration') {
      // 获取 class 的头部（class Xxx extends Yyy {）
      let classHeader = '';
      const classHeaderStartLine = node.startPosition.row + 1;
      let classBodyNode: Parser.SyntaxNode | null = null;

      for (let i = 0; i < node.childCount; i++) {
        const child = node.child(i);
        if (child && child.type === 'class_body') {
          classBodyNode = child;
          // class header 是从 class 开始到 body 开始之前的部分
          const headerEndIndex = child.startIndex;
          classHeader =
            fileContent.slice(node.startIndex, headerEndIndex).trim() + ' {';
          break;
        }
      }

      if (classBodyNode) {
        // 分割 class body 中的方法，并在第一个 chunk 中包含 class header
        return this.splitClassBody(
          classBodyNode,
          fileContent,
          classHeader,
          classHeaderStartLine,
          filePath,
        );
      }
    }

    // 通用处理：按子节点分割
    if (node.childCount > 0) {
      const children: Parser.SyntaxNode[] = [];
      for (let i = 0; i < node.childCount; i++) {
        const child = node.child(i);
        if (child && !this.shouldSkipNode(child)) {
          children.push(child);
        }
      }

      let currentNodes: NodeInfo[] = [];
      let currentCharCount = 0;

      for (const child of children) {
        const childInfo = this.getNodeInfo(child, fileContent);

        // 如果子节点本身就超过限制，递归处理
        if (childInfo.charCount > this.config.chunkSize) {
          if (currentNodes.length > 0) {
            chunks.push(
              this.createChunk(currentNodes, chunks.length, filePath),
            );
            currentNodes = [];
            currentCharCount = 0;
          }
          const subChunks = this.splitLargeNode(child, fileContent, filePath);
          chunks.push(...subChunks);
        } else {
          if (
            currentCharCount + childInfo.charCount > this.config.chunkSize &&
            currentNodes.length > 0
          ) {
            chunks.push(
              this.createChunk(currentNodes, chunks.length, filePath),
            );
            currentNodes = [];
            currentCharCount = 0;
          }
          currentNodes.push(childInfo);
          currentCharCount += childInfo.charCount;
        }
      }

      if (currentNodes.length > 0) {
        chunks.push(this.createChunk(currentNodes, chunks.length, filePath));
      }
    } else {
      // 叶子节点，按行分割
      const nodeInfo = this.getNodeInfo(node, fileContent);
      const lines = nodeInfo.content.split('\n');
      const lineChunks = this.splitLargeContent(
        lines,
        nodeInfo.startLine,
        filePath,
      );
      chunks.push(...lineChunks);
    }

    return chunks;
  }

  /**
   * 分割带 decorator 的 class
   */
  private splitClassWithDecorator(
    classDeclaration: Parser.SyntaxNode,
    decorator: Parser.SyntaxNode,
    fileContent: string,
    filePath: string,
  ): CodeChunk[] {
    // 获取完整的 class header（包含 decorator）
    let classBodyNode: Parser.SyntaxNode | null = null;
    let classHeader = '';

    for (let i = 0; i < classDeclaration.childCount; i++) {
      const child = classDeclaration.child(i);
      if (child && child.type === 'class_body') {
        classBodyNode = child;
        // class header 包含 decorator 和 class 声明
        const decoratorText = fileContent.slice(
          decorator.startIndex,
          decorator.endIndex,
        );
        const classHeaderText = fileContent.slice(
          classDeclaration.startIndex,
          child.startIndex,
        );
        classHeader = decoratorText + '\n' + classHeaderText.trim() + ' {';
        break;
      }
    }

    const headerStartLine = decorator.startPosition.row + 1;

    if (classBodyNode) {
      return this.splitClassBody(
        classBodyNode,
        fileContent,
        classHeader,
        headerStartLine,
        filePath,
      );
    }

    return [];
  }

  /**
   * 分割类的 body（按方法）
   */
  private splitClassBody(
    classBody: Parser.SyntaxNode,
    fileContent: string,
    classHeader: string | undefined,
    classHeaderStartLine: number | undefined,
    filePath: string,
  ): CodeChunk[] {
    const chunks: CodeChunk[] = [];
    let currentNodes: NodeInfo[] = [];
    let currentCharCount = 0;
    let isFirstChunk = true;

    // 如果有 class header，计算其字符数
    const headerCharCount = classHeader ? classHeader.length + 1 : 0; // +1 for newline

    for (let i = 0; i < classBody.childCount; i++) {
      const child = classBody.child(i);
      if (!child || this.shouldSkipNode(child)) continue;

      // 方法定义、字段定义或注释
      if (
        child.type === 'method_definition' ||
        child.type === 'public_field_definition' ||
        child.type === 'comment' ||
        child.type === 'line_comment' ||
        child.type === 'block_comment'
      ) {
        const nodeInfo = this.getNodeInfo(child, fileContent);

        // 对于第一个 chunk，需要考虑 class header 的长度
        const effectiveCharCount = isFirstChunk
          ? nodeInfo.charCount + headerCharCount
          : nodeInfo.charCount;

        // 如果当前方法超过限制
        if (effectiveCharCount > this.config.chunkSize) {
          // 保存当前积累的
          if (currentNodes.length > 0) {
            const chunk = this.createChunk(
              currentNodes,
              chunks.length,
              filePath,
            );
            // 如果是第一个 chunk，添加 class header
            if (isFirstChunk && classHeader && classHeaderStartLine) {
              chunk.content = classHeader + '\n' + chunk.content;
              chunk.startLine = classHeaderStartLine;
              chunk.charCount = chunk.content.length;
              isFirstChunk = false;
            }
            chunks.push(chunk);
            currentNodes = [];
            currentCharCount = 0;
          }
          // 方法太大，按行分割
          const lines = nodeInfo.content.split('\n');
          const lineChunks = this.splitLargeContent(
            lines,
            nodeInfo.startLine,
            filePath,
          );
          chunks.push(...lineChunks);
        } else {
          // 检查是否会超过限制
          const totalCharCount = isFirstChunk
            ? currentCharCount + effectiveCharCount
            : currentCharCount + nodeInfo.charCount;

          if (
            totalCharCount > this.config.chunkSize &&
            currentNodes.length > 0
          ) {
            const chunk = this.createChunk(
              currentNodes,
              chunks.length,
              filePath,
            );
            // 如果是第一个 chunk，添加 class header
            if (isFirstChunk && classHeader && classHeaderStartLine) {
              chunk.content = classHeader + '\n' + chunk.content;
              chunk.startLine = classHeaderStartLine;
              chunk.charCount = chunk.content.length;
              isFirstChunk = false;
            }
            chunks.push(chunk);
            currentNodes = [];
            currentCharCount = 0;
          }
          currentNodes.push(nodeInfo);
          currentCharCount += nodeInfo.charCount;
        }
      }
    }

    if (currentNodes.length > 0) {
      const chunk = this.createChunk(currentNodes, chunks.length, filePath);
      // 如果是第一个 chunk（且是唯一的chunk），添加 class header
      if (isFirstChunk && classHeader && classHeaderStartLine) {
        chunk.content = classHeader + '\n' + chunk.content;
        chunk.startLine = classHeaderStartLine;
        chunk.charCount = chunk.content.length;
      }
      chunks.push(chunk);
    }

    return chunks;
  }

  /**
   * 获取节点的相关子节点（过滤掉一些不重要的节点）
   */
  private getRelevantChildren(node: Parser.SyntaxNode): Parser.SyntaxNode[] {
    const children: Parser.SyntaxNode[] = [];

    for (let i = 0; i < node.childCount; i++) {
      const child = node.child(i);
      if (child && !this.isTrivalNode(child)) {
        children.push(child);
      }
    }

    return children;
  }

  /**
   * 判断是否为不重要的节点
   */
  private isTrivalNode(node: Parser.SyntaxNode): boolean {
    const trivalTypes = ['{', '}', '(', ')', '[', ']', ';', ','];
    return trivalTypes.includes(node.type);
  }

  /**
   * 从节点信息创建代码块
   */
  private createChunk(
    nodes: NodeInfo[],
    index: number,
    filePath: string,
  ): CodeChunk {
    if (nodes.length === 0) {
      throw new Error('Cannot create chunk from empty nodes array');
    }

    // 排序节点，确保按行号顺序
    const sortedNodes = [...nodes].sort((a, b) => a.startLine - b.startLine);

    // 如果只有一个节点，直接使用其内容和行号
    let content: string;
    let startLine: number;
    let endLine: number;

    if (sortedNodes.length === 1) {
      content = sortedNodes[0].content;
      startLine = sortedNodes[0].startLine;
      endLine = sortedNodes[0].endLine;
    } else {
      // 多个节点，需要合并
      // 使用第一个节点的起始行和最后一个节点的结束行
      startLine = sortedNodes[0].startLine;
      endLine = sortedNodes[sortedNodes.length - 1].endLine;

      // 合并内容：直接拼接各节点的内容
      // 注意：节点之间可能有间隔（如空行），但我们只保留节点自身的内容
      content = sortedNodes.map((n) => n.content).join('\n');
    }

    const charCount = content.length;
    const tokenCount = this.countTokens(content);
    const fileName = path.basename(filePath);

    return {
      content,
      startLine,
      endLine,
      chunkIndex: index,
      fileName,
      filePath,
      charCount,
      tokenCount,
    };
  }

  /**
   * 分割过大的内容（降级方案）
   */
  private splitLargeContent(
    lines: string[],
    startLine: number,
    filePath: string,
  ): CodeChunk[] {
    const chunks: CodeChunk[] = [];
    let currentLines: string[] = [];
    let currentCharCount = 0;
    let currentStartLine = startLine;
    const fileName = path.basename(filePath);

    for (let i = 0; i < lines.length; i++) {
      const line = lines[i];
      const lineChars = line.length + 1; // +1 for newline

      if (currentCharCount + lineChars > this.config.chunkSize) {
        if (currentLines.length > 0) {
          const content = currentLines.join('\n');
          chunks.push({
            content,
            startLine: currentStartLine,
            endLine: currentStartLine + currentLines.length - 1,
            chunkIndex: chunks.length,
            fileName,
            filePath,
            charCount: content.length,
            tokenCount: this.countTokens(content),
          });
        }
        currentLines = [line];
        currentCharCount = lineChars;
        currentStartLine = startLine + i;
      } else {
        currentLines.push(line);
        currentCharCount += lineChars;
      }
    }

    if (currentLines.length > 0) {
      const content = currentLines.join('\n');
      chunks.push({
        content,
        startLine: currentStartLine,
        endLine: currentStartLine + currentLines.length - 1,
        chunkIndex: chunks.length,
        fileName,
        filePath,
        charCount: content.length,
        tokenCount: this.countTokens(content),
      });
    }

    return chunks;
  }

  /**
   * 降级方案：简单的行分割
   */
  private fallbackLineSplit(
    fileContent: string,
    filePath: string,
  ): CodeChunk[] {
    const lines = fileContent.split('\n');
    const chunks: CodeChunk[] = [];
    let currentLines: string[] = [];
    let currentCharCount = 0;
    let startLine = 1;
    const fileName = path.basename(filePath);

    for (let i = 0; i < lines.length; i++) {
      const line = lines[i];
      const lineChars = line.length + 1; // +1 for newline

      if (currentCharCount + lineChars > this.config.chunkSize) {
        if (currentLines.length > 0) {
          const content = currentLines.join('\n');
          chunks.push({
            content,
            startLine,
            endLine: startLine + currentLines.length - 1,
            chunkIndex: chunks.length,
            fileName,
            filePath,
            charCount: content.length,
            tokenCount: this.countTokens(content),
          });
        }
        currentLines = [line];
        currentCharCount = lineChars;
        startLine = i + 1;
      } else {
        currentLines.push(line);
        currentCharCount += lineChars;
      }
    }

    if (currentLines.length > 0) {
      const content = currentLines.join('\n');
      chunks.push({
        content,
        startLine,
        endLine: startLine + currentLines.length - 1,
        chunkIndex: chunks.length,
        fileName,
        filePath,
        charCount: content.length,
        tokenCount: this.countTokens(content),
      });
    }

    return chunks;
  }

  /**
   * 清理资源
   */
  dispose(): void {
    // tree-sitter parsers 会自动清理
    this.parsers.clear();
  }
}

/**
 * 便捷函数：分割项目代码
 */
export async function splitProjectCode(
  rootPath: string,
  config?: Partial<SplitterConfig>,
): Promise<{ [filePath: string]: CodeChunk[] }> {
  const splitter = new AstCodeSplitter(config);
  try {
    return await splitter.traverseProject(rootPath);
  } finally {
    splitter.dispose();
  }
}
