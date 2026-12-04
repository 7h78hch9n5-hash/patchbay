import Anthropic from '@anthropic-ai/sdk';
import { zodOutputFormat } from '@anthropic-ai/sdk/helpers/zod';
import type { z } from 'zod';

const MODEL = 'claude-opus-5-5';
const MAX_ROUNDS = 6;

/** A failure a person can act on: shown as-is in the app. */
export class LookupError extends Error {
  constructor(
    message: string,
    public status = 502,
  ) {
    super(message);
  }
}

let client: Anthropic | undefined;
const anthropic = () => (client ??= new Anthropic());

/**
 * Ask Claude a question it answers from the web, and get the answer back in `schema`.
 * Web search runs on Anthropic's side; a long search can pause the turn, which is sent back to continue.
 */
export async function askTheWeb<S extends z.ZodType>(schema: S, system: string, question: string): Promise<z.infer<S>> {
  const messages: Anthropic.Beta.BetaMessageParam[] = [{ role: 'user', content: question }];
  try {
    for (let round = 0; round < MAX_ROUNDS; round++) {
      const res = await anthropic().beta.messages.create({
        model: MODEL,
        max_tokens: 16000,
        betas: ['server-side-fallback-2026-07-01'],
        fallbacks: 'default',
        output_config: { effort: 'medium', format: zodOutputFormat(schema) },
        system,
        tools: [{ type: 'web_search_20260209', name: 'web_search', max_uses: 6 }],
        messages,
      });
      if (res.stop_reason === 'pause_turn') {
        messages.push({ role: 'assistant', content: res.content });
        continue;
      }
      if (res.stop_reason === 'refusal') throw new LookupError('Claude declined to look this one up.');
      if (res.stop_reason === 'max_tokens') throw new LookupError('The answer was cut short. Try again.');
      const parsed = schema.safeParse(JSON.parse(finalText(res.content)));
      if (!parsed.success) throw new LookupError('The answer came back in the wrong shape. Try again.');
      return parsed.data;
    }
    throw new LookupError('The search took too long. Try again.');
  } catch (e) {
    if (e instanceof LookupError) throw e;
    if (e instanceof SyntaxError) throw new LookupError('The answer came back in the wrong shape. Try again.');
    if (e instanceof Anthropic.AuthenticationError || e instanceof Anthropic.PermissionDeniedError || isNoCredentials(e))
      throw new LookupError('No Anthropic credentials. Run `ant auth login`, or put ANTHROPIC_API_KEY in .env, then restart.', 503);
    if (e instanceof Anthropic.RateLimitError) throw new LookupError('Rate limited. Wait a minute and try again.', 429);
    if (e instanceof Anthropic.APIConnectionError) throw new LookupError('Could not reach Anthropic. Check the connection.', 502);
    if (e instanceof Anthropic.APIError) throw new LookupError(`Anthropic returned an error (${e.status ?? 'unknown'}).`, 502);
    throw e;
  }
}

/** The answer is the text after the last search: everything before it is the model working. */
export function finalText(content: { type: string; text?: string }[]): string {
  const lastOther = content.findLastIndex((b) => b.type !== 'text');
  const text = content
    .slice(lastOther + 1)
    .map((b) => b.text ?? '')
    .join('')
    .trim();
  if (!text) throw new LookupError('No answer came back. Try again.');
  return text;
}

/** The SDK throws a plain Error before any request when it finds no key, token or profile. */
function isNoCredentials(e: unknown): boolean {
  return e instanceof Error && !(e instanceof Anthropic.APIError) && /api[_ ]?key|auth[_ ]?token|credential|authentication/i.test(e.message);
}
