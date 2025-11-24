/**
 * 统一响应接口
 */
export interface ApiResponse<T = any> {
  /**
   * 状态码
   */
  code: number;

  /**
   * 响应消息
   */
  message: string;

  /**
   * 响应数据
   */
  data: T;

  /**
   * 时间戳
   */
  timestamp: string;
}

/**
 * 统一错误响应接口
 */
export interface ApiErrorResponse {
  /**
   * 状态码
   */
  code: number;

  /**
   * 错误消息
   */
  message: string;

  /**
   * 错误详情
   */
  error?: string;

  /**
   * 请求路径
   */
  path: string;

  /**
   * 时间戳
   */
  timestamp: string;
}
