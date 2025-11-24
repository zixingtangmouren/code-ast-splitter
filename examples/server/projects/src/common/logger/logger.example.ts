import { Injectable } from '@nestjs/common';
import { LoggerService } from './logger.service';

/**
 * 日志使用示例
 * 展示如何在服务中使用 LoggerService
 */
@Injectable()
export class ExampleService {
  constructor(private readonly logger: LoggerService) {}

  /**
   * 示例方法：记录普通日志
   */
  exampleLogMethod() {
    // 记录普通信息
    this.logger.log('这是一条普通日志', 'ExampleService');

    // 记录调试信息
    this.logger.debug('这是一条调试日志，包含详细信息', 'ExampleService');

    // 记录警告
    this.logger.warn('这是一条警告日志', 'ExampleService');

    // 记录错误
    try {
      throw new Error('示例错误');
    } catch (error) {
      this.logger.error('捕获到错误', error.stack, 'ExampleService');
      // 或者使用 logError 方法
      this.logger.logError(error, 'ExampleService');
    }

    // 记录详细日志
    this.logger.verbose('这是一条详细日志', 'ExampleService');
  }

  /**
   * 示例方法：在业务逻辑中使用日志
   */
  async processData(data: any) {
    this.logger.log('开始处理数据', 'ExampleService');

    try {
      // 记录处理前的数据
      this.logger.debug(
        `接收到的数据: ${JSON.stringify(data)}`,
        'ExampleService',
      );

      // 模拟业务处理
      const result = await this.someBusinessLogic(data);

      // 记录成功
      this.logger.log('数据处理成功', 'ExampleService');

      return result;
    } catch (error) {
      // 记录错误
      this.logger.logError(error, 'ExampleService');
      throw error;
    }
  }

  private async someBusinessLogic(data: any): Promise<any> {
    // 模拟业务逻辑
    return { processed: true, data };
  }
}

/**
 * 在控制器中使用日志的示例
 */
/*
@Controller('example')
export class ExampleController {
  constructor(private readonly logger: LoggerService) {}

  @Get()
  getExample() {
    this.logger.log('处理 GET 请求', 'ExampleController');
    return { message: 'Hello' };
  }

  @Post()
  postExample(@Body() data: any) {
    this.logger.log('处理 POST 请求', 'ExampleController');
    this.logger.debug(`接收到的数据: ${JSON.stringify(data)}`, 'ExampleController');
    return { success: true };
  }
}
*/
