import { Injectable, Logger } from '@nestjs/common';
import { type ChatLanguage, followUp, smallTalk } from './conversation';
import type { Topic } from './topics';

const replies = ['concise', 'invite_follow_up', 'offer_education', 'offer_portal_help'] as const;
type Reply = typeof replies[number];
type HostedIntent = 'hello' | 'how' | 'thanks' | 'overview' | 'safety';
type HostedTurn = { intent: HostedIntent; language: ChatLanguage; previous?: 'overview' | 'safety' };
type Patient = { id: string; email: string };
type Result = { status: 'skipped' | 'unavailable' } | { status: 'ready'; reply: Reply };
type Metrics = { input: number; cached: number; output: number };
type Output = {
  status?: string;
  output?: { type?: string; role?: string; content?: { type?: string; text?: string }[] }[];
  usage?: { input_tokens?: number; input_tokens_details?: { cached_tokens?: number }; output_tokens?: number };
};

const educational = new Map<string, 'overview' | 'safety'>([
  ['what is ayurveda', 'overview'], ['आयुर्वेद क्या है', 'overview'], ['ayurveda kya hai', 'overview'],
  ['herbal safety', 'safety'], ['जड़ी-बूटी सुरक्षा', 'safety'],
]);

export function syntheticPatient(patient: Patient) {
  return patient.email.toLowerCase().endsWith('@example.test');
}

// Convert exact approved text to canonical codes. Never serialize the question, user or records.
function publicTurn(question: string, language: ChatLanguage, previous?: Topic): HostedTurn | undefined {
  const phrase = question.trim().toLowerCase().replace(/[?!।.]+$/u, '');
  const greeting = smallTalk(phrase);
  if (greeting === 'hello' || greeting === 'how' || greeting === 'thanks') return { intent: greeting, language };
  const publicTopic = previous === 'overview' || previous === 'safety' ? previous : undefined;
  const intent = educational.get(phrase) ?? (publicTopic && followUp(phrase, publicTopic));
  if (intent === 'overview' || intent === 'safety') return { intent, language, previous: publicTopic };
}

const rates = { input: 0.75, cached: 0.075, output: 4.50 };
const defaultModel = 'gpt-5.4-mini';
const models = new Set([defaultModel, 'gpt-5.4-mini-2026-03-17']);
const defaultTimeout = 8000;
const maxInputBytes = 2048;
const maxOutputTokens = 96;
const perPatient = 4;
const perProcess = 20;

@Injectable()
export class OpenAiConversation {
  private readonly logger = new Logger(OpenAiConversation.name);
  private minute = -1;
  private requests = 0;
  private readonly accounts = new Map<string, number>();

  private claim(id: string, now: number) {
    const minute = Math.floor(now / 60000);
    if (minute !== this.minute) {
      this.minute = minute;
      this.requests = 0;
      this.accounts.clear();
    }
    const count = this.accounts.get(id) ?? 0;
    if (count >= perPatient || this.requests >= perProcess) return false;
    this.accounts.set(id, count + 1);
    this.requests++;
    return true;
  }

  async respond(
    patient: Patient, question: string, language: ChatLanguage, previous?: Topic,
    config: NodeJS.ProcessEnv = process.env, send: typeof fetch = fetch,
  ): Promise<Result> {
    if (config.AYURAI_LIVE_ENABLED !== 'true' || config.NODE_ENV === 'production' || !syntheticPatient(patient)) return { status: 'skipped' };
    const allowed = config.AYURAI_SYNTHETIC_PATIENT_IDS?.split(',').map(id => id.trim()) ?? [];
    if (!allowed.includes(patient.id)) return { status: 'skipped' };
    const turn = publicTurn(question, language, previous);
    if (!turn) return { status: 'skipped' };
    const model = config.AYURAI_MODEL || defaultModel;
    if (!config.OPENAI_API_KEY || !models.has(model)) return { status: 'unavailable' };

    const body = JSON.stringify({
      model, store: false, max_output_tokens: maxOutputTokens,
      instructions: 'Choose a reply style for a synthetic care portal. concise answers briefly; invite_follow_up asks if the patient wants to continue; offer_education suggests Ayurveda basics or product safety; offer_portal_help suggests finding saved appointments or care instructions. Consider the current public intent and previous public topic. Return only the reply style.',
      input: JSON.stringify(turn),
      text: { format: { type: 'json_schema', name: 'ayurai_public_reply', strict: true, schema: {
        type: 'object', properties: { reply: { type: 'string', enum: replies } }, required: ['reply'], additionalProperties: false,
      } } },
    });
    if (Buffer.byteLength(body, 'utf8') > maxInputBytes || !this.claim(patient.id, Date.now())) return { status: 'unavailable' };
    const started = Date.now();
    let outcome = 'provider_error';
    let tokens: Metrics | undefined;
    try {
      const response = await send('https://api.openai.com/v1/responses', {
        method: 'POST', redirect: 'error', signal: AbortSignal.timeout(defaultTimeout),
        headers: { Authorization: 'Bearer ' + config.OPENAI_API_KEY, 'Content-Type': 'application/json' },
        body,
      });
      if (!response.ok) {
        outcome = response.status === 401 || response.status === 403 ? 'credentials' : response.status === 429 ? 'rate_limited' : 'provider_error';
        return { status: 'unavailable' };
      }
      const result = await response.json() as Output;
      const count = (value: number | undefined) => typeof value === 'number' && Number.isSafeInteger(value) && value >= 0 ? value : 0;
      if (result.usage) {
        const input = count(result.usage.input_tokens);
        tokens = { input, cached: Math.min(input, count(result.usage.input_tokens_details?.cached_tokens)), output: count(result.usage.output_tokens) };
      }
      const output = result.output?.filter(item => item.type === 'message' && item.role === 'assistant')
        .flatMap(item => item.content ?? []) ?? [];
      const text = output.length === 1 && output[0].type === 'output_text' ? output[0].text : undefined;
      if (result.status !== 'completed' || typeof text !== 'string' || text.length > 128) return { status: 'unavailable' };
      const parsed: unknown = JSON.parse(text);
      const reply = replies.find(value => JSON.stringify(parsed) === JSON.stringify({ reply: value }));
      if (!reply) return { status: 'unavailable' };
      outcome = 'ok';
      return { status: 'ready', reply };
    } catch (error) {
      if (error instanceof Error && (error.name === 'TimeoutError' || error.name === 'AbortError')) outcome = 'timeout';
      return { status: 'unavailable' };
    } finally {
      const estimatedUsd = tokens
        ? ((tokens.input - tokens.cached) * rates.input + tokens.cached * rates.cached + tokens.output * rates.output) / 1_000_000
        : undefined;
      this.logger.log({ event: 'ayurai_openai', model, outcome, durationMs: Date.now() - started, tokens, estimatedUsd });
    }
  }
}
