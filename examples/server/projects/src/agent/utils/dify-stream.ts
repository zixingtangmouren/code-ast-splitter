/**
 * Dify 流式调用工具
 * 基于 Dify API 实现流式调用,解析 SSE 流并提取 answer 字段
 */

export interface DifyStreamOptions {
  apiKey: string;
  inputs: Record<string, any>;
  query?: string;
  conversationId?: string;
  user?: string;
}

export interface DifyStreamResponse {
  answer: string;
  conversationId: string;
  messageId: string;
}

/**
 * 调用 Dify 流式 API
 * @param options Dify API 选项
 * @returns 完整的 answer 内容和会话信息
 */
export async function callDifyStream(
  options: DifyStreamOptions,
): Promise<DifyStreamResponse> {
  const { apiKey, inputs, query = '开始执行', user = 'tangzhicheng' } = options;

  try {
    const response = await fetch('https://dify.cvte.com/v1/chat-messages', {
      method: 'POST',
      headers: {
        Authorization: `Bearer ${apiKey}`,
        'Content-Type': 'application/json',
      },
      body: JSON.stringify({
        inputs,
        query,
        response_mode: 'streaming',
        user,
      }),
    });

    if (!response.ok) {
      throw new Error(`Dify API 请求失败: HTTP ${response.status}`);
    }

    const reader = response.body?.getReader();
    if (!reader) {
      throw new Error('无法获取响应流读取器');
    }

    const decoder = new TextDecoder();
    let buffer = '';
    let fullAnswer = '';
    let finalConversationId = '';
    let finalMessageId = '';

    while (true) {
      const { done, value } = await reader.read();

      if (done) {
        break;
      }

      // 将 Uint8Array 转换为字符串
      buffer += decoder.decode(value, { stream: true });

      // 按行分割
      const lines = buffer.split('\n');

      // 保留最后一个不完整的行
      buffer = lines.pop() || '';

      // 处理每一行
      for (const line of lines) {
        const trimmedLine = line.trim();

        // 跳过空行
        if (!trimmedLine) continue;

        // 处理以 "data: " 开头的行
        if (trimmedLine.startsWith('data:')) {
          const dataContent = trimmedLine.substring(5).trim();

          try {
            // 解析 JSON
            const jsonData = JSON.parse(dataContent);

            // 提取 answer 字段并拼接
            if (jsonData.event === 'agent_message' && jsonData.answer) {
              fullAnswer += jsonData.answer;
            }

            // 保存会话信息
            if (jsonData.conversation_id) {
              finalConversationId = jsonData.conversation_id;
            }
            if (jsonData.message_id) {
              finalMessageId = jsonData.message_id;
            }
          } catch (parseError) {
            // 忽略解析错误,继续处理下一行
            console.warn('JSON 解析失败:', dataContent);
          }
        }
      }
    }

    // 处理缓冲区中剩余的内容
    if (buffer.trim()) {
      const trimmedLine = buffer.trim();
      if (trimmedLine.startsWith('data:')) {
        const dataContent = trimmedLine.substring(5).trim();
        try {
          const jsonData = JSON.parse(dataContent);
          if (jsonData.event === 'agent_message' && jsonData.answer) {
            fullAnswer += jsonData.answer;
          }
          if (jsonData.conversation_id) {
            finalConversationId = jsonData.conversation_id;
          }
          if (jsonData.message_id) {
            finalMessageId = jsonData.message_id;
          }
        } catch (parseError) {
          console.warn('JSON 解析失败:', dataContent);
        }
      }
    }

    return {
      answer: fullAnswer,
      conversationId: finalConversationId,
      messageId: finalMessageId,
    };
  } catch (error) {
    throw new Error(
      `Dify 流式调用失败: ${error instanceof Error ? error.message : String(error)}`,
    );
  }
}
