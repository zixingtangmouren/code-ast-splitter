# Code AST Splitter

English | [简体中文](./README.md)

An intelligent code splitting tool based on AST (Abstract Syntax Tree), designed to split code files into chunks suitable for RAG (Retrieval Augmented Generation), vector storage, and AI processing.

## ✨ Features

- 🌳 **AST-based Intelligent Splitting**: Uses tree-sitter to parse code and splits by syntactic structure rather than simple line counts
- 🎯 **Maintains Code Integrity**: Ensures the completeness of syntactic units like functions, classes, and methods
- 📊 **Precise Token Calculation**: Uses tiktoken to calculate the token count for each code chunk
- 🔧 **Flexible Configuration**: Supports custom chunk size, excluded directories, file extensions, and more
- 💬 **Preserves Comments**: Retains code comments to improve RAG retrieval effectiveness
- 🌐 **Multi-language Support**: Supports TypeScript, JavaScript, Python, and Java
- 📦 **Easy Integration**: Clean API, easy to integrate into existing projects

## 🚀 Supported Languages

- TypeScript (`.ts`, `.tsx`)
- JavaScript (`.js`, `.jsx`)
- Python (`.py`)
- Java (`.java`)

## 📦 Installation

```bash
npm install code-ast-splitter
# or
pnpm add code-ast-splitter
# or
yarn add code-ast-splitter
```

## 📖 Usage

### Basic Usage

```typescript
import { AstCodeSplitter } from 'code-ast-splitter';

// Create a splitter instance
const splitter = new AstCodeSplitter();

// Split a single file
const chunks = await splitter.parseAndSplitFile('./src/app.ts');

console.log(chunks);
// Output: [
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

### Traverse an Entire Project

```typescript
import { splitProjectCode } from 'code-ast-splitter';

// Split the entire project
const result = await splitProjectCode('./src');

// result structure:
// {
//   '/path/to/file1.ts': [chunk1, chunk2, ...],
//   '/path/to/file2.py': [chunk1, chunk2, ...],
//   ...
// }
```

### Custom Configuration

```typescript
import { AstCodeSplitter } from 'code-ast-splitter';

const splitter = new AstCodeSplitter({
  chunkSize: 2048,                    // Maximum characters per chunk
  excludeDirs: [                       // Directories to exclude
    'node_modules',
    'dist',
    '.git'
  ],
  supportedExtensions: [               // Supported file extensions
    '.ts',
    '.tsx',
    '.js',
    '.jsx',
    '.py',
    '.java'
  ]
});
```

## 🔧 API Reference

### `AstCodeSplitter`

The main code splitter class.

#### Constructor

```typescript
constructor(config?: Partial<SplitterConfig>)
```

#### Methods

##### `parseAndSplitFile(filePath: string): Promise<CodeChunk[]>`

Parse and split a single file.

**Parameters:**
- `filePath`: Path to the file to split

**Returns:** `Promise<CodeChunk[]>` - Array of code chunks

##### `traverseProject(rootPath: string): Promise<{ [filePath: string]: CodeChunk[] }>`

Traverse the project directory and process all supported files.

**Parameters:**
- `rootPath`: Root directory path of the project

**Returns:** `Promise<{ [filePath: string]: CodeChunk[] }>` - Mapping of file paths to code chunk arrays

##### `dispose(): void`

Clean up resources.

### `splitProjectCode(rootPath: string, config?: Partial<SplitterConfig>)`

Convenience function for quickly splitting project code.

**Parameters:**
- `rootPath`: Root directory path of the project
- `config`: Optional configuration object

**Returns:** `Promise<{ [filePath: string]: CodeChunk[] }>`

## 📋 Type Definitions

### `SplitterConfig`

```typescript
interface SplitterConfig {
  /** Maximum characters per chunk, default 4096 */
  chunkSize: number;
  /** List of directories to exclude */
  excludeDirs: string[];
  /** Supported file extensions */
  supportedExtensions: string[];
}
```

### `CodeChunk`

```typescript
interface CodeChunk {
  /** Code content */
  content: string;
  /** Start line number (1-indexed) */
  startLine: number;
  /** End line number (inclusive) */
  endLine: number;
  /** Index of the chunk in the file (0-indexed) */
  chunkIndex: number;
  /** File name */
  fileName: string;
  /** Absolute file path */
  filePath: string;
  /** Character count */
  charCount: number;
  /** Token count (calculated using tiktoken) */
  tokenCount: number;
}
```

## 🎯 Use Cases

1. **RAG Systems**: Split codebases into chunks suitable for retrieval
2. **Vector Databases**: Generate vector embeddings for code chunks and store them
3. **Code Analysis**: Analyze the structure and content of large codebases
4. **AI Code Assistants**: Provide structured code context for AI models
5. **Code Search**: Build semantic-based code search engines

## 🔍 How It Works

1. **AST Parsing**: Uses tree-sitter to parse code and generate an abstract syntax tree
2. **Intelligent Splitting**:
   - Groups by top-level syntactic units (classes, functions, interfaces, etc.)
   - Maintains the integrity of syntactic units
   - Merges related nodes (e.g., decorators and classes)
   - Handles oversized nodes (e.g., large classes) by splitting by methods
3. **Token Calculation**: Uses tiktoken (cl100k_base) to calculate the token count for each chunk
4. **Fallback Handling**: For files that cannot be parsed, uses simple line splitting as a fallback

## 📝 Example Projects

Check the `examples/` directory for more examples:

- `examples/simple/`: Simple file splitting example
- `examples/server/`: Complete vector storage and search server example

## 🤝 Contributing

Issues and Pull Requests are welcome!

## 📄 License

ISC

## 🙏 Acknowledgments

- [tree-sitter](https://tree-sitter.github.io/tree-sitter/) - Powerful parser generator tool
- [tiktoken](https://github.com/openai/tiktoken) - OpenAI's token counting library


