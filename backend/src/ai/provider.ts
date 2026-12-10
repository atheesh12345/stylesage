import type { Config } from '../config.js';

export type ContentPart = { type: 'text'; text: string } | { type: 'image_url'; image_url: { url: string } };
export interface ChatMessage {
  role: 'system' | 'user' | 'assistant';
  content: string | ContentPart[];
}
export interface CompleteOptions {
  json?: boolean;
  maxTokens?: number;
  temperature?: number;
}

/** The only thing the rest of the app knows about LLMs. Swap Gemini / Groq / OpenRouter by config. */
export interface LlmProvider {
  readonly name: string;
  readonly model: string;
  complete(messages: ChatMessage[], opts?: CompleteOptions): Promise<string>;
}

export class AiError extends Error {
  constructor(message: string, public readonly kind: 'config' | 'http' | 'timeout' | 'invalid' | 'quota') {
    super(message);
  }
}

const PRESETS: Record<string, { baseUrl: string; model: string }> = {
  // Google's OpenAI-compatible endpoint; supports image inputs.
  gemini: { baseUrl: 'https://generativelanguage.googleapis.com/v1beta/openai', model: 'gemini-flash-lite-latest' },
  groq: { baseUrl: 'https://api.groq.com/openai/v1', model: 'meta-llama/llama-4-scout-17b-16e-instruct' },
  openrouter: { baseUrl: 'https://openrouter.ai/api/v1', model: 'google/gemini-2.5-flash' },
};

export class OpenAiCompatibleProvider implements LlmProvider {
  constructor(
    readonly name: string,
    private readonly baseUrl: string,
    private readonly apiKey: string,
    readonly model: string,
    private readonly timeoutMs: number,
    private readonly fetchImpl: typeof fetch = fetch,
  ) {}

  async complete(messages: ChatMessage[], opts: CompleteOptions = {}): Promise<string> {
    let res: Response;
    try {
      res = await this.fetchImpl(`${this.baseUrl.replace(/\/$/, '')}/chat/completions`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${this.apiKey}` },
        body: JSON.stringify({
          model: this.model,
          messages,
          temperature: opts.temperature ?? 0.2,
          max_tokens: opts.maxTokens ?? 800,
          ...(opts.json ? { response_format: { type: 'json_object' } } : {}),
        }),
        signal: AbortSignal.timeout(this.timeoutMs),
      });
    } catch (err) {
      const timeout = err instanceof Error && err.name === 'TimeoutError';
      throw new AiError(timeout ? 'AI request timed out' : 'AI provider unreachable', timeout ? 'timeout' : 'http');
    }
    if (!res.ok) {
      const body = (await res.text().catch(() => '')).slice(0, 300);
      const kind = res.status === 429 ? 'quota' : 'http';
      throw new AiError(`AI provider returned ${res.status}${body ? `: ${body}` : ''}`, kind);
    }
    const data = (await res.json()) as { choices?: { message?: { content?: string | null } }[] };
    const text = data.choices?.[0]?.message?.content;
    if (!text) throw new AiError('AI provider returned an empty answer', 'invalid');
    return text;
  }
}

export function createProvider(config: Config, fetchImpl?: typeof fetch): LlmProvider | null {
  const name = config.AI_PROVIDER ?? (config.AI_API_KEY ? 'gemini' : 'none');
  if (name === 'none' || !config.AI_API_KEY) return null;
  const preset = PRESETS[name];
  const baseUrl = config.AI_BASE_URL ?? preset?.baseUrl;
  const model = config.AI_MODEL ?? preset?.model;
  if (!baseUrl || !model) throw new Error(`AI_PROVIDER=${name} needs AI_BASE_URL and AI_MODEL`);
  return new OpenAiCompatibleProvider(name, baseUrl, config.AI_API_KEY, model, config.AI_TIMEOUT_MS, fetchImpl);
}
