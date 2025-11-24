# 安装和配置指南

## 前提条件

1. Node.js >= 18
2. pnpm >= 8
3. 阿里通义 API Key（用于向量化）

## 安装步骤

### 1. 安装依赖

在 `examples/server` 目录下运行：

\`\`\`bash
cd examples/server
pnpm install
\`\`\`

### 2. 配置环境变量

创建 `.env` 文件（或复制 `.env.example`）：

\`\`\`bash
# 在 examples/server 目录下
echo "DASHSCOPE_API_KEY=your_actual_api_key_here" > .env
echo "PORT=3000" >> .env
\`\`\`

**获取 API Key：**
- 访问：https://dashscope.console.aliyun.com/apiKey
- 登录阿里云账号
- 创建或复制 API Key
- 将 API Key 粘贴到 `.env` 文件中

### 3. 准备测试项目

`projects` 目录已经包含了两个示例文件：
- `sample.ts` - 包含认证、文件上传、数据库管理等示例代码
- `utils.ts` - 包含各种工具函数

你可以添加更多项目进行测试：

\`\`\`bash
# 复制你的项目到 projects 目录
cp -r /path/to/your/project ./projects/my-project

# 或者创建符号链接
ln -s /path/to/your/project ./projects/my-project
\`\`\`

### 4. 启动服务

**开发模式（推荐）：**

\`\`\`bash
pnpm run dev
\`\`\`

这会启动一个支持热重载的开发服务器。

**生产模式：**

\`\`\`bash
# 编译 TypeScript
pnpm run build

# 启动服务
pnpm start
\`\`\`

### 5. 访问界面

打开浏览器访问：**http://localhost:3000**

## 使用流程

### 步骤 1: 索引代码

1. 在浏览器中打开 http://localhost:3000
2. 点击页面顶部的 **"开始索引"** 按钮
3. 等待索引完成（会显示进度条和进度信息）
4. 索引完成后，会显示处理的文件数和代码块数

**注意事项：**
- 首次索引可能需要较长时间，取决于项目大小
- 索引过程需要网络连接（调用向量化 API）
- 索引数据会保存在 `faiss_db` 目录，下次启动时可以直接使用

### 步骤 2: 搜索代码

1. 在左侧搜索框输入搜索内容
   - 支持自然语言描述，例如：
     - "用户登录功能"
     - "文件上传处理"
     - "数据库连接"
     - "字符串处理工具"
2. 选择返回结果数（默认 10）
3. 点击 **"搜索"** 按钮
4. 右侧会显示相关的代码片段

### 步骤 3: 查看结果

搜索结果会显示：
- 📄 文件名和路径
- 📍 代码所在行号范围
- ⭐ 相似度分数（越高越相关）
- 💻 完整的代码内容

## 验证安装

运行以下命令验证各组件是否正常：

\`\`\`bash
# 检查服务器是否启动
curl http://localhost:3000/api/index/status

# 预期输出：
# {"success":true,"data":{"isIndexing":false,...}}
\`\`\`

## 故障排查

### 问题 1: 索引失败，提示 "Invalid API-key"

**原因：** API Key 未配置或无效

**解决方案：**
1. 检查 `.env` 文件是否存在
2. 确认 `DASHSCOPE_API_KEY` 是否正确配置
3. 访问阿里云控制台验证 API Key 是否有效

### 问题 2: 找不到代码文件

**原因：** `projects` 目录为空或文件类型不支持

**解决方案：**
1. 确保 `projects` 目录下有代码文件
2. 检查文件扩展名是否在支持列表中：`.ts`, `.tsx`, `.js`, `.jsx`, `.py`, `.java`

### 问题 3: 搜索没有结果

**原因：** 未执行索引或索引未完成

**解决方案：**
1. 确保已点击"开始索引"按钮
2. 等待索引完成（进度显示 100%）
3. 检查是否有错误提示

### 问题 4: 端口被占用

**错误信息：** `Error: listen EADDRINUSE: address already in use :::3000`

**解决方案：**
1. 修改 `.env` 文件中的 `PORT` 值
2. 或者关闭占用 3000 端口的其他程序

## 高级配置

### 修改索引配置

编辑 `src/indexer.ts`，可以自定义：

- `chunkSize`: 代码块大小（默认 4096 字符）
- `excludeDirs`: 排除的目录列表
- `supportedExtensions`: 支持的文件扩展名

### 更换 Embedding 模型

如果想使用其他 Embedding 模型，修改 `src/indexer.ts`：

\`\`\`typescript
// 例如使用 OpenAI Embeddings
import { OpenAIEmbeddings } from '@langchain/openai';

this.embeddings = new OpenAIEmbeddings({
  apiKey: process.env.OPENAI_API_KEY,
  modelName: 'text-embedding-3-small',
});
\`\`\`

## 目录结构

\`\`\`
examples/server/
├── src/                # 源代码
│   ├── server.ts      # Express 服务器
│   ├── indexer.ts     # 索引服务
│   ├── searcher.ts    # 搜索服务
│   └── types.ts       # 类型定义
├── public/            # 静态资源
│   ├── index.html    # 主页面
│   ├── style.css     # 样式
│   └── app.js        # 前端逻辑
├── projects/         # 待索引的代码（你的项目）
├── faiss_db/         # 向量数据库（自动生成）
├── dist/             # 编译输出（自动生成）
├── .env              # 环境变量（需要创建）
├── .env.example      # 环境变量示例
├── package.json
├── tsconfig.json
├── README.md         # 项目说明
└── SETUP.md          # 本文件
\`\`\`

## 下一步

现在你可以：
1. 将自己的项目添加到 `projects` 目录
2. 执行索引操作
3. 开始搜索代码！

如有问题，请查看 [README.md](./README.md) 或提交 Issue。

