# 日志功能快速指南

## 快速开始

### 1. 在服务中注入 LoggerService

```typescript
import { Injectable } from '@nestjs/common';
import { LoggerService } from '@/common/logger/logger.service';

@Injectable()
export class YourService {
  constructor(private readonly logger: LoggerService) {}

  someMethod() {
    this.logger.log('这是一条日志', 'YourService');
  }
}
```

### 2. 日志方法

```typescript
// 普通日志（info 级别）
this.logger.log('用户登录成功', 'AuthService');

// 调试日志（debug 级别）
this.logger.debug('数据库查询结果: ' + JSON.stringify(data), 'UserService');

// 警告日志（warn 级别）
this.logger.warn('API 调用次数接近限制', 'ApiService');

// 错误日志（error 级别）
this.logger.error('数据库连接失败', error.stack, 'DatabaseService');

// 详细日志（verbose 级别）
this.logger.verbose('详细的执行流程信息', 'ProcessService');

// 记录 HTTP 请求（自动调用，无需手动）
this.logger.logRequest('GET', '/api/users', 200, 45);

// 记录错误对象
try {
  // 业务逻辑
} catch (error) {
  this.logger.logError(error, 'YourService');
}
```

## 日志文件

所有日志文件位于项目根目录的 `logs/` 文件夹：

- `error.log` - 只记录错误日志
- `info.log` - 记录 info 及以上级别的日志
- `combined.log` - 记录所有级别的日志
- `exceptions.log` - 未捕获的异常
- `rejections.log` - 未处理的 Promise 拒绝

## 配置

在 `.env` 文件中设置日志级别：

```bash
LOG_LEVEL=debug  # 可选值: error, warn, info, debug, verbose
```

## 自动功能

以下功能无需配置，自动启用：

1. **HTTP 请求日志** - 所有 HTTP 请求和响应自动记录
2. **慢请求检测** - 超过 1 秒的请求自动记录警告
3. **错误捕获** - 所有错误自动记录到 error.log
4. **日志轮转** - 单个文件超过 5MB 自动创建新文件
5. **彩色输出** - 控制台输出自动添加颜色

## 最佳实践

1. **始终提供 context 参数**（第二个参数），使用类名或模块名
2. **避免记录敏感信息**（密码、token 等）
3. **使用合适的日志级别**：
   - `error` - 系统错误、异常
   - `warn` - 潜在问题、性能警告
   - `info` - 重要业务流程
   - `debug` - 调试信息、详细数据
   - `verbose` - 最详细的跟踪信息
4. **生产环境使用 info 级别**，避免日志过多

## 示例

完整示例请参考 `logger.example.ts` 文件。
