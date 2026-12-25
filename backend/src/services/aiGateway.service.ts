import crypto from 'crypto';
import { env } from '../config/env';
import { formatWait } from '../utils/formatWait';
import { CounterSpec, sharedStore } from './sharedStore.service';

/**
 * The only place in BucksBunny that contacts an AI model.
 *
 * 1. Answers are saved under a fingerprint of the exact prompt. Unchanged data reuses the
 *    saved answer, and any change to the data gives a new fingerprint, so an answer can
 *    never describe out-of-date figures.
 * 2. Identical requests that arrive together share one model call.
 * 3. Failures are remembered, so refreshing does not retry a model that just failed.
 * 4. Every model call is counted against per-user and app-wide limits.
 */

const ANSWER_TTL_SECONDS = 24 * 60 * 60;
const FAILURE_TTL_SECONDS = 10 * 60;
const LOCK_TTL_SECONDS = 20; // Longer than two model calls at the maximum timeout
const LOCK_WAIT_MS = 5000;
const LOCK_POLL_MS = 500;
const MODEL_TIMEOUT_MS = 8000;

export type AiFeature = 'insights' | 'budget-plan' | 'budget-advice';

type UnavailableReason = 'user-limit' | 'app-limit' | 'provider' | 'not-configured';

/** Raised when no model answer can be had right now. Retrying immediately will not help. */
export class AiUnavailableError extends Error {
  constructor(
    public readonly reason: UnavailableReason,
    message: string,
    public readonly retryAfterSeconds = 0
  ) {
    super(message);
    this.name = 'AiUnavailableError';
  }
}

export type AiOutcome<T> =
  | { status: 'fresh' | 'cached'; value: T; notice: string | null }
  | { status: 'unavailable'; reason: UnavailableReason; notice: string | null };

export type CallModel = (
  prompt: string,
  options: { maxTokens: number; timeoutMs?: number }
) => Promise<unknown>;

const inFlight = new Map<string, Promise<AiOutcome<unknown>>>();

const getApiKey = () => process.env.GROQ_API || process.env.GROQ_API_KEY || '';
const getModel = () => process.env.GROQ_MODEL || 'qwen/qwen3.8-27b';
const PROVIDER_PAUSE_KEY = 'ai:provider-paused-until';

/** Text shown to the user when calculated results replace an AI answer because of a limit. */
function buildNotice(err: AiUnavailableError): string | null {
  const wait = err.retryAfterSeconds > 0 ? ` Try again in ${formatWait(err.retryAfterSeconds)}.` : '';
  if (err.reason === 'user-limit') return `You have reached your AI limit for now.${wait}`;
  if (err.reason === 'app-limit') return `BucksBunny has reached its shared AI limit for now.${wait}`;
  if (err.reason === 'provider') return 'The AI service is not available right now.';
  return null;
}

/** Counts one model call, or throws without counting when a limit has been reached. */
async function reserveModelCall(userId: string): Promise<void> {
  const limits: Array<CounterSpec & { max: number; reason: 'user-limit' | 'app-limit' }> = [
    { key: `ai:quota:user:${userId}:burst`, windowSeconds: 600, max: env.AI_USER_LIMIT_10_MIN, reason: 'user-limit' },
    { key: `ai:quota:user:${userId}:day`, windowSeconds: 86_400, max: env.AI_USER_LIMIT_DAY, reason: 'user-limit' },
    { key: 'ai:quota:app:minute', windowSeconds: 60, max: env.AI_APP_LIMIT_MINUTE, reason: 'app-limit' },
    { key: 'ai:quota:app:day', windowSeconds: 86_400, max: env.AI_APP_LIMIT_DAY, reason: 'app-limit' },
  ];

  const reject = (index: number, resetInSeconds: number): never => {
    throw new AiUnavailableError(limits[index].reason, 'AI usage limit reached', resetInSeconds);
  };

  // Look first, so a request refused by one limit does not use up the others
  const current = await sharedStore.readCounters(limits);
  current.forEach((c, i) => c.count >= limits[i].max && reject(i, c.resetInSeconds));

  // Check again after counting, in case several requests passed the first look together
  const updated = await sharedStore.incrementCounters(limits);
  updated.forEach((c, i) => c.count > limits[i].max && reject(i, c.resetInSeconds));
}

async function pauseProvider(seconds: number): Promise<void> {
  await sharedStore.set(PROVIDER_PAUSE_KEY, String(Date.now() + seconds * 1000), seconds);
}

async function callModel(
  userId: string,
  prompt: string,
  { maxTokens, timeoutMs = MODEL_TIMEOUT_MS }: { maxTokens: number; timeoutMs?: number }
): Promise<unknown> {
  if (await sharedStore.get(PROVIDER_PAUSE_KEY)) {
    throw new AiUnavailableError('provider', 'AI provider calls are paused after a recent failure');
  }
  await reserveModelCall(userId);

  let content: unknown;
  try {
    const response = await fetch('https://api.groq.com/openai/v1/chat/completions', {
      method: 'POST',
      headers: {
        Authorization: `Bearer ${getApiKey()}`,
        'Content-Type': 'application/json',
      },
      body: JSON.stringify({
        model: getModel(),
        messages: [{ role: 'user', content: prompt }],
        temperature: 0.2, // Low temperature for factual precision
        max_tokens: maxTokens,
      }),
      signal: AbortSignal.timeout(Math.min(timeoutMs, MODEL_TIMEOUT_MS)),
    });

    if (!response.ok) {
      const retryAfter = Number(response.headers.get('retry-after'));
      const pauseSeconds =
        response.status === 429
          ? Math.min(3600, Math.max(15, Math.ceil(retryAfter) || 60))
          : response.status === 401 || response.status === 403
            ? 600 // A rejected key will not start working by itself
            : 30;
      await pauseProvider(pauseSeconds);
      throw new AiUnavailableError('provider', `Groq returned HTTP ${response.status}`);
    }

    const data = (await response.json()) as { choices?: Array<{ message?: { content?: unknown } }> };
    content = data?.choices?.[0]?.message?.content;
  } catch (err) {
    if (err instanceof AiUnavailableError) throw err;
    await pauseProvider(30);
    throw new AiUnavailableError('provider', `Groq request failed: ${(err as Error).message}`);
  }

  if (typeof content !== 'string' || !content.trim()) {
    throw new Error('Empty response from the model');
  }
  return JSON.parse(
    content.trim().replace(/^```(?:json)?\s*/i, '').replace(/\s*```$/i, '').trim()
  );
}

async function readAnswer<T>(key: string): Promise<T | null> {
  const raw = await sharedStore.get(key);
  if (!raw) return null;
  try {
    return JSON.parse(raw) as T;
  } catch {
    await sharedStore.delete(key); // Unreadable entry: remove it and generate a new answer
    return null;
  }
}

interface GenerateParams<T> {
  userId: string;
  feature: AiFeature;
  /** The full prompt. It contains every figure the answer depends on. */
  prompt: string;
  /** The user explicitly asked for a new answer. Limits still apply. */
  forceNew?: boolean;
  /** Calls the model and validates its output. Return null when the output is unusable. */
  produce: (call: CallModel) => Promise<T | null>;
}

/** Returns a saved answer when the data has not changed, otherwise asks the model within limits. */
export async function generateWithCache<T>(params: GenerateParams<T>): Promise<AiOutcome<T>> {
  if (!getApiKey()) return { status: 'unavailable', reason: 'not-configured', notice: null };

  const { userId, feature, prompt, forceNew = false } = params;
  const fingerprint = crypto.createHash('sha256').update(`${getModel()}\n${prompt}`).digest('hex');
  const id = `${userId}:${feature}:${fingerprint}`;

  const pending = inFlight.get(id);
  if (pending) return pending as Promise<AiOutcome<T>>;

  const task = resolveAnswer(params, id, forceNew).finally(() => inFlight.delete(id));
  inFlight.set(id, task);
  return task;
}

async function resolveAnswer<T>(
  { userId, feature, produce }: GenerateParams<T>,
  id: string,
  forceNew: boolean
): Promise<AiOutcome<T>> {
  const answerKey = `ai:answer:${id}`;
  const failureKey = `ai:failed:${id}`;
  const lockKey = `ai:lock:${id}`;

  const saved = await readAnswer<T>(answerKey);
  if (saved && !forceNew) return { status: 'cached', value: saved, notice: null };

  const unavailable = (err: AiUnavailableError): AiOutcome<T> => {
    const notice = buildNotice(err);
    // A refused regeneration keeps the answer the user already had
    return saved
      ? { status: 'cached', value: saved, notice }
      : { status: 'unavailable', reason: err.reason, notice };
  };
  const providerDown = () => unavailable(new AiUnavailableError('provider', 'No usable AI answer'));

  if (!forceNew && (await sharedStore.get(failureKey))) return providerDown();

  if (!(await sharedStore.acquire(lockKey, LOCK_TTL_SECONDS))) {
    // Another server is already asking the same question, so wait for its answer
    const deadline = Date.now() + LOCK_WAIT_MS;
    while (!saved && Date.now() < deadline) {
      await new Promise((resolve) => setTimeout(resolve, LOCK_POLL_MS));
      const answer = await readAnswer<T>(answerKey);
      if (answer) return { status: 'cached', value: answer, notice: null };
    }
    return providerDown();
  }

  try {
    const value = await produce((prompt, options) => callModel(userId, prompt, options));
    if (value === null) throw new Error('The model output did not pass validation');
    await sharedStore.setForUser(userId, answerKey, JSON.stringify(value), ANSWER_TTL_SECONDS);
    return { status: 'fresh', value, notice: null };
  } catch (err) {
    console.warn(`[AI] ${feature} is using calculated results: ${(err as Error).message}`);
    if (err instanceof AiUnavailableError && err.reason !== 'provider') return unavailable(err);
    await sharedStore.set(failureKey, '1', FAILURE_TTL_SECONDS);
    return err instanceof AiUnavailableError ? unavailable(err) : providerDown();
  } finally {
    await sharedStore.delete(lockKey);
  }
}

/** Removes a user's saved AI answers. Used when an account is deleted. */
export function deleteUserAiAnswers(userId: string): Promise<void> {
  return sharedStore.deleteUserData(userId);
}
