import type { ZodType } from 'zod';
import { AiError, type ChatMessage, type CompleteOptions, type LlmProvider } from './provider.js';

/** Models sometimes wrap JSON in ``` fences or add a sentence; pull out the outermost object. */
export function extractJson(text: string): unknown {
  const fenced = text.match(/```(?:json)?\s*([\s\S]*?)```/i);
  const candidate = fenced?.[1] ?? text;
  const start = candidate.indexOf('{');
  const end = candidate.lastIndexOf('}');
  if (start === -1 || end <= start) throw new SyntaxError('No JSON object in reply');
  return JSON.parse(candidate.slice(start, end + 1));
}

/**
 * Ask for JSON, validate it with zod, and on invalid output retry once, telling the model exactly what
 * was wrong. Never trust model output without validation.
 */
export async function completeJson<T>(
  provider: LlmProvider,
  messages: ChatMessage[],
  schema: ZodType<T>,
  opts: CompleteOptions = {},
): Promise<{ data: T; attempts: number }> {
  const convo = [...messages];
  for (let attempt = 1; attempt <= 2; attempt++) {
    const text = await provider.complete(convo, { ...opts, json: true });
    let problem: string;
    try {
      const parsed = schema.safeParse(extractJson(text));
      if (parsed.success) return { data: parsed.data, attempts: attempt };
      problem = parsed.error.issues.map((i) => `${i.path.join('.') || '(root)'}: ${i.message}`).join('; ');
    } catch (err) {
      problem = err instanceof Error ? err.message : 'not valid JSON';
    }
    if (attempt === 2) throw new AiError(`AI returned invalid JSON twice (${problem})`, 'invalid');
    convo.push(
      { role: 'assistant', content: text },
      { role: 'user', content: `That reply was invalid: ${problem}. Reply again with ONLY the corrected JSON object.` },
    );
  }
  throw new AiError('unreachable', 'invalid');
}
