import { NestFactory } from '@nestjs/core';
import { AppModule } from './app.module';
import { ValidationPipe } from '@nestjs/common';
import { TransformInterceptor } from './common/interceptors/transform.interceptor';
import { HttpExceptionFilter } from './common/filters/http-exception.filter';
import { LoggingInterceptor } from './common/interceptors/logging.interceptor';
import { WINSTON_MODULE_NEST_PROVIDER } from 'nest-winston';
import { DocumentBuilder, SwaggerModule } from '@nestjs/swagger';

async function bootstrap() {
  const app = await NestFactory.create(AppModule);

  // 使用 Winston Logger 替换默认的 NestJS Logger
  const logger = app.get(WINSTON_MODULE_NEST_PROVIDER);
  app.useLogger(logger);

  // 启用 CORS（允许前端访问）
  app.enableCors({
    origin: [
      'http://localhost:3001', // 本地开发前端地址
      'http://localhost:3000', // 也允许同端口
      'https://deep-document-mcp.test.bytello.com', // 本地开发前端地址
      'https://deep-document-mcp-micro-server.test.bytello.com', // 本地开发前端地址
    ],
    methods: 'GET,HEAD,PUT,PATCH,POST,DELETE,OPTIONS',
    credentials: true,
    allowedHeaders: 'Content-Type,Authorization,Accept',
  });

  // 设置全局路由前缀 /api，排除健康检查和 swagger 文档路径
  app.setGlobalPrefix('api', {
    exclude: ['', 'swagger', 'swagger-json'],
  });

  // 全局验证管道
  app.useGlobalPipes(
    new ValidationPipe({
      transform: true, // 自动转换类型
      whitelist: true, // 过滤掉 DTO 中未定义的属性
      forbidNonWhitelisted: true, // 当存在未定义的属性时抛出错误
    }),
  );

  // 获取 LoggerService 实例用于日志拦截器
  const loggingInterceptor = app.get(LoggingInterceptor);

  // 全局拦截器（先日志，再转换）
  app.useGlobalInterceptors(loggingInterceptor);
  app.useGlobalInterceptors(new TransformInterceptor());

  // 全局异常过滤器
  app.useGlobalFilters(new HttpExceptionFilter());

  // 配置 Swagger
  const config = new DocumentBuilder()
    .setTitle('Deep Document Builder API')
    .setDescription('深度文档构建器 API 文档')
    .setVersion('1.0')
    .build();

  const document = SwaggerModule.createDocument(app, config);
  SwaggerModule.setup('swagger', app, document);

  const port = process.env.PORT ?? 3001;
  await app.listen(port);

  logger.log(`应用已启动，监听端口: ${port}`, 'Bootstrap');
  logger.log(`健康检查地址: http://localhost:${port}/`, 'Bootstrap');
  logger.log(`Swagger 文档地址: http://localhost:${port}/swagger`, 'Bootstrap');
  logger.log(`API 基础路径: http://localhost:${port}/api`, 'Bootstrap');
}
bootstrap();
