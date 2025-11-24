import { HttpException, HttpStatus } from '@nestjs/common';

/**
 * 业务异常类
 * 用于在业务逻辑中抛出自定义的业务异常
 */
export class BusinessException extends HttpException {
  constructor(message: string, code: HttpStatus = HttpStatus.BAD_REQUEST) {
    super(message, code);
  }
}

/**
 * 常用业务异常
 */
export class NotFoundException extends BusinessException {
  constructor(message: string = '资源不存在') {
    super(message, HttpStatus.NOT_FOUND);
  }
}

export class UnauthorizedException extends BusinessException {
  constructor(message: string = '未授权') {
    super(message, HttpStatus.UNAUTHORIZED);
  }
}

export class ForbiddenException extends BusinessException {
  constructor(message: string = '无权限访问') {
    super(message, HttpStatus.FORBIDDEN);
  }
}

export class BadRequestException extends BusinessException {
  constructor(message: string = '请求参数错误') {
    super(message, HttpStatus.BAD_REQUEST);
  }
}
