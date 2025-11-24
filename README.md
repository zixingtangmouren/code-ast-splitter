# Code AST Splitter

[English](./README_EN.md) | 简体中文

一个基于 AST（抽象语法树）的智能代码分割工具，用于将代码文件智能地分割成适合 RAG（检索增强生成）、向量存储和 AI 处理的代码块。

## ✨ 特性

- 🌳 **基于 AST 的智能分割**：使用 tree-sitter 解析代码，按语法结构而非简单行数分割
- 🎯 **保持代码完整性**：确保函数、类、方法等语法单元的完整性
- 📊 **精确的 Token 计算**：使用 tiktoken 计算每个代码块的 token 数量
- 🔧 **灵活配置**：支持自定义块大小、排除目录、文件扩展名等
- 💬 **保留注释**：保留代码注释，提升 RAG 检索效果
- 🌐 **多语言支持**：支持 TypeScript、JavaScript、Python、Java
- 📦 **易于集成**：简洁的 API，易于集成到现有项目中

## 🚀 支持的语言

- TypeScript (`.ts`, `.tsx`)
- JavaScript (`.js`, `.jsx`)
- Python (`.py`)
- Java (`.java`)

## 📦 安装

```bash
npm install code-ast-splitter
# 或
pnpm add code-ast-splitter
# 或
yarn add code-ast-splitter
```

## 📖 使用方法

### 基本用法

```typescript
import { AstCodeSplitter } from 'code-ast-splitter';

// 创建分割器实例
const splitter = new AstCodeSplitter();

// 分割单个文件
const chunks = await splitter.parseAndSplitFile('./src/app.ts');

console.log(chunks);
// 输出: [
//   {
//     content: '...',
//     startLine: 1,
//     endLine: 25,
//     chunkIndex: 0,
//     fileName: 'app.ts',
//     filePath: '/path/to/app.ts',
//     charCount: 1024,
//     tokenCount: 256
//   },
//   ...
// ]
```

### 遍历整个项目

```typescript
import { splitProjectCode } from 'code-ast-splitter';

// 分割整个项目
const result = await splitProjectCode('./src');

// result 结构:
// {
//   '/path/to/file1.ts': [chunk1, chunk2, ...],
//   '/path/to/file2.py': [chunk1, chunk2, ...],
//   ...
// }
```

### 自定义配置

```typescript
import { AstCodeSplitter } from 'code-ast-splitter';

const splitter = new AstCodeSplitter({
  chunkSize: 2048, // 每个块的最大字符数
  excludeDirs: [
    // 排除的目录
    'node_modules',
    'dist',
    '.git',
  ],
  supportedExtensions: [
    // 支持的文件扩展名
    '.ts',
    '.tsx',
    '.js',
    '.jsx',
    '.py',
    '.java',
  ],
});
```

## 🔧 API 参考

### `AstCodeSplitter`

主要的代码分割器类。

#### 构造函数

```typescript
constructor(config?: Partial<SplitterConfig>)
```

#### 方法

##### `parseAndSplitFile(filePath: string): Promise<CodeChunk[]>`

解析并分割单个文件。

**参数:**

- `filePath`: 要分割的文件路径

**返回:** `Promise<CodeChunk[]>` - 代码块数组

##### `traverseProject(rootPath: string): Promise<{ [filePath: string]: CodeChunk[] }>`

遍历项目目录，处理所有支持的文件。

**参数:**

- `rootPath`: 项目根目录路径

**返回:** `Promise<{ [filePath: string]: CodeChunk[] }>` - 文件路径到代码块数组的映射

##### `dispose(): void`

清理资源。

### `splitProjectCode(rootPath: string, config?: Partial<SplitterConfig>)`

便捷函数，用于快速分割项目代码。

**参数:**

- `rootPath`: 项目根目录路径
- `config`: 可选的配置对象

**返回:** `Promise<{ [filePath: string]: CodeChunk[] }>`

## 📋 类型定义

### `SplitterConfig`

```typescript
interface SplitterConfig {
  /** 代码块最大字符数，默认 4096 */
  chunkSize: number;
  /** 排除的目录列表 */
  excludeDirs: string[];
  /** 支持的文件扩展名 */
  supportedExtensions: string[];
}
```

### `CodeChunk`

```typescript
interface CodeChunk {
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
  /** token 数量（使用 tiktoken 计算） */
  tokenCount: number;
}
```

## 🎯 使用场景

1. **RAG 系统**：将代码库分割成适合检索的代码块
2. **向量数据库**：为代码块生成向量嵌入并存储
3. **代码分析**：分析大型代码库的结构和内容
4. **AI 代码助手**：为 AI 模型提供结构化的代码上下文
5. **代码搜索**：构建基于语义的代码搜索引擎

## 🔍 工作原理

1. **AST 解析**：使用 tree-sitter 解析代码，生成抽象语法树
2. **智能分割**：
   - 按顶层语法单元（类、函数、接口等）分组
   - 保持语法单元的完整性
   - 合并相关节点（如装饰器和类）
   - 处理超大节点（如大型类），按方法分割
3. **Token 计算**：使用 tiktoken (cl100k_base) 计算每个块的 token 数量
4. **降级处理**：对于无法解析的文件，使用简单的行分割作为降级方案

## 📝 示例项目

查看 `examples/` 目录获取更多示例：

- `examples/simple/`: 简单的文件分割示例
- `examples/server/`: 完整的向量存储和搜索服务器示例

## 🤝 贡献

欢迎提交 Issue 和 Pull Request！

## 📄 License

ISC

## 🙏 致谢

- [tree-sitter](https://tree-sitter.github.io/tree-sitter/) - 强大的解析器生成工具
- [tiktoken](https://github.com/openai/tiktoken) - OpenAI 的 token 计算库
