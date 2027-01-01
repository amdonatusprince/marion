import { GoogleGenAI } from '@google/genai';
import { z } from 'zod';
import { env } from './env.ts';

export const READER = 'gemini-helium';
export const VOICE = 'gemini-live-1';

let client: GoogleGenAI | null = null;
export function gemini(): GoogleGenAI {
  if (!env.key) throw new Error('GEMINI_API_KEY is not set');
  return (client ??= new GoogleGenAI({ apiKey: env.key, httpOptions: { apiVersion: 'v1beta' } }));
}

/** Error text that is safe to log: the key can never appear in it. */
export const safeError = (e: unknown) => String((e as Error)?.message ?? e).replaceAll(env.key || '\0', '[key]').slice(0, 300);

const pause = (ms: number) => new Promise((r) => setTimeout(r, ms));
/** closed means Gemini is refusing this key or its balance has run out. Trying again won't help. */
export class GeminiError extends Error { closed = false; }
export const isClosed = (e: unknown) => (e instanceof GeminiError ? e.closed : /\b(401|402|403)\b/.test(safeError(e)));

/** Gemini accepts a subset of JSON Schema, so drop the parts it doesn't use. */
function forGemini(node: any): any {
  if (Array.isArray(node)) return node.map(forGemini);
  if (!node || typeof node !== 'object') return node;
  return Object.fromEntries(Object.entries(node).filter(([k]) => !['$schema', 'pattern', 'default', 'additionalProperties', 'minLength', 'maxLength'].includes(k)).map(([k, v]) => [k, forGemini(v)]));
}

export type Ask<T extends z.ZodType> = {
  schema: T;
  system: string;
  input: string;
  level?: 'minimal' | 'low' | 'medium' | 'high';
  timeoutMs?: number;
  tries?: number;
};

/** Asks Gemini for data in a fixed format. Broken data is sent back with the exact error. */
export async function askJson<T extends z.ZodType>({ schema, system, input, level = 'low', timeoutMs = 120_000, tries = 3 }: Ask<T>): Promise<z.infer<T>> {
  let note = '';
  let last = ''; let closed = false;
  for (let attempt = 1; attempt <= tries; attempt++) {
    try {
      const call = gemini().interactions.create({
        model: READER,
        system_instruction: system,
        input: input + note,
        generation_config: { thinking_level: level },
        response_format: { type: 'text', mime_type: 'application/json', schema: forGemini(z.toJSONSchema(schema)) },
        store: false,
      } as any, { timeout: timeoutMs, maxRetries: 0 } as any);
      const text = (await call as any).output_text as string;
      const result = schema.safeParse(JSON.parse(text));
      if (result.success) return result.data;
      last = result.error.issues.slice(0, 8).map((i) => `${i.path.join('.')}: ${i.message}`).join('; ');
      note = `\n\nYour last answer was rejected. Fix this and answer again: ${last}`;
    } catch (e) {
      last = safeError(e);
      // A bad key or an empty balance will not fix itself.
      closed = /\b(401|402|403)\b/.test(last); if (closed || /\b400\b/.test(last)) break;
      if (attempt < tries) await pause(900 * 2 ** (attempt - 1) + Math.random() * 400);
    }
  }
  throw Object.assign(new GeminiError(last), { closed });
}
