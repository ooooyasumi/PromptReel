/**
 * LLM 客户端封装
 * 使用 OpenAI 兼容 API，支持 invoke 和 stream
 * 配置来源：DB 中激活的 api_configs 记录 → process.env 回退
 */
import { getActiveApiConfig } from '@/storage/database/client';

interface Message {
  role: 'system' | 'user' | 'assistant';
  content: string;
}

interface LLMInvokeOptions {
  temperature?: number;
  max_tokens?: number;
}

function loadConfig() {
  try {
    const config = getActiveApiConfig();
    if (config && config.api_key) {
      return {
        apiKey: config.api_key,
        baseUrl: config.base_url,
        model: config.model,
      };
    }
  } catch {
    // DB 不可用时回退到 process.env
  }
  return {
    apiKey: process.env.DEEPSEEK_API_KEY || '',
    baseUrl: process.env.DEEPSEEK_BASE_URL || 'https://api.deepseek.com',
    model: process.env.DEEPSEEK_MODEL || 'deepseek-v4-flash',
  };
}

class LLMClient {
  private get apiKey() { return loadConfig().apiKey; }
  private get baseUrl() { return loadConfig().baseUrl; }
  private get model() { return loadConfig().model; }

  async invoke(messages: Message[], options: LLMInvokeOptions = {}): Promise<LLMResponse> {
    const response = await fetch(`${this.baseUrl}`, {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        'Authorization': `Bearer ${this.apiKey}`,
      },
      body: JSON.stringify({
        model: this.model,
        messages,
        temperature: options.temperature ?? 0.7,
        max_tokens: options.max_tokens ?? 4096,
      }),
    });

    if (!response.ok) {
      const errorText = await response.text();
      throw new Error(`LLM API error (${response.status}): ${errorText}`);
    }

    const data = await response.json();
    const content = data.choices?.[0]?.message?.content || '';
    return { content };
  }

  async *stream(messages: Message[], options: LLMInvokeOptions = {}): AsyncGenerator<string> {
    for await (const event of this.streamEvents(messages, options)) {
      if (event.type === 'content') yield event.content;
    }
  }

  /** 流式调用 LLM，返回带类型的事件（支持 thinking/reasoning tokens） */
  async *streamEvents(messages: Message[], options: LLMInvokeOptions = {}): AsyncGenerator<StreamEvent> {
    const response = await fetch(`${this.baseUrl}`, {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        'Authorization': `Bearer ${this.apiKey}`,
      },
      body: JSON.stringify({
        model: this.model,
        messages,
        temperature: options.temperature ?? 0.3,
        max_tokens: options.max_tokens ?? 4096,
        stream: true,
      }),
    });

    if (!response.ok) {
      const errorText = await response.text();
      throw new Error(`LLM stream error (${response.status}): ${errorText}`);
    }

    const reader = response.body?.getReader();
    if (!reader) throw new Error('No response body');

    const decoder = new TextDecoder();
    let buffer = '';

    while (true) {
      const { done, value } = await reader.read();
      if (done) break;

      buffer += decoder.decode(value, { stream: true });
      const lines = buffer.split('\n');
      buffer = lines.pop() || '';

      for (const line of lines) {
        const trimmed = line.trim();
        if (!trimmed || !trimmed.startsWith('data: ')) continue;

        const data = trimmed.slice(6);
        if (data === '[DONE]') return;

        try {
          const parsed = JSON.parse(data);
          const delta = parsed.choices?.[0]?.delta;
          if (!delta) continue;
          // Thinking/reasoning tokens (DeepSeek R1, Claude extended thinking, etc.)
          if (delta.reasoning_content) {
            yield { type: 'thinking', content: delta.reasoning_content };
          }
          if (delta.thinking) {
            yield { type: 'thinking', content: delta.thinking };
          }
          if (delta.content) {
            yield { type: 'content', content: delta.content };
          }
        } catch {
          // skip parse errors
        }
      }
    }
  }
}

export function createLLMClient(): LLMClient {
  return new LLMClient();
}

export interface LLMChatOptions {
  temperature?: number;
  max_tokens?: number;
  stream?: boolean;
}

export interface LLMResponse {
  content: string;
  thinking?: string;  // 思考过程（如果模型支持 reasoning）
}

export interface StreamEvent {
  type: 'content' | 'thinking';
  content: string;
}

export async function llmChat(
  messages: Array<{ role: 'system' | 'user' | 'assistant'; content: string }>,
  options: LLMChatOptions = {}
): Promise<LLMResponse> {
  const client = createLLMClient();
  const response = await client.invoke(messages, {
    temperature: options.temperature ?? 0.7,
    max_tokens: options.max_tokens,
  });
  return response;
}
