# 代码向量搜索系统

基于 AST 分割和向量化的智能代码搜索服务。

## 功能特性

- 🔍 **智能代码搜索**：使用语义搜索找到相关代码片段
- 🌲 **AST 分割**：基于抽象语法树智能分割代码
- 🚀 **向量化存储**：使用 Faiss 高效存储和检索向量
- 💻 **Web 界面**：简洁直观的搜索界面

## 技术栈

- 后端：Express + TypeScript
- 前端：原生 HTML + CSS + JavaScript
- 向量数据库：Faiss
- Embedding：阿里通义 text-embedding-v2

## 快速开始

### 1. 安装依赖

\`\`\`bash
pnpm install
\`\`\`

### 2. 配置 API Key

复制环境变量配置文件：

\`\`\`bash
cp .env.example .env
\`\`\`

编辑 `.env` 文件，填入你的阿里通义 API Key：

\`\`\`
DASHSCOPE_API_KEY=your_api_key_here
\`\`\`

获取 API Key：https://dashscope.console.aliyun.com/apiKey

### 3. 准备代码项目

将要索引的代码项目放入 `projects` 目录：

\`\`\`bash
cp -r /path/to/your/project ./projects/
\`\`\`

支持的文件类型：`.ts`, `.tsx`, `.js`, `.jsx`, `.py`, `.java`

### 4. 启动服务

开发模式（自动重启）：

\`\`\`bash
pnpm run dev
\`\`\`

生产模式：

\`\`\`bash
pnpm run build
pnpm start
\`\`\`

### 5. 访问界面

打开浏览器访问：http://localhost:3000

## 使用说明

### 索引代码

1. 点击页面顶部的"开始索引"按钮
2. 系统会自动遍历 `projects` 目录下的所有代码文件
3. 使用 AST 分割器将代码分割成语义完整的代码块
4. 调用向量化模型将代码块转换为向量
5. 存储到 Faiss 向量数据库

### 搜索代码

1. 在左侧搜索框输入搜索内容（支持自然语言描述）
   - 例如："用户认证"、"文件上传"、"数据库连接"等
2. 选择返回结果数（5/10/20/50）
3. 点击"搜索"按钮
4. 右侧会显示相关的代码片段，包括：
   - 文件名和路径
   - 代码所在行号
   - 相似度分数
   - 完整代码内容

## API 接口

### POST /api/index

开始索引项目代码。

**响应示例：**
\`\`\`json
{
  "success": true,
  "data": {
    "isIndexing": true,
    "totalFiles": 0,
    "processedFiles": 0,
    "totalChunks": 0,
    "progress": 0,
    "isCompleted": false
  }
}
\`\`\`

### GET /api/index/status

获取索引进度状态。

**响应示例：**
\`\`\`json
{
  "success": true,
  "data": {
    "isIndexing": false,
    "totalFiles": 10,
    "processedFiles": 10,
    "totalChunks": 156,
    "progress": 100,
    "isCompleted": true
  }
}
\`\`\`

### POST /api/search

搜索代码片段。

**请求体：**
\`\`\`json
{
  "query": "用户认证",
  "topK": 10
}
\`\`\`

**响应示例：**
\`\`\`json
{
  "success": true,
  "data": [
    {
      "content": "export class AuthService { ... }",
      "fileName": "auth.ts",
      "filePath": "/path/to/auth.ts",
      "startLine": 10,
      "endLine": 50,
      "chunkIndex": 0,
      "charCount": 1024,
      "tokenCount": 256,
      "score": 0.95
    }
  ]
}
\`\`\`

## 项目结构

\`\`\`
examples/server/
├── src/
│   ├── server.ts      # Express 服务器主文件
│   ├── indexer.ts     # 代码索引服务
│   ├── searcher.ts    # 向量搜索服务
│   └── types.ts       # 类型定义
├── public/
│   ├── index.html     # 前端页面
│   ├── style.css      # 样式文件
│   └── app.js         # 前端逻辑
├── projects/          # 待索引的代码项目目录
├── faiss_db/          # Faiss 向量数据库存储目录
├── dist/              # 编译输出目录
├── package.json
├── tsconfig.json
└── README.md
\`\`\`

## 注意事项

1. **API Key**：请确保配置有效的阿里通义 API Key
2. **文件大小**：建议单个项目不超过 1000 个文件，避免索引时间过长
3. **网络环境**：向量化过程需要调用在线 API，请确保网络连接正常
4. **存储空间**：向量数据库会占用一定磁盘空间，根据代码量大小而定

## 常见问题

**Q: 索引失败，提示 API Key 无效？**

A: 请检查 `.env` 文件中的 `DASHSCOPE_API_KEY` 是否正确配置。

**Q: 搜索不到结果？**

A: 请确保已经成功执行过索引操作，并且索引状态显示完成。

**Q: 支持哪些编程语言？**

A: 目前支持 TypeScript、JavaScript、Python、Java。可以通过修改配置添加更多语言支持。

## 许可证

ISC

