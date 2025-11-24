import express, { Request, Response } from 'express';
import cors from 'cors';
import * as path from 'path';
import { CodeIndexer } from './indexer';
import { CodeSearcher } from './searcher';
import { ApiResponse, SearchResult, IndexStatus } from './types';

const app = express();
const PORT = process.env.PORT || 3000;

// 中间件
app.use(cors());
app.use(express.json());
app.use(express.static(path.join(__dirname, '../public')));

// 创建索引器和搜索器实例
const indexer = new CodeIndexer();
const searcher = new CodeSearcher(null);

/**
 * 首页
 */
app.get('/', (req: Request, res: Response) => {
  res.sendFile(path.join(__dirname, '../public/index.html'));
});

/**
 * POST /api/index - 开始索引
 */
app.post('/api/index', async (req: Request, res: Response) => {
  try {
    const status = indexer.getStatus();

    if (status.isIndexing) {
      const response: ApiResponse = {
        success: false,
        error: '索引正在进行中',
      };
      return res.status(400).json(response);
    }

    // 异步执行索引操作
    indexer
      .startIndexing()
      .then(async () => {
        // 索引完成后，更新搜索器的向量存储
        const vectorStore = await indexer.getVectorStore();
        if (vectorStore) {
          searcher.setVectorStore(vectorStore);
        }
      })
      .catch((error) => {
        console.error('索引失败:', error);
      });

    const response: ApiResponse<IndexStatus> = {
      success: true,
      data: indexer.getStatus(),
    };
    res.json(response);
  } catch (error: any) {
    const response: ApiResponse = {
      success: false,
      error: error.message || '启动索引失败',
    };
    res.status(500).json(response);
  }
});

/**
 * GET /api/index/status - 获取索引状态
 */
app.get('/api/index/status', (req: Request, res: Response) => {
  const status = indexer.getStatus();
  const response: ApiResponse<IndexStatus> = {
    success: true,
    data: status,
  };
  res.json(response);
});

/**
 * POST /api/search - 搜索代码片段
 */
app.post('/api/search', async (req: Request, res: Response) => {
  try {
    const { query, topK = 10 } = req.body;

    if (!query) {
      const response: ApiResponse = {
        success: false,
        error: '搜索查询不能为空',
      };
      return res.status(400).json(response);
    }

    // 如果搜索器未初始化，尝试加载向量存储
    if (!searcher.isInitialized()) {
      const vectorStore = await indexer.getVectorStore();
      if (!vectorStore) {
        const response: ApiResponse = {
          success: false,
          error: '向量数据库未初始化，请先执行索引操作',
        };
        return res.status(400).json(response);
      }
      searcher.setVectorStore(vectorStore);
    }

    const results = await searcher.search(query, topK);

    const response: ApiResponse<SearchResult[]> = {
      success: true,
      data: results,
    };
    res.json(response);
  } catch (error: any) {
    const response: ApiResponse = {
      success: false,
      error: error.message || '搜索失败',
    };
    res.status(500).json(response);
  }
});

/**
 * 启动服务器
 */
app.listen(PORT, () => {
  console.log(`服务器运行在 http://localhost:${PORT}`);
  console.log(`项目目录: ${path.join(__dirname, '../projects')}`);
  console.log(`向量数据库目录: ${path.join(__dirname, '../faiss_db')}`);
});

// 优雅关闭
process.on('SIGTERM', () => {
  console.log('收到 SIGTERM 信号，正在关闭服务器...');
  process.exit(0);
});

process.on('SIGINT', () => {
  console.log('收到 SIGINT 信号，正在关闭服务器...');
  process.exit(0);
});
